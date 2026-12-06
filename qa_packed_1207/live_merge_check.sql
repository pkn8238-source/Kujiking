-- v4.6.81 운영 DB 확인용 (스스로 만든 테스트 행만 만지고, 끝나면 지웁니다)
-- 관리자 본인 계정(nowon7607@naver.com)으로 임시 배송 1건을 만들었다가 삭제합니다.
-- 고객 배송·당첨 데이터는 건드리지 않습니다.

-- 1) 테스트 행 만들고 포장 완료로 켜기
insert into public.deliveries (id, user_id, recipient, phone, address, status, packed, packed_at)
values ('11111111-2222-3333-4444-555555555555',
        '9e45dedf-71a2-45d2-831f-30097026d288',
        '포장테스트', '000', '테스트', '요청', true, now());

select '1 켠 뒤' as step, packed, (packed_at is not null) as has_at
  from public.deliveries where id = '11111111-2222-3333-4444-555555555555';

-- 2) 합배송으로 상품이 더해진 상황 (batch_draw_ids 가 늘어남) → 트리거가 체크를 풀어야 함
update public.deliveries
   set batch_draw_ids = array[gen_random_uuid()]
 where id = '11111111-2222-3333-4444-555555555555';

select '2 합배송 담은 뒤' as step, packed, packed_at
  from public.deliveries where id = '11111111-2222-3333-4444-555555555555';

-- 3) 테스트 행 삭제
delete from public.deliveries where id = '11111111-2222-3333-4444-555555555555';

select '3 정리(남은 행 수)' as step, count(*) as left_rows
  from public.deliveries where id = '11111111-2222-3333-4444-555555555555';

-- 4) 트리거·함수 등록 확인
select tgname as trigger_name from pg_trigger
 where tgrelid = 'public.deliveries'::regclass and not tgisinternal;

select proname, pg_get_function_arguments(oid) as args from pg_proc
 where proname in ('admin_set_delivery_packed', 'kj_delivery_unpack_on_merge');
