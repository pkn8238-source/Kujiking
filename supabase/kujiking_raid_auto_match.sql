-- ============================================================
-- 쿠지킹 ⚔️ 10구 토벌전 — 네이버 스토어 주문 → 휴대폰 번호 자동 매칭
-- (2026-12-10 · v4.9.2-raid-auto-match · 단독 마이그레이션)
-- ------------------------------------------------------------
-- 먼저 확인: `raid_open_ready.sql`(5분 오픈·오픈 준비완료)이 이미 적용된 DB에서 1회 Run.
--   (아래 [0]에서 적용 여부를 먼저 검사하고, 안 되어 있으면 아무 것도 바꾸지 않고 멈춥니다)
--
-- 이 파일이 바꾸는 것 — 함수 **하나**뿐
--   RPC `kj_raid_sell_slot` (가비아 워커가 service_role 로 호출)
--   · 주문자 휴대폰(숫자만)이 public.profiles.phone(숫자만)과 **정확히 1명** 일치하면
--     그 회원에게 즉시 귀속한다(자동 매칭).
--       - tickets.buyer_id = 그 회원, tickets.buyer_phone = 주문 번호
--       - exchange_codes : 같은 번호(slot_n)의 미사용 코드가 있으면 used_at=now()/used_by=그 회원으로 소진
--       - draws : 보관함 봉인 카드 1건 자동 생성 (kj_raid_claim_slot 과 같은 규칙·같은 P상 포인트)
--       - 응답에 "auto_matched": true, "matched_user_id": <uuid>, "draw_created": true 추가
--   · 일치 회원이 0명 / 2명 이상(번호 중복) / 번호 없음 → **자동 귀속하지 않는다**
--     (예전 그대로: 손님이 문자로 받은 교환코드를 홈페이지에 입력해 등록)
--       - 응답에 "auto_matched": false, "auto_match": "no_profile" | "duplicate_phone" | "no_phone" | "phone_short"
--
-- 안전 원칙
--   · 테이블·데이터·RLS·다른 함수는 한 줄도 건드리지 않는다(create or replace function 1개 + 권한 재확인).
--   · service_role 전용 권한 유지 — anon/authenticated 는 실행할 수 없다(오매칭·번호 조회 악용 차단).
--   · 응답 JSON 에는 등급·등급명·포인트가 들어가지 않는다(오픈 전 등급 봉인 유지).
--   · 오픈 전 봉인은 기존 조회 경로가 그대로 담당한다:
--       my_draws_safe(내 보관함) · board_sold_rows(번호판) 가 kj_raid_locked 동안 grade/tier_label/points 를 NULL/0.
--   · 취소는 기존 `kj_raid_cancel_slot` 이 그대로 원복한다(티켓 번호·buyer_id·buyer_phone 초기화,
--     draws 삭제 + P상 포인트 회수, 코드 used_at 무효화, 5분 타이머 해제). 자동 매칭도 같은 표를 쓰므로 동일하게 원복된다.
--
-- 실행: Supabase Dashboard → SQL Editor → New query → 전체 붙여넣고 Run
-- 되돌리기(자동 매칭만 끄기): raid_open_ready.sql 의 [6] kj_raid_sell_slot 블록을 다시 Run
-- ============================================================

begin;

-- ------------------------------------------------------------
-- [0] 사전 검사 — raid_open_ready.sql 이 적용된 DB인지 (아니면 여기서 중단, 변경 없음)
-- ------------------------------------------------------------
do $pre$
begin
  if to_regprocedure('public.kj_raid_sell_slot(uuid, integer, text, text, text)') is null
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'tickets'
                       and column_name = 'buyer_phone')
     or not exists (select 1 from information_schema.columns
                     where table_schema = 'public' and table_name = 'exchange_codes'
                       and column_name = 'slot_n')
     or to_regprocedure('public.kj_raid_claim_slot(uuid, text)') is null then
    raise exception '[중단] raid_open_ready.sql(5분 오픈·오픈 준비완료 마이그레이션)을 먼저 Run 해 주세요. 이 파일은 아무 것도 바꾸지 않았습니다.';
  end if;
