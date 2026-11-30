/* bouquet.js – animierter 3D-ASCII-Blumenstrauss (Port von blumenstrauss.py)
   Jede Bluete, jedes Blatt und das Papier sind 3D-Flaechen aus vielen Punkten.
   Pro Zelle gewinnt der vorderste Punkt (Z-Puffer). Licht, Glanz, Kontaktschatten
   und Tiefen-Verdeckung bestimmen Zeichen (70 Stufen) und Farbe. */
(function (global) {
  'use strict';
  const { GI, clamp01 } = global.Ascii;

  /* ---------- Welt und Licht ---------- */
  const KAMERA = 85, NEIGUNG = 0.16, UMDREHUNG = 20;
  const Y_MIN = -17.5, Y_MAX = 21.5, X_HALB = 17.5, DICHTE = 2.2;
  // eigene, ruhigere Skala (dunkel -> hell): mehr Symbole, weniger Buchstaben
  const SKALA = Array.from(".'`,:;~-=+!ilcvxuoaO0*#%&8B@", ch => GI[ch]);
  const norm3 = v => { const n = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / n, v[1] / n, v[2] / n]; };
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const add = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const LICHT = norm3([-0.55, 0.65, -0.55]);
  const GLANZ = norm3([LICHT[0], LICHT[1], LICHT[2] - 1]);
  const FUELL = norm3([0.7, -0.2, -0.4]);          // schwaches Fuelllicht von rechts unten

  const FARBEN = {
    rot: [240, 45, 60], rot_innen: [150, 12, 38],
    rosa: [255, 125, 195], rosa_innen: [205, 55, 135],
    weiss: [252, 250, 244], weiss_innen: [255, 200, 90],
    gelb: [255, 220, 60], gelb_innen: [235, 115, 25],
    lavendel: [195, 145, 255], lavendel_innen: [125, 75, 210],
    pfirsich: [255, 165, 105], pfirsich_innen: [230, 90, 50],
    magenta: [245, 80, 205], magenta_innen: [170, 28, 135],
    blatt: [110, 215, 85], blatt_dunkel: [55, 165, 70],
    stiel: [80, 185, 80], papier: [255, 155, 205],
    band: [235, 40, 85], funkeln: [255, 250, 225]
  };
  const NAMEN = Object.keys(FARBEN), CI = {};
  NAMEN.forEach((n, i) => { CI[n] = i; });
  const FUNKELN = CI.funkeln;

  const ANORDNUNG = [
    ['rose', [-6.2, 11.0, 1.5], 3.0, 'rosa'], ['rose', [0.4, 13.0, -1.0], 3.2, 'weiss'],
    ['tulpe', [6.6, 11.2, 1.0], 2.8, 'rot'], ['bluete', [-12.0, 5.2, 0.5], 3.0, 'gelb'],
    ['bluete', [12.0, 5.6, -1.0], 3.0, 'gelb'], ['tulpe', [3.5, 7.0, -6.5], 2.5, 'magenta'],
    ['bluete', [-4.2, 7.6, -6.6], 2.6, 'pfirsich'], ['rose', [-3.2, 5.6, 6.6], 2.6, 'lavendel'],
    ['tulpe', [5.2, 5.0, 6.2], 2.5, 'rosa']
  ];
  const BUENDEL_Y = -7, BLATT_DREHUNG = 0.85;
  const P_UNTEN_Y = -12.5, P_UNTEN_R = 1.5, P_OBEN_Y = -3, P_OBEN_R = 5.2, BAND_Y = -10.6;

  /* ---------- Punktwolke aufbauen ---------- */
  function Wolke() {
    const pos = [], nrm = [], col = [], wob = [], pha = [], ao = [];
    return {
      pos, nrm, col, wob, pha, ao,
      push(p, n, c, wk, ph, a) { pos.push(p[0], p[1], p[2]); nrm.push(n[0], n[1], n[2]); col.push(c); wob.push(wk); pha.push(ph); ao.push(a); }
    };
  }
  const anzahl = (laenge, schritt, min) => Math.max(min || 4, Math.ceil(laenge / schritt) + 1);
  function basis(achse) {
    const a = norm3(achse), ref = Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    const e1 = norm3(cross(a, ref));
    return [a, e1, cross(a, e1)];
  }

  /* Gitterflaeche: fn(u, v) -> Punkt; Normale aus den Gitter-Ableitungen */
  function flaeche(W, nu, nv, fn, attr) {
    const g = new Array(nu * nv);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) g[i * nv + j] = fn(i / (nu - 1), j / (nv - 1));
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
      const i0 = Math.max(0, i - 1), i1 = Math.min(nu - 1, i + 1), j0 = Math.max(0, j - 1), j1 = Math.min(nv - 1, j + 1);
      const A = g[i1 * nv + j], B = g[i0 * nv + j], C = g[i * nv + j1], D = g[i * nv + j0];
      const du = [A[0] - B[0], A[1] - B[1], A[2] - B[2]], dv = [C[0] - D[0], C[1] - D[1], C[2] - D[2]];
      const at = attr(i / (nu - 1), j / (nv - 1));
      W.push(g[i * nv + j], norm3(cross(du, dv)), at[0], at[1], at[2], at[3]);
    }
  }

  function kraenze(art, g) {
    if (art === 'tulpe') return [[3, 0, g, 1.5, -0.12, false], [3, Math.PI / 3, g * 0.95, 1.45, -0.2, false]];
    if (art === 'rose') return [0, 1, 2, 3, 4].map(i => [5, 1.3 * i, g * (0.38 + 0.155 * i), 2.0 - 0.27 * i, 0.02 + 0.1 * i, i < 2]);
    return [[7, 0, g, 0.75, 0.42, false], [7, Math.PI / 7, g * 0.8, 0.85, 0.25, false]];
  }

  function kranz(W, zentrum, achse, k, farbe, schritt, phase, tiefe) {
    const [n, versatz, groesse, hoehe, offen, innen] = k;
    const [a, e1, e2] = basis(achse);
    const nu = anzahl(groesse * (hoehe + offen + 0.5), schritt);
    const nv = anzahl(2 * Math.PI * groesse * (1 + offen) / n, schritt, 5);
    const haupt = CI[farbe], mitte = CI[farbe + '_innen'];
    for (let b = 0; b < n; b++) {
      flaeche(W, nu, nv, (u, vv) => {
        const v = vv * 2 - 1;
        const profil = Math.sqrt(u) * Math.sqrt(Math.max(0, 1 - u * u * u)) / 0.7598;
        const theta = versatz + 2 * Math.PI * b / n + v * (Math.PI / n) * 1.3 * profil;
        const welle = 1 + 0.04 * Math.sin(v * 9 + b) * u;            // leicht gewellter Rand
        const r = groesse * (0.15 + 0.85 * Math.pow(u, 0.7) + offen * 1.1 * Math.pow(u, 2.5)) * (1 - 0.1 * v * v) * welle;
        const h = groesse * (hoehe * u - offen * 0.55 * u * u * u);
        return add(add(add(zentrum, a, h), e1, r * Math.cos(theta)), e2, r * Math.sin(theta));
      }, (u, vv) => {
        const v = vv * 2 - 1;
        // Kontaktschatten: Blattgrund und innere Kraenze dunkler, Mittelrippe leicht vertieft
        const a0 = (0.45 + 0.55 * Math.pow(u, 0.6)) * (1 - 0.12 * Math.exp(-v * v * 30)) * (1 - 0.1 * tiefe);
        return [(u < 0.3 || innen) ? mitte : haupt, 1, phase, a0];
      });
    }
  }

  function kugel(W, z, radius, farbe, schritt, phase) {
    const n = anzahl(Math.PI * radius, schritt, 6);
    flaeche(W, n, 2 * n, (u, v) => {
      const th = u * Math.PI, ph = v * 2 * Math.PI, hk = 1 + 0.1 * Math.sin(5 * ph) * Math.sin(4 * th);
      return [z[0] + radius * hk * Math.sin(th) * Math.cos(ph), z[1] + radius * hk * Math.cos(th), z[2] + radius * hk * Math.sin(th) * Math.sin(ph)];
    }, u => [farbe, 1, phase, 0.55 + 0.45 * (1 - u)]);
  }

  function bluete(W, art, pos, g, farbe, achse, schritt, phase) {
    const ks = kraenze(art, g);
    ks.forEach((k, i) => kranz(W, pos, achse, k, farbe, schritt, phase, ks.length > 2 ? (ks.length - 1 - i) / ks.length : 0));
    const [h, r] = { tulpe: [0.9, 0.7], rose: [0.5, 0.42], bluete: [0.55, 0.36] }[art];
    kugel(W, add(pos, norm3(achse), g * h), g * r, CI[art === 'tulpe' ? farbe : farbe + '_innen'], schritt, phase);
  }

  /* Schlauch entlang einer Kurve */
  function rohr(W, kurve, radius, farbe, wackel, phase, schritt, aoFn) {
    const m = kurve.length, ring = anzahl(2 * Math.PI * radius, schritt, 6);
    for (let i = 0; i < m; i++) {
      const A = kurve[Math.min(m - 1, i + 1)], B = kurve[Math.max(0, i - 1)];
      const t = norm3([A[0] - B[0], A[1] - B[1], A[2] - B[2]]);
      const e1 = norm3(cross(t, [1, 0, 0])), e2 = cross(t, e1);
      for (let k = 0; k < ring; k++) {
        const w = 2 * Math.PI * k / (ring - 1), c = Math.cos(w), s = Math.sin(w);
        const n = [e1[0] * c + e2[0] * s, e1[1] * c + e2[1] * s, e1[2] * c + e2[2] * s];
        W.push(add(kurve[i], n, radius), n, farbe, wackel(i / (m - 1)), phase, aoFn ? aoFn(i / (m - 1)) : 1);
      }
    }
  }

  function stiel(W, pos, achse, schritt, phase) {
    const p0 = add(pos, norm3(achse), -0.3), p2 = [0, BUENDEL_Y, 0];
    const p1 = [p0[0] * 0.65, (p0[1] + p2[1]) / 2, p0[2] * 0.65];
    const m = anzahl(Math.hypot(p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]), schritt), kurve = [];
    for (let i = 0; i < m; i++) {
      const t = i / (m - 1), a = (1 - t) * (1 - t), b = 2 * (1 - t) * t, c = t * t;
      kurve.push([a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1], a * p0[2] + b * p1[2] + c * p2[2]]);
    }
    // weiter unten im Buendel liegen die Stiele im Schatten
    rohr(W, kurve, 0.32, CI.stiel, t => Math.pow(1 - t, 1.5), phase, schritt, t => 1 - 0.5 * t);
  }

  function laubblatt(W, winkel, laenge, steigung, farbe, schritt, phase) {
    const richtung = norm3([Math.cos(winkel), steigung, Math.sin(winkel)]);
    const quer = norm3(cross(richtung, [0, 1, 0])), hoch = cross(quer, richtung);
    const cb = Math.cos(BLATT_DREHUNG), sb = Math.sin(BLATT_DREHUNG);
    const seite = [quer[0] * cb + hoch[0] * sb, quer[1] * cb + hoch[1] * sb, quer[2] * cb + hoch[2] * sb];
    const oben = cross(seite, richtung);
    const base = [1.2 * Math.cos(winkel), -4, 1.2 * Math.sin(winkel)], breite = 2.1;
    flaeche(W, anzahl(laenge, schritt), anzahl(2 * breite, schritt, 5), (u, vv) => {
      const v = vv * 2 - 1, w = breite * Math.pow(Math.sin(Math.PI * u), 0.8) * (1 - 0.35 * u);
      let p = add(base, richtung, laenge * u);
      p = add(p, [0, 1, 0], -3.8 * u * u);
      p = add(p, seite, v * w);
      return add(p, oben, 0.35 * Math.abs(v) * w);
    }, (u, vv) => {
      const v = vv * 2 - 1;
      // Mittelrippe und Seitenadern als dunkle Linien
      const ader = Math.exp(-v * v * 60) * 0.25 + (Math.sin(u * 28 - Math.abs(v) * 6) > 0.92 ? 0.12 : 0);
      return [CI[farbe], 0.6 * u, phase, (0.6 + 0.4 * Math.min(1, u * 3)) * (1 - ader)];
    });
  }

  function papier(W, schritt) {
    flaeche(W, anzahl(P_OBEN_Y - P_UNTEN_Y + 5, schritt), anzahl(2 * Math.PI * P_OBEN_R, schritt), (s, v) => {
      const phi = v * 2 * Math.PI, oben = P_OBEN_Y + 0.9 * Math.sin(6 * phi);
      const y = P_UNTEN_Y + s * (oben - P_UNTEN_Y), t = (y - P_UNTEN_Y) / (P_OBEN_Y - P_UNTEN_Y);
      const r = (P_UNTEN_R + t * (P_OBEN_R - P_UNTEN_R)) * (1 + 0.07 * Math.sin(11 * phi));
      return [r * Math.cos(phi), y, r * Math.sin(phi)];
    }, (s, v) => {
      const falte = 0.82 + 0.18 * Math.cos(11 * v * 2 * Math.PI);       // Knicke im Papier
      return [CI.papier, 0, 0, falte * (0.7 + 0.3 * s)];
    });
  }

  function torus(W, z, achse, gross, klein, schritt) {
    const [a, e1, e2] = basis(achse);
    flaeche(W, anzahl(2 * Math.PI * gross, schritt), anzahl(2 * Math.PI * klein, schritt, 6), (uu, vv) => {
      const u = uu * 2 * Math.PI, v = vv * 2 * Math.PI, cu = Math.cos(u), su = Math.sin(u), cv = Math.cos(v);
      const rad = [e1[0] * cu + e2[0] * su, e1[1] * cu + e2[1] * su, e1[2] * cu + e2[2] * su];
      const r2 = add([rad[0] * cv, rad[1] * cv, rad[2] * cv], a, Math.sin(v));
      return add(add(z, rad, gross), r2, klein);
    }, () => [CI.band, 0, 0, 1]);
  }

  function baue(schritt) {
    const W = Wolke();
    papier(W, schritt);
    const r = P_UNTEN_R + (BAND_Y - P_UNTEN_Y) / (P_OBEN_Y - P_UNTEN_Y) * (P_OBEN_R - P_UNTEN_R) + 0.25, vorne = -(r + 0.35);
    torus(W, [0, BAND_Y, 0], [0, 1, 0], r, 0.45, schritt);
    torus(W, [-1.3, BAND_Y + 0.2, vorne], [0.3, 0.2, 1], 1.15, 0.32, schritt);
    torus(W, [1.3, BAND_Y + 0.2, vorne], [-0.3, 0.2, 1], 1.15, 0.32, schritt);
    for (let j = 0; j < 7; j++) {
      const w = 2 * Math.PI * j / 7, o = [0.5 * Math.cos(w), P_UNTEN_Y + 0.5, 0.5 * Math.sin(w)], un = [1.1 * Math.cos(w), Y_MIN + 0.5, 1.1 * Math.sin(w)];
      const m = anzahl(Math.hypot(un[0] - o[0], un[1] - o[1], un[2] - o[2]), schritt), k = [];
      for (let i = 0; i < m; i++) { const t = i / (m - 1); k.push([o[0] + t * (un[0] - o[0]), o[1] + t * (un[1] - o[1]), o[2] + t * (un[2] - o[2])]); }
      rohr(W, k, 0.3, CI.stiel, () => 0, 0, schritt, t => 0.55 + 0.45 * t);
    }
    ANORDNUNG.forEach(([art, pos, g, farbe], i) => {
      const achse = [pos[0], pos[1] - BUENDEL_Y, pos[2]], phase = 1.7 * i;
      bluete(W, art, pos, g, farbe, achse, schritt, phase);
      stiel(W, pos, achse, schritt, phase);
    });
    for (let k = 0; k < 9; k++) {
      laubblatt(W, 2 * Math.PI * k / 9 + 0.3, 10 + (k % 3 === 0 ? 1.8 : 0), 0.85 + 0.3 * (k % 2), k % 2 ? 'blatt_dunkel' : 'blatt', schritt, 0.9 * k);
    }
    // Funkeln rund um den Strauss (fester Seed, damit es bei jedem Laden gleich aussieht)
    const S = 70, sterne = new Float32Array(S * 3), tempo = new Float32Array(S), sph = new Float32Array(S);
    let seed = 7;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (let i = 0; i < S; i++) {
      const rr = 13 + 8 * rnd(), w = rnd() * 2 * Math.PI;
      sterne[i * 3] = rr * Math.cos(w); sterne[i * 3 + 1] = -10 + 29 * rnd(); sterne[i * 3 + 2] = rr * Math.sin(w);
      tempo[i] = 0.7 + 1.5 * rnd(); sph[i] = rnd() * 2 * Math.PI;
    }
    return {
      n: W.col.length, pos: Float32Array.from(W.pos), nrm: Float32Array.from(W.nrm), col: Uint8Array.from(W.col),
      wob: Float32Array.from(W.wob), pha: Float32Array.from(W.pha), ao: Float32Array.from(W.ao), sterne, tempo, sph
    };
  }

  /* ---------- Szene fuer AsciiScene ---------- */
  function bouquetScene() {
    let V = null, zb = null, lb = null, cb = null, cols = 0, rows = 0, sx = 1, sy = 1, cx = 0, cy = 0;
    const FUNK = [GI['.'], GI['.'], GI["'"], GI['+'], GI['*'], GI['*']];

    function project(x, y, z, trig, out) {
      const xr = x * trig[0] + z * trig[1], zr = -x * trig[1] + z * trig[0];
      const yy = y * trig[2] + zr * trig[3], zz = zr * trig[2] - y * trig[3], per = KAMERA / (KAMERA + zz);
      out[0] = Math.floor(cx + xr * per * sx + 0.5); out[1] = Math.floor(cy - yy * per * sy + 0.5); out[2] = zz;
    }

    function setup(s) {
      cols = s.cols; rows = s.rows;
      const skala = Math.min(rows * s.cellH * 0.97 / (Y_MAX - Y_MIN), cols * s.cellW * 0.97 / (2 * X_HALB));   // Pixel pro Einheit
      sx = skala / s.cellW; sy = skala / s.cellH;
      cx = cols / 2; cy = rows / 2 + ((Y_MAX + Y_MIN) / 2) * sy;
      V = baue(Math.min(s.cellW, s.cellH) / skala / DICHTE);
      zb = new Float32Array(cols * rows); lb = new Float32Array(cols * rows); cb = new Int16Array(cols * rows);
    }

    function render(s, t) {
      const n = V.n, P = V.pos, N = V.nrm, C = V.col, WB = V.wob, PH = V.pha, AO = V.ao;
      const dreh = 2 * Math.PI * t / UMDREHUNG, neig = NEIGUNG + 0.04 * Math.sin(t * 0.4);
      const trig = [Math.cos(dreh), Math.sin(dreh), Math.cos(neig), Math.sin(neig)], o = [0, 0, 0];
      const cd = trig[0], sd = trig[1], cn = trig[2], sn = trig[3];
      zb.fill(1e9); cb.fill(-1);
      for (let i = 0; i < n; i++) {
        const k = i * 3, w = WB[i];
        let x = P[k], y = P[k + 1], z = P[k + 2];
        if (w > 0) {
          const ph = PH[i];
          x += 0.25 * Math.sin(1.1 * t + ph) * w; y += 0.08 * Math.sin(1.6 * t + 0.5 * ph) * w; z += 0.25 * Math.sin(0.8 * t + 1.7 * ph) * w;
        }
        project(x, y, z, trig, o);
        const px = o[0], py = o[1], zz = o[2];
        if (px < 0 || px >= cols || py < 0 || py >= rows) continue;
        const c = py * cols + px;
        if (zz >= zb[c]) continue;
        // Normale drehen, beidseitig zur Kamera wenden
        const nx0 = N[k], ny0 = N[k + 1], nz0 = N[k + 2];
        const nxr = nx0 * cd + nz0 * sd, nzr = -nx0 * sd + nz0 * cd;
        let nx = nxr, ny = ny0 * cn + nzr * sn, nz = nzr * cn - ny0 * sn;
        if (nz > 0) { nx = -nx; ny = -ny; nz = -nz; }
        const l = nx * LICHT[0] + ny * LICHT[1] + nz * LICHT[2];
        const f = Math.max(0, nx * FUELL[0] + ny * FUELL[1] + nz * FUELL[2]);
        const g = Math.max(0, nx * GLANZ[0] + ny * GLANZ[1] + nz * GLANZ[2]);
        const rim = Math.pow(1 + nz, 3) * 0.12;                          // Kantenlicht an der Silhouette
        let lum = 0.1 + 0.8 * Math.pow(0.5 + 0.5 * l, 1.3) + 0.12 * f + 0.35 * Math.pow(g, 16) + rim;
        lum *= AO[i] * Math.min(1.15, Math.max(0.55, 1 - 0.016 * zz));
        zb[c] = zz; lb[c] = lum; cb[c] = C[i];
      }
      // Funkeln
      for (let i = 0; i < V.tempo.length; i++) {
        const fk = Math.pow(0.5 + 0.5 * Math.sin(t * V.tempo[i] + V.sph[i]), 3);
        if (fk < 0.12) continue;
        project(V.sterne[i * 3], V.sterne[i * 3 + 1], V.sterne[i * 3 + 2], trig, o);
        if (o[0] < 0 || o[0] >= cols || o[1] < 0 || o[1] >= rows) continue;
        const c = o[1] * cols + o[0];
        if (o[2] < zb[c]) { zb[c] = o[2]; lb[c] = fk; cb[c] = FUNKELN; }
      }
      // Zellen fuellen; wer vor einem Nachbarn liegt, wirft Schatten auf ihn (Bildschirm-Verdeckung)
      const Ch = s.chars, R = s.rgba;
      for (let r = 0, c = 0; r < rows; r++) for (let q = 0; q < cols; q++, c++) {
        const k4 = c * 4, ci = cb[c];
        R[k4 + 3] = 255;
        if (ci < 0) { Ch[c] = 0; continue; }
        const rgb = FARBEN[NAMEN[ci]];
        if (ci === FUNKELN) {
          Ch[c] = FUNK[Math.min(5, Math.floor(lb[c] * 6))];
          R[k4] = rgb[0]; R[k4 + 1] = rgb[1]; R[k4 + 2] = rgb[2];
          continue;
        }
        const z = zb[c];
        let occ = 0;
        if (r > 0 && zb[c - cols] < z - 0.7) occ++;
        if (q > 0 && zb[c - 1] < z - 0.7) occ++;
        if (q < cols - 1 && zb[c + 1] < z - 0.7) occ++;
        if (r > 1 && zb[c - 2 * cols] < z - 0.7) occ += 0.5;
        const lum = clamp01(lb[c] / 1.0 * (1 - 0.13 * occ));
        Ch[c] = SKALA[Math.min(SKALA.length - 1, Math.floor(lum * SKALA.length))];
        const fk = 0.42 + 0.72 * lum, wt = 0.2 * lum * lum * lum;
        R[k4] = rgb[0] * fk * (1 - wt) + 255 * wt; R[k4 + 1] = rgb[1] * fk * (1 - wt) + 255 * wt; R[k4 + 2] = rgb[2] * fk * (1 - wt) + 255 * wt;
      }
    }
    return { setup, render };
  }

  global.AsciiScenes = Object.assign(global.AsciiScenes || {}, { bouquetScene });
})(window);
