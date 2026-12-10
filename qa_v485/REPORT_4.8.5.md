# v4.8.5 — 홈 좌측 컬럼 '인형·마코' → '쿠지' 변경·배포 검수

- 배포: 2026-12-10 19:05 (KST) GitHub Pages `main` — `dd1430d`
- 라이브: https://kujiking.co.kr (protoTag v4.8.5, COVER_VER 4.8.5)
- 검수: `qa_v485/check_v485.py` — 라이브 실화면 PC 1440 / 모바일 390, **PASS 20 · FAIL 0**

## 바뀐 화면 문구

| 위치 | 이전 | 이후 |
|---|---|---|
| 홈 좌우 2열 왼쪽 헤더 | 인형·마코 | **쿠지** |
| 같은 열 aria-label | 인형·마코 | **쿠지** |
| 필터 요약 | 진행 중인 판 · 인형·마코 3개 · TCG 1개 | 진행 중인 판 · **쿠지** 3개 · TCG 1개 |
| 히어로 한 줄 카운트 | 4 진행중 · 3 인형 · 1 TCG | 4 진행중 · 3 **쿠지** · 1 TCG |

그대로 둔 것: 그룹 id `doll`, DB `category` 키, CSS 클래스 `m2-col--doll`, 상품명(`한정 마코`, `쿠지 유령 가루쿠지!` 등).

## 검수 항목 (라이브)

- 컬럼 헤더 `['쿠지','TCG']` · aria-label `['쿠지','TCG']` — PC·모바일 동일
- 필터 요약 `진행 중인 판 · 쿠지 3개 · TCG 1개`
- 히어로 카운트 `4 진행중 3 쿠지 1 TCG`
- 화면 어디에도 `인형·마코` 잔존 없음 (body 전체 텍스트 검사)
- '종료된 판' 탭에서도 헤더 `['쿠지','TCG']`
- 가로 넘침 없음 (1440: 1440/1440, 390: 390/390)
- 콘솔 에러 0건 · 자사 네트워크 4xx/5xx 0건
- 판 카드 4개(쿠지 3 · TCG 1) 정상 렌더

## 스크린샷

- `shots/live/pc1440_01_home_top.png` — PC 홈 히어로 + 2열
- `shots/live/pc1440_02_home_boards.png` — PC 판 목록(쿠지 / TCG)
- `shots/live/m390_01_home_top.png` — 모바일 390 히어로 + 2열
- `shots/live/m390_02_home_boards.png` — 모바일 390 판 목록
- `shots/live/m390_04_closed_tab.png` — 모바일 390 '종료된 판' 탭
- `shots/live/pc1440_04_closed_tab.png` — PC '종료된 판' 탭
