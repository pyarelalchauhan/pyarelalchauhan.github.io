"use client";

import { useEffect, useRef, useState } from "react";
import meta from "../../public/hero/block.json";
import { heroBlock } from "../lib/site";

// One street of Azad Market as a point cloud and a surface mesh, read five ways: the tabs change what the points
// show, dragging turns the block, and (with a mouse) a lens shows the other readings of the
// ground under it. The data is baked by scripts/hero/bake_block.py; its layout is described there.

const READINGS = heroBlock.readings;
const ACCESS = 4;
const N_READ = READINGS.length; // scan, street view, classes, instances, access
const BG = [11 / 255, 15 / 255, 18 / 255];
const LENS_R = 74; // CSS px
const HOLD_MS = 6500; // time on one reading while cycling
const SWEEP_MS = 1300;
const PIN_MS = 24000; // after a click, stay on that reading this long
const SPIN = 0.00008; // rad per ms
const INSTANCE_HUES = [
  [86, 180, 233], [230, 159, 0], [0, 158, 115], [240, 228, 66], [204, 121, 167], [213, 94, 0],
  [0, 114, 178], [148, 203, 121], [249, 132, 97], [170, 140, 240], [80, 210, 200], [235, 105, 140],
];

const BG_GLSL = `vec3(${BG.map((v) => v.toFixed(4)).join(",")})`;

// Shared by the points and the mesh: which reading a position shows (the tab, the sweep that
// replaces it, or the lens), and the fade into the background with distance.
const COMMON = `
uniform mat4 uMvp;
uniform vec3 uMin, uSize;
uniform vec2 uView;      // canvas size, CSS px
uniform float uDist;     // camera distance
uniform float uCur, uNext, uSweep;
uniform vec3 uLens;      // x, y (CSS px, y down), radius; radius 0 = off
uniform vec4 uOther;     // the reading in each sector of the lens
uniform float uSectors;  // how many sectors: 3 or 4
uniform vec3 uCut;       // near wall: side (+1 / -1), how much of it is cut (0..1), one metre
float reading(vec3 pos, vec4 p, out float glow) {
  float edge = pos.x - uSweep;
  float m = edge < 0.0 ? uNext : uCur;
  glow = uSweep > 0.0 && uSweep < 1.0 ? smoothstep(0.02, 0.0, abs(edge)) : 0.0;
  vec2 d = vec2(p.x / p.w * 0.5 + 0.5, 0.5 - p.y / p.w * 0.5) * uView - uLens.xy;
  if (uLens.z > 0.0 && dot(d, d) < uLens.z * uLens.z) {
    float s = floor((atan(d.y, d.x) + 3.14159265) / (6.2831853 / uSectors));
    m = s < 0.5 ? uOther.x : (s < 1.5 ? uOther.y : (s < 2.5 ? uOther.z : uOther.w));
    glow = 0.0;
  }
  return m;
}
vec3 fogged(vec3 c, float glow, vec4 p) {
  return mix(c + glow * 0.55, ${BG_GLSL}, clamp((p.w - uDist + 0.2) / 0.9, 0.0, 1.0) * 0.55);
}
// is this position on the wall between the camera and the street?
bool nearWall(vec3 w) {
  return w.z > 0.9 * uCut.z && w.y * uCut.x > 1.0 * uCut.z;
}`;

