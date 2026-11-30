-- ============================================================
-- 쿠지킹 KUJIKING v4.5.0 — 본편 카드결제(포트원 V2 · KG이니시스) 서버 검증
--   + 즉시 뽑기권(쿠폰) 지급 + 보관함 배송비 4,000원 카드결제(포인트 사용)
-- 2026-11-30 · 박 기남 님 요청
--   "카드결제를 메인으로, 스마트스토어는 보조로. 서버 검증 꼭 하고,
--    택배비 4,000원도 카드로 결제되게(포인트 사용 체크)"
-- ------------------------------------------------------------
-- 실행 방법
--   1) https://supabase.com/dashboard → 쿠지킹 프로젝트(ptqonefsjhusyuofgius) → SQL Editor
--   2) [New query] 에 이 파일 내용을 통째로 붙여넣고 [Run] 한 번
--   3) 아래쪽 '설치 확인' 결과에 ready = true 가 나오면 끝
--
--   · 여러 번 실행해도 안전합니다(멱등). 기존 데이터는 건드리지 않습니다.
--   · 이 파일 다음에 kujiking_pay_secret_v450.txt 를 실행하면 포트원 API 시크릿이 등록됩니다.
--     (시크릿 파일은 저장소에 올리지 않고 SQL Editor 에서만 실행합니다)
--
-- 이 파일이 하는 일
--   [1] public.kj_secrets   — 포트원 V2 API 시크릿 보관(앱에서는 읽을 수 없음)
--   [2] public.kj_payments  — 결제 1건 = 1행. payment_id PRIMARY KEY → 중복 지급 원천 차단
--   [3] kj_http_get         — 포스트그레스에서 포트원 API 호출(https)
--   [4] kj_portone_payment  — 포트원 V2 REST 로 결제 상태·금액 조회
--   [5] kj_pay_ready        — 앱이 '카드결제 준비됐는지' 확인하는 함수
--   [6] kj_pay_issue_coupons— 결제 검증 → 즉시 뽑기권 지급 (판 상세 카드결제)
--   [7] kj_pay_delivery     — 택배비 4,000원 검증 → 배송 신청 + 포인트 차감 (보관함)
--
-- 보안 원칙
--   · 쿠폰·배송 행은 **서버 함수만** 만듭니다. 클라이언트가 보낸 결제 성공 신호는 믿지 않고,
--     포트원 API 로 status=PAID · amount.total=주문금액 을 다시 확인한 뒤에만 지급합니다.
--   · 금액은 클라이언트 값을 쓰지 않고 DB의 boards.price 로 다시 계산합니다.
--   · payment_id 는 PRIMARY KEY 라서 새로고침·리디렉션 재호출로도 쿠폰이 두 번 나가지 않습니다.
-- ============================================================

begin;

-- ------------------------------------------------------------
-- [0] 포트원 API 호출에 쓸 확장 (이미 켜져 있으면 그대로)
--     · http  = pgsql-http (동기 호출)
--     · pg_net = Supabase 기본 비동기 HTTP (동기 http 가 없으면 이걸로 폴링)
-- ------------------------------------------------------------
do $do$
begin
  begin
    execute 'create extension if not exists http with schema extensions';
  exception when others then
    raise notice 'pgsql-http 확장을 켜지 못했습니다(무시): %', sqlerrm;
  end;
  begin
    execute 'create extension if not exists pg_net with schema net';
  exception when others then
    raise notice 'pg_net 확장을 켜지 못했습니다(무시): %', sqlerrm;
  end;
end;
$do$;

-- ------------------------------------------------------------
-- [1] 시크릿 보관 테이블 — 앱(anon/authenticated)은 절대 읽을 수 없다
-- ------------------------------------------------------------
create table if not exists public.kj_secrets (
  key        text primary key,
  value      text not null,
  updated_at timestamptz not null default now()
);
alter table public.kj_secrets enable row level security;
revoke all on public.kj_secrets from anon, authenticated, public;
grant all on public.kj_secrets to service_role;

comment on table public.kj_secrets is
  'v4.5.0 서버 전용 시크릿(포트원 V2 API 시크릿). RLS 정책 없음 → 앱 접근 불가, SECURITY DEFINER 함수만 읽는다';

