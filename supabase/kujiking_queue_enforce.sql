-- =========================================================
-- 쿠지킹(KujiKing) v4.4.62 — 마지막 10장 순번제 DB 강제 잠금
-- 2026-11-30 · 박 기남 님 지시
--   "아니 못뽑게해달라고 10개 남았을때 뽑던사람말고는"
--   "통털이도 못하지 그 사람 말고는"
-- ---------------------------------------------------------
-- 실행 방법
--   1) Supabase Dashboard → SQL Editor → New query
--   2) 이 파일 **전체**를 붙여넣고 [Run] 한 번
--   3) 맨 아래 확인 표에서 draw_ticket · draw_ticket_core 함수와 board_queue_after_draw 트리거가 보이면 끝
--
--   · 여러 번 실행해도 안전합니다(멱등). 표·함수를 새로 만들지 않고 덮어씁니다.
--   · 전체가 한 트랜잭션입니다 — 중간에 실패하면 전부 원래대로 돌아갑니다.
--
-- 이 파일이 하는 일 (지금까지는 화면(app.js)만 순번을 지켰고 서버는 안 막았습니다)
--   [1] board_queue            — 판별 대기열(1인 60초). 없으면 만든다.
--   [2] board_queue_tick()     — 60초 만료 정리 · 다음 사람 지목 (0장이면 대기열 비움)
--   [3] queue_board_status()   — 사이트가 5초마다 보는 내 순번·차례
--   [4] queue_join_board()     — 순번 줄 서기. 이미 내 차례면 60초를 새로 준다(활동 중 표시)
--   [5] queue_leave_board()    — 순번 반납(다음 사람에게 넘김)
--   [6] board_queue_after_draw — ★ 뽑기 직후 'delete' 하지 않고 차례를 '연장'
--       · 뽑은 사람이 차례를 잡고 있으면 turn_started_at = now() (60초 새로)
--         → 60초 안에 여러 장 연속 뽑기·통털이가 끊기지 않는다
--         → 판이 0장이 되면 대기열을 비운다
--       · 다음 사람으로 넘어가는 경우는 딱 두 가지
--         ① 본인이 [순번 취소]를 눌러 queue_leave_board 를 부를 때
--         ② 60초 동안 아무것도 하지 않아 board_queue_tick 이 만료시킬 때
--   [7] draw_ticket_core()     — ★ 서버가 직접 막는다
--       · 잔여 티켓(이번 장 포함) 10장 이하이면 board_queue 의 차례(turn_started_at)
--         사용자만 뽑을 수 있고, 아니면 예외로 거절한다.
--         낱장 뽑기·5연뽑·통털이는 모두 이 함수(draw_ticket)를 거치므로 한 번에 막힌다.
--       · 기존 v4.4.6 본문(포인트 뽑기·뽑기권·교환 코드·P상·라스트원상)은 그대로 두고
--         순번 검사 한 블록만 더했다. (기능 하나도 빠지지 않음)
--       · v4.4.47 의 포인트 내역 래퍼(draw_ticket → draw_ticket_core)는 그대로 유지한다.
-- =========================================================

begin;

-- ---------------------------------------------------------
-- [1] 대기열 테이블 (이미 있으면 그대로)
-- ---------------------------------------------------------
create table if not exists public.board_queue (
  id              bigserial primary key,
  board_id        uuid not null references public.boards(id) on delete cascade,
  user_id         uuid not null references public.profiles(id) on delete cascade,
  joined_at       timestamptz not null default now(),
  turn_started_at timestamptz,
  unique (board_id, user_id)
);

create index if not exists board_queue_board_idx
  on public.board_queue (board_id, joined_at);

-- (board_id, user_id) 유니크 — 줄서기는 이 키로 한 사람에 한 줄만 남긴다.
-- 이미 있으면(예전 kujiking_queue.sql 로 만든 constraint) 건드리지 않는다.
do $do$
declare
  v_has boolean;
