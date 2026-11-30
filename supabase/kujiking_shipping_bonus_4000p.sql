-- ============================================================
-- 쿠지킹(KujiKing) — 배송비 4,000원 결제분 4,000P 자동 지급
-- v4.4.63 · 2026-11-30 · 박 기남 님 지시
--   "그리고 택배비 결제한 애들 앞으로 포인트 지급까지 해줘"
--   "4000P 택배비 결제로 해서"
-- ------------------------------------------------------------
-- 실행 방법
--   1) Supabase Dashboard → 쿠지킹 프로젝트(ptqonefsjhusyuofgius) → SQL Editor
--   2) [New query] 에 이 파일 **전체**를 붙여넣고 [Run] 한 번
--   3) 맨 아래 확인 표에
--        · exchange_codes.bonus_points 컬럼
--        · 트리거 kj_grant_code_bonus
--        · 함수 redeem_exchange_code / exchange_code_info / draw_ticket
--      이 보이면 끝.
--
--   · 여러 번 실행해도 안전합니다(멱등). 컬럼·트리거·함수를 덮어쓸 뿐입니다.
--   · 전체가 한 트랜잭션입니다 — 중간에 하나라도 실패하면 전부 원래대로 돌아갑니다.
--   · 이 SQL 을 실행하기 전에도 사이트·워커는 그대로 동작합니다(코드에 bonus_points 가 없으면 0).
--
-- 이 파일이 하는 일
--   [1] exchange_codes.bonus_points — 코드 1개에 '함께 적립할 포인트'를 담는 칸 (기본 0)
--       · AWS 워커가 스마트스토어 주문의 배송비(deliveryFeeAmount)가 실제로 결제된 건에만
--         4000 을 넣어 코드를 만듭니다. 방문수령(0원)·무료배송 주문은 0.
--   [2] 트리거 kj_grant_code_bonus — 코드가 '사용됨'(used_at null → 값)으로 바뀌는 그 순간
--       bonus_points 만큼 회원 포인트를 한 번만 더합니다.
--       ★ 1장 코드는 사이트가 draw_ticket(교환 코드로 바로 뽑기)으로 소모하고,
--         N장 코드는 redeem_exchange_code 로 소모합니다. 두 길 모두 exchange_codes.used_at 을
--         잠그고(for update) 한 번만 바꾸므로, 트리거 한 곳에서 지급하면 중복 지급이 없습니다.
--       ★ 사유는 v4.4.47 포인트 내역(kj_point_ctx)에 남깁니다:
--         "배송비 결제분 4000P 자동 지급 (코드 KJ-XXXX-XXXX)"
--   [3] exchange_code_info — 코드 확인(소모 없음) 응답에 bonus_points 를 더합니다.
--       사이트가 "이 코드는 배송비 결제분 4,000P 가 함께 적립돼요"를 미리 보여 줄 수 있습니다.
--   [4] redeem_exchange_code — N장 코드 지급 응답에 bonus_points · points_balance 를 더합니다.
--   [5] draw_ticket — 1장 코드로 뽑았을 때 응답에 bonus_points · points_balance(지급 후 잔액)를
--       더합니다. (v4.4.47 포인트 내역 래퍼 + v4.4.62 순번제 구조를 그대로 유지)
-- ============================================================

begin;

-- ------------------------------------------------------------
-- [1] bonus_points 컬럼
-- ------------------------------------------------------------
alter table public.exchange_codes add column if not exists bonus_points integer not null default 0;

comment on column public.exchange_codes.bonus_points is
  'v4.4.63 배송비 결제분 자동 적립 포인트 — 코드를 쓰는 순간 회원에게 1회 지급 (스마트스토어 배송비 4,000원 결제 주문만 4000, 그 외 0)';

do $do$
begin
  if not exists (
    select 1 from pg_constraint
     where conrelid = 'public.exchange_codes'::regclass
       and conname = 'exchange_codes_bonus_points_check'
  ) then
    alter table public.exchange_codes
      add constraint exchange_codes_bonus_points_check check (bonus_points between 0 and 100000);
  end if;
end $do$;

