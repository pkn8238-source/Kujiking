-- ============================================================
-- 쿠지킹 KUJIKING — 💳 카드결제·쿠폰(매출·결제 내역) '대표자 전용' RLS
-- 2026-12-01 · 박 기남 님 요청
--   "근데 저건 나만보이게가능해? 모든관리자말고"
-- ------------------------------------------------------------
-- 실행 방법
--   1) https://supabase.com/dashboard/project/ptqonefsjhusyuofgius/sql/new
--   2) 아래 내용을 통째로 붙여넣고 [Run] 한 번
--   3) 맨 아래 '설치 확인' 결과에서
--        kj_payments    · kj_payments_own               · owner_only = true
--        exchange_codes · exchange_codes_select_owner   · owner_only = true
--      두 줄이 나오면 끝입니다.
--
-- 이 파일이 하는 일
--   [1] public.is_owner()  — 대표자(nowon7607@naver.com) 계정인지 판별
--   [2] kj_payments        — '내 결제'는 그대로, '전체 결제 내역'은 대표자만
--   [3] exchange_codes     — '전체 교환코드 발급 내역'은 대표자만
--                            (발급·회수 같은 쓰기는 관리자 권한 그대로)
--
-- 깨지면 안 되는 것 (이 SQL 은 건드리지 않습니다)
--   · 일반 회원의 본인 결제 조회   : auth.uid() = user_id 조건 유지
--   · 교환코드 사용(코드 입력→뽑기) : SECURITY DEFINER 함수 안에서 처리 → RLS 영향 없음
--   · AWS 교환코드 워커            : service_role(RLS 우회) 또는 대표자 매직링크 → 그대로 동작
--   · 관리자의 코드 발급·회수        : is_admin() 쓰기 정책 유지
--
-- 여러 번 실행해도 안전합니다(멱등). 기존 데이터는 하나도 바꾸지 않습니다.
-- 되돌리기: 맨 아래 '되돌리기' 주석 3줄을 실행하면 예전 상태로 돌아갑니다.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- [1] 대표자 판별 함수 — 이메일 하나로 판단한다
--     (profiles.email 이 원본이라 JWT 클레임 유무와 상관없이 동작)
-- ------------------------------------------------------------
create or replace function public.is_owner(p_uid uuid default auth.uid())
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $fn$
  select coalesce((
    select lower(coalesce(p.email, '')) = 'nowon7607@naver.com'
    from public.profiles p
    where p.id = p_uid
  ), false);
$fn$;

comment on function public.is_owner(uuid) is
  'v4.5.36 대표자 계정(nowon7607@naver.com) 판별 — 매출·결제 내역 RLS 전용';

revoke all on function public.is_owner(uuid) from public;
revoke all on function public.is_owner(uuid) from anon;
grant execute on function public.is_owner(uuid) to authenticated, service_role;

-- ------------------------------------------------------------
-- [2] kj_payments — 카드결제 기록(매출)
--     전  : auth.uid() = user_id  또는  is_admin()      (관리자 전체 조회)
--     후  : auth.uid() = user_id  또는  is_owner()      (대표자만 전체 조회)
-- ------------------------------------------------------------
drop policy if exists kj_payments_own on public.kj_payments;
create policy kj_payments_own on public.kj_payments
  for select using (auth.uid() = user_id or public.is_owner());

-- 예전에 다른 이름으로 만들어진 '관리자 전체 조회' 정책이 남아 있으면 함께 정리
do $do$
declare
  r record;
begin
  for r in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'kj_payments'
      and cmd in ('SELECT', 'ALL')
      and policyname is distinct from 'kj_payments_own'
  loop
    execute format('drop policy %I on public.kj_payments', r.policyname);
    raise notice 'kj_payments: 예전 조회 정책 삭제 — %', r.policyname;
  end loop;
end;
$do$;

-- ------------------------------------------------------------
-- [3] exchange_codes — 스마트스토어 교환코드 발급 내역(매출)
--     기존 codes_admin 은 FOR ALL 이라 '전체 조회'까지 관리자에게 열려 있었다.
--     → 조회는 대표자만, 쓰기(발급·회수)는 관리자 그대로 쪼갠다.
-- ------------------------------------------------------------
drop policy if exists codes_admin on public.exchange_codes;

-- 읽기: 대표자만
drop policy if exists exchange_codes_select_owner on public.exchange_codes;
create policy exchange_codes_select_owner on public.exchange_codes
  for select using (public.is_owner());

-- 쓰기: 관리자는 지금처럼 (코드 발급·회수 화면이 그대로 동작)
drop policy if exists exchange_codes_insert_admin on public.exchange_codes;
create policy exchange_codes_insert_admin on public.exchange_codes
  for insert with check (public.is_admin());

drop policy if exists exchange_codes_update_admin on public.exchange_codes;
create policy exchange_codes_update_admin on public.exchange_codes
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists exchange_codes_delete_admin on public.exchange_codes;
create policy exchange_codes_delete_admin on public.exchange_codes
  for delete using (public.is_admin());

-- 예전 이름의 '관리자 전체 조회(ALL)' 정책이 남아 있으면 함께 정리
do $do$
declare
  r record;
begin
  for r in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'exchange_codes'
      and cmd in ('SELECT', 'ALL')
      and policyname is distinct from 'exchange_codes_select_owner'
  loop
    execute format('drop policy %I on public.exchange_codes', r.policyname);
    raise notice 'exchange_codes: 예전 조회 정책 삭제 — %', r.policyname;
  end loop;
end;
$do$;

-- ------------------------------------------------------------
-- [4] 설치 확인 ① — 이 표에서 owner_only = true 두 줄을 보세요
-- ------------------------------------------------------------
select tablename,
       policyname,
       cmd,
       (tablename = 'kj_payments' and policyname = 'kj_payments_own')
       or (tablename = 'exchange_codes' and policyname = 'exchange_codes_select_owner')
         as owner_only
from pg_policies
where schemaname = 'public'
  and tablename in ('kj_payments', 'exchange_codes')
order by tablename, cmd, policyname;

-- ------------------------------------------------------------
-- [5] 설치 확인 ② — 대표자 계정이 1행 나오고 is_admin = true 여야 합니다
-- ------------------------------------------------------------
select id, nickname, email, is_admin
from public.profiles
where lower(coalesce(email, '')) = 'nowon7607@naver.com';

commit;

-- ============================================================
-- 되돌리기 (필요할 때만 · 예전처럼 모든 관리자가 전체 조회)
-- ------------------------------------------------------------
-- begin;
-- drop policy if exists kj_payments_own on public.kj_payments;
-- create policy kj_payments_own on public.kj_payments
--   for select using (auth.uid() = user_id or public.is_admin());
-- drop policy if exists exchange_codes_select_owner on public.exchange_codes;
-- drop policy if exists exchange_codes_insert_admin  on public.exchange_codes;
-- drop policy if exists exchange_codes_update_admin  on public.exchange_codes;
-- drop policy if exists exchange_codes_delete_admin  on public.exchange_codes;
-- create policy codes_admin on public.exchange_codes
--   for all using (public.is_admin()) with check (public.is_admin());
-- commit;
-- ============================================================
