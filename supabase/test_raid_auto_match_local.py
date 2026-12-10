#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""로컬 PostgreSQL 에서 kj_raid_sell_slot '휴대폰 자동 매칭'을 그대로 검증한다.

    python3 supabase/test_raid_auto_match_local.py

- raid_open_ready.sql(5분 오픈·오픈 준비완료)을 먼저 적용한 뒤 이번 마이그레이션을 실행한다(실서버와 같은 순서).
- 실서버에서는 song_kj_raid_sell_slot 이 service_role 전용으로 호출되고,
  앱은 my_draws_safe / board_sold_rows 로만 등급을 본다. 여기서는 그 계약을 로컬에서 재현한다.
- 실 DB·실문자·실결제 없음.
"""
import os
import subprocess
import sys

import pgserver

HERE = os.path.dirname(os.path.abspath(__file__))
OPEN_READY = os.path.join(HERE, 'raid_open_ready.sql')
AUTO_MATCH = os.path.join(HERE, 'kujiking_raid_auto_match.sql')
PSQL = '/usr/lib/postgresql/18/bin/psql'
BOARD = '11111111-1111-1111-1111-111111111111'
BOARD_NORMAL = '22222222-2222-2222-2222-222222222222'
U_SINGLE = 'aaaaaaaa-0000-0000-0000-000000000001'
U_DUP1 = 'aaaaaaaa-0000-0000-0000-000000000002'
U_DUP2 = 'aaaaaaaa-0000-0000-0000-000000000003'
U_OTHER = 'aaaaaaaa-0000-0000-0000-000000000004'
BOARD_ONE = '33333333-3333-3333-3333-333333333333'
U_ONE = 'aaaaaaaa-0000-0000-0000-000000000005'
# 임시 DB 위치 — 이 샌드박스는 /tmp 가 128MB tmpfs 라 KJ_TEST_DB_ROOT 로 옮겨 쓴다
DATA_ROOT = os.environ.get('KJ_TEST_DB_ROOT', '/tmp')

FAILS = []


def ok(name, cond, detail=''):
    if cond:
        print('  PASS ' + name)
    else:
        print('  FAIL ' + name + ('  ← ' + str(detail) if detail else ''))
        FAILS.append(name)


# ── 로컬 DB 준비 (Supabase 의 auth/role/pgcrypto 만 흉내) ─────────────────
STUBS = r"""
create schema if not exists auth;
create schema if not exists extensions;
-- pgcrypto(contrib)는 로컬 pgserver 배포판에 없다 — 등급 판정은 아래 ticket_grade 스텁을 쓴다
do $r$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $r$;

create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;

create or replace function public.mask_name(p_name text)
returns text language sql immutable as $$
  select case
    when p_name is null or length(btrim(p_name)) = 0 then '익명'
    when length(p_name) = 1 then left(p_name, 1) || '*'
    when length(p_name) = 2 then left(p_name, 1) || '*'
    else left(p_name, 1) || repeat('*', length(p_name) - 2) || right(p_name, 1)
  end;
$$;

create or replace function public.is_admin() returns boolean language plpgsql stable as $$
begin
  return coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
end $$;

