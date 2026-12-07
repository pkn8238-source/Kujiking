-- =========================================================
-- 쿠지킹 KUJIKING v4.6.84 — 보관 30일 만료 시 자동 포인트 전환
-- ---------------------------------------------------------
-- · 실물 당첨(draws.item_status = '보관중')이 당첨일(created_at)로부터
--   30일이 지나면, 그 등급/상품의 전환 포인트(boards.tiers[].points)를
--   profiles.points 에 적립하고 draws.item_status 를 '포인트전환' 으로 바꾼다.
-- · 배송신청/출고완료/포인트전환/포인트지급 상태는 건드리지 않는다.
--   (조건: item_status = '보관중' 일 때만, UPDATE ... AND item_status='보관중')
-- · 멱등: 같은 draw 를 두 번 전환하지 않는다. 이미 바뀐 행은 UPDATE 0건이라
--   포인트도 두 번 더해지지 않는다. FOR UPDATE SKIP LOCKED 로 동시 실행도 안전.
-- · 포인트 내역: 기존 트리거(kj_point_logs)가 kj_point_ctx 의 사유로 한 줄 남긴다.
-- · 전환 포인트가 0 이하인 상품(예: 전환값 없는 라스트원/0P 카드팩)은
--   포인트로 바꾸지 않고 건너뛴다(no_points) — 관리자 화면에서 확인 후 수동 처리.
-- · 기존 tickets/boards/profiles/kj_payments 의 RLS·GRANT 는 바꾸지 않는다.
--   새 함수 2개의 실행 권한만 서비스롤/관리자로 제한한다.
--
-- 실행: Supabase Dashboard → SQL Editor 에 이 파일 전체를 붙여넣고 Run.
--   여러 번 실행해도 안전(create or replace / drop policy 없음).
-- 되돌리기: 파일 맨 아래 [ROLLBACK] 주석 블록 참고.
-- =========================================================

-- ---------------------------------------------------------
-- [1] 만료 자동 전환 본체 — 서비스롤/크론 전용
--     p_dry_run = true 이면 아무것도 바꾸지 않고 대상만 계산해 돌려준다.
-- ---------------------------------------------------------
create or replace function public.kj_expire_storage_holds(
  p_limit   integer default 200,
  p_dry_run boolean default false
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $body$
declare
  v_limit      integer := greatest(1, least(coalesce(p_limit, 200), 1000));
  r            record;
  v_points     integer;
  v_title      text;
  v_affected   integer;
  v_converted  integer := 0;
  v_skipped    integer := 0;
  v_points_sum bigint  := 0;
  v_targets    integer := 0;
  v_rows       jsonb   := '[]'::jsonb;
begin
  for r in
    select d.id, d.user_id, d.board_id, d.grade, d.tier_label, d.created_at
      from public.draws d
     where d.item_status = '보관중'
       and d.user_id is not null
       and d.created_at <= now() - interval '30 days'
     order by d.created_at asc
     limit v_limit
     for update skip locked
  loop
    v_targets := v_targets + 1;

    select b.title into v_title
      from public.boards b
     where b.id = r.board_id;

    select coalesce((t.tier->>'points')::int, 0) into v_points
      from public.boards b,
           jsonb_array_elements(coalesce(b.tiers, '[]'::jsonb)) as t(tier)
     where b.id = r.board_id
       and upper(coalesce(t.tier->>'grade', '')) = upper(coalesce(r.grade, ''))
     limit 1;
    v_points := coalesce(v_points, 0);

    if v_points <= 0 then
      v_skipped := v_skipped + 1;
      v_rows := v_rows || jsonb_build_object(
        'id', r.id, 'result', 'no_points',
        'grade', r.grade, 'tier', r.tier_label, 'age_days',
        floor(extract(epoch from (now() - r.created_at)) / 86400)::int
      );
      continue;
    end if;

    if p_dry_run then
      v_rows := v_rows || jsonb_build_object(
        'id', r.id, 'result', 'would_convert', 'points', v_points,
        'grade', r.grade, 'tier', r.tier_label, 'user_id', r.user_id,
        'age_days', floor(extract(epoch from (now() - r.created_at)) / 86400)::int
      );
      continue;
    end if;

    /* ① 상태를 먼저 잠그며 바꾼다 — 이미 다른 경로(회원 직접 전환·배송신청)에서
          바뀐 행이면 0건이 되어 포인트를 더하지 않는다(멱등). */
    update public.draws
       set item_status = '포인트전환',
           points      = v_points
     where id = r.id
       and item_status = '보관중';
    get diagnostics v_affected = row_count;

    if v_affected = 1 then
      /* ② 포인트 적립 — 프로필 트리거가 아래 사유 그대로 point_logs 에 남긴다 */
      perform public.kj_point_ctx(
        'convert',
        coalesce(v_title, '쿠지') || ' · ' || coalesce(r.tier_label, '당첨 상품')
          || ' · 보관 30일 만료 자동 전환',
        r.id::text
      );
      update public.profiles
         set points = points + v_points
       where id = r.user_id;

      v_converted  := v_converted + 1;
      v_points_sum := v_points_sum + v_points;
      v_rows := v_rows || jsonb_build_object(
        'id', r.id, 'result', 'converted', 'points', v_points,
        'grade', r.grade, 'tier', r.tier_label, 'user_id', r.user_id
      );
    else
      v_rows := v_rows || jsonb_build_object('id', r.id, 'result', 'skipped_state');
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'days', 30,
    'dry_run', coalesce(p_dry_run, false),
    'targets', v_targets,
    'converted', v_converted,
    'skipped_no_points', v_skipped,
    'points', v_points_sum,
    'items', v_rows,
    'at', now()
  );
