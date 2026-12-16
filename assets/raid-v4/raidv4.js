/* raidv4.js — ⚔️ 10·12구 토벌전 v4 (지도·수색) 상용 컨트롤러
 * ------------------------------------------------------------
 * 미리보기(preview/subjugation-v4-christmas/app.js)의 연출은 그대로 두고,
 * **판정·데이터는 전부 실서버(쿠지킹 Supabase)** 에서 받는다.
 *   · 판매 여부   = board_sold_rows (등급은 공개 전 서버가 NULL 로 지움)
 *   · 내 자리     = my_draws_safe  (등급은 공개 전 서버가 NULL 로 지움)
 *   · 구매        = 기존 pickTicket() → draw_ticket RPC (포인트·교환코드·카드결제 그대로)
 *   · 공개 시각   = boards.raid_reveal_at (완판 트리거가 박은 값)
 * 그래서 이 파일에는 **테스트용 컨트롤(바로 공개/다시 테스트)이 없다.**
 * 데모 상태(demo_busy·demo_mine)·가짜 등급 배치도 없다 — 등급은 서버가 준 값만 쓴다.
 *
 * 쓰는 법 (assets/app.js 의 renderRaidV4Field 참고):
 *   RAIDV4.mount(rootEl, ctx)   — 판이 바뀌거나 상태가 갱신될 때마다 호출(멱등)
 *   RAIDV4.reveal(ctx)          — 공개 시각 도달: 지도는 봉인 유지, 내 자리 수색 모달
 *   RAIDV4.unmount()            — 다른 판으로 이동
 * ctx = {
 *   boardId, themeId, phase('hunt'|'count'|'reveal'), sold:[n…], mine:[n…],
 *   gradeOf(n) -> 'A'|'B'|'C'|'P'|'',  gradeMeta(g) -> {label,name,color,bg,desc,img},
 *   waitSeconds, onPick(n), revealAt
 * }
 */