create table public.profiles (
  id         uuid primary key,
  email      text,
  nickname   text not null default '쿠지팬',
  phone      text,
  is_admin   boolean not null default false,
  points     integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.boards (
  id             uuid primary key default gen_random_uuid(),
  title          text not null,
  category       text not null default '자체 스페셜',
  cover          text,
  price          integer not null default 1000,
  ticket_count   integer not null,
  tiers          jsonb not null,
  last_one_label text, last_one_image text, last_one_desc text, manual jsonb,
  status         text not null default 'open',
  seed           text not null default 'seed',
  seed_hash      text not null default 'hash',
  created_at     timestamptz not null default now(),
  sealed_at      timestamptz not null default now(),
  board_mode     text not null default 'normal',
  raid_reveal_at timestamptz,
  raid_notified_at timestamptz,
  raid_reveal_seconds integer default 300
);

create table public.tickets (
  id         bigserial primary key,
  board_id   uuid not null references public.boards(id) on delete cascade,
  n          integer not null,
  status     text not null default 'available',
  buyer_id   uuid references public.profiles(id) on delete set null,
  buyer_name text,
  grade      text,
  drawn_at   timestamptz,
  buyer_avatar text,
  is_last    boolean not null default false,
  unique (board_id, n)
);

create table public.exchange_codes (
  code       text primary key,
  board_id   uuid references public.boards(id) on delete cascade,
  note       text,
  qty        integer not null default 1,
  bonus_points integer not null default 0,
  created_at timestamptz default now(),
  used_at    timestamptz,
  used_by    uuid references public.profiles(id) on delete set null,
  used_n     integer
);

create table public.draws (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles(id) on delete set null,
  board_id    uuid not null references public.boards(id) on delete cascade,
  n           integer not null,
  grade       text,
  tier_label  text,
  points      integer not null default 0,
  item_status text,
  source      text not null default 'code',
  is_last     boolean not null default false,
  is_last_one boolean not null default false,
  is_middle_one boolean not null default false,
  seq         bigserial,
  created_at  timestamptz not null default now(),
  unique (board_id, n)
);

-- 실서버 ticket_grade 대신 '번호 → 등급'을 고정한 스텁(등급 판정 자체는 이번 변경 대상이 아니다)
create or replace function public.ticket_grade(
  p_seed text, p_ticket_count integer, p_tiers jsonb, p_n integer
) returns text language sql immutable as $$
  select case p_n when 2 then 'A' when 3 then 'B' else 'P' end;
$$;

-- raid_mode.sql 의 kj_raid_locked 와 같은 규칙
create or replace function public.kj_raid_locked(p_board_id uuid)
returns boolean language sql stable security definer set search_path = public, extensions as $$
  select coalesce((
    select (b.board_mode = 'raid') and (b.status <> 'closed')
           and (b.raid_reveal_at is null or now() < b.raid_reveal_at)
      from public.boards b where b.id = p_board_id), false);
$$;

-- raid_mode.sql 의 완판 트리거와 같은 규칙(마지막 1장 → raid_reveal_at)
create or replace function public.kj_raid_on_sold() returns trigger
language plpgsql security definer set search_path = public, extensions as $$
declare v_board public.boards%%rowtype; v_left integer := 0; v_secs integer := 180;
begin
  if new.status <> 'sold' or coalesce(old.status, '') = 'sold' then return new; end if;
  select * into v_board from public.boards where id = new.board_id for update;
  if not found then return new; end if;
  if v_board.board_mode <> 'raid' or v_board.raid_reveal_at is not null then return new; end if;
  select count(*) into v_left from public.tickets where board_id = new.board_id and status = 'available';
  if v_left = 0 then
    v_secs := greatest(10, least(3600, coalesce(v_board.raid_reveal_seconds, 300)));
    update public.boards set raid_reveal_at = now() + make_interval(secs => v_secs) where id = new.board_id;
  end if;
  return new;
end $$;
create trigger kj_raid_sold_out after update of status on public.tickets
  for each row execute function public.kj_raid_on_sold();

-- 앱이 등급을 보는 두 경로(실서버 raid_mode.sql 과 같은 마스킹 조건식)
create or replace view public.my_draws_safe
with (security_invoker = off, security_barrier = true) as
select d.id, d.user_id, d.board_id, d.n,
       case when public.kj_raid_locked(d.board_id) then null else d.grade end      as grade,
       case when public.kj_raid_locked(d.board_id) then null else d.tier_label end as tier_label,
       case when public.kj_raid_locked(d.board_id) then 0    else d.points end     as points,
       d.item_status, d.source, d.is_last, d.is_last_one, d.created_at
  from public.draws d
 where d.user_id = auth.uid();

create or replace function public.board_sold_rows(p_board_id uuid)
returns table (board_id uuid, n integer, status text, buyer_name text, grade text)
language sql stable security definer set search_path = public, extensions as $$
  select t.board_id, t.n, t.status, t.buyer_name,
         case when public.kj_raid_locked(t.board_id) then null else t.grade end
    from public.tickets t
   where t.board_id = p_board_id and t.status = 'sold';
$$;

insert into public.profiles (id, nickname, phone, points) values
  ('%s', '한명',  '010-1111-2222', 0),
  ('%s', '중복가', '01033334444',   0),
  ('%s', '중복나', '010-3333-4444', 0),
  ('%s', '다른사람', '01077778888', 0),
  ('%s', '한장손님', '010-2222-3333', 0);

insert into public.boards (id, title, ticket_count, tiers, board_mode, raid_reveal_seconds, seed)
values ('%s', '테스트 4구 토벌전', 4,
  '[{"grade":"P","label":"990P","count":2,"points":990,"pointOnly":true,"points_awarded":990},
    {"grade":"A","label":"A상 피규어","count":1,"points":4900,"points_awarded":4900},
    {"grade":"B","label":"B상 키링","count":1,"points":0}]'::jsonb,
  'raid', 300, 'seed-auto-match');