begin
  select exists (
    select 1
      from pg_index i
      join pg_class c on c.oid = i.indrelid
      join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relname = 'board_queue'
       and i.indisunique and i.indnkeyatts = 2
       and (
         select array_agg(a.attname::text order by a.attname)
           from unnest(i.indkey) as k(attnum)
           join pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
       ) = array['board_id', 'user_id']
  ) into v_has;

  if not v_has then
    alter table public.board_queue
      add constraint board_queue_board_user_key unique (board_id, user_id);
  end if;
end $do$;

-- 직접 읽기/쓰기는 막고 아래 SECURITY DEFINER 함수로만 다룬다.
alter table public.board_queue enable row level security;

-- ---------------------------------------------------------
-- [2] 차례 정리 — 만료된 차례를 넘기고, 비어 있으면 다음 사람을 지목
-- ---------------------------------------------------------
create or replace function public.board_queue_tick(p_board_id uuid)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_left integer;
begin
  select count(*) into v_left
    from public.tickets
   where board_id = p_board_id and status = 'available';

  -- 판이 끝났거나 잔여 10장을 넘으면 순번제가 아니다 → 대기열 비우기
  if v_left <= 0 or v_left > 10 then
    delete from public.board_queue where board_id = p_board_id;
    return;
  end if;

  -- 60초가 지난 차례는 반납하고 맨 뒤로 보낸다
  update public.board_queue
     set turn_started_at = null,
         joined_at = now()
   where board_id = p_board_id
     and turn_started_at is not null
     and now() > turn_started_at + interval '60 seconds';

  -- 차례가 비어 있으면 가장 먼저 온 사람에게 넘긴다
  if not exists (
    select 1 from public.board_queue
     where board_id = p_board_id and turn_started_at is not null
  ) then
    update public.board_queue
       set turn_started_at = now()
     where id = (
       select id from public.board_queue
        where board_id = p_board_id and turn_started_at is null
        order by joined_at, id
        limit 1
     );
  end if;
end;
$$;

