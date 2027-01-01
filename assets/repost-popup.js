/* =========================================================
   v4.9.52 — 「리포스트 돌파 이벤트」 홈 첫 진입 팝업 (이미지 카드형)
   ---------------------------------------------------------
   · KST 2026-12-23 00:00 ~ 2026-12-30 23:59:59 에만 뜬다.
     (그 밖의 날짜에는 아무 것도 하지 않는다 — 2026-12-30 23:59:59 KST 이후 자동 비노출)
   · index.html 의 #repostPopup 이 없으면 아무 것도 하지 않는다.
   · 홈(#/ 또는 해시 없음)에서만 띄운다. #/board/… 같은 상세 URL 로 바로 들어온
     손님에게는 방해하지 않는다.
   · 모달·주소검색·라이트박스·뽑기 창이 떠 있으면 그 창이 닫힌 뒤에 띄운다
     (약 30초까지 기다리고, 그래도 안 되면 이번 방문은 넘긴다).
   · 이미지 본문 클릭·'인스타 이벤트 참여하기' 버튼 → https://www.instagram.com/kujiking.kr/
     (새 탭, target="_blank" rel="noopener noreferrer" — 링크 기본 동작은 그대로 두고 팝업만 닫는다)
   · v4.9.54 — '오픈톡방 참여하기 · +3,000P' 버튼(.repost-cta-kakao)도 같은 data-action(repost-popup-go)로
     팝업만 닫고 → https://open.kakao.com/o/p5RwhY1i 새 탭을 연다.
   · '오늘 하루 보지 않기' → 오늘(KST 날짜) 숨김(localStorage).
     키: kuji_popup_repost_20261223_hide_date · 값: YYYY-MM-DD (KST)
   · 닫기 경로: 이미지 우상단 ✕(.repost-shot-x) / 배경 / '닫기' / Esc.
   · 이벤트 기간에는 기존 SNS 후기 이벤트 팝업(assets/sns-popup.js)이 양보한다 —
     이 스크립트가 먼저 실행되어 window.__kujiRepostPopupActive 를 세운다.
   ========================================================= */
