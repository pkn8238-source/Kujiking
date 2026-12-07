-- =========================================================
-- 쿠지킹 KUJIKING — 보관함 배송비 '무통장(계좌이체) 입금 + 관리자 입금확인'
-- v4.6.87 · 2026-12-07
-- ---------------------------------------------------------
-- 실행 방법
--   1) https://supabase.com/dashboard/project/ptqonefsjhusyuofgius/sql/new
--   2) 이 파일 내용을 통째로 붙여넣고 [Run]
--   3) "Success. No rows returned" 가 나오면 끝 (여러 번 실행해도 안전)
--
-- 배경 (대표 결정)
--   사이트 카드결제(PG)가 제한업종 차단으로 일시중단(v4.6.86)되면서
--   보관함 배송 신청의 택배비 4,000원 카드결제도 함께 막혔다.
--   대표가 '무통장(계좌이체) 입금 안내 + 관리자 입금확인 처리'를 골랐다.
--   계좌: 토스뱅크 1002-74-909597 (예금주 원준철)
--
-- 이 파일이 하는 일 — 테이블은 그대로 두고 '컬럼 6개 + 함수 3개 + 인덱스 1개'만 더한다
--   ① deliveries.pay_status      : null(기존·카드/포인트 즉시완료) · '무통장대기' · '입금확인' · '입금취소'
--      deliveries.pay_depositor  : 회원이 적은 입금자명
--      deliveries.pay_amount     : 입금받을 금액(원). 0 = 포인트 전액 결제로 입금 없음
--      deliveries.pay_points     : 이 신청에서 쓴 포인트(P) — 취소 시 이만큼 돌려준다
--      deliveries.pay_confirmed_at : 관리자가 입금 확인한 시각
--      deliveries.pay_canceled_at  : 관리자가 입금 전 취소한 시각
--      기존 행은 pay_status = null 로 남아 예전과 똑같이 동작한다.
--
--   ② public.request_delivery_bank(uuid[], text, text, text, text, text, int, text)
--        · 회원용. 배송 신청 1건(최대 30상품)을 한 트랜잭션으로 처리한다.
--        · 본인 소유 + '보관중' 상품만. 포인트 사용액은 잔액과 4,000P 범위 안에서만.
--        · 남은 금액이 0원(포인트 4,000P 전액)이면 곧바로 '입금확인' 상태로 만든다.
--        · 남은 금액이 있으면 '무통장대기' 로 저장하고 상품은 '배송신청' 으로 잠근다.
--        · 카드/PG 를 전혀 부르지 않는다(포트원 호출 없음).
--
--   ③ public.admin_confirm_delivery_deposit(uuid)
--        · 관리자 전용. '무통장대기' → '입금확인' 으로만 바꾼다(그 외 상태는 그대로 알려 준다).
--
--   ④ public.admin_cancel_delivery_deposit(uuid, text)
--        · 관리자 전용. '무통장대기' 건만 취소할 수 있다.
--        · 쓴 포인트(pay_points)를 회원에게 돌려주고, 이 배송에만 묶여 있던 상품을 '보관중' 으로 되돌린다.
--        · 다른 배송 건에도 묶인 상품은 건드리지 않는다(중복 복구 방지).
--
-- 건드리지 않는 것
--   · deliveries.status 값과 그 CHECK 제약 — 새 상태값을 만들지 않는다('요청' 그대로).
--     → 기존 관리자·회원 화면·통계·pg_cron(보관 30일) 이 그대로 돈다.
--   · 기존 deliveries 테이블의 GRANT·RLS — 이 파일은 테이블 권한을 새로 주지 않는다.
--   · 기존 함수(request_delivery / request_batch_delivery / request_delivery_merge /
--     kj_pay_delivery / admin_ship_delivery / admin_set_delivery_packed) 본문 — 그대로 둔다.
--   · 기존 배송 행의 값 — 새 컬럼 기본값(null)만 붙고 나머지는 바뀌지 않는다.
--
-- 되돌리기 (필요할 때만, 한 트랜잭션)
--   begin;
--     drop function if exists public.admin_cancel_delivery_deposit(uuid, text);
--     drop function if exists public.admin_confirm_delivery_deposit(uuid);
--     drop function if exists public.request_delivery_bank(uuid[], text, text, text, text, text, integer, text);
--     drop index if exists public.deliveries_pay_pending_idx;
--     alter table public.deliveries drop column if exists pay_canceled_at;
--     alter table public.deliveries drop column if exists pay_confirmed_at;
--     alter table public.deliveries drop column if exists pay_points;
--     alter table public.deliveries drop column if exists pay_amount;
--     alter table public.deliveries drop column if exists pay_depositor;
--     alter table public.deliveries drop column if exists pay_status;
--   commit;
--   (프런트는 pay_* 컬럼이 없어도 예전처럼 동작한다 — mapDelivery 가 null 로 읽는다)
-- =========================================================


