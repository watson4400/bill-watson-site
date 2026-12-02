/* ------------------------------------------------------------------
   APP: ties the page to the print.
   Scrolling walks the camera from scene to scene, turns morning into
   night, and lets the plates slip a little when you move fast.
------------------------------------------------------------------ */

/* Ink colours at the four times of day: morning, midday, dusk, night. */
const PALETTE = {
  SKY:    ['#2c5c61', '#2e6266', '#20404c', '#0c1f27'],
  DEEP:   ['#102a30', '#0f2b31', '#0a1d25', '#050f14'],
  SHADE:  ['#31656a', '#2b5d63', '#1c3944', '#0a1a21'],
  BONE:   ['#ddd6b3', '#e2dcbc', '#e9caa2', '#b9cac0'],
  SAGE:   ['#9cb7ab', '#a3beb2', '#8d9793', '#53777c'],
  ACCENT: ['#b3452b', '#b8472b', '#c44b29', '#e0622f'],
  WATER:  ['#2a585d', '#2b5c62', '#1d3b46', '#0b1c23'],
  GLOW:   ['#2c5c61', '#32676a', '#d39468', '#1a414c'],
  LAMP:   ['#ddd6b3', '#e2dcbc', '#f0c48c', '#f2b56f'],
  STAR:   ['#2c5c61', '#2e6266', '#2b4c57', '#c5d3c7'],
  SUN:    ['#2c5c61', '#2e6266', '#f1d6ae', '#0c1f27'],
  MOON:   ['#2c5c61', '#2e6266', '#2c4d58', '#dbe4d4'],
  MIST:   ['#32666a', '#37706f', '#b98567', '#12303a'],
};
/* Plates, in the order they are pulled on load: [inks, start s, pull s, landing offset px].
   The vermilion is not pulled; it is stamped last, when the walker appears (STAMP_AT). */
const PLATES = [
  [['BONE', 'LAMP', 'WATER'], 0.15, 0.85, [10, -6]],
  [['SAGE', 'SHADE', 'MIST'], 0.4, 0.85, [-8, 7]],
  [['DEEP'], 0.65, 0.85, [6, 5]],
];
const STAMP_AT = 1.4;
/* How far each plate slips when the page moves fast, and where it rests (px). */
const SLIP = { BONE: 0.6, SAGE: -0.5, SHADE: 0.3, ACCENT: 1.3, WATER: 0.2, LAMP: 0.8 };
const REST = { BONE: [0.35, -0.2], SAGE: [-0.3, 0.25], ACCENT: [0.5, 0.35], SHADE: [0.2, 0.2] };
const SPAN = WORLD.B - WORLD.A;                        // distance between scenes
const WALKER_OFFSET = [0.1, 0, -0.05, -0.14];         // where the walker stands in each scene, from its centre

