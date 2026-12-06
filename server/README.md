# 쿠지킹 결제 검증 서버 (AWS Lightsail · 3.35.159.62)

카드결제(뽑기권 구매 · 보관함 택배비 4,000원) 검증을 Supabase DB(`pg_net`)에서
AWS 상시 서버로 옮긴 서버 코드입니다. (v4.5.17)

## 왜 옮겼나

Supabase DB의 외부 HTTP(`pg_net` / `pgsql-http`)가 응답을 전혀 돌려주지 않아
`kj_pay_issue_coupons` / `kj_pay_delivery` 의 포트원 실조회가 항상 실패했습니다.
같은 서버에서 `api.portone.io` 는 0.04초에 응답합니다.

## 파일

| 파일 | 설명 |
|---|---|
| `kjpay_api.py` | HTTPS 검증 API (Python 3 표준 라이브러리만 사용) |
| `kjpay-api.service` | systemd 유닛 (부팅 시 자동 시작) |

## 엔드포인트

| 메서드 | 경로 | 설명 |
|---|---|---|
| GET | `/health` | `{"ok":true,"portone":true,"db":true,...}` — 사이트가 이 값으로 카드결제 버튼을 연다 |
| POST | `/api/pay/issue-coupons` | `{paymentId, boardId, qty}` → 포트원 검증 후 뽑기권 지급 |
| POST | `/api/pay/delivery` | `{paymentId, drawIds[], usedPoints, recipient, phone, postcode, address, memo}` → 택배비 검증 후 배송 신청 |
| POST | `/api/pay/cancel` | (관리자) `{paymentId, reason?, force_local?}` → 포트원 취소 + `kj_payments='cancelled'` + 미사용 쿠폰 회수 |
| POST | `/api/pay/webhook` | 포트원 V2 웹훅 — 취소 이벤트면 포트원 API 재확인 후 위와 같이 반영 |
| POST | `/api/account/withdraw` | (본인) 회원 탈퇴 — 개인정보 파기 · 뽑기권/포인트 소멸 · 로그인 차단 (v1.1.3) |
| POST | `/api/admin/withdraw` | (관리자) `{target_user_id}` 회원 탈퇴 처리 (v1.1.3) |

## 회원 탈퇴 (v1.1.3 · 2026-12-06)

- **본인** `POST /api/account/withdraw` — `Authorization: Bearer <supabase access token>` 의 주인만 처리한다.
  본문에 `{"confirm": true}` 가 있어야 한다(체크 없이 호출되는 사고 방지).
- **관리자** `POST /api/admin/withdraw` — 요청자 `profiles.is_admin = true` 확인(아니면 403),
  `{target_user_id}` 지정. 본인 관리자 계정(`self_target`)과 관리자 계정(`admin_target`)은 400/403 으로 막는다.
- 처리(이용약관 제10조): `profiles` 닉네임 `탈퇴회원`, 이메일·휴대폰·배송지 6칸·`ship_updated_at` null, `points` 0.
  미사용 쿠폰은 행을 지우지 않고 `used_at` + 사유(`[회원 탈퇴로 소멸]`)만 남긴다(감사 기록).
  포인트가 있었다면 DB 트리거가 남긴 잔액 변화 기록에 `kind='withdraw'`·사유를 붙인다(중복 행 없음).
  `auth.users` 는 이메일 `withdrawn+<uid8>@kujiking.co.kr`(원래 이메일로 재가입 가능) · 비밀번호 난수 ·
  메타데이터 전화번호 삭제 · `ban_duration=876000h`(100년). 처리 뒤 다시 읽어 `verified` 로 확인한다.
- **보존**: `kj_payments` · `draws` · `tickets` · `deliveries` 는 삭제하지 않는다(매출·정산 보존). 응답의 `kept` 에 건수.

## 결제 취소 · 쿠폰 회수 (v1.1.0 · 2026-12-03)

- **관리자 취소** — `POST /api/pay/cancel` 은 `Authorization: Bearer <supabase access token>` 의 사용자가
  `profiles.is_admin = true` 인지 확인(아니면 403)한 뒤, 포트원 `POST /payments/{id}/cancel` 로 전액 취소하고
  상태를 다시 조회해 `CANCELLED` 일 때만 `kj_payments.status='cancelled'` + **미사용 쿠폰 삭제**를 한다.
  이미 사용된 쿠폰(`used_at` 있음)은 삭제하지 않고 로그만 남긴다.
- **force_local** — 이니시스에서 직접 취소해 포트원이 아직 `PAID` 인 경우(포트원이 `PG_PROVIDER … 기 취소 거래` 로 거절),
  `{"force_local":true}` 로 사이트 기록만 취소 처리할 수 있다. 실제 환불 여부는 PG/포트원에서 확인해야 한다.
