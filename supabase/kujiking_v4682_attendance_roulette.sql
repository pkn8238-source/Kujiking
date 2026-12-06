-- ============================================================
-- 쿠지킹(KujiKing) — 매일 출석체크 확률형 룰렛 (v4.6.82)
-- 2026-12-07 · 박 기남 님 확정 사양
--   "500P 5% · 400P 10% · 300P 10% · 200P 25% · 100P 30% · 한번더 20%"
--   1일 1회(KST 자정 초기화) · 로그인 회원 전용 · 한번더는 그날 1회 추가
-- ------------------------------------------------------------
-- 실행 방법
--   1) Supabase Dashboard → 쿠지킹 프로젝트(ptqonefsjhusyuofgius) → SQL Editor
--   2) 이 파일 **전체**를 붙여넣고 [Run] 한 번
--   3) 맨 아래 확인 표 3개(테이블·함수·정책)가 보이면 끝
--
--   · 여러 번 실행해도 안전합니다(멱등). 테이블·함수·정책을 덮어쓸 뿐입니다.
--   · 전체가 한 트랜잭션입니다 — 중간에 하나라도 실패하면 전부 원래대로 돌아갑니다.
--   · **기존 tickets · boards · profiles · kj_payments · exchange_codes 의
--     RLS·GRANT·정책은 한 줄도 건드리지 않습니다.** 새 객체만 만듭니다.
--     (profiles.points 는 이 함수 안에서만, 서버 권한으로 더합니다)
--
-- 이 파일이 하는 일
--   [1] public.attendance_spins — 출석 룰렛 기록 (회원당 하루 최대 6칸)
--       · unique(user_id, spin_date, seq) 로 같은 회차 중복 기록 차단
--       · partial unique index 로 '포인트 당첨'은 하루 1번만 (DB 차원 보증)
--   [2] public.kj_attendance_pick(allow_again) — 서버 난수 추첨기 (내부용)
--       · allow_again=true  : 500P 5% / 400P 10% / 300P 10% / 200P 25% / 100P 30% / 한번더 20%
--       · allow_again=false : 한번더 제외, 포인트 칸만(확률을 100%로 재정규화)
--   [3] public.spin_attendance_roulette() — 회원이 부르는 추첨 RPC
--       · 로그인 확인 → 같은 회원·같은 날짜 advisory lock(동시 요청 직렬화)
--       · 오늘 이미 '포인트' 당첨이면 거절(already), 6회차까지 왔으면 거절(limit)
--       · 한번더 연속은 최대 5회(총 6회) — 6회차는 포인트 칸에서만 추첨(어뷰징·지연 방지)
--       · 포인트 당첨은 profiles.points 즉시 적립 + point_logs 에
--         사유 '출석 룰렛 당첨 NNNP' 기록(kj_point_ctx → kj_point_logs 트리거)
--   [4] public.get_attendance_status() — 오늘 상태·오늘 기록·이번 달 합계·최근 내역
--   [5] RLS·GRANT — authenticated 는 자기 기록 SELECT 와 RPC 실행만. 쓰기 권한 없음.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- [1] 출석 룰렛 기록 테이블
-- ------------------------------------------------------------
create table if not exists public.attendance_spins (
  id          bigserial primary key,
  user_id     uuid not null references public.profiles(id) on delete cascade,
  spin_date   date not null,                                   -- KST 날짜
  seq         integer not null check (seq between 1 and 6),    -- 그날 몇 번째 시도인지
  prize_kind  text not null check (prize_kind in ('points', 'again')),
  points      integer not null default 0 check (points >= 0 and points <= 500),
  segment     integer not null check (segment between 0 and 5),-- 룰렛 칸 번호(0=500P … 5=한번더)
  created_at  timestamptz not null default clock_timestamp(),
  unique (user_id, spin_date, seq)
);

