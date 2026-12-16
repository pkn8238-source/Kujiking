/* art.js — v4 벡터 아트 라이브러리
 * 먼작귀 1화풍: 얇고 균일한 펜선(2px) + 납작한 파스텔 셀 채색 + 단순 배경.
 * 모든 지형/캐릭터는 SVG 벡터라 확대해도 선이 뭉개지지 않는다.
 */
window.R4ART = (function () {
  /* 팔레트의 기준은 theme.js 다(테마마다 색이 바뀐다).
   * 여기 값은 theme.js 를 못 읽었을 때만 쓰는 폴백 — 색을 바꿀 때는 theme.js palette 만 고친다.
   */
  const BASE_P = {
    ln: '#7A5239', lnSoft: '#A07E67',
    paper: '#FFFCF3', ground: '#FEFAF0',
    grassPale: '#E9F4D8', grass: '#BEDFA0', grassDeep: '#A8CE86',
    sky: '#DCEEFA', skyEdge: '#C6E3F4', hill: '#D9EDC4',
    water: '#C4E5F4', waterDeep: '#A6D6EC',
    rock: '#EAE5DA', rockDark: '#D8D0C3',
    wood: '#EFCDA4', woodDark: '#DFB684', woodDeep: '#C99E6D',
    white: '#FFFFFF', cream: '#FFF9EC',
    pink: '#FF9DBE', pinkSoft: '#FBC9DA', pinkDeep: '#E8719F',
    yellow: '#FFE49B', yellowDeep: '#F7C45B',
    blue: '#A8CFF0', violet: '#CDBBE9',
    text: '#5C4033', subtext: '#8C7360', shadow: '#EDE4D2'
  };
  const ACTIVE_THEME = (window.R4THEMES && window.R4THEMES.meadow) || null;
  const P = Object.assign({}, BASE_P, (ACTIVE_THEME && ACTIVE_THEME.palette) || {});
  const SW = 2.0;               // 기준 펜선
  const INK = '#4A342A';        // 눈동자

  function setPalette(p) { Object.assign(P, p || {}); }

  /* ── 기본 도형 ─────────────────────────────────────────── */
  const n = (v) => (Math.round(v * 100) / 100);
  function path(d, fill, o = {}) {
    const sw = o.sw === undefined ? SW : o.sw;
    const st = o.stroke === null ? 'none' : (o.stroke || P.ln);
    return `<path d="${d}" fill="${fill}" stroke="${st}" stroke-width="${sw}"` +
      ` stroke-linecap="round" stroke-linejoin="round"` +
      (o.opacity !== undefined ? ` opacity="${o.opacity}"` : '') + '/>';
  }
  function line(d, o = {}) {
    const sw = o.sw === undefined ? SW : o.sw;
    return `<path d="${d}" fill="none" stroke="${o.stroke || P.ln}" stroke-width="${sw}"` +
      ` stroke-linecap="round" stroke-linejoin="round"` +
      (o.opacity !== undefined ? ` opacity="${o.opacity}"` : '') + '/>';
  }
  function circ(cx, cy, r, fill, o = {}) {
    const sw = o.sw === undefined ? SW : o.sw;
    const st = o.stroke === null ? 'none' : (o.stroke || P.ln);
    return `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" fill="${fill}" stroke="${st}"` +
      ` stroke-width="${sw}"${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ''}/>`;
  }
  function ell(cx, cy, rx, ry, fill, o = {}) {
    const sw = o.sw === undefined ? SW : o.sw;
    const st = o.stroke === null ? 'none' : (o.stroke || P.ln);
    const rot = o.rot ? ` transform="rotate(${o.rot} ${n(cx)} ${n(cy)})"` : '';
    return `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}"` +
      ` stroke="${st}" stroke-width="${sw}"${rot}${o.opacity !== undefined ? ` opacity="${o.opacity}"` : ''}/>`;
  }
  function rrect(x, y, w, h, r, fill, o = {}) {
    const sw = o.sw === undefined ? SW : o.sw;
    const st = o.stroke === null ? 'none' : (o.stroke || P.ln);
    return `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" rx="${n(r)}" fill="${fill}"` +
      ` stroke="${st}" stroke-width="${sw}"/>`;
  }
  function starPath(cx, cy, r, r2, rot = -90) {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const rad = (i % 2 === 0 ? r : r2);
      const a = (rot + i * 36) * Math.PI / 180;
      d += (i ? 'L' : 'M') + n(cx + Math.cos(a) * rad) + ',' + n(cy + Math.sin(a) * rad);
    }
    return d + 'Z';
  }
  function star(cx, cy, r, fill, o = {}) {
    return path(starPath(cx, cy, r, r * (o.inner || 0.44), o.rot === undefined ? -90 : o.rot), fill, o);
  }
  /* 하트 — (cx,cy)=가운데 아래 꼭지, s=반너비 (테마 지형·연출이 쓴다) */
  function heartPath(cx, cy, s) {
    return `M${n(cx)},${n(cy + s)}` +
      `C${n(cx - s * 0.3)},${n(cy + s * 0.72)} ${n(cx - s)},${n(cy + s * 0.1)} ${n(cx - s)},${n(cy - s * 0.34)}` +
      `C${n(cx - s)},${n(cy - s * 0.74)} ${n(cx - s * 0.62)},${n(cy - s)} ${n(cx - s * 0.32)},${n(cy - s)}` +
      `C${n(cx - s * 0.12)},${n(cy - s)} ${n(cx - s * 0.02)},${n(cy - s * 0.86)} ${n(cx)},${n(cy - s * 0.72)}` +
      `C${n(cx + s * 0.02)},${n(cy - s * 0.86)} ${n(cx + s * 0.12)},${n(cy - s)} ${n(cx + s * 0.32)},${n(cy - s)}` +
      `C${n(cx + s * 0.62)},${n(cy - s)} ${n(cx + s)},${n(cy - s * 0.74)} ${n(cx + s)},${n(cy - s * 0.34)}` +
      `C${n(cx + s)},${n(cy + s * 0.1)} ${n(cx + s * 0.3)},${n(cy + s * 0.72)} ${n(cx)},${n(cy + s)}Z`;
  }
  function heart(cx, cy, s, fill, o = {}) { return path(heartPath(cx, cy, s), fill, o); }

  /* ── 네온관 (밤거리 테마용) ─────────────────────────────
   * 같은 선을 3겹으로 그린다: 굵고 흐린 번짐 → 진한 관 → 흰 심. 필터 없이도 네온처럼 보인다.
   */
  function neonPath(d, color, o = {}) {
    const c = color || P.hot;
    const sw = o.sw === undefined ? 2.2 : o.sw;
    const core = o.core || '#FFF2FA';
    const op = o.opacity === undefined ? 1 : o.opacity;
    return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${n(sw * 2.7)}" stroke-linecap="round" stroke-linejoin="round" opacity="${n(0.16 * op)}"/>` +
      `<path d="${d}" fill="none" stroke="${c}" stroke-width="${n(sw)}" stroke-linecap="round" stroke-linejoin="round" opacity="${n(op)}"/>` +
      `<path d="${d}" fill="none" stroke="${core}" stroke-width="${n(Math.max(0.5, sw * 0.34))}" stroke-linecap="round" stroke-linejoin="round" opacity="${n(0.9 * op)}"/>`;
  }
  function neonHeart(cx, cy, s, color, o = {}) {
    return neonPath(heartPath(cx, cy, s), color || P.hot, o);
  }
  /* 네온 글자 — 번짐(굵은 획) + 흰 심 */
  function neonText(x, y, text, o = {}) {
    const size = o.size || 10;
    const c = o.color || P.hot;
    const anchor = o.anchor || 'middle';
    const core = o.core || '#FFF2FA';
    const op = o.opacity === undefined ? 1 : o.opacity;
    return `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="${size}" font-weight="900"` +
      ` font-family="Pretendard, sans-serif" fill="${c}" stroke="${c}" stroke-width="${n(size * 0.34)}"` +
      ` paint-order="stroke" stroke-linejoin="round" opacity="${n(0.34 * op)}">${text}</text>` +
      `<text x="${n(x)}" y="${n(y)}" text-anchor="${anchor}" font-size="${size}" font-weight="900"` +
      ` font-family="Pretendard, sans-serif" fill="${core}" opacity="${n(op)}">${text}</text>`;
  }

  /* ── 지형 프롭 ─────────────────────────────────────────── */
  const TERRAIN = {};

  TERRAIN.bush = () => {
    const g = [];
    g.push(ell(0, -1, 33, 5.5, P.shadow, { stroke: null }));
    g.push(path('M-32,-4Q-39,-13 -29,-17Q-31,-32 -14,-31Q-11,-43 2,-39Q16,-45 21,-29Q36,-28 34,-14Q38,-4 26,-3L-24,-3Q-32,-3 -32,-4Z', P.grass));
    g.push(line('M-17,-22q3,-4 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(line('M2,-31q3,-4 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(line('M16,-19q3,-4 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(line('M-2,-14q3,-4 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(line('M-25,-30q2,-6 5,-8', { stroke: P.grassDeep, sw: 1.4 }));
    return { svg: g.join(''), w: 78, h: 44, pinDy: 58 };
  };

  TERRAIN.tree = () => {
    const g = [];
    g.push(ell(0, -1, 26, 5, P.shadow, { stroke: null }));
    g.push(path('M-6,-3L-6,-30Q-5,-37 0,-37Q5,-37 6,-30L6,-3Z', P.wood));
    g.push(line('M-5,-24l-8,-7', { stroke: P.woodDeep, sw: 1.6 }));
    g.push(line('M5,-22l8,-6', { stroke: P.woodDeep, sw: 1.6 }));
    g.push(path('M0,-84Q19,-84 25,-68Q40,-64 38,-49Q36,-37 22,-37L-22,-37Q-36,-39 -34,-50Q-36,-65 -22,-68Q-17,-84 0,-84Z', P.grass));
    g.push(path('M-2,-80Q14,-80 19,-68Q24,-60 16,-57Q4,-54 -6,-60Q-12,-68 -2,-80Z', P.grassPale, { sw: 0 }));
    g.push(line('M-20,-52q3,-4 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(line('M8,-50q3,-4 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(circ(-14, -56, 2.4, P.pinkSoft, { stroke: null }));
    g.push(circ(20, -60, 2.2, P.pinkSoft, { stroke: null }));
    return { svg: g.join(''), w: 78, h: 88, pinDy: 102 };
  };

  TERRAIN.rock = () => {
    const g = [];
    g.push(ell(0, -1, 29, 4.6, P.shadow, { stroke: null }));
    g.push(path('M-27,-2Q-32,-18 -15,-27Q2,-34 18,-25Q30,-17 26,-2Z', P.rock));
    g.push(path('M6,-30Q24,-24 26,-2L6,-2Q10,-16 2,-28Z', P.rockDark, { sw: 0 }));
    g.push(line('M-8,-22l-6,7', { stroke: P.lnSoft, sw: 1.4 }));
    g.push(circ(-30, -4, 5, P.rock));
    g.push(circ(-23, -3, 3.4, P.rock));
    return { svg: g.join(''), w: 62, h: 38, pinDy: 52 };
  };

  TERRAIN.flowerbed = () => {
    const g = [];
    const fl = (x, y, r, c) => {
      let s = line(`M${x},${y}l0,${12}`, { stroke: P.grassDeep, sw: 1.5 });
      for (let i = 0; i < 5; i++) {
        const a = (i * 72 - 90) * Math.PI / 180;
        s += circ(x + Math.cos(a) * r, y + Math.sin(a) * r, r * 0.82, c, { sw: 1.2 });
      }
      s += circ(x, y, r * 0.62, P.yellowDeep, { sw: 1.1 });
      return s;
    };
    g.push(ell(0, -1, 33, 5, P.grassPale, { stroke: null }));
    g.push(fl(-20, -22, 3.4, P.pinkSoft));
    g.push(fl(-4, -28, 3.8, P.white));
    g.push(fl(12, -20, 3.4, P.yellow));
    g.push(fl(24, -26, 3.2, P.pink));
    g.push(line('M-31,-6q3,-5 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(line('M30,-5q3,-5 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    return { svg: g.join(''), w: 76, h: 34, pinDy: 50 };
  };

  TERRAIN.bridge = () => {
    const g = [];
    // 개울
    g.push(path('M-46,-9Q-24,-15 0,-10Q24,-5 46,-11L46,7Q22,14 -2,10Q-24,6 -46,10Z', P.water, { sw: 1.9 }));
    g.push(line('M-36,2q8,-4 16,0', { stroke: P.waterDeep, sw: 1.5 }));
    g.push(line('M14,4q8,-4 16,0', { stroke: P.waterDeep, sw: 1.5 }));
    // 다리 상판(살짝 아치)
    g.push(path('M-33,-21Q0,-26 33,-21L33,-13Q0,-18 -33,-13Z', P.wood));
    g.push(line('M-22,-24l0,9', { stroke: P.woodDeep, sw: 1.3 }));
    g.push(line('M-11,-25.5l0,10', { stroke: P.woodDeep, sw: 1.3 }));
    g.push(line('M0,-26l0,10', { stroke: P.woodDeep, sw: 1.3 }));
    g.push(line('M11,-25.5l0,10', { stroke: P.woodDeep, sw: 1.3 }));
    g.push(line('M22,-24l0,9', { stroke: P.woodDeep, sw: 1.3 }));
    // 기둥 + 난간
    g.push(line('M-31,-17v-16', { sw: 2.3 }));
    g.push(line('M31,-17v-16', { sw: 2.3 }));
    g.push(line('M-31,-33Q0,-38 31,-33', { sw: 2.3 }));
    g.push(line('M-31,-25Q0,-30 31,-25', { sw: 1.7 }));
    return { svg: g.join(''), w: 92, h: 44, pinDy: 56 };
  };

  TERRAIN.log = () => {
    const g = [];
    g.push(ell(0, -1, 36, 5, P.shadow, { stroke: null }));
    g.push(path('M-38,-30Q-40,-4 -30,-3L28,-3Q36,-4 36,-17Q36,-29 28,-30Z', P.wood));
    g.push(ell(0, -16.5, 0, 0, P.wood, { sw: 0 }));
    // 통나무 단면(오른쪽)
    g.push(path('M28,-31Q36,-28 36,-16.5Q36,-4 28,-3Q22,-3 22,-16.5Q22,-30 28,-31Z', P.woodDark));
    g.push(ell(28, -16.5, 5.5, 10, P.cream, { sw: 1.6 }));
    g.push(ell(28, -16.5, 2.2, 4.2, P.woodDeep, { sw: 1.2 }));
    // 껍질 결
    g.push(line('M-28,-24q6,-3 12,0', { stroke: P.woodDeep, sw: 1.5 }));
    g.push(line('M-16,-12q7,-3 14,0', { stroke: P.woodDeep, sw: 1.5 }));
    g.push(line('M-30,-14q5,-2 9,0', { stroke: P.woodDeep, sw: 1.4 }));
    // 이끼
    g.push(path('M-30,-30Q-24,-37 -14,-34Q-8,-32 -12,-29Q-22,-27 -30,-30Z', P.grass));
    g.push(line('M-24,-31q3,-3 6,0', { stroke: P.grassDeep, sw: 1.3 }));
    return { svg: g.join(''), w: 78, h: 40, pinDy: 54 };
  };

  TERRAIN.fence = () => {
    const g = [];
    g.push(ell(0, -1, 40, 4.6, P.shadow, { stroke: null }));
    const post = (x, h) => path(`M${x - 3.6},0L${x - 3.6},${-h + 4}L${x},${-h}L${x + 3.6},${-h + 4}L${x + 3.6},0Z`, P.wood);
    g.push(post(-31, 27));
    g.push(post(0, 31));
    g.push(post(31, 28));
    g.push(rrect(-40, -23, 80, 5, 2.5, P.wood, { sw: 1.7 }));
    g.push(rrect(-40, -12, 80, 5, 2.5, P.wood, { sw: 1.7 }));
    g.push(line('M-20,-6q3,-5 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(line('M14,-5q3,-5 6,0', { stroke: P.grassDeep, sw: 1.5 }));
    return { svg: g.join(''), w: 90, h: 34, pinDy: 48 };
  };

  TERRAIN.water = () => {
    const g = [];
    g.push(path('M-34,-14Q-16,-22 4,-20Q26,-19 36,-10Q44,-2 30,4Q8,10 -14,8Q-32,7 -38,0Q-42,-7 -34,-14Z', P.water, { sw: 1.9 }));
    g.push(line('M-26,-8q9,-5 18,0', { stroke: P.waterDeep, sw: 1.6 }));
    g.push(line('M2,-3q9,-5 18,0', { stroke: P.waterDeep, sw: 1.6 }));
    g.push(circ(-30, 3, 4.2, P.rock, { sw: 1.7 }));
    g.push(circ(26, 6, 3.4, P.rock, { sw: 1.7 }));
    // 갈대
    g.push(line('M-36,-16q-4,-12 1,-16', { sw: 1.6, stroke: P.grassDeep }));
    g.push(ell(-35, -33, 2.4, 4.2, P.grass, { sw: 1.3, rot: -8 }));
    g.push(line('M-27,-15q-2,-9 3,-12', { sw: 1.4, stroke: P.grassDeep }));
    return { svg: g.join(''), w: 84, h: 38, pinDy: 52 };
  };

  TERRAIN.well = () => {
    const g = [];
    g.push(ell(0, -1, 25, 4.4, P.shadow, { stroke: null }));
    // 기둥
    g.push(rrect(-20, -40, 5, 18, 2, P.wood, { sw: 1.8 }));
    g.push(rrect(15, -40, 5, 18, 2, P.wood, { sw: 1.8 }));
    // 지붕
    g.push(path('M-28,-38Q0,-54 28,-38Q28,-34 24,-34Q0,-46 -24,-34Q-28,-34 -28,-38Z', P.wood));
    g.push(line('M-22,-37Q0,-47 22,-37', { stroke: P.woodDeep, sw: 1.3 }));
    // 몸통
    g.push(path('M-21,-28Q-21,-21 0,-18Q21,-21 21,-28L21,-8Q0,-1 -21,-8Z', P.rock));
    g.push(ell(0, -28, 21, 6, P.cream, { sw: 1.8 }));
    g.push(ell(0, -28, 14, 3.6, P.water, { sw: 1.4 }));
    g.push(line('M-21,-18l42,0', { stroke: P.lnSoft, sw: 1.1 }));
    g.push(line('M-14,-23l0,-9', { stroke: P.lnSoft, sw: 1.1 }));
    g.push(line('M7,-23l0,-9', { stroke: P.lnSoft, sw: 1.1 }));
    // 두레박
    g.push(line('M0,-45v9', { stroke: P.woodDeep, sw: 1.2 }));
    g.push(path('M-4.5,-36L4.5,-36L3,-28L-3,-28Z', P.wood, { sw: 1.6 }));
    return { svg: g.join(''), w: 58, h: 56, pinDy: 68 };
  };

  TERRAIN.stump = () => {
    const g = [];
    g.push(ell(0, -1, 23, 4, P.shadow, { stroke: null }));
    g.push(path('M-16,-26L-19,-3Q0,2 19,-3L16,-26Z', P.wood));
    g.push(line('M-14,-12l5,0', { stroke: P.woodDeep, sw: 1.3 }));
    g.push(line('M4,-9l5,0', { stroke: P.woodDeep, sw: 1.3 }));
    g.push(ell(0, -26, 16, 5.4, P.cream, { sw: 1.8 }));
    g.push(ell(0, -26, 9, 3, P.woodDark, { sw: 1.3 }));
    g.push(ell(0, -26, 3.6, 1.2, P.woodDeep, { sw: 1 }));
    g.push(line('M-22,-2q3,-6 6,-1', { stroke: P.grassDeep, sw: 1.5 }));
    g.push(line('M15,-2q3,-6 6,-1', { stroke: P.grassDeep, sw: 1.5 }));
    return { svg: g.join(''), w: 44, h: 32, pinDy: 46 };
  };

  /* 테마 전용 지형 그림 등록 — theme.js 의 terrainArt 에서 부른다 */
  function registerTerrain(name, fn) { if (typeof fn === 'function') TERRAIN[name] = fn; }
  function terrain(name) {
    const f = TERRAIN[name] || TERRAIN.bush;
    return f();
  }

  /* ── 캐릭터 (여우 · 너구리 · 돼지) ─────────────────────────
   * 유저가 준 원본 시트에서 정밀 누끼한 PNG(characters/*.png)를 그대로 쓴다.
   * 여기서 몸·얼굴·팔·귀·꼬리를 다시 그리지 않는다(원본 변형 금지).
   * 기준 좌표: 발밑 y=0, 얼굴 중심 x=0, 귀끝 y≈-78.
   */
  const C = { ln: '#63432F' };
  /* 캐릭터 PNG 경로·원본 크기도 테마(theme.js characters)에서 온다 */
  const CHARS = {};
  ((ACTIVE_THEME && ACTIVE_THEME.characters) || []).forEach((c) => {
    CHARS[c.id] = { src: c.sprite || ('/assets/raid-v4/characters/' + c.id + '.png'), w: c.w || 327, h: c.h || 394 };
  });
  if (!CHARS.fox) {
    CHARS.fox = { src: '/assets/raid-v4/characters/fox.png', w: 327, h: 394 };
    CHARS.raccoon = { src: '/assets/raid-v4/characters/raccoon.png', w: 334, h: 372 };
    CHARS.pig = { src: '/assets/raid-v4/characters/pig.png', w: 332, h: 365 };
  }
  const AXIS = 0.4985;                    // 얼굴 중심(가로) 비율
  function character(kind, o = {}) {
    const c = CHARS[kind] || CHARS.fox;
    const h = o.h || 78;
    const w = h * c.w / c.h;
    const shadow = o.shadow === false ? '' :
      ell(0, -0.6, w * 0.31, h * 0.045, P.shadow, { stroke: null, opacity: 0.45 });
    return shadow + `<image href="${c.src}" x="${n(-w * AXIS)}" y="${n(-h)}" width="${n(w)}" height="${n(h)}" preserveAspectRatio="none"/>`;
  }

  /* ── 무기 ─────────────────────────────────────────────── */
  function wand(kind, x, y, ang, k = 1) {
    // (x,y) = 손 위치, ang = 무기 기울기(도), k = 길이 배율
    const L = (kind === 'star_spear' ? 40 : 30) * k;
    const dx = Math.cos(ang * Math.PI / 180), dy = Math.sin(ang * Math.PI / 180);
    const tx = x + dx * L, ty = y + dy * L;
    let g = '';
    g += line(`M${n(x)},${n(y)}L${n(tx)},${n(ty)}`, { sw: 2.6, stroke: P.woodDeep });
    if (kind === 'star_hammer') {
      g += rrect(tx - 7, ty - 6, 14, 12, 4, P.yellow);
      g += star(tx, ty, 4.2, P.white, { sw: 1.3 });
    } else {
      g += star(tx, ty, kind === 'star_spear' ? 6.2 : 7.4, P.yellow, { sw: 2 });
      g += circ(tx, ty, 2.4, P.white, { sw: 0 });
    }
    return g;
  }

  /* ── 수색 연출 파츠 (벌레·요괴 없음) ──────────────────────
   * 미판매 = 지형만 살짝 흔들 + `?` + 나뭇잎·반짝이
   * 토벌중 = 토벌대가 지형을 꼬물꼬물 뒤짐(잎·먼지·모션선)
   * 완판   = 찾았다! ✦ 인형·보물이 뿅
   */
  /* 잎 색은 테마가 바꿀 수 있다(theme.js fx.leaf) — 겨울판은 호랑가시 잎+빨간 열매 */
  let LEAF_FILL = ['#C6E3A6', '#B7D98F', '#FBC9DA'];
  function setFx(o) {
    if (o && Array.isArray(o.leaf) && o.leaf.length) LEAF_FILL = o.leaf.slice();
  }
  function leaf(x, y, s = 1, rot = 0, fill = LEAF_FILL[0]) {
    return `<g transform="translate(${n(x)} ${n(y)}) rotate(${rot}) scale(${s})">` +
      path('M0,-4.4C3.4,-3.4 4.4,1 2.2,3.4C0.4,5.2 -2.6,4.2 -3.2,1.4C-3.6,-1 -2.2,-4 -0.6,-4.4Z', fill, { sw: 1.3, stroke: '#8FAE6E' }) +
      line('M-2.6,3Q0,0 2.6,-3.6', { sw: 1, stroke: '#8FAE6E' }) + '</g>';
  }
  function sparkleStar(x, y, r, fill = P.yellow) { return sparkle(x, y, r, fill, 1); }
  // 뒤지는 손 옆에서 톡톡 튀는 잎·먼지·모션선
  function digFx(x, y, s = 1, seed = 0) {
    const g = [];
    const k = s;
    g.push(leaf(x - 12 * k, y - 6 * k, 0.85 * k, -28 - seed * 7, LEAF_FILL[seed % 3]));
    g.push(leaf(x + 10 * k, y - 12 * k, 0.72 * k, 32 + seed * 5, LEAF_FILL[(seed + 1) % 3]));
    g.push(leaf(x + 2 * k, y - 16 * k, 0.6 * k, 78, LEAF_FILL[(seed + 2) % 3]));
    g.push(dust(x - 7 * k, y - 1 * k, 2.6 * k));
    g.push(dust(x + 6 * k, y + 0.6 * k, 2.2 * k));
    g.push(dust(x + 0.4 * k, y - 6 * k, 1.7 * k));
    g.push(line(`M${n(x - 15 * k)},${n(y - 15 * k)}q${n(3 * k)},${n(-3 * k)} ${n(1 * k)},${n(-7 * k)}`, { sw: 1.4, stroke: P.lnSoft, opacity: 0.8 }));
    g.push(line(`M${n(x + 15 * k)},${n(y - 13 * k)}q${n(-3 * k)},${n(-3 * k)} ${n(-1 * k)},${n(-7 * k)}`, { sw: 1.4, stroke: P.lnSoft, opacity: 0.8 }));
    return g.join('');
  }
  // 미판매 자리: 흔들리는 지형 위로 ? + 잎 + 반짝이
  function searchFx(x, y, s = 1, seed = 0) {
    const g = [];
    g.push(leaf(x - 7 * s, y - 1 * s, 0.8 * s, -20 - seed * 9, LEAF_FILL[seed % 3]));
    g.push(leaf(x + 6 * s, y - 6 * s, 0.66 * s, 40 + seed * 6, LEAF_FILL[(seed + 1) % 3]));
    g.push(sparkleStar(x - 3 * s, y - 11 * s, 2.8 * s, P.yellow));
    g.push(sparkleStar(x + 8 * s, y - 12 * s, 2.0 * s, P.pink));
    return g.join('');
  }
  // 완판: 찾은 보물(별 인형)이 뿅
  function treasure(x, y, s = 1) {
    const g = [];
    const k = s;
    g.push(`<g transform="translate(${n(x)} ${n(y)}) scale(${k})">`);
    // 보따리(크림) + 리본
    g.push(path('M-13,-2C-15.6,-12 -9,-20 0,-20C9,-20 15.6,-12 13,-2C11,2 -11,2 -13,-2Z', P.cream, { stroke: C.ln, sw: 1.9 }));
    g.push(path('M-11,-12C-6,-9 6,-9 11,-12', { stroke: P.pinkDeep, sw: 2.2 }));
    g.push(circ(0, -20, 3.4, P.pink, { stroke: C.ln, sw: 1.6 }));
    g.push(path('M-3.4,-21.4C-6,-24 -2.6,-27 0,-24', { fill: 'none', stroke: C.ln, sw: 1.4 }));
    g.push(path('M3.4,-21.4C6,-24 2.6,-27 0,-24', { fill: 'none', stroke: C.ln, sw: 1.4 }));
    // 반짝이
    g.push(sparkle(-16, -20, 4.4, P.yellow, 1));
    g.push(sparkle(16, -14, 3.4, P.pink, 1));
    g.push(sparkle(4, -30, 2.8, P.white, 1));
    g.push('</g>');
    return g.join('');
  }

  /* ── 효과 ─────────────────────────────────────────────── */
  function sparkle(x, y, r, fill = P.yellow, op = 1) {
    const d = `M${n(x)},${n(y - r)}Q${n(x)},${n(y)} ${n(x + r)},${n(y)}Q${n(x)},${n(y)} ${n(x)},${n(y + r)}Q${n(x)},${n(y)} ${n(x - r)},${n(y)}Q${n(x)},${n(y)} ${n(x)},${n(y - r)}Z`;
    return path(d, fill, { stroke: null, opacity: op });
  }
  function dust(x, y, r) {
    return circ(x, y, r, '#FFFFFF', { stroke: null, opacity: 0.9 });
  }

  // 땀방울
  function sweat(x, y, s = 1) {
    return path(`M${n(x)},${n(y - 4 * s)}C${n(x + 3 * s)},${n(y - 0.5 * s)} ${n(x + 2.6 * s)},${n(y + 2.6 * s)} ${n(x)},${n(y + 2.6 * s)}C${n(x - 2.6 * s)},${n(y + 2.6 * s)} ${n(x - 3 * s)},${n(y - 0.5 * s)} ${n(x)},${n(y - 4 * s)}Z`, '#BFE3F8', { sw: 1.2 });
  }
  // 꼼지락 모션선
  function motion(x, y, s = 1, flip = false) {
    const k = flip ? -1 : 1;
    return line(`M${n(x)},${n(y)}q${n(4 * s * k)},${n(-2 * s)} ${n(2 * s * k)},${n(-6 * s)}`, { sw: 1.4, stroke: P.lnSoft, opacity: 0.75 }) +
      line(`M${n(x + 4 * s * k)},${n(y + 3 * s)}q${n(3 * s * k)},${n(-2 * s)} ${n(1.4 * s * k)},${n(-5 * s)}`, { sw: 1.2, stroke: P.lnSoft, opacity: 0.6 });
  }

  /* 말풍선: (x,y)= 꼬리 끝 */
  function bubble(x, y, text, o = {}) {
    const fs = o.fs || 9.2;
    const fill = o.fill || '#FFFFFF';
    const stroke = o.stroke || P.ln;
    const color = o.color || P.text;
    let w = 0;
    for (const ch of text) w += /[\uAC00-\uD7A3]/.test(ch) ? fs : (ch === '.' ? fs * 0.34 : fs * 0.55);
    w += 13;
    const h = o.h || fs + 9.6;
    const bx = x - (o.align === 'left' ? 0 : w / 2), by = y - h - 4.5;
    const tailX = o.align === 'left' ? bx + 9 : (o.tailX === undefined ? x : o.tailX);
    const tail = `M${n(tailX - 3.4)},${n(by + h - 0.6)}L${n(tailX + 0.6)},${n(y)}L${n(tailX + 3.6)},${n(by + h - 0.6)}Z`;
    return path(`M${n(bx + 8)},${n(by)}L${n(bx + w - 8)},${n(by)}Q${n(bx + w)},${n(by)} ${n(bx + w)},${n(by + 8)}L${n(bx + w)},${n(by + h - 8)}Q${n(bx + w)},${n(by + h)} ${n(bx + w - 8)},${n(by + h)}L${n(bx + 8)},${n(by + h)}Q${n(bx)},${n(by + h)} ${n(bx)},${n(by + h - 8)}L${n(bx)},${n(by + 8)}Q${n(bx)},${n(by)} ${n(bx + 8)},${n(by)}Z`, fill, { stroke, sw: 1.5 }) +
      path(tail, fill, { stroke, sw: 1.5 }) +
      `<text x="${n(bx + w / 2)}" y="${n(by + h / 2 + fs * 0.36)}" text-anchor="middle" font-size="${fs}" font-weight="800" fill="${color}" font-family="Pretendard">${text}</text>`;
  }

  return { P, C, SW, setPalette, setFx, registerTerrain, terrain, path, line, circ, ell, rrect, star, starPath, heart, heartPath, neonPath, neonHeart, neonText, character, wand, sparkle, dust, leaf, digFx, searchFx, treasure, sweat, motion, bubble, INK };
})();
