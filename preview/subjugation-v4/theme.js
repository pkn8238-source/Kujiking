/* theme.js — 시리즈별 '테마' 정의 파일
 * 치이카와 인형 시리즈가 바뀌면(크리스마스 겨울판 · 클리닉 병원판 …) 배경·지형·숨는 곳이 바뀐다.
 * 그래서 판의 '겉모습'에 해당하는 값은 전부 여기 THEMES[키] 하나에 모아 둔다.
 *   ① palette     — 색 (지형·캐릭터·지도 연출이 모두 이 값을 쓴다)
 *   ② bg          — 하늘·언덕·구름·개울·풀잎/들꽃 좌표
 *   ③ spots       — 지형 10칸의 좌표(x,y)·지형 그림 키·이름·힌트 문구
 *   ④ characters  — 토벌대 3종의 누끼 PNG 경로·이름·무기
 *   ⑤ text        — 지도 위 말풍선 문구
 *   ⑥ terrainArt  — (선택) 이 테마 전용 새 지형 그림
 *   ⑦ tune        — (선택) 지형 크기·오프셋 미세조정
 *
 * 새 시리즈 추가 = 이 파일에 블록 하나 추가 + board.data.js 의 THEME_ID 를 그 키로 변경.
 * 자세한 절차는 같은 폴더의 THEMES.md 참고.
 */