comment on table  public.attendance_spins is '매일 출석체크 확률형 룰렛 기록 (회원당 하루 최대 6칸 · 한번더 포함)';
comment on column public.attendance_spins.spin_date is '한국 시간(Asia/Seoul) 기준 날짜 — 매일 00시 초기화';
comment on column public.attendance_spins.seq is '그날 몇 번째 시도인지 (1=첫 출석, 2~6=한번더로 얻은 추가 기회)';
comment on column public.attendance_spins.prize_kind is 'points=포인트 당첨 / again=한번더';
comment on column public.attendance_spins.points is '지급한 포인트 (한번더면 0)';
comment on column public.attendance_spins.segment is '룰렛 칸 번호 0:500P 1:400P 2:300P 3:200P 4:100P 5:한번더';

create index if not exists attendance_spins_user_date_idx
  on public.attendance_spins (user_id, spin_date desc, seq);
create index if not exists attendance_spins_date_idx
  on public.attendance_spins (spin_date desc);

-- '포인트 당첨'은 회원당 하루 한 번만 — 규칙이 코드에서 어긋나도 DB가 막는다
create unique index if not exists attendance_spins_one_points_per_day
  on public.attendance_spins (user_id, spin_date)
  where prize_kind = 'points';

-- ------------------------------------------------------------
-- [2] 서버 난수 추첨기 (내부용 · 회원이 직접 부를 수 없음)
-- ------------------------------------------------------------
create or replace function public.kj_attendance_pick(p_allow_again boolean default true)
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  r double precision := random() * 100;
begin
  if coalesce(p_allow_again, true) then
    -- 확정 확률: 합계 정확히 100%
    if r < 5 then
      return jsonb_build_object('segment', 0, 'kind', 'points', 'points', 500);
    elsif r < 15 then
      return jsonb_build_object('segment', 1, 'kind', 'points', 'points', 400);
    elsif r < 25 then
      return jsonb_build_object('segment', 2, 'kind', 'points', 'points', 300);
    elsif r < 50 then
      return jsonb_build_object('segment', 3, 'kind', 'points', 'points', 200);
    elsif r < 80 then
      return jsonb_build_object('segment', 4, 'kind', 'points', 'points', 100);
    else
      return jsonb_build_object('segment', 5, 'kind', 'again', 'points', 0);
    end if;
  end if;

  -- 한번더 제외(6회차) — 포인트 칸 5%·10%·10%·25%·30% 를 합 80%로 나눠 100%로 재정규화
  --   500P 6.25% / 400P 12.5% / 300P 18.75% / 200P 31.25% / 100P 31.25%
  if r < 6.25 then
    return jsonb_build_object('segment', 0, 'kind', 'points', 'points', 500);
  elsif r < 18.75 then
    return jsonb_build_object('segment', 1, 'kind', 'points', 'points', 400);
  elsif r < 37.5 then
    return jsonb_build_object('segment', 2, 'kind', 'points', 'points', 300);
  elsif r < 68.75 then
    return jsonb_build_object('segment', 3, 'kind', 'points', 'points', 200);
  else
    return jsonb_build_object('segment', 4, 'kind', 'points', 'points', 100);
  end if;
end;
$$;

comment on function public.kj_attendance_pick(boolean) is
  '출석 룰렛 서버 추첨기 (v4.6.82) — 회원 직접 호출 금지, spin_attendance_roulette 안에서만 사용';