function startPrint() {
  const root = document.documentElement, canvas = document.getElementById('print');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let printer;
  try { printer = new Printer(canvas); } catch (err) { root.classList.add('no-gl'); if (window.console) console.warn('Print disabled: ' + err.message); return; }
  const t0 = performance.now(), world = buildWorld(), built = performance.now() - t0;
  printer.setWorld(world);

  const LAB = {}; for (const k in PALETTE) LAB[k] = PALETTE[k].map((h) => rgbToLab(hexToRgb(h)));
  const pal = new Float32Array(INK_COUNT * 3), reg = new Float32Array(INK_COUNT * 2), rev = new Float32Array(INK_COUNT).fill(2);
  const inkRgb = (name) => { const i = INK[name] * 3; return [pal[i], pal[i + 1], pal[i + 2]]; };
  function mixPalette(u) {
    const i0 = Math.min(2, Math.floor(clamp(u, 0, 3))), f = clamp(u - i0, 0, 1);
    for (const k in INK) {
      const a = LAB[k][i0], b = LAB[k][i0 + 1], c = labToRgb([lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)]);
      pal.set(c, INK[k] * 3);
    }
  }

  /* ---- layout ---- */
  const sections = [...document.querySelectorAll('main > section')].map((el) => ({ el, start: 0, end: 0, vin: -1, vout: -1 }));
  const navLinks = [...document.querySelectorAll('.masthead nav a')];
  const h1 = document.querySelector('h1'), lines = [...h1.querySelectorAll('span')];
  const probes = lines.map((sp) => { const p = document.createElement('i'); p.setAttribute('aria-hidden', 'true'); p.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline'; sp.appendChild(p); return p; });
  const nameCanvas = document.createElement('canvas'); let name = null;
  let W = 1, H = 1, aspect = 1, zoom = 1, groundLine = 0.66, shift = 0, scale = 1, layoutW = 0, layoutH = 0;

  function measureCanvas() {
    W = canvas.clientWidth || innerWidth; H = canvas.clientHeight || innerHeight; aspect = W / H;
    const k = sstep(0.75, 1.6, aspect);
    zoom = lerp(1, 1.34, k); groundLine = lerp(0.655, 0.715, k); shift = 0.17 * sstep(0.85, 1.5, aspect);
    scale = Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(2.4e6 / (W * H))) * quality;
    printer.resize(W, H, scale);
  }
  function measureLayout() {
    layoutW = W; layoutH = H;
    root.style.setProperty('--vh', H / 100 + 'px');
    fitName();
    /* Words must sit in open sky. Shrink a block's type a little to clear the trees and roofs behind it,
       and as far as it takes to clear the bright band at the horizon. */
    sections.forEach((s, i) => {
      if (!i) return;
      const block = s.el.querySelector('.block'), pin = s.el.querySelector('.pin');
      block.style.setProperty('--fit', '1');
      const r = block.getBoundingClientRect(), top = parseFloat(getComputedStyle(pin).paddingTop), tall = block.offsetHeight;
      const soft = (groundLine - (skyline(i, r.left, r.right) + 0.015) * zoom) * H - top, hard = (groundLine - 0.135 * zoom) * H - top;
      let fit = tall > soft ? Math.max(0.86, soft / tall) : 1;
      if (tall * fit > hard) fit = Math.max(0.55, hard / tall);
      if (fit < 1) block.style.setProperty('--fit', fit.toFixed(3));
    });
    for (const s of sections) { s.start = s.el.offsetTop; s.end = s.el.offsetTop + s.el.offsetHeight - H; }
    inkName();
  }
  /* Height of the tallest pale thing on the path behind a strip of the screen (px left..right) when scene i is at rest.
     Dark shapes do not count: pale type reads over them. */
  const PALE = [INK.BONE, INK.SAGE, INK.LAMP, INK.ACCENT];
  function skyline(i, left, right) {
    const cam = i * SPAN, a = world.a, k = (zoom * 2) / aspect, x0 = ((left - 10) / W) * 2 - 1 - shift * 2, x1 = ((right + 10) / W) * 2 - 1 - shift * 2;
    let top = 0;
    for (const b of world.batches) {
      if (b.name !== 'mainBack' && b.name !== 'mainFront') continue;
      for (const c of b.chunks) {
        if (cam < c[2] - 1.5 / c[4] || cam > c[3] + 1.5 / c[4]) continue;
        for (let v = c[0], e = c[0] + c[1]; v < e; v++) { const o = v * STRIDE; if (a[o + 1] <= top || a[o + 9] > 0.6 || !PALE.includes(a[o + 3])) continue; const x = (a[o] - cam * a[o + 2]) * k; if (x >= x0 && x <= x1) top = a[o + 1]; }
      }
    }
    return top;
  }
  function fitName() {
    const cs = getComputedStyle(h1), ctx = nameCanvas.getContext('2d');
    ctx.font = cs.fontWeight + ' 100px ' + cs.fontFamily;
    if ('letterSpacing' in ctx) ctx.letterSpacing = '-1.2px';
    let widest = 1; for (const sp of lines) widest = Math.max(widest, ctx.measureText(sp.textContent).width);
    const gutter = parseFloat(getComputedStyle(h1.closest('.pin')).paddingLeft) || 24;
    const target = aspect < 1 ? Math.min(W - gutter * 2, H * 0.52) : Math.min(W * 0.4, H * 0.82);
    h1.style.setProperty('--name-size', Math.min((target / widest) * 100, H * 0.21).toFixed(2) + 'px');
  }
  /* Draw the name into a texture so the print can hold it between sky and trees. */
  function inkName() {
    const cs = getComputedStyle(h1), size = parseFloat(cs.fontSize), r = h1.getBoundingClientRect(), pad = Math.ceil(size * 0.3);
    nameCanvas.width = Math.ceil((r.width + pad * 2) * scale); nameCanvas.height = Math.ceil((r.height + pad * 2) * scale);
    const ctx = nameCanvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.font = cs.fontWeight + ' ' + size + 'px ' + cs.fontFamily; ctx.fillStyle = '#fff'; ctx.textBaseline = 'alphabetic';
    if ('letterSpacing' in ctx) ctx.letterSpacing = cs.letterSpacing;
    lines.forEach((sp, i) => ctx.fillText(sp.textContent, sp.getBoundingClientRect().left - r.left + pad, probes[i].getBoundingClientRect().bottom - r.top + pad));
    printer.setText(nameCanvas); name = { pad }; root.classList.add('inked');
  }

  /* ---- scroll: where are we along the walk, 0 (morning) to 3 (night) ---- */
  function progress(y) {
    const last = sections.length - 1;
    for (let i = 0; i <= last; i++) {
      const s = sections[i], leave = i < last ? lerp(s.start, s.end, 0.45) : s.end;
      if (y <= leave || i === last) return i + 0.02 * clamp((y - s.start) / Math.max(1, leave - s.start), 0, 1);
      const next = sections[i + 1].start;
      if (y < next) return lerp(i + 0.02, i + 1, sstep(0, 1, (y - leave) / (next - leave)));
    }
    return last;
  }

  /* ---- actors ---- */
  const dynBack = new Mesh(2000), dynMid = new Mesh(3000), dynFront = new Mesh(6000);
  const petals = new Petals(reduce ? 60 : 150, SEED + 9, { x0: TREE_X - 0.15, x1: TREE_X + 0.27, y0: 0.1, y1: 0.3 });
  const walker = { x: WALKER_OFFSET[0], phase: 0, amp: 0, face: 1, want: 1 };
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
  if (matchMedia('(hover: hover)').matches) addEventListener('pointermove', (e) => { pointer.x = e.clientX / innerWidth - 0.5; pointer.y = e.clientY / innerHeight - 0.5; }, { passive: true });
  /* Tap or click anywhere that is not a link: a gust crosses the print. */
  let gustAtTime = -99;
  document.addEventListener('click', (e) => { if (reduce || (e.target.closest && e.target.closest('a'))) return; gustAtTime = time; petals.shake(); });

  let quality = 1, time = 0, last = 0, intro = reduce ? 99 : 0, uS = 0, vel = 0, slow = 0, frames = 0, raf = 0, current = -1;
  const cssInk = {}; const hold = { on: false };
  const themeMeta = document.querySelector('meta[name="theme-color"]');   // the browser's own chrome takes the colour of the sky
  const setInk = (prop, name) => { const v = rgbToCss(inkRgb(name)); if (cssInk[prop] !== v) { cssInk[prop] = v; root.style.setProperty(prop, v); if (prop === '--sky' && themeMeta) themeMeta.content = v; } };
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = clamp((now - last) / 1000, 0.001, 0.05); last = now;
    if (!reduce && !hold.on) time += dt;
    if (!hold.on) intro += dt;

    const uT = progress(window.scrollY || root.scrollTop || 0), before = uS;
    uS += (uT - uS) * (reduce || hold.on ? 1 : 1 - Math.exp(-dt * 8));
    vel = hold.on ? 0 : lerp(vel, ((uS - before) / dt) * SPAN, 1 - Math.exp(-dt * 10));
    pointer.sx += (pointer.x - pointer.sx) * 0.06; pointer.sy += (pointer.y - pointer.sy) * 0.06;
    const speed = Math.abs(vel), stir = Math.abs(pointer.x - pointer.sx) + Math.abs(pointer.y - pointer.sy);
    const sinceGust = time - gustAtTime, gust = sinceGust < 7 ? sstep(0, 0.35, sinceGust) * Math.exp(-sinceGust * 0.9) : 0;

    /* inks and plates */
    mixPalette(uS);
    if (!reduce && uS > 2) { const fl = 1 + 0.035 * Math.sin(time * 2.3) * Math.sin(time * 0.71) * (uS - 2), i = INK.LAMP * 3; pal[i] = Math.min(1, pal[i] * fl); pal[i + 1] *= fl; pal[i + 2] *= fl; }   // lamplight wavers
    const slipPx = reduce ? 0 : clamp(vel * 4, -5, 5);
    reg.fill(0); rev.fill(2);
    for (const k in INK) {
      const r = REST[k], i = INK[k] * 2;
      reg[i] = ((r ? r[0] : 0) + (SLIP[k] || 0) * slipPx) * scale; reg[i + 1] = (r ? r[1] : 0) * scale;
    }
    let landed = 1;
    for (const [inks, t0, dur, off] of PLATES) {
      const t = (intro - t0) / dur, wipe = t >= 1.6 ? 2 : lerp(-0.12, 1.14, ease(t)), settle = 1 - ease((intro - t0 - dur * 0.5) / 0.7);
      if (t < 1.6) landed = 0;
      for (const k of inks) { const i = INK[k]; rev[i] = wipe; reg[i * 2] += off[0] * settle * scale; reg[i * 2 + 1] += off[1] * settle * scale; }
    }
    const nameSlip = slipPx * 1.3 + 14 * (1 - ease((intro - 0.2) / 1.1));
    setInk('--bone', 'BONE'); setInk('--sky', 'SKY'); setInk('--accent', 'ACCENT');
    const slipCss = (slipPx * 1.3).toFixed(2);
    if (cssInk.slip !== slipCss) { cssInk.slip = slipCss; root.style.setProperty('--slip', slipCss); }

    /* type: each block is wiped in as its scene arrives and lifted off as the walk goes on */
    const y = window.scrollY || root.scrollTop || 0, lastI = sections.length - 1;
    sections.forEach((s, i) => {
      const leave = i < lastI ? lerp(s.start, s.end, 0.45) : s.end + H;
      const vin = i === 0 ? 1 : sstep(s.start - H * 0.32, s.start - H * 0.02, y), vout = i === lastI ? 0 : sstep(leave - H * 0.02, leave + H * 0.22, y);
      if (Math.abs(vin - s.vin) > 0.002) { s.vin = vin; s.el.style.setProperty('--in', vin.toFixed(3)); }
      if (Math.abs(vout - s.vout) > 0.002) { s.vout = vout; s.el.style.setProperty('--out', vout.toFixed(3)); }
    });
    const here = clamp(Math.round(uS), 0, lastI);
    if (here !== current) { current = here; navLinks.forEach((a) => { if (a.getAttribute('href') === '#' + sections[here].el.id) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); }); }

    /* camera */
    const breathe = reduce ? 0 : 0.004 * Math.sin(time * 0.25);
    const s = {
      time, camX: uS * SPAN + breathe + pointer.sx * 0.03, camY: -pointer.sy * 0.008, zoom, aspect,
      groundClip: 1 - 2 * groundLine, shiftClip: shift * 2, pal, reg, rev,
      reach: (aspect / (2 * zoom)) * (1 + shift * 2) + 0.1, wind: reduce ? 0 : 1, lean: gust * 1.1, flutter: reduce ? 0 : Math.min(0.6, speed * 0.25 + stir * 0.8 + gust * 0.5), grain: 0.05, grainCell: Math.max(1, scale * 0.9),
    };

    /* the walker keeps a little ahead of the camera, and stands still when you do */
    const i0 = Math.min(2, Math.floor(clamp(uS, 0, 3))), wOff = lerp(WALKER_OFFSET[i0], WALKER_OFFSET[i0 + 1], sstep(0, 1, uS - i0));
    const wx = uS * SPAN + wOff, wv = (wx - walker.x) / dt; walker.x = wx;
    walker.amp += (clamp(Math.abs(wv) / 0.05, 0, 1) - walker.amp) * (1 - Math.exp(-dt * 6));
    if (wv > 0.004) walker.want = 1; else if (wv < -0.004) walker.want = -1;
    walker.face += (walker.want - walker.face) * (1 - Math.exp(-dt * 9));
    walker.phase = (wx / 0.042) * TAU;
    const tod = uS, stamp = clamp((intro - STAMP_AT) / 0.45, 0, 1);
    const wy = pathY(wx), pose = { time, phase: walker.phase, amp: walker.amp, face: walker.face, scale: 1 + 0.6 * Math.pow(1 - ease(stamp), 2) };
    dynMid.n = 0; dynMid.batches.length = 0; dynMid.reset();
    if (stamp > 0) {
      if (overWater(wx)) { dynMid.begin('walkerMirror', true); drawWalker(dynMid, wx, wy, { ...pose, mirror: true }); dynMid.end(); }
      else if (wy < 0.002) { dynMid.begin('walkerShadow'); drawWalkerShadow(dynMid, wx, { len: lerp(0.05, 0.012, sstep(0, 1, tod)) - 0.09 * sstep(1.2, 2, tod) + 0.05 * sstep(2.4, 3, tod) }); dynMid.end(); }
      dynMid.begin('walker'); drawWalker(dynMid, wx, wy, pose); dynMid.end();
    }
    dynFront.n = 0; dynFront.batches.length = 0; dynFront.reset();
    dynFront.begin('air');
    if (uS < 0.75) { if (!reduce && !hold.on) petals.step(dt, time, Math.min(0.1, speed * 0.05) + gust * 0.09); petals.draw(dynFront); }
    drawFireflies(dynFront, tod, time);
    dynFront.end();
    dynBack.n = 0; dynBack.batches.length = 0; dynBack.reset();
    dynBack.begin('heavens'); drawHeavens(dynBack, tod, time, groundLine / zoom); dynBack.end();

    const steps = ['sky', () => {
      if (!name) return;
      const r = h1.getBoundingClientRect(), p = name.pad;
      if (r.bottom < -p || sections[0].vout >= 1) return;
      const rect = [((r.left - p) / W) * 2 - 1, 1 - ((r.bottom + p) / H) * 2, ((r.right + p) / W) * 2 - 1, 1 - ((r.top - p) / H) * 2];
      const wipe = [lerp(-0.1, 1.1, sections[0].vout), 2, 1];
      printer.drawText(s, rect, [{ color: inkRgb('ACCENT'), offPx: [nameSlip * scale, 0] }, { color: inkRgb('BONE'), offPx: [0, 0] }], wipe);
    }, dynBack, 'far', 'ground', 'groundFx', 'water', 'reflect', 'groundTop', 'mainBack', dynMid, 'mainFront', 'fore', dynFront];
    printer.frame(s, steps);

    /* if the device is struggling, print at a lower resolution rather than drop frames */
    if (landed && !hold.on) { frames++; if (dt > 0.042) slow++; if (frames === 90) { if (slow > 30 && quality > 0.6) { quality *= 0.8; measureCanvas(); inkName(); } frames = 0; slow = 0; } }
  }

  function onResize() {
    measureCanvas();
    if (W !== layoutW || Math.abs(H - layoutH) > layoutH * 0.14) measureLayout();
  }
  addEventListener('resize', onResize, { passive: true });
  canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); cancelAnimationFrame(raf); name = null; root.classList.remove('inked'); });
  canvas.addEventListener('webglcontextrestored', () => { try { printer.setup(); measureCanvas(); inkName(); last = performance.now(); raf = requestAnimationFrame(frame); } catch (err) { root.classList.add('no-gl'); } });
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } });
  measureCanvas(); measureLayout();
  uS = progress(window.scrollY || root.scrollTop || 0);       // opened part-way down (a #link): start there, do not fly in
  if (document.fonts && document.fonts.load) {
    const cs = getComputedStyle(h1);
    document.fonts.load(cs.fontWeight + ' 64px ' + cs.fontFamily, h1.textContent).then(measureLayout, () => {});
    document.fonts.ready.then(measureLayout, () => {});
  }
  last = performance.now(); raf = requestAnimationFrame(frame);

  /* For looking at single frames while editing: __print.freeze({ time, intro }) */
  window.__print = { vertices: world.n, buildMs: Math.round(built), layout: () => ({ W, H, groundLine, zoom, scale }), freeze(o) { hold.on = true; if (o && o.time !== undefined) time = o.time; if (o && o.intro !== undefined) intro = o.intro; }, release() { hold.on = false; } };
}
/* Let the page paint its first frame (sky and name) before the print is drawn. */
requestAnimationFrame(() => setTimeout(startPrint, 0));
