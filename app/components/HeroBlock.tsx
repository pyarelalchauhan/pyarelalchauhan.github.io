"use client";

import { useEffect, useRef, useState } from "react";
import meta from "../../public/hero/block.json";
import { heroBlock } from "../lib/site";

// One street of Azad Market as a point cloud and a surface mesh, read five ways: the tabs change what the points
// show, dragging turns the block, and (with a mouse) a lens shows the other readings of the
// ground under it. On load the block is drawn along the survey path; in Access three boxes the
// size of the emergency vehicles run the street; a last pass shades every frame by depth. The data is baked by scripts/hero/bake_block.py; its layout is described there.

const READINGS = heroBlock.readings;
const ACCESS = 4;
const N_READ = READINGS.length; // scan, street view, classes, instances, access
const BG = [11 / 255, 15 / 255, 18 / 255];
const LENS_R = 74; // CSS px
const HOLD_MS = 6500; // time on one reading while cycling
const SWEEP_MS = 1300;
const PIN_MS = 24000; // after a click, stay on that reading this long
const SWING = 0.5; // the block swings this far either side of the side view, rad
const SWING_MS = 46000; // there and back
const DRIVE_MS = 17000; // one run down the street at eye height
const EYE = 1.7; // metres above the road
const PICK_R = 6; // CSS px: how near the pointer a point must be to be named
const BUILD_MS = 4200; // the block drawn along the survey path, once, on load
const RED = [240, 52, 44]; // a vehicle where it does not fit; redder than the legend's orange, to tell it from the ambulance
// The room each vehicle needs, metres: passage width and clearance height are the access
// pipeline's thresholds; the lengths are typical and only for drawing.
const VEHICLES = [
  { cls: 1, dim: [5.5, 3.0, 3.5] }, // ambulance
  { cls: 2, dim: [8.5, 3.5, 4.5] }, // fire truck
  { cls: 3, dim: [11, 3.5, 5.0] }, // aerial appliance
];
const DRIVE = 0.0062; // metres per ms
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
uniform float uBuild;    // how far along x the block is drawn yet; above 1.2 = all of it
uniform float uPick;     // the object under the pointer (its id / 255), 0 = none
attribute float aInst;
float picked() { return uPick > 0.0 && abs(aInst - uPick) < 0.002 ? 1.0 : 0.0; }
// the scan line: bright at its front, fading behind it
float trail(float e) { return e < 0.0 ? exp(e * 45.0) : 0.0; }
float reading(vec3 pos, vec4 p, out float glow) {
  float edge = pos.x - uSweep;
  float m = edge < 0.0 ? uNext : uCur;
  glow = (uSweep > 0.0 ? trail(edge) : 0.0) + (uBuild < 1.2 ? trail(pos.x - uBuild) : 0.0);
  vec2 d = vec2(p.x / p.w * 0.5 + 0.5, 0.5 - p.y / p.w * 0.5) * uView - uLens.xy;
  if (uLens.z > 0.0 && dot(d, d) < uLens.z * uLens.z) {
    float s = floor((atan(d.y, d.x) + 3.14159265) / (6.2831853 / uSectors));
    m = s < 0.5 ? uOther.x : (s < 1.5 ? uOther.y : (s < 2.5 ? uOther.z : uOther.w));
    glow = 0.0;
  }
  return m;
}
vec3 fogged(vec3 c, float glow, vec4 p) {
  return mix(c + glow * vec3(0.34, 0.66, 0.8), ${BG_GLSL}, clamp((p.w - uDist + 0.2) / 0.9, 0.0, 1.0) * 0.55);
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
uniform float uMaxPx;    // largest point, device px
varying vec3 vCol;
${COMMON}
void main() {
  vec3 w = uMin + aPos * uSize;
  // a point just drawn flies out from the scanner, 2 m above the road
  float b = uBuild < 1.2 ? trail(aPos.x - uBuild) : 0.0;
  w = mix(w, vec3(uMin.x + uBuild * uSize.x, 0.0, 2.2 * uCut.z), b * b * b * 0.8);
  vec4 p = uMvp * vec4(w, 1.0);
  float glow;
  float m = reading(aPos, p, glow);
  vec4 c = m < 0.5 ? aC0 : (m < 1.5 ? aC1 : (m < 2.5 ? aC2 : (m < 3.5 ? aC3 : aC4)));
  float a = aC0.a, hi = picked();
  vCol = fogged(c.rgb * (1.0 + 0.45 * hi) + 0.1 * hi, glow, p);
  bool meshed = uMesh > 0.5 && (m > 1.5 || (uTex > 0.5 && m > 0.5)) && ((a > 0.85 && a < 0.95) || (a > 0.5 && a < 0.7));
  // the near wall dissolves point by point, so the street stays in view
  bool cut = a > 0.5 && a < 0.8 && nearWall(w)
    && fract(sin(dot(aPos, vec3(12.9898, 78.233, 37.719))) * 43758.5453) < uCut.y;
  gl_Position = c.a < 0.5 || cut || meshed || aPos.x > uBuild ? vec4(2.0, 2.0, 2.0, 1.0) : p;
  gl_PointSize = clamp(uPx / p.w * (m > 3.5 && a < 0.5 ? 1.5 : 1.0) * (1.0 + glow), 1.0, uMaxPx);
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
varying float vShow, vWall, vPhoto, vFog, vHi;
${COMMON}
void main() {
  vec3 w = uMin + aPos * uSize;
  vec4 p = uMvp * vec4(w, 1.0);
  float glow;
  float m = reading(aPos, p, glow);
  vec4 c = m < 2.5 ? aM0 : (m < 3.5 ? aM1 : aM2);
  vHi = picked();
  vCol = fogged(c.rgb * (1.0 + 0.6 * vHi) + 0.14 * vHi, glow, p);
  vUV = aUV;
  vPhoto = m > 0.5 && m < 1.5 ? 1.0 : 0.0;
  vFog = clamp((p.w - uDist + 0.2) / 0.9, 0.0, 1.0) * 0.55;
  vShow = (m > 1.5 || (uTex > 0.5 && m > 0.5)) && aPos.x < uBuild ? 1.0 : 0.0;
  vWall = c.a < 0.8 && nearWall(w) ? 1.0 : 0.0;
  gl_Position = p;
}`;

const MESH_FRAG = `
precision mediump float;
uniform float uCutK;
uniform sampler2D uAtlas;
varying vec3 vCol;
varying vec2 vUV;
varying float vShow, vWall, vPhoto, vFog, vHi;
void main() {
  if (vShow < 0.5) discard;
  // the near wall dissolves pixel by pixel
  if (vWall > 0.5 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < uCutK) discard;
  vec3 c = vCol;
  if (vPhoto > 0.5) {
    vec3 t = texture2D(uAtlas, vUV).rgb;
    c = mix((t.r + t.g + t.b < 0.06 ? vec3(0.07, 0.075, 0.085) : t) * (1.0 + 0.5 * vHi) + 0.1 * vHi, ${BG_GLSL}, vFog);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

// The vehicles of the Access reading: a box each, its edges drawn solid and its faces faint.
const BOX_VERT = `
attribute vec3 aBox;
uniform mat4 uMvp;
uniform vec3 uMin, uSize;
uniform vec3 uC, uDim;   // centre of the base, and length, width, height
uniform vec2 uAxis;      // heading
varying vec3 vB;
varying float vX;
void main() {
  vec3 l = aBox * uDim;
  vec3 w = uC + vec3(l.x * uAxis.x - l.y * uAxis.y, l.x * uAxis.y + l.y * uAxis.x, l.z);
  vX = (w.x - uMin.x) / uSize.x;
  vB = aBox;
  gl_Position = uMvp * vec4(w, 1.0);
}`;

const BOX_FRAG = `
precision mediump float;
uniform vec4 uColor;
uniform vec3 uDimM;      // the box in metres
uniform vec2 uView;
uniform float uDpr, uCur, uNext, uSweep, uFace;
uniform vec3 uLens;
varying vec3 vB;
varying float vX;
void main() {
  // only where the block shows Access: not past the sweep, not inside the lens
  if ((vX < uSweep ? uNext : uCur) < ${ACCESS - 0.5}) discard;
  vec2 d = vec2(gl_FragCoord.x / uDpr, uView.y - gl_FragCoord.y / uDpr) - uLens.xy;
  if (uLens.z > 0.0 && dot(d, d) < uLens.z * uLens.z) discard;
  // distance to the box's edges: on a face one of these is 0, near an edge two are small
  vec3 e = vec3(0.5 - abs(vB.x), 0.5 - abs(vB.y), min(vB.z, 1.0 - vB.z)) * uDimM;
  float mid = e.x + e.y + e.z - min(e.x, min(e.y, e.z)) - max(e.x, max(e.y, e.z));
  float line = 1.0 - smoothstep(0.1, 0.24, mid);
  gl_FragColor = vec4(uColor.rgb * (0.85 + 0.45 * line), uColor.a * mix(uFace, 1.0, line));
}`;

// Last pass: the frame is drawn to a texture, and each pixel is darkened by how far it lies
// behind its neighbours (eye-dome lighting), which is what gives a point cloud its edges.
const POST_VERT = `
attribute vec2 aP;
varying vec2 vUV;
void main() { vUV = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }`;

const POST_FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform sampler2D uColor, uDepth;
uniform vec2 uStep;      // the sampling radius, in texture coordinates
uniform vec3 uNF;        // near, far, one metre
uniform float uRef;      // a depth step counts as if seen from this far, metres
varying vec2 vUV;
float metres(vec2 uv) {
  float d = texture2D(uDepth, uv).r;
  return d >= 1.0 ? -1.0 : uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)) / uNF.z;
}
void main() {
  vec3 c = texture2D(uColor, vUV).rgb;
  float z = metres(vUV);
  if (z > 0.0) {
    float r = 0.0, n;
    n = metres(vUV + uStep * vec2(1.0, 0.0)); if (n > 0.0) r += clamp((z - n) / z * uRef, 0.0, 2.5);
    n = metres(vUV + uStep * vec2(-1.0, 0.0)); if (n > 0.0) r += clamp((z - n) / z * uRef, 0.0, 2.5);
    n = metres(vUV + uStep * vec2(0.0, 1.0)); if (n > 0.0) r += clamp((z - n) / z * uRef, 0.0, 2.5);
    n = metres(vUV + uStep * vec2(0.0, -1.0)); if (n > 0.0) r += clamp((z - n) / z * uRef, 0.0, 2.5);
    n = metres(vUV + uStep * vec2(0.7, 0.7)); if (n > 0.0) r += clamp((z - n) / z * uRef, 0.0, 2.5);
    n = metres(vUV + uStep * vec2(-0.7, 0.7)); if (n > 0.0) r += clamp((z - n) / z * uRef, 0.0, 2.5);
    n = metres(vUV + uStep * vec2(0.7, -0.7)); if (n > 0.0) r += clamp((z - n) / z * uRef, 0.0, 2.5);
    n = metres(vUV + uStep * vec2(-0.7, -0.7)); if (n > 0.0) r += clamp((z - n) / z * uRef, 0.0, 2.5);
    c *= 0.35 + 0.65 * exp(-r * 0.125 * EDL_K);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const SHARED = ["uMvp", "uMin", "uSize", "uView", "uDist", "uCur", "uNext", "uSweep", "uLens", "uOther", "uSectors", "uCut", "uBuild", "uPick"];

type Mat = Float32Array;

/** Projection * view for a camera at `eye` looking along the unit vector `f`, z up. */
function mvp(eye: number[], f: number[], aspect: number, fovY: number, near: number, far: number): Mat {
  const s = [f[1], -f[0], 0]; // f x up(0,0,1)
  const sl = Math.hypot(s[0], s[1]);
  s[0] /= sl; s[1] /= sl;
  const u = [s[1] * f[2] - s[2] * f[1], s[2] * f[0] - s[0] * f[2], s[0] * f[1] - s[1] * f[0]];
  const t = 1 / Math.tan(fovY / 2);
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
  const xyz = new Uint16Array(buf, 0, 3 * n);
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
    } else if (fine[i] === WIRE && overLane(xyz, i)) {
      // a wire over the lane: the colour of the largest vehicle that clears it
      const h = meta.min[2] + (xyz[3 * i + 2] / 65535) * meta.size[2] - centre(meta.min[0] + (xyz[3 * i] / 65535) * meta.size[0]).z;
      const k = h < VEHICLES[0].dim[2] ? 0 : h < VEHICLES[1].dim[2] ? 1 : h < VEHICLES[2].dim[2] ? 2 : 3;
      const a = A[k], m = k === 3 ? 0.5 : 1.1;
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

const WIRE = meta.fine_names.indexOf("Wire");
/** Is point i within half the widest vehicle of the centerline? */
function overLane(xyz: Uint16Array, i: number) {
  const x = meta.min[0] + (xyz[3 * i] / 65535) * meta.size[0], y = meta.min[1] + (xyz[3 * i + 1] / 65535) * meta.size[1];
  return Math.abs(y - centre(x).y) < VEHICLES[2].dim[1] / 2;
}

/** What the lens shows over reading `m`: the others, without Access, whose rungs and posts mean
 *  little inside a small circle. */
function lensReadings(m: number) {
  return READINGS.map((_, i) => i).filter((i) => i !== m && i !== ACCESS);
}

// The street's centerline, for the vehicles and the drive. It wanders by the width of a parked
// scooter, so across the street it is smoothed.
const ST = meta.stations;
const LANE = ST.map((_, i) => {
  const w = ST.slice(Math.max(0, i - 5), i + 6);
  return w.reduce((t, q) => t + q[1], 0) / w.length;
});
/** The centerline at x (metres): across, up, and heading. */
function centre(x: number) {
  let i = 0;
  while (i < ST.length - 2 && ST[i + 1][0] < x) i++;
  const a = ST[i], b = ST[i + 1], t = Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0])));
  const j = Math.max(1, Math.min(ST.length - 2, i));
  return {
    y: LANE[i] + (LANE[i + 1] - LANE[i]) * t,
    z: a[2] + (b[2] - a[2]) * t,
    h: Math.atan2(LANE[j + 1] - LANE[j - 1], ST[j + 1][0] - ST[j - 1][0]),
  };
}

// where the Access reading's two numbers were measured, metres
const MARKS = [meta.access.min_width_at, meta.access.min_clearance_at];
const MARK_TEXT = [
  `Narrowest: ${meta.access.min_width_m.toFixed(2)} m`,
  `Lowest ${meta.access.min_clearance_class.toLowerCase()}: ${meta.access.min_clearance_m.toFixed(2)} m`,
];

function hex(h: string) {
  return [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
}

export default function HeroBlock() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const tag = useRef<HTMLSpanElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const marks = useRef<(HTMLDivElement | null)[]>([]);
  const [mode, setMode] = useState(0); // the scan first: the block is drawn as the scanner went
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [mouse, setMouse] = useState(false);
  const [driving, setDriving] = useState(false);
  const [compare, setCompare] = useState(false);
  const api = useRef<{ go: (m: number, pin: boolean) => void; drive: () => void; lens: () => void } | null>(null);

  useEffect(() => {
    const cv = canvas.current, box = wrap.current;
    if (!cv || !box) return;
    setMouse(window.matchMedia("(hover: hover) and (pointer: fine)").matches);
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) { setFailed(true); return; }

    let dead = false, raf = 0, visible = false, loaded = false, started = false;
    let W = 0, H = 0, dpr = 1;
    let az = -1.15, el = 0.5, side0 = -Math.PI / 2, phase = Math.asin((-1.15 + Math.PI / 2) / SWING), cur = 0, next = -1, buildFrom = -1, sweepFrom = 0, holdFrom = performance.now(), pinnedUntil = 0;
    let last = performance.now(), dragging = false, lx = 0, ly = 0, idleFrom = 0;
    let pointer: { x: number; y: number } | null = null;
    let xyz: Uint16Array | null = null, fineOf: Uint8Array | null = null, instOf: Uint8Array | null = null;
    let picked = "", pickedInst = 0;
    let lensOn = false, lensTouch = false; // the lens is on; a finger is holding it
    let drive = false, driveT = 0, driveK = 0, yaw = 0, pitch = 0; // the run down the street, and how far the camera has gone over to it
    const walls = new Set(meta.cut_fine);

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
    const pts = program(VERT, FRAG, ["uPx", "uMesh", "uTex", "uMaxPx"]);
    const msh = program(MESH_VERT, MESH_FRAG, ["uCutK", "uTex", "uAtlas"]);
    if (!pts) { setFailed(true); return; }
    let meshOn = false, texOn = false;
    const tris = gl.createBuffer();
    let atlas: WebGLTexture | null = null;

    // the vehicles: a unit box, and the street's centerline to drive it along
    const veh = program(BOX_VERT, BOX_FRAG, ["uC", "uDim", "uAxis", "uColor", "uDimM", "uDpr", "uFace"]);
    if (veh) {
      const v: number[] = [];
      for (let ax = 0; ax < 3; ax++) for (const s of [0, 1]) {
        const q = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
        for (const [a, b] of q) {
          const c = [0, 0, 0];
          c[ax] = s; c[(ax + 1) % 3] = a; c[(ax + 2) % 3] = b;
          v.push(c[0] - 0.5, c[1] - 0.5, c[2]);
        }
      }
      attrib(veh, "aBox", new Float32Array(v), 3, gl.FLOAT);
    }
    const x0 = ST[0][0], x1 = ST[ST.length - 1][0];
    const colourOf = VEHICLES.map((v) => hex(heroBlock.accessLegend[v.cls].color));
    const red = VEHICLES.map(() => 0); // how red each vehicle is now, 0..1

    // the frame goes to a texture first when the depth can be read back, for the last pass
    const post = gl.getExtension("WEBGL_depth_texture") ? program(POST_VERT, POST_FRAG.replace(/EDL_K/g, "1.1"), ["uColor", "uDepth", "uStep", "uNF", "uRef"]) : null;
    let fbo: WebGLFramebuffer | null = null, fboOk = false;
    const colourTex = post ? gl.createTexture() : null, depthTex = post ? gl.createTexture() : null;
    if (post) {
      attrib(post, "aP", new Float32Array([-1, -1, 3, -1, -1, 3]), 2, gl.FLOAT);
      fbo = gl.createFramebuffer();
      for (const t of [colourTex, depthTex]) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
    }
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
        xyz = new Uint16Array(buf, 0, 3 * meta.n);
        fineOf = new Uint8Array(buf, 9 * meta.n, meta.n);
        instOf = new Uint8Array(buf, 10 * meta.n, meta.n);
        attrib(pts!, "aInst", instOf, 1, gl!.UNSIGNED_BYTE);
        attrib(pts!, "aPos", xyz, 3, gl!.UNSIGNED_SHORT);
        colours(buf).forEach((c, i) => attrib(pts!, "aC" + i, c, 4, gl!.UNSIGNED_BYTE));
        loaded = true;
        holdFrom = performance.now();
        if (!still) buildFrom = holdFrom;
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
        attrib(msh, "aInst", new Uint8Array(buf, 10 * nv + 6 * nt + nv, nv), 1, gl!.UNSIGNED_BYTE);
        gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, tris);
        gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, new Uint16Array(buf, 10 * nv, 3 * nt), gl!.STATIC_DRAW);
        meshOn = true;
        tick();
        // and last the photographs projected onto it, for Street view
        const img = new Image();
        img.onload = () => {
          if (dead || Math.max(img.width, img.height) > gl!.getParameter(gl!.MAX_TEXTURE_SIZE)) return;
          atlas = gl!.createTexture();
          gl!.bindTexture(gl!.TEXTURE_2D, atlas);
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
      if (!fbo || !W || !H) return;
      gl!.bindTexture(gl!.TEXTURE_2D, colourTex);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, W, H, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
      gl!.bindTexture(gl!.TEXTURE_2D, depthTex);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.DEPTH_COMPONENT, W, H, 0, gl!.DEPTH_COMPONENT, gl!.UNSIGNED_INT, null);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, fbo);
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, colourTex, 0);
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.DEPTH_ATTACHMENT, gl!.TEXTURE_2D, depthTex, 0);
      fboOk = gl!.checkFramebufferStatus(gl!.FRAMEBUFFER) === gl!.FRAMEBUFFER_COMPLETE;
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    }

    /** The point under the pointer, nearest the camera: its class and its height above the road. */
    function pick(M: Mat, px: number, py: number, side: number, cutK: number) {
      pickedInst = 0;
      if (!xyz || !fineOf) return "";
      const w2 = W / dpr / 2, h2 = H / dpr / 2;
      const kx = (size[0] * unit) / 65535, ky = (size[1] * unit) / 65535, kz = (size[2] * unit) / 65535;
      const ox = min[0] * unit, oy = min[1] * unit, oz = min[2] * unit;
      let best = -1, bw = 1e9;
      for (let i = 0, n = meta.n_cloud; i < n; i++) {
        const x = ox + xyz[3 * i] * kx, y = oy + xyz[3 * i + 1] * ky, z = oz + xyz[3 * i + 2] * kz;
        const w = M[3] * x + M[7] * y + M[11] * z + M[15];
        if (w >= bw || w <= 0) continue;
        const dx = ((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) * w2 - px;
        if (dx > PICK_R || dx < -PICK_R) continue;
        const dy = (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) * h2 - py;
        if (dx * dx + dy * dy > PICK_R * PICK_R) continue;
        if (cutK > 0.5 && walls.has(fineOf[i]) && z > 0.9 * unit && y * side > unit) continue; // the wall cut away
        best = i; bw = w;
      }
      if (best < 0) return "";
      pickedInst = instOf ? instOf[best] : 0;
      const name = meta.fine_names[fineOf[best]];
      const x = (ox + xyz[3 * best] * kx) / unit, up = (oz + xyz[3 * best + 2] * kz) / unit - centre(x).z;
      const flat = meta.surface_fine.includes(fineOf[best]);
      return !flat && up > 0.6 ? `${name} · ${up.toFixed(1)} m above the road` : name;
    }

    function vehicles(now: number, dt: number, M: Mat, on: boolean, lensR: number, sweep: number, inside: boolean, camX: number) {
      if (!veh) return;
      use(veh);
      const U = veh.U;
      gl!.uniformMatrix4fv(U.uMvp, false, M);
      gl!.uniform2f(U.uView, W / dpr, H / dpr);
      gl!.uniform1f(U.uDpr, dpr);
      gl!.uniform1f(U.uCur, cur);
      gl!.uniform1f(U.uNext, next < 0 ? cur : next);
      gl!.uniform1f(U.uSweep, sweep);
      gl!.uniform1f(U.uFace, inside ? 0.05 : 0.3);
      gl!.uniform3f(U.uLens, on ? pointer!.x : 0, on ? pointer!.y : 0, on ? lensR : 0);
      gl!.enable(gl!.BLEND);
      gl!.blendFuncSeparate(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA, gl!.ZERO, gl!.ONE);
      gl!.depthMask(false);
      // a convoy that loops: each vehicle enters at one end and leaves at the other
      const lead = 8, loop = x1 - x0 + 2 * lead, t = still ? 0.42 * loop : now * DRIVE;
      VEHICLES.forEach((v, i) => {
        const [L, Wd, Ht] = v.dim;
        // on the drive there is one, the fire truck, and the camera rides in it
        if (inside && i !== 1) return;
        const x = inside ? camX + L / 2 - 3 : x0 - lead + ((t + (i * loop) / VEHICLES.length) % loop);
        const c = centre(x);
        // it fits where every station under it has its class or a better one
        let fits = true;
        for (const s of ST) if (Math.abs(s[0] - x) <= L / 2 && (s[3] < v.cls || s[3] > 3)) fits = false;
        red[i] = still ? (fits ? 0 : 1) : Math.min(1, Math.max(0, red[i] + (fits ? -1 : 1) * dt / 220));
        const k = red[i], col = colourOf[i].map((q, j) => (q + (RED[j] - q) * k) / 255);
        const fade = inside ? 1 : Math.min(1, Math.max(0, (x - x0 + L / 2) / 4), Math.max(0, (x1 - x + L / 2) / 4));
        gl!.uniform3f(U.uC, x * unit, c.y * unit, (c.z + 0.1) * unit);
        gl!.uniform3f(U.uDim, L * unit, Wd * unit, Ht * unit);
        gl!.uniform3f(U.uDimM, L, Wd, Ht);
        gl!.uniform2f(U.uAxis, Math.cos(c.h), Math.sin(c.h));
        gl!.uniform4f(U.uColor, col[0] * 1.3, col[1] * 1.3, col[2] * 1.3, fade);
        gl!.drawArrays(gl!.TRIANGLES, 0, 36);
      });
      gl!.depthMask(true);
      gl!.disable(gl!.BLEND);
    }

    function draw(now: number, dt: number) {
      resize();
      if (!W || !H) return;
      const aspect = W / H, fovO = 0.18; // a long lens: the near end of the street stays in frame
      // far enough that the block fits both ways at this angle: its length across the view when
      // seen from the side, its length up the view when seen from an end
      const sa = Math.abs(Math.sin(az)), ca = Math.abs(Math.cos(az)), tf = Math.tan(fovO / 2);
      const across = 0.5 * sa + 0.13 * ca + 0.04;
      const upward = (0.5 * ca + 0.12 * sa) * Math.sin(el) + 0.09 * Math.cos(el) + 0.03;
      const dist = Math.max(across / (tf * aspect), upward / tf) * 1.06;
      // the camera outside, on a sphere around the block
      const ce = Math.cos(el);
      const eye = [target[0] + dist * ce * Math.cos(az), target[1] + dist * ce * Math.sin(az), target[2] + dist * Math.sin(el)];
      const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
      // and the one on the drive, at eye height on the centerline; the view goes from one to the other
      if (drive) {
        driveT += dt / DRIVE_MS;
        if (driveT >= 1) { drive = false; setDriving(false); idleFrom = now; holdFrom = now; }
      }
      driveK = Math.min(1, Math.max(0, driveK + ((drive ? 1 : -1) * dt) / 1300));
      const kk = driveK * driveK * (3 - 2 * driveK);
      const camX = x0 + 2 + Math.min(1, driveT) * (x1 - x0 - 6);
      if (kk > 0) {
        const c = centre(camX), h = Math.atan2(centre(camX + 4).y - centre(camX - 4).y, 8) + yaw, cp = Math.cos(pitch);
        const eD = [camX * unit, c.y * unit, (c.z + EYE) * unit], fD = [Math.cos(h) * cp, Math.sin(h) * cp, Math.sin(pitch)];
        // on the way in it keeps looking at the block: the point it looks at slides from the
        // block's middle to a spot ahead on the street
        for (let i = 0; i < 3; i++) {
          eye[i] += (eD[i] - eye[i]) * kk;
          f[i] = target[i] + (eD[i] + fD[i] * 0.25 - target[i]) * kk - eye[i];
        }
      }
      const fl = Math.hypot(f[0], f[1], f[2]);
      f[0] /= fl; f[1] /= fl; f[2] /= fl;
      const fovY = fovO + (0.92 - fovO) * kk;
      const away = Math.hypot(eye[0] - target[0], eye[1] - target[1], eye[2] - target[2]);
      const near = Math.max(0.004, away - 0.9), far = away + 0.9; // tight, so the depth is fine-grained
      const fogFrom = dist + (0.3 - dist) * kk;
      const M = mvp(eye, f, aspect, fovY, near, far);
      let build = 2;
      if (buildFrom >= 0) {
        build = ((now - buildFrom) / BUILD_MS) * 1.2;
        if (build >= 1.2) { build = 2; buildFrom = -1; holdFrom = now; }
      }
      let sweep = 0;
      if (next >= 0) {
        const t = Math.min(1, (now - sweepFrom) / SWEEP_MS);
        sweep = t * t * (3 - 2 * t) * 1.12; // past the end, so the line's trail leaves too
        if (t >= 1) { cur = next; next = -1; sweep = 0; holdFrom = now; }
      }
      const side = Math.sin(az), k = Math.min(1, Math.max(0, (Math.abs(side) - 0.12) / 0.3));
      const cutK = k * k * (3 - 2 * k) * (1 - kk); // nothing is cut away on the drive
      const here = next >= 0 ? next : cur;
      const others = lensReadings(here);
      // hovering names and lights up what is under the pointer; the lens is extra, on its button,
      // and not on the drive
      const hover = !!pointer && !dragging;
      const on = hover && lensOn && driveK === 0;
      if (lens.current) {
        lens.current.style.opacity = hover ? "1" : "0";
        if (hover) lens.current.style.transform = `translate(${pointer!.x}px,${pointer!.y}px)`;
      }
      const lensR = Math.min(LENS_R, (H / dpr) * 0.24); // smaller in a short frame
      if (ring.current) {
        ring.current.style.opacity = on ? "1" : "0";
        ring.current.style.transform = `scale(${(lensR / LENS_R).toFixed(3)})`;
      }
      if (tag.current) {
        // under the lens, or above it in the lower half of the frame, clear of the buttons
        tag.current.style.top = `${!on ? 16 : hover && pointer!.y > H / dpr / 2 ? -lensR - 40 : lensR + 22}px`;
        const key = hover ? `${pointer!.x},${pointer!.y},${az.toFixed(4)},${el.toFixed(4)},${W},${driveK},${driveT},${yaw},${pitch}` : "";
        if (key !== picked) {
          picked = key;
          pickedInst = 0;
          const t = hover ? pick(M, pointer!.x, pointer!.y, side > 0 ? 1 : -1, cutK) : "";
          tag.current.textContent = t;
          tag.current.style.opacity = t ? "1" : "0";
        }
      }
      // the two numbers of the Access reading, pinned where they were measured
      MARKS.forEach((q, i) => {
        const e = marks.current[i];
        if (!e) return;
        const x = q[0] * unit, y = q[1] * unit, z = q[2] * unit;
        const w = M[3] * x + M[7] * y + M[11] * z + M[15];
        const sx = ((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) * (W / dpr / 2);
        const sy = (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) * (H / dpr / 2);
        const shows = w > 0 && ((q[0] - min[0]) / size[0] < sweep ? next : cur) === ACCESS
          && !(on && Math.hypot(sx - pointer!.x, sy - pointer!.y) < lensR + 30);
        e.style.opacity = shows ? "1" : "0";
        e.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
      });
      const shared = (pr: Prog) => {
        use(pr);
        const U = pr.U;
        gl!.uniformMatrix4fv(U.uMvp, false, M);
        gl!.uniform2f(U.uView, W / dpr, H / dpr);
        gl!.uniform1f(U.uDist, fogFrom);
        gl!.uniform1f(U.uPick, pickedInst / 255);
        gl!.uniform3f(U.uCut, side > 0 ? 1 : -1, cutK, unit);
        gl!.uniform1f(U.uCur, cur);
        gl!.uniform1f(U.uNext, next < 0 ? cur : next);
        gl!.uniform1f(U.uSweep, sweep);
        gl!.uniform1f(U.uBuild, build);
        gl!.uniform4f(U.uOther, others[0], others[1], others[2], others[3] ?? 0);
        gl!.uniform1f(U.uSectors, others.length);
        gl!.uniform3f(U.uLens, on ? pointer!.x : 0, on ? pointer!.y : 0, on ? lensR : 0);
      };
      const toTex = !!post && fboOk;
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, toTex ? fbo : null);
      gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, atlas);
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
      gl!.uniform1f(pts!.U.uPx, ((H * 0.0011) / Math.tan(fovY / 2)) * (1 - 0.3 * kk));
      gl!.uniform1f(pts!.U.uMaxPx, 7 + 5 * kk * dpr);
      gl!.uniform1f(pts!.U.uMesh, meshOn ? 1 : 0);
      gl!.uniform1f(pts!.U.uTex, texOn ? 1 : 0);
      gl!.drawArrays(gl!.POINTS, 0, meta.n);
      if (cur === ACCESS || next === ACCESS) vehicles(now, dt, M, on, lensR, sweep, kk > 0.5, camX);
      if (!toTex) return;
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
      gl!.disable(gl!.DEPTH_TEST);
      use(post!);
      gl!.bindTexture(gl!.TEXTURE_2D, colourTex);
      gl!.activeTexture(gl!.TEXTURE1);
      gl!.bindTexture(gl!.TEXTURE_2D, depthTex);
      gl!.activeTexture(gl!.TEXTURE0);
      gl!.uniform1i(post!.U.uColor, 0);
      gl!.uniform1i(post!.U.uDepth, 1);
      gl!.uniform2f(post!.U.uStep, (1.4 * dpr) / W, (1.4 * dpr) / H);
      gl!.uniform3f(post!.U.uNF, near, far, unit);
      gl!.uniform1f(post!.U.uRef, (away / unit) * (1 - kk) + 14 * kk);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      gl!.enable(gl!.DEPTH_TEST);
    }

    function tick() {
      cancelAnimationFrame(raf);
      if (dead || !loaded) return;
      const now = performance.now(), dt = Math.min(64, now - last);
      last = now;
      const moving = !still && !drive && driveK === 0 && !dragging && !pointer && now - idleFrom > 2500;
      // a slow swing either side of the side view, where the street fills the frame
      if (moving) {
        phase += (dt * 2 * Math.PI) / SWING_MS;
        az += (side0 + SWING * Math.sin(phase) - az) * Math.min(1, dt / 700);
      }
      if (!still && !drive && next < 0 && buildFrom < 0 && !pointer && !dragging && now > pinnedUntil && now - holdFrom > (cur === ACCESS ? 1.6 : 1) * HOLD_MS) go((cur + 1) % N_READ, false);
      draw(now, dt);
      if (visible && !document.hidden && (moving || next >= 0 || dragging || drive || driveK > 0 || !still)) raf = requestAnimationFrame(tick);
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
    function toggleDrive() {
      drive = !drive;
      if (drive) {
        if (driveK === 0) driveT = 0;
        yaw = 0; pitch = 0.05; buildFrom = -1;
      } else idleFrom = performance.now();
      setDriving(drive);
      tick();
    }
    function toggleLens() {
      lensOn = !lensOn;
      // without a mouse the lens starts in the middle, and a finger on the figure moves it
      if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) {
        pointer = lensOn ? { x: W / dpr / 2, y: H / dpr / 2 } : null;
        cv!.style.touchAction = lensOn ? "none" : "";
      }
      setCompare(lensOn);
      tick();
    }
    api.current = { go, drive: toggleDrive, lens: toggleLens };

    const at = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const down = (e: PointerEvent) => {
      // with the lens on, a finger moves the lens and does not turn the block
      if (lensOn && !drive && e.pointerType !== "mouse") { lensTouch = true; pointer = at(e); tick(); return; }
      dragging = true; lx = e.clientX; ly = e.clientY;
      cv.setPointerCapture(e.pointerId);
      cv.style.cursor = "grabbing";
      tick();
    };
    const move = (e: PointerEvent) => {
      if (dragging) {
        if (drive) { // on the drive, dragging looks around
          yaw = Math.min(2.6, Math.max(-2.6, yaw + (e.clientX - lx) * 0.004));
          if (e.pointerType === "mouse") pitch = Math.min(1.0, Math.max(-0.4, pitch + (e.clientY - ly) * 0.003));
        } else {
          az -= (e.clientX - lx) * 0.006;
          if (e.pointerType === "mouse") el = Math.min(1.25, Math.max(0.2, el + (e.clientY - ly) * 0.004));
        }
        lx = e.clientX; ly = e.clientY;
      }
      pointer = e.pointerType === "mouse" || lensTouch ? at(e) : lensOn ? pointer : null;
      tick();
    };
    const up = () => {
      if (lensTouch) { lensTouch = false; return; } // the lens stays where the finger left it
      dragging = false; idleFrom = performance.now();
      // carry on swinging about whichever side of the street now faces the camera
      side0 = Math.round((az - Math.PI / 2) / Math.PI) * Math.PI + Math.PI / 2;
      phase = Math.asin(Math.max(-1, Math.min(1, (az - side0) / SWING)));
      cv.style.cursor = "grab";
      tick();
    };
    const leave = (e: PointerEvent) => { if (e.pointerType === "mouse") pointer = null; tick(); };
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
            <div ref={ring} className="origin-top-left opacity-0 transition-opacity duration-150">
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
            <span
              ref={tag}
              className="absolute left-0 whitespace-nowrap rounded bg-white/90 px-1.5 py-0.5 text-[11px] font-medium leading-none text-slate-900 opacity-0"
              style={{ top: 16, transform: "translate(-50%, 0)", transition: "none" }}
            />
          </div>
        )}
        {!failed && ready && (
          <>
            <div aria-hidden="true" className="pointer-events-none absolute left-3 top-3 text-white [text-shadow:0_1px_8px_rgba(0,0,0,.95),0_0_2px_rgba(0,0,0,.9)] sm:left-5 sm:top-4">
              <div className="text-xl font-semibold leading-none tabular-nums sm:text-3xl">{READINGS[mode].stat[0]}</div>
              <div className="mt-1 text-[11px] text-white/80 sm:text-xs">{READINGS[mode].stat[1]}</div>
            </div>
            <div className="absolute bottom-3 right-3 flex gap-2">
              {!driving && (
                <button
                  type="button"
                  onClick={() => api.current?.lens()}
                  aria-pressed={compare}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium ring-1 ring-white/30 backdrop-blur transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-white ${compare ? "bg-white text-slate-900" : "bg-white/10 text-white hover:bg-white/20"}`}
                >
                  Compare
                </button>
              )}
              <button
                type="button"
                onClick={() => api.current?.drive()}
                aria-pressed={driving}
                className="rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
              >
                {driving ? "Stop" : "Drive the street"}
              </button>
            </div>
          </>
        )}
        {!failed &&
          MARK_TEXT.map((t, i) => (
            <div
              key={t}
              ref={(e) => { marks.current[i] = e; }}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 top-0 opacity-0 transition-opacity duration-300"
            >
              <span className="absolute -left-[5px] -top-[5px] h-[10px] w-[10px] rounded-full border-2 border-white" />
              <span
                className="absolute left-0 whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 text-[11px] leading-none text-white"
                style={{ top: i ? -30 : 12, transform: "translate(-50%, 0)" }}
              >
                {t}
              </span>
            </div>
          ))}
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
              {" "}{driving ? "Drag to look around" : "Drag to turn it"}{mouse ? "; hover to name what is there" : ""}.{compare ? (mouse ? " The lens shows the same ground in the other readings." : " Drag the lens to see the same ground in the other readings.") : ""}
            </>
          )}{" "}
          <a href={heroBlock.viewerUrl} target="_blank" rel="noopener noreferrer" className="link-underline">
            Explore the scenes
          </a>
          .
        </span>
        {!failed && (
          <p className="min-h-[9em] sm:min-h-[6em]" aria-live="polite">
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
