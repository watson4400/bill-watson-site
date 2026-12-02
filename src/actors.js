/* ------------------------------------------------------------------
   ACTORS: the few things redrawn every frame.
------------------------------------------------------------------ */
const gustAt = (x, t) => Math.sin(x * 2.6 - t * 0.7) * 0.55 + Math.sin(x * 6.1 - t * 1.6 + 1.7) * 0.25 + Math.sin(x * 0.9 - t * 0.23 + 4.1) * 0.45;

/* The walker: a small figure under a vermilion umbrella, the one warm ink on the page.
   o = { phase, amp 0..1 (standing..walking), face -1..1, scale, mirror } */
const WALKER_H = 0.052;
function drawWalker(m, x, y, o) {
  const H = WALKER_H * (o.scale || 1), f = o.face, ph = o.phase, amp = o.amp;
  const bob = 0.014 * Math.abs(Math.sin(ph)) * amp, lean = 0.028 * amp;
  const X = (lx) => x + lx * H * f, Y = (ly) => y + ly * H;
  const fog = o.mirror ? 0.3 : 0;
  m.plane(1).still(); m.flip = !!o.mirror; m.kind = o.mirror ? 2 : 0; m.param = o.mirror ? 0.9 : 0;

  m.inkOf(INK.DEEP, fog);
  for (const side of [1, 0]) {                                          // far leg first
    const th = 0.45 * amp * Math.sin(ph + side * Math.PI);
    const lift = 0.05 * amp * Math.max(0, Math.cos(ph + side * Math.PI));
    const hx = 0.005, hy = 0.47 + bob, fx = hx + 0.46 * Math.sin(th), fy = hy - 0.46 * Math.cos(th) + lift;
    m.quad(X(hx - 0.05), Y(hy), X(hx + 0.05), Y(hy), X(fx + 0.03), Y(fy + 0.02), X(fx - 0.03), Y(fy + 0.02));
    m.quad(X(fx - 0.035), Y(fy - 0.004), X(fx + 0.085), Y(fy - 0.004), X(fx + 0.07), Y(fy + 0.03), X(fx - 0.035), Y(fy + 0.034));
  }
  const hem = 0.035 * amp * Math.sin(ph + 1.2);
  m.fan([X(-0.075 + lean), Y(0.81 + bob), X(0.07 + lean), Y(0.82 + bob), X(0.105 + lean * 0.5), Y(0.56 + bob), X(0.14 + hem), Y(0.27 + bob), X(-0.15 + hem * 0.5), Y(0.25 + bob), X(-0.115 + lean * 0.5), Y(0.56 + bob)]);
  m.quad(X(0.02 + lean), Y(0.76 + bob), X(0.07 + lean), Y(0.74 + bob), X(0.115 + lean), Y(0.6 + bob), X(0.075 + lean), Y(0.585 + bob));
  m.disc(X(0.008 + lean), Y(0.89 + bob), 0.062 * H, 0.064 * H, 10, 0);   // dark hair, a fleck of face turned the way they walk
  m.inkOf(INK.BONE, fog + 0.08);
  m.disc(X(0.034 + lean), Y(0.878 + bob), 0.034 * H, 0.04 * H, 8, 0);

  /* umbrella */
  const idle = (1 - amp) * Math.sin((o.time || 0) * 0.9);            // standing still, the umbrella still drifts a little
  const ux = 0.115 + lean * 0.6, uy = 1.15 + bob * 0.7, a = 0.37, b = 0.235, tilt = (-0.09 + 0.035 * idle) * f;
  const rot = (lx, ly) => { const c = Math.cos(tilt), s = Math.sin(tilt), dx = (lx - ux) * H * f, dy = (ly - uy) * H; return [x + ux * H * f + dx * c - dy * s, y + uy * H + dx * s + dy * c]; };
  m.inkOf(INK.DEEP, fog);
  const hand = [X(0.085 + lean), Y(0.6 + bob)], tipPt = rot(ux, uy + b + 0.05);
  m.line(hand[0], hand[1], tipPt[0], tipPt[1], 0.011 * H);
  m.inkOf(INK.ACCENT, fog);
  const top = [], bot = [], N = 14;
  for (let i = 0; i <= N; i++) {
    const al = Math.PI * (1 - i / N), c = Math.cos(al), s = Math.sin(al);
    const p = rot(ux + a * c, uy + b * Math.pow(s, 0.72)), q = rot(ux + a * c, uy + 0.03 * s - 0.012 * Math.abs(Math.sin(al * 4)));
    top.push(p[0], p[1]); bot.push(q[0], q[1]);
  }
  m.strip(top, bot);
  if (!o.mirror) {                                                      // light catches the side facing the sun
    m.inkOf(INK.BONE, 0.12);
    const ht = [], hb = [], lit = f >= 0 ? [0.08, 0.42] : [0.58, 0.92];
    for (let i = 0; i <= 6; i++) {
      const al = Math.PI * (1 - lerp(lit[0], lit[1], i / 6)), c = Math.cos(al), s = Math.sin(al), k = Math.sin((i / 6) * Math.PI);
      const p = rot(ux + a * 0.92 * c, uy + b * 0.92 * Math.pow(s, 0.72)), q = rot(ux + a * (0.92 - 0.1 * k) * c, uy + b * (0.92 - 0.2 * k) * Math.pow(s, 0.72));
      ht.push(p[0], p[1]); hb.push(q[0], q[1]);
    }
    m.strip(ht, hb);
  }
  m.flip = false; m.kind = 0; m.param = 0;
}
function drawWalkerShadow(m, x, o) {
  /* a flat patch on the ground, thrown away from the light */
  m.still().inkOf(INK.SHADE, 0); m.kind = 0;
  const len = o.len, cx = x + len * 0.5, rx = Math.abs(len) * 0.5 + 0.012, c = [];
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; c.push([cx + Math.cos(a) * rx, 0.0006 + (Math.sin(a) * 0.5 + 0.5) * 0.008]); }
  for (let i = 1; i < 13; i++) { m.g(c[0][0], c[0][1]); m.g(c[i][0], c[i][1]); m.g(c[i + 1][0], c[i + 1][1]); }
}

