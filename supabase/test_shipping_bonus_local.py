#!/usr/bin/env python3
"""로컬 PostgreSQL 에서 kujiking_shipping_bonus_4000p.sql 을 실제로 실행해 검증한다.

시나리오
  A. (v4.4.47 포인트내역 + v4.4.62 순번제까지 적용된 서버를 흉내)
     · 1장 코드(bonus 4000) 로 뽑기 → +4,000P 1회, 응답 bonus_points=4000, 잔액 정확
     · point_logs 사유 "배송비 결제분 4000P 자동 지급 (코드 …)" 남음
     · N장 코드(bonus 4000) redeem → 뽑기권 3장 + 4,000P 1회, 응답 bonus/잔액
     · 같은 사람이 다시 redeem → already=true, 추가 지급 없음
     · 다른 사람이 사용 → 예외, 추가 지급 없음
     · bonus 0 코드 → 지급 없음
     · exchange_code_info 가 bonus_points 를 돌려줌
     · SQL 2회 실행(멱등) — 중복 지급 없음
     · 배송비 0원(방문수령) 코드 여러 개 → 전부 0P
  B. (v4.4.47 이전 서버: point_logs 없음)
     · 1장 코드(bonus 4000) → +4,000P 1회 지급, 오류 없음
"""
import os, subprocess, sys
import pgserver

HERE = os.path.dirname(os.path.abspath(__file__))
SQL = os.path.join(HERE, 'kujiking_shipping_bonus_4000p.sql')
MULTI = os.path.join(HERE, 'kujiking_multi_qty_code.sql')
V447 = os.path.join(HERE, 'kujiking_v447_point_logs_coupon_clear.sql')
PSQL = '/usr/lib/postgresql/18/bin/psql'

FAILS = []
def ok(name, cond, detail=''):
    print(('  OK   ' if cond else '  FAIL ') + name + (('  — ' + str(detail)) if detail and not cond else ''))
    if not cond:
        FAILS.append(name)

def value(uri, sql):
    r = subprocess.run([PSQL, uri, '-X', '-q', '-t', '-A', '-c', sql], capture_output=True, text=True)
    return r.stdout.strip()

