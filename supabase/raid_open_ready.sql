-- ============================================================
-- 쿠지킹 ⚔️ 10구 토벌전 — 5분 자동오픈 · 전원 '준비완료' 즉시 오픈 · 네이버 스토어 번호 판매 연동
-- (2026-12-10 · v4.9.0-raid-open)
-- ------------------------------------------------------------
-- 이 파일이 하는 일
--   1) 완판 후 대기시간 기본값을 5분(300초)으로 바꾼다 (판별 값은 boards.raid_reveal_seconds)
--   2) `raid_ready` 테이블 — 구매자별 '오픈 준비완료' 도장 (한 사람 1개)
--   3) RPC `raid_ready_state`   — 준비완료 X / N명, 내가 눌렀는지, 오픈 시각 (누구나 조회)
--      RPC `raid_ready_mark`    — 내가 준비완료 누르기 → 전원이면 즉시 오픈(raid_reveal_at = now)
--   4) RPC `kj_raid_sell_slot`  — 스마트스토어 주문 → 그 번호(1~10)를 판매완료로 점유 (워커 전용)
--      RPC `kj_raid_claim_slot` — 손님이 교환코드를 넣으면 그 번호를 내 계정에 연결 + 보관함 기록
--      RPC `kj_raid_cancel_slot`— 취소: 오픈 전이면 번호 원복·타이머 중단, 오픈 후면 코드/번호 차단
--   5) `tickets.buyer_phone` · `exchange_codes.slot_n` · `boards.raid_early_open_at` 컬럼
--
-- 안전 원칙
--   · 추가만 한다(ADD COLUMN / CREATE TABLE / CREATE OR REPLACE FUNCTION). 기존 테이블 데이터는 지우지 않는다.
--   · normal(일반 쿠지) 판의 뽑기·결제·보관함·배송·정산 경로는 한 줄도 바뀌지 않는다.
--     (draw_ticket / draw_ticket_core / redeem_exchange_code 는 건드리지 않는다)
--   · 완판 전에는 등급이 새지 않도록 `kj_raid_locked`(기존) 규칙을 그대로 쓴다.
--
-- 실행: Supabase Dashboard → SQL Editor → New query → 전체 붙여넣고 Run
-- 롤백은 파일 맨 아래.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- [0] 백업 (오늘 날짜 스냅샷 — 되돌릴 때 이 표에서 복구)
-- ------------------------------------------------------------
create table if not exists public.bk_boards_20261210 as
  select * from public.boards where board_mode = 'raid';
create table if not exists public.bk_tickets_20261210 as
  select t.* from public.tickets t
    join public.boards b on b.id = t.board_id
   where b.board_mode = 'raid';
create table if not exists public.bk_codes_20261210 as
  select ec.* from public.exchange_codes ec
    join public.boards b on b.id = ec.board_id
   where b.board_mode = 'raid';

-- ------------------------------------------------------------
-- [1] 컬럼 (추가만)
-- ------------------------------------------------------------
alter table public.tickets         add column if not exists buyer_phone text;
alter table public.exchange_codes  add column if not exists slot_n integer;
alter table public.boards          add column if not exists raid_early_open_at timestamptz;

comment on column public.tickets.buyer_phone        is '토벌전 — 스토어 주문자 휴대폰(숫자만). 구매자 매칭·취소 원복에 쓴다. 손님 화면에는 내려가지 않는다.';
comment on column public.exchange_codes.slot_n      is '토벌전 — 이 코드가 가리키는 번호(1~10). NULL 이면 일반 코드.';
comment on column public.boards.raid_early_open_at  is '토벌전 — 전원 준비완료로 5분을 기다리지 않고 오픈한 시각 (타이머 오픈이면 NULL).';

create index if not exists tickets_raid_phone_idx on public.tickets (board_id, buyer_phone) where buyer_phone is not null;
create index if not exists codes_slot_idx on public.exchange_codes (board_id, slot_n) where slot_n is not null;

-- 완판 후 기본 대기 = 5분
alter table public.boards alter column raid_reveal_seconds set default 300;
update public.boards
   set raid_reveal_seconds = 300
 where board_mode = 'raid'
   and status <> 'closed'
   and coalesce(raid_reveal_seconds, 180) = 180;

