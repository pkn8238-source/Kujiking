-- ============================================================
-- 쿠지킹 KUJIKING v4.4.47 — 포인트 내역(point_logs) + 사용 완료 쿠폰함 비우기
-- 2026-11-30 · 박 기남 님 요청
--   "내 사용쿠폰함 초기 버튼 만들어주고 포인트 추가내역도 볼 수 있게 해줘
--    (운영자가 준 것도 사유 확인 가능하게)"
-- ------------------------------------------------------------
-- 실행 방법
--   1) https://supabase.com/dashboard → 쿠지킹 프로젝트(ptqonefsjhusyuofgius) → SQL Editor
--   2) [New query] 에 이 파일 내용을 통째로 붙여넣고 [Run] 한 번
--   3) 마지막 확인용 표에 point_logs · clear_used_coupons · 트리거 2개가 보이면 끝
--
--   · 여러 번 실행해도 안전합니다(멱등). 다시 실행해도 내역이 중복되지 않습니다.
--   · 전체가 한 트랜잭션입니다 — 중간에 하나라도 실패하면 전부 원래대로 돌아갑니다.
--
-- 이 파일이 하는 일
--   [1] public.point_logs — 포인트가 움직일 때마다 한 줄씩 남는 내역
--       (+ 적립 / - 차감, 그때 잔액, 사유, 관리자 지급이면 누가 줬는지)
--   [2] profiles.points 변경 감시 트리거 — 어떤 경로로 포인트가 바뀌어도 빠짐없이 기록
--   [3] 포인트가 움직이는 서버 함수 6개를 '기록 래퍼'로 감싸기
--       (draw_ticket · convert_to_points · redeem_goods_item · request_delivery ·
--        request_batch_delivery · admin_adjust_points)
--       → 원래 함수는 이름만 바꿔 그대로 남기고(동작 100% 동일), 래퍼가 사유를 붙입니다.
--       → 원래 함수의 인자 구성이 예상과 다르면 그 함수만 건너뜁니다(사이트는 그대로 동작).
--   [4] 회원이 REST 로 자기 포인트를 직접 올리지 못하게 막는 안전장치
--   [5] public.clear_used_coupons() — 사용 완료 쿠폰만 쿠폰함에서 비우기
--       (미사용 쿠폰은 절대 건드리지 않음 · 쿠폰 행을 지우지 않고 표시만 남김)
--   [6] RLS — 회원은 자기 내역만 읽기, 관리자는 전체 읽기. 쓰기는 서버만.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- [1] 포인트 내역 테이블
-- ------------------------------------------------------------
create table if not exists public.point_logs (
  id            bigserial primary key,
  user_id       uuid not null references public.profiles(id) on delete cascade,
  before_points integer,                                   -- 변동 전 잔액
  delta         integer not null,                          -- + 적립 / - 차감
  after_points  integer,                                   -- 변동 후 잔액
  kind          text not null default 'etc',               -- draw / convert / goods / delivery / admin / etc
  reason        text,                                      -- 회원 화면에 그대로 보이는 사유
  ref_id        text,                                      -- draws.id · goods_items.id 등
  actor_id      uuid,                                      -- 관리자가 지급·차감했으면 그 관리자
  created_at    timestamptz not null default now()
);

comment on table  public.point_logs is '굿즈 포인트 적립·사용 내역 (회원 마이페이지 > 포인트 내역)';
comment on column public.point_logs.delta is '양수 = 적립, 음수 = 차감';
comment on column public.point_logs.reason is '회원에게 그대로 보여 주는 사유 (관리자 지급·차감 사유 포함)';

create index if not exists point_logs_user_idx on public.point_logs (user_id, created_at desc);
create index if not exists point_logs_created_idx on public.point_logs (created_at desc);

alter table public.point_logs enable row level security;

-- 회원은 자기 내역만, 관리자는 전체를 읽습니다.
drop policy if exists point_logs_select on public.point_logs;
create policy point_logs_select on public.point_logs
  for select using (auth.uid() = user_id or public.is_admin());

-- 쓰기는 서버 함수(트리거 포함)만 합니다 — 회원·익명은 INSERT/UPDATE/DELETE 권한 자체를 뺍니다.
revoke all on public.point_logs from anon, authenticated;
grant select on public.point_logs to authenticated;
grant all on public.point_logs to service_role;
grant usage, select on sequence public.point_logs_id_seq to service_role;

