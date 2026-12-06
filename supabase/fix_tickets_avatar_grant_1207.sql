-- 2026-12-07 — tickets.buyer_avatar 컬럼 SELECT 권한 복구 (대표 승인 후 실행)
-- 배경: v4.6.15 설계에 있던 grant select (buyer_avatar) 가 운영 DB 에 없어
--       anon 이 tickets?...buyer_avatar... 를 조회하면 401(42501) → 홈·판 상세 콘솔 에러 + 아바타 도장 미표시.
-- 범위: 아바타 번호(1~16 smallint)만 공개. buyer_id(UUID)·미판매 번호 권한은 건드리지 않는다.
-- 실행: Supabase Dashboard → SQL Editor 에서 아래 2줄 실행.
-- 확인: anon 키로 /rest/v1/tickets?select=board_id,n,buyer_avatar&status=eq.sold&limit=1 → 200
--       anon 키로 /rest/v1/tickets?select=buyer_id&limit=1 → 401 유지
-- 되돌리기: revoke select (buyer_avatar) on public.tickets from anon, authenticated; notify pgrst, 'reload schema';

grant select (buyer_avatar) on public.tickets to anon, authenticated;
notify pgrst, 'reload schema';
