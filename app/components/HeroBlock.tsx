"use client";

import { useEffect, useRef, useState } from "react";
import meta from "../../public/hero/block.json";
import { heroBlock, profile } from "../lib/site";

// One street of Azad Market as a point cloud and a surface mesh, read five ways, over the whole
// window. The tabs change what it shows, and so does the round button, whose ring is the time left
// on a reading while they cycle; between two readings the points rise as dust. A divider that
// slides along the street keeps the raw scan on its far side; dragging turns the block and the
// wheel or two fingers move in and out; Esc goes back to the profile and the arrow keys change
// the reading. Resting the pointer on something, or tapping it, names it and lights up its object.
// A first visit goes round the five readings once, quickly. On load the block is drawn along the survey path; in Access three boxes
// the size of the emergency vehicles run the street; Drive takes the camera down it at eye height;
// a last pass shades every frame by depth and adds a glow.
// The data is baked by scripts/hero/bake_block.py; its layout is described there.

const READINGS = heroBlock.readings;
const ACCESS = 4;
const N_READ = READINGS.length; // scan, street view, classes, instances, access
const HOLD_MS = 6500; // time on one reading while they cycle, before anyone touches the figure
const BG = [11 / 255, 15 / 255, 18 / 255];
// A change of reading, by the reading coming in: how long the sweep takes, and how narrow the band
// of points in the air around it is (see the point shader). Objects and classes move as wholes, so
// their band is wide and slow. Instances has no sweep: the street is taken apart and put together.
const SWEEP_MS = [1500, 1500, 2300, 3600, 1900];
const INSTANCES = 3;
const BAND_K = [14, 14, 9, 7, 10];
const SPIN = 0.00008; // rad per ms: a full turn in about 80 s
const DRIVE_MS = 17000; // one run down the street at eye height
const EYE = 1.7; // metres above the road
const BUILD_MS = 3000; // the block drawn along the survey path, once, on load
const RED = [240, 52, 44]; // a vehicle where it does not fit; redder than the legend's orange, to tell it from the ambulance
// The room each vehicle needs, metres: passage width and clearance height are the access
// pipeline's thresholds; the lengths are typical and only for drawing.
// Inside each box sits a plain model of the vehicle, built of blocks: [from x, to x, half width,
// from z, to z, shade], x forward from the middle, in metres. Their sizes are typical too.
type Part = [number, number, number, number, number, number];
const wheels = (xs: number[], half: number, r: number): Part[] =>
  xs.flatMap((x) => [-1, 1].map((sd) => [x - r, x + r, sd * half, 0, 2 * r, 0.22] as Part));