(function () {
  'use strict';
  const BASE = window.RAIDV4_BASE || '/assets/raid-v4/';
  let root = null;
  let ctx = null;
  let B = null;           /* world/art 가 읽는 판 설정(테마 본문 + spots + characters) */
  let TH = {};
  let TOTAL = 0;
  const pad = (n) => String(n).padStart(2, '0');
  /* 서버(판 설정 tiers)에서 온 상품명·등급명은 HTML 로 그리기 전에 반드시 이스케이프한다 */
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const $ = (id) => document.getElementById(id);

  let camEl = null, pinsEl = null, mapcard = null, zoomLabel = null, burstBox = null;
  const state = { busy: [], active: null, phase: 'hunt', left: 0 };
  const mine = new Set();      /* 내 자리 — 서버(my_draws_safe)에서 온 번호만 */
  const opened = new Set();    /* 이번 공개에서 내가 연 자리 */
  let busyAnim = false;
  let mounted = false;

  const myGrades = {};         /* n → 등급 (공개 뒤에만 채워진다) */

  /* ── 카메라 ─────────────────────────────── */
  const camState = { k: 1, tx: 0, ty: 0 };
  function applyCam(c) {
    camState.k = c.k; camState.tx = c.tx; camState.ty = c.ty;
    if (camEl) camEl.setAttribute('transform', R4WORLD.camAttr(c));
  }
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  function animateCam(from, to, dur) {
    return new Promise((res) => {
      const t0 = performance.now();
      function step(now) {
        const p = Math.min(1, (now - t0) / Math.max(1, dur));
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

  /* ── 지도 ───────────────────────────────── */
  function mountWorld() {
    if (!camEl || !B) return;
    camEl.innerHTML = R4WORLD.build(B, { busy: state.busy, phase: state.phase }).svg;
  }
  function renderPins() {
    if (!pinsEl || !B) return;
    /* v4.9.28 (P3) — 히트영역은 'CSS 픽셀' 기준 22px 반지름(44px 터치)을 목표로 한다.
       지도 SVG 는 viewBox(356)를 화면 폭에 맞춰 줄이므로, 작은 화면일수록
       같은 world 반지름이 더 작게 그려진다 → 축소 비율의 역수를 곱해 상쇄한다. */
    const svg = pinsEl.ownerSVGElement || (pinsEl.closest && pinsEl.closest('svg'));
    const vbW = (B && B.world && B.world.w) || 356;
    const scale = svg && svg.clientWidth ? svg.clientWidth / vbW : 1;
    const hitR = Math.max(22, Math.min(40, 22 / (scale || 1)));
    pinsEl.innerHTML = R4WORLD.pinLayer(B, { busy: state.busy, active: state.active, phase: state.phase, hitR: hitR });
    pinsEl.querySelectorAll('.rf-pin').forEach((g) => {
      if (state.phase !== 'hunt') return;
      g.addEventListener('click', () => tapSpot(Number(g.dataset.n)));
    });
  }

  const lockSVG = '<svg width="8" height="9" viewBox="0 0 8 9"><rect x=".9" y="3.8" width="6.2" height="4.9" rx="1.2" fill="#E0A874"/><path d="M2.4 3.8V2.7a1.6 1.6 0 0 1 3.2 0v1.1" fill="none" stroke="#E0A874" stroke-width="1"/></svg>';

  function renderProgress() {
    const cnt = $('rfCnt');
    if (cnt) cnt.textContent = String(state.busy.length);
    const slots = $('rfSlots');
    if (slots) {
      slots.innerHTML = Array.from({ length: TOTAL }, (_, i) => {
        const on = state.busy.indexOf(i + 1) >= 0;
        return `<div class="rf-s ${on ? 'is-on' : ''}">${on ? lockSVG : ''}</div>`;
      }).join('');
    }
    const notice = $('rfNotice');
    const sealed = state.phase === 'search';
    if (notice) {
      notice.hidden = state.phase === 'reveal';
      notice.classList.toggle('is-sealed', sealed);
    }
    const nt = $('rfNoticeText'), ns = $('rfSealText');
    if (nt) {
      if (sealed) nt.innerHTML = TOTAL + '/' + TOTAL + ' 수색 완료! <b>내 결과를 여는 순간</b> 1~' + TOTAL + '번 등급이 열려요';
      else if (state.phase === 'count') nt.innerHTML = TOTAL + '/' + TOTAL + ' 토벌 완료! <b>공개 시각</b>이 되면 1~' + TOTAL + '번 등급이 열립니다';
      else if (state.phase === 'reveal') nt.innerHTML = '전체 공개 완료!';
      else nt.innerHTML = TOTAL + '/' + TOTAL + ' 다 팔리면 결과 일괄 공개!';
    }
    if (ns) ns.textContent = sealed ? '봉인 유지' : (state.phase === 'reveal' ? '공개 완료' : '봉인중');
  }

  function renderLegend() {
    const el = $('rfLegend');
    if (!el) return;
    if (state.phase === 'reveal') {
      el.innerHTML = '지도 배지 = 자리별 당첨 등급 <span class="rf-sep">·</span> <b class="rf-lg-a">★ 상위상</b> 자리 강조';
    } else if (state.phase === 'search') {
      el.innerHTML = '<span class="rf-b">🔒 수색 완료 · 봉인 유지</span> <span class="rf-sep">·</span>' +
        ' 내 토벌 결과를 모두 열거나 건너뛰면 1~' + TOTAL + '번 등급이 공개됩니다';
    } else if (state.phase === 'count') {
      el.innerHTML = '전원 토벌 완료 <span class="rf-sep">·</span> 공개 시각이 되면 1~' + TOTAL + '번 등급이 한 번에 열립니다';
    } else {
      el.innerHTML = '<span class="rf-q">?</span> 아직 안 산 자리 <span class="rf-sep">·</span>' +
        ' <span class="rf-b">토벌중...</span> 구매 완료 <span class="rf-sep">·</span> 🔒 결과는 끝까지 비공개';
    }
  }

  function renderReward() {
    const mini = $('rfRewardMini');
    const note = $('rfRewardNote');
    if (!mini || !note) return;
    if (state.phase === 'hunt') {
      mini.innerHTML = `<div class="rf-mini-seal"><b>봉인중</b>${lockSVG.replace('8" height="9"', '13" height="15"')}</div>`;
      note.textContent = '완판 전엔 등급 비공개';
    } else if (state.phase === 'count') {
      mini.innerHTML = '<div class="rf-mini-wait"><b>전체 공개 대기중</b></div>';
      note.textContent = '곧 1~' + TOTAL + '번 등급이 열려요';
    } else if (state.phase === 'search') {
      mini.innerHTML = `<div class="rf-mini-seal"><b>수색 완료</b>${lockSVG.replace('8" height="9"', '13" height="15"')}</div>`;
      note.textContent = '내 결과를 열면 등급 공개';
    } else {
      const cnt = {};
      const keys = [];
      state.busy.forEach((n) => {
        const g = myGrades[n] || '';
        if (!g) return;
        if (keys.indexOf(g) === -1) keys.push(g);
        cnt[g] = (cnt[g] || 0) + 1;
      });
      mini.innerHTML = '<div class="rf-mini-grades">' + keys.map((k) => {
        const m = metaOf(k);
        return `<span style="color:${m.color};border-color:${m.color}"><em>${k}</em><b>${cnt[k] || 0}</b></span>`;
      }).join('') + '</div>';
      note.textContent = '전체 공개 완료';
    }
  }

  function renderAvatars() {
    const el = $('rfAvatars');
    if (!el || !B) return;
    el.innerHTML = (B.characters || []).map((c) => {
      const lvl = { pink: '분홍', blue: '파랑', yellow: '노랑' }[c.color] || '';
      return `<div class="rf-av rf-${c.id}">
        <div class="rf-ring"><svg viewBox="-42 -86 84 92">${R4ART.character(c.id)}</svg></div>
        <div class="rf-nm">${esc(c.name)}</div>
        <div class="rf-rl">${lvl} 사스마타</div>
      </div>`;
    }).join('');
  }

  /* ── 전체 결과표 (등급은 서버 값만) ───────── */
  function buildResult() {
    const cells = $('rfCells');
    if (!cells) return;
    let html = '';
    for (let n = 1; n <= TOTAL; n++) {
      const g = myGrades[n] || '';
      if (!g) {
        html += `<div class="rf-cell" style="--gc:#a08a76;--gbg:#f4efe6"><span class="rf-cell-n">${pad(n)}</span><b class="rf-cell-g">—</b></div>`;
        continue;
      }
      const m = metaOf(g);
      const hi = String(g).toUpperCase() !== 'P';
      html += `<div class="rf-cell ${hi ? 'is-a' : ''}" style="--gc:${esc(m.color)};--gbg:${esc(m.bg)}">` +
        `<span class="rf-cell-n">${pad(n)}</span>` +
        `<b class="rf-cell-g">${esc(m.label)}</b>` +
        (hi ? '<i class="rf-cell-star">★</i>' : '') +
        `</div>`;
    }
    cells.innerHTML = html;
    const cnt = {};
    const keys = [];
    for (let n = 1; n <= TOTAL; n++) {
      const g = myGrades[n] || '';
      if (!g) continue;
      if (keys.indexOf(g) === -1) keys.push(g);
      cnt[g] = (cnt[g] || 0) + 1;
    }
    const sum = $('rfSummary');
    if (sum) sum.textContent = keys.length ? keys.map((k) => (metaOf(k).label || k) + ' ' + (cnt[k] || 0)).join(' · ') : '—';
  }

  function playBursts() {
    if (!burstBox || !B) return;
    const H = B.world.h;
    burstBox.innerHTML = '';
    B.spots.forEach((sp, i) => {
      const met = R4WORLD.propMetrics(sp);
      const pdy = sp.pin ? sp.pin[1] : 0;
      const pinY = Math.max(30, sp.y * H - met.h - 47.5 + pdy);
      const x = (sp.x * 100).toFixed(2), y = ((pinY / H) * 100).toFixed(2);
      burstBox.insertAdjacentHTML('beforeend',
        `<span class="rf-burst" style="left:${x}%;top:${y}%;--d:${(i * 0.045).toFixed(3)}s">` +
        `<i class="rf-burst-ring" style="animation-delay:var(--d)"></i><i class="rf-burst-ring rf-b2" style="animation-delay:calc(var(--d) + .11s)"></i>` +
        `<b class="rf-burst-flash" style="animation-delay:var(--d)"></b>` +
        [0, 60, 120, 180, 240, 300].map((a, k) => `<s style="--a:${a}deg;animation-delay:calc(var(--d) + ${(k * 0.02).toFixed(3)}s)"></s>`).join('') +
        `</span>`);
    });
    burstBox.classList.add('is-on');
  }
  function clearBursts() {
    if (!burstBox) return;
    burstBox.classList.remove('is-on');
    burstBox.innerHTML = '';
  }

  /* ── 스팟 탭: 지형 줌인 → 구매 창(기존 흐름) ── */
  function tapSpot(no) {
    if (busyAnim || state.phase !== 'hunt' || !B) return;
    const sp = B.spots.find((s) => s.no === no);
    if (!sp || state.busy.indexOf(no) >= 0) return;
    busyAnim = true;
    state.active = no;
    renderPins();
    if (pinsEl) pinsEl.style.opacity = '0';
    if (mapcard) mapcard.classList.add('is-zoomed');
    if (zoomLabel) zoomLabel.textContent = `지형 줌인 · ${pad(no)} ${sp.label}`;
    const from = { k: camState.k, tx: camState.tx, ty: camState.ty };
    const to = R4WORLD.camera(B, no, (B.camera && B.camera.focus_zoom) || 1.85);
    const zin = (B.camera && B.camera.zoom_in_ms) || 430;
    const hold = (B.camera && B.camera.hold_ms) || 520;
    const zout = (B.camera && B.camera.zoom_out_ms) || 400;
    animateCam(from, to, zin);

    setTimeout(() => {
      /* 구매·차감은 기존 앱 흐름(pickTicket → draw_ticket)이 그대로 맡는다.
         여기서는 자리만 알려 주고, 결과는 서버 갱신으로 되돌아온다. */
      try { if (ctx && typeof ctx.onPick === 'function') ctx.onPick(no); } catch (e) {}
    }, Math.round(zin * 1.15));

    setTimeout(() => {
      state.active = null;
      const from2 = { k: camState.k, tx: camState.tx, ty: camState.ty };
      animateCam(from2, { k: 1, tx: 0, ty: 0 }, zout);
      if (mapcard) mapcard.classList.remove('is-zoomed');
      setTimeout(() => { if (pinsEl) pinsEl.style.opacity = '1'; }, 240);
      setTimeout(() => { busyAnim = false; renderPins(); }, zout + 60);
    }, zin + hold);
  }

  /* ══ 내 토벌 결과 — 지형 수색 모달 ══════════════
   * 등급은 '탭한 뒤'에만 쓰인다 — 개봉 전 마크업·클래스·aria-label 에 등급 힌트 없음.
   */
  const STEP = {
    P: { q: null, shake: 60,  thud: null, bang: null,  crack: 250,  out: 350,  total: 560 },
    D: { q: 0,    shake: 330, thud: null, bang: 700,   crack: 725,  out: 950,  total: 1010 },
    C: { q: 0,    shake: 300, thud: null, bang: 640,   crack: 665,  out: 920,  total: 980 },
    B: { q: 0,    shake: 270, thud: 570,  bang: 900,   crack: 930,  out: 1360, total: 1260 },
    A: { q: 0,    shake: 310, thud: 640,  bang: 1060,  crack: 1090, out: 1580, total: 1580 }
  };
  let cellLock = false;
  let bulkTimer = null;
  let runTimers = [];

  const SCOUTS = [
    { id: 'fox', tool: 'star_wand' },
    { id: 'raccoon', tool: 'star_spear' },
    { id: 'pig', tool: 'star_hammer' }
  ];
  const terrCache = {};
  function terrOf(sp) {
    const key = sp.terrain || 'bush';
    if (!terrCache[key]) terrCache[key] = R4ART.terrain(key);
    return terrCache[key];
  }
  function metaOf(g) {
    if (ctx && typeof ctx.gradeMeta === 'function') {
      const m = ctx.gradeMeta(g);
      if (m) return { label: m.label || g, name: m.name || '', color: m.color || '#3a312a', bg: m.bg || '#f4efe6', desc: m.desc || '', img: m.img || '' };
    }
    return { label: g, name: '', color: '#3a312a', bg: '#f4efe6', desc: '', img: '' };
  }
  function spotOf(no) {
    return (B && B.spots.find((s) => s.no === no)) || { no: no, label: '자리' };
  }
  function gradeOf(no) { return myGrades[no] || ''; }

  function mySpotsList() {
    return Array.from(mine).filter((n) => n >= 1 && n <= TOTAL).sort((a, b) => a - b);
  }

  function cellMarkup(no, idx) {
    const sp = spotOf(no);
    const t = terrOf(sp);
    const p = 3;
    const vb = `${-(t.w / 2 + p)} ${-(t.h + p)} ${t.w + p * 2} ${t.h + p * 2}`;
    const prop = `<svg viewBox="${vb}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${t.svg}</svg>`;
    const who = SCOUTS[(no - 1) % SCOUTS.length];
    const fx = [
      [-30, -30, -18, 26], [30, -36, 16, 30], [-8, -48, -6, 40],
      [16, -16, 26, 18], [2, -58, 4, 46], [-40, -12, -30, 20],
      [38, -20, 30, 24], [-18, -58, -22, 44]
    ].map((f, i) => `<i style="--tx:${f[2]}px;--ty:${-f[3]}px;--d:${i * 38}ms"></i>`).join('');
    const fx2 = [
      [-34, -34, -26, 34], [34, -40, 26, 40], [-10, -54, -8, 50], [18, -20, 34, 22],
      [0, -64, 2, 56], [-44, -14, -38, 26], [40, -22, 38, 30], [-22, -62, -26, 52],
      [26, -56, 30, 48], [-2, -30, -14, 20]
    ].map((f, i) => `<i style="--tx:${f[2]}px;--ty:${-f[3]}px;--d:${i * 26}ms"></i>`).join('');
    return `<button type="button" class="rfs-cell" data-no="${no}" style="--i:${idx || 0}"` +
      ` aria-label="${pad(no)}번 ${esc(sp.label)} · 톡 눌러 수색">` +
      `<span class="rfs-stage">` +
        `<span class="rfs-glow" aria-hidden="true"></span>` +
        `<span class="rfs-rays" aria-hidden="true"></span>` +
        `<span class="rfs-cover" aria-hidden="true">` +
          `<span class="rfs-half rfs-half-l">${prop}</span>` +
          `<span class="rfs-half rfs-half-r">${prop}</span>` +
        `</span>` +
        `<span class="rfs-scout" aria-hidden="true">` +
          `<img class="rfs-body" src="${BASE}characters/${who.id}.png" alt="" decoding="async">` +
          `<svg class="rfs-tool" viewBox="0 0 48 48">${R4ART.wand(who.tool, 9, 39, -55, 0.95)}</svg>` +
        `</span>` +
        `<span class="rfs-fx" aria-hidden="true">${fx}</span>` +
        `<span class="rfs-fx rfs-fx2" aria-hidden="true">${fx2}</span>` +
        `<span class="rfs-ring" aria-hidden="true"></span>` +
        `<span class="rfs-callout" aria-hidden="true"></span>` +
        `<span class="rfs-whisper" aria-hidden="true">${esc(sp.hint || (TH.text && TH.text.hintDefault) || '무언가 숨어 있어!')}</span>` +
        `<span class="rfs-hint" aria-hidden="true">톡 눌러 확인</span>` +
        `<span class="rfs-rumble" aria-hidden="true">부스럭부스럭…</span>` +
      `</span>` +
      `<span class="rfs-cap"><b>${pad(no)}</b>${esc(sp.label)}</span>` +
      `</button>`;
  }

  function ensureSearchModal() {
    let wrap = $('rfSearchOpen');
    if (wrap) return wrap;
    wrap = document.createElement('div');
    wrap.id = 'rfSearchOpen';
    wrap.className = 'rfc-wrap';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-labelledby', 'rfcTitle');
    wrap.innerHTML =
      '<div class="rfc-veil" id="rfcVeil"></div>' +
      '<div class="rfc-panel">' +
        '<button type="button" class="rfc-x" id="rfcX" aria-label="수색을 건너뛰고 전체 결과 보기">✕</button>' +
        '<div class="rfc-head">' +
          '<span class="rfc-kicker">' + TOTAL + '/' + TOTAL + ' 토벌 완료 · 내 자리 수색</span>' +
          '<h3 class="rfc-title" id="rfcTitle">⚔️ 내 토벌 결과</h3>' +
          '<p class="rfc-sub" id="rfsSub"></p>' +
          '<div class="rfc-tally" id="rfsTally" hidden></div>' +
        '</div>' +
        '<div class="rfs-deck" id="rfsDeck"></div>' +
        '<div class="rfc-foot">' +
          '<div class="rfc-count" id="rfsCount"></div>' +
          '<button type="button" class="rfc-btn rfc-all" id="rfsAll">한 번에 다 확인하기</button>' +
          '<button type="button" class="rfc-btn rfc-go" id="rfsGo" hidden>전체 1~' + TOTAL + '번 결과표 보기 →</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);
    $('rfcX').addEventListener('click', () => closeSearchModal({ scroll: true }));
    $('rfsGo').addEventListener('click', () => closeSearchModal({ scroll: true }));
    $('rfcVeil').addEventListener('click', () => closeSearchModal({ scroll: true }));
    $('rfsAll').addEventListener('click', openAllCells);
    document.addEventListener('keydown', (e) => {
      const w = $('rfSearchOpen');
      if (e.key === 'Escape' && w && w.classList.contains('is-on')) closeSearchModal({ scroll: true });
    });
    return wrap;
  }

  function openSearchModal(list) {
    const wrap = ensureSearchModal();
    const deck = $('rfsDeck');
    applyDeckTheme(wrap);
    const items = (list && list.length ? list : mySpotsList()).slice();
    if (!items.length) return false;
    deck.style.setProperty('--cols', items.length === 1 ? '1' : (items.length <= 6 ? '2' : '3'));
    deck.classList.toggle('is-solo', items.length === 1);
    deck.classList.toggle('is-tight', items.length > 6);
    deck.innerHTML = items.map(cellMarkup).join('');
    deck.scrollTop = 0;
    cellLock = false;
    if (bulkTimer) { clearTimeout(bulkTimer); bulkTimer = null; }
    $('rfsSub').innerHTML = `내가 보낸 토벌대 <b>${items.length}</b>자리 · 지형을 톡 눌러 수색하세요`;
    $('rfsCount').innerHTML = `<b>0</b> / ${items.length} 자리 수색`;
    $('rfsAll').hidden = items.length < 2;
    $('rfsAll').disabled = false;
    $('rfsAll').textContent = '한 번에 다 확인하기';
    $('rfsGo').hidden = true;
    $('rfsGo').classList.remove('is-in');
    $('rfsTally').innerHTML = '';
    $('rfsTally').hidden = true;
    deck.querySelectorAll('.rfs-cell').forEach((el) => {
      el.addEventListener('click', () => {
        if (cellLock || el.classList.contains('is-busy') || el.classList.contains('is-open')) return;
        cellLock = true;
        openCell(el, () => { cellLock = false; });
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
    return true;
  }

  function applyDeckTheme(wrap) {
    if (wrap) wrap.setAttribute('data-r4-theme', (B && B.theme) || 'meadow');
    const DK = (TH && TH.deck) || {};
    const map = {
      sky: '--dk-sky', h1: '--dk-h1', h2: '--dk-h2', g1: '--dk-g1', g2: '--dk-g2', g3: '--dk-g3',
      ring: '--dk-ring', floorTop: '--dk-floorTop', floor1: '--dk-floor1', floor2: '--dk-floor2'
    };
    Object.keys(map).forEach((k) => { if (DK[k]) wrap.style.setProperty(map[k], DK[k]); });
  }

  function syncDeckFade() {
    const deck = $('rfsDeck');
    if (!deck) return;
    const rest = deck.scrollHeight - deck.clientHeight - deck.scrollTop;
    deck.classList.toggle('is-more', rest > 8);
    deck.classList.toggle('is-top', deck.scrollTop > 8);
  }

  function setCallout(stage, text, kind) {
    const c = stage.querySelector('.rfs-callout');
    if (!c) return;
    c.classList.remove('is-on');
    void c.offsetWidth;
    c.textContent = text;
    c.setAttribute('data-kind', kind);
    c.classList.add('is-on');
  }
  function hideCallout(stage) {
    const c = stage.querySelector('.rfs-callout');
    if (c) c.classList.remove('is-on');
  }
  function quakePanel() {
    const p = document.querySelector('.rfc-panel');
    if (!p) return;
    p.classList.remove('is-quake');
    void p.offsetWidth;
    p.classList.add('is-quake');
    setTimeout(() => p.classList.remove('is-quake'), 420);
  }

  function buildPrize(no, key, g) {
    const prize = document.createElement('span');
    prize.className = 'rfs-prize';
    prize.setAttribute('aria-hidden', 'true');
    prize.style.setProperty('--gc', g.color);
    prize.style.setProperty('--gbg', g.bg);
    const hi = (String(key).charAt(0) || '').toUpperCase() === 'A' || (String(key).charAt(0) || '').toUpperCase() === 'B';
    const cnt = (String(key).charAt(0) || '').toUpperCase() === 'A' ? 12 : 8;
    const spark = hi
      ? '<span class="rfs-spark" aria-hidden="true">' +
        Array.from({ length: cnt }, (_, i) => `<s style="--a:${Math.round(i * (360 / cnt))}deg;--i:${i}"></s>`).join('') +
        '</span>'
      : '';
    prize.innerHTML =
      `<span class="rfs-pimg">${g.img ? `<img src="${esc(g.img)}" alt="" decoding="async">` : ''}</span>` +
      `<span class="rfs-name">${esc(g.name || g.label)}</span>` +
      `<span class="rfs-badge">${esc(g.label)}</span>` + spark;
    return prize;
  }

  function openCell(el, done) {
    const no = Number(el.dataset.no);
    const key = gradeOf(no);
    if (!key) { if (done) done(); return; }   /* 서버 등급이 없으면 열지 않는다(추측 금지) */
    const g = metaOf(key);
    /* 등급 문자열이 'B1'·'C3' 처럼 두 글자여도 모션 타임라인은 첫 글자(B·C)로 돈다 */
    const stepKey = (String(key).charAt(0) || 'P').toUpperCase();
    const sp = spotOf(no);
    const stage = el.querySelector('.rfs-stage');
    const tl = STEP[stepKey] || STEP.P;
    const fxKey = stepKey.toLowerCase();

    el.classList.remove('is-open', 'is-hi', 'is-shake', 'is-thud', 'is-bang', 'is-crack', 'fx-a', 'fx-b', 'fx-c', 'fx-d', 'fx-p');
    el.classList.add('is-busy', 'fx-' + fxKey);
    hideCallout(stage);

    const at = (ms, fn) => {
      if (ms === null || ms === undefined) return null;
      const t = setTimeout(fn, ms);
      runTimers.push(t);
      return t;
    };

    at(tl.q, () => setCallout(stage, '?!', 'q'));
    at(tl.shake, () => el.classList.add('is-shake'));
    at(tl.thud, () => {
      el.classList.remove('is-shake');
      el.classList.add('is-thud');
      setCallout(stage, '푸드득!', 'thud');
    });
    at(tl.bang, () => {
      el.classList.add('is-bang');
      setCallout(stage, stepKey === 'A' ? '펑!' : '!', stepKey === 'A' ? 'bang' : 'tick');
      if (stepKey === 'A') quakePanel();
    });
    at(tl.crack, () => {
      el.classList.remove('is-shake');
      el.classList.add('is-crack', 'is-open');
      if (stepKey === 'A' || stepKey === 'B') el.classList.add('is-hi');
      stage.insertBefore(buildPrize(no, key, g), stage.querySelector('.rfs-cover'));
      el.setAttribute('aria-label', `${pad(no)}번 ${sp.label} · ${g.label} ${g.name}`);
      opened.add(no);
      updateSearchCount();
    });
    at(tl.out, () => hideCallout(stage));
    at(tl.total, () => { el.classList.remove('is-busy'); if (done) done(); });
  }

  function updateSearchCount() {
    const deck = $('rfsDeck');
    if (!deck) return;
    const all = deck.querySelectorAll('.rfs-cell');
    const open = deck.querySelectorAll('.rfs-cell.is-open');
    const c = $('rfsCount');
    if (c) c.innerHTML = `<b>${open.length}</b> / ${all.length} 자리 수색`;
    if (!all.length || open.length < all.length) return;
    const cnt = {};
    const keys = [];
    open.forEach((el) => {
      const k = gradeOf(Number(el.dataset.no));
      if (!k) return;
      if (keys.indexOf(k) === -1) keys.push(k);
      cnt[k] = (cnt[k] || 0) + 1;
    });
    const tally = $('rfsTally');
    if (tally) {
      tally.innerHTML = keys.map((k) => {
        const m = metaOf(k);
        return `<span style="--gc:${esc(m.color)};--gbg:${esc(m.bg)}">${esc(m.label)} <b>${cnt[k]}</b></span>`;
      }).join('');
      tally.hidden = false;
    }
    const sub = $('rfsSub');
    if (sub) sub.innerHTML = `내 자리 <b>${all.length}</b>자리 수색 완료!`;
    setTimeout(() => {
      $('rfsAll').hidden = true;
      $('rfsGo').hidden = false;
      $('rfsGo').classList.add('is-in');
    }, 260);
    unlockAll();
  }

  function bulkGapFor(el) {
    const k = (String(gradeOf(Number(el.dataset.no))).charAt(0) || 'P').toUpperCase();
    const tl = STEP[k] || STEP.P;
    return Math.max(360, Math.min(Math.round(tl.total * 0.62), 940));
  }

  function openAllCells() {
    if (cellLock) return;
    const deck = $('rfsDeck');
    const left = Array.from(deck.querySelectorAll('.rfs-cell:not(.is-busy)'));
    if (!left.length) return;
    cellLock = true;
    $('rfsAll').disabled = true;
    $('rfsAll').textContent = '수색 중...';
    let i = 0;
    (function step() {
      if (i >= left.length) {
        $('rfsAll').disabled = false;
        $('rfsAll').textContent = '한 번에 다 확인하기';
        cellLock = false;
        return;
      }
      const el = left[i];
      const gap = bulkGapFor(el);
      openCell(el, null);
      const bottom = el.offsetTop + el.offsetHeight;
      if (bottom > deck.scrollTop + deck.clientHeight - 6 || el.offsetTop < deck.scrollTop) {
        deck.scrollTo({ top: Math.max(0, el.offsetTop - 70), behavior: 'smooth' });
      }
      i += 1;
      bulkTimer = setTimeout(step, gap);
    })();
  }

  function closeSearchModal(opts) {
    const wrap = $('rfSearchOpen');
    document.body.style.overflow = '';
    document.documentElement.classList.remove('rfc-lock');
    if (bulkTimer) { clearTimeout(bulkTimer); bulkTimer = null; }
    runTimers.forEach((t) => clearTimeout(t));
    runTimers = [];
    cellLock = false;
    if (wrap) {
      wrap.classList.remove('is-on');
      wrap.setAttribute('aria-hidden', 'true');
      setTimeout(() => { if (!wrap.classList.contains('is-on')) wrap.classList.remove('is-mounted'); }, 280);
    }
    unlockAll();
    if (state.phase === 'reveal') {
      const r = $('rfResult');
      if (r) {
        r.hidden = false;
        r.classList.add('is-in');
        if (opts && opts.scroll) setTimeout(() => r.scrollIntoView({ behavior: 'smooth', block: 'center' }), 160);
      }
    }
  }

  /* 전체 공개: 내 결과를 다 열었거나 건너뛰었을 때만 */
  function unlockAll() {
    if (state.phase === 'reveal') { renderProgress(); renderReward(); renderPins(); return; }
    state.phase = 'reveal';
    if (pinsEl) pinsEl.style.opacity = '1';
    renderProgress();
    renderReward();
    renderLegend();
    renderPins();
    mountWorld();
    renderPins();
    playBursts();
    buildResult();
  }

  /* ── 공개 개시: 지도는 '봉인 유지', 내 자리 수색 모달만 먼저 연다 ──
      이미 전체 공개된 뒤에 다시 눌러도(내 자리 다시 보기) 수색 모달을 연다. */
  function beginReveal() {
    if (state.phase === 'search') return;
    state.phase = 'search';
    state.active = null;
    if (mapcard) mapcard.classList.remove('is-zoomed');
    if (pinsEl) pinsEl.style.opacity = '1';
    applyCam({ k: 1, tx: 0, ty: 0 });
    renderProgress();
    renderReward();
    renderLegend();
    renderPins();
    const list = mySpotsList();
    /* 내 자리가 없으면 수색할 것이 없으니 바로 전체 공개 */
    if (!list.length) { closeSearchModal({ scroll: true }); return; }
    setTimeout(() => { openSearchModal(list); }, 620);
  }

  /* ── 마크업 ─────────────────────────────── */
  function fieldHTML() {
    const WW = (B && B.world && B.world.w) || 356;
    const HH = (B && B.world && B.world.h) || 440;
    const themeName = (B && B.theme) || 'meadow';
    return '<section class="raid-field" id="raidV4Field" data-r4-theme="' + esc(themeName) + '" aria-label="숨바꼭질 토벌판">' +
      '<div class="rf-card rf-progress">' +
        '<div class="rf-row1">' +
          '<div class="rf-live"><i></i>실시간 공동 토벌</div>' +
          '<div class="rf-cnt">토벌중 <b id="rfCnt">0</b> <s>/ ' + TOTAL + '</s></div>' +
        '</div>' +
        '<div class="rf-slots" id="rfSlots"></div>' +
        '<div class="rf-notice" id="rfNotice">' +
          '<svg width="12" height="12" viewBox="0 0 21 21" aria-hidden="true"><path d="M10.5 1.6l2.6 5.6 6.1.8-4.5 4.2 1.1 6.1-5.3-3-5.3 3 1.1-6.1L1.8 8l6.1-.8Z" fill="#FFD35C" stroke="#B98A2E" stroke-width="1.1" stroke-linejoin="round"/></svg>' +
          '<span id="rfNoticeText">' + TOTAL + '자리, 완판되면 결과 일괄 공개!</span>' +
          '<span class="rf-sealchip">' +
            '<svg width="7" height="8" viewBox="0 0 8 9" aria-hidden="true"><rect x=".9" y="3.8" width="6.2" height="4.9" rx="1.2" fill="#A68B72"/><path d="M2.4 3.8V2.7a1.6 1.6 0 0 1 3.2 0v1.1" fill="none" stroke="#A68B72" stroke-width="1"/></svg>' +
            '<span id="rfSealText">봉인중</span>' +
          '</span>' +
        '</div>' +
      '</div>' +

      '<div class="rf-card rf-mapcard" id="rfMapcard">' +
        '<svg class="rf-map" viewBox="0 0 ' + WW + ' ' + HH + '" role="img" aria-label="숨바꼭질 토벌 지도 1~' + TOTAL + '번">' +
          '<g id="rfCam"></g>' +
        '</svg>' +
        '<div class="rf-bursts" id="rfBursts"></div>' +
        '<svg class="rf-map rf-pins-svg" viewBox="0 0 ' + WW + ' ' + HH + '" aria-hidden="true">' +
          '<g id="rfPins"></g>' +
        '</svg>' +
        '<div class="rf-zoombadge" id="rfZoom">' +
          '<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><circle cx="4.4" cy="4.4" r="3" fill="none" stroke="#7A5239" stroke-width="1.4"/><path d="M6.6 6.6l2.2 2.2" stroke="#7A5239" stroke-width="1.4" stroke-linecap="round"/></svg>' +
          '<span>지형 줌인</span>' +
        '</div>' +
        '<div class="rf-snowfall" id="rfSnowfall" aria-hidden="true"></div>' +
      '</div>' +

      '<div class="rf-legend" id="rfLegend">' +
        '<span class="rf-q">?</span> 아직 안 산 자리' +
        '<span class="rf-sep">·</span>' +
        '<span class="rf-b">토벌중...</span> 구매 완료' +
        '<span class="rf-sep">·</span>' +
        '🔒 결과는 끝까지 비공개' +
      '</div>' +

      '<div class="rf-footer">' +
        '<div class="rf-card rf-party">' +
          '<div class="rf-hd">토벌대 <span class="rf-tag">3인 합동</span></div>' +
          '<div class="rf-avatars" id="rfAvatars"></div>' +
        '</div>' +
        '<div class="rf-card rf-reward">' +
          '<div class="rf-hd">보상 카드</div>' +
          '<div class="rf-mini" id="rfRewardMini"></div>' +
          '<div class="rf-note" id="rfRewardNote">완판 전엔 등급 비공개</div>' +
        '</div>' +
      '</div>' +

      '<div class="rf-card rf-result" id="rfResult" hidden>' +
        '<div class="rf-result-head">' +
          '<div><h3>전체 공개 결과</h3><p>1~' + TOTAL + '번 · ' + TOTAL + '명 전원 동시 공개</p></div>' +
          '<span class="rf-result-chip" id="rfSummary">—</span>' +
        '</div>' +
        '<div class="rf-cells" id="rfCells"></div>' +
        '<div class="rf-result-actions">' +
          '<button type="button" class="rf-rescan" id="rfRescan">내 자리 수색 다시 보기</button>' +
        '</div>' +
        '<p class="rf-result-note">당첨 등급은 내 보관함에서 확인하고 배송 신청할 수 있어요.</p>' +
      '</div>' +
    '</section>';
  }

  function mountSnow() {
    const el = $('rfSnowfall');
    if (!el) return;
    /* 테마(theme.js) fx.flakes 또는 bg.snow 가 있는 판에서만 지도 위로 떨어진다.
       크리스마스=눈송이 / 갸루=파스텔 하트(fx.flakes:'heart', field.css 가 모양을 바꾼다) */
    const flakes = (TH.fx && TH.fx.flakes) || (TH.bg && TH.bg.snow && TH.bg.snow.length);
    if (!flakes) { el.innerHTML = ''; return; }
    const heart = flakes === 'heart';
    const baseSize = heart ? 6.2 : 2.4;
    const stepSize = heart ? 1.5 : 1.1;
    el.innerHTML = Array.from({ length: 20 }, (_, i) => {
      const size = (baseSize + (i % 4) * stepSize).toFixed(1);
      const left = ((i * 53 + 7) % 96) + 2;
      const dur = (8.6 + (i % 5) * 1.9).toFixed(2);
      const delay = (-((i * 1.37) % 9)).toFixed(2);
      const op = (0.55 + (i % 3) * 0.15).toFixed(2);
      return '<i style="left:' + left + '%;width:' + size + 'px;height:' + size + 'px;' +
        'opacity:' + op + ';animation-duration:' + dur + 's;animation-delay:' + delay + 's"></i>';
    }).join('');
  }

  function buildBoardData(c) {
    TH = window.R4THEMES ? window.R4THEMES.get(c.themeId || 'meadow') : {};
    if (TH.palette && R4ART.setPalette) R4ART.setPalette(TH.palette);
    if (R4ART.setFx && TH.fx) R4ART.setFx(TH.fx);
    if (TH.terrainArt) Object.keys(TH.terrainArt).forEach((k) => R4ART.registerTerrain(k, TH.terrainArt[k]));
    const spots = (TH.spots || []).slice(0, c.spotCount || 10);
    /* 공개 뒤에만 서버 등급을 지도 배지(pinLayer: board.results/grades)로 넘긴다.
       봉인 중 c.grades 는 비어 있으므로(raidV4Grades) 지도에는 등급이 실리지 않는다. */
    const results = [];
    const gradeMeta = {};
    if (c.grades) Object.keys(c.grades).forEach((k) => {
      const n = Number(k);
      const g = c.grades[k];
      if (!(n >= 1) || !g) return;
      results.push({ no: n, grade: g });
      if (!gradeMeta[g]) gradeMeta[g] = metaOf(g);
    });
    return {
      board_id: c.boardId,
      theme: c.themeId || 'meadow',
      theme_config: TH,
      title: (TH.text && TH.text.boardTitle) || '토벌전',
      rule: { spot_count: spots.length, reveal: 'all_at_once', reveal_wait_sec: c.waitSeconds || 300 },
      camera: { focus_zoom: 1.85, zoom_in_ms: 430, hold_ms: 520, zoom_out_ms: 400 },
      world: TH.world || { w: 356, h: 440 },
      spots: spots,
      characters: TH.characters || [],
      results: results,
      grades: gradeMeta
    };
  }

  /* ── 공개 API ───────────────────────────── */
  function mount(rootEl, c) {
    if (!rootEl || !c) return;
    const first = !mounted || root !== rootEl;
    root = rootEl;
    ctx = c;
    B = buildBoardData(c);
    TOTAL = B.rule.spot_count || 0;
    try { document.documentElement.classList.toggle('r4-theme-gyaru', (B.theme || '') === 'gyaru'); } catch (e) {}
    state.busy = (c.sold || []).map(Number).filter((n) => n >= 1 && n <= TOTAL).sort((a, b) => a - b);
    mine.clear();
    (c.mine || []).map(Number).forEach((n) => { if (n >= 1 && n <= TOTAL) mine.add(n); });
    Object.keys(myGrades).forEach((k) => { delete myGrades[k]; });
    if (c.grades) Object.keys(c.grades).forEach((k) => { myGrades[Number(k)] = c.grades[k]; });
    /* 수색 모달이 열려 있는 동안 들어온 새로고침이 '수색 중' 단계를 hunt 로 되돌리지 않게 */
    const modalEl = document.getElementById('rfSearchOpen');
    const modalOpen = !!(modalEl && modalEl.classList.contains('is-on'));
    if (!(modalOpen && (state.phase === 'search' || state.phase === 'reveal'))) {
      state.phase = c.phase || 'hunt';
    }

    if (first) {
      root.innerHTML = fieldHTML();
      camEl = $('rfCam'); pinsEl = $('rfPins'); mapcard = $('rfMapcard');
      zoomLabel = $('rfZoom'); burstBox = $('rfBursts');
      mounted = true;
      applyCam({ k: 1, tx: 0, ty: 0 });
      mountSnow();
      renderAvatars();
      const rescan = $('rfRescan');
      if (rescan) rescan.addEventListener('click', () => { beginReveal(); });
    }
    const secEl = root.querySelector('.raid-field');
    if (secEl) secEl.setAttribute('data-r4-theme', (B && B.theme) || 'meadow');
    mountWorld();
    renderPins();
    renderProgress();
    renderReward();
    renderLegend();
    const res = $('rfResult');
    if (res) {
      const show = state.phase === 'reveal';
      res.hidden = !show;
      res.classList.toggle('is-in', show);
      if (show) buildResult();
    }
    return true;
  }

  function reveal(c) {
    if (!mounted) return false;
    if (c) {
      ctx = c;
      B = buildBoardData(c);
      TOTAL = B.rule.spot_count || 0;
      state.busy = (c.sold || []).map(Number).filter((n) => n >= 1 && n <= TOTAL);
      mine.clear();
      (c.mine || []).map(Number).forEach((n) => { if (n >= 1 && n <= TOTAL) mine.add(n); });
      Object.keys(myGrades).forEach((k) => { delete myGrades[k]; });
      if (c.grades) Object.keys(c.grades).forEach((k) => { myGrades[Number(k)] = c.grades[k]; });
      mountWorld(); renderPins();
    }
    if (state.phase === 'reveal' || state.phase === 'search') {
      if (state.phase === 'reveal') { beginReveal(); return true; }
      return false;
    }
    beginReveal();
    return true;
  }

  function unmount() {
    try { document.documentElement.classList.remove('r4-theme-gyaru'); } catch (e) {}
    closeSearchModal({});
    const wrap = $('rfSearchOpen');
    if (wrap) wrap.remove();
    if (root) root.innerHTML = '';
    mounted = false;
    root = null; ctx = null; B = null;
    state.busy = []; state.active = null; state.phase = 'hunt';
    mine.clear(); opened.clear();
    Object.keys(myGrades).forEach((k) => { delete myGrades[k]; });
  }

  window.RAIDV4 = {
    mount: mount,
    reveal: reveal,
    unmount: unmount,
    state: state,
    version: '4.9.29-v4prod'
  };
})();
