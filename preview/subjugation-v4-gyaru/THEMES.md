# 토벌전 v4 — 테마 구조와 새 시리즈 추가 방법

치이카와 인형 시리즈마다 배경·숨는 장소(지형)·위치가 바뀌므로(크리스마스→겨울, 클리닉→병원 …),
판의 **겉모습에 해당하는 값은 전부 `theme.js` 한 곳**에 모아 두었습니다.
새 시리즈는 **`theme.js`에 블록 하나 추가 + `board.data.js`의 `THEME_ID` 한 줄 변경**으로 끝납니다.

---

## 1. 파일 지도

| 파일 | 하는 일 | 새 시리즈에서 만지나 |
|---|---|---|
| **`theme.js`** | 테마 정의 — 색 팔레트 · 배경 · 지형 10~12칸 좌표/이름/힌트 · 캐릭터 3종 경로 · 문구 · 보드 톤 | **✅ 여기만 고치면 된다** |
| `board.data.js` | 판 규칙(칸 수·공개 방식·대기) · 상품 등급(grades) · 결과 배치(results) · 데모 상태 · `THEME_ID` | `THEME_ID` 한 줄 (+ 등급/상품은 판마다) |
| `world.js` | 테마 데이터를 지도 SVG로 그리는 규칙 (배경·프롭·연출·카메라) | 보통 안 건드림 |
| `art.js` | 지형·캐릭터·말풍선·파티클 그림 함수, 팔레트 적용(`ART.setPalette`) | 새 지형 그림을 그릴 때만 |
| `app.js` | 진행·공개 흐름, **등급별 수색 모션 타임라인(`STEP`)** | 모션 속도를 바꿀 때만 |
| `field.css` | 화면 스타일 + 모션 CSS. 테마 색은 CSS 변수(`--dk-*`)로 받는다 | 보통 안 건드림 |
| `index.html` | 스크립트 로드 순서, 캐시 버전(`?v=`) | 시리즈 배포 때 버전만 올림 |

로드 순서: `theme.js` → `art.js` → `world.js` → `board.data.js` → `app.js`
(`theme.js`가 맨 먼저 와야 팔레트·캐릭터 경로가 잡힙니다.)

---

## 2. 테마 한 벌에 들어 있는 값 (`theme.js` → `THEMES.meadow`)

| 키 | 무엇 | 형태 | 새 시리즈에서 |
|---|---|---|---|
| `world` | 지도 좌표계 크기 | `{ w:356, h:440 }` | 그대로 (카드 비율 유지) |
| `palette` | 지형·캐릭터·지도가 쓰는 30여 색 | `{ grass:'#BEDFA0', … }` | **바꾸는 값** — 여기만 바꿔도 지도 전체 톤이 바뀐다 |
| `bg.base` | 땅 바탕색 | 팔레트 키 또는 `#hex` | 바꾸는 값 |
| `bg.sky` | 하늘 띠 | `{ fill:'sky', h:330 }` | 바꾸는 값 (밤 테마는 `h`를 키우고 어두운 색) |
| `bg.hills[]` | 언덕 겹 | `[{ d:'M…', fill:'hill', opacity:.7 }]` | 바꾸는 값 (좌표는 `world` 기준 절대값) |
| `bg.clouds[]` | 구름/눈송이 | `[{ x, y, s, fill }]` | 바꾸는 값 (없애려면 `[]`) |
| `bg.stream[]` | 개울/얼음길 | `[{ d, stroke, width, dash, opacity }]` | 바꾸는 값 (없애려면 `[]`) |
| `bg.tufts[]` | 풀잎 | `[[x, y, 크기], …]` | 겨울판은 `[]` |
| `bg.flowers[]` | 들꽃 | `[[x, y, '팔레트키'], …]` | 바꾸는 값 |
| `spots[10]` | 지형 10칸 | `{ no, terrain, label, x, y, rot, hint, pin, bubbleDy }` | **바꾸는 값** — `terrain`·`label`·`hint` 위주 |
| `characters[3]` | 토벌대 | `{ id, name, color, weapon, sprite, w, h }` | 시리즈 캐릭터로 갈면 `sprite` 경로·`w/h` 교체 |
| `text` | 지도 위 문구 | `{ boardTitle, busy, count, idle, hintDefault }` | 말투만 다듬기 |
| `deck` | 수색 모달 칸 배경(하늘→풀밭)·보드 바닥 | `{ sky, h1, h2, g1, g2, g3, ring, floorTop, floor1, floor2 }` | 겨울/병원 톤으로 바꾸는 값 |
| `terrainArt` | (선택) 이 테마 전용 새 지형 그림 | `{ 키: 함수 }` | 새 그림이 필요할 때만 |
| `tune` | (선택) 지형 크기 보정 | `{ scale:{ 키: 0.9 } }` | 그림이 커/작아 보일 때만 |