-- ------------------------------------------------------------
-- [2] 사유 문맥 헬퍼 + 잔액 변경 감시 트리거
--   · 함수들이 kj_point_ctx(...) 로 '이번 트랜잭션의 사유'를 남기면,
--     profiles.points 가 바뀌는 순간 트리거가 그 사유를 그대로 내역에 적습니다.
--   · 사유를 남기지 않은 변경(예: SQL Editor 에서 직접 수정)도 잔액 변화는 반드시 기록됩니다.
-- ------------------------------------------------------------
create or replace function public.kj_point_ctx(p_kind text, p_reason text, p_ref text default null)
returns void
language plpgsql
as $$
begin
  perform set_config('kujiking.point_kind', coalesce(nullif(btrim(p_kind), ''), 'etc'), true);
  perform set_config('kujiking.point_reason', coalesce(nullif(btrim(p_reason), ''), ''), true);
  perform set_config('kujiking.point_ref', coalesce(nullif(btrim(p_ref), ''), ''), true);
end;
$$;

create or replace function public.kj_log_point_change()
returns trigger
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_kind   text := coalesce(nullif(current_setting('kujiking.point_kind', true), ''), 'etc');
  v_reason text := nullif(current_setting('kujiking.point_reason', true), '');
  v_ref    text := nullif(current_setting('kujiking.point_ref', true), '');
begin
  if new.points is distinct from old.points then
    insert into public.point_logs (user_id, before_points, delta, after_points, kind, reason, ref_id, actor_id)
    values (new.id, old.points, new.points - old.points, new.points, v_kind, v_reason, v_ref, auth.uid());
  end if;
  return new;
end;
$$;

drop trigger if exists kj_point_logs on public.profiles;
create trigger kj_point_logs
  after update of points on public.profiles
  for each row execute function public.kj_log_point_change();

-- ------------------------------------------------------------
-- [3] 포인트가 움직이는 서버 함수 — 원래 함수는 이름만 바꿔 보존하고 래퍼로 감싼다
--     (원래 함수 코드를 새로 쓰지 않으므로 지금 동작·검증 로직이 그대로 유지됩니다)
-- ------------------------------------------------------------
do $do$
begin
  -- draw_ticket (P상 적립)
  if to_regprocedure('public.draw_ticket(uuid, integer, uuid, text, boolean)') is not null
     and to_regprocedure('public.draw_ticket_core(uuid, integer, uuid, text, boolean)') is null then
    execute 'alter function public.draw_ticket(uuid, integer, uuid, text, boolean) rename to draw_ticket_core';
  end if;

  -- convert_to_points (실물 → 포인트 전환)
  if to_regprocedure('public.convert_to_points(uuid)') is not null
     and to_regprocedure('public.convert_to_points_core(uuid)') is null then
    execute 'alter function public.convert_to_points(uuid) rename to convert_to_points_core';
  end if;

  -- redeem_goods_item (굿즈 교환 — 포인트 차감)
  if to_regprocedure('public.redeem_goods_item(uuid, text, text, text, text, text)') is not null
     and to_regprocedure('public.redeem_goods_item_core(uuid, text, text, text, text, text)') is null then
    execute 'alter function public.redeem_goods_item(uuid, text, text, text, text, text) rename to redeem_goods_item_core';
  end if;

  -- request_delivery (보관함 배송 신청 — 배송비 4,000P 차감)
  if to_regprocedure('public.request_delivery(uuid, text, text, text, text, text)') is not null
     and to_regprocedure('public.request_delivery_core(uuid, text, text, text, text, text)') is null then
    execute 'alter function public.request_delivery(uuid, text, text, text, text, text) rename to request_delivery_core';
  end if;

  -- request_batch_delivery (합배송 신청 — 배송비 4,000P 차감)
  if to_regprocedure('public.request_batch_delivery(uuid[], text, text, text, text, text)') is not null
     and to_regprocedure('public.request_batch_delivery_core(uuid[], text, text, text, text, text)') is null then
    execute 'alter function public.request_batch_delivery(uuid[], text, text, text, text, text) rename to request_batch_delivery_core';
  end if;

  -- admin_adjust_points (관리자 수동 지급·차감)
  if to_regprocedure('public.admin_adjust_points(uuid, integer, text)') is not null
     and to_regprocedure('public.admin_adjust_points_core(uuid, integer, text)') is null then
    execute 'alter function public.admin_adjust_points(uuid, integer, text) rename to admin_adjust_points_core';
  end if;
end $do$;

-- 3-1) 뽑기 — P상 적립
do $do$
begin
  if to_regprocedure('public.draw_ticket_core(uuid, integer, uuid, text, boolean)') is null then
    raise notice 'draw_ticket_core 없음 — 뽑기 기록 래퍼를 건너뜁니다.';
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
  execute 'revoke all on function public.draw_ticket_core(uuid, integer, uuid, text, boolean) from public, anon, authenticated';
  execute 'grant execute on function public.draw_ticket(uuid, integer, uuid, text, boolean) to anon, authenticated';
end $do$;

