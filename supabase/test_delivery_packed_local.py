#!/usr/bin/env python3
"""로컬 PostgreSQL 에서 kujiking_v4681_delivery_packed.sql 을 실제로 실행해 검증한다.

검증 항목
  1) 컬럼 packed / packed_at 생성, 기본값 false
  2) 관리자 아님 → admin_set_delivery_packed 예외 (권한 차단)
  3) 관리자 → 켜기/끄기, packed_at 기록·해제, 두 번 켜도 시각 유지
  4) 합배송(batch_draw_ids 가 늘어남) → 트리거가 packed 자동 해제
  5) batch_draw_ids 가 줄거나 같은 UPDATE → 체크 유지
  6) SQL 2회 실행(멱등) — 오류 없음, 값 유지
"""
import os
import subprocess
import sys

import pgserver

HERE = os.path.dirname(os.path.abspath(__file__))
SQL = os.path.join(HERE, 'kujiking_v4681_delivery_packed.sql')
PSQL = '/usr/lib/postgresql/18/bin/psql'

ADMIN = 'aaaaaaaa-0000-0000-0000-000000000001'
USER = 'bbbbbbbb-0000-0000-0000-000000000002'
DELIV = 'dddddddd-0000-0000-0000-000000000004'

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
        print('SQL ERROR:', r.stderr[:4000])
        raise SystemExit(1)
    return r


def run_file(uri, path):
    r = subprocess.run([PSQL, uri, '-v', 'ON_ERROR_STOP=1', '-X', '-q', '-f', path], capture_output=True, text=True)
    if r.returncode != 0:
        print('FILE ERROR', path, ':', r.stderr[:6000])
        raise SystemExit(1)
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

create table public.profiles (
  id uuid primary key, email text, nickname text, phone text,
  points integer not null default 0,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean language sql stable as $$
  select coalesce((select is_admin from public.profiles where id = auth.uid()), false)
$$;

create table public.boards (id uuid primary key default gen_random_uuid(), title text);

create table public.draws (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  board_id uuid references public.boards(id) on delete set null,
  grade text, tier_label text, item_status text,
  seq bigserial, created_at timestamptz not null default now()
);

-- 운영과 같은 모양의 deliveries (batch_draw_ids 포함 · packed 은 마이그레이션이 더한다)
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  draw_id uuid references public.draws(id) on delete set null,
  board_id uuid references public.boards(id) on delete set null,
  item_label text, grade text,
  recipient text not null, phone text not null, postcode text,
  address text not null, memo text, carrier text, tracking text,
  status text not null default '요청',
  requested_at timestamptz not null default now(),
  shipped_at timestamptz,
  batch_draw_ids uuid[]
);

grant usage on schema public to anon, authenticated;
grant select, insert, update on public.deliveries to authenticated;
grant select on public.profiles, public.draws to authenticated;

insert into public.profiles (id, email, nickname, phone, is_admin) values
  ('aaaa0000-0000-0000-0000-000000000001', 'admin@test.local', '관리자', '01000000001', true),
  ('bbbb0000-0000-0000-0000-000000000002', 'user@test.local', '회원', '01000000002', false);

insert into public.boards (id, title) values ('cccc0000-0000-0000-0000-000000000003', '테스트 판');

insert into public.draws (id, user_id, board_id, grade, tier_label, item_status) values
  ('dddd0000-0000-0000-0000-000000000011', 'bbbb0000-0000-0000-0000-000000000002', 'cccc0000-0000-0000-0000-000000000003', 'A', 'A상 인형', '배송신청'),
  ('dddd0000-0000-0000-0000-000000000012', 'bbbb0000-0000-0000-0000-000000000002', 'cccc0000-0000-0000-0000-000000000003', 'B', 'B상 인형', '보관중'),
  ('dddd0000-0000-0000-0000-000000000013', 'bbbb0000-0000-0000-0000-000000000002', 'cccc0000-0000-0000-0000-000000000003', 'C', 'C상 인형', '보관중');

insert into public.deliveries (id, user_id, draw_id, board_id, item_label, grade, recipient, phone, address, status)
values ('eeee0000-0000-0000-0000-000000000021', 'bbbb0000-0000-0000-0000-000000000002',
        'dddd0000-0000-0000-0000-000000000011', 'cccc0000-0000-0000-0000-000000000003',
        'A상 인형', 'A', '회원', '01000000002', '서울시 테스트로 1', '요청');
