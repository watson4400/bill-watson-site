/* ------------------------------------------------------------------
   ART: the drawing functions. Each one writes flat shapes into a Mesh.
   Coordinates: x along the path, y up from the ground, 1.0 = one screen height.
------------------------------------------------------------------ */
const INK = { SKY: 0, DEEP: 1, SHADE: 2, BONE: 3, SAGE: 4, ACCENT: 5, WATER: 6, GLOW: 7, LAMP: 8, STAR: 9, SUN: 10, MOON: 11, MIST: 12 };
const INK_COUNT = 13;

/* ---------- trees ----------
   A tree is designed, then grown. The trunk and main limbs are drawn by hand
   as control points; the fine branching grows towards "pads" of attraction
   points (space colonisation), so every tree keeps its gesture but no two
   twigs repeat. Growth uses only + - * / sqrt so it is identical everywhere. */
function growTree(spec, seed) {
  const rnd = rng(seed), S = spec.scale || 1, step = spec.step || 0.0055;
  const X = [], Y = [], P = [], R = [];
  const add = (x, y, p, r) => { X.push(x); Y.push(y); P.push(p); R.push(r); return X.length - 1; };
  const chains = [];

  let last = -1; const trunk = [];
  for (const q of spline(spec.trunk, step / S)) { last = add(q[0] * S, q[1] * S, last, q[2] * S); trunk.push(last); }
  chains.push(trunk);

  for (const limb of spec.limbs || []) {
    const n = limb.pts.length;
    const lp = spline(limb.pts.map((q, i) => [q[0], q[1], lerp(limb.r0, limb.r1, Math.sqrt(i / (n - 1)))]), step / S);
    let best = 0, bd = 1e9;
    for (let i = 0; i < X.length; i++) { const dx = X[i] - lp[0][0] * S, dy = Y[i] - lp[0][1] * S, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = i; } }
    let prev = best; const chain = [best];
    for (let k = 1; k < lp.length; k++) { prev = add(lp[k][0] * S, lp[k][1] * S, prev, lp[k][2] * S); chain.push(prev); }
    chains.push(chain);
  }

  /* Each pad is a handful of lobes, so its outline is lumpy rather than an ellipse. */
  const pts = [];
  (spec.pads || []).forEach((pad, pi) => {
    const K = pad.lobes || Math.max(3, Math.round(pad.n / 34)), lobes = [];
    for (let k = 0; k < K; k++) {
      let u, v; do { u = rnd() * 2 - 1; v = rnd() * 2 - 1; } while (u * u + v * v > 1);
      lobes.push([u * 0.86, (v < 0 ? v * (spec.flat === undefined ? 0.6 : spec.flat) : v) * 0.86, rnd.range(0.26, 0.52)]);
    }
    for (let made = 0; made < pad.n; made++) {
      const lb = lobes[(rnd() * K) | 0], du = rnd.bell(), dv = rnd.bell() * 0.85;
      const u = lb[0] + du * lb[2], v = lb[1] + dv * lb[2];
      pts.push({ x: (pad.x + u * pad.rx) * S, y: (pad.y + v * pad.ry) * S, u, v, lu: du, lv: dv, pad: pi, dead: false });
    }
  });

  const di = (spec.reach || 0.07) * S, dk = (spec.kill || 0.011) * S, cell = di, maxNodes = spec.maxNodes || 7000;
  const grid = new Map();
  const put = (i) => { const k = (Math.floor(X[i] / cell) + 4096) * 8192 + (Math.floor(Y[i] / cell) + 4096); const g = grid.get(k); if (g) g.push(i); else grid.set(k, [i]); };
  for (let i = 0; i < X.length; i++) put(i);
  for (let iter = 0; iter < (spec.iters || 150) && X.length < maxNodes; iter++) {
    const pull = new Map(); let any = false;
    for (const q of pts) {
      if (q.dead) continue;
      const ci = Math.floor(q.x / cell), cj = Math.floor(q.y / cell);
      let best = -1, bd = di * di;
      for (let gx = ci - 1; gx <= ci + 1; gx++) for (let gy = cj - 1; gy <= cj + 1; gy++) {
        const g = grid.get((gx + 4096) * 8192 + (gy + 4096)); if (!g) continue;
        for (let k = 0; k < g.length; k++) { const i = g[k], dx = q.x - X[i], dy = q.y - Y[i], d2 = dx * dx + dy * dy; if (d2 < bd) { bd = d2; best = i; } }
      }
      if (best < 0) continue;
      if (bd < dk * dk) { q.dead = true; continue; }
      const d = Math.sqrt(bd); let e = pull.get(best); if (!e) { e = [0, 0]; pull.set(best, e); }
      e[0] += (q.x - X[best]) / d; e[1] += (q.y - Y[best]) / d; any = true;
    }
    if (!any) break;
    for (const [i, e] of pull) {
      const dx = e[0] + (rnd() - 0.5) * 0.6, dy = e[1] + (rnd() - 0.5) * 0.6 + (spec.lift || 0);
      const l = Math.sqrt(dx * dx + dy * dy); if (l < 1e-6) continue;
      put(add(X[i] + (dx / l) * step, Y[i] + (dy / l) * step, i, 0));
      if (X.length >= maxNodes) break;
    }
  }

  /* Thickness: every branch carries the sum of what it feeds (pipe model). */
  const n = X.length, acc = new Float64Array(n), main = new Int32Array(n).fill(-1), best = new Float64Array(n);
  const tip = (spec.tip || 0.0008) * S, ex = 2.35;
  for (let i = n - 1; i >= 0; i--) {
    let r = acc[i] > 0 ? Math.pow(acc[i], 1 / ex) : tip;
    if (R[i] > r) r = R[i];
    R[i] = r;
    if (P[i] >= 0) acc[P[i]] += Math.pow(r, ex);
  }
  for (let i = 1; i < n; i++) { const p = P[i]; if (p >= 0 && R[i] > best[p]) { best[p] = R[i]; main[p] = i; } }
  let H = 0; for (let i = 0; i < n; i++) if (Y[i] > H) H = Y[i];
  const flex = (y, r) => (Math.pow(clamp(y / H, 0, 1), 1.7) * 0.75 + (1 - clamp(r / (0.004 * S), 0, 1)) * 0.25) * (spec.sway || 0.011) * S;
  const sway = new Float64Array(n);
  for (let i = 0; i < n; i++) sway[i] = flex(Y[i], R[i]);
  return { X, Y, P, R, main, sway, chains, pts, pads: spec.pads || [], scale: S, H, flex };
}

