/* Shared helpers for the concept pages: theme toggle, nav highlight, heatmaps, softmax, canvas scatter. */
(function () {
  'use strict';
  const root = document.documentElement;
  const CV = (window.CV = window.CV || {});

  /* ---- theme ---- */
  const states = ['auto', 'light', 'dark'];
  let ti = 0;
  try { const s = localStorage.getItem('cv-theme'); if (s && states.includes(s)) ti = states.indexOf(s); } catch (e) {}
  function applyTheme() {
    const s = states[ti];
    if (s === 'auto') root.removeAttribute('data-theme'); else root.setAttribute('data-theme', s);
    document.querySelectorAll('.theme-btn').forEach(b => { b.textContent = 'Theme: ' + s; });
    try { localStorage.setItem('cv-theme', s); } catch (e) {}
    document.dispatchEvent(new CustomEvent('cv-theme'));
  }
  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.theme-btn').forEach(b => b.addEventListener('click', () => { ti = (ti + 1) % 3; applyTheme(); }));
    if (document.querySelector('.theme-btn')) applyTheme(); else root.removeAttribute('data-theme');
    /* layout toggle: instances stacked (default) or side by side */
    const lb = document.getElementById('layoutBtn');
    let side = false; try { side = localStorage.getItem('cv-layout') === 'side'; } catch (e) {}
    const applyLayout = () => { document.body.classList.toggle('side', side); if (lb) lb.textContent = 'Layout: ' + (side ? 'side by side' : 'stacked'); window.dispatchEvent(new Event('resize')); };
    if (lb) lb.addEventListener('click', () => { side = !side; try { localStorage.setItem('cv-layout', side ? 'side' : 'stacked'); } catch (e) {} applyLayout(); });
    applyLayout();
    /* ---- Present mode: every top-level card becomes a slide; concept cards split into what+why / LLM / point cloud ---- */
    const wrap = document.querySelector('.wrap'), pb = document.getElementById('presentBtn');
    if (wrap && pb) {
      const SKIP = new Set(['NAV', 'H2', 'SCRIPT']);
      const slides = []; let section = '';
      Array.from(wrap.children).forEach(el => {
        if (el.tagName === 'H2') { section = el.textContent.replace(/^\d+\s*/, '').trim(); return; }
        if (SKIP.has(el.tagName) || el.classList.contains('bridge') || el.classList.contains('topnav') || el.classList.contains('present-bar') || el.classList.contains('present-foot')) return;
        let bridge = ''; const nx = el.nextElementSibling; if (nx && nx.classList.contains('bridge')) bridge = nx.textContent.trim();
        if (el.classList.contains('box') && el.querySelector('.two')) {
          slides.push({ el, part: 'head', section, bridge: '' });
          slides.push({ el, part: 'llm', section, bridge: '' });
          slides.push({ el, part: 'pc', section, bridge });
        } else slides.push({ el, part: '', section, bridge });
      });
      const bar = document.createElement('div'); bar.className = 'present-bar';
      const badge = document.querySelector('.step-badge'); const lessonName = badge ? badge.textContent : document.title;
      bar.innerHTML = `<span class="lesson">${lessonName}</span><span class="section"></span><span class="count"></span><button type="button" data-go="-1">←</button><button type="button" data-go="1">→</button><button type="button" data-exit="1">Esc · exit</button>`;
      const foot = document.createElement('div'); foot.className = 'present-foot';
      wrap.appendChild(bar); wrap.appendChild(foot);
      let i = 0, on = false;
      const show = (k) => {
        i = Math.max(0, Math.min(slides.length - 1, k));
        slides.forEach(s => { s.el.classList.remove('slide-on', 'part-head', 'part-llm', 'part-pc'); });
        const s = slides[i]; s.el.classList.add('slide-on'); if (s.part) s.el.classList.add('part-' + s.part);
        bar.querySelector('.section').textContent = s.section + (s.part === 'llm' ? ' · LLM instance' : s.part === 'pc' ? ' · point-cloud instance' : s.part === 'head' ? ' · what and why' : '');
        bar.querySelector('.count').textContent = (i + 1) + ' / ' + slides.length;
        foot.textContent = s.bridge; window.scrollTo(0, 0); window.dispatchEvent(new Event('resize'));
        try { history.replaceState(null, '', '#present=' + (i + 1)); } catch (e) {}
      };
      const enter = (k, full) => { on = true; document.body.classList.add('present'); show(k); if (full) { try { document.documentElement.requestFullscreen && document.documentElement.requestFullscreen().catch(() => {}); } catch (e) {} } };
      const exit = () => { on = false; document.body.classList.remove('present'); slides.forEach(s => s.el.classList.remove('slide-on', 'part-head', 'part-llm', 'part-pc')); foot.textContent = ''; try { history.replaceState(null, '', location.pathname); } catch (e) {} try { document.fullscreenElement && document.exitFullscreen(); } catch (e) {} window.dispatchEvent(new Event('resize')); };
      pb.addEventListener('click', () => enter(0, true));
      bar.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; if (b.dataset.exit) exit(); else show(i + Number(b.dataset.go)); });
      document.addEventListener('keydown', (ev) => {
        if (!on || ev.target.matches('input, textarea, select')) return;
        if (ev.key === 'ArrowRight' || ev.key === 'PageDown' || ev.key === ' ') { ev.preventDefault(); show(i + 1); }
        else if (ev.key === 'ArrowLeft' || ev.key === 'PageUp') { ev.preventDefault(); show(i - 1); }
        else if (ev.key === 'Home') show(0); else if (ev.key === 'End') show(slides.length - 1);
        else if (ev.key === 'Escape') exit();
      });
      const m = location.hash.match(/^#present(?:=(\d+))?$/); if (m) enter(m[1] ? Number(m[1]) - 1 : 0);
    }
    /* book figures are not redistributed: in a clone without fig/book/*.png show a captioned placeholder */
    const missing = (img) => {
      const box = document.createElement('div'); box.className = 'book-missing';
      const fig = (img.getAttribute('alt') || '').match(/Book Figure [\d.]+/);
      box.innerHTML = '<b>' + (fig ? fig[0] : 'Book figure') + '</b> (Raschka, <i>Build a Large Language Model (From Scratch)</i>, Manning 2024), not redistributed.<br>' +
        '<span>' + (img.getAttribute('alt') || '') + '</span><br><small>Course copy: LLMs-from-scratch-pyare/chapter-*/Ref_images · see fig/book/README.md to restore locally.</small>';
      img.replaceWith(box);
    };
    document.querySelectorAll('img[src^="fig/book/"]').forEach(img => {
      if (img.complete && img.naturalWidth === 0) missing(img); else img.addEventListener('error', () => missing(img), { once: true });
    });
    const here = location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.site nav a, .topnav a').forEach(a => { if (a.getAttribute('href') === here) a.classList.add('active', 'here'); });
    const stage = document.body.dataset.stage;
    if (stage) document.querySelectorAll('.strip a[data-stage="' + stage + '"]').forEach(a => a.classList.add('here'));
  });
  if (window.matchMedia) { try { window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => document.dispatchEvent(new CustomEvent('cv-theme'))); } catch (e) {} }

  /* ---- tokens ---- */
  CV.tok = (name) => getComputedStyle(root).getPropertyValue(name).trim();
  CV.series = () => [1, 2, 3, 4, 5, 6, 7, 8].map(i => CV.tok('--series-' + i));
  CV.isDark = () => root.getAttribute('data-theme') === 'dark' || (!root.getAttribute('data-theme') && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);

  /* ---- maths ---- */
  CV.softmax = (arr) => { const m = Math.max(...arr); const e = arr.map(v => Math.exp(v - m)); const s = e.reduce((a, b) => a + b, 0); return e.map(v => v / s); };
  CV.fmt = (x, d = 3) => (x === -Infinity ? '-inf' : Number(x).toFixed(d));
  CV.hexToRgb = (hex) => { const h = hex.replace('#', ''); return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)]; };
  CV.mix = (hexA, hexB, t) => { const a = CV.hexToRgb(hexA), b = CV.hexToRgb(hexB); return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; };
  /* sequential colour: surface -> accent, t in [0,1] */
  CV.seq = (t) => CV.mix(CV.isDark() ? '#1b2f49' : '#ffffff', CV.isDark() ? '#6da7ec' : '#1c5cab', Math.max(0, Math.min(1, t)));

  /* ---- small heatmap of numbers (<= ~12 x 12) ----
     opts: {rows, cols, mask(i,j)->bool, onHover(i,j), fmt, max} */
  CV.heatmap = function (el, M, opts = {}) {
    el.innerHTML = ''; el.classList.add('heat');
    const n = M.length, m = M[0].length;
    const rows = opts.rows || Array.from({ length: n }, (_, i) => String(i));
    const cols = opts.cols || Array.from({ length: m }, (_, j) => String(j));
    el.style.gridTemplateColumns = `auto repeat(${m}, minmax(34px, 1fr))`;
    const max = opts.max ?? Math.max(...M.flat().filter(Number.isFinite));
    const corner = document.createElement('div'); el.appendChild(corner);
    cols.forEach(c => { const d = document.createElement('div'); d.className = 'hd'; d.textContent = c; el.appendChild(d); });
    const cells = [];
    for (let i = 0; i < n; i++) {
      const r = document.createElement('div'); r.className = 'rl'; r.textContent = rows[i]; el.appendChild(r);
      for (let j = 0; j < m; j++) {
        const d = document.createElement('div'); d.className = 'c';
        const masked = opts.mask && opts.mask(i, j);
        if (masked) { d.classList.add('masked'); d.textContent = '–'; }
        else { const v = M[i][j]; d.textContent = (opts.fmt || CV.fmt)(v, 2); d.style.background = CV.seq(v / max); if (v / max > 0.55) d.style.color = '#fff'; }
        d.dataset.i = i; d.dataset.j = j;
        if (opts.onHover) { d.addEventListener('pointerenter', () => opts.onHover(i, j)); }
        el.appendChild(d); cells.push(d);
      }
    }
    if (opts.onHover) el.addEventListener('pointerleave', () => opts.onHover(-1, -1));
    return { cells, highlightRow(i) { cells.forEach(c => c.classList.toggle('hi', Number(c.dataset.i) === i)); } };
  };

  /* ---- large heatmap drawn on a canvas (e.g. 64 x 64) ---- */
  CV.heatCanvas = function (canvas, M, opts = {}) {
    const n = M.length, m = M[0].length;
    canvas.width = m; canvas.height = n;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(m, n);
    const max = opts.max ?? Math.max(...M.flat());
    const rowMax = M.map(r => Math.max(...r)), rowMin = M.map(r => Math.min(...r));
    const dark = CV.isDark();
    const a = dark ? [27, 47, 73] : [255, 255, 255], b = dark ? [109, 167, 236] : [28, 92, 171];
    for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
      // rowNorm: contrast-stretch each row (its min -> 0, its max -> 1), otherwise global scale with a gamma
      const t = opts.rowNorm ? (M[i][j] - rowMin[i]) / ((rowMax[i] - rowMin[i]) || 1) : Math.min(1, Math.pow(M[i][j] / max, opts.gamma || 0.5));
      const k = (i * m + j) * 4;
      img.data[k] = a[0] + (b[0] - a[0]) * t; img.data[k + 1] = a[1] + (b[1] - a[1]) * t; img.data[k + 2] = a[2] + (b[2] - a[2]) * t; img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    if (opts.onHover) {
      canvas.addEventListener('pointermove', (ev) => { const r = canvas.getBoundingClientRect(); const j = Math.floor((ev.clientX - r.left) / r.width * m), i = Math.floor((ev.clientY - r.top) / r.height * n); if (i >= 0 && i < n && j >= 0 && j < m) opts.onHover(i, j); });
      canvas.addEventListener('pointerleave', () => opts.onHover(-1, -1));
    }
  };

  /* ---- canvas scatter with device-pixel scaling; returns {draw(fn), toCanvas(x,y), hit(ev)} ----
     pts: array of [x,y] in data units; the helper fits them into the square with padding. */
  CV.scatter = function (canvas, pts, opts = {}) {
    const ctx = canvas.getContext('2d');
    let xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
    const minx = Math.min(...xs), maxx = Math.max(...xs), miny = Math.min(...ys), maxy = Math.max(...ys);
    const dx = (maxx - minx) || 1, dy = (maxy - miny) || 1;
    let W = 0, H = 0, pad = 14, scale = 1, ox = 0, oy = 0;
    function layout() {
      const r = canvas.getBoundingClientRect(); const dpr = window.devicePixelRatio || 1;
      W = r.width; H = r.height; canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      scale = Math.min((W - 2 * pad) / dx, (H - 2 * pad) / dy);          // fit the data's own aspect ratio
      ox = (W - dx * scale) / 2; oy = (H - dy * scale) / 2;
    }
    const toC = (p) => [ox + (p[0] - minx) * scale, H - (oy + (p[1] - miny) * scale)];
    let pos = [];
    function draw(colorOf, sizeOf, before, after) {
      layout(); ctx.clearRect(0, 0, W, H);
      pos = pts.map(toC);
      if (before) before(ctx, pos);
      for (let i = 0; i < pts.length; i++) {
        const c = colorOf(i); if (!c) continue;
        ctx.beginPath(); ctx.arc(pos[i][0], pos[i][1], sizeOf ? sizeOf(i) : 2.2, 0, Math.PI * 2); ctx.fillStyle = c; ctx.fill();
      }
      if (after) after(ctx, pos);
    }
    function hit(ev, radius = 10) {
      const r = canvas.getBoundingClientRect(); const x = ev.clientX - r.left, y = ev.clientY - r.top; let best = -1, bd = radius * radius;
      for (let i = 0; i < pos.length; i++) { const d = (pos[i][0] - x) ** 2 + (pos[i][1] - y) ** 2; if (d < bd) { bd = d; best = i; } }
      return best;
    }
    return { draw, hit, pos: () => pos, ctx };
  };

  CV.tip = function (container) {
    let t = container.querySelector('.tip'); if (!t) { t = document.createElement('div'); t.className = 'tip'; container.appendChild(t); }
    return { show(x, y, html) { t.innerHTML = html; t.style.left = x + 'px'; t.style.top = y + 'px'; t.classList.add('on'); }, hide() { t.classList.remove('on'); } };
  };

  CV.seg = function (el, attr, onPick) {
    el.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; el.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b ? 'true' : 'false')); onPick(b.dataset[attr]); });
    return el;
  };
})();