insert into public.boards (id, title, ticket_count, tiers, board_mode, seed)
values ('%s', '일반 판', 2,
  '[{"grade":"A","label":"A상","count":2,"points":0}]'::jsonb, 'normal', 'seed-normal');

insert into public.boards (id, title, ticket_count, tiers, board_mode, raid_reveal_seconds, seed)
values ('%s', '1구 테스트', 1,
  '[{"grade":"P","label":"990P","count":1,"points":990,"pointOnly":true,"points_awarded":990}]'::jsonb,
  'raid', 300, 'seed-one');

insert into public.tickets (board_id, n) select '%s', g from generate_series(1, 4) g;
insert into public.tickets (board_id, n) select '%s', g from generate_series(1, 2) g;
insert into public.tickets (board_id, n) values ('%s', 1);
""" % (U_SINGLE, U_DUP1, U_DUP2, U_OTHER, U_ONE, BOARD, BOARD_NORMAL, BOARD_ONE, BOARD, BOARD_NORMAL, BOARD_ONE)


def psql(uri, sql, check=True):
    r = subprocess.run([PSQL, uri, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-t', '-A', '-c', sql],
                       capture_output=True, text=True)
    if check and r.returncode != 0:
        print('SQL ERROR:', r.stderr[:4000])
        raise SystemExit(1)
    return r


def psql_file(uri, path, check=True):
    r = subprocess.run([PSQL, uri, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', path],
                       capture_output=True, text=True)
    if check and r.returncode != 0:
        print('FILE ERROR:', path, r.stderr[:4000])
        raise SystemExit(1)
    return r


def val(uri, sql):
    r = psql(uri, sql)
    return r.stdout.strip()


def one(uri, sql):
    """json/jsonb 한 줄 결과를 공백 제거해 돌려준다."""
    return val(uri, sql).replace(' ', '')


def as_user(uid, sql):
    return "set local request.jwt.claim.sub = '%s'; %s" % (uid, sql)


def sell(uri, n, phone, name='김손님', board=BOARD, check=True):
    return psql(uri, "select public.kj_raid_sell_slot('%s', %d, '%s', '%s', 'O%s')"
                % (board, n, name, phone, n), check=check)


def claim(uri, uid, code, board=BOARD, check=True):
    return psql(uri, "begin; " + as_user(uid, "select public.kj_raid_claim_slot('%s', '%s')" % (board, code)) + "; commit;",
                check=check)


def main():
    data = os.path.join(DATA_ROOT, 'kj_auto_match')
    subprocess.run(['rm', '-rf', data])
    srv = pgserver.get_server(data, cleanup_mode=None)
    uri = srv.get_uri()

    psql(uri, STUBS)
    # 실서버와 같은 순서: 5분 오픈 마이그레이션 → 이번 자동 매칭 마이그레이션
    psql_file(uri, OPEN_READY)
    psql_file(uri, AUTO_MATCH)

    print('\n[0] 적용·권한')
    ok('security definer', val(uri, "select prosecdef from pg_proc where proname='kj_raid_sell_slot'") == 't')
    ok('service_role 실행 가능',
       val(uri, "select has_function_privilege('service_role','public.kj_raid_sell_slot(uuid,integer,text,text,text)','execute')") == 't')
    ok('anon 실행 불가',
       val(uri, "select has_function_privilege('anon','public.kj_raid_sell_slot(uuid,integer,text,text,text)','execute')") == 'f')
    ok('authenticated 실행 불가',
       val(uri, "select has_function_privilege('authenticated','public.kj_raid_sell_slot(uuid,integer,text,text,text)','execute')") == 'f')

    print('\n[1] 자동 매칭 성공 — 번호가 정확히 1명(P상)')
    psql(uri, "insert into public.exchange_codes (code, board_id, slot_n, note) values ('KJ-AUTO-0001','%s',1,'사전 코드')" % BOARD)
    out = one(uri, "select public.kj_raid_sell_slot('%s', 1, '김손님', '010-1111-2222', 'O1')" % BOARD)
    ok('auto_matched=true', '"auto_matched":true' in out, out)
    ok('matched_user_id=한명', '"matched_user_id":"%s"' % U_SINGLE in out, out)
    ok('auto_match=ok', '"auto_match":"ok"' in out, out)
    ok('draw_created=true', '"draw_created":true' in out, out)
    ok('응답에 등급/등급명 없음', ('"grade"' not in out) and ('"tier_label"' not in out) and ('"points"' not in out), out)
    ok('tickets.buyer_id 자동 연결',
       val(uri, "select buyer_id::text from public.tickets where board_id='%s' and n=1" % BOARD) == U_SINGLE)
    ok('tickets.buyer_phone 숫자만', val(uri, "select buyer_phone from public.tickets where board_id='%s' and n=1" % BOARD) == '01011112222')
    d = val(uri, "select user_id::text||'|'||grade||'|'||points||'|'||item_status||'|'||source||'|'||is_last "
                 "from public.draws where board_id='%s' and n=1" % BOARD)
    ok('draws: 한명 · P상 990 · 포인트지급 · code · is_last=false',
       d == '%s|P|990|포인트지급|code|false' % U_SINGLE, d)
    ok('프로필 포인트 +990', val(uri, "select points from public.profiles where id='%s'" % U_SINGLE) == '990')
    c = val(uri, "select coalesce(used_by::text,'-')||'|'||(used_at is not null)||'|'||coalesce(used_n::text,'-') "
                 "from public.exchange_codes where code='KJ-AUTO-0001'")
    ok('같은 번호 기존 코드 소진(used_by=한명)', c == '%s|true|1' % U_SINGLE, c)

    print('\n[2] 자동 매칭 성공 — A상(4,900P)·번호 형식 달라도 일치')
    out = one(uri, "select public.kj_raid_sell_slot('%s', 2, '김손님', '010 1111 2222', 'O2')" % BOARD)
    ok('auto_matched=true', '"auto_matched":true' in out, out)
    ok('draws n=2 A상 4900', val(uri, "select grade||'|'||points from public.draws where board_id='%s' and n=2" % BOARD) == 'A|4900')
    ok('포인트 990+4900=5890', val(uri, "select points from public.profiles where id='%s'" % U_SINGLE) == '5890')

    print('\n[2b] 오픈 전 봉인 — 자동 매칭 카드도 등급·등급명·포인트가 안 보인다')
    mine = val(uri, "begin; " + as_user(U_SINGLE,
        "select coalesce(grade,'NULL')||'|'||coalesce(tier_label,'NULL')||'|'||points "
        "from public.my_draws_safe where board_id='%s' and n in (1,2) order by n" % BOARD) + "; commit;")
    ok('내 보관함(my_draws_safe): 2건 모두 등급 NULL·포인트 0',
       mine.split('\n') == ['NULL|NULL|0', 'NULL|NULL|0'], mine)
    board_rows = val(uri, "select n||':'||coalesce(grade,'NULL') from public.board_sold_rows('%s') order by n" % BOARD)
    ok('번호판(board_sold_rows): 등급 NULL', 'P' not in board_rows and 'A' not in board_rows
       and board_rows.split('\n') == ['1:NULL', '2:NULL'], board_rows)
    ok('같은 카드 item_status 는 포인트지급(기존과 동일 · claim 도 같다)',
       val(uri, "begin; " + as_user(U_SINGLE,
           "select item_status from public.my_draws_safe where board_id='%s' and n=1" % BOARD) + "; commit;") == '포인트지급')

    print('\n[3] 코드가 나중에 만들어져도 중복 지급 없음(같은 사람이 코드 입력)')
    psql(uri, "insert into public.exchange_codes (code, board_id, slot_n) values ('KJ-AUTO-0002','%s',2)" % BOARD)
    out = one(uri, "begin; " + as_user(U_SINGLE, "select public.kj_raid_claim_slot('%s','KJ-AUTO-0002')" % BOARD) + "; commit;")
    ok('이미=true(중복 지급 없음)', '"already":true' in out, out)
    ok('포인트 그대로 5890', val(uri, "select points from public.profiles where id='%s'" % U_SINGLE) == '5890')
    ok('draws 2건 그대로', val(uri, "select count(*) from public.draws where board_id='%s'" % BOARD) == '2')

    print('\n[4] 가입 회원 없음 → 자동 매칭 생략(예전 코드 등록 경로)')
    out = one(uri, "select public.kj_raid_sell_slot('%s', 3, '비회원', '010-9999-8888', 'O3')" % BOARD)
    ok('auto_matched=false', '"auto_matched":false' in out, out)
    ok('auto_match=no_profile', '"auto_match":"no_profile"' in out, out)
    ok('matched_user_id=null', '"matched_user_id":null' in out, out)
    ok('buyer_id NULL', val(uri, "select coalesce(buyer_id::text,'NULL') from public.tickets where board_id='%s' and n=3" % BOARD) == 'NULL')
    ok('draws 없음', val(uri, "select count(*) from public.draws where board_id='%s' and n=3" % BOARD) == '0')
    ok('남은 1장 · sold_out=false',
       ('"remaining":1' in out) and ('"sold_out":false' in out), out)
    psql(uri, "insert into public.exchange_codes (code, board_id, slot_n) values ('KJ-AUTO-0003','%s',3)" % BOARD)
    out = one(uri, "begin; " + as_user(U_OTHER, "select public.kj_raid_claim_slot('%s','KJ-AUTO-0003')" % BOARD) + "; commit;")
    ok('손님이 코드로 직접 등록 ok', '"ok":true' in out, out)
    ok('B상은 포인트 0 · 보관중',
       val(uri, "select grade||'|'||points||'|'||item_status from public.draws where board_id='%s' and n=3" % BOARD) == 'B|0|보관중')

    print('\n[5] 번호 중복(2명) → 절대 임의 귀속하지 않음')
    out = one(uri, "select public.kj_raid_sell_slot('%s', 4, '중복손님', '01033334444', 'O4')" % BOARD)
    ok('auto_matched=false', '"auto_matched":false' in out, out)
    ok('auto_match=duplicate_phone', '"auto_match":"duplicate_phone"' in out, out)
    ok('buyer_id NULL(오매칭 없음)',
       val(uri, "select coalesce(buyer_id::text,'NULL') from public.tickets where board_id='%s' and n=4" % BOARD) == 'NULL')
    ok('중복 두 사람 포인트 0 그대로',
       val(uri, "select sum(points) from public.profiles where id in ('%s','%s')" % (U_DUP1, U_DUP2)) == '0')
    ok('완판 → 5분 타이머', val(uri, "select (raid_reveal_at - now()) between interval '4 minutes' and interval '5 minutes' "
                                 "from public.boards where id='%s'" % BOARD) == 't')
    ok('자동 매칭 안 된 마지막 장은 카드 자체가 없다(is_last 0건)',
       val(uri, "select count(*) from public.draws where board_id='%s' and is_last" % BOARD) == '0')
    out = one(uri, "select public.kj_raid_sell_slot('%s', 1, '한장손님', '010-2222-3333', 'ONE1')" % BOARD_ONE)
    ok('1구 판 마지막 장 → is_last=true·sold_out=true (다른 회원에게 매칭)',
       ('"sold_out":true' in out) and ('"matched_user_id":"%s"' % U_ONE in out) and
       val(uri, "select is_last from public.draws where board_id='%s' and n=1" % BOARD_ONE) == 't', out)
    ok('1구 판 손님 포인트 +990 (한장손님)',
       val(uri, "select points from public.profiles where id='%s'" % U_ONE) == '990')

    print('\n[6] 재호출(같은 번호 두 번 주문) → 중복 지급 없음')
    out = one(uri, "select public.kj_raid_sell_slot('%s', 1, '김손님', '010-1111-2222', 'O1-again')" % BOARD)
    ok('reason=taken', '"reason":"taken"' in out, out)
    ok('draws 여전히 3건', val(uri, "select count(*) from public.draws where board_id='%s'" % BOARD) == '3')
    ok('포인트 그대로 5890', val(uri, "select points from public.profiles where id='%s'" % U_SINGLE) == '5890')

    print('\n[7] 오픈 전 취소 → 자동 매칭 흔적까지 전부 원복')
    out = one(uri, "select public.kj_raid_cancel_slot('%s', 1, 'KJ-AUTO-0001', '고객 취소')" % BOARD)
    ok('reopened=true', '"reopened":true' in out, out)
    ok('tickets n=1 원복',
       val(uri, "select status||'|'||coalesce(buyer_id::text,'NULL')||'|'||coalesce(buyer_phone,'NULL')||'|'||coalesce(grade,'NULL') "
                "from public.tickets where board_id='%s' and n=1" % BOARD) == 'available|NULL|NULL|NULL')
    ok('draws n=1 삭제', val(uri, "select count(*) from public.draws where board_id='%s' and n=1" % BOARD) == '0')
    ok('P상 포인트 회수(5890-990=4900)', val(uri, "select points from public.profiles where id='%s'" % U_SINGLE) == '4900')
    ok('코드 used_at 유지(재사용 불가)',
       val(uri, "select used_at is not null from public.exchange_codes where code='KJ-AUTO-0001'") == 't')
    ok('5분 타이머 해제(미완판 복귀)',
       val(uri, "select coalesce(raid_reveal_at::text,'NULL') from public.boards where id='%s'" % BOARD) == 'NULL')
    ok('준비완료 도장 0', val(uri, "select count(*) from public.raid_ready where board_id='%s'" % BOARD) == '0')

    print('\n[8] 취소된 번호 재판매 → 새 손님에게 다시 자동 매칭')
    out = one(uri, "select public.kj_raid_sell_slot('%s', 1, '새손님', '010-7777-8888', 'O5')" % BOARD)
    ok('auto_matched=true(다른사람)', '"matched_user_id":"%s"' % U_OTHER in out, out)
    ok('draws n=1 다시 생성', val(uri, "select user_id::text from public.draws where board_id='%s' and n=1" % BOARD) == U_OTHER)

    print('\n[9] 오픈 후 취소 → 번호·코드 차단(자동 매칭 건도 동일)')
    psql(uri, "update public.boards set raid_reveal_at = now() - interval '1 second' where id='%s'" % BOARD)
    out = one(uri, "select public.kj_raid_cancel_slot('%s', 1, null, '오픈 후 취소')" % BOARD)
    ok('blocked=true · after_open=true', ('"blocked":true' in out) and ('"after_open":true' in out), out)
    ok('번호 유지(sold)', val(uri, "select status from public.tickets where board_id='%s' and n=1" % BOARD) == 'sold')
    ok('draws 유지', val(uri, "select count(*) from public.draws where board_id='%s' and n=1" % BOARD) == '1')

    print('\n[9b] 오픈 후 — 같은 카드의 등급이 공개된다')
    opened = val(uri, "begin; " + as_user(U_OTHER,
        "select coalesce(grade,'NULL')||'|'||points from public.my_draws_safe where board_id='%s' and n=1" % BOARD) + "; commit;")
    ok('오픈 후 등급 공개(P · 990)', opened == 'P|990', opened)

    print('\n[10] 예외·회귀')
    out = one(uri, "select public.kj_raid_sell_slot('%s', 1, '일반', '010-1111-2222', 'N1')" % BOARD_NORMAL)
    ok('일반 판은 not_raid', '"reason":"not_raid"' in out, out)
    out = one(uri, "select public.kj_raid_sell_slot('%s', 99, '없는번호', '010-1111-2222', 'N2')" % BOARD)
    ok('없는 번호는 no_ticket', '"reason":"no_ticket"' in out, out)
    r = psql(uri, "set role anon; select public.kj_raid_sell_slot('%s', 1, 'x', '01011112222', 'x')" % BOARD_NORMAL, check=False)
    ok('anon 실행 거부(permission denied)', r.returncode != 0 and 'permission denied' in r.stderr.lower(), r.stderr[:200])

    print('\n[11] 재실행 안전(마이그레이션 2회) — 데이터 불변')
    before = val(uri, "select count(*)||'|'||(select count(*) from public.draws) from public.tickets")
    psql_file(uri, AUTO_MATCH)
    after = val(uri, "select count(*)||'|'||(select count(*) from public.draws) from public.tickets")
    ok('2회 실행해도 그대로', before == after, f'{before} -> {after}')
    ok('함수 1개', val(uri, "select count(*) from pg_proc where proname='kj_raid_sell_slot'") == '1')

    print('\n[12] raid_open_ready 미적용 DB → 아무 것도 바꾸지 않고 중단')
    data2 = os.path.join(DATA_ROOT, 'kj_auto_match_guard')
    subprocess.run(['rm', '-rf', data2])
    srv2 = pgserver.get_server(data2, cleanup_mode=None)
    uri2 = srv2.get_uri()
    psql(uri2, STUBS)
    r = psql_file(uri2, AUTO_MATCH, check=False)
    ok('사전 검사로 중단', r.returncode != 0 and 'raid_open_ready.sql' in r.stderr, r.stderr[:300])
    ok('함수 만들지 않음', val(uri2, "select count(*) from pg_proc where proname='kj_raid_sell_slot'") == '0')
    srv2.cleanup()

    srv.cleanup()
    print()
    if FAILS:
        print('FAILED %d:' % len(FAILS), FAILS)
        sys.exit(1)
    print('ALL CHECKS PASSED')


if __name__ == '__main__':
    main()
