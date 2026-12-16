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
  },

  gyaru: {
    id: 'gyaru',
    name: '치이카와 갸루 세트',
    note: '파스텔 핫핑크·크림 시부야 12곳',
    world: { w: 356, h: 520 },

    /* ① 색 — 크림 바탕에 핫핑크·레오파드·라일락 */
    palette: {
      ln: '#7C4A62', lnSoft: '#AB7F93',
      paper: '#FFF8FB', ground: '#FFF0F6',
      grassPale: '#FFE8F2', grass: '#FFD6E7', grassDeep: '#F4A6C6',
      sky: '#FFE3F1', skyEdge: '#FBCFE4', hill: '#FFD9EA',
      water: '#CFEAFB', waterDeep: '#ABD7F2',
      rock: '#F4E4EE', rockDark: '#E5CFDD',
      wood: '#F7D9BE', woodDark: '#E6BA95', woodDeep: '#C68F63',
      white: '#FFFFFF', cream: '#FFF6E6',
      pink: '#FF7FB8', pinkSoft: '#FFC3DC', pinkDeep: '#E8397F',
      yellow: '#FFE39B', yellowDeep: '#F5C24F',
      blue: '#A9CFF5', violet: '#D6C4F5',
      text: '#4E3341', subtext: '#8A6C7C', shadow: '#F7DFEC',
      /* 갸루 전용 키 */
      hot: '#FF4E9B', hotSoft: '#FFB3D2', hotDeep: '#DF1F73',
      lilac: '#D9C4F5', lilacDeep: '#B08CE8',
      mint: '#BDEEDD', gold: '#FFD166', goldDeep: '#E9A93C',
      leopard: '#E7A85C', leopardDeep: '#6B4326', leopardPale: '#F8E0BC',
      denim: '#5A6FB0', silver: '#F1EBF4', neon: '#FF3D8A'
    },

    /* ② 배경 — 분홍 하늘 · 크림 거리 · 떠 있는 하트 */
    bg: {
      defs:
        '<linearGradient id="gysky" gradientUnits="userSpaceOnUse" x1="0" y1="-70" x2="0" y2="150">' +
          '<stop offset="0" stop-color="#FFD3E8"/><stop offset="0.48" stop-color="#FFE6F1"/>' +
          '<stop offset="1" stop-color="#FFF7EC"/></linearGradient>' +
        '<radialGradient id="gyglow" gradientUnits="userSpaceOnUse" cx="286" cy="96" r="164">' +
          '<stop offset="0" stop-color="#FFF4D8" stop-opacity="0.95"/>' +
          '<stop offset="0.6" stop-color="#FFF1E4" stop-opacity="0.45"/>' +
          '<stop offset="1" stop-color="#FFF6EC" stop-opacity="0"/></radialGradient>' +
        '<linearGradient id="gyhill" gradientUnits="userSpaceOnUse" x1="0" y1="102" x2="0" y2="222">' +
          '<stop offset="0" stop-color="#FFD2E6"/><stop offset="1" stop-color="#FFE9F2"/></linearGradient>' +
        '<linearGradient id="gyfloor" gradientUnits="userSpaceOnUse" x1="0" y1="150" x2="0" y2="470">' +
          '<stop offset="0" stop-color="#FFF8F0"/><stop offset="1" stop-color="#FFEFF6"/></linearGradient>',
      base: 'ground',
      sky: { fill: 'url(#gysky)', h: 330 },
      glow: { id: 'gyglow', x: 286, y: 96, rx: 200, ry: 108 },
      hills: [
        { d: 'M-280,122Q-120,64 -10,100Q60,122 120,94Q190,62 250,96Q300,122 616,86L616,720L-280,720Z',
          fill: 'url(#gyhill)', opacity: 1, stroke: '#FBC6DD', sw: 1.2 },
        { d: 'M-280,144Q-110,114 -6,138Q70,156 132,136Q196,116 252,140Q310,160 616,130L616,720L-280,720Z',
          fill: '#FFF1F7', opacity: 1, stroke: '#FBD3E4', sw: 1.1 }
      ],
      /* 크림빛 거리 바닥 띠 */
      patches: [
        { d: 'M-280,168Q-120,150 -10,166Q80,180 180,164Q270,150 420,170L420,232L-280,232Z',
          fill: 'url(#gyfloor)', opacity: 0.9 },
        { d: 'M-280,398Q-150,382 -40,400Q60,416 160,398Q260,382 420,402L420,470L-280,470Z',
          fill: '#FFFFFF', opacity: 0.55, stroke: '#FCE0EE', sw: 1.2 }
      ],
      clouds: [
        { x: 56, y: 44, s: 1.02, fill: 'white', opacity: 0.95 },
        { x: 268, y: 26, s: 0.78, fill: 'white', opacity: 0.92 },
        { x: 196, y: 64, s: 0.5, fill: 'white', opacity: 0.85 }
      ],
      /* 떠 있는 하트 [x, y, 크기, 투명도] */
      hearts: [
        [34, 96, 1.5, 0.55], [318, 70, 1.8, 0.5], [150, 62, 1.1, 0.45], [258, 122, 1.3, 0.42],
        [86, 124, 1.0, 0.4], [340, 214, 1.2, 0.32], [22, 246, 1.1, 0.3], [200, 172, 0.9, 0.3],
        [124, 232, 1.0, 0.26], [292, 300, 1.2, 0.24]
      ],
      /* 반짝 가루 [x, y, r, opacity] */
      bokeh: [
        [64, 72, 3.2, 0.75], [232, 46, 2.4, 0.65], [304, 132, 2.8, 0.6], [18, 168, 2.2, 0.55],
        [128, 108, 2.0, 0.5], [272, 186, 2.6, 0.45], [46, 300, 2.2, 0.4], [336, 262, 2.4, 0.4]
      ],
      sparkles: [
        [96, 210, 2.2], [212, 258, 2.0], [46, 358, 1.8], [318, 344, 2.1],
        [168, 322, 1.7], [276, 400, 1.6], [24, 122, 1.8]
      ],
      tufts: [
        [16, 196, 0.7], [122, 186, 0.65], [240, 200, 0.7], [330, 190, 0.6],
        [70, 268, 0.6], [196, 276, 0.6], [300, 288, 0.55], [40, 410, 0.6], [232, 418, 0.55]
      ],
      flowers: [
        [64, 246, 'pinkSoft'], [268, 232, 'white'], [110, 336, 'hotSoft'],
        [306, 372, 'white'], [24, 300, 'lilac']
      ]
    },

    /* ③ 지형 12칸 — 3열 × 4줄 */
    spots: [
      { no: 1, spot_id: 's01', terrain: 'ribbonbush', label: '리본 수풀', x: 0.15, y: 0.250, hint: '리본이 팔랑팔랑!' },
      { no: 2, spot_id: 's02', terrain: 'hibiscus', label: '하이비스커스', x: 0.50, y: 0.244, hint: '꽃잎 사이가 수상해!' },
      { no: 3, spot_id: 's03', terrain: 'heartneon', label: '하트 네온', x: 0.85, y: 0.254, hint: '네온 하트가 반짝!' },
      { no: 4, spot_id: 's04', terrain: 'purikura', label: '스티커 부스', x: 0.152, y: 0.467, hint: '부스 안이 캄캄!' },
      { no: 5, spot_id: 's05', terrain: 'karaoke', label: '가라오케', x: 0.50, y: 0.477, hint: '마이크 뒤에 숨었나?' },
      { no: 6, spot_id: 's06', terrain: 'crepe', label: '크레페 가판대', x: 0.848, y: 0.469, hint: '크레페 사이로 보여!' },
      { no: 7, spot_id: 's07', terrain: 'boutique', label: '쇼핑백', x: 0.15, y: 0.695, hint: '쇼핑백 속을 봐!' },
      { no: 8, spot_id: 's08', terrain: 'vanity', label: '거울 화장대', x: 0.50, y: 0.689, hint: '거울에 비쳤어!' },
      { no: 9, spot_id: 's09', terrain: 'ribbonbox', label: '리본 상자', x: 0.85, y: 0.697, hint: '리본 상자가 흔들흔들!' },
      { no: 10, spot_id: 's10', terrain: 'cafetable', label: '카페 테이블', x: 0.152, y: 0.911, hint: '테이블 밑이 수상해!' },
      { no: 11, spot_id: 's11', terrain: 'macaron', label: '마카롱', x: 0.50, y: 0.916, hint: '마카롱 사이에!' },
      { no: 12, spot_id: 's12', terrain: 'heartballoon', label: '하트 풍선', x: 0.848, y: 0.911, hint: '풍선이 둥실둥실!' }
    ],

    /* ④ 토벌대 — 원본 누끼 그대로 */
    characters: [
      { id: 'fox', name: '여우', color: 'pink', weapon: 'star_wand', sprite: 'characters/fox.png', w: 327, h: 394 },
      { id: 'raccoon', name: '너구리', color: 'blue', weapon: 'star_spear', sprite: 'characters/raccoon.png', w: 334, h: 372 },
      { id: 'pig', name: '돼지', color: 'yellow', weapon: 'star_hammer', sprite: 'characters/pig.png', w: 332, h: 365 }
    ],

    /* ⑤ 문구 */
    text: {
      boardTitle: '치이카와 갸루 세트 토벌전',
      busy: '토벌중...',
      count: '두근두근!',
      idle: '?',
      hintDefault: '무언가 숨어 있어!'
    },

    /* ⑥ 수색 모달 — 크림·핑크 방 */
    deck: {
      sky: '#FFE6F2', h1: '#FFEFF6', h2: '#FFF6FA',
      g1: '#FFF6EC', g2: '#FFEFE2', g3: '#FBE6D6', ring: '#F0D6C2',
      floorTop: '#FFFBF6', floor1: '#FFF6EE', floor2: '#FDEDE2'
    },

    /* ⑦ 수색 연출 잎 색 · 떨어지는 하트 */
    fx: { leaf: ['#FFC3DC', '#D9C4F5', '#FFE39B'], flakes: 'heart' },

    /* ⑧ 이 테마 전용 지형 그림 12종 */
    terrainArt: {
      /* 1. 레오파드 리본 수풀 */
      ribbonbush: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 30, 4.8, P.hotSoft, { stroke: null, opacity: 0.5 }));
        /* 수풀 — 잎 덩어리 세 개 */
        g.push(A.path('M-31,-4Q-34,-15 -24,-19Q-27,-31 -13,-32Q-10,-44 3,-41Q16,-45 21,-32Q33,-30 32,-18Q38,-8 26,-3L-22,-3Q-31,-3 -31,-4Z', P.pinkSoft));
        g.push(A.path('M-22,-8Q-25,-15 -18,-18Q-10,-20 -7,-15Q-12,-12 -22,-8Z', P.hotSoft, { sw: 1.1 }));
        g.push(A.path('M6,-9Q5,-16 12,-18Q20,-18 21,-12Q15,-11 6,-9Z', P.hotSoft, { sw: 1.1, opacity: 0.8 }));
        /* 잎 결 */
        g.push(A.line('M-20,-26q5,-6 11,-3M-2,-35q6,-5 12,-1M14,-24q5,-5 10,-2', { stroke: P.grassDeep, sw: 1.3, opacity: 0.7 }));
        /* 잎 끝 */
        g.push(A.ell(-27, -30, 5.4, 2.6, P.grass, { rot: -34, sw: 1.3 }));
        g.push(A.ell(3, -43, 5.6, 2.7, P.grass, { rot: 8, sw: 1.3 }));
        g.push(A.ell(24, -33, 5.2, 2.5, P.grass, { rot: 32, sw: 1.3 }));
        /* 레오파드 리본 띠 */
        g.push(A.path('M-32,-23Q-1,-16 33,-23L33,-15Q-1,-8 -32,-15Z', P.leopard));
        g.push(A.circ(-17, -19.4, 1.3, P.leopardDeep, { stroke: null }));
        g.push(A.circ(-4, -17.6, 1.2, P.leopardDeep, { stroke: null }));
        g.push(A.circ(11, -19, 1.3, P.leopardDeep, { stroke: null }));
        g.push(A.circ(24, -20.6, 1.1, P.leopardDeep, { stroke: null }));
        /* 가운데 리본 매듭 */
        g.push(A.path('M-1,-20C-8,-29 -19,-26 -16,-19.6C-13,-13.4 -4,-15 -1,-20Z', P.leopard));
        g.push(A.path('M1,-20C8,-29 19,-26 16,-19.6C13,-13.4 4,-15 1,-20Z', P.leopard));
        g.push(A.line('M-13.4,-21.4Q-10,-24.4 -7,-22', { stroke: P.leopardDeep, sw: 1.1 }));
        g.push(A.line('M13.4,-21.4Q10,-24.4 7,-22', { stroke: P.leopardDeep, sw: 1.1 }));
        g.push(A.circ(0, -20, 3.6, P.hotDeep, { sw: 1.4 }));
        g.push(A.circ(-0.8, -21, 1.2, P.hotSoft, { stroke: null }));
        return { svg: g.join(''), w: 78, h: 52, pinDy: 64 };
      },

      /* 2. 하이비스커스 화분 */
      hibiscus: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 24, 4.4, P.hotSoft, { stroke: null, opacity: 0.5 }));
        g.push(A.line('M-5,-24Q-10,-40 -4,-52', { stroke: P.grassDeep, sw: 2 }));
        g.push(A.line('M6,-24Q11,-37 9,-46', { stroke: P.grassDeep, sw: 1.6 }));
        g.push(A.ell(-13, -35, 8.4, 4, P.grass, { rot: -30, sw: 1.4 }));
        g.push(A.line('M-18,-32q4,-2 8,-6', { stroke: P.grassDeep, sw: 1, opacity: 0.7 }));
        g.push(A.ell(13, -31, 7.6, 3.8, P.grass, { rot: 26, sw: 1.4 }));
        /* 꽃 — 꽃잎 5장 */
        const fx = 4, fy = -58;
        for (let i = 0; i < 5; i++) {
          const a = i * 72;
          g.push('<g transform="rotate(' + a + ' ' + fx + ' ' + fy + ')">');
          g.push(A.path('M' + fx + ',' + fy + 'C' + (fx - 7.4) + ',' + (fy - 4) + ' ' + (fx - 8) + ',' + (fy - 14) + ' ' + fx + ',' + (fy - 17) +
            'C' + (fx + 8) + ',' + (fy - 14) + ' ' + (fx + 7.4) + ',' + (fy - 4) + ' ' + fx + ',' + fy + 'Z', i % 2 ? P.hot : P.pink, { sw: 1.4 }));
          g.push(A.line('M' + fx + ',' + (fy - 4) + 'L' + fx + ',' + (fy - 13), { stroke: P.hotDeep, sw: 1, opacity: 0.5 }));
          g.push('</g>');
        }
        g.push(A.circ(fx, fy, 4, P.gold, { sw: 1.3 }));
        g.push(A.circ(fx - 1, fy - 1, 1.6, P.yellowDeep, { stroke: null }));
        g.push(A.line('M' + (fx + 2) + ',' + (fy - 2) + 'q7,-5 5,-11', { stroke: P.hotDeep, sw: 1.3 }));
        g.push(A.circ(fx + 7.4, fy - 13.6, 1.9, P.hotDeep, { sw: 1 }));
        g.push(A.circ(fx + 6.2, fy - 16.6, 1.5, P.hot, { sw: 1 }));
        /* 봉오리 */
        g.push(A.line('M-20,-34q-4,-8 1,-11', { stroke: P.grassDeep, sw: 1.4 }));
        g.push(A.path('M-24,-46Q-29,-53 -22,-56Q-16,-53 -19,-46Q-21.6,-44.6 -24,-46Z', P.hot, { sw: 1.2 }));
        g.push(A.sparkle(-27, -60, 2.4, P.white, 0.9));
        /* 화분 */
        g.push(A.path('M-14,-2L-18,-21L18,-21L14,-2Z', P.pinkSoft));
        g.push(A.path('M-10,-4L-13,-18L13,-18L10,-4Z', P.hotSoft, { sw: 0, opacity: 0.5 }));
        g.push(A.rrect(-21, -25, 42, 6, 3, P.hotSoft));
        g.push(A.heart ? A.heart(-1, -10, 3.4, P.white, { sw: 1 }) : '');
        return { svg: g.join(''), w: 76, h: 76, pinDy: 88 };
      },

      /* 3. 하트 네온 사인 */
      heartneon: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 17, 3.8, P.hotSoft, { stroke: null, opacity: 0.5 }));
        g.push(A.rrect(-12, -7, 24, 6, 3, P.lilacDeep, { sw: 1.6 }));
        g.push(A.rrect(-6, -10, 12, 5, 2, P.lilac, { sw: 1.2 }));
        g.push(A.line('M0,-10L0,-40', { stroke: P.lilacDeep, sw: 2.4 }));
        g.push(A.path('M-8,-40L8,-40', { stroke: P.lilac, sw: 2, opacity: 0.9 }));
        /* 네온 하트 */
        g.push(A.heart ? A.heart(0, -56, 21, P.neon, { stroke: null, opacity: 0.16 }) : '');
        g.push(A.heart ? A.heart(0, -56, 16, P.hotSoft, { stroke: P.neon, sw: 2.8 }) : '');
        g.push(A.heart ? A.heart(0, -56, 12, 'none', { stroke: '#FFFFFF', sw: 1.5, opacity: 0.92 }) : '');
        g.push(A.heart ? A.heart(-29, -32, 4.4, P.hot, { sw: 1.2 }) : '');
        g.push(A.heart ? A.heart(26, -40, 3.6, P.lilac, { sw: 1.2 }) : '');
        g.push(A.sparkle(20, -80, 3, P.white, 0.95));
        g.push(A.sparkle(-22, -74, 2.2, P.hotSoft, 0.9));
        return { svg: g.join(''), w: 68, h: 84, pinDy: 96 };
      },

      /* 4. 스티커사진 부스 */
      purikura: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 34, 4.8, P.hotSoft, { stroke: null, opacity: 0.5 }));
        g.push(A.rrect(-34, -70, 68, 70, 6, P.cream));
        g.push(A.rrect(-38, -79, 76, 11, 4, P.hotSoft));
        g.push(A.heart ? A.heart(0, -76, 3.4, P.white, { sw: 1 }) : '');
        /* 사진 찍는 칸 (왼쪽) — 핑크 커튼 */
        g.push(A.rrect(-30, -62, 26, 28, 4, P.pinkDeep, { sw: 1.4 }));
        g.push(A.path('M-30,-62Q-23,-56 -16,-62Q-9,-56 -4,-62L-4,-34Q-12,-40 -17,-34Q-23,-40 -30,-34Z', P.pinkSoft));
        g.push(A.line('M-22,-58V-38M-12,-58V-38', { stroke: P.pink, sw: 1.2, opacity: 0.7 }));
        /* 모니터 (오른쪽) */
        g.push(A.rrect(-2, -62, 32, 26, 4, P.sky));
        g.push(A.heart ? A.heart(13, -50, 6.4, P.hot, { sw: 1.3 }) : '');
        g.push(A.circ(3, -44, 2.2, P.white, { stroke: null, opacity: 0.8 }));
        g.push(A.circ(24, -57, 1.8, P.white, { stroke: null, opacity: 0.7 }));
        /* 스티커 사진 띠 */
        g.push(A.rrect(22, -34, 11, 24, 2, P.white));
        g.push(A.rrect(23.6, -32, 7.8, 5, 1, P.hotSoft, { sw: 0.9 }));
        g.push(A.rrect(23.6, -25, 7.8, 5, 1, P.lilac, { sw: 0.9 }));
        g.push(A.rrect(23.6, -18, 7.8, 5, 1, P.mint, { sw: 0.9 }));
        g.push(A.line('M-34,-30H34', { stroke: P.pinkSoft, sw: 1.6 }));
        g.push(A.rrect(-26, -2, 10, 4, 1.6, P.lilacDeep, { sw: 1.2 }));
        g.push(A.rrect(16, -2, 10, 4, 1.6, P.lilacDeep, { sw: 1.2 }));
        g.push(A.sparkle(-30, -86, 2.6, P.white, 0.95));
        g.push(A.sparkle(31, -70, 2.2, P.white, 0.85));
        return { svg: g.join(''), w: 90, h: 84, pinDy: 96 };
      },

      /* 5. 가라오케 마이크 */
      karaoke: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 30, 4.4, P.hotSoft, { stroke: null, opacity: 0.5 }));
        /* 노래방 기기 */
        g.push(A.rrect(-35, -46, 36, 44, 5, P.cream));
        g.push(A.rrect(-31, -41, 28, 20, 3.5, P.lilac));
        g.push(A.circ(-24.6, -31, 2.6, P.white, { stroke: null, opacity: 0.85 }));
        g.push(A.line('M-17,-35V-27', { stroke: P.white, sw: 1.4, opacity: 0.9 }));
        g.push(A.line('M-17,-35q4,1 3.4,4.6', { stroke: P.white, sw: 1.4, opacity: 0.9 }));
        g.push(A.rrect(-30, -18, 26, 4.4, 2, P.pinkSoft, { sw: 1.1 }));
        g.push(A.circ(-22, -8, 2, P.hot, { sw: 1 }));
        g.push(A.circ(-13, -8, 2, P.pink, { sw: 1 }));
        /* 마이크 스탠드 */
        g.push(A.ell(14, -2, 10, 3.2, P.lilacDeep, { sw: 1.3 }));
        g.push(A.line('M14,-3L14,-40', { stroke: P.lilacDeep, sw: 2.4 }));
        g.push(A.line('M9,-40L19,-40', { stroke: P.lilacDeep, sw: 2 }));
        g.push('<g transform="rotate(-14 14 -52)">');
        g.push(A.path('M9,-40L19,-40L17.4,-46L10.6,-46Z', P.lilacDeep, { sw: 1.3 }));
        g.push(A.rrect(6.6, -62, 14.8, 18, 7, P.silver));
        g.push(A.line('M8.4,-56.6H19.6M8.4,-52H19.6', { stroke: P.lnSoft, sw: 1, opacity: 0.8 }));
        g.push(A.circ(14, -58, 2, P.hotSoft, { stroke: null }));
        g.push('</g>');
        /* 음표 */
        g.push(A.circ(30, -54, 3.4, P.hotDeep, { sw: 1.2 }));
        g.push(A.line('M33.2,-54V-67', { stroke: P.hotDeep, sw: 1.7 }));
        g.push(A.line('M33.2,-67q5.4,1.4 4.2,7', { stroke: P.hotDeep, sw: 1.7 }));
        g.push(A.circ(37, -42, 2.4, P.pink, { sw: 1 }));
        g.push(A.line('M39.2,-42V-52', { stroke: P.pink, sw: 1.4 }));
        return { svg: g.join(''), w: 78, h: 72, pinDy: 84 };
      },

      /* 6. 크레페 가판대 */
      crepe: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 36, 5, P.hotSoft, { stroke: null, opacity: 0.55 }));
        g.push(A.rrect(-34, -54, 68, 52, 5, P.cream));
        g.push(A.rrect(-28, -48, 54, 24, 4, P.white, { sw: 1.4 }));
        g.push(A.heart ? A.heart(-6, -36, 6, P.hotSoft, { sw: 1.2 }) : '');
        g.push(A.circ(6, -40, 2, P.lilac, { sw: 1 }));
        g.push(A.line('M-36,-22H36', { stroke: P.pinkSoft, sw: 1.6 }));
        /* 차양 */
        g.push(A.path('M-40,-66L40,-66L36,-55L-36,-55Z', P.pinkSoft));
        [[-30, P.white], [-12, P.white], [6, P.white], [24, P.white]].forEach(function (s) {
          g.push(A.path('M' + (s[0] - 4) + ',-66L' + (s[0] + 4) + ',-66L' + (s[0] + 3) + ',-55L' + (s[0] - 3) + ',-55Z', s[1], { sw: 0, opacity: 0.85 }));
        });
        [-32, -18, -4, 10, 24].forEach(function (x) {
          g.push(A.circ(x + 5, -54.4, 5.8, P.pinkSoft, { sw: 1.2 }));
        });
        /* 앞 크레페 */
        g.push(A.path('M17,-24L35,-24L26,-2Z', '#F5D2A2'));
        g.push(A.circ(26, -27, 7, P.white, { sw: 1.5 }));
        g.push(A.circ(26, -34, 5.2, P.white, { sw: 1.4 }));
        g.push(A.path('M22,-38q4,-6 8,0q-4,4.4 -8,0Z', P.hot, { sw: 1.2 }));
        g.push(A.line('M19,-20l14,-1.4M20.4,-15l11.2,-1.2', { stroke: P.woodDark, sw: 1.1, opacity: 0.6 }));
        return { svg: g.join(''), w: 90, h: 68, pinDy: 80 };
      },

      /* 7. 쇼핑 부티크 (쇼핑백) */
      boutique: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 32, 5, P.hotSoft, { stroke: null, opacity: 0.55 }));
        g.push(A.rrect(-34, -44, 26, 42, 3, P.leopardPale));
        g.push(A.ell(-26, -34, 3.4, 2.6, P.leopard, { sw: 1, rot: -16 }));
        g.push(A.ell(-15, -30, 3, 2.4, P.leopard, { sw: 1, rot: 18 }));
        g.push(A.ell(-22, -18, 3.2, 2.4, P.leopard, { sw: 1, rot: 8 }));
        g.push(A.line('M-28,-44q7,-10 14,0', { stroke: P.leopardDeep, sw: 2 }));
        g.push(A.rrect(-6, -50, 24, 48, 3, P.white));
        g.push(A.line('M-1,-50q6,-9 12,0', { stroke: P.lnSoft, sw: 1.8 }));
        g.push(A.heart ? A.heart(6, -30, 5.4, P.hotSoft, { sw: 1.2 }) : '');
        g.push(A.path('M16,-38q5,-8 11,-3q6,-4 10,3Z', P.white, { sw: 1.3 }));
        g.push(A.rrect(16, -38, 21, 36, 3, P.pinkSoft));
        g.push(A.line('M20,-38q6,-9 13,0', { stroke: P.pinkDeep, sw: 1.8 }));
        g.push(A.circ(26, -22, 4.4, P.white, { sw: 1.1 }));
        g.push(A.sparkle(-38, -48, 2.6, P.white, 0.9));
        g.push(A.sparkle(40, -34, 2.2, P.white, 0.85));
        return { svg: g.join(''), w: 86, h: 56, pinDy: 68 };
      },

      /* 8. 거울 화장대 */
      vanity: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 34, 5, P.hotSoft, { stroke: null, opacity: 0.55 }));
        g.push(A.ell(0, -58, 22, 27, P.gold, { sw: 2 }));
        g.push(A.ell(0, -58, 17.6, 22.6, '#F4FBFF'));
        g.push(A.line('M-10,-68q7,-8 16,-5', { stroke: '#FFFFFF', sw: 2.4, opacity: 0.95 }));
        [[-16, -74], [16, -74], [-21, -58], [21, -58], [-16, -42], [16, -42]].forEach(function (b) {
          g.push(A.circ(b[0], b[1], 2.7, P.yellow, { sw: 1.1, stroke: P.goldDeep }));
        });
        g.push(A.rrect(-34, -32, 68, 7, 3, P.wood));
        g.push(A.rrect(-30, -25, 6, 23, 2, P.woodDark));
        g.push(A.rrect(24, -25, 6, 23, 2, P.woodDark));
        g.push(A.rrect(-10, -25, 20, 11, 2, P.pinkSoft, { sw: 1.4 }));
        g.push(A.circ(0, -19, 1.8, P.gold, { sw: 1 }));
        g.push(A.rrect(-30, -42, 8, 10, 2, P.hot));
        g.push(A.rrect(-31, -48, 10, 7, 1.5, P.gold));
        g.push(A.rrect(20, -46, 12, 14, 3, P.lilac));
        g.push(A.rrect(23, -52, 6, 6, 1.5, P.gold));
        g.push(A.heart ? A.heart(26, -38, 3, P.white, { sw: 0.9 }) : '');
        return { svg: g.join(''), w: 88, h: 88, pinDy: 100 };
      },

      /* 9. 리본 상자 */
      ribbonbox: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 28, 4.6, P.hotSoft, { stroke: null, opacity: 0.55 }));
        g.push(A.rrect(-26, -36, 52, 36, 4, P.cream));
        g.push(A.rrect(-30, -45, 60, 10, 3, P.pinkSoft));
        g.push(A.rrect(-4.5, -45, 9, 45, 1.2, P.leopard, { sw: 1.1 }));
        g.push(A.circ(-1.4, -30, 1.3, P.leopardDeep, { stroke: null }));
        g.push(A.circ(1.8, -22, 1.2, P.leopardDeep, { stroke: null }));
        g.push(A.circ(-1.2, -13, 1.3, P.leopardDeep, { stroke: null }));
        g.push(A.rrect(-30, -42.4, 60, 5, 1, P.leopard, { sw: 1.1 }));
        g.push(A.path('M-1,-45C-9,-58 -22,-54 -19,-45C-16,-37 -6,-39 -1,-45Z', P.leopard));
        g.push(A.path('M1,-45C9,-58 22,-54 19,-45C16,-37 6,-39 1,-45Z', P.leopard));
        g.push(A.line('M-15,-45.6Q-10,-49.4 -6,-46.4', { stroke: P.leopardDeep, sw: 1.1 }));
        g.push(A.line('M15,-45.6Q10,-49.4 6,-46.4', { stroke: P.leopardDeep, sw: 1.1 }));
        g.push(A.circ(0, -45, 4, P.hotDeep, { sw: 1.5 }));
        g.push(A.path('M18,-30L30,-26L28,-17L16,-21Z', P.white, { sw: 1.2 }));
        g.push(A.circ(20, -26, 1.5, P.hot, { sw: 0 }));
        return { svg: g.join(''), w: 80, h: 62, pinDy: 74 };
      },

      /* 10. 카페 테이블 */
      cafetable: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 33, 4.8, P.hotSoft, { stroke: null, opacity: 0.5 }));
        g.push(A.line('M0,-30L0,-6', { stroke: P.woodDeep, sw: 3 }));
        g.push(A.ell(0, -4, 14, 4, P.woodDark, { sw: 1.4 }));
        /* 테이블보 */
        g.push(A.path('M-31,-40L31,-40L26,-23Q1,-18 -26,-23Z', P.pinkSoft));
        g.push(A.ell(0, -40, 31, 7, P.cream, { sw: 1.8 }));
        g.push(A.circ(-16, -30, 1.6, P.white, { stroke: null, opacity: 0.9 }));
        g.push(A.circ(-2, -27, 1.5, P.white, { stroke: null, opacity: 0.85 }));
        g.push(A.circ(12, -30, 1.6, P.white, { stroke: null, opacity: 0.9 }));
        /* 찻잔 */
        g.push(A.ell(-14, -41, 11, 2.6, P.white, { sw: 1.3 }));
        g.push(A.path('M-22,-53L-6,-53L-8,-42Q-14,-40 -20,-42Z', P.white, { sw: 1.4 }));
        g.push(A.line('M-22,-50.6L-6,-50.6', { stroke: P.hotSoft, sw: 2 }));
        g.push(A.line('M-6,-50.4q5.4,0 5.4,3.6q0,3.6 -5.4,3.6', { sw: 1.4 }));
        g.push(A.heart ? A.heart(-14, -47, 2.2, P.hotSoft, { sw: 0.9 }) : '');
        /* 케이크 스탠드 */
        g.push(A.line('M15,-41L15,-46', { stroke: P.goldDeep, sw: 2 }));
        g.push(A.ell(15, -46.4, 13, 3, P.gold, { sw: 1.3 }));
        g.push(A.path('M7,-47L23,-47L20.4,-57L9.6,-57Z', P.cream, { sw: 1.4 }));
        g.push(A.line('M8.6,-52.4L21.4,-52.4', { stroke: P.hotSoft, sw: 2 }));
        g.push(A.path('M15,-57q-4.6,-3 -4,-6.6q3.6,-1 4.4,3q0.8,-4 4.4,-3q0.6,3.6 -4,6.6Z', P.hot, { sw: 1.2 }));
        g.push(A.sparkle(-30, -52, 2.4, P.white, 0.9));
        return { svg: g.join(''), w: 86, h: 66, pinDy: 78 };
      },

      /* 11. 마카롱 타워 */
      macaron: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 26, 4.2, P.hotSoft, { stroke: null, opacity: 0.45 }));
        g.push(A.ell(0, -4, 30, 5.4, P.white, { sw: 1.6 }));
        g.push(A.ell(0, -5, 21, 3.2, P.cream, { stroke: null, opacity: 0.9 }));
        const mac = (cx, cy, c) => {
          /* 윗 껍질 — 반원 + 발톱 주름 */
          g.push(A.path('M' + (cx - 14) + ',' + (cy - 2) + 'Q' + (cx - 14) + ',' + (cy - 12) + ' ' + cx + ',' + (cy - 12) +
            'Q' + (cx + 14) + ',' + (cy - 12) + ' ' + (cx + 14) + ',' + (cy - 2) + 'Z', c, { sw: 1.5 }));
          g.push(A.path('M' + (cx - 14) + ',' + (cy - 2) + 'q2.3,2.4 4.6,0q2.3,2.4 4.6,0q2.3,2.4 4.6,0q2.3,2.4 4.6,0q2.3,2.4 4.6,0q2.3,2.4 4.6,0',
            'none', { stroke: P.ln, sw: 1.2 }));
          /* 크림 */
          g.push(A.rrect(cx - 13.4, cy - 1.6, 26.8, 5.4, 2.4, P.cream, { sw: 1.2 }));
          /* 아랫 껍질 */
          g.push(A.path('M' + (cx - 14) + ',' + (cy + 3.8) + 'Q' + (cx - 14) + ',' + (cy + 12) + ' ' + cx + ',' + (cy + 12) +
            'Q' + (cx + 14) + ',' + (cy + 12) + ' ' + (cx + 14) + ',' + (cy + 3.8) + 'Z', c, { sw: 1.5 }));
          g.push(A.line('M' + (cx - 9) + ',' + (cy + 3.4) + 'q9,2.2 18,0', { stroke: P.lnSoft, sw: 0.9, opacity: 0.45 }));
        };
        mac(-2, -12, P.pinkSoft);
        mac(4, -30, P.mint);
        mac(-3, -48, P.lilac);
        g.push(A.heart ? A.heart(4, -35, 3, P.white, { sw: 0.9 }) : '');
        g.push(A.sparkle(-22, -36, 2.6, P.white, 0.9));
        g.push(A.sparkle(22, -52, 2.2, P.hotSoft, 0.9));
        return { svg: g.join(''), w: 74, h: 62, pinDy: 74 };
      },

      /* 12. 하트 풍선 */
      heartballoon: function () {
        const A = window.ART, P = A.P, g = [];
        g.push(A.ell(0, -1, 16, 3.6, P.hotSoft, { stroke: null, opacity: 0.5 }));
        g.push(A.line('M0,-14Q-5,-38 -14,-56', { stroke: P.lnSoft, sw: 1.2 }));
        g.push(A.line('M0,-14Q3,-48 12,-68', { stroke: P.lnSoft, sw: 1.2 }));
        g.push(A.line('M0,-14Q-1,-34 0,-46', { stroke: P.lnSoft, sw: 1.2 }));
        g.push(A.rrect(-7, -14, 14, 11, 3, P.gold));
        g.push(A.line('M-3,-14v-3M3,-14v-3', { stroke: P.lnSoft, sw: 1.2 }));
        const H = (cx, cy, s, c) => {
          g.push(A.heart ? A.heart(cx, cy, s, c, { sw: 1.6 }) : '');
          g.push(A.ell(cx - s * 0.34, cy - s * 0.42, s * 0.22, s * 0.3, P.white, { stroke: null, opacity: 0.8, rot: -24 }));
        };
        H(-14, -58, 10, P.hot);
        H(12, -70, 11, P.pinkSoft);
        H(0, -48, 7, P.lilac);
        g.push(A.sparkle(24, -46, 2.6, P.white, 0.9));
        g.push(A.sparkle(-24, -72, 2.2, P.white, 0.85));
        return { svg: g.join(''), w: 80, h: 84, pinDy: 96 };
      }
    },

    /* ⑨ 지형별 크기·연출 위치 */
    tune: {
      scale: {
        ribbonbush: 0.72, hibiscus: 0.60, heartneon: 0.52, purikura: 0.54, karaoke: 0.58,
        crepe: 0.62, boutique: 0.78, vanity: 0.52, ribbonbox: 0.68, cafetable: 0.72,
        macaron: 0.72, heartballoon: 0.52
      },
      earOff: {
        ribbonbush: [15, -34], hibiscus: [19, -44], heartneon: [17, -44], purikura: [23, -46],
        karaoke: [19, -40], crepe: [23, -40], boutique: [21, -40], vanity: [21, -44],
        ribbonbox: [19, -38], cafetable: [21, -38], macaron: [17, -36], heartballoon: [15, -44]
      },
      busyOff: {
        ribbonbush: [0, 0], hibiscus: [0, 1], heartneon: [0, 1], purikura: [0, 2],
        karaoke: [0, 1], crepe: [0, 2], boutique: [0, 1], vanity: [0, 2],
        ribbonbox: [0, 1], cafetable: [0, 2], macaron: [0, 1], heartballoon: [0, 1]
      }
    }
  }
};

/* 테마 꺼내기 — 없으면 기본(meadow)으로 안전하게 떨어진다 */
window.THEMES.get = function (id) { return window.THEMES[id] || window.THEMES.meadow; };