-- ------------------------------------------------------------
-- [2] 코드 사용 순간 1회 지급 트리거
--     · used_at 이 null → 값 으로 바뀌는 순간에만 돕니다 (재사용·재지급 불가)
--     · 적용 전에 만들어진 코드는 bonus_points = 0 이라 아무 일도 없습니다(소급 지급 없음)
-- ------------------------------------------------------------
create or replace function public.kj_grant_exchange_code_bonus()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_reason text;
begin
  if coalesce(new.bonus_points, 0) <= 0 then
    return new;
  end if;
  if new.used_by is null then
    return new;
  end if;

  v_reason := '배송비 결제분 ' || new.bonus_points || 'P 자동 지급 (코드 ' || new.code || ')';

  /* v4.4.47 포인트 내역(point_logs) 사유 — 있으면 남기고, 없으면 그냥 지급만 한다 */
  if to_regprocedure('public.kj_point_ctx(text,text,text)') is not null then
    perform public.kj_point_ctx('bonus', v_reason, new.code);
  end if;

  update public.profiles
     set points = coalesce(points, 0) + new.bonus_points
   where id = new.used_by;

  return new;
end;
$$;

revoke all on function public.kj_grant_exchange_code_bonus() from public, anon, authenticated;

drop trigger if exists kj_grant_code_bonus on public.exchange_codes;
create trigger kj_grant_code_bonus
  after update of used_at on public.exchange_codes
  for each row
  when (old.used_at is null and new.used_at is not null and coalesce(new.bonus_points, 0) > 0)
  execute function public.kj_grant_exchange_code_bonus();

