# memory/topics/kuji-business/docs/site.md 반영용 패치 (2026-12-07)

이 파일은 서브에이전트가 `memory/` 쓰기 권한이 없어 직접 반영하지 못한 내용이다. 메인 에이전트가 `memory/topics/kuji-business/docs/site.md` 최상단에 아래 블록을 넣고, 배포 버전 문단을 갱신한다.

## 1) 문서 최상단에 추가

```markdown
> 🛡️ **최상위 영구 개발 규칙 (2026-12-07 기남 님 지정)** — 쿠지킹의 모든 코드·DB·서버 작업은 시작 전에 `work/kujiking-pcfix/DEVELOPMENT_RULES.md` 를 읽고 그대로 따른다. 작업 전 `scripts/backup_checkpoint.sh --with-server`, 작업 후 `scripts/check_integrity.py` 와 `scripts/regression_test.py --profile full` 를 **실제로 실행**한다. FAIL 이 하나라도 있으면 `git push`(=GitHub Pages 배포) 금지이며 `.githooks/pre-push` 가 자동 차단한다. 실행하지 않은 테스트는 PASS 가 아니라 MANUAL/SKIPPED 다. 대표 승인 없는 운영 DB 변경·GRANT·RLS 변경 금지. 결제 미지급 복구는 `server/recover_unissued.py --dry-run`(조회 전용) → `--apply --payment-id <id>`(중복 지급 방지 멱등) 순서다.
>
> **2026-12-07 08:40 현재**: 라이브 `v4.6.83`, 결제 서버 `kjpay-api v1.1.3`. `tickets.buyer_avatar` GRANT 복구·푸터 버전 정정·홈 히어로 '내 보관함' 버튼 제거를 배포했고, 24시간 PAID 31건 중 미지급 0건. 자동 회귀 80 PASS/0 FAIL(12 MANUAL). 남은 수동 확인: 관리자 11개 탭(볼트 `kujiking.co.kr` 비밀번호가 낡아 로그인 실패), 실제 유료 결제·뽑기·배송신청, 아이폰 실기기.
```

## 2) 배포 버전 문단 갱신

기존 `마지막 라이브는 **\`v4.6.42\`**…` 부분을 아래로 바꾼다.

```markdown
2026-12-07 08:40 확인 라이브는 **`v4.6.83`**(커밋 `35ee5fc`), 결제 서버는 **`kjpay-api v1.1.3`**(`/health` ok·portone·db·sms true)이다.
```

## 3) 알려진 함정에 추가

```markdown
- **`buyer_avatar` 컬럼 GRANT** — `tickets` 를 `select=buyer_avatar` 로 읽으려면 컬럼 권한이 필요하다. 없으면 401(42501)이 나고 홈·판 상세 콘솔에 에러가 남는다. 2026-12-07 `grant select (buyer_avatar) on public.tickets to anon, authenticated` 로 복구했다. `buyer_id` 는 계속 차단이다.
- **푸터 `protoTag`** — `COVER_VER` 와 같은 값이어야 한다. 12-07까지 `v4.6.47` 로 낡아 있었다.
- **관리자 비밀번호** — 볼트 `kujiking.co.kr` 값이 낡아 12-07 로그인에 실패했다. 새 비밀번호는 볼트 로그인 카드로 갱신해야 한다.
```

## 4) 관리자 탭 수

현재 관리자 탭은 9개가 아니라 **11개**다: 회원·쿠폰 / 카드결제·쿠폰 / 코드 발급 / 배송·출고 / 굿즈 배송 / 보관중 실물 / 포인트 전환 / 쪽지 / 굿즈 관리 / 판 관리 / 설정·연결 중 `settings` 포함 11개(2026-12-07 `admin-panel.js` 기준).
