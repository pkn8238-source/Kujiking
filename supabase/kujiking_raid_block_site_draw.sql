-- =========================================================
-- 쿠지킹(KujiKing) v4.9.4 — ⚔️ 토벌전(raid) 판 '사이트 뽑기' 차단 SQL
-- ---------------------------------------------------------
-- Supabase Dashboard → SQL Editor → New query 에 이 파일 전체를 붙여넣고 RUN 한 번.
-- (여러 번 실행해도 안전 — 같은 함수를 다시 만든다)
--
-- 왜 필요한가
--   토벌전은 번호 1~10번을 **스마트스토어에서 1개씩** 판매하고, 손님은 문자로 받은
--   교환 코드로 '내 번호'만 등록한다. 그런데 사이트의 일반 뽑기 함수(draw_ticket)는
--   판 종류를 가리지 않고 동작해서, 포인트(55,000P)나 뽑기권으로 토벌전 번호를
--   먼저 차지하면 스토어 재고(1개)와 충돌한다.
--
-- 이 SQL 이 하는 일
--   draw_ticket() 래퍼를 그대로 다시 만들면서, 맨 앞에 한 가지 검사만 더한다.
--     · boards.board_mode = 'raid' 인 판은 service_role(워커·서버)과 관리자(public.is_admin())만 통과
--     · 그 외(anon·authenticated 손님)는 예외 메시지로 막는다
--   나머지 동작(완판 전 등급 가림·bonus_points 안내·P상 적립)은 지금 그대로 유지된다.
--
-- 영향 없음
--   · 일반 쿠지 판: board_mode <> 'raid' 라 검사만 지나고 동작은 동일
--   · 토벌전 번호 등록(kj_raid_claim_slot)은 draw_ticket 을 쓰지 않는다 → 그대로 동작
--   · 관리자 테스트 뽑기(admin_raid_test_draw)도 draw_ticket 을 쓰지 않는다 → 그대로 동작
-- =========================================================

do $do$
begin
  if to_regprocedure('public.draw_ticket_core(uuid, integer, uuid, text, boolean)') is null then
    raise notice 'draw_ticket_core 가 없어 래퍼를 건너뜁니다. (스키마 확인 필요)';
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
      v_locked boolean;
      v_reveal timestamptz;
      v_left  integer;
      v_raid  boolean := false;
    begin
      /* ⚔️ v4.9.4 — 토벌전 판은 사이트 뽑기 금지 (스마트스토어 번호 판매와 충돌 방지) */
      select (b.board_mode = 'raid') into v_raid from public.boards b where b.id = p_board_id;
      if coalesce(v_raid, false)
         and coalesce(auth.role(), '') <> 'service_role'
         and not public.is_admin() then
        raise exception '토벌전은 스마트스토어에서 번호를 구매한 뒤 교환 코드로 등록해 주세요.';
      end if;

      select title into v_title from public.boards where id = p_board_id;

      if to_regprocedure('public.kj_point_ctx(text,text,text)') is not null then
        perform public.kj_point_ctx(
          'draw',
          coalesce(v_title, '쿠지') || ' ' || coalesce(p_ticket_no::text, '') || '번 · P상 포인트 적립',
          null
        );
      end if;

      v_res := public.draw_ticket_core(p_board_id, p_ticket_no, p_coupon_id, p_code, p_use_points);

      /* ⚔️ 토벌전 — 완판 공개 전에는 결과를 응답에서 지운다 */
      v_locked := public.kj_raid_locked(p_board_id);
      if v_locked then
        select b.raid_reveal_at into v_reveal from public.boards b where b.id = p_board_id;
        select count(*) into v_left from public.tickets
         where board_id = p_board_id and status = 'available';

        v_res := coalesce(v_res, '{}'::jsonb)
                 - 'grade' - 'tier_label' - 'points' - 'last_one_label'
                 - 'last_one_image' - 'last_one_desc' - 'last_one_won'
                 - 'last_one_winner_name'
              || jsonb_build_object(
                   'grade',        null,
                   'tier_label',   null,
                   'points',       0,
                   'raid_locked',  true,
                   'raid_reveal_at', v_reveal,
                   'remaining',    v_left
                 );
      else
        v_res := coalesce(v_res, '{}'::jsonb) || jsonb_build_object('raid_locked', false);
      end if;

      if p_code is not null and btrim(p_code) <> '' then
        v_code := upper(regexp_replace(p_code, '[^A-Za-z0-9]', '', 'g'));
        select coalesce(ec.bonus_points, 0) into v_bonus
          from public.exchange_codes ec
         where upper(regexp_replace(ec.code, '[^A-Za-z0-9]', '', 'g')) = v_code
           and ec.used_by = auth.uid()
         limit 1;

        if coalesce(v_bonus, 0) > 0 then
          select coalesce(points, 0) into v_bal from public.profiles where id = auth.uid();
          v_res := v_res || jsonb_build_object(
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

-- 확인: 토벌전 판(fc6745a3…)에서 손님 계정으로 뽑기를 시도하면
--   "토벌전은 스마트스토어에서 번호를 구매한 뒤 교환 코드로 등록해 주세요." 가 나오면 정상.
