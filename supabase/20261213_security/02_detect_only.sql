-- =====================================================================
-- 쿠지킹 보안 02 (대표 조건 반영판) — 탐지·기록 전용 / 자동정지 없음
--  · 2026-12-13 10:0x KST 운영 적용 (SQL Editor)
--  · 원본 02_security_events.sql 과의 차이:
--      1) security_blocks(자동 임시정지) 테이블·함수를 만들지 않는다.
--      2) kj_security_trip() 은 high/critical 이어도 차단하지 않고
--         security_flags(수동 검토 대기) 1행 + 알림 대기열만 남긴다.
--      3) 요청을 거부(raise)하는 코드 경로가 전혀 없다.
--  · 되돌리기: 04_rollback_detect_only.sql
-- =====================================================================

begin;

-- 1) 보안 이벤트 (append-only, 해시 체인)
create table if not exists public.security_events (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  kind        text not null,
  severity    text not null default 'info' check (severity in ('info','low','medium','high','critical')),
  ip          inet,
  user_id     uuid,
  path        text,
  method      text,
  user_agent  text,
  detail      jsonb not null default '{}'::jsonb,
  prev_hash   text,
  hash        text
);
create index if not exists security_events_at_idx     on public.security_events (at desc);
create index if not exists security_events_user_idx   on public.security_events (user_id, at desc);
create index if not exists security_events_ip_idx     on public.security_events (ip, at desc);
create index if not exists security_events_kind_idx   on public.security_events (kind, at desc);

alter table public.security_events enable row level security;
revoke all on public.security_events from anon, authenticated;
grant select on public.security_events to authenticated;
drop policy if exists security_events_admin_read on public.security_events;
create policy security_events_admin_read on public.security_events
  for select to authenticated using (public.is_admin());

create or replace function public.kj_security_event_chain()
returns trigger language plpgsql security definer set search_path = public, extensions as $$
declare v_prev text;
begin
  perform pg_advisory_xact_lock(918273645);
  select hash into v_prev from public.security_events order by id desc limit 1;
  new.prev_hash := v_prev;
  new.hash := encode(digest(
      coalesce(v_prev,'') || '|' || new.at::text || '|' || new.kind || '|' ||
      coalesce(new.ip::text,'') || '|' || coalesce(new.user_id::text,'') || '|' ||
      coalesce(new.path,'') || '|' || coalesce(new.detail::text,''), 'sha256'), 'hex');
  return new;
end $$;
drop trigger if exists trg_security_event_chain on public.security_events;
create trigger trg_security_event_chain before insert on public.security_events
  for each row execute function public.kj_security_event_chain();

-- 2) 알림 대기열 (텔레그램 worker 가 수집; 미연동이면 그대로 쌓임)
create table if not exists public.security_alerts (
  id         bigserial primary key,
  event_id   bigint references public.security_events(id) on delete cascade,
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  attempts   int not null default 0,
  last_error text
);
create index if not exists security_alerts_pending_idx on public.security_alerts (id) where sent_at is null;
alter table public.security_alerts enable row level security;
revoke all on public.security_alerts from anon, authenticated;
grant select on public.security_alerts to authenticated;
drop policy if exists security_alerts_admin_read on public.security_alerts;
create policy security_alerts_admin_read on public.security_alerts
  for select to authenticated using (public.is_admin());
grant select, insert, update on public.security_alerts to service_role;
grant usage, select on sequence public.security_alerts_id_seq to service_role;

create or replace function public.kj_security_alert_queue()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.severity in ('high','critical') then
    insert into public.security_alerts(event_id) values (new.id);
  end if;
  return new;
end $$;
drop trigger if exists trg_security_alert_queue on public.security_events;
create trigger trg_security_alert_queue after insert on public.security_events
  for each row execute function public.kj_security_alert_queue();

