/* topo.js – Design "Karte": Höhenlinien als Kartenpapier und ein Höhenprofil als Lesefortschritt.
   Die Höhenlinien entstehen einmal als nahtlos kachelbare Grafik (periodisches Rauschen + Marching Squares)
   und liegen dann als Hintergrundbild auf der Seite. Läuft nur, solange <html data-design="topo"> gesetzt ist. */
(function () {
  'use strict';

  const root = document.documentElement;
  const TILE_PX = 900;        // Kachelgröße in CSS-Pixeln
  const STEP_PX = 6;          // Abstand der Messpunkte für die Linien
  const LEVELS = 22;          // Anzahl Höhenstufen
  const INDEX_EVERY = 5;      // jede fünfte Linie ist eine dickere Zähllinie
  const SEED = 7;
  const ALT_VALLEY_M = 312;   // Höhe im Tal (Seitenanfang)
  const ALT_CLIMB_M = 2100;   // Anstieg bis zum Gipfel (Seitenende)

  const isActive = () => root.getAttribute('data-design') === 'topo';

  /* ---------- Periodisches Wertrauschen: die Kachel passt an allen Rändern zusammen ---------- */
  function hash(x, y, period, octave) {
    const xi = ((x % period) + period) % period;
    const yi = ((y % period) + period) % period;
    let h = (Math.imul(xi, 374761393) + Math.imul(yi, 668265263) + Math.imul(SEED + octave * 101, 2147483647)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  const smooth = t => t * t * (3 - 2 * t);

  function valueNoise(u, v, period, octave) {
    const x = u * period, y = v * period;
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = smooth(x - x0), fy = smooth(y - y0);
    const a = hash(x0, y0, period, octave), b = hash(x0 + 1, y0, period, octave);
    const c = hash(x0, y0 + 1, period, octave), d = hash(x0 + 1, y0 + 1, period, octave);
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  }

  // u, v in [0, 1): Höhe als Summe mehrerer Rauschebenen
  function height(u, v) {
    return valueNoise(u, v, 3, 0) * 0.55 + valueNoise(u, v, 6, 1) * 0.28 + valueNoise(u, v, 12, 2) * 0.12 + valueNoise(u, v, 24, 3) * 0.05;
  }

  /* ---------- Marching Squares: Liniensegmente für eine Höhenstufe ---------- */
  function sampleGrid(n) {
    const g = new Float32Array((n + 1) * (n + 1));
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) g[j * (n + 1) + i] = height((i % n) / n, (j % n) / n);
    }
    return g;
  }

  function contourSegments(g, n, level, cell) {
    const out = [];
    const w = n + 1;
    const lerp = (a, b) => (level - a) / (b - a);
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        const tl = g[j * w + i], tr = g[j * w + i + 1], br = g[(j + 1) * w + i + 1], bl = g[(j + 1) * w + i];
        const code = (tl > level ? 8 : 0) | (tr > level ? 4 : 0) | (br > level ? 2 : 0) | (bl > level ? 1 : 0);
        if (code === 0 || code === 15) continue;
        const x = i * cell, y = j * cell;
        const top = [x + lerp(tl, tr) * cell, y];
        const right = [x + cell, y + lerp(tr, br) * cell];
        const bottom = [x + lerp(bl, br) * cell, y + cell];
        const left = [x, y + lerp(tl, bl) * cell];
        switch (code) {
          case 1: case 14: out.push(left, bottom); break;
          case 2: case 13: out.push(bottom, right); break;
          case 3: case 12: out.push(left, right); break;
          case 4: case 11: out.push(top, right); break;
          case 6: case 9: out.push(top, bottom); break;
          case 7: case 8: out.push(left, top); break;
          case 5: out.push(left, top, bottom, right); break;
          case 10: out.push(left, bottom, top, right); break;
        }
      }
    }
    return out;
  }

  let tileUrl = null;

  function buildTile() {
    const color = getComputedStyle(root).getPropertyValue('--contour').trim() || '#c49a6c';
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = Math.round(TILE_PX * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';

    const n = Math.round(TILE_PX / STEP_PX);
    const cell = TILE_PX / n;
    const g = sampleGrid(n);
    for (let k = 1; k < LEVELS; k++) {
      const isIndex = k % INDEX_EVERY === 0;
      const segs = contourSegments(g, n, k / LEVELS, cell);
      ctx.lineWidth = isIndex ? 1.5 : 0.8;
      ctx.globalAlpha = isIndex ? 0.8 : 0.5;
      ctx.beginPath();
      for (let s = 0; s < segs.length; s += 2) {
        ctx.moveTo(segs[s][0], segs[s][1]);
        ctx.lineTo(segs[s + 1][0], segs[s + 1][1]);
      }
      ctx.stroke();
    }
    canvas.toBlob(blob => {
      if (!blob) return;
      if (tileUrl) URL.revokeObjectURL(tileUrl);
      tileUrl = URL.createObjectURL(blob);
      root.style.setProperty('--topo-tile', 'url("' + tileUrl + '")');
      root.style.setProperty('--topo-size', TILE_PX + 'px');
    });
  }

  /* ---------- Höhenprofil als Lesefortschritt ---------- */
  let profile = null;
  let altEl = null;
  let ticking = false;

  function buildProfile() {
    profile = document.createElement('div');
    profile.className = 'topo-profile';
    profile.setAttribute('aria-hidden', 'true');
    // Weg vom Tal (links) zum Gipfel (rechts), mit Zwischenkuppen
    const pts = [[0, 34], [8, 31], [15, 33], [24, 25], [31, 27], [40, 20], [48, 22], [57, 14], [64, 17], [73, 10], [81, 12], [90, 5], [100, 2]];
    const line = pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');
    const area = line + ' L100 40 L0 40 Z';
    const shape = '<path class="tp-area" d="' + area + '"/><path class="tp-line" d="' + line + '" vector-effect="non-scaling-stroke"/>';
    profile.innerHTML =
      '<svg viewBox="0 0 100 40" preserveAspectRatio="none">' + shape + '<g class="tp-done">' + shape + '</g></svg>' +
      '<span class="tp-alt"></span>';
    altEl = profile.querySelector('.tp-alt');
    document.body.appendChild(profile);
  }

  function updateProgress() {
    ticking = false;
    if (!profile) return;
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    profile.style.setProperty('--p', p.toFixed(4));
    altEl.textContent = Math.round(ALT_VALLEY_M + p * ALT_CLIMB_M).toLocaleString('de-DE') + ' m';
  }

  function onScroll() {
    if (!ticking && isActive()) { ticking = true; requestAnimationFrame(updateProgress); }
  }

  function refresh() {
    if (!isActive()) return;
    if (!tileUrl) buildTile();
    if (!profile) buildProfile();
    updateProgress();
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  window.Topo = { refresh };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();
})();
