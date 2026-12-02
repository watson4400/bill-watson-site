/* ------------------------------------------------------------------
   CORE: numbers, seeded randomness, colour, and the mesh every drawing
   function writes into. Nothing here knows about the scenes.
------------------------------------------------------------------ */
const TAU = Math.PI * 2;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const dist = (ax, ay, bx, by) => Math.sqrt((bx - ax) * (bx - ax) + (by - ay) * (by - ay));

/* Seeded generator: the same seed draws the same print on every device. */
function rng(seed) {
  let a = seed | 0;
  const r = () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.bell = () => (r() + r() + r()) / 1.5 - 1;            // roughly -1..1, centre weighted
  r.pick = (list) => list[(r() * list.length) | 0];
  return r;
}

function hash2(x, y, s) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 1442695041);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noise1(x, s) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(hash2(i, 0, s), hash2(i + 1, 0, s), u);
}
function noise2(x, y, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  return lerp(lerp(hash2(xi, yi, s), hash2(xi + 1, yi, s), u), lerp(hash2(xi, yi + 1, s), hash2(xi + 1, yi + 1, s), u), v);
}
function fbm1(x, s, oct) {
  let a = 0.5, f = 1, v = 0;
  for (let o = 0; o < (oct || 4); o++) { v += a * noise1(x * f, s + o * 17); a *= 0.5; f *= 2.03; }
  return v;
}

/* Colour: inks are mixed in OKLab so the day fades into night without going muddy. */
const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
function rgbToLab(c) {
  const r = toLin(c[0]), g = toLin(c[1]), b = toLin(c[2]);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
}
function labToRgb(c) {
  const l = Math.pow(c[0] + 0.3963377774 * c[1] + 0.2158037573 * c[2], 3);
  const m = Math.pow(c[0] - 0.1055613458 * c[1] - 0.0638541728 * c[2], 3);
  const s = Math.pow(c[0] - 0.0894841775 * c[1] - 1.2914855480 * c[2], 3);
  return [
    clamp(toSrgb(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), 0, 1),
    clamp(toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), 0, 1),
    clamp(toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s), 0, 1),
  ];
}
const rgbToCss = (c) => 'rgb(' + Math.round(c[0] * 255) + ' ' + Math.round(c[1] * 255) + ' ' + Math.round(c[2] * 255) + ')';

/* ------------------------------------------------------------------
   MESH
   Every shape in the print is flat triangles. One vertex is 13 floats:
     x y | parallax ink sway phase | centreX centreY flutter fog | gx gy kind
   parallax  how fast the vertex follows the camera (0 sky, 1 the path, >1 foreground)
   sway      how far the wind pushes it; flutter spins it round its centre
   fog       how far its ink sinks into the sky colour (distance)
   kind      0 flat ink, 1 dappled shade, 2 reflection, 3 ripple glint
------------------------------------------------------------------ */
const STRIDE = 13;
const GROUND_DEPTH = 0.17;                       // screen drop per unit of extra parallax
const rowPar = (row) => 1 + row / GROUND_DEPTH;  // parallax of a point on the ground, `row` below the path
const rowV = (row) => GROUND_DEPTH * Math.log(1 + row / GROUND_DEPTH) / 0.42;

class Mesh {
  constructor(cap) {
    this.a = new Float32Array((cap || 150000) * STRIDE);
    this.n = 0;
    this.batches = [];
    this.reset();
  }
  reset() {
    this.par = 1; this.baked = false; this.ink = 0; this.fog = 0; this.kind = 0; this.param = 0;
    this.sway = 0; this.phase = 0; this.flut = 0; this.fixed = false; this.cx = 0; this.cy = 0; this.gx = 0; this.gy = 0;
    this.flip = false;                                  // mirror below the waterline (reflections)
    this.ox = 0; this.oy = 0; this.os = 1;              // local origin and scale, see at()
    return this;
  }
  /* layer(par): coordinates are used as written, the layer just trails the camera. */
  layer(par) { this.par = par; this.baked = false; return this; }
  /* plane(par): coordinates are written as if on the path, then scaled and dropped for depth. */
  plane(par) { this.par = par; this.baked = true; return this; }
  row(row) { return this.plane(rowPar(row)); }
  /* Draw what follows as if (0,0) were (ox,oy), scaled by s. */
  at(ox, oy, s) { this.ox = ox || 0; this.oy = oy || 0; this.os = s || 1; return this; }
  inkOf(ink, fog) { this.ink = ink; this.fog = fog || 0; return this; }
  still() { this.sway = 0; this.flut = 0; this.fixed = false; this.kind = 0; this.param = 0; return this; }
  pivot(cx, cy, sway, phase, flut) { this.fixed = true; this.cx = cx; this.cy = cy; this.sway = sway || 0; this.phase = phase || 0; this.flut = flut || 0; return this; }

