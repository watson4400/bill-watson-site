/* ------------------------------------------------------------------
   PROPS: the built things and waterside plants along the walk.
------------------------------------------------------------------ */

/* ---------- waterside ---------- */
function reeds(m, rnd, x, o) {
  const n = o.n || 7, h = o.h || 0.04;
  for (let i = 0; i < n; i++) {
    const hh = h * rnd.range(0.55, 1);
    blade(m, x + rnd.bell() * h * 0.16, 0, hh, rnd.bell() * 0.5 + (o.lean || 0), hh * 0.016, rnd(), 0.12);
    if (rnd() < (o.heads === undefined ? 0.35 : o.heads)) {              // a cattail: stem and soft head
      const sx = x + rnd.bell() * h * 0.12, sh = hh * rnd.range(0.95, 1.2), sl = rnd.bell() * 0.14, pts = [], w = [], s = [];
      for (let k = 0; k <= 5; k++) { const t = k / 5; pts.push([sx + sl * sh * t * t, sh * t]); w.push(sh * 0.0048 + 0.0002); s.push(Math.pow(t, 1.7) * sh * 0.12); }
      m.pivot(sx, 0, 0, rnd(), 0); m.ribbon(pts, w, s);
      m.ribbon([[sx + sl * sh * 0.58, sh * 0.76], [sx + sl * sh * 0.86, sh * 0.93]], sh * 0.021, [Math.pow(0.76, 1.7) * sh * 0.12, Math.pow(0.93, 1.7) * sh * 0.12]);
    }
  }
  m.fixed = false;
}
function lilyPad(m, X, row, r, turn) {
  const ring = [];
  for (let i = 0; i <= 12; i++) { const a = turn + 0.3 + (i / 12) * (TAU - 0.6); ring.push([X + Math.cos(a) * r, row + (Math.sin(a) * 0.5 + 0.5) * r * 0.6]); }
  for (let i = 0; i < 12; i++) { m.g(X, row + r * 0.3); m.g(ring[i][0], ring[i][1]); m.g(ring[i + 1][0], ring[i + 1][1]); }
}
function heron(m, x, s, face) {
  const X = (lx) => x + lx * s * face, Y = (ly) => ly * s;
  m.still().inkOf(INK.DEEP, 0.25);
  m.line(X(-0.002), Y(0.026), X(-0.003), Y(-0.002), 0.0007 * s); m.line(X(0.003), Y(0.026), X(0.0045), Y(-0.002), 0.0007 * s);
  m.inkOf(INK.BONE, 0);
  m.disc(X(0), Y(0.03), 0.0115 * s, 0.0062 * s, 12, -0.25 * face);
  m.tri(X(-0.008), Y(0.031), X(-0.019), Y(0.0235), X(-0.004), Y(0.0255));
  m.ribbon([[X(0.007), Y(0.032)], [X(0.0125), Y(0.04)], [X(0.0115), Y(0.049)], [X(0.0085), Y(0.056)], [X(0.011), Y(0.0625)]], [0.0022 * s, 0.0017 * s, 0.0014 * s, 0.0013 * s, 0.0013 * s]);
  m.disc(X(0.0125), Y(0.0638), 0.0026 * s, 0.0022 * s, 8, 0);
  m.tri(X(0.014), Y(0.0652), X(0.0265), Y(0.062), X(0.014), Y(0.0626));
}

/* ---------- the bridge ----------
   part: 'back' (deck, piles, far rail), 'front' (near rail, drawn over the walker), 'mirror' (its reflection). */
