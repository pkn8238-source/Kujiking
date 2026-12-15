/* board.data.js — 판 하나의 '규칙 + 상품' 설정 (겉모습은 theme.js 가 맡는다)
 * 이 파일에는 시리즈가 바뀌어도 그대로인 것만 남긴다:
 *   · rule    판 규칙(칸 수·공개 방식·대기 시간)
 *   · camera  탭했을 때 줌인 연출
 *   · grades  상품 등급별 이름·색·이미지
 *   · results 1~10번 등급 배치(실서버에서는 DB 결과가 들어온다)
 *   · demo_*  미리보기 시작 상태
 * 배경 팔레트·지형 10칸 좌표·지형 그림·캐릭터·힌트 문구는 theme.js 의 THEMES[THEME_ID] 에 있다.
 * 새 시리즈로 바꿀 때는 아래 THEME_ID 한 줄만 바꾸면 된다.
 */
(function () {
  const THEME_ID = 'christmas';                       /* ← 시리즈 교체 지점 (theme.js 의 키) */
  const TH = window.THEMES ? window.THEMES.get(THEME_ID) : {};

  window.BOARD = {
    "board_id": "hide_seek_raid_v4",
    "version": 4,
    "theme": THEME_ID,
    "theme_config": TH,                            /* 렌더러(world.js·app.js)가 읽는 테마 본문 */
    "title": (TH.text && TH.text.boardTitle) || "치이카와 숨바꼭질 토벌전",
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
    "world": TH.world || { "w": 356, "h": 440 },
    "spots": TH.spots || [],
    "characters": TH.characters || [],

    /* 미리보기 시작 상태: 7장 남은 판매 중 (2·5·8번 구매 완료) */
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
})();