// Points. Alpha of a colour says what the point is: 0 hidden in that reading, 160 building,
// 191 board (both are walls: the near one is cut away), 230 ground or road, 255 anything else.
// Buildings, ground and road are drawn by the mesh in the readings from Classes on.
const VERT = `
attribute vec3 aPos;
attribute vec4 aC0, aC1, aC2, aC3, aC4;
uniform float uPx;       // point size at distance 1, device px
uniform float uMesh;     // 1 when the mesh is drawn
uniform float uTex;      // 1 when it has its photo texture
varying vec3 vCol;
${COMMON}
void main() {
  vec3 w = uMin + aPos * uSize;
  vec4 p = uMvp * vec4(w, 1.0);
  float glow;
  float m = reading(aPos, p, glow);
  vec4 c = m < 0.5 ? aC0 : (m < 1.5 ? aC1 : (m < 2.5 ? aC2 : (m < 3.5 ? aC3 : aC4)));
  vCol = fogged(c.rgb, glow, p);
  float a = aC0.a;
  bool meshed = uMesh > 0.5 && (m > 1.5 || (uTex > 0.5 && m > 0.5)) && ((a > 0.85 && a < 0.95) || (a > 0.5 && a < 0.7));
  // the near wall dissolves point by point, so the street stays in view
  bool cut = a > 0.5 && a < 0.8 && nearWall(w)
    && fract(sin(dot(aPos, vec3(12.9898, 78.233, 37.719))) * 43758.5453) < uCut.y;
  gl_Position = c.a < 0.5 || cut || meshed ? vec4(2.0, 2.0, 2.0, 1.0) : p;
  gl_PointSize = clamp(uPx / p.w * (m > 3.5 && a < 0.5 ? 1.5 : 1.0), 1.0, 7.0);
}`;

const FRAG = `
precision mediump float;
varying vec3 vCol;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  if (dot(q, q) > 0.25) discard;
  gl_FragColor = vec4(vCol, 1.0);
}`;

// Mesh: ground, road and buildings as surfaces, in Classes, Instances and Access, and in Street
// view once the photo texture is there. A black texel means no photo or scan colour reached it.
const MESH_VERT = `
attribute vec3 aPos;
attribute vec2 aUV;
attribute vec4 aM0, aM1, aM2;
uniform float uTex;      // 1 when the photo texture is loaded
varying vec3 vCol;
varying vec2 vUV;
varying float vShow, vWall, vPhoto, vFog;
${COMMON}
void main() {
  vec3 w = uMin + aPos * uSize;
  vec4 p = uMvp * vec4(w, 1.0);
  float glow;
  float m = reading(aPos, p, glow);
  vec4 c = m < 2.5 ? aM0 : (m < 3.5 ? aM1 : aM2);
  vCol = fogged(c.rgb, glow, p);
  vUV = aUV;
  vPhoto = m > 0.5 && m < 1.5 ? 1.0 : 0.0;
  vFog = clamp((p.w - uDist + 0.2) / 0.9, 0.0, 1.0) * 0.55;
  vShow = m > 1.5 || (uTex > 0.5 && m > 0.5) ? 1.0 : 0.0;
  vWall = c.a < 0.8 && nearWall(w) ? 1.0 : 0.0;
  gl_Position = p;
}`;