const bridgeY = (u, rise) => (Math.abs(u) < 1 ? rise * (1 - u * u) : 0);
function drawBridge(m, cx, half, rise, part) {
  const N = 44, X = (u) => cx + u * half, yT = (u) => bridgeY(clamp(u, -1, 1), rise), mirror = part === 'mirror', fog = mirror ? 0.3 : 0;
  m.plane(1).still(); if (mirror) { m.flip = true; m.kind = 2; m.param = 0.85; }
  const rail = (dx, dy, f) => {
    m.inkOf(INK.DEEP, fog + f);
    for (let k = 0; k <= 28; k++) {
      const u = -1 + (2 * k) / 28, major = k % 4 === 0, x = X(u) + dx, y = yT(u) + dy, w = major ? 0.0015 : 0.0008, h = major ? 0.0235 : 0.0165;
      m.rect(x - w, y, w * 2, h);
      if (major) { m.rect(x - 0.0026, y + h, 0.0052, 0.0016); m.disc(x, y + h + 0.0036, 0.002, 0.0026, 8, 0); }
    }
    const a = [], b = [], c = [], d = [];
    for (let i = 0; i <= N; i++) { const u = -1 + (2 * i) / N, x = X(u) + dx, y = yT(u) + dy; a.push(x, y + 0.0172); b.push(x, y + 0.0148); c.push(x, y + 0.0095); d.push(x, y + 0.0083); }
    m.strip(a, b); m.strip(c, d);
  };
  if (part !== 'front') {
    if (!mirror) rail(0.005, 0.0035, 0.32);
    m.inkOf(INK.DEEP, fog);
    for (const u of [-0.56, 0, 0.56]) {
      const h = yT(u);
      for (const dx of [-0.0065, 0.0065]) m.rect(X(u) + dx - 0.002, -0.004, 0.004, h + 0.002);
      m.rect(X(u) - 0.011, h * 0.46, 0.022, 0.0028);
      m.line(X(u) - 0.0065, h * 0.46, X(u) + 0.0065, 0.004, 0.0007); m.line(X(u) + 0.0065, h * 0.46, X(u) - 0.0065, 0.004, 0.0007);
    }
    const top = [], bot = [], beam = [], hi = [];
    for (let i = 0; i <= N; i++) { const u = -1.07 + (2.14 * i) / N, y = yT(u); top.push(X(u), y + 0.0006); hi.push(X(u), y + 0.002); bot.push(X(u), y - 0.0075); beam.push(X(u), y - 0.0125); }
    m.strip(top, bot);
    m.inkOf(INK.DEEP, fog + 0.2); m.strip(bot, beam);
    if (!mirror) { m.inkOf(INK.BONE, 0.1); m.strip(hi, top); }
  }
  if (part !== 'back') rail(0, 0, 0);
  m.flip = false; m.kind = 0; m.param = 0;
}

/* ---------- stone lantern ---------- */
function stoneLantern(m, x, s, lit) {
  m.still();
  const R = (cx, y, w, h) => m.rect(x + (cx - w / 2) * s, y * s, w * s, h * s);
  m.inkOf(INK.SAGE, 0.42); R(0, 0, 0.03, 0.005); R(0, 0.005, 0.009, 0.027);
  m.fan([x - 0.014 * s, 0.032 * s, x + 0.014 * s, 0.032 * s, x + 0.011 * s, 0.038 * s, x - 0.011 * s, 0.038 * s]);
  m.inkOf(INK.DEEP, 0.1); R(0, 0.038, 0.017, 0.015);
  m.inkOf(lit ? INK.LAMP : INK.SAGE, lit ? 0 : 0.6); R(0, 0.0405, 0.009, 0.01);
  m.inkOf(INK.SAGE, 0.42);
  m.fan([x - 0.021 * s, 0.0535 * s, x + 0.021 * s, 0.0535 * s, x + 0.017 * s, 0.0555 * s, x + 0.004 * s, 0.065 * s, x - 0.004 * s, 0.065 * s, x - 0.017 * s, 0.0555 * s]);
  m.tri(x - 0.021 * s, 0.0535 * s, x - 0.0245 * s, 0.0575 * s, x - 0.017 * s, 0.0555 * s); m.tri(x + 0.021 * s, 0.0535 * s, x + 0.0245 * s, 0.0575 * s, x + 0.017 * s, 0.0555 * s);
  m.disc(x, 0.0685 * s, 0.0032 * s, 0.004 * s, 8, 0);
  m.inkOf(INK.BONE, 0.45); m.line(x + 0.004 * s, 0.065 * s, x + 0.0205 * s, 0.0545 * s, 0.0006 * s);
}

