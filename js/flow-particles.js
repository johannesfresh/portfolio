/* flow-particles.js – Design "Pipeline": ASCII-Bilder setzen sich aus Partikeln zusammen,
   die von der Seite hereinfliegen. Jeder Partikel ist eine echte Kachel aus dem laufenden Canvas
   (jedes Bild live abgegriffen, mit demselben CSS-Filter wie das Original). Wenn alle gelandet sind,
   ergibt das Mosaik Pixel für Pixel das Bild, und das echte Canvas übernimmt ohne Überblendung. */
(function () {
  'use strict';

  const MAX_DESKTOP = 6000;   // Kacheln pro Bild am Desktop
  const MAX_PHONE = 1800;     // ... und am Handy
  const MIN_TILE = 6;         // kleinste Kachel in CSS-Pixeln
  const DUR = 1.25;           // Flugzeit einer Kachel in Sekunden
  const SWEEP = 0.55;         // Verzögerung quer über das Bild: die Seite, von der sie kommen, ist zuerst fertig
  const JITTER = 0.35;        // zufällige Zusatz-Verzögerung
  const GROW = 0.9;           // Kacheln sind im Flug bis zu 90 % größer

  const small = () => window.innerWidth < 700;
  const easeOut = t => 1 - Math.pow(1 - t, 4);
  let swarms = [], raf = 0;

  function makeLayer(canvas) {
    const layer = document.createElement('canvas');
    layer.className = 'fl-particles';
    layer.setAttribute('aria-hidden', 'true');
    // gleicher Farbfilter wie das Ziel, damit die Kacheln genau so aussehen
    layer.style.filter = getComputedStyle(canvas).filter;
    document.body.appendChild(layer);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    layer.width = Math.round(window.innerWidth * dpr);
    layer.height = Math.round(window.innerHeight * dpr);
    return { layer, ctx: layer.getContext('2d'), dpr };
  }

  /* Raster aus Kacheln; ganz leere (durchsichtige) Kacheln fliegen nicht */
  function tiles(canvas) {
    const w = canvas.width, h = canvas.height, cw = canvas.clientWidth, ch = canvas.clientHeight;
    if (!w || !h || !cw || !ch) return [];
    let data = null;
    try { data = canvas.getContext('2d').getImageData(0, 0, w, h).data; } catch (e) { return []; }
    const d = w / cw;
    const step = Math.max(MIN_TILE, Math.ceil(Math.sqrt((cw * ch) / (small() ? MAX_PHONE : MAX_DESKTOP))));
    const out = [];
    for (let ty = 0; ty < ch; ty += step) {
      for (let tx = 0; tx < cw; tx += step) {
        const tw = Math.min(step, cw - tx), th = Math.min(step, ch - ty);
        let filled = false;
        for (let s = 0; s < 9 && !filled; s++) {
          const px = Math.min(w - 1, ((tx + ((s % 3) + 0.5) * tw / 3) * d) | 0);
          const py = Math.min(h - 1, ((ty + (((s / 3) | 0) + 0.5) * th / 3) * d) | 0);
          if (data[(py * w + px) * 4 + 3] > 8) filled = true;
        }
        if (filled) out.push({ tx, ty, tw, th });
      }
    }
    return out;
  }

  function radiusOf(canvas) {
    const r = parseFloat(getComputedStyle(canvas.parentElement).borderTopLeftRadius);
    return isFinite(r) ? r : 0;
  }

  function drawSwarm(s, now) {
    const { ctx, dpr, canvas } = s;
    const vw = window.innerWidth, vh = window.innerHeight;
    const r = canvas.getBoundingClientRect();
    const d = canvas.width / canvas.clientWidth;
    const t0 = (now - s.start) / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);
    ctx.imageSmoothingEnabled = false;
    let flying = 0;
    const landed = [];
    for (const p of s.parts) {
      const k = Math.min(1, Math.max(0, (t0 - p.delay) / DUR));
      if (k <= 0) { flying++; continue; }
      if (k >= 1) { landed.push(p); continue; }
      flying++;
      const e = easeOut(k), u = 1 - e;
      const tx = r.left + p.tx, ty = r.top + p.ty;
      // quadratische Bézierkurve: Start → Schwung → Ziel
      const x = u * u * p.sx + 2 * u * e * p.cx + e * e * tx;
      const y = u * u * p.sy + 2 * u * e * (ty + p.cy) + e * e * ty;
      const g = 1 + (1 - e) * GROW;
      ctx.globalAlpha = Math.min(1, k * 5);
      ctx.drawImage(canvas, p.tx * d, p.ty * d, p.tw * d, p.th * d, x - (p.tw * (g - 1)) / 2, y - (p.th * (g - 1)) / 2, p.tw * g, p.th * g);
    }
    ctx.globalAlpha = 1;
    // Gelandete Kacheln: genau an ihrem Platz, in der Rundung des Rahmens
    ctx.save();
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(r.left, r.top, r.width, r.height, s.radius); else ctx.rect(r.left, r.top, r.width, r.height);
    ctx.clip();
    if (!flying) {
      ctx.drawImage(canvas, r.left, r.top, r.width, r.height); // alles da: das ganze Bild auf einmal
    } else {
      for (const p of landed) ctx.drawImage(canvas, p.tx * d, p.ty * d, p.tw * d, p.th * d, r.left + p.tx, r.top + p.ty, p.tw, p.th);
    }
    ctx.restore();
    return flying === 0;
  }

  function frame(now) {
    raf = 0;
    swarms = swarms.filter(s => {
      if (s.done) { s.layer.remove(); return false; } // ein Bild nach der Übergabe abbauen
      if (drawSwarm(s, now)) { s.done = true; s.resolve(true); }
      return true;
    });
    if (swarms.length) raf = requestAnimationFrame(frame);
  }

  /* Ein Canvas aus Kacheln zusammensetzen; side = -1 (von links) oder 1 (von rechts).
     Das Promise erfüllt sich in dem Bild, in dem das Mosaik vollständig ist: dann das echte Canvas zeigen. */
  function assemble(canvas, opt) {
    const side = (opt && opt.side) || 1;
    const parts = tiles(canvas);
    if (parts.length < 20) return Promise.resolve(false);
    const r = canvas.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
    const cw = canvas.clientWidth;
    parts.forEach(p => {
      const across = side < 0 ? p.tx / cw : 1 - p.tx / cw; // Nähe zur Startseite
      p.delay = across * SWEEP + Math.random() * JITTER;
      p.sx = side < 0 ? -40 - Math.random() * 260 : vw + 40 + Math.random() * 260;
      p.sy = r.top + p.ty + (Math.random() - 0.5) * vh * 0.9;
      p.cx = (side < 0 ? 0.2 : 0.8) * vw + (Math.random() - 0.5) * vw * 0.3;
      p.cy = (Math.random() - 0.5) * 380;
    });
    return new Promise(resolve => {
      swarms.push(Object.assign(makeLayer(canvas), { canvas, parts, radius: radiusOf(canvas), start: performance.now(), resolve }));
      if (!raf) raf = requestAnimationFrame(frame);
    });
  }

  function stopAll() {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    swarms.forEach(s => { s.layer.remove(); if (!s.done) s.resolve(false); });
    swarms = [];
  }

  window.FlowParticles = { assemble, stopAll };
})();
