/* =========================================================
   v4.9.41 — 2026-12-20(일) 단 하루 3종 이벤트 홈 첫 진입 팝업 (이미지 카드형)
   ---------------------------------------------------------
   · KST 2026-12-20 00:00 ~ 2026-12-21 00:00 에만 뜬다.
     (그 밖의 날짜에는 아무 것도 하지 않는다 — 12-21 00:00 KST 이후 자동 비노출)
   · index.html 의 #sundayPopup 이 없으면 아무 것도 하지 않는다.
   · 홈(#/ 또는 해시 없음)에서만 띄운다. #/board/… 같은 상세 URL 로 바로 들어온
     손님에게는 방해하지 않는다.
   · 모달·주소검색·라이트박스·뽑기 창이 떠 있으면 그 창이 닫힌 뒤에 띄운다
     (약 30초까지 기다리고, 그래도 안 되면 이번 방문은 넘긴다).
   · '오늘 하루 보지 않기' → 24시간 숨김(localStorage).
     키: kuji_popup_sunday_20261220_hide_until
   · 닫기 경로: 이미지 우상단 ✕(.sun-shot-x) / 배경 / '닫기' / Esc.
   · 이미지 본문을 누르면 '레어 올스타 1000구' 판 상세(#/board/<id>)로 이동한다.
   · 이 날짜에는 기존 SNS 후기 이벤트 팝업(assets/sns-popup.js)이 양보한다 —
     이 스크립트가 먼저 실행되어 window.__kujiSundayPopupActive 를 세운다.
   ========================================================= */
(function () {
  'use strict';

  var BOARD_ID = '20a166f3-7b95-4d3f-8b2d-dd7e100ab7b6';        /* [치이카와] 레어 올스타 1000구 */
  var EVENT_START = Date.parse('2026-12-19T15:00:00Z');         /* 2026-12-20 00:00 KST */
  var EVENT_END = Date.parse('2026-12-20T15:00:00Z');           /* 2026-12-21 00:00 KST */
  var HIDE_KEY = 'kuji_popup_sunday_20261220_hide_until';
  var HIDE_MS = 24 * 60 * 60 * 1000;
  var DELAY_MS = 500;
  var RETRY_MS = 900;
  var RETRY_MAX = 34;

  function inEventWindow() {
    var now = Date.now();
    return now >= EVENT_START && now < EVENT_END;
  }
  window.__kujiSundayPopupActive = inEventWindow();

  var pop = { el: null, card: null, shown: false, tries: 0, timer: null, lastFocus: null };

  function el(id) { return document.getElementById(id); }

  function hiddenUntil() {
    var raw = null;
    try { raw = window.localStorage.getItem(HIDE_KEY); } catch (e) { return 0; }
    var until = Number(raw);
    return isFinite(until) && until > 0 ? until : 0;
  }
  function snoozed() { return hiddenUntil() > Date.now(); }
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
    try { window.localStorage.setItem(HIDE_KEY, String(Date.now() + HIDE_MS)); } catch (e) {}
    close();
  }

  function goBoard() {
    close();
    location.hash = '#/board/' + BOARD_ID;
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
    if (action === 'sunday-popup-close') { e.preventDefault(); close(); }
    else if (action === 'sunday-popup-hide') { e.preventDefault(); snooze(); }
    else if (action === 'sunday-popup-go') { e.preventDefault(); goBoard(); }
  }

  function init() {
    pop.el = el('sundayPopup');
    if (!pop.el) return;
    pop.card = pop.el.querySelector('.sns-card');
    pop.el.setAttribute('aria-hidden', 'true');
    /* v4.9.105 — 포스터 이미지는 이벤트 기간에만 내려받는다(index.html 은 data-src 로 둔다).
       종료된 뒤에는 홈 첫 로드에서 568KB PNG 를 요청하지 않는다. */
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