function drawWood(m, T, X0, seed, o) {
  o = o || {};
  const { X, P, R, main, sway, chains } = T, n = X.length, rnd = rng(seed), y0 = o.y0 || 0;
  const Y = y0 ? T.Y.map((v) => v + y0) : T.Y;
  const tx = new Float64Array(n), ty = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const p = P[i], c = main[i]; let dx = 0, dy = 0;
    if (p >= 0) { const l = dist(X[p], Y[p], X[i], Y[i]) || 1; dx += (X[i] - X[p]) / l; dy += (Y[i] - Y[p]) / l; }
    if (c >= 0) { const l = dist(X[i], Y[i], X[c], Y[c]) || 1; dx += (X[c] - X[i]) / l; dy += (Y[c] - Y[i]) / l; }
    const l = Math.sqrt(dx * dx + dy * dy) || 1; tx[i] = dx / l; ty[i] = dy / l;
  }
  m.still().inkOf(o.ink === undefined ? INK.DEEP : o.ink, o.fog || 0);
  for (let i = 1; i < n; i++) {
    const p = P[i]; if (p < 0) continue;
    let ar, anx, any;
    if (main[p] === i) { ar = R[p]; anx = -ty[p]; any = tx[p]; }
    else { const l = dist(X[p], Y[p], X[i], Y[i]) || 1; ar = Math.min(R[p], R[i] * 1.25); anx = -(Y[i] - Y[p]) / l; any = (X[i] - X[p]) / l; }
    const br = R[i], bnx = -ty[i], bny = tx[i];
    m.quad(X0 + X[p] + anx * ar, Y[p] + any * ar, X0 + X[p] - anx * ar, Y[p] - any * ar,
      X0 + X[i] - bnx * br, Y[i] - bny * br, X0 + X[i] + bnx * br, Y[i] + bny * br, sway[p], sway[p], sway[i], sway[i]);
  }
  if (o.plain) return;

  /* Bark: grain lines that wind round the trunk, and a pale edge on the sunny side. */
  const S = T.scale, lx = -0.5, ly = 0.86;
  for (const chain of chains) {
    const K = 5; let s = 0; const len = [0];
    for (let k = 1; k < chain.length; k++) { s += dist(X[chain[k - 1]], Y[chain[k - 1]], X[chain[k]], Y[chain[k]]); len.push(s); }
    for (let line = 0; line < K; line++) {
      const th0 = (line / K) * TAU + rnd() * 1.2, twist = (rnd.range(38, 70)) / S, cut = rnd() * 40;
      let run = [], w = [], sw = [];
      const flush = () => { if (run.length > 2) { m.inkOf(INK.SHADE, 0.1); m.ribbon(run, w, sw); } run = []; w = []; sw = []; };
      for (let k = 0; k < chain.length; k++) {
        const i = chain[k], r = R[i];
        if (r < 0.0032 * S) { flush(); continue; }
        const th = th0 + twist * len[k], vis = Math.cos(th);
        const on = noise1(len[k] * 26 / S + cut, 7 + line) > 0.34;
        if (vis < 0.12 || !on) { flush(); continue; }
        const lat = r * 0.9 * Math.sin(th);
        run.push([X0 + X[i] - ty[i] * lat, Y[i] + tx[i] * lat]); w.push(Math.max(0.00045 * S, r * 0.085 * vis)); sw.push(sway[i]);
      }
      flush();
    }
    let run = [], w = [], sw = [];
    const flush = () => { if (run.length > 2) { m.inkOf(INK.SAGE, 0.18); m.ribbon(run, w, sw); } run = []; w = []; sw = []; };
    for (let k = 0; k < chain.length; k++) {
      const i = chain[k], r = R[i];
      const facing = -ty[i] * lx + tx[i] * ly, side = facing >= 0 ? 1 : -1, amt = Math.abs(facing);
      if (r < 0.0026 * S || amt < 0.25 || noise1(len[k] * 15 / S, 91) < 0.42) { flush(); continue; }
      const lat = side * r * 0.74;
      run.push([X0 + X[i] - ty[i] * lat, Y[i] + tx[i] * lat]); w.push(r * 0.17 * amt); sw.push(sway[i]);
    }
    flush();
  }
  /* Roots that reach along the ground. */
  if (o.roots !== false) {
    m.inkOf(INK.DEEP, 0);
    const r0 = R[0];
    for (const dir of [-1, 1, -1, 1]) {
      const reach = rnd.range(0.035, 0.075) * S * (dir < 0 ? 1 : 1.15), h0 = rnd.range(0.008, 0.02) * S;
      const c = spline([[X0 + X[0] + dir * r0 * 0.5, y0 + h0 + 0.004 * S], [X0 + X[0] + dir * (r0 + reach * 0.35), y0 + h0 * 0.35], [X0 + X[0] + dir * (r0 + reach), y0 - 0.0015]], 0.004 * S);
      m.ribbon(c, c.map((q, k) => r0 * 0.42 * Math.pow(1 - k / (c.length - 1), 1.3) + 0.0005 * S));
    }
  }
}

