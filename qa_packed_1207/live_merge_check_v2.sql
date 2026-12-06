-- v4.6.81 운영 DB 확인용 (v2) — 스스로 만든 테스트 행만 만지고, 끝나면 지웁니다.
-- 관리자 본인 계정(nowon7607@naver.com)으로 임시 배송 1건. 고객 데이터는 건드리지 않습니다.
-- 마지막 select 한 번에 결과 3줄이 나오도록 임시 표에 모읍니다.

create temp table if not exists kj_pack_check(step text, packed boolean, packed_at timestamptz) on commit drop;
truncate kj_pack_check;

insert into public.deliveries (id, user_id, recipient, phone, address, status, packed, packed_at)
values ('22222222-3333-4444-5555-666666666666',
        '9e45dedf-71a2-45d2-831f-30097026d288',
        '포장테스트', '000', '테스트', '요청', true, now());

insert into kj_pack_check
select '1 켠 뒤', packed, packed_at from public.deliveries
 where id = '22222222-3333-4444-5555-666666666666';

update public.deliveries
   set batch_draw_ids = array[gen_random_uuid()]
 where id = '22222222-3333-4444-5555-666666666666';

insert into kj_pack_check
select '2 합배송 담은 뒤(자동 해제 기대)', packed, packed_at from public.deliveries
 where id = '22222222-3333-4444-5555-666666666666';

delete from public.deliveries where id = '22222222-3333-4444-5555-666666666666';

insert into kj_pack_check
select '3 테스트 행 남은 수', (count(*) > 0), null from public.deliveries
 where id = '22222222-3333-4444-5555-666666666666';

select step, packed, packed_at from kj_pack_check;
