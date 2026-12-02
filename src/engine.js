/* ------------------------------------------------------------------
   PRINTER: a small WebGL renderer that behaves like a screen-print.
   Every shape is one flat ink. Inks are "plates": each can slip out of
   register, be pulled across the page on load, and be re-mixed as the
   day passes. Wind is applied per vertex on the GPU.
------------------------------------------------------------------ */
const VERT_SRC = `
precision highp float;
attribute vec2 aPos; attribute vec4 aA; attribute vec4 aB; attribute vec3 aG;
uniform vec3 uCam;            // x, y, zoom
uniform vec3 uView;           // aspect, ground line (clip y), sideways shift (clip x)
uniform vec2 uRes;
uniform vec4 uWind;           // time, strength, extra lean, extra flutter
uniform vec3 uPal[${INK_COUNT}];
uniform vec2 uReg[${INK_COUNT}];
uniform float uRev[${INK_COUNT}];
varying vec3 vCol; varying vec3 vG; varying float vWipe; varying float vParam;
float gustAt(float x, float t) {
  return sin(x * 2.6 - t * 0.7) * 0.55 + sin(x * 6.1 - t * 1.6 + 1.7) * 0.25 + sin(x * 0.9 - t * 0.23 + 4.1) * 0.45;
}
void main() {
  float par = aA.x; int ink = int(aA.y + 0.5);
  vec2 p = aPos, c = aB.xy; float t = uWind.x;
  if (aG.z < 0.5) {
    float g = gustAt(c.x / max(par, 0.2), t);
    float push = 0.3 + 0.7 * g + uWind.z;
    if (aB.z > 0.0) {
      float ph = aA.w * 6.2831853;
      float a = aB.z * (0.16 + 0.4 * max(g, 0.0) + uWind.w) * sin(t * (3.4 + aA.w * 3.0) + ph * 7.0);
      vec2 d = p - c; float cs = cos(a), sn = sin(a);
      p = c + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);
    }
    float s = aA.z * uWind.y * push;
    p += vec2(s, -0.2 * abs(s));
  } else if (aG.z > 1.5 && aG.z < 2.5) {
    p.x += sin(aG.y * 240.0 + t * 1.7) * 0.0022 * smoothstep(0.0, 0.03, aG.y) * par;
  }
  vec2 s2 = (p - uCam.xy * par) * uCam.z;
  vec2 clip = vec2(s2.x * 2.0 / uView.x + uView.z, s2.y * 2.0 + uView.y);
  clip += uReg[ink] * 2.0 / uRes;
  gl_Position = vec4(clip, 0.0, 1.0);
  vCol = mix(uPal[ink], uPal[0], aB.w);
  vG = aG; vParam = aB.z; vWipe = uRev[ink];
}`;

