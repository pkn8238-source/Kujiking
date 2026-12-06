# 쿠지킹 최상위 영구 개발 규칙 (DEVELOPMENT RULES)

> **지위**: 이 문서는 쿠지킹(`kujiking.co.kr`)의 **최상위 영구 개발 규칙**이다. 2026-12-07 07:32 기남 님(박 기남 대표)이 직접 지정했다. 다른 개발 문서·메모·이전 작업 지침과 충돌하면 **항상 이 문서가 우선**한다.
>
> **적용 범위**: 쿠지킹 관련 모든 코드 수정, DB·권한·정책 변경, 서버 변경, 배포 작업의 시작 전과 완료 후. 예외는 없다.
>
> **자동 강제**: `scripts/check_integrity.py` + `scripts/regression_test.py` 를 `git push` 전에 자동 실행하는 `.githooks/pre-push` 가 설치되어 있다. 하나라도 FAIL 이면 push(=배포)가 차단된다. 자세한 사용법은 이 문서 마지막의 [자동 검증·배포 게이트](#자동-검증배포-게이트)에 있다.

쿠지킹은 실제 고객이 결제하고 매출이 발생하는 상용 서비스다. 단순히 요청한 기능을 구현하는 것이 아니라 기존 기능의 정상 작동을 보장하는 것까지 작업 범위에 포함한다.

## [절대 준수 사항]

1. 작업 전 현재 정상 작동하는 코드와 DB 구조를 백업하고 복구 지점을 생성할 것.
2. 수정하려는 코드의 의존성과 다른 기능에 미치는 영향을 사전에 분석할 것.
3. 요청하지 않은 기존 기능, API, DB 함수, 보안 정책을 임의로 삭제하거나 변경하지 말 것.
4. 기존 코드를 통째로 덮어쓰지 말고 필요한 부분만 최소한으로 수정할 것.
5. 프런트엔드, 백엔드, Supabase, 포트원 결제 연동 간 코드 누락 및 버전 불일치를 검사할 것.
6. 테스트 환경에서 검증하기 전 운영 서버에 배포하지 말 것.

## [모든 수정 후 필수 회귀 테스트]

* 회원가입 및 로그인
* 홈페이지 자체 결제
* 포트원 결제 승인 및 서버 검증
* 결제 완료 후 뽑기권 자동 지급
* 스마트스토어 교환 코드 등록
* 쿠지 뽑기 및 연속 뽑기
* 당첨 상품 보관함 지급
* 포인트 지급 및 차감
* 상품 교환 및 배송 신청
* 관리자 페이지 전체 기능
* 모바일 및 PC 환경
* 기존 회원 및 데이터 정상 유지
* 중복 결제 및 중복 지급 방지
* 결제 취소 및 실패 처리
* 기존 보안 취약점 재발 여부

## [배포 및 장애 대응]

* 테스트 하나라도 실패하면 배포 금지.
* 테스트를 실제로 실행하지 않았다면 통과했다고 보고하지 말 것.
* 코드 검토만으로 정상 작동한다고 판단하지 말 것.
* 운영 배포 직후 핵심 기능 정상 작동 여부를 재검증할 것.
* 결제 및 핵심 기능 장애 발생 시 관리자에게 즉시 알림을 발송할 것.
* 신규 배포로 장애가 발생하면 DB 호환성과 데이터 손실 위험을 확인한 후 안전하게 롤백할 것.
* 결제 장애 중 발생한 미지급 주문은 중복 지급 없이 복구할 수 있도록 할 것.

---

# 운영 지침 (위 원문을 실행하는 방법)

위 세 블록은 기남 님이 지정한 원문이며, 아래는 이를 이 프로젝트에서 실제로 지키기 위한 실행 절차다. 원문과 충돌하면 원문이 우선한다.

## 1. 모든 작업의 표준 순서

```bash
cd work/kujiking-pcfix

# 1) 작업 전: 백업 + 복구 지점 (프런트 4종 + 라이브 서버 코드 스냅샷)
scripts/backup_checkpoint.sh --with-server --label "<작업 이름>"

# 2) 최소 수정 (기존 코드 통째 덮어쓰기 금지)

# 3) 정적·버전·시그니처 검사
python3 scripts/check_integrity.py

# 4) 전체 회귀 테스트 (실행한 것만 PASS, 못 한 것은 MANUAL/SKIPPED 로 남는다)
python3 scripts/regression_test.py --profile full

# 5) 두 검사가 모두 통과한 뒤에만 git push (= GitHub Pages 배포)
git push
```

`git push` 는 `.githooks/pre-push` 가 3)과 4)를 자동 실행하고, FAIL 이 하나라도 있으면 **푸시 자체를 거부**한다. 훅을 우회하는 `--no-verify` 는 금지한다. 긴급 롤백도 같은 게이트를 통과해야 한다.

## 2. 백업·복구 지점