-- ------------------------------------------------------------
-- [3] 출석 상태 (오늘 상태 · 오늘 기록 · 이번 달 합계 · 최근 내역)
-- ------------------------------------------------------------
create or replace function public.get_attendance_status()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid    uuid := auth.uid();
  v_today  date := (now() at time zone 'Asia/Seoul')::date;
  v_month  date := date_trunc('month', (now() at time zone 'Asia/Seoul')::date)::date;
  v_cnt    integer := 0;
  v_last   text;
  v_bal    integer := 0;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'reason', 'login');
  end if;

  select count(*) into v_cnt
    from public.attendance_spins
   where user_id = v_uid and spin_date = v_today;

  select prize_kind into v_last
    from public.attendance_spins
   where user_id = v_uid and spin_date = v_today
   order by seq desc
   limit 1;

  select coalesce(points, 0) into v_bal
    from public.profiles where id = v_uid;

  return jsonb_build_object(
    'ok', true,
    'today', v_today,
    'serverNow', now(),
    'nextResetAt', ((v_today + 1)::timestamp at time zone 'Asia/Seoul'),
    'maxSpins', 6,
    'spinsToday', v_cnt,
    'lastKind', coalesce(v_last, ''),
    'canSpin', (v_cnt = 0 or (v_cnt < 6 and v_last = 'again')),
    'pointsBalance', v_bal,
    'todaySpins', (
      select coalesce(jsonb_agg(jsonb_build_object(
               'seq', seq, 'kind', prize_kind, 'points', points, 'segment', segment, 'at', created_at
             ) order by seq), '[]'::jsonb)
        from public.attendance_spins
       where user_id = v_uid and spin_date = v_today
    ),
    'monthCount', (
      select count(*) from public.attendance_spins
       where user_id = v_uid and spin_date >= v_month
    ),
    'monthPoints', (
      select coalesce(sum(points), 0) from public.attendance_spins
       where user_id = v_uid and spin_date >= v_month
    ),
    'recent', (
      select coalesce(jsonb_agg(x.r order by x.at_ts desc), '[]'::jsonb)
        from (
          select jsonb_build_object(
                   'date', spin_date, 'seq', seq, 'kind', prize_kind, 'points', points, 'at', created_at
                 ) as r,
                 created_at as at_ts
            from public.attendance_spins
           where user_id = v_uid
           order by created_at desc
           limit 12
        ) x
    )
  );
end;
$$;

comment on function public.get_attendance_status() is
  '출석체크 오늘 상태·기록·이번 달 합계·최근 내역 (v4.6.82, 로그인 회원 본인만)';

-- ------------------------------------------------------------
-- [4] 출석 룰렛 돌리기 (추첨 + 포인트 적립을 서버에서 한 번에)
-- ------------------------------------------------------------
create or replace function public.spin_attendance_roulette()
returns jsonb
language plpgsql
volatile
security definer
set search_path = public, extensions
as $$
declare
  v_uid         uuid := auth.uid();
  v_today       date := (now() at time zone 'Asia/Seoul')::date;
  v_cnt         integer := 0;
  v_last        text;
  v_last_at     timestamptz;
  v_seq         integer;
  v_allow_again boolean;
  v_pick        jsonb;
  v_kind        text;
  v_points      integer := 0;
  v_seg         integer := 5;
  v_bal         integer := 0;
  v_base        jsonb;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'allowed', false, 'reason', 'login');
  end if;

  -- 같은 회원의 동시 요청(더블 탭·스크립트 연타)을 한 줄로 세운다
  perform pg_advisory_xact_lock(hashtextextended('kujiking.attendance:' || v_uid::text || ':' || v_today::text, 0));

  if not exists (select 1 from public.profiles where id = v_uid) then
    return jsonb_build_object('ok', false, 'allowed', false, 'reason', 'profile');
  end if;

  select count(*) into v_cnt
    from public.attendance_spins
   where user_id = v_uid and spin_date = v_today;

  select prize_kind, created_at into v_last, v_last_at
    from public.attendance_spins
   where user_id = v_uid and spin_date = v_today
   order by seq desc
   limit 1;

  v_base := public.get_attendance_status();

  -- 오늘 이미 포인트 당첨 → 끝
  if v_cnt > 0 and (v_last is null or v_last is distinct from 'again') then
    return v_base || jsonb_build_object('ok', false, 'allowed', false, 'reason', 'already');
  end if;

  -- 한번더 연속 5회(총 6회) 초과 → 끝
  if v_cnt >= 6 then
    return v_base || jsonb_build_object('ok', false, 'allowed', false, 'reason', 'limit');
  end if;

  -- 너무 빠른 연타(1초 이내)는 한 번 쉬게 한다
  if v_last_at is not null and now() - v_last_at < interval '1 second' then
    return v_base || jsonb_build_object('ok', false, 'allowed', false, 'reason', 'too_fast');
  end if;

  v_seq := v_cnt + 1;
  -- 6회차(마지막 기회)는 '한번더'가 나와도 쓸 수 없으므로 포인트 칸에서만 추첨
  v_allow_again := v_seq < 6;

  v_pick   := public.kj_attendance_pick(v_allow_again);
  v_kind   := coalesce(v_pick->>'kind', 'points');
  v_points := coalesce((v_pick->>'points')::integer, 0);
  v_seg    := coalesce((v_pick->>'segment')::integer, 5);

  if v_kind = 'again' then
    v_points := 0;
    v_seg := 5;
  elsif v_points <= 0 then
    v_kind := 'points';
    v_points := 100;
    v_seg := 4;
  end if;

  insert into public.attendance_spins (user_id, spin_date, seq, prize_kind, points, segment)
  values (v_uid, v_today, v_seq, v_kind, v_points, v_seg);

  if v_kind = 'points' then
    -- 포인트 내역 사유 (v4.4.47 point_logs 트리거가 이 문맥을 그대로 기록한다)
    if to_regprocedure('public.kj_point_ctx(text,text,text)') is not null then
      perform public.kj_point_ctx('attendance', '출석 룰렛 당첨 ' || v_points || 'P', null);
    end if;
    update public.profiles
       set points = coalesce(points, 0) + v_points
     where id = v_uid
    returning points into v_bal;
  else
    select coalesce(points, 0) into v_bal from public.profiles where id = v_uid;
  end if;

  return public.get_attendance_status() || jsonb_build_object(
    'ok', true,
    'allowed', true,
    'kind', v_kind,
    'points', v_points,
    'segment', v_seg,
    'seq', v_seq,
    'pointsBalance', coalesce(v_bal, 0)
  );