end;
$body$;

revoke all on function public.kj_expire_storage_holds(integer, boolean) from public, anon, authenticated;
grant execute on function public.kj_expire_storage_holds(integer, boolean) to service_role;

-- ---------------------------------------------------------
-- [2] 관리자용 실행 래퍼 — 관리자 화면의 [지금 만료 처리] 버튼
--     관리자(is_admin)만 실행할 수 있고, 본체와 같은 규칙으로 동작한다.
-- ---------------------------------------------------------
create or replace function public.admin_expire_storage_holds(
  p_limit integer default 200
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $body$
begin
  if not public.is_admin() then
    raise exception '관리자만 실행할 수 있습니다.';
  end if;
  return public.kj_expire_storage_holds(p_limit, false);
end;
$body$;

revoke all on function public.admin_expire_storage_holds(integer) from public, anon;
grant execute on function public.admin_expire_storage_holds(integer) to authenticated;

-- ---------------------------------------------------------
-- [3] 매시 5분 자동 실행 (pg_cron)
--     · Supabase 프로젝트에 pg_cron 이 있으면 등록한다.
--     · 이미 같은 이름의 작업이 있으면 먼저 지우고 다시 등록(재실행 안전).
--     · pg_cron 이 없는 프로젝트에서는 안내만 남기고 넘어간다
--       (그때는 서버 크론이 같은 RPC 를 호출한다).
-- ---------------------------------------------------------
do $do$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron 확장을 켜지 못했습니다: % (서버 크론으로 대체)', sqlerrm;
  end;

  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin
      perform cron.unschedule(jobid) from cron.job where jobname = 'kj-expire-storage-holds';
    exception when others then
      null;
    end;
    perform cron.schedule(
      'kj-expire-storage-holds',
      '5 * * * *',
      $cron$select public.kj_expire_storage_holds(200, false);$cron$
    );
    raise notice 'pg_cron 등록: kj-expire-storage-holds (매시 5분, UTC 기준 분)';
  else
    raise notice 'pg_cron 없음 — 서버 크론(/home/ubuntu/kujiking-auto-code/storage_expiry_cron.py)을 사용하세요.';
  end if;
end
$do$;

commit;

-- ---------------------------------------------------------
-- 확인용 (실행 후 결과 표)
-- ---------------------------------------------------------
select 'function' as object, proname as name
  from pg_proc
 where proname in ('kj_expire_storage_holds', 'admin_expire_storage_holds')
 order by proname;

select jobname, schedule, active
  from cron.job
 where jobname = 'kj-expire-storage-holds';

select count(*) as expired_now
  from public.draws
 where item_status = '보관중'
   and user_id is not null
   and created_at <= now() - interval '30 days';

-- ---------------------------------------------------------
-- [ROLLBACK] 되돌릴 때 (자동 전환을 멈추고 함수를 지운다)
--   select cron.unschedule('kj-expire-storage-holds');   -- pg_cron 이 있을 때
--   drop function if exists public.admin_expire_storage_holds(integer);
--   drop function if exists public.kj_expire_storage_holds(integer, boolean);
--   (이미 '포인트전환' 으로 바뀐 당첨 건은 draws.item_status/points 를
--    백업 값으로 되돌리고 point_logs 의 해당 적립을 확인해야 한다.)
-- ---------------------------------------------------------
