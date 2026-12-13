-- =====================================================================
-- 쿠지킹 P0 보안 개선 — 01. 원천 차단 하드닝 (Step 2)
-- 작성 2026-12-13.  ※ 이 파일은 "배포 패키지"이며 아직 운영에 적용하지 않았습니다.
-- 실행 위치: Supabase SQL Editor (프로젝트 ptqonefsjhusyuofgius)
-- 성질: 권한·정책 변경만. 데이터 행을 만들거나 지우지 않음. 전부 되돌릴 수 있음.
-- 되돌리기: sql/04_rollback.sql
-- =====================================================================
-- 배포 순서(권장): 01 → 02 → 03 → verify.sql
--   01 은 즉시 적용 가능(프런트 무변경).
--   01 의 (6) Realtime tickets 제거는 프런트 v4.9.8(폴링 폴백) 배포 후에만 실행할 것.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- (0) 적용 전 상태 스냅샷 (감사용, 읽기 전용 복사)
-- ---------------------------------------------------------------------
create table if not exists public.sec_snapshot_20261213 as
select now() as taken_at,
       (select json_agg(p) from pg_policies p where p.schemaname = 'public') as policies,
       (select json_agg(g) from information_schema.role_table_grants g
         where g.table_schema = 'public' and g.grantee in ('anon','authenticated','service_role')) as grants;
-- 이미 있으면 다시 만들지 않음(재실행 안전)

-- ---------------------------------------------------------------------
-- (1) boards.seed — 행 정책 고정(이미 is_admin 이지만 멱등 재확인)
--     + anon 의 boards 컬럼 SELECT 회수(비로그인은 public_boards 만 사용)
-- ---------------------------------------------------------------------
alter policy boards_select on public.boards using (public.is_admin());
revoke select on public.boards from anon;          -- 테이블 단위
-- anon 의 컬럼 단위 SELECT 까지 회수(카탈로그 기준 전 컬럼)
do $$
declare c record;
begin
  for c in select column_name from information_schema.role_column_grants
            where table_schema='public' and table_name='boards' and grantee='anon'
              and privilege_type='SELECT'
  loop
    execute format('revoke select (%I) on public.boards from anon', c.column_name);
  end loop;
end $$;
-- authenticated 의 컬럼 권한은 유지: 관리자(role=authenticated) 화면이 seed 를 읽어야 함.
-- P0 유출은 행 정책(is_admin)으로 차단됨. 컬럼 권한까지 회수하면 관리자 화면이 깨지므로 하지 않음.

-- ---------------------------------------------------------------------
-- (2) TRUNCATE 권한 회수 — RLS 가 막지 못하는 구멍
-- ---------------------------------------------------------------------
revoke truncate on public.profiles, public.tickets, public.board_queue,
                   public.kj_sql_dump, public.my_draws_safe
  from authenticated;
revoke truncate on public.kj_sql_dump,
                   public.bk_boards_20261208, public.bk_tickets_20261208, public.bk_draws_20261208,
                   public.bk_defs_20261208, public.bk_boards_20261210, public.bk_tickets_20261210,
                   public.bk_codes_20261210, public.my_draws_safe
  from anon;
revoke truncate on public.admin_audit_log from authenticated, service_role;

-- ---------------------------------------------------------------------
-- (3) 감사 로그 변조 방지
--     admin_audit_log: service_role 의 UPDATE/DELETE/TRUNCATE 회수(INSERT 는 유지)
-- ---------------------------------------------------------------------
revoke update, delete, truncate on public.admin_audit_log from service_role, authenticated, anon;
grant insert, select on public.admin_audit_log to service_role;

-- ---------------------------------------------------------------------
-- (4) Storage — board-images 공개 버킷 업로드를 관리자로 제한 + 형식/용량 제한
--     현재 insert 정책 qual = NULL → 로그인 회원 누구나 업로드 가능(P2)
-- ---------------------------------------------------------------------
drop policy if exists kujiking_board_images_insert on storage.objects;
create policy kujiking_board_images_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'board-images' and public.is_admin());