/* Foliage: thousands of small leaves and blossom tufts in three flat tones.
   Tone comes from where a leaf sits in its pad and its lobe: bright on top and to the left. */
function drawLeaves(m, T, X0, seed, o) {
  const rnd = rng(seed), S = T.scale, leaves = [];
  const per = o.perPoint || 7, spread = (o.spread || 0.012) * S, cut = o.cut || [0.06, -0.26], y0 = o.y0 || 0;
  const lw = o.light || [0.42, 0.3, -0.26, -0.12], fleck = o.fleck === undefined ? 0.45 : o.fleck;
  for (const q of T.pts) {
    const pad = T.pads[q.pad];
    for (let k = 0; k < per; k++) {
      const far = rnd() < 0.09 ? 2.3 : 1;
      const dx = rnd.bell() * spread * far, dy = rnd.bell() * spread * 0.75 * far - (far > 1 ? spread * 0.5 : 0);
      const u = q.u + dx / (pad.rx * S), v = q.v + dy / (pad.ry * S);
      const L = lw[0] * v + lw[1] * q.lv + lw[2] * u + lw[3] * q.lu + rnd.bell() * 0.3 + (pad.lift || 0);
      const tone = L > cut[0] ? 2 : L > cut[1] ? 1 : 0;
      const ang = o.needle ? Math.PI / 2 + rnd.bell() * 1.15 : Math.atan2(q.lv * 0.8 + dy / spread * 0.6 - 0.25, q.lu + dx / spread * 0.6) + rnd.bell() * 1.1;
      leaves.push([q.x + dx, q.y + dy, tone, rnd(), rnd(), rnd(), ang]);
      /* flecks of mid tone lying over the bright mass keep it from reading as a flat blob */
      if (tone === 2 && noise2((q.x + dx) * 95 / S, (q.y + dy) * 95 / S, 77) > 0.6 && rnd() < fleck) leaves.push([q.x + dx, q.y + dy, 3, rnd(), rnd(), rnd() * 0.6, ang]);
    }
  }
  for (let i = 0; i < T.X.length; i++) {
    if (T.R[i] > 0.0013 * S || (T.main[i] >= 0 && rnd() < 0.6)) continue;
    for (let k = 0; k < (o.perTwig || 2); k++) leaves.push([T.X[i] + rnd.bell() * spread * 0.7, T.Y[i] + rnd.bell() * spread * 0.6, rnd() < 0.5 ? 2 : 1, rnd(), rnd(), rnd(), rnd() * TAU]);
  }
  leaves.sort((a, b) => a[2] - b[2]);
  const tones = o.tones || [[INK.DEEP, 0.42], [INK.SAGE, 0.06], [INK.BONE, 0], [INK.SAGE, 0.02]];
  const size = (o.size || 1) * S, count = [0, 0, 0, 0];
  for (const lf of leaves) {
    const tone = tones[lf[2]], sw = T.flex(lf[1], 0), ph = lf[3];
    count[lf[2]]++;
    m.inkOf(tone[0], tone[1] + (lf[2] === 1 && lf[4] < 0.4 ? 0.2 : 0));
    if (o.needle) m.kite(X0 + lf[0], y0 + lf[1], lerp(0.0055, 0.0095, lf[5]) * size, lerp(0.001, 0.0015, lf[4]) * size, lf[6], sw, ph, 0.5);
    else if (lf[2] === 2 && lf[4] < (o.blossom === undefined ? 0.4 : o.blossom)) m.dot(X0 + lf[0], y0 + lf[1], lerp(0.0022, 0.004, lf[5]) * size, 6, lf[3] * TAU, sw, ph, 0.9);
    else m.kite(X0 + lf[0], y0 + lf[1], lerp(0.0036, 0.0062, lf[5]) * size, lerp(0.0017, 0.0027, lf[4]) * size, lf[6], sw, ph, 1);
  }
  return count;
}

