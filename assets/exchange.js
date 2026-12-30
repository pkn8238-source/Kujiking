/* =========================================================
   쿠지킹 KUJIKING — 트레이드 (실물 1:1·N:M 맞교환) v4.9.101
   ---------------------------------------------------------
   · v4.9.101 — 교환 완료 카드 양방향 표시(작성자 닉네임 ↔ 상대 닉네임 · 내놓은 것 ⇄ 받은 것,
     counterparty_nickname/counterparty_items 없으면 기존 단일 표시로 fallback)
     + 실물 썸네일 누르면 확대 라이트박스(.ex-lightbox) — 등급 배지·상품명·번호·[닫기](배경·Esc)
   · 파일은 "트레이드" 화면(#/exchange)과 관리자 "트레이드 내역" 탭만 담당한다.
   · app.js 가 노출하는 window.KJExchangeHost() 로 앱 내부(상태·토스트·모달)를 쓴다.
   · DB(테이블·뷰·RPC)가 아직 운영 Supabase 에 없어도(404/PGRST205) 사이트의
     다른 기능은 100% 그대로 동작한다 → 이 화면에서만 "트레이드 오픈 준비 중입니다."
     안내를 보여 주고 같은 요청을 반복하지 않는다.
   · 실명·연락처는 고객 화면에 절대 표시하지 않는다(닉네임만). 연락처는
     관리자 탭에서 admin_exchange_records view 로만 읽는다(is_admin RLS).
   ========================================================= */
