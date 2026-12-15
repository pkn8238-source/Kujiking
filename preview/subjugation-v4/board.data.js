window.BOARD = {
  "board_id": "hide_seek_raid_v4",
  "version": 4,
  "title": "치이카와 숨바꼭질 토벌전",
  "subtitle": "10스팟 · 다 같이 찾는 공동 토벌",
  "rule": {
    "spot_count": 10,
    "reveal": "all_or_nothing",
    "reveal_note": "10/10 다 찾으면 결과 일괄 공개!",
    "state_label": {
      "idle": "아직 안 산 자리",
      "busy": "토벌중...",
      "done": "찾았다! ✦",
      "sealed_result": "봉인중 🔒"
    },
    "grade_hidden_until_complete": true
  },
  "theme": {
    "id": "meadow_ep1",
    "name": "먼작귀 1화풍 초원",
    "palette": {
      "ln": "#7A5239",
      "lnSoft": "#A07E67",
      "paper": "#FFFCF3",
      "ground": "#FEFAF0",
      "grassPale": "#E9F4D8",
      "grass": "#BEDFA0",
      "grassDeep": "#A8CE86",
      "sky": "#DCEEFA",
      "skyEdge": "#C6E3F4",
      "hill": "#D9EDC4",
      "water": "#C4E5F4",
      "waterDeep": "#A6D6EC",
      "rock": "#EAE5DA",
      "rockDark": "#D8D0C3",
      "wood": "#EFCDA4",
      "woodDark": "#DFB684",
      "woodDeep": "#C99E6D",
      "white": "#FFFFFF",
      "cream": "#FFF7E6",
      "pink": "#FF9DBE",
      "pinkSoft": "#FBC9DA",
      "pinkDeep": "#E8719F",
      "yellow": "#FFE49B",
      "yellowDeep": "#F7C45B",
      "blue": "#A8CFF0",
      "violet": "#CDBBE9",
      "text": "#5C4033",
      "subtext": "#8C7360",
      "shadow": "#EDE4D2"
    }
  },
  "camera": {
    "focus_zoom": 1.9,
    "zoom_in_ms": 780,
    "hold_ms": 1500,
    "zoom_out_ms": 700
  },
  "world": {
    "w": 356,
    "h": 440
  },
  "spots": [
    {
      "no": 1,
      "spot_id": "s01",
      "terrain": "bush",
      "label": "수풀",
      "x": 0.146,
      "y": 0.336,
      "hint": "수풀이 부스럭!"
    },
    {
      "no": 2,
      "spot_id": "s02",
      "terrain": "tree",
      "label": "큰 나무",
      "x": 0.421,
      "y": 0.332,
      "hint": "나무 위가 수상해!"
    },
    {
      "no": 3,
      "spot_id": "s03",
      "terrain": "rock",
      "label": "바위",
      "x": 0.82,
      "y": 0.341,
      "hint": "바위 뒤에 숨었나?"
    },
    {
      "no": 4,
      "spot_id": "s04",
      "terrain": "flowerbed",
      "label": "꽃밭",
      "x": 0.157,
      "y": 0.573,
      "hint": "꽃밭이 흔들흔들!"
    },
    {
      "no": 5,
      "spot_id": "s05",
      "terrain": "bridge",
      "label": "나무 다리",
      "x": 0.464,
      "y": 0.6,
      "rot": 24,
      "hint": "다리 밑을 봐!"
    },
    {
      "no": 6,
      "spot_id": "s06",
      "terrain": "log",
      "label": "통나무",
      "x": 0.831,
      "y": 0.573,
      "hint": "통나무 속이 수상해!"
    },
    {
      "no": 7,
      "spot_id": "s07",
      "terrain": "fence",
      "label": "울타리",
      "x": 0.146,
      "y": 0.795,
      "hint": "울타리 틈을 봐!"
    },
    {
      "no": 8,
      "spot_id": "s08",
      "terrain": "water",
      "label": "물가",
      "x": 0.607,
      "y": 0.809,
      "hint": "물가에 발자국!"
    },
    {
      "no": 9,
      "spot_id": "s09",
      "terrain": "well",
      "label": "우물",
      "x": 0.876,
      "y": 0.8,
      "hint": "우물 안이 캄캄!",
      "pin": [
        6,
        18
      ]
    },
    {
      "no": 10,
      "spot_id": "s10",
      "terrain": "stump",
      "label": "그루터기",
      "x": 0.36,
      "y": 0.936,
      "hint": "그루터기 뒤에!"
    }
  ],
  "characters": [
    {
      "id": "fox",
      "name": "여우",
      "color": "pink",
      "weapon": "star_wand"
    },
    {
      "id": "raccoon",
      "name": "너구리",
      "color": "blue",
      "weapon": "star_spear"
    },
    {
      "id": "pig",
      "name": "돼지",
      "color": "yellow",
      "weapon": "star_hammer"
    }
  ],
  "reward": {
    "card_back": true,
    "note": "등급은 끝까지 비공개"
  },
  "demo_busy": [
    2,
    5,
    8
  ]
};