def run(uri, sql, check=True):
    r = subprocess.run([PSQL, uri, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-c', sql], capture_output=True, text=True)
    if check and r.returncode != 0:
        print('SQL ERROR:', r.stderr[:4000]); raise SystemExit(1)
    return r

def run_file(uri, path, check=True):
    r = subprocess.run([PSQL, uri, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', path], capture_output=True, text=True)
    if check and r.returncode != 0:
        print('FILE ERROR', path, ':', r.stderr[:6000]); raise SystemExit(1)
    return r

STUBS = r"""
create schema if not exists auth;
create schema if not exists extensions;
create role anon;
create role authenticated;
create role service_role;
create extension if not exists pgcrypto;

create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create or replace function public.mask_name(p_name text) returns text
language sql immutable as $$
  select case when coalesce(btrim(p_name),'') = '' then '익명'
              when length(p_name) = 1 then left(p_name,1) || '*'
              when length(p_name) = 2 then left(p_name,1) || '*'
              else left(p_name,1) || repeat('*', length(p_name)-2) || right(p_name,1) end
$$;

create table public.profiles (
  id uuid primary key, email text, nickname text, phone text,
  points integer not null default 0,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean language sql stable as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  title text not null, category text not null default '자체 스페셜',
  price integer not null check (price > 0), ticket_count integer not null,
  tiers jsonb not null default '[]'::jsonb,
  status text not null default 'open',
  seed text not null default 's', seed_hash text not null default 'h',
  last_one_label text, last_one_image text, last_one_desc text,
  last_one_winner_id uuid, last_one_winner_name text, last_one_won_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.tickets (
  id bigserial primary key,
  board_id uuid not null references public.boards(id) on delete cascade,
  n integer not null, status text not null default 'available',
  buyer_id uuid, buyer_name text, grade text, drawn_at timestamptz,
  is_last boolean not null default false, unique (board_id, n)
);

create table public.draws (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  board_id uuid not null references public.boards(id) on delete cascade,
  n integer not null, grade text, tier_label text,
  points integer not null default 0, item_status text,
  source text not null default 'code',
  is_last boolean not null default false, is_last_one boolean not null default false,
  seq bigserial, created_at timestamptz not null default now(), unique (board_id, n)
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  board_id uuid references public.boards(id) on delete cascade,
  used_at timestamptz, used_draw_id uuid, created_at timestamptz not null default now()
);

create table public.exchange_codes (
  code text primary key, board_id uuid references public.boards(id) on delete cascade,
  qty integer not null default 1, used_at timestamptz, used_by uuid, used_n integer
);

create table public.app_settings (key text primary key, value text);

create or replace function public.ticket_grade(p_seed text, p_ticket_count integer, p_tiers jsonb, p_n integer)
returns text language plpgsql immutable as $$
declare v_rn integer; v_grade text;
begin
  with hashed as (
    select g.n as n, encode(digest(p_seed || ':' || g.n::text, 'sha256'), 'hex') as hh
      from generate_series(1, p_ticket_count) as g(n)
  ), ranked as (select n, row_number() over (order by hh) as rn from hashed)
  select rn into v_rn from ranked where n = p_n;

  select t.tier->>'grade' into v_grade
    from jsonb_array_elements(p_tiers) with ordinality as t(tier, ord)
   where v_rn <= (select sum((t2.tier->>'count')::int)
                    from jsonb_array_elements(p_tiers) with ordinality as t2(tier, ord2)
                   where t2.ord2 <= t.ord)
   order by t.ord limit 1;
  return v_grade;
end $$;

grant usage on schema public to anon, authenticated;
"""

BOARD = """
insert into public.boards (id, title, price, ticket_count, seed, tiers)
values ('11111111-1111-1111-1111-111111111111', '테스트 판', 9900, 8, 'seedbonus',
        '[{"grade":"P","label":"990P","count":8,"points":990,"pointOnly":true,"points_awarded":990}]'::jsonb);
insert into public.tickets (board_id, n) select '11111111-1111-1111-1111-111111111111', g from generate_series(1,8) g;
insert into public.profiles (id, nickname, phone, points) values
  ('aaaaaaaa-0000-0000-0000-000000000001', '테스트에이', '01000000001', 0),
  ('bbbbbbbb-0000-0000-0000-000000000002', '테스트비', '01000000002', 0);
"""

def as_user(uid, sql):
    return "set local request.jwt.claim.sub = '%s'; %s" % (uid, sql)

def scenario_a():
    data = '/tmp/kj_bonus_a'
    subprocess.run(['rm', '-rf', data])
    srv = pgserver.get_server(data, cleanup_mode=None)
    uri = srv.get_uri()
    run(uri, STUBS)
    run(uri, BOARD)
    run_file(uri, MULTI)          # v4.2.5 draw_ticket 본문 + redeem_exchange_code
    run_file(uri, V447, check=False)  # v4.4.47 포인트내역 래퍼(일부 함수는 없어서 notice)
    run_file(uri, SQL)            # ★ 검증 대상
    print('A) v4.4.47 포인트내역이 있는 서버')

    ok('컬럼 생성', value(uri, "select count(*) from information_schema.columns where table_name='exchange_codes' and column_name='bonus_points'") == '1')
    ok('트리거 생성', value(uri, "select count(*) from pg_trigger where tgname='kj_grant_code_bonus'") == '1')
    ok('point_logs 사유 함수 존재', value(uri, "select to_regprocedure('public.kj_point_ctx(text,text,text)') is not null") == 't')

    # --- 1장 코드 + 4,000P
    run(uri, "insert into public.exchange_codes (code, board_id, qty, bonus_points) values ('KJ-AAAA-0001', '11111111-1111-1111-1111-111111111111', 1, 4000)")
    info = value(uri, as_user('aaaaaaaa-0000-0000-0000-000000000001',
        "select public.exchange_code_info('KJ-AAAA-0001')"))
    ok('code_info bonus_points=4000', '"bonus_points" : 4000' in info.replace('"bonus_points":4000', '"bonus_points" : 4000') or '"bonus_points":4000' in info.replace(' ', ''), info)

    out = value(uri, "begin; " + as_user('aaaaaaaa-0000-0000-0000-000000000001',
        "select public.draw_ticket('11111111-1111-1111-1111-111111111111', 1, null, 'KJ-AAAA-0001', false)") + "; commit;")
    ok('1장 draw 응답 bonus_points=4000', '"bonus_points": 4000' in out.replace('": ', '": '), out[:400])
    ok('1장 draw 후 포인트 4,990 (4,000 + P상 990)',
       value(uri, "select points from public.profiles where id='aaaaaaaa-0000-0000-0000-000000000001'") == '4990',
       value(uri, "select points from public.profiles where id='aaaaaaaa-0000-0000-0000-000000000001'"))
    ok('응답 points_balance = 4,990', '"points_balance": 4990' in out, out[:600])

    logs = value(uri, "select kind || '|' || delta || '|' || after_points || '|' || coalesce(reason,'') from public.point_logs order by id")
    ok('point_logs 사유(배송비 결제분)', 'bonus|4000|4000|배송비 결제분 4000P 자동 지급 (코드 KJ-AAAA-0001)' in logs, logs.replace('\n', ' / '))
    ok('point_logs P상 사유도 남음', 'draw|990|4990|' in logs, logs.replace('\n', ' / '))
    ok('코드 used_at 기록', value(uri, "select used_at is not null from public.exchange_codes where code='KJ-AAAA-0001'") == 't')

    # --- N장 코드 + 4,000P
    run(uri, "insert into public.exchange_codes (code, board_id, qty, bonus_points) values ('KJ-BBBB-0002', '11111111-1111-1111-1111-111111111111', 3, 4000)")
    out2 = value(uri, "begin; " + as_user('bbbbbbbb-0000-0000-0000-000000000002',
        "select public.redeem_exchange_code('KJ-BBBB-0002', '11111111-1111-1111-1111-111111111111')") + "; commit;")
    ok('N장 redeem bonus_points=4000', '"bonus_points": 4000' in out2, out2)
    ok('N장 redeem 뽑기권 3장', value(uri, "select count(*) from public.coupons where user_id='bbbbbbbb-0000-0000-0000-000000000002' and used_at is null") == '3')
    ok('N장 redeem 후 포인트 4,000', value(uri, "select points from public.profiles where id='bbbbbbbb-0000-0000-0000-000000000002'") == '4000')
    ok('N장 redeem 응답 points_balance=4000', '"points_balance": 4000' in out2, out2)

    # 같은 사람 재시도
    out3 = value(uri, "begin; " + as_user('bbbbbbbb-0000-0000-0000-000000000002',
        "select public.redeem_exchange_code('KJ-BBBB-0002', null)") + "; commit;")
    ok('재시도 already=true', '"already": true' in out3, out3)
    ok('재시도 추가 지급 없음', value(uri, "select points from public.profiles where id='bbbbbbbb-0000-0000-0000-000000000002'") == '4000')

    # 다른 사람이 사용 시도
    r = run(uri, "begin; " + as_user('aaaaaaaa-0000-0000-0000-000000000001',
        "select public.redeem_exchange_code('KJ-B BBB-0002', null)") + "; commit;", check=False)
    ok('다른 사람 사용 거부', r.returncode != 0 and '이미 사용된 코드' in r.stderr, r.stderr[:200])
    ok('거부 후 포인트 변화 없음', value(uri, "select points from public.profiles where id='aaaaaaaa-0000-0000-0000-000000000001'") == '4990')

    # --- bonus 0 코드 (방문수령)
    run(uri, "insert into public.exchange_codes (code, board_id, qty, bonus_points) values ('KJ-CCCC-0003', '11111111-1111-1111-1111-111111111111', 1, 0)")
    out4 = value(uri, "begin; " + as_user('bbbbbbbb-0000-0000-0000-000000000002',
        "select public.draw_ticket('11111111-1111-1111-1111-111111111111', 2, null, 'KJ-CCCC-0003', false)") + "; commit;")
    ok('bonus 0 코드는 bonus_points 미포함', 'bonus_points' not in out4, out4[:300])
    ok('bonus 0 코드 → P상 990만 적립 (4,990)', value(uri, "select points from public.profiles where id='bbbbbbbb-0000-0000-0000-000000000002'") == '4990')

    # --- 멱등: SQL 재실행
    before = value(uri, "select points from public.profiles where id='bbbbbbbb-0000-0000-0000-000000000002'")
    run_file(uri, SQL)
    after = value(uri, "select points from public.profiles where id='bbbbbbbb-0000-0000-0000-000000000002'")
    ok('SQL 2회 실행 안전(포인트 불변)', before == after, f'{before} -> {after}')
    ok('트리거 1개만 존재', value(uri, "select count(*) from pg_trigger where tgname='kj_grant_code_bonus'") == '1')
    srv.cleanup()

def scenario_b():
    data = '/tmp/kj_bonus_b'
    subprocess.run(['rm', '-rf', data])
    srv = pgserver.get_server(data, cleanup_mode=None)
    uri = srv.get_uri()
    run(uri, STUBS)
    run(uri, BOARD)
    run_file(uri, MULTI)   # v4.4.47 이전: draw_ticket 단일 함수, point_logs 없음
    run_file(uri, SQL)
    print('B) v4.4.47 포인트내역이 없는 서버 (SQL 만 먼저 돌린 경우)')
    run(uri, "insert into public.exchange_codes (code, board_id, qty, bonus_points) values ('KJ-DDDD-0004', '11111111-1111-1111-1111-111111111111', 1, 4000)")
    out = value(uri, "begin; " + as_user('aaaaaaaa-0000-0000-0000-000000000001',
        "select public.draw_ticket('11111111-1111-1111-1111-111111111111', 1, null, 'KJ-DDDD-0004', false)") + "; commit;")
    ok('B: 1장 draw 오류 없음 + bonus=4000', '"bonus_points": 4000' in out, out[:400])
    ok('B: 포인트 4,990', value(uri, "select points from public.profiles where id='aaaaaaaa-0000-0000-0000-000000000001'") == '4990')
    srv.cleanup()

scenario_a()
scenario_b()
print()
if FAILS:
    print('FAILED %d:' % len(FAILS), FAILS)
    sys.exit(1)
print('ALL CHECKS PASSED')
