/* riso.js – Zweifarbiger Risographie-Halbton (Blau + Orange) für Fotos
   Jede Druckfarbe ist ein eigenes, gedrehtes Punktraster; beide werden per "multiply"
   auf Papier gedruckt und leicht versetzt, wie bei einem echten Riso-Druck. */
(function (global) {
  'use strict';

  const PAPER = '#f4efe6';
  const INKS = {
    blue: { color: '#0078bf', angle: 15, offset: [0, 0] },
    pink: { color: '#ff6c2f', angle: 75, offset: [1.3, 0.9] }
  };
  const clamp01 = v => (v < 0 ? 0 : v > 1 ? 1 : v);
  const isRiso = () => document.documentElement.getAttribute('data-design') === 'riso';

  /* Bild wie object-fit: cover in ein kleines Raster einlesen und in zwei Farbauszüge trennen */
  function separate(src, w, h, posY) {
    const sw = Math.max(8, Math.round(w / 2)), sh = Math.max(8, Math.round(h / 2));
    const cv = document.createElement('canvas');
    cv.width = sw; cv.height = sh;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const iw = src.naturalWidth || src.width, ih = src.naturalHeight || src.height;
    const target = w / h, ia = iw / ih;
    let sx = 0, sy = 0, cw = iw, ch = ih;
    if (ia > target) { cw = ih * target; sx = (iw - cw) / 2; } else { ch = iw / target; sy = (ih - ch) * posY; }
    // Freigestellte Bilder: durchsichtige Flächen sind Papier, nicht Schwarz
    g.fillStyle = '#fff';
    g.fillRect(0, 0, sw, sh);
    g.drawImage(src, sx, sy, cw, ch, 0, 0, sw, sh);
    const d = g.getImageData(0, 0, sw, sh).data;
    const n = sw * sh, lum = new Float32Array(n), warm = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2];
      lum[i] = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
      warm[i] = clamp01(((r - b) / 255) * 1.8);
    }
    // Tonwerte strecken, damit das Raster den ganzen Bereich nutzt
    const sorted = Float32Array.from(lum).sort();
    const lo = sorted[Math.floor(n * 0.02)], hi = sorted[Math.floor(n * 0.985)], span = Math.max(0.05, hi - lo);
    const blue = new Float32Array(n), pink = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const dark = 1 - clamp01((lum[i] - lo) / span);
      // Blau trägt nur Schatten und Konturen, Pink die warmen Töne (Haut, Holz, Licht)
      blue[i] = clamp01(Math.pow(dark, 1.5) * 1.15 - warm[i] * 0.3);
      pink[i] = clamp01(warm[i] * 0.75 + Math.pow(dark, 1.4) * 0.3);
    }
    return { sw, sh, blue, pink };
  }

  /* Ein Farbauszug als gedrehtes Punktraster: dunkler = größerer Punkt */
  function printLayer(ctx, sep, values, ink, step, dpr) {
    const W = ctx.canvas.width, H = ctx.canvas.height;
    const a = ink.angle * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const half = Math.hypot(W, H) / 2, cx = W / 2, cy = H / 2;
    const ox = ink.offset[0] * dpr, oy = ink.offset[1] * dpr;
    ctx.fillStyle = ink.color;
    ctx.beginPath();
    for (let v = -half; v <= half; v += step) {
      for (let u = -half; u <= half; u += step) {
        const x = cx + u * cos - v * sin, y = cy + u * sin + v * cos;
        if (x < -step || y < -step || x > W + step || y > H + step) continue;
        const px = Math.min(sep.sw - 1, Math.max(0, Math.floor(x / W * sep.sw)));
        const py = Math.min(sep.sh - 1, Math.max(0, Math.floor(y / H * sep.sh)));
        const val = values[py * sep.sw + px];
        if (val < 0.04) continue;
        const r = step * 0.62 * Math.sqrt(val);
        ctx.moveTo(x + ox + r, y + oy);
        ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }

  function print(canvas, src, opt) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(2, global.devicePixelRatio || 1);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    const sep = separate(src, w, h, opt.posY);
    const step = opt.cell * dpr;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'multiply';
    printLayer(ctx, sep, sep.blue, INKS.blue, step, dpr);
    printLayer(ctx, sep, sep.pink, INKS.pink, step, dpr);
    ctx.globalCompositeOperation = 'source-over';
  }

  /* frames: [{ wrap, img, key, posY }] – legt je ein Riso-Canvas an, gedruckt wird nur im Riso-Design */
  const jobs = [];
  function init(frames, cell) {
    const A = global.Ascii;
    if (!A || !A.readableSource) return;
    frames.forEach(f => {
      if (!f.wrap || !f.img) return;
      const canvas = document.createElement('canvas');
      canvas.className = 'riso-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      f.wrap.appendChild(canvas);
      const job = { canvas, src: null, done: false, opt: { posY: f.posY == null ? 0.5 : f.posY, cell } };
      jobs.push(job);
      A.readableSource(f.img, f.key).then(src => {
        job.src = src;
        refresh();
        A.onResize(f.wrap, () => { job.done = false; refresh(); });
      }).catch(() => { canvas.remove(); });
    });
  }

  function refresh() {
    if (!isRiso()) return;
    jobs.forEach(j => {
      if (!j.src || j.done) return;
      print(j.canvas, j.src, j.opt);
      j.done = j.canvas.width > 0;
    });
  }

  global.Riso = { init, refresh };
})(window);
