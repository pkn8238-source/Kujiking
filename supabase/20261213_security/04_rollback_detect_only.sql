-- =====================================================================
-- 쿠지킹 보안 패키지 — 롤백 (탐지전용판, 2026-12-13 운영 적용분)
--  · 데이터는 건드리지 않는다. 이 패키지가 만든 객체만 되돌린다.
--  · P0 유출 방지(boards_select = is_admin(), anon boards 컬럼 회수)는
--    되돌리지 않는다 — 되돌리면 seed 노출이 재발한다.
--  · security_* 테이블은 삭제 전에 반드시 먼저 내보낼 것:
--      select jsonb_agg(e) from public.security_events e;
--      select jsonb_agg(f) from public.security_flags f;
--  · 사용 시점: 운영 장애가 이 패키지 때문이라고 확인됐을 때, 대표 승인 하에.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 03 롤백 — 가드 트리거/함수 제거 (요청을 막지 않는 기록용이라 보통은 불필요)
-- ---------------------------------------------------------------------
drop trigger if exists trg_guard_draw      on public.draws;
drop trigger if exists trg_guard_code_use  on public.exchange_codes;
drop trigger if exists trg_guard_delivery  on public.deliveries;
drop trigger if exists trg_guard_coupon    on public.coupons;
drop function if exists public.kj_guard_draw();
drop function if exists public.kj_guard_code_use();
drop function if exists public.kj_guard_delivery();
drop function if exists public.kj_guard_coupon();
drop function if exists public.kjent_trip_rate(text, int, uuid, uuid, inet);
drop function if exists public.kj_rate_cleanup(int);
drop function if exists public.kj_rate_count(text, int);
drop table if exists public.security_rate;

-- ---------------------------------------------------------------------
-- 02 롤백 — 보안 테이블·함수 제거 (데이터 export 후)
-- ---------------------------------------------------------------------
drop function if exists public.admin_clear_security_flags(uuid, inet, text);
drop function if exists public.admin_seed_export(uuid);
drop function if exists public.debug_board_dump();
drop function if exists public.kj_security_retention(int);
drop function if exists public.kj_security_checkpoint();
drop function if exists public.kj_security_trip(text, text, jsonb);
drop function if exists public.kj_req_ip();
drop trigger if exists trg_security_event_chain on public.security_events;
drop trigger if exists trg_security_alert_queue on public.security_events;
drop function if exists public.kj_security_event_chain();
drop function if exists public.kj_security_alert_queue();
drop table if exists public.security_alerts;
drop table if exists public.security_flags;
drop table if exists public.security_checkpoints;
drop table if exists public.security_events;
drop table if exists public.board_seed_backup;

-- ---------------------------------------------------------------------
-- 01 롤백 — 앱 동작에 영향을 줄 수 있는 부분만 되돌린다
-- ---------------------------------------------------------------------
-- (a) 배송 INSERT 정책: 원래대로(본인 user_id 만) — 소유권 검사는 유지하고 싶으면 이 블록을 건너뛴다
drop policy if exists deliveries_insert on public.deliveries;
create policy deliveries_insert on public.deliveries
  for insert to authenticated with check (user_id = auth.uid());

-- (b) Storage 업로드 정책: 원래(관리자 전용) 그대로 두는 것이 정상. 되돌릴 필요 없음.
-- (c) Realtime: boards·tickets 를 다시 발행에 넣어야 하는 경우에만 실행
--     (넣으면 seed·buyer_id 가 웹소켓으로 전파될 수 있다 — 권장하지 않음)
-- alter publication supabase_realtime add table public.boards;
-- alter publication supabase_realtime add table public.tickets;

-- (d) ticket_grade 실행권한(프런트 미사용 확인됨) — 되돌릴 필요 없음. 필요 시:
-- grant execute on function public.ticket_grade(text, integer, jsonb, integer) to anon, authenticated;

-- (e) 관리자/서버 RPC 실행권한은 그대로 유지(authenticated 관리자 화면은 정상 동작 확인됨)

notify pgrst, 'reload schema';
commit;
