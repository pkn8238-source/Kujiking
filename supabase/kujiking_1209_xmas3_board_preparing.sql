-- =========================================================
-- 쿠지킹 — 「[치이카와] 크리스마스 특집 3탄 쿠지」 200장 준비중(preparing) 등록 기록
-- ---------------------------------------------------------
-- 등록: 2026-12-09 14:22 KST (유저 지시: 표지·구성 그대로 preparing 등록, 공개 오픈은 아직)
-- board_id: 6dbbb1e9-ac6c-4608-b15d-4c5fe7ed65a8
--   · 제목 [치이카와] 크리스마스 특집 3탄 쿠지 · 9,900원 · 200장
--   · status='preparing' + manual.preparing=true → 손님 홈·종료 목록 비노출, 뽑기/결제 잠금
--   · 구성: A1 + B1~B4(각1) + C1~C9(각1) + P186 = 200장, 라스트원(크리스마스 리스) 1개 별도 증정
--   · P상: 치이카와 카드팩 1개 · points 0 · pointOnly false (포인트 전환 없음)
--   · 이미지: assets/products/xmas3-chiikawa/ (cover·last_one·lineup·tier_a·b1~b4·c1~c3), P 카드팩은 assets/products/gyaru6/p_card.jpg
--   · 시드/봉인 해시: 등록 시 생성(64자리 hex). seed 는 서버에만 있고 이 파일에는 적지 않는다.
--
-- 적용 방법 메모:
--   · boards 행은 service_role REST INSERT 로 등록했다.
--   · tickets 200행은 service_role REST 로 넣으면 "permission denied for sequence tickets_id_seq"
--     (v4.5.72 보안 패치 뒤 service_role 에 시퀀스 USAGE 가 없다) → Supabase Dashboard SQL Editor 에서 아래 [1] 실행.
--   · 프런트 코드 변경 없음. 에셋만 배포(commit 8ce1b10).
--
-- 아래 SQL 은 재실행해도 안전하다(멱등). 판을 열 때는 status/manual 만 바꾼다.
-- =========================================================

-- [1] 번호표 1..200 (이미 200행이 있으면 아무 것도 하지 않는다)
insert into public.tickets (board_id, n, status)
select b.id, g.n, 'available'
from public.boards b
cross join generate_series(1, b.ticket_count) as g(n)
where b.id = '6dbbb1e9-ac6c-4608-b15d-4c5fe7ed65a8'
on conflict (board_id, n) do nothing;

-- [2] 확인 — 200행·전부 available·등급 분포(A1·B1~B4 각1·C1~C9 각1·P186)
select (select count(*) from public.tickets where board_id = b.id)                as tickets,
       (select count(*) from public.tickets where board_id = b.id and status = 'available') as available,
       encode(extensions.digest(b.seed, 'sha256'), 'hex') = b.seed_hash           as hash_ok,
       b.status, b.manual->>'preparing' as preparing
from public.boards b
where b.id = '6dbbb1e9-ac6c-4608-b15d-4c5fe7ed65a8';

select public.ticket_grade(b.seed, b.ticket_count, b.tiers, t.n) as grade, count(*) as cnt
from public.boards b
join public.tickets t on t.board_id = b.id
where b.id = '6dbbb1e9-ac6c-4608-b15d-4c5fe7ed65a8'
group by 1 order by 1;

-- [3] 오픈할 때(유저 지시가 있을 때만) — 상태만 바꾼다. 시드·등급·번호표는 그대로 둔다.
-- update public.boards
--    set status = 'open',
--        manual = (manual - 'preparing')
--  where id = '6dbbb1e9-ac6c-4608-b15d-4c5fe7ed65a8';
