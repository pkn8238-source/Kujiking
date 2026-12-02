-- =========================================================
-- 쿠지킹 / tickets 테이블 보안 잠금 (v4.5.72)
-- ---------------------------------------------------------
-- 문제(1차 보안 점검에서 확인):
--   `tickets_select using (true)` + `grant select on public.tickets to anon`
--   때문에 로그인하지 않은 사람도 /rest/v1/tickets 로
--   모든 판의 판매 내역과 **구매자 회원 UUID(buyer_id)** 를 긁어갈 수 있었습니다.
--   예) https://<project>.supabase.co/rest/v1/tickets?select=buyer_id&status=eq.sold
--
-- 이 파일이 하는 일:
--   1) SELECT 정책을 "팔린 번호(판매 현황)만" 으로 좁힌다.
--        · anon          : status = 'sold' 행만 (사이트의 번호판·판매 현황에 필요한 만큼)
--        · authenticated : sold 행 + 내가 산 행 + (관리자면 전부)
--   2) 컬럼 권한을 좁혀 **buyer_id(회원 UUID)는 anon/회원 모두 읽을 수 없게** 한다.
--        공개되는 컬럼: board_id, n, status, buyer_name(이미 마스킹된 닉네임), grade, drawn_at, is_last
--   3) anon 의 쓰기 권한을 회수한다(쓰기는 security definer RPC / 관리자만).
--   4) (아래 [선택] 6번) Realtime 발행에서 tickets 를 뺀다 — 웹소켓 UPDATE payload 에는 컬럼
--      권한이 적용되지 않아 buyer_id 가 그대로 실려 나가기 때문.
--      빼면 판 화면은 5초 폴링(livePollTickets)으로, 홈·목록은 60초 주기 동기화로 갱신됩니다
--      (지금처럼 즉시 반영은 안 됨). 그래서 필수가 아니라 선택으로 두었습니다.
--
-- 실행 전 확인: 앱(v4.5.72 이상)은 tickets 를 아래 컬럼으로만, status='sold' 로만 읽습니다.
--   · assets/app.js loadBoardRows  : select('board_id,n,status,buyer_name,grade,drawn_at,is_last') + eq('status','sold')
--   · assets/app.js livePollTickets: select('n,grade,buyer_name,drawn_at,is_last')            + eq('status','sold')
--   · 쓰기(뽑기·초기화)는 draw_ticket / admin_reset_board (security definer) 만 사용
--
-- 실행: Supabase Dashboard → SQL Editor 에 전체 붙여넣고 Run.
-- ---------------------------------------------------------

begin;

-- 1) 기존 전체 공개 정책 제거
drop policy if exists tickets_select on public.tickets;

-- 2) 비로그인 방문자: 팔린 번호만 (번호판·판매 현황)
drop policy if exists tickets_public_read on public.tickets;
create policy tickets_public_read on public.tickets
  for select to anon
  using (status = 'sold');

-- 3) 로그인 회원: 팔린 번호 + 내가 산 번호, 관리자는 전부
drop policy if exists tickets_member_read on public.tickets;
create policy tickets_member_read on public.tickets
  for select to authenticated
  using (status = 'sold' or buyer_id = auth.uid() or public.is_admin());

-- 4) 컬럼 단위 권한 — buyer_id(회원 UUID)는 아무에게도 넘기지 않는다
revoke select on public.tickets from anon;
revoke select on public.tickets from authenticated;
grant select (board_id, n, status, buyer_name, grade, drawn_at, is_last)
  on public.tickets to anon, authenticated;

-- 5) 쓰기는 RPC/관리자만. anon 쓰기 권한은 명시적으로 회수
revoke insert, update, delete, truncate on public.tickets from anon;

-- PostgREST 스키마 캐시 새로고침
notify pgrst, 'reload schema';

commit;

-- =========================================================
-- [선택] 웹소켓(Realtime)까지 잠그기 — 위 1~5만으로도 앱/웹에서 buyer_id 는 못 읽습니다.
-- ---------------------------------------------------------
-- 남는 구멍: Realtime 은 SELECT 정책으로 행만 걸러 보낼 뿐 **컬럼 권한을 적용하지 않아**,
--           anon 키로 웹소켓을 열어두면 새로 뽑힐 때마다 buyer_id 가 payload 에 실려 나갑니다.
-- 대가:     판 화면은 5초 폴링으로 갱신되어 체감 차이가 거의 없지만,
--           홈의 '방금 당첨' 표시는 최대 60초 늦게 갱신됩니다.
-- 판단:     회원 UUID 노출을 완전히 끊고 싶으면 아래를 실행하세요. (1분, 되돌리기 가능)
-- ---------------------------------------------------------
-- do $$
-- begin
--   alter publication supabase_realtime drop table public.tickets;
--   raise notice 'tickets 를 realtime 발행에서 제외했습니다.';
-- exception when others then
--   raise notice 'tickets 는 realtime 발행 목록에 없었습니다 (%):', sqlerrm;
-- end $$;

-- =========================================================
-- 실행 후 확인 (결과가 아래처럼 나오면 정상)
-- ---------------------------------------------------------
-- ① 비로그인 + 회원 UUID 요청 → 42501 / permission denied
--    curl -s "https://<project>.supabase.co/rest/v1/tickets?select=buyer_id&limit=1" \
--         -H "apikey: <anon key>"
--
-- ② 비로그인 + 판매 현황 요청 → 200, buyer_id 없음
--    curl -s "https://<project>.supabase.co/rest/v1/tickets?select=board_id,n,status,buyer_name,grade,drawn_at&status=eq.sold&limit=2" \
--         -H "apikey: <anon key>"
--
-- ③ 비로그인 + 미판매 번호 요청 → 200, 빈 배열 []
--    curl -s "https://<project>.supabase.co/rest/v1/tickets?select=n&status=eq.available&limit=2" \
--         -H "apikey: <anon key>"
--
-- ④ 사이트: 홈 → 판 상세에서 번호판(팔린 번호·등급·마스킹 닉네임)과 판매 수량이 그대로 보이는지,
--    뽑기 1회가 정상 동작하는지 확인.
-- =========================================================
--
-- 되돌리기(문제가 생겼을 때만, 한 줄씩)
--   drop policy if exists tickets_public_read on public.tickets;
--   drop policy if exists tickets_member_read on public.tickets;
--   create policy tickets_select on public.tickets for select using (true);
--   grant select on public.tickets to anon, authenticated;
--   alter publication supabase_realtime add table public.tickets;