end;
$$;

comment on function public.spin_attendance_roulette() is
  '매일 출석체크 룰렛 1회 추첨 + 포인트 즉시 적립 (v4.6.82, 서버 난수 · 1일 1회 · 한번더 최대 5회)';

-- ------------------------------------------------------------
-- [5] 권한 · RLS — 최소 권한
--    · 회원(authenticated): 자기 기록 SELECT + RPC 2개 실행만
--    · 쓰기(INSERT/UPDATE/DELETE) 권한은 아무에게도 주지 않는다 → RPC(서버)만 기록
-- ------------------------------------------------------------
alter table public.attendance_spins enable row level security;

drop policy if exists attendance_spins_select on public.attendance_spins;
create policy attendance_spins_select on public.attendance_spins
  for select using (auth.uid() = user_id);

revoke all on public.attendance_spins from public, anon, authenticated;
grant select on public.attendance_spins to authenticated;
grant all on public.attendance_spins to service_role;
grant usage, select on sequence public.attendance_spins_id_seq to service_role;

revoke all on function public.spin_attendance_roulette() from public, anon;
grant execute on function public.spin_attendance_roulette() to authenticated;

revoke all on function public.get_attendance_status() from public, anon;
grant execute on function public.get_attendance_status() to authenticated;

revoke all on function public.kj_attendance_pick(boolean) from public, anon, authenticated;
grant execute on function public.kj_attendance_pick(boolean) to service_role;

commit;

-- ============================================================
-- 확인용 (바꾸는 SQL 아님 — 실행하면 아래 표가 보입니다)
-- ============================================================
select 'attendance_spins' as object, count(*) as rows from public.attendance_spins;

select p.proname as function,
       pg_get_function_identity_arguments(p.oid) as args,
       p.prosecdef as security_definer
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname in ('spin_attendance_roulette', 'get_attendance_status', 'kj_attendance_pick')
 order by p.proname;

select policyname as policy, cmd, roles::text
  from pg_policies
 where schemaname = 'public' and tablename = 'attendance_spins';
