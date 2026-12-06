-- =========================================================
-- 쿠지킹 KUJIKING — ① 배송 건 '택배 포장 완료' 체크 (packed)
--                    ② 합배송으로 새 상품이 담기면 포장 체크 자동 해제
-- v4.6.81 · 2026-12-07
-- ---------------------------------------------------------
-- 실행 방법
--   1) https://supabase.com/dashboard/project/ptqonefsjhusyuofgius/sql/new
--   2) 이 파일 내용을 통째로 붙여넣고 [Run]
--   3) "Success. No rows returned" 가 나오면 끝 (여러 번 실행해도 안전)
--
-- 요청 (대표 원문)
--   "배송 란에 체크 할수있는거만들어주고 (택배싸놓은거체크용).
--    합배송요청들어오면 체크 풀리게 만들어줘"
--
-- 이 파일이 하는 일 — 테이블은 그대로 두고 컬럼 2개 + 함수 1개 + 트리거 1개만 더한다
--   ① deliveries.packed / packed_at  : 관리자 '배송·출고' 탭의 포장 완료 체크 상태
--   ② public.admin_set_delivery_packed(uuid, boolean)
--        · 관리자(is_admin())만 실행 가능. 그 한 건의 packed·packed_at 만 바꾼다.
--        · deliveries 테이블에 UPDATE 권한을 새로 주지 않는다(기존 GRANT/RLS 그대로).
--   ③ 트리거 deliveries_unpack_on_merge
--        · 한 배송 건의 batch_draw_ids(합배송 묶음)에 상품이 '더해지면'
--          packed = false, packed_at = null 로 되돌린다.
--        · 회원이 request_delivery_merge(합배송 담기)를 부르면 이 트리거가 자동으로 돈다.
--          (포장해 둔 상자를 다시 열어 새 인형을 넣어야 하므로 체크가 풀려야 함)
--
-- 건드리지 않는 것
--   · tickets / boards / profiles / kj_payments 의 GRANT·RLS — 이 파일은 손대지 않는다.
--   · 기존 request_delivery / request_batch_delivery / request_delivery_merge 함수 본문 — 그대로 둔다.
--   · 기존 배송 행의 값 — 새 컬럼 기본값(false)만 붙고 나머지는 바뀌지 않는다.
--
-- 되돌리기 (필요할 때만, 한 트랜잭션)
--   begin;
--     drop trigger if exists deliveries_unpack_on_merge on public.deliveries;
--     drop function if exists public.kj_delivery_unpack_on_merge();
--     drop function if exists public.admin_set_delivery_packed(uuid, boolean);
--     alter table public.deliveries drop column if exists packed_at;
--     alter table public.deliveries drop column if exists packed;
--   commit;
--   (프런트는 packed 컬럼이 없어도 예전처럼 동작한다 — mapDelivery 가 !!d.packed 로 읽는다)
-- =========================================================


-- ---------------------------------------------------------
-- ① 컬럼
-- ---------------------------------------------------------
alter table public.deliveries
  add column if not exists packed    boolean not null default false,
  add column if not exists packed_at timestamptz;

comment on column public.deliveries.packed is
  'v4.6.81 관리자 배송·출고 탭의 ''택배 포장 완료'' 체크. 합배송으로 상품이 더해지면 자동으로 false.';
comment on column public.deliveries.packed_at is
  'v4.6.81 포장 완료로 체크한 시각(해제하면 null).';


-- ---------------------------------------------------------
-- ② 관리자 체크/해제 함수 — 관리자만, 그 한 건만
-- ---------------------------------------------------------
create or replace function public.admin_set_delivery_packed(
  p_delivery_id uuid,
  p_packed boolean
) returns jsonb
language plpgsql security definer set search_path = public, extensions
as $$
declare
  v_del public.deliveries%rowtype;
  v_on  boolean := coalesce(p_packed, false);
  v_at  timestamptz;
begin
  if not public.is_admin() then raise exception '관리자만 사용할 수 있습니다.'; end if;
  if p_delivery_id is null then raise exception '배송 건을 찾을 수 없습니다.'; end if;

  select * into v_del from public.deliveries where id = p_delivery_id for update;
  if not found then raise exception '배송 건을 찾을 수 없습니다.'; end if;

  -- 이미 켜 둔 시각은 그대로 둔다(두 번 눌러도 시각이 밀리지 않게)
  v_at := case when v_on then coalesce(v_del.packed_at, now()) else null end;

  update public.deliveries
     set packed = v_on,
         packed_at = v_at
   where id = p_delivery_id;

  return jsonb_build_object(
    'id', p_delivery_id,
    'packed', v_on,
    'packed_at', v_at,
    'status', v_del.status
  );
end;
$$;

revoke all on function public.admin_set_delivery_packed(uuid, boolean) from public;
revoke all on function public.admin_set_delivery_packed(uuid, boolean) from anon;
grant execute on function public.admin_set_delivery_packed(uuid, boolean) to authenticated;

comment on function public.admin_set_delivery_packed(uuid, boolean) is
  'v4.6.81 관리자 배송 건의 택배 포장 완료 체크를 켜고 끈다(관리자 전용).';


-- ---------------------------------------------------------
-- ③ 합배송으로 상품이 더해지면 포장 체크 자동 해제 (트리거)
--    · request_delivery_merge 가 batch_draw_ids 를 늘리면 자동으로 돈다.
--    · 묶음이 줄거나 같아지는 UPDATE(관리자 정리 등)에는 손대지 않는다.
-- ---------------------------------------------------------
create or replace function public.kj_delivery_unpack_on_merge()
returns trigger
language plpgsql
as $$
declare
  v_old_n integer := coalesce(array_length(old.batch_draw_ids, 1), 0);
  v_new_n integer := coalesce(array_length(new.batch_draw_ids, 1), 0);
begin
  if new.packed and v_new_n > v_old_n then
    new.packed := false;
    new.packed_at := null;
  end if;
  return new;
end;
$$;

revoke all on function public.kj_delivery_unpack_on_merge() from public;
revoke all on function public.kj_delivery_unpack_on_merge() from anon;
revoke all on function public.kj_delivery_unpack_on_merge() from authenticated;

drop trigger if exists deliveries_unpack_on_merge on public.deliveries;
create trigger deliveries_unpack_on_merge
  before update of batch_draw_ids on public.deliveries
  for each row
  execute function public.kj_delivery_unpack_on_merge();


-- ---------------------------------------------------------
-- 확인용 (쓰기 없음)
--   select column_name, data_type, column_default
--     from information_schema.columns
--    where table_schema = 'public' and table_name = 'deliveries'
--      and column_name in ('packed','packed_at');
--
--   select tgname from pg_trigger
--    where tgrelid = 'public.deliveries'::regclass and not tgisinternal;
--
--   select proname, pg_get_function_arguments(oid) from pg_proc
--    where proname in ('admin_set_delivery_packed','kj_delivery_unpack_on_merge');
-- ---------------------------------------------------------
