-- =========================================================
-- 쿠지킹 KUJIKING — ① 기존 출고 대기 배송 건에 합배송으로 담기
--                    ② 고객 기본 배송지 저장(profiles.ship_*)
-- v4.4.52 · 2026-11-30
-- ---------------------------------------------------------
-- 실행 방법
--   1) https://supabase.com/dashboard → 쿠지킹 프로젝트(ptqonefsjhusyuofgius) → SQL Editor
--   2) [New query] 에 이 파일 내용을 통째로 붙여넣고 [Run]
--   3) "Success. No rows returned" 가 나오면 끝 (여러 번 실행해도 안전합니다)
--
-- 왜 필요한가
--   이미 배송을 신청해서 출고를 기다리는 상자가 있는데 또 당첨되면,
--   지금까지는 새 배송을 따로 신청하며 4,000P를 또 차감했습니다.
--   request_delivery / request_batch_delivery 는 '보관중' 상품만 받으므로
--   이미 신청된 배송 건(요청 상태)에 새 상품을 더할 방법이 없었습니다.
--
-- 이 함수가 하는 일 — public.request_delivery_merge(uuid[], uuid)
--   · 회원 본인의 '요청'(출고 전) 배송 기록 1건을 잠그고 확인합니다.
--   · 새로 담을 draws 가 모두 본인 소유 + '보관중' 인지 확인합니다(행 잠금).
--   · 그 배송 기록의 batch_draw_ids 에 새 상품 id 를 더합니다.
--     (단건 배송이었으면 대표 draw_id 까지 묶음에 포함)
--   · 담긴 상품의 item_status 를 '배송신청' 으로 바꿉니다.
--   · 포인트는 차감하지 않습니다 — 이미 낸 배송 1회(4,000P)로 같은 상자에 실리기 때문.
--   · 한 상자 최대 30건. 관리자 '배송 · 출고' 화면에는 한 줄 + 합배송 N건으로 보입니다.
--   ※ 기존 테이블·기존 함수는 그대로 두고 새 함수만 추가합니다.
--      되돌리려면 drop function public.request_delivery_merge(uuid[], uuid); 한 줄이면 됩니다.
--
-- 두 번째 기능 — 고객 기본 배송지(profiles.ship_*)
--   · profiles 에 ship_recipient / ship_phone / ship_postcode / ship_address /
--     ship_detail / ship_memo / ship_updated_at 컬럼을 더합니다(없을 때만).
--   · authenticated 에게 '그 컬럼들만' update 권한을 줍니다.
--     (포인트·is_admin 등 다른 컬럼은 지금처럼 수정 불가 — RLS는 본인 행, 컬럼 권한은 아래 목록만)
--   · SQL 을 실행하지 않아도 앱은 이 기기(localStorage)에 저장해 동작합니다.
--     실행하면 다른 기기·브라우저에서도 저장된 배송지가 그대로 채워집니다.
-- =========================================================

