# ⚔️ 10구 토벌전 — 네이버 주문 '휴대폰 번호 자동 매칭' 준비 결과 (v4.9.2-raid-auto-match)

- 작성: 2026-12-10 21:1x KST
- 검증 대상 SQL: `attachments/2026-12-10/kujiking_raid_auto_match.txt` (= `supabase/kujiking_raid_auto_match.sql`)
- 검증 대상 워커: `deploy/kujiking_raid.py` (실서버 `/home/ubuntu/kujiking-auto-code/kujiking_raid.py` 반영 완료)
- 전제: `raid_open_ready.sql`(v4.9.0-raid-open)이 이미 적용된 라이브 DB (`ptqonefsjhusyuofgius.supabase.co`)
- **유저가 할 일: Supabase SQL Editor에서 위 SQL 1회 Run** (아직 라이브 DB에는 적용하지 않았습니다)

---

## 1. 무엇이 바뀌나 (딱 하나 — `kj_raid_sell_slot`)

| 항목 | 이전 | 지금 |
|---|---|---|
| 주문 번호 ↔ 회원 | 휴대폰이 맞는 프로필이 **있으면** buyer_id 연결(중복이면 그중 1명) | 정규화(숫자만 10~11자리)한 번호가 **정확히 1명**일 때만 자동 귀속 |
| 번호 중복(2명 이상) | 그중 1명에게 붙을 수 있었음 | **귀속 안 함** → 코드 발급 경로(`auto_matched:false`, `auto_match:"duplicate_phone"`) |
| 보관함(draws) | 코드 입력 때 생성 | 자동 귀속 시 **즉시 1건 생성**(claim 과 같은 규칙: 등급·tier_label·P상 포인트·is_last·source='code') |
| 교환코드 | 손님이 입력해야 사용 처리 | 자동 귀속 시 SQL 이 기존 미사용 코드를 소진 + **워커가 방금 만든 코드를 PATCH 로 사용 처리** |
| 문자 문구 | "홈페이지에서 코드를 넣으면…" | 자동 귀속: "주문하신 번호가 회원님 계정에 바로 등록됐어요! 로그인 후 [오픈 준비완료]만…" (+ 문의용 코드) |
| 응답 JSON | matched | + `auto_matched`, `matched_user_id`, `auto_match`, `draw_created` (등급·포인트는 **응답에 없음**) |
| 권한 | service_role 전용 | **그대로 service_role 전용** (`revoke all from public, anon, authenticated` + `grant ... to service_role`) |
| 테이블·RLS·다른 함수 | — | **한 줄도 안 건드림** (create or replace function 1개 + 권한 재확인) |

자동 매칭이 생략되는 경우(예전과 동일하게 코드 문자): `no_phone`(번호 없음) · `phone_short`(10자리 미만) · `no_profile`(가입 회원 없음) · `duplicate_phone`(같은 번호 2명 이상).

---

## 2. 검증 ① 문법 — pglast 8.9

```
file parse OK (pglast v8.9)            # 파일 전체 9개 statement
plpgsql body parse OK (함수 전체)      # plpgsql 본문까지 파싱
negative control OK: syntax error at or near "end"   # 파서가 실제로 오류를 잡는지 확인
```

## 3. 검증 ② 실제 PostgreSQL 16 에서 실행 — 63 PASS / 0 FAIL

`supabase/test_raid_auto_match_local.py` — **실서버와 같은 순서**로
`raid_open_ready.sql` → `kujiking_raid_auto_match.sql` 을 그대로 실행한 뒤 시나리오를 돌린다.
(출력 전문: `qa_v491/local_pg_test_output.txt`)

| # | 시나리오 | 결과 |
|---|---|---|
| 0 | security definer / service_role만 실행 가능 / anon·authenticated 실행 불가 | PASS |
| 1 | 번호 1명 일치 → `auto_matched:true`, `matched_user_id`, `draw_created:true` / tickets.buyer_id·buyer_phone(숫자만) / draws(P·990·포인트지급·code·is_last=false) / 프로필 +990 / 기존 코드 used_by·used_at·used_n | PASS |
| 2 | `010 1111 2222` 처럼 형식이 달라도 같은 번호로 매칭(A상 4,900P, 누적 5,890P) | PASS |
| 2b | **오픈 전 봉인**: `my_draws_safe` 2건 모두 grade NULL·tier_label NULL·points 0, `board_sold_rows` 등급 NULL | PASS |
| 3 | 코드가 나중에 생겨 손님이 직접 입력해도 `already:true` — 중복 지급·중복 카드 없음 | PASS |
| 4 | 가입 회원 없는 번호 → `auto_matched:false`·`no_profile`, buyer_id NULL, draws 0, 손님이 코드로 등록(비포인트 등급은 보관중·0P) | PASS |
| 5 | **번호 중복 2명** → `duplicate_phone`, buyer_id NULL, 두 사람 포인트 0 유지 / 완판 시 5분 타이머 / 1구 판 마지막 장은 is_last=true | PASS |
| 6 | 같은 주문 재호출 → `taken`, 카드·포인트 불변 | PASS |
| 7 | **오픈 전 취소 원복**: 번호·buyer_id·buyer_phone·grade NULL, draws 삭제, P상 990 회수(5,890→4,900), 코드 used_at 유지(재사용 불가), 5분 타이머 해제, 준비완료 도장 0 | PASS |
| 8 | 취소된 번호 재판매 → 새 회원에게 다시 자동 매칭 | PASS |
| 9 | 오픈 후 취소 → `blocked`, 번호·카드 유지 | PASS |
| 9b | 오픈 후에는 같은 카드 등급이 공개(P·990) | PASS |
| 10 | 일반 판 → `not_raid` / 없는 번호 → `no_ticket` / anon 실행 → permission denied | PASS |
| 11 | 마이그레이션 2회 실행해도 데이터 불변·함수 1개 | PASS |
| 12 | `raid_open_ready.sql` 미적용 DB → **아무 것도 바꾸지 않고 중단**(함수 미생성) | PASS |

