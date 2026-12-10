> 개인정보 보호를 위해 계정 이메일·휴대폰 번호·닉네임은 마스킹했다. 검증 결과(23/23 PASS, 판 상태 원복)는 원문과 동일하다.

# 🔍 자동 매칭(v4.9.2-raid-auto-match) 실서버 적용·원복 최종 확인 (2026-12-10 21:4x KST)

- 확인 대상 SQL: `attachments/2026-12-10/kujiking_raid_auto_match.txt` — 기남 님이 Supabase SQL Editor에서 Run 완료("했어")
- 라이브 DB: `ptqonefsjhusyuofgius.supabase.co`
- 테스트 판: `fc6745a3-8a41-4d23-8649-4d55df35633e` `[포켓몬] 피카츄 PSA 10 10구 토벌전` (10구 · status=preparing · 대기 300초)
- 검증 스크립트: `qa_v492/verify_auto_match_live.py`, `qa_v492/verify_code_consume_live.py` (결과 JSON `qa_v492/verify_auto_match_live.json`)
- 원칙: DB RPC 직접 호출만 사용(워커 주문 경로 미경유) → **실제 문자·쪽지 0건**

## 1. 함수·권한 (적용 확인)

| 호출자 | 결과 |
|---|---|
| anon(publishable 키) `kj_raid_sell_slot` | **401** `42501 permission denied for function` |
| 로그인 회원(authenticated 토큰) | **403** `42501 permission denied for function` |
| service_role 키 | **200** `{ok:false, reason:"board_not_found"}` (없는 판 → 부작용 0) |

→ `security definer + service_role 전용` 그대로. SQL `[2]` 확인칸(security_definer=t·service_only_ok=t·anon_blocked=f·sell_funcs=1)과 일치하는 동작.

## 2. (a) 정확히 1명 일치 → 자동 귀속 1건 + 즉시 원복

대상 계정: `<PG테스트계정>`(`3acf87aa…`, 번호 …****, DB상 그 번호 프로필 1명, 0P)

| 단계 | 실측 |
|---|---|
| sell(1번, 그 번호) | `{ok:true, auto_matched:true, auto_match:"ok", matched_user_id:"3acf87aa…", draw_created:true, remaining:9, sold_out:false, open_at:null}` |
| `tickets` 1번 | `status=sold, buyer_id=3acf87aa…, buyer_phone=010-****-****, grade=P` |
| `draws` | 1건 `{n:1, user_id:3acf87aa…, grade:P, tier_label:"일반등급카드 1장", points:0, item_status:"보관중", source:"code"}` |
| `my_draws_safe`(회원 토큰) | `[{n:1, grade:null, tier_label:null, points:0, item_status:"보관중"}]` → **오픈 전 봉인 유지** |
| `board_sold_rows`(anon) | 1번 `grade:null` → 번호판에서도 등급 안 새어나감 |
| 포인트 | 0 → 0 (이 판 P상 = `pointOnly:false`·0P, 기존 claim 규칙과 동일) |
| cancel(1번) | `{ok:true, reopened:true, remaining:10, after_open:false, points_reclaimed:0}` |
| 원복 후 | 1번 `available`·`buyer_id/phone/grade=null`, `draws 0`, `raid_reveal_at/early_open_at=null`, `status=preparing` |

## 3. (b) 중복 번호 · 미가입 번호 → 자동 귀속 안 함

| 케이스 | 실측 |
|---|---|
| 중복 번호 …****(프로필 2명, 마스킹) 2번 판매 | `{auto_matched:false, auto_match:"duplicate_phone", matched_user_id:null, draw_created:false, remaining:9}` · `tickets` 2번 `buyer_id=null`, `buyer_phone=010-****-****`만 기록 · `draws 0` → 임의 귀속 없음 |
| 미가입 가상 01099998877, 3번 | `{auto_matched:false, auto_match:"no_profile", draw_created:false}` → 기존 코드 발급 경로 |
| 각 취소 | `reopened:true, remaining:10` → 2·3번 available |

## 4. 추가 확인 — 이미 발급된 코드 소진(자동 매칭 1단계)

슬롯 4번에 테스트 코드 1건(`KJ-QA-AUTO-092`, 워커 미개입) 생성 후 그 번호로 판매:

- 자동 매칭이 코드를 소진: `used_at` 기록 · `used_by=3acf87aa…` · `used_n=1`
- `draws` 1건(4번) 생성
- 취소 후: 번호·draws 원복. **코드는 소진 상태 유지** — `kj_raid_cancel_slot`이 `used_at = coalesce(used_at, now())`로 설계돼 있어(환불된 손님이 그 코드로 번호를 다시 가져가지 못하게 차단). SQL 헤더의 "코드 used_at 무효화"는 '폐기(재사용 차단)' 뜻이고, 리셋이 아니다. 로컬 PG 63검증 보고의 "코드 used_at 유지"와 일치.
- 테스트 코드 행 삭제 완료.

## 5. 최종 상태(테스트 판 100% 원상복구)

```
boards: status=preparing, raid_reveal_at=null, raid_early_open_at=null, raid_notified_at=null
tickets: 1~10 전부 available · buyer_id/buyer_phone/grade 전부 null
draws: 0 / exchange_codes(이 판): 0 / raid_ready: 0
anon raid_ready_state: {total:0, ready:0, opened:false, open_at:null, sold_out:false, status:"preparing"}
테스트 계정 포인트: pgtest 0P · live 550,000P (변화 없음)
member_notes 최근 60분: 0건 (최신 12-06) → 쪽지·문자 발송 없음
```

## 6. 가비아 워커 `kujiking-worker` (1.201.107.96)

| 항목 | 값 |
|---|---|
| ActiveState / SubState | **active / running** |
| ExecMainStartTimestamp | 2026-12-10 21:08:47 KST · `NRestarts=0` |
| `systemctl --failed` | 0 units |
| 재시작(21:08:47) 이후 journal | 6줄 · `traceback\|exception\|error\|warn` **0건** |
| 루프 생존 | MainPID 490389, 35초간 CPU +13 ticks → 30초 주기 폴링 정상 동작 |
| 배포 코드 | `kujiking_raid.py` sha1 `de0baf5e…` (git 최신=자동 매칭판, `auto_matched` 3곳) · 백업 `kujiking_raid.py.bak_20261210_auto` sha1 `6cd5d6db…` |
| 테스트 구간 발송 | 0건 (21:44~21:47 로그에 알림·문자 없음) |

## 7. 판정

- AUTO MATCH: **적용 확인(PASS 23/23 + 코드 소진 8/8 = 31/31)** · 권한 경계 정상 · 봉인 정상 · 취소 원복 정상 · 테스트 판 원상복구 완료 · 워커 정상·에러 0.
- 실문자·쪽지·실결제 0건.

## 8. 남긴 것(이번 범위 밖 · 참고)

- 완판(10/10) 시 5분 타이머·전원 준비완료 즉시 오픈은 이번에 다시 돌리지 않았다 — 완판 순간 워커가 구매자에게 쪽지·문자를 실제로 보내기 때문(20:17 실측 때 쪽지 1건 발생). 해당 경로는 12-10 20:0x E2E 21/21 PASS + 로컬 PG 63검증의 sold_out/is_last로 확인된 상태이고, 이번 SQL은 그 부분을 건드리지 않았다(함수 반환 필드 동일).
- 실서버 완판 재검증이 필요하면 워커 알림을 잠시 보류(수신거부/플래그)한 뒤 테스트 판에서 10/10 → 타이머 → 오픈까지 한 번에 돌릴 수 있다.
