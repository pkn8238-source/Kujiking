/* world.js — 판 설정(JSON)만 바꾸면 새 판이 붙는 데이터→뷰 렌더러 (실제 쿠지킹 페이지 안에서 동작하도록 rf- 접두 클래스 사용)
 * 상태: hunt(미판매 ? / 구매 후 토벌중...) / count(10/10 완판 · 5분 대기)
 *      search(공개 직후 · 지도는 봉인 유지, 내 결과만 열림) / reveal(전체 동시 공개)
 * 사용: R4WORLD.build(board, {busy:[..], phase:'hunt'})
 *      R4WORLD.pinLayer(board, {busy:[..], phase:'hunt', active:null})
 */
window.R4WORLD = (function () {
  const PROP_SCALE = { bush: 0.95, tree: 0.78, rock: 0.95, flowerbed: 0.9, bridge: 0.9, log: 0.92, fence: 0.85, water: 0.9, well: 0.95, stump: 0.95 };
  const CRIT_OFF = {
    bush: [13, -46], tree: [27, -42], rock: [15, -34], flowerbed: [19, -32], bridge: [-6, -32],
    log: [17, -34], fence: [11, -36], water: [19, -28], well: [13, -32], stump: [13, -35]
  };
  const BUSY_OFF = { bridge: [0, -20], water: [0, 18], well: [0, 6] };
  const EAR_OFF = {
    bush: [13, -43], tree: [26, -40], rock: [16, -31], flowerbed: [18, -26], bridge: [-4, -25],
    log: [18, -31], fence: [12, -33], water: [18, -24], well: [17, -31], stump: [12, -31]
  };
  const gr = (t, inner) => `<g transform="${t}">${inner}</g>`;
  const n2 = (v) => Math.round(v * 10) / 10;

  /* 현재 그리는 중인 테마의 tune(지형 크기 미세조정). build/pinLayer 가 매번 갱신한다. */
  let TUNE = {};
  function useTheme(board) {
    const TH = (board && board.theme_config) || {};
    TUNE = TH.tune || {};
    if (TH.palette) R4ART.setPalette(TH.palette);
    if (TH.terrainArt) Object.keys(TH.terrainArt).forEach((k) => R4ART.registerTerrain(k, TH.terrainArt[k]));
    if (TH.fx && R4ART.setFx) R4ART.setFx(TH.fx);
    return TH;
  }
  const cval = (P, v, fb) => (v && P[v]) || v || fb || 'none';

  function tuft(x, y, s, P, rot) {
    return `<g transform="translate(${x} ${y}) rotate(${rot || 0}) scale(${s})" stroke="${P.grassDeep}" stroke-width="1.5" stroke-linecap="round" fill="none">
      <path d="M0,0L-3.4,-7.4"/><path d="M0,0L0,-9"/><path d="M0,0L3.4,-7.4"/></g>`;
  }
  function daisy(x, y, P, c) {
    return `<g transform="translate(${x} ${y})">
      <circle cx="0" cy="0" r="2.1" fill="${c}" stroke="${P.grassDeep}" stroke-width="0.9"/>
      <path d="M0,2v5" stroke="${P.grassDeep}" stroke-width="0.9" stroke-linecap="round"/></g>`;
  }

  function propMetrics(sp) {
    const t = R4ART.terrain(sp.terrain);
    const sc = sp.scale || (TUNE.scale && TUNE.scale[sp.terrain]) || PROP_SCALE[sp.terrain] || 0.95;
    return { t, sc, h: t.h * sc, top: sp.y * 440 - t.h * sc };
  }

  function build(board, state) {
    const TH = useTheme(board);            /* 테마 적용: 팔레트·새 지형·크기 보정 */
    const P = R4ART.P;
    const BG = TH.bg || {};
    const TXT = TH.text || {};
    const W = board.world.w, H = board.world.h;
    const cv = (v, fb) => cval(P, v, fb);
    const st = Object.assign({ busy: [], phase: 'hunt', bubbles: true }, state || {});
    const isBusy = (n) => st.busy.indexOf(n) >= 0;

    /* ── 배경 (theme.js bg) ─────────────────── */
    const bg = [];
    /* 테마가 직접 쓰는 그라디언트 정의 (theme.js bg.defs) */
    if (BG.defs) bg.push(`<defs>${BG.defs}</defs>`);
    bg.push(`<rect x="-280" y="-280" width="${W + 560}" height="${H + 560}" fill="${cv(BG.base, P.ground)}"/>`);
    if (BG.sky) bg.push(`<rect x="-280" y="-280" width="${W + 560}" height="${BG.sky.h || 330}" fill="${cv(BG.sky.fill, P.sky)}"/>`);
    /* 겨울 햇살 같은 은은한 빛 번짐 (theme.js bg.glow) */
    if (BG.glow) {
      const gl = BG.glow;
      bg.push(`<ellipse cx="${gl.x}" cy="${gl.y}" rx="${gl.rx}" ry="${gl.ry}" fill="url(#${gl.id || 'rfGlow'})"/>`);
    }
    (BG.hills || []).forEach((h) => {
      bg.push(`<path d="${h.d}" fill="${cv(h.fill, P.hill)}"` +
        (h.stroke ? ` stroke="${cv(h.stroke, P.snowEdge)}" stroke-width="${h.sw || 1.2}"` : '') +
        `${h.opacity === undefined || h.stroke ? '' : ` opacity="${h.opacity}"`}${h.stroke ? ` opacity="${h.opacity === undefined ? 1 : h.opacity}"` : ''}/>`);
    });
    /* 눈 밭의 결 (theme.js bg.patches) */
    (BG.patches || []).forEach((pt) => {
      bg.push(`<path d="${pt.d}" fill="${cv(pt.fill, P.snow)}"` +
        (pt.stroke ? ` stroke="${cv(pt.stroke, P.snowEdge)}" stroke-width="${pt.sw || 1.2}"` : '') +
        ` opacity="${pt.opacity === undefined ? 1 : pt.opacity}"/>`);
    });
    const cloud = (x, y, s, fill, op) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${cv(fill, P.white)}"` +
      `${op === undefined ? '' : ` opacity="${op}"`}>` +
      `<ellipse cx="0" cy="0" rx="19" ry="10"/><ellipse cx="-16" cy="3" rx="12" ry="7.5"/><ellipse cx="16" cy="3" rx="13" ry="8"/></g>`;
    (BG.clouds || []).forEach((cl) => bg.push(cloud(cl.x, cl.y, cl.s || 1, cl.fill, cl.opacity)));

    /* ── 개울 (theme.js bg.stream) ─────────── */
    const stream = [];
    (BG.stream || []).forEach((s) => {
      stream.push(`<path d="${s.d}" fill="none" stroke="${cv(s.stroke, P.water)}" stroke-width="${s.width || 20}"` +
        ` stroke-linecap="round"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}` +
        `${s.opacity !== undefined ? ` opacity="${s.opacity}"` : ''}/>`);
    });

    /* ── 풀잎·들꽃 (theme.js bg.tufts · bg.flowers) ── */
    const decor = [];
    /* 먼 언덕의 전나무 숲 (theme.js bg.pines) [x, y, 크기] */
    const pine = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})">` +
      `<rect x="-1.6" y="-8" width="3.2" height="8" fill="${cv('woodDeep', P.woodDeep)}"/>` +
      `<path d="M0,-40L11,-16H-11Z" fill="${fill}" stroke="${P.ln}" stroke-width="1.3" stroke-linejoin="round"/>` +
      `<path d="M0,-28L13,-4H-13Z" fill="${fill}" stroke="${P.ln}" stroke-width="1.3" stroke-linejoin="round"/>` +
      `<path d="M-9,-6Q0,-11 9,-6Q0,-2 -9,-6Z" fill="${cv('snow', P.white)}"/></g>`;
    (BG.pines || []).forEach((t) => decor.push(pine(t[0], t[1], t[2], cv('pine', P.grassDeep))));
    (BG.tufts || []).forEach((t) => decor.push(tuft(t[0], t[1], t[2], P, t[0] % 7 - 3)));
    (BG.flowers || []).forEach((d) => decor.push(daisy(d[0], d[1], P, cv(d[2], P.white))));
    /* 눈밭 결 (바람 자국) — [[x, y, 크기, 회전], …] */
    (BG.ripples || []).forEach((r) => {
      const k = r[2] || 1, rot = r[3] || 0;
      decor.push(`<g transform="translate(${r[0]} ${r[1]}) rotate(${rot}) scale(${k})" fill="none"` +
        ` stroke="${cv('snowEdge', P.snowEdge)}" stroke-width="1.5" stroke-linecap="round" opacity="0.85">` +
        `<path d="M-9,0q4.5,-3.4 9,0q4.5,3.4 9,0"/><path d="M-5,4.6q4,-2.8 8,0"/></g>`);
    });
    /* 눈 위 발자국 — [[x, y, 회전], …] */
    (BG.footprints || []).forEach((f) => {
      decor.push(`<g transform="translate(${f[0]} ${f[1]}) rotate(${f[2] || 0})" fill="${cv('snowEdge', P.snowEdge)}" opacity="0.9">` +
        `<ellipse cx="0" cy="0" rx="2.6" ry="1.7"/><ellipse cx="4.6" cy="4.2" rx="2.6" ry="1.7"/>` +
        `<ellipse cx="-1" cy="8.4" rx="2.6" ry="1.7"/><ellipse cx="3.6" cy="12.6" rx="2.6" ry="1.7"/></g>`);
    });
    /* 눈 반짝이 — [[x, y, r], …] */
    (BG.sparkles || []).forEach((sp) => {
      decor.push(R4ART.sparkle(sp[0], sp[1], sp[2] || 2.4, cv('snow', P.white), 0.95));
    });
    /* 은은한 눈송이 (theme.js bg.snow) [x, y, r, opacity] */
    const snowFlakes = [];
    (BG.snow || []).forEach((f) => snowFlakes.push(
      `<circle cx="${f[0]}" cy="${f[1]}" r="${f[2] || 1.4}" fill="${cv('snow', P.white)}" opacity="${f[3] === undefined ? 0.85 : f[3]}"/>`));

    /* ── 프롭·연출 ────────────────────────── */
    const spots = board.spots.slice().sort((a, b) => a.y - b.y);
    const back = [], props = [], front = [], bubbles = [];
    const TRIO = [['fox', 'star_wand'], ['raccoon', 'star_spear'], ['pig', 'star_hammer']];
    const PAIR = { 1: [0, 1], 2: [1, 2], 3: [2, 0], 4: [0, 2], 5: [1, 0], 6: [2, 1], 7: [0, 1], 8: [2, 0], 9: [1, 2], 10: [0, 2] };

    spots.forEach((sp) => {
      const sx = sp.x * W, sy = sp.y * H;
      const { t, sc, h } = propMetrics(sp);
      const T = sy - h;
      const rot = sp.rot || 0;
      const busy = isBusy(sp.no);

      if (busy) {
        const bo = (TUNE.busyOff && TUNE.busyOff[sp.terrain]) || BUSY_OFF[sp.terrain] || [0, 0];
        const bdy = bo[1], bdx = bo[0];
        const pr = PAIR[sp.no] || [0, 1];
        const who = TRIO[pr[0]], who2 = TRIO[pr[1]];
        const seed = sp.no % 4;
        const dig = (c, dx, dy, ang, lean, hx) =>
          `<g class="rf-ent ${dx < 0 ? 'rf-ent-l' : 'rf-ent-r'}"><g transform="translate(${n2(sx + dx)} ${n2(sy + dy)})"><g transform="rotate(${lean})">` +
          `<g transform="scale(0.46)">${R4ART.character(c[0])}` +
          (hx === null ? '' : R4ART.wand(c[1], hx, -20, ang, 0.85)) + `</g></g></g></g>`;
        front.push(`<g class="rf-actor rf-${st.phase}" data-spot="${sp.no}" data-part="busy">` +
          `<g class="rf-bob" style="animation-delay:${(sp.no % 5) * 0.16}s">` +
          dig(who, -33 + bdx, 3 + bdy, 44, 14, 12) + dig(who2, 33 + bdx, 2 + bdy, 152, -14, null) +
          `<g class="rf-wiggle" style="animation-delay:${seed * 0.13}s">${R4ART.digFx(sx + bdx, sy - 3 + bdy, 1, seed)}</g>` +
          R4ART.sweat(sx - 38, sy - 26, 0.9) + R4ART.sweat(sx + 39, sy - 23, 0.8) +
          `</g></g>`);
        if (st.phase === 'reveal') {
          front.push(`<g class="rf-actor rf-${st.phase}" data-spot="${sp.no}" data-part="found">` +
            `<g class="rf-bob" style="animation-delay:${seed * 0.2}s">${R4ART.treasure(sx + bdx + 1, T + 14, 0.72)}</g></g>`);
        }
        const by = Math.min(T - 5 + (sp.bubbleDy || 0), H - 30);
        const aNo = (board.results || []).filter((r) => r.grade === 'A').map((r) => r.no)[0];
        const showIt = st.bubbles && (st.phase === 'hunt' || (st.phase === 'count' && [2, 5, 8].indexOf(sp.no) >= 0));
        if (showIt) {
          const txt = st.phase === 'count' ? (TXT.count || '두근두근!') : (TXT.busy || '토벌중...');
          const look = st.phase === 'count'
            ? { fill: '#FFF0F5', stroke: '#E8719F', color: '#C4507C' }
            : { fill: '#FFFFFF' };
          bubbles.push(`<g class="rf-b-busy" data-spot="${sp.no}">` + R4ART.bubble(sx + 1, by, txt, look) + '</g>');
        }
      } else {
        const eo = (TUNE.earOff && TUNE.earOff[sp.terrain]) || EAR_OFF[sp.terrain] || [14, -34];
        const seed = sp.no % 4;
        back.push(`<g class="rf-actor rf-idle" data-spot="${sp.no}" data-part="search">` +
          `<g class="rf-wiggle" style="animation-delay:${seed * 0.2}s">${R4ART.searchFx(sx + eo[0], sy + eo[1] + 8, 1, seed)}</g></g>`);
        if (st.bubbles) bubbles.push(`<g class="rf-b-q" data-spot="${sp.no}">` + R4ART.bubble(sx + eo[0] + 2, sy + eo[1] - 12, TXT.idle || '?', { fs: 11, h: 20, fill: '#FFFFFF' }) + '</g>');
      }

      const inner = busy ? t.svg : `<g class="rf-wiggle" style="animation-delay:${sp.no % 4 * 0.17}s">${t.svg}</g>`;
      props.push(gr(`translate(${sx} ${sy}) rotate(${rot}) scale(${sc})`, inner));
    });

    return {
      svg:
        `<g id="rf-w-bg">${bg.join('')}</g>` +
        `<g id="rf-w-stream">${stream.join('')}</g>` +
        `<g id="rf-w-decor">${decor.join('')}</g>` +
        `<g id="rf-w-snow">${snowFlakes.join('')}</g>` +
        `<g id="rf-w-back">${back.join('')}</g>` +
        `<g id="rf-w-props">${props.join('')}</g>` +
        `<g id="rf-w-front">${front.join('')}</g>` +
        `<g id="rf-w-bubbles">${bubbles.join('')}</g>`
    };
  }

  /* ── 번호 배지 (지형 위) / 공개 뒤에는 등급 배지로 바뀐다 ───────────── */
  function pinLayer(board, state) {
    useTheme(board);
    const P = R4ART.P;
    const W = board.world.w;
    const st = Object.assign({ busy: [], active: null, phase: 'hunt' }, state || {});
    const grades = board.grades || {};
    const bySpot = {};
    (board.results || []).forEach((r) => { bySpot[r.no] = r.grade; });
    let s = '';
    board.spots.forEach((sp) => {
      const sx = sp.x * W;
      const { h } = propMetrics(sp);
      const pdx = sp.pin ? sp.pin[0] : 0, pdy = sp.pin ? sp.pin[1] : 0;
      const pinY = Math.max(30, sp.y * 440 - h - 47.5 + pdy);
      const busy = st.busy.indexOf(sp.no) >= 0;
      const active = st.active === sp.no;
      const px = sx + pdx;

      /* 공개 직후·내 결과를 열기 전: 지도는 '봉인 유지' — 등급·상품명 절대 비노출 */
      if (st.phase === 'search') {
        s += `<g class="rf-pin rf-pin-seal" data-n="${sp.no}" style="animation-delay:${(sp.no - 1) * 0.045}s">`;
        s += `<rect x="${n2(px - 17)}" y="${n2(pinY - 9)}" width="34" height="18" rx="9" fill="#FFF6E4" stroke="#C08A46" stroke-width="1.6" stroke-dasharray="3.2 2.6"/>`;
        s += `<g transform="translate(${n2(px - 10)} ${n2(pinY + 0.4)})"><rect x="-3.1" y="0.4" width="6.2" height="4.8" rx="1.2" fill="#C08A46"/><path d="M-1.9 0.4V-1a1.9 1.9 0 0 1 3.8 0v1.4" fill="none" stroke="#C08A46" stroke-width="1.15"/></g>`;
        s += `<text x="${n2(px + 6)}" y="${n2(pinY + 3.6)}" text-anchor="middle" font-size="9.6" font-weight="900" fill="#A9762F" font-family="Pretendard">${String(sp.no).padStart(2, '0')}</text>`;
        s += '</g>';
        return;
      }

      if (st.phase === 'reveal' && bySpot[sp.no]) {
        /* 공개: 번호 + 등급 배지가 한꺼번에 짠! */
        const g = grades[bySpot[sp.no]] || grades.P;
        const isA = bySpot[sp.no] === 'A';
        const w = 40, hh = 20;
        s += `<g class="rf-pin rf-pin-open ${isA ? 'rf-pin-a' : ''}" data-n="${sp.no}" data-grade="${bySpot[sp.no]}" style="animation-delay:${(sp.no - 1) * 0.07}s">`;
        if (isA) {
          s += `<circle cx="${px}" cy="${pinY + 1}" r="21" fill="${g.color}" opacity="0.22"/>`;
          s += `<g class="rf-pin-star">${R4ART.sparkle(px + 21, pinY - 11, 5, '#F5B800', 1)}${R4ART.sparkle(px - 21, pinY - 9, 3.4, '#F5B800', 1)}</g>`;
        }
        s += `<rect x="${n2(px - w / 2)}" y="${n2(pinY - hh / 2)}" width="${w}" height="${hh}" rx="9" fill="${g.bg}" stroke="${g.color}" stroke-width="${isA ? 2.4 : 1.9}"/>`;
        s += `<text x="${n2(px - 8)}" y="${n2(pinY + 3.4)}" text-anchor="middle" font-size="8.6" font-weight="800" fill="#8C7360" font-family="Pretendard">${String(sp.no).padStart(2, '0')}</text>`;
        s += `<text x="${n2(px + 9)}" y="${n2(pinY + 4.6)}" text-anchor="middle" font-size="12.4" font-weight="900" fill="${g.color}" font-family="Pretendard">${bySpot[sp.no]}</text>`;
        s += '</g>';
        return;
      }

      const r = active ? 15 : 13.2;
      const fillC = active ? P.pink : (busy ? '#FFF3DE' : P.white);
      const numC = active ? P.white : (busy ? '#B4762A' : P.text);
      s += `<g class="rf-pin" data-n="${sp.no}" style="cursor:pointer">`;
      /* v4.9.28 (P3) — 투명 히트영역. 보이는 핀(r=13.2)은 390px 에서 26px 이라
         모바일 권장 터치 영역(44px)에 못 미쳤다. 그리는 그림은 그대로 두고
         누를 수 있는 면적만 넓힌다(pointer-events=all). 반지름은 호출자가
         화면 축소율을 반영해 넘긴다(state.hitR, 기본 22). */
      s += `<circle class="rf-hit" cx="${px}" cy="${pinY}" r="${n2(st.hitR || 22)}" fill="none" pointer-events="all"/>`;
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
    const tx = W / 2 - sx * k;
    const ty = H * 0.54 - sy * k;
    return { k, tx, ty };
  }
  function camAttr(c) {
    return `translate(${n2(c.tx)} ${n2(c.ty)}) scale(${c.k})`;
  }

  return { build, pinLayer, camera, camAttr, PROP_SCALE, CRIT_OFF, propMetrics };
})();
