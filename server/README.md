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