-- 3) 수동 검토 대기 목록 (자동정지 대신 쓰는 기록 테이블 — 어떤 코드도 이걸 보고 요청을 막지 않는다)
create table if not exists public.security_flags (
  id         bigserial primary key,
  user_id    uuid,
  ip         inet,
  reason     text not null,
  severity   text not null default 'high',
  detail     jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  cleared_at timestamptz,
  cleared_by uuid,
  note       text
);
create index if not exists security_flags_open_idx on public.security_flags (created_at desc) where cleared_at is null;
alter table public.security_flags enable row level security;
revoke all on public.security_flags from anon, authenticated;
grant select on public.security_flags to authenticated;
drop policy if exists security_flags_admin_read on public.security_flags;
create policy security_flags_admin_read on public.security_flags
  for select to authenticated using (public.is_admin());
grant insert on public.security_flags to service_role;

-- 4) Rate 카운터
create table if not exists public.security_rate (
  key          text not null,
  window_start timestamptz not null,
  count        int not null default 0,
  primary key (key, window_start)
);
alter table public.security_rate enable row level security;
revoke all on public.security_rate from anon, authenticated;

create or replace function public.kj_rate_count(p_key text, p_window_secs int)
returns int language plpgsql security definer set search_path = public as $$
declare
  v_start timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window_secs) * p_window_secs);
  v_count int;
begin
  insert into public.security_rate(key, window_start, count)
  values (p_key, v_start, 1)
  on conflict (key, window_start) do update set count = public.security_rate.count + 1
  returning count into v_count;
  return v_count;
end $$;
revoke execute on function public.kj_rate_count(text, int) from public, anon, authenticated;

create or replace function public.kj_rate_cleanup(p_hours int default 24)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from public.security_rate where window_start < now() - make_interval(hours => p_hours);
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.kj_rate_cleanup(int) from public, anon, authenticated;
grant execute on function public.kj_rate_cleanup(int) to service_role;

-- 5) 요청 메타
create or replace function public.kj_req_ip()
returns inet language plpgsql stable as $$
declare h jsonb; s text;
begin
  begin h := coalesce(current_setting('request.headers', true)::jsonb, '{}'::jsonb);
  exception when others then return null; end;
  s := coalesce(h->>'x-forwarded-for', h->>'cf-connecting-ip', '');
  s := trim(split_part(s, ',', 1));
  begin return nullif(s,'')::inet; exception when others then return null; end;
end $$;

-- 6) 탐지 기록 전용 (차단 없음)
create or replace function public.kj_security_trip(
  p_kind text, p_severity text default 'high', p_detail jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_ip   inet := public.kj_req_ip();
  v_uid  uuid := auth.uid();
  v_h    jsonb;
begin
  begin v_h := coalesce(current_setting('request.headers', true)::jsonb,'{}'::jsonb);
  exception when others then v_h := '{}'::jsonb; end;

  insert into public.security_events(kind, severity, ip, user_id, path, method, user_agent, detail)
  values (p_kind, p_severity, v_ip, v_uid,
          current_setting('request.path', true),
          current_setting('request.method', true),
          left(coalesce(v_h->>'user-agent',''), 300),
          p_detail);

  if p_severity in ('high','critical') then
    insert into public.security_flags(user_id, ip, reason, severity, detail)
    values (v_uid, v_ip, p_kind, p_severity, p_detail);
  end if;
end $$;
revoke execute on function public.kj_security_trip(text, text, jsonb) from public, anon, authenticated;

-- 7) 허니팟 (미끼 응답 + 기록만)
create table if not exists public.board_seed_backup (
  board_id uuid, seed text, note text
);
alter table public.board_seed_backup enable row level security;
revoke all on public.board_seed_backup from anon, authenticated, service_role;