- **웹훅** — `POST /api/pay/webhook`. 본문은 믿지 않고 `GET /payments/{id}` 로 실제 상태를 재확인한 뒤 반영한다.
  포트원 콘솔 [결제 연동 → 연동 정보 → 결제알림(Webhook) 관리]에 아래 주소를 등록한다.
  `https://3-35-159-62.sslip.io:80/api/pay/webhook` (Lightsail 방화벽이 443 을 막아 80 포트에 TLS 를 얹은 주소)
  웹훅 시크릿을 발급했다면 `/etc/kjpay/env` 에 `PORTONE_WEBHOOK_SECRET=whsec_...` 를 넣고 재시작하면
  Standard Webhooks 서명(`webhook-id`·`webhook-timestamp`·`webhook-signature`)까지 검증한다.
- **백그라운드 동기화** — 60초(`KJPAY_SYNC_SECONDS`)마다 최근 24시간(`KJPAY_SYNC_HOURS`) `paid` 결제를
  포트원과 대조해 취소된 건을 자동 반영한다(웹훅 누락·미설정 대비). 부분취소(`PARTIAL_CANCELLED`)는
  `partially_cancelled` 로만 표시하고 쿠폰은 수동 확인 대상으로 남긴다.

## 보안 규칙

- `Authorization: Bearer <supabase access token>` 필수 → `/auth/v1/user` 로 실제 user.id 확인 (없거나 무효면 401)
- 포트원 `GET /payments/{paymentId}` 실조회로 `status=PAID` · `storeId` · `currency=KRW` · 금액 일치 확인
- 금액은 클라이언트 값을 쓰지 않고 `boards.price × qty` 로 다시 계산
- `kj_payments(payment_id PK)` 로 재생(replay) 차단 → 이미 처리된 결제는 `already:true`
- CORS: `https://kujiking.co.kr` 만 허용 (`ALLOWED_ORIGINS`)
- 비밀값은 서버 `/etc/kjpay/env`(root:ubuntu 640)에만 있다 — 이 저장소에는 없다

## 서버 설치·운영

```bash
# 1) 코드/유닛 배치
install -d /home/ubuntu/kujiking-auto-code/kjpay
cp kjpay_api.py /home/ubuntu/kujiking-auto-code/kjpay/api_server.py
sudo install -m 644 kjpay-api.service /etc/systemd/system/kjpay-api.service

# 2) 비밀 설정 (예시 — 실제 값은 서버에서만)
sudo install -d -m 755 /etc/kjpay
sudo tee /etc/kjpay/env >/dev/null <<'ENV'
PORTONE_V2_SECRET=...
STORE_ID=store-533add3e-6389-4cb9-8491-d430f14ca44d
SUPABASE_URL=https://ptqonefsjhusyuofgius.supabase.co
SUPABASE_SERVICE_KEY=...
SUPABASE_ANON_KEY=...
ADMIN_EMAIL=...
LISTEN_PORTS=80,8443
TLS_CERT=/opt/kjpay/certs/fullchain.pem
TLS_KEY=/opt/kjpay/certs/privkey.pem
ALLOWED_ORIGINS=https://kujiking.co.kr
# (선택) 포트원 웹훅 서명 검증 · 동기화 주기
PORTONE_WEBHOOK_SECRET=whsec_...
KJPAY_SYNC_SECONDS=60
KJPAY_SYNC_HOURS=24
ENV
sudo chmod 640 /etc/kjpay/env && sudo chgrp ubuntu /etc/kjpay/env

# 3) 시작
sudo systemctl daemon-reload && sudo systemctl enable --now kjpay-api
sudo journalctl -u kjpay-api -f
```

## TLS

- Let's Encrypt 인증서(`3-35-159-62.sslip.io`, 만료 2027-02-28) → `/opt/kjpay/certs`
- 갱신은 `certbot renew` + 갱신 전후 훅(`systemctl stop/start kjpay-api`)으로 80 포트를 잠깐 비운다
- 인증서 복사 훅: `/etc/letsencrypt/renewal-hooks/deploy/kjpay-cert.sh`

## 포트

AWS Lightsail 방화벽이 22·80 만 열려 있어 **443·8443 은 외부에서 차단**됩니다.
그래서 지금은 80 포트에 TLS 를 얹어 `https://3-35-159-62.sslip.io:80` 으로 서비스합니다.
Lightsail 콘솔에서 HTTPS(443) 규칙을 열면 `LISTEN_PORTS=80,443,8443` 으로 바꾸고
`assets/pay-config.js` 의 `VERIFY_API` 를 `https://3-35-159-62.sslip.io` 로 바꾸면 됩니다.

## DB 쓰기 방식 (SQL 추가 실행 없이)

Supabase `service_role` 키는 `kj_payments`·`point_logs` 외 테이블 권한이 회수되어 있어,
쿠폰·배송 행은 관리자 세션(`ADMIN_EMAIL` 계정의 매직링크 세션을 서비스 키로 발급)으로 씁니다.

- 뽑기권: `admin_grant_coupons` RPC (멱등 — 같은 결제번호로 지급된 쿠폰 수를 세어 남은 만큼만)
- 배송: `deliveries` INSERT → `draws.item_status` PATCH → `admin_adjust_points`(포인트 차감)
- 각 단계는 실패 시 되돌리고, 같은 paymentId 로 다시 호출하면 이어서 마무리한다