/* ---------- the house ---------- */
function drawHouse(m, cx) {
  m.still();
  const R = (x, y, w, h) => m.rect(cx + x, y, w, h);
  /* stone base and step */
  m.inkOf(INK.SAGE, 0.4); R(-0.137, 0, 0.274, 0.011);
  m.inkOf(INK.BONE, 0.42); R(-0.137, 0.0098, 0.274, 0.0013);
  m.inkOf(INK.SAGE, 0.28); R(-0.03, 0, 0.06, 0.0052);
  /* walls */
  const yF = 0.016, yL = 0.083, posts = [-0.118, -0.045, 0.045, 0.118];
  m.inkOf(INK.DEEP, 0.1); R(-0.118, yF, 0.236, yL - yF);
  /* lit paper screens with their lattice */
  const screen = (x0, x1, dim, cols) => {
    m.inkOf(INK.LAMP, dim); R(x0, yF + 0.014, x1 - x0, yL - yF - 0.014);
    m.inkOf(INK.DEEP, 0.05);
    for (let i = 1; i < cols; i++) R(lerp(x0, x1, i / cols) - 0.0006, yF + 0.014, 0.0012, yL - yF - 0.014);
    for (let j = 1; j < 4; j++) R(x0, lerp(yF + 0.014, yL, j / 4) - 0.0006, x1 - x0, 0.0012);
  };
  screen(-0.0424, 0.0424, 0, 6);
  screen(0.0476, 0.1154, 0.2, 5);
  /* a round window in the left bay */
  const wx = cx - 0.0815, wy = 0.051, wr = 0.0185;
  m.inkOf(INK.LAMP, 0.06); m.disc(wx, wy, wr, wr, 28, 0);
  m.inkOf(INK.DEEP, 0.05);
  for (const t of [-0.38, 0.38]) { const c = Math.sqrt(1 - t * t) * wr; m.rect(wx + t * wr - 0.0006, wy - c, 0.0012, c * 2); m.rect(wx - c, wy + t * wr - 0.0006, c * 2, 0.0012); }
  /* frame */
  m.inkOf(INK.DEEP, 0);
  for (const p of posts) R(p - 0.0027, 0.011, 0.0054, yL - 0.011);
  R(-0.127, 0.011, 0.254, 0.0052); R(-0.127, yL - 0.002, 0.254, 0.0075);
  /* roof: gentle at the eaves, steep at the ridge, tips lifted */
  const tipX = 0.188, tipY = 0.094, ridgeX = 0.068, ridgeY = 0.152, top = [], bot = [], N = 48;
  const roofTop = (x) => { const ax = Math.abs(x); if (ax <= ridgeX) return ridgeY; const s = 1 - (ax - ridgeX) / (tipX - ridgeX); return tipY + (ridgeY - tipY) * Math.pow(s, 1.7) + 0.008 * Math.pow(1 - s, 5); };
  const roofBot = (x) => 0.0885 + 0.0085 * Math.pow(Math.abs(x) / tipX, 3.2);
  for (let i = 0; i <= N; i++) { const x = lerp(-tipX, tipX, i / N); top.push(cx + x, roofTop(x)); bot.push(cx + x, roofBot(x)); }
  m.inkOf(INK.DEEP, 0); m.strip(top, bot);
  m.inkOf(INK.DEEP, 0.3);                                               // tile lines running down the slopes
  for (let i = -12; i <= 12; i++) { if (i === 0) continue; const xr = (i / 12.5) * ridgeX * 1.2, xe = (i / 12.5) * tipX * 0.95; m.line(cx + xr, roofTop(xr) - 0.003, cx + xe, roofBot(xe) + 0.0025, 0.00045); }
  m.inkOf(INK.DEEP, 0); R(-0.074, ridgeY - 0.001, 0.148, 0.0075);
  m.tri(cx - 0.074, ridgeY + 0.0065, cx - 0.087, ridgeY + 0.0135, cx - 0.066, ridgeY + 0.0065); m.tri(cx + 0.074, ridgeY + 0.0065, cx + 0.087, ridgeY + 0.0135, cx + 0.066, ridgeY + 0.0065);
  /* moonlight on the right-hand slope and the ridge */
  m.inkOf(INK.BONE, 0.3);
  const lt = [], lb = [];
  for (let i = 0; i <= 20; i++) { const x = lerp(ridgeX * 0.9, tipX, i / 20); lt.push(cx + x, roofTop(x)); lb.push(cx + x, roofTop(x) - 0.0019); }
  m.strip(lt, lb); R(-0.074, ridgeY + 0.0052, 0.148, 0.0013);
}

/* ---------- bamboo ---------- */
function bamboo(m, rnd, x, h, o) {
  o = o || {};
  const w = o.w || h * 0.011, lean = rnd.bell() * 0.07 + (o.lean || 0), ph = rnd(), stiff = 0.045;
  const P = (t) => [x + lean * h * t * t, h * t], S = (t) => Math.pow(t, 2) * h * stiff;
  m.pivot(x, 0, 0, ph, 0);
  const joints = Math.max(5, Math.round(h / 0.035));
  for (let j = 0; j < joints; j++) {                                    // a stalk is a stack of short canes with a hair of sky between
    const t0 = j / joints, t1 = (j + 1) / joints - 0.012 / (h / 0.3);
    const a = P(t0), b = P(t1), wk = w * (1 - 0.45 * t0);
    m.ribbon([a, b], [wk, wk * 0.94], [S(t0), S(t1)]);
  }
  if (o.bare) { m.fixed = false; return; }
  for (let j = Math.floor(joints * 0.42); j < joints; j++) {            // leaves hang from the upper joints
    const t = (j + rnd()) / joints, p = P(t), side = rnd() < 0.5 ? -1 : 1, n = 3 + ((rnd() * 4) | 0), tw = [[p[0], p[1]], [p[0] + side * h * 0.045, p[1] + h * 0.012], [p[0] + side * h * 0.085, p[1] - h * 0.004]];
    m.pivot(x, 0, 0, ph, 0); m.ribbon(tw, [w * 0.2, w * 0.14, w * 0.06], [S(t), S(t) * 1.15, S(t) * 1.3]);
    for (let k = 0; k < n; k++) {
      const q = tw[1 + (k % 2)], ang = (side > 0 ? 0 : Math.PI) + side * (-0.5 - rnd() * 0.9) + rnd.bell() * 0.3;
      m.kite(q[0] + rnd.bell() * h * 0.01, q[1] + rnd.bell() * h * 0.006, h * rnd.range(0.022, 0.04), h * 0.0042, ang, S(t) * 1.25, rnd(), 0.7);
    }
  }
  m.fixed = false;
}