const MESH_FRAG = `
precision mediump float;
uniform float uCutK;
uniform sampler2D uAtlas;
varying vec3 vCol;
varying vec2 vUV;
varying float vShow, vWall, vPhoto, vFog;
void main() {
  if (vShow < 0.5) discard;
  // the near wall dissolves pixel by pixel
  if (vWall > 0.5 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < uCutK) discard;
  vec3 c = vCol;
  if (vPhoto > 0.5) {
    vec3 t = texture2D(uAtlas, vUV).rgb;
    c = mix(t.r + t.g + t.b < 0.06 ? vec3(0.07, 0.075, 0.085) : t, ${BG_GLSL}, vFog);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const SHARED = ["uMvp", "uMin", "uSize", "uView", "uDist", "uCur", "uNext", "uSweep", "uLens", "uOther", "uSectors", "uCut"];

type Mat = Float32Array;

function mvp(az: number, el: number, dist: number, aspect: number, fovY: number, target: number[]): Mat {
  // camera on a sphere around the target, z up
  const ce = Math.cos(el), se = Math.sin(el);
  const eye = [target[0] + dist * ce * Math.cos(az), target[1] + dist * ce * Math.sin(az), target[2] + dist * se];
  const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
  const fl = Math.hypot(f[0], f[1], f[2]);
  f[0] /= fl; f[1] /= fl; f[2] /= fl;
  const s = [f[1], -f[0], 0]; // f x up(0,0,1)
  const sl = Math.hypot(s[0], s[1]);
  s[0] /= sl; s[1] /= sl;
  const u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
  const t = 1 / Math.tan(fovY / 2), near = 0.2, far = 12;
  const view = [
    s[0], s[1], s[2], -(s[0] * eye[0] + s[1] * eye[1] + s[2] * eye[2]),
    u[0], u[1], u[2], -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]),
    -f[0], -f[1], -f[2], f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2],
  ];
  const px = t / aspect, pz = (far + near) / (near - far), pw = (2 * far * near) / (near - far);
  // projection * view, column-major
  return new Float32Array([
    px * view[0], t * view[4], pz * view[8], -view[8],
    px * view[1], t * view[5], pz * view[9], -view[9],
    px * view[2], t * view[6], pz * view[10], -view[10],
    px * view[3], t * view[7], pz * view[11] + pw, -view[11],
  ]);
}

/** The five colourings of every point, RGBA; the alpha codes are listed at the point shader. */
function colours(buf: ArrayBuffer) {
  const n = meta.n;
  const rgb = new Uint16Array(buf, 6 * n, n);
  const inten = new Uint8Array(buf, 8 * n, n), fine = new Uint8Array(buf, 9 * n, n);
  const inst = new Uint8Array(buf, 10 * n, n), acc = new Uint8Array(buf, 11 * n, n), shade = new Uint8Array(buf, 12 * n, n);
  const out = READINGS.map(() => new Uint8Array(4 * n));
  const pal = meta.fine_rgb, A = heroBlock.accessLegend.map((c) => hex(c.color));
  const wall = new Set(meta.cut_fine), surface = new Set(meta.surface_fine);
  const put = (o: Uint8Array, j: number, r: number, g: number, b: number, a: number) => {
    o[j] = r > 255 ? 255 : r; o[j + 1] = g > 255 ? 255 : g; o[j + 2] = b > 255 ? 255 : b; o[j + 3] = a;
  };
  for (let i = 0; i < n; i++) {
    const j = 4 * i;
    if (fine[i] === 255) { // drawn only in the Access reading
      const c = A[acc[i] - 1] ?? A[4];
      put(out[4], j, c[0] * 1.1, c[1] * 1.1, c[2] * 1.1, 255);
      continue;
    }
    const g = Math.pow(inten[i] / 255, 0.6), sh = shade[i] / 255;
    const al = surface.has(fine[i]) ? (wall.has(fine[i]) ? 160 : 230) : wall.has(fine[i]) ? 191 : 255;
    const lit = 0.42 + 0.5 * sh + 0.3 * g; // surfaces: mostly the light, a little of the return
    const s = (44 + 230 * Math.sqrt(g)) * (0.72 + 0.28 * sh);
    put(out[0], j, s * 0.95, s, s * 1.06, al);
    if (rgb[i]) { // 5-6-5 bits; darkened a little, the sunlit walls are close to white
      const q = rgb[i], r = (q >> 11) / 31, gr = ((q >> 5) & 63) / 63, b = (q & 31) / 31;
      put(out[1], j, 235 * Math.pow(r, 1.35), 235 * Math.pow(gr, 1.35), 235 * Math.pow(b, 1.35), al);
    } else { // the camera did not see this point: a dark ghost of the scan
      const v = 16 + 44 * g * (0.6 + 0.4 * sh);
      put(out[1], j, v, v, v * 1.1, al);
    }
    const c = pal[fine[i]], lift = fine[i] === 13 ? 30 : 0; // the road is nearly black otherwise
    put(out[2], j, c[0] * lit + lift, c[1] * lit + lift, c[2] * lit + lift, al);
    if (inst[i]) {
      const h = INSTANCE_HUES[(inst[i] * 7) % INSTANCE_HUES.length];
      put(out[3], j, h[0] * lit, h[1] * lit, h[2] * lit, al);
    } else {
      const v = 34 + 70 * g * (0.6 + 0.4 * sh);
      put(out[3], j, v, v, v * 1.06, al);
    }
    if (acc[i]) {
      const a = A[acc[i] - 1], m = 0.5 + 0.3 * g;
      put(out[4], j, a[0] * m, a[1] * m, a[2] * m, al);
    } else {
      const v = (22 + 46 * g) * (0.65 + 0.35 * sh);
      put(out[4], j, v, v, v * 1.08, al);
    }
  }
  return out;
}

/** The mesh's colours in Classes, Instances and Access, RGBA; alpha 160 marks a building. */
function meshColours(buf: ArrayBuffer) {
  const { nv, nt } = meta.mesh, o = 10 * nv + 6 * nt;
  const fine = new Uint8Array(buf, o, nv), inst = new Uint8Array(buf, o + nv, nv);
  const acc = new Uint8Array(buf, o + 2 * nv, nv), shade = new Uint8Array(buf, o + 3 * nv, nv);
  const out = [0, 1, 2].map(() => new Uint8Array(4 * nv));
  const pal = meta.fine_rgb, A = heroBlock.accessLegend.map((c) => hex(c.color)), wall = new Set(meta.cut_fine);
  const put = (k: number, j: number, r: number, g: number, b: number, a: number) => {
    const t = out[k];
    t[j] = r > 255 ? 255 : r; t[j + 1] = g > 255 ? 255 : g; t[j + 2] = b > 255 ? 255 : b; t[j + 3] = a;
  };
  for (let i = 0; i < nv; i++) {
    const j = 4 * i, sh = shade[i] / 255, lit = 0.3 + 0.95 * sh, al = wall.has(fine[i]) ? 160 : 255;
    const c = pal[fine[i]], lift = fine[i] === 13 ? 34 : 0;
    put(0, j, c[0] * lit + lift, c[1] * lit + lift, c[2] * lit + lift, al);
    if (inst[i]) {
      const h = INSTANCE_HUES[(inst[i] * 7) % INSTANCE_HUES.length];
      put(1, j, h[0] * lit * 0.9, h[1] * lit * 0.9, h[2] * lit * 0.9, al);
    } else {
      const v = 30 + 62 * sh;
      put(1, j, v, v, v * 1.06, al);
    }
    if (acc[i]) {
      const a = A[acc[i] - 1], m = 0.45 + 0.5 * sh;
      put(2, j, a[0] * m, a[1] * m, a[2] * m, al);
    } else {
      const v = 16 + 52 * sh;
      put(2, j, v, v, v * 1.08, al);
    }
  }
  return out;
}

/** What the lens shows over reading `m`: the others, without Access, whose rungs and posts mean
 *  little inside a small circle. */
function lensReadings(m: number) {
  return READINGS.map((_, i) => i).filter((i) => i !== m && i !== ACCESS);
}

function hex(h: string) {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}

export default function HeroBlock() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState(2); // Classes first: it is what the poster shows
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [mouse, setMouse] = useState(false);
  const api = useRef<{ go: (m: number, pin: boolean) => void } | null>(null);

  useEffect(() => {
    const cv = canvas.current, box = wrap.current;
    if (!cv || !box) return;
    setMouse(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) { setFailed(true); return; }

    let dead = false, raf = 0, visible = false, loaded = false, started = false;
    let W = 0, H = 0, dpr = 1;
    let az = -1.15, el = 0.5, cur = 2, next = -1, sweepFrom = 0, holdFrom = performance.now(), pinnedUntil = 0;
    let last = performance.now(), dragging = false, lx = 0, ly = 0, idleFrom = 0;
    let pointer: { x: number; y: number } | null = null;

    const size = meta.size, min = meta.min;
    const unit = 1 / size[0]; // the block is 1 long
    const target = [0, 0, 2.6 * unit];

    type Prog = {
      prog: WebGLProgram;
      U: Record<string, WebGLUniformLocation | null>;
      attrs: { loc: number; buf: WebGLBuffer; n: number; type: number }[];
    };
    function program(vs: string, fs: string, extra: string[]): Prog | null {
      const prog = gl!.createProgram()!;
      for (const [type, src] of [[gl!.VERTEX_SHADER, vs], [gl!.FRAGMENT_SHADER, fs]] as const) {
        const sh = gl!.createShader(type)!;
        gl!.shaderSource(sh, src); gl!.compileShader(sh);
        gl!.attachShader(prog, sh);
      }
      gl!.linkProgram(prog);
      if (!gl!.getProgramParameter(prog, gl!.LINK_STATUS)) return null;
      const U: Prog["U"] = {};
      for (const n of [...SHARED, ...extra]) U[n] = gl!.getUniformLocation(prog, n);
      gl!.useProgram(prog);
      gl!.uniform3f(U.uMin, min[0] * unit, min[1] * unit, min[2] * unit);
      gl!.uniform3f(U.uSize, size[0] * unit, size[1] * unit, size[2] * unit);
      return { prog, U, attrs: [] };
    }
    function attrib(pr: Prog, name: string, data: ArrayBufferView, n: number, type: number) {
      const buf = gl!.createBuffer()!;
      gl!.bindBuffer(gl!.ARRAY_BUFFER, buf);
      gl!.bufferData(gl!.ARRAY_BUFFER, data, gl!.STATIC_DRAW);
      pr.attrs.push({ loc: gl!.getAttribLocation(pr.prog, name), buf, n, type });
    }
    // the two programs share the attribute slots, so each draw binds its own
    function use(pr: Prog) {
      gl!.useProgram(pr.prog);
      for (let i = 0; i < 8; i++) gl!.disableVertexAttribArray(i);
      for (const a of pr.attrs) {
        gl!.bindBuffer(gl!.ARRAY_BUFFER, a.buf);
        gl!.enableVertexAttribArray(a.loc);
        gl!.vertexAttribPointer(a.loc, a.n, a.type, true, 0, 0);
      }
    }
    const pts = program(VERT, FRAG, ["uPx", "uMesh", "uTex"]);
    const msh = program(MESH_VERT, MESH_FRAG, ["uCutK", "uTex", "uAtlas"]);
    if (!pts) { setFailed(true); return; }
    let meshOn = false, texOn = false;
    const tris = gl.createBuffer();
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(BG[0], BG[1], BG[2], 1);

    async function load() {
      if (started) return;
      started = true;
      try {
        const r = await fetch(heroBlock.data);
        if (!r.ok) throw new Error(String(r.status));
        const buf = await r.arrayBuffer();
        if (dead) return;
        if (buf.byteLength !== 13 * meta.n) throw new Error("size");
        attrib(pts!, "aPos", new Uint16Array(buf, 0, 3 * meta.n), 3, gl!.UNSIGNED_SHORT);
        colours(buf).forEach((c, i) => attrib(pts!, "aC" + i, c, 4, gl!.UNSIGNED_BYTE));
        loaded = true;
        holdFrom = performance.now();
        setReady(true);
        tick();
      } catch {
        if (!dead) setFailed(true);
        return;
      }
      // the mesh comes second; without it the surfaces stay points
      try {
        if (!msh) return;
        const r = await fetch(heroBlock.mesh);
        if (!r.ok) return;
        const buf = await r.arrayBuffer();
        const { nv, nt } = meta.mesh;
        if (dead || buf.byteLength !== 14 * nv + 6 * nt) return;
        attrib(msh, "aPos", new Uint16Array(buf, 0, 3 * nv), 3, gl!.UNSIGNED_SHORT);
        attrib(msh, "aUV", new Uint16Array(buf, 6 * nv, 2 * nv), 2, gl!.UNSIGNED_SHORT);
        meshColours(buf).forEach((c, i) => attrib(msh, "aM" + i, c, 4, gl!.UNSIGNED_BYTE));
        gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, tris);
        gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, new Uint16Array(buf, 10 * nv, 3 * nt), gl!.STATIC_DRAW);
        meshOn = true;
        tick();
        // and last the photographs projected onto it, for Street view
        const img = new Image();
        img.onload = () => {
          if (dead || Math.max(img.width, img.height) > gl!.getParameter(gl!.MAX_TEXTURE_SIZE)) return;
          gl!.bindTexture(gl!.TEXTURE_2D, gl!.createTexture());
          gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGB, gl!.RGB, gl!.UNSIGNED_BYTE, img);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
          texOn = true;
          tick();
        };
        img.src = heroBlock.atlas;
      } catch {
        /* points only */
      }
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.round(cv!.clientWidth * dpr), h = Math.round(cv!.clientHeight * dpr);
      if (w === W && h === H) return;
      W = cv!.width = w; H = cv!.height = h;
      gl!.viewport(0, 0, W, H);
    }

    function draw(now: number) {
      resize();
      if (!W || !H) return;
      const aspect = W / H, fovY = 0.18; // a long lens: the near end of the street stays in frame
      // far enough that the block fits both ways at this angle: its length across the view when
      // seen from the side, its length up the view when seen from an end
      const sa = Math.abs(Math.sin(az)), ca = Math.abs(Math.cos(az)), tf = Math.tan(fovY / 2);
      const across = 0.5 * sa + 0.13 * ca + 0.04;
      const upward = (0.5 * ca + 0.12 * sa) * Math.sin(el) + 0.09 * Math.cos(el) + 0.03;
      const dist = Math.max(across / (tf * aspect), upward / tf) * 1.06;
      const M = mvp(az, el, dist, aspect, fovY, target);
      let sweep = 0;
      if (next >= 0) {
        const t = Math.min(1, (now - sweepFrom) / SWEEP_MS);
        sweep = t * t * (3 - 2 * t) * 1.04;
        if (t >= 1) { cur = next; next = -1; sweep = 0; holdFrom = now; }
      }
      const side = Math.sin(az), k = Math.min(1, Math.max(0, (Math.abs(side) - 0.12) / 0.3));
      const cutK = k * k * (3 - 2 * k);
      const here = next >= 0 ? next : cur;
      const others = lensReadings(here);
      const on = !!pointer && !dragging;
      if (lens.current) {
        lens.current.style.opacity = on ? "1" : "0";
        if (on) lens.current.style.transform = `translate(${pointer!.x}px,${pointer!.y}px)`;
      }
      const shared = (pr: Prog) => {
        use(pr);
        const U = pr.U;
        gl!.uniformMatrix4fv(U.uMvp, false, M);
        gl!.uniform2f(U.uView, W / dpr, H / dpr);
        gl!.uniform1f(U.uDist, dist);
        gl!.uniform3f(U.uCut, side > 0 ? 1 : -1, cutK, unit);
        gl!.uniform1f(U.uCur, cur);
        gl!.uniform1f(U.uNext, next < 0 ? cur : next);
        gl!.uniform1f(U.uSweep, sweep);
        gl!.uniform4f(U.uOther, others[0], others[1], others[2], others[3] ?? 0);
        gl!.uniform1f(U.uSectors, others.length);
        gl!.uniform3f(U.uLens, on ? pointer!.x : 0, on ? pointer!.y : 0, on ? LENS_R : 0);
      };
      gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
      // the mesh is not in Scan; the lens always holds a reading that has it
      if (meshOn && msh && (on || cur > (texOn ? 0 : 1) || next > (texOn ? 0 : 1))) {
        shared(msh);
        gl!.uniform1f(msh.U.uCutK, cutK);
        gl!.uniform1f(msh.U.uTex, texOn ? 1 : 0);
        gl!.uniform1i(msh.U.uAtlas, 0);
        gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, tris);
        gl!.drawElements(gl!.TRIANGLES, 3 * meta.mesh.nt, gl!.UNSIGNED_SHORT, 0);
      }
      shared(pts!);
      gl!.uniform1f(pts!.U.uPx, (H * 0.0011) / Math.tan(fovY / 2));
      gl!.uniform1f(pts!.U.uMesh, meshOn ? 1 : 0);
      gl!.uniform1f(pts!.U.uTex, texOn ? 1 : 0);
      gl!.drawArrays(gl!.POINTS, 0, meta.n);
    }

    function tick() {
      cancelAnimationFrame(raf);
      if (dead || !loaded) return;
      const now = performance.now(), dt = Math.min(64, now - last);
      last = now;
      const moving = !still && !dragging && !pointer && now - idleFrom > 2500;
      // slower while the street lies across the view, quicker past its ends
      if (moving) az += SPIN * dt * (0.55 + 1.7 * Math.cos(az) * Math.cos(az));
      if (!still && next < 0 && !pointer && !dragging && now > pinnedUntil && now - holdFrom > HOLD_MS) go((cur + 1) % N_READ, false);
      draw(now);
      if (visible && !document.hidden && (moving || next >= 0 || dragging || !still)) raf = requestAnimationFrame(tick);
    }

    function go(m: number, pin: boolean) {
      const now = performance.now();
      if (pin) pinnedUntil = now + PIN_MS;
      if (m === (next >= 0 ? next : cur)) return;
      if (next >= 0) cur = next;
      if (still) { cur = m; next = -1; } else { next = m; sweepFrom = now; }
      setMode(m);
      tick();
    }
    api.current = { go };

    const at = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      dragging = true; lx = e.clientX; ly = e.clientY;
      cv.setPointerCapture(e.pointerId);
      cv.style.cursor = "grabbing";
      tick();
    };
    const move = (e: PointerEvent) => {
      if (dragging) {
        az -= (e.clientX - lx) * 0.006;
        if (e.pointerType === "mouse") el = Math.min(1.25, Math.max(0.2, el + (e.clientY - ly) * 0.004));
        lx = e.clientX; ly = e.clientY;
      }
      pointer = e.pointerType === "mouse" ? at(e) : null;
      tick();
    };
    const up = () => {
      dragging = false; idleFrom = performance.now();
      cv.style.cursor = "grab";
      tick();
    };
    const leave = () => { pointer = null; tick(); };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("pointerleave", leave);

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) { load(); last = performance.now(); tick(); }
    }, { rootMargin: "200px" });
    io.observe(box);
    const ro = new ResizeObserver(() => tick());
    ro.observe(cv);
    const vis = () => { last = performance.now(); tick(); };
    document.addEventListener("visibilitychange", vis);
    const lost = (e: Event) => { e.preventDefault(); setFailed(true); };
    cv.addEventListener("webglcontextlost", lost);

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      io.disconnect(); ro.disconnect();
      document.removeEventListener("visibilitychange", vis);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
      cv.removeEventListener("pointerleave", leave);
      cv.removeEventListener("webglcontextlost", lost);
    };
  }, []);

  const others = lensReadings(mode);
  const step = 360 / others.length;
  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const m = (mode + d + N_READ) % N_READ;
    api.current?.go(m, true);
    (e.currentTarget.children[m] as HTMLElement | undefined)?.focus();
  };

  return (
    <>
      <div ref={wrap} className="relative overflow-hidden rounded-lg bg-[#0b0f12]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={heroBlock.poster}
          alt={failed ? heroBlock.label : ""}
          width={heroBlock.width}
          height={heroBlock.height}
          className={`block aspect-[16/10] h-auto w-full object-cover sm:aspect-[1696/742] ${ready && !failed ? "invisible" : ""}`}
        />
        {!failed && (
          <canvas
            ref={canvas}
            role="img"
            aria-label={heroBlock.label}
            className={`absolute inset-0 h-full w-full cursor-grab touch-pan-y transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}
          />
        )}
        {!failed && (
          <div
            ref={lens}
            aria-hidden="true"
            className="pointer-events-none absolute left-0 top-0 opacity-0 transition-opacity duration-150"
          >
            <svg
              width={2 * LENS_R + 2}
              height={2 * LENS_R + 2}
              viewBox={`${-LENS_R - 1} ${-LENS_R - 1} ${2 * LENS_R + 2} ${2 * LENS_R + 2}`}
              className="absolute"
              style={{ left: -LENS_R - 1, top: -LENS_R - 1 }}
            >
              <g stroke="rgba(255,255,255,.75)" strokeWidth="1" fill="none">
                <circle r={LENS_R} />
                {others.map((_, i) => -180 + i * step).map((a) => (
                  <line
                    key={a}
                    x1={0}
                    y1={0}
                    x2={LENS_R * Math.cos((a * Math.PI) / 180)}
                    y2={LENS_R * Math.sin((a * Math.PI) / 180)}
                    strokeOpacity=".45"
                  />
                ))}
              </g>
            </svg>
            {others.map((_, i) => -180 + (i + 0.5) * step).map((a, i) => (
              <span
                key={a}
                className="absolute whitespace-nowrap rounded bg-black/65 px-1.5 py-0.5 text-[11px] leading-none text-white"
                style={{
                  left: (LENS_R + 8) * Math.cos((a * Math.PI) / 180),
                  top: (LENS_R + 8) * Math.sin((a * Math.PI) / 180),
                  transform: `translate(${Math.abs(a) < 90 ? "0" : "-100%"}, -50%)`,
                  transition: "none",
                }}
              >
                {READINGS[others[i]].name}
              </span>
            ))}
          </div>
        )}
      </div>

      {!failed && (
        <div
          role="tablist"
          aria-label="Reading"
          onKeyDown={onKey}
          className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[13px] sm:gap-x-6 sm:text-sm"
        >
          {READINGS.map((r, i) => (
            <button
              key={r.name}
              type="button"
              role="tab"
              aria-selected={mode === i}
              tabIndex={mode === i ? 0 : -1}
              onClick={() => api.current?.go(i, true)}
              className={
                mode === i
                  ? "font-semibold text-slate-900 dark:text-slate-100"
                  : "text-accent-700 underline underline-offset-4 hover:text-accent-800 dark:text-accent-400"
              }
            >
              {r.name}
            </button>
          ))}
        </div>
      )}

      <figcaption className="mt-3 flex flex-col gap-2 text-sm text-slate-500 dark:text-slate-400">
        <span>
          {heroBlock.caption}
          {!failed && (
            <>
              {" "}Drag to turn it{mouse ? "; hover to see the same ground in the other readings" : ""}.
            </>
          )}{" "}
          <a href={heroBlock.viewerUrl} target="_blank" rel="noopener noreferrer" className="link-underline">
            Explore the scenes
          </a>
          .
        </span>
        {!failed && (
          <p className="min-h-[7.5em] sm:min-h-[4.5em]" aria-live="polite">
            <span className="font-medium text-slate-700 dark:text-slate-200">{READINGS[mode].name}.</span>{" "}
            {READINGS[mode].note}
          </p>
        )}
        <ul className="flex min-h-[1.25rem] flex-wrap gap-x-3 gap-y-1 text-xs">
          {(failed ? heroBlock.classLegend : mode === ACCESS ? heroBlock.accessLegend.slice(0, 4) : mode === 2 ? heroBlock.classLegend : []).map((c) => (
            <li key={c.label} className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full ring-1 ring-black/10 dark:ring-white/25"
                style={{ backgroundColor: c.color }}
              />
              {c.label}
            </li>
          ))}
        </ul>
      </figcaption>
    </>
  );
}