(function () {
  'use strict';

  var TERMS_VERSION = 'exchange-v1-2026-12-30';
  var MISSING_RE = /PGRST205|PGRST202|42P01|Could not find the table|Could not find the function|schema cache|does not exist/i;
  var READY_TEXT = '트레이드 오픈 준비 중입니다.';

  /* v4.9.94 — 트레이드 실물 이미지용 판 공개 정보(tiers·등급 이미지) 캐시.
     홈 목록은 마감(closed)·준비중(preparing) 판을 가벼운 메타만(tiers 없이) 들고 온다(앱 v4.9.47).
     그래서 남의 실물이 마감 판이면 등급 이미지(tiers[].image)를 찾지 못해 등급 글자만 보였다.
     → 트레이드가 가리키는 판 ID만 public_boards 에서 공개 상품 정보만 골라 받아 캐시한다.
     seed 같은 비밀 필드는 조회하지 않는다(select 는 아래 BOARD_INFO_COLS 뿐). */
  var BOARD_INFO_COLS = 'id,title,cover,tiers,last_one_image,middle_one_image';
  var boardInfoCache = {};        /* boardId → { id,title,cover,tiers[],lastOneImage,middleOneImage } */
  var boardInfoMiss = {};         /* 조회 실패·없음 — 같은 판을 반복 요청하지 않는다 */
  var boardInfoInFlight = {};     /* boardId → 진행 중인 Promise */

  /* v4.9.95 — 삭제된 판 4개(board_id null)로 복구된 실물 8건의 상품명(tier_label) 기반 이미지 fallback.
     · board_id 가 있는 정상 판은 항상 public_boards.tiers[].image 를 먼저 쓴다.
     · board_id 가 없거나(삭제된 판 복구 실물) 판에서 등급 이미지를 찾지 못했을 때만 이 맵을 본다.
     · 파일은 Kujiking/assets/products/ 아래 실제 존재 확인 + 인형 사진 대조 후 매칭했다. */
  var PRODUCT_FALLBACK_IMAGES = {
    '간호사 우사기': 'assets/products/chiikawa-rakko100/tier_b.jpg',
    '중화반점랏코': 'assets/products/chiikawa-rakko100/tier_a.jpg',
    '회색츄리닝 랏코': 'assets/products/chiikawa-rakko-revenge-100/tier_B.png',
    '치이카와 데이즈 대만 한정 망고빙수 마스코트 랏코': 'assets/products/chiikawa-rakko-revenge-100/tier_A.png',
    '생일요정 우사기': 'assets/products/chiikawa-usagi100/tier_a.jpg',
    'LG 트윈스 우사기': 'assets/products/chiikawa-usagi100/tier_b.jpg',
    '한정선 딸기 다이후쿠 랏코': 'assets/products/chiikawa-rakko-strawberry-1000/tier_A.png',
    '포켓 과일 스트로베리 랏코': 'assets/products/chiikawa-rakko-strawberry-1000/tier_B.png'
  };
  function fallbackProductImage(label) {
    var raw = String(label == null ? '' : label).replace(/\s+/g, ' ').trim();
    if (!raw) return '';
    /* 합배송 요약 라벨('[합배송 3건] 대표상품 외 2건')에서 대표 상품명만 꺼낸다 */
    var m = /^\[합배송\s*\d+\s*건\]\s*(.+?)(?:\s*외\s*\d+\s*건)?$/.exec(raw);
    if (m && m[1]) raw = String(m[1]).trim();
    var candidates = [raw];
    /* '간호사 우사기 B상'처럼 등급 표기가 뒤에 붙은 라벨은 떼어 보고 한 번 더 찾는다 */
    var stripped = raw.replace(/\s*(?:[A-Za-z]{1,2}|라스트원|미들상)상$/, '').trim();
    if (stripped && stripped !== raw) candidates.push(stripped);
    for (var i = 0; i < candidates.length; i++) {
      if (PRODUCT_FALLBACK_IMAGES[candidates[i]]) return PRODUCT_FALLBACK_IMAGES[candidates[i]];
    }
    return '';
  }

  var S = {
    uid: null,
    loadedFor: null,
    loading: false,
    unavailable: false,
    error: '',
    listings: [],
    offers: [],          /* 내가 받은 대기 신청 (exchange_offer_details) */
    /* v4.9.97 — 구해요 본문을 펼쳐서 보는 카드(읽기 전용 토글) */
    expandedWants: {},
    screen: 'list',      /* 'list' | 'create' */
    filter: 'all',       /* all | myboards | mine | received */
    /* 글 올리기 폼 */
    wantNote: '',
    wantCount: 1,
    picked: {},
    agree: false,
    busy: false,
    /* 교환 신청 모달 */
    applyListing: null,
    applyPicked: {},
    applyNote: '',
    applyAgree: false,
    /* 받은 신청(수락) 모달 */
    offer: null,
    /* v4.9.96 — 내 글 수정 모달 · 글 내리기 확인 모달 (관리자 내리기 포함) */
    editListing: null,
    editNote: '',
    editCount: 1,
    removeListing: null,
    removeReason: '',
    /* 관리자 탭 */
    adminUid: null,
    adminLoaded: false,
    adminLoading: false,
    adminRecords: [],
    adminUnavailable: false,
    adminError: '',
    adminFilter: 'all',
    adminQuery: '',
    adminOpen: {}
  };

  function H() {
    try { return (window.KJExchangeHost && typeof window.KJExchangeHost === 'function') ? window.KJExchangeHost() : null; }
    catch (e) { return null; }
  }
  function esc(v) {
    return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function errText(e) {
    if (!e) return '';
    return String((e.code || '') + ' ' + (e.message || '') + ' ' + (e.details || '') + ' ' + (e.hint || '') + ' ' + (e.error_description || ''));
  }
  function isMissing(e) { return MISSING_RE.test(errText(e)); }
  function netMessage(e) {
    var m = (e && (e.message || e.details)) || '';
    if (/Failed to fetch|NetworkError|timeout/i.test(m)) return '네트워크가 잠시 불안정해요. 잠시 후 다시 시도해 주세요.';
    return '';
  }
  function friendlyErr(e, where) {
    var s = errText(e);
    if (/23505/.test(s) || /duplicate key/i.test(s)) return '이미 다른 트레이드 글·신청에 올라가 있는 실물이에요. 새로고침 후 다시 시도해 주세요.';
    if (/23514/.test(s) || /check constraint/i.test(s)) return '구해요 문구는 2~120자, 희망 개수는 1~5개로 입력해 주세요.';
    if (/42501|row-level security|permission denied/i.test(s)) {
      if (where === 'edit') return '지금은 트레이드 글을 수정할 수 없어요. 잠시 후 다시 시도해 주세요.';
      if (where === 'cancel') return '지금은 트레이드 글을 내릴 수 없어요. 잠시 후 다시 시도해 주세요.';
      return '지금은 트레이드할 수 없는 실물이 포함되어 있어요. 보관함 상태를 확인해 주세요.';
    }
    if (/PGRST202|Could not find the function/i.test(s)) return READY_TEXT;
    var n = netMessage(e);
    if (n) return n;
    var msg = (e && (e.message || e.details)) || '';
    if (/[가-힣]/.test(msg)) return msg;   /* DB RPC 가 보낸 한국어 안내 */
    if (where === 'accept') return '교환을 확정하지 못했어요. 잠시 후 다시 시도해 주세요.';
    if (where === 'reject') return '신청을 거절하지 못했어요. 잠시 후 다시 시도해 주세요.';
    if (where === 'create') return '트레이드 글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.';
    if (where === 'apply') return '교환을 신청하지 못했어요. 잠시 후 다시 시도해 주세요.';
    if (where === 'edit') return '트레이드 글을 수정하지 못했어요. 잠시 후 다시 시도해 주세요.';
    if (where === 'cancel') return '트레이드 글을 내리지 못했어요. 잠시 후 다시 시도해 주세요.';
    return '요청을 처리하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
  function toast(h, msg, kind) { try { h && h.toast && h.toast(msg, kind); } catch (e) {} }
  function nowISO() { return new Date().toISOString(); }
  function firstChar(name) { return String(name || '회').trim().charAt(0) || '회'; }

  /* ---------- 보관함 실물 도우미 ---------- */
  function gradeU(g) { return String(g || '').toUpperCase(); }
  function isPItem(d) { return gradeU(d && d.grade) === 'P' || (d && d.itemStatus === '포인트지급'); }
  function drawEligible(d, h) {
    if (!d) return false;
    if (d.itemStatus !== '보관중') return false;
    if (d.raidLock) return false;
    if (!d.grade) return false;               /* 토벌전 공개 전 마스킹(등급 없음) */
    if (gradeU(d.grade) === 'P') return false;
    if (h && h.isTradeLocked && h.isTradeLocked(d.id)) return false;   /* v4.9.95 — 트레이드 진행 중인 실물 */
    return true;
  }
  function blockReason(d, h) {
    if (d.raidLock || (!d.grade && d.itemStatus === '보관중')) return '토벌전 공개 후 가능';
    if (h && h.isTradeLocked && h.isTradeLocked(d.id)) return '트레이드 진행 중';
    if (isPItem(d)) return '포인트 전환';
    if (d.itemStatus === '배송신청') return '배송신청 완료';
    if (d.itemStatus === '출고완료') return '출고 완료';
    if (d.itemStatus === '포인트전환') return '포인트 전환';
    if (d.itemStatus === '배송완료') return '배송 완료';
    return d.itemStatus || '교환 불가';
  }
  function normTierRows(tiers) {
    return (tiers || []).map(function (t) {
      var row = { grade: t.grade, label: t.label || '', image: t.image || '' };
      if (t.points != null) row.points = Number(t.points) || 0;
      if (t.pointOnly != null) row.pointOnly = !!t.pointOnly;
      return row;
    });
  }
  function infoFromBoard(b) {
    return {
      id: b.id, title: b.title || '', cover: b.cover || '',
      tiers: normTierRows(b.tiers),
      lastOneImage: b.lastOneImage || '', middleOneImage: b.middleOneImage || ''
    };
  }
  function infoFromRow(r) {
    return {
      id: r.id, title: r.title || '', cover: r.cover || '',
      tiers: normTierRows(r.tiers),
      lastOneImage: r.last_one_image || '', middleOneImage: r.middle_one_image || ''
    };
  }
  /* 캐시 → 앱 상태(열린 판은 tiers 포함) 순으로 찾는다. 없으면 null (조회는 따로 건다) */
  function cachedBoardInfo(h, boardId) {
    if (!boardId) return null;
    if (boardInfoCache[boardId]) return boardInfoCache[boardId];
    var b = (h && h.getBoard) ? h.getBoard(boardId) : null;
    if (b && b.tiers && b.tiers.length) {
      boardInfoCache[boardId] = infoFromBoard(b);
      return boardInfoCache[boardId];
    }
    return null;
  }
  function boardInfoFor(h, boardId) {
    var info = cachedBoardInfo(h, boardId);
    if (info) return info;
    if (boardId && !boardInfoMiss[boardId]) requestBoardInfoSoon(h, boardId);
    return null;
  }
  function fetchBoardInfos(h, ids) {
    var q;
    try {
      q = h.sb.from('public_boards')
        .select(BOARD_INFO_COLS)
        .in('id', ids);
    } catch (e) {
      ids.forEach(function (id) { boardInfoMiss[id] = true; delete boardInfoInFlight[id]; });
      return Promise.resolve();
    }
    return Promise.resolve(q).then(function (res) {
      if (res && !res.error && Array.isArray(res.data)) {
        res.data.forEach(function (row) { if (row && row.id) boardInfoCache[row.id] = infoFromRow(row); });
        ids.forEach(function (id) { if (!boardInfoCache[id]) boardInfoMiss[id] = true; });
      } else {
        ids.forEach(function (id) { boardInfoMiss[id] = true; });
      }
    }, function () {
      ids.forEach(function (id) { boardInfoMiss[id] = true; });
    }).then(function () {
      ids.forEach(function (id) { delete boardInfoInFlight[id]; });
    });
  }
  /* 지정한 판 ID들 중 캐시에 없는 판만 public_boards 에서 한 번에 한 요청으로 받는다 */
  function ensureBoardInfo(h, ids) {
    var need = [];
    (ids || []).forEach(function (id) {
      if (!id || boardInfoCache[id] || boardInfoMiss[id]) return;
      if (cachedBoardInfo(h, id)) return;
      if (need.indexOf(id) === -1) need.push(id);
    });
    if (!need.length || !h || !h.sb) return Promise.resolve();
    var waits = [];
    var batch = [];
    need.forEach(function (id) {
      if (boardInfoInFlight[id]) waits.push(boardInfoInFlight[id]);
      else batch.push(id);
    });
    if (batch.length) {
      var p = fetchBoardInfos(h, batch);
      batch.forEach(function (id) { boardInfoInFlight[id] = p; });
      waits.push(p);
    }
    return Promise.all(waits);
  }
  /* 그리다가 캐시에 없는 판을 만나면 한 번 조회하고, 받으면 화면을 다시 그린다(입력 중이면 건드리지 않음) */
  function requestBoardInfoSoon(h, boardId) {
    if (!h || !h.sb || !boardId) return;
    if (boardInfoCache[boardId] || boardInfoMiss[boardId] || boardInfoInFlight[boardId]) return;
    ensureBoardInfo(h, [boardId]).then(function () {
      if (!boardInfoCache[boardId]) return;
      var ae = document.activeElement;
      if (ae && (ae.tagName === 'TEXTAREA' || ae.tagName === 'INPUT')) return;
      if (document.getElementById('exchangeView')) paint();
      var mp = document.getElementById('modalPanel');
      if (mp && mp.querySelector('.ex-modal')) paintModal(H());
      var ar = document.getElementById('adminExchangeRoot');
      if (ar && S.adminLoaded) renderAdmin(ar, h);
    }, function () {});
  }
  function tierOfInfo(h, info, grade) {
    if (!info || !info.tiers || !info.tiers.length) return null;
    try { var t = h.tierOf(info, grade); if (t) return t; } catch (e) {}
    var g = gradeU(grade);
    for (var i = 0; i < info.tiers.length; i++) if (gradeU(info.tiers[i].grade) === g) return info.tiers[i];
    return null;
  }
  /* 실물 등급 이미지 — tiers[].image(라스트원·미들상은 판의 전용 사진)를 항상 최우선으로,
     등급 이미지가 비어 있을 때만 판 커버로 대신한다.
     v4.9.95 — board_id 가 없거나(삭제된 판 복구 실물) 판에서 등급 이미지를 찾지 못했을 때만
     상품명(tier_label) 기준 fallback 이미지(PRODUCT_FALLBACK_IMAGES)를 본다. */
  function tierImageUrl(h, boardId, grade, label) {
    try {
      if (boardId) {
        var info = boardInfoFor(h, boardId);
        if (!info) return '';   /* 판 정보를 아직 못 받음 — 받으면 다시 그린다 */
        var g = gradeU(grade);
        if (g === 'LAST' || g === 'MIDDLE') {
          var sp = g === 'LAST' ? info.lastOneImage : info.middleOneImage;
          if (sp) return h.coverSrc(sp);
        } else {
          var tier = tierOfInfo(h, info, grade);
          if (tier) {
            var url = (h.tierImageOf ? h.tierImageOf(tier) : '') || tier.image || '';
            if (url) return h.coverSrc(url);
            return info.cover ? h.coverSrc(info.cover) : '';
          }
        }
      }
      var fb = fallbackProductImage(label);
      return fb ? h.coverSrc(fb) : '';
    } catch (e) { return ''; }
  }
  function itemFromDraw(h, d) {
    var board = d.boardId ? h.getBoard(d.boardId) : null;
    var info = d.boardId ? boardInfoFor(h, d.boardId) : null;
    var tier = info ? tierOfInfo(h, info, d.grade) : null;
    var label = d.tierLabel || (tier && tier.label) || (h.gradeName(d.grade) || '실물');
    return {
      label: label,
      grade: d.grade,
      boardId: d.boardId || null,
      boardTitle: (info && info.title) || (board ? board.title : ''),
      n: d.n,
      img: tierImageUrl(h, d.boardId, d.grade, label)
    };
  }
  function itemFromView(h, it) {
    it = it || {};
    var board = it.board_id ? h.getBoard(it.board_id) : null;
    var info = it.board_id ? boardInfoFor(h, it.board_id) : null;
    var label = it.item_label || (h.gradeName(it.grade) || '실물');
    return {
      label: label,
      grade: it.grade || '',
      boardId: it.board_id || null,
      boardTitle: it.board_title || (info && info.title) || (board ? board.title : ''),
      n: it.n,
      img: tierImageUrl(h, it.board_id, it.grade, label)
    };
  }
  function pushBoardId(arr, id) { if (id && arr.indexOf(id) === -1) arr.push(id); }
  function itemBoardIds(items, out) {
    (items || []).forEach(function (it) { if (it) pushBoardId(out, it.board_id); });
    return out;
  }
  function listingBoardIds(listings) {
    var out = [];
    (listings || []).forEach(function (l) {
      if (!l) return;
      pushBoardId(out, l.board_id);
      itemBoardIds(l.items, out);
      itemBoardIds(l.counterparty_items, out);   /* v4.9.101 — 완료 글 상대 실물 판 이미지 */
    });
    return out;
  }
  function offerBoardIds(offers) {
    var out = [];
    (offers || []).forEach(function (o) {
      if (!o) return;
      itemBoardIds(o.owner_items, out);
      itemBoardIds(o.proposer_items, out);
    });
    return out;
  }
  function drawBoardIds(draws) {
    var out = [];
    (draws || []).forEach(function (d) { if (d) pushBoardId(out, d.boardId); });
    return out;
  }
  function adminBoardIds(records) {
    var out = [];
    (records || []).forEach(function (r) {
      if (!r) return;
      itemBoardIds(r.a_items, out);
      itemBoardIds(r.b_items, out);
    });
    return out;
  }
  function noLabel(it) {
    var g = gradeU(it && it.grade);
    if (g === 'LAST') return '라스트원';
    if (g === 'MIDDLE') return '미들상';
    return (it && it.n != null) ? ('번호 ' + it.n) : '';
  }
  function subText(it) {
    return [it.boardTitle || '', noLabel(it) || ''].filter(function (x) { return !!x; }).join(' · ');
  }
  function gradeBadge(h, grade) {
    if (!grade) return '';
    var name = h.gradeName(grade) || h.gradeLetter(grade) || grade;
    return '<span class="ex-grade" style="background:' + esc(h.gradeColor(grade)) + ';color:' + esc(h.gradeOnColor(grade)) + '">' + esc(name) + '</span>';
  }
  /* 라벨에 이미 등급 표기가 붙어 있으면 두 번 붙이지 않는다. (예: '딸기 랏코 A상' + 'A상' → 그대로) */
  function withGrade(h, label, grade) {
    var text = String(label == null ? '' : label);
    var g = h.gradeName(grade) || '';
    if (!g) return text;
    if (text.slice(-g.length) === g) return text;
    return (text + ' ' + g).trim();
  }
  /* v4.9.101 — 실물 썸네일 확대(라이트박스)용 data 속성. 이미지가 없으면 등급 글자를 크게 보여 준다. */
  function zoomDataAttrs(h, it) {
    if (!it) return '';
    var g = it.grade || '';
    var gradeName = h.gradeName(g) || h.gradeLetter(g) || g;
    var label = String(it.label == null ? '' : it.label);
    return ' data-ex-zoom="1" role="button" tabindex="0"' +
      ' data-img="' + esc(it.img || '') + '"' +
      ' data-label="' + esc(label) + '"' +
      ' data-grade="' + esc(g) + '"' +
      ' data-grade-name="' + esc(gradeName) + '"' +
      ' data-grade-letter="' + esc(h.gradeLetter(g) || '?') + '"' +
      ' data-color="' + esc(h.gradeColor(g) || '#8b7a66') + '"' +
      ' data-on-color="' + esc(h.gradeOnColor(g) || '#fff') + '"' +
      ' data-board="' + esc(it.boardTitle || '') + '"' +
      ' data-num="' + esc(noLabel(it)) + '"' +
      ' aria-label="' + esc((withGrade(h, label, g) || '실물') + ' 크게 보기') + '"';
  }
  function tileHTML(h, it, big) {
    var cls = 'ex-tile' + (big ? ' ex-tile-lg' : '') + ' is-zoomable';
    var za = zoomDataAttrs(h, it);
    if (it.img) return '<span class="' + cls + '"' + za + '><img src="' + esc(it.img) + '" alt="' + esc(it.label) + '" loading="lazy" decoding="async"></span>';
    return '<span class="' + cls + ' ex-tile-letter"' + za + ' style="background:' + esc(h.gradeColor(it.grade)) + ';color:' + esc(h.gradeOnColor(it.grade)) + '">' + esc(h.gradeLetter(it.grade) || '?') + '</span>';
  }
  function thumbHTML(h, it, cls, zoomable) {
    var zc = zoomable ? ' is-zoomable' : '';
    var za = zoomable ? zoomDataAttrs(h, it) : '';
    if (it.img) return '<span class="' + cls + zc + '"' + za + '><img src="' + esc(it.img) + '" alt="' + esc(it.label) + '" loading="lazy" decoding="async"></span>';
    return '<span class="' + cls + ' is-letter' + zc + '"' + za + ' style="background:' + esc(h.gradeColor(it.grade)) + ';color:' + esc(h.gradeOnColor(it.grade)) + '">' + esc(h.gradeLetter(it.grade) || '?') + '</span>';
  }
  function listItemBoxHTML(h, items, big) {
    if (!items.length) return '<div class="ex-item-box"><div class="ex-mini-empty" style="padding:12px;text-align:center">실물 정보가 없어요.</div></div>';
    return '<div class="ex-item-box">' + items.map(function (it) {
      return '<div class="' + (big ? 'ex-give-item' : 'ex-o-row') + '">' +
        (big ? thumbHTML(h, it, 'ex-big-thumb', true) : thumbHTML(h, it, 'ex-o-thumb', true)) +
        '<div class="ex-item-info">' +
          '<div class="' + (big ? 'ex-item-name' : 'ex-o-name') + '">' + esc(withGrade(h, it.label, it.grade)) + '</div>' +
          '<div class="' + (big ? 'ex-item-sub' : 'ex-o-sub') + '">' + esc(subText(it)) + '</div>' +
        '</div>' +
        (big ? '<span class="ex-item-qty">1개</span>' : '<span class="ex-o-check">✓</span>') +
      '</div>';
    }).join('') + '</div>';
  }

  function myBoardIds(h) {
    var ids = {};
    (h.myDraws || []).forEach(function (d) { if (drawEligible(d, h) && d.boardId) ids[d.boardId] = 1; });
    return ids;
  }
  function pickedIds() {
    return Object.keys(S.picked).filter(function (k) { return S.picked[k]; });
  }
  function findListing(id) {
    var list = S.listings || [];
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function findOffer(id) {
    var list = S.offers || [];
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }

  /* ---------- 데이터 로드 (고객) ---------- */
  function resetForUser() {
    /* v4.9.101 — 계정 전환·로그아웃 시 열려 있던 확대 라이트박스도 닫는다 */
    var zb = (typeof document !== 'undefined') ? document.getElementById('exZoom') : null;
    if (zb && !zb.hidden) closeZoom();
    S.loadedFor = null; S.loading = false; S.unavailable = false; S.error = '';
    S.listings = []; S.offers = []; S.expandedWants = {};
    S.screen = 'list'; S.filter = 'all';
    S.wantNote = ''; S.wantCount = 1; S.picked = {}; S.agree = false; S.busy = false;
    S.applyListing = null; S.applyPicked = {}; S.applyNote = ''; S.applyAgree = false;
    S.offer = null;
    S.editListing = null; S.editNote = ''; S.editCount = 1;
    S.removeListing = null; S.removeReason = '';
  }
  function ensureLoaded(h) {
    if (!h || !h.sb || !h.me) return;
    if (S.loading) return;
    if (S.loadedFor === S.uid) return;
    S.loading = true;
    S.error = '';
    loadCustomer(h).catch(function () {}).then(function () {
      S.loading = false;
      if (S.uid && document.getElementById('exchangeView')) paint();
    });
  }
  async function loadCustomer(h) {
    var sb = h.sb;
    try {
      var lr = await sb.from('exchange_public_listings').select('*').order('created_at', { ascending: false }).limit(200);
      if (lr.error) {
        if (isMissing(lr.error)) { S.unavailable = true; S.loadedFor = S.uid; return; }
        throw lr.error;
      }
      var or = await sb.from('exchange_offer_details').select('*')
        .eq('viewer_is_owner', true).eq('status', 'pending')
        .order('created_at', { ascending: false }).limit(100);
      if (or.error) {
        if (isMissing(or.error)) { S.unavailable = true; S.loadedFor = S.uid; return; }
        throw or.error;
      }
      S.listings = lr.data || [];
      S.offers = or.data || [];
      /* v4.9.94 — 목록·신청·내 보관함 실물이 가리키는 판(마감·준비중 판 포함)의 등급 이미지를 먼저 받아 둔다 */
      try {
        await ensureBoardInfo(h, listingBoardIds(S.listings)
          .concat(offerBoardIds(S.offers))
          .concat(drawBoardIds(h.myDraws || [])));
      } catch (eT) {}
      S.unavailable = false;
      S.error = '';
      S.loadedFor = S.uid;
    } catch (e) {
      S.error = netMessage(e) || 'load';
      S.loadedFor = S.uid;   /* 같은 화면에서 요청 폭주를 막는다 — 다시 시도는 버튼으로 */
    }
  }
  function reload(h) {
    boardInfoMiss = {};   /* 다시 시도 버튼·재진입 때는 이미지 판 조회도 다시 허용 */
    S.loadedFor = null; S.loading = false; S.error = '';
    ensureLoaded(h);
    paint();
  }

  /* ---------- 그리기 (고객 화면) ---------- */
  function ribbonHTML() {
    return '<div class="ex-ribbon"><i></i>실물 맞교환<b>(1:1·다수 N:M)</b> · 수수료 무료 · 현금거래 금지</div>';
  }
  function pageHeadHTML(h) {
    var mine = h && h.me;
    return '<div class="ex-head"><h1>트레이드</h1>' +
      (mine ? '<button type="button" class="ex-write-btn" data-action="ex-open-create">+ 글쓰기</button>' : '') +
      '</div>';
  }
  function gateHTML(icon, title, sub, btns) {
    return '<div class="ex-gate">' +
      '<span class="ex-gate-ico" aria-hidden="true">' + icon + '</span>' +
      '<h2>' + esc(title) + '</h2>' +
      (sub ? '<p>' + sub + '</p>' : '') +
      (btns ? '<div class="ex-gate-btns">' + btns + '</div>' : '') +
      '</div>';
  }

  function viewHTML(h) {
    var inner = '';
    if (!h) {
      inner = gateHTML('🔁', '트레이드', '잠시 후 다시 시도해 주세요.');
      return ribbonHTML() + '<div class="container ex-page">' + pageHeadHTML(null) + inner + '</div>';
    }
    if (!h.me) {
      inner = pageHeadHTML(null) + gateHTML('🔁', '트레이드',
        '실물 1:1 · 다수 N:M 맞교환.<br>로그인 후 내 보관함 실물로 교환을 신청할 수 있어요.',
        '<button type="button" class="ex-gate-btn is-yellow" data-action="ex-login">로그인</button>');
      return ribbonHTML() + '<div class="container ex-page">' + inner + '</div>';
    }
    if (h.mode !== 'supabase' || !h.sb) {
      inner = pageHeadHTML(null) + gateHTML('🔁', READY_TEXT, '지금 준비하고 있어요. 곧 열립니다.');
      return ribbonHTML() + '<div class="container ex-page">' + inner + '</div>';
    }
    if (S.unavailable) {
      inner = pageHeadHTML(null) + gateHTML('🔁', READY_TEXT, '지금 준비하고 있어요. 곧 열립니다.');
      return ribbonHTML() + '<div class="container ex-page">' + inner + '</div>';
    }
    if (S.error) {
      inner = pageHeadHTML(null) + gateHTML('⚠️', '트레이드를 불러오지 못했어요',
        esc(S.error === 'load' ? '잠시 후 다시 시도해 주세요.' : S.error),
        '<button type="button" class="ex-gate-btn is-yellow" data-action="ex-retry">다시 시도</button>');
      return ribbonHTML() + '<div class="container ex-page">' + inner + '</div>';
    }
    if (S.loadedFor !== S.uid) {
      inner = pageHeadHTML(h) + '<div class="ex-loading">트레이드를 불러오는 중…</div>';
      return ribbonHTML() + '<div class="container ex-page">' + inner + '</div>';
    }
    if (S.screen === 'create') {
      return ribbonHTML() + '<div class="container ex-page">' + createHTML(h) + '</div>';
    }
    return ribbonHTML() + '<div class="container ex-page">' + listHTML(h) + '</div>';
  }

  /* v4.9.97 — 교환 완료(목록 유지) 글 판별. DB 상태는 matched 이고 view 가 completed 로 내려주며 둘 다 완료로 본다. */
  function isDoneListing(l) {
    var st = String((l && l.status) || '');
    return st === 'completed' || st === 'matched';
  }
  /* 열린 글(교환 가능)을 위로, 완료 글은 아래로. 각 묶음 안에서는 최신순 */
  function compareListings(a, b) {
    var ad = isDoneListing(a) ? 1 : 0, bd = isDoneListing(b) ? 1 : 0;
    if (ad !== bd) return ad - bd;
    var at = Date.parse(ad ? (a.completed_at || a.closed_at || a.created_at) : a.created_at) || 0;
    var bt = Date.parse(bd ? (b.completed_at || b.closed_at || b.created_at) : b.created_at) || 0;
    if (bt !== at) return bt - at;
    return String(b.id || '').localeCompare(String(a.id || ''));
  }

  function chipsHTML(h) {
    var all = S.listings || [];
    var recvN = (S.offers || []).length;
    var chip = function (key, label, n) {
      return '<button type="button" class="ex-chip' + (S.filter === key ? ' active' : '') + '" data-action="ex-filter" data-filter="' + key + '">' +
        label + (n ? '<span class="ex-chip-n">' + n + '</span>' : '') + '</button>';
    };
    return '<div class="ex-chips" role="tablist" aria-label="트레이드 목록 필터">' +
      chip('all', '전체', 0) +
      chip('myboards', '내가 가진 판', 0) +
      chip('mine', '내 글', 0) +
      chip('received', '받은 신청', recvN) +
      '</div>';
  }

  /* v4.9.101 — 카드 실물 타일 줄: 3개까지 + `+N`, 펼치면 추가 타일 전부 */
  function cardTilesHTML(h, items) {
    var tiles = items.slice(0, 3).map(function (it) { return tileHTML(h, it); }).join('');
    if (items.length > 3) {
      tiles += '<span class="ex-tile-more">+' + (items.length - 3) + '</span>';
      tiles += items.slice(3).map(function (it) { return '<span class="ex-tile-extra">' + tileHTML(h, it) + '</span>'; }).join('');
    }
    return tiles;
  }

  function listingCardHTML(h, l) {
    var items = (l.items || []).map(function (it) { return itemFromView(h, it); });
    var cpItems = (l.counterparty_items || []).map(function (it) { return itemFromView(h, it); });
    var giveN = Number(l.item_count || items.length) || 0;
    var wantN = Number(l.want_count) || 1;
    var isDone = isDoneListing(l);      /* v4.9.97 — 교환 완료 글 */
    var wantOpen = !!S.expandedWants[l.id];
    var cap = items.map(function (it) { return withGrade(h, it.label, it.grade); }).join(' · ');
    var cpCap = cpItems.map(function (it) { return withGrade(h, it.label, it.grade); }).join(' · ');
    var who = l.nickname || '회원';
    /* v4.9.101 — 교환 완료 카드 양방향: 상대 닉네임·상대 실물(counterparty_*)이 있을 때만.
       SQL 미적용·로그 없는 완료 글이면 hasPair=false → v4.9.97 단일 표시 그대로(fallback). */
    var cpNick = String(l.counterparty_nickname == null ? '' : l.counterparty_nickname).trim();
    var hasPair = isDone && (!!cpNick || cpItems.length > 0);
    var gotN = cpItems.length;
    var rightN = hasPair ? (gotN || wantN) : wantN;
    var isOne = giveN === 1 && rightN === 1;
    var badge = isDone
      ? '<span class="ex-when is-done' + (l.is_mine ? ' is-mine' : '') + '">교환 완료</span>'
      : '<span class="ex-when' + (l.is_mine ? ' is-mine' : '') + '">' + (l.is_mine ? '내 글' : '교환 가능') + '</span>';
    var footBtn;
    if (isDone) {
      /* v4.9.97 — 교환 완료 글: [교환 신청하기]·[수정]·[내리기] 숨김, 완료일시만 표시 */
      var doneDay = l.completed_at ? kstDay(l.completed_at) : '';
      footBtn = '<span class="ex-done-tag">' + (doneDay ? esc(doneDay) + ' · ' : '') + '교환 완료</span>';
    } else if (l.is_mine) {
      footBtn = '<span class="ex-mine-actions">' +
          '<button type="button" class="ex-edit-btn" data-action="ex-edit-listing" data-id="' + esc(l.id) + '">수정</button>' +
          '<button type="button" class="ex-cancel-btn" data-action="ex-cancel-listing" data-id="' + esc(l.id) + '">내리기</button>' +
        '</span>';
    } else {
      footBtn = '<button type="button" class="ex-apply-btn" data-action="ex-apply" data-id="' + esc(l.id) + '">교환 신청 ›</button>';
    }
    var topWho = hasPair
      ? ''
      : '<span class="ex-who"><span class="ex-av">' + esc(firstChar(who)) + '</span>' + esc(who) +
          ' <span class="ex-sep">·</span> ' + esc(isDone ? h.timeAgo(l.completed_at || l.created_at) : h.timeAgo(l.created_at)) + '</span>';
    /* v4.9.101 — 완료 카드: 작성자 닉네임 ↔ 상대 닉네임 */
    var pairLine = hasPair
      ? '<div class="ex-pair-line">' +
          '<span class="ex-pair-person"><span class="ex-av">' + esc(firstChar(who)) + '</span><span class="ex-pair-role">작성자</span><b>' + esc(who) + '</b></span>' +
          '<span class="ex-pair-arrow" aria-hidden="true">↔</span>' +
          '<span class="ex-pair-person"><span class="ex-av">' + esc(firstChar(cpNick || '회')) + '</span><span class="ex-pair-role">상대</span><b>' + esc(cpNick || '회원') + '</b></span>' +
          '<span class="ex-pair-ago">' + esc(h.timeAgo(l.completed_at || l.created_at)) + '</span>' +
        '</div>'
      : '';
    var wantBlock = '<div class="ex-want' + (hasPair ? ' ex-want-full' : '') + '" role="button" tabindex="0" data-action="ex-toggle-want" data-id="' + esc(l.id) + '" aria-expanded="' + (wantOpen ? 'true' : 'false') + '" aria-label="구해요 전체 보기">' +
          '<span class="ex-want-label">구해요</span>' +
          '<p class="ex-want-text">' + esc(l.want_note || '') + '</p>' +
          '<span class="ex-want-more" aria-hidden="true">' + (wantOpen ? '접기 ▴' : '더보기 ▾') + '</span>' +
        '</div>';
    var bodyHTML;
    if (hasPair) {
      /* v4.9.101 — 양쪽 실물 타일: 내놓은 것(작성자) ⇄ 받은 것(상대) */
      bodyHTML =
        '<div class="ex-body ex-body-pair">' +
          '<div class="ex-give ex-pair-side">' +
            '<div class="ex-tiles">' + cardTilesHTML(h, items) + '</div>' +
            '<div class="ex-give-cap"><b>내놓은 것 ' + esc(giveN) + '개</b><span>' + esc(cap || '실물') + '</span></div>' +
          '</div>' +
          '<div class="ex-swap" aria-hidden="true">⇄</div>' +
          '<div class="ex-got ex-pair-side">' +
            '<div class="ex-tiles">' + cardTilesHTML(h, cpItems) + '</div>' +
            '<div class="ex-give-cap"><b>받은 것 ' + esc(gotN) + '개</b><span>' + esc(cpCap || '실물') + '</span></div>' +
          '</div>' +
        '</div>' + wantBlock;
    } else {
      bodyHTML =
        '<div class="ex-body">' +
          '<div class="ex-give">' +
            '<div class="ex-tiles">' + cardTilesHTML(h, items) + '</div>' +
            '<div class="ex-give-cap"><b>내놓은 실물 ' + esc(giveN) + '개</b><span>' + esc(cap || '실물') + '</span></div>' +
          '</div>' +
          '<div class="ex-swap" aria-hidden="true">⇄</div>' +
          wantBlock +
        '</div>';
    }
    return '<article class="ex-card' + (isDone ? ' is-done' : '') + (hasPair ? ' is-pair' : '') + (wantOpen ? ' is-want-open' : '') + '" data-listing="' + esc(l.id) + '" data-status="' + esc(l.status || '') + '">' +
      '<div class="ex-top">' +
        '<span class="ex-ratio">' + esc(giveN) + ':' + esc(rightN) + ' <small>' + (isOne ? '맞교환' : '다수') + '</small></span>' +
        topWho +
        badge +
      '</div>' +
      pairLine +
      bodyHTML +
      '<div class="ex-foot">' +
        '<span class="ex-foot-meta"><b>' + esc(giveN) + '개</b> ↔ ' + esc(rightN) + '개 ' + (isDone ? '맞교환' : '희망') +
          (isDone && l.is_mine ? ' <span class="ex-mine-mini">내 글</span>' : '') + '</span>' +
        footBtn +
      '</div>' +
    '</article>';
  }

  function offerCardHTML(h, o) {
    var ownerItems = (o.owner_items || []).map(function (it) { return itemFromView(h, it); });
    var propItems = (o.proposer_items || []).map(function (it) { return itemFromView(h, it); });
    var on = Number(o.owner_count) || ownerItems.length;
    var pn = Number(o.proposer_count) || propItems.length;
    var isOne = on === 1 && pn === 1;
    var who = o.proposer_nickname || '회원';
    var tiles = ownerItems.slice(0, 3).map(function (it) { return tileHTML(h, it); }).join('');
    var theirCap = propItems.map(function (it) { return it.label; }).join(' · ');
    return '<article class="ex-card" data-offer="' + esc(o.id) + '">' +
      '<div class="ex-top">' +
        '<span class="ex-ratio">' + esc(on) + ':' + esc(pn) + ' <small>' + (isOne ? '맞교환' : '다수') + '</small></span>' +
        '<span class="ex-who"><span class="ex-av">' + esc(firstChar(who)) + '</span>' + esc(who) +
          ' <span class="ex-sep">·</span> ' + esc(h.timeAgo(o.created_at)) + '</span>' +
        '<span class="ex-when is-mine">받은 신청</span>' +
      '</div>' +
      '<div class="ex-body">' +
        '<div class="ex-give">' +
          '<div class="ex-tiles">' + tiles + '</div>' +
          '<div class="ex-give-cap"><b>내가 줄 실물 ' + esc(on) + '개</b><span>' + esc(ownerItems.map(function (it) { return it.label; }).join(' · ') || '실물') + '</span></div>' +
        '</div>' +
        '<div class="ex-swap" aria-hidden="true">⇄</div>' +
        '<div class="ex-want"><span class="ex-want-label">' + esc(who) + ' 님이 줄 실물 ' + esc(pn) + '개</span>' +
          '<p class="ex-want-text">' + esc(o.message || theirCap || '교환 신청이 왔어요') + '</p></div>' +
      '</div>' +
      '<div class="ex-foot">' +
        '<span class="ex-foot-meta"><b>' + esc(on) + '개</b> ↔ <b>' + esc(pn) + '개</b></span>' +
        '<button type="button" class="ex-apply-btn" data-action="ex-open-offer" data-id="' + esc(o.id) + '">신청 확인 ›</button>' +
      '</div>' +
    '</article>';
  }

  function listHTML(h) {
    var head = pageHeadHTML(h) + chipsHTML(h);
    var body = '';
    if (S.filter === 'received') {
      var offers = S.offers || [];
      body = offers.length
        ? offers.map(function (o) { return offerCardHTML(h, o); }).join('')
        : '<div class="ex-empty"><b>받은 교환 신청이 없어요</b>내 글이나 트레이드에 신청이 오면 여기에 보여요.</div>';
    } else {
      var list = S.listings || [];
      if (S.filter === 'mine') list = list.filter(function (l) { return !!l.is_mine; });
      else if (S.filter === 'myboards') {
        var ids = myBoardIds(h);
        list = list.filter(function (l) {
          if (l.board_id && ids[l.board_id]) return true;
          if ((l.items || []).some(function (it) { return it.board_id && ids[it.board_id]; })) return true;
          /* v4.9.101 — 완료 글의 상대 실물 판도 내가 가진 판이면 포함 */
          return (l.counterparty_items || []).some(function (it) { return it.board_id && ids[it.board_id]; });
        });
      }
      /* v4.9.97 — 열린 글 먼저, 교환 완료 글은 아래에 차분하게 계속 노출 */
      list = list.slice().sort(compareListings);
      body = list.length
        ? list.map(function (l) { return listingCardHTML(h, l); }).join('')
        : '<div class="ex-empty"><b>' + (S.filter === 'mine' ? '내가 올린 트레이드 글이 없어요' : (S.filter === 'myboards' ? '내가 가진 판의 트레이드 글이 없어요' : '아직 올라온 트레이드 글이 없어요')) + '</b>' +
          (S.filter === 'mine' || S.filter === 'all' ? '오른쪽 위 <b style="display:inline">+ 글쓰기</b>로 첫 글을 올려 보세요.' : '다른 필터를 눌러 보세요.') + '</div>';
    }
    return head + '<div class="ex-cards">' + body + '</div>';
  }

  /* ---------- 글 올리기 ---------- */
  function createStorage(h) {
    var eligible = [], blocked = [], points = 0;
    (h.myDraws || []).forEach(function (d) {
      if (drawEligible(d, h)) eligible.push(d);
      else if (isPItem(d)) points++;
      else blocked.push(d);
    });
    return { eligible: eligible, blocked: blocked.slice(0, 12), points: points };
  }
  function storageRowHTML(h, d, eligible) {
    var it = itemFromDraw(h, d);
    var checked = !!S.picked[d.id];
    var thumb = thumbHTML(h, it, 'ex-sthumb');
    var inner = '<span class="ex-cbox" aria-hidden="true">' + (checked ? '✓' : (eligible ? '' : '🔒')) + '</span>' +
      thumb +
      '<div class="ex-sinfo">' +
        '<div class="ex-sname">' + esc(withGrade(h, it.label, d.grade)) + '</div>' +
        '<div class="ex-smeta">' + esc(subText(it)) + '</div>' +
      '</div>';
    if (eligible) {
      return '<button type="button" class="ex-srow' + (checked ? ' checked' : '') + '" data-action="ex-pick" data-id="' + esc(d.id) + '" aria-pressed="' + (checked ? 'true' : 'false') + '">' + inner + '</button>';
    }
    return '<div class="ex-srow disabled">' + inner +
      '<span class="ex-reason">' + esc(blockReason(d, h)) + '</span><span class="ex-flag">교환 불가</span></div>';
  }
  function createHTML(h) {
    var st = createStorage(h);
    var selected = pickedIds().length;
    var rows = st.eligible.map(function (d) { return storageRowHTML(h, d, true); }).join('') +
               st.blocked.map(function (d) { return storageRowHTML(h, d, false); }).join('');
    if (st.points > 0) {
      rows += '<div class="ex-points-note">P상·포인트 전환 완료 ' + st.points + '건은 실물이 아니라 교환할 수 없어요.</div>';
    }
    var list = rows ? '<div class="ex-storage-list">' + rows + '</div>'
      : '<div class="ex-empty"><b>교환할 수 있는 보관중 실물이 없어요</b>보관함에 <b style="display:inline">보관중</b>인 실물이 있어야 트레이드에 올릴 수 있어요.</div>';
    var wc = '';
    for (var i = 1; i <= 5; i++) {
      wc += '<button type="button" class="ex-wc-btn' + (Number(S.wantCount) === i ? ' active' : '') + '" data-action="ex-want-count" data-n="' + i + '">' + i + '</button>';
    }
    var noteLen = String(S.wantNote || '').length;
    return '<div class="ex-subhead">' +
        '<button type="button" class="ex-back" data-action="ex-back" aria-label="목록으로">‹</button>' +
        '<h1>트레이드 글 올리기</h1>' +
      '</div>' +
      '<div class="ex-want-card">' +
        '<div class="ex-want-head"><h2>어떤 인형 원해요?</h2><span class="ex-free-pill">자유롭게</span>' +
          '<span class="ex-char" id="exCharCount">' + noteLen + ' / 120</span></div>' +
        '<textarea class="ex-want-input" id="exWantNote" maxlength="120" rows="3" placeholder="예) 중화랏코 구해요! 공룡랏코 + 간호사랏코로도 교환 원해요" aria-label="어떤 인형을 원하는지">' + esc(S.wantNote || '') + '</textarea>' +
        '<div class="ex-want-hint"><b>예:</b> 받고 싶은 인형·등급·개수를 편하게 적어 주세요. 정해진 카테고리가 없어도 괜찮아요.</div>' +
      '</div>' +
      '<div class="ex-wantcount-row"><span>받고 싶은 실물 개수</span>' + wc + '</div>' +
      '<div class="ex-sec-head"><h2>줄 실물 고르기 <small>보관중 · 최대 5개</small></h2>' +
        '<span class="ex-count-pill" id="exPickCount">' + selected + '개 선택됨</span></div>' +
      list +
      '<div class="ex-wanted-note"><b>참고 ·</b> 현금 거래는 금지이며, 교환은 수수료 무료예요. 양쪽이 수락하면 보관함 소유권이 즉시 서로 바뀝니다.</div>' +
      '<label class="ex-agree"><input type="checkbox" id="exAgree"' + (S.agree ? ' checked' : '') + '> ' +
        '<span><b>현금거래 금지</b> · 수수료 무료 · 개인정보 비공개 약관에 동의해요</span></label>' +
      '<button type="button" class="ex-submit" data-action="ex-submit-create"' + (S.busy ? ' disabled' : '') + '>' + (S.busy ? '등록 중…' : '교환 글 등록') + '</button>';
  }

  /* ---------- 교환 신청 모달 ---------- */
  function applyModalHTML(h) {
    var l = S.applyListing;
    if (!l) return '';
    var items = (l.items || []).map(function (it) { return itemFromView(h, it); });
    var wantN = Number(l.want_count) || 1;
    var st = createStorage(h);
    var pickRows = st.eligible.slice(0, 40).map(function (d) {
      var it = itemFromDraw(h, d);
      var checked = !!S.applyPicked[d.id];
      return '<button type="button" class="ex-pick-row' + (checked ? ' checked' : '') + '" data-action="ex-apply-pick" data-id="' + esc(d.id) + '" aria-pressed="' + (checked ? 'true' : 'false') + '">' +
        '<span class="ex-cbox" aria-hidden="true">' + (checked ? '✓' : '') + '</span>' +
        thumbHTML(h, it, 'ex-sthumb') +
        '<div class="ex-sinfo"><div class="ex-sname">' + esc(withGrade(h, it.label, d.grade)) + '</div>' +
        '<div class="ex-smeta">' + esc(subText(it)) + '</div></div></button>';
    }).join('');
    if (!pickRows) pickRows = '<div class="ex-mini-empty" style="padding:14px;text-align:center">교환에 줄 수 있는 보관중 실물이 없어요.</div>';
    var n = Object.keys(S.applyPicked).filter(function (k) { return S.applyPicked[k]; }).length;
    return '<div class="ex-modal">' +
      '<div class="ex-modal-head"><span class="ex-eyebrow">교환 신청</span><h2 id="modalTitle">교환 신청하기</h2></div>' +
      '<div class="ex-modal-who"><span class="ex-av">' + esc(firstChar(l.nickname)) + '</span><b>' + esc(l.nickname || '회원') + '</b>' +
        '<span class="ex-ago">' + esc(h.timeAgo(l.created_at)) + '</span>' +
        '<span class="ex-ratio">' + esc(items.length || l.item_count || 0) + ':' + esc(wantN) + '</span>' +
        '<span class="ex-multi">' + (Number(l.item_count) === 1 && wantN === 1 ? '1:1 맞교환' : '다수 맞교환') + '</span></div>' +
      '<div class="ex-side-label"><b>' + esc(l.nickname || '회원') + ' 님이 주는 실물</b><span class="ex-cnt">' + esc(items.length) + '개</span></div>' +
      listItemBoxHTML(h, items, false) +
      '<div class="ex-field"><label>구해요</label><div class="ex-want" style="background:#f7f1e7">' +
        '<p class="ex-want-text" style="-webkit-line-clamp:6">' + esc(l.want_note || '') + '</p></div></div>' +
      '<div class="ex-side-label"><b>내가 줄 실물 고르기</b><span class="ex-cnt">' + n + '개 선택</span></div>' +
      '<div class="ex-pick-list">' + pickRows + '</div>' +
      '<div class="ex-field"><label for="exApplyNote">한마디 (선택)</label>' +
        '<input class="ex-input" id="exApplyNote" type="text" maxlength="200" placeholder="예) 1:1로 바로 교환해요" value="' + esc(S.applyNote || '') + '"></div>' +
      '<label class="ex-agree"><input type="checkbox" id="exApplyAgree"' + (S.applyAgree ? ' checked' : '') + '> ' +
        '<span><b>현금거래 금지</b> · 수수료 무료 · 개인정보 비공개 약관에 동의해요</span></label>' +
      '<div class="ex-notice"><p>상대가 수락하면 보관함 소유권이 즉시 맞교환됩니다.</p>' +
        '<p>양쪽 모두 수락해야 성립하며, 개인 연락처·주소는 서로 공개되지 않아요.</p></div>' +
      '<div class="ex-modal-btns">' +
        '<button type="button" class="ex-reject-btn" data-action="close-modal">취소</button>' +
        '<button type="button" class="ex-confirm-btn" data-action="ex-apply-submit" data-id="' + esc(l.id) + '"' + (S.busy ? ' disabled' : '') + '>교환 신청하기</button>' +
      '</div>' +
    '</div>';
  }

  /* ---------- v4.9.96: 내 글 수정 모달 ---------- */
  function editModalHTML(h) {
    var l = S.editListing;
    if (!l) return '';
    var noteLen = String(S.editNote || '').length;
    var wc = '';
    for (var i = 1; i <= 5; i++) {
      wc += '<button type="button" class="ex-wc-btn' + (Number(S.editCount) === i ? ' active' : '') + '" data-action="ex-edit-count" data-n="' + i + '">' + i + '</button>';
    }
    return '<div class="ex-modal">' +
      '<div class="ex-modal-head"><span class="ex-eyebrow">내 글 수정</span><h2 id="modalTitle">트레이드 글 수정</h2></div>' +
      '<div class="ex-field"><label>내놓은 실물</label><div class="ex-log-text" style="margin-top:0">' + esc(l.give_label || '실물') + '</div></div>' +
      '<div class="ex-want-card" style="margin-top:10px">' +
        '<div class="ex-want-head"><h2>어떤 인형 원해요?</h2><span class="ex-char" id="exEditCharCount">' + noteLen + ' / 120</span></div>' +
        '<textarea class="ex-want-input" id="exEditNote" maxlength="120" rows="3" placeholder="예) 중화랏코 구해요!" aria-label="어떤 인형을 원하는지">' + esc(S.editNote || '') + '</textarea>' +
      '</div>' +
      '<div class="ex-wantcount-row"><span>받고 싶은 실물 개수</span>' + wc + '</div>' +
      '<div class="ex-notice"><p>수정해도 올려 둔 실물과 받은 교환 신청은 그대로 유지돼요.</p></div>' +
      '<div class="ex-modal-btns">' +
        '<button type="button" class="ex-reject-btn" data-action="close-modal">취소</button>' +
        '<button type="button" class="ex-confirm-btn" data-action="ex-edit-submit" data-id="' + esc(l.id) + '"' + (S.busy ? ' disabled' : '') + '>수정 저장</button>' +
      '</div>' +
    '</div>';
  }

  /* ---------- v4.9.96: 글 내리기 확인 모달 (본인 글 · 관리자) ---------- */
  function removeModalHTML(h) {
    var r = S.removeListing;
    if (!r) return '';
    var mine = r.mine !== false;
    return '<div class="ex-modal">' +
      '<div class="ex-modal-head"><span class="ex-eyebrow">' + (mine ? '내 글 내리기' : '관리자 내리기') + '</span>' +
        '<h2 id="modalTitle">' + (mine ? '트레이드 글을 내릴까요?' : '트레이드 글을 관리자로 내릴까요?') + '</h2></div>' +
      '<div class="ex-field"><label>대상 글</label><div class="ex-log-text" style="margin-top:0">' + esc(r.label || '트레이드 글') + '</div></div>' +
      '<div class="ex-notice">' +
        '<p>' + (mine
          ? '내리면 이 글은 목록에서 사라지고, 올려 둔 실물의 트레이드 잠금이 바로 풀려 보관함에서 다시 배송·교환·전환할 수 있어요.'
          : '내리면 이 글과 대기 중인 교환 신청이 취소되고, 양쪽에 걸린 실물의 트레이드 잠금이 즉시 풀려요.') + '</p>' +
        '<p>이미 성사된 교환은 바뀌지 않아요.</p>' +
      '</div>' +
      '<div class="ex-field"><label for="exRemoveReason">' + (mine ? '내리는 이유 (선택)' : '내리는 이유 (선택 · 관리자 기록)') + '</label>' +
        '<input class="ex-input" id="exRemoveReason" type="text" maxlength="120" placeholder="' + (mine ? '예) 교환 완료 · 조건 변경' : '예) 부적절한 글 · 오류 글') + '" value="' + esc(S.removeReason || '') + '"></div>' +
      '<div class="ex-modal-btns">' +
        '<button type="button" class="ex-reject-btn" data-action="close-modal">닫기</button>' +
        '<button type="button" class="ex-confirm-btn" data-action="ex-remove-submit" data-id="' + esc(r.id) + '"' + (S.busy ? ' disabled' : '') + '>' + (mine ? '글 내리기' : '관리자 내리기') + '</button>' +
      '</div>' +
    '</div>';
  }

  /* ---------- 받은 신청(수락) 모달 ---------- */
  function offerModalHTML(h) {
    var o = S.offer;
    if (!o) return '';
    var ownerItems = (o.owner_items || []).map(function (it) { return itemFromView(h, it); });
    var propItems = (o.proposer_items || []).map(function (it) { return itemFromView(h, it); });
    var on = Number(o.owner_count) || ownerItems.length;
    var pn = Number(o.proposer_count) || propItems.length;
    var who = o.proposer_nickname || '회원';
    var isOne = on === 1 && pn === 1;
    return '<div class="ex-modal">' +
      '<div class="ex-modal-head"><h2 id="modalTitle">교환 신청이 왔어요</h2></div>' +
      '<div class="ex-modal-who"><span class="ex-av">' + esc(firstChar(who)) + '</span><b>' + esc(who) + '</b>' +
        '<span class="ex-ago">' + esc(h.timeAgo(o.created_at)) + '</span>' +
        '<span class="ex-ratio">' + esc(on) + ':' + esc(pn) + '</span>' +
        '<span class="ex-multi">' + (isOne ? '1:1 맞교환' : '다수 맞교환') + '</span></div>' +
      (o.message ? '<div class="ex-field"><label>신청 한마디</label><div class="ex-log-text" style="margin-top:0">' + esc(o.message) + '</div></div>' : '') +
      '<div class="ex-side-label"><b>내가 주는 실물</b><span class="ex-cnt">' + esc(on) + '개</span></div>' +
      listItemBoxHTML(h, ownerItems, true) +
      '<div class="ex-swap-divider"><span class="ex-line"></span><span class="ex-round" aria-hidden="true">⇄</span><span class="ex-line"></span></div>' +
      '<div class="ex-side-label"><b>' + esc(who) + ' 님이 주는 실물</b><span class="ex-cnt">' + esc(pn) + '개</span></div>' +
      listItemBoxHTML(h, propItems, false) +
      '<div class="ex-total-bar"><b>총 ' + esc(on) + '개 ↔ ' + esc(pn) + '개</b> 맞교환 확정 ⇄</div>' +
      '<div class="ex-notice"><p>양쪽 모두 수락하면 보관함 소유권이 즉시 맞교환됩니다.</p>' +
        '<p>개인 연락처·주소는 서로 공개되지 않으며 현금 거래는 금지됩니다.</p></div>' +
      '<div class="ex-modal-btns">' +
        '<button type="button" class="ex-reject-btn" data-action="ex-offer-reject" data-id="' + esc(o.id) + '"' + (S.busy ? ' disabled' : '') + '>거절</button>' +
        '<button type="button" class="ex-confirm-btn" data-action="ex-offer-accept" data-id="' + esc(o.id) + '"' + (S.busy ? ' disabled' : '') + '>⇄ 교환 확정하기</button>' +
      '</div>' +
    '</div>';
  }

  function paintModal(h) {
    var mp = document.getElementById('modalPanel');
    if (!mp || !mp.querySelector('.ex-modal')) return;
    if (S.offer) mp.innerHTML = offerModalHTML(h);
    else if (S.applyListing) mp.innerHTML = applyModalHTML(h);
    else if (S.editListing) mp.innerHTML = editModalHTML(h);
    else if (S.removeListing) mp.innerHTML = removeModalHTML(h);
  }

  /* ---------- v4.9.101: 실물 이미지 확대 라이트박스 (.ex-lightbox) ----------
     · 트레이드 목록 카드 타일·완료 카드 양쪽 타일·펼친 추가 타일·교환 신청/수락 모달의 실물 타일을
       누르면 화면 가득 큰 이미지 + 등급 배지 + 상품명 + 번호(·판명)를 보여 준다.
     · 닫기: [✕ 닫기] 버튼 · 배경 탭 · Esc. (app.js 의 .img-lightbox 와 겹치지 않는 전용 클래스) */
  var zoomPrevOverflow = '';
  var zoomLastFocus = null;

  function zoomBoxEl() {
    var el = document.getElementById('exZoom');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'exZoom';
    el.className = 'ex-lightbox';
    el.hidden = true;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-label', '실물 이미지 크게 보기');
    el.innerHTML =
      '<button type="button" class="ex-lb-backdrop" data-ex-zoom-close="1" aria-label="닫기" tabindex="-1"></button>' +
      '<figure class="ex-lb-figure">' +
        '<div class="ex-lb-stage" id="exZoomStage"></div>' +
        '<figcaption class="ex-lb-cap">' +
          '<span class="ex-lb-grade" id="exZoomGrade"></span>' +
          '<span class="ex-lb-text"><b id="exZoomName"></b><em id="exZoomMeta"></em></span>' +
        '</figcaption>' +
      '</figure>' +
      '<button type="button" class="ex-lb-close" data-ex-zoom-close="1" aria-label="닫기">✕ 닫기</button>' +
      '<p class="ex-lb-hint">배경을 누르거나 Esc 로 닫혀요</p>';
    document.body.appendChild(el);
    return el;
  }

  function openZoom(el) {
    if (!el) return;
    var src = el.getAttribute('data-img') || '';
    var label = el.getAttribute('data-label') || '';
    var gradeName = el.getAttribute('data-grade-name') || '';
    var letter = el.getAttribute('data-grade-letter') || '?';
    var color = el.getAttribute('data-color') || '#8b7a66';
    var onColor = el.getAttribute('data-on-color') || '#fff';
    var board = el.getAttribute('data-board') || '';
    var num = el.getAttribute('data-num') || '';
    var box = zoomBoxEl();
    var stage = document.getElementById('exZoomStage');
    if (stage) {
      stage.innerHTML = src
        ? '<img class="ex-lb-img" src="' + esc(src) + '" alt="' + esc((label || '실물') + ' 이미지') + '" decoding="async">'
        : '<span class="ex-lb-letter" style="background:' + esc(color) + ';color:' + esc(onColor) + '">' + esc(letter) + '</span>';
    }
    var gb = document.getElementById('exZoomGrade');
    if (gb) {
      gb.textContent = gradeName;
      gb.style.background = color;
      gb.style.color = onColor;
      gb.hidden = !gradeName;
    }
    var nm = document.getElementById('exZoomName');
    if (nm) nm.textContent = label || '실물';
    var meta = document.getElementById('exZoomMeta');
    if (meta) meta.textContent = [num, board].filter(function (x) { return !!x; }).join(' · ');
    zoomLastFocus = el;
    zoomPrevOverflow = document.body.style.overflow || '';
    document.body.style.overflow = 'hidden';
    box.hidden = false;
    var cb = box.querySelector('.ex-lb-close');
    if (cb) setTimeout(function () { try { cb.focus({ preventScroll: true }); } catch (e) {} }, 30);
  }

  function closeZoom() {
    var box = document.getElementById('exZoom');
    if (!box || box.hidden) return;
    box.hidden = true;
    var stage = document.getElementById('exZoomStage');
    if (stage) stage.innerHTML = '';
    document.body.style.overflow = zoomPrevOverflow || '';
    var lf = zoomLastFocus;
    zoomLastFocus = null;
    if (lf && lf.focus) { try { lf.focus({ preventScroll: true }); } catch (e) {} }
  }

  function zoomIsOpen() {
    var box = (typeof document !== 'undefined') ? document.getElementById('exZoom') : null;
    return !!(box && !box.hidden);
  }

  /* ---------- 동작: 글 등록 / 신청 / 수락 / 거절 ---------- */
  async function submitCreate(h) {
    if (S.busy) return;
    var note = String(S.wantNote || '').trim();
    if (note.length < 2) return toast(h, '어떤 인형을 원하는지 2자 이상 적어 주세요.', 'err');
    if (note.length > 120) return toast(h, '구해요 문구는 120자까지 적을 수 있어요.', 'err');
    var ids = pickedIds();
    if (ids.length < 1) return toast(h, '줄 실물을 1개 이상 골라 주세요.', 'err');
    if (ids.length > 5) return toast(h, '한 쪽당 최대 5개까지 고를 수 있어요.', 'err');
    if (!S.agree) return toast(h, '현금거래 금지 약관에 동의해 주세요.', 'err');
    var byId = {};
    (h.myDraws || []).forEach(function (d) { byId[d.id] = d; });
    var picked = ids.map(function (id) { return byId[id]; });
    if (picked.some(function (d) { return !d; })) return toast(h, '보관함 정보를 다시 불러와 주세요.', 'err');
    if (!picked.every(function (d) { return drawEligible(d, h); })) return toast(h, '교환할 수 없는 실물이 섞여 있어요.', 'err');
    var items = picked.map(function (d) { return itemFromDraw(h, d); });
    var giveLabel = items.map(function (it) { return (it.label + ' ' + (h.gradeName(it.grade) || '')).trim(); }).join(' · ').slice(0, 200);
    S.busy = true; paint();
    var sb = h.sb;
    var listingId = null;
    try {
      var ins = await sb.from('exchange_listings').insert({
        owner_id: h.me.id,
        board_id: items[0].boardId || null,
        give_label: giveLabel,
        give_grade: items[0].grade || null,
        want_note: note,
        want_count: Number(S.wantCount) || 1,
        terms_version: TERMS_VERSION,
        terms_agreed_at: nowISO(),
        cash_trade_agreed: true
      }).select('id').single();
      if (ins.error) throw ins.error;
      listingId = ins.data.id;
      var it = await sb.from('exchange_listing_items').insert(ids.map(function (id) { return { listing_id: listingId, draw_id: id }; }));
      if (it.error) {
        try { await sb.from('exchange_listings').update({ status: 'cancelled', closed_at: nowISO(), cancel_reason: '등록 실패로 자동 취소' }).eq('id', listingId); } catch (e2) {}
        throw it.error;
      }
      toast(h, '트레이드 글을 등록했어요.', 'ok');
      S.screen = 'list'; S.filter = 'all';
      S.wantNote = ''; S.wantCount = 1; S.picked = {}; S.agree = false;
      S.busy = false;
      /* v4.9.95 — 방금 올린 실물이 보관함에서 '트레이드 중'으로 잠기도록 잠금 집합을 다시 읽는다 */
      try { if (h.refreshTradeLocks) await h.refreshTradeLocks(); } catch (eTL) {}
      reload(h);
      return;
    } catch (e) {
      toast(h, friendlyErr(e, 'create'), 'err');
    }
    S.busy = false; paint();
  }

  function openApply(h, listingId) {
    var l = findListing(listingId);
    if (!l) return toast(h, '글을 찾을 수 없어요.', 'err');
    if (isDoneListing(l)) return toast(h, '교환 완료된 글에는 신청할 수 없어요.', 'err');
    if (l.is_mine) return toast(h, '내 글에는 교환을 신청할 수 없어요.', 'err');
    S.applyListing = l; S.applyPicked = {}; S.applyNote = ''; S.applyAgree = false; S.offer = null;
    h.openModal(applyModalHTML(h));
  }

  async function submitApply(h, listingId) {
    if (S.busy) return;
    var l = findListing(listingId);
    if (!l) return toast(h, '글을 찾을 수 없어요.', 'err');
    if (isDoneListing(l)) return toast(h, '교환 완료된 글에는 신청할 수 없어요.', 'err');
    var ids = Object.keys(S.applyPicked).filter(function (k) { return S.applyPicked[k]; });
    if (ids.length < 1) return toast(h, '줄 실물을 1개 이상 골라 주세요.', 'err');
    if (ids.length > 5) return toast(h, '한 쪽당 최대 5개까지 고를 수 있어요.', 'err');
    if (!S.applyAgree) return toast(h, '현금거래 금지 약관에 동의해 주세요.', 'err');
    var byId = {};
    (h.myDraws || []).forEach(function (d) { byId[d.id] = d; });
    var picked = ids.map(function (id) { return byId[id]; });
    if (picked.some(function (d) { return !d || !drawEligible(d, h); })) return toast(h, '교환할 수 없는 실물이 섞여 있어요.', 'err');
    S.busy = true; paintModal(h);
    var sb = h.sb;
    var offerId = null;
    try {
      var ins = await sb.from('exchange_offers').insert({
        listing_id: l.id,
        proposer_id: h.me.id,
        message: (String(S.applyNote || '').trim() || null),
        terms_version: TERMS_VERSION,
        terms_agreed_at: nowISO(),
        cash_trade_agreed: true
      }).select('id').single();
      if (ins.error) throw ins.error;
      offerId = ins.data.id;
      var it = await sb.from('exchange_offer_items').insert(ids.map(function (id) { return { offer_id: offerId, draw_id: id }; }));
      if (it.error) {
        try { await sb.from('exchange_offers').update({ status: 'cancelled', responded_at: nowISO(), cancel_reason: '신청 실패로 자동 취소' }).eq('id', offerId); } catch (e2) {}
        throw it.error;
      }
      toast(h, '교환을 신청했어요. 상대가 수락하면 보관함이 맞바뀝니다.', 'ok');
      S.busy = false; S.applyListing = null; S.applyPicked = {}; S.applyNote = ''; S.applyAgree = false;
      try { h.closeModal(); } catch (e3) {}
      /* v4.9.95 — 신청에 올린 내 실물이 보관함에서 '트레이드 중'으로 잠기도록 잠금 집합을 다시 읽는다 */
      try { if (h.refreshTradeLocks) await h.refreshTradeLocks(); } catch (eTL) {}
      reload(h);
      return;
    } catch (e) {
      toast(h, friendlyErr(e, 'apply'), 'err');
    }
    S.busy = false; paintModal(h);
  }

  function openOffer(h, offerId) {
    var o = findOffer(offerId);
    if (!o) return toast(h, '신청을 찾을 수 없어요.', 'err');
    S.offer = o; S.applyListing = null;
    h.openModal(offerModalHTML(h));
  }

  async function acceptOffer(h, offerId) {
    if (S.busy) return;
    S.busy = true; paintModal(h);
    try {
      var r = await h.sb.rpc('accept_exchange_offer', { p_offer_id: offerId });
      if (r.error) throw r.error;
      var d = r.data || {};
      toast(h, '교환이 성사됐어요! (' + (d.ratio_label || '') + ') 보관함 실물이 서로 바뀌었어요.', 'ok');
      S.busy = false; S.offer = null;
      try { h.closeModal(); } catch (e2) {}
      try { await h.refresh(); } catch (e3) {}
      reload(h);
      return;
    } catch (e) {
      var msg = friendlyErr(e, 'accept');
      if (/PGRST202/.test(errText(e))) { S.unavailable = true; }
      toast(h, msg, 'err');
    }
    S.busy = false; paintModal(h);
  }

  async function rejectOffer(h, offerId) {
    if (S.busy) return;
    S.busy = true; paintModal(h);
    try {
      var r = await h.sb.rpc('reject_exchange_offer', { p_offer_id: offerId });
      if (r.error) throw r.error;
      toast(h, '교환 신청을 거절했어요.', 'ok');
      S.busy = false; S.offer = null;
      try { h.closeModal(); } catch (e2) {}
      reload(h);
      return;
    } catch (e) {
      toast(h, friendlyErr(e, 'reject'), 'err');
    }
    S.busy = false; paintModal(h);
  }

  /* ---------- v4.9.96: 내 글 수정 / 내리기 (관리자 내리기 포함) ---------- */
  function openEditListing(h, listingId) {
    var l = findListing(listingId);
    if (!l) return toast(h, '글을 찾을 수 없어요.', 'err');
    if (isDoneListing(l)) return toast(h, '교환 완료된 글은 수정할 수 없어요.', 'err');
    if (!l.is_mine) return toast(h, '내 글만 수정할 수 있어요.', 'err');
    S.editListing = l;
    S.editNote = String(l.want_note || '');
    S.editCount = Math.min(5, Math.max(1, Number(l.want_count) || 1));
    S.offer = null; S.applyListing = null; S.removeListing = null;
    h.openModal(editModalHTML(h), { noAutofocus: true });
  }

  async function submitEditListing(h, listingId) {
    if (S.busy) return;
    var l = S.editListing;
    if (!l || String(l.id) !== String(listingId)) return toast(h, '글을 찾을 수 없어요.', 'err');
    var note = String(S.editNote || '').trim();
    if (note.length < 2) return toast(h, '어떤 인형을 원하는지 2자 이상 적어 주세요.', 'err');
    if (note.length > 120) return toast(h, '구해요 문구는 120자까지 적을 수 있어요.', 'err');
    var count = Math.min(5, Math.max(1, Number(S.editCount) || 1));
    S.busy = true; paintModal(h);
    try {
      var res = await h.sb.from('exchange_listings')
        .update({ want_note: note, want_count: count })
        .eq('id', listingId)
        .eq('owner_id', h.me.id)
        .eq('status', 'open')
        .select('id');
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error('이미 내려졌거나 수정할 수 없는 글이에요. 새로고침 후 다시 시도해 주세요.');
      toast(h, '트레이드 글을 수정했어요.', 'ok');
      S.busy = false; S.editListing = null;
      try { h.closeModal(); } catch (e) {}
      reload(h);
      return;
    } catch (e) {
      toast(h, friendlyErr(e, 'edit'), 'err');
    }
    S.busy = false; paintModal(h);
  }

  function openRemoveListing(h, info) {
    if (!info || !info.id) return toast(h, '글을 찾을 수 없어요.', 'err');
    S.removeListing = info;
    S.removeReason = '';
    S.offer = null; S.applyListing = null; S.editListing = null;
    h.openModal(removeModalHTML(h), { noAutofocus: true });
  }

  async function submitRemoveListing(h, listingId) {
    if (S.busy) return;
    var info = S.removeListing;
    if (!info || String(info.id) !== String(listingId)) return toast(h, '글을 찾을 수 없어요.', 'err');
    var mine = info.mine !== false;
    var reason = String(S.removeReason || '').trim().slice(0, 120) || (mine ? '작성자 내리기' : '관리자 내리기');
    S.busy = true; paintModal(h);
    try {
      var q = h.sb.from('exchange_listings')
        .update({ status: 'cancelled', closed_at: nowISO(), cancel_reason: reason })
        .eq('id', listingId)
        .eq('status', 'open');
      if (mine) q = q.eq('owner_id', h.me.id);
      var res = await q.select('id');
      if (res.error) throw res.error;
      if (!res.data || !res.data.length) throw new Error('이미 내려졌거나 내릴 수 없는 글이에요. 새로고침 후 다시 시도해 주세요.');
      toast(h, mine
        ? '트레이드 글을 내렸어요. 올린 실물의 잠금이 풀렸습니다.'
        : '트레이드 글을 관리자 권한으로 내렸어요. 대기 신청과 실물 잠금도 함께 풀렸습니다.', 'ok');
      S.busy = false; S.removeListing = null; S.removeReason = '';
      try { h.closeModal(); } catch (e) {}
      try { if (h.refreshTradeLocks) await h.refreshTradeLocks(); } catch (eTL) {}
      if (mine) {
        reload(h);
      } else {
        S.adminLoaded = false; S.adminLoading = false;
        try { await loadAdmin(h); } catch (eAdm) {}
        reload(h);
      }
      return;
    } catch (e) {
      toast(h, friendlyErr(e, 'cancel'), 'err');
    }
    S.busy = false; paintModal(h);
  }

  /* ---------- 관리자: 트레이드 내역 ---------- */
  function adminReset(h) {
    S.adminLoaded = false; S.adminLoading = false; S.adminRecords = [];
    S.adminUnavailable = false; S.adminError = '';
    S.adminFilter = 'all'; S.adminQuery = ''; S.adminOpen = {};
    S.adminUid = h && h.me ? h.me.id : null;
  }
  async function loadAdmin(h) {
    if (S.adminLoading || !h || !h.sb) return;
    S.adminLoading = true; S.adminError = '';
    try {
      var r = await h.sb.from('admin_exchange_records').select('*').order('happened_at', { ascending: false }).limit(200);
      if (r.error) {
        if (isMissing(r.error)) { S.adminUnavailable = true; S.adminRecords = []; }
        else S.adminError = friendlyErr(r.error, 'admin');
      } else {
        S.adminRecords = r.data || [];
        try { await ensureBoardInfo(h, adminBoardIds(S.adminRecords)); } catch (eT2) {}
        S.adminUnavailable = false;
      }
    } catch (e) {
      S.adminError = netMessage(e) || '트레이드 내역을 불러오지 못했어요.';
    }
    S.adminLoaded = true;
    S.adminLoading = false;
    var root = document.getElementById('adminExchangeRoot');
    if (root) renderAdmin(root, H());
  }
  function adminItem(it) {
    it = it || {};
    return {
      label: it.item_label || '',
      grade: it.grade || '',
      boardTitle: it.board_title || '',
      n: it.n,
      img: '' /* 관리자 목록은 라벨 위주. 이미지는 판 캐시가 있으면 아래에서 채운다 */
    };
  }
  function adminItems(h, arr) {
    return (arr || []).map(function (raw) {
      var it = adminItem(raw);
      /* v4.9.95 — board_id 가 없어도(삭제된 판 복구 실물) 상품명 fallback 이미지를 채운다 */
      it.img = tierImageUrl(h, raw && raw.board_id, it.grade, it.label);
      if (raw && raw.board_id && !it.boardTitle) {
        var info = boardInfoFor(h, raw.board_id);
        if (info) it.boardTitle = info.title;
      }
      return it;
    });
  }
  function adminStatusText(st) {
    return st === 'completed' ? '교환 완료' : (st === 'in_progress' ? '진행 중' : '취소');
  }
  function kstDay(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      return d.toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' });
    } catch (e) { return ''; }
  }
  function adminVisibleRecords() {
    var q = String(S.adminQuery || '').trim().toLowerCase();
    return (S.adminRecords || []).filter(function (r) {
      if (S.adminFilter !== 'all' && r.status !== S.adminFilter) return false;
      if (!q) return true;
      var hay = [r.a_nickname, r.b_nickname, r.give_label, r.want_note].join(' ');
      (r.a_items || []).concat(r.b_items || []).forEach(function (it) { hay += ' ' + (it && (it.item_label + ' ' + it.board_title)) || ''; });
      return hay.toLowerCase().indexOf(q) !== -1;
    });
  }
  function adminStatsHTML() {
    var today = kstDay(new Date().toISOString());
    var recs = S.adminRecords || [];
    var t = recs.filter(function (r) { return kstDay(r.happened_at) === today; });
    var c = { completed: 0, in_progress: 0, cancelled: 0 };
    t.forEach(function (r) { if (c[r.status] != null) c[r.status]++; });
    return '오늘 <b>' + t.length + '건</b> · <span class="is-ok">완료 ' + c.completed + '</span> · ' +
      '<span class="is-wait">진행 ' + c.in_progress + '</span> · <span class="is-cancel">취소 ' + c.cancelled + '</span>' +
      ' <span style="color:#a99b87">(전체 ' + recs.length + '건)</span>';
  }
  function adminCardHTML(h, r) {
    var aItems = adminItems(h, r.a_items);
    var bItems = adminItems(h, r.b_items);
    var isDone = r.status === 'completed';
    var isProg = r.status === 'in_progress';
    var ratio = r.ratio_label || ((Number(r.a_count) || 0) + ':' + (Number(r.b_count) || 0));
    var aRole = 'A · 준 사람';
    var bRole = isDone ? 'B · 받은 사람' : (isProg ? 'B · 신청자' : 'B');
    var aMid = r.a_member_no ? ('회원 ID #' + String(r.a_member_no).slice(0, 6) + ' · 실물 ' + (Number(r.a_count) || 0) + '개') : '실물 0개';
    var bMid = r.b_id ? ('회원 ID #' + String(r.b_member_no || '').slice(0, 6) + ' · 실물 ' + (Number(r.b_count) || 0) + '개') : '신청 없음';
    var colA = '<div class="ex-log-col"><div class="ex-col-cap"><span>A가 준 실물</span><b>' + (Number(r.a_count) || 0) + '개</b></div>' +
      (aItems.length ? aItems.map(function (it) {
        return '<div class="ex-mini-item">' + thumbHTML(h, it, 'ex-mini-thumb') +
          '<div class="ex-mini-info"><div class="ex-mini-name">' + esc(withGrade(h, it.label, it.grade)) + '</div>' +
          '<div class="ex-mini-sub">' + esc(subText(it)) + '</div></div></div>';
      }).join('') : '<div class="ex-mini-empty">실물 없음</div>') + '</div>';
    var colB = '<div class="ex-log-col"><div class="ex-col-cap"><span>B가 준 실물</span><b>' + (Number(r.b_count) || 0) + '개</b></div>' +
      (bItems.length ? bItems.map(function (it) {
        return '<div class="ex-mini-item">' + thumbHTML(h, it, 'ex-mini-thumb') +
          '<div class="ex-mini-info"><div class="ex-mini-name">' + esc(withGrade(h, it.label, it.grade)) + '</div>' +
          '<div class="ex-mini-sub">' + esc(subText(it)) + '</div></div></div>';
      }).join('') : '<div class="ex-mini-empty">' + (isProg ? '아직 신청 없음' : '실물 없음') + '</div>') + '</div>';
    var textBlock = '';
    if (!isDone) {
      textBlock = '<div class="ex-log-text"><b>구해요</b> ' + esc(r.want_note || r.give_label || '-') +
        (r.cancel_reason ? '<span class="ex-log-reason">사유: ' + esc(r.cancel_reason) + '</span>' : '') + '</div>';
    }
    var open = !!S.adminOpen[r.record_id];
    var contact = open
      ? '<div class="ex-contact-box"><div class="ex-contact-cap">연락처 · 관리자 권한</div>' +
          '<div class="ex-contact-line"><b>A</b><span>' + esc(r.a_nickname || '') + ' · ' + esc(r.a_phone || '전화 없음') + ' · ' + esc(r.a_email || '이메일 없음') + '</span></div>' +
          (r.b_id ? '<div class="ex-contact-line"><b>B</b><span>' + esc(r.b_nickname || '') + ' · ' + esc(r.b_phone || '전화 없음') + ' · ' + esc(r.b_email || '이메일 없음') + '</span></div>' : '') +
        '</div>' : '';
    return '<article class="ex-log-card" data-record="' + esc(r.record_id) + '">' +
      '<div class="ex-log-top">' +
        '<span class="ex-ratio">' + esc(ratio) + (isDone ? ' <small>맞교환</small>' : '') + '</span>' +
        '<span class="ex-log-status is-' + esc(r.status) + '">' + adminStatusText(r.status) + '</span>' +
        '<span class="ex-log-time">' + esc(h.formatDateTime(r.happened_at)) + '</span>' +
      '</div>' +
      '<div class="ex-party-row">' +
        '<div class="ex-party"><span class="ex-party-role">' + aRole + '</span><b>' + esc(r.a_nickname || '회원') + '</b><span class="ex-party-mid">' + esc(aMid) + '</span></div>' +
        '<div class="ex-party-arrow" aria-hidden="true">⇄</div>' +
        '<div class="ex-party"><span class="ex-party-role">' + bRole + '</span><b>' + esc(r.b_nickname || (isProg ? '신청 대기' : '-')) + '</b><span class="ex-party-mid">' + esc(bMid) + '</span></div>' +
      '</div>' +
      '<div class="ex-log-rule"></div>' +
      '<div class="ex-log-items">' + colA + colB + '</div>' +
      textBlock +
      '<div class="ex-log-foot">' +
        '<div class="ex-admin-foot-left">' +
          '<button type="button" class="ex-contact-toggle" data-action="ex-admin-contact" data-id="' + esc(r.record_id) + '">🔒 연락처 ' + (open ? '접기' : '펼치기') + '</button>' +
          /* v4.9.96 — 관리자 트레이드 내역: 진행중 글을 부적절·오류 사유로 내리기 */
          (isProg ? '<button type="button" class="ex-cancel-btn" data-action="ex-admin-cancel-listing" data-id="' + esc(r.record_id) + '">내리기</button>' : '') +
        '</div>' +
        '<span class="muted small">관리자만 조회 가능</span>' +
      '</div>' + contact +
    '</article>';
  }
  function adminListInner(h) {
    var recs = adminVisibleRecords();
    if (!recs.length) return '<div class="ex-empty"><b>조건에 맞는 트레이드 내역이 없어요</b>' + (S.adminRecords.length ? '검색어나 필터를 바꿔 보세요.' : '트레이드 글이나 교환이 생기면 여기에 표시됩니다.') + '</div>';
    return recs.map(function (r) { return adminCardHTML(h, r); }).join('');
  }
  function adminHTML(h) {
    if (S.adminLoading && !S.adminLoaded) {
      return '<div class="ex-admin"><div class="ex-admin-head"><h2>트레이드 내역 <span class="ex-admin-only">관리자 전용</span></h2></div><div class="ex-loading">트레이드 내역을 불러오는 중…</div></div>';
    }
    if (S.adminUnavailable) {
      return '<div class="ex-admin"><div class="ex-admin-head"><h2>트레이드 내역 <span class="ex-admin-only">관리자 전용</span></h2></div>' +
        '<div class="ex-gate ex-admin-empty"><span class="ex-gate-ico" aria-hidden="true">🔁</span><h2>' + READY_TEXT + '</h2>' +
        '<p>Supabase SQL Editor에서 <b>kujiking_exchange_live_sql.txt</b> 를 실행하면 여기에 내역이 표시됩니다.</p></div></div>';
    }
    if (S.adminError) {
      return '<div class="ex-admin"><div class="ex-admin-head"><h2>트레이드 내역 <span class="ex-admin-only">관리자 전용</span></h2></div>' +
        '<div class="ex-gate ex-admin-empty"><span class="ex-gate-ico" aria-hidden="true">⚠️</span><h2>내역을 불러오지 못했어요</h2><p>' + esc(S.adminError) + '</p>' +
        '<div class="ex-gate-btns"><button type="button" class="ex-gate-btn is-yellow" data-action="ex-admin-retry">다시 시도</button></div></div></div>';
    }
    var chip = function (key, label) {
      return '<button type="button" class="ex-achip' + (S.adminFilter === key ? ' active' : '') + '" data-action="ex-admin-filter" data-filter="' + key + '">' + label + '</button>';
    };
    return '<div class="ex-admin">' +
      '<div class="ex-admin-head"><h2>트레이드 내역 <span class="ex-admin-only">관리자 전용</span></h2>' +
        '<p class="muted small">누가 누구와 어떤 실물을 바꿨는지 한눈에 확인합니다.</p></div>' +
      '<div class="ex-admin-filters">' +
        chip('all', '전체') + chip('completed', '교환 완료') + chip('in_progress', '진행중') + chip('cancelled', '취소') +
      '</div>' +
      '<div class="ex-admin-search"><input id="exAdminSearch" type="search" autocomplete="off" placeholder="닉네임 · 상품명 검색" aria-label="트레이드 내역 검색" value="' + esc(S.adminQuery || '') + '"></div>' +
      '<div class="ex-admin-stats" id="exAdminStats">' + adminStatsHTML() + '</div>' +
      '<div class="ex-admin-list" id="exAdminList">' + adminListInner(h) + '</div>' +
      '<p class="ex-admin-end muted small">쿠지킹 관리자 · 트레이드 내역</p>' +
    '</div>';
  }
  function renderAdmin(root, h) {
    if (!root) root = document.getElementById('adminExchangeRoot');
    if (!root) return;
    if (!h || !h.me || !h.me.isAdmin) return;
    if (S.adminUid !== h.me.id) adminReset(h);
    if (!S.adminLoaded && !S.adminLoading) loadAdmin(h);
    root.innerHTML = adminHTML(h);
  }
  function paintAdminList(h) {
    var st = document.getElementById('exAdminStats');
    if (st) st.innerHTML = adminStatsHTML();
    var li = document.getElementById('exAdminList');
    if (li) li.innerHTML = adminListInner(h);
  }

  /* ---------- 화면 갱신 ---------- */
  /* v4.9.97 — 접혀 있을 때 4줄을 넘는(잘린) 구해요 글에만 [더보기] 힌트를 보여 준다 */
  function syncWantToggles() {
    var root = document.getElementById('exchangeView');
    if (!root) return;
    var cards = root.querySelectorAll('.ex-card');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var tx = card.querySelector('.ex-want-text');
      if (!tx) continue;
      if (card.classList.contains('is-want-open')) { card.classList.add('has-more'); continue; }
      if (tx.scrollHeight > tx.clientHeight + 2) card.classList.add('has-more');
      else card.classList.remove('has-more');
    }
  }

  function paint() {
    var root = document.getElementById('exchangeView');
    if (!root) return;
    var h = H();
    root.innerHTML = viewHTML(h);
    syncWantToggles();
  }

  function render() {
    var root = document.getElementById('exchangeView');
    if (!root) return;
    var h = H();
    if (!h) { paint(); return; }
    var uid = h.me ? h.me.id : null;
    if (uid !== S.uid) { resetForUser(); S.uid = uid; }
    if (uid && h.mode === 'supabase' && h.sb) ensureLoaded(h);
    paint();
  }

  /* ---------- 이벤트 (문서 위임) ---------- */
  function onClick(e) {
    var tg = e.target;
    /* v4.9.101 — 실물 썸네일을 누르면 확대 라이트박스만 연다.
       카드의 구해요 펼치기(ex-toggle-want)나 교환 신청 등 다른 동작으로 번지지 않게 여기서 끝낸다. */
    var zt = tg && tg.closest ? tg.closest('[data-ex-zoom]') : null;
    if (zt) {
      if (e.stopPropagation) e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      if (e.preventDefault) e.preventDefault();
      openZoom(zt);
      return;
    }
    var zc = tg && tg.closest ? tg.closest('[data-ex-zoom-close]') : null;
    if (zc) {
      if (e.stopPropagation) e.stopPropagation();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      if (e.preventDefault) e.preventDefault();
      closeZoom();
      return;
    }
    var t = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
    if (!t) return;
    var action = t.getAttribute('data-action');
    if (!action || action.indexOf('ex-') !== 0) return;
    var h = H();
    if (!h) return;
    var id = t.getAttribute('data-id');
    switch (action) {
      case 'ex-login':
        try { h.openAuthModal('login'); } catch (err) {}
        break;
      case 'ex-retry':
        reload(h);
        break;
      case 'ex-open-create':
        S.screen = 'create'; S.agree = false;
        paint();
        try { window.scrollTo(0, 0); } catch (err) {}
        break;
      case 'ex-back':
        S.screen = 'list';
        paint();
        break;
      case 'ex-filter':
        S.filter = t.getAttribute('data-filter') || 'all';
        paint();
        break;
      case 'ex-want-count':
        S.wantCount = Math.min(5, Math.max(1, Number(t.getAttribute('data-n')) || 1));
        paint();
        break;
      case 'ex-pick': {
        var pid = id;
        if (S.picked[pid]) { delete S.picked[pid]; }
        else {
          if (pickedIds().length >= 5) { toast(h, '한 쪽당 최대 5개까지 고를 수 있어요.', 'err'); break; }
          S.picked[pid] = true;
        }
        paint();
        break;
      }
      case 'ex-submit-create':
        submitCreate(h);
        break;
      case 'ex-apply':
        openApply(h, id);
        break;
      case 'ex-apply-pick': {
        var aid = id;
        if (S.applyPicked[aid]) { delete S.applyPicked[aid]; }
        else {
          var n = Object.keys(S.applyPicked).filter(function (k) { return S.applyPicked[k]; }).length;
          if (n >= 5) { toast(h, '한 쪽당 최대 5개까지 고를 수 있어요.', 'err'); break; }
          S.applyPicked[aid] = true;
        }
        paintModal(h);
        break;
      }
      case 'ex-apply-submit':
        submitApply(h, id);
        break;
      case 'ex-open-offer':
        openOffer(h, id);
        break;
      case 'ex-offer-accept':
        acceptOffer(h, id);
        break;
      case 'ex-offer-reject':
        rejectOffer(h, id);
        break;
      /* v4.9.96 — 내 글 수정 / 내리기 · 관리자 내리기 */
      case 'ex-edit-listing':
        openEditListing(h, id);
        break;
      case 'ex-edit-count':
        if (!S.editListing) break;
        S.editCount = Math.min(5, Math.max(1, Number(t.getAttribute('data-n')) || 1));
        paintModal(h);
        break;
      case 'ex-edit-submit':
        submitEditListing(h, id);
        break;
      case 'ex-cancel-listing': {
        var cl = findListing(id);
        if (!cl) { toast(h, '글을 찾을 수 없어요.', 'err'); break; }
        if (isDoneListing(cl)) { toast(h, '교환 완료된 글은 내릴 수 없어요.', 'err'); break; }
        openRemoveListing(h, { id: cl.id, mine: true, label: cl.give_label || cl.want_note || '트레이드 글' });
        break;
      }
      /* v4.9.97 — 카드의 구해요 본문을 탭하면 그 자리에서 전체 글 펼치기/접기 (읽기 전용) */
      case 'ex-toggle-want': {
        var wcard = t.closest('.ex-card');
        if (!wcard) break;
        var wid = id || wcard.getAttribute('data-listing') || '';
        var nowOpen = !wcard.classList.contains('is-want-open');
        wcard.classList.toggle('is-want-open', nowOpen);
        t.setAttribute('aria-expanded', nowOpen ? 'true' : 'false');
        var wh = wcard.querySelector('.ex-want-more');
        if (wh) wh.textContent = nowOpen ? '접기 ▴' : '더보기 ▾';
        if (nowOpen) { S.expandedWants[wid] = true; wcard.classList.add('has-more'); }
        else { delete S.expandedWants[wid]; syncWantToggles(); }
        break;
      }
      case 'ex-admin-cancel-listing': {
        var rec = (S.adminRecords || []).filter(function (x) { return String(x.record_id) === String(id); })[0];
        if (!rec) { toast(h, '트레이드 내역을 찾을 수 없어요. 새로고침 후 다시 시도해 주세요.', 'err'); break; }
        openRemoveListing(h, { id: rec.record_id, mine: false, label: '[' + (rec.a_nickname || '회원') + '] ' + (rec.give_label || rec.want_note || '트레이드 글') });
        break;
      }
      case 'ex-remove-submit':
        submitRemoveListing(h, id);
        break;
      case 'ex-admin-filter':
        S.adminFilter = t.getAttribute('data-filter') || 'all';
        renderAdmin(null, h);
        break;
      case 'ex-admin-contact':
        S.adminOpen[id] = !S.adminOpen[id];
        renderAdmin(null, h);
        break;
      case 'ex-admin-retry':
        S.adminLoaded = false; S.adminError = '';
        renderAdmin(null, h);
        break;
      default: break;
    }
  }

  function onInput(e) {
    var t = e.target;
    if (!t || !t.id) return;
    if (t.id === 'exWantNote') {
      S.wantNote = t.value;
      var c = document.getElementById('exCharCount');
      if (c) c.textContent = String(t.value || '').length + ' / 120';
    } else if (t.id === 'exEditNote') {
      S.editNote = t.value;
      var ec = document.getElementById('exEditCharCount');
      if (ec) ec.textContent = String(t.value || '').length + ' / 120';
    } else if (t.id === 'exRemoveReason') {
      S.removeReason = t.value;
    } else if (t.id === 'exApplyNote') {
      S.applyNote = t.value;
    } else if (t.id === 'exAgree') {
      S.agree = !!t.checked;
    } else if (t.id === 'exApplyAgree') {
      S.applyAgree = !!t.checked;
    } else if (t.id === 'exAdminSearch') {
      S.adminQuery = t.value;
      paintAdminList(H());
    }
  }

  /* 키보드 접근성 — 구해요 본문 토글은 Enter/Space 로, 실물 타일은 Enter/Space 로 확대
     v4.9.101 — 확대 라이트박스가 열려 있으면 Esc 로 확대부터 닫는다(아래 모달이 같이 닫히지 않게). */
  function onKeydown(e) {
    if (!e) return;
    if (e.key === 'Escape') {
      if (zoomIsOpen()) {
        e.preventDefault();
        if (e.stopImmediatePropagation) e.stopImmediatePropagation();
        closeZoom();
      }
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    var zt = e.target && e.target.closest ? e.target.closest('[data-ex-zoom]') : null;
    if (zt) {
      e.preventDefault();
      if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      openZoom(zt);
      return;
    }
    var t = e.target && e.target.closest ? e.target.closest('[data-action="ex-toggle-want"]') : null;
    if (!t) return;
    e.preventDefault();
    t.click();
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('click', onClick);
    document.addEventListener('input', onInput);
    document.addEventListener('change', onInput);
    document.addEventListener('keydown', onKeydown);
  }

  window.KJExchange = {
    render: render,
    renderAdmin: renderAdmin,
    /* 테스트/디버그용 읽기 전용 */
    _state: function () { return S; }
  };
})();
