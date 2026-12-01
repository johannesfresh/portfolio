/* portrait3d.js – Porträt als 3D-Punktwolke.
   Das freigestellte Foto (me.webp, mit Transparenz) wird abgetastet: jeder Punkt bekommt Farbe und Helligkeit
   aus dem Bild und eine Tiefe aus der Silhouette (je weiter innen, desto weiter vorne) plus etwas Helligkeit.
   Beim Laden fliegen die Punkte von außen zusammen, der Kopf dreht sich leicht zur Maus, Punkte unter der Maus
   weichen aus, ein Klick lässt sie zerstieben und wieder zusammenfinden. Eine helle Linie tastet das Bild ab.
   Ohne Bewegungswunsch (prefers-reduced-motion) wird nur ein ruhiges Standbild gezeichnet. */
(function (global) {
  'use strict';

  const reduceMotion = !!(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const COLS_DESKTOP = 104, COLS_PHONE = 92;
  const DEPTH = 0.34;          // Tiefe des Kopfes relativ zur Bildbreite
  const PERSPECTIVE = 2.4;     // Abstand der Kamera
  const INTRO_S = 2.1;         // Dauer des Zusammenfliegens
  const MAX_YAW = 0.55, MAX_PITCH = 0.28;
  const SPRING = 0.075, DAMP = 0.84;
  const SCAN_EVERY = 6.5;      // Sekunden zwischen zwei Abtast-Linien

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const easeOut = k => 1 - Math.pow(1 - k, 3);

  // Mehrfacher Kastenfilter als günstige Näherung an "Abstand zum Rand"
  function blurField(src, w, h, r, passes) {
    let a = Float32Array.from(src), b = new Float32Array(w * h);
    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < h; y++) {
        let acc = 0;
        for (let x = -r; x <= r; x++) acc += a[y * w + clamp(x, 0, w - 1)];
        for (let x = 0; x < w; x++) {
          b[y * w + x] = acc / (2 * r + 1);
          acc += a[y * w + clamp(x + r + 1, 0, w - 1)] - a[y * w + clamp(x - r, 0, w - 1)];
        }
      }
      for (let x = 0; x < w; x++) {
        let acc = 0;
        for (let y = -r; y <= r; y++) acc += b[clamp(y, 0, h - 1) * w + x];
        for (let y = 0; y < h; y++) {
          a[y * w + x] = acc / (2 * r + 1);
          acc += b[clamp(y + r + 1, 0, h - 1) * w + x] - b[clamp(y - r, 0, h - 1) * w + x];
        }
      }
    }
    return a;
  }

  // Bild in eine Punktliste verwandeln
  function sample(img, cols, accent) {
    const rows = Math.round(cols * img.naturalHeight / img.naturalWidth);
    const c = document.createElement('canvas');
    c.width = cols; c.height = rows;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0, cols, rows);
    const d = g.getImageData(0, 0, cols, rows).data;
    const alpha = new Float32Array(cols * rows);
    for (let i = 0; i < alpha.length; i++) alpha[i] = d[i * 4 + 3] / 255;
    const thick = blurField(alpha, cols, rows, Math.max(2, Math.round(cols * 0.06)), 3);

    const pts = [];
    const aspect = rows / cols;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if (alpha[i] < 0.5) continue;
      const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2];
      // Kontrast anheben, damit Gesicht und Brille in der Wolke klar lesbar sind
      const lum = clamp(((0.299 * r + 0.587 * gg + 0.114 * b) / 255 - 0.1) * 1.55, 0, 1);
      // leichtes Zittern im Raster, damit keine sichtbaren Zeilen entstehen
      const jx = (hash(i * 1.7) - 0.5) * 0.8, jy = (hash(i * 2.9) - 0.5) * 0.8;
      const px = (x + 0.5 + jx) / cols - 0.5;
      const py = ((y + 0.5 + jy) / rows - 0.5) * aspect;
      const pz = (Math.pow(thick[i], 0.75) + (lum - 0.5) * 0.12) * DEPTH;
      // Farbe: Foto leicht entsättigt, mit dem Akzent der Seite gemischt
      const mix = 0.3, sat = 0.6, grey = lum * 255;
      const cr = clamp((grey + (r - grey) * sat) * (1 - mix) + accent[0] * mix * (0.35 + lum), 0, 255);
      const cg = clamp((grey + (gg - grey) * sat) * (1 - mix) + accent[1] * mix * (0.35 + lum), 0, 255);
      const cb = clamp((grey + (b - grey) * sat) * (1 - mix) + accent[2] * mix * (0.35 + lum), 0, 255);
      pts.push({ x: px, y: py, z: pz, lum, col: 'rgb(' + (cr | 0) + ',' + (cg | 0) + ',' + (cb | 0) + ')' });
    }
    return { pts, aspect };
  }

  function create(opt) {
    const { wrap, img, canvas, button } = opt;
    const accent = opt.accent || [143, 163, 255];
    const ctx = canvas.getContext('2d');
    let cloud = null, n = 0, cols = COLS_DESKTOP;
    // Arbeitsfelder: Startposition fürs Intro, Verzögerung, Federversatz in Bildschirm-Pixeln
    let sx, sy, sz, delay, ox, oy, vx, vy;
    let W = 0, H = 0, dpr = 1, scale = 1;
    let visible = false, showCloud = true, raf = 0, t0 = -1, last = 0;
    let yaw = 0, pitch = 0, tYaw = 0, tPitch = 0;
    let mx = -9999, my = -9999, mouseIn = false;
    let burstAt = -1, lastInput = 0, skip = false;
    const IDLE_AFTER_S = 2;      // ohne Eingabe nur jedes zweite Bild zeichnen (Akku schonen)

    function layout() {
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (!cw || !ch) return false;
      dpr = Math.min(2, global.devicePixelRatio || 1);
      W = Math.round(cw * dpr); H = Math.round(ch * dpr);
      if (canvas.width !== W) canvas.width = W;
      if (canvas.height !== H) canvas.height = H;
      // Kopfbreite so wählen, dass das Bild das Feld wie "cover" füllt
      scale = Math.max(W, H / (cloud ? cloud.aspect : 1.333));
      return true;
    }

    function build() {
      cols = global.matchMedia('(max-width: 560px)').matches ? COLS_PHONE : COLS_DESKTOP;
      cloud = sample(img, cols, accent);
      n = cloud.pts.length;
      sx = new Float32Array(n); sy = new Float32Array(n); sz = new Float32Array(n); delay = new Float32Array(n);
      ox = new Float32Array(n); oy = new Float32Array(n); vx = new Float32Array(n); vy = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const p = cloud.pts[i];
        // Start: weit verstreut auf einer Kugelschale
        const a = hash(i * 0.913) * Math.PI * 2, e = (hash(i * 1.31) - 0.5) * Math.PI;
        const rad = 1.1 + hash(i * 2.17) * 1.2;
        sx[i] = Math.cos(a) * Math.cos(e) * rad; sy[i] = Math.sin(e) * rad * 0.8; sz[i] = Math.sin(a) * Math.cos(e) * rad;
        delay[i] = 0.55 * (p.y / cloud.aspect + 0.5) + 0.35 * hash(i * 3.7);
      }
    }

    function frame(ts) {
      raf = 0;
      if (!visible || !showCloud || !cloud) return;
      if (!W && !layout()) return;
      const t = ts / 1000;
      if (t0 < 0) t0 = t;
      const el = t - t0;
      const idle = el > INTRO_S + 1 && t - lastInput > IDLE_AFTER_S && burstAt < 0;
      skip = idle && !skip;
      if (skip) { if (!reduceMotion) raf = requestAnimationFrame(frame); return; }
      const dt = Math.min(0.05, last ? t - last : 0.016); last = t;

      // Blickrichtung: zur Maus, sonst sanftes Pendeln
      if (!reduceMotion) {
        if (!mouseIn) { tYaw = Math.sin(el * 0.45) * 0.32; tPitch = Math.sin(el * 0.31) * 0.08; }
        yaw += (tYaw - yaw) * Math.min(1, dt * 4);
        pitch += (tPitch - pitch) * Math.min(1, dt * 4);
      }
      const cy = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const cx0 = W / 2, cy0 = H / 2 + H * 0.02;
      const scan = ((el % SCAN_EVERY) / 2.2) * 1.4 - 0.7; // y-Position der Abtast-Linie (außerhalb = aus)
      const R = Math.min(W, H) * 0.16, R2 = R * R;
      const burst = burstAt >= 0;

      ctx.clearRect(0, 0, W, H);
      // Punktgröße relativ zum Rasterabstand: deutlich kleiner als die Lücke, damit es als Wolke lesbar bleibt
      const dotBase = (scale / cols) * 0.5;

      for (let i = 0; i < n; i++) {
        const p = cloud.pts[i];
        // Intro: vom Startpunkt zur Zielposition
        let k = reduceMotion ? 1 : clamp((el - delay[i]) / (INTRO_S * 0.55), 0, 1);
        k = easeOut(k);
        const x = sx[i] + (p.x - sx[i]) * k, y = sy[i] + (p.y - sy[i]) * k, z = sz[i] + (p.z - sz[i]) * k;
        // Drehen: erst um die senkrechte, dann um die waagerechte Achse
        const x1 = x * cy + z * syw, z1 = -x * syw + z * cy;
        const y1 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
        const f = PERSPECTIVE / (PERSPECTIVE - z2);
        let X = cx0 + x1 * f * scale, Y = cy0 + y1 * f * scale;

        if (!reduceMotion) {
          // Maus schiebt Punkte weg, Feder holt sie zurück
          const dx = X + ox[i] - mx, dy = Y + oy[i] - my, d2 = dx * dx + dy * dy;
          if (d2 < R2 && d2 > 1) {
            const d = Math.sqrt(d2), push = (1 - d / R) * 9 * dpr;
            vx[i] += (dx / d) * push; vy[i] += (dy / d) * push;
          }
          if (burst) {
            const a = hash(i * 5.3 + burstAt) * Math.PI * 2, s = (20 + hash(i * 7.1) * 90) * dpr;
            vx[i] += Math.cos(a) * s; vy[i] += Math.sin(a) * s;
          }
          vx[i] = (vx[i] - ox[i] * SPRING) * DAMP; vy[i] = (vy[i] - oy[i] * SPRING) * DAMP;
          ox[i] += vx[i]; oy[i] += vy[i];
          X += ox[i]; Y += oy[i];
        }

        const depth = clamp((z2 + 0.6) / 1.2, 0, 1);
        let alpha = Math.min(1, (0.55 + 0.45 * depth) * (0.25 + 0.75 * k) * (0.4 + 0.9 * p.lum));
        let size = dotBase * f * (0.35 + p.lum * 1.7);
        let col = p.col;
        // Abtast-Linie: Punkte in einem schmalen Band leuchten im Akzent auf
        const band = Math.abs(p.y / cloud.aspect - scan);
        if (!reduceMotion && k === 1 && band < 0.025) {
          alpha = 1; size *= 1.6; col = 'rgb(' + accent.join(',') + ')';
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = col;
        ctx.fillRect(X - size / 2, Y - size / 2, size, size);
      }
      ctx.globalAlpha = 1;
      if (burst) burstAt = -1;
      if (!reduceMotion) raf = requestAnimationFrame(frame);
    }

    function kick() { if (!raf && visible && showCloud) raf = requestAnimationFrame(frame); }

    function setShow(v) {
      showCloud = v;
      canvas.style.visibility = v ? 'visible' : 'hidden';
      wrap.classList.toggle('show-cloud', v); // CSS blendet dann das Foto darunter aus
      if (button) button.setAttribute('aria-pressed', String(v));
      if (v) { W = 0; kick(); }
    }

    // Maus irgendwo auf der Seite: der Kopf schaut in ihre Richtung
    global.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch' || !canvas.clientWidth) return;
      const r = canvas.getBoundingClientRect();
      const nx = (e.clientX - (r.left + r.width / 2)) / Math.max(r.width, 1);
      const ny = (e.clientY - (r.top + r.height / 2)) / Math.max(r.height, 1);
      tYaw = clamp(nx * 0.9, -MAX_YAW, MAX_YAW);
      tPitch = clamp(-ny * 0.5, -MAX_PITCH, MAX_PITCH);
      mouseIn = true;
      lastInput = performance.now() / 1000;
      const inside = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
      mx = inside ? (e.clientX - r.left) * dpr : -9999; my = inside ? (e.clientY - r.top) * dpr : -9999;
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => { mouseIn = false; mx = my = -9999; });
    wrap.addEventListener('pointerleave', () => { mx = my = -9999; });
    // Klick oder Antippen: Punkte zerstieben und finden wieder zusammen
    canvas.addEventListener('click', () => { burstAt = Math.random() * 100; lastInput = performance.now() / 1000; kick(); });
    canvas.style.cursor = 'pointer';

    if (button) button.addEventListener('click', e => { e.stopPropagation(); setShow(!showCloud); });

    const ready = img.complete && img.naturalWidth ? Promise.resolve() : new Promise((res, rej) => {
      img.addEventListener('load', res, { once: true }); img.addEventListener('error', rej, { once: true });
    });
    ready.then(() => {
      build();
      wrap.classList.add('ascii-ready', 'cloud-ready');
      if (button) button.hidden = false;
      setShow(true);
      if ('IntersectionObserver' in global) {
        new IntersectionObserver(es => es.forEach(en => { visible = en.isIntersecting; if (visible) kick(); }), { rootMargin: '80px' }).observe(wrap);
      } else { visible = true; kick(); }
      // Größe ändert sich (Fenster, Designwechsel): neu ausmessen
      if ('ResizeObserver' in global) new ResizeObserver(() => { W = 0; kick(); }).observe(canvas);
    }).catch(() => wrap.classList.add('ascii-failed'));

    return { replay() { t0 = -1; kick(); } };
  }

  global.Portrait3D = { create };
})(window);