create or replace function public.admin_seed_export(p_board_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.kj_security_trip('honeypot_seed_export','critical',
    jsonb_build_object('board_id', p_board_id, 'decoy','admin_seed_export'));
  return jsonb_build_object('ok', true, 'boards', '[]'::jsonb);
end $$;
revoke execute on function public.admin_seed_export(uuid) from public;
grant execute on function public.admin_seed_export(uuid) to anon, authenticated;

create or replace function public.debug_board_dump()
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  perform public.kj_security_trip('honeypot_debug_dump','high',
    jsonb_build_object('decoy','debug_board_dump'));
  return jsonb_build_object('ok', true, 'rows', '[]'::jsonb);
end $$;
revoke execute on function public.debug_board_dump() from public;
grant execute on function public.debug_board_dump() to anon, authenticated;

-- 8) 95일 보존 · 일일 체크포인트
create or replace function public.kj_security_retention(p_days int default 95)
returns jsonb language plpgsql security definer set search_path = public as $$
declare e int; a int;
begin
  if coalesce(auth.role(),'') <> 'service_role' and not public.is_admin() then
    raise exception 'service_role 전용입니다.';
  end if;
  delete from public.security_alerts
   where sent_at is not null and sent_at < now() - make_interval(days => p_days);
  get diagnostics a = row_count;
  delete from public.security_events
   where at < now() - make_interval(days => p_days);
  get diagnostics e = row_count;
  return jsonb_build_object('events_deleted', e, 'alerts_deleted', a, 'retention_days', p_days);
end $$;
revoke execute on function public.kj_security_retention(int) from public, anon, authenticated;
grant execute on function public.kj_security_retention(int) to service_role;

create table if not exists public.security_checkpoints (
  day date primary key,
  events int not null,
  last_id bigint,
  last_hash text,
  taken_at timestamptz not null default now()
);
alter table public.security_checkpoints enable row level security;
revoke all on public.security_checkpoints from anon, authenticated;
grant select on public.security_checkpoints to authenticated;
drop policy if exists security_checkpoints_admin_read on public.security_checkpoints;
create policy security_checkpoints_admin_read on public.security_checkpoints
  for select to authenticated using (public.is_admin());

create or replace function public.kj_security_checkpoint()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_last public.security_events%rowtype; v_n int;
begin
  select * into v_last from public.security_events order by id desc limit 1;
  select count(*) into v_n from public.security_events where at::date = current_date;
  insert into public.security_checkpoints(day, events, last_id, last_hash)
  values (current_date, v_n, v_last.id, v_last.hash)
  on conflict (day) do update set events = excluded.events, last_id = excluded.last_id,
                                  last_hash = excluded.last_hash, taken_at = now();
  return jsonb_build_object('day', current_date, 'events', v_n, 'last_id', v_last.id, 'last_hash', v_last.hash);
end $$;
revoke execute on function public.kj_security_checkpoint() from public, anon, authenticated;
grant execute on function public.kj_security_checkpoint() to service_role;

-- 9) 관리자: 검토 대기 플래그 닫기 (차단/해제 개념 아님 — 기록 정리)
create or replace function public.admin_clear_security_flags(p_user_id uuid default null, p_ip inet default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not public.is_admin() then
    raise exception '관리자만 사용할 수 있습니다.';
  end if;
  update public.security_flags
     set cleared_at = now(), cleared_by = auth.uid(), note = coalesce(p_note, note)
   where cleared_at is null
     and (p_user_id is null or user_id = p_user_id)
     and (p_ip is null or ip = p_ip);
  get diagnostics n = row_count;
  insert into public.security_events(kind, severity, user_id, detail)
  values ('admin_clear_flags','info',auth.uid(),
          jsonb_build_object('target_user',p_user_id,'target_ip',p_ip,'rows',n));
  return jsonb_build_object('ok', true, 'cleared', n);
end $$;
revoke execute on function public.admin_clear_security_flags(uuid, inet, text) from public, anon;
grant execute on function public.admin_clear_security_flags(uuid, inet, text) to authenticated, service_role;

notify pgrst, 'reload schema';
commit;