-- ------------------------------------------------------------
-- [2] 준비완료 도장 테이블 (함수로만 읽고 쓴다)
-- ------------------------------------------------------------
create table if not exists public.raid_ready (
  board_id uuid not null references public.boards(id)   on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  ready_at timestamptz not null default now(),
  primary key (board_id, user_id)
);

alter table public.raid_ready enable row level security;
revoke all on public.raid_ready from anon, authenticated;
grant select, insert, update, delete on public.raid_ready to service_role;

comment on table public.raid_ready is
  '토벌전 오픈 준비완료 도장 — (판, 회원) 1개. 손님은 raid_ready_mark() 로만 누를 수 있고 표는 직접 못 읽는다.';

-- ------------------------------------------------------------
-- [3] 공통: 이 판의 구매자 수 / 준비완료 수
--     · 구매자 1명 = 계정(buyer_id) 또는 휴대폰(buyer_phone, 계정 미가입 주문) 1개
--     · 준비완료는 계정으로 누르므로, 아직 코드를 등록하지 않은(계정 없는) 구매자가 있으면
--       '전원 준비완료'가 될 수 없다 → 5분 타이머로 오픈된다(안전한 쪽).
-- ------------------------------------------------------------
create or replace function public.kj_raid_stats(
  p_board_id uuid,
  out total integer,
  out ready integer
)
language sql
stable
security definer
set search_path = public, extensions
as $$
  with sold as (
    select t.buyer_id,
           nullif(regexp_replace(coalesce(t.buyer_phone, ''), '\D', '', 'g'), '') as phone
      from public.tickets t
     where t.board_id = p_board_id and t.status = 'sold'
  ),
  ids as (
    select distinct coalesce(buyer_id::text, 'p:' || phone) as ident
      from sold
     where buyer_id is not null or phone is not null
  )
  select (select count(*)::int from ids),
         (select count(distinct r.user_id)::int
            from public.raid_ready r
           where r.board_id = p_board_id
             and exists (select 1 from sold s where s.buyer_id = r.user_id));
$$;