-- ------------------------------------------------------------
-- [3] exchange_code_info — 코드 확인 (소모 없음) + bonus_points
-- ------------------------------------------------------------
create or replace function public.exchange_code_info(
  p_code text,
  p_board_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_row  public.exchange_codes%rowtype;
begin
  if v_code = '' then
    return jsonb_build_object('ok', false, 'reason', 'empty');
  end if;

  select * into v_row
  from public.exchange_codes
  where upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')) = v_code
  limit 1;

  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  if v_row.used_at is not null then
    return jsonb_build_object(
      'ok', false, 'reason', 'used',
      'used_at', v_row.used_at, 'qty', coalesce(v_row.qty, 1)
    );
  end if;

  if v_row.board_id is not null and p_board_id is not null and v_row.board_id <> p_board_id then
    return jsonb_build_object('ok', false, 'reason', 'board', 'board_id', v_row.board_id);
  end if;

  return jsonb_build_object(
    'ok', true,
    'qty', coalesce(v_row.qty, 1),
    'board_id', v_row.board_id,
    'bonus_points', coalesce(v_row.bonus_points, 0)
  );
end;
$$;

grant execute on function public.exchange_code_info(text, uuid) to anon, authenticated;

-- ------------------------------------------------------------
-- [4] redeem_exchange_code — N장 코드 일괄 지급 + bonus_points 응답
--     (v4.2.5 본문 그대로 + 지급 후 잔액·bonus 응답만 더함)
-- ------------------------------------------------------------
create or replace function public.redeem_exchange_code(
  p_code text,
  p_board_id uuid default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_uid     uuid := auth.uid();
  v_code    text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_row     public.exchange_codes%rowtype;
  v_qty     integer := 1;
  v_board   uuid;
  v_title   text;
  v_bonus   integer := 0;
  v_balance integer;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if v_code = '' then
    raise exception '교환 코드를 입력해 주세요.';
  end if;

  /* 코드 행을 잠그고 확인 — 동시에 두 번 지급되지 않는다 */
  select * into v_row
  from public.exchange_codes
  where upper(regexp_replace(code, '[^A-Za-z0-9]', '', 'g')) = v_code
  limit 1
  for update;

  if not found then
    raise exception '등록되지 않은 코드입니다. 코드를 다시 확인해 주세요.';
  end if;

  if v_row.used_at is not null then
    if v_row.used_by = v_uid then
      return jsonb_build_object(
        'ok', true, 'already', true,
        'qty', coalesce(v_row.qty, 1), 'board_id', v_row.board_id,
        'bonus_points', 0,
        'points_balance', (select coalesce(points, 0) from public.profiles where id = v_uid)
      );
    end if;
    raise exception '이미 사용된 코드입니다.';
  end if;

  if v_row.board_id is not null and p_board_id is not null and v_row.board_id <> p_board_id then
    raise exception '이 코드는 다른 판 전용입니다.';
  end if;

  v_qty   := greatest(1, least(100, coalesce(v_row.qty, 1)));
  v_board := v_row.board_id;
  v_bonus := coalesce(v_row.bonus_points, 0);

  update public.exchange_codes
     set used_at = now(), used_by = v_uid, used_n = null
   where code = v_row.code;
  /* ↑ 이 UPDATE 에서 트리거 kj_grant_code_bonus 가 v_bonus 를 한 번만 적립합니다 */

  if v_board is not null then
    select title into v_title from public.boards where id = v_board;
  end if;

  insert into public.coupons (user_id, board_id, kind, label, note, granted_at)
  select v_uid,
         v_board,
         case when v_board is null then 'universal' else 'board' end,
         case when v_board is null then '모든 판 뽑기권' else coalesce(v_title, '판') || ' 전용 뽑기권' end,
         '교환 코드 ' || v_row.code || ' · ' || v_qty || '장 일괄 지급',
         now()
  from generate_series(1, v_qty);

  select coalesce(points, 0) into v_balance from public.profiles where id = v_uid;

  return jsonb_build_object(
    'ok', true, 'already', false,
    'qty', v_qty, 'board_id', v_board,
    'bonus_points', v_bonus,
    'points_balance', v_balance
  );
end;
$$;

grant execute on function public.redeem_exchange_code(text, uuid) to authenticated;

-- ------------------------------------------------------------
-- [5] draw_ticket — 1장 코드로 뽑을 때 응답에 bonus_points · 잔액을 더한다
--     · v4.4.47 이 draw_ticket → draw_ticket_core(본문) + draw_ticket(래퍼) 로 나눠 두었고,
--       v4.4.62 순번제 SQL 도 이 구조를 유지합니다. 여기서도 같은 구조를 유지합니다.
--     · 적립은 [2] 트리거가 하므로, 래퍼는 '얼마가 적립됐는지'와 '지급 후 잔액'만 붙입니다.
-- ------------------------------------------------------------
do $do$
begin
  /* 아직 래퍼가 없는 서버(v4.4.47 이전)면 본문을 core 로 옮겨 둔다 */
  if to_regprocedure('public.draw_ticket(uuid, integer, uuid, text, boolean)') is not null
     and to_regprocedure('public.draw_ticket_core(uuid, integer, uuid, text, boolean)') is null then
    execute 'alter function public.draw_ticket(uuid, integer, uuid, text, boolean) rename to draw_ticket_core';
  end if;

  if to_regprocedure('public.draw_ticket_core(uuid, integer, uuid, text, boolean)') is null then
    raise notice 'draw_ticket_core 가 없어 draw_ticket 래퍼를 건너뜁니다.';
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
    begin
      select title into v_title from public.boards where id = p_board_id;

      /* v4.4.47 — P상 적립 사유 (포인트 내역) */
      if to_regprocedure('public.kj_point_ctx(text,text,text)') is not null then
        perform public.kj_point_ctx(
          'draw',
          coalesce(v_title, '쿠지') || ' ' || coalesce(p_ticket_no::text, '') || '번 · P상 포인트 적립',
          null
        );
      end if;

      v_res := public.draw_ticket_core(p_board_id, p_ticket_no, p_coupon_id, p_code, p_use_points);

      /* v4.4.63 — 교환 코드로 뽑았다면 배송비 결제분 적립 결과를 응답에 붙인다 */
      if p_code is not null and btrim(p_code) <> '' then
        v_code := upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
        select coalesce(ec.bonus_points, 0) into v_bonus
          from public.exchange_codes ec
         where upper(regexp_replace(ec.code, '[^A-Za-z0-9]', '', 'g')) = v_code
           and ec.used_by = auth.uid()
         limit 1;

        if coalesce(v_bonus, 0) > 0 then
          select coalesce(points, 0) into v_bal from public.profiles where id = auth.uid();
          v_res := coalesce(v_res, '{}'::jsonb) || jsonb_build_object(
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
-- [6] 확인 (쓰기 없음) — 이 표가 보이면 적용 완료
-- ------------------------------------------------------------
select
  (select count(*) from information_schema.columns
    where table_schema = 'public' and table_name = 'exchange_codes'
      and column_name = 'bonus_points')                                as bonus_points_col,
  (select count(*) from pg_trigger
    where tgrelid = 'public.exchange_codes'::regclass
      and tgname = 'kj_grant_code_bonus')                              as bonus_trigger,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public'
      and p.proname in ('exchange_code_info', 'redeem_exchange_code', 'draw_ticket', 'draw_ticket_core')) as funcs,
  (select count(*) from public.exchange_codes where used_at is null and bonus_points > 0) as waiting_bonus_codes;

commit;
