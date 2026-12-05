/* =========================================================
   쿠지킹 KUJIKING — app.js  (v4.5.1, vanilla · no build step)
   ---------------------------------------------------------
   · 해시 라우팅: #/  #/board/:id  #/my  #/winners  #/fairness  #/admin
   · 회원가입/로그인, 내 쿠폰함, 내 보관함(배송·포인트 전환),
     교환 코드 입력 → 뽑기권 지급, 실시간 판매 현황
   · Supabase 키가 없으면 데모 모드(localStorage)로 100% 동작
   · SHA-256 은 Web Crypto 가 없으면(HTTP 접속) 순수 JS 로 계산
   ========================================================= */
(function () {
  'use strict';

  var STATE_KEY = 'kujiking.state.v2';
  var STATE_KEY_V1 = 'kujiking.state.v1';
  var SESSION_KEY = 'kujiking.session.v2';
  var APP_TAG = 'kujiking';
  var STATE_VERSION = 6;   // v6: 포인트로 뽑기 제거 + 굿즈샵(goods_items·goods_orders) 추가로 재시드
  var MAX_TICKETS = 500;

  /* ---------- 스토어 · 카카오톡 채널 링크 (2026-11-24 개설) ---------- */
  var STORE_URL = 'https://smartstore.naver.com/kujiking';
  var STORE_PRODUCT_URL = 'https://smartstore.naver.com/kujiking/products/13893473264';
  /* v4.4.2 — 크리스마스 치이카와 판 (스마트스토어 상품번호 13896155551) · v4.5.2 9,900원 오픈 이벤트 표기 제거 */
  /* v4.5.12 — 크리스마스 특집 2탄(13911032464)·스페셜 이벤트(13911118130) 판매 오픈 */
  var STORE_XMAS_URL = 'https://smartstore.naver.com/kujiking/products/13911032464';
  var STORE_EVENT_URL = 'https://smartstore.naver.com/kujiking/products/13911118130';
  /* v4.5.16 — 갸루 치이카와 2탄(13911183083) 판매 오픈 */
  var STORE_GYARU2_URL = 'https://smartstore.naver.com/kujiking/products/13911183083';
  /* v4.5.51 — 지루한 일상생활 속 미소녀 도파민 뽑기(13914471022) 판매 오픈 */
  var STORE_DOPAMINE_URL = 'https://smartstore.naver.com/kujiking/products/13914471022';
  /* v4.5.55 — 갸루 치이카와 3탄(한정 마코, 13915737233) 스토어 상품 등록(판매중지 대기) */
  /* v4.5.56 — 갸루 3탄 정식 오픈 + 갸루 2탄 앵콜 조기마감, 홈 팝업을 '앵콜 요청 폭주 3탄 오픈'으로 교체 */
  /* v4.5.57 — 3탄 대표이미지를 대표님 제작 원본 포스터(1254×1254)로 교체, 팝업 이미지도 같은 포스터 */
  /* v4.5.58 — 포스터 오타 수정본(쟈루 버전 → 갸루 버전)으로 대표이미지·팝업 교체 */
  /* v4.5.64 — 갸루 2탄(조기마감, 196/300) 홈 '마감' 노출 + 구매·뽑기 잠금 */
  /* v4.5.84 — 갸루 우사기 너 어딧어? 400뽑(11,000원) 판 스토어 링크 연결, 쿠폰 팝업 맨 위에 추가·완판 갸루 1탄 링크 정리 */

  var STORE_GYARU3_URL = 'https://smartstore.naver.com/kujiking/products/13915737233';
  /* v4.5.84 — 갸루 우사기 너 어딧어?(13918073173 · 11,000원 400장) 스토어 등록 */
  var STORE_USAGI_URL = 'https://smartstore.naver.com/kujiking/products/13918073173';
  /* v4.5.93 — 체인소맨 자체쿠지(13920328583 · 9,900원 400장) 스토어 등록 */
  var STORE_CHAINSAW_URL = 'https://smartstore.naver.com/kujiking/products/13920328583';
  /* v4.6.33 — 갸루 치이카와 야호! 2탄 감사 이벤트(13926787764 · 15,500원 400장) 스토어 등록 */
  var STORE_GYARU5_URL = 'https://smartstore.naver.com/kujiking/products/13926787764';
  /* v4.5.13 — 판별 스토어 링크 기본값 (DB app_settings.board_store_urls 가 비어 있어도 바로 연결) */
  var BOARD_STORE_DEFAULTS = {
    'f493737d-e3a1-405c-9aec-e4a8a31b1015': 'https://smartstore.naver.com/kujiking/products/13918073173',
    '0d1a5e00-0031-4a00-9000-000000000031': 'https://smartstore.naver.com/kujiking/products/13911183083',
    '0d1a5e00-0032-4a00-9000-000000000032': 'https://smartstore.naver.com/kujiking/products/13911032464',
    '0d1a5e00-0033-4a00-9000-000000000033': 'https://smartstore.naver.com/kujiking/products/13911118130',
    '3f810f2b-851c-4eaf-9966-bf681b3ca2b0': 'https://smartstore.naver.com/kujiking/products/13914471022',
    'b6b11bf8-9b19-47a9-8ed3-a514de1c4afc': 'https://smartstore.naver.com/kujiking/products/13915737233',
    '806dbfd2-cd8b-4f84-90d9-e63d8cadf95b': 'https://smartstore.naver.com/kujiking/products/13920328583',
    /* v4.6.33 — [치이카와] 갸루 치이카와 야호! 2탄 감사 이벤트 */
    '59fedb17-d219-4e77-a68f-a1a8d068adc8': 'https://smartstore.naver.com/kujiking/products/13926787764'
  };
  var KAKAO_CHAT_URL = 'https://pf.kakao.com/_xnxhmvX/chat';

  /* ---------- 회원가입 이메일 제한 ----------
     스팸 가입 방지를 위해 네이버·지메일 주소만 가입을 받는다.
     이미 가입한 다른 도메인 계정도 로그인은 그대로 된다(가입에만 적용). */
  var SIGNUP_EMAIL_DOMAINS = ['naver.com', 'gmail.com'];
  var SIGNUP_EMAIL_NOTE = '스팸 가입 방지를 위해 @naver.com 또는 @gmail.com 이메일만 가입할 수 있습니다.';
  var SIGNUP_EMAIL_ERROR = '네이버(@naver.com) 또는 지메일(@gmail.com) 이메일로만 회원가입할 수 있습니다.';

  /* ---------- 판매 초기화 서버 함수 (Supabase SQL Editor 에 한 번 설치) ---------- */
  var RESET_BOARD_SQL = [
    '-- 쿠지킹: 한 판의 판매 기록(티켓·보관함·배송요청)을 0건으로 초기화 (관리자 전용)',
    'create or replace function public.admin_reset_board(p_board_id uuid)',
    'returns jsonb',
    'language plpgsql security definer set search_path = public, extensions',
    'as $$',
    'declare',
    '  v_sold integer;',
    'begin',
    '  if not public.is_admin() then',
    "    raise exception '관리자만 사용할 수 있습니다.';",
    '  end if;',
    '',
    "  select count(*) into v_sold from public.tickets where board_id = p_board_id and status = 'sold';",
    '',
    '  delete from public.deliveries where board_id = p_board_id;',
    '  delete from public.draws      where board_id = p_board_id;',
    '  update public.tickets',
    "     set status = 'available', buyer_id = null, buyer_name = null, grade = null, drawn_at = null",
    '   where board_id = p_board_id;',
    "  update public.boards set status = 'open' where id = p_board_id;",
    '',
    "  return jsonb_build_object('board_id', p_board_id, 'reset', v_sold);",
    'end;',
    '$$;',
    '',
    'grant execute on function public.admin_reset_board(uuid) to authenticated;'
  ].join('\n');

  var CATEGORIES = ['드래곤볼', '헌터×헌터', '죠죠의 기묘한 모험', '약사의 혼잣말', '원피스', '귀멸의 칼날', '주술회전', '체인소맨', '나의 히어로 아카데미아', '산리오', '치이카와', '미소녀', '자체 스페셜'];
  /* =========================================================
     v4.5.74 — 홈 '지금 열린 쿠지판'을 인형·마코 / 피규어 좌우 2열(파스텔 존)로 나눈다.
     · 왼쪽 인형·마코 존(연핑크) · 오른쪽 피규어 존(연블루), 가운데 스티치 점선
     · 카테고리·금액 필터 대신 '진행 중인 판 | 종료된 판' 탭
     · 좁은 칸(약 170px)에는 홈 기본 가로형 카드 대신 전용 미니 카드(.board-card.is-mini)를 쓴다.
     ========================================================= */
  /* v4.5.91 — 인형·마코/TCG 구분은 '카테고리(IP 라벨)'와 별개로 고른다.
     · 미소녀 판(미소녀 도파민 뽑기)은 IP 라벨은 그대로 '미소녀'로 두고 홈에서는 'TCG' 칸에 놓는다.
     · 체인소맨(레제) 판도 같은 이유로 TCG 칸.
     v4.6.39 — 기남 님 지시로 화면 라벨만 '피규어' → 'TCG'. DB category 키·그룹 id(figure)는 그대로 둔다. */
  var BOARD_GROUPS = [
    { id: 'doll', label: '인형·마코',
      cats: ['치이카와', '산리오', '자체 스페셜'] },
    { id: 'figure', label: 'TCG',
      cats: ['드래곤볼', '헌터×헌터', '죠죠의 기묘한 모험', '약사의 혼잣말', '원피스', '귀멸의 칼날', '주술회전', '체인소맨', '나의 히어로 아카데미아', '미소녀'] }
  ];
  /* 목록에 없는 새 카테고리도 어느 쪽엔가 들어가게 — 피규어 계열 키워드면 피규어 */
  function groupOfBoard(board) {
    var cat = String((board && board.category) || '');
    for (var i = 0; i < BOARD_GROUPS.length; i++) {
      if (BOARD_GROUPS[i].cats.indexOf(cat) !== -1) return BOARD_GROUPS[i].id;
    }
    if (/피규어|프라이즈|드래곤볼|헌터|죠죠|원피스|귀멸|주술|히어로|약사|나루토|블리치|건담|원형|체인소|레제|미소녀/.test(cat)) return 'figure';
    return 'doll';
  }
  function groupById(id) {
    for (var i = 0; i < BOARD_GROUPS.length; i++) if (BOARD_GROUPS[i].id === id) return BOARD_GROUPS[i];
    return BOARD_GROUPS[0];
  }
  var PRICE_BANDS = [
    { id: 'all', label: '전체 금액' },
    { id: 'under', label: '1만 원 이하' },
    { id: 'mid', label: '1만 원대' },
    { id: 'premium', label: '프리미엄' }
  ];
  /* v4.3.0 — 등급을 A~Z(26) + AA~ 까지 확장. P는 P상(굿즈 포인트) 전용으로 비워 둔다. */
  var GRADES = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'AA', 'AB', 'AC'];
  /* 관리자 판 편집에서는 P상(굿즈 포인트)도 등급으로 고를 수 있다
     v4.6.24 — 한 판에 B상이 여러 종류(B1·B2·B3)인 판도 편집기에서 원래 등급이 그대로 선택되도록
     목록에 없는 등급은 그 행에만 보충한다(저장할 때 다른 등급으로 덮어써지는 것 방지). */
  var TIER_GRADES = GRADES.concat(['P']);
  function tierGradeOptions(grade) {
    var list = TIER_GRADES.slice();
    if (grade && list.indexOf(grade) < 0) list.push(grade);
    return list;
  }

  var state = null;
  var mapCache = new Map();
  var ui = {
    view: 'home',
    boardId: null,
    boardTab: 'main',
    myTab: 'coupons',
    selDraws: [],            /* v4.4.21 — 내 보관함 합배송 선택 (보관중 draw id 목록) */
    adminTab: 'members',
    pages: {},                /* v4.4.31 — 관리자 목록별 현재 페이지 (1페이지 15개) */
    filters: { category: '전체', price: 'all', sort: 'recommend' },
    /* v4.5.74 — 홈 판 상태 탭 상태: 'live'(진행 중인 판) / 'closed'(종료된 판) */
    homeStatus: 'live',
    fairnessBoardId: null,
    winnersBoardId: 'all',
    draw: null,
    pendingCode: '',
    pendingBulkCode: null,   /* N장 코드 — 로그인 뒤 자동 지급 대기 */
    lastGen: null,
    genQty: 1,               /* 관리자: 코드 1개당 뽑기권 장수 */
    editingBoardId: null,
    goodsEditingId: null,     /* 관리자 굿즈 관리 — 수정 중인 굿즈 */
    authTab: 'login',
    memberQuery: '',
    /* v4.6.0 — 👥 관리자 회원 탭은 처음 30명만 그리고 '더 보기'로 30명씩 늘린다
       (카드결제·쿠폰 탭과 같은 방식 · 모바일에서 한 번에 다 그리면 무겁다) */
    memberLimit: 30,
    /* v4.4.59 — 관리자 배송·출고 '판별 필터'에서 고른 판 ('' = 전체) */
    deliveryBoard: '',
    /* v4.4.53 — 관리자 포인트 전환 내역 검색어 · 보기 방식(회원별/최근순) · 펼친 회원 */
    pcQuery: '', pcView: 'member', pcOpen: {}, pcDetailBusy: false,
    /* v4.5.24 — 💳 카드결제·쿠폰: 기간(오늘 / 최근 7일 / 전체) · 조회 중 여부
       v4.5.33 — 내역 종류 필터(전체 / 카드결제 / 교환코드) */
    cardPayRange: 'today', cardPayBusy: false, cardPayFilter: 'all',
    /* v4.5.98 — 💳 카드결제·쿠폰 내역은 처음 30건만 그리고 '더 보기'로 30건씩 늘린다
       (1,300건을 한 번에 그리면 아이폰 사파리가 버벅인다) */
    cardPayLimit: 30,
    /* v4.5.67 — 운영자 → 회원 쪽지: 관리자 받는 회원 검색·선택 상태 */
    noteQuery: '', notePick: {}, noteAll: false, noteOpen: {}, noteBusy: false, noteSending: false,
    grantUserId: null,
    revoke: null,
    points: null,            /* 관리자: 포인트 지급·차감 모달 상태 (v4.4.19) */
    adminBusy: false,
    ready: false
  };

  /* =========================================================
     1. 기본 유틸
     ========================================================= */
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function fieldValue(form, name) {
    var el = form.querySelector('[name="' + name + '"]');
    return el ? el.value : '';
  }
  function escapeHtml(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  /* 네이버·지메일만 가입 허용 (로그인에는 쓰지 않는다) */
  function emailDomainOf(email) {
    var v = String(email == null ? '' : email).trim().toLowerCase();
    var at = v.lastIndexOf('@');
    return at === -1 ? '' : v.slice(at + 1).trim();
  }
  function isAllowedSignupEmail(email) {
    return SIGNUP_EMAIL_DOMAINS.indexOf(emailDomainOf(email)) !== -1;
  }
  var h = escapeHtml;
  /* 실물 커버 등 상품 이미지 캐시 갱신용 버전 (커버 교체 시 올린다)
     v4.5.19 — 갸루 2탄 등급 카드·라인업 이미지를 DB 구성 반영 전까지 이전 것으로 되돌림 */
  var COVER_VER = '4.6.42';
  /* 판마다 지정한 스토어 링크가 없을 때 쓰는 기본 스마트스토어 상품 주소 */
  var DEFAULT_STORE_URL = STORE_PRODUCT_URL;
  /* P상(굿즈 포인트) 카드 기본 이미지 — 판에 P상 이미지가 없으면 이 이미지를 쓴다 */
  var POINT_IMG = 'assets/products/point/p.jpg';
  function coverSrc(url) {
    if (!url || !/^(\.\/)?assets\/products\//.test(url)) return url;
    return url + (url.indexOf('?') === -1 ? '?v=' : '&v=') + COVER_VER;
  }
  /* 판 상품 폴더의 세트 라인업 배너 — 등록된 값이 없으면 등급 이미지 경로에서 추론 */
  function lineupSrcOf(board) {
    if (!board) return '';
    var direct = board.lineupImage || (manualOf(board).image || '');
    if (direct) return direct;
    var imgs = (board.tiers || []).map(function (t) { return t && t.image; }).filter(Boolean);
    for (var i = 0; i < imgs.length; i++) {
      var m = /^(?:\.\/)?(assets\/products\/[A-Za-z0-9_-]+)\//.exec(imgs[i]);
      if (m) return m[1] + '/lineup.jpg';
    }
    return '';
  }
  var ICONS = {
    ticket: '<path d="M4 7h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7z"/><path d="M14 7v10"/>',
    crown: '<path d="M3 8l4.5 4L12 4l4.5 8L21 8l-2 11H5L3 8z"/><path d="M5 19h14"/>',
    gift: '<rect x="3" y="8" width="18" height="13" rx="2.2"/><path d="M3 12.5h18M12 8v13"/><path d="M12 8S10 3.5 7.6 3.5 6.4 8 12 8zM12 8s2-4.5 4.4-4.5S17.6 8 12 8z"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2.2"/><path d="M5 15V5.5A2.5 2.5 0 0 1 7.5 3H16"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="M8 12.4l2.6 2.6L16 9.6"/>',
    x: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    alert: '<path d="M12 3.2l9.2 16.3H2.8L12 3.2z"/><path d="M12 9.2v4.6M12 17h.01"/>',
    box: '<path d="M3.5 8.5 12 4l8.5 4.5v7L12 20l-8.5-4.5v-7z"/><path d="M3.5 8.5 12 13l8.5-4.5M12 13v7"/>',
    truck: '<path d="M2.5 6.5h11v9h-11z"/><path d="M13.5 10h4l3 3v2.5h-7z"/><circle cx="6.5" cy="17.5" r="1.8"/><circle cx="17" cy="17.5" r="1.8"/>',
    ticket2: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><path d="M9 6v12M15 6v12"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5V12l3 2"/>'
  };
  function icon(name, cls) {
    return '<svg class="ico' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || '') + '</svg>';
  }
  function fmt(n) { return Number(n || 0).toLocaleString('ko-KR'); }
  function won(n) { return fmt(n) + '원'; }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function waitMs(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function nowISO() { return new Date().toISOString(); }
  function uid(prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function randomBytes(n) {
    var arr = new Uint8Array(n);
    var c = getCrypto();
    if (c && c.getRandomValues) {
      c.getRandomValues(arr);
    } else {
      for (var i = 0; i < n; i++) arr[i] = Math.floor(Math.random() * 256);
    }
    return arr;
  }
  function getCrypto() {
    if (typeof globalThis !== 'undefined' && globalThis.crypto) return globalThis.crypto;
    if (typeof window !== 'undefined' && window.crypto) return window.crypto;
    return null;
  }
  function randomSeed() {
    return Array.prototype.map.call(randomBytes(32), function (b) {
      return b.toString(16).padStart(2, '0');
    }).join('');
  }
  function randomCode() {
    var chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    var bytes = randomBytes(8);
    var out = '';
    for (var i = 0; i < 8; i++) out += chars[bytes[i] % chars.length];
    return 'KJ-' + out.slice(0, 4) + '-' + out.slice(4);
  }
  function randInt(max) { return randomBytes(4).reduce(function (a, b) { return a + b; }, 0) % max; }

  /* ---------- SHA-256 ----------
     HTTP(비보안 컨텍스트)에서는 window.crypto.subtle 이 없어서
     Web Crypto 를 쓰면 첫 화면이 죽습니다. 그래서 순수 JS 구현을
     항상 함께 두고, crypto.subtle 이 없으면 이쪽으로 계산합니다.
     두 경로의 결과(hex)는 완전히 동일합니다. */
  var SHA_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  function utf8Bytes(str) {
    var s = String(str);
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 0x80) {
        out.push(c);
      } else if (c < 0x800) {
        out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
      } else if (c >= 0xd800 && c <= 0xdbff && i + 1 < s.length) {
        var c2 = s.charCodeAt(++i);
        var cp = 0x10000 + ((c - 0xd800) << 10) + (c2 - 0xdc00);
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 63), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
      } else {
        out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      }
    }
    return new Uint8Array(out);
  }
  function rotr(x, n) { return (x >>> n) | (x << (32 - n)); }
  function sha256BytesHex(bytes) {
    var l = bytes.length;
    var total = ((l + 9 + 63) >> 6) << 6;
    var buf = new Uint8Array(total);
    buf.set(bytes);
    buf[l] = 0x80;
    var bitHi = Math.floor((l * 8) / 4294967296);
    var bitLo = (l * 8) >>> 0;
    buf[total - 8] = (bitHi >>> 24) & 255;
    buf[total - 7] = (bitHi >>> 16) & 255;
    buf[total - 6] = (bitHi >>> 8) & 255;
    buf[total - 5] = bitHi & 255;
    buf[total - 4] = (bitLo >>> 24) & 255;
    buf[total - 3] = (bitLo >>> 16) & 255;
    buf[total - 2] = (bitLo >>> 8) & 255;
    buf[total - 1] = bitLo & 255;

    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var w = new Uint32Array(64);

    for (var off = 0; off < total; off += 64) {
      for (var i = 0; i < 16; i++) {
        var p = off + i * 4;
        w[i] = ((buf[p] << 24) | (buf[p + 1] << 16) | (buf[p + 2] << 8) | buf[p + 3]) >>> 0;
      }
      for (i = 16; i < 64; i++) {
        var s0 = (rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3)) >>> 0;
        var s1 = (rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10)) >>> 0;
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], hh = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) >>> 0;
        var ch = ((e & f) ^ (~e & g)) >>> 0;
        var t1 = (hh + S1 + ch + SHA_K[i] + w[i]) >>> 0;
        var S0 = (rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) >>> 0;
        var maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
        var t2 = (S0 + maj) >>> 0;
        hh = g; g = f; f = e; e = (d + t1) >>> 0;
        d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + hh) >>> 0;
    }
    var hex = '';
    for (i = 0; i < 8; i++) hex += ('00000000' + H[i].toString(16)).slice(-8);
    return hex;
  }
  function sha256FallbackHex(text) { return sha256BytesHex(utf8Bytes(text)); }

  function sha256Hex(text) {
    var str = String(text == null ? '' : text);
    var c = getCrypto();
    if (c && c.subtle && c.subtle.digest) {
      try {
        var data = utf8Bytes(str);
        return c.subtle.digest('SHA-256', data).then(function (buf) {
          return Array.prototype.map.call(new Uint8Array(buf), function (b) {
            return b.toString(16).padStart(2, '0');
          }).join('');
        }).catch(function () {
          return sha256FallbackHex(str);
        });
      } catch (e) {
        /* 아래 순수 JS 로 */
      }
    }
    return Promise.resolve(sha256FallbackHex(str));
  }

  /* ---------- 표시용 포맷 ---------- */
  var dtf;
  try {
    dtf = new Intl.DateTimeFormat('ko-KR', {
      timeZone: 'Asia/Seoul', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hour12: false
    });
  } catch (e) { dtf = null; }
  function formatDateTime(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    if (!dtf) return d.toISOString().slice(5, 16).replace('T', ' ');
    return dtf.format(d).replace(/\s+/g, ' ').trim();
  }
  function formatDate(iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '-';
    return d.toLocaleDateString('ko-KR', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'Asia/Seoul' });
  }
  function timeAgo(iso) {
    var t = new Date(iso).getTime();
    if (isNaN(t)) return '-';
    var diff = Math.max(0, Date.now() - t);
    var m = Math.floor(diff / 60000);
    if (m < 1) return '방금 전';
    if (m < 60) return m + '분 전';
    var hh = Math.floor(m / 60);
    if (hh < 24) return hh + '시간 전';
    var dd = Math.floor(hh / 24);
    if (dd < 7) return dd + '일 전';
    return formatDate(iso);
  }
  function maskName(name) {
    var s = String(name || '').trim();
    if (!s) return '익명';
    if (s.length === 1) return s + '*';
    if (s.length === 2) return s.charAt(0) + '*';
    return s.charAt(0) + '*'.repeat(s.length - 2) + s.charAt(s.length - 1);
  }
  /* ---------------------------------------------------------
     v4.6.15 — 회원 아바타 16종 (assets/avatars/av1~av16.png)
     · 회원이 고른 값(profiles.avatar_id / tickets.buyer_avatar)이 있으면 그것,
       아직 안 고른 회원은 닉네임(이미 마스킹된 값) 고정 해시로 1~16번을 배정한다.
       → 같은 사람은 어느 화면에서나 같은 아바타로 보이고, 빈칸이 생기지 않는다.
     --------------------------------------------------------- */
  var AVATAR_COUNT = 16;
  function avatarIdOf(av, seed) {
    var n = Number(av);
    if (n >= 1 && n <= AVATAR_COUNT && n === Math.floor(n)) return n;
    var s = String(seed == null ? '' : seed);
    var h = 0;
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 100003;
    return (h % AVATAR_COUNT) + 1;
  }
  function avatarSrc(av, seed) { return 'assets/avatars/av' + avatarIdOf(av, seed) + '.png'; }
  function avatarImgHTML(av, seed, cls, size) {
    return '<img class="' + cls + '" src="' + avatarSrc(av, seed) + '" alt="" aria-hidden="true"' +
      (size ? ' style="width:' + size + 'px;height:' + size + 'px"' : '') + ' loading="lazy" decoding="async">';
  }
  function normalizeCode(v) { return String(v == null ? '' : v).toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function maskCode(code) {
    var c = String(code || '');
    if (c.length <= 6) return c.slice(0, 2) + '••';
    return c.slice(0, 5) + '••••' + c.slice(-2);
  }
  /* v4.6.24 — 한 등급 안에 여러 상품이 있는 판(예: 야호 2탄 B1·B2·B3)을 위해
     데이터(등급 키)는 B1·B2·B3 그대로 쓰고, 손님 화면 표기만 'B상' 하나로 모은다.
     · 내부 조회·도장·포인트·보관함은 원래 grade 문자열(tierOf·data-grade)을 그대로 따른다.
     · B1~B9 가 아닌 등급은 지금까지와 완전히 동일하게 동작한다. */
  function pubGrade(grade) {
    var u = String(grade || '').toUpperCase();
    return /^B[1-9]$/.test(u) ? 'B' : u;
  }
  var GRADE_KNOWN = { a:1, b:1, c:1, d:1, e:1, f:1, g:1, h:1, i:1, j:1, k:1, l:1, m:1,
    n:1, o:1, p:1, q:1, r:1, s:1, t:1, u:1, v:1, w:1, x:1, y:1, z:1, aa:1, ab:1, ac:1 };
  function gradeColor(grade) {
    var u = pubGrade(grade);
    if (u === 'LAST') return 'var(--gold)';
    var k = (u || 'e').toLowerCase();
    /* 표에 없는 등급(AD·AF·AM 등)은 색이 비어 투명해지므로 차콜로 채운다 */
    return GRADE_KNOWN[k] ? 'var(--grade-' + k + ')' : 'var(--grade-z)';
  }
  /* v4.6.31 — 등급 배지 글자색. v4.6.30 에서 바탕을 진한 원색으로 바꾸면서
     예전 파스텔 시절 잉크 글자가 남아 검은 바탕에 검은 글씨(P상)가 됐다.
     진한 바탕 = 흰 글자 · 밝은 바탕(주황·라임·에메랄드·시안·핑크·앰버) = 잉크 ·
     P상(원래 노란색 바탕) = 잉크 · 라스트원(금색 바탕) = 잉크. */
  var GRADE_ON = {
    a: '#ffffff', b: '#1f1b18', c: '#ffffff', d: '#1f1b18', e: '#1f1b18', f: '#1f1b18',
    g: '#ffffff', h: '#ffffff', i: '#1f1b18', j: '#ffffff', k: '#ffffff', l: '#ffffff',
    m: '#1f1b18', n: '#ffffff', o: '#ffffff', p: '#1f1b18', q: '#ffffff', r: '#ffffff',
    s: '#ffffff', t: '#ffffff', u: '#ffffff', v: '#ffffff', w: '#ffffff', x: '#ffffff',
    y: '#ffffff', z: '#ffffff', aa: '#ffffff', ab: '#ffffff', ac: '#ffffff', last: '#1f1b18'
  };
  function gradeOnColor(grade) {
    var u = pubGrade(grade);
    if (!u) return '#ffffff';
    return GRADE_ON[u.toLowerCase()] || '#ffffff';
  }
  /* 라스트원 보너스 행은 티켓 번호가 없다(draws.n = 0) → 번호 대신 이름을 쓴다 */
  function drawNoLabel(d) {
    return (d && String(d.grade || '').toUpperCase() === 'LAST') ? '라스트원' : ((d ? d.n : '') + '번');
  }
  function gradeLetter(g) {
    var u = pubGrade(g);
    return u === 'LAST' ? 'L' : u;
  }
  /* 화면에 쓰는 등급 이름 — B1/B2/B3 → 'B상' */
  function gradeName(g) {
    var u = pubGrade(g);
    if (u === 'LAST') return '라스트원';
    return u ? u + '상' : '';
  }
  function priceBand(p) {
    var n = Number(p) || 0;
    if (n <= 10000) return 'under';
    if (n < 15000) return 'mid';
    return 'premium';
  }
  function priceBandLabel(p) {
    return { under: '1만 원 이하', mid: '1만 원대', premium: '프리미엄' }[priceBand(p)];
  }
  function categoryClass(cat) {
    return { '원피스': 'cat-onepiece', '귀멸의 칼날': 'cat-kimetsu', '산리오': 'cat-sanrio', '치이카와': 'cat-chiikawa',
      '드래곤볼': 'cat-dragonball', '헌터×헌터': 'cat-hunter', '죠죠의 기묘한 모험': 'cat-jojo', '약사의 혼잣말': 'cat-apothecary',
      '주술회전': 'cat-jujutsu', '나의 히어로 아카데미아': 'cat-myhero' }[cat] || 'cat-special';
  }
  function errMsg(e) {
    if (!e) return '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
    var m = e.message || e.error_description || String(e);
    if (/Failed to fetch|NetworkError|Load failed/i.test(m)) return '서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';
    if (/Invalid login credentials/i.test(m)) return '이메일 또는 비밀번호가 맞지 않습니다.';
    if (/already registered|already exists/i.test(m)) return '이미 가입된 이메일입니다. 로그인해 주세요.';
    if (/Password should be at least/i.test(m)) return '비밀번호는 6자 이상으로 정해 주세요.';
    if (/duplicate key/i.test(m)) return '이미 처리된 요청이에요. 새로고침 해 주세요.';
    return m;
  }

  /* v4.4.48 — 비밀번호 변경 안내 문구 (현재 비밀번호 오류를 '이메일 또는 비밀번호'와 구분해서 보여 준다) */
  function pwChangeErrMsg(e) {
    var m = (e && (e.message || e.error_description)) || String(e || '');
    if (m === 'CURRENT_PASSWORD_REQUIRED') return '현재 비밀번호를 입력해 주세요.';
    if (m === 'INVALID_CURRENT_PASSWORD' || /Invalid login credentials/i.test(m)) return '현재 비밀번호가 맞지 않습니다.';
    if (/should be different|same as the old/i.test(m)) return '지금 쓰는 비밀번호와 다른 비밀번호로 정해 주세요.';
    if (/should be at least|too short|password is too weak|weak password/i.test(m)) return '새 비밀번호는 6자 이상으로 정해 주세요.';
    if (/rate limit|too many requests/i.test(m)) return '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.';
    return errMsg(e);
  }

  /* ---------- toast / clipboard / download ---------- */
  function toast(message, kind) {
    var root = $('#toastRoot');
    if (!root) return;
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = message;
    root.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity .25s ease, transform .25s ease';
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      setTimeout(function () { el.remove(); }, 260);
    }, 2600);
  }
  function copyText(text, okMessage) {
    var done = function () { toast(okMessage || '복사했어요', 'ok'); };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else { fallback(); }
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '-1000px';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (err) { toast('복사에 실패했어요', 'err'); }
      ta.remove();
    }
  }
  function download(filename, text, mime) {
    var blob = new Blob([text], { type: mime || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  /* =========================================================
     2. 상태 · 시드
     ========================================================= */
  function emptyState() {
    return {
      v: STATE_VERSION,
      settings: { storeName: '쿠지킹', youtubeLiveUrl: '', youtubeLiveEnabled: true, kakaoOpenchatUrl: KAKAO_CHAT_URL, shippingFeeNotice: '', boardStoreUrls: {}, boardEvents: {} },
      boards: [], users: [], coupons: [], draws: [], claims: [], deliveries: [], codes: [],
      goodsItems: [], goodsOrders: [],
      session: null,
      me: null, myCoupons: [], myDraws: [], myClaims: [], myDeliveries: [], myGoodsOrders: [],
      /* v4.4.47 — 포인트 내역(point_logs). null = 아직 서버 테이블이 없음 */
      myPointLogs: [], pointLogsError: '',
      /* v4.5.67 — 받은 쪽지(member_notes). myNotesError 가 있으면 표가 아직 없는 상태 */
      myNotes: [], myNotesError: '',
      /* v4.5.67 — 관리자: 보낸 쪽지 목록 */
      adminNotes: [], adminNotesLoaded: false, adminNotesError: '',
      adminMembers: [], adminClaims: [], adminDeliveries: [], adminGoodsOrders: [],
      /* v4.6.18 — 관리자 배송·출고: 아직 배송 신청 안 한 보관중 실물 상품(item_status='보관중') */
      adminHoldingDraws: [],
      /* v4.4.22 — 관리자 배송·출고: 합배송(batch_draw_ids)에 묶인 상품 id → draw 정보 */
      adminBatchDraws: {},
      /* v4.4.29 — 관리자 배송·출고: 포인트 전환(인형 미출고) 내역 */
      adminPointConverts: [],
      /* v4.4.53 — 관리자 코드 목록: used_by → 회원(닉네임·연락처) 맵 · 회원별 사용 완료 쿠폰 수 */
      adminCodeUsers: {}, adminCouponUsed: {},
      /* v4.4.53 — 포인트 전환: 회원별 상세(포인트 지급 내역 point_logs · P상 적립 draws) */
      adminPointLogs: null, adminPointGains: [], adminPcDetailLoaded: false,
      /* v4.5.24 — 💳 카드결제·쿠폰: 결제 건(kj_payments) + 그 결제로 발급된 쿠폰(coupons)
         v4.5.33 — 여기에 스마트스토어 교환코드 발급분(exchange_codes)을 더한다 */
      adminCardPayments: [], adminCardPayCoupons: [], adminCardPayPeople: {}, adminCardPayBoards: {},
      adminCardPayCodes: [], adminCardPayCodeError: '', adminCardPayCodesCapped: false,
      adminCardPayLoaded: false, adminCardPayError: '', adminCardPayAt: '',
      adminLoaded: false, adminError: null, loadError: '',
      updatedAt: nowISO()
    };
  }

  var SEED_SPECS = [
    {
      id: 'b-dragonball-saiyan',
      title: '[드래곤볼] SPIRIT OF THE SAIYAN 쿠지',
      category: '드래곤볼',
      cover: 'assets/products/dragonball-saiyan/cover.jpg',
      price: 12000,
      tickets: 200,
      sold: 26,
      kicker: 'SAIYAN',
      sub: '손오공 · 초사이어인 손오반 · 라디츠',
      tiers: [
        { grade: 'A', label: '손오공 MASTERLISE', count: 1, points: 35000,
          image: 'assets/products/dragonball-saiyan/tier_a.jpg',
          desc: '약 20cm · 카메하메하 포즈의 MASTERLISE 피규어' },
        { grade: 'B', label: '초사이어인 손오반 MASTERLISE', count: 1, points: 20000,
          image: 'assets/products/dragonball-saiyan/tier_b.jpg',
          desc: '약 19cm · 아버지와 같은 카메하메하 포즈' },
        { grade: 'C', label: '손오천 MASTERLISE', count: 1, points: 14000,
          image: 'assets/products/dragonball-saiyan/tier_c.jpg',
          desc: '약 13cm · 어린 손오천의 경쾌한 포즈' },
        { grade: 'D', label: '바닥 MASTERLISE', count: 1, points: 12000,
          image: 'assets/products/dragonball-saiyan/tier_d.jpg',
          desc: '약 25cm · 사이어인 정예전사 바닥' },
        { grade: 'E', label: '라디츠 MASTERLISE', count: 1, points: 12000,
          image: 'assets/products/dragonball-saiyan/tier_e.jpg',
          desc: '약 25cm · 스카우터를 쓴 손오공의 형' },
        { grade: 'F', label: '피규어 마그넷', count: 1, points: 6000,
          image: 'assets/products/dragonball-saiyan/tier_f.jpg',
          desc: '약 5cm · 전 3종 중 1종 랜덤' },
        { grade: 'G', label: '파우치', count: 1, points: 5000,
          image: 'assets/products/dragonball-saiyan/tier_g.jpg',
          desc: '약 13cm · 전 7종 중 1종 랜덤' },
        { grade: 'H', label: '아크릴 스탠드', count: 1, points: 4000,
          image: 'assets/products/dragonball-saiyan/tier_h.jpg',
          desc: '약 7~10cm · 전 9종 중 1종 랜덤' },
        { grade: 'I', label: '고무 어소트', count: 1, points: 3000,
          image: 'assets/products/dragonball-saiyan/tier_i.jpg',
          desc: '약 5.5~6.5cm · 전 7종 중 1종 랜덤' },
        { grade: 'J', label: '다이컷 타월', count: 1, points: 2000,
          image: 'assets/products/dragonball-saiyan/tier_j.jpg',
          desc: '약 24cm · 전 9종 중 1종 랜덤' },
        { grade: 'P', label: '굿즈 포인트 1,200P', count: 190, points: 1200, pointOnly: true,
          desc: '실물 대신 굿즈 포인트 1,200P 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능' }
      ],
      lastOneLabel: '라스트원상 · 손오공&손오반 MASTERLISE PLUS',
      lastOneImage: 'assets/products/dragonball-saiyan/last_one.jpg',
      lineupImage: 'assets/products/dragonball-saiyan/lineup.jpg',
      lastOneDesc: '약 21cm · 근두운에 오른 부자(父子) 피규어',
      manual: {
        summary: '손오공 일가의 카메하메하 장면을 MASTERLISE로 입체화한 이치방쿠지입니다. A~E상은 대형 피규어, F~J상은 마그넷·파우치·아크릴·고무·타월 소품으로 구성됩니다.',
        specs: [
          { k: '시리즈', v: '드래곤볼 Z' },
          { k: '제조사', v: '반다이 스피리츠' },
          { k: '일본 판매가', v: '1회 790엔 (세금 포함)' },
          { k: '세트 구성', v: 'A~J상 10종 + 라스트원상 · 총 11종' },
          { k: '이 판 구성', v: '실물 10종 각 1개 + P상 190장 = 200장' },
          { k: '주요 크기', v: 'MASTERLISE 약 13~25cm' }
        ],
        lineup: [
          'A상 손오공 MASTERLISE (약 20cm)',
          'B상 초사이어인 손오반 MASTERLISE (약 19cm)',
          'C상 손오천 MASTERLISE (약 13cm)',
          'D상 바닥 MASTERLISE (약 25cm)',
          'E상 라디츠 MASTERLISE (약 25cm)',
          'F상 피규어 마그넷 (약 5cm / 전 3종)',
          'G상 파우치 (약 13cm / 전 7종)',
          'H상 아크릴 스탠드 (약 7~10cm / 전 9종)',
          'I상 고무 어소트 (약 5.5~6.5cm / 전 7종)',
          'J상 다이컷 타월 (약 24cm / 전 9종)',
          '라스트원상 손오공&손오반 MASTERLISE PLUS (약 21cm)'
        ],
        notes: [
          '이 판은 실제 세트의 A~J상 10종을 등급별로 각 1개씩(실물 10개) 두고, 나머지 190장을 P상(굿즈 포인트 1,200P)으로 채운 총 200장입니다. 실물에 당첨되면 해당 등급의 여러 종 중 1종이 랜덤으로 지급됩니다.',
          'P상은 실물 대신 굿즈 포인트 1,200P가 즉시 적립됩니다. 12,000P를 모으면 이 판을 한 번 더 뽑을 수 있어요.',
          '피규어는 공장 조립·도색 상태에 따라 개체 차이가 있을 수 있습니다.'
        ]
      }
    },
    {
      id: 'b-hunter-chimera',
      title: '[헌터×헌터] 키메라 앤트 ② 쿠지',
      category: '헌터×헌터',
      cover: 'assets/products/hunter-chimera-ant/cover.jpg',
      price: 12000,
      tickets: 180,
      sold: 31,
      kicker: 'CHIMERA ANT',
      sub: '메르엠 · 네테로 · 곤',
      tiers: [
        { grade: 'A', label: '메르엠 MASTERLISE', count: 1, points: 40000,
          image: 'assets/products/hunter-chimera-ant/tier_a.jpg',
          desc: '약 23cm · 개미의 왕, 압도적인 조형' },
        { grade: 'B', label: '네테로 MASTERLISE', count: 1, points: 22000,
          image: 'assets/products/hunter-chimera-ant/tier_b.jpg',
          desc: '약 22cm · 감사의 정권찌르기 장면' },
        { grade: 'C', label: '곤 MASTERLISE', count: 1, points: 14000,
          image: 'assets/products/hunter-chimera-ant/tier_c.jpg',
          desc: '약 10cm · 네페르피토와 대치한 순간' },
        { grade: 'D', label: '키르아 MASTERLISE', count: 1, points: 16000,
          image: 'assets/products/hunter-chimera-ant/tier_d.jpg',
          desc: '약 21cm · 전격의 순간' },
        { grade: 'E', label: '네페르피토 MASTERLISE', count: 1, points: 16000,
          image: 'assets/products/hunter-chimera-ant/tier_e.jpg',
          desc: '약 24cm · 왕의 근위대' },
        { grade: 'F', label: '샤우아푸프 · 몬투투유피 MASTERLISE', count: 1, points: 12000,
          image: 'assets/products/hunter-chimera-ant/tier_f.jpg',
          desc: '약 6~7cm · 전 2종 중 1종 랜덤' },
        { grade: 'G', label: '고무 컬렉션', count: 1, points: 5000,
          image: 'assets/products/hunter-chimera-ant/tier_g.jpg',
          desc: '약 8~19cm · 전 10종 중 1종 랜덤' },
        { grade: 'H', label: '문구 어소트', count: 1, points: 4000,
          image: 'assets/products/hunter-chimera-ant/tier_h.jpg',
          desc: 'A4 클리어파일·A6 노트 / 전 10종 중 1종' },
        { grade: 'I', label: '폰탭 · 넥스트랩 · 스티커', count: 1, points: 3000,
          image: 'assets/products/hunter-chimera-ant/tier_i.jpg',
          desc: '약 5~47cm · 전 10종 중 1종 랜덤' },
        { grade: 'P', label: '굿즈 포인트 1,200P', count: 171, points: 1200, pointOnly: true,
          desc: '실물 대신 굿즈 포인트 1,200P 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능' }
      ],
      lastOneLabel: '라스트원상 · 곤 ~성장ver.~ MASTERLISE EXTRA',
      lastOneImage: 'assets/products/hunter-chimera-ant/last_one.jpg',
      lineupImage: 'assets/products/hunter-chimera-ant/lineup.jpg',
      lastOneDesc: '약 100cm · 성장한 곤의 초대형 피규어',
      manual: {
        summary: '키메라 앤트 편을 테마로 한 재판매 세트입니다. A~F상이 전부 MASTERLISE 피규어이고, 라스트원상은 약 1m 크기의 성장한 곤입니다.',
        specs: [
          { k: '시리즈', v: '헌터×헌터 키메라 앤트 편' },
          { k: '제조사', v: '반다이 스피리츠' },
          { k: '일본 판매가', v: '1회 790엔 (세금 포함)' },
          { k: '세트 구성', v: 'A~I상 9종 + 라스트원상 · 총 10종' },
          { k: '이 판 구성', v: '실물 9종 각 1개 + P상 171장 = 180장' },
          { k: '주요 크기', v: 'MASTERLISE 약 6~24cm · 라스트원 약 100cm' }
        ],
        lineup: [
          'A상 메르엠 MASTERLISE (약 23cm)',
          'B상 네테로 MASTERLISE (약 22cm)',
          'C상 곤 MASTERLISE (약 10cm)',
          'D상 키르아 MASTERLISE (약 21cm)',
          'E상 네페르피토 MASTERLISE (약 24cm)',
          'F상 샤우아푸프/몬투투유피 MASTERLISE (약 6~7cm / 전 2종)',
          'G상 고무 컬렉션 (약 8~19cm / 전 10종)',
          'H상 문구 어소트 (A4 클리어파일·A6 노트 / 전 10종)',
          'I상 폰탭·넥스트랩·스티커 어소트 (약 5~47cm / 전 10종)',
          '라스트원상 곤 ~성장ver.~ MASTERLISE EXTRA (약 100cm)'
        ],
        notes: [
          '이 판은 실제 세트의 A~I상 9종을 등급별로 각 1개씩(실물 9개) 두고, 나머지 171장을 P상(굿즈 포인트 1,200P)으로 채운 총 180장입니다. 실물에 당첨되면 해당 등급의 여러 종 중 1종이 랜덤으로 지급됩니다.',
          'P상은 실물 대신 굿즈 포인트 1,200P가 즉시 적립됩니다. 12,000P를 모으면 이 판을 한 번 더 뽑을 수 있어요.',
          '라스트원상은 약 100cm 대형 피규어로, 일반 상품과 별도 박스로 발송됩니다.'
        ]
      }
    },
    {
      id: 'b-jojo-rivals',
      title: '[죠죠] The Gathering of RIVALS 쿠지',
      category: '죠죠의 기묘한 모험',
      cover: 'assets/products/jojo-rivals/cover.jpg',
      price: 12000,
      tickets: 240,
      sold: 18,
      kicker: 'RIVALS',
      sub: '디오 브란도 · 카즈 · DIO',
      tiers: [
        { grade: 'A', label: '디오 브란도 MASTERLISE PLUS', count: 1, points: 32000,
          image: 'assets/products/jojo-rivals/tier_a.jpg',
          desc: '약 18cm · 1부 팬텀 블러드의 디오' },
        { grade: 'B', label: '카즈 MASTERLISE', count: 1, points: 24000,
          image: 'assets/products/jojo-rivals/tier_b.jpg',
          desc: '약 25cm · 2부 전투조류의 카즈' },
        { grade: 'C', label: 'DIO MASTERLISE', count: 1, points: 24000,
          image: 'assets/products/jojo-rivals/tier_c.jpg',
          desc: '약 26cm · 3부 스타더스트 크루세이더스의 DIO' },
        { grade: 'D', label: '카와지리 하지메 MASTERLISE', count: 1, points: 18000,
          image: 'assets/products/jojo-rivals/tier_d.jpg',
          desc: '약 24cm · 4부 다이아몬드는 부서지지 않는다' },
        { grade: 'E', label: '디아볼로 MASTERLISE', count: 1, points: 18000,
          image: 'assets/products/jojo-rivals/tier_e.jpg',
          desc: '약 25cm · 5부 황금의 바람' },
        { grade: 'F', label: '엔리코 P MASTERLISE', count: 1, points: 18000,
          image: 'assets/products/jojo-rivals/tier_f.jpg',
          desc: '약 22cm · 6부 스톤 오션' },
        { grade: 'G', label: '스탠드의 화살 MASTERELIVE COLLECTION', count: 1, points: 16000,
          image: 'assets/products/jojo-rivals/tier_g.jpg',
          desc: '약 21cm · 스탠드를 각성시키는 화살' },
        { grade: 'H', label: 'LOGO de Collection', count: 1, points: 9000,
          image: 'assets/products/jojo-rivals/tier_h.jpg',
          desc: '약 9~10cm · 전 7종 중 1종 랜덤' },
        { grade: 'I', label: '미니어처 참', count: 1, points: 7000,
          image: 'assets/products/jojo-rivals/tier_i.jpg',
          desc: '약 2.5~4.5cm · 전 7종 중 1종 랜덤' },
        { grade: 'J', label: '고무 어소트', count: 1, points: 5000,
          image: 'assets/products/jojo-rivals/tier_j.jpg',
          desc: '약 4~12cm · 전 7종 중 1종 랜덤' },
        { grade: 'K', label: '클리어 포스터', count: 1, points: 4000,
          image: 'assets/products/jojo-rivals/tier_k.jpg',
          desc: 'A3 · 전 8종 중 1종 랜덤' },
        { grade: 'L', label: '스티커 컬렉션', count: 1, points: 3000,
          image: 'assets/products/jojo-rivals/tier_l.jpg',
          desc: '약 6~14cm · 전 13종 중 1종 랜덤' },
        { grade: 'P', label: '굿즈 포인트 1,200P', count: 228, points: 1200, pointOnly: true,
          desc: '실물 대신 굿즈 포인트 1,200P 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능' }
      ],
      lastOneLabel: '라스트원상 · 디에고 브란도 MASTERLISE',
      lastOneImage: 'assets/products/jojo-rivals/last_one.jpg',
      lineupImage: 'assets/products/jojo-rivals/lineup.jpg',
      lastOneDesc: '약 15cm · 7부 스틸 볼 런의 디에고',
      manual: {
        summary: '시리즈 역대 숙적들이 MASTERLISE로 모인 세트입니다. A~F상은 18~26cm 피규어, G상은 스탠드의 화살, H~L상은 로고 피규어·참·고무·포스터·스티커입니다.',
        specs: [
          { k: '시리즈', v: '죠죠의 기묘한 모험' },
          { k: '제조사', v: '반다이 스피리츠' },
          { k: '일본 판매가', v: '1회 850엔 (세금 포함)' },
          { k: '세트 구성', v: 'A~L상 12종 + 라스트원상 · 총 13종' },
          { k: '이 판 구성', v: '실물 12종 각 1개 + P상 228장 = 240장' },
          { k: '주요 크기', v: 'MASTERLISE 약 18~26cm' }
        ],
        lineup: [
          'A상 디오 브란도 MASTERLISE PLUS (약 18cm)',
          'B상 카즈 MASTERLISE (약 25cm)',
          'C상 DIO MASTERLISE (약 26cm)',
          'D상 카와지리 하지메 MASTERLISE (약 24cm)',
          'E상 디아볼로 MASTERLISE (약 25cm)',
          'F상 엔리코 P MASTERLISE (약 22cm)',
          'G상 스탠드의 화살 MASTERELIVE COLLECTION (약 21cm)',
          'H상 죠죠의 기묘한 모험 LOGO de Collection (약 9~10cm / 전 7종)',
          'I상 미니어처 참 (약 2.5~4.5cm / 전 7종)',
          'J상 고무 어소트 (약 4~12cm / 전 7종)',
          'K상 클리어 포스터 (A3 / 전 8종)',
          'L상 스티커 컬렉션 (약 6~14cm / 전 13종)',
          '라스트원상 디에고 브란도 MASTERLISE (약 15cm)'
        ],
        notes: [
          '이 판은 실제 세트의 A~L상 12종을 등급별로 각 1개씩(실물 12개) 두고, 나머지 228장을 P상(굿즈 포인트 1,200P)으로 채운 총 240장입니다. 실물에 당첨되면 해당 등급의 여러 종 중 1종이 랜덤으로 지급됩니다.',
          'P상은 실물 대신 굿즈 포인트 1,200P가 즉시 적립됩니다. 12,000P를 모으면 이 판을 한 번 더 뽑을 수 있어요.',
          '클리어 포스터는 A3 크기로, 배송 시 접히지 않도록 원통 포장됩니다.'
        ]
      }
    },
    {
      id: 'b-apothecary-secret',
      title: '[약사의 혼잣말] 극장판 망비의 비보 쿠지',
      category: '약사의 혼잣말',
      cover: 'assets/products/apothecary-secret/cover.jpg',
      price: 12000,
      tickets: 160,
      sold: 12,
      kicker: 'THE MOVIE',
      sub: '마오마오 · 진시',
      tiers: [
        { grade: 'A', label: '마오마오 Dioramiquemaster', count: 1, points: 30000,
          image: 'assets/products/apothecary-secret/tier_a.jpg',
          desc: '약 15cm · 극장판 의상의 디오라마 피규어' },
        { grade: 'B', label: '진시 Dioramiquemaster', count: 1, points: 20000,
          image: 'assets/products/apothecary-secret/tier_b.jpg',
          desc: '약 16cm · 극장판 의상의 디오라마 피규어' },
        { grade: 'C', label: '빅 아크릴 스탠드', count: 1, points: 9000,
          image: 'assets/products/apothecary-secret/tier_c.jpg',
          desc: '약 16cm · 마오마오 & 진시 일러스트' },
        { grade: 'D', label: '키라라이즈 마스코트', count: 1, points: 7000,
          image: 'assets/products/apothecary-secret/tier_d.jpg',
          desc: '약 10cm · 전 2종 중 1종 랜덤' },
        { grade: 'E', label: '메탈 참', count: 1, points: 6000,
          image: 'assets/products/apothecary-secret/tier_e.jpg',
          desc: '약 5cm · 전 5종 중 1종 랜덤' },
        { grade: 'F', label: '고무 컬렉션', count: 1, points: 4000,
          image: 'assets/products/apothecary-secret/tier_f.jpg',
          desc: '약 6~10cm · 전 5종 중 1종 랜덤' },
        { grade: 'G', label: '아크릴 스탠드', count: 1, points: 3500,
          image: 'assets/products/apothecary-secret/tier_g.jpg',
          desc: '약 6.5~8cm · 전 5종 중 1종 랜덤' },
        { grade: 'H', label: '미니 색지', count: 1, points: 3000,
          image: 'assets/products/apothecary-secret/tier_h.jpg',
          desc: '약 13cm · 전 5종 중 1종 랜덤' },
        { grade: 'P', label: '굿즈 포인트 1,200P', count: 152, points: 1200, pointOnly: true,
          desc: '실물 대신 굿즈 포인트 1,200P 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능' }
      ],
      lastOneLabel: '라스트원상 · 마오마오 피규어',
      lastOneImage: 'assets/products/apothecary-secret/last_one.jpg',
      lineupImage: 'assets/products/apothecary-secret/lineup.jpg',
      lastOneDesc: '약 18cm · 꽃이 핀 받침대 위의 마오마오',
      manual: {
        summary: '극장판 약사의 혼잣말 첫 이치방쿠지입니다. 신브랜드 Dioramiquemaster의 마오마오·진시 피규어와 극장판 의상 일러스트 굿즈로 구성됩니다.',
        specs: [
          { k: '시리즈', v: '극장판 약사의 혼잣말' },
          { k: '제조사', v: '반다이 스피리츠' },
          { k: '일본 판매가', v: '1회 800엔 (세금 포함)' },
          { k: '세트 구성', v: 'A~H상 8종 + 라스트원상 · 총 9종' },
          { k: '이 판 구성', v: '실물 8종 각 1개 + P상 152장 = 160장' },
          { k: '주요 크기', v: 'Dioramiquemaster 약 15~16cm' }
        ],
        lineup: [
          'A상 마오마오 Dioramiquemaster (약 15cm)',
          'B상 진시 Dioramiquemaster (약 16cm)',
          'C상 빅 아크릴 스탠드 (약 16cm)',
          'D상 키라라이즈 마스코트 (약 10cm / 전 2종)',
          'E상 메탈 참 (약 5cm / 전 5종)',
          'F상 고무 컬렉션 (약 6~10cm / 전 5종)',
          'G상 아크릴 스탠드 (약 6.5~8cm / 전 5종)',
          'H상 미니 색지 (약 13cm / 전 5종)',
          '라스트원상 마오마오 피규어 (약 18cm)'
        ],
        notes: [
          '이 판은 실제 세트의 A~H상 8종을 등급별로 각 1개씩(실물 8개) 두고, 나머지 152장을 P상(굿즈 포인트 1,200P)으로 채운 총 160장입니다. 실물에 당첨되면 해당 등급의 여러 종 중 1종이 랜덤으로 지급됩니다.',
          'P상은 실물 대신 굿즈 포인트 1,200P가 즉시 적립됩니다. 12,000P를 모으면 이 판을 한 번 더 뽑을 수 있어요.',
        ]
      }
    },
    {
      id: 'b-chiikawa-onsen',
      title: '[치이카와] 포근포근 치이카와의 탕 쿠지',
      category: '치이카와',
      cover: 'assets/products/chiikawa/cover.jpg',
      price: 12000,
      tickets: 160,
      sold: 0,
      kicker: 'CHIIKAWA',
      sub: '치이카와 · 하치와레 · 우사기',
      tiers: [
        { grade: 'A', label: '포근포근 목욕탕 소품 수납 피규어', count: 1, points: 14000,
          image: 'assets/products/chiikawa/tier_a.jpg',
          desc: '약 16cm · 서랍에 소품을 넣을 수 있는 실용 피규어' },
        { grade: 'B', label: '어서 오세요★ 번대 피규어', count: 1, points: 10000,
          image: 'assets/products/chiikawa/tier_b.jpg',
          desc: '약 9cm · 영업중/휴무 표찰을 돌릴 수 있는 카운터' },
        { grade: 'C', label: '푸하~! 목욕 후 피규어', count: 1, points: 9000,
          image: 'assets/products/chiikawa/tier_c.jpg',
          desc: '약 10cm · 우사기와 쿠리만쥬의 건배 장면' },
        { grade: 'D', label: '귀여운? 세신장 피규어', count: 1, points: 9000,
          image: 'assets/products/chiikawa/tier_d.jpg',
          desc: '약 9cm · 모몽가와 후루혼야의 거울 앞 장면' },
        { grade: 'E', label: '목욕 후 글라스', count: 1, points: 6000,
          image: 'assets/products/chiikawa/tier_e.jpg',
          desc: '글라스 약 8cm · 우유병 약 14cm / 전 4종 중 1종' },
        { grade: 'F', label: '목욕탕 러버 참 컬렉션', count: 1, points: 4000,
          image: 'assets/products/chiikawa/tier_f.jpg',
          desc: '약 6cm · 사물함 열쇠 모양 포함 / 전 8종 중 1종' },
        { grade: 'G', label: '스테이셔너리', count: 1, points: 3500,
          image: 'assets/products/chiikawa/tier_g.jpg',
          desc: 'A4 클리어파일·메모·부착 메모 등 / 전 5종 중 1종' },
        { grade: 'H', label: '패브릭 컬렉션', count: 1, points: 3000,
          image: 'assets/products/chiikawa/tier_h.jpg',
          desc: '파우치 약 22cm · 타월 약 25~60cm / 전 6종 중 1종' },
        { grade: 'P', label: '굿즈 포인트 1,200P', count: 152, points: 1200, pointOnly: true,
          desc: '실물 대신 굿즈 포인트 1,200P 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능' }
      ],
      lastOneLabel: '라스트원상 · 함께 포근포근♪ 목욕 후 쿠션',
      lastOneImage: 'assets/products/chiikawa/last_one.jpg',
      lineupImage: 'assets/products/chiikawa/lineup.jpg',
      lastOneDesc: '약 60cm · 치이카와·하치와레·우사기가 그려진 대형 쿠션',
      manual: {
        summary: '목욕탕(센토)을 테마로 한 치이카와 이치방쿠지입니다. A~D상이 전부 소품 수납 기능이 있는 피규어이고, E~H상은 목욕 후 글라스·러버 참·문구·패브릭입니다.',
        specs: [
          { k: '시리즈', v: '치이카와' },
          { k: '제조사', v: '반다이 스피리츠' },
          { k: '일본 판매가', v: '1회 750엔 (세금 포함)' },
          { k: '세트 구성', v: 'A~H상 8종 + 라스트원상 · 총 9종' },
          { k: '이 판 구성', v: '실물 8종 각 1개 + P상 152장 = 160장' },
          { k: '주요 크기', v: '피규어 약 9~16cm · 라스트원 쿠션 약 60cm' }
        ],
        lineup: [
          'A상 포근포근 목욕탕 소품 수납 피규어 (약 16cm)',
          'B상 어서 오세요★ 번대 피규어 (약 9cm)',
          'C상 푸하~! 목욕 후 피규어 (약 10cm)',
          'D상 귀여운? 세신장 피규어 (약 9cm)',
          'E상 목욕 후 글라스 (글라스 약 8cm·우유병 약 14cm / 전 4종)',
          'F상 목욕탕 러버 참 컬렉션 (약 6cm / 전 8종)',
          'G상 스테이셔너리 (A4 클리어파일·메모·부착 메모 등 / 전 5종)',
          'H상 패브릭 컬렉션 (파우치·타월 / 전 6종)',
          '라스트원상 함께 포근포근♪ 목욕 후 쿠션 (약 60cm)'
        ],
        notes: [
          '이 판은 실제 세트의 A~H상 8종을 등급별로 각 1개씩(실물 8개) 두고, 나머지 152장을 P상(굿즈 포인트 1,200P)으로 채운 총 160장입니다. 실물에 당첨되면 해당 등급의 여러 종 중 1종이 랜덤으로 지급됩니다.',
          'P상은 실물 대신 굿즈 포인트 1,200P가 즉시 적립됩니다. 12,000P를 모으면 이 판을 한 번 더 뽑을 수 있어요.',
        ]
      }
    },
    {
      id: 'b-kimetsu-jogen2',
      title: '[귀멸의 칼날] 상현의 2 쿠지',
      category: '귀멸의 칼날',
      cover: 'assets/products/kimetsu/cover.jpg',
      price: 12000,
      tickets: 160,
      sold: 0,
      kicker: 'UPPER RANK 2',
      sub: '시노부 · 카나오 · 도마',
      tiers: [
        { grade: 'A', label: '코초 시노부 MASTERLISE', count: 1, points: 26000,
          image: 'assets/products/kimetsu/tier_a.jpg',
          desc: '약 22.5cm · 충주(蟲柱)의 전투 자세' },
        { grade: 'B', label: '츠유리 카나오 MASTERLISE', count: 1, points: 20000,
          image: 'assets/products/kimetsu/tier_b.jpg',
          desc: '약 22.5cm · MASTERLISE 첫 등장' },
        { grade: 'C', label: '도마 MASTERLISE', count: 1, points: 22000,
          image: 'assets/products/kimetsu/tier_c.jpg',
          desc: '약 27cm · 상현의 2, 부채를 든 모습' },
        { grade: 'D', label: '탄지로와 기유의 테치테치 피규어', count: 1, points: 12000,
          image: 'assets/products/kimetsu/tier_d.jpg',
          desc: '약 7cm · 2체 세트 데포르메 피규어' },
        { grade: 'E', label: '메탈릭 비주얼 시트', count: 1, points: 4000,
          image: 'assets/products/kimetsu/tier_e.jpg',
          desc: 'B4 · 전 5종 중 1종 랜덤' },
        { grade: 'F', label: '아크릴 참', count: 1, points: 3500,
          image: 'assets/products/kimetsu/tier_f.jpg',
          desc: '약 4.5cm · 전 11종 중 1종 랜덤' },
        { grade: 'G', label: '포토풍 카드 세트', count: 1, points: 3000,
          image: 'assets/products/kimetsu/tier_g.jpg',
          desc: '약 8cm 3장 세트 · 전 10종 중 1종' },
        { grade: 'H', label: '아크릴 배지', count: 1, points: 2500,
          image: 'assets/products/kimetsu/tier_h.jpg',
          desc: '약 5.5cm · 전 22종 중 1종 랜덤' },
        { grade: 'P', label: '굿즈 포인트 1,200P', count: 152, points: 1200, pointOnly: true,
          desc: '실물 대신 굿즈 포인트 1,200P 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능' }
      ],
      lastOneLabel: '라스트원상 · 도마 MASTERLISE 라스트원 ver.',
      lastOneImage: 'assets/products/kimetsu/last_one.jpg',
      lineupImage: 'assets/products/kimetsu/lineup.jpg',
      lastOneDesc: '약 27cm · 두 개의 부채를 든 특별 사양',
      manual: {
        summary: '상현의 2 도마와 충주·카나오가 MASTERLISE로 모인 세트입니다. A~C상이 대형 피규어, D상은 테치테치 2체 세트, E~H상은 시트·참·카드·배지입니다.',
        specs: [
          { k: '시리즈', v: '귀멸의 칼날' },
          { k: '제조사', v: '반다이 스피리츠' },
          { k: '일본 판매가', v: '1회 850엔 (세금 포함)' },
          { k: '세트 구성', v: 'A~H상 8종 + 라스트원상 · 총 9종' },
          { k: '이 판 구성', v: '실물 8종 각 1개 + P상 152장 = 160장' },
          { k: '주요 크기', v: 'MASTERLISE 약 22.5~27cm' }
        ],
        lineup: [
          'A상 코초 시노부 MASTERLISE (약 22.5cm)',
          'B상 츠유리 카나오 MASTERLISE (약 22.5cm)',
          'C상 도마 MASTERLISE (약 27cm)',
          'D상 탄지로와 기유의 테치테치 피규어 (약 7cm / 2체 세트)',
          'E상 메탈릭 비주얼 시트 (B4 / 전 5종)',
          'F상 아크릴 참 (약 4.5cm / 전 11종)',
          'G상 포토풍 카드 세트 (약 8cm 3장 / 전 10종)',
          'H상 아크릴 배지 (약 5.5cm / 전 22종)',
          '라스트원상 도마 MASTERLISE 라스트원 ver. (약 27cm)'
        ],
        notes: [
          '이 판은 실제 세트의 A~H상 8종을 등급별로 각 1개씩(실물 8개) 두고, 나머지 152장을 P상(굿즈 포인트 1,200P)으로 채운 총 160장입니다. 실물에 당첨되면 해당 등급의 여러 종 중 1종이 랜덤으로 지급됩니다.',
          'P상은 실물 대신 굿즈 포인트 1,200P가 즉시 적립됩니다. 12,000P를 모으면 이 판을 한 번 더 뽑을 수 있어요.',
          '피규어는 공장 조립·도색 상태에 따라 개체 차이가 있을 수 있습니다.'
        ]
      }
    },
    {
      id: 'b-jujutsu-5th',
      title: '[주술회전] 애니 5주년 FINAL! 쿠지',
      category: '주술회전',
      cover: 'assets/products/jujutsu/cover.jpg',
      price: 12000,
      tickets: 200,
      sold: 0,
      kicker: '5th ANNIVERSARY',
      sub: '이타도리 · 옷코츠 · 고조',
      tiers: [
        { grade: 'A', label: '이타도리 유지 MASTERLISE', count: 1, points: 16000,
          image: 'assets/products/jujutsu/tier_a.jpg',
          desc: '약 23cm · 교복 상의를 벗은 빨간 후드 차림' },
        { grade: 'B', label: '옷코츠 유타 MASTERLISE', count: 1, points: 16000,
          image: 'assets/products/jujutsu/tier_b.jpg',
          desc: '약 24cm · 극장판 0 라스트 신 재현' },
        { grade: 'C', label: '아크릴 보드', count: 1, points: 8000,
          image: 'assets/products/jujutsu/tier_c.jpg',
          desc: '약 30cm · 4개 시리즈 오리지널 일러스트' },
        { grade: 'D', label: '극장판 주술회전 0 빅 아크릴 스탠드', count: 1, points: 6000,
          image: 'assets/products/jujutsu/tier_d.jpg',
          desc: '약 17cm · 전 2종 중 1종 (옷코츠·이누마키)' },
        { grade: 'E', label: '회옥·옥절 빅 아크릴 스탠드', count: 1, points: 6000,
          image: 'assets/products/jujutsu/tier_e.jpg',
          desc: '약 17~18cm · 전 2종 중 1종 (고조·게토)' },
        { grade: 'F', label: '시부야 사변 빅 아크릴 스탠드', count: 1, points: 6000,
          image: 'assets/products/jujutsu/tier_f.jpg',
          desc: '약 18~19cm · 전 2종 중 1종 (후시구로·나나미)' },
        { grade: 'G', label: '사멸회유 빅 아크릴 스탠드', count: 1, points: 6000,
          image: 'assets/products/jujutsu/tier_g.jpg',
          desc: '약 18cm · 전 2종 중 1종 (이타도리·쵸소)' },
        { grade: 'H', label: '아크릴 배지', count: 1, points: 2500,
          image: 'assets/products/jujutsu/tier_h.jpg',
          desc: '약 5~10cm · 전 28종 중 1종 랜덤' },
        { grade: 'I', label: '클리어 포스터', count: 1, points: 3000,
          image: 'assets/products/jujutsu/tier_i.jpg',
          desc: 'A3 · 전 11종 중 1종 랜덤' },
        { grade: 'J', label: '러버 참', count: 1, points: 2500,
          image: 'assets/products/jujutsu/tier_j.jpg',
          desc: '약 6cm · 전 17종 중 1종 랜덤' },
        { grade: 'P', label: '굿즈 포인트 1,200P', count: 190, points: 1200, pointOnly: true,
          desc: '실물 대신 굿즈 포인트 1,200P 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능' }
      ],
      lastOneLabel: '라스트원상 · 고조 사토루 MASTERLISE',
      lastOneImage: 'assets/products/jujutsu/last_one.jpg',
      lineupImage: 'assets/products/jujutsu/lineup.jpg',
      lastOneDesc: '약 17cm · "뭐 웃고 있는 거예요" … "별로♡" 장면',
      manual: {
        summary: 'TV 애니 5주년을 마무리하는 최종 세트입니다. A·B상이 이타도리·옷코츠 MASTERLISE 피규어이고, C~G상은 시리즈별 오리지널 일러스트 빅 아크릴, H~J상은 배지·포스터·러버 참입니다.',
        specs: [
          { k: '시리즈', v: '주술회전 (TV 애니메이션)' },
          { k: '제조사', v: '반다이 스피리츠' },
          { k: '일본 판매가', v: '1회 800엔 (세금 포함)' },
          { k: '세트 구성', v: 'A~J상 10종 + 라스트원상 · 총 11종' },
          { k: '이 판 구성', v: '실물 10종 각 1개 + P상 190장 = 200장' },
          { k: '주요 크기', v: 'MASTERLISE 약 23~24cm · 아크릴 약 17~30cm' }
        ],
        lineup: [
          'A상 이타도리 유지 MASTERLISE (약 23cm)',
          'B상 옷코츠 유타 MASTERLISE (약 24cm)',
          'C상 아크릴 보드 (약 30cm)',
          'D상 극장판 주술회전 0 빅 아크릴 스탠드 (약 17cm / 전 2종)',
          'E상 회옥·옥절 빅 아크릴 스탠드 (약 17~18cm / 전 2종)',
          'F상 시부야 사변 빅 아크릴 스탠드 (약 18~19cm / 전 2종)',
          'G상 사멸회유 빅 아크릴 스탠드 (약 18cm / 전 2종)',
          'H상 아크릴 배지 (약 5~10cm / 전 28종)',
          'I상 클리어 포스터 (A3 / 전 11종)',
          'J상 러버 참 (약 6cm / 전 17종)',
          '라스트원상 고조 사토루 MASTERLISE (약 17cm)'
        ],
        notes: [
          '이 판은 실제 세트의 A~J상 10종을 등급별로 각 1개씩(실물 10개) 두고, 나머지 190장을 P상(굿즈 포인트 1,200P)으로 채운 총 200장입니다. 실물에 당첨되면 해당 등급의 여러 종 중 1종이 랜덤으로 지급됩니다.',
          'P상은 실물 대신 굿즈 포인트 1,200P가 즉시 적립됩니다. 12,000P를 모으면 이 판을 한 번 더 뽑을 수 있어요.',
          '클리어 포스터는 A3 크기로, 배송 시 접히지 않도록 원통 포장됩니다.'
        ]
      }
    },
    {
      id: 'b-myhero-best',
      title: '[나의 히어로 아카데미아] 최고의 히어로가 되기까지의 이야기 쿠지',
      category: '나의 히어로 아카데미아',
      cover: 'assets/products/myhero/cover.jpg',
      price: 12000,
      tickets: 180,
      sold: 0,
      kicker: '10th ANNIVERSARY',
      sub: '데쿠 · 올마이트 · 바쿠고',
      tiers: [
        { grade: 'A', label: '미도리야 이즈쿠 & 올마이트 MASTERLISE PLUS', count: 1, points: 30000,
          image: 'assets/products/myhero/tier_a.jpg',
          desc: '올마이트 약 27cm · 이즈쿠 약 5cm 2체 세트' },
        { grade: 'B', label: '바쿠고 카츠키 MASTERLISE', count: 1, points: 22000,
          image: 'assets/products/myhero/tier_b.jpg',
          desc: '약 24cm · 유에이 입학 직후 교복 차림' },
        { grade: 'C', label: '아이자와 쇼타 MASTERLISE', count: 1, points: 18000,
          image: 'assets/products/myhero/tier_c.jpg',
          desc: '약 26cm · 1-A 담임 이레이저 헤드' },
        { grade: 'D', label: '네즈 교장 MASTERLISE', count: 1, points: 12000,
          image: 'assets/products/myhero/tier_d.jpg',
          desc: '약 12cm · 첫 입체화' },
        { grade: 'E', label: '이즈쿠: 오리진 MASTERLISE', count: 1, points: 10000,
          image: 'assets/products/myhero/tier_e.jpg',
          desc: '본체 약 7cm(의자 포함 약 17cm) · 어린 시절 데쿠' },
        { grade: 'F', label: '올마이트 인형 피규어 MASTERELIVE COLLECTION', count: 1, points: 8000,
          image: 'assets/products/myhero/tier_f.jpg',
          desc: '약 15cm · 어린 데쿠가 쥐고 있던 소프비 인형' },
        { grade: 'G', label: 'A조 집합 아크릴 스탠드', count: 1, points: 4000,
          image: 'assets/products/myhero/tier_g.jpg',
          desc: '약 7~14cm · 에필로그 비주얼 / 전 24종' },
        { grade: 'H', label: '유에이 아이템 컬렉션', count: 1, points: 3500,
          image: 'assets/products/myhero/tier_h.jpg',
          desc: '학생수첩풍 케이스 약 11cm·핀 배지 / 전 7종' },
        { grade: 'I', label: '스테이셔너리 컬렉션', count: 1, points: 3000,
          image: 'assets/products/myhero/tier_i.jpg',
          desc: '메모·엽서 3장·학생증풍 카드 5장 / 전 8종' },
        { grade: 'P', label: '굿즈 포인트 1,200P', count: 171, points: 1200, pointOnly: true,
          desc: '실물 대신 굿즈 포인트 1,200P 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능' }
      ],
      lastOneLabel: '라스트원상 · 미도리야 이즈쿠 -10th ANNIVERSARY- MASTERLISE',
      lastOneImage: 'assets/products/myhero/last_one.jpg',
      lineupImage: 'assets/products/myhero/lineup.jpg',
      lastOneDesc: '약 21cm · 애니 10주년 로고를 이미지한 기념 피규어',
      manual: {
        summary: '애니 10주년을 기념해 "최고의 히어로가 되기까지의 이야기"를 따라가는 세트입니다. A~F상이 전부 피규어이고, G~I상은 아크릴 스탠드·유에이 아이템·문구입니다.',
        specs: [
          { k: '시리즈', v: '나의 히어로 아카데미아' },
          { k: '제조사', v: '반다이 스피리츠' },
          { k: '일본 판매가', v: '1회 790엔 (세금 포함)' },
          { k: '세트 구성', v: 'A~I상 9종 + 라스트원상 · 총 10종' },
          { k: '이 판 구성', v: '실물 9종 각 1개 + P상 171장 = 180장' },
          { k: '주요 크기', v: 'MASTERLISE 약 12~27cm · 라스트원 약 21cm' }
        ],
        lineup: [
          'A상 미도리야 이즈쿠 & 올마이트 MASTERLISE PLUS (올마이트 약 27cm·이즈쿠 약 5cm)',
          'B상 바쿠고 카츠키 MASTERLISE (약 24cm)',
          'C상 아이자와 쇼타 MASTERLISE (약 26cm)',
          'D상 네즈 교장 MASTERLISE (약 12cm)',
          'E상 이즈쿠: 오리진 MASTERLISE (본체 약 7cm·의자 포함 약 17cm)',
          'F상 올마이트 인형 피규어 MASTERELIVE COLLECTION (약 15cm)',
          'G상 A조 집합 아크릴 스탠드 (약 7~14cm / 전 24종)',
          'H상 유에이 아이템 컬렉션 (케이스 약 11cm·핀 배지 / 전 7종)',
          'I상 스테이셔너리 컬렉션 (메모·엽서·학생증풍 카드 / 전 8종)',
          '라스트원상 미도리야 이즈쿠 -10th ANNIVERSARY- MASTERLISE (약 21cm)'
        ],
        notes: [
          '이 판은 실제 세트의 A~I상 9종을 등급별로 각 1개씩(실물 9개) 두고, 나머지 171장을 P상(굿즈 포인트 1,200P)으로 채운 총 180장입니다. 실물에 당첨되면 해당 등급의 여러 종 중 1종이 랜덤으로 지급됩니다.',
          'P상은 실물 대신 굿즈 포인트 1,200P가 즉시 적립됩니다. 12,000P를 모으면 이 판을 한 번 더 뽑을 수 있어요.',
          'A상은 올마이트와 이즈쿠 2체 세트로, 일반 상품과 별도 박스로 발송됩니다.'
        ]
      }
    }
  ];

  var COVER_PRESETS = [
    { label: '드래곤볼 SPIRIT OF THE SAIYAN', url: 'assets/products/dragonball-saiyan/cover.jpg' },
    { label: '헌터×헌터 키메라 앤트 ②', url: 'assets/products/hunter-chimera-ant/cover.jpg' },
    { label: '죠죠 The Gathering of RIVALS', url: 'assets/products/jojo-rivals/cover.jpg' },
    { label: '약사의 혼잣말 망비의 비보', url: 'assets/products/apothecary-secret/cover.jpg' },
    { label: '치이카와 포근포근 치이카와의 탕', url: 'assets/products/chiikawa/cover.jpg' },
    { label: '귀멸의 칼날 상현의 2', url: 'assets/products/kimetsu/cover.jpg' },
    { label: '주술회전 애니 5주년 FINAL!', url: 'assets/products/jujutsu/cover.jpg' },
    { label: '나의 히어로 아카데미아 최고의 히어로', url: 'assets/products/myhero/cover.jpg' }
  ];

  var SEED_BUYERS = ['박*남', '김**영', '이*우', '최*아', '정*호', '한*지', '윤*빈', '강*민', '오*서', '임**준', '서*진', '문*혁'];

  function normalizeTiers(tiers) {
    return (tiers || []).map(function (t) {
      var row = { grade: t.grade, label: t.label, count: Number(t.count) || 0, points: Number(t.points) || 0 };
      if (t.pointOnly) row.pointOnly = true;
      if (t.points_awarded) row.points_awarded = Number(t.points_awarded) || 0;
      if (t.image) row.image = String(t.image);
      if (t.desc) row.desc = String(t.desc);
      return row;
    });
  }
  function manualOf(board) {
    var m = board && board.manual;
    return (m && typeof m === 'object') ? m : {};
  }
  function tierStructureKey(tiers) {
    return (tiers || []).map(function (t) { return t.grade + ':' + Number(t.count || 0); }).join(',');
  }
  function tierOf(board, grade) {
    for (var i = 0; i < board.tiers.length; i++) if (board.tiers[i].grade === grade) return board.tiers[i];
    return null;
  }

  /* ---------- P상(굿즈 포인트) = 그 판 1장 가격의 10% (v4.3.9) ----------
     P상 포인트는 판마다 고정값이 아니라 그 판 구매가의 10% 다.
       9,900원 → 990P · 15,500원 → 1,550P · 12,000원 → 1,200P
     DB(tiers)에 예전 고정값 1,200 이 남아 있어도 화면·데모 뽑기는 이 규칙으로 맞춘다.
     (서버가 실제로 지급하는 값은 Supabase SQL 이 tiers.points 를 같은 값으로 고친다) */
  var POINT_RATE = 0.1;
  var POINT_DESC_TAIL = ' 바로 적립 · 포인트 뽑기·굿즈샵 교환 사용 가능';
  function pointRewardOf(board) {
    var price = Math.max(0, Number(board && board.price) || 0);
    return Math.round(price * POINT_RATE);
  }
  /* v4.6.39 — P상이 '실물 일반등급카드'인 판은 tiers 에 pointOnly:false 를 명시한다.
     그 판의 P상은 포인트 자동 지급이 아니라 보관함에 담기는 실물로 다룬다(반환 시 points 값으로 포인트 전환).
     pointOnly 를 넣지 않은 기존 판(전부 pointOnly:true)은 예전과 똑같이 동작한다. */
  function isPointTierRow(t) {
    if (!t) return false;
    if (t.pointOnly === false) return false;
    return !!t.pointOnly || String(t.grade || '').toUpperCase() === 'P';
  }
  /* v4.4.0 — P상 카드 그림은 포인트 숫자가 그림 안에 박혀 있다.
     판에 직접 넣은 다른 그림은 그대로 쓰고, 기본 포인트 카드(assets/products/point/)만
     포인트 값에 맞는 그림으로 골라 준다. (예전 p15500.jpg 가 실제로는 1,200P 로 그려져
     있던 문제 때문에 숫자와 그림이 어긋나지 않게 한다) */
  function isDefaultPointImage(url) {
    return !url || /^(?:\.\/)?assets\/products\/point\//.test(String(url));
  }
  function pointImageFor(points) {
    var p = Number(points) || 0;
    if (p === 990) return 'assets/products/point/p9900.jpg';
    if (p === 1500) return 'assets/products/point/p15000.jpg';
    if (p === 1550) return 'assets/products/point/p15500.jpg';
    return POINT_IMG;
  }
  function tierImageOf(t) {
    if (!t) return '';
    var img = t.image ? String(t.image) : '';
    if (isPointTierRow(t) && isDefaultPointImage(img)) return pointImageFor(t.points);
    return img;
  }
  function pointLabelFor(reward) { return '굿즈 포인트 ' + fmt(reward) + 'P'; }
  function pointDescFor(tier, board) {
    var p = Number(tier && tier.points) || pointRewardOf(board);
    return '실물 대신 굿즈 포인트 ' + fmt(p) + 'P' + POINT_DESC_TAIL;
  }
  function pointNoteFor(reward) {
    return 'P상은 실물 대신 굿즈 포인트 ' + fmt(reward) + 'P가 즉시 적립됩니다. 모은 포인트는 포인트 뽑기와 굿즈샵 교환에 쓸 수 있어요.';
  }
  /* 판 한 개의 P상 표기(포인트·이름·설명)와 상품 설명서를 10% 규칙으로 맞춘다.
     포인트는 포인트 뽑기와 굿즈샵 교환 양쪽에 쓰므로 문구는 '포인트 뽑기·굿즈샵 교환'으로 통일한다. */
  function scrubPointCopy(board) {
    if (!board) return board;
    var reward = pointRewardOf(board);
    (board.tiers || []).forEach(function (t) {
      if (!isPointTierRow(t)) return;
      t.points = reward;
      t.label = pointLabelFor(reward);
      t.desc = pointDescFor(t, board);
      /* 기본 포인트 카드 그림이면 그림 안 숫자도 포인트에 맞춘다 (v4.4.0) */
      if (isDefaultPointImage(t.image)) t.image = pointImageFor(reward);
    });
    /* v4.6.39 — P상이 실물인 판(pointOnly:false)은 P상 안내 문구를 10% 포인트 값으로 고쳐 쓰지 않는다. */
    var hasPointTier = (board.tiers || []).some(isPointTierRow);
    var m = board.manual;
    if (hasPointTier && m && Array.isArray(m.notes)) {
      m.notes = m.notes.map(function (n) {
        var line = String(n);
        /* 예전 문구('한 판 무료'·'모으면 한 번 더')는 통째로 지금 안내로 바꿔 준다 */
        if (/한\s*판\s*무료|한\s*판을\s*한\s*번\s*더\s*뽑을|P를\s*모으면/.test(line)) return pointNoteFor(reward);
        /* 그 밖의 P상 안내는 포인트 숫자만 10% 값으로 맞춘다 */
        return /P상/.test(line) ? line.replace(/[\d,]+\s*P/g, fmt(reward) + 'P') : line;
      });
    }
    if (m && Array.isArray(m.specs)) {
      m.specs = m.specs.map(function (s) {
        if (!s || !/^(1장\s*가격|가격)$/.test(String(s.k || '').trim())) return s;
        return { k: s.k, v: won(board.price) };
      });
    }
    return board;
  }

  /* ---------- 오픈 이벤트(특가) 표기 (v4.3.9 → v4.5.2 중지) ----------
     app_settings.board_events = {"<판 id>": {"label":"오픈 이벤트","origPrice":15500,"note":"…"}}
     v4.5.2 (2026-11-30, 기남 님 "9900원 띠지 지워주고") — 9,900원 오픈 이벤트가 끝나
     홈 카드·판 상세의 특가 배지(띠지)와 정가 취소선을 더 이상 그리지 않는다.
     DB(app_settings.board_events)에 값이 남아 있어도 화면에는 나오지 않는다. */
  var SHOW_PROMO_RIBBON = true;
  function boardEventOf(board) {
    if (!SHOW_PROMO_RIBBON) return null;
    var map = (state && state.settings && state.settings.boardEvents) || {};
    var raw = board && board.id ? map[board.id] : null;
    if (!raw || typeof raw !== 'object') return null;
    /* v4.5.64 — 마감·품절된 판에는 이벤트(할인) 배지를 달지 않는다. 끝난 판에 '할인'이 붙으면 헷갈린다. */
    if (board.status !== 'open') return null;
    /* v4.5.68 — 기한이 있는 핫딜은 그 시각이 지나면 배지·정가 취소선을 스스로 내린다.
       ("오늘 밤 12시까지" 라고 써 놓고 자정이 지나도 남아 있으면 거짓말이 된다) */
    var until = raw.until ? Date.parse(raw.until) : 0;
    if (isFinite(until) && until > 0 && Date.now() >= until) return null;
    var price = Math.max(0, Number(board.price) || 0);
    var orig = Math.max(0, Number(raw.origPrice || raw.original_price) || 0);
    var label = String(raw.label || raw.badge || '').trim() || '할인';
    return { label: label, note: String(raw.note || ''), origPrice: orig > price ? orig : 0 };
  }
  /* v4.5.68 — 배지 문구가 이미 이모지로 시작하면(🔥 …) 앞의 🏷️ 를 겹쳐 붙이지 않는다. */
  function evBadgeIcon(ev) {
    var label = String((ev && ev.label) || '');
    var cp = label.codePointAt ? label.codePointAt(0) : label.charCodeAt(0);
    return (cp >= 0x2190 && cp <= 0x1FAFF) ? '' : '🏷️ ';
  }
  /* ---------- 구매확인 문구 정리 (v4.3.1) ----------
     구매확인 요청 단계는 없어진다. DB에 남은 '구매확인 승인 · …' 같은 쿠폰 지급 메모는
     화면에서 '교환 코드 지급 · …' 로 바꿔 그린다. */
  function scrubClaimCopy(s) {
    return String(s == null ? '' : s).replace(/구매\s*확인\s*승인/g, '교환 코드 지급');
  }
  function hasPointTier(board) {
    return (board.tiers || []).some(function (t) {
      return !!t.pointOnly || String(t.grade).toUpperCase() === 'P' || Number(t.points_awarded || 0) > 0;
    });
  }
  /* v4.6.10 — 판매 수 계산.
     진행 중인 판은 opens(팔린 번호 전체)를 그대로 세고,
     종료된 판을 홈 첫 화면에서 '판매 수만' 먼저 읽어 온 경우에는 서버에서 센 soldCount 를 쓴다.
     (opensComplete=true 면 opens 가 그 판의 팔린 번호 전체를 담고 있다는 뜻) */
  function soldTotal(board) {
    if (!board) return 0;
    if (board.opensComplete === true) return Array.isArray(board.opens) ? board.opens.length : 0;
    if (typeof board.soldCount === 'number' && isFinite(board.soldCount)) return Math.max(0, board.soldCount);
    return Array.isArray(board.opens) ? board.opens.length : 0;
  }
  function remaining(board) {
    return Math.max(0, board.tickets - soldTotal(board));
  }
  function openedCount(board) { return soldTotal(board); }
  /* 품절임박: 열린 판인데 남은 번호가 30% 미만 */
  function isLowStock(board) {
    var left = remaining(board);
    var total = Number(board.tickets || 0);
    return board.status === 'open' && left > 0 && total > 0 && (left / total) < 0.3;
  }
  /* 라스트원 상태 — 획득자(있으면) / 마지막 5장 이하 임박 */
  function lastOneStatus(board) {
    if (!board || !board.lastOneLabel) return null;
    if (board.lastOneWinnerName) return { won: true, name: board.lastOneWinnerName, at: board.lastOneWonAt || '' };
    var left = remaining(board);
    if (board.status === 'open' && left > 0 && left <= 5) return { soon: true, left: left };
    return null;
  }
  function tierSum(board) {
    return board.tiers.reduce(function (s, t) { return s + Number(t.count || 0); }, 0);
  }
  function isRevealed(board) { return remaining(board) === 0 || board.status === 'closed'; }
  /* v4.5.37 — 비노출(숨김) 판.
     기남 님 2026-12-01 13:11 "나의히어로아카데미아 둘다 숨겨줘 사이트랑 플레이스랑"
     · 여기 해당하는 판은 홈·판 목록·공정성 목록에서 빠지고, 직접 URL(#/board/<id>)로 들어와도
       판 상세를 열지 않는다(홈으로 돌아간다). 관리자(is_admin)는 관리 화면에서 그대로 확인한다.
     · 판을 다시 열 때는 ① 이 목록에서 id 를 지우거나 ② DB boards.manual 에 hidden=false 를 넣으면 된다.
     · id 를 모르는 사본(데모 모드 등)도 막히도록 시리즈명으로도 함께 거른다. */
  var HIDDEN_BOARD_IDS = [
    '10fe1131-370f-4992-a4e6-2815eaa94ffa' /* [나의 히어로 아카데미아] 히어로 자체쿠지 */
  ];
  var HIDDEN_SERIES = ['나의 히어로 아카데미아'];
  /* v4.5.60 — 기남 님 "갸루를 맨위로올려줘": 홈 '지금 열린 쿠지판' 맨 앞(추천순 1순위)에 고정하는 판
     v4.5.82 — 기남 님 "갸루 우사기를 맨 위로": 우사기 판을 0순위(첫 번째)로 앞에 넣었다 */
  var PINNED_BOARD_IDS = [
    /* v4.6.25 — 기남 님 "야호 2탄 홈 맨 앞 고정": 0순위(첫 번째) */
    '59fedb17-d219-4e77-a68f-a1a8d068adc8' /* [치이카와] 갸루 치이카와 야호! 2탄 감사 이벤트 — 홈 맨 앞 */,
    /* v4.6.8 — 기남 님 "야호 치이카와 맨 위로 올려줘" (v4.6.25부터 1순위) */
    '6c298461-3412-40cc-ad83-e3b2026bc94b' /* [치이카와] 갸루 치이카와 야호! 감사 이벤트 — 홈 앞쪽 */,
    'f493737d-e3a1-405c-9aec-e4a8a31b1015' /* [치이카와] 갸루 우사기 너 어딧어? 쿠지 */,
    'b6b11bf8-9b19-47a9-8ed3-a514de1c4afc'  /* [치이카와] 갸루 치이카와 3탄 쿠지 */
  ];
  function pinRank(board) {
    var i = board ? PINNED_BOARD_IDS.indexOf(board.id) : -1;
    return i === -1 ? PINNED_BOARD_IDS.length : i;
  }
  /* 목록에서 고정 판을 맨 앞으로 (없으면 원래 첫 번째 그대로) */
  function pinnedFirst(list) {
    var best = null;
    (list || []).forEach(function (b) {
      if (best === null || pinRank(b) < pinRank(best)) best = b;
    });
    return best;
  }
  function isHiddenBoard(board) {
    if (!board) return false;
    var m = board.manual;
    if (m && typeof m === 'object' && (m.hidden === true || m.hidden === '1' || m.hidden === 'true')) return true;
    if (HIDDEN_BOARD_IDS.indexOf(board.id) >= 0) return true;
    var hay = String(board.category || '') + ' ' + String(board.title || '');
    for (var i = 0; i < HIDDEN_SERIES.length; i++) if (hay.indexOf(HIDDEN_SERIES[i]) >= 0) return true;
    return false;
  }
  /* 손님에게 보여도 되는 판 전체(숨김 판 제외) — 목록 밖 화면의 기본값에도 쓴다 */
  function publicBoards() {
    return (state.boards || []).filter(function (b) { return !isHiddenBoard(b); });
  }
  /* v4.4.33 — '준비중(오픈 예정)' 판.
     · status = 'preparing' 이 표준. DB CHECK 제약 때문에 status 를 못 바꾸는 경우를 대비해
       manual.preparing 플래그(closed + 플래그)도 같은 뜻으로 읽는다.
     · 손님은 홈·상세에서 커버와 라인업을 구경만 하고, 뽑기·결제는 잠근다. */
  function isPreparingBoard(board) {
    if (!board) return false;
    /* v4.5.22 — 전량 소진(남은 장수 0) 판은 '준비중'이 아니라 '품절(완판)'로 본다.
       갸루 1탄처럼 다 팔린 뒤에도 DB status 가 preparing 으로 남은 판이
       홈 목록에서 통째로 사라지던 문제 수정. (remaining() 은 함수 선언이라 호이스팅되어 문제없음)
       · 뽑기·결제 잠금은 각 호출부의 status !== 'open' / remaining <= 0 검사가 그대로 막는다. */
    if (remaining(board) === 0) return false;
    if (board.status === 'preparing') return true;
    if (board.status !== 'closed') return false;
    var m = board.manual;
    return !!(m && typeof m === 'object' && (m.preparing === true || m.preparing === '1' || m.preparing === 'true'));
  }
  /* =========================================================
     v4.6.38 — 오리파(포켓몬 PSA 10) 판 · 관리자 테스트 노출
     ---------------------------------------------------------
     · 오리파 판은 카드 패까기(oripa) 연출로 개봉한다.
       지금은 [포켓몬] PSA 10 하이클래스 오리파 1탄(768c2854…) 하나이고,
       나중에 다른 오리파 판을 만들 때는 boards.manual.oripa = true 만 넣으면 된다.
     · 이 판은 status='preparing' + manual.hidden=true 라 손님에게는 그대로 숨김·잠금이다.
     · 관리자(is_admin)가 열었을 때만 실제 오픈 판과 똑같이 1~N 번호판과 뽑기 버튼이 열리고,
       번호를 고르면 결제 없이 개봉 연출로 바로 까 본다.
       (DB 티켓·포인트·판매 내역은 하나도 건드리지 않는다)
     ========================================================= */
  var ORIPA_BOARD_IDS = { '768c2854-392c-4b18-82b8-d6c52df181bb': 1 };
  var ORIPA_VER = '4.6.42';
  var ORIPA_BACK_COVER = 'assets/products/psa10_oripa/card_back.jpg';
  var ORIPA_POINT_IMG = 'assets/products/psa10_oripa/tier_p.jpg';
  function isOripaBoard(board) {
    if (!board) return false;
    if (ORIPA_BOARD_IDS[board.id]) return true;
    var m = board.manual;
    return !!(m && typeof m === 'object' && (m.oripa === true || m.oripa === '1' || m.oripa === 'true'));
  }
  /* 관리자 테스트 — 숨김·준비중인 오리파 판을 관리자에게만 실제 오픈 판처럼 연다 */
  function isAdminTestBoard(board) {
    return !!(board && isAdminUnlocked() && isPreparingBoard(board) && isOripaBoard(board));
  }
  /* 홈 목록·필터에 보이는 판
     v4.5.21 — 기남 님 "그리거준비중인거저거안보이게해줘 품절은 보여도좋아품절까지만"
     · 준비중(preparing) 판은 홈 목록에서 감춘다. (직접 URL·관리자·공정성 화면에서는 그대로 확인)
     · 품절(전량 소진)·종료 판은 그대로 보여 주고, 흑백으로 목록 맨 뒤에 밀어둔다.
     v4.5.23 — 기남 님 "그리고 우리크리스마스도 완판된거노출안되어있는데"
     · 구 9,900원 크리스마스 1탄(200/200 완판)도 숨기지 않고 품절 카드로 노출한다. */
  /* v4.5.66 — 기남 님 "조기마감 저거그냥 안보이게 숨겨줘 다시"
     · v4.5.64 에서 조기마감(closed + 남은 번호 있음) 판까지 홈 목록에 올렸던 것을 원복.
       다시 '진행 중(open) 이거나 전량 소진(남은 0)' 판만 홈 목록에 노출한다.
       (갸루 2탄처럼 196/300 에서 조기마감된 판은 홈에서 사라진다.)
     · 직접 URL·QR 로 상세에 들어와도 구매·뽑기는 그대로 잠긴다
       (renderBoardStoreBar · renderPayCard · paintGrid · pickTicket 의 status 검사 유지). */
  function listedBoards() {
    return (state.boards || []).filter(function (b) {
      return !isHiddenBoard(b) && !isPreparingBoard(b) && (b.status === 'open' || remaining(b) === 0);
    });
  }
  /* 품절·종료 판 — 홈 목록에서 맨 뒤로 밀고 흑백 처리한다 (준비중 판은 제외) */
  function isFinishedBoard(board) { return !isPreparingBoard(board) && (remaining(board) === 0 || board.status !== 'open'); }
  /* v4.6.15 — 종료(마감)된 판: 판매 장수·남은 장수·번호판을 화면에서 감춘다(기남 님 요청).
     준비중(preparing) 판은 따로 처리하므로 제외. */
  function isClosedBoard(board) { return !!board && board.status !== 'open' && !isPreparingBoard(board); }

  /* v4.6.15 — 마감 임박 빨간 딱지(기남 님 요청 · v4.6.16 문구 '새벽 2시 마감').
     v4.6.18 — 기남 님 "오전 11시마감으로 수정해줘": 야호! 감사 이벤트 딱지 문구를
     '오전 11시 마감'으로 바꾼다(배지 자리는 그대로 — 새벽 2시 → 오전 11시).
     · 판이 살아 있는 동안(status === 'open')만 붙고, 마감되면 자동으로 사라진다.
     · 제목에 글자를 넣지 않고 배지로만 알린다. */
  var DEADLINE_BADGES = {
    '6c298461-3412-40cc-ad83-e3b2026bc94b': '오전 11시 마감'   /* [치이카와] 갸루 치이카와 야호! 감사 이벤트 */
  };
  function deadlineBadgeOf(board) {
    if (!board || board.status !== 'open') return '';
    return DEADLINE_BADGES[board.id] || '';
  }
  function getBoard(id) {
    for (var i = 0; i < state.boards.length; i++) if (state.boards[i].id === id) return state.boards[i];
    return null;
  }
  function firstBoard() {
    var open = publicBoards().filter(function (b) { return b.status === 'open'; });
    return open[0] || listedBoards()[0] || publicBoards()[0] || null;
  }
  function userById(id) {
    for (var i = 0; i < (state.users || []).length; i++) if (state.users[i].id === id) return state.users[i];
    return null;
  }
  function me() { return state.me || null; }
  /* v4.5.67 — 받은 쪽지 · 안 읽은 수 (헤더 배지 · 쪽지함 탭) */
  function myNotes() { return (state && state.myNotes) || []; }
  function unreadNoteCount() {
    return myNotes().filter(function (n) { return !n.isRead; }).length;
  }
  function noteLinkVisible() {
    return !!me() && Backend.mode === 'supabase' && !state.myNotesError;
  }

  /* ---------- 번호별 결과 계산 (JS / SQL 동일 규칙) ---------- */
  function computeMapping(seed, tickets, tiers) {
    var jobs = [];
    for (var n = 1; n <= tickets; n++) jobs.push(sha256Hex(seed + ':' + n));
    return Promise.all(jobs).then(function (hashes) {
      var ranks = hashes.map(function (hash, idx) { return { n: idx + 1, hash: hash }; });
      ranks.sort(function (a, b) { return a.hash < b.hash ? -1 : a.hash > b.hash ? 1 : 0; });
      var map = {};
      var i = 0;
      tiers.forEach(function (t) {
        for (var k = 0; k < Number(t.count || 0) && i < ranks.length; k++) { map[ranks[i].n] = t.grade; i++; }
      });
      var fallback = tiers.length ? tiers[tiers.length - 1].grade : 'E';
      for (var n2 = 1; n2 <= tickets; n2++) if (!map[n2]) map[n2] = fallback;
      return map;
    });
  }
  function getMapping(board) {
    if (!board || !board.seed) return Promise.resolve(null);   /* v4.3.7 — 진행 중인 판은 시드가 내려오지 않는다 */
    var key = [board.id, board.seed, board.tickets, board.tiers.map(function (t) {
      return t.grade + ':' + t.count;
    }).join(',')].join('|');
    if (mapCache.has(key)) return Promise.resolve(mapCache.get(key));
    return computeMapping(board.seed, board.tickets, board.tiers).then(function (map) {
      mapCache.set(key, map);
      return map;
    });
  }

  /* ---------- 시드 데이터 ---------- */
  async function seedState() {
    var s = emptyState();

    var now = Date.now();
    var demoHash = await sha256Hex('kujiking:demo@kujiking.co.kr:demo1234');
    var marmelHash = await sha256Hex('kujiking:marmel@example.com:marmel1234');

    s.users = [
      { id: 'u-demo', email: 'demo@kujiking.co.kr', nickname: '쿠지러버', phone: '010-1234-5678', pwHash: demoHash, points: 3000, createdAt: new Date(now - 86400000 * 6).toISOString() },
      { id: 'u-marmel', email: 'marmel@example.com', nickname: '마멜좋아', phone: '010-2345-6789', pwHash: marmelHash, points: 0, createdAt: new Date(now - 86400000 * 3).toISOString() }
    ];

    var boards = [];
    for (var b = 0; b < SEED_SPECS.length; b++) {
      var spec = SEED_SPECS[b];
      var seed = randomSeed();
      var hash = await sha256Hex(seed);
      var board = {
        id: spec.id,
        title: spec.title,
        category: spec.category,
        price: spec.price,
        tickets: spec.tickets,
        tiers: spec.tiers,
        lastOneLabel: spec.lastOneLabel,
        lastOneImage: spec.lastOneImage || '',
        lastOneDesc: spec.lastOneDesc || '',
        manual: spec.manual || null,
        kicker: spec.kicker,
        sub: spec.sub,
        cover: spec.cover || '',
        status: 'open',
        seed: seed,
        seedHash: hash,
        opens: [],
        createdAt: new Date(now - 86400000 * (8 - b)).toISOString(),
        sealedAt: new Date(now - 86400000 * (8 - b)).toISOString()
      };
      var map = await computeMapping(board.seed, board.tickets, board.tiers);

      var pool = [];
      for (var n = 1; n <= board.tickets; n++) pool.push(n);
      for (var k = pool.length - 1; k > 0; k--) {
        var j = randInt(k + 1);
        var tmp = pool[k]; pool[k] = pool[j]; pool[j] = tmp;
      }
      var sold = Math.min(spec.sold, board.tickets);
      for (var i = 0; i < sold; i++) {
        var no = pool[i];
        var at = new Date(now - (sold - i) * (1000 * 60 * 47) - randInt(1000 * 60 * 30)).toISOString();
        board.opens.push({
          n: no,
          grade: map[no],
          at: at,
          name: SEED_BUYERS[(i * 3 + b) % SEED_BUYERS.length],
          userId: null,
          demo: false,
          last: false
        });
      }
      board.opens.sort(function (x, y) { return new Date(y.at) - new Date(x.at); });
      boards.push(board);
    }
    s.boards = boards;

    /* 체험 계정의 실제 보관함 (보관중 1건 + 배송요청 1건) */
    var sanrio = boards[1];
    var onePiece = boards[0];
    function firstPhysical(b) {
      var phys = (b.opens || []).filter(function (o) { return String(o.grade || '').toUpperCase() !== 'P'; })[0];
      if (phys) return phys;
      /* 판매 기록에 실물이 하나도 없으면(데모 데이터) 보관함 예시를 위해 한 장을 실물로 바꿔 둔다 */
      var o = (b.opens || [])[0];
      var t = (b.tiers || []).filter(function (x) { return !x.pointOnly && String(x.grade).toUpperCase() !== 'P'; })[0];
      if (o && t) o.grade = t.grade;
      return o || null;
    }
    var inv1 = firstPhysical(sanrio);
    if (inv1) {
      inv1.name = maskName('쿠지러버');
      inv1.userId = 'u-demo';
      var t1 = tierOf(sanrio, inv1.grade);
      s.draws.push({
        id: 'd-demo-1', boardId: sanrio.id, n: inv1.n, userId: 'u-demo',
        grade: inv1.grade, tierLabel: t1 ? t1.label : '', points: 0,
        itemStatus: '보관중', source: 'coupon', at: inv1.at, deliveryId: null, last: false
      });
    }
    var inv2 = firstPhysical(onePiece);
    if (inv2) {
      inv2.name = maskName('쿠지러버');
      inv2.userId = 'u-demo';
      var t2 = tierOf(onePiece, inv2.grade);
      s.draws.push({
        id: 'd-demo-2', boardId: onePiece.id, n: inv2.n, userId: 'u-demo',
        grade: inv2.grade, tierLabel: t2 ? t2.label : '', points: 0,
        itemStatus: '배송신청', source: 'coupon', at: inv2.at, deliveryId: 'dl-demo-1', last: false
      });
      s.deliveries.push({
        id: 'dl-demo-1', userId: 'u-demo', drawId: 'd-demo-2', boardId: onePiece.id,
        itemLabel: t2 ? t2.label : '', grade: inv2.grade,
        recipient: '쿠지러버', phone: '010-1234-5678', postcode: '05510',
        address: '서울특별시 송파구 올림픽로 300, 101동 1001호', memo: '문 앞에 놓아주세요',
        carrier: null, tracking: null, status: '요청',
        requestedAt: new Date(now - 86400000).toISOString(), shippedAt: null
      });
    }

    /* 체험 계정 쿠폰: 전체 사용 2장 + 산리오 전용 1장 */
    s.coupons.push(
      { id: 'cp-demo-1', userId: 'u-demo', boardId: null, kind: 'universal', label: '모든 판 뽑기권', note: '오픈 기념 지급', grantedAt: new Date(now - 86400000).toISOString(), usedAt: null, usedDrawId: null },
      { id: 'cp-demo-2', userId: 'u-demo', boardId: null, kind: 'universal', label: '모든 판 뽑기권', note: '오픈 기념 지급', grantedAt: new Date(now - 86400000).toISOString(), usedAt: null, usedDrawId: null },
      { id: 'cp-demo-3', userId: 'u-demo', boardId: 'b-sanrio', kind: 'board', label: '산리오 전용 뽑기권', note: '교환 코드 지급 · 스마트스토어 20261118-0001', grantedAt: new Date(now - 3600000 * 5).toISOString(), usedAt: null, usedDrawId: null }
    );

    /* 굿즈샵 예시 (v4.2.6) — 관리자 [굿즈 관리]에서 실제 상품으로 바꿔 쓴다 */
    s.goodsItems = [
      { id: 'gi-seed-1', name: '치이카와 아크릴 스탠드', points: 1200, stock: 8,
        image: 'assets/products/chiikawa/tier_c.jpg', description: '높이 10cm · 아크릴 스탠드',
        active: true, sort: 0, createdAt: new Date(now - 86400000 * 2).toISOString(), updatedAt: new Date(now - 86400000 * 2).toISOString() },
      { id: 'gi-seed-2', name: '쿠지킹 로고 머그컵', points: 3000, stock: 4,
        image: 'assets/products/point/p.jpg', description: '350ml · 도자기 머그컵',
        active: true, sort: 1, createdAt: new Date(now - 86400000 * 2).toISOString(), updatedAt: new Date(now - 86400000 * 2).toISOString() },
      { id: 'gi-seed-3', name: '미니 피규어 랜덤 키링', points: 5000, stock: 3,
        image: 'assets/products/xmas-chiikawa/tier_a.jpg', description: '약 6cm · 랜덤 1종',
        active: true, sort: 2, createdAt: new Date(now - 86400000 * 2).toISOString(), updatedAt: new Date(now - 86400000 * 2).toISOString() }
    ];

    return s;
  }

  function loadLocalStateSync() {
    var raw;
    try { raw = localStorage.getItem(STATE_KEY); } catch (e) { return null; }
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== STATE_VERSION || !Array.isArray(parsed.boards)) return null;
      return parsed;
    } catch (e) { return null; }
  }

  async function loadLocalState() {
    var existing = loadLocalStateSync();
    if (existing) return normalizeLocalState(existing);

    var fresh = await seedState();
    migrateV1(fresh);
    saveLocal(fresh);
    return fresh;
  }

  function normalizeLocalState(s) {
    s.settings = Object.assign({ storeName: '쿠지킹', youtubeLiveUrl: '', youtubeLiveEnabled: true, kakaoOpenchatUrl: KAKAO_CHAT_URL, shippingFeeNotice: '', boardStoreUrls: {}, boardEvents: {} }, s.settings || {});
    if (!s.settings.boardStoreUrls || typeof s.settings.boardStoreUrls !== 'object') s.settings.boardStoreUrls = {};
    if (!s.settings.boardEvents || typeof s.settings.boardEvents !== 'object') s.settings.boardEvents = {};
    if ('demoCode' in s.settings) delete s.settings.demoCode;
    s.users = s.users || [];
    s.coupons = s.coupons || [];
    s.draws = s.draws || [];
    s.claims = s.claims || [];
    s.deliveries = s.deliveries || [];
    s.codes = s.codes || [];
    s.goodsItems = s.goodsItems || [];
    s.goodsOrders = s.goodsOrders || [];
    s.boards.forEach(function (b) {
      if (!Array.isArray(b.opens)) b.opens = [];
      if (!b.category) b.category = '자체 스페셜';
    });
    return s;
  }

  /* v1(프로토타입) 데이터가 있으면 판·코드만 살려서 옮겨옵니다. */
  function migrateV1(fresh) {
    var raw;
    try { raw = localStorage.getItem(STATE_KEY_V1); } catch (e) { return; }
    if (!raw) return;
    var old;
    try { old = JSON.parse(raw); } catch (e) { return; }
    if (!old || !Array.isArray(old.boards)) return;

    var moved = 0;
    old.boards.forEach(function (b) {
      if (!b || b.id === 'b-open-1') return; /* v1 기본 데모 판은 새 시드로 대체 */
      if (fresh.boards.some(function (x) { return x.id === b.id; })) return;
      fresh.boards.push({
        id: b.id,
        title: b.title || '이전 판',
        category: (b.tag && CATEGORIES.indexOf(b.tag) !== -1) ? b.tag : '자체 스페셜',
        price: Number(b.price) || 9900,
        tickets: Number(b.tickets) || 80,
        tiers: b.tiers || [],
        lastOneLabel: b.lastOneLabel || '라스트원상',
        status: b.status || 'open',
        seed: b.seed || randomSeed(),
        seedHash: b.seedHash || '',
        opens: (b.opens || []).map(function (o) {
          return { n: o.n, grade: o.grade, at: o.at, name: '이전 기록', userId: null, demo: !!o.demo, last: !!o.last };
        }),
        createdAt: b.createdAt || nowISO(),
        sealedAt: b.sealedAt || b.createdAt || nowISO()
      });
      moved++;
    });
    if (Array.isArray(old.codes)) {
      old.codes.forEach(function (c) {
        if (!c || !c.code) return;
        if (fresh.codes.some(function (x) { return x.code === c.code; })) return;
        fresh.codes.push({
          code: c.code, boardId: c.boardId || null, createdAt: c.createdAt || nowISO(),
          usedAt: c.usedAt || null, usedN: c.usedN || null, usedBy: null, demo: !!c.demo
        });
      });
    }
    if (moved) setTimeout(function () { toast('이전 버전의 판 ' + moved + '개를 그대로 옮겨왔어요', 'ok'); }, 900);
  }

  function saveLocal(s) {
    var src = s || state;
    if (!src) return;
    var clean = {
      v: STATE_VERSION,
      settings: src.settings,
      boards: src.boards,
      users: src.users,
      coupons: src.coupons,
      draws: src.draws,
      claims: src.claims,
      deliveries: src.deliveries,
      codes: src.codes,
      goodsItems: src.goodsItems || [],
      goodsOrders: src.goodsOrders || [],
      session: src.session,
      updatedAt: nowISO()
    };
    try { localStorage.setItem(STATE_KEY, JSON.stringify(clean)); }
    catch (e) { toast('저장 공간이 부족해 저장하지 못했어요', 'err'); }
  }
  function persist() {
    if (Backend.mode !== 'local') return;
    saveLocal();
    broadcast();
  }

  var channel = null;
  function broadcast() {
    try {
      if (!channel && typeof BroadcastChannel === 'function') channel = new BroadcastChannel('kujiking-v2');
      if (channel) channel.postMessage({ type: 'changed', at: Date.now() });
    } catch (e) { /* 무시 */ }
  }

  /* =========================================================
     3. 백엔드 (localStorage ↔ Supabase)
     ========================================================= */
  function withTimeout(promise, ms, message) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error(message || 'timeout')); }, ms);
      Promise.resolve(promise).then(function (v) { clearTimeout(timer); resolve(v); }, function (e) { clearTimeout(timer); reject(e); });
    });
  }

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var el = document.createElement('script');
      el.src = src;
      el.async = true;
      el.onload = function () { resolve(); };
      el.onerror = function () { reject(new Error('script load failed: ' + src)); };
      document.head.appendChild(el);
    });
  }

  /* 서버에 아직 없는 RPC(마이그레이션 전)를 구분한다 */
  function isMissingRpc(err) {
    var s = String((err && err.code) || '') + ' ' + String((err && err.message) || '');
    return /PGRST202|Could not find the function|schema cache|does not exist/i.test(s);
  }

  /* v4.5.98 — Supabase PostgREST 는 한 번에 max-rows(기본 1,000행)까지만 돌려준다.
     판이 여러 개면 팔린 번호 전체가 1,000행을 넘어 조용히 잘렸고, 그때마다 홈의
     '남은 장수·판매 내역'이 실제보다 적게 보였다(5초 폴링과 숫자가 엇갈려 롤백처럼 보임).
     range(offset, offset+999)로 마지막 페이지까지 끝까지 읽는다.
     · build() 는 매 페이지 새 쿼리를 돌려줘야 한다(빌더 재사용 시 range 가 덮어썼다).
     · 정렬을 고정해 페이지 사이에서 행이 밀리지 않게 한다. */
  async function selectAllRows(build, pageSize) {
    var size = Number(pageSize) > 0 ? Number(pageSize) : 1000;
    var out = [];
    var guard = 0;
    for (var off = 0; guard < 100; guard++) {
      var res;
      try { res = await build().range(off, off + size - 1); }
      catch (e) { return { error: e, data: out }; }
      if (res && res.error) return { error: res.error, data: out };
      var rows = (res && res.data) || [];
      for (var i = 0; i < rows.length; i++) out.push(rows[i]);
      if (rows.length < size) break;
      off += size;
    }
    return { error: null, data: out };
  }

  /* =========================================================
     v4.6.10 — 종료된 판 판매 내역 지연 로딩 (첫 화면 속도)
     ---------------------------------------------------------
     예전에는 첫 화면을 열 때마다 모든 판(진행 중 + 종료)의 tickets(sold)를
     1,000행씩 끝까지 읽었다(약 1,300행·2회 왕복). 홈 첫 화면에는 '진행 중' 판만
     필요하므로 다음과 같이 나눈다.
       · 진행 중(open) 판  → 지금처럼 티켓 내역을 전부 읽는다(실시간 판매 반영)
       · 종료(closed) 판   → ① 판매 수만 헤더 카운트로 가볍게 세고,
                              ② 번호별 내역(등급·이름·시각)은 종료된 판 탭·상세·
                                 공정성 화면을 열 때 한 번만 읽어 메모리에 캐시한다.
     · soldCount      : 서버에서 센 판매 수(번호 내역을 아직 안 읽었을 때 사용)
     · opensComplete  : opens 가 그 판의 팔린 번호 '전체'를 담고 있는지
     ========================================================= */
  var closedSold = {
    byBoard: {},    /* boardId → { key, rows } */
    pending: null,  /* 진행 중인 일괄 로드(중복 호출 방지) */
    failure: {},    /* boardId → 마지막 실패 시각 */
    recentSig: '',  /* '최근 당첨'을 이미 읽은 종료 판 묶음 */
    recent: {},     /* boardId → 최근 당첨 행(부분) */
    recentPending: null,
    fillTimer: null /* v4.6.11 — 캐시를 화면에 붙인 뒤 다시 그리기 예약 */
  };

  function soldCacheKey(board) {
    return [board.id, Number(board.tickets) || 0, board.status || '', board.lastOneWonAt || ''].join('|');
  }
  function closedSoldRowsFor(board) {
    var hit = board && closedSold.byBoard[board.id];
    if (!hit) return null;
    return hit.key === soldCacheKey(board) ? (hit.rows || null) : null;
  }
  /* 종료된 판의 '판매 수'만 캐시해 둔 값(10분). 그 사이 새로고침은 헤더 카운트를 다시 부르지 않는다. */
  var CLOSED_COUNT_TTL = 10 * 60 * 1000;
  function closedSoldCountFor(board) {
    var hit = board && closedSold.byBoard[board.id];
    if (!hit || hit.key !== soldCacheKey(board)) return null;
    if (Array.isArray(hit.rows)) return hit.rows.length;
    if (typeof hit.count !== 'number') return null;
    if (hit.at && Date.now() - hit.at > CLOSED_COUNT_TTL) return null;
    return hit.count;
  }
  function applySoldRows(board, rows) {
    if (!board) return;
    var list = (rows || []).slice().sort(function (x, y) { return new Date(y.at) - new Date(x.at); });
    board.opens = list;
    board.soldCount = list.length;
    board.opensComplete = true;
  }
  function forgetClosedSold(id) {
    if (id) {
      delete closedSold.byBoard[id];
      delete closedSold.failure[id];
      if (closedSold.recent) delete closedSold.recent[id];
      closedSold.recentSig = '';   /* 다음 새로고침에 최근 당첨을 다시 읽는다 */
      return;
    }
    closedSold.byBoard = {};
    closedSold.failure = {};
    closedSold.recent = {};
    closedSold.recentSig = '';
    closedSold.pending = null;
    closedSold.recentPending = null;
    if (closedSold.fillTimer) { clearTimeout(closedSold.fillTimer); closedSold.fillTimer = null; }
  }

  /* 티켓 행 → 판별 opens 배열 (refreshData 와 지연 로딩이 같은 규칙을 쓴다) */
  function groupSoldRows(rows) {
    var byBoard = {};
    (rows || []).forEach(function (t) {
      (byBoard[t.board_id] = byBoard[t.board_id] || []).push({
        n: t.n, grade: t.grade, at: t.drawn_at, name: t.buyer_name || '익명',
        avatar: t.buyer_avatar || null,
        userId: null, demo: false, last: !!t.is_last
      });
    });
    return byBoard;
  }

  /* 판매(sold) 티켓 내역 읽기 — 1,000행 제한에 잘리지 않게 끝까지 페이지로 읽는다.
     is_last 컬럼이 아직 없는 DB(마이그레이션 전)에서는 한 번 더 컬럼을 빼고 읽는다. */
  async function fetchSoldRows(ids) {
    var sb = Backend.sb;
    if (!sb || !ids || !ids.length) return { byBoard: {} };
    /* v4.6.15 — 아바타 컬럼(tickets.buyer_avatar). SQL 적용 전 DB 에서는 그 컬럼이 없어
       요청이 실패하므로 한 번 실패하면 이번 실행 동안은 빼고 읽는다(화면은 그대로). */
    var wantAvatar = Backend.hasAvatarCol !== false;
    var sel = wantAvatar ? 'board_id,n,status,buyer_name,buyer_avatar,grade,drawn_at,is_last'
                         : 'board_id,n,status,buyer_name,grade,drawn_at,is_last';
    var tkRes = await selectAllRows(function () {
      return sb.from('tickets').select(sel)
        .in('board_id', ids).eq('status', 'sold')
        .order('board_id', { ascending: true }).order('n', { ascending: true });
    });
    if (tkRes.error && wantAvatar) {
      Backend.hasAvatarCol = false;
      tkRes = await selectAllRows(function () {
        return sb.from('tickets')
          .select('board_id,n,status,buyer_name,grade,drawn_at,is_last')
          .in('board_id', ids).eq('status', 'sold')
          .order('board_id', { ascending: true }).order('n', { ascending: true });
      });
    }
    if (tkRes.error) {
      tkRes = await selectAllRows(function () {
        return sb.from('tickets')
          .select('board_id,n,status,buyer_name,grade,drawn_at')
          .in('board_id', ids).eq('status', 'sold')
          .order('board_id', { ascending: true }).order('n', { ascending: true });
      });
    }
    if (tkRes.error) return { error: tkRes.error, byBoard: {} };
    return { byBoard: groupSoldRows(tkRes.data) };
  }

  /* 지정한 판들의 판매 내역을 읽어 boards 배열에 채운다(진행 중 판 = 매 새로고침) */
  async function loadSoldRowsInto(ids, boards) {
    var res = await fetchSoldRows(ids);
    if (res.error) return false;
    (boards || []).forEach(function (b) {
      if (ids.indexOf(b.id) === -1) return;
      applySoldRows(b, res.byBoard[b.id] || []);
    });
    return true;
  }

  /* 종료된 판 — 판매 수만 센다(본문 없는 count 요청, 행 전송 없음).
     카운트가 실패한 판은 그 판만 내역을 직접 읽어 정확한 수를 맞춘다. */
  async function loadSoldCounts(ids, boards) {
    var sb = Backend.sb;
    if (!sb || !ids || !ids.length) return true;
    var counts = {};
    var failed = [];
    await Promise.all(ids.map(function (id) {
      return sb.from('tickets')
        .select('id', { count: 'exact', head: true })
        .eq('board_id', id).eq('status', 'sold')
        .then(function (res) {
          if (res && !res.error && typeof res.count === 'number') counts[id] = res.count;
          else failed.push(id);
        }, function () { failed.push(id); });
    }));
    (boards || []).forEach(function (b) {
      if (typeof counts[b.id] !== 'number') return;
      b.soldCount = counts[b.id];
      b.opensComplete = false;
      if (!Array.isArray(b.opens)) b.opens = [];
      /* 다음 새로고침부터는 헤더 카운트를 다시 부르지 않도록 10분 동안 기억한다.
         v4.6.11 — 이미 번호 내역(rows)까지 받아 둔 판은 카운트로 덮어쓰지 않는다
         (던져 버리면 화면이 '불러오는 중'으로 되돌아간다). */
      var prev = closedSold.byBoard[b.id];
      if (prev && Array.isArray(prev.rows) && prev.key === soldCacheKey(b)) return;
      closedSold.byBoard[b.id] = { key: soldCacheKey(b), count: counts[b.id], at: Date.now(), rows: null };
    });
    if (failed.length) {
      var res = await fetchSoldRows(failed);
      if (!res.error) (boards || []).forEach(function (b) {
        if (failed.indexOf(b.id) === -1) return;
        var rows = (res.byBoard[b.id] || []).slice();
        applySoldRows(b, rows);
        closedSold.byBoard[b.id] = { key: soldCacheKey(b), rows: rows };
      });
    }
    return true;
  }

  /* 종료된 판 번호 내역을 한 번만 읽어 메모리에 캐시한다.
     종료된 판 탭 · 종료된 판 상세 · 공정성 화면에서 부르며, 동시에 여러 번 불러도
     pending 하나로 합쳐 서버를 한 번만 두드린다. */
  /* v4.6.11 — 화면이 '불러오는 중'을 그릴 때, 캐시에는 내역이 있는데 지금 화면의 판 객체에만
     아직 안 붙은 경우(새로고침이 캐시보다 먼저 시작돼 판 객체가 새로 만들어진 경합) 캐시를
     즉시 붙이고 한 번 다시 그린다. 이 처리가 없으면 '불러오고 있어요'가 다음 정기
     새로고침(최대 60초)까지 그대로 남는다. */
  function fillClosedSoldFromCache() {
    var filled = [];
    (state.boards || []).forEach(function (b) {
      if (!b || b.status === 'open' || b.opensComplete || isHiddenBoard(b) || isPreparingBoard(b)) return;
      var rows = closedSoldRowsFor(b);
      if (!rows) return;
      applySoldRows(b, rows);
      filled.push(b.id);
    });
    if (!filled.length) return filled;
    /* 그리는 중에 다시 그리면 꼬이므로 다음 틱으로 미룬다(여러 번 불려도 한 번만) */
    if (closedSold.fillTimer) clearTimeout(closedSold.fillTimer);
    closedSold.fillTimer = setTimeout(function () {
      closedSold.fillTimer = null;
      afterClosedSoldLoaded(filled);
    }, 0);
    return filled;
  }

  function ensureClosedSold() {
    if (Backend.mode !== 'supabase' || !Array.isArray(state.boards)) return Promise.resolve(false);
    fillClosedSoldFromCache();
    if (closedSold.pending) return closedSold.pending;
    var now = Date.now();
    var targets = state.boards.filter(function (b) {
      if (!b || b.status === 'open' || b.opensComplete || isHiddenBoard(b)) return false;
      if (isPreparingBoard(b)) return false;   /* 준비중 판은 종료된 판이 아니다 */
      if (closedSoldRowsFor(b)) return false;
      var failedAt = closedSold.failure[b.id] || 0;
      return !(failedAt && now - failedAt < 30000);   /* 실패 직후 30초는 다시 두드리지 않는다 */
    });
    if (!targets.length) return Promise.resolve(true);
    var ids = targets.map(function (b) { return b.id; });
    closedSold.pending = (async function () {
      var res = await fetchSoldRows(ids);
      closedSold.pending = null;
      if (res.error) {
        var at = Date.now();
        ids.forEach(function (id) { closedSold.failure[id] = at; });
        return false;
      }
      /* 먼저 캐시에 넣고(지금 판 목록 기준 키), 지금 state 의 판에도 채운다.
         로드 중 refreshData 로 판 목록이 바뀌었어도 캐시는 살아 있다. */
      ids.forEach(function (id) {
        var rows = (res.byBoard[id] || []).slice();
        var b = getBoard(id);
        closedSold.byBoard[id] = { key: b ? soldCacheKey(b) : '', rows: rows };
        delete closedSold.failure[id];
      });
      (state.boards || []).forEach(function (b) {
        if (!b || ids.indexOf(b.id) === -1) return;
        applySoldRows(b, res.byBoard[b.id] || []);
      });
      afterClosedSoldLoaded(ids);
      return true;
    })().catch(function () {
      closedSold.pending = null;
      var at = Date.now();
      ids.forEach(function (id) { closedSold.failure[id] = at; });
      return false;
    });
    return closedSold.pending;
  }

  /* 내역이 도착한 뒤 지금 화면만 다시 맞춘다(홈·종료된 판 상세) */
  function afterClosedSoldLoaded(ids) {
    var list = ids || [];
    if (ui.view === 'home') {
      renderLiveTicker();
      renderWinnersShowcase();
    } else if (ui.view === 'board') {
      var b = getBoard(ui.boardId);
      if (b && (!list.length || list.indexOf(b.id) !== -1)) renderBoard();
    } else if (ui.view === 'fairness') {
      renderFairness();
    }
  }

  /* 첫 화면(사진·글꼴)이 먼저 그려진 뒤, 홈의 '실시간 당첨' 줄에 지난 판 당첨자까지
     그대로 보이도록 종료된 판의 '최근' 당첨만 조금(최대 120행) 미리 읽어 둔다.
     번호판·판매 내역에 쓰는 전체 내역은 열었을 때 ensureClosedSold 가 한 번만 읽는다. */
  /* 홈의 '쿠지 실시간 당첨' 줄은 지난(종료) 판 당첨자도 함께 보여 준다.
     첫 화면이 그려진 뒤에 채우면 줄이 한 번 다시 그려져 흐름이 끊기므로,
     첫 데이터 묶음에 '종료된 판의 최근 당첨'(P상 제외, 최대 100행)을 함께 담는다.
     번호판·판매 내역에 쓰는 전체 내역은 화면을 열었을 때 ensureClosedSold 가 따로 읽는다. */
  function attachRecentClosedWins(boards) {
    var ids = (boards || []).filter(function (b) {
      return b && b.status !== 'open' && !b.opensComplete && !isHiddenBoard(b) && !isPreparingBoard(b);
    }).map(function (b) { return b.id; });
    if (!ids.length) return Promise.resolve(false);
    var sig = ids.join(',');
    function apply() {
      (boards || []).forEach(function (b) {
        if (!b || b.opensComplete || ids.indexOf(b.id) === -1) return;
        b.opens = (closedSold.recent[b.id] || []).slice();   /* 최근 것만 — opensComplete 는 false 그대로 */
      });
    }
    if (closedSold.recentSig === sig) { apply(); return Promise.resolve(true); }
    if (!closedSold.recentPending) {
      closedSold.recentPending = fetchRecentClosedWins(ids).then(function (byBoard) {
        closedSold.recentPending = null;
        if (!byBoard) return false;
        closedSold.recentSig = sig;
        closedSold.recent = byBoard;
        return true;
      }, function () { closedSold.recentPending = null; return false; });
    }
    return closedSold.recentPending.then(function (ok) {
      if (closedSold.recentSig !== sig) return false;
      apply();
      return ok;
    });
  }

  async function fetchRecentClosedWins(ids) {
    var sb = Backend.sb;
    if (!sb || !ids || !ids.length) return null;
    /* P상(포인트)은 '실시간 당첨'에서 빼고 보여 주므로, 서버에서도 P상은 빼고 최근 것만 읽는다.
       (홈 당첨 줄은 최대 50장이라 100행이면 충분하다) */
    var res = await sb.from('tickets')
      .select('board_id,n,status,buyer_name,grade,drawn_at,is_last')
      .in('board_id', ids).eq('status', 'sold').neq('grade', 'P')
      .order('drawn_at', { ascending: false }).limit(100);
    if (res.error) {
      res = await sb.from('tickets')
        .select('board_id,n,status,buyer_name,grade,drawn_at')
        .in('board_id', ids).eq('status', 'sold').neq('grade', 'P')
        .order('drawn_at', { ascending: false }).limit(100);
    }
    if (res.error || !res.data) return null;
    return groupSoldRows(res.data);
  }

  var Backend = {
    mode: 'local',
    /* v4.4.52 — 합배송 연결 RPC(request_delivery_merge) 준비 여부. null=아직 모름 */
    mergeProbe: null,
    /* v4.6.15 — tickets.buyer_avatar(아바타) 컬럼 준비 여부. null=아직 모름, false=없음 */
    hasAvatarCol: null,
    classify(e) {
      var detail = (e && (e.message || e.error_description || e.details)) || String(e || '');
      var test = String((e && (e.code || '')) + ' ' + detail);
      if (/PGRST205|Could not find the table|does not exist|schema cache/i.test(test)) return 'missing_tables';
      if (/Failed to fetch|NetworkError|Load failed|script load failed|timeout/i.test(test)) return 'network';
      return 'error';
    },
    sb: null,
    config: null,
    justFellBack: false,
    fallbackReason: '',
    fallbackDetail: '',

    /* 연결 확인은 잠깐 끊긴 네트워크 때문에 바로 포기하지 않도록 한 번 더 시도한다 */
    async probeWithRetry() {
      var last = null;
      for (var attempt = 0; attempt < 2; attempt++) {
        try {
          /* v4.3.7 — 공개 조회는 public_boards 뷰를 먼저 본다. 뷰가 아직 없는 DB(보안 SQL 실행 전)는 boards 로 확인 */
          var res = await withTimeout(this.sb.from('public_boards').select('id').limit(1), 7000, 'Failed to fetch: timeout');
          if (res.error && /PGRST205|PGRST200|Could not find the table|schema cache|does not exist/i.test(String(res.error.code || '') + ' ' + String(res.error.message || ''))) {
            res = await withTimeout(this.sb.from('boards').select('id').limit(1), 7000, 'Failed to fetch: timeout');
          }
          if (!res.error) return res;
          last = res;
          if (this.classify(res.error) === 'missing_tables') return res;
        } catch (e) {
          last = { error: e };
          if (this.classify(e) === 'missing_tables') return last;
        }
        if (attempt === 0) await new Promise(function (resolve) { setTimeout(resolve, 700); });
      }
      return last || { error: new Error('Failed to fetch: probe') };
    },

    async init() {
      var cfg = (window.KUJI_CONFIG || {});
      this.config = cfg;
      if (cfg.FORCE_DEMO) { this.fallbackReason = 'forced'; return 'local'; }
      if (!cfg.SUPABASE_URL || !cfg.SUPABASE_ANON_KEY) { this.fallbackReason = 'no_config'; return 'local'; }
      try {
        await withTimeout(loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2'), 7000, 'script load failed: timeout');
        if (!window.supabase || !window.supabase.createClient) throw new Error('supabase-js unavailable');
        this.sb = window.supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY, {
          auth: { persistSession: true, autoRefreshToken: true }
        });
        /* v4.5.72 — 비밀번호 재설정 메일의 링크로 들어오면 PASSWORD_RECOVERY 가 온다.
           그때만 새 비밀번호 입력창을 띄운다(평소 로그인·세션에는 영향 없음). */
        try {
          this.sb.auth.onAuthStateChange(function (event) {
            if (event !== 'PASSWORD_RECOVERY') return;
            Backend.recoveryPending = true;
            if (ui && ui.ready) { try { openRecoveryModal(); } catch (e) {} }
          });
        } catch (e) { console.warn('[쿠지킹] 인증 이벤트 구독 실패', e); }
        var probe = await this.probeWithRetry();
        if (probe.error) throw probe.error;
        this.mode = 'supabase';
        this.subscribe();
        return 'supabase';
      } catch (e) {
        console.warn('[쿠지킹] Supabase 연결에 실패해 데모 모드로 실행합니다.', e);
        this.mode = 'local';
        this.justFellBack = true;
        this.fallbackDetail = (e && (e.message || e.error_description || e.details)) || String(e || '');
        this.fallbackReason = this.classify(e);
        return 'local';
      }
    },

    /* v4.3.7 — 판 목록 읽기
       진행 중(open)인 판의 seed 는 서버가 내려 주지 않는다(관리자 포함). 공개 조회는
       public_boards 뷰를 쓴다 — 판이 closed 로 끝난 뒤에만 seed 가 채워진다.
       보안 SQL 을 아직 실행하지 않은 DB 에서는 뷰가 없으므로 기존 boards 조회로
       안전하게 돌아가고, seed 컬럼 권한만 막힌 상태에서도 seed 를 뺀 컬럼으로 읽는다. */
    async loadBoardRows() {
      var sb = this.sb;
      var opts = { ascending: false };
      var viewRes = await sb.from('public_boards').select('*').order('created_at', opts);
      if (!viewRes.error) return viewRes;
      var boardsRes = await sb.from('boards').select('*').order('created_at', opts);
      if (!boardsRes.error) return boardsRes;
      var safeRes = await sb.from('boards')
        .select('id,title,category,cover,price,ticket_count,tiers,last_one_label,last_one_image,last_one_desc,last_one_winner_id,last_one_winner_name,last_one_won_at,manual,status,seed_hash,created_at,sealed_at')
        .order('created_at', opts);
      if (!safeRes.error) return safeRes;
      throw viewRes.error;
    },

    /* ---------- 공통 ---------- */
    async refreshData() {
      if (this.mode === 'local') { buildLocalViews(); return; }
      var sb = this.sb;

      var sess = await sb.auth.getSession();
      var session = sess && sess.data ? sess.data.session : null;
      var myId = session && session.user ? session.user.id : null;

      /* v4.4.7 — 서버 왕복을 한 번에 모아 보낸다.
         예전에는 판 → 번호 → 굿즈 → 설정 → 프로필 → 쿠폰 → 뽑기 → 배송…
         순서로 10~11번을 차례로 기다려 첫 화면·새로고침이 2~3초씩 걸렸습니다.
         (화면에 보이는 결과는 같습니다) */
      var boardsP = (async function () {
        var boardsRes = await Backend.loadBoardRows();
        var boards = (boardsRes.data || []).map(function (b) {
          var tiers = Array.isArray(b.tiers) ? b.tiers : [];
          return {
            id: b.id, title: b.title, category: b.category || '자체 스페셜',
            price: b.price, tickets: b.ticket_count, tiers: tiers,
            lastOneLabel: b.last_one_label, status: b.status, cover: b.cover || '',
            lastOneImage: b.last_one_image || '', lastOneDesc: b.last_one_desc || '', manual: b.manual || null,
            lineupImage: (b.manual && b.manual.image) || '',
            lastOneWinnerId: b.last_one_winner_id || '', lastOneWinnerName: b.last_one_winner_name || '',
            lastOneWonAt: b.last_one_won_at || '',
            seed: b.seed || '', seedHash: b.seed_hash,
            createdAt: b.created_at, sealedAt: b.sealed_at, opens: []
          };
        });

        if (boards.length) {
          /* v4.6.10 — 첫 화면은 '진행 중(open)' 판의 번호 내역만 읽는다.
             종료된 판은 ① 판매 수만 헤더 카운트로 세고 ② 번호별 내역은 화면에서 필요할 때
             한 번만 읽어 캐시한다(ensureClosedSold). 화면에 보이는 결과는 같다. */
          var openIds = [], countIds = [];
          boards.forEach(function (b) {
            var cached = closedSoldRowsFor(b);
            if (cached) { applySoldRows(b, cached); return; }
            if (b.status === 'open') { openIds.push(b.id); return; }
            if (isHiddenBoard(b) || isPreparingBoard(b)) return;
            var known = closedSoldCountFor(b);
            if (typeof known === 'number') {
              b.soldCount = known;
              b.opensComplete = false;
              return;
            }
            countIds.push(b.id);
          });
          var jobs = [];
          if (openIds.length) jobs.push(loadSoldRowsInto(openIds, boards));
          if (countIds.length) jobs.push(loadSoldCounts(countIds, boards));
          jobs.push(attachRecentClosedWins(boards));
          await Promise.all(jobs);
          /* v4.6.11 — 위 조회가 도는 동안 ensureClosedSold 가 내역을 채웠을 수 있다.
             처음 판 객체를 만들 때의 확인만으로는 그 경우를 놓쳐, 화면이 '불러오는 중'에
             머물렀다. 여기서 한 번 더 캐시를 확인해 붙인다. */
          boards.forEach(function (b) {
            if (b.opensComplete) return;
            var rows = closedSoldRowsFor(b);
            if (rows) applySoldRows(b, rows);
          });
        }
        return boards;
      })();

      var goodsP = (async function () {
        /* 굿즈샵 — 굿즈 목록은 공개 읽기(활성·품절 포함) */
        var goodsRes = await sb.from('goods_items')
          .select('id,name,points,stock,image_url,description,active,sort,created_at,updated_at')
          .order('sort', { ascending: true }).order('created_at', { ascending: true });
        if (goodsRes.error) {
          /* 굿즈 SQL을 아직 실행하지 않은 DB여도 사이트는 그대로 뜨게 한다 */
          if (!/PGRST205|Could not find the table|does not exist|schema cache/i.test(String(goodsRes.error.code || '') + ' ' + String(goodsRes.error.message || ''))) {
            console.warn('[goods] 굿즈 목록을 불러오지 못했습니다', goodsRes.error);
          }
          return [];
        }
        return (goodsRes.data || []).map(mapGoodsItem);
      })();

      var settingsP = (async function () {
        var setRes = await sb.from('app_settings').select('key,value').in('key', ['youtube_live_url', 'youtube_live_enabled', 'kakao_openchat_url', 'shipping_fee_notice', 'board_store_urls', 'board_events']);
        return (!setRes.error && setRes.data) ? setRes.data : [];
      })();

      /* 내 정보·뽑기권·보관함 — 로그인했을 때만, 역시 한꺼번에 */
      var mineP = (async function () {
        if (!myId) return null;
        var out = {};
        var profRes = await sb.from('profiles').select('*').eq('id', myId).single();
        var p = profRes.data || {};
        out.me = {
          id: myId, email: p.email || (session.user.email || ''), nickname: p.nickname || '쿠지팬',
          phone: p.phone || '', points: p.points || 0, isAdmin: !!p.is_admin,
          createdAt: p.created_at,
          /* v4.6.15 — 내 아바타 (SQL 적용 전이면 undefined → null 로 데모 해시 배정) */
          avatarId: p.avatar_id || null,
          /* v4.4.52 — 기본 배송지 (SQL 적용 전이면 undefined → '' 로 안전) */
          shipRecipient: p.ship_recipient || '', shipPhone: p.ship_phone || '',
          shipPostcode: p.ship_postcode || '', shipAddress: p.ship_address || '',
          shipDetail: p.ship_detail || '', shipMemo: p.ship_memo || '',
          shipUpdatedAt: p.ship_updated_at || ''
        };
        var rest = await Promise.all([
          sb.from('coupons').select('*').eq('user_id', myId).order('granted_at', { ascending: false }),
          sb.from('draws').select('*').eq('user_id', myId).order('created_at', { ascending: false }),
          sb.from('purchase_claims').select('*').eq('user_id', myId).order('created_at', { ascending: false }),
          sb.from('deliveries').select('*').eq('user_id', myId).order('requested_at', { ascending: false }),
          sb.from('goods_orders').select('*').eq('user_id', myId).order('created_at', { ascending: false }),
          /* v4.4.47 — 포인트 적립·사용 내역 (SQL 실행 전에는 테이블이 없어 error 로 온다) */
          sb.from('point_logs').select('id,user_id,delta,before_points,after_points,kind,reason,actor_id,created_at')
            .eq('user_id', myId).order('created_at', { ascending: false }).limit(200),
          /* v4.5.67 — 받은 쪽지. 운영자 SQL(member_notes)을 아직 실행하지 않은 DB 에서는 error 로 오고,
             화면은 쪽지함만 '준비 중'으로 비우고 나머지는 그대로 뜬다. */
          sb.from('member_notes').select('id,title,body,is_read,read_at,created_at,sender_label')
            .eq('user_id', myId).order('created_at', { ascending: false }).limit(200)
        ]);
        var cRes = rest[0], dRes = rest[1], clRes = rest[2], dlRes = rest[3], goRes = rest[4], plRes = rest[5], nRes = rest[6];
        out.myNotesError = nRes.error ? String((nRes.error && (nRes.error.code || nRes.error.message)) || 'error') : '';
        out.myNotes = nRes.error ? [] : (nRes.data || []).map(mapNote);
        out.myCoupons = (cRes.data || []).map(function (c) {
          return { id: c.id, userId: c.user_id, boardId: c.board_id, kind: c.kind, label: c.label, note: c.note, grantedAt: c.granted_at, usedAt: c.used_at, usedDrawId: c.used_draw_id, clearedAt: c.user_cleared_at || '' };
        });
        out.myDraws = (dRes.data || []).map(function (d) {
          return { id: d.id, boardId: d.board_id, n: d.n, userId: d.user_id, grade: d.grade, tierLabel: d.tier_label, points: d.points, itemStatus: d.item_status, source: d.source, at: d.created_at, last: d.is_last, lastOne: !!d.is_last_one };
        });
        out.myClaims = (clRes.data || []).map(mapClaim);
        out.myDeliveries = (dlRes.data || []).map(mapDelivery);
        out.myGoodsOrders = goRes.error ? [] : (goRes.data || []).map(mapGoodsOrder);
        out.pointLogsError = plRes.error ? String((plRes.error && (plRes.error.code || plRes.error.message)) || 'error') : '';
        out.myPointLogs = plRes.error ? null : (plRes.data || []).map(function (l) {
          return {
            id: l.id, delta: Number(l.delta) || 0, beforePoints: l.before_points, afterPoints: l.after_points,
            kind: l.kind || 'etc', reason: l.reason || '', at: l.created_at
          };
        });
        return out;
      })();

      var all = await Promise.all([boardsP, goodsP, settingsP, mineP]);
      var boards = all[0], goodsItems = all[1], settingsRows = all[2], mine = all[3];

      state.boards = boards;
      state.loadError = '';
      if (Array.isArray(state.boards)) state.boards.forEach(scrubPointCopy);
      state.goodsItems = goodsItems;

      if (settingsRows && settingsRows.length) {
        var settingsMap = {};
        settingsRows.forEach(function (row) { settingsMap[row.key] = row.value; });
        if (typeof settingsMap.youtube_live_url === 'string') state.settings.youtubeLiveUrl = settingsMap.youtube_live_url;
        if (typeof settingsMap.youtube_live_enabled === 'string') {
          state.settings.youtubeLiveEnabled = !/^(false|0|off|no)$/i.test(settingsMap.youtube_live_enabled.trim());
        }
        if (typeof settingsMap.kakao_openchat_url === 'string' && settingsMap.kakao_openchat_url.trim()) state.settings.kakaoOpenchatUrl = settingsMap.kakao_openchat_url;
        if (typeof settingsMap.shipping_fee_notice === 'string') state.settings.shippingFeeNotice = settingsMap.shipping_fee_notice;
        /* 판별 스토어 링크 맵 {"board_id": "https://..."} — 값이 깨져 있어도 사이트는 그대로 뜬다 */
        if (typeof settingsMap.board_store_urls === 'string' && settingsMap.board_store_urls.trim()) {
          try {
            var storeMap = JSON.parse(settingsMap.board_store_urls);
            if (storeMap && typeof storeMap === 'object' && !Array.isArray(storeMap)) state.settings.boardStoreUrls = storeMap;
          } catch (e) { console.warn('[settings] board_store_urls 파싱 실패', e); }
        }
        if (typeof settingsMap.board_events === 'string' && settingsMap.board_events.trim()) {
          try {
            var eventMap = JSON.parse(settingsMap.board_events);
            if (eventMap && typeof eventMap === 'object' && !Array.isArray(eventMap)) state.settings.boardEvents = eventMap;
          } catch (e) { console.warn('[settings] board_events 파싱 실패', e); }
        }
      }

      if (mine) {
        state.me = mine.me;
        if (myId) Backend.refreshMergeProbe().catch(function () {});
        state.myCoupons = mine.myCoupons;
        state.myDraws = mine.myDraws;
        state.myClaims = mine.myClaims;
        state.myDeliveries = mine.myDeliveries;
        state.myGoodsOrders = mine.myGoodsOrders;
        state.myPointLogs = mine.myPointLogs;
        state.pointLogsError = mine.pointLogsError || '';
        state.myNotes = mine.myNotes || [];
        state.myNotesError = mine.myNotesError || '';
        state.coupons = state.myCoupons;
        state.draws = state.myDraws;
        state.claims = state.myClaims;
        state.deliveries = state.myDeliveries;
        pruneCouponPending();
      } else {
        state.me = null;
        state.myCoupons = []; state.myDraws = []; state.myClaims = []; state.myDeliveries = []; state.myGoodsOrders = [];
        state.myPointLogs = []; state.pointLogsError = '';
        state.myNotes = []; state.myNotesError = '';
        state.coupons = []; state.draws = []; state.claims = []; state.deliveries = [];
      }
    },

    /* =========================================================
       v4.5.67 — 운영자 → 회원 쪽지 (public.member_notes)
       · 회원: 내 쪽지 읽기 · 읽음 처리(is_read/read_at 두 칸만 바뀜)
       · 관리자: 전체 조회 · 발송 · 삭제 (RLS 가 is_admin() 로 막아 준다)
       · 표가 없거나 권한이 없으면 throw 하지 않고 error 문자열로 돌려준다
         (쪽지함만 '준비 중'으로 비고 사이트는 그대로 동작)
       ========================================================= */
    async loadAdminNotes() {
      if (this.mode !== 'supabase') {
        state.adminNotes = []; state.adminNotesLoaded = true; state.adminNotesError = '';
        return;
      }
      var sb = this.sb;
      state.adminNotesLoaded = false;
      var cols = 'id,user_id,title,body,is_read,read_at,created_at,sender_label';
      var res = await sb.from('member_notes')
        .select(cols + ',profiles:user_id(nickname,email,phone)')
        .order('created_at', { ascending: false }).limit(500);
      if (res.error) {
        /* 외래키 조인을 못 읽는 DB에서도 목록이 비지 않게 한 번 더 (회원 이름은 아래에서 채움) */
        res = await sb.from('member_notes')
          .select(cols).order('created_at', { ascending: false }).limit(500);
      }
      state.adminNotesError = res.error ? String((res.error && (res.error.code || res.error.message)) || 'error') : '';
      state.adminNotes = res.error ? [] : (res.data || []).map(function (n) {
        var row = mapNote(n);
        row.userId = n.user_id;
        row.nickname = n.profiles ? (n.profiles.nickname || '') : '';
        row.email = n.profiles ? (n.profiles.email || '') : '';
        row.phone = n.profiles ? (n.profiles.phone || '') : '';
        return row;
      });
      state.adminNotesLoaded = true;
    },

    async sendMemberNotes(userIds, title, body) {
      if (this.mode !== 'supabase') throw new Error('서버에 연결되어 있지 않아 쪽지를 보낼 수 없어요.');
      var ids = (userIds || []).filter(Boolean);
      if (!ids.length) throw new Error('받는 회원을 골라 주세요.');
      var rows = ids.map(function (uid) {
        return { user_id: uid, title: title, body: body, sender_label: '운영자' };
      });
      var res = await this.sb.from('member_notes').insert(rows).select('id');
      if (res.error) throw res.error;
      return (res.data || []).length || ids.length;
    },

    async deleteMemberNote(noteId) {
      if (this.mode !== 'supabase') throw new Error('서버에 연결되어 있지 않아요.');
      var res = await this.sb.from('member_notes').delete().eq('id', noteId);
      if (res.error) throw res.error;
    },

    async markNoteRead(noteId) {
      if (this.mode !== 'supabase' || !noteId) return;
      var res = await this.sb.from('member_notes')
        .update({ is_read: true, read_at: nowISO() })
        .eq('id', noteId).select('id');
      if (res.error) throw res.error;
    },

    /* v4.6.8 — 관리자 창 진입 렉 개선: 서로 기다릴 필요가 없는 조회들을 동시에(Promise.all) 보낸다.
       · 결과로 다음 조회를 만드는 것만 한 줄로 잇는다 —
         배송(deliveries) → 합배송 상품(loadAdminBatchDraws),
         교환코드(exchange_codes) → 코드 사용 회원(loadAdminCodeUsers).
       · 회원 목록(admin_members → 실패 시 테이블 직접 조회)은 오류를 그대로 위로 올려(기존과 동일)
         화면이 '불러오지 못했어요' 안내를 띄우게 한다.
       · 나머지 조회는 각자 try/catch 로 실패를 흡수해(기존과 동일) 한 곳이 실패해도 화면 전체가 멈추지 않는다.
       · 받아오는 데이터·화면·DB 구조는 그대로다(전부 읽기 전용 SELECT). */
    async loadAdmin() {
      if (this.mode === 'local') {
        buildLocalViews();
        return;
      }
      var sb = this.sb;
      var self = this;
      state.adminLoaded = false;
      state.adminError = null;
      /* v4.4.53 — 관리자 데이터를 새로 받으면 포인트 상세도 다음에 한 번 더 읽는다 */
      state.adminPcDetailLoaded = false;

      /* ① 회원 목록 — admin_members RPC, 없거나 실패하면 테이블 직접 조회로 대체
         (profiles·coupons 모두 is_admin() RLS 로 관리자는 전체를 읽을 수 있습니다) */
      var membersTask = (async function () {
        var mRes = await sb.rpc('admin_members', { p_search: ui.memberQuery || '' });
        if (mRes.error) {
          console.warn('[admin] admin_members RPC 실패 → 테이블 직접 조회로 대체', mRes.error);
          mRes = await self.loadAdminMembersFromTables();
        }
        return mRes;
      })();

      /* ② 구매확인 요청 — v4.3.1 구매확인 요청 UI는 없어졌지만, 기존 DB 테이블(purchase_claims) 조회에서
         오류가 나 관리자 화면이 멈추지 않도록 안전하게 유지한다 (결과는 화면에 쓰지 않는다). */
      var claimsTask = (async function () {
        try {
          var cRes = await sb.from('purchase_claims')
            .select('*, profiles:user_id(nickname,phone)')
            .order('created_at', { ascending: false }).limit(200);
          state.adminClaims = (cRes.error ? [] : (cRes.data || [])).map(function (c) {
            var row = mapClaim(c);
            row.nickname = c.profiles ? c.profiles.nickname : '';
            row.phone = c.profiles ? c.profiles.phone : '';
            return row;
          });
        } catch (eClaim) {
          state.adminClaims = [];
        }
      })();

      /* ③ 배송 · 출고 → v4.4.22 합배송 한 건에 묶인 상품 정보까지 (배송 목록이 있어야 읽는다) */
      var deliveriesTask = (async function () {
        var dRes = await sb.from('deliveries')
          .select('*, profiles:user_id(nickname,phone)')
          .order('requested_at', { ascending: false }).limit(200);
        state.adminDeliveries = (dRes.data || []).map(function (d) {
          var row = mapDelivery(d);
          row.nickname = d.profiles ? d.profiles.nickname : '';
          row.phone = d.profiles ? d.profiles.phone : '';
          return row;
        });
        await self.loadAdminBatchDraws();
      })();

      /* ④ 💎 포인트 전환(인형 미출고) 내역
         실물 상품에 당첨됐지만 회원이 '포인트 전환'을 누른 건은 인형이 출고되지 않는다.
         draws RLS 는 관리자에게 전체 조회를 허용하므로(draws_select · draws_admin),
         item_status = '포인트전환' 만 최근 300건까지 읽어 회원 정보와 함께 담아 둔다.
         조회가 실패해도 배송·출고 화면 전체가 멈추지 않게 이 자리만 빈 목록으로 둔다. */
      var pointConvertTask = (async function () {
        try {
          var pcRes = await sb.from('draws')
            .select('id,user_id,board_id,n,grade,tier_label,points,item_status,created_at,profiles:user_id(nickname,phone,email)')
            .eq('item_status', '포인트전환')
            .order('created_at', { ascending: false }).limit(300);
          /* email 컬럼을 읽지 못하는 예전 DB에서도 목록이 비지 않게 한 번 더 */
          if (pcRes.error) {
            pcRes = await sb.from('draws')
              .select('id,user_id,board_id,n,grade,tier_label,points,item_status,created_at,profiles:user_id(nickname,phone)')
              .eq('item_status', '포인트전환')
              .order('created_at', { ascending: false }).limit(300);
          }
          if (pcRes.error) {
            console.warn('[admin] 포인트 전환 내역을 불러오지 못했습니다', pcRes.error);
            state.adminPointConverts = [];
          } else {
            state.adminPointConverts = (pcRes.data || []).map(function (r) {
              return {
                id: r.id, userId: r.user_id, boardId: r.board_id, n: r.n,
                grade: r.grade, tierLabel: r.tier_label || '', points: Number(r.points) || 0,
                at: r.created_at,
                nickname: r.profiles ? (r.profiles.nickname || '') : '',
                phone: r.profiles ? (r.profiles.phone || '') : '',
                email: r.profiles ? (r.profiles.email || '') : ''
              };
            });
          }
        } catch (ePointConvert) {
          console.warn('[admin] 포인트 전환 내역 조회 실패', ePointConvert);
          state.adminPointConverts = [];
        }
      })();

      /* ⑤ 굿즈샵 주문 */
      var goodsTask = (async function () {
        var goRes = await sb.from('goods_orders')
          .select('*, profiles:user_id(nickname,phone)')
          .order('created_at', { ascending: false }).limit(300);
        state.adminGoodsOrders = goRes.error ? [] : (goRes.data || []).map(mapGoodsOrder);
      })();

      /* ⑥ 교환 코드 → 코드를 사용한 회원 정보(loadAdminCodeUsers)
         v4.4.53 — 누가 썼는지: used_by 컬럼까지 함께 읽는다.
         qty·used_by 컬럼이 아직 없는 DB(마이그레이션 전)에서도 코드 목록이 사라지지 않도록
         컬럼을 하나씩 줄여 가며 다시 시도한다. */
      var codesTask = (async function () {
        var codeRes = await sb.from('exchange_codes').select('code,board_id,created_at,used_at,used_n,qty,used_by').order('created_at', { ascending: false }).limit(500);
        if (codeRes.error) {
          codeRes = await sb.from('exchange_codes').select('code,board_id,created_at,used_at,used_n,qty').order('created_at', { ascending: false }).limit(500);
        }
        if (codeRes.error) {
          codeRes = await sb.from('exchange_codes').select('code,board_id,created_at,used_at,used_n').order('created_at', { ascending: false }).limit(500);
        }
        if (!codeRes.error) {
          state.codes = (codeRes.data || []).map(function (c) {
            return { code: c.code, boardId: c.board_id, createdAt: c.created_at, usedAt: c.used_at, usedN: c.used_n, qty: Number(c.qty) || 1, usedBy: c.used_by || null, demo: false };
          });
        }
        await self.loadAdminCodeUsers();
      })();

      /* ⑦ v4.4.53 — 회원별 '사용 완료' 쿠폰 수 */
      var couponUsedTask = (async function () {
        await self.loadAdminCouponUsed();
      })();

      /* ⑤-2 v4.6.18 — 아직 배송 신청 안 한 '보관중' 실물 상품 (관리자 확인용)
         draws RLS 는 관리자에게 전체 조회를 허용한다. P상(포인트)은 실물이 아니라 빼고,
         item_status = '보관중' 인 행만 최근 500건까지 읽어 회원 정보와 함께 담아 둔다.
         조회가 실패해도 배송·출고 화면 전체가 멈추지 않게 이 자리만 빈 목록으로 둔다. */
      var holdingTask = (async function () {
        try {
          var hoRes = await sb.from('draws')
            .select('id,user_id,board_id,n,grade,tier_label,points,item_status,created_at,profiles:user_id(nickname,phone)')
            .eq('item_status', '보관중')
            .order('created_at', { ascending: false }).limit(500);
          if (hoRes.error) {
            console.warn('[admin] 미신청 보관중 상품을 불러오지 못했습니다', hoRes.error);
            state.adminHoldingDraws = [];
          } else {
            state.adminHoldingDraws = (hoRes.data || []).map(mapHoldingDraw).filter(function (d) {
              return !isPointPrize(d);
            });
          }
        } catch (eHolding) {
          console.warn('[admin] 미신청 보관중 상품 조회 실패', eHolding);
          state.adminHoldingDraws = [];
        }
      })();

      /* allSettled 대신 같은 뜻의 작은 래퍼(예전 브라우저에서도 동작) */
      var settled = await Promise.all([membersTask, claimsTask, deliveriesTask, pointConvertTask,
        goodsTask, codesTask, couponUsedTask, holdingTask].map(function (p) {
          return Promise.resolve(p).then(function (v) { return { ok: true, value: v }; },
            function (e) { return { ok: false, reason: e }; });
        }));

      /* 회원 목록 — 기존과 같은 자리에서 같은 모양으로 담는다 */
      if (settled[0].ok) {
        var mRes = settled[0].value;
        state.adminError = mRes.error ? errMsg(mRes.error) : null;
        state.adminMembers = (mRes.data || []).map(function (m) {
          return { id: m.id, nickname: m.nickname, email: m.email, phone: m.phone, points: m.points, isAdmin: m.is_admin, createdAt: m.created_at, couponCount: m.coupons, drawCount: m.draws };
        });
      } else {
        /* 기존과 같이 관리자 화면이 '회원 목록을 불러오지 못했어요' 안내를 띄우게 오류를 올린다 */
        state.adminError = errMsg(settled[0].reason);
        state.adminMembers = [];
        state.adminLoaded = true;
        throw settled[0].reason;
      }

      /* v4.6.8 — 동시에 읽으면 코드 사용 회원 조회가 회원 목록보다 먼저 끝날 수 있어,
         loadAdminCodeUsers 의 보조 채움(회원 목록에서 이름 채우기)이 비어 있을 수 있다.
         회원 목록이 준비된 지금 같은 규칙으로 한 번 더 채워 병렬화 전과 화면을 같게 만든다. */
      if (!state.adminCodeUsers) state.adminCodeUsers = {};
      (state.codes || []).forEach(function (c) {
        var uid = String(c.usedBy == null ? '' : c.usedBy);
        if (!uid || state.adminCodeUsers[uid]) return;
        var hit = (state.adminMembers || []).filter(function (m) { return String(m.id) === uid; })[0];
        if (hit) state.adminCodeUsers[uid] = { nickname: hit.nickname || '', email: hit.email || '', phone: hit.phone || '' };
      });

      state.adminLoaded = true;
      /* 회원 목록 말고 다른 조회가 통째로 실패했으면 기존처럼 화면에 알린다(이미 받은 자료는 그대로 보여 준다) */
      for (var si = 1; si < settled.length; si++) {
        if (!settled[si].ok) throw settled[si].reason;
      }
    },

    /* v4.5.24 — 💳 카드결제·쿠폰 창의 자료.
       kj_payments(결제 1건 = 1행) 는 is_admin() RLS 로 관리자가 전체를 읽을 수 있고,
       그 결제로 지급된 뽑기권은 coupons.note 가 "카드결제 {paymentId} · N장" 이라
       note 에서 paymentId 를 뽑아 결제 건과 짝지운다. (읽기 전용)
       관리자 탭을 처음 열 때 · 새로고침을 누를 때만 읽는다. */
    /* v4.5.42 — 💳 카드결제·쿠폰: 모든 관리자가 건수·장수·발급/사용 내역을 볼 수 있고, 금액(수익)만 대표자 전용 */
    async loadAdminCardPayments() {
      var sb = this.sb;
      var pRes = await sb.from('kj_payments').select('*').order('created_at', { ascending: false }).limit(300);
      if (pRes.error) throw pRes.error;
      var rows = (pRes.data || []).map(function (p) {
        return {
          paymentId: p.payment_id, kind: p.kind, userId: p.user_id, boardId: p.board_id,
          qty: Number(p.qty) || 0, amount: Number(p.amount) || 0, pointsUsed: Number(p.points_used) || 0,
          coupons: Number(p.coupons) || 0, pg: p.pg_provider || '', status: p.status || '',
          at: p.created_at, drawIds: p.draw_ids || null, deliveryId: p.delivery_id || null
        };
      });

      /* v4.5.33 — 스마트스토어 교환코드 발급분(exchange_codes).
         스마트스토어 주문은 카드결제(coupons)가 아니라 교환 코드로 들어오므로,
         오늘 얼마나치 코드가 나갔는지는 이 표로만 알 수 있다.
         qty 컬럼이 없는 예전 DB 에서도 목록이 사라지지 않도록 컬럼을 줄여 가며 다시 읽는다. */
      var codeRows = [];
      var codeErr = '';
      var eRes = await sb.from('exchange_codes')
        .select('code,board_id,created_at,used_at,used_n,qty,used_by')
        .order('created_at', { ascending: false }).limit(1000);
      if (eRes.error) {
        eRes = await sb.from('exchange_codes')
          .select('code,board_id,created_at,used_at,used_n,qty')
          .order('created_at', { ascending: false }).limit(1000);
      }
      if (eRes.error) {
        eRes = await sb.from('exchange_codes')
          .select('code,board_id,created_at,used_at,used_n')
          .order('created_at', { ascending: false }).limit(1000);
      }
      if (eRes.error) {
        codeErr = '교환코드 발급 내역을 읽지 못했어요 — ' + (eRes.error.message || '권한을 확인해 주세요.');
      } else {
        codeRows = (eRes.data || []).map(function (c) {
          return {
            code: c.code, boardId: c.board_id || null, at: c.created_at,
            usedAt: c.used_at || null, usedN: Number(c.used_n) || 0,
            qty: Math.max(1, Number(c.qty) || 1), userId: c.used_by || null
          };
        });
      }

      /* 회원(닉네임·이메일) — 결제한 회원 + 코드를 사용한 회원의 id 를 50개씩 끊어 읽는다 */
      var people = {};
      var uids = [];
      var pushUid = function (id) { if (id && uids.indexOf(id) === -1) uids.push(id); };
      rows.forEach(function (r) { pushUid(r.userId); });
      codeRows.forEach(function (c) { pushUid(c.userId); });
      for (var i = 0; i < uids.length; i += 50) {
        var part = uids.slice(i, i + 50);
        var uRes = await sb.from('profiles').select('id,nickname,email').in('id', part);
        (uRes.error ? [] : (uRes.data || [])).forEach(function (u) {
          people[u.id] = { nickname: u.nickname || '', email: u.email || '' };
        });
      }

      /* 판 제목·가격 — 이미 불러 둔 판은 그 값을 쓰고, 없을 때만 읽는다.
         교환코드 금액은 '코드 장수 × 그 판의 가격'으로 계산하므로 price 도 함께 담는다. */
      var boardInfo = {};
      var missing = [];
      var pushBoard = function (id) {
        if (id && !getBoard(id) && missing.indexOf(id) === -1) missing.push(id);
      };
      rows.forEach(function (r) { pushBoard(r.boardId); });
      codeRows.forEach(function (c) { pushBoard(c.boardId); });
      if (missing.length) {
        var bRes = await sb.from('boards').select('id,title,price').in('id', missing);
        (bRes.error ? [] : (bRes.data || [])).forEach(function (b) {
          boardInfo[b.id] = { title: b.title || '', price: Number(b.price) || 0 };
        });
      }

      /* 카드결제로 발급된 뽑기권 — note 에 paymentId 가 들어 있다
         v4.5.84 — 예전 DB 함수가 남긴 'portone:<paymentId>' 메모도 함께 읽는다(관리자 화면 발급 장수·회수 장수 일치) */
      var cRes = await sb.from('coupons')
        .select('id,user_id,board_id,note,granted_at,used_at,used_draw_id')
        .or('note.ilike.카드결제*,note.ilike.portone:*')
        .order('granted_at', { ascending: false }).limit(1000);
      if (cRes.error) {
        cRes = await sb.from('coupons')
          .select('id,user_id,board_id,note,granted_at,used_at,used_draw_id')
          .ilike('note', '카드결제%')
          .order('granted_at', { ascending: false }).limit(1000);
      }
      var coups = (cRes.error ? [] : (cRes.data || [])).map(function (c) {
        var note = String(c.note || '');
        var m = /카드결제\s+(\S+)/.exec(note) || /(?:^|\s)portone:(\S+)/.exec(note);
        return {
          id: c.id, paymentId: m ? m[1] : '', userId: c.user_id, boardId: c.board_id,
          grantedAt: c.granted_at, usedAt: c.used_at, usedDrawId: c.used_draw_id || null
        };
      }).filter(function (c) { return !!c.paymentId; });

      state.adminCardPayments = rows;
      state.adminCardPayCoupons = coups;
      state.adminCardPayPeople = people;
      state.adminCardPayBoards = boardInfo;
      state.adminCardPayCodes = codeRows;
      state.adminCardPayCodeError = codeErr;
      state.adminCardPayCodesCapped = !codeErr && codeRows.length >= 1000;
      state.adminCardPayLoaded = true;
      state.adminCardPayError = cRes.error ? '쿠폰 목록을 읽지 못했어요 — 발급 장수를 표시할 수 없습니다.' : '';
      state.adminCardPayAt = nowISO();
      return rows;
    },

    /* v4.4.53 — 회원별 '포인트가 어떻게 지급됐나' 상세.
       [1] point_logs 가 있으면 그대로 읽어 전환 시각·실제 적립 P 를 맞추고 전체 내역을 회원별로 보여 준다.
       [2] point_logs 가 없는 DB(404)라면 조용히 건너뛰고, draws(item_status='포인트지급') 로 P상 적립을 대신 보여 준다.
       관리자 탭을 처음 열 때 한 번만 읽는다(읽기 전용 · 실패해도 화면은 그대로). */
    async loadAdminPointDetail() {
      var sb = this.sb;
      try {
        var res = await sb.from('point_logs')
          .select('id,user_id,ref_id,delta,before_points,after_points,kind,reason,actor_id,created_at')
          .order('created_at', { ascending: false }).limit(1000);
        if (!res.error && res.data) {
          state.adminPointLogs = res.data;
          var byRef = {};
          res.data.forEach(function (l) {
            if (String(l.kind) === 'convert' && l.ref_id) byRef[l.ref_id] = l;
          });
          (state.adminPointConverts || []).forEach(function (r) {
            var hit = byRef[r.id];
            if (!hit) return;
            r.convertedAt = hit.created_at;
            if (Number(hit.delta)) r.points = Number(hit.delta);
          });
        } else {
          state.adminPointLogs = null;
          if (res.error) console.warn('[admin] point_logs 없음 → draws 기준으로 표시', res.error);
        }
      } catch (ePointLogs) {
        state.adminPointLogs = null;
      }
      /* P상 적립 — point_logs 가 없을 때의 대체 내역이자, 있어도 적립 이력을 함께 보여 주는 보조 자료 */
      try {
        var gRes = await sb.from('draws')
          .select('id,user_id,board_id,n,grade,tier_label,points,created_at')
          .eq('item_status', '포인트지급')
          .order('created_at', { ascending: false }).limit(1000);
        state.adminPointGains = gRes.error ? [] : (gRes.data || []).map(function (d) {
          return { id: d.id, userId: d.user_id, boardId: d.board_id, n: d.n, grade: d.grade, tierLabel: d.tier_label, points: Number(d.points) || 0, at: d.created_at };
        });
      } catch (ePointGains) {
        state.adminPointGains = [];
      }
      state.adminPcDetailLoaded = true;
    },

    /* v4.4.53 — 교환 코드를 사용한 회원(used_by)의 닉네임·연락처.
       exchange_codes.used_by → profiles(id) 를 100명씩 나눠 한 번에 읽어 id → 회원 맵으로 담아 둔다.
       조회가 막히면 이미 불러 둔 회원 목록(adminMembers)으로, 그것도 없으면 UUID 앞 8자리로 표시한다.
       읽기 전용 · 실패해도 코드 목록은 그대로 뜬다. */
    async loadAdminCodeUsers() {
      state.adminCodeUsers = {};
      var ids = [];
      (state.codes || []).forEach(function (c) {
        var id = String(c.usedBy == null ? '' : c.usedBy);
        if (id && ids.indexOf(id) === -1) ids.push(id);
      });
      if (!ids.length) return;
      var sb = this.sb;
      for (var i = 0; i < ids.length; i += 100) {
        var part = ids.slice(i, i + 100);
        try {
          var res = await sb.from('profiles').select('id,nickname,email,phone').in('id', part);
          if (res.error) {
            console.warn('[admin] 코드 사용자 정보를 불러오지 못했습니다', res.error);
            break;
          }
          (res.data || []).forEach(function (p) {
            state.adminCodeUsers[p.id] = { nickname: p.nickname || '', email: p.email || '', phone: p.phone || '' };
          });
        } catch (eCodeUser) {
          console.warn('[admin] 코드 사용자 조회 실패', eCodeUser);
          break;
        }
      }
      /* 보조 — 위 조회에서 빠진 회원은 회원 목록에서 채운다 */
      (state.adminMembers || []).forEach(function (m) {
        var id = String(m.id == null ? '' : m.id);
        if (id && ids.indexOf(id) !== -1 && !state.adminCodeUsers[id]) {
          state.adminCodeUsers[id] = { nickname: m.nickname || '', email: m.email || '', phone: m.phone || '' };
        }
      });
    },

    /* v4.4.53 — 회원별 '사용 완료' 쿠폰 수 (회원 · 쿠폰 관리 표의 쿠폰 칸에 함께 표시) */
    async loadAdminCouponUsed() {
      state.adminCouponUsed = {};
      try {
        /* v4.6.1 — 1,000행 제한에 잘리지 않게 끝까지 페이지로 읽는다 */
        var sbCouponUsed = this.sb;
        var res = await selectAllRows(function () {
          return sbCouponUsed.from('coupons').select('user_id')
            .not('used_at', 'is', null).order('id', { ascending: true });
        });
        if (res.error) {
          console.warn('[admin] 사용 완료 쿠폰 수를 불러오지 못했습니다', res.error);
          return;
        }
        (res.data || []).forEach(function (c) {
          state.adminCouponUsed[c.user_id] = (state.adminCouponUsed[c.user_id] || 0) + 1;
        });
      } catch (eCouponUsed) {
        console.warn('[admin] 사용 완료 쿠폰 조회 실패', eCouponUsed);
      }
    },

    /* v4.4.22 — 관리자 '배송 · 출고' 합배송 표시용 상품 정보
       배송 기록에는 대표 1건 + item_label('[합배송 N건] ○○ 외 N-1건')만 남는다.
       관리자 refreshData 는 본인 draws 만 읽으므로(다른 회원 상품은 없음),
       배송 기록의 batch_draw_ids 를 모아 draws 테이블에서 한 번에 읽어 온다.
       읽기 전용 · 실패해도 배송 화면은 그대로 뜨고, 그 자리만 안내 문구로 바뀐다. */
    async loadAdminBatchDraws() {
      state.adminBatchDraws = {};
      var ids = [];
      (state.adminDeliveries || []).forEach(function (d) {
        if (!d.batchDrawIds || d.batchDrawIds.length < 2) return;
        d.batchDrawIds.forEach(function (id) {
          id = String(id == null ? '' : id);
          if (id && ids.indexOf(id) === -1) ids.push(id);
        });
      });
      if (!ids.length) return;
      var map = {};
      var sb = this.sb;
      try {
        var res = await sb.from('draws').select('id,board_id,n,grade,tier_label').in('id', ids);
        if (res.error) {
          console.warn('[admin] 합배송 상품 목록을 불러오지 못했습니다', res.error);
        } else {
          (res.data || []).forEach(function (r) {
            map[r.id] = { id: r.id, boardId: r.board_id, n: r.n, grade: r.grade, tierLabel: r.tier_label };
          });
        }
      } catch (e) {
        /* 조회가 통째로 실패해도 관리자 화면 전체가 멈추지 않게 (목록 자리만 안내로 바뀜) */
        console.warn('[admin] 합배송 상품 조회 실패', e);
      }
      state.adminBatchDraws = map;
    },

    /* admin_members RPC 없이 회원 목록을 직접 만든다 (관리자 RLS 로 전체 조회). */
    async loadAdminMembersFromTables() {
      var sb = this.sb;
      /* v4.6.1 — Supabase 는 한 번에 1,000행까지만 돌려준다. limit(500)·limit(5000) 로는
         회원 목록이 잘리고, 특히 draws 가 1,000행에서 잘려 대부분 회원이 '뽑기 0회'로 보였다.
         selectAllRows 로 끝까지 읽는다(정렬 고정으로 페이지 사이 행이 밀리지 않게). */
      var pRes = await selectAllRows(function () {
        return sb.from('profiles')
          .select('id,nickname,email,phone,points,is_admin,created_at')
          .order('created_at', { ascending: false }).order('id', { ascending: true });
      });
      if (pRes.error) return { data: null, error: pRes.error };
      var cRes = await selectAllRows(function () {
        return sb.from('coupons').select('user_id').is('used_at', null).order('id', { ascending: true });
      });
      if (cRes.error) return { data: null, error: cRes.error };
      var dRes = await selectAllRows(function () {
        return sb.from('draws').select('user_id').order('id', { ascending: true });
      });
      var coupons = {}, draws = {};
      (cRes.data || []).forEach(function (r) { coupons[r.user_id] = (coupons[r.user_id] || 0) + 1; });
      ((dRes && dRes.data) || []).forEach(function (r) { draws[r.user_id] = (draws[r.user_id] || 0) + 1; });
      var q = (ui.memberQuery || '').toLowerCase();
      var digits = q.replace(/[^0-9]/g, '');
      var rows = (pRes.data || []).filter(function (p) {
        if (!q) return true;
        return (p.nickname || '').toLowerCase().indexOf(q) !== -1 ||
          (p.email || '').toLowerCase().indexOf(q) !== -1 ||
          (digits !== '' && String(p.phone || '').replace(/[^0-9]/g, '').indexOf(digits) !== -1);
      }).map(function (p) {
        return {
          id: p.id, email: p.email, nickname: p.nickname, phone: p.phone, points: p.points,
          is_admin: p.is_admin, created_at: p.created_at,
          coupons: coupons[p.id] || 0, draws: draws[p.id] || 0
        };
      });
      return { data: rows, error: null };
    },

    /* ---------- 인증 ---------- */
    async signUp(d) {
      /* 가입 도메인 제한은 화면과 서버 호출 양쪽에서 한 번 더 막는다 */
      if (!isAllowedSignupEmail(d && d.email)) throw new Error(SIGNUP_EMAIL_ERROR);
      if (this.mode === 'local') {
        var dup = state.users.some(function (u) { return u.email.toLowerCase() === d.email.toLowerCase(); });
        if (dup) throw new Error('이미 가입된 이메일입니다. 로그인해 주세요.');
        var user = {
          id: uid('u'), email: d.email, nickname: d.nickname, phone: d.phone,
          pwHash: await sha256Hex('kujiking:' + d.email + ':' + d.password),
          points: 0, createdAt: nowISO()
        };
        state.users.push(user);
        state.session = { userId: user.id, at: nowISO() };
        persist();
        buildLocalViews();
        return user;
      }
      /* v4.6.22 — 문자 인증을 마친 가입만 서버가 계정을 만든다.
         Supabase 'Confirm email' 을 켜지 않고, 검증 서버가 Admin API 로 email_confirm 계정을 만든 뒤
         브라우저는 같은 비밀번호로 바로 로그인한다. 문자 발송·확인·가입 확인은 모두 서버가 한다. */
      var apiBase = (typeof verifyApiBase === 'function') ? verifyApiBase() : '';
      if (!apiBase) throw new Error('지금은 회원가입을 할 수 없어요. 잠시 후 다시 시도해 주세요.');
      await verifyFetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: d.email, password: d.password, nickname: d.nickname,
          phone: d.phone, sms_token: d.smsToken || '', adult: true
        })
      }, 20000);
      var sign = await this.sb.auth.signInWithPassword({ email: d.email, password: d.password });
      if (sign.error) throw new Error('가입은 완료됐어요. 자동 로그인이 안 됐으니 로그인해 주세요.');
      await this.refreshData();
      return state.me;
    },

    async signIn(email, password) {
      if (this.mode === 'local') {
        var hash = await sha256Hex('kujiking:' + email + ':' + password);
        var user = state.users.filter(function (u) { return u.email.toLowerCase() === email.toLowerCase(); })[0];
        if (!user || user.pwHash !== hash) throw new Error('이메일 또는 비밀번호가 맞지 않습니다.');
        state.session = { userId: user.id, at: nowISO() };
        persist();
        buildLocalViews();
        return user;
      }
      var res = await this.sb.auth.signInWithPassword({ email: email, password: password });
      if (res.error) throw res.error;
      await this.refreshData();
      return state.me;
    },

    async signOut() {
      if (this.mode === 'local') {
        state.session = null;
        state.me = null;
        persist();
        buildLocalViews();
        return;
      }
      await this.sb.auth.signOut();
      await this.refreshData();
    },

    async resetPassword(email) {
      if (this.mode === 'local') throw new Error('데모 모드에서는 이메일 비밀번호 찾기를 지원하지 않아요.');
      var redirectTo = (typeof window !== 'undefined' && window.location && window.location.origin) ? (window.location.origin + '/') : 'https://kujiking.co.kr/';
      var res = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: redirectTo });
      if (res.error) throw res.error;
      return { ok: true };
    },

    /* v4.4.48 — 비밀번호 변경.
       v4.5.72 — 현재 비밀번호는 필수다. 현재 비밀번호로 다시 로그인(signInWithPassword)해
       본인 확인을 통과한 세션에서만 새 비밀번호로 바꾼다(auth.updateUser).
       현재 비밀번호 없이 바뀌는 예외 경로는 없다. */
    async changePassword(currentPw, newPw) {
      var user = me();
      if (!user) throw new Error('로그인이 필요합니다. 다시 로그인해 주세요.');
      var email = String(user.email || '');
      var current = String(currentPw == null ? '' : currentPw);
      if (!current) throw new Error('CURRENT_PASSWORD_REQUIRED');
      if (this.mode === 'local') {
        var hash = await sha256Hex('kujiking:' + email + ':' + current);
        var target = (state.users || []).filter(function (u) {
          return u.id === user.id || (u.email && String(u.email).toLowerCase() === email.toLowerCase());
        })[0];
        if (!target || target.pwHash !== hash) throw new Error('INVALID_CURRENT_PASSWORD');
        target.pwHash = await sha256Hex('kujiking:' + email + ':' + newPw);
        persist();
        return { ok: true, local: true };
      }
      /* 본인 확인 — 지금 로그인한 계정의 이메일 + 현재 비밀번호 */
      if (!email && this.sb) {
        try {
          var sess = await this.sb.auth.getSession();
          email = (sess && sess.data && sess.data.session && sess.data.session.user && sess.data.session.user.email) || '';
        } catch (e) {}
      }
      if (!email) throw new Error('로그인 정보를 확인할 수 없어요. 로그아웃한 뒤 다시 로그인해 주세요.');
      /* 본인 확인 — 반드시 현재 비밀번호로 재로그인해야 한다. 실패하면 여기서 끝. */
      var reauth = await this.sb.auth.signInWithPassword({ email: email, password: current });
      if (reauth.error) throw new Error('INVALID_CURRENT_PASSWORD');
      var res = await this.sb.auth.updateUser({ password: newPw });
      if (res.error) throw res.error;
      return { ok: true };
    },

    /* ---------- 뽑기 ---------- */
    async draw(args) {
      var bd = getBoard(args && args.boardId);
      if (bd && isPreparingBoard(bd)) throw new Error('아직 오픈 준비 중인 판입니다. 오픈 후에 뽑을 수 있어요.');
      if (this.mode === 'local') return localDraw(args);
      var body = {
        p_board_id: args.boardId,
        p_ticket_no: args.n,
        p_coupon_id: args.couponId || null,
        p_code: args.code || null,
        p_use_points: !!args.usePoints
      };
      var res = await this.sb.rpc('draw_ticket', body);
      /* v4.4.6 — 포인트 뽑기 부활. 서버 함수가 아직 4인자(포인트 인자 없음)라면
         포인트가 아닐 때만 기존 인자로 한 번 더 시도해 뽑기가 막히지 않게 한다. */
      if (res.error && /PGRST202|p_use_points|Could not find the function/i.test(String(res.error.code || '') + ' ' + String(res.error.message || ''))) {
        if (args.usePoints) {
          throw new Error('포인트로 뽑기는 DB 준비가 필요해요. supabase/kujiking_enable_point_draw.sql 을 Supabase SQL Editor 에서 한 번 실행해 주세요.');
        }
        res = await this.sb.rpc('draw_ticket', {
          p_board_id: body.p_board_id,
          p_ticket_no: body.p_ticket_no,
          p_coupon_id: body.p_coupon_id,
          p_code: body.p_code
        });
      }
      if (res.error) {
        var dmsg = String(res.error.message || '');
        /* v4.4.6 — DB 에 아직 포인트 뽑기 차단 함수가 남아 있으면 그대로 보여 주지 않고
           무엇을 하면 되는지 알려 준다. (SQL 실행 뒤에는 이 메시지가 나오지 않는다) */
        if (/포인트로 뽑기는 종료|포인트 뽑기.*종료/.test(dmsg)) {
          throw new Error('포인트 뽑기 설정이 아직 DB에 없어요. Supabase SQL Editor에서 supabase/kujiking_enable_point_draw.sql 을 한 번 실행해 주세요.');
        }
        throw new Error(dmsg || '뽑기에 실패했어요.');
      }
      var r = res.data || {};
      return {
        grade: r.grade, tierLabel: r.tier_label, points: r.points || 0,
        itemStatus: r.item_status, isLast: !!r.is_last, remaining: r.remaining,
        lastOneWon: !!r.last_one_won, lastOneLabel: r.last_one_label || '',
        lastOneImage: r.last_one_image || '', lastOneDesc: r.last_one_desc || '',
        lastOneWinnerName: r.last_one_winner_name || '',
        source: r.source, demo: r.source === 'demo', pointsBalance: r.points_balance,
        /* v4.4.63 — 교환 코드로 뽑았을 때 배송비 결제분 자동 적립 (서버가 지급한 금액) */
        bonusPoints: Number(r.bonus_points) || 0
      };
    },

    /* ---------- 마지막 10장 순번제 (v4.0.9) ---------- */
    async queueStatus(boardId) {
      if (this.mode !== 'supabase') return { ok: false, reason: 'local' };
      var res = await this.sb.rpc('queue_board_status', { p_board_id: boardId });
      if (res.error) return { ok: false, reason: isMissingRpc(res.error) ? 'missing' : 'error', error: res.error };
      return { ok: true, data: res.data || {} };
    },

    async queueJoin(boardId) {
      if (this.mode !== 'supabase') return { ok: false, reason: 'local' };
      var res = await this.sb.rpc('queue_join_board', { p_board_id: boardId });
      if (res.error) return { ok: false, reason: isMissingRpc(res.error) ? 'missing' : 'error', error: new Error(res.error.message || '순번을 받지 못했어요.') };
      return { ok: true, data: res.data || {} };
    },

    async queueLeave(boardId) {
      if (this.mode !== 'supabase') return { ok: false, reason: 'local' };
      var res = await this.sb.rpc('queue_leave_board', { p_board_id: boardId });
      if (res.error && !isMissingRpc(res.error)) throw new Error(res.error.message || '순번을 반납하지 못했어요.');
      return { ok: !res.error };
    },

    /* ---------- 배송 / 전환 ---------- */
    async requestDelivery(drawId, info) {
      var fee = DELIVERY_FEE_POINTS;
      if (this.mode === 'local') {
        var d = state.draws.filter(function (x) { return x.id === drawId; })[0];
        if (!d) throw new Error('보관함에서 상품을 찾을 수 없습니다.');
        if (d.itemStatus !== '보관중') throw new Error('이미 배송 신청했거나 전환된 상품입니다.');
        var u = userById(d.userId);
        var bal = u ? Number(u.points) || 0 : 0;
        if (bal < fee) throw new Error('보유 포인트가 부족합니다 (4,000P 필요, 현재 ' + fmt(bal) + 'P)');
        if (u) u.points = bal - fee;
        var delivery = {
          id: uid('dl'), userId: d.userId, drawId: d.id, boardId: d.boardId,
          itemLabel: d.tierLabel, grade: d.grade,
          recipient: info.recipient, phone: info.phone, postcode: info.postcode || '',
          address: info.address, memo: info.memo || '', carrier: null, tracking: null,
          status: '요청', requestedAt: nowISO(), shippedAt: null
        };
        state.deliveries.unshift(delivery);
        d.itemStatus = '배송신청';
        d.deliveryId = delivery.id;
        persist();
        buildLocalViews();
        return delivery;
      }
      var res = await this.sb.rpc('request_delivery', {
        p_draw_id: drawId, p_recipient: info.recipient, p_phone: info.phone,
        p_postcode: info.postcode || '', p_address: info.address, p_memo: info.memo || null
      });
      if (res.error) {
        var dmsg = String(res.error.message || '');
        /* v4.4.12 — 서버가 포인트 부족으로 막으면 그 문구를 그대로 보여 준다 */
        if (/포인트가 부족/.test(dmsg)) throw new Error(dmsg);
        throw res.error;
      }
      await this.refreshData();
      return res.data || {};
    },

    /* v4.4.21 — 합배송(일괄 배송) 신청
       보관중 상품 여러 개를 한 번에 신청한다. 서버 함수(request_batch_delivery)가
       모두 본인 소유·보관중인지 확인한 뒤 4,000P를 '한 번만' 차감하고,
       대표 1건의 배송 기록(deliveries)에 묶인 draw id 목록(batch_draw_ids)을 남긴다.
       SQL 이 아직 서버에 없으면 포인트를 건드리지 않고 안내만 한다. */
    async requestBatchDelivery(drawIds, info) {
      var fee = DELIVERY_FEE_POINTS;
      var ids = [];
      (drawIds || []).forEach(function (x) {
        var v = String(x == null ? '' : x).trim();
        if (v && ids.indexOf(v) === -1) ids.push(v);
      });
      if (!ids.length) throw new Error('합배송으로 보낼 상품을 선택해 주세요.');
      if (ids.length > DELIVERY_BATCH_MAX) throw new Error('한 번에 최대 ' + DELIVERY_BATCH_MAX + '건까지 합배송 신청할 수 있어요.');

      if (this.mode === 'local') {
        var myId = state.me ? state.me.id : null;
        if (!myId) throw new Error('로그인이 필요합니다.');
        var picks = [];
        for (var i = 0; i < ids.length; i++) {
          var d = state.draws.filter(function (x) { return x.id === ids[i]; })[0];
          if (!d || d.userId !== myId) throw new Error('보관함에서 상품을 찾을 수 없습니다.');
          if (d.itemStatus !== '보관중') throw new Error('이미 배송 신청했거나 전환된 상품이 있어요 (' + (d.tierLabel || '상품') + ').');
          picks.push(d);
        }
        var u = userById(myId);
        var bal = u ? Number(u.points) || 0 : 0;
        if (bal < fee) throw new Error('보유 포인트가 부족합니다 (4,000P 필요, 현재 ' + fmt(bal) + 'P)');
        if (u) u.points = bal - fee;
        var head = picks[0] || {};
        var label = picks.length > 1
          ? '[합배송 ' + picks.length + '건] ' + (head.tierLabel || '당첨 상품') + ' 외 ' + (picks.length - 1) + '건'
          : (head.tierLabel || '당첨 상품');
        var delivery = {
          id: uid('dl'), userId: myId, drawId: head.id, boardId: head.boardId,
          itemLabel: label, grade: head.grade,
          batchDrawIds: picks.map(function (p) { return p.id; }),
          recipient: info.recipient, phone: info.phone, postcode: info.postcode || '',
          address: info.address, memo: info.memo || '', carrier: null, tracking: null,
          status: '요청', requestedAt: nowISO(), shippedAt: null
        };
        state.deliveries.unshift(delivery);
        picks.forEach(function (p) { p.itemStatus = '배송신청'; p.deliveryId = delivery.id; });
        persist();
        buildLocalViews();
        return { id: delivery.id, status: '요청', points_used: fee, points_balance: bal - fee, count: picks.length, item_label: label };
      }

      var res = await this.sb.rpc('request_batch_delivery', {
        p_draw_ids: ids, p_recipient: info.recipient, p_phone: info.phone,
        p_postcode: info.postcode || '', p_address: info.address, p_memo: info.memo || null
      });
      if (res.error) {
        var bmsg = String(res.error.message || '');
        /* 서버 SQL(request_batch_delivery)이 아직 없을 때 — 포인트는 그대로 두고 안내만 */
        if (isMissingRpc(res.error)) {
          throw new Error('합배송 신청 기능이 서버에 아직 등록되지 않았어요. 관리자 SQL(supabase/kujiking_delivery_4000p.sql)을 실행한 뒤 다시 시도해 주세요.');
        }
        if (/포인트가 부족|이미 배송 신청|찾을 수 없습니다|선택해 주세요/.test(bmsg)) throw new Error(bmsg);
        throw res.error;
      }
      await this.refreshData();
      return res.data || {};
    },

    /* v4.4.52 — 서버에 합배송 연결 함수가 등록됐는지 한 번 확인한다.
       (SQL 실행 전 서버라면 배송 신청 모달에서 합배송을 아예 권하지 않고 기존 방식으로 둔다)
       빈 인자로 부르면 함수가 있을 때는 '묶을 배송 건을 찾지 못했어요' 오류만 나고 아무것도 바뀌지 않는다. */
    async refreshMergeProbe() {
      if (this.mode !== 'supabase' || !state.me) { this.mergeProbe = null; return null; }
      try {
        var res = await this.sb.rpc('request_delivery_merge', { p_draw_ids: [], p_delivery_id: null });
        this.mergeProbe = !isMissingRpc(res.error);
      } catch (e) {
        this.mergeProbe = false;
      }
      return this.mergeProbe;
    },

    /* v4.4.52 — 이미 출고 대기('요청') 중인 배송 1건에 새 상품을 합배송으로 담는다.
       같은 상자에 실리므로 포인트를 더 차감하지 않는다(추가 배송비 0P).
       서버 함수(request_delivery_merge)가 묶음 목록(batch_draw_ids)에 상품 id 를 더하고
       상품 상태를 '배송신청' 으로 바꾼다. */
    async requestDeliveryMerge(drawIds, deliveryId) {
      var ids = [];
      (drawIds || []).forEach(function (x) {
        var v = String(x == null ? '' : x).trim();
        if (v && ids.indexOf(v) === -1) ids.push(v);
      });
      if (!ids.length) throw new Error('합배송으로 담을 상품을 선택해 주세요.');
      if (!deliveryId) throw new Error('합배송으로 묶을 배송 건을 찾지 못했어요. 새로고침 후 다시 시도해 주세요.');

      if (this.mode === 'local') {
        var myId = state.me ? state.me.id : null;
        if (!myId) throw new Error('로그인이 필요합니다.');
        var dl = state.deliveries.filter(function (x) { return x.id === deliveryId && x.userId === myId; })[0];
        if (!dl) throw new Error('합배송으로 묶을 배송 건을 찾지 못했어요.');
        if (dl.status === '출고완료' || dl.shippedAt) throw new Error('이미 출고가 시작된 배송이에요. 새 배송으로 신청해 주세요.');
        var picks = [];
        for (var i = 0; i < ids.length; i++) {
          var d = state.draws.filter(function (x) { return x.id === ids[i]; })[0];
          if (!d || d.userId !== myId) throw new Error('보관함에서 상품을 찾을 수 없습니다.');
          if (d.itemStatus !== '보관중') throw new Error('이미 배송 신청했거나 전환된 상품이 있어요 (' + (d.tierLabel || '상품') + ').');
          picks.push(d);
        }
        var all = Array.isArray(dl.batchDrawIds) ? dl.batchDrawIds.slice() : (dl.drawId ? [dl.drawId] : []);
        picks.forEach(function (p) { if (all.indexOf(p.id) === -1) all.push(p.id); });
        if (all.length > DELIVERY_BATCH_MAX) throw new Error('한 상자에는 최대 ' + DELIVERY_BATCH_MAX + '건까지 담을 수 있어요.');
        var head = state.draws.filter(function (x) { return x.id === all[0]; })[0] || picks[0] || {};
        dl.batchDrawIds = all;
        dl.itemLabel = all.length > 1
          ? '[합배송 ' + all.length + '건] ' + (head.tierLabel || '당첨 상품') + ' 외 ' + (all.length - 1) + '건'
          : (head.tierLabel || '당첨 상품');
        picks.forEach(function (p) { p.itemStatus = '배송신청'; p.deliveryId = dl.id; });
        persist();
        buildLocalViews();
        var u = userById(myId);
        return {
          id: dl.id, status: dl.status, count: picks.length, batch_count: all.length,
          item_label: dl.itemLabel, points_used: 0, points_balance: u ? Number(u.points) || 0 : 0
        };
      }

      var res = await this.sb.rpc('request_delivery_merge', {
        p_draw_ids: ids, p_delivery_id: deliveryId
      });
      if (res.error) {
        var mmsg = String(res.error.message || '');
        if (isMissingRpc(res.error)) {
          throw new Error('합배송 연결 기능이 서버에 아직 등록되지 않았어요. 관리자 SQL(supabase/kujiking_v4452_merge_and_address.sql)을 실행한 뒤 다시 시도해 주세요.');
        }
        if (/출고가 시작|찾을 수 없습니다|이미 배송 신청|선택해 주세요|최대 30건|로그인이 필요/.test(mmsg)) throw new Error(mmsg);
        throw res.error;
      }
      await this.refreshData();
      return res.data || {};
    },

    /* v4.4.52 — 기본 배송지 저장 (profiles.ship_* 컬럼).
       SQL 적용 전이거나 권한이 없으면 이 기기(localStorage) 저장만 쓰고 에러를 띄우지 않는다. */
    async saveShippingAddress(rec) {
      if (this.mode !== 'supabase') return { ok: true, local: true };
      var myId = state.me ? state.me.id : null;
      if (!myId) return { ok: false, local: true };
      var res = await this.sb.from('profiles').update({
        ship_recipient: rec.recipient || null,
        ship_phone: rec.phone || null,
        ship_postcode: rec.postcode || null,
        ship_address: rec.address || null,
        ship_detail: rec.detail || null,
        ship_memo: rec.memo || null,
        ship_updated_at: nowISO()
      }).eq('id', myId);
      if (res.error) return { ok: false, local: true, error: res.error };
      return { ok: true };
    },

    async clearShippingAddress() {
      if (this.mode !== 'supabase') return { ok: true, local: true };
      var myId = state.me ? state.me.id : null;
      if (!myId) return { ok: false, local: true };
      var res = await this.sb.from('profiles').update({
        ship_recipient: null, ship_phone: null, ship_postcode: null,
        ship_address: null, ship_detail: null, ship_memo: null, ship_updated_at: null
      }).eq('id', myId);
      if (res.error) return { ok: false, local: true, error: res.error };
      return { ok: true };
    },

    /* v4.6.15 — 내 아바타 저장.
       서버는 RPC(set_my_avatar)만 허용한다 — profiles.avatar_id 컬럼에는 회원 직접 UPDATE
       권한을 주지 않아서(닉네임·전화만 허용) 다른 값을 건드릴 수 없다.
       RPC/컬럼이 아직 없는 DB(마이그레이션 전)에서는 이 기기 저장만 하고 화면은 그대로 동작한다. */
    async setAvatar(n) {
      var id = Number(n);
      if (!(id >= 1 && id <= AVATAR_COUNT)) throw new Error('아바타 번호가 올바르지 않습니다.');
      if (this.mode === 'local') {
        var u = state.me ? userById(state.me.id) : null;
        if (u) u.avatarId = id;
        persist();
        return { ok: true, local: true };
      }
      var myId = state.me ? state.me.id : null;
      if (!myId) return { ok: false, local: true };
      var res = await this.sb.rpc('set_my_avatar', { p_avatar: id });
      if (res.error) {
        /* 아바타 SQL(마이그레이션) 적용 전이면 여기서 실패한다 — 저장된 척하지 않고 알린다. */
        console.warn('[avatar] set_my_avatar 를 사용할 수 없습니다', res.error);
        throw res.error;
      }
      return { ok: true, data: res.data };
    },

    async convertPoints(drawId) {
      if (this.mode === 'local') {
        var d = state.draws.filter(function (x) { return x.id === drawId; })[0];
        if (!d) throw new Error('보관함에서 상품을 찾을 수 없습니다.');
        if (d.itemStatus !== '보관중') throw new Error('이미 배송 신청했거나 전환된 상품입니다.');
        var board = getBoard(d.boardId);
        var tier = board ? tierOf(board, d.grade) : null;
        var points = tier ? Number(tier.points || 0) : 0;
        if (points <= 0) throw new Error('이 상품은 포인트 전환 대상이 아닙니다.');
        var user = userById(d.userId);
        if (user) user.points = (Number(user.points) || 0) + points;
        d.itemStatus = '포인트전환';
        d.points = points;
        persist();
        buildLocalViews();
        return points;
      }
      var res = await this.sb.rpc('convert_to_points', { p_draw_id: drawId });
      if (res.error) throw res.error;
      await this.refreshData();
      return res.data && res.data.points;
    },

    /* ---------- 굿즈샵 (v4.2.6) ---------- */
    /* 포인트로 굿즈 교환 — 서버 RPC 한 트랜잭션 안에서
       포인트 차감 + 재고 -1 + 주문 생성이 같이 처리된다. */
    async redeemGoods(itemId, info) {
      if (this.mode === 'local') {
        if (!state.me) throw new Error('굿즈를 교환하려면 로그인이 필요합니다.');
        var item = getGoodsItem(itemId);
        if (!item || item.active === false) throw new Error('판매가 끝난 굿즈입니다.');
        if (item.stock <= 0) throw new Error('품절된 굿즈입니다.');
        var u = userById(state.me.id);
        if (!u) throw new Error('회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.');
        var bal = Number(u.points) || 0;
        if (bal < item.points) throw new Error('포인트가 부족합니다. (필요 ' + fmt(item.points) + 'P · 보유 ' + fmt(bal) + 'P)');
        u.points = bal - item.points;
        item.stock = item.stock - 1;
        item.updatedAt = nowISO();
        var order = {
          id: uid('go'), userId: u.id, itemId: item.id, itemName: item.name,
          itemImage: item.image, points: item.points,
          recipient: info.recipient, phone: info.phone, postcode: info.postcode || '',
          address: info.address, memo: info.memo || '',
          carrier: '', tracking: '', status: '요청', createdAt: nowISO(), shippedAt: null
        };
        state.goodsOrders.unshift(order);
        state.me = u;
        persist();
        buildLocalViews();
        return { order: order, pointsBalance: u.points, stock: item.stock };
      }
      var res = await this.sb.rpc('redeem_goods_item', {
        p_item_id: itemId, p_recipient: info.recipient, p_phone: info.phone,
        p_postcode: info.postcode || '', p_address: info.address, p_memo: info.memo || null
      });
      if (res.error) throw new Error(res.error.message || '굿즈 교환에 실패했어요.');
      await this.refreshData();
      return res.data || {};
    },
    /* 관리자: 굿즈 등록·수정 (id가 있으면 수정) */
    async saveGoodsItem(payload) {
      var row = {
        name: String(payload.name || '').trim(),
        points: Math.max(1, Math.round(Number(payload.points) || 0)),
        stock: Math.max(0, Math.round(Number(payload.stock) || 0)),
        image_url: payload.image || null,
        description: (payload.description || '').trim() || null,
        active: payload.active !== false
      };
      if (this.mode === 'local') {
        /* 로컬 상태는 화면용 이름(image)으로 저장한다 (서버 행은 image_url) */
        var local = {
          name: row.name, points: row.points, stock: row.stock,
          image: payload.image || '', description: row.description || '', active: row.active !== false
        };
        if (payload.id) {
          var it = getGoodsItem(payload.id);
          if (!it) throw new Error('굿즈를 찾을 수 없습니다.');
          Object.assign(it, local, { updatedAt: nowISO() });
          persist();
          buildLocalViews();
          return it;
        }
        var made = Object.assign({ id: uid('gi'), sort: goodsNextSort(), createdAt: nowISO(), updatedAt: nowISO() }, local);
        state.goodsItems.unshift(made);
        persist();
        buildLocalViews();
        return made;
      }
      if (payload.id) {
        row.updated_at = nowISO();
        var up = await this.sb.from('goods_items').update(row).eq('id', payload.id).select('*').single();
        if (up.error) throw up.error;
        await this.refreshData();
        return up.data ? mapGoodsItem(up.data) : null;
      }
      var ins = await this.sb.from('goods_items').insert(Object.assign({ sort: goodsNextSort() }, row)).select('*').single();
      if (ins.error) throw ins.error;
      await this.refreshData();
      return ins.data ? mapGoodsItem(ins.data) : null;
    },

    /* 관리자: 굿즈 진열 순서 저장 — 넘긴 id 순서대로 sort 0,1,2… 재부여 */
    async saveGoodsOrder(ids) {
      var order = (ids || []).map(String);
      if (!order.length) return;
      if (this.mode === 'local') {
        order.forEach(function (id, i) {
          var it = getGoodsItem(id);
          if (it) { it.sort = i; it.updatedAt = nowISO(); }
        });
        persist();
        buildLocalViews();
        return;
      }
      var sb = this.sb;
      var res = await Promise.all(order.map(function (id, i) {
        return sb.from('goods_items').update({ sort: i }).eq('id', id);
      }));
      var bad = res.filter(function (r) { return r && r.error; })[0];
      if (bad) throw bad.error;
      await this.refreshData();
    },

    /* 관리자: 재고만 빠르게 조정 (+1 / -1) */
    async setGoodsStock(id, stock) {
      var next = Math.max(0, Math.round(Number(stock) || 0));
      if (this.mode === 'local') {
        var it = getGoodsItem(id);
        if (!it) throw new Error('굿즈를 찾을 수 없습니다.');
        it.stock = next;
        it.updatedAt = nowISO();
        persist();
        buildLocalViews();
        return it;
      }
      var res = await this.sb.from('goods_items').update({ stock: next, updated_at: nowISO() }).eq('id', id);
      if (res.error) throw res.error;
      await this.refreshData();
    },

    async deleteGoodsItem(id) {
      if (this.mode === 'local') {
        state.goodsItems = state.goodsItems.filter(function (g) { return g.id !== id; });
        persist();
        buildLocalViews();
        return;
      }
      var res = await this.sb.from('goods_items').delete().eq('id', id);
      if (res.error) throw res.error;
      await this.refreshData();
    },

    /* 관리자: 굿즈 주문 출고 처리 (운송장 등록) */
    async shipGoodsOrder(id, carrier, tracking) {
      if (this.mode === 'local') {
        var o = state.goodsOrders.filter(function (x) { return x.id === id; })[0];
        if (!o) throw new Error('굿즈 주문을 찾을 수 없습니다.');
        o.carrier = carrier;
        o.tracking = tracking;
        o.status = '출고완료';
        o.shippedAt = nowISO();
        persist();
        buildLocalViews();
        return;
      }
      var res = await this.sb.from('goods_orders')
        .update({ status: '출고완료', carrier: carrier, tracking: tracking, shipped_at: nowISO() })
        .eq('id', id);
      if (res.error) throw res.error;
      await this.loadAdmin();
    },

    /* ---------- 관리자 ---------- */
    async grantCoupons(userId, boardId, qty, note) {
      if (this.mode === 'local') {
        grantLocalCoupons(userId, boardId, qty, note);
        persist();
        buildLocalViews();
        return;
      }
      var res = await this.sb.rpc('admin_grant_coupons', {
        p_user_id: userId, p_board_id: boardId || null, p_qty: Number(qty), p_note: note || null
      });
      if (res.error) throw res.error;
      await this.loadAdmin();
      /* v4.3.0 — 관리자 본인에게 지급한 경우 새로고침 없이 뽑기판에 바로 보이도록 보유 쿠폰도 다시 읽는다 */
      await this.refreshData();
    },

    /* 관리자: 회원의 미사용 쿠폰 목록 (쿠폰 회수 모달) — 최근 지급분부터 */
    async fetchUserCoupons(userId) {
      if (this.mode === 'local') {
        return state.coupons.filter(function (c) { return c.userId === userId && !c.usedAt; })
          .sort(function (a, b) { return new Date(b.grantedAt) - new Date(a.grantedAt); })
          .map(function (c) {
            return { id: c.id, boardId: c.boardId, kind: c.kind, label: c.label, note: c.note, grantedAt: c.grantedAt };
          });
      }
      var res = await this.sb.from('coupons')
        .select('id,board_id,kind,label,note,granted_at,used_at')
        .eq('user_id', userId).is('used_at', null)
        .order('granted_at', { ascending: false });
      if (res.error) throw res.error;
      return (res.data || []).map(function (c) {
        return { id: c.id, boardId: c.board_id, kind: c.kind, label: c.label, note: c.note, grantedAt: c.granted_at };
      });
    },

    /* 관리자: 미사용 쿠폰 회수(삭제). 그 사이 사용된 쿠폰은 조건(used_at is null)에서 다시 걸러진다. */
    async revokeCoupons(userId, ids) {
      var list = (ids || []).filter(Boolean);
      if (!list.length) throw new Error('회수할 쿠폰을 선택해 주세요.');
      if (this.mode === 'local') {
        var kill = {};
        list.forEach(function (id) { kill[id] = true; });
        var before = state.coupons.length;
        state.coupons = state.coupons.filter(function (c) {
          return !(kill[c.id] && c.userId === userId && !c.usedAt);
        });
        var removed = before - state.coupons.length;
        persist();
        buildLocalViews();
        return removed;
      }
      var res = await this.sb.from('coupons').delete()
        .eq('user_id', userId).in('id', list).is('used_at', null)
        .select('id');
      if (res.error) throw res.error;
      var n = Array.isArray(res.data) ? res.data.length : list.length;
      await this.loadAdmin();
      await this.refreshData();   /* v4.3.0 — 본인 쿠폰 회수 즉시 반영 */
      return n;
    },

    /* 관리자: 다른 회원의 관리자 권한 지정/해제 (v4.2.7)
       profiles 는 컬럼 권한으로 is_admin 직접 UPDATE 가 막혀 있어 서버 함수로만 바꾼다. */
    async setUserAdmin(userId, makeAdmin) {
      if (!userId) throw new Error('대상 회원을 찾을 수 없습니다.');
      if (state.me && String(state.me.id) === String(userId)) {
        throw new Error('내 계정의 관리자 권한은 이 화면에서 바꿀 수 없습니다.');
      }
      if (this.mode === 'local') {
        var u = userById(userId);
        if (!u) throw new Error('대상 회원을 찾을 수 없습니다.');
        u.isAdmin = !!makeAdmin;
        persist();
        buildLocalViews();
        return { id: userId, nickname: u.nickname, isAdmin: u.isAdmin };
      }
      var res = await this.sb.rpc('admin_set_user_admin', {
        p_target_user_id: userId, p_make_admin: !!makeAdmin
      });
      if (res.error) {
        if (isMissingRpc(res.error)) {
          throw new Error('관리자 지정은 서버 함수가 필요해요. kujiking_v427_admin_and_200.txt 를 Supabase SQL Editor에서 한 번 실행해 주세요.');
        }
        throw new Error(res.error.message || '관리자 권한을 바꾸지 못했어요.');
      }
      await this.loadAdmin();
      return res.data || {};
    },

    /* 관리자: 회원 포인트 임의 지급/차감 (v4.4.19)
       delta 가 양수면 지급, 음수면 차감입니다. 잔액·권한은 서버 함수가 마지막으로 한 번 더 확인합니다.
       Supabase 함수: supabase/kujiking_admin_adjust_points.sql → rpc('admin_adjust_points') */
    async adjustUserPoints(userId, delta, reason) {
      var d = Math.round(Number(delta) || 0);
      if (!userId) throw new Error('대상 회원을 찾을 수 없습니다.');
      if (!d) throw new Error('지급하거나 차감할 포인트를 1P 이상 입력해 주세요.');
      if (this.mode === 'local') {
        var u = userById(userId);
        if (!u) throw new Error('대상 회원을 찾을 수 없습니다.');
        var nextLocal = (Number(u.points) || 0) + d;
        if (nextLocal < 0) throw new Error('보유 포인트보다 많이 차감할 수 없습니다.');
        u.points = nextLocal;
        persist();
        buildLocalViews();
        return { ok: true, userId: userId, delta: d, points: nextLocal, reason: reason || null };
      }
      var res = await this.sb.rpc('admin_adjust_points', {
        p_user_id: userId, p_delta: d, p_reason: reason || null
      });
      if (res.error) {
        if (isMissingRpc(res.error)) {
          throw new Error('포인트 지급/차감은 서버 함수가 필요해요. supabase/kujiking_admin_adjust_points.sql 을 Supabase SQL Editor에서 한 번 실행해 주세요.');
        }
        throw new Error(res.error.message || '포인트를 반영하지 못했어요.');
      }
      await this.loadAdmin();
      await this.refreshData();
      var out = res.data || {};
      return { ok: true, userId: userId, delta: d, points: Number(out.points), reason: reason || null };
    },

    /* v4.4.47 — 사용 완료 쿠폰함 비우기 (미사용 쿠폰은 건드리지 않는다)
       Supabase 함수: supabase/kujiking_v447_point_logs_coupon_clear.sql → rpc('clear_used_coupons')
       · 서버 함수가 아직 없으면(SQL 실행 전) 이 기기에만 비움 표시를 남기고 성공으로 처리한다. */
    async clearUsedCoupons() {
      var ids = (state.myCoupons || []).filter(function (c) {
        return !!c.usedAt && !couponCleared(c);
      }).map(function (c) { return c.id; });
      if (!ids.length) return { ok: true, cleared: 0 };
      if (this.mode === 'local') {
        /* 이 기기 표시만 남긴다. (쿠폰 객체에 clearedAt 을 넣으면 서버가 아는 것처럼 보여
           다음 렌더에서 기기 목록이 지워지고, 새로고침 때 다시 나타난다) */
        markLocalCleared(ids);
        buildLocalViews();
        return { ok: true, cleared: ids.length, local: true };
      }
      var res = await this.sb.rpc('clear_used_coupons');
      if (res.error) {
        if (isMissingRpc(res.error)) {
          /* 서버 함수가 아직 없을 때(SQL 실행 전) — 이 기기 표시만 남긴다 */
          markLocalCleared(ids);
          renderMyCoupons();
          return { ok: true, cleared: ids.length, local: true };
        }
        throw new Error(res.error.message || '쿠폰함을 비우지 못했어요.');
      }
      var out = res.data || {};
      markLocalCleared(ids);
      await this.refreshData();
      return { ok: true, cleared: Number(out.cleared != null ? out.cleared : ids.length) };
    },

    async shipDelivery(id, carrier, tracking) {
      if (this.mode === 'local') {
        var dl = state.deliveries.filter(function (x) { return x.id === id; })[0];
        if (!dl) throw new Error('배송 요청을 찾을 수 없습니다.');
        dl.carrier = carrier;
        dl.tracking = tracking;
        dl.status = '출고완료';
        dl.shippedAt = nowISO();
        var d = state.draws.filter(function (x) { return x.id === dl.drawId; })[0];
        if (d) d.itemStatus = '출고완료';
        /* v4.4.21 — 합배송은 대표 1건 기록에 묶인 형제 상품까지 출고완료로 (서버 함수와 같은 동작) */
        if (dl.batchDrawIds && dl.batchDrawIds.length > 1) {
          state.draws.forEach(function (x) {
            if (dl.batchDrawIds.indexOf(x.id) !== -1) x.itemStatus = '출고완료';
          });
        }
        persist();
        buildLocalViews();
        return;
      }
      var res = await this.sb.rpc('admin_ship_delivery', {
        p_delivery_id: id, p_carrier: carrier, p_tracking: tracking
      });
      if (res.error) throw res.error;
      await this.loadAdmin();
    },

    async saveBoard(payload) {
      var tiersNorm = normalizeTiers(payload.tiers);
      if (this.mode === 'local') {
        var existing = payload.id ? getBoard(payload.id) : null;
        var structureChanged = !existing || existing.tickets !== payload.tickets ||
          tierStructureKey(existing.tiers) !== tierStructureKey(tiersNorm) ||
          (!!payload.seed && payload.seed !== existing.seed);
        /* 장수·등급만 바꿔도 번호 배치가 새로 섞이도록 시드를 새로 만든다 (sold === 0 이라 안전) */
        if (existing && structureChanged && !payload.seed) {
          payload = Object.assign({}, payload, { seed: randomSeed() });
        }
        var seed = payload.seed || (existing ? existing.seed : '') || randomSeed();
        var hash = await sha256Hex(seed);
        var opens = existing ? existing.opens : [];
        if (existing && structureChanged) opens = [];
        var board = {
          id: existing ? existing.id : uid('board'),
          title: payload.title, category: payload.category, price: payload.price,
          tickets: payload.tickets, tiers: tiersNorm, lastOneLabel: payload.lastOneLabel,
          lastOneImage: payload.lastOneImage || '', lastOneDesc: payload.lastOneDesc || '',
          manual: payload.manual || null,
          cover: payload.cover || '',
          kicker: payload.kicker || (existing ? existing.kicker : ''),
          sub: payload.sub || (existing ? existing.sub : ''),
          status: payload.status, seed: seed, seedHash: hash, opens: opens,
          createdAt: existing ? existing.createdAt : nowISO(),
          sealedAt: existing ? (structureChanged ? nowISO() : existing.sealedAt) : nowISO()
        };
        if (existing) {
          var idx = state.boards.indexOf(existing);
          state.boards[idx] = board;
        } else {
          state.boards.unshift(board);
        }
        /* 구조가 바뀌면 연결된 뽑기 기록도 정리 */
        if (existing && structureChanged) {
          state.draws = state.draws.filter(function (d) { return d.boardId !== board.id; });
        }
        persist();
        mapCache.clear();
        return board;
      }
      if (payload.id) {
        var current = getBoard(payload.id);
        var soldNow = current ? openedCount(current) : 0;
        /* v4.3.7 — 종료(closed)된 판은 공정성 검증을 위해 시드가 공개돼 있다.
           그 판을 그대로 다시 '판매 중'으로 열면 공개된 시드로 당첨 번호를 골라 뽑을 수 있으므로,
           판매 기록이 없는 판만 새 시드로 다시 봉인해 열어 준다. */
        var reopening = !!(current && current.status !== 'open' && payload.status === 'open');
        if (reopening && soldNow > 0) {
          throw new Error('이미 ' + fmt(soldNow) + '장이 팔린 종료 판은 다시 열 수 없어요. 새 판을 만들어 주세요.');
        }
        var resize = !!(current && (Number(current.tickets) !== Number(payload.tickets) ||
          tierStructureKey(current.tiers) !== tierStructureKey(tiersNorm) ||
          reopening ||
          (!!payload.seed && payload.seed !== current.seed)));
        if (resize && soldNow > 0) {
          throw new Error('이미 ' + fmt(soldNow) + '장이 팔린 판은 장수·등급을 바꿀 수 없어요.');
        }
        /* 아직 안 팔린 판(sold === 0)의 장수·등급 수정 — 서버에서 티켓을 새로 만들고
           boards.ticket_count·tiers·seed_hash 를 함께 갱신한다. */
        if (resize) {
          var rs = await this.sb.rpc('admin_resize_board', {
            p_board_id: payload.id,
            p_ticket_count: payload.tickets,
            p_tiers: tiersNorm,
            p_seed: payload.seed || null
          });
          if (rs.error) {
            if (isMissingRpc(rs.error)) {
              throw new Error('장수·등급 수정은 서버 함수가 필요해요. kujiking_v427_admin_and_200.txt 를 Supabase SQL Editor에서 한 번 실행해 주세요.');
            }
            throw rs.error;
          }
        }
        var manualPayload = manualWithPreparing(payload.manual, payload.status === 'preparing');
        var upd = {
          title: payload.title, category: payload.category, price: payload.price,
          last_one_label: payload.lastOneLabel, status: payload.status, cover: payload.cover || null,
          last_one_image: payload.lastOneImage || null, last_one_desc: payload.lastOneDesc || null,
          manual: manualPayload
        };
        if (!resize) upd.tiers = tiersNorm;   /* resize 때는 서버 함수가 이미 저장했다 */
        var up = await this.sb.from('boards').update(upd).eq('id', payload.id);
        /* DB status CHECK 가 open/closed 뿐이면 준비중을 closed + manual.preparing 으로 저장 */
        if (up.error && payload.status === 'preparing' && isStatusCheckError(up.error)) {
          upd.status = 'closed';
          up = await this.sb.from('boards').update(upd).eq('id', payload.id);
        }
        if (up.error) {
          await this.refreshData().catch(function () {});
          throw up.error;
        }
        /* v4.6.10 — 장수·등급·상태가 바뀐 판은 종료 판 내역 캐시를 버린다 */
        forgetClosedSold(payload.id);
        await this.refreshData();
        return getBoard(payload.id);
      }
      var manualNew = manualWithPreparing(payload.manual, payload.status === 'preparing');
      var res = await this.sb.rpc('admin_create_board', {
        p_title: payload.title, p_category: payload.category, p_price: payload.price,
        p_ticket_count: payload.tickets, p_tiers: payload.tiers,
        p_last_one_label: payload.lastOneLabel, p_seed: payload.seed || null, p_status: payload.status,
        p_cover: payload.cover || null,
        p_last_one_image: payload.lastOneImage || null, p_last_one_desc: payload.lastOneDesc || null,
        p_manual: manualNew
      });
      /* status CHECK 제약때문에 준비중이 거부되면 closed + manual.preparing 으로 한 번 더 */
      if (res.error && payload.status === 'preparing' && isStatusCheckError(res.error)) {
        res = await this.sb.rpc('admin_create_board', {
          p_title: payload.title, p_category: payload.category, p_price: payload.price,
          p_ticket_count: payload.tickets, p_tiers: payload.tiers,
          p_last_one_label: payload.lastOneLabel, p_seed: payload.seed || null, p_status: 'closed',
          p_cover: payload.cover || null,
          p_last_one_image: payload.lastOneImage || null, p_last_one_desc: payload.lastOneDesc || null,
          p_manual: manualNew
        });
      }
      if (res.error) throw res.error;
      await this.refreshData();
      return getBoard(res.data && res.data.id);
    },

    async deleteBoard(id) {
      if (this.mode === 'local') {
        state.boards = state.boards.filter(function (b) { return b.id !== id; });
        state.draws = state.draws.filter(function (d) { return d.boardId !== id; });
        state.codes = state.codes.filter(function (c) { return c.boardId !== id; });
        state.coupons = state.coupons.filter(function (c) { return c.boardId !== id; });
        persist();
        return;
      }
      var cpRes = await this.sb.from('coupons').delete().eq('board_id', id).is('used_at', null);
      if (cpRes.error) throw cpRes.error;
      var res = await this.sb.from('boards').delete().eq('id', id);
      if (res.error) throw res.error;
      forgetClosedSold(id);
      await this.refreshData();
    },

    /* 모든 판·판매 기록을 0건으로 — 테스트 판 정리용 (관리자 전용)
       서버 함수 admin_clear_all_boards() 가 있으면 그것을 쓰고,
       없으면 관리자 RLS 권한으로 직접 지운다. */
    async clearAllBoards() {
      if (this.mode === 'local') {
        var counts = {
          boards: state.boards.length,
          draws: state.draws.length,
          deliveries: state.deliveries.length,
          claims: state.claims.length
        };
        state.boards = [];
        state.draws = [];
        state.deliveries = [];
        state.claims = [];
        /* 판에 묶인 미사용 뽑기권은 주인을 잃으므로 함께 정리 (모든 판 뽑기권은 유지) */
        state.coupons = state.coupons.filter(function (c) { return !(c.boardId && !c.usedAt); });
        persist();
        buildLocalViews();
        return counts;
      }
      var rpc = await this.sb.rpc('admin_clear_all_boards');
      if (!rpc.error) {
        forgetClosedSold();
        await this.refreshData();
        return rpc.data || {};
      }
      var detail = String(rpc.error.code || '') + ' ' + String(rpc.error.message || '');
      if (!/PGRST202|Could not find the function|schema cache|does not exist/i.test(detail)) {
        throw new Error(rpc.error.message || '전체 비우기에 실패했어요.');
      }
      /* 서버 함수가 아직 없을 때: 관리자 권한으로 자식 행부터 직접 삭제 */
      var steps = [
        { table: 'deliveries', col: 'id' },
        { table: 'draws', col: 'id' },
        { table: 'tickets', col: 'id' },
        { table: 'purchase_claims', col: 'id' }
      ];
      for (var i = 0; i < steps.length; i++) {
        var del = await this.sb.from(steps[i].table).delete().not(steps[i].col, 'is', null);
        if (del.error) throw new Error(steps[i].table + ' 삭제 실패: ' + (del.error.message || ''));
      }
      /* 판에 묶인 미사용 뽑기권은 판이 사라지면 '모든 판' 뽑기권으로 바뀌어 버리므로 먼저 지운다 */
      var cpDel = await this.sb.from('coupons').delete().is('used_at', null).not('board_id', 'is', null);
      if (cpDel.error) throw new Error('coupons 삭제 실패: ' + (cpDel.error.message || ''));
      var bdDel = await this.sb.from('boards').delete().not('id', 'is', null);
      if (bdDel.error) throw new Error('boards 삭제 실패: ' + (bdDel.error.message || ''));
      forgetClosedSold();
      await this.refreshData();
      return { mode: 'direct' };
    },

    /* 판매 기록 초기화 — 티켓·보관함(draws)·배송요청을 0건으로, 판은 다시 판매 중으로 */
    async resetBoard(id) {
      if (this.mode === 'local') {
        var b = getBoard(id);
        if (!b) return { mode: 'local', reset: 0 };
        var sold = openedCount(b);
        b.opens = [];
        b.status = 'open';
        state.draws = state.draws.filter(function (d) { return d.boardId !== id; });
        state.deliveries = state.deliveries.filter(function (d) { return d.boardId !== id; });
        persist();
        buildLocalViews();
        return { mode: 'local', reset: sold };
      }
      var curReset = getBoard(id);
      var wasClosed = !!(curReset && curReset.status !== 'open');
      forgetClosedSold(id);
      var res = await this.sb.rpc('admin_reset_board', { p_board_id: id });
      if (!res.error && wasClosed) {
        /* v4.3.7 — 종료됐던 판은 시드가 이미 공개됐으므로, 판매 초기화 뒤에는 새 시드로 다시 봉인한다.
           (sold = 0 · draws = 0 이 된 뒤라 admin_resize_board 가 안전하게 새 seed·seed_hash 를 만든다) */
        var bb = getBoard(id);
        if (bb) {
          var rr = await this.sb.rpc('admin_resize_board', {
            p_board_id: id, p_ticket_count: bb.tickets, p_tiers: bb.tiers, p_seed: null
          });
          if (rr.error && !isMissingRpc(rr.error)) console.warn('[reset] 시드 다시 봉인 실패', rr.error);
        }
      }
      if (res.error) {
        var detail = String(res.error.code || '') + ' ' + String(res.error.message || '');
        if (/PGRST202|Could not find the function|schema cache|does not exist/i.test(detail)) {
          /* 서버 함수가 아직 설치되지 않았으면: 관리자 권한(RLS)으로 같은 일을 직접 처리하고 설치 안내를 띄운다 */
          var d1 = await this.sb.from('deliveries').delete().eq('board_id', id);
          if (d1.error) throw d1.error;
          var d2 = await this.sb.from('draws').delete().eq('board_id', id);
          if (d2.error) throw d2.error;
          var t1 = await this.sb.from('tickets')
            .update({ status: 'available', buyer_id: null, buyer_name: null, grade: null, drawn_at: null })
            .eq('board_id', id);
          if (t1.error) throw t1.error;
          var b1 = await this.sb.from('boards').update({ status: 'open' }).eq('id', id);
          if (b1.error) throw b1.error;
          await this.refreshData();
          return { mode: 'direct', rpcMissing: true };
        }
        throw new Error(res.error.message || '판 초기화에 실패했어요.');
      }
      await this.refreshData();
      return { mode: 'rpc', rpcMissing: false, reset: res.data && res.data.reset };
    },

    async generateCodes(boardId, count, qty) {
      var made = [];
      var per = Math.max(1, Math.min(100, Number(qty) || 1));   /* 코드 1개당 뽑기권 장수 */
      if (this.mode === 'local') {
        for (var i = 0; i < count; i++) {
          var code, guard = 0;
          do { code = randomCode(); guard++; } while (guard < 60 && state.codes.some(function (c) { return c.code === code; }));
          state.codes.unshift({ code: code, boardId: boardId || null, createdAt: nowISO(), usedAt: null, usedN: null, qty: per, usedBy: null, demo: false });
          made.push(code);
        }
        persist();
        return made;
      }
      for (var k = 0; k < count; k++) made.push(randomCode());
      var rows = made.map(function (c) { return { code: c, board_id: boardId || null, qty: per }; });
      var res = await this.sb.from('exchange_codes').insert(rows);
      if (res.error) {
        var detail = String(res.error.code || '') + ' ' + String(res.error.message || '');
        if (/qty/i.test(detail) && /column|schema|cache|does not exist/i.test(detail)) {
          /* DB에 qty 컬럼이 아직 없을 때 — 1장은 예전처럼 발급하고 N장은 안내한다 */
          if (per > 1) {
            throw new Error('N장 코드는 DB 준비가 필요해요. 받으신 kujiking_multi_qty_code.txt 를 Supabase SQL Editor에서 한 번 실행해 주세요.');
          }
          res = await this.sb.from('exchange_codes').insert(made.map(function (c) { return { code: c, board_id: boardId || null }; }));
          if (res.error) throw res.error;
        } else {
          throw res.error;
        }
      }
      await this.loadAdmin();
      return made;
    },

    /* ---------- 교환 코드 확인 · N장 일괄 지급 (v4.2.5) ---------- */
    /* 코드를 소모하지 않고 '장수·대상 판·사용 여부'만 확인한다. */
    async codeInfo(code) {
      var key = normalizeCode(code);
      if (!key) return { ok: false, reason: 'empty', qty: 1 };
      if (this.mode === 'local') {
        var rec = state.codes.filter(function (c) { return normalizeCode(c.code) === key; })[0];
        if (!rec) return { ok: false, reason: 'not_found', qty: 1 };
        if (rec.usedAt) return { ok: false, reason: 'used', usedAt: rec.usedAt, qty: Number(rec.qty) || 1 };
        return { ok: true, qty: Number(rec.qty) || 1, boardId: rec.boardId || null };
      }
      var res = await this.sb.rpc('exchange_code_info', { p_code: key });
      if (res.error) {
        /* 서버 함수가 아직 없으면 예전 방식(서버가 코드를 직접 검사)으로 넘긴다 */
        if (isMissingRpc(res.error)) return { ok: false, reason: 'no_rpc', qty: 1 };
        throw new Error(res.error.message || '코드를 확인하지 못했어요.');
      }
      var d = res.data || {};
      return {
        ok: !!d.ok, reason: d.reason || '', qty: Number(d.qty) || 1,
        boardId: d.board_id || null, usedAt: d.used_at || null,
        /* v4.4.63 — 이 코드를 쓰면 함께 적립되는 배송비 결제분 포인트 */
        bonusPoints: Number(d.bonus_points) || 0
      };
    },

    /* 코드 1회 소모 → 뽑기권 qty장 일괄 지급 (로그인 필요) */
    async redeemCode(code, boardId) {
      var key = normalizeCode(code);
      if (!key) throw new Error('교환 코드를 입력해 주세요.');
      if (this.mode === 'local') {
        if (!state.me) throw new Error('로그인이 필요합니다.');
        var rec = state.codes.filter(function (c) { return normalizeCode(c.code) === key; })[0];
        if (!rec) throw new Error('등록되지 않은 코드예요. 코드를 다시 확인해 주세요.');
        if (rec.usedAt) throw new Error('이미 사용된 코드예요.');
        if (rec.boardId && boardId && rec.boardId !== boardId) throw new Error('이 코드는 다른 판 전용이에요.');
        var per = Math.max(1, Math.min(100, Number(rec.qty) || 1));
        rec.usedAt = nowISO();
        rec.usedBy = state.me.id;
        rec.usedN = null;
        var granted = grantLocalCoupons(state.me.id, rec.boardId || null, per, '교환 코드 ' + rec.code + ' · ' + per + '장 일괄 지급');
        persist();
        buildLocalViews();
        return { ok: true, qty: granted, boardId: rec.boardId || null, bonusPoints: 0 };
      }
      var res = await this.sb.rpc('redeem_exchange_code', { p_code: key, p_board_id: boardId || null });
      if (res.error) {
        var detail = String(res.error.code || '') + ' ' + String(res.error.message || '');
        if (/PGRST202|Could not find the function|schema cache/i.test(detail)) {
          throw new Error('N장 코드 지급은 서버 준비가 필요해요. 받으신 kujiking_multi_qty_code.txt 를 Supabase SQL Editor에서 한 번 실행해 주세요.');
        }
        throw new Error(res.error.message || '코드를 등록하지 못했어요.');
      }
      var data = res.data || {};
      /* v4.4.63 — Supabase 는 snake_case 로 돌려준다. 앱은 camelCase 로 쓴다. */
      data.bonusPoints = Number(data.bonus_points) || 0;
      if (data.points_balance != null) data.pointsBalance = Number(data.points_balance);
      return data;
    },

    async revokeCode(code) {
      if (this.mode === 'local') {
        state.codes = state.codes.filter(function (c) { return c.code !== code; });
        persist();
        return;
      }
      var res = await this.sb.from('exchange_codes').delete().eq('code', code);
      if (res.error) throw res.error;
      await this.loadAdmin();
    },

    subscribe() {
      if (!this.sb) return;
      if (this._subscribed) return;
      this._subscribed = true;
      live.status = 'connecting';
      /* v4.4.7 — 테이블마다 다르게 받는다.
         tickets(남이 뽑은 번호)는 전체 새로고침 없이 그 칸만 바로 칠하고,
         나머지(판·쿠폰·배송·굿즈)는 8초에 한 번으로 묶어 전체를 맞춘다. */
      var full = function (delay, gap) { return function () { requestFullSync(delay, gap); }; };
      try {
        this.sb.channel('kujiking-live')
          .on('postgres_changes', { event: '*', schema: 'public', table: 'tickets' }, function (payload) {
            /* 관리자 화면은 표가 많아 전체 새로고침으로 맞춘다 */
            if (ui.view !== 'admin' && liveApplyTicket(payload)) return;
            requestFullSync(400, 6000);
          })
          .on('postgres_changes', { event: '*', schema: 'public', table: 'boards' }, full(500, 8000))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'coupons' }, full(600, 8000))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'draws' }, full(600, 8000))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, full(600, 8000))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'purchase_claims' }, full(600, 8000))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'goods_items' }, full(600, 8000))
          .on('postgres_changes', { event: '*', schema: 'public', table: 'goods_orders' }, full(600, 8000))
          .subscribe(function (status) {
            live.status = status || 'unknown';
            /* 끊겼다가 다시 붙으면 그 사이 놓친 변경을 한 번에 따라잡는다 */
            if (status === 'SUBSCRIBED') requestFullSync(1500, 15000);
            else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') requestFullSync(800, 0);
          });
      } catch (e) { console.warn('[쿠지킹] 실시간 구독 실패', e); live.status = 'error'; }
    }
  };

  function mapClaim(c) {
    return {
      id: c.id, userId: c.user_id, boardId: c.board_id, channel: c.channel,
      orderNo: c.order_no, qty: c.qty, amount: c.amount, memo: c.memo,
      status: c.status, granted: c.granted, at: c.created_at,
      decidedAt: c.decided_at
    };
  }
  /* v4.5.67 — 운영자 → 회원 쪽지 (member_notes) */
  function mapNote(n) {
    return {
      id: n.id, title: n.title || '', body: n.body || '',
      isRead: !!n.is_read, readAt: n.read_at || '', createdAt: n.created_at,
      senderLabel: n.sender_label || '운영자'
    };
  }
  function mapDelivery(d) {
    return {
      id: d.id, userId: d.user_id, drawId: d.draw_id, boardId: d.board_id,
      itemLabel: d.item_label, grade: d.grade, recipient: d.recipient, phone: d.phone,
      postcode: d.postcode, address: d.address, memo: d.memo, carrier: d.carrier,
      /* v4.4.21 — 합배송 묶음(대표 1건 기록 + 묶인 draw id 목록).
         DB 컬럼(batch_draw_ids)이 아직 없으면 undefined → null 로 안전하게 둡니다. */
      batchDrawIds: Array.isArray(d.batch_draw_ids) ? d.batch_draw_ids : null,
      tracking: d.tracking, status: d.status, requestedAt: d.requested_at, shippedAt: d.shipped_at
    };
  }

  /* ---------- 굿즈샵 (v4.2.6) ---------- */
  function mapGoodsItem(g) {
    return {
      id: g.id, name: g.name || '', points: Number(g.points) || 0,
      stock: Math.max(0, Number(g.stock) || 0), image: g.image_url || '',
      description: g.description || '', active: g.active !== false,
      sort: Number(g.sort) || 0, createdAt: g.created_at, updatedAt: g.updated_at
    };
  }
  function mapGoodsOrder(o) {
    return {
      id: o.id, userId: o.user_id, itemId: o.item_id, itemName: o.item_name || '',
      itemImage: o.item_image || '', points: Number(o.points) || 0,
      recipient: o.recipient || '', phone: o.phone || '', postcode: o.postcode || '',
      address: o.address || '', memo: o.memo || '', carrier: o.carrier || '',
      tracking: o.tracking || '', status: o.status || '요청',
      createdAt: o.created_at, shippedAt: o.shipped_at,
      nickname: (o.profiles && o.profiles.nickname) || ''
    };
  }
  /* v4.6.18 — 관리자 '미신청 보관중 실물' 목록용 행 (draws + profiles.nickname·phone) */
  function mapHoldingDraw(d) {
    return {
      id: d.id, userId: d.user_id, boardId: d.board_id, n: d.n,
      grade: d.grade, tierLabel: d.tier_label || '', itemStatus: d.item_status || '보관중',
      points: Number(d.points) || 0, at: d.created_at,
      nickname: (d.profiles && d.profiles.nickname) || '',
      phone: (d.profiles && d.profiles.phone) || ''
    };
  }
  /* 교환 가능한 굿즈만 (관리자 화면에서는 숨김 포함 전체) — 화면 순서는 sort 오름차순 */
  function sortedGoodsItems() {
    return (state.goodsItems || []).slice().sort(function (a, b) {
      var sa = Number(a.sort) || 0, sb = Number(b.sort) || 0;
      if (sa !== sb) return sa - sb;
      return new Date(a.createdAt || 0) - new Date(b.createdAt || 0);
    });
  }
  function goodsItemsForShop() {
    return sortedGoodsItems().filter(function (g) { return g.active !== false; });
  }
  function getGoodsItem(id) {
    for (var i = 0; i < (state.goodsItems || []).length; i++) if (state.goodsItems[i].id === id) return state.goodsItems[i];
    return null;
  }
  /* 새 굿즈는 진열 맨 뒤로 — 기존 순서를 흐트러뜨리지 않는다 */
  function goodsNextSort() {
    var max = -1;
    (state.goodsItems || []).forEach(function (g) { max = Math.max(max, Number(g.sort) || 0); });
    return max + 1;
  }
  function goodsOrderStatusLabel(s) {
    return { '요청': '교환 완료 · 배송 준비', '출고완료': '출고 완료', '취소': '취소' }[s] || s || '-';
  }
  /* 굿즈 SQL을 아직 실행하지 않은 DB에서 나는 오류를 알아보기 쉬운 안내로 바꾼다 */
  function goodsErrText(e) {
    var m = errMsg(e);
    var raw = m + ' ' + String((e && (e.code || e.message)) || '');
    if (/PGRST205|PGRST202|Could not find the table|Could not find the function|schema cache|does not exist/i.test(raw)) {
      return '굿즈 기능 준비가 필요해요. Supabase SQL Editor에서 kujiking_goods_shop.sql(첨부한 kujiking_goods_shop.txt)을 한 번 실행해 주세요.';
    }
    return m;
  }

  function grantLocalCoupons(userId, boardId, qty, note) {
    var count = Math.max(1, Math.min(100, Number(qty) || 1));
    var board = boardId ? getBoard(boardId) : null;
    for (var i = 0; i < count; i++) {
      state.coupons.unshift({
        id: uid('cp'), userId: userId, boardId: boardId || null,
        kind: boardId ? 'board' : 'universal',
        label: board ? board.title + ' 전용 뽑기권' : '모든 판 뽑기권',
        note: note || '관리자 지급', grantedAt: nowISO(), usedAt: null, usedDrawId: null
      });
    }
    return count;
  }

  function buildLocalViews() {
    var uidNow = state.session ? state.session.userId : null;
    (state.boards || []).forEach(scrubPointCopy);
    if (Backend.mode === 'local') {
      state.me = uidNow ? userById(uidNow) : null;
      state.myCoupons = state.coupons.filter(function (c) { return c.userId === uidNow; })
        .sort(function (a, b) { return new Date(b.grantedAt) - new Date(a.grantedAt); });
      state.myDraws = state.draws.filter(function (d) { return d.userId === uidNow; })
        .sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
      state.myClaims = state.claims.filter(function (c) { return c.userId === uidNow; })
        .sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
      state.myDeliveries = state.deliveries.filter(function (d) { return d.userId === uidNow; })
        .sort(function (a, b) { return new Date(b.requestedAt) - new Date(a.requestedAt); });
      state.myGoodsOrders = state.goodsOrders.filter(function (o) { return o.userId === uidNow; })
        .sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });

      state.adminMembers = state.users.map(function (u) {
        return Object.assign({}, u, {
          couponCount: state.coupons.filter(function (c) { return c.userId === u.id && !c.usedAt; }).length,
          couponUsed: state.coupons.filter(function (c) { return c.userId === u.id && c.usedAt; }).length,
          drawCount: state.draws.filter(function (d) { return d.userId === u.id; }).length
        });
      });
      /* v4.4.53 — 데모 모드도 회원별 '포인트 지급 내역'을 draws 로 채운다 (point_logs 없음) */
      state.adminPointLogs = null;
      state.adminPointGains = state.draws.filter(function (d) { return d.itemStatus === '포인트지급' && Number(d.points) > 0; })
        .map(function (d) {
          return { id: d.id, userId: d.userId, boardId: d.boardId, n: d.n, grade: d.grade, tierLabel: d.tierLabel, points: Number(d.points) || 0, at: d.at };
        });
      state.adminPcDetailLoaded = true;
      /* v4.4.53 — 데모 모드에서도 코드 목록에 사용한 회원이 보이게 */
      state.adminCodeUsers = {};
      state.adminCouponUsed = {};
      (state.coupons || []).forEach(function (c) {
        if (c.usedAt && c.userId) state.adminCouponUsed[c.userId] = (state.adminCouponUsed[c.userId] || 0) + 1;
      });
      state.adminClaims = state.claims.slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); })
        .map(function (c) {
          var u = userById(c.userId);
          return Object.assign({}, c, { nickname: u ? u.nickname : '', phone: u ? u.phone : '' });
        });
      state.adminDeliveries = state.deliveries.slice().sort(function (a, b) { return new Date(b.requestedAt) - new Date(a.requestedAt); })
        .map(function (d) {
          var u = userById(d.userId);
          return Object.assign({}, d, { nickname: u ? u.nickname : '', phone: u ? u.phone : '' });
        });
      /* v4.4.29 — 데모(local) 모드도 포인트 전환(인형 미출고) 내역을 같은 모양으로 채운다 */
      state.adminPointConverts = state.draws
        .filter(function (d) { return d.itemStatus === '포인트전환'; })
        .slice()
        .sort(function (a, b) { return new Date(b.at) - new Date(a.at); })
        .slice(0, 300)
        .map(function (d) {
          var u = userById(d.userId);
          return {
            id: d.id, userId: d.userId, boardId: d.boardId, n: d.n, grade: d.grade,
            tierLabel: d.tierLabel || '', points: Number(d.points) || 0, at: d.at,
            /* v4.4.53 — 데모 모드도 '전환' 시각으로 표기 (전환은 그 자리에서 일어난다) */
            convertedAt: d.at,
            nickname: u ? (u.nickname || '') : '', phone: u ? (u.phone || '') : '',
            email: u ? (u.email || '') : ''
          };
        });
      /* v4.4.22 — 데모(local) 모드도 합배송 상품 목록을 같은 모양으로 보여 준다 */
      state.adminBatchDraws = {};
      (state.adminDeliveries || []).forEach(function (d) {
        if (!d.batchDrawIds || d.batchDrawIds.length < 2) return;
        d.batchDrawIds.forEach(function (id) {
          var dr = state.draws.filter(function (x) { return x.id === id; })[0];
          if (dr) state.adminBatchDraws[id] = dr;
        });
      });
      state.adminGoodsOrders = state.goodsOrders.slice().sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); })
        .map(function (o) {
          var u = userById(o.userId);
          return Object.assign({}, o, { nickname: u ? u.nickname : '' });
        });
      /* v4.6.18 — 데모(local) 모드도 '미신청 보관중 실물'을 같은 모양으로 채운다
         (item_status='보관중' · P상 제외, 당첨 최신순) */
      state.adminHoldingDraws = state.draws
        .filter(function (d) { return d.itemStatus === '보관중' && !isPointPrize(d); })
        .slice()
        .sort(function (a, b) { return new Date(b.at) - new Date(a.at); })
        .map(function (d) {
          var u = userById(d.userId);
          return {
            id: d.id, userId: d.userId, boardId: d.boardId, n: d.n,
            grade: d.grade, tierLabel: d.tierLabel || '', itemStatus: d.itemStatus,
            points: Number(d.points) || 0, at: d.at,
            nickname: u ? (u.nickname || '') : '', phone: u ? (u.phone || '') : ''
          };
        });
    }
  }

  /* ---------- 로컬 뽑기 (원자성 흉내) ---------- */
  function manualWithPreparing(manual, preparing) {
    var m = (manual && typeof manual === 'object') ? Object.assign({}, manual) : null;
    if (preparing) {
      m = m || {};
      m.preparing = true;
    } else if (m) {
      delete m.preparing;
    }
    return m;
  }
  /* 서버 boards.status CHECK 제약이 'open'/'closed' 뿐인 DB에서도 준비중을 저장할 수 있게,
     제약 위반이면 status='closed' + manual.preparing 플래그로 한 번 더 시도한다. */
  function isStatusCheckError(e) {
    var s = String((e && e.code) || '') + ' ' + String((e && e.message) || '') + ' ' + String((e && e.details) || '');
    return /23514|check constraint|violates check|board_status/i.test(s);
  }

  async function localDraw(args) {
    var board = getBoard(args.boardId);
    if (!board) throw new Error('판을 찾을 수 없습니다.');
    if (isPreparingBoard(board)) throw new Error('아직 오픈 준비 중인 판입니다.');
    if (board.status !== 'open') throw new Error('종료된 판입니다.');
    if (remaining(board) <= 0) throw new Error('이 판은 전량 소진되었어요.');

    var already = board.opens.filter(function (o) { return o.n === args.n; })[0];
    if (already) throw new Error('이미 판매된 번호예요. 다른 번호를 골라 주세요.');

    var source = null, demo = false;

    if (args.couponId) {
      var coupon = null;
      for (var i = 0; i < state.coupons.length; i++) {
        if (state.coupons[i].id === args.couponId) { coupon = state.coupons[i]; break; }
      }
      if (!coupon || coupon.userId !== (state.me && state.me.id)) throw new Error('사용할 수 없는 쿠폰입니다.');
      if (coupon.usedAt) throw new Error('이미 사용한 쿠폰입니다.');
      if (coupon.boardId && coupon.boardId !== board.id) throw new Error('이 쿠폰은 다른 판에서만 사용할 수 있습니다.');
      coupon.usedAt = nowISO();
      source = 'coupon';
    } else if (args.code) {
      var key = normalizeCode(args.code);
      if (!key) throw new Error('교환 코드를 입력해 주세요.');
      var rec = null;
      for (var j = 0; j < state.codes.length; j++) {
        if (normalizeCode(state.codes[j].code) === key) { rec = state.codes[j]; break; }
      }
      if (!rec) throw new Error('등록되지 않은 코드예요. 코드를 다시 확인해 주세요.');
      if (rec.usedAt) throw new Error('이미 사용된 코드예요 (' + formatDateTime(rec.usedAt) + ' · ' + rec.usedN + '번)');
      if (rec.boardId && rec.boardId !== board.id) {
        var other = getBoard(rec.boardId);
        throw new Error('이 코드는 다른 판(' + (other ? other.title : '삭제된 판') + ') 전용이에요.');
      }
      rec.usedAt = nowISO();
      rec.usedN = args.n;
      rec.usedBy = state.me ? state.me.id : null;
      source = 'code';
    } else if (args.usePoints) {
      /* v4.4.6 — 포인트로 뽑기: 판 1장 가격과 똑같은 포인트를 차감한다 */
      if (!state.me) throw new Error('포인트로 뽑으려면 로그인이 필요합니다.');
      var meU = userById(state.me.id);
      if (!meU) throw new Error('회원 정보를 찾을 수 없습니다. 다시 로그인해 주세요.');
      var priceP = Number(board.price) || 0;
      var balP = Number(meU.points) || 0;
      if (priceP <= 0) throw new Error('이 판은 포인트로 뽑을 수 없습니다.');
      if (balP < priceP) throw new Error('굿즈 포인트가 부족합니다. (필요 ' + fmt(priceP) + 'P · 보유 ' + fmt(balP) + 'P)');
      meU.points = balP - priceP;
      source = 'points';
    } else {
      throw new Error('뽑기권(쿠폰) · 교환 코드 · 굿즈 포인트 중 하나가 필요합니다.');
    }

    var map = (await getMapping(board)) || {};
    var grade = map[args.n] || board.tiers[board.tiers.length - 1].grade;
    var tier = tierOf(board, grade) || { label: '', points: 0 };
    var isLast = remaining(board) === 1;
    var name = state.me ? maskName(state.me.nickname) : '게스트';

    board.opens.unshift({
      n: args.n, grade: grade, at: nowISO(), name: name,
      userId: state.me ? state.me.id : null, demo: demo, last: isLast
    });

    var itemStatus = null;
    var points = 0;
    var pointsAward = Number(tier.points_awarded || 0);
    if (isPointTierRow(tier) || pointsAward > 0) {
      points = pointsAward > 0 ? pointsAward : Number(tier.points || 0);
      itemStatus = '포인트지급';
      if (state.me) {
        var u = userById(state.me.id);
        if (u) u.points = (Number(u.points) || 0) + points;
      }
    } else if (state.me) {
      itemStatus = '보관중';
    }

    var draw = {
      id: uid('d'), boardId: board.id, n: args.n,
      userId: state.me ? state.me.id : null,
      grade: grade, tierLabel: tier.label || '', points: points,
      itemStatus: itemStatus, source: source, at: nowISO(), deliveryId: null, last: isLast
    };
    state.draws.unshift(draw);

    /* 라스트원상 — 마지막 1장이면 라스트원 상품을 보관함에 한 행 더 넣는다 (로그인 상태에서만) */
    var lastOneWon = false;
    if (isLast && !board.lastOneWinnerName && (board.lastOneLabel || '').trim()) {
      lastOneWon = true;
      board.lastOneWinnerName = name;
      board.lastOneWonAt = nowISO();
      if (state.session) board.lastOneWinnerId = state.session.userId;
      if (state.me) {
        state.draws.unshift({
          id: uid('d'), boardId: board.id, n: 0,
          userId: state.me.id, grade: 'LAST', tierLabel: board.lastOneLabel || '라스트원상',
          points: 0, itemStatus: '보관중', source: source, at: nowISO(), deliveryId: null,
          last: true, lastOne: true
        });
      }
    }

    if (args.couponId) {
      var c2 = state.coupons.filter(function (c) { return c.id === args.couponId; })[0];
      if (c2) c2.usedDrawId = draw.id;
    }

    persist();
    buildLocalViews();

    return {
      grade: grade, tierLabel: tier.label || '', points: points,
      itemStatus: itemStatus, isLast: isLast, remaining: remaining(board),
      lastOneWon: lastOneWon,
      lastOneLabel: lastOneWon ? (board.lastOneLabel || '') : '',
      lastOneImage: lastOneWon ? (board.lastOneImage || '') : '',
      lastOneDesc: lastOneWon ? (board.lastOneDesc || '') : '',
      lastOneWinnerName: lastOneWon ? name : '',
      source: source, demo: demo, guest: !state.me,
      pointsBalance: state.me ? Number((userById(state.me.id) || {}).points || 0) : null
    };
  }

  /* =========================================================
     4. 모달
     ========================================================= */
  var modalRoot, modalPanel, modalShell, lastFocused = null;
  var confirmResolve = null;

  function openModal(html, opts) {
    opts = opts || {};
    /* v4.5.26 — 창이 새로 그려지면 이전 라스트원 폭죽 쇼는 바로 걷는다 */
    if (typeof kjFwStop === 'function') kjFwStop();
    modalRoot.hidden = false;
    modalShell.classList.remove('is-quake');
    /* v4.6.38 — 오리파 개봉 창 전용 크기·배경 클래스는 다른 창을 열 때 반드시 걷는다 */
    modalShell.classList.remove('is-oripa');
    modalShell.classList.toggle('wide', !!opts.wide);
    modalShell.classList.toggle('dark', !!opts.dark);
    modalShell.classList.toggle('is-drag', !!opts.dragLock);
    modalPanel.innerHTML = html;
    if (opts.resetScroll && modalShell) { try { modalShell.scrollTop = 0; } catch (e) {} }
    document.body.style.overflow = 'hidden';
    lastFocused = document.activeElement;
    if (!opts.keepFocus) {
      var f = modalPanel.querySelector('input,select,button');
      if (f && !opts.noAutofocus) setTimeout(function () { try { f.focus(); } catch (e) {} }, 40);
    }
  }
  function closeModal() {
    if (!modalRoot || modalRoot.hidden) return;
    /* 이미 뽑힌 결과를 종이·봉인 뒤에 숨긴 채로 닫지 않는다 — 먼저 개봉 연출로 보여준다 */
    if (ui.draw && ui.draw.step === 'peel' && ui.draw.result && !ui.draw.revealed) { peelSnap(); return; }
    if (ui.draw && ui.draw.step === 'seal' && ui.draw.result && !ui.draw.revealed) { sealSnap(); return; }
    /* 승격 연출 중에는 먼저 끝까지 보여준다 (한 번 더 누르면 닫힌다) */
    if (ui.draw && ui.draw.step === 'promote' && ui.draw.result) { ui.draw.promoSkip = true; return; }
    /* v4.3.0 — 연뽑을 다 까지 않고 창을 닫아도 판 상태가 빠지지 않게, 남은 결과를 지금 반영한다 */
    if (ui.draw && ui.draw.batch && ui.draw.results && ui.draw.results.length) {
      var cBoard = getBoard(ui.draw.boardId);
      if (cBoard) {
        ui.draw.results.forEach(function (r) { applyDrawOpenLocally(cBoard, r.n, r); });
        scheduleBackgroundRefresh(600);
      }
    }
    /* v4.5.26 — 모달을 닫으면 라스트원 대폭죽도 즉시 정리(타이머·캔버스 포함) */
    if (typeof kjFwStop === 'function') kjFwStop();
    /* v4.6.38 — 오리파 개봉 창의 드래그 이벤트·폭죽·효과음을 함께 정리한다 */
    if (typeof oripaPeelTeardown === 'function') oripaPeelTeardown();
    closePostcodeLayer();
    modalRoot.hidden = true;
    modalPanel.innerHTML = '';
    document.body.style.overflow = '';
    ui.draw = null;
    signupSmsStopTimer();
    if (confirmResolve) { var p = confirmResolve; confirmResolve = null; p(false); }
    if (lastFocused && lastFocused.focus) { try { lastFocused.focus(); } catch (e) {} }
  }

  /* =========================================================
     v4.4.58 — 배송 상품 이미지 확대(라이트박스)
     관리자 배송 요청 · 내 보관함 · 굿즈 배송의 썸네일을 누르면
     화면 가득, 잘림 없이(object-fit:contain) 큰 이미지를 보여 준다.
     ========================================================= */
  var lightboxEl = null, lightboxLastFocus = null;
  /* 썸네일 span 에 붙는 확대용 data 속성 — 상품명·판·등급을 캡션으로 함께 넘긴다 */
  function zoomAttrs(opt) {
    opt = opt || {};
    if (!opt.src) return '';
    return ' data-action="zoom-image" role="button" tabindex="0"' +
      ' data-src="' + h(opt.src) + '"' +
      ' data-name="' + h(opt.name || '당첨 상품') + '"' +
      ' data-board="' + h(opt.board || '') + '"' +
      ' data-mark="' + h(opt.mark || '') + '"' +
      ' data-color="' + h(opt.color || '') + '"' +
      ' aria-label="' + h((opt.name || '당첨 상품') + ' 이미지 크게 보기') + '"';
  }
  function closeImageLightbox() {
    if (!lightboxEl || lightboxEl.hidden) return;
    lightboxEl.hidden = true;
    var img = $('#imgLightboxImg');
    if (img) img.removeAttribute('src');
    document.body.style.overflow = (modalRoot && !modalRoot.hidden) ? 'hidden' : '';
    if (lightboxLastFocus && lightboxLastFocus.focus) { try { lightboxLastFocus.focus(); } catch (e) {} }
    lightboxLastFocus = null;
  }
  function openImageLightbox(el) {
    var src = el && el.getAttribute('data-src');
    if (!src) return;
    if (!lightboxEl) lightboxEl = $('#imgLightbox');
    if (!lightboxEl) return;
    var img = $('#imgLightboxImg');
    var name = el.getAttribute('data-name') || '당첨 상품';
    var board = el.getAttribute('data-board') || '';
    var mark = el.getAttribute('data-mark') || '';
    var color = el.getAttribute('data-color') || '';
    var capName = $('#imgLightboxName');
    var capBoard = $('#imgLightboxBoard');
    var capGrade = $('#imgLightboxGrade');
    if (img) {
      img.setAttribute('src', src);
      img.setAttribute('alt', name + ' 상품 이미지');
    }
    if (capName) capName.textContent = name;
    if (capBoard) capBoard.textContent = board;
    if (capGrade) {
      capGrade.textContent = mark;
      capGrade.style.background = color || 'var(--gold)';
      capGrade.hidden = !mark;
    }
    lightboxLastFocus = el;
    document.body.style.overflow = 'hidden';
    lightboxEl.hidden = false;
    var closeBtn = lightboxEl.querySelector('.img-lightbox-close');
    if (closeBtn) setTimeout(function () { try { closeBtn.focus({ preventScroll: true }); } catch (e) {} }, 30);
  }

  /* ---------- 주소 검색 (카카오/다음 우편번호, API 키 불필요) ---------- */
  /* t1.daumcdn.net 은 2026-11-30 종료 예정 → t1.kakaocdn.net 먼저, 안 되면 기존 도메인 */
  var POSTCODE_SRCS = [
    'https://t1.kakaocdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js',
    'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js'
  ];
  var daumPostcodeLoading = null;

  function postcodeNS() {
    if (window.kakao && window.kakao.Postcode) return window.kakao.Postcode;
    if (window.daum && window.daum.Postcode) return window.daum.Postcode;
    return null;
  }

  function loadPostcodeScript(src) {
    return new Promise(function (resolve) {
      var settled = false;
      function finish(ok) { if (settled) return; settled = true; resolve(ok); }
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { finish(!!postcodeNS()); };
      s.onerror = function () { finish(false); };
      document.head.appendChild(s);
      setTimeout(function () { finish(!!postcodeNS()); }, 8000);
    });
  }

  function loadDaumPostcode() {
    if (postcodeNS()) return Promise.resolve(true);
    if (daumPostcodeLoading) return daumPostcodeLoading;
    daumPostcodeLoading = loadPostcodeScript(POSTCODE_SRCS[0]).then(function (ok) {
      if (ok) return true;
      return loadPostcodeScript(POSTCODE_SRCS[1]);
    }).then(function (ok) {
      if (!ok) daumPostcodeLoading = null; /* 다음 시도 때 다시 받도록 */
      return ok;
    });
    return daumPostcodeLoading;
  }

  function closePostcodeLayer() {
    var layer = document.getElementById('postcodeLayer');
    if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
  }

  function openPostcodeLayer(form) {
    if (!form) return;
    if (document.getElementById('postcodeLayer')) return;
    var layer = document.createElement('div');
    layer.id = 'postcodeLayer';
    layer.className = 'postcode-layer';
    layer.setAttribute('role', 'dialog');
    layer.setAttribute('aria-modal', 'true');
    layer.setAttribute('aria-label', '주소 검색');
    layer.innerHTML =
      '<div class="postcode-frame">' +
        '<div class="postcode-head"><b>주소 검색</b>' +
          '<button type="button" class="postcode-close" data-action="close-postcode" aria-label="주소 검색 닫기">✕</button>' +
        '</div>' +
        '<div class="postcode-body" data-role="postcode-body">' +
          '<p class="postcode-loading">주소 검색을 불러오는 중…</p>' +
        '</div>' +
      '</div>';
    document.body.appendChild(layer);

    var body = layer.querySelector('[data-role="postcode-body"]');
    loadDaumPostcode().then(function (ok) {
      if (!document.getElementById('postcodeLayer') || !body) return;
      if (!ok) {
        body.innerHTML = '<div class="postcode-loading">주소 검색을 불러오지 못했어요.<br>' +
          '인터넷 연결을 확인하고 다시 눌러주세요.<br>우편번호·주소는 직접 입력해도 됩니다.</div>';
        return;
      }
      body.innerHTML = '';
      try {
        var PostcodeCtor = postcodeNS();
        new PostcodeCtor({
          width: '100%',
          height: '100%',
          oncomplete: function (data) {
            var base = data.userSelectedType === 'R'
              ? (data.roadAddress || data.autoRoadAddress || '')
              : (data.jibunAddress || data.autoJibunAddress || '');
            if (data.userSelectedType === 'R' && data.buildingName) base += ' (' + data.buildingName + ')';
            var pc = form.querySelector('input[name="postcode"]');
            var addr = form.querySelector('input[name="address"]');
            var det = form.querySelector('input[name="detail"]');
            if (pc) pc.value = data.zonecode || '';
            if (addr) addr.value = base;
            closePostcodeLayer();
            if (det) { try { det.focus(); } catch (e) {} }
          },
          onclose: function () { closePostcodeLayer(); }
        }).embed(body);
        var ifr = body.querySelector('iframe');
        if (ifr) {
          ifr.style.width = '100%';
          ifr.style.height = '100%';
          ifr.style.border = '0';
          ifr.style.display = 'block';
        }
      } catch (e) {
        body.innerHTML = '<div class="postcode-loading">주소 검색을 열지 못했어요.<br>우편번호·주소를 직접 입력해 주세요.</div>';
      }
    });
  }

  function confirmDialog(opts) {
    return new Promise(function (resolve) {
      openModal(
        '<h2 class="modal-title" id="modalTitle">' + h(opts.title) + '</h2>' +
        '<p class="modal-sub">' + (opts.message || '') + '</p>' +
        '<div class="modal-actions">' +
        '<button class="btn btn-outline" data-action="confirm-no">' + h(opts.cancelLabel || '취소') + '</button>' +
        '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" data-action="confirm-yes">' + h(opts.confirmLabel || '확인') + '</button>' +
        '</div>'
      );
      confirmResolve = resolve;
    });
  }

  /* =========================================================
     4-2. 홈 첫 진입 팝업 — 갸루 치이카와 쿠지 '완판 감사' (v4.4.56)
     ---------------------------------------------------------
     · 갸루 치이카와 쿠지가 완판되어, 홈 첫 진입 시
       감사 인사 + 1~2일 내 재오픈 안내를 한 장 카드로 띄운다.
       (v4.4.32 의 2장 슬라이드 이벤트 팝업을 이 팝업으로 교체)
     · #/board/… 같은 상세 URL 로 바로 들어온 방문자에게는 방해하지 않는다(홈에서만).
     · 회원가입·약관·코드입력·뽑기·주소검색 창이 떠 있으면 겹치지 않게
       그 창이 닫힌 뒤에 띄운다(최대 30초 기다리고, 그래도 안 되면 이번 방문은 넘긴다).
     · '오늘 하루 보지 않기' → 24시간 숨김(localStorage).
       키는 새로 쓴다 — kuji_popup_gyaru_soldout_hide_until.
       예전 이벤트 팝업을 이미 '오늘 하루 보지 않기' 한 손님에게도
       이 완판 감사 팝업은 보이게 하려는 것.
     · 메인 CTA = 팝업을 닫고 홈의 '지금 열린 쿠지판' 목록으로 이동.
     · v4.4.57 — 대표 이미지가 아이폰에 이전 이미지로 캐시돼 보이던 문제.
       index.html 의 img src 를 새 파일명(soldout-usagi.jpg?v=4.4.57)으로 바꿔
       브라우저·CDN 캐시를 우회한다.
     ========================================================= */
  var GS_POPUP_HIDE_KEY = 'kuji_popup_gyaru3_open_hide_until';
  var GS_POPUP_HIDE_MS = 24 * 60 * 60 * 1000;                    /* 오늘 하루 보지 않기 = 24시간 */
  var GS_POPUP_DELAY_MS = 450;                                   /* 홈이 그려진 뒤 살짝 뒤에 */
  var GS_POPUP_RETRY_MS = 900;
  var GS_POPUP_RETRY_MAX = 34;                                   /* 다른 창을 기다리는 상한(약 30초) */
  var gsPopup = {
    el: null, card: null,
    shown: false, tries: 0, timer: null, lastFocus: null
  };

  function gsPopupHiddenUntil() {
    var raw = null;
    try { raw = window.localStorage.getItem(GS_POPUP_HIDE_KEY); } catch (e) { return 0; }
    var until = Number(raw);
    return isFinite(until) && until > 0 ? until : 0;
  }
  function gsPopupSnoozed() {
    return gsPopupHiddenUntil() > Date.now();
  }
  function gsPopupOpen() {
    return !!(gsPopup.el && !gsPopup.el.hidden);
  }
  /* 다른 창이 떠 있나 — 있으면 팝업은 양보한다 */
  function gsPopupBusy() {
    if (modalRoot && !modalRoot.hidden) return true;
    if (document.getElementById('postcodeLayer')) return true;
    if (ui.draw) return true;
    return false;
  }

  /* 팝업 안에서 Tab 이 갈 수 있는 요소 */
  function gsPopupFocusables() {
    if (!gsPopup.el) return [];
    return Array.prototype.slice.call(gsPopup.el.querySelectorAll('button, a[href]'))
      .filter(function (n) { return !n.disabled && n.offsetParent !== null; });
  }

  function openGsPopup() {
    if (!gsPopup.el || gsPopupOpen()) return;
    if (ui.view !== 'home') return;
    if (gsPopupBusy()) return;
    gsPopupApplyDeal();
    gsPopup.el.hidden = false;
    gsPopup.el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-evt-popup');
    gsPopup.lastFocus = document.activeElement;
    if (gsPopup.card) { try { gsPopup.card.focus(); } catch (e) {} }
  }

  function closeGsPopup() {
    if (!gsPopup.el || gsPopup.el.hidden) return;
    gsPopup.el.hidden = true;
    gsPopup.el.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-evt-popup');
    var back = gsPopup.lastFocus;
    gsPopup.lastFocus = null;
    if (back && back.focus) { try { back.focus(); } catch (e) {} }
  }

  /* 오늘 하루 보지 않기 — 24시간 저장하고 닫는다 */
  function snoozeGsPopup() {
    try { window.localStorage.setItem(GS_POPUP_HIDE_KEY, String(Date.now() + GS_POPUP_HIDE_MS)); } catch (e) {}
    closeGsPopup();
  }

  /* 메인 CTA — 팝업을 닫고 '갸루 치이카와 3탄' 판 상세로 이동 (v4.5.56) */
  var GS_POPUP_BOARD_ID = 'b6b11bf8-9b19-47a9-8ed3-a514de1c4afc';

  /* v4.5.68 — 팝업 문구를 핫딜 기한에 맞춰 바꿔 쓴다.
     DB app_settings.board_events[<3탄 id>].until 이 지나면 "오늘 밤 12시까지" 문구를 걷어낸다.
     그 시각이 지났는데도 자정까지라고 써 두면 손님에게 거짓말이 된다. */
  function gsPopupApplyDeal() {
    if (!gsPopup.el) return;
    var map = (state && state.settings && state.settings.boardEvents) || {};
    var raw = map[GS_POPUP_BOARD_ID] || {};
    var until = raw.until ? Date.parse(raw.until) : 0;
    var live = !(isFinite(until) && until > 0 && Date.now() >= until);
    var title = document.getElementById('gsPopupTitle');
    var text = document.getElementById('gsPopupText');
    if (title) {
      var t = title.getAttribute(live ? 'data-deal-title' : 'data-after-title');
      if (t) title.textContent = t;
    }
    if (text) {
      var tx = text.getAttribute(live ? 'data-deal-text' : 'data-after-text');
      if (tx) text.textContent = tx;
    }
  }
  function goGsPopup(e) {
    if (e && e.preventDefault) e.preventDefault();
    closeGsPopup();
    location.hash = '#/board/' + GS_POPUP_BOARD_ID;
  }

  function scheduleGsPopup(delay) {
    if (!gsPopup.el || gsPopup.shown) return;
    if (gsPopup.timer) return;
    gsPopup.timer = setTimeout(tryShowGsPopup, delay == null ? GS_POPUP_DELAY_MS : delay);
  }

  function tryShowGsPopup() {
    gsPopup.timer = null;
    if (!gsPopup.el || gsPopup.shown) return;
    if (!ui.ready || ui.view !== 'home') return;
    if (gsPopupSnoozed()) { gsPopup.shown = true; return; }
    if (gsPopupBusy()) {
      gsPopup.tries += 1;
      if (gsPopup.tries >= GS_POPUP_RETRY_MAX) { gsPopup.shown = true; return; }
      gsPopup.timer = setTimeout(tryShowGsPopup, GS_POPUP_RETRY_MS);
      return;
    }
    gsPopup.shown = true;
    openGsPopup();
  }

  /* =========================================================
     5. 라우팅
     ========================================================= */
  function parseRoute() {
    var raw = (location.hash || '#/').replace(/^#\/?/, '');
    var parts = raw.split('/').filter(Boolean);
    var seg = parts[0] || 'home';
    /* v4.5.25 — #/board/<id>/pay : 판 상세를 열고 카드결제 카드로 내려간다(홈 '뽑기권구매 · 홈페이지') */
    if (seg === 'board') return { view: 'board', id: parts[1] || null, pay: parts[2] === 'pay' };
    if (seg === 'my') return { view: 'my', id: null };
    if (seg === 'goods') return { view: 'goods', id: null };
    if (seg === 'winners') return { view: 'winners', id: parts[1] || null };
    if (seg === 'fairness') return { view: 'fairness', id: parts[1] || null };
    if (seg === 'admin') return { view: 'admin', id: null };
    return { view: 'home', id: null };
  }

  /* v4.4.47 — 화면 전환 시 맨 위로
     · 사용자 지적: “하단을 누르면 그 다음 페이지도 하단으로 가니까”
     · 화면(라우트)이 실제로 바뀔 때만 올린다.
       같은 판 안의 탭 전환·모달·실시간 새로고침은 route() 를 타지 않으므로 튀지 않는다.
     · iOS Safari 는 hashchange 직후 이전 스크롤을 바로 되돌리는 경우가 있어
       렌더 뒤 다음 프레임·120ms 뒤 한 번 더 맞 준다. */
  var lastRouteKey = '';
  var scrollRetryTimer = null;
  function scrollPageTop() {
    var apply = function () {
      try { window.scrollTo(0, 0); } catch (e) {}
      if (document.documentElement) document.documentElement.scrollTop = 0;
      if (document.body) document.body.scrollTop = 0;
    };
    apply();
    if (scrollRetryTimer) { clearTimeout(scrollRetryTimer); scrollRetryTimer = null; }
    if (window.requestAnimationFrame) {
      window.requestAnimationFrame(function () {
        apply();
        scrollRetryTimer = setTimeout(apply, 120);
      });
    } else {
      scrollRetryTimer = setTimeout(apply, 60);
    }
  }

  function route() {
    /* v4.5.73 — 부팅 전(데이터 로드 전) hashchange 가 들어오면 그리지 않는다.
       재설정 링크로 들어올 때 supabase-js 가 URL 해시를 지우며 hashchange 를 쏘는데,
       그 순간 state 가 아직 없어 renderHome 이 터졌다(콘솔 오류). 부팅 뒤 init() 이 다시 부른다. */
    if (!ui.ready || !state) return;
    var r = parseRoute();
    ui.view = r.view;
    if (r.view === 'board') {
      /* 상단·하단 메뉴의 '뽑기판'(#/board)은 직전에 보던 판을 그대로 연다.
         (예전에는 무조건 firstBoard() 로 되돌아가 갸루 판이 계속 열렸다) */
      var board = r.id ? getBoard(r.id) : (getBoard(ui.boardId) || firstBoard());
      /* v4.5.37 — 숨김 판은 손님에게 열지 않는다(직접 URL 포함). 관리자는 관리 목적으로 연다. */
      if (board && isHiddenBoard(board) && !isAdminUnlocked()) {
        if (r.id) toast('판을 찾을 수 없어요');
        board = null;
      }
      if (!board) ui.view = 'home';
      else ui.boardId = board.id;
    }
    if (r.view === 'fairness' && r.id && getBoard(r.id)) ui.fairnessBoardId = r.id;
    if (r.view === 'winners' && r.id) ui.winnersBoardId = r.id;

    $$('[data-view]').forEach(function (el) {
      el.classList.toggle('active', el.getAttribute('data-view') === ui.view);
    });
    if (ui.view !== 'board') document.body.classList.remove('has-store-bar');
    /* v4.4.2 — 관리자 화면에서는 '쿠폰 구매하기' 버튼을 감춘다 */
    document.body.classList.toggle('hide-coupon-fab', ui.view === 'admin');
    $$('.main-nav a').forEach(function (a) {
      a.classList.toggle('active', a.getAttribute('data-nav') === ui.view);
    });
    setMenu(false);
    if (modalRoot && !modalRoot.hidden) closeModal();
    if (r.view !== 'board') { stopQueue(); queue.data = null; }
    var routeKey = ui.view + '|' +
      (ui.view === 'board' ? (ui.boardId || '')
        : ui.view === 'fairness' ? (ui.fairnessBoardId || '')
        : ui.view === 'winners' ? (ui.winnersBoardId || '')
        : '');
    var prevRouteKey = lastRouteKey;
    var routeChanged = routeKey !== lastRouteKey;
    lastRouteKey = routeKey;
    if (routeChanged) {
      /* 화면을 새로 그리므로 미뤄 둔 알림은 내린다 */
      live.deferred = false;
      var liveHint = document.getElementById('kjLiveHint');
      if (liveHint) liveHint.hidden = true;
      scrollPageTop();
      if (prevRouteKey) ttPage();
      if (ui.view === 'board' && ui.boardId) {
        var tb = getBoard(ui.boardId);
        if (tb) ttTrack('ViewContent', {
          content_type: 'product',
          content_id: tb.id,
          content_name: tb.title,
          value: Number(tb.price) || 0,
          currency: 'KRW'
        });
      }
    }
    renderView();
    if (routeChanged) scrollPageTop();
    renderHeader();
    /* v4.5.25 — 홈의 '뽑기권구매 · 홈페이지'는 판 상세의 카드결제 카드로 바로 내려간다 */
    if (r.view === 'board' && r.pay) scrollToPayCard();
    /* v4.4.56 — 홈으로 들어오면 완판 감사 팝업을 한 번 띄우고, 홈을 벗어나면 닫는다 */
    if (ui.view !== 'home') closeGsPopup();
    else scheduleGsPopup(GS_POPUP_DELAY_MS);
    /* v4.6.10 — 공정성 검증 화면도 지난 판의 판매 수를 쓰므로 내역을 미리 채워 둔다(한 번만·캐시) */
    if (ui.view === 'fairness') ensureClosedSold();
  }

  function ttPage() {
    try { if (window.ttq && typeof window.ttq.page === 'function') window.ttq.page(); } catch (e) {}
  }
  function ttTrack(ev, props) {
    try { if (window.ttq && typeof window.ttq.track === 'function') window.ttq.track(ev, props || {}); } catch (e) {}
  }

  /* v4.5.25 — 판 상세의 카드결제 카드로 이동(부드럽게 내려가 잠깐 강조) */
  function scrollToPayCard() {
    var go = function () {
      var pc = $('#payCard');
      if (!pc || pc.hidden) return;
      /* v4.5.74 — 결제 카드는 하단 시트 안에 있으므로 시트를 열어서 보여준다 */
      openPaySheet();
      pc.classList.remove('is-flash');
      void pc.offsetWidth;
      pc.classList.add('is-flash');
      setTimeout(function () { pc.classList.remove('is-flash'); }, 1500);
    };
    setTimeout(go, 260);
  }

  /* =========================================================
     6.5 v4.4.7 — 실시간 반영 · 렌더 부담 줄이기
     -------------------------------------------------
     “홈페이지에 렉이 있고, 누가 뽑아도 늦게 보인다” 대응.
     예전에는 tickets 한 줄이 바뀔 때마다 refreshData()(서버 왕복 4~11번)와
     renderAll()(번호판 300칸·판매 내역·상품 카드 전부 다시 그리기)을 통째로
     돌렸습니다. 이제는
       · tickets 이벤트 → 그 번호 칸·카운터만 바로 칠하기 (서버 안 기다림)
       · 판 화면을 보는 동안 5초마다 가벼운 조회로 놓친 변경 따라잡기
       · 전체 새로고침은 8초에 한 번으로 묶기
     로 동작합니다.
     ========================================================= */
  var live = {
    status: 'off',
    lastEventAt: 0,
    lastFullAt: 0,
    fullTimer: null,
    busy: false,
    pollTimer: null,
    pollAt: 0,
    polls: 0,
    applied: 0,
    deferred: false   /* v4.5.98 — 화면을 갈아끼우지 않고 데이터만 받아 둔 상태 */
  };

  /* v4.5.98 — 같은 내용이면 innerHTML 을 다시 칠하지 않는다.
     실시간 새로고침이 목록을 통째로 갈아끼우면 iOS 사파리가 스크롤을 맨 위로
     되돌리고 이미지를 다시 디코딩해 '튐·버벅임'이 생긴다. 내용 서명이 같으면 그대로 둔다. */
  function paintHTML(el, html, key) {
    if (!el) return false;
    var sig = key == null ? html : key;
    if (el._kjHTML === sig) return false;
    el._kjHTML = sig;
    el.innerHTML = html;
    return true;
  }

  /* data-live="키" 자리에 들어 있는 숫자만 갈아 끼운다 */
  function liveSetText(scope, key, value) {
    if (!scope) return;
    var nodes = scope.querySelectorAll('[data-live="' + key + '"]');
    for (var i = 0; i < nodes.length; i++) {
      if (key === 'fill') nodes[i].style.width = value + '%';
      else nodes[i].textContent = value;
    }
  }

  function liveOpenIndex(opens, n) {
    for (var i = 0; i < opens.length; i++) if (Number(opens[i].n) === n) return i;
    return -1;
  }

  /* 뽑힌 번호 한 칸만 다시 칠한다 — 판 화면을 보고 있을 때만 */
  function livePaintCell(board, n, opened, flash) {
    if (!board || ui.view !== 'board') return;
    var cur = getBoard(ui.boardId);
    if (!cur || cur.id !== board.id) return;
    var grid = $('#ticketGrid');
    if (!grid) return;
    var cell = grid.querySelector('.ticket[data-n="' + n + '"]');
    if (!cell) return;
    var o = null;
    if (opened) {
      var idx = liveOpenIndex(board.opens || [], n);
      if (idx < 0) return;
      o = board.opens[idx];
    }
    if (opened && cell.classList.contains('is-open') && !flash) return;
    if (!opened && !cell.classList.contains('is-open')) return;
    cell.outerHTML = ticketCellHTML(n, o, !!flash);
    /* 방금 뽑힌 칸을 잡깐 반짝여 누가 뽑았는지 바로 보이게 */
    if (flash) {
      setTimeout(function () {
        var el = grid.querySelector('.ticket[data-n="' + n + '"].is-live');
        if (el) el.classList.remove('is-live');
      }, 1600);
    }
  }

  /* 상품 카드의 그 등급 잔여 수만 고친다 */
  function livePatchPrize(board, grade) {
    if (!board || !grade) return;
    /* v4.6.42 — 다른 판에서 팔린 기록이 지금 보고 있는 판의 같은 등급 카드 숫자를
       덮어쓰지 않게 한다(예: 야호 2탄 판매 → 보고 있던 오리파 P상 카드가 355/370). */
    if (ui.view !== 'board') return;
    var cur = getBoard(ui.boardId);
    if (!cur || cur.id !== board.id) return;
    var panel = $('#prizesPanel');
    if (!panel) return;
    var card = panel.querySelector('.prize-card[data-grade="' + grade + '"]');
    if (!card) return;
    var tier = (board.tiers || []).filter(function (t) { return String(t.grade) === String(grade); })[0];
    if (!tier) return;
    var soldN = (board.opens || []).filter(function (o) { return o.grade === grade; }).length;
    var count = Number(tier.count) || 0;
    var leftN = Math.max(0, count - soldN);
    var span = card.querySelector('.prize-left');
    if (span) {
      span.textContent = leftN === 0 ? '품절' : fmt(leftN) + '/' + fmt(count);
      span.classList.toggle('is-soldout', leftN === 0);
    }
    card.classList.toggle('is-out', leftN === 0);
  }

  /* 판매 내역 맨 위에 한 줄만 붙인다 (300줄 전체 다시 그리기 방지) */
  function liveSalesAppend(board, entry) {
    if (!entry || !board) return;
    if (ui.view !== 'board') return;
    var cur = getBoard(ui.boardId);
    if (!cur || cur.id !== board.id) return;
    var el = $('#salesPanel');
    if (!el) return;
    var list = el.querySelector('.sales-list');
    if (!list) { el._kjSig = null; el._kjSale = null; el._kjSeen = null; renderSalesPanel(board); return; }
    var seen = el._kjSeen || (el._kjSeen = {});
    if (seen[entry.n]) return;
    seen[entry.n] = 1;
    list.insertAdjacentHTML('afterbegin', salesRowHTML(board, entry));
    var domCount = list.children.length;
    var stats = el.querySelector('.sales-stats');
    if (stats && !isClosedBoard(board)) stats.innerHTML = '<span>판매 <b>' + fmt(domCount) + '</b>장</span><span>남은 <b>' + fmt(remaining(board)) + '</b>장</span>';
    el._kjSale = { board: board.id, count: domCount };
    el._kjSig = board.id + '|' + domCount + '|' + Math.floor(Date.now() / 60000);
  }

  /* 남은 장수·판매 수·진행률·카드 수량만 다시 칠한다 (전체 다시 그리기 없음) */
  function liveSyncCounters(board) {
    if (!board) return;
    var left = remaining(board), sold = openedCount(board);
    var pct = board.tickets ? Math.round(sold / board.tickets * 100) : 0;

    if (ui.view === 'board') {
      var cur = getBoard(ui.boardId);
      if (cur && cur.id === board.id) {
        paintGridCounters(board);
        var hero = $('#boardHero');
        liveSetText(hero, 'left', fmt(left));
        liveSetText(hero, 'sold', fmt(sold));
        liveSetText(hero, 'pct', pct + '% 진행');
        liveSetText(hero, 'fill', pct);
        var sw = $('#boardSwitch');
        if (sw) {
          var chip = sw.querySelector('[data-board="' + board.id + '"]');
          if (chip) {
            var small = chip.querySelector('small');
            if (small) small.textContent = fmt(left) + '장';
          }
        }
      }
    } else if (ui.view === 'home') {
      /* v4.5.92 — 판 하나가 완판되면 그룹 판 수가 줄어드니 요약도 다시 칠한다 */
      paintHomeStats();
      var card = document.querySelector('#boardList .board-card[data-board="' + board.id + '"]');
      if (card) {
        liveSetText(card, 'left', fmt(left));
        liveSetText(card, 'fill', pct);
      }
      renderLiveTicker();
      renderWinnersShowcase();
    }
  }

  /* 실시간 tickets 이벤트 한 건을 화면 상태에 바로 반영한다. 반영했으면 true */
  function liveApplyTicket(payload) {
    if (!payload) return false;
    var rec = payload.new || payload.record || null;
    if (!rec || !rec.board_id) return false;
    var board = getBoard(rec.board_id);
    if (!board) return false;
    var n = Number(rec.n);
    if (!(n > 0)) return false;
    var opens = board.opens || (board.opens = []);
    var idx = liveOpenIndex(opens, n);
    live.lastEventAt = Date.now();
    if (rec.status === 'sold') {
      var entry = {
        n: n, grade: rec.grade || '', at: rec.drawn_at || nowISO(),
        name: rec.buyer_name || '익명', avatar: rec.buyer_avatar || null,
        userId: null, demo: false, last: !!rec.is_last
      };
      if (idx >= 0) opens[idx] = Object.assign({}, opens[idx], entry);
      /* 목록은 최신순 — 실시간 판매 줄(renderLiveTicker)이 앞 4개를 쓴다 */
      else opens.unshift(entry);
    } else if (idx >= 0) {
      /* 상태가 'sold' 가 아니면 취소·초기화된 번호 — status 를 알 수 없는 payload 면 손대지 않는다 */
      if (!rec.status) return false;
      opens.splice(idx, 1);
    } else {
      return true;   /* 이미 반영된 변경 — 화면은 그대로 */
    }
    live.applied++;
    livePaintCell(board, n, rec.status === 'sold', true);
    livePatchPrize(board, rec.grade);
    liveSyncCounters(board);
    if (rec.status === 'sold') liveSalesAppend(board, (board.opens || [])[liveOpenIndex(board.opens || [], n)]);
    return true;
  }

  /* 전체 새로고침은 한 번에 묶어서 — 이벤트가 몰려도 서버를 두드리지 않는다 */
  function requestFullSync(delay, minGap) {
    if (Backend.mode !== 'supabase') return;
    if (live.fullTimer) return;
    var gap = minGap == null ? 8000 : Number(minGap) || 0;
    var since = live.lastFullAt ? Date.now() - live.lastFullAt : 1e9;
    var wait = Math.max(Number(delay) || 0, gap - since, 0);
    live.fullTimer = setTimeout(function () {
      live.fullTimer = null;
      if (live.busy) { requestFullSync(1500, 0); return; }
      liveFullSync();
    }, wait);
  }

  /* v4.5.98 — 지금 화면을 실시간 새로고침으로 덮어쓰면 안 되는 상태인가?
     · 관리자 화면: 표·목록이 많아 통째로 다시 그리면 스크롤이 맨 위로 튄다
     · 모달·라이트박스가 떠 있을 때: 사용자가 보고 있는 내용이 사라진다 */
  function liveBlockedView() {
    if (ui.view === 'admin') return true;
    if (modalRoot && !modalRoot.hidden) return true;
    if (lightboxEl && !lightboxEl.hidden) return true;
    return false;
  }

  /* v4.5.98 — 미뤄 둔 새 내역을 조용히 알리는 알약 (누를 때만 다시 그린다) */
  function liveHintEl() {
    var el = document.getElementById('kjLiveHint');
    if (el) return el;
    el = document.createElement('button');
    el.type = 'button';
    el.id = 'kjLiveHint';
    el.className = 'live-hint';
    el.setAttribute('data-action', 'live-apply');
    el.setAttribute('aria-label', '새 내역을 화면에 반영');
    el.hidden = true;
    el.innerHTML = '<span class="live-hint-dot" aria-hidden="true"></span><span>새 내역 도착 · 눌러서 반영</span>';
    document.body.appendChild(el);
    return el;
  }
  function showLiveHint(on) {
    var el = liveHintEl();
    el.hidden = !on;
  }

  function liveFullSync() {
    if (Backend.mode !== 'supabase' || live.busy) return Promise.resolve();
    live.busy = true;
    /* 뽑기 연출이 도는 동안에는 미룬다 — 연속 뽑기가 끊기지 않게 */
    var d = ui.draw;
    var busyDraw = !!d && (d.step === 'peel' || d.step === 'seal' || d.step === 'promote' || d.step === 'drawing');
    if (busyDraw) { live.busy = false; requestFullSync(1500, 0); return Promise.resolve(); }
    return Backend.refreshData().then(function () {
      if (state.me && state.me.isAdmin && ui.view === 'admin') return Backend.loadAdmin();
    }).then(function () {
      live.lastFullAt = Date.now();
      live.busy = false;
      /* 데이터는 받아 두고, 화면은 사용자가 원할 때만 갈아끼운다 */
      if (liveBlockedView()) { live.deferred = true; showLiveHint(true); return; }
      if (live.deferred) { live.deferred = false; showLiveHint(false); }
      renderAll();
    }).catch(function () {
      live.busy = false;
    });
  }

  /* 판 화면을 보는 동안 5초마다: 이 판의 팔린 번호만 가볍게 받아 따라잡는다.
     (실시간 웹소켓이 끊긴 모바일에서도 남이 뽑은 번호가 5초 안에 뜬다) */
  async function livePollTickets() {
    if (Backend.mode !== 'supabase' || document.hidden || ui.draw) return;
    if (!modalRoot || !modalRoot.hidden) return;
    if (ui.view !== 'board') return;
    var board = getBoard(ui.boardId);
    if (!board || !Backend.sb || live.busy) return;
    live.polls++;
    var sb = Backend.sb;
    try {
      var avSel = Backend.hasAvatarCol === false ? 'n,grade,buyer_name,drawn_at,is_last'
                                                 : 'n,grade,buyer_name,buyer_avatar,drawn_at,is_last';
      var res = await sb.from('tickets')
        .select(avSel)
        .eq('board_id', board.id).eq('status', 'sold');
      if (res.error && avSel.indexOf('buyer_avatar') >= 0) {
        Backend.hasAvatarCol = false;
        res = await sb.from('tickets').select('n,grade,buyer_name,drawn_at,is_last')
          .eq('board_id', board.id).eq('status', 'sold');
      }
      if (res.error) {
        res = await sb.from('tickets').select('n,grade,buyer_name,drawn_at')
          .eq('board_id', board.id).eq('status', 'sold');
        if (res.error) return;
      }
      live.pollAt = Date.now();
      if (ui.view !== 'board' || document.hidden) return;
      var cur = getBoard(ui.boardId);
      if (!cur || cur.id !== board.id) return;
      var rows = res.data || [];
      var prev = {}, added = [], removed = [];
      (cur.opens || []).forEach(function (o) { prev[Number(o.n)] = o; });
      rows.forEach(function (r) {
        var n = Number(r.n), p = prev[n];
        if (!p) added.push(r);
        else if (p.grade !== r.grade || (p.name || '익명') !== (r.buyer_name || '익명') || (!!p.last) !== (!!r.is_last)) added.push(r);
      });
      (cur.opens || []).forEach(function (o) { if (!rows.some(function (r) { return Number(r.n) === Number(o.n); })) removed.push(Number(o.n)); });
      /* 판 자체(상태·장수)가 바뀌었는지는 15초에 한 번만 확인 */
      if (!added.length && !removed.length) {
        if (live.polls % 3 === 0) {
          var bres = await sb.from('public_boards').select('id,status,ticket_count').eq('id', board.id);
          var brow = bres && !bres.error ? (bres.data || [])[0] : null;
          if (brow && (brow.status !== board.status || Number(brow.ticket_count) !== Number(board.tickets))) requestFullSync(0, 0);
        }
        return;
      }
      var nextOpens = rows.slice().sort(function (x, y) { return new Date(y.drawn_at || 0) - new Date(x.drawn_at || 0); }).map(function (r) {
        return { n: Number(r.n), grade: r.grade, at: r.drawn_at, name: r.buyer_name || '익명',
                 avatar: r.buyer_avatar || null,
                 userId: null, demo: false, last: !!r.is_last };
      });
      cur.opens = nextOpens;
      var flashOne = added.length === 1 && !removed.length;
      removed.forEach(function (n) { livePaintCell(cur, n, false, false); });
      added.forEach(function (r) { livePaintCell(cur, Number(r.n), true, flashOne); });
      live.applied += added.length + removed.length;
      liveSyncCounters(cur);
      if (!removed.length) {
        added.forEach(function (r) {
          var hit = null;
          for (var i = 0; i < nextOpens.length; i++) if (nextOpens[i].n === Number(r.n)) { hit = nextOpens[i]; break; }
          if (hit) liveSalesAppend(cur, hit);
        });
      }
    } catch (e) { /* 폴링 실패는 조용히 넘기고 다음 주기에 다시 시도 */ }
  }

  function startLiveWatch() {
    if (live.pollTimer) return;
    live.pollTimer = setInterval(livePollTickets, 5000);
    /* 탭으로 돌아왔을 때는 바로 한 번 따라잡는다 (모바일 백그라운드에서 웹소켓이 끊긴 사이) */
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) {
        document.documentElement.classList.add('is-page-hidden');
        return;
      }
      document.documentElement.classList.remove('is-page-hidden');
      if (Backend.mode !== 'supabase') return;
      livePollTickets();
      if (Date.now() - live.lastFullAt > 30000) requestFullSync(600, 0);
    });
  }

  function renderAll() {
    renderHeader();
    if (!ui.ready) return;
    renderView();
  }

  function renderView() {
    if (ui.view === 'home') return renderHome();
    if (ui.view === 'board') return renderBoard();
    if (ui.view === 'my') return renderMy();
    if (ui.view === 'goods') return renderGoods();
    if (ui.view === 'winners') return renderWinners();
    if (ui.view === 'fairness') return renderFairness();
    if (ui.view === 'admin') return renderAdmin();
  }

  function setMenu(open) {
    var nav = $('#mainNav');
    var toggle = $('#navToggle');
    if (!nav || !toggle) return;
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
  }

  /* =========================================================
     6. 헤더 · 공통 조각
     ========================================================= */
  function availableCoupons() {
    return (state.myCoupons || []).filter(function (c) { return !c.usedAt && !couponIsSpent(c.id); });
  }
  function couponsFor(board) {
    return availableCoupons().filter(function (c) { return !c.boardId || c.boardId === board.id; })
      .sort(function (a, b) { return (a.boardId ? 0 : 1) - (b.boardId ? 0 : 1); });
  }

  /* =========================================================
     뽑기 결제 낙관 처리 (v4.2.7)
     ---------------------------------------------------------
     서버 응답과 전체 새로고침(refreshData)을 기다리면, 방금 쓴 쿠폰이 아직
     '미사용'으로 남아 있어 다음 카드를 0.1초 만에 누를 때 같은 쿠폰을 또 보내
     '이미 사용한 쿠폰'이 납니다. 제출 즉시 로컬에서 사용으로 표시하고,
     서버가 실패한 경우에만 되돌립니다.
     ========================================================= */
  var couponPending = {};      /* couponId -> { usedAt, usedDrawId, settled } (되돌리기용 이전 값) */
  var couponSpent = {};        /* 이 화면에서 확실히 쓴 couponId — 목록이 예전 상태로 돌아와도 다시 권하지 않는다 */

  /* 보유 쿠폰 목록의 출처 — 실서버는 state.myCoupons, 데모(로컬)는 state.coupons 다.
     v4.2.9: 두 배열은 서로 다른 시점의 목록을 들고 있을 수 있어(새로고침이 state.myCoupons 만
     새 배열로 바꾸는 사이 등) 쿠폰 한 장을 찾을 때는 state.myCoupons 를 먼저, 없으면 state.coupons 도 본다.
     예전에는 state.coupons 만 보고 있어서 실서버에서 쿠폰을 찾지 못하면 낙관 표시를 통째로 건너뛰었다. */
  function myCouponLists() {
    var lists = [];
    if (state.myCoupons && state.myCoupons.length) lists.push(state.myCoupons);
    if (state.coupons && state.coupons.length && state.coupons !== state.myCoupons) lists.push(state.coupons);
    return lists;
  }
  function findMyCoupon(id) {
    if (!id) return null;
    var lists = myCouponLists();
    for (var i = 0; i < lists.length; i++) {
      for (var k = 0; k < lists[i].length; k++) {
        if (String(lists[i][k].id) === String(id)) return lists[i][k];
      }
    }
    return null;
  }
  /* 이미 쓴 쿠폰인가 — 서버 목록이 아직 '미사용'이어도 낙관 표시·확정 표시가 있으면 쓴 것으로 본다 */
  function couponIsSpent(id) {
    return !!(id && (couponPending[id] || couponSpent[id]));
  }

  function markCouponsPending(ids) {
    /* 로컬(데모) 모드는 Backend.draw 가 즉시 사용 처리하므로 낙관 표시가 필요 없다.
       (미리 표시하면 로컬 뽑기가 '이미 사용한 쿠폰'으로 막힌다) */
    if (Backend.mode !== 'supabase') return;
    (ids || []).forEach(function (id) {
      if (!id || couponPending[id]) return;
      var c = findMyCoupon(id);
      couponPending[id] = {
        usedAt: c ? (c.usedAt || null) : null,
        usedDrawId: c ? (c.usedDrawId || null) : null
      };
      couponSpent[id] = true;
      /* 목록에서 찾았으면 그 자리에서 '사용'으로 바꿔 헤더·뽑기판 숫자가 즉시 -1 되게 한다 */
      if (c) c.usedAt = nowISO();
    });
    syncCouponChips();
  }

  function settleCouponsPending(ids) {
    /* 성공해도 표시는 유지한다 — 뒤늦게 도착한 예전 목록이 쿠폰을 '미사용'으로
       되살려도 다시 잡지 않도록, 서버가 사용으로 확인해 줄 때까지 제외한다. */
    (ids || []).forEach(function (id) {
      if (id && couponPending[id]) couponPending[id].settled = true;
    });
  }

  /* 서버 목록에 사용으로 반영된 쿠폰은 임시 표시를 거둔다.
     목록에 아직 없거나 아직 '미사용'이면 표시를 그대로 둔다 — 늦게 도착한 예전 목록이
     쿠폰을 되살려도 다음 카드에서 같은 쿠폰이 다시 나오지 않게. */
  function pruneCouponPending() {
    Object.keys(couponPending).forEach(function (id) {
      var c = findMyCoupon(id);
      if (c && c.usedAt) { delete couponPending[id]; delete couponSpent[id]; }
    });
  }

  function rollbackCouponsPending(ids) {
    (ids || []).forEach(function (id) {
      var prev = couponPending[id];
      if (!prev) { delete couponSpent[id]; return; }
      if (prev.settled) return;            /* 서버가 이미 사용으로 확정한 쿠폰은 되돌리지 않는다 */
      delete couponPending[id];
      delete couponSpent[id];
      var c = findMyCoupon(id);
      if (c) { c.usedAt = prev.usedAt || null; c.usedDrawId = prev.usedDrawId || null; }
    });
    syncCouponChips();
  }

  /* 상단·판 사이드의 보유 뽑기권 숫자를 바로 맞춘다 (state.myCoupons 기준) */
  function syncCouponChips() {
    var n = availableCoupons().length;
    var chip = $('#userCoupons');
    if (chip) chip.textContent = '쿠폰 ' + fmt(n);
    if (ui.view === 'board') {
      var b = getBoard(ui.boardId);
      if (b) renderCouponCard(b);
    }
  }

  /* 뽑은 번호를 기다리지 않고 화면에 바로 칠한다 — 티켓 셀·등급 현황·남은 장수 (v4.2.9)
     화면에 떠 있는 판이 이 판인지는 객체 참조가 아니라 id 로 확인한다
     (백그라운드 새로고침이 state.boards 의 객체를 새로 만들어도 놓치지 않게). */
  function paintOpenCell(board, no) {
    if (!board || !board.id) return;
    var n = Number(no);
    if (!(n > 0)) return;
    if (ui.view !== 'board') return;
    var cur = getBoard(ui.boardId);
    if (!cur || cur.id !== board.id) return;
    var opened = (cur.opens || []).filter(function (o) { return o.n === n; })[0];
    if (!opened) return;
    /* v4.4.7 — 이 칸 하나만 갈아 끼우고 나머지 카운터를 맞춘다 */
    livePaintCell(cur, n, true, false);
    liveSyncCounters(cur);
    renderPrizesPanel(cur);
    renderBoardHero(cur);
    renderQueuePanel(cur);
  }

  /* 서버 응답의 판매 결과를 새로고침 없이 화면 상태에 먼저 반영한다 */
  function applyDrawOpenLocally(board, no, res) {
    if (!board || !res || !(Number(no) > 0)) return;
    var n = Number(no);
    /* 새로고침이 state.boards 를 새 객체로 갈아 끼웠을 수 있으니, 지금 화면이 쓰는 판 객체에 기록한다 */
    var target = (board.id ? getBoard(board.id) : null) || board;
    var opens = target.opens || (target.opens = []);
    if (!opens.some(function (o) { return o.n === n; })) {
      var u = me();
      opens.unshift({
        n: n, grade: res.grade, tierLabel: res.tierLabel || '', at: nowISO(),
        name: u ? maskName(u.nickname) : '게스트',
        userId: u ? u.id : null, demo: !!res.demo, last: !!res.isLast
      });
    }
    if (res.lastOneWon) {
      if (!target.lastOneWinnerName) target.lastOneWinnerName = me() ? maskName(me().nickname) : '게스트';
      if (!target.lastOneWonAt) target.lastOneWonAt = nowISO();
    }
    syncPointsBalance(res);
    paintOpenCell(target, n);
    syncCouponChips();
  }

  /* 결과 화면을 막지 않도록 전체 새로고침은 뒤에서 한 번만 돌린다 */
  var bgRefreshTimer = null;
  function scheduleBackgroundRefresh(delay) {
    if (Backend.mode !== 'supabase') return;
    clearTimeout(bgRefreshTimer);
    bgRefreshTimer = setTimeout(function () {
      bgRefreshTimer = null;
      /* v4.4.7 — 다른 실시간 이벤트와 묶어서 8초에 한 번만 (예전: 뽑기마다 1회) */
      requestFullSync(0, 3000);
    }, Number(delay) || 1200);
  }

  /* ---------- 판별 스토어 구매 링크 (판 상세 하단 고정바) ---------- */
  /* 입력값을 새 창으로 열 수 있는 http(s) 주소로 바꿔다. 비었거나 잘못되면 '' */
  function storeTarget(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    var url;
    try { url = new URL(s); } catch (e) { return ''; }
    if (!/^https?:$/.test(url.protocol)) return '';
    var host = url.hostname.toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)) return '';
    return url.href;
  }

  /* 이 판의 스토어 주소 — 관리자가 넣은 값 → 기본 스마트스토어 상품 순서 */
  function storeUrlFor(board) {
    var map = state.settings.boardStoreUrls || {};
    var id = board && board.id ? board.id : '';
    var custom = id ? storeTarget(map[id]) : '';
    var fallback = id ? storeTarget(BOARD_STORE_DEFAULTS[id] || '') : '';
    return custom || fallback || DEFAULT_STORE_URL;
  }

  /* app_settings 의 board_store_urls 한 줄(JSON 맵)에 판별 링크를 넣거나 지운다. */
  async function saveBoardStoreUrl(boardId, rawUrl) {
    if (!boardId) return;
    var url = storeTarget(rawUrl);
    var map = Object.assign({}, state.settings.boardStoreUrls || {});
    if (url) map[boardId] = url; else delete map[boardId];
    if (Backend.mode === 'local') {
      state.settings.boardStoreUrls = map;
      persist();
      return;
    }
    var res = await Backend.sb.from('app_settings').upsert([
      { key: 'board_store_urls', value: JSON.stringify(map) }
    ], { onConflict: 'key' });
    if (res.error) throw res.error;
    state.settings.boardStoreUrls = map;
  }

  function renderBoardStoreBar(board) {
    var bar = $('#storeBar');
    if (!bar || !board) return;
    /* v4.4.33 — 준비중 판은 판매 전이라 하단 구매·코드입력 바를 감춘다
       v4.5.64 — 조기마감된 판(closed 인데 남은 번호가 있음)도 구매 바를 감춘다 */
    if (isPreparingBoard(board) || (board.status !== 'open' && remaining(board) > 0)) {
      bar.hidden = true;
      document.body.classList.remove('has-store-bar');
      return;
    }
    bar.hidden = false;
    renderCleanStoreBar(board);
  }

  /* =========================================================
     v4.5.74 — 판 상세 하단 결제바 통합
     -----------------------------------------------------------
     · 메인 노란 버튼 하나: '바로 결제하고 뽑기 · 9,900원' (카드 이모지 없음)
     · 그 아래 작은 보조: [N 스마트스토어] | [코드 입력]
     · 가운데 '바로 뽑기 결제' 카드(#payCard)는 하단 시트로 옮겨서
       버튼을 누를 때만 올라온다 (수량·동의는 그대로 사용)
     ========================================================= */
  function renderCleanStoreBar(board) {
    var bar = $('#storeBar');
    if (!bar) return;
    var left = remaining(board);
    var soldOut = left === 0 || board.status === 'closed';
    bar.classList.add('is-clean');
    if (soldOut) {
      bar.classList.add('is-soldout');
      bar.innerHTML = '<div class="clean-bar-inner">' +
        '<button class="clean-bar-main is-off" type="button" aria-disabled="true">' +
          (left === 0 ? '전량 소진' : '판매 종료') +
        '</button>' +
      '</div>';
      document.body.classList.add('has-store-bar');
      return;
    }
    bar.classList.remove('is-soldout');
    var total = payOrderTotal(board, Math.min(Math.max(1, Number(payUi.qty) || 1), Math.max(1, payQtyMax(board))));
    bar.innerHTML = '' +
      '<div class="clean-bar-inner">' +
        '<button class="clean-bar-main" type="button" data-clean="pay" aria-label="' + h(board.title) + ' 카드결제하고 바로 뽑기">' +
          '<span class="clean-bar-label">바로 결제하고 뽑기 <span class="clean-bar-dot" aria-hidden="true">·</span></span>' +
          '<b class="clean-bar-price" data-clean-price>' + won(total) + '</b>' +
        '</button>' +
        '<div class="clean-bar-sub">' +
          '<a class="clean-sub" href="' + h(storeUrlFor(board)) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="store-bar-n" aria-hidden="true">N</span>스마트스토어</a>' +
          '<span class="clean-sub-sep" aria-hidden="true"></span>' +
          '<button class="clean-sub" type="button" data-clean="code">코드 입력</button>' +
        '</div>' +
      '</div>';
    var payBtn = bar.querySelector('[data-clean="pay"]');
    if (payBtn) payBtn.addEventListener('click', openPaySheet);
    var codeBtn = bar.querySelector('[data-clean="code"]');
    if (codeBtn) codeBtn.addEventListener('click', openCodeModal);
    ensurePaySheet();
    document.body.classList.add('has-store-bar');
  }

  /* 가운데 #payCard 를 하단 시트 안으로 옮긴다 (한 번만) */
  function ensurePaySheet() {
    var sheet = $('#paySheet');
    if (!sheet) return null;
    if (!sheet._kjReady) {
      sheet._kjReady = true;
      var slot = $('#paySheetSlot');
      var pay = $('#payCard');
      if (slot && pay && pay.parentNode !== slot) slot.appendChild(pay);
      var backdrop = sheet.querySelector('.pay-sheet-backdrop');
      if (backdrop) backdrop.addEventListener('click', closePaySheet);
      var x = sheet.querySelector('.pay-sheet-x');
      if (x) x.addEventListener('click', closePaySheet);
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !sheet.hidden) closePaySheet();
      });
    }
    return sheet;
  }
  function openPaySheet() {
    var sheet = ensurePaySheet();
    if (!sheet) return;
    sheet.hidden = false;
    document.body.classList.add('pay-sheet-open');
    requestAnimationFrame(function () { sheet.classList.add('is-open'); });
  }
  function closePaySheet() {
    var sheet = $('#paySheet');
    if (!sheet || sheet.hidden) return;
    sheet.classList.remove('is-open');
    document.body.classList.remove('pay-sheet-open');
    setTimeout(function () {
      if (!sheet.classList.contains('is-open')) sheet.hidden = true;
    }, 220);
  }

  /* =========================================================
     8-9. 카드결제 — 포트원(PortOne) V2 · KG이니시스 실연동 (v4.5.0)
     ---------------------------------------------------------
     · 판 상세 상단 '바로 뽑기 결제' 카드: 카드결제(메인) + 스마트스토어(보조)
     · 보관함 배송 신청: 택배비 4,000원 카드결제 + '보유 포인트 사용'(최대 3,000P)
     · 결제 성공만으로는 아무것도 지급하지 않는다.
       AWS 검증 서버(server/kjpay_api.py · VERIFY_API)가 포트원 API 로
       status=PAID · 상점 · 통화 · 금액 일치를 다시 확인한 뒤에만 쿠폰/배송을 만든다.
       (v4.5.17 — Supabase DB 는 pg_net 아웃바운드가 죽어 검증만 AWS 로 옮겼고,
        포인트 전액 배송(카드 0원)은 기존 DB 함수 kj_pay_delivery 를 그대로 쓴다)
     ========================================================= */
  var PAY_MAX_QTY = 500;                   /* 1회 최대 구매 장수 — 서버 함수(MAX_QTY=500)와 같은 값 */
  var PAY_RETURN_FLAG = 'kjpay';           /* 모바일 리디렉션 복귀 표시(?kjpay=1) */
  var PAY_PENDING_KEY = 'kujiking.pay.pending.v1';
  var PAY_PENDING_TTL = 30 * 60 * 1000;    /* 결제 대기 문맥 유효시간 30분 */
  var FD_MIN_CARD = 1000;                  /* KG이니시스 최소 카드결제 금액(원) */
  var payUi = { qty: 1, consent: false, busy: false, ready: null, probing: null };

  /* 공개 설정(assets/pay-config.js)에서 상점 ID·실연동 채널만 꺼내 쓴다.
     시크릿(포트원 V2 API Secret)은 절대 브라우저로 오지 않는다 — 서버 DB 에만 있다. */
  function payConfig() {
    var c = window.KUJI_PAY;
    if (!c || !c.STORE_ID) return null;
    var live = c.LIVE_CHANNEL && c.LIVE_CHANNEL.key ? c.LIVE_CHANNEL : null;
    if (!live) return null;
    return {
      storeId: c.STORE_ID,
      channelKey: live.key,
      channelLabel: live.label || 'KG이니시스'
    };
  }
  function payCfgStoreId() {
    var cfg = payConfig();
    return cfg ? cfg.storeId : '';
  }

  /* =========================================================
     AWS 결제 검증 서버 호출 (v4.5.17)
     ---------------------------------------------------------
     결제 승인 뒤 브라우저는 paymentId 만 보낸다. 검증(포트원 실조회·금액·상점·통화·
     중복 발급)과 쿠폰/배송 생성은 모두 서버가 한다. 브라우저는 결과만 받는다.
     시크릿은 서버에만 있으므로 여기에는 아무 비밀값도 없다.
     ========================================================= */
  function verifyApiBase() {
    var c = window.KUJI_PAY;
    var b = c && c.VERIFY_API ? String(c.VERIFY_API).trim() : '';
    return b.replace(/\/+$/, '');
  }

  /* 결제 검증 서버 fetch — 실패하면 {ok:false} 도 에러로 던진다 */
  function verifyFetch(path, opts, timeoutMs) {
    var base = verifyApiBase();
    if (!base) return Promise.reject(new Error('결제 확인 서버 주소가 설정되지 않았어요.'));
    var o = opts || {};
    var ctrl = null;
    var to = null;
    try {
      if (typeof AbortController !== 'undefined') {
        ctrl = new AbortController();
        o.signal = ctrl.signal;
        to = setTimeout(function () { try { ctrl.abort(); } catch (e) {} }, timeoutMs || 15000);
      }
    } catch (e) {}
    function done() { if (to) { clearTimeout(to); to = null; } }
    return fetch(base + path, o).then(function (r) {
      return r.text().then(function (txt) {
        done();
        var d = {};
        try { d = txt ? JSON.parse(txt) : {}; } catch (e) { d = {}; }
        if (!r.ok || d.ok === false) {
          var err = new Error(d.message || '결제 확인에 실패했어요. 잠시 후 다시 시도해 주세요.');
          err.code = d.error || ('http_' + r.status);
          err.status = r.status;
          /* v4.5.82 — 서버가 같이 보내는 판단 재료(결제 취소에서 '사이트만 취소 처리'를 물을지 등) */
          err.can_force = !!d.can_force;
          err.pending = !!d.pending;
          throw err;
        }
        return d;
      });
    }).catch(function (e) {
      done();
      if (e && e.code) throw e;
      if (e && e.name === 'AbortError') {
        var t = new Error('결제 확인 서버 응답이 늦어요. 잠시 뒤 쿠폰함을 확인해 주세요.');
        t.code = 'timeout';
        throw t;
      }
      var n = new Error('결제 확인 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.');
      n.code = 'network';
      throw n;
    });
  }

  function payAccessToken() {
    if (!Backend.sb || !Backend.sb.auth || !Backend.sb.auth.getSession) return Promise.resolve('');
    return Backend.sb.auth.getSession().then(function (res) {
      var s = res && res.data && res.data.session;
      return (s && s.access_token) || '';
    }).catch(function () { return ''; });
  }

  /* 포트원 V2 브라우저 SDK — 결제 버튼을 누를 때만 불러온다(첫 화면을 느리게 하지 않는다) */
  var portOneLoader = null;
  function loadPortOne() {
    if (window.PortOne && window.PortOne.requestPayment) return Promise.resolve(window.PortOne);
    if (!portOneLoader) {
      portOneLoader = loadScript('https://cdn.portone.io/v2/browser-sdk.js').then(function () {
        if (!window.PortOne || !window.PortOne.requestPayment) throw new Error('결제 모듈을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.');
        return window.PortOne;
      }).catch(function (e) {
        portOneLoader = null;
        throw e;
      });
    }
    return portOneLoader;
  }

  /* 서버 준비 상태 — AWS 검증 서버 /health 가 정상이면 카드결제를 연다 (v4.5.17)
     DB(kj_pay_ready)는 pg_net 이 죽어 ready=false 로 남지만, 결제 검증은 이제 AWS 서버가 한다.
     /health 가 실패하면 자동으로 '준비 중'으로 잠근다. */
  function probePayReady() {
    if (Backend.mode !== 'supabase') {
      payUi.ready = { ready: false, reason: 'local' };
      return Promise.resolve(payUi.ready);
    }
    if (payUi.ready && payUi.ready !== 'probing') return Promise.resolve(payUi.ready);
    if (payUi.probing) return payUi.probing;
    payUi.probing = verifyFetch('/health', { method: 'GET' }, 4500).then(function (d) {
      var ok = !!(d && d.ok && d.portone !== false && d.db !== false);
      payUi.ready = ok
        ? { ready: true, reason: '', source: 'aws', version: d.version || '' }
        : { ready: false, reason: 'verify_api' };
      payUi.probing = null;
      return payUi.ready;
    }).catch(function () {
      payUi.ready = { ready: false, reason: 'verify_api' };
      payUi.probing = null;
      return payUi.ready;
    });
    return payUi.probing;
  }

  function payReadyLabel() {
    var r = payUi.ready;
    if (!r) return '카드결제 상태 확인 중…';
    if (r.ready) return '';
    if (r.reason === 'local') return '지금은 스마트스토어에서 구매해 주세요.';
    if (r.reason === 'missing') return '카드결제 준비 중이에요. 지금은 스마트스토어에서 구매해 주세요.';
    if (r.reason === 'secret') return '카드결제 설정을 마무리하는 중이에요. 지금은 스마트스토어에서 구매해 주세요.';
    if (r.reason === 'http_extension') return '카드결제 서버 설정을 준비 중이에요. 지금은 스마트스토어에서 구매해 주세요.';
    if (r.reason === 'verify_api') return '카드결제 확인 서버를 점검 중이에요. 지금은 스마트스토어에서 구매해 주세요.';
    return '카드결제를 잠시 사용할 수 없어요. 스마트스토어에서 구매해 주세요.';
  }

  function payQtyMax(board) {
    var left = remaining(board);
    return Math.max(0, Math.min(left, PAY_MAX_QTY));
  }
  function payOrderTotal(board, qty) {
    return Math.max(0, Number(board && board.price) || 0) * Math.max(0, Number(qty) || 0);
  }
  function newPaymentId() {
    var r = Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, '');
    return 'kujiking' + Date.now() + r;
  }
  /* v4.6.14 — 결제창에 주문 문맥(customData)을 함께 보낸다.
     모바일 앱결제는 결제창에서 브라우저로 돌아오는 길에 앱 전환이 끊기면
     결제 성공 → /api/pay/issue-coupons 호출 자체가 사라진다(2026-12-04 ralong21 님 62,000원).
     customData 는 포트원에 결제와 함께 저장되어 서버가 결제건 조회로 다시 꺼내 볼 수 있고,
     서버는 웹훅·60초 동기화에서 이 값으로 뽑기권을 자동 발급한다.
     개인정보(주소·연락처·이름)는 넣지 않는다 — 회원 id·판 id·수량·금액만. */
  function payCustomData(extra) {
    var user = me();
    var data = {};
    if (user && user.id) data.userId = String(user.id);
    if (extra) {
      for (var k in extra) {
        if (Object.prototype.hasOwnProperty.call(extra, k)) data[k] = extra[k];
      }
    }
    return data;
  }
  function payReturnUrl() {
    return location.origin + location.pathname + '?' + PAY_RETURN_FLAG + '=1';
  }
  function digitsOnly(v) { return String(v == null ? '' : v).replace(/[^0-9]/g, ''); }

  /* 결제 대기 문맥(모바일 리디렉션 복귀 때 되살린다) */
  function savePayPending(ctx) {
    try { sessionStorage.setItem(PAY_PENDING_KEY, JSON.stringify(ctx || {})); } catch (e) {}
  }
  function readPayPending() {
    try {
      var raw = sessionStorage.getItem(PAY_PENDING_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }
  function clearPayPending() {
    try { sessionStorage.removeItem(PAY_PENDING_KEY); } catch (e) {}
  }

  /* ---------- 판 상세: '바로 뽑기 결제' 카드 ---------- */
  /* v4.5.1 — 헤더의 컬러 이모지 대신 단색 카드 아이콘 */
  var PAY_CARD_ICON = '<svg class="pay-card-ico" viewBox="0 0 20 20" fill="none" stroke="currentColor" ' +
    'stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="2.2" y="4.8" width="15.6" height="10.4" rx="2.2"></rect>' +
    '<path d="M2.2 8.4h15.6"></path></svg>';
  function renderPayCard(board) {
    var el = $('#payCard');
    if (!el || !board) return;
    if (board.status !== 'open' || isPreparingBoard(board)) {
      el.hidden = true;
      el.innerHTML = '';
      el._kjPaySig = null;
      return;
    }
    var left = remaining(board);
    var maxQ = payQtyMax(board);
    var qty = Math.min(Math.max(1, Number(payUi.qty) || 1), Math.max(1, maxQ));
    payUi.qty = qty;
    var total = payOrderTotal(board, qty);
    var user = me();
    var ready = payUi.ready;
    var readyOk = !!(ready && ready.ready);
    var soldOut = left === 0;
    var storeUrl = storeUrlFor(board);
    var unit = Math.max(0, Number(board.price) || 0);

    var sig = [board.id, board.price, left, soldOut ? 1 : 0, qty, user ? user.id : '', user ? (user.nickname || '') : '',
      payUi.consent ? 1 : 0, readyOk ? 1 : 0, payUi.busy ? 1 : 0, storeUrl].join('|');
    if (el._kjPaySig === sig) return;
    el._kjPaySig = sig;
    el.hidden = false;

    var chips = [1, 3, 5, 10].filter(function (n) { return n <= maxQ; });
    var ctaLabel, ctaNote;
    if (soldOut) {
      ctaLabel = '전량 소진';
      ctaNote = '이 판은 모든 번호가 판매됐어요. 다음 판을 기다려 주세요.';
    } else if (!user) {
      ctaLabel = '로그인하고 카드결제 · ' + won(total);
      ctaNote = '뽑기권은 계정에 쌓여요. 로그인하면 결제 즉시 지급됩니다.';
    } else if (!readyOk) {
      ctaLabel = '카드결제 준비 중';
      ctaNote = payReadyLabel();
    } else if (payUi.busy) {
      ctaLabel = '결제 진행 중…';
      ctaNote = '결제창에서 결제를 마쳐 주세요.';
    } else {
      ctaLabel = '카드결제하고 바로 뽑기 · ' + won(total);
      ctaNote = '결제 즉시 뽑기권이 지급돼요 · 문자 기다리지 않아도 됩니다';
    }
    var ctaDisabled = soldOut || !readyOk || payUi.busy;

    el.innerHTML = '' +
      '<div class="pay-head">' +
        '<span class="pay-kicker">' + PAY_CARD_ICON + '바로 뽑기 결제</span>' +
        '<strong class="pay-total" data-role="pay-total">' + won(total) + '</strong>' +
      '</div>' +
      (soldOut
        ? '<p class="pay-soldout">이 판은 <b>전량 소진</b>됐어요.</p>'
        : '<div class="pay-qty" role="group" aria-label="구매 수량">' +
            chips.map(function (n) {
              return '<button type="button" class="pay-chip' + (n === qty ? ' is-on' : '') + '" data-action="pay-qty" data-qty="' + n + '">' + n + '장</button>';
            }).join('') +
            '<label class="pay-qty-custom" aria-label="구매 수량 직접 입력">' +
              '<input type="number" inputmode="numeric" id="payQtyInput" data-role="pay-qty-input" min="1" max="' + Math.max(1, maxQ) + '" step="1" value="' + qty + '" aria-label="구매 수량 직접 입력">' +
              '<span class="pay-qty-unit">장</span>' +
            '</label>' +
          '</div>' +
          '<p class="pay-unit">1장 ' + won(unit) + ' · 남은 <b>' + fmt(left) + '장</b>' + (maxQ < left ? ' · 최대 ' + fmt(maxQ) + '장' : '') + '</p>') +
      '<button type="button" class="pay-cta' + (ctaDisabled ? ' is-off' : '') + '" id="payCta" data-action="pay-card"' +
        (ctaDisabled ? ' disabled aria-disabled="true"' : '') + '>' + h(ctaLabel) + '</button>' +
      (soldOut ? '' :
        '<label class="pay-consent"><input type="checkbox" id="payConsent" data-role="pay-consent"' + (payUi.consent ? ' checked' : '') + '>' +
          '<span>만 19세 이상 · 주문 내용 및 <b>청약철회 제한</b>(개봉 후 환불 불가) 동의</span>' +
        '</label>') +
      (storeUrl
        ? '<a class="pay-store" href="' + h(storeUrl) + '" target="_blank" rel="noopener noreferrer">' +
            '<span class="store-bar-n" aria-hidden="true">N</span>' +
            '<span>' + (soldOut ? '스마트스토어에서 다음 판 보기' : '네이버 스마트스토어로 구매하기') + ' →</span>' +
          '</a>'
        : '') +
      '<div class="pay-code">' +
        '<span>교환 코드가 있나요?</span>' +
        '<button type="button" data-action="open-code-modal">코드 입력하기</button>' +
      '</div>';
  }

  /* 수량만 바뀔 때 — 입력 중인 칸을 건드리지 않고 금액만 갱신 */
  function paintPayTotal(board) {
    var el = $('#payCard');
    if (!el || !board) return;
    var qty = Math.min(Math.max(1, Number(payUi.qty) || 1), Math.max(1, payQtyMax(board)));
    payUi.qty = qty;
    var total = payOrderTotal(board, qty);
    var t = el.querySelector('[data-role="pay-total"]');
    if (t) t.textContent = won(total);
    /* v4.5.1 — 직접 입력한 수량과 칩 표시가 어긋나지 않게 맞춘다 */
    var chips = el.querySelectorAll('.pay-chip');
    for (var ci = 0; ci < chips.length; ci++) {
      chips[ci].classList.toggle('is-on', Number(chips[ci].getAttribute('data-qty')) === qty);
    }
    var cta = el.querySelector('#payCta');
    if (cta && notOff(cta)) {
      var user = me();
      var ready = payUi.ready;
      if (remaining(board) === 0) return;
      if (!user) cta.textContent = '로그인하고 카드결제 · ' + won(total);
      else if (ready && ready.ready) cta.textContent = '카드결제하고 바로 뽑기 · ' + won(total);
    }
    /* v4.5.74 — 시트에서 장수를 바꾸면 하단 바 금액도 같이 바뀐다 */
    var barPrice = $('.clean-bar-price');
    if (barPrice) barPrice.textContent = won(total);
  }
  function notOff(btn) { return btn && !btn.disabled; }

  /* ---------- 판 상세: 카드결제 시작 ---------- */
  function startCardPay() {
    var board = getBoard(ui.boardId);
    if (!board || payUi.busy) return;
    if (isPreparingBoard(board) || board.status !== 'open') { toast('지금은 판매하지 않는 판이에요.', 'err'); return; }
    var left = remaining(board);
    if (left <= 0) { toast('이 판은 전량 소진됐어요.', 'err'); return; }
    var user = me();
    if (!user) { toast('로그인하면 카드결제로 바로 뽑기권을 받을 수 있어요.', 'info'); openAuthModal('login'); return; }
    if (!payUi.consent) { toast('아래 결제 동의에 먼저 체크해 주세요.', 'err'); var cb = $('#payConsent'); if (cb && cb.focus) cb.focus(); return; }
    var cfg = payConfig();
    if (!cfg) { toast('결제 설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 'err'); return; }

    probePayReady().then(function (info) {
      if (!info || !info.ready) { toast(payReadyLabel() || '지금은 카드결제를 사용할 수 없어요.', 'err'); return; }
      var qty = Math.min(Math.max(1, Number(payUi.qty) || 1), payQtyMax(board));
      if (qty < 1) { toast('수량을 확인해 주세요.', 'err'); return; }
      var amount = payOrderTotal(board, qty);
      var pid = newPaymentId();
      var ctx = { kind: 'coupon', boardId: board.id, qty: qty, amount: amount, at: Date.now() };
      savePayPending(ctx);
      ttTrack('InitiateCheckout', {
        content_type: 'product',
        content_id: board.id,
        content_name: board.title,
        quantity: qty,
        value: amount,
        currency: 'KRW'
      });
      payUi.busy = true;
      renderPayCard(board);

      loadPortOne().then(function (PortOne) {
        return PortOne.requestPayment({
          storeId: cfg.storeId,
          channelKey: cfg.channelKey,
          paymentId: pid,
          orderName: cardOrderName(board, qty),
          totalAmount: amount,
          currency: 'KRW',
          payMethod: 'CARD',
          customData: payCustomData({ kind: 'coupon', boardId: board.id, qty: qty }),
          customer: {
            fullName: user.nickname || '쿠지킹 회원',
            phoneNumber: digitsOnly(user.phone),
            email: user.email || ''
          },
          redirectUrl: payReturnUrl(),
          forceRedirect: false
        });
      }).then(function (rsp) {
        if (rsp && rsp.code) {
          clearPayPending();
          payUi.busy = false;
          renderPayCard(board);
          toast(payFailMessage(rsp), 'err');
          return;
        }
        /* 결제창이 닫히고 성공 응답을 받은 경우 → 서버 검증 후 즉시 지급 */
        return issuePaidCoupons(rsp && rsp.paymentId ? rsp.paymentId : pid, ctx).then(function () {
          payUi.busy = false;
          renderPayCard(board);
        });
      }).catch(function (e) {
        payUi.busy = false;
        clearPayPending();
        renderPayCard(board);
        toast(errMsg(e), 'err');
      });
    });
  }

  function cardOrderName(board, qty) {
    var title = String(board.title || '쿠지킹 뽑기권').replace(/\s+/g, ' ').trim();
    return '쿠지킹 ' + title + ' ' + qty + '장';
  }
  function payFailMessage(rsp) {
    var m = (rsp && (rsp.message || rsp.msg)) || '';
    var code = (rsp && rsp.code) || '';
    if (/CANCEL|cancel/i.test(String(code) + ' ' + m)) return '결제를 취소하셨어요. 결제 금액은 청구되지 않습니다.';
    if (m) return '결제가 완료되지 않았어요: ' + m;
    return '결제가 완료되지 않았어요. 잠시 후 다시 시도해 주세요.';
  }

  /* 결제 성공 → AWS 검증 서버 → 서버가 쿠폰 지급 → 안내 (v4.5.17) */
  function issuePaidCoupons(paymentId, ctx) {
    if (!Backend.sb || Backend.mode !== 'supabase') {
      return Promise.reject(new Error('서버에 연결되지 않아 결제 확인을 할 수 없어요. 결제번호(' + paymentId + ')를 카카오톡 채널로 알려 주세요.'));
    }
    return payAccessToken().then(function (tok) {
      if (!tok) {
        throw new Error('로그인이 만료됐어요. 다시 로그인한 뒤 결제번호(' + paymentId + ')를 카카오톡 채널로 알려 주세요.');
      }
      return verifyFetch('/api/pay/issue-coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok },
        body: JSON.stringify({ paymentId: paymentId, boardId: ctx.boardId, qty: ctx.qty })
      }, 25000);
    }).then(function (d) {
      clearPayPending();
      var qty = Number(d.qty) || ctx.qty;
      if (!(d && d.already)) {
        var bPaid = ctx.boardId ? getBoard(ctx.boardId) : null;
        ttTrack('CompletePayment', {
          content_type: 'product',
          content_id: ctx.boardId || 'kuji',
          content_name: (bPaid && bPaid.title) || '쿠지킹 뽑기권',
          quantity: qty,
          value: Number(ctx.amount) || 0,
          currency: 'KRW'
        });
      }
      return Backend.refreshData().then(function () {
        renderAll();
        if (ctx && ctx.autoMulti && ctx.boardId) {
          var mb = getBoard(ctx.boardId);
          var needN = Math.max(1, Number(ctx.multiCount) || qty);
          var mCoupons = mb ? couponsFor(mb) : [];
          if (mb && mCoupons.length >= needN) {
            if (!ui.draw || !ui.draw.batch || ui.draw.boardId !== mb.id) {
              /* v4.6.9 — 모바일 카드결제는 포트원이 이 페이지로 다시 보내 주므로(새로 열린 문서)
                 여기서는 ui.draw 가 아직 없다. 예전에는 없는 함수 openMultiDrawModal 을 불러
                 ReferenceError 가 나 연뽑 창이 열리지 않았다. 실제 연뽑 함수(openMultiDraw)와
                 같은 ui.draw 구조로 직접 연다. */
              ui.boardId = mb.id;
              ui.draw = {
                boardId: mb.id, batch: true, sweep: !!ctx.sweep, count: needN,
                step: 'source', busy: false, results: [], numbers: [], error: ''
              };
              renderDrawModal();
            }
            toast('결제 완료! 바로 ' + fmt(needN) + '장 뽑기를 시작합니다.', 'ok');
            startMultiDraw({ couponIds: mCoupons.slice(0, needN).map(function (c) { return c.id; }) });
            return;
          }
        }
        showPaySuccess(d, paymentId, qty, ctx.boardId);
      });
    });
  }

  function showPaySuccess(d, paymentId, qty, boardId) {
    var already = !!(d && d.already);
    var board = boardId ? getBoard(boardId) : null;
    var mine = me() ? couponsFor(board || { id: boardId }) : [];
    openModal('<div class="pay-done">' +
      '<span class="pay-done-ico" aria-hidden="true">🎟️</span>' +
      '<h2 class="modal-title" id="modalTitle">' + (already ? '이미 지급된 결제예요' : '뽑기권 ' + fmt(qty) + '장 지급 완료!') + '</h2>' +
      '<p class="modal-sub">' + (already
        ? '이 결제는 이미 처리되어 뽑기권이 지급됐어요. 새로고침해도 다시 지급되지 않습니다.'
        : '결제가 확인되어 <b>' + fmt(qty) + '장</b>이 내 쿠폰함에 들어왔어요.<br>이제 번호를 골라 바로 뽑을 수 있습니다.') + '</p>' +
      '<div class="pay-done-info">' +
        '<span>결제번호</span><b>' + h(paymentId) + '</b>' +
        (board ? '<span>판</span><b>' + h(board.title) + '</b>' : '') +
        '<span>보유 뽑기권</span><b>' + fmt(availableCoupons().length) + '장</b>' +
      '</div>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn btn-outline" data-action="go-my-coupons">쿠폰함 보기</button>' +
        '<button type="button" class="btn btn-primary" data-action="pay-done-draw">지금 뽑으러 가기</button>' +
      '</div>' +
    '</div>', { wide: false });
  }

  /* ---------- 연뽑/통털이: 카드결제 후 즉시 뽑기 ---------- */
  function startMultiCardPay() {
    var d = ui.draw;
    if (!d || !d.batch || payUi.busy) return;
    var board = getBoard(d.boardId);
    if (!board) return;
    if (isPreparingBoard(board) || board.status !== 'open') { toast('지금은 판매하지 않는 판이에요.', 'err'); return; }
    var left = remaining(board);
    if (left <= 0) { toast('이 판은 전량 소진됐어요.', 'err'); return; }
    var user = me();
    if (!user) { toast('로그인하면 카드결제로 바로 뽑을 수 있어요.', 'info'); openAuthModal('login'); return; }
    var cfg = payConfig();
    if (!cfg) { toast('결제 설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.', 'err'); return; }

    var n = Math.min(Math.max(1, Number(d.count) || 1), left);
    var mine = couponsFor(board);
    var buyQty = Math.max(0, n - mine.length);
    if (buyQty <= 0) {
      startMultiDraw({ couponIds: mine.slice(0, n).map(function (c) { return c.id; }) });
      return;
    }

    probePayReady().then(function (info) {
      if (!info || !info.ready) { toast(payReadyLabel() || '지금은 카드결제를 사용할 수 없어요.', 'err'); return; }
      var amount = payOrderTotal(board, buyQty);
      if (amount <= 0) { toast('결제 금액을 확인해 주세요.', 'err'); return; }
      var pid = newPaymentId();
      var ctx = { kind: 'coupon', boardId: board.id, qty: buyQty, amount: amount, autoMulti: true, multiCount: n, sweep: !!d.sweep, at: Date.now() };
      savePayPending(ctx);
      ttTrack('InitiateCheckout', {
        content_type: 'product',
        content_id: board.id,
        content_name: board.title,
        quantity: buyQty,
        value: amount,
        currency: 'KRW'
      });
      payUi.busy = true;
      renderDrawModal();

      loadPortOne().then(function (PortOne) {
        return PortOne.requestPayment({
          storeId: cfg.storeId,
          channelKey: cfg.channelKey,
          paymentId: pid,
          orderName: cardOrderName(board, buyQty),
          totalAmount: amount,
          currency: 'KRW',
          payMethod: 'CARD',
          customData: payCustomData({ kind: 'coupon', boardId: board.id, qty: buyQty }),
          customer: {
            fullName: user.nickname || '쿠지킹 회원',
            phoneNumber: digitsOnly(user.phone),
            email: user.email || ''
          },
          redirectUrl: payReturnUrl(),
          forceRedirect: false
        });
      }).then(function (rsp) {
        if (rsp && rsp.code) {
          clearPayPending();
          payUi.busy = false;
          renderDrawModal();
          toast(payFailMessage(rsp), 'err');
          return;
        }
        return issuePaidCoupons(rsp && rsp.paymentId ? rsp.paymentId : pid, ctx).then(function () {
          payUi.busy = false;
        });
      }).catch(function (e) {
        payUi.busy = false;
        clearPayPending();
        renderDrawModal();
        toast(errMsg(e), 'err');
      });
    });
  }

  /* ---------- 모바일 리디렉션 복귀 처리 ----------
     포트원이 redirectUrl 로 돌려보내면 ?kjpay=1&paymentId=...&code=... 가 붙는다.
     URL 의 paymentId 를 감지해 서버 검증 → 쿠폰 지급/배송 생성까지 이어서 처리한다. */
  function handlePaymentReturn() {
    var q;
    try { q = new URLSearchParams(location.search); } catch (e) { return; }
    var pid = q.get('paymentId') || '';
    var flag = q.get(PAY_RETURN_FLAG) === '1';
    if (!pid && !flag) return;

    var code = q.get('code') || '';
    var message = q.get('message') || '';
    var ctx = readPayPending();

    /* 같은 URL 로 새로고침해도 두 번 처리되지 않게 주소를 먼저 정리한다 */
    cleanPayUrl();

    if (code) {
      clearPayPending();
      toast('결제가 완료되지 않았어요' + (message ? ': ' + message : ' (' + code + ')'), 'err');
      return;
    }
    if (!pid) return;
    if (!ctx || !ctx.kind) return;   /* 이 브라우저에 남은 결제 문맥이 없으면 서버도 지급하지 않는다 */
    if (Date.now() - (Number(ctx.at) || 0) > PAY_PENDING_TTL) {
      clearPayPending();
      toast('결제 정보가 만료됐어요. 결제가 승인됐다면 결제번호(' + pid + ')를 카카오톡 채널로 알려 주세요.', 'err');
      return;
    }

    if (ctx.kind === 'coupon' && ctx.boardId) {
      if (ui.view !== 'board' || ui.boardId !== ctx.boardId) {
        location.hash = '#/board/' + ctx.boardId;
      }
      toast('결제를 확인하고 뽑기권을 지급하고 있어요…', 'info');
      issuePaidCoupons(pid, ctx).catch(function (e) { toast(errMsg(e), 'err'); });
      return;
    }
    if (ctx.kind === 'delivery') {
      toast('결제를 확인하고 배송을 신청하고 있어요…', 'info');
      finalizePaidDelivery(pid, ctx).catch(function (e) { toast(errMsg(e), 'err'); });
    }
  }
  function cleanPayUrl() {
    try {
      var hash = location.hash || '';
      history.replaceState(null, '', location.pathname + hash);
    } catch (e) {}
  }

  /* =========================================================
     보관함 배송 신청 — 택배비 4,000원 (카드결제 + 포인트 사용)
     ========================================================= */
  function deliveryPayHTML(bal) {
    bal = Math.max(0, Number(bal) || 0);
    var maxPartial = Math.min(3000, bal, 4000);
    var canFull = bal >= 4000;
    var canPartial = maxPartial >= 1000;   /* 카드 결제가 1,000원 이상 남으려면 3,000P 이하 */
    return '' +
      '<div class="ship-fee" data-fee="new">' +
        '<span class="ship-fee-row"><em>택배비</em><b>' + won(DELIVERY_FEE_POINTS) + '</b></span>' +
        '<span class="ship-fee-row"><em>보유 포인트</em><b>' + fmt(bal) + 'P</b></span>' +
        (bal > 0
          ? '<label class="pay-use-check"><input type="checkbox" name="usePoints" data-role="pay-use-points">' +
              '<span>보유 포인트 사용' + (canPartial ? ' (최대 ' + fmt(maxPartial) + 'P)' : '') + '</span></label>' +
            '<div class="pay-use-box" hidden>' +
              '<div class="pay-use-row">' +
                '<input type="number" inputmode="numeric" name="usedPoints" min="0" max="' + fmt(Math.min(4000, bal)) + '" step="100" value="0" aria-label="사용할 포인트">' +
                '<span class="pay-use-unit">P</span>' +
                (canPartial ? '<button type="button" class="pay-use-btn" data-action="pay-points-max">최대 ' + fmt(maxPartial) + 'P</button>' : '') +
                (canFull ? '<button type="button" class="pay-use-btn" data-action="pay-points-all">전액 4,000P</button>' : '') +
              '</div>' +
              '<p class="ship-fee-note">카드 결제는 <b>1,000원부터</b> 가능해요. 부분 사용은 최대 3,000P까지, 4,000P를 다 쓰면 카드 결제 없이 신청됩니다.</p>' +
            '</div>'
          : '') +
        '<span class="ship-fee-row is-after"><em>결제 예정</em><b data-role="pay-summary">카드 ' + won(DELIVERY_FEE_POINTS) + '</b></span>' +
        '<span class="ship-fee-warn" data-role="pay-warn" hidden></span>' +
      '</div>';
  }

  function readDeliveryPay(form) {
    var bal = Math.max(0, Number(me() && me().points || 0));
    var useEl = form ? form.querySelector('input[name="usePoints"]') : null;
    var use = !!(useEl && useEl.checked);
    var inp = form ? form.querySelector('input[name="usedPoints"]') : null;
    var used = 0;
    if (use) {
      used = Math.round(Number(String(inp ? inp.value : '0').replace(/[^0-9]/g, '')) || 0);
      used = Math.max(0, Math.min(4000, Math.min(bal, used)));
    }
    var card = DELIVERY_FEE_POINTS - used;
    return { use: use, used: used, card: card, bal: bal, bad: card > 0 && card < FD_MIN_CARD };
  }

  function syncDeliveryPay(form) {
    if (!form) return;
    var st = readDeliveryPay(form);
    var box = form.querySelector('.pay-use-box');
    if (box) box.hidden = !st.use;
    var inp = form.querySelector('input[name="usedPoints"]');
    if (inp && st.use && document.activeElement !== inp) inp.value = st.used;
    var sum = form.querySelector('[data-role="pay-summary"]');
    if (sum) {
      sum.textContent = st.card > 0
        ? ('카드 ' + won(st.card) + (st.used ? ' + ' + fmt(st.used) + 'P' : ''))
        : (fmt(st.used) + 'P 전액 사용');
    }
    var warn = form.querySelector('[data-role="pay-warn"]');
    if (warn) {
      warn.hidden = !st.bad;
      warn.textContent = st.bad
        ? ('카드 결제가 ' + won(st.card) + '이 됩니다. 1,000원 미만은 카드결제가 안 돼서 최대 3,000P까지만 쓸 수 있어요.')
        : '';
    }
    var submit = form.querySelector('button[type="submit"]');
    if (submit && submit.getAttribute('data-new-label')) {
      var mergeOn = form.querySelector('input[name="mergeMode"]') && form.querySelector('input[name="mergeMode"]').checked;
      if (!mergeOn) {
        var label = st.card > 0
          ? ('배송 신청 · 카드 ' + won(st.card) + (st.used ? ' + ' + fmt(st.used) + 'P' : ''))
          : ('배송 신청 · ' + fmt(st.used) + 'P 사용');
        submit.setAttribute('data-new-label', label);
        submit.textContent = label;
      }
    }
    var err = form.querySelector('[data-role="delivery-error"]');
    if (err && st.bad) err.textContent = '';
  }

  /* 배송 신청 제출 — 포인트 전액이면 카드 없이, 일부/0P면 카드 결제 후 서버 검증 */
  function submitDeliveryPay(form, kind, ids, info, saveAddr) {
    var pay = readDeliveryPay(form);
    var errEl = form.querySelector('[data-role="delivery-error"]');
    function fail(msg) { if (errEl) errEl.textContent = msg; }

    if (pay.bad) { fail('카드 결제가 ' + won(pay.card) + '이 됩니다. 1,000원 미만은 카드결제가 안 돼서 최대 3,000P까지만 쓸 수 있어요.'); return; }
    if (pay.card <= 0) { submitDeliveryPointsOnly(form, kind, ids, info, pay, saveAddr); return; }

    var cfg = payConfig();
    if (!cfg) { fail('결제 설정을 불러오지 못했어요. 잠시 후 다시 시도해 주세요.'); return; }
    var user = me();
    var btn = form.querySelector('button[type="submit"]');
    var restoreLabel = btn ? btn.getAttribute('data-new-label') || '배송 신청' : '';
    function busy(on, text) {
      if (!btn) return;
      btn.disabled = on;
      btn.setAttribute('aria-disabled', on ? 'true' : 'false');
      btn.textContent = on ? text : restoreLabel;
    }

    probePayReady().then(function (ready) {
      if (!ready || !ready.ready) { fail(payReadyLabel() || '지금은 카드결제를 사용할 수 없어요.'); return; }
      var pid = newPaymentId();
      var ctx = {
        kind: 'delivery', drawIds: ids, usedPoints: pay.used, card: pay.card,
        info: info, saveAddress: !!saveAddr, at: Date.now()
      };
      savePayPending(ctx);
      busy(true, '결제창 여는 중…');
      loadPortOne().then(function (PortOne) {
        return PortOne.requestPayment({
          storeId: cfg.storeId,
          channelKey: cfg.channelKey,
          paymentId: pid,
          orderName: '쿠지킹 택배비 ' + pay.card.toLocaleString('ko-KR') + '원',
          totalAmount: pay.card,
          currency: 'KRW',
          payMethod: 'CARD',
          /* 배송 신청은 주소가 있어야 만들 수 있어 서버가 자동 생성하지 않는다.
             결제가 누락됐을 때 바로 찾아볼 수 있게 회원·포인트·건수만 남긴다. */
          customData: payCustomData({ kind: 'delivery', usedPoints: pay.used, card: pay.card, n: ids.length }),
          customer: {
            fullName: info.recipient || (user && user.nickname) || '쿠지킹 회원',
            phoneNumber: digitsOnly(info.phone || (user && user.phone)),
            email: (user && user.email) || ''
          },
          redirectUrl: payReturnUrl(),
          forceRedirect: false
        });
      }).then(function (rsp) {
        if (rsp && rsp.code) {
          clearPayPending();
          busy(false);
          fail(payFailMessage(rsp));
          return;
        }
        return finalizePaidDelivery(rsp && rsp.paymentId ? rsp.paymentId : pid, ctx).then(function () {
          busy(false);
        }, function (e) {
          busy(false);
          fail(errMsg(e));
        });
      }).catch(function (e) {
        clearPayPending();
        busy(false);
        fail(errMsg(e));
      });
    });
  }

  /* 포인트 전액(4,000P) — 카드 없이 서버 함수로 한 번에 처리.
     새 서버 함수가 아직 없는 DB 에서는 기존 request_delivery 로 안전하게 되돌아간다. */
  function submitDeliveryPointsOnly(form, kind, ids, info, pay, saveAddr) {
    var btn = form.querySelector('button[type="submit"]');
    var errEl = form.querySelector('[data-role="delivery-error"]');
    var restoreLabel = btn ? btn.getAttribute('data-new-label') || '배송 신청' : '';
    if (btn) { btn.disabled = true; btn.textContent = '신청 중…'; }

    callPayDelivery('', ids, pay.used, info).then(function (data) {
      if (saveAddr) saveDefaultAddress({ recipient: info.recipient, phone: info.phone, postcode: info.postcode, address: fieldValue(form, 'address').trim(), detail: fieldValue(form, 'detail').trim(), memo: info.memo });
      ui.selDraws = [];
      closeModal();
      ui.myTab = 'inventory';
      renderAll();
      toast('배송 신청을 접수했어요. ' + fmt(pay.used) + 'P가 차감됐어요. 출고되면 운송장이 표시됩니다.', 'ok');
    }).catch(function (e) {
      var missing = isMissingRpc(e);
      if (missing && pay.used >= DELIVERY_FEE_POINTS) {
        /* 아직 v4.5.0 SQL 을 실행하지 않은 서버 — 예전 포인트 차감 함수로 그대로 진행 */
        var legacy = kind === 'batch' ? Backend.requestBatchDelivery(ids, info) : Backend.requestDelivery(ids[0], info);
        legacy.then(function () {
          ui.selDraws = [];
          closeModal();
          ui.myTab = 'inventory';
          renderAll();
          toast('배송 신청을 접수했어요. ' + fmt(DELIVERY_FEE_POINTS) + 'P가 차감됐어요.', 'ok');
        }).catch(function (e2) {
          if (errEl) errEl.textContent = errMsg(e2);
          if (btn) { btn.disabled = false; btn.textContent = restoreLabel; }
        });
        return;
      }
      if (btn) { btn.disabled = false; btn.textContent = restoreLabel; }
      if (errEl) errEl.textContent = isMissingRpc(e)
        ? '카드결제 서버 설정이 아직 준비되지 않았어요. 지금은 포인트 4,000P로 신청하거나 스마트스토어를 이용해 주세요.'
        : errMsg(e);
    });
  }

  /* 배송 신청 서버 처리 (v4.5.17)
     · 카드 결제분이 있으면 → AWS 검증 서버가 포트원 실조회 후 배송 생성 (+포인트 차감)
     · 포인트 전액(카드 0원)이면 → 기존 DB 함수 kj_pay_delivery (결제 검증이 필요 없다) */
  function callPayDelivery(paymentId, ids, usedPoints, info) {
    if (!Backend.sb || Backend.mode !== 'supabase') {
      return Promise.reject(new Error('서버에 연결되지 않아 배송 신청을 처리할 수 없어요.'));
    }
    var used = Math.max(0, Number(usedPoints) || 0);
    var card = DELIVERY_FEE_POINTS - used;
    if (card > 0 && paymentId) {
      return payAccessToken().then(function (tok) {
        if (!tok) throw new Error('로그인이 만료됐어요. 다시 로그인한 뒤 배송 신청을 다시 시도해 주세요.');
        return verifyFetch('/api/pay/delivery', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + tok },
          body: JSON.stringify({
            paymentId: paymentId,
            drawIds: ids || [],
            usedPoints: used,
            recipient: info.recipient,
            phone: info.phone,
            postcode: info.postcode || '',
            address: info.address,
            memo: info.memo || ''
          })
        }, 25000);
      });
    }
    return Backend.sb.rpc('kj_pay_delivery', {
      p_payment_id: paymentId || null,
      p_draw_ids: ids,
      p_used_points: usedPoints,
      p_recipient: info.recipient,
      p_phone: info.phone,
      p_postcode: info.postcode || '',
      p_address: info.address,
      p_memo: info.memo || null
    }).then(function (res) {
      if (res.error) {
        var e = new Error(String(res.error.message || '배송 신청에 실패했어요.'));
        e.code = res.error.code;
        e.details = res.error.details;
        throw e;
      }
      return res.data || {};
    });
  }

  /* 카드 결제 성공 → 서버 검증 → 배송 생성 → 안내 (모바일 리디렉션 복귀에서도 같은 함수) */
  function finalizePaidDelivery(paymentId, ctx) {
    var info = (ctx && ctx.info) || {};
    return callPayDelivery(paymentId, ctx.drawIds || [], Number(ctx.usedPoints) || 0, info).then(function (data) {
      clearPayPending();
      ui.selDraws = [];
      if (ctx.saveAddress && info.address) {
        saveDefaultAddress({ recipient: info.recipient, phone: info.phone, postcode: info.postcode, address: info.address, detail: info.detail, memo: info.memo });
      }
      closeModal();
      ui.myTab = 'inventory';
      return Backend.refreshData().then(function () {
        renderAll();
        var used = Number(data && data.points_used) || 0;
        var card = Number(data && data.amount_charged) || 0;
        toast('📦 배송 신청 완료! ' + (card > 0 ? ('카드 ' + won(card) + (used ? ' + ' + fmt(used) + 'P' : '')) : (fmt(used) + 'P')) +
          ' 결제 · 상품 ' + fmt(Number(data && data.count) || (ctx.drawIds || []).length) + '건이 한 상자로 출고 준비됩니다.', 'ok');
      });
    });
  }

  /* ---------- 유튜브 라이브 ---------- */
  var YT_LIVE_SOON = '현재 라이브 방송 준비 중입니다! 관리자 설정에서 유튜브 주소를 연결할 수 있어요.';

  /* 입력값을 방문자에게 열어 줄 주소로 바꾼다. @핸들이나 채널 주소는 /live 로 붙는다. */
  function youtubeLiveTarget(raw) {
    var s = String(raw == null ? '' : raw).trim().replace(/\/+$/, '');
    if (!s) return '';
    /* @핸들, 또는 점·슬래시 없는 채널명 */
    if (/^@[A-Za-z0-9._-]{2,60}$/.test(s)) return 'https://www.youtube.com/' + s + '/live';
    if (!/[\/\s]/.test(s) && !/\.[a-z]{2,}$/i.test(s) && /^[A-Za-z0-9._-]{2,60}$/.test(s)) {
      return 'https://www.youtube.com/@' + s + '/live';
    }
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    var url;
    try { url = new URL(s); } catch (e) { return ''; }
    var host = url.hostname.toLowerCase().replace(/^www\./, '');
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)) return '';
    if (!/(^|\.)youtube\.com$/.test(host)) return url.href;
    var path = url.pathname.replace(/\/+$/, '');
    if (!path) return 'https://www.youtube.com/';
    if (url.searchParams.get('v') || url.searchParams.get('list')) return url.href;
    if (/^\/(live|watch|shorts|embed|playlist)\//i.test(path)) return url.href;
    if (/\/(live|videos|streams|shorts|watch|playlist|embed|results|hashtag)$/i.test(path)) return url.href;
    return url.protocol + '//' + url.host + path + '/live';
  }

  function youtubeLiveEnabled() {
    return state.settings.youtubeLiveEnabled !== false;
  }

  function youtubeLiveUrl() {
    return youtubeLiveTarget(state.settings.youtubeLiveUrl);
  }

  function youtubeLiveSql(raw, enabled) {
    var value = String(raw || '').replace(/'/g, "''");
    return "insert into public.app_settings (key, value) values\n" +
      "  ('youtube_live_url', '" + value + "'),\n" +
      "  ('youtube_live_enabled', '" + (enabled ? 'true' : 'false') + "')\n" +
      "on conflict (key) do update set value = excluded.value;";
  }

  function openInNewTab(url) {
    if (!url) return false;
    try {
      var a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      a.remove();
      return true;
    } catch (e) {
      var win = window.open(url, '_blank', 'noopener');
      if (win) { try { win.opener = null; } catch (e2) {} }
      return !!win;
    }
  }

  function openYoutubeLive() {
    var target = youtubeLiveUrl();
    if (target) {
      openInNewTab(target);
      return true;
    }
    openModal('<div class="yt-soon">' +
      '<span class="yt-soon-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><rect x="1.6" y="4.6" width="20.8" height="14.8" rx="4.4" fill="currentColor"/><path d="M10.2 8.9l5.6 3.1-5.6 3.1z" fill="#fff"/></svg></span>' +
      '<h2 class="modal-title" id="modalTitle">유튜브 라이브</h2>' +
      '<p class="modal-sub">' + h(YT_LIVE_SOON) + '</p>' +
      '<div class="modal-actions"><button class="btn btn-dark" type="button" data-action="close-modal">확인</button></div>' +
      '</div>');
    return false;
  }

  async function saveYoutubeLive(raw, enabled) {
    var url = String(raw || '').trim();
    if (Backend.mode === 'local') {
      state.settings.youtubeLiveUrl = url;
      state.settings.youtubeLiveEnabled = !!enabled;
      persist();
      return 'local';
    }
    var res = await Backend.sb.from('app_settings').upsert([
      { key: 'youtube_live_url', value: url },
      { key: 'youtube_live_enabled', value: enabled ? 'true' : 'false' }
    ], { onConflict: 'key' });
    if (res.error) throw res.error;
    state.settings.youtubeLiveUrl = url;
    state.settings.youtubeLiveEnabled = !!enabled;
    return 'server';
  }

  function updateYoutubePreview() {
    var box = $('#ytLivePreview');
    if (!box) return;
    var input = $('form[data-form="save-youtube"] input[name="url"]');
    var raw = input ? input.value.trim() : String(state.settings.youtubeLiveUrl || '');
    if (!raw) {
      box.innerHTML = '아직 주소를 넣지 않았어요. 방문자가 <b>라이브</b> 버튼을 누르면 “라이브 방송 준비 중” 안내가 보입니다.';
      return;
    }
    var target = youtubeLiveTarget(raw);
    if (!target) {
      box.innerHTML = '주소를 확인해 주세요. 예: <code>@kujiking</code> 또는 <code>https://www.youtube.com/@kujiking/live</code>';
      return;
    }
    box.innerHTML = '방문자에게는 이 주소가 열립니다 → <a href="' + h(target) + '" target="_blank" rel="noopener">' + h(target) + '</a>';
  }

  function renderYoutubeSettings() {
    var form = $('form[data-form="save-youtube"]');
    if (form) {
      var input = form.querySelector('input[name="url"]');
      var check = form.querySelector('input[name="enabled"]');
      if (input && document.activeElement !== input) input.value = state.settings.youtubeLiveUrl || '';
      if (check) check.checked = youtubeLiveEnabled();
    }
    var badge = $('#ytLiveStateBadge');
    if (badge) {
      var on = youtubeLiveEnabled();
      badge.className = 'badge ' + (on ? 'badge-live' : 'badge-closed');
      badge.textContent = on ? '상단 버튼 표시 중' : '상단 버튼 숨김';
      badge.hidden = false;
    }
    var code = $('#ytLiveSqlCode');
    if (code) code.textContent = youtubeLiveSql(state.settings.youtubeLiveUrl || '', youtubeLiveEnabled());
    updateYoutubePreview();
  }

  /* ---------- 고객센터 · 배송비 ---------- */
  /* v4.4.12 — 보관함 배송 신청은 1회당 4,000P(택배비 4,000원 상당)를 굿즈 포인트에서 차감한다.
     v4.4.21 — 합배송도 같은 4,000P를 한 번만 차감한다(건수와 무관).
     서버(public.request_delivery)도 같은 금액을 검증·차감하므로 두 곳의 숫자를 함께 바꾼다.
     supabase/kujiking_delivery_4000p.sql */
  var DELIVERY_FEE_POINTS = 4000;
  /* v4.4.21 — 합배송: 여러 개를 골라도 신청 1회로 묶여 같은 4,000P가 한 번만 차감된다.
     서버(public.request_batch_delivery)도 4,000P를 한 번만 차감한다. */
  var DELIVERY_BATCH_MAX = 30;
  /* v4.5.0 — 택배비는 카드결제가 기본, 포인트는 체크해서 사용 */
  var SHIP_NOTICE_DEFAULT = '보관함 배송 신청 1회당 택배비 4,000원 (카드결제, 개별·합배송 모두 1회) · 보유 포인트를 체크하면 포인트로 낼 수 있어요';
  /* v4.4.64 — 스마트스토어에서 택배비 4,000원을 함께 결제한 주문은 교환 코드를 등록하면 4,000P로 되돌려 적립된다.
     (방문수령·무료배송 주문은 적립 대상 아님 — 서버 kujiking_shipping_bonus_4000p.sql 과 같은 기준) */
  var SHIP_BONUS_NOTICE = '스마트스토어에서 택배비 4,000원을 함께 결제한 주문은 교환 코드 등록 시 4,000P가 함께 적립됩니다. (방문수령·무료배송 제외)';
  var KAKAO_SOON = '현재 1:1 카카오톡 상담을 연결 중입니다! 잠시만 기다려 주세요.';

  function shippingNotice() {
    var s = String(state.settings.shippingFeeNotice == null ? '' : state.settings.shippingFeeNotice).replace(/\s+/g, ' ').trim();
    return s || SHIP_NOTICE_DEFAULT;
  }

  /* 입력값을 새 창으로 열 주소로 바꿈다. http(s) 주소가 아니면 빈 값. */
  function kakaoTarget(raw) {
    var s = String(raw == null ? '' : raw).trim();
    if (!s) return '';
    if (!/^https?:\/\//i.test(s)) s = 'https://' + s;
    var url;
    try { url = new URL(s); } catch (e) { return ''; }
    if (!/^https?:$/.test(url.protocol)) return '';
    var host = url.hostname.toLowerCase();
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)) return '';
    return url.href;
  }

  function kakaoOpenchatUrl() {
    return kakaoTarget(state.settings.kakaoOpenchatUrl) || KAKAO_CHAT_URL;
  }

  function kakaoMarkHTML(cls) {
    return '<span class="kakao-mark' + (cls ? ' ' + cls : '') + '" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="M12 2.9c-5.3 0-9.6 3.4-9.6 7.6 0 2.7 1.8 5.1 4.4 6.4l-1 3.3c-.1.4.3.7.6.5l4-2.5c.5.1 1 .1 1.6.1 5.3 0 9.6-3.4 9.6-7.6S17.3 2.9 12 2.9z" fill="currentColor"/></svg></span>';
  }

  function kakaoPillHTML(cls) {
    return '<button class="kakao-pill' + (cls ? ' ' + cls : '') + '" type="button" data-action="open-kakao">' +
      kakaoMarkHTML() +
    '<span class="kakao-pill-word">1:1 카카오톡 문의</span></button>';
  }

  function openKakaoInquiry(raw) {
    var target = kakaoTarget(raw) || kakaoOpenchatUrl();
    if (target) {
      openInNewTab(target);
      return true;
    }
    openModal('<div class="kakao-soon">' +
      '<span class="kakao-soon-mark" aria-hidden="true">' + kakaoMarkHTML('kakao-mark-lg') + '</span>' +
      '<h2 class="modal-title" id="modalTitle">1:1 카카오톡 문의</h2>' +
      '<p class="modal-sub">' + h(KAKAO_SOON) + '</p>' +
      '<div class="modal-actions"><button class="btn btn-dark" type="button" data-action="close-modal">확인</button></div>' +
      '</div>');
    return false;
  }

  /* =========================================================
     v4.4.3 — '쿠폰 구매하기' 플로팅 버튼 + 네이버 스마트스토어 팝업 (v4.4.4 문자 자동 발송 안내)
     · 카톡 문의 버튼과 같은 알약형·같은 크기, 색만 코랄 오렌지로 구분.
     · 버튼을 끌어(마우스·터치) 화면 안 원하는 곳으로 옮길 수 있고 위치는 이 브라우저에 기억한다.
     · 스마트스토어는 X-Frame-Options 로 iframe 이 막혀 있어, 사이트 안 모달에서
       상품 3개(우사기·크리스마스·스페셜 이벤트)와 전체 보기를 새 창/새 탭으로 바로 연다.
     ========================================================= */
  var COUPON_FAB_POS_KEY = 'kujiking.couponFab.pos.v1';

  function couponStoreModalHTML() {
    return '<div class="store-pop">' +
      '<p class="store-pop-kicker">Naver Smartstore</p>' +
      '<h2 class="modal-title" id="modalTitle">쿠폰 구매하기</h2>' +
      '<p class="modal-sub">네이버 스마트스토어에서 <b>1장 = 1쿠폰</b>으로 바로 살 수 있어요.</p>' +
      /* v4.4.4 — 결제 후 코드가 문자로 자동 발송된다는 안내를 팝업 맨 위에 크게 둔다 */
      '<div class="sms-notice">' +
        '<p class="sms-notice-title">📩 결제 후 1분 내 <span class="sms-notice-key">문자로 교환 코드</span>가 즉시 자동 발송됩니다!</p>' +
        '<p class="sms-notice-body">휴대폰 문자(<b>010-8383-9273</b> · <b>[쿠지킹]</b>)를 확인하신 뒤, 홈페이지 <b>교환 코드 입력</b>에 넣으면 바로 뽑으실 수 있어요.</p>' +
        '<p class="sms-notice-sub">※ 2분 이상 문자가 안 오면 스팸함을 확인한 뒤 카카오톡 채널 또는 네이버 톡톡으로 문의해 주세요.</p>' +
      '</div>' +
      '<a class="store-pop-item" href="' + STORE_USAGI_URL + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="store-pop-item-emoji" aria-hidden="true">🐰</span>' +
        '<span class="store-pop-item-body">' +
          '<span class="store-pop-name">갸루 우사기 너 어딧어? · 400뽑</span>' +
          '<span class="store-pop-price"><b>11,000원</b><em>1장</em></span>' +
        '</span>' +
        '<span class="store-pop-go">구매 →</span>' +
      '</a>' +
      '<a class="store-pop-item" href="' + STORE_XMAS_URL + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="store-pop-item-emoji" aria-hidden="true">🎄</span>' +
        '<span class="store-pop-item-body">' +
          '<span class="store-pop-name">크리스마스 치이카와</span>' +
          '<span class="store-pop-price"><b>15,500원</b><em>1장</em></span>' +
        '</span>' +
        '<span class="store-pop-go">구매 →</span>' +
      '</a>' +
      '<a class="store-pop-item" href="' + STORE_EVENT_URL + '" target="_blank" rel="noopener noreferrer">' +
        '<span class="store-pop-item-emoji" aria-hidden="true">🎪</span>' +
        '<span class="store-pop-item-body">' +
          '<span class="store-pop-name">스페셜 이벤트 · 300뽑</span>' +
          '<span class="store-pop-price"><b>15,500원</b><em>1장</em></span>' +
        '</span>' +
        '<span class="store-pop-go">구매 →</span>' +
      '</a>' +
      '<a class="store-pop-all" href="' + STORE_URL + '" target="_blank" rel="noopener noreferrer">쿠지킹 스마트스토어 전체 보기 ↗</a>' +
      '<div class="store-pop-note">' +
        '<span class="store-pop-note-title">구매 후 교환 코드 받는 순서</span>' +
        '<p><b>①</b> 스마트스토어에서 결제 → <b>②</b> 1분 내 휴대폰 문자로 <b>교환 코드(KJ-XXXX-XXXX)</b> 도착 → <b>③</b> 홈페이지 <b>교환 코드 입력</b>에 코드를 넣으면 장수만큼 뽑기권이 한 번에 지급됩니다.</p>' +
        '<p style="margin-top:7px">카카오톡 채널·네이버 톡톡으로 먼저 코드를 받으신 경우에도 같은 자리에 넣으시면 됩니다. 문자가 오지 않으면 이 채널로 문의해 주세요.</p>' +
        '<div class="store-pop-note-cta">' + kakaoPillHTML('') + '</div>' +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-dark" type="button" data-action="close-modal">닫기</button></div>' +
    '</div>';
  }

  function openCouponStore() {
    openModal(couponStoreModalHTML(), { noAutofocus: true });
    /* 안내 박스의 카카오 버튼이 자동 포커스를 받으면 팝업이 아래로 스크롤된다 —
       포커스는 위쪽 닫기(✕) 버튼에 두고, 팝업은 늘 맨 위 상품부터 보이게 한다. */
    var closeBtn = modalRoot ? modalRoot.querySelector('.modal-close') : null;
    if (closeBtn) {
      try { closeBtn.focus({ preventScroll: true }); }
      catch (e) { try { closeBtn.focus(); } catch (e2) {} }
    }
    if (modalShell) { try { modalShell.scrollTop = 0; } catch (e3) {} }
  }

  function couponFabBounds(el) {
    var r = el.getBoundingClientRect();
    var w = el.offsetWidth || r.width || 160;
    var hgt = el.offsetHeight || r.height || 52;
    var pad = 6;
    return {
      pad: pad, w: w, h: hgt,
      maxLeft: Math.max(pad, window.innerWidth - w - pad),
      maxTop: Math.max(pad, window.innerHeight - hgt - pad)
    };
  }

  /* 화면 밖으로 나가지 않게 잠그고 left/top 으로 놓는다. */
  function couponFabPlace(el, left, top, save) {
    var b = couponFabBounds(el);
    var l = Math.min(Math.max(b.pad, left), b.maxLeft);
    var t = Math.min(Math.max(b.pad, top), b.maxTop);
    el.style.left = l + 'px';
    el.style.top = t + 'px';
    el.style.right = 'auto';
    el.style.bottom = 'auto';
    if (save) {
      try { localStorage.setItem(COUPON_FAB_POS_KEY, JSON.stringify({ left: l, top: t })); } catch (e) {}
    }
    return { left: l, top: t };
  }

  function couponFabRestore(el) {
    var saved = null;
    try { saved = JSON.parse(localStorage.getItem(COUPON_FAB_POS_KEY) || 'null'); } catch (e) {}
    if (!saved || typeof saved.left !== 'number' || typeof saved.top !== 'number') return;
    couponFabPlace(el, saved.left, saved.top, false);
  }

  /* 실제로 끈 뒤 300ms 안에 오는 click 은 무시한다 (드래그와 클릭 구분) */
  function initCouponFab() {
    var el = $('#couponFab');
    if (!el) return;
    var drag = null;
    var lastDragAt = 0;

    el.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var r = el.getBoundingClientRect();
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, left: r.left, top: r.top, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (err) {}
    });

    el.addEventListener('pointermove', function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      if (e.pointerType === 'mouse' && e.buttons === 0) return;
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      /* 6px 를 넘게 끌면 드래그로 본다 — 그 아래는 그냥 누른 것으로 둔다 */
      if (!drag.moved && Math.sqrt(dx * dx + dy * dy) < 6) return;
      if (!drag.moved) { drag.moved = true; el.classList.add('is-dragging'); }
      couponFabPlace(el, drag.left + dx, drag.top + dy, true);
      if (e.cancelable) e.preventDefault();
    });

    function endDrag(e) {
      if (!drag || drag.id !== e.pointerId) return;
      var moved = drag.moved;
      drag = null;
      el.classList.remove('is-dragging');
      try { el.releasePointerCapture(e.pointerId); } catch (err) {}
      if (moved) lastDragAt = Date.now();
    }
    el.addEventListener('pointerup', endDrag);
    el.addEventListener('pointercancel', endDrag);

    el.addEventListener('click', function (e) {
      if (Date.now() - lastDragAt < 300) { e.preventDefault(); e.stopPropagation(); return; }
      openCouponStore();
    });

    /* 화면 크기가 바뀌어도(회전·창 조절) 버튼이 화면 밖에 남지 않게 */
    function reclamp() {
      if (!el.style.left || el.style.left === 'auto') return;
      couponFabPlace(el, parseFloat(el.style.left) || 0, parseFloat(el.style.top) || 0, false);
    }
    window.addEventListener('resize', reclamp);
    window.addEventListener('orientationchange', function () { setTimeout(reclamp, 220); });

    couponFabRestore(el);
    requestAnimationFrame(function () { couponFabRestore(el); });
  }

  /* 방문자 화면(푸터·이용 안내·보관함·배송 신청)의 배송비 문구를 지금 설정값으로 맞춘다. */
  /* v4.3.2 — 헤더·플로팅 카카오 버튼의 href를 지금 설정된 채널 주소로 맞춘다.
     주소가 비어 있으면 기본 채널(https://pf.kakao.com/_xnxhmvX/chat)로 바로 연결된다. */
  function renderKakaoLinks() {
    var url = kakaoOpenchatUrl() || KAKAO_CHAT_URL;
    $$('[data-kakao-link]').forEach(function (el) {
      if (el.getAttribute('href') !== url) el.setAttribute('href', url);
    });
  }

  function renderShippingCopy() {
    var text = shippingNotice();
    $$('[data-ship-notice]').forEach(function (el) {
      if (el.textContent !== text) el.textContent = text;
    });
    var on = !!kakaoOpenchatUrl();
    $$('[data-action="open-kakao"]').forEach(function (el) {
      el.classList.toggle('is-soon', !on);
      el.setAttribute('title', on ? '카카오톡 1:1 상담 열기 (새 창)' : '1:1 카카오톡 상담 연결 준비 중');
    });
    renderKakaoLinks();
  }

  function shipNoticeBoxHTML(cls) {
    return '<div class="ship-note' + (cls ? ' ' + cls : '') + '">' +
      '<span class="ship-note-icon" aria-hidden="true">' + icon('truck') + '</span>' +
      '<div class="ship-note-body">' +
        '<b>배송비 · 포인트 안내</b>' +
        '<p data-ship-notice>' + h(shippingNotice()) + '</p>' +
        /* v4.5.0 — 택배비 결제 방식이 카드결제(포인트 선택 사용)로 바뀐 것을 항상 함께 안내 */
        '<p class="ship-pay-line">택배비는 <b>카드결제</b>가 기본이에요. <b>보유 포인트 사용</b>을 체크하면 포인트로도 낼 수 있어요(카드 최소 1,000원).</p>' +
        '<p class="ship-bonus-line">' + SHIP_BONUS_NOTICE + '</p>' +
      '</div>' +
      kakaoPillHTML('kakao-pill-sm') +
    '</div>';
  }

  /* v4.4.12 — 내 보관함 위에 지금 보유 포인트와 배송 신청 1회 차감액을 나란히 보여 준다. */
  function deliveryPointsBarHTML() {
    var u = me();
    if (!u) return '';
    var bal = Number(u.points || 0);
    var short = bal < DELIVERY_FEE_POINTS;
    /* 라벨과 값을 붙여 읽히게 — 스타일시트가 캐시에 남아 있어도 같은 모양이 나오게 인라인으로 둔다 */
    /* v4.5.0 — 기본은 택배비 4,000원 카드결제, 포인트는 체크해서 사용 */
    return '<div class="ship-fee ship-fee-bar' + '">' +
      '<span class="ship-fee-row" style="justify-content:flex-start;gap:8px"><em>보유 굿즈 포인트</em><b>' + fmt(bal) + 'P</b></span>' +
      '<span class="ship-fee-row" style="justify-content:flex-start;gap:8px"><em>배송 신청 1회</em><b>택배비 ' + won(DELIVERY_FEE_POINTS) + ' (합배송 포함 1회)</b></span>' +
      '</div>';
  }

  function csSettingsSql(kakao, notice) {
    var k = String(kakao || '').replace(/'/g, "''");
    var n = String(notice || '').replace(/'/g, "''");
    return "insert into public.app_settings (key, value) values\n" +
      "  ('kakao_openchat_url', '" + k + "'),\n" +
      "  ('shipping_fee_notice', '" + n + "')\n" +
      "on conflict (key) do update set value = excluded.value;";
  }

  async function saveCsSettings(kakao, notice) {
    var url = String(kakao || '').trim();
    var note = String(notice || '').replace(/\s+/g, ' ').trim();
    if (Backend.mode === 'local') {
      state.settings.kakaoOpenchatUrl = url;
      state.settings.shippingFeeNotice = note;
      persist();
      return 'local';
    }
    var res = await Backend.sb.from('app_settings').upsert([
      { key: 'kakao_openchat_url', value: url },
      { key: 'shipping_fee_notice', value: note }
    ], { onConflict: 'key' });
    if (res.error) throw res.error;
    state.settings.kakaoOpenchatUrl = url;
    state.settings.shippingFeeNotice = note;
    return 'server';
  }

  function csTypedValues() {
    var form = $('form[data-form="save-cs"]');
    var ki = form ? form.querySelector('input[name="kakao"]') : null;
    var ni = form ? form.querySelector('textarea[name="shipping"]') : null;
    return {
      kakao: ki ? ki.value.trim() : String(state.settings.kakaoOpenchatUrl || ''),
      notice: ni ? ni.value.replace(/\s+/g, ' ').trim() : String(state.settings.shippingFeeNotice || '')
    };
  }

  function updateCsPreview() {
    var prev = $('#csPreview');
    if (!prev) return;
    var typed = csTypedValues();
    var noteText = typed.notice || SHIP_NOTICE_DEFAULT;
    var target = kakaoTarget(typed.kakao);
    prev.innerHTML = '<span>방문자에게 보이는 배송비 안내 → <b>' + h(noteText) + '</b></span>' +
      (typed.kakao
        ? (target ? '<span>문의 버튼 → <a href="' + h(target) + '" target="_blank" rel="noopener">' + h(target) + '</a></span>'
                  : '<span>주소를 확인해 주세요. 예: <code>https://pf.kakao.com/_xnxhmvX/chat</code></span>')
        : '<span>문의 버튼 → 지금은 “' + h(KAKAO_SOON) + '” 안내가 보입니다.</span>');
  }

  function renderCsSettings() {
    var form = $('form[data-form="save-cs"]');
    if (form) {
      var ki = form.querySelector('input[name="kakao"]');
      var ni = form.querySelector('textarea[name="shipping"]');
      if (ki && document.activeElement !== ki) ki.value = state.settings.kakaoOpenchatUrl || '';
      if (ni && document.activeElement !== ni) ni.value = state.settings.shippingFeeNotice || '';
    }
    var badge = $('#csStateBadge');
    if (badge) {
      var on = !!kakaoOpenchatUrl();
      badge.className = 'badge ' + (on ? 'badge-live' : 'badge-closed');
      badge.textContent = on ? '카카오톡 상담 연결됨' : '연결 전 · 준비 중 안내';
      badge.hidden = false;
    }
    updateCsPreview();
    var code = $('#csSqlCode');
    if (code) code.textContent = csSettingsSql(state.settings.kakaoOpenchatUrl || '', state.settings.shippingFeeNotice || '');
  }

  function renderHeader() {
    var live = Backend.mode === 'supabase';
    document.body.classList.toggle('is-live', live);
    /* v4.5.71 — 관리자 메뉴는 관리자 계정으로 로그인했을 때만 붙는다 */
    ensureAdminNav(isAdminUnlocked());
    /* v4.4.55 — 비로그인 전용(회원가입 안내·헤더 가입 필·메뉴 가입 버튼)만 보이게 */
    document.body.classList.toggle('is-guest', !me());

    var ytBtn = $('#ytLiveBtn');
    if (ytBtn) {
      var ytOn = youtubeLiveEnabled();
      ytBtn.hidden = !ytOn;
      if (ytOn) {
        var ytReady = !!youtubeLiveUrl();
        ytBtn.classList.toggle('is-soon', !ytReady);
        ytBtn.setAttribute('aria-label', ytReady ? '유튜브 라이브 방송 보기 (새 창)' : '유튜브 라이브 · 방송 준비 중');
        ytBtn.setAttribute('title', ytReady ? '유튜브 라이브 방송 보기' : '라이브 방송 준비 중');
      }
    }
    /* v4.6.16 — 홈 화면 앱(standalone)으로 열렸을 때만 헤더에 새로고침 버튼 */
    var rlBtn = $('#appReloadBtn');
    if (rlBtn) rlBtn.hidden = !isStandaloneApp();

    var btn = $('#authBtn');
    var chip = $('#userChip');
    var user = me();
    /* v4.5.67 — 쪽지함 버튼·안 읽은 수 배지 (로그인 + 쪽지 표가 있는 서버일 때만) */
    var noteOn = noteLinkVisible();
    var unreadNotes = unreadNoteCount();
    $$('[data-note-link]').forEach(function (el) { el.hidden = !noteOn; });
    $$('[data-role="note-badge"]').forEach(function (b) {
      b.hidden = !(noteOn && unreadNotes > 0);
      b.textContent = unreadNotes > 99 ? '99+' : String(unreadNotes);
    });
    $$('[data-nav="admin"]').forEach(function (el) {
      el.hidden = live && !(user && user.isAdmin);
    });
    if (btn) btn.hidden = !!user;
    if (chip) chip.hidden = !user;
    if (user) {
      var av = $('#userAvatar');
      if (av) {
        /* v4.5.67 — 아바타 안에 쪽지 배지(b)가 있어 textContent 로 지우지 않는다 */
        var avIni = $('#userAvatarIni');
        if (avIni) avIni.textContent = (user.nickname || '쿠').charAt(0);
        else av.textContent = (user.nickname || '쿠').charAt(0);
      }
      var nick = $('#userNickname');
      if (nick) nick.textContent = user.nickname || '쿠지팬';
      var cEl = $('#userCoupons');
      if (cEl) cEl.textContent = '쿠폰 ' + fmt(availableCoupons().length);
      var pEl = $('#userPoints');
      if (pEl) pEl.textContent = fmt(user.points || 0) + 'P';
    }
    var modeBar = $('#modeBar');
    if (modeBar) {
      if (Backend.mode === 'supabase') {
        modeBar.hidden = true;
      } else {
        modeBar.hidden = false;
        var barText;
        if (Backend.fallbackReason === 'missing_tables') {
          barText = 'Supabase에 연결했지만 데이터베이스 테이블이 아직 없어 데모 모드로 실행 중입니다 · SQL Editor에서 schema.sql을 실행해 주세요';
        } else if (Backend.fallbackReason === 'network') {
          barText = 'Supabase 서버에 닿지 않아 데모 모드로 실행 중입니다 · 데이터는 이 브라우저에만 저장됩니다';
        } else if (Backend.justFellBack) {
          barText = 'Supabase 설정을 확인하지 못해 데모 모드로 실행 중입니다 · 데이터는 이 브라우저에만 저장됩니다';
        } else {
          barText = '데모 모드 · 데이터는 이 브라우저에만 저장됩니다 · Supabase 키를 넣으면 실시간 서버 모드로 전환됩니다';
        }
        modeBar.innerHTML = '<div class="container mode-inner">' +
          '<span class="mode-dot"></span>' +
          '<b>데모 모드</b>' +
          '<span>' + h(barText) + '</span>' +
          '<a href="#/admin" class="mode-link">' + (Backend.fallbackReason === 'missing_tables' ? 'SQL 실행 안내 →' : '연결 방법 보기 →') + '</a>' +
          '</div>';
      }
    }

    renderShippingCopy();
  }

  /* 좁은 칸(2열) 전용 미니 카드 — v4.5.74
     · 썸네일 위: 상태 배지(진행 중) + 핫딜/품절임박/라스트원 배지
     · 아래: 카테고리 · 제목 2줄 · 가격 + 남은 장수 · 진행바 · 뽑기 버튼 */
  function miniBoardCardHTML(board) {
    var left = remaining(board);
    var lo = lastOneStatus(board);
    var ev = boardEventOf(board);
    var preparing = isPreparingBoard(board);
    var soldout = !preparing && left === 0;
    var closed = !preparing && board.status !== 'open';
    var low = isLowStock(board);
    var statusText = preparing ? '준비중' : soldout ? '전량 소진' : board.status === 'open' ? '진행 중' : '마감';
    var statusCls = preparing ? 'is-preparing' : soldout ? 'is-soldout' : board.status === 'open' ? 'is-live' : 'is-closed';
    var evPct = ev && ev.origPrice > board.price ? Math.round((1 - board.price / ev.origPrice) * 100) : 0;
    var deadline = deadlineBadgeOf(board);   /* v4.6.15 — 마감 임박 빨간 딱지 */
    var flag = closed ? ''   /* v4.6.15 — 종료된 판은 상태 배지만 깔끔히 */
      : deadline ? '<span class="mini-flag is-low">⏰ ' + h(deadline) + '</span>'
      : ev ? '<span class="mini-flag is-event">' + evBadgeIcon(ev) + h(ev.label) + (evPct > 0 ? ' · ' + evPct + '%' : '') + '</span>'
      : preparing ? ''
      : low ? '<span class="mini-flag is-low">🔥 품절임박</span>'
      : (lo && lo.won) ? '<span class="mini-flag is-last">🏆 라스트원</span>'
      : (lo && lo.soon) ? '<span class="mini-flag is-low">🔥 라스트원까지 <b data-live="lastleft">' + fmt(lo.left) + '</b>장</span>' : '';
    var coverInner = board.cover
      ? '<img class="mini-img" src="' + h(coverSrc(board.cover)) + '" alt="' + h(board.category + ' 상품 이미지') + '" loading="lazy" decoding="async">'
      : '<span class="mini-fallback ' + categoryClass(board.category) + '"><b>' + h(board.category || '쿠지') + '</b><small>' + h(board.title.replace(/^\[[^\]]*\]\s*/, '')) + '</small></span>';
    var href = '#/board/' + board.id;
    var cta = preparing ? '<span class="mini-cta is-off">오픈 준비중</span>'
      : soldout ? '<span class="mini-cta is-off">전량 소진</span>'
      : board.status !== 'open' ? '<span class="mini-cta is-off">마감</span>'
      : '<a class="mini-cta" href="' + h(href) + '">뽑기<span aria-hidden="true"> →</span></a>';
    return '<article class="board-card is-mini' +
        (low ? ' is-lowstock' : '') + (soldout ? ' is-soldout' : '') + (closed ? ' is-closed' : '') +
        (preparing ? ' is-preparing' : '') + '" data-board="' + h(board.id) + '">' +
      '<a class="mini-cover" href="' + h(href) + '" aria-label="' + h(board.title) + ' 열기">' + coverInner +
        '<span class="mini-status ' + statusCls + '">' + statusText + '</span>' + flag +
      '</a>' +
      '<div class="mini-body">' +
        '<div class="board-card-cat-row"><span class="board-card-cat">' + h(board.category || '자체 스페셜') + '</span></div>' +
        '<h3><a href="' + h(href) + '">' + h(board.title) + '</a></h3>' +
        '<p class="mini-line"><b>' + won(board.price) + '</b>' +
          (ev && ev.origPrice ? '<s class="price-was">' + won(ev.origPrice) + '</s>' : '') +
          (closed ? '' : '<span>' + (preparing ? '총 <b data-live="left">' + fmt(board.tickets) + '</b>장' : '남은 <b data-live="left">' + fmt(left) + '</b>장') + '</span>') + '</p>' +
        (closed ? '' : '<div class="mini-progress"><div class="progress-fill" data-live="fill" style="width:' + (board.tickets ? Math.round(openedCount(board) / board.tickets * 100) : 0) + '%"></div></div>') +
        cta +
      '</div>' +
    '</article>';
  }

  /* =========================================================
     7. 홈
     ========================================================= */
  /* v4.5.92 — 기남 님 "진행중인판 옆에 남은번호 없애고 인형·마코 몇판, 피규어 몇판"
     · 홈 '진행 중인 판' 탭에 실제로 보이는 판과 같은 기준으로 센다
       (숨김·준비중·마감/완판 제외 → homeGroupBoards 와 같은 목록).
     · 그래서 '인형·마코 N판 + 피규어 M판 = 진행 중인 판'이 항상 맞는다. */
  function paintHomeStats() {
    var live = listedBoards().filter(function (b) { return !isFinishedBoard(b); });
    var counts = { doll: 0, figure: 0 };
    live.forEach(function (b) {
      var g = groupOfBoard(b);
      counts[g] = (counts[g] || 0) + 1;
    });
    var factBoards = $('#factBoards');
    if (factBoards) factBoards.textContent = fmt(live.length);
    var factDoll = $('#factDoll');
    if (factDoll) factDoll.textContent = fmt(counts.doll || 0) + '판';
    var factFigure = $('#factFigure');
    if (factFigure) factFigure.textContent = fmt(counts.figure || 0) + '판';
  }

  function renderHome() {
    var openBoards = state.boards.filter(function (b) { return b.status === 'open'; });

    paintHomeStats();

    var first = pinnedFirst(openBoards) || listedBoards()[0] || publicBoards()[0];
    var chip = $('#heroBoardLink');
    if (chip) chip.href = first ? '#/board/' + first.id : '#/board';
    /* v4.5.25 — 홈 '뽑기권구매 · 홈페이지'는 아직 남은 장이 있는 판의 카드결제로 바로 연결 */
    var buyLink = $('#heroBuySite');
    if (buyLink) {
      var buyBoard = pinnedFirst(openBoards.filter(function (b) { return remaining(b) > 0; })) || first;
      buyLink.href = buyBoard ? '#/board/' + buyBoard.id + '/pay' : '#/board';
    }

    renderFilters();
    renderLiveTicker();
    renderWinnersShowcase();

    var list = $('#boardList');
    if (!list) return;
    if (!state.boards.length) {
      /* 판이 하나도 없을 때 — 데모 판을 되살리지 않고 깔끔한 빈 화면 */
      list.className = 'board-list';
      paintHTML(list, state.loadError
        ? '<div class="card empty board-empty is-error">' +
            '<span class="empty-icon">' + icon('alert') + '</span>' +
            '<h3>판을 불러오지 못했어요</h3>' +
            '<p>서버에 잠시 연결하지 못했습니다. 아래 버튼을 눌러 다시 시도해 주세요.</p>' +
            '<div class="btn-row" style="justify-content:center"><button type="button" class="btn btn-primary" data-action="reconnect-backend">다시 연결</button></div>' +
            '<p class="small muted" data-role="load-error">' + h(state.loadError) + '</p>' +
          '</div>'
        : '<div class="card empty board-empty">' +
            '<span class="empty-icon">' + icon('ticket') + '</span>' +
            '<h3>진행 중인 뽑기판이 없어요</h3>' +
            '<p>새 판을 준비하고 있어요. 곧 첫 쿠지가 열립니다.<br>뽑기권(쿠폰)과 교환 코드는 그대로 사용할 수 있어요.</p>' +
          '</div>');
      var summaryEmpty = $('#filterSummary');
      if (summaryEmpty) summaryEmpty.textContent = '';
      return;
    }
    renderTwoHome(list);
  }

  /* 그룹(인형·마코 / 피규어)별 판 목록
     · 진행 중인 판: 홈 목록에 뜨는 판 중 아직 안 끝난 판
     · 종료된 판: 마감(closed)이거나 전량 소진(남은 0)인 지난 판 (조기마감 포함) */
  function homeGroupBoards(gid) {
    var arr;
    if (ui.homeStatus === 'closed') {
      arr = publicBoards().filter(function (b) {
        return !isPreparingBoard(b) && (b.status === 'closed' || remaining(b) === 0);
      }).filter(function (b) { return groupOfBoard(b) === gid; });
    } else {
      arr = listedBoards().filter(function (b) {
        return groupOfBoard(b) === gid && !isFinishedBoard(b);
      });
    }
    return sortBoardList(arr);
  }

  function twoModeEmptyHTML(g) {
    var closed = ui.homeStatus === 'closed';
    return '<div class="m2-empty"><div>' +
      '<b>' + (closed ? h(g.label) + ' 지난 판이 아직 없어요' : h(g.label) + ' 판은 준비 중이에요') + '</b>' +
      '<p>' + (closed ? '마감된 판이 생기면 이 자리에 모아둘게요.' : '라인업을 확인하고 있어요. 열리면 이 자리에서 바로 보여요.') + '</p>' +
    '</div></div>';
  }

  /* 좌우 2열(파스텔 존) — 왼쪽 인형·마코 / 오른쪽 피규어, 가운데 스티치 점선 */
  function renderTwoHome(list) {
    var dollG = groupById('doll'), figG = groupById('figure');
    var doll = homeGroupBoards('doll');
    var figure = homeGroupBoards('figure');
    function col(g, items) {
      return '<section class="m2-col m2-col--' + g.id + '" aria-label="' + h(g.label) + '">' +
        '<header class="m2-col-head">' +
          '<b>' + h(g.label) + '</b>' +
          '<span class="m2-count">' + items.length + '</span>' +
        '</header>' +
        '<div class="m2-col-list">' +
          (items.length ? items.map(miniBoardCardHTML).join('') : twoModeEmptyHTML(g)) +
        '</div>' +
      '</section>';
    }
    list.className = 'board-list is-m2';
    paintHTML(list, '<div class="m2-cols">' +
      col(dollG, doll) +
      '<div class="m2-divider" aria-hidden="true"><span class="m2-divider-dot"></span></div>' +
      col(figG, figure) +
    '</div>',
    /* v4.5.98 — 서명에는 '카드 모양이 바뀌는 조건'만 넣는다(필터·정렬·상태·품절/임박 여부).
       남은 장수는 매번 바뀌므로 서명에서 빼고, 아래에서 카드 안 숫자만 갈아 끼운다.
       (예전에는 판매 1건마다 목록 전체 innerHTML 이 새로 그려져 스크롤이 튀었다) */
    (ui.homeStatus || '') + '|' + (ui.filters.category || '') + '|' + (ui.filters.price || '') + '|' + (ui.filters.sort || '') + '|' +
      doll.concat(figure).map(function (b) {
        var lo = lastOneStatus(b);
        var ev = boardEventOf(b);
        return b.id + ':' + b.title + ':' + b.tickets + ':' + b.price + ':' + (b.status || '') + ':' + (b.cover || '') +
          ':' + (isPreparingBoard(b) ? 1 : 0) + ':' + (isLowStock(b) ? 1 : 0) + ':' + (remaining(b) === 0 ? 1 : 0) +
          ':' + (lo && lo.won ? 'w' : '') + ':' + (lo && lo.soon ? 's' : '') +
          ':' + (ev ? (ev.label + '|' + (ev.origPrice || '')) : '');
      }).join(','));
    /* 카드가 그대로여도 남은 장수·진행바는 지금 값으로 맞춘다 */
    (function paintMiniCounters() {
      var cards = list.querySelectorAll('article[data-board]');
      if (!cards.length) return;
      var byId = {};
      for (var i = 0; i < cards.length; i++) byId[cards[i].getAttribute('data-board')] = cards[i];
      doll.concat(figure).forEach(function (b) {
        var el = byId[b.id];
        if (!el) return;
        var preparing = isPreparingBoard(b);
        liveSetText(el, 'left', preparing ? fmt(b.tickets) : fmt(remaining(b)));
        liveSetText(el, 'fill', b.tickets ? Math.round(openedCount(b) / b.tickets * 100) : 0);
        var lo2 = lastOneStatus(b);
        if (lo2 && lo2.soon) liveSetText(el, 'lastleft', fmt(lo2.left));
      });
    })();
    var summary = $('#filterSummary');
    if (summary) {
      summary.textContent = (ui.homeStatus === 'closed' ? '종료된 판' : '진행 중인 판') +
        ' · 인형·마코 ' + doll.length + '개 · TCG ' + figure.length + '개';
    }
  }

  function renderHomeHead() {
    var closed = ui.homeStatus === 'closed';
    var title = $('#homeBoardsTitle'), desc = $('#homeBoardsDesc');
    if (title) title.textContent = closed ? '종료된 쿠지판' : '지금 열린 쿠지판';
    if (desc) desc.textContent = closed
      ? '마감·전량 소진된 지난 판을 모아봤어요.'
      : '남은 번호와 상품 구성을 실시간으로 확인하세요.';
    var box = $('#statusChips');
    if (!box) return;
    /* v4.5.76 — 🔥·🏁 이모지는 뺀다 (PC·모바일 모두 텍스트만) */
    var items = [
      { id: 'live', label: '진행 중인 판' },
      { id: 'closed', label: '종료된 판' }
    ];
    box.innerHTML = items.map(function (it) {
      var act = ui.homeStatus === it.id;
      return '<button type="button" class="chip status-pill' + (act ? ' active' : '') + '" role="tab" aria-selected="' + act + '"' +
        ' data-action="home-status" data-value="' + it.id + '">' + h(it.label) + '</button>';
    }).join('');
  }

  function renderFilters() {
    var boards = listedBoards();
    var counts = { doll: 0, figure: 0 };
    boards.forEach(function (b) { counts[groupOfBoard(b)] = (counts[groupOfBoard(b)] || 0) + 1; });
    var sort = $('#boardSort');
    if (sort) sort.value = ui.filters.sort;
    renderHomeHead();
    placeHomeSort();
  }

  /* =========================================================
     v4.5.79 — PC 에서는 정렬을 상태 탭과 같은 줄에 놓는다
     ---------------------------------------------------------
     [진행 중인 판] [종료된 판] [낮은 가격순 ▼] 한 줄.
     모바일·태블릿(≤999px)은 지금처럼 제목 오른쪽에 둔다. (구조는 그대로)
     ========================================================= */
  var HOME_ROW_MQ = (window.matchMedia ? window.matchMedia('(min-width:1000px)') : null);
  function placeHomeSort() {
    var tools = document.querySelector('.home-boards .section-tools');
    var bar = document.querySelector('.home-boards .filter-bar.status-bar');
    var head = document.querySelector('.home-boards .section-head');
    if (!tools || !bar || !head) return;
    var wide = !!(HOME_ROW_MQ && HOME_ROW_MQ.matches);
    var target = wide ? bar : head;
    if (tools.parentNode !== target) target.appendChild(tools);
    bar.classList.toggle('has-sort', wide);
  }
  if (HOME_ROW_MQ) {
    try { HOME_ROW_MQ.addEventListener('change', placeHomeSort); }
    catch (e) { if (HOME_ROW_MQ.addListener) HOME_ROW_MQ.addListener(placeHomeSort); }
  }

  /* 정렬 + 품절·종료 판은 목록 맨 뒤로 (종료된 판 탭도 같은 정렬을 쓴다) */
  function sortBoardList(list) {
    var sort = ui.filters.sort;
    list = list.slice();
    if (sort === 'price-asc') list.sort(function (a, b) { return a.price - b.price; });
    else if (sort === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
    else if (sort === 'ending') {
      list.sort(function (a, b) {
        var ra = a.tickets ? remaining(a) / a.tickets : 1;
        var rb = b.tickets ? remaining(b) / b.tickets : 1;
        return ra - rb;
      });
    } else if (sort === 'new') list.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    else list.sort(function (a, b) { return (pinRank(a) - pinRank(b)) || (openedCount(b) - openedCount(a)); });
    var live = [], done = [];
    list.forEach(function (b) { (isFinishedBoard(b) ? done : live).push(b); });
    return live.concat(done);
  }

  function renderLiveTicker() {
    var box = $('#liveTicker');
    if (!box) return;
    var rows = [];
    /* v4.6.12 — 판마다 최근 6개씩 모아 전체를 최신순으로 다시 정렬한다.
       (예전엔 판마다 4개만 모아서, 한 판에서 5장 이상 최근에 팔리면 5번째부터 잘리고
        다른 판의 8시간·15시간 전 기록이 그 자리에 끼어들었다. 한 판이 상위 6개에
        기여할 수 있는 최대치가 6개라 6개씩 모으면 상위 6개가 빠지지 않는다.
        b.opens 는 항상 최신순으로 유지된다 — applySoldRows·livePollTickets 는 최신순 정렬,
        새 판매는 unshift.) */
    state.boards.forEach(function (b) {
      (b.opens || []).slice(0, 6).forEach(function (o) {
        rows.push({ board: b, open: o });
      });
    });
    rows.sort(function (a, b) { return new Date(b.open.at) - new Date(a.open.at); });
    rows = rows.slice(0, 6);
    if (!rows.length) {
      box.innerHTML = '<div class="ticker-empty"><span class="live-dot"></span>첫 판매를 기다리고 있어요. 첫 번째 주인공이 되어보세요!</div>';
      return;
    }
    box.innerHTML = '<div class="ticker-head"><span class="live-dot"></span><b>실시간 뽑기 현황</b><span class="muted">방금 팔린 번호</span></div>' +
      '<div class="ticker-track">' + rows.map(function (r) {
        return '<a class="ticker-item' + (r.open.last ? ' is-lastone' : '') + '" href="#/board/' + h(r.board.id) + '">' +
          '<span class="ticker-cat">' + h(r.board.category) + '</span>' +
          avatarImgHTML(r.open.avatar, r.open.name || '', 'ticker-av') +
          '<b>' + r.open.n + '번</b>' +
          '<span class="ticker-name">' + h(r.open.name) + '</span>' +
          (r.open.last ? '<span class="ticker-last">🏆 라스트원</span>' : '') +
          '<span class="ticker-time">' + timeAgo(r.open.at) + '</span>' +
        '</a>';
      }).join('') + '</div>';
  }

  /* =========================================================
     v4.4.44 — 쿠지 실시간 당첨 = 순수 CSS 무한 마퀴
     ---------------------------------------------------------
     유저 지적: "쿠지실시간당첨 자꾸멈춰 자동으로 안넘어가거"
     · v4.4.43 은 JS requestAnimationFrame + scrollLeft 로 밀었다.
       아이폰 사파리에서는 손가락이 닿거나(touchstart 일시정지),
       세로로 스크롤하거나, 탭이 백그라운드로 가면 rAF 가 멈춰
       실제로 자주 서 버렸다.
     · 이제 카드 한 벌을 복제해 두고 transform 애니메이션만 돌린다.
       합성 레이어에서 도는 CSS 애니메이션이라 터치·스크롤·rAF 중단과
       무관하게 계속 흐르고, 가로 스크롤바도 생기지 않는다.
     · prefers-reduced-motion 으로도 끄지 않는다(유저 지시: 무조건 돌게).
     · 카드 탭 → 판 상세(#/board/<id>) 이동은 그대로 동작한다.
     ========================================================= */
  var WS_MAX = 50;
  var WS_SPEED = 26;          /* px / 초 — 실시간 뽑기 현황과 같은 결의 속도 */
  var WS_GAP = 10;
  var wsEnsureT = 0;

  function isPointWinOpen(board, o) {
    if (!o) return true;
    var t = (board && board.tiers) ? tierOf(board, o.grade) : null;
    if (t) return isPointTierRow(t);
    return String(o.grade || '').toUpperCase() === 'P';
  }
  /* P상만 빼고 '실물을 받는 당첨'은 등급과 상관없이 전부 노출한다 */
  function isRealWinOpen(board, o) {
    if (!o) return false;
    if (isPointWinOpen(board, o)) return false;
    return !!(o.last || String(o.grade || '').trim());
  }
  /* 등급 배지 — 연파스텔 규칙(v4.4.41) · A상만 선명한 빨강(v4.4.42) · 라스트원은 금색
     v4.4.44 — 배지 글자는 모든 등급에서 진한 잉크(#1f1b18)로 또렷하게 */
  function wsBadgeStyle(g, isLast) {
    if (isLast) return ' style="background:var(--yellow);color:#1f1b18"';
    /* v4.6.31 — 등급 바탕별 대비 글자색 (진한 바탕 흰 글자 · P상 금색) */
    return ' style="background:' + gradeColor(g || 'e') + ';color:' + gradeOnColor(g || 'e') + '"';
  }
  function wsCardHTML(row) {
    var board = row.board, o = row.open;
    var g = String(o.grade || '').toUpperCase();
    var isLast = !!(o.last || g === 'LAST');
    var tier = isLast ? null : tierOf(board, o.grade);
    var img = isLast ? (board.lastOneImage || board.cover) : (tierImageOf(tier) || board.cover);
    var prize = isLast ? (board.lastOneLabel || '라스트원상') : ((tier && tier.label) || (g ? gradeName(g) : '실물 상품'));
    var badge = isLast ? '라스트원' : (g ? gradeName(g) : '당첨');
    var raw = String(o.name || '').trim() || '익명';
    var shown = raw.indexOf('*') >= 0 ? raw : maskName(raw);
    /* v4.4.53 — 라스트원 · A · B · C상은 '상위상'으로 묶어 작은 반짝이로 눈에 띄게
       v4.4.54 — 등급별 반짝이(라스트원 👑🎉 · A 🏆✨ · B/C ✨★)와 data-grade 로 금테·글로우를 가른다 */
    var isTop = isLast || ['A', 'B', 'C'].indexOf(pubGrade(g)) !== -1;
    var topIcon = isLast ? '👑' : (pubGrade(g) === 'A' ? '🏆' : '✨');
    var topIcon2 = isLast ? '🎉' : (pubGrade(g) === 'A' ? '✨' : '★');
    return '<a class="ws-card' + (isLast ? ' is-lastone' : '') + (isTop ? ' is-top' : '') + '"' +
        (isTop ? ' data-grade="' + h(isLast ? 'LAST' : pubGrade(g)) + '"' : '') +
        ' href="#/board/' + h(board.id) + '"' +
        ' title="' + h(board.title + ' · ' + badge + ' ' + prize) + '">' +
        '<span class="ws-thumb">' +
          (img
            ? '<img src="' + h(coverSrc(img)) + '" alt="" loading="lazy" decoding="async">'
            : '<span aria-hidden="true">🎁</span>') +
        '</span>' +
        (isTop ? '<span class="ws-spark" aria-hidden="true">' + topIcon + '</span>' +
                 '<span class="ws-spark2" aria-hidden="true">' + topIcon2 + '</span>' : '') +
        '<span class="ws-body">' +
          '<span class="ws-l1">' +
            '<span class="ws-badge' + (isLast ? ' is-last' : '') + '"' + wsBadgeStyle(g, isLast) + '>' + h(badge) + '</span>' +
            '<b class="ws-prize">' + h(prize) + '</b>' +
          '</span>' +
          '<span class="ws-l2">' +
            '<span class="ws-name">🎉 <b>' + h(shown) + '</b> 님</span>' +
            '<span class="ws-time">' + h(timeAgo(o.at)) + '</span>' +
          '</span>' +
        '</span>' +
      '</a>';
  }

  function wsBoxEl() { return $('#winnersShowcase'); }
  function wsTrackEl() {
    var box = wsBoxEl();
    if (!box || box.hidden) return null;
    return box.querySelector('.ws-track');
  }
  /* 한 벌(카드 묶음)의 폭 + 다음 벌과의 간격 = 애니메이션이 한 번에 이동할 거리 */
  function wsSetSpan(marquee) {
    var sets = marquee.querySelectorAll('.ws-set');
    if (sets.length > 1) return sets[1].offsetLeft - sets[0].offsetLeft;
    return sets.length ? sets[0].offsetWidth + WS_GAP : 0;
  }
  /* 화면 폭을 항상 덮도록 카드 한 벌을 여러 벌 복제하고,
     한 벌 폭·속도(초)를 CSS 변수로 넘긴다. */
  function wsEnsure(track) {
    if (!track) return 0;
    var marquee = track.querySelector('.ws-marquee');
    if (!marquee) return 0;
    var set = marquee.querySelector('.ws-set:not(.is-clone)');
    if (!set) return 0;
    var olds = marquee.querySelectorAll('.ws-set.is-clone');
    for (var k = 0; k < olds.length; k++) olds[k].parentNode.removeChild(olds[k]);
    var vw = track.clientWidth || 320;
    var base = set.offsetWidth + WS_GAP;
    if (base <= WS_GAP + 8) {
      /* 아직 카드 폭이 안 잡혔을 때 — 다음 프레임에 한 번 더 */
      clearTimeout(wsEnsureT);
      wsEnsureT = setTimeout(function () { wsEnsure(wsTrackEl()); }, 90);
      return 0;
    }
    var need = Math.max(2, Math.min(6, Math.ceil((vw + base) / base) + 1));
    while (marquee.querySelectorAll('.ws-set').length < need) {
      var clone = set.cloneNode(true);
      clone.classList.add('is-clone');
      clone.setAttribute('aria-hidden', 'true');
      var links = clone.querySelectorAll('a');
      for (var i = 0; i < links.length; i++) links[i].tabIndex = -1;
      marquee.appendChild(clone);
    }
    var span = wsSetSpan(marquee) || base;
    track._kjWsSpan = span;
    if (track.scrollLeft >= span && span > 0) {
      track.scrollLeft = track.scrollLeft % span;
    }
    return span;
  }
  function wsBindSwipe(track) {
    if (!track || track._kjWsSwipe) return;
    track._kjWsSwipe = true;
    var pauseUntil = 0;
    var touching = false;
    var dragging = false;
    var dragMoved = false;
    var startX = 0;
    var startSL = 0;
    var acc = 0;
    var lastTs = 0;
    var resumeDelay = 800;

    function pause(ms) {
      pauseUntil = Math.max(pauseUntil, performance.now() + (ms || resumeDelay));
    }
    function wrapLoop() {
      var span = track._kjWsSpan || 0;
      if (span <= 0) return;
      if (track.scrollLeft >= span) track.scrollLeft -= span;
      else if (track.scrollLeft <= 1 && touching) { /* 왼쪽 끝 여유 */ }
    }

    track.addEventListener('touchstart', function () {
      touching = true;
      pause(1500);
    }, { passive: true });
    track.addEventListener('touchmove', function () {
      touching = true;
      pause(1500);
    }, { passive: true });
    track.addEventListener('touchend', function () {
      touching = false;
      pause(resumeDelay);
    }, { passive: true });
    track.addEventListener('touchcancel', function () {
      touching = false;
      pause(resumeDelay);
    }, { passive: true });
    track.addEventListener('wheel', function () {
      pause(resumeDelay);
    }, { passive: true });
    track.addEventListener('scroll', function () {
      wrapLoop();
    }, { passive: true });

    track.addEventListener('mousedown', function (e) {
      if (e.button !== 0) return;
      dragging = true;
      dragMoved = false;
      startX = e.clientX;
      startSL = track.scrollLeft;
      pause(2000);
      track.classList.add('is-dragging');
    });
    window.addEventListener('mousemove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 4) dragMoved = true;
      var span = track._kjWsSpan || 0;
      var next = startSL - dx;
      if (span > 0 && next < 0) {
        next += span;
        startSL += span;
      }
      track.scrollLeft = next;
      pause(2000);
    });
    window.addEventListener('mouseup', function () {
      if (!dragging) return;
      dragging = false;
      track.classList.remove('is-dragging');
      pause(resumeDelay);
      if (dragMoved) {
        setTimeout(function () { dragMoved = false; }, 60);
      }
    });
    track.addEventListener('click', function (e) {
      if (dragMoved) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    function tick(ts) {
      if (!document.body.contains(track)) return;
      if (!lastTs) lastTs = ts;
      var dt = Math.min(0.06, Math.max(0, (ts - lastTs) / 1000));
      lastTs = ts;
      var span = track._kjWsSpan || 0;
      if (!touching && !dragging && ts >= pauseUntil && span > 0 && track.clientWidth > 0) {
        acc += WS_SPEED * dt;
        if (acc >= 1) {
          var step = Math.floor(acc);
          acc -= step;
          var next = track.scrollLeft + step;
          if (next >= span) next -= span;
          track.scrollLeft = next;
        }
      } else {
        acc = 0;
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }
  function wsBindResize(box) {
    if (box._kjWsResize) return;
    box._kjWsResize = true;
    window.addEventListener('resize', function () {
      clearTimeout(box._kjWsResizeT);
      box._kjWsResizeT = setTimeout(function () { wsEnsure(wsTrackEl()); }, 220);
    });
    /* 웹폰트가 늦게 붙어 카드 폭이 달라지면 한 번 더 맞춘다 */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { wsEnsure(wsTrackEl()); });
    }
  }

  function renderWinnersShowcase() {
    var box = wsBoxEl();
    if (!box) return;
    var rows = [];
    (state.boards || []).forEach(function (b) {
      (b.opens || []).forEach(function (o) {
        if (isRealWinOpen(b, o)) rows.push({ board: b, open: o });
      });
    });
    rows.sort(function (a, b) { return new Date(b.open.at) - new Date(a.open.at); });
    rows = rows.slice(0, WS_MAX);
    if (!rows.length) {
      box.hidden = true;
      box.innerHTML = '';
      box._kjWsSig = '';
      return;
    }
    /* 같은 목록이면 다시 그리지 않는다 — 실시간 판매 1건마다 재렌더되며
       카드가 처음으로 튀거나 사진이 깜빡이던 문제 방지 */
    var sig = rows.map(function (r) {
      return [r.board.id, r.open.n, r.open.at, r.open.name, r.open.grade, r.open.last ? 1 : 0].join(':');
    }).join('|');
    if (box._kjWsSig === sig && !box.hidden) return;
    box._kjWsSig = sig;
    box.hidden = false;
    box.innerHTML = '<div class="ws-panel">' +
      '<div class="ws-head">' +
        '<span class="ws-live" aria-hidden="true"></span>' +
        '<b class="ws-title">쿠지 실시간 당첨</b>' +
        '<span class="ws-sub">P상 제외 실물 <b>' + fmt(rows.length) + '</b>건</span>' +
      '</div>' +
      '<div class="ws-track" aria-label="쿠지 실시간 당첨 — 옆으로 계속 흐르며 손으로 넘길 수 있어요">' +
        '<div class="ws-marquee">' +
          '<div class="ws-set">' + rows.map(wsCardHTML).join('') + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
    wsBindResize(box);
    var track = wsTrackEl();
    wsEnsure(track);
    wsBindSwipe(track);
  }

  /* =========================================================
     8. 뽑기판
     ========================================================= */
  /* v4.5.88 — 판 상세 오른쪽 엣지 '뽑기판 ↓' 버튼 제어 */
  function updateEdgeJumpBtn() {
    var btn = $('#edgeJumpGrid');
    if (!btn) return;
    if (ui.view !== 'board' || ui.boardTab !== 'main') { btn.hidden = true; return; }
    if (isClosedBoard(getBoard(ui.boardId))) { btn.hidden = true; return; }   /* v4.6.15 종료된 판 */
    var toolbar = $('.board-toolbar');
    var grid = $('#ticketGrid');
    var target = toolbar || grid;
    if (!target) { btn.hidden = true; return; }
    var rect = target.getBoundingClientRect();
    btn.hidden = rect.top <= window.innerHeight * 0.72;
  }
  (function initEdgeJump() {
    var btn = $('#edgeJumpGrid');
    if (btn) {
      btn.addEventListener('click', function () {
        var target = $('.board-toolbar') || $('#ticketGrid');
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    window.addEventListener('scroll', updateEdgeJumpBtn, { passive: true });
    window.addEventListener('resize', updateEdgeJumpBtn, { passive: true });
    window.addEventListener('hashchange', function () { requestAnimationFrame(updateEdgeJumpBtn); });
  })();

  function renderBoard() {
    var board = getBoard(ui.boardId) || firstBoard();
    if (!board) {
      document.body.classList.remove('has-store-bar');
      var hero = $('#boardHero');
      if (hero) hero.innerHTML = '<div class="empty" style="padding:40px"><p>열린 쿠지판이 없어요.</p><a class="btn btn-primary" href="#/admin">판 만들기</a></div>';
      return;
    }
    ui.boardId = board.id;
    renderBoardSwitch(board);
    renderBoardHero(board);
    renderBoardStoreBar(board);
    renderPayCard(board);
    probePayReady().then(function () {
      if (ui.view !== 'board') return;
      var b2 = getBoard(ui.boardId);
      renderPayCard(b2);
      renderBoardStoreBar(b2);
    });
    renderCouponCard(board);
    renderTicketGrid(board);
    renderMultiDraw(board);
    renderQueuePanel(board);
    startQueue(board);
    renderSalesPanel(board);
    renderPrizesPanel(board);
    renderBoardManual(board);
    renderBoardNotice(board);
    $$('.board-tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-board-tab') === ui.boardTab);
    });
    $$('[data-board-panel]').forEach(function (p) {
      p.hidden = p.getAttribute('data-board-panel') !== ui.boardTab;
    });
    /* v4.6.15 — 종료된 판: '뽑기판' 안내 툴바(범례·남음 문구)를 감춘다 */
    var toolbar = $('.board-toolbar');
    if (toolbar) toolbar.hidden = isClosedBoard(board);
    requestAnimationFrame(updateEdgeJumpBtn);
  }

  /* 판 이름을 칩에 넣을 짧은 이름으로 — "[치이카와] 갸루 치이카와 쿠지" → "갸루 치이카와" */
  function boardShortName(board) {
    var t = String((board && board.title) || '').replace(/^\s*\[[^\]]*\]\s*/, '');
    t = t.replace(/\s*이벤트\s*$/i, '').replace(/\s*(쿠지|뽑기)\s*$/i, '').trim();
    return t || String((board && board.category) || '판');
  }

  /* 열린 판이 2개 이상이면 뽑기판 안에서 바로 다른 판으로 넘어가는 칩 바 (v4.2.7) */
  function renderBoardSwitch(board) {
    var el = $('#boardSwitch');
    if (!el) return;
    var open = (state.boards || []).filter(function (b) { return b.status === 'open'; })
      .sort(function (a, b) { return pinRank(a) - pinRank(b); });
    if (open.length < 2) { el.hidden = true; paintHTML(el, ''); return; }
    el.hidden = false;
    paintHTML(el, open.map(function (b) {
      var active = b.id === board.id;
      return '<a class="board-chip' + (active ? ' is-active' : '') + '" data-board="' + h(b.id) + '" href="#/board/' + encodeURIComponent(b.id) + '"' +
        (active ? ' aria-current="page"' : '') + '>' +
        '<span>' + h(boardShortName(b)) + '</span>' +
        '<small>' + fmt(Math.max(0, Number(b.tickets || 0) - openedCount(b))) + '장</small>' +
      '</a>';
    }).join(''), board.id + '|' + open.map(function (b) { return b.id + ':' + openedCount(b); }).join(','));
  }

  function renderBoardHero(board) {
    var el = $('#boardHero');
    if (!el) return;
    var left = remaining(board);
    var pct = board.tickets ? Math.round(openedCount(board) / board.tickets * 100) : 0;
    /* v4.5.82 — 히어로에 '남은 179/200장 (89.5%)' — 남은 비율을 소수 1자리까지(떨어지면 정수) */
    var leftPctNum = board.tickets ? Math.round(left / board.tickets * 1000) / 10 : 0;
    var leftPctText = (Math.round(leftPctNum) === leftPctNum) ? String(leftPctNum) : leftPctNum.toFixed(1);
    var low = isLowStock(board);
    var lo = lastOneStatus(board);
    var ev = boardEventOf(board);
    var pointReward = pointRewardOf(board);
    /* v4.6.41 — P상이 실물(일반등급카드)인 판은 히어로에 '3,000P' 대신 카드 이름을 보여 준다. */
    var pTier = (board.tiers || []).filter(function (t) { return String(t.grade || '').toUpperCase() === 'P'; })[0];
    var pHeroHTML = (pTier && !isPointTierRow(pTier))
      ? ('P상 <b>' + h(pTier.label || '일반등급카드 1장') + '</b>')
      : ('P상 <b>' + fmt(pointReward) + 'P</b>');
    /* v4.6.38 — 관리자가 오리파 준비중 판을 볼 때는 오픈 판과 똑같이 그린다(테스트 표시 없음) */
    var preparing = isPreparingBoard(board) && !isAdminTestBoard(board);
    /* v4.4.7 — 장수만 바뀌었으면 표지 사진까지 다시 그리지 않고
       남은 수·판매 수·진행률만 갈아 끼운다 (사진 재디코딩·깜빡임 방지) */
    var sig = [board.id, board.title, board.category, board.price, board.tickets,
      board.status, board.cover, board.sub || '', low ? 1 : 0, left > 0 ? 1 : 0, preparing ? 1 : 0,
      lo && lo.won ? 'w' + lo.name : '', lo && lo.soon ? 's' + lo.left : '',
      ev ? ev.label : '', ev && ev.origPrice ? ev.origPrice : '', pointReward, pTier ? pTier.label : ''].join('|');
    if (el._kjSig === sig) {
      liveSetText(el, 'left', fmt(left));
      liveSetText(el, 'leftpct', leftPctText);
      liveSetText(el, 'sold', fmt(openedCount(board)));
      liveSetText(el, 'pct', pct + '% 진행');
      liveSetText(el, 'fill', pct);
      return;
    }
    el._kjSig = sig;
    el.classList.toggle('is-lowstock', low);
    /* v4.5.74 — 판 상세 다이어트: 누적 판매·진행률·히어로 버튼을 걷어낸 '남은 장수' 중심 히어로 */
    if (!preparing) {
      el.classList.add('is-clean');
      var closedB = isClosedBoard(board);          /* v4.6.15 — 종료된 판은 장수·진행률을 감춘다 */
      var deadlineH = deadlineBadgeOf(board);      /* v4.6.15 — 마감 임박 빨간 딱지 */
      var cleanFlag = (deadlineH ? '<span class="hero-flag is-low">⏰ ' + h(deadlineH) + '</span>'
        : closedB ? '<span class="hero-flag is-closed">🔒 마감된 판 · 구매 불가</span>'
        : (ev ? '<span class="hero-flag is-event">' + evBadgeIcon(ev) + h(ev.label) + '</span>'
        : (low ? '<span class="hero-flag is-low">🔥 품절임박</span>'
        : (lo && lo.won ? '<span class="hero-flag is-last">🏆 라스트원 ' + h(lo.name) + '</span>'
        : (lo && lo.soon ? '<span class="hero-flag is-low">🔥 라스트원까지 ' + fmt(lo.left) + '장</span>' : '')))));
      el.innerHTML = '' +
        '<div class="board-cover ' + (board.cover ? 'has-image ' : '') + categoryClass(board.category) + '"' +
          (board.cover ? zoomAttrs({ src: coverSrc(board.cover), name: board.title, board: board.category || '쿠지킹' }) : '') + '>' +
          (board.cover
            ? '<img class="cover-img" src="' + h(coverSrc(board.cover)) + '" alt="' + h(board.category + ' 상품 이미지') + '" decoding="async">'
            : '<span class="cover-kicker">KUJIKING KUJI</span>' +
              '<strong class="cover-title">' + h(board.category) + '</strong>' +
              '<span class="cover-sub">' + h(board.sub || '') + '</span>') +
        '</div>' +
        '<div class="board-hero-body">' +
          '<span class="board-hero-kicker">' + h(board.category) + ' · ' + priceBandLabel(board.price) + '</span>' +
          '<h1>' + h(board.title) + '</h1>' +
          '<div class="board-hero-price">' +
            (ev && ev.origPrice ? '<s class="price-was">' + won(ev.origPrice) + '</s>' : '') +
            '<strong>' + won(board.price) + '</strong><span> / 1장</span>' +
          '</div>' +
          '<div class="clean-hero-row">' +
            (closedB ? '' : '<span class="clean-left">남은 <b data-live="left">' + fmt(left) + '</b>' +
              '<span class="clean-total">/' + fmt(board.tickets || 0) + '</span><em>장</em>' +
              '<span class="clean-pct">(<b data-live="leftpct">' + leftPctText + '</b>%)</span></span>') +
            '<span class="clean-point">' + pHeroHTML + '</span>' +
          '</div>' +
          (closedB ? '' : '<div class="progress" style="margin-top:8px;">' +
            /* 진행률 바는 '판매된 비율'(pct) — 실시간 갱신(data-live=\"fill\")·미니 카드와 같은 값 */
            '<div class="progress-track"><div class="progress-fill" data-live="fill" style="width:' + pct + '%"></div></div>' +
          '</div>') +
          (cleanFlag ? '<div class="board-hero-flags">' + cleanFlag + '</div>' : '') +
        '</div>';
      return;
    }
    el.classList.remove('is-clean');
    /* v4.4.40 — 주소 위 배지 더미를 걷어내고 제목·가격·남은 장수·진행률만 남긴다 */
    var evPct = ev && ev.origPrice > board.price ? Math.round((1 - board.price / ev.origPrice) * 100) : 0;
    var evText = ev ? ev.label + (evPct > 0 ? ' · ' + evPct + '% OFF' : '') : '';
    var heroFlag = preparing ? '<span class="hero-flag is-preparing">🔒 오픈 준비중</span>'
      : (board.status !== 'open' && left > 0 ? '<span class="hero-flag is-closed">🔒 마감된 판 · 구매 불가</span>'
      : (ev ? '<span class="hero-flag is-event">' + evBadgeIcon(ev) + h(evText) + '</span>'
      : (low ? '<span class="hero-flag is-low">🔥 품절임박</span>'
      : (lo && lo.won ? '<span class="hero-flag is-last">🏆 라스트원 ' + h(lo.name) + '</span>'
      : (lo && lo.soon ? '<span class="hero-flag is-low">🔥 라스트원까지 ' + fmt(lo.left) + '장</span>' : '')))));
    el.innerHTML = '' +
      '<div class="board-cover ' + (board.cover ? 'has-image ' : '') + categoryClass(board.category) + '"' +
        (board.cover ? zoomAttrs({ src: coverSrc(board.cover), name: board.title, board: board.category || '쿠지킹' }) : '') + '>' +
        (board.cover
          ? '<img class="cover-img" src="' + h(coverSrc(board.cover)) + '" alt="' + h(board.category + ' 상품 이미지') + '" decoding="async">'
          : '<span class="cover-kicker">KUJIKING KUJI</span>' +
            '<strong class="cover-title">' + h(board.category) + '</strong>' +
            '<span class="cover-sub">' + h(board.sub || '') + '</span>') +
      '</div>' +
      '<div class="board-hero-body">' +
        '<span class="board-hero-kicker">' + h(board.category) + ' · ' + priceBandLabel(board.price) + '</span>' +
        '<h1>' + h(board.title) + '</h1>' +
        '<div class="board-hero-price">' +
          (ev && ev.origPrice ? '<s class="price-was">' + won(ev.origPrice) + '</s>' : '') +
          '<strong>' + won(board.price) + '</strong><span> / 1장</span>' +
        '</div>' +
        '<div class="board-meta">' +
          '<span>' + (preparing ? '총 <b>' + fmt(board.tickets) + '</b>장' : '남은 <b data-live="left">' + fmt(left) + '</b>장') + '</span>' +
          '<span>' + pHeroHTML + '</span>' +
          '<span>라스트원상</span>' +
        '</div>' +
        (heroFlag ? '<div class="board-hero-flags">' + heroFlag + '</div>' : '') +
        (preparing ? '' : '<div class="progress">' +
          '<div class="progress-track"><div class="progress-fill" data-live="fill" style="width:' + pct + '%"></div></div>' +
          '<div class="progress-labels"><span>판매 <span data-live="sold">' + fmt(openedCount(board)) + '</span> / ' + fmt(board.tickets) + '</span><span data-live="pct">' + pct + '%</span></div>' +
        '</div>') +
      '</div>' +
      '<div class="board-hero-cta">' +
        (left === 0 && !preparing
          ? '<span class="btn btn-outline" aria-disabled="true">전량 소진</span>'
          : (preparing
            ? '<span class="btn btn-outline" aria-disabled="true">오픈 준비중</span>'
            : (board.status !== 'open'
              ? '<span class="btn btn-outline" aria-disabled="true">마감</span>'
              : '<button class="btn btn-primary" data-action="scroll-grid">번호 골라 뽑기</button>'))) +
        (preparing || board.status !== 'open' ? '' : '<button class="btn btn-outline btn-sm" data-action="open-code-modal">교환 코드 입력</button>') +
      '</div>';
  }

  /* =========================================================
     v4.5.76 — PC 판 상세: 하단 고정 결제바 대신 '내 뽑기권' 카드 안에서 결제
     -----------------------------------------------------------
     · 모바일·태블릿(≤999px)은 v4.5.74 하단 바를 그대로 쓴다 (.aside-buy 는 CSS 로 숨김)
     · PC 는 이 카드 안의 노란 버튼으로 결제 시트를 열고, 아래 줄에서
       스마트스토어 · 교환 코드 입력을 그대로 할 수 있다.
     ========================================================= */
  function asideBuyHTML(board) {
    if (!board || isPreparingBoard(board)) return '';
    var left = remaining(board);
    if (board.status !== 'open') return '';
    if (left === 0) {
      return '<div class="aside-buy">' +
        '<button class="aside-buy-main is-off" type="button" aria-disabled="true">전량 소진</button>' +
      '</div>';
    }
    var qty = Math.min(Math.max(1, Number(payUi.qty) || 1), Math.max(1, payQtyMax(board)));
    var total = payOrderTotal(board, qty);
    return '<div class="aside-buy">' +
      '<button class="aside-buy-main" type="button" data-action="aside-pay" aria-label="' + h(board.title) + ' 카드결제하고 바로 뽑기">' +
        '바로 결제하고 뽑기<span class="aside-buy-dot" aria-hidden="true">·</span><b>' + won(total) + '</b>' +
      '</button>' +
      '<div class="aside-buy-sub">' +
        '<a class="aside-sub" href="' + h(storeUrlFor(board)) + '" target="_blank" rel="noopener noreferrer">' +
          '<span class="store-bar-n" aria-hidden="true">N</span>스마트스토어</a>' +
        '<span class="aside-sub-sep" aria-hidden="true"></span>' +
        '<button class="aside-sub" type="button" data-action="open-code-modal">교환 코드 입력</button>' +
      '</div>' +
    '</div>';
  }

  function renderCouponCard(board) {
    var el = $('#couponCard');
    if (!el) return;
    /* v4.6.38 — 관리자 테스트(오리파 준비중 판)에서는 결제·쿠폰 카드를 띄우지 않는다.
       번호판에서 바로 까 보는 화면만 실제 오픈 판과 같게 보여 준다. */
    if (isAdminTestBoard(board)) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;
    var user = me();
    /* v4.5.64 — 마감된 판에는 뽑기권·코드 버튼을 열지 않는다 */
    if (!isPreparingBoard(board) && board.status !== 'open') {
      el.innerHTML = '<h2>마감된 판</h2>' +
        '<p class="aside-hint">이 판은 마감되어 더 이상 뽑을 수 없어요. 뽑기권은 다른 판에서 그대로 쓸 수 있어요.</p>';
      return;
    }
    if (isPreparingBoard(board)) {
      el.innerHTML = '<h2>오픈 준비 중</h2>' +
        '<p class="aside-hint">오픈하면 번호를 골라 뽑을 수 있어요. 일정은 인스타그램 <b>@kujiking.kr</b>과 카카오톡 채널에서 알려드려요.</p>';
      return;
    }
    if (!user) {
      el.innerHTML = '<h2>뽑기권으로 뽑기</h2>' +
        '<p class="aside-hint">로그인하면 교환 코드로 받은 뽑기권이 계정에 쌓여요.</p>' +
        '<button class="btn btn-primary btn-block btn-sm" data-action="open-auth">로그인 / 회원가입</button>' +
        asideBuyHTML(board);
      return;
    }
    var mine = couponsFor(board);
    var total = availableCoupons().length;
    el.innerHTML = '<h2>내 뽑기권 <span class="aside-count">' + fmt(total) + '장</span></h2>' +
      (mine.length
        ? '<p class="aside-hint">이 판에 쓸 수 있는 뽑기권 <b>' + fmt(mine.length) + '장</b>이 있어요.</p>' +
          '<button class="btn btn-primary btn-block btn-sm" data-action="scroll-grid">쿠폰으로 뽑기</button>'
        : '<p class="aside-hint">이 판에 쓸 수 있는 뽑기권이 없어요. 문자로 받은 교환 코드를 넣으면 바로 지급됩니다.</p>' +
          '<button class="btn btn-outline btn-block btn-sm aside-code-btn" data-action="open-code-modal">교환 코드 입력</button>') +
      asideBuyHTML(board);
  }

  function ticketCellHTML(n, o, liveFlash) {
    if (o) {
      return '<button class="ticket is-open' + (liveFlash ? ' is-live' : '') + '" style="--ticket-color:' + gradeColor(o.grade) + ';--ticket-on:' + gradeOnColor(o.grade) + '" ' +
        'data-action="ticket-info" data-n="' + n + '" title="' + h(o.name + ' · ' + timeAgo(o.at)) + '" ' +
        'aria-label="' + n + '번, ' + h(gradeName(o.grade)) + ' 판매 완료">' +
        '<span class="ticket-grade">' + h(gradeLetter(o.grade)) + '</span>' +
        '<span class="ticket-num">' + n + '</span>' +
        '<span class="ticket-buyer">' + h(o.name) + '</span>' +
        (o.last ? '<span class="last-flag" aria-hidden="true">' + icon('crown') + '</span>' : '') +
        '</button>';
    }
    return '<button class="ticket" data-action="pick-ticket" data-n="' + n + '" aria-label="' + n + '번 선택">' +
      '<span class="ticket-num">' + pad2(n) + '</span>' +
      '<span class="ticket-hint">뽑기</span>' +
      '</button>';
  }

  /* v4.4.7 — 그리드는 '바뀐 칸'만 갈아 끼운다.
     예전에는 남이 한 장 뽑을 때마다 300칸 innerHTML 을 통째로 다시 만들어
     번호판이 깜빡이고 스크롤이 버벅였습니다. */
  function gridCellKey(o) { return o ? (o.grade + '/' + o.name + '/' + (o.last ? 1 : 0)) : ''; }

  function paintGridCounters(board) {
    var summary = $('#gridSummary');
    /* v4.5.74 — 히어로에 '남은 N장'이 있으니 툴바의 중복 문구는 비운다 */
    if (summary) summary.textContent = '';
    var sc = $('#salesCount');
    /* v4.6.15 — 종료된 판에서는 '몇 장 팔렸는지' 숫자를 감춘다 (탭 이름은 그대로) */
    if (sc) {
      sc.hidden = isClosedBoard(board);
      sc.textContent = isClosedBoard(board) ? '' : fmt(openedCount(board));
    }
  }

  function gridSignature(board) {
    var opens = (board.opens || []).slice().sort(function (a, b) { return Number(a.n) - Number(b.n); });
    var ns = [], gs = [];
    opens.forEach(function (o) { ns.push(Number(o.n)); gs.push(gridCellKey(o)); });
    return board.id + '|' + board.tickets + '|' + ns.join(',') + '|' + gs.join(',');
  }

  function replaceGridCell(grid, n, o) {
    var cell = grid.querySelector('.ticket[data-n="' + n + '"]');
    if (!cell) return;
    cell.outerHTML = ticketCellHTML(n, o);
  }

  function renderTicketGrid(board) {
    var grid = $('#ticketGrid');
    if (!grid) return;
    /* v4.6.38 — 오리파 준비중 판을 관리자가 보면 1~N 번호판을 그대로 그린다 */
    if (isPreparingBoard(board) && !isAdminTestBoard(board)) {
      grid.classList.remove('is-dense');
      grid._kjSig = null;
      grid._kjMap = null;
      grid.innerHTML = '<div class="preparing-lock">' +
        '<span class="preparing-lock-icon" aria-hidden="true">🔒</span>' +
        '<b>오픈 준비 중인 판입니다</b>' +
        '<p>1~' + fmt(board.tickets) + '번 번호판은 <b>정식 오픈 때</b> 열립니다.<br>오픈 전에는 뽑기·결제가 되지 않습니다.</p>' +
      '</div>';
      paintGridCounters(board);
      return;
    }
    /* v4.6.15 — 종료된 판: 남았던 번호판(1~N 격자)과 판매 장수 표를 감춘다 (기남 님 요청).
       상품 구성·당첨자·공정성 검증은 그대로 동작하고, 실제 판매 내역 탭도 그대로 쓸 수 있다. */
    if (isClosedBoard(board)) {
      grid.classList.remove('is-dense');
      grid._kjSig = null;
      grid._kjMap = null;
      grid._kjBoard = null;
      grid._kjTickets = null;
      grid.innerHTML = '<div class="preparing-lock is-closed-lock">' +
        '<span class="preparing-lock-icon" aria-hidden="true">🔒</span>' +
        '<b>종료된 판입니다</b>' +
        '<p>이 판은 마감되어 <b>번호판이 닫혔어요</b>.<br>상품 구성과 당첨 내역은 이 화면에서 그대로 보실 수 있습니다.</p>' +
      '</div>';
      paintGridCounters(board);
      if (!board.opensComplete) ensureClosedSold();   /* 판매 내역 탭용 내역은 계속 읽어 둔다 */
      return;
    }
    var sig = gridSignature(board);
    var prevMap = grid._kjMap || null;
    grid.classList.toggle('is-dense', board.tickets > 100);
    if (grid._kjSig === sig) { paintGridCounters(board); return; }
    if (prevMap && grid._kjBoard === board.id && grid._kjTickets === board.tickets) {
      var nextMap = new Map();
      (board.opens || []).forEach(function (o) { nextMap.set(Number(o.n), o); });
      prevMap.forEach(function (v, n) { if (!nextMap.has(n)) replaceGridCell(grid, n, null); });
      nextMap.forEach(function (o, n) {
        var p = prevMap.get(n);
        if (!p || gridCellKey(p) !== gridCellKey(o)) replaceGridCell(grid, n, o);
      });
    } else {
      var sold = new Map();
      (board.opens || []).forEach(function (o) { sold.set(Number(o.n), o); });
      var html = '';
      for (var n = 1; n <= board.tickets; n++) {
        html += ticketCellHTML(n, sold.get(n));
      }
      grid.innerHTML = html;
    }
    var map = new Map();
    (board.opens || []).forEach(function (o) { map.set(Number(o.n), { n: Number(o.n), grade: o.grade, name: o.name, last: o.last }); });
    grid._kjMap = map;
    grid._kjSig = sig;
    grid._kjBoard = board.id;
    grid._kjTickets = board.tickets;
    paintGridCounters(board);
  }

  /* =========================================================
     v4.0.9 — 마지막 10장 순번제(큐)
     · 서버에 board_queue · queue_* 함수가 있으면 진짜 순번(1인 60초)을 쓴다.
     · 아직 SQL 을 실행하지 않은 서버면 1장씩만 + 1인 30초 쿨타임으로 조용히 대체한다.
     ========================================================= */
  var queue = {
    boardId: null,
    supported: null,   /* null: 확인 전 · true: 서버 순번 · false: 쿨타임 대체 */
    data: null,
    loading: false,
    busy: false,
    poll: null,
    ticker: null,
    cooldownUntil: 0,
    canDraw: null,
    error: ''
  };

  function queueMode(board) {
    return !!board && board.status === 'open' && remaining(board) <= QUEUE_LIMIT;
  }

  function queueKey(board) {
    return 'kj_cd_' + (me() ? me().id : 'guest') + '_' + board.id;
  }
  function loadCooldown(board) {
    try {
      var v = Number(localStorage.getItem(queueKey(board)) || 0);
      queue.cooldownUntil = v > Date.now() ? v : 0;
    } catch (e) { queue.cooldownUntil = 0; }
    return queue.cooldownUntil;
  }
  function setCooldown(board) {
    var until = Date.now() + COOLDOWN_SECONDS * 1000;
    queue.cooldownUntil = until;
    try { localStorage.setItem(queueKey(board), String(until)); } catch (e) {}
  }

  function stopQueue() {
    if (queue.poll) { clearInterval(queue.poll); queue.poll = null; }
    if (queue.ticker) { clearInterval(queue.ticker); queue.ticker = null; }
  }

  function resetQueue() {
    stopQueue();
    queue.boardId = null;
    queue.supported = null;
    queue.data = null;
    queue.loading = false;
    queue.busy = false;
    queue.canDraw = null;
    queue.error = '';
  }

  function queueTurnLeft() {
    var d = queue.data;
    if (!d || !d.turn_ends_at) return 0;
    var t = new Date(d.turn_ends_at).getTime();
    if (!isFinite(t)) return 0;
    return Math.max(0, Math.ceil((t - Date.now()) / 1000));
  }

  async function refreshQueue(board, opts) {
    opts = opts || {};
    if (!board || !queueMode(board)) { queue.data = null; return; }
    var user = me();
    /* 로그인 전이거나 로컬 모드면 서버 순번을 쓰지 않고 쿨타임으로 대체 */
    if (!user || Backend.mode !== 'supabase') {
      queue.supported = false;
      loadCooldown(board);
      renderQueuePanel(board);
      return;
    }
    if (queue.loading) return;
    queue.loading = true;
    try {
      var r = await Backend.queueStatus(board.id);
      if (r.ok) { queue.supported = true; queue.data = r.data || {}; queue.error = ''; }
      else if (r.reason === 'missing') { queue.supported = false; loadCooldown(board); }
      else { queue.error = errMsg(r.error); }
    } catch (e) { queue.error = errMsg(e); }
    queue.loading = false;
    renderQueuePanel(board);
  }

  function startQueue(board) {
    if (!board) return;
    if (queue.boardId !== board.id) { resetQueue(); queue.boardId = board.id; }
    if (!queueMode(board)) { renderQueuePanel(board); return; }
    refreshQueue(board);
    if (!queue.poll) queue.poll = setInterval(function () {
      var b = getBoard(ui.boardId);
      if (!b || !queueMode(b)) { stopQueue(); renderQueuePanel(b); return; }
      refreshQueue(b, { silent: true });
    }, 5000);
    if (!queue.ticker) queue.ticker = setInterval(function () {
      var t = $('#queueTimeLeft');
      if (t) t.textContent = String(queueTurnLeft());
    }, 1000);
  }

  function renderQueuePanel(board) {
    var el = $('#queuePanel');
    if (!el) return;
    if (!board || !queueMode(board)) { el.hidden = true; el.innerHTML = ''; return; }
    var left = remaining(board);
    el.hidden = false;
    var head = '<div class="queue-head">' +
        '<span class="queue-badge">LAST ' + fmt(left) + '</span>' +
        '<div class="queue-copy"><b>마지막 10장 · 1장씩 순번제</b>' +
        '<p>한 분씩 차례를 드려요. 차례가 되면 1장 뽑기(또는 남은 장수 통털이)를 할 수 있고, 뽑으면 다음 분에게 넘어갑니다.</p></div>' +
      '</div>';

    var body = '';
    if (queue.supported === false) {
      var leftSec = Math.max(0, Math.ceil((queue.cooldownUntil - Date.now()) / 1000));
      body = '<div class="queue-body">' +
          '<span class="queue-state' + (leftSec ? ' is-wait' : ' is-mine') + '">' +
            (leftSec ? '⏳ 다음 뽑기까지 ' + leftSec + '초' : '✅ 지금 1장 뽑을 수 있어요') + '</span>' +
          '<span class="queue-note">' + (me() ? '5회 연속뽑기 잠금 · 1인 30초 쿨타임' : '5회 연속뽑기 잠금 · 로그인하면 순번이 자동으로 잡혀요') + '</span>' +
        '</div>';
    } else if (queue.supported === null) {
      body = '<p class="queue-note">순번을 확인하는 중…</p>';
    } else {
      var d = queue.data || {};
      if (!d.in_queue) {
        body = '<div class="queue-body">' +
            '<button class="btn btn-primary btn-sm" type="button" data-action="queue-join">순번 줄 서기</button>' +
            '<span class="queue-note">' + (d.waiters ? '지금 ' + fmt(d.waiters) + '명 대기 중' : '줄 서면 바로 내 차례가 돼요') + '</span>' +
          '</div>';
      } else if (d.is_turn) {
        body = '<div class="queue-body is-mine">' +
            '<span class="queue-state is-mine">🎯 내 차례예요 · <b id="queueTimeLeft">' + queueTurnLeft() + '</b>초</span>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="queue-leave">순번 취소</button>' +
          '</div>' +
          '<p class="queue-note">번호를 골라 1장 뽑거나, 남은 장수를 통털이로 한 번에 뽑을 수 있어요. 뽑으면 자동으로 다음 분에게 넘어갑니다.</p>';
      } else {
        body = '<div class="queue-body">' +
            '<span class="queue-state is-wait">🕒 내 순번 <b>' + fmt(d.my_position || 0) + '번째</b>' +
              (d.ahead ? ' · 앞에 ' + fmt(d.ahead) + '명' : '') + '</span>' +
            '<span class="queue-note">' + (d.turn_ends_at ? '앞사람 차례 <b id="queueTimeLeft">' + queueTurnLeft() + '</b>초 남음' : '곧 시작돼요') + '</span>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-action="queue-leave">대기 취소</button>' +
          '</div>';
      }
    }
    el.innerHTML = head + body + queueSweepHTML(board);
    /* v4.4.62 — 내 차례 여부가 바뀌면 뽑기판의 통털이 버튼 잠금도 같이 바뀐다 */
    var canNow = queueCanDraw(board);
    if (queue.canDraw !== canNow) {
      queue.canDraw = canNow;
      renderMultiDraw(board);
    }
  }

  /* v4.4.62 — 10장 이하 순번제에서는 '내 차례'일 때만 낱장 뽑기·통털이를 할 수 있다.
     서버(draw_ticket)도 같은 규칙으로 막으므로, 화면을 우회해도 뽑히지 않는다. */
  function queueCanDraw(board) {
    if (!queueMode(board)) return true;          /* 11장 이상: 순번 없이 그대로 */
    if (queue.supported === false) return true;  /* 순번 SQL 이 없는 서버: 30초 쿨타임 대체 */
    if (queue.supported === null) return false;  /* 순번 확인 중 */
    return !!(queue.data && queue.data.is_turn);
  }

  /* 남은 장수를 한 번에 뽑는 통털이 안내 (v4.4.46 · v4.4.62 내 차례에만) */
  function queueSweepHTML(board) {
    var st = sweepState(board);
    if (st.left <= 0) return '';
    var ok = queueCanDraw(board);
    return '<div class="queue-sweep">' +
        '<span class="queue-sweep-copy"><b>🔥 남은 ' + fmt(st.left) + '장 통털이</b>' +
          '<em>' + (ok ? '내 차례 · 라스트원상 포함' : '내 차례에만 · 라스트원상 포함') + '</em></span>' +
        '<button class="btn btn-gold btn-sm" type="button" data-action="sweep-draw"' +
          (ok ? '' : ' disabled aria-disabled="true"') + '>' + (ok ? '통털이' : '내 차례에만') + '</button>' +
      '</div>';
  }

  async function queueJoin(board) {
    if (!board || !queueMode(board) || queue.busy) return;
    if (!me()) { openAuthModal(); toast('순번은 로그인 후 이용할 수 있어요', 'err'); return; }
    queue.busy = true;
    try {
      var r = await Backend.queueJoin(board.id);
      if (!r.ok) {
        if (r.reason === 'missing' || r.reason === 'local') {
          queue.supported = false;
          loadCooldown(board);
          renderQueuePanel(board);
          toast('지금은 1장씩만 뽑을 수 있어요 · 1인 30초 쿨타임', 'err');
          queue.busy = false;
          return;
        }
        throw r.error || new Error('순번을 받지 못했어요.');
      }
      queue.supported = true;
      queue.data = r.data || {};
      queue.error = '';
      renderQueuePanel(board);
      toast(queue.data.is_turn ? '내 차례예요 · 1장 뽑아 주세요' : '순번을 받았어요 · 내 차례가 되면 1장 뽑을 수 있어요', 'ok');
    } catch (e) {
      toast(errMsg(e), 'err');
      refreshQueue(board);
    }
    queue.busy = false;
  }

  async function queueLeave(board) {
    if (!board || queue.busy) return;
    queue.busy = true;
    try {
      await Backend.queueLeave(board.id);
      await refreshQueue(board);
      renderQueuePanel(board);
      toast('순번을 반납했어요');
    } catch (e) { toast(errMsg(e), 'err'); }
    queue.busy = false;
  }

  /* 뽑기 직전 관문 — 순번이 아니면 번호 선택을 막는다 */
  function queueGate(board) {
    if (!queueMode(board)) return { ok: true };
    if (queue.supported === false) {
      var msLeft = queue.cooldownUntil - Date.now();
      if (msLeft > 0) return { ok: false, message: '1인 30초 쿨타임이에요 · ' + Math.ceil(msLeft / 1000) + '초 뒤에 다시 뽑을 수 있어요' };
      return { ok: true };
    }
    if (queue.supported === null) return { ok: false, message: '순번을 확인하는 중이에요. 잠시 후 다시 눌러 주세요' };
    var d = queue.data || {};
    if (d.is_turn) return { ok: true };
    if (!d.in_queue) return { ok: false, message: '마지막 ' + fmt(remaining(board)) + '장은 순번제예요. 먼저 순번을 받아 주세요' };
    return { ok: false, message: '내 차례까지 ' + fmt(d.ahead || 0) + '명 남았어요' };
  }

  /* v4.4.62 — 10장 이하 순번제: 뽑기를 시작하기 직전에 서버에 내 차례를 한 번 더 확인한다.
     · 내 차례면 60초를 새로 받아, 교환 코드·포인트 결제를 확인하는 동안 차례가 날아가지 않게 한다.
     · 다른 분께 차례가 넘어갔으면 뽑기권·포인트를 쓰기 전에 여기서 멈춘다. */
  async function queueConfirmTurn(board) {
    if (!board || !queueMode(board)) return { ok: true };
    if (Backend.mode !== 'supabase' || !me() || queue.supported === false) return { ok: true };
    try {
      var r = await Backend.queueJoin(board.id);
      if (r.ok) {
        queue.supported = true;
        queue.data = r.data || {};
        queue.error = '';
        renderQueuePanel(board);
        if (queue.data.is_turn) return { ok: true };
        return { ok: false, message: '차례가 지나갔어요 · 다시 순번을 받아 주세요' };
      }
      if (r.reason === 'missing' || r.reason === 'local') { queue.supported = false; return { ok: true }; }
      return { ok: false, message: '순번을 확인하지 못했어요. 잠시 후 다시 눌러 주세요' };
    } catch (e) {
      return { ok: false, message: errMsg(e) };
    }
  }

  /* 뽑기가 끝나면 차례를 넘긴다 (서버 순번이면 서버가 다음 사람을 지목) */
  function queueAfterDraw(board) {
    if (!board || !queueMode(board)) return;
    var b = board;
    if (queue.supported === false) {
      setCooldown(b);
      renderQueuePanel(b);
      setTimeout(function () { renderQueuePanel(getBoard(ui.boardId)); }, COOLDOWN_SECONDS * 1000 + 300);
      return;
    }
    Backend.queueLeave(b.id).then(function () {
      return refreshQueue(getBoard(b.id) || b);
    }).catch(function () {
      refreshQueue(getBoard(b.id) || b);
    }).then(function () {
      renderQueuePanel(getBoard(ui.boardId));
    });
  }

  /* =========================================================
     무작위 연뽑 — 5장 · 통털이(남은 N장 전부) (v4.4.46 · v3.9.3)
     번호를 고르지 않고 남은 번호 중 무작위로 N개를 골라
     한 장씩 차례로 뽑은 뒤 결과를 한 화면에 요약한다.
     ========================================================= */
  var MULTI_COUNTS = [5];        /* v4.4.46 — 연뽑은 5장 + 통털이(남은 N장 전부) 두 가지만 */
  var QUEUE_LIMIT = 10;          /* v4.0.9 — 잔여 10장 이하는 1장씩 순번제 */
  var TURN_SECONDS = 60;         /* 서버 순번 1명당 60초 */
  var COOLDOWN_SECONDS = 30;     /* 순번 기능이 없는 서버에서 1인 30초 쿨타임 */

  function multiState(board) {
    var user = me();
    var price = Math.max(0, Number(board.price) || 0);
    return {
      left: remaining(board),
      price: price,
      mine: user ? couponsFor(board) : [],
      have: user ? Number(user.points || 0) : 0,
      user: user
    };
  }

  /* v4.4.46 — 「남은 N장 통털이」
     · 일반 뽑기(1장 · 5연뽑)는 잔여 10장 이하에서 기존 순번제(1인 60초)·잠금 규칙 그대로.
     · 통털이는 남은 장수 전부 + 라스트원상까지 한 번에 뽑는다.
       v4.4.62 — 10장 이하에서는 통털이도 '내 차례'일 때만 시작한다(서버도 같은 규칙으로 막는다).
     · 연뽑 버튼에는 금액을 쓰지 않는다(장수만). */
  function sweepState(board) {
    var user = me();
    var left = remaining(board);
    var price = Math.max(0, Number(board.price) || 0);
    var mine = user ? couponsFor(board) : [];
    var have = user ? Number(user.points || 0) : 0;
    return {
      left: left, price: price, mine: mine, have: have, user: user,
      needPts: price * left,
      couponOk: !!user && mine.length >= left,
      pointOk: !!user && price > 0 && have >= price * left
    };
  }

  /* v4.4.47 — 통털이 버튼은 '🔥 통털이 / 남은 N장' 두 줄만.
     (로그인·뽑기권·포인트 안내는 누른 뒤 결제 창에서 보여 준다 — 버튼은 누르고 싶게, 짧게)
     v4.4.62 — 10장 이하 순번제에서는 내 차례일 때만 눌린다(아니면 '내 차례에만' 잠금). */
  function sweepBtnHTML(board, wide) {
    var st = sweepState(board);
    if (st.left <= 0) return '';
    /* v4.6.38 — 관리자 테스트(오리파 준비중 판)에서는 순번 잠금 없이 통털이를 열어 둔다 */
    var locked = !isAdminTestBoard(board) && !queueCanDraw(board);
    return '<button class="md-btn md-sweep' + (wide ? ' is-wide' : '') + (locked ? ' is-off' : '') + '" type="button" data-action="sweep-draw"' +
        (locked ? ' disabled aria-disabled="true"' : '') +
        ' aria-label="남은 ' + fmt(st.left) + '장 통털이">' +
        '<span class="md-label"><span class="md-flame" aria-hidden="true">🔥</span>통털이</span>' +
        '<span class="md-sub">' + (locked ? '내 차례에만' : '남은 ' + fmt(st.left) + '장') + '</span>' +
      '</button>';
  }

  function renderMultiDraw(board) {
    var el = $('#multiDraw');
    if (!el) return;
    var ms = multiState(board);
    if ((board.status !== 'open' && !isAdminTestBoard(board)) || ms.left <= 0) { el.hidden = true; el.innerHTML = ''; return; }
    el.hidden = false;

    if (ms.left <= QUEUE_LIMIT) {
      /* 마지막 10장부터는 5연뽑을 잠그고 1장씩 순번제 — 통털이도 내 차례에만 (v4.4.62) */
      el.innerHTML = '<div class="md-head">' +
          '<span class="md-dice" aria-hidden="true">🎟️</span>' +
          '<div class="md-copy"><b>마지막 ' + fmt(ms.left) + '장</b></div>' +
        '</div>' +
        '<div class="md-row">' +
          '<button class="md-btn is-off" type="button" disabled aria-disabled="true">' +
            '<span class="md-label">5회 연속뽑기</span>' +
            '<span class="md-sub">순번제 잠금</span>' +
          '</button>' +
          sweepBtnHTML(board) +
        '</div>';
      return;
    }

    var n = MULTI_COUNTS[0];
    var short = ms.left < n;
    /* 버튼 안은 두 줄까지 — '5회 연속뽑기' + '무작위 5장', 잔여가 모자랄 때만 '잔여 N장' */
    el.innerHTML = '<div class="md-head">' +
        '<span class="md-dice" aria-hidden="true">🎲</span>' +
        '<div class="md-copy"><b>무작위 연뽑</b></div>' +
      '</div>' +
      '<div class="md-row">' +
        '<button class="md-btn' + (short ? ' is-off' : '') + '" type="button" data-action="multi-draw" data-count="' + n + '"' +
          (short ? ' disabled aria-disabled="true"' : '') + '>' +
          '<span class="md-label">' + n + '회 연속뽑기</span>' +
          '<span class="md-sub">' + (short ? ('잔여 ' + fmt(ms.left) + '장') : ('무작위 ' + n + '장')) + '</span>' +
        '</button>' +
        sweepBtnHTML(board) +
      '</div>';
  }

  function openMultiDraw(count) {
    var board = getBoard(ui.boardId);
    if (!board) return;
    /* v4.6.38 — 관리자 테스트: 결제 없이 무작위 N장을 연속 개봉 */
    if (isAdminTestBoard(board)) { openOripaBatch(board, 'random', Number(count) || MULTI_COUNTS[0]); return; }
    if (isPreparingBoard(board)) { toast('아직 오픈 준비 중인 판이에요. 오픈 후에 뽑을 수 있습니다.', 'err'); return; }
    if (board.status !== 'open') { toast('마감된 판이에요. 더 이상 뽑을 수 없습니다.', 'err'); return; }
    var left = remaining(board);
    if (left <= 0) { toast('이 판은 전량 소진되었어요', 'err'); return; }
    if (left <= QUEUE_LIMIT) { toast('마지막 10장부터는 1장씩 순번제예요. 남은 장수는 통털이로 뽑아 주세요.', 'err'); return; }
    var n = Number(count) || MULTI_COUNTS[0];
    if (n > left) { toast('남은 ' + fmt(left) + '장보다 많이 뽑을 수 없어요', 'err'); return; }
    ui.draw = { boardId: board.id, batch: true, count: n, step: 'source', busy: false, results: [], numbers: [], error: '' };
    renderDrawModal();
  }

  /* 통털이 — 남은 장수 전부를 한 번에.
     v4.4.62 — 10장 이하 순번제에서는 1장 뽑기와 똑같이 '내 차례'일 때만 시작한다. */
  function openSweepDraw() {
    var board = getBoard(ui.boardId);
    if (!board) return;
    /* v4.6.38 — 관리자 테스트: 결제 없이 남은 번호 전부를 연속 개봉 */
    if (isAdminTestBoard(board)) { openOripaBatch(board, 'sweep'); return; }
    if (isPreparingBoard(board)) { toast('아직 오픈 준비 중인 판이에요. 오픈 후에 뽑을 수 있습니다.', 'err'); return; }
    if (board.status !== 'open') { toast('마감된 판이에요. 더 이상 뽑을 수 없습니다.', 'err'); return; }
    var left = remaining(board);
    if (left <= 0) { toast('이 판은 전량 소진되었어요', 'err'); return; }
    var gate = queueGate(board);
    if (!gate.ok) {
      toast(gate.message, 'err');
      var qp = $('#queuePanel');
      if (qp && !qp.hidden) qp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      refreshQueue(board);
      return;
    }
    ui.draw = { boardId: board.id, batch: true, sweep: true, count: left, step: 'source', busy: false, results: [], numbers: [], error: '' };
    renderDrawModal();
  }

  function salesRowHTML(board, o) {
    var tier = tierOf(board, o.grade);
    return '<div class="sales-row">' +
      '<span class="sales-time">' + formatDateTime(o.at) + '<em>' + timeAgo(o.at) + '</em></span>' +
      '<span class="sales-num">' + o.n + '번</span>' +
      '<span class="sales-name">' + h(o.name) + (o.demo ? ' <i class="demo-i">체험</i>' : '') + '</span>' +
      '<span class="grade-badge sm" style="background:' + gradeColor(o.grade) + '">' + h(gradeLetter(o.grade)) + '</span>' +
      '<span class="sales-prize">' + h(tier ? tier.label : '') + '</span>' +
      (o.last ? '<span class="badge">' + icon('crown') + ' 라스트원</span>' : '') +
    '</div>';
  }

  function renderSalesPanel(board) {
    var el = $('#salesPanel');
    if (!el) return;
    /* v4.6.10 — 종료된 판 내역을 아직 안 읽었으면 '판매 없음'으로 보이지 않게 안내만
       (준비중 판은 팔린 번호가 없으므로 그대로 빈 목록을 보여 준다) */
    if (board.status !== 'open' && !isPreparingBoard(board) && !board.opensComplete) {
      el._kjSale = null;
      el._kjSeen = null;
      if (el._kjSig !== 'loading') {
        el._kjSig = 'loading';
        el.innerHTML = '<div class="empty"><span class="empty-icon">' + icon('clock') + '</span><p>지난 판 판매 내역을 불러오고 있어요. 잠시만 기다려 주세요.</p></div>';
      }
      ensureClosedSold();
      return;
    }
    var rows = (board.opens || []).slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
    if (!rows.length) {
      if (el._kjSig === board.id + '|empty') return;
      el._kjSig = board.id + '|empty';
      el.innerHTML = '<div class="empty"><span class="empty-icon">' + icon('clock') + '</span><p>아직 판매 내역이 없어요. 첫 번째로 이 판의 번호를 뽑아보세요!</p>' +
        '<button class="btn btn-primary" data-action="scroll-grid">번호 고르기</button></div>';
      el._kjSale = null;
      el._kjSeen = null;
      return;
    }
    /* v4.4.7 — 한 장 늘었으면 그 줄만 맨 위에 붙인다(판매 내역 300줄 다시 그리기 방지).
       그 밖에는 1분에 한 번만(‘몇 분 전’ 표기 새로고침용) 전체를 다시 그린다. */
    var minute = Math.floor(Date.now() / 60000);
    var sig = board.id + '|' + rows.length + '|' + minute;
    if (el._kjSig === sig) return;
    var list = el.querySelector('.sales-list');
    if (el._kjSale && el._kjSale.board === board.id && list && el._kjSale.count + 1 === rows.length) {
      list.insertAdjacentHTML('afterbegin', salesRowHTML(board, rows[0]));
      var stats = el.querySelector('.sales-stats');
      if (stats && !isClosedBoard(board)) stats.innerHTML = '<span>판매 <b>' + fmt(rows.length) + '</b>장</span><span>남은 <b>' + fmt(remaining(board)) + '</b>장</span>';
      el._kjSig = sig;
      el._kjSale = { board: board.id, count: rows.length };
      var seen = el._kjSeen || (el._kjSeen = {});
      seen[rows[0].n] = 1;
      return;
    }
    var salesStatsHTML = isClosedBoard(board) ? ''
      : '<div class="sales-stats"><span>판매 <b>' + fmt(rows.length) + '</b>장</span><span>남은 <b>' + fmt(remaining(board)) + '</b>장</span></div>';
    el.innerHTML = '<div class="sales-head">' +
        '<div><h2>실제 판매 내역</h2><p class="muted">구매자 닉네임은 개인정보 보호를 위해 마스킹해서 표시합니다.</p></div>' +
        salesStatsHTML +
      '</div>' +
      '<div class="sales-list">' + rows.map(function (o) { return salesRowHTML(board, o); }).join('') + '</div>';
    el._kjSig = sig;
    el._kjSale = { board: board.id, count: rows.length };
    el._kjSeen = {};
    rows.forEach(function (o) { el._kjSeen[o.n] = 1; });
  }

  function renderPrizesPanel(board) {
    var el = $('#prizesPanel');
    if (!el) return;
    /* v4.6.10 — 종료된 판 내역을 아직 안 읽었으면 등급별 '남은 수'가 틀리게 보이지 않도록 안내만
       (준비중 판은 팔린 번호가 없어 잔여 = 전체 구성 그대로) */
    if (board.status !== 'open' && !isPreparingBoard(board) && !board.opensComplete) {
      if (el._kjSig !== 'loading') {
        el._kjSig = 'loading';
        el.innerHTML = '<div class="prizes-head"><div class="prizes-head-main">' +
            '<div><h2>상품 구성</h2><p class="muted">' + board.tiers.length + '등급 · 총 ' + fmt(board.tickets) + '장</p></div></div></div>' +
          '<div class="empty" style="padding:28px 12px"><span class="empty-icon">' + icon('clock') + '</span>' +
            '<p>지난 판 상품 잔여를 불러오고 있어요. 잠시만 기다려 주세요.</p></div>';
      }
      ensureClosedSold();
      return;
    }
    /* v4.6.15 — 등급별 당첨자(아바타 도장용). board.opens 는 항상 최신순이므로
       등급별 첫 행이 가장 최근 당첨자다. P상(포인트 등급)은 도장을 찍지 않는다(기남 님 지시). */
    var winnersByGrade = {};
    (board.opens || []).forEach(function (o) {
      if (String(o.grade || '').toUpperCase() === 'P') return;
      (winnersByGrade[o.grade] = winnersByGrade[o.grade] || []).push(o);
    });
    /* v4.6.16 — 도장 위에 콕 꽂은 압정(핀). 머리 + 바늘 + 접점 그림자를 한 장의 SVG로 그린다.
       v4.6.16 — A상·라스트원상은 같은 압정을 금색으로(stampPinMarkup('gold')). */
    function stampPinMarkup(kind) {
      if (kind === 'gold') {
        return '<svg class="stamp-pin stamp-pin--gold" viewBox="0 0 20 26" aria-hidden="true" focusable="false">' +
            '<ellipse cx="11.3" cy="22.5" rx="2.8" ry="1.2" fill="#2e2200" opacity=".32"/>' +
            '<path d="M9.9 14.4 L11.3 21.8" stroke="#8a6410" stroke-width="1.8" stroke-linecap="round"/>' +
            '<path d="M10.2 15.2 L11.1 21.1" stroke="#ffedb0" stroke-width=".6" stroke-linecap="round" opacity=".85"/>' +
            '<ellipse cx="10" cy="15" rx="2.4" ry="1.1" fill="#7a5510" opacity=".5"/>' +
            '<circle cx="10" cy="8.2" r="8" fill="#f6c42c"/>' +
            '<path d="M2 8.2 A8 8 0 0 0 18 8.2 Q10 11.8 2 8.2 Z" fill="#a8780a" opacity=".55"/>' +
            '<ellipse cx="6.9" cy="5" rx="2.6" ry="1.8" fill="#fffbe6" opacity=".95" transform="rotate(-22 6.9 5)"/>' +
            '<ellipse cx="13.5" cy="12.6" rx="1.5" ry=".9" fill="#ffeda8" opacity=".55" transform="rotate(-30 13.5 12.6)"/>' +
            '<circle cx="10" cy="8.2" r="8" fill="none" stroke="#6e4e0c" stroke-width="1" opacity=".9"/>' +
          '</svg>';
      }
      return '<svg class="stamp-pin" viewBox="0 0 20 26" aria-hidden="true" focusable="false">' +
          '<ellipse cx="11.3" cy="22.5" rx="2.8" ry="1.2" fill="#17120e" opacity=".3"/>' +
          '<path d="M9.9 14.4 L11.3 21.8" stroke="#6b5a4c" stroke-width="1.8" stroke-linecap="round"/>' +
          '<path d="M10.2 15.2 L11.1 21.1" stroke="#c0afa0" stroke-width=".6" stroke-linecap="round" opacity=".7"/>' +
          '<ellipse cx="10" cy="15" rx="2.4" ry="1.1" fill="#8f1f14" opacity=".42"/>' +
          '<circle cx="10" cy="8.2" r="8" fill="#ee5b47"/>' +
          '<path d="M2 8.2 A8 8 0 0 0 18 8.2 Q10 11.8 2 8.2 Z" fill="#8f1f14" opacity=".5"/>' +
          '<ellipse cx="6.9" cy="5" rx="2.6" ry="1.8" fill="#fff" opacity=".85" transform="rotate(-22 6.9 5)"/>' +
          '<ellipse cx="13.5" cy="12.6" rx="1.5" ry=".9" fill="#ffb3a4" opacity=".32" transform="rotate(-30 13.5 12.6)"/>' +
          '<circle cx="10" cy="8.2" r="8" fill="none" stroke="#a3241a" stroke-width=".8" opacity=".85"/>' +
        '</svg>';
    }
    function stampAvatarSig() {
      return Object.keys(winnersByGrade).map(function (g) {
        var list = winnersByGrade[g];
        return g + ':' + list.length + ':' + (list[0].avatar || '') + ':' + (list[0].name || '');
      }).join(',');
    }
    /* v4.4.7 — 남의 뽑기 한 건마다 상품 카드(사진 10여 장)를 다시 그리지 않도록,
       이미 같은 내용이면 건너뛰고 잔여 수만 고친다 (livePatchPrize) */
    var prizeSig = [board.id, board.tickets, openedCount(board),
      board.lastOneWinnerName || '', board.lastOneImage || '', board.lastOneLabel || '',
      stampAvatarSig(),
      (board.tiers || []).map(function (t) { return t.grade + ':' + t.count + ':' + (t.image || ''); }).join(',')].join('|');
    if (el._kjSig === prizeSig) return;
    el._kjSig = prizeSig;
    var cardHtml = function (t) {
      var sold = (board.opens || []).filter(function (o) { return o.grade === t.grade; }).length;
      var count = Number(t.count) || 0;
      var left = Math.max(0, count - sold);
      var out = left === 0;
      /* v4.4.39 — 상품 구성 카드에서 확률 % 배지를 걷어내고 수량·잔여만 남긴다(전체 확률 공시는 공정성 검증에 그대로). */
      var isP = isPointTierRow(t);
      /* v4.3.5 — 등급 현황 표를 걷어내고 카드 하나에 (남은 수)/(전체 수)와 품절을 담는다 */
      var stock = out ? '품절' : fmt(left) + '/' + fmt(count);
      var media = tierImageOf(t);
      /* v4.6.15 — 이미 뽑힌 실물 등급 카드에 '뽑은 사람 도장'(아바타 + 마스킹 닉네임).
         P상은 제외. 수량 2개 이상이면 최근 당첨자 1명 + '외 N명'. */
      var winners = isP ? [] : (winnersByGrade[t.grade] || []);
      /* v4.6.16 — A상(1등상)·라스트원상 이름표만 '황금 특별판' 도장. 나머지 등급은 기존 코랄/레드 그대로. */
      var isGoldStamp = String(t.grade || '').toUpperCase() === 'A' || String(t.grade || '').toUpperCase() === 'LAST';
      var stamp = (out && winners.length)
        ? '<span class="stamp' + (isGoldStamp ? ' stamp--gold' : '') + '" aria-label="' + h(winners[0].name + ' 님이 뽑음') + '">' +
            stampPinMarkup(isGoldStamp ? 'gold' : '') +
            '<span class="stamp-face">' + avatarImgHTML(winners[0].avatar, winners[0].name || '', 'stamp-av') + '</span>' +
            '<b class="stamp-name">' + h(winners[0].name) + '</b>' +
            (winners.length > 1 ? '<span class="stamp-more">외 ' + fmt(winners.length - 1) + '명</span>' : '') +
          '</span>'
        : '';
      return '<button type="button" class="prize-card' + (out ? ' is-out is-soldout' : '') + (isP ? ' is-point' : '') + '" data-action="zoom-tier" data-grade="' + h(t.grade) + '" title="' + h(t.label + ' · ' + (out ? '품절' : '남은 ' + fmt(left) + ' / 전체 ' + fmt(count))) + '">' +
          '<span class="prize-media">' +
            (media ? '<img src="' + h(coverSrc(media)) + '" alt="' + h(t.label) + '" loading="lazy" decoding="async">'
                   : '<span class="prize-media-empty" style="color:' + gradeColor(t.grade) + '">' + h(gradeLetter(t.grade)) + '</span>') +
            (media ? '' : '<span class="rank-badge grade-' + h(pubGrade(t.grade).toLowerCase()) + '">' + h(gradeName(t.grade)) + '</span>') +
            (left === 0 ? '<span class="prize-out">품절</span>' : '') +
            stamp +
          '</span>' +
          '<span class="prize-body">' +
            '<b class="prize-name">' + h(t.label) + '</b>' +
            (t.desc ? '<span class="prize-desc">' + h(t.desc) + '</span>' : '') +
            '<span class="prize-meta"><span>' + (isP ? '당첨 ' + fmt(t.count) + '장' : '수령 ' + fmt(t.count) + '개') + '</span><span class="prize-left' + (out ? ' is-soldout' : '') + '">' + stock + '</span></span>' +
          '</span>' +
        '</button>';
    };

    /* v4.3.4 — 모바일 세로 스크롤 단축: 맨 윗줄은 A상·B상·라스트원 3개만 크게, 나머지 C~P상은 5열 컴팩트 카드.
       나눌 하위 등급이 없으면 예전처럼 한 그리드로 보여 준다. */
    var topCards = [], restCards = [];
    /* v4.4.35 — 등급이 6종 이하면 윗줄/아래 컴팩트줄로 나누지 않고 한 그리드에 크게 보여 준다 */
    var splitRows = board.tiers.length > 6;
    /* v4.6.29 — 윗줄(스포트라이트)은 A상 하나만. 라스트원상이 바로 뒤에 붙어 2열 큰 카드가 되고,
       B상부터는 전부 아래 5열 컴팩트 줄로 내린다. (기남 님 "A상·라스트원만 크게, 나머지 5열") */
    board.tiers.forEach(function (t) {
      var g = pubGrade(t.grade);
      (g === 'A' ? topCards : restCards).push(cardHtml(t));
    });
    if (!splitRows) { topCards = topCards.concat(restCards); restCards = []; }
    var denseCls = board.tiers.length > 6 ? ' is-dense' : '';

    var lo = '<button type="button" class="prize-card prize-last" data-action="zoom-last">' +
        '<span class="prize-media">' +
          (board.lastOneImage ? '<img src="' + h(coverSrc(board.lastOneImage)) + '" alt="' + h(board.lastOneLabel || '라스트원상') + '" loading="lazy" decoding="async">'
                              : '<span class="prize-media-empty">★</span>') +
          (board.lastOneImage ? '' : '<span class="rank-badge grade-last">LAST ONE</span>') +
        '</span>' +
        '<span class="prize-body">' +
          '<b class="prize-name">' + h(board.lastOneLabel || '라스트원상') + '</b>' +
          (board.lastOneDesc ? '<span class="prize-desc">' + h(board.lastOneDesc) + '</span>' : '') +
          '<span class="prize-meta"><span class="prize-left">' + (board.lastOneWinnerName ? '🏆 ' + h(board.lastOneWinnerName) : '마지막 1장') + '</span><span>' + (board.lastOneWinnerName ? '지급 완료' : '별도 지급') + '</span></span>' +
        '</span>' +
      '</button>';

    /* v4.4.38 — A상 바로 다음 자리에 라스트원상을 끼워, 첫 줄(모바일 2열 기준 1·2번 카드)에
       A상과 라스트원상이 나란히 보이게 한다. 순서: A상 → 라스트원상 → B상 → C상 → … → P상.
       7등급 이상 판도 윗줄(A·라스트원·B)은 그대로 크게, C상부터는 아래 컴팩트 줄에 둔다. */
    topCards.splice(1, 0, lo);

    /* v4.3.2 — 뽑기판 화면을 짧게: 라인업 포스터와 등급별 확률표는 판 화면에서 걷어냈다.
       확률·수량은 상품 카드(수량·잔여·확률)와 [공정성 검증] › 확률·이용 안내에서 그대로 볼 수 있다. */
    el.innerHTML = '<div class="prizes-head"><div class="prizes-head-main">' +
        '<div><h2>상품 구성</h2>' +
        '<p class="muted">' + board.tiers.length + '등급 · 총 ' + fmt(board.tickets) + '장</p></div></div></div>' +
      (restCards.length
        ? '<div class="prize-gallery prize-gallery--top">' + topCards.join('') + '</div>' +
          '<div class="prize-gallery prize-gallery--rest">' + restCards.join('') + '</div>'
        : '<div class="prize-gallery' + denseCls + '">' + topCards.join('') + '</div>') +
      '<p class="prizes-note">실물은 눌러서 크게 볼 수 있어요 · 전체 확률은 <a href="#/fairness" class="inline-link">공정성 검증</a>에서 공개합니다.</p>';
  }

  function renderBoardManual(board) {
    var el = $('#boardManual');
    if (!el) return;
    var m = manualOf(board);
    /* v4.4.45 — 발매일을 드러내는 사양('일본 발매'·DB 의 '발매' 키)·문구는 화면에 내보내지 않는다 */
    var specs = (Array.isArray(m.specs) ? m.specs : []).filter(function (x) {
      return x && !/발매|출시/.test(String(x.k || ''));
    });
    var lineup = Array.isArray(m.lineup) ? m.lineup : [];
    var notes = (Array.isArray(m.notes) ? m.notes : []).filter(function (x) {
      return !/발매|출시/.test(String(x || ''));
    });
    var probs = (board.tiers || []).map(function (t) {
      return t.grade + '상 ' + (t.count / (board.tickets || 1) * 100).toFixed(1).replace(/\.0$/, '') + '%';
    }).join(' · ');
    var baseNotes = [
      probs ? '등급별 확률: ' + probs : '등급별 확률은 상품 구성과 확률 공시를 참고해 주세요.',
      '한 번 연 번호는 되돌릴 수 없고, 개봉(사용) 후에는 청약철회가 제한됩니다.',
      '당첨 상품은 내 보관함에 보관되고, 배송 신청 또는 굿즈 포인트 전환을 선택할 수 있습니다.',
      '상품 사진은 제조사 제공 이미지이며, 실제 상품과 색상·조립 상태가 다를 수 있습니다.'
    ];
    var allNotes = notes.concat(baseNotes);
    /* v4.5.98 — 같은 판이면 다시 그리지 않는다 (라인업 사진 재디코딩·스크롤 튐 방지) */
    paintHTML(el, '<details class="manual-details">' +
        '<summary class="manual-summary-bar">' +
          '<span class="manual-kicker">PRODUCT MANUAL</span>' +
          '<b>상품 설명서 · 안내</b>' +
          '<span class="manual-summary-text">' + h(m.summary || (board.title + '의 실제 상품 구성과 이용 안내입니다.')) + '</span>' +
          '<span class="manual-toggle">펼치기</span>' +
        '</summary>' +
        '<div class="manual-body">' +
          '<div class="manual-head">' +
            '<div><h2>상품 설명서 · 안내</h2>' +
            '<p class="manual-summary">' + h(m.summary || (board.title + '의 실제 상품 구성과 이용 안내입니다.')) + '</p></div>' +
            '<div class="manual-stamp"><span>OFFICIAL LINEUP</span><b>' + h((specs.filter(function (s) { return s.k === '세트 구성'; })[0] || {}).v || '실물 상품') + '</b></div>' +
          '</div>' +
          '<div class="manual-grid">' +
            '<dl class="manual-specs">' + (specs.length ? specs.map(function (s) {
              return '<div><dt>' + h(s.k) + '</dt><dd>' + h(s.v) + '</dd></div>';
            }).join('') : '<div><dt>시리즈</dt><dd>' + h(board.category) + '</dd></div><div><dt>판매</dt><dd>1장 ' + won(board.price) + ' · 총 ' + fmt(board.tickets) + '장</dd></div>') + '</dl>' +
            (lineup.length ? '<div class="manual-lineup"><h3>실제 라인업</h3><ul>' + lineup.map(function (line) {
              return '<li>' + h(line) + '</li>';
            }).join('') + '</ul></div>' : '') +
          '</div>' +
          '<div class="manual-notes"><h3>이용 안내 · 유의사항</h3><ul>' + allNotes.map(function (n) {
            return '<li>' + h(n) + '</li>';
          }).join('') + '</ul></div>' +
        '</div>' +
      '</details>');
  }

  function showTierZoom(grade) {
    var board = getBoard(ui.boardId);
    if (!board) return;
    var isLast = grade === 'LAST';
    var t = isLast ? null : tierOf(board, grade);
    if (!isLast && !t) return;
    var image = isLast ? board.lastOneImage : tierImageOf(t);
    var label = isLast ? (board.lastOneLabel || '라스트원상') : t.label;
    var desc = isLast ? board.lastOneDesc : t.desc;
    var badgeCls = isLast ? 'grade-last' : ('grade-' + pubGrade(grade).toLowerCase());
    var badgeTxt = isLast ? 'LAST ONE' : gradeName(grade);
    var isP = !isLast && isPointTierRow(t);
    /* v4.3.5 — 등급 현황을 카드로 합쳤으니 확대 창에도 남은 수/전체 수를 함께 보여 준다 */
    var zoomLeft = 0;
    if (!isLast) {
      var zoomSold = (board.opens || []).filter(function (o) { return o.grade === t.grade; }).length;
      zoomLeft = Math.max(0, Number(t.count) - zoomSold);
    }
    var zoomStock = isLast ? '' : (zoomLeft === 0 ? ' · 품절' : ' · 남은 ' + fmt(zoomLeft) + '/' + fmt(t.count));
    openModal('' +
      '<div class="zoom-view' + (isP ? ' is-point' : '') + '">' +
        '<div class="zoom-media">' +
          (image ? '<img src="' + h(!isLast && isDefaultPointImage(image) ? coverSrc(image) : image) + '" alt="' + h(label) + '">'
                 : (isP ? '<img src="' + h(coverSrc(pointImageFor(t.points))) + '" alt="P상 굿즈 포인트 ' + fmt(t.points) + 'P">'
                        : '<div class="zoom-empty">이미지 준비 중</div>')) +
          (image ? '' : '<span class="rank-badge ' + badgeCls + ' lg">' + h(badgeTxt) + '</span>') +
        '</div>' +
        '<h2 class="zoom-title">' + h(label) + '</h2>' +
        (desc ? '<p class="zoom-desc">' + h(desc) + '</p>' : '') +
        '<p class="zoom-meta">' + (isLast
          ? (board.lastOneWinnerName
              ? '🏆 라스트원 획득: ' + h(board.lastOneWinnerName) + (board.lastOneWonAt ? ' · ' + formatDateTime(board.lastOneWonAt) : '')
              : '마지막 1장을 뽑은 분께 추가 지급')
          : (isP ? ('당첨 ' + fmt(t.count) + '장 · 바로 ' + fmt(t.points) + 'P 적립') : ('수령 ' + fmt(t.count) + '개 · 전환 ' + fmt(t.points) + 'P')) + zoomStock) + '</p>' +
        '<div class="modal-actions"><button class="btn btn-dark" data-action="close-modal">닫기</button></div>' +
      '</div>');
  }

  function renderBoardNotice(board) {
    var el = $('#boardNotice');
    if (!el) return;
    var probs = board.tiers.map(function (t) {
      return gradeName(t.grade) + ' ' + (t.count / board.tickets * 100).toFixed(1).replace(/\.0$/, '') + '%';
    }).join(' · ');
    /* v4.5.98 — 같은 판이면 다시 그리지 않는다 (스크롤 튐·재레이아웃 방지) */
    paintHTML(el, '<h3>뽑기 이용 안내</h3><ul>' +
      '<li>라스트원상은 한 판의 <b>마지막 1장</b>을 뽑은 분께 추가로 지급됩니다.</li>' +
      '<li>남은 티켓이 <b>10장 이하</b>가 되면 5회 연속뽑기가 잠기고 <b>1인 60초 순번제</b>로 바뀝니다. 차례가 된 분만 뽑을 수 있어요.</li>' +
      '<li><b>통털이</b>도 같은 순번 규칙을 따릅니다 — 남은 장수를 한 번에 뽑되, <b>내 차례일 때만</b> 시작할 수 있어요. (마지막 1장이면 라스트원상 포함)</li>' +
      '<li>뽑기권은 스마트스토어 <b>결제 후 문자로 오는 교환 코드</b>를 넣으면 지급됩니다. 코드는 1회용이에요.</li>' +
      '<li>뽑기는 <b>뽑기권 · 교환 코드 · 포인트</b>로 할 수 있어요. 포인트로 뽑으면 1장 가격(' + won(board.price) + ')만큼 차감됩니다.</li>' +
      '<li>당첨 상품은 <a href="#/my" class="inline-link">내 보관함</a>에서 배송 신청 또는 <a href="#/goods" class="inline-link">굿즈</a> 포인트 전환을 선택할 수 있습니다.</li>' +
      '</ul>' +
      '<div class="board-policy" aria-labelledby="boardPolicyTitle">' +
        '<div class="board-policy-head"><b id="boardPolicyTitle">📦 배송 · 교환 · 환불 · 취소 규정</b><span class="board-policy-tag">구매 전 확인</span></div>' +
        '<ul class="board-policy-list">' +
          '<li><b>교환 코드</b><span>결제 확인 후 <b>문자(SMS)로 즉시 발송</b> · 통상 결제 후 1분 이내</span></li>' +
          '<li><b>실물 상품</b><span>배송 신청 후 <b>영업일 2~3일 이내 출고</b> · 출고 후 <b>1~3일 이내 수령</b> (도서산간 1~2일 추가)</span></li>' +
          '<li><b>취소 · 청약철회</b><span>개봉 전 <b>7일 이내 전액 환불</b> · 개봉 후 단순 변심 불가 (하자·오배송은 예외)</span></li>' +
          '<li><b>교환 · 환불</b><span>불량·오배송은 <b>미개봉 언박싱 영상 확인 후</b> <b>판매자 배송비 부담</b> 교환·환불 · 반품 확인 후 <b>영업일 3일 이내 환불</b> <em>(본품 봉인지·비닐 개봉 시 불가, 초기 불량 예외)</em></span></li>' +
          '<li><b>완판 후 미사용 코드</b><span>판 종료 후 남은 교환 코드는 확인 후 <b>자동 취소·전액 환불</b> (범용 뽑기권·포인트 제외)</span></li>' +
        '</ul>' +
        '<button type="button" class="btn btn-outline btn-sm board-policy-btn" data-action="open-policy" data-policy="refund">배송·교환·환불·취소 정책 전문 보기</button>' +
      '</div>' +
      '<div class="ship-combine">' +
        '<b>📦 이미 출고 대기 중인 상품이 있다면 합배송으로 한 번에!</b>' +
        '<span>재구매 시 스마트스토어에서 <b>방문수령(배송비 0원)</b>으로 구매하고 보관함에서 배송 신청을 누르면, <b>기존 택배에 합배송</b>해 드려요. 추가 배송비 0원!</span>' +
      '</div>' +
      '<div class="ship-line">' +
        '<div class="ship-line-copy"><b>배송비</b><span data-ship-notice>' + h(shippingNotice()) + '</span>' +
          '<span class="ship-line-sub">' + SHIP_BONUS_NOTICE + '</span></div>' +
        kakaoPillHTML('kakao-pill-sm') +
      '</div>' +
      '<p class="fine">봉인 해시(SHA-256): <code>' + h(String(board.seedHash || '').slice(0, 40)) + '…</code> · 결과는 판이 열리기 전 봉인되었으며, <a href="#/fairness/' + h(board.id) + '" class="inline-link">공정성 검증</a>에서 직접 확인할 수 있습니다.</p>');
  }

  /* =========================================================
     v4.6.38 — 오리파 개봉 연출 (카드 덮개를 아래로 당겨 까는 "패까기")
     -------------------------------------------------------------
     · oripa-test / oripa-demo 에서 다듬은 메커니즘을 그대로 옮겼다.
       - 덮개(카드 뒤면)를 35% 이상 내리면 개봉, 그 전에 놓으면 덮인다.
       - 덮개 아래는 검은 커튼: A·라스트원은 전설의 주황, B~D는 보라,
         E~M은 흰색 발광, P는 발광 없이 3,000P 동전 카드와 한마디.
       - A·라스트원 = fanfare + 폭죽, B~D = hit + 가벼운 폭죽, E~M = hit.
     · 여러 장을 고르면 1/3 → 다음 → 2/3 → … 로 이어서 깐다.
     · 서버 결과(d.result)가 있는 실제 뽑기에서도 같은 창을 쓸 수 있도록
       openOripaPeel(board, items) 하나로 분리해 두었다.
     ========================================================= */
  var oripaPeel = null;
  var OP_FORTUNES = [
    '🍀 오늘의 행운 한마디: 작은 행운이 모여 큰 힛으로 돌아올 거예요!',
    '☀️ 오늘의 기운: 뜻밖의 반가운 소식이 찾아오는 하루예요!',
    '✨ 행운 예보: 지금 쌓은 기운이 곧 대박으로 터질 조짐이에요!',
    '🌈 오늘의 운세: 가볍게 웃을 일이 생기는 기분 좋은 날이에요!',
    '🎁 포춘 카드: 기다리던 일이 생각보다 훨씬 술술 풀릴 거예요!',
    '🌟 럭키 포인트: 오늘 당신 편이 하나 더 생기는 날입니다!',
    '💫 기분 좋은 예감: 아끼던 마음이 복이 되어 돌아올 거예요!',
    '🍀 포춘 메시지: 오늘의 작은 여유가 내일의 큰 기쁨이 됩니다!'
  ];

  function opEl(id) { return document.getElementById(id); }
  function opClamp(v) { return Math.max(0, Math.min(1, v)); }
  function opPad3(n) { return ('00' + n).slice(-3); }
  function opVib(ms) { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) {} }
  /* 등급 → 발광 단계: legend(A·라스트원) / rare(B~D) / plain(E~M) / point(P) */
  function oripaKindOf(grade) {
    var g = String(grade || '').toUpperCase();
    if (g === 'A' || g === 'LAST') return 'legend';
    if (g === 'B' || g === 'C' || g === 'D') return 'rare';
    if (g === 'P') return 'point';
    return 'plain';
  }
  /* QA·연출 확인용: 주소에 ?oripa=A 처럼 등급을 고정할 수 있다(화면에는 아무 표시도 하지 않음).
     지정이 없으면 판의 등급 구성(count) 비율대로 무작위로 뽑는다. */
  function oripaForcedGrade() {
    try {
      var m = String(location.search || '').match(/[?&]oripa=([A-Za-z]+)/);
      var g = m ? String(m[1]).toUpperCase() : '';
      if (g === 'LAST' || g === 'P') return g;
      if (/^[A-Z]$/.test(g)) return g;
    } catch (e) {}
    return '';
  }
  function oripaRandomGrade(board) {
    var pool = (board.tiers || []).filter(function (t) { return Number(t.count) > 0; });
    var total = pool.reduce(function (s, t) { return s + Number(t.count || 0); }, 0);
    if (!total) return 'P';
    var r = Math.random() * total;
    for (var i = 0; i < pool.length; i++) {
      r -= Number(pool[i].count || 0);
      if (r < 0) return pool[i].grade;
    }
    return pool[pool.length - 1].grade;
  }
  function oripaItemOf(board, n) {
    var grade = oripaForcedGrade() || oripaRandomGrade(board);
    var isLast = grade === 'LAST';
    var tier = isLast ? null : tierOf(board, grade);
    var img = isLast ? (board.lastOneImage || '') : (tier ? tierImageOf(tier) : '');
    if (String(grade).toUpperCase() === 'P') img = img || ORIPA_POINT_IMG;
    return {
      n: Number(n),
      grade: grade,
      kind: oripaKindOf(grade),
      label: isLast ? (board.lastOneLabel || '라스트원상') : (tier ? tier.label : ''),
      desc: isLast ? (board.lastOneDesc || '') : (tier ? (tier.desc || '') : ''),
      points: isLast ? 0 : (tier ? (Number(tier.points) || 0) : 0),
      pointOnly: isLast ? false : (tier ? isPointTierRow(tier) : false),
      image: img
    };
  }
  function oripaOpenNumbers(board) {
    var sold = {};
    (board.opens || []).forEach(function (o) { sold[Number(o.n)] = 1; });
    var out = [];
    for (var n = 1; n <= board.tickets; n++) if (!sold[n]) out.push(n);
    return out;
  }
  function oripaRandomNumbers(board, count) {
    var pool = oripaOpenNumbers(board);
    var take = Math.min(Number(count) || 1, pool.length);
    var out = [];
    for (var i = 0; i < take; i++) out.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    return out.sort(function (a, b) { return a - b; });
  }
  /* 관리자 테스트 진입 — 고른 번호 1장 */
  function openOripaSingle(board, n) {
    if (!board || !n) return;
    openOripaPeel(board, [oripaItemOf(board, n)]);
  }
  /* 관리자 테스트 진입 — 여러 장(무작위 N장 / 남은 장수 전부) */
  function openOripaBatch(board, mode, count) {
    if (!board) return;
    var nums = mode === 'sweep' ? oripaOpenNumbers(board) : oripaRandomNumbers(board, count || 5);
    if (!nums.length) { toast('남은 번호가 없어요.', 'err'); return; }
    openOripaPeel(board, nums.map(function (n) { return oripaItemOf(board, n); }));
  }

  function openOripaPeel(board, items) {
    if (!board || !items || !items.length) return;
    oripaPeelTeardown();
    oripaPeel = {
      board: board, items: items, idx: 0, soundOn: true,
      revealed: false, dragging: false, startY: 0, curDy: 0, lastY: 0,
      lastTier: 0, lastVibe: 0, lastSlideAt: 0, audioReady: false,
      frame: 0, raf: null, confetti: [], timers: [], handlers: null
    };
    openModal(oripaStageHTML(items[0]), { dark: true, dragLock: true, noAutofocus: true, resetScroll: true });
    if (modalShell) { modalShell.classList.add('is-oripa'); modalShell.scrollTop = 0; }
    opBind();
    opLoad(0);
  }

  function oripaPeelTeardown() {
    var s = oripaPeel;
    if (!s) return;
    oripaPeel = null;
    (s.timers || []).forEach(function (t) { clearTimeout(t); });
    if (s.frame && window.cancelAnimationFrame) cancelAnimationFrame(s.frame);
    if (s.raf && window.cancelAnimationFrame) cancelAnimationFrame(s.raf);
    var hd = s.handlers;
    if (hd) {
      var cover = opEl('opCover'), stage = opEl('opStage'), next = opEl('opNext'), skip = opEl('opSkip'), sound = opEl('opSound');
      if (cover) { cover.removeEventListener('pointerdown', hd.down); cover.removeEventListener('touchmove', hd.touch); cover.removeEventListener('keydown', hd.key); }
      if (stage) { stage.removeEventListener('pointermove', hd.tilt); stage.removeEventListener('pointerleave', hd.leave); }
      if (next) next.removeEventListener('click', hd.next);
      if (skip) skip.removeEventListener('click', hd.skip);
      if (sound) sound.removeEventListener('click', hd.sound);
      window.removeEventListener('pointermove', hd.move);
      window.removeEventListener('pointerup', hd.up);
      window.removeEventListener('pointercancel', hd.up);
    }
    ['opSlide', 'opHit', 'opFanfare', 'opPulse'].forEach(function (id) {
      var a = opEl(id);
      if (a) { try { a.pause(); a.currentTime = 0; } catch (e) {} }
    });
    if (modalShell) modalShell.classList.remove('is-oripa');
  }

  function oripaStageHTML(item) {
    var sparks = '';
    var pos = [[18, 18, 0], [28, 15, .25], [58, 12, .5], [64, 20, .75], [42, 50, .35]];
    pos.forEach(function (p) {
      sparks += '<span class="op-sparkle" style="top:' + p[0] + '%;' + (p[1] > 40 ? 'right:' : 'left:') + (p[1] > 40 ? 100 - p[1] : p[1]) + '%;animation-delay:' + p[2] + 's"></span>';
    });
    return '' +
      '<div class="op-root" id="opRoot">' +
        '<div class="op-topbar">' +
          '<span class="op-pack" id="opPackLabel">#' + opPad3(item.n) + '번 개봉</span>' +
          '<button class="op-sound" id="opSound" type="button" aria-pressed="true">🔊 소리</button>' +
        '</div>' +
        '<div class="op-stage-wrap">' +
          '<div class="op-stage" id="opStage">' +
            '<div class="op-aura op-aura-w" id="opAuraW"></div>' +
            '<div class="op-aura op-aura-g" id="opAuraG"></div>' +
            '<div class="op-aura op-aura-o" id="opAuraO"></div>' +
            '<div class="op-aura op-aura-p" id="opAuraP"></div>' +
            '<div class="op-rays" id="opRays"></div>' +
            '<div class="op-leak" id="opLeak"></div>' +
            '<div class="op-banner" id="opBanner">🎉 SUPER HIT!! 최고상 당첨!! 🎉</div>' +
            '<div class="op-prize" id="opPrize">' +
              '<img class="op-prize-img" id="opImg" alt="" decoding="async">' +
              '<div class="op-curtain" id="opCurtain"><div class="op-curtain-glow" id="opCurtainGlow"></div></div>' +
              '<div class="op-shimmer" id="opShimmer"><span class="op-beam"></span></div>' +
              '<div class="op-sparkles" id="opSparkles">' + sparks + '</div>' +
              '<span class="op-pill" id="opPill"></span>' +
            '</div>' +
            '<div class="op-cover" id="opCover" role="button" tabindex="0" aria-label="덮개를 아래로 당겨 카드를 까기">' +
              '<img src="' + h(ORIPA_BACK_COVER) + '?v=' + ORIPA_VER + '" alt="쿠지킹 카드 덮개" draggable="false">' +
              '<span class="op-hint" id="opHint">↓ 밑으로 당겨서 까기</span>' +
            '</div>' +
            '<div class="op-flash" id="opFlash"></div>' +
          '</div>' +
          '<p class="op-status" id="opStatus">패를 잡고 아래로 천천히 내려보세요</p>' +
          '<p class="op-fortune" id="opFortune"></p>' +
        '</div>' +
        '<div class="op-actions">' +
          '<button class="op-next" id="opNext" type="button" hidden></button>' +
          '<button class="op-skip" id="opSkip" type="button">바로 까기</button>' +
        '</div>' +
        '<canvas class="op-confetti" id="opConfetti" aria-hidden="true"></canvas>' +
        '<audio id="opSlide" src="assets/products/psa10_oripa/slide.mp3?v=' + ORIPA_VER + '" preload="auto"></audio>' +
        '<audio id="opHit" src="assets/products/psa10_oripa/hit.mp3?v=' + ORIPA_VER + '" preload="auto"></audio>' +
        '<audio id="opFanfare" src="assets/products/psa10_oripa/fanfare.mp3?v=' + ORIPA_VER + '" preload="auto"></audio>' +
        '<audio id="opPulse" src="assets/products/psa10_oripa/pulse.mp3?v=' + ORIPA_VER + '" preload="auto"></audio>' +
      '</div>';
  }

  function opLoad(idx) {
    var s = oripaPeel;
    if (!s) return;
    var item = s.items[idx];
    if (!item) return;
    s.idx = idx;
    s.revealed = false;
    s.dragging = false;
    s.curDy = 0;
    s.lastTier = 0;
    s.lastVibe = 0;
    s.lastSlideAt = 0;
    var cover = opEl('opCover'), prize = opEl('opPrize'), img = opEl('opImg'), pill = opEl('opPill');
    if (!cover || !prize || !img) return;
    prize.className = 'op-prize';
    cover.className = 'op-cover';
    cover.style.transform = 'translate3d(0,0,0)';
    cover.style.opacity = '1';
    var hint = opEl('opHint'); if (hint) hint.style.display = 'block';
    pill.className = 'op-pill';
    pill.textContent = '';
    img.style.opacity = '0';
    img.style.transform = '';
    /* P상 동전 카드는 정사각형 그림이라 잘리지 않게 통째로 보여 준다.
       실물 카드 사진은 흰 여백·등급 딱지를 살짝 잘라내 카드가 프레임을 채우게 한다. */
    img.style.objectFit = item.kind === 'point' ? 'contain' : 'cover';
    img.style.transform = item.kind === 'point' ? 'none' : 'scale(1.18) translateY(3.2%)';
    prize.style.transform = '';
    img.setAttribute('src', item.image || ORIPA_POINT_IMG);
    img.setAttribute('alt', item.label || gradeName(item.grade));
    opEl('opShimmer').className = 'op-shimmer';
    opEl('opSparkles').className = 'op-sparkles';
    opEl('opRays').className = 'op-rays';
    opEl('opLeak').className = 'op-leak';
    opEl('opBanner').className = 'op-banner';
    opEl('opStage').className = 'op-stage';
    opEl('opCurtain').className = 'op-curtain on' + (item.kind === 'rare' ? ' is-rare' : '');
    opEl('opCurtainGlow').style.opacity = '0';
    opEl('opFlash').className = 'op-flash';
    opSetAura(0, 0, 0, 0);
    opEl('opFortune').textContent = '';
    opEl('opStatus').className = 'op-status';
    opEl('opStatus').textContent = '패를 잡고 아래로 천천히 내려보세요';
    opEl('opPackLabel').textContent = '#' + opPad3(item.n) + '번' +
      (s.items.length > 1 ? ' (' + (idx + 1) + '/' + s.items.length + ')' : '') + ' 개봉';
    opEl('opNext').hidden = true;
    opEl('opSkip').hidden = false;
    var sound = opEl('opSound');
    if (sound) { sound.textContent = s.soundOn ? '🔊 소리' : '🔇 소리'; sound.setAttribute('aria-pressed', s.soundOn ? 'true' : 'false'); }
    ['opSlide', 'opHit', 'opFanfare', 'opPulse'].forEach(function (id) { var a = opEl(id); if (a) { try { a.pause(); a.currentTime = 0; } catch (e) {} } });
    s.audioReady = false;
  }

  function opBind() {
    var s = oripaPeel;
    if (!s) return;
    var cover = opEl('opCover'), stage = opEl('opStage'), next = opEl('opNext'), skip = opEl('opSkip'), sound = opEl('opSound');
    if (!cover || !stage) return;
    var hd = {};
    hd.down = function (e) {
      var st = oripaPeel;
      if (!st || st.revealed) return;
      opUnlockAudio();
      st.dragging = true;
      var prevRaw = st.curDy <= 45 ? st.curDy / 0.72 : 62.5 + (st.curDy - 45) / 0.52;
      st.startY = (e.clientY || 0) - prevRaw;
      st.lastY = e.clientY || 0;
      cover.classList.remove('is-snap');
      try { cover.setPointerCapture(e.pointerId); } catch (err) {}
      var hint = opEl('opHint'); if (hint) hint.style.display = 'none';
      opPlaySlide();
    };
    hd.move = function (e) {
      var st = oripaPeel;
      if (!st || !st.dragging || st.revealed) return;
      st.lastY = e.clientY || 0;
      if (st.frame) return;
      st.frame = window.requestAnimationFrame(function () {
        var st2 = oripaPeel;
        if (!st2) return;
        st2.frame = 0;
        opDragFrame(st2.lastY);
      });
    };
    hd.up = function () { if (oripaPeel) opEndDrag(); };
    hd.touch = function (e) {
      var st = oripaPeel;
      if (st && st.dragging && !st.revealed && e.cancelable) e.preventDefault();
    };
    hd.next = function () { opNextItem(); };
    hd.skip = function () { opRevealNow(); };
    hd.sound = function () {
      var st = oripaPeel;
      if (!st) return;
      st.soundOn = !st.soundOn;
      if (sound) { sound.textContent = st.soundOn ? '🔊 소리' : '🔇 소리'; sound.setAttribute('aria-pressed', st.soundOn ? 'true' : 'false'); }
      if (!st.soundOn) {
        ['opSlide', 'opHit', 'opFanfare', 'opPulse'].forEach(function (id) { var a = opEl(id); if (a) { try { a.pause(); } catch (e) {} } });
      } else {
        opPlaySlide();
      }
    };
    hd.key = function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); opRevealNow(); }
    };
    hd.tilt = function (e) {
      var st = oripaPeel;
      if (!st || !st.revealed) return;
      var prize = opEl('opPrize');
      if (!prize) return;
      var rect = stage.getBoundingClientRect();
      var nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      var ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      prize.style.transform = 'rotateY(' + (nx * 11).toFixed(1) + 'deg) rotateX(' + (-ny * 11).toFixed(1) + 'deg)';
    };
    hd.leave = function () {
      var prize = opEl('opPrize');
      var st = oripaPeel;
      if (prize && st && st.revealed) prize.style.transform = '';
    };
    cover.addEventListener('pointerdown', hd.down);
    cover.addEventListener('touchmove', hd.touch, { passive: false });
    cover.addEventListener('keydown', hd.key);
    stage.addEventListener('pointermove', hd.tilt);
    stage.addEventListener('pointerleave', hd.leave);
    if (next) next.addEventListener('click', hd.next);
    if (skip) skip.addEventListener('click', hd.skip);
    if (sound) sound.addEventListener('click', hd.sound);
    window.addEventListener('pointermove', hd.move);
    window.addEventListener('pointerup', hd.up);
    window.addEventListener('pointercancel', hd.up);
    s.handlers = hd;
  }

  function opSetAura(w, g, o, p) {
    var a = opEl('opAuraW'); if (a) a.style.opacity = w;
    a = opEl('opAuraG'); if (a) a.style.opacity = g;
    a = opEl('opAuraO'); if (a) a.style.opacity = o;
    a = opEl('opAuraP'); if (a) a.style.opacity = p;
  }

  function opDragFrame(clientY) {
    var s = oripaPeel;
    if (!s || !s.dragging || s.revealed) return;
    var stage = opEl('opStage'), cover = opEl('opCover');
    if (!stage || !cover) return;
    var hh = stage.clientHeight || 380;
    var raw = Math.max(0, clientY - s.startY);
    var dy = raw <= 62.5 ? raw * 0.72 : 45 + (raw - 62.5) * 0.52;
    if (dy > hh * 0.9) dy = hh * 0.9;
    s.curDy = dy;
    var ratio = Math.min(1, dy / (hh * 0.35));
    cover.style.transform = 'translate3d(0,' + dy.toFixed(1) + 'px,0)';
    var item = s.items[s.idx] || {};
    var kind = item.kind || 'plain';
    var shimmer = opEl('opShimmer'), sparkles = opEl('opSparkles'), curtain = opEl('opCurtain'), glow = opEl('opCurtainGlow'), leak = opEl('opLeak'), status = opEl('opStatus');
    if (!shimmer || !curtain || !glow || !status) return;
    var glowAlpha;
    if (kind === 'legend') {
      if (ratio >= 0.14) {
        var t = Math.min(1, (ratio - 0.14) / 0.72);
        opSetAura(Math.min(1, t * 3), opClamp((t - 0.25) * 2.5), opClamp((t - 0.6) * 2.5), 0);
        var tier = ratio >= 0.68 ? 3 : ratio >= 0.40 ? 2 : 1;
        if (s.lastTier < tier) { s.lastTier = tier; opPlayPulse(tier === 3 ? 0.75 : tier === 2 ? 0.5 : 0.32); opVib(tier === 3 ? [25, 20, 40] : tier === 2 ? 20 : 12); }
      } else {
        opSetAura(0, 0, 0, 0);
      }
      shimmer.classList.add('on');
      sparkles.classList.add('on');
      curtain.classList.add('on');
      curtain.classList.remove('is-rare');
      glowAlpha = opClamp((ratio - 0.18) / 0.72);
      glow.style.opacity = glowAlpha.toFixed(2);
      if (ratio >= 0.3) {
        leak.classList.add('on');
        leak.classList.remove('is-rare');
        leak.classList.remove('pulse');
        leak.style.transform = 'scaleY(' + (0.95 + glowAlpha * 0.6).toFixed(2) + ')';
      } else {
        leak.classList.remove('on', 'pulse');
      }
      if (ratio >= 0.6) { leak.classList.add('pulse'); status.textContent = '검은 틈에서 전설의 주황빛이 파아악!! 🔥'; }
      else if (ratio >= 0.25) status.textContent = '어?! 검은 화면 속에서 빛이 올라오는데... 👀';
      else status.textContent = '어라... 카드가 까맣게 가려져 있네?';
      status.className = 'op-status is-hit';
    } else if (kind === 'rare') {
      if (ratio >= 0.14) {
        var t2 = Math.min(1, (ratio - 0.14) / 0.72);
        opSetAura(Math.min(1, t2 * 3), opClamp((t2 - 0.3) * 2.5), 0, opClamp((t2 - 0.65) * 2.8));
        var tier2 = ratio >= 0.45 ? 2 : 1;
        if (s.lastTier < tier2) { s.lastTier = tier2; opPlayPulse(tier2 === 2 ? 0.5 : 0.3); opVib(tier2 === 2 ? 20 : 12); }
      } else {
        opSetAura(0, 0, 0, 0);
      }
      shimmer.classList.add('on');
      sparkles.classList.add('on');
      curtain.classList.add('on', 'is-rare');
      glowAlpha = Math.min(0.75, opClamp((ratio - 0.18) / 0.85));
      glow.style.opacity = glowAlpha.toFixed(2);
      if (ratio >= 0.35) {
        leak.classList.add('on', 'is-rare');
        leak.classList.remove('pulse');
        leak.style.transform = 'scaleY(' + (0.85 + glowAlpha * 0.35).toFixed(2) + ')';
      } else {
        leak.classList.remove('on', 'pulse');
      }
      status.textContent = ratio >= 0.3 ? '검은 화면에서 보라빛 발광이 올라와요 ✨' : '어라... 카드가 까맣게 가려져 있네?';
      status.className = 'op-status is-hit';
    } else if (kind === 'plain') {
      if (ratio >= 0.14) {
        var t3 = Math.min(1, (ratio - 0.14) / 0.72);
        opSetAura(Math.min(1, t3 * 0.9), 0, 0, 0);
        if (s.lastTier < 1) { s.lastTier = 1; opPlayPulse(0.28); opVib(12); }
      } else {
        opSetAura(0, 0, 0, 0);
      }
      shimmer.classList.add('on');
      curtain.classList.add('on');
      curtain.classList.remove('is-rare');
      glow.style.opacity = '0';
      leak.classList.remove('on', 'pulse');
      status.textContent = ratio >= 0.3 ? '은은한 흰색 빛이 올라오고 있어요 ✨' : '어라... 카드가 까맣게 가려져 있네?';
      status.className = 'op-status';
    } else {
      opSetAura(0, 0, 0, 0);
      shimmer.classList.remove('on');
      sparkles.classList.remove('on');
      curtain.classList.add('on');
      curtain.classList.remove('is-rare');
      glow.style.opacity = '0';
      leak.classList.remove('on', 'pulse');
      leak.style.transform = '';
      status.textContent = '스스륵 내리는 중...';
      status.className = 'op-status';
    }
    if (dy > 14) {
      if (dy < hh * 0.30) opPlaySlide();
      var step = Math.floor(ratio * 4);
      if (step > s.lastVibe) { s.lastVibe = step; opVib(kind === 'point' ? 8 : 14); }
    }
  }

  function opEndDrag() {
    var s = oripaPeel;
    if (!s || !s.dragging || s.revealed) return;
    s.dragging = false;
    var stage = opEl('opStage'), cover = opEl('opCover');
    var hh = (stage && stage.clientHeight) || 380;
    if (s.curDy >= hh * 0.35) { opRevealNow(); return; }
    if (cover) {
      cover.classList.add('is-snap');
      cover.style.transform = 'translate3d(0,0,0)';
    }
    s.curDy = 0;
    var glow = opEl('opCurtainGlow'); if (glow) glow.style.opacity = '0';
    opSetAura(0, 0, 0, 0);
    var shimmer = opEl('opShimmer'), sparkles = opEl('opSparkles'), leak = opEl('opLeak'), hint = opEl('opHint'), status = opEl('opStatus');
    if (shimmer) shimmer.classList.remove('on');
    if (sparkles) sparkles.classList.remove('on');
    if (leak) { leak.className = 'op-leak'; leak.style.transform = ''; }
    if (hint) hint.style.display = 'block';
    if (status) { status.textContent = '조금 더 밑으로 내려보세요!'; status.className = 'op-status'; }
  }

  function opPillText(item) {
    var g = String(item.grade || '').toUpperCase();
    if (g === 'LAST') return '라스트원 · ' + (item.label || '');
    if (g === 'P') {
      /* v4.6.39 — P상이 실물(일반등급카드)인 판은 포인트 적립이 아니라 카드 + 반환 포인트로 보여 준다. */
      if (item.pointOnly) return 'P상 · ' + fmt(item.points || 0) + 'P';
      return 'P상 · ' + (item.label || '일반등급카드 1장') +
        (item.points ? ' (반환 시 ' + fmt(item.points) + 'P)' : '');
    }
    return gradeName(g) + ' · ' + (item.label || '');
  }

  function opRevealNow() {
    var s = oripaPeel;
    if (!s || s.revealed) return;
    var item = s.items[s.idx];
    if (!item) return;
    s.revealed = true;
    s.dragging = false;
    opStopSlide();
    var cover = opEl('opCover'), prize = opEl('opPrize'), img = opEl('opImg'), pill = opEl('opPill');
    var curtain = opEl('opCurtain'), glow = opEl('opCurtainGlow'), leak = opEl('opLeak');
    var shimmer = opEl('opShimmer'), sparkles = opEl('opSparkles'), rays = opEl('opRays'), banner = opEl('opBanner');
    var stage = opEl('opStage'), status = opEl('opStatus'), hint = opEl('opHint');
    if (!cover || !prize || !img || !pill || !stage) return;
    cover.classList.add('is-snap');
    cover.classList.add('is-revealed');
    if (hint) hint.style.display = 'none';
    img.style.opacity = '1';
    prize.classList.add('is-upright');
    pill.textContent = opPillText(item);
    pill.className = 'op-pill is-' + item.kind + ' is-show';
    var kind = item.kind || 'plain';
    if (kind === 'legend') {
      if (curtain) curtain.className = 'op-curtain';
      if (glow) glow.style.opacity = '0';
      if (leak) { leak.className = 'op-leak'; leak.style.transform = ''; }
      opFlashBoom();
      if (shimmer) shimmer.classList.add('on');
      if (sparkles) sparkles.classList.add('on');
      if (rays) rays.classList.add('on');
      if (banner) banner.classList.add('on');
      opShakeStage('is-super');
      opPlayHit(true);
      opConfetti(110, true);
      s.timers.push(setTimeout(function () { if (oripaPeel) opConfetti(60, true); }, 260));
      opVib([50, 30, 90, 40, 120]);
      status.textContent = '👑 ' + (item.label || gradeName(item.grade)) + ' 당첨!! 👑';
      status.className = 'op-status is-hit';
    } else if (kind === 'rare') {
      if (curtain) curtain.className = 'op-curtain';
      if (glow) glow.style.opacity = '0';
      if (leak) { leak.className = 'op-leak'; leak.style.transform = ''; }
      opFlashBoom();
      if (shimmer) shimmer.classList.add('on');
      if (sparkles) sparkles.classList.add('on');
      opShakeStage('is-shake');
      opPlayHit(false);
      opConfetti(28, false);
      opVib([30, 25, 45]);
      status.textContent = '✨ ' + gradeName(item.grade) + ' · ' + (item.label || '') + ' 당첨!';
      status.className = 'op-status is-hit';
    } else if (kind === 'plain') {
      if (curtain) curtain.className = 'op-curtain';
      if (glow) glow.style.opacity = '0';
      if (leak) { leak.className = 'op-leak'; leak.style.transform = ''; }
      opFlashBoom();
      if (shimmer) shimmer.classList.remove('on');
      if (sparkles) sparkles.classList.remove('on');
      opPlayHit(false);
      opConfetti(18, false);
      opVib([20, 15]);
      status.textContent = '✨ ' + gradeName(item.grade) + ' · ' + (item.label || '') + ' 당첨!';
      status.className = 'op-status is-hit';
    } else {
      if (curtain) curtain.className = 'op-curtain';
      if (glow) glow.style.opacity = '0';
      if (leak) { leak.className = 'op-leak'; leak.style.transform = ''; }
      if (shimmer) shimmer.classList.remove('on');
      if (sparkles) sparkles.classList.remove('on');
      opPlayPulse(0.6);
      opVib(20);
      status.textContent = item.pointOnly
        ? ('P상 · ' + fmt(item.points || 0) + 'P 적립!')
        : ('P상 · ' + (item.label || '일반등급카드 1장') +
            (item.points ? ' (반환 시 ' + fmt(item.points) + 'P)' : '') + ' 당첨!');
      status.className = 'op-status is-point';
      var fortune = opEl('opFortune');
      if (fortune) fortune.textContent = OP_FORTUNES[Math.floor(Math.random() * OP_FORTUNES.length)];
    }
    opShowNext();
  }

  function opShakeStage(cls) {
    var stage = opEl('opStage');
    if (!stage) return;
    stage.classList.remove('is-shake', 'is-super');
    void stage.offsetWidth;
    stage.classList.add(cls);
  }

  function opFlashBoom() {
    var f = opEl('opFlash');
    if (!f) return;
    f.classList.remove('boom');
    void f.offsetWidth;
    f.classList.add('boom');
  }

  function opShowNext() {
    var s = oripaPeel;
    if (!s) return;
    var next = opEl('opNext'), skip = opEl('opSkip');
    if (!next) return;
    if (skip) skip.hidden = true;
    s.timers.push(setTimeout(function () {
      var st = oripaPeel;
      if (!st) return;
      next.hidden = false;
      if (st.idx < st.items.length - 1) {
        next.textContent = '다음 #' + opPad3(st.items[st.idx + 1].n) + '번 까기 (' + (st.idx + 2) + '/' + st.items.length + ') →';
      } else {
        next.textContent = '완료 · 판으로 돌아가기';
      }
    }, 700));
  }

  function opNextItem() {
    var s = oripaPeel;
    if (!s) return;
    if (s.idx < s.items.length - 1) opLoad(s.idx + 1);
    else closeModal();
  }

  /* ---------- 효과음 (oripa-test 의 mp3 그대로) ---------- */
  function opUnlockAudio() {
    var s = oripaPeel;
    if (!s || s.audioReady) return;
    s.audioReady = true;
    ['opSlide', 'opHit', 'opFanfare', 'opPulse'].forEach(function (id) {
      var a = opEl(id);
      if (!a) return;
      try {
        a.muted = true;
        var p = a.play();
        if (p && p.then) p.then(function () { try { a.pause(); a.currentTime = 0; } catch (e) {} a.muted = false; }).catch(function () { a.muted = false; });
        else a.muted = false;
      } catch (e) { a.muted = false; }
    });
  }
  function opPlaySlide() {
    var s = oripaPeel;
    if (!s || !s.soundOn) return;
    var now = Date.now();
    if (now - (s.lastSlideAt || 0) < 260) return;
    s.lastSlideAt = now;
    var a = opEl('opSlide');
    if (!a) return;
    try { a.currentTime = 0; a.volume = 0.25; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function opStopSlide() {
    var a = opEl('opSlide');
    if (a) { try { a.pause(); a.currentTime = 0; } catch (e) {} }
    a = opEl('opPulse');
    if (a) { try { a.pause(); a.currentTime = 0; } catch (e) {} }
  }
  function opPlayPulse(vol) {
    var s = oripaPeel;
    if (!s || !s.soundOn) return;
    var a = opEl('opPulse');
    if (!a) return;
    try { a.currentTime = 0; a.volume = vol == null ? 0.5 : vol; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }
  function opPlayHit(isSuper) {
    var s = oripaPeel;
    if (!s || !s.soundOn) return;
    var a = opEl(isSuper ? 'opFanfare' : 'opHit');
    if (!a) return;
    try { a.currentTime = 0; a.muted = false; a.volume = 1; var p = a.play(); if (p && p.catch) p.catch(function () {}); } catch (e) {}
  }

  /* ---------- 폭죽 (모달 안 캔버스) ---------- */
  function opConfetti(count, superMode) {
    var s = oripaPeel;
    if (!s) return;
    var cv = opEl('opConfetti');
    if (!cv) return;
    cv.width = window.innerWidth;
    cv.height = window.innerHeight;
    var colors = superMode
      ? ['#fde047', '#f59e0b', '#ef4444', '#ec4899', '#38bdf8', '#a855f7', '#ffffff']
      : ['#c084fc', '#38bdf8', '#f472b6', '#ffffff'];
    var cx = window.innerWidth / 2, cy = window.innerHeight * 0.44;
    for (var i = 0; i < count; i++) {
      var ang = Math.random() * Math.PI * 2;
      var sp = (superMode ? 6 : 3.5) + Math.random() * (superMode ? 11 : 5);
      s.confetti.push({
        x: cx + (Math.random() - 0.5) * 40, y: cy + (Math.random() - 0.5) * 40,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - (superMode ? 5 : 2.5),
        w: (superMode ? 8 : 6) + Math.random() * 6, h: (superMode ? 5 : 4) + Math.random() * 5,
        rot: Math.random() * 360, vr: (Math.random() - 0.5) * 14,
        color: colors[Math.floor(Math.random() * colors.length)], life: 1,
        decay: superMode ? 0.008 + Math.random() * 0.006 : 0.014 + Math.random() * 0.008
      });
    }
    if (!s.raf) opTickConfetti();
  }
  function opTickConfetti() {
    var s = oripaPeel;
    if (!s) return;
    var cv = opEl('opConfetti');
    if (!cv) { s.raf = null; return; }
    var ctx = cv.getContext('2d');
    ctx.clearRect(0, 0, cv.width, cv.height);
    s.confetti = s.confetti.filter(function (p) { return p.life > 0; });
    s.confetti.forEach(function (p) {
      p.x += p.vx; p.y += p.vy; p.vy += 0.28; p.vx *= 0.985; p.rot += p.vr; p.life -= p.decay;
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot * Math.PI / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    if (s.confetti.length) s.raf = window.requestAnimationFrame(opTickConfetti);
    else { s.raf = null; ctx.clearRect(0, 0, cv.width, cv.height); }
  }

  /* =========================================================
     9. 뽑기 흐름
     ========================================================= */
  function pickTicket(n) {
    var board = getBoard(ui.boardId);
    if (!board) return;
    /* v4.6.38 — 관리자 테스트(오리파): 고른 번호를 결제·차감 없이 바로 까 본다 */
    if (isAdminTestBoard(board)) {
      var testSold = (board.opens || []).filter(function (o) { return Number(o.n) === Number(n); })[0];
      if (testSold) { showTicketInfo(n); return; }
      openOripaSingle(board, n);
      return;
    }
    if (isPreparingBoard(board)) { toast('아직 오픈 준비 중인 판이에요. 오픈 후에 뽑을 수 있습니다.', 'err'); return; }
    if (board.status !== 'open') { toast('마감된 판이에요. 더 이상 뽑을 수 없습니다.', 'err'); return; }
    if (remaining(board) === 0) { toast('이 판은 전량 소진되었어요', 'err'); return; }
    var existing = (board.opens || []).filter(function (o) { return o.n === n; })[0];
    if (existing) { showTicketInfo(n); return; }

    /* v4.0.9 — 마지막 10장 순번제: 내 차례에만 1장 뽑기 */
    var gate = queueGate(board);
    if (!gate.ok) {
      toast(gate.message, 'err');
      var qp = $('#queuePanel');
      if (qp && !qp.hidden) qp.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }

    ui.draw = { boardId: board.id, n: n, step: 'source', busy: false };
    renderDrawModal();
  }

  function renderDrawModal() {
    var d = ui.draw;
    if (!d) return;
    var board = getBoard(d.boardId);
    if (!board) return;
    var dark = d.step === 'seal' || d.step === 'promote' || (d.step === 'result' && !d.batch && isEpicGrade(d.result && d.result.grade)) || (d.step === 'spotlight' && isEpicGrade(d.result && d.result.grade));
    var html;
    if (d.step === 'source') html = d.batch ? multiSourceHTML(board, d) : drawSourceHTML(board, d);
    else if (d.step === 'drawing') html = multiProgressHTML(board, d);
    else if (d.step === 'reveal') html = multiRevealHTML(board, d);
    else if (d.step === 'spotlight') html = drawResultHTML(board, d);
    else if (d.step === 'peel') html = drawPeelHTML(board, d);
    else if (d.step === 'seal') html = drawSealHTML(board, d);
    else if (d.step === 'promote') html = drawPromoteHTML(board, d);
    else html = d.batch ? batchResultHTML(board, d) : drawResultHTML(board, d);
    openModal(html, {
      keepFocus: d.step === 'result',
      noAutofocus: d.step === 'peel' || d.step === 'seal' || d.step === 'promote' || d.step === 'drawing' || d.step === 'reveal' || d.step === 'spotlight',
      dark: dark,
      dragLock: d.step === 'peel' || d.step === 'seal',
      resetScroll: d.step === 'result' || d.step === 'spotlight' || d.step === 'seal' || d.step === 'peel' || d.step === 'promote' || d.step === 'drawing'
    });
    /* B상 · A상 · 라스트원은 결과가 터질 때 모달 전체가 흔들린다 */
    if ((d.step === 'result' || d.step === 'spotlight') && modalShell && !d.batch) {
      var hitLv = gradeLevel(d.result && d.result.grade);
      if (hitLv >= 2) {
        modalShell.style.setProperty('--quake', hitLv >= 3 ? '1.75' : '1');
        modalShell.classList.remove('is-quake');
        void modalShell.offsetWidth;
        modalShell.classList.add('is-quake');
      }
    }
    if (d.step === 'source') {
      var input = d.batch ? $('#multiCodeInput') : $('#drawCodeInput');
      if (input && ui.pendingCode) input.value = ui.pendingCode;
    } else if (d.step === 'peel') {
      bindPeel();
      paintPeek(d);
      kujiSound.refreshToggle(false);
    } else if (d.step === 'seal') {
      bindSeal();
    } else if (d.step === 'promote') {
      bindPromote(d);
    } else if (d.step === 'result' || d.step === 'spotlight') {
      /* 라스트원상 당첨 — 결과 화면이 처음 뜰 때 한 번만 축하 연출 */
      if (!d.batch) lastOneCelebrate(d);
      else if (d.results && !d.batchFwDone && d.results.some(function (rr) { return !!rr.lastOneWon; })) {
        d.batchFwDone = true;
        kjFwShow();
      }
    }
  }

  function drawSourceHTML(board, d) {
    var user = me();
    var mine = couponsFor(board);
    var price = Math.max(0, Number(board.price) || 0);
    var have = user ? Number(user.points || 0) : 0;
    var gap = Math.max(0, price - have);
    var canPoints = !!user && price > 0 && have >= price;
    var html = '<h2 class="modal-title" id="modalTitle">' + d.n + '번 뽑기</h2>' +
      '<p class="modal-sub">' + h(board.title) + ' · ' + won(board.price) + '</p>';

    if (mine.length) {
      html += '<div class="pay-option is-primary">' +
        '<div class="pay-head"><span class="pay-badge">보유 뽑기권</span><b>' + fmt(mine.length) + '장 사용 가능</b></div>' +
        '<p class="pay-desc">' + h(mine[0].boardId ? '이 판 전용 쿠폰을 먼저 사용합니다.' : '모든 판에 쓸 수 있는 쿠폰입니다.') + '</p>' +
        '<button class="btn btn-primary btn-block" data-action="draw-coupon" data-id="' + h(mine[0].id) + '">쿠폰 1장으로 뽑기</button>' +
      '</div>';
    } else if (!user) {
      html += '<div class="pay-option login-hint">' +
        '<div class="pay-head"><span class="pay-badge">회원 혜택</span><b>로그인하면 뽑기권으로 뽑기</b></div>' +
        '<p class="pay-desc">교환 코드로 받은 뽑기권이 계정에 쌓이고, 당첨 상품을 보관함에서 배송 신청할 수 있어요.</p>' +
        '<button class="btn btn-outline btn-block btn-sm" data-action="open-auth">로그인 / 회원가입</button>' +
      '</div>';
    } else {
      html += '<div class="pay-option">' +
        '<div class="pay-head"><span class="pay-badge">보유 뽑기권</span><b>0장</b></div>' +
        '<p class="pay-desc">스마트스토어에서 결제하면 <b>1분 내 휴대폰 문자</b>로 교환 코드가 자동 발송됩니다. 받은 코드를 아래에 넣으면 뽑기권이 바로 지급됩니다.</p>' +
      '</div>';
    }

    /* v4.4.6 — 포인트로 뽑기 부활: 판 1장 가격과 같은 포인트를 쓰면 바로 뽑을 수 있다.
       (모은 P는 굿즈샵에서 실물 굿즈로도 교환할 수 있다) */
    if (price > 0) {
      if (user) {
        html += '<div class="pay-option is-points' + (canPoints ? '' : ' is-off') + '">' +
          '<div class="pay-head"><span class="pay-badge is-points">굿즈 포인트</span>' +
          '<b class="pay-need">포인트로 1장 뽑기 <em>(필요: ' + fmt(price) + 'P · 보유: ' + fmt(have) + 'P)</em></b></div>' +
          '<p class="pay-desc">' + (canPoints
            ? '1장 가격과 똑같은 <b>' + fmt(price) + 'P</b>를 쓰면 바로 뽑을 수 있어요.'
            : '<b class="pay-gap">' + fmt(gap) + 'P</b> 부족해요. P상에 당첨되면 바로 쌓이고, 내 보관함에서 당첨 상품을 <b>포인트 전환</b>해도 됩니다.') + '</p>' +
          (canPoints
            ? '<button class="btn btn-gold btn-block" data-action="draw-points">포인트로 뽑기 (' + fmt(price) + 'P 사용)</button>'
            : '<button class="btn btn-outline btn-block btn-sm" data-action="go-my-points">내 보관함에서 포인트 전환하기</button>') +
        '</div>';
      } else {
        html += '<div class="pay-option is-points is-off">' +
          '<div class="pay-head"><span class="pay-badge is-points">굿즈 포인트</span>' +
          '<b class="pay-need">포인트로 1장 뽑기 <em>(필요: ' + fmt(price) + 'P · 보유: 0P)</em></b></div>' +
          '<p class="pay-desc">로그인하면 모은 포인트로도 바로 뽑을 수 있어요.</p>' +
          '<button class="btn btn-outline btn-block btn-sm" data-action="open-auth">로그인하고 포인트로 뽑기</button>' +
        '</div>';
      }
    }

    html += '<p class="pay-points-note">모은 포인트(P)는 <a class="inline-link" href="#/goods">굿즈샵</a>에서 실물 굿즈로도 교환할 수 있어요.</p>' +
      '<div class="pay-divider"><span>또는 교환 코드</span></div>' +
      '<p class="sms-line"><span aria-hidden="true">📩</span><span>결제 후 1분 내 <b>휴대폰 문자</b>로 온 교환 코드(<b>KJ-XXXX-XXXX</b>, 발신 <b>010-8383-9273</b>·<b>[쿠지킹]</b>)를 넣어 주세요.</span></p>' +
      '<form class="code-form" data-form="draw-code" novalidate>' +
      '<label class="sr-only" for="drawCodeInput">교환 코드</label>' +
      '<input id="drawCodeInput" class="code-input" name="code" type="text" inputmode="text" autocomplete="off" spellcheck="false" maxlength="24" placeholder="KJ-XXXX-XXXX">' +
      '<p class="field-error" data-role="code-error" role="alert"></p>' +
      '<button class="btn ' + (mine.length ? 'btn-outline' : 'btn-primary') + '" type="submit">코드 확인</button>' +
    '</form>' +
    '<p class="result-meta">교환 코드는 코드에 담긴 장수만큼 뽑기권으로 들어와요. 1장 코드는 이 자리에서 바로 개봉됩니다.</p>' +
    '<p class="result-meta">한 번 개봉한 번호는 되돌릴 수 없어요.</p>';

    return html;
  }

  /* ---------- 무작위 연뽑: 결제 수단 선택 ---------- */
  function multiSourceHTML(board, d) {
    var ms = multiState(board);
    var n = d.count;
    var need = ms.price * n;
    var canCoupon = ms.mine.length >= n;
    var canPoints = ms.price > 0 && ms.have >= need;
    var sweep = !!d.sweep;
    var html = '<h2 class="modal-title" id="modalTitle">' + (sweep ? '남은 ' + n + '장 통털이' : '무작위 ' + n + '회 연속뽑기') + '</h2>' +
      '<p class="modal-sub">' + h(board.title) + (sweep ? ' · 라스트원상 포함' : ' · 1장 ' + won(ms.price) + ' · <b>' + n + '장 ' + won(need) + '</b>') + '</p>' +
      (sweep
        ? '<div class="md-how is-sweep"><span class="md-how-dice" aria-hidden="true">🔥</span>' +
            '<p>이 판에 남은 <b>' + fmt(ms.left) + '장</b>을 한 번에 뽑아요. 마지막 1장이면 <b>라스트원상</b>까지 함께 들어옵니다. 뽑은 티켓은 카드를 하나씩 눌러 개봉해요.</p></div>'
        : '<div class="md-how"><span class="md-how-dice" aria-hidden="true">🎲</span>' +
            '<p>남은 번호 <b>' + fmt(ms.left) + '장</b> 중 무작위로 <b>' + n + '개</b> 번호를 골라 봉인된 티켓으로 도착시켜요. 카드를 하나씩 누르면 그 자리에서 개봉됩니다.</p></div>');

    /* 카드결제 바로 뽑기 (v4.5.52 — 부족한 장수만큼 카드결제 후 즉시 뽑기) */
    var lackCard = Math.max(0, n - ms.mine.length);
    var cardTotal = ms.price * (ms.user ? lackCard : n);
    if (ms.price > 0 && (!ms.user || lackCard > 0)) {
      html += '<div class="pay-option' + (!canCoupon ? ' is-primary' : '') + '">' +
        '<div class="pay-head"><span class="pay-badge">카드결제</span><b>' + (ms.user ? fmt(lackCard) + '장 결제 후 바로 뽑기' : fmt(n) + '장 카드결제') + '</b></div>' +
        '<p class="pay-desc">' + (ms.user
          ? (ms.mine.length > 0
            ? '보유 뽑기권 <b>' + fmt(ms.mine.length) + '장</b>에 부족한 <b>' + fmt(lackCard) + '장(' + won(cardTotal) + ')</b>만 카드로 결제하면 즉시 ' + fmt(n) + '장 뽑기가 시작됩니다.'
            : '<b>' + fmt(n) + '장(' + won(cardTotal) + ')</b>을 카드로 결제하면 기다릴 필요 없이 바로 뽑기가 시작됩니다.')
          : '로그인 후 카드로 결제하면 기다리지 않고 바로 ' + fmt(n) + '장 뽑기가 시작됩니다.') + '</p>' +
        (ms.user
          ? '<button class="btn btn-primary btn-block" data-action="multi-card"' + (payUi.busy ? ' disabled' : '') + '>' + (payUi.busy ? '결제 진행 중…' : '카드로 ' + fmt(lackCard) + '장 결제 후 바로 뽑기 (' + won(cardTotal) + ')') + '</button>'
          : '<button class="btn btn-primary btn-block" data-action="open-auth">로그인하고 카드로 바로 뽑기 (' + won(cardTotal) + ')</button>') +
      '</div>';
    }

    /* 보유 뽑기권 */
    html += '<div class="pay-option' + (canCoupon ? ' is-primary' : '') + '">' +
      '<div class="pay-head"><span class="pay-badge">보유 뽑기권</span><b>' + fmt(ms.mine.length) + '장 보유</b></div>' +
      '<p class="pay-desc">' + (canCoupon
        ? '이 판에 쓸 수 있는 뽑기권 <b>' + n + '장</b>을 차례로 사용합니다.'
        : '<b class="pay-gap">' + fmt(Math.max(0, n - ms.mine.length)) + '장</b> 부족해요. (필요 ' + n + '장 · 보유 ' + fmt(ms.mine.length) + '장)') + '</p>' +
      (canCoupon
        ? '<button class="btn btn-primary btn-block" data-action="multi-coupon">쿠폰 ' + n + '장으로 뽑기</button>'
        : '<button class="btn btn-outline btn-block btn-sm" data-action="open-code-modal">교환 코드 입력</button>') +
    '</div>';

    /* v4.4.6 — 포인트로 뽑기 부활: 연뽑도 1장 가격 × 장수만큼 포인트로 바로 뽑는다 */
    if (ms.price > 0) {
      html += '<div class="pay-option is-points' + (canPoints ? '' : ' is-off') + '">' +
        '<div class="pay-head"><span class="pay-badge is-points">굿즈 포인트</span>' +
        '<b class="pay-need">포인트로 ' + n + '장 뽑기 <em>(필요: ' + fmt(need) + 'P · 보유: ' + fmt(ms.have) + 'P)</em></b></div>' +
        '<p class="pay-desc">' + (canPoints
          ? '<b>' + n + '장</b>을 뽑으면 <b>' + fmt(need) + 'P</b>가 차감됩니다. (1장 ' + fmt(ms.price) + 'P × ' + n + ')'
          : '<b class="pay-gap">' + fmt(Math.max(0, need - ms.have)) + 'P</b> 부족해요. 내 보관함에서 당첨 상품을 포인트로 전환하거나 장수를 줄여 주세요.') + '</p>' +
        (ms.user
          ? (canPoints
            ? '<button class="btn btn-gold btn-block" data-action="multi-points">포인트로 ' + n + '장 뽑기 (' + fmt(need) + 'P)</button>'
            : '<button class="btn btn-outline btn-block btn-sm" data-action="go-my-points">내 보관함에서 포인트 전환하기</button>')
          : '<button class="btn btn-outline btn-block btn-sm" data-action="open-auth">로그인하고 포인트로 뽑기</button>') +
      '</div>';
    }

    /* 통털이 — 뽑기권·포인트가 모자라면 부족한 장수를 알리고 바로 스마트스토어 구매로 이어 준다 */
    if (sweep && !canCoupon && !canPoints) {
      var lack = Math.max(0, n - ms.mine.length);
      var lackPts = Math.max(0, need - ms.have);
      html += '<div class="pay-option is-short">' +
        '<div class="pay-head"><span class="pay-badge">모자라요</span><b>' + (!ms.user ? '로그인이 필요해요' : '뽑기권 ' + fmt(lack) + '장 부족') + '</b></div>' +
        '<p class="pay-desc">' + (ms.user
          ? '통털이에는 뽑기권 <b>' + fmt(n) + '장</b>이 필요해요. 지금 <b>' + fmt(ms.mine.length) + '장</b> 보유, 포인트는 <b>' + fmt(lackPts) + 'P</b> 모자라요. (1장 ' + won(ms.price) + ' × ' + fmt(n) + '장 = ' + won(need) + ')'
          : '로그인하면 보유 뽑기권과 포인트로 바로 통털이를 할 수 있어요.') + '</p>' +
        (!ms.user ? '<button class="btn btn-outline btn-block btn-sm" data-action="open-auth">로그인 / 회원가입</button>' : '') +
        '<a class="btn btn-primary btn-block" href="' + h(storeUrlFor(board)) + '" target="_blank" rel="noopener noreferrer">스마트스토어에서 ' + (ms.user ? fmt(lack) + '장 구매' : '뽑기권 구매') + '</a>' +
        '<p class="pay-desc">결제하면 문자로 받은 교환 코드를 아래에 넣어 주세요. 뽑기권이 들어오면 그대로 통털이를 누르면 됩니다.</p>' +
      '</div>';
    }

    html += '<p class="pay-points-note">포인트(P)는 <a class="inline-link" href="#/goods">굿즈샵</a>에서 실물 굿즈로도 교환할 수 있어요.</p>' +
      '<div class="pay-divider"><span>또는 교환 코드</span></div>' +
      '<p class="sms-line"><span aria-hidden="true">📩</span><span>결제 후 1분 내 <b>휴대폰 문자</b>로 온 교환 코드(<b>KJ-XXXX-XXXX</b>)를 넣으면 장수만큼 뽑기권이 들어와요.</span></p>' +
      '<form class="code-form" data-form="multi-code" novalidate>' +
        '<label class="sr-only" for="multiCodeInput">교환 코드</label>' +
        '<input id="multiCodeInput" class="code-input" name="code" type="text" inputmode="text" autocomplete="off" spellcheck="false" maxlength="24" placeholder="KJ-XXXX-XXXX">' +
        '<p class="field-error" data-role="code-error" role="alert"></p>' +
        '<button class="btn btn-outline" type="submit">코드로 ' + n + '장 뽑기</button>' +
      '</form>' +
      '<p class="md-code-note">여러 장 코드를 넣으면 <b>그 장수만큼 뽑기권</b>이 한 번에 들어와요. 뽑기권이 들어오면 위의 <b>뽑기권 버튼</b>으로 뽑아 주세요. (1장 코드는 1장씩 뽑기에서 써 주세요)</p>' +
      '<p class="result-meta">한 번 개봉한 번호는 되돌릴 수 없어요. 뽑을 번호는 무작위로 정해지며 뽑기 직전에 확정됩니다.</p>';

    return html;
  }

  /* ---------- 무작위 연뽑: 한 장씩 뽑는 진행 화면 ---------- */
  /* 진행 중에는 등급·상품명·이미지를 절대 노출하지 않는다.
     결과는 봉인된 티켓 그리드에서 직접 개봉할 때만 공개한다 (스포일러 방지). */
  function multiProgressRows(d) {
    var rows = '';
    for (var i = 0; i < d.count; i++) {
      var r = d.results[i];
      var no = d.numbers[i];
      if (r) {
        rows += '<li class="mdp-row is-done">' +
          '<span class="mdp-no">#' + pad2(r.n) + '</span>' +
          '<span class="mdp-label">티켓 확보 완료 ✓</span>' +
        '</li>';
      } else if (i === d.results.length && !d.error) {
        rows += '<li class="mdp-row is-now">' +
          '<span class="mdp-no">#' + pad2(no) + '</span>' +
          '<span class="mdp-spin" aria-hidden="true">🎲</span>' +
          '<span class="mdp-wait">티켓 확보 중…</span>' +
        '</li>';
      } else {
        rows += '<li class="mdp-row is-wait">' +
          '<span class="mdp-no">#' + pad2(no) + '</span>' +
          '<span class="mdp-wait">대기</span>' +
        '</li>';
      }
    }
    return rows;
  }

  function multiProgressHTML(board, d) {
    var pct = d.count ? Math.round(d.results.length / d.count * 100) : 0;
    return '<div class="mdp-stage">' +
      '<p class="mdp-kicker">' + h(batchKickerText(d, d.count)) + '</p>' +
      '<h2 class="modal-title" id="modalTitle" style="padding-right:0">번호를 뽑고 있어요</h2>' +
      '<p class="modal-sub">남은 번호 중 무작위로 고른 번호를 봉인된 채로 모읍니다. 등급과 상품은 카드를 열 때 공개돼요.</p>' +
      '<div class="mdp-bar" aria-hidden="true"><i id="mdpBarFill" style="width:' + pct + '%"></i></div>' +
      '<p class="mdp-count"><b id="mdpDone">' + d.results.length + '</b> / ' + d.count + '장</p>' +
      '<ul class="mdp-list" id="mdpList">' + multiProgressRows(d) + '</ul>' +
      (d.error ? '<p class="mdp-err" id="mdpErr">' + h(d.error) + '</p>' : '') +
    '</div>';
  }

  /* 진행 화면은 모달을 다시 그리지 않고 목록만 갱신한다 (스크롤·초점이 튀지 않게) */
  function updateMultiProgress() {
    var d = ui.draw;
    if (!d || d.step !== 'drawing') return;
    var list = $('#mdpList');
    if (list) list.innerHTML = multiProgressRows(d);
    var done = $('#mdpDone');
    if (done) done.textContent = String(d.results.length);
    var bar = $('#mdpBarFill');
    if (bar) bar.style.width = Math.round(d.results.length / Math.max(1, d.count) * 100) + '%';
    if (d.error) {
      var err = $('#mdpErr');
      if (err) err.textContent = d.error;
      else if (list) list.insertAdjacentHTML('afterend', '<p class="mdp-err" id="mdpErr">' + h(d.error) + '</p>');
    }
  }

  /* ---------- 무작위 연뽑: 봉인 티켓 그리드 (한 장씩 직접 개봉) ----------
     뽑기가 끝나면 결과를 바로 보여 주지 않고 N장의 '봉인 티켓'으로 깔아 둔다.
     한 장을 누르면 그 카드만 샤악! 하고 뒤집혀 등급·상품이 공개되고,
     C상 이상이면 C→B→A 승격 연출을 한 번 보여 준 뒤 그 카드로 돌아온다. */
  function mrGradeText(g) {
    return gradeName(g) || '당첨';
  }
  /* v4.4.46 — 통털이는 '남은 N장'으로, 일반 연뽑은 '무작위 N회 연속뽑기'로 표기 */
  function batchKickerText(d, count) {
    return (d && d.sweep) ? ('통털이 · 남은 ' + count + '장') : ('MULTI DRAW · 무작위 ' + count + '회 연속뽑기');
  }
  function mrGradeKey(g) {
    return pubGrade(g) === 'LAST' ? 'last' : pubGrade(g).toLowerCase();
  }
  function mrBc(g) {
    var k = mrGradeKey(g);
    return k === 'last' ? 'var(--gold)' : 'var(--grade-' + k + ')';
  }
  function multiRevealOpened(d) {
    var rs = d.results || [], k = 0;
    for (var i = 0; i < rs.length; i++) if (d.revealed && d.revealed[i]) k++;
    return k;
  }

  /* 카드 앞면 = 봉인(#번호 · ? · 띠링!) / 뒷면 = 공개면(등급 배지 · 상품명) */
  function multiRevealFace(board, r) {
    var t = tierOf(board, r.grade) || {};
    var label = r.tierLabel || t.label || '';
    var g = String(r.grade || '').toUpperCase();
    return '<span class="mrv-face mrv-back" style="--bc:' + mrBc(r.grade) + '">' +
      '<span class="mrv-bn">#' + r.n + '</span>' +
      '<b class="mrv-bg">' + h(g === 'LAST' ? 'L' : gradeLetter(g)) + '<i>' + (g === 'LAST' ? 'LAST' : '상') + '</i></b>' +
      '<span class="mrv-bp">' + h(label) + '</span>' +
    '</span>';
  }

  function multiRevealSummaryHTML(board, d) {
    var rs = d.results || [];
    var phys = rs.filter(function (r) { return !isPointPrize(r); });
    var pts = rs.filter(isPointPrize).reduce(function (s, r) { return s + (Number(r.points) || 0); }, 0);
    var lastWin = rs.filter(function (r) { return r.isLast; })[0];
    var list = phys.slice().sort(function (a, b) { return gradeLevel(b.grade) - gradeLevel(a.grade); }).map(function (r) {
      var t = tierOf(board, r.grade) || {};
      var img = r.tierImage || t.image || '';
      return '<li><span class="mrv-sthumb" style="--bc:' + mrBc(r.grade) + '">' +
          (img ? '<img src="' + h(coverSrc(img)) + '" alt="" loading="lazy">' : '<b>' + h(String(r.grade).toUpperCase() === 'LAST' ? 'L' : gradeLetter(r.grade)) + '</b>') +
        '</span>' +
        '<span class="mrv-sp" style="--bc:' + mrBc(r.grade) + '">' + h(mrGradeText(r.grade)) + '</span>' +
        '<span class="mrv-sl">' + h(r.tierLabel || t.label || '') + '</span>' +
        '<span class="mrv-sn2">#' + r.n + '</span></li>';
    }).join('');
    return '<div class="mrv-sum">' +
      '<p class="mrv-sum-title">🎉 ' + rs.length + '장 모두 개봉 완료!</p>' +
      '<div class="mrv-sum-nums">' +
        '<span>실물 <b>' + phys.length + '</b>개</span>' +
        (pts > 0 ? '<span>총 적립 <b>+' + fmt(pts) + 'P</b></span>' : '') +
        (lastWin ? '<span>👑 라스트원</span>' : '') +
      '</div>' +
      (list ? '<ul class="mrv-sum-list">' + list + '</ul>' : '') +
      '<p class="mrv-sum-note">' + (me()
        ? '당첨 상품은 내 보관함에 담겼어요. 배송 신청은 내 보관함에서 할 수 있어요.'
        : '로그인하면 당첨 상품이 보관함에 담기고 배송 신청까지 됩니다.') + '</p>' +
    '</div>';
  }

  /* 방금 연 티켓을 상품 사진·이름과 함께 보여 주는 띠 (스몰 카드에서도 당첨 상품이 바로 보이게) */
  function multiRevealLastHTML(board, d) {
    var idx = d.lastOpenIdx;
    var r = (idx != null && idx >= 0) ? (d.results || [])[idx] : null;
    if (!r || !(d.revealed && d.revealed[idx])) return '';
    var t = tierOf(board, r.grade) || {};
    var label = r.tierLabel || t.label || '';
    var img = r.tierImage || t.image || '';
    var point = isPointPrize(r);
    return '<div class="mrv-last" style="--bc:' + mrBc(r.grade) + '">' +
      (point || !img
        ? '<span class="mrv-last-thumb is-txt"><b>' + h(String(r.grade).toUpperCase() === 'LAST' ? 'L' : r.grade) + '</b></span>'
        : '<span class="mrv-last-thumb"><img src="' + h(coverSrc(img)) + '" alt="' + h(label) + '" loading="lazy" decoding="async"></span>') +
      '<span class="mrv-last-body">' +
        '<span class="mrv-last-top">방금 개봉 · #' + r.n + ' · <b>' + h(mrGradeText(r.grade)) + '</b></span>' +
        '<span class="mrv-last-name">' + h(point ? ('굿즈 포인트 +' + fmt(Number(r.points) || 0) + 'P') : label) + '</span>' +
      '</span>' +
    '</div>';
  }

  function multiRevealHTML(board, d) {
    var rs = d.results || [];
    var total = d.count || rs.length;
    var opened = multiRevealOpened(d);
    var allOpen = rs.length > 0 && opened >= rs.length;
    var missing = Math.max(0, total - rs.length);
    var cards = '';
    for (var i = 0; i < rs.length; i++) {
      var r = rs[i];
      var isOpen = !!(d.revealed && d.revealed[i]);
      var delay = (d.revealDelay && d.revealDelay[i]) || 0;
      var cls = 'mrv-card' + (isOpen ? ' is-open' : '') +
        (isOpen && gradeLevel(r.grade) >= 1 ? ' is-epic' : '') +
        (d.glowIdx === i ? ' is-glow' : '') +
        (delay ? ' is-stagger' : '');
      cards += '<button type="button" class="' + cls + '" data-action="reveal-card" data-idx="' + i + '"' +
        ' aria-label="' + (isOpen ? (r.n + '번 ' + mrGradeText(r.grade) + ' · ' + h(r.tierLabel || '')) : (r.n + '번 티켓 개봉')) + '"' +
        (delay ? ' style="--md:' + delay + 'ms"' : '') + '>' +
        '<span class="mrv-flip">' +
          '<span class="mrv-face mrv-front">' +
            '<span class="mrv-sn">#' + pad2(r.n) + '</span>' +
            '<span class="mrv-q">?</span>' +
            '<span class="mrv-tap">띠링!</span>' +
          '</span>' +
          (isOpen ? multiRevealFace(board, r) : '<span class="mrv-face mrv-back"></span>') +
        '</span>' +
        '<span class="mrv-shazam" aria-hidden="true">샤악!</span>' +
      '</button>';
    }
    return '<div class="mrv-stage">' +
      '<p class="mdp-kicker">' + h(batchKickerText(d, total)) + '</p>' +
      '<h2 class="modal-title" id="modalTitle">티켓 ' + rs.length + '장이 도착했어요</h2>' +
      '<p class="modal-sub">' + (allOpen
        ? '모두 개봉했어요. 아래에서 결과를 확인하세요.'
        : '카드를 하나씩 눌러 개봉하세요. 찢는 순간 등급과 상품이 공개됩니다.') + '</p>' +
      '<div class="mrv-top">' +
        '<span class="mrv-prog"><b id="mrvOpened">' + opened + '</b> / ' + rs.length + '장 개봉</span>' +
        '<button class="btn btn-gold btn-sm mrv-all" type="button" data-action="reveal-all"' + (allOpen ? ' disabled' : '') + '>✨ 한꺼번에 모두 열기</button>' +
      '</div>' +
      '<div class="mdp-bar" aria-hidden="true"><i id="mdpBarFill" style="width:' + Math.round(opened / Math.max(1, rs.length) * 100) + '%"></i></div>' +
      multiRevealLastHTML(board, d) +
      '<div class="mrv-grid" id="mrvGrid">' + cards + '</div>' +
      (allOpen ? multiRevealSummaryHTML(board, d) : '') +
      (missing ? '<p class="batch-warn">⚠ ' + missing + '장은 다른 분이 먼저 뽑아 진행하지 못했어요.</p>' : '') +
      (d.error ? '<p class="mdp-err">' + h(d.error) + '</p>' : '') +
      '<div class="modal-actions">' +
        '<button class="btn btn-outline" type="button" data-action="reveal-summary">결과 요약 보기</button>' +
        '<button class="btn btn-dark" type="button" data-action="close-modal">확인</button>' +
      '</div>' +
    '</div>';
  }

  /* 방금 연 티켓 띠를 다시 그린다 (전체 리렌더 없이) */
  function refreshLastStrip(board, d) {
    var html = multiRevealLastHTML(board, d);
    var cur = document.querySelector('.mrv-last');
    if (cur) { cur.outerHTML = html || '<div class="mrv-last" hidden></div>'; return; }
    if (!html) return;
    var bar = document.querySelector('#mdpBarFill');
    var host = bar ? bar.closest('.mdp-bar') : null;
    if (host) host.insertAdjacentHTML('afterend', html);
  }

  function refreshRevealHud(d) {
    var total = (d.results || []).length;
    var opened = multiRevealOpened(d);
    var cnt = $('#mrvOpened');
    if (cnt) cnt.textContent = String(opened);
    var bar = $('#mdpBarFill');
    if (bar) bar.style.width = Math.round(opened / Math.max(1, total) * 100) + '%';
    return total > 0 && opened >= total;
  }

  /* 한 장 개봉 — D~P상은 그 자리에서 뒤집기, C상 이상은 클라이맥스 연출로 */
  function openRevealCard(idx) {
    var d = ui.draw;
    if (!d || d.step !== 'reveal' || !d.batch) return;
    if (!d.revealed) d.revealed = {};
    if (d.revealed[idx]) return;
    var board = getBoard(d.boardId);
    var r = (d.results || [])[idx];
    if (!board || !r) return;
    kujiSound.unlock();
    if (isSealGrade(r.grade)) { startCardPromotion(idx); return; }

    var card = document.querySelector('.mrv-card[data-idx="' + idx + '"]');
    var back = card ? card.querySelector('.mrv-back') : null;
    d.revealed[idx] = true;
    d.lastOpenIdx = idx;
    applyDrawOpenLocally(board, r.n, r);   /* v4.3.0 — 이 카드를 깐 지금 반영 (배경 새로고침은 전부 깐 뒤에) */
    if (back) back.outerHTML = multiRevealFace(board, r);
    if (card) {
      void card.offsetWidth;          /* 초기 스타일을 먼저 계산해야 샤악 개봉 전환이 돈다 */
      card.classList.add('is-open', 'is-fresh');
    }
    kujiSound.snap(gradeLevel(r.grade));   /* 개봉 터짐 — 등급이 높을수록 묵직하게 */
    refreshLastStrip(board, d);
    if (refreshRevealHud(d)) {
      setTimeout(function () {
        if (ui.draw === d && d.step === 'reveal') renderDrawModal();
        scheduleBackgroundRefresh(700);   /* v4.3.0 — 전부 깐 뒤에야 배경을 새로고침 */
      }, 640);
    }
  }

  /* 상위상 카드 — 봉인이 스스로 빛나다가 승격 연출로 넘어간다 (등급은 연출 끝에 공개) */
  function startCardPromotion(idx) {
    var d = ui.draw;
    if (!d || d.step !== 'reveal' || !d.batch || d.charging) return;
    var r = (d.results || [])[idx];
    if (!r) return;
    d.charging = true;
    d.promoIdx = idx;
    d.promoReturn = 'reveal';
    d.result = r;
    d.best = r;
    d.n = r.n;
    var card = document.querySelector('.mrv-card[data-idx="' + idx + '"]');
    if (card) card.classList.add('is-charging');
    kujiSound.sealCharge();
    setTimeout(function () {
      d.charging = false;
      if (!ui.draw || ui.draw !== d || d.step !== 'reveal') return;
      d.step = 'promote';
      d.revealing = false;
      d.promoStarted = false;
      d.promoSkip = false;
      renderDrawModal();
    }, 620);
  }

  /* 한꺼번에 모두 열기 — 남은 티켓을 연달아 열고, 상위상은 마지막에 클라이맥스로 */
  async function revealAllCards() {
    var d = ui.draw;
    if (!d || d.step !== 'reveal' || !d.batch || d.charging) return;
    if (!d.revealed) d.revealed = {};
    var rs = d.results || [];
    var pending = [];
    for (var i = 0; i < rs.length; i++) if (!d.revealed[i]) pending.push(i);
    if (!pending.length) return;
    var bestIdx = -1;
    pending.forEach(function (i) {
      if (!isSealGrade(rs[i].grade)) return;
      if (bestIdx < 0 || gradeLevel(rs[i].grade) > gradeLevel(rs[bestIdx].grade)) bestIdx = i;
    });
    d.revealDelay = {};
    var k = 0;
    var rb = getBoard(d.boardId);
    pending.forEach(function (i) {
      if (i === bestIdx) return;
      d.revealed[i] = true;
      d.lastOpenIdx = i;
      if (rb) applyDrawOpenLocally(rb, rs[i].n, rs[i]);   /* v4.3.0 — 편 뒤집는 순간 반영 */
      d.revealDelay[i] = Math.min(560, k * 55);
      k++;
    });
    if (bestIdx >= 0 && k === 0) d.lastOpenIdx = null;
    kujiSound.unlock();
    kujiSound.snap(0);
    renderDrawModal();
    d.revealDelay = null;
    if (bestIdx < 0) return;
    await waitMs(Math.min(720, 220 + k * 55));
    if (!ui.draw || ui.draw !== d || d.step !== 'reveal') return;
    startCardPromotion(bestIdx);
  }

  /* ---------- 무작위 연뽑: 결과 요약 ---------- */
  function batchResultHTML(board, d) {
    var rows = (d.results || []).slice();
    var physical = rows.filter(function (r) { return !isPointPrize(r); });
    var pointRows = rows.filter(isPointPrize);
    var ptsTotal = pointRows.reduce(function (s, r) { return s + (Number(r.points) || 0); }, 0);
    var lastWin = rows.filter(function (r) { return r.lastOneWon || r.isLast || String(r.grade || '').toUpperCase() === 'LAST'; })[0];
    /* 라스트원 보너스 행은 뽑은 장수에서 뺐다 (N연뽑 = N장) */
    var picked = rows.filter(function (r) { return String(r.grade || '').toUpperCase() !== 'LAST'; });
    var missing = Math.max(0, (d.count || picked.length) - picked.length);
    var pay = d.pay || {};
    var payLabel = pay.usePoints ? ('굿즈 포인트 ' + fmt((Number(board.price) || 0) * picked.length) + 'P')
      : (pay.code ? '교환 코드' : ('뽑기권 ' + picked.length + '장'));

    /* 최고 등급 실물 */
    var bestPhys = physical[0] || null;
    physical.forEach(function (r) { if (gradeLevel(r.grade) > gradeLevel(bestPhys.grade)) bestPhys = r; });
    var bestLv = bestPhys ? gradeLevel(bestPhys.grade) : 0;
    var heroImg = bestPhys ? (bestPhys.tierImage || (tierOf(board, bestPhys.grade) || {}).image ||
      (String(bestPhys.grade).toUpperCase() === 'LAST' ? (board.lastOneImage || '') : '')) : '';
    var heroLabel = bestPhys ? (bestPhys.tierLabel || (tierOf(board, bestPhys.grade) || {}).label ||
      (String(bestPhys.grade).toUpperCase() === 'LAST' ? (board.lastOneLabel || '라스트원상') : '')) : '';
    var heroGrade = bestPhys ? (String(bestPhys.grade).toUpperCase() === 'LAST' ? '라스트원' : gradeName(bestPhys.grade)) : '';

    var cards = rows.map(function (r, i) {
      var g = String(r.grade || '').toUpperCase();
      var gk = g === 'LAST' ? 'last' : pubGrade(g).toLowerCase();
      return '<li class="bcard grade-' + h(gk) + '" style="--i:' + i + '">' +
        '<span class="bcard-n">' + (g === 'LAST' ? '라스트원' : '#' + r.n) + '</span>' +
        '<span class="bcard-g">' + h(g === 'LAST' ? 'LAST' : gradeName(r.grade)) + '</span>' +
        (Number(r.points) > 0 ? '<span class="bcard-p">+' + fmt(r.points) + 'P</span>' : '') +
      '</li>';
    }).join('');

    var others = physical.filter(function (r) { return r !== bestPhys; });
    var otherHTML = others.length
      ? '<ul class="batch-prizes">' + others.map(function (r) {
          var g = String(r.grade || '').toUpperCase();
          var t = tierOf(board, r.grade) || {};
          var img = r.tierImage || t.image || '';
          return '<li class="bp-row">' +
            (img ? '<span class="bp-thumb"><img src="' + h(coverSrc(img)) + '" alt="" loading="lazy" decoding="async"></span>' : '<span class="bp-thumb is-empty">' + h(gradeLetter(r.grade)) + '</span>') +
            '<span class="bp-body"><b>' + h(g === 'LAST' ? '라스트원' : gradeName(r.grade)) + '</b><span>' + h(r.tierLabel || t.label || '') + '</span></span>' +
            '<span class="bp-n">' + (g === 'LAST' ? '보너스' : '#' + r.n) + '</span>' +
          '</li>';
        }).join('') + '</ul>'
      : '';

    var hero = bestPhys
      ? '<div class="batch-best' + (bestLv >= 1 ? ' is-epic lv' + bestLv : '') + ' grade-' + h(String(bestPhys.grade || '').toLowerCase()) + '">' +
          '<span class="bb-tag">' + (bestLv >= 1 ? '최고 등급' : '최고 상품') + '</span>' +
          '<span class="bb-media">' +
            (heroImg ? '<img src="' + h(heroImg) + '" alt="' + h(heroLabel) + '">' : '<b>' + h(String(bestPhys.grade).toUpperCase() === 'LAST' ? 'L' : bestPhys.grade) + '</b>') +
          '</span>' +
          '<span class="bb-body">' +
            '<b class="bb-grade">' + h(heroGrade) + '</b>' +
            '<span class="bb-label">' + h(heroLabel) + '</span>' +
            '<span class="bb-hold">' + (me() ? '내 보관함에 담겼어요' : '로그인하면 보관함에 담기고 배송 신청까지 됩니다') + '</span>' +
          '</span>' +
        '</div>'
      : '';

    var ptsBox = ptsTotal > 0
      ? '<div class="batch-pts">' +
          '<span class="bp-badge">P상 ' + fmt(pointRows.length) + '장</span>' +
          '<b>+' + fmt(ptsTotal) + 'P</b><span class="bp-sub">적립됐어요</span>' +
        '</div>'
      : '';

    return '<div class="batch-wrap">' +
      '<p class="batch-kicker">' + h(batchKickerText(d, (d.count || rows.length))) + '</p>' +
      '<h2 class="batch-title" id="modalTitle">' + (picked.length > 1 ? picked.length + '장 뽑기 완료!' : '1장 뽑기 완료!') + '</h2>' +
      '<p class="batch-sub">' + h(board.title) + ' · ' + h(payLabel) + ' 사용</p>' +
      hero + otherHTML + ptsBox +
      (lastWin ? lastOneBannerHTML(lastWin, board, { big: true }) : '') +
      '<div class="batch-all"><span class="batch-all-head">뽑은 번호 ' + picked.length + '장' + (lastWin ? ' + 라스트원상' : '') + '</span>' +
        '<ul class="batch-cards">' + cards + '</ul></div>' +
      (missing ? '<p class="batch-warn">⚠ ' + missing + '장은 다른 분이 먼저 뽑아 진행하지 못했어요. 이미 뽑힌 ' + rows.length + '장의 결과는 그대로 보관함에 담겼습니다.</p>' : '') +
      '<p class="remaining-line">남은 번호 <b>' + fmt(remaining(board)) + '</b>장' + (remaining(board) === 0 ? ' · 이 판은 전량 소진되었습니다' : '') + '</p>' +
      '<div class="modal-actions">' +
        '<button class="btn btn-share" type="button" data-action="save-result-card">📸 결과 이미지 저장</button>' +
        (me() && physical.length ? '<button class="btn btn-outline" data-action="go-my">내 보관함 보기</button>' : '') +
        '<button class="btn btn-dark" data-action="close-modal">확인</button>' +
      '</div>' +
    '</div>';
  }

  /* =========================================================
     v4.4.50 — 결과 자랑샷 카드 (1080×1080 PNG)
     연뽑·통털이 결과를 인스타·카톡에 그대로 올릴 수 있는 1:1 카드로 그린다.
     · 전설의쿠지샵 레퍼런스의 정보 구조(브랜드/판 배지 · N장 뽑기 결과 · 등급 칩 ·
       BEST PRIZE 히어로 + 나머지 그리드 · 닉네임/날짜 · 사이트 배지)를 따른다.
     · 색은 쿠지킹 시그니처(크림·아이보리 바탕 + 골드 오라 + 코랄 레드/차콜)로 칠한다.
     · 등급 이미지 왼쪽 위에는 등급 배지가 이미 박혀 있어 겹치지 않게,
       등급 배지는 정보 줄에, BEST PRIZE·수량 배지는 오른쪽 위에 둔다.
     ========================================================= */
  var SC_SIZE = 1080;
  var SC_COL = {
    bg0: '#FFFAEE', bg1: '#FFF3D8', bg2: '#FBE6BE',
    card: '#FFFDF8', ink: '#241A12', inkSoft: '#4A3A22',
    coral: '#ef3b2d', gold: '#f5b800', goldLine: '#E7C983',
    line: '#EEDCB8', muted: '#8B7A66', cream: '#FFF3D2', mint: '#12A98C'
  };
  var SC_FONT_DISPLAY = '"Black Han Sans","Pretendard Variable",Pretendard,system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  var SC_FONT_BODY = '"Pretendard Variable",Pretendard,system-ui,-apple-system,"Apple SD Gothic Neo","Malgun Gothic","Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
  var SC_GRADE_COLOR = {
    A: '#ef3b2d', B: '#ff7a1a', C: '#2563EB', D: '#12a87a', E: '#8b7a66',
    F: '#3d7bfd', G: '#a855f7', H: '#0f766e', I: '#db2777', J: '#0284c7',
    K: '#7c3aed', L: '#b45309', P: '#12a98c', LAST: '#241A12'
  };
  var SC_GRADE_ORDER = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'P'];

  function scGradeText(g) {
    var k = pubGrade(g);
    return k === 'LAST' ? '라스트원' : (k ? k + '상' : '');
  }
  var SC_GRADE_PALETTE = ['#ef3b2d', '#ff7a1a', '#f2b400', '#12a87a', '#3d7bfd', '#a855f7', '#0f766e', '#db2777', '#0284c7', '#7c3aed', '#b45309', '#8b7a66'];
  function scGradeColor(g) {
    var k = pubGrade(g);
    if (SC_GRADE_COLOR[k]) return SC_GRADE_COLOR[k];
    /* M~AB 처럼 이름이 긴 등급도 겹치지 않는 색을 받게 (글자 코드 기반) */
    var n = 0;
    for (var i = 0; i < k.length; i++) n = (n * 31 + k.charCodeAt(i)) % 9973;
    return SC_GRADE_PALETTE[n % SC_GRADE_PALETTE.length];
  }
  function scDateText(d) {
    var y = d.getFullYear();
    var m = ('0' + (d.getMonth() + 1)).slice(-2);
    var dd = ('0' + d.getDate()).slice(-2);
    return y + '.' + m + '.' + dd;
  }
  function scRng(seed) {
    var s = (seed >>> 0) || 1;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function scSetFont(ctx, weight, px, display) {
    ctx.font = weight + ' ' + Math.round(px) + 'px ' + (display ? SC_FONT_DISPLAY : SC_FONT_BODY);
  }
  function scRound(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }
  function scRoundTop(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h));
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  }
  function scShadow(ctx, on, color, blur, oy) {
    if (!on) {
      ctx.shadowColor = 'rgba(0,0,0,0)'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.shadowOffsetX = 0;
      return;
    }
    ctx.shadowColor = color || 'rgba(120,78,20,.17)';
    ctx.shadowBlur = blur || 26;
    ctx.shadowOffsetY = oy == null ? 12 : oy;
    ctx.shadowOffsetX = 0;
  }
  /* 한 줄 말줄임 */
  function scEllipsis(ctx, text, maxW) {
    var t = String(text == null ? '' : text);
    if (ctx.measureText(t).width <= maxW) return t;
    var lo = 0, hi = t.length;
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2);
      if (ctx.measureText(t.slice(0, mid) + '…').width <= maxW) lo = mid; else hi = mid - 1;
    }
    return t.slice(0, Math.max(1, lo)) + '…';
  }
  /* 여러 줄 (한국어는 띄어쓰기 우선, 긴 단어는 글자 단위로 끊는다) */
  function scWrap(ctx, text, maxW, maxLines) {
    var src = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!src) return [];
    var words = src.split(' ');
    var lines = [], cur = '';
    function flush() { if (cur) { lines.push(cur); cur = ''; } }
    for (var i = 0; i < words.length; i++) {
      var w = words[i];
      var cand = cur ? cur + ' ' + w : w;
      if (ctx.measureText(cand).width <= maxW) { cur = cand; continue; }
      flush();
      if (ctx.measureText(w).width <= maxW) { cur = w; continue; }
      var buf = '';
      for (var k = 0; k < w.length; k++) {
        if (buf && ctx.measureText(buf + w[k]).width > maxW) { lines.push(buf); buf = w[k]; }
        else buf += w[k];
      }
      cur = buf;
    }
    flush();
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length > 1 && ctx.measureText(last + '…').width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last + '…';
    }
    return lines;
  }
  function scDrawImg(ctx, img, x, y, w, h) {
    if (img) {
      var iw = img.naturalWidth || img.width || 1;
      var ih = img.naturalHeight || img.height || 1;
      var s = Math.max(w / iw, h / ih);
      var dw = iw * s, dh = ih * s;
      try { ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh); return; } catch (e) {}
    }
    var g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, '#FFF7E6');
    g.addColorStop(1, '#FCE9C7');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, w, h);
  }
  function scStar(ctx, cx, cy, r, alpha, color) {
    ctx.save();
    ctx.fillStyle = 'rgba(' + (color || '226,168,46') + ',' + alpha + ')';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.quadraticCurveTo(cx + r * .18, cy - r * .18, cx + r, cy);
    ctx.quadraticCurveTo(cx + r * .18, cy + r * .18, cx, cy + r);
    ctx.quadraticCurveTo(cx - r * .18, cy + r * .18, cx - r, cy);
    ctx.quadraticCurveTo(cx - r * .18, cy - r * .18, cx, cy - r);
    ctx.fill();
    ctx.restore();
  }

  /* ---------- 모델: 뽑기 결과 → 카드에 그릴 값 ---------- */
  function shareCardModel(board, d) {
    var rows = (d.results || []).slice();
    var lastRow = null;
    rows.forEach(function (r) {
      if (lastRow || !r) return;
      if (r.lastOneWon || String(r.grade || '').toUpperCase() === 'LAST') lastRow = r;
    });
    var picked = rows.filter(function (r) { return String((r && r.grade) || '').toUpperCase() !== 'LAST'; });
    var ptRows = picked.filter(isPointPrize);
    var physRows = picked.filter(function (r) { return !isPointPrize(r); });

    function imgOf(r) {
      var g = String(r.grade || '').toUpperCase();
      var t = tierOf(board, r.grade) || {};
      var img = r.tierImage || t.image || '';
      if (isPointPrize(r) && isDefaultPointImage(img)) img = pointImageFor(Number(r.points) || 0);
      if (!img && g === 'LAST') img = board.lastOneImage || '';
      return img;
    }
    function labelOf(r) {
      var g = String(r.grade || '').toUpperCase();
      var t = tierOf(board, r.grade) || {};
      if (g === 'LAST') return r.tierLabel || board.lastOneLabel || '라스트원상';
      return r.tierLabel || t.label || '';
    }

    /* 등급 칩 (A상 ×1 · B상 ×1 · P상 ×3 …) */
    var counts = {};
    picked.forEach(function (r) {
      var g = pubGrade(r.grade);
      counts[g] = (counts[g] || 0) + 1;
    });
    var chips = [];
    if (lastRow) chips.push({ grade: 'LAST', text: '라스트원 ×1', count: 1 });
    var gradeKeys = Object.keys(counts);
    gradeKeys.sort(function (a, b) {
      /* A > B > C > 실물(D~AB) > P상 순 */
      var ra = a === 'P' ? -1 : gradeLevel(a);
      var rb = b === 'P' ? -1 : gradeLevel(b);
      if (rb !== ra) return rb - ra;
      var d = counts[b] - counts[a];
      if (d) return d;
      return a < b ? -1 : a > b ? 1 : 0;
    });
    gradeKeys.forEach(function (g) {
      chips.push({ grade: g, text: scGradeText(g) + ' ×' + counts[g], count: counts[g] });
    });

    /* 실물은 같은 상품끼리 묶어 한 칸으로 (×N 배지) */
    var groups = [];
    physRows.forEach(function (r) {
      var key = String(r.grade || '').toUpperCase() + '|' + labelOf(r);
      for (var i = 0; i < groups.length; i++) {
        if (groups[i].key === key) { groups[i].count++; return; }
      }
      groups.push({
        key: key, grade: String(r.grade || '').toUpperCase(), gradeText: scGradeText(r.grade),
        label: labelOf(r), image: imgOf(r), n: r.n, count: 1,
        desc: r.tierDesc || (tierOf(board, r.grade) || {}).desc || ''
      });
    });
    if (lastRow) {
      /* 라스트원상은 '당첨을 만든 그 티켓'이 아니라 라스트원 상품 자체를 보여 준다 */
      var isLastGrade = String(lastRow.grade || '').toUpperCase() === 'LAST';
      groups.push({
        key: 'LAST', grade: 'LAST', gradeText: '라스트원',
        label: (isLastGrade ? (lastRow.tierLabel || '') : '') || lastRow.lastOneLabel || board.lastOneLabel || '라스트원상',
        image: (isLastGrade ? (lastRow.tierImage || '') : '') || lastRow.lastOneImage || board.lastOneImage || '',
        n: lastRow.n, count: 1, last: true,
        desc: lastRow.lastOneDesc || board.lastOneDesc || ''
      });
    }

    /* 히어로 = 가장 높은 등급(라스트원 > A > B …) */
    var hero = null, heroScore = -1;
    groups.forEach(function (g) {
      var s = g.last ? 4 : gradeLevel(g.grade);
      if (s > heroScore) { heroScore = s; hero = g; }
    });

    /* P상은 한 칸에 묶는다 */
    var ptsTotal = ptRows.reduce(function (s, r) { return s + (Number(r.points) || 0); }, 0);
    var ptGroup = null;
    if (ptRows.length) {
      ptGroup = {
        key: 'P', grade: 'P', gradeText: 'P상', label: '굿즈 포인트',
        points: ptsTotal, image: imgOf(ptRows[0]), n: ptRows[0].n, count: ptRows.length,
        desc: ptRows.length > 1 ? ('P상 ' + fmt(ptRows.length) + '장이 한 번에 적립됐어요') : '포인트 뽑기·굿즈샵 교환에 쓸 수 있어요'
      };
    }
    if (!hero && ptGroup) { hero = ptGroup; heroScore = 0; }

    var pItem = (ptGroup && hero !== ptGroup) ? ptGroup : null;
    var items = groups.filter(function (g) { return g !== hero; });
    items.sort(function (a, b) {
      return (b.last ? 4 : gradeLevel(b.grade)) - (a.last ? 4 : gradeLevel(a.grade));
    });

    /* 칸이 너무 많으면(통털이) 등급 단위로 묶고, 그래도 넘치면 '외 N종' 한 칸으로 —
       P상 칸은 항상 남긴다 (적립 포인트가 가장 궁금한 정보) */
    if (items.length + (pItem ? 1 : 0) > 6) {
      var merged = [], seen = {};
      items.forEach(function (it) {
        var k = it.grade || it.key;
        if (!seen[k]) {
          seen[k] = { key: k, grade: it.grade, gradeText: it.gradeText, label: it.label, image: it.image, n: it.n, count: 0 };
          merged.push(seen[k]);
        }
        seen[k].count += it.count;
      });
      items = merged;
      var maxPhys = pItem ? 5 : 6;
      if (items.length > maxPhys) {
        var restKinds = items.length - (maxPhys - 1);
        items = items.slice(0, maxPhys - 1).concat([{
          key: 'MORE', grade: '', gradeText: '', label: '외 ' + restKinds + '종',
          image: '', n: 0, count: 0, more: true
        }]);
      }
    }
    if (pItem) items.push(pItem);

    return {
      count: picked.length,
      chips: chips,
      hero: hero,
      items: items,
      points: ptsTotal,
      physical: physRows.length,
      lastWon: !!lastRow,
      boardTitle: board.title || '',
      nickname: (me() && me().nickname) || '게스트',
      date: scDateText(new Date())
    };
  }

  /* ---------- 배경 ---------- */
  function scPaintBackground(ctx) {
    var g = ctx.createLinearGradient(0, -80, 320, SC_SIZE);
    g.addColorStop(0, SC_COL.bg0);
    g.addColorStop(.48, SC_COL.bg1);
    g.addColorStop(1, SC_COL.bg2);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, SC_SIZE, SC_SIZE);

    function glow(x, y, r, rgb, a) {
      var rg = ctx.createRadialGradient(x, y, 0, x, y, r);
      rg.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
      rg.addColorStop(.55, 'rgba(' + rgb + ',' + (a * .45).toFixed(3) + ')');
      rg.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    glow(300, 300, 640, '255,203,84', .42);
    glow(1010, 170, 460, '255,229,158', .42);
    glow(1070, 1010, 470, '255,168,72', .20);
    glow(20, 930, 380, '255,238,184', .5);

    var rnd = scRng(20261130);
    for (var i = 0; i < 30; i++) {
      var x = rnd() * SC_SIZE, y = rnd() * SC_SIZE, r = 12 + rnd() * 66;
      var pick = rnd();
      var rgb = pick < .58 ? '255,255,255' : (pick < .86 ? '255,211,116' : '239,59,45');
      var a = pick < .58 ? .34 : (pick < .86 ? .15 : .07);
      var bg = ctx.createRadialGradient(x, y, 0, x, y, r);
      bg.addColorStop(0, 'rgba(' + rgb + ',' + a + ')');
      bg.addColorStop(.72, 'rgba(' + rgb + ',' + (a * .4).toFixed(3) + ')');
      bg.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    for (var j = 0; j < 16; j++) {
      var sx = 30 + rnd() * 1020, sy = 40 + rnd() * 1000;
      scStar(ctx, sx, sy, 6 + rnd() * 12, .18 + rnd() * .30);
    }
    /* 얇은 이중 프레임 */
    scRound(ctx, 18, 18, SC_SIZE - 36, SC_SIZE - 36, 42);
    ctx.strokeStyle = 'rgba(196,146,52,.26)';
    ctx.lineWidth = 2;
    ctx.stroke();
    scRound(ctx, 28, 28, SC_SIZE - 56, SC_SIZE - 56, 34);
    ctx.strokeStyle = 'rgba(255,255,255,.66)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  /* ---------- 상단: 브랜드 · 판 배지 · 타이틀 · 등급 칩 ---------- */
  function scPaintHeader(ctx, model) {
    var ph = 64, py = 48;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';

    /* 👑 쿠지킹 */
    scSetFont(ctx, '400', 30, false);
    var ew = ctx.measureText('👑').width;
    scSetFont(ctx, '800', 30, false);
    var bw = ctx.measureText('쿠지킹').width;
    var pw = 28 + ew + 10 + bw + 28;
    scShadow(ctx, true, 'rgba(120,78,20,.20)', 18, 8);
    scRound(ctx, 60, py, pw, ph, ph / 2);
    ctx.fillStyle = SC_COL.ink;
    ctx.fill();
    scShadow(ctx, false);
    scSetFont(ctx, '400', 30, false);
    ctx.fillStyle = '#FFE9AE';
    ctx.fillText('👑', 60 + 28, py + ph / 2 + 1);
    scSetFont(ctx, '800', 30, false);
    ctx.fillStyle = '#FFEFC6';
    ctx.fillText('쿠지킹', 60 + 28 + ew + 10, py + ph / 2 + 1);

    /* 판 이름 (오른쪽) */
    var titleMax = Math.min(430, 1020 - (60 + pw + 26) - 52);
    scSetFont(ctx, '700', 25, false);
    var tt = scEllipsis(ctx, model.boardTitle, titleMax);
    var tw = ctx.measureText(tt).width;
    var w2 = tw + 52;
    var x2 = 1020 - w2;
    scRound(ctx, x2, py, w2, ph, ph / 2);
    ctx.fillStyle = 'rgba(255,255,255,.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(205,164,92,.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#5A4626';
    ctx.fillText(tt, x2 + 26, py + ph / 2 + 1);

    /* 🎊 N장 뽑기 결과 */
    var titleTxt = model.count + '장 뽑기 결과';
    scSetFont(ctx, '400', 74, true);
    var fw = ctx.measureText(titleTxt).width;
    scSetFont(ctx, '400', 62, false);
    var emoW = ctx.measureText('🎊').width;
    var totalW = emoW + 18 + fw;
    var tx = 540 - totalW / 2;
    scShadow(ctx, true, 'rgba(255,255,255,.92)', 18, 0);
    ctx.fillStyle = SC_COL.ink;
    ctx.fillText('🎊', tx, 206);
    scSetFont(ctx, '400', 74, true);
    ctx.fillText(titleTxt, tx + emoW + 18, 212);
    scShadow(ctx, false);

    /* 등급 칩 (넘치면 뒤쪽 등급을 '+N' 한 칸으로 접는다) */
    if (model.chips.length) {
      var chH = 50, gap = 10;
      var list = model.chips.slice();
      var dropped = 0;
      function chipWidths(arr, drop) {
        scSetFont(ctx, '800', 23, false);
        var ws = arr.map(function (c) { return ctx.measureText(c.text).width + 38; });
        var s = ws.reduce(function (a, b) { return a + b; }, 0) + gap * Math.max(0, ws.length - 1);
        if (drop) s += ctx.measureText('+' + drop + '종').width + 38 + gap;
        return { ws: ws, sum: s };
      }
      var m0 = chipWidths(list, 0);
      while (m0.sum > 944 && list.length > 1) {
        var gone = list.pop();
        dropped += gone.count || 1;
        m0 = chipWidths(list, dropped);
      }
      if (dropped) list.push({ grade: '', text: '+' + dropped + '종', count: dropped, more: true });
      var widths = chipWidths(list, 0).ws;
      var sum = chipWidths(list, 0).sum;
      var cx = 540 - sum / 2;
      list.forEach(function (c, i) {
        var w = widths[i];
        var isLast = c.grade === 'LAST';
        var col = scGradeColor(c.grade);
        scShadow(ctx, true, 'rgba(120,78,20,.18)', 14, 6);
        scRound(ctx, cx, 248, w, chH, chH / 2);
        if (isLast) {
          ctx.fillStyle = SC_COL.ink;
        } else if (c.more) {
          ctx.fillStyle = '#FFFDF8';
        } else {
          ctx.fillStyle = col;
        }
        ctx.fill();
        scShadow(ctx, false);
        ctx.strokeStyle = c.more ? 'rgba(140,110,60,.55)' : 'rgba(255,255,255,.8)';
        ctx.lineWidth = c.more ? 1.5 : 2;
        ctx.stroke();
        ctx.fillStyle = isLast ? '#FFE39A' : (c.more ? '#5A4626' : '#FFFFFF');
        ctx.textAlign = 'center';
        ctx.fillText(c.text, cx + w / 2, 248 + chH / 2 + 1);
        ctx.textAlign = 'left';
        cx += w + gap;
      });
    }
  }

  /* ---------- 등급 배지 / 티켓 / 수량 ---------- */
  function scGradeBadge(ctx, item, x, y, h) {
    scSetFont(ctx, '800', h * 0.52, false);
    var txt = item.gradeText || '';
    var tw = ctx.measureText(txt).width;
    var w = tw + h * 0.86;
    scRound(ctx, x, y, w, h, h / 2);
    if (item.grade === 'LAST') {
      var g = ctx.createLinearGradient(x, y, x + w, y + h);
      g.addColorStop(0, '#FFD34D');
      g.addColorStop(1, '#EF9F12');
      ctx.fillStyle = g;
    } else {
      ctx.fillStyle = scGradeColor(item.grade);
    }
    ctx.fill();
    ctx.fillStyle = (item.grade === 'LAST') ? '#3B2A00' : '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, x + w / 2, y + h / 2 + 1);
    ctx.textAlign = 'left';
    return w;
  }
  function scTicketPill(ctx, text, xRight, y, h) {
    scSetFont(ctx, '800', h * 0.58, false);
    var tw = ctx.measureText(text).width;
    var w = tw + h * 0.9;
    var x = xRight - w;
    scRound(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = SC_COL.cream;
    ctx.fill();
    ctx.strokeStyle = 'rgba(224,164,0,.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#7A5310';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x + w / 2, y + h / 2 + 1);
    ctx.textAlign = 'left';
    return w;
  }
  function scCountBadge(ctx, n, xRight, y) {
    var txt = '×' + n;
    scSetFont(ctx, '800', 22, false);
    var tw = ctx.measureText(txt).width;
    var w = tw + 26, h = 36;
    var x = xRight - w;
    scRound(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = 'rgba(36,26,18,.92)';
    ctx.fill();
    ctx.fillStyle = '#FFE7A6';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, x + w / 2, y + h / 2 + 1);
    ctx.textAlign = 'left';
  }

  function scNumBadge(ctx, n, xRight, y) {
    var txt = '#' + n;
    scSetFont(ctx, '800', 20, false);
    var tw = ctx.measureText(txt).width;
    var w = tw + 22, h = 32;
    var x = xRight - w;
    scRound(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = 'rgba(255,253,248,.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(196,146,52,.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#8A6A2E';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, x + w / 2, y + h / 2 + 1);
    ctx.textAlign = 'left';
  }

  /* ---------- 히어로 카드 ---------- */
  function scPaintHero(ctx, box, hero, img) {
    var x = box.x, y = box.y, w = box.w, h = box.h;
    scShadow(ctx, true, 'rgba(120,78,20,.20)', 30, 14);
    scRound(ctx, x, y, w, h, 30);
    ctx.fillStyle = SC_COL.card;
    ctx.fill();
    scShadow(ctx, false);

    var imgH = h - 230;
    ctx.save();
    scRoundTop(ctx, x, y, w, imgH, 30);
    ctx.clip();
    scDrawImg(ctx, img, x, y, w, imgH);
    ctx.restore();
    ctx.beginPath();
    ctx.moveTo(x + 2, y + imgH);
    ctx.lineTo(x + w - 2, y + imgH);
    ctx.strokeStyle = 'rgba(160,120,50,.16)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    if (!img) {
      scSetFont(ctx, '400', 150, true);
      ctx.fillStyle = 'rgba(196,146,52,.28)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(hero.grade || '?'), x + w / 2, y + imgH / 2);
      ctx.textAlign = 'left';
    }

    /* BEST PRIZE (사진 오른쪽 위 — 왼쪽 위는 등급 이미지 자체 배지 자리) */
    scSetFont(ctx, '400', 21, false);
    var crownW = ctx.measureText('👑').width;
    scSetFont(ctx, '800', 21, false);
    var bpW = ctx.measureText('BEST PRIZE').width;
    var pw = 20 + crownW + 8 + bpW + 20;
    var px = x + w - 20 - pw, py = y + 20;
    scShadow(ctx, true, 'rgba(60,36,8,.28)', 14, 6);
    scRound(ctx, px, py, pw, 44, 22);
    ctx.fillStyle = SC_COL.ink;
    ctx.fill();
    scShadow(ctx, false);
    ctx.strokeStyle = 'rgba(245,184,0,.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
    scSetFont(ctx, '400', 21, false);
    ctx.fillStyle = '#FFE9AE';
    ctx.textBaseline = 'middle';
    ctx.fillText('👑', px + 20, py + 23);
    scSetFont(ctx, '800', 21, false);
    ctx.fillStyle = '#FFDF95';
    ctx.fillText('BEST PRIZE', px + 20 + crownW + 8, py + 23);

    /* 등급 배지 + 티켓 */
    scGradeBadge(ctx, hero, x + 24, y + imgH + 22, 40);
    scTicketPill(ctx, '#' + hero.n, x + w - 24, y + imgH + 22, 40);
    if (hero.count > 1) scCountBadge(ctx, hero.count, x + w - 20, y + imgH - 52);

    /* 상품명 (정보 칸 안에서 세로 가운데) */
    var heroLabel = hero.points ? ('굿즈 포인트 ' + fmt(hero.points) + 'P') : hero.label;
    scSetFont(ctx, '800', 31, false);
    ctx.fillStyle = SC_COL.ink;
    ctx.textBaseline = 'middle';
    var lines = scWrap(ctx, heroLabel, w - 48, 3);
    var desc = String(hero.desc || '').trim();
    var showDesc = !!desc && lines.length <= 2;
    var areaTop = y + imgH + 78;
    var areaH = h - (imgH + 78) - 16;
    var blockH = lines.length * 38 + (showDesc ? 30 : 0);
    var startY = areaTop + Math.max(0, (areaH - blockH) / 2) + 19;
    for (var i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], x + 24, startY + i * 38);
    }
    /* 한 줄 설명 (이름이 두 줄 이하일 때만 — 넘치면 생략) */
    if (showDesc) {
      scSetFont(ctx, '700', 18, false);
      ctx.fillStyle = '#8A7A66';
      ctx.fillText(scEllipsis(ctx, desc, w - 48), x + 24, startY + (lines.length - 1) * 38 + 34);
    }

    /* 테두리 */
    scRound(ctx, x, y, w, h, 30);
    var bg = ctx.createLinearGradient(x, y, x + w, y + h);
    bg.addColorStop(0, '#F7DA92');
    bg.addColorStop(.5, '#E9BC5C');
    bg.addColorStop(1, '#F8E6BC');
    ctx.strokeStyle = bg;
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  /* ---------- 오른쪽 칸 배치 ---------- */
  function scTileBoxes(x, y, w, h, n) {
    var gap = 16, boxes = [];
    if (n <= 1) return [{ x: x, y: y, w: w, h: h, mode: 'v', size: 'big' }];
    if (n === 2) {
      var bh = (h - gap) / 2;
      return [
        { x: x, y: y, w: w, h: bh, mode: 'r', size: 'big' },
        { x: x, y: y + bh + gap, w: w, h: bh, mode: 'r', size: 'big' }
      ];
    }
    if (n === 3) {
      var rh = (h - gap * 2) / 3;
      for (var i = 0; i < 3; i++) boxes.push({ x: x, y: y + i * (rh + gap), w: w, h: rh, mode: 'r', size: 'mid' });
      return boxes;
    }
    if (n === 4) {
      var rh2 = (h - gap * 3) / 4;
      for (var j = 0; j < 4; j++) boxes.push({ x: x, y: y + j * (rh2 + gap), w: w, h: rh2, mode: 'r', size: 'small' });
      return boxes;
    }
    var cols = 2, rows = Math.ceil(n / cols);
    var cw = (w - gap) / 2;
    var ch = (h - gap * (rows - 1)) / rows;
    for (var k = 0; k < n; k++) {
      var col = k % cols, row = Math.floor(k / cols);
      boxes.push({ x: x + col * (cw + gap), y: y + row * (ch + gap), w: cw, h: ch, mode: 'g', size: 'grid' });
    }
    return boxes;
  }

  function scPaintTile(ctx, box, item, img, total) {
    var x = box.x, y = box.y, w = box.w, h = box.h;
    scShadow(ctx, true, 'rgba(120,78,20,.15)', 22, 10);
    scRound(ctx, x, y, w, h, 22);
    ctx.fillStyle = SC_COL.card;
    ctx.fill();
    scShadow(ctx, false);
    scRound(ctx, x, y, w, h, 22);
    ctx.strokeStyle = 'rgba(226,196,136,.9)';
    ctx.lineWidth = 2;
    ctx.stroke();

    /* 왼쪽 사진 + 오른쪽 정보 (2~4칸) */
    if (box.mode === 'r') {
      var pad = box.size === 'big' ? 16 : (box.size === 'mid' ? 14 : 12);
      var th = h - pad * 2;
      ctx.save();
      scRound(ctx, x + pad, y + pad, th, th, 16);
      ctx.clip();
      scDrawImg(ctx, img, x + pad, y + pad, th, th);
      ctx.restore();
      if (!img) {
        scSetFont(ctx, '400', th * 0.42, true);
        ctx.fillStyle = 'rgba(196,146,52,.30)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(item.grade || '?'), x + pad + th / 2, y + pad + th / 2);
        ctx.textAlign = 'left';
      }
      var tx = x + pad + th + 18;
      var tw = x + w - tx - 18;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      var bh = box.size === 'big' ? 38 : (box.size === 'mid' ? 32 : 27);
      var by = y + pad + 4;
      if (item.grade) scGradeBadge(ctx, item, tx, by, bh);
      scSetFont(ctx, '800', box.size === 'big' ? 21 : (box.size === 'mid' ? 19 : 17), false);
      ctx.fillStyle = item.count > 1 ? SC_COL.ink : '#A98B62';
      ctx.textAlign = 'right';
      ctx.fillText(item.count > 1 ? ('×' + item.count) : (item.n ? ('#' + item.n) : ''), x + w - 16, by + bh / 2);
      ctx.textAlign = 'left';
      var namePx = box.size === 'big' ? 26 : (box.size === 'mid' ? 23 : 21);
      var lh = box.size === 'big' ? 33 : (box.size === 'mid' ? 29 : 26);
      scSetFont(ctx, '800', namePx, false);
      ctx.fillStyle = SC_COL.ink;
      var nm = item.points ? ('+' + fmt(item.points) + 'P') : item.label;
      var lines = scWrap(ctx, nm, tw, box.size === 'big' ? 3 : 2);
      var nStart = by + bh + 10 + lh * 0.55;
      for (var i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], tx, nStart + i * lh);
      }
      if (item.points) {
        scSetFont(ctx, '700', 16, false);
        ctx.fillStyle = SC_COL.muted;
        ctx.fillText('굿즈 포인트 적립', tx, nStart + lines.length * lh + 2);
      }
      return;
    }

    /* 2×3 격자 — 사진은 잘리지 않게 정사각형 그대로 가운데에 */
    if (box.mode === 'g') {
      var imgH2 = 86;
      var bg2 = ctx.createLinearGradient(x, y, x, y + imgH2);
      bg2.addColorStop(0, '#FFFDF8');
      bg2.addColorStop(1, '#FFF7E6');
      ctx.save();
      scRoundTop(ctx, x, y, w, imgH2, 22);
      ctx.clip();
      ctx.fillStyle = bg2;
      ctx.fillRect(x, y, w, imgH2);
      var side = imgH2 - 6;
      scDrawImg(ctx, img, x + (w - side) / 2, y + 3, side, side);
      ctx.restore();
      if (!img) {
        if (item.more) {
          scSetFont(ctx, '400', 40, true);
          ctx.fillStyle = 'rgba(196,146,52,.55)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('＋', x + w / 2, y + imgH2 / 2);
          ctx.textAlign = 'left';
        } else {
          scSetFont(ctx, '400', 44, true);
          ctx.fillStyle = 'rgba(196,146,52,.28)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(item.grade || '?'), x + w / 2, y + imgH2 / 2);
          ctx.textAlign = 'left';
        }
      }
      if (item.count > 1) scCountBadge(ctx, item.count, x + w - 8, y + 8);
      else if (item.n) scNumBadge(ctx, item.n, x + w - 8, y + 10);
      var padX2 = 12;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      if (item.grade) scGradeBadge(ctx, item, x + padX2, y + imgH2 + 6, 21);
      scSetFont(ctx, '800', 17, false);
      ctx.fillStyle = SC_COL.ink;
      var gl = scWrap(ctx, item.points ? ('+' + fmt(item.points) + 'P') : item.label, w - padX2 * 2, 2);
      for (var q = 0; q < gl.length; q++) ctx.fillText(gl[q], x + padX2, y + imgH2 + 36 + q * 19);
      return;
    }

    /* 세로 카드 (사진 위 · 정보 아래) — 1칸 */
    var infoH = 168;
    var imgH = h - infoH;
    ctx.save();
    scRoundTop(ctx, x, y, w, imgH, 22);
    ctx.clip();
    scDrawImg(ctx, img, x, y, w, imgH);
    ctx.restore();
    if (!img) {
      scSetFont(ctx, '400', Math.min(imgH * 0.5, 90), true);
      ctx.fillStyle = 'rgba(196,146,52,.28)';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(item.grade || '?'), x + w / 2, y + imgH / 2);
      ctx.textAlign = 'left';
    }
    if (item.count > 1) scCountBadge(ctx, item.count, x + w - 12, y + 12);

    var padX = 20;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    scGradeBadge(ctx, item, x + padX, y + imgH + 18, 38);
    scTicketPill(ctx, '#' + item.n, x + w - padX, y + imgH + 18, 38);
    scSetFont(ctx, '800', 28, false);
    ctx.fillStyle = SC_COL.ink;
    var bl = scWrap(ctx, item.points ? ('+' + fmt(item.points) + 'P') : item.label, w - padX * 2, 2);
    for (var b = 0; b < bl.length; b++) ctx.fillText(bl[b], x + padX, y + imgH + 88 + b * 34);
    if (item.points) {
      scSetFont(ctx, '700', 18, false);
      ctx.fillStyle = SC_COL.muted;
      ctx.fillText('굿즈 포인트 적립', x + padX, y + imgH + 88 + bl.length * 34 + 4);
    }
  }

  /* 오른쪽에 아무것도 없을 때 (전부 P상이거나 실물 1개) — 적립 안내 카드 */
  function scPaintEmptyZone(ctx, box, model) {
    var x = box.x, y = box.y, w = box.w, h = box.h;
    scShadow(ctx, true, 'rgba(120,78,20,.13)', 22, 10);
    scRound(ctx, x, y, w, h, 26);
    ctx.fillStyle = 'rgba(255,253,248,.92)';
    ctx.fill();
    scShadow(ctx, false);
    scRound(ctx, x, y, w, h, 26);
    ctx.strokeStyle = 'rgba(226,196,136,.85)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    scSetFont(ctx, '400', 64, false);
    ctx.fillStyle = SC_COL.ink;
    ctx.fillText('🎊', x + w / 2, y + h / 2 - 62);
    if (model.points > 0) {
      scSetFont(ctx, '400', 78, true);
      var ptxt = '+' + fmt(model.points) + 'P';
      ctx.fillStyle = '#C98A00';
      ctx.fillText(ptxt, x + w / 2, y + h / 2 + 22);
      scSetFont(ctx, '800', 24, false);
      ctx.fillStyle = SC_COL.inkSoft;
      ctx.fillText('굿즈 포인트로 적립됐어요', x + w / 2, y + h / 2 + 88);
    } else {
      scSetFont(ctx, '400', 40, true);
      ctx.fillStyle = SC_COL.ink;
      ctx.fillText(model.count + '장 뽑기 완료', x + w / 2, y + h / 2 + 10);
      scSetFont(ctx, '700', 22, false);
      ctx.fillStyle = SC_COL.muted;
      ctx.fillText('당첨 상품은 내 보관함에 담겼어요', x + w / 2, y + h / 2 + 62);
    }
    ctx.textAlign = 'left';
  }

  /* ---------- 요약 띠 (실물 · 적립 · 라스트원) ---------- */
  function scPaintStats(ctx, box, model) {
    var x = box.x, y = box.y, w = box.w, h = box.h;
    var cells = [{ label: '실물', value: fmt(model.physical) + '개' }];
    cells.push({ label: '적립', value: model.points > 0 ? '+' + fmt(model.points) + 'P' : 'P상 없음' });
    if (model.lastWon) cells.push({ label: '특별', value: '👑 라스트원' });

    scRound(ctx, x, y, w, h, 24);
    ctx.fillStyle = 'rgba(36,26,18,.94)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,184,0,.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    var cw = w / cells.length;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    cells.forEach(function (c, i) {
      var cx = x + cw * i + cw / 2;
      if (i > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x + cw * i, y + 26);
        ctx.lineTo(x + cw * i, y + h - 26);
        ctx.stroke();
      }
      scSetFont(ctx, '700', 15, false);
      ctx.fillStyle = 'rgba(255,236,190,.72)';
      ctx.fillText(c.label, cx, y + 32);
      scSetFont(ctx, '800', 25, false);
      ctx.fillStyle = '#FFE9AE';
      ctx.fillText(c.value, cx, y + 62);
    });
    ctx.textAlign = 'left';
  }

  /* ---------- 하단: 닉네임 · 날짜 / 사이트 배지 ---------- */
  function scPaintFooter(ctx, model) {
    ctx.strokeStyle = 'rgba(196,146,52,.30)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(60, 976);
    ctx.lineTo(1020, 976);
    ctx.stroke();

    /* 아바타 */
    var name = model.nickname || '게스트';
    var initial = String(name).trim().slice(0, 1) || '쿠';
    var cx = 94, cy = 1018, r = 31;
    var g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, '#FF6A4D');
    g.addColorStop(1, '#E22A1C');
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    scSetFont(ctx, '800', 28, false);
    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initial, cx, cy + 1);
    ctx.textAlign = 'left';

    scSetFont(ctx, '800', 27, false);
    ctx.fillStyle = SC_COL.ink;
    ctx.fillText(scEllipsis(ctx, name, 420), 140, 1008);
    scSetFont(ctx, '700', 18, false);
    ctx.fillStyle = SC_COL.muted;
    ctx.fillText(model.date, 140, 1040);

    /* kujiking.co.kr */
    scSetFont(ctx, '800', 25, false);
    var st = 'kujiking.co.kr';
    var sw = ctx.measureText(st).width;
    var pw = sw + 52, ph = 54;
    var px = 1020 - pw, py = 990;
    scShadow(ctx, true, 'rgba(120,78,20,.18)', 16, 7);
    scRound(ctx, px, py, pw, ph, ph / 2);
    ctx.fillStyle = SC_COL.ink;
    ctx.fill();
    scShadow(ctx, false);
    ctx.strokeStyle = 'rgba(245,184,0,.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#FFDF95';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(st, px + pw / 2, py + ph / 2 + 1);
    ctx.textAlign = 'left';
  }

  /* ---------- 이미지 불러오기 ---------- */
  function loadCardImage(src) {
    return new Promise(function (resolve) {
      if (!src) return resolve(null);
      var url = /^(?:https?:)?\/\//.test(src) ? src : coverSrc(src);
      var img = new Image();
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 9000);
      img.crossOrigin = 'anonymous';
      img.onload = function () { if (done) return; done = true; clearTimeout(timer); resolve(img); };
      img.onerror = function () { if (done) return; done = true; clearTimeout(timer); resolve(null); };
      try { img.src = url; } catch (e) { done = true; clearTimeout(timer); resolve(null); }
    });
  }

  /* ---------- 카드 그리기 ---------- */
  async function renderShareCard(board, d) {
    var model = shareCardModel(board, d);
    var uniq = [], bySrc = {};
    if (model.hero && model.hero.image && !bySrc[model.hero.image]) { bySrc[model.hero.image] = null; uniq.push(model.hero.image); }
    (model.items || []).forEach(function (it) {
      if (it.image && !bySrc[it.image]) { bySrc[it.image] = null; uniq.push(it.image); }
    });
    if (document.fonts && document.fonts.load) {
      try {
        await Promise.all([
          document.fonts.load('400 40px "Black Han Sans"', '5장 뽑기 결과 쿠지킹'),
          document.fonts.load('800 40px "Pretendard Variable"', 'A상 ×1 쿠지킹 결과'),
          document.fonts.load('700 40px "Pretendard Variable"', 'kujiking.co.kr 2026.11.30')
        ]);
      } catch (e) {}
    }
    var loaded = await Promise.all(uniq.map(loadCardImage));
    uniq.forEach(function (s, i) { bySrc[s] = loaded[i]; });

    var cv = document.createElement('canvas');
    cv.width = SC_SIZE;
    cv.height = SC_SIZE;
    var ctx = cv.getContext('2d');
    scPaintBackground(ctx);
    scPaintHeader(ctx, model);

    var heroBox = { x: 60, y: 326, w: 470, h: 630 };
    if (model.hero) scPaintHero(ctx, heroBox, model.hero, bySrc[model.hero.image] || null);

    var zoneX = 558, zoneW = 462, zoneTop = 326, stripH = 96, stripGap = 16;
    var zoneBottom = 326 + 630;
    var tileH = zoneBottom - stripH - stripGap - zoneTop;
    var items = model.items || [];
    if (items.length) {
      var boxes = scTileBoxes(zoneX, zoneTop, zoneW, tileH, items.length);
      boxes.forEach(function (b, i) { scPaintTile(ctx, b, items[i], bySrc[items[i].image] || null, items.length); });
    } else {
      scPaintEmptyZone(ctx, { x: zoneX, y: zoneTop, w: zoneW, h: tileH }, model);
    }
    scPaintStats(ctx, { x: zoneX, y: zoneBottom - stripH, w: zoneW, h: stripH }, model);
    scPaintFooter(ctx, model);
    return { canvas: cv, model: model };
  }

  /* ---------- 결과 모달 → 자랑샷 저장 ---------- */
  var shareView = null;

  function closeShareCardView() {
    if (!shareView) return;
    var el = shareView;
    shareView = null;
    try { el.parentNode && el.parentNode.removeChild(el); } catch (e) {}
    /* 결과 모달이 뒤에 남아 있으면 배경 스크롤은 계속 잠가 둔다 */
    document.body.style.overflow = (modalRoot && !modalRoot.hidden) ? 'hidden' : '';
    document.removeEventListener('keydown', shareViewKey, true);
  }
  function shareViewKey(e) {
    if (e.key === 'Escape' && shareView) {
      e.preventDefault();
      e.stopPropagation();
      closeShareCardView();
    }
  }
  function shareFileName() {
    var dt = new Date();
    var p = function (v) { return ('0' + v).slice(-2); };
    return 'kujiking-' + dt.getFullYear() + p(dt.getMonth() + 1) + p(dt.getDate()) + '-' + p(dt.getHours()) + p(dt.getMinutes()) + '.png';
  }
  function dataUrlToBlob(dataUrl) {
    try {
      var parts = String(dataUrl).split(',');
      var mime = /data:([^;]+)/.exec(parts[0]);
      var bin = atob(parts[1]);
      var arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      return new Blob([arr], { type: (mime && mime[1]) || 'image/png' });
    } catch (e) { return null; }
  }
  function shareCardSave(dataUrl) {
    var name = shareFileName();
    var blob = dataUrlToBlob(dataUrl);
    var file = null;
    if (blob && typeof File === 'function') {
      try { file = new File([blob], name, { type: 'image/png' }); } catch (e) { file = null; }
    }
    if (file && navigator.canShare && navigator.share) {
      try {
        if (navigator.canShare({ files: [file] })) {
          navigator.share({ files: [file], title: '쿠지킹 뽑기 결과', text: '쿠지킹에서 뽑은 결과예요 🎊' }).catch(function () {});
          return;
        }
      } catch (e) {}
    }
    var a = document.createElement('a');
    a.href = dataUrl;
    a.download = name;
    a.rel = 'noopener';
    document.body.appendChild(a);
    try { a.click(); } catch (e) {}
    setTimeout(function () { try { a.parentNode.removeChild(a); } catch (e) {} }, 400);
    toast('이미지를 저장했어요', 'ok');
  }
  function openShareCardView(dataUrl, model) {
    closeShareCardView();
    var shareOk = !!(navigator.canShare && navigator.share && typeof File === 'function');
    var el = document.createElement('div');
    el.className = 'scv-root';
    el.innerHTML =
      '<div class="scv-backdrop" data-scv="close"></div>' +
      '<div class="scv-panel" role="dialog" aria-modal="true" aria-labelledby="scvTitle">' +
        '<p class="scv-kicker">📸 결과 자랑샷</p>' +
        '<h3 class="scv-title" id="scvTitle">자랑샷이 완성됐어요</h3>' +
        '<p class="scv-sub">이미지를 길게 눌러 저장하거나 아래 버튼을 눌러 주세요.<br>인스타·카톡에 그대로 올릴 수 있는 1080×1080 정사각형이에요.</p>' +
        '<div class="scv-frame"><img class="scv-img" src="' + dataUrl + '" alt="' + h((model ? model.count + '장 뽑기 결과' : '뽑기 결과') + ' 자랑샷') + '"></div>' +
        '<div class="scv-actions">' +
          '<button class="btn btn-share" type="button" data-scv="save">' + (shareOk ? '공유 · 저장' : '이미지 저장') + '</button>' +
          '<button class="btn btn-outline" type="button" data-scv="close">닫기</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(el);
    shareView = el;
    document.body.style.overflow = 'hidden';
    document.addEventListener('keydown', shareViewKey, true);
    el.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-scv]') : null;
      if (!t) return;
      var act = t.getAttribute('data-scv');
      if (act === 'close') closeShareCardView();
      else if (act === 'save') shareCardSave(dataUrl);
    });
    var focusBtn = el.querySelector('[data-scv="close"]');
    if (focusBtn && focusBtn.focus) { try { focusBtn.focus({ preventScroll: true }); } catch (e) {} }
  }

  /* 📸 결과 이미지 저장 — 카드를 만든 뒤 미리보기(길게 눌러 저장 · 공유/저장)를 띄운다 */
  async function saveShareResultCard(btn) {
    var d = ui.draw;
    if (!d || !d.batch) return;
    var board = getBoard(d.boardId);
    if (!board) return;
    var old = btn ? btn.innerHTML : '';
    if (btn) { btn.disabled = true; btn.innerHTML = '카드 만드는 중…'; }
    try {
      var out = await renderShareCard(board, d);
      var dataUrl = out.canvas.toDataURL('image/png');
      openShareCardView(dataUrl, out.model);
    } catch (e) {
      console.warn('[쿠지킹] 결과 카드 생성 실패', e);
      toast('결과 이미지를 만들지 못했어요. 잠시 후 다시 시도해 주세요.', 'err');
    } finally {
      if (btn && btn.parentNode) { btn.disabled = false; btn.innerHTML = old; }
    }
  }

  /* ---------- 개봉 효과음: 합성 PCM(스테레오 44.1kHz) → Web Audio(AudioBuffer) ----------
     iOS 사파리에서 HTML5 <audio>.play() 는 '미디어' 오디오 세션으로 재생돼
     아이폰 하드웨어 무음 스위치를 무시한다(무음 모드인데 소리가 난다).
     반면 AudioContext(Web Audio)는 무음 스위치를 그대로 따르므로, 합성해 둔
     PCM 을 AudioBuffer 로 디코드해 BufferSource 로 재생한다.
     (audioSession 은 'ambient' 로 두고 'playback' 으로는 절대 바꾸지 않는다.)
     AudioContext 자체가 없는 브라우저에서만 <audio> 로 폴백한다.

     v4.1.0 — 손맛(쫀득함·입체감) 업그레이드
       · 44.1kHz 스테레오 합성: L/R 미세 디튠·패닝·좌우 독립 노이즈로 폰 스피커에서도 폭이 산다
       · 마스터 체인: 컴프레서(음압 밀도·펀치) → 드라이 + 짧은 스테레오 룸 리버브(입체감)
         → 리미터. 효과음마다 Wet/Dry 비중을 달리해 찢기는 소리는 건조하게, 팡파레는 넓게
       · tear(p): 절취선 톱니가 톡톡 끊기는 마이크로 팝 + 180→90Hz 종이 바디 공명,
         p 가 오를수록 재생 피치(0.92→1.28배)·세기·팬이 함께 올라가는 3가지 변주
       · snap(lv): 고무줄처럼 튕기는 "촥! 톡!" 피치 드롭 + 서브 펀치 + 맑은 벨 잔향, lv 0~3 차등
       · seal: 서브로 가슴을 울리는 더블 심장박동 + 금빛 셔머(스테레오 확산)
       · fanfare/promote: 벨로시티·코러스(디튠)·킥 펀치로 아케이드 뽑기 머신의 손맛

     v4.1.1 — "드르륵 뽕" 손맛 튜닝
       · tear: 0.016초 간격으로 뭉개지던 톱니를 0.026~0.034초 간격 4~5마디로 분리해
         '드-르-륵' 이 한 칸씩 짚이고, 마디마다 340→140Hz(240→110Hz) 0.022초 탄성 펄스를
         실어 두꺼운 티켓 절취선이 뜯기는 쫀득한 탄력을 냈다. 재생 간격도 46→80ms
       · snap: 110→45Hz 묵직한 배 펀치 + 165→430→220Hz 로 솟구쳤다 감기는 '뽕!' 트랜지언트
         (2단 볼륨 엔벨로프) + 3500Hz 종이 끝단 크랙을 더해 '탁' 이 아니라 '뽕!' 이 되게

     v4.1.2 — 안드로이드 진동(손맛) 강화
       · 4~18ms 딸깍 수준이던 navigator.vibrate 패턴을 35~140ms 타격으로 올렸다
       · tear: 진행도에 따라 14→26ms 로 길어지고 절반을 넘으면 7→14ms 꼬리 펄스가 붙는다(74ms 쓰로틀)
       · snap: 등급별 [35,20,55] / [40,20,75] / [45,20,85,20,60] / [55,25,110,25,80]
       · seal: 두근-두근 [45,140,65,140,50], 승격 1막·1차·2차도 각각 묵직한 패턴으로
       · 진동은 '소리 꺼짐' 토글과 분리 — 소리만 끄고 손맛은 남는다
  */
  var kujiSound = (function () {
    var RATE = 44100;              /* 22.05k → 44.1k: 바스락·반짝임·트랜지언트 해상도 */
    var PCM_PEAK = 0.92;           /* 버퍼 정규화 피크 */
    var PCM_GAIN = 1;              /* PCM 버스 기본 게인 (음압은 마스터 컴프가 만든다) */
    var MASTER_GAIN = 1.5;         /* 컴프 뒤 메이크업 게인 */
    /* v4.2.8 — 기본 볼륨을 낮추고(PC 38% · 모바일 80%) 사용자가 조절한 값을 저장한다.
       PC 스피커에서 풀볼륨이 너무 크다는 제보를 반영. */
    var VOL_KEY = 'kujiking.volume';
    var VOL_DESKTOP = 0.38, VOL_MOBILE = 0.8;
    var userVol = null;
    var WA_GAIN = 3.4;             /* AudioContext 없이 웹오디오 신스로 폴백할 때의 보정 */
    var KEYS = ['tear0', 'tear1', 'tear2', 'seal', 'snap0', 'snap1', 'snap2', 'snap3',
      'fanD', 'fanC', 'fanB', 'fanA', 'promoC', 'promote1', 'promote2'];
    /* 효과음마다 다른 리버브 송신량 — 찢기는 소리는 건조하게, 팡파레는 홀처럼 넓게 */
    var WET = {
      tear: 0.06, seal: 0.20, snap: 0.12, fanD: 0.13, fanC: 0.15, fanB: 0.18,
      fanA: 0.22, promoC: 0.10, promote1: 0.17, promote2: 0.22
    };
    var muted = null, lastTick = 0, lastSeal = 0, flashTimer = 0;
    var ctx = null, master = null, mixNode = null, revIn = null, running = false;
    var urls = {}, els = {}, cursor = {}, htmlOk = {}, primed = false, primeTries = 0, playSeq = 0;
    var pcm = {}, abuf = {}, gestureHooked = false, prebaked = false, warmTimer = 0;

    /* iOS 16.4+ 오디오 세션: 'ambient' = 다른 오디오와 섞이고 하드웨어 무음 스위치를 따른다.
       아이폰 무음 모드에서 사이트도 조용해야 하므로 'playback' 은 절대 쓰지 않는다. */
    function ambientSession() {
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'ambient';
      } catch (e) {}
    }
    function isMuted() {
      if (muted === null) {
        try { muted = window.localStorage.getItem('kujiking.sound') === 'off'; } catch (e) { muted = false; }
      }
      return muted;
    }
    function setMuted(v) {
      muted = !!v;
      try { window.localStorage.setItem('kujiking.sound', muted ? 'off' : 'on'); } catch (e) {}
    }
    function defaultVolume() {
      var coarse = false;
      try {
        coarse = (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
          (window.innerWidth || 0) <= 820;
      } catch (e) {}
      return coarse ? VOL_MOBILE : VOL_DESKTOP;
    }
    function getVolume() {
      if (userVol !== null) return userVol;
      var v = null;
      try {
        var raw = window.localStorage.getItem(VOL_KEY);
        if (raw != null && raw !== '') v = Number(raw);
      } catch (e) {}
      if (v != null && isFinite(v)) {
        if (v > 1 && v <= 100) v = v / 100;    /* 퍼센트로 저장된 값도 읽는다 */
        userVol = Math.max(0, Math.min(1, v));
      } else {
        userVol = defaultVolume();
      }
      return userVol;
    }
    function applyVolume() {
      if (!master) return;
      try { master.gain.value = MASTER_GAIN * getVolume(); } catch (e) {}
    }
    function setVolume(v) {
      var n = Number(v);
      if (!isFinite(n)) return getVolume();
      userVol = Math.max(0, Math.min(1, n));
      try { window.localStorage.setItem(VOL_KEY, String(Math.round(userVol * 1000) / 1000)); } catch (e) {}
      applyVolume();
      refreshToggle(false);
      return userVol;
    }
    function refreshToggle(flash) {
      var btn = document.getElementById('peelSound');
      var off = isMuted();
      var pct = Math.round(getVolume() * 100);
      if (btn) {
        btn.textContent = off ? '🔇 소리 꺼짐' : (flash ? '🔊 효과음 재생!' : '🔊 소리 켜짐');
        btn.setAttribute('aria-pressed', off ? 'false' : 'true');
        btn.title = off ? '개봉 효과음 켜기 (누르면 테스트음이 재생됩니다)' : '개봉 효과음 끄기';
      }
      /* 상단 사운드 버튼 + 설정 팝오버도 같은 상태를 보여 준다 (SVG 아이콘 유지 — v4.3.8) */
      var hb = document.getElementById('soundBtn');
      if (hb) {
        hb.setAttribute('aria-pressed', off ? 'false' : 'true');
        hb.setAttribute('aria-label', off ? '효과음 꺼짐 · 눌러서 설정' : '효과음 ' + pct + '% · 눌러서 설정');
        hb.title = off ? '효과음 꺼짐 · 눌러서 설정' : '효과음 ' + pct + '% · 눌러서 조절';
        hb.classList.toggle('is-off', off);
      }
      var pm = document.getElementById('soundPopMute');
      if (pm) {
        pm.setAttribute('aria-pressed', off ? 'false' : 'true');
        pm.classList.toggle('is-off', off);
      }
      var pml = document.getElementById('soundPopMuteLabel');
      if (pml) pml.textContent = off ? '꺼짐' : '켜짐';
      var r1 = document.getElementById('soundVolRange');
      if (r1) {
        if (Number(r1.value) !== pct) r1.value = String(pct);
        r1.style.setProperty('--vol-fill', pct + '%');
      }
      var r2 = document.getElementById('peelVolume');
      if (r2 && Number(r2.value) !== pct) r2.value = String(pct);
      var l1 = document.getElementById('soundVolPct');
      if (l1) l1.textContent = pct + '%';
      var l2 = document.getElementById('peelVolumePct');
      if (l2) l2.textContent = pct + '%';
      if (flashTimer) { clearTimeout(flashTimer); flashTimer = 0; }
      if (flash && !off && btn) {
        flashTimer = setTimeout(function () { flashTimer = 0; refreshToggle(false); }, 1200);
      }
    }

    /* ================= 스테레오 PCM 합성기 ================= */
    function buf(dur) {
      var n = Math.max(1, Math.round(RATE * dur));
      return { rate: RATE, n: n, l: new Float32Array(n), r: new Float32Array(n) };
    }
    /* pan -1(왼쪽) ~ +1(오른쪽). 가운데는 양쪽 0.707 (등출력) */
    function panG(pan) {
      var p = pan == null ? 0 : (pan < -1 ? -1 : pan > 1 ? 1 : pan);
      var a = (p + 1) * Math.PI * 0.25;
      return [Math.cos(a), Math.sin(a)];
    }
    /* 파형 테이블 — 샘플마다 sin() 을 부르지 않아 합성이 10배 이상 빠르다.
       (첫 화면을 붙잡지 않으려고 배음 합성은 2048 포인트 테이블로 미리 계산해 둔다) */
    var TBL_N = 2048, TBL = (function () {
      var specs = {
        sine: [[1, 1]],
        triangle: [[1, 1], [3, -1 / 9], [5, 1 / 25], [7, -1 / 49]],
        square: [[1, 1], [3, 1 / 3], [5, 1 / 5], [7, 1 / 7], [9, 1 / 9]],
        saw: [[1, 1], [2, 1 / 2], [3, 1 / 3], [4, 1 / 4], [5, 1 / 5], [6, 1 / 6], [7, 1 / 7], [8, 1 / 8]]
      };
      var out = {}, key, i, j;
      for (key in specs) {
        if (!specs.hasOwnProperty(key)) continue;
        var sp = specs[key], t = new Float32Array(TBL_N + 1);
        for (i = 0; i < TBL_N; i++) {
          var a = 2 * Math.PI * i / TBL_N, sum = 0;
          for (j = 0; j < sp.length; j++) sum += Math.sin(a * sp[j][0]) * sp[j][1];
          t[i] = sum;
        }
        t[TBL_N] = t[0];
        out[key] = { d: t, maxH: sp[sp.length - 1][0] };
      }
      return out;
    })();
    /* 배음을 제한한 파형 하나(피치 글라이드 지원).
       pan 으로 자리를 잡고, det(센트) 만큼 L/R 을 서로 반대로 디튠해 폭을 만든다. */
    function tone(b, t0, dur, f0, vol, type, f1, atk, pan, det) {
      var L = b.l, R = b.r, n = b.n, rate = b.rate;
      var i0 = Math.round(t0 * rate), len = Math.round(dur * rate);
      if (len < 2 || f0 <= 0) return;
      var tb = TBL[type] || TBL.sine;
      if (f0 * tb.maxH > rate * 0.45) tb = TBL.sine;   /* 고음에서 배음이 앨리어싱하지 않게 */
      var td = tb.d, scale = TBL_N / rate;
      var attack = atk == null ? 0.006 : atk;
      var dec = Math.max(0.02, dur * 0.34);
      var decayK = Math.exp(-1 / (dec * rate));
      var g = panG(pan);
      var d = det || 0, same = d === 0;
      var ratioL = same ? 1 : Math.pow(2, d / 1200), ratioR = same ? 1 : Math.pow(2, -d / 1200);
      var f = f0, glide = f1 ? Math.pow(f1 / f0, 1 / len) : 1;
      var pL = 0, pR = 0, e = attack > 0 ? 0 : 1, ip, fr, sL, sR;
      for (var i = 0; i < len; i++) {
        var idx = i0 + i;
        if (idx >= n) break;
        if (idx < 0) continue;
        var t = i / rate;
        pL += f * ratioL * scale;
        if (pL >= TBL_N) pL -= TBL_N * Math.floor(pL / TBL_N);
        ip = pL | 0; fr = pL - ip;
        sL = td[ip] + (td[ip + 1] - td[ip]) * fr;
        if (same) { sR = sL; }
        else {
          pR += f * ratioR * scale;
          if (pR >= TBL_N) pR -= TBL_N * Math.floor(pR / TBL_N);
          ip = pR | 0; fr = pR - ip;
          sR = td[ip] + (td[ip + 1] - td[ip]) * fr;
        }
        if (glide !== 1) f *= glide;
        if (t < attack) e = t / attack; else e *= decayK;
        L[idx] += sL * vol * e * g[0];
        R[idx] += sR * vol * e * g[1];
      }
    }
    /* 필터를 건 노이즈 한 방 (찢김·지직·펀치).
       wide: 좌우에 서로 다른 노이즈를 넣어 '종이 바스락'이 한 점에서 나지 않게 한다. */
    function noise(b, t0, dur, vol, opt) {
      opt = opt || {};
      var L = b.l, R = b.r, n = b.n, rate = b.rate;
      var i0 = Math.round(t0 * rate), len = Math.round(dur * rate);
      if (len < 2) return;
      var type = opt.type || 'bandpass';
      var base = Math.min(Math.max(300, opt.f || 3000), rate * 0.4);
      var fcHi = Math.min(base * 1.7, rate * 0.45);
      var fcLo = Math.min(Math.max(140, base * 0.55), rate * 0.45);
      var aHi = 1 - Math.exp(-2 * Math.PI * fcHi / rate);
      var aLo = 1 - Math.exp(-2 * Math.PI * fcLo / rate);
      var attack = opt.atk == null ? 0.003 : opt.atk;
      var dec = Math.max(0.006, opt.dec || dur * 0.3);
      var g = panG(opt.pan), wide = !!opt.wide;
      var decayK = Math.exp(-1 / (dec * rate));
      var l1 = 0, l2 = 0, l3 = 0, l4 = 0, m1 = 0, m2 = 0, m3 = 0, m4 = 0;
      var e = attack > 0 ? 0 : 1;
      for (var i = 0; i < len; i++) {
        var idx = i0 + i;
        if (idx >= n) break;
        if (idx < 0) continue;
        var x = Math.random() * 2 - 1;
        /* 1극 저역통과 두 번(2차) — 어떤 컷오프에서도 발진하지 않는다 */
        l1 += aHi * (x - l1);
        l2 += aHi * (l1 - l2);
        l3 += aLo * (x - l3);
        var hp1 = x - l3;
        l4 += aLo * (hp1 - l4);
        var hp2 = hp1 - l4;
        var sL = type === 'lowpass' ? l2 : type === 'highpass' ? hp2 : 2 * (l1 - l3);
        var sR = sL;
        if (wide) {
          var y = Math.random() * 2 - 1;
          m1 += aHi * (y - m1);
          m2 += aHi * (m1 - m2);
          m3 += aLo * (y - m3);
          var hp3 = y - m3;
          m4 += aLo * (hp3 - m4);
          var hp4 = hp3 - m4;
          sR = type === 'lowpass' ? m2 : type === 'highpass' ? hp4 : 2 * (m1 - m3);
        }
        var t = i / rate;
        if (t < attack) e = t / attack; else e *= decayK;
        L[idx] += sL * vol * e * g[0];
        R[idx] += sR * vol * e * g[1];
      }
    }
    /* 배를 때리는 저음 (두근 / 쿵) */
    function thump(b, t0, f0, f1, dur, vol, pan) { tone(b, t0, dur, f0, vol, 'sine', f1, 0.003, pan); }
    /* 피치가 솟구쳤다 감기는 탄성 톤 — tone() 은 한 방향 글라이드만 그리므로
       '뽕!' 의 봉우리 곡선(예: 165 → 430 → 220Hz)을 직접 그린다.
       볼륨은 어택 → 12ms 유지 → 지수 감쇠의 2단 엔벨로프(탱글하게 튕기는 손맛). */
    function burst(b, t0, dur, f0, fPeak, fEnd, rise, vol, type, pan, det) {
      var L = b.l, R = b.r, n = b.n, rate = b.rate;
      var i0 = Math.round(t0 * rate), len = Math.round(dur * rate);
      if (len < 8 || f0 <= 0) return;
      var tb = TBL[type] || TBL.sine;
      if (Math.max(f0, fPeak) * tb.maxH > rate * 0.45) tb = TBL.sine;
      var td = tb.d, scale = TBL_N / rate, g = panG(pan);
      var d = det || 0, same = d === 0;
      var ratioL = same ? 1 : Math.pow(2, d / 1200), ratioR = same ? 1 : Math.pow(2, -d / 1200);
      var riseN = Math.max(2, Math.round((rise || 0.03) * rate));
      var atkN = Math.max(2, Math.round(0.0025 * rate));
      var holdN = riseN + Math.round(0.012 * rate);
      var tauK = Math.exp(-1 / (0.055 * rate));      /* 감기는 구간의 볼륨 풀림 */
      var pL = 0, pR = 0, ip, fr, sL, sR, f = f0, e = 0;
      for (var i = 0; i < len; i++) {
        var idx = i0 + i;
        if (idx >= n) break;
        if (idx < 0) continue;
        /* 봉우리까지는 빠르게 솟구치고(감속 곡선), 그 뒤로는 지수적으로 감긴다 */
        if (i < riseN) f = f0 + (fPeak - f0) * Math.pow(i / riseN, 0.55);
        else f = fEnd + (fPeak - fEnd) * Math.exp(-(i - riseN) / (0.028 * rate));
        pL += f * ratioL * scale;
        if (pL >= TBL_N) pL -= TBL_N * Math.floor(pL / TBL_N);
        ip = pL | 0; fr = pL - ip;
        sL = td[ip] + (td[ip + 1] - td[ip]) * fr;
        if (same) { sR = sL; }
        else {
          pR += f * ratioR * scale;
          if (pR >= TBL_N) pR -= TBL_N * Math.floor(pR / TBL_N);
          ip = pR | 0; fr = pR - ip;
          sR = td[ip] + (td[ip + 1] - td[ip]) * fr;
        }
        if (i < atkN) e = i / atkN;
        else if (i < holdN) e = 1;
        else e *= tauK;
        L[idx] += sL * vol * e * g[0];
        R[idx] += sR * vol * e * g[1];
      }
    }
    /* 짧게 흩뿌리는 반짝임 — 좌우로 퍼지게 */
    function sparkle(b, t0, count, base, vol, spread) {
      for (var i = 0; i < count; i++) {
        tone(b, t0 + i * 0.028 + Math.random() * 0.024, 0.1 + Math.random() * 0.1,
          base + Math.random() * 2000, vol * (0.6 + Math.random() * 0.5), 'sine', null, 0.002,
          (Math.random() - 0.5) * 2 * (spread == null ? 0.8 : spread));
      }
    }
    /* Float32 스테레오 버퍼 → 피크 정규화 PCM (AudioBuffer 재생용 원본) */
    function toPCM(b, peak) {
      var n = b.n, L = b.l, R = b.r, i, m = 0, a, v;
      for (i = 0; i < n; i++) {
        a = L[i] < 0 ? -L[i] : L[i]; if (a > m) m = a;
        a = R[i] < 0 ? -R[i] : R[i]; if (a > m) m = a;
      }
      var g = m > 0.0002 ? (peak || PCM_PEAK) / m : 1;
      var fade = Math.min(Math.floor(0.012 * b.rate), Math.floor(n / 3));
      var fin = Math.min(Math.floor(0.0015 * b.rate), Math.floor(n / 4));
      var outL = new Float32Array(n), outR = new Float32Array(n);
      for (i = 0; i < n; i++) {
        var f = 1;
        if (i > n - fade) f = (n - i) / fade;
        else if (i < fin) f = i / fin;
        v = L[i] * g * f; outL[i] = v > 1 ? 1 : (v < -1 ? -1 : v);
        v = R[i] * g * f; outR[i] = v > 1 ? 1 : (v < -1 ? -1 : v);
      }
      return { rate: b.rate, n: n, l: outL, r: outR };
    }
    /* 정규화 PCM → 16bit 스테레오 WAV blob URL (AudioContext 가 없을 때의 <audio> 폴백용) */
    function toURL(p) {
      var n = p.n, L = p.l, R = p.r, i, v;
      var size = 44 + n * 4, ab = new ArrayBuffer(size), dv = new DataView(ab);
      function str(off, s) { for (var j = 0; j < s.length; j++) dv.setUint8(off + j, s.charCodeAt(j)); }
      str(0, 'RIFF'); dv.setUint32(4, size - 8, true); str(8, 'WAVE');
      str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 2, true);
      dv.setUint32(24, p.rate, true); dv.setUint32(28, p.rate * 4, true);
      dv.setUint16(32, 4, true); dv.setUint16(34, 16, true);
      str(36, 'data'); dv.setUint32(40, n * 4, true);
      for (i = 0; i < n; i++) {
        v = L[i]; dv.setInt16(44 + i * 4, v < 0 ? v * 0x8000 : v * 0x7fff, true);
        v = R[i]; dv.setInt16(46 + i * 4, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      }
      try {
        var blob = new Blob([ab], { type: 'audio/wav' });
        if (window.URL && window.URL.createObjectURL) return window.URL.createObjectURL(blob);
      } catch (e) {}
      return '';
    }

    /* 종이 절취선 찢기 — "드르륵" (0.22~0.24초)
       0.016초 간격으로 뭉쳐 '치이익' 으로 들리던 톱니를 0.026~0.034초 간격 4~5마디로
       벌려 '드-르-륵' 이 한 칸씩 귀에 짚이게 하고, 마디마다 두꺼운 종이가 젖혀지는
       0.022초 중저역 탄성 펄스(340→140Hz / 240→110Hz)를 실어 쫀득한 탄력을 낸다.
       v(0~2): 마디 수·간격·음높이·팬을 달리한 변주 — 같은 소리가 반복되지 않는다. */
    function buildTear(v) {
      var b = buf(0.22 + v * 0.012), i, n, t, ang, last;
      var base = 2600 + v * 320, jit = 0.96 + v * 0.02;
      var times = [];
      /* ① 마디 시각을 먼저 잡아 둔다 — 섬유 소리와 바디 펄스가 같은 지점에서 터져야 '톡' 이 된다 */
      n = v === 2 ? 5 : 4;
      t = 0.004;
      for (i = 0; i < n; i++) {
        times.push(t);
        t += (0.026 + v * 0.002 + Math.random() * 0.006) * jit;
      }
      for (i = 0; i < n; i++) {
        t = times[i]; last = i === n - 1;
        ang = (Math.random() - 0.5) * 0.8;
        /* ② 종이 섬유가 끊기는 2200~3800Hz — 마디마다 조금씩 다른 결 */
        noise(b, t, 0.028 + Math.random() * 0.014, (last ? 0.68 : 0.86) + Math.random() * 0.14,
          { type: 'bandpass', f: base + Math.random() * 1100, dec: 0.011 + Math.random() * 0.005,
            atk: 0.0009, pan: ang, wide: true });
        /* ③ 톱니가 끊기는 짧은 고역 틱 */
        tone(b, t + 0.0012, 0.0075, 2300 + Math.random() * 2200, 0.16, 'square', null, 0.0006, ang * 0.5);
        /* ④ 쫀득한 바디 톡 — 절취선에서 두꺼운 종이가 젖혀지는 탄력 (340→140 / 240→110Hz) */
        tone(b, t + 0.001, 0.022, i % 2 ? 340 : 300, 0.27, 'triangle', i % 2 ? 140 : 128, 0.0015, ang * 0.8, 4);
        tone(b, t + 0.0014, 0.02, i % 2 ? 240 : 215, 0.17, 'sine', 110, 0.0015, -ang * 0.5);
      }
      /* ⑤ 종이 통 전체가 한 번 울리는 몸통 (마디 전체를 덮는 공명) */
      tone(b, 0.003, 0.075, 196 + v * 9, 0.2, 'triangle', 96, 0.003, -0.1 + v * 0.1);
      tone(b, 0.005, 0.05, 118, 0.14, 'sine', 82, 0.003, 0.12);
      /* ⑥ 섬유가 쓸리는 바스락 — 좌우를 따로 만들어 폰 스피커에서도 폭이 느껴진다 */
      noise(b, 0, 0.17, 0.24, { type: 'bandpass', f: 3000, dec: 0.055, atk: 0.003, wide: true });
      /* ⑦ 끝에 톡 남는 작은 마디 */
      noise(b, times[n - 1] + 0.026, 0.028, 0.34, { type: 'highpass', f: 4200, dec: 0.01, atk: 0.001, pan: -0.3 });
      return toPCM(b, 0.86);
    }
    /* 황금 봉인: 서브로 가슴을 울리는 더블 심장박동 + 금빛 셔머 (0.95초) */
    function buildSeal() {
      var b = buf(0.95), i;
      /* ① 두근-두근-두근 */
      thump(b, 0.0, 104, 36, 0.32, 0.9, 0);
      thump(b, 0.002, 54, 28, 0.36, 0.55, 0);
      thump(b, 0.2, 96, 33, 0.28, 0.7, 0.05);
      thump(b, 0.202, 50, 26, 0.3, 0.4, 0);
      thump(b, 0.62, 88, 30, 0.34, 0.5, -0.05);
      /* ② 따뜻한 로우패스 저역이 감싸는 느낌 */
      tone(b, 0, 0.92, 58, 0.28, 'sine', 92, 0.06, 0);
      tone(b, 0, 0.9, 116, 0.1, 'triangle', 174, 0.08, 0.22, 6);
      /* ③ 금빛 셔머 — 좌우로 흩날리는 고역 */
      for (i = 0; i < 11; i++) {
        tone(b, 0.06 + i * 0.062, 0.3 + Math.random() * 0.2, 1700 + Math.random() * 2600,
          0.09, 'sine', null, 0.01, (Math.random() - 0.5) * 1.4, 12);
      }
      /* ④ 금빛 화음 (좌우로 벌려 감싸는 입체감) */
      [261.63, 329.63, 392, 523.25].forEach(function (f, k) {
        tone(b, 0.4 + k * 0.06, 0.5, f, 0.2, 'triangle', null, 0.02, k % 2 ? 0.5 : -0.5, 6);
      });
      noise(b, 0.1, 0.8, 0.05, { type: 'highpass', f: 5200, dec: 0.4, atk: 0.15, wide: true });
      return toPCM(b, 0.93);
    }
    /* 찢어지는 순간: "뽕!" — 저역 어택 → 솟구쳤다 감기는 탄성 팝 → 벨 잔향 (lv 0~3)
       520→132Hz 로 떨어지기만 하던 '탁' 에, 110→45Hz 묵직한 배 펀치와
       165→430→220Hz '뽕!' 트랜지언트를 얹어 코르크·볼이 튕기는 쫀득한 탄성을 낸다.
       (아이폰 스피커는 200Hz 아래를 거의 못 내므로 중역 팝이 귀로 들리는 핵심이다) */
    function buildSnap(lv) {
      var b = buf(0.56 + lv * 0.1), heavy = 0.6 + lv * 0.14;
      /* ① 찢어지는 찰나의 크랙 */
      noise(b, 0, 0.045, 0.66 + lv * 0.06, { type: 'highpass', f: 3500, dec: 0.009, atk: 0.0005, wide: true });
      /* ② 묵직한 배 펀치 — 110→45Hz 아주 짧은 저역 어택이 '뽕' 의 무게를 받친다 */
      thump(b, 0, 110, 45, 0.11 + lv * 0.012, 0.8, 0);
      tone(b, 0.001, 0.06, 78, 0.4, 'sine', 38, 0.002, 0);
      /* ③ 핵심 '뽕!' — 165 → 430Hz(0.032초) 솟구쳤다 430 → 220Hz(0.09초) 감기는 탄성 팝 */
      burst(b, 0.001, 0.115, 165 + lv * 6, 430 + lv * 30, 220 + lv * 14, 0.032, 0.62, 'triangle', 0.04, 4);
      burst(b, 0.0015, 0.105, 330 + lv * 12, 860 + lv * 60, 440 + lv * 28, 0.03, 0.2, 'sine', -0.12, -4);
      /* ④ 고무줄이 튕기는 '촥' — 뒤에 살짝 깔리는 피치 드롭 */
      tone(b, 0.004, 0.12, 520 + lv * 40, 0.32, 'triangle', 132 - lv * 8, 0.0015, -0.08);
      /* ⑤ 두꺼운 티켓이 젖혀지는 몸통 */
      noise(b, 0.005, 0.2, 0.36, { type: 'bandpass', f: 1900, dec: 0.05, atk: 0.0015, wide: true });
      /* ⑥ 서브 — 가슴에 남는 여운 */
      thump(b, 0.006, 66, 30, 0.28 + lv * 0.04, 0.45 + lv * 0.1, 0);
      /* ⑦ 종이 끝단이 튕기는 짧은 크랙 (3500Hz) */
      noise(b, 0.028, 0.03, 0.34, { type: 'bandpass', f: 3500, dec: 0.008, atk: 0.0006, pan: 0.3 });
      /* ⑧ 맑은 벨 잔향 — 좌우로 번갈아 퍼진다 */
      [1046.5, 1318.51, 1567.98, 2093].forEach(function (f, k) {
        tone(b, 0.055 + k * 0.034, 0.4 + lv * 0.06, f, 0.26 - k * 0.02, 'sine', null, 0.004,
          k % 2 ? 0.32 : -0.32, 7);
      });
      if (lv >= 2) tone(b, 0.2, 0.5 + lv * 0.08, 2637, 0.16, 'sine', null, 0.01, 0.45);
      sparkle(b, 0.08, 4 + lv * 2, 2600, 0.1, 0.75);
      return toPCM(b, 0.94);
    }
    /* 등급별 팡파레 — 0: D 이하 팝 · 1: C 밝은 화음 · 2: B 금빛 브라스 · 3: A/라스트원 대서사 */
    function buildFanfare(level) {
      var b;
      if (level <= 0) {
        b = buf(0.9);
        thump(b, 0, 176, 56, 0.2, 0.55, 0);
        tone(b, 0.001, 0.13, 640, 0.18, 'triangle', 170, 0.002, 0);       /* 뽑기 손맛 킥 */
        tone(b, 0, 0.32, 783.99, 0.46, 'triangle', null, 0.004, -0.12, 5);
        tone(b, 0.005, 0.3, 783.99, 0.2, 'sine', null, 0.004, 0.14, 5);
        tone(b, 0.1, 0.44, 1046.5, 0.42, 'sine', null, 0.004, 0.12, 6);
        tone(b, 0.02, 0.26, 1567.98, 0.18, 'sine', null, 0.004, -0.36);
        tone(b, 0.2, 0.5, 1318.51, 0.28, 'triangle', null, 0.006, 0.3, 7);
        sparkle(b, 0.1, 7, 2500, 0.13, 0.85);
        return toPCM(b, 0.9);
      }
      if (level === 1) {
        b = buf(1.08);
        thump(b, 0, 158, 52, 0.24, 0.62, 0);
        tone(b, 0.001, 0.12, 620, 0.16, 'triangle', 180, 0.002, 0);
        [523.25, 659.25, 783.99].forEach(function (f, k) {
          var pan = (k - 1) * 0.42;
          tone(b, k * 0.045, 0.8, f, 0.3, 'saw', null, 0.012, pan, 8);
          tone(b, k * 0.045 + 0.006, 0.6, f, 0.14, 'triangle', null, 0.012, -pan, 8);
          tone(b, k * 0.045, 0.5, f * 2, 0.13, 'sine', null, 0.008, pan * 0.5);
        });
        tone(b, 0.28, 0.66, 1046.5, 0.3, 'triangle', null, 0.008, -0.3, 6);
        tone(b, 0.36, 0.62, 1318.51, 0.28, 'triangle', null, 0.008, 0.3, 6);
        sparkle(b, 0.3, 10, 2400, 0.13, 0.9);
        return toPCM(b, 0.92);
      }
      if (level === 2) {
        b = buf(1.4);
        thump(b, 0, 164, 48, 0.3, 0.8, 0);
        thump(b, 0.7, 146, 44, 0.34, 0.66, 0.05);
        [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, k) {
          var at = k * 0.13, pan = (k % 2 ? 0.4 : -0.4) * (k > 2 ? 1.2 : 1);
          tone(b, at, 0.52, f, 0.34, 'saw', null, 0.012, pan, 9);
          tone(b, at + 0.004, 0.42, f * 1.005, 0.16, 'triangle', null, 0.012, -pan, 9);
          tone(b, at, 0.3, f * 2, 0.14, 'sine', null, 0.008, pan * 0.6);
        });
        tone(b, 0.72, 0.64, 1567.98, 0.28, 'sine', null, 0.01, 0);
        sparkle(b, 0.62, 12, 2500, 0.13, 0.95);
        noise(b, 0.66, 0.7, 0.09, { type: 'highpass', f: 6800, dec: 0.28, atk: 0.06, wide: true });
        return toPCM(b, 0.93);
      }
      b = buf(2.05);
      [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach(function (f, k) {
        var at = k * 0.1, pan = (k % 2 ? 0.45 : -0.45);
        tone(b, at, 0.5, f, 0.32, 'saw', null, 0.012, pan, 10);
        tone(b, at + 0.003, 0.44, f * 1.004, 0.16, 'triangle', null, 0.012, -pan, 10);
        tone(b, at, 0.3, f * 2, 0.13, 'sine', null, 0.008, pan * 0.5);
      });
      var tail = 9 * 0.1;
      [261.63, 392, 523.25].forEach(function (f, k) {
        tone(b, tail, 1.0, f, 0.24, 'saw', null, 0.02, k % 2 ? 0.35 : -0.35, 9);
      });
      [1046.5, 1318.51, 1567.98, 2093].forEach(function (f, k) {
        tone(b, tail + k * 0.06, 0.95 - k * 0.1, f, 0.26, 'sine', null, 0.008, k % 2 ? 0.4 : -0.4, 6);
      });
      thump(b, 0, 170, 44, 0.44, 0.85, 0);
      thump(b, tail, 150, 40, 0.5, 0.8, 0);
      noise(b, tail, 0.95, 0.17, { type: 'highpass', f: 7000, dec: 0.4, atk: 0.05, wide: true });
      sparkle(b, tail, 18, 2600, 0.14, 1);
      return toPCM(b, 0.95);
    }
    /* 승격 1막(C상 확인): 짧고 또렷한 밝은 벨 + 반짝임 (0.66초) */
    function buildPromoC() {
      var b = buf(0.66);
      thump(b, 0, 172, 68, 0.15, 0.55, 0);
      tone(b, 0.001, 0.1, 560, 0.14, 'triangle', 200, 0.002, 0);
      tone(b, 0, 0.24, 880, 0.4, 'triangle', null, 0.004, -0.22, 6);
      tone(b, 0.06, 0.32, 1174.66, 0.34, 'sine', null, 0.004, 0.24, 6);
      tone(b, 0.14, 0.38, 1760, 0.22, 'sine', 2349.32, 0.006, -0.1);
      noise(b, 0, 0.08, 0.16, { type: 'highpass', f: 5600, dec: 0.02, atk: 0.001, wide: true });
      sparkle(b, 0.1, 6, 2600, 0.11, 0.9);
      return toPCM(b, 0.9);
    }
    /* 1차 승격(C → B): 전기 지직 + 위로 훑는 아크 + 상승 화음 (1.1초) */
    function buildPromote1() {
      var b = buf(1.1), i;
      for (i = 0; i < 7; i++) {
        noise(b, 0.004 + i * 0.026, 0.07, 0.36 + i * 0.03,
          { type: 'bandpass', f: 1200 + i * 900, dec: 0.016, atk: 0.001, pan: i % 2 ? 0.4 : -0.4, wide: true });
      }
      tone(b, 0, 0.24, 190, 0.28, 'square', 2500, 0.002, 0);
      tone(b, 0.02, 0.22, 95, 0.24, 'saw', 760, 0.004, 0);
      [329.63, 415.3, 523.25].forEach(function (f, k) {
        tone(b, 0.1 + k * 0.05, 0.55, f * 0.5, 0.26, 'saw', f, 0.01, (k - 1) * 0.4, 8);
        tone(b, 0.1 + k * 0.05, 0.42, f, 0.15, 'triangle', f * 1.5, 0.01, (1 - k) * 0.4, 8);
      });
      thump(b, 0.3, 196, 44, 0.4, 0.8, 0);
      thump(b, 0.3, 70, 30, 0.5, 0.5, 0);
      noise(b, 0.3, 0.32, 0.4, { type: 'highpass', f: 4400, dec: 0.07, atk: 0.001, wide: true });
      [659.25, 830.61, 987.77, 1318.51].forEach(function (f, k) {
        tone(b, 0.33 + k * 0.045, 0.58 - k * 0.05, f, 0.24, 'sine', null, 0.006, k % 2 ? 0.45 : -0.45, 7);
      });
      sparkle(b, 0.38, 9, 2600, 0.12, 1);
      return toPCM(b, 0.94);
    }
    /* 2차 승격(B → A·라스트원): 천둥 저음 드롭 + 번개 크랙 + 클라이맥스 팡파레 (2.3초) */
    function buildPromote2() {
      var b = buf(2.3), i;
      noise(b, 0, 0.95, 0.46, { type: 'lowpass', f: 380, dec: 0.44, atk: 0.02, wide: true });
      noise(b, 0, 0.22, 0.6, { type: 'highpass', f: 3200, dec: 0.06, atk: 0.001, wide: true });
      for (i = 0; i < 9; i++) {
        noise(b, 0.02 + i * 0.021, 0.065, 0.32 + Math.random() * 0.22,
          { type: 'highpass', f: 2600 + Math.random() * 4200, dec: 0.013, atk: 0.001,
            pan: (Math.random() - 0.5) * 1.2, wide: true });
      }
      tone(b, 0, 0.5, 150, 0.48, 'sine', 32, 0.004, 0);
      thump(b, 0, 132, 28, 0.58, 0.95, 0);
      thump(b, 0.02, 62, 24, 0.7, 0.6, 0);
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach(function (f, k) {
        tone(b, 0.16 + k * 0.072, 0.3, f * 0.5, 0.22, 'saw', f, 0.006, (k % 2 ? 0.4 : -0.4), 9);
        tone(b, 0.16 + k * 0.072, 0.22, f, 0.13, 'triangle', f * 2, 0.006, (k % 2 ? -0.4 : 0.4), 9);
      });
      var t1 = 0.7;
      [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, k) {
        tone(b, t1 + k * 0.055, 0.5, f, 0.3, 'saw', null, 0.012, (k % 2 ? 0.45 : -0.45), 10);
        tone(b, t1 + k * 0.055, 0.3, f * 2, 0.15, 'sine', null, 0.008, (k % 2 ? -0.45 : 0.45));
      });
      [1046.5, 1318.51, 1567.98, 2093, 2637].forEach(function (f, k) {
        tone(b, t1 + 0.34 + k * 0.05, 1.35 - k * 0.14, f, 0.26, 'sine', null, 0.01, (k % 2 ? 0.5 : -0.5), 6);
      });
      thump(b, t1 + 0.3, 158, 32, 0.55, 0.9, 0);
      noise(b, t1 + 0.3, 1.5, 0.17, { type: 'highpass', f: 6800, dec: 0.6, atk: 0.06, wide: true });
      sparkle(b, t1 + 0.34, 22, 2800, 0.13, 1);
      return toPCM(b, 0.96);
    }

    var BUILDERS = {
      tear0: function () { return buildTear(0); },
      tear1: function () { return buildTear(1); },
      tear2: function () { return buildTear(2); },
      seal: buildSeal,
      snap0: function () { return buildSnap(0); },
      snap1: function () { return buildSnap(1); },
      snap2: function () { return buildSnap(2); },
      snap3: function () { return buildSnap(3); },
      fanD: function () { return buildFanfare(0); },
      fanC: function () { return buildFanfare(1); },
      fanB: function () { return buildFanfare(2); },
      fanA: function () { return buildFanfare(3); },
      promoC: buildPromoC,
      promote1: buildPromote1,
      promote2: buildPromote2
    };
    /* 필요한 소리만 그때그때 합성한다(첫 화면을 붙잡지 않게). */
    function ensureKey(key) {
      if (pcm[key]) return true;
      var fn = BUILDERS[key];
      if (!fn) return false;
      try {
        pcm[key] = fn();
        /* AudioContext 가 없는 브라우저에서만 <audio> 폴백용 WAV 를 만든다 */
        if (!(window.AudioContext || window.webkitAudioContext)) urls[key] = toURL(pcm[key]);
        return true;
      } catch (e) { return false; }
    }
    /* 페이지가 뜬 뒤 한 소리씩 미리 합성해 둔다 (첫 찢기에서 끊기지 않게) */
    function prebake() {
      if (prebaked) return;
      prebaked = true;
      var i = 0;
      var step = function () {
        if (i >= KEYS.length) return;
        try { ensureKey(KEYS[i]); } catch (e) {}
        i++;
        setTimeout(step, 26);
      };
      setTimeout(step, 160);
    }
    /* WAV 마다 <audio> 요소를 만든다 (AudioContext 가 없을 때만 쓰인다) */
    function buildElements() {
      if (els.tear0 && els.tear0.length) return;
      if (!Object.keys(urls).length) return;
      var host = null;
      try {
        host = document.getElementById('kujiSoundBank');
        if (!host && document.body) {
          host = document.createElement('div');
          host.id = 'kujiSoundBank';
          host.setAttribute('aria-hidden', 'true');
          host.style.cssText = 'position:fixed;left:0;bottom:0;width:1px;height:1px;opacity:0;overflow:hidden;pointer-events:none;';
          document.body.appendChild(host);
        }
      } catch (e) { host = null; }
      KEYS.forEach(function (k) {
        if (!urls[k]) return;
        var n = /^(tear|snap)/.test(k) ? 2 : 1, i, el;
        els[k] = [];
        for (i = 0; i < n; i++) {
          try {
            el = document.createElement('audio');
            el.preload = 'auto';
            el.muted = false;
            el.setAttribute('playsinline', '');
            el.setAttribute('webkit-playsinline', '');
            el.setAttribute('aria-hidden', 'true');
            el.__key = k;
            el.src = urls[k];
            if (host) host.appendChild(el);
            try { el.load(); } catch (e2) {}
            els[k].push(el);
          } catch (e2) {}
        }
        cursor[k] = 0;
      });
    }
    /* 첫 제스처에서 모든 <audio> 요소를 무음으로 한 번 재생해 잠금을 푼다(폴백 전용). */
    function prime() {
      if (primed) return;
      var list = [], k, i;
      for (k in els) {
        if (!els.hasOwnProperty(k)) continue;
        for (i = 0; i < els[k].length; i++) list.push(els[k][i]);
      }
      if (!list.length) return;
      primeTries++;
      var seqAtStart = playSeq;
      var left = list.length, okCount = 0;
      var settle = function () {
        if (--left > 0) return;
        primed = okCount >= 4 || primeTries >= 6;
      };
      list.forEach(function (el) {
        try {
          el.muted = true;
          try { el.volume = 0; } catch (ev) {}
          try { el.pause(); } catch (e) {}
          try { el.currentTime = 0; } catch (e) {}
          var p = el.play();
          if (p && p.then) {
            p.then(function () {
              try {
                if (playSeq === seqAtStart) { el.pause(); el.currentTime = 0; el.muted = false; }
              } catch (e) {}
              htmlOk[el.__key] = true; okCount++; settle();
            }, function () {
              try { if (playSeq === seqAtStart) el.muted = false; } catch (e) {}
              htmlOk[el.__key] = false; settle();
            });
          } else {
            try { el.pause(); el.muted = false; } catch (e) {}
            htmlOk[el.__key] = true; okCount++; settle();
          }
        } catch (e) {
          try { el.muted = false; } catch (e2) {}
          htmlOk[el.__key] = false; settle();
        }
      });
    }
    /* <audio> 로 재생(폴백). 필요할 때 처음 한 번 <audio> 풀을 만든다 */
    function elPlay(key, opt) {
      if (isMuted()) return true;
      opt = opt || {};
      var pool = els[key];
      if (!pool || !pool.length) {
        try { buildElements(); } catch (e) {}
        pool = els[key];
      }
      if (!pool || !pool.length) { fallback(key, opt); return false; }
      var el = pool[cursor[key] % pool.length];
      cursor[key] = (cursor[key] + 1) % 1024;
      playSeq++;
      try { el.muted = false; } catch (e) {}
      try { el.volume = Math.max(0.01, Math.min(1, (opt.vol == null ? 1 : opt.vol) * getVolume())); } catch (e) {}
      try { el.playbackRate = Math.max(0.85, Math.min(1.35, opt.rate == null ? 1 : opt.rate)); } catch (e) {}
      try { el.pause(); } catch (e) {}
      try { el.currentTime = 0; } catch (e) {}
      var p = null;
      try { p = el.play(); } catch (e) { p = null; }
      if (!p) { fallback(key, opt); return false; }
      if (p.then) {
        p.then(function () { htmlOk[key] = true; }, function () {
          htmlOk[key] = false;
          fallback(key, opt);
        });
      }
      return true;
    }
    function fallback(key, opt) {
      if (isMuted()) return;
      opt = opt || {};
      if (key.indexOf('tear') === 0) waTear(Math.max(0, Math.min(1, ((opt.rate || 1) - 0.92) / 0.36)));
      else if (key.indexOf('snap') === 0) waSnap(Number(key.slice(4)) || 0);
      else if (key === 'seal') waSeal();
      else if (key === 'promoC') waPromoC();
      else if (key === 'promote1') waPromote1();
      else if (key === 'promote2') waPromote2();
      else waFanfare(key === 'fanA' ? 3 : key === 'fanB' ? 2 : key === 'fanC' ? 1 : 0);
    }
    /* 진동은 '소리 꺼짐'과 무관하게 울린다(무음으로 두고 손맛만 원하는 경우가 있다).
       안드로이드 크롬·삼성 인터넷만 지원. iOS 사파리는 애플 정책상 navigator.vibrate 가 없어 조용히 무시된다. */
    function buzz(pattern) {
      try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (e) {}
    }

    /* ================= 웹오디오 마스터 체인 ================= */
    function impulse(c, sec, decay) {
      var len = Math.max(1, Math.floor(c.sampleRate * sec));
      var ir = c.createBuffer(2, len, c.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var d = ir.getChannelData(ch), lp = 0;
        for (var i = 0; i < len; i++) {
          var t = i / len;
          var x = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (ch ? 1 : 0.94);
          lp += 0.22 * (x - lp);                 /* 저역이 뭉개지지 않게 살짝 하이패스 */
          d[i] = (x - lp * 0.85) * (i < 12 ? i / 12 : 1);
        }
        /* 아주 작은 방의 초기 반사 몇 개 — 손 안에서 나는 느낌의 크기 */
        var taps = ch ? [0.0021, 0.0043, 0.0091] : [0.0016, 0.0037, 0.0082];
        for (var k = 0; k < taps.length; k++) {
          var idx = Math.floor(taps[k] * c.sampleRate);
          if (idx < len) d[idx] += (k % 2 ? -0.34 : 0.42);
        }
      }
      return ir;
    }
    /* 0.78 아래는 그대로, 그 위만 부드럽게 눌러 절대 ±1 을 넘지 않게 하는 소프트 클리퍼 곡선 */
    var softCurveCache = null;
    function softCurve() {
      if (softCurveCache) return softCurveCache;
      var n = 4096, cur = new Float32Array(n), k = 0.78, i, x, a, y;
      for (i = 0; i < n; i++) {
        x = i / (n - 1) * 2 - 1;
        a = x < 0 ? -x : x;
        if (a <= k) y = x;
        else y = (x < 0 ? -1 : 1) * (k + (1 - k) * Math.tanh((a - k) / (1 - k)));
        cur[i] = y;
      }
      softCurveCache = cur;
      return cur;
    }
    function buildChain(c) {
      try {
        mixNode = c.createGain();
        mixNode.gain.value = 1;
        var masterGain = c.createGain();
        masterGain.gain.value = MASTER_GAIN * getVolume();
        var comp = null;
        if (c.createDynamicsCompressor) {
          /* 쫀득한 음압 밀도: 어택은 조금 늦춰 트랜지언트를 남기고, 릴리즈로 펀치를 되살린다 */
          comp = c.createDynamicsCompressor();
          comp.threshold.value = -20;
          comp.knee.value = 6;
          comp.ratio.value = 3;
          comp.attack.value = 0.006;
          comp.release.value = 0.15;
        }
        if (comp) {
          mixNode.connect(comp);
          var dry = c.createGain();
          dry.gain.value = 0.95;
          comp.connect(dry); dry.connect(masterGain);
          if (c.createConvolver) {
            var conv = c.createConvolver();
            conv.buffer = impulse(c, 0.24, 3.2);
            revIn = c.createGain(); revIn.gain.value = 1;
            var revOut = c.createGain(); revOut.gain.value = 0.9;
            revIn.connect(conv); conv.connect(revOut); revOut.connect(masterGain);
          }
        } else {
          mixNode.connect(masterGain);
        }
        /* 마지막에 리미터 + 소프트 클리퍼: 어떤 소리에서도 0dB 를 넘지 않게(아이폰 스피커 왜곡 방지) */
        var last = masterGain;
        if (c.createDynamicsCompressor) {
          var lim = c.createDynamicsCompressor();
          lim.threshold.value = -1.5;
          lim.knee.value = 0;
          lim.ratio.value = 20;
          lim.attack.value = 0.0005;
          lim.release.value = 0.07;
          last.connect(lim); last = lim;
        }
        if (c.createWaveShaper) {
          try {
            var sh = c.createWaveShaper();
            sh.curve = softCurve();
            sh.oversample = '2x';
            last.connect(sh); last = sh;
          } catch (e) {}
        }
        last.connect(c.destination);
        master = masterGain;
        applyVolume();
      } catch (e) { mixNode = null; revIn = null; master = null; }
    }
    function makeCtx() {
      var C = window.AudioContext || window.webkitAudioContext;
      if (!C) return null;
      if (!ctx) {
        try { ctx = new C(); } catch (e) { return null; }
        try { ctx.onstatechange = function () { running = (ctx.state === 'running'); }; } catch (e) {}
        buildChain(ctx);
      }
      if (ctx.state !== 'running' && ctx.state !== 'closed') { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    function out(c) { return mixNode || c.destination; }
    function ac() { if (isMuted()) return null; return makeCtx(); }
    function wakeCtx() {
      var c = makeCtx();
      if (!c) return;
      try {
        var p = c.resume();
        if (p && p.then) p.then(function () { running = (c.state === 'running'); warmSoon(); }, function () {});
      } catch (e) {}
      setTimeout(function () { running = !!(ctx && ctx.state === 'running'); }, 160);
      setTimeout(function () { running = !!(ctx && ctx.state === 'running'); if (running) warmSoon(); }, 480);
    }
    function unlock() {
      ambientSession();
      wakeCtx();
      /* AudioContext 가 없는 브라우저만 <audio> 를 미리 깨워 둔다 */
      if (!(window.AudioContext || window.webkitAudioContext)) prime();
      prebake();
    }

    /* ================= AudioBuffer 재생 (기본) ================= */
    function audioBuf(key) {
      if (abuf[key]) return abuf[key];
      var p = pcm[key];
      if (!p || !ctx) return null;
      try {
        var b = ctx.createBuffer(2, p.n, p.rate);
        b.getChannelData(0).set(p.l);
        b.getChannelData(1).set(p.r);
        abuf[key] = b;
        return b;
      } catch (e) { return null; }
    }
    /* 첫 제스처 뒤 한 번, 만들어 둔 PCM 을 AudioBuffer 로 옮겨 첫 재생의 끊김을 없앤다 */
    function warmSoon() {
      if (warmTimer) return;
      warmTimer = setTimeout(function () {
        warmTimer = 0;
        if (!ctx || ctx.state !== 'running') return;
        for (var i = 0; i < KEYS.length; i++) { if (pcm[KEYS[i]]) { try { audioBuf(KEYS[i]); } catch (e) {} } }
      }, 260);
    }
    /* BufferSource(→ StereoPanner) → GainNode → 믹스 + 리버브 송신.
       opt: { vol, rate, pan } — rate 는 피치와 길이를 함께 올린다(찢기 텐션). */
    function ctxPlay(key, opt) {
      if (isMuted()) return true;
      opt = opt || {};
      var c = makeCtx();
      if (!c) return false;
      if (c.state === 'suspended' || c.state === 'interrupted') { try { c.resume(); } catch (e) {} }
      var buf = audioBuf(key);
      if (!buf) return false;
      try {
        var src = c.createBufferSource();
        src.buffer = buf;
        var rate = opt.rate == null ? 1 : Math.max(0.25, Math.min(4, opt.rate));
        if (rate !== 1) { try { src.playbackRate.value = rate; } catch (e) {} }
        var v = Math.max(0.02, Math.min(1, opt.vol == null ? 1 : opt.vol));
        var g = c.createGain();
        g.gain.value = v * PCM_GAIN;
        var tail = g;
        if (opt.pan && c.createStereoPanner) {
          var pn = c.createStereoPanner();
          pn.pan.value = Math.max(-1, Math.min(1, opt.pan));
          g.connect(pn); tail = pn;
        }
        tail.connect(out(c));
        var wetAmt = WET[key.replace(/[0-9]+$/, '')] || 0;
        if (wetAmt && revIn) {
          var s = c.createGain();
          s.gain.value = wetAmt;
          tail.connect(s); s.connect(revIn);
        }
        src.connect(g);
        src.start(0);
        return true;
      } catch (e) { return false; }
    }
    /* 기본은 AudioBuffer, 안 되면 <audio>(→ 웹오디오 신스) 폴백 */
    function play(key, opt) {
      if (isMuted()) return true;
      ambientSession();
      if (ensureKey(key) && ctxPlay(key, opt)) return true;
      return elPlay(key, opt);
    }
    function noiseBuffer(c) {
      if (noiseBuf) return noiseBuf;
      var len = Math.floor(c.sampleRate * 0.6);
      noiseBuf = c.createBuffer(1, len, c.sampleRate);
      var data = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      return noiseBuf;
    }
    var noiseBuf = null;
    /* 기본 음 하나 (endFreq 로 피치 글라이드) */
    function blip(c, at, freq, dur, vol, type, endFreq, pan) {
      var v = Math.min(1, vol * WA_GAIN);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, freq), at);
      if (endFreq && endFreq !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), at + dur);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0004, v), at + Math.min(0.014, dur * 0.35));
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      var tail = g;
      if (pan && c.createStereoPanner) {
        var p = c.createStereoPanner(); p.pan.value = pan; g.connect(p); tail = p;
      }
      o.connect(g); tail.connect(out(c));
      o.start(at); o.stop(at + dur + 0.05);
    }
    function thumpWA(c, at, from, to, dur, vol) {
      var v = Math.min(1, vol * WA_GAIN);
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(Math.max(20, from), at);
      o.frequency.exponentialRampToValueAtTime(Math.max(18, to), at + dur * 0.82);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0004, v), at + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(out(c));
      o.start(at); o.stop(at + dur + 0.06);
    }
    function noiseHit(c, at, o) {
      o = o || {};
      var dur = o.dur || 0.2;
      var src = c.createBufferSource(); src.buffer = noiseBuffer(c);
      var f = c.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.Q.value = o.q == null ? 1 : o.q;
      f.frequency.setValueAtTime(o.f0 || 2000, at);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(60, o.f1), at + (o.sweep || dur * 0.8));
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0004, Math.min(1, (o.vol || 0.1) * WA_GAIN)), at + (o.attack == null ? 0.004 : o.attack));
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      src.connect(f); f.connect(g); g.connect(out(c));
      src.start(at, Math.random() * 0.3, dur + 0.06);
    }
    function sparkleWA(c, at, n, base, vol) {
      for (var i = 0; i < n; i++) blip(c, at + i * 0.026 + Math.random() * 0.02, (base || 2400) + Math.random() * 1700, 0.08 + Math.random() * 0.07, vol || 0.02, 'sine', null, (Math.random() - 0.5) * 1.2);
    }
    function heartbeat(c, at, gain) {
      thumpWA(c, at, 98, 45, 0.3, 0.2 * gain);
      thumpWA(c, at + 0.2, 84, 38, 0.26, 0.15 * gain);
      blip(c, at, 156, 0.1, 0.05 * gain, 'sine', 62);
    }
    function waTear(amount) {
      var c = ac();
      if (!c) return;
      var now = c.currentTime;
      var a = Math.max(0, Math.min(1, Number(amount) || 0));
      /* v4.1.1: 2200~3800Hz 섬유 + 340→140Hz 쫀득한 바디 톡을 같이 낸다 */
      noiseHit(c, now, {
        f0: 2200 + a * 1100 + Math.random() * 400,
        f1: 2600 + a * 1200,
        sweep: 0.03,
        q: 0.8 + a * 1.1,
        vol: 0.07 + a * 0.13,
        dur: 0.04 + Math.random() * 0.02,
        attack: 0.001
      });
      blip(c, now + 0.002, 2400 + a * 2000 + Math.random() * 1200, 0.008, 0.02 + a * 0.03, 'square');
      thumpWA(c, now, 340, 140, 0.022, 0.06 + a * 0.04);
      thumpWA(c, now, 196, 96, 0.075, 0.04 + a * 0.03);
    }
    /* '뽕!' — 피치가 솟구쳤다 감기는 탄성 팝 (웹오디오 신스 폴백) */
    function popWA(c, at, f0, fPeak, fEnd, rise, dur, vol) {
      var o = c.createOscillator(), g = c.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(Math.max(20, f0), at);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, fPeak), at + rise);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), at + dur);
      var v = Math.min(1, vol * WA_GAIN);
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0004, v), at + 0.003);
      g.gain.setValueAtTime(Math.max(0.0004, v), at + rise + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(out(c));
      o.start(at); o.stop(at + dur + 0.04);
    }
    function waSnap(level) {
      var c = ac();
      if (!c) return;
      var lv = Number(level) || 0;
      var now = c.currentTime;
      noiseHit(c, now, { type: 'highpass', f0: 3500, vol: 0.28 + lv * 0.05, dur: 0.06, attack: 0.0005 });
      noiseHit(c, now, { f0: 3000, f1: 1900, sweep: 0.2, q: 0.7, vol: 0.24, dur: 0.28 });
      thumpWA(c, now, 110, 45, 0.12, 0.3 + lv * 0.04);
      popWA(c, now + 0.001, 165 + lv * 6, 430 + lv * 30, 220 + lv * 14, 0.032, 0.12, 0.2);
      blip(c, now + 0.01, 330, 0.14, 0.1, 'sine', 140);
      noiseHit(c, now + 0.028, { f0: 3500, q: 1.2, vol: 0.1, dur: 0.05, attack: 0.001 });
      sparkleWA(c, now + 0.05, 4 + lv * 3, 2200 + lv * 250, 0.07);
      if (lv >= 2) {
        [1046.5, 1318.51, 1567.98, 2093].forEach(function (f, i) {
          blip(c, now + 0.16 + i * 0.05, f, 0.5, 0.09, 'sine');
        });
      }
    }
    function waSeal() {
      var c = ac();
      if (!c) return;
      var now = c.currentTime + 0.02;
      heartbeat(c, now, 1);
      heartbeat(c, now + 0.54, 0.82);
      var o = c.createOscillator(), g = c.createGain(), lp = c.createBiquadFilter();
      lp.type = 'lowpass'; lp.frequency.setValueAtTime(170, now);
      o.type = 'sine';
      o.frequency.setValueAtTime(56, now);
      o.frequency.linearRampToValueAtTime(96, now + 1.6);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.075 * WA_GAIN, now + 0.28);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.95);
      o.connect(lp); lp.connect(g); g.connect(out(c));
      o.start(now); o.stop(now + 2.05);
      noiseHit(c, now + 0.08, { type: 'highpass', f0: 5200, vol: 0.04, dur: 1.15, attack: 0.16 });
      for (var i = 0; i < 7; i++) {
        blip(c, now + 0.24 + i * 0.105, 1800 + Math.random() * 2400, 0.14, 0.03, 'sine');
      }
      [261.63, 329.63, 392].forEach(function (f, i) {
        blip(c, now + 0.42 + i * 0.18, f, 0.7, 0.075, 'triangle');
      });
    }
    function waPromoC() {
      var c = ac();
      if (!c) return;
      var now = c.currentTime + 0.01;
      blip(c, now, 880, 0.22, 0.09, 'triangle', null, -0.2);
      blip(c, now + 0.07, 1174.66, 0.3, 0.08, 'sine', null, 0.2);
      blip(c, now + 0.15, 1760, 0.34, 0.06, 'sine');
      thumpWA(c, now, 168, 72, 0.14, 0.16);
      sparkleWA(c, now + 0.12, 5, 2600, 0.03);
    }
    function waPromote1() {
      var c = ac();
      if (!c) return;
      var now = c.currentTime + 0.01, i;
      for (i = 0; i < 5; i++) {
        noiseHit(c, now + i * 0.03, { f0: 1200 + i * 900, f1: 2600 + i * 900, sweep: 0.03, q: 1.2, vol: 0.11, dur: 0.07, attack: 0.001 });
      }
      blip(c, now, 190, 0.22, 0.09, 'square', 2500);
      [329.63, 415.3, 523.25].forEach(function (f, k) {
        blip(c, now + 0.08 + k * 0.05, f * 0.5, 0.3, 0.06, 'sawtooth', f, (k - 1) * 0.4);
        blip(c, now + 0.08 + k * 0.05, f, 0.24, 0.035, 'triangle', f * 1.5, (1 - k) * 0.4);
      });
      thumpWA(c, now + 0.3, 190, 46, 0.35, 0.26);
      noiseHit(c, now + 0.3, { type: 'highpass', f0: 4400, vol: 0.13, dur: 0.22, attack: 0.001 });
      [659.25, 830.61, 987.77, 1318.51].forEach(function (f, k) {
        blip(c, now + 0.34 + k * 0.05, f, 0.5, 0.055, 'sine', null, k % 2 ? 0.45 : -0.45);
      });
      sparkleWA(c, now + 0.4, 7, 2600, 0.03);
    }
    function waPromote2() {
      var c = ac();
      if (!c) return;
      var now = c.currentTime + 0.01, i;
      noiseHit(c, now, { type: 'lowpass', f0: 420, f1: 160, sweep: 0.7, vol: 0.2, dur: 0.9, attack: 0.02 });
      for (i = 0; i < 7; i++) {
        noiseHit(c, now + 0.03 + i * 0.03, { type: 'highpass', f0: 2800 + Math.random() * 3600, vol: 0.1, dur: 0.07, attack: 0.001 });
      }
      thumpWA(c, now, 130, 28, 0.6, 0.34);
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach(function (f, k) {
        blip(c, now + 0.14 + k * 0.07, f * 0.5, 0.28, 0.05, 'sawtooth', f);
      });
      var t1 = now + 0.68;
      [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, k) {
        blip(c, t1 + k * 0.055, f, 0.5, 0.07, 'sawtooth', null, k % 2 ? 0.45 : -0.45);
        blip(c, t1 + k * 0.055, f * 2, 0.3, 0.03, 'sine', null, k % 2 ? -0.45 : 0.45);
      });
      [1046.5, 1318.51, 1567.98, 2093].forEach(function (f, k) {
        blip(c, t1 + 0.34 + k * 0.05, f, 1.1 - k * 0.12, 0.07, 'sine', null, k % 2 ? 0.5 : -0.5);
      });
      thumpWA(c, t1 + 0.3, 158, 34, 0.55, 0.3);
      noiseHit(c, t1 + 0.3, { type: 'highpass', f0: 6800, vol: 0.05, dur: 1.3, attack: 0.06 });
      sparkleWA(c, t1 + 0.34, 16, 2800, 0.035);
    }
    function waFanfare(level) {
      var c = ac();
      if (!c) return;
      var lv = level === true ? 3 : (level === false ? 0 : (Number(level) || 0));
      var t0 = c.currentTime + 0.05;
      if (lv <= 0) {
        blip(c, t0, 783.99, 0.18, 0.1, 'triangle');
        blip(c, t0 + 0.09, 1046.5, 0.3, 0.09, 'sine');
        sparkleWA(c, t0 + 0.12, 3, 2600, 0.03);
        return;
      }
      if (lv === 1) {
        [523.25, 659.25, 783.99].forEach(function (f, i) {
          blip(c, t0 + i * 0.06, f, 0.52, 0.08, 'sawtooth', null, (i - 1) * 0.4);
          blip(c, t0 + i * 0.06, f * 2, 0.3, 0.03, 'sine', null, (1 - i) * 0.4);
        });
        [1046.5, 1318.51].forEach(function (f, i) {
          blip(c, t0 + 0.22 + i * 0.06, f, 0.55, 0.06, 'triangle');
        });
        thumpWA(c, t0, 140, 60, 0.24, 0.18);
        sparkleWA(c, t0 + 0.3, 6, 2500, 0.03);
        return;
      }
      if (lv === 2) {
        [392, 523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) {
          var at = t0 + i * 0.105;
          blip(c, at, f, 0.44, 0.09, 'sawtooth', null, i % 2 ? 0.4 : -0.4);
          blip(c, at + 0.005, f * 2, 0.28, 0.04, 'triangle', null, i % 2 ? -0.4 : 0.4);
        });
        thumpWA(c, t0, 150, 52, 0.3, 0.22);
        thumpWA(c, t0 + 0.55, 132, 48, 0.34, 0.2);
        blip(c, t0 + 0.56, 1567.98, 0.8, 0.1, 'sine');
        sparkleWA(c, t0 + 0.5, 10, 2400, 0.035);
        return;
      }
      var rise = [261.63, 329.63, 392, 523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
      rise.forEach(function (f, i) {
        var at = t0 + i * 0.082;
        blip(c, at, f, 0.42, 0.08 + i * 0.003, 'sawtooth', null, i % 2 ? 0.45 : -0.45);
        blip(c, at + 0.004, f * 2, 0.22, 0.03, 'triangle', null, i % 2 ? -0.45 : 0.45);
      });
      var tail = t0 + rise.length * 0.082;
      [1046.5, 1318.51, 1567.98, 2093].forEach(function (f, i) {
        blip(c, tail + i * 0.07, f, 0.9, 0.09, 'sine', null, i % 2 ? 0.5 : -0.5);
      });
      thumpWA(c, t0, 170, 46, 0.42, 0.3);
      thumpWA(c, tail, 148, 42, 0.5, 0.28);
      noiseHit(c, tail, { type: 'highpass', f0: 7000, vol: 0.05, dur: 1.2, attack: 0.05 });
      sparkleWA(c, tail + 0.04, 16, 2600, 0.035);
    }

    /* ================= 바깥으로 내보내는 재생 API ================= */
    /* ---------- 손맛(진동) 패턴 (v4.1.2 안드로이드 강화) ----------
       navigator.vibrate 는 안드로이드 크롬·삼성 인터넷·엣지에만 있다. iOS 사파리는 API 자체가
       없어 buzz() 가 조용히 넘어간다(예외도 삼킨다). 배열은 [진동, 쉼, 진동, …] 밀리초 순서.
       4~18ms 딸깍에서 손에 묵직하게 남는 35~140ms 타격으로 올렸다.
       진동은 '소리 꺼짐' 토글과 분리 — 무음으로 두고 손맛만 원하는 경우가 있어 소리만 끈다. */
    var HAP_SNAP = [                        /* 탁! 뽕! 터지는 순간 — 등급별 타격 */
      [35, 20, 55],                         /* lv0  D 이하 */
      [40, 20, 75],                         /* lv1  C상 */
      [45, 20, 85, 20, 60],                 /* lv2  B상 */
      [55, 25, 110, 25, 80]                 /* lv3  A·라스트원 */
    ];
    var HAP_SEAL = [45, 140, 65, 140, 50];  /* 두근-두근 황금 봉인 */
    var HAP_PROMO_C = [35, 30, 55];         /* 승격 1막 — C상 확인 */
    var HAP_PROMOTE1 = [45, 30, 45, 25, 95];            /* 1차 승격 C → B */
    var HAP_PROMOTE2 = [65, 35, 65, 30, 140, 35, 100];  /* 2차 승격 B → A·라스트원 */
    var HAP_FAN = [                         /* 결과 팡파레 — 등급별 마무리 */
      [22, 32, 20], [35, 40, 55], [45, 35, 65, 30, 90], [60, 30, 80, 30, 110, 40, 160]
    ];
    /* 찢기: 진행도가 오를수록 길어지는 본체(14→26ms) + 꼬리 펄스(7→14ms).
       총 49ms 이하라 74ms 쓰로틀 안에서 끊기지 않고 '드르륵' 결이 이어진다. */
    function ripPattern(a) {
      var body = Math.round(14 + a * 12);
      return a > 0.5 ? [body, 9, Math.round(7 + a * 7)] : [body];
    }
    /* 찢기 진행률이 한 칸(약 11%) 넘어갈 때마다 짧은 진동 — 종이 '드드득' 찢는 리듬.
       진동 모터가 뭉개지지 않게 74ms 간격으로 제한하고, 소리와 같은 지점에서 울린다. */
    var ripStep = -1, ripAt = 0, tearSeq = 0;
    function ripBuzz(a) {
      var step = Math.floor(a * 9);
      if (step === ripStep) return;
      var now = Date.now();
      if (now - ripAt < 74) return;
      ripStep = step;
      ripAt = now;
      buzz(ripPattern(a));
    }
    /* 종이 찢기: 진행도가 오를수록 피치·세기·팬이 함께 올라간다 (0.92 → 1.28배).
       80ms 간격 — 마디(0.026~0.034초)보다 넉넉히 벌려 드래그할 때 톱니가 겹쳐
       뭉개지지 않고 "드르륵-드르륵" 이어지게 한다(진동은 ripBuzz 가 74ms 로 따로 제한). */
    function tear(amount) {
      var a = Math.max(0, Math.min(1, Number(amount) || 0));
      var now = Date.now();
      if (now - lastTick >= 80) {
        lastTick = now;
        if (!isMuted()) {
          tearSeq = (tearSeq + 1) % 3;
          play('tear' + tearSeq, {
            rate: 0.92 + a * 0.36 + (Math.random() - 0.5) * 0.04,
            vol: 0.62 + a * 0.38,
            pan: (Math.random() - 0.5) * 0.34
          });
        }
      }
      ripBuzz(a);
    }
    function snap(level) {
      var lv = Math.max(0, Math.min(3, Math.round(Number(level) || 0)));
      if (!isMuted()) play('snap' + lv, { vol: 1 });
      buzz(HAP_SNAP[lv]);
    }
    function sealCharge() {
      var now = Date.now();
      if (now - lastSeal < 700) return;
      lastSeal = now;
      if (!isMuted()) play('seal', { vol: 1 });
      buzz(HAP_SEAL);
    }
    /* 승격 연출 1막(등급 확인 첫 비트) / 1차·2차 승격 */
    function cBeat() {
      if (!isMuted()) play('promoC', { vol: 1 });
      buzz(HAP_PROMO_C);
    }
    function promote(step) {
      var s = Number(step) >= 2 ? 2 : 1;
      if (!isMuted()) play(s >= 2 ? 'promote2' : 'promote1', { vol: 1 });
      buzz(s >= 2 ? HAP_PROMOTE2 : HAP_PROMOTE1);
    }
    function fanfare(level) {
      var lv = level === true ? 3 : (level === false ? 0 : (Number(level) || 0));
      if (!isMuted()) play(lv >= 3 ? 'fanA' : lv === 2 ? 'fanB' : lv === 1 ? 'fanC' : 'fanD', { vol: 1 });
      buzz(HAP_FAN[lv]);
    }
    /* 소리 켜기 버튼: 바로 들리는 테스트음 + 손맛 확인용 짧은 진동 */
    function test(withFanfare) {
      if (isMuted()) return;
      unlock();
      play('snap1', { vol: 1 });
      buzz(HAP_SNAP[1]);
      if (withFanfare) setTimeout(function () { if (!isMuted()) play('fanC', { vol: 1 }); }, 430);
    }

    /* 첫 제스처에서 오디오 잠금 해제.
       AudioContext 는 제스처 안에서 resume() 해야 계속 살아 있으므로, 소리를 내지 않는
       resume 만 문서 전체 제스처에 걸어 둔다(누른다고 소리가 나지는 않는다). */
    try {
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) { ambientSession(); wakeCtx(); }
        else if (ctx && ctx.state === 'running') running = true;
      }, { passive: true });
    } catch (e) {}

    function hookGestures() {
      if (gestureHooked) return;
      gestureHooked = true;
      var wake = function () { ambientSession(); wakeCtx(); };
      ['pointerdown', 'touchstart', 'touchend', 'click', 'keydown'].forEach(function (ev) {
        try { document.addEventListener(ev, wake, { passive: true, capture: true }); } catch (e) {}
      });
    }

    /* 시작: 세션 타입(ambient) + 제스처 잠금 해제 + 합성은 idle 에서 조금씩 */
    try {
      ambientSession();
      hookGestures();
      prebake();
    } catch (e) {}
    try { document.addEventListener('DOMContentLoaded', function () { refreshToggle(false); }, { once: true }); } catch (e) {}

    return {
      tear: tear, snap: snap, fanfare: fanfare, sealCharge: sealCharge, test: test,
      cBeat: cBeat, promote: promote,
      unlock: unlock, buzz: buzz,
      isMuted: isMuted, setMuted: setMuted, refreshToggle: refreshToggle,
      getVolume: getVolume, setVolume: setVolume, defaultVolume: defaultVolume,
      toggle: function () { setMuted(!isMuted()); refreshToggle(false); }
    };
  })();


  /* =========================================================
     종이 티켓 찢기 · 3D 펼치기(peel) 연출
     ========================================================= */
  var PEEL_TEAR = 0.30;      /* 이 진행률까지는 절취선만 찢는다 */
  var PEEL_TEAR_PX = 34;     /* 찢겨 벌어지는 최대 간격(px) */
  var PEEL_MAX_ANGLE = 92;   /* 완전히 펼쳐졌을 때의 회전각(deg) */

  /* 찢긴 톱니(종이 이) 모양을 SVG data URI 로 만든다 */
  function teethURL(fill, teeth, vertical) {
    var n = teeth || 26, hh = 10, d, i;
    if (vertical) {
      d = 'M' + hh + ',0 L' + (hh * 0.6).toFixed(2) + ',0';
      for (i = 0; i < n; i++) d += ' L0,' + (i + 0.5).toFixed(2) + ' L' + (hh * 0.6).toFixed(2) + ',' + (i + 1).toFixed(2);
      d += ' L' + hh + ',' + n + ' Z';
    } else {
      d = 'M0,' + hh + ' L0,' + (hh * 0.6).toFixed(2);
      for (i = 0; i < n; i++) d += ' L' + (i + 0.5).toFixed(2) + ',0 L' + (i + 1).toFixed(2) + ',' + (hh * 0.6).toFixed(2);
      d += ' L' + n + ',' + hh + ' Z';
    }
    var vb = vertical ? '0 0 ' + hh + ' ' + n : '0 0 ' + n + ' ' + hh;
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" preserveAspectRatio="none">' +
      '<path d="' + d + '" fill="' + fill + '"/></svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  function drawPeelHTML(board, d) {
    var no = ('00' + d.n).slice(-3);
    return '<div class="peel-stage" id="peelStage">' +
      '<p class="result-kicker">TICKET #' + no + ' · ' + h(board.title) + '</p>' +
      '<h2 class="modal-title" id="modalTitle" style="padding-right:0">절취선을 따라 찢어서 열어주세요</h2>' +
      '<p class="modal-sub">아래로 찢으면 종이가 펼쳐지며 등급이 나와요. 중간에 놓으면 다시 덮여서 살짝 엿볼 수 있어요.</p>' +
      '<div class="peel-card" id="peelCard" role="group" aria-label="쿠지 종이 티켓">' +
        '<div class="peel-inner" aria-hidden="true">' +
          '<div class="peel-rays"></div>' +
          '<div class="peel-aura"></div>' +
          '<span class="peel-q">?</span>' +
          '<div class="peel-inner-tag"><span>MYSTERY</span><b>개봉하면 등급이 나와요</b></div>' +
        '</div>' +
        '<div class="peel-stub" aria-hidden="true">' +
          '<span class="peel-stripe"></span>' +
          '<span class="peel-stub-row"><b>쿠지킹</b><em>KUJIKING</em><span class="peel-tearlabel">✂ 절취선</span></span>' +
          '<span class="peel-stub-teeth" id="peelStubTeeth"></span>' +
        '</div>' +
        '<div class="peel-flap" id="peelFlap" role="button" tabindex="0" aria-label="종이를 아래로 찢어 개봉">' +
          '<span class="peel-teeth" id="peelTeeth" aria-hidden="true"></span>' +
          '<span class="peel-shade" aria-hidden="true"></span>' +
          '<span class="peel-seal" aria-hidden="true">미개봉</span>' +
          '<span class="peel-jp">一番くじ</span>' +
          '<span class="peel-no">#' + no + '</span>' +
          '<span class="peel-line">ONLINE KUJI · 1매 한정</span>' +
          '<span class="peel-barcode" aria-hidden="true"></span>' +
          '<span class="peel-tiny">개봉 후 교환·환불 불가 · NO. ' + no + '</span>' +
          '<span class="peel-grip"><span class="peel-grip-arrow">↓</span><span class="peel-grip-text">찢어서 열기</span></span>' +
          '<span class="peel-edge" aria-hidden="true"></span>' +
        '</div>' +
        '<span class="peel-dust" id="peelDust" aria-hidden="true"></span>' +
      '</div>' +
      '<div class="peel-meter">' +
        '<span class="peel-meter-bar" aria-hidden="true"><i id="peelMeterFill"></i></span>' +
        '<span class="peel-meter-row">' +
          '<span class="peel-meter-text" id="peelMeterText">아래로 찢어서 열기 ↓</span>' +
          '<button class="peel-sound" id="peelSound" type="button" data-action="toggle-sound" aria-pressed="true">🔊 소리 켬</button>' +
          '<span class="peel-vol"><input id="peelVolume" type="range" min="0" max="100" step="1" value="38" aria-label="효과음 볼륨"><b id="peelVolumePct">38%</b></span>' +
        '</span>' +
      '</div>' +
      '<button class="peel-fallback" type="button" data-action="peel-snap">드래그가 안 되면 바로 뜯기</button>' +
      '<p class="result-meta">' + (d.usePoints ? '굿즈 포인트 ' + fmt(board.price) + 'P 사용' : (d.couponId ? '뽑기권 1장 사용' : '사용 코드 ' + h(maskCode(d.code || '')))) + (d.demo ? ' · 체험 모드' : '') + '</p>' +
    '</div>';
  }

  var peelDrag = null;

  /* 뽑기권/코드 확인 직후: 결과를 먼저 뽑아 두고, 종이 뒤에 숨긴 채로 개봉 연출을 보여준다 */
  function enterPeel(opts) {
    var d = ui.draw;
    if (!d) return;
    /* 연타·중복 제출 방지 — 이미 뽑는 중이면 같은 쿠폰을 또 보내지 않는다 */
    if (d.step === 'peel' || d.step === 'seal' || d.step === 'promote' || d.step === 'drawing') return;
    /* 실제 뽑기 동작이 시작되는 사용자 제스처에서만 효과음 잠금을 푼다 */
    kujiSound.unlock();
    opts = opts || {};
    /* 제출 즉시 쿠폰을 사용으로 표시 — 서버 응답 전에 다음 카드를 눌러도 안전 */
    if (opts.couponId) markCouponsPending([opts.couponId]);
    ui.draw = {
      boardId: d.boardId, n: d.n, step: 'peel',
      couponId: opts.couponId || null,
      code: opts.code || null,
      usePoints: !!opts.usePoints,
      demo: !!opts.demo, busy: true, ready: false, revealing: false, result: null
    };
    renderDrawModal();
    prepareDraw();
  }

  async function prepareDraw() {
    var d = ui.draw;
    if (!d || d.step !== 'peel' || d.ready) return;
    var board = getBoard(d.boardId);
    if (!board) return;
    try {
      /* v4.4.62 — 10장 이하 순번제: 뽑기 직전에 내 차례를 서버에 확인하고 60초를 새로 받는다 */
      var tq = await queueConfirmTurn(board);
      if (!tq.ok) {
        rollbackCouponsPending([d.couponId]);
        if (ui.draw === d && d.step === 'peel') {
          d.busy = false;
          ui.draw = { boardId: d.boardId, n: d.n, step: 'source', busy: false };
          renderDrawModal();
        }
        toast(tq.message, 'err');
        return;
      }
      var res = await Backend.draw({
        boardId: board.id, n: d.n,
        couponId: d.couponId || null,
        code: d.code || null,
        usePoints: !!d.usePoints
      });
      var tuned = tierOf(board, res.grade);
      if (tuned) { res.tierImage = tuned.image || ''; res.tierDesc = tuned.desc || ''; }
      ui.pendingCode = '';
      /* 성공 — 뽑기권 낙관 표시만 확정한다. 등급·판 상태는 찢기 전까지 어디에도 반영하지 않는다 (v4.3.0) */
      settleCouponsPending([d.couponId]);
      if (!ui.draw || ui.draw !== d || d.step !== 'peel') {
        /* 화면이 닫혔거나 다른 단계로 넘어간 경우: 결과는 이미 서버·보관함에 기록됐다.
           모달이 이미 닫혔으니 배경 스포일러 걱정 없이 바로 반영한다. */
        applyDrawOpenLocally(board, d.n, res);
        toast('뽑기 완료! ' + gradeName(res.grade), 'ok');
        try { await Backend.refreshData(); renderAll(); } catch (e0) {}
        return;
      }
      d.result = res;
      d.ready = true;
      d.busy = false;
      paintPeek(d);
      updatePeelText(peelDrag ? peelDrag.p : 0);
      queueAfterDraw(getBoard(d.boardId) || board);
      /* v4.3.0 — 종이를 찢기 전에는 판 배경(티켓 칸 색/등급·등급별 남은 수·실시간 판매 내역)을
         절대 갱신하지 않는다. applyDrawOpenLocally·scheduleBackgroundRefresh 는
         실제로 결과가 공개되는 peelSnap() 시점으로 미룬다. */
    } catch (e) {
      var emsg = errMsg(e);
      /* 방금 쓴 뽑기권이 서버에 이미 '사용'으로 남아 있던 경우(다른 창·기기에서 쓴 경우 등)
         — 그 쿠폰은 확정 처리하고, 목록을 새로 받아 다음 뽑기권으로 한 번만 다시 시도한다.
         (같은 뽑기권을 또 보내 '이미 사용한 쿠폰'에서 막히는 일을 없앤다) */
      if (d.couponId && !d.retried && /이미 사용|사용할 수 없는 쿠폰/.test(emsg)) {
        d.retried = true;
        settleCouponsPending([d.couponId]);
        try {
          await Backend.refreshData();
          var nb = getBoard(d.boardId);
          var nextC = nb ? couponsFor(nb)[0] : null;
          if (nextC && ui.draw === d && d.step === 'peel') {
            d.couponId = nextC.id;
            d.busy = true;
            markCouponsPending([d.couponId]);
            prepareDraw();
            return;
          }
        } catch (e2) {}
        if (!ui.draw || ui.draw !== d || d.step !== 'peel') { toast(emsg, 'err'); return; }
        d.busy = false;
        ui.draw = { boardId: d.boardId, n: d.n, step: 'source', busy: false };
        renderDrawModal();
        toast('뽑기권 상태를 새로 고쳤어요. 다시 한 번 눌러 주세요.', 'err');
        try { await Backend.refreshData(); renderAll(); } catch (e3) {}
        return;
      }
      /* 실패한 경우에만 쿠폰 사용 표시를 되돌린다 */
      rollbackCouponsPending([d.couponId]);
      if (!ui.draw || ui.draw !== d || d.step !== 'peel') { toast(emsg, 'err'); return; }
      d.busy = false;
      ui.draw = { boardId: d.boardId, n: d.n, step: 'source', busy: false };
      renderDrawModal();
      toast(emsg, 'err');
      try { await Backend.refreshData(); renderAll(); } catch (e2) {}
    }
  }

  /* ---------- 무작위 연뽑: 실행 ---------- */
  /* 남은 번호 중에서 N개를 무작위로 고른다 (이미 팔린 번호 제외) */
  function randomTicketNumbers(board, count) {
    var sold = {};
    (board.opens || []).forEach(function (o) { sold[o.n] = true; });
    var pool = [];
    for (var n = 1; n <= board.tickets; n++) if (!sold[n]) pool.push(n);
    for (var i = pool.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, Math.max(0, Math.min(count, pool.length)));
  }

  async function startMultiDraw(pay) {
    var d = ui.draw;
    if (!d || !d.batch) return;
    /* 연뽑 연타·중복 제출 방지 */
    if (d.step !== 'source' || d.turnCheck) return;
    var board = getBoard(d.boardId);
    if (!board) return;
    /* v4.4.62 — 뽑기 직전에 내 차례를 서버에 확인 (결제 창에서 60초가 지나 차례가 넘어갔으면 여기서 멈춘다) */
    d.turnCheck = true;
    try {
      var tq = await queueConfirmTurn(board);
      if (!tq.ok) { toast(tq.message, 'err'); return; }
    } finally { d.turnCheck = false; }
    if (ui.draw !== d || d.step !== 'source') return;
    kujiSound.unlock();
    pay = pay || {};
    d.pay = {
      couponIds: pay.couponIds ? pay.couponIds.slice(0, d.count) : null,
      code: pay.code || null,
      usePoints: !!pay.usePoints,
      demo: !!pay.demo
    };
    d.demo = !!pay.demo;
    d.numbers = randomTicketNumbers(board, d.count);
    d.count = d.numbers.length;           /* 남은 번호가 모자라면 그만큼만 */
    d.results = [];
    d.error = '';
    d.step = 'drawing';
    d.busy = true;
    renderDrawModal();
    if (!d.count) {
      d.step = 'source';
      renderDrawModal();
      toast('남은 번호가 없어 뽑을 수 없어요', 'err');
      return;
    }
    /* 발라 놓은 쿠폰은 지금 바로 사용으로 표시 — 결과를 기다리지 않는다 */
    markCouponsPending(d.pay.couponIds);
    runMultiDraw();
  }

  /* 한 장씩 차례로 뽑는다. 중간에 실패하면 거기서 멈추고 성공한 결과는 그대로 남긴다.
     v4.4.46 — 통털이·연뽑 도중 다른 분이 먼저 가져간 번호는 건너뛰고 다음 번호로 넘어간다
     (서버가 재고 확인을 결제보다 먼저 하므로 뽑기권·포인트는 차감되지 않는다). */
  async function runMultiDraw() {
    var d = ui.draw;
    if (!d || d.step !== 'drawing') return;
    var board = getBoard(d.boardId);
    if (!board) {
      /* 판 정보를 못 찾아 연뽑을 시작하지 못해도 발라 둔 뽑기권은 되돌린다 */
      if (d.pay) rollbackCouponsPending((d.pay.couponIds || []).slice((d.results || []).length));
      return;
    }
    var pay = d.pay || {};
    var cidIdx = d.results.length;   /* 뽑기권은 성공한 장수만큼만 쓴다 */
    for (var i = d.results.length; i < d.numbers.length; i++) {
      if (!ui.draw || ui.draw !== d || d.step !== 'drawing') {
        /* 창을 닫으면 중단 — 아직 쓰지 않은 뽑기권은 서버에서 사용되지 않았으므로 바로 되돌린다.
           (v4.5.98 전에는 이 경로에서 '사용' 표시가 남아 보유 뽑기권이 사라진 것처럼 보였다) */
        rollbackCouponsPending(pay.couponIds ? pay.couponIds.slice(cidIdx) : []);
        return;
      }
      var no = d.numbers[i];
      var cid = pay.couponIds ? (pay.couponIds[cidIdx] || null) : null;
      try {
        var res = await Backend.draw({
          boardId: board.id, n: no,
          couponId: cid,
          code: pay.code || null,
          usePoints: !!pay.usePoints
        });
        var tuned = tierOf(board, res.grade);
        if (tuned) { res.tierImage = tuned.image || ''; res.tierDesc = tuned.desc || ''; }
        res.n = no;
        d.results.push(res);
        cidIdx++;
        if (cid) settleCouponsPending([cid]);
        /* v4.3.0 — 연뽑도 카드를 한 장씩 까기 전에는 판 상태에 반영하지 않는다 (뒤 배경 스포일러 방지) */
      } catch (e) {
        d.error = errMsg(e);
        /* 먼저 가져간 번호 — 그 장만 건너뛰고 계속 뽑는다 */
        if (/이미 판매된 번호|이미 팔린|다른 번호를 골라/.test(d.error)) {
          d.skipped = (d.skipped || 0) + 1;
          d.error = '';
          continue;
        }
        if (cid && /이미 사용|사용할 수 없는 쿠폰/.test(d.error)) {
          /* 이 뽑기권은 서버에서 이미 '사용'으로 남아 있던 것 — 되돌리면 같은 뽑기권이
             계속 다시 나오므로 확정하고, 못 쓴 뒤쪽 뽑기권만 되돌린 뒤 목록을 새로 받는다 */
          settleCouponsPending([cid]);
          if (pay.couponIds) {
            rollbackCouponsPending(pay.couponIds.slice(cidIdx + 1));
            pay.couponIds = pay.couponIds.slice(0, cidIdx + 1);
          }
          try { await Backend.refreshData(); } catch (e5) {}
          break;
        }
        /* 못 쓴 쿠폰(현재·남은 것)은 다시 사용 가능으로 되돌린다 */
        rollbackCouponsPending(pay.couponIds ? pay.couponIds.slice(cidIdx) : []);
        break;
      }
      updateMultiProgress();
      await waitMs(d.sweep ? 90 : 140);
    }
    /* v4.5.98 — 연뽑이 끝났을 때 서버에서 쓰지 않은 뽑기권(다른 분이 먼저 가져간 번호로 건너뛴 장 등)은
       화면의 '사용' 표시를 즉시 풀어 준다. 성공한 장의 뽑기권만 사용으로 확정한다.
       (전에는 5연뽑 중 2장이 번호 충돌로 건너뛰면 그 2장이 화면에서 '사용'으로 남아 사라졌다) */
    rollbackCouponsPending(pay.couponIds ? pay.couponIds.slice(cidIdx) : []);
    d.busy = false;
    await finishMultiDraw();
  }

  async function finishMultiDraw() {
    var d = ui.draw;
    if (!d || !d.batch) return;
    /* v4.4.62 — 연뽑·통털이를 마치면 차례를 반납한다 (10장 이하 순번제에서는 곧바로 다음 분께) */
    var qb = getBoard(d.boardId);
    if (qb && queueMode(qb)) queueAfterDraw(qb);
    /* 결과 화면을 먼저 띄운다. 판 배경·새로고침은 카드를 실제로 까는 시점까지 미룬다 (v4.3.0) */
    renderAll();
    /* 창이 닫혔거나 다른 화면으로 이동한 경우: 결과는 이미 서버·보관함에 기록됐다 */
    if (!ui.draw || ui.draw !== d) {
      if (d.results.length) toast('무작위 연뽑 완료 · ' + d.results.length + '장', 'ok');
      return;
    }
    if (!d.results.length) {
      d.step = 'source';
      renderDrawModal();
      toast(d.error || (d.skipped ? '다른 분이 먼저 뽑아 이번에는 뽑지 못했어요' : '뽑기에 실패했어요'), 'err');
      return;
    }

    /* 결과는 바로 보여 주지 않는다 — 봉인된 티켓 그리드에서 직접 한 장씩 개봉한다 */
    d.revealed = {};
    d.revealDelay = null;
    d.glowIdx = -1;
    d.promoIdx = -1;
    d.promoReturn = null;
    d.promoStarted = false;
    d.charging = false;
    d.result = null;
    d.best = null;
    d.n = null;
    d.step = 'reveal';
    d.revealing = false;
    renderDrawModal();
    renderAll();
    kujiSound.snap(0);          /* 티켓이 도착하는 짧고 경쾌한 소리 */
    toast(d.error
      ? (d.count + '회 연속뽑기 · ' + d.results.length + '장만 도착했어요')
      : (d.results.length + '장 도착! 카드를 눌러 개봉하세요'), d.error ? 'err' : 'ok');
  }

  function peelColor(grade) {
    var g = String(grade || '');
    if (g.toUpperCase() === 'LAST') return 'var(--gold)';
    if (/^[A-L]$/i.test(g)) return 'var(--grade-' + g.toLowerCase() + ')';
    return 'var(--yellow)';
  }

  /* 결과가 준비돼도 속지에는 아무 힌트도 주지 않는다 (상품·등급 스포일러 방지) */
  function paintPeek(d) {
    var card = $('#peelCard');
    if (!card) return;
    card.classList.add('is-ready');
    var aura = card.querySelector('.peel-aura');
    var rays = card.querySelector('.peel-rays');
    if (aura) aura.style.setProperty('--peel-glow', 'var(--gold)');
    if (rays) rays.style.setProperty('--peel-glow', 'var(--gold)');
  }

  function updatePeelText(p) {
    var fill = $('#peelMeterFill'), text = $('#peelMeterText'), card = $('#peelCard');
    var grip = $('.peel-grip-text');
    var pct = Math.round(Math.min(1, p / 0.75) * 100);
    if (fill) fill.style.width = pct + '%';
    if (text) {
      text.textContent = p >= 0.75 ? '놓으면 종이가 활짝 열려요!'
        : (p >= PEEL_TEAR ? '종이가 펼쳐지는 중 · ' + Math.round(p * 100) + '%'
        : (p > 0.02 ? '절취선을 찢는 중 · ' + Math.round(p * 100) + '%' : '아래로 찢어서 열기 ↓'));
      text.classList.toggle('is-armed', p >= 0.75);
    }
    if (card) card.classList.toggle('is-armed', p >= 0.75);
    if (grip) grip.textContent = p >= 0.75 ? '놓으면 열림!' : (p > 0.02 ? '계속 찢기' : '찢어서 열기');
  }

  function bindPeel() {
    var card = $('#peelCard'), flap = $('#peelFlap');
    if (!card || !flap) return;

    var teethEl = $('#peelTeeth'), stubTeethEl = $('#peelStubTeeth');
    if (teethEl) teethEl.style.backgroundImage = teethURL('#fffdf7', 26);
    if (stubTeethEl) stubTeethEl.style.backgroundImage = teethURL('#ffeec2', 26);
    kujiSound.refreshToggle();

    var st = { dragging: false, src: null, startX: 0, startY: 0, base: 0, p: 0, max: 1, height: 420, armed: false, tooth: 0 };
    st.height = card.getBoundingClientRect().height || 420;
    st.max = Math.max(130, st.height * 0.62);
    peelDrag = st;

    function angleOf(p) {
      if (p <= PEEL_TEAR) return 0;
      var q = (p - PEEL_TEAR) / (1 - PEEL_TEAR);
      return Math.pow(q, 0.88) * PEEL_MAX_ANGLE;
    }
    function tearOf(p) {
      return PEEL_TEAR_PX * Math.min(1, p / PEEL_TEAR);
    }

    function applyPeel(p, animate) {
      st.p = p;
      var t = tearOf(p), a = angleOf(p);
      flap.style.transition = animate ? '' : 'none';
      flap.style.transform = 'translate3d(0,' + t.toFixed(1) + 'px,0) rotateX(' + a.toFixed(2) + 'deg)';
      card.style.setProperty('--peel', p.toFixed(3));
      card.style.setProperty('--tear', Math.min(1, p / PEEL_TEAR).toFixed(3));
      card.style.setProperty('--fold', Math.min(1, a / PEEL_MAX_ANGLE).toFixed(3));
      card.style.setProperty('--peel-blur', (22 - 19 * p).toFixed(1) + 'px');
      card.style.setProperty('--peel-alpha', (0.16 + 0.84 * p).toFixed(2));
      card.style.setProperty('--peel-zoom', (1 + 0.06 * p).toFixed(3));
    }
    st.apply = applyPeel;
    applyPeel(0, false);
    updatePeelText(0);

    /* 절취선 한 칸이 끊어질 때: 종이 부스러기 + 지직 소리 */
    function dustAtTear(count, spread) {
      var layer = document.getElementById('peelDust');
      if (!layer) return;
      for (var i = 0; i < count; i++) {
        var bit = document.createElement('i');
        bit.style.left = (4 + Math.random() * 92).toFixed(1) + '%';
        bit.style.top = (46 + Math.random() * 18).toFixed(0) + 'px';
        bit.style.setProperty('--dx', ((Math.random() - 0.5) * (spread || 70)).toFixed(0) + 'px');
        bit.style.setProperty('--dy', (-4 - Math.random() * 24).toFixed(0) + 'px');
        bit.style.setProperty('--rot', ((Math.random() - 0.5) * 280).toFixed(0) + 'deg');
        bit.style.opacity = (0.5 + Math.random() * 0.5).toFixed(2);
        layer.appendChild(bit);
        (function (el) {
          setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 760);
        })(bit);
      }
    }
    st.dust = dustAtTear;

    /* --- 포인터·터치 공통 제스처 (iOS Safari 는 touch 이벤트로도 잡아 준다) --- */
    function start(x, y) {
      if (st.dragging) return false;
      if (ui.draw && ui.draw.revealing) return false;
      st.height = card.getBoundingClientRect().height || st.height;
      st.max = Math.max(130, st.height * 0.62);
      st.dragging = true;
      st.startX = x; st.startY = y; st.base = st.p;
      st.tooth = Math.floor(st.p / 0.02);
      flap.classList.add('is-dragging');
      card.classList.add('is-dragging');
      kujiSound.tear(0.2);
      return true;
    }
    function move(x, y) {
      if (!st.dragging) return;
      var dy = y - st.startY;
      var dx = x - st.startX;
      var travel = Math.max(dy, dx * 0.55);   /* 대각선으로 당겨도 찢긴다 */
      var p = Math.min(1, Math.max(0, (st.base * st.max + travel) / st.max));
      applyPeel(p, false);
      updatePeelText(p);
      var tooth = Math.floor(p / 0.02);
      if (tooth !== st.tooth) {
        st.tooth = tooth;
        kujiSound.tear(p);
        if (p < PEEL_TEAR + 0.12) dustAtTear(p < PEEL_TEAR ? 2 : 1, 60);
      }
      if (p >= 0.75 && !st.armed) {
        st.armed = true;
        kujiSound.buzz(28);      /* "놓으면 열려요" — 손끝에 남는 한 방 */
      }
      if (p < 0.72) st.armed = false;
    }
    function end(x, y) {
      if (!st.dragging) return;
      st.dragging = false;
      st.src = null;
      st.armed = false;
      flap.classList.remove('is-dragging');
      card.classList.remove('is-dragging');
      if (st.p >= 0.75) { peelSnap(); return; }
      if (Math.abs(y - st.startY) < 8 && Math.abs(x - st.startX) < 8) {
        /* 그냥 톡 눌렀을 때: 손잡이를 흔들어 "찢어서 열기"를 알려준다 */
        card.classList.add('is-hinting');
        setTimeout(function () { card.classList.remove('is-hinting'); }, 720);
      }
      applyPeel(0, true);
      updatePeelText(0);
      kujiSound.buzz(20);        /* 그냥 톡 눌렀을 때 — 찢어야 한다는 걸 진동으로도 알린다 */
    }

    card.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!start(e.clientX, e.clientY)) return;
      st.src = 'pointer';
      try { card.setPointerCapture(e.pointerId); } catch (err) {}
      if (e.cancelable) e.preventDefault();
    });
    card.addEventListener('pointermove', function (e) {
      if (st.src !== 'pointer') return;
      move(e.clientX, e.clientY);
      if (e.cancelable) e.preventDefault();
    });
    function pointerEnd(e) {
      if (st.src !== 'pointer') return;
      end(e.clientX, e.clientY);
      try { card.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    card.addEventListener('pointerup', pointerEnd);
    card.addEventListener('pointercancel', function (e) {
      /* 스크롤 제스처로 뺏겨도 찢긴 만큼은 남긴다 */
      if (st.src !== 'pointer') return;
      if (st.p >= 0.75) { peelSnap(); return; }
      pointerEnd(e);
    });

    /* iOS Safari 대비: 터치 이벤트에서 스크롤을 막고, 포인터가 없으면 이쪽이 직접 찢는다 */
    card.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      if (e.cancelable) e.preventDefault();
      if (st.src === 'pointer') return;
      var t = e.touches[0];
      if (start(t.clientX, t.clientY)) st.src = 'touch';
    }, { passive: false });
    card.addEventListener('touchmove', function (e) {
      if (e.cancelable) e.preventDefault();
      if (st.src !== 'touch' || e.touches.length !== 1) return;
      move(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });
    card.addEventListener('touchend', function (e) {
      if (e.cancelable) e.preventDefault();
      if (st.src !== 'touch') return;
      var t = e.changedTouches[0] || { clientX: st.startX, clientY: st.startY };
      end(t.clientX, t.clientY);
    }, { passive: false });
    card.addEventListener('touchcancel', function (e) {
      if (st.src !== 'touch') return;
      if (st.p >= 0.75) { peelSnap(); return; }
      end(st.startX, st.startY);
    }, { passive: false });

    flap.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); peelSnap(); }
    });
  }

  /* 75% 이상 당겨 놓으면 종이가 쫙 찢기며 결과가 나온다 */
  async function peelSnap() {
    var d = ui.draw;
    if (!d || d.step !== 'peel' || d.revealing) return;
    kujiSound.unlock();
    d.revealing = true;
    var card = $('#peelCard'), flap = $('#peelFlap');
    if (card) {
      card.classList.remove('is-dragging');
      card.classList.add('is-tearing');
      card.style.setProperty('--peel', '1');
      card.style.setProperty('--peel-blur', '0px');
      card.style.setProperty('--peel-alpha', '1');
      card.style.setProperty('--peel-zoom', '1.1');
      card.style.setProperty('--fold', '1');
    }
    if (flap) {
      var hgt = card ? (card.getBoundingClientRect().height || 420) : 420;
      flap.classList.remove('is-dragging');
      flap.style.transition = 'transform .34s cubic-bezier(.32,.9,.4,1), opacity .3s ease';
      flap.style.transform = 'translate3d(0,' + (PEEL_TEAR_PX + hgt * 0.05).toFixed(0) + 'px,0) rotateX(122deg)';
      flap.style.opacity = '0';
    }
    if (peelDrag && peelDrag.dust) peelDrag.dust(28, 180);
    var fill = $('#peelMeterFill');
    if (fill) fill.style.width = '100%';
    updatePeelText(1);
    var snapLv = gradeLevel(d.result && d.result.grade);
    kujiSound.snap(snapLv);
    /* 봉인·상위상은 종이가 뜯기는 순간 카드 전체가 황금빛으로 번쩍인다 */
    if (card && snapLv >= 1) {
      card.classList.add('is-boom');
      setTimeout(function () { if (card) card.classList.remove('is-boom'); }, 760);
    }

    var waited = 0;
    while (ui.draw === d && !d.ready && waited < 9000) { await waitMs(120); waited += 120; }
    await waitMs(340);
    if (!ui.draw || ui.draw !== d || d.step !== 'peel') return;
    if (!d.result) {
      d.revealing = false;
      toast('결과를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.', 'err');
      return;
    }
    d.busy = false;
    /* v4.3.0 — 종이가 다 찢어져 결과가 공개되는 지금, 그때서야 판 상태·배경에 반영한다 */
    var revealBoard = getBoard(d.boardId);
    if (revealBoard) applyDrawOpenLocally(revealBoard, d.n, d.result);
    scheduleBackgroundRefresh(900);
    /* B상 이상은 한 번 더 봉인을 까는 2단계 연출로 넘어간다 */
    syncPointsBalance(d.result);
    if (isSealGrade(d.result.grade)) {
      d.step = 'seal';
      d.revealing = false;
      renderDrawModal();
      renderAll();
      kujiSound.sealCharge();
      return;
    }
    d.step = 'result';
    kujiSound.fanfare(d.result.lastOneWon ? 3 : gradeLevel(d.result.grade));
    renderDrawModal();
    renderAll();
    toast(d.result.demo ? '체험 뽑기 완료!' : '뽑기 완료! ' + gradeName(d.result.grade) + codeBonusToast(d.result), 'ok');
  }

  /* =========================================================
     2단계: 황금 봉인 (B상 · A상 · 라스트원상 전용)
     ========================================================= */
  var sealDrag = null;

  /* C상 이상은 모두 2단계 황금 봉인을 한 번 더 깐다 (C/B/A/라스트원) */
  function isSealGrade(grade) {
    return gradeLevel(grade) >= 1;
  }

  function drawSealHTML(board, d) {
    var no = ('00' + d.n).slice(-3);
    var sealLv = gradeLevel(d.result && d.result.grade) >= 3 ? 3 : 2;
    var batchKicker = d.batch ? ((d.count || 1) + '장 중 상위상 감지') : '상위상 기운 감지';
    var sealSub = d.batch
      ? '이번 ' + (d.count || 1) + '장 중 <b>가장 높은 등급</b>이 황금 봉인 속에 있어요. 봉인을 찢어야 진짜 등급이 나옵니다.'
      : '종이 속에서 <b>황금 봉인</b>이 나왔어요. 봉인을 찢어야 진짜 등급이 나옵니다.';
    var sealMeta = d.batch
      ? h(board.title) + ' · #' + d.n + '번 포함 ' + (d.count || 1) + '장 · 봉인 개봉 전에는 등급이 공개되지 않아요'
      : h(board.title) + ' · ' + d.n + '번 · 봉인 개봉 전에는 등급이 공개되지 않아요';
    return '<div class="seal-stage seal-lv' + sealLv + '" id="sealStage">' +
      '<div class="seal-banner">' +
        '<p class="seal-kicker"><span class="seal-bolt">⚡</span> ' + h(batchKicker) + '</p>' +
        '<h2 class="modal-title seal-title" id="modalTitle">C상 이상 확정!</h2>' +
      '</div>' +
      '<p class="modal-sub">' + sealSub + '</p>' +
      '<div class="seal-card" id="sealCard">' +
        '<div class="seal-halo" aria-hidden="true"></div>' +
        '<div class="seal-box" id="sealBox" role="button" tabindex="0" aria-label="황금 봉인을 아래로 찢어 열기">' +
          '<span class="seal-half left" aria-hidden="true"><span class="seal-teeth" id="sealTeethL"></span></span>' +
          '<span class="seal-half right" aria-hidden="true"><span class="seal-teeth" id="sealTeethR"></span></span>' +
          '<span class="seal-seam" aria-hidden="true"></span>' +
          '<span class="seal-flash" aria-hidden="true"></span>' +
          '<span class="seal-mark" aria-hidden="true"><b>쿠지킹</b><em>SEALED</em><i>?</i></span>' +
          '<span class="seal-ticket" aria-hidden="true">NO. ' + no + '</span>' +
          '<span class="seal-dust" id="sealDust" aria-hidden="true"></span>' +
        '</div>' +
        '<span class="seal-grip"><span class="seal-grip-arrow">↓</span><span class="seal-grip-text" id="sealGripText">찢어서 열기</span></span>' +
      '</div>' +
      '<div class="seal-meter">' +
        '<span class="seal-meter-bar" aria-hidden="true"><i id="sealMeterFill"></i></span>' +
        '<span class="seal-meter-text" id="sealMeterText">아래로 찢어서 봉인을 깨세요</span>' +
      '</div>' +
      '<button class="seal-fallback" type="button" data-action="seal-snap">드래그가 안 되면 바로 열기</button>' +
      '<p class="result-meta">' + (d.demo ? '체험 모드 · ' : '') + sealMeta + '</p>' +
    '</div>';
  }

  function bindSeal() {
    var card = $('#sealCard'), box = $('#sealBox');
    if (!card || !box) return;
    var tl = $('#sealTeethL'), tr = $('#sealTeethR');
    var stage = document.getElementById('sealStage');
    var platinum = !!(stage && stage.className.indexOf('seal-lv3') >= 0);
    var toothFill = platinum ? '#8b93a8' : '#b8871f';
    if (tl) tl.style.backgroundImage = teethURL(toothFill, 30, true);
    if (tr) tr.style.backgroundImage = teethURL(toothFill, 30, true);

    var st = { p: 0, dragging: false, src: null, startX: 0, startY: 0, base: 0, max: 190, armed: false, holdTimer: null, raf: 0 };
    st.max = Math.max(120, (card.getBoundingClientRect().height || 340) * 0.55);
    sealDrag = st;

    function apply(p) {
      st.p = p;
      box.style.setProperty('--seal', p.toFixed(3));
      box.style.setProperty('--shk', (1 + p * 2.6).toFixed(2));
      var fill = $('#sealMeterFill');
      if (fill) fill.style.width = Math.round(Math.min(1, p / 0.7) * 100) + '%';
      var txt = $('#sealMeterText');
      if (txt) {
        txt.textContent = p >= 0.7 ? '놓으면 봉인이 깨져요!'
          : (p > 0.02 ? '봉인이 갈라지는 중… ' + Math.round(p * 100) + '%' : '아래로 찢어서 봉인을 깨세요');
        txt.classList.toggle('is-armed', p >= 0.7);
      }
      var grip = $('#sealGripText');
      if (grip) grip.textContent = p >= 0.7 ? '놓으면 열림!' : (p > 0.02 ? '계속 찢기' : '찢어서 열기');
      if (p >= 0.7 && !st.armed) {
        st.armed = true;
        kujiSound.tear(1);
        kujiSound.buzz(28);      /* 봉인이 거의 갈라졌다는 신호 */
      }
      if (p < 0.68) st.armed = false;
    }
    st.apply = apply;
    apply(0);

    function clearHold() { if (st.holdTimer) { clearTimeout(st.holdTimer); st.holdTimer = null; } }

    /* 누르고 있으면 봉인이 스스로 갈라진다 */
    function charge() {
      st.holdTimer = null;
      if (ui.draw && ui.draw.revealing) return;
      var t0 = 0;
      function step() {
        st.raf = 0;
        if (!ui.draw || ui.draw.step !== 'seal' || ui.draw.revealing) return;
        t0 += 16;
        var q = Math.min(1, t0 / 640);
        apply(q);
        kujiSound.tear(q);
        if (q < 1) st.raf = requestAnimationFrame(step);
        else sealSnap();
      }
      st.raf = requestAnimationFrame(step);
    }

    function start(x, y, arm) {
      if (st.dragging) return false;
      if (ui.draw && ui.draw.revealing) return false;
      st.dragging = true;
      st.startX = x; st.startY = y; st.base = st.p;
      box.classList.add('is-straining');
      kujiSound.tear(0.3);
      clearHold();
      if (arm !== false) st.holdTimer = setTimeout(charge, 620);
      return true;
    }
    function move(x, y) {
      if (!st.dragging) return;
      var dy = y - st.startY, dx = x - st.startX;
      if (Math.abs(dy) > 6 || Math.abs(dx) > 6) clearHold();
      var travel = Math.max(dy, dx * 0.4);
      var p = Math.min(1, Math.max(0, (st.base * st.max + travel) / st.max));
      if (Math.abs(p - st.p) > 0.01) kujiSound.tear(p);
      apply(p);
    }
    function end(x, y) {
      if (!st.dragging) return;
      st.dragging = false;
      st.src = null;
      box.classList.remove('is-straining');
      clearHold();
      if (st.raf) { cancelAnimationFrame(st.raf); st.raf = 0; }
      if (st.p >= 0.7) { sealSnap(); return; }
      if (Math.abs(y - st.startY) < 8 && Math.abs(x - st.startX) < 8) {
        box.classList.add('is-hinting');
        setTimeout(function () { box.classList.remove('is-hinting'); }, 700);
      }
      apply(0);
    }

    box.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (!start(e.clientX, e.clientY)) return;
      st.src = 'pointer';
      try { box.setPointerCapture(e.pointerId); } catch (err) {}
      if (e.cancelable) e.preventDefault();
    });
    box.addEventListener('pointermove', function (e) {
      if (st.src !== 'pointer') return;
      move(e.clientX, e.clientY);
      if (e.cancelable) e.preventDefault();
    });
    function pointerEnd(e) {
      if (st.src !== 'pointer') return;
      end(e.clientX, e.clientY);
      try { box.releasePointerCapture(e.pointerId); } catch (err) {}
    }
    box.addEventListener('pointerup', pointerEnd);
    box.addEventListener('pointercancel', function (e) {
      if (st.src !== 'pointer') return;
      if (st.p >= 0.7) { sealSnap(); return; }
      pointerEnd(e);
    });

    box.addEventListener('touchstart', function (e) {
      if (e.touches.length !== 1) return;
      if (e.cancelable) e.preventDefault();
      if (st.src === 'pointer') return;
      var t = e.touches[0];
      if (start(t.clientX, t.clientY)) st.src = 'touch';
    }, { passive: false });
    box.addEventListener('touchmove', function (e) {
      if (e.cancelable) e.preventDefault();
      if (st.src !== 'touch' || e.touches.length !== 1) return;
      move(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: false });
    box.addEventListener('touchend', function (e) {
      if (e.cancelable) e.preventDefault();
      if (st.src !== 'touch') return;
      var t = e.changedTouches[0] || { clientX: st.startX, clientY: st.startY };
      end(t.clientX, t.clientY);
    }, { passive: false });
    box.addEventListener('touchcancel', function (e) {
      if (st.src !== 'touch') return;
      if (st.p >= 0.7) { sealSnap(); return; }
      end(st.startX, st.startY);
    }, { passive: false });

    box.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sealSnap(); }
    });
  }

  async function sealSnap() {
    var d = ui.draw;
    if (!d || d.step !== 'seal' || d.revealing) return;
    kujiSound.unlock();
    d.revealing = true;
    if (sealDrag && sealDrag.raf) { cancelAnimationFrame(sealDrag.raf); sealDrag.raf = 0; }
    var box = $('#sealBox');
    if (box) {
      box.classList.add('is-burst');
      box.classList.remove('is-straining');
    }
    var fill = $('#sealMeterFill');
    if (fill) fill.style.width = '100%';
    var txt = $('#sealMeterText');
    if (txt) { txt.textContent = '봉인 해제!'; txt.classList.add('is-armed'); }
    /* 봉인이 깨지는 순간 — 진짜 등급이 곧 드러나므로 그 등급의 타격을 먼저 준다 */
    kujiSound.snap(gradeLevel(d.result && d.result.grade));
    var stage3 = document.getElementById('sealStage');
    if (stage3) {
      stage3.classList.add('is-burst');
      setTimeout(function () { if (stage3) stage3.classList.remove('is-burst'); }, 900);
    }
    await waitMs(620);
    if (!ui.draw || ui.draw !== d || d.step !== 'seal') return;
    if (!d.result) { d.revealing = false; return; }
    /* C·B·A·라스트원은 승격 연출(3단계)로 넘긴다 — 배지가 C → B → A 로 올라간다 */
    syncPointsBalance(d.result);
    d.step = 'promote';
    d.revealing = false;
    d.promoStarted = false;
    d.promoSkip = false;
    renderDrawModal();
    renderAll();
  }

  /* =========================================================
     3단계: 승격 연출 — C → B → A · 라스트원 대역전
     승격 중에는 등급 배지와 빛만 보여 주고, 상품 이미지는
     최종 등급의 결과 화면에서 처음 공개한다 (스포일러 없음)
     ========================================================= */
  var promoRun = null;

  function promoLabel(grade) {
    var g = pubGrade(grade);
    if (g === 'LAST') return { letter: 'L', unit: 'LAST', name: '라스트원' };
    return { letter: g, unit: '상', name: gradeName(grade) };
  }

  function drawPromoteHTML(board, d) {
    var lv = gradeLevel(d.result && d.result.grade);
    var no = ('00' + d.n).slice(-3);
    return '<div class="promo-stage" id="promoStage" data-mood="c">' +
      '<div class="promo-bg" aria-hidden="true"></div>' +
      '<div class="promo-rays" aria-hidden="true"></div>' +
      '<div class="promo-fx" id="promoFx1" aria-hidden="true"></div>' +
      '<div class="promo-fx promo-fx-2" id="promoFx2" aria-hidden="true"></div>' +
      '<div class="promo-bolts" id="promoBolts" aria-hidden="true"></div>' +
      '<div class="promo-stars" id="promoStars" aria-hidden="true"></div>' +
      '<div class="promo-flash" id="promoFlash" aria-hidden="true"></div>' +
      '<p class="promo-kicker"><span>⚡</span> 상위상 봉인 해제 · 등급 확인</p>' +
      '<div class="promo-slot">' +
        '<div class="promo-aura" aria-hidden="true"></div>' +
        '<div class="promo-ring" id="promoRing" aria-hidden="true"><i></i><i></i><i></i></div>' +
        '<div class="promo-badge is-pop" id="promoBadge" data-mood="c"><b id="promoLetter">C</b><i id="promoUnit">상</i></div>' +
      '</div>' +
      '<p class="promo-impact" id="promoImpact" role="status" aria-live="polite"></p>' +
      '<p class="promo-foot">화면을 누르면 빨리 볼 수 있어요 · ' + h(board.title) + ' ' + (d.batch ? ('무작위 ' + (d.count || 1) + '회 연속뽑기') : (no + '번')) + (d.demo ? ' · 체험 모드' : '') + '</p>' +
    '</div>';
  }

  /* 승격 대기 — 화면을 누르면(promoSkip) 지금 기다리는 간격부터 바로 줄인다 */
  function promoWait(d, ms) {
    var t = 0;
    return new Promise(function (resolve) {
      function tick() {
        if (!ui.draw || ui.draw !== d || d.step !== 'promote') { resolve(false); return; }
        var target = d.promoSkip ? Math.min(140, ms) : ms;
        if (t >= target) { resolve(true); return; }
        t += 50;
        setTimeout(tick, 50);
      }
      tick();
    });
  }

  function promoMood(mood) {
    var stage = document.getElementById('promoStage');
    if (stage) stage.setAttribute('data-mood', mood);
  }

  function promoBadge(letter, unit, mood) {
    var b = document.getElementById('promoBadge');
    var l = document.getElementById('promoLetter');
    var u = document.getElementById('promoUnit');
    var ring = document.getElementById('promoRing');
    if (l) l.textContent = letter;
    if (u) u.textContent = unit;
    if (b) {
      b.setAttribute('data-mood', mood);
      b.classList.toggle('is-last', String(unit || '').toUpperCase() === 'LAST');
      b.classList.remove('is-pop');
      void b.offsetWidth;
      b.classList.add('is-pop');
    }
    if (ring) {
      ring.classList.remove('is-on');
      void ring.offsetWidth;
      ring.classList.add('is-on');
    }
  }

  /* 화면 번쩍임 + 모달 흔들림 (zap: 1차 승격 · mega: 2차 대역전) */
  function promoFlash(kind) {
    var f = document.getElementById('promoFlash');
    if (f) {
      f.className = 'promo-flash ' + kind;
      void f.offsetWidth;
      f.classList.add('is-on');
    }
    if (modalShell) {
      modalShell.style.setProperty('--quake', kind === 'mega' ? '2' : '1.15');
      modalShell.classList.remove('is-quake');
      void modalShell.offsetWidth;
      modalShell.classList.add('is-quake');
    }
  }

  function promoBolts(n) {
    var host = document.getElementById('promoBolts');
    if (!host) return;
    for (var i = 0; i < n; i++) {
      var s = document.createElement('span');
      s.className = 'promo-bolt';
      s.style.left = (8 + Math.random() * 84).toFixed(1) + '%';
      s.style.top = (-8 + Math.random() * 42).toFixed(1) + '%';
      s.style.setProperty('--rot', (-28 + Math.random() * 56).toFixed(0) + 'deg');
      s.style.setProperty('--len', (60 + Math.random() * 120).toFixed(0) + 'px');
      s.style.animationDelay = (Math.random() * 0.16).toFixed(2) + 's';
      host.appendChild(s);
      (function (el) {
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 900);
      })(s);
    }
  }

  function promoImpact(icon, text, mood) {
    var el = document.getElementById('promoImpact');
    if (!el) return;
    el.innerHTML = (icon ? '<span class="pi-icon" aria-hidden="true">' + icon + '</span>' : '') +
      '<span class="pi-txt">' + h(text) + '</span>';
    el.setAttribute('data-mood', mood);
    el.classList.remove('is-on');
    void el.offsetWidth;
    el.classList.add('is-on');
  }

  function promoConfetti(layerId, count, colors, opt) {
    var el = document.getElementById(layerId);
    if (!el) return;
    var o = opt || {};
    el.insertAdjacentHTML('beforeend', confettiHTML(count, {
      drop: o.drop || 340, drift: o.drift || 160, spread: o.spread || .5, colors: colors
    }));
  }

  function promoStars(n) {
    var el = document.getElementById('promoStars');
    if (el) el.insertAdjacentHTML('beforeend', sparkleHTML(n, 'promo-star'));
  }

  function promoClearFx() {
    ['promoFx1', 'promoFx2', 'promoStars'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.innerHTML = '';
    });
  }

  function finishPromotion(d) {
    if (!ui.draw || ui.draw !== d || d.step !== 'promote') return;
    promoRun = null;
    d.revealing = false;
    /* 연뽑 그리드에서 넘어온 승격: 클라이맥스 뒤에 당첨 상품(피규어 사진·상품명)을 확실히 보여 준다 */
    if (d.batch && d.promoReturn === 'reveal') {
      if (d.result) {
        var pBoard = getBoard(d.boardId);
        if (pBoard) applyDrawOpenLocally(pBoard, d.result.n, d.result);
      }
      var gi = d.promoIdx;
      if (!d.revealed) d.revealed = {};
      if (gi != null && gi >= 0) { d.revealed[gi] = true; d.glowIdx = gi; d.lastOpenIdx = gi; }
      if (d.result) d.n = d.result.n;
      d.promoReturn = null;
      d.promoIdx = -1;
      d.promoStarted = false;
      d.charging = false;
      d.spotlight = true;
      d.step = 'spotlight';
      renderDrawModal();
      renderAll();
      return;
    }
    d.step = 'result';
    renderDrawModal();
    renderAll();
    if (d.batch) {
      toast(d.error ? (d.count + '회 연속뽑기 · ' + d.results.length + '장만 완료') : (d.count + '회 연속뽑기 완료!'), d.error ? 'err' : 'ok');
      return;
    }
    var g = String((d.result && d.result.grade) || '').toUpperCase();
    toast(d.result && d.result.demo ? '체험 뽑기 완료!' : '뽑기 완료! ' + (g === 'LAST' ? '라스트원' : gradeName(d.result.grade)) + codeBonusToast(d.result), 'ok');
  }

  async function runPromotion(d) {
    var stage = document.getElementById('promoStage');
    if (!stage || !d.result) return;
    var lv = gradeLevel(d.result.grade);
    var fin = promoLabel(d.result.grade);
    var alive = function () { return !!(ui.draw === d && d.step === 'promote'); };

    /* 1막 — C상 확인 (실제 C상이면 여기서 끝, B·A 는 승격을 위한 속임수 단계) */
    promoMood('c');
    promoBadge('C', '상', 'c');
    promoConfetti('promoFx1', lv >= 2 ? 14 : 24, ['#8b7cff', '#5b8bff', '#b7a6ff', '#8ee3ff', '#ffd8ff', '#ffffff'], { drop: 320, drift: 130, spread: .38 });
    promoStars(lv >= 2 ? 6 : 11);
    kujiSound.cBeat();

    if (lv <= 1) {
      if (!(await promoWait(d, 240)) || !alive()) return;
      promoImpact('✨', 'C상!', 'c');
      promoConfetti('promoFx1', 20, ['#a99cff', '#5b8bff', '#8ee3ff', '#ffffff'], { drop: 360, drift: 170, spread: .5 });
      kujiSound.fanfare(1);
      if (!(await promoWait(d, 1250)) || !alive()) return;
      return finishPromotion(d);
    }

    /* v3.9.7 — C상으로 한 번 더 곱씹는 텀 ("어? C상인가?") */
    if (!(await promoWait(d, 1300)) || !alive()) return;

    /* 2막 — C → B 승격 */
    promoMood('b');
    kujiSound.promote(1);
    promoFlash('zap');
    promoBolts(lv >= 3 ? 5 : 4);
    promoImpact('⚡', '승격! B상!', 'b');
    /* v3.9.7 — B상 승격이 몸에 익을 때까지 버티는 텀 */
    if (!(await promoWait(d, 1400)) || !alive()) return;
    promoBadge('B', '상', 'b');
    promoConfetti('promoFx1', 24, ['#ff8a3d', '#ff2d20', '#ffb703', '#fff3c4', '#ffffff'], { drop: 350, drift: 170, spread: .5 });
    promoConfetti('promoFx2', 16, ['#ffd166', '#ff7a1a', '#ff3b30', '#ffffff'], { drop: 400, drift: 200, spread: .55 });
    promoStars(10);
    kujiSound.fanfare(2);

    if (lv <= 2) {
      if (!(await promoWait(d, 1450)) || !alive()) return;
      return finishPromotion(d);
    }

    if (!(await promoWait(d, 460)) || !alive()) return;

    /* 3막 — B → A · 라스트원 대역전 */
    promoMood('a');
    kujiSound.promote(2);
    promoFlash('mega');
    promoBolts(10);
    promoImpact('🔥', fin.unit === 'LAST' ? '대역전!! 라스트원!' : '대역전!! A상!', 'a');
    /* v3.9.7 — 대역전 임팩트는 짧게 끊고, 결과 카드 전에 길게 잡아둔다 */
    if (!(await promoWait(d, 350)) || !alive()) return;
    promoClearFx();
    promoBadge(fin.letter, fin.unit, 'a');
    promoConfetti('promoFx1', 30, ['#ffd51e', '#f5b800', '#ff3b30', '#12a87a', '#3d7bfd', '#a855f7', '#ffffff'], { drop: 380, drift: 190, spread: .55 });
    promoConfetti('promoFx2', 26, ['#ffe9a8', '#ffffff', '#ff7ac8', '#8ee3ff', '#ffd51e'], { drop: 430, drift: 220, spread: .6 });
    promoStars(30);
    kujiSound.fanfare(3);
    if (!(await promoWait(d, 1700)) || !alive()) return;
    return finishPromotion(d);
  }

  function bindPromote(d) {
    var stage = document.getElementById('promoStage');
    if (!stage || !d) return;
    if (!d.promoStarted) {
      d.promoStarted = true;
      d.promoSkip = false;
      stage.addEventListener('click', function () {
        if (ui.draw === d && d.step === 'promote') d.promoSkip = true;
      });
      promoRun = d;
      runPromotion(d);
      return;
    }
    /* 다시 그려졌을 때(회전·재렌더) 는 타임라인을 새로 시작하지 않는다 */
  }

  /* =========================================================
     당첨 연출 — 상위 등급은 빛줄기·후광·폭죽, 하위 등급은 깔끔한 팝인
     ========================================================= */
  /* 0: D~L 깔끔 · 1: C 블루/바이올렛 · 2: B 골드 · 3: A·라스트원 플래티넘/무지개 */
  function gradeLevel(grade) {
    var g = pubGrade(grade);
    if (g === 'LAST' || g === 'A') return 3;
    if (g === 'B') return 2;
    if (g === 'C') return 1;
    return 0;
  }
  function isEpicGrade(grade) { return gradeLevel(grade) >= 1; }
  var REVEAL_CONF = [0, 20, 72, 120];
  var REVEAL_SPARK = [4, 10, 34, 56];

  function confettiHTML(count, opts) {
    opts = opts || {};
    var colors = opts.colors || ['#ffd51e', '#ff7a1a', '#ef3b2d', '#12a87a', '#3d7bfd', '#f5b800'];
    var n = count || 26;
    var out = '';
    for (var i = 0; i < n; i++) {
      out += '<span class="confetti" style="left:' + Math.round(Math.random() * 100) + '%;background:' + colors[i % colors.length] +
        ';width:' + (6 + Math.round(Math.random() * 6)) + 'px;height:' + (10 + Math.round(Math.random() * 8)) + 'px' +
        ';animation-delay:' + (Math.random() * (opts.spread || .5)).toFixed(2) + 's;animation-duration:' + (2.4 + Math.random() * 1.3).toFixed(2) + 's' +
        ';--dx:' + Math.round((Math.random() - .5) * (opts.drift || 160)) + 'px;--h:' + Math.round(opts.drop || 340) + 'px;--rot:' + Math.round(360 + Math.random() * 540) + 'deg"></span>';
    }
    return out;
  }

  function sparkleHTML(n, cls) {
    var out = '';
    for (var i = 0; i < n; i++) {
      out += '<span class="' + (cls || 'rv-spark') + '" style="left:' + (4 + Math.random() * 92).toFixed(1) + '%;top:' + (3 + Math.random() * 66).toFixed(1) +
        '%;font-size:' + (9 + Math.random() * 13).toFixed(0) + 'px;animation-delay:' + (Math.random() * 1.8).toFixed(2) + 's">✦</span>';
    }
    return out;
  }

  function isPointPrize(r) {
    if (!r) return false;
    /* v4.6.39 — 당첨 기록에 상태가 있으면 그걸로 판단한다.
       P상이 실물(일반등급카드)인 판은 item_status='보관중' 이므로 실물로 다룬다. */
    if (r.itemStatus) return r.itemStatus === '포인트지급';
    return String(r.grade || '').toUpperCase() === 'P';
  }

  /* 결제·당첨으로 바뀜 포인트 잔액을 서버 응답값으로 맞춘다 (헤더·마이페이지에 바로 반영) */
  function syncPointsBalance(r) {
    if (!r || r.pointsBalance == null) return;
    var u = me();
    if (!u) return;
    var next = Number(r.pointsBalance);
    if (isNaN(next)) return;
    var prev = Number(u.points) || 0;
    u.points = next;
    var pEl = $('#userPoints');
    if (pEl) {
      pEl.textContent = fmt(next) + 'P';
      if (next !== prev) {
        pEl.classList.remove('is-bump');
        void pEl.offsetWidth;
        pEl.classList.add('is-bump');
        setTimeout(function () { try { pEl.classList.remove('is-bump'); } catch (e) {} }, 1200);
      }
    }
    var mp = $('#myPointsStat');
    if (mp) mp.textContent = fmt(next) + 'P';
  }

  /* P상 당첨 카드: 실물 배송이 없으므로 보관함 안내 대신 포인트 적립 안내를 보여준다
     v4.2.6 — 포인트로 뽑기는 없어졌다. 모은 P는 굿즈샵에서 굿즈로 교환한다. */
  function pointResultHTML(board, d, r) {
    var pts = Number(r.points) || 0;
    var user = me();
    var bal = user ? (Number(user.points) || 0) : 0;
    var price = Math.max(0, Number(board.price) || 0);

    var sparks = '';
    for (var i = 0; i < 12; i++) {
      sparks += '<span class="pc-spark" style="left:' + (6 + Math.random() * 88).toFixed(1) + '%;top:' + (4 + Math.random() * 70).toFixed(1) +
        '%;font-size:' + (8 + Math.random() * 10).toFixed(0) + 'px;animation-delay:' + (Math.random() * 1.4).toFixed(2) + 's">✦</span>';
    }

    var wallet = user
      ? '<div class="pc-wallet"><span>보유 포인트</span><b>' + fmt(bal) + 'P</b></div>' +
        '<div class="pc-goods">' +
          '<span class="pc-goods-copy">모은 P로 <b>포인트 뽑기</b>와 <b>굿즈샵 교환</b> 둘 다 할 수 있어요.' +
            (price > 0 ? '<br>1장 값 <b>' + fmt(price) + 'P</b>만큼 모으면 바로 1장 뽑기!' : '') + '</span>' +
          '<button class="btn btn-gold btn-sm" data-action="go-goods">굿즈샵 보기</button>' +
        '</div>'
      : '<div class="pc-guest">로그인하지 않아 포인트가 계정에 쌓이지 않았어요. 로그인하고 뽑으면 적립된 포인트로 포인트 뽑기·굿즈 교환을 할 수 있어요.</div>';

    return '<div class="result-wrap is-point">' +
      '<div class="pc-stage" id="revealStage">' +
        '<span class="pc-sparks" aria-hidden="true">' + sparks + '</span>' +
        '<div class="pc-coin" aria-hidden="true"><b>P</b><i>상</i></div>' +
        '<p class="pc-kicker">POINT PRIZE · P상</p>' +
        '<h3 class="pc-title">굿즈 포인트 <em>+' + fmt(pts) + 'P</em> 적립!</h3>' +
        '<p class="pc-desc">보유 포인트에 바로 적립됐어요!<br>모은 P는 포인트 뽑기와 굿즈샵 교환에 쓸 수 있어요.</p>' +
        wallet +
        codeBonusHTML(r.bonusPoints) +
        '<p class="remaining-line">남은 번호 <b>' + fmt(r.remaining) + '</b>장' + (r.remaining === 0 ? ' · 이 판은 전량 소진되었습니다' : '') + '</p>' +
        lastOneBannerHTML(r, board) +
        '<p class="result-meta">' + h(board.title) + ' · ' + d.n + '번' + (r.demo ? ' · 체험 코드 사용' : '') + '</p>' +
        '<div class="modal-actions">' +
          '<button class="btn btn-dark" data-action="close-modal">확인</button>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  /* =========================================================
     라스트원상(LAST ONE) — 판의 마지막 1장을 뽑은 사람에게 추가 지급되는 상
     ========================================================= */
  function lastOneOf(r, board) {
    if (!r) return null;
    var won = !!r.lastOneWon || String(r.grade || '').toUpperCase() === 'LAST' || !!r.isLast;
    if (!won) return null;
    return {
      label: r.lastOneLabel || (board && board.lastOneLabel) || '라스트원상',
      image: r.lastOneImage || (board && board.lastOneImage) || '',
      desc: r.lastOneDesc || (board && board.lastOneDesc) || '',
      name: r.lastOneWinnerName || ''
    };
  }

  function lastOneBannerHTML(r, board, opt) {
    var lo = lastOneOf(r, board);
    if (!lo) return '';
    opt = opt || {};
    var img = lo.image
      ? '<img src="' + h(coverSrc(lo.image)) + '" alt="' + h(lo.label) + '" loading="lazy" decoding="async">'
      : '<span class="lw-thumb-empty">★</span>';
    return '<div class="last-win' + (opt.big ? ' is-big' : '') + '">' +
        '<span class="lw-crown" aria-hidden="true">🏆</span>' +
        '<span class="lw-body">' +
          '<span class="lw-kicker">LAST ONE BONUS · 라스트원상 당첨</span>' +
          '<b class="lw-label">' + h(lo.label) + '</b>' +
          (lo.desc ? '<small>' + h(lo.desc) + '</small>' : '') +
          '<small class="lw-hold">' + (me() ? '내 보관함에 함께 담겼어요 · 배송 신청은 내 보관함에서' : '로그인 후 뽑았다면 보관함에 함께 담겼어요') + '</small>' +
        '</span>' +
        '<span class="lw-media">' + img + '</span>' +
      '</div>';
  }

  /* 라스트원 당첨 순간 한 번만 폭죽을 터뜨린다 (재렌더마다 반복하지 않도록) */
  function lastConfettiBurst(count) {
    if (!modalPanel) return;
    var host = document.createElement('div');
    host.className = 'last-burst';
    host.setAttribute('aria-hidden', 'true');
    host.innerHTML = confettiHTML(count || 34, {
      drop: 460, drift: 250, spread: .9,
      colors: ['#ffd51e', '#f5b800', '#fff3b0', '#ffffff', '#ff7ac8', '#8ee3ff']
    });
    modalPanel.appendChild(host);
    setTimeout(function () { if (host.parentNode) host.parentNode.removeChild(host); }, 4200);
  }

  /* =========================================================
     v4.5.26 — 라스트원상 대폭죽 쇼 (화면 전체)
     ---------------------------------------------------------
     · 결과 모달(modal-shell)의 overflow 클립에 갇히지 않도록 body 에
       fixed 캔버스 한 장을 띄우고 좌·우·중앙·상단에서 3~4연타로 터뜨린다.
     · 황금·코랄·보라·하늘색 별·리본 파티클을 섞고, 중앙에는 골드/레드
       플래시 글로우를 겹친다. 효과음(팡파르)은 기존 것을 그대로 쓰고
       첫 발사만 반 박자 늦춰 소리와 겹치지 않게 한다.
     · iPhone 사파리 버벅임 방지: 파티클 상한·수명 상한, dpr 2 상한,
       프레임당 잔상 1회 + 꼬리 선 1회, 그리고 모달을 닫거나 다른 창을
       열면 즉시 rAF·타이머·캔버스를 모두 정리한다.
     ========================================================= */
  var KJFW_PALETTES = [
    ['#ffd21e', '#ffb300', '#fff0a8', '#ff8a1e'],   /* 골드 */
    ['#ff4d3d', '#ff7a1a', '#ffb199', '#ffcf3d'],   /* 코랄 */
    ['#9b5cf6', '#c084fc', '#e0aaff', '#7c3aed'],   /* 보라 */
    ['#22c3f5', '#7bdcff', '#b6ecff', '#38bdf8'],   /* 하늘 */
    ['#ffd21e', '#fff3b0', '#ff9d2e', '#ff4d3d']    /* 피날레 금빛 */
  ];
  var KJFW_MAX = 320;
  var kjFw = null;

  function kjFwStop() {
    var f = kjFw;
    if (!f) return;
    kjFw = null;
    if (f.raf) { try { cancelAnimationFrame(f.raf); } catch (e) {} }
    (f.timers || []).forEach(function (t) { try { clearTimeout(t); } catch (e) {} });
    if (f.onResize) { try { window.removeEventListener('resize', f.onResize); } catch (e) {} }
    var cv = f.canvas;
    if (cv && cv.parentNode) { try { cv.width = 0; cv.height = 0; } catch (e) {} }
    if (f.layer && f.layer.parentNode) { try { f.layer.parentNode.removeChild(f.layer); } catch (e) {} }
    f.parts = []; f.ctx = null; f.canvas = null; f.layer = null;
  }

  function kjFwBurst(f, cx, cy, count, colors, power) {
    var room = KJFW_MAX - f.parts.length;
    var n = Math.max(0, Math.min(count || 40, room));
    var pw = power || 1;
    /* 터지는 순간의 밝은 심지 + 십자 섬광 — 폭죽이 '펑' 하고 맺히는 중심 */
    if (n > 8) {
      f.parts.push({
        x: cx, y: cy, px: cx, py: cy, vx: 0, vy: 0, g: 0, drag: 1,
        age: 0, life: 240, size: 15 * pw, color: colors[0], shape: 'core',
        tw: 0, wob: 0
      });
      f.parts.push({
        x: cx, y: cy, px: cx, py: cy, vx: 0, vy: 0, g: 0, drag: 1,
        age: 0, life: 300, size: 30 * pw, color: colors[0], shape: 'flare',
        tw: Math.random() * .8, wob: 0
      });
      /* 터진 자리에서 퍼져 나가는 둥근 파문 — 불꽃놀이 형태를 만든다 */
      f.parts.push({
        x: cx, y: cy, px: cx, py: cy, vx: 0, vy: 0, g: 0, drag: 1,
        age: 0, life: 520, size: 22 * pw, color: colors[1] || colors[0], shape: 'ring',
        tw: 0, wob: 0
      });
    }
    for (var i = 0; i < n; i++) {
      var a = (i / n) * Math.PI * 2 + Math.random() * .22;
      var r = Math.random();
      var shape = r < .26 ? 'star' : (r < .42 ? 'ribbon' : 'spark');
      var sp = (.16 + Math.random() * .28) * pw * (shape === 'ribbon' ? .82 : (shape === 'star' ? 1.05 : 1));
      var life = 950 + Math.random() * 850;
      f.parts.push({
        x: cx, y: cy, px: cx, py: cy,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        g: shape === 'ribbon' ? .00030 : .00022,
        drag: .9984,
        age: 0, life: life,
        size: shape === 'ribbon' ? 3 + Math.random() * 2.2 : 1.7 + Math.random() * 1.9,
        color: colors[i % colors.length],
        shape: shape,
        tw: Math.random() * 6.28,
        wob: shape === 'ribbon' ? .5 + Math.random() * .8 : 0
      });
    }
  }

  function kjFwFrame(now) {
    var f = kjFw;
    if (!f || !f.ctx) return;
    var dt = f.last ? Math.min(32, Math.max(8, now - f.last)) : 16;
    f.last = now;
    var ctx = f.ctx;
    /* 잔상 — 짧게 남겨 폭죽 섭리가 또렷하게 보이게 */
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = 'rgba(0,0,0,.30)';
    ctx.fillRect(0, 0, f.w, f.h);
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    var alive = [];
    var parts = f.parts;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.age += dt;
      if (p.age >= p.life) continue;
      if (p.shape === 'core') {
        /* 폭발 중심의 빛명어리 */
        var ck = 1 - p.age / p.life;
        var cr = p.size * (.5 + (1 - ck) * 1.4);
        var cg = null;
        try {
          cg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, cr);
          cg.addColorStop(0, 'rgba(255,255,255,' + (ck * .95).toFixed(3) + ')');
          cg.addColorStop(.45, p.color);
          cg.addColorStop(1, 'rgba(0,0,0,0)');
        } catch (e) { cg = null; }
        if (cg) {
          ctx.globalAlpha = Math.min(1, ck * 1.1);
          ctx.fillStyle = cg;
          ctx.beginPath();
          ctx.arc(p.x, p.y, cr, 0, Math.PI * 2);
          ctx.fill();
        }
        alive.push(p);
        continue;
      }
      if (p.shape === 'ring') {
        var rk = 1 - p.age / p.life;
        var rad = p.size * (.35 + (1 - rk) * 4.2);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = rk * .42;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.4 * rk + .4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rad, 0, 6.2832);
        ctx.stroke();
        alive.push(p);
        continue;
      }
      if (p.shape === 'flare') {
        /* 별 모양 섬광 — 터진 자리에서 십자로 뻗는 빛 */
        var fk = 1 - p.age / p.life;
        var len = p.size * (.55 + (1 - fk) * 1.25);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fk * .92;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2.2 * fk + .6;
        ctx.beginPath();
        for (var q = 0; q < 4; q++) {
          var ang = q * Math.PI / 2 + p.tw;
          ctx.moveTo(p.x + Math.cos(ang) * len * .16, p.y + Math.sin(ang) * len * .16);
          ctx.lineTo(p.x + Math.cos(ang) * len, p.y + Math.sin(ang) * len);
        }
        ctx.stroke();
        alive.push(p);
        continue;
      }
      p.px = p.x; p.py = p.y;
      var d = Math.pow(p.drag, dt);
      p.vx *= d; p.vy *= d;
      p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.wob) p.x += Math.sin((p.age + p.tw) * .012) * p.wob * .6;
      var k = 1 - p.age / p.life;
      var alpha = Math.pow(k, .62) * (.72 + .28 * Math.sin(p.age * .045 + p.tw));
      if (alpha <= .03 || p.y > f.h + 40) { alive.push(p); continue; }
      /* 꼬리 — 얇은 잔광선 (황금·코랄·보라·하늘색) */
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(.5, alpha * .45);
      ctx.strokeStyle = p.color;
      ctx.lineWidth = p.size * (p.shape === 'ribbon' ? 1.7 : 1);
      ctx.beginPath();
      /* 꼬리를 진행 방향으로 길게 — 점이 아니라 '불티 줄기'로 보이게 */
      ctx.moveTo(p.x - p.vx * (p.shape === 'ribbon' ? 26 : 58), p.y - p.vy * (p.shape === 'ribbon' ? 26 : 58));
      ctx.lineTo(p.x, p.y);
      if (p.shape === 'star') {
        var s2 = p.size * (1.4 + k * 2.2);
        ctx.moveTo(p.x - s2, p.y); ctx.lineTo(p.x + s2, p.y);
        ctx.moveTo(p.x, p.y - s2); ctx.lineTo(p.x, p.y + s2);
      }
      ctx.stroke();
      /* 빛알 — 동그란 불티 */
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.min(.9, alpha * 1.1);
      ctx.fillStyle = p.color;
      var rr = p.size * (p.shape === 'ribbon' ? 1.1 : .85) * (.75 + k * .45);
      ctx.beginPath();
      ctx.arc(p.x, p.y, rr, 0, 6.2832);
      ctx.fill();
      alive.push(p);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    f.parts = alive;
    if (f.parts.length || f.pending > 0) {
      f.raf = requestAnimationFrame(kjFwFrame);
      return;
    }
    /* 다 터졌다 — 잔상을 지우고 짧게 남겼다가 조용히 걷는다 */
    f.raf = 0;
    try { ctx.clearRect(0, 0, f.w, f.h); } catch (e) {}
    f.timers.push(setTimeout(function () { kjFwStop(); }, 320));
  }
  function kjFwShow() {
    kjFwStop();
    var reduce = false;
    try { reduce = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}
    var layer = document.createElement('div');
    layer.className = 'kj-fw';
    layer.setAttribute('aria-hidden', 'true');
    layer.innerHTML = '<canvas class="kj-fw-canvas"></canvas>' +
      '<span class="kj-fw-flash"></span>' +
      '<span class="kj-fw-flash is-red"></span>';
    document.body.appendChild(layer);

    var f = {
      layer: layer, canvas: layer.querySelector('.kj-fw-canvas'), ctx: null,
      parts: [], timers: [], raf: 0, pending: 0, last: 0, w: 0, h: 0, onResize: null
    };
    try { f.ctx = f.canvas.getContext('2d'); } catch (e) { f.ctx = null; }
    kjFw = f;

    /* 움직임 최소화 설정이면 폭죽은 건너뛰고 플래시만 */
    if (reduce || !f.ctx) {
      f.timers.push(setTimeout(function () { kjFwStop(); }, 1900));
      return;
    }

    function size() {
      if (!kjFw || kjFw !== f) return;
      var w = window.innerWidth || 390;
      var h = window.innerHeight || 844;
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      f.w = w; f.h = h;
      f.canvas.width = Math.round(w * dpr);
      f.canvas.height = Math.round(h * dpr);
      f.canvas.style.width = w + 'px';
      f.canvas.style.height = h + 'px';
      if (f.ctx && f.ctx.setTransform) f.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    size();
    f.onResize = function () { try { size(); } catch (e) {} };
    try { window.addEventListener('resize', f.onResize); } catch (e) {}

    /* 3~4연타 발사 — [지연ms, x비율, y비율, 파티클수, 팔레트, 세기] */
    var VOL = [
      [60,   .16, .30, 38, 0, 1.15],
      [150,  .84, .28, 38, 1, 1.15],
      [280,  .50, .12, 34, 2, 1.1],
      [430,  .30, .50, 28, 3, 1],
      [640,  .12, .20, 34, 0, 1.1],
      [720,  .88, .42, 34, 1, 1.1],
      [880,  .50, .56, 30, 0, 1],
      [1080, .72, .16, 34, 3, 1.15],
      [1160, .28, .56, 30, 0, 1.05],
      [1280, .50, .28, 36, 2, 1.1],
      [1580, .20, .40, 32, 1, 1.1],
      [1660, .80, .18, 32, 2, 1.1],
      [1950, .50, .10, 40, 4, 1.25],
      [2150, .12, .52, 28, 0, 1.05],
      [2230, .88, .56, 28, 1, 1.05],
      [2480, .36, .16, 30, 3, 1],
      [2560, .64, .36, 30, 0, 1],
      [2820, .50, .44, 34, 4, 1.1]
    ];
    VOL.forEach(function (v) {
      f.pending++;
      f.timers.push(setTimeout(function () {
        var g = kjFw;
        if (!g || g !== f) return;
        g.pending--;
        kjFwBurst(g, g.w * v[1], g.h * v[2], v[3], KJFW_PALETTES[v[4]] || KJFW_PALETTES[0], v[5]);
        /* 피날레 — 한 번 더 큰 금빛 플래시 */
        if (v[4] === 4) {
          var fl = document.createElement('span');
          fl.className = 'kj-fw-flash is-finale';
          if (g.layer) g.layer.appendChild(fl);
        }
        if (!g.raf) { g.last = 0; g.raf = requestAnimationFrame(kjFwFrame); }
      }, v[0]));
    });
    /* 안전장치 — 어떤 이유로든 파티클이 남아 있으면 7초 뒤 무조건 정리 */
    f.timers.push(setTimeout(function () { if (kjFw === f) kjFwStop(); }, 7000));
    f.raf = requestAnimationFrame(kjFwFrame);
  }

  function lastOneHeroBannerHTML() {
    return '<div class="last-hero-banner" role="status">' +
        '<b>🏆 LAST ONE 당첨!</b>' +
        '<small>마지막 행운을 차지했습니다!</small>' +
      '</div>';
  }

  function lastOneCelebrate(d) {
    if (!d || d.lastFxDone) return;
    var lo = lastOneOf(d.result, getBoard(d.boardId));
    if (!lo) return;
    d.lastFxDone = true;
    lastConfettiBurst(36);
    kjFwShow();
    toast('🏆 라스트원상 당첨! 마지막 1장의 주인공입니다', 'ok');
  }

  function drawResultHTML(board, d) {
    var r = d.result || {};
    if (isPointPrize(r)) return pointResultHTML(board, d, r);
    var tier = tierOf(board, r.grade) || {};
    var img = r.tierImage || tier.image || '';
    var g = String(r.grade || '').toUpperCase();
    var lv = gradeLevel(g);
    var epic = lv >= 1;
    var gkey = g === 'LAST' ? 'last' : pubGrade(g).toLowerCase();
    var label = r.tierLabel || tier.label || '';
    var desc = r.tierDesc || tier.desc || '';
    var gradeTitle = g === 'LAST' ? '라스트원' : gradeName(r.grade);

    var kicker = lv >= 3 ? (g === 'LAST' ? 'LAST ONE · FINAL' : 'GRAND PRIZE · FINAL')
      : (lv === 2 ? 'BIG HIT · GOLD' : (lv === 1 ? 'HIGH RANK · BLUE' : 'DRAW RESULT'));
    if (r.demo) kicker = '체험 결과 · ' + kicker;

    var confColors = lv >= 3
      ? ['#ffd51e', '#f5b800', '#ff3b30', '#12a87a', '#3d7bfd', '#a855f7', '#ffffff']
      : (lv === 2 ? ['#ffd51e', '#f5b800', '#ff7a1a', '#fff3b0', '#ffffff']
        : ['#6d5bff', '#3d7bfd', '#8ee3ff', '#c7b6ff', '#ffffff']);

    var hero = img
      ? '<img class="rv-figure" src="' + h(coverSrc(img)) + '" alt="' + h(label) + '">'
      : '<span class="rv-figure rv-figure-empty">' + h(g === 'LAST' ? 'L' : gradeLetter(g)) + '</span>';

    var emblem = '<span class="rv-emblem' + (g === 'LAST' ? ' is-last' : '') + '">' +
      (g === 'LAST' ? '<b>L</b><i>LAST</i>' : '<b>' + h(gradeLetter(g)) + '</b><i>상</i>') + '</span>';

    var stage = epic
      ? '<div class="reveal-stage is-epic lv' + lv + ' grade-' + h(gkey) + '" id="revealStage">' +
          '<div class="rv-sky" aria-hidden="true"></div>' +
          '<div class="rv-beams" aria-hidden="true"></div>' +
          (lv >= 2 ? '<div class="rv-beams rv-beams-alt" aria-hidden="true"></div><div class="rv-spot" aria-hidden="true"></div>' : '') +
          '<div class="rv-rings" aria-hidden="true"><i></i><i></i>' + (lv >= 2 ? '<i></i>' : '') + '</div>' +
          '<div class="rv-sparks" aria-hidden="true">' + sparkleHTML(REVEAL_SPARK[lv]) + '</div>' +
          '<div class="rv-confetti" aria-hidden="true">' + confettiHTML(REVEAL_CONF[lv], { drop: 380 + lv * 40, drift: 150 + lv * 40, spread: .55 + lv * .1, colors: confColors }) + '</div>' +
          '<div class="rv-flash" aria-hidden="true"></div>' +
          (lv >= 2 ? '<div class="rv-boom" aria-hidden="true"></div>' : '') +
          '<div class="rv-hero">' +
            '<span class="rv-halo" aria-hidden="true"></span>' +
            '<span class="rv-burst" aria-hidden="true"></span>' +
            (lv >= 2 ? '<span class="rv-frame" aria-hidden="true"></span>' : '') +
            hero +
            emblem +
          '</div>' +
          '<p class="rv-kicker">' + h(kicker) + '</p>' +
          '<h3 class="rv-grade">' + h(gradeTitle) + ' <em>당첨!</em></h3>' +
          '<p class="rv-prize">' + h(label) + '</p>' +
          (desc ? '<p class="rv-desc">' + h(desc) + '</p>' : '') +
        '</div>'
      : '<div class="reveal-stage is-standard grade-' + h(gkey) + '" id="revealStage">' +
          '<div class="st-glow" aria-hidden="true"></div>' +
          '<div class="st-sparks" aria-hidden="true">' + sparkleHTML(REVEAL_SPARK[0], 'st-spark') + '</div>' +
          '<div class="st-confetti" aria-hidden="true">' + confettiHTML(8, { drop: 240, drift: 110, spread: .4 }) + '</div>' +
          '<div class="st-hero">' +
            '<div class="st-media">' +
              (img ? '<img src="' + h(coverSrc(img)) + '" alt="' + h(label) + '">' : '<span class="st-empty">' + h(gradeLetter(g)) + '</span>') +
              '<span class="rank-badge grade-' + h(gkey) + ' lg">' + h(g === 'LAST' ? 'LAST ONE' : gradeName(r.grade)) + '</span>' +
            '</div>' +
          '</div>' +
          '<p class="result-kicker">' + h(kicker) + '</p>' +
          '<h3 class="st-grade">' + h(gradeTitle) + ' 당첨!</h3>' +
          '<p class="st-prize">' + h(label) + '</p>' +
          (desc ? '<p class="result-desc">' + h(desc) + '</p>' : '') +
        '</div>';

    var html = (r.isLast || r.lastOneWon ? lastOneHeroBannerHTML() : '') + stage +
      codeBonusHTML(r.bonusPoints) +
      (r.itemStatus === '포인트지급' || r.itemStatus === '포인트전환'
        ? '<span class="result-points">' + icon('gift') + ' 굿즈 포인트 ' + fmt(r.points) + 'P 지급</span>'
        : '') +
      (r.isLast || r.lastOneWon
        ? lastOneBannerHTML(r, board, { big: true })
        : '') +
      (r.itemStatus === '보관중' ? '<p class="result-hold">' + icon('box') + ' <b>내 보관함</b>에 담겼어요. 배송 신청은 내 보관함에서.</p>' : '') +
      (!me() && r.itemStatus !== '포인트지급' ? '<p class="result-meta">로그인하지 않아 보관함에 담기지 않았어요. 로그인 후 뽑으면 배송 신청까지 한 번에 됩니다.</p>' : '') +
      '<p class="remaining-line">남은 번호 <b>' + fmt(r.remaining) + '</b>장' + (r.remaining === 0 ? ' · 이 판은 전량 소진되었습니다' : '') + '</p>' +
      '<p class="result-meta">' + h(board.title) + ' · ' + d.n + '번' + (r.demo ? ' · 체험 코드 사용' : (r.source === 'points' ? ' · 굿즈 포인트 사용' : '')) + '</p>' +
      '<div class="modal-actions">' +
        (d.spotlight ? '<button class="btn btn-gold" data-action="reveal-back">티켓 더 열기</button>' : '') +
        (me() && r.itemStatus === '보관중' ? '<button class="btn btn-outline" data-action="go-my">내 보관함 보기</button>' : '') +
        (d.spotlight ? '' : '<button class="btn btn-dark" data-action="close-modal">확인</button>') +
      '</div>';

    return '<div class="result-wrap' + (epic ? ' is-epic lv' + lv : '') + '">' + html + '</div>';
  }

  function showTicketInfo(n) {
    var board = getBoard(ui.boardId);
    if (!board) return;
    var o = (board.opens || []).filter(function (x) { return x.n === n; })[0];
    if (!o) return;
    var tier = tierOf(board, o.grade) || { label: '', points: 0 };
    openModal('' +
      '<h2 class="modal-title" id="modalTitle">' + n + '번 · 판매 완료</h2>' +
      '<p class="modal-sub">이미 뽑힌 번호입니다. 결과는 변경되지 않아요.</p>' +
      '<div class="result-stage">' +
        (tier.image ? '<div class="result-media"><img src="' + h(coverSrc(tier.image)) + '" alt=""></div>' : '') +
        '<div class="result-badge" style="background:' + gradeColor(o.grade) + '">' + h(gradeLetter(o.grade)) + '</div>' +
        '<p class="result-grade">' + h(gradeName(o.grade)) + '</p>' +
        '<p class="result-prize">' + h(tier.label || '') + '</p>' +
        (tier.desc ? '<p class="result-desc">' + h(tier.desc) + '</p>' : '') +
        (o.last ? '<div class="result-lastone"><span>LAST ONE BONUS</span><b>' + h(board.lastOneLabel || '라스트원상') + '</b></div>' : '') +
        '<p class="result-meta">' + formatDateTime(o.at) + ' · ' + h(o.name) + (o.demo ? ' · 체험' : '') + '</p>' +
        '<div class="modal-actions"><button class="btn btn-dark" data-action="close-modal">확인</button></div>' +
      '</div>');
  }

  /* =========================================================
     9-5. 굿즈샵 (v4.2.6)
     ---------------------------------------------------------
     뽑기에서 모은 P(굿즈 포인트)로 실물 굿즈를 교환한다.
     손님: #/goods 목록 → '포인트로 교환하기' → 배송지 확인 → 교환
     관리자: [굿즈 관리] 등록/수정/삭제, [배송 · 출고]에서 굿즈 송장 등록
     ========================================================= */
  /* 굿즈 사진 — 뽑기판 등급 사진(tier_a~d)에는 'A상~D상' 배지가, 라스트원 사진(last_one)에는
     'LAST ONE' 배지가 찍혀 있어서, 배지를 지운 굿즈 전용 사진(goods_a~d · goods_last)으로
     바꿔 보여 준다. (v4.6.20 · v4.6.21) */
  var GOODS_BADGE_IMG = {
    'assets/products/gyaru-chiikawa/tier_a.jpg': 'assets/products/gyaru-chiikawa/goods_a.jpg',
    'assets/products/gyaru-chiikawa/tier_b.jpg': 'assets/products/gyaru-chiikawa/goods_b.jpg',
    'assets/products/gyaru-chiikawa/tier_c.jpg': 'assets/products/gyaru-chiikawa/goods_c.jpg',
    'assets/products/gyaru-chiikawa/tier_d.jpg': 'assets/products/gyaru-chiikawa/goods_d.jpg',
    'assets/products/gyaru-chiikawa/last_one.jpg': 'assets/products/gyaru-chiikawa/goods_last.jpg'
  };
  function goodsPhotoOf(src) {
    var s = String(src || '');
    var key = s.replace(/^\.\//, '').replace(/[?#].*$/, '');
    return GOODS_BADGE_IMG[key] || s;
  }

  function goodsImageOf(item) {
    var src = item && item.image ? goodsPhotoOf(item.image) : POINT_IMG;
    return coverSrc(src);
  }

  function renderGoods() {
    var grid = $('#goodsGrid');
    if (!grid) return;
    var user = me();
    var bal = user ? Number(user.points || 0) : 0;

    var balEl = $('#goodsBalance');
    if (balEl) {
      balEl.innerHTML = '<span class="goods-bal-caption">나의 굿즈 포인트</span>' +
        (user
          ? '<strong class="goods-bal-num">' + fmt(bal) + '<em>P</em></strong>' +
            '<span class="goods-bal-links"><a href="#/board">뽑기판</a><i>·</i><a href="#/my">포인트 전환</a></span>'
          : '<strong class="goods-bal-num is-guest">로그인 필요</strong>' +
            '<button class="btn btn-outline btn-sm" data-action="open-auth">로그인 / 회원가입</button>');
    }

    var items = goodsItemsForShop();
    if (!items.length) {
      grid.innerHTML = '<div class="card empty goods-empty"><span class="empty-icon">' + icon('box') + '</span>' +
        '<p>아직 등록된 굿즈가 없어요.<br>곧 뽑기 상품이 아닌 굿즈로 채워 둘게요.</p>' +
        '<a class="btn btn-outline btn-sm" href="#/board">뽑기판 열기</a></div>';
      return;
    }

    grid.innerHTML = items.map(goodsCardHTML).join('');
  }

  function goodsCardHTML(item) {
    var user = me();
    var bal = user ? Number(user.points || 0) : 0;
    var soldOut = item.stock <= 0;
    var short = Math.max(0, item.points - bal);
    var can = !!user && !soldOut && short === 0;

    var action;
    if (soldOut) {
      action = '<button class="btn btn-outline btn-block btn-sm" type="button" disabled aria-disabled="true">품절</button>';
    } else if (!user) {
      action = '<button class="btn btn-gold btn-block" data-action="open-auth">로그인하고 교환</button>';
    } else if (can) {
      action = '<button class="btn btn-gold btn-block" data-action="goods-redeem" data-id="' + h(item.id) + '">포인트로 교환하기</button>';
    } else {
      action = '<button class="btn btn-outline btn-block btn-sm" type="button" disabled aria-disabled="true">' + fmt(short) + 'P 더 필요해요</button>';
    }

    return '<article class="goods-card' + (soldOut ? ' is-soldout' : '') + '">' +
      '<div class="goods-thumb">' +
        '<img src="' + h(goodsImageOf(item)) + '" alt="' + h(item.name) + '" loading="lazy">' +
        (soldOut ? '<span class="goods-soldout-tag">SOLD OUT</span>' : (item.stock <= 3 ? '<span class="goods-few-tag">품절임박</span>' : '')) +
      '</div>' +
      '<div class="goods-body">' +
        '<span class="goods-stock">' + (soldOut ? '재고 없음' : '남은 수량 ' + fmt(item.stock) + '개') + '</span>' +
        '<h3 class="goods-name">' + h(item.name) + '</h3>' +
        (item.description ? '<p class="goods-desc">' + h(item.description) + '</p>' : '') +
        '<p class="goods-points"><span class="goods-p-mark">P</span><b>' + fmt(item.points) + '</b><em>P</em></p>' +
        action +
      '</div>' +
    '</article>';
  }

  /* 저장된 배송지 — 최근 굿즈 주문 → 최근 경품 배송 순서로 채운다 */
  function goodsLastAddress() {
    var user = me();
    var o = (state.myGoodsOrders || [])[0];
    var d = (state.myDeliveries || [])[0];
    var src = o || d || null;
    return {
      recipient: (src && src.recipient) || (user ? user.nickname : '') || '',
      phone: (src && src.phone) || (user ? user.phone : '') || '',
      postcode: (src && src.postcode) || '',
      address: (src && src.address) || '',
      memo: ''
    };
  }

  function openGoodsRedeemModal(itemId) {
    var item = getGoodsItem(itemId);
    if (!item) return;
    var user = me();
    if (!user) { openAuthModal('login'); toast('로그인하면 포인트로 굿즈를 교환할 수 있어요', 'err'); return; }
    if (item.active === false) { toast('판매가 끝난 굿즈예요', 'err'); return; }
    if (item.stock <= 0) { toast('품절된 굿즈예요', 'err'); renderGoods(); return; }
    var bal = Number(user.points || 0);
    if (bal < item.points) { toast('포인트가 ' + fmt(item.points - bal) + 'P 부족해요', 'err'); return; }

    var addr = goodsLastAddress();
    var after = bal - item.points;
    openModal(
      '<h2 class="modal-title" id="modalTitle">포인트로 교환</h2>' +
      '<p class="modal-sub">' + h(item.name) + ' · <b>' + fmt(item.points) + 'P</b></p>' +
      '<div class="goods-redeem-head">' +
        '<span class="goods-redeem-thumb"><img src="' + h(goodsImageOf(item)) + '" alt="" loading="lazy" decoding="async"></span>' +
        '<div class="goods-redeem-info">' +
          '<span class="goods-redeem-row"><em>교환 포인트</em><b>' + fmt(item.points) + 'P</b></span>' +
          '<span class="goods-redeem-row"><em>보유 포인트</em><b>' + fmt(bal) + 'P</b></span>' +
          '<span class="goods-redeem-row is-after"><em>교환 후 잔액</em><b>' + fmt(after) + 'P</b></span>' +
        '</div>' +
      '</div>' +
      '<p class="goods-redeem-note">배송지로 바로 보내 드려요. 교환한 포인트는 되돌릴 수 없어요.</p>' +
      '<form data-form="goods-redeem" novalidate data-id="' + h(item.id) + '">' +
        '<label class="field"><span>받는 사람</span><input name="recipient" type="text" maxlength="20" required value="' + h(addr.recipient) + '"></label>' +
        '<label class="field"><span>연락처</span><input name="phone" type="tel" inputmode="numeric" maxlength="20" required value="' + h(addr.phone) + '" placeholder="010-0000-0000"></label>' +
        '<div class="field field-postcode"><span>우편번호 (선택)</span>' +
          '<div class="postcode-row">' +
            '<input name="postcode" type="text" inputmode="numeric" maxlength="6" value="' + h(addr.postcode) + '" placeholder="예: 05510" autocomplete="postal-code">' +
            '<button type="button" class="btn btn-outline btn-sm postcode-btn" data-action="open-postcode">🔍 주소 검색</button>' +
          '</div>' +
        '</div>' +
        '<label class="field"><span>주소</span><input name="address" type="text" maxlength="140" required value="' + h(addr.address) + '" placeholder="🔍 주소 검색을 누르거나 직접 입력" autocomplete="street-address"></label>' +
        '<label class="field"><span>배송 요청사항 (선택)</span><input name="memo" type="text" maxlength="80" placeholder="예: 문 앞에 놓아주세요"></label>' +
        shipNoticeBoxHTML('ship-note-goods') +
        '<p class="form-error" data-role="goods-error" role="alert"></p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-outline" data-action="close-modal">취소</button>' +
          '<button type="submit" class="btn btn-gold">' + fmt(item.points) + 'P로 교환하기</button>' +
        '</div>' +
      '</form>');
  }

  function openGoodsDoneModal(order, item) {
    openModal(
      '<div class="goods-done">' +
        '<span class="goods-done-mark" aria-hidden="true">🎁</span>' +
        '<h2 class="modal-title" id="modalTitle" style="padding-right:0">교환 완료!</h2>' +
        '<p class="modal-sub">' + h((item && item.name) || order.itemName || '굿즈') + '</p>' +
        '<div class="goods-done-card">' +
          '<span class="goods-redeem-row"><em>사용한 포인트</em><b>' + fmt(order.points) + 'P</b></span>' +
          '<span class="goods-redeem-row"><em>남은 포인트</em><b>' + fmt(order.pointsBalance != null ? order.pointsBalance : (me() ? me().points : 0)) + 'P</b></span>' +
          '<span class="goods-redeem-row"><em>받는 곳</em><b>' + h(order.address || '-') + '</b></span>' +
        '</div>' +
        '<p class="result-meta">주문 내역은 내 보관함 &gt; 굿즈 주문에서 확인할 수 있어요. 출고되면 운송장이 표시됩니다.</p>' +
        '<div class="modal-actions">' +
          '<button class="btn btn-outline" data-action="go-my-goods">주문 내역 보기</button>' +
          '<button class="btn btn-dark" data-action="close-modal">확인</button>' +
        '</div>' +
      '</div>', { noAutofocus: false });
  }

  /* 내 보관함 · 굿즈 주문 */
  function renderMyGoodsOrders() {
    var el = $('#myGoodsOrders');
    if (!el) return;
    var rows = state.myGoodsOrders || [];
    if (!rows.length) {
      el.innerHTML = '<div class="card empty"><span class="empty-icon">' + icon('gift') + '</span>' +
        '<p>아직 교환한 굿즈가 없어요.<br>뽑기에서 모은 포인트로 실물 굿즈를 바꿔 보세요.</p>' +
        '<a class="btn btn-gold" href="#/goods">굿즈 보러 가기</a></div>';
      return;
    }
    var mergeIdx = buildShipMergeIndex(state.myDeliveries, state.myGoodsOrders);
    el.innerHTML = rows.map(function (o) {
      var img = goodsPhotoOf(o.itemImage) || POINT_IMG;
      var done = o.status === '출고완료';
      var gname = o.itemName || '굿즈';
      /* v4.6.23 — 뽑기 인형과 한 상자로 묶였으면 같이 보여 준다 */
      var linkedDelivery = mergeIdx.byGoods[o.id] || null;
      var linkedDrawN = linkedDelivery
        ? ((linkedDelivery.batchDrawIds && linkedDelivery.batchDrawIds.length > 1) ? linkedDelivery.batchDrawIds.length : 1)
        : 0;
      return '<article class="gorder-card card' + (done ? ' is-done' : '') + '">' +
        '<span class="gorder-thumb"' + zoomAttrs({ src: coverSrc(img), name: gname, board: '', mark: '', color: '' }) + '><img src="' + h(coverSrc(img)) + '" alt="' + h(gname) + ' 이미지" loading="lazy"></span>' +
        '<div class="gorder-body">' +
          '<div class="gorder-top"><span class="status-pill ' + (done ? 'st-shipped' : 'st-request') + '">' + h(goodsOrderStatusLabel(o.status)) + '</span>' +
            (linkedDelivery ? '<span class="badge batch-badge is-goods">' + icon('box') + ' 합배송 · 뽑기 인형 ' + fmt(linkedDrawN) + '종과 함께</span>' : '') +
            '<span class="gorder-date">' + formatDateTime(o.createdAt) + '</span></div>' +
          '<h3>' + h(o.itemName || '굿즈') + '</h3>' +
          '<p class="gorder-meta"><b>' + fmt(o.points) + 'P</b> 사용 · ' + h(o.recipient) + ' · ' + h(o.address) + '</p>' +
          (o.tracking ? '<p class="inv-track">' + h(o.carrier || '택배') + ' <b>' + h(o.tracking) + '</b></p>' : '<p class="gorder-meta muted small">출고되면 운송장이 표시돼요.</p>') +
        '</div>' +
      '</article>';
    }).join('');
  }

  /* =========================================================
     10. 내 보관함
     ========================================================= */
  function renderMy() {
    var gate = $('#myGate');
    var body = $('#myBody');
    var user = me();
    if (gate) gate.hidden = !!user;
    if (body) body.hidden = !user;
    if (!user) return;

    var coupons = availableCoupons();
    var items = (state.myDraws || []).filter(function (d) { return d.itemStatus && d.itemStatus !== '포인트지급'; });

    var el = $('#myProfile');
    if (el) {
      el.innerHTML = '<div class="profile-main">' +
          '<span class="profile-avatar">' + avatarImgHTML(user.avatarId, user.nickname, 'profile-avatar-img') + '</span>' +
          '<div class="profile-info">' +
            '<h2>' + h(user.nickname) + ' 님 <span class="badge badge-live">회원</span></h2>' +
            '<p class="muted">' + h(user.email || '') + ' · ' + h(user.phone || '연락처 미등록') + '</p>' +
          '</div>' +
        '</div>' +
        '<div class="profile-stats">' +
          '<div class="pstat"><span>보유 쿠폰</span><strong>' + fmt(coupons.length) + '장</strong></div>' +
          '<div class="pstat"><span>굿즈 포인트</span><strong id="myPointsStat">' + fmt(user.points || 0) + 'P</strong></div>' +
          '<div class="pstat"><span>뽑기</span><strong>' + fmt((state.myDraws || []).filter(function (d) { return String(d.grade || '').toUpperCase() !== 'LAST'; }).length) + '회</strong></div>' +
          '<div class="pstat"><span>보관중</span><strong>' + fmt((state.myDraws || []).filter(function (d) { return d.itemStatus === '보관중'; }).length) + '개</strong></div>' +
        '</div>' +
        '<div class="profile-actions">' +
          '<button class="btn btn-outline btn-sm" data-action="open-code-modal">교환 코드 입력</button>' +
          '<button class="btn btn-ghost btn-sm" data-action="logout">로그아웃</button>' +
        '</div>';
    }

    /* v4.4.48 — 회원정보 카드 (이메일·휴대폰). 입력 중인 비밀번호 폼은 건드리지 않는다. */
    var accEmail = $('#myAccountEmail');
    if (accEmail) accEmail.textContent = user.email || '-';
    var accPhone = $('#myAccountPhone');
    if (accPhone) accPhone.textContent = user.phone || '미등록';

    var cc = $('#myCouponCount');
    if (cc) cc.textContent = coupons.length;
    var ic = $('#myItemCount');
    if (ic) ic.textContent = (state.myDraws || []).filter(function (d) { return d.itemStatus === '보관중'; }).length;
    var gc = $('#myGoodsCount');
    if (gc) gc.textContent = (state.myGoodsOrders || []).length;
    /* v4.5.67 — 쪽지함 탭의 숫자는 '안 읽은 쪽지' 수. 있으면 빨간 배지 */
    var nc = $('#myNoteCount');
    if (nc) {
      var unreadN = unreadNoteCount();
      nc.textContent = fmt(unreadN);
      nc.classList.toggle('is-new', unreadN > 0);
    }

    $$('.my-tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-my-tab') === ui.myTab);
    });
    $$('[data-my-panel]').forEach(function (p) {
      p.hidden = p.getAttribute('data-my-panel') !== ui.myTab;
    });

    renderMyCoupons();
    renderMyInventory();
    renderMyGoodsOrders();
    renderMyPointLogs();
    renderMyHistory();
    renderMyAddress();
    renderMyNotes();
    renderMyAvatar();
  }

  /* ---------------------------------------------------------
     v4.6.15 — 내 아바타 16종 선택
     · 칸을 탭하면 미리 고르기(저장 전), [이 아바타로 저장] 을 눌러야 실제로 저장된다.
     · 저장 = ① 이 기기 state.me.avatarId ② 서버 profiles.avatar_id (RPC set_my_avatar)
       — 서버가 아바타 컬럼을 아직 안 가지고 있으면(마이그레이션 전) 화면만 바뀌고
         안내 문구를 띄우지 않고 콘솔에만 남긴다(기존 기능 영향 없음).
     --------------------------------------------------------- */
  function renderMyAvatar() {
    var picker = $('#myAvatarPicker');
    var user = me();
    if (!picker || !user) return;
    var cur = avatarIdOf(user.avatarId, user.nickname);
    if (!ui.avatarPick) ui.avatarPick = cur;
    picker.innerHTML = '';
    for (var i = 1; i <= AVATAR_COUNT; i++) {
      var on = ui.avatarPick === i;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'avatar-tile' + (on ? ' is-on' : '');
      b.setAttribute('data-action', 'pick-avatar');
      b.setAttribute('data-avatar', String(i));
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.setAttribute('aria-label', '아바타 ' + i + '번');
      b.innerHTML = '<img src="assets/avatars/av' + i + '.png" alt="" aria-hidden="true" loading="lazy" decoding="async">';
      picker.appendChild(b);
    }
    var save = $('#myAvatarSave');
    if (save) save.disabled = ui.avatarPick === cur && !!user.avatarId;
    var badge = $('#myAvatarState');
    if (badge) badge.hidden = !user.avatarId;
    var hint = $('#myAvatarHint');
    if (hint) {
      hint.innerHTML = user.avatarId
        ? ('지금 쓰는 아바타는 <b>' + user.avatarId + '번</b>이에요. 다른 아바타를 골라 저장할 수 있어요.')
        : ('아직 고르지 않았어요 — 지금은 닉네임으로 <b>' + cur + '번</b>이 자동 배정돼 있어요.');
    }
  }

  function pickAvatar(id) {
    var n = Number(id);
    if (!(n >= 1 && n <= AVATAR_COUNT)) return;
    ui.avatarPick = n;
    renderMyAvatar();
  }

  async function saveMyAvatar() {
    var user = me();
    if (!user) return;
    var n = Number(ui.avatarPick);
    if (!(n >= 1 && n <= AVATAR_COUNT)) return;
    var save = $('#myAvatarSave');
    if (save) { save.disabled = true; save.textContent = '저장 중…'; }
    try {
      await Backend.setAvatar(n);
      user.avatarId = n;
      toast('아바타를 저장했어요', 'ok');
    } catch (e) {
      console.warn('[avatar] 저장 실패', e);
      toast('아바타를 저장하지 못했어요. 잠시 후 다시 시도해 주세요.', 'err');
    } finally {
      if (save) save.textContent = '이 아바타로 저장';
      renderMyAvatar();
      renderHeader();
    }
  }

  /* ---------------------------------------------------------
     v4.5.67 — 마이페이지 › 쪽지함 (운영자가 보낸 1:1 쪽지)
     제목을 누르면 내용이 펼쳐지고, 처음 열 때 서버에 is_read = true 로 기록된다.
     ─ member_notes SQL 실행 전: 쪽지함 자리에 '준비 중' 안내만 남기고 나머지는 그대로
     --------------------------------------------------------- */
  function renderMyNotes() {
    var list = $('#myNotes');
    var empty = $('#myNotesEmpty');
    var hint = $('#myNotesHint');
    var pill = $('#myNoteUnread');
    if (!list) return;

    if (state.myNotesError) {
      list.innerHTML = '';
      list.hidden = true;
      if (empty) empty.hidden = true;
      if (hint) hint.hidden = false;
      if (pill) pill.hidden = true;
      return;
    }
    if (hint) hint.hidden = true;

    var notes = myNotes();
    var unread = unreadNoteCount();
    if (pill) {
      pill.hidden = !unread;
      pill.textContent = '안 읽음 ' + fmt(unread);
    }
    /* 쪽지를 펼쳐 읽으면 탭 숫자도 바로 줄어든다 */
    var ncTab = $('#myNoteCount');
    if (ncTab) {
      ncTab.textContent = fmt(unread);
      ncTab.classList.toggle('is-new', unread > 0);
    }
    if (!notes.length) {
      list.innerHTML = '';
      list.hidden = true;
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;
    list.hidden = false;
    list.innerHTML = notes.map(function (n) {
      var open = !!ui.noteOpen[n.id];
      return '<article class="note-item' + (n.isRead ? '' : ' is-unread') + (open ? ' is-open' : '') + '">' +
          '<button type="button" class="note-item-head" data-action="note-open" data-id="' + h(n.id) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
            (n.isRead ? '' : '<span class="note-new">NEW</span>') +
            '<span class="note-item-title">' + h(n.title || '(제목 없음)') + '</span>' +
            '<span class="note-item-date">' + h(timeAgo(n.createdAt)) + '</span>' +
            '<svg class="note-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9.5 6 6 6-6"/></svg>' +
          '</button>' +
          (open
            ? '<div class="note-item-body">' + h(n.body || '') +
                '<span class="note-item-foot">' + h(n.senderLabel || '운영자') + ' · ' + h(formatDateTime(n.createdAt)) + '</span>' +
              '</div>'
            : '') +
        '</article>';
    }).join('');
  }

  /* 쪽지 펼치기 + 처음 열 때 읽음 처리 */
  function toggleNote(noteId) {
    var note = myNotes().filter(function (n) { return n.id === noteId; })[0];
    if (!note) return;
    var wasOpen = !!ui.noteOpen[noteId];
    ui.noteOpen[noteId] = !wasOpen;
    renderMyNotes();
    if (wasOpen || note.isRead) return;
    Backend.markNoteRead(noteId).then(function () {
      note.isRead = true;
      note.readAt = nowISO();
      renderMyNotes();
      renderHeader();
    }).catch(function (e) {
      console.warn('[notes] 읽음 처리에 실패했습니다', e);
    });
  }

  /* 헤더·메뉴의 쪽지함 → 마이페이지 쪽지함 탭 */
  function goNotes() {
    setMenu(false);
    if (modalRoot && !modalRoot.hidden) closeModal();
    if (!me()) { openAuthModal('login'); return; }
    ui.myTab = 'notes';
    if (location.hash !== '#/my') location.hash = '#/my';
    else renderMy();
  }

  /* ---------------------------------------------------------
     v4.4.52 — 마이페이지 › 기본 배송지 관리
     저장된 값(서버·이 기기)이 있으면 그것을, 없으면 최근 배송 주소를 보여 준다.
     입력 중인 칸은 다시 그릴 때 건드리지 않는다.
     --------------------------------------------------------- */
  function renderMyAddress() {
    var form = $('#myAddressForm');
    if (!form) return;
    var u = me();
    var explicit = savedAddressServer() || savedAddressLocal();
    var saved = explicit || defaultAddress();
    var fill = function (name, v) {
      var ipt = form.querySelector('input[name="' + name + '"]');
      if (ipt && document.activeElement !== ipt) ipt.value = v || '';
    };
    fill('recipient', saved ? (saved.recipient || (u && u.nickname)) : (u && u.nickname));
    fill('phone', saved ? (saved.phone || (u && u.phone)) : (u && u.phone));
    fill('postcode', saved && saved.postcode);
    fill('address', saved && saved.address);
    fill('detail', saved && saved.detail);
    fill('memo', saved && saved.memo);
    var badge = $('#myAddressState');
    if (badge) {
      badge.hidden = !saved;
      badge.classList.toggle('is-fallback', !explicit);
      badge.textContent = explicit ? '기본 배송지 저장됨' : (saved ? '최근 배송지 불러옴' : '');
    }
    var reset = $('#myAddressReset');
    if (reset) reset.hidden = !explicit;
    var err = $('#myAddressError');
    if (err) err.textContent = '';
  }

  /* ---------------------------------------------------------
     v4.4.47 — 사용 완료 쿠폰 비우기 표시
     서버는 coupons.user_cleared_at 으로 기억한다(SQL 실행 후).
     SQL 실행 전에도 버튼이 그대로 동작하도록 이 기기(localStorage)에도 같이 남긴다.
     --------------------------------------------------------- */
  function clearedStoreKey() {
    var uid = (me() && me().id) || 'guest';
    return 'kujiking_cleared_coupons_' + uid;
  }
  function localClearedIds() {
    try {
      var raw = localStorage.getItem(clearedStoreKey());
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }
  function localClearedSave(ids) {
    /* 쿠폰은 수백 장까지 쌓인다(예: 사용 완료 466장). 잘라 두면 일부만 사라지므로 전부 저장한다. */
    try { localStorage.setItem(clearedStoreKey(), JSON.stringify(ids)); } catch (e) {}
  }
  function markLocalCleared(ids) {
    if (!ids || !ids.length) return;
    var cur = localClearedIds();
    ids.forEach(function (id) { if (cur.indexOf(id) === -1) cur.push(id); });
    localClearedSave(cur);
  }
  /* 서버가 이미 알고 있는(비움 표시된) 쿠폰 id 는 이 기기 목록에서 지운다 */
  function pruneLocalCleared(ids) {
    if (!ids || !ids.length) return;
    var cur = localClearedIds();
    var next = cur.filter(function (id) { return ids.indexOf(id) === -1; });
    if (next.length !== cur.length) localClearedSave(next);
  }
  function couponCleared(c) {
    if (!c) return false;
    if (c.clearedAt) return true;
    return localClearedIds().indexOf(c.id) !== -1;
  }

  /* 사용 완료 쿠폰 비우기 — 확인 한 번 뒤 실행. 미사용 쿠폰은 남는다고 먼저 알려 준다. */
  function clearUsedCouponsDialog() {
    var used = (state.myCoupons || []).filter(function (c) { return !!c.usedAt && !couponCleared(c); });
    if (!used.length) { toast('비울 사용 완료 쿠폰이 없어요', 'ok'); return; }
    var keep = (state.myCoupons || []).filter(function (c) { return !c.usedAt; }).length;
    confirmDialog({
      title: '사용 완료 쿠폰을 비울까요?',
      message: '사용한 쿠폰 <b>' + fmt(used.length) + '장</b>을 쿠폰함에서 정리합니다.' +
        (keep ? '<br><span class="muted small">아직 쓸 수 있는 쿠폰 <b>' + fmt(keep) + '장</b>은 그대로 남아요.</span>' : ''),
      confirmLabel: '비우기'
    }).then(function (ok) {
      if (!ok) return;
      Backend.clearUsedCoupons().then(function (r) {
        ui.couponPage = 1;   /* v4.6.23 — 비우면 1페이지로 */
        renderMy();
        toast('사용 완료 쿠폰 ' + fmt((r && r.cleared) || used.length) + '장을 비웠어요', 'ok');
      }).catch(function (e) {
        toast(errMsg(e), 'err');
      });
    });
  }

  /* v4.6.23 — 내 쿠폰함은 10장씩 끊어 본다. 미사용(사용 가능) 쿠폰이 항상 앞, 사용 완료가 뒤. */
  var MY_COUPON_PER_PAGE = 10;

  function sortMyCoupons(list) {
    return (list || []).slice().sort(function (a, b) {
      var ua = !!a.usedAt, ub = !!b.usedAt;
      if (ua !== ub) return ua ? 1 : -1;                 /* 미사용 먼저 */
      var ta = new Date((ua ? a.usedAt : a.grantedAt) || 0);
      var tb = new Date((ub ? b.usedAt : b.grantedAt) || 0);
      return tb - ta;                                    /* 최근 것부터 */
    });
  }

  function renderMyCouponPager(total, page, pages, start, shown) {
    var el = $('#myCouponPager');
    if (!el) return;
    if (total <= MY_COUPON_PER_PAGE) { el.innerHTML = ''; el.hidden = true; return; }
    var nums = pageNumbers(page, pages).map(function (n) {
      if (n === 'gap') return '<span class="pager-gap" aria-hidden="true">…</span>';
      return '<button type="button" class="pager-btn' + (n === page ? ' is-on' : '') + '"' +
        ' data-action="my-coupon-page" data-page="' + n + '"' +
        (n === page ? ' aria-current="page"' : '') + '>' + fmt(n) + '</button>';
    }).join('');
    el.innerHTML = '<span class="pager-sum">내 쿠폰 <b>' + fmt(total) + '</b>장 · <b>' + fmt(page) + '</b>/' + fmt(pages) + ' 페이지' +
        ' <em>' + fmt(start + 1) + '–' + fmt(start + shown) + '번째</em></span>' +
      '<div class="pager-btns" role="group" aria-label="쿠폰 페이지 이동">' +
        '<button type="button" class="pager-btn pager-nav" data-action="my-coupon-page" data-page="' + (page - 1) + '"' +
          (page <= 1 ? ' disabled aria-disabled="true"' : '') + '>‹ 이전</button>' +
        nums +
        '<button type="button" class="pager-btn pager-nav" data-action="my-coupon-page" data-page="' + (page + 1) + '"' +
          (page >= pages ? ' disabled aria-disabled="true"' : '') + '>다음 ›</button>' +
      '</div>';
    el.hidden = false;
  }

  function renderMyCoupons() {
    var el = $('#myCoupons');
    if (!el) return;
    var all = (state.myCoupons || []);
    /* v4.4.47 — 사용 완료 쿠폰 비우기: 서버(user_cleared_at) 또는 이 기기(localStorage)에 비움 표시된 쿠폰은 숨긴다.
       미사용(사용 가능한) 쿠폰은 어떤 경우에도 숨기지 않는다. */
    var list = sortMyCoupons(all.filter(function (c) { return !(!!c.usedAt && couponCleared(c)); }));
    var usedLeft = all.filter(function (c) { return !!c.usedAt && !couponCleared(c); });

    /* v4.6.23 — 사용한 쿠폰이 있으면 '사용한 쿠폰 N장 전체 지우기'가 눈에 띄게 보인다 */
    var tools = $('#myCouponTools');
    if (tools) {
      tools.hidden = !usedLeft.length;
      var uc = $('#myUsedCouponCount');
      if (uc) uc.textContent = fmt(usedLeft.length);
      var ucBtn = $('#myUsedCouponCountBtn');
      if (ucBtn) ucBtn.textContent = fmt(usedLeft.length);
    }
    /* 예전에 이 기기에서 비운 쿠폰이 서버에도 반영되면(c.clearedAt) 저장 목록에서 정리한다.
       서버 반영 전에는 이 기기 목록을 그대로 둬야 새로고침해도 다시 보이지 않는다. */
    var serverCleared = all.filter(function (c) { return !!c.usedAt && !!c.clearedAt; });
    if (serverCleared.length) pruneLocalCleared(serverCleared.map(function (c) { return c.id; }));

    if (!list.length) {
      el.innerHTML = '<div class="card empty"><span class="empty-icon">' + icon('ticket2') + '</span>' +
        '<p>아직 받은 뽑기권이 없어요.<br>스마트스토어에서 결제한 뒤 <b>1분 내 휴대폰 문자</b>로 온 교환 코드를 입력하면 뽑기권이 바로 지급됩니다.</p>' +
        '<button class="btn btn-primary" data-action="open-code-modal">교환 코드 입력하기</button></div>';
      renderMyCouponPager(0, 1, 1, 0, 0);
      return;
    }
    /* v4.6.23 — 10장씩 페이지로 나눠 그린다 (쿠폰이 수백 장이어도 화면이 끝없이 길어지지 않게) */
    var perPage = MY_COUPON_PER_PAGE;
    var pages = Math.max(1, Math.ceil(list.length / perPage));
    var page = Math.min(Math.max(1, Math.floor(Number(ui.couponPage) || 1)), pages);
    ui.couponPage = page;
    var start = (page - 1) * perPage;
    var shown = list.slice(start, start + perPage);
    el.innerHTML = shown.map(function (c) {
      var board = c.boardId ? getBoard(c.boardId) : null;
      var used = !!c.usedAt;
      var target = board ? '#/board/' + board.id : '#/board';
      return '<div class="coupon-card' + (used ? ' is-used' : '') + '">' +
        '<div class="coupon-cut" aria-hidden="true"></div>' +
        '<div class="coupon-body">' +
          '<span class="coupon-kind">' + (c.boardId ? h(board ? board.category : '판 전용') + ' 전용' : '모든 판 사용') + '</span>' +
          '<strong class="coupon-title">' + h(board ? board.title : '쿠지 뽑기권 1장') + '</strong>' +
          '<span class="coupon-note">' + h(scrubClaimCopy(c.note || '')) + ' · ' + formatDate(c.grantedAt) + '</span>' +
        '</div>' +
        '<div class="coupon-side">' +
          (used
            ? '<span class="coupon-status is-used">사용 완료</span><span class="coupon-when">' + formatDateTime(c.usedAt) + '</span>'
            : '<span class="coupon-status">사용 가능</span>' +
              (board || true ? '<a class="btn btn-primary btn-sm" href="' + (board ? target : (publicBoards().length ? '#/board/' + publicBoards()[0].id : '#/board')) + '">뽑으러 가기</a>' : '')) +
        '</div>' +
      '</div>';
    }).join('');
    renderMyCouponPager(list.length, page, pages, start, shown.length);
  }

  /* ---------------------------------------------------------
     v4.4.47 — 포인트 내역 (마이페이지 › 포인트 내역)
     서버 point_logs 를 사유와 함께 보여 준다.
     SQL 실행 전(=테이블 없음)에는 안내 문구만 보여 주고 에러를 띄우지 않는다.
     --------------------------------------------------------- */
  function pointReasonLabel(l) {
    if (l && l.reason) return l.reason;
    var k = (l && l.kind) || 'etc';
    return {
      draw: '뽑기 P상 포인트 적립',
      convert: '당첨 상품 포인트 전환',
      goods: '굿즈 교환',
      delivery: '배송 신청 배송비',
      admin: (Number(l && l.delta) >= 0 ? '관리자 포인트 지급' : '관리자 포인트 차감'),
      etc: '포인트 변동'
    }[k] || '포인트 변동';
  }

  function renderMyPointLogs() {
    var el = $('#myPointLogs');
    if (!el) return;
    var user = me();
    var bal = $('#myPointBalance');
    if (bal) bal.textContent = fmt(user ? (Number(user.points) || 0) : 0) + 'P';

    var empty = $('#myPointLogsEmpty');
    var note = $('#myPointLogsNote');
    var rows = state.myPointLogs;

    if (!user) { el.innerHTML = ''; if (empty) empty.hidden = true; if (note) note.hidden = true; return; }

    /* 아직 서버 테이블이 없을 때 — 에러 대신 조용한 안내 */
    if (rows == null) {
      el.innerHTML = '';
      if (empty) empty.hidden = true;
      if (note) {
        note.hidden = false;
        note.innerHTML = '포인트 내역을 준비하고 있어요. 지금까지 쌓인 포인트는 위 <b>보유 포인트</b>에서 확인할 수 있습니다.';
      }
      return;
    }
    if (note) note.hidden = true;

    if (!rows.length) {
      el.innerHTML = '';
      if (empty) empty.hidden = false;
      return;
    }
    if (empty) empty.hidden = true;

    el.innerHTML = rows.map(function (l) {
      var plus = Number(l.delta) > 0;
      return '<li class="point-log">' +
          '<span class="pl-mark ' + (plus ? 'is-plus' : 'is-minus') + '" aria-hidden="true">' + (plus ? '+' : '−') + '</span>' +
          '<div class="pl-main">' +
            '<b class="pl-reason">' + h(pointReasonLabel(l)) + '</b>' +
            '<span class="pl-when">' + formatDateTime(l.at) + '</span>' +
          '</div>' +
          '<div class="pl-side">' +
            '<b class="pl-amount ' + (plus ? 'is-plus' : 'is-minus') + '">' + (plus ? '+' : '−') + fmt(Math.abs(Number(l.delta) || 0)) + 'P</b>' +
            (l.afterPoints != null ? '<span class="pl-after">잔액 ' + fmt(Number(l.afterPoints) || 0) + 'P</span>' : '') +
          '</div>' +
        '</li>';
    }).join('');
  }

  function statusLabel(s) {
    return { '보관중': '보관중', '배송신청': '배송 신청', '출고완료': '출고 완료', '포인트지급': '포인트 지급', '포인트전환': '포인트 전환' }[s] || s || '-';
  }
  function statusClass(s) {
    return { '보관중': 'st-hold', '배송신청': 'st-request', '출고완료': 'st-shipped', '포인트지급': 'st-point', '포인트전환': 'st-point' }[s] || '';
  }

  /* v4.4.21 — 합배송 선택 상태에서 지금 보관중이 아닌 상품 id 는 조용히 버린다
     (다른 탭에서 배송 신청·포인트 전환한 상품이 선택에 남지 않게) */
  function pruneBatchSelection() {
    var ok = {};
    (state.myDraws || []).forEach(function (d) { if (d.itemStatus === '보관중') ok[d.id] = 1; });
    ui.selDraws = (ui.selDraws || []).filter(function (id) { return !!ok[id]; });
  }

  function holdItems() {
    return (state.myDraws || []).filter(function (d) { return d.itemStatus === '보관중'; });
  }

  /* 선택 수·전체 선택 체크·버튼 문구를 한 번에 맞춘다 (목록을 다시 그리지 않는다) */
  function syncBatchSelectionUI() {
    var ids = ui.selDraws || [];
    var holds = holdItems();
    var n = ids.length;
    $$('#myInventory [data-pick]').forEach(function (cb) {
      var on = ids.indexOf(cb.getAttribute('data-pick')) !== -1;
      if (cb.checked !== on) cb.checked = on;
      var card = cb.closest ? cb.closest('.inv-card') : null;
      if (card) card.classList.toggle('is-picked', on);
    });
    var all = $('#batchAll');
    if (all) {
      all.checked = holds.length > 0 && n >= holds.length;
      all.indeterminate = n > 0 && n < holds.length;
      all.disabled = holds.length === 0;
    }
    var cnt = $('#batchCount');
    if (cnt) {
      cnt.textContent = n > 0
        ? ('선택 ' + fmt(n) + '개 · 전체 ' + fmt(holds.length) + '개')
        : (fmt(holds.length) + '개 보관중');
    }
    var btn = $('#batchBtn');
    if (btn) {
      /* v4.4.52 — 출고 대기 중인 상자가 있으면 합배송은 추가 0P */
      var bFeeTxt = pendingDelivery() ? '0P' : (won(DELIVERY_FEE_POINTS));
      btn.textContent = n > 0
        ? ('선택 ' + fmt(n) + '개 합배송 신청 · ' + bFeeTxt)
        : ('합배송 신청 · ' + bFeeTxt);
      btn.disabled = n === 0;
      btn.setAttribute('aria-disabled', n === 0 ? 'true' : 'false');
    }
  }

  /* 보관중 상품 위에 붙는 합배송 선택 바 — 보관중이 없으면 아예 그리지 않는다 */
  function batchBarHTML() {
    var holds = holdItems();
    if (!holds.length) return '';
    var n = (ui.selDraws || []).length;
    var pend = pendingDelivery();
    var feeTxt = pend ? '0P' : (won(DELIVERY_FEE_POINTS));
    var hint = pend
      ? ('이미 출고 대기 중인 <b>' + fmt(deliveryBoxCount(pend)) + '건</b> 상자에 함께 담겨 <b>추가 배송비 0P</b>예요. 받는 분·주소도 기존 배송지로 채워집니다.')
      : ('여러 개를 골라도 <b>신청 1건</b>으로 묶여 택배비 <b>' + won(DELIVERY_FEE_POINTS) + '가 한 번만</b> 나가요. 보유 포인트로 바꿔 낼 수도 있습니다.');
    return '<div class="batch-bar" id="batchBar">' +
      '<div class="batch-bar-head">' +
        '<label class="batch-all" for="batchAll">' +
          '<input type="checkbox" id="batchAll" class="pick-box"' + (n > 0 && n >= holds.length ? ' checked' : '') + (n > 0 && n < holds.length ? ' data-indeterminate="1"' : '') + '>' +
          '<span>보관중 전체 선택</span>' +
        '</label>' +
        '<em class="batch-count" id="batchCount">' + (n > 0 ? '선택 ' + fmt(n) + '개 · 전체 ' + fmt(holds.length) + '개' : fmt(holds.length) + '개 보관중') + '</em>' +
      '</div>' +
      '<button type="button" class="btn btn-primary batch-btn" id="batchBtn" data-action="open-batch-delivery"' + (n === 0 ? ' disabled aria-disabled="true"' : ' aria-disabled="false"') + '>' +
        (n > 0 ? '선택 ' + fmt(n) + '개 합배송 신청 · ' + feeTxt : '합배송 신청 · ' + feeTxt) +
      '</button>' +
      '<p class="batch-hint">' + hint + '</p>' +
    '</div>';
  }

  function renderMyInventory() {
    var el = $('#myInventory');
    if (!el) return;
    pruneBatchSelection();
    var head = shipNoticeBoxHTML('ship-note-panel') + deliveryPointsBarHTML();
    /* v4.4.52 — 이미 출고 대기 중인 배송이 있으면 합배송으로 묶을 수 있다고 먼저 알려 준다 */
    var pdInv = pendingDelivery();
    if (pdInv) head += pendingBoxNoticeHTML(pdInv);
    var items = (state.myDraws || []).filter(function (d) { return d.itemStatus !== '포인트지급'; });
    if (items.length) head += batchBarHTML();
    if (!items.length) {
      el.innerHTML = head + '<div class="card empty"><span class="empty-icon">' + icon('box') + '</span>' +
        '<p>보관 중인 상품이 없어요.<br>뽑기판에서 당첨되면 이곳에 담깁니다.</p>' +
        '<a class="btn btn-primary" href="#/board">뽑기판 열기</a></div>';
      return;
    }
    var picked = {};
    (ui.selDraws || []).forEach(function (id) { picked[id] = 1; });
    /* v4.6.23 — 굿즈 주문이 같은 상자로 묶였는지 (손님 내 보관함에서 같이 보여 준다) */
    var mergeIdx = buildShipMergeIndex(state.myDeliveries, state.myGoodsOrders);
    el.innerHTML = head + items.map(function (d) {
      var board = getBoard(d.boardId);
      var tier = board ? tierOf(board, d.grade) : null;
      /* v4.4.21 — 합배송은 대표 1건 기록 + batchDrawIds 에 묶인 상품 id 목록.
         묶인 상품도 같은 배송 기록(수령인·주소·운송장)을 보여 준다. */
      var dl = (state.myDeliveries || []).filter(function (x) {
        if (x.drawId === d.id) return true;
        return !!(x.batchDrawIds && x.batchDrawIds.indexOf(d.id) !== -1);
      })[0];
      var canAct = d.itemStatus === '보관중';
      var isLastOne = String(d.grade || '').toUpperCase() === 'LAST' || !!d.lastOne;
      var points = tier ? Number(tier.points || 0) : 0;
      var boardLastImg = (isLastOne && board && board.lastOneImage) ? board.lastOneImage : '';
      var isPicked = !!picked[d.id];
      var batchN = (dl && dl.batchDrawIds && dl.batchDrawIds.length > 1) ? dl.batchDrawIds.length : 0;
      /* v4.6.23 — 굿즈까지 같은 상자면 합배송 카드 안에 굿즈도 함께 보여 준다
         (여러 뽑기 상품이 묶인 카드에서는 대표 카드에서만 보여 중복을 막는다) */
      var mergedGoods = (dl && mergeIdx.byDelivery[dl.id]) ? mergeIdx.byDelivery[dl.id] : [];
      var showMerge = mergedGoods.length > 0 && (dl.drawId === d.id || !batchN);
      var mergeTotal = mergedGoods.length ? ((batchN || 1) + mergedGoods.length) : 0;
      /* v4.4.58 — 보관함 썸네일도 실제 상품 이미지로 보여 주고, 누르면 크게 본다
         (판 커버 배너가 아니라 그 등급의 상품컷만 — 없으면 기존 등급 글자 상자) */
      var tierImg = isLastOne ? boardLastImg : ((tier && (tierImageOf(tier) || tier.image)) || '');
      var thumbSrc = tierImg;
      var thumbName = d.tierLabel || (tier ? tier.label : '') || (isLastOne ? '라스트원 상품' : '당첨 상품');
      var thumbMark = isLastOne ? 'LAST' : gradeLetter(d.grade);
      var thumbAttrs = thumbSrc ? zoomAttrs({
        src: coverSrc(thumbSrc), name: thumbName, board: board ? board.title : '',
        mark: thumbMark, color: gradeColor(d.grade)
      }) : '';
      var thumbHTML = isLastOne
        ? '<div class="inv-thumb is-last"' + thumbAttrs + '>' + (thumbSrc
            ? '<img src="' + h(coverSrc(thumbSrc)) + '" alt="' + h(thumbName) + '" loading="lazy">'
            : '<b>L</b><i>LAST</i>') + '</div>'
        : '<div class="inv-thumb"' + (thumbSrc ? thumbAttrs : ' style="background:' + gradeColor(d.grade) + '"') + '>' + (thumbSrc
            ? '<img src="' + h(coverSrc(thumbSrc)) + '" alt="' + h(thumbName) + '" loading="lazy">' +
              '<span class="inv-thumb-grade" style="background:' + gradeColor(d.grade) + '" aria-hidden="true">' + h(gradeLetter(d.grade)) + '</span>'
            : h(gradeLetter(d.grade))) + '</div>';
      return '<article class="inv-card card' + (isLastOne ? ' is-lastone' : '') + (canAct ? ' is-selectable' : '') + (isPicked ? ' is-picked' : '') + '">' +
        (canAct
          ? '<label class="inv-pick" title="합배송에 담기"><input type="checkbox" class="pick-box" data-pick="' + h(d.id) + '"' +
              (isPicked ? ' checked' : '') + ' aria-label="' + h((d.tierLabel || '당첨 상품') + ' 합배송 선택') + '"></label>'
          : '') +
        thumbHTML +
        '<div class="inv-body">' +
          '<div class="inv-top"><span class="inv-board">' + h(board ? board.category : '') + ' · ' + h(board ? board.title : '삭제된 판') + '</span>' +
            (showMerge
              ? '<span class="badge batch-badge is-goods">' + icon('box') + ' 합배송 ' + fmt(mergeTotal) + '종 (굿즈 포함)</span>'
              : (batchN ? '<span class="badge batch-badge">' + icon('box') + ' 합배송 ' + fmt(batchN) + '건</span>' : '')) +
            '<span class="status-pill ' + statusClass(d.itemStatus) + '">' + statusLabel(d.itemStatus) + '</span></div>' +
          '<h3>' + (isLastOne ? '<span class="lw-tag">🏆 라스트원</span> ' : '') + h(d.tierLabel || (tier ? tier.label : '') || '당첨 상품') + '</h3>' +
          '<p class="inv-meta">' + drawNoLabel(d) + ' · ' + formatDateTime(d.at) + (isLastOne ? '' : (d.last ? ' · 마지막 1장' : '')) + '</p>' +
          (dl ? '<p class="inv-meta">' + icon('truck') + ' ' + h(dl.recipient) + ' · ' + h(dl.address) + '</p>' : '') +
          (dl && dl.tracking ? '<p class="inv-track">' + h(dl.carrier || '택배') + ' <b>' + h(dl.tracking) + '</b></p>' : '') +
          '<div class="inv-actions">' +
            (canAct ? '<button class="btn btn-primary btn-sm" data-action="open-delivery" data-id="' + h(d.id) + '">' + (pdInv ? '배송 신청 · 합배송 0P' : '배송 신청 · ' + won(DELIVERY_FEE_POINTS)) + '</button>' : '') +
            (canAct && points > 0 ? '<button class="btn btn-outline btn-sm" data-action="convert-points" data-id="' + h(d.id) + '">포인트 전환 +' + fmt(points) + 'P</button>' : '') +
            (d.itemStatus === '배송신청' ? '<span class="muted small">출고 준비 중이에요</span>' : '') +
            (d.itemStatus === '출고완료' ? '<span class="muted small">배송이 시작되었어요</span>' : '') +
            (d.itemStatus === '포인트전환' ? '<span class="muted small">' + fmt(d.points) + 'P로 전환 완료</span>' : '') +
          '</div>' +
          (showMerge
            ? '<div class="inv-merge">' +
                '<p class="inv-merge-head">' + icon('box') + ' 굿즈와 함께 한 상자로 나가요</p>' +
                '<ul class="delivery-batch-list">' + mergedGoods.map(goodsMergeItemHTML).join('') + '</ul>' +
              '</div>'
            : '') +
        '</div>' +
      '</article>';
    }).join('');
    syncBatchSelectionUI();
  }


  function renderMyHistory() {
    var tbody = $('#myHistoryTable tbody');
    var empty = $('#myHistoryEmpty');
    var table = $('#myHistoryTable');
    if (!tbody) return;
    var rows = (state.myDraws || []).slice();
    if (!rows.length) {
      tbody.innerHTML = '';
      if (empty) empty.hidden = false;
      if (table) table.hidden = true;
      return;
    }
    if (empty) empty.hidden = true;
    if (table) table.hidden = false;
    tbody.innerHTML = rows.map(function (d) {
      var board = getBoard(d.boardId);
      return '<tr>' +
        '<td class="num">' + formatDateTime(d.at) + '</td>' +
        '<td>' + (board ? '<a href="#/board/' + h(board.id) + '" class="inline-link">' + h(board.title) + '</a>' : '삭제된 판') + '</td>' +
        '<td class="num">' + drawNoLabel(d) + '</td>' +
        '<td><span class="grade-badge' + (String(d.grade || '').toUpperCase() === 'LAST' ? ' grade-last' : '') + '" style="background:' + gradeColor(d.grade) + ';width:28px;height:28px;font-size:12px">' + h(gradeLetter(d.grade)) + '</span></td>' +
        '<td>' + h(d.tierLabel || '') + (d.last || d.lastOne ? ' <span class="badge" style="font-size:10px">' + icon('crown') + ' 라스트원</span>' : '') + '</td>' +
        '<td><span class="status-pill ' + statusClass(d.itemStatus) + '">' + statusLabel(d.itemStatus) + '</span></td>' +
      '</tr>';
    }).join('');
  }

  /* =========================================================
     11. 당첨 내역
     ========================================================= */
  function renderWinners() {
    var select = $('#winnersBoardFilter');
    if (select) {
      var current = ui.winnersBoardId;
      paintHTML(select, '<option value="all">전체 판</option>' + state.boards.map(function (b) {
        return '<option value="' + h(b.id) + '">' + h(b.title) + '</option>';
      }).join(''));
      if (!state.boards.some(function (b) { return b.id === current; })) current = 'all';
      if (select.value !== current) select.value = current;
      ui.winnersBoardId = current;
    }

    var rows = (state.myDraws || []).filter(function (d) {
      return ui.winnersBoardId === 'all' || d.boardId === ui.winnersBoardId;
    });

    var stats = $('#winnersStats');
    if (stats) {
      var byGrade = {};
      rows.forEach(function (r) { byGrade[r.grade] = (byGrade[r.grade] || 0) + 1; });
      /* v4.3.0 — 등급이 26종을 넘어가므로 통계 칩은 '실제로 뽑힌 등급'만 보여 준다 */
      var grades = Object.keys(byGrade).filter(function (g) { return String(g).toUpperCase() !== 'LAST'; });
      grades.sort(function (a, b) {
        var ia = GRADES.indexOf(String(a).toUpperCase()), ib = GRADES.indexOf(String(b).toUpperCase());
        if (ia === -1) ia = 900; if (ib === -1) ib = 900;
        return ia - ib;
      });
      if (!grades.length) grades = GRADES.slice(0, 5);
      paintHTML(stats, '<div class="stat is-highlight"><span>총 뽑은 수</span><strong>' + fmt(rows.length) + '장</strong></div>' +
        grades.map(function (g) {
          return '<div class="stat"><span>' + g + '상</span><strong>' + fmt(byGrade[g] || 0) + '개</strong></div>';
        }).join('') +
        '<div class="stat"><span>라스트원</span><strong>' + fmt(rows.filter(function (r) { return r.lastOne || r.last; }).length) + '개</strong></div>');
    }

    var tbody = $('#winnersTable tbody');
    var empty = $('#winnersEmpty');
    var table = $('#winnersTable');
    if (tbody) {
      if (!rows.length) {
        paintHTML(tbody, '');
        if (empty) empty.hidden = false;
        if (table) table.hidden = true;
      } else {
        if (empty) empty.hidden = true;
        if (table) table.hidden = false;
        paintHTML(tbody, rows.map(function (r) {
          var board = getBoard(r.boardId);
          return '<tr>' +
            '<td class="num">' + formatDateTime(r.at) + '</td>' +
            '<td>' + (board ? '<a href="#/board/' + h(board.id) + '" class="inline-link">' + h(board.title) + '</a>' : '삭제된 판') + '</td>' +
            '<td class="num">' + drawNoLabel(r) + '</td>' +
            '<td><span class="grade-badge' + (String(r.grade || '').toUpperCase() === 'LAST' ? ' grade-last' : '') + '" style="background:' + gradeColor(r.grade) + ';width:28px;height:28px;font-size:12px">' + h(gradeLetter(r.grade)) + '</span></td>' +
            '<td>' + h(r.tierLabel || '') + (r.last || r.lastOne ? ' <span class="badge" style="font-size:10px">' + icon('crown') + ' 라스트원</span>' : '') + '</td>' +
            '<td><span class="status-pill ' + statusClass(r.itemStatus) + '">' + statusLabel(r.itemStatus) + '</span></td>' +
          '</tr>';
        }).join(''), 'w|' + ui.winnersBoardId + '|' + rows.length + '|' + rows.map(function (r) { return r.id + ':' + (r.itemStatus || ''); }).join(','));
      }
    }

    var notice = $('#winnersNotice');
    if (notice) {
      paintHTML(notice, '<h3>당첨 상품 수령 안내</h3><ul>' +
        '<li>당첨 상품은 <b>내 보관함</b>에 보관됩니다. 배송 신청 시 입력한 주소로 발송됩니다.</li>' +
        '<li>배송 신청 1회(개별 또는 합배송)당 <b>4,000P</b>가 보유 굿즈 포인트에서 차감됩니다. 여러 개를 합배송하면 한 번만 차감돼요. 포인트가 부족하면 신청할 수 없어요.</li>' +
        '<li>배송 신청 후에는 포인트 전환으로 바꿀 수 없어요.</li>' +
        '<li>굿즈 포인트는 하위 등급 당첨 시 자동 지급되며, 상품을 포인트로 전환해 받을 수도 있습니다.</li>' +
        '<li>결과에 문제가 있다고 느껴지면 공정성 검증 페이지에서 봉인 해시를 확인해 주세요.</li>' +
        '</ul>');
    }
  }

  /* =========================================================
     12. 공정성 검증
     ========================================================= */
  function fairnessNoticeHTML() {
    return '<h2>확률 · 이용 안내</h2>' +
      '<h3>1. 무작위 추첨 상품</h3>' +
      '<p>쿠지킹의 쿠지판은 판매 전 공개된 등급별 수량과 확률에 따라 번호별 결과가 무작위로 배정되는 상품입니다. 배정 결과는 판이 열리기 전 SHA-256 해시로 봉인되며, 결제·개봉 과정에서 변경되지 않습니다.</p>' +
      '<h3>2. 청약철회 제한</h3>' +
      '<p>「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항 제2호에 따라, 소비자의 사용 또는 일부 소비로 재판매가 곤란한 경우 청약철회가 제한됩니다. 교환 코드를 사용해 개봉한 경우가 이에 해당하며, 개봉 전에는 주문 취소가 가능합니다.</p>' +
      '<h3>3. 쿠폰(뽑기권)과 교환 코드</h3>' +
      '<p>뽑기권은 스마트스토어 결제 후 <b>휴대폰 문자(SMS)로 자동 발송되는 교환 코드</b>를 입력하면 회원 계정에 지급되는 1회용 쿠폰입니다. 교환 코드는 구매 1건당 1개가 발급되는 1회용 코드이며, 코드에 담긴 장수(예: 5장)만큼 뽑기권이 한 번에 지급됩니다. 모두 사용 후에는 재사용할 수 없습니다.</p>' +
      '<h3>4. 등급 및 상품</h3>' +
      '<p>등급별 상품 구성과 수량은 판마다 다르며, 판 화면에 공개됩니다. 실물 등급은 대부분 등급마다 1개씩이고, 하위 등급은 굿즈 포인트(P상)로 대체 지급됩니다. 라스트원상은 확률 추첨이 아니라 판의 마지막 1장을 뽑은 분께 추가로 지급되는 상입니다.</p>' +
      '<h3>5. 마지막 10장 순번제</h3>' +
      '<p>남은 티켓이 <b>10장 이하</b>가 되면 여러 장을 한꺼번에 뽑는 <b>5회 연속뽑기는 자동으로 잠깁니다.</b> 이때는 <b>줄서기(대기 순번)</b>에 참여한 뒤 <b>본인 차례에 60초 안에 1장씩</b> 뽑을 수 있으며, 60초 안에 뽑지 않거나 1장을 뽑고 나면 차례는 다음 대기자에게 넘어갑니다. 판에 남은 장수를 전부 뽑는 <b>통털이</b>도 같은 순번 규칙으로 <b>본인 차례일 때만</b> 시작할 수 있습니다. 판의 <b>마지막 1장</b>을 뽑은 회원에게는 <b>라스트원 상품</b>이 지급됩니다.</p>' +
      '<h3>6. 상품 수령</h3>' +
      '<p>당첨 상품은 내 보관함에서 배송 신청한 주소로 발송됩니다. 주소 오류로 인한 반송은 재발송 비용이 발생할 수 있습니다.</p>' +
      '<h3>7. 배송비 · 포인트</h3>' +
      '<p><span data-ship-notice>' + h(shippingNotice()) + '</span></p>' +
      '<p class="ship-bonus-line">' + SHIP_BONUS_NOTICE + '</p>' +
      '<p>배송 신청 1회(개별 또는 여러 상품을 묶은 합배송)당 <b>4,000P</b>가 보유 굿즈 포인트에서 차감되며, 포인트가 4,000P 미만이면 신청할 수 없습니다. 합배송은 몇 건을 묶어도 4,000P가 한 번만 차감됩니다. 차감된 포인트는 돌려받을 수 없습니다.</p>' +
      '<p class="fair-hint">배송비·포인트·교환 코드 문의는 카카오톡 채널 1:1 상담으로 받고 있습니다.</p>' +
      kakaoPillHTML('kakao-pill-sm') +
      '<h3>8. 성인 전용 서비스 · 미성년자 결제 제한</h3>' +
      '<p>쿠지킹은 <b>만 19세 이상 성인 전용</b> 서비스입니다. 가입 시 만 19세 이상 성인임을 확인하며, 미성년자는 가입·결제·이용을 할 수 없습니다. 미성년자가 법정대리인의 동의 없이 결제하거나 성인인 것처럼 속여 결제한 경우 회사는 거래를 취소하거나 이용을 제한할 수 있으며, 이미 교환 코드를 사용해 랜덤 뽑기를 개봉(사용)한 경우에는 전자상거래법 제17조 제2항 제2호에 따라 청약철회·환불이 제한됩니다.</p>' +
      '<h3>9. 결과 검증</h3>' +
      '<p>판 종료 후 공개되는 시드와 이 페이지의 검증 도구로 누구나 결과를 다시 계산해 볼 수 있습니다. 계산 규칙은 아래와 같습니다.</p>' +
      '<p style="font-family:var(--font-mono);font-size:11.5px;background:#fff;border:1px solid var(--line-strong);border-radius:8px;padding:10px;margin-top:6px">' +
      'for n in 1..N: h(n) = SHA-256(seed + ":" + n)<br>' +
      'sort tickets by h(n) ascending<br>' +
      'assign prizes in order: A상 → B상 → … (수량만큼)' +
      '</p>' +
      '<p class="muted" style="margin-top:10px;font-size:11.5px">※ 본 안내 문구는 판매 개시 전 최종 검토를 거쳐 확정됩니다.</p>';
  }

  function renderFairness() {
    /* v4.4.33 — 준비중(오픈 예정) 판은 아직 시작하지 않은 판이라 공정성 검증 목록에서 뺀다 */
    var pool = listedBoards().filter(function (b) { return !isPreparingBoard(b); });
    if (!pool.length) pool = publicBoards().filter(function (b) { return !isPreparingBoard(b); });
    if (!pool.length) pool = publicBoards();
    var board = getBoard(ui.fairnessBoardId) || pool[0] || publicBoards()[0];
    var select = $('#fairBoardSelect');
    if (!board) return;
    ui.fairnessBoardId = board.id;
    if (select) {
      select.innerHTML = pool.map(function (b) {
        return '<option value="' + h(b.id) + '">' + h(b.title) + '</option>';
      }).join('');
      select.value = board.id;
    }
    var meta = $('#fairBoardMeta');
    if (meta) meta.textContent = fmt(board.tickets) + '장 · 판매 ' + fmt(openedCount(board)) + '장 · ' + (board.status === 'open' ? '판매 중' : (isPreparingBoard(board) ? '준비중' : '마감'));

    var hashEl = $('#fairHash');
    if (hashEl) hashEl.textContent = board.seedHash || '—';

    /* v4.3.7 — seed 는 판이 종료(closed)된 뒤에만 서버에서 내려온다.
       진행 중인 판은 관리자도 볼 수 없고, 공정성 화면은 봉인 해시만 보여 준다. */
    var seedOpen = !!board.seed;
    var revealed = isRevealed(board);
    var badge = $('#fairSealBadge');
    if (badge) {
      badge.textContent = seedOpen ? '시드 공개 완료' : '봉인 중';
      badge.className = 'badge ' + (seedOpen ? 'badge-live' : '');
    }
    var hint = $('#fairSealHint');
    if (hint) {
      hint.textContent = seedOpen
        ? '판이 종료되어 시드가 공개되었습니다. 아래 시드로 해시와 번호별 배치를 직접 검증해 보세요.'
        : (revealed
          ? '모든 번호가 판매되었습니다. 판을 종료(마감)하면 시드가 공개됩니다.'
          : '판매 중에는 시드가 공개되지 않습니다. 위 해시는 판매 전에 공개된 값이며, 판 종료 후 시드가 공개됩니다.');
    }
    var seedBox = $('#fairSeedReveal');
    if (seedBox) {
      seedBox.hidden = !seedOpen;
      var seedEl = $('#fairSeed');
      if (seedEl) seedEl.textContent = seedOpen ? board.seed : '판 종료 후 공개';
    }
    var vhForm = $('[data-form="verify-hash"]');
    var vtForm = $('[data-form="verify-ticket"]');
    if (vhForm) {
      var vhInput = vhForm.querySelector('input[name="seed"]');
      var vhBtn = vhForm.querySelector('button[type="submit"]');
      if (vhInput) {
        vhInput.disabled = !seedOpen;
        vhInput.placeholder = seedOpen ? '공개된 시드 입력 (예: 9f2c…)' : '판매 종료 후 시드가 공개되면 입력할 수 있어요';
        if (!seedOpen) vhInput.value = '';
      }
      if (vhBtn) vhBtn.disabled = !seedOpen;
    }
    if (vtForm) {
      var vtInput = vtForm.querySelector('input[name="seed"]');
      var vtTicket = vtForm.querySelector('input[name="ticket"]');
      var vtBtn = vtForm.querySelector('button[type="submit"]');
      if (vtInput) {
        vtInput.disabled = !seedOpen;
        vtInput.placeholder = seedOpen ? '공개된 시드 64자리' : '판매 종료 후 시드 공개';
        if (!seedOpen) vtInput.value = '';
      }
      if (vtTicket) {
        vtTicket.disabled = !seedOpen;
        vtTicket.max = String(board.tickets || 300);
        vtTicket.placeholder = '1 ~ ' + (board.tickets || 300);
      }
      if (vtBtn) vtBtn.disabled = !seedOpen;
    }
    var metaList = $('#fairMeta');
    if (metaList) {
      metaList.innerHTML =
        '<dt>봉인 시각</dt><dd>' + formatDateTime(board.sealedAt || board.createdAt) + '</dd>' +
        '<dt>판매 상태</dt><dd>' + (board.status === 'open' ? '판매 중' : (isPreparingBoard(board) ? '준비중' : '마감')) + '</dd>' +
        '<dt>전체 장수</dt><dd>' + fmt(board.tickets) + '장</dd>' +
        '<dt>판매</dt><dd>' + fmt(openedCount(board)) + '장</dd>' +
        '<dt>남은 번호</dt><dd>' + fmt(remaining(board)) + '장</dd>';
    }
    var probBody = $('#probTable tbody');
    if (probBody) {
      var maxPct = Math.max.apply(null, board.tiers.map(function (t) { return t.count / board.tickets * 100; }).concat([1]));
      probBody.innerHTML = board.tiers.map(function (t) {
        var pct = t.count / board.tickets * 100;
        return '<tr>' +
          '<td><span class="grade-badge" style="background:' + gradeColor(t.grade) + ';width:28px;height:28px;font-size:12px">' + h(pubGrade(t.grade)) + '</span></td>' +
          '<td>' + h(t.label) + '</td>' +
          '<td class="num">' + fmt(t.count) + '개</td>' +
          '<td><span class="prob-bar"><span class="prob-bar-track"><span class="prob-bar-fill" style="width:' + Math.max(4, pct / maxPct * 100) + '%"></span></span>' +
          '<b style="font-variant-numeric:tabular-nums">' + pct.toFixed(1).replace(/\.0$/, '') + '%</b></span></td>' +
        '</tr>';
      }).join('');
    }
    var totalEl = $('#fairProbTotal');
    if (totalEl) totalEl.textContent = '합계 ' + fmt(tierSum(board)) + ' / ' + fmt(board.tickets) + '장';
    var legal = $('#fairnessNotice');
    if (legal) legal.innerHTML = fairnessNoticeHTML();
  }

  function verifyHash(seed) {
    var board = getBoard(ui.fairnessBoardId) || publicBoards()[0];
    var box = $('#verifyResult');
    if (!box || !board) return;
    if (!board.seed) {
      box.hidden = false;
      box.className = 'verify-result fail';
      box.innerHTML = '<div class="vr-title">' + icon('alert') + ' 아직 시드가 공개되지 않은 판입니다</div>' +
        '<p class="muted" style="margin-top:4px">판매 중에는 시드가 비공개이며, 판이 종료되면 시드가 공개되어 바로 검증할 수 있습니다.</p>';
      return;
    }
    var value = String(seed || '').trim();
    if (!value) {
      box.hidden = false;
      box.className = 'verify-result fail';
      box.innerHTML = '<div class="vr-title">' + icon('alert') + ' 시드를 입력해 주세요</div>';
      return;
    }
    if (value === board.seedHash) {
      box.hidden = false;
      box.className = 'verify-result fail';
      box.innerHTML = '<div class="vr-title">' + icon('alert') + ' 입력하신 값은 시드가 아니라 봉인 해시입니다</div>' +
        '<p class="muted" style="margin-top:4px">위의 <b>공개된 시드</b>를 복사하거나 "검증 도구에 넣기" 버튼을 눌러 주세요.</p>';
      return;
    }
    sha256Hex(value).then(function (computed) {
      var match = computed === board.seedHash;
      box.hidden = false;
      box.className = 'verify-result ' + (match ? 'ok' : 'fail');
      box.innerHTML = '<div class="vr-title">' + icon(match ? 'check' : 'x') + ' ' + (match ? '봉인 해시와 일치합니다' : '봉인 해시와 일치하지 않습니다') + '</div>' +
        '<span class="muted">계산된 해시</span>' +
        '<code data-role="computed">' + h(computed) + '</code>' +
        '<span class="muted">공개된 봉인 해시</span>' +
        '<code>' + h(board.seedHash) + '</code>';
    });
  }

  function verifyTicket(seed, ticketNo) {
    var board = getBoard(ui.fairnessBoardId) || publicBoards()[0];
    var box = $('#verifyTicketResult');
    if (!box || !board) return;
    if (!board.seed) {
      box.hidden = false;
      box.className = 'verify-result fail';
      box.innerHTML = '<div class="vr-title">' + icon('alert') + ' 아직 시드가 공개되지 않은 판입니다</div>' +
        '<p class="muted" style="margin-top:4px">판매 종료 후 시드가 공개되면 번호별 결과를 검증할 수 있습니다.</p>';
      return;
    }
    /* v4.6.10 — 지난 판의 판매 내역을 아직 안 읽었으면 '판매되지 않은 번호'로 잘못 단정하지 않는다 */
    if (board.status !== 'open' && !board.opensComplete) {
      box.hidden = false;
      box.className = 'verify-result';
      box.innerHTML = '<div class="vr-title">' + icon('clock') + ' 판매 내역을 불러오고 있어요</div>' +
        '<p class="muted" style="margin-top:4px">잠시 후 다시 확인해 주세요.</p>';
      ensureClosedSold();
      return;
    }
    var value = String(seed || '').trim();
    var n = Number(ticketNo);
    box.hidden = false;
    if (!value) {
      box.className = 'verify-result fail';
      box.innerHTML = '<div class="vr-title">' + icon('alert') + ' 시드를 입력해 주세요</div>';
      return;
    }
    if (value === board.seedHash) {
      box.className = 'verify-result fail';
      box.innerHTML = '<div class="vr-title">' + icon('alert') + ' 입력하신 값은 시드가 아니라 봉인 해시입니다</div>' +
        '<p class="muted" style="margin-top:4px">위의 <b>공개된 시드</b>를 넣어 계산해 주세요.</p>';
      return;
    }
    if (!Number.isInteger(n) || n < 1 || n > board.tickets) {
      box.className = 'verify-result fail';
      box.innerHTML = '<div class="vr-title">' + icon('alert') + ' 번호를 확인해 주세요</div><p>1 ~ ' + fmt(board.tickets) + ' 사이의 번호를 입력해 주세요.</p>';
      return;
    }
    computeMapping(value, board.tickets, board.tiers).then(function (map) {
      var grade = map[n];
      var tier = tierOf(board, grade) || { label: '', points: 0 };
      var recorded = (board.opens || []).filter(function (o) { return o.n === n; })[0];
      var agreement = recorded
        ? (recorded.grade === grade ? '기록된 결과와 일치합니다.' : '기록된 결과(' + gradeName(recorded.grade) + ')와 다릅니다.')
        : '아직 판매되지 않은 번호입니다.';
      box.className = 'verify-result ' + (recorded && recorded.grade !== grade ? 'fail' : 'ok');
      box.innerHTML = '<div class="vr-title">' + n + '번 → ' + h(gradeName(grade)) + '</div>' +
        '<p>' + h(tier.label || '') + (tier.points ? ' · ' + (tier.pointOnly ? '굿즈 포인트 ' + fmt(tier.points) + 'P' : '포인트 전환 ' + fmt(tier.points) + 'P') : '') + '</p>' +
        '<p class="muted" style="margin-top:6px">' + h(agreement) + '</p>';
    });
  }

  /* =========================================================
     13. 관리자
     ========================================================= */
  /* v4.5.71 — 관리자 여부는 Supabase 로그인 세션(state.me.isAdmin = profiles.is_admin) 하나로만 판단한다.
     예전 오프라인 데모용 PIN 잠금(0000)·세션 플래그는 완전히 없앴다. */
  function isAdminUnlocked() {
    return !!(state && state.me && state.me.isAdmin);
  }

  /* =========================================================
     v4.5.71 — 관리자 화면은 관리자 계정으로 확인된 뒤에만 그린다
     ---------------------------------------------------------
     · index.html 에는 관리자 화면 마크업이 없다. 관리자로 확인되면
       그때 처음 assets/admin-panel.js 를 내려받아 #adminView 에 넣는다.
     · 관리자가 아니면 안내 카드만 두고 지우므로, 공개 소스나 페이지에는
       관리자 메뉴·문구가 남지 않는다.
     ========================================================= */
  var adminMarkupPromise = null;

  function mountAdminMarkup() {
    var view = $('#adminView');
    if (!view || view.getAttribute('data-admin-ready') === '1') return;
    view.innerHTML = window.KJ_ADMIN_HTML || '';
    view.setAttribute('data-admin-ready', '1');
    ensureAdminNav(true);
  }

  /* v4.5.71 — 관리자 메뉴도 index.html 에 두지 않고, 관리자로 확인된 뒤에만 붙인다. */
  function ensureAdminNav(on) {
    var nav = $('#mainNav');
    if (!nav) return;
    var link = nav.querySelector('[data-nav="admin"]');
    if (!on) {
      if (link && link.parentNode) link.parentNode.removeChild(link);
      return;
    }
    if (link || !isAdminUnlocked()) return;
    var a = document.createElement('a');
    a.href = '#/admin';
    a.setAttribute('data-nav', 'admin');
    a.textContent = '관리자';
    var kakao = nav.querySelector('.nav-kakao');
    if (kakao) nav.insertBefore(a, kakao); else nav.appendChild(a);
  }

  function ensureAdminMarkup() {
    if (adminMarkupPromise) return adminMarkupPromise;
    if (window.KJ_ADMIN_HTML) {
      mountAdminMarkup();
      adminMarkupPromise = Promise.resolve();
      return adminMarkupPromise;
    }
    var appScript = document.querySelector('script[src*="assets/app.js"]');
    var m = appScript && String(appScript.getAttribute('src') || '').match(/[?&]v=([^&]+)/);
    var ver = m ? m[1] : '';
    adminMarkupPromise = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = 'assets/admin-panel.js' + (ver ? '?v=' + ver : '');
      s.async = true;
      s.onload = function () { mountAdminMarkup(); resolve(); };
      s.onerror = function () {
        adminMarkupPromise = null;
        reject(new Error('관리자 화면을 불러오지 못했습니다. 새로고침해 주세요.'));
      };
      document.head.appendChild(s);
    });
    return adminMarkupPromise;
  }

  function adminGateHTML(kind) {
    if (kind === 'login') {
      return '<div class="container page"><div class="admin-gate card" id="adminGate">' +
        '<span class="gate-icon">' + icon('alert') + '</span>' +
        '<h2>관리자 전용 페이지입니다</h2>' +
        '<p class="muted">관리자 계정으로 로그인해 주세요.</p>' +
        '<div class="btn-row" style="justify-content:center"><button class="btn btn-primary" data-action="open-auth">로그인</button><a class="btn btn-outline" href="#/board">홈으로</a></div>' +
        '</div></div>';
    }
    return '<div class="container page"><div class="admin-gate card" id="adminGate">' +
      '<span class="gate-icon">' + icon('alert') + '</span>' +
      '<h2>접근 권한이 없습니다</h2>' +
      '<p class="muted">관리자 계정만 이용할 수 있어요.</p>' +
      '<div class="btn-row" style="justify-content:center"><a class="btn btn-outline" href="#/board">홈으로</a></div>' +
      '</div></div>';
  }

  function renderAdmin() {
    var view = $('#adminView');
    if (!view) return;

    if (!isAdminUnlocked()) {
      /* 관리자가 아니면 관리자 마크업을 문서에서 지운다 */
      if (view.getAttribute('data-admin-ready') === '1') view.removeAttribute('data-admin-ready');
      ensureAdminNav(false);
      view.innerHTML = adminGateHTML(state.me ? 'deny' : 'login');
      return;
    }

    ensureAdminMarkup().then(function () {
      var gate = $('#adminGate');
      var panel = $('#adminPanel');
      if (gate) gate.hidden = true;
      if (!panel) return;
      panel.hidden = false;
      ensureAdminNav(true);
      syncOwnerOnlyAdminUI();
      renderAdminTabs();
      ensureAdminData();
    }).catch(function (e) {
      view.innerHTML = adminGateHTML('deny');
      toast(errMsg(e), 'err');
    });
  }

  /* =========================================================
     v4.5.36 — 💳 카드결제·쿠폰(매출·결제 내역)은 대표자 계정 전용
     ---------------------------------------------------------
     · 일반 관리자(is_admin = true)에게는 이 탭 자체를 만들지 않는다.
       (탭 버튼·패널을 화면에서 감추고, ui.adminTab 을 'cardpay' 로 바꿔도
        회원 탭으로 되돌린다 — URL·콘솔로도 열리지 않게)
     · 화면은 보조 장치일 뿐이고, 실제 차단은 DB RLS 가 한다:
       supabase/kujiking_owner_only_cardpay_rls.sql (kj_payments·exchange_codes)
     ========================================================= */
  var OWNER_EMAIL = 'nowon7607@naver.com';
  function isOwner() {
    return !!(state && state.me && String(state.me.email || '').toLowerCase() === OWNER_EMAIL);
  }

  /* v4.5.42 — 💳 카드결제·쿠폰 탭은 모든 관리자에게 열려 있고, 금액(수익)만 isOwner() 전용으로 표시 */
  function syncOwnerOnlyAdminUI() {
    var tab = document.querySelector('[data-admin-tab="cardpay"]');
    var panel = document.querySelector('[data-admin-panel="cardpay"]');
    if (tab) {
      tab.style.display = '';
      tab.disabled = false;
      tab.setAttribute('aria-hidden', 'false');
    }
    if (panel) {
      panel.style.display = '';
      panel.setAttribute('aria-hidden', 'false');
    }
  }

  function renderAdminTabs() {
    $$('.admin-tab').forEach(function (t) {
      t.classList.toggle('active', t.getAttribute('data-admin-tab') === ui.adminTab);
    });
    $$('.admin-tab-panel').forEach(function (p) {
      p.classList.toggle('active', p.getAttribute('data-admin-panel') === ui.adminTab);
    });
    /* v4.4.53 — 탭이 한 줄 가로 스크롤이 되면서, 고른 탭이 화면 밖에 있으면 안으로 끌어온다 */
    var tabBox = document.querySelector('.admin-tabs');
    var tabOn = tabBox ? tabBox.querySelector('.admin-tab.active') : null;
    if (tabBox && tabOn) {
      var tb = tabBox.getBoundingClientRect(), ab = tabOn.getBoundingClientRect();
      if (ab.left < tb.left + 2) tabBox.scrollLeft -= (tb.left - ab.left) + 10;
      else if (ab.right > tb.right - 2) tabBox.scrollLeft += (ab.right - tb.right) + 10;
    }
    updateAdminTabCounts();

    if (ui.adminTab === 'members') renderMembersTab();
    if (ui.adminTab === 'notes') renderNotesTab();
    if (ui.adminTab === 'boards') renderBoardsTab();
    if (ui.adminTab === 'goods') renderGoodsTab();
    if (ui.adminTab === 'shipping') renderShippingTab();
    if (ui.adminTab === 'goodsShipping') renderGoodsOrders();
    if (ui.adminTab === 'holding') renderAdminHoldingDraws();
    if (ui.adminTab === 'converts') renderPointConverts();
    if (ui.adminTab === 'codes') renderCodesTab();
    if (ui.adminTab === 'cardpay') renderCardPayTab();
    if (ui.adminTab === 'settings') renderSettingsTab();
  }

  /* =========================================================
     v4.6.19 — 관리자 상단 탭 배지
     ---------------------------------------------------------
     · 🎁 굿즈 배송 = 아직 출고 완료가 아닌 굿즈 교환 주문 수
     · 📦 보관중 실물 = 배송 신청 안 한 보관중 실물 수 (P 등급 제외)
     · 탭을 열지 않아도 몇 건 쌓였는지 보이게, 데이터가 갱신될 때마다 채운다.
     · 0건이면 배지를 숨긴다.
     ========================================================= */
  function updateAdminTabCounts() {
    var gTab = $('#goodsShippingTabCount');
    if (gTab) {
      var waiting = (state.adminGoodsOrders || []).filter(function (o) {
        return o && o.status !== '출고완료';
      }).length;
      gTab.textContent = fmt(waiting);
      gTab.hidden = !waiting;
    }
    var hTab = $('#holdingTabCount');
    if (hTab) {
      var holding = (state.adminHoldingDraws || []).filter(function (d) {
        return d && !isPointPrize(d);
      }).length;
      hTab.textContent = fmt(holding);
      hTab.hidden = !holding;
    }
  }

  /* Supabase 모드에서는 관리자 데이터(회원·요청·배송·코드)를 한 번 받아옵니다. */
  function ensureAdminData(force) {
    if (Backend.mode !== 'supabase' || ui.adminBusy) return;
    ui.adminBusy = true;
    if (force) {
      state.adminLoaded = false;
      state.adminError = null;
    }
    renderAdminTabs();
    Backend.loadAdmin().then(function () {
      ui.adminBusy = false;
      renderAdminTabs();
    }).catch(function (e) {
      ui.adminBusy = false;
      state.adminLoaded = true;
      state.adminError = errMsg(e);
      renderAdminTabs();
      toast(errMsg(e), 'err');
    });
  }

  /* =========================================================
     v4.4.31 — 관리자 목록 페이지네이션 (1페이지 15개)
     회원·판·굿즈·배송·굿즈배송·포인트전환·코드처럼 길어질 수 있는 목록을
     15개씩 끊어 보여 주고, 목록별 현재 페이지는 ui.pages 에 남겨 둔다.
     (출고 처리처럼 다시 그려져도 보던 페이지가 유지된다)
     ========================================================= */
  var PAGE_SIZE = 15;

  var ADMIN_PAGERS = {
    members: { id: 'membersPager', unit: '명' },
    boards: { id: 'boardsPager', unit: '개' },
    goods: { id: 'goodsPager', unit: '개' },
    deliveries: { id: 'deliveryPager', unit: '건' },
    goodsOrders: { id: 'goodsOrderPager', unit: '건' },
    holdingDraws: { id: 'adminHoldingPager', unit: '건' },
    pointConverts: { id: 'pointConvertPager', unit: '건' },
    /* v4.6.19 — 포인트 전환 '회원별' 보기는 회원 수로 끊어 본다(같은 페이지 버튼을 쓴다) */
    pointConvertMembers: { id: 'pointConvertPager', unit: '명' },
    codes: { id: 'codesPager', unit: '개' },
    notes: { id: 'adminNotesPager', unit: '건' }
  };

  function resetPage(key) {
    if (!ui.pages) ui.pages = {};
    ui.pages[key] = 1;
  }

  function pageIndex(key) {
    var p = Math.floor(Number(ui.pages && ui.pages[key]) || 1);
    return p >= 1 ? p : 1;
  }

  /* 전체 rows → 이번 페이지에 보여 줄 15개 + 페이지 정보(총 건수·현재/마지막) */
  function pageSlice(key, rows) {
    rows = rows || [];
    var total = rows.length;
    var pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
    var page = Math.min(pageIndex(key), pages);
    if (!ui.pages) ui.pages = {};
    ui.pages[key] = page;
    var start = (page - 1) * PAGE_SIZE;
    return {
      total: total, pages: pages, page: page,
      start: start, end: Math.min(start + PAGE_SIZE, total),
      rows: rows.slice(start, start + PAGE_SIZE)
    };
  }

  /* 1 … 4 [5] 6 … 9 처럼 페이지 번호 창을 만든다 */
  function pageNumbers(page, pages) {
    var out = [];
    var i;
    if (pages <= 7) {
      for (i = 1; i <= pages; i++) out.push(i);
      return out;
    }
    var from = Math.max(2, page - 2);
    var to = Math.min(pages - 1, page + 2);
    if (page <= 4) { from = 2; to = 5; }
    if (page >= pages - 3) { from = pages - 4; to = pages - 1; }
    out.push(1);
    if (from > 2) out.push('gap');
    for (i = from; i <= to; i++) out.push(i);
    if (to < pages - 1) out.push('gap');
    out.push(pages);
    return out;
  }

  function pagerHTML(key, pg) {
    if (!pg || !pg.total) return '';
    var meta = ADMIN_PAGERS[key] || {};
    var unit = meta.unit || '건';
    var nums = '';
    if (pg.pages > 1) {
      nums = pageNumbers(pg.page, pg.pages).map(function (n) {
        if (n === 'gap') return '<span class="pager-gap" aria-hidden="true">…</span>';
        return '<button type="button" class="pager-btn' + (n === pg.page ? ' is-on' : '') + '"' +
          ' data-action="admin-page" data-list="' + h(key) + '" data-page="' + n + '"' +
          (n === pg.page ? ' aria-current="page"' : '') + '>' + fmt(n) + '</button>';
      }).join('');
    }
    return '<div class="pager">' +
      '<span class="pager-sum">총 <b>' + fmt(pg.total) + '</b>' + unit +
        ' · <b>' + fmt(pg.page) + '</b>/' + fmt(pg.pages) + ' 페이지' +
        ' <em>' + fmt(pg.start + 1) + '–' + fmt(pg.end) + '번째</em></span>' +
      (pg.pages > 1
        ? '<div class="pager-btns" role="group" aria-label="페이지 이동">' +
            '<button type="button" class="pager-btn pager-nav" data-action="admin-page" data-list="' + h(key) + '" data-page="' + (pg.page - 1) + '"' +
              (pg.page <= 1 ? ' disabled aria-disabled="true"' : '') + '>‹ 이전</button>' +
            nums +
            '<button type="button" class="pager-btn pager-nav" data-action="admin-page" data-list="' + h(key) + '" data-page="' + (pg.page + 1) + '"' +
              (pg.page >= pg.pages ? ' disabled aria-disabled="true"' : '') + '>다음 ›</button>' +
          '</div>'
        : '') +
    '</div>';
  }

  function renderPager(key, pg) {
    var meta = ADMIN_PAGERS[key];
    var el = meta ? document.getElementById(meta.id) : null;
    if (!el) return;
    var html = pagerHTML(key, pg);
    el.innerHTML = html;
    el.hidden = !html;
  }

  function hidePager(key) {
    var meta = ADMIN_PAGERS[key];
    var el = meta ? document.getElementById(meta.id) : null;
    if (el) { el.innerHTML = ''; el.hidden = true; }
  }

  function refreshAdminList(key) {
    if (key === 'members') return renderMembersTab();
    if (key === 'boards') return renderBoardsTab();
    if (key === 'goods') return renderGoodsAdminList();
    if (key === 'deliveries') return renderShippingTab();
    if (key === 'goodsOrders') return renderGoodsOrders();
    /* v4.6.19 — 보관중 실물 페이지 버튼이 먹통이던 원인: 목록 새로고침 목록에 없었다 */
    if (key === 'holdingDraws') return renderAdminHoldingDraws();
    if (key === 'pointConverts') return renderPointConverts();
    if (key === 'pointConvertMembers') return renderPointConverts();
    if (key === 'codes') return renderCodesTable();
    if (key === 'notes') return renderAdminNotesList();
  }

  /* 페이지를 넘기면 목록 카드 상단이 화면 맨 위(고정 헤더 아래)에 오게 한다 */
  function scrollAdminCardTop(el) {
    var card = el && el.closest ? el.closest('.card') : null;
    if (!card) return;
    var header = document.getElementById('siteHeader');
    var offset = (header ? header.offsetHeight : 0) + 12;
    var top = card.getBoundingClientRect().top + (window.pageYOffset || 0) - offset;
    try { window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); }
    catch (e) { window.scrollTo(0, Math.max(0, top)); }
  }

  function renderMembersTab() {
    var stats = $('#adminStats');
    var members = state.adminMembers || [];
    var couponsLeft = members.reduce(function (s, m) { return s + (m.couponCount || 0); }, 0);
    var deliveries = (state.adminDeliveries || []).filter(function (d) { return d.status !== '출고완료'; }).length;
    var notLoaded = Backend.mode === 'supabase' && !state.adminLoaded;
    if (stats) {
      stats.innerHTML = '<div class="astat"><span>회원</span><strong>' + (notLoaded ? '…' : fmt(members.length) + '명') + '</strong></div>' +
        '<div class="astat"><span>미사용 쿠폰</span><strong>' + (notLoaded ? '…' : fmt(couponsLeft) + '장') + '</strong></div>' +
        '<div class="astat"><span>출고 대기</span><strong>' + (notLoaded ? '…' : fmt(deliveries) + '건') + '</strong></div>';
    }

    var q = (ui.memberQuery || '').toLowerCase();
    var allRows = members.filter(function (m) {
      if (!q) return true;
      return (m.nickname || '').toLowerCase().indexOf(q) !== -1 ||
        (m.email || '').toLowerCase().indexOf(q) !== -1 ||
        String(m.phone || '').replace(/[^0-9]/g, '').indexOf(q.replace(/[^0-9]/g, '')) !== -1;
    });
    /* v4.6.0 — 30명씩 끊어 보기: 앞에서 memberLimit명만 DOM에 그린다 */
    var limit = Math.max(30, Number(ui.memberLimit) || 30);
    ui.memberLimit = limit;
    var rows = allRows.slice(0, limit);
    var moreWrap = $('#membersMoreWrap');
    if (moreWrap) moreWrap.hidden = true;
    var mb = $('#membersTable tbody');
    var mEmpty = $('#membersEmpty');
    var mTable = $('#membersTable');
    if (mEmpty) mEmpty.innerHTML = '<p>조건에 맞는 회원이 없어요.</p>';
    if (mb) {
      if (notLoaded) {
        hidePager('members');
        mb.innerHTML = '';
        if (mTable) mTable.hidden = true;
        if (mEmpty) {
          mEmpty.hidden = false;
          mEmpty.innerHTML = '<p>회원 목록을 불러오는 중이에요…</p>';
        }
        return;
      }
      if (state.adminError && !allRows.length) {
        hidePager('members');
        mb.innerHTML = '';
        if (mTable) mTable.hidden = true;
        if (mEmpty) {
          mEmpty.hidden = false;
          mEmpty.innerHTML = '<p>회원 목록을 불러오지 못했어요.</p>' +
            '<p class="small muted">' + h(state.adminError) + '</p>' +
            '<button type="button" class="btn btn-outline btn-sm" data-action="admin-reload">다시 불러오기</button>';
        }
        return;
      }
      if (!allRows.length) {
        hidePager('members');
        mb.innerHTML = '';
        if (mEmpty) mEmpty.hidden = false;
        if (mTable) mTable.hidden = true;
      } else {
        if (mEmpty) mEmpty.hidden = true;
        if (mTable) mTable.hidden = false;
        mb.innerHTML = rows.map(function (m) {
          var isMe = !!(state.me && String(state.me.id) === String(m.id));
          var adminBtn = isMe
            ? '<span class="muted small">내 계정</span>'
            : '<button class="btn ' + (m.isAdmin ? 'btn-danger-ghost' : 'btn-outline') + ' btn-sm" data-action="set-admin" data-id="' + h(m.id) + '" data-make="' + (m.isAdmin ? '0' : '1') + '">' + (m.isAdmin ? '관리자 해제' : '관리자 지정') + '</button>';
          return '<tr>' +
            '<td><b>' + h(m.nickname) + '</b>' + (m.isAdmin ? ' <span class="badge" style="font-size:10px">관리자</span>' : '') + '<br><span class="muted small">' + h(m.email || '') + '</span></td>' +
            '<td class="num">' + h(m.phone || '-') + '</td>' +
            '<td class="num"><b>' + fmt(m.couponCount || 0) + '</b>장' +
              (Number(m.couponUsed || (state.adminCouponUsed || {})[m.id] || 0) > 0
                ? '<br><span class="muted small">사용 ' + fmt(Number(m.couponUsed || (state.adminCouponUsed || {})[m.id] || 0)) + '장</span>'
                : '') +
            '</td>' +
            '<td class="num">' + fmt(m.points || 0) + 'P</td>' +
            '<td class="num">' + fmt(m.drawCount || 0) + '회</td>' +
            '<td class="num">' + formatDate(m.createdAt) + '</td>' +
            '<td style="text-align:right;white-space:nowrap"><button class="btn btn-outline btn-sm" data-action="grant-open" data-id="' + h(m.id) + '">쿠폰 지급</button>' +
              (Number(m.couponCount || 0) > 0
                ? ' <button class="btn btn-danger-ghost btn-sm" data-action="revoke-open" data-id="' + h(m.id) + '">쿠폰 회수</button>'
                : '') +
              ' <button class="btn btn-outline btn-sm" data-action="points-open" data-id="' + h(m.id) + '">포인트 지급/차감</button>' +
              ' ' + adminBtn +
            '</td>' +
          '</tr>';
        }).join('');
        hidePager('members');
        var moreBtn = $('#membersMore');
        if (moreWrap && moreBtn) {
          var rest = allRows.length - rows.length;
          moreWrap.hidden = rest <= 0;
          if (rest > 0) moreBtn.textContent = '더 보기 (' + fmt(rows.length) + ' / 전체 ' + fmt(allRows.length) + '명)';
        }
      }
    }
  }

  /* =========================================================
     v4.5.67 — 관리자 › ✉️ 쪽지
     ─ 회원 목록(state.adminMembers)에서 검색·선택해 제목/내용을 보낸다
     ─ 전체 회원 일괄 발송 · 보낸 쪽지 목록(읽음 여부) · 삭제
     ─ member_notes SQL 전이면 발송 폼을 잠그고 안내만 보여 준다
     ========================================================= */
  function notesReady() {
    return Backend.mode === 'supabase' && !state.adminNotesError;
  }

  function noteFilteredMembers() {
    var q = String(ui.noteQuery || '').trim().toLowerCase();
    var digits = q.replace(/[^0-9]/g, '');
    var rows = state.adminMembers || [];
    if (!q) return rows.slice(0, 40);
    return rows.filter(function (m) {
      if ((m.nickname || '').toLowerCase().indexOf(q) !== -1) return true;
      if ((m.email || '').toLowerCase().indexOf(q) !== -1) return true;
      return !!digits && String(m.phone || '').replace(/[^0-9]/g, '').indexOf(digits) !== -1;
    }).slice(0, 40);
  }

  function notePickCount() {
    if (ui.noteAll) return (state.adminMembers || []).length;
    return Object.keys(ui.notePick || {}).length;
  }

  function renderNotePicker() {
    var box = $('#notePickList');
    var sum = $('#notePickSum');
    if (!box) return;
    var ready = notesReady();

    if (!ready) {
      box.innerHTML = '<p class="muted small">쪽지 표가 아직 없어 회원을 고를 수 없어요.</p>';
      box.classList.add('is-off');
      if (sum) sum.textContent = 'Supabase SQL Editor에서 kujiking_messages_sql.txt를 실행해 주세요.';
      updateNoteSendButton();
      return;
    }
    box.classList.toggle('is-off', !!ui.noteAll);

    if (Backend.mode === 'supabase' && !state.adminLoaded) {
      box.innerHTML = '<p class="muted small">회원 목록을 불러오는 중이에요…</p>';
      if (sum) sum.textContent = '받는 회원 …';
      return;
    }
    var rows = noteFilteredMembers();
    var picked = ui.notePick || {};
    box.innerHTML = rows.length ? rows.map(function (m) {
      return '<label class="note-pick-row">' +
          '<input type="checkbox" data-action="note-pick" data-id="' + h(m.id) + '"' +
            (picked[m.id] ? ' checked' : '') + (ui.noteAll ? ' disabled' : '') + '>' +
          '<b>' + h(m.nickname || '회원') + '</b>' +
          '<span>' + h([m.email || '', m.phone || ''].filter(Boolean).join(' · ') || '연락처 없음') + '</span>' +
        '</label>';
    }).join('') : '<p class="muted small">조건에 맞는 회원이 없어요.</p>';

    if (sum) {
      var n = notePickCount();
      sum.textContent = ui.noteAll
        ? '전체 회원 ' + fmt((state.adminMembers || []).length) + '명에게 보냅니다'
        : '받는 회원 ' + fmt(n) + '명' + (ui.noteQuery ? ' · 검색 결과 ' + fmt(rows.length) + '명 표시' : '');
    }
    updateNoteSendButton();
  }

  function updateNoteSendButton() {
    var btn = $('#noteSendBtn');
    var hint = $('#noteSendHint');
    if (!btn) return;
    var ready = notesReady();
    var n = notePickCount();
    var off = !ready || n === 0;
    btn.setAttribute('aria-disabled', off ? 'true' : 'false');
    btn.classList.toggle('is-off', off);
    if (hint) {
      hint.textContent = !ready
        ? '쪽지 표를 먼저 만들어 주세요 (kujiking_messages_sql.txt).'
        : (n === 0 ? '받는 회원을 한 명 이상 골라 주세요.' : '받는 회원 ' + fmt(n) + '명 · 제목과 내용을 넣고 발송하세요.');
    }
  }

  function renderAdminNotesList() {
    var tbody = $('#adminNotesTable tbody');
    var empty = $('#adminNotesEmpty');
    var hint = $('#adminNotesHint');
    var table = $('#adminNotesTable');
    if (!tbody) return;

    if (state.adminNotesError) {
      tbody.innerHTML = '';
      if (table) table.hidden = true;
      if (empty) empty.hidden = true;
      if (hint) hint.hidden = false;
      hidePager('notes');
      return;
    }
    if (hint) hint.hidden = true;

    if (!state.adminNotesLoaded) {
      tbody.innerHTML = '';
      if (table) table.hidden = true;
      if (empty) { empty.hidden = false; empty.innerHTML = '<p>보낸 쪽지를 불러오는 중이에요…</p>'; }
      hidePager('notes');
      return;
    }

    var rows = state.adminNotes || [];
    var pg = pageSlice('notes', rows);
    if (table) table.hidden = !rows.length;
    if (empty) {
      empty.hidden = !!rows.length;
      if (!rows.length) empty.innerHTML = '<p>보낸 쪽지가 없어요.</p>';
    }
    tbody.innerHTML = pg.rows.map(function (n) {
      var who = n.nickname || '회원';
      var sub = [n.email || '', n.phone || ''].filter(Boolean).join(' · ');
      return '<tr>' +
          '<td><b>' + h(who) + '</b>' + (sub ? '<span class="note-sub">' + h(sub) + '</span>' : '') + '</td>' +
          '<td><span class="note-cell-title" title="' + h(n.title) + '">' + h(n.title) + '</span></td>' +
          '<td class="num">' + h(formatDateTime(n.createdAt)) + '</td>' +
          '<td>' + (n.isRead
            ? '<span class="note-read-chip is-read">읽음</span>'
            : '<span class="note-read-chip is-unread">안 읽음</span>') + '</td>' +
          '<td style="text-align:right;white-space:nowrap">' +
            '<button class="btn btn-danger-ghost btn-sm" type="button" data-action="admin-note-delete" data-id="' + h(n.id) + '">삭제</button>' +
          '</td>' +
        '</tr>';
    }).join('');
    renderPager('notes', pg);
  }

  function renderNotesTab() {
    var ready = notesReady();
    var form = $('form[data-form="send-note"]');
    if (form) form.classList.toggle('is-off', !ready);
    var searchEl = $('#noteMemberSearch');
    if (searchEl && document.activeElement !== searchEl) searchEl.value = ui.noteQuery || '';
    var allEl = $('#noteAllMembers');
    if (allEl) allEl.checked = !!ui.noteAll;
    renderNotePicker();
    renderAdminNotesList();
    ensureAdminNotes();
  }

  function ensureAdminNotes(force) {
    if (Backend.mode !== 'supabase') {
      state.adminNotesLoaded = true;
      renderAdminNotesList();
      return;
    }
    if (ui.noteBusy) return;
    if (force) state.adminNotesLoaded = false;
    if (state.adminNotesLoaded && !force) { renderAdminNotesList(); return; }
    ui.noteBusy = true;
    renderAdminNotesList();
    Backend.loadAdminNotes().then(function () {
      ui.noteBusy = false;
      renderAdminNotesList();
      renderNotePicker();
    }).catch(function (e) {
      ui.noteBusy = false;
      state.adminNotesLoaded = true;
      state.adminNotesError = errMsg(e);
      renderAdminNotesList();
      renderNotePicker();
    });
  }

  async function sendNoteFlow(form) {
    var errEl = form.querySelector('[data-role="note-error"]');
    var btn = form.querySelector('button[type="submit"]');
    var setErr = function (m) { if (errEl) errEl.textContent = m || ''; };
    setErr('');
    if (!notesReady()) { setErr('쪽지 표가 아직 없어 보낼 수 없어요. kujiking_messages_sql.txt를 먼저 실행해 주세요.'); return; }
    if (ui.noteSending) return;
    var title = String(fieldValue(form, 'title') || '').trim();
    var body = String(fieldValue(form, 'body') || '').trim();
    if (!title) { setErr('제목을 적어 주세요.'); return; }
    if (!body) { setErr('내용을 적어 주세요.'); return; }
    var ids = ui.noteAll
      ? (state.adminMembers || []).map(function (m) { return m.id; })
      : Object.keys(ui.notePick || {});
    ids = ids.filter(Boolean);
    if (!ids.length) { setErr('받는 회원을 골라 주세요.'); return; }

    ui.noteSending = true;
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = (ids.length > 1 ? fmt(ids.length) + '명에게 보내는 중…' : '보내는 중…'); }
    try {
      var sent = await Backend.sendMemberNotes(ids, title, body);
      toast(fmt(sent) + '명에게 쪽지를 보냈어요.', 'ok');
      form.reset();
      ui.notePick = {}; ui.noteAll = false; ui.noteQuery = '';
      var sEl = $('#noteMemberSearch'); if (sEl) sEl.value = '';
      var allEl = $('#noteAllMembers'); if (allEl) allEl.checked = false;
      if (state.me && ids.indexOf(state.me.id) !== -1) {
        try { await Backend.refreshData(); } catch (eSelf) {}
      }
      await Backend.loadAdminNotes();
      renderNotePicker();
      renderAdminNotesList();
      renderHeader();
    } catch (e) {
      console.warn('[notes] 쪽지 발송 실패', e);
      setErr(errMsg(e));
    } finally {
      ui.noteSending = false;
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = '쪽지 발송'; }
      updateNoteSendButton();
    }
  }

  function deleteNoteFlow(noteId) {
    var note = (state.adminNotes || []).filter(function (n) { return n.id === noteId; })[0];
    if (!note) return;
    confirmDialog({
      title: '쪽지를 삭제할까요?',
      message: (note.nickname ? h(note.nickname) + ' 님에게 보낸 ' : '') + '「' + h(note.title) + '」 쪽지를 지웁니다. 회원 쪽지함에서도 사라지고 되돌릴 수 없어요.',
      confirmLabel: '삭제',
      cancelLabel: '취소',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      Backend.deleteMemberNote(noteId).then(function () {
        state.adminNotes = (state.adminNotes || []).filter(function (n) { return n.id !== noteId; });
        renderAdminNotesList();
        toast('쪽지를 삭제했어요');
      }).catch(function (e) { toast(errMsg(e), 'err'); });
    });
  }

  function renderBoardsTab() {
    var list = $('#adminBoardList');
    if (!list) return;
    if (!state.boards.length) {
      hidePager('boards');
      list.innerHTML = '<div class="empty"><p>아직 만든 판이 없어요.<br><span class="muted small">+ 새 판 만들기로 첫 판을 만들어 보세요.</span></p>' +
        '<div class="btn-row" style="justify-content:center;margin-top:10px"><button type="button" class="btn btn-primary btn-sm" data-action="new-board">+ 새 판 만들기</button></div></div>';
      return;
    }
    var pg = pageSlice('boards', state.boards);
    list.innerHTML = pg.rows.map(function (b) {
      return '<div class="admin-board">' +
        '<div class="admin-board-thumb ' + categoryClass(b.category) + '">' +
          (b.cover ? '<img src="' + h(b.cover) + '" alt="" loading="lazy" decoding="async">' : '<span>' + h(b.category) + '</span>') +
        '</div>' +
        '<div class="admin-board-info">' +
          '<h3>' + h(b.title) + '</h3>' +
          '<p>' + h(b.category) + ' · ' + won(b.price) + ' · ' + fmt(b.tickets) + '장 · 판매 ' + fmt(openedCount(b)) + '/' + fmt(b.tickets) +
          ' · ' + (b.status === 'open' ? '판매 중' : (isPreparingBoard(b) ? '준비중' : '마감')) + '</p>' +
          '<p style="font-family:var(--font-mono);font-size:11px;word-break:break-all">hash ' + h(String(b.seedHash || '').slice(0, 24)) + '…</p>' +
        '</div>' +
        '<div class="admin-board-actions">' +
          '<button class="btn btn-outline btn-sm" data-action="edit-board" data-id="' + h(b.id) + '">수정</button>' +
          '<button class="btn btn-outline btn-sm" data-action="duplicate-board" data-id="' + h(b.id) + '">📋 복제</button>' +
          '<button class="btn btn-outline btn-sm" data-action="reset-board" data-id="' + h(b.id) + '">🔄 판매 초기화</button>' +
          '<button class="btn btn-danger-ghost btn-sm" data-action="delete-board" data-id="' + h(b.id) + '">삭제</button>' +
        '</div>' +
      '</div>';
    }).join('');
    renderPager('boards', pg);
  }

  /* v4.4.22 — 관리자 '배송 · 출고': 합배송 한 건에 묶인 상품을 전부 카드 안에 보여 준다.
     item_label 은 '[합배송 N건] 대표상품 외 N-1건' 이라 나머지 상품을 알 수 없으므로,
     batchDrawIds → state.adminBatchDraws(draws) 로 등급·상품명·판/번호를 채운다. */
  function deliveryBatchItems(d) {
    var ids = (d && d.batchDrawIds) || [];
    if (ids.length < 2) return [];
    var map = state.adminBatchDraws || {};
    var out = ids.map(function (id) {
      id = String(id == null ? '' : id);
      var r = map[id];
      return r ? { id: id, boardId: r.boardId, n: r.n, grade: r.grade, tierLabel: r.tierLabel || r.tier_label } : { id: id, missing: true };
    });
    /* 보기 좋게: 등급 순(A→…→T), 라스트원은 맨 뒤, 같은 등급은 번호 순 */
    out.sort(function (a, b) {
      if (a.missing !== b.missing) return a.missing ? 1 : -1;
      if (a.missing) return 0;
      var ga = String(a.grade || '').toUpperCase(), gb = String(b.grade || '').toUpperCase();
      if (ga === 'LAST' || gb === 'LAST') return ga === gb ? 0 : (ga === 'LAST' ? 1 : -1);
      if (ga !== gb) return ga < gb ? -1 : 1;
      return (Number(a.n) || 0) - (Number(b.n) || 0);
    });
    return out;
  }

  /* v4.4.28 — 배송·출고에서 '어느 판 상품인지' + '상품 이미지'를 바로 보이게.
     판은 카테고리가 둘 다 '치이카와'라 구분이 안 됐으므로 board.title 을 쓴다.
     (뽑기판 전환 칩의 boardShortName 과는 별개 — 여기서는 '쿠지'까지 남겨 더 분명하게) */
  function deliveryBoardName(board) {
    var t = String((board && board.title) || '').replace(/^\s*\[[^\]]*\]\s*/, '').trim();
    return t || String((board && board.category) || '판');
  }
  function boardChipHTML(board, boardId) {
    if (!board && !boardId) return '';
    var name = board ? deliveryBoardName(board) : '';
    if (!name) return '';
    return '<span class="dv-board-chip" title="' + h((board && board.title) || name) + '">' +
      icon('box') + h(name) + '</span>';
  }
  /* 등급 → 상품 이미지 (라스트원은 board.lastOneImage 우선) */
  function deliveryImageOf(board, grade) {
    if (!board) return '';
    var isLast = String(grade || '').toUpperCase() === 'LAST';
    if (isLast) return board.lastOneImage || board.cover || '';
    var t = tierOf(board, grade);
    return (t && (tierImageOf(t) || t.image)) || board.cover || '';
  }
  function deliveryThumbHTML(board, grade, size, item) {
    var img = deliveryImageOf(board, grade);
    var isLast = String(grade || '').toUpperCase() === 'LAST';
    var mark = isLast ? 'LAST' : gradeLetter(grade);
    var cls = 'dv-thumb' + (size ? ' ' + size : '');
    var t = board ? tierOf(board, grade) : null;
    var name = (item && (item.tierLabel || item.itemLabel)) || (t && t.label) || (isLast ? '라스트원 상품' : '당첨 상품');
    /* v4.4.58 — 이미지가 있는 썸네일은 한 번 누르면 크게 보이게 */
    var attrs = img ? zoomAttrs({
      src: coverSrc(img), name: name, board: board ? board.title : '',
      mark: mark, color: gradeColor(grade)
    }) : '';
    return '<span class="' + cls + '" style="--gc:' + gradeColor(grade) + '"' + attrs + '>' +
      (img
        ? '<img src="' + h(coverSrc(img)) + '" alt="' + h(mark) + '상 상품 이미지" loading="lazy" decoding="async">'
        : '<b aria-hidden="true">' + h(mark) + '</b>') +
      '</span>';
  }

  function deliveryBatchItemHTML(it) {
    if (it.missing) {
      return '<li class="is-missing"><span class="delivery-batch-name"><b>상품 정보를 불러오지 못했어요</b><em>' + h(String(it.id || '').slice(0, 8)) + '…</em></span></li>';
    }
    var board = getBoard(it.boardId);
    var isLast = String(it.grade || '').toUpperCase() === 'LAST';
    var no = isLast ? '라스트원' : (it.n == null || it.n === '' ? '' : fmt(it.n) + '번');
    return '<li>' +
      deliveryThumbHTML(board, it.grade, 'sm', it) +
      '<span class="grade-badge sm' + (isLast ? ' grade-last' : '') + '" style="background:' + gradeColor(it.grade) + '" title="' + h(isLast ? '라스트원' : gradeLetter(it.grade) + '상') + '">' + h(isLast ? 'LAST' : gradeLetter(it.grade)) + '</span>' +
      '<span class="delivery-batch-name"><b>' + h(it.tierLabel || '당첨 상품') + '</b>' +
        '<span class="dv-tags">' + boardChipHTML(board, it.boardId) +
        (no ? '<em>' + h(no) + '</em>' : '') + '</span></span>' +
    '</li>';
  }

  function deliveryBatchHTML(d) {
    var items = deliveryBatchItems(d);
    if (items.length < 2) return '';
    return '<div class="delivery-batch">' +
      '<p class="delivery-batch-head">' + icon('box') + ' 한 상자에 묶인 상품 <b>' + fmt(items.length) + '건</b></p>' +
      '<ul class="delivery-batch-list">' + items.map(deliveryBatchItemHTML).join('') + '</ul>' +
    '</div>';
  }

  /* =========================================================
     v4.6.23 — 굿즈 교환 주문 + 뽑기 배송 요청을 '한 상자(합배송)'로 묶기
     ---------------------------------------------------------
     · DB 스키마는 건드리지 않는다. deliveries·goods_orders 는 서로 다른 테이블이라
       아래 규칙으로 같은 상자인지 프론트에서 알아낸다.
         ① 같은 회원(user_id)
         ② 둘 다 미출고이거나, 둘 다 출고완료 + 같은 송장(tracking)
         ③ 메모에 서로의 합배송 표기가 있거나 ([굿즈 … 합배송] ↔ [… 합배송])
            같은 주소·연락처로 묶인 합배송 건
     · 관리자 배송·출고 카드, 🎁 굿즈 배송 탭, 손님 내 보관함이 모두 이 함수를 쓴다.
     ========================================================= */
  var SHIP_MERGE_GOODS_TAG = /\[[^\]]*굿즈[^\]]*합배송[^\]]*\]/;
  var SHIP_MERGE_ANY_TAG = /\[[^\]]*합배송[^\]]*\]/;

  function shipMergePhone(x) { return String((x && x.phone) || '').replace(/[^0-9]/g, ''); }
  function shipMergeAddr(x) { return String((x && x.address) || '').replace(/\s+/g, ''); }

  function shipMergeLinkable(g, d) {
    if (!g || !d) return false;
    if (String(g.userId || '') !== String(d.userId || '')) return false;
    var gDone = g.status === '출고완료', dDone = d.status === '출고완료';
    if (gDone !== dDone) return false;                 /* 한쪽만 출고된 건은 묶지 않는다 */
    if (gDone) {                                       /* 출고된 건은 같은 송장일 때만 */
      var gt = String(g.tracking || '').trim(), dt = String(d.tracking || '').trim();
      if (!gt || !dt || gt !== dt) return false;
    }
    var gm = String(g.memo || ''), dm = String(d.memo || '');
    /* ① 배송 메모 [굿즈 … 합배송] ↔ 굿즈 메모 [… 합배송] */
    if (SHIP_MERGE_GOODS_TAG.test(dm) && SHIP_MERGE_ANY_TAG.test(gm)) return true;
    /* ② 같은 주소·연락처로 합배송 묶인 건 (양쪽 메모에 합배송 표기) */
    if (/합배송/.test(gm) && /합배송/.test(dm) &&
        shipMergePhone(g) && shipMergePhone(g) === shipMergePhone(d) &&
        shipMergeAddr(g) && shipMergeAddr(g) === shipMergeAddr(d)) return true;
    return false;
  }

  /* deliveries × goodsOrders → { byDelivery: {배송id: [굿즈주문…]}, byGoods: {굿즈id: 배송} } */
  function buildShipMergeIndex(deliveries, goodsOrders) {
    var byDelivery = {}, byGoods = {};
    (goodsOrders || []).forEach(function (g) {
      var hit = null;
      (deliveries || []).forEach(function (d) {
        if (!shipMergeLinkable(g, d)) return;
        if (!hit) { hit = d; return; }
        /* 메모에 상품명이 적힌 배송 건을 우선 연결한다 */
        var name = String(g.itemName || '');
        if (name && String(d.memo || '').indexOf(name) !== -1 && String(hit.memo || '').indexOf(name) === -1) hit = d;
      });
      if (!hit) return;
      (byDelivery[hit.id] = byDelivery[hit.id] || []).push(g);
      byGoods[g.id] = hit;
    });
    return { byDelivery: byDelivery, byGoods: byGoods };
  }

  /* 관리자 카드에서 '한 상자'에 담긴 뽑기 상품 목록 (합배송 1건이면 대표 상품 1개) */
  function deliveryMergeDrawItems(d) {
    var items = deliveryBatchItems(d);
    if (items.length) return items;
    var id = String((d && d.drawId) || '');
    var ref = (state.adminBatchDraws || {})[id];
    return [{
      id: id,
      boardId: (ref && ref.boardId) || (d && d.boardId),
      grade: (ref && ref.grade) || (d && d.grade),
      tierLabel: (ref && (ref.tierLabel || ref.tier_label)) || (d && d.itemLabel),
      n: ref ? ref.n : null
    }];
  }

  /* 굿즈 주문 한 줄 — 관리자 합배송 카드 · 손님 내 보관함 공용 */
  function goodsMergeItemHTML(g) {
    var img = goodsPhotoOf(g.itemImage);
    var name = g.itemName || '굿즈';
    var thumb = img
      ? '<span class="dv-thumb sm is-goods"' + zoomAttrs({ src: coverSrc(img), name: name, board: '', mark: '', color: '' }) + '>' +
          '<img src="' + h(coverSrc(img)) + '" alt="' + h(name) + ' 이미지" loading="lazy"></span>'
      : '<span class="dv-thumb sm is-goods" aria-hidden="true"><b>🎁</b></span>';
    return '<li class="goods-merge-item">' + thumb +
      '<span class="goods-merge-tag">굿즈</span>' +
      '<span class="delivery-batch-name"><b>[굿즈] ' + h(name) + '</b>' +
        '<span class="dv-tags"><em>' + fmt(g.points) + 'P 교환</em></span></span>' +
    '</li>';
  }

  /* 관리자 배송·출고 — 굿즈까지 한 상자에 담긴 카드의 목록 (굿즈 먼저, 뽑기 상품 나란히) */
  function deliveryMergedBatchHTML(d, goods) {
    var draws = deliveryMergeDrawItems(d);
    var total = draws.length + (goods || []).length;
    return '<div class="delivery-batch is-goods">' +
      '<p class="delivery-batch-head">' + icon('box') + ' 합배송 <b>' + fmt(total) + '종</b> (굿즈 포함) · 한 상자에 함께 나가요</p>' +
      '<ul class="delivery-batch-list">' +
        (goods || []).map(goodsMergeItemHTML).join('') +
        draws.map(deliveryBatchItemHTML).join('') +
      '</ul>' +
    '</div>';
  }

  /* v4.4.59 — 관리자 '배송 · 출고' 판별 필터
     배송 요청 한 건이 어느 판(들)에 걸쳐 있는지 모은다.
     합배송 카드는 대표 상품(boardId)과 batchDrawIds 상품이 서로 다른 판일 수 있어서
     '카드 안 상품 중 하나라도 이 판이면' 보여 주려면 카드의 판을 전부 모아야 한다.
     (batchDrawIds → state.adminBatchDraws 는 loadAdminBatchDraws 가 draws 에서 채운다) */
  function deliveryBoardIdsOf(d) {
    var out = [];
    function add(bid) {
      bid = String(bid == null ? '' : bid);
      if (bid && out.indexOf(bid) === -1) out.push(bid);
    }
    if (!d) return out;
    add(d.boardId);
    var map = state.adminBatchDraws || {};
    (d.batchDrawIds || []).forEach(function (id) {
      var ref = map[String(id == null ? '' : id)];
      if (ref && ref.boardId) add(ref.boardId);
    });
    /* 대표 기록에 판이 비어 있어도 draws 로 찾은 판을 쓴다 (v4.4.58 썸네일 보강과 같은 규칙) */
    var rep = map[String(d.drawId == null ? '' : d.drawId)];
    if (rep && rep.boardId) add(rep.boardId);
    return out;
  }

  /* 같은 이름의 판이 여러 개(복제·재오픈)여도 칩은 하나로 묶는다. 기준은 '판 이름'. */
  function deliveryFilterChips(rows) {
    var byName = {}, order = [];
    (rows || []).forEach(function (d) {
      var seen = {};
      deliveryBoardIdsOf(d).forEach(function (bid) {
        var board = getBoard(bid);
        var name = board ? deliveryBoardName(board) : '';
        if (!name) return;
        var key = name;
        if (!byName[key]) { byName[key] = { name: name, ids: [], count: 0 }; order.push(key); }
        if (byName[key].ids.indexOf(bid) === -1) byName[key].ids.push(bid);
        if (seen[key]) return;
        seen[key] = true;
        byName[key].count += 1;
      });
    });
    return order.map(function (k) { return byName[k]; }).sort(function (a, b) {
      if (a.count !== b.count) return b.count - a.count;
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0);
    });
  }

  function deliveryFilterHTML(total, chips, picked) {
    var html = '<div class="dv-filter" id="deliveryFilter" role="group" aria-label="판별 배송 요청 필터">' +
      '<button type="button" class="dv-fchip' + (picked ? '' : ' is-on') + '" data-action="delivery-filter" data-board=""' +
        ' aria-pressed="' + (picked ? 'false' : 'true') + '">전체 <b>' + fmt(total) + '</b></button>' +
      chips.map(function (c) {
        var on = picked && picked.chip === c;
        return '<button type="button" class="dv-fchip' + (on ? ' is-on' : '') + '" data-action="delivery-filter"' +
          ' data-board="' + h(c.ids[0]) + '" aria-pressed="' + (on ? 'true' : 'false') + '">' +
          h(c.name) + ' <b>' + fmt(c.count) + '</b></button>';
      }).join('') +
    '</div>';
    if (picked) {
      html += '<p class="dv-filter-note"><b>' + h(picked.chip.name) + '</b>' +
        ' 배송 요청 <b>' + fmt(picked.chip.count) + '건</b>' +
        ' <span>· 합배송 카드에 이 판 상품이 하나라도 있으면 함께 보여요</span></p>';
    }
    return html;
  }

  function renderShippingTab() {
    var el = $('#deliveryList');
    if (!el) return;
    /* v4.6.19 — 🎁 굿즈 교환 배송 · 📦 미신청 보관중 실물은 각자 탭으로 분리됐다.
       여기(배송·출고)에서는 배송 요청만 그린다. (탭 배지 숫자는 updateAdminTabCounts 가 따로 채운다) */
    renderPointConverts();
    var all = (state.adminDeliveries || []).slice().sort(function (a, b) {
      if (a.status === b.status) return new Date(b.requestedAt) - new Date(a.requestedAt);
      return a.status === '출고완료' ? 1 : -1;
    });
    if (!all.length) {
      hidePager('deliveries');
      el.innerHTML = '<div class="empty"><p>배송 요청이 없어요. 회원이 보관함에서 배송 신청하면 이곳에 표시됩니다.</p></div>';
      return;
    }
    /* v4.4.59 — 판별 필터: 고른 판이 사라졌으면(판 삭제·데이터 갱신) 조용히 전체로 돌아간다 */
    var chips = deliveryFilterChips(all);
    var pickId = String(ui.deliveryBoard || '');
    var picked = null;
    if (pickId) {
      chips.forEach(function (c) { if (c.ids.indexOf(pickId) !== -1) picked = { id: pickId, chip: c }; });
      if (!picked) { pickId = ''; ui.deliveryBoard = ''; }
    }
    var rows = picked
      ? all.filter(function (d) { return deliveryBoardIdsOf(d).some(function (bid) { return picked.chip.ids.indexOf(bid) !== -1; }); })
      : all;
    var head = deliveryFilterHTML(all.length, chips, picked);
    if (!rows.length) {
      hidePager('deliveries');
      el.innerHTML = head + '<div class="empty"><p>이 판의 배송 요청은 아직 없어요.<br>' +
        '<span class="muted small">‘전체’를 누르면 모든 배송 요청을 볼 수 있어요.</span></p></div>';
      return;
    }
    /* v4.6.23 — 굿즈 교환 주문이 같은 상자로 묶인 배송 건을 찾아 둔다 */
    var mergeIdx = buildShipMergeIndex(state.adminDeliveries, state.adminGoodsOrders);
    var pg = pageSlice('deliveries', rows);
    el.innerHTML = head + pg.rows.map(function (d) {
      var board = getBoard(d.boardId);
      var grade = d.grade;
      /* v4.4.58 — 혹시 배송 기록에 판·등급이 비어 있어도 draws 정보로 상품 이미지를 찾아 준다 */
      if (!board || !grade) {
        var ref = (state.adminBatchDraws || {})[String(d.drawId)];
        if (!board && ref && ref.boardId) board = getBoard(ref.boardId);
        if (!grade && ref && ref.grade) grade = ref.grade;
      }
      var done = d.status === '출고완료';
      /* v4.4.59 — 필터와 카드가 같은 판을 보도록: 판·등급이 비어 있는 기록도 합배송 상품에서 판을 찾아 배지만 붙인다.
         (필터 deliveryBoardIdsOf 와 같은 규칙 → 필터에 나온 카드에는 판 배지가 있다) */
      var chipBoard = board;
      if (!chipBoard) {
        var chipIds = deliveryBoardIdsOf(d);
        for (var bi = 0; bi < chipIds.length && !chipBoard; bi++) chipBoard = getBoard(chipIds[bi]);
      }
      var isBatch = !!(d.batchDrawIds && d.batchDrawIds.length > 1);
      /* v4.6.23 — 같은 상자에 담긴 굿즈 주문 (없으면 빈 배열) */
      var mergedGoods = mergeIdx.byDelivery[d.id] || [];
      var mergeTotal = mergedGoods.length ? ((isBatch ? d.batchDrawIds.length : 1) + mergedGoods.length) : 0;
      var goodsIds = mergedGoods.map(function (g) { return g.id; }).join(',');
      return '<article class="delivery-card' + (done ? ' is-done' : '') + (mergedGoods.length ? ' is-merged' : '') + '">' +
        '<div class="delivery-head">' +
          deliveryThumbHTML(board, grade, 'lg', { itemLabel: d.itemLabel }) +
          '<div class="delivery-head-main">' +
            '<div class="delivery-head-line">' +
              '<span class="status-pill ' + statusClass(done ? '출고완료' : '배송신청') + '">' + (done ? '출고 완료' : '출고 대기') + '</span>' +
              boardChipHTML(chipBoard, d.boardId) +
              (mergedGoods.length
                ? '<span class="badge batch-badge is-goods">' + icon('box') + ' 합배송 ' + fmt(mergeTotal) + '종 (굿즈 포함)</span>'
                : (isBatch ? '<span class="badge batch-badge">' + icon('box') + ' 합배송 ' + fmt(d.batchDrawIds.length) + '건</span>' : '')) +
              (grade ? '<span class="grade-badge sm' + (String(grade).toUpperCase() === 'LAST' ? ' grade-last' : '') + '" style="background:' + gradeColor(grade) + '">' + h(String(grade).toUpperCase() === 'LAST' ? 'LAST' : gradeLetter(grade)) + '</span>' : '') +
            '</div>' +
            '<b class="delivery-title">' + h(d.itemLabel || '당첨 상품') + '</b>' +
            '<span class="muted small">' + formatDateTime(d.requestedAt) + '</span>' +
          '</div>' +
        '</div>' +
        (mergedGoods.length ? deliveryMergedBatchHTML(d, mergedGoods) : deliveryBatchHTML(d)) +
        '<div class="delivery-body">' +
          '<div><span class="muted small">받는 사람</span><p><b>' + h(d.recipient) + '</b> · ' + h(d.phone) + '</p></div>' +
          '<div><span class="muted small">주소</span><p>' + (d.postcode ? '(' + h(d.postcode) + ') ' : '') + h(d.address) + '</p></div>' +
          (d.memo ? '<div><span class="muted small">요청사항</span><p>' + h(d.memo) + '</p></div>' : '') +
          '<div><span class="muted small">신청자</span><p>' + h(d.nickname || '') + '</p></div>' +
        '</div>' +
        (done
          ? '<p class="delivery-track">' + icon('truck') + ' ' + h(d.carrier || '택배') + ' <b>' + h(d.tracking || '') + '</b> · ' + formatDateTime(d.shippedAt) + '</p>' +
            (mergedGoods.length ? '<p class="delivery-track-extra">' + icon('gift') + ' 굿즈 주문 <b>' + fmt(mergedGoods.length) + '건</b>도 같은 송장으로 출고 완료</p>' : '')
          : '<form class="delivery-form" data-form="ship" data-id="' + h(d.id) + '"' +
              (goodsIds ? ' data-goods-ids="' + h(goodsIds) + '"' : '') + '>' +
              '<select name="carrier" class="input input-sm">' +
                ['CJ대한통운', '우체국택배', '한진택배', '롯데택배', '로젠택배', 'GS25 편의점택배'].map(function (c) {
                  return '<option>' + c + '</option>';
                }).join('') +
              '</select>' +
              '<input name="tracking" class="input input-sm" type="text" placeholder="운송장 번호" required>' +
              '<button class="btn btn-primary btn-sm" type="submit">출고 완료' + (mergedGoods.length ? ' (굿즈 포함)' : '') + '</button>' +
            '</form>') +
      '</article>';
    }).join('');
    renderPager('deliveries', pg);
  }

  /* ---------- 관리자: 배송·출고 > 💎 포인트 전환 내역 (인형 미출고, v4.4.29) ----------
     실물 상품에 당첨된 회원이 보관함에서 '포인트 전환'을 누른 건이다.
     인형은 출고(분출)되지 않으므로, 어느 판·상품·번호가 빠졌는지 한눈에 보이게 모아 둔다. */
  /* v4.4.53 — 포인트 내역 한 줄의 종류 라벨 (증감 부호까지 보고 이름을 고른다) */
  function pcKindLabel(kind, delta) {
    var k = String(kind || 'etc');
    var up = Number(delta) >= 0;
    if (k === 'draw') return up ? 'P상 적립' : '포인트 뽑기';
    if (k === 'admin') return up ? '관리자 지급' : '관리자 차감';
    return ({
      convert: '상품 → 포인트', goods: '굿즈 교환', delivery: '배송비',
      coupon: '쿠폰', etc: '기타'
    })[k] || k;
  }

  /* v4.4.53 — 회원 한 명의 '포인트 지급·사용 내역' 줄 만들기.
     point_logs 가 있으면 그대로, 없으면 draws(P상 적립·상품 전환)로 대신 채운다. */
  function pcPointHistoryRows(userId, convRows) {
    var uid = String(userId || '');
    var out = [];
    var logs = state.adminPointLogs;
    var mine = [];
    if (Array.isArray(logs)) {
      logs.forEach(function (l) {
        if (String(l.user_id) !== uid) return;
        mine.push(l);
      });
    }
    if (mine.length) {
      mine.forEach(function (l) {
        out.push({
          at: l.created_at, kind: l.kind, delta: Number(l.delta) || 0,
          reason: l.reason || '', after: l.after_points, source: 'log'
        });
      });
      return { rows: out, fromLogs: true };
    }
    /* 폴백 — point_logs 테이블이 없는 DB */
    (state.adminPointGains || []).forEach(function (g) {
      if (String(g.userId) !== uid) return;
      var bd = g.boardId ? getBoard(g.boardId) : null;
      out.push({
        at: g.at, kind: 'draw', delta: Number(g.points) || 0,
        reason: (bd ? bd.title : '쿠지') + ' · ' + (g.tierLabel || 'P상') + ' 적립', after: null, source: 'draw'
      });
    });
    (convRows || []).forEach(function (r) {
      var bd = r.boardId ? getBoard(r.boardId) : null;
      out.push({
        at: r.convertedAt || r.at, kind: 'convert', delta: Number(r.points) || 0,
        reason: (bd ? bd.title : '쿠지') + ' · ' + (r.tierLabel || '당첨 상품') + ' 포인트 전환', after: null, source: 'draw'
      });
    });
    out.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
    /* point_logs 는 있는데 이 회원 기록만 없는 경우(로그 도입 이전 전환)도 draws 기준으로 채운다 */
    return { rows: out, fromLogs: false, partial: Array.isArray(logs) && !mine.length && out.length > 0 };
  }

  /* v4.4.53 — 회원별 카드: 전환 건수·합계를 먼저 보고, 펼치면 건별 상세 + 포인트 내역 */
  function pcMemberCardHTML(g) {
    var open = !!(ui.pcOpen && ui.pcOpen[g.userId]);
    var name = g.nickname || (g.email ? String(g.email).split('@')[0] : '회원');
    var initial = String(name).slice(0, 1);
    var contactParts = [];
    /* 긴 이메일은 @ 뒤에서만 줄바꿈되게 (중간에서 잘리지 않게) */
    if (g.email) contactParts.push('<em>' + h(g.email).replace('@', '@<wbr>') + '</em>');
    if (g.phone) contactParts.push('<em>' + h(g.phone) + '</em>');
    var rows = g.rows.slice().sort(function (a, b) { return new Date(b.convertedAt || b.at) - new Date(a.convertedAt || a.at); });
    var items = rows.map(function (r) {
      var bd = r.boardId ? getBoard(r.boardId) : null;
      var isLast = String(r.grade || '').toUpperCase() === 'LAST';
      var no = isLast ? '라스트원' : (r.n == null || r.n === '' ? '' : fmt(r.n) + '번');
      return '<li class="pc-item">' +
          '<span class="grade-badge sm' + (isLast ? ' grade-last' : '') + '" style="background:' + gradeColor(r.grade) + '">' + h(isLast ? 'LAST' : gradeLetter(r.grade)) + '</span>' +
          '<span class="pc-item-main">' +
            '<b>' + h(r.tierLabel || '당첨 상품') + '</b>' +
            '<em>' + h(bd ? bd.title : '삭제된 판') + (no ? ' · ' + h(no) : '') + ' · ' + h(formatDateTime(r.convertedAt || r.at)) + '</em>' +
          '</span>' +
          '<strong class="pc-item-points">+' + fmt(Number(r.points) || 0) + 'P</strong>' +
        '</li>';
    }).join('');
    var hist = pcPointHistoryRows(g.userId, rows);
    var LOG_MAX = 40;
    var histShown = hist.rows.slice(0, LOG_MAX);
    var histRows = histShown.map(function (l) {
      var up = l.delta >= 0;
      return '<li class="pc-log' + (up ? ' is-up' : ' is-down') + '">' +
          '<div class="pc-log-top">' +
            '<span class="pc-log-date">' + h(formatDateTime(l.at)) + '</span>' +
            '<b class="pc-log-kind">' + h(pcKindLabel(l.kind, l.delta)) + '</b>' +
            '<span class="pc-log-delta">' + (up ? '+' : '−') + fmt(Math.abs(l.delta)) + 'P' +
              (l.after == null ? '' : '<em>잔액 ' + fmt(l.after) + 'P</em>') + '</span>' +
          '</div>' +
          (l.reason ? '<em class="pc-log-reason">' + h(l.reason) + '</em>' : '') +
        '</li>';
    }).join('');
    return '<article class="pc-member' + (open ? ' is-open' : '') + '">' +
        '<button type="button" class="pc-member-head" data-action="pc-toggle-member" data-user="' + h(g.userId) + '" aria-expanded="' + (open ? 'true' : 'false') + '">' +
          '<span class="pc-avatar" aria-hidden="true">' + h(initial) + '</span>' +
          '<span class="pc-member-main">' +
            '<b>' + h(name) + '</b>' +
            (contactParts.length ? '<span class="pc-contact">' + contactParts.join('') + '</span>' : '') +
          '</span>' +
          '<span class="pc-member-meta">' +
            '<b>+' + fmt(g.sum) + 'P</b>' +
            '<em>' + fmt(g.rows.length) + '건 · ' + h(formatDate(g.last)) + '</em>' +
          '</span>' +
          '<span class="pc-chev" aria-hidden="true">' + (open ? '▴' : '▾') + '</span>' +
        '</button>' +
        (open
          ? '<div class="pc-member-body">' +
              '<p class="pc-sub-title">상품 → 포인트 전환 <b>' + fmt(g.rows.length) + '건</b> · 합계 <b>+' + fmt(g.sum) + 'P</b></p>' +
              '<ul class="pc-items">' + items + '</ul>' +
              '<p class="pc-sub-title">포인트 지급·사용 내역' +
                (hist.fromLogs ? '' : ' <span class="pc-note">' + (hist.partial ? '이 회원은 point_logs 이전 기록 · draws 기준' : 'point_logs 없음 · draws 기준') + '</span>') + '</p>' +
              (histRows
                ? '<ul class="pc-logs">' + histRows + '</ul>' +
                  (hist.rows.length > LOG_MAX
                    ? '<p class="muted small pc-more">최근 ' + fmt(LOG_MAX) + '건만 표시 · 전체 ' + fmt(hist.rows.length) + '건</p>'
                    : '')
                : '<p class="muted small">포인트 내역이 아직 없어요.</p>') +
            '</div>'
          : '') +
      '</article>';
  }

  function renderPointConvertsByMember(rows, rawQ) {
    var box = $('#pcMemberList');
    if (!box) return;
    var groups = {}, order = [];
    rows.forEach(function (r) {
      var key = String(r.userId || 'unknown');
      if (!groups[key]) {
        groups[key] = { userId: key, nickname: r.nickname || '', email: r.email || '', phone: r.phone || '', rows: [], sum: 0, last: r.convertedAt || r.at };
        order.push(key);
      }
      var g = groups[key];
      g.rows.push(r);
      g.sum += Number(r.points) || 0;
      if (!g.nickname && r.nickname) g.nickname = r.nickname;
      if (!g.email && r.email) g.email = r.email;
      if (!g.phone && r.phone) g.phone = r.phone;
      var at = r.convertedAt || r.at;
      if (new Date(at) > new Date(g.last)) g.last = at;
    });
    var list = order.map(function (k) { return groups[k]; })
      .sort(function (a, b) { return new Date(b.last) - new Date(a.last); });
    /* v4.6.19 — 회원별 보기도 15명씩 끊어 본다.
       (예전에는 전체를 한 번에 그려서 페이지 버튼이 있어도 눌러도 바뀌지 않았다) */
    if (!list.length) {
      hidePager('pointConvertMembers');
      box.innerHTML = rawQ
        ? '<div class="empty"><p>“' + h(rawQ) + '” 에 해당하는 회원이 없어요.</p></div>'
        : '<div class="empty"><p>아직 포인트로 전환된 회원이 없어요.</p></div>';
      return;
    }
    var pg = pageSlice('pointConvertMembers', list);
    box.innerHTML = pg.rows.map(pcMemberCardHTML).join('');
    renderPager('pointConvertMembers', pg);
  }

  function renderPointConverts() {
    var el = $('#pointConvertList');
    var memberBox = $('#pcMemberList');
    if (!el) return;
    var allRowsSrc = (state.adminPointConverts || []).slice();
    /* v4.4.53 — 누가 바꿨는지 바로 찾도록 회원(닉네임·이메일·연락처)·상품·판으로 검색 */
    var rawQ = String(ui.pcQuery || '').trim();
    var qLower = rawQ.toLowerCase();
    var qDigits = rawQ.replace(/[^0-9]/g, '');
    var allRows = !rawQ ? allRowsSrc : allRowsSrc.filter(function (r) {
      if (!qLower) return true;
      var bd = r.boardId ? getBoard(r.boardId) : null;
      var hay = [r.nickname, r.email, r.tierLabel, bd ? bd.title : '', r.grade].join(' ').toLowerCase();
      if (hay.indexOf(qLower) !== -1) return true;
      var digits = String(r.phone || '').replace(/[^0-9]/g, '');
      return !!(qDigits && digits.indexOf(qDigits) !== -1);
    });
    var total = allRows.reduce(function (s, r) { return s + (Number(r.points) || 0); }, 0);
    var countEl = $('#pointConvertCount');
    var sumEl = $('#pointConvertSum');
    if (countEl) countEl.textContent = fmt(allRows.length) + '건';
    if (sumEl) sumEl.textContent = fmt(total) + 'P';
    var view = ui.pcView === 'recent' ? 'recent' : 'member';
    $$('.pc-view').forEach(function (b) {
      var on = b.getAttribute('data-view') === view;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (memberBox) memberBox.hidden = view !== 'member';
    el.hidden = view === 'member';
    var notLoaded = Backend.mode === 'supabase' && !state.adminLoaded;
    if (notLoaded) {
      hidePager('pointConverts');
      if (memberBox) memberBox.innerHTML = '<div class="empty"><p>포인트 전환 내역을 불러오는 중이에요…</p></div>';
      el.innerHTML = '';
      return;
    }
    /* 회원별 상세(포인트 내역)는 탭을 처음 열 때 한 번만 읽는다 */
    if (Backend.mode === 'supabase' && !state.adminPcDetailLoaded && !ui.pcDetailBusy) {
      ui.pcDetailBusy = true;
      Backend.loadAdminPointDetail().then(function () { ui.pcDetailBusy = false; renderPointConverts(); })
        .catch(function () { ui.pcDetailBusy = false; state.adminPcDetailLoaded = true; renderPointConverts(); });
    }
    if (view === 'member') {
      if (!allRows.length) {
        hidePager('pointConvertMembers');
        if (memberBox) {
          memberBox.innerHTML = rawQ
            ? '<div class="empty"><p>“' + h(rawQ) + '” 에 해당하는 회원이 없어요.</p></div>'
            : '<div class="empty"><p>아직 포인트로 전환된 내역이 없어요.<br>' +
              '<span class="muted small">실물 상품에 당첨된 회원이 보관함에서 포인트 전환을 누르면 이곳에 회원별로 모입니다.</span></p></div>';
        }
        return;
      }
      renderPointConvertsByMember(allRows, rawQ);
      return;
    }
    if (!allRows.length) {
      hidePager('pointConverts');
      el.innerHTML = rawQ
        ? '<div class="empty"><p>“' + h(rawQ) + '” 에 해당하는 전환 내역이 없어요.</p></div>'
        : '<div class="empty"><p>아직 포인트로 전환된 내역이 없어요.<br>' +
          '<span class="muted small">실물 상품에 당첨된 회원이 보관함에서 포인트 전환을 누르면 이곳에 표시됩니다.</span></p></div>';
      return;
    }
    var pg = pageSlice('pointConverts', allRows);
    el.innerHTML = pg.rows.map(function (r) {
      var board = getBoard(r.boardId);
      var isLast = String(r.grade || '').toUpperCase() === 'LAST';
      var no = isLast ? '라스트원' : (r.n == null || r.n === '' ? '' : fmt(r.n) + '번');
      return '<article class="delivery-card pc-card">' +
        '<div class="delivery-head">' +
          deliveryThumbHTML(board, r.grade, 'lg') +
          '<div class="delivery-head-main">' +
            '<div class="delivery-head-line">' +
              '<span class="status-pill st-point">포인트 전환</span>' +
              (board ? boardChipHTML(board, r.boardId) : '<span class="dv-board-chip">' + icon('alert') + '삭제된 판</span>') +
              (r.grade ? '<span class="grade-badge sm' + (isLast ? ' grade-last' : '') + '" style="background:' + gradeColor(r.grade) + '">' + h(isLast ? 'LAST' : gradeLetter(r.grade)) + '</span>' : '') +
              (no ? '<span class="pc-no">' + h(no) + '</span>' : '') +
            '</div>' +
            '<b class="delivery-title">' + h(r.tierLabel || '당첨 상품') + '</b>' +
            '<span class="pc-who">' + icon('ticket') + h(r.nickname || '회원') + (r.phone ? ' · ' + h(r.phone) : '') + '</span>' +
            (r.email ? '<span class="pc-mail">' + h(r.email) + '</span>' : '') +
          '</div>' +
          '<div class="pc-side">' +
            '<strong class="pc-points">+' + fmt(Number(r.points) || 0) + 'P</strong>' +
            '<span class="muted small">' + formatDateTime(r.convertedAt || r.at) + (r.convertedAt ? ' 전환' : ' 당첨') + '</span>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
    renderPager('pointConverts', pg);
  }

  /* =========================================================
     v4.5.24 — 💳 카드결제·쿠폰
     포트원 카드결제(kj_payments) 1건 = 카드 1장으로 묶어,
     그 결제로 발급된 뽑기권(coupons.note 의 paymentId)을 함께 보여 준다.
     v4.5.82 — 결제완료 건에 [결제 취소 · 쿠폰 회수] 버튼(관리자)
     ========================================================= */
  var CARD_PAY_RANGES = [
    { key: 'today', label: '오늘' },
    { key: '7d', label: '최근 7일' },
    { key: 'all', label: '전체' }
  ];

  /* KST(UTC+9) 벽시계로 옮긴 Date — 표시는 이 값의 UTC 필드를 읽는다 */
  function kstDate(iso) {
    var t = new Date(iso);
    if (isNaN(t.getTime())) return null;
    return new Date(t.getTime() + 9 * 3600 * 1000);
  }
  function kstDay(iso) {
    var d = kstDate(iso);
    return d ? d.toISOString().slice(0, 10) : '';
  }
  function kstStamp(iso) {
    var d = kstDate(iso);
    if (!d) return '-';
    var s = d.toISOString();
    return s.slice(5, 10) + ' ' + s.slice(11, 16);       /* MM-DD HH:MM */
  }

  /* 고른 기간(오늘·최근 7일·전체)에 들어오는 행 — 결제·코드 모두 같은 규칙으로 거른다 */
  function cpInRange(list, range) {
    var all = list || [];
    if (range === 'all') return all;
    var today = kstDay(nowISO());
    if (range === 'today') return all.filter(function (r) { return kstDay(r.at) === today; });
    var from = kstDay(new Date(Date.now() - 6 * 24 * 3600 * 1000).toISOString());
    return all.filter(function (r) {
      var d = kstDay(r.at);
      return d && d >= from && d <= today;
    });
  }

  /* 판 제목·가격 (이미 불러 둔 판 → 따로 읽은 판 순) */
  function cpBoardInfo(boardId) {
    if (!boardId) return { title: '', price: 0 };
    var b = getBoard(boardId);
    if (b) return { title: b.title || '', price: Number(b.price) || 0 };
    var info = (state.adminCardPayBoards || {})[boardId];
    return { title: (info && info.title) || '', price: (info && Number(info.price)) || 0 };
  }
  function cpBoardTitle(boardId) { return cpBoardInfo(boardId).title; }
  /* 교환코드 한 장의 금액 — 그 판의 가격. 판 가격을 못 읽었을 때만 기본 15,500원 */
  function cpTicketPrice(boardId) {
    var p = cpBoardInfo(boardId).price;
    return p > 0 ? p : 15500;
  }

  function cpCouponsOf(paymentId) {
    return (state.adminCardPayCoupons || []).filter(function (c) { return c.paymentId === paymentId; });
  }

  function cpStatusLabel(st) {
    var s = String(st || '').toLowerCase();
    return { paid: '결제완료', ready: '결제대기', pending: '결제대기', failed: '결제실패',
      cancelled: '취소됨', canceled: '취소됨', partially_cancelled: '부분취소', refunded: '환불' }[s] || (st || '상태 없음');
  }
  function cpStatusTone(st) {
    var s = String(st || '').toLowerCase();
    if (s === 'paid') return 'is-ok';
    if (s === 'failed' || s === 'cancelled' || s === 'canceled' || s === 'partially_cancelled' || s === 'refunded') return 'is-bad';
    return 'is-wait';
  }
  function cpIsCancelled(st) {
    var s = String(st || '').toLowerCase();
    return s === 'cancelled' || s === 'canceled' || s === 'partially_cancelled';
  }

  function renderCardPayTab() {
    /* v4.5.42 — 모든 관리자에게 건수·장수·발급/사용 내역 표시, 금액(수익)만 대표자(isOwner) 전용 */
    var showAmt = isOwner();
    var listEl = $('#cpList');
    if (!listEl) return;
    var range = ui.cardPayRange || 'today';

    $$('.cp-range').forEach(function (b) {
      var on = b.getAttribute('data-range') === range;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    var statsEl = $('#cpStats');
    var badgeEl = $('#cpCountBadge');
    var emptyEl = $('#cpEmpty');
    var errEl = $('#cpError');
    var footEl = $('#cpFootNote');

    /* 실서버가 아니면(데모 모드) 결제 기록이 없다 */
    if (Backend.mode !== 'supabase') {
      if (badgeEl) badgeEl.textContent = '실서버 전용';
      if (statsEl) statsEl.innerHTML = '';
      listEl.innerHTML = '';
      if (emptyEl) {
        emptyEl.hidden = false;
        emptyEl.querySelector('p').innerHTML = '카드결제·쿠폰 창은 실서버(Supabase) 연결에서 열립니다.<br>' +
          '<span class="muted small">관리자 계정으로 로그인하면 오늘 결제·발급 내역이 보입니다.</span>';
      }
      if (errEl) errEl.hidden = true;
      if (footEl) footEl.textContent = '';
      return;
    }

    /* 처음 열 때 한 번 읽는다 */
    if (!state.adminCardPayLoaded && !ui.cardPayBusy) {
      ui.cardPayBusy = true;
      if (statsEl) statsEl.innerHTML = '<div class="cp-sum-row is-loading"><div class="cp-sum-main"><span class="cp-sum-k">불러오는 중…</span><strong class="cp-sum-a">—</strong></div></div>';
      Backend.loadAdminCardPayments().then(function () {
        ui.cardPayBusy = false;
        renderCardPayTab();
      }).catch(function (e) {
        ui.cardPayBusy = false;
        state.adminCardPayLoaded = true;
        state.adminCardPayError = errMsg(e);
        renderCardPayTab();
      });
      return;
    }

    var allRows = state.adminCardPayments || [];
    var allCodes = state.adminCardPayCodes || [];
    var rows = cpInRange(allRows, range);
    var codeRows = cpInRange(allCodes, range);
    var today = kstDay(nowISO());
    var todayRows = cpInRange(allRows, 'today');
    var todayCodes = cpInRange(allCodes, 'today');

    /* v4.5.83 — 취소된 결제는 집계에서 뺀다(건수·장수·금액 모두). 내역 목록에는 그대로 보인다. */
    var qtyOf = function (arr) {
      return arr.reduce(function (s, p) {
        return (cpIsCancelled(p.status) || p.kind !== 'coupon') ? s : s + (Number(p.qty) || 0);
      }, 0);
    };
    var amtOf = function (arr) {
      return arr.reduce(function (s, p) { return cpIsCancelled(p.status) ? s : s + (Number(p.amount) || 0); }, 0);
    };
    var countOf = function (arr) {
      return arr.filter(function (p) { return !cpIsCancelled(p.status); }).length;
    };
    var cancelledOf = function (arr) {
      return arr.filter(function (p) { return cpIsCancelled(p.status); }).length;
    };
    var codeQtyOf = function (arr) {
      return arr.reduce(function (s, c) { return s + (Number(c.qty) || 1); }, 0);
    };
    var codeAmtOf = function (arr) {
      return arr.reduce(function (s, c) { return s + (Number(c.qty) || 1) * cpTicketPrice(c.boardId); }, 0);
    };
    var codeUsedOf = function (arr) { return arr.filter(function (c) { return !!c.usedAt; }).length; };

    var rangeLabel = (CARD_PAY_RANGES.filter(function (r) { return r.key === range; })[0] || {}).label || '';
    var payQty = qtyOf(rows);
    var payAmt = amtOf(rows);
    var codeQty = codeQtyOf(codeRows);
    var codeAmt = codeAmtOf(codeRows);
    var codeUsed = codeUsedOf(codeRows);
    var totQty = payQty + codeQty;
    var totAmt = payAmt + codeAmt;

    /* 내역 — 카드결제와 교환코드를 시간순으로 합쳐 보여 준다 */
    var items = [];
    if (ui.cardPayFilter !== 'code') rows.forEach(function (p) { items.push({ type: 'pay', at: p.at, pay: p }); });
    if (ui.cardPayFilter !== 'pay') codeRows.forEach(function (c) { items.push({ type: 'code', at: c.at, row: c }); });
    items.sort(function (a, b) { return String(b.at).localeCompare(String(a.at)); });

    $$('.cp-filter').forEach(function (b) {
      var on = b.getAttribute('data-filter') === (ui.cardPayFilter || 'all');
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (badgeEl) badgeEl.textContent = fmt(items.length) + '건';

    if (statsEl) {
      var payCancelled = cancelledOf(rows);
      var paySub = payCancelled ? '취소 ' + fmt(payCancelled) + '건 제외' : '';
      statsEl.innerHTML =
        cpSumHTML('카드결제', countOf(rows), payQty, payAmt, paySub, false, showAmt) +
        cpSumHTML('교환코드 발급', codeRows.length, codeQty, codeAmt,
          '사용 ' + fmt(codeUsed) + ' · 미사용 ' + fmt(codeRows.length - codeUsed), false, showAmt) +
        cpSumHTML(rangeLabel + ' 합계', countOf(rows) + codeRows.length, totQty, totAmt, '', true, showAmt);
    }

    var allNoteEl = $('#cpAllNote');
    if (allNoteEl) {
      var todayLine = range === 'today' ? '' :
        '오늘 카드 <b>' + fmt(countOf(todayRows)) + '건 · ' + fmt(qtyOf(todayRows)) + '장' + (showAmt ? ' · ' + fmt(amtOf(todayRows)) + '원' : '') + '</b>' +
        ' · 교환코드 <b>' + fmt(todayCodes.length) + '건 · ' + fmt(codeQtyOf(todayCodes)) + '장' + (showAmt ? ' · ' + fmt(codeAmtOf(todayCodes)) + '원' : '') + '</b><br>';
      allNoteEl.innerHTML = todayLine +
        '전체 누적 카드 <b>' + fmt(countOf(allRows)) + '건 · ' + fmt(qtyOf(allRows)) + '장' + (showAmt ? ' · ' + fmt(amtOf(allRows)) + '원' : '') + '</b>' +
        (cancelledOf(allRows) ? ' <span class="cp-cap">취소 ' + fmt(cancelledOf(allRows)) + '건 제외</span>' : '') +
        ' · 교환코드 <b>' + fmt(allCodes.length) + '건 · ' + fmt(codeQtyOf(allCodes)) + '장' + (showAmt ? ' · ' + fmt(codeAmtOf(allCodes)) + '원' : '') + '</b>' +
        (state.adminCardPayCodesCapped ? ' <span class="cp-cap">(교환코드는 최근 1,000건까지)</span>' : '');
    }

    var errText = [state.adminCardPayError, state.adminCardPayCodeError].filter(Boolean).join(' ');
    if (errEl) {
      errEl.hidden = !errText;
      errEl.textContent = errText;
    }

    if (!items.length) {
      paintHTML(listEl, '');
      var moreWrapEmpty = $('#cpMoreWrap');
      if (moreWrapEmpty) moreWrapEmpty.hidden = true;
      if (emptyEl) {
        var emptyMsg;
        if (ui.cardPayFilter === 'code') emptyMsg = '이 기간에 발급된 교환코드가 없어요.';
        else if (ui.cardPayFilter === 'pay') emptyMsg = '이 기간에 카드결제로 결제된 건이 없어요.';
        else if (range === 'today') emptyMsg = h(today.slice(5)) + ' 오늘 카드결제·교환코드 발급이 없어요.';
        else emptyMsg = '이 기간에 카드결제·교환코드 발급이 없어요.';
        emptyEl.querySelector('p').innerHTML = emptyMsg;
        emptyEl.hidden = false;
      }
    } else {
      if (emptyEl) emptyEl.hidden = true;
      /* v4.5.98 — 한 번에 다 그리지 않고 30건씩 끊어 그린다 (아이폰 사파리 버벅임 방지) */
      var limit = Math.max(30, Number(ui.cardPayLimit) || 30);
      ui.cardPayLimit = limit;
      paintHTML(listEl, items.slice(0, limit).map(function (it) {
        return it.type === 'code' ? cpCodeCardHTML(it.row, showAmt) : cardPayCardHTML(it.pay, showAmt);
      }).join(''),
      'cp|' + range + '|' + (ui.cardPayFilter || 'all') + '|' + limit + '|' + items.length + '|' +
        (state.adminCardPayAt || '') + '|' + (showAmt ? 1 : 0));
      var moreWrap = $('#cpMoreWrap');
      var moreBtn = $('#cpMore');
      if (moreWrap && moreBtn) {
        var rest = items.length - limit;
        moreWrap.hidden = rest <= 0;
        if (rest > 0) {
          moreBtn.textContent = '더 보기 (' + fmt(Math.min(limit, items.length)) + ' / 전체 ' + fmt(items.length) + '건)';
        }
      }
    }

    if (footEl) {
      footEl.textContent = state.adminCardPayAt
        ? '마지막 조회 ' + kstStamp(state.adminCardPayAt) + ' (KST)' + (showAmt ? ' · 교환코드 금액은 장수 × 판 가격' : '') + ' · 결제 취소는 결제완료 건에서만'
        : '';
    }
  }

  /* 요약 한 줄 — 라벨 · 건수·장수 · (대표자만) 금액 */
  function cpSumHTML(label, count, qty, amount, sub, isTotal, showAmt) {
    return '<div class="cp-sum-row' + (isTotal ? ' is-total' : '') + '">' +
      '<div class="cp-sum-main">' +
        '<span class="cp-sum-k">' + h(label) + '</span>' +
        '<span class="cp-sum-c"><b>' + fmt(count) + '</b>건 · <b>' + fmt(qty) + '</b>장</span>' +
        (showAmt ? '<strong class="cp-sum-a">' + fmt(amount) + '<em>원</em></strong>' : '') +
      '</div>' +
      (sub ? '<div class="cp-sum-sub">' + h(sub) + '</div>' : '') +
    '</div>';
  }

  /* 교환코드 1건 — 발급 시각 · 코드 · 판 · 장수·(대표자만)금액 · 사용 여부 */
  function cpCodeCardHTML(c, showAmt) {
    var qty = Number(c.qty) || 1;
    var price = cpTicketPrice(c.boardId);
    var who = (state.adminCardPayPeople || {})[c.userId] || {};
    var boardTitle = cpBoardTitle(c.boardId) || (c.boardId ? '삭제된 판' : '모든 판 공통');
    var usedStamp = c.usedAt ? kstStamp(c.usedAt) : '';

    return '<article class="cp-card cp-codex">' +
      '<div class="cp-top">' +
        '<span class="cp-tag is-code">교환코드</span>' +
        '<span class="cp-time">' + icon('clock') + h(kstStamp(c.at)) + '</span>' +
        '<span class="cp-status ' + (c.usedAt ? 'is-ok' : 'is-wait') + '">' + (c.usedAt ? '사용 완료' : '미사용') + '</span>' +
      '</div>' +
      '<button type="button" class="cp-code" data-action="cardpay-copy" data-id="' + h(c.code) + '" title="교환코드 복사">' +
        icon('copy') + '<span>' + h(c.code) + '</span></button>' +
      '<div class="cp-main">' +
        '<span class="cp-board">' + h(boardTitle) + '</span>' +
        '<span class="cp-nums"><em>' + fmt(qty) + '장</em>' + (showAmt ? '<strong>' + fmt(qty * price) + '원</strong>' : '') + '</span>' +
      '</div>' +
      '<div class="cp-code-foot">' +
        (c.usedAt
          ? '<span class="cp-code-used">' + h(usedStamp) + ' 사용' + (who.nickname ? ' · ' + h(who.nickname) : '') + '</span>'
          : '<span class="cp-code-used is-wait">아직 안 쓴 코드</span>') +
      '</div>' +
    '</article>';
  }

  /* 결제 1건 = 카드 1장 */
  function cardPayCardHTML(p, showAmt) {
    var who = (state.adminCardPayPeople || {})[p.userId] || {};
    var boardTitle = p.kind === 'coupon' ? cpBoardTitle(p.boardId) : '보관함 택배비';
    var coups = cpCouponsOf(p.paymentId);
    var issued = coups.length;
    var used = coups.filter(function (c) { return !!c.usedAt; }).length;
    var left = issued - used;
    var paidQty = p.kind === 'coupon' ? (Number(p.qty) || 0) : 0;
    /* 취소된 결제는 쿠폰을 회수해 '결제 장수보다 적음' 경고가 뜰 수 있으니 그 경고는 건너뛰다 */
    var cancelled = cpIsCancelled(p.status);
    var short = !cancelled && (issued < paidQty || (p.kind === 'coupon' && p.coupons && issued < p.coupons));
    var extra = issued > paidQty && paidQty ? issued - paidQty : 0;

    var chipMax = 12;
    var payDay = kstDay(p.at);
    var chips = coups.slice(0, chipMax).map(function (c) {
      var stamp = c.usedAt ? kstStamp(c.usedAt) : '';
      /* 결제한 날과 같은 날 썼으면 시각만, 다른 날이면 날짜까지 */
      var shortStamp = (c.usedAt && kstDay(c.usedAt) === payDay) ? stamp.slice(6) : stamp;
      var title = c.usedAt ? (stamp + ' 사용') : '아직 안 쓴 뽑기권';
      return '<span class="cp-chip' + (c.usedAt ? ' is-used' : '') + '" title="' + h(title) + '">' +
        '<b>#' + h(String(c.id || '').slice(0, 8)) + '</b>' +
        '<em>' + (c.usedAt ? h(shortStamp) + ' 사용' : '미사용') + '</em></span>';
    }).join('');
    if (coups.length > chipMax) {
      chips += '<span class="cp-chip is-more">외 ' + fmt(coups.length - chipMax) + '장</span>';
    }

    var couponBox = p.kind === 'coupon'
      ? '<div class="cp-coupon' + (short ? ' is-short' : '') + '">' +
          '<div class="cp-coupon-line">' +
            '<span class="cp-coupon-sum">총 <b>' + fmt(issued) + '장</b> 발급</span>' +
            '<span class="cp-coupon-split">사용 <b>' + fmt(used) + '</b> · 남은 <b>' + fmt(left) + '</b></span>' +
            (short ? '<span class="cp-warn">결제 ' + fmt(paidQty) + '장보다 적음</span>' : '') +
            (extra ? '<span class="cp-warn is-over">' + fmt(extra) + '장 더 발급</span>' : '') +
          '</div>' +
          (chips ? '<div class="cp-chips">' + chips + '</div>' : '') +
        '</div>'
      : '';

    return '<article class="cp-card' + (short ? ' is-short' : '') + '">' +
      '<div class="cp-top">' +
        '<span class="cp-tag is-pay">카드결제</span>' +
        '<span class="cp-time">' + icon('clock') + h(kstStamp(p.at)) + '</span>' +
        '<span class="cp-status ' + cpStatusTone(p.status) + '">' + h(cpStatusLabel(p.status)) + '</span>' +
      '</div>' +
      '<div class="cp-who">' +
        '<b>' + h(who.nickname || '회원') + '</b>' +
        (who.email ? '<span>' + h(who.email) + '</span>' : '') +
      '</div>' +
      '<div class="cp-main">' +
        '<span class="cp-board">' + h(boardTitle || '삭제된 판') + '</span>' +
        '<span class="cp-nums">' +
          (paidQty ? '<em>' + fmt(paidQty) + '장</em>' : '') +
          (showAmt
            ? (cancelled
              ? '<s class="cp-amt-cancelled" title="취소된 결제 — 집계에서 뺍니다">' + fmt(p.amount) + '원</s>'
              : '<strong>' + fmt(p.amount) + '원</strong>')
            : '') +
        '</span>' +
      '</div>' +
      couponBox +
      '<div class="cp-foot-row">' +
        '<button type="button" class="cp-pid" data-action="cardpay-copy" data-id="' + h(p.paymentId) + '" title="결제번호 복사">' +
          icon('copy') + '<span>' + h(p.paymentId) + '</span></button>' +
        (p.pg ? '<span class="cp-pg">' + h(p.pg) + '</span>' : '') +
      '</div>' +
      cpCancelRowHTML(p, cancelled, left, used) +
    '</article>';
  }

  /* v4.5.82 — 결제 취소 버튼(결제완료 건) · 취소된 건 안내 */
  function cpCancelRowHTML(p, cancelled, left, used) {
    if (cancelled) {
      var note = '취소 처리됨';
      if (used) note += ' · 사용한 뽑기권 ' + fmt(used) + '장은 유지';
      else if (!left) note += ' · 미사용 뽑기권 회수 완료';
      return '<div class="cp-acts is-done"><span class="cp-act-note">' + h(note) + '</span></div>';
    }
    if (String(p.status || '').toLowerCase() !== 'paid') return '';
    return '<div class="cp-acts">' +
      '<button type="button" class="btn btn-danger-ghost btn-sm" data-action="cardpay-cancel" data-id="' + h(p.paymentId) + '">결제 취소 · 쿠폰 회수</button>' +
    '</div>';
  }

  /* v4.5.82 — 💳 결제 취소 · 쿠폰 회수 (관리자)
     확인 모달 → AWS 결제 서버 /api/pay/cancel → 포트원 취소 + kj_payments 'cancelled' + 미사용 쿠폰 회수.
     포트원 취소가 안 되면(이니시스에서 직접 취소한 경우 등) '사이트만 취소 처리'를 한 번 더 묻는다. */
  function cardPayFind(paymentId) {
    var rows = state.adminCardPayments || [];
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].paymentId === paymentId) return rows[i];
    }
    return null;
  }

  function cardPayApplyCancel(res) {
    var msg = '결제 취소 완료 · 미사용 뽑기권 ' + fmt(res.revoked || 0) + '장 회수';
    if (res.kept_used) msg += ' · 사용한 ' + fmt(res.kept_used) + '장은 유지';
    if (res.forced) msg += ' · 사이트 기록만 취소';
    toast(msg);
    return Backend.loadAdminCardPayments().then(function () {
      renderCardPayTab();
    }).catch(function () {
      renderCardPayTab();
    });
  }

  async function cardPayCancelFlow(paymentId) {
    if (ui.cardPayCancelling) return;
    var p = cardPayFind(paymentId);
    if (!p) { toast('결제 기록을 찾지 못했어요. 새로고침 후 다시 시도해 주세요.', 'err'); return; }
    var coups = cpCouponsOf(paymentId);
    var unused = coups.filter(function (c) { return !c.usedAt; }).length;
    var used = coups.length - unused;
    var who = (state.adminCardPayPeople || {})[p.userId] || {};

    var ok = await confirmDialog({
      title: '결제를 취소할까요?',
      message: '<b>' + h(who.nickname || '회원') + '</b>' +
        (who.email ? ' <span class="muted small">' + h(who.email) + '</span>' : '') + '<br>' +
        '결제 금액 <b>' + fmt(p.amount) + '원</b> · 결제번호 <code>' + h(p.paymentId) + '</code><br>' +
        '포트원(KG이니시스)에서 결제를 취소하고, 이 결제로 나간 <b>미사용 뽑기권 ' + fmt(unused) + '장</b>을 회수합니다.' +
        (used ? '<br><span class="muted small">이미 사용한 뽑기권 ' + fmt(used) + '장은 회수하지 않습니다.</span>' : ''),
      confirmLabel: '결제 취소',
      cancelLabel: '그만두기',
      danger: true
    });
    if (!ok) return;

    var token = await payAccessToken();
    if (!token) { toast('관리자 로그인 정보가 만료됐어요. 다시 로그인해 주세요.', 'err'); return; }

    function callCancel(force) {
      return verifyFetch('/api/pay/cancel', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify({ paymentId: paymentId, reason: '관리자 결제 취소', force_local: !!force })
      }, 40000);
    }

    ui.cardPayCancelling = true;
    try {
      try {
        await cardPayApplyCancel(await callCancel(false));
        return;
      } catch (e) {
        if (e && e.code === 'cancel_pending') {
          toast('포트원에 취소를 요청했어요. 1~2분 뒤 자동으로 반영됩니다.');
          setTimeout(function () {
            Backend.loadAdminCardPayments().then(function () { renderCardPayTab(); }).catch(function () {});
          }, 20000);
          return;
        }
        if (!(e && e.can_force)) {
          toast((e && e.message) || '결제 취소에 실패했어요.', 'err');
          return;
        }
        var forceOk = await confirmDialog({
          title: '포트원에서는 취소가 안 됐어요',
          message: h(e.message || '') + '<br><br>' +
            '이미 <b>KG이니시스에서 직접 취소</b>하셨다면, 사이트 기록만 <b>취소됨</b>으로 바꾸고 미사용 뽑기권을 회수할 수 있어요.<br>' +
            '<span class="muted small">실제 카드 환불 여부는 이니시스·포트원에서 확인해 주세요.</span>',
          confirmLabel: '사이트만 취소 처리',
          cancelLabel: '닫기',
          danger: true
        });
        if (!forceOk) return;
        try {
          await cardPayApplyCancel(await callCancel(true));
        } catch (e2) {
          toast((e2 && e2.message) || '취소 처리에 실패했어요.', 'err');
        }
      }
    } finally {
      ui.cardPayCancelling = false;
    }
  }

  /* ---------- 관리자: 굿즈 관리 탭 (v4.2.6) ---------- */
  function renderGoodsTab() {
    renderGoodsAdminList();
    syncGoodsForm();
  }

  /* 수정 중인 굿즈를 폼에 채운다 (새 등록이면 비운다) */
  function syncGoodsForm() {
    var form = document.querySelector('form[data-form="goods-form"]');
    if (!form) return;
    var editing = ui.goodsEditingId ? getGoodsItem(ui.goodsEditingId) : null;
    if (ui.goodsEditingId && !editing) ui.goodsEditingId = null;
    var setVal = function (name, v) {
      var input = form.querySelector('[name="' + name + '"]');
      if (input && document.activeElement !== input) input.value = v == null ? '' : v;
    };
    setVal('id', editing ? editing.id : '');
    setVal('name', editing ? editing.name : '');
    setVal('points', editing ? editing.points : '');
    setVal('stock', editing ? editing.stock : '1');
    setVal('description', editing ? editing.description : '');
    setVal('image', editing ? editing.image : '');
    var submit = form.querySelector('button[type="submit"]');
    if (submit) submit.textContent = editing ? '수정 저장' : '등록하기';
    var cancel = form.querySelector('[data-action="goods-form-reset"]');
    if (cancel) cancel.hidden = !editing;
    var title = $('#goodsFormTitle');
    if (title) title.textContent = editing ? '굿즈 수정' : '굿즈 등록';
    refreshGoodsImage(form);
  }

  function refreshGoodsImage(form) {
    if (!form) return;
    var input = form.querySelector('input[name="image"]');
    var box = $('#goodsPhotoPrev');
    if (!box) return;
    var v = input ? input.value.trim() : '';
    box.innerHTML = v ? '<img src="' + h(coverSrc(goodsPhotoOf(v))) + '" alt="">' : '<span aria-hidden="true">📷</span>';
    box.classList.toggle('is-empty', !v);
  }

  function renderGoodsAdminList() {
    var el = $('#goodsAdminList');
    if (!el) return;
    var items = sortedGoodsItems();
    var countEl = $('#goodsAdminCount');
    if (countEl) countEl.textContent = fmt(items.length) + '개';
    if (!items.length) {
      hidePager('goods');
      el.innerHTML = '<div class="empty"><p>등록된 굿즈가 없어요. 위에서 사진·상품명·포인트·재고만 넣으면 바로 올라갑니다.</p></div>';
      return;
    }
    var pg = pageSlice('goods', items);
    el.innerHTML = pg.rows.map(function (g, idx) {
      var pos = pg.start + idx;                 /* 전체 목록 기준 순번(0부터) */
      var first = pos === 0, last = pos === items.length - 1;
      return '<article class="gadmin-row' + (String(ui.goodsEditingId) === String(g.id) ? ' is-editing' : '') + '">' +
        '<span class="gadmin-pos" aria-hidden="true">' + fmt(pos + 1) + '</span>' +
        '<span class="gadmin-thumb">' + (g.image ? '<img src="' + h(coverSrc(goodsPhotoOf(g.image))) + '" alt="" loading="lazy">' : '<b aria-hidden="true">🎁</b>') + '</span>' +
        '<div class="gadmin-body">' +
          '<b>' + h(g.name) + '</b>' +
          '<span class="gadmin-meta"><strong>' + fmt(g.points) + 'P</strong> · 재고 ' + fmt(g.stock) + '개' + (g.active === false ? ' · 숨김' : '') + '</span>' +
          (g.description ? '<em>' + h(g.description) + '</em>' : '') +
        '</div>' +
        '<div class="gadmin-acts">' +
          '<div class="gadmin-move" role="group" aria-label="진열 순서 변경">' +
            '<button type="button" data-action="goods-move" data-id="' + h(g.id) + '" data-dir="-1"' +
              ' aria-label="' + h(g.name) + ' 위로 이동" title="위로"' + (first ? ' disabled aria-disabled="true"' : '') + '>↑</button>' +
            '<button type="button" data-action="goods-move" data-id="' + h(g.id) + '" data-dir="1"' +
              ' aria-label="' + h(g.name) + ' 아래로 이동" title="아래로"' + (last ? ' disabled aria-disabled="true"' : '') + '>↓</button>' +
          '</div>' +
          '<div class="gadmin-stock">' +
            '<button type="button" data-action="goods-stock" data-id="' + h(g.id) + '" data-delta="-1" aria-label="재고 1개 줄이기">−</button>' +
            '<b>' + fmt(g.stock) + '</b>' +
            '<button type="button" data-action="goods-stock" data-id="' + h(g.id) + '" data-delta="1" aria-label="재고 1개 늘리기">+</button>' +
          '</div>' +
          '<button class="btn btn-outline btn-sm" type="button" data-action="goods-edit" data-id="' + h(g.id) + '">수정</button>' +
          '<button class="btn btn-danger-ghost btn-sm" type="button" data-action="goods-delete" data-id="' + h(g.id) + '">삭제</button>' +
        '</div>' +
      '</article>';
    }).join('');
    renderPager('goods', pg);
  }

  /* ---------- 관리자: 🎁 굿즈 배송 탭 (v4.6.19 — 배송·출고에서 독립) ---------- */
  function renderGoodsOrders() {
    var el = $('#goodsOrderList');
    if (!el) return;
    updateAdminTabCounts();
    var rows = (state.adminGoodsOrders || []).slice().sort(function (a, b) {
      if (a.status === b.status) return new Date(b.createdAt) - new Date(a.createdAt);
      return a.status === '출고완료' ? 1 : -1;
    });
    var badge = $('#goodsOrderCount');
    if (badge) badge.textContent = fmt(rows.filter(function (o) { return o.status !== '출고완료'; }).length) + '건 대기';
    if (!rows.length) {
      hidePager('goodsOrders');
      el.innerHTML = '<div class="empty"><p>굿즈 교환 주문이 없어요. 손님이 포인트로 굿즈를 교환하면 이곳에 표시됩니다.</p></div>';
      return;
    }
    var pg = pageSlice('goodsOrders', rows);
    /* v4.6.23 — 뽑기 배송과 한 상자로 묶인 굿즈 주문은 '배송·출고' 탭에서 같이 출고한다 */
    var mergeIdx = buildShipMergeIndex(state.adminDeliveries, state.adminGoodsOrders);
    el.innerHTML = pg.rows.map(function (o) {
      var done = o.status === '출고완료';
      var ogImg = goodsPhotoOf(o.itemImage);
      var ogName = o.itemName || '굿즈';
      var linked = mergeIdx.byGoods[o.id] || null;
      var linkedDone = !!(linked && linked.status === '출고완료');
      var linkedDraws = linked ? deliveryMergeDrawItems(linked) : [];
      return '<article class="delivery-card goods-order' + (done ? ' is-done' : '') + (linked ? ' is-merged' : '') + '">' +
        '<div class="delivery-head">' +
          (ogImg ? '<span class="dv-thumb sm"' + zoomAttrs({ src: coverSrc(ogImg), name: ogName, board: '', mark: '', color: '' }) + '><img src="' + h(coverSrc(ogImg)) + '" alt="' + h(ogName) + ' 이미지" loading="lazy"></span>' : '') +
          '<span class="status-pill ' + (done ? 'st-shipped' : 'st-request') + '">' + (done ? '출고 완료' : '출고 대기') + '</span>' +
          '<b>' + h(o.itemName || '굿즈') + '</b>' +
          '<span class="badge" style="background:#fff3cf">' + fmt(o.points) + 'P 교환</span>' +
          (linked ? '<span class="badge batch-badge is-goods">' + icon('box') + ' 합배송 · 배송·출고 탭과 연동</span>' : '') +
          '<span class="muted small">' + h(o.nickname || '회원') + ' · ' + formatDateTime(o.createdAt) + '</span>' +
        '</div>' +
        '<div class="delivery-body">' +
          '<div><span class="muted small">받는 사람</span><p><b>' + h(o.recipient) + '</b> · ' + h(o.phone) + '</p></div>' +
          '<div><span class="muted small">주소</span><p>' + (o.postcode ? '(' + h(o.postcode) + ') ' : '') + h(o.address) + '</p></div>' +
          (o.memo ? '<div><span class="muted small">요청사항</span><p>' + h(o.memo) + '</p></div>' : '') +
        '</div>' +
        (linked
          ? '<div class="delivery-batch is-goods">' +
              '<p class="delivery-batch-head">' + icon('box') + ' 같은 상자로 나가는 뽑기 상품 <b>' + fmt(linkedDraws.length) + '건</b></p>' +
              '<ul class="delivery-batch-list">' + linkedDraws.map(deliveryBatchItemHTML).join('') + '</ul>' +
            '</div>' : '') +
        (done
          ? '<p class="delivery-track">' + icon('truck') + ' ' + h(o.carrier || '택배') + ' <b>' + h(o.tracking || '') + '</b> · ' + formatDateTime(o.shippedAt) + '</p>'
          : (linked && !linkedDone
              ? '<div class="merge-link-row">' +
                  '<span>배송·출고 탭의 같은 합배송 카드에서 굿즈까지 한 번에 출고해요.</span>' +
                  '<button class="btn btn-outline btn-sm" type="button" data-action="admin-go-shipping">배송·출고 탭에서 처리</button>' +
                '</div>'
              : '<form class="delivery-form" data-form="goods-ship" data-id="' + h(o.id) + '">' +
                  '<select name="carrier" class="input input-sm">' +
                    ['CJ대한통운', '우체국택배', '한진택배', '롯데택배', '로젠택배', 'GS25 편의점택배'].map(function (c) {
                      return '<option>' + c + '</option>';
                    }).join('') +
                  '</select>' +
                  '<input name="tracking" class="input input-sm" type="text" placeholder="운송장 번호" required>' +
                  '<button class="btn btn-primary btn-sm" type="submit">출고 완료</button>' +
                '</form>')) +
      '</article>';
    }).join('');
    renderPager('goodsOrders', pg);
  }

  /* ---------- 관리자: 📦 미신청 보관중 실물 탭 (v4.6.18 도입 · v4.6.19 독립 탭) ---------- 
     아직 배송 신청하지 않은 보관중 실물 상품을 회원 닉네임(연락처)·판·등급·상품명·당첨일로 보여 준다.
     읽기 전용 — 출고·배송 변경은 '배송 요청' 목록에서 한다. */
  function renderAdminHoldingDraws() {
    var el = $('#adminHoldingList');
    if (!el) return;
    updateAdminTabCounts();
    var rows = (state.adminHoldingDraws || []).filter(function (d) {
      return d && !isPointPrize(d);
    }).slice().sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
    var cnt = $('#adminHoldingCount');
    if (cnt) cnt.textContent = fmt(rows.length) + '건';
    if (!rows.length) {
      hidePager('holdingDraws');
      el.innerHTML = '<div class="empty"><p>아직 배송 신청하지 않은 보관중 상품이 없어요.<br>' +
        '<span class="muted small">회원이 당첨돼 보관함에 담기면 이곳에 쌓입니다.</span></p></div>';
      return;
    }
    var pg = pageSlice('holdingDraws', rows);
    el.innerHTML = pg.rows.map(function (d) {
      var board = getBoard(d.boardId);
      var tier = board ? tierOf(board, d.grade) : null;
      var isLast = String(d.grade || '').toUpperCase() === 'LAST';
      var itemName = d.tierLabel || (tier && tier.label) || (isLast ? '라스트원 상품' : '당첨 상품');
      return '<article class="delivery-card holding-draw">' +
        '<div class="delivery-head">' +
          deliveryThumbHTML(board, d.grade, 'sm', { tierLabel: d.tierLabel }) +
          '<div class="delivery-head-main">' +
            '<div class="delivery-head-line">' +
              '<span class="status-pill ' + statusClass('보관중') + '">미신청 · 보관중</span>' +
              boardChipHTML(board, d.boardId) +
              (d.grade ? '<span class="grade-badge sm' + (isLast ? ' grade-last' : '') + '" style="background:' + gradeColor(d.grade) + '">' + h(isLast ? 'LAST' : gradeLetter(d.grade)) + '</span>' : '') +
            '</div>' +
            '<b class="delivery-title">' + h(itemName) + '</b>' +
            '<p class="muted small">' + h(d.nickname || '회원') +
              (d.phone ? ' · ' + h(d.phone) : ' · 연락처 없음') +
              ' · 당첨 ' + h(formatDateTime(d.at)) +
              (d.n ? ' · ' + fmt(d.n) + '번' : '') + '</p>' +
          '</div>' +
        '</div>' +
      '</article>';
    }).join('');
    renderPager('holdingDraws', pg);
  }

  function renderCodesTab() {
    var genBoard = $('#genBoard');
    if (genBoard) {
      var prev = genBoard.value;
      /* v4.6.10 — 교환 코드 발급 대상은 지금 판매 중(open)·오픈 준비중(preparing) 판만 보여 준다.
         끝난 판(closed)은 새 코드를 쓸 수 없으므로 목록에서 빼고, 이전 선택이 끝난 판이면 '모든 판'으로 돌린다. */
      var genPickable = state.boards.filter(function (b) { return b.status === 'open' || b.status === 'preparing'; });
      var genHas = function (id) { return !!id && genPickable.some(function (b) { return b.id === id; }); };
      genBoard.innerHTML = '<option value="">모든 판</option>' + genPickable.map(function (b) {
        return '<option value="' + h(b.id) + '">' + h(b.title) + '</option>';
      }).join('');
      genBoard.value = (prev && genHas(prev)) ? prev : (genHas(ui.boardId) ? ui.boardId : '');
    }
    setGenQty(ui.genQty || 1);
    var box = $('#genResult');
    if (box) {
      if (!ui.lastGen) box.hidden = true;
      else {
        box.hidden = false;
        var lgQty = Number(ui.lastGen.qty) || 1;
        box.innerHTML = '<div class="gen-result-head"><strong>' + fmt(ui.lastGen.codes.length) + '개 코드 발급 완료' +
            ' · <span style="color:var(--red-deep)">코드당 ' + fmt(lgQty) + '장</span></strong>' +
          '<span class="muted" style="font-size:12px">' + formatDateTime(ui.lastGen.at) + '</span></div>' +
          '<div class="code-list">' + ui.lastGen.codes.map(function (c) {
            return '<span class="code-item">' + h(c) + '<button data-action="copy-code" data-code="' + h(c) + '" aria-label="' + h(c) + ' 복사">' + icon('copy') + '</button></span>';
          }).join('') + '</div>' +
          '<div class="btn-row tight">' +
            '<button class="btn btn-outline btn-sm" data-action="copy-gen-all">전체 복사</button>' +
            '<button class="btn btn-outline btn-sm" data-action="copy-gen-sms">문자 발송용 복사</button>' +
            '<button class="btn btn-outline btn-sm" data-action="download-gen">CSV 다운로드</button>' +
          '</div>';
      }
    }
    renderCodesTable();
  }

  /* v4.4.53 — 교환 코드를 사용한 회원 정보(닉네임·연락처)를 찾는다. */
  function codeUserInfo(c) {
    var uid = String((c && c.usedBy) || '');
    if (!uid) return null;
    var fromMap = (state.adminCodeUsers || {})[uid];
    if (fromMap && (fromMap.nickname || fromMap.email || fromMap.phone)) return fromMap;
    var m = (state.adminMembers || []).filter(function (x) { return String(x.id) === uid; })[0];
    if (m) return { nickname: m.nickname || '', email: m.email || '', phone: m.phone || '' };
    var u = (typeof userById === 'function') ? userById(uid) : null;
    if (u) return { nickname: u.nickname || '', email: u.email || '', phone: u.phone || '' };
    return null;
  }

  /* v4.4.53 — '사용자' 칸. 미사용 코드는 —, 정보를 못 읽은 코드는 id 앞 8자리로 표시한다. */
  function codeUserCell(c) {
    if (!c.usedAt && !c.usedBy) return '<span class="muted">—</span>';
    var info = codeUserInfo(c);
    if (!info) {
      return '<span class="code-user is-fallback"><b>' + h(String(c.usedBy || '').slice(0, 8)) + '…</b><em>회원 정보 없음</em></span>';
    }
    var name = info.nickname || (info.email ? String(info.email).split('@')[0] : '회원');
    var contact = info.phone || info.email || '';
    return '<span class="code-user"><b>' + h(name) + '</b>' + (contact ? '<em>' + h(contact) + '</em>' : '') + '</span>';
  }

  function renderCodesTable() {
    var tbody = $('#codesTable tbody');
    var empty = $('#codesEmpty');
    var table = $('#codesTable');
    if (!tbody) return;
    var filter = ($('#codeFilter') || {}).value || 'all';
    var rawQ = String(($('#codeSearch') || {}).value || '').trim();
    var q = normalizeCode(rawQ);
    var qLower = rawQ.toLowerCase();
    var qDigits = rawQ.replace(/[^0-9]/g, '');
    var rows = state.codes.slice().sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    rows = rows.filter(function (c) {
      if (filter === 'unused' && c.usedAt) return false;
      if (filter === 'used' && !c.usedAt) return false;
      if (!rawQ) return true;
      /* v4.4.53 — 코드뿐 아니라 사용한 회원(닉네임·이메일·휴대폰 앞자리)으로도 찾는다 */
      if (q && normalizeCode(c.code).indexOf(q) !== -1) return true;
      var info = codeUserInfo(c);
      if (!info) return false;
      var hay = (String(info.nickname || '') + ' ' + String(info.email || '')).toLowerCase();
      if (hay.indexOf(qLower) !== -1) return true;
      var phoneDigits = String(info.phone || '').replace(/[^0-9]/g, '');
      return !!(qDigits && phoneDigits.indexOf(qDigits) !== -1);
    });
    if (!rows.length) {
      hidePager('codes');
      tbody.innerHTML = '';
      if (empty) { empty.hidden = false; empty.querySelector('p').textContent = state.codes.length ? '조건에 맞는 코드가 없어요.' : '발급된 코드가 없어요. 위에서 바로 발급해 보세요.'; }
      if (table) table.hidden = true;
      return;
    }
    if (empty) empty.hidden = true;
    if (table) table.hidden = false;
    var pg = pageSlice('codes', rows);
    tbody.innerHTML = pg.rows.map(function (c) {
      var b = c.boardId ? getBoard(c.boardId) : null;
      var qty = Number(c.qty) || 1;
      var status = c.usedAt ? '<span class="badge badge-closed">사용</span>' : '<span class="badge" style="background:#d9ffe9">미사용</span>';
      var qtyCell = qty > 1
        ? '<span class="badge" style="background:#fff3cf">' + fmt(qty) + '장</span>'
        : '<span class="muted">1장</span>';
      var usedCell = c.usedAt
        ? formatDateTime(c.usedAt) + (qty > 1 ? ' · ' + fmt(qty) + '장 지급' : (c.usedN ? ' · ' + h(c.usedN) + '번' : ''))
        : '—';
      return '<tr>' +
        '<td class="cell-code" data-label="코드"><span class="code-cell">' + h(c.code) + '</span></td>' +
        '<td data-label="상태">' + status + '</td>' +
        '<td class="cell-user" data-label="사용자">' + codeUserCell(c) + '</td>' +
        '<td data-label="장수">' + qtyCell + '</td>' +
        '<td data-label="대상 판">' + h(b ? b.title : '모든 판') + '</td>' +
        '<td class="num" data-label="발급">' + formatDateTime(c.createdAt) + '</td>' +
        '<td class="num" data-label="사용">' + usedCell + '</td>' +
        '<td class="cell-act" style="text-align:right;white-space:nowrap">' +
          '<button class="btn btn-outline btn-sm" data-action="copy-code" data-code="' + h(c.code) + '">복사</button>' +
          (!c.usedAt ? ' <button class="btn btn-danger-ghost btn-sm" data-action="revoke-code" data-code="' + h(c.code) + '">폐기</button>' : '') +
        '</td>' +
      '</tr>';
    }).join('');
    renderPager('codes', pg);
  }

  function supabaseProjectRef(url) {
    var m = String(url || '').match(/^https:\/\/([a-z0-9]+)\.supabase\.co/i);
    return m ? m[1] : '';
  }

  function fallbackBoxHTML(cfg) {
    if (!Backend.justFellBack) return '';
    var ref = supabaseProjectRef(cfg && cfg.SUPABASE_URL);
    var sqlUrl = ref ? 'https://supabase.com/dashboard/project/' + ref + '/sql/new' : 'https://supabase.com/dashboard';
    var title = Backend.fallbackReason === 'missing_tables'
      ? 'Supabase는 연결됐지만 테이블이 아직 없습니다'
      : Backend.fallbackReason === 'network' ? 'Supabase 서버에 연결하지 못했습니다' : 'Supabase 설정을 확인하지 못했습니다';
    var desc = Backend.fallbackReason === 'missing_tables'
      ? '아래 SQL Editor에서 <code>supabase/schema.sql</code> 전체를 붙여넣고 Run 하면, 새로고침만으로 실시간 서버 모드로 바뀝니다. 그 전까지는 이 브라우저의 데모 데이터로 정상 동작합니다.'
      : '잠시 후 새로고침하거나, URL·Publishable 키·프로젝트 상태를 확인해 주세요. 그 전까지는 데모 모드로 정상 동작합니다.';
    return '<div class="fallback-box">' +
      '<strong>' + h(title) + '</strong>' +
      '<p>' + desc + '</p>' +
      '<div class="btn-row tight">' +
        '<a class="btn btn-primary btn-sm" href="' + sqlUrl + '" target="_blank" rel="noopener">SQL Editor 열기</a>' +
        '<a class="btn btn-outline btn-sm" href="https://github.com/pkn8238-source/Kujiking/blob/main/supabase/schema.sql" target="_blank" rel="noopener">schema.sql 보기</a>' +
      '</div>' +
      (Backend.fallbackDetail ? '<p class="fallback-detail">' + h(Backend.fallbackDetail) + '</p>' : '') +
    '</div>';
  }

  /* 서버 판이 아직 P상 없이 실물만으로 차 있으면, 관리자에게 업그레이드 SQL을 안내한다 */
  function pointUpgradeNoticeHTML(cfg, live) {
    if (!live) return '';
    var needP = (state.boards || []).some(function (b) { return !hasPointTier(b) && (b.tiers || []).length >= 3; });
    if (!needP) return '';
    var ref = supabaseProjectRef(cfg && cfg.SUPABASE_URL);
    var sqlUrl = ref ? 'https://supabase.com/dashboard/project/' + ref + '/sql/new' : 'https://supabase.com/dashboard';
    return '<div class="fallback-box" style="margin-top:12px">' +
      '<strong>P상(포인트 꽝) 업그레이드가 아직입니다</strong>' +
      '<p>지금 서버의 판은 실물 상품만으로 채워져 있어, 실물에 당첨되지 않은 번호는 아무것도 지급되지 않습니다. ' +
      'SQL Editor 에 <code>supabase/upgrade_point_kkwang.sql</code> 전체를 붙여넣고 Run 하면 4개 판이 <b>실물 각 1개 + P상(굿즈 포인트 · 1장 가격의 10%)</b> 구성으로 바뀝니다.</p>' +
      '<div class="btn-row tight">' +
        '<a class="btn btn-primary btn-sm" href="' + sqlUrl + '" target="_blank" rel="noopener">SQL Editor 열기</a>' +
        '<a class="btn btn-outline btn-sm" href="https://github.com/pkn8238-source/Kujiking/blob/main/supabase/upgrade_point_kkwang.sql" target="_blank" rel="noopener">upgrade_point_kkwang.sql 보기</a>' +
      '</div>' +
    '</div>';
  }

  function renderSettingsTab() {
    var card = $('#backendCard');
    if (card) {
      var cfg = Backend.config || {};
      var live = Backend.mode === 'supabase';
      card.innerHTML = '<div class="admin-card-head"><h2>Supabase 연결</h2>' +
        (live ? '<span class="badge badge-live">실시간 서버 연결됨</span>' : '<span class="badge" style="background:#fff3ba">데모 모드</span>') + '</div>' +
        (live
          ? '<p class="muted">회원·판매·쿠폰 데이터를 Supabase 에서 실시간으로 주고받고 있습니다. 이 기기뿐 아니라 다른 기기에서도 같은 계정으로 이어집니다.</p>'
          : '<p class="muted">지금은 <b>데모 모드</b>입니다. 모든 데이터가 이 브라우저(localStorage)에만 저장되고, 다른 기기와 공유되지 않습니다. ' +
            'Supabase 키를 넣으면 새로고침만으로 실시간 서버 모드로 바뀝니다.</p>') +
        '<ol class="setup-steps">' +
          '<li><b>supabase.com</b> 에서 새 프로젝트를 만듭니다.</li>' +
          '<li>SQL Editor 에 <code>supabase/schema.sql</code> 전체를 붙여넣고 Run 합니다.</li>' +
          '<li>Project Settings → API 의 <b>URL</b> 과 <b>anon public key</b> 를 복사합니다.</li>' +
          '<li><code>assets/config.js</code> 의 <code>SUPABASE_URL</code>, <code>SUPABASE_ANON_KEY</code> 에 붙여넣습니다.</li>' +
          '<li>회원가입 후 SQL Editor 에서 <code>update public.profiles set is_admin = true where email = \'내 이메일\';</code> 를 실행합니다.</li>' +
        '</ol>' +
        '<p class="storage-info">현재 설정 · URL <code>' + (cfg.SUPABASE_URL ? h(cfg.SUPABASE_URL) : '비어 있음') + '</code> · KEY <code>' + (cfg.SUPABASE_ANON_KEY ? '입력됨' : '비어 있음') + '</code></p>' +
        fallbackBoxHTML(cfg) +
        pointUpgradeNoticeHTML(cfg, live);
    }

    var info = $('#storageInfo');
    if (info && Backend.mode === 'local') {
      var bytes = 0;
      try { bytes = new Blob([localStorage.getItem(STATE_KEY) || '']).size; } catch (e) {}
      info.innerHTML = '저장된 판 ' + fmt(state.boards.length) + '개 · 회원 ' + fmt(state.users.length) + '명 · 쿠폰 ' + fmt(state.coupons.length) + '장 · 뽑기 ' +
        fmt(state.draws.length) + '건<br>브라우저 저장소 사용량 약 ' + (bytes / 1024).toFixed(1) + 'KB · 마지막 저장 ' + formatDateTime(state.updatedAt);
    } else if (info && Backend.mode === 'supabase') {
      info.textContent = 'Supabase 서버에 저장 중입니다. 백업(JSON)은 서버 데이터가 아니라 현재 화면 데이터 기준입니다.';
    }
    renderYoutubeSettings();
    renderCsSettings();
  }

  /* ---------- 관리자 동작 ---------- */
  function openGrantModal(userId) {
    var m = (state.adminMembers || []).filter(function (x) { return x.id === userId; })[0];
    if (!m) return;
    ui.grantUserId = userId;
    openModal('<h2 class="modal-title" id="modalTitle">쿠폰(뽑기권) 지급</h2>' +
      '<p class="modal-sub">' + h(m.nickname) + ' · ' + h(m.email || m.phone || '') + ' 님에게 뽑기권을 지급합니다.</p>' +
      '<form data-form="grant" novalidate>' +
        '<label class="field"><span>사용 범위</span>' +
          '<select name="boardId" class="input">' +
            '<option value="">모든 판에서 사용 가능</option>' +
            state.boards.filter(function (b) { return b.status === 'open' || b.status === 'preparing'; })
              .map(function (b) { return '<option value="' + h(b.id) + '">' + h(b.title) + ' 전용</option>'; }).join('') +
          '</select>' +
        '</label>' +
        '<label class="field"><span>지급 수량</span><input name="qty" type="number" min="1" max="100" step="1" value="1" required></label>' +
        '<label class="field"><span>메모 (선택)</span><input name="note" type="text" maxlength="80" placeholder="예: 스마트스토어 11/23 주문 확인"></label>' +
        '<p class="form-error" data-role="grant-error" role="alert"></p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-outline" data-action="close-modal">취소</button>' +
          '<button type="submit" class="btn btn-primary">지급하기</button>' +
        '</div>' +
      '</form>');
  }

  /* ---------- 포인트 지급 / 차감 (v4.4.19) ----------
     관리자 › 회원 관리 › [포인트 지급/차감]
     · 지급(+) / 차감(-) 을 고르고 금액·사유를 넣으면 확인 한 번 뒤 서버에 반영합니다.
     · 잔액보다 많이 차감하는 요청은 앱에서 먼저 막고, 서버 함수(admin_adjust_points)가 다시 확인합니다. */
  var POINTS_QUICK = [1000, 4000, 5000, 10000];

  function openPointsModal(userId) {
    var m = (state.adminMembers || []).filter(function (x) { return String(x.id) === String(userId); })[0];
    if (!m) { toast('대상 회원을 찾을 수 없어요', 'err'); return; }
    ui.points = {
      userId: userId, nickname: m.nickname || '회원', contact: m.email || m.phone || '',
      points: Number(m.points) || 0, mode: 'grant', amount: POINTS_QUICK[0], reason: ''
    };
    renderPointsModal();
  }

  function pointsDelta(p) {
    var amt = Math.max(0, Math.round(Number(p.amount) || 0));
    return p.mode === 'deduct' ? -amt : amt;
  }

  function pointsPreviewHTML(p) {
    var delta = pointsDelta(p);
    var before = Number(p.points) || 0;
    var after = before + delta;
    return '<div class="ship-fee points-fee">' +
      '<span class="ship-fee-row"><em>현재 보유</em><b>' + fmt(before) + 'P</b></span>' +
      '<span class="ship-fee-row"><em>' + (p.mode === 'deduct' ? '차감' : '지급') + '</em><b>' + (delta > 0 ? '+' : '') + fmt(delta) + 'P</b></span>' +
      '<span class="ship-fee-row' + (after < 0 ? ' is-short' : ' is-after') + '"><em>반영 후 잔액</em><b>' + (after < 0 ? '부족' : fmt(after) + 'P') + '</b></span>' +
      (after < 0 ? '<span class="ship-fee-warn">보유 포인트보다 많이 차감할 수 없습니다.</span>' : '') +
    '</div>';
  }

  function renderPointsModal() {
    var p = ui.points;
    if (!p) return;
    var amt = Math.max(0, Math.round(Number(p.amount) || 0));
    openModal('<h2 class="modal-title" id="modalTitle">포인트 지급 / 차감</h2>' +
      '<p class="modal-sub"><b>' + h(p.nickname) + '</b>' + (p.contact ? ' · ' + h(p.contact) : '') +
        ' 님의 굿즈 포인트를 관리자가 직접 지급하거나 차감합니다.</p>' +
      '<form data-form="points" novalidate>' +
        '<div class="points-toggle" role="group" aria-label="지급 또는 차감 선택">' +
          '<button type="button" class="points-mode' + (p.mode === 'deduct' ? '' : ' is-on is-grant') + '" data-action="points-mode" data-mode="grant">＋ 지급</button>' +
          '<button type="button" class="points-mode' + (p.mode === 'deduct' ? ' is-on is-deduct' : '') + '" data-action="points-mode" data-mode="deduct">－ 차감</button>' +
        '</div>' +
        '<label class="field"><span>포인트 (P)</span>' +
          '<input name="amount" type="number" inputmode="numeric" min="1" max="1000000" step="1" value="' + (amt || '') + '" placeholder="예: 5000" required></label>' +
        '<div class="qty-row points-quick">' +
          POINTS_QUICK.map(function (n) {
            return '<button type="button" class="btn ' + (amt === n ? 'btn-dark' : 'btn-outline') + ' btn-sm" data-action="points-quick" data-amount="' + n + '">' + fmt(n) + 'P</button>';
          }).join('') +
        '</div>' +
        '<label class="field points-reason"><span>사유 (회원에게 그대로 보입니다)</span>' +
          '<input name="reason" type="text" maxlength="80" value="' + h(p.reason || '') + '" placeholder="예: 배송비 보상 · 이벤트 지급" required></label>' +
        '<div id="pointsPreview">' + pointsPreviewHTML(p) + '</div>' +
        '<p class="form-error" data-role="points-error" role="alert"></p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-outline" data-action="close-modal">취소</button>' +
          '<button type="submit" class="btn btn-primary">' + (p.mode === 'deduct' ? '차감하기' : '지급하기') + '</button>' +
        '</div>' +
      '</form>');
  }

  /* 모달을 다시 그리지 않고 토글·빠른 금액·미리보기만 갱신 (입력 중인 사유가 지워지지 않게) */
  function refreshPointsForm() {
    var p = ui.points;
    if (!p) return;
    var prev = $('#pointsPreview');
    if (prev) prev.innerHTML = pointsPreviewHTML(p);
    var errBox = $('[data-role="points-error"]');
    if (errBox) errBox.textContent = '';   /* 금액·지급/차감을 바꾸면 이전 안내는 지운다 */
    $$('.points-mode').forEach(function (b) {
      var on = b.getAttribute('data-mode') === p.mode;
      b.classList.toggle('is-on', on);
      b.classList.toggle('is-grant', on && p.mode !== 'deduct');
      b.classList.toggle('is-deduct', on && p.mode === 'deduct');
    });
    var submit = $('form[data-form="points"] button[type="submit"]');
    if (submit) submit.textContent = p.mode === 'deduct' ? '차감하기' : '지급하기';
    var amt = Math.max(0, Math.round(Number(p.amount) || 0));
    $$('[data-action="points-quick"]').forEach(function (b) {
      var n = Number(b.getAttribute('data-amount')) || 0;
      b.classList.toggle('btn-dark', n === amt);
      b.classList.toggle('btn-outline', n !== amt);
    });
  }

  /* ---------- 쿠폰 회수 (미사용 쿠폰 삭제) ---------- */
  function openRevokeModal(userId, presetQty, info) {
    info = info || {};
    var m = (state.adminMembers || []).filter(function (x) { return x.id === userId; })[0];
    var nickname = (m && m.nickname) || info.nickname || '회원';
    var contact = (m && (m.email || m.phone)) || info.email || '';
    ui.revoke = { userId: userId, nickname: nickname, contact: contact, coupons: [], qty: 1 };
    openModal('<h2 class="modal-title" id="modalTitle">쿠폰(뽑기권) 회수</h2>' +
      '<p class="modal-sub">' + h(nickname) + ' 님의 미사용 쿠폰을 불러오는 중이에요…</p>' +
      '<p class="revoke-loading">잠시만 기다려 주세요.</p>', { noAutofocus: true });
    Backend.fetchUserCoupons(userId).then(function (list) {
      if (!ui.revoke || ui.revoke.userId !== userId) return;
      ui.revoke.coupons = list;
      if (!list.length) { renderRevokeEmpty(); return; }
      ui.revoke.qty = Math.max(1, Math.min(list.length, Number(presetQty) || 1));
      renderRevokePicker();
    }).catch(function (e) {
      ui.revoke = null;
      closeModal();
      toast(errMsg(e), 'err');
    });
  }

  function revokeScopeLabel(c) {
    if (c.kind === 'universal' || !c.boardId) return '모든 판';
    var board = getBoard(c.boardId);
    return board ? board.title : '판 전용';
  }

  function revokeItemHTML(c, i, picked) {
    var scope = revokeScopeLabel(c);
    return '<li class="revoke-item' + (picked ? ' is-picked' : '') + '">' +
      '<span class="revoke-no">' + (i + 1) + '</span>' +
      '<span class="revoke-main">' +
        '<b>' + h(c.label || scope) + '</b>' +
        '<span class="muted small">' + h(scope) + ' · ' + formatDate(c.grantedAt) + ' 지급' +
          (c.note ? ' · ' + h(c.note) : '') + '</span>' +
      '</span>' +
      '<span class="revoke-tag">' + (picked ? '회수' : '유지') + '</span>' +
    '</li>';
  }

  function revokeSummaryText(qty, total) {
    if (qty >= total) return '미사용 쿠폰 <b>' + fmt(total) + '장 전체</b>를 회수합니다.';
    return '최근 지급분부터 <b>' + fmt(qty) + '장</b>을 회수하고, 나머지 ' + fmt(total - qty) + '장은 그대로 둡니다.';
  }

  function renderRevokeEmpty() {
    var r = ui.revoke || {};
    openModal('<h2 class="modal-title" id="modalTitle">쿠폰(뽑기권) 회수</h2>' +
      '<p class="modal-sub">' + h(r.nickname || '회원') + ' 님은 지금 회수할 <b>미사용 쿠폰이 없어요</b>.</p>' +
      '<p class="revoke-order">이미 사용했거나 보유하지 않은 쿠폰은 회수 목록에 나오지 않습니다.</p>' +
      '<div class="modal-actions"><button type="button" class="btn btn-outline" data-action="close-modal">닫기</button></div>');
  }

  function renderRevokePicker() {
    var r = ui.revoke;
    if (!r || !r.coupons.length) return;
    var total = r.coupons.length;
    var qty = Math.max(1, Math.min(total, Math.round(Number(r.qty) || 1)));
    r.qty = qty;
    var presets = [1, 2, 3, 5, 10].filter(function (n) { return n < total; });
    var quick = total < 2 ? '' : '<div class="qty-row" style="margin:10px 0 2px">' +
      '<button type="button" class="btn ' + (qty === total ? 'btn-dark' : 'btn-outline') + ' btn-sm" data-action="revoke-preset" data-qty="' + total + '">전체 ' + fmt(total) + '장</button>' +
      presets.map(function (n) {
        return '<button type="button" class="btn ' + (qty === n ? 'btn-dark' : 'btn-outline') + ' btn-sm" data-action="revoke-preset" data-qty="' + n + '">' + n + '장</button>';
      }).join('') + '</div>';
    openModal('<h2 class="modal-title" id="modalTitle">' + h(r.nickname) + ' 님 쿠폰 회수</h2>' +
      '<p class="modal-sub">미사용 쿠폰 <b>' + fmt(total) + '장</b> · 최근에 지급한 쿠폰부터 회수합니다.' +
        (r.contact ? '<br><span class="muted small">' + h(r.contact) + '</span>' : '') + '</p>' +
      '<label class="field" style="max-width:220px"><span>회수 수량 (1 ~ ' + fmt(total) + '장)</span>' +
        '<input id="revokeQty" type="number" min="1" max="' + total + '" step="1" value="' + qty + '" inputmode="numeric"></label>' +
      quick +
      '<p class="revoke-order" id="revokeSummary">' + revokeSummaryText(qty, total) + '</p>' +
      '<ul class="revoke-list">' + r.coupons.map(function (c, i) { return revokeItemHTML(c, i, i < qty); }).join('') + '</ul>' +
      '<p class="revoke-warn">회수한 쿠폰은 즉시 삭제되며 되돌릴 수 없어요. 다음 단계에서 한 번 더 확인합니다.</p>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn btn-outline" data-action="close-modal">취소</button>' +
        '<button type="button" class="btn btn-danger" data-action="revoke-next">미사용 쿠폰 ' + fmt(qty) + '장 회수</button>' +
      '</div>', { noAutofocus: true, resetScroll: true });
  }

  function refreshRevokePicks(value) {
    var r = ui.revoke;
    if (!r || !r.coupons.length) return;
    var total = r.coupons.length;
    var qty = Math.max(1, Math.min(total, Math.round(Number(value) || 1)));
    r.qty = qty;
    var box = $('#revokeQty');
    if (box) {
      var raw = String(value == null ? '' : value).trim();
      if (raw !== '' && (Number(raw) > total || Number(raw) < 1)) box.value = qty;
    }
    $$('.revoke-item').forEach(function (li, i) {
      var picked = i < qty;
      li.classList.toggle('is-picked', picked);
      var tag = li.querySelector('.revoke-tag');
      if (tag) tag.textContent = picked ? '회수' : '유지';
    });
    var sum = $('#revokeSummary');
    if (sum) sum.innerHTML = revokeSummaryText(qty, total);
    var next = $('[data-action="revoke-next"]');
    if (next) next.textContent = '미사용 쿠폰 ' + fmt(qty) + '장 회수';
    $$('[data-action="revoke-preset"]').forEach(function (b) {
      var n = Number(b.getAttribute('data-qty')) || 1;
      b.classList.toggle('btn-dark', n === qty);
      b.classList.toggle('btn-outline', n !== qty);
    });
  }

  function renderRevokeConfirm() {
    var r = ui.revoke;
    if (!r || !r.coupons.length) return;
    var qty = Math.max(1, Math.min(r.coupons.length, Math.round(Number(r.qty) || 1)));
    r.qty = qty;
    var picked = r.coupons.slice(0, qty);
    openModal('<h2 class="modal-title" id="modalTitle">쿠폰 회수 확인</h2>' +
      '<p class="modal-sub">' + h(r.nickname) + ' 님의 미사용 쿠폰 <b>' + fmt(qty) + '장</b>을 삭제합니다.</p>' +
      '<ul class="revoke-list is-confirm">' + picked.map(function (c, i) { return revokeItemHTML(c, i, true); }).join('') + '</ul>' +
      '<p class="revoke-warn">삭제한 쿠폰은 복구할 수 없어요. 다시 지급하려면 [쿠폰 지급]을 사용해 주세요.</p>' +
      '<div class="modal-actions">' +
        '<button type="button" class="btn btn-outline" data-action="revoke-back">← 다시 고르기</button>' +
        '<button type="button" class="btn btn-danger" data-action="revoke-confirm">회수 확정</button>' +
      '</div>', { noAutofocus: true, resetScroll: true });
  }

  function runRevoke() {
    var r = ui.revoke;
    if (!r || !r.coupons.length) return;
    var qty = Math.max(1, Math.min(r.coupons.length, Math.round(Number(r.qty) || 1)));
    var ids = r.coupons.slice(0, qty).map(function (c) { return c.id; });
    var name = r.nickname || '회원';
    var btn = $('[data-action="revoke-confirm"]');
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '회수 중…'; }
    Backend.revokeCoupons(r.userId, ids).then(function (n) {
      ui.revoke = null;
      closeModal();
      renderAdmin();
      if (!n) { toast('회수된 쿠폰이 없어요 — 이미 사용된 쿠폰일 수 있습니다.', 'err'); return; }
      toast(name + '님 미사용 쿠폰 ' + fmt(n) + '장 회수 완료', 'ok');
      if (n < qty) toast('나머지 ' + fmt(qty - n) + '장은 이미 사용되어 회수하지 못했어요.', 'err');
    }).catch(function (e) {
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = '회수 확정'; }
      toast(errMsg(e), 'err');
    });
  }

  /* v4.4.52 — 이미 출고 대기('요청') 중인 배송 건을 찾는다.
     있으면 새 당첨 상품을 그 상자에 합배송할 수 있고, 기본값도 합배송이다. */
  function pendingDelivery() {
    /* 서버에 합배송 연결 함수가 아직 없으면(SQL 전) 기존 방식대로 새 배송만 안내한다 */
    if (Backend.mode === 'supabase' && Backend.mergeProbe === false) return null;
    var list = (state.myDeliveries || []).filter(function (d) {
      return d && d.status !== '출고완료' && d.status !== '취소' && !d.shippedAt;
    });
    if (!list.length) return null;
    list = list.slice().sort(function (a, b) {
      return new Date(b.requestedAt || 0) - new Date(a.requestedAt || 0);
    });
    return list[0];
  }
  /* 한 상자에 담긴 건수 (단건 배송이면 1) */
  function deliveryBoxCount(d) {
    if (!d) return 0;
    return (Array.isArray(d.batchDrawIds) && d.batchDrawIds.length) ? d.batchDrawIds.length : 1;
  }
  function deliveryAddrLine(d) {
    if (!d) return '';
    var pc = String(d.postcode || '').trim();
    var ad = String(d.address || '').trim();
    return (pc ? '[' + pc + '] ' : '') + ad;
  }

  /* ---------------------------------------------------------
     v4.4.52 — 고객 기본 배송지 저장
     읽는 순서: 서버(profiles.ship_*) → 이 기기(localStorage) → 최근 배송 신청 주소
     서버 컬럼(SQL 실행 전)이나 권한이 없어도 이 기기 저장으로 바로 동작한다.
     --------------------------------------------------------- */
  function addrStoreKey() {
    var uid = (me() && me().id) || 'guest';
    return 'kujiking.addr.' + uid;
  }
  function savedAddressLocal() {
    try {
      var raw = localStorage.getItem(addrStoreKey());
      if (!raw) return null;
      var o = JSON.parse(raw);
      if (!o || !String(o.address || '').trim()) return null;
      return {
        recipient: o.recipient || '', phone: o.phone || '', postcode: o.postcode || '',
        address: o.address || '', detail: o.detail || '', memo: o.memo || '',
        updatedAt: o.updatedAt || '', source: 'local'
      };
    } catch (e) { return null; }
  }
  function savedAddressServer() {
    var u = me();
    if (!u || !String(u.shipAddress || '').trim()) return null;
    return {
      recipient: u.shipRecipient || '', phone: u.shipPhone || '', postcode: u.shipPostcode || '',
      address: u.shipAddress || '', detail: u.shipDetail || '', memo: u.shipMemo || '',
      updatedAt: u.shipUpdatedAt || '', source: 'server'
    };
  }
  /* 지금 배송 신청 모달에 채울 기본 주소 (없으면 null → 프로필 닉네임·연락처만) */
  function defaultAddress() {
    var s = savedAddressServer();
    if (s) return s;
    var l = savedAddressLocal();
    if (l) return l;
    var dl = (state.myDeliveries || [])[0];
    if (dl && String(dl.address || '').trim()) {
      return {
        recipient: dl.recipient || '', phone: dl.phone || '', postcode: dl.postcode || '',
        address: dl.address || '', detail: '', memo: dl.memo || '',
        updatedAt: dl.requestedAt || '', source: 'delivery'
      };
    }
    return null;
  }
  /* 기본 배송지 저장 — 이 기기 + (가능하면) 서버 */
  function saveDefaultAddress(info) {
    if (!info) return Promise.resolve({ ok: false });
    var rec = {
      recipient: String(info.recipient || '').trim(),
      phone: String(info.phone || '').trim(),
      postcode: String(info.postcode || '').trim(),
      address: String(info.address || '').trim(),
      detail: String(info.detail || '').trim(),
      memo: String(info.memo || '').trim(),
      updatedAt: nowISO()
    };
    if (!rec.address) return Promise.resolve({ ok: false });
    try { localStorage.setItem(addrStoreKey(), JSON.stringify(rec)); } catch (e) {}
    var u = me();
    if (u) {
      u.shipRecipient = rec.recipient; u.shipPhone = rec.phone; u.shipPostcode = rec.postcode;
      u.shipAddress = rec.address; u.shipDetail = rec.detail; u.shipMemo = rec.memo;
      u.shipUpdatedAt = rec.updatedAt;
    }
    if (Backend.mode === 'local') {
      if (u) { persist(); }
      return Promise.resolve({ ok: true, local: true });
    }
    return Backend.saveShippingAddress(rec).then(function (r) {
      return r || { ok: false, local: true };
    }).catch(function () { return { ok: false, local: true }; });
  }
  /* 기본 배송지 지우기 — 이 기기 + 서버 */
  function clearDefaultAddress() {
    try { localStorage.removeItem(addrStoreKey()); } catch (e) {}
    var u = me();
    if (u) {
      u.shipRecipient = ''; u.shipPhone = ''; u.shipPostcode = '';
      u.shipAddress = ''; u.shipDetail = ''; u.shipMemo = ''; u.shipUpdatedAt = '';
    }
    if (Backend.mode === 'local') {
      if (u) { persist(); }
      return Promise.resolve({ ok: true, local: true });
    }
    return Backend.clearShippingAddress().then(function (r) {
      return r || { ok: false, local: true };
    }).catch(function () { return { ok: false, local: true }; });
  }
  /* 모달 상단 안내 배너 — 합배송(기본) / 새 배송 중 하나를 고른다 */
  function pendingMergeBannerHTML(pd) {
    var box = deliveryBoxCount(pd);
    return '<div class="merge-banner" data-role="merge-banner">' +
      '<p class="merge-banner-head">현재 출고 대기 중인 배송 건이 있어요</p>' +
      '<p class="merge-banner-body">기존 배송지 <b>' + h(deliveryAddrLine(pd)) + '</b>로 <b>합배송</b>해 드릴까요?</p>' +
      '<p class="merge-banner-note">이미 배송 준비 중인 건이 있어 합배송으로 함께 보내드려요. 스마트스토어에서 배송비를 추가로 결제하지 않으셔도 됩니다! (방문수령/직접전달 선택)</p>' +
      '<div class="merge-choice">' +
        '<label class="merge-opt is-on">' +
          '<input type="radio" name="mergeMode" value="merge" checked>' +
          '<span><b>기존 배송 건과 합배송하기</b><em>추가 배송비 0P · 지금 상자(' + fmt(box) + '건)에 함께 담겨요</em></span>' +
        '</label>' +
        '<label class="merge-opt">' +
          '<input type="radio" name="mergeMode" value="separate">' +
          '<span><b>새 배송으로 따로 받기</b><em>택배비 ' + won(DELIVERY_FEE_POINTS) + ' 카드결제 (포인트 사용 가능)</em></span>' +
        '</label>' +
      '</div>' +
    '</div>';
  }
  /* 보관함 상단 안내 — 출고 대기 중인 배송 건이 있을 때 */
  function pendingBoxNoticeHTML(pd) {
    var box = deliveryBoxCount(pd);
    return '<div class="inv-box-notice" data-role="pending-box">' +
      '<p><b>📦 출고 대기 중인 배송이 있어요</b>' +
      '<span>기존 배송지 <em>' + h(deliveryAddrLine(pd)) + '</em>로 <b>' + fmt(box) + '건</b>이 준비 중이에요. 새로 당첨된 상품은 <b>배송 신청</b>을 누를 때 <b>합배송(추가 0P)</b>으로 같은 상자에 담을 수 있어요.</span></p>' +
    '</div>';
  }
  /* 합배송 모드 — 추가 차감 0P 안내 */
  function mergeFeeHTML(pd) {
    var box = deliveryBoxCount(pd);
    var user = me();
    var bal = Number(user && user.points || 0);
    return '<div class="ship-fee is-merge" data-fee="merge">' +
      '<span class="ship-fee-row"><em>합배송 추가 배송비</em><b>0P</b></span>' +
      '<span class="ship-fee-row"><em>기존 출고 대기</em><b>' + fmt(box) + '건</b></span>' +
      '<span class="ship-fee-row"><em>보유 포인트</em><b>' + fmt(bal) + 'P</b></span>' +
      '<span class="ship-fee-note">이미 신청한 배송 1건에 함께 담겨 나가서 추가로 차감되는 포인트가 없어요. 포인트가 부족해도 신청할 수 있습니다.</span>' +
    '</div>';
  }
  /* 받는 사람·연락처·주소 입력 — 기존 배송 건이 있으면 그 값으로 채운다 */
  function deliveryFormFieldsHTML(src) {
    src = src || {};
    return '<label class="field"><span>받는 사람</span><input name="recipient" type="text" maxlength="20" required data-merge-readonly value="' + h(src.recipient || '') + '"></label>' +
      '<label class="field"><span>연락처</span><input name="phone" type="tel" inputmode="numeric" maxlength="20" required data-merge-readonly value="' + h(src.phone || '') + '" placeholder="010-0000-0000"></label>' +
      '<div class="field field-postcode"><span>우편번호 (선택)</span>' +
        '<div class="postcode-row">' +
          '<input name="postcode" type="text" inputmode="numeric" maxlength="6" data-merge-readonly placeholder="예: 05510" autocomplete="postal-code" value="' + h(src.postcode || '') + '">' +
          '<button type="button" class="btn btn-outline btn-sm postcode-btn" data-action="open-postcode" data-merge-lock-btn>🔍 주소 검색</button>' +
        '</div>' +
      '</div>' +
      '<label class="field"><span>주소</span><input name="address" type="text" maxlength="120" required data-merge-readonly placeholder="🔍 주소 검색을 누르거나 직접 입력" autocomplete="street-address" value="' + h(src.address || '') + '"></label>' +
      '<label class="field"><span>상세 주소 (선택)</span><input name="detail" type="text" maxlength="60" placeholder="예: 101동 1004호" autocomplete="address-line2" value="' + h(src.detail || '') + '"></label>' +
      '<label class="field"><span>배송 요청사항 (선택)</span><input name="memo" type="text" maxlength="80" data-merge-readonly placeholder="예: 문 앞에 놓아주세요" value="' + h(src.memo || '') + '"></label>' +
      deliveryConsentHTML();
  }
  /* v4.6.26 — 배송 신청 시 택배사 개인정보 제3자 제공 동의(필수)
     개인정보보호법 제17조 · 전자상거래법 제13조 제2항. 서버로 보내기 전 화면에서 막는다. */
  function deliveryConsentHTML() {
    return '<label class="addr-save-check delivery-consent" data-role="consent-label">' +
        '<input type="checkbox" name="privacyConsent" data-role="delivery-consent">' +
        '<span><b>[필수]</b> 배송을 위한 개인정보 제3자 제공에 동의합니다' +
          '<em class="consent-detail">제공받는 자: 배송을 담당하는 택배사 · 제공 항목: 받는 사람 이름·연락처·주소 · 목적: 상품 배송 및 배송 조회 · 보유: 배송 완료 시까지</em>' +
        '</span>' +
      '</label>';
  }
  function deliveryConsentOk(form) {
    var el = form ? form.querySelector('input[name="privacyConsent"]') : null;
    return !!(el && el.checked);
  }
  function markDeliveryConsentMissing(form) {
    var lab = form ? form.querySelector('[data-role="consent-label"]') : null;
    if (lab && lab.classList) lab.classList.add('is-missing');
    var cb = form ? form.querySelector('input[name="privacyConsent"]') : null;
    if (cb && cb.focus) { try { cb.focus(); } catch (e) {} }
  }
  /* 지금 고른 방식(합배송 / 새 배송)에 맞춰 차감 안내·입력칸·버튼 문구를 바꾼다 */
  function mergeModeOn(form) {
    var r = form ? form.querySelector('input[name="mergeMode"]:checked') : null;
    return !!(r && r.value === 'merge');
  }
  function syncMergeMode(form) {
    if (!form) return;
    var on = mergeModeOn(form);
    $$('[data-fee]', form).forEach(function (el) {
      el.hidden = (el.getAttribute('data-fee') === 'merge') ? !on : on;
    });
    $$('[data-merge-readonly]', form).forEach(function (el) {
      el.readOnly = on;
      if (el.classList) el.classList.toggle('is-locked', on);
    });
    $$('[data-merge-lock-btn]', form).forEach(function (el) {
      el.disabled = on;
      if (el.classList) el.classList.toggle('is-locked', on);
    });
    $$('.merge-opt', form).forEach(function (el) {
      var r = el.querySelector('input[name="mergeMode"]');
      if (el.classList) el.classList.toggle('is-on', !!(r && r.checked));
    });
    var note = $('[data-role="merge-note"]', form);
    if (note) note.hidden = !on;
    var btn = form.querySelector('button[type="submit"]');
    if (btn) {
      var newLabel = btn.getAttribute('data-new-label') || '배송 신청';
      btn.textContent = on ? '기존 배송에 합배송 · 0P' : newLabel;
      var stillShort = !on && btn.getAttribute('data-short') === '1';
      btn.disabled = stillShort;
      btn.setAttribute('aria-disabled', stillShort ? 'true' : 'false');
    }
    var err = form.querySelector('[data-role="delivery-error"]');
    if (err) err.textContent = '';
  }

  function openDeliveryModal(drawId) {
    var d = (state.myDraws || []).filter(function (x) { return x.id === drawId; })[0];
    if (!d) return;
    var user = me();
    var fee = DELIVERY_FEE_POINTS;
    var bal = Number(user && user.points || 0);
    /* v4.5.0 — 기본은 택배비 4,000원 카드결제, '보유 포인트 사용' 체크 시 포인트로 차감 */
    /* v4.4.52 — 이미 출고 대기 중인 배송 건이 있으면 그 상자에 합배송(기본).
       없으면 저장된 기본 배송지(또는 직전 배송 주소)를 채운다. */
    var pd = pendingDelivery();
    var saved = pd ? null : defaultAddress();
    var src = pd ? {
      recipient: pd.recipient || '', phone: pd.phone || '', postcode: pd.postcode || '',
      address: pd.address || '', memo: pd.memo || '', detail: ''
    } : (saved ? {
      recipient: saved.recipient || (user ? user.nickname : ''),
      phone: saved.phone || (user ? user.phone : ''),
      postcode: saved.postcode || '', address: saved.address || '',
      detail: saved.detail || '', memo: saved.memo || ''
    } : {
      recipient: user ? user.nickname : '', phone: user ? user.phone : '',
      postcode: '', address: '', detail: '', memo: ''
    });
    var newLabel = '배송 신청 · 카드 ' + won(fee);
    openModal('<h2 class="modal-title" id="modalTitle">배송 신청</h2>' +
      '<p class="modal-sub">' + (String(d.grade || '').toUpperCase() === 'LAST' ? '🏆 ' : '') + h(d.tierLabel || '당첨 상품') + ' · ' + drawNoLabel(d) + '</p>' +
      '<form data-form="delivery" novalidate data-id="' + h(d.id) + '" data-merge-id="' + h(pd ? pd.id : '') + '">' +
        (pd ? pendingMergeBannerHTML(pd) : '') +
        (pd ? mergeFeeHTML(pd) : '') +
        '<div data-fee="new"' + (pd ? ' hidden' : '') + '>' + deliveryPayHTML(bal) + '</div>' +
        deliveryFormFieldsHTML(src) +
        (saved ? '<p class="addr-saved-note" data-role="saved-note">📍 저장된 배송지를 불러왔어요. <button type="button" class="addr-new-btn" data-action="addr-new">다른 주소로 입력</button></p>' : '') +
        '<p class="merge-note" data-role="merge-note"' + (pd ? '' : ' hidden') + '>기존 배송지 정보가 채워져 있어요. 합배송은 이 주소로 나가고, 주소를 바꾸려면 <b>새 배송으로 따로 받기</b>를 골라 주세요.</p>' +
        '<label class="addr-save-check"><input type="checkbox" name="saveAddr" checked><span>이 배송지를 기본 배송지로 저장</span></label>' +
        '<div data-fee="new"' + (pd ? ' hidden' : '') + '>' + shipNoticeBoxHTML('ship-note-modal') + '</div>' +
        '<p class="form-error" data-role="delivery-error" role="alert"></p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-outline" data-action="close-modal">취소</button>' +
          '<button type="submit" class="btn btn-primary" data-new-label="' + h(newLabel) + '" data-short="0">' + h(pd ? '기존 배송에 합배송 · 0P' : newLabel) + '</button>' +
        '</div>' +
      '</form>');
    syncMergeMode($('form[data-form="delivery"]'));
    syncDeliveryPay($('form[data-form="delivery"]'));
  }

  /* v4.4.21 — 합배송 신청 모달
     ① 고른 상품 목록과 건수 ② 차감 포인트는 건수와 상관없이 4,000P 1회
     ③ 받는 사람·연락처·주소는 한 번만 입력해 제출한다.
     v4.4.52 — 이미 출고 대기 중인 배송 건이 있으면 그 상자에 담는 것이 기본(추가 0P) */
  function openBatchDeliveryModal(ids) {
    var mine = {};
    (state.myDraws || []).forEach(function (d) { mine[d.id] = d; });
    var picks = (ids || []).map(function (id) { return mine[id]; }).filter(function (d) {
      return d && d.itemStatus === '보관중';
    });
    if (!picks.length) { toast('합배송으로 보낼 상품을 먼저 선택해 주세요.', 'err'); return; }
    if (picks.length > DELIVERY_BATCH_MAX) picks = picks.slice(0, DELIVERY_BATCH_MAX);

    var user = me();
    var fee = DELIVERY_FEE_POINTS;
    var bal = Number(user && user.points || 0);
    var pickIds = picks.map(function (d) { return d.id; });
    var firstLabel = picks[0].tierLabel || '당첨 상품';
    var sub = picks.length > 1
      ? fmt(picks.length) + '건 · ' + h(firstLabel) + ' 외 ' + fmt(picks.length - 1) + '건'
      : '1건 · ' + h(firstLabel);
    /* v4.4.52 — 이미 출고 대기 중인 배송 건이 있으면 그 상자에 담는 것이 기본(추가 0P) */
    var pd = pendingDelivery();
    var saved = pd ? null : defaultAddress();
    var src = pd ? {
      recipient: pd.recipient || '', phone: pd.phone || '', postcode: pd.postcode || '',
      address: pd.address || '', memo: pd.memo || '', detail: ''
    } : (saved ? {
      recipient: saved.recipient || (user ? user.nickname : ''),
      phone: saved.phone || (user ? user.phone : ''),
      postcode: saved.postcode || '', address: saved.address || '',
      detail: saved.detail || '', memo: saved.memo || ''
    } : {
      recipient: user ? user.nickname : '', phone: user ? user.phone : '',
      postcode: '', address: '', detail: '', memo: ''
    });
    var newLabel = '배송 신청 · 카드 ' + won(fee);

    openModal('<h2 class="modal-title" id="modalTitle">합배송 신청</h2>' +
      '<p class="modal-sub">' + sub + '</p>' +
      '<ul class="batch-list">' + picks.map(function (d) {
        var board = getBoard(d.boardId);
        var isLastOne = String(d.grade || '').toUpperCase() === 'LAST' || !!d.lastOne;
        return '<li>' +
          '<span class="grade-badge sm' + (isLastOne ? ' grade-last' : '') + '" style="background:' + gradeColor(d.grade) + '">' + h(isLastOne ? 'LAST' : gradeLetter(d.grade)) + '</span>' +
          '<span class="batch-item"><b>' + h(d.tierLabel || '당첨 상품') + '</b>' +
            '<em>' + h(board ? board.category + ' · ' + board.title : '삭제된 판') + '</em></span>' +
        '</li>';
      }).join('') + '</ul>' +
      '<form data-form="batch-delivery" novalidate data-ids="' + h(pickIds.join(',')) + '" data-merge-id="' + h(pd ? pd.id : '') + '">' +
        (pd ? pendingMergeBannerHTML(pd) : '') +
        (pd ? mergeFeeHTML(pd) : '') +
        '<div data-fee="new"' + (pd ? ' hidden' : '') + '>' + deliveryPayHTML(bal) + '</div>' +
        deliveryFormFieldsHTML(src) +
        (saved ? '<p class="addr-saved-note" data-role="saved-note">📍 저장된 배송지를 불러왔어요. <button type="button" class="addr-new-btn" data-action="addr-new">다른 주소로 입력</button></p>' : '') +
        '<p class="merge-note" data-role="merge-note"' + (pd ? '' : ' hidden') + '>기존 배송지 정보가 채워져 있어요. 합배송은 이 주소로 나가고, 주소를 바꾸려면 <b>새 배송으로 따로 받기</b>를 골라 주세요.</p>' +
        '<label class="addr-save-check"><input type="checkbox" name="saveAddr" checked><span>이 배송지를 기본 배송지로 저장</span></label>' +
        '<div data-fee="new"' + (pd ? ' hidden' : '') + '>' + shipNoticeBoxHTML('ship-note-modal') + '</div>' +
        '<p class="form-error" data-role="delivery-error" role="alert"></p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-outline" data-action="close-modal">취소</button>' +
          '<button type="submit" class="btn btn-primary" data-new-label="' + h(newLabel) + '" data-short="0">' + h(pd ? '기존 배송에 합배송 · 0P' : newLabel) + '</button>' +
        '</div>' +
      '</form>');
    syncMergeMode($('form[data-form="batch-delivery"]'));
    syncDeliveryPay($('form[data-form="batch-delivery"]'));
  }

  /* =========================================================
     13-0. 사진 올리기 · 1kuji 자동 채우기 (관리자 판 편집 도우미)
     ========================================================= */
  var IMG_BUCKET = 'board-images';
  var IMG_MAX_SIDE = 1200;
  var IMG_QUALITY = 0.88;
  var IMG_MAX_BYTES = 12 * 1024 * 1024;

  function boardFormOf(el) {
    return (el && el.closest) ? el.closest('form[data-form="board-form"], form[data-form="goods-form"]') : null;
  }

  function uploadTarget(form, key, el) {
    if (!form) return null;
    if (key === 'cover') return form.querySelector('input[name="cover"]');
    if (key === 'lastone') return form.querySelector('input[name="lastOneImage"]');
    if (key === 'lineup') return form.querySelector('input[name="manualImage"]');
    if (key === 'goods') return form.querySelector('input[name="image"]');
    if (key === 'tier') {
      var row = (el && el.closest) ? el.closest('.tier-row') : null;
      return row ? row.querySelector('input[name="image"]') : null;
    }
    return null;
  }

  function loadImageFromBlob(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('이미지를 읽을 수 없어요')); };
      img.src = url;
    });
  }

  /* 긴 변 1200px · JPEG 0.88 로 줄인다 (아이폰 원본은 3~5MB라 그대로 올리면 느리고 무겁다) */
  function shrinkImage(blob, maxSide, quality) {
    return loadImageFromBlob(blob).then(function (img) {
      var w = img.naturalWidth || img.width;
      var hh = img.naturalHeight || img.height;
      if (!w || !hh) throw new Error('이미지를 읽을 수 없어요');
      var scale = Math.min(1, (maxSide || IMG_MAX_SIDE) / Math.max(w, hh));
      var tw = Math.max(1, Math.round(w * scale));
      var th = Math.max(1, Math.round(hh * scale));
      var canvas = document.createElement('canvas');
      canvas.width = tw;
      canvas.height = th;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);
      return new Promise(function (resolve, reject) {
        canvas.toBlob(function (out) {
          if (out) resolve(out);
          else reject(new Error('사진을 변환할 수 없어요'));
        }, 'image/jpeg', quality || IMG_QUALITY);
      });
    });
  }

  function isBucketMissing(err) {
    var m = String((err && (err.message || err.error_description)) || err || '');
    return /bucket/i.test(m) && /not\s*found|not\s*exist|no\s*such/i.test(m);
  }

  function uploadImageBlob(blob, folder) {
    var sb = Backend.sb;
    if (Backend.mode !== 'supabase' || !sb || !sb.storage) return Promise.reject(new Error('no-supabase'));
    var name = (folder || 'boards') + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
    return sb.storage.from(IMG_BUCKET)
      .upload(name, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '31536000' })
      .then(function (res) {
        if (res.error) throw res.error;
        var pub = sb.storage.from(IMG_BUCKET).getPublicUrl(name);
        if (!pub || !pub.data || !pub.data.publicUrl) throw new Error('사진 주소를 만들지 못했어요');
        return pub.data.publicUrl;
      });
  }

  function imageErrorToast(err) {
    if (err && err.message === 'no-supabase') { toast('사진 올리기는 서버 연결에서만 됩니다. 주소를 직접 입력해 주세요.', 'err'); return; }
    if (isBucketMissing(err)) { toast('SQL을 먼저 실행해 주세요 (board-images 버킷 필요)', 'err'); return; }
    var m = String((err && err.message) || err || '');
    if (/row-level security|policy|permission|not authorized|403/i.test(m)) { toast('사진 저장 권한이 없어요. 관리자 로그인을 확인해 주세요', 'err'); return; }
    toast('사진을 올리지 못했어요. ' + errMsg(err), 'err');
  }

  /* 입력칸에 들어 있는 주소로 미리보기를 다시 그린다 */
  function refreshBoardImages(form) {
    if (!form) return;
    updateCoverPreview(form);
    [['lastOneImage', 'lastOnePreview'], ['manualImage', 'lineupPreview']].forEach(function (pair) {
      var input = form.querySelector('input[name="' + pair[0] + '"]');
      var box = form.querySelector('#' + pair[1]);
      if (!input || !box) return;
      var img = box.querySelector('img');
      var v = input.value.trim();
      box.hidden = !v;
      if (img) { if (v) img.src = v; else img.removeAttribute('src'); }
    });
    $$('input[name="image"]', form).forEach(function (input) {
      var row = input.closest('.tier-row');
      var prev = row ? row.querySelector('[data-role="tier-thumb"]') : null;
      if (!prev) return;
      var v = input.value.trim();
      prev.innerHTML = v ? '<img src="' + h(v) + '" alt="">' : '';
    });
  }

  function handleUploadFile(el) {
    var file = el.files && el.files[0];
    el.value = '';
    if (!file) return;
    if (!/^image\//.test(file.type || '')) { toast('사진 파일만 올릴 수 있어요', 'err'); return; }
    if (file.size > IMG_MAX_BYTES) { toast('사진이 너무 커요 (12MB 이하로 골라주세요)', 'err'); return; }
    var form = boardFormOf(el);
    var key = el.getAttribute('data-upload');
    var target = uploadTarget(form, key, el);
    if (!target) return;
    var wrap = el.closest('.upload-wrap') || el.closest('.cover-row') || el.closest('.field');
    var btn = wrap ? wrap.querySelector('.upload-btn') : null;
    var label = btn ? btn.textContent : '';
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '올리는 중…'; }
    shrinkImage(file).then(function (blob) { return uploadImageBlob(blob, key === 'goods' ? 'goods' : 'boards'); }).then(function (url) {
      target.value = url;
      if (form && form.getAttribute('data-form') === 'goods-form') refreshGoodsImage(form);
      else refreshBoardImages(form);
      toast('사진을 올렸어요', 'ok');
    }).catch(imageErrorToast).then(function () {
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = label || '📷 올리기'; }
    });
  }

  /* ---------- 1kuji.com 링크로 판 자동 채우기 ----------
     브라우저에서 1kuji.com 을 직접 부를 수 없어(CORS) 공개 프록시를 차례로 시도한다.
     · r.jina.ai — x-respond-with: html 로 원본 HTML 을 받는다 (CORS 허용 확인)
     · allorigins / codetabs / cors.lol — 예비 (막힐 때가 있어 순서대로) */
  var KUJI_PROXY = [
    { make: function (u) { return 'https://r.jina.ai/' + u; }, headers: { 'x-respond-with': 'html' } },
    { make: function (u) { return 'https://api.allorigins.win/raw?url=' + encodeURIComponent(u); } },
    { make: function (u) { return 'https://api.codetabs.com/v1/proxy?quest=' + encodeURIComponent(u); } },
    { make: function (u) { return 'https://api.cors.lol/?url=' + encodeURIComponent(u); } }
  ];

  function fetchWithTimeout(url, ms, headers) {
    return new Promise(function (resolve, reject) {
      var ctl = (typeof AbortController === 'function') ? new AbortController() : null;
      var timer = setTimeout(function () {
        if (ctl) { try { ctl.abort(); } catch (e) { /* 무시 */ } }
        reject(new Error('시간 초과'));
      }, ms || 14000);
      fetch(url, { credentials: 'omit', cache: 'no-store', headers: headers || {}, signal: ctl ? ctl.signal : undefined })
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.text();
        })
        .then(function (t) { clearTimeout(timer); resolve(t); }, function (e) { clearTimeout(timer); reject(e); });
    });
  }

  function fetchKujiHtml(target) {
    var i = 0;
    function attempt() {
      if (i >= KUJI_PROXY.length) return Promise.reject(new Error('proxy'));
      var proxy = KUJI_PROXY[i++];
      return fetchWithTimeout(proxy.make(target), 16000, proxy.headers).then(function (txt) {
        /* 공식 사이트 점검 공지 — 다른 프록시를 더 돌려도 같으므로 바로 알린다 */
        if (/メンテナンス|maintenance/i.test(txt) && !/itemCol|aboutCol/i.test(txt)) {
          var mErr = new Error('maintenance');
          mErr.fatal = true;
          throw mErr;
        }
        if (!txt || txt.length < 500 || !/itemCol|aboutCol|1kuji/i.test(txt)) throw new Error('empty');
        return txt;
      }).catch(function (err) {
        if (err && err.fatal) throw err;
        return attempt();
      });
    }
    return attempt();
  }

  /* Supabase 서버(pg_net)가 대신 받아오는 길 — CORS·프록시 상태와 무관해서 가장 믿을 만하다.
     SQL 의 admin_fetch_url() 이 없으면 조용히 포기하고 공개 프록시로 넘어간다. */
  function fetchKujiHtmlFromServer(target) {
    if (Backend.mode !== 'supabase' || !Backend.sb) return Promise.resolve('');
    return withTimeout(Backend.sb.rpc('admin_fetch_url', { p_url: target }), 14000, 'timeout')
      .then(function (res) {
        if (res && !res.error && typeof res.data === 'string' && res.data.length > 200 &&
            /itemCol|aboutCol|メンテナンス|maintenance/i.test(res.data)) return res.data;
        return '';
      })
      .catch(function () { return ''; });
  }

  function absImageUrl(u, base) {
    var v = String(u || '').trim();
    if (!v) return '';
    if (v.indexOf('//') === 0) return 'https:' + v;
    if (v.charAt(0) === '/') return 'https://1kuji.com' + v;
    if (!/^https?:/i.test(v)) {
      try { return new URL(v, base || 'https://1kuji.com/').href; } catch (e) { return v; }
    }
    return v;
  }

  function parseKujiHtml(html, baseUrl) {
    var doc = new DOMParser().parseFromString(html, 'text/html');
    function tx(el) { return el ? String(el.textContent || '').replace(/\s+/g, ' ').trim() : ''; }
    function meta(sel) { var m = doc.querySelector(sel); return m ? (m.getAttribute('content') || '') : ''; }

    var title = tx(doc.querySelector('#aboutCol h2')) || tx(doc.querySelector('.aboutCol h2')) ||
      meta('meta[property="og:title"]') || tx(doc.querySelector('title'));
    title = title.replace(/｜.*$/, '').replace(/^一番くじ\s*/, '').trim();

    var coverEl = doc.querySelector('.mvCol img') || doc.querySelector('section.mvCol img') || doc.querySelector('.mainVisual img');
    var cover = absImageUrl(coverEl && (coverEl.getAttribute('src') || coverEl.getAttribute('data-src')), baseUrl);

    var about = doc.querySelector('#aboutCol .detail') || doc.querySelector('.aboutCol .detail');
    var aboutText = about ? String(about.textContent || '') : '';
    var priceHit = /1回\s*([0-9,]+)\s*円/.exec(aboutText);
    var price = priceHit ? priceHit[1].replace(/,/g, '') : '';
    var dateHit = /(\d{4})年\s*(\d{1,2})月\s*(\d{1,2})日/.exec(aboutText);
    var release = dateHit
      ? (dateHit[1] + '.' + ('0' + dateHit[2]).slice(-2) + '.' + ('0' + dateHit[3]).slice(-2))
      : '';

    var items = $$('.itemColList', doc).map(function (box) {
      var name = tx(box.querySelector('.itemColDetailHead h4.name')) || tx(box.querySelector('h4.name'));
      var imgEl = box.querySelector('.itemColGallery ul.slider-item img') || box.querySelector('.itemColGallery img');
      var img = absImageUrl(imgEl && (imgEl.getAttribute('src') || imgEl.getAttribute('data-src')), baseUrl);
      var data = $$('ul.data li', box).map(tx).filter(Boolean);
      var desc = tx(box.querySelector('p.detail'));
      var gradeHit = /^([A-Z])賞/.exec(name);
      var isLast = /ラストワン/.test(name);
      var label = name.replace(/^ラストワン賞\s*/, '').replace(/^[A-Z]賞\s*/, '').trim();
      return { name: name, grade: gradeHit ? gradeHit[1] : '', isLast: isLast, label: label, image: img, data: data, desc: desc };
    }).filter(function (it) { return it.name; });

    return {
      title: title,
      cover: cover,
      price: price,
      release: release,
      items: items,
      tiers: items.filter(function (it) { return it.grade && !it.isLast; }),
      lastOne: items.filter(function (it) { return it.isLast; })[0] || null
    };
  }

  var KUJI_CATEGORY_HINTS = [
    ['원피스', /ワンピース|ONE\s*PIECE/i],
    ['귀멸의 칼날', /鬼滅|キメツ/i],
    ['주술회전', /呪術|ジュジュツ/i],
    ['나의 히어로 아카데미아', /ヒロアカ|僕のヒーローアカデミア/i],
    ['치이카와', /ちいかわ|チイカワ/i],
    ['드래곤볼', /ドラゴンボール|DRAGON\s*BALL/i],
    ['헌터×헌터', /HUNTER|ハンター/i],
    ['죠죠의 기묘한 모험', /ジョジョ|JOJO/i],
    ['약사의 혼잣말', /薬屋|薬師/i],
    ['산리오', /サンリオ|SANRIO/i]
  ];
  function guessKujiCategory(text) {
    var s = String(text || '');
    for (var i = 0; i < KUJI_CATEGORY_HINTS.length; i++) {
      if (KUJI_CATEGORY_HINTS[i][1].test(s)) return KUJI_CATEGORY_HINTS[i][0];
    }
    return '';
  }

  function setKujiStatus(text, bad) {
    var el = $('#kujiStatus');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-bad', !!bad);
  }

  function kujiSizeOf(it) {
    var data = it.data || [];
    for (var i = 0; i < data.length; i++) {
      var mm = /サイズ[:：]\s*(.+)$/.exec(String(data[i]));
      if (mm) return mm[1].trim();
    }
    return '';
  }
  function kujiItemSummary(it) {
    var size = kujiSizeOf(it);
    return (it.label + (size ? ' (' + size + ')' : '')).trim();
  }

  /* 파싱 결과를 폼에 채운다 — 실물 등급은 각 1장, 전체 장수는 등급 수×20장, 나머지는 P상 */
  function applyKujiToForm(form, parsed) {
    if (!form) return;
    var cat = guessKujiCategory(parsed.title + ' ' + parsed.items.map(function (i) { return i.label; }).join(' '));
    var titleEl = form.querySelector('input[name="title"]');
    if (titleEl && parsed.title) {
      var nice = cat ? ('[' + cat + '] ' + parsed.title) : parsed.title;
      titleEl.value = nice.slice(0, 60);
    }

    var catEl = form.querySelector('select[name="category"]');
    if (catEl && cat) catEl.value = cat;

    var priceEl = form.querySelector('input[name="price"]');
    if (priceEl) priceEl.value = 12000;
    var importPrice = Number(fieldValue(form, 'price') || 0);

    if (parsed.cover) {
      var coverEl = form.querySelector('input[name="cover"]');
      if (coverEl) coverEl.value = parsed.cover;
      var preset = form.querySelector('[data-role="cover-preset"]');
      if (preset) preset.value = '';
    }

    if (parsed.lastOne) {
      var lo = parsed.lastOne;
      var loLabel = form.querySelector('input[name="lastOneLabel"]');
      if (loLabel) loLabel.value = ('라스트원상 · ' + lo.label).slice(0, 60);
      var loImg = form.querySelector('input[name="lastOneImage"]');
      if (loImg) loImg.value = lo.image || '';
      var loDesc = form.querySelector('input[name="lastOneDesc"]');
      if (loDesc) loDesc.value = (kujiSizeOf(lo) || lo.desc || '').slice(0, 60);
    }

    var real = parsed.tiers.slice(0, GRADES.length); /* GRADES = 실물 등급 풀(A~Z·AA~, P 제외) */
    var total = Math.min(MAX_TICKETS, Math.max(real.length, real.length * 20));
    var tiers = real.map(function (it) {
      var size = kujiSizeOf(it);
      var descText = size || (it.data || []).map(function (d) { return String(d).replace(/^■/, ''); }).join(' · ');
      return {
        grade: it.grade,
        label: String(it.label || '').slice(0, 40),
        count: 1,
        points: 0,
        image: it.image,
        desc: String(descText || it.desc || '').slice(0, 60)
      };
    });
    var pCount = total - real.length;
    if (pCount > 0) {
      var importReward = pointRewardOf({ price: importPrice });
      tiers.push({ grade: 'P', label: pointLabelFor(importReward), count: pCount, points: importReward, pointOnly: true });
    }

    var ticketsEl = form.querySelector('input[name="tickets"]');
    if (ticketsEl) ticketsEl.value = total;
    var rows = form.querySelector('#tierRows');
    if (rows) rows.innerHTML = tierRowsHTML(tiers);

    var specs = [{ k: '제조사', v: '반다이 스피리츠 (BANDAI SPIRITS)' }];
    if (parsed.price) specs.push({ k: '일본 가격', v: '1회 ' + parsed.price + '엔' });
    specs.push({ k: '등급', v: real.map(function (t) { return t.grade; }).join('·') + '상 ' + real.length + '종 + 라스트원' });
    var specEl = form.querySelector('textarea[name="manualSpecs"]');
    if (specEl) specEl.value = specs.map(function (s) { return s.k + ': ' + s.v; }).join('\n');

    var lineupEl = form.querySelector('textarea[name="manualLineup"]');
    if (lineupEl) {
      lineupEl.value = parsed.items.slice(0, 20).map(function (it) {
        return (it.isLast ? '라스트원상 ' : it.grade + '상 ') + kujiItemSummary(it);
      }).join('\n');
    }

    refreshBoardImages(form);
    updateTierSummary();
  }

  async function kujiImportFlow() {
    var form = $('form[data-form="board-form"]');
    var input = $('#kujiSrc');
    if (!form || !input) return;
    var raw = String(input.value || '').trim();
    if (!raw) { setKujiStatus('1kuji.com 상품 주소를 붙여넣어 주세요.', 1); return; }
    var target = /^https?:\/\//i.test(raw) ? raw : 'https://' + raw.replace(/^\/+/, '');
    var host = '';
    try { host = new URL(target).hostname.toLowerCase(); } catch (e) { host = ''; }
    if (!/(^|\.)1kuji\.com$/.test(host)) {
      setKujiStatus('1kuji.com 상품 주소만 불러올 수 있어요. 예: https://1kuji.com/products/chiikawa4', 1);
      return;
    }
    input.value = target;
    var btn = $('[data-action="kuji-import"]');
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '불러오는 중…'; }
    setKujiStatus('공식 페이지를 불러오는 중이에요…');
    try {
      var html = await fetchKujiHtmlFromServer(target);
      if (!html) html = await fetchKujiHtml(target);
      if (/メンテナンス|maintenance/i.test(html) && !/itemCol|aboutCol/i.test(html)) throw new Error('maintenance');
      var parsed = parseKujiHtml(html, target);
      if (!parsed.tiers.length) throw new Error('no-tiers');
      applyKujiToForm(form, parsed);
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = '불러오기'; }
      setKujiStatus('등급 ' + parsed.tiers.length + '종 + 라스트원을 채웠어요. 사진은 1kuji 공식 이미지 주소로 연결됩니다. 내용을 확인하고 저장을 눌러주세요.');
    } catch (e) {
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = '불러오기'; }
      if (e && e.message === 'maintenance') {
        setKujiStatus('1kuji.com이 지금 점검 중이에요. 점검이 끝난 뒤 다시 시도하거나, 아래 칸을 직접 채워 주세요.', 1);
        return;
      }
      setKujiStatus('불러오지 못했어요. 1kuji.com이 점검 중이거나 주소가 달라졌을 수 있어요. 잠시 후 다시 시도하거나 직접 입력해 주세요.', 1);
    }
  }

  /* ---------- 판 편집 ---------- */
  /* locked: 이미 1장 이상 팔린 판 — 장수·등급(번호 구성)은 잠근다. */
  function tierRowsHTML(tiers, locked) {
    return tiers.map(function (t) {
      return '<div class="tier-row">' +
        '<div class="tier-main">' +
          '<select name="grade"' + (locked ? ' disabled' : '') + '>' + tierGradeOptions(t.grade).map(function (g) {
            return '<option value="' + g + '"' + (g === t.grade ? ' selected' : '') + '>' + (g === 'P' ? 'P상 (포인트)' : g + '상') + '</option>';
          }).join('') + '</select>' +
          '<input name="label" type="text" maxlength="40" value="' + h(t.label || '') + '" placeholder="상품명">' +
          '<input name="count" type="number" min="0" step="1" value="' + Number(t.count || 0) + '"' + (locked ? ' readonly' : '') + '>' +
          '<input name="points" type="number" min="0" step="10" value="' + Number(t.points || 0) + '"' + (locked ? ' readonly' : '') + '>' +
          '<label class="tier-point-only" title="이 등급은 실물 대신 포인트로 지급"><input type="checkbox" name="pointOnly"' + (t.pointOnly ? ' checked' : '') + (locked ? ' disabled' : '') + '><span>P상</span></label>' +
          (locked ? '' : '<button type="button" class="tier-del" data-action="tier-remove" aria-label="등급 삭제">✕</button>') +
        '</div>' +
        '<div class="tier-extra">' +
          '<span class="tier-thumb-prev" data-role="tier-thumb">' +
            (t.image ? '<img src="' + h(coverSrc(t.image)) + '" alt="">' : '') +
          '</span>' +
          '<div class="upload-wrap">' +
            '<input name="image" type="text" value="' + h(t.image || '') + '" placeholder="사진 올리기 또는 주소 입력" data-role="tier-image">' +
            '<button type="button" class="btn btn-outline btn-sm upload-btn" data-action="pick-image" data-upload="tier">📷 올리기</button>' +
            '<input type="file" accept="image/*" class="upload-file" data-upload="tier" hidden>' +
          '</div>' +
          '<input name="desc" type="text" maxlength="60" value="' + h(t.desc || '') + '" placeholder="상품 설명 (약 20cm · MASTERLISE 피규어)">' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function updateCoverPreview(form) {
    var box = form.querySelector('#coverPreview');
    if (!box) return;
    var input = form.querySelector('input[name="cover"]');
    var img = box.querySelector('img');
    var v = input ? input.value.trim() : '';
    if (!v) { box.hidden = true; if (img) img.removeAttribute('src'); return; }
    box.hidden = false;
    if (img) img.src = v;
  }

  function openBoardEditor(boardId, opts) {
    opts = opts || {};
    var editing = boardId ? getBoard(boardId) : null;
    var board = editing;
    if (!board && opts.duplicate) {
      try { board = JSON.parse(JSON.stringify(opts.duplicate)); } catch (e) { board = Object.assign({}, opts.duplicate); }
      board.id = null;
      board.seed = '';
      board.seedHash = '';
      board.status = 'open';
      board.opens = [];
      board.lastOneWinnerId = '';
      board.lastOneWinnerName = '';
      board.lastOneWonAt = '';
      board.title = (String(board.title || '') + ' 복사').slice(0, 60);
    }
    var dupMode = !!board && !editing;
    /* 아직 1장도 안 팔린 판(sold === 0)만 장수·등급 수정을 연다. */
    var soldCount = editing ? openedCount(editing) : 0;
    var lockStructure = !!editing && soldCount > 0;
    ui.editingBoardId = editing ? editing.id : null;
    var defaultPrice = 12000;
    var defaultReward = pointRewardOf({ price: defaultPrice });
    var tiers = (board && board.tiers && board.tiers.length) ? board.tiers : [
      { grade: 'A', label: '', count: 1, points: 0 },
      { grade: 'B', label: '', count: 1, points: 0 },
      { grade: 'C', label: '', count: 1, points: 0 },
      { grade: 'D', label: '', count: 1, points: 0 },
      { grade: 'E', label: '', count: 1, points: 0 },
      { grade: 'P', label: pointLabelFor(defaultReward), count: 95, points: defaultReward, pointOnly: true }
    ];
    var m = board ? manualOf(board) : {};
    var html = '' +
      '<h2 class="modal-title" id="modalTitle">' + (editing ? '판 수정' : (dupMode ? '판 복제' : '새 판 만들기')) + '</h2>' +
      '<p class="modal-sub">' + (editing
        ? (lockStructure
            ? '내용을 고치면 손님 화면에 바로 반영됩니다. 이미 <b>' + fmt(soldCount) + '장</b>이 팔려 장수·등급은 바꿀 수 없어요.'
            : '내용을 고치면 손님 화면에 바로 반영됩니다. 아직 1장도 안 팔려서 <b>장수·등급도 바꿀 수 있어요</b> — 저장하면 번호 구성이 새로 만들어집니다.')
        : '카테고리와 금액을 정하고, 등급 수량의 합계를 전체 장수와 맞춰 주세요.') + '</p>' +
      (editing ? '' :
        '<div class="kuji-import">' +
          '<div class="kuji-import-head"><b>🔗 일본 공식 링크 자동 채우기</b>' +
            '<span>1kuji.com 상품 주소를 붙여넣으면 제목·등급·사진·라스트원을 자동으로 채웁니다.</span></div>' +
          '<div class="kuji-import-row">' +
            '<input id="kujiSrc" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://1kuji.com/products/…">' +
            '<button type="button" class="btn btn-primary btn-sm" data-action="kuji-import">불러오기</button>' +
          '</div>' +
          '<p class="kuji-import-status" id="kujiStatus"></p>' +
        '</div>') +
      '<form data-form="board-form" novalidate>' +
        '<div class="form-grid">' +
          '<label class="field span-2"><span>판 제목</span><input name="title" type="text" maxlength="60" required value="' + h(board ? board.title : '') + '" placeholder="예: [원피스] 루피 기어5 피규어 쿠지"></label>' +
          '<label class="field"><span>카테고리</span><select name="category">' +
            CATEGORIES.map(function (c) { return '<option' + ((board ? board.category : '원피스') === c ? ' selected' : '') + '>' + h(c) + '</option>'; }).join('') +
          '</select></label>' +
          '<label class="field"><span>1장 가격 (원)</span><input name="price" type="number" min="100" step="100" value="' + Number(board ? board.price : defaultPrice) + '">' +
            '<span class="field-hint">P상 포인트는 이 가격의 10% 로 자동 계산됩니다 (예: ' + won(defaultPrice) + ' → ' + fmt(defaultReward) + 'P).</span></label>' +
          '<label class="field"><span>전체 장수</span><input name="tickets" type="number" min="1" max="' + MAX_TICKETS + '" step="1" value="' + Number(board ? board.tickets : 100) + '"' + (lockStructure ? ' readonly' : '') + '>' +
            (lockStructure ? '<span class="field-hint">' + fmt(soldCount) + '장이 팔려 장수를 바꿀 수 없어요.</span>' : '') + '</label>' +
          '<label class="field"><span>판매 상태</span><select name="status">' +
            '<option value="open"' + (!board || board.status === 'open' ? ' selected' : '') + '>판매 중</option>' +
            '<option value="preparing"' + (board && isPreparingBoard(board) ? ' selected' : '') + '>준비중 (오픈 예정 · 뽑기 잠김)</option>' +
            '<option value="closed"' + (board && board.status === 'closed' && !isPreparingBoard(board) ? ' selected' : '') + '>종료</option>' +
          '</select></label>' +
          '<label class="field span-2"><span>라스트원상</span><input name="lastOneLabel" type="text" maxlength="60" value="' + h(board ? board.lastOneLabel : '라스트원상 · 메탈릭 컬러 피규어') + '"></label>' +
          '<div class="field span-2">' +
            '<span>라스트원 이미지</span>' +
            '<div class="upload-wrap">' +
              '<input name="lastOneImage" type="text" value="' + h(board ? (board.lastOneImage || '') : '') + '" placeholder="📷 올리기 또는 주소 입력">' +
              '<button type="button" class="btn btn-outline btn-sm upload-btn" data-action="pick-image" data-upload="lastone">📷 올리기</button>' +
              '<input type="file" accept="image/*" class="upload-file" data-upload="lastone" hidden>' +
            '</div>' +
            '<div class="cover-preview" id="lastOnePreview" hidden><img alt="라스트원 미리보기"></div>' +
          '</div>' +
          '<label class="field span-2"><span>라스트원 설명</span><input name="lastOneDesc" type="text" maxlength="60" value="' + h(board ? (board.lastOneDesc || '') : '') + '" placeholder="약 21cm · 근두운에 오른 부자 피규어"></label>' +
          '<div class="field span-2">' +
            '<span>커버 이미지</span>' +
            '<div class="cover-row">' +
              '<input name="cover" type="text" value="' + h(board ? (board.cover || '') : '') + '" placeholder="📷 올리기 또는 주소 입력">' +
              '<button type="button" class="btn btn-outline btn-sm upload-btn" data-action="pick-image" data-upload="cover">📷 올리기</button>' +
              '<input type="file" accept="image/*" class="upload-file" data-upload="cover" hidden>' +
            '</div>' +
            '<div class="cover-row" style="margin-top:8px">' +
              '<select class="input input-sm" data-role="cover-preset" aria-label="커버 이미지 선택">' +
                '<option value="">기본(카테고리 컬러)</option>' +
                COVER_PRESETS.map(function (c) {
                  return '<option value="' + h(c.url) + '"' + (board && board.cover === c.url ? ' selected' : '') + '>' + h(c.label) + '</option>';
                }).join('') +
                '<option value="__url">직접 URL 입력…</option>' +
              '</select>' +
            '</div>' +
            '<span class="field-hint">비워두면 카테고리 색상 커버가 표시됩니다. 3:4 세로형이 가장 잘 맞아요.</span>' +
            '<div class="cover-preview" id="coverPreview" hidden><img alt="커버 미리보기"></div>' +
          '</div>' +
          '<label class="field span-2"><span>스토어 구매 링크 (URL)</span>' +
            '<input name="storeUrl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" value="' +
              h(board && board.id ? (storeTarget((state.settings.boardStoreUrls || {})[board.id]) || '') : '') +
              '" placeholder="' + h(DEFAULT_STORE_URL) + '">' +
            '<span class="field-hint">이 링크가 판 상세 하단 <b>스마트스토어에서 구매</b> 버튼으로 열립니다. 비우면 기본 주소(' + h(DEFAULT_STORE_URL) + ')를 씁니다.</span>' +
          '</label>' +
        '</div>' +
        '<div class="tier-editor" id="tierEditor">' +
          '<div class="tier-editor-head"><span>등급</span><span>상품명</span><span>수량</span><span>지급 포인트(P)</span><span>구분</span><span></span></div>' +
          '<div id="tierRows">' + tierRowsHTML(tiers, lockStructure) + '</div>' +
          '<div class="tier-summary"><span>등급 수량 합계 <b id="tierSumLabel">0</b> / <b id="ticketTotalLabel">0</b>장</span><span id="tierSumState"></span></div>' +
        '</div>' +
        (lockStructure ? '' :
        '<div class="btn-row tight">' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="tier-add">+ 등급 추가</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="tier-add-point">+ P상(포인트) 추가</button>' +
          '<button type="button" class="btn btn-outline btn-sm" data-action="tier-fill-point">P상 자동 계산</button>' +
        '</div>') +
        '<div class="manual-editor">' +
          '<div class="manual-editor-head"><span>상품 설명서</span><small>판 상세 하단에 그대로 표시됩니다.</small></div>' +
          '<div class="field">' +
            '<span>세트 라인업 이미지 (선택)</span>' +
            '<div class="upload-wrap">' +
              '<input name="manualImage" type="text" value="' + h(m.image || '') + '" placeholder="비우면 등급 이미지에서 자동">' +
              '<button type="button" class="btn btn-outline btn-sm upload-btn" data-action="pick-image" data-upload="lineup">📷 올리기</button>' +
              '<input type="file" accept="image/*" class="upload-file" data-upload="lineup" hidden>' +
            '</div>' +
            '<div class="cover-preview" id="lineupPreview" hidden><img alt="라인업 미리보기"></div>' +
          '</div>' +
          '<label class="field"><span>요약</span><textarea name="manualSummary" rows="2" placeholder="상품 소개 2~3문장">' + h(m.summary || '') + '</textarea></label>' +
          '<label class="field"><span>사양 (한 줄에 “항목: 값”)</span><textarea name="manualSpecs" rows="4" placeholder="제조사: 반다이 스피리츠">' + h((m.specs || []).map(function (x) { return x.k + ': ' + x.v; }).join('\n')) + '</textarea></label>' +
          '<label class="field"><span>실제 라인업 (한 줄에 1개)</span><textarea name="manualLineup" rows="4" placeholder="A상 손오공 MASTERLISE (약 20cm)">' + h((m.lineup || []).join('\n')) + '</textarea></label>' +
          '<label class="field"><span>유의사항 (한 줄에 1개)</span><textarea name="manualNotes" rows="3" placeholder="랜덤 지급 안내 등">' + h((m.notes || []).join('\n')) + '</textarea></label>' +
        '</div>' +
        (Backend.mode === 'local'
          ? '<label class="field" style="margin-top:14px"><span>시드 (비우면 자동 생성)</span>' +
              '<div class="seed-row"><input name="seed" type="text" value="' + h(editing ? editing.seed : '') + '" placeholder="자동 생성">' +
              '<button type="button" class="btn btn-outline btn-sm" data-action="seed-regen">새로 생성</button></div>' +
            '</label>'
          : '<div class="field" style="margin-top:14px"><span>시드 (비공개 · 자동 생성)</span>' +
              '<p class="muted small" style="margin:4px 0 0;line-height:1.55">번호 배치를 정하는 시드는 <b>서버가 자동으로 만들고 아무에게도 보여 주지 않습니다.</b> 진행 중에는 관리자도 볼 수 없고, 판을 <b>종료</b>하면 공정성 검증 화면에서만 공개됩니다.</p>' +
            '</div>') +
        '<p class="field-error" data-role="board-error" role="alert"></p>' +
        '<div class="modal-actions">' +
          '<button type="button" class="btn btn-outline" data-action="close-modal">취소</button>' +
          '<button type="submit" class="btn btn-primary">저장</button>' +
        '</div>' +
      '</form>';
    openModal(html, { wide: true });
    updateTierSummary();
    refreshBoardImages($('form[data-form="board-form"]'));
  }

  function readTierRows() {
    return $$('#tierRows .tier-row').map(function (row) {
      var chk = $('input[name="pointOnly"]', row);
      var imgEl = $('input[name="image"]', row);
      var descEl = $('input[name="desc"]', row);
      return {
        grade: $('select[name="grade"]', row).value,
        label: $('input[name="label"]', row).value.trim(),
        count: Number($('input[name="count"]', row).value),
        points: Number($('input[name="points"]', row).value || 0),
        pointOnly: !!(chk && chk.checked),
        image: imgEl ? imgEl.value.trim() : '',
        desc: descEl ? descEl.value.trim() : ''
      };
    });
  }
  function readManualForm(form) {
    var lines = function (name) {
      return fieldValue(form, name).split('\n').map(function (l) { return l.trim(); }).filter(Boolean);
    };
    var specs = lines('manualSpecs').map(function (l) {
      var i = l.search(/[:：]/);
      if (i <= 0) return null;
      return { k: l.slice(0, i).trim(), v: l.slice(i + 1).trim() };
    }).filter(function (x) { return x && x.k && x.v; });
    var manual = {
      summary: fieldValue(form, 'manualSummary').trim(),
      specs: specs,
      lineup: lines('manualLineup'),
      notes: lines('manualNotes'),
      image: fieldValue(form, 'manualImage').trim()
    };
    if (!manual.summary && !specs.length && !manual.lineup.length && !manual.notes.length && !manual.image) return null;
    return manual;
  }

  function updateTierSummary() {
    if (!$('#tierRows')) return;
    var rows = readTierRows();
    var sum = rows.reduce(function (s, r) { return s + (isNaN(r.count) ? 0 : r.count); }, 0);
    var total = Number(($('input[name="tickets"]') || {}).value || 0);
    var sumEl = $('#tierSumLabel');
    var totalEl = $('#ticketTotalLabel');
    var stateEl = $('#tierSumState');
    if (sumEl) sumEl.textContent = fmt(sum);
    if (totalEl) totalEl.textContent = fmt(total);
    if (stateEl) {
      var ok = sum === total && total > 0;
      stateEl.className = ok ? 'ok' : 'bad';
      stateEl.textContent = ok ? '✓ 일치' : (sum > total ? '초과 ' + fmt(sum - total) + '장' : '부족 ' + fmt(total - sum) + '장');
    }
  }

  async function saveBoardForm(form) {
    var errEl = $('[data-role="board-error"]', form);
    var fail = function (msg) {
      if (errEl) errEl.textContent = msg;
      var editor = $('#tierEditor');
      if (editor) { editor.classList.remove('shake'); void editor.offsetWidth; editor.classList.add('shake'); }
    };
    var data = {
      title: fieldValue(form, 'title').trim(),
      category: fieldValue(form, 'category'),
      price: Number(fieldValue(form, 'price')),
      tickets: Number(fieldValue(form, 'tickets')),
      status: fieldValue(form, 'status'),
      lastOneLabel: fieldValue(form, 'lastOneLabel').trim() || '라스트원상',
      lastOneImage: fieldValue(form, 'lastOneImage').trim(),
      lastOneDesc: fieldValue(form, 'lastOneDesc').trim(),
      cover: fieldValue(form, 'cover').trim(),
      storeUrl: fieldValue(form, 'storeUrl').trim(),
      manual: readManualForm(form),
      tiers: readTierRows(),
      seed: fieldValue(form, 'seed').trim()
    };
    if (!data.title) return fail('판 제목을 입력해 주세요.');
    if (!(data.price > 0)) return fail('가격을 확인해 주세요.');
    if (!(data.tickets >= 1 && data.tickets <= MAX_TICKETS)) return fail('전체 장수는 1 ~ ' + MAX_TICKETS + '장 사이로 입력해 주세요.');
    if (data.storeUrl && !storeTarget(data.storeUrl)) return fail('스토어 구매 링크 주소를 확인해 주세요. 예: ' + DEFAULT_STORE_URL);
    data.storeUrl = storeTarget(data.storeUrl);
    if (!data.tiers.length) return fail('등급을 하나 이상 추가해 주세요.');
    var grades = {};
    for (var i = 0; i < data.tiers.length; i++) {
      var t = data.tiers[i];
      if (!t.label) return fail((i + 1) + '번째 등급의 상품명을 입력해 주세요.');
      if (!(t.count >= 0) || !Number.isInteger(t.count)) return fail('등급 수량은 0 이상의 정수여야 합니다.');
      if (grades[t.grade]) return fail(t.grade + '상 등급이 중복되었습니다.');
      grades[t.grade] = true;
    }
    var sum = data.tiers.reduce(function (s, x) { return s + x.count; }, 0);
    if (sum !== data.tickets) return fail('등급 수량 합계(' + fmt(sum) + '장)가 전체 장수(' + fmt(data.tickets) + '장)와 같아야 합니다.');

    var existing = ui.editingBoardId ? getBoard(ui.editingBoardId) : null;
    var soldCount = existing ? openedCount(existing) : 0;
    var structureChanged = !existing || existing.tickets !== data.tickets ||
      tierStructureKey(existing.tiers) !== tierStructureKey(data.tiers) ||
      (!!data.seed && data.seed !== existing.seed);

    /* 이미 1장이라도 팔린 판(sold > 0)은 번호 구성(장수·등급·시드)을 잠근다.
       아직 안 팔린 판(sold === 0)은 장수·등급을 바꾸고 번호를 새로 만들 수 있다. */
    if (existing && structureChanged && soldCount > 0) {
      return fail('이미 ' + fmt(soldCount) + '장이 팔린 판은 장수·등급을 바꿀 수 없어요. 새 판을 만들어 주세요.');
    }
    /* 번호 구성을 새로 만들 때, 시드를 손대지 않았다면 새 시드로 다시 섞는다 */
    if (existing && structureChanged && soldCount === 0 && data.seed === existing.seed) data.seed = '';

    var proceed = async function () {
      try {
        var boardId = ui.editingBoardId;
        var saved = await Backend.saveBoard(Object.assign({ id: ui.editingBoardId }, data));
        var savedId = (saved && saved.id) || boardId;
        var storeErr = null;
        try {
          await saveBoardStoreUrl(savedId, data.storeUrl);
        } catch (se) { storeErr = se; }
        ui.editingBoardId = null;
        closeModal();
        renderAll();
        toast(existing ? '판을 수정했어요' : '새 판을 만들었어요', 'ok');
        if (storeErr) toast('스토어 링크는 저장하지 못했어요: ' + errMsg(storeErr), 'err');
        if (ui.view === 'admin') renderAdmin();
      } catch (e) {
        fail(errMsg(e));
      }
    };

    if (existing && structureChanged) {
      confirmDialog({
        title: '번호 구성을 새로 만듭니다',
        message: '아직 1장도 안 팔린 판이에요. 저장하면 <b>' + fmt(data.tickets) + '장</b> 번호와 봉인 해시가 새로 만들어지고, 기존 번호 구성은 사라집니다. 계속할까요?',
        confirmLabel: '새로 만들고 저장'
      }).then(function (ok) {
        if (ok) proceed();
        else openBoardEditor(existing.id);
      });
    } else {
      proceed();
    }
  }

  /* =========================================================
     14. 인증 모달
     ========================================================= */
  function openAuthModal(tab) {
    ui.authTab = tab || ui.authTab || 'login';
    signupSmsReset();
    openModal(authModalHTML());
  }
  function authModalHTML() {
    var mode = ui.authTab === 'signup' ? 'signup' : (ui.authTab === 'reset' ? 'reset' : 'login');
    var isLogin = mode === 'login';
    var isSignup = mode === 'signup';
    var bodyHTML = '';
    if (isLogin) {
      bodyHTML = '<h2 class="modal-title" id="modalTitle">다시 만나서 반가워요</h2>' +
        '<p class="modal-sub">교환 코드로 받은 뽑기권과 당첨 상품은 계정에 보관됩니다.</p>' +
        '<form data-form="login" novalidate>' +
          '<label class="field"><span>이메일</span><input name="email" type="email" autocomplete="email" required placeholder="you@example.com"></label>' +
          '<label class="field"><span>비밀번호</span><input name="password" type="password" autocomplete="current-password" required placeholder="6자 이상"></label>' +
          '<p class="form-error" data-role="auth-error" role="alert"></p>' +
          '<button class="btn btn-primary btn-block" type="submit">로그인</button>' +
        '</form>' +
        '<p class="auth-switch">비밀번호를 잊으셨나요? <button type="button" class="auth-switch-btn" data-action="auth-tab" data-tab="reset">비밀번호 찾기</button></p>' +
        '<p class="auth-switch" style="margin-top:6px">아직 회원이 아니신가요? <button type="button" class="auth-switch-btn" data-action="auth-tab" data-tab="signup">회원가입</button></p>';
    } else if (mode === 'reset') {
      bodyHTML = '<h2 class="modal-title" id="modalTitle">비밀번호 찾기</h2>' +
        '<p class="modal-sub">가입하신 이메일 주소를 입력하면 비밀번호 재설정 링크를 보내드려요.</p>' +
        '<form data-form="reset-pw" novalidate>' +
          '<label class="field"><span>가입 이메일</span><input name="email" type="email" autocomplete="email" required placeholder="you@naver.com"></label>' +
          '<p class="form-error" data-role="auth-error" role="alert"></p>' +
          '<button class="btn btn-primary btn-block" type="submit">재설정 메일 보내기</button>' +
        '</form>' +
        '<p class="auth-switch"><button type="button" class="auth-switch-btn" data-action="auth-tab" data-tab="login">로그인으로 돌아가기</button></p>';
    } else {
      bodyHTML = '<h2 class="modal-title" id="modalTitle">쿠지킹 회원가입</h2>' +
        '<p class="modal-sub">만 19세 이상 성인 전용입니다. 배송·주문 확인을 위해 닉네임과 연락처를 받습니다. 닉네임은 판매 내역에 마스킹되어 표시돼요.</p>' +
        '<form data-form="signup" novalidate>' +
          '<label class="field"><span>이메일</span><input name="email" type="email" autocomplete="email" required placeholder="you@naver.com">' +
            '<span class="field-hint" data-role="signup-email-note">' + h(SIGNUP_EMAIL_NOTE) + '</span>' +
          '</label>' +
          '<div class="form-grid two">' +
            '<label class="field"><span>비밀번호</span><input name="password" type="password" autocomplete="new-password" required placeholder="6자 이상"></label>' +
            '<label class="field"><span>비밀번호 확인</span><input name="password2" type="password" autocomplete="new-password" required></label>' +
          '</div>' +
          '<div class="form-grid two">' +
            '<label class="field span-2"><span>닉네임</span><input name="nickname" type="text" maxlength="12" required placeholder="예: 쿠지러버"></label>' +
            '<div class="field span-2 field-phone">' +
              '<span>휴대폰 번호</span>' +
              '<div class="phone-row">' +
                '<input name="phone" type="tel" inputmode="numeric" maxlength="20" required placeholder="010-0000-0000" autocomplete="tel" aria-label="휴대폰 번호">' +
                '<button type="button" class="sms-btn" data-action="sms-send">인증번호 받기</button>' +
              '</div>' +
              '<span class="field-hint" data-role="sms-note">본인 확인을 위해 인증번호를 보내 드려요.</span>' +
            '</div>' +
            '<div class="sms-verify span-2" data-role="sms-verify" hidden>' +
              '<div class="phone-row">' +
                '<input name="smsCode" class="sms-code" type="text" inputmode="numeric" maxlength="6" placeholder="인증번호 6자리" autocomplete="one-time-code" aria-label="인증번호 6자리">' +
                '<button type="button" class="sms-btn" data-action="sms-verify">확인</button>' +
                '<span class="sms-timer" data-role="sms-timer">3:00</span>' +
              '</div>' +
            '</div>' +
          '</div>' +
          '<label class="adult-check">' +
            '<input type="checkbox" name="adult" value="1" required>' +
            '<span class="adult-box" aria-hidden="true"></span>' +
            '<span class="adult-text"><b>만 19세 이상 성인입니다</b> (미성년자 이용 불가)</span>' +
          '</label>' +
          '<p class="auth-privacy">주문 확인과 배송을 위해서만 사용하며, 판매 내역에는 닉네임이 <b>박*남</b>처럼 마스킹되어 표시됩니다.</p>' +
          '<p class="form-error" data-role="auth-error" role="alert"></p>' +
          '<button class="btn btn-primary btn-block" type="submit">가입하고 시작하기</button>' +
        '</form>' +
        '<p class="auth-switch">이미 회원이신가요? <button type="button" class="auth-switch-btn" data-action="auth-tab" data-tab="login">로그인</button></p>';
    }
    return '<div class="auth-modal">' +
      '<div class="auth-tabs">' +
        '<button class="auth-tab' + (isLogin || mode === 'reset' ? ' active' : '') + '" data-action="auth-tab" data-tab="login">로그인</button>' +
        '<button class="auth-tab' + (isSignup ? ' active' : '') + '" data-action="auth-tab" data-tab="signup">회원가입</button>' +
      '</div>' +
      (ui.pendingBulkCode
        ? '<p class="bulk-hint">입력하신 교환 코드는 <b>' + fmt(ui.pendingBulkCode.qty) + '장 코드</b>예요. 로그인하거나 가입하면 뽑기권 <b>' + fmt(ui.pendingBulkCode.qty) + '장</b>이 이 계정으로 바로 지급됩니다.</p>'
        : '') +
      bodyHTML +
    '</div>';
  }

  async function doSignup(form) {
    var errEl = $('[data-role="auth-error"]', form);
    var email = fieldValue(form, 'email').trim().toLowerCase();
    var pw = fieldValue(form, 'password');
    var pw2 = fieldValue(form, 'password2');
    var nickname = fieldValue(form, 'nickname').trim();
    var phone = fieldValue(form, 'phone').trim();

    var fail = function (m) { if (errEl) errEl.textContent = m; };
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('이메일 형식을 확인해 주세요.');
    if (!isAllowedSignupEmail(email)) return fail(SIGNUP_EMAIL_ERROR);
    if (pw.length < 6) return fail('비밀번호는 6자 이상으로 정해 주세요.');
    if (pw !== pw2) return fail('비밀번호 확인이 일치하지 않습니다.');
    if (nickname.length < 2) return fail('닉네임은 2자 이상 입력해 주세요.');
    if (!/^[0-9+\-\s]{9,20}$/.test(phone)) return fail('휴대폰 번호를 확인해 주세요.');
    /* v4.6.22 — 문자 인증을 마친 번호로만 가입한다 (서버도 같은 조건을 다시 확인한다) */
    var phoneDigits = phone.replace(/[^0-9]/g, '');
    if (Backend.mode !== 'local' && (!signupSms.token || signupSms.phone !== phoneDigits)) {
      var smsNote = form.querySelector('[data-role="sms-note"]');
      if (smsNote) { smsNote.textContent = '휴대폰 문자 인증을 먼저 완료해 주세요.'; smsNote.classList.add('is-bad'); }
      var smsBtn = form.querySelector('[data-action="sms-send"]');
      if (smsBtn) smsBtn.focus();
      return fail('휴대폰 문자 인증을 먼저 완료해 주세요.');
    }
    var adultEl = form.querySelector('[name="adult"]');
    if (!adultEl || !adultEl.checked) {
      if (adultEl) { adultEl.setAttribute('aria-invalid', 'true'); adultEl.focus(); }
      return fail('만 19세 이상 성인만 가입할 수 있습니다. (미성년자 이용 불가)');
    }

    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '가입 중…'; }
    try {
      await Backend.signUp({ email: email, password: pw, nickname: nickname, phone: phone, smsToken: signupSms.token });
      signupSmsReset();
      closeModal();
      renderAll();
      if (ui.pendingBulkCode) { await settlePendingBulkCode(); return; }
      toast(nickname + ' 님, 환영합니다! 스마트스토어 결제 후 1분 내 휴대폰 문자로 온 교환 코드를 입력하면 뽑기권이 들어옵니다.', 'ok');
      location.hash = '#/my';
    } catch (e) {
      if (errEl) errEl.textContent = signupApiErrMsg(e);
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = '가입하고 시작하기'; }
    }
  }

  /* =========================================================
     v4.6.22 — 회원가입 휴대폰 문자(SMS) 인증 (화면 상태)
     ---------------------------------------------------------
     · 인증번호 발송·확인·가입은 결제 검증 서버(kjpay-api)가 한다.
       브라우저는 번호와 6자리만 보내고, 인증이 끝나면 10분짜리 일회용 sms_token 을 받아
       가입 요청에 함께 보낸다(서버가 그 토큰을 다시 확인한 뒤에만 계정을 만든다).
     · 여기서는 남은 시간·재전송 대기·인증완료 표시만 맡는다.
     ========================================================= */
  var signupSms = { phone: '', token: '', sentAt: 0, expiresAt: 0, cooldownUntil: 0, busy: false, timer: null };

  /* 가입·인증 서버 오류 문구 — 결제 검증 서버와 같은 곳을 쓰지만, 회원가입 화면에서
     '결제 확인 서버'라는 말이 나오지 않게 따로 다듬는다 */
  function signupApiErrMsg(e) {
    var code = e && e.code;
    if (code === 'network') return '인증 서버에 연결하지 못했어요. 잠시 후 다시 시도해 주세요.';
    if (code === 'timeout') return '서버 응답이 늦어요. 잠시 후 다시 시도해 주세요.';
    return errMsg(e);
  }

  function signupSmsStopTimer() {
    if (signupSms.timer) { clearInterval(signupSms.timer); signupSms.timer = null; }
  }
  function signupSmsReset() {
    signupSmsStopTimer();
    signupSms.phone = '';
    signupSms.token = '';
    signupSms.sentAt = 0;
    signupSms.expiresAt = 0;
    signupSms.cooldownUntil = 0;
    signupSms.busy = false;
  }
  function signupSmsForm() {
    if (!modalPanel) return null;
    return modalPanel.querySelector('form[data-form="signup"]');
  }
  function signupSmsStartTimer() {
    signupSmsStopTimer();
    signupSms.timer = setInterval(function () {
      if (!signupSmsForm()) { signupSmsStopTimer(); return; }
      signupSmsRender();
    }, 500);
  }
  function signupSmsSay(form, message, bad) {
    var noteEl = form && form.querySelector('[data-role="sms-note"]');
    if (!noteEl) return;
    noteEl.textContent = message;
    noteEl.classList.toggle('is-bad', !!bad);
    noteEl.classList.remove('is-ok');
  }
  function signupSmsRender() {
    var form = signupSmsForm();
    if (!form) return;
    var sendBtn = form.querySelector('[data-action="sms-send"]');
    var confirmBtn = form.querySelector('[data-action="sms-verify"]');
    var noteEl = form.querySelector('[data-role="sms-note"]');
    var timerEl = form.querySelector('[data-role="sms-timer"]');
    var box = form.querySelector('[data-role="sms-verify"]');
    var now = Date.now();
    if (signupSms.token) {
      if (sendBtn) {
        sendBtn.textContent = '✓ 인증완료';
        sendBtn.classList.add('is-done');
        sendBtn.setAttribute('aria-disabled', 'true');
      }
      if (box) box.hidden = true;
      if (noteEl) { noteEl.textContent = '휴대폰 인증이 완료됐어요. 가입하고 시작하기를 눌러 주세요.'; noteEl.classList.remove('is-bad'); noteEl.classList.add('is-ok'); }
      signupSmsStopTimer();
      return;
    }
    if (noteEl) noteEl.classList.remove('is-ok');
    if (sendBtn) {
      sendBtn.classList.remove('is-done');
      var wait = Math.ceil((signupSms.cooldownUntil - now) / 1000);
      if (signupSms.busy) { sendBtn.textContent = '보내는 중…'; sendBtn.setAttribute('aria-disabled', 'true'); }
      else if (wait > 0) { sendBtn.textContent = wait + '초 후 재전송'; sendBtn.setAttribute('aria-disabled', 'true'); }
      else { sendBtn.textContent = signupSms.sentAt ? '다시 받기' : '인증번호 받기'; sendBtn.removeAttribute('aria-disabled'); }
    }
    if (!box) return;
    var left = signupSms.expiresAt ? Math.ceil((signupSms.expiresAt - now) / 1000) : 0;
    box.hidden = !(signupSms.sentAt && left > 0);
    if (timerEl) {
      if (left > 0) {
        timerEl.textContent = Math.floor(left / 60) + ':' + ('0' + (left % 60)).slice(-2);
        timerEl.classList.remove('is-over');
      } else {
        timerEl.textContent = signupSms.sentAt ? '만료' : '3:00';
        timerEl.classList.add('is-over');
      }
    }
    if (confirmBtn) {
      if (left > 0) confirmBtn.removeAttribute('aria-disabled');
      else confirmBtn.setAttribute('aria-disabled', 'true');
    }
    if (now >= (signupSms.cooldownUntil || 0) && now >= (signupSms.expiresAt || 0)) signupSmsStopTimer();
  }
  async function signupSmsSend(btn) {
    var form = btn.closest('form');
    if (!form || signupSms.busy) return;
    var phoneEl = form.querySelector('[name="phone"]');
    var digits = String((phoneEl && phoneEl.value) || '').replace(/[^0-9]/g, '');
    if (!/^01[016789][0-9]{7,8}$/.test(digits)) {
      signupSmsSay(form, '휴대폰 번호를 정확히 입력해 주세요. (예: 010-1234-5678)', true);
      if (phoneEl) phoneEl.focus();
      return;
    }
    signupSms.busy = true;
    signupSmsRender();
    signupSmsSay(form, '인증번호를 보내는 중이에요…', false);
    try {
      var out = await verifyFetch('/api/auth/send-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits })
      }, 20000);
      signupSms.phone = digits;
      signupSms.token = '';
      signupSms.sentAt = Date.now();
      signupSms.expiresAt = Date.now() + (Number(out.expires_in) || 180) * 1000;
      signupSms.cooldownUntil = Date.now() + (Number(out.cooldown) || 60) * 1000;
      signupSms.busy = false;
      signupSmsSay(form, '인증번호를 보냈어요. 3분 안에 입력해 주세요.', false);
      signupSmsRender();
      signupSmsStartTimer();
      var codeEl = form.querySelector('[name="smsCode"]');
      if (codeEl) {
        codeEl.value = '';
        setTimeout(function () { try { codeEl.focus(); } catch (e) {} }, 30);
      }
    } catch (e) {
      signupSms.busy = false;
      signupSmsSay(form, signupApiErrMsg(e), true);
      signupSmsRender();
    }
  }
  async function signupSmsVerify(btn) {
    var form = btn.closest('form');
    if (!form) return;
    var phoneEl = form.querySelector('[name="phone"]');
    var codeEl = form.querySelector('[name="smsCode"]');
    var digits = String((phoneEl && phoneEl.value) || '').replace(/[^0-9]/g, '');
    var code = String((codeEl && codeEl.value) || '').replace(/[^0-9]/g, '');
    if (signupSms.phone && digits !== signupSms.phone) {
      signupSmsSay(form, '번호가 바뀌었어요. 인증번호를 다시 받아 주세요.', true);
      return;
    }
    if (code.length !== 6) {
      signupSmsSay(form, '인증번호 6자리를 입력해 주세요.');
      if (codeEl) codeEl.focus();
      return;
    }
    btn.setAttribute('aria-disabled', 'true');
    btn.textContent = '확인 중…';
    try {
      var out = await verifyFetch('/api/auth/verify-sms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: digits, code: code })
      }, 20000);
      signupSms.token = out.sms_token || '';
      signupSms.phone = digits;
      signupSmsRender();
      if (!signupSms.token) {
        btn.removeAttribute('aria-disabled');
        btn.textContent = '확인';
        signupSmsSay(form, '인증을 마치지 못했어요. 다시 시도해 주세요.', true);
      }
    } catch (e) {
      btn.removeAttribute('aria-disabled');
      btn.textContent = '확인';
      signupSmsSay(form, signupApiErrMsg(e), true);
    }
  }

  /* v4.6.9 — 비밀번호 재설정 메일 오류 문구.
     429(over_email_send_rate_limit)처럼 서버가 영어 원문을 주는 경우도 한국어로 안내한다. */
  function resetPwErrMsg(e) {
    var raw = String((e && (e.message || e.error_description)) || '');
    var code = String((e && (e.error_code || e.code || e.status)) || '');
    if (/over_email_send_rate_limit|rate limit|too many requests|only request this after|security purposes|after \d+ seconds/i.test(raw + ' ' + code)
        || /429/.test(code)) {
      return '시도가 너무 많아요. 잠시 후 다시 시도해 주세요.';
    }
    if (/invalid format|Unable to validate email/i.test(raw)) return '이메일 주소 형식을 확인해 주세요.';
    if (!raw) return '메일을 보내지 못했어요. 잠시 후 다시 시도해 주세요.';
    return errMsg(e);
  }

  async function doResetPassword(form) {
    var errEl = $('[data-role="auth-error"]', form);
    var email = fieldValue(form, 'email').trim().toLowerCase();
    var fail = function (m) { if (errEl) errEl.textContent = m; };
    if (errEl) errEl.textContent = '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return fail('가입하신 이메일 주소를 확인해 주세요.');
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '전송 중…'; }
    try {
      await Backend.resetPassword(email);
      closeModal();
      toast('비밀번호 재설정 메일을 보냈어요. 메일함을 확인해 주세요.', 'ok');
    } catch (e) {
      /* v4.6.9 — 이전에는 없는 함수 authErrMsg(e) 를 불러 ReferenceError 가 나,
         429·네트워크 오류 때 버튼이 '전송 중…'에 멈추고 안내 문구도 뜨지 않았다. */
      fail(resetPwErrMsg(e));
    } finally {
      /* 어떤 오류가 나도(모달이 닫히지 않은 한) 버튼을 원래대로 되돌린다 */
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = '재설정 메일 보내기'; }
    }
  }

  async function doLogin(form) {
    var errEl = $('[data-role="auth-error"]', form);
    var email = fieldValue(form, 'email').trim().toLowerCase();
    var pw = fieldValue(form, 'password');
    if (!email || !pw) { if (errEl) errEl.textContent = '이메일과 비밀번호를 입력해 주세요.'; return; }
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '로그인 중…'; }
    try {
      var user = await Backend.signIn(email, pw);
      closeModal();
      renderAll();
      if (ui.pendingBulkCode) { await settlePendingBulkCode(); return; }
      toast((user && user.nickname ? user.nickname + ' 님, ' : '') + '다시 오셨네요!', 'ok');
      if (ui.view === 'my') renderMy();
    } catch (e) {
      if (errEl) errEl.textContent = errMsg(e);
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = '로그인'; }
    }
  }

  /* v4.5.72 — 비밀번호 재설정 메일의 링크로 돌아온 회원이 새 비밀번호를 정한다.
     링크의 일회용 세션이 곧 이메일 본인 확인 증거다. 이 화면에서만 새 비밀번호를 받는다. */
  function recoveryModalHTML() {
    return '<div class="auth-modal">' +
      '<h2 class="modal-title" id="modalTitle">새 비밀번호 설정</h2>' +
      '<p class="modal-sub">이메일 본인 확인이 끝났어요. 앞으로 사용할 새 비밀번호를 정해 주세요.</p>' +
      '<form data-form="recovery-pw" novalidate>' +
        '<label class="field"><span>새 비밀번호</span><input name="next" type="password" autocomplete="new-password" maxlength="72" required placeholder="6자 이상"></label>' +
        '<label class="field"><span>새 비밀번호 확인</span><input name="confirm" type="password" autocomplete="new-password" maxlength="72" required placeholder="한 번 더 입력"></label>' +
        '<p class="form-error" data-role="pw-error" role="alert"></p>' +
        '<button class="btn btn-primary btn-block" type="submit">이 비밀번호로 바꾸기</button>' +
      '</form>' +
    '</div>';
  }

  function openRecoveryModal() {
    if (!modalRoot) return;
    if (!Backend.sb) return;
    Backend.recoveryPending = false;
    openModal(recoveryModalHTML());
  }

  async function doRecoveryPassword(form) {
    var errEl = form.querySelector('[data-role="pw-error"]');
    var next = fieldValue(form, 'next');
    var conf = fieldValue(form, 'confirm');
    var fail = function (m) { if (errEl) errEl.textContent = m; };
    if (errEl) errEl.textContent = '';
    if (next.length < 6) return fail('새 비밀번호는 6자 이상으로 정해 주세요.');
    if (next !== conf) return fail('새 비밀번호 확인이 일치하지 않습니다.');
    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '바꾸는 중…'; }
    try {
      var res = await Backend.sb.auth.updateUser({ password: next });
      if (res.error) throw res.error;
      closeModal();
      try { history.replaceState(null, '', '#/my'); } catch (e) {}
      await Backend.refreshData();
      renderAll();
      toast('비밀번호를 새로 정했어요. 이제 새 비밀번호로 로그인할 수 있습니다.', 'ok');
    } catch (e) {
      fail(pwChangeErrMsg(e));
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = '이 비밀번호로 바꾸기'; }
    }
  }

  /* v4.4.48 — 마이페이지 › 회원정보 › 비밀번호 변경 폼 열기/닫기 */
  function togglePwForm(forceOpen) {
    var form = $('#myPwForm');
    var btn = $('#myPwToggle');
    if (!form) return;
    var open = typeof forceOpen === 'boolean' ? forceOpen : !!form.hidden;
    form.hidden = !open;
    if (btn) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.textContent = open ? '닫기' : '비밀번호 변경';
    }
    if (open) {
      var errEl = form.querySelector('[data-role="pw-error"]');
      if (errEl) errEl.textContent = '';
      var first = form.querySelector('input[name="current"]');
      if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
      try { form.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (e) {}
    } else {
      form.reset();
      var btn2 = form.querySelector('button[type="submit"]');
      if (btn2) { btn2.removeAttribute('aria-disabled'); btn2.textContent = '비밀번호 변경'; }
    }
  }

  /* 현재 비밀번호 재확인 → 새 비밀번호 변경. 성공하면 입력칸을 비우고 알린다. */
  async function doChangePassword(form) {
    var errEl = form.querySelector('[data-role="pw-error"]');
    var cur = fieldValue(form, 'current');
    var next = fieldValue(form, 'next');
    var conf = fieldValue(form, 'confirm');
    var fail = function (m) {
      if (errEl) errEl.textContent = m;
      var b = form.querySelector('button[type="submit"]');
      if (b) { b.removeAttribute('aria-disabled'); b.textContent = '비밀번호 변경'; }
    };
    if (errEl) errEl.textContent = '';
    var curEl = form.querySelector('input[name="current"]');
    if (curEl) curEl.removeAttribute('aria-invalid');

    /* v4.5.72 — 현재 비밀번호는 필수. 비어 있으면 아예 서버로 가져가지 않는다. */
    if (!cur) {
      if (curEl) { curEl.setAttribute('aria-invalid', 'true'); try { curEl.focus({ preventScroll: true }); } catch (e) {} }
      return fail('현재 비밀번호를 입력해 주세요.');
    }
    if (!next) return fail('새 비밀번호를 입력해 주세요.');
    if (next.length < 6) return fail('새 비밀번호는 6자 이상으로 정해 주세요.');
    if (next === cur) return fail('지금 쓰는 비밀번호와 다른 비밀번호로 정해 주세요.');
    if (next !== conf) return fail('새 비밀번호 확인이 일치하지 않습니다.');

    var btn = form.querySelector('button[type="submit"]');
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '변경 중…'; }
    try {
      await Backend.changePassword(cur, next);
      form.reset();
      togglePwForm(false);
      toast('비밀번호를 변경했어요. 다음 로그인부터 새 비밀번호를 사용해 주세요.', 'ok');
    } catch (e) {
      var msg = pwChangeErrMsg(e);
      if (curEl && /현재 비밀번호/.test(msg)) curEl.setAttribute('aria-invalid', 'true');
      fail(msg);
    }
  }

  /* v4.5.72 — 현재 비밀번호를 모르는 회원의 정석 경로.
     로그인된 계정의 이메일로 Supabase 공식 비밀번호 재설정 링크를 보낸다. */
  function maskAccountEmail(email) {
    var s = String(email || '');
    var at = s.indexOf('@');
    if (at < 1) return s;
    var id = s.slice(0, at);
    var keep = id.length <= 2 ? 1 : 2;
    return id.slice(0, keep) + '*'.repeat(Math.max(2, id.length - keep)) + s.slice(at);
  }

  async function sendPwResetLink(btn) {
    var user = me();
    var email = String((user && user.email) || '');
    if (!email) {
      toast('로그인 정보를 확인할 수 없어요. 로그아웃한 뒤 다시 로그인해 주세요.', 'err');
      return;
    }
    if (btn && btn.getAttribute('aria-disabled') === 'true') return;
    var label = btn ? btn.textContent : '';
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '재설정 메일 보내는 중…'; }
    try {
      await Backend.resetPassword(email);
      toast(maskAccountEmail(email) + ' 로 비밀번호 재설정 링크를 보냈어요. 메일함(스팸함 포함)을 확인해 주세요.', 'ok');
    } catch (e) {
      toast(pwChangeErrMsg(e), 'err');
    } finally {
      if (btn) { btn.removeAttribute('aria-disabled'); btn.textContent = label; }
    }
  }

  async function logout() {
    await Backend.signOut();
    renderAll();
    if (ui.view === 'admin') renderAdmin();
    toast('로그아웃했어요');
  }

  /* =========================================================
     15. 이벤트
     ========================================================= */
  function bindEvents() {
    document.addEventListener('click', function (e) {
      /* 사운드 설정 팝오버 — 바깥을 누르면 닫는다 */
      var spEl = $('#soundPop');
      if (spEl && !spEl.hidden && !e.target.closest('#soundPop') && !e.target.closest('#soundBtn')) {
        spEl.hidden = true;
        var spBtn0 = $('#soundBtn');
        if (spBtn0) spBtn0.setAttribute('aria-expanded', 'false');
      }
      var tab = e.target.closest('[data-admin-tab]');
      if (tab) {
        var tabId = tab.getAttribute('data-admin-tab');
        ui.adminTab = tabId;
        renderAdmin();
        return;
      }
      var myTab = e.target.closest('[data-my-tab]');
      if (myTab) {
        ui.myTab = myTab.getAttribute('data-my-tab');
        renderMy();
        return;
      }
      var bTab = e.target.closest('[data-board-tab]');
      if (bTab) {
        ui.boardTab = bTab.getAttribute('data-board-tab');
        renderBoard();
        return;
      }

      var el = e.target.closest('[data-action]');
      if (!el) {
        var navLink = e.target.closest('.main-nav a');
        if (navLink) setMenu(false);
        return;
      }
      var action = el.getAttribute('data-action');
      var id = el.getAttribute('data-id');
      var n = Number(el.getAttribute('data-n'));

      switch (action) {
        case 'close-modal': closeModal(); break;
        /* v4.5.98 — 미뤄 둔 실시간 새 내역을 사용자가 원할 때 한 번에 반영 */
        case 'live-apply': live.deferred = false; showLiveHint(false); renderAll(); break;
        /* v4.4.58 — 배송 상품 썸네일 확대/닫기 */
        case 'zoom-image': openImageLightbox(el); break;
        case 'close-lightbox': closeImageLightbox(); break;
        /* v4.4.56 — 홈 첫 진입 완판 감사 팝업 (한 장 카드) */
        case 'gs-popup-close': closeGsPopup(); break;
        case 'gs-popup-hide': snoozeGsPopup(); break;
        case 'gs-popup-go': goGsPopup(e); break;
        case 'confirm-yes': if (confirmResolve) { var yes = confirmResolve; confirmResolve = null; closeModal(); yes(true); } break;
        case 'confirm-no': if (confirmResolve) { var no = confirmResolve; confirmResolve = null; closeModal(); no(false); } break;

        case 'open-auth': setMenu(false); openAuthModal('login'); break;
        /* v4.5.67 — 쪽지함: 헤더·메뉴 아이콘 → 마이페이지 쪽지함 탭 */
        case 'go-notes': goNotes(); break;
        case 'note-open': toggleNote(el.getAttribute('data-id')); break;
        case 'note-pick': {
          var pickId = el.getAttribute('data-id');
          if (!ui.notePick) ui.notePick = {};
          if (el.checked) ui.notePick[pickId] = true; else delete ui.notePick[pickId];
          renderNotePicker();
          break;
        }
        case 'note-pick-filtered': {
          if (!ui.notePick) ui.notePick = {};
          noteFilteredMembers().forEach(function (m) {
            if (el.checked) ui.notePick[m.id] = true; else delete ui.notePick[m.id];
          });
          renderNotePicker();
          break;
        }
        case 'note-pick-clear': {
          ui.notePick = {};
          ui.noteAll = false;
          var allBox = $('#noteAllMembers'); if (allBox) allBox.checked = false;
          var fBox = $('#notePickFiltered'); if (fBox) fBox.checked = false;
          renderNotePicker();
          break;
        }
        case 'note-all': {
          ui.noteAll = !!el.checked;
          var fAll = $('#notePickFiltered'); if (fAll) fAll.checked = false;
          renderNotePicker();
          break;
        }
        case 'admin-note-refresh': ensureAdminNotes(true); break;
        case 'admin-note-delete': deleteNoteFlow(el.getAttribute('data-id')); break;
        /* v4.4.55 — 비로그인 회원가입 직통 (헤더 필·메뉴·홈 안내·모달 하단) */
        case 'open-signup': setMenu(false); openAuthModal('signup'); break;
        case 'toggle-pw-form': togglePwForm(); break;
        /* v4.6.15 — 내 아바타 고르기/저장 */
        case 'pick-avatar': pickAvatar(el.getAttribute('data-avatar')); break;
        case 'save-avatar': saveMyAvatar(); break;
        case 'pw-reset-email': sendPwResetLink(el); break;
        case 'auth-tab': ui.authTab = el.getAttribute('data-tab'); signupSmsReset(); openModal(authModalHTML()); break;
        /* v4.6.22 — 회원가입 휴대폰 문자 인증 */
        case 'sms-send': signupSmsSend(el); break;
        case 'sms-verify': signupSmsVerify(el); break;
        case 'go-my': closeModal(); location.hash = '#/my'; break;
        /* v4.5.90 — 홈 최상단 '이용 방법 안내 ↓' → 하단 이용 방법 섹션으로 부드럽게 이동 */
        case 'scroll-guide': {
          var guideSec = document.querySelector('.home-guide');
          if (guideSec) guideSec.scrollIntoView({ behavior: 'smooth', block: 'start' });
          break;
        }
        case 'open-code-modal': openCodeModal(); break;
        /* v4.6.13 — 홈 히어로 '홈 화면 추가' (설치 창 · 브라우저별 안내 · v4.6.14 이모지 제거) */
        case 'home-add': homeAddClick(); break;
        /* v4.5.76 — PC '내 뽑기권' 카드 안의 결제 버튼 (하단 고정바 대신) */
        case 'aside-pay': openPaySheet(); break;
        case 'code-quick-coupon': {
          closeModal();
          if (ui.boardTab !== 'main') { ui.boardTab = 'main'; renderBoard(); }
          var qcGrid = $('#ticketGrid');
          if (qcGrid) qcGrid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
        case 'open-policy': openPolicyModal(el.getAttribute('data-policy')); break;
        case 'queue-join': queueJoin(getBoard(ui.boardId)); break;
        case 'queue-leave': queueLeave(getBoard(ui.boardId)); break;
        case 'open-youtube-live': openYoutubeLive(); break;
        /* v4.6.16 — 홈 화면 앱 전용 새로고침(캐시 비켜서 최신 배포 받기) */
        case 'app-reload': appReloadClick(); break;
        case 'open-kakao': openKakaoInquiry(); break;
        case 'test-kakao': {
          var csForm = $('form[data-form="save-cs"]');
          var csInput = csForm ? csForm.querySelector('input[name="kakao"]') : null;
          var csTyped = csInput ? csInput.value.trim() : '';
          if (csTyped && !kakaoTarget(csTyped)) { toast('주소를 확인해 주세요. 예: https://pf.kakao.com/_xnxhmvX/chat', 'err'); break; }
          if (!csTyped && !kakaoOpenchatUrl()) { toast('먼저 카카토톡 채널 상담 주소를 입력해 주세요', 'err'); break; }
          openKakaoInquiry(csTyped);
          break;
        }
        case 'copy-cs-sql': {
          var csSqlForm = $('form[data-form="save-cs"]');
          var csSqlInput = csSqlForm ? csSqlForm.querySelector('input[name="kakao"]') : null;
          var csSqlNote = csSqlForm ? csSqlForm.querySelector('textarea[name="shipping"]') : null;
          copyText(csSettingsSql(
            csSqlInput ? csSqlInput.value.trim() : (state.settings.kakaoOpenchatUrl || ''),
            csSqlNote ? csSqlNote.value.replace(/\s+/g, ' ').trim() : (state.settings.shippingFeeNotice || '')
          ), 'SQL을 복사했어요');
          break;
        }
        case 'test-youtube-live': {
          var ytInput = $('form[data-form="save-youtube"] input[name="url"]');
          var ytTyped = ytInput ? ytInput.value.trim() : '';
          var ytTarget = youtubeLiveTarget(ytTyped) || youtubeLiveUrl();
          if (!ytTarget) { toast('먼저 유튜브 주소를 입력해 주세요', 'err'); break; }
          openInNewTab(ytTarget);
          break;
        }
        case 'copy-youtube-sql': {
          var ytSqlInput = $('form[data-form="save-youtube"] input[name="url"]');
          var ytSqlCheck = $('form[data-form="save-youtube"] input[name="enabled"]');
          copyText(youtubeLiveSql(ytSqlInput ? ytSqlInput.value.trim() : (state.settings.youtubeLiveUrl || ''), ytSqlCheck ? ytSqlCheck.checked : youtubeLiveEnabled()), 'SQL을 복사했어요');
          break;
        }
        case 'clear-used-coupons': clearUsedCouponsDialog(); break;
        /* v4.6.23 — 내 쿠폰함 10장씩 페이지 이동 */
        case 'my-coupon-page': {
          var cpPage = Math.max(1, Math.round(Number(el.getAttribute('data-page')) || 1));
          ui.couponPage = cpPage;
          renderMyCoupons();
          var cpTop = $('#myCoupons');
          if (cpTop && cpTop.scrollIntoView) {
            try { cpTop.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
            catch (eCp) { cpTop.scrollIntoView(); }
          }
          break;
        }
        /* v4.6.23 — 굿즈 배송 탭에서 '배·출고'의 합배송 카드로 이동 */
        case 'admin-go-shipping': {
          ui.adminTab = 'shipping';
          renderAdmin();
          var shipPanel = $('[data-admin-panel="shipping"]');
          if (shipPanel && shipPanel.scrollIntoView) {
            try { shipPanel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
            catch (eSh) { shipPanel.scrollIntoView(); }
          }
          break;
        }
        case 'logout': logout(); break;
        /* v4.5.0 — 하단 고정 버튼: 카드결제 카드로 이동 */
        case 'store-bar-pay': {
          var payCard = $('#payCard');
          if (!payCard) break;
          openPaySheet();
          payCard.classList.remove('is-flash');
          void payCard.offsetWidth;
          payCard.classList.add('is-flash');
          setTimeout(function () { payCard.classList.remove('is-flash'); }, 1400);
          break;
        }
        case 'store-bar-draw': {
          var sbBoard = getBoard(ui.boardId);
          if (!sbBoard) break;
          if (remaining(sbBoard) === 0) { toast('이 판은 전량 소진되었어요', 'err'); break; }
          if (sbBoard.status === 'closed') { toast('이 판은 판매가 종료되었어요', 'err'); break; }
          /* 코드 입력창을 바로 연다. 이 판에 쓸 뽑기권이 있으면 창 안에 '바로 뽑기'도 함께 보인다. */
          openCodeModal();
          break;
        }
        case 'scroll-grid': {
          if (ui.boardTab !== 'main') { ui.boardTab = 'main'; renderBoard(); }
          var grid = $('#ticketGrid');
          if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
        case 'pick-ticket': pickTicket(n); break;
        case 'multi-draw': openMultiDraw(Number(el.getAttribute('data-count')) || MULTI_COUNTS[0]); break;
        case 'sweep-draw': openSweepDraw(); break;
        case 'reveal-card': {
          var rIdx = Number(el.getAttribute('data-idx'));
          if (!isNaN(rIdx)) openRevealCard(rIdx);
          break;
        }
        case 'reveal-all': revealAllCards(); break;
        case 'reveal-back': {
          var rbd = ui.draw;
          if (!rbd || !rbd.batch) break;
          rbd.spotlight = false;
          rbd.result = null;
          rbd.best = null;
          rbd.n = null;
          rbd.step = 'reveal';
          renderDrawModal();
          renderAll();
          break;
        }
        case 'save-result-card': saveShareResultCard(el); break;
        case 'reveal-summary': {
          var rsd = ui.draw;
          if (!rsd || !rsd.batch) break;
          if (rsd.step === 'promote') { rsd.promoSkip = true; break; }
          if (!rsd.revealed) rsd.revealed = {};
          /* 건너뛰고 요약으로 — 열지 않은 티켓은 공개 처리하고 결과 정리 화면으로 */
          (rsd.results || []).forEach(function (r, i) { if (!rsd.revealed[i]) rsd.revealed[i] = true; });
          rsd.promoReturn = null;
          rsd.promoIdx = -1;
          rsd.glowIdx = -1;
          rsd.step = 'result';
          renderDrawModal();
          renderAll();
          break;
        }
        case 'multi-card': {
          if (!ui.draw || !ui.draw.batch || ui.draw.step !== 'source') break;
          startMultiCardPay();
          break;
        }
        case 'multi-coupon': {
          if (!ui.draw || !ui.draw.batch || ui.draw.step !== 'source') break;
          var mBoard = getBoard(ui.draw.boardId);
          var mCoupons = mBoard ? couponsFor(mBoard) : [];
          if (mCoupons.length < ui.draw.count) { toast('뽑기권이 부족해요 (필요 ' + ui.draw.count + '장)', 'err'); break; }
          startMultiDraw({ couponIds: mCoupons.slice(0, ui.draw.count).map(function (c) { return c.id; }) });
          break;
        }
        case 'multi-points': {
          /* v4.4.6 — 보유 포인트(1장 가격 × 장수)로 연뽑 */
          if (!ui.draw || !ui.draw.batch || ui.draw.step !== 'source') break;
          var mpBoard = getBoard(ui.draw.boardId);
          if (!mpBoard) break;
          var mpNeed = Math.max(0, Number(mpBoard.price) || 0) * ui.draw.count;
          if (mpNeed <= 0) { toast('이 판은 포인트로 뽑을 수 없어요', 'err'); break; }
          if (!me()) { openAuthModal('login'); break; }
          if (Number(me().points || 0) < mpNeed) { toast('포인트가 부족해요 (필요 ' + fmt(mpNeed) + 'P · 보유 ' + fmt(Number(me().points || 0)) + 'P)', 'err'); break; }
          startMultiDraw({ usePoints: true });
          break;
        }
        case 'zoom-tier': showTierZoom(el.getAttribute('data-grade')); break;
        case 'zoom-last': showTierZoom('LAST'); break;
        case 'ticket-info': showTicketInfo(n); break;
        case 'draw-pull': peelSnap(); break;
        case 'peel-snap': peelSnap(); break;
        case 'seal-snap': sealSnap(); break;
        case 'toggle-sound': {
          kujiSound.toggle();
          kujiSound.refreshToggle(true);
          if (!kujiSound.isMuted()) { kujiSound.unlock(); kujiSound.test(false); }
          break;
        }
        case 'toggle-sound-panel': {
          var sp = $('#soundPop');
          if (!sp) break;
          sp.hidden = !sp.hidden;
          el.setAttribute('aria-expanded', sp.hidden ? 'false' : 'true');
          if (!sp.hidden) kujiSound.refreshToggle(false);
          break;
        }
        case 'draw-coupon': {
          if (!ui.draw || ui.draw.step !== 'source') break;
          enterPeel({ couponId: id });
          break;
        }
        case 'draw-points': {
          /* v4.4.6 — 보유 포인트(1장 가격)로 바로 뽑기 */
          if (!ui.draw || ui.draw.step !== 'source') break;
          var dpBoard = getBoard(ui.draw.boardId);
          var dpNeed = dpBoard ? Math.max(0, Number(dpBoard.price) || 0) : 0;
          if (dpNeed <= 0) { toast('이 판은 포인트로 뽑을 수 없어요', 'err'); break; }
          if (!me()) { openAuthModal('login'); break; }
          if (Number(me().points || 0) < dpNeed) { toast('포인트가 부족해요 (필요 ' + fmt(dpNeed) + 'P · 보유 ' + fmt(Number(me().points || 0)) + 'P)', 'err'); break; }
          enterPeel({ usePoints: true });
          break;
        }
        case 'go-my-points': {
          closeModal();
          ui.myTab = 'inventory';
          if (location.hash !== '#/my') location.hash = '#/my';
          else renderMy();
          break;
        }
        case 'go-goods': closeModal(); location.hash = '#/goods'; break;

        case 'home-status':
          ui.homeStatus = el.getAttribute('data-value') === 'closed' ? 'closed' : 'live';
          renderHome();
          /* v4.6.10 — 종료된 판 탭을 열면 번호 내역을 한 번만 읽어 캐시한다 */
          if (ui.homeStatus === 'closed') {
            ensureClosedSold();
          }
          break;
        case 'filter-cat': ui.filters.category = el.getAttribute('data-value'); renderHome(); break;
        case 'filter-price': ui.filters.price = el.getAttribute('data-value'); renderHome(); break;
        case 'reset-filter': ui.filters = { category: '전체', price: 'all', sort: 'recommend' }; renderHome(); break;

        /* v4.5.0 — 카드결제(포트원 V2) · 배송비 포인트 사용 */
        case 'pay-card': startCardPay(); break;
        case 'pay-qty': {
          payUi.qty = Math.max(1, Number(el.getAttribute('data-qty')) || 1);
          renderPayCard(getBoard(ui.boardId));
          break;
        }
        case 'pay-points-max':
        case 'pay-points-all': {
          var ppForm = el.closest ? el.closest('form[data-form="delivery"], form[data-form="batch-delivery"]') : null;
          if (!ppForm) break;
          var chk = ppForm.querySelector('input[name="usePoints"]');
          if (chk) chk.checked = true;
          var pInp = ppForm.querySelector('input[name="usedPoints"]');
          var bal = Math.max(0, Number(me() && me().points || 0));
          if (pInp) pInp.value = String(el.getAttribute('data-action') === 'pay-points-all' ? Math.min(4000, bal) : Math.min(3000, bal));
          syncDeliveryPay(ppForm);
          break;
        }
        case 'pay-done-draw': {
          closeModal();
          var doneBoard = getBoard(ui.boardId);
          if (location.hash.indexOf('#/board') !== 0 && doneBoard) location.hash = '#/board/' + doneBoard.id;
          var grid = $('#ticketGrid');
          if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          break;
        }
        case 'go-my-coupons': {
          closeModal();
          ui.myTab = 'coupons';
          if (location.hash !== '#/my') location.hash = '#/my';
          else renderMy();
          break;
        }
        case 'open-delivery': openDeliveryModal(id); break;
        case 'open-batch-delivery': openBatchDeliveryModal((ui.selDraws || []).slice()); break;
        case 'open-postcode': {
          var pcForm = (el && el.closest) ? el.closest('form') : null;
          if (!pcForm || !pcForm.matches || !pcForm.matches('form[data-form]')) {
            pcForm = document.querySelector('form[data-form="delivery"], form[data-form="batch-delivery"], form[data-form="goods-redeem"], form[data-form="my-address"]');
          }
          openPostcodeLayer(pcForm);
          break;
        }
        /* v4.4.52 — 저장된 배송지 대신 다른 주소로 입력 */
        case 'addr-new': {
          var nf = (el && el.closest) ? el.closest('form') : null;
          if (nf) {
            ['postcode', 'address', 'detail', 'memo'].forEach(function (k) {
              var ipt = nf.querySelector('input[name="' + k + '"]');
              if (ipt) ipt.value = '';
            });
            var sn = nf.querySelector('[data-role="saved-note"]');
            if (sn) sn.hidden = true;
            var ai = nf.querySelector('input[name="address"]');
            if (ai) ai.focus();
          }
          break;
        }
        /* v4.4.52 — 저장된 기본 배송지 초기화 */
        case 'reset-address': {
          confirmDialog({
            title: '저장된 배송지를 지울까요?',
            message: '기본 배송지 정보를 비웁니다. 지금 진행 중인 배송에는 영향이 없어요.',
            confirmLabel: '지우기'
          }).then(function (okR) {
            if (!okR) return;
            clearDefaultAddress().then(function () {
              var rf = $('#myAddressForm');
              if (rf) ['postcode', 'address', 'detail', 'memo'].forEach(function (k) {
                var ipt = rf.querySelector('input[name="' + k + '"]');
                if (ipt) ipt.value = '';
              });
              renderMyAddress();
              toast('기본 배송지를 지웠어요. 다음 배송 신청에는 최근 배송지 주소가 채워집니다.', 'ok');
            });
          });
          break;
        }
        case 'close-postcode': closePostcodeLayer(); break;
        case 'convert-points': convertPointsFlow(id); break;

        /* ---------- 굿즈샵 (v4.2.6) ---------- */
        case 'goods-redeem': openGoodsRedeemModal(id); break;
        case 'go-my-goods': {
          closeModal();
          ui.myTab = 'goods';
          if (location.hash !== '#/my') location.hash = '#/my';
          else renderMy();
          break;
        }
        case 'goods-edit': {
          ui.goodsEditingId = id;
          renderGoodsTab();
          var gform = document.querySelector('form[data-form="goods-form"]');
          if (gform) gform.scrollIntoView({ behavior: 'smooth', block: 'start' });
          break;
        }
        case 'goods-form-reset': {
          ui.goodsEditingId = null;
          var gf = document.querySelector('form[data-form="goods-form"]');
          if (gf) { gf.reset(); }
          var gerr = gf ? gf.querySelector('[data-role="goods-error"]') : null;
          if (gerr) gerr.textContent = '';
          syncGoodsForm();
          break;
        }
        case 'goods-delete': {
          var gdel = getGoodsItem(id);
          if (!gdel) break;
          confirmDialog({
            title: '굿즈를 삭제할까요?',
            message: '‘<b>' + h(gdel.name) + '</b>’ 굿즈를 목록에서 지웁니다. 이미 교환된 주문 내역은 그대로 남아요.',
            confirmLabel: '삭제', danger: true
          }).then(function (ok) {
            if (!ok) return;
            Backend.deleteGoodsItem(id).then(function () {
              if (String(ui.goodsEditingId) === String(id)) ui.goodsEditingId = null;
              renderGoodsTab();
              if (ui.view === 'goods') renderGoods();
              toast('굿즈를 삭제했어요', 'ok');
            }).catch(function (e) { toast(errMsg(e), 'err'); });
          });
          break;
        }
        case 'goods-move': {
          var gmv = getGoodsItem(id);
          if (!gmv) break;
          var dir = Number(el.getAttribute('data-dir')) || 0;
          var order = sortedGoodsItems().map(function (g) { return String(g.id); });
          var at = order.indexOf(String(id));
          var to = at + dir;
          if (at < 0 || to < 0 || to >= order.length) break;
          order.splice(to, 0, order.splice(at, 1)[0]);
          el.setAttribute('disabled', 'disabled');
          Backend.saveGoodsOrder(order).then(function () {
            renderGoodsTab();
            if (ui.view === 'goods') renderGoods();
            toast('순서를 변경했어요', 'ok');
          }).catch(function (e) {
            el.removeAttribute('disabled');
            toast(errMsg(e), 'err');
          });
          break;
        }
        case 'goods-stock': {
          var gs = getGoodsItem(id);
          if (!gs) break;
          var delta = Number(el.getAttribute('data-delta')) || 0;
          var next = Math.max(0, gs.stock + delta);
          if (next === gs.stock) break;
          Backend.setGoodsStock(id, next).then(function () {
            renderGoodsTab();
            if (ui.view === 'goods') renderGoods();
          }).catch(function (e) { toast(errMsg(e), 'err'); });
          break;
        }

        case 'grant-open': openGrantModal(id); break;
        case 'admin-reload': ensureAdminData(true); break;
        /* v4.4.59 — 관리자 배송·출고 판별 필터 (전체 / 판 이름 + 건수) */
        case 'delivery-filter': {
          ui.deliveryBoard = el.getAttribute('data-board') || '';
          if (!ui.pages) ui.pages = {};
          ui.pages.deliveries = 1;
          renderShippingTab();
          scrollAdminCardTop(el);
          break;
        }
        case 'admin-page': {
          var pageKey = el.getAttribute('data-list');
          var wantPage = Math.max(1, Math.round(Number(el.getAttribute('data-page')) || 1));
          if (!pageKey) break;
          /* v4.6.19 — 다시 그리면 누른 버튼은 문서에서 떨어져 나간다.
             그 전에 카드(목록 틀)를 잡아 두고, 그 카드 위로 올려 준다.
             (잡지 않으면 페이지가 짧아질 때 화면이 맨 끝(푸터)으로 튀었다) */
          var pageCard = el.closest ? el.closest('.card') : null;
          if (!ui.pages) ui.pages = {};
          ui.pages[pageKey] = wantPage;
          refreshAdminList(pageKey);
          scrollAdminCardTop(pageCard || el);
          break;
        }
        case 'set-admin': {
          var target = (state.adminMembers || []).filter(function (x) { return String(x.id) === String(id); })[0];
          if (!target) { toast('대상 회원을 찾을 수 없어요', 'err'); break; }
          var makeAdmin = el.getAttribute('data-make') === '1';
          confirmDialog({
            title: makeAdmin ? '관리자를 지정할까요?' : '관리자 권한을 해제할까요?',
            message: '<b>' + h(target.nickname || '회원') + '</b>' + (target.email ? ' (' + h(target.email) + ')' : '') +
              (makeAdmin
                ? ' 님에게 관리자 권한을 줍니다. 회원·판·쿠폰 관리 화면 전체를 쓸 수 있게 돼요.'
                : ' 님의 관리자 권한을 거둡니다. 바로 [관리자] 화면이 닫혀요.'),
            confirmLabel: makeAdmin ? '관리자 지정' : '관리자 해제',
            danger: !makeAdmin
          }).then(function (ok) {
            if (!ok) return;
            Backend.setUserAdmin(id, makeAdmin).then(function () {
              toast((makeAdmin ? '관리자로 지정했어요: ' : '관리자 권한을 해제했어요: ') + (target.nickname || target.email || ''), 'ok');
              if (Backend.mode === 'supabase') ensureAdminData(true);
              else renderMembersTab();
            }).catch(function (e) { toast(errMsg(e), 'err'); });
          });
          break;
        }
        case 'revoke-open': openRevokeModal(id, 0); break;
        case 'points-open': openPointsModal(id); break;
        case 'points-mode':
          if (!ui.points) break;
          ui.points.mode = el.getAttribute('data-mode') === 'deduct' ? 'deduct' : 'grant';
          refreshPointsForm();
          break;
        case 'points-quick': {
          if (!ui.points) break;
          ui.points.amount = Math.max(0, Math.round(Number(el.getAttribute('data-amount')) || 0));
          var amtBox = $('form[data-form="points"] input[name="amount"]');
          if (amtBox) amtBox.value = String(ui.points.amount);
          refreshPointsForm();
          break;
        }
        case 'revoke-preset':
          if (ui.revoke) { ui.revoke.qty = Number(el.getAttribute('data-qty')) || 1; renderRevokePicker(); }
          break;
        case 'revoke-next': renderRevokeConfirm(); break;
        case 'revoke-back': renderRevokePicker(); break;
        case 'revoke-confirm': runRevoke(); break;

        case 'new-board': openBoardEditor(null); break;
        case 'edit-board': openBoardEditor(id); break;
        case 'duplicate-board': openBoardEditor(null, { duplicate: getBoard(id) }); break;
        case 'reset-board': resetBoardFlow(id); break;
        case 'delete-board': deleteBoardFlow(id); break;
        case 'clear-all-boards': clearAllBoardsFlow(); break;
        case 'pick-image': {
          var form0 = boardFormOf(el);
          var scope = el.closest('.field') || el.closest('.tier-row') || form0;
          var fileInput = scope ? scope.querySelector('input[type="file"][data-upload="' + el.getAttribute('data-upload') + '"]') : null;
          if (fileInput) fileInput.click();
          break;
        }
        case 'kuji-import': kujiImportFlow(); break;
        case 'tier-fill-point': fillPointTier(); break;
        case 'reconnect-backend': reconnectBackend(); break;

        case 'copy-hash': { var b = getBoard(ui.fairnessBoardId) || state.boards[0]; if (b) copyText(b.seedHash, '봉인 해시를 복사했어요'); break; }
        case 'copy-seed': { var b2 = getBoard(ui.fairnessBoardId) || state.boards[0]; if (b2 && b2.seed) copyText(b2.seed, '시드를 복사했어요'); else toast('판이 종료되면 시드가 공개됩니다.'); break; }
        case 'fill-seed': {
          var b3 = getBoard(ui.fairnessBoardId) || state.boards[0];
          var seedInput = $('#verifySeed');
          if (b3 && seedInput && b3.seed) { seedInput.value = b3.seed; seedInput.focus(); toast('공개된 시드를 넣었어요. 계산을 눌러보세요.'); }
          else toast('판이 종료되면 시드가 공개됩니다.');
          break;
        }
        case 'copy-code': copyText(el.getAttribute('data-code'), '코드를 복사했어요'); break;
        case 'copy-reset-sql': copyText(RESET_BOARD_SQL, 'SQL을 복사했어요. Supabase SQL Editor 에 붙여넣고 Run 해 주세요.'); break;
        case 'copy-gen-all': if (ui.lastGen) copyText(ui.lastGen.codes.join('\n'), fmt(ui.lastGen.codes.length) + '개 코드를 복사했어요'); break;
        case 'copy-gen-sms':
          if (ui.lastGen) copyText(ui.lastGen.codes.map(function (c) {
            var qn = Number(ui.lastGen.qty) || 1;
            return qn > 1
              ? '[쿠지킹] 교환 코드 ' + c + ' (' + qn + '장) — kujiking.co.kr 에서 코드를 한 번 넣으면 뽑기권 ' + qn + '장이 한 번에 들어옵니다.'
              : '[쿠지킹] 교환 코드 ' + c + ' — kujiking.co.kr 에서 번호를 선택하고 코드를 입력해 주세요.';
          }).join('\n'), '문자 발송용 문구를 복사했어요');
          break;
        case 'download-gen':
          if (ui.lastGen) download('kujiking-codes-' + Date.now() + '.csv', '\ufeffcode,qty\r\n' + ui.lastGen.codes.map(function (c) { return c + ',' + (Number(ui.lastGen.qty) || 1); }).join('\r\n'), 'text/csv;charset=utf-8');
          break;
        case 'download-point-converts': {
          /* v4.4.29 — 포인트 전환(인형 미출고) 내역을 시트에서 바로 보도록 CSV 로 내려준다 */
          var pcCell = function (v) {
            var s = String(v == null ? '' : v);
            return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          };
          var pcLines = ['판,등급,상품명,번호,회원,연락처,이메일,전환포인트,전환시각'];
          (state.adminPointConverts || []).forEach(function (r) {
            var pcb = getBoard(r.boardId);
            var pcNo = String(r.grade || '').toUpperCase() === 'LAST' ? '라스트원' : (r.n == null ? '' : r.n);
            pcLines.push([
              pcCell(pcb ? pcb.title : '삭제된 판'),
              pcCell(String(r.grade || '').toUpperCase() === 'LAST' ? 'LAST' : gradeLetter(r.grade)),
              pcCell(r.tierLabel || ''), pcCell(pcNo), pcCell(r.nickname || ''), pcCell(r.phone || ''),
              pcCell(r.email || ''), Number(r.points) || 0, pcCell(r.at || '')
            ].join(','));
          });
          download('kujiking-point-converts-' + Date.now() + '.csv', '\ufeff' + pcLines.join('\r\n'), 'text/csv;charset=utf-8');
          break;
        }
        case 'download-codes': {
          /* v4.4.53 — 사용자(닉네임·연락처)도 함께 내려받는다 */
          var csvCell = function (v) {
            var s = String(v == null ? '' : v);
            return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          };
          var rows = ['code,board,qty,status,user_name,user_contact,created_at,used_at,ticket'];
          state.codes.forEach(function (c) {
            var bb = c.boardId ? getBoard(c.boardId) : null;
            var ui2 = codeUserInfo(c);
            rows.push([
              csvCell(c.code), csvCell(bb ? bb.title : '모든 판'), (Number(c.qty) || 1),
              (c.usedAt ? 'used' : 'unused'),
              csvCell(ui2 ? (ui2.nickname || '') : ''), csvCell(ui2 ? (ui2.phone || ui2.email || '') : ''),
              csvCell(c.createdAt), csvCell(c.usedAt || ''), csvCell(c.usedN || '')
            ].join(','));
          });
          download('kujiking-codes-all-' + Date.now() + '.csv', '\ufeff' + rows.join('\r\n'), 'text/csv;charset=utf-8');
          break;
        }
        case 'gen-codes': generateCodesFlow(Number(el.getAttribute('data-count')) || 1); break;
        case 'gen-qty': setGenQty(el.getAttribute('data-qty')); break;
        case 'bulk-go-draw': {
          var gb = id ? getBoard(id) : null;
          closeModal();
          if (gb) {
            ui.boardId = gb.id;
            if (location.hash !== '#/board/' + gb.id) location.hash = '#/board/' + gb.id;
            else renderBoard();
          } else if (ui.view !== 'board') {
            /* 모든 판 코드 — 판을 고르러 뽑기판 목록으로 */
            location.hash = '#/board';
          }
          setTimeout(function () {
            var grid = $('#ticketGrid');
            if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }, 180);
          break;
        }
        case 'revoke-code': revokeCodeFlow(el.getAttribute('data-code')); break;
        case 'pc-view': {
          ui.pcView = el.getAttribute('data-view') === 'recent' ? 'recent' : 'member';
          resetPage('pointConverts');
          resetPage('pointConvertMembers');
          renderPointConverts();
          break;
        }
        /* v4.5.24 — 💳 카드결제·쿠폰: 기간 바꾸기 · 새로고침 · 결제번호 복사 */
        case 'cardpay-range': {
          var rng = el.getAttribute('data-range');
          ui.cardPayRange = (rng === '7d' || rng === 'all') ? rng : 'today';
          ui.cardPayLimit = 30;   /* v4.5.98 — 기간을 바꾸면 목록은 다시 30건부터 */
          renderCardPayTab();
          break;
        }
        /* v4.5.33 — 내역 종류: 전체 / 카드결제 / 교환코드 */
        case 'cardpay-filter': {
          var flt = el.getAttribute('data-filter');
          ui.cardPayFilter = (flt === 'pay' || flt === 'code') ? flt : 'all';
          ui.cardPayLimit = 30;   /* v4.5.98 — 필터를 바꾸면 목록은 다시 30건부터 */
          renderCardPayTab();
          break;
        }
        /* v4.5.98 — 💳 카드결제·쿠폰 내역 30건 더 보기 */
        case 'cardpay-more': {
          ui.cardPayLimit = (Number(ui.cardPayLimit) || 30) + 30;
          renderCardPayTab();
          break;
        }
        /* v4.6.0 — 👥 관리자 회원 탭 30명 더 보기 */
        case 'members-more': {
          ui.memberLimit = (Number(ui.memberLimit) || 30) + 30;
          renderMembersTab();
          break;
        }
        case 'cardpay-refresh': {
          if (ui.cardPayBusy) break;
          ui.cardPayBusy = true;
          ui.cardPayLimit = 30;   /* v4.5.98 — 새로고침 뒤에는 30건부터 */
          renderCardPayTab();
          Backend.loadAdminCardPayments().then(function () {
            ui.cardPayBusy = false;
            state.adminCardPayError = '';
            renderCardPayTab();
            toast('카드결제·쿠폰 내역을 새로 불러왔어요');
          }).catch(function (e) {
            ui.cardPayBusy = false;
            state.adminCardPayError = errMsg(e);
            renderCardPayTab();
            toast(errMsg(e), 'err');
          });
          break;
        }
        case 'cardpay-copy': copyText(id || '', '결제번호를 복사했어요'); break;
        case 'cardpay-cancel': cardPayCancelFlow(id || ''); break;
        case 'pc-toggle-member': {
          var pcUser = el.getAttribute('data-user');
          if (pcUser) {
            ui.pcOpen = ui.pcOpen || {};
            ui.pcOpen[pcUser] = !ui.pcOpen[pcUser];
          }
          renderPointConverts();
          break;
        }

        case 'tier-add': {
          var rowsBox = $('#tierRows');
          if (!rowsBox) break;
          var used = readTierRows().map(function (r) { return r.grade; });
          var next = GRADES.filter(function (g) { return used.indexOf(g) === -1; })[0] || 'AA';
          rowsBox.insertAdjacentHTML('beforeend', tierRowsHTML([{ grade: next, label: '', count: 0, points: 0 }]));
          updateTierSummary();
          break;
        }
        case 'tier-add-point': {
          var pBox = $('#tierRows');
          if (!pBox) break;
          if (readTierRows().some(function (r) { return String(r.grade).toUpperCase() === 'P'; })) {
            toast('P상은 이미 있어요. 수량만 고치면 됩니다.', 'err');
            break;
          }
          var rows = readTierRows();
          var sum = rows.reduce(function (s, r) { return s + (isNaN(r.count) ? 0 : r.count); }, 0);
          var totalT = Number(($('input[name="tickets"]') || {}).value || 0);
          var rest = Math.max(0, totalT - sum);
          var addReward = pointRewardOf({ price: Number(($('form[data-form="board-form"] input[name="price"]') || {}).value || 0) });
          pBox.insertAdjacentHTML('beforeend', tierRowsHTML([{ grade: 'P', label: pointLabelFor(addReward), count: rest, points: addReward, pointOnly: true }]));
          updateTierSummary();
          break;
        }
        case 'tier-remove': {
          var row = el.closest('.tier-row');
          if (row) row.remove();
          updateTierSummary();
          break;
        }
        case 'seed-regen': {
          var seedField = $('form[data-form="board-form"] input[name="seed"]');
          if (seedField) { seedField.value = randomSeed(); toast('새 시드를 만들었어요. 저장하면 기존 내역이 초기화됩니다.'); }
          break;
        }
        case 'export-data': exportData(); break;
        case 'wipe-data': wipeData(); break;
        case 'admin-logout':
          if (Backend.mode === 'supabase') { logout(); }
          renderAdmin();
          toast('로그아웃했어요');
          break;
        default: break;
      }
    });

    /* ---------- 폼 ---------- */
    document.addEventListener('submit', async function (e) {
      var form = e.target;
      if (!form || !form.getAttribute) return;
      var type = form.getAttribute('data-form');
      if (!type) return;
      e.preventDefault();

      if (type === 'code-strip') {
        var board = getBoard(ui.boardId) || firstBoard();
        var value = fieldValue(form, 'code');
        if (!board) { toast('판매 중인 판이 없어요', 'err'); return; }
        var stripBtn = form.querySelector('button[type="submit"]');
        var stripErr = form.querySelector('[data-role="code-error"]');
        var stripReset = function (msg) {
          if (stripErr) stripErr.textContent = msg || '';
          if (stripBtn) { stripBtn.removeAttribute('aria-disabled'); stripBtn.textContent = '코드 확인'; }
        };
        stripReset('');
        if (stripBtn) { stripBtn.setAttribute('aria-disabled', 'true'); stripBtn.textContent = '확인 중…'; }
        var stripOut = await resolveCodeEntry(value, { boardId: board.id });
        if (stripOut.status === 'single' || stripOut.status === 'legacy') {
          /* 코드에 대상 판이 있으면 그 판으로 데려간다 */
          var targetBoard = (stripOut.boardId && getBoard(stripOut.boardId)) || board;
          ui.pendingCode = value;
          closeModal();
          if (location.hash !== '#/board/' + targetBoard.id) location.hash = '#/board/' + targetBoard.id;
          else renderBoard();
          setTimeout(function () {
            toast((targetBoard.id !== board.id
              ? '이 코드는 「' + targetBoard.title + '」 전용이에요. 번호를 선택하세요.'
              : '코드 확인 완료! 번호를 선택하세요.')
              + (stripOut.bonusPoints > 0 ? ' (배송비 결제분 ' + fmt(stripOut.bonusPoints) + 'P도 함께 적립돼요)' : ''), 'ok');
          }, 120);
          return;
        }
        if (stripOut.status === 'granted') { openBulkGrantedModal(stripOut.qty, stripOut.boardId, stripOut.already, stripOut.bonusPoints); return; }
        if (stripOut.status === 'login') {
          stripReset('');
          openAuthModal('login');
          toast('이 코드는 ' + fmt(stripOut.qty) + '장 코드예요. 로그인하면 ' + fmt(stripOut.qty) + '장이 한 번에 들어옵니다.', 'ok');
          return;
        }
        stripReset(stripOut.message);
        return;
      }

      /* v4.5.67 — 관리자: 회원에게 쪽지 발송 */
      if (type === 'send-note') { sendNoteFlow(form); return; }
      if (type === 'login') { doLogin(form); return; }
      if (type === 'reset-pw') { doResetPassword(form); return; }
      if (type === 'signup') { doSignup(form); return; }
      if (type === 'change-password') { doChangePassword(form); return; }
      if (type === 'recovery-pw') { doRecoveryPassword(form); return; }

      if (type === 'draw-code') {
        var d = ui.draw;
        if (!d) return;
        var board2 = getBoard(d.boardId);
        if (!board2) return;
        var raw = fieldValue(form, 'code');
        var err2 = form.querySelector('[data-role="code-error"]');
        var codeBtn = form.querySelector('button[type="submit"]');
        if (err2) err2.textContent = '';
        if (!normalizeCode(raw)) { if (err2) err2.textContent = '교환 코드를 입력해 주세요.'; return; }
        if (codeBtn) { codeBtn.setAttribute('aria-disabled', 'true'); codeBtn.textContent = '확인 중…'; }
        var codeOut = await resolveCodeEntry(raw, { boardId: board2.id });
        if (codeBtn) { codeBtn.removeAttribute('aria-disabled'); codeBtn.textContent = '코드 확인'; }
        if (!ui.draw || ui.draw !== d) return;
        if (codeOut.status === 'single' || codeOut.status === 'legacy') {
          if (codeOut.boardId && codeOut.boardId !== board2.id) {
            var ob3 = getBoard(codeOut.boardId);
            if (err2) err2.textContent = '이 코드는 다른 판(' + (ob3 ? ob3.title : '삭제된 판') + ') 전용이에요. 그 판에서 번호를 골라 주세요.';
            return;
          }
          enterPeel({ code: raw });
          return;
        }
        if (codeOut.status === 'granted') {
          /* 코드의 판이 지금 보는 판과 다르면 그 판으로 데려간다 */
          if (codeOut.boardId && codeOut.boardId !== board2.id) {
            var gb3 = codeOut.boardId ? getBoard(codeOut.boardId) : null;
            ui.draw = null;
            closeModal();
            if (gb3) location.hash = '#/board/' + gb3.id;
            toast('뽑기권 ' + fmt(codeOut.qty) + '장이 지급됐어요. 「' + (gb3 ? gb3.title : '판') + '」에서 쓸 수 있어요.', 'ok');
            return;
          }
          /* 방금 들어온 뽑기권이 보이도록 뽑기 창을 결제 수단 선택으로 되돌린다 */
          ui.draw = { boardId: board2.id, n: d.n, step: 'source', busy: false };
          renderDrawModal();
          toast('뽑기권 ' + fmt(codeOut.qty) + '장이 지급됐어요. 뽑기권으로 뽑아 주세요.', 'ok');
          return;
        }
        if (codeOut.status === 'login') {
          openAuthModal('login');
          toast('이 코드는 ' + fmt(codeOut.qty) + '장 코드예요. 로그인하면 ' + fmt(codeOut.qty) + '장이 한 번에 들어옵니다.', 'ok');
          return;
        }
        if (err2) err2.textContent = codeOut.message;
        return;
      }

      if (type === 'multi-code') {
        var md = ui.draw;
        if (!md || !md.batch) return;
        var mErr = form.querySelector('[data-role="code-error"]');
        var mBtn = form.querySelector('button[type="submit"]');
        var mRaw = fieldValue(form, 'code');
        if (mErr) mErr.textContent = '';
        if (!normalizeCode(mRaw)) { if (mErr) mErr.textContent = '교환 코드를 입력해 주세요.'; return; }
        if (mBtn) { mBtn.setAttribute('aria-disabled', 'true'); mBtn.textContent = '확인 중…'; }
        var mOut = await resolveCodeEntry(mRaw, { boardId: md.boardId });
        if (mBtn) { mBtn.removeAttribute('aria-disabled'); mBtn.textContent = '코드로 ' + md.count + '장 뽑기'; }
        if (!ui.draw || ui.draw !== md) return;
        if (mOut.status === 'granted') {
          if (mOut.boardId && mOut.boardId !== md.boardId) {
            var gb4 = getBoard(mOut.boardId);
            ui.draw = null;
            closeModal();
            if (gb4) location.hash = '#/board/' + gb4.id;
            toast('뽑기권 ' + fmt(mOut.qty) + '장이 지급됐어요. 「' + (gb4 ? gb4.title : '판') + '」에서 쓸 수 있어요.', 'ok');
            return;
          }
          md.step = 'source';
          renderDrawModal();
          toast('뽑기권 ' + fmt(mOut.qty) + '장이 지급됐어요. 위의 뽑기권 버튼으로 뽑아 주세요.', 'ok');
          return;
        }
        if (mOut.status === 'login') {
          openAuthModal('login');
          toast('이 코드는 ' + fmt(mOut.qty) + '장 코드예요. 로그인하면 ' + fmt(mOut.qty) + '장이 한 번에 들어옵니다.', 'ok');
          return;
        }
        if (mOut.status === 'single' || mOut.status === 'legacy') {
          if (mErr) mErr.textContent = '이 코드는 1장 코드예요. 1장씩 뽑기에서 번호를 골라 코드를 넣어 주세요.';
          return;
        }
        if (mErr) mErr.textContent = mOut.message;
        return;
      }

      if (type === 'verify-hash') { verifyHash(fieldValue(form, 'seed')); return; }
      if (type === 'verify-ticket') { verifyTicket(fieldValue(form, 'seed'), fieldValue(form, 'ticket')); return; }

      if (type === 'save-youtube') {
        var ytErr = $('#ytLiveError');
        if (ytErr) ytErr.textContent = '';
        var ytUrl = fieldValue(form, 'url').trim();
        var ytCheckbox = form.querySelector('input[name="enabled"]');
        var ytEnabled = !!(ytCheckbox && ytCheckbox.checked);
        if (ytUrl && !youtubeLiveTarget(ytUrl)) {
          if (ytErr) ytErr.textContent = '주소를 확인해 주세요. 예: @kujiking 또는 https://www.youtube.com/@kujiking/live';
          return;
        }
        var ytSaveBtn = form.querySelector('button[type="submit"]');
        if (ytSaveBtn) { ytSaveBtn.setAttribute('aria-disabled', 'true'); ytSaveBtn.textContent = '저장 중…'; }
        saveYoutubeLive(ytUrl, ytEnabled).then(function (where) {
          if (ytSaveBtn) { ytSaveBtn.removeAttribute('aria-disabled'); ytSaveBtn.textContent = '저장'; }
          renderHeader();
          renderYoutubeSettings();
          toast(where === 'server' ? '유튜브 라이브 설정을 저장했어요 · 모든 방문자에게 바로 적용됩니다' : '유튜브 라이브 설정을 저장했어요', 'ok');
        }).catch(function (e7) {
          if (ytSaveBtn) { ytSaveBtn.removeAttribute('aria-disabled'); ytSaveBtn.textContent = '저장'; }
          if (ytErr) ytErr.textContent = '서버에 저장하지 못했어요: ' + errMsg(e7) + ' 아래 SQL을 Supabase SQL Editor에서 실행해 주세요.';
          var sqlBox = $('#ytLiveSql');
          if (sqlBox) { sqlBox.open = true; renderYoutubeSettings(); }
        });
        return;
      }

      if (type === 'save-cs') {
        var csErr = $('#csError');
        if (csErr) csErr.textContent = '';
        var csUrl = fieldValue(form, 'kakao').trim();
        var csNotice = fieldValue(form, 'shipping').replace(/\s+/g, ' ').trim();
        if (csUrl && !kakaoTarget(csUrl)) {
          if (csErr) csErr.textContent = '카카오톡 채널 주소를 확인해 주세요. 예: https://pf.kakao.com/_xnxhmvX/chat';
          return;
        }
        if (csNotice.length > 160) {
          if (csErr) csErr.textContent = '배송비 안내는 160자 이내로 적어 주세요.';
          return;
        }
        var csSaveBtn = form.querySelector('button[type="submit"]');
        if (csSaveBtn) { csSaveBtn.setAttribute('aria-disabled', 'true'); csSaveBtn.textContent = '저장 중…'; }
        saveCsSettings(csUrl, csNotice).then(function (where) {
          if (csSaveBtn) { csSaveBtn.removeAttribute('aria-disabled'); csSaveBtn.textContent = '저장'; }
          renderHeader();
          renderCsSettings();
          if (ui.view === 'my') renderMy();
          if (ui.view === 'board') renderView();
          if (ui.view === 'fairness') renderView();
          toast(where === 'server' ? '고객센터·배송비 설정을 저장했어요 · 모든 방문자에게 바로 적용됩니다' : '고객센터·배송비 설정을 저장했어요', 'ok');
        }).catch(function (e8) {
          if (csSaveBtn) { csSaveBtn.removeAttribute('aria-disabled'); csSaveBtn.textContent = '저장'; }
          if (csErr) csErr.textContent = '서버에 저장하지 못했어요: ' + errMsg(e8) + ' 아래 SQL을 Supabase SQL Editor에서 실행해 주세요.';
          var csSqlBox = $('#csSql');
          if (csSqlBox) { csSqlBox.open = true; renderCsSettings(); }
        });
        return;
      }

      if (type === 'board-form') { saveBoardForm(form); return; }

      /* v4.4.52 — 마이페이지 › 기본 배송지 저장 */
      if (type === 'my-address') {
        var aerr = form.querySelector('[data-role="addr-error"]');
        if (aerr) aerr.textContent = '';
        var arec = {
          recipient: fieldValue(form, 'recipient').trim(),
          phone: fieldValue(form, 'phone').trim(),
          postcode: fieldValue(form, 'postcode').trim(),
          address: fieldValue(form, 'address').trim(),
          detail: fieldValue(form, 'detail').trim(),
          memo: fieldValue(form, 'memo').trim()
        };
        if (!arec.recipient || !arec.phone || !arec.address) {
          if (aerr) aerr.textContent = '받는 사람·연락처·주소를 모두 입력해 주세요.';
          return;
        }
        var abtn = form.querySelector('button[type="submit"]');
        if (abtn) { abtn.setAttribute('aria-disabled', 'true'); abtn.textContent = '저장 중…'; }
        saveDefaultAddress(arec).then(function (ar) {
          if (abtn) { abtn.removeAttribute('aria-disabled'); abtn.textContent = '기본 배송지 저장'; }
          renderMyAddress();
          toast((ar && ar.ok) ? '기본 배송지로 저장했어요. 배송 신청할 때 자동으로 채워집니다.' : '이 기기에 저장했어요. 배송 신청할 때 자동으로 채워집니다.', 'ok');
        });
        return;
      }

      if (type === 'delivery') {
        var derr = form.querySelector('[data-role="delivery-error"]');
        if (derr) derr.textContent = '';
        /* v4.6.26 — 택배사 개인정보 제3자 제공 동의(필수) */
        if (!deliveryConsentOk(form)) {
          if (derr) derr.textContent = '배송을 위해 택배사에 개인정보를 제공하는 것에 동의해 주세요. (필수)';
          markDeliveryConsentMissing(form);
          return;
        }
        var uDel = me();
        var balDel = Number(uDel && uDel.points || 0);
        var saveAddrD = !!(form.querySelector('input[name="saveAddr"]') && form.querySelector('input[name="saveAddr"]').checked);
        /* v4.4.52 — 기존 출고 대기 배송에 합배송(추가 차감 0P, 포인트 부족해도 신청 가능) */
        var mergeIdD = form.getAttribute('data-merge-id') || '';
        if (mergeIdD && mergeModeOn(form)) {
          var mbtnD = form.querySelector('button[type="submit"]');
          if (mbtnD) { mbtnD.setAttribute('aria-disabled', 'true'); mbtnD.textContent = '합배송 담는 중…'; }
          var mInfoD = {
            recipient: fieldValue(form, 'recipient').trim(), phone: fieldValue(form, 'phone').trim(),
            postcode: fieldValue(form, 'postcode').trim(), address: fieldValue(form, 'address').trim(),
            detail: fieldValue(form, 'detail').trim(), memo: fieldValue(form, 'memo').trim()
          };
          Backend.requestDeliveryMerge([form.getAttribute('data-id')], mergeIdD).then(function (mDone) {
            if (saveAddrD && mInfoD.address) saveDefaultAddress(mInfoD);
            closeModal();
            ui.myTab = 'inventory';
            renderAll();
            toast('📦 기존 출고 대기 배송에 합배송으로 담았어요. 추가 배송비는 없고, 출고되면 운송장이 표시됩니다.', 'ok');
          }).catch(function (e5) {
            if (derr) derr.textContent = errMsg(e5);
            if (mbtnD) { mbtnD.removeAttribute('aria-disabled'); mbtnD.textContent = '기존 배송에 합배송 · 0P'; }
          });
          return;
        }
        var info = {
          recipient: fieldValue(form, 'recipient').trim(),
          phone: fieldValue(form, 'phone').trim(),
          postcode: fieldValue(form, 'postcode').trim(),
          address: [fieldValue(form, 'address').trim(), fieldValue(form, 'detail').trim()].filter(Boolean).join(' '),
          detail: fieldValue(form, 'detail').trim(),
          memo: fieldValue(form, 'memo').trim()
        };
        if (!info.recipient || !info.phone || !info.address) {
          if (derr) derr.textContent = '받는 사람·연락처·주소를 모두 입력해 주세요.';
          return;
        }
        /* v4.5.0 — 택배비 4,000원: 카드결제(부분 포인트 사용) 또는 포인트 전액 */
        submitDeliveryPay(form, 'single', [form.getAttribute('data-id')], info, saveAddrD);
        return;
      }

      if (type === 'batch-delivery') {
        var berr = form.querySelector('[data-role="delivery-error"]');
        if (berr) berr.textContent = '';
        /* v4.6.26 — 택배사 개인정보 제3자 제공 동의(필수) */
        if (!deliveryConsentOk(form)) {
          if (berr) berr.textContent = '배송을 위해 택배사에 개인정보를 제공하는 것에 동의해 주세요. (필수)';
          markDeliveryConsentMissing(form);
          return;
        }
        var uBatch = me();
        var balBatch = Number(uBatch && uBatch.points || 0);
        var saveAddrB = !!(form.querySelector('input[name="saveAddr"]') && form.querySelector('input[name="saveAddr"]').checked);
        var batchIds = String(form.getAttribute('data-ids') || '').split(',').filter(Boolean);
        if (!batchIds.length) {
          if (berr) berr.textContent = '합배송으로 보낼 상품을 다시 선택해 주세요.';
          return;
        }
        /* v4.4.52 — 기존 출고 대기 배송에 합배송(추가 차감 0P) */
        var mergeIdB = form.getAttribute('data-merge-id') || '';
        if (mergeIdB && mergeModeOn(form)) {
          var mbtnB = form.querySelector('button[type="submit"]');
          if (mbtnB) { mbtnB.setAttribute('aria-disabled', 'true'); mbtnB.textContent = '합배송 담는 중…'; }
          var mInfoB = {
            recipient: fieldValue(form, 'recipient').trim(), phone: fieldValue(form, 'phone').trim(),
            postcode: fieldValue(form, 'postcode').trim(), address: fieldValue(form, 'address').trim(),
            detail: fieldValue(form, 'detail').trim(), memo: fieldValue(form, 'memo').trim()
          };
          Backend.requestDeliveryMerge(batchIds, mergeIdB).then(function (mDone2) {
            if (saveAddrB && mInfoB.address) saveDefaultAddress(mInfoB);
            ui.selDraws = [];
            closeModal();
            ui.myTab = 'inventory';
            renderAll();
            var mcnt = Number(mDone2 && mDone2.count) || batchIds.length;
            toast('📦 기존 출고 대기 배송에 상품 ' + fmt(mcnt) + '건을 합배송으로 담았어요. 추가 배송비는 없습니다.', 'ok');
          }).catch(function (e6) {
            if (berr) berr.textContent = errMsg(e6);
            if (mbtnB) { mbtnB.removeAttribute('aria-disabled'); mbtnB.textContent = '기존 배송에 합배송 · 0P'; }
          });
          return;
        }
        var binfo = {
          recipient: fieldValue(form, 'recipient').trim(),
          phone: fieldValue(form, 'phone').trim(),
          postcode: fieldValue(form, 'postcode').trim(),
          address: [fieldValue(form, 'address').trim(), fieldValue(form, 'detail').trim()].filter(Boolean).join(' '),
          detail: fieldValue(form, 'detail').trim(),
          memo: fieldValue(form, 'memo').trim()
        };
        if (!binfo.recipient || !binfo.phone || !binfo.address) {
          if (berr) berr.textContent = '받는 사람·연락처·주소를 모두 입력해 주세요.';
          return;
        }
        /* v4.5.0 — 합배송도 택배비 4,000원 카드결제(부분 포인트 사용) 또는 포인트 전액 */
        submitDeliveryPay(form, 'batch', batchIds, binfo, saveAddrB);
        return;
      }

      if (type === 'goods-redeem') {
        var goErr = form.querySelector('[data-role="goods-error"]');
        var goItem = getGoodsItem(form.getAttribute('data-id'));
        var goInfo = {
          recipient: fieldValue(form, 'recipient').trim(),
          phone: fieldValue(form, 'phone').trim(),
          postcode: fieldValue(form, 'postcode').trim(),
          address: fieldValue(form, 'address').trim(),
          memo: fieldValue(form, 'memo').trim()
        };
        if (goErr) goErr.textContent = '';
        if (!goInfo.recipient || !goInfo.phone || !goInfo.address) {
          if (goErr) goErr.textContent = '받는 사람·연락처·주소를 모두 입력해 주세요.';
          return;
        }
        if (!goItem) { if (goErr) goErr.textContent = '굿즈를 찾을 수 없어요. 새로고침 후 다시 시도해 주세요.'; return; }
        var goBtn = form.querySelector('button[type="submit"]');
        var goLabel = goBtn ? goBtn.textContent : '';
        if (goBtn) { goBtn.setAttribute('aria-disabled', 'true'); goBtn.textContent = '교환 중…'; }
        Backend.redeemGoods(goItem.id, goInfo).then(function (res) {
          var order = (res && res.order) || res || {};
          /* Supabase RPC 는 snake_case 로 돌려준다 */
          if (res && res.item_name && !order.itemName) {
            order = {
              itemName: res.item_name, itemImage: res.item_image,
              points: res.points, pointsBalance: res.points_balance,
              address: res.address, status: res.status
            };
          }
          try { renderAll(); } catch (e) {}
          openGoodsDoneModal(order, goItem);
          toast('굿즈를 교환했어요!', 'ok');
        }).catch(function (e) {
          if (goErr) goErr.textContent = goodsErrText(e);
          if (goBtn) { goBtn.removeAttribute('aria-disabled'); goBtn.textContent = goLabel || '교환하기'; }
        });
        return;
      }

      if (type === 'goods-form') {
        var gErr = form.querySelector('[data-role="goods-error"]');
        var gName = fieldValue(form, 'name').trim();
        var gPoints = Number(fieldValue(form, 'points'));
        var gStock = Number(fieldValue(form, 'stock'));
        var gId = fieldValue(form, 'id').trim() || null;
        if (gErr) gErr.textContent = '';
        if (!gName) { if (gErr) gErr.textContent = '상품명을 입력해 주세요.'; return; }
        if (!(gPoints >= 1)) { if (gErr) gErr.textContent = '필요 포인트는 1P 이상 숫자로 넣어 주세요.'; return; }
        if (!(gStock >= 0)) { if (gErr) gErr.textContent = '재고 수량은 0 이상이어야 해요.'; return; }
        var gBtn = form.querySelector('button[type="submit"]');
        var gBtnLabel = gBtn ? gBtn.textContent : '';
        if (gBtn) { gBtn.setAttribute('aria-disabled', 'true'); gBtn.textContent = '저장 중…'; }
        Backend.saveGoodsItem({
          id: gId, name: gName, points: gPoints, stock: gStock,
          image: fieldValue(form, 'image').trim(),
          description: fieldValue(form, 'description').trim()
        }).then(function () {
          ui.goodsEditingId = null;
          if (gBtn) { gBtn.removeAttribute('aria-disabled'); gBtn.textContent = '등록하기'; }
          form.reset();
          renderGoodsTab();
          if (ui.view === 'goods') renderGoods();
          toast(gId ? '굿즈를 수정했어요' : '굿즈를 등록했어요', 'ok');
        }).catch(function (e) {
          if (gErr) gErr.textContent = goodsErrText(e);
          if (gBtn) { gBtn.removeAttribute('aria-disabled'); gBtn.textContent = gBtnLabel || '등록하기'; }
        });
        return;
      }

      if (type === 'goods-ship') {
        var gsId = form.getAttribute('data-id');
        /* v4.6.23 — 뽑기 배송과 합배송으로 묶인 주문은 '배송·출고' 카드에서 함께 출고한다 */
        var gsMerge = buildShipMergeIndex(state.adminDeliveries, state.adminGoodsOrders).byGoods[gsId];
        if (gsMerge && gsMerge.status !== '출고완료') {
          toast('이 굿즈는 배송·출고 탭의 합배송 카드에서 뽑기 상품과 함께 출고해 주세요', 'err');
          ui.adminTab = 'shipping';
          renderAdmin();
          return;
        }
        var gsCarrier = fieldValue(form, 'carrier');
        var gsTracking = fieldValue(form, 'tracking').trim();
        if (!gsTracking) return;
        var gsBtn = form.querySelector('button[type="submit"]');
        if (gsBtn) { gsBtn.setAttribute('aria-disabled', 'true'); gsBtn.textContent = '저장 중…'; }
        Backend.shipGoodsOrder(gsId, gsCarrier, gsTracking).then(function () {
          renderAdmin();
          toast('굿즈 출고 완료로 바꿨어요', 'ok');
        }).catch(function (e) {
          if (gsBtn) { gsBtn.removeAttribute('aria-disabled'); gsBtn.textContent = '출고 완료'; }
          toast(errMsg(e), 'err');
        });
        return;
      }

      if (type === 'grant') {
        var gerr = form.querySelector('[data-role="grant-error"]');
        var qtyG = Number(fieldValue(form, 'qty'));
        if (!(qtyG >= 1 && qtyG <= 100)) { if (gerr) gerr.textContent = '지급 수량은 1~100장 사이입니다.'; return; }
        var btnG = form.querySelector('button[type="submit"]');
        if (btnG) { btnG.setAttribute('aria-disabled', 'true'); btnG.textContent = '지급 중…'; }
        Backend.grantCoupons(ui.grantUserId, fieldValue(form, 'boardId') || null, qtyG, fieldValue(form, 'note').trim())
          .then(function () {
            closeModal();
            renderAdmin();
            renderHeader();
            toast(qtyG + '장의 뽑기권을 지급했어요', 'ok');
          })
          .catch(function (e4) {
            if (gerr) gerr.textContent = errMsg(e4);
            if (btnG) { btnG.removeAttribute('aria-disabled'); btnG.textContent = '지급하기'; }
          });
        return;
      }

      if (type === 'points') {
        var pt = ui.points;
        if (!pt) return;
        var ptErr = form.querySelector('[data-role="points-error"]');
        var ptAmt = Math.round(Number(fieldValue(form, 'amount')) || 0);
        if (!(ptAmt >= 1)) { if (ptErr) ptErr.textContent = '지급하거나 차감할 포인트를 1P 이상 입력해 주세요.'; return; }
        if (ptAmt > 1000000) { if (ptErr) ptErr.textContent = '한 번에 1,000,000P까지 반영할 수 있어요.'; return; }
        var ptDelta = pt.mode === 'deduct' ? -ptAmt : ptAmt;
        var ptAfter = (Number(pt.points) || 0) + ptDelta;
        if (ptAfter < 0) {
          if (ptErr) ptErr.textContent = '보유 포인트보다 많이 차감할 수 없습니다. (현재 ' + fmt(pt.points) + 'P)';
          return;
        }
        var ptReason = fieldValue(form, 'reason').trim();
        if (!ptReason) {
          if (ptErr) ptErr.textContent = '사유를 적어 주세요. 회원의 포인트 내역에 그대로 표시됩니다.';
          return;
        }
        var ptBtn = form.querySelector('button[type="submit"]');
        pt.amount = ptAmt;
        pt.reason = ptReason;
        confirmDialog({
          title: pt.mode === 'deduct' ? '포인트를 차감할까요?' : '포인트를 지급할까요?',
          message: '<b>' + h(pt.nickname) + '</b> 님의 포인트를 <b>' + (ptDelta > 0 ? '+' : '') + fmt(ptDelta) + 'P</b> ' +
            (pt.mode === 'deduct' ? '차감합니다.' : '지급합니다.') +
            '<br><span class="muted small">현재 ' + fmt(pt.points) + 'P → 반영 후 <b>' + fmt(ptAfter) + 'P</b>' +
              (ptReason ? ' · 사유: ' + h(ptReason) : '') + '</span>',
          confirmLabel: pt.mode === 'deduct' ? '차감' : '지급',
          danger: pt.mode === 'deduct'
        }).then(function (ok) {
          if (!ok) { renderPointsModal(); return; }   /* 취소하면 입력하던 내용 그대로 되돌아온다 */
          if (ptBtn) { ptBtn.setAttribute('aria-disabled', 'true'); ptBtn.textContent = '반영 중…'; }
          Backend.adjustUserPoints(pt.userId, ptDelta, ptReason).then(function (r) {
            var left = (r && r.points != null && !isNaN(Number(r.points))) ? Number(r.points) : ptAfter;
            var name = pt.nickname || '회원';
            ui.points = null;
            closeModal();
            renderAdmin();
            renderHeader();
            toast(name + ' 님에게 ' + (ptDelta > 0 ? '+' : '') + fmt(ptDelta) + 'P ' + (ptDelta > 0 ? '지급' : '차감') +
              ' 완료 (잔액 ' + fmt(left) + 'P)', 'ok');
          }).catch(function (e7) {
            /* 실패하면 넣었던 값을 그대로 살려 모달을 다시 열고 이유를 보여 준다 */
            renderPointsModal();
            var errBox = $('[data-role="points-error"]');
            if (errBox) errBox.textContent = errMsg(e7);
          });
        });
        return;
      }

      if (type === 'ship') {
        var carrier = fieldValue(form, 'carrier');
        var tracking = fieldValue(form, 'tracking').trim();
        if (!tracking) { toast('운송장 번호를 입력해 주세요', 'err'); return; }
        /* v4.6.23 — 굿즈가 함께 묶인 카드면 같은 송장으로 굿즈 주문도 같이 출고 처리 */
        var shipGoodsIds = String(form.getAttribute('data-goods-ids') || '').split(',').filter(function (gid) { return !!gid; })
          .map(function (gid) { return gid.trim(); });
        var btnS = form.querySelector('button[type="submit"]');
        var btnSLabel = btnS ? btnS.textContent : '출고 완료';
        if (btnS) { btnS.setAttribute('aria-disabled', 'true'); btnS.textContent = '처리 중…'; }
        var deliveryShipped = false;
        var goodsShipped = 0;
        Backend.shipDelivery(form.getAttribute('data-id'), carrier, tracking)
          .then(function () {
            deliveryShipped = true;
            if (!shipGoodsIds.length) return null;
            /* 하나씩 처리 — 중간에 하나가 실패해도 나머지는 그대로 결과를 알 수 있게 */
            return shipGoodsIds.reduce(function (chain, gid) {
              return chain.then(function () {
                return Backend.shipGoodsOrder(gid, carrier, tracking).then(function () { goodsShipped += 1; });
              });
            }, Promise.resolve());
          })
          .then(function () {
            renderAdmin();
            renderHeader();
            toast(shipGoodsIds.length
              ? '출고 완료로 처리했어요 — 뽑기 배송 + 굿즈 ' + goodsShipped + '건 (같은 송장)'
              : '출고 완료로 처리했어요', 'ok');
          })
          .catch(function (e6) {
            if (deliveryShipped) {
              /* 배송은 이미 출고완료로 바뀌었다 — 굿즈 처리 실패를 숨기지 않고 그대로 알린다 */
              renderAdmin();
              renderHeader();
              toast('뽑기 배송은 출고 완료로 바뀌었어요. 굿즈 주문 처리에 실패했어요' +
                (goodsShipped ? ' (' + goodsShipped + '건 완료)' : '') + ': ' + errMsg(e6), 'err');
            } else {
              toast(errMsg(e6), 'err');
              if (btnS) { btnS.removeAttribute('aria-disabled'); btnS.textContent = btnSLabel; }
            }
          });
        return;
      }
    });

    document.addEventListener('input', function (e) {
      /* v4.6.22 — 휴대폰 번호가 바뀌면 인증을 초기화한다(다른 번호로 받은 인증을 쓰지 못하게) */
      if (e.target.name === 'phone' && e.target.closest('form[data-form="signup"]')) {
        var nowDigits = String(e.target.value || '').replace(/[^0-9]/g, '');
        if (signupSms.phone && nowDigits !== signupSms.phone) {
          signupSms.token = '';
          signupSms.sentAt = 0;
          signupSms.expiresAt = 0;
          signupSms.cooldownUntil = 0;
          signupSmsStopTimer();
          var smsBox = e.target.closest('form').querySelector('[data-role="sms-verify"]');
          if (smsBox) smsBox.hidden = true;
          signupSmsSay(e.target.closest('form'), '번호를 바꾸면 인증을 다시 받아야 해요.', false);
          signupSmsRender();
        }
      }
      if (e.target.closest('form[data-form="signup"]') && e.target.name === 'email') {
        var noteEl = e.target.closest('form').querySelector('[data-role="signup-email-note"]');
        if (noteEl) {
          var bad = e.target.value.indexOf('@') !== -1 && !isAllowedSignupEmail(e.target.value);
          noteEl.classList.toggle('is-bad', bad);
          noteEl.textContent = bad ? SIGNUP_EMAIL_ERROR : SIGNUP_EMAIL_NOTE;
        }
      }
      if (e.target.closest('form[data-form="save-youtube"]')) updateYoutubePreview();
      if (e.target.closest('form[data-form="save-cs"]')) updateCsPreview();
      if (e.target.closest('#tierRows') || (e.target.name === 'tickets' && e.target.closest('form[data-form="board-form"]'))) updateTierSummary();
      if (e.target.name === 'price' && e.target.closest('form[data-form="board-form"]')) syncPointTierWithPrice();
      if (e.target.getAttribute('data-role') === 'tier-image') {
        var prev = e.target.closest('.tier-extra') && e.target.closest('.tier-extra').querySelector('[data-role="tier-thumb"]');
        if (prev) { var v = e.target.value.trim(); prev.innerHTML = v ? '<img src="' + escapeHtml(v) + '" alt="">' : ''; }
      }
      if (e.target.name === 'cover' && e.target.closest('form[data-form="board-form"]')) updateCoverPreview(e.target.closest('form'));
      if (e.target.name === 'image' && e.target.closest('form[data-form="goods-form"]')) refreshGoodsImage(e.target.closest('form'));
      if (e.target.id === 'codeSearch') { resetPage('codes'); renderCodesTable(); }
      /* v4.5.67 — 쪽지: 받는 회원 검색 */
      if (e.target.id === 'noteMemberSearch') { ui.noteQuery = e.target.value; renderNotePicker(); return; }
      if (e.target.id === 'genQty') {
        var gq = Math.max(1, Math.min(100, Math.round(Number(e.target.value) || 1)));
        ui.genQty = gq;
        $$('[data-action="gen-qty"]').forEach(function (b) {
          b.classList.toggle('is-on', Number(b.getAttribute('data-qty')) === gq);
        });
      }
      if (e.target.id === 'revokeQty') refreshRevokePicks(e.target.value);
      if (ui.points && e.target.closest('form[data-form="points"]')) {
        if (e.target.name === 'amount') {
          ui.points.amount = Math.max(0, Math.round(Number(e.target.value) || 0));
          refreshPointsForm();
        } else if (e.target.name === 'reason') {
          ui.points.reason = e.target.value;
        }
      }
      if (e.target.id === 'memberSearch') {
        ui.memberQuery = e.target.value;
        ui.memberLimit = 30;   /* v4.6.0 — 검색어를 바꾸면 목록은 다시 30명부터 */
        resetPage('members');
        clearTimeout(ui._memberTimer);
        ui._memberTimer = setTimeout(function () {
          if (Backend.mode === 'supabase') {
            Backend.loadAdmin().then(renderMembersTab).catch(function () {});
          } else {
            renderMembersTab();
          }
        }, 250);
      }
      if (e.target.id === 'pcSearch') {
        ui.pcQuery = e.target.value;
        resetPage('pointConverts');
        resetPage('pointConvertMembers');
        renderPointConverts();
      }
    });

    document.addEventListener('change', function (e) {
      if (e.target && e.target.matches && e.target.matches('input[type="file"][data-upload]')) {
        handleUploadFile(e.target);
        return;
      }
      /* v4.4.21 — 내 보관함 합배송 선택 */
      if (e.target && e.target.matches && e.target.matches('[data-pick]')) {
        var pickId = e.target.getAttribute('data-pick');
        var sel = ui.selDraws || (ui.selDraws = []);
        var at = sel.indexOf(pickId);
        if (e.target.checked && at === -1) sel.push(pickId);
        if (!e.target.checked && at !== -1) sel.splice(at, 1);
        syncBatchSelectionUI();
        return;
      }
      if (e.target && e.target.id === 'batchAll') {
        ui.selDraws = e.target.checked ? holdItems().map(function (d) { return d.id; }) : [];
        syncBatchSelectionUI();
        return;
      }
      /* v4.4.52 — 배송 신청 모달의 '기존 배송 건과 합배송 / 새 배송' 선택 */
      if (e.target && e.target.matches && e.target.matches('input[name="mergeMode"]')) {
        var mForm = e.target.closest ? e.target.closest('form[data-form="delivery"], form[data-form="batch-delivery"]') : null;
        if (mForm) { syncMergeMode(mForm); return; }
      }
      /* v4.5.0 — 카드결제 동의 체크 · 배송비 포인트 사용 체크 */
      if (e.target && e.target.id === 'payConsent') {
        payUi.consent = !!e.target.checked;
        return;
      }
      if (e.target && e.target.matches && e.target.matches('input[name="usePoints"]')) {
        var upForm = e.target.closest ? e.target.closest('form[data-form="delivery"], form[data-form="batch-delivery"]') : null;
        if (upForm) { syncDeliveryPay(upForm); }
        return;
      }
      /* v4.6.26 — 배송 개인정보 제3자 제공 동의 체크 시 빨간 안내를 지운다 */
      if (e.target && e.target.matches && e.target.matches('input[name="privacyConsent"]')) {
        var cForm = e.target.closest ? e.target.closest('form[data-form="delivery"], form[data-form="batch-delivery"]') : null;
        if (cForm) {
          var cLab = cForm.querySelector('[data-role="consent-label"]');
          if (cLab && cLab.classList) cLab.classList.remove('is-missing');
          var cErr = cForm.querySelector('[data-role="delivery-error"]');
          if (cErr && e.target.checked) cErr.textContent = '';
        }
        return;
      }
      if (e.target.id === 'fairBoardSelect') {
        ui.fairnessBoardId = e.target.value;
        var vr = $('#verifyResult'); if (vr) vr.hidden = true;
        var vt = $('#verifyTicketResult'); if (vt) vt.hidden = true;
        renderFairness();
        history.replaceState(null, '', '#/fairness/' + e.target.value);
      }
      if (e.target.id === 'winnersBoardFilter') { ui.winnersBoardId = e.target.value; renderWinners(); }
      if (e.target.id === 'boardSort') { ui.filters.sort = e.target.value; renderHome(); }
      if (e.target.id === 'codeFilter') { resetPage('codes'); renderCodesTable(); }
      if (e.target.id === 'revokeQty' && ui.revoke) e.target.value = ui.revoke.qty;
      if (e.target.matches && e.target.matches('[data-role="cover-preset"]')) {
        var cform = e.target.closest('form');
        var cinput = cform ? cform.querySelector('input[name="cover"]') : null;
        if (cinput) {
          if (e.target.value === '__url') { cinput.value = ''; cinput.focus(); }
          else cinput.value = e.target.value;
          updateCoverPreview(cform);
        }
      }
      if (e.target.id === 'importFile') {
        if (e.target.files && e.target.files[0]) importData(e.target.files[0]);
        e.target.value = '';
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target && e.target.id === 'kujiSrc') {
        e.preventDefault();
        kujiImportFlow();
        return;
      }
      /* v4.4.56 — 완판 감사 팝업이 떠 있으면 ESC 는 팝업부터 닫는다 */
      if (e.key === 'Escape' && gsPopupOpen()) {
        closeGsPopup();
        return;
      }
      /* 팝업 안에서 Tab 이 뒤 페이지로 빠져나가지 않게 */
      if (e.key === 'Tab' && gsPopupOpen() && gsPopup.el) {
        var pites = gsPopupFocusables();
        if (pites.length) {
          var pfirst = pites[0], plast = pites[pites.length - 1], pnow = document.activeElement;
          if (e.shiftKey && (pnow === pfirst || pnow === gsPopup.card)) { e.preventDefault(); plast.focus(); }
          else if (!e.shiftKey && pnow === plast) { e.preventDefault(); pfirst.focus(); }
        }
      }
      /* v4.4.58 — 상품 이미지 라이트박스: ESC 로 닫기, 썸네일에서 Enter/Space 로 열기 */
      if (e.key === 'Escape' && lightboxEl && !lightboxEl.hidden) {
        e.preventDefault();
        closeImageLightbox();
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') && e.target && e.target.getAttribute &&
          e.target.getAttribute('data-action') === 'zoom-image') {
        e.preventDefault();
        openImageLightbox(e.target);
        return;
      }
      if (e.key === 'Escape' && modalRoot && !modalRoot.hidden) {
        if (document.getElementById('postcodeLayer')) { closePostcodeLayer(); return; }
        if (confirmResolve) { var r = confirmResolve; confirmResolve = null; closeModal(); r(false); }
        else closeModal();
      }
    });

    var navToggle = $('#navToggle');
    if (navToggle) navToggle.addEventListener('click', function () {
      setMenu(!$('#mainNav').classList.contains('open'));
    });

    window.addEventListener('hashchange', route);

    /* 두 탭/창을 동시에 열어도 실시간처럼 동기화 */
    try {
      if (!channel && typeof BroadcastChannel === 'function') channel = new BroadcastChannel('kujiking-v2');
      if (channel) channel.onmessage = function () {
        if (Backend.mode !== 'local') return;
        var fresh = loadLocalStateSync();
        if (!fresh) return;
        state = normalizeLocalState(fresh);
        buildLocalViews();
        renderAll();
      };
    } catch (e) {}
    window.addEventListener('storage', function (e) {
      if (Backend.mode !== 'local' || e.key !== STATE_KEY) return;
      var fresh = loadLocalStateSync();
      if (!fresh) return;
      state = normalizeLocalState(fresh);
      buildLocalViews();
      renderAll();
    });

    /* 효과음 볼륨 슬라이더 (상단 설정 팝오버 · 개봉 화면) — 끌는 동안 바로 적용 */
    /* v4.5.0 — 수량 직접 입력 · 배송비 포인트 사용액 입력 */
    document.addEventListener('input', function (e) {
      var t = e.target;
      if (!t) return;
      if (t.getAttribute && t.getAttribute('data-role') === 'pay-qty-input') {
        var b = getBoard(ui.boardId);
        if (!b) return;
        var maxQ = Math.max(1, payQtyMax(b));
        var v = Math.round(Number(String(t.value).replace(/[^0-9]/g, '')) || 0);
        if (v > maxQ) { v = maxQ ; t.value = String(v); }
        payUi.qty = Math.max(1, Math.min(maxQ, v || 1));
        paintPayTotal(b);
        return;
      }
      if (t.name === 'usedPoints') {
        var f = t.closest ? t.closest('form[data-form="delivery"], form[data-form="batch-delivery"]') : null;
        if (f) syncDeliveryPay(f);
      }
    });

    document.addEventListener('input', function (e) {
      var r = e.target;
      if (!r || (r.id !== 'soundVolRange' && r.id !== 'peelVolume')) return;
      kujiSound.setVolume(Number(r.value) / 100);
    });
    document.addEventListener('change', function (e) {
      var r = e.target;
      if (!r || (r.id !== 'soundVolRange' && r.id !== 'peelVolume')) return;
      if (!kujiSound.isMuted()) { kujiSound.unlock(); kujiSound.test(false); }
    });
  }

  async function convertPointsFlow(drawId) {
    var d = (state.myDraws || []).filter(function (x) { return x.id === drawId; })[0];
    if (!d) return;
    var board = getBoard(d.boardId);
    var tier = board ? tierOf(board, d.grade) : null;
    var points = tier ? Number(tier.points || 0) : 0;
    var ok = await confirmDialog({
      title: '굿즈 포인트로 전환할까요?',
      message: '<b>' + h(d.tierLabel || '당첨 상품') + '</b>을(를) 배송 대신 <b>' + fmt(points) + 'P</b>로 바꿉니다.<br>전환 후에는 상품으로 받을 수 없어요.',
      confirmLabel: fmt(points) + 'P 전환'
    });
    if (!ok) return;
    try {
      await Backend.convertPoints(drawId);
      renderAll();
      toast(fmt(points) + 'P를 적립했어요', 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  async function resetBoardFlow(id) {
    var b = getBoard(id);
    if (!b) return;
    var sold = openedCount(b);
    var ok = await confirmDialog({
      title: '🔄 판매 초기화',
      message: '<b>' + h(b.title) + '</b><br><br>정말 이 판의 모든 판매 기록(티켓·보관함·배송요청)을 0건으로 초기화할까요?' +
        '<br><span class="muted small">지금 판매 ' + fmt(sold) + '/' + fmt(b.tickets) + '장 · 등급 배치와 시드는 그대로 남습니다.</span>',
      confirmLabel: '판매 초기화',
      danger: true
    });
    if (!ok) return;
    try {
      var res = await Backend.resetBoard(id);
      mapCache.clear();
      buildLocalViews();
      renderAll();
      renderAdmin();
      toast('판매 기록을 0건으로 초기화했어요', 'ok');
      if (res && res.rpcMissing) showResetSqlFallback();
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  /* 서버 함수 admin_reset_board 가 아직 없을 때: 한 번만 설치하면 되는 SQL 안내 */
  function showResetSqlFallback() {
    var cfg = Backend.config || {};
    var ref = supabaseProjectRef(cfg.SUPABASE_URL);
    var sqlUrl = ref ? 'https://supabase.com/dashboard/project/' + ref + '/sql/new' : 'https://supabase.com/dashboard';
    openModal(
      '<h2 class="modal-title" id="modalTitle">초기화는 완료했어요</h2>' +
      '<p class="modal-sub">관리자 권한으로 <b>이미 0건으로 초기화</b>했습니다. 앞으로도 버튼 한 번으로 안전하게 처리되도록, Supabase SQL Editor 에 아래 함수를 한 번만 설치해 주세요.</p>' +
      '<pre class="reset-sql">' + h(RESET_BOARD_SQL) + '</pre>' +
      '<div class="btn-row tight">' +
        '<button class="btn btn-primary btn-sm" data-action="copy-reset-sql">SQL 복사</button>' +
        '<a class="btn btn-outline btn-sm" href="' + sqlUrl + '" target="_blank" rel="noopener">SQL Editor 열기</a>' +
        '<a class="btn btn-outline btn-sm" href="https://github.com/pkn8238-source/Kujiking/blob/main/supabase/schema.sql" target="_blank" rel="noopener">schema.sql 보기</a>' +
      '</div>',
      { wide: true }
    );
  }

  /* P상 수량 자동 계산 — 전체 장수 − 실물 등급 합계 (포인트는 1장 가격의 10%) */
  function fillPointTier() {
    if (!$('#tierRows')) return;
    var form = $('form[data-form="board-form"]');
    var total = Number(($('form[data-form="board-form"] input[name="tickets"]') || {}).value || 0);
    var reward = pointRewardOf({ price: Number(($('form[data-form="board-form"] input[name="price"]') || {}).value || 0) });
    var rows = readTierRows();
    var realSum = rows.filter(function (r) { return String(r.grade).toUpperCase() !== 'P' && !r.pointOnly; })
      .reduce(function (s, r) { return s + (isNaN(r.count) ? 0 : r.count); }, 0);
    if (!(total > 0)) { toast('전체 장수를 먼저 입력해 주세요.', 'err'); return; }
    var need = total - realSum;
    if (need < 0) { toast('실물 등급 합계(' + fmt(realSum) + '장)가 전체 장수보다 많아요.', 'err'); return; }
    var pRow = $$('#tierRows .tier-row').filter(function (row) {
      var sel = row.querySelector('select[name="grade"]');
      return sel && String(sel.value).toUpperCase() === 'P';
    })[0];
    if (pRow) {
      var cnt = pRow.querySelector('input[name="count"]');
      if (cnt) cnt.value = need;
      var pts = pRow.querySelector('input[name="points"]');
      if (pts) pts.value = reward;
      var lb = pRow.querySelector('input[name="label"]');
      if (lb && /^굿즈\s*포인트/.test(lb.value)) lb.value = pointLabelFor(reward);
      var chk = pRow.querySelector('input[name="pointOnly"]');
      if (chk) chk.checked = true;
    } else if (need > 0) {
      $('#tierRows').insertAdjacentHTML('beforeend', tierRowsHTML([{ grade: 'P', label: pointLabelFor(reward), count: need, points: reward, pointOnly: true }]));
    }
    updateTierSummary();
    if (form) syncPointTierWithPrice();
    toast(need > 0 ? ('P상 ' + fmt(need) + '장(' + fmt(reward) + 'P)으로 맞췄어요') : 'P상이 필요 없어요 (남는 장수 0장)', 'ok');
  }

  /* 1장 가격을 바꾸면 P상 포인트(가격의 10%)도 같이 맞춘다 (v4.3.9) */
  function syncPointTierWithPrice() {
    var form = $('form[data-form="board-form"]');
    if (!form) return;
    var price = Number(fieldValue(form, 'price') || 0);
    if (!(price > 0)) return;
    var reward = pointRewardOf({ price: price });
    $$('#tierRows .tier-row').forEach(function (row) {
      var sel = row.querySelector('select[name="grade"]');
      var chk = row.querySelector('input[name="pointOnly"]');
      var isP = (sel && String(sel.value).toUpperCase() === 'P') || !!(chk && chk.checked);
      if (!isP) return;
      var pts = row.querySelector('input[name="points"]');
      if (pts) pts.value = reward;
      var lb = row.querySelector('input[name="label"]');
      if (lb && /^굿즈\s*포인트/.test(lb.value)) lb.value = pointLabelFor(reward);
    });
  }

  /* 🗑️ 모든 판 전체 비우기 — 두 번 확인 후 실행 */
  async function clearAllBoardsFlow() {
    var ok1 = await confirmDialog({
      title: '🗑️ 모든 판 전체 비우기',
      message: '<b>판 ' + fmt(state.boards.length) + '개</b>와 판매 기록·보관함·배송 요청을 모두 지웁니다.' +
        '<br><span class="muted small">회원 계정과 굿즈 포인트는 그대로 남습니다. 이 작업은 되돌릴 수 없어요.</span>',
      confirmLabel: '계속',
      danger: true
    });
    if (!ok1) return;
    var ok2 = await confirmDialog({
      title: '정말 전부 지울까요?',
      message: '손님 화면에서도 판이 모두 사라집니다.<br><br><b>정말로 전체 비우기를 실행할까요?</b>' +
        '<br><span class="muted small">마지막 확인입니다. 되돌릴 수 없어요.</span>',
      confirmLabel: '전체 비우기 실행',
      danger: true
    });
    if (!ok2) return;
    try {
      toast('전체 비우는 중…');
      await Backend.clearAllBoards();
      mapCache.clear();
      buildLocalViews();
      renderAll();
      renderAdmin();
      toast('모든 판과 기록을 비웠어요. 이제 새 판을 만들면 됩니다.', 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  /* 서버에 다시 연결 (빈 화면에서 재시도) */
  async function reconnectBackend() {
    var btn = $('[data-action="reconnect-backend"]');
    if (btn) { btn.setAttribute('aria-disabled', 'true'); btn.textContent = '다시 연결 중…'; }
    try {
      await Backend.init();
      if (Backend.mode === 'supabase') {
        state = emptyState();
        await Backend.refreshData();
        Backend.fallbackReason = '';
        Backend.fallbackDetail = '';
        Backend.justFellBack = false;
        state.loadError = '';
        renderAll();
        route();
        toast('서버에 연결했어요', 'ok');
      } else {
        state.loadError = '아직 서버에 연결하지 못했어요. 잠시 후 다시 눌러주세요.';
        renderAll();
        toast('아직 연결하지 못했어요', 'err');
      }
    } catch (e) {
      state.loadError = errMsg(e);
      renderAll();
      toast(errMsg(e), 'err');
    }
  }

  async function deleteBoardFlow(id) {    var b = getBoard(id);
    if (!b) return;
    var linked = state.codes.filter(function (c) { return c.boardId === b.id; }).length;
    var ok = await confirmDialog({
      title: '판을 삭제할까요?',
      message: '<b>' + h(b.title) + '</b>와 연결된 코드 ' + fmt(linked) + '개가 함께 삭제됩니다. 이 작업은 되돌릴 수 없어요.',
      confirmLabel: '삭제',
      danger: true
    });
    if (!ok) return;
    try {
      await Backend.deleteBoard(id);
      renderAll();
      renderAdmin();
      toast('판을 삭제했어요', 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  async function generateCodesFlow(count) {
    var target = $('#genBoard') ? $('#genBoard').value : '';
    var qty = genQtyValue();
    setGenQty(qty);
    try {
      var codes = await Backend.generateCodes(target || null, count, qty);
      ui.lastGen = { batch: uid('batch'), codes: codes, qty: qty, boardId: target || null, at: nowISO() };
      renderCodesTab();
      toast(count + '개 코드를 발급했어요 · 코드당 ' + fmt(qty) + '장', 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  /* 관리자 코드 발급 — 코드 1개당 뽑기권 장수 */
  function genQtyValue() {
    var el = $('#genQty');
    var v = Number(el ? el.value : ui.genQty);
    if (!v || isNaN(v) || v < 1) v = 1;
    if (v > 100) v = 100;
    return Math.round(v);
  }
  function setGenQty(v) {
    var n = Math.max(1, Math.min(100, Math.round(Number(v) || 1)));
    ui.genQty = n;
    var el = $('#genQty');
    if (el && String(el.value) !== String(n)) el.value = n;
    $$('[data-action="gen-qty"]').forEach(function (b) {
      b.classList.toggle('is-on', Number(b.getAttribute('data-qty')) === n);
    });
  }

  async function revokeCodeFlow(codeVal) {
    var ok = await confirmDialog({
      title: '코드를 폐기할까요?',
      message: '<b>' + h(codeVal) + '</b> 코드를 삭제합니다. 아직 사용하지 않은 코드만 폐기할 수 있어요.',
      confirmLabel: '폐기',
      danger: true
    });
    if (!ok) return;
    try {
      await Backend.revokeCode(codeVal);
      renderCodesTab();
      toast('코드를 폐기했어요', 'ok');
    } catch (e) { toast(errMsg(e), 'err'); }
  }

  /* =========================================================
     약관·정책 (PG 심사 · 푸터 링크)
     ========================================================= */
  var POLICY_TITLES = {
    terms: '이용약관',
    privacy: '개인정보처리방침',
    refund: '배송 · 교환 · 환불 · 취소 정책',
    shipping: '배송 · 교환 · 환불 · 취소 정책',
    probability: '확률 공시'
  };
  /* v4.4.61 — 불량·파손·누락·오배송 교환·환불 시 택배 송장·봉인지가 보이는 미개봉 언박싱 영상 필수, 본품 봉인지·비닐 개봉 시 교환·환불 불가(초기 불량 예외) */
  /* v4.4.60 — 정책마다 시행일이 다르므로 모달 부제를 정책별로 표시한다 */
  var POLICY_UPDATED = {
    terms: '2026년 12월 5일 개정',
    refund: '2026년 12월 5일 개정',
    shipping: '2026년 12월 5일 개정',
    privacy: '2026년 12월 5일 시행',
    probability: '2026년 12월 5일 개정'
  };

  function policyHTML(key) {
    /* v4.4.5 — 통신판매업 신고번호(제 2026-서울성북-1485 호)를 약관·정책 하단 사업자 정보에 넣는다
       v4.6.26 — 전상법 제10조·시행규칙 제7조: 이메일·신고기관·호스팅서비스 제공자 표시 추가 */
    var biz = '<p class="policy-biz">쿠지킹 · 대표 원준철 · 사업자등록번호 719-32-01822 · 통신판매업 신고번호 제 2026-서울성북-1485 호(신고기관: 서울특별시 성북구청) · 서울특별시 성북구 장위로24길 47-15(장위동) · 고객센터 010-8383-9273 · 이메일 kujiking@kujiking.co.kr · 호스팅서비스 제공자 GitHub, Inc. (GitHub Pages)</p>';
    if (key === 'privacy') {
      /* v4.6.26 — 개인정보보호법 제30조·시행령 제31조 필수 기재사항 전부(위탁·국외이전·파기절차·안전조치·구제·변경 포함) */
      return '<div class="policy-doc">' +
        '<p>쿠지킹(이하 “회사”)은 「개인정보 보호법」 제30조에 따라 정보주체의 개인정보를 보호하고 고충을 신속하게 처리하기 위하여 다음과 같이 개인정보 처리방침을 공립합니다. 2026년 12월 5일부터 적용됩니다.</p>' +
        '<h3>1. 개인정보의 처리 목적</h3>' +
        '<p>회원 가입·관리와 본인 확인·부정 이용 방지, 뽑기권(교환 코드) 발급·사용과 당첨 상품 지급·보관, 배송 신청·배송·배송 조회, 결제 승인·취소·환불, 고객 문의·분쟁 대응, 이벤트 참여 확인과 경품·포인트 지급을 위해 처리합니다. 목적이 바뀌면 별도 동의를 받습니다.</p>' +
        '<h3>2. 처리하는 개인정보의 항목 및 수집 방법</h3>' +
        '<p><b>회원가입(필수)</b> 이메일, 비밀번호(암호화 저장), 닉네임, 휴대폰 번호(문자 인증) · <b>배송 신청(필수)</b> 받는 사람 이름, 연락처, 주소, 우편번호, 배송 요청사항(선택) · <b>결제</b> 결제수단 정보는 결제대행사(포트원·KG이니시스)가 처리하며 회사는 결제번호·승인결과·금액만 저장합니다. · <b>이벤트·후기 인증</b> 게시물 주소, 쿠지킹 닉네임, 연락처(해당 시) · <b>자동 수집</b> 접속 IP, 접속 일시, 브라우저·기기 정보, 뽑기·결제 이용 기록, 쿠키</p>' +
        '<h3>3. 개인정보의 처리 및 보유 기간</h3>' +
        '<p>목적을 달성하면 지체 없이 파기합니다. 다만 계약 또는 청약철회 기록·대금결제 및 재화 공급 기록은 전자상거래법에 따라 5년, 소비자 불만·분쟁 처리 기록은 3년, 표시·광고 기록은 6개월, 웹사이트 접속 기록은 통신비밀보호법에 따라 3개월 보관합니다. 회원 정보는 탈퇴 시까지 보관하며 탈퇴 즉시 파기합니다(법정 기록은 분리 보관).</p>' +
        '<h3>4. 개인정보의 파기 절차 및 방법</h3>' +
        '<p>파기 사유가 발생하면 5일 이내에 보호책임자 확인을 거쳐 파기하며, 법령에 따라 보관하는 정보는 별도 공간에 분리 보관 후 기간이 끝나면 파기합니다. 전자적 파일은 복구할 수 없는 방법으로 영구 삭제하고, 종이 문서는 분쇄·소각합니다. 파기 계획과 실제 파기는 보호책임자·담당자가 확인합니다.</p>' +
        '<h3>5. 개인정보의 제3자 제공</h3>' +
        '<p>원칙적으로 제3자에게 제공하지 않으며, 상품 배송을 위해 <b>배송을 담당하는 택배사</b>에 받는 사람 이름·연락처·주소·배송 요청사항을 제공합니다(목적: 배송 및 배송 조회, 보유: 배송 완료 시까지·택배사 내부 기준). 배송 신청 화면에서 동의를 받습니다.</p>' +
        '<h3>6. 개인정보 처리의 위탁</h3>' +
        '<p>주식회사 누리고(Solapi: 문자 발송) · 주식회사 포트원(PortOne: 결제 중계) · KG이니시스 주식회사(카드 승인·취소) · 주식회사 가비아 및 Amazon Web Services(결제 검증 서버·인프라) · Cloudflare, Inc.(트래픽·보안) · GitHub, Inc.(사이트 호스팅) · Supabase, Inc.(데이터 보관·인증) · 네이버 주식회사(스마트스토어 주문·결제)에 업무를 위탁하며, 보유 기간은 위탁 계약 종료 시(회원 탈퇴 포함)까지입니다. 위탁 범위를 벗어난 이용은 하지 않습니다.</p>' +
        '<h3>7. 개인정보의 국외 이전</h3>' +
        '<p>사이트 호스팅·보안·데이터 보관을 위해 아래와 같이 국외로 이전합니다(개인정보보호법 제28조의8).</p>' +
        '<ul>' +
          '<li><b>GitHub, Inc. — 미국</b> · 사이트 접속 시 정보통신망 전송 · 목적: 사이트 호스팅 · 항목: 접속 IP·브라우저·기기 정보·접속 기록 · 보유: 위탁 계약 종료 시까지</li>' +
          '<li><b>Cloudflare, Inc. — 미국</b> · 사이트 접속 시 정보통신망 전송 · 목적: 트래픽 중계·보안 · 항목: 접속 IP·브라우저·기기 정보 · 보유: 위탁 계약 종료 시까지</li>' +
          '<li><b>Supabase, Inc. — 미국</b> · 회원가입·이용 시 정보통신망 전송 · 목적: 데이터베이스 보관·인증 · 항목: 회원 정보·배송 정보·이용 기록 · 보유: 회원 탈퇴 또는 위탁 계약 종료 시까지</li>' +
        '</ul>' +
        '<p>국외 이전을 거부하시려면 카카오톡 채널 또는 이메일로 요청할 수 있습니다. 다만 사이트 호스팅·데이터 보관이 국외 서비스로 이루어져 거부 시 회원가입·뽑기·결제 등 이용이 제한될 수 있습니다.</p>' +
        '<h3>8. 정보주체와 법정대리인의 권리·행사 방법</h3>' +
        '<p>언제든지 열람·정정·삭제·처리정지를 요구할 수 있고, 본인 확인 후 10일 이내에 처리합니다. 카카오톡 채널 ‘쿠지킹’ 1:1 문의 · 이메일 kujiking@kujiking.co.kr · 010-8383-9273으로 요청하실 수 있으며, 법정대리인·위임받은 자도 행사할 수 있습니다.</p>' +
        '<h3>9. 개인정보의 안전성 확보조치</h3>' +
        '<p><b>관리적</b> 내부 관리계획·취급자 최소화·정기 교육·접근권한 부여·변경·회수 절차 · <b>기술적</b> 비밀번호 암호화 저장, HTTPS(TLS) 암호화 전송, 데이터베이스 접근권한과 행 수준 보안(RLS), 결제 검증 서버 비밀값 분리 보관, 접속 기록 보관 · <b>물리적</b> 위탁 사업자 보안 시설 사용, 별도 저장 매체 미보관 · 카드번호·CVC는 결제대행사가 처리하며 회사는 저장하지 않습니다.</p>' +
        '<h3>10. 개인정보 자동 수집 장치(쿠키)</h3>' +
        '<p>로그인 유지와 순번·쿨타임 기억을 위해 쿠키·로컬스토리지를 최소한으로 사용합니다. 브라우저 설정에서 삭제·차단할 수 있으나 로그인이 풀리거나 일부 기능이 제한될 수 있습니다.</p>' +
        '<h3>11. 만 14세 미만 아동의 개인정보</h3>' +
        '<p>만 19세 미만의 가입·결제를 받지 않으며, 만 14세 미만 아동의 개인정보는 법정대리인 동의 없이 처리하지 않습니다. 아동 가입이 확인되면 즉시 파기하고 이용계약을 해지합니다.</p>' +
        '<h3>12. 개인정보 보호책임자</h3>' +
        '<p>원준철 · 대표 · 고객지원 · 010-8383-9273 · kujiking@kujiking.co.kr · 카카오톡 채널 ‘쿠지킹’</p>' +
        '<h3>13. 권익침해 구제 방법</h3>' +
        '<p>개인정보침해 신고센터 118(privacy.kisa.or.kr) · 개인정보 분쟁조정위원회 1833-6972(kopico.go.kr) · 개인정보보호위원회 182(pipc.go.kr) · 대검찰청 사이버수사과 1301 · 경찰청 사이버수사국 182(ecrm.cyber.go.kr)</p>' +
        '<h3>14. 개인정보 처리방침의 변경</h3>' +
        '<p>변경 사항은 시행일 7일 전부터 공지하며, 정보주체에게 불리한 변경은 30일 전에 문자·이메일로 안내합니다. 이전 버전은 카카오톡 채널로 요청하시면 확인할 수 있습니다.</p>' +
        biz +
        '<p class="policy-updated">공고일 2026년 12월 5일 · 시행일 2026년 12월 5일</p>' +
      '</div>';
    }
    if (key === 'refund' || key === 'shipping') {
      return '<div class="policy-doc">' +
        '<div class="policy-quick">' +
          '<b>한눈에 보는 핵심</b>' +
          '<dl>' +
            '<div><dt>쿠지 티켓<br>(교환 코드)</dt><dd>결제 확인 후 <b>문자(SMS)로 즉시 발송</b> · 통상 1분 이내</dd></div>' +
            '<div><dt>실물 상품</dt><dd>배송 신청 후 <b>영업일 2~3일 이내 출고</b> · 출고 후 <b>1~3일 이내 수령</b></dd></div>' +
            '<div><dt>취소 · 청약철회</dt><dd>개봉 전 <b>7일 이내 전액 환불</b> · 개봉 후 단순 변심 불가(하자·오배송은 예외)</dd></div>' +
            '<div><dt>교환 · 환불</dt><dd>불량·오배송은 <b>미개봉 개봉(언박싱) 영상 확인 후</b> <b>판매자 배송비 부담</b> 교환·환불 · 반품 확인 후 <b>영업일 3일 이내 환불</b></dd></div>' +
            '<div><dt>완판 후 미사용 코드</dt><dd>판 종료 후 남은 교환 코드는 확인 후 <b>자동 취소·전액 환불</b>(범용 뽑기권·포인트 제외)</dd></div>' +
          '</dl>' +
        '</div>' +
        '<h3>1. 배송 기간 및 상품 제공 방식</h3>' +
        '<p><b>① 온라인 쿠지 티켓(교환 코드)</b> — 네이버 스마트스토어에서 결제가 확인되면 <b>휴대폰 문자(SMS)</b>로 교환 코드를 자동 발송합니다. 정상 결제 시 통상 <b>결제 후 1분 이내</b>에 도착하며, 시스템 점검·연휴·심야 시간대에는 <b>다음 영업일 오전까지</b> 발송될 수 있습니다. 문자를 받지 못한 경우 카카오톡 채널 ‘쿠지킹’ 1:1 문의 또는 네이버 톡톡으로 알려 주시면 확인 후 즉시 재발송해 드립니다. 교환 코드는 1회용이며, 입력하면 코드에 담긴 장수만큼 뽑기권이 즉시 지급됩니다.</p>' +
        '<p><b>② 실물 경품(인형·굿즈)</b> — 당첨 상품은 내 보관함에 보관되고, 회원이 보관함에서 <b>배송 신청을 완료한 날부터 영업일 기준 2~3일 이내</b>에 출고합니다. 출고 후 <b>택배사 사정에 따라 1~3일 이내</b>에 수령하실 수 있으며, <b>제주·도서산간은 1~2일이 추가</b>될 수 있습니다. 재고 부족, 연휴, 택배사 사정 등 부득이한 경우에는 카카오톡 채널로 <b>별도 안내</b>해 드립니다. 운송장 번호는 <a href="#/my">내 보관함 › 배송 내역</a>에서 확인할 수 있습니다.</p>' +
        '<p><b>③ 포인트로 교환한 굿즈</b> — 굿즈 포인트로 교환한 상품도 실물 경품과 같은 방식(영업일 2~3일 이내 출고 · 출고 후 1~3일 이내 수령)으로 발송합니다.</p>' +
        '<p><b>④ 배송비</b> — 보관함 배송 신청 1회(개별 또는 합배송)당 4,000P(택배비 4,000원 상당)가 보유 굿즈 포인트에서 차감됩니다. 합배송은 여러 상품을 묶어 신청해도 4,000P가 한 번만 차감되며, 포인트가 4,000P 미만이면 배송 신청을 할 수 없습니다. 제주·도서산간 추가 배송비는 카카오톡 채널 ‘쿠지킹’ 1:1 문의로 안내해 드립니다.</p>' +
        '<p class="ship-bonus-line">' + SHIP_BONUS_NOTICE + '</p>' +
        '<h3>2. 주문 취소 및 청약철회</h3>' +
        '<p><b>① 교환 코드 미사용(뽑기 실행 전)</b> — 결제일(실물 상품은 수령일)로부터 <b>7일 이내</b>에는 주문 취소와 <b>전액 환불</b>이 가능합니다. 네이버 스마트스토어 주문 내역에서 직접 취소하시거나 고객센터로 요청해 주세요. 교환 코드를 등록했더라도 <b>아직 뽑기를 실행하지 않았다면</b> 뽑기권을 회수한 뒤 전액 환불해 드립니다.</p>' +
        '<p><b>② 뽑기 실행(종이 찢기·개봉) 이후</b> — 본 상품은 확률형 랜덤 상품입니다. 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항 제2호에 따라 <b>소비자의 사용 또는 일부 소비로 재판매가 곤란한 경우</b>에 해당하여 <b>단순 변심에 의한 청약철회·취소·환불이 불가</b>합니다. 교환 코드를 사용해 번호를 개봉한 경우가 이에 해당합니다.</p>' +
        '<p><b>③ 예외</b> — 상품의 하자·파손·오배송, 또는 공개한 등급·상품과 다른 상품이 지급된 경우에는 개봉 여부와 관계없이 교환 또는 환불해 드립니다(아래 3항).</p>' +
        '<p><b>④ 판 전량 소진(완판) 이후 남은 교환 코드</b> — 해당 쿠지 판이 전량 소진되어 판매가 종료된 뒤에도 그 판을 뽑으려고 구매한 교환 코드(뽑기권)를 사용하지 않은 채 남아 있는 경우, 회사가 주문 내역을 확인한 뒤 <b>자동으로 주문 취소·반품(전액 환불)</b> 처리합니다. 환불은 결제수단으로 이루어지며 처리 결과는 문자(SMS) 또는 카카오톡 채널로 안내해 드립니다. 다만 다른 판에서도 사용할 수 있는 <b>범용 뽑기권·굿즈 포인트</b>는 환불 대상에서 제외되어 그대로 보관되며 계속 사용하실 수 있습니다. 카드결제 직후 판이 완판되어 뽑기권을 지급할 수 없게 된 경우에도 같은 방법으로 결제를 전액 자동 취소하고 문자로 안내해 드립니다.</p>' +
        '<h3>2-1. 청약철회 서식과 행사 방법</h3>' +
        '<p>카카오톡 채널 ‘쿠지킹’, 이메일 kujiking@kujiking.co.kr, 고객센터 010-8383-9273으로 아래 항목을 보내주시면 접수됩니다. 기한 안에 의사가 도달하면 효력이 발생합니다.</p>' +
        '<p>1. 주문자 성명/닉네임 · 2. 연락처 · 3. 주문번호 또는 결제번호 · 4. 주문 내역(판 이름·장수·금액) · 5. 청약철회 사유 · 6. 반환할 상품 · 7. 신청일 · 8. 회신받을 연락처</p>' +
        '<h3>3. 교환 및 환불(반품) 규정</h3>' +
        '<p><b>① 판매자 귀책(불량 · 파손 · 오배송 · 상품 상이)</b> — 상품 수령일로부터 <b>7일 이내</b>에 카카오톡 채널 ‘쿠지킹’ 1:1 문의, 네이버 톡톡, 고객센터(010-8383-9273)로 접수해 주시면 <b>판매자(쿠지킹)가 왕복 배송비를 부담</b>하고 교환 또는 환불로 처리해 드립니다. 다만 상품 불량·파손·누락·오배송으로 인한 교환·환불 신청 시, <b>택배 송장과 박스테이프(봉인지)가 뜯기지 않은 미개봉 상태부터 편집·끊김 없이 촬영한 개봉(언박싱) 영상</b>을 함께 제출해 주셔야 사실 확인 후 처리 가능합니다. (영상 미제출 또는 개봉 후 촬영 영상은 처리가 제한될 수 있습니다.)</p>' +
        '<p><b>② 단순 변심에 의한 교환 · 반품</b> — 실물 상품을 받은 날부터 <b>7일 이내</b>에 가능하며, 이때 <b>왕복 배송비는 고객이 부담</b>합니다. 다음 경우에는 교환·반품이 불가합니다. ㉠ 개봉·사용·세탁·훼손으로 재판매가 곤란한 경우, ㉡ 상품 포장(비닐·박스·택)을 훼손해 상품 가치가 현저히 낮아진 경우, ㉢ 수령일로부터 7일이 지난 경우, ㉣ 굿즈 포인트로 전환해 이미 소멸한 경우. 다만 받은 상품이 표시·광고 내용이나 계약 내용과 다르게 이행된 경우에는 그 사실을 안 날부터 30일, 상품을 받은 날부터 3개월 이내에 반품할 수 있습니다. 특히 <b>상품 본품의 봉인지(봉인 테이프) 및 비닐 포장</b>이 개봉·훼손된 경우에는 교환·환불이 불가합니다(단, 위 미개봉 개봉 영상으로 확인된 초기 불량·파손·오배송은 제외).</p>' +
        '<p><b>③ 환불 처리 기한과 지연배상금</b> — 반품 상품이 판매자에게 도착해 확인된 날부터 <b>영업일 기준 3일 이내</b>에 결제수단으로 환불(카드 결제 취소, 계좌 환급 등)합니다. 환불을 지연하는 경우에는 「전자상거래법」 제18조 제2항과 같은 법 시행령이 정한 이율(연 15%)을 지연기간에 곰한 <b>지연배상금</b>을 더해 지급합니다. 카드사·결제수단에 따라 취소 반영까지 3~5영업일이 더 걸릴 수 있습니다.</p>' +
        '<p><b>④ 교환 · 반품 접수처</b> — 카카오톡 채널 ‘쿠지킹’ 1:1 문의 · 네이버 톡톡 · 고객센터 010-8383-9273 · 이메일 kujiking@kujiking.co.kr. 접수 후 영업일 기준 3일 이내에 회신해 드립니다.</p>' +
        '<p><b>⑤ 반품 주소지</b> — 받는 분: 쿠지킹 / 서울특별시 성북구 장위로24길 47-15(장위동) / 010-8383-9273.</p>' +
        '<p><b>⑥ 현금 결제 뽑기권의 환불</b> — 현금(카드)으로 구매한 뽑기권을 아직 사용하지 않았다면 2항의 기한 안에 전액 환불받을 수 있습니다. 다만 뽑기권을 굿즈 포인트로 전환한 뒤에는 현금 환불이 제한됩니다.</p>' +
        '<h3>4. 굿즈 포인트</h3>' +
        '<p>P상으로 적립된 굿즈 포인트는 현금으로 환급되지 않으며 다른 회원에게 양도할 수 없습니다. 포인트로 교환한 굿즈를 단순 변심으로 반품하는 경우, 이미 차감된 배송비 포인트와 교환 포인트는 환급되지 않습니다.</p>' +
        '<ul>' +
          '<li>포인트 뽑기는 1장 가격만큼 포인트를 차감해 뽑기를 실행하는 것으로, 결과는 현금이 아닌 상품 또는 포인트로 지급되며 사용한 포인트는 돌려받을 수 없습니다.</li>' +
          '<li><b>유효기간</b> — 적립일로부터 <b>5년</b>이며, 기간이 지나면 소멸합니다(복구 불가). 소멸 예정일 30일 전과 7일 전에 문자·앱 알림으로 안내합니다.</li>' +
          '<li><b>적용 범위</b> — 2026년 12월 5일 이후 적립분부터 적용하며, 시행일 전 적립분은 시행일부터 5년이 되는 날 소멸합니다. 소멸한 포인트를 소급해 되살리거나 새로 소멸시키지 않습니다.</li>' +
        '</ul>' +
        '<h3>5. 성인 전용 · 미성년자 결제</h3>' +
        '<p>이 서비스는 만 19세 이상 성인 전용입니다. 미성년자가 법정대리인의 동의 없이 결제하거나 성인인 것처럼 속여 결제한 경우, 회사는 해당 결제를 취소하거나 이용을 제한할 수 있습니다. 다만 이미 교환 코드를 사용해 랜덤 뽑기를 개봉(사용)한 경우에는 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항 제2호에 따라 청약철회 및 환불이 제한됩니다.</p>' +
        '<h3>6. 당첨 상품 보관 기간과 소멸</h3>' +
        '<p>당첨 상품은 당첨일로부터 <b>1년</b> 보관하며, 만료 90·30·7일 전에 문자·카카오톡으로 안내합니다. 만료 후에는 <b>30일 유예</b>를 두고, 그 안에 배송 신청·포인트 전환이 없으면 포인트로 전환하거나 폐기하고 결과를 문자로 안내합니다. 2026년 12월 5일 이후 당첨분부터 적용하며, 시행일 전 당첨 상품은 시행일부터 1년을 기준으로 하고 그 전에 최소 1회 안내합니다. 보관 중 회사의 고의·과실로 상품이 멸실·훼손되면 같은 등급 상품 또는 해당 포인트로 보상하며, 주소 오류·수령 거부로 반송된 상품은 반송일부터 다시 보관 기간을 계산합니다.</p>' +
        biz +
        '<p class="policy-updated">시행일 2026년 12월 5일 (2026년 11월 25일 제정 · 2026년 12월 5일 개정)</p>' +
      '</div>';
    }
    if (key === 'probability') {
      return '<div class="policy-doc">' +
        '<h3>1. 등급별 확률</h3>' +
        '<p>모든 판은 등급별 수량과 전체 장수를 공개합니다. 각 등급의 확률은 <b>해당 등급 수량 ÷ 판 전체 장수</b>이며, 판 상세의 ‘등급별 수량 · 확률’ 표에서 바로 확인할 수 있습니다. 라스트원상은 확률 추첨이 아니라 마지막 1장을 뽑은 분께 추가로 지급됩니다.</p>' +
        '<h3>2. 판 구성</h3>' +
        '<p>실물 등급은 등급마다 1개씩, 나머지 번호는 P상(굿즈 포인트)으로 구성됩니다. P상 포인트는 <b>그 판 1장 가격의 10%</b>이고(예: 9,900원 판 → 990P), 실물 대신 포인트가 즉시 적립되며 꽝은 없습니다.</p>' +
        '<h3>3. 봉인과 검증</h3>' +
        '<p>판을 만들 때 무작위 시드를 생성하고 SHA-256 해시를 판매 전에 공개합니다. 번호별 결과는 SHA-256(시드:번호) 값을 정렬해 고정하며, 판이 끝나면 시드를 공개합니다. 누구나 <a href="#/fairness">공정성 검증</a> 페이지에서 해시와 번호별 결과를 다시 계산해 확인할 수 있습니다.</p>' +
        '<h3>4. 마지막 10장 순번제</h3>' +
        '<p>잔여 10장부터는 여러 명이 동시에 몰리지 않도록 1장씩 순번제로 진행합니다. 5회 연속뽑기는 잔여 10장 이하에서 사용할 수 없으며, 남은 장수를 전부 뽑는 <b>통털이</b>도 순번제 대상이라 <b>본인 차례에만</b> 뽑을 수 있습니다.</p>' +
        '<p>① 남은 티켓이 <b>10장 이하</b>가 되면 5회 연속뽑기는 자동으로 잠깁니다. ② <b>줄서기(대기 순번)</b>에 참여한 뒤 본인 차례에 <b>60초 안에 1장씩</b> 뽑을 수 있고, 시간 안에 뽑지 않거나 1장을 뽑으면 다음 대기자에게 차례가 넘어갑니다. ③ 판의 <b>마지막 1장</b>을 뽑은 회원에게 <b>라스트원 상품</b>이 지급됩니다.</p>' +
        biz +
        '<p class="policy-updated">시행일 2026년 11월 25일</p>' +
      '</div>';
    }
    return '<div class="policy-doc">' +
      '<h3>제1조 (목적)</h3>' +
      '<p>이 약관은 쿠지킹(이하 “회사”)이 운영하는 온라인 쿠지 서비스 kujiking.co.kr의 이용 조건과 절차, 회사와 회원의 권리·의무를 정합니다.</p>' +
      '<h3>제2조 (용어)</h3>' +
      '<p>“쿠지판”은 실제 이치방쿠지 상품을 등급별로 나누어 번호로 판매하는 단위이고, “뽑기권”은 교환 코드로 지급되는 1회용 쿠폰, “교환 코드”는 네이버 스마트스토어 결제 후 휴대폰 문자(SMS)로 자동 발송되는 1회용 코드(코드마다 정해진 장수만큼 뽑기권 일괄 지급), “굿즈 포인트”는 P상으로 적립되는 포인트입니다.</p>' +
      '<h3>제3조 (서비스 내용)</h3>' +
      '<p>회사는 네이버 스마트스토어에서 뽑기권을 판매하고, 결제가 확인되면 휴대폰 문자(SMS)로 교환 코드를 자동 발송합니다. 회원이 사이트에서 교환 코드를 입력하면 코드에 담긴 장수만큼 뽑기권이 계정에 지급되고, 회원이 번호를 골라 종이를 개봉하면 등급에 해당하는 상품 또는 굿즈 포인트를 지급합니다. 상품은 보관함에서 배송 신청하거나 포인트로 전환할 수 있습니다.</p>' +
      '<h3>제4조 (이용자격 · 성인 확인)</h3>' +
      '<p>이 서비스는 <b>만 19세 이상 성인 전용</b>입니다. 회원은 가입 시 만 19세 이상 성인임을 확인·보증하여야 하며, 회사는 회원가입 단계에서 성인 여부를 확인합니다. 만 19세 미만 미성년자는 회원가입·결제·이용을 할 수 없습니다. 타인의 정보를 도용하거나 1인이 여러 계정으로 참여하는 행위는 제한될 수 있으며, 이용 제한·계정 정지는 제7조의2에 정한 사유와 절차에 따라서만 합니다.</p>' +
      '<h3>제4조의2 (미성년자 결제 제한)</h3>' +
      '<p>① 회사는 미성년자의 결제를 받지 않습니다. ② 미성년자가 법정대리인의 동의 없이 결제하거나, 성인인 것처럼 나이·신분을 속여 가입·결제한 경우 회사는 해당 거래를 취소하거나 계정 이용을 제한할 수 있습니다. ③ 위 ②에 해당하는 거래라도 이미 교환 코드를 사용해 랜덤 뽑기를 개봉(사용)한 경우에는 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조 제2항 제2호에 따라 청약철회 및 환불이 제한됩니다. ④ 타인의 명의·정보를 도용해 성인인 것처럼 가입·결제한 경우 그 책임은 해당 가입자에게 있으며, 회사는 계정을 정지하고 관계 기관에 통보할 수 있습니다.</p>' +
      '<h3>제5조 (결제와 뽑기권)</h3>' +
      '<p>결제는 네이버 스마트스토어를 통해 이루어집니다. 회사는 결제 확인 후 휴대폰 문자(SMS)로 교환 코드를 자동 발송하며, 문자가 오지 않은 경우 카카오톡 채널·네이버 톡톡으로 재발송받을 수 있습니다. 회원이 사이트에서 코드를 입력하면 코드에 담긴 장수만큼 뽑기권이 지급됩니다. 뽑기권은 지급된 판 또는 모든 판에서 사용할 수 있습니다.</p>' +
      '<h3>제5조의2 (마지막 10장 순번제)</h3>' +
      '<p>남은 티켓이 10장 이하가 되면 여러 장을 한꺼번에 뽑는 5회 연속뽑기는 자동으로 잠깁니다. 이때는 줄서기(대기 순번)에 참여한 뒤 본인 차례에 60초 안에 1장씩 뽑을 수 있으며, 60초 안에 뽑지 않거나 1장을 뽑고 나면 차례는 다음 대기자에게 넘어갑니다. 판에 남은 장수를 전부 뽑는 통털이도 같은 순번 규칙이 적용되어 본인 차례에만 뽑을 수 있고, 마지막 1장이 포함되면 라스트원 상품도 함께 지급됩니다.</p>' +
      '<h3>제5조의3 (배송 및 상품 제공)</h3>' +
      '<p>① 뽑기권(교환 코드)은 결제가 확인되면 휴대폰 문자(SMS)로 발송되며, 통상 결제 후 1분 이내에 도착합니다. ② 실물 상품은 회원이 보관함에서 배송 신청을 완료한 날부터 영업일 기준 2~3일 이내에 출고되고, 출고 후 1~3일 이내에 도착합니다(도서산간 1~2일 추가). ③ 배송 기간·배송비·교환·환불·취소의 세부 기준은 ‘배송·교환·환불·취소 정책’에 따릅니다.</p>' +
      '<h3>제6조 (청약철회 및 주문 취소)</h3>' +
      '<p>① 교환 코드를 사용하기 전(뽑기 실행 전)에는 결제일로부터 7일 이내에 주문을 취소하고 전액 환불받을 수 있습니다. ② 교환 코드를 사용해 번호를 개봉한 이후에는 무작위 추첨 상품의 성질상 단순 변심에 의한 청약철회가 제한됩니다. ③ 상품의 하자·오배송 등 회사의 귀책 사유가 있는 경우에는 개봉 여부와 관계없이 교환 또는 환불할 수 있습니다. ④ 취소·교환·환불의 접수 방법과 처리 기한은 ‘배송·교환·환불·취소 정책’을 따릅니다.</p>' +
      '<h3>제7조 (금지행위)</h3>' +
      '<p>자동화 프로그램·매크로로 접속하거나, 순번제·동시 구매 방지를 우회하거나, 다른 회원의 이용을 방해하는 행위를 금지합니다. 적법 시 이용 제한 또는 계정 정지될 수 있습니다.</p>' +
      '<h3>제7조의2 (이용 제한의 사유와 절차)</h3>' +
      '<p>① 회사는 회원이 제7조의 금지행위를 하거나 타인의 정보를 도용한 경우 이용을 제한하거나 계정을 정지할 수 있습니다. ② 제한할 때에는 사유와 기간을 문자 또는 이메일로 알리고, 회원이 7일 이내에 소명하면 확인 후 제한을 해제·완화합니다. ③ 회원은 카카오톡 채널 ‘쿠지킹’ 1:1 문의로 이의를 제기할 수 있습니다.</p>' +
      '<h3>제8조 (서비스 변경·중단)</h3>' +
      '<p>시스템 점검, 상품 소진, 천재지변 등 부득이한 사유로 서비스가 일시 중단될 수 있으며, 회사는 가능한 한 사전에 공지합니다.</p>' +
      '<h3>제9조 (책임)</h3>' +
      '<p>① 피규어·소품은 제조·조립 과정의 개체 차이가 있을 수 있습니다. 이미 공개한 수량이 모두 소진된 판은 판매를 종료합니다. ② 회사는 회사의 고의 또는 과실로 회원에게 손해가 발생한 경우 그 손해를 배상합니다. ③ 회사는 천재지변, 회원의 귀책 사유, 제3자(택배사·결제대행사·통신사)의 장애 등 회사의 책임으로 돌릴 수 없는 사유로 발생한 손해에 대해서는 책임을 지지 않습니다. ④ 이 조항은 회사의 고의·중과실로 인한 법정 책임을 배제하거나 제한하지 않습니다.</p>' +
      '<h3>제10조 (회원 탈퇴 및 이용계약의 해지)</h3>' +
      '<p>① 회원은 언제든지 마이페이지 또는 카카오톡 채널 ‘쿠지킹’ 1:1 문의로 탈퇴를 요청할 수 있으며, 회사는 지체 없이 처리합니다. ② 탈퇴 시 보유 뽑기권·포인트·보관 중인 상품은 소멸하며, 탈퇴 전에 사용하셔야 합니다. 회사는 탈퇴 요청 시 소멸되는 항목을 미리 안내합니다. ③ 탈퇴 후 개인정보는 ‘개인정보처리방침’의 보유 기간에 따라 처리합니다.</p>' +
      '<h3>제11조 (약관의 변경)</h3>' +
      '<p>① 회사는 필요한 경우 이 약관을 변경할 수 있으며, 시행일 7일 전(회원에게 불리한 변경은 30일 전)에 사이트 공지사항과 문자·이메일로 알립니다. ② 회원이 시행일까지 거부 의사를 표시하지 않으면 동의한 것으로 봅니다. ③ 변경에 동의하지 않는 회원은 이용계약을 해지할 수 있습니다.</p>' +
      '<h3>제12조 (분쟁의 해결)</h3>' +
      '<p>이 약관은 대한민국 법률에 따릅니다. 분쟁은 「민사소송법」에 따른 관할 법원에 소를 제기할 수 있으며, 소비자는 소비자분쟁조정위원회(1372)에 조정을 신청할 수 있습니다. 회사는 소비자의 권익을 부당하게 제한하는 재판관할 합의를 하지 않습니다.</p>' +
      biz +
      '<p class="policy-updated">시행일 2026년 12월 5일 (2026년 11월 25일 제정 · 2026년 12월 5일 개정)</p>' +
    '</div>';
  }

  function openPolicyModal(key) {
    var title = POLICY_TITLES[key] || POLICY_TITLES.terms;
    openModal('<h2 class="modal-title" id="modalTitle">' + h(title) + '</h2>' +
      '<p class="modal-sub">쿠지킹 · ' + h(POLICY_UPDATED[key] || '2026년 11월 25일 시행') + '</p>' +
      policyHTML(key),
      { wide: true, resetScroll: true, noAutofocus: true });
  }

  /* =========================================================
     교환 코드 — 1장은 바로 개봉, N장은 뽑기권 N장 일괄 지급 (v4.2.5)
     ========================================================= */

  /* 코드 하나를 한 곳에서 처리한다.
     결과 status: single(1장 → 바로 개봉) · granted(N장 지급 완료) · login(로그인 필요) · error · legacy(서버 함수 준비 전) */
  async function resolveCodeEntry(raw, ctx) {
    ctx = ctx || {};
    var key = normalizeCode(raw);
    if (!key) return { status: 'error', message: '교환 코드를 입력해 주세요.' };

    var info;
    try { info = await Backend.codeInfo(raw); }
    catch (e) { return { status: 'error', message: errMsg(e) }; }

    if (!info.ok) {
      /* DB 준비 전에는 예전처럼 서버가 코드를 직접 검사하도록 넘긴다 */
      if (info.reason === 'no_rpc') return { status: 'legacy', code: raw };
      if (info.reason === 'used') {
        return { status: 'error', message: '이미 사용된 코드예요 (' + formatDateTime(info.usedAt) + ').' };
      }
      if (info.reason === 'board') {
        var ob = info.boardId ? getBoard(info.boardId) : null;
        return { status: 'error', message: '이 코드는 다른 판(' + (ob ? ob.title : '삭제된 판') + ') 전용이에요.' };
      }
      return { status: 'error', message: '등록되지 않은 코드예요. 코드를 다시 확인해 주세요.' };
    }

    /* 1장 코드 — 지금까지처럼 번호를 고른 그 자리에서 바로 개봉 */
    if (info.qty <= 1) return { status: 'single', code: raw, boardId: info.boardId || null, bonusPoints: info.bonusPoints || 0 };

    /* 2장 이상 — 뽑기권을 계정에 넣어야 하므로 로그인이 필요하다 */
    var boardId = info.boardId || ctx.boardId || null;
    if (!me()) {
      ui.pendingBulkCode = { code: key, boardId: boardId, qty: info.qty };
      return { status: 'login', qty: info.qty };
    }
    return await grantBulkCode(key, boardId, info.qty);
  }

  /* N장 코드 → 뽑기권 N장 지급 */
  async function grantBulkCode(code, boardId, qty) {
    try {
      var r = await Backend.redeemCode(code, boardId);
      var grantedN = Number(r && r.qty) || qty || 1;
      ui.pendingCode = '';
      try { await Backend.refreshData(); } catch (e0) {}
      renderAll();
      return { status: 'granted', qty: grantedN, boardId: (r && (r.boardId || r.board_id)) || boardId || null, already: !!(r && r.already), bonusPoints: Number(r && r.bonusPoints) || 0 };
    } catch (e) {
      return { status: 'error', message: errMsg(e) };
    }
  }

  /* 로그인·가입 직후: 대기 중인 N장 코드를 자동으로 지급한다 */
  async function settlePendingBulkCode() {
    var p = ui.pendingBulkCode;
    if (!p) return false;
    ui.pendingBulkCode = null;
    var out = await grantBulkCode(p.code, p.boardId, p.qty);
    if (out.status === 'granted') { openBulkGrantedModal(out.qty, out.boardId, out.already, out.bonusPoints); return true; }
    if (out.status === 'error') toast(out.message, 'err');
    return false;
  }

  /* v4.4.63 — 배송비 결제분 자동 적립 안내 (0P 면 아예 표시하지 않는다) */
  function codeBonusToast(r) {
    var n = Number(r && r.bonusPoints) || 0;
    return n > 0 ? ' · 배송비 결제분 ' + fmt(n) + 'P 함께 적립!' : '';
  }

  function codeBonusHTML(bonus) {
    var n = Number(bonus) || 0;
    if (n <= 0) return '';
    return '<div class="code-bonus" data-role="code-bonus">' +
        '<span class="cb-icon" aria-hidden="true">🚚</span>' +
        '<span class="cb-body"><b>배송비 결제분 ' + fmt(n) + 'P</b>도 함께 적립됐어요!</span>' +
      '</div>';
  }

  function openBulkGrantedModal(qty, boardId, already, bonus) {
    var b = boardId ? getBoard(boardId) : null;
    var n = Number(qty) || 1;
    var bonusN = already ? 0 : (Number(bonus) || 0);
    openModal('<h2 class="modal-title" id="modalTitle">' + (already ? '이미 지급된 코드였어요' : '뽑기권 ' + fmt(n) + '장이 들어왔어요') + '</h2>' +
      '<p class="modal-sub">' + (already
        ? '이 코드로는 <b>' + fmt(n) + '장</b>이 이미 계정에 지급돼 있어요. 뽑기권은 <b>내 보관함</b>에서 확인할 수 있습니다.'
        : '교환 코드 한 번으로 <b>' + fmt(n) + '장</b>이 계정에 지급됐어요.' + (b ? ' <b>' + h(b.title) + '</b>에서 바로 쓸 수 있습니다.' : '')) + '</p>' +
      (already ? '' : codeBonusHTML(bonusN)) +
      '<div class="pay-option is-primary">' +
        '<div class="pay-head"><span class="pay-badge">보유 뽑기권</span><b>' + fmt(n) + '장 지급 완료</b></div>' +
        '<p class="pay-desc">번호를 하나씩 골라 뽑을 수 있어요. 5회 연속뽑기, 남은 장수는 통털이로 한 번에 뽑을 수도 있습니다. 뽑기권은 내 보관함에 남아 있어요.</p>' +
        '<button class="btn btn-primary btn-block" type="button" data-action="bulk-go-draw"' + (b ? ' data-id="' + h(b.id) + '"' : '') + '>지금 뽑기</button>' +
      '</div>' +
      '<p class="result-meta">뽑기권은 <b>내 보관함</b>에서 언제든 확인할 수 있어요.</p>');
  }

  function openCodeModal() {
    var board = getBoard(ui.boardId) || firstBoard();
    if (board && isPreparingBoard(board)) {
      toast('아직 오픈 전인 판이에요. 오픈되면 교환 코드를 사용할 수 있습니다.', 'err');
      return;
    }
    /* v4.4.4 — 코드를 어디서 받는지(문자)를 입력창 바로 위에 먼저 보여 준다 */
    openModal('<h2 class="modal-title" id="modalTitle">교환 코드 입력</h2>' +
      '<p class="modal-sub">스마트스토어에서 결제한 뒤 <b>휴대폰 문자로 받은 교환 코드</b>를 이 자리에 넣으면 뽑기판에서 바로 쓸 수 있어요. 코드는 한 번만 쓸 수 있으며, 코드에 담긴 장수만큼 뽑기권이 한 번에 들어옵니다.</p>' +
      '<div class="sms-notice is-compact">' +
        '<p class="sms-notice-title">📩 결제 후 1분 내 <span class="sms-notice-key">문자로 교환 코드</span>가 자동 발송됩니다</p>' +
        '<p class="sms-notice-body">휴대폰 문자(<b>010-8383-9273</b> · <b>[쿠지킹]</b>)를 확인하고 <b>교환 코드(KJ-XXXX-XXXX)</b>를 입력해 주세요.</p>' +
        '<p class="sms-notice-sub">※ 2분 이상 문자가 안 오면 스팸함 확인 후 카카오톡 채널 또는 네이버 톡톡으로 문의해 주세요.</p>' +
      '</div>' +
      '<form class="code-form" data-form="code-strip" novalidate>' +
        '<label class="sr-only" for="quickCodeInput">교환 코드</label>' +
        '<input id="quickCodeInput" class="code-input" name="code" type="text" inputmode="text" autocomplete="off" spellcheck="false" maxlength="24" placeholder="KJ-XXXX-XXXX" value="' + h(ui.pendingCode || '') + '">' +
        '<p class="field-error" data-role="code-error" role="alert"></p>' +
        '<button class="btn btn-primary" type="submit">코드 확인</button>' +
      '</form>' +
      (board && me() && couponsFor(board).length
        ? '<div class="code-quick">' +
            '<p class="result-meta">이 판에 쓸 뽑기권 <b>' + fmt(couponsFor(board).length) + '장</b>이 있어요.</p>' +
            '<button class="btn btn-outline btn-block btn-sm" type="button" data-action="code-quick-coupon">뽑기권으로 바로 뽑기</button>' +
          '</div>'
        : '') +
      (board ? '<p class="result-meta">사용할 판 · ' + h(board.title) + '</p>' : ''));
  }

  /* ---------- 백업 ---------- */
  function exportData() {
    var payload = {
      app: APP_TAG, v: STATE_VERSION, exportedAt: nowISO(),
      note: '쿠지킹 v2 백업 — 관리자에서 가져오기로 복원할 수 있습니다.',
      data: {
        settings: state.settings, boards: state.boards, users: state.users, coupons: state.coupons,
        draws: state.draws, claims: state.claims, deliveries: state.deliveries, codes: state.codes
      }
    };
    var d = new Date();
    var stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
    download('kujiking-backup-' + stamp + '.json', JSON.stringify(payload, null, 2));
    toast('백업 파일을 내려받았어요', 'ok');
  }

  function importData(file) {
    var reader = new FileReader();
    reader.onload = function () {
      var parsed;
      try { parsed = JSON.parse(String(reader.result)); }
      catch (e) { toast('JSON 파일을 읽을 수 없어요', 'err'); return; }
      var incoming = parsed && parsed.app === APP_TAG ? parsed.data : parsed;
      if (!incoming || !Array.isArray(incoming.boards)) {
        toast('쿠지킹 백업 파일이 아니에요', 'err');
        return;
      }
      confirmDialog({
        title: '백업을 가져올까요?',
        message: '현재 판 ' + fmt(state.boards.length) + '개, 회원 ' + fmt((state.users || []).length) + '명이 백업 파일의 내용으로 바뀝니다.',
        confirmLabel: '가져오기',
        danger: true
      }).then(function (ok) {
        if (!ok) return;
        if (Backend.mode !== 'local') { toast('Supabase 모드에서는 JSON 복원을 사용할 수 없어요', 'err'); return; }
        state = Object.assign(emptyState(), incoming);
        normalizeLocalState(state);
        var jobs = state.boards.map(function (b) {
          if (!b.seed) b.seed = randomSeed();
          if (!b.seedHash) return sha256Hex(b.seed).then(function (hash) { b.seedHash = hash; });
        });
        Promise.all(jobs).then(function () {
          persist();
          buildLocalViews();
          mapCache.clear();
          renderAll();
          renderAdmin();
          toast('백업을 복원했어요', 'ok');
        });
      });
    };
    reader.readAsText(file);
  }

  function wipeData() {
    confirmDialog({
      title: '전체 데이터를 초기화할까요?',
      message: '모든 판, 회원, 쿠폰, 뽑기 내역이 삭제되고 샘플 데이터로 되돌아갑니다. 이 작업은 되돌릴 수 없어요.',
      confirmLabel: '초기화',
      danger: true
    }).then(function (ok) {
      if (!ok) return;
      if (Backend.mode !== 'local') { toast('Supabase 모드에서는 전체 초기화를 사용할 수 없어요', 'err'); return; }
      seedState().then(function (fresh) {
        state = fresh;
        ui.lastGen = null;
        persist();
        buildLocalViews();
        mapCache.clear();
        renderAll();
        renderAdmin();
        toast('초기화했어요', 'ok');
      });
    });
  }

  /* =========================================================
     15.5 '홈 화면 추가' — 앱처럼 열기 (v4.6.13 · v4.6.14 📲 이모지 제거)
     · 이미 홈 화면 앱으로 열려 있으면(display-mode: standalone · navigator.standalone)
       버튼을 숨긴다.
     · 안드로이드 크롬·삼성인터넷 등이 쏘는 beforeinstallprompt 를 잡아 두었다가
       버튼을 누르면 브라우저 기본 설치 창(prompt)을 바로 띄운다.
     · iOS Safari · 카톡/인스타/네이버 등 인앱 브라우저는 브라우저별 단계 안내 창.
     화면·기존 기능은 건드리지 않는다(버튼 하나 + 안내 창).
     ========================================================= */
  var kjInstallPrompt = null;
  /* 설치가 끝나면 이 탭이 홈 화면 앱으로 다시 열리기 전까지도 버튼을 숨긴다 */
  var kjAppInstalled = false;
  /* 인앱 브라우저 UA — 이름을 알아야 '카카오톡 안에서 보고 계세요' 라고 짚어 줄 수 있다 */
  var KJ_INAPP_BROWSERS = [
    { name: '카카오톡', re: /KAKAOTALK/i },
    { name: '인스타그램', re: /Instagram/i },
    { name: '스레드', re: /Barcelona/i },
    { name: '네이버앱', re: /NAVER\(inapp/i },
    { name: '밴드', re: /Band\//i },
    { name: '페이스북', re: /FBAN|FBAV|FB_IAB/i },
    { name: '라인', re: /Line\//i },
    { name: 'X(트위터)', re: /Twitter/i },
    { name: '다음앱', re: /DaumApps|Daum\//i }
  ];

  function isStandaloneApp() {
    if (kjAppInstalled) return true;
    try {
      if (navigator.standalone === true) return true;
      if (window.matchMedia) return window.matchMedia('(display-mode: standalone)').matches;
    } catch (e) {}
    return false;
  }

  /* v4.6.16 — 홈 화면 앱(standalone)에서만 보이는 헤더 새로고침.
     브라우저 캐시에 남은 예전 HTML 대신 새 주소(?r=타임스탬프)로 다시 받아
     최신 배포를 바로 반영한다. 해시 라우팅(#/board/…)은 그대로 두어 보던 화면이 유지된다. */
  function appReloadClick() {
    var btn = $('#appReloadBtn');
    if (btn) { btn.classList.add('is-spinning'); btn.setAttribute('aria-busy', 'true'); }
    setTimeout(function () {
      try {
        var u = new URL(location.href);
        u.searchParams.set('r', String(Date.now()));
        location.replace(u.toString());
      } catch (e) { location.reload(); }
    }, 380);
  }

  function homeAddEnv() {
    var ua = navigator.userAgent || '';
    var ios = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && (navigator.maxTouchPoints || 0) > 1);
    var inapp = null;
    for (var i = 0; i < KJ_INAPP_BROWSERS.length; i++) {
      if (KJ_INAPP_BROWSERS[i].re.test(ua)) { inapp = KJ_INAPP_BROWSERS[i].name; break; }
    }
    var samsung = /SamsungBrowser/i.test(ua);
    var chrome = /Chrome\/|CriOS/i.test(ua) && !/Edg\/|EdgiOS|OPR\/|OPiOS|Whale|SamsungBrowser/i.test(ua);
    var safari = /Safari\//i.test(ua) && !/Chrome|CriOS|FxiOS|EdgiOS|OPiOS|Whale|SamsungBrowser|Android/i.test(ua);
    return {
      ios: ios,
      android: /Android/i.test(ua),
      inapp: inapp,
      samsung: samsung,
      chrome: chrome,
      edge: /Edg\/|EdgiOS/i.test(ua),
      firefox: /Firefox\/|FxiOS/i.test(ua),
      safari: safari
    };
  }

  /* 아이폰 공유 버튼 모양(상자에서 화살표가 올라오는 아이콘) — 이모지 대신 사이트 선 굵기로 */
  var HA_SHARE_ICON = '<svg class="home-add-ic" viewBox="0 0 20 20" fill="none" stroke="currentColor" ' +
    'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
    '<path d="M10 2.8v9"/><path d="m6.6 6.2 3.4-3.4 3.4 3.4"/>' +
    '<path d="M5.4 10.7H4.3a1.7 1.7 0 0 0-1.7 1.7v4a1.7 1.7 0 0 0 1.7 1.7h11.4a1.7 1.7 0 0 0 1.7-1.7v-4a1.7 1.7 0 0 0-1.7-1.7h-1.1"/>' +
    '</svg>';

  function homeAddSteps(list) {
    return '<ol class="home-add-steps">' + list.map(function (t, i) {
      return '<li class="home-add-step">' +
        '<span class="home-add-num" aria-hidden="true">' + (i + 1) + '</span>' +
        '<p>' + t + '</p></li>';
    }).join('') + '</ol>';
  }

  /* 브라우저별 안내 문구 — lead(맨 위 한 줄) · steps(1·2·3) · foot(아래 한 줄) */
  function homeAddGuide(env) {
    if (env.inapp) {
      return {
        lead: '지금 <b>' + h(env.inapp) + '</b> 안에서 보고 계세요. 인앱 브라우저에서는 홈 화면 추가가 안 돼서, Safari(또는 Chrome)로 한 번만 열어 주세요.',
        steps: [
          '오른쪽 위(또는 아래) <b>⋯ 메뉴</b>를 눌러요.',
          '<b>‘다른 브라우저로 열기’</b>를 눌러요. (Safari · Chrome)',
          '열린 브라우저에서 다시 <b>홈 화면 추가</b> 버튼을 누르면 단계별로 알려드려요.'
        ],
        foot: '앱 안에서도 결제·뽑기는 그대로 돼요. 홈 화면에 추가만 브라우저에서 해 주세요.'
      };
    }
    if (env.ios && env.safari) {
      return {
        lead: '아이폰 Safari예요. 세 단계면 홈 화면에 쿠지킹이 생겨요.',
        steps: [
          '화면 아래 가운데 <b>공유 버튼</b>' + HA_SHARE_ICON + ' 을 눌러요.',
          '목록을 아래로 내려 <b>‘홈 화면에 추가’</b>를 눌러요.',
          '오른쪽 위 <b>‘추가’</b>를 누르면 끝!'
        ],
        foot: '홈 화면에 생긴 쿠지킹 아이콘을 누르면 주소창 없이 앱처럼 열려요.'
      };
    }
    if (env.ios) {
      return {
        lead: '아이폰에서는 Safari로 열어야 홈 화면에 추가할 수 있어요.',
        steps: [
          '오른쪽 위(또는 아래) <b>메뉴</b>에서 <b>‘Safari로 열기’</b>를 눌러요.',
          'Safari에서 <b>공유 버튼</b>' + HA_SHARE_ICON + ' → <b>‘홈 화면에 추가’</b>를 눌러요.',
          '오른쪽 위 <b>‘추가’</b>를 누르면 끝!'
        ],
        foot: '이미 Safari로 보고 있다면 화면 아래 가운데 공유 버튼부터 눌러 주세요.'
      };
    }
    if (env.android && env.samsung) {
      return {
        lead: '갤럭시 기본 브라우저(삼성 인터넷)예요.',
        steps: [
          '아래(또는 오른쪽 위) <b>≡ 메뉴</b>를 눌러요.',
          '<b>‘홈 화면에 추가’</b>를 눌러요.',
          '<b>‘추가’</b>를 누르면 끝!'
        ],
        foot: '홈 화면 아이콘을 누르면 주소창 없이 앱처럼 열려요.'
      };
    }
    if (env.android) {
      return {
        lead: '안드로이드예요. 메뉴에서 바로 설치할 수 있어요.',
        steps: [
          '오른쪽 위 <b>⋮ 메뉴</b>를 눌러요.',
          '<b>‘앱 설치’</b> 또는 <b>‘홈 화면에 추가’</b>를 눌러요.',
          '<b>‘설치’</b>를 누르면 끝!'
        ],
        foot: '설치하면 주소창 없이 앱처럼 열려요.'
      };
    }
    if (env.chrome || env.edge) {
      return {
        lead: 'PC에서는 주소창 오른쪽 설치 아이콘으로 쿠지킹을 앱처럼 띄울 수 있어요.',
        steps: [
          '주소창 오른쪽 <b>설치 아이콘</b>(모니터 모양)을 눌러요.',
          '안 보이면 <b>⋮ 메뉴 → ‘저장 및 공유’ → ‘앱 설치’</b>를 눌러요.',
          '<b>‘설치’</b>를 누르면 쿠지킹 창이 따로 열려요.'
        ],
        foot: '휴대폰에서는 같은 주소를 Safari·Chrome으로 열고 홈 화면에 추가하면 돼요.'
      };
    }
    if (env.safari) {
      return {
        lead: '맥 Safari예요.',
        steps: [
          '상단 <b>공유</b> 버튼을 눌러요.',
          '<b>‘Dock에 추가’</b>를 눌러요. (안 보이면 ‘즐겨찾기에 추가’)'
        ],
        foot: '휴대폰에서는 같은 주소를 Safari로 열고 공유 → ‘홈 화면에 추가’를 눌러 주세요.'
      };
    }
    return {
      lead: '지금 쓰는 브라우저 메뉴에서 ‘홈 화면에 추가’(또는 ‘바로가기 만들기’)를 찾아 눌러 주세요.',
      steps: [
        '오른쪽 위 <b>메뉴</b>를 열어요.',
        '<b>‘홈 화면에 추가’</b> 또는 <b>‘즐겨찾기에 추가’</b>를 눌러요.'
      ],
      foot: '아이폰은 Safari, 안드로이드는 크롬에서 하면 가장 깔끔해요.'
    };
  }

  function openHomeAddModal() {
    if (isStandaloneApp()) { toast('이미 홈 화면 앱으로 열려 있어요'); return; }
    if (!modalRoot) { modalRoot = $('#modalRoot'); modalPanel = $('#modalPanel'); modalShell = $('.modal-shell'); }
    if (!modalRoot) return;
    var g = homeAddGuide(homeAddEnv());
    openModal('<h2 class="modal-title" id="modalTitle">홈 화면에 추가</h2>' +
      '<p class="modal-sub">쿠지킹을 앱처럼 한 번에 열 수 있어요. 주소창 없이 전체 화면으로 열립니다.</p>' +
      '<div class="home-add-guide">' +
        (g.lead ? '<p class="home-add-lead">' + g.lead + '</p>' : '') +
        homeAddSteps(g.steps) +
        (g.foot ? '<p class="home-add-foot">' + g.foot + '</p>' : '') +
      '</div>' +
      '<div class="modal-actions"><button class="btn btn-dark" type="button" data-action="close-modal">확인</button></div>',
      { resetScroll: true });
  }

  /* 버튼 클릭 — 설치 창을 잡아 뒀으면 바로 띄우고, 없으면 브라우저별 안내 */
  function homeAddClick() {
    if (kjInstallPrompt) {
      var p = kjInstallPrompt;
      kjInstallPrompt = null;
      try {
        p.prompt();
        if (p.userChoice && p.userChoice.then) {
          p.userChoice.then(function () { syncHomeAddBtn(); }).catch(function () {});
        }
      } catch (e) { openHomeAddModal(); }
      return;
    }
    openHomeAddModal();
  }

  /* 홈 화면 앱으로 열려 있으면 버튼을 숨기고, 모바일 2×2 배치는 보일 때만 켠다 */
  function syncHomeAddBtn() {
    var btn = $('#homeAddBtn');
    if (!btn) return;
    var on = !isStandaloneApp();
    btn.hidden = !on;
    var row = btn.parentNode;
    if (row && row.classList) row.classList.toggle('has-home-add', on);
  }

  function initHomeAdd() {
    syncHomeAddBtn();
    /* beforeinstallprompt 는 부팅(네트워크)보다 먼저 올 수 있어 스크립트를 읽자마자 붙인다 */
    window.addEventListener('beforeinstallprompt', function (e) {
      try { e.preventDefault(); } catch (err) {}
      kjInstallPrompt = e;
      syncHomeAddBtn();
    });
    window.addEventListener('appinstalled', function () {
      kjInstallPrompt = null;
      kjAppInstalled = true;
      syncHomeAddBtn();
      toast('홈 화면에 추가되었어요. 이제 앱처럼 열려요!');
    });
    try {
      var mq = window.matchMedia && window.matchMedia('(display-mode: standalone)');
      if (mq && mq.addEventListener) mq.addEventListener('change', syncHomeAddBtn);
      else if (mq && mq.addListener) mq.addListener(syncHomeAddBtn);
    } catch (e) {}
  }

  /* =========================================================
     16. 시작
     ========================================================= */
  /* v4.3.7 — 판 목록은 컬럼 권한 때문에 실시간 구독이 일부 이벤트를 못 받을 수 있다.
     보고 있는 동안 60초마다 조용히 새로고침해 화면(남은 장수·판매 수)이 낡지 않게 한다.
     입력 중(모달·포커스된 입력칸)과 관리자 화면에서는 건드리지 않는다. */
  function startSafeRefresh() {
    setInterval(function () {
      if (Backend.mode !== 'supabase' || document.hidden || ui.draw) return;
      if (!modalRoot || !modalRoot.hidden) return;
      if (ui.view !== 'home' && ui.view !== 'board' && ui.view !== 'fairness' && ui.view !== 'winners') return;
      var ae = document.activeElement;
      if (ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '')) return;
      Backend.refreshData().then(function () { renderAll(); }).catch(function () {});
    }, 60000);
  }

  async function init() {
    /* v4.5.72 — 재설정 링크로 들어온 순간의 URL 을 먼저 잡아 둔다(supabase-js 가 해시를 지운다) */
    var bootRecovery = /([#?&])type=recovery/.test((location.hash || '') + '&' + (location.search || ''));
    modalRoot = $('#modalRoot');
    modalPanel = $('#modalPanel');
    modalShell = $('.modal-shell');
    /* v4.5.74 — 판 상세 다이어트 레이아웃 + 화면 이동 시 결제 시트 닫기 */
    document.body.classList.add('detail-clean');
    window.addEventListener('hashchange', closePaySheet);
    /* v4.4.56 — 홈 첫 진입 완판 감사 팝업 (index.html 의 #gsPopup · 한 장 카드) */
    gsPopup.el = $('#gsPopup');
    gsPopup.card = gsPopup.el ? gsPopup.el.querySelector('.gs-card') : null;

    bindEvents();
    initCouponFab();   /* v4.4.2 — '쿠폰 구매하기' 플로팅 버튼(드래그 이동) */
    window.KUJIKING = { version: '2.0', mode: 'local', live: live };

    var mode = 'local';
    try {
      mode = await Backend.init();
    } catch (e) {
      console.warn('[쿠지킹] 백엔드 초기화 실패', e);
      Backend.mode = 'local';
    }
    window.KUJIKING.mode = Backend.mode;

    if (Backend.mode === 'local') {
      state = await loadLocalState();
      var sid = null;
      try { sid = localStorage.getItem(SESSION_KEY); } catch (e) {}
      /* 세션은 state.session 으로 관리 (별도 키는 v1 호환용) */
      if (!state.session && sid) state.session = { userId: sid, at: nowISO() };
      if (state.session && state.session.userId && !userById(state.session.userId)) state.session = null;
      buildLocalViews();
    } else {
      state = emptyState();
      try {
        await Backend.refreshData();
      } catch (e) {
        console.warn('[쿠지킹] 서버 데이터 로드 실패', e);
        if (Backend.config && Backend.config.SUPABASE_URL && Backend.config.SUPABASE_ANON_KEY) {
          /* 서버는 설정돼 있는데 데이터만 못 읽은 경우 —
             가짜 데모 판 8개를 되살리지 않고 빈 화면 + 다시 연결 버튼을 보여준다. */
          state.loadError = errMsg(e);
          Backend.fallbackReason = Backend.fallbackReason || Backend.classify(e);
          Backend.fallbackDetail = Backend.fallbackDetail || ((e && e.message) || String(e || ''));
        } else {
          Backend.mode = 'local';
          Backend.justFellBack = true;
          Backend.fallbackReason = Backend.fallbackReason || Backend.classify(e);
          Backend.fallbackDetail = Backend.fallbackDetail || ((e && e.message) || String(e || ''));
          window.KUJIKING.mode = 'local';
          state = await loadLocalState();
          buildLocalViews();
        }
      }
    }

    window.KUJIKING.mode = Backend.mode;
    window.KUJIKING.backend = { reason: Backend.fallbackReason, detail: Backend.fallbackDetail };

    /* 기존 hash 가 없으면 홈으로 */
    if (!location.hash) history.replaceState(null, '', '#/');
    /* v4.4.47 — 새 화면으로 갈 때 브라우저가 옛 스크롤 위치를 되살리지 않게 */
    if ('scrollRestoration' in history) { try { history.scrollRestoration = 'manual'; } catch (e) {} }
    ui.ready = true;
    renderAll();
    route();
    /* v4.5.0 — 포트원 모바일 리디렉션 복귀(?kjpay=1&paymentId=…) 처리 */
    try { handlePaymentReturn(); } catch (e) { console.warn('[쿠지킹] 결제 복귀 처리 실패', e); }
    /* v4.5.72 — 비밀번호 재설정 링크 복귀 → 새 비밀번호 설정 */
    try { if (bootRecovery || Backend.recoveryPending) openRecoveryModal(); } catch (e) { console.warn('[쿠지킹] 재설정 화면 열기 실패', e); }
    startSafeRefresh();
    startLiveWatch();   /* v4.4.7 — 판 화면 5초 폴링·백그라운드 복귀 시 따라잡기 */
  }

  /* v4.6.13 — '홈 화면에 추가' 버튼 상태·설치 이벤트는 init(네트워크 대기)보다 먼저 붙인다 */
  initHomeAdd();
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
