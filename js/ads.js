/* ads.js – Eleo-Marketing: 3D-Kampagnen-Diagramm in ASCII (Raymarching)
   5 Wochen x 4 Kampagnen als Säulen in Google-Farben. Die Werte wachsen und atmen,
   der Trend steigt nach rechts; ein Mauszeiger klickt auf die beste Säule.
   Die Werte sind dekorativ, keine echten Kampagnendaten. */
(function (global) {
  'use strict';
  const { GI, rampChar, hash, clamp01 } = global.Ascii;

  function adsScene() {
    const NX = 5, NZ = 4, S = 0.44, B = 0.15;                 // Raster, Abstand, halbe Säulenbreite
    const X0 = -(NX - 1) * S / 2, Z0 = -(NZ - 1) * S / 2;
    const FARBE = [[66, 133, 244], [234, 67, 53], [251, 188, 5], [52, 168, 83]].map(c => c.map(v => v / 255));
    const H = new Float32Array(NX * NZ);
    const BOX = [X0 - B - 0.05, 0, Z0 - B - 0.05, -X0 + B + 0.05, 2.2, -Z0 + B + 0.05];
    let MAT = 0, cols = 0, rows = 0, asp = 1;

    const norm = v => { const n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; };
    const LS = norm([0.5, 0.85, 0.45]);

    function sdBox(px, py, pz, bx, by, bz) {
      const qx = Math.abs(px) - bx, qy = Math.abs(py) - by, qz = Math.abs(pz) - bz;
      const ox = qx > 0 ? qx : 0, oy = qy > 0 ? qy : 0, oz = qz > 0 ? qz : 0;
      return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0) - 0.025;
    }
    function bar(px, py, pz, i, j) {
      const h = H[j * NX + i];
      return sdBox(px - (X0 + i * S), py - h / 2, pz - (Z0 + j * S), B - 0.025, h / 2, B - 0.025);
    }
    function map(px, py, pz) {
      let i = Math.round((px - X0) / S), j = Math.round((pz - Z0) / S);
      i = i < 0 ? 0 : i >= NX ? NX - 1 : i; j = j < 0 ? 0 : j >= NZ ? NZ - 1 : j;
      const i2 = px > X0 + i * S ? Math.min(NX - 1, i + 1) : Math.max(0, i - 1);
      const j2 = pz > Z0 + j * S ? Math.min(NZ - 1, j + 1) : Math.max(0, j - 1);
      let d = bar(px, py, pz, i, j); MAT = j;
      let e = bar(px, py, pz, i2, j); if (e < d) { d = e; MAT = j; }
      e = bar(px, py, pz, i, j2); if (e < d) { d = e; MAT = j2; }
      e = bar(px, py, pz, i2, j2); if (e < d) { d = e; MAT = j2; }
      return d;
    }
    function slab(ro, rd) {
      let t0 = 0, t1 = 1e9;
      for (let k = 0; k < 3; k++) {
        const inv = 1 / (Math.abs(rd[k]) > 1e-9 ? rd[k] : 1e-9);
        let a = (BOX[k] - ro[k]) * inv, b = (BOX[k + 3] - ro[k]) * inv;
        if (a > b) { const t = a; a = b; b = t; }
        if (a > t0) t0 = a;
        if (b < t1) t1 = b;
        if (t0 > t1) return null;
      }
      return [t0, t1];
    }
    function shadow(px, py, pz) {
      const hit = slab([px, py, pz], LS);
      if (!hit) return 1;
      let res = 1, t = Math.max(0.02, hit[0]);
      for (let k = 0; k < 26 && t < hit[1]; k++) {
        const h = map(px + LS[0] * t, py + LS[1] * t, pz + LS[2] * t);
        if (h < 0.001) return 0.12;
        res = Math.min(res, 8 * h / t);
        t += Math.max(0.015, h);
      }
      return Math.max(0.12, res);
    }

    function setup(s) { cols = s.cols; rows = s.rows; asp = (cols * s.cellW) / (rows * s.cellH); }

    function render(s, t) {
      // Werte: Aufwärtstrend nach rechts, jede Kampagne atmet in eigener Phase
      let best = 0;
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) {
        const k = j * NX + i, grow = clamp01((t % 14) / 2.2 - i * 0.12);            // Säulen wachsen nacheinander
        const v = (0.35 + 0.22 * i) * (0.75 + 0.25 * Math.sin(t * 0.7 + j * 1.4 + i * 0.6)) * (1 - 0.12 * j);
        H[k] = 0.04 + v * (1 - Math.pow(1 - grow, 3)) * 1.55;
        if (H[k] > H[best]) best = k;
      }
      const a = 0.62 + Math.sin(t * 0.22) * 0.38, D = 3.1;
      const ro = [Math.sin(a) * D, 1.55, Math.cos(a) * D];
      const f = norm([-ro[0], 0.55 - ro[1], -ro[2]]);
      const rt = norm([-f[2], 0, f[0]]);
      const up = [rt[1] * f[2] - rt[2] * f[1], rt[2] * f[0] - rt[0] * f[2], rt[0] * f[1] - rt[1] * f[0]];
      const fl = 2.5, C = s.chars, R = s.rgba;
      // Mauszeiger schwebt über der höchsten Säule und "klickt"
      const bi = best % NX, bj = Math.floor(best / NX), click = (t * 0.9) % 1;
      const cur = [X0 + bi * S, H[best] + 0.22 + 0.08 * Math.abs(Math.sin(click * Math.PI)), Z0 + bj * S];
      const cx = cur[0] - ro[0], cy = cur[1] - ro[1], cz = cur[2] - ro[2];
      const cdz = cx * f[0] + cy * f[1] + cz * f[2];
      const csx = Math.round(((cx * rt[0] + cy * rt[1] + cz * rt[2]) / cdz * fl / asp + 1) / 2 * cols - 0.5);
      const csy = Math.round((1 - (cx * up[0] + cy * up[1] + cz * up[2]) / cdz * fl) / 2 * rows - 0.5);

      for (let y = 0; y < rows; y++) {
        const v = -((y + 0.5) / rows * 2 - 1);
        for (let x = 0; x < cols; x++) {
          const u = ((x + 0.5) / cols * 2 - 1) * asp, i = y * cols + x, k4 = i * 4;
          const rd = norm([f[0] * fl + rt[0] * u + up[0] * v, f[1] * fl + rt[1] * u + up[1] * v, f[2] * fl + rt[2] * u + up[2] * v]);
          let tHit = -1, mat = 0;
          const bb = slab(ro, rd);
          if (bb) {
            let tt = bb[0];
            for (let k = 0; k < 64 && tt < bb[1]; k++) {
              const d = map(ro[0] + rd[0] * tt, ro[1] + rd[1] * tt, ro[2] + rd[2] * tt);
              if (d < 0.0015) { tHit = tt; mat = MAT; break; }
              tt += d;
            }
          }
          const tg = rd[1] < 0 ? -ro[1] / rd[1] : -1;
          let rgb, lum, g = -1;
          if (tHit > 0 && (tg < 0 || tHit < tg)) {
            const px = ro[0] + rd[0] * tHit, py = ro[1] + rd[1] * tHit, pz = ro[2] + rd[2] * tHit, e = 0.002;
            const n = norm([map(px + e, py, pz) - map(px - e, py, pz), map(px, py + e, pz) - map(px, py - e, pz), map(px, py, pz + e) - map(px, py, pz - e)]);
            const dif = Math.max(0, n[0] * LS[0] + n[1] * LS[1] + n[2] * LS[2]);
            const sh = dif > 0 ? shadow(px + n[0] * 0.004, py + n[1] * 0.004, pz + n[2] * 0.004) : 0;
            const ao = clamp01(0.55 + py * 0.6);                                   // unten an der Säule dunkler
            const hx = LS[0] - rd[0], hy = LS[1] - rd[1], hz = LS[2] - rd[2], hl = Math.hypot(hx, hy, hz);
            const spec = Math.pow(Math.max(0, (n[0] * hx + n[1] * hy + n[2] * hz) / hl), 24) * 0.45 * sh;
            const al = FARBE[mat], li = 0.22 * ao + 0.95 * dif * sh;
            rgb = [255 * Math.min(1, al[0] * li * 1.3 + spec), 255 * Math.min(1, al[1] * li * 1.3 + spec), 255 * Math.min(1, al[2] * li * 1.3 + spec)];
            lum = clamp01(0.12 + 0.15 * ao + 0.7 * dif * sh + spec);
            // Oberkante als Linie, Seiten mit feinen Messstrichen
            if (n[1] > 0.9) g = lum > 0.5 ? GI['='] : GI['-'];
            else if ((py * 18) % 1 < 0.12 && lum > 0.3) g = GI['_'];
          } else if (tg > 0) {
            const px = ro[0] + rd[0] * tg, pz = ro[2] + rd[2] * tg;
            const inside = Math.abs(px) < -X0 + 0.45 && Math.abs(pz) < -Z0 + 0.45;
            const fade = clamp01((3.2 - Math.hypot(px, pz)) / 1.4);
            const sh = fade > 0 ? shadow(px, 0.002, pz) : 1;
            const gx = Math.abs(((px - X0 + S / 2) / S) % 1 - 0.5), gz = Math.abs(((pz - Z0 + S / 2) / S) % 1 - 0.5);
            const line = inside && (gx > 0.46 || gz > 0.46);
            // ruhiger Boden: nur Rasterlinien und Schatten sichtbar
            lum = line ? 0.4 * fade : (inside ? 0.1 + 0.12 * sh : 0.03 * sh) * fade;
            rgb = line ? [100, 120, 185] : [40 + 30 * sh, 50 + 34 * sh, 80 + 50 * sh];
            if (line && fade > 0.2) g = gx > 0.46 && gz > 0.46 ? GI['+'] : gx > 0.46 ? GI['|'] : GI['-'];
          } else {
            rgb = [40, 50, 90];
            lum = hash(i * 1.913) > 0.986 ? 0.12 : 0;
          }
          // Mauszeiger
          const dxc = x - csx, dyc = y - csy;
          if (dxc >= 0 && dxc <= 2 && dyc >= 0 && dyc <= 3 && dxc <= dyc) {
            g = dyc === 3 ? GI['\\'] : dxc === 0 ? GI['|'] : dxc === dyc ? GI['\\'] : GI['#'];
            rgb = [255, 255, 255]; lum = 1;
          }
          if (click < 0.18 && Math.abs(dxc + 1) + Math.abs(dyc + 1) === 2) { g = GI['*']; rgb = [255, 220, 120]; lum = 1; }
          C[i] = g >= 0 ? g : rampChar(lum);
          R[k4] = rgb[0]; R[k4 + 1] = rgb[1]; R[k4 + 2] = rgb[2]; R[k4 + 3] = 255;
        }
      }
    }
    return { setup, render };
  }

  global.AsciiScenes = Object.assign(global.AsciiScenes || {}, { adsScene });
})(window);