const fragSrc = (fx) => `${fx ? '#extension GL_OES_standard_derivatives : enable\n' : ''}
precision highp float;
varying vec3 vCol; varying vec3 vG; varying float vWipe; varying float vParam;
uniform vec2 uRes;
uniform vec4 uFx;             // time, grain strength, grain cell in device px
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vn(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), f.x), mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), f.x), f.y);
}
${fx ? `
vec4 hash42(vec2 p) { vec4 p4 = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); p4 += dot(p4, p4.wzxy + 33.33); return fract((p4.xxyz + p4.yzzw) * p4.zywx); }
float leafShade(vec2 uv, float dens, vec2 w) {
  vec2 id = floor(uv), f = fract(uv); float d = 1.5;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j)); vec4 h = hash42(id + o);
    float grow = smoothstep(0.0, 0.24, dens * 1.3 - h.z);    // leaves swell in as the shade thickens, so nothing pops or cuts
    if (grow <= 0.0) continue;
    vec2 q = f - (o + 0.5 + (h.xy - 0.5) * 0.7 + 0.1 * (h.wz - 0.5) * 2.0 * w);
    vec2 dir = normalize(h.zw - 0.5 + 0.0001);
    q = vec2(q.x * dir.x - q.y * dir.y, q.x * dir.y + q.y * dir.x);
    float r = mix(0.24, 0.5, h.x) * mix(0.75, 1.5, dens) * grow;
    d = min(d, length(q * vec2(1.0, mix(1.5, 2.9, h.y))) - r + (1.0 - grow) * 1.5);
  }
  return d;
}` : ''}
void main() {
  vec2 fc = gl_FragCoord.xy;
  float sx = fc.x / uRes.x + (fc.y / uRes.y - 0.5) * 0.07;
  float a = 1.0 - smoothstep(vWipe - 0.002, vWipe + 0.002, sx);
  ${fx ? `
  float t = uFx.x;
  if (vG.z < 1.5) {
    /* dappled shade: the union of many small leaf shadows that shift in the wind */
    vec2 uv = vG.xy * 70.0;
    float big = vn(uv * 0.085 + 3.1);
    uv += (vec2(vn(uv * 0.8 + 1.3), vn(uv * 0.8 + 8.1)) - 0.5) * 0.6;
    float d = clamp(vParam + (big - 0.5) * 0.7 * smoothstep(0.02, 0.3, vParam) * (1.0 - smoothstep(0.82, 1.0, vParam)), 0.0, 1.0);
    vec2 w = vec2(sin(t * 0.62 + vG.x * 2.0), cos(t * 0.47 + vG.x * 3.0));
    if (d < 0.004) { a = 0.0; }
    else {
      float e = min(leafShade(uv, d, w), leafShade(uv * 1.87 + 5.2, d, w.yx) / 1.87);
      e -= smoothstep(0.86, 1.0, d) * 0.9;                    // deepest shade: the leaves swell until they close up, edges stay crisp
      float aa = min(fwidth(e) * 0.75, 0.06) + 0.0005;
      a *= (1.0 - smoothstep(-aa, aa, e)) * smoothstep(0.0, 0.04, d);
    }
  } else if (vG.z < 2.5) {
    /* reflection: broken into bands by ripples, fading with depth */
    float d = vG.y;
    float band = sin(d * 620.0 / (1.0 + d * 9.0) + sin(vG.x * 55.0 + t * 1.3) * 0.9 - t * 1.6);
    a *= smoothstep(-0.2, 0.2, band + 0.8 - d * 10.0) * vParam;
  } else {
    /* ripple glint: dashes sliding along a line */
    a *= smoothstep(0.15, 0.4, sin(vG.x * 95.0 + vG.y * 6.2831 + t * (0.5 + vG.y * 0.6))) * vParam;
  }` : ''}
  float gr = hash12(floor(fc / uFx.z));
  float mot = vn(fc / (uFx.z * 70.0));
  vec3 col = vCol * (1.0 + (gr - 0.5) * uFx.y + (mot - 0.5) * uFx.y * 0.8);
  col *= 1.0 - 0.3 * (1.0 - smoothstep(0.0, 0.01, abs(sx - vWipe)));
  gl_FragColor = vec4(col * a, a);
}`;

const TEXT_VERT = `
precision highp float;
attribute vec4 aP; uniform vec2 uOff; varying vec2 vUV;
void main() { vUV = aP.zw; gl_Position = vec4(aP.xy + uOff, 0.0, 1.0); }`;
const TEXT_FRAG = `
precision highp float;
varying vec2 vUV; uniform sampler2D uTex; uniform vec3 uCol; uniform vec3 uWipe; uniform vec2 uRes; uniform vec4 uFx;
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
void main() {
  float a = texture2D(uTex, vUV).a * uWipe.z;
  float sx = gl_FragCoord.x / uRes.x;
  a *= smoothstep(uWipe.x - 0.004, uWipe.x + 0.004, sx) * (1.0 - smoothstep(uWipe.y - 0.004, uWipe.y + 0.004, sx));
  float gr = hash12(floor(gl_FragCoord.xy / uFx.z));
  vec3 col = uCol * (1.0 + (gr - 0.5) * uFx.y);
  gl_FragColor = vec4(col * a, a);
}`;

