/* ------------------------------------------------------------------
   SCENES: one long print, read left to right.
     A  morning   the blossom tree on the open ground
     B  midday    the bridge over still water
     C  dusk      pines against the low sun
     D  night     the lit house under the moon
   Change SEED and every tree, ridge and blade is redrawn.
------------------------------------------------------------------ */
const SEED = 20261114;
const WORLD = { A: 0, B: 2.1, C: 4.2, D: 6.3 };
const TREE_X = -0.055;
const BRIDGE = { x: WORLD.B, half: 0.2, rise: 0.056 };
const HOUSE_X = WORLD.D + 0.04;
const LANTERN_X = WORLD.D - 0.188;

/* The line the walker's feet follow (over the bridge, over the rise), and where it crosses water. */
const bump = (x, c, s) => Math.exp(-((x - c) / s) * ((x - c) / s));
const mound = (x) => 0.026 * bump(x, WORLD.C + 0.16, 0.15) + 0.014 * bump(x, WORLD.C - 0.21, 0.09) + 0.02 * bump(x, WORLD.C - 0.04, 0.1) + 0.012 * bump(x, WORLD.C + 0.46, 0.08);
const pathY = (x) => bridgeY((x - BRIDGE.x) / BRIDGE.half, BRIDGE.rise) + mound(x);
const overWater = (x) => Math.abs(x - BRIDGE.x) < BRIDGE.half * 0.97;
const shoreL = (row) => BRIDGE.x - BRIDGE.half + 0.006 - row * 2.4 - (0.028 * Math.sin(row * 21) + (noise1(row * 13, 61) - 0.5) * 0.07) * sstep(0, 0.05, row);
const shoreR = (row) => BRIDGE.x + BRIDGE.half - 0.006 + row * 2.4 + (0.028 * Math.sin(row * 17 + 1) + (noise1(row * 13, 62) - 0.5) * 0.07) * sstep(0, 0.05, row);

