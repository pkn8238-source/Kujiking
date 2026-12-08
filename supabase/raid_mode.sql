-- ============================================================
-- 쿠지킹 — ⚔️ 10구 토벌전(레이드) 모드  ·  초안 (v4.7.0-raid-draft)
-- ------------------------------------------------------------
-- · 판 모드: board_mode = 'raid'
--     1~N-1번째 구매/뽑기 → 등급 비공개(내 보관함·당첨내역·실시간현황·판매내역)
--     마지막 1장 판매 완료     → boards.raid_reveal_at = now() + N분 (기본 3분)
--     raid_reveal_at 이후      → 등급 공개 (앱이 3분 카운트다운 뒤 연출과 함께 표시)
--
-- · 이 파일은 '초안'입니다. 운영 DB에 바로 실행하지 말고,
--   ① 백업 → ② 테스트 프로젝트에서 실행 → ③ 앱(v4.7.x)·워커 배포 순서로 반영하세요.
--   (기존 뽑기·결제·보관함·배송·정산 동작은 board_mode='normal' 판에서 100% 그대로입니다)
--
-- · 적용 순서 권장:
--   1) 이 SQL (컬럼·트리거·뷰·RPC 추가)
--   2) 워커 raid_notify.py (완판 감지 → 쪽지 + 솔라피 문자)
--   3) 프런트(assets/app.js) — 이미 로컬 브랜치 feat/raid-mode 에 구현
--
-- 실행 전 확인:  select version();
-- ============================================================

begin;

-- ------------------------------------------------------------
-- [1] boards 컬럼
-- ------------------------------------------------------------
alter table public.boards add column if not exists board_mode          text        not null default 'normal';
alter table public.boards add column if not exists raid_reveal_at      timestamptz;
alter table public.boards add column if not exists raid_notified_at    timestamptz;
alter table public.boards add column if not exists raid_reveal_seconds integer     not null default 180;

do $do$
begin
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.boards'::regclass and conname = 'boards_board_mode_check') then
    alter table public.boards
      add constraint boards_board_mode_check check (board_mode in ('normal', 'raid'));
  end if;
  if not exists (select 1 from pg_constraint
                  where conrelid = 'public.boards'::regclass and conname = 'boards_raid_reveal_seconds_check') then
    alter table public.boards
      add constraint boards_raid_reveal_seconds_check
      check (raid_reveal_seconds between 10 and 3600);   -- 테스트 10초 ~ 최대 1시간
  end if;
end $do$;

create index if not exists boards_raid_reveal_idx
  on public.boards (raid_reveal_at) where board_mode = 'raid';

comment on column public.boards.board_mode          is '판 모드 — normal(일반) / raid(토벌전: 완판 전 등급 비공개, 완판 후 N분 뒤 일괄 공개)';
comment on column public.boards.raid_reveal_at      is '토벌전 결과 공개 시각 (완판 순간 now()+raid_reveal_seconds). NULL 이면 아직 완판 전';
comment on column public.boards.raid_notified_at    is '완판 알림(쪽지+문자) 발송 완료 시각 — 워커가 한 번만 보내도록 표시';
comment on column public.boards.raid_reveal_seconds is '완판 후 결과 공개까지 대기 초 (기본 180 = 3분)';