end
$pre$;

-- ------------------------------------------------------------
-- [1] kj_raid_sell_slot — 자동 매칭 추가 (이 파일의 본체)
--     · 지금 동작(번호 점유·등급 봉인·완판 타이머)은 그대로 두고 '귀속'만 더한다.
--     · 프로필 조회는 숫자만 남긴 번호로 비교한다(010-1234-5678 / 01012345678 모두 동일 취급).
--     · 중복 번호(같은 번호 프로필 2명 이상)는 절대 임의로 고르지 않는다 → 코드 발급 경로로.
-- ------------------------------------------------------------
create or replace function public.kj_raid_sell_slot(
  p_board_id uuid,
  p_n        integer,
  p_name     text default null,
  p_phone    text default null,
  p_order_no text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_board    public.boards%rowtype;
  v_ticket   public.tickets%rowtype;
  v_phone    text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
  v_uid      uuid;                       -- 자동 매칭된 회원(정확히 1명일 때만)
  v_hits     integer := 0;               -- 같은 번호 프로필 수
  v_match    text := 'no_phone';         -- ok / no_phone / phone_short / no_profile / duplicate_phone
  v_grade    text;
  v_tier     jsonb;
  v_points   integer := 0;
  v_status   text := '보관중';
  v_is_point boolean := false;
  v_new_draw boolean := false;
  v_left     integer := 0;
begin
  select * into v_board from public.boards where id = p_board_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'board_not_found');
  end if;
  if v_board.board_mode <> 'raid' then
    return jsonb_build_object('ok', false, 'reason', 'not_raid');
  end if;
  if v_board.status = 'closed' then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;

  select * into v_ticket from public.tickets
   where board_id = p_board_id and n = p_n for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_ticket');
  end if;
  if v_ticket.status = 'sold' then
    return jsonb_build_object('ok', false, 'reason', 'taken',
                              'buyer_name', v_ticket.buyer_name, 'n', p_n);
  end if;

  /* 주문자 번호로 가입 회원 찾기 — 정확히 1명일 때만 자동 귀속(중복이면 건너뛴다) */
  if v_phone is null then
    v_match := 'no_phone';
  elsif length(v_phone) not between 10 and 11 then
    v_match := 'phone_short';
  else
    select count(*) into v_hits
      from public.profiles p
     where regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') = v_phone;

    if v_hits = 1 then
      select p.id into v_uid
        from public.profiles p
       where regexp_replace(coalesce(p.phone, ''), '\D', '', 'g') = v_phone
       limit 1;
      v_match := case when v_uid is null then 'no_profile' else 'ok' end;
    elsif v_hits > 1 then
      v_uid := null;
      v_match := 'duplicate_phone';
    else
      v_match := 'no_profile';
    end if;
  end if;

  v_grade := public.ticket_grade(v_board.seed, v_board.ticket_count, v_board.tiers, p_n);

  update public.tickets
     set status      = 'sold',
         buyer_id    = v_uid,
         buyer_name  = public.mask_name(coalesce(nullif(btrim(p_name), ''), '손님')),
         buyer_phone = v_phone,
         grade       = v_grade,
         drawn_at    = now()
   where id = v_ticket.id;

  select count(*) into v_left from public.tickets
   where board_id = p_board_id and status = 'available';

  /* 자동 매칭된 경우 — 코드 소진 + 보관함 봉인 카드 (kj_raid_claim_slot 과 같은 규칙) */
  if v_uid is not null then

    /* (1) 이 번호의 미사용 코드가 이미 있으면 지금 소진한다(워커가 코드를 먼저 만든 재시도 대비) */
    update public.exchange_codes
       set used_at = now(),
           used_by = v_uid,
           used_n  = 1
     where board_id = p_board_id
       and slot_n = p_n
       and used_at is null;

    /* (2) 보관함 카드 1건 — 이미 이 번호 기록이 있으면 만들지 않는다(중복 지급 방지) */
    if not exists (select 1 from public.draws d
                    where d.board_id = p_board_id and d.n = p_n) then

      select t.tier into v_tier
        from jsonb_array_elements(v_board.tiers) with ordinality as t(tier, ord)
       where t.tier->>'grade' = v_grade
       limit 1;

      v_is_point := coalesce((v_tier->>'pointOnly')::boolean, false)
                    or coalesce((v_tier->>'points_awarded')::int, 0) > 0;
      if v_is_point then
        v_points := coalesce((v_tier->>'points_awarded')::int, 0);
        if v_points <= 0 then
          v_points := coalesce((v_tier->>'points')::int, 0);
        end if;
        v_status := '포인트지급';
      else
        v_points := 0;
        v_status := '보관중';
      end if;

      insert into public.draws (id, user_id, board_id, n, grade, tier_label, points, item_status, source, is_last, is_last_one)
      values (gen_random_uuid(), v_uid, p_board_id, p_n, v_grade, v_tier->>'label',
              v_points, v_status, 'code', (v_left = 0), false);
      v_new_draw := true;

      if v_points > 0 then
        update public.profiles
           set points = coalesce(points, 0) + v_points
         where id = v_uid;
      end if;
    end if;
  end if;

  return jsonb_build_object(
    'ok', true,
    'n', p_n,
    'matched', (v_uid is not null),
    'auto_matched', (v_uid is not null),
    'matched_user_id', v_uid,
    'auto_match', v_match,
    'draw_created', v_new_draw,
    'remaining', v_left,
    'sold_out', (v_left = 0),
    'open_at', (select raid_reveal_at from public.boards where id = p_board_id),
    'order_no', coalesce(p_order_no, '')
  );
