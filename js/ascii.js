/* ascii.js – Canvas-ASCII-Engine
   Zeichen kommen aus einem Glyph-Atlas, Farbe wird pro Zelle per "source-in" aufgetragen.
   So lassen sich 10.000+ farbige Zeichen pro Frame zeichnen. */
(function (global) {
  'use strict';

  /* 70 Helligkeitsstufen, dunkel -> hell (auf dunklem Grund) */
  const RAMP = " .'`^\",:;Il!i><~+_-?][}{1)(tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
  const EXTRA = "|/\\-_=*+^v<>o@#%.:'A!";
  const DOTS = "▁▂▃▄▅▆▇█";   // im Punkt-Look als Rasterpunkte wachsender Größe gezeichnet
  // Schrift für Sprechblasen in Szenen (z. B. Taverne)
  const TEXT = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÄÖÜäöüß0123456789!?,…";
  const GLYPHS = Array.from(new Set(Array.from(RAMP + EXTRA + DOTS + TEXT)));
  const GI = {};
  GLYPHS.forEach((c, i) => { GI[c] = i; });
  const RAMP_IDX = Uint8Array.from(Array.from(RAMP, c => GI[c]));
  const RL = RAMP_IDX.length;
  const DOTS_IDX = Uint8Array.from(Array.from(DOTS, c => GI[c]));
  const SPACE = GI[' '];
  const RAMP_POS = new Int16Array(GLYPHS.length).fill(-1);
  RAMP_IDX.forEach((g, j) => { if (RAMP_POS[g] < 0) RAMP_POS[g] = j; });
  const FONT = '"JetBrains Mono", ui-monospace, "Cascadia Mono", Consolas, monospace';

  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const rampChar = l => RAMP_IDX[Math.min(RL - 1, Math.max(0, Math.round(clamp01(l) * (RL - 1))))];

  function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }

  /* ---------- Zeichenfläche ---------- */
  function Surface(canvas, opt) {
    const o = Object.assign({ cell: 5, ratio: 1.72, weight: 600, bg: false }, opt);
    const ctx = canvas.getContext('2d');
    const colorCv = document.createElement('canvas');
    const cctx = colorCv.getContext('2d');
    const bgCv = o.bg ? document.createElement('canvas') : null;
    const bctx = bgCv ? bgCv.getContext('2d') : null;
    let atlas = null, cw = 0, ch = 0, colorImg = null, bgImg = null, prev = null;
    const maskCv = document.createElement('canvas'), mctx = maskCv.getContext('2d');
    const s = { canvas, ctx, cols: 0, rows: 0, chars: null, rgba: null, bg: null, cellW: 0, cellH: 0, dpr: 1 };

    function buildAtlas() {
      atlas = document.createElement('canvas');
      atlas.width = GLYPHS.length * cw;
      atlas.height = ch;
      const a = atlas.getContext('2d');
      const fs = Math.min(cw / 0.6, ch * 0.96);
      a.font = o.weight + ' ' + fs + 'px ' + FONT;
      a.fillStyle = '#fff';
      a.textAlign = 'center';
      a.textBaseline = 'middle';
      GLYPHS.forEach((g, i) => {
        if (g === ' ') return;
        const d = DOTS.indexOf(g);
        if (o.dots && d >= 0) {
          const r = Math.sqrt((d + 1) / DOTS.length) * 0.56 * Math.min(cw, ch);
          a.beginPath(); a.arc(i * cw + cw / 2, ch / 2, r, 0, Math.PI * 2); a.fill();
        } else a.fillText(g, i * cw + cw / 2, ch / 2 + fs * 0.03);
      });
    }

    s.layout = function () {
      const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
      const dpr = Math.min(2, global.devicePixelRatio || 1);
      const cols = o.cols || Math.max(8, Math.floor(w / o.cell));
      const cellW = w / cols;
      const rows = o.rows || Math.max(4, Math.round(h / (cellW * o.ratio)));
      const ncw = Math.max(2, Math.round(cellW * dpr)), nch = Math.max(3, Math.round((h / rows) * dpr));
      if (cols === s.cols && rows === s.rows && ncw === cw && nch === ch) return false;
      cw = ncw; ch = nch;
      canvas.width = maskCv.width = cols * cw;
      canvas.height = maskCv.height = rows * ch;
      prev = new Uint8Array(cols * rows).fill(255);
      colorCv.width = cols; colorCv.height = rows;
      colorImg = cctx.createImageData(cols, rows);
      if (bgCv) { bgCv.width = cols; bgCv.height = rows; bgImg = bctx.createImageData(cols, rows); s.bg = bgImg.data; }
      buildAtlas();
      Object.assign(s, { cols, rows, cellW, cellH: h / rows, dpr, chars: new Uint8Array(cols * rows), rgba: colorImg.data });
      return true;
    };

    s.draw = function (bgColor) {
      const W = canvas.width, H = canvas.height, c = s.chars, cols = s.cols, rows = s.rows;
      cctx.putImageData(colorImg, 0, 0);
      // Glyph-Maske nur dort neu zeichnen, wo sich das Zeichen geändert hat
      for (let y = 0, i = 0; y < rows; y++) {
        const py = y * ch;
        for (let x = 0; x < cols; x++, i++) {
          const g = c[i];
          if (g === prev[i]) continue;
          prev[i] = g;
          mctx.clearRect(x * cw, py, cw, ch);
          if (g) mctx.drawImage(atlas, g * cw, 0, cw, ch, x * cw, py, cw, ch);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(maskCv, 0, 0);
      ctx.imageSmoothingEnabled = false;
      ctx.globalCompositeOperation = 'source-in';
      ctx.drawImage(colorCv, 0, 0, W, H);
      if (bgCv) {
        bctx.putImageData(bgImg, 0, 0);
        ctx.globalCompositeOperation = 'destination-over';
        ctx.drawImage(bgCv, 0, 0, W, H);
      } else if (bgColor) {
        ctx.globalCompositeOperation = 'destination-over';
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, W, H);
      }
      ctx.globalCompositeOperation = 'source-over';
    };
    return s;
  }

  /* ---------- Bild -> ASCII (Tonwert + Kantenerkennung) ---------- */
  function sampleImage(src, s, opt) {
    const o = Object.assign({ posX: 0.5, posY: 0.5, gamma: 0.9, edge: 0.55, sat: 0.6, detail: 0, lift: 0, floor: 0, halftone: false }, opt);
    if (o.halftone) o.edge = 0;   // Rasterpunkte tragen Kanten über ihre Größe, keine Strichzeichen
    const cols = s.cols, rows = s.rows, SX = 2, SY = 3, sw = cols * SX, sh = rows * SY;
    const cv = document.createElement('canvas');
    cv.width = sw; cv.height = sh;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height;
    const target = (cols * s.cellW) / (rows * s.cellH), ia = iw / ih;
    let sx = 0, sy = 0, swid = iw, shei = ih;
    if (ia > target) { swid = ih * target; sx = (iw - swid) * o.posX; } else { shei = iw / target; sy = (ih - shei) * o.posY; }
    g.imageSmoothingQuality = 'high';
    g.drawImage(src, sx, sy, swid, shei, 0, 0, sw, sh);
    const d = g.getImageData(0, 0, sw, sh).data; // wirft bei file:// (tainted canvas)

    const n = cols * rows, lum = new Float32Array(n), rgb = new Float32Array(n * 3);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      let r = 0, gg = 0, b = 0;
      for (let yy = 0; yy < SY; yy++) for (let xx = 0; xx < SX; xx++) {
        const k = ((y * SY + yy) * sw + x * SX + xx) * 4;
        r += d[k]; gg += d[k + 1]; b += d[k + 2];
      }
      const i = y * cols + x, m = SX * SY;
      r /= m; gg /= m; b /= m;
      rgb[i * 3] = r; rgb[i * 3 + 1] = gg; rgb[i * 3 + 2] = b;
      lum[i] = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
    }
    // Tonwertkorrektur: 2 %- und 98,5 %-Perzentil auf 0..1 strecken
    const sorted = Float32Array.from(lum).sort();
    const lo = sorted[Math.floor(n * 0.02)], hi = sorted[Math.floor(n * 0.985)];
    const span = Math.max(0.05, hi - lo);
    for (let i = 0; i < n; i++) lum[i] = Math.pow(clamp01((lum[i] - lo) / span), o.gamma);
    // Lokaler Kontrast (Unscharf maskieren): holt Details aus Schatten, z. B. Gesichter im Gegenlicht
    if (o.detail > 0) {
      const R = Math.max(2, Math.round(cols / 28)), tmp = new Float32Array(n), blur = new Float32Array(n);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        let s = 0, c = 0;
        for (let k = -R; k <= R; k++) { const xx = x + k; if (xx >= 0 && xx < cols) { s += lum[y * cols + xx]; c++; } }
        tmp[y * cols + x] = s / c;
      }
      const RY = Math.max(1, Math.round(R * s.cellW / s.cellH));
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        let s = 0, c = 0;
        for (let k = -RY; k <= RY; k++) { const yy = y + k; if (yy >= 0 && yy < rows) { s += tmp[yy * cols + x]; c++; } }
        blur[y * cols + x] = s / c;
      }
      for (let i = 0; i < n; i++) lum[i] = clamp01(lum[i] + o.detail * (lum[i] - blur[i]) + o.lift * (0.5 - blur[i]));
    }

    // Sobel-Gradient (y wird über das Zellverhältnis entzerrt)
    const asp = s.cellW / s.cellH, gx = new Float32Array(n), gy = new Float32Array(n), mag = new Float32Array(n);
    const L = (x, y) => lum[Math.min(rows - 1, Math.max(0, y)) * cols + Math.min(cols - 1, Math.max(0, x))];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const a = L(x - 1, y - 1), b = L(x, y - 1), c = L(x + 1, y - 1), dd = L(x - 1, y), f = L(x + 1, y), h = L(x - 1, y + 1), k = L(x, y + 1), m = L(x + 1, y + 1);
      const sx2 = (c + 2 * f + m) - (a + 2 * dd + h);
      const sy2 = ((h + 2 * k + m) - (a + 2 * b + c)) * asp;
      const i = y * cols + x;
      gx[i] = sx2; gy[i] = sy2; mag[i] = Math.hypot(sx2, sy2);
    }

    const chars = new Uint8Array(n), rgba = new Uint8ClampedArray(n * 4);
    const E_V = GI['|'], E_H = GI['-'], E_U = GI['_'], E_S = GI['/'], E_B = GI['\\'];
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x, l = lum[i];
      // floor: auch dunkle Stellen bekommen ein Zeichen, damit keine Löcher entstehen
      let gch;
      if (o.halftone) {
        // Halbton: Helligkeit -> Punktgröße (hell = großer Punkt auf dunklem Grund)
        const k = Math.round((o.floor + (1 - o.floor) * l) * DOTS_IDX.length);
        gch = k <= 0 ? SPACE : DOTS_IDX[Math.min(DOTS_IDX.length, k) - 1];
      } else gch = rampChar(o.floor + (1 - o.floor) * l);
      let edge = false;
      if (o.edge > 0 && mag[i] > o.edge) {
        // Non-Maximum-Suppression entlang der Gradientenrichtung -> dünne Linien
        const ang = Math.atan2(gy[i], gx[i]);
        const ax = Math.round(Math.cos(ang)), ay = Math.round(Math.sin(ang));
        const m1 = mag[Math.min(rows - 1, Math.max(0, y + ay)) * cols + Math.min(cols - 1, Math.max(0, x + ax))];
        const m2 = mag[Math.min(rows - 1, Math.max(0, y - ay)) * cols + Math.min(cols - 1, Math.max(0, x - ax))];
        if (mag[i] >= m1 && mag[i] >= m2) {
          let deg = ang * 180 / Math.PI; if (deg < 0) deg += 180;
          if (deg < 22.5 || deg >= 157.5) gch = E_V;
          else if (deg < 67.5) gch = E_S;
          else if (deg < 112.5) gch = gy[i] > 0 ? E_U : E_H;
          else gch = E_B;
          edge = true;
        }
      }
      chars[i] = gch;
      // Farbe: Sättigung anheben, Helligkeit über Zeichendichte tragen
      const r = rgb[i * 3], gg = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
      const mx = Math.max(r, gg, b, 1), boost = 1 + (Math.min(3, 255 / mx) - 1) * o.sat;
      // Im Halbton trägt die Punktgröße die Helligkeit, die Farbe bleibt nah am Original
      const f = o.halftone ? 0.85 + 0.3 * l : (0.42 + 0.7 * l) * (edge ? 1.15 : 1);
      rgba[i * 4] = r * boost * f; rgba[i * 4 + 1] = gg * boost * f; rgba[i * 4 + 2] = b * boost * f; rgba[i * 4 + 3] = 255;
    }
    return { chars, rgba, lum };
  }

  /* Bei file:// ist das Canvas "tainted" – dann auf eingebettete Daten-URLs ausweichen */
  function canRead(img) {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 1;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0, 1, 1); g.getImageData(0, 0, 1, 1);
      return true;
    } catch (e) { return false; }
  }
  let fallbackPromise = null;
  function loadFallback() {
    if (global.ASCII_SRC) return Promise.resolve(global.ASCII_SRC);
    if (!fallbackPromise) {
      fallbackPromise = new Promise((res, rej) => {
        const sc = document.createElement('script');
        sc.src = 'js/ascii-src.js';
        sc.onload = () => (global.ASCII_SRC ? res(global.ASCII_SRC) : rej(new Error('ASCII_SRC fehlt')));
        sc.onerror = () => rej(new Error('ascii-src.js nicht ladbar'));
        document.head.appendChild(sc);
      });
    }
    return fallbackPromise;
  }
  function readableSource(img, key) {
    const ready = img.complete && img.naturalWidth ? Promise.resolve() : new Promise((res, rej) => {
      img.addEventListener('load', res, { once: true });
      img.addEventListener('error', rej, { once: true });
    });
    return ready.then(() => {
      if (canRead(img)) return img;
      return loadFallback().then(map => new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = map[key];
      }));
    });
  }

  /* ---------- Taktgeber: ein rAF für alle sichtbaren Animationen ---------- */
  const reduceMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const live = new Set();
  let raf = 0;
  function loop(ts) {
    raf = 0;
    const t = ts / 1000;
    live.forEach(a => {
      if (!a.wants()) { live.delete(a); return; }
      if (ts - a.last >= a.interval) { a.last = ts; a.tick(t); }
    });
    if (live.size) raf = requestAnimationFrame(loop);
  }
  function wake(a) { live.add(a); if (!raf) raf = requestAnimationFrame(loop); }

  function observe(el, a) {
    if (!('IntersectionObserver' in global)) { a.visible = true; wake(a); return; }
    new IntersectionObserver(es => {
      es.forEach(e => { a.visible = e.isIntersecting; if (a.visible) wake(a); });
    }, { rootMargin: '60px' }).observe(el);
  }

  function onResize(el, fn) {
    let tm = 0, w = el.clientWidth, h = el.clientHeight;
    const go = () => {
      if (el.clientWidth === w && el.clientHeight === h) return;
      w = el.clientWidth; h = el.clientHeight;
      clearTimeout(tm); tm = setTimeout(fn, 140);
    };
    if ('ResizeObserver' in global) new ResizeObserver(go).observe(el);
    else global.addEventListener('resize', go);
  }

  /* ---------- Bild-Effekt: Entschlüsseln, Auflösen, Lupe ---------- */
  function AsciiImage(opt) {
    const o = Object.assign({ cell: 4.5, mode: 'dissolve', lens: false, holdMs: 1400, sample: {}, accent: [255, 170, 80], bg: [7, 9, 14] }, opt);
    const { wrap, img, canvas, button } = o;
    const halftone = !!(o.sample && o.sample.halftone);
    // Halbton braucht quadratische Zellen, damit die Punkte rund bleiben
    const s = Surface(canvas, { cell: o.cell, bg: true, dots: halftone, ratio: halftone ? 1 : 1.72 });
    const BG = o.bg;
    let base = null, field = null, noise = null, src = null;
    let p = 0, target = 0, pFrom = 0, pStart = 0;     // 0 = ASCII, 1 = Bild
    let intro = 0, introStart = -1, introDone = false;
    let lensX = -1, lensY = -1, lensOn = false, dirty = true;
    const A = { last: 0, interval: 1000 / 30, visible: false };
    const DUR = 1400, BAND = 0.09;
    // Ruhezustand (nur Flimmern) braucht keine 30 Bilder pro Sekunde
    const idle = () => introDone && p === target && !lensOn;

    function rebuild() {
      // Unsichtbares Canvas (anderes Design aktiv) hat Breite 0: dann nicht rechnen,
      // sonst entsteht ein Raster mit 8 Spalten, das später verschwommen hochskaliert wird
      if (!src || !canvas.clientWidth) return;
      s.layout();
      base = sampleImage(src, s, o.sample);
      const n = s.cols * s.rows;
      field = new Float32Array(n); noise = new Float32Array(n);
      for (let y = 0; y < s.rows; y++) for (let x = 0; x < s.cols; x++) {
        const i = y * s.cols + x;
        field[i] = 0.72 * (y / s.rows) + 0.28 * hash(i * 1.37 + 7);
        noise[i] = hash(i * 3.11 + 1.9);
      }
      dirty = true;
      render(performance.now() / 1000);
    }

    function render(t) {
      if (!base) return;
      const n = s.cols * s.rows, C = s.chars, R = s.rgba, B = s.bg, bc = base.chars, br = base.rgba;
      const pp = p * (1 + 2 * BAND) - BAND, iq = intro * 1.25 - 0.12;
      const flick = Math.floor(t * 14);
      const shimmer = p === 0 && introDone && !reduceMotion;
      for (let i = 0; i < n; i++) {
        const k = i * 4, f = field[i];
        let g = bc[i], r = br[k], gg = br[k + 1], b = br[k + 2], a = 255;
        const enc = noise[i] * 0.35 + f * 0.65;
        if (!introDone && enc > iq) {
          // noch verschlüsselt: zufällige, gedämpfte Zeichen; an der Front hell
          if (enc - iq < 0.05) { g = RAMP_IDX[(RL - 10) + ((i + flick) % 10)]; r = 225; gg = 238; b = 255; }
          else { g = RAMP_IDX[1 + ((i * 7 + flick) % 16)]; r = 46; gg = 74; b = 128; }
        } else if (f < pp - BAND) {
          g = 0; a = 0;                                              // aufgelöst: Bild scheint durch
        } else if (f < pp) {
          const k2 = (pp - f) / BAND;                                // Übergangskante
          g = RAMP_IDX[RL - 1 - ((i + flick) % 22)];
          r = o.accent[0]; gg = o.accent[1]; b = o.accent[2];
          a = Math.round(255 * (1 - k2 * 0.85));
        } else if (shimmer && noise[i] > 0.996) {
          // leichtes Flimmern, damit das Bild lebt
          const ri = RAMP_POS[g];
          if (ri > 0) g = RAMP_IDX[Math.max(1, Math.min(RL - 1, ri + (Math.sin(t * 2.3 + i) > 0 ? 4 : -4)))];
        }
        C[i] = g; R[k] = r; R[k + 1] = gg; R[k + 2] = b; R[k + 3] = 255;
        B[k] = BG[0]; B[k + 1] = BG[1]; B[k + 2] = BG[2]; B[k + 3] = a;
      }
      s.draw();
      if (lensOn && lensX >= 0 && canvas.clientWidth) {
        const ctx = s.ctx, d = canvas.width / canvas.clientWidth;
        const rad = Math.min(canvas.clientWidth, canvas.clientHeight) * 0.22 * d;
        const cx = lensX * d, cy = lensY * d;
        const gr = ctx.createRadialGradient(cx, cy, rad * 0.6, cx, cy, rad);
        gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.globalCompositeOperation = 'destination-out';
        ctx.fillStyle = gr;
        ctx.beginPath(); ctx.arc(cx, cy, rad, 0, Math.PI * 2); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
      }
      canvas.style.visibility = p >= 1 ? 'hidden' : 'visible';
      dirty = false;
    }

    A.wants = () => A.visible && (!introDone || p !== target || dirty || (p === 0 && !reduceMotion));
    A.tick = function (t) {
      const now = t * 1000;
      if (!introDone) {
        if (introStart < 0) introStart = now;
        intro = Math.min(1, (now - introStart) / 1600);
        if (intro >= 1) {
          introDone = true;
          const g = gen; // ein neu gestartetes Intro soll nicht vom alten Timer aufgelöst werden
          if (o.mode === 'dissolve') setTimeout(() => { if (g === gen && target === 0 && !userTouched) setTarget(1); }, o.holdMs);
        }
      }
      if (p !== target) {
        const k = Math.min(1, (now - pStart) / DUR), e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        p = pFrom + (target - pFrom) * e;
        if (k >= 1) p = target;
      }
      render(t);
      A.interval = idle() ? 1000 / 8 : 1000 / 30;
    };

    let userTouched = false, gen = 0;
    // Sofort ins fertige ASCII-Bild springen (Design "Pipeline": Partikel setzen genau dieses Bild zusammen).
    // Auflösen ins Foto startet erst nach delayMs + holdMs.
    A.settle = function (delayMs) {
      if (!src || userTouched) return false;
      const g = ++gen;
      introDone = true; intro = 1;
      if (o.mode === 'dissolve') {
        p = pFrom = target = 0; updateBtn();
        setTimeout(() => { if (g === gen && target === 0 && !userTouched) setTarget(1); }, (delayMs || 0) + o.holdMs);
      }
      dirty = true;
      render(performance.now() / 1000);
      wake(A);
      return true;
    };
    wrap.asciiEffect = A;
    function setTarget(v) {
      if (reduceMotion) { p = target = v; dirty = true; render(0); updateBtn(); return; }
      pFrom = p; target = v; pStart = performance.now(); updateBtn(); wake(A);
    }
    function updateBtn() { if (button) button.setAttribute('aria-pressed', String(target === 0)); }
    if (button) button.addEventListener('click', () => {
      userTouched = true;
      if (!introDone) { introDone = true; intro = 1; }
      setTarget(target === 0 ? 1 : 0);
    });

    if (o.lens) {
      wrap.addEventListener('pointermove', e => {
        if (e.pointerType === 'touch') return;
        const r = canvas.getBoundingClientRect();
        lensX = e.clientX - r.left; lensY = e.clientY - r.top;
        lensOn = introDone && p < 0.5; dirty = true; wake(A);
      });
      wrap.addEventListener('pointerleave', () => { lensOn = false; dirty = true; wake(A); });
    }

    readableSource(img, o.key).then(im => {
      src = im;
      rebuild();
      wrap.classList.add('ascii-ready');
      if (button) button.hidden = false;
      if (reduceMotion) { introDone = true; intro = 1; if (o.mode === 'dissolve') p = target = 1; render(0); }
      observe(wrap, A);
      // Das Canvas selbst beobachten: wird es nach einem Designwechsel sichtbar, ändert sich seine Größe von 0 auf voll
      onResize(canvas, rebuild);
      updateBtn();
    }).catch(() => { wrap.classList.add('ascii-failed'); });
    return A;
  }

  /* ---------- Prozedurale Szene ---------- */
  function AsciiScene(opt) {
    const o = Object.assign({ cell: 5, fps: 20, bg: null, t0: 0, cols: 0, rows: 0, dots: false }, opt);
    // cellBg: jede Zelle bekommt zusätzlich eine eigene Hintergrundfarbe (s.bg)
    const s = Surface(o.canvas, { cell: o.cell, weight: o.weight || 600, cols: o.cols, rows: o.rows, dots: o.dots, bg: !!o.cellBg });
    const A = { last: 0, interval: 1000 / o.fps, visible: false };
    function frame(t) { o.render(s, t + o.t0); s.draw(o.bg); }
    function relayout() {
      if (!o.canvas.clientWidth) return; // unsichtbar: warten, bis die Größe bekannt ist
      if (s.layout() && o.setup) o.setup(s);
      frame(reduceMotion ? 0 : performance.now() / 1000);
    }
    A.wants = () => A.visible && !reduceMotion;
    A.tick = frame;
    relayout();
    observe(o.canvas, A);
    onResize(o.canvas, relayout);
    return A;
  }

  global.Ascii = { RAMP, RAMP_IDX, GI, DOTS, rampChar, hash, Surface, sampleImage, AsciiImage, AsciiScene, reduceMotion, clamp01, readableSource, onResize };
})(window);