-- ---------------------------------------------------------
-- [3] 순번 상태 — 사이트가 5초마다 부른다
-- ---------------------------------------------------------
create or replace function public.queue_board_status(p_board_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid          uuid := auth.uid();
  v_left         integer;
  v_waiters      integer := 0;
  v_mine         public.board_queue%rowtype;
  v_in_queue     boolean := false;
  v_turn_uid     uuid;
  v_turn_started timestamptz;
  v_position     integer;
  v_ahead        integer := 0;
  v_next         text;
begin
  select count(*) into v_left
    from public.tickets
   where board_id = p_board_id and status = 'available';

  if v_left > 10 then
    return jsonb_build_object(
      'board_id', p_board_id, 'mode', 'open', 'left', v_left,
      'in_queue', false, 'is_turn', false, 'my_position', null, 'ahead', 0,
      'waiters', 0, 'turn_seconds', 60, 'turn_ends_at', null, 'next_nickname', null
    );
  end if;

  perform public.board_queue_tick(p_board_id);

  select count(*) into v_waiters
    from public.board_queue where board_id = p_board_id;

  select turn_started_at, user_id into v_turn_started, v_turn_uid
    from public.board_queue
   where board_id = p_board_id and turn_started_at is not null
   limit 1;

  if v_uid is not null then
    select * into v_mine
      from public.board_queue
     where board_id = p_board_id and user_id = v_uid;
    v_in_queue := found;

    if v_in_queue then
      select count(*) into v_ahead
        from public.board_queue
       where board_id = p_board_id
         and (joined_at, id) < (v_mine.joined_at, v_mine.id);
      v_position := v_ahead + 1;
    end if;
  end if;

  select public.mask_name(p.nickname) into v_next
    from public.board_queue q
    join public.profiles p on p.id = q.user_id
   where q.board_id = p_board_id
   order by (q.turn_started_at is null), q.joined_at, q.id
   limit 1;

  return jsonb_build_object(
    'board_id', p_board_id,
    'mode', 'queue',
    'left', v_left,
    'in_queue', v_in_queue,
    'is_turn', (v_in_queue and v_turn_uid is not null and v_turn_uid = v_uid),
    'my_position', v_position,
    'ahead', v_ahead,
    'waiters', v_waiters,
    'turn_seconds', 60,
    'turn_ends_at', case when v_turn_started is not null then v_turn_started + interval '60 seconds' end,
    'next_nickname', v_next
  );
end;
$$;

-- ---------------------------------------------------------
-- [4] 순번 줄 서기
--     v4.4.62 — 이미 내 차례를 잡고 있으면 60초를 새로 준다.
--     (뽑기 창에서 교환 코드·결제를 확인하는 동안 60초가 지나
--      차례가 날아가는 일을 막는다. 다른 사람에게는 아무 영향 없음)
--     · 한 번 줄을 선 뒤로는 5분까지만 이렇게 연장된다 — 한 사람이 계속 눌러
--       차례를 무한정 붙잡고 다른 손님을 막는 일은 생기지 않는다.
-- ---------------------------------------------------------
create or replace function public.queue_join_board(p_board_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid  uuid := auth.uid();
  v_left integer;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;

  select count(*) into v_left
    from public.tickets
   where board_id = p_board_id and status = 'available';

  if v_left = 0 then
    raise exception '이 판은 전량 소진되었어요.';
  end if;
  if v_left > 10 then
    raise exception '순번제는 마지막 10장부터예요. 지금은 바로 뽑을 수 있어요.';
  end if;

  insert into public.board_queue (board_id, user_id, joined_at, turn_started_at)
  values (p_board_id, v_uid, now(), null)
  on conflict (board_id, user_id) do update
     set turn_started_at = case
           when public.board_queue.turn_started_at is not null
                and public.board_queue.joined_at > now() - interval '5 minutes'
             then now()
           else public.board_queue.turn_started_at
         end;

  perform public.board_queue_tick(p_board_id);

  return public.queue_board_status(p_board_id);
end;
$$;

-- ---------------------------------------------------------
-- [5] 순번 반납 — 본인이 [순번 취소]를 누르거나 뽑기를 마치면 부른다
-- ---------------------------------------------------------
create or replace function public.queue_leave_board(p_board_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;

  delete from public.board_queue
   where board_id = p_board_id and user_id = v_uid;

  perform public.board_queue_tick(p_board_id);

  return public.queue_board_status(p_board_id);
end;
$$;

-- ---------------------------------------------------------
-- [6] 뽑기 기록 → 차례 '연장' (삭제하지 않는다)
--     v4.4.62 — 뽑은 사람이 60초 안에 계속 뽑거나 통털이를 이어갈 수 있게 한다.
--     · 판이 0장이 되면 대기열을 비운다(더 뽑을 사람이 없다)
--     · 잔여 11장 이상이면 순번제 구간이 아니므로 대기열을 비운다
--     · 아무도 차례를 잡고 있지 않으면 뽑은 사람이 차례를 이어받는다
--       (11장에서 5연뽑·통털이로 10장 구간에 들어온 경우 그 뽑기가 끊기지 않게)
-- ---------------------------------------------------------
create or replace function public.board_queue_after_draw()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_left     integer;
  v_turn_uid uuid;
begin
  select count(*) into v_left
    from public.tickets
   where board_id = new.board_id and status = 'available';

  if v_left <= 0 or v_left > 10 then
    delete from public.board_queue where board_id = new.board_id;
    return new;
  end if;

  -- 만료 정리 + (차례가 비어 있으면) 다음 대기자 지목
  perform public.board_queue_tick(new.board_id);

  select user_id into v_turn_uid
    from public.board_queue
   where board_id = new.board_id and turn_started_at is not null
   limit 1;

  if v_turn_uid = new.user_id then
    -- 내 차례 그대로 — 60초를 새로 준다
    update public.board_queue
       set turn_started_at = now()
     where board_id = new.board_id and user_id = new.user_id;
  elsif v_turn_uid is null then
    -- 차례가 비어 있다 — 방금 뽑은 내가 이어받는다
    insert into public.board_queue (board_id, user_id, joined_at, turn_started_at)
    values (new.board_id, new.user_id, now(), now())
    on conflict (board_id, user_id) do update set turn_started_at = now();
  end if;

  return new;
end;
$$;

drop trigger if exists board_queue_after_draw on public.draws;
create trigger board_queue_after_draw
  after insert on public.draws
  for each row execute function public.board_queue_after_draw();

-- ---------------------------------------------------------
-- [7] draw_ticket — 공개 이름은 그대로 두고, 본문(draw_ticket_core)만 새로 쓴다
--     (v4.4.47 이 draw_ticket → draw_ticket_core 래퍼로 감싸 두었으므로
--      core 를 덮어쓰면 포인트 내역 기록도 그대로 살아 있다)
-- ---------------------------------------------------------
do $do$
begin
  -- ① v4.4.47 이전 서버(core 없음): draw_ticket 을 core 로 이름만 바꿔 보존한다
  if to_regprocedure('public.draw_ticket_core(uuid, integer, uuid, text, boolean)') is null
     and to_regprocedure('public.draw_ticket(uuid, integer, uuid, text, boolean)') is not null then
    execute 'alter function public.draw_ticket(uuid, integer, uuid, text, boolean) rename to draw_ticket_core';
  end if;
end $do$;

create or replace function public.draw_ticket_core(
  p_board_id uuid,
  p_ticket_no integer,
  p_coupon_id uuid default null,
  p_code text default null,
  p_use_points boolean default false
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_uid     uuid := auth.uid();
  v_board   public.boards%rowtype;
  v_ticket  public.tickets%rowtype;
  v_profile public.profiles%rowtype;
  v_grade   text;
  v_tier    jsonb;
  v_points  integer := 0;
  v_is_point boolean := false;
  v_used    integer := 0;
  v_status  text;
  v_source  text;
  v_left    integer := 0;
  v_is_last boolean := false;
  v_lo_won  boolean := false;
  v_lo_name text;
  v_lo_id   uuid;
  v_draw_id uuid := gen_random_uuid();
  v_code    text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_demo    text;
  v_coupon  public.coupons%rowtype;
  v_code_row public.exchange_codes%rowtype;   /* v4.2.5 — N장 코드(qty) 확인용 */
  /* v4.4.62 — 마지막 10장 순번제 강제 잠금용 */
  v_left_before integer := 0;
  v_turn_uid    uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;

  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception '회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.';
  end if;

  select * into v_board from public.boards where id = p_board_id;
  if not found then
    raise exception '판을 찾을 수 없습니다.';
  end if;
  if v_board.status <> 'open' then
    raise exception '종료된 판입니다.';
  end if;

  -- 1) 번호 잠금 (재고 확인)
  select * into v_ticket
  from public.tickets
  where board_id = p_board_id and n = p_ticket_no
  for update;

  if not found then
    raise exception '존재하지 않는 번호입니다.';
  end if;
  if v_ticket.status <> 'available' then
    raise exception '이미 판매된 번호입니다. 다른 번호를 골라 주세요.';
  end if;

  -- =======================================================
  -- 1-2) v4.4.62 — 마지막 10장 순번제 '서버' 잠금
  --   · 잔여 티켓(이번 장 포함)이 10장 이하이면, 지금 차례인 1명만 뽑을 수 있다.
  --   · 낱장 뽑기·5연뽑·통털이 모두 이 함수를 거치므로 여기서 한 번에 막힌다.
  --   · 쿠폰·포인트·코드를 건드리기 전에 막으므로 결제 수단은 소모되지 않는다.
  -- =======================================================
  select count(*) into v_left_before
    from public.tickets
   where board_id = p_board_id and status = 'available';

  if v_left_before <= 10 then
    perform public.board_queue_tick(p_board_id);   /* 60초 만료 정리 + 다음 사람 지목 */

    select user_id into v_turn_uid
      from public.board_queue
     where board_id = p_board_id and turn_started_at is not null
     limit 1;

    /* 차례 표시가 비어 있으면, 60초 안에 이 판을 뽑던 사람이 차례를 이어받는다
       (11장에서 5연뽑·통털이로 10장 구간에 들어온 경우 그 뽑기가 끊기지 않게) */
    if v_turn_uid is null
       and exists (
         select 1 from public.draws d
          where d.board_id = p_board_id
            and d.user_id = v_uid
            and d.is_last_one = false
            and d.created_at > now() - interval '60 seconds'
       ) then
      insert into public.board_queue (board_id, user_id, joined_at, turn_started_at)
      values (p_board_id, v_uid, now(), now())
      on conflict (board_id, user_id) do update set turn_started_at = now();
      v_turn_uid := v_uid;
    end if;

    if v_turn_uid is null or v_turn_uid <> v_uid then
      raise exception '남은 티켓 10장 이하 순번제 구간입니다. 순번 줄서기 후 내 차례에만 뽑을 수 있어요.';
    end if;
  end if;

  -- 2) 결제 수단 검증 (포인트 → 쿠폰 → 교환 코드 → 데모 코드)
  --    v4.4.6 — 포인트로 뽑기 부활: 이 판의 1장 가격(boards.price)과 똑같은 포인트를 차감한다.
  --    포인트를 쓰는 동안 회원 행을 잠가, 같은 잔액으로 동시에 두 번 뽑히지 않게 한다.
  if coalesce(p_use_points, false) then
    select * into v_profile from public.profiles where id = v_uid for update;
    if not found then
      raise exception '회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.';
    end if;
    if v_board.price is null or v_board.price <= 0 then
      raise exception '이 판은 포인트로 뽑을 수 없습니다.';
    end if;
    if coalesce(v_profile.points, 0) < v_board.price then
      raise exception '굿즈 포인트가 부족합니다. (필요 %P · 보유 %P)', v_board.price, coalesce(v_profile.points, 0);
    end if;
    v_used := v_board.price;
    update public.profiles set points = points - v_used where id = v_uid;
    v_profile.points := coalesce(v_profile.points, 0) - v_used;
    v_source := 'points';
  elsif p_coupon_id is not null then
    select * into v_coupon from public.coupons
     where id = p_coupon_id and user_id = v_uid and used_at is null
     for update;
    if not found then
      raise exception '이미 사용했거나 사용할 수 없는 쿠폰입니다.';
    end if;
    if v_coupon.board_id is not null and v_coupon.board_id <> p_board_id then
      raise exception '이 쿠폰은 다른 판에서만 사용할 수 있습니다.';
    end if;
    v_source := 'coupon';
  elsif v_code <> '' then
    select value into v_demo from public.app_settings where key = 'demo_code';
    if v_demo is not null and v_code = upper(regexp_replace(v_demo, '[^A-Za-z0-9]', '', 'g')) then
      v_source := 'demo';
    else
      /* v4.2.5 — N장 코드(qty > 1)는 1장 뽑기에서 소모하지 않는다.
         (코드 한 번으로 뽑기권 N장을 지급하는 redeem_exchange_code 전용) */
      select * into v_code_row
      from public.exchange_codes
      where upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')) = v_code
        and used_at is null
        and (board_id is null or board_id = p_board_id)
      for update;
      if not found then
        raise exception '사용할 수 없는 코드입니다. 코드를 다시 확인해 주세요.';
      end if;
      if coalesce(v_code_row.qty, 1) > 1 then
        raise exception '이 코드는 뽑기권 %장 코드입니다. 뽑기 화면에서 코드를 넣으면 %장이 한 번에 지급됩니다.', v_code_row.qty, v_code_row.qty;
      end if;
      update public.exchange_codes
         set used_at = now(), used_by = v_uid, used_n = p_ticket_no
       where code = v_code_row.code;
      v_source := 'code';
    end if;
  else
    raise exception '뽑기권(쿠폰) 또는 교환 코드가 필요합니다.';
  end if;

  -- 3) 결과 배정
  v_grade := public.ticket_grade(v_board.seed, v_board.ticket_count, v_board.tiers, p_ticket_no);
  select t.tier into v_tier
  from jsonb_array_elements(v_board.tiers) with ordinality as t(tier, ord)
  where t.tier->>'grade' = v_grade
  limit 1;

  update public.tickets
     set status = 'sold', buyer_id = v_uid,
         buyer_name = public.mask_name(v_profile.nickname),
         grade = v_grade, drawn_at = now()
   where id = v_ticket.id;

  select count(*) into v_left
  from public.tickets
  where board_id = p_board_id and status = 'available';
  v_is_last := (v_left = 0);

  -- 4) P상(포인트 꽝) 판정 — 실물 배송이 없으므로 보관함(draws 보관중)을 만들지 않는다
  v_is_point := coalesce((v_tier->>'pointOnly')::boolean, false)
                or coalesce((v_tier->>'points_awarded')::int, 0) > 0;

  if v_is_point then
    v_points := coalesce((v_tier->>'points_awarded')::int, 0);
    if v_points <= 0 then
      v_points := coalesce((v_tier->>'points')::int, 0);
    end if;
    v_status := '포인트지급';
    update public.profiles set points = points + v_points where id = v_uid;
    v_profile.points := coalesce(v_profile.points, 0) + v_points;
  else
    v_status := '보관중';
  end if;

  insert into public.draws (id, user_id, board_id, n, grade, tier_label, points, item_status, source, is_last, is_last_one)
  values (v_draw_id, v_uid, p_board_id, p_ticket_no, v_grade, v_tier->>'label', v_points, v_status, v_source, v_is_last, false);

  if v_source = 'coupon' then
    update public.coupons set used_at = now(), used_draw_id = v_draw_id where id = p_coupon_id;
  end if;

  -- 5) 라스트원상 — 이 판의 마지막 1장을 뽑은 사람에게 라스트원 상품을 '추가로' 지급
  --    · 같은 트랜잭션 안에서 실행되므로, 동시에 두 사람이 마지막 1장을 가져갈 수 없다
  --    · 이미 우승자가 기록된 판이면(중복 실행·재초기화 전 데이터) 아무 것도 하지 않는다
  if v_is_last
     and v_board.last_one_winner_id is null
     and coalesce(btrim(v_board.last_one_label), '') <> '' then

    update public.boards
       set last_one_winner_id   = v_uid,
           last_one_winner_name = public.mask_name(v_profile.nickname),
           last_one_won_at      = now()
     where id = p_board_id
       and last_one_winner_id is null
     returning id into v_lo_id;

    if v_lo_id is not null then
      v_lo_won := true;
      v_lo_name := public.mask_name(v_profile.nickname);

      update public.tickets set is_last = true where id = v_ticket.id;

      insert into public.draws (user_id, board_id, n, grade, tier_label, points, item_status, source, is_last, is_last_one)
      values (v_uid, p_board_id, 0, 'LAST', v_board.last_one_label, 0, '보관중', v_source, true, true)
      on conflict (board_id, n) do nothing;
    end if;
  end if;

  return jsonb_build_object(
    'id', v_draw_id,
    'board_id', p_board_id,
    'n', p_ticket_no,
    'grade', v_grade,
    'tier_label', v_tier->>'label',
    'points', v_points,
    'points_awarded', v_points,
    'points_used', v_used,
    'points_balance', v_profile.points,
    'item_status', v_status,
    'is_point', v_is_point,
    'is_last', v_is_last,
    'last_one_won', v_lo_won,
    'last_one_label', case when v_lo_won then v_board.last_one_label end,
    'last_one_image', case when v_lo_won then v_board.last_one_image end,
    'last_one_desc',  case when v_lo_won then v_board.last_one_desc  end,
    'last_one_winner_name', v_lo_name,
    'remaining', v_left,
    'source', v_source,
    'buyer_name', public.mask_name(v_profile.nickname)
  );