const VEHICLES: { cls: number; dim: number[]; parts: Part[] }[] = [
  { // ambulance: a van with a box body
    cls: 1, dim: [5.5, 3.0, 3.5],
    parts: [[-2.6, 0.9, 1.0, 0.45, 2.6, 1], [0.9, 2.0, 0.95, 0.45, 2.05, 0.92], [2.0, 2.6, 0.95, 0.45, 1.25, 0.92], [1.1, 1.5, 0.6, 2.05, 2.25, 1.25], ...wheels([-1.6, 1.75], 0.92, 0.36)],
  },
  { // fire truck: a cab and a tank body
    cls: 2, dim: [8.5, 3.5, 4.5],
    parts: [[2.3, 4.1, 1.25, 0.6, 3.0, 0.92], [-4.1, 2.2, 1.25, 0.6, 3.3, 1], [-3.9, 2.0, 0.5, 3.3, 3.5, 0.8], [2.8, 3.3, 0.8, 3.0, 3.2, 1.25], ...wheels([-2.9, -1.6, 3.0], 1.18, 0.5)],
  },
  { // aerial appliance: a cab, a low deck, a turntable and the ladder laid along it
    cls: 3, dim: [11, 3.5, 5.0],
    parts: [[3.5, 5.3, 1.25, 0.6, 2.9, 0.92], [-5.3, 3.4, 1.25, 0.6, 1.9, 1], [-4.4, -2.8, 0.8, 1.9, 2.9, 0.85], [-4.2, 5.0, 0.45, 2.9, 3.5, 0.75], [3.9, 4.4, 0.8, 2.9, 3.1, 1.25], ...wheels([-4.0, -2.7, 4.2], 1.18, 0.5)],
  },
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
uniform float uDiv;      // the divider: past this x the street stays raw scan; above 1 = no divider
uniform vec3 uCut;       // near wall: side (+1 / -1), how much of it is cut (0..1), one metre
uniform float uBuild;    // how far along x the block is drawn yet; above 1.2 = all of it
uniform vec2 uPick;      // the class and the object under the pointer; x below 0 = none
// is a point or vertex with this tag part of what the pointer is on: its object, or its class where it has no object
float picked(vec2 tag) {
  float cl = tag.x * 255.0, id = tag.y * 255.0;
  return uPick.x < 0.0 ? 0.0 : (uPick.y > 0.5 ? (abs(id - uPick.y) < 0.5 ? 1.0 : 0.0) : (id < 0.5 && abs(cl - uPick.x) < 0.5 ? 1.0 : 0.0));
}
uniform float uApart;    // Instances coming in: how far the objects have been taken apart, 0..1
uniform float uBandK;    // how narrow that band is: its half width is about 1 / uBandK of the street
// the band of street around the sweep in which the points are in the air, while a reading changes
float dustBand(float x) { float d = (x - uSweep) * uBandK; return abs(uNext - uCur) > 0.5 ? exp(-d * d) : 0.0; }
// the scan line: bright at its front, fading behind it
float trail(float e) { return e < 0.0 ? exp(e * 45.0) : 0.0; }
float reading(vec3 pos, vec4 p, out float glow) {
  float edge = pos.x - uSweep;
  float m = edge < 0.0 ? uNext : uCur;
  glow = (uSweep > 0.0 ? trail(edge) : 0.0) + (uBuild < 1.2 ? trail(pos.x - uBuild) : 0.0) + dustBand(pos.x) * 0.3;
  if (pos.x > uDiv) m = 0.0;
  glow += smoothstep(0.005, 0.0, abs(pos.x - uDiv)) * 0.8;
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
attribute vec2 aTag;     // the point's class and its object, a byte each
uniform float uPx;       // point size at distance 1, device px
uniform float uMesh;     // 1 when the mesh is drawn
uniform float uTex;      // 1 when it has its photo texture
uniform float uMaxPx;    // largest point, device px
uniform float uFade;     // while the objects are apart: how far the colours have changed over
varying vec3 vCol;
${COMMON}
vec4 pick(float m) { return m < 0.5 ? aC0 : (m < 1.5 ? aC1 : (m < 2.5 ? aC2 : (m < 3.5 ? aC3 : aC4))); }
void main() {
  vec3 w = uMin + aPos * uSize;
  // a point just drawn flies out from the scanner, 2 m above the road
  float b = uBuild < 1.2 ? trail(aPos.x - uBuild) : 0.0;
  w = mix(w, vec3(uMin.x + uBuild * uSize.x, 0.0, 2.2 * uCut.z), b * b * b * 0.8);
  // Between two readings the points near the sweep leave their places and come back in the new
  // colours. How they move says what the reading coming in does to them.
  float band = dustBand(aPos.x);
  if (band > 0.003) {
    float one = uCut.z;
    vec3 h = fract(sin(vec3(dot(aPos, vec3(12.9898, 78.233, 37.719)), dot(aPos, vec3(39.346, 11.135, 83.155)), dot(aPos, vec3(73.156, 52.235, 9.151)))) * 43758.5453) - 0.5;
    if (uNext > 3.5) {
      // Access: the street is measured, and stands taller above the road as the gate passes
      w.z += max(0.0, w.z - 0.5 * one) * 0.55 * band;
      w.xy += h.xy * 0.3 * band * one;
    } else if (uNext > 1.5) {
      // Classes: the points sort themselves, each class rising to a level of its own
      float r = fract(sin(aTag.x * 255.0 * 91.7) * 43758.5453);
      w.z += (0.5 + r * 4.2) * band * one;
      w.xy += h.xy * 0.25 * band * one;
    } else if (uNext > 0.5) {
      // Street view: dust, as if the picture were shaken out and settled again
      w += (h * vec3(1.6, 2.2, 2.6) + vec3(0.0, 0.0, 0.8)) * band * 1.5 * one;
    } else {
      // Scan: back to the scanner, which sends the points out again as it goes by
      w = mix(w, vec3(uMin.x + uSweep * uSize.x, 0.0, 2.2 * one), band * band * 0.75);
    }
  }
  // Instances come in another way: the street is taken apart, every object leaving whole for a
  // place of its own, one after another, and put together again in the objects' colours
  if (uApart > 0.0) {
    float id = aTag.y * 255.0;
    if (id > 0.5) {
      vec3 r = fract(sin(vec3(id * 12.9898, id * 78.233, id * 37.719)) * 43758.5453);
      float k = smoothstep(r.z * 0.35, r.z * 0.35 + 0.65, uApart);
      // outwards in every direction, a few of them below the road; 10 to 20 m
      float th = r.x * 6.2832, up = r.y * 1.45 - 0.45, level = sqrt(1.0 - min(1.0, up * up));
      w += vec3(cos(th) * level, sin(th) * level, up) * (10.0 + r.z * 10.0) * k * uCut.z;
    }
  }
  vec4 p = uMvp * vec4(w, 1.0);
  float glow;
  float m = reading(aPos, p, glow);
  vec4 c = pick(m);
  if (uApart > 0.0 && aPos.x <= uDiv) { // the colours change over while the objects are apart
    vec4 from = pick(uCur), to = pick(uNext);
    if (from.a > 0.5 && to.a > 0.5) c = vec4(mix(from.rgb, to.rgb, uFade), 1.0);
  }
  float a = aC0.a;
  float hit = picked(aTag);
  vCol = fogged(c.rgb * (1.0 + 0.4 * hit) + 0.14 * hit, glow, p);
  bool meshed = uMesh > 0.5 && (m > 1.5 || (uTex > 0.5 && m > 0.5)) && ((a > 0.85 && a < 0.95) || (a > 0.5 && a < 0.7)) && band < 0.08 && uApart <= 0.0;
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
attribute vec2 aTag;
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
  float hit = picked(aTag);
  vCol = fogged(c.rgb * (1.0 + 0.4 * hit) + 0.14 * hit, glow, p);
  vUV = aUV;
  vPhoto = m > 0.5 && m < 1.5 ? 1.0 : 0.0;
  vFog = clamp((p.w - uDist + 0.2) / 0.9, 0.0, 1.0) * 0.55;
  vShow = (m > 1.5 || (uTex > 0.5 && m > 0.5)) && aPos.x < uBuild && dustBand(aPos.x) < 0.08 && uApart <= 0.0 ? 1.0 : 0.0;
  vWall = c.a < 0.8 && nearWall(w) ? 1.0 : 0.0;
  gl_Position = p;
}`;

const MESH_FRAG = `
precision mediump float;
uniform float uCutK;
uniform sampler2D uAtlas, uHi;
uniform float uWallV;     // the walls' share of the atlas when their finer texture is in use, else 0
varying vec3 vCol;
varying vec2 vUV;
varying float vShow, vWall, vPhoto, vFog;
void main() {
  if (vShow < 0.5) discard;
  // the near wall dissolves pixel by pixel
  if (vWall > 0.5 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) < uCutK) discard;
  vec3 c = vCol;
  if (vPhoto > 0.5) {
    vec3 t = uWallV > 0.0 && vUV.y < uWallV ? texture2D(uHi, vec2(vUV.x, vUV.y / uWallV)).rgb : texture2D(uAtlas, vUV).rgb;
    c = mix(t.r + t.g + t.b < 0.06 ? vec3(0.07, 0.075, 0.085) : t, ${BG_GLSL}, vFog);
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
uniform float uDpr, uCur, uNext, uSweep, uFace, uDiv, uPlain, uSolid;
varying vec3 vB;
varying float vX;
void main() {
  // a vehicle shows only where the block shows Access; the divider's own plane (uPlain) always
  if (uPlain < 0.5 && (abs((vX < uSweep ? uNext : uCur) - ${ACCESS}.0) > 0.5 || vX > uDiv)) discard;
  // distance to the box's edges: on a face one of these is 0, near an edge two are small
  vec3 e = vec3(0.5 - abs(vB.x), 0.5 - abs(vB.y), min(vB.z, 1.0 - vB.z)) * uDimM;
  float mid = e.x + e.y + e.z - min(e.x, min(e.y, e.z)) - max(e.x, max(e.y, e.z));
  float line = 1.0 - smoothstep(0.1, 0.24, mid);
  if (uSolid > 0.5) { // a block of a vehicle: lit by which face this is, top brightest
    float lit = e.z <= e.x && e.z <= e.y ? (vB.z > 0.5 ? 1.0 : 0.4) : (e.x <= e.y ? 0.78 : 0.6);
    gl_FragColor = vec4(uColor.rgb * lit, uColor.a);
    return;
  }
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

// The glow: the bright part of the frame, shrunk, blurred and added back.
const DOWN_FRAG = `
precision mediump float;
uniform sampler2D uColor;
uniform vec2 uStep;
uniform float uThr;
varying vec2 vUV;
void main() {
  vec3 c = (texture2D(uColor, vUV + uStep).rgb + texture2D(uColor, vUV - uStep).rgb
    + texture2D(uColor, vUV + uStep * vec2(1.0, -1.0)).rgb + texture2D(uColor, vUV + uStep * vec2(-1.0, 1.0)).rgb) * 0.25;
  gl_FragColor = vec4(c * smoothstep(uThr, uThr + 0.4, max(c.r, max(c.g, c.b))), 1.0);
}`;

const BLUR_FRAG = `
precision mediump float;
uniform sampler2D uColor;
uniform vec2 uDir;
varying vec2 vUV;
void main() {
  vec3 c = texture2D(uColor, vUV).rgb * 0.227;
  c += (texture2D(uColor, vUV + uDir).rgb + texture2D(uColor, vUV - uDir).rgb) * 0.1945;
  c += (texture2D(uColor, vUV + uDir * 2.0).rgb + texture2D(uColor, vUV - uDir * 2.0).rgb) * 0.1216;
  c += (texture2D(uColor, vUV + uDir * 3.0).rgb + texture2D(uColor, vUV - uDir * 3.0).rgb) * 0.054;
  c += (texture2D(uColor, vUV + uDir * 4.0).rgb + texture2D(uColor, vUV - uDir * 4.0).rgb) * 0.0162;
  gl_FragColor = vec4(c, 1.0);
}`;

const MIX_FRAG = `
precision mediump float;
uniform sampler2D uColor, uBloom;
uniform float uGain;
varying vec2 vUV;
void main() {
  gl_FragColor = vec4(texture2D(uColor, vUV).rgb + texture2D(uBloom, vUV).rgb * uGain, 1.0);
}`;

const SHARED = ["uPick", "uApart", "uBandK", "uMvp", "uMin", "uSize", "uView", "uDist", "uCur", "uNext", "uSweep", "uDiv", "uCut", "uBuild"];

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

/** Each point's class and object, two bytes a point, for the moves between readings. */
function tags(buf: ArrayBuffer, n: number) {
  const fine = new Uint8Array(buf, 9 * n, n), inst = new Uint8Array(buf, 10 * n, n), out = new Uint8Array(2 * n);
  for (let i = 0; i < n; i++) { out[2 * i] = fine[i]; out[2 * i + 1] = inst[i]; }
  return out;
}

/** The five colourings of every point, RGBA; the alpha codes are listed at the point shader. */
/** A file as bytes; gunzipped here if it is one of the packed ones (scripts/hero/pack.py). */
async function get(url: string): Promise<ArrayBuffer> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(String(r.status));
  const buf = await r.arrayBuffer(), head = new Uint8Array(buf, 0, 2);
  if (head[0] !== 0x1f || head[1] !== 0x8b) return buf;
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}

/** Undo pack.py for a file of points: back to positions, colour and the five bytes, field after field. */
function unpack(src: ArrayBuffer, n: number): ArrayBuffer {
  if (!meta.pack) return src;
  const b = new Uint8Array(src), out = new ArrayBuffer(13 * n), pos = new Uint16Array(out, 0, 3 * n);
  for (let c = 0; c < 3; c++) {
    const lo = 2 * c * n, hi = lo + n, sh = meta.pack.shift[c], half = (1 << sh) >> 1;
    let v = 0;
    for (let i = 0; i < n; i++) {
      const z = b[lo + i] | (b[hi + i] << 8);
      v += (z >> 1) ^ -(z & 1);
      pos[3 * i + c] = (v << sh) | half;
    }
  }
  const rgb = new Uint16Array(out, 6 * n, n);
  for (let i = 0; i < n; i++) rgb[i] = b[6 * n + i] | (b[7 * n + i] << 8);
  new Uint8Array(out, 8 * n).set(b.subarray(8 * n, 13 * n));
  return out;
}

function colours(buf: ArrayBuffer, n: number) {
  const xyz = new Uint16Array(buf, 0, 3 * n);
  const rgb = new Uint16Array(buf, 6 * n, n);
  const inten = new Uint8Array(buf, 8 * n, n), fine = new Uint8Array(buf, 9 * n, n);
  const inst = new Uint8Array(buf, 10 * n, n), acc = new Uint8Array(buf, 11 * n, n), shade = new Uint8Array(buf, 12 * n, n);
  const out = [0, 1, 2, 3, 4].map(() => new Uint8Array(4 * n));
  const pal = PALETTE, A = heroBlock.accessLegend.map((c) => hex(c.color));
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
  const pal = PALETTE, A = heroBlock.accessLegend.map((c) => hex(c.color)), wall = new Set(meta.cut_fine);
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
// the colour of each class: this page's own where it has one, else the dataset viewer's
const PALETTE = meta.fine_rgb.map((c, i) => {
  const own = heroBlock.classColours[meta.fine_names[i]];
  return own ? hex(own) : c;
});
/** Is point i within half the widest vehicle of the centerline? */
function overLane(xyz: Uint16Array, i: number) {
  const x = meta.min[0] + (xyz[3 * i] / 65535) * meta.size[0], y = meta.min[1] + (xyz[3 * i + 1] / 65535) * meta.size[1];
  return Math.abs(y - centre(x).y) < VEHICLES[2].dim[1] / 2;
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

/** The street over the whole window, the words laid on it: the page the home page's still opens. */
export default function HeroBlock() {
  const ring = useRef<SVGCircleElement>(null);
  const [touched, setTouched] = useState(false);
  const tip = useRef<HTMLDivElement>(null); // the name of what the pointer is on
  const [tour, setTour] = useState(-1); // a first visit: which reading of the quick round is showing
  const [more, setMore] = useState(false); // a small screen shows two lines of the note until asked
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const grip = useRef<HTMLDivElement>(null);
  const gripSides = useRef<(HTMLSpanElement | null)[]>([]);
  const marks = useRef<(HTMLDivElement | null)[]>([]);
  const [mode, setMode] = useState(0); // the scan first: the block is drawn as the scanner went
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [driving, setDriving] = useState(false);
  const api = useRef<{ go: (m: number) => void; advance: () => void; drive: () => void; skip: () => void } | null>(null);

  useEffect(() => {
    const cv = canvas.current, box = wrap.current;
    if (!cv || !box) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (still) setMode(2); // nothing moves by itself: the classes, as the legend expects
    const gl = cv.getContext("webgl", { antialias: false, alpha: false, powerPreference: "low-power" });
    if (!gl) { setFailed(true); return; }

    let dead = false, raf = 0, visible = false, loaded = false, started = false;
    let W = 0, H = 0, dpr = 1;
    // where frames come slowly the figure gets lighter, a step at a time: fewer points, then fewer pixels
    let level = 0, slow = 0, frames = 0, ran = false;
    let placed = false;
    let az = -1.15, el = 0.5, cur = still ? 2 : 0, next = -1, buildFrom = -1, sweepFrom = 0, holdFrom = 0, auto = true; // auto: the readings cycle until someone takes over
    let last = performance.now(), dragging = false, lx = 0, ly = 0, idleFrom = 0;
    let pointer: { x: number; y: number } | null = null;
    let div = 0.76, gripping = false, gx = 0, gy = 0, lastM: Mat | null = null; // the divider, as a share of the street's length
    let zoom = 1; // the wheel moves the camera in and out
    let gain = 0.65; // the glow's strength; Street view takes less, its sunlit walls are white already
    // what the pointer is on: the first batch of points, kept to look it up in, and the class and object found
    let pk: { xyz: Uint16Array; fine: Uint8Array; inst: Uint8Array; cols: Uint8Array[] } | null = null;
    let pickC = -1, pickI = -1, pickDue = false, pickAt = 0, tapTimer = 0, cutNow = 0, sideNow = 1, downX = 0, downY = 0;
    const isWall = new Set(meta.cut_fine);
    // a first visit goes round the five readings once, quicker than they cycle afterwards
    let touring = false;
    const endTour = () => {
      if (!touring) return;
      touring = false;
      setTour(-1);
      try { window.localStorage.setItem("street-toured", "1"); } catch { /* it will run again */ }
    };
    const holdMs = () => (touring ? 0.6 : 1) * (cur === ACCESS ? 1.6 : 1) * HOLD_MS;
    /** How far Instances has taken the street apart, and how far its colours have changed over. */
    const apartAt = (now: number) => {
      if (next !== INSTANCES) return [0, 0];
      const t = Math.min(1, (now - sweepFrom) / SWEEP_MS[next]);
      const ease = (q: number) => { const c = Math.min(1, Math.max(0, q)); return c * c * (3 - 2 * c); };
      // apart in the first two fifths, held a moment, then back
      return [t < 0.4 ? ease(t / 0.4) : t < 0.55 ? 1 : 1 - ease((t - 0.55) / 0.45), ease((t - 0.12) / 0.33)];
    };
    let drive = false, driveT = 0, driveK = 0, yaw = 0, pitch = 0; // the run down the street, and how far the camera has gone over to it

    // a link may name the reading to open on, as in /street#classes; then they do not cycle
    const asked = READINGS.findIndex((r) => "#" + r.name.toLowerCase().replace(/ /g, "-") === window.location.hash.toLowerCase());
    if (asked >= 0) { cur = asked; auto = false; setMode(asked); }
    const size = meta.size, min = meta.min;
    const unit = 1 / size[0]; // the block is 1 long
    const target = [0, 0, 2.6 * unit];

    type Attr = { loc: number; buf: WebGLBuffer; n: number; type: number };
    type Prog = {
      prog: WebGLProgram;
      U: Record<string, WebGLUniformLocation | null>;
      attrs: Attr[];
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
    function attrib(pr: Prog, name: string, data: ArrayBufferView, n: number, type: number, to: Attr[] = pr.attrs) {
      const buf = gl!.createBuffer()!;
      gl!.bindBuffer(gl!.ARRAY_BUFFER, buf);
      gl!.bufferData(gl!.ARRAY_BUFFER, data, gl!.STATIC_DRAW);
      to.push({ loc: gl!.getAttribLocation(pr.prog, name), buf, n, type });
    }
    // the two programs share the attribute slots, so each draw binds its own
    function use(pr: Prog, attrs: Attr[] = pr.attrs) {
      gl!.useProgram(pr.prog);
      for (let i = 0; i < 8; i++) gl!.disableVertexAttribArray(i);
      for (const a of attrs) {
        gl!.bindBuffer(gl!.ARRAY_BUFFER, a.buf);
        gl!.enableVertexAttribArray(a.loc);
        gl!.vertexAttribPointer(a.loc, a.n, a.type, true, 0, 0);
      }
    }
    const pts = program(VERT, FRAG, ["uFade", "uPx", "uMesh", "uTex", "uMaxPx"]);
    const msh = program(MESH_VERT, MESH_FRAG, ["uCutK", "uTex", "uAtlas", "uHi", "uWallV"]);
    if (!pts) { setFailed(true); return; }
    let meshOn = false, texOn = false;
    const more: Attr[] = []; // a second, larger batch of points, on large screens
    let moreOn = false;
    const tris = gl.createBuffer();
    let atlas: WebGLTexture | null = null, hi: WebGLTexture | null = null, hiAsked = false;

    // the vehicles: a unit box, and the street's centerline to drive it along
    const veh = program(BOX_VERT, BOX_FRAG, ["uC", "uDim", "uAxis", "uColor", "uDimM", "uDpr", "uFace", "uPlain", "uSolid"]);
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
    // the glow: the shaded frame goes to a texture too, and a quarter-size copy of its bright part is blurred
    const shrink = post ? program(POST_VERT, DOWN_FRAG, ["uColor", "uStep", "uThr"]) : null;
    const blur = shrink ? program(POST_VERT, BLUR_FRAG, ["uColor", "uDir"]) : null;
    const mixer = blur ? program(POST_VERT, MIX_FRAG, ["uColor", "uBloom", "uGain"]) : null;
    const sceneTex = mixer ? gl.createTexture() : null, sceneFbo = mixer ? gl.createFramebuffer() : null;
    const bTex = mixer ? [gl.createTexture(), gl.createTexture()] : [], bFbo = mixer ? [gl.createFramebuffer(), gl.createFramebuffer()] : [];
    let bw = 1, bh = 1, bloomOk = false;
    if (shrink && blur && mixer) {
      for (const pr of [shrink, blur, mixer]) attrib(pr, "aP", new Float32Array([-1, -1, 3, -1, -1, 3]), 2, gl.FLOAT);
      for (const t of [sceneTex, ...bTex]) {
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      }
    }
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(BG[0], BG[1], BG[2], 1);

    async function load() {
      if (started) return;
      started = true;
      // everything is asked for at once; the points are shown as soon as they are here
      const meshFile = msh ? get(heroBlock.mesh).catch(() => null) : null;
      const img = new Image();
      if (msh) img.src = heroBlock.atlas;
      try {
        const raw = await get(heroBlock.data);
        if (dead) return;
        if (raw.byteLength !== 13 * meta.n) throw new Error("size");
        const buf = unpack(raw, meta.n);
        attrib(pts!, "aPos", new Uint16Array(buf, 0, 3 * meta.n), 3, gl!.UNSIGNED_SHORT);
        const cols = colours(buf, meta.n);
        cols.forEach((c, i) => attrib(pts!, "aC" + i, c, 4, gl!.UNSIGNED_BYTE));
        attrib(pts!, "aTag", tags(buf, meta.n), 2, gl!.UNSIGNED_BYTE);
        pk = { xyz: new Uint16Array(buf, 0, 3 * meta.n), fine: new Uint8Array(buf, 9 * meta.n, meta.n), inst: new Uint8Array(buf, 10 * meta.n, meta.n), cols };
        let seen = true;
        try { seen = !!window.localStorage.getItem("street-toured"); } catch { /* no tour */ }
        if (!still && asked < 0 && !seen) { touring = true; setTour(0); }
        loaded = true;
        if (!still && asked < 0) buildFrom = performance.now();
        setReady(true);
        tick();
      } catch {
        if (!dead) setFailed(true);
        return;
      }
      // then the mesh; without it the surfaces stay points
      try {
        const buf = await meshFile;
        const { nv, nt } = meta.mesh;
        if (!msh || !buf || dead || buf.byteLength !== 14 * nv + 6 * nt) return;
        attrib(msh, "aPos", new Uint16Array(buf, 0, 3 * nv), 3, gl!.UNSIGNED_SHORT);
        attrib(msh, "aUV", new Uint16Array(buf, 6 * nv, 2 * nv), 2, gl!.UNSIGNED_SHORT);
        meshColours(buf).forEach((c, i) => attrib(msh, "aM" + i, c, 4, gl!.UNSIGNED_BYTE));
        const mo = 10 * nv + 6 * nt, mt = new Uint8Array(2 * nv), mf = new Uint8Array(buf, mo, nv), mi = new Uint8Array(buf, mo + nv, nv);
        for (let i = 0; i < nv; i++) { mt[2 * i] = mf[i]; mt[2 * i + 1] = mi[i]; }
        attrib(msh, "aTag", mt, 2, gl!.UNSIGNED_BYTE);
        gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, tris);
        gl!.bufferData(gl!.ELEMENT_ARRAY_BUFFER, new Uint16Array(buf, 10 * nv, 3 * nt), gl!.STATIC_DRAW);
        meshOn = true;
        tick();
        // and the photographs projected onto it, for Street view
        const paint = () => {
          if (dead || !img.width || Math.max(img.width, img.height) > gl!.getParameter(gl!.MAX_TEXTURE_SIZE)) return;
          atlas = gl!.createTexture();
          gl!.bindTexture(gl!.TEXTURE_2D, atlas);
          gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGB, gl!.RGB, gl!.UNSIGNED_BYTE, img);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
          gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
          texOn = true;
          tick();
        };
        if (img.complete) paint(); else img.onload = paint;
      } catch {
        /* points only */
      }
      // last, and only where there is room to see it and the frames have been coming quickly: the rest of the points
      try {
        const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
        if (dead || saving || level > 0 || !window.matchMedia("(min-width: 1024px)").matches) return;
        const raw = await get(heroBlock.more), n = meta.n_more;
        if (dead || level > 0 || raw.byteLength !== 13 * n) return;
        const buf = unpack(raw, n);
        attrib(pts!, "aPos", new Uint16Array(buf, 0, 3 * n), 3, gl!.UNSIGNED_SHORT, more);
        colours(buf, n).forEach((c, i) => attrib(pts!, "aC" + i, c, 4, gl!.UNSIGNED_BYTE, more));
        attrib(pts!, "aTag", tags(buf, n), 2, gl!.UNSIGNED_BYTE, more);
        moreOn = true;
        tick();
      } catch {
        /* the first batch only */
      }
    }

    function resize() {
      dpr = Math.min(window.devicePixelRatio || 1, level > 2 ? 1 : level > 1 ? 1.5 : 2);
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
      if (mixer) {
        bw = Math.max(1, W >> 2); bh = Math.max(1, H >> 2);
        bloomOk = fboOk;
        for (const [t, fb, tw, th] of [[sceneTex, sceneFbo, W, H], [bTex[0], bFbo[0], bw, bh], [bTex[1], bFbo[1], bw, bh]] as const) {
          gl!.bindTexture(gl!.TEXTURE_2D, t);
          gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, tw, th, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
          gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
          gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, t, 0);
          bloomOk = bloomOk && gl!.checkFramebufferStatus(gl!.FRAMEBUFFER) === gl!.FRAMEBUFFER_COMPLETE;
        }
      }
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    }

    /** A place given in metres, on the screen in CSS px; w <= 0 means behind the camera. */
    function screen(M: Mat, xm: number, ym: number, zm: number) {
      const x = xm * unit, y = ym * unit, z = zm * unit, w = M[3] * x + M[7] * y + M[11] * z + M[15];
      return {
        x: ((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) * (W / dpr / 2),
        y: (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) * (H / dpr / 2),
        w,
      };
    }

    function vehicles(now: number, dt: number, M: Mat, sweep: number, divAt: number, inside: boolean, camX: number) {
      if (!veh) return;
      use(veh);
      const U = veh.U;
      gl!.uniformMatrix4fv(U.uMvp, false, M);
      gl!.uniform2f(U.uView, W / dpr, H / dpr);
      gl!.uniform1f(U.uDpr, dpr);
      gl!.uniform1f(U.uCur, cur);
      gl!.uniform1f(U.uNext, next < 0 ? cur : next);
      gl!.uniform1f(U.uSweep, sweep);
      gl!.uniform1f(U.uFace, inside ? 0.05 : 0.1);
      gl!.uniform1f(U.uDiv, divAt);
      gl!.uniform1f(U.uPlain, 0);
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
        const ch = Math.cos(c.h), sh = Math.sin(c.h), z = c.z + 0.1;
        gl!.uniform2f(U.uAxis, ch, sh);
        // the vehicle itself, solid; from inside it there is only the box
        if (!inside) {
          gl!.uniform1f(U.uSolid, 1);
          gl!.depthMask(true);
          for (const [xa, xb, half, za, zb, shade] of v.parts) {
            const wheel = shade < 0.5, px = (xa + xb) / 2, py = wheel ? half : 0, w = wheel ? 0.3 : 2 * half;
            gl!.uniform3f(U.uC, (x + px * ch - py * sh) * unit, (c.y + px * sh + py * ch) * unit, (z + za) * unit);
            gl!.uniform3f(U.uDim, (xb - xa) * unit, w * unit, (zb - za) * unit);
            gl!.uniform3f(U.uDimM, xb - xa, w, zb - za);
            gl!.uniform4f(U.uColor, col[0] * shade, col[1] * shade, col[2] * shade, fade);
            gl!.drawArrays(gl!.TRIANGLES, 0, 36);
          }
          gl!.depthMask(false);
          gl!.uniform1f(U.uSolid, 0);
        }
        // and the room it needs around it
        gl!.uniform3f(U.uC, x * unit, c.y * unit, z * unit);
        gl!.uniform3f(U.uDim, L * unit, Wd * unit, Ht * unit);
        gl!.uniform3f(U.uDimM, L, Wd, Ht);
        gl!.uniform4f(U.uColor, col[0] * 1.3, col[1] * 1.3, col[2] * 1.3, fade);
        gl!.drawArrays(gl!.TRIANGLES, 0, 36);
      });
      gl!.depthMask(true);
      gl!.disable(gl!.BLEND);
    }

    /** The divider: a faint plane across the street at x (a share of its length). */
    function plane(M: Mat, at: number) {
      if (!veh) return;
      use(veh);
      const U = veh.U, w = size[1], h = size[2];
      gl!.uniformMatrix4fv(U.uMvp, false, M);
      gl!.uniform1f(U.uPlain, 1);
      gl!.uniform1f(U.uSolid, 0);
      gl!.uniform1f(U.uFace, 0.07);
      gl!.uniform3f(U.uC, (min[0] + at * size[0]) * unit, (min[1] + w / 2) * unit, min[2] * unit);
      gl!.uniform3f(U.uDim, 0.1 * unit, w * unit, h * unit);
      gl!.uniform3f(U.uDimM, 0.1, w, h);
      gl!.uniform2f(U.uAxis, 1, 0);
      gl!.uniform4f(U.uColor, 0.62, 0.9, 1, 0.9);
      gl!.enable(gl!.BLEND);
      gl!.blendFuncSeparate(gl!.SRC_ALPHA, gl!.ONE_MINUS_SRC_ALPHA, gl!.ZERO, gl!.ONE);
      gl!.depthMask(false);
      gl!.drawArrays(gl!.TRIANGLES, 0, 36);
      gl!.depthMask(true);
      gl!.disable(gl!.BLEND);
    }

    function draw(now: number, dt: number) {
      resize();
      if (!W || !H) return;
      const aspect = W / H, tall = aspect < 1.4;
      const [apart, fade] = apartAt(now);
      if (!placed) { placed = true; if (tall) { az = -0.85; el = 0.66; } } // a tall frame starts on the diagonal, from higher up
      const fovO = 0.18; // a long lens: the near end of the street stays in frame
      // far enough that the block fits both ways at this angle: its length across the view when
      // seen from the side, its length up the view when seen from an end
      const sa = Math.abs(Math.sin(az)), ca = Math.abs(Math.cos(az)), tf = Math.tan(fovO / 2);
      const across = 0.5 * sa + 0.13 * ca + 0.04;
      const upward = (0.5 * ca + 0.12 * sa) * Math.sin(el) + 0.09 * Math.cos(el) + 0.03;
      const dist = Math.max(across / (tf * aspect), upward / tf) * 1.06 * zoom * (1 + 0.7 * apart); // further back while the street is apart, so the pieces stay in view
      // the camera outside, on a sphere around the block
      const ce = Math.cos(el);
      const eye = [target[0] + dist * ce * Math.cos(az), target[1] + dist * ce * Math.sin(az), target[2] + dist * Math.sin(el)];
      const f = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
      // and the one on the drive, at eye height on the centerline; the view goes from one to the other
      if (drive) {
        driveT += dt / DRIVE_MS;
        if (driveT >= 1) { drive = false; setDriving(false); idleFrom = now; }
      }
      driveK = Math.min(1, Math.max(0, driveK + ((drive ? 1 : -1) * dt) / 1000));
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
        if (build >= 1.2) { build = 2; buildFrom = -1; holdFrom = now - HOLD_MS * 0.6; }
      }
      let sweep = 0;
      if (next >= 0) {
        const t = Math.min(1, (now - sweepFrom) / SWEEP_MS[next]);
        const pad = 2.4 / BAND_K[next]; // from before the street's start to past its end, so the band comes and goes whole
        sweep = -pad + t * t * (3 - 2 * t) * (1 + 2 * pad);
        if (next === INSTANCES) sweep = t < 0.45 ? -10 : 10; // no sweep: the reading changes over while the street is apart
        if (t >= 1) { cur = next; next = -1; sweep = 0; holdFrom = now; }
      }
      const side = Math.sin(az), k = Math.min(1, Math.max(0, (Math.abs(side) - 0.12) / 0.3));
      const cutK = k * k * (3 - 2 * k) * (1 - kk); // nothing is cut away on the drive
      lastM = M; cutNow = cutK; sideNow = side > 0 ? 1 : -1;
      // the divider is there in the four readings that differ from the raw scan, and not on the drive
      const split = (m: number) => m > 0;
      const divAt = (split(cur) || split(next)) && kk === 0 ? div : 2;
      const showing = (xn: number) => (xn < sweep ? next : cur); // the tab's reading at a share of the street
      // the divider's handle, on the road under its plane, with the name of each side
      if (grip.current) {
        const xm = min[0] + div * size[0], c = centre(xm);
        const a = screen(M, xm, c.y, c.z), b = screen(M, xm + 2, c.y, c.z);
        const shows = divAt <= 1 && a.w > 0;
        grip.current.style.opacity = shows ? "1" : "0";
        grip.current.style.pointerEvents = shows ? "auto" : "none";
        grip.current.style.transform = `translate(${a.x.toFixed(1)}px,${a.y.toFixed(1)}px)`;
        const tab = READINGS[split(next) ? next : split(cur) ? cur : 2].name, right = b.x > a.x; // is the scan side to the right?
        if (gripSides.current[0]) gripSides.current[0]!.textContent = right ? tab : READINGS[0].name;
        if (gripSides.current[1]) gripSides.current[1]!.textContent = right ? READINGS[0].name : tab;
      }
      // the two numbers of the Access reading, pinned where they were measured
      MARKS.forEach((q, i) => {
        const e = marks.current[i];
        if (!e) return;
        const x = q[0] * unit, y = q[1] * unit, z = q[2] * unit;
        const w = M[3] * x + M[7] * y + M[11] * z + M[15];
        const sx = ((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) * (W / dpr / 2);
        const sy = (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) * (H / dpr / 2);
        const xn = (q[0] - min[0]) / size[0];
        const shows = w > 0 && showing(xn) === ACCESS && xn < divAt;
        e.style.opacity = shows ? "1" : "0";
        e.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px)`;
      });
      const shared = (pr: Prog) => {
        use(pr);
        const U = pr.U;
        gl!.uniformMatrix4fv(U.uMvp, false, M);
        gl!.uniform2f(U.uView, W / dpr, H / dpr);
        gl!.uniform1f(U.uDist, fogFrom);
        gl!.uniform3f(U.uCut, side > 0 ? 1 : -1, cutK, unit);
        gl!.uniform1f(U.uCur, cur);
        gl!.uniform1f(U.uNext, next < 0 ? cur : next);
        gl!.uniform1f(U.uSweep, sweep);
        gl!.uniform1f(U.uApart, apart);
        gl!.uniform2f(U.uPick, pickC, pickI);
        gl!.uniform1f(U.uBandK, BAND_K[next < 0 ? cur : next]);
        gl!.uniform1f(U.uBuild, build);
        gl!.uniform1f(U.uDiv, divAt);
      };
      const toTex = !!post && fboOk;
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, toTex ? fbo : null);
      gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
      gl!.activeTexture(gl!.TEXTURE0);
      gl!.bindTexture(gl!.TEXTURE_2D, atlas);
      // the mesh is not in Scan
      if (meshOn && msh && (cur > (texOn ? 0 : 1) || next > (texOn ? 0 : 1))) {
        shared(msh);
        gl!.uniform1f(msh.U.uCutK, cutK);
        gl!.uniform1f(msh.U.uTex, texOn ? 1 : 0);
        gl!.uniform1i(msh.U.uAtlas, 0);
        gl!.uniform1i(msh.U.uHi, 2);
        gl!.uniform1f(msh.U.uWallV, hi && kk > 0.3 ? meta.mesh.wall_v : 0); // only close up: it has no smaller copies for far away
        gl!.bindBuffer(gl!.ELEMENT_ARRAY_BUFFER, tris);
        gl!.drawElements(gl!.TRIANGLES, 3 * meta.mesh.nt, gl!.UNSIGNED_SHORT, 0);
      }
      shared(pts!);
      gl!.uniform1f(pts!.U.uFade, fade);
      gl!.uniform1f(pts!.U.uPx, ((H * 0.0011) / Math.tan(fovY / 2)) * (1 - 0.3 * kk));
      gl!.uniform1f(pts!.U.uMaxPx, 7 + 5 * kk * dpr);
      gl!.uniform1f(pts!.U.uMesh, meshOn ? 1 : 0);
      gl!.uniform1f(pts!.U.uTex, texOn ? 1 : 0);
      gl!.drawArrays(gl!.POINTS, 0, meta.n);
      if (moreOn) { use(pts!, more); gl!.drawArrays(gl!.POINTS, 0, meta.n_more); }
      if (cur === ACCESS || next === ACCESS) vehicles(now, dt, M, sweep, divAt, kk > 0.5, camX);
      if (divAt <= 1) plane(M, divAt);
      if (!toTex) return;
      const glowing = bloomOk && level < 2 && !!shrink && !!blur && !!mixer;
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, glowing ? sceneFbo : null);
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
      if (glowing) {
        const pass = (pr: Prog, fb: WebGLFramebuffer | null, tex: WebGLTexture | null, w: number, h: number) => {
          gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
          gl!.viewport(0, 0, w, h);
          use(pr);
          gl!.bindTexture(gl!.TEXTURE_2D, tex);
          gl!.uniform1i(pr.U.uColor, 0);
        };
        pass(shrink!, bFbo[0], sceneTex, bw, bh);
        gl!.uniform2f(shrink!.U.uStep, 1 / W, 1 / H);
        gl!.uniform1f(shrink!.U.uThr, 0.55);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);
        for (const r of [1, 2.3]) {
          pass(blur!, bFbo[1], bTex[0], bw, bh);
          gl!.uniform2f(blur!.U.uDir, r / bw, 0);
          gl!.drawArrays(gl!.TRIANGLES, 0, 3);
          pass(blur!, bFbo[0], bTex[1], bw, bh);
          gl!.uniform2f(blur!.U.uDir, 0, r / bh);
          gl!.drawArrays(gl!.TRIANGLES, 0, 3);
        }
        pass(mixer!, null, sceneTex, W, H);
        gl!.activeTexture(gl!.TEXTURE1);
        gl!.bindTexture(gl!.TEXTURE_2D, bTex[0]);
        gl!.activeTexture(gl!.TEXTURE0);
        gl!.uniform1i(mixer!.U.uBloom, 1);
        gain += ((cur === 1 || next === 1 ? 0.15 : 0.65) - gain) * Math.min(1, dt / 300);
        gl!.uniform1f(mixer!.U.uGain, gain);
        gl!.drawArrays(gl!.TRIANGLES, 0, 3);
      }
      gl!.enable(gl!.DEPTH_TEST);
    }

    function tick() {
      cancelAnimationFrame(raf);
      if (dead || !loaded) return;
      const now = performance.now(), dt = Math.min(64, now - last);
      // frame time, averaged over frames that followed one another
      if (ran && now - last < 250 && level < 3) {
        slow += (now - last - slow) * 0.08;
        if (++frames > 45 && slow > 30) {
          level++; frames = 0; slow = 0;
          if (level === 1 && !moreOn && dpr > 1) level = 2; // there was no second batch to drop
          moreOn = false;
        }
      }
      ran = false;
      last = now;
      const moving = !still && !drive && driveK === 0 && !dragging && !gripping && !pointer && now - idleFrom > 2500;
      // a slow full turn: slower while the street lies across the view, quicker past its ends
      if (moving) az += SPIN * dt * (0.55 + 1.7 * Math.cos(az) * Math.cos(az));
      if (auto && !still && !drive && next < 0 && buildFrom < 0 && !pointer && !dragging && !gripping && now - holdFrom > holdMs()) {
        const m = (cur + 1) % N_READ;
        if (touring && m === 0) endTour(); else if (touring) setTour(m);
        show(m);
      }
      if (pickDue && now - pickAt > 80) { pickDue = false; pickAt = now; pick(pointer); }
      draw(now, dt);
      // the ring around the round button: how long this reading has been held
      if (ring.current) {
        const p = next >= 0 ? 1 : auto && !still && buildFrom < 0 ? Math.min(1, Math.max(0, (now - holdFrom) / holdMs())) : 0;
        ring.current.style.strokeDashoffset = String(289 * (1 - p));
      }
      if (visible && !document.hidden && (moving || next >= 0 || dragging || drive || driveK > 0 || !still)) { ran = true; raf = requestAnimationFrame(tick); }
    }

    /** A tab was picked: the readings stop cycling. */
    function go(m: number) {
      endTour();
      auto = false;
      buildFrom = -1;
      show(m);
      tick();
    }
    function show(m: number) {
      const now = performance.now();
      if (m === (next >= 0 ? next : cur)) return;
      if (next >= 0) cur = next;
      if (still) { cur = m; next = -1; } else { next = m; sweepFrom = now; }
      setMode(m);
    }
    /** The walls' finer texture, fetched the first time the drive is used. */
    function loadHi() {
      if (hiAsked || !texOn || Math.max(...meta.mesh.hi) > gl!.getParameter(gl!.MAX_TEXTURE_SIZE)) return;
      hiAsked = true;
      const img = new Image();
      img.onload = () => {
        if (dead) return;
        const t = gl!.createTexture();
        gl!.activeTexture(gl!.TEXTURE2);
        gl!.bindTexture(gl!.TEXTURE_2D, t);
        gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGB, gl!.RGB, gl!.UNSIGNED_BYTE, img);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE);
        gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE);
        gl!.activeTexture(gl!.TEXTURE0);
        hi = t;
        tick();
      };
      img.src = heroBlock.atlasHi;
    }

    function toggleDrive() {
      endTour();
      drive = !drive;
      auto = false;
      if (drive) {
        if (driveK === 0) driveT = 0;
        yaw = 0; pitch = 0.05; buildFrom = -1;
        loadHi();
      } else idleFrom = performance.now();
      setDriving(drive);
      tick();
    }
    /** The round button: on to the next reading; they go on cycling after it. */
    function advance() {
      endTour();
      buildFrom = -1;
      holdFrom = performance.now();
      show(((next >= 0 ? next : cur) + 1) % N_READ);
      tick();
    }
    api.current = { go, advance, drive: toggleDrive, skip: endTour };

    /** What is under a place on the canvas: the nearest point to the eye within a few pixels of it. */
    function pick(at: { x: number; y: number } | null) {
      let best = -1;
      if (at && pk && lastM && next < 0 && !dragging) {
        const M = lastM, hw = W / dpr / 2, hh = H / dpr / 2, shown = pk.cols[cur], q = pk.xyz;
        const kx = (size[0] * unit) / 65535, ky = (size[1] * unit) / 65535, kz = (size[2] * unit) / 65535;
        const ox = min[0] * unit, oy = min[1] * unit, oz = min[2] * unit;
        let near = Infinity;
        for (let i = 0; i < meta.n; i++) {
          if (shown[4 * i + 3] < 128) continue;
          const x = ox + q[3 * i] * kx, y = oy + q[3 * i + 1] * ky, z = oz + q[3 * i + 2] * kz;
          const w = M[3] * x + M[7] * y + M[11] * z + M[15];
          if (w <= 0 || w >= near) continue;
          const dx = ((M[0] * x + M[4] * y + M[8] * z + M[12]) / w + 1) * hw - at.x;
          if (dx > 7 || dx < -7) continue;
          const dy = (1 - (M[1] * x + M[5] * y + M[9] * z + M[13]) / w) * hh - at.y;
          if (dx * dx + dy * dy > 49) continue;
          // the near wall is cut away: what shows through it is behind it
          if (cutNow > 0.5 && isWall.has(pk.fine[i]) && z > 0.9 * unit && y * sideNow > unit) continue;
          near = w; best = i;
        }
      }
      const c = best < 0 ? -1 : pk!.fine[best], o = best < 0 ? -1 : pk!.inst[best];
      if (tip.current) {
        tip.current.style.opacity = best < 0 ? "0" : "1";
        if (best >= 0 && at) {
          tip.current.style.transform = `translate(${at.x.toFixed(0)}px,${at.y.toFixed(0)}px)`;
          tip.current.firstElementChild!.textContent = meta.fine_names[c] + (cur === INSTANCES && o > 0 ? `, one of ${meta.instances} objects` : "");
        }
      }
      if (c !== pickC || o !== pickI) { pickC = c; pickI = o; }
    }

    const at = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    // two fingers move the camera in and out
    const touches = new Map<number, { x: number; y: number }>();
    let spread = 0;
    const gap = () => { const [a, b] = Array.from(touches.values()); return Math.hypot(a.x - b.x, a.y - b.y); };
    const down = (e: PointerEvent) => {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) spread = gap();
      dragging = true; lx = e.clientX; ly = e.clientY; downX = lx; downY = ly;
      window.clearTimeout(tapTimer);
      pick(null);
      cv.setPointerCapture(e.pointerId);
      cv.style.cursor = "grabbing";
      tick();
    };
    const move = (e: PointerEvent) => {
      if (touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size === 2) {
        const g = gap();
        if (spread > 0 && g > 0) zoom = Math.min(1.5, Math.max(0.3, (zoom * spread) / g));
        spread = g;
        idleFrom = performance.now();
        tick();
        return;
      }
      if (dragging) {
        if (drive) { // on the drive, dragging looks around
          yaw = Math.min(2.6, Math.max(-2.6, yaw + (e.clientX - lx) * 0.004));
          if (e.pointerType === "mouse") pitch = Math.min(1.0, Math.max(-0.4, pitch + (e.clientY - ly) * 0.003));
        } else {
          az -= (e.clientX - lx) * 0.006;
          el = Math.min(1.25, Math.max(0.2, el + (e.clientY - ly) * 0.004));
        }
        lx = e.clientX; ly = e.clientY;
      }
      pointer = e.pointerType === "mouse" ? at(e) : null;
      pickDue = true;
      tick();
    };
    const up = (e: PointerEvent) => {
      touches.delete(e.pointerId);
      // the finger that stays goes on turning the block from where it is
      const [left] = Array.from(touches.values());
      if (left) { lx = left.x; ly = left.y; return; }
      dragging = false; idleFrom = performance.now();
      // a tap names what it is on, for a moment
      if (e.pointerType !== "mouse" && Math.hypot(e.clientX - downX, e.clientY - downY) < 6) {
        pick(at(e));
        tapTimer = window.setTimeout(() => { pick(null); tick(); }, 2600);
      }
      cv.style.cursor = "grab";
      tick();
    };
    const leave = () => { pointer = null; pick(null); tick(); };
    cv.addEventListener("pointerdown", down);
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerup", up);
    cv.addEventListener("pointercancel", up);
    cv.addEventListener("pointerleave", leave);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoom = Math.min(1.5, Math.max(0.3, zoom * Math.exp(e.deltaY * 0.0012)));
      idleFrom = performance.now();
      tick();
    };
    cv.addEventListener("wheel", wheel, { passive: false });
    // the keyboard: Esc back to the profile, the arrows from reading to reading, the space bar on
    const keys = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      const showing = next >= 0 ? next : cur;
      if (e.key === "Escape") window.location.assign("/");
      else if (e.key === "ArrowRight") go((showing + 1) % N_READ);
      else if (e.key === "ArrowLeft") go((showing + N_READ - 1) % N_READ);
      else if (e.key === " " && !(e.target as HTMLElement).closest?.("button, a")) { e.preventDefault(); advance(); }
    };
    window.addEventListener("keydown", keys);

    // the divider's handle: dragging it moves the divider along the street, whichever way that
    // runs on the screen
    const g = grip.current;
    const gDown = (e: PointerEvent) => { auto = false; gripping = true; gx = e.clientX; gy = e.clientY; g!.setPointerCapture(e.pointerId); e.preventDefault(); tick(); };
    const gMove = (e: PointerEvent) => {
      if (!gripping || !lastM) return;
      const xm = min[0] + div * size[0], c = centre(xm);
      const a = screen(lastM, xm, c.y, c.z), b = screen(lastM, xm + 2, c.y, c.z);
      const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
      if (l2 > 1e-6) div = Math.min(1, Math.max(0.02, div + (2 * ((e.clientX - gx) * dx + (e.clientY - gy) * dy)) / l2 / size[0]));
      gx = e.clientX; gy = e.clientY;
      tick();
    };
    const gUp = () => { gripping = false; idleFrom = performance.now(); tick(); };
    g?.addEventListener("pointerdown", gDown);
    g?.addEventListener("pointermove", gMove);
    g?.addEventListener("pointerup", gUp);
    g?.addEventListener("pointercancel", gUp);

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
      window.clearTimeout(tapTimer);
      io.disconnect(); ro.disconnect();
      document.removeEventListener("visibilitychange", vis);
      cv.removeEventListener("pointerdown", down);
      cv.removeEventListener("pointermove", move);
      cv.removeEventListener("pointerup", up);
      cv.removeEventListener("pointercancel", up);
      cv.removeEventListener("pointerleave", leave);
      cv.removeEventListener("wheel", wheel);
      window.removeEventListener("keydown", keys);
      g?.removeEventListener("pointerdown", gDown);
      g?.removeEventListener("pointermove", gMove);
      g?.removeEventListener("pointerup", gUp);
      g?.removeEventListener("pointercancel", gUp);
      cv.removeEventListener("webglcontextlost", lost);
    };
  }, []);

  const onKey = (e: React.KeyboardEvent) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const m = (mode + d + N_READ) % N_READ;
    api.current?.go(m);
    (e.currentTarget.children[m] as HTMLElement | undefined)?.focus();
  };

  const nextName = READINGS[(mode + 1) % N_READ].name;
  const legend = failed ? heroBlock.classLegend : mode === ACCESS ? heroBlock.accessLegend.slice(0, 4) : mode === 2 ? heroBlock.classLegend : [];
  const shadow = "[text-shadow:0_1px_8px_rgba(0,0,0,.95),0_0_2px_rgba(0,0,0,.9)]";
  const pill = "rounded-full bg-white/10 px-3 py-1.5 text-xs font-medium text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white";

  const tabs = (
    <div role="tablist" aria-label="Reading" onKeyDown={onKey} className="pointer-events-auto flex flex-wrap gap-1.5">
      {READINGS.map((r, i) => (
        <button
          key={r.name}
          type="button"
          role="tab"
          aria-selected={mode === i}
          tabIndex={mode === i ? 0 : -1}
          onClick={() => api.current?.go(i)}
          className={`rounded border px-2.5 py-1.5 text-xs backdrop-blur transition ${mode === i ? "border-accent-300 bg-white/10 text-white shadow-[0_0_16px_-4px_#5eead4]" : "border-white/25 bg-black/30 text-white/70 hover:text-white"}`}
        >
          {r.name}
        </button>
      ))}
    </div>
  );

  // the round button: on to the next reading, its ring the time left on this one
  const round = (
    <div className="pointer-events-auto flex flex-col items-center gap-1.5">
      <button
        type="button"
        onClick={() => api.current?.advance()}
        aria-label={`Next reading: ${nextName}`}
        className="relative grid place-items-center rounded-full bg-[radial-gradient(circle_at_50%_40%,rgba(94,234,212,.22),rgba(6,12,24,.6)_62%)] text-white backdrop-blur transition-transform duration-300 hover:scale-105 active:scale-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white h-[74px] w-[74px]"
      >
        <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 h-full w-full -rotate-90 overflow-visible">
          <circle cx="50" cy="50" r="46" fill="none" stroke="#fff" strokeOpacity=".32" strokeWidth="1.2" />
          <circle ref={ring} cx="50" cy="50" r="46" fill="none" stroke="#5eead4" strokeWidth="2.6" strokeLinecap="round" strokeDasharray="289" strokeDashoffset="289" />
        </svg>
        <svg viewBox="0 0 24 24" aria-hidden="true" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12h14M13 6l6 6-6 6" />
        </svg>
      </button>
      <span aria-hidden="true" className={`text-[11px] uppercase tracking-[0.2em] text-white/90 ${shadow}`}>{nextName}</span>
    </div>
  );

  const scene = (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={heroBlock.previews[0]}
        alt={failed ? heroBlock.label : ""}
        width={heroBlock.previewSize[0]}
        height={heroBlock.previewSize[1]}
        className={`absolute inset-0 h-full w-full object-contain ${ready && !failed ? "invisible" : ""}`}
      />
      {!failed && (
        <canvas
          ref={canvas}
          role="img"
          aria-label={heroBlock.label}
          className={`absolute inset-0 h-full w-full cursor-grab touch-none transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}
        />
      )}
      {!failed && (
        <div
          ref={grip}
          aria-hidden="true"
          className="absolute left-0 top-0 cursor-ew-resize touch-none select-none opacity-0 transition-opacity duration-300"
        >
          <span className="absolute -left-[15px] -top-[15px] flex h-[30px] w-[30px] items-center justify-center rounded-full bg-white text-[13px] leading-none text-slate-900 shadow-lg ring-2 ring-black/30">
            ⟷
          </span>
          {[0, 1].map((i) => (
            <span
              key={i}
              ref={(e) => { gripSides.current[i] = e; }}
              className="pointer-events-none absolute top-[-9px] whitespace-nowrap rounded bg-black/70 px-1.5 py-0.5 text-[11px] leading-none text-white"
              style={i ? { left: 22 } : { right: 22 }}
            />
          ))}
        </div>
      )}
      {!failed && !ready && (
        <div role="status" className="absolute inset-x-0 top-0">
          <div className="h-0.5 overflow-hidden bg-white/10">
            <div className="h-full w-1/3 animate-[street-load_1.2s_ease-in-out_infinite] bg-accent-300" />
          </div>
          <span className="sr-only">Loading the street</span>
        </div>
      )}
      {!failed && (
        <div ref={tip} aria-hidden="true" className="pointer-events-none absolute left-0 top-0 opacity-0 transition-opacity duration-200">
          <span className="absolute left-3 top-3 whitespace-nowrap rounded bg-black/75 px-2 py-1 text-xs leading-none text-white ring-1 ring-white/20" />
        </div>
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
    </>
  );

  const legendList = (cls: string) => (
    <ul className={cls}>
      {legend.map((c) => (
        <li key={c.label} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className="h-2 w-2 rounded-full ring-1 ring-black/10 dark:ring-white/25" style={{ backgroundColor: c.color }} />
          {c.label}
        </li>
      ))}
    </ul>
  );

  return (
      <div ref={wrap} onPointerDown={() => setTouched(true)} className="fixed inset-0 z-[70] overflow-hidden bg-[#0b0f12] text-white [view-transition-name:street]">
        {scene}
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(11,15,18,.7),transparent_190px),linear-gradient(0deg,rgba(11,15,18,.8),transparent_260px)]" />
        <div className="pointer-events-none absolute inset-0 grid grid-rows-[auto_1fr_auto] p-4 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4">
            <div className="flex min-w-0 flex-col items-start gap-3">
{/* a plain link, so the browser carries the picture back into the home page's still */}
              {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
              <a href="/" className={`pointer-events-auto ${pill}`}>
                <span aria-hidden="true">←</span> {profile.name}
              </a>
              {!failed && tabs}
            </div>
            {!failed && ready && (
              <div aria-live="polite" className={`text-right ${shadow}`}>
                <div className="font-serif text-xs uppercase tracking-[0.3em] text-accent-300">{READINGS[mode].name}</div>
                <div className="mt-1 text-4xl font-semibold leading-none tabular-nums sm:text-6xl">{READINGS[mode].stat[0]}</div>
                <div className="mt-1.5 text-xs text-white/80 sm:text-sm">{READINGS[mode].stat[1]}</div>
              </div>
            )}
          </div>
          <div />
          <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-3">
            <div className={`col-span-3 min-w-0 max-w-xl text-[12.5px] leading-relaxed text-white/85 sm:col-span-1 sm:text-sm ${shadow}`}>
              {!failed && (
                <p className={more ? "" : "line-clamp-2 sm:line-clamp-none"}>
                  {READINGS[mode].note}
                </p>
              )}
              {!failed && (
                <button type="button" onClick={() => setMore(!more)} aria-expanded={more} className="pointer-events-auto mt-1 text-xs text-accent-300 underline underline-offset-4 sm:hidden">
                  {more ? "Less" : "More"}
                </button>
              )}
              {legendList("mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs")}
              <p className={`mt-2 hidden text-[11px] uppercase tracking-[0.2em] text-white/60 transition-opacity duration-1000 sm:block ${touched ? "opacity-0" : ""}`}>
                {driving ? "Drag to look around" : "Drag to turn · Scroll to zoom · Esc closes"}
              </p>
            </div>
            <div className="col-start-2 row-start-2 flex flex-col items-center gap-3 sm:row-start-1">
              {tour >= 0 && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-full bg-black/50 py-1 pl-3 pr-1 text-[11px] text-white/90 ring-1 ring-white/20 backdrop-blur">
                  <span>A quick round: {tour + 1} of {N_READ}</span>
                  <button type="button" onClick={() => api.current?.skip()} className="rounded-full bg-white/10 px-2 py-0.5 hover:bg-white/20">
                    Skip
                  </button>
                </div>
              )}
              {!failed && ready && round}
            </div>
            <div className="pointer-events-auto col-start-3 row-start-2 flex flex-col items-end gap-2 justify-self-end sm:row-start-1">
              {!failed && ready && (
                <button type="button" onClick={() => api.current?.drive()} aria-pressed={driving} className={pill}>
                  {driving ? "Stop" : "Drive the street"}
                </button>
              )}
<p className={`max-w-[9.5rem] text-right text-xs leading-relaxed sm:max-w-none sm:whitespace-nowrap text-white/70 ${shadow}`}>
                Data: BhopalMLS, WACV 2027.{" "}
                <a href={heroBlock.paperUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-white">
                  Paper
                </a>
                {" · "}
                <a href={heroBlock.viewerUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-white">
                  All scenes
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
  );
}