/* Trees are designed as [x, y, radius] control points, then grown (see growTree). */
const GREAT_TREE = {
  scale: 0.82, step: 0.0052, reach: 0.075, kill: 0.011, lift: 0.12, sway: 0.0075,
  trunk: [[0, -0.004, 0.022], [0.002, 0.012, 0.0165], [0.007, 0.04, 0.0138], [0.024, 0.075, 0.0124], [0.03, 0.115, 0.011], [0.019, 0.155, 0.0095], [0.029, 0.2, 0.0078], [0.052, 0.24, 0.0057], [0.06, 0.285, 0.0036], [0.074, 0.322, 0.0018]],
  limbs: [
    { pts: [[0.03, 0.118], [0.075, 0.142], [0.135, 0.136], [0.195, 0.152], [0.25, 0.144], [0.298, 0.158]], r0: 0.0076, r1: 0.0012 },
    { pts: [[0.019, 0.155], [-0.03, 0.186], [-0.084, 0.181], [-0.128, 0.201], [-0.164, 0.196]], r0: 0.0062, r1: 0.001 },
    { pts: [[0.029, 0.2], [0.084, 0.236], [0.14, 0.25], [0.19, 0.276]], r0: 0.0052, r1: 0.001 },
    { pts: [[0.052, 0.24], [0.011, 0.276], [-0.04, 0.291], [-0.08, 0.316]], r0: 0.0044, r1: 0.001 },
    { pts: [[0.024, 0.075], [0.06, 0.09], [0.1, 0.083], [0.128, 0.094]], r0: 0.0036, r1: 0.0008 },
  ],
  pads: [
    { x: 0.236, y: 0.17, rx: 0.092, ry: 0.04, n: 330 }, { x: 0.14, y: 0.162, rx: 0.064, ry: 0.03, n: 180 },
    { x: -0.112, y: 0.218, rx: 0.082, ry: 0.037, n: 280 }, { x: -0.04, y: 0.204, rx: 0.044, ry: 0.022, n: 84 },
    { x: 0.152, y: 0.28, rx: 0.092, ry: 0.041, n: 330 }, { x: -0.035, y: 0.318, rx: 0.082, ry: 0.039, n: 290 },
    { x: 0.07, y: 0.35, rx: 0.076, ry: 0.034, n: 250 }, { x: 0.117, y: 0.1, rx: 0.042, ry: 0.017, n: 80 },
    { x: 0.105, y: 0.314, rx: 0.054, ry: 0.026, n: 120 }, { x: -0.158, y: 0.187, rx: 0.036, ry: 0.017, n: 52 }, { x: -0.105, y: 0.3, rx: 0.044, ry: 0.022, n: 72 },
  ],
};
const YOUNG_TREE = {
  scale: 1, step: 0.005, reach: 0.06, kill: 0.01, lift: 0.15, sway: 0.008,
  trunk: [[0, -0.003, 0.0052], [0.003, 0.02, 0.004], [-0.004, 0.045, 0.0032], [0.004, 0.07, 0.0024], [0.001, 0.092, 0.0012]],
  limbs: [{ pts: [[-0.004, 0.045], [-0.03, 0.062], [-0.052, 0.066]], r0: 0.002, r1: 0.0008 }, { pts: [[0.004, 0.068], [0.03, 0.08], [0.05, 0.078]], r0: 0.0018, r1: 0.0008 }],
  pads: [{ x: -0.045, y: 0.074, rx: 0.036, ry: 0.016, n: 70 }, { x: 0.04, y: 0.09, rx: 0.036, ry: 0.016, n: 70 }, { x: 0.002, y: 0.108, rx: 0.034, ry: 0.016, n: 70 }],
};
const PINE = {
  scale: 1, step: 0.0055, reach: 0.07, kill: 0.011, lift: 0.1, sway: 0.006, flat: 0.3,
  trunk: [[0, -0.004, 0.0165], [0.004, 0.03, 0.0128], [0.02, 0.07, 0.0108], [0.012, 0.115, 0.0094], [0.03, 0.16, 0.0082], [0.058, 0.2, 0.0066], [0.07, 0.245, 0.005], [0.062, 0.285, 0.0034], [0.074, 0.318, 0.0018]],
  limbs: [
    { pts: [[0.02, 0.07], [0.07, 0.088], [0.125, 0.082], [0.172, 0.098]], r0: 0.0054, r1: 0.001 },
    { pts: [[0.012, 0.115], [-0.04, 0.14], [-0.095, 0.132], [-0.137, 0.15]], r0: 0.0052, r1: 0.001 },
    { pts: [[0.03, 0.16], [0.09, 0.19], [0.15, 0.186], [0.2, 0.205]], r0: 0.005, r1: 0.001 },
    { pts: [[0.058, 0.2], [0.01, 0.235], [-0.042, 0.232]], r0: 0.0038, r1: 0.0009 },
    { pts: [[0.07, 0.245], [0.115, 0.268], [0.152, 0.265]], r0: 0.0034, r1: 0.0009 },
  ],
  pads: [
    { x: 0.152, y: 0.108, rx: 0.064, ry: 0.02, n: 170 }, { x: -0.117, y: 0.158, rx: 0.062, ry: 0.02, n: 170 }, { x: 0.172, y: 0.214, rx: 0.07, ry: 0.022, n: 190 },
    { x: -0.032, y: 0.246, rx: 0.054, ry: 0.018, n: 120 }, { x: 0.127, y: 0.28, rx: 0.054, ry: 0.018, n: 120 }, { x: 0.07, y: 0.33, rx: 0.05, ry: 0.02, n: 120 },
  ],
};
const mirrorTree = (t) => ({ ...t, trunk: t.trunk.map((p) => [-p[0], p[1], p[2]]), limbs: t.limbs.map((l) => ({ ...l, pts: l.pts.map((p) => [-p[0], p[1]]) })), pads: t.pads.map((p) => ({ ...p, x: -p.x })) });
const scaleTree = (t, k) => ({ ...t, scale: k, pads: t.pads.map((p) => ({ ...p, n: Math.round(p.n * Math.max(0.45, k)) })) });