`x, y`는 지도 안 비율(0~1)이고 **자리(발밑) 좌표**입니다. 좌표를 그대로 두면 새 시리즈에서도
같은 위치에서 인형이 숨어서, 유저가 보던 배치 감각이 유지됩니다.

---

## 3. 새 시리즈 추가 — 5단계

1. `theme.js`에서 `meadow` 블록을 통째로 복사하고 키를 새 이름으로 (`winter: { id:'winter', … }`).
2. `palette` 값 교체 (아래 예시 표 참고).
3. `bg` 교체 — 언덕 path·구름·개울·풀잎/들꽃. (지우려면 빈 배열 `[]`.)
4. `spots`의 `terrain` · `label` · `hint` 교체. 좌표(`x`,`y`)는 그대로.
5. `board.data.js` 위쪽 `const THEME_ID = 'winter';` 로 바꾸고,
   `index.html`의 `?v=4.9.25b`를 새 버전으로 올려 배포.

```js
// board.data.js
const THEME_ID = 'winter';   // ← theme.js 의 키
```

---

## 4. 예시 A — 크리스마스 겨울판

`theme.js`에 `winter` 블록 하나 추가. **meadow와 달라지는 값만** 적으면 이 정도입니다.

| 값 | meadow | winter |
|---|---|---|
| `palette.ground` | `#FEFAF0` | `#FBFDFF` |
| `palette.grassPale` | `#E9F4D8` | `#F2F8FF` |
| `palette.grass` / `grassDeep` | `#BEDFA0` / `#A8CE86` | `#DDEAF6` / `#B9CFE2` |
| `palette.hill` | `#D9EDC4` | `#E6EFF9` |
| `palette.sky` | `#DCEEFA` | `#BFDCF2` (밤눈이면 `#2B3B5C`) |
| `palette.water` / `waterDeep` | `#C4E5F4` / `#A6D6EC` | `#BFDDF2` / `#9CC4E0` (얼음) |
| `palette.wood*` | `#EFCDA4` 계열 | `#C98D5A` 계열 (진한 나무) |
| `bg.tufts` | 18개 | `[]` |
| `bg.flowers` | 7개 | 2~3개 또는 `[]` |
| `bg.clouds[].fill` | `white` | `white`(눈송이로 크기만 줄여도 됨) |
| `spots[].label`·`hint` | 수풀/큰 나무/바위… | 눈더미/전나무/얼음바위… |
| `text.busy` | `토벌중...` | `수색중...` (원하면) |
| `deck.g1~g3` | 초록 계열 | `#E7F0FA` `#DCE9F6` `#CFE0F0` |

지형 그림은 기존 키(`bush`, `tree`, `rock` …)를 그대로 쓰고 색만 겨울 팔레트로 바꾸면
"눈 쌓인 수풀·나무"처럼 보입니다. (실제로 `palette`만 바꿔 렌더해 확인했습니다.)

## 5. 예시 B — 클리닉 병원판

새 지형 그림이 필요합니다. `art.js`의 `TERRAIN`에 함수를 하나 더 그리거나,
`theme.js`의 `terrainArt`에 등록합니다.

```js
// theme.js 안에서
terrainArt: {
  curtain: () => ({ svg: '<path …/>', w: 76, h: 60, pinDy: 74 }),   // 병실 커튼
  cart:    () => ({ svg: '<rect …/>', w: 80, h: 50, pinDy: 64 })    // 간호 카트
},
spots: [
  { no: 1, terrain: 'curtain', label: '병실 커튼', x: 0.146, y: 0.336, hint: '커튼 뒤가 수상해!' },
  …
]
```