/* ---------- grasses ---------- */
function blade(m, x, y0, h, lean, hw, phase, stiff) {
  const pts = [], w = [], s = [], segs = h > 0.03 ? 7 : 4, droop = 0.2 + 0.3 * Math.abs(lean);
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    pts.push([x + lean * h * Math.pow(t, 1.6), y0 + h * (t - droop * Math.abs(lean) * t * t * 0.6)]);
    w.push(hw * Math.pow(1 - t, 0.7) * (0.55 + 0.9 * Math.sin(Math.min(1, t * 3.5) * Math.PI / 2) * 0.5) + 0.00016);
    s.push(Math.pow(t, 1.7) * h * (stiff || 0.16));
  }
  m.pivot(x, y0, 0, phase, 0);
  m.ribbon(pts, w, s);
}
function tuft(m, rnd, x, o) {
  const n = o.n || 9, h = o.h || 0.02, spread = o.spread === undefined ? h * 0.22 : o.spread;
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) - 0.5 : 0;
    blade(m, x + t * spread + rnd.bell() * spread * 0.25, o.y || 0, h * rnd.range(0.35, 1), t * 2.1 + rnd.bell() * 0.7 + (o.lean || 0), (o.w || h * 0.03) * rnd.range(0.6, 1.25), rnd(), o.stiff);
  }
}

