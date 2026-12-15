/* theme.js — 시리즈별 '테마' 정의 파일
 * 치이카와 인형 시리즈가 바뀌면(크리스마스 겨울판 · 클리닉 병원판 …) 배경·지형·숨는 곳이 바뀐다.
 * 그래서 판의 '겉모습'에 해당하는 값은 전부 여기 THEMES[키] 하나에 모아 둔다.
 *   ① palette     — 색 (지형·캐릭터·지도 연출이 모두 이 값을 쓴다)
 *   ② bg          — 하늘·언덕·구름·눈·개울·풀잎/들꽃 좌표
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
  },

  /* ══════════════════════════════════════════════════════════════
   * 크리스마스 겨울 마을 — 눈 덮인 언덕 · 얼어붙은 개울 · 따뜻한 오두막
   * (미리보기: preview/subjugation-v4-christmas)
   * ══════════════════════════════════════════════════════════════ */
  christmas: {
    id: 'christmas',
    name: '치이카와 크리스마스 겨울 마을',
    note: '눈 언덕·얼음 개울·크리스마스 지형 10곳',
    world: { w: 356, h: 440 },

    /* ① 색 — 봄판의 초록을 눈·얼음으로, 나무는 따뜻한 진갈색으로 */
    palette: {
      ln: '#7A5239', lnSoft: '#A0816A',
      paper: '#FFFDF8', ground: '#F2F8FE',
      grassPale: '#F2F8FF', grass: '#DDEAF6', grassDeep: '#B9CFE2',
      sky: '#CBE3F7', skyEdge: '#B9D8F2', hill: '#D3E4F5',
      water: '#DDF0FA', waterDeep: '#BFE2F2',
      rock: '#E4EBF4', rockDark: '#D2DEEA',
      wood: '#D8A375', woodDark: '#C1854F', woodDeep: '#96602F',
      white: '#FFFFFF', cream: '#FFF8EC',
      pink: '#F58FAE', pinkSoft: '#FBC9DA', pinkDeep: '#E8719F',
      yellow: '#FFE49B', yellowDeep: '#F7C45B',
      blue: '#A8CFF0', violet: '#CDBBE9',
      text: '#5C4033', subtext: '#8C7360', shadow: '#DCE8F5',
      /* 겨울·크리스마스 전용 키 */
      snow: '#FFFFFF', snow2: '#EAF2FB', snowEdge: '#C9DDEF',
      pine: '#9CCBA8', pineDeep: '#7FB894', pineDark: '#659E7C',
      berry: '#EE7C7C', berrySoft: '#F7A6A6',
      ice: '#DFF1FB', iceEdge: '#BFE0F2',
      gold: '#FFD35C', goldDeep: '#E8A92F',
      coal: '#4E4340', warm: '#FFE7A8', warmDeep: '#F6C86A',
      stone: '#DCC9B8', stoneDeep: '#C4AA95'
    },

    /* ② 배경 — 파스텔 겨울 하늘, 눈 언덕 두 겹, 얼어붙은 개울, 눈송이 */
    bg: {
      /* 이 테마 전용 그라디언트 (하늘 · 햇살 · 먼 언덕) */
      defs:
        '<linearGradient id="xmsky" gradientUnits="userSpaceOnUse" x1="0" y1="-70" x2="0" y2="152">' +
          '<stop offset="0" stop-color="#A9CEEF"/><stop offset="0.5" stop-color="#CDE4F8"/>' +
          '<stop offset="1" stop-color="#F1F8FE"/></linearGradient>' +
        '<radialGradient id="xmglow" gradientUnits="userSpaceOnUse" cx="248" cy="108" r="158">' +
          '<stop offset="0" stop-color="#FFF2D4" stop-opacity="0.92"/>' +
          '<stop offset="0.62" stop-color="#FFF4DC" stop-opacity="0.42"/>' +
          '<stop offset="1" stop-color="#FFF6E2" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="xmhill" gradientUnits="userSpaceOnUse" x1="0" y1="104" x2="0" y2="220">' +
          '<stop offset="0" stop-color="#CFE2F4"/><stop offset="1" stop-color="#E6F0FB"/></linearGradient>',
      base: 'ground',
      sky: { fill: 'url(#xmsky)', h: 330 },
      glow: { id: 'xmglow', x: 248, y: 108, rx: 196, ry: 104 },
      hills: [
        { d: 'M-280,124Q-120,66 -10,102Q60,124 120,96Q190,64 250,98Q300,124 616,88L616,720L-280,720Z', fill: 'url(#xmhill)', opacity: 1, stroke: '#C9DFF2', sw: 1.1 },
        { d: 'M-280,142Q-110,112 -6,136Q70,154 132,134Q196,114 252,138Q310,158 616,128L616,720L-280,720Z', fill: '#DDEBF9', opacity: 1, stroke: '#C7DCEF', sw: 1.1 }
      ],
      /* 눈 밭의 결 (언덕 아래 흰 자락 · 발치 눈더미) */
      patches: [
        { d: 'M-280,150Q-140,132 -30,148Q70,162 170,146Q260,132 420,152L420,214L-280,214Z', fill: 'snow', opacity: 1 },
        { d: 'M96,286Q170,278 244,288Q310,296 372,288L372,330Q300,322 238,328Q176,334 96,330Z', fill: 'snow', opacity: 0.85, stroke: 'snowEdge', sw: 1.1 },
        { d: 'M-280,404Q-150,386 -40,404Q60,420 160,402Q260,386 420,406L420,470L-280,470Z', fill: 'snow', opacity: 0.9, stroke: 'snowEdge', sw: 1.2 }
      ],
      /* 먼 언덕의 작은 전나무 숲 [x, y, 크기] */
      pines: [
        [16, 150, 0.72], [54, 144, 0.56], [94, 154, 0.46], [130, 148, 0.36],
        [300, 146, 0.7], [334, 158, 0.56], [262, 154, 0.44], [176, 138, 0.34], [222, 146, 0.3]
      ],
      /* 은은한 눈송이 [x, y, 반지름, 투명도] */
      snow: [
        [30, 62, 1.7, 0.9], [86, 44, 1.3, 0.8], [140, 78, 1.9, 0.85], [196, 34, 1.2, 0.75],
        [248, 66, 1.6, 0.85], [312, 48, 1.4, 0.8], [344, 96, 1.8, 0.8], [12, 104, 1.2, 0.7],
        [64, 120, 1.5, 0.7], [124, 112, 1.1, 0.6], [286, 108, 1.3, 0.65], [330, 176, 1.5, 0.6],
        [44, 232, 1.4, 0.55], [214, 236, 1.2, 0.5], [300, 268, 1.3, 0.5], [96, 306, 1.1, 0.45]
      ],
      clouds: [
        { x: 54, y: 46, s: 1.02, fill: 'snow', opacity: 0.95 },
        { x: 272, y: 24, s: 0.78, fill: 'snow', opacity: 0.9 },
        { x: 196, y: 62, s: 0.5, fill: 'snow', opacity: 0.8 }
      ],
      /* 얼어붙은 개울 — 겨울엔 물 대신 얼음 (테두리 → 얼음 → 균열/반짝) */
      stream: [
        { d: 'M-30,176C42,208 108,238 166,264C212,284 214,330 214,368C214,412 246,448 310,470', stroke: 'iceEdge', width: 30, opacity: 0.85 },
        { d: 'M-30,176C42,208 108,238 166,264C212,284 214,330 214,368C214,412 246,448 310,470', stroke: 'ice', width: 25 },
        { d: 'M-30,176C42,208 108,238 166,264C212,284 214,330 214,368C214,412 246,448 310,470', stroke: 'iceEdge', width: 2, dash: '10 15', opacity: 0.6 },
        { d: 'M-30,176C42,208 108,238 166,264C212,284 214,330 214,368C214,412 246,448 310,470', stroke: 'white', width: 1.4, dash: '3 21', opacity: 0.8 }
      ],
      /* 눈밭의 바람 자국 [x, y, 크기, 회전] */
      ripples: [
        [66, 300, 1, 6], [158, 258, 0.9, -6], [250, 342, 1, 4], [312, 292, 0.85, -10],
        [40, 248, 0.9, 8], [188, 208, 0.8, 2], [278, 206, 0.9, -4], [122, 388, 0.95, 5]
      ],
      /* 오두막에서 썰매까지 이어진 발자국 [x, y, 회전] */
      footprints: [
        [88, 350, 12], [104, 342, 24], [120, 350, 6], [136, 341, 20], [152, 349, 4], [168, 341, 18]
      ],
      /* 눈 위 반짝이 [x, y, 크기] */
      sparkles: [
        [112, 236, 2.2], [208, 300, 2], [298, 236, 2.4], [62, 318, 1.8],
        [330, 330, 2], [150, 372, 1.6], [26, 176, 1.8], [268, 372, 1.7]
      ],
      /* 눈 사이로 보이는 마른 풀잎 [x, y, 크기] */
      tufts: [
        [196, 164, 0.7], [246, 178, 0.65], [14, 132, 0.6], [340, 196, 0.6],
        [78, 226, 0.6], [286, 246, 0.55], [46, 372, 0.6], [206, 424, 0.6], [338, 404, 0.55]
      ],
      flowers: []
    },

    /* ③ 지형 10칸 — 같은 자리(좌표)에 겨울·크리스마스 지형을 앉힌다 */
    spots: [
      { no: 1, spot_id: 's01', terrain: 'holly', label: '호랑가시 수풀', x: 0.146, y: 0.336, hint: '가시 수풀이 부스럭!' },
      { no: 2, spot_id: 's02', terrain: 'xmastree', label: '크리스마스 트리', x: 0.421, y: 0.332, hint: '트리 위가 수상해!' },
      { no: 3, spot_id: 's03', terrain: 'snowrock', label: '눈 덮인 바위', x: 0.82, y: 0.341, hint: '바위 뒤에 숨었나?' },
      { no: 4, spot_id: 's04', terrain: 'snowman', label: '눈사람', x: 0.157, y: 0.573, hint: '눈사람이 흔들흔들!', pin: [0, 8] },
      { no: 5, spot_id: 's05', terrain: 'icebridge', label: '얼음 다리', x: 0.464, y: 0.6, rot: 14, hint: '다리 밑을 봐!' },
      { no: 6, spot_id: 's06', terrain: 'gifts', label: '선물 상자', x: 0.831, y: 0.573, hint: '선물 상자가 수상해!' },
      { no: 7, spot_id: 's07', terrain: 'cabin', label: '오두막', x: 0.146, y: 0.795, hint: '오두막 안이 캄캄!', pin: [0, 20] },
      { no: 8, spot_id: 's08', terrain: 'sled', label: '썰매와 표지판', x: 0.607, y: 0.809, hint: '썰매 뒤에 발자국!' },
      { no: 9, spot_id: 's09', terrain: 'snowwell', label: '눈 쌓인 우물', x: 0.876, y: 0.8, hint: '우물 안이 캄캄!' },
      { no: 10, spot_id: 's10', terrain: 'snowlog', label: '눈 덮인 통나무', x: 0.36, y: 0.936, hint: '통나무 속이 수상해!', pin: [0, 20] }
    ],

    /* ④ 토벌대 — 원본 누끼 그대로 */
    characters: [
      { id: 'fox', name: '여우', color: 'pink', weapon: 'star_wand', sprite: 'characters/fox.png', w: 327, h: 394 },
      { id: 'raccoon', name: '너구리', color: 'blue', weapon: 'star_spear', sprite: 'characters/raccoon.png', w: 334, h: 372 },
      { id: 'pig', name: '돼지', color: 'yellow', weapon: 'star_hammer', sprite: 'characters/pig.png', w: 332, h: 365 }
    ],

    /* ⑤ 문구 — 토벌중 대기는 그대로, 카운트다운만 겨울 톤 */
    text: {
      boardTitle: '치이카와 크리스마스 토벌전',
      busy: '토벌중...',
      count: '두근두근!',
      idle: '?',
      hintDefault: '무언가 숨어 있어!'
    },

    /* ⑥ 수색 모달 — 눈 내린 창가 · 따뜻한 방 바닥 톤 */
    deck: {
      sky: '#DCEBFB', h1: '#E8F1FC', h2: '#EFF5FD',
      g1: '#FBF8F1', g2: '#F8F2E7', g3: '#F4EBDB', ring: '#E7DAC6',
      floorTop: '#FFFDF8', floor1: '#FDF7EC', floor2: '#F9F1E1'
    },

    /* ⑦ 수색 연출 잎 색 — 눈밭에 어울리는 호랑가시 잎 + 빨간 열매 */
    fx: { leaf: ['#9CCBA8', '#7FB894', '#F58C8C'] },

    /* ⑧ 이 테마 전용 지형 그림 — art.js 와 같은 얇은 펜선·파스텔 셀 채색 */
    terrainArt: {
      holly: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 33, 5, P.snow2, { stroke: null, opacity: 0.95 }));
        /* 잎 덩어리 — 호랑가시처럼 뾰족한 결 */
        g.push(A.path('M-33,-5Q-37,-13 -31,-19Q-34,-27 -25,-30Q-23,-38 -13,-36Q-8,-44 1,-40Q10,-44 16,-37Q26,-37 28,-28Q36,-24 33,-15Q36,-7 28,-4Z', P.pine));
        g.push(A.line('M-24,-9q5,-6 11,-3M-7,-31q5,-6 11,-2M13,-15q5,-6 10,-2', { stroke: P.pineDark, sw: 1.4, opacity: 0.9 }));
        /* 뾰족한 잎 끝 (윗면 가장자리) */
        g.push(A.path('M-30,-18L-37,-24L-29,-24Z', P.pineDeep, { sw: 1.3 }));
        g.push(A.path('M-16,-34L-18,-43L-9,-37Z', P.pineDeep, { sw: 1.3 }));
        g.push(A.path('M4,-40L8,-48L12,-39Z', P.pineDeep, { sw: 1.3 }));
        g.push(A.path('M22,-31L30,-35L26,-26Z', P.pineDeep, { sw: 1.3 }));
        /* 눈 — 윗면에 얇게 앉은 눈 */
        g.push(A.path('M-31,-19Q-27,-28 -16,-29Q-10,-35 0,-32Q10,-35 17,-29Q26,-27 29,-20Q18,-25 8,-22Q-4,-25 -16,-21Q-25,-19 -31,-19Z', P.snow, { sw: 1.5 }));
        g.push(A.line('M-32,-12Q-24,-17 -14,-14', { stroke: P.snow, sw: 3 }));
        /* 호랑가시 열매 */
        g.push(A.circ(-17, -13, 2.7, P.berry, { sw: 1.1 }));
        g.push(A.circ(-10, -8, 2.4, P.berry, { sw: 1.1 }));
        g.push(A.circ(14, -13, 2.7, P.berry, { sw: 1.1 }));
        g.push(A.circ(21, -7, 2.3, P.berry, { sw: 1.1 }));
        g.push(A.circ(-23, -6, 2.2, P.berry, { sw: 1.1 }));
        g.push(A.circ(-14, -12, 1.1, P.berrySoft, { stroke: null }));
        g.push(A.circ(17.4, -12, 1.1, P.berrySoft, { stroke: null }));
        return { svg: g.join(''), w: 82, h: 48, pinDy: 62 };
      },

      xmastree: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 28, 5, P.snow2, { stroke: null, opacity: 0.95 }));
        /* 줄기 */
        g.push(A.path('M-5,-2L-5,-18Q0,-21 5,-18L5,-2Z', P.woodDark));
        /* 전나무 3단 (아래 → 위) */
        g.push(A.path('M-33,-10Q0,-19 33,-10L0,-46Z', P.pine));
        g.push(A.path('M-27,-36Q0,-45 27,-36L0,-70Z', P.pine));
        g.push(A.path('M-20,-62Q0,-70 20,-62L0,-92Z', P.pine));
        /* 가지 결 */
        g.push(A.line('M-20,-16q10,-4 20,-1M-16,-40q9,-4 17,-1M-12,-64q7,-4 13,-1', { stroke: P.pineDark, sw: 1.3, opacity: 0.85 }));
        /* 가지 끝에 앉은 눈 — 아래로 살짝 처진 흰 띠 */
        g.push(A.path('M-31,-11.4Q-21,-22 -11,-13Q-4,-19 2,-12.6Q10,-19 20,-12.6Q27,-18 31,-11.4Q21,-14.6 12,-10.6Q4,-15 -4,-10.8Q-13,-14.6 -21,-10.6Q-27,-13 -31,-11.4Z', P.snow, { sw: 1.3 }));
        g.push(A.path('M-25,-37.4Q-18,-46 -11,-39Q-5,-44 1,-38.6Q8,-44 16,-38.6Q22,-43 25,-37.4Q16,-40 9,-36.6Q2,-40.6 -5,-37Q-12,-40.6 -18,-37Q-22,-39 -25,-37.4Z', P.snow, { sw: 1.2 }));
        g.push(A.path('M-18,-63.4Q-13,-70 -8,-65Q-3,-69 2,-64.6Q8,-69 14,-64.6Q18,-68 18,-63.4Q11,-66 6,-63Q0,-66 -6,-63Q-12,-66 -18,-63.4Z', P.snow, { sw: 1.1 }));
        /* 오너먼트 */
        g.push(A.circ(-13, -27, 3.1, P.berry, { sw: 1.2 }));
        g.push(A.circ(11, -25, 2.9, P.gold, { sw: 1.2 }));
        g.push(A.circ(0, -34, 2.6, P.pink, { sw: 1.1 }));
        g.push(A.circ(-9, -52, 2.8, P.gold, { sw: 1.1 }));
        g.push(A.circ(8, -50, 2.6, P.berry, { sw: 1.1 }));
        g.push(A.circ(-3, -76, 2.4, P.pink, { sw: 1 }));
        /* 꼭대기 별 + 반짝 */
        g.push(A.circ(0, -94, 7.6, P.gold, { stroke: null, opacity: 0.22 }));
        g.push(A.star(0, -95, 6.6, P.gold, { sw: 1.7 }));
        g.push(A.sparkle(13, -87, 3.2, P.white, 0.95));
        /* 눈더미 */
        g.push(A.path('M-17,-3Q-8,-9 2,-5Q10,-9 18,-3Q8,1 0,0Q-9,1 -17,-3Z', P.snow, { sw: 1.4 }));
        return { svg: g.join(''), w: 88, h: 102, pinDy: 114 };
      },

      snowrock: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 30, 4.6, P.snow2, { stroke: null, opacity: 0.95 }));
        /* 바위 — 윗면은 눈, 오른쪽은 그늘 */
        g.push(A.path('M-28,-2Q-34,-18 -14,-28Q4,-35 21,-25Q32,-16 27,-2Z', P.rock));
        g.push(A.path('M6,-32Q25,-25 27,-2L6,-2Q10,-16 2,-29Z', P.rockDark, { sw: 0 }));
        g.push(A.path('M-27,-9Q-26,-22 -12,-27Q-2,-31 8,-27Q17,-27 22,-21Q26,-17 25,-12Q16,-17 6,-14Q-4,-17 -12,-13Q-20,-11 -27,-9Z', P.snow, { sw: 1.6 }));
        g.push(A.ell(-12, -24, 5.2, 2.6, P.snow, { sw: 1.2 }));
        g.push(A.ell(11, -24.6, 4.2, 2.2, P.snow, { sw: 1.1 }));
        /* 바위 결 */
        g.push(A.line('M-9,-17l-5,6', { stroke: P.lnSoft, sw: 1.4 }));
        g.push(A.line('M13,-14l4,5', { stroke: P.lnSoft, sw: 1.3 }));
        /* 발치 작은 돌 (오른쪽) */
        g.push(A.circ(28, -3.4, 3.6, P.rock, { sw: 1.5 }));
        g.push(A.circ(22.4, -2.6, 2.4, P.rock, { sw: 1.4 }));
        return { svg: g.join(''), w: 66, h: 42, pinDy: 56 };
      },

      snowman: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 25, 4.6, P.snow2, { stroke: null, opacity: 0.95 }));
        /* 몸 · 머리 */
        g.push(A.circ(0, -17, 17, P.snow));
        g.push(A.circ(0, -43, 12, P.snow));
        g.push(A.line('M-13,-9Q-18,-17 -12,-26', { stroke: P.snowEdge, sw: 1.7 }));
        g.push(A.line('M-10,-37Q-14,-42 -10,-47', { stroke: P.snowEdge, sw: 1.5 }));
        /* 팔 */
        g.push(A.line('M-16,-27L-28,-35', { stroke: P.woodDeep, sw: 2.1 }));
        g.push(A.line('M-28,-35l-4,-1M-28,-35l-1,-5', { stroke: P.woodDeep, sw: 1.5 }));
        g.push(A.line('M16,-27L28,-38', { stroke: P.woodDeep, sw: 2.1 }));
        g.push(A.line('M28,-38l4,-1M28,-38l1,-5', { stroke: P.woodDeep, sw: 1.5 }));
        /* 목도리 */
        g.push(A.path('M-11,-33Q0,-28 11,-33L11,-28Q0,-23 -11,-28Z', P.berry));
        g.push(A.path('M6,-29L10,-16L4,-15L2,-28Z', P.berry));
        g.push(A.line('M-9,-30q9,3 18,0', { stroke: P.berrySoft, sw: 1.3 }));
        /* 얼굴 */
        g.push(A.circ(-4.4, -45, 1.9, P.coal, { stroke: null }));
        g.push(A.circ(4.4, -45, 1.9, P.coal, { stroke: null }));
        g.push(A.path('M0,-42.4L7.4,-40.8L0,-39.2Z', '#F0A050', { sw: 1.2 }));
        g.push(A.line('M-4,-36.4q4,3.2 8,0', { stroke: P.coal, sw: 1.5 }));
        /* 단추 */
        g.push(A.circ(0, -23, 1.8, P.coal, { stroke: null }));
        g.push(A.circ(0, -14, 1.8, P.coal, { stroke: null }));
        /* 산타 모자 */
        g.push(A.path('M-12.6,-53.4Q-11,-66 2,-68Q15,-65 12.6,-53.4Q0,-57.6 -12.6,-53.4Z', P.berry, { sw: 1.7 }));
        g.push(A.path('M-13.6,-53.6Q0,-49.6 13.6,-53.6L13.6,-49.8Q0,-45.8 -13.6,-49.8Z', P.snow, { sw: 1.5 }));
        g.push(A.circ(2, -69, 2.7, P.snow, { sw: 1.3 }));
        return { svg: g.join(''), w: 70, h: 74, pinDy: 86 };
      },

      icebridge: function () {
        const A = window.ART, P = A.P, g = [];
        /* 얼어붙은 개울 */
        g.push(A.path('M-48,-9Q-24,-15 0,-10Q24,-5 48,-11L48,8Q22,15 -2,11Q-24,7 -48,11Z', P.ice, { sw: 1.9 }));
        g.push(A.line('M-36,2q8,-4 16,0', { stroke: P.iceEdge, sw: 1.6 }));
        g.push(A.line('M14,4q8,-4 16,0', { stroke: P.iceEdge, sw: 1.5 }));
        g.push(A.line('M-14,-2l7,4l-3,5', { stroke: P.white, sw: 1.2, opacity: 0.9 }));
        g.push(A.sparkle(-30, -6, 2.6, P.white, 0.9));
        g.push(A.sparkle(30, 0, 2.2, P.white, 0.8));
        /* 다리 기둥 */
        g.push(A.rrect(-27,-14,5,12,1.6, P.woodDark, { sw: 1.6 }));
        g.push(A.rrect(22,-14,5,12,1.6, P.woodDark, { sw: 1.6 }));
        /* 상판 */
        g.push(A.path('M-36,-24Q0,-29 36,-24L36,-13Q0,-18 -36,-13Z', P.wood));
        g.push(A.line('M-24,-26.2v9M-12,-27.4v9.6M0,-28v10M12,-27.4v9.6M24,-26.2v9', { stroke: P.woodDeep, sw: 1.2 }));
        /* 상판 눈 */
        g.push(A.path('M-35,-24.4Q0,-29.4 35,-24.4L35,-19.6Q0,-24.6 -35,-19.6Z', P.snow, { sw: 1.4 }));
        /* 난간 */
        g.push(A.line('M-33,-18v-13', { sw: 2.3 }));
        g.push(A.line('M33,-18v-13', { sw: 2.3 }));
        g.push(A.line('M-33,-31Q0,-36 33,-31', { sw: 2.3 }));
        g.push(A.line('M-33,-24.6Q0,-29.6 33,-24.6', { sw: 1.6 }));
        g.push(A.path('M-33,-31.8Q-16,-35.4 0,-34.2Q16,-35.4 33,-31.8Q17,-32.6 0,-31.4Q-17,-32.6 -33,-31.8Z', P.snow, { sw: 1.2 }));
        return { svg: g.join(''), w: 96, h: 48, pinDy: 60 };
      },

      gifts: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 31, 4.8, P.snow2, { stroke: null, opacity: 0.95 }));
        /* 뒤쪽 파란 상자 */
        g.push(A.rrect(0, -24, 26, 23, 3, P.blue));
        g.push(A.rrect(11, -24, 4.4, 23, 1.2, P.goldDeep, { sw: 0 }));
        g.push(A.rrect(0, -15.4, 26, 4.2, 1.2, P.goldDeep, { sw: 0 }));
        g.push(A.path('M13,-24q-4,-6 0,-7.6q4,1.6 0,7.6Z', P.gold, { sw: 1.2 }));
        g.push(A.path('M4,-24.2Q9,-27 15,-25.4Q20,-26.4 25,-24.2Q18,-25.6 13,-24.8Q8,-25.6 4,-24.2Z', P.snow, { sw: 1.1 }));
        /* 앞쪽 분홍 상자 */
        g.push(A.rrect(-29, -28, 32, 27, 3, P.pinkSoft));
        g.push(A.rrect(-16.6, -28, 5, 27, 1.2, P.berry, { sw: 0 }));
        g.push(A.rrect(-29, -19, 32, 5, 1.2, P.berry, { sw: 0 }));
        g.push(A.path('M-14,-28q-6,-6.6 0,-8.6q6,2 0,8.6Z', P.berry, { sw: 1.4 }));
        g.push(A.line('M-14,-28q6,-6.6 12,-3.4', { stroke: P.berrySoft, sw: 1.8 }));
        g.push(A.path('M-29,-27.6Q-24,-30.6 -17,-29Q-11,-31 -5,-29Q-1,-30.4 2,-28.4Q-8,-29.8 -16,-28.8Q-23,-29.8 -29,-27.6Z', P.snow, { sw: 1.2 }));
        /* 위쪽 크림 상자 */
        g.push(A.rrect(-7, -44, 20, 16, 2.5, P.cream));
        g.push(A.rrect(1.6, -44, 3.8, 16, 1, P.goldDeep, { sw: 0 }));
        g.push(A.rrect(-7, -36.6, 20, 3.6, 1, P.goldDeep, { sw: 0 }));
        g.push(A.path('M0,-44q-4.4,-6 1,-7.4q4.4,1.4 -1,7.4Z', P.gold, { sw: 1.2 }));
        g.push(A.path('M-7,-43.6Q-2,-46.4 4,-44.8Q8,-46 12,-44Q6,-45.4 2,-44.6Q-2,-45.4 -7,-43.6Z', P.snow, { sw: 1.1 }));
        /* 발치 눈더미 */
        g.push(A.path('M-30,-4Q-18,-10 0,-7Q18,-10 30,-4Q18,0 0,0Q-18,0 -30,-4Z', P.snow, { sw: 1.3 }));
        return { svg: g.join(''), w: 72, h: 58, pinDy: 72 };
      },

      cabin: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 38, 5.2, P.snow2, { stroke: null, opacity: 0.95 }));
        /* 굴뚝 (지붕 뒤에 세운다) */
        g.push(A.rrect(-23, -57, 11, 20, 1.6, P.stone));
        g.push(A.line('M-23,-50h11M-23,-43h11', { stroke: P.stoneDeep, sw: 1.1, opacity: 0.9 }));
        g.push(A.rrect(-24.6, -58.6, 14, 4.2, 2, P.snow, { sw: 1.3 }));
        /* 벽 */
        g.push(A.rrect(-30, -31, 60, 31, 3, P.wood));
        g.push(A.line('M-30,-22h60M-30,-13h60', { stroke: P.woodDark, sw: 1.2, opacity: 0.9 }));
        /* 지붕 */
        g.push(A.path('M-40,-29L0,-58L40,-29Z', P.woodDark));
        g.push(A.line('M-26,-36L-6,-50M-6,-36L14,-50M14,-36L30,-47', { stroke: P.woodDeep, sw: 1.2, opacity: 0.55 }));
        /* 지붕 눈 */
        g.push(A.path('M-41,-28.4L0,-57.2L41,-28.4Q34,-33 26,-30.2Q18,-34.6 10,-30.6Q2,-35 -6,-30.8Q-14,-34.8 -22,-30.2Q-30,-33 -41,-28.4Z', P.snow, { sw: 1.7 }));
        /* 연기 */
        g.push(A.circ(-18,-63,3.2, P.snow, { stroke: null, opacity: 0.5 }));
        g.push(A.circ(-22,-70,2.6, P.snow, { stroke: null, opacity: 0.38 }));
        g.push(A.circ(-17,-76,2.1, P.snow, { stroke: null, opacity: 0.26 }));
        /* 창 (따뜻한 불빛) */
        g.push(A.rrect(-26, -26, 13, 12, 1.6, P.warm));
        g.push(A.rrect(14, -26, 13, 12, 1.6, P.warm));
        g.push(A.line('M-19.5,-26v12M-26,-20h13', { stroke: P.woodDeep, sw: 1.3 }));
        g.push(A.line('M20.5,-26v12M14,-20h13', { stroke: P.woodDeep, sw: 1.3 }));
        /* 문 + 화환 */
        g.push(A.rrect(-9, -25, 19, 25, 2.4, P.woodDeep));
        g.push(A.circ(5, -12.6, 1.5, P.gold, { sw: 1 }));
        g.push(A.circ(0, -18, 4.4, P.pine, { sw: 1.4 }));
        g.push(A.circ(0, -18, 2, P.woodDeep, { sw: 1 }));
        g.push(A.circ(-2, -20, 1.1, P.berry, { stroke: null }));
        g.push(A.circ(2.2, -19, 1.1, P.berry, { stroke: null }));
        /* 발밑 눈더미 */
        g.push(A.path('M-35,-3Q-22,-10 0,-7Q18,-10 35,-3Q20,2 0,2Q-20,2 -35,-3Z', P.snow, { sw: 1.5 }));
        return { svg: g.join(''), w: 96, h: 88, pinDy: 100 };
      },

      sled: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 30, 4.6, P.snow2, { stroke: null, opacity: 0.95 }));
        /* 표지판 기둥 */
        g.push(A.line('M-15,-2L-15,-46', { stroke: P.woodDeep, sw: 3 }));
        /* 표지판 (오른쪽으로 뾰족) */
        g.push(A.path('M-36,-44L-6,-44L2,-36L-6,-28L-36,-28Z', P.cream));
        g.push(A.path('M-35,-44.4L-6,-44.4L2,-36.2Q-3,-40 -9,-38.6Q-19,-42 -35,-40.6Z', P.snow, { sw: 1.3 }));
        g.push(A.line('M-30,-36h19', { stroke: P.lnSoft, sw: 1.7, opacity: 0.85 }));
        g.push(A.line('M-30,-32h11', { stroke: P.lnSoft, sw: 1.4, opacity: 0.7 }));
        g.push(A.circ(-15.4, -44, 2.4, P.berry, { sw: 1.2 }));
        /* 썰매 — 옆모습: 앞코가 들린 러너 + 널판 + 앞쪽 밧줄 */
        g.push('<g transform="translate(18 -3) rotate(-5)">');
        g.push(A.line('M-16,-3.6L13,-3.6Q19,-3.6 19,-8.6Q19,-11.4 15.6,-11.4', { stroke: P.woodDeep, sw: 2.5 }));
        g.push(A.line('M-16,-7.4L12,-7.4Q16,-7.4 16,-11', { stroke: P.woodDeep, sw: 2 }));
        g.push(A.line('M-11,-3.6v-4.4', { stroke: P.woodDeep, sw: 1.9 }));
        g.push(A.line('M8,-3.6v-4.4', { stroke: P.woodDeep, sw: 1.9 }));
        g.push(A.rrect(-17,-13.4,34,4.2,1.8, P.wood));
        g.push(A.line('M-17,-9.4h34', { stroke: P.woodDeep, sw: 1.3, opacity: 0.75 }));
        g.push(A.line('M15.6,-11.4Q21,-15.6 12,-16.8', { stroke: P.woodDeep, sw: 1.6 }));
        g.push(A.path('M-17,-13.6Q-8,-16.2 0,-14.8Q8,-16.2 17,-13.6Q8,-15 0,-14.2Q-8,-15 -17,-13.6Z', P.snow, { sw: 1.1 }));
        g.push('</g>');
        /* 눈 발자국 */
        g.push(A.ell(-27,-6,3.4,1.8, P.snowEdge, { stroke: null }));
        g.push(A.ell(-22,-3,3,1.6, P.snowEdge, { stroke: null }));
        return { svg: g.join(''), w: 82, h: 60, pinDy: 72 };
      },

      snowwell: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 26, 4.4, P.snow2, { stroke: null, opacity: 0.95 }));
        g.push(A.rrect(-20, -40, 5, 18, 2, P.woodDark, { sw: 1.8 }));
        g.push(A.rrect(15, -40, 5, 18, 2, P.woodDark, { sw: 1.8 }));
        g.push(A.path('M-28,-38Q0,-54 28,-38Q28,-34 24,-34Q0,-46 -24,-34Q-28,-34 -28,-38Z', P.woodDark));
        g.push(A.path('M-29,-38Q0,-55 29,-38Q0,-47 -29,-38Z', P.snow, { sw: 1.5 }));
        /* 돌 몸통 */
        g.push(A.path('M-21,-28Q-21,-21 0,-18Q21,-21 21,-28L21,-8Q0,-1 -21,-8Z', P.rock));
        g.push(A.line('M-21,-18h42M-21,-13h42', { stroke: P.lnSoft, sw: 1.1, opacity: 0.8 }));
        g.push(A.line('M-11,-23l0,-9M7,-23l0,-9', { stroke: P.lnSoft, sw: 1.1 }));
        /* 얼음이 덮인 수면 + 눈 테두리 */
        g.push(A.ell(0, -28, 21, 6, P.cream, { sw: 1.8 }));
        g.push(A.ell(0, -28, 14, 3.4, P.ice, { sw: 1.4 }));
        g.push(A.line('M-21,-28Q-10,-34.6 0,-32.2Q12,-34.6 21,-28', { stroke: P.snow, sw: 3.2 }));
        /* 두레박 */
        g.push(A.line('M0,-45v9', { stroke: P.woodDeep, sw: 1.2 }));
        g.push(A.path('M-4.5,-36L4.5,-36L3,-28L-3,-28Z', P.wood, { sw: 1.6 }));
        g.push(A.ell(0, -36, 4.5, 1.4, P.snow, { sw: 1.1 }));
        /* 발밑 눈 */
        g.push(A.path('M-24,-3Q-12,-9 0,-6Q12,-9 24,-3Q12,1 0,1Q-12,1 -24,-3Z', P.snow, { sw: 1.4 }));
        return { svg: g.join(''), w: 60, h: 60, pinDy: 72 };
      },

      snowlog: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 34, 5, P.snow2, { stroke: null, opacity: 0.95 }));
        /* 통나무 몸통 */
        g.push(A.path('M-38,-27Q-40,-4 -30,-3L28,-3Q36,-4 36,-15Q36,-26 28,-27Z', P.woodDark));
        /* 나이테 단면 */
        g.push(A.path('M28,-28Q36,-25 36,-15Q36,-4 28,-3Q22,-3 22,-15Q22,-27 28,-28Z', P.wood));
        g.push(A.ell(28, -15, 5.4, 9, P.cream, { sw: 1.6 }));
        g.push(A.ell(28, -15, 2.2, 4, P.woodDeep, { sw: 1.2 }));
        /* 껍질 결 */
        g.push(A.line('M-30,-21q6,-3 12,0', { stroke: P.woodDeep, sw: 1.4 }));
        g.push(A.line('M-16,-10q7,-3 14,0', { stroke: P.woodDeep, sw: 1.4 }));
        g.push(A.line('M-31,-14q5,-2 9,0', { stroke: P.woodDeep, sw: 1.3 }));
        /* 눈 덮인 윗면 */
        g.push(A.path('M-38,-27Q-34,-36 -22,-36Q-14,-40 -4,-38Q6,-42 14,-38Q24,-38 30,-33Q35,-31 36,-27Q16,-32 0,-29.4Q-18,-32 -38,-27Z', P.snow, { sw: 1.6 }));
        g.push(A.ell(-24, -33.4, 6.4, 2.4, P.snow, { sw: 1.2 }));
        /* 호랑가시 한 줌 */
        g.push(A.line('M-24,-29q4,-6 9,-3', { stroke: P.pineDeep, sw: 1.8 }));
        g.push(A.circ(-22.4, -31.4, 2, P.berry, { sw: 1.1 }));
        g.push(A.circ(-17, -34, 1.6, P.berry, { sw: 1 }));
        return { svg: g.join(''), w: 82, h: 44, pinDy: 58 };
      }
    },

    /* ⑨ 지형별 크기·연출 위치 보정 (새 지형은 기본값이 없으니 여기서 잡는다)
     * 크기는 기본 지형(30~62)에 맞춰 두어 번호 배지가 위 지형을 침범하지 않게 한다. */
    tune: {
      scale: {
        holly: 0.83, xmastree: 0.61, snowrock: 0.86, snowman: 0.56, icebridge: 0.79,
        gifts: 0.66, cabin: 0.65, sled: 0.64, snowwell: 0.60, snowlog: 0.70
      },
      /* 미판매 자리의 '?' 말풍선 위치 [dx, dy] — 지형 윗면 바로 위 */
      earOff: {
        holly: [10, -34], xmastree: [24, -56], snowrock: [16, -30], snowman: [20, -34],
        icebridge: [6, -32], gifts: [18, -32], cabin: [30, -50], sled: [20, -30],
        snowwell: [16, -30], snowlog: [18, -25]
      },
      /* 토벌중일 때 캐릭터가 서는 위치 [dx, dy] */
      busyOff: {
        holly: [0, 0], xmastree: [0, 1], snowrock: [0, 0], snowman: [0, 1],
        icebridge: [0, -14], gifts: [0, 1], cabin: [0, 1], sled: [0, 1],
        snowwell: [0, 3], snowlog: [0, 0]
      }
    }
  }
};

/* 테마 꺼내기 — 없으면 기본(meadow)으로 안전하게 떨어진다 */
window.THEMES.get = function (id) { return window.THEMES[id] || window.THEMES.meadow; };
