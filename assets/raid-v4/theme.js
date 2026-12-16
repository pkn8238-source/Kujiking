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
window.R4THEMES = {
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
      { id: 'fox', name: '여우', color: 'pink', weapon: 'star_wand', sprite: '/assets/raid-v4/characters/fox.png', w: 327, h: 394 },
      { id: 'raccoon', name: '너구리', color: 'blue', weapon: 'star_spear', sprite: '/assets/raid-v4/characters/raccoon.png', w: 334, h: 372 },
      { id: 'pig', name: '돼지', color: 'yellow', weapon: 'star_hammer', sprite: '/assets/raid-v4/characters/pig.png', w: 332, h: 365 }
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
      { id: 'fox', name: '여우', color: 'pink', weapon: 'star_wand', sprite: '/assets/raid-v4/characters/fox.png', w: 327, h: 394 },
      { id: 'raccoon', name: '너구리', color: 'blue', weapon: 'star_spear', sprite: '/assets/raid-v4/characters/raccoon.png', w: 334, h: 372 },
      { id: 'pig', name: '돼지', color: 'yellow', weapon: 'star_hammer', sprite: '/assets/raid-v4/characters/pig.png', w: 332, h: 365 }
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
        const A = window.R4ART, P = A.P, g = [];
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
  },

  gyaru: {
    id: 'gyaru',
    name: '치이카와 갸루 세트',
    note: '9090 블랙×핫핑크 네온 시부야 밤거리 12곳',
    world: { w: 356, h: 536 },

    /* ① 색 — 딥네이비·차콜 밤거리 + 핫핑크 네온 + 레오파드 · 실버체인 */
    palette: {
      ln: '#2A0B1C', lnSoft: '#7B3F5E',
      paper: '#150F22', ground: '#0C0816',
      grassPale: '#1A1327', grass: '#221A31', grassDeep: '#241636',
      sky: '#0A0718', skyEdge: '#2A1140', hill: '#140E24',
      water: '#1B1430', waterDeep: '#100B1E',
      rock: '#2C2438', rockDark: '#1B1726',
      wood: '#8A5C3B', woodDark: '#6A4229', woodDeep: '#452816',
      white: '#FFFFFF', cream: '#FFF1D8',
      pink: '#FF5BB5', pinkSoft: '#FFB3DA', pinkDeep: '#E8197F',
      yellow: '#FFD86B', yellowDeep: '#F2A93B',
      blue: '#8FC6FF', violet: '#C9A8FF',
      text: '#2A0A1C', subtext: '#8A6C7C', shadow: '#07050D',
      /* 갸루 전용 키 */
      hot: '#FF2E93', hotSoft: '#FF8FC8', hotDeep: '#D4006B',
      lilac: '#C9A8FF', lilacDeep: '#9B6BE8',
      mint: '#8FF0D8', gold: '#FFD166', goldDeep: '#E9A93C',
      leopard: '#E7A85C', leopardDeep: '#3A2314', leopardPale: '#FBE4C0',
      denim: '#3E5AA8', silver: '#E8E4F0', neon: '#FF2E93',
      night: '#070512', nightMid: '#150E26', nightDeep: '#04030A',
      asphalt: '#191421', asphaltLit: '#3A2A4C', wine: '#5B0E33',
      glass: '#2A2244', blackShop: '#120C20'
    },

    /* ② 배경 — 시부야 스크램블 교차로 밤거리: 밤하늘·네온 빌딩·사선 보도·대각선 횡단보도·좌우 상점가 골목 */
    bg: {
      defs:
        '<linearGradient id="gysky" gradientUnits="userSpaceOnUse" x1="0" y1="-90" x2="0" y2="240">' +
          '<stop offset="0" stop-color="#04030C"/><stop offset="0.36" stop-color="#0A0718"/>' +
          '<stop offset="0.64" stop-color="#190B2B"/><stop offset="0.86" stop-color="#38113A"/>' +
          '<stop offset="1" stop-color="#571539"/></linearGradient>' +
        '<radialGradient id="gyglow" gradientUnits="userSpaceOnUse" cx="178" cy="212" r="230">' +
          '<stop offset="0" stop-color="#FF3D98" stop-opacity="0.40"/>' +
          '<stop offset="0.46" stop-color="#C01C74" stop-opacity="0.18"/>' +
          '<stop offset="1" stop-color="#5B0E33" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="gypave" gradientUnits="userSpaceOnUse" x1="0" y1="248" x2="0" y2="306">' +
          '<stop offset="0" stop-color="#2B2739"/><stop offset="0.45" stop-color="#1E1C2B"/>' +
          '<stop offset="1" stop-color="#14121C"/></linearGradient>' +
        '<linearGradient id="gypave2" gradientUnits="userSpaceOnUse" x1="0" y1="446" x2="0" y2="560">' +
          '<stop offset="0" stop-color="#2A2639"/><stop offset="0.5" stop-color="#1C1928"/>' +
          '<stop offset="1" stop-color="#111017"/></linearGradient>' +
        '<linearGradient id="gyroad" gradientUnits="userSpaceOnUse" x1="0" y1="292" x2="0" y2="470">' +
          '<stop offset="0" stop-color="#211E2D"/><stop offset="0.55" stop-color="#161320"/>' +
          '<stop offset="1" stop-color="#0A0910"/></linearGradient>' +
        '<linearGradient id="gyside" gradientUnits="userSpaceOnUse" x1="0" y1="290" x2="0" y2="450">' +
          '<stop offset="0" stop-color="#262233"/><stop offset="1" stop-color="#14121C"/></linearGradient>' +
        '<radialGradient id="gypool" cx="0.5" cy="0.5" r="0.5">' +
          '<stop offset="0" stop-color="#FF4FA8" stop-opacity="0.55"/>' +
          '<stop offset="0.55" stop-color="#FF2E93" stop-opacity="0.16"/>' +
          '<stop offset="1" stop-color="#FF2E93" stop-opacity="0"/></radialGradient>' +
        '<radialGradient id="gywarm" cx="0.5" cy="0.5" r="0.5">' +
          '<stop offset="0" stop-color="#FFE9BE" stop-opacity="0.62"/>' +
          '<stop offset="1" stop-color="#FFD166" stop-opacity="0"/></radialGradient>',
      base: 'ground',
      sky: { fill: 'url(#gysky)', h: 560 },
      glow: { id: 'gyglow', x: 178, y: 214, rx: 250, ry: 140 },
      /* 별 [x, y, r, 투명도] */
      stars: [
        [22, 26, 1.2, 0.75], [58, 17, 1.0, 0.6], [96, 42, 1.4, 0.8], [140, 13, 1.0, 0.55],
        [196, 34, 1.2, 0.7], [232, 11, 1.0, 0.5], [268, 45, 1.3, 0.75], [306, 21, 1.0, 0.6],
        [338, 54, 1.2, 0.7], [176, 66, 1.0, 0.45], [74, 74, 1.1, 0.5], [286, 88, 1.0, 0.45],
        [14, 98, 1.2, 0.4], [342, 112, 1.0, 0.4], [120, 90, 0.9, 0.35], [214, 100, 0.9, 0.3]
      ],
      /* 먼 스카이라인 실루엣 (건물 뒤로 삐죽 보이는 원경) */
      hills: [
        { d: 'M-280,196L-280,150L-250,150L-250,120L-222,120L-222,142L-190,142L-190,106L-158,106L-158,134L-128,134L-128,96L-96,96L-96,130L-64,130L-64,110L-30,110L-30,146L2,146L2,118L36,118L36,152L70,152L70,124L104,124L104,158L138,158L138,104L172,104L172,140L206,140L206,120L240,120L240,150L274,150L274,112L308,112L308,146L342,146L342,124L376,124L376,150L616,150L616,720L-280,720Z',
          fill: '#1B1236', opacity: 1 },
        { d: 'M-280,210L-280,176L-244,176L-244,158L-206,158L-206,182L-166,182L-166,150L-124,150L-124,186L-84,186L-84,164L-40,164L-40,192L4,192L4,160L48,160L48,194L92,194L92,168L136,168L136,198L180,198L180,166L224,166L224,196L268,196L268,170L312,170L312,198L356,198L356,178L616,178L616,720L-280,720Z',
          fill: '#120C26', opacity: 1 }
      ],
      /* 네온 빌딩 — 뒤줄 4채를 스팟(네온간판·가라오케·109·하트) 자리에 맞춰 세우고 앞쪽으로 살짝 튜어나온 모서리 건물을 양옆에 둔다 */
      blocks: [
        { x: -54, y: 60, w: 74, h: 190, fill: '#120C22', edge: '#3E1B3E', win: { c: 3, r: 10, color: '#FF9AD2', dim: '#1B1228', lit: 0.26, wseed: 2, wr: 0.36, hr: 0.32 } },
        { x: 22, y: 104, w: 104, h: 146, fill: '#191130', edge: '#5B2450', win: { c: 5, r: 9, color: '#FF7CC0', dim: '#241636', lit: 0.34, wseed: 7, wr: 0.38, hr: 0.34 } },
        { x: 128, y: 120, w: 62, h: 130, fill: '#130D22', edge: '#4A1F44', win: { c: 3, r: 8, color: '#FFD166', dim: '#181028', lit: 0.3, wseed: 11, wr: 0.36, hr: 0.32 } },
        { x: 194, y: 86, w: 96, h: 164, fill: '#1B1233', edge: '#6B2A5A', win: { c: 5, r: 10, color: '#FF9AD2', dim: '#261838', lit: 0.36, wseed: 13, wr: 0.38, hr: 0.34 } },
        { x: 294, y: 108, w: 112, h: 142, fill: '#181029', edge: '#5B2450', win: { c: 5, r: 9, color: '#FFC46B', dim: '#241636', lit: 0.3, wseed: 19, wr: 0.38, hr: 0.34 } }
      ],
      /* 세로 네온관 — 건물 모서리 장식 (가로 일자선은 없앴다) */
      neonLines: [
        { d: 'M128,120V250', color: '#FF2E93', sw: 1.2, op: 0.7 },
        { d: 'M190,120V250', color: '#FF5BB5', sw: 1.0, op: 0.5 },
        { d: 'M294,110V250', color: '#FF2E93', sw: 1.1, op: 0.62 },
        { d: 'M22,104V250', color: '#FF8FC8', sw: 1.0, op: 0.45 }
      ],
      /* 보도·골목·차도 — 일자 가로줄 대신 곡선 연석과 사선 면 */
      patches: [
        /* 먼 쪽 보도(건물 앞) */
        { d: 'M-280,250 L660,250 L660,281 Q178,350 -280,283 Z', fill: 'url(#gypave)', opacity: 1 },
        /* 왼쪽 상점가 골목 보도 */
        { d: 'M-280,283 L100,315 L68,446 Q24,458 -280,438 Z', fill: 'url(#gyside)', opacity: 1 },
        /* 오른쪽 상점가 골목 보도 */
        { d: 'M660,283 L256,315 L288,446 Q336,457 660,424 Z', fill: 'url(#gyside)', opacity: 1 },
        /* 교차로 차도 (아래쪽 연석 밑으로까지 그려 앞 보도가 덮게) */
        { d: 'M100,315 Q178,321 256,315 L296,480 Q178,520 60,480 Z', fill: 'url(#gyroad)', opacity: 1 },
        /* 앞 보도(가까운 쪽) — 곡선으로 휘는 연석 */
        { d: 'M-280,428 Q178,520 660,424 L660,720 L-280,720 Z', fill: 'url(#gypave2)', opacity: 1 }
      ],
      /* 보도블록 — 보도 모양(clip) 안에서 소실점으로 좁아지는 타일 */
      tiles: [
        { clip: 'M-280,250 L660,250 L660,281 Q178,350 -280,283 Z', y0: 250, y1: 345, vx: 178, vy: 188, rows: 4, cols: 16, line: '#413D52', sw: 1, op: 0.34 },
        { clip: 'M-280,283 L100,315 L68,446 Q24,458 -280,438 Z', y0: 300, y1: 452, vx: 178, vy: 190, rows: 6, cols: 14, line: '#484457', sw: 1, op: 0.3 },
        { clip: 'M660,283 L256,315 L288,446 Q336,457 660,424 Z', y0: 300, y1: 452, vx: 178, vy: 190, rows: 6, cols: 14, line: '#484457', sw: 1, op: 0.3 },
        { clip: 'M-280,428 Q178,520 660,424 L660,720 L-280,720 Z', y0: 428, y1: 560, vx: 178, vy: 360, rows: 5, cols: 12, line: '#4C485C', sw: 1.1, op: 0.36 }
      ],
      /* 대각선 횡단보도(시부야 스크램블) — 차도 위 사선 흰 줄 2개가 X자로 교차 */
      zebra: [
        { c: [166, 376], len: 190, wid: 30, ang: -33, n: 14, ratio: 0.4, color: '#FFEAF6', op: 0.62, fade: true },
        { c: [186, 373], len: 172, wid: 30, ang: -147, n: 12, ratio: 0.4, color: '#FFEAF6', op: 0.62, fade: true }
      ],      /* 곡선 연석 네온 라인 — 먼 보도·좌우 골목 경계·앞 보도 */
      curbs: [
        { d: 'M660,281 Q178,350 -280,283', color: '#FF3D98', sw: 1.5, op: 0.85 },
        { d: 'M100,315 L68,446', color: '#FF5BB5', sw: 1.1, op: 0.5 },
        { d: 'M256,315 L288,446', color: '#FF5BB5', sw: 1.1, op: 0.5 },
        { d: 'M-280,428 Q178,520 660,424', color: '#FF2E93', sw: 1.7, op: 0.88 }
      ],
      /* 전구줄 [x1,y1,x2,y2,sag,bulbs,r,bulb] — 두 번째는 건물 사이를 비스듬히 가로지른다 */
      wires: [
        { x1: -20, y1: 86, x2: 376, y2: 100, sag: 12, bulbs: 9, r: 1.7, bulb: '#FFD166', color: '#3A2A4C' },
        { x1: -20, y1: 176, x2: 376, y2: 214, sag: 16, bulbs: 9, r: 1.3, bulb: '#FF8FC8', color: '#3A2A4C', op: 0.65 }
      ],
      /* 바닥 네온 번짐 [x,y,rx,ry,op,(gradId)] */
      pools: [
        [60, 302, 48, 14, 0.5], [160, 306, 54, 15, 0.42], [250, 302, 46, 13, 0.4],
        [233, 300, 42, 11, 0.32, 'gywarm'],
        [178, 372, 96, 36, 0.12], [126, 420, 40, 11, 0.28], [236, 416, 40, 11, 0.26],
        [85, 506, 62, 17, 0.3], [178, 508, 68, 18, 0.28], [290, 502, 62, 17, 0.3]
      ],
      /* 거리 소품·좌우 상점가·물웅덩이 (장식) — 스팟 빈 틈에만 배치 */
      extra:
        /* 건물 1층 상가 띠 + 불 켜진 쇼윈도 */
        '<rect x="-280" y="236" width="660" height="14" fill="#0B0716" opacity="0.88"/>' +
        '<g opacity="0.85">' +
          '<rect x="30" y="240" width="34" height="5" rx="1.5" fill="#FF8FC8" opacity="0.55"/>' +
          '<rect x="72" y="240" width="22" height="5" rx="1.5" fill="#FFD166" opacity="0.5"/>' +
          '<rect x="136" y="240" width="30" height="5" rx="1.5" fill="#FF5BB5" opacity="0.55"/>' +
          '<rect x="204" y="240" width="26" height="5" rx="1.5" fill="#8FF0D8" opacity="0.4"/>' +
          '<rect x="238" y="240" width="34" height="5" rx="1.5" fill="#FF8FC8" opacity="0.55"/>' +
          '<rect x="304" y="240" width="30" height="5" rx="1.5" fill="#FFD166" opacity="0.5"/>' +
          '<rect x="340" y="240" width="20" height="5" rx="1.5" fill="#FF5BB5" opacity="0.5"/>' +
        '</g>' +
        /* 왼쪽 상점가 골목 — 처마(어닝)·진열창·세로 네온 간판 */
        '<g opacity="0.97">' +
          '<path d="M-8,300 L40,306 L35,432 L-8,436 Z" fill="#171029" stroke="#4A2450" stroke-width="1"/>' +
          '<path d="M-8,314 L46,319 L44,331 L-8,327 Z" fill="#FF5BB5" opacity="0.8"/>' +
          '<path d="M2,315 L11,316 L10,328 L1,327.4 Z" fill="#FFF1D8" opacity="0.55"/>' +
          '<path d="M22,317.2 L31,318.2 L30,330 L21,329.4 Z" fill="#FFF1D8" opacity="0.55"/>' +
          '<rect x="2" y="340" width="25" height="30" rx="2.5" fill="#2A2244" stroke="#FF8FC8" stroke-width="1.1"/>' +
          '<path d="M6,364 L12,344" stroke="#FF8FC8" stroke-width="2.4" opacity="0.3"/>' +
          '<rect x="3" y="382" width="23" height="30" rx="2.5" fill="#2A2244" stroke="#FF5BB5" stroke-width="1" opacity="0.9"/>' +
          '<path d="M7,406 L12,388" stroke="#FF5BB5" stroke-width="2" opacity="0.3"/>' +
          '<rect x="24" y="282" width="11" height="32" rx="2" fill="#0C0818" stroke="#FF2E93" stroke-width="1"/>' +
          '<circle cx="29.5" cy="291" r="2.2" fill="#FF8FC8"/><circle cx="29.5" cy="298" r="2.2" fill="#FF5BB5"/><circle cx="29.5" cy="305" r="2.2" fill="#FFD166"/>' +
          '<rect x="10" y="396" width="10" height="28" rx="2" fill="#0C0818" stroke="#8FF0D8" stroke-width="0.9"/>' +
          '<circle cx="15" cy="404" r="2" fill="#8FF0D8"/><circle cx="15" cy="411" r="2" fill="#C9A8FF"/><circle cx="15" cy="418" r="2" fill="#FFD166"/>' +
        '</g>' +
        /* 오른쪽 상점가 골목 — 라일락·민트 어닝과 진열창, 세로 간판 */
        '<g opacity="0.97">' +
          '<path d="M366,304 L320,309 L325,432 L366,436 Z" fill="#151026" stroke="#4A2450" stroke-width="1"/>' +
          '<path d="M368,318 L314,322 L316,334 L368,331 Z" fill="#C9A8FF" opacity="0.72"/>' +
          '<path d="M326,321 L335,320.4 L336,332.6 L327,333 Z" fill="#FFF1D8" opacity="0.5"/>' +
          '<path d="M346,319.6 L355,319 L356,331 L347,331.6 Z" fill="#FFF1D8" opacity="0.5"/>' +
          '<rect x="332" y="344" width="24" height="30" rx="2.5" fill="#2A2244" stroke="#C9A8FF" stroke-width="1.1"/>' +
          '<path d="M352,368 L347,348" stroke="#C9A8FF" stroke-width="2.4" opacity="0.3"/>' +
          '<rect x="334" y="386" width="22" height="28" rx="2.5" fill="#2A2244" stroke="#8FF0D8" stroke-width="1"/>' +
          '<path d="M352,408 L348,390" stroke="#8FF0D8" stroke-width="2" opacity="0.3"/>' +
        '</g>' +
        /* 9090 자판기 (앞 보도 오른쪽 끝) */
        '<g transform="translate(337 500)" opacity="0.95">' +
          '<ellipse cx="0" cy="1" rx="17" ry="3" fill="#07050D" opacity="0.6"/>' +
          '<rect x="-14" y="-48" width="28" height="48" rx="2.5" fill="#120C1E" stroke="#FF2E93" stroke-width="1.2"/>' +
          '<rect x="-10.5" y="-44" width="21" height="23" rx="1.5" fill="#FF8FC8" opacity="0.2"/>' +
          '<g fill="#FFD166" opacity="0.92">' +
            '<rect x="-8" y="-41" width="4.4" height="6.4" rx="1"/><rect x="-1.6" y="-41" width="4.4" height="6.4" rx="1"/>' +
            '<rect x="4.8" y="-41" width="4.4" height="6.4" rx="1"/></g>' +
          '<rect x="-9" y="-32" width="18" height="9" rx="1.2" fill="#FF2E93" opacity="0.45"/>' +
          '<rect x="-10.5" y="-44" width="21" height="23" rx="1.5" fill="none" stroke="#FF5BB5" stroke-width="0.7" opacity="0.55"/>' +
          '<rect x="-7" y="-16" width="14" height="5" rx="1.4" fill="#3A2A4C"/>' +
          '<circle cx="9" cy="-7" r="2.2" fill="#FFD166"/>' +
        '</g>' +
        /* 자전거 (오른쪽 골목 상점 앞) */
        '<g transform="translate(336 400) scale(0.92)" opacity="0.9" fill="none" stroke="#FF8FC8" stroke-width="1.3" stroke-linecap="round">' +
          '<ellipse cx="0" cy="1" rx="18" ry="2.6" fill="#07050D" stroke="none" opacity="0.5"/>' +
          '<circle cx="-11" cy="-8" r="8"/><circle cx="11" cy="-8" r="8"/>' +
          '<path d="M-11,-8L-2,-20H7L11,-8M-2,-20L5,-8M-2,-20L-7,-25M7,-20H12"/>' +
        '</g>' +
        /* P 표지판 (앞 보도 왼쪽) */
        '<g transform="translate(30 492)" opacity="0.85">' +
          '<line x1="0" y1="0" x2="0" y2="-42" stroke="#8E84A0" stroke-width="1.8"/>' +
          '<rect x="-7.5" y="-53" width="15" height="12" rx="2" fill="#120C1E" stroke="#FF2E93" stroke-width="1"/>' +
          '<text x="0" y="-44.4" font-size="8.4" font-weight="900" fill="#FFF2FA" text-anchor="middle" font-family="Pretendard, sans-serif">P</text>' +
        '</g>' +
        /* 라바콘 (앞 보도 왼쪽 연석 안) */
        '<g transform="translate(136 451)" opacity="0.92">' +
          '<ellipse cx="0" cy="1" rx="8" ry="2" fill="#07050D" opacity="0.55"/>' +
          '<path d="M0,-15L6.4,-1H-6.4Z" fill="#FF5BB5" stroke="#D4006B" stroke-width="0.9"/>' +
          '<rect x="-7.6" y="-2.4" width="15.2" height="3.2" rx="1.4" fill="#FF8FC8"/>' +
          '<path d="M-2.6,-8.6H2.6" stroke="#FFF2FA" stroke-width="1.5" stroke-linecap="round"/>' +
        '</g>' +
        /* 물웅덩이·네온 반짝임 (차도·앞 보도 빈 곳) */
        '<g opacity="0.9">' +
          '<ellipse cx="140" cy="422" rx="22" ry="5" fill="url(#gypool)" opacity="0.5"/>' +
          '<ellipse cx="224" cy="340" rx="16" ry="4" fill="url(#gypool)" opacity="0.45"/>' +
          '<ellipse cx="178" cy="400" rx="18" ry="4.4" fill="url(#gypool)" opacity="0.4"/>' +
          '<ellipse cx="318" cy="300" rx="14" ry="3.4" fill="url(#gypool)" opacity="0.45"/>' +
          '<ellipse cx="212" cy="486" rx="24" ry="5.4" fill="url(#gypool)" opacity="0.4"/>' +
          '<ellipse cx="240" cy="392" rx="10" ry="3" fill="#0D0A16" stroke="#4B3566" stroke-width="1"/>' +
          '<ellipse cx="240" cy="392" rx="5.6" ry="1.8" fill="none" stroke="#3A2A4C" stroke-width="0.8"/>' +
        '</g>',
      clouds: [],
      stream: [],
      tufts: [],
      flowers: [],
      /* 떠 있는 하트 [x, y, 크기, 투명도] — 테마가 neon:true 면 네온관으로 그린다 */
      hearts: [
        [16, 150, 0.8, 0.34], [344, 168, 0.9, 0.32], [124, 28, 0.6, 0.26], [296, 178, 0.7, 0.26],
        [118, 330, 0.6, 0.22], [236, 210, 0.55, 0.2], [44, 472, 0.6, 0.2]
      ],
      neonHearts: true,
      /* 반짝 가루 [x, y, r, opacity] */
      bokeh: [
        [64, 62, 2.6, 0.8], [232, 36, 2.0, 0.6], [306, 60, 2.4, 0.55], [18, 158, 1.8, 0.45],
        [128, 100, 1.6, 0.45], [268, 222, 2.0, 0.4], [334, 286, 1.8, 0.35], [38, 250, 1.8, 0.35]
      ],
      sparkles: [
        [96, 196, 2.2], [210, 250, 2.0], [108, 340, 1.8], [338, 268, 2.1],
        [150, 336, 1.7], [276, 392, 1.6], [24, 116, 1.8], [330, 406, 1.8]
      ]
    },

    /* ③ 지형 12칸 — 시부야 스크램블 교차로 + 좌우 상점가 골목의 사선·엇갈림 배치
     *   위(먼 거리)=옥상 네온·가라오케·109 쇼윈도·하트 네온 → 가운데=도로·대각선 횡단보도 주변
     *   프리쿠라·크레페·타피오카·하트 가로등 → 앞(가까운 보도)=레오파드 가판대·쇼핑백·가챠·폰케이스
     *   x·y 를 줄마다 어긋나게 두어(지그재그) 핀·말풍선·토벌대가 서로 겹치지 않게 했다. */
    spots: [
      { no: 1, spot_id: 's01', terrain: 'neon9090', label: '9090 네온간판', x: 0.185, y: 0.250, hint: '간판 뒤가 수상해!' },
      { no: 2, spot_id: 's02', terrain: 'karaoke', label: '가라오케 간판', x: 0.420, y: 0.226, hint: '노래방 간판 뒤를 봐!' },
      { no: 3, spot_id: 's03', terrain: 'heartneon', label: '하트 네온', x: 0.845, y: 0.222, hint: '하트가 반짝반짝!' },
      { no: 4, spot_id: 's04', terrain: 'boutique109', label: '109 쇼윈도', x: 0.655, y: 0.285, hint: '쇼윈도 안이 캄캄!' },
      { no: 5, spot_id: 's05', terrain: 'purikura', label: '프리쿠라', x: 0.150, y: 0.481, hint: '부스 안을 봐!' },
      { no: 6, spot_id: 's06', terrain: 'crepe', label: '크레페 가판대', x: 0.455, y: 0.484, hint: '크레페 사이로 보여!' },
      { no: 7, spot_id: 's07', terrain: 'leopardstand', label: '레오파드 가판대', x: 0.160, y: 0.728, hint: '파우치 속에 숨었나?' },
      { no: 8, spot_id: 's08', terrain: 'tapioca', label: '타피오카 가게', x: 0.700, y: 0.510, hint: '컵 뒤에 뭔가 있어!' },
      { no: 9, spot_id: 's09', terrain: 'heartlamp', label: '하트 가로등', x: 0.855, y: 0.630, hint: '가로등 아래가 수상해!' },
      { no: 10, spot_id: 's10', terrain: 'bags', label: '쇼핑백 진열', x: 0.220, y: 0.945, hint: '쇼핑백 속을 봐!' },
      { no: 11, spot_id: 's11', terrain: 'gacha', label: '가챠 머신', x: 0.480, y: 0.895, hint: '캡슐 사이에 숨어!' },
      { no: 12, spot_id: 's12', terrain: 'phonecase', label: '폰케이스 가판', x: 0.800, y: 0.905, hint: '폰케이스 뒤에 있어!' }
    ],

    /* ④ 토벌대 — 원본 누끼 그대로 */
    characters: [
      { id: 'fox', name: '여우', color: 'pink', weapon: 'star_wand', sprite: '/assets/raid-v4/characters/fox.png', w: 327, h: 394 },
      { id: 'raccoon', name: '너구리', color: 'blue', weapon: 'star_spear', sprite: '/assets/raid-v4/characters/raccoon.png', w: 334, h: 372 },
      { id: 'pig', name: '돼지', color: 'yellow', weapon: 'star_hammer', sprite: '/assets/raid-v4/characters/pig.png', w: 332, h: 365 }
    ],

    /* ⑤ 문구 */
    text: {
      boardTitle: '치이카와 갸루 세트 토벌전',
      busy: '토벌중...',
      count: '두근두근!',
      idle: '?',
      hintDefault: '무언가 숨어 있어!'
    },

    /* ⑥ 수색 모달 — 밤거리 칸 */
    deck: {
      sky: '#1B1330', h1: '#170F26', h2: '#120C1E',
      g1: '#1E1630', g2: '#191226', g3: '#141020', ring: '#3B2454',
      floorTop: '#251B3A', floor1: '#1A1330', floor2: '#110D20'
    },

    /* ⑦ 수색 연출 — 떨어지는 네온 하트 */
    fx: { leaf: ['#FF2E93', '#FF8FC8', '#FFD166'], flakes: 'heart' },

    /* ⑧ 이 테마 전용 지형 그림 12종 — 9090 시부야 밤거리 */
    terrainArt: {
      /* 1. 9090 네온간판 — 옥상에 세운 블랙×핫핑크 간판 */
      neon9090: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.line('M-24,-2L-24,-18M24,-2L24,-18M-31,-18H31', { stroke: P.silver, sw: 2.2, opacity: 0.9 }));
        g.push(A.path('M-32,-18L-32,-52Q-32,-56 -28,-56H28Q32,-56 32,-52V-18Z', '#0B0714', { stroke: P.hotDeep, sw: 1.4 }));
        g.push(A.neonPath('M-26,-22V-49Q-26,-51 -24,-51H24Q26,-51 26,-49V-22Q26,-20 24,-20H-24Q-26,-20 -26,-22Z', P.hot, { sw: 1.5 }));
        g.push(A.neonText(0, -30, '9090', { size: 17, color: P.hot, core: '#FFF0F8' }));
        g.push(A.neonHeart(-22, -58, 3.4, P.pinkSoft, { sw: 1.1 }));
        g.push(A.neonHeart(23, -55, 2.8, P.hot, { sw: 1.1 }));
        g.push(A.sparkle(35, -44, 2.6, P.hotSoft, 0.9));
        g.push(A.sparkle(-35, -30, 2.0, P.white, 0.8));
        return { svg: g.join(''), w: 74, h: 60, pinDy: 72 };
      },

      /* 2. 가라오케 세로 네온 간판 */
      karaoke: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.line('M0,0V-14', { stroke: P.silver, sw: 2.4 }));
        g.push(A.path('M-12,-14L-12,-70Q-12,-73 -9,-73H9Q12,-73 12,-70V-14Z', '#0C0818', { stroke: P.pinkDeep, sw: 1.3 }));
        g.push(A.neonPath('M-8,-18V-66Q-8,-68 -6,-68H6Q8,-68 8,-66V-18Z', P.hot, { sw: 1.2 }));
        ['노', '래', '방'].forEach((ch, i) => g.push(A.neonText(0, -52 + i * 15, ch, { size: 11.4, color: P.pinkSoft, core: '#FFF2FA' })));
        g.push(A.neonHeart(0, -66, 2.4, P.hot, { sw: 0.9 }));
        g.push(A.sparkle(16, -36, 2.2, P.hotSoft, 0.85));
        g.push(A.sparkle(-15, -58, 1.8, P.white, 0.7));
        return { svg: g.join(''), w: 34, h: 76, pinDy: 88 };
      },

      /* 3. 하트 네온 사인 */
      heartneon: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 14, 3, P.shadow, { stroke: null, opacity: 0.5 }));
        g.push(A.line('M0,0V-24', { stroke: P.silver, sw: 2.4 }));
        g.push(A.rrect(-7, -4, 14, 4, 1.6, P.asphaltLit, { stroke: P.pinkDeep, sw: 1 }));
        g.push(A.ell(0, -46, 16, 13, P.hotSoft, { stroke: null, opacity: 0.16 }));
        g.push(A.neonHeart(0, -44, 14, P.hot, { sw: 2.2 }));
        g.push(A.neonHeart(0, -44, 7.5, P.pinkSoft, { sw: 1.1, opacity: 0.65 }));
        g.push(A.sparkle(15, -58, 2.8, P.white, 0.85));
        g.push(A.sparkle(-14, -54, 2.0, P.hotSoft, 0.75));
        g.push(A.neonPath('M-26,-26H26', P.pinkDeep, { sw: 1.2, opacity: 0.7 }));
        return { svg: g.join(''), w: 48, h: 66, pinDy: 78 };
      },

      /* 4. 109 부티크 쇼윈도 */
      boutique109: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.path('M-36,-66H36V0H-36Z', '#120C20', { stroke: P.pinkDeep, sw: 1.2 }));
        g.push(A.path('M-36,-66H36V-52H-36Z', P.hot, { stroke: P.hotDeep, sw: 1.2 }));
        g.push(A.neonText(0, -55, '109', { size: 10.5, color: '#FFFFFF', core: '#FFFFFF' }));
        /* 어닝 */
        g.push(A.path('M-34,-52H34L30,-45H-30Z', P.leopard, { stroke: P.leopardDeep, sw: 1.1 }));
        for (let i = 0; i < 6; i++) {
          g.push(A.circ(-25 + i * 10, -48.6, 1.5, P.leopardDeep, { stroke: null }));
        }
        /* 쇼윈도 */
        g.push(A.rrect(-30, -42, 44, 34, 2, P.glass, { stroke: P.pinkSoft, sw: 1.2 }));
        g.push(A.line('M-24,-10L-10,-40', { stroke: P.hotSoft, sw: 3.2, opacity: 0.22 }));
        g.push(A.line('M-15,-10L-1,-40', { stroke: P.pinkSoft, sw: 1.4, opacity: 0.18 }));
        /* 마네킹 드레스 2벌 */
        g.push(A.path('M-20,-11L-16,-29Q-16,-33 -12,-33Q-8,-33 -8,-29L-4,-11Z', P.pink, { stroke: P.hotDeep, sw: 1 }));
        g.push(A.line('M-12,-24H-8', { stroke: P.hotDeep, sw: 0.9, opacity: 0.6 }));
        g.push(A.path('M2,-11L5,-27Q5,-31 9,-31Q13,-31 13,-27L16,-11Z', P.cream, { stroke: P.pinkDeep, sw: 1 }));
        g.push(A.circ(-12, -34.6, 1.7, P.cream, { stroke: P.pinkDeep, sw: 0.8 }));
        /* 문 */
        g.push(A.rrect(18, -40, 15, 40, 2, '#0E0A18', { stroke: P.pinkSoft, sw: 1.1 }));
        g.push(A.circ(20.4, -20, 1.1, P.gold, { stroke: null }));
        /* 네온 밑줄 */
        g.push(A.neonPath('M-33,-2H33', P.hot, { sw: 1.3 }));
        return { svg: g.join(''), w: 78, h: 72, pinDy: 84 };
      },

      /* 5. 프리쿠라(스티커사진) 부스 */
      purikura: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.path('M-26,-64H22V0H-26Z', '#140D26', { stroke: P.pinkDeep, sw: 1.2 }));
        g.push(A.neonText(0, -54, '프리쿠라', { size: 7.4, color: P.pinkSoft, core: '#FFF2FA' }));
        /* 화면 */
        g.push(A.rrect(-21, -48, 38, 30, 2.5, '#FFECF6', { stroke: P.pink, sw: 1.4 }));
        g.push(A.neonHeart(-2, -33, 8.4, P.hot, { sw: 1.2 }));
        g.push(A.circ(-2, -34, 2.2, '#FFFFFF', { stroke: P.pinkDeep, sw: 0.9 }));
        g.push(A.circ(-14, -43, 1.6, P.pinkSoft, { stroke: null }));
        g.push(A.circ(11, -25, 1.4, P.pinkSoft, { stroke: null }));
        g.push(A.sparkle(13, -43, 1.8, P.hot, 0.9));
        /* 커튼 */
        g.push(A.path('M22,-62Q30,-58 30,-48V0H22Z', P.hot, { stroke: P.hotDeep, sw: 1 }));
        g.push(A.line('M26,-58V-2', { stroke: P.hotDeep, sw: 0.9, opacity: 0.55 }));
        /* 사진 스트립 */
        g.push('<g transform="rotate(-10 -36 -30)">' +
          A.rrect(-42, -40, 11, 24, 1.4, '#FFFFFF', { stroke: P.pinkDeep, sw: 0.9 }) +
          A.rrect(-40, -38, 7, 6, 0.8, P.pinkSoft, { stroke: null }) +
          A.rrect(-40, -30, 7, 6, 0.8, P.lilac, { stroke: null }) +
          A.rrect(-40, -22, 7, 4, 0.8, P.hotSoft, { stroke: null }) + '</g>');
        /* 조작대 */
        g.push(A.rrect(-16, -18, 26, 6, 2, P.silver, { stroke: P.pinkDeep, sw: 1 }));
        g.push(A.circ(0, -15, 1.6, P.hot, { stroke: P.hotDeep, sw: 0.8 }));
        g.push(A.neonPath('M-26,-2H22', P.hot, { sw: 1.1, opacity: 0.85 }));
        return { svg: g.join(''), w: 74, h: 70, pinDy: 82 };
      },

      /* 6. 크레페 가판대 */
      crepe: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.circ(-15, -4.4, 4.4, P.asphaltLit, { stroke: P.pinkSoft, sw: 1.1 }));
        g.push(A.circ(15, -4.4, 4.4, P.asphaltLit, { stroke: P.pinkSoft, sw: 1.1 }));
        g.push(A.rrect(-26, -30, 52, 26, 3, P.cream, { stroke: P.pinkDeep, sw: 1.2 }));
        g.push(A.rrect(-26, -19, 52, 6, 0, P.hot, { stroke: null, sw: 0 }));
        g.push(A.heart(-14, -25, 2.6, P.hot, { sw: 0.8 }));
        g.push(A.heart(6, -25, 2.2, P.pinkSoft, { sw: 0.8 }));
        /* 어닝 */
        g.push(A.path('M-33,-44H33L28,-51H-28Z', P.hot, { stroke: P.hotDeep, sw: 1.1 }));
        g.push(A.path('M-33,-44q5.5,4 11,0q5.5,4 11,0q5.5,4 11,0q5.5,4 11,0q5.5,4 11,0q5.5,4 11,0', 'none', { stroke: P.hotDeep, sw: 1.2 }));
        /* 크레페 콘 + 아이스크림 */
        g.push(A.path('M-7,-44L0,-64L8,-44Z', P.leopardPale, { stroke: P.leopardDeep, sw: 1.1 }));
        g.push(A.line('M-3,-46L3,-58', { stroke: P.leopard, sw: 1, opacity: 0.8 }));
        g.push(A.ell(-1, -66, 7.6, 5.6, P.cream, { stroke: P.pinkDeep, sw: 1.1 }));
        g.push(A.ell(2, -70, 5.4, 4.2, P.pinkSoft, { stroke: P.pinkDeep, sw: 1 }));
        g.push(A.circ(2, -75, 3, P.hot, { stroke: P.hotDeep, sw: 1 }));
        g.push(A.circ(2, -76.4, 1, P.white, { stroke: null, opacity: 0.7 }));
        g.push(A.sparkle(13, -70, 2.2, P.white, 0.8));
        /* 작은 네온 사인 */
        g.push(A.neonHeart(-21, -57, 4.2, P.hot, { sw: 1.1 }));
        return { svg: g.join(''), w: 76, h: 82, pinDy: 94 };
      },

      /* 7. 레오파드 패션 가판대 (파우치·실버체인) */
      leopardstand: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 20, 3.2, P.shadow, { stroke: null, opacity: 0.5 }));
        g.push(A.line('M-19,0V-46M19,0V-46', { stroke: P.silver, sw: 2.2 }));
        g.push(A.line('M-21,-46H21', { stroke: P.silver, sw: 2.4 }));
        /* 가판대 간판 */
        g.push(A.rrect(-11, -62, 22, 11, 2, '#120C20', { stroke: P.hot, sw: 1.1 }));
        g.push(A.neonText(0, -53.6, '9090', { size: 7, color: P.hot, core: '#FFF2FA' }));
        g.push(A.line('M-6,-51V-46M6,-51V-46', { stroke: P.silver, sw: 1.1 }));
        /* 레오파드 스카프 */
        g.push(A.path('M13,-46Q17,-41 14,-36Q11,-31 16,-27Q19,-24 17,-21L13,-22Q15,-25 12,-28Q9,-33 12,-37Q14,-41 11,-46Z', P.leopard, { stroke: P.leopardDeep, sw: 0.9 }));
        g.push(A.circ(14, -34, 1.2, P.leopardDeep, { stroke: null }));
        g.push(A.circ(15, -27, 1.1, P.leopardDeep, { stroke: null }));
        g.push(A.line('M-13,-46V-40', { stroke: P.silver, sw: 1.5 }));
        g.push(A.rrect(-24, -40, 21, 19, 4.5, P.leopard, { stroke: P.leopardDeep, sw: 1.1 }));
        g.push(A.circ(-19, -34, 1.7, P.leopardDeep, { stroke: null }));
        g.push(A.circ(-13, -31, 1.5, P.leopardDeep, { stroke: null }));
        g.push(A.circ(-8, -36, 1.6, P.leopardDeep, { stroke: null }));
        g.push(A.circ(-16, -38.6, 1.3, P.leopardDeep, { stroke: null }));
        g.push(A.rrect(-24, -40, 21, 4, 2, P.leopardDeep, { stroke: null, sw: 0, opacity: 0.55 }));
        /* 실버 체인 */
        g.push(A.line('M4,-46Q9,-40 7,-33Q5,-27 10,-23', { stroke: P.silver, sw: 1.6 }));
        g.push(A.circ(7, -33, 1, '#FFFFFF', { stroke: null, opacity: 0.8 }));
        g.push(A.circ(10, -23, 1, '#FFFFFF', { stroke: null, opacity: 0.8 }));
        /* 핑크 미니백 */
        g.push(A.path('M6,-22H20L18,-8H8Z', P.pink, { stroke: P.hotDeep, sw: 1.1 }));
        g.push(A.line('M10,-22Q13,-27 16,-22', { stroke: P.silver, sw: 1.2 }));
        g.push(A.heart(13, -16, 2.6, P.cream, { sw: 0.8 }));
        /* 가격표 */
        g.push(A.rrect(-4, -18, 9, 6.4, 1.2, '#FFFFFF', { stroke: P.pinkDeep, sw: 0.9 }));
        g.push(A.line('M-2,-15H3', { stroke: P.pinkDeep, sw: 0.8 }));
        g.push(A.sparkle(-27, -44, 2.2, P.hotSoft, 0.8));
        return { svg: g.join(''), w: 60, h: 52, pinDy: 64 };
      },

      /* 8. 타피오카(버블티)·디저트 가게 */
      tapioca: function () {
        const A = window.R4ART, P = A.P, g = [];
        /* 카운터 */
        g.push(A.rrect(-24, -18, 48, 15, 2.5, '#1B1330', { stroke: P.pinkDeep, sw: 1.1 }));
        g.push(A.neonPath('M-24,-18H24', P.hot, { sw: 1.2 }));
        g.push(A.line('M-24,-6H24', { stroke: P.pinkSoft, sw: 0.9, opacity: 0.5 }));
        /* 버블티 컵 */
        g.push(A.path('M-11,-18L-8.6,-48H8.6L11,-18Z', '#F3E1C2', { stroke: P.leopardDeep, sw: 1.1 }));
        g.push(A.path('M-10.2,-28L-9,-46H9L10.2,-28Z', '#C0824A', { stroke: null, sw: 0 }));
        g.push(A.circ(-5.4, -22, 1.7, '#2A160E', { stroke: null }));
        g.push(A.circ(-1.6, -20.6, 1.6, '#2A160E', { stroke: null }));
        g.push(A.circ(2.6, -22, 1.7, '#2A160E', { stroke: null }));
        g.push(A.circ(5.4, -20.4, 1.4, '#2A160E', { stroke: null }));
        g.push(A.circ(-3.4, -25, 1.4, '#2A160E', { stroke: null }));
        g.push(A.rrect(-9.6, -50, 19.2, 3.4, 1.6, P.pinkSoft, { stroke: P.pinkDeep, sw: 0.9 }));
        g.push(A.line('M2,-50L5,-58', { stroke: P.hot, sw: 2.2 }));
        g.push(A.heart(-1, -36, 3.2, '#FFFFFF', { stroke: null, opacity: 0.85 }));
        /* 디저트 접시 */
        g.push(A.ell(17, -18, 8, 2.4, '#FFFFFF', { stroke: P.pinkDeep, sw: 0.9 }));
        g.push(A.path('M14,-19L17.4,-29L21,-19Z', P.hot, { stroke: P.hotDeep, sw: 1 }));
        g.push(A.circ(17.4, -30, 1.6, P.cream, { stroke: P.pinkDeep, sw: 0.7 }));
        /* 네온 사인 */
        g.push(A.neonHeart(-19, -32, 3.6, P.hot, { sw: 1 }));
        g.push(A.sparkle(24, -34, 2.2, P.hotSoft, 0.8));
        return { svg: g.join(''), w: 58, h: 62, pinDy: 74 };
      },

      /* 9. 하트 네온 가로등 */
      heartlamp: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 13, 2.8, P.shadow, { stroke: null, opacity: 0.5 }));
        g.push(A.path('M-4.4,0V-9H4.4V0Z', P.asphaltLit, { stroke: P.pinkSoft, sw: 1 }));
        g.push(A.line('M0,-9V-54', { stroke: P.silver, sw: 2.2 }));
        g.push(A.line('M0,-54Q0,-61 9,-61', { stroke: P.silver, sw: 1.8 }));
        g.push(A.ell(12, -60, 13, 10, P.hotSoft, { stroke: null, opacity: 0.18 }));
        g.push(A.neonHeart(12, -58, 10, P.hot, { sw: 2 }));
        g.push(A.neonHeart(12, -58, 4.6, P.pinkSoft, { sw: 0.9, opacity: 0.6 }));
        /* 가로등 몸통 링 + 작은 스티커 */
        g.push(A.rrect(-2.6, -40, 5.2, 3.4, 1, P.hot, { stroke: P.hotDeep, sw: 0.8 }));
        g.push(A.rrect(-2.6, -30, 5.2, 3.4, 1, P.hot, { stroke: P.hotDeep, sw: 0.8 }));
        g.push(A.sparkle(-17, -34, 2, P.white, 0.7));
        return { svg: g.join(''), w: 46, h: 70, pinDy: 82 };
      },

      /* 10. 쇼핑백 진열 */
      bags: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 24, 3.4, P.shadow, { stroke: null, opacity: 0.5 }));
        /* 블랙 백 */
        g.push(A.line('M-22,-30Q-18,-36 -14,-30', { stroke: P.silver, sw: 1.3 }));
        g.push(A.path('M-27,0L-25,-30H-9L-7,0Z', '#0D0916', { stroke: P.hot, sw: 1.3 }));
        g.push(A.neonText(-16, -13, '9090', { size: 6.4, color: P.hot, core: '#FFF0F8' }));
        /* 핑크 백 */
        g.push(A.line('M-2,-34Q2,-40 6,-34', { stroke: P.silver, sw: 1.3 }));
        g.push(A.path('M-7,0L-5,-34H11L13,0Z', P.hot, { stroke: P.hotDeep, sw: 1.2 }));
        g.push(A.heart(3, -20, 4, '#FFFFFF', { stroke: null, opacity: 0.92 }));
        /* 크림 백 (레오파드 손잡이) */
        g.push(A.line('M18,-36Q22,-42 26,-36', { stroke: P.leopard, sw: 1.8 }));
        g.push(A.path('M14,0L16,-36H28L30,0Z', P.cream, { stroke: P.pinkDeep, sw: 1.1 }));
        g.push(A.circ(22, -24, 1.4, P.leopard, { stroke: null }));
        g.push(A.circ(26, -20, 1.2, P.leopard, { stroke: null }));
        g.push(A.neonPath('M-28,-2H31', P.hot, { sw: 1.1, opacity: 0.9 }));
        g.push(A.sparkle(33, -28, 2.2, P.hotSoft, 0.8));
        return { svg: g.join(''), w: 66, h: 46, pinDy: 58 };
      },

      /* 11. 가챠 캡슐 머신 */
      gacha: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.rrect(-19, -22, 38, 22, 3, P.hot, { stroke: P.hotDeep, sw: 1.2 }));
        g.push(A.rrect(-8, -16, 15, 10, 2, '#0D0916', { stroke: P.pinkSoft, sw: 1 }));
        g.push(A.circ(12, -14, 3.2, P.gold, { stroke: P.pinkDeep, sw: 1 }));
        g.push(A.line('M12,-17.2V-14', { stroke: P.pinkDeep, sw: 1.2 }));
        /* 캡슐 구 */
        g.push(A.circ(0, -44, 18, '#241C3C', { stroke: P.pinkSoft, sw: 1.4 }));
        const caps = [[-8, -50, P.pinkSoft], [4, -52, P.cream], [-3, -42, P.lilac], [8, -44, P.gold], [-9, -38, P.hotSoft], [1, -34, P.white]];
        caps.forEach((c) => {
          g.push(A.circ(c[0], c[1], 4.2, c[2], { stroke: P.pinkDeep, sw: 0.8 }));
          g.push(A.path('M' + (c[0] - 4) + ',' + c[1] + 'Q' + c[0] + ',' + (c[1] - 1.6) + ' ' + (c[0] + 4) + ',' + c[1], 'none', { stroke: P.pinkDeep, sw: 0.7, opacity: 0.7 }));
        });
        g.push(A.ell(-6, -52, 4.4, 3, P.white, { stroke: null, opacity: 0.22 }));
        g.push(A.neonPath('M-12,-62Q0,-68 12,-62', P.hot, { sw: 1.3 }));
        g.push(A.neonHeart(0, -66, 2.6, P.pinkSoft, { sw: 0.9 }));
        g.push(A.sparkle(20, -38, 2.2, P.hotSoft, 0.85));
        return { svg: g.join(''), w: 46, h: 72, pinDy: 84 };
      },

      /* 12. 폰케이스·키링 가판 */
      phonecase: function () {
        const A = window.R4ART, P = A.P, g = [];
        g.push(A.path('M-28,-52H28V0H-28Z', '#120C20', { stroke: P.pinkDeep, sw: 1.2 }));
        g.push(A.neonPath('M-24,-48H24V-4H-24Z', P.hot, { sw: 1.1, opacity: 0.9 }));
        /* 폰케이스 3개 */
        g.push('<g transform="rotate(-7 -14 -32)">' + A.rrect(-21, -44, 15, 26, 3, P.hot, { stroke: P.hotDeep, sw: 1 }) +
          A.rrect(-18.4, -41, 5.6, 7.4, 1.6, '#0D0916', { stroke: null, sw: 0 }) +
          A.heart(-13.5, -24, 3.4, '#FFFFFF', { stroke: null, opacity: 0.9 }) + '</g>');
        g.push('<g transform="rotate(6 0 -34)">' + A.rrect(-7, -46, 15, 26, 3, P.leopard, { stroke: P.leopardDeep, sw: 1 }) +
          A.circ(-1.4, -40, 1.6, P.leopardDeep, { stroke: null }) + A.circ(2.6, -37, 1.4, P.leopardDeep, { stroke: null }) + '</g>');
        g.push('<g transform="rotate(-4 14 -30)">' + A.rrect(7, -42, 15, 26, 3, P.cream, { stroke: P.pinkDeep, sw: 1 }) +
          A.sparkle(14.5, -30, 4, P.hot, 0.9) + '</g>');
        /* 키링 (체인+하트) */
        g.push(A.line('M-27,-52Q-31,-44 -27,-38', { stroke: P.silver, sw: 1.3 }));
        g.push(A.circ(-28, -36, 2.2, P.silver, { stroke: P.pinkDeep, sw: 0.7 }));
        g.push(A.neonHeart(-28, -30, 3.4, P.hot, { sw: 1 }));
        g.push(A.line('M26,-52Q30,-46 27,-42', { stroke: P.silver, sw: 1.2 }));
        g.push(A.heart(27, -39, 2.4, P.hotSoft, { sw: 0.8 }));
        g.push(A.sparkle(-33, -22, 1.8, P.white, 0.7));
        return { svg: g.join(''), w: 64, h: 58, pinDy: 70 };
      }
    },

    /* ⑨ 지형별 크기·연출 위치·발밑 네온·번호 핀 */
    tune: {
      /* 먼 곳(옥상·간판)은 살짝 작게, 가까운 보도(노점)는 살짝 크게 — 원근감 */
      scale: {
        neon9090: 0.92, karaoke: 0.82, heartneon: 0.78, boutique109: 0.90, purikura: 0.95,
        crepe: 0.92, leopardstand: 1.16, tapioca: 1.02, heartlamp: 0.96, bags: 1.20,
        gacha: 1.06, phonecase: 1.14
      },
      busyOff: {
        neon9090: [0, 1], karaoke: [0, 1], heartneon: [0, 1], boutique109: [0, 1], purikura: [0, 1],
        crepe: [0, 2], leopardstand: [0, 1], tapioca: [0, 1], heartlamp: [0, 1], bags: [0, 1],
        gacha: [0, 1], phonecase: [0, 1]
      },
      /* 발밑 네온 빛 풀 */
      pool: { rx: 30, ry: 8, dy: -1, op: 0.5 },
      /* '?' 말풍선 위치 [dx, dy] — 번호 핀과 겹치지 않게 오른쪽으로 */
      bubble: { idle: [23, -0.1] },
      /* 토벌대 두 마리 간격·크기 */
      duo: { dx: 34, scale: 0.42 },
      /* 번호 핀 — 흰 바탕 + 핫핑크 링(어두운 거리에서 또렷하게) */
      pin: {
        fill: '#FFFFFF', stroke: '#FF2E93', ink: '#2A0A1C', halo: '#FF2E93',
        activeFill: '#FF2E93', activeStroke: '#FFC3DC', activeInk: '#FFFFFF',
        busyFill: '#FFF1D8', busyStroke: '#FFA53C', busyInk: '#B4581E', gap: 40, r: 12.4, topMin: 16
      }
    }
  }
};

/* 테마 꺼내기 — 없으면 기본(meadow)으로 안전하게 떨어진다 */
window.R4THEMES.get = function (id) { return window.R4THEMES[id] || window.R4THEMES.meadow; };