/* How much dappled shade lies on the ground at X, `row` towards the viewer (0..1). */
function shadeAt(X, row) {
  if (X > shoreL(row) - 0.03 && X < shoreR(row) + 0.03) return 0;
  const wob = (noise1(X * 3.1, 5) - 0.5) * 0.09, bell = (c, w, r) => Math.exp(-Math.pow((X - c) / w, 2) - Math.pow(row / r, 2));
  const a = 1 - sstep(0.9, 1.45, X);                                    // A: the blossom tree, and unseen trees behind the viewer
  let d = a * Math.max(sstep(0.15, 0.34, row + wob) * 0.8, 0.55 * bell(TREE_X + 0.08, 0.24, 0.04));
  const c = sstep(3.0, 3.5, X) * (1 - sstep(4.75, 5.0, X));             // C: under the pines
  d = Math.max(d, c * Math.max(sstep(0.17, 0.36, row + wob) * 0.8, 0.5 * bell(WORLD.C + 0.1, 0.3, 0.035)));
  const g = sstep(4.8, 5.05, X) * (1 - sstep(5.72, 5.98, X));           // the bamboo grove: deep shade right across
  d = Math.max(d, g * (0.5 + 0.32 * sstep(0, 0.25, row + wob)));
  const n = sstep(5.8, 6.05, X);                                        // D: the garden by moonlight
  d = Math.max(d, n * Math.max(sstep(0.2, 0.38, row + wob) * 0.8, 0.62 * bell(HOUSE_X + 0.27, 0.15, 0.07)));
  return d;
}