end;
$$;

-- 권한: 워커(service_role) 전용. 손님·비로그인은 실행 불가(오매칭·번호 대조 악용 차단)
revoke all on function public.kj_raid_sell_slot(uuid, integer, text, text, text) from public, anon, authenticated;
grant execute on function public.kj_raid_sell_slot(uuid, integer, text, text, text) to service_role;

comment on function public.kj_raid_sell_slot(uuid, integer, text, text, text) is
  '토벌전 — 스토어 주문 번호 점유 + 주문자 휴대폰이 프로필과 정확히 1명 일치하면 그 회원에게 자동 귀속(코드 소진·draws 자동 생성). service_role 전용.';

-- ------------------------------------------------------------
-- [2] 확인 (쓰기 없음) — security_definer=t · service_only_ok=t · anon_blocked=f · sell_funcs=1 이면 정상
-- ------------------------------------------------------------
select
  (select prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'kj_raid_sell_slot'
    group by prosecdef limit 1)                                                       as security_definer,
  (select has_function_privilege('service_role',
            'public.kj_raid_sell_slot(uuid,integer,text,text,text)', 'execute'))       as service_only_ok,
  (select has_function_privilege('anon',
            'public.kj_raid_sell_slot(uuid,integer,text,text,text)', 'execute'))       as anon_blocked,
  (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'kj_raid_sell_slot')                    as sell_funcs;

commit;

notify pgrst, 'reload schema';

-- ============================================================
-- 롤백 (자동 매칭만 끄기 — raid_open_ready.sql 의 [6] 블록을 다시 Run 해도 같은 결과)
-- ------------------------------------------------------------
-- drop function if exists public.kj_raid_sell_slot(uuid, integer, text, text, text);
-- → 그 다음 raid_open_ready.sql 을 다시 Run 하면 자동 매칭 없는 원래 함수로 돌아갑니다.
-- ============================================================
