/* app.js — 실제 쿠지킹 판 상세 화면 안에서 도는 '숨바꼭질 10구 토벌전' 필드
 * 흐름: hunt(토벌중) → 10/10 완판 → count(5분 카운트다운) → reveal(10자리 동시 공개 + 결과표)
 */
(function () {
  const B = window.BOARD;
  const TOTAL = B.rule.spot_count;
  const WAIT = B.rule.reveal_wait_sec; // 300초
  const pad = (n) => String(n).padStart(2, '0');
  const $ = (id) => document.getElementById(id);

  const camEl = $('rfCam');
  const pinsEl = $('rfPins');
  const mapcard = $('rfMapcard');
  const zoomLabel = $('rfZoom');
  const bursts = $('rfBursts');
  const state = { busy: (B.demo_busy || []).slice(), active: null, phase: 'hunt', left: WAIT, deadline: 0 };
  const mine = new Set(); // 내가 직접 클릭해 뽑은(구매한) 자리 번호
  let busyAnim = false;
  let tickTimer = null;

  /* ── 카메라 ─────────────────────────────── */
  const camState = { k: 1, tx: 0, ty: 0 };
  function applyCam(c) {
    camState.k = c.k; camState.tx = c.tx; camState.ty = c.ty;
    camEl.setAttribute('transform', WORLD.camAttr(c));
  }
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function animateCam(from, to, dur) {
    return new Promise((res) => {
      const t0 = performance.now();
      function step(now) {
        const p = Math.min(1, (now - t0) / dur);
        const e = easeInOut(p);
        applyCam({
          k: from.k + (to.k - from.k) * e,
          tx: from.tx + (to.tx - from.tx) * e,
          ty: from.ty + (to.ty - from.ty) * e
        });
        if (p < 1) requestAnimationFrame(step); else res();
      }
      requestAnimationFrame(step);
    });
  }

  /* ── 지도 그리기 ─────────────────────────── */
  function mountWorld() {
    camEl.innerHTML = WORLD.build(B, { busy: state.busy, phase: state.phase }).svg;
  }
  function renderPins() {
    pinsEl.innerHTML = WORLD.pinLayer(B, { busy: state.busy, active: state.active, phase: state.phase });
    pinsEl.querySelectorAll('.rf-pin').forEach((g) => {
      if (state.phase !== 'hunt') return;
      g.addEventListener('click', () => tapSpot(Number(g.dataset.n)));
    });
  }

  /* ── 진행 카드 ───────────────────────────── */
  const lockSVG = '<svg width="8" height="9" viewBox="0 0 8 9"><rect x=".9" y="3.8" width="6.2" height="4.9" rx="1.2" fill="#E0A874"/><path d="M2.4 3.8V2.7a1.6 1.6 0 0 1 3.2 0v1.1" fill="none" stroke="#E0A874" stroke-width="1"/></svg>';

  function renderProgress() {
    $('rfCnt').textContent = state.busy.length;
    $('rfSlots').innerHTML = Array.from({ length: TOTAL }, (_, i) => {
      const on = state.busy.indexOf(i + 1) >= 0;
      return `<div class="rf-s ${on ? 'is-on' : ''}">${on ? lockSVG : ''}</div>`;
    }).join('');

    const notice = $('rfNotice');
    const count = $('rfCount');
    const open = $('rfOpen');
    notice.hidden = state.phase !== 'hunt';
    count.hidden = state.phase !== 'count';
    open.hidden = state.phase !== 'reveal';
    if (state.phase === 'count') $('rfClock').textContent = clockText(state.left);
  }

  function clockText(sec) {
    const s = Math.max(0, sec);
    return `${pad(Math.floor(s / 60))}:${pad(s % 60)}`;
  }

  /* ── 실제 판 상세: 히어로·토벌전 배너·구매 카드 수치도 같이 움직인다 ── */
  function renderHeroNumbers() {
    const left = TOTAL - state.busy.length;
    const pct = Math.round((left / TOTAL) * 100);
    document.querySelectorAll('[data-live="left"]').forEach((el) => { el.textContent = String(left); });
    document.querySelectorAll('[data-live="leftpct"]').forEach((el) => { el.textContent = String(pct); });
    document.querySelectorAll('[data-live="fill"]').forEach((el) => { el.style.width = (100 - pct) + '%'; });
    document.querySelectorAll('.pay-unit b').forEach((el) => { el.textContent = left + '장'; });
    document.querySelectorAll('[data-chip-left]').forEach((el) => { el.textContent = left + '장'; });
    document.querySelectorAll('[data-banner-left]').forEach((el) => { el.textContent = String(left); });
  }

  function renderLegend() {
    const el = $('rfLegend');
    if (!el) return;
    if (state.phase === 'reveal') {
      el.innerHTML = `지도 배지 = 자리별 당첨 등급 <span class="rf-sep">·</span> <b class="rf-lg-a">★ A상</b> 자리 강조`;
    } else if (state.phase === 'count') {
      el.innerHTML = `전원 토벌 완료 <span class="rf-sep">·</span> 5분 뒤 1~10번 등급이 한 번에 열립니다`;
    } else {
      el.innerHTML = `<span class="rf-q">?</span> 아직 안 산 자리 <span class="rf-sep">·</span>` +
        ` <span class="rf-b">토벌중...</span> 구매 완료 <span class="rf-sep">·</span> 🔒 결과는 끝까지 비공개`;
    }
  }

  function renderBanner() {
    const el = $('raidBanner');
    if (!el) return;
    const sold = state.busy.length;
    const left = TOTAL - sold;
    let cls = 'raid-banner', inner = '';
    if (state.phase === 'hunt') {
      cls += ' ' + (sold > 0 ? 'is-hunting' : '');
      inner = `<div class="raid-banner-in is-hunting">` +
        `<span class="raid-banner-icon" aria-hidden="true">⚔️</span>` +
        `<div class="raid-banner-body"><b>토벌전 <span class="raid-banner-mode">${TOTAL}구</span></b>` +
        `<span class="raid-banner-sub">완판되면 <b>5분</b> 뒤 결과가 한 번에 공개됩니다 · 남은 <b data-banner-left>${left}</b>장</span></div>` +
        `<span class="raid-banner-progress"><b>${sold}/${TOTAL}</b><i>완판까지</i></span></div>`;
    } else if (state.phase === 'count') {
      cls += ' is-counting';
      inner = `<div class="raid-banner-in is-counting">` +
        `<span class="raid-banner-icon" aria-hidden="true">⚔️</span>` +
        `<div class="raid-banner-body"><b>토벌전 <span class="raid-banner-mode">${TOTAL}구 · 완판</span></b>` +
        `<span class="raid-banner-sub">전체 공개까지 <b data-banner-clock>${clockText(state.left)}</b> · 1~${TOTAL}번 결과 봉인 해제 대기</span></div>` +
        `<span class="raid-banner-progress"><b>${sold}/${TOTAL}</b><i>공개 대기</i></span></div>`;
    } else {
      cls += ' is-revealed';
      inner = `<div class="raid-banner-in is-revealed">` +
        `<span class="raid-banner-icon" aria-hidden="true">⚔️</span>` +
        `<div class="raid-banner-body"><b>토벌전 <span class="raid-banner-mode">${TOTAL}구 · 공개 완료</span></b>` +
        `<span class="raid-banner-sub">1~${TOTAL}번 결과가 모두 공개됐어요 · 지도에서 자리별 등급을 확인하세요</span></div>` +
        `<span class="raid-banner-progress"><b>${sold}/${TOTAL}</b><i>공개 완료</i></span></div>`;
    }
    el.className = cls;
    el.innerHTML = inner;
  }

  /* ── 보상 카드 ───────────────────────────── */
  function renderReward() {
    const mini = $('rfRewardMini');
    const note = $('rfRewardNote');
    if (state.phase === 'hunt') {
      mini.innerHTML = `<div class="rf-mini-seal"><b>봉인중</b>${lockSVG.replace('8" height="9"', '13" height="15"')}</div>`;
      note.textContent = '10/10 전엔 등급 비공개';
    } else if (state.phase === 'count') {
      mini.innerHTML = `<div class="rf-mini-wait"><b>전체 공개 대기중</b><span data-banner-clock>${clockText(state.left)}</span></div>`;
      note.textContent = '곧 1~10번 등급이 열려요';
    } else {
      const cnt = {};
      (B.results || []).forEach((r) => { cnt[r.grade] = (cnt[r.grade] || 0) + 1; });
      mini.innerHTML = `<div class="rf-mini-grades">` +
        Object.keys(B.grades).map((k) => {
          const g = B.grades[k];
          return `<span style="color:${g.color};border-color:${g.color}"><em>${k}</em><b>${cnt[k] || 0}</b></span>`;
        }).join('') + `</div>`;
      note.textContent = '전체 공개 완료';
    }
  }

  /* ── 전체 공개 결과표 ─────────────────────── */
  function buildResult() {
    $('rfCells').innerHTML = (B.results || []).map((r) => {
      const g = B.grades[r.grade] || B.grades.P;
      const isA = r.grade === 'A';
      return `<div class="rf-cell ${isA ? 'is-a' : ''}" style="--gc:${g.color};--gbg:${g.bg}">` +
        `<span class="rf-cell-n">${pad(r.no)}</span>` +
        `<b class="rf-cell-g">${g.label}</b>` +
        (isA ? '<i class="rf-cell-star">★</i>' : '') +
        `</div>`;
    }).join('');
    const cnt = {};
    (B.results || []).forEach((r) => { cnt[r.grade] = (cnt[r.grade] || 0) + 1; });
    $('rfSummary').textContent = Object.keys(B.grades).map((k) => `${k}상 ${cnt[k] || 0}`).join(' · ');
  }

  /* ── 공개 연출: 10자리 동시 봉인 해제 ─────── */
  function playBursts() {
    const W = B.world.w, H = B.world.h;
    bursts.innerHTML = '';
    B.spots.forEach((sp, i) => {
      const { h } = WORLD.propMetrics(sp);
      const pdy = sp.pin ? sp.pin[1] : 0;
      const pinY = Math.max(30, sp.y * 440 - h - 47.5 + pdy);
      const x = (sp.x * 100).toFixed(2), y = ((pinY / H) * 100).toFixed(2);
      bursts.insertAdjacentHTML('beforeend',
        `<span class="rf-burst" style="left:${x}%;top:${y}%;--d:${(i * 0.045).toFixed(3)}s">` +
        `<i class="rf-burst-ring" style="animation-delay:var(--d)"></i><i class="rf-burst-ring rf-b2" style="animation-delay:calc(var(--d) + .11s)"></i>` +
        `<b class="rf-burst-flash" style="animation-delay:var(--d)"></b>` +
        [0, 60, 120, 180, 240, 300].map((a, k) => `<s style="--a:${a}deg;animation-delay:calc(var(--d) + ${(k * 0.02).toFixed(3)}s)"></s>`).join('') +
        `</span>`);
    });
    bursts.classList.add('is-on');
  }

  function clearBursts() {
    bursts.classList.remove('is-on');
    bursts.innerHTML = '';
  }

  /* ── 카운트다운 ──────────────────────────── */
  function startCountdown() {
    state.phase = 'count';
    state.left = WAIT;
    state.deadline = Date.now() + WAIT * 1000;
    renderProgress();
    renderReward();
    renderLegend();
    renderBanner();
    mountWorld();
    renderPins();
    tickTimer = setInterval(tick, 250);
    tick();
  }

  function tick() {
    if (state.phase !== 'count') return;
    const left = Math.max(0, Math.ceil((state.deadline - Date.now()) / 1000));
    if (left !== state.left) {
      state.left = left;
      $('rfClock').textContent = clockText(left);
      document.querySelectorAll('[data-banner-clock]').forEach((el) => { el.textContent = clockText(left); });
    }
    if (left <= 0) reveal();
  }

  function stopTick() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
  }

  /* ── 전체 동시 공개 ──────────────────────── */
  function reveal(opts) {
    if (state.phase === 'reveal') return;
    stopTick();
    state.left = 0;
    state.busy = B.spots.map((s) => s.no); // 10자리 모두 채워진 상태
    state.phase = 'reveal';
    renderProgress();
    renderReward();
    renderLegend();
    renderHeroNumbers();
    renderBanner();
    mountWorld();
    renderPins();
    playBursts();
    buildResult();
    /* 지도 위 스팟 봉인 해제가 먼저 보이고, 이어서 화면 중앙에 카드 개봉 모달이 뜬다 */
    setTimeout(() => { openCardModal(mySpotsList()); }, 900);
  }

  /* ── 처음부터 다시 ───────────────────────── */
  function reset() {
    stopTick();
    clearBursts();
    closeCardModal();
    mine.clear();
    state.busy = (B.demo_busy || []).slice();
    state.active = null;
    state.phase = 'hunt';
    state.left = WAIT;
    const res = $('rfResult');
    res.hidden = true;
    res.classList.remove('is-in');
    mapcard.classList.remove('is-zoomed');
    pinsEl.style.opacity = '1';
    applyCam({ k: 1, tx: 0, ty: 0 });
    mountWorld();
    renderPins();
    renderProgress();
    renderReward();
    renderLegend();
    renderHeroNumbers();
    renderBanner();
    mapcard.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  /* ── 스팟 탭: 그 지형으로 줌인 → 토벌 → 복귀 ── */
  function tapSpot(no) {
    if (busyAnim || state.phase !== 'hunt') return;
    const sp = B.spots.find((s) => s.no === no);
    if (!sp || state.busy.indexOf(no) >= 0) return;
    busyAnim = true;
    state.active = no;
    renderPins();
    pinsEl.style.opacity = '0';
    mapcard.classList.add('is-zoomed');
    zoomLabel.textContent = `지형 줌인 · ${pad(no)} ${sp.label}`;
    const from = { k: camState.k, tx: camState.tx, ty: camState.ty };
    const to = WORLD.camera(B, no, B.camera.focus_zoom);
    animateCam(from, to, B.camera.zoom_in_ms);

    setTimeout(() => {
      if (state.busy.indexOf(no) < 0) state.busy.push(no);
      mine.add(no); // 내 자리로 기록 → 공개 때 내 토벌 결과 카드로
      state.active = null;
      mountWorld();
      const fresh = camEl.querySelector(`.rf-actor[data-spot="${no}"][data-part="busy"]`);
      if (fresh) fresh.classList.add('rf-run-in');
      renderPins();
      renderProgress();
      renderHeroNumbers();
      renderBanner();
      if (state.busy.length >= TOTAL) {
        // 마지막 한 자리: 복귀 연출 뒤 바로 카운트다운으로
        setTimeout(() => {
          if (state.phase === 'hunt' && state.busy.length >= TOTAL) {
            busyAnim = false;
            startCountdown();
            $('rfCount').scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, B.camera.hold_ms + B.camera.zoom_out_ms + 90);
        return;
      }
    }, B.camera.zoom_in_ms * 1.15);

    setTimeout(() => {
      const from2 = { k: camState.k, tx: camState.tx, ty: camState.ty };
      animateCam(from2, { k: 1, tx: 0, ty: 0 }, B.camera.zoom_out_ms);
      mapcard.classList.remove('is-zoomed');
      setTimeout(() => { pinsEl.style.opacity = '1'; }, 240);
      setTimeout(() => { busyAnim = false; }, B.camera.zoom_out_ms + 60);
    }, B.camera.zoom_in_ms + B.camera.hold_ms);
  }

  /* ── 토벌대 아바타 ───────────────────────── */
  function mountAvatars() {
    const el = $('rfAvatars');
    el.innerHTML = B.characters.map((c) => {
      const lvl = { pink: '분홍', blue: '파랑', yellow: '노랑' }[c.color] || '';
      return `<div class="rf-av rf-${c.id}">
        <div class="rf-ring"><svg viewBox="-42 -86 84 92">${ART.character(c.id)}</svg></div>
        <div class="rf-nm">${c.name}</div>
        <div class="rf-rl">${lvl} 사스마타</div>
      </div>`;
    }).join('');
  }

  /* ══ ⚔️ 내 토벌 결과 — 카드 개봉 연출 ══════════════════════════
   * 판매 중 내가 클릭한 자리(mine) → 전체 공개 순간 봉인 카드 뒷면 → 점점 빨라지는 떨림(0.76초)
   * → 3D 플립(rotateY 180deg) + 스파크 → 등급·상품 이미지·상품명
   */
  const TREMBLE_MS = 760;        // 뜸 들이기 (0.65~0.85초)
  const QUICK_TREMBLE_MS = 300;  // '한 번에 다 까기'용 짧은 떨림
  let cardLock = false;          // 한 장씩 까는 동안 다른 카드 잠금
  let cardAllTimer = null;

  function mySpotsList() {
    const arr = Array.from(mine).sort((a, b) => a - b);
    if (arr.length) return arr;
    /* 아무 자리도 누르지 않고 테스트한 경우: 샘플 2자리 */
    return (B.demo_mine || (B.demo_busy || []).slice(0, 2)).slice();
  }
  function spotOf(no) {
    return B.spots.find((s) => s.no === no) || { no: no, label: '자리' };
  }
  function gradeOf(no) {
    const r = (B.results || []).find((x) => x.no === no);
    return r ? r.grade : 'P';
  }
  function gradeMeta(g) { return B.grades[g] || B.grades.P; }

  /* 카드 한 장: 앞면(봉인) / 뒷면(개봉 결과) 3D 플립 구조 */
  function cardMarkup(no, idx) {
    const sp = spotOf(no);
    const key = gradeOf(no);
    const g = gradeMeta(key);
    const hi = key === 'A' || key === 'B';
    return `<button type="button" class="rfc-card" data-no="${no}" data-grade="${key}"${hi ? ' data-hi="1"' : ''}` +
      ` style="--i:${idx || 0}"` +
      ` aria-label="${pad(no)}번 ${sp.label} · 봉인된 카드">` +
      `<span class="rfc-flip">` +
        `<span class="rfc-face rfc-back">` +
          `<span class="rfc-pat" aria-hidden="true"></span>` +
          `<span class="rfc-nochip">${pad(no)}</span>` +
          `<span class="rfc-q" aria-hidden="true">?</span>` +
          `<span class="rfc-ribbon" aria-hidden="true"><b>⚔</b></span>` +
          `<span class="rfc-terr">${sp.label}</span>` +
          `<span class="rfc-beat" aria-hidden="true">두근두근...</span>` +
          `<span class="rfc-glint" aria-hidden="true"></span>` +
        `</span>` +
        `<span class="rfc-face rfc-front" aria-hidden="true" style="--gc:${g.color};--gbg:${g.bg}">` +
          `<span class="rfc-media"><img src="${g.img}" alt="${g.name}" loading="eager" decoding="async"></span>` +
          `<span class="rfc-grade">${g.label}</span>` +
          `<span class="rfc-pname">${g.name}</span>` +
          `<span class="rfc-pno">${pad(no)} · ${sp.label}</span>` +
        `</span>` +
      `</span>` +
      `<span class="rfc-sparks" aria-hidden="true">` +
        [0, 36, 72, 108, 144, 180, 216, 252, 288, 324]
          .map((a, i) => `<s style="--a:${a}deg;--i:${i}"></s>`).join('') +
      `</span>` +
      `</button>`;
  }

  function ensureCardModal() {
    let wrap = $('rfCardOpen');
    if (wrap) return wrap;
    wrap = document.createElement('div');
    wrap.id = 'rfCardOpen';
    wrap.className = 'rfc-wrap';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'rfcTitle');
    wrap.innerHTML =
      '<div class="rfc-veil" id="rfcVeil"></div>' +
      '<div class="rfc-panel">' +
        '<button type="button" class="rfc-x" id="rfcX" aria-label="카드 개봉을 닫고 결과표 보기">✕</button>' +
        '<div class="rfc-head">' +
          '<span class="rfc-kicker">10/10 토벌 완료 · 봉인 해제</span>' +
          '<h3 class="rfc-title" id="rfcTitle">⚔️ 내 토벌 결과</h3>' +
          '<p class="rfc-sub" id="rfcSub"></p>' +
          '<div class="rfc-tally" id="rfcTally" hidden></div>' +
        '</div>' +
        '<div class="rfc-deck" id="rfcDeck"></div>' +
        '<div class="rfc-foot">' +
          '<div class="rfc-count" id="rfcCount"></div>' +
          '<button type="button" class="rfc-btn rfc-all" id="rfcAll">한 번에 다 까기</button>' +
          '<button type="button" class="rfc-btn rfc-go" id="rfcGo" hidden>전체 1~10번 결과표 보기 →</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    $('rfcX').addEventListener('click', () => closeCardModal({ showResult: true, scroll: true }));
    $('rfcGo').addEventListener('click', () => closeCardModal({ showResult: true, scroll: true }));
    $('rfcVeil').addEventListener('click', () => closeCardModal({ showResult: true, scroll: true }));
    $('rfcAll').addEventListener('click', openAllCards);
    document.addEventListener('keydown', (e) => {
      const w = $('rfCardOpen');
      if (e.key === 'Escape' && w && w.classList.contains('is-on')) closeCardModal({ showResult: true, scroll: true });
    });
    return wrap;
  }

  function openCardModal(list) {
    const wrap = ensureCardModal();
    const deck = $('rfcDeck');
    const items = (list && list.length ? list : mySpotsList()).slice();
    deck.style.setProperty('--cols', items.length <= 4 ? '2' : '3');
    deck.innerHTML = items.map(cardMarkup).join('');
    deck.scrollTop = 0;
    cardLock = false;
    if (cardAllTimer) { clearTimeout(cardAllTimer); cardAllTimer = null; }
    $('rfcSub').innerHTML = `내가 뽑은 <b>${items.length}</b>자리 · 카드를 톡 눌러 한 장씩 까보세요`;
    $('rfcCount').innerHTML = `<b>0</b> / ${items.length} 장 개봉`;
    $('rfcAll').hidden = items.length < 2;
    $('rfcAll').disabled = false;
    $('rfcAll').textContent = '한 번에 다 까기';
    $('rfcGo').hidden = true;
    $('rfcTally').innerHTML = '';
    $('rfcTally').hidden = true;
    deck.querySelectorAll('.rfc-card').forEach((el) => {
      el.addEventListener('click', () => {
        if (cardLock || el.classList.contains('is-open') || el.classList.contains('is-tense')) return;
        cardLock = true;
        flipCard(el, TREMBLE_MS, () => { cardLock = false; });
      });
    });
    syncDeckFade();
    if (!deck.dataset.bound) {
      deck.dataset.bound = '1';
      deck.addEventListener('scroll', syncDeckFade, { passive: true });
    }
    wrap.classList.add('is-mounted');
    requestAnimationFrame(() => { wrap.classList.add('is-on'); syncDeckFade(); });
    document.body.style.overflow = 'hidden';
    document.documentElement.classList.add('rfc-lock');
  }

  /* 카드가 더 있으면 아래쪽을 부드럽게 페이드 (스크롤 힌트) */
  function syncDeckFade() {
    const deck = $('rfcDeck');
    if (!deck) return;
    const rest = deck.scrollHeight - deck.clientHeight - deck.scrollTop;
    deck.classList.toggle('is-more', rest > 8);
    deck.classList.toggle('is-top', deck.scrollTop > 8);
  }

  /* 한 장 까기: 떨림 → 플립 → 결과 */
  function flipCard(el, wait, done) {
    if (!el) return;
    const no = Number(el.dataset.no);
    const g = gradeMeta(el.dataset.grade);
    const sp = spotOf(no);
    el.classList.add('is-tense');
    setTimeout(() => {
      el.classList.remove('is-tense');
      el.classList.add('is-open', 'is-burst');
      el.setAttribute('aria-label', `${pad(no)}번 ${sp.label} · ${g.label} ${g.name}`);
      const front = el.querySelector('.rfc-front');
      if (front) front.setAttribute('aria-hidden', 'false');
      setTimeout(() => el.classList.remove('is-burst'), 820);
      updateCardCount();
      if (done) done();
    }, wait);
  }

  function updateCardCount() {
    const deck = $('rfcDeck');
    if (!deck) return;
    const all = deck.querySelectorAll('.rfc-card');
    const open = deck.querySelectorAll('.rfc-card.is-open');
    $('rfcCount').innerHTML = `<b>${open.length}</b> / ${all.length} 장 개봉`;
    if (!all.length || open.length < all.length) return;
    /* 전부 개봉: 내 자리 결과 요약 + 결과표 버튼 */
    const cnt = {};
    open.forEach((el) => { const k = el.dataset.grade; cnt[k] = (cnt[k] || 0) + 1; });
    const tally = $('rfcTally');
    tally.innerHTML = Object.keys(B.grades).filter((k) => cnt[k]).map((k) => {
      const m = gradeMeta(k);
      return `<span style="--gc:${m.color};--gbg:${m.bg}">${m.label} <b>${cnt[k]}</b></span>`;
    }).join('');
    tally.hidden = false;
    $('rfcSub').innerHTML = `내 자리 <b>${all.length}</b>장 모두 개봉 완료!`;
    setTimeout(() => {
      $('rfcAll').hidden = true;
      $('rfcGo').hidden = false;
      $('rfcGo').classList.add('is-in');
    }, 280);
  }

  /* 한 번에 다 까기: 0.25초 간격으로 차례로 쫀득하게 */
  function openAllCards() {
    if (cardLock) return;
    const deck = $('rfcDeck');
    const left = Array.from(deck.querySelectorAll('.rfc-card:not(.is-open)'));
    if (!left.length) return;
    cardLock = true;
    $('rfcAll').disabled = true;
    $('rfcAll').textContent = '까는 중...';
    let i = 0;
    (function step() {
      if (i >= left.length) {
        $('rfcAll').disabled = false;
        $('rfcAll').textContent = '한 번에 다 까기';
        cardLock = false;
        return;
      }
      const el = left[i];
      flipCard(el, QUICK_TREMBLE_MS, null);
      const bottom = el.offsetTop + el.offsetHeight;
      if (bottom > deck.scrollTop + deck.clientHeight - 8 || el.offsetTop < deck.scrollTop) {
        deck.scrollTo({ top: Math.max(0, el.offsetTop - 90), behavior: 'smooth' });
      }
      i += 1;
      cardAllTimer = setTimeout(step, 250);
    })();
  }

  /* 닫기 → 전체 지도·결과표로 이어서 */
  function closeCardModal(opts) {
    const wrap = $('rfCardOpen');
    document.body.style.overflow = '';
    document.documentElement.classList.remove('rfc-lock');
    if (cardAllTimer) { clearTimeout(cardAllTimer); cardAllTimer = null; }
    cardLock = false;
    if (wrap) {
      wrap.classList.remove('is-on');
      wrap.setAttribute('aria-hidden', 'true');
      setTimeout(() => { if (!wrap.classList.contains('is-on')) wrap.classList.remove('is-mounted'); }, 280);
    }
    if (opts && opts.showResult) {
      const r = $('rfResult');
      if (r) {
        r.hidden = false;
        r.classList.add('is-in');
        if (opts.scroll) setTimeout(() => r.scrollIntoView({ behavior: 'smooth', block: 'center' }), 140);
      }
    }
  }

  /* ── 버튼 ───────────────────────────────── */
  $('rfTest').addEventListener('click', () => reveal({ scroll: true }));
  $('rfReplay').addEventListener('click', reset);

  /* ── 시작 ───────────────────────────────── */
  document.getElementById('hero-star') && document.getElementById('hero-star').setAttribute('d', ART.starPath(10.5, 11, 8.6, 3.9));
  applyCam({ k: 1, tx: 0, ty: 0 });
  mountWorld();
  renderPins();
  renderProgress();
  renderReward();
  renderLegend();
  renderHeroNumbers();
  renderBanner();
  mountAvatars();
  window.__rf = { tapSpot, reveal, reset, state };
})();