end;
$$;

-- 7-1) 공개 이름 draw_ticket 이 없으면 만든다
--      (v4.4.47 이 적용된 서버에는 포인트 내역을 남기는 래퍼가 이미 있으므로 그대로 둔다)
do $do$
begin
  if to_regprocedure('public.draw_ticket(uuid, integer, uuid, text, boolean)') is not null then
    return;
  end if;

  if to_regprocedure('public.kj_point_ctx(text, text, text)') is not null then
    execute $fn$
      create function public.draw_ticket(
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
      begin
        select title into v_title from public.boards where id = p_board_id;
        perform public.kj_point_ctx(
          'draw',
          coalesce(v_title, '쿠지') || ' ' || coalesce(p_ticket_no::text, '') || '번 · P상 포인트 적립',
          null
        );
        v_res := public.draw_ticket_core(p_board_id, p_ticket_no, p_coupon_id, p_code, p_use_points);
        return v_res;
      end;
      $body$;
    $fn$;
  else
    execute $fn$
      create function public.draw_ticket(
        p_board_id uuid,
        p_ticket_no integer,
        p_coupon_id uuid default null,
        p_code text default null,
        p_use_points boolean default false
      ) returns jsonb
      language sql
      security definer
      set search_path = public, extensions
      as $body$
        select public.draw_ticket_core($1, $2, $3, $4, $5);
      $body$;
    $fn$;
  end if;
end $do$;

-- 7-2) 권한 — core 는 직접 호출 금지, 공개 이름만 손님에게
revoke all on function public.draw_ticket_core(uuid, integer, uuid, text, boolean) from public, anon, authenticated;
grant execute on function public.draw_ticket(uuid, integer, uuid, text, boolean) to anon, authenticated;