create or replace function public.request_delivery_merge(
  p_draw_ids uuid[],
  p_delivery_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_uid uuid := auth.uid();
  v_del public.deliveries%rowtype;
  v_ids uuid[];
  v_n integer := 0;
  v_bad integer := 0;
  v_all uuid[];
  v_all_n integer := 0;
  v_first public.draws%rowtype;
  v_label text;
  v_points integer := 0;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if p_delivery_id is null then raise exception '합배송으로 묶을 배송 건을 찾지 못했어요.'; end if;

  -- 0) 중복 제거 + 건수 확인
  select array_agg(distinct x) into v_ids
    from unnest(coalesce(p_draw_ids, array[]::uuid[])) as x
   where x is not null;
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n = 0 then raise exception '합배송으로 담을 상품을 선택해 주세요.'; end if;

  -- 1) 기존 배송 기록 잠금 + 출고 전인지 확인
  select * into v_del
    from public.deliveries
   where id = p_delivery_id and user_id = v_uid
   for update;
  if not found then raise exception '합배송으로 묶을 배송 건을 찾지 못했어요.'; end if;
  if v_del.status is distinct from '요청' or v_del.shipped_at is not null then
    raise exception '이미 출고가 시작된 배송이에요. 새 배송으로 신청해 주세요.';
  end if;

  -- 2) 담을 상품 잠금 (id 순서 고정 → 동시 신청끼리 교착되지 않게)
  perform 1 from public.draws
   where id = any(v_ids) and user_id = v_uid
   order by id
   for update;

  select count(*) into v_bad from public.draws
   where id = any(v_ids) and user_id is distinct from v_uid;
  if v_bad > 0 then raise exception '보관함에서 상품을 찾을 수 없습니다.'; end if;

  select count(*) into v_bad from public.draws
   where id = any(v_ids) and item_status is distinct from '보관중';
  if v_bad > 0 then
    raise exception '이미 배송 신청했거나 전환된 상품이 포함되어 있어요. 새로고침 후 다시 선택해 주세요.';
  end if;

  -- 3) 기존 묶음 + 새 상품 (단건 배송이었으면 대표 draw_id 도 묶음에 포함)
  v_all := coalesce(v_del.batch_draw_ids, array[]::uuid[]);
  if coalesce(array_length(v_all, 1), 0) = 0 and v_del.draw_id is not null then
    v_all := array[v_del.draw_id];
  end if;
  select array_agg(distinct x) into v_all
    from unnest(v_all || v_ids) as x
   where x is not null;
  v_all_n := coalesce(array_length(v_all, 1), 0);
  if v_all_n > 30 then
    raise exception '한 상자에는 최대 30건까지 담을 수 있어요. 관리자에게 문의해 주세요.';
  end if;

  -- 4) 대표 표기 (가장 먼저 뽑은 상품 기준)
  select * into v_first
    from public.draws
   where id = any(v_all)
   order by created_at, seq
   limit 1;
  if v_all_n > 1 then
    v_label := '[합배송 ' || v_all_n || '건] ' || coalesce(v_first.tier_label, '당첨 상품') || ' 외 ' || (v_all_n - 1) || '건';
  else
    v_label := coalesce(v_first.tier_label, '당첨 상품');
  end if;

  -- 5) 배송 기록 갱신 + 상품 상태 변경 (포인트 차감 없음, 한 트랜잭션)
  update public.deliveries
     set batch_draw_ids = v_all,
         item_label = v_label
   where id = p_delivery_id;

  update public.draws
     set item_status = '배송신청'
   where id = any(v_ids) and user_id = v_uid;

  select coalesce(points, 0) into v_points from public.profiles where id = v_uid;

  return jsonb_build_object(
    'id', p_delivery_id,
    'status', v_del.status,
    'count', v_n,
    'batch_count', v_all_n,
    'item_label', v_label,
    'points_used', 0,
    'points_balance', v_points
  );
end;
$$;

revoke all on function public.request_delivery_merge(uuid[], uuid) from public;
grant execute on function public.request_delivery_merge(uuid[], uuid) to anon, authenticated;

comment on function public.request_delivery_merge(uuid[], uuid) is
  'v4.4.52 — 이미 신청한 출고 대기(요청) 배송 1건에 보관중 상품을 합배송으로 더한다. 추가 포인트 차감 없음.';

-- ---------------------------------------------------------
-- 확인용 (쓰기 없음)
--   select proname, pg_get_function_arguments(oid) from pg_proc
--    where proname = 'request_delivery_merge';
-- ---------------------------------------------------------


-- =========================================================
-- 2) 고객 기본 배송지 — profiles 컬럼 + 컬럼별 update 권한
-- =========================================================
alter table public.profiles
  add column if not exists ship_recipient   text,
  add column if not exists ship_phone       text,
  add column if not exists ship_postcode    text,
  add column if not exists ship_address     text,
  add column if not exists ship_detail      text,
  add column if not exists ship_memo        text,
  add column if not exists ship_updated_at  timestamptz;

comment on column public.profiles.ship_address is
  'v4.4.52 고객 기본 배송지 — 기본 주소(도로명). 상세 주소는 ship_detail.';

-- 본인 행만(RLS profiles_update) + 이 컬럼들만 수정할 수 있게 권한을 좁혀서 준다.
grant update (ship_recipient, ship_phone, ship_postcode, ship_address, ship_detail, ship_memo, ship_updated_at)
  on public.profiles to authenticated;

-- 확인용 (쓰기 없음)
--   select column_name from information_schema.columns
--    where table_schema = 'public' and table_name = 'profiles' and column_name like 'ship\_%';
