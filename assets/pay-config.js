/* =========================================================
   쿠지킹 KUJIKING — 포트원(PortOne) V2 결제 설정 (PG 심사용)
   ---------------------------------------------------------
   · STORE_ID / CHANNELS 의 key 는 브라우저에 노출되어도 되는 공개값입니다.
     (포트원 V2 API Secret, 웹훅 시크릿 같은 비밀값은 절대 여기에 넣지 마세요)
   · 값은 포트원 관리자콘솔에서 복사합니다.
       Store ID        : 결제 연동 → 연동 정보 → 식별코드·API Keys → V2 API
       채널 키(테스트) : 결제 연동 → 연동 정보 → 채널 관리 → 채널 클릭 → 채널 키
   · 아래 두 채널은 '테스트 연동' 채널입니다. (실 결제 승인·출금 없음)
       한국결제네트웍스(KPN) : 일반결제창 / 테스트 MID merchantest6
       KG이니시스            : 일반결제창 / 테스트 MID INIpayTest
   ========================================================= */
window.KUJI_PAY = {
  /* 포트원 V2 상점 아이디 (store-xxxxxxxx-....) */
  STORE_ID: 'store-533add3e-6389-4cb9-8491-d430f14ca44d',

  /* 테스트 채널 키 (channel-key-xxxxxxxx-....) */
  CHANNELS: [
    { id: 'kpn',    label: '한국결제네트웍스', mid: 'merchantest6', key: 'channel-key-ef697a0e-698c-4e3e-9933-e297ebd997a5' },
    { id: 'inicis', label: 'KG이니시스',       mid: 'INIpayTest',   key: 'channel-key-72cd2f7a-e6a3-49a2-82a9-a6509fa75368' }
  ],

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

  /* 한 번에 살 수 있는 최대 장수 (사이트 연뽑 최대 20장과 동일) */
  MAX_QTY: 20
};
