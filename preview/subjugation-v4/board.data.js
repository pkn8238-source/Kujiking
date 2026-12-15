/* board.data.js — 판 설정 하나로 화면 전체를 그린다.
 * 실제 쿠지킹 판 상세(상품 구성 & 뽑기판) 안에 들어가는 '숨바꼭질 10구 토벌전' 필드.
 * 상태: hunt(판매 중·토벌중...) → count(10/10 완판, 5분 카운트다운) → reveal(전체 동시 공개)
 */
window.BOARD = {
  "board_id": "hide_seek_raid_v4",
  "version": 4,
  "title": "치이카와 숨바꼭질 토벌전",
  "rule": {
    "spot_count": 10,
    "reveal": "all_at_once",
    "reveal_wait_sec": 300,
    "result_open_note": "10/10 토벌 완료! 전체 공개까지"
  },
  "camera": {
    "focus_zoom": 1.85,
    "zoom_in_ms": 430,
    "hold_ms": 520,
    "zoom_out_ms": 400
  },
  "world": { "w": 356, "h": 440 },
  "spots": [
    { "no": 1, "spot_id": "s01", "terrain": "bush", "label": "수풀", "x": 0.146, "y": 0.336, "hint": "수풀이 부스럭!" },
    { "no": 2, "spot_id": "s02", "terrain": "tree", "label": "큰 나무", "x": 0.421, "y": 0.332, "hint": "나무 위가 수상해!" },
    { "no": 3, "spot_id": "s03", "terrain": "rock", "label": "바위", "x": 0.82, "y": 0.341, "hint": "바위 뒤에 숨었나?" },
    { "no": 4, "spot_id": "s04", "terrain": "flowerbed", "label": "꽃밭", "x": 0.157, "y": 0.573, "hint": "꽃밭이 흔들흔들!" },
    { "no": 5, "spot_id": "s05", "terrain": "bridge", "label": "나무 다리", "x": 0.464, "y": 0.6, "rot": 24, "hint": "다리 밑을 봐!" },
    { "no": 6, "spot_id": "s06", "terrain": "log", "label": "통나무", "x": 0.831, "y": 0.573, "hint": "통나무 속이 수상해!" },
    { "no": 7, "spot_id": "s07", "terrain": "fence", "label": "울타리", "x": 0.146, "y": 0.795, "hint": "울타리 틈을 봐!" },
    { "no": 8, "spot_id": "s08", "terrain": "water", "label": "물가", "x": 0.607, "y": 0.809, "hint": "물가에 발자국!" },
    { "no": 9, "spot_id": "s09", "terrain": "well", "label": "우물", "x": 0.876, "y": 0.8, "hint": "우물 안이 캄캄!", "pin": [6, 18], "bubbleDy": -14 },
    { "no": 10, "spot_id": "s10", "terrain": "stump", "label": "그루터기", "x": 0.36, "y": 0.936, "hint": "그루터기 뒤에!" }
  ],
  "characters": [
    { "id": "fox", "name": "여우", "color": "pink", "weapon": "star_wand" },
    { "id": "raccoon", "name": "너구리", "color": "blue", "weapon": "star_spear" },
    { "id": "pig", "name": "돼지", "color": "yellow", "weapon": "star_hammer" }
  ],
  /* 미리보기 시작 상태: 8장 남은 판매 중 (2·5·8번 구매 완료) */
  "demo_busy": [2, 5, 8],
  /* 아무 자리도 누르지 않고 공개 테스트한 경우 '내 자리'로 쓰는 샘플 */
  "demo_mine": [2, 8],
  /* 샘플 공개 구성 — A상 1 · B상 2 · C상 2 · P상 5 (카드 개봉 모달에서 상품 이미지·이름 사용) */
  "grades": {
    "A": { "label": "A상", "name": "크리스마스 마켓 빅 누이 · 치이카와", "color": "#e8402a", "bg": "#ffe4df", "desc": "크리스마스 한정 빅 사이즈 인형 · 약 40cm", "img": "https://kujiking.co.kr/assets/products/xmas3-chiikawa/tier_b2.jpg?v=4.9.22" },
    "B": { "label": "B상", "name": "치이카와 클리닉 · 간호사 시사 (간호모)", "color": "#f2750f", "bg": "#ffeadb", "desc": "클리닉 시리즈 마스코트 · 간호모 포함", "img": "https://ptqonefsjhusyuofgius.supabase.co/storage/v1/object/public/board-images/1000ku/tier_F.jpg" },
    "C": { "label": "C상", "name": "홍콩 한정 마켓백 · 치이카와", "color": "#2563eb", "bg": "#e5eeff", "desc": "홍콩 한정 판매 마켓백 2종 랜덤", "img": "https://kujiking.co.kr/assets/products/gyaru6/items/d7_hk_bag_chiikawa.jpg?v=4.9.22" },
    "P": { "label": "P상", "name": "치이카와 카드 1팩", "color": "#9a7a1e", "bg": "#fbf1cf", "desc": "치이카와 카드팩 1팩 · 반환 시 1,000P", "img": "https://kujiking.co.kr/assets/products/gyaru6/p_card.jpg?v=4.9.22" }
  },
  "results": [
    { "no": 1, "grade": "P" },
    { "no": 2, "grade": "B" },
    { "no": 3, "grade": "P" },
    { "no": 4, "grade": "C" },
    { "no": 5, "grade": "P" },
    { "no": 6, "grade": "B" },
    { "no": 7, "grade": "P" },
    { "no": 8, "grade": "C" },
    { "no": 9, "grade": "A" },
    { "no": 10, "grade": "P" }
  ]
};
