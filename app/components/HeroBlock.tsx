"use client";

import { useEffect, useRef, useState } from "react";
import meta from "../../public/hero/block.json";
import { heroBlock } from "../lib/site";

// One street of Azad Market as a point cloud, read five ways: the tabs change what the points
// show, dragging turns the block, and (with a mouse) a lens shows the other four readings of the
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

const VERT = `
attribute vec3 aPos;
attribute vec4 aC0, aC1, aC2, aC3, aC4;
uniform mat4 uMvp;
uniform vec3 uMin, uSize;
uniform vec2 uView;      // canvas size, CSS px
uniform float uPx;       // point size at distance 1, device px
uniform float uDist;     // camera distance
uniform float uCur, uNext, uSweep;
uniform vec3 uLens;      // x, y (CSS px, y down), radius; radius 0 = off
uniform vec4 uOther;     // the reading in each quarter of the lens
uniform vec3 uCut;       // near wall: side (+1 / -1), how much of it is cut (0..1), one metre
varying vec4 vCol;
vec4 pick(float m) {
  return m < 0.5 ? aC0 : (m < 1.5 ? aC1 : (m < 2.5 ? aC2 : (m < 3.5 ? aC3 : aC4)));
}
void main() {
  vec3 w = uMin + aPos * uSize;
  vec4 p = uMvp * vec4(w, 1.0);
  float edge = aPos.x - uSweep;
  float m = edge < 0.0 ? uNext : uCur;
  float glow = uSweep > 0.0 && uSweep < 1.0 ? smoothstep(0.02, 0.0, abs(edge)) : 0.0;
  vec2 px = vec2(p.x / p.w * 0.5 + 0.5, 0.5 - p.y / p.w * 0.5) * uView;
  vec2 d = px - uLens.xy;
  if (uLens.z > 0.0 && dot(d, d) < uLens.z * uLens.z) {
    float s = floor((atan(d.y, d.x) + 3.14159265) / 1.5707963);
    m = s < 0.5 ? uOther.x : (s < 1.5 ? uOther.y : (s < 2.5 ? uOther.z : uOther.w));
    glow = 0.0;
  }
  vec4 c = pick(m);
  float fog = clamp((p.w - uDist + 0.2) / 0.9, 0.0, 1.0);
  vCol = vec4(mix(c.rgb + glow * 0.55, vec3(${BG.map((v) => v.toFixed(4)).join(",")}), fog * 0.55), c.a);
  // the wall between the camera and the street dissolves, so the street stays in view
  bool wall = aC0.a > 0.5 && aC0.a < 0.9 && w.z > 0.9 * uCut.z && w.y * uCut.x > 1.0 * uCut.z;
  bool cut = wall && fract(sin(dot(aPos, vec3(12.9898, 78.233, 37.719))) * 43758.5453) < uCut.y;
  gl_Position = c.a < 0.5 || cut ? vec4(2.0, 2.0, 2.0, 1.0) : p;
  gl_PointSize = clamp(uPx / p.w * (m > 3.5 && aC0.a < 0.5 ? 1.5 : 1.0), 1.0, 7.0);
}`;

const FRAG = `
precision mediump float;
varying vec4 vCol;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  if (dot(q, q) > 0.25) discard;
  gl_FragColor = vec4(vCol.rgb, 1.0);
}`;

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

/** The five colourings of every point, RGBA. Alpha: 0 hides the point in that reading, 191 marks a
 *  point of the walls (the near one is cut away), 255 is any other point. */