- `scripts/backup_checkpoint.sh` 는 `index.html`, `policy.html`, `assets/app.js`, `assets/styles.css` 와 (옵션) 가비아 서버의 `kjpay/api_server.py`, `kujiking_worker.py` 를 `backups/<시각>_<라벨>/` 에 복사하고 `MANIFEST.sha256`, `git_revision.txt` 를 남긴다.
- 복구는 `backups/<시각>_<라벨>/RESTORE.sh` 로 한다. 복구 스크립트도 실행 전에 현재 파일을 `backups/pre_restore_<시각>/` 에 다시 백업한다(복구 자체를 되돌릴 수 있게).
- 서버 코드 복구는 `RESTORE_SERVER.sh` 를 서버에서 실행한다. 실행 전 `systemctl stop` 없이 파일만 교체하고 `py_compile` 후 `systemctl restart kjpay-api` 한다.
- DB 구조 백업은 Supabase Dashboard → Database → Backups 에서 확인한다. **DB 변경(마이그레이션·GRANT·RLS)은 대표 승인 없이 실행하지 않는다.** 이 저장소의 `supabase/*.sql` 은 실행 대기 문서이며, 실행 전 별도 백업이 필요하다.

## 3. 테스트 결과 표기 규칙

`scripts/regression_test.py` 는 각 항목을 아래 중 하나로만 표기한다.

| 표기 | 의미 |
|---|---|
| `PASS` | 이번 실행에서 실제로 실행해 통과했다. |
| `FAIL` | 이번 실행에서 실행했고 실패했다. (배포 차단) |
| `MANUAL` | 실제 돈·실계정·실기기 승인이 필요해 자동 실행하지 않았다. 통과 아님. |
| `SKIPPED` | 환경 제약으로 실행하지 못했다. 통과 아님. |
| `INFO` | 참고 정보(버전·건수 등). 판정 아님. |

- `MANUAL`/`SKIPPED` 는 **절대 PASS 로 세지 않는다.** 보고에서도 별도 항목으로 분리한다.
- 실제 유료 결제(포트원 승인), 실제 관리자 계정 로그인, 실기기(iPhone) 확인은 원칙적으로 `MANUAL` 이다.
- `MANUAL` 항목은 배포 전에 사람이 확인해야 하며, 확인 전에는 "전체 통과"라고 보고하지 않는다.

## 4. 배포 직후 재검증 (필수)

1. `scripts/regression_test.py --profile postdeploy --expected-version <새 버전>` 실행.
2. GitHub Pages 반영(1~2분) 뒤 라이브 `index.html`·`app.js`·`styles.css` 의 버전이 모두 같은지 확인.
3. `/health` 가 `{"ok":true,"portone":true,"db":true}` 인지 확인.
4. 관리자 화면에서 최근 결제 1건·쿠폰 발급·판매 수량이 정상인지 **사람이** 확인한다(`MANUAL`).
5. 실패 시 즉시 `backups/` 의 `RESTORE.sh` 로 롤백하고, DB 호환성(새 컬럼·새 RPC 를 참조하는 코드가 남았는지)과 데이터 손실 위험을 먼저 확인한다.

## 5. 장애 대응

- 감시: `scheduled-actions/🖥️-쿠지킹-서버-감시/` 가 10분마다 `/health`, 최근 15분 5xx, 포트원 PAID 미지급 건을 확인하고 상태가 바뀔 때만 알린다.
- 미지급 복구: 서버의 `recover_unissued.py` 는 기본이 `--dry-run`(조회 전용)이다. `--apply --payment-id <id>` 는 포트원 PAID·상점·금액을 다시 확인한 뒤 `kj_payments` 선점(중복 방지)과 `admin_grant_coupons`(멱등)만 수행한다. 자동 환불은 하지 않는다.
- 결제·핵심 기능 장애는 관리자(기남 님)에게 즉시 보고한다. 서버 재가동처럼 되돌리기 어려운 조치는 대표가 직접 한다.

## 6. 금지 사항 (요약)

- 대표 승인 없는 운영 DB 변경·마이그레이션·GRANT·RLS 변경.
- 테스트 통과를 위해 검증 조건을 완화하거나 테스트를 삭제하는 것.
- 실행하지 않은 테스트를 PASS 로 보고하는 것.
- `git push --no-verify`, 훅 비활성화, 게이트 스크립트 우회.
- 요청하지 않은 기능·API·DB 함수·보안 정책 삭제/변경.
- 실제 운영 DB·고객 데이터에 영향을 주는 테스트.

## 자동 검증·배포 게이트

| 파일 | 역할 |
|---|---|
| `scripts/backup_checkpoint.sh` | 작업 전 백업·복구 지점 생성 |
| `scripts/check_integrity.py` | 버전 일치, JS 구문, HTML 핸들러/자산, Python 구문·AST(인자 누락·미정의 심볼) |
| `scripts/regression_test.py` | 라이브 읽기전용 + 브라우저(390/1440) + 보안 RLS + API 회귀 |
| `.githooks/pre-push` | push 전 위 두 검사 실행, FAIL 시 push 차단 |
| `scripts/install_hooks.sh` | 훅 설치(`git config core.hooksPath .githooks`) 및 동작 확인 |
| `server/recover_unissued.py` | 포트원 PAID 미지급 조회(--dry-run)/멱등 복구(--apply) |

설치: `bash scripts/install_hooks.sh`

수동 전체 검사: `python3 scripts/regression_test.py --profile full`

마지막 갱신: 2026-12-07 (KST)
