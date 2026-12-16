/* app.js — 실제 쿠지킹 판 상세 화면 안에서 도는 '숨바꼭질 12구 토벌전' 필드
 * 흐름: hunt(토벌중) → 12/12 완판 → count(5분 카운트다운)
 *      → search(공개 순간: 지도는 봉인 유지 · 내 자리 수색 모달만 열림)
 *      → reveal(내 결과를 다 열었거나 건너뛰면 지도 12칸 + 전체 결과표 공개)
 */
(function () {
  const B = window.BOARD;
  const TH = B.theme_config || {};          /* 테마(배경·지형·문구)는 theme.js 가 제공 */
  if (TH.palette) ART.setPalette(TH.palette);
  if (TH.terrainArt) Object.keys(TH.terrainArt).forEach((k) => ART.registerTerrain(k, TH.terrainArt[k]));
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
    const sealed = state.phase === 'search';
    notice.hidden = state.phase !== 'hunt' && !sealed;
    notice.classList.toggle('is-sealed', sealed);
    count.hidden = state.phase !== 'count';
    open.hidden = state.phase !== 'reveal';
    const nt = $('rfNoticeText'), ns = $('rfSealText');
    if (nt) nt.innerHTML = sealed
      ? `${TOTAL}/${TOTAL} 수색 완료! <b>내 결과를 여는 순간</b> 1~${TOTAL}번 등급이 열려요`
      : `${TOTAL}/${TOTAL} 다 팔리면 결과 일괄 공개!`;
    if (ns) ns.textContent = sealed ? '봉인 유지' : '봉인중';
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
    } else if (state.phase === 'search') {
      el.innerHTML = `<span class="rf-b">🔒 수색 완료 · 봉인 유지</span> <span class="rf-sep">·</span>` +
        ` 내 토벌 결과를 모두 열거나 건너뛰면 1~${TOTAL}번 등급이 공개됩니다`;
    } else if (state.phase === 'count') {
      el.innerHTML = `전원 토벌 완료 <span class="rf-sep">·</span> 5분 뒤 1~${TOTAL}번 등급이 한 번에 열립니다`;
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
    } else if (state.phase === 'search') {
      cls += ' is-searching';
      inner = `<div class="raid-banner-in is-searching">` +
        `<span class="raid-banner-icon" aria-hidden="true">⚔️</span>` +
        `<div class="raid-banner-body"><b>토벌전 <span class="raid-banner-mode">${TOTAL}구 · 수색 완료</span></b>` +
        `<span class="raid-banner-sub">내 토벌 결과 개봉 대기 · <b>지도는 봉인 유지</b></span></div>` +
        `<span class="raid-banner-progress"><b>${sold}/${TOTAL}</b><i>개봉 대기</i></span></div>`;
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
      note.textContent = `${TOTAL}/${TOTAL} 전엔 등급 비공개`;
    } else if (state.phase === 'count') {
      mini.innerHTML = `<div class="rf-mini-wait"><b>전체 공개 대기중</b><span data-banner-clock>${clockText(state.left)}</span></div>`;
      note.textContent = `곧 1~${TOTAL}번 등급이 열려요`;
    } else if (state.phase === 'search') {
      mini.innerHTML = `<div class="rf-mini-seal"><b>수색 완료</b>${lockSVG.replace('8" height="9"', '13" height="15"')}</div>`;
      note.textContent = '내 결과를 열면 등급 공개';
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

  /* ── 공개 연출: 12자리 동시 봉인 해제 ─────── */
  function playBursts() {
    const W = B.world.w, H = B.world.h;
    bursts.innerHTML = '';
    B.spots.forEach((sp, i) => {
      const { h } = WORLD.propMetrics(sp);
      const pdy = sp.pin ? sp.pin[1] : 0;
      const pinY = Math.max(30, sp.y * H - h - 47.5 + pdy);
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
    if (left <= 0) beginReveal();
  }

  function stopTick() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = null;
  }

  /* ── 전체 동시 공개 ──────────────────────── */
  /* ── 공개 개시: 지도는 "봉인 유지", 내 자리 수색 모달만 먼저 연다 ── */
  function beginReveal() {
    if (state.phase === 'search' || state.phase === 'reveal') return;
    stopTick();
    state.left = 0;
    state.busy = B.spots.map((s) => s.no); // 12자리 모두 토벌 완료
    state.phase = 'search';
    state.active = null;
    mapcard.classList.remove('is-zoomed');
    pinsEl.style.opacity = '1';
    applyCam({ k: 1, tx: 0, ty: 0 });
    renderProgress();
    renderReward();
    renderLegend();
    renderHeroNumbers();
    renderBanner();
    mountWorld();
    renderPins();
    /* 공개 순간에도 지도·결과표에는 등급을 찍지 않는다.
       내 자리 수색 모달을 다 열거나 건너뛰어야 unlockAll()로 공개된다. */
    setTimeout(() => { openSearchModal(mySpotsList()); }, 620);
  }

  /* ── 전체 공개: 내 결과를 다 열었거나 건너뛰었을 때만 ── */
  function unlockAll() {
    if (state.phase === 'reveal') return;
    stopTick();
    state.left = 0;
    state.busy = B.spots.map((s) => s.no);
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
  }

  /* ── 처음부터 다시 ───────────────────────── */
  function reset() {
    stopTick();
    closeSearchModal();   /* 모달이 열려 있었으면 지도·결과표까지 정리하고 */
    clearBursts();        /* 그 뒤 봉인 해제 이펙트를 끈다 */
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

  /* ══ ⚔️ 내 토벌 결과 — 지형 수색 연출 ════════════════════════════════
   * 판매 중 내가 클릭한 자리(mine) → 공개 순간 모달에 '내가 토벌 보낸 지형'이 차린다.
   * 미개봉: 지형(수풀·바위·우물…) + 토벌대(여우·너구리·돼지)가 도구를 들고 뒤적이는 모습
   * 탭하면 등급에 따라 다른 '수색 모션'이 돈다(STEP 타임라인).
   *   P상  : 부스럭 → 지형 갈라짐 → 상품 뿅!                             (0.56초)
   *   D상  : ?! → 흔들흔들 → ! → 갈라짐 → D상 뿅!                        (1.01초 · C상보다 살짝 가볍게)
   *   C상  : ?! → 흔들흔들 → ! → 갈라짐 → C상 뿅!                       (0.98초)
   *   B상  : ?! → 흔들흔들 → 푸드득! → ! 푸른 빛 → 갈라짐 → B상 뿅!    (1.26초)
   *   A상  : ?! → 흔들흔들 → 푸드득! → 뜸 → 펑! 금빛·무지개 → 크게 갈라짐 → A상 뿅! (1.58초)
   * 등급은 오직 '탭한 뒤'에만 쓰인다 — 개봉 전 마크업·클래스·aria-label 에 등급 힌트 없음.
   */
  const STEP = {
    P: { q: null, shake: 60,  thud: null, bang: null,  crack: 250,  out: 350,  total: 560 },
    D: { q: 0,    shake: 330, thud: null, bang: 700,   crack: 725,  out: 950,  total: 1010 },
    C: { q: 0,    shake: 300, thud: null, bang: 640,   crack: 665,  out: 920,  total: 980 },
    B: { q: 0,    shake: 270, thud: 570,  bang: 900,   crack: 930,  out: 1360, total: 1260 },
    A: { q: 0,    shake: 310, thud: 640,  bang: 1060,  crack: 1090, out: 1580, total: 1580 }
  };
  let cellLock = false;    // 한 자리 수색 중 다른 자리 잠금
  let bulkTimer = null;
  let runTimers = [];      // 진행 중 모션 타이머(모달을 닫으면 전부 취소)

  const SCOUTS = [
    { id: 'fox', tool: 'star_wand' },
    { id: 'raccoon', tool: 'star_spear' },
    { id: 'pig', tool: 'star_hammer' }
  ];
  const terrCache = {};
  function terrOf(sp) {
    const key = sp.terrain || 'bush';
    if (!terrCache[key]) terrCache[key] = ART.terrain(key);
    return terrCache[key];
  }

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

  /* ── 지형 한 칸 (미개봉: 덮개 + 토벌대 + 톡 눌러 확인) ─────────────
   * 등급·상품 정보는 마크업에 넣지 않는다(열기 전 DOM 노출 금지).
   */
  function cellMarkup(no, idx) {
    const sp = spotOf(no);
    const t = terrOf(sp);
    const p = 3;
    const vb = `${-(t.w / 2 + p)} ${-(t.h + p)} ${t.w + p * 2} ${t.h + p * 2}`;
    const prop = `<svg viewBox="${vb}" preserveAspectRatio="xMidYMax meet" aria-hidden="true">${t.svg}</svg>`;
    const who = SCOUTS[(no - 1) % SCOUTS.length];
    /* 1차 파티클(푸드득 요동): 잎·먼지 */
    const fx = [
      [-30, -30, -18, 26], [30, -36, 16, 30], [-8, -48, -6, 40],
      [16, -16, 26, 18], [2, -58, 4, 46], [-40, -12, -30, 20],
      [38, -20, 30, 24], [-18, -58, -22, 44]
    ].map((f, i) => `<i style="--tx:${f[2]}px;--ty:${-f[3]}px;--d:${i * 38}ms"></i>`).join('');
    /* 2차 파티클(갈라짐·펑!): 반짝이·꽃가루 */
    const fx2 = [
      [-34, -34, -26, 34], [34, -40, 26, 40], [-10, -54, -8, 50], [18, -20, 34, 22],
      [0, -64, 2, 56], [-44, -14, -38, 26], [40, -22, 38, 30], [-22, -62, -26, 52],
      [26, -56, 30, 48], [-2, -30, -14, 20]
    ].map((f, i) => `<i style="--tx:${f[2]}px;--ty:${-f[3]}px;--d:${i * 26}ms"></i>`).join('');
    return `<button type="button" class="rfs-cell" data-no="${no}" style="--i:${idx || 0}"` +
      ` aria-label="${pad(no)}번 ${sp.label} · 톡 눌러 수색">` +
      `<span class="rfs-stage">` +
        `<span class="rfs-glow" aria-hidden="true"></span>` +
        `<span class="rfs-rays" aria-hidden="true"></span>` +
        `<span class="rfs-cover" aria-hidden="true">` +
          `<span class="rfs-half rfs-half-l">${prop}</span>` +
          `<span class="rfs-half rfs-half-r">${prop}</span>` +
        `</span>` +
        `<span class="rfs-scout" aria-hidden="true">` +
          `<img class="rfs-body" src="characters/${who.id}.png" alt="" decoding="async">` +
          `<svg class="rfs-tool" viewBox="0 0 48 48">${ART.wand(who.tool, 9, 39, -55, 0.95)}</svg>` +
        `</span>` +
        `<span class="rfs-fx" aria-hidden="true">${fx}</span>` +
        `<span class="rfs-fx rfs-fx2" aria-hidden="true">${fx2}</span>` +
        `<span class="rfs-ring" aria-hidden="true"></span>` +
        `<span class="rfs-callout" aria-hidden="true"></span>` +
        `<span class="rfs-whisper" aria-hidden="true">${sp.hint || ((B.theme_config && B.theme_config.text && B.theme_config.text.hintDefault) || '무언가 숨어 있어!')}</span>` +
        `<span class="rfs-hint" aria-hidden="true">톡 눌러 확인</span>` +
        `<span class="rfs-rumble" aria-hidden="true">부스럭부스럭…</span>` +
      `</span>` +
      `<span class="rfs-cap"><b>${pad(no)}</b>${sp.label}</span>` +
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
  }

  /* 수색 모달의 칸 배경·보드 바닥색도 테마(theme.js deck)에서 온다 */
  function applyDeckTheme(wrap) {
    const DK = (B.theme_config && B.theme_config.deck) || {};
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

  /* ── 한 자리 수색: 등급별 모션 타임라인 ───────────────────────
   * 단계마다 클래스를 붙여 CSS 애니메이션을 돌린다.
   *   is-shake  흔들흔들  → is-thud 푸드득!(요동+1차 파티클)
   *   → is-bang /!·펑!(빛) → is-crack 덮개 갈라짐 + 상품 뿅!
   */
  function setCallout(stage, text, kind) {
    const c = stage.querySelector('.rfs-callout');
    if (!c) return;
    c.classList.remove('is-on');
    void c.offsetWidth;                 /* 애니메이션 재시작용 리플로우 */
    c.textContent = text;
    c.setAttribute('data-kind', kind);
    c.classList.add('is-on');
  }
  function hideCallout(stage) {
    const c = stage.querySelector('.rfs-callout');
    if (c) c.classList.remove('is-on');
  }
  /* A상 '펑!' — 모달 카드 미세 진동 */
  function quakePanel() {
    const p = document.querySelector('.rfc-panel');
    if (!p) return;
    p.classList.remove('is-quake');
    void p.offsetWidth;
    p.classList.add('is-quake');
    setTimeout(() => p.classList.remove('is-quake'), 420);
  }

  /* 상품 카드(뿅!) — 이 순간에 처음 만든다(개봉 전엔 DOM 에도 없다) */
  function buildPrize(no, key, g) {
    const prize = document.createElement('span');
    prize.className = 'rfs-prize';
    prize.setAttribute('aria-hidden', 'true');
    prize.style.setProperty('--gc', g.color);
    prize.style.setProperty('--gbg', g.bg);
    const hi = key === 'A' || key === 'B';
    const n = key === 'A' ? 12 : 8;
    const spark = hi
      ? `<span class="rfs-spark" aria-hidden="true">` +
        Array.from({ length: n }, (_, i) => `<s style="--a:${Math.round(i * (360 / n))}deg;--i:${i}"></s>`).join('') +
        `</span>`
      : '';
    prize.innerHTML =
      `<span class="rfs-pimg"><img src="${g.img}" alt="" decoding="async"></span>` +
      `<span class="rfs-name">${g.name}</span>` +
      `<span class="rfs-badge">${g.label}</span>` + spark;
    return prize;
  }

  function openCell(el, done) {
    const no = Number(el.dataset.no);
    const key = gradeOf(no);
    const g = gradeMeta(key);
    const sp = spotOf(no);
    const stage = el.querySelector('.rfs-stage');
    const tl = STEP[key] || STEP.P;
    const fxKey = String(key).toLowerCase();

    el.classList.remove('is-open', 'is-hi', 'is-shake', 'is-thud', 'is-bang', 'is-crack', 'fx-a', 'fx-b', 'fx-c', 'fx-p');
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
      setCallout(stage, key === 'A' ? '펑!' : '!', key === 'A' ? 'bang' : 'tick');
      if (key === 'A') quakePanel();
    });
    at(tl.crack, () => {
      el.classList.remove('is-shake');
      el.classList.add('is-crack', 'is-open');
      if (key === 'A' || key === 'B') el.classList.add('is-hi');
      stage.insertBefore(buildPrize(no, key, g), stage.querySelector('.rfs-cover'));
      el.setAttribute('aria-label', `${pad(no)}번 ${sp.label} · ${g.label} ${g.name}`);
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
    $('rfsCount').innerHTML = `<b>${open.length}</b> / ${all.length} 자리 수색`;
    if (!all.length || open.length < all.length) return;
    /* 전부 수색 완료: 내 자리 요약 + 결과표 버튼 + 지도/결과표 공개 */
    const cnt = {};
    open.forEach((el) => { const k = gradeOf(Number(el.dataset.no)); cnt[k] = (cnt[k] || 0) + 1; });
    const tally = $('rfsTally');
    tally.innerHTML = Object.keys(B.grades).filter((k) => cnt[k]).map((k) => {
      const m = gradeMeta(k);
      return `<span style="--gc:${m.color};--gbg:${m.bg}">${m.label} <b>${cnt[k]}</b></span>`;
    }).join('');
    tally.hidden = false;
    $('rfsSub').innerHTML = `내 자리 <b>${all.length}</b>자리 수색 완료!`;
    setTimeout(() => {
      $('rfsAll').hidden = true;
      $('rfsGo').hidden = false;
      $('rfsGo').classList.add('is-in');
    }, 260);
    unlockAll();
  }

  /* 한 번에 다 확인하기: 각 칸이 자기 모션을 다 보여준 뒤 다음 칸이 시작된다
   * (P·C·B·A 모션이 겹쳐 묻히지 않게 등급별 간격을 따로 잡고, 진행 중 칸으로 부드럽게 스크롤) */
  function bulkGapFor(el) {
    const tl = STEP[gradeOf(Number(el.dataset.no))] || STEP.P;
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

  /* 닫기(건너뛰기) → 지도 12칸·전체 결과표 공개 */
  function closeSearchModal(opts) {
    const wrap = $('rfSearchOpen');
    document.body.style.overflow = '';
    document.documentElement.classList.remove('rfc-lock');
    if (bulkTimer) { clearTimeout(bulkTimer); bulkTimer = null; }
    runTimers.forEach((t) => clearTimeout(t));   /* 진행 중 수색 모션 취소 */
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

  /* ── 버튼 ───────────────────────────────── */
  $('rfTest').addEventListener('click', beginReveal);
  $('rfReplay').addEventListener('click', reset);

  /* ── 시작 ───────────────────────────────── */
  /* ── 지도 위 장식(하트·눈) ─────────────────────────────────
   * 테마(theme.js) fx.flakes 또는 bg.snow 가 있는 판에서만 지도 위로 떨어진다. 순수 장식(탭 무관).
   */
  (function mountSnow() {
    const el = $('rfSnowfall');
    const flakes = (TH.fx && TH.fx.flakes) || (TH.bg && TH.bg.snow && TH.bg.snow.length);
    if (!el || !flakes) return;
    el.innerHTML = Array.from({ length: 20 }, (_, i) => {
      const size = (6.2 + (i % 4) * 1.5).toFixed(1);
      const left = ((i * 53 + 7) % 96) + 2;
      const dur = (8.6 + (i % 5) * 1.9).toFixed(2);
      const delay = (-((i * 1.37) % 9)).toFixed(2);
      const op = (0.55 + (i % 3) * 0.15).toFixed(2);
      return '<i style="left:' + left + '%;width:' + size + 'px;height:' + size + 'px;' +
        'opacity:' + op + ';animation-duration:' + dur + 's;animation-delay:' + delay + 's"></i>';
    }).join('');
  })();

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
  window.__rf = { tapSpot, beginReveal, unlockAll, reset, state };
})();
