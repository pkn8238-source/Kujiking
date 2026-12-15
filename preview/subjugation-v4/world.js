/* world.js — 판 설정(JSON)만 바꾸면 새 판이 붙는 데이터→뷰 렌더러
 * 상태: idle(미판매, 귀만 삐죽 + "?") / busy(이미 구매, 토벌중...) / done(10/10 봉인 해제)
 * 사용: WORLD.build(board, {busy:[..], done:false})
 *      WORLD.pinLayer(board, {busy:[..]})
 *      WORLD.cameraTransform(board, spotNo, zoom)
 */
window.WORLD = (function () {
  const PROP_SCALE = { bush: 0.95, tree: 0.78, rock: 0.95, flowerbed: 0.9, bridge: 0.9, log: 0.92, fence: 0.85, water: 0.9, well: 0.95, stump: 0.95 };
  const CRIT_OFF = {
    bush: [13, -46], tree: [27, -42], rock: [15, -34], flowerbed: [19, -32], bridge: [-6, -32],
    log: [17, -34], fence: [11, -36], water: [19, -28], well: [13, -32], stump: [13, -35]
  };
  /* 이미 구매된 자리: 토벌대가 서는 위치 보정(다리·물가) */
  const BUSY_OFF = { bridge: [0, -20], water: [0, 18], well: [0, 6] };
  /* 미판매 스팟: 귀만 삐죽 나오는 위치(프롭 기준) */
  const EAR_OFF = {
    bush: [13, -43], tree: [26, -40], rock: [16, -31], flowerbed: [18, -26], bridge: [-4, -25],
    log: [18, -31], fence: [12, -33], water: [18, -24], well: [17, -31], stump: [12, -31]
  };
  const gr = (t, inner) => `<g transform="${t}">${inner}</g>`;
  const n2 = (v) => Math.round(v * 10) / 10;

  function tuft(x, y, s, P, rot) {
    return `<g transform="translate(${x} ${y}) rotate(${rot || 0}) scale(${s})" stroke="${P.grassDeep}" stroke-width="1.5" stroke-linecap="round" fill="none">
      <path d="M0,0L-3.4,-7.4"/><path d="M0,0L0,-9"/><path d="M0,0L3.4,-7.4"/></g>`;
  }
  function daisy(x, y, P, c) {
    return `<g transform="translate(${x} ${y})">
      <circle cx="0" cy="0" r="2.1" fill="${c}" stroke="${P.grassDeep}" stroke-width="0.9"/>
      <path d="M0,2v5" stroke="${P.grassDeep}" stroke-width="0.9" stroke-linecap="round"/></g>`;
  }

  /* 프롭의 지형별 높이(월드 단위) */
  function propMetrics(sp) {
    const t = ART.terrain(sp.terrain);
    const sc = sp.scale || PROP_SCALE[sp.terrain] || 0.95;
    return { t, sc, h: t.h * sc, top: sp.y * 440 - t.h * sc };
  }

  function build(board, state) {
    const P = ART.P;
    const W = board.world.w, H = board.world.h;
    const st = Object.assign({ busy: [], done: false, active: null, zoom: false }, state || {});
    const isBusy = (n) => st.busy.indexOf(n) >= 0;

    /* ── 배경 ─────────────────────────────── */
    const bg = [];
    bg.push(`<rect x="-280" y="-280" width="${W + 560}" height="${H + 560}" fill="${P.ground}"/>`);
    bg.push(`<rect x="-280" y="-280" width="${W + 560}" height="330" fill="${P.sky}"/>`);
    bg.push(`<path d="M-280,128Q-120,74 -10,110Q60,132 120,104Q190,72 250,106Q300,132 ${W + 260},96L${W + 260},${H + 280}L-280,${H + 280}Z" fill="${P.hill}" opacity="0.7"/>`);
    bg.push(`<path d="M-280,142Q-110,116 -6,138Q70,156 132,136Q196,116 252,140Q310,160 ${W + 260},130L${W + 260},${H + 280}L-280,${H + 280}Z" fill="${P.grassPale}"/>`);
    const cloud = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${P.white}">
      <ellipse cx="0" cy="0" rx="19" ry="10"/><ellipse cx="-16" cy="3" rx="12" ry="7.5"/><ellipse cx="16" cy="3" rx="13" ry="8"/></g>`;
    bg.push(cloud(54, 40, 1.05));
    bg.push(cloud(276, 24, 0.8));
    bg.push(cloud(198, 64, 0.56));

    /* ── 개울 ─────────────────────────────── */
    const streamD = 'M-30,176C42,208 108,238 166,264C212,284 214,330 214,368C214,412 246,448 310,470';
    const stream = [];
    stream.push(`<path d="${streamD}" fill="none" stroke="${P.ln}" stroke-width="27" stroke-linecap="round" opacity="0.3"/>`);
    stream.push(`<path d="${streamD}" fill="none" stroke="${P.water}" stroke-width="23" stroke-linecap="round"/>`);
    stream.push(`<path d="${streamD}" fill="none" stroke="${P.waterDeep}" stroke-width="2" stroke-dasharray="9 15" opacity="0.5"/>`);

    /* ── 풀잎·들꽃 ─────────────────────────── */
    const decor = [];
    [[24, 200, 1], [70, 242, 0.9], [118, 178, 0.85], [214, 162, 0.95], [268, 196, 0.9], [322, 236, 1],
     [30, 322, 0.9], [104, 342, 1], [172, 400, 0.95], [252, 428, 1], [306, 350, 0.85], [56, 442, 0.95],
     [332, 434, 0.9], [186, 118, 0.8], [96, 112, 0.75], [282, 124, 0.8], [12, 130, 0.85], [344, 176, 0.8]]
      .forEach(t => decor.push(tuft(t[0], t[1], t[2], P, t[0] % 7 - 3)));
    [[44, 296, P.white], [150, 216, P.pinkSoft], [290, 386, P.white], [122, 430, P.yellow], [236, 148, P.white], [76, 148, P.pinkSoft], [330, 300, P.white]]
      .forEach(d => decor.push(daisy(d[0], d[1], P, d[2])));

    /* ── 프롭·연출 ────────────────────────── */
    const spots = board.spots.slice().sort((a, b) => a.y - b.y);
    const back = [], props = [], front = [], bubbles = [];
    const TRIO = [['fox', 'star_wand'], ['raccoon', 'star_spear'], ['pig', 'star_hammer']];
    // 자리별 토벌대 2인 조합(같은 조합이 이웃에 몰리지 않게)
    const PAIR = { 1: [0, 1], 2: [1, 2], 3: [2, 0], 4: [0, 2], 5: [1, 0], 6: [2, 1], 7: [0, 1], 8: [2, 0], 9: [1, 2], 10: [0, 2] };

    spots.forEach((sp) => {
      const sx = sp.x * W, sy = sp.y * H;
      const { t, sc, h } = propMetrics(sp);
      const T = sy - h;                      // 프롭 꼭대기 y
      const off = CRIT_OFF[sp.terrain] || [12, -36];
      const rot = sp.rot || 0;
      const busy = isBusy(sp.no);

      if (busy) {
        /* 이미 구매된 자리: 토벌대가 지형을 꼬물꼬물 뒤지는 중 */
        const bo = BUSY_OFF[sp.terrain] || [0, 0];
        const bdy = bo[1], bdx = bo[0];
        const pr = PAIR[sp.no] || [0, 1];
        const who = TRIO[pr[0]], who2 = TRIO[pr[1]];
        const seed = sp.no % 4;
        const dig = (c, dx, dy, ang, lean, hx) =>
          `<g class="ent ${dx < 0 ? 'ent-l' : 'ent-r'}"><g transform="translate(${n2(sx + dx)} ${n2(sy + dy)})"><g transform="rotate(${lean})">` +
          `<g transform="scale(0.46)">${ART.character(c[0])}` +
          (hx === null ? '' : ART.wand(c[1], hx, -20, ang, 0.85)) + `</g></g></g></g>`;
        const anim = st.done ? 'done' : 'busy';
        front.push(`<g class="actor ${anim}" data-spot="${sp.no}" data-part="busy">` +
          `<g class="bob" style="animation-delay:${(sp.no % 5) * 0.16}s">` +
          dig(who, -33 + bdx, 3 + bdy, 44, 14, 12) + dig(who2, 33 + bdx, 2 + bdy, 152, -14, null) +
          `<g class="wiggle" style="animation-delay:${seed * 0.13}s">${ART.digFx(sx + bdx, sy - 3 + bdy, 1, seed)}</g>` +
          ART.sweat(sx - 38, sy - 26, 0.9) + ART.sweat(sx + 39, sy - 23, 0.8) +
          `</g></g>`);
        if (st.done) {
          front.push(`<g class="actor done" data-spot="${sp.no}" data-part="found">` +
            `<g class="bob" style="animation-delay:${seed * 0.2}s">${ART.treasure(sx + bdx + 1, T + 14, 0.72)}</g></g>`);
        }
        bubbles.push(`<g class="b-busy" data-spot="${sp.no}">` + ART.bubble(sx + 1, T - 5, st.done ? '찾았다! ✦' : '토벌중...',
          st.done ? { fill: '#FFF3D0', stroke: '#E0A83C', color: '#B4762A' } : { fill: '#FFFFFF' }) + '</g>');
      } else {
        /* 아직 아무도 안 산 자리: 지형이 살랑 흔들 + ? + 잎·반짝이 */
        const eo = EAR_OFF[sp.terrain] || [14, -34];
        const seed = sp.no % 4;
        back.push(`<g class="actor idle" data-spot="${sp.no}" data-part="search">` +
          `<g class="wiggle" style="animation-delay:${seed * 0.2}s">${ART.searchFx(sx + eo[0], sy + eo[1] + 8, 1, seed)}</g></g>`);
        bubbles.push(`<g class="b-q" data-spot="${sp.no}">` + ART.bubble(sx + eo[0] + 2, sy + eo[1] - 12, '?', { fs: 11, h: 20, fill: '#FFFFFF' }) + '</g>');
      }

      const inner = busy ? t.svg : `<g class="wiggle" style="animation-delay:${sp.no % 4 * 0.17}s">${t.svg}</g>`;
      props.push(gr(`translate(${sx} ${sy}) rotate(${rot}) scale(${sc})`, inner));
    });

    return {
      svg:
        `<g id="w-bg">${bg.join('')}</g>` +
        `<g id="w-stream">${stream.join('')}</g>` +
        `<g id="w-decor">${decor.join('')}</g>` +
        `<g id="w-back">${back.join('')}</g>` +
        `<g id="w-props">${props.join('')}</g>` +
        `<g id="w-front">${front.join('')}</g>` +
        `<g id="w-bubbles">${bubbles.join('')}</g>`
    };
  }

  /* ── 번호 배지 (지형 위, 말풍선 위쪽) ───────────── */
  function pinLayer(board, state) {
    const P = ART.P;
    const W = board.world.w;
    const st = Object.assign({ busy: [], active: null }, state || {});
    let s = '';
    board.spots.forEach((sp) => {
      const sx = sp.x * W;
      const { h } = propMetrics(sp);
      const pdx = sp.pin ? sp.pin[0] : 0, pdy = sp.pin ? sp.pin[1] : 0;
      const pinY = Math.max(30, sp.y * 440 - h - 47.5 + pdy);
      const busy = st.busy.indexOf(sp.no) >= 0;
      const active = st.active === sp.no;
      const r = active ? 15 : 13.2;
      const fillC = active ? P.pink : (busy ? '#FFF3DE' : P.white);
      const numC = active ? P.white : (busy ? '#B4762A' : P.text);
      const px = sx + pdx;
      s += `<g class="pin" data-n="${sp.no}" style="cursor:pointer">`;
      if (active) s += `<circle cx="${px}" cy="${pinY}" r="${r + 6}" fill="${P.pink}" opacity="0.2"/>`;
      s += `<circle cx="${px}" cy="${pinY}" r="${r}" fill="${fillC}" stroke="${active ? P.pinkDeep : (busy ? '#E3B072' : P.ln)}" stroke-width="${active ? 2.4 : 1.9}"/>`;
      s += `<text x="${px}" y="${pinY + 4.8}" text-anchor="middle" font-size="${active ? 14.5 : 13.2}" font-weight="800" fill="${numC}" font-family="Pretendard">${String(sp.no).padStart(2, '0')}</text>`;
      s += '</g>';
    });
    return s;
  }

  /* 카메라: 스팟을 화면 중앙(살짝 위)에 두고 확대 */
  function camera(board, spotNo, k) {
    const sp = board.spots.find((s) => s.no === spotNo);
    const W = board.world.w, H = board.world.h;
    const sx = sp.x * W, sy = sp.y * H;
    let tx = W / 2 - sx * k;
    let ty = H * 0.54 - sy * k;
    return { k, tx, ty };
  }
  function camAttr(c) {
    return `translate(${n2(c.tx)} ${n2(c.ty)}) scale(${c.k})`;
  }
  function cameraTransform(board, spotNo, zoom) {
    return camAttr(camera(board, spotNo, zoom || board.camera.focus_zoom));
  }

  return { build, pinLayer, camera, camAttr, cameraTransform, PROP_SCALE, CRIT_OFF, propMetrics };
})();
