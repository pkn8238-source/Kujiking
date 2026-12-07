#!/usr/bin/env python3
"""로컬 PostgreSQL 에서 kujiking_v4687_delivery_bank_transfer.sql 을 실제로 실행해 검증한다.

검증 항목
  1) pay_* 컬럼 6개 생성 · 기존 행은 pay_status null 그대로
  2) 비로그인·다른 회원 상품 → 거절
  3) 회원 신청(포인트 1,500P + 입금 2,500원) → 무통장대기, 포인트 차감, 상품 배송신청
  4) 포인트 4,000P 전액 → 곧바로 입금확인(입금 없음)
  5) 잔액 부족 → 거절, 아무 것도 바뀌지 않음
  6) 관리자 입금확인 → 입금확인 · 두 번 눌러도 시각 유지(멱등)
  7) 일반 회원은 관리자 함수 거절
  8) 입금 전 취소 → 입금취소, 포인트 환불, 상품 보관중 복구
  9) 입금확인 건은 취소 불가
 10) SQL 2회 실행(멱등) — 오류 없음
"""
import os
import subprocess

import pgserver

HERE = os.path.dirname(os.path.abspath(__file__))
SQL = os.path.join(HERE, 'kujiking_v4687_delivery_bank_transfer.sql')
PSQL = '/usr/lib/postgresql/18/bin/psql'

ADMIN = 'aaaa0000-0000-0000-0000-000000000001'
USER = 'bbbb0000-0000-0000-0000-000000000002'
OTHER = 'bbbb0000-0000-0000-0000-000000000009'
BOARD = 'cccc0000-0000-0000-0000-000000000003'
D1 = 'dddd0000-0000-0000-0000-000000000011'
D2 = 'dddd0000-0000-0000-0000-000000000012'
D3 = 'dddd0000-0000-0000-0000-000000000013'
D4 = 'dddd0000-0000-0000-0000-000000000014'
D5 = 'dddd0000-0000-0000-0000-000000000015'
D_OTHER = 'dddd0000-0000-0000-0000-000000000099'
DL_OLD = 'eeee0000-0000-0000-0000-000000000021'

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
  created_at timestamptz not null default now()
);

-- 운영과 같은 모양의 deliveries (batch_draw_ids·packed 포함)
create table public.deliveries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  draw_id uuid references public.draws(id) on delete set null,
  board_id uuid references public.boards(id) on delete set null,
  item_label text, grade text,
  recipient text not null, phone text not null, postcode text,
  address text not null, memo text, carrier text, tracking text,
  status text not null default '요청' check (status in ('요청','출고완료')),
  requested_at timestamptz not null default now(),
  shipped_at timestamptz,
  batch_draw_ids uuid[],
  packed boolean not null default false,
  packed_at timestamptz
);

create table public.point_logs (
  id bigserial primary key, user_id uuid, kind text, reason text, ref text, at timestamptz default now()
);

create or replace function public.kj_point_ctx(p_kind text, p_reason text, p_ref text)
returns void language plpgsql as $$
declare v_uid uuid := auth.uid();
begin
  insert into public.point_logs (user_id, kind, reason, ref) values (v_uid, p_kind, p_reason, p_ref);
end;
$$;

grant usage on schema public to anon, authenticated;
grant select, insert, update on public.deliveries to authenticated;
grant select on public.profiles, public.draws to authenticated;

insert into public.profiles (id, email, nickname, phone, points, is_admin) values
  ('aaaa0000-0000-0000-0000-000000000001', 'admin@test.local', '관리자', '01000000001', 0, true),
  ('bbbb0000-0000-0000-0000-000000000002', 'user@test.local', '회원', '01000000002', 2000, false),
  ('bbbb0000-0000-0000-0000-000000000009', 'other@test.local', '다른회원', '01000000009', 5000, false);

insert into public.boards (id, title) values ('cccc0000-0000-0000-0000-000000000003', '테스트 판');

insert into public.draws (id, user_id, board_id, grade, tier_label, item_status) values
  ('dddd0000-0000-0000-0000-000000000011', 'bbbb0000-0000-0000-0000-000000000002', 'cccc0000-0000-0000-0000-000000000003', 'A', 'A상 인형', '보관중'),
  ('dddd0000-0000-0000-0000-000000000012', 'bbbb0000-0000-0000-0000-000000000002', 'cccc0000-0000-0000-0000-000000000003', 'B', 'B상 인형', '보관중'),
  ('dddd0000-0000-0000-0000-000000000013', 'bbbb0000-0000-0000-0000-000000000002', 'cccc0000-0000-0000-0000-000000000003', 'C', 'C상 인형', '보관중'),
  ('dddd0000-0000-0000-0000-000000000014', 'bbbb0000-0000-0000-0000-000000000002', 'cccc0000-0000-0000-0000-000000000003', 'D', 'D상 인형', '보관중'),
  ('dddd0000-0000-0000-0000-000000000015', 'bbbb0000-0000-0000-0000-000000000002', 'cccc0000-0000-0000-0000-000000000003', 'E', 'E상 인형', '보관중'),
  ('dddd0000-0000-0000-0000-000000000099', 'bbbb0000-0000-0000-0000-000000000009', 'cccc0000-0000-0000-0000-000000000003', 'A', '남의 인형', '보관중');