-- ------------------------------------------------------------
-- [2] 결제 기록 — 결제 1건 = 1행, payment_id PRIMARY KEY
-- ------------------------------------------------------------
create table if not exists public.kj_payments (
  payment_id  text primary key,
  kind        text not null check (kind in ('coupon','delivery')),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  board_id    uuid references public.boards(id) on delete set null,
  qty         integer not null default 0,
  amount      integer not null,
  points_used integer not null default 0,
  draw_ids    uuid[],
  delivery_id uuid,
  coupons     integer not null default 0,
  pg_provider text,
  status      text not null default 'paid',
  created_at  timestamptz not null default now()
);
alter table public.kj_payments enable row level security;

drop policy if exists kj_payments_own on public.kj_payments;
create policy kj_payments_own on public.kj_payments
  for select using (auth.uid() = user_id or public.is_admin());

revoke all on public.kj_payments from anon, authenticated, public;
grant select on public.kj_payments to authenticated;
grant all on public.kj_payments to service_role;

comment on table public.kj_payments is
  'v4.5.0 카드결제 기록(포트원 paymentId). PRIMARY KEY 중복 차단 · 앱은 자기 결제만 읽기';

-- ------------------------------------------------------------
-- [3] HTTP GET (jsonb) — 확장이 무엇이 켜져 있든 동작하게
--     반환: {ok:bool, status:int, body:text, via:'http'|'pg_net', error:text}
-- ------------------------------------------------------------
create or replace function public.kj_http_get(p_url text, p_headers jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions, net
as $$
declare
  v_req    bigint;
  v_body   text;
  v_status integer;
  v_err    text;
  v_found  boolean := false;
  i        integer;
begin
  -- (A) pgsql-http — 동기 호출 (있으면 가장 단순·빠름)
  if to_regprocedure('extensions.http_get(text, jsonb)') is not null then
    begin
      select r.content, r.status into v_body, v_status
        from extensions.http_get(p_url, coalesce(p_headers, '{}'::jsonb)) r;
      if v_body is not null then
        return jsonb_build_object('ok', true, 'status', coalesce(v_status, 0), 'body', v_body, 'via', 'http');
      end if;
    exception when others then
      v_err := sqlerrm;   -- 네트워크 오류 → 아래 pg_net 으로 재시도
    end;
  end if;

  -- (B) pg_net — 비동기 요청 후 응답 테이블을 짧게 폴링(최대 약 12초)
  if to_regprocedure('net.http_get(text, jsonb, jsonb, integer)') is not null then
    begin
      v_req := net.http_get(
        url := p_url,
        headers := coalesce(p_headers, '{}'::jsonb),
        timeout_milliseconds := 8000
      );
      for i in 1..48 loop
        select true, r.content, r.status_code, r.error_msg
          into v_found, v_body, v_status, v_err
          from net._http_response r
         where r.id = v_req;
        exit when v_found;
        perform pg_sleep(0.25);
      end loop;
      if v_found and v_body is not null then
        return jsonb_build_object('ok', true, 'status', coalesce(v_status, 0), 'body', v_body, 'via', 'pg_net');
      end if;
      if not v_found then
        return jsonb_build_object('ok', false, 'error', 'timeout');
      end if;
    exception when others then
      v_err := coalesce(v_err, sqlerrm);
    end;
  end if;

  if to_regprocedure('extensions.http_get(text, jsonb)') is null
     and to_regprocedure('net.http_get(text, jsonb, jsonb, integer)') is null then
    return jsonb_build_object('ok', false, 'error', 'no_http_extension');
  end if;

  return jsonb_build_object('ok', false, 'error', coalesce(v_err, 'http_error'));
end;
$$;

revoke all on function public.kj_http_get(text, jsonb) from public, anon, authenticated;
grant execute on function public.kj_http_get(text, jsonb) to service_role;

-- ------------------------------------------------------------
-- [4] 포트원 V2 결제 조회 — 서버에서만 호출
--     https://api.portone.io/payments/{paymentId}  (Authorization: PortOne {V2 API Secret})
-- ------------------------------------------------------------
create or replace function public.kj_portone_payment(p_payment_id text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_pid    text := regexp_replace(coalesce(p_payment_id, ''), '[^A-Za-z0-9]', '', 'g');
  v_secret text;
  v_res    jsonb;
  v_status integer;
  v_body   text;
begin
  if v_pid = '' then
    raise exception '결제번호가 없습니다.';
  end if;

  select value into v_secret from public.kj_secrets where key = 'portone_v2_secret';
  if v_secret is null or btrim(v_secret) = '' then
    raise exception '카드결제 서버 검증 설정(포트원 API 시크릿)이 아직 등록되지 않았습니다.';
  end if;

  v_res := public.kj_http_get(
    'https://api.portone.io/payments/' || v_pid,
    jsonb_build_object('Authorization', 'PortOne ' || btrim(v_secret), 'Accept', 'application/json')
  );

  if not coalesce((v_res->>'ok')::boolean, false) then
    raise exception '포트원 결제 확인 서버에 연결하지 못했습니다(%).

잠시 후 다시 시도해 주세요. 계속 실패하면 관리자에게 알려 주세요.', coalesce(v_res->>'error', 'network');
  end if;

  v_status := coalesce((v_res->>'status')::integer, 0);
  v_body   := v_res->>'body';

  if v_status = 401 then
    raise exception '포트원 API 시크릿이 올바르지 않습니다(401). 관리자에게 알려 주세요.';
  end if;
  if v_status = 404 then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;
  if v_status <> 200 then
    return jsonb_build_object('ok', false, 'reason', 'http_' || v_status);
  end if;

  return jsonb_build_object('ok', true, 'payment', v_body::jsonb);
exception
  when others then
    -- 위에서 던진 안내 문구는 그대로 올린다
    raise;
end;
$$;

revoke all on function public.kj_portone_payment(text) from public, anon, authenticated;
grant execute on function public.kj_portone_payment(text) to service_role;

-- ------------------------------------------------------------
-- [5] 앱이 '카드결제 준비됐는지' 확인하는 함수
--     ready=false 이면 사이트는 카드결제 버튼을 잠그고 스마트스토어만 안내한다.
-- ------------------------------------------------------------
create or replace function public.kj_pay_ready()
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_secret boolean := false;
  v_transport boolean := false;
  v_reason text := '';
begin
  begin
    select exists(
      select 1 from public.kj_secrets
       where key = 'portone_v2_secret' and btrim(coalesce(value, '')) <> ''
    ) into v_secret;
  exception when others then
    v_secret := false;
  end;

  v_transport := (to_regprocedure('extensions.http_get(text, jsonb)') is not null)
              or (to_regprocedure('net.http_get(text, jsonb, jsonb, integer)') is not null);

  if not v_transport then v_reason := 'http_extension'; end if;
  if not v_secret then v_reason := case when v_reason = '' then 'secret' else v_reason || ',secret' end; end if;

  return jsonb_build_object(
    'ok', true,
    'ready', (v_reason = ''),
    'reason', v_reason,
    'portone_secret', v_secret,
    'http_extension', v_transport
  );
end;
$$;

grant execute on function public.kj_pay_ready() to anon, authenticated, service_role;

-- ------------------------------------------------------------
-- [6] 판 상세 — 카드결제 검증 → 즉시 뽑기권 지급
--     p_payment_id : 포트원 결제번호 (브라우저 SDK 가 만든 값)
--     p_board_id   : 판 id  ·  p_qty : 장수(1~20, 남은 장수 이하)
-- ------------------------------------------------------------
create or replace function public.kj_pay_issue_coupons(
  p_payment_id text,
  p_board_id uuid,
  p_qty integer
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid    uuid := auth.uid();
  v_pid    text := regexp_replace(coalesce(p_payment_id, ''), '[^A-Za-z0-9]', '', 'g');
  v_qty    integer := coalesce(p_qty, 0);
  v_board  public.boards%rowtype;
  v_left   integer := 0;
  v_amount integer := 0;
  v_pay    jsonb;
  v_pm     jsonb;
  v_exist  public.kj_payments%rowtype;
  v_balance integer := 0;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if v_pid = '' then
    raise exception '결제번호가 없습니다.';
  end if;

  -- 이미 처리된 결제(새로고침·모바일 리디렉션 재호출) → 같은 결과만 돌려준다. 쿠폰은 더 주지 않는다.
  select * into v_exist from public.kj_payments where payment_id = v_pid;
  if found then
    if v_exist.user_id <> v_uid then
      raise exception '다른 계정의 결제입니다.';
    end if;
    select coalesce(points, 0) into v_balance from public.profiles where id = v_uid;
    return jsonb_build_object(
      'ok', true, 'already', true,
      'payment_id', v_pid, 'qty', v_exist.qty, 'board_id', v_exist.board_id,
      'amount', v_exist.amount, 'points_balance', v_balance
    );
  end if;

  select * into v_board from public.boards where id = p_board_id;
  if not found then
    raise exception '판을 찾을 수 없습니다.';
  end if;
  if v_board.status <> 'open' then
    raise exception '지금은 판매하지 않는 판입니다.';
  end if;

  select v_board.ticket_count - coalesce(count(*), 0)
    into v_left
    from public.tickets
   where board_id = v_board.id and status = 'sold';
  v_left := greatest(0, coalesce(v_left, 0));

  if v_qty < 1 or v_qty > 20 then
    raise exception '수량은 1장 이상 20장 이하로 선택해 주세요.';
  end if;
  if v_qty > v_left then
    raise exception '남은 %장보다 많이 살 수 없습니다.', v_left;
  end if;

  -- 금액은 클라이언트 값을 쓰지 않고 DB 가격으로 다시 계산
  v_amount := v_board.price * v_qty;

  -- 포트원에 실제 결제 상태·금액을 다시 물어본다
  v_pay := public.kj_portone_payment(v_pid);
  if not coalesce((v_pay->>'ok')::boolean, false) then
    if v_pay->>'reason' = 'not_found' then
      raise exception '결제 내역을 찾을 수 없습니다. 결제가 완료되지 않았을 수 있습니다.';
    end if;
    raise exception '결제를 확인하지 못했습니다(%).', coalesce(v_pay->>'reason', 'unknown');
  end if;

  v_pm := v_pay->'payment';
  if coalesce(v_pm->>'status', '') <> 'PAID' then
    raise exception '아직 결제가 완료되지 않았습니다(상태: %).', coalesce(v_pm->>'status', 'UNKNOWN');
  end if;
  if coalesce(v_pm->>'storeId', '') <> 'store-533add3e-6389-4cb9-8491-d430f14ca44d' then
    raise exception '다른 상점의 결제입니다.';
  end if;
  if coalesce(v_pm->>'currency', 'KRW') <> 'KRW' then
    raise exception '원화 결제가 아닙니다(%).', coalesce(v_pm->>'currency', '-');
  end if;
  if coalesce((v_pm->'amount'->>'total')::integer, -1) <> v_amount then
    raise exception '결제 금액이 주문 금액과 다릅니다(결제 %원 / 주문 %원).',
      coalesce(v_pm->'amount'->>'total', '?'), v_amount;
  end if;

  -- 여기서부터 한 트랜잭션: 결제 기록 + 쿠폰 지급 (둘 중 하나만 되지 않는다)
  insert into public.kj_payments (payment_id, kind, user_id, board_id, qty, amount, points_used, coupons, pg_provider, status)
  values (v_pid, 'coupon', v_uid, v_board.id, v_qty, v_amount, 0, v_qty,
          coalesce(v_pm->'channel'->>'pgProvider', ''), 'paid');

  insert into public.coupons (user_id, board_id, kind, label, note, granted_at)
  select v_uid,
         v_board.id,
         'board',
         coalesce(v_board.title, '판') || ' 전용 뽑기권',
         '카드결제 ' || v_pid || ' · ' || v_qty || '장',
         now()
    from generate_series(1, v_qty);

  select coalesce(points, 0) into v_balance from public.profiles where id = v_uid;

  return jsonb_build_object(
    'ok', true, 'already', false,
    'payment_id', v_pid, 'qty', v_qty, 'board_id', v_board.id,
    'amount', v_amount, 'points_balance', v_balance
  );
end;
$$;

revoke all on function public.kj_pay_issue_coupons(text, uuid, integer) from public, anon;
grant execute on function public.kj_pay_issue_coupons(text, uuid, integer) to authenticated, service_role;

-- ------------------------------------------------------------
-- [7] 보관함 배송 신청 — 택배비 4,000원 카드결제(부분 포인트 사용) + 배송 생성
--     p_used_points : 사용할 보유 포인트 (0 ~ 4000). 4,000 = 전액 포인트(카드 결제 없음)
--     p_payment_id  : 카드 결제분이 있을 때만 필요 (0원이면 null/빈 값)
--     ※ KG이니시스는 1,000원 미만 카드결제 불가 → 카드 결제분이 1~999원이 되면 거절한다.
--       (그래서 부분 사용은 최대 3,000P 까지만 가능: 4,000 - 3,000 = 1,000원)
-- ------------------------------------------------------------
create or replace function public.kj_pay_delivery(
  p_payment_id text,
  p_draw_ids uuid[],
  p_used_points integer,
  p_recipient text,
  p_phone text,
  p_postcode text,
  p_address text,
  p_memo text default null
) returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_uid    uuid := auth.uid();
  v_pid    text := regexp_replace(coalesce(p_payment_id, ''), '[^A-Za-z0-9]', '', 'g');
  v_fee    integer := 4000;                       -- 택배비(원) = 차감 포인트 기준액
  v_used   integer;
  v_card   integer;
  v_ids    uuid[] := '{}';
  v_n      integer := 0;
  v_draw   public.draws%rowtype;
  v_draw_id uuid;
  v_first  public.draws%rowtype;
  v_prof   public.profiles%rowtype;
  v_id     uuid := gen_random_uuid();
  v_label  text;
  v_pay    jsonb;
  v_pm     jsonb;
  v_exist  public.kj_payments%rowtype;
  v_balance integer := 0;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if coalesce(btrim(p_recipient), '') = '' then raise exception '받는 사람을 입력해 주세요.'; end if;
  if coalesce(btrim(p_phone), '') = '' then raise exception '연락처를 입력해 주세요.'; end if;
  if coalesce(btrim(p_address), '') = '' then raise exception '주소를 입력해 주세요.'; end if;

  -- 상품 id 정리(중복 제거)
  if p_draw_ids is not null then
    select array_agg(distinct x) into v_ids from unnest(p_draw_ids) as x where x is not null;
  end if;
  v_ids := coalesce(v_ids, '{}');
  v_n := coalesce(array_length(v_ids, 1), 0);
  if v_n < 1 then raise exception '배송 신청할 상품을 선택해 주세요.'; end if;
  if v_n > 30 then raise exception '한 번에 최대 30건까지 신청할 수 있어요.'; end if;

  -- 포인트 사용액 정리 + 카드 최소 결제액(1,000원) 안전장치
  v_used := greatest(0, least(v_fee, coalesce(p_used_points, 0)));
  v_card := v_fee - v_used;
  if v_card > 0 and v_card < 1000 then
    raise exception '포인트를 %P 쓰면 카드 결제가 %원이 됩니다. 카드 결제는 1,000원부터 가능해서 최대 3,000P까지만 사용할 수 있어요.',
      v_used, v_card;
  end if;

  -- 카드 결제분이 있으면 포트원 검증 (이미 처리된 결제면 그 배송 건을 그대로 알려 준다)
  if v_card > 0 then
    if v_pid = '' then
      raise exception '카드 결제를 먼저 완료해 주세요.';
    end if;
    select * into v_exist from public.kj_payments where payment_id = v_pid;
    if found then
      if v_exist.user_id <> v_uid then raise exception '다른 계정의 결제입니다.'; end if;
      select coalesce(points, 0) into v_balance from public.profiles where id = v_uid;
      return jsonb_build_object(
        'ok', true, 'already', true, 'payment_id', v_pid,
        'id', v_exist.delivery_id, 'count', coalesce(array_length(v_exist.draw_ids, 1), v_exist.qty),
        'points_used', v_exist.points_used, 'amount_charged', v_exist.amount,
        'points_balance', v_balance
      );
    end if;

    v_pay := public.kj_portone_payment(v_pid);
    if not coalesce((v_pay->>'ok')::boolean, false) then
      if v_pay->>'reason' = 'not_found' then
        raise exception '결제 내역을 찾을 수 없습니다. 결제가 완료되지 않았을 수 있습니다.';
      end if;
      raise exception '결제를 확인하지 못했습니다(%).', coalesce(v_pay->>'reason', 'unknown');
    end if;
    v_pm := v_pay->'payment';
    if coalesce(v_pm->>'status', '') <> 'PAID' then
      raise exception '아직 결제가 완료되지 않았습니다(상태: %).', coalesce(v_pm->>'status', 'UNKNOWN');
    end if;
    if coalesce(v_pm->>'storeId', '') <> 'store-533add3e-6389-4cb9-8491-d430f14ca44d' then
      raise exception '다른 상점의 결제입니다.';
    end if;
    if coalesce((v_pm->'amount'->>'total')::integer, -1) <> v_card then
      raise exception '결제 금액이 맞지 않습니다(결제 %원 / 배송비 %원).',
        coalesce(v_pm->'amount'->>'total', '?'), v_card;
    end if;
  end if;

  -- 상품 잠금 + 본인·보관중 확인
  foreach v_draw_id in array v_ids loop
    select * into v_draw from public.draws where id = v_draw_id and user_id = v_uid for update;
    if not found then raise exception '보관함에서 상품을 찾을 수 없습니다.'; end if;
    if v_draw.item_status is distinct from '보관중' then
      raise exception '이미 배송 신청했거나 전환된 상품이 있어요(%).', coalesce(v_draw.tier_label, '상품');
    end if;
    if v_first.id is null then v_first := v_draw; end if;
  end loop;

  -- 포인트 잠금 + 잔액 확인
  select * into v_prof from public.profiles where id = v_uid for update;
  if not found then raise exception '회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.'; end if;
  if v_used > 0 and coalesce(v_prof.points, 0) < v_used then
    raise exception '보유 포인트가 부족합니다(%P 필요, 현재 %P).', v_used, coalesce(v_prof.points, 0);
  end if;

  v_label := case
    when v_n > 1 then '[합배송 ' || v_n || '건] ' || coalesce(v_first.tier_label, '당첨 상품') || ' 외 ' || (v_n - 1) || '건'
    else coalesce(v_first.tier_label, '당첨 상품')
  end;

  -- 결제 기록(중복 차단) — 카드 결제분이 있을 때만
  if v_card > 0 then
    insert into public.kj_payments (payment_id, kind, user_id, board_id, qty, amount, points_used, draw_ids, delivery_id, coupons, pg_provider, status)
    values (v_pid, 'delivery', v_uid, v_first.board_id, v_n, v_card, v_used, v_ids, v_id, 0,
            coalesce(v_pm->'channel'->>'pgProvider', ''), 'paid');
  end if;

  insert into public.deliveries (
    id, user_id, draw_id, board_id, item_label, grade, batch_draw_ids,
    recipient, phone, postcode, address, memo, status
  ) values (
    v_id, v_uid, v_first.id, v_first.board_id, v_label, v_first.grade,
    case when v_n > 1 then v_ids else null end,
    btrim(p_recipient), btrim(p_phone), btrim(coalesce(p_postcode, '')),
    btrim(p_address), p_memo, '요청'
  );

  if v_used > 0 then
    if to_regprocedure('public.kj_point_ctx(text,text,text)') is not null then
      perform public.kj_point_ctx(
        'delivery',
        '배송 신청 배송비 (카드 ' || v_card || '원 · 포인트 ' || v_used || 'P)',
        v_id::text
      );
    end if;
    update public.profiles set points = points - v_used where id = v_uid;
  end if;

  update public.draws set item_status = '배송신청' where id = any(v_ids);

  select coalesce(points, 0) into v_balance from public.profiles where id = v_uid;

  return jsonb_build_object(
    'ok', true, 'already', false,
    'id', v_id, 'count', v_n,
    'payment_id', case when v_card > 0 then v_pid else '' end,
    'points_used', v_used, 'amount_charged', v_card,
    'points_balance', v_balance
  );
end;
$$;

revoke all on function public.kj_pay_delivery(text, uuid[], integer, text, text, text, text, text) from public, anon;
grant execute on function public.kj_pay_delivery(text, uuid[], integer, text, text, text, text, text) to authenticated, service_role;

-- ------------------------------------------------------------
-- [8] 설치 확인 — ready = true 여야 사이트 카드결제가 열린다
-- ------------------------------------------------------------
select 'kj_secrets' as object, (to_regclass('public.kj_secrets') is not null) as installed
union all select 'kj_payments', (to_regclass('public.kj_payments') is not null)
union all select 'kj_pay_ready', (to_regprocedure('public.kj_pay_ready()') is not null)
union all select 'kj_pay_issue_coupons', (to_regprocedure('public.kj_pay_issue_coupons(text, uuid, integer)') is not null)
union all select 'kj_pay_delivery', (to_regprocedure('public.kj_pay_delivery(text, uuid[], integer, text, text, text, text, text)') is not null);

select public.kj_pay_ready() as pay_ready;

commit;