그림 반환값은 `{ svg, w, h, pinDy }` — `w/h`는 그림 크기(좌표 단위), `pinDy`는 번호 배지 높이입니다.
새 키는 `world.js`의 `PROP_SCALE`·`CRIT_OFF`·`EAR_OFF`·`BUSY_OFF` 기본값이 없으므로,
필요하면 `theme.tune.scale`로 크기를 잡고 나머지는 기본값(가운데 정렬)으로 두면 됩니다.

---

## 6. 등급별 수색 모션 (app.js `STEP`)

| 등급 | `?!` | 흔들흔들 | `푸드득!` | `!` / `펑!` | 지형 갈라짐·상품 | 전체 |
|---|---|---|---|---|---|---|
| **P** | – | 60ms~ | – | – | 250ms (`부스럭부스럭…`) | **0.56초** |
| **C** | 0ms | 300ms | – | 640ms (`!`) | 665ms | **0.98초** |
| **B** | 0ms | 270ms | 570ms (+먼지 고리·1차 파티클) | 900ms (`!`, 푸른 빛) | 930ms | **1.26초** |
| **A** | 0ms | 310ms | 640ms (+먼지 고리·1차 파티클) | 1060ms (`펑!`, 금빛·무지개·모달 진동) | 1090ms (지형 확 젖혀짐) | **1.58초** |

- 속도를 바꾸려면 `app.js`의 `STEP` 값(ms)만 고치면 됩니다. 전체 길이(`total`)가 그 칸의 잠금 시간입니다.
- `한 번에 다 확인하기`는 다음 칸을 **직전 칸 총 길이의 62%**(최소 360ms, 최대 940ms) 뒤에 시작하고,
  진행 중인 칸으로 부드럽게 스크롤합니다(`bulkGapFor`). 그래서 모션이 겹쳐 묻히지 않습니다.

## 7. 꼭 지켜야 할 것 — 개봉 전 등급 비노출

- 상품 카드와 등급은 **유저가 그 칸을 탭한 뒤**에만 DOM에 생깁니다 (`buildPrize`).
- 칸 마크업(`cellMarkup`)에는 상품명·등급·A/B/C 힌트를 넣지 않습니다. `aria-label`도 "톡 눌러 수색"까지입니다.
- 지도(`pinLayer`)도 `phase: 'search'`에서는 봉인 배지(🔒)만 그립니다.
- 새 테마를 넣을 때 `hint` 문구에 등급을 암시하는 말(`A상 자리!` 등)을 쓰지 마세요.

## 8. 배포·확인

- 미리보기: `https://kujiking.co.kr/preview/subjugation-v4/`
- `index.html`의 `?v=` 값을 시리즈마다 올리면 캐시가 갱신됩니다. (현재 `4.9.25b`)
- 모바일 390×844에서 ① `?!` ② 흔들 ③ `푸드득!`/`펑!` ④ 상품 뿅! 순서가 눈에 띄게 구분되는지 확인.

---

## 9. 크리스마스 겨울판 (`christmas`) — 미리보기

`preview/subjugation-v4-christmas/` 가 실제 적용 예시입니다. v4 와 같은 구조(theme.js + board.data.js +
art.js + world.js + app.js + field.css)이고, 달라진 것은 아래뿐입니다.

| 항목 | 내용 |
|---|---|
| `theme.js` | `THEMES.christmas` 블록 추가 — 눈 팔레트, 하늘 그라디언트(`bg.defs`)·햇살(`bg.glow`), 눈 언덕 2겹, 얼어붙은 개울, 눈발(`bg.snow`)·바람 자국(`bg.ripples`)·발자국(`bg.footprints`)·반짝이(`bg.sparkles`)·먼 전나무(`bg.pines`), 지형 10종(`terrainArt`), 크기·말풍선 위치(`tune`) |
| `board.data.js` | `THEME_ID = 'christmas'` 한 줄 |
| `world.js` | `bg.defs`·`bg.glow`·`bg.patches`·`bg.pines`·`bg.ripples`·`bg.footprints`·`bg.sparkles`·`bg.snow` 렌더 추가, `tune.earOff`·`tune.busyOff` 반영 |
| `art.js` | 잎 색을 테마가 바꿀 수 있게 `setFx()` 추가 (`theme.fx.leaf`) — 겨울판은 호랑가시 잎+열매 색 |
| `app.js` | 지도 위 눈발 마운트(`#rfSnowfall`) — 테마에 `bg.snow` 가 있을 때만 |
| `field.css` | 지도 바탕색(`#fbfdff`)과 눈발 애니메이션 |