insert into public.deliveries (id, user_id, draw_id, board_id, item_label, grade, recipient, phone, address, status)
values ('eeee0000-0000-0000-0000-000000000021', 'bbbb0000-0000-0000-0000-000000000002',
        null, 'cccc0000-0000-0000-0000-000000000003',
        '예전 배송', 'A', '회원', '01000000002', '서울시 테스트로 1', '요청');
"""


def as_user(uid, sql):
    return "set local request.jwt.claim.sub = '%s'; %s" % (uid, sql)


def call_bank(uri, uid, ids, used=0, depositor="'홍길동'", recipient='회원'):
    arr = "'{" + ",".join(ids) + "}'::uuid[]"
    sql = ("select public.request_delivery_bank(%s, '%s', '01000000002', '05510', '서울시 테스트로 1', '문앞', %d, %s)"
           % (arr, recipient, used, depositor))
    return run(uri, "begin; " + as_user(uid, sql) + "; commit;", check=False)


def main():
    data = '/tmp/kj_bank_a'
    subprocess.run(['rm', '-rf', data])
    srv = pgserver.get_server(data, cleanup_mode=None)
    uri = srv.get_uri()

    run(uri, STUBS)
    print('A) 마이그레이션 실행')
    run_file(uri, SQL)

    cols = value(uri, "select count(*) from information_schema.columns where table_name='deliveries' and column_name like 'pay\\_%'")
    ok('pay_* 컬럼 6개 생성', cols == '6', cols)
    ok('기존 행 pay_status null',
       value(uri, "select coalesce(pay_status,'NULL') from public.deliveries where id='%s'" % DL_OLD) == 'NULL')
    ok('기존 행 status 요청 그대로',
       value(uri, "select status from public.deliveries where id='%s'" % DL_OLD) == '요청')
    ok('함수 3개 생성',
       value(uri, "select count(*) from pg_proc p join pg_namespace n on n.oid=p.pronamespace "
                  "where n.nspname='public' and proname in "
                  "('request_delivery_bank','admin_confirm_delivery_deposit','admin_cancel_delivery_deposit')") == '3')

    print('B) 권한 — 비로그인 / 남의 상품')
    r = call_bank(uri, '', [D1])
    ok('비로그인 거절', r.returncode != 0 and '로그인이 필요' in r.stderr, r.stderr[:200])
    r = call_bank(uri, USER, [D_OTHER])
    ok('남의 상품 거절', r.returncode != 0 and '찾을 수 없습니다' in r.stderr, r.stderr[:200])
    ok('남의 상품 상태 그대로',
       value(uri, "select item_status from public.draws where id='%s'" % D_OTHER) == '보관중')

    print('C) 회원 신청 — 포인트 1,500P + 입금 2,500원')
    r = call_bank(uri, USER, [D1, D2], used=1500)
    ok('신청 성공', r.returncode == 0, r.stderr[:400])
    did = value(uri, "select id from public.deliveries where draw_id='%s'" % D1)
    ok('무통장대기 저장', value(uri, "select pay_status from public.deliveries where id='%s'" % did) == '무통장대기', did)
    ok('입금액 2,500', value(uri, "select pay_amount from public.deliveries where id='%s'" % did) == '2500')
    ok('사용 포인트 1,500', value(uri, "select pay_points from public.deliveries where id='%s'" % did) == '1500')
    ok('입금자명 저장', value(uri, "select pay_depositor from public.deliveries where id='%s'" % did) == '홍길동')
    ok('status 는 요청(기존 제약 그대로)', value(uri, "select status from public.deliveries where id='%s'" % did) == '요청')
    ok('포인트 차감 2,000→500', value(uri, "select points from public.profiles where id='%s'" % USER) == '500')
    ok('합배송 묶음 저장',
       value(uri, "select coalesce(array_length(batch_draw_ids,1),0) from public.deliveries where id='%s'" % did) == '2')
    ok('상품 2건 배송신청',
       value(uri, "select count(*) from public.draws where id in ('%s','%s') and item_status='배송신청'" % (D1, D2)) == '2')
    ok('포인트 내역 1줄',
       value(uri, "select count(*) from public.point_logs where ref='%s' and kind='delivery'" % did) == '1')

    print('D) 잔액 부족')
    r = call_bank(uri, USER, [D3], used=4000)
    ok('잔액 부족 거절', r.returncode != 0 and '포인트가 부족' in r.stderr, r.stderr[:300])
    ok('D3 그대로 보관중', value(uri, "select item_status from public.draws where id='%s'" % D3) == '보관중')
    ok('잔액 그대로 500', value(uri, "select points from public.profiles where id='%s'" % USER) == '500')

    print('E) 포인트 전액(입금 0원) — 다른 회원')
    r = call_bank(uri, OTHER, [D_OTHER], used=4000)
    ok('전액 포인트 신청 성공', r.returncode == 0, r.stderr[:300])
    d2 = value(uri, "select id from public.deliveries where draw_id='%s'" % D_OTHER)
    ok('곧바로 입금확인', value(uri, "select pay_status from public.deliveries where id='%s'" % d2) == '입금확인')
    ok('입금액 0', value(uri, "select pay_amount from public.deliveries where id='%s'" % d2) == '0')
    ok('확인 시각 기록', bool(value(uri, "select pay_confirmed_at from public.deliveries where id='%s'" % d2)))

    print('F) 관리자 입금 확인')
    r = run(uri, "begin; " + as_user(USER, "select public.admin_confirm_delivery_deposit('%s')" % did) + "; commit;", check=False)
    ok('일반 회원은 거절', r.returncode != 0 and '관리자만' in r.stderr, r.stderr[:200])
    r = run(uri, "begin; " + as_user(ADMIN, "select public.admin_confirm_delivery_deposit('%s')" % did) + "; commit;", check=False)
    ok('관리자 확인 성공', r.returncode == 0, r.stderr[:300])
    ok('입금확인 반영', value(uri, "select pay_status from public.deliveries where id='%s'" % did) == '입금확인')
    first_at = value(uri, "select pay_confirmed_at from public.deliveries where id='%s'" % did)
    out = value(uri, "begin; " + as_user(ADMIN, "select public.admin_confirm_delivery_deposit('%s')" % did) + "; commit;")
    ok('두 번 확인해도 already', '"already": true' in out, out)
    ok('두 번 확인해도 시각 유지',
       value(uri, "select pay_confirmed_at from public.deliveries where id='%s'" % did) == first_at)

    print('G) 입금확인 건은 취소 불가')
    r = run(uri, "begin; " + as_user(ADMIN, "select public.admin_cancel_delivery_deposit('%s','테스트')" % did) + "; commit;", check=False)
    ok('입금확인 건 취소 거절', r.returncode != 0 and '입금 확인된' in r.stderr, r.stderr[:300])

    print('H) 입금 전 취소 — 포인트 환불 + 상품 복구')
    r = call_bank(uri, USER, [D3], used=500)   # 잔액 500P 전부 사용 → 입금 3,500원
    ok('취소할 신청 성공', r.returncode == 0, r.stderr[:300])
    d3 = value(uri, "select id from public.deliveries where draw_id='%s'" % D3)
    ok('잔액 0', value(uri, "select points from public.profiles where id='%s'" % USER) == '0')
    out = value(uri, "begin; " + as_user(ADMIN, "select public.admin_cancel_delivery_deposit('%s','입금 안 함')" % d3) + "; commit;")
    ok('취소 응답 입금취소', '"pay_status": "입금취소"' in out, out)
    ok('환불 500P', '"refunded_points": 500' in out, out)
    ok('포인트 500 복구', value(uri, "select points from public.profiles where id='%s'" % USER) == '500')
    ok('상품 보관중 복구', value(uri, "select item_status from public.draws where id='%s'" % D3) == '보관중')
    ok('환불 내역 1줄',
       value(uri, "select count(*) from public.point_logs where ref='%s' and reason like '%환불%'" % d3) == '1')
    r = run(uri, "begin; " + as_user(ADMIN, "select public.admin_cancel_delivery_deposit('%s','또')" % d3) + "; commit;", check=False)
    ok('두 번 취소 거절', r.returncode != 0 and '이미 취소' in r.stderr, r.stderr[:300])
    ok('포인트 두 번 환불 없음', value(uri, "select points from public.profiles where id='%s'" % USER) == '500')

    print('I) 다른 배송에도 묶인 상품은 복구하지 않는다')
    r = call_bank(uri, USER, [D4], used=0)
    ok('신청 성공(D4)', r.returncode == 0, r.stderr[:300])
    d4 = value(uri, "select id from public.deliveries where draw_id='%s'" % D4)
    # D4 를 다른(취소 안 된) 배송에 겹쳐 묶어 둔 상황을 만든다
    run(uri, "update public.deliveries set batch_draw_ids = array['%s']::uuid[] where id='%s'" % (D4, did))
    value(uri, "begin; " + as_user(ADMIN, "select public.admin_cancel_delivery_deposit('%s','중복')" % d4) + "; commit;")
    ok('겹친 상품은 배송신청 유지',
       value(uri, "select item_status from public.draws where id='%s'" % D4) == '배송신청')

    print('J) SQL 재실행(멱등)')
    run_file(uri, SQL)
    ok('재실행 뒤에도 pay_* 6개',
       value(uri, "select count(*) from information_schema.columns where table_name='deliveries' and column_name like 'pay\\_%'") == '6')
    ok('재실행 뒤 값 유지',
       value(uri, "select pay_status from public.deliveries where id='%s'" % did) == '입금확인')

    print()
    if FAILS:
        print('FAIL %d건:' % len(FAILS))
        for f in FAILS:
            print('  -', f)
        raise SystemExit(1)
    print('ALL OK')


if __name__ == '__main__':
    main()