-- ---------------------------------------------------------
-- ① 컬럼 6개 (전부 nullable 또는 안전한 기본값 — 기존 행·기존 코드 100% 호환)
-- ---------------------------------------------------------
alter table public.deliveries
  add column if not exists pay_status       text,
  add column if not exists pay_depositor    text,
  add column if not exists pay_amount       integer,
  add column if not exists pay_points       integer not null default 0,
  add column if not exists pay_confirmed_at timestamptz,
  add column if not exists pay_canceled_at  timestamptz;

comment on column public.deliveries.pay_status is
  'v4.6.87 배송비 무통장 입금 상태. null=기존(카드/포인트 즉시완료) · 무통장대기 · 입금확인 · 입금취소';
comment on column public.deliveries.pay_depositor is
  'v4.6.87 회원이 적은 입금자명(관리자가 통장에서 찾을 때 쓴다).';
comment on column public.deliveries.pay_amount is
  'v4.6.87 입금받을 금액(원). 0 이면 포인트 전액 결제로 입금이 필요 없었다는 뜻.';
comment on column public.deliveries.pay_points is
  'v4.6.87 이 배송 신청에서 사용한 포인트(P). 입금 전 취소 시 이만큼 돌려준다.';
comment on column public.deliveries.pay_confirmed_at is
  'v4.6.87 관리자가 입금을 확인한 시각(포인트 전액 건은 신청 즉시 기록).';
comment on column public.deliveries.pay_canceled_at is
  'v4.6.87 관리자가 입금 전 취소한 시각.';

-- 관리자 '배송·출고' 탭에서 입금대기 건을 빨리 찾기 위한 부분 인덱스(작다)
create index if not exists deliveries_pay_pending_idx
  on public.deliveries (requested_at desc)
  where pay_status = '무통장대기';


