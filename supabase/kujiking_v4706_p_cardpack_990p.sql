-- =========================================================
-- 쿠지킹 v4.7.6(DB only) — 판1·판2 P상 '치이카와 카드팩 1개' 포인트 전환 990P
-- ---------------------------------------------------------
-- 대상:
--   · 판1 8b3e16ca-ef65-4327-945b-073b64575459 「목마·유령·갸루까지! 스페셜 자체쿠지」 (9,900원 · 550장 · P상 500장)
--   · 판2 e80229ea-afe8-4e7d-b1e2-f3f99ded4d61 「한정선·생일요정·돈펜?! 월드스페셜 자체쿠지」 (9,900원 · 550장 · P상 496장)
--
-- 유저 지시(2026-12-08 15:41 KST): "카드팩교환시 990p하고 해줘"
--   → P상은 지금처럼 실물(치이카와 카드팩 1개)로 보관함에 들어가고,
--     손님이 받지 않고 반환하면 990P로 전환된다.
--
-- · boards.tiers 안 grade='P' 의 points 0 → 990, desc 문구 교체. pointOnly:false 유지.
--   (다른 등급·수량·이미지·라스트원은 손대지 않는다)
-- · boards.manual 의 notes/specs/lineup P상 문구에 '포인트 전환 시 990P' 반영.
-- · draws 는 건드리지 않는다 — 판1은 판매 0장, 판2 P상 10건은 이미 990P 즉시 지급(포인트지급) 상태다.
--
-- 프런트 코드는 고치지 않는다:
--   · 보관함 '포인트 전환 +990P' 버튼: tier.points 를 읽는다(app.js renderStorageRows).
--   · convert_to_points RPC: boards.tiers 의 grade='P' points 를 읽는다 — 등급 예외 없음.
--   · 30일 자동 전환(kj_expire_storage_holds): boards.tiers points 를 읽는다.
--   · pointOnly:false 라 scrubPointCopy() 의 10% 규칙 대상이 아니어서 tiers.points 값이 그대로 쓰인다.
--
-- 적용 이력: 2026-12-08 15:5x KST service_role REST PATCH 로 같은 내용을 실행했다
--   (work/pl990_1208/apply.py, backup_before.json). 재실행해도 결과가 같다(멱등).
-- =========================================================

-- [1] boards.tiers — P상 points 990 · desc
update public.boards b
   set tiers = (
         select jsonb_agg(
                  case when upper(t->>'grade') = 'P'
                       then t || jsonb_build_object('points', 990,
                                                    'desc', '치이카와 카드팩 1개 · 받지 않고 반환하면 990P 전환')
                       else t end
                  order by ord)
           from jsonb_array_elements(b.tiers) with ordinality as e(t, ord)
       )
 where b.id in ('8b3e16ca-ef65-4327-945b-073b64575459', 'e80229ea-afe8-4e7d-b1e2-f3f99ded4d61');

-- [2] boards.manual — P상 안내 3곳
update public.boards
   set manual = jsonb_set(
         jsonb_set(
           jsonb_set(manual, '{notes}', (
             select jsonb_agg(case when n like 'P상은%'
                                   then 'P상은 치이카와 카드팩 1개가 발송되며, 받지 않고 보관함에서 반환하면 990P로 전환할 수 있습니다.'
                                   else n end order by ord)
               from jsonb_array_elements(manual->'notes') with ordinality as e(n, ord))),
           '{lineup}', (
             select jsonb_agg(case when l like 'P상%'
                                   then 'P상 치이카와 카드팩 1개 (포인트 전환 990P)'
                                   else l end order by ord)
               from jsonb_array_elements(manual->'lineup') with ordinality as e(l, ord))),
           '{specs}', (
             select jsonb_agg(case
                       when s->>'k' = '포인트'
                         then s || jsonb_build_object('v', '실물 등급은 보관함에서 포인트로 전환할 수 있습니다 · P상은 치이카와 카드팩 1개(포인트 전환 시 990P)')
                       when s->>'k' = 'P상'
                         then s || jsonb_build_object('v', '치이카와 카드팩 1개 · 포인트 전환 시 990P')
                       else s end order by ord)
               from jsonb_array_elements(manual->'specs') with ordinality as e(s, ord)))
 where id in ('8b3e16ca-ef65-4327-945b-073b64575459', 'e80229ea-afe8-4e7d-b1e2-f3f99ded4d61');

-- ---------------------------------------------------------
-- 확인용
-- ---------------------------------------------------------
select id, jsonb_array_elements(tiers) as p_tier
  from public.boards
 where id in ('8b3e16ca-ef65-4327-945b-073b64575459', 'e80229ea-afe8-4e7d-b1e2-f3f99ded4d61')
   and jsonb_array_elements(tiers)->>'grade' = 'P';

-- ---------------------------------------------------------
-- [ROLLBACK] 2026-12-08 15:5x 이전 상태
--   · P상 points 0 · desc '포인트 대신 치이카와 카드팩 1개 증정'
--   · notes 'P상은 포인트 대신 치이카와 카드팩 1개가 발송됩니다.'
--   · specs 포인트 '실물 등급은 보관함에서 포인트로 전환할 수 있습니다 · P상은 치이카와 카드팩 1개'
--   · specs P상 '치이카와 카드팩 1개'
--   · lineup 마지막 줄 'P상 치이카와 카드팩 1개 (500장)' / '(496장)'
--   원본 행 전체는 work/pl990_1208/backup_before.json 에 있다.
--   update public.boards b
--      set tiers = (select jsonb_agg(case when upper(t->>'grade')='P'
--                                         then t || '{"points":0,"desc":"포인트 대신 치이카와 카드팩 1개 증정"}'::jsonb
--                                         else t end order by ord)
--                     from jsonb_array_elements(b.tiers) with ordinality as e(t, ord))
--    where b.id in ('8b3e16ca-ef65-4327-945b-073b64575459', 'e80229ea-afe8-4e7d-b1e2-f3f99ded4d61');
-- ---------------------------------------------------------
