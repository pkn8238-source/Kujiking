-- =====================================================================
-- 쿠지킹 보안 03 (대표 조건 반영판) — 매크로·어뷰징 '탐지 기록 전용' 가드
--  · 2026-12-13 10:1x KST 운영 적용
--  · 원본 03_guards.sql 과의 차이:
--      - 차단(raise exception) 코드 전부 제거 — 어떤 요청도 거부하지 않는다.
--      - 임시정지 확인(kj_security_blocked) 호출 없음.
--      - 임계 도달 시 security_events(soft/hard) 기록만 남긴다.
--  · 정상 이용 영향: 0 (요청을 막지 않으므로 다중뽑기·통털이·동시결제 모두 그대로 동작)
--  · 되돌리기: 04_rollback_detect_only.sql
-- =====================================================================

begin;

-- 1) 뽑기(draws INSERT)
create or replace function public.kj_guard_draw()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ip inet := public.kj_req_ip(); v_n int;
begin
  if new.user_id is not null then
    v_n := public.kj_rate_count('draw:u:'||new.user_id::text, 60);
    if v_n in (201, 401) then
      perform public.kjent_trip_rate('rate_draw_user', v_n, new.board_id, new.user_id, v_ip);
    end if;
  end if;
  if v_ip is not null then
    v_n := public.kj_rate_count('draw:ip:'||host(v_ip), 60);
    if v_n in (401, 801) then
      perform public.kjent_trip_rate('rate_draw_ip', v_n, new.board_id, new.user_id, v_ip);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_draw on public.draws;
create trigger trg_guard_draw before insert on public.draws
  for each row execute function public.kj_guard_draw();

-- 2) 교환코드 사용(exchange_codes UPDATE)
create or replace function public.kj_guard_code_use()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ip inet := public.kj_req_ip(); v_n int;
begin
  if old.used_at is null and new.used_at is not null and new.used_by is not null then
    v_n := public.kj_rate_count('code:u:'||new.used_by::text, 60);
    if v_n in (16, 31) then
      perform public.kjent_trip_rate('rate_code_user', v_n, null, new.used_by, v_ip);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_code_use on public.exchange_codes;
create trigger trg_guard_code_use before update on public.exchange_codes
  for each row execute function public.kj_guard_code_use();

-- 3) 배송 신청(deliveries INSERT)
create or replace function public.kj_guard_delivery()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_ip inet := public.kj_req_ip(); v_n int;
begin
  if new.user_id is not null then
    v_n := public.kj_rate_count('deliv:u:'||new.user_id::text, 60);
    if v_n in (11, 31) then
      perform public.kjent_trip_rate('rate_delivery_user', v_n, new.board_id, new.user_id, v_ip);
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_delivery on public.deliveries;
create trigger trg_guard_delivery before insert on public.deliveries
  for each row execute function public.kj_guard_delivery();

-- 4) 쿠폰 생성(coupons INSERT) — 관리자 지급은 제외
create or replace function public.kj_guard_coupon()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if public.is_admin() then
    return new;
  end if;
  v_n := public.kj_rate_count('coupon:u:'||coalesce(new.user_id::text,'-'), 60);
  if v_n in (61, 121) then
    perform public.kjent_trip_rate('rate_coupon_user', v_n, new.board_id, new.user_id, public.kj_req_ip());
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_coupon on public.coupons;
create trigger trg_guard_coupon before insert on public.coupons
  for each row execute function public.kj_guard_coupon();

-- 5) 임계 도달 기록 헬퍼 (기록만 — 반환값 없음, 예외 없음)
create or replace function public.kjent_trip_rate(
  p_kind text, p_count int, p_board_id uuid, p_user_id uuid, p_ip inet)
returns void language plpgsql security definer set search_path = public as $$
declare v_sev text;
begin
  v_sev := case when p_count >= 400 then 'high' else 'medium' end;
  insert into public.security_events(kind, severity, ip, user_id, path, method, detail)
  values (p_kind||case when p_count >= 400 then '_hard' else '_soft' end,
          v_sev, p_ip, coalesce(p_user_id, auth.uid()),
          current_setting('request.path', true), current_setting('request.method', true),
          jsonb_build_object('count', p_count, 'board_id', p_board_id, 'mode','detect_only'));
  if v_sev = 'high' then
    insert into public.security_flags(user_id, ip, reason, severity, detail)
    values (coalesce(p_user_id, auth.uid()), p_ip, p_kind||'_hard', v_sev,
            jsonb_build_object('count', p_count, 'board_id', p_board_id, 'mode','detect_only'));
  end if;
end $$;
revoke execute on function public.kjent_trip_rate(text, int, uuid, uuid, inet) from public, anon, authenticated;

notify pgrst, 'reload schema';
commit;
