/* =========================================================
   쿠지킹 KUJIKING — 포트원(PortOne) V2 결제 설정
   ---------------------------------------------------------
   · STORE_ID / 채널 키(channel-key-...) 는 브라우저에 노출되어도 되는 공개값입니다.
     (포트원 V2 API Secret, 웹훅 시크릿, KG이니시스 INIAPI Key/IV 같은 비밀값은
      절대 여기에 넣지 마세요. 비밀값은 서버(Supabase Edge Function)에서만 씁니다.)
   · 값은 포트원 관리자콘솔에서 복사합니다.
       Store ID        : 결제 연동 → 연동 정보 → 식별코드·API Keys → V2 API
       채널 키          : 결제 연동 → 연동 정보 → 채널 관리 → 채널 클릭 → 채널 키
   · v4.5.0 부터 메인 사이트(index.html · assets/app.js)도 이 파일을 읽어
     판 상세 '바로 뽑기 결제'와 보관함 택배비 결제에 LIVE_CHANNEL 을 씁니다.
     (결제 성공 여부는 브라우저가 아니라 서버 DB 함수가 포트원 API 로 다시 검증합니다)
   ========================================================= */
window.KUJI_PAY = {
  /* 포트원 V2 상점 아이디 (store-xxxxxxxx-....) */
  STORE_ID: 'store-533add3e-6389-4cb9-8491-d430f14ca44d',

  /* ── 테스트 채널 (심사·검수용 · 실 결제 승인·출금 없음) ───────── */
  CHANNELS: [
    { id: 'kpn',    label: '한국결제네트웍스', mid: 'merchantest6', key: 'channel-key-ef697a0e-698c-4e3e-9933-e297ebd997a5' },
    { id: 'inicis', label: 'KG이니시스',       mid: 'INIpayTest',   key: 'channel-key-72cd2f7a-e6a3-49a2-82a9-a6509fa75368' }
  ],

  /* ── 실연동 채널 (KG이니시스 · MID MOI2924724 · V2 결제창) ───────
     · 포트원 콘솔에 채널 등록이 끝난 실제 계약 채널입니다.
     · 바로오픈(실연동) 승인 전에는 결제창이 열리지 않거나 승인이 거절됩니다.
     · 승인된 뒤 주소 뒤에 ?live=1 을 붙이면 이 채널이 선택지로 나타나고,
       기본 금액은 소액 테스트 금액(TEST_AMOUNTS[0])으로 잡힙니다.
       예) https://kujiking.co.kr/pay-test.html?live=1
     · ?live=1 이 없으면 화면에 나오지 않으므로, 심사 담당자가 기본 주소로
       들어왔을 때 실결제 채널을 잘못 건드릴 일이 없습니다.                */
  LIVE_CHANNEL: {
    id: 'inicis_live',
    label: 'KG이니시스',
    mid: 'MOI2924724',
    pg: 'inicis_v2',
    key: 'channel-key-5d79a9ad-2257-46c1-aa62-3fc666558d7c',
    live: true
  },

  /* 실연동 소액 테스트 금액 후보 (원) — 첫 값이 기본 선택 */
  TEST_AMOUNTS: [1000, 5000],

  /* 판매 상품 (1장 가격은 사이트·스마트스토어와 같은 값) */
  PRODUCTS: [
    {
      id: 'gyaru',
      name: '[치이카와] 갸루 치이카와 쿠지 뽑기권 1장',
      short: '갸루 치이카와 쿠지',
      unit: 15500,
      cover: 'assets/products/gyaru-chiikawa/cover.jpg'
    },
    {
      id: 'xmas',
      name: '[치이카와] 크리스마스 쿠지 뽑기권 1장',
      short: '크리스마스 치이카와 쿠지',
      unit: 9900,
      cover: 'assets/products/xmas-chiikawa/cover.jpg'
    }
  ],

  /* ── 결제 검증 서버 (v4.5.17) ──────────────────────────────
     Supabase DB 의 pg_net 아웃바운드가 죽어서, 포트원 V2 결제 검증은
     AWS 상시 서버가 대신합니다. (서버 코드: GitHub server/kjpay_api.py)
       GET  /health                → {"ok":true,"portone":true,"db":true}
       POST /api/pay/issue-coupons → 뽑기권 결제 검증 + 쿠폰 발급
       POST /api/pay/delivery      → 택배비 결제 검증 + 배송 신청
     · 여기에는 주소만 둡니다. 포트원 시크릿·서비스 역할 키는 서버에만 있습니다.
     · /health 가 실패하면 사이트는 자동으로 '카드결제 준비 중'으로 잠깁니다. */
  VERIFY_API: 'https://3-35-159-62.sslip.io:80',

  /* 한 번에 살 수 있는 최대 장수 (사이트 연뽑 최대 20장과 동일) */
  MAX_QTY: 20,

  /* 설정 파일 캐시 무효화용 (pay-test.html 의 ?v= 와 함께 올린다) */
  CONFIG_VERSION: '4.5.17'
};