function buildWorld() {
  const m = new Mesh(520000), rnd = rng(SEED);
  const G = (x, c, s) => Math.exp(-((x - c) / s) * ((x - c) / s));
  const win = (x, a, b, soft) => sstep(a - soft, a, x) * (1 - sstep(b, b + soft, x));

  /* ---- sky ---- */
  m.begin('sky');
  m.layer(0).still().inkOf(INK.SKY); m.rect(-4, -1.5, 8, 4);
  m.inkOf(INK.GLOW, 0); m.rect(-4, -0.5, 8, 0.552);
  m.inkOf(INK.GLOW, 0.4); m.rect(-4, 0.052, 8, 0.04);
  m.inkOf(INK.GLOW, 0.72); m.rect(-4, 0.092, 8, 0.032);
  m.layer(0.015);
  for (let i = 0; i < 300; i++) {
    const big = rnd() < 0.07;
    m.inkOf(INK.STAR, big ? 0 : rnd.range(0, 0.6));
    m.dot(rnd.range(-1.5, 1.7), rnd.range(0.13, 0.98), big ? rnd.range(0.0026, 0.0036) : rnd.range(0.001, 0.002), 4, rnd() * TAU, 0, rnd(), 0.9);
  }
  m.end();

  /* ---- far land: two ranges, mist, hills, the far bank ---- */
  m.begin('far');
  const env1 = (x) => 0.13 * G(x, 0.5, 0.12) + 0.09 * G(x, 0.34, 0.07) + 0.075 * G(x, 0.68, 0.09) + 0.06 * G(x, 0.92, 0.12) + 0.04 * G(x, -0.6, 0.16);
  const h1 = (x) => { const e = env1(x); return -0.012 + e + ((fbm1(x * 15, 11, 4) - 0.5) * 0.05 + (1 - Math.abs(2 * noise1(x * 42, 13) - 1)) * 0.012) * sstep(0, 0.07, e); };
  ridge(m, { par: 0.05, x0: -1.3, x1: 1.7, dx: 0.004, base: -0.06, h: h1, ink: INK.SAGE, fog: 0.86, lit: INK.SAGE, litFog: 0.7, litDepth: 0.034, seed: 21 });
  const env2 = (x) => 0.085 * G(x, 0.63, 0.13) + 0.06 * G(x, 0.45, 0.06) + 0.07 * G(x, 0.97, 0.14) + 0.05 * G(x, 1.3, 0.1) + 0.03 * G(x, -0.5, 0.1);
  const h2 = (x) => { const e = env2(x); return -0.012 + e + ((fbm1(x * 19, 31, 4) - 0.5) * 0.04 + (1 - Math.abs(2 * noise1(x * 55, 33) - 1)) * 0.009) * sstep(0, 0.05, e); };
  ridge(m, { par: 0.1, x0: -1.3, x1: 2.0, dx: 0.004, base: -0.06, h: h2, ink: INK.DEEP, fog: 0.8, lit: INK.SAGE, litFog: 0.78, litDepth: 0.026, seed: 22 });
  m.layer(0.14).inkOf(INK.MIST, 0);
  for (const k of [[0.3, 0.03, 0.5, 0.008], [0.42, 0.045, 0.36, 0.006], [0.47, 0.072, 0.3, 0.0055], [0.66, 0.058, 0.34, 0.007], [0.75, 0.026, 0.62, 0.009], [1.0, 0.042, 0.3, 0.006], [-0.75, 0.024, 0.4, 0.007]]) kasumi(m, k[0], k[1], k[2], k[3], rnd());
  const h3 = (x) => -0.012 + 0.042 * sstep(0.28, 0.6, x) * (0.4 + fbm1(x * 3.3, 41, 3)) + 0.004 * sstep(0.3, 0.5, x) * noise1(x * 140, 43);
  ridge(m, { par: 0.22, x0: -1.3, x1: 2.8, dx: 0.004, base: -0.06, h: h3, ink: INK.DEEP, fog: 0.62 });
  const bank = (x) => -0.01 + win(x, 0.62, 1.5, 0.12) * (0.016 + 0.02 * fbm1(x * 9, 51, 3) + 0.012 * Math.abs(Math.sin(x * 61 + 3 * noise1(x * 7, 52))));
  m.layer(0.5).still().inkOf(INK.BONE, 0.3); m.rect(0.5, -0.02, 1.15, 0.0245);
  ridge(m, { par: 0.5, x0: 0.45, x1: 1.7, dx: 0.003, base: 0.0035, h: (x) => Math.max(0.0035, bank(x)), ink: INK.DEEP, fog: 0.5 });
  m.end();

  /* ---- ground, shade, water ---- */
  m.begin('ground');
  m.still().inkOf(INK.BONE);
  m.g(-8, 0); m.g(16, 0); m.g(16, 0.8); m.g(-8, 0); m.g(16, 0.8); m.g(-8, 0.8);
  m.end();

  m.begin('groundFx', true);
  m.still().inkOf(INK.SHADE); m.kind = 1;
  const rows = [0, 0.012, 0.03, 0.055, 0.085, 0.12, 0.16, 0.21, 0.27, 0.34, 0.42, 0.52, 0.64];
  const cell = (ink, X, r, dens) => {
    const d = [dens(X, rows[r]), dens(X + 0.08, rows[r]), dens(X + 0.08, rows[r + 1]), dens(X, rows[r + 1])];
    if (d[0] + d[1] + d[2] + d[3] < 0.012) return;
    const c = [[X, rows[r]], [X + 0.08, rows[r]], [X + 0.08, rows[r + 1]], [X, rows[r + 1]]];
    m.inkOf(ink); for (const i of [0, 1, 2, 0, 2, 3]) { m.param = d[i]; m.g(c[i][0], c[i][1]); }
  };
  for (let X = -1.6; X < 8.4; X += 0.08) for (let r = 0; r < rows.length - 1; r++) cell(INK.SHADE, X, r, shadeAt);
  /* lamplight spilling from the house onto the garden, broken up like the shade */
  const spill = (X, row) => 0.85 * Math.exp(-Math.pow((X - HOUSE_X - 0.02 + row * 0.5) / (0.09 + row * 0.5), 2)) * (1 - sstep(0.02, 0.2, row));
  for (let X = HOUSE_X - 0.4; X < HOUSE_X + 0.32; X += 0.08) for (let r = 0; r < 7; r++) cell(INK.LAMP, X, r, spill);
  m.kind = 0; m.param = 0;
  m.end();

  m.begin('water');
  m.still();
  const wr = [0, 0.004, 0.01, 0.02, 0.035, 0.055, 0.08, 0.11, 0.15, 0.2, 0.26, 0.33, 0.42, 0.52, 0.64, 0.8];
  for (let j = 0; j < wr.length - 1; j++) {
    const a = wr[j], b = wr[j + 1];
    m.inkOf(INK.SAGE, 0.25);                                            // wet sand along both shores
    for (const [f, side] of [[shoreL, -1], [shoreR, 1]]) { const e0 = 0.008 + a * 0.05, e1 = 0.008 + b * 0.05; m.g(f(a) + side * e0, a); m.g(f(a), a); m.g(f(b), b); m.g(f(a) + side * e0, a); m.g(f(b), b); m.g(f(b) + side * e1, b); }
    m.inkOf(INK.WATER, 0);
    m.g(shoreL(a), a); m.g(shoreR(a), a); m.g(shoreR(b), b); m.g(shoreL(a), a); m.g(shoreR(b), b); m.g(shoreL(b), b);
  }
  m.end();

  m.begin('reflect', true);
  drawBridge(m, BRIDGE.x, BRIDGE.half, BRIDGE.rise, 'mirror');
  m.row(0.085); boat(m, BRIDGE.x - 0.34, 1, true);
  m.still(); m.kind = 3; m.param = 1;                                    // ripple glints
  for (let i = 0; i < 170; i++) {
    const row = 0.003 + Math.pow(rnd(), 1.5) * 0.6, x0 = shoreL(row) + 0.03, x1 = shoreR(row) - 0.03;
    if (x1 - x0 < 0.05) continue;
    const len = rnd.range(0.02, 0.075), x = rnd.range(x0, x1 - len), th = 0.0007 + row * 0.0035;
    m.inkOf(rnd() < 0.62 ? INK.BONE : INK.DEEP, rnd() < 0.5 ? 0.35 : 0.55);
    m.g(x, row); m.g(x + len, row); m.g(x + len, row + th); m.g(x, row); m.g(x + len, row + th); m.g(x, row + th);
  }
  m.kind = 0; m.param = 0;
  m.end();

  m.begin('groundTop');
  m.inkOf(INK.BONE).still();
  for (let i = 0; i < 520; i++) {                                        // fallen petals, seen only where they lie in shade
    const row = Math.pow(rnd(), 1.4) * 0.36, X = TREE_X + 0.1 + rnd.bell() * (0.3 + row);
    m.row(row); m.kite(X, 0.0006, rnd.range(0.0028, 0.0046), rnd.range(0.0008, 0.0013), rnd() < 0.5 ? rnd.range(-0.3, 0.3) : Math.PI + rnd.range(-0.3, 0.3), 0, 0, 0);
  }
  m.still();
  for (let i = 0; i < 16; i++) {                                         // lily pads
    const row = rnd.range(0.03, 0.42), X = rnd.range(shoreL(row) + 0.04, shoreR(row) - 0.04);
    if (Math.abs(X - BRIDGE.x) < 0.06 && row < 0.1) continue;
    m.inkOf(rnd() < 0.6 ? INK.SAGE : INK.SHADE, rnd() < 0.5 ? 0.25 : 0.45); lilyPad(m, X, row, rnd.range(0.008, 0.016), rnd() * TAU);
  }
  m.inkOf(INK.BONE, 0);                                                  // lotus on the larger pads
  for (const lp of [[BRIDGE.x - 0.03, 0.2, 0.017], [BRIDGE.x + 0.028, 0.245, 0.019], [BRIDGE.x - 0.046, 0.3, 0.014], [BRIDGE.x + 0.012, 0.335, 0.02], [BRIDGE.x - 0.01, 0.26, 0.012], [BRIDGE.x + 0.05, 0.31, 0.013]]) {
    m.still().inkOf(INK.SAGE, 0.3); lilyPad(m, lp[0], lp[1], lp[2], lp[2] * 300);
    if (lp[2] > 0.016) { m.row(lp[1] + lp[2] * 0.3).inkOf(INK.BONE, 0); lotus(m, lp[0] + 0.004, 0.7); }
  }
  m.still().inkOf(INK.SAGE, 0.35);                                       // stepping stones up to the house
  for (const st of [[HOUSE_X - 0.005, 0.016, 0.014], [HOUSE_X - 0.03, 0.05, 0.015], [HOUSE_X - 0.012, 0.09, 0.016], [HOUSE_X - 0.05, 0.14, 0.017], [HOUSE_X - 0.035, 0.205, 0.018], [HOUSE_X - 0.08, 0.285, 0.019]]) groundDisc(m, st[0], st[1], st[2]);
  m.end();

  /* ---- the path: things the walker passes behind or in front of ---- */
  const tree = growTree(GREAT_TREE, SEED + 1), young = growTree(YOUNG_TREE, SEED + 11);
  const pines = [[growTree(scaleTree(mirrorTree(PINE), 0.64), SEED + 21), WORLD.C + 0.16], [growTree(scaleTree(PINE, 0.46), SEED + 22), WORLD.C - 0.2], [growTree(scaleTree(PINE, 0.4), SEED + 23), WORLD.C + 0.47]];   // kept low: the sky above is where the words go
  const gardenPine = growTree(scaleTree(mirrorTree(PINE), 0.78), SEED + 24);

  m.begin('mainBack');
  m.plane(1);
  drawWood(m, tree, TREE_X, SEED + 2);
  rock(m, rnd, TREE_X - 0.05, 0.016, 0.011); rock(m, rnd, TREE_X - 0.078, 0.009, 0.006);
  drawWood(m, young, 0.82, SEED + 12, { roots: false });
  rock(m, rnd, 0.52, 0.02, 0.012); rock(m, rnd, 1.3, 0.014, 0.01); rock(m, rnd, 1.33, 0.008, 0.006);
  const tufts = (c, spread, n, h) => { for (let i = 0; i < n; i++) { m.plane(1).inkOf(INK.DEEP, rnd() < 0.5 ? 0 : 0.25); tuft(m, rnd, c + rnd.bell() * spread, { n: 5, h: rnd.range(h * 0.4, h), stiff: 0.17 }); } };
  tufts(TREE_X, 0.11, 26, 0.011); tufts(0.82, 0.04, 8, 0.008); tufts(0.5, 0.05, 8, 0.009); tufts(1.3, 0.05, 8, 0.01);
  /* B: banks, reeds, the bridge */
  for (const side of [-1, 1]) {
    const bx = BRIDGE.x + side * (BRIDGE.half + 0.012);
    rock(m, rnd, bx, 0.02, 0.0085, { fog: 0.12 }); rock(m, rnd, bx + side * 0.028, 0.013, 0.006, { fog: 0.12 });
    for (let i = 0; i < 5; i++) { m.plane(1).inkOf(INK.DEEP, 0.1); reeds(m, rnd, bx + side * rnd.range(0.03, 0.2), { n: 6, h: rnd.range(0.022, 0.045) }); }
  }
  drawBridge(m, BRIDGE.x, BRIDGE.half, BRIDGE.rise, 'back');
  /* C: the rise and its pines */
  ridge(m, { par: 1, x0: WORLD.C - 0.42, x1: WORLD.C + 0.62, dx: 0.004, base: -0.004, h: (x) => mound(x) + 0.003 * noise1(x * 60, 71) * win(x, WORLD.C - 0.3, WORLD.C + 0.5, 0.05) - 0.0005, ink: INK.DEEP, fog: 0.1, lit: INK.SAGE, litFog: 0.25, litSide: -1, litDepth: 0.012, litFrom: 0.004, litTo: 0.02, litK: 5, litFreq: 90 });
  m.plane(1);
  for (const [t, x] of pines) drawWood(m, t, x, SEED + 31, { y0: mound(x) - 0.003 });
  rock(m, rnd, WORLD.C + 0.06, 0.02, 0.03); rock(m, rnd, WORLD.C + 0.3, 0.03, 0.02); rock(m, rnd, WORLD.C + 0.34, 0.014, 0.01);
  for (const px of [-0.13, -0.105, 0.03, 0.26]) { m.plane(1).at(0, mound(WORLD.C + px) - 0.002, 1); pampas(m, rnd, WORLD.C + px, rnd.range(0.03, 0.044), INK.BONE, 0.05); m.at(0, 0, 1); }
  tufts(WORLD.C + 0.1, 0.2, 22, 0.012);
  /* the grove: bamboo behind the path */
  for (let i = 0; i < 26; i++) {
    const x = rnd.range(4.92, 5.74), depth = rnd.range(0.74, 1);
    m.plane(depth).inkOf(INK.DEEP, (1 - depth) * 1.5 + 0.05); bamboo(m, rnd, x, rnd.range(0.3, 0.52), { bare: depth < 0.82 });
  }
  m.plane(1); stoneLantern(m, 5.36, 1, true); stoneLantern(m, 5.86, 1, true);
  /* D: the house and its garden */
  m.plane(1).still().inkOf(INK.DEEP, 0.15);
  for (let x = HOUSE_X + 0.15; x < HOUSE_X + 0.4; x += 0.0085) m.rect(x, 0, 0.0022, 0.027 + 0.003 * noise1(x * 300, 81));
  m.rect(HOUSE_X + 0.145, 0.009, 0.262, 0.0016); m.rect(HOUSE_X + 0.145, 0.02, 0.262, 0.0016);
  drawWood(m, gardenPine, HOUSE_X + 0.3, SEED + 32);
  m.plane(1).at(HOUSE_X, 0, 0.92); drawHouse(m, 0); m.at(0, 0, 1);
  for (const [r, f] of [[0.062, 0.5], [0.04, 0]]) {                     // the pool of light the lantern makes
    const arc = [LANTERN_X + 0.014, 0]; for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI; arc.push(LANTERN_X + 0.014 + Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25); }
    m.inkOf(INK.GLOW, f); m.fan(arc);
  }
  stoneLantern(m, LANTERN_X, 1.12, true);
  rock(m, rnd, HOUSE_X - 0.2, 0.018, 0.011); rock(m, rnd, HOUSE_X + 0.46, 0.022, 0.014);
  tufts(HOUSE_X - 0.24, 0.05, 10, 0.011); tufts(HOUSE_X + 0.3, 0.08, 12, 0.01);
  m.end();

  m.begin('mainFront');
  m.plane(1);
  drawLeaves(m, tree, TREE_X, SEED + 3, { perPoint: 7, spread: 0.0125 });
  drawLeaves(m, young, 0.82, SEED + 13, { perPoint: 7, spread: 0.011, size: 0.9 });
  drawBridge(m, BRIDGE.x, BRIDGE.half, BRIDGE.rise, 'front');
  m.row(0.085); boat(m, BRIDGE.x - 0.34, 1, false);
  m.row(0.05); heron(m, shoreL(0.05) + 0.05, 1, 1);
  const needles = { perPoint: 7, spread: 0.011, needle: true, cut: [0.5, 0.14], light: [0.5, 0.35, -0.3, -0.15], fleck: 0.2, tones: [[INK.DEEP, 0.02], [INK.DEEP, 0.22], [INK.BONE, 0.2], [INK.DEEP, 0.12]] };
  m.plane(1);
  for (const [t, x] of pines) drawLeaves(m, t, x, SEED + 33, { ...needles, y0: mound(x) - 0.003 });
  drawLeaves(m, gardenPine, HOUSE_X + 0.3, SEED + 34, { ...needles, light: [0.5, 0.35, 0.3, 0.15], tones: [[INK.DEEP, 0.02], [INK.DEEP, 0.22], [INK.BONE, 0.35], [INK.DEEP, 0.12]] });
  m.end();

  /* ---- foreground: grasses, reeds, plumes, bamboo that pass close to the eye ---- */
  m.begin('fore');
  const grass = (x0, x1, n, o) => {
    for (let i = 0; i < n; i++) {
      const row = rnd.range(o.r0, o.r1), x = rnd.range(x0, x1);
      if (x > shoreL(row) - 0.01 && x < shoreR(row) + 0.01) continue;
      m.row(row).inkOf(o.ink === undefined ? INK.DEEP : o.ink, o.fog || 0);
      tuft(m, rnd, x, { n: (o.n || 9) + ((rnd() * 5) | 0), h: rnd.range(o.h0, o.h1), spread: o.spread, lean: rnd.bell() * 0.3, stiff: 0.16 });
    }
  };
  grass(-0.12, -0.065, 8, { r0: 0.3, r1: 0.42, h0: 0.022, h1: 0.05, n: 11 });         // lower left of the opening frame
  grass(0.05, 0.1, 6, { r0: 0.3, r1: 0.42, h0: 0.02, h1: 0.042, n: 11 });             // lower right
  grass(-0.3, 1.3, 40, { r0: 0.22, r1: 0.44, h0: 0.012, h1: 0.036, n: 9 });
  grass(-0.5, 1.5, 34, { r0: 0.03, r1: 0.2, h0: 0.005, h1: 0.012, fog: 0.3, n: 5 });
  grass(2.6, 4.9, 60, { r0: 0.03, r1: 0.2, h0: 0.005, h1: 0.012, fog: 0.3, n: 5 });
  grass(5.9, 7.2, 30, { r0: 0.03, r1: 0.2, h0: 0.005, h1: 0.012, fog: 0.3, n: 5 });
  grass(5.95, 7.0, 26, { r0: 0.24, r1: 0.44, h0: 0.012, h1: 0.04, n: 9 });
  for (let i = 0; i < 60; i++) {                                         // reeds standing in the shallows
    const row = Math.pow(rnd(), 0.8) * 0.44 + 0.01, side = rnd() < 0.5 ? -1 : 1, edge = side < 0 ? shoreL(row) : shoreR(row);
    m.row(row).inkOf(INK.DEEP, row < 0.08 ? 0.12 : 0);
    reeds(m, rnd, edge - side * rnd.range(-0.012, 0.05), { n: 5 + ((rnd() * 5) | 0), h: rnd.range(0.022, 0.05), heads: 0.4 });
  }
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) {              // and close to us, either side of the bridge
    m.row(rnd.range(0.27, 0.42)).inkOf(INK.DEEP, 0); reeds(m, rnd, BRIDGE.x + side * rnd.range(0.05, 0.085), { n: 7, h: rnd.range(0.03, 0.055), heads: 0.5 });
  }
  for (let i = 0; i < 24; i++) {                                         // pampas catching the last light
    const near = i % 2, row = near ? rnd.range(0.24, 0.42) : rnd.range(0.02, 0.13), x = i < 6 ? WORLD.C + (i < 3 ? -1 : 1) * rnd.range(0.045, 0.085) : rnd.range(3.25, 4.85);
    m.row(i < 6 ? rnd.range(0.28, 0.4) : row); pampas(m, rnd, x, rnd.range(0.03, 0.055), INK.SAGE, near || i < 6 ? 0.05 : 0.2);
  }
  for (let i = 0; i < 20; i++) {                                         // bamboo in front of the path
    const row = rnd.range(0.03, 0.4), x = rnd.range(4.95, 5.72);
    m.row(row).inkOf(INK.DEEP, 0); bamboo(m, rnd, x, rnd.range(0.3, 0.5), { w: 0.0045 });
  }
  m.end();

  return m;
}