update storage.buckets
   set file_size_limit = 5242880,  -- 5MB
       allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif']
 where id = 'board-images';

-- ---------------------------------------------------------------------
-- (5) deliveries INSERT IDOR 차단 (실측: 회원이 타인 draw_id 로 배송행 생성 성공)
--     request_delivery RPC 는 SECURITY DEFINER 이므로 이 정책과 무관하게 계속 동작.
-- ---------------------------------------------------------------------
drop policy if exists deliveries_insert on public.deliveries;
create policy deliveries_insert on public.deliveries
  for insert to authenticated
  with check (
    user_id = auth.uid()
    and exists (
      select 1 from public.draws d
       where d.id = deliveries.draw_id
         and d.user_id = auth.uid()
         and d.item_status in ('보관중','배송신청')
    )
  );

-- ---------------------------------------------------------------------
-- (6) Realtime 발행 축소 — boards(seed) 제거
--     tickets 는 프런트 실시간 뽑기현황이 쓰므로 "프런트 v4.9.8 폴링 폴백 배포 후" 별도 실행.
--     (지금은 boards 만 제거: 일반 회원은 이미 RLS 로 boards 이벤트를 못 받으므로 기능 영향 0)
-- ---------------------------------------------------------------------
alter publication supabase_realtime drop table public.boards;

-- tickets 도 발행에서 제외 — Realtime 은 컬럼 권한을 적용하지 않아 buyer_id(회원 UUID)가
-- 웹소켓 payload 에 실린다(12-02 fix_tickets_security.sql 의 [선택] 항목).
-- 앱에는 이미 5초 폴링(livePollTickets)과 60초 동기화가 있어 판 화면 즉시성만 5초로 바뀐다.
alter publication supabase_realtime drop table public.tickets;

-- ---------------------------------------------------------------------
-- (7) 등급 계산 오라클(ticket_grade) 회수 — 프런트 미사용 확인(코드 grep 0건)
--     SECURITY DEFINER 함수(draw_ticket_core)는 소유자(postgres) 권한으로 계속 호출 가능.
-- ---------------------------------------------------------------------
revoke execute on function public.ticket_grade(text, integer, jsonb, integer) from public, anon, authenticated;
grant  execute on function public.ticket_grade(text, integer, jsonb, integer) to service_role;

-- ---------------------------------------------------------------------
-- (8) 관리자성 RPC — anon 실행권한 제거( internal is_admin 검사는 그대로 유지 )
--     authenticated(관리자 화면)와 service_role(서버)은 유지.
-- ---------------------------------------------------------------------
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (p.proname like 'admin\_%' or p.proname in
            ('clear_used_coupons','kj_http_get','admin_fetch_url'))
  loop
    execute format('revoke execute on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated, service_role', f.sig);
  end loop;
end $$;

-- 서버 전용(kjpay/worker) RPC — 회원 실행권한도 회수
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('kj_pay_create_order','kj_pay_issue_coupons','kj_pay_delivery',
                         'kj_pay_ready','kj_portone_payment','kj_check_portone',
                         'kj_order_claim','kj_order_release','kj_order_finalize','kj_order_recover')
  loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

-- 트리거 함수 — anon 실행권한 회수(트리거 발화에는 영향 없음)
do $$
declare f record;
begin
  for f in
    select p.oid::regprocedure as sig
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('kj_audit','kj_log_point_change','kj_raid_on_sold','kj_ticket_avatar',
                         'kj_touch_updated_at','handle_new_user')
  loop
    execute format('revoke execute on function %s from anon', f.sig);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- (9) 뷰 — my_draws_safe 를 호출자 권한으로(방어적). 내부 user_id=auth.uid() 필터는 유지.
-- ---------------------------------------------------------------------
alter view public.my_draws_safe set (security_invoker = on);

-- ---------------------------------------------------------------------
-- (10) PostgREST 스키마 캐시 갱신
-- ---------------------------------------------------------------------
notify pgrst, 'reload schema';

commit;

-- =====================================================================
-- 적용 후 반드시 verify.sql 실행 (실제 차단/정상 동작 실측)
-- =====================================================================
