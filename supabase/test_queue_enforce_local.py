#!/usr/bin/env python3
"""로컬 PostgreSQL 에서 kujiking_queue_enforce.sql 을 그대로 실행해 '마지막 10장 순번제 DB 강제 잠금'을 검증한다.

검증 항목
  · 잔여 11장 이상: 순번 없이 뽑기 OK, 순번 줄서기는 거부
  · 잔여 10장 이하: 순번에 없는 사람은 draw_ticket 이 예외로 거절 (낱장·통털이 동일 경로)
  · 차례인 사람: 연속 뽑기·통털이가 끊기지 않는다(트리거가 60초 연장)
  · 다른 사람: 매 장마다 거절되고, 쿠폰·포인트는 소모되지 않는다
  · [순번 취소](queue_leave_board) → 다음 사람에게 차례
  · 60초 만료 → 다음 사람에게 차례
  · 잔여 11장에서 5연뽑으로 10장 구간에 들어와도 그 뽑기가 끊기지 않는다
  · 0장이 되면 대기열이 비워지고 라스트원상이 지급된다
  · 두 번 실행해도 안전(멱등) · v4.4.47 포인트 내역 래퍼(draw_ticket → draw_ticket_core) 유지
  · RLS: 회원은 board_queue 직접 조회 불가, anon 은 상태 조회만
"""
import os, subprocess
import pgserver

SQL = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'kujiking_queue_enforce.sql')
DATA = '/tmp/kj_queue_enforce_test'
if os.path.exists(DATA):
    subprocess.run(['rm', '-rf', DATA])

srv = pgserver.get_server(DATA, cleanup_mode=None)
uri = srv.get_uri()
PSQL = '/usr/lib/postgresql/18/bin/psql'

FAILS = []