  begin(name, fx) { this.batches.push({ name, fx: !!fx, start: this.n, count: 0 }); return this; }
  end() {
    const b = this.batches[this.batches.length - 1], a = this.a; b.count = this.n - b.start;
    /* Cut the batch into chunks and note where the camera must be for each to be on screen,
       so the printer can skip the scenes it is not looking at. [start, count, lo, hi, minPar] */
    b.chunks = [];
    for (let s = b.start; s < this.n; s += 2400) {
      const e = Math.min(this.n, s + 2400); let lo = Infinity, hi = -Infinity, mp = Infinity;
      for (let i = s; i < e; i++) {
        const par = a[i * STRIDE + 2]; if (par < 0.02) { lo = -Infinity; hi = Infinity; mp = 1; break; }
        const v = a[i * STRIDE] / par; if (v < lo) lo = v; if (v > hi) hi = v; if (par < mp) mp = par;
      }
      b.chunks.push([s, e - s, lo, hi, mp]);
    }
    return this;
  }

  p(x, y, sway) {
    if ((this.n + 1) * STRIDE > this.a.length) { const b = new Float32Array(this.a.length * 2); b.set(this.a); this.a = b; }
    const a = this.a, o = this.n * STRIDE, par = this.par;
    const os = this.os;
    x = this.ox + x * os; y = this.oy + y * os;
    let cx = this.fixed ? this.ox + this.cx * os : x, cy = this.fixed ? this.oy + this.cy * os : y;
    let sw = (sway === undefined ? this.sway : sway) * os;
    if (this.flip) { y = -y; cy = -cy; this.gx = x; this.gy = -y; }
    if (this.baked) { const dy = par > 1 ? -(par - 1) * GROUND_DEPTH : 0; x *= par; y = y * par + dy; cx *= par; cy = cy * par + dy; sw *= par; }
    a[o] = x; a[o + 1] = y; a[o + 2] = par; a[o + 3] = this.ink; a[o + 4] = sw; a[o + 5] = this.phase;
    a[o + 6] = cx; a[o + 7] = cy; a[o + 8] = this.kind > 0 ? this.param : this.flut; a[o + 9] = this.fog;
    a[o + 10] = this.gx; a[o + 11] = this.gy; a[o + 12] = this.kind;
    this.n++;
  }
  /* A point lying on the ground: X along the path, `row` towards the viewer. */
  g(X, row) {
    const par = rowPar(row), keepPar = this.par, keepBaked = this.baked;
    this.par = par; this.baked = false; this.gx = X; this.gy = rowV(row);
    this.p(X * par, -row, 0);
    this.par = keepPar; this.baked = keepBaked;
  }
  tri(x1, y1, x2, y2, x3, y3, s1, s2, s3) { this.p(x1, y1, s1); this.p(x2, y2, s2); this.p(x3, y3, s3); }
  quad(x1, y1, x2, y2, x3, y3, x4, y4, s1, s2, s3, s4) {
    this.p(x1, y1, s1); this.p(x2, y2, s2); this.p(x3, y3, s3);
    this.p(x1, y1, s1); this.p(x3, y3, s3); this.p(x4, y4, s4);
  }
  rect(x, y, w, h) { this.quad(x, y, x + w, y, x + w, y + h, x, y + h); }
  /* Convex outline, flat list [x0,y0,x1,y1,...]. */
  fan(pts) { for (let i = 2; i < pts.length - 2; i += 2) this.tri(pts[0], pts[1], pts[i], pts[i + 1], pts[i + 2], pts[i + 3]); }
  disc(cx, cy, rx, ry, n, rot) {
    const pts = []; const c = Math.cos(rot || 0), s = Math.sin(rot || 0);
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU, x = Math.cos(a) * rx, y = Math.sin(a) * ry; pts.push(cx + x * c - y * s, cy + x * s + y * c); }
    this.fan(pts);
  }
  /* Band between two outlines with the same number of points. */
  strip(top, bot, swTop, swBot) {
    for (let i = 0; i < top.length - 2; i += 2) {
      const j = i >> 1;
      this.quad(bot[i], bot[i + 1], bot[i + 2], bot[i + 3], top[i + 2], top[i + 3], top[i], top[i + 1],
        swBot ? swBot[j] : undefined, swBot ? swBot[j + 1] : undefined, swTop ? swTop[j + 1] : undefined, swTop ? swTop[j] : undefined);
    }
  }
  /* A stroke of changing width along a polyline. pts [[x,y],...], half-widths w[], optional sway s[]. */
  ribbon(pts, w, s) {
    const n = pts.length; if (n < 2) return;
    let lx = 0, ly = 0, rx = 0, ry = 0;
    for (let i = 0; i < n; i++) {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.sqrt(tx * tx + ty * ty) || 1; tx /= l; ty /= l;
      const hw = typeof w === 'number' ? w : w[i];
      const nlx = pts[i][0] - ty * hw, nly = pts[i][1] + tx * hw, nrx = pts[i][0] + ty * hw, nry = pts[i][1] - tx * hw;
      if (i > 0) { const s0 = s ? s[i - 1] : undefined, s1 = s ? s[i] : undefined; this.quad(lx, ly, rx, ry, nrx, nry, nlx, nly, s0, s0, s1, s1); }
      lx = nlx; ly = nly; rx = nrx; ry = nry;
    }
  }
  line(x1, y1, x2, y2, hw) { this.ribbon([[x1, y1], [x2, y2]], hw); }
  /* A leaf or petal: a small kite that flutters round its own centre. */
  kite(x, y, len, wid, ang, sway, phase, flut) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const keep = this.fixed, kcx = this.cx, kcy = this.cy, ks = this.sway, kp = this.phase, kf = this.flut;
    this.pivot(x, y, sway, phase, flut);
    const tx = x + c * len, ty = y + s * len, bx = x - c * len * 0.62, by = y - s * len * 0.62;
    const mx = x + c * len * 0.12, my = y + s * len * 0.12;
    this.quad(bx, by, mx + s * wid, my - c * wid, tx, ty, mx - s * wid, my + c * wid);
    this.fixed = keep; this.cx = kcx; this.cy = kcy; this.sway = ks; this.phase = kp; this.flut = kf;
  }
  /* A blossom tuft: a soft many-sided dot. */
  dot(x, y, r, n, ang, sway, phase, flut) {
    const keep = this.fixed, kcx = this.cx, kcy = this.cy, ks = this.sway, kp = this.phase, kf = this.flut;
    this.pivot(x, y, sway, phase, flut);
    const pts = [];
    for (let i = 0; i < n; i++) { const a = ang + (i / n) * TAU, rr = r * (i % 2 ? 0.82 : 1); pts.push(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    this.fan(pts);
    this.fixed = keep; this.cx = kcx; this.cy = kcy; this.sway = ks; this.phase = kp; this.flut = kf;
  }
}

/* Smooth curve through control points [[x,y,extra?],...], resampled every `step`. */
function spline(ctrl, step) {
  const n = ctrl.length, dense = [];
  const at = (i) => ctrl[clamp(i, 0, n - 1)];
  for (let i = 0; i < n - 1; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    for (let k = 0; k < 20; k++) {
      const t = k / 20, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (3 * b - a - 3 * c + d) * t3);
      dense.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), p1.length > 2 ? lerp(p1[2], p2[2], t) : 0]);
    }
  }
  dense.push([ctrl[n - 1][0], ctrl[n - 1][1], ctrl[n - 1].length > 2 ? ctrl[n - 1][2] : 0]);
  const out = [dense[0]]; let acc = 0;
  for (let i = 1; i < dense.length; i++) {
    let a = dense[i - 1]; const b = dense[i];
    let seg = dist(a[0], a[1], b[0], b[1]);
    while (acc + seg >= step && seg > 0) {
      const t = (step - acc) / seg;
      a = [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
      out.push(a); seg = dist(a[0], a[1], b[0], b[1]); acc = 0;
    }
    acc += seg;
  }
  return out;
}