-- ------------------------------------------------------------
-- [4] 준비완료 현황 조회 (비로그인도 조회 가능 — 개인정보 없음)
-- ------------------------------------------------------------
create or replace function public.raid_ready_state(p_board_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public, extensions
as $$
declare
  v_uid   uuid := auth.uid();
  v_board public.boards%rowtype;
  v_total integer := 0;
  v_ready integer := 0;
  v_mine  boolean := false;
  v_iown  boolean := false;
begin
  select * into v_board from public.boards where id = p_board_id;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  select s.total, s.ready into v_total, v_ready from public.kj_raid_stats(p_board_id) s;

  if v_uid is not null then
    select exists (select 1 from public.raid_ready r
                    where r.board_id = p_board_id and r.user_id = v_uid) into v_mine;

    select exists (
      select 1
        from public.tickets t
        left join public.profiles p on p.id = v_uid
       where t.board_id = p_board_id
         and t.status = 'sold'
         and (t.buyer_id = v_uid
              or (t.buyer_id is null
                  and nullif(regexp_replace(coalesce(t.buyer_phone, ''), '\D', '', 'g'), '') is not null
                  and regexp_replace(coalesce(t.buyer_phone, ''), '\D', '', 'g')
                      = nullif(regexp_replace(coalesce(p.phone, ''), '\D', '', 'g'), '')))
    ) into v_iown;
  end if;

  return jsonb_build_object(
    'ok', true,
    'board_id', p_board_id,
    'mode', v_board.board_mode,
    'status', v_board.status,
    'total', coalesce(v_total, 0),
    'ready', coalesce(v_ready, 0),
    'mine', v_mine,
    'i_own', v_iown,
    'open_at', v_board.raid_reveal_at,
    'opened', (v_board.status = 'closed'
               or (v_board.raid_reveal_at is not null and now() >= v_board.raid_reveal_at)),
    'early_open_at', v_board.raid_early_open_at,
    'sold_out', not exists (select 1 from public.tickets
                             where board_id = p_board_id and status = 'available')
  );
end;
$$;

grant execute on function public.raid_ready_state(uuid) to anon, authenticated, service_role;

-- ------------------------------------------------------------
-- [5] 내가 준비완료 누르기 → 전원이면 즉시 오픈
--     · 완판된 토벌전에서, 그 판 티켓을 가진 로그인 회원만 누를 수 있다
--     · 이미 오픈됐으면 도장만 남기고 아무 것도 바꾸지 않는다
-- ------------------------------------------------------------
create or replace function public.raid_ready_mark(p_board_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid   uuid := auth.uid();
  v_board public.boards%rowtype;
  v_total integer := 0;
  v_ready integer := 0;
  v_owns  boolean := false;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;

  select * into v_board from public.boards where id = p_board_id for update;
  if not found then
    raise exception '판을 찾을 수 없습니다.';
  end if;
  if v_board.board_mode <> 'raid' then
    raise exception '토벌전 판에서만 준비완료를 누를 수 있습니다.';
  end if;
  if v_board.status = 'closed' then
    raise exception '이미 종료된 판입니다.';
  end if;
  if v_board.raid_reveal_at is null then
    raise exception '아직 완판되지 않았습니다. 완판되면 준비완료를 누를 수 있어요.';
  end if;

  select exists (
    select 1 from public.tickets t
     where t.board_id = p_board_id and t.status = 'sold' and t.buyer_id = v_uid
  ) into v_owns;
  if not v_owns then
    raise exception '이 판의 구매자만 준비완료를 누를 수 있습니다.';
  end if;

  insert into public.raid_ready (board_id, user_id)
  values (p_board_id, v_uid)
  on conflict (board_id, user_id) do nothing;

  select s.total, s.ready into v_total, v_ready from public.kj_raid_stats(p_board_id) s;

  /* 전원 준비완료 — 아직 오픈 전이면 지금 오픈한다(카운트다운이 0이 되도록 1초 뒤로) */
  if coalesce(v_total, 0) > 0 and coalesce(v_ready, 0) >= v_total
     and v_board.raid_reveal_at > now() then
    update public.boards
       set raid_reveal_at     = now() + interval '1 second',
           raid_early_open_at = now()
     where id = p_board_id;
  end if;

  return public.raid_ready_state(p_board_id);
end;
$$;

grant execute on function public.raid_ready_mark(uuid) to authenticated;

-- ------------------------------------------------------------
-- [6] 스마트스토어 주문 → 그 번호 점유 (가비아 워커가 서비스 키로 호출)
--     · 마지막 1장이면 기존 트리거(kj_raid_sold_out)가 5분 오픈 타이머를 박는다
--     · 등급은 ticket_grade(seed, ...) 로 봉인 배치 그대로 정해지지만 응답에는 담지 않는다
-- ------------------------------------------------------------
create or replace function public.kj_raid_sell_slot(
  p_board_id uuid,
  p_n        integer,
  p_name     text default null,
  p_phone    text default null,
  p_order_no text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_board   public.boards%rowtype;
  v_ticket  public.tickets%rowtype;
  v_uid     uuid;
  v_grade   text;
  v_phone   text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_left    integer := 0;
begin
  select * into v_board from public.boards where id = p_board_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'board_not_found');
  end if;
  if v_board.board_mode <> 'raid' then
    return jsonb_build_object('ok', false, 'reason', 'not_raid');
  end if;
  if v_board.status = 'closed' then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;

  select * into v_ticket from public.tickets
   where board_id = p_board_id and n = p_n for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_ticket');
  end if;
  if v_ticket.status = 'sold' then
    return jsonb_build_object('ok', false, 'reason', 'taken',
                              'buyer_name', v_ticket.buyer_name, 'n', p_n);
  end if;

  /* 주문자 휴대폰으로 가입 회원을 찾아 바로 연결한다(없으면 코드 등록 때 연결) */
  if v_phone is not null then
    select p.id into v_uid
      from public.profiles p
     where regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') = v_phone
     limit 1;
  end if;

  v_grade := public.ticket_grade(v_board.seed, v_board.ticket_count, v_board.tiers, p_n);

  update public.tickets
     set status      = 'sold',
         buyer_id    = v_uid,
         buyer_name  = public.mask_name(coalesce(nullif(btrim(p_name), ''), '손님')),
         buyer_phone = v_phone,
         grade       = v_grade,
         drawn_at    = now()
   where id = v_ticket.id;

  select count(*) into v_left from public.tickets
   where board_id = p_board_id and status = 'available';

  return jsonb_build_object(
    'ok', true,
    'n', p_n,
    'matched', (v_uid is not null),
    'remaining', v_left,
    'sold_out', (v_left = 0),
    'open_at', (select raid_reveal_at from public.boards where id = p_board_id),
    'order_no', coalesce(p_order_no, '')
  );
end;
$$;

revoke all on function public.kj_raid_sell_slot(uuid, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.kj_raid_sell_slot(uuid, integer, text, text, text) to service_role;

-- ------------------------------------------------------------
-- [7] 손님 — 교환코드로 내 번호 가져오기 (판 화면의 코드 입력)
--     · 스토어 결제 때 잡아 둔 번호를 내 계정에 붙이고, 보관함(draws)에 기록한다
--     · P상이면 여기서 포인트가 적립된다(일반 뽑기와 같은 규칙). 코드는 1회용.
--     · 같은 사람이 다시 넣으면 중복 지급 없이 already=true
-- ------------------------------------------------------------
create or replace function public.kj_raid_claim_slot(
  p_board_id uuid,
  p_code     text
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid     uuid := auth.uid();
  v_key     text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_row     public.exchange_codes%rowtype;
  v_board   public.boards%rowtype;
  v_ticket  public.tickets%rowtype;
  v_profile public.profiles%rowtype;
  v_grade   text;
  v_tier    jsonb;
  v_points  integer := 0;
  v_status  text := '보관중';
  v_is_point boolean := false;
  v_exists  boolean := false;
  v_draw_id uuid := gen_random_uuid();
  v_left    integer := 0;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if v_key = '' then
    raise exception '교환 코드를 입력해 주세요.';
  end if;

  select * into v_row from public.exchange_codes
   where upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')) = v_key
   limit 1
   for update;
  if not found then
    raise exception '등록되지 않은 코드입니다. 코드를 다시 확인해 주세요.';
  end if;
  if v_row.board_id is not null and v_row.board_id <> p_board_id then
    raise exception '이 코드는 다른 판 전용입니다.';
  end if;
  if v_row.slot_n is null then
    raise exception '토벌전 번호 코드가 아닙니다. 판 화면에서 다시 확인해 주세요.';
  end if;

  select * into v_board from public.boards where id = p_board_id for update;
  if not found then
    raise exception '판을 찾을 수 없습니다.';
  end if;
  if v_board.board_mode <> 'raid' then
    raise exception '토벌전 판에서만 쓸 수 있는 코드입니다.';
  end if;

  select * into v_ticket from public.tickets
   where board_id = p_board_id and n = v_row.slot_n for update;
  if not found then
    raise exception '이 코드의 번호를 찾을 수 없습니다.';
  end if;

  /* 이미 내가 가져간 코드 — 중복 지급 없이 현재 상태만 돌려준다 */
  if v_row.used_at is not null then
    if v_row.used_by = v_uid then
      return jsonb_build_object('ok', true, 'already', true, 'n', v_row.slot_n,
                                'board_id', p_board_id, 'qty', 1);
    end if;
    raise exception '이미 사용된 코드입니다.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;

  if v_ticket.buyer_id is not null and v_ticket.buyer_id <> v_uid then
    raise exception '이미 다른 회원이 가져간 번호입니다. 카카오톡 채널로 문의해 주세요.';
  end if;

  /* 취소 원복 등으로 비어 있던 번호면 지금 판매 처리한다 */
  if v_ticket.status <> 'sold' then
    v_grade := public.ticket_grade(v_board.seed, v_board.ticket_count, v_board.tiers, v_row.slot_n);
    update public.tickets
       set status      = 'sold',
           buyer_id    = v_uid,
           buyer_name  = public.mask_name(coalesce(v_profile.nickname, '손님')),
           buyer_phone = nullif(regexp_replace(coalesce(v_profile.phone, ''), '\D', '', 'g'), ''),
           grade       = v_grade,
           drawn_at    = now()
     where id = v_ticket.id;
  else
    update public.tickets
       set buyer_id    = v_uid,
           buyer_name  = public.mask_name(coalesce(v_profile.nickname, '손님')),
           buyer_phone = coalesce(nullif(regexp_replace(coalesce(v_profile.phone, ''), '\D', '', 'g'), ''),
                                  buyer_phone)
     where id = v_ticket.id;
  end if;

  update public.exchange_codes
     set used_at = now(), used_by = v_uid, used_n = 1
   where code = v_row.code;

  /* 보관함 기록 — 이미 이 번호 기록이 있으면 다시 만들지 않는다 */
  select exists (select 1 from public.draws d
                  where d.board_id = p_board_id and d.n = v_row.slot_n and d.user_id = v_uid)
    into v_exists;

  if not v_exists then
    select t.tier into v_tier
      from jsonb_array_elements(v_board.tiers) with ordinality as t(tier, ord)
     where t.tier->>'grade' = coalesce(v_grade, v_ticket.grade)
     limit 1;

    v_is_point := coalesce((v_tier->>'pointOnly')::boolean, false)
                  or coalesce((v_tier->>'points_awarded')::int, 0) > 0;
    if v_is_point then
      v_points := coalesce((v_tier->>'points_awarded')::int, 0);
      if v_points <= 0 then
        v_points := coalesce((v_tier->>'points')::int, 0);
      end if;
      v_status := '포인트지급';
      update public.profiles set points = points + v_points where id = v_uid;
    else
      v_points := 0;
      v_status := '보관중';
    end if;

    select count(*) into v_left from public.tickets
     where board_id = p_board_id and status = 'available';

    insert into public.draws (id, user_id, board_id, n, grade, tier_label, points, item_status, source, is_last, is_last_one)
    values (v_draw_id, v_uid, p_board_id, v_row.slot_n, coalesce(v_grade, v_ticket.grade), v_tier->>'label',
            v_points, v_status, 'code', (v_left = 0), false);
  end if;

  return jsonb_build_object(
    'ok', true,
    'already', v_exists,
    'n', v_row.slot_n,
    'board_id', p_board_id,
    'qty', 1,
    'points', v_points,
    'sealed', public.kj_raid_locked(p_board_id)
  );
end;
$$;

grant execute on function public.kj_raid_claim_slot(uuid, text) to authenticated;

-- ------------------------------------------------------------
-- [8] 취소/환불 처리 (가비아 워커가 서비스 키로 호출)
--     · 오픈 전(카운트다운 중 포함): 번호 원복 + 코드 무효 + 타이머·준비완료 초기화
--     · 오픈 후: 번호·코드 사용 차단(환불 불가 원칙)
-- ------------------------------------------------------------
create or replace function public.kj_raid_cancel_slot(
  p_board_id uuid,
  p_n        integer,
  p_code     text default null,
  p_reason   text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_board   public.boards%rowtype;
  v_ticket  public.tickets%rowtype;
  v_key     text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_after   boolean := false;
  v_used    integer := 0;
  v_left    integer := 0;
  v_note    text;
begin
  select * into v_board from public.boards where id = p_board_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'board_not_found');
  end if;
  if v_board.board_mode <> 'raid' then
    return jsonb_build_object('ok', false, 'reason', 'not_raid');
  end if;

  v_after := (v_board.status = 'closed')
             or (v_board.raid_reveal_at is not null and now() >= v_board.raid_reveal_at);

  v_note := concat_ws(' ', nullif(btrim(p_reason), ''), '[취소]');

  /* 코드 무효화 — 어느 경우든 그 코드로는 다시 번호를 가져갈 수 없다 */
  if v_key <> '' then
    update public.exchange_codes
       set used_at = coalesce(used_at, now()),
           note    = left(concat_ws(' ', note, v_note), 400)
     where upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')) = v_key;
  end if;

  select * into v_ticket from public.tickets
   where board_id = p_board_id and n = p_n for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_ticket', 'after_open', v_after);
  end if;

  /* 오픈 후 — 번호와 코드만 차단하고 판은 건드리지 않는다 */
  if v_after then
    return jsonb_build_object('ok', true, 'blocked', true, 'after_open', true,
                              'n', p_n, 'note', v_note);
  end if;

  /* 오픈 전 — 손님이 받은 P상 포인트가 있으면 회수하고 보관함 기록을 지운다 */
  select coalesce(sum(d.points), 0) into v_used
    from public.draws d
   where d.board_id = p_board_id and d.n = p_n;
  if v_used > 0 then
    update public.profiles p
       set points = greatest(0, coalesce(points, 0) - v_used)
     where p.id = (select user_id from public.draws
                    where board_id = p_board_id and n = p_n limit 1);
  end if;
  delete from public.draws where board_id = p_board_id and n = p_n;

  update public.tickets
     set status = 'available', buyer_id = null, buyer_name = null,
         buyer_phone = null, grade = null, drawn_at = null, is_last = false
   where id = v_ticket.id;

  /* 5분 타이머·준비완료 초기화 → 다시 미완판 대기 */
  update public.boards
     set raid_reveal_at     = null,
         raid_notified_at   = null,
         raid_early_open_at = null
   where id = p_board_id;
  delete from public.raid_ready where board_id = p_board_id;

  select count(*) into v_left from public.tickets
   where board_id = p_board_id and status = 'available';

  return jsonb_build_object('ok', true, 'reopened', true, 'after_open', false,
                            'n', p_n, 'remaining', v_left, 'points_reclaimed', v_used);
end;
$$;

revoke all on function public.kj_raid_cancel_slot(uuid, integer, text, text) from public, anon, authenticated;
grant execute on function public.kj_raid_cancel_slot(uuid, integer, text, text) to service_role;

-- ------------------------------------------------------------
-- [9] 관리자 판 모드 기본 대기 = 5분 (180 → 300)
-- ------------------------------------------------------------
create or replace function public.admin_set_board_mode(
  p_board_id uuid,
  p_mode text,
  p_reveal_seconds integer default 300
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_sold integer := 0;
  v_mode text := lower(coalesce(nullif(btrim(p_mode), ''), 'normal'));
  v_secs integer := greatest(10, least(3600, coalesce(p_reveal_seconds, 300)));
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
         raid_reveal_seconds = v_secs,
         raid_reveal_at      = null,
         raid_notified_at    = null,
         raid_early_open_at  = null
   where id = p_board_id;
  if not found then
    raise exception '판을 찾을 수 없습니다.';
  end if;

  return jsonb_build_object('id', p_board_id, 'board_mode', v_mode, 'raid_reveal_seconds', v_secs);
end;
$$;

grant execute on function public.admin_set_board_mode(uuid, text, integer) to authenticated;

-- ------------------------------------------------------------
-- [10] 확인 (쓰기 없음)
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'tickets' and column_name = 'buyer_phone')   as tickets_phone,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'exchange_codes' and column_name = 'slot_n') as codes_slot,
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'boards' and column_name = 'raid_early_open_at') as boards_early,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('raid_ready_state','raid_ready_mark','kj_raid_sell_slot',
                        'kj_raid_claim_slot','kj_raid_cancel_slot','kj_raid_stats'))        as raid_funcs,
  (select count(*) from public.boards where board_mode = 'raid' and raid_reveal_seconds = 300) as five_min_boards;

commit;

notify pgrst, 'reload schema';

-- ============================================================
-- 롤백 (필요할 때만)
-- ------------------------------------------------------------
-- drop function if exists public.kj_raid_cancel_slot(uuid, integer, text, text);
-- drop function if exists public.kj_raid_claim_slot(uuid, integer, text);
-- drop function if exists public.kj_raid_sell_slot(uuid, integer, text, text, text);
-- drop function if exists public.raid_ready_mark(uuid);
-- drop function if exists public.raid_ready_state(uuid);
-- drop function if exists public.kj_raid_stats(uuid);
-- drop table if exists public.raid_ready;
-- alter table public.boards         drop column if exists raid_early_open_at;
-- alter table public.exchange_codes drop column if exists slot_n;
-- alter table public.tickets        drop column if exists buyer_phone;
-- (백업: public.bk_boards_20261210 · bk_tickets_20261210 · bk_codes_20261210)
-- ============================================================