새 지형 10종: `holly`(호랑가시 수풀) · `xmastree`(크리스마스 트리) · `snowrock`(눈 덮인 바위) ·
`snowman`(눈사람) · `icebridge`(얼음 다리) · `gifts`(선물 상자) · `cabin`(굴뚝 오두막) ·
`sled`(썰매와 표지판) · `snowwell`(눈 쌓인 우물) · `snowlog`(눈 덮인 통나무)

지형 크기는 **번호 배지가 위쪽 지형을 침범하지 않도록** 기본 지형(30~62)에 맞춰 `tune.scale` 로 잡았고,
좁은 칸은 `spots[].pin` 으로 배지를 조금 내렸습니다. 새 지형을 더 넣을 때도 이 두 값만 보면 됩니다.


---

## 10. 갸루 세트 12구판 (`gyaru`) — 미리보기

`preview/subjugation-v4-gyaru/` 가 실제 적용 예시입니다. christmas 판 구조를 그대로 쓰되 **10구 → 12구**로 늘렸습니다.

| 항목 | 내용 |
|---|---|
| `theme.js` | `THEMES.gyaru` 블록 추가 — 파스텔 핫핑크·크림 팔레트, 분홍 하늘(`bg.defs`)·햇살(`bg.glow`)·크림 거리 띠(`bg.patches`)·떠 있는 하트(`bg.hearts`)·반짝 가루(`bg.bokeh`), 지형 12종(`terrainArt`), 크기·말풍선 위치(`tune`), `world: { w:356, h:520 }` |
| `board.data.js` | `THEME_ID = 'gyaru'`, `rule.spot_count: 12`, `total_tickets: 12`, `price: 88000`, 등급 A·B·C·D·P(1·1·1·1·8), `results` 1~12번 |
| `world.js` | 지도 높이를 `theme.world.h` 로 받도록 수정(`WH`), `bg.hearts`·`bg.bokeh` 렌더 추가, `PAIR` 12칸, '토벌중' 말풍선은 `demo_busy` 기준 |
| `art.js` | `ART.heart()` 추가(테마 지형·연출 공용) |
| `app.js` | `10/10` 하드코딩을 `TOTAL` 로, `STEP.D`(C상보다 살짝 가벼운 `?! → 흔들흔들 → ! → 뿅`) 추가, 지도 위 장식은 `fx.flakes` 로 판단 |
| `field.css` | 진행 슬롯 12개 간격, 결과표 `repeat(4)`(12칸 = 4×3), `fx-d` 글로우, C상 배지 색, 떨어지는 하트(`rfHeartFall`), 지도 레이어 z-index |
| `cover.jpg` | 1200×1200 정사각형 메인 커버 (`쿠지킹 공동 토벌` / `치이카와 갸루 세트` / `12구 토벌전` / A·B·C·D 2×2 카드 + P상 띠) |

새 지형 12종: `ribbonbush`(레오파드 리본 수풀) · `hibiscus`(하이비스커스 화분) · `heartneon`(하트 네온) ·
`purikura`(스티커사진 부스) · `karaoke`(가라오케 마이크) · `crepe`(크레페 가판대) · `boutique`(쇼핑백) ·
`vanity`(거울 화장대) · `ribbonbox`(리본 상자) · `cafetable`(카페 테이블) · `macaron`(마카롱 타워) · `heartballoon`(하트 풍선)

12칸은 3열 × 4줄로 앉혔고, 줄 간격이 좁아 배지가 위 지형을 침범하지 않도록
지도 높이를 520으로 늘렸습니다(`index.html` 의 `viewBox="0 0 356 520"` 도 함께).
