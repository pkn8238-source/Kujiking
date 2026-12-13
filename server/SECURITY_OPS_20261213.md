# 쿠지킹 보안 운영 반영 기록 (2026-12-13)

대표 조건부 승인(12개 조건)에 따라 운영에 반영한 보안 변경과 검증 결과를 남긴다.
모든 SQL은 Supabase SQL Editor(프로젝트 `ptqonefsjhusyuofgius`)에서 실행했고, 모든 쓰기 시험은
트랜잭션 안에서 실행 후 `rollback` 했다(고객 데이터 무변경).

## 1. 반영된 것

| 단계 | 대상 | 내용 |
|---|---|---|
| A1 | Supabase DB | `supabase/20261213_security/01_hardening.sql` — boards anon 컬럼권한 회수, TRUNCATE 권한 회수, admin_audit_log 변조 차단, Storage 업로드 admin 전용, deliveries INSERT IDOR 차단, Realtime 에서 boards·tickets 제거, ticket_grade 실행권한 회수, 관리자/서버 RPC 실행권한 정리, my_draws_safe security_invoker |
| A2 | Supabase DB | `02_detect_only.sql` — security_events(해시체인)·security_alerts·security_flags·security_rate·checkpoints, 허니팟 RPC 2종, 95일 보존. **자동정지 없음** |
| A3 | Supabase DB | `03_guards_logonly.sql` — 뽑기/교환코드/배송/쿠폰 가드 트리거. **차단(raise) 없이 임계 도달만 기록** |
| A4 | 가비아 1.201.107.96 | `server/kjpay_api.py` `board_row()` 키를 `SUPA_ANON` → `SUPA_SVC` 로 수정 (카드결제 판 조회 401 → 정상) |
| A5 | 가비아 1.201.107.96 | UFW 활성: 22/80/443/8443 만 허용(기본 deny incoming), sshd `PermitRootLogin no` · `PasswordAuthentication no` |

## 2. 이 패키지가 하지 않는 것 (대표 조건)

- **자동정지 없음**: `security_blocks` 테이블, `kj_security_blocked()`, `admin_unblock()` 을 만들지 않았다.
  high/critical 이벤트도 `security_flags`(수동 검토 대기)에 기록만 하고 요청을 막지 않는다.
- **Rate Limit 차단 없음**: 가드 트리거는 카운터만 올리고 임계(201/401, 16/31, 11/31, 61/121)에서
  `security_events` 에 soft/hard 를 남길 뿐 `raise exception` 하지 않는다.
  (실측: 뽑기 405건 연속 INSERT 전부 성공)
- **유료 플랜 전환 없음**, **신규 판 판매 재개 없음**, **고객 데이터 변경 없음**.

## 3. 검증 결과 (2026-12-13 09:20~10:50 KST, 운영 실측)

| 항목 | 결과 |
|---|---|
| anon 테이블 27종 | 민감 테이블 전부 401, 공개(`public_boards`·`app_settings`·`goods_items`)만 200 |
| anon `boards` | 컬럼 SELECT 권한 0개, 조회 401 |
| `ticket_grade` anon | 401 permission denied (등급 오라클 차단) |
| `deliveries` IDOR | 회원이 타인 draw로 INSERT 시 RLS 차단 |
| 실시간 발행 | `boards`·`tickets` 제외(8→6). 프런트 v4.9.8 은 5초 폴링·60초 전체동기화로 대체 |
| 회귀(RPC) | 판 생성·뽑기·10+1·교환코드·배송신청·포인트전환·관리자 조회/포인트지급 전부 정상 |
| 허니팟 | anon 호출 → 미끼 응답 + 이벤트/플래그/알림대기열 기록 |
| 카드결제 `board_row` | 수정 전 None → 수정 후 판 행 반환, `sold_count` 16 정상, `/health` db·portone·sms true |
| SSH | ubuntu 공개키+sudo 정상, ubuntu/root 비밀번호 인증 거부, root 접속 거부 |
| 회원 뷰 | `my_draws_safe` security_invoker=on 상태에서 뽑기 27건 회원이 27행 조회(정상) |
| 방화벽 | 외부 443 정상, 비허용 포트 차단 |

## 3-1. 적용 중 추가로 넣은 하드닝(패키지 밖, 위험 없음)

- `anon`·`authenticated` 의 **TRUNCATE 권한을 public 전체 테이블에서 회수**(01은 일부만 회수했다).
  PostgREST 는 TRUNCATE 를 실행할 수 없고, 앱 RPC 는 definer(postgres)로 돌아 영향 없음.
- `security_events`·`security_flags`·`security_alerts`·`security_checkpoints` **SELECT 를 service_role 에 부여**
  (운영자·worker 조회용. 원본 02에는 빠져 있었다).
- `01` 이 만든 `sec_snapshot_20261213` 에 RLS 를 켜고 anon/authenticated 권한을 회수.
- 백업용 임시 테이블 `sec_backup_0915` 는 로컬 백업 후 삭제(개인정보 사본 최소화).

## 4. 롤백 절차

1. **DB**: `supabase/20261213_security/04_rollback_detect_only.sql`.
   `security_*` 테이블은 삭제 전 `select jsonb_agg(...)` 로 먼저 내보낸다.
   `boards` anon 권한 회수는 P0 유출 재발 방지를 위해 되돌리지 않는다.
2. **카드결제 코드**: `/home/ubuntu/kujiking-auto-code/kjpay/api_server.py.bak_before_boardrow_20261213_1015`
   로 되돌리고 `sudo systemctl restart kjpay-api`.
3. **UFW**: `sudo ufw disable` (기본 정책은 그대로 남는다).
4. **SSH**: `/etc/ssh/sshd_config.bak_20261213_1045`,
   `/etc/ssh/sshd_config.d/60-cloudimg-settings.conf.bak_20261213_1045` 복원 후 `sudo systemctl reload ssh`.
   (주의: 되돌리면 root·비밀번호 로그인이 다시 열린다)

## 5. 남은 위험

- 자동정지는 detect-only 상태 — 실제 차단은 관리자가 `security_flags` 를 보고 판단해야 한다.
- 텔레그램 알림 미연동 — `security_alerts` 에 쌓이기만 하고 발송되지 않는다.
- Supabase 무료 플랜 사용량 초과(Egress 106%, Log Ingestion 225%) — 2026-12-23 리셋.
- 카드결제 실승인·문자발송은 실결제 없이는 검증 불가(미검증).

## 6. 결제 중단·미지급 대비 (Supabase 유지보수 2026-12-15 23:15~16 00:15 KST)

공지 내용: **Management API만 중단**(프로젝트 생성·변경·대시보드 로그인). "Existing projects will continue running."
→ PostgREST/Auth/Storage/DB 는 계속 동작하므로 `kjpay-api` 결제 검증·지급 경로는 영향 없음(공지 기준).

만약 결제가 승인됐는데 지급이 안 된 건이 생기면:

```bash
sudo python3 /home/ubuntu/kujiking-auto-code/.../recover_unissued.py --dry-run --hours 2
# 미지급 목록 확인 후 건별로만:
sudo python3 recover_unissued.py --apply --payment-id <paymentId>
```

`recover_unissued.py` 는 포트원에서 PAID·금액을 다시 확인한 뒤 `kj_payments` PK 로 선점해
중복 지급을 막고, 쿠폰은 note 기준 멱등 지급한다. 자동 환불·자동 취소는 하지 않는다.