## 4. 검증 ③ 워커 오프라인 테스트 — 12 PASS (로컬 + 실서버 venv 둘 다)

`deploy/test_raid_worker.py` (가짜 백엔드, 실문자·실DB 없음)
추가된 5개: 자동 매칭 문자(코드 소진·'자동매칭' note) / 미매칭은 기존 문구 그대로 /
중복 번호는 자동 매칭 안 함 / 코드 소진 PATCH 실패해도 주문은 정상 / **SQL 미적용(구버전 응답)에서도 기존 문구**.
`deploy/test_raid_notify.py` 도 그대로 PASS(완판 알림 4종).

## 5. 라이브 데이터 확인 (읽기만)

| 확인 | 값 | 의미 |
|---|---|---|
| `profiles` | 269행 · 휴대폰 263명 · 정규화 길이 전부 11자리 | 형식 혼용 문제 없음 |
| 같은 번호 프로필 | **2개 번호가 중복**(3명·2명) | 중복 가드는 실제로 필요 — 그 2건은 자동 매칭 건너뜀 |
| 라이브 토벌전 판 | `fc6745a3…` · status=preparing · 10구 · 300초 | A 1 · B 1 · P 8, P등급은 `pointOnly:false`·`points:5500` → claim 과 동일하게 **포인트 적립 없음(보관중)** |
| 컬럼 | tickets.buyer_phone, exchange_codes.slot_n·used_by·used_at·used_n, draws.is_last_one 등 SQL 이 쓰는 컬럼 전부 존재 | 스키마 불일치 없음 |

## 6. 실서버(가비아) 반영

```
백업  /home/ubuntu/kujiking-auto-code/kujiking_raid.py.bak_20261210_auto  (22,094B · sha1 6cd5d6db…)
배포  kujiking_raid.py  sha1 de0baf5e… (로컬과 동일) · venv/bin/python -m py_compile OK
테스트 실서버 venv 에서 test_raid_worker.py 12/12 OK
재시작 2026-12-10 21:08:47 KST · kujiking-worker active · 로그 traceback/error 0건
```

- SQL 적용 전이라 `auto_matched` 키가 없으므로 **지금 동작은 이전과 완전히 동일**합니다(구버전 응답 테스트로 확인).
- SQL Run 이후부터 자동 매칭 주문만 새 문구·코드 소진이 동작합니다.
- 되돌리기: `cp kujiking_raid.py.bak_20261210_auto kujiking_raid.py && sudo systemctl restart kujiking-worker`

## 7. 남은 것 / 알아 둘 것

1. **유저가 SQL 1회 Run** → 그 뒤 실서버 테스트 판에서 1건 점유해 보면 바로 확인 가능
   (`select public.kj_raid_sell_slot('fc6745a3-…', 1, '테스트', '본인번호', 'T1')`).
2. **등급 누설 관찰(이번 변경 전부터 있던 동작)**: 오픈 전에도 `profiles.points`는 즉시 늘고
   `my_draws_safe.item_status`는 '포인트지급'으로 보입니다(claim 때와 동일). 등급명·포인트 값은 가려지지만
   "포인트 상품이다"와 잔액 변화로 등급을 짐작할 수 있습니다. 원하면 "P상 포인트를 오픈 시점에 적립 +
   item_status 마스킹"으로 따로 손볼 수 있습니다(이번 파일에서는 claim 과 규칙을 맞추기 위해 그대로 둠).
3. **번호 직접 수정 위험**: 회원이 마이페이지에서 인증 없이 `profiles.phone`을 바꿀 수 있어,
   남의 번호로 바꿔 두면 그 번호 주문이 그 계정에 붙을 수 있습니다(정확히 1명일 때만이라 확률·영향은 제한적,
   실제 구매자는 문자로 받은 코드로 문의 → 관리자가 되돌릴 수 있음). 원하면 "번호 변경 시 재인증" 또는
   "코드 소지자가 오픈 전 우선" 규칙을 다음 작업으로 넣을 수 있습니다.