-- ---------------------------------------------------------
-- ② 회원 — 배송 신청(무통장 입금 / 포인트 전액)
--    반환: {ok, id, count, pay_status, amount, points_used, points_balance, depositor}
-- ---------------------------------------------------------
create or replace function public.request_delivery_bank(
  p_draw_ids    uuid[],
  p_recipient   text,
  p_phone       text,
  p_postcode    text,
  p_address     text,
  p_memo        text    default null,
  p_used_points integer default 0,
  p_depositor   text    default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $body$
declare
  v_uid       uuid := auth.uid();
  v_fee       integer := 4000;   -- 보관함 배송 신청 1회 택배비(원) — 사이트 DELIVERY_FEE_POINTS 와 같다
  v_ids       uuid[];
  v_n         integer;
  v_used      integer;
  v_amount    integer;
  v_depositor text;
  v_draw_id   uuid;
  v_draw      public.draws%rowtype;
  v_first     public.draws%rowtype;
  v_prof      public.profiles%rowtype;
  v_id        uuid := gen_random_uuid();
  v_label     text;
  v_status    text;
  v_balance   integer := 0;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if coalesce(btrim(p_recipient), '') = '' then raise exception '받는 사람을 입력해 주세요.'; end if;
  if coalesce(btrim(p_phone), '') = '' then raise exception '연락처를 입력해 주세요.'; end if;
  if coalesce(btrim(p_address), '') = '' then raise exception '주소를 입력해 주세요.'; end if;

  -- 상품 id 정리(중복 제거) + 건수 확인
  if p_draw_ids is not null then
    select array_agg(distinct x) into v_ids from unnest(p_draw_ids) as x where x is not null;
  end if;
  v_ids := coalesce(v_ids, '{}');
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 1 then raise exception '배송 신청할 상품을 선택해 주세요.'; end if;
  if v_n > 30 then raise exception '한 번에 최대 30건까지 신청할 수 있어요.'; end if;

  -- 포인트 사용액은 0 ~ 4,000P 안에서만
  v_used := greatest(0, least(v_fee, coalesce(p_used_points, 0)));
  v_amount := v_fee - v_used;
  v_status := case when v_amount > 0 then '무통장대기' else '입금확인' end;

  -- 입금자가 없으면 받는 사람 이름으로 둔다(통장 대조용)
  v_depositor := btrim(coalesce(p_depositor, ''));
  if v_depositor = '' then v_depositor := btrim(p_recipient); end if;

  -- ① 상품 잠금 + 본인·보관중 확인
  foreach v_draw_id in array v_ids loop
    select * into v_draw from public.draws where id = v_draw_id and user_id = v_uid for update;
    if not found then raise exception '보관함에서 상품을 찾을 수 없습니다.'; end if;
    if v_draw.item_status is distinct from '보관중' then
      raise exception '이미 배송 신청했거나 전환된 상품이 있어요(%).', coalesce(v_draw.tier_label, '상품');
    end if;
    if v_first.id is null then v_first := v_draw; end if;
  end loop;

  -- ② 포인트 잠금 + 잔액 확인
  select * into v_prof from public.profiles where id = v_uid for update;
  if not found then raise exception '회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.'; end if;
  if v_used > 0 and coalesce(v_prof.points, 0) < v_used then
    raise exception '보유 포인트가 부족합니다(%P 필요, 현재 %P).', v_used, coalesce(v_prof.points, 0);
  end if;

  v_label := case
    when v_n > 1 then '[합배송 ' || v_n || '건] ' || coalesce(v_first.tier_label, '당첨 상품') || ' 외 ' || (v_n - 1) || '건'
    else coalesce(v_first.tier_label, '당첨 상품')
  end;

  -- ③ 배송 요청 기록 (status 는 기존 값 '요청' 그대로 — 새 상태값을 만들지 않는다)
  insert into public.deliveries (
    id, user_id, draw_id, board_id, item_label, grade, batch_draw_ids,
    recipient, phone, postcode, address, memo, status,
    pay_status, pay_depositor, pay_amount, pay_points, pay_confirmed_at
  ) values (
    v_id, v_uid, v_first.id, v_first.board_id, v_label, v_first.grade,
    case when v_n > 1 then v_ids else null end,
    btrim(p_recipient), btrim(p_phone), btrim(coalesce(p_postcode, '')),
    btrim(p_address), p_memo, '요청',
    v_status,
    case when v_amount > 0 then v_depositor else null end,
    v_amount,
    v_used,
    case when v_amount = 0 then now() else null end
  );

  -- ④ 포인트 차감(사용한 만큼만) + 포인트 내역 한 줄
  if v_used > 0 then
    if to_regprocedure('public.kj_point_ctx(text,text,text)') is not null then
      perform public.kj_point_ctx(
        'delivery',
        '배송 신청 배송비 (무통장 입금 ' || v_amount || '원 · 포인트 ' || v_used || 'P)',
        v_id::text
      );
    end if;
    update public.profiles set points = points - v_used where id = v_uid;
  end if;

  -- ⑤ 상품 잠금: 배송 대기로
  update public.draws set item_status = '배송신청' where id = any(v_ids);

  select coalesce(points, 0) into v_balance from public.profiles where id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'id', v_id,
    'count', v_n,
    'pay_status', v_status,
    'amount', v_amount,
    'points_used', v_used,
    'points_balance', v_balance,
    'depositor', case when v_amount > 0 then v_depositor else null end
  );
