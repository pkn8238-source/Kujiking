-- =========================================================
-- 쿠지킹 v4.6.15 — 회원 아바타 16종(4×4) + tickets 보안 잠금
-- ---------------------------------------------------------
-- 실행: Supabase Dashboard → SQL Editor 에 각 블록을 통째로 붙여넣고 Run.
--   [A] 아바타 (profiles.avatar_id · tickets.buyer_avatar · 자동 기록 트리거 · 저장 RPC)
--   [B] tickets 보안 잠금 (buyer_id·미판매 번호 비공개 — v4.5.72 fix_tickets_security.sql 이
--       현재 운영 DB 에 적용돼 있지 않아 다시 정리한 것)
-- 두 블록은 서로 독립적이다. [A]만 먼저 실행해도 사이트는 정상 동작한다.
-- ⚠ 실행 전 백업(Supabase → Database → Backups) 확인. 대표 승인 후 실행.
-- =========================================================


-- =========================================================
-- [A] 회원 아바타 16종
-- =========================================================
begin;

-- A-1) 회원이 고른 아바타 (1~16, null = 아직 안 고름)
alter table public.profiles add column if not exists avatar_id smallint;
alter table public.profiles drop constraint if exists profiles_avatar_id_chk;
alter table public.profiles add constraint profiles_avatar_id_chk
  check (avatar_id is null or (avatar_id between 1 and 16));
comment on column public.profiles.avatar_id is
  'v4.6.15 회원 아바타 1~16. null이면 사이트가 닉네임 해시로 자동 배정. 변경은 set_my_avatar() 로만.';

-- A-2) 판매된 번호의 아바타 사본 (공개 판매 현황에서 읽는 값)
alter table public.tickets add column if not exists buyer_avatar smallint;
alter table public.tickets drop constraint if exists tickets_buyer_avatar_chk;
alter table public.tickets add constraint tickets_buyer_avatar_chk
  check (buyer_avatar is null or (buyer_avatar between 1 and 16));
comment on column public.tickets.buyer_avatar is
  'v4.6.15 뽑은 사람 아바타 1~16 (buyer_name 과 같은 공개 등급). P상 도장에는 쓰지 않는다.';

-- A-3) 판매되는 순간 회원이 고른 아바타를 자동으로 복사한다.
--      draw_ticket / 포인트뽑기 / 굿즈 / 카드결제 / 통털이 등 뽑기 RPC 가 여러 개라
--      RPC 를 하나하나 고치지 않고 tickets 쓰기 지점 한 곳에서 채운다.
--      (고른 아바타가 없으면 null 로 두고, 화면이 닉네임 해시로 1~16을 배정한다)
create or replace function public.kj_ticket_avatar() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'sold' and new.buyer_id is not null then
    if new.buyer_avatar is null then
      select p.avatar_id into new.buyer_avatar from public.profiles p where p.id = new.buyer_id;
    end if;
  elsif new.status is distinct from 'sold' then
    new.buyer_avatar := null;   -- 취소·판 초기화
  end if;
  return new;
end $$;

drop trigger if exists kj_ticket_avatar_trg on public.tickets;
create trigger kj_ticket_avatar_trg
  before insert or update of status, buyer_id on public.tickets
  for each row execute function public.kj_ticket_avatar();

-- A-4) 내 아바타 저장 RPC
--      profiles 컬럼 권한은 지금처럼 닉네임·전화만 회원에게 열어 두고(avatar_id 직접 수정 불가),
--      이 함수만 값을 검증해 저장한다. 이미 뽑아 둔 내 도장도 같은 아바타로 맞춘다.
create or replace function public.set_my_avatar(p_avatar integer) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_n   int  := 0;
begin
  if v_uid is null then raise exception '로그인이 필요합니다.'; end if;
  if p_avatar is null or p_avatar < 1 or p_avatar > 16 then
    raise exception '아바타 번호가 올바르지 않습니다.';
  end if;

  update public.profiles set avatar_id = p_avatar where id = v_uid;

  update public.tickets set buyer_avatar = p_avatar
   where buyer_id = v_uid and status = 'sold';
  get diagnostics v_n = row_count;

  return jsonb_build_object('ok', true, 'avatar_id', p_avatar, 'tickets', v_n);