/* ---------- land ---------- */
function ridge(m, o) {
  const top = [], bot = [], hs = [];
  for (let x = o.x0; x <= o.x1 + 1e-9; x += o.dx) { const h = o.h(x); top.push(x, h); bot.push(x, o.base); hs.push(h); }
  m.layer(o.par).still().inkOf(o.ink, o.fog); m.strip(top, bot);
  if (o.lit === undefined) return;
  /* Sunlit crests: a band under every slope that climbs to the right. */
  const lt = [], lb = [], n = hs.length;
  for (let i = 0; i < n; i++) {
    const x = o.x0 + i * o.dx, slope = (hs[Math.min(n - 1, i + 2)] - hs[Math.max(0, i - 2)]) / (4 * o.dx);
    const face = clamp(slope * (o.litSide || 1) * (o.litK || 1.6), 0, 1), up = sstep(o.litFrom || 0.02, o.litTo || 0.09, hs[i]);
    const th = (o.litDepth || 0.03) * face * up * (0.45 + 1.1 * noise1(x * (o.litFreq || 60), o.seed || 3));
    lt.push(x, hs[i]); lb.push(x - th * 0.35 * (o.litSide || 1), hs[i] - th);
  }
  m.inkOf(o.lit, o.litFog || 0); m.strip(lt, lb);
}
/* A drifting bar of mist: flat, with rounded ends. */
function kasumi(m, x, y, len, th, phase) {
  m.pivot(x + len / 2, y, 0.012, phase, 0);                 // mist drifts a little with the wind
  m.rect(x, y - th / 2, len, th);
  for (const side of [0, 1]) {
    const cx = x + side * len, pts = [];
    for (let i = 0; i <= 10; i++) { const a = (side ? -1 : 1) * (Math.PI / 2) + (i / 10) * Math.PI; pts.push(cx + Math.cos(a) * th / 2 * (side ? 1 : 1), y + Math.sin(a) * th / 2); }
    m.fan([cx, y].concat(pts));
  }
  m.fixed = false;
}
function rock(m, rnd, x, w, h, o) {
  o = o || {};
  const n = 7, pts = [], top = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = Math.PI * (1 - t);
    const r = 1 - 0.22 * rnd();
    pts.push(x + Math.cos(a) * w * r, Math.max(0, Math.sin(a)) * h * r * (i === 0 || i === n ? 0 : 1) - (i === 0 || i === n ? 0.002 : 0));
  }
  m.still().inkOf(o.ink === undefined ? INK.DEEP : o.ink, o.fog || 0); m.fan(pts);
  /* lit facet on the upper left */
  const f = [];
  for (let i = 1; i <= 3; i++) f.push(pts[i * 2], pts[i * 2 + 1]);
  f.push(lerp(pts[6], x, 0.55), lerp(pts[7], 0, 0.5), lerp(pts[2], x, 0.5), lerp(pts[3], 0, 0.25));
  m.inkOf(o.lit === undefined ? INK.SAGE : o.lit, o.litFog === undefined ? 0.3 : o.litFog); m.fan(f);
}
