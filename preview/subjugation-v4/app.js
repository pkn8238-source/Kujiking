/* app.js — 판 설정(BOARD) 하나로 화면 전체를 그린다.
 * 새 판을 붙일 때: board.json의 spots[1..10]만 바꾸면 렌더러는 그대로 동작.
 * 상태: idle(미판매) → busy(구매됨, 토벌중...) → done(10/10 봉인 해제)
 */
(function () {
  const B = window.BOARD;
  const cam = document.getElementById('cam');
  const pinsEl = document.getElementById('pins');
  const mapcard = document.getElementById('mapcard');
  const zoomLabel = document.getElementById('zoom-label');
  const state = { busy: (B.demo_busy || [2, 5, 8]).slice(), active: null };
  const pad = (n) => String(n).padStart(2, '0');
  let busyAnim = false;

  document.getElementById('hero-star').setAttribute('d', ART.starPath(10.5, 11, 8.6, 3.9));

  const allDone = () => state.busy.length >= B.rule.spot_count;

  function mountWorld() {
    cam.innerHTML = WORLD.build(B, { busy: state.busy, done: allDone() }).svg;
  }

  /* 카메라 애니메이션 (rAF, transform 속성 직접 제어) */
  const camState = { k: 1, tx: 0, ty: 0 };
  function applyCam(c) {
    camState.k = c.k; camState.tx = c.tx; camState.ty = c.ty;
    cam.setAttribute('transform', WORLD.camAttr ? WORLD.camAttr(c) : `translate(${c.tx} ${c.ty}) scale(${c.k})`);
  }
  const easeInOut = (t) => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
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
  applyCam({ k: 1, tx: 0, ty: 0 });

  function lockSVG() {
    return `<svg width="8" height="9" viewBox="0 0 8 9"><rect x=".9" y="3.8" width="6.2" height="4.9" rx="1.2" fill="#E0A874"/><path d="M2.4 3.8V2.7a1.6 1.6 0 0 1 3.2 0v1.1" fill="none" stroke="#E0A874" stroke-width="1"/></svg>`;
  }

  function renderPins() {
    pinsEl.innerHTML = WORLD.pinLayer(B, { busy: state.busy, active: state.active });
    document.getElementById('cnt').textContent = state.busy.length;
    document.getElementById('slots').innerHTML = Array.from({ length: B.rule.spot_count }, (_, i) => {
      const on = state.busy.indexOf(i + 1) >= 0;
      return `<div class="s ${on ? 'on' : ''}">${on ? lockSVG() : ''}</div>`;
    }).join('');
    pinsEl.querySelectorAll('.pin').forEach((g) => {
      g.addEventListener('click', () => tapSpot(Number(g.dataset.n)));
    });
  }

  /* 스팟 탭 → 그 지형으로 카메라 줌인 → 토벌 → 복귀(자리는 토벌중...) */
  function tapSpot(no) {
    if (busyAnim) return;
    const sp = B.spots.find((s) => s.no === no);
    if (!sp || state.busy.indexOf(no) >= 0) return;
    busyAnim = true;
    state.active = no;
    renderPins();
    pinsEl.style.opacity = '0';
    mapcard.classList.add('zoomed');
    zoomLabel.textContent = `지형 줌인 · ${pad(no)} ${sp.label}`;
    const from = { k: camState.k, tx: camState.tx, ty: camState.ty };
    const to = WORLD.camera(B, no, B.camera.focus_zoom);
    animateCam(from, to, B.camera.zoom_in_ms);

    setTimeout(() => {
      // 그 자리 구매 → 토벌대가 달려들어 토벌중 상태가 된다
      if (state.busy.indexOf(no) < 0) state.busy.push(no);
      state.active = null;
      mountWorld();
      // 새로 달려든 자리만 좌우에서 달려오는 연출
      const fresh = cam.querySelector(`.actor[data-spot="${no}"][data-part="busy"]`);
      if (fresh) fresh.classList.add('run-in');
      const freshB = cam.querySelector(`.b-busy[data-spot="${no}"]`);
      if (freshB) freshB.classList.add('focus');
      renderPins();
    }, B.camera.zoom_in_ms * 1.15);

    setTimeout(() => {
      const from2 = { k: camState.k, tx: camState.tx, ty: camState.ty };
      animateCam(from2, { k: 1, tx: 0, ty: 0 }, B.camera.zoom_out_ms);
      mapcard.classList.remove('zoomed');
      setTimeout(() => { pinsEl.style.opacity = '1'; }, 240);
      setTimeout(() => { busyAnim = false; }, 520);
    }, B.camera.zoom_in_ms + B.camera.hold_ms);
  }

  function mountAvatars() {
    const el = document.getElementById('avatars');
    el.innerHTML = B.characters.map((c) => {
      const lvl = { pink: '분홍', blue: '파랑', yellow: '노랑' }[c.color] || '';
      const box = { fox: '-42 -86 84 92', raccoon: '-42 -86 84 92', pig: '-42 -86 84 92' }[c.id] || '-42 -86 84 92';
      return `<div class="av ${c.id}">
        <div class="ring"><svg viewBox="${box}">${ART.character(c.id)}</svg></div>
        <div class="nm">${c.name}</div>
        <div class="rl">${lvl} 사스마타</div>
      </div>`;
    }).join('');
  }

  mountWorld();
  renderPins();
  mountAvatars();
  window.__tapSpot = tapSpot;
})();