-- ------------------------------------------------------------
-- [2] 공통 헬퍼 — 지금 이 판의 등급을 숨겨야 하나?
--     · raid 판이고, 아직 종료(closed)되지 않았고, 공개 시각 전이면 TRUE
--     · 관리자 조기 마감(closed)한 판은 정산·공정성 검증을 위해 공개로 본다
-- ------------------------------------------------------------
create or replace function public.kj_raid_locked(p_board_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, extensions
as $$
  select coalesce((
    select (b.board_mode = 'raid')
           and (b.status <> 'closed')
           and (b.raid_reveal_at is null or now() < b.raid_reveal_at)
      from public.boards b
     where b.id = p_board_id
  ), false);
$$;

grant execute on function public.kj_raid_locked(uuid) to anon, authenticated;

-- 공개 시각(앱 카운트다운용) — 잠겨 있을 때만 값, 아니면 NULL
create or replace function public.kj_raid_reveal_at(p_board_id uuid)
returns timestamptz
language sql
stable
security definer
set search_path = public, extensions
as $$
  select b.raid_reveal_at
    from public.boards b
   where b.id = p_board_id and b.board_mode = 'raid';
$$;

grant execute on function public.kj_raid_reveal_at(uuid) to anon, authenticated;

-- ------------------------------------------------------------
-- [3] 완판 감지 트리거 — 마지막 1장이 'sold' 로 바뀌는 순간 공개 시각을 박는다
--     · boards 행을 for update 로 잠가서, 동시에 두 사람이 마지막 구를
--       살 수 없도록(티켓 잠금) + 공개 시각이 두 번 찍히지 않도록 한다
--     · 이미 raid_reveal_at 이 있으면 건드리지 않는다(재판매·복구 안전)
-- ------------------------------------------------------------
create or replace function public.kj_raid_on_sold()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_board public.boards%rowtype;
  v_left  integer := 0;
  v_secs  integer := 180;
begin
  if new.status <> 'sold' or coalesce(old.status, '') = 'sold' then
    return new;
  end if;

  select * into v_board from public.boards where id = new.board_id for update;
  if not found then
    return new;
  end if;
  if v_board.board_mode <> 'raid' or v_board.raid_reveal_at is not null then
    return new;
  end if;

  select count(*) into v_left
    from public.tickets
   where board_id = new.board_id and status = 'available';

  if v_left = 0 then
    v_secs := greatest(10, least(3600, coalesce(v_board.raid_reveal_seconds, 180)));
    update public.boards
       set raid_reveal_at = now() + make_interval(secs => v_secs)
     where id = new.board_id;
  end if;

  return new;
end;
$$;

drop trigger if exists kj_raid_sold_out on public.tickets;
create trigger kj_raid_sold_out
  after update of status on public.tickets
  for each row execute function public.kj_raid_on_sold();

-- ------------------------------------------------------------
-- [4] 판매 내역(번호판·실시간현황) — 서버에서 등급을 지운다
--     앱은 raid 판이 잠겨 있으면 이 RPC 로 읽는다 (tickets 테이블 직접 조회 대신)
--     · 등급/상품명을 NULL 로 내려 주므로 F12·직접 REST 호출로도 미리 볼 수 없다
--     · 관리자(테스트) 화면은 tickets 를 직접 읽으므로 영향 없음
-- ------------------------------------------------------------
create or replace function public.board_sold_rows(p_board_id uuid)
returns table (
  board_id    uuid,
  n           integer,
  status      text,
  buyer_name  text,
  buyer_avatar text,
  grade       text,
  drawn_at    timestamptz,
  is_last     boolean
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select t.board_id,
         t.n,
         t.status,
         t.buyer_name,
         t.buyer_avatar,
         case when public.kj_raid_locked(t.board_id) then null else t.grade end,
         t.drawn_at,
         t.is_last
    from public.tickets t
   where t.board_id = p_board_id
     and t.status = 'sold';
$$;

grant execute on function public.board_sold_rows(uuid) to anon, authenticated;

-- ------------------------------------------------------------
-- [5] 내 보관함·당첨 내역 — 본인 뽑기 기록에서도 등급을 지운다
--     · security definer 뷰라 RLS 를 우회하므로 where user_id = auth.uid() 로
--       본인 행만 내보낸다 (security_barrier 로 조건 유출 차단)
--     · P상 포인트(points)도 공개 전에는 0 으로 가린다
--       (실제 적립은 뽑기 RPC 가 이미 처리 — 잔액은 늘어나 있다)
-- ------------------------------------------------------------
create or replace view public.my_draws_safe
with (security_invoker = off, security_barrier = true) as
select d.id,
       d.user_id,
       d.board_id,
       d.n,
       case when public.kj_raid_locked(d.board_id) then null else d.grade end       as grade,
       case when public.kj_raid_locked(d.board_id) then null else d.tier_label end  as tier_label,
       case when public.kj_raid_locked(d.board_id) then 0    else d.points end      as points,
       d.item_status,
       d.source,
       d.is_last,
       d.is_last_one,
       d.created_at
  from public.draws d
 where d.user_id = auth.uid();

comment on view public.my_draws_safe is
  '내 보관함·당첨 내역용 draws 뷰 — 토벌전(raid) 판에서 완판 공개 전에는 grade·tier_label·points 를 NULL/0 으로 가린다.';

grant select on public.my_draws_safe to authenticated;

-- ------------------------------------------------------------
-- [6] 뽑기 응답 마스킹 — draw_ticket 래퍼 교체
--     · 본문(draw_ticket_core)은 그대로 두고, 래퍼에서 돌아온 jsonb 의
--       grade / tier_label / points / last_one_* 값을 지운다
--     · 10번째(마지막) 구매자에게도 등급이 그대로 내려가지 않게 한다
--       (완판 트리거가 같은 트랜잭션에서 raid_reveal_at 을 먼저 박으므로
--        마지막 구매 시점에도 kj_raid_locked = true)
-- ------------------------------------------------------------
do $do$
begin
  if to_regprocedure('public.draw_ticket_core(uuid, integer, uuid, text, boolean)') is null then
    raise notice 'draw_ticket_core 가 없어 마스킹 래퍼를 건너뜁니다. (스키마 확인 필요)';
    return;
  end if;

  execute $fn$
    create or replace function public.draw_ticket(
      p_board_id uuid,
      p_ticket_no integer,
      p_coupon_id uuid default null,
      p_code text default null,
      p_use_points boolean default false
    ) returns jsonb
    language plpgsql
    security definer
    set search_path = public, extensions
    as $body$
    declare
      v_title text;
      v_res   jsonb;
      v_code  text;
      v_bonus integer := 0;
      v_bal   integer;
      v_locked boolean;
      v_reveal timestamptz;
      v_left  integer;
    begin
      select title into v_title from public.boards where id = p_board_id;

      if to_regprocedure('public.kj_point_ctx(text,text,text)') is not null then
        perform public.kj_point_ctx(
          'draw',
          coalesce(v_title, '쿠지') || ' ' || coalesce(p_ticket_no::text, '') || '번 · P상 포인트 적립',
          null
        );
      end if;

      v_res := public.draw_ticket_core(p_board_id, p_ticket_no, p_coupon_id, p_code, p_use_points);

      /* ⚔️ 토벌전 — 완판 공개 전에는 결과를 응답에서 지운다 */
      v_locked := public.kj_raid_locked(p_board_id);
      if v_locked then
        select b.raid_reveal_at into v_reveal from public.boards b where b.id = p_board_id;
        select count(*) into v_left from public.tickets
         where board_id = p_board_id and status = 'available';

        v_res := coalesce(v_res, '{}'::jsonb)
                 - 'grade' - 'tier_label' - 'points' - 'last_one_label'
                 - 'last_one_image' - 'last_one_desc' - 'last_one_won'
                 - 'last_one_winner_name'
              || jsonb_build_object(
                   'grade',        null,
                   'tier_label',   null,
                   'points',       0,
                   'raid_locked',  true,
                   'raid_reveal_at', v_reveal,
                   'remaining',    v_left
                 );
      else
        v_res := coalesce(v_res, '{}'::jsonb) || jsonb_build_object('raid_locked', false);
      end if;

      if p_code is not null and btrim(p_code) <> '' then
        v_code := upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
        select coalesce(ec.bonus_points, 0) into v_bonus
          from public.exchange_codes ec
         where upper(regexp_replace(ec.code, '[^A-Za-z0-9]', '', 'g')) = v_code
           and ec.used_by = auth.uid()
         limit 1;

        if coalesce(v_bonus, 0) > 0 then
          select coalesce(points, 0) into v_bal from public.profiles where id = auth.uid();
          v_res := v_res || jsonb_build_object(
            'bonus_points', v_bonus,
            'points_balance', coalesce(v_bal, 0)
          );
        end if;
      end if;

      return v_res;
    end;
    $body$;
  $fn$;

  execute 'revoke all on function public.draw_ticket_core(uuid, integer, uuid, text, boolean) from public, anon, authenticated';
  execute 'grant execute on function public.draw_ticket(uuid, integer, uuid, text, boolean) to anon, authenticated';
end $do$;

-- ------------------------------------------------------------
-- [7] 공개 판 뷰 — board_mode / raid_reveal_at 을 앱에 내려 준다
--     (시드·등급 배치 등 기존 컬럼 구성은 그대로 유지)
-- ------------------------------------------------------------
/* ⚠️ 2026-12-08 v4.7.9 — 운영 DB 의 public_boards 는 12-06 미들상(v4.6.49) 이후
   middle_one_* 7개 컬럼을 더 가지고 있다. 아래 정의에서 그 컬럼을 빼고 덮어쓰면
   CREATE OR REPLACE VIEW 가 'cannot drop columns from view' 로 실패하거나(운영 DB)
   성공하더라도 미들상 표시가 사라진다. 그래서 기존 컬럼 순서 그대로 + 끝에
   middle_one_* → board_mode·raid_reveal_at·raid_reveal_seconds 순으로 덧붙인다. */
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
  case when b.status = 'closed' then b.seed else null end as seed,
  b.middle_one_at,
  b.middle_one_label,
  b.middle_one_image,
  b.middle_one_desc,
  b.middle_one_winner_id,
  b.middle_one_winner_name,
  b.middle_one_won_at,
  b.board_mode,
  b.raid_reveal_at,
  b.raid_reveal_seconds
from public.boards b;

comment on view public.public_boards is
  '쿠지킹 공개 판 목록 — 진행 중(open)·준비 중(preparing) 판의 seed 는 NULL. 토벌전은 board_mode·raid_reveal_at(공개 시각)을 함께 내려 카운트다운에 쓴다.';

grant select on public.public_boards to anon, authenticated;

-- ------------------------------------------------------------
-- [8] 관리자 — 판을 토벌전으로 바꾸기 / 일반 판으로 되돌리기
--     · 이미 1장이라도 팔린 판은 모드를 바꿀 수 없다(결과 노출 규칙이 섞임)
--     · 라스트원상 상품은 토벌전에서 쓰지 않는다 → last_one_label 비움(선택)
-- ------------------------------------------------------------
create or replace function public.admin_set_board_mode(
  p_board_id uuid,
  p_mode text,
  p_reveal_seconds integer default 180
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sold integer := 0;
  v_mode text := lower(coalesce(nullif(btrim(p_mode), ''), 'normal'));
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  if v_mode not in ('normal', 'raid') then
    raise exception '판 모드는 normal 또는 raid 만 쓸 수 있습니다.';
  end if;

  select count(*) into v_sold from public.tickets
   where board_id = p_board_id and status = 'sold';

  if v_sold > 0 then
    raise exception '이미 %장이 팔린 판은 판 모드를 바꿀 수 없습니다. 새 판으로 만들어 주세요.', v_sold;
  end if;

  update public.boards
     set board_mode          = v_mode,
         raid_reveal_seconds = greatest(10, least(3600, coalesce(p_reveal_seconds, 180))),
         raid_reveal_at      = null,
         raid_notified_at    = null
   where id = p_board_id;

  if not found then
    raise exception '판을 찾을 수 없습니다.';
  end if;

  return jsonb_build_object('id', p_board_id, 'board_mode', v_mode,
                            'raid_reveal_seconds', greatest(10, least(3600, coalesce(p_reveal_seconds, 180))));
end;
$$;

grant execute on function public.admin_set_board_mode(uuid, text, integer) to authenticated;

-- ------------------------------------------------------------
-- [9] 관리자 — 결과 즉시 공개 / 다시 잠그기 (라이브 진행 보조)
-- ------------------------------------------------------------
create or replace function public.admin_raid_reveal_now(p_board_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if not public.is_admin() and not public.kj_is_raid_tester() then
    raise exception '관리자 또는 테스트 계정만 사용할 수 있습니다.';
  end if;
  /* 테스트 계정은 준비중 테스트 판에서만 즉시 공개할 수 있다 */
  if not public.is_admin() and not exists (
    select 1 from public.boards where id = p_board_id and status = 'preparing'
  ) then
    raise exception '오픈된 판은 관리자만 즉시 공개할 수 있습니다.';
  end if;
  update public.boards set raid_reveal_at = now() where id = p_board_id and board_mode = 'raid';
  if not found then
    raise exception '토벌전 판이 아닙니다.';
  end if;
  return jsonb_build_object('id', p_board_id, 'raid_reveal_at', now());
end;
$$;

grant execute on function public.admin_raid_reveal_now(uuid) to authenticated;

-- ------------------------------------------------------------
-- [9-1] 테스트 계정 판별 — `live@kujiking.co.kr` (닉네임 쿠지킹라이브)
--     · 대표 계정 비번 없이도 토벌전 테스트 판을 직접 뽑아 볼 수 있게 한다
--     · 뽑기·초기화·즉시 공개만 열어 주고, 관리자 기능(is_admin)은 주지 않는다
-- ------------------------------------------------------------
create or replace function public.kj_is_raid_tester()
returns boolean
language sql stable security definer set search_path = public, extensions
as $$
  select exists (
    select 1 from public.profiles p
     where p.id = auth.uid()
       and lower(coalesce(p.email, '')) = 'live@kujiking.co.kr'
  );
$$;

grant execute on function public.kj_is_raid_tester() to authenticated;

-- ------------------------------------------------------------
-- [9-2] 관리자 테스트 뽑기 — 준비중(preparing) 토벌전 판을 실제로 뽑아 보는 길
--     · 관리자(is_admin)만, board_mode='raid' 이고 status='preparing' 인 판에서만 동작한다.
--     · 정식 오픈(open) 뒤에는 이 함수가 거부하므로, 손님 판매 경로에는 아무 영향이 없다.
--     · 등급은 draw_ticket 과 똑같이 ticket_grade(seed, ticket_count, tiers, n) 로 정한다
--       (봉인된 배치 그대로 — 실제 오픈 때 나올 결과와 같다).
--     · 포인트·쿠폰·교환 코드를 쓰지 않는다(테스트라 차감·적립 없음). P상도 0P 로 기록.
--     · 마지막 1장이 팔리면 [3] 트리거가 raid_reveal_at 을 박으므로, 앱의 카운트다운 →
--       공개 연출 → (관리자) 즉시 공개/초기화까지 실제 경로 그대로 확인할 수 있다.
-- ------------------------------------------------------------
create or replace function public.admin_raid_test_draw(
  p_board_id uuid,
  p_ticket_no integer
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_uid     uuid := auth.uid();  v_board   public.boards%rowtype;
  v_ticket  public.tickets%rowtype;
  v_profile public.profiles%rowtype;
  v_grade   text;
  v_tier    jsonb;
  v_points  integer := 0;
  v_status  text := '보관중';
  v_left    integer := 0;
  v_is_last boolean := false;
  v_draw_id uuid := gen_random_uuid();
  v_locked  boolean;
  v_reveal  timestamptz;
begin
  if not public.is_admin() and not public.kj_is_raid_tester() then
    raise exception '관리자 또는 테스트 계정만 사용할 수 있습니다.';
  end if;
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;

  select * into v_board from public.boards where id = p_board_id for update;
  if not found then
    raise exception '판을 찾을 수 없습니다.';
  end if;
  if v_board.board_mode <> 'raid' then
    raise exception '토벌전(raid) 판에서만 쓸 수 있는 테스트입니다.';
  end if;
  if v_board.status <> 'preparing' then
    raise exception '준비중(preparing) 상태의 테스트 판에서만 뽑을 수 있습니다. (지금 상태: %)', v_board.status;
  end if;

  select * into v_ticket from public.tickets
   where board_id = p_board_id and n = p_ticket_no for update;
  if not found then
    raise exception '존재하지 않는 번호입니다.';
  end if;
  if v_ticket.status <> 'available' then
    raise exception '이미 판매된 번호입니다. 다른 번호를 골라 주세요.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;

  v_grade := public.ticket_grade(v_board.seed, v_board.ticket_count, v_board.tiers, p_ticket_no);
  select t.tier into v_tier
    from jsonb_array_elements(v_board.tiers) with ordinality as t(tier, ord)
   where t.tier->>'grade' = v_grade
   limit 1;

  update public.tickets
     set status = 'sold', buyer_id = v_uid,
         buyer_name = public.mask_name(coalesce(v_profile.nickname, '관리자')),
         grade = v_grade, drawn_at = now()
   where id = v_ticket.id;

  select count(*) into v_left from public.tickets
   where board_id = p_board_id and status = 'available';
  v_is_last := (v_left = 0);

  /* P상(포인트)도 테스트에서는 적립하지 않는다 — 잔액·정산을 건드리지 않기 위해 0P */
  if coalesce((v_tier->>'pointOnly')::boolean, false)
     or coalesce((v_tier->>'points')::int, 0) > 0 then
    v_status := '포인트지급';
    v_points := 0;
  end if;

  insert into public.draws (id, user_id, board_id, n, grade, tier_label, points, item_status, source, is_last, is_last_one)
  values (v_draw_id, v_uid, p_board_id, p_ticket_no, v_grade, v_tier->>'label', v_points, v_status, 'admin_test', v_is_last, false);

  v_locked := public.kj_raid_locked(p_board_id);
  select b.raid_reveal_at into v_reveal from public.boards b where b.id = p_board_id;

  return jsonb_build_object(
    'id', v_draw_id,
    'board_id', p_board_id,
    'n', p_ticket_no,
    'grade', case when v_locked then null else v_grade end,
    'tier_label', case when v_locked then null else v_tier->>'label' end,
    'points', 0,
    'item_status', v_status,
    'is_last', v_is_last,
    'remaining', v_left,
    'raid_locked', v_locked,
    'raid_reveal_at', v_reveal,
    'source', 'admin_test',
    'test_mode', true
  );
end;
$$;

grant execute on function public.admin_raid_test_draw(uuid, integer) to authenticated;

-- ------------------------------------------------------------
-- [9-3] 관리자 테스트 초기화 — 테스트로 판 티켓을 전부 원상복구 (정식 오픈 전 필수)
--     · tickets  : available 로 되돌리고 구매자·등급·뽑기시각·라스트원 표시를 비운다
--     · draws / deliveries : 그 판 기록 삭제 (테스트로 쌓인 보관함·배송)
--     · boards   : 공개 시각·알림 시각·라스트원/미들상 당첨자 비우기 (status 는 건드리지 않는다)
--     · 시드·봉인 해시·등급 배치·포인트 잔액은 건드리지 않는다(테스트는 0P 로만 기록됨)
-- ------------------------------------------------------------
create or replace function public.admin_raid_test_reset(p_board_id uuid)
returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_board public.boards%rowtype;
  v_sold  integer := 0;
begin
  if not public.is_admin() and not public.kj_is_raid_tester() then
    raise exception '관리자 또는 테스트 계정만 사용할 수 있습니다.';
  end if;

  select * into v_board from public.boards where id = p_board_id for update;
  if not found then
    raise exception '판을 찾을 수 없습니다.';
  end if;
  if v_board.board_mode <> 'raid' then
    raise exception '토벌전(raid) 판에서만 쓸 수 있는 초기화입니다.';
  end if;
  /* 관리자가 아니면 준비중(preparing) 테스트 판에서만 초기화할 수 있다 */
  if not public.is_admin() and v_board.status <> 'preparing' then
    raise exception '오픈된 판은 관리자만 초기화할 수 있습니다.';
  end if;

  select count(*) into v_sold from public.tickets
   where board_id = p_board_id and status = 'sold';

  delete from public.deliveries where board_id = p_board_id;
  delete from public.draws      where board_id = p_board_id;
  update public.tickets
     set status = 'available', buyer_id = null, buyer_name = null,
         grade = null, drawn_at = null, is_last = false
   where board_id = p_board_id;
  update public.boards
     set raid_reveal_at        = null,
         raid_notified_at      = null,
         last_one_winner_id    = null,
         last_one_winner_name  = null,
         last_one_won_at       = null,
         middle_one_winner_id  = null,
         middle_one_winner_name = null,
         middle_one_won_at     = null
   where id = p_board_id;

  return jsonb_build_object('board_id', p_board_id, 'reset', v_sold,
                            'status', v_board.status, 'board_mode', v_board.board_mode);
end;
$$;

grant execute on function public.admin_raid_test_reset(uuid) to authenticated;

-- ------------------------------------------------------------
-- [10] (선택) P상 포인트를 공개 시점에 적립하는 2단계안
--      기본값(위 5번)은 '즉시 적립 + 표시만 가림'이라, 보유 포인트가 늘어난
--      것으로 P상 여부를 짐작할 수 있다. 그것까지 막고 싶을 때만 아래를 켠다.
--      · draw_ticket_core 에서 P상 포인트 지급을 '보류'로 바꾸는 패치는
--        본문 함수를 교체해야 하므로 여기서는 자리만 남겨 둔다.
--        (운영 반영 전 2차 검토 필요 — 포인트 적립 누락 위험이 있음)
-- ------------------------------------------------------------
-- create or replace function public.kj_raid_settle_points(p_board_id uuid) ...

-- ------------------------------------------------------------
-- [11] 확인 (쓰기 없음) — 모두 1/값이 보이면 적용 완료
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'boards'
      and column_name in ('board_mode', 'raid_reveal_at', 'raid_notified_at', 'raid_reveal_seconds')) as board_cols,
  (select count(*) from pg_trigger
    where tgrelid = 'public.tickets'::regclass and tgname = 'kj_raid_sold_out')                       as raid_trigger,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('kj_raid_locked', 'kj_raid_reveal_at', 'board_sold_rows',
                        'admin_set_board_mode', 'admin_raid_reveal_now',
                        'admin_raid_test_draw', 'admin_raid_test_reset'))                        as raid_funcs,
  (select count(*) from public.public_boards where board_mode = 'raid')                               as raid_boards,
  (select count(*) from public.boards
    where board_mode = 'raid' and raid_reveal_at is not null and raid_notified_at is null)            as notify_waiting;

commit;
notify pgrst, 'reload schema';

-- ============================================================
-- 롤백 (필요할 때만, 역순)
-- ------------------------------------------------------------
-- drop trigger if exists kj_raid_sold_out on public.tickets;
-- drop function if exists public.kj_raid_on_sold();
-- drop view     if exists public.my_draws_safe;
-- drop function if exists public.board_sold_rows(uuid);
-- drop function if exists public.admin_raid_test_reset(uuid);
-- drop function if exists public.admin_raid_test_draw(uuid, integer);
-- drop function if exists public.admin_raid_reveal_now(uuid);
-- drop function if exists public.admin_set_board_mode(uuid, text, integer);
-- drop function if exists public.kj_raid_reveal_at(uuid);
-- drop function if exists public.kj_raid_locked(uuid);
-- -- draw_ticket 은 직전 버전(kujiking_shipping_bonus_4000p.sql 의 래퍼)으로 다시 만든다
-- -- public_boards 는 kujiking_preparing_status.sql 로 되돌린다
-- alter table public.boards drop column if exists raid_reveal_seconds;
-- alter table public.boards drop column if exists raid_notified_at;
-- alter table public.boards drop column if exists raid_reveal_at;
-- alter table public.boards drop column if exists board_mode;
-- ============================================================