function colours(buf: ArrayBuffer) {
  const n = meta.n;
  const rgb = new Uint16Array(buf, 6 * n, n);
  const inten = new Uint8Array(buf, 8 * n, n), fine = new Uint8Array(buf, 9 * n, n);
  const inst = new Uint8Array(buf, 10 * n, n), acc = new Uint8Array(buf, 11 * n, n), shade = new Uint8Array(buf, 12 * n, n);
  const out = READINGS.map(() => new Uint8Array(4 * n));
  const pal = meta.fine_rgb, A = heroBlock.accessLegend.map((c) => hex(c.color));
  const wall = new Set(meta.cut_fine);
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
    const g = Math.pow(inten[i] / 255, 0.6), sh = shade[i] / 255, al = wall.has(fine[i]) ? 191 : 255;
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
    const U: Record<string, WebGLUniformLocation | null> = {};

    const size = meta.size, min = meta.min;
    const unit = 1 / size[0]; // the block is 1 long
    const target = [0, 0, 2.6 * unit];

    function compile(type: number, src: string) {
      const s = gl!.createShader(type)!;
      gl!.shaderSource(s, src); gl!.compileShader(s);
      return s;
    }
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { setFailed(true); return; }
    gl.useProgram(prog);
    for (const n of ["uMvp", "uMin", "uSize", "uView", "uPx", "uDist", "uCur", "uNext", "uSweep", "uLens", "uOther", "uCut"]) {
      U[n] = gl.getUniformLocation(prog, n);
    }
    gl.uniform3f(U.uMin, min[0] * unit, min[1] * unit, min[2] * unit);
    gl.uniform3f(U.uSize, size[0] * unit, size[1] * unit, size[2] * unit);
    gl.enable(gl.DEPTH_TEST);
    gl.clearColor(BG[0], BG[1], BG[2], 1);

    function attrib(name: string, data: ArrayBufferView, n: number, type: number) {
      const loc = gl!.getAttribLocation(prog, name);
      gl!.bindBuffer(gl!.ARRAY_BUFFER, gl!.createBuffer());
      gl!.bufferData(gl!.ARRAY_BUFFER, data, gl!.STATIC_DRAW);
      gl!.enableVertexAttribArray(loc);
      gl!.vertexAttribPointer(loc, n, type, true, 0, 0);
    }

    async function load() {
      if (started) return;
      started = true;
      try {
        const r = await fetch(heroBlock.data);
        if (!r.ok) throw new Error(String(r.status));
        const buf = await r.arrayBuffer();
        if (dead) return;
        if (buf.byteLength !== 13 * meta.n) throw new Error("size");
        attrib("aPos", new Uint16Array(buf, 0, 3 * meta.n), 3, gl!.UNSIGNED_SHORT);
        colours(buf).forEach((c, i) => attrib("aC" + i, c, 4, gl!.UNSIGNED_BYTE));
        loaded = true;
        holdFrom = performance.now();
        setReady(true);
        tick();
      } catch {
        if (!dead) setFailed(true);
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
      gl!.uniformMatrix4fv(U.uMvp, false, mvp(az, el, dist, aspect, fovY, target));
      gl!.uniform2f(U.uView, W / dpr, H / dpr);
      gl!.uniform1f(U.uPx, (H * 0.0011) / Math.tan(fovY / 2));
      gl!.uniform1f(U.uDist, dist);
      let sweep = 0;
      if (next >= 0) {
        const t = Math.min(1, (now - sweepFrom) / SWEEP_MS);
        sweep = t * t * (3 - 2 * t) * 1.04;
        if (t >= 1) { cur = next; next = -1; sweep = 0; holdFrom = now; }
      }
      const side = Math.sin(az), a = Math.abs(side);
      const k = Math.min(1, Math.max(0, (a - 0.12) / 0.3));
      gl!.uniform3f(U.uCut, side > 0 ? 1 : -1, k * k * (3 - 2 * k), unit);
      gl!.uniform1f(U.uCur, cur);
      gl!.uniform1f(U.uNext, next < 0 ? cur : next);
      gl!.uniform1f(U.uSweep, sweep);
      const here = next >= 0 ? next : cur;
      const others = READINGS.map((_, m) => m).filter((m) => m !== here);
      gl!.uniform4f(U.uOther, others[0], others[1], others[2], others[3]);
      const on = pointer && !dragging;
      gl!.uniform3f(U.uLens, on ? pointer!.x : 0, on ? pointer!.y : 0, on ? LENS_R : 0);
      if (lens.current) {
        lens.current.style.opacity = on ? "1" : "0";
        if (on) lens.current.style.transform = `translate(${pointer!.x}px,${pointer!.y}px)`;
      }
      gl!.clear(gl!.COLOR_BUFFER_BIT | gl!.DEPTH_BUFFER_BIT);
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

  const others = READINGS.map((_, m) => m).filter((m) => m !== mode);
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
                {[-180, -90, 0, 90].map((a) => (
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
            {[-135, -45, 45, 135].map((a, i) => (
              <span
                key={a}
                className="absolute whitespace-nowrap rounded bg-black/65 px-1.5 py-0.5 text-[11px] leading-none text-white"
                style={{
                  left: (LENS_R + 8) * Math.cos((a * Math.PI) / 180),
                  top: (LENS_R + 8) * Math.sin((a * Math.PI) / 180),
                  transform: `translate(${Math.abs(a) < 90 ? "0" : "-100%"}, -50%)`,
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
              {" "}Drag to turn it{mouse ? "; hover to see the same ground in the other four readings" : ""}.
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