window.THEMES = {
  /* ══════════════════════════════════════════════════════════════
   * 기본 테마 — 치이카와 봄·여름 마을 (풀밭 · 개울 · 나무)
   * ══════════════════════════════════════════════════════════════ */
  meadow: {
    id: 'meadow',
    name: '치이카와 봄·여름 마을',
    note: '풀밭·개울·나무 — 기본판 (v4에서 쓰던 그대로)',
    world: { w: 356, h: 440 },

    /* ① 색 팔레트 ───────────────────────────────────────────────
     * 지형 그림(art.js)·배경(world.js)이 키 이름으로 이 색을 찾아 쓴다.
     * 겨울판이면 grass→눈색, water→얼음색처럼 값만 바꿔도 전체 톤이 바뀐다.
     * 새 색 키를 추가하면 그 색을 쓰는 그림에서 키 이름으로 부르면 된다.
     */
    palette: {
      ln: '#7A5239', lnSoft: '#A07E67',
      paper: '#FFFCF3', ground: '#FEFAF0',
      grassPale: '#E9F4D8', grass: '#BEDFA0', grassDeep: '#A8CE86',
      sky: '#DCEEFA', skyEdge: '#C6E3F4', hill: '#D9EDC4',
      water: '#C4E5F4', waterDeep: '#A6D6EC',
      rock: '#EAE5DA', rockDark: '#D8D0C3',
      wood: '#EFCDA4', woodDark: '#DFB684', woodDeep: '#C99E6D',
      white: '#FFFFFF', cream: '#FFF9EC',
      pink: '#FF9DBE', pinkSoft: '#FBC9DA', pinkDeep: '#E8719F',
      yellow: '#FFE49B', yellowDeep: '#F7C45B',
      blue: '#A8CFF0', violet: '#CDBBE9',
      text: '#5C4033', subtext: '#8C7360', shadow: '#EDE4D2'
    },

    /* ② 배경 ───────────────────────────────────────────────────
     * 좌표는 world(356×440) SVG 좌표계. fill/stroke 값은 팔레트 키 이름 또는 #hex.
     * 화면 밖으로 넘치도록 -280 여백까지 그린다(카메라 줌인 대비).
     */
    bg: {
      base: 'ground',                                  /* 땅 전체 바탕색 */
      sky: { fill: 'sky', h: 330 },                    /* 하늘 띠 높이 */
      hills: [                                         /* 언덕 두 겹 (뒤 → 앞) */
        { d: 'M-280,128Q-120,74 -10,110Q60,132 120,104Q190,72 250,106Q300,132 616,96L616,720L-280,720Z', fill: 'hill', opacity: 0.7 },
        { d: 'M-280,142Q-110,116 -6,138Q70,156 132,136Q196,116 252,140Q310,160 616,130L616,720L-280,720Z', fill: 'grassPale' }
      ],
      clouds: [
        { x: 54, y: 40, s: 1.05 },
        { x: 276, y: 24, s: 0.8 },
        { x: 198, y: 64, s: 0.56 }
      ],
      stream: [                                        /* 개울 (테두리 → 물 → 물결) */
        { d: 'M-30,176C42,208 108,238 166,264C212,284 214,330 214,368C214,412 246,448 310,470', stroke: 'ln', width: 27, opacity: 0.3 },
        { d: 'M-30,176C42,208 108,238 166,264C212,284 214,330 214,368C214,412 246,448 310,470', stroke: 'water', width: 23 },
        { d: 'M-30,176C42,208 108,238 166,264C212,284 214,330 214,368C214,412 246,448 310,470', stroke: 'waterDeep', width: 2, dash: '9 15', opacity: 0.5 }
      ],
      tufts: [                                         /* 풀잎 [x, y, 크기] */
        [24, 200, 1], [70, 242, 0.9], [118, 178, 0.85], [214, 162, 0.95], [268, 196, 0.9], [322, 236, 1],
        [30, 322, 0.9], [104, 342, 1], [172, 400, 0.95], [252, 428, 1], [306, 350, 0.85], [56, 442, 0.95],
        [332, 434, 0.9], [186, 118, 0.8], [96, 112, 0.75], [282, 124, 0.8], [12, 130, 0.85], [344, 176, 0.8]
      ],
      flowers: [                                       /* 들꽃 [x, y, 꽃잎 색(팔레트 키)] */
        [44, 296, 'white'], [150, 216, 'pinkSoft'], [290, 386, 'white'], [122, 430, 'yellow'],
        [236, 148, 'white'], [76, 148, 'pinkSoft'], [330, 300, 'white']
      ]
    },

    /* ③ 지형 10칸 ──────────────────────────────────────────────
     * x, y = 자리(발밑) 위치 (0~1 비율), terrain = art.js TERRAIN 그림 키,
     * label = 화면에 보이는 이름, hint = 수색 전 지도에 뜨는 힌트 문구.
     * rot = 지형 그림 회전(도), pin = 번호 배지 미세조정 [dx, dy], bubbleDy = 말풍선 높이 보정
     */
    spots: [
      { no: 1, spot_id: 's01', terrain: 'bush', label: '수풀', x: 0.146, y: 0.336, hint: '수풀이 부스럭!' },
      { no: 2, spot_id: 's02', terrain: 'tree', label: '큰 나무', x: 0.421, y: 0.332, hint: '나무 위가 수상해!' },
      { no: 3, spot_id: 's03', terrain: 'rock', label: '바위', x: 0.82, y: 0.341, hint: '바위 뒤에 숨었나?' },
      { no: 4, spot_id: 's04', terrain: 'flowerbed', label: '꽃밭', x: 0.157, y: 0.573, hint: '꽃밭이 흔들흔들!' },
      { no: 5, spot_id: 's05', terrain: 'bridge', label: '나무 다리', x: 0.464, y: 0.6, rot: 24, hint: '다리 밑을 봐!' },
      { no: 6, spot_id: 's06', terrain: 'log', label: '통나무', x: 0.831, y: 0.573, hint: '통나무 속이 수상해!' },
      { no: 7, spot_id: 's07', terrain: 'fence', label: '울타리', x: 0.146, y: 0.795, hint: '울타리 틈을 봐!' },
      { no: 8, spot_id: 's08', terrain: 'water', label: '물가', x: 0.607, y: 0.809, hint: '물가에 발자국!' },
      { no: 9, spot_id: 's09', terrain: 'well', label: '우물', x: 0.876, y: 0.8, hint: '우물 안이 캄캄!', pin: [6, 18], bubbleDy: -14 },
      { no: 10, spot_id: 's10', terrain: 'stump', label: '그루터기', x: 0.36, y: 0.936, hint: '그루터기 뒤에!' }
    ],

    /* ④ 토벌대 3종 ────────────────────────────────────────────
     * sprite = 누끼 PNG 경로, w/h = 원본 픽셀 크기(비율 유지용), weapon = 손에 든 무기 키
     */
    characters: [
      { id: 'fox', name: '여우', color: 'pink', weapon: 'star_wand', sprite: 'characters/fox.png', w: 327, h: 394 },
      { id: 'raccoon', name: '너구리', color: 'blue', weapon: 'star_spear', sprite: 'characters/raccoon.png', w: 334, h: 372 },
      { id: 'pig', name: '돼지', color: 'yellow', weapon: 'star_hammer', sprite: 'characters/pig.png', w: 332, h: 365 }
    ],

    /* ⑤ 지도 위 문구 ────────────────────────────────────────── */
    text: {
      boardTitle: '치이카와 숨바꼭질 토벌전',
      busy: '토벌중...',            /* 구매 완료 자리 말풍선 */
      count: '두근두근!',           /* 완판 카운트다운 중 말풍선 */
      idle: '?',                    /* 아직 안 팔린 자리 말풍선 */
      hintDefault: '무언가 숨어 있어!'
    },

    /* ⑥ 수색 모달 안 칸 배경(하늘→풀밭)과 보드 바닥색 ───────────
     * field.css 는 이 값을 CSS 변수(--dk-*)로 받아 쓴다. 다른 톤의 테마는 여기만 바꾸면 된다.
     */
    deck: {
      sky: '#DCF0FF', h1: '#E8F6EF', h2: '#ECF8E0',
      g1: '#E3F2C9', g2: '#D5EAB0', g3: '#C7E3A2', ring: '#CFE3B8',
      floorTop: '#F6FCEB', floor1: '#EDF7DC', floor2: '#E5F1CE'
    },

    /* ⑦ 이 테마는 기본 지형 그림·기본 크기를 그대로 쓴다 */
    terrainArt: null,
    tune: null
  }

  /* ─────────────────────────────────────────────────────────────
   * 새 시리즈 추가 예시 (주석 — 필요할 때 복사해서 쓰세요)
   *
   *  winter: {
   *    id: 'winter',
   *    name: '치이카와 크리스마스 겨울 마을',
   *    world: { w: 356, h: 440 },
   *    palette: { ...meadow 팔레트 복사 후 ...,
   *      ground: '#FBFDFF', grassPale: '#F2F8FF', grass: '#DDEAF6', grassDeep: '#B9CFE2',
   *      hill: '#E6EFF9', sky: '#C9E2F6', water: '#BFDDF2', waterDeep: '#9CC4E0',
   *      pink: '#F58FAE', wood: '#C98D5A', woodDark: '#B5773F', woodDeep: '#8E5A2B'
   *    },
   *    bg: {
   *      base: 'ground',
   *      sky: { fill: 'sky', h: 300 },
   *      hills: [ ...겨울 언덕 path... ],
   *      clouds: [],
   *      stream: [ ...얼어붙은 개울... ],
   *      tufts: [],
   *      flowers: []
   *    },
   *    spots: [   // 같은 10칸 자리에 겨울 지형을 앉힌다
   *      { no: 1, terrain: 'snowdrift', label: '눈더미', x: 0.146, y: 0.336, hint: '눈더미가 부스럭!' },
   *      ...
   *    ],
   *    characters: meadow.characters,   // 같은 토벌대
   *    text: { ...meadow.text, busy: '수색중...', count: '메리 두근두근!' }
   *  }
   * ───────────────────────────────────────────────────────────── */
};

/* 테마 꺼내기 — 없으면 기본(meadow)으로 안전하게 떨어진다 */
window.THEMES.get = function (id) { return window.THEMES[id] || window.THEMES.meadow; };
