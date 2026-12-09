# v4.8.4 검증 보고 — 보관함 배송 신청 창 포인트 기본값 + 택배비 블록 폭 수정

작업 시각: 2026-12-10 08:35~08:50 KST · 배포 커밋 `cefe51d` (release/v479 → main) · 라이브 `v4.8.4`

## 1. 요청
- 보유 포인트가 4,000P 이상이면 배송 신청 창을 열자마자 `보유 포인트 사용` 체크·사용 포인트 4,000·`4,000P 전액 사용 · 입금 없음`·계좌 박스 숨김·버튼 `배송 신청 · 4,000P 사용`.
- 손님이 체크를 풀면 예전처럼 무통장 입금으로 바꿀 수 있어야 한다.
- (추가 지시) 390px에서 `.ship-fee`가 모달 오른쪽으로 삐져나오는 레이아웃 깨짐 1줄 수정.

## 2. 변경 파일
| 파일 | 내용 |
|---|---|
| `assets/app.js` | `deliveryPayHTML()` — 4,000P 이상이면 체크·4,000·요약·계좌 숨김을 처음 렌더부터. `deliveryNewLabel()` 신설, `openDeliveryModal`·`openBatchDeliveryModal` 버튼 기본 문구에 적용. `COVER_VER` 4.8.4 |
| `assets/styles.css` | `.ship-fee{grid-template-columns:minmax(0,1fr)}` — 계좌 줄 최소폭 때문에 grid 칸이 모달 밖으로 커지던 문제 |
| `index.html` | `styles.css?v=`·`app.js?v=`·푸터 `protoTag` 4.8.4 |
| `qa_v484/*` | 로컬·라이브 검증 스크립트와 스크린샷 |

## 3. 검증 결과 — 로컬 28 PASS / 0 FAIL
| 항목 | 결과 |
|---|---|
| 4,200P — 체크 기본 on | PASS (`checked=true`) |
| 4,200P — 사용 포인트 4000 | PASS (`value=4000`, 입력칸 펼침) |
| 4,200P — 결제 예정 | PASS `4,000P 전액 사용 · 입금 없음` |
| 4,200P — 계좌 박스 | PASS 숨김(`hidden`, 화면 비표시) |
| 4,200P — 버튼 | PASS `배송 신청 · 4,000P 사용` |
| 체크 해제 | PASS `무통장 입금 4,000원`·계좌 표시·버튼 `배송 신청 · 입금 4,000원` |
| 다시 체크 | PASS 4,000P 전액 사용 복귀 |
| 3,900P | PASS 기본 체크 없음·0·무통장 4,000원·계좌 표시 (예전 그대로) |
| 합배송 대기 건 | PASS 기본 `기존 배송에 합배송 · 0P`·택배비 블록 접힘(회귀 없음) |
| 합배송 → 새 배송 | PASS 블록 펼침 + 4,000P 기본값 |
| 콘솔 오류 | PASS 0건 |

## 4. 라이브 검증 (배포 후)
- `python3 scripts/regression_test.py --profile postdeploy --expected-version 4.8.4` → **PASS 49 · FAIL 0 · MANUAL 12 · SKIPPED 0**, `로컬=라이브 버전: 4.8.4`
- push 전 게이트: **PASS 80 · FAIL 0 · MANUAL 12**
- 라이브에서 받은 `index.html`·`assets/app.js`·`assets/styles.css` sha256 = 로컬 빌드와 **일치**
- 라이브 390px 재확인: 4,200P 기본 화면 / 3,900P 무통장 화면 모두 정상, 가로 넘침 없음(`modal-shell scrollWidth 356 = clientWidth 356`, 계좌 박스 right 339 < 390), 콘솔 오류 0
- 스크린샷: `qa_v484/shots/LIVE_A_4200_default_390.png`, `LIVE_A2_4200_unchecked_390.png`, `LIVE_B_3900_default_390.png` (수정 전 비교: `OLD_3900_default_390.png`)

## 5. 테스트하지 못한 항목
- 실제 로그인 계정으로의 배송 신청 제출(포인트 실차감)·관리자 화면: 로그인 세션이 필요해 자동 검증 불가(회귀 테스트 MANUAL 항목과 동일).
- 아이폰 Safari 실기기 확인.

## 6. 위험·롤백
- 되돌리기: `git revert cefe51d` 후 main 재배포(프런트 3파일 + CSS 1줄).
- 배포 전 백업: `backups/20261210_084651_pre_push/` (pre-push 훅 자동 생성).