-- 3-2) 보관함 실물 → 포인트 전환
do $do$
begin
  if to_regprocedure('public.convert_to_points_core(uuid)') is null then
    raise notice 'convert_to_points_core 없음 — 포인트 전환 기록 래퍼를 건너뜁니다.';
    return;
  end if;
  execute $fn$
    create or replace function public.convert_to_points(p_draw_id uuid)
    returns jsonb
    language plpgsql
    security definer
    set search_path = public, extensions
    as $body$
    declare
      v_title text;
      v_label text;
      v_res   jsonb;
    begin
      select b.title, d.tier_label into v_title, v_label
        from public.draws d
        left join public.boards b on b.id = d.board_id
       where d.id = p_draw_id and d.user_id = auth.uid();
      perform public.kj_point_ctx(
        'convert',
        coalesce(v_title, '쿠지') || ' · ' || coalesce(v_label, '당첨 상품') || ' 포인트 전환',
        p_draw_id::text
      );
      v_res := public.convert_to_points_core(p_draw_id);
      return v_res;
    end;
    $body$;
  $fn$;
  execute 'revoke all on function public.convert_to_points_core(uuid) from public, anon, authenticated';
  execute 'grant execute on function public.convert_to_points(uuid) to authenticated';
end $do$;

-- 3-3) 굿즈 교환 — 포인트 차감
do $do$
begin
  if to_regprocedure('public.redeem_goods_item_core(uuid, text, text, text, text, text)') is null then
    raise notice 'redeem_goods_item_core 없음 — 굿즈 교환 기록 래퍼를 건너뜁니다.';
    return;
  end if;
  execute $fn$
    create or replace function public.redeem_goods_item(
      p_item_id  uuid,
      p_recipient text,
      p_phone     text,
      p_postcode  text default null,
      p_address   text default null,
      p_memo      text default null
    ) returns jsonb
    language plpgsql
    security definer
    set search_path = public, extensions
    as $body$
    declare
      v_name text;
      v_res  jsonb;
    begin
      select name into v_name from public.goods_items where id = p_item_id;
      perform public.kj_point_ctx('goods', '굿즈 교환 · ' || coalesce(v_name, '굿즈'), p_item_id::text);
      v_res := public.redeem_goods_item_core(p_item_id, p_recipient, p_phone, p_postcode, p_address, p_memo);
      return v_res;
    end;
    $body$;
  $fn$;
  execute 'revoke all on function public.redeem_goods_item_core(uuid, text, text, text, text, text) from public, anon, authenticated';
  execute 'grant execute on function public.redeem_goods_item(uuid, text, text, text, text, text) to authenticated';
end $do$;

-- 3-4) 보관함 배송 신청 — 배송비 차감
do $do$
begin
  if to_regprocedure('public.request_delivery_core(uuid, text, text, text, text, text)') is null then
    raise notice 'request_delivery_core 없음 — 배송 신청 기록 래퍼를 건너뜁니다.';
    return;
  end if;
  execute $fn$
    create or replace function public.request_delivery(
      p_draw_id uuid,
      p_recipient text,
      p_phone text,
      p_postcode text,
      p_address text,
      p_memo text default null
    ) returns jsonb
    language plpgsql
    security definer
    set search_path = public, extensions
    as $body$
    declare
      v_res jsonb;
    begin
      perform public.kj_point_ctx('delivery', '보관함 배송 신청 배송비', p_draw_id::text);
      v_res := public.request_delivery_core(p_draw_id, p_recipient, p_phone, p_postcode, p_address, p_memo);
      return v_res;
    end;
    $body$;
  $fn$;
  execute 'revoke all on function public.request_delivery_core(uuid, text, text, text, text, text) from public, anon, authenticated';
  execute 'grant execute on function public.request_delivery(uuid, text, text, text, text, text) to authenticated';
end $do$;

-- 3-5) 합배송 신청 — 배송비 차감 (건수와 상관없이 4,000P 1회)
do $do$
begin
  if to_regprocedure('public.request_batch_delivery_core(uuid[], text, text, text, text, text)') is null then
    raise notice 'request_batch_delivery_core 없음 — 합배송 기록 래퍼를 건너뜁니다.';
    return;
  end if;
  execute $fn$
    create or replace function public.request_batch_delivery(
      p_draw_ids uuid[],
      p_recipient text,
      p_phone text,
      p_postcode text,
      p_address text,
      p_memo text default null
    ) returns jsonb
    language plpgsql
    security definer
    set search_path = public, extensions
    as $body$
    declare
      v_res jsonb;
    begin
      perform public.kj_point_ctx('delivery', '보관함 합배송 신청 배송비', null);
      v_res := public.request_batch_delivery_core(p_draw_ids, p_recipient, p_phone, p_postcode, p_address, p_memo);
      return v_res;
    end;
    $body$;
  $fn$;
  execute 'revoke all on function public.request_batch_delivery_core(uuid[], text, text, text, text, text) from public, anon, authenticated';
  execute 'grant execute on function public.request_batch_delivery(uuid[], text, text, text, text, text) to authenticated';
