-- ============================================================
-- 쿠지킹 — boards.status 에 'preparing'(준비중·오픈 예정) 정식 추가  (선택 사항)
-- v4.4.33~4.4.37 프런트는 이미 준비중을 지원합니다.
--   · status = 'preparing'  →  준비중
--   · status = 'closed' + manual.preparing = true  →  준비중 (제약 때문에 임시 저장된 형태)
-- 이 SQL 을 실행하면 두 번째 형태(closed + 플래그)를 쓰지 않아도 되고,
-- 준비중 판의 seed 가 공개 뷰에 내려가지 않습니다.
-- ※ 실행하지 않아도 사이트는 정상 동작합니다. 판을 '판매 중'으로 열면 사이트가 새 시드로 다시 봉인합니다.
-- ============================================================

-- 0) 지금 걸려 있는 status 제약 이름 확인 (결과가 boards_status_check 가 아니면 아래 1)의 이름을 맞춰 주세요)
select conname, pg_get_constraintdef(oid) as def
from pg_constraint
where conrelid = 'public.boards'::regclass and contype = 'c';

-- 1) status CHECK 에 preparing 추가
alter table public.boards drop constraint if exists boards_status_check;
alter table public.boards
  add constraint boards_status_check check (status in ('open', 'closed', 'preparing'));

-- 2) 공개 뷰 — seed 는 'closed'(판 종료)일 때만 공개. preparing 은 NULL
create or replace view public.public_boards as
select
  b.id,
  b.title,
  b.category,
  b.cover,
  b.price,
  b.ticket_count,
  b.tiers,
  b.last_one_label,
  b.last_one_image,
  b.last_one_desc,
  b.last_one_winner_id,
  b.last_one_winner_name,
  b.last_one_won_at,
  b.manual,
  b.status,
  b.seed_hash,
  b.created_at,
  b.sealed_at,
  case when b.status = 'closed' then b.seed else null end as seed
from public.boards b;

comment on view public.public_boards is
  '쿠지킹 공개 판 목록 — 진행 중(open)·준비 중(preparing) 판의 seed 는 NULL. 판이 closed 로 종료된 뒤에만 seed 가 공개된다.';

grant select on public.public_boards to anon, authenticated;

-- 3) 이미 등록된 나히아 판을 정식 preparing 상태로 전환 (closed + manual.preparing → preparing)
update public.boards
   set status = 'preparing',
       manual = (manual - 'preparing')
 where title = '[나의 히어로 아카데미아] 히어로 자체쿠지'
   and status in ('closed', 'preparing');

-- 4) 확인 — preparing_seed_in_view 가 0 이어야 정상
select
  (select count(*) from public.public_boards where status = 'preparing')                        as preparing_boards,
  (select count(*) from public.public_boards where status = 'preparing' and seed is not null)   as preparing_seed_in_view,
  (select count(*) from public.public_boards where status <> 'closed' and seed is not null)     as open_seed_in_view;

notify pgrst, 'reload schema';