def psql(sql, check=True):
    r = subprocess.run([PSQL, uri, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-c', sql],
                       capture_output=True, text=True)
    if check and r.returncode != 0:
        print('SQL ERROR:', r.stderr[:4000]); raise SystemExit(1)
    return r

def psql_file(path):
    r = subprocess.run([PSQL, uri, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', path],
                       capture_output=True, text=True)
    if r.returncode != 0:
        print('FILE ERROR:', r.stderr[:4000]); raise SystemExit(1)
    return r

def ok(label, cond, detail=''):
    print(('  OK   ' if cond else '  FAIL ') + label + ('' if cond else ' :: ' + str(detail)[:400]))
    if not cond:
        FAILS.append(label)

def as_user(uid, sql, check=False):
    return psql(f"set local role authenticated;\nset request.jwt.claim.sub = '{uid}';\n" + sql, check=check)

def value(sql):
    return psql(sql).stdout.strip()

# ---------------------------------------------------------------- 스키마
psql("""
create schema if not exists auth;
create schema if not exists extensions;
create role anon;
create role authenticated;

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
  id uuid primary key,
  email text, nickname text, phone text,
  points integer not null default 0,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null default '자체 스페셜',
  price integer not null check (price > 0),
  ticket_count integer not null,
  tiers jsonb not null default '[]'::jsonb,
  status text not null default 'open',
  seed text not null default 's',
  seed_hash text not null default 'h',
  last_one_label text, last_one_image text, last_one_desc text,
  last_one_winner_id uuid references public.profiles(id) on delete set null,
  last_one_winner_name text,
  last_one_won_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.tickets (
  id bigserial primary key,
  board_id uuid not null references public.boards(id) on delete cascade,
  n integer not null,
  status text not null default 'available',
  buyer_id uuid references public.profiles(id) on delete set null,
  buyer_name text,
  grade text,
  drawn_at timestamptz,
  is_last boolean not null default false,
  unique (board_id, n)
);

create table public.draws (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  board_id uuid not null references public.boards(id) on delete cascade,
  n integer not null,
  grade text, tier_label text,
  points integer not null default 0,
  item_status text,
  source text not null default 'code',
  is_last boolean not null default false,
  is_last_one boolean not null default false,
  seq bigserial,
  created_at timestamptz not null default now(),
  unique (board_id, n)
);

create table public.coupons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  board_id uuid references public.boards(id) on delete cascade,
  used_at timestamptz,
  used_draw_id uuid,
  created_at timestamptz not null default now()
);

create table public.exchange_codes (
  code text primary key,
  board_id uuid references public.boards(id) on delete cascade,
  qty integer not null default 1,
  used_at timestamptz, used_by uuid, used_n integer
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
""")

# ---------------------------------------------------------------- SQL 1회차 (v4.4.47 이전 서버)
psql_file(SQL)
print('queue_enforce run OK (1st — draw_ticket_core 새로 만든 서버)')
ok('1회차: draw_ticket_core 생성',
   value("select to_regprocedure('public.draw_ticket_core(uuid, integer, uuid, text, boolean)') is not null") == 't')
ok('1회차: draw_ticket 노출', value("select to_regprocedure('public.draw_ticket(uuid, integer, uuid, text, boolean)') is not null") == 't')

# ---------------------------------------------------------------- v4.4.47 포인트 내역 래퍼를 흉내 낸 뒤 2회차
psql("""
create table public.point_logs (
  id bigserial primary key, user_id uuid, delta integer, kind text, reason text, created_at timestamptz default now()
);
create or replace function public.kj_point_ctx(p_kind text, p_reason text, p_ref text default null)
returns void language plpgsql as $$
begin
  insert into public.point_logs (user_id, delta, kind, reason)
  values (auth.uid(), 0, p_kind, p_reason);
end $$;
create or replace function public.draw_ticket(
  p_board_id uuid, p_ticket_no integer, p_coupon_id uuid default null,
  p_code text default null, p_use_points boolean default false
) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_res jsonb;
begin
  perform public.kj_point_ctx('draw', '래퍼 테스트', null);
  v_res := public.draw_ticket_core(p_board_id, p_ticket_no, p_coupon_id, p_code, p_use_points);
  return v_res;
end $$;
""")
psql_file(SQL)
print('queue_enforce run OK (2nd — v4.4.47 래퍼가 있는 서버, 멱등)')
ok('2회차: 래퍼 유지(포인트 내역 함수 살아 있음)',
   value("select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace "
         "where n.nspname='public' and p.proname='draw_ticket'") == '1')

# ---------------------------------------------------------------- 사용자·판
A = '11111111-1111-1111-1111-111111111111'
B = '22222222-2222-2222-2222-222222222222'
C = '33333333-3333-3333-3333-333333333333'
B1 = 'aaaaaaaa-0000-0000-0000-000000000001'
B2 = 'aaaaaaaa-0000-0000-0000-000000000002'
B3 = 'aaaaaaaa-0000-0000-0000-000000000003'

psql(f"""
insert into public.profiles (id, email, nickname, points) values
 ('{A}','a@test','박기남', 100000),
 ('{B}','b@test','김솔',   100000),
 ('{C}','c@test','이순신', 100000);

insert into public.boards (id, title, price, ticket_count, tiers, seed, last_one_label, last_one_desc)
values
 ('{B1}','순번 강제 테스트 20장', 9900, 20,
  '[{{"grade":"A","count":1,"label":"A상 피규어"}},{{"grade":"P","count":19,"label":"P상","points":990,"points_awarded":990}}]',
  'seed-b1', '라스트원 피규어', '마지막 1장 보너스'),
 ('{B2}','경계 12장 테스트', 9900, 12,
  '[{{"grade":"A","count":1,"label":"A상 피규어"}},{{"grade":"P","count":11,"label":"P상","points":990,"points_awarded":990}}]',
  'seed-b2', '라스트원 피규어', '마지막 1장 보너스'),
 ('{B3}','11장 테스트', 9900, 20,
  '[{{"grade":"A","count":1,"label":"A상 피규어"}},{{"grade":"P","count":19,"label":"P상","points":990,"points_awarded":990}}]',
  'seed-b3', '라스트원 피규어', '마지막 1장 보너스');

insert into public.tickets (board_id, n) select '{B1}', g from generate_series(1,20) g;
insert into public.tickets (board_id, n) select '{B2}', g from generate_series(1,12) g;
insert into public.tickets (board_id, n) select '{B3}', g from generate_series(1,20) g;

-- 판매된 것처럼 미리 채워 두기 (draws 없이)
update public.tickets set status='sold', drawn_at=now()
 where board_id='{B1}' and n <= 10;
update public.tickets set status='sold', drawn_at=now()
 where board_id='{B3}' and n <= 9;
""")

def coupons(uid, board, n):
    psql(f"""insert into public.coupons (user_id, board_id)
             select '{uid}', '{board}' from generate_series(1,{n});""")

coupons(A, B1, 20); coupons(B, B1, 20); coupons(C, B1, 20)
coupons(A, B2, 12); coupons(B, B2, 12)
coupons(A, B3, 20); coupons(B, B3, 20)

def draw(uid, board, n, use_points=False):
    """뽑기 1회 — (성공여부, 응답/오류문)"""
    col = 'p_use_points' if use_points else 'p_code'
    val = 'true' if use_points else "''"
    return as_user(uid, f"""
      select public.draw_ticket('{board}', {n},
        (select id from public.coupons where user_id='{uid}' and board_id='{board}' and used_at is null order by created_at limit 1),
        null, {'true' if use_points else 'false'});
    """)

def used_coupons(uid, board):
    return int(value(f"select count(*) from public.coupons where user_id='{uid}' and board_id='{board}' and used_at is not null"))

# ---------------------------------------------------------------- 1) 잔여 11장: 순번 없이 뽑기 OK
print('\n[1] 잔여 11장 — 순번 없이 뽑기')
r = as_user(B, f"select public.queue_join_board('{B3}');")
ok('11장: 순번 줄서기 거부', r.returncode != 0 and '마지막 10장' in (r.stderr or ''), (r.stderr or '')[:200])
r = draw(A, B3, 10)
ok('11장: 대기열 없이 뽑기 성공', r.returncode == 0, (r.stderr or '')[:300])

# ---------------------------------------------------------------- 2) 잔여 10장: 순번 없으면 거절
print('\n[2] 잔여 10장 — 순번 없는 사람은 거절')
before = used_coupons(A, B1)
r = draw(A, B1, 11)
ok('10장: 순번 없이 뽑기 거절', r.returncode != 0 and '순번 줄서기 후' in (r.stderr or ''), (r.stderr or '')[:300])
ok('10장: 거절 시 쿠폰 미소모', used_coupons(A, B1) == before)
r = draw(A, B1, 11, use_points=True)
ok('10장: 포인트 뽑기도 거절', r.returncode != 0 and '순번 줄서기 후' in (r.stderr or ''), (r.stderr or '')[:300])
ok('10장: 거절 시 포인트 미차감', value(f"select points from public.profiles where id='{A}'") == '100000')

# ---------------------------------------------------------------- 3) 줄서기 → 차례 → 연속 뽑기
print('\n[3] A 줄서기 → 1장 뽑기 → 60초 안 연속 뽑기')
r = as_user(A, f"select public.queue_join_board('{B1}');")
ok('A 줄서기: 내 차례', '"is_turn": true' in r.stdout, r.stdout[:300])
r = draw(A, B1, 11)
ok('A 1장 뽑기 성공', r.returncode == 0, (r.stderr or '')[:300])
ok('A 차례 유지(트리거가 삭제하지 않음)', value(f"select count(*) from public.board_queue where board_id='{B1}' and user_id='{A}'") == '1')
ok('A 차례 타이머 60초 새로', value(f"select (now() - turn_started_at) < interval '10 seconds' from public.board_queue where board_id='{B1}' and user_id='{A}'") == 't')

r = draw(A, B1, 12)
ok('A 연속 2장째 성공(통털이 이어가기)', r.returncode == 0, (r.stderr or '')[:300])

# B 는 줄서기 전 — 거절
r = draw(B, B1, 13)
ok('B(순번 없음) 3장째 거절', r.returncode != 0 and '순번 줄서기 후' in (r.stderr or ''), (r.stderr or '')[:300])

# ---------------------------------------------------------------- 4) 다른 사람은 매 장 거절
print('\n[4] B 줄서기(2번째) — A 차례 동안 B 는 통털이도 거절')
r = as_user(B, f"select public.queue_join_board('{B1}');")
ok('B 줄서기: 대기 2번째', '"is_turn": false' in r.stdout and '"ahead": 1' in r.stdout, r.stdout[:300])
r = draw(B, B1, 13)
ok('B 거절(차례 아님)', r.returncode != 0 and '순번 줄서기 후' in (r.stderr or ''), (r.stderr or '')[:300])
r = draw(B, B1, 14, use_points=True)
ok('B 포인트 뽑기도 거절', r.returncode != 0 and '순번 줄서기 후' in (r.stderr or ''), (r.stderr or '')[:300])
ok('B 쿠폰·포인트 그대로', used_coupons(B, B1) == 0 and value(f"select points from public.profiles where id='{B}'") == '100000')

# ---------------------------------------------------------------- 5) A 순번 반납 → B 차례
print('\n[5] A 순번 반납 → B 차례')
r = as_user(A, f"select public.queue_leave_board('{B1}');")
ok('A 반납', r.returncode == 0, (r.stderr or '')[:200])
r = as_user(B, f"select public.queue_board_status('{B1}');")
ok('B 내 차례 됨', '"is_turn": true' in r.stdout, r.stdout[:300])
r = draw(B, B1, 13)
ok('B 뽑기 성공', r.returncode == 0, (r.stderr or '')[:300])

# ---------------------------------------------------------------- 6) 60초 만료 → 다음 사람
print('\n[6] 60초 무응답 만료 → 다음 사람')
r = as_user(C, f"select public.queue_join_board('{B1}');")
ok('C 줄서기(대기)', '"is_turn": false' in r.stdout, r.stdout[:200])
psql(f"update public.board_queue set turn_started_at = now() - interval '61 seconds' where board_id='{B1}' and user_id='{B}';")
r = as_user(C, f"select public.queue_board_status('{B1}');")
ok('만료 후 C 차례', '"is_turn": true' in r.stdout, r.stdout[:400])
r = draw(B, B1, 14)
ok('만료된 B 거절', r.returncode != 0 and '순번 줄서기 후' in (r.stderr or ''), (r.stderr or '')[:300])

# ---------------------------------------------------------------- 7) 순번 줄서기 = 60초 새로 (뽑기 창 결제 중 만료 방지)
print('\n[7] 내 차례에서 다시 줄서기 → 60초 새로')
psql(f"update public.board_queue set turn_started_at = now() - interval '55 seconds' where board_id='{B1}' and user_id='{C}';")
r = as_user(C, f"select public.queue_join_board('{B1}');")
ok('C 차례 유지 + 타이머 새로', '"is_turn": true' in r.stdout and
   value(f"select (now() - turn_started_at) < interval '10 seconds' from public.board_queue where board_id='{B1}' and user_id='{C}'") == 't', r.stdout[:300])

# ---------------------------------------------------------------- 8) 통털이: 차례인 사람이 남은 장수 전부
print('\n[8] 통털이 — 차례인 C 가 남은 7장 전부')
left = int(value(f"select count(*) from public.tickets where board_id='{B1}' and status='available'"))
print('   남은 장수:', left)
ok('남은 7장', left == 7)
n_left = 15
for i in range(left):
    r = draw(C, B1, n_left + i)
    if r.returncode != 0:
        print('   실패:', (r.stderr or '')[:300]); break
ok('통털이 7장 연속 성공', r.returncode == 0)
ok('판 0장 → 대기열 비움', value(f"select count(*) from public.board_queue where board_id='{B1}'") == '0')
ok('라스트원상 지급', value(f"select last_one_winner_id = '{C}' from public.boards where id='{B1}'") == 't')
ok('LAST 보너스 행', value(f"select count(*) from public.draws where board_id='{B1}' and is_last_one") == '1')

# ---------------------------------------------------------------- 9) 경계: 12장에서 5연뽑이 10장 구간으로 들어와도 계속
print('\n[9] 잔여 12장에서 5연뽑 → 10장 구간에 들어와도 그 뽑기는 계속')
for i in range(5):
    r = draw(A, B2, 1 + i)
    if r.returncode != 0:
        print('   실패:', (r.stderr or '')[:300]); break
ok('A 5장 연속 성공(경계 통과)', r.returncode == 0)
ok('경계: 10장 진입 후 A 가 차례', value(f"select count(*) from public.board_queue where board_id='{B2}' and user_id='{A}' and turn_started_at is not null") == '1')
r = draw(B, B2, 6)
ok('경계: B 거절', r.returncode != 0 and '순번 줄서기 후' in (r.stderr or ''), (r.stderr or '')[:300])

# ---------------------------------------------------------------- 10) 기존 기능 유지
print('\n[10] 기존 기능 유지 (N장 코드 · 남의 판 쿠폰 · >10장 포인트 뽑기)')
r = as_user(B, f"select public.queue_leave_board('{B2}');")
psql(f"""insert into public.exchange_codes (code, qty) values ('AAAA1111', 5);
         insert into public.coupons (user_id, board_id) values ('{B}', '{B3}');""")
r = as_user(B, f"select public.draw_ticket('{B2}', 7, null, 'AAAA1111', false);")
ok('N장 코드는 1장 뽑기에서 거절', r.returncode != 0 and '뽑기권 5장 코드' in (r.stderr or ''), (r.stderr or '')[:300])
ok('N장 코드 미소모', value("select used_at is null from public.exchange_codes where code='AAAA1111'") == 't')
r = draw(B, B3, 11, use_points=True)
ok('11장: 포인트 뽑기 성공', r.returncode == 0, (r.stderr or '')[:300])
ok('래퍼가 포인트 내역 남김', int(value("select count(*) from public.point_logs where kind='draw'")) >= 1)

# ---------------------------------------------------------------- 11) RLS
print('\n[11] RLS')
r = as_user(B, "select count(*) from public.board_queue;")
ok('회원: board_queue 직접 조회 차단', r.returncode != 0, (r.stdout or '')[:120])
r = psql(f"set local role anon;\nselect public.queue_board_status('{B2}');")
ok('anon: 상태 조회 가능', r.returncode == 0, (r.stderr or '')[:200])
r = psql(f"set local role anon;\nselect public.queue_join_board('{B2}');")
ok('anon: 줄서기 차단', r.returncode != 0, (r.stdout or '')[:200])
r = psql(f"set local role authenticated;\nset request.jwt.claim.sub='{B}';\nselect public.board_queue_tick('{B2}');")
ok('회원: tick 직접 호출 차단', r.returncode != 0, (r.stdout or '')[:200])

srv.cleanup()
print('\n=== ' + ('모두 통과' if not FAILS else ('실패 %d건: %s' % (len(FAILS), FAILS))) + ' ===')
raise SystemExit(1 if FAILS else 0)