/* Petals that leave the tree and ride the wind. */
class Petals {
  constructor(n, seed, box) {
    this.rnd = rng(seed); this.box = box; this.items = [];
    for (let i = 0; i < n; i++) this.items.push(this.spawn({}, true));
  }
  spawn(p, anywhere) {
    const r = this.rnd, b = this.box;
    p.par = 1 + r() * r() * 1.1;
    p.x = r.range(b.x0, b.x1) + (anywhere ? r.range(0, 0.25) : 0); p.y = anywhere ? r.range(0.004, b.y1) : r.range(b.y0, b.y1);
    p.vy = -r.range(0.012, 0.03); p.ph = r() * TAU; p.spin = r.range(1.2, 3.6) * (r() < 0.5 ? -1 : 1);
    p.size = r.range(0.002, 0.0036); p.ang = r() * TAU; p.rest = 0; p.drift = r.range(0.6, 1.3);
    return p;
  }
  step(dt, t, boost) {
    const b = this.box;
    for (const p of this.items) {
      if (p.rest > 0) { p.rest -= dt; if (p.rest <= 0) this.spawn(p, false); continue; }
      const g = Math.max(0, 0.3 + 0.7 * gustAt(p.x, t));
      p.x += (0.01 + 0.034 * g + boost) * p.drift * dt;
      p.y += (p.vy + 0.012 * Math.sin(t * 1.3 + p.ph)) * dt;
      p.ang += p.spin * dt * (0.5 + g);
      if (p.y <= 0.0008) { p.y = 0.0008; p.ang = 0.1; p.rest = this.rnd.range(1.5, 5); }
      if (p.x > b.x1 + 0.75) this.spawn(p, false);
    }
  }
  /* A gust shakes loose the petals that had settled. */
  shake() { for (const p of this.items) if (p.rest > 0 && this.rnd() < 0.7) { p.rest = 0; this.spawn(p, false); } }
  draw(m) {
    m.inkOf(INK.BONE, 0).still();
    for (const p of this.items) { m.plane(p.par); m.kite(p.x, p.y, p.size * 0.92, p.size * (p.rest > 0 ? 0.3 : 0.56), p.ang, 0, 0, 0); }
  }
}