end $do$;

-- 3-6) 관리자 수동 지급·차감 — 입력한 사유를 그대로 남긴다
do $do$
begin
  if to_regprocedure('public.admin_adjust_points_core(uuid, integer, text)') is null then
    raise notice 'admin_adjust_points_core 없음 — 관리자 지급·차감 기록 래퍼를 건너뜁니다.';
    return;
  end if;
  execute $fn$
    create or replace function public.admin_adjust_points(
      p_user_id uuid,
      p_delta integer,
      p_reason text default null
    ) returns jsonb
    language plpgsql
    security definer
    set search_path = public, extensions
    as $body$
    declare
      v_reason text;
      v_res    jsonb;
    begin
      v_reason := nullif(btrim(coalesce(p_reason, '')), '');
      if v_reason is null then
        v_reason := case when coalesce(p_delta, 0) >= 0 then '관리자 포인트 지급' else '관리자 포인트 차감' end;
      end if;
      perform public.kj_point_ctx('admin', v_reason, null);
      v_res := public.admin_adjust_points_core(p_user_id, p_delta, p_reason);
      return v_res;
    end;
    $body$;
  $fn$;
  execute 'revoke all on function public.admin_adjust_points_core(uuid, integer, text) from public, anon, authenticated';
  execute 'grant execute on function public.admin_adjust_points(uuid, integer, text) to authenticated';
end $do$;

-- ------------------------------------------------------------
-- [4] 회원이 REST 로 자기 포인트를 직접 올리지 못하게 (지급·차감은 서버 함수로만)
--     · 이 트리거는 SECURITY DEFINER 가 아닙니다 — 그래야 current_user 가
--       '호출한 쪽 권한(authenticated)'인지 '서버 함수 주인(postgres)'인지 구분됩니다.
--     · 관리자 지급/차감, 뽑기·전환·굿즈·배송 함수(security definer)는 그대로 동작합니다.
-- ------------------------------------------------------------
create or replace function public.kj_guard_points()
returns trigger
language plpgsql
as $$
begin
  if new.points is distinct from old.points
     and current_user not in ('postgres', 'supabase_admin', 'service_role')
     and not public.is_admin() then
    raise exception '포인트는 서버에서만 바뀔 수 있습니다.';
  end if;
  return new;
end;
$$;

drop trigger if exists kj_guard_points on public.profiles;
create trigger kj_guard_points
  before update of points on public.profiles
  for each row execute function public.kj_guard_points();

-- ------------------------------------------------------------
-- [5] 사용 완료 쿠폰함 비우기
--     · used_at 이 있는(이미 사용한) 쿠폰에만 user_cleared_at 을 찍습니다.
--     · 사용 가능한(미사용) 쿠폰은 어떤 경우에도 건드리지 않습니다.
--     · 쿠폰을 실제로 지우지 않고 '비웠다'는 표시만 하므로 기록·정산은 그대로 남습니다.
-- ------------------------------------------------------------
alter table public.coupons add column if not exists user_cleared_at timestamptz;
comment on column public.coupons.user_cleared_at is '회원이 쿠폰함에서 사용 완료 쿠폰을 비운 시각 (내역은 보존)';

create or replace function public.clear_used_coupons()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_n   integer := 0;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;

  update public.coupons
     set user_cleared_at = now()
   where user_id = v_uid
     and used_at is not null            -- 사용 완료만
     and user_cleared_at is null;

  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'cleared', v_n);
end;
$$;

revoke all on function public.clear_used_coupons() from public, anon;
grant execute on function public.clear_used_coupons() to authenticated;

commit;

-- ============================================================
-- 확인용 (바꾸는 SQL 아님 — 실행하면 아래 표가 보입니다)
-- ============================================================
select 'point_logs' as object, count(*) as rows from public.point_logs
union all
select 'coupons(비움 표시)', count(*) from public.coupons where user_cleared_at is not null;

select p.proname as function,
       pg_get_function_identity_arguments(p.oid) as args,
       case when p.proname like '%\_core' then '보존(직접 호출 차단)' else '사용' end as role
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and (p.proname like 'draw_ticket%' or p.proname like 'convert_to_points%'
        or p.proname like 'redeem_goods_item%' or p.proname like 'admin_adjust_points%'
        or p.proname like 'request_delivery%' or p.proname like 'request_batch_delivery%'
        or p.proname = 'clear_used_coupons')
 order by p.proname;

select tgname as trigger, tgrelid::regclass as on_table
  from pg_trigger
 where not tgisinternal and tgname in ('kj_point_logs', 'kj_guard_points');