(function () {
  'use strict';

  var EVENT_START = Date.parse('2026-12-23T00:00:00+09:00');    /* 2026-12-23 00:00 KST */
  var EVENT_END = Date.parse('2026-12-30T23:59:59+09:00');      /* 2026-12-30 23:59:59 KST */
  var HIDE_KEY = 'kuji_popup_repost_20261223_hide_date';
  var KST_OFFSET_MS = 9 * 60 * 60 * 1000;
  var DELAY_MS = 500;
  var RETRY_MS = 900;
  var RETRY_MAX = 34;

  function inEventWindow() {
    var now = Date.now();
    return now >= EVENT_START && now <= EVENT_END;
  }
  window.__kujiRepostPopupActive = inEventWindow();

  var pop = { el: null, card: null, shown: false, tries: 0, timer: null, lastFocus: null };

  function el(id) { return document.getElementById(id); }

  /* '오늘 하루 보지 않기' — KST 날짜(YYYY-MM-DD) 기준 */
  function kstToday() {
    return new Date(Date.now() + KST_OFFSET_MS).toISOString().slice(0, 10);
  }
  function storedHideDate() {
    try { return window.localStorage.getItem(HIDE_KEY) || ''; } catch (e) { return ''; }
  }
  function snoozed() { return storedHideDate() === kstToday(); }
  function isOpen() { return !!(pop.el && !pop.el.hidden); }

  function isHome() {
    var raw = (location.hash || '').replace(/^#\/?/, '');
    var seg = raw.split('/').filter(Boolean)[0] || '';
    return seg === '' || seg === 'home';
  }

  /* 다른 창이 떠 있으면 양보한다 */
  function busy() {
    var modal = el('modalRoot');
    if (modal && !modal.hidden) return true;
    if (el('postcodeLayer')) return true;
    var lb = el('imgLightbox');
    if (lb && !lb.hidden) return true;
    if (document.body.classList.contains('draw-open')) return true;
    return false;
  }

  function focusables() {
    if (!pop.el) return [];
    return Array.prototype.slice.call(pop.el.querySelectorAll('a[href], button'))
      .filter(function (n) { return !n.disabled && n.offsetParent !== null; });
  }

  function open() {
    if (!pop.el || isOpen()) return;
    pop.el.hidden = false;
    pop.el.setAttribute('aria-hidden', 'false');
    document.body.classList.add('has-evt-popup');
    pop.lastFocus = document.activeElement;
    if (pop.card) { try { pop.card.focus(); } catch (e) {} }
  }

  function close() {
    if (!pop.el || pop.el.hidden) return;
    pop.el.hidden = true;
    pop.el.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('has-evt-popup');
    var back = pop.lastFocus;
    pop.lastFocus = null;
    if (back && back.focus) { try { back.focus(); } catch (e) {} }
  }

  function snooze() {
    try { window.localStorage.setItem(HIDE_KEY, kstToday()); } catch (e) {}
    close();
  }

  function schedule(delay) {
    if (!pop.el || pop.shown || pop.timer) return;
    pop.timer = setTimeout(tryShow, delay == null ? DELAY_MS : delay);
  }

  function tryShow() {
    pop.timer = null;
    if (!pop.el || pop.shown) return;
    if (!inEventWindow()) { pop.shown = true; return; }
    if (!isHome()) return;
    if (snoozed()) { pop.shown = true; return; }
    if (busy()) {
      pop.tries += 1;
      if (pop.tries >= RETRY_MAX) { pop.shown = true; return; }
      pop.timer = setTimeout(tryShow, RETRY_MS);
      return;
    }
    /* 홈 콘텐츠가 그려진 뒤에 */
    if (!el('main') || !el('main').children.length) {
      pop.tries += 1;
      if (pop.tries >= RETRY_MAX) { pop.shown = true; return; }
      pop.timer = setTimeout(tryShow, RETRY_MS);
      return;
    }
    pop.shown = true;
    open();
  }

  function onKeydown(e) {
    if (!isOpen()) return;
    if (e.key === 'Escape' || e.key === 'Esc') {
      e.preventDefault();
      close();
      return;
    }
    if (e.key !== 'Tab') return;
    var list = focusables();
    if (!list.length) return;
    var first = list[0], last = list[list.length - 1];
    var active = document.activeElement;
    if (e.shiftKey) {
      if (active === first || active === pop.card) { e.preventDefault(); last.focus(); }
    } else if (active === last) {
      e.preventDefault(); first.focus();
    }
  }

  function onClick(e) {
    var t = e.target;
    var btn = t && t.closest ? t.closest('[data-action]') : null;
    if (!btn || !pop.el || !pop.el.contains(btn)) return;
    var action = btn.getAttribute('data-action');
    if (action === 'repost-popup-close') { e.preventDefault(); close(); }
    else if (action === 'repost-popup-hide') { e.preventDefault(); snooze(); }
    else if (action === 'repost-popup-go') { close(); }   /* 링크 기본 동작(새 탭)은 그대로 — 이미지·인스타 버튼·오픈톡방 버튼 */
  }

  function init() {
    pop.el = el('repostPopup');
    if (!pop.el) return;
    pop.card = pop.el.querySelector('.repost-card');
    pop.el.setAttribute('aria-hidden', 'true');
    /* v4.9.105 — 포스터 이미지는 이벤트 기간에만 내려받는다(index.html 은 data-src 로 둔다).
       종료된 뒤에는 홈 첫 로드에서 456KB PNG 를 요청하지 않는다. */
    if (inEventWindow()) {
      var poster = pop.el.querySelector('img[data-src]');
      if (poster) poster.src = poster.getAttribute('data-src');
    }

    document.addEventListener('click', onClick, true);
    document.addEventListener('keydown', onKeydown);

    /* 홈으로 돌아왔을 때 — 아직 안 띄웠고 스누즈도 아니면 한 번 */
    window.addEventListener('hashchange', function () {
      if (!pop.shown && isHome()) schedule(320);
    });

    schedule(DELAY_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