/* ---------- pampas grass: a clump of arching leaves and feathered plumes ---------- */
function pampas(m, rnd, x, h, plumeInk, plumeFog) {
  m.still().inkOf(INK.DEEP, 0.02);
  for (let k = 0; k < 10; k++) blade(m, x + rnd.bell() * h * 0.06, 0, h * rnd.range(0.35, 0.72), rnd.bell() * 1.7, h * 0.011, rnd(), 0.16);
  const stems = 3 + ((rnd() * 4) | 0);
  for (let j = 0; j < stems; j++) {
    const sx = x + rnd.bell() * h * 0.05, sh = h * rnd.range(0.78, 1.12), lean = rnd.bell() * 0.4 + 0.1, ph = rnd(), stiff = 0.15;
    const P = (t) => [sx + lean * sh * Math.pow(t, 1.8), sh * (t - 0.1 * Math.abs(lean) * t * t)], S = (t) => Math.pow(t, 1.8) * sh * stiff;
    const pts = [], w = [], sw = [];
    for (let i = 0; i <= 6; i++) { const t = (i / 6) * 0.9; pts.push(P(t)); w.push(sh * 0.005 * (1 - t * 0.6) + 0.00015); sw.push(S(t)); }
    m.pivot(sx, 0, 0, ph, 0); m.inkOf(INK.DEEP, 0.05); m.ribbon(pts, w, sw);
    m.inkOf(plumeInk, plumeFog);
    for (let i = 0; i < 34; i++) {
      const u = i / 34, t = 0.6 + u * 0.4, p = P(t), q = P(t + 0.02), dir = Math.atan2(q[1] - p[1], q[0] - p[0]), side = i % 2 ? 1 : -1, wd = Math.pow(Math.sin(Math.min(1, u * 1.15) * Math.PI), 0.7) * 0.9 + 0.2;
      m.kite(p[0], p[1], sh * 0.075 * wd, sh * 0.014 * wd, dir + side * (0.28 + rnd() * 0.3), S(t), rnd(), 0.3);
    }
  }
  m.fixed = false;
}
function groundDisc(m, X, row, r) {
  const ring = [];
  for (let i = 0; i <= 14; i++) { const a = (i / 14) * TAU; ring.push([X + Math.cos(a) * r, row + (Math.sin(a) * 0.5 + 0.5) * r * 0.55]); }
  for (let i = 0; i < 14; i++) { m.g(X, row + r * 0.27); m.g(ring[i][0], ring[i][1]); m.g(ring[i + 1][0], ring[i + 1][1]); }
}
function lotus(m, x, s) {
  for (let i = 0; i < 7; i++) { const a = Math.PI * (0.12 + 0.76 * (i / 6)); m.kite(x + Math.cos(a) * 0.004 * s, 0.003 * s + Math.sin(a) * 0.004 * s, 0.008 * s, 0.0032 * s, a, 0, 0, 0); }
}

/* ---------- small boat, moored ---------- */
function boat(m, x, s, mirror) {
  m.still(); if (mirror) { m.flip = true; m.kind = 2; m.param = 0.8; }
  m.inkOf(INK.DEEP, mirror ? 0.3 : 0);
  const top = [], bot = [];
  for (let i = 0; i <= 16; i++) { const u = (i / 16) * 2 - 1, lift = 0.012 * Math.pow(Math.abs(u), 3.2); top.push(x + u * 0.05 * s, (0.0085 + lift) * s); bot.push(x + u * 0.043 * s, (0.0005 + lift * 0.55) * s); }
  m.strip(top, bot);
  m.line(x + 0.018 * s, 0.006 * s, x + 0.03 * s, 0.062 * s, 0.0008 * s);
  m.flip = false; m.kind = 0; m.param = 0;
}