end $$;

revoke all on function public.set_my_avatar(integer) from public;
revoke all on function public.set_my_avatar(integer) from anon;
grant execute on function public.set_my_avatar(integer) to authenticated;

-- A-5) 공개 판매 현황에 buyer_avatar 컬럼 읽기 허용 ([B] 를 실행하지 않을 때도 필요)
grant select (buyer_avatar) on public.tickets to anon, authenticated;

notify pgrst, 'reload schema';
commit;


-- =========================================================
-- [B] tickets 보안 잠금 — 비로그인에게 회원 UUID·미판매 번호를 넘기지 않는다
--     (2026-12-04 확인: anon 키로 buyer_id 1,626행·미판매 1,774행이 그대로 읽혔음)
-- =========================================================
begin;

-- B-0) [A] 없이 [B]만 실행해도 아래 컬럼 권한 목록이 깨지지 않게 (이미 있으면 그대로)
alter table public.tickets add column if not exists buyer_avatar smallint;

-- B-1) 정책: 비로그인은 '팔린 번호'만, 회원은 팔린 번호 + 내 번호, 관리자는 전부
drop policy if exists tickets_select on public.tickets;

drop policy if exists tickets_public_read on public.tickets;
create policy tickets_public_read on public.tickets
  for select to anon
  using (status = 'sold');

drop policy if exists tickets_member_read on public.tickets;
create policy tickets_member_read on public.tickets
  for select to authenticated
  using (status = 'sold' or buyer_id = auth.uid() or public.is_admin());

-- B-2) 컬럼 권한: buyer_id(회원 UUID)는 아무에게도 넘기지 않는다.
--      id 는 종료 판의 판매 수를 헤더 카운트(select('id', head:true))로 세는 데 필요하다.
revoke select on public.tickets from anon;
revoke select on public.tickets from authenticated;
grant select (id, board_id, n, status, buyer_name, buyer_avatar, grade, drawn_at, is_last)
  on public.tickets to anon, authenticated;

-- B-3) 비로그인 쓰기 권한 회수 (쓰기는 security definer RPC / 관리자만)
revoke insert, update, delete, truncate on public.tickets from anon;

notify pgrst, 'reload schema';
commit;


-- =========================================================
-- 실행 후 확인 (SQL Editor 에서 한 줄씩)
-- ---------------------------------------------------------
-- ① 아바타 컬럼
--    select id, nickname, avatar_id from public.profiles limit 3;
--    select n, buyer_name, buyer_avatar from public.tickets where status='sold' limit 3;
--
-- ② 잠금 확인 — 프로젝트의 publishable(anon) 키로 아래 두 요청을 브라우저/터미널에서:
--    curl -s "https://<project>.supabase.co/rest/v1/tickets?select=buyer_id&limit=1" \
--         -H "apikey: <anon key>"
--         → 42501 permission denied (컬럼 권한 없음)
--    curl -s "https://<project>.supabase.co/rest/v1/tickets?select=board_id,n,buyer_name,buyer_avatar,grade&status=eq.sold&limit=2" \
--         -H "apikey: <anon key>"
--         → 200 (판매 현황은 그대로 보임)
--    curl -s "https://<project>.supabase.co/rest/v1/tickets?select=n&status=eq.available&limit=1" \
--         -H "apikey: <anon key>"
--         → 200 + [] (미판매 번호는 안 보임)
--
-- ③ 사이트 확인: 홈 '실시간 뽑기 현황'·판 상세 번호판·상품 구성·판매 내역·뽑기 1회·관리자 판 초기화
--
-- 되돌리기 (문제가 생겼을 때만)
--    drop trigger if exists kj_ticket_avatar_trg on public.tickets;
--    drop function if exists public.kj_ticket_avatar();
--    drop function if exists public.set_my_avatar(integer);
--    alter table public.tickets drop column if exists buyer_avatar;
--    alter table public.profiles drop column if exists avatar_id;
--    drop policy if exists tickets_public_read on public.tickets;
--    drop policy if exists tickets_member_read on public.tickets;
--    create policy tickets_select on public.tickets for select using (true);
--    grant select on public.tickets to anon, authenticated;
--    notify pgrst, 'reload schema';
-- =========================================================