class Printer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl', { antialias: true, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL is not available');
    this.gl = gl; this.canvas = canvas; this.world = null;
    this.setup();
  }
  /* Everything that lives on the GPU; run again if the browser drops and restores the context. */
  setup() {
    const gl = this.gl;
    if (!gl.getExtension('OES_standard_derivatives')) throw new Error('Derivatives are not available');
    this.flat = this.program(VERT_SRC, fragSrc(false));
    this.fx = this.program(VERT_SRC, fragSrc(true));
    this.text = this.program(TEXT_VERT, TEXT_FRAG);
    this.staticBuf = gl.createBuffer(); this.dynBuf = gl.createBuffer(); this.textBuf = gl.createBuffer();
    this.dynCap = 0; this.textTex = null;
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.world) this.setWorld(this.world);
  }
  program(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(p, s);
    }
    for (const [i, name] of ['aPos', 'aA', 'aB', 'aG'].entries()) gl.bindAttribLocation(p, i, name);
    gl.bindAttribLocation(p, 0, 'aP');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name.replace('[0]', ''); u[name] = gl.getUniformLocation(p, name); }
    return { p, u };
  }
  setWorld(mesh) {
    const gl = this.gl; this.world = mesh;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.staticBuf);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.a.subarray(0, mesh.n * STRIDE), gl.STATIC_DRAW);
    this.batches = {};
    for (const b of mesh.batches) this.batches[b.name] = b;
  }
  resize(cssW, cssH, scale) {
    const w = Math.max(2, Math.round(cssW * scale)), h = Math.max(2, Math.round(cssH * scale));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.gl.viewport(0, 0, w, h); this.w = w; this.h = h;
  }
  pointers() {
    const gl = this.gl, B = STRIDE * 4;
    for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, B, 0);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, B, 8);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, B, 24);
    gl.vertexAttribPointer(3, 3, gl.FLOAT, false, B, 40);
  }
  use(prog, s) {
    const gl = this.gl, u = prog.u;
    gl.useProgram(prog.p);
    gl.uniform3f(u.uCam, s.camX, s.camY, s.zoom);
    gl.uniform3f(u.uView, s.aspect, s.groundClip, s.shiftClip);
    gl.uniform2f(u.uRes, this.w, this.h);
    gl.uniform4f(u.uWind, s.time, s.wind, s.lean, s.flutter);
    gl.uniform3fv(u.uPal, s.pal); gl.uniform2fv(u.uReg, s.reg); gl.uniform1fv(u.uRev, s.rev);
    gl.uniform4f(u.uFx, s.time, s.grain, s.grainCell, 0);
  }
  /* Draw a list of steps: names of static batches, Mesh objects built this frame, or functions. */
  frame(s, steps) {
    const gl = this.gl;
    gl.clearColor(s.pal[0], s.pal[1], s.pal[2], 1); gl.clear(gl.COLOR_BUFFER_BIT);
    let bound = null, current = null;
    const draw = (b, cull) => {
      if (!b || !b.count) return;
      const prog = b.fx ? this.fx : this.flat;
      if (current !== prog) { this.use(prog, s); current = prog; }
      if (!cull || !b.chunks) { gl.drawArrays(gl.TRIANGLES, b.start, b.count); return; }
      let from = -1, n = 0;                                  // draw runs of chunks that are in view
      for (const c of b.chunks) {
        const pad = s.reach / c[4];
        if (s.camX >= c[2] - pad && s.camX <= c[3] + pad) { if (from < 0) from = c[0]; n += c[1]; }
        else if (from >= 0) { gl.drawArrays(gl.TRIANGLES, from, n); from = -1; n = 0; }
      }
      if (from >= 0) gl.drawArrays(gl.TRIANGLES, from, n);
    };
    for (const step of steps) {
      if (typeof step === 'string') {
        if (bound !== this.staticBuf) { gl.bindBuffer(gl.ARRAY_BUFFER, this.staticBuf); this.pointers(); bound = this.staticBuf; }
        draw(this.batches[step], true);
      } else if (typeof step === 'function') {
        step(); bound = null; current = null;
      } else if (step && step.n) {
        gl.bindBuffer(gl.ARRAY_BUFFER, this.dynBuf);
        const data = step.a.subarray(0, step.n * STRIDE);
        if (data.length > this.dynCap) { this.dynCap = Math.max(data.length * 2, 1 << 16); gl.bufferData(gl.ARRAY_BUFFER, this.dynCap * 4, gl.DYNAMIC_DRAW); }
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
        this.pointers(); bound = this.dynBuf;
        for (const b of step.batches) draw(b, false);
      }
    }
  }
  /* The name is drawn into the print itself, so leaves and petals can pass in front of it. */
  setText(source) {
    const gl = this.gl;
    if (!this.textTex) this.textTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.textTex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  /* rect in clip space [x0,y0,x1,y1]; passes: [{color:[r,g,b], offPx:[x,y]}] */
  drawText(s, rect, passes, wipe) {
    if (!this.textTex) return;
    const gl = this.gl, u = this.text.u;
    gl.useProgram(this.text.p);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.textBuf);
    const [x0, y0, x1, y1] = rect;
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([x0, y0, 0, 1, x1, y0, 1, 1, x1, y1, 1, 0, x0, y0, 0, 1, x1, y1, 1, 0, x0, y1, 0, 0]), gl.DYNAMIC_DRAW);
    for (let i = 1; i < 4; i++) gl.disableVertexAttribArray(i);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.textTex); gl.uniform1i(u.uTex, 0);
    gl.uniform2f(u.uRes, this.w, this.h);
    gl.uniform4f(u.uFx, s.time, s.grain, s.grainCell, 0);
    gl.uniform3f(u.uWipe, wipe[0], wipe[1], wipe[2]);
    for (const pass of passes) {
      gl.uniform3f(u.uCol, pass.color[0], pass.color[1], pass.color[2]);
      gl.uniform2f(u.uOff, pass.offPx[0] * 2 / this.w, pass.offPx[1] * 2 / this.h);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }
}