/* Sun, moon and a skein of birds: the slow things in the sky. `tod` runs 0 (morning) to 3 (night). */
const SUN_X = -0.078, MOON_X = 0.105;
function drawHeavens(m, tod, time, skyTop) {
  m.layer(0).still();
  if (tod > 1.02 && tod < 2.98) {
    const y = lerp(0.15, 0.042, sstep(1.2, 2, tod)) - 0.2 * sstep(2.08, 2.9, tod);   // at dusk it sits half-sunk, its top level with the bands of light
    m.inkOf(INK.SUN, 0); m.disc(SUN_X, y, 0.08, 0.08, 60, 0);
  }
  if (tod > 2.3) {
    const y = lerp(-0.06, 0.67 * skyTop, sstep(2.3, 3, tod)), ring = [], inner = [];
    for (let i = 0; i <= 56; i++) { const a = (i / 56) * TAU; ring.push(MOON_X + Math.cos(a) * 0.081, y + Math.sin(a) * 0.081); inner.push(MOON_X + Math.cos(a) * 0.0785, y + Math.sin(a) * 0.0785); }
    m.inkOf(INK.GLOW, 0); m.strip(ring, inner);
    m.inkOf(INK.MOON, 0); m.disc(MOON_X, y, 0.046, 0.046, 52, 0);
  }
  if (tod > 2.6 && time % 17 < 0.9) {                                    // now and then, a falling star
    const u = (time % 17) / 0.9, k = Math.floor(time / 17), f = (v) => v - Math.floor(v);
    const hx = 0.16 - f(k * 0.618) * 0.3 - u * 0.11, hy = skyTop * (0.93 - f(k * 0.37) * 0.25) - u * 0.07, len = 0.075 * Math.sin(u * Math.PI);
    m.layer(0).inkOf(INK.STAR, 0.15); m.ribbon([[hx, hy], [hx + len * 0.84, hy + len * 0.54]], [0.0011, 0.0001]);
  }
  if (tod > 1.2 && tod < 2.8) {
    m.layer(0.3).inkOf(INK.DEEP, 0.12);
    const lead = WORLD.C * 0.3 + 0.8 - ((time * 0.018) % 1.9), w = 0.0078;
    for (let i = 0; i < 11; i++) {
      const k = Math.ceil(i / 2), side = i % 2 ? 1 : -1;
      const bx = lead + k * 0.022 + 0.003 * Math.sin(time * 0.5 + i), by = 0.3 + side * k * 0.0115 + 0.004 * Math.sin(time * 0.7 + i * 2.3), fl = Math.sin(time * 5.2 + i * 1.3);
      m.tri(bx, by, bx - w, by + w * (0.18 + 0.55 * fl), bx - w * 0.3, by - w * 0.14);
      m.tri(bx, by, bx + w, by + w * (0.18 + 0.55 * fl), bx + w * 0.3, by - w * 0.14);
    }
  }
}
/* Fireflies in the night garden. */
function drawFireflies(m, tod, time) {
  const k = sstep(2.45, 2.9, tod); if (k <= 0) return;
  m.still().inkOf(INK.LAMP, 0);
  for (let i = 0; i < 28; i++) {
    const f = (v) => v - Math.floor(v), blink = Math.max(0, Math.sin(time * (0.7 + f(i * 0.37)) + i * 1.7)) * k;
    if (blink < 0.12) continue;
    m.row(0.02 + 0.3 * f(i * 0.754));
    m.dot(WORLD.D - 0.36 + f(i * 0.618) * 0.9 + 0.03 * Math.sin(time * 0.31 + i), 0.012 + 0.085 * f(i * 0.3819) + 0.012 * Math.sin(time * 0.47 + i * 2.1), 0.0007 + 0.0015 * blink, 6, 0, 0, 0, 0);
  }
}