end;
$body$;

revoke all on function public.request_delivery_bank(uuid[], text, text, text, text, text, integer, text) from public, anon;
grant execute on function public.request_delivery_bank(uuid[], text, text, text, text, text, integer, text) to authenticated, service_role;

comment on function public.request_delivery_bank(uuid[], text, text, text, text, text, integer, text) is
  'v4.6.87 회원 배송 신청 — 택배비 4,000원을 포인트(0~4,000P)로 일부/전액 내고 남은 금액은 무통장 입금 대기로 저장한다(관리자 입금확인 후 출고).';


-- ---------------------------------------------------------
-- ③ 관리자 — 입금 확인 ('무통장대기' → '입금확인')
-- ---------------------------------------------------------
create or replace function public.admin_confirm_delivery_deposit(
  p_delivery_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $body$
declare
  v_del public.deliveries%rowtype;
begin
  if not public.is_admin() then raise exception '관리자만 사용할 수 있습니다.'; end if;
  if p_delivery_id is null then raise exception '배송 건을 찾을 수 없습니다.'; end if;

  select * into v_del from public.deliveries where id = p_delivery_id for update;
  if not found then raise exception '배송 건을 찾을 수 없습니다.'; end if;

  if v_del.status = '출고완료' then
    raise exception '이미 출고된 배송 건이에요.';
  end if;
  if v_del.pay_status = '입금취소' then
    raise exception '입금 전 취소된 배송 건이에요. 다시 신청받아 주세요.';
  end if;

  -- 이미 확인된 건(또는 포인트 전액 건)은 시각을 밀지 않고 그대로 알려 준다(멱등)
  if v_del.pay_status is distinct from '무통장대기' then
    return jsonb_build_object(
      'ok', true, 'already', true, 'id', v_del.id,
      'pay_status', v_del.pay_status, 'pay_confirmed_at', v_del.pay_confirmed_at,
      'status', v_del.status
    );
  end if;

  update public.deliveries
     set pay_status = '입금확인',
         pay_confirmed_at = coalesce(pay_confirmed_at, now())
   where id = p_delivery_id;

  return jsonb_build_object(
    'ok', true, 'already', false, 'id', p_delivery_id,
    'pay_status', '입금확인',
    'pay_confirmed_at', coalesce(v_del.pay_confirmed_at, now()),
    'status', v_del.status
  );
end;
$body$;

revoke all on function public.admin_confirm_delivery_deposit(uuid) from public, anon;
grant execute on function public.admin_confirm_delivery_deposit(uuid) to authenticated, service_role;

comment on function public.admin_confirm_delivery_deposit(uuid) is
  'v4.6.87 관리자 입금 확인 — 무통장대기 배송 건을 입금확인으로 바꾼다(그 외 상태는 그대로 알려 준다).';


-- ---------------------------------------------------------
-- ④ 관리자 — 입금 전 취소 (포인트 환불 + 상품 보관중 복구)
-- ---------------------------------------------------------
create or replace function public.admin_cancel_delivery_deposit(
  p_delivery_id uuid,
  p_reason      text default null
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $body$
declare
  v_del      public.deliveries%rowtype;
  v_ids      uuid[];
  v_refund   integer := 0;
  v_restored integer := 0;
begin
  if not public.is_admin() then raise exception '관리자만 사용할 수 있습니다.'; end if;
  if p_delivery_id is null then raise exception '배송 건을 찾을 수 없습니다.'; end if;

  select * into v_del from public.deliveries where id = p_delivery_id for update;
  if not found then raise exception '배송 건을 찾을 수 없습니다.'; end if;

  if v_del.status = '출고완료' then
    raise exception '이미 출고된 배송 건은 여기서 취소할 수 없어요. (반품·환불 절차로 처리해 주세요)';
  end if;
  if v_del.pay_status = '입금취소' then
    raise exception '이미 취소된 배송 건이에요.';
  end if;
  if v_del.pay_status = '입금확인' then
    raise exception '이미 입금 확인된 배송 건이에요. 취소하려면 입금액 환불 후 처리해 주세요.';
  end if;
  if v_del.pay_status is distinct from '무통장대기' then
    raise exception '무통장 입금 대기 중인 배송 건만 취소할 수 있어요.';
  end if;

  -- ① 이 배송에 묶인 상품 id (대표 1건 + 합배송 묶음)
  select array_agg(distinct x) into v_ids
    from unnest(array[v_del.draw_id] || coalesce(v_del.batch_draw_ids, '{}'::uuid[])) as x
   where x is not null;

  -- ② 배송 건을 '입금취소' 로 (status 는 '요청' 그대로 — 새 상태값 없음)
  update public.deliveries
     set pay_status = '입금취소',
         pay_canceled_at = now()
   where id = p_delivery_id;

  -- ③ 사용했던 포인트 환불 (pay_points 가 0 이면 아무 것도 하지 않는다)
  v_refund := greatest(0, coalesce(v_del.pay_points, 0));
  if v_refund > 0 then
    if to_regprocedure('public.kj_point_ctx(text,text,text)') is not null then
      perform public.kj_point_ctx(
        'delivery',
        '배송 신청 취소 · 배송비 포인트 환불 (' || coalesce(nullif(btrim(p_reason), ''), '입금 전 취소') || ')',
        p_delivery_id::text
      );
    end if;
    update public.profiles set points = points + v_refund where id = v_del.user_id;
  end if;

  -- ④ 이 배송에만 묶여 있던 상품을 '보관중' 으로 되돌린다.
  --    다른 배송 건(취소되지 않은)에도 묶인 상품은 건드리지 않는다(중복 복구 방지).
  if v_ids is not null then
    update public.draws d
       set item_status = '보관중'
     where d.id = any(v_ids)
       and d.user_id = v_del.user_id
       and d.item_status = '배송신청'
       and not exists (
         select 1 from public.deliveries o
          where o.id <> p_delivery_id
            and (o.draw_id = d.id or d.id = any(coalesce(o.batch_draw_ids, '{}'::uuid[])))
            and coalesce(o.pay_status, '') <> '입금취소'
            and o.status <> '출고완료'
       );
    get diagnostics v_restored = row_count;
  end if;

  return jsonb_build_object(
    'ok', true, 'id', p_delivery_id,
    'pay_status', '입금취소',
    'refunded_points', v_refund,
    'restored_draws', v_restored
  );
end;
$body$;

revoke all on function public.admin_cancel_delivery_deposit(uuid, text) from public, anon;
grant execute on function public.admin_cancel_delivery_deposit(uuid, text) to authenticated, service_role;

comment on function public.admin_cancel_delivery_deposit(uuid, text) is
  'v4.6.87 관리자 입금 전 취소 — 무통장대기 배송 건을 입금취소로 바꾸고, 사용 포인트를 환불하며, 이 배송에만 묶인 상품을 보관중으로 되돌린다.';


-- ---------------------------------------------------------
-- 설치 확인 (쓰기 없음)
--   select proname, pg_get_function_arguments(oid)
--     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--    where n.nspname = 'public'
--      and proname in ('request_delivery_bank','admin_confirm_delivery_deposit','admin_cancel_delivery_deposit');
--
--   select column_name, data_type
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'deliveries'
--      and column_name like 'pay\_%'
--    order by column_name;
-- ---------------------------------------------------------