"""

ADMIN_ID = 'aaaa0000-0000-0000-0000-000000000001'
DELIV_ID = 'eeee0000-0000-0000-0000-000000000021'


def as_user(uid, sql):
    return "set local request.jwt.claim.sub = '%s'; %s" % (uid, sql)


def main():
    data = '/tmp/kj_packed_a'
    subprocess.run(['rm', '-rf', data])
    srv = pgserver.get_server(data, cleanup_mode=None)
    uri = srv.get_uri()

    run(uri, STUBS)
    print('A) 마이그레이션 실행')
    run_file(uri, SQL)

    ok('packed 컬럼 생성',
       value(uri, "select count(*) from information_schema.columns where table_name='deliveries' and column_name='packed'") == '1')
    ok('packed_at 컬럼 생성',
       value(uri, "select count(*) from information_schema.columns where table_name='deliveries' and column_name='packed_at'") == '1')
    ok('기존 행 기본값 false',
       value(uri, "select packed from public.deliveries where id='%s'" % DELIV_ID) == 'f')
    ok('트리거 생성',
       value(uri, "select count(*) from pg_trigger where tgname='deliveries_unpack_on_merge' and not tgisinternal") == '1')
    ok('관리자 함수 생성',
       value(uri, "select to_regprocedure('public.admin_set_delivery_packed(uuid,boolean)') is not null") == 't')

    print('B) 권한 — 관리자 아님 / 로그인 안 함')
    r = run(uri, "begin; " + as_user('bbbb0000-0000-0000-0000-000000000002',
        "select public.admin_set_delivery_packed('%s', true)" % DELIV_ID) + "; commit;", check=False)
    ok('일반 회원은 거절', r.returncode != 0 and '관리자만' in r.stderr, r.stderr[:300])
    r = run(uri, "select public.admin_set_delivery_packed('%s', true)" % DELIV_ID, check=False)
    ok('비로그인은 거절', r.returncode != 0 and '관리자만' in r.stderr, r.stderr[:300])
    ok('거절 뒤 값 그대로 false',
       value(uri, "select packed from public.deliveries where id='%s'" % DELIV_ID) == 'f')

    print('C) 관리자 체크/해제')
    out = value(uri, "begin; " + as_user(ADMIN_ID,
        "select public.admin_set_delivery_packed('%s', true)" % DELIV_ID) + "; commit;")
    ok('켜기 응답 packed=true', '"packed": true' in out, out)
    ok('켜기 DB 반영', value(uri, "select packed from public.deliveries where id='%s'" % DELIV_ID) == 't')
    first_at = value(uri, "select packed_at from public.deliveries where id='%s'" % DELIV_ID)
    ok('packed_at 기록', bool(first_at), first_at)

    out2 = value(uri, "begin; " + as_user(ADMIN_ID,
        "select public.admin_set_delivery_packed('%s', true)" % DELIV_ID) + "; commit;")
    second_at = value(uri, "select packed_at from public.deliveries where id='%s'" % DELIV_ID)
    ok('두 번 켜도 시각 유지', first_at == second_at, (first_at, second_at))

    print('D) 합배송으로 상품이 더해지면 자동 해제')
    # request_delivery_merge 가 하는 UPDATE 와 같은 모양 (batch_draw_ids 가 늘어남)
    run(uri, "update public.deliveries set batch_draw_ids = array['dddd0000-0000-0000-0000-000000000011']::uuid[], "
             "item_label = '[합배송 2건] A상 인형 외 1건' where id='%s'" % DELIV_ID)
    ok('묶음 1→2 로 늘자 packed 해제',
       value(uri, "select packed from public.deliveries where id='%s'" % DELIV_ID) == 'f')
    ok('해제 시 packed_at 도 null',
       value(uri, "select coalesce(packed_at::text,'NULL') from public.deliveries where id='%s'" % DELIV_ID) == 'NULL')

    print('E) 다시 켜고, 묶음이 그대로/줄어드는 UPDATE 는 유지')
    value(uri, "begin; " + as_user(ADMIN_ID,
        "select public.admin_set_delivery_packed('%s', true)" % DELIV_ID) + "; commit;")
    run(uri, "update public.deliveries set batch_draw_ids = array['dddd0000-0000-0000-0000-000000000011']::uuid[] "
             "where id='%s'" % DELIV_ID)
    ok('묶음 그대로면 체크 유지',
       value(uri, "select packed from public.deliveries where id='%s'" % DELIV_ID) == 't')
    run(uri, "update public.deliveries set batch_draw_ids = null where id='%s'" % DELIV_ID)
    ok('묶음이 줄어도 체크 유지',
       value(uri, "select packed from public.deliveries where id='%s'" % DELIV_ID) == 't')

    print('F) 관리자 해제')
    value(uri, "begin; " + as_user(ADMIN_ID,
        "select public.admin_set_delivery_packed('%s', false)" % DELIV_ID) + "; commit;")
    ok('해제 반영', value(uri, "select packed from public.deliveries where id='%s'" % DELIV_ID) == 'f')
    ok('해제 시 packed_at null',
       value(uri, "select coalesce(packed_at::text,'NULL') from public.deliveries where id='%s'" % DELIV_ID) == 'NULL')

    print('G) 없는 배송 건')
    r = run(uri, "begin; " + as_user(ADMIN_ID,
        "select public.admin_set_delivery_packed(gen_random_uuid(), true)") + "; commit;", check=False)
    ok('없는 id 는 오류로 알린다', r.returncode != 0 and '찾을 수 없습니다' in r.stderr, r.stderr[:200])

    print('H) SQL 두 번째 실행 (멱등)')
    r = run_file(uri, SQL)
    ok('재실행 오류 없음', r.returncode == 0)
    ok('재실행 뒤 트리거 1개',
       value(uri, "select count(*) from pg_trigger where tgname='deliveries_unpack_on_merge' and not tgisinternal") == '1')

    print()
    if FAILS:
        print('FAILED %d: %s' % (len(FAILS), ', '.join(FAILS)))
        sys.exit(1)
    print('ALL PASS')


if __name__ == '__main__':
    main()