-- 7-3) 순번 함수 권한 (내부 tick 은 직접 호출 금지)
revoke all on function public.board_queue_tick(uuid) from public, anon, authenticated;
revoke all on function public.queue_board_status(uuid) from public;
grant execute on function public.queue_board_status(uuid) to anon, authenticated;
revoke all on function public.queue_join_board(uuid) from public;
grant execute on function public.queue_join_board(uuid) to authenticated;
revoke all on function public.queue_leave_board(uuid) from public;
grant execute on function public.queue_leave_board(uuid) to authenticated;
revoke all on function public.board_queue_after_draw() from public;

commit;

-- =========================================================
-- 확인 (바꾸는 SQL 아님 — 실행하면 아래 표가 보입니다)
-- =========================================================
select 'board_queue' as 항목, count(*) as 건수 from public.board_queue
union all
select '대기열_차례중', count(*) from public.board_queue where turn_started_at is not null;

select p.proname as 함수,
       pg_get_function_identity_arguments(p.oid) as 인자,
       case when p.proname = 'draw_ticket_core' then '사용(직접 호출 차단)'
            when p.proname = 'draw_ticket' then '손님 호출'
            else '순번' end as 역할
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('draw_ticket', 'draw_ticket_core', 'board_queue_tick',
                     'queue_board_status', 'queue_join_board', 'queue_leave_board')
 order by 1;

select tgname as 트리거, tgrelid::regclass as 테이블
  from pg_trigger
 where not tgisinternal and tgname = 'board_queue_after_draw';
