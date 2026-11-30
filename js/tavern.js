/* tavern.js – Flunkerdrache-Spielabend als Punkt-Szene (gleicher Look wie das Bergpanorama).
   Gezeichnet wird in ein kleines Pixelbild (192 × 108); jedes Pixel wird ein Punkt:
   hell = großer Punkt, dunkel = kleiner Punkt, Farbe = Pixelfarbe.
   Die sechs Helden (Kobold, Zwerg, Elfe, Drache, Magier, Dieb) sitzen am runden Tisch einer Taverne:
   Becher schütteln, aufknallen, reihum ansagen, Zweifel, aufdecken – der Drache hat geflunkert und speit Feuer.
   Kamin, Kerze, Laterne und Drachenfeuer beleuchten die Szene. Sprechblasen zeigen Bilder statt Text. */
(function (global) {
  'use strict';
  const { GI, DOTS, hash } = global.Ascii;

  const W = 192, H = 108;
  const LOOP = 16;                               // eine Spielrunde in Sekunden
  const LV = Array.from(DOTS, ch => GI[ch]);     // 8 Punktgrößen
  const TABLE = { x: 96, y: 80, rx: 56, ry: 15 };
  const CANDLE = [96, 76], FIRE_PLACE = [23, 56], LANTERN = [96, 27];

  const SHAKE_END = 2.2, REVEAL_FROM = 11.3, REVEAL_TO = 15.1, FIRE_FROM = 12.3, FIRE_TO = 14.7;
  // Ansagen reihum (Anzahl Sechsen), dann Zweifel und Aufdecken
  const TALK = [
    { who: 'zwerg', from: 2.8, to: 4.4, bid: 2 }, { who: 'elfe', from: 4.6, to: 6.2, bid: 3 },
    { who: 'magier', from: 6.4, to: 8.0, bid: 4 }, { who: 'drache', from: 8.2, to: 9.8, bid: 5 },
    { who: 'kobold', from: 10.0, to: 11.2, say: '?!' }, { who: 'dieb', from: 11.9, to: 13.9, say: '!!' }
  ];
  // Plätze am runden Tisch: Seiten vorn größer, hinten kleiner (Tiefe); gewürfelt: nur drei Sechsen
  const SEATS = [
    { who: 'kobold', x: 29, y: 87, sc: 1.05, dice: [6, 2] },
    { who: 'zwerg', x: 58, y: 64, sc: 0.86, dice: [3, 5] },
    { who: 'elfe', x: 82, y: 60, sc: 0.8, dice: [1, 4] },
    { who: 'drache', x: 111, y: 60, sc: 0.92, dice: [2, 4] },
    { who: 'magier', x: 137, y: 64, sc: 0.86, dice: [5, 3] },
    { who: 'dieb', x: 163, y: 87, sc: 1.05, dice: [6, 6] }
  ];

  const C = {
    wall: [50, 30, 18], seam: [26, 15, 9], beam: [44, 26, 15], stone: [108, 100, 94], mortar: [58, 52, 48],
    soot: [22, 16, 14], log: [92, 52, 26], night: [26, 40, 84], moon: [252, 240, 196], star: [220, 225, 255],
    shelf: [96, 58, 30], bottleG: [60, 150, 80], bottleR: [170, 50, 50], bottleB: [70, 90, 180],
    table: [150, 92, 46], tableEdge: [96, 56, 28], floor: [60, 36, 22],
    cup: [44, 20, 10], cupRim: [236, 176, 96], die: [250, 246, 232], pip: [40, 20, 14],
    candle: [246, 236, 206], flame: [255, 180, 50], core: [255, 248, 200], ember: [240, 90, 30], smoke: [110, 100, 96],
    gold: [255, 206, 70], mug: [176, 132, 76], foam: [250, 246, 232], lantern: [255, 214, 110], metal: [120, 118, 116],
    bubble: [252, 246, 228], ink: [70, 34, 20],
    skin: [236, 182, 140], skinDark: [170, 120, 92], eyeDark: [20, 14, 10],
    kobold: [120, 186, 62], koboldVest: [120, 80, 44], koboldEye: [255, 226, 60],
    zwergBeard: [222, 102, 40], helmet: [170, 176, 186], leather: [118, 74, 40],
    hair: [244, 210, 110], elfDress: [80, 160, 84], wand: [150, 100, 60], magic: [140, 255, 170],
    drache: [226, 98, 40], belly: [248, 216, 160], wing: [150, 46, 28], horn: [246, 230, 196], dragonEye: [255, 230, 80],
    robe: [96, 74, 176], hat: [80, 62, 168], hatStar: [255, 222, 90], beard: [242, 242, 238], spark: [214, 176, 255],
    hood: [104, 74, 150], mask: [16, 12, 20]
  };
  // Pixel-Schrift 3 × 5 für Sprechblasen
  const FONT = {
    2: ['111', '001', '111', '100', '111'], 3: ['111', '001', '111', '001', '111'],
    4: ['101', '101', '111', '001', '001'], 5: ['111', '100', '111', '001', '111'],
    x: ['000', '101', '010', '101', '000'], '?': ['111', '001', '011', '000', '010'], '!': ['1', '1', '1', '0', '1']
  };
  // Augen auf einem 3 × 3-Raster im Würfel
  const PIPS = {
    1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]],
    5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [0, 1], [0, 2], [2, 0], [2, 1], [2, 2]]
  };

  function tavernScene() {
    const buf = new Float32Array(W * H * 3);       // Grundfarbe
    const emit = new Uint8Array(W * H);            // 1 = leuchtet selbst (nicht vom Licht abhängig)
    const NOISE = new Float32Array(W * H);
    for (let i = 0; i < NOISE.length; i++) NOISE[i] = hash(i * 0.731 + 3.1);
    let t = 0, T = 0, flick = 1, flick2 = 1, fireGlow = 0;

    /* ---------- Zeichnen ins Pixelbild ---------- */
    function px(x, y, c, e) {
      x = Math.round(x); y = Math.round(y);
      if (x < 0 || y < 0 || x >= W || y >= H) return;
      const i = y * W + x;
      buf[i * 3] = c[0]; buf[i * 3 + 1] = c[1]; buf[i * 3 + 2] = c[2]; emit[i] = e ? 1 : 0;
    }
    function fill(x0, y0, x1, y1, inside, c, e) {
      const a = Math.max(0, Math.floor(x0)), b = Math.min(W - 1, Math.ceil(x1));
      const p = Math.max(0, Math.floor(y0)), q = Math.min(H - 1, Math.ceil(y1));
      for (let y = p; y <= q; y++) for (let x = a; x <= b; x++) {
        if (!inside(x + 0.5, y + 0.5)) continue;
        const col = typeof c === 'function' ? c(x, y) : c;
        const i = y * W + x;
        buf[i * 3] = col[0]; buf[i * 3 + 1] = col[1]; buf[i * 3 + 2] = col[2]; emit[i] = e ? 1 : 0;
      }
    }
    const rect = (x0, y0, x1, y1, c, e) => fill(x0, y0, x1, y1, (x, y) => x >= x0 && x < x1 && y >= y0 && y < y1, c, e);
    const ell = (cx, cy, rx, ry, c, e, clip) =>
      fill(cx - rx, cy - ry, cx + rx, cy + ry, (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 && (!clip || clip(x, y)), c, e);
    function poly(pts, c, e) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      pts.forEach(([x, y]) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); });
      fill(x0, y0, x1, y1, (x, y) => {
        let inside = false;
        for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
          const [xi, yi] = pts[i], [xj, yj] = pts[j];
          if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
        }
        return inside;
      }, c, e);
    }
    const shade = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

    /* ---------- Licht ---------- */
    function light(x, y) {
      const g = (cx, cy, r) => { const dx = x - cx, dy = (y - cy) * 1.15; return Math.exp(-(dx * dx + dy * dy) / (2 * r * r)); };
      let L = 0.3 + 0.85 * g(CANDLE[0], CANDLE[1], 36) * flick + 0.75 * g(FIRE_PLACE[0], FIRE_PLACE[1], 34) * flick2
        + 0.45 * g(LANTERN[0], LANTERN[1], 30);
      if (fireGlow > 0) L += 0.9 * fireGlow * g(SEATS[3].x + 8, 34, 34);
      return Math.min(1.5, L);
    }

    /* ---------- Raum: Holzwand, Kamin, Regal, Fenster, Laterne, Boden ---------- */
    function room() {
      rect(0, 0, W, H, (x, y) => shade(C.wall, 0.85 + 0.25 * Math.sin(y * 0.8 + Math.floor(x / 12) * 2.3)));
      for (let x = 12; x < W; x += 12) rect(x, 0, x + 1, 70, C.seam);
      rect(0, 0, W, 4, C.beam); rect(0, 4, W, 5, C.seam);
      rect(46, 0, 50, 70, C.beam); rect(142, 0, 146, 70, C.beam);
      // Fenster mit Mond und funkelnden Sternen
      rect(60, 10, 82, 32, C.beam);
      rect(62, 12, 80, 30, C.night, true);
      ell(75, 17, 3, 3, C.moon, true);
      rect(70, 12, 72, 30, C.beam); rect(62, 20, 80, 22, C.beam);
      [[64, 14], [66, 25], [77, 26], [64, 28], [74, 13]].forEach(([sx, sy], k) => {
        if (Math.sin(t * 2.2 + k * 1.9) > 0.2) px(sx, sy, C.star, true);
      });
      // Kamin aus Stein mit Feuer
      rect(4, 26, 42, 72, (x, y) => ((x + (Math.floor(y / 4) % 2) * 3) % 6 === 0 || y % 4 === 0) ? C.mortar : C.stone);
      rect(2, 24, 44, 28, C.beam);
      ell(23, 50, 11, 12, C.soot, false, (x, y) => y > 40);
      rect(12, 50, 34, 72, C.soot);
      rect(14, 66, 32, 69, C.log); rect(16, 63, 30, 66, shade(C.log, 0.8));
      for (let n = 0; n < 60; n++) {
        const p = (t * 1.3 + n / 60) % 1;
        if (hash(n * 7.7) < 0.15) continue;
        const fx = 23 + Math.sin(n * 2.1 + t * 3) * (8 - p * 6);
        const fy = 66 - p * 20 - hash(n) * 4;
        px(fx, fy, p < 0.3 ? C.core : p < 0.6 ? C.flame : C.ember, true);
      }
      for (let n = 0; n < 4; n++) { // Funken
        const p = (t * 0.6 + n / 4) % 1;
        px(23 + Math.sin(n * 3 + p * 8) * 6, 46 - p * 18, C.flame, true);
      }
      // Regal mit Flaschen und Krügen
      rect(150, 26, 188, 28, C.shelf); rect(150, 44, 188, 46, C.shelf);
      [[153, C.bottleG], [158, C.bottleR], [163, C.bottleB], [168, C.bottleG], [176, C.bottleR], [182, C.bottleB]].forEach(([bx, bc], k) => {
        const top = k % 2 ? 17 : 15;
        rect(bx, top + 4, bx + 4, 26, bc); rect(bx + 1, top, bx + 3, top + 4, bc); px(bx + 1, top + 6, [255, 255, 255]);
      });
      [154, 162, 172, 180].forEach(mx => { rect(mx, 37, mx + 5, 44, C.mug); rect(mx + 5, 39, mx + 6, 42, C.mug); });
      // Laterne über dem Tisch, pendelt leicht
      const sway = Math.sin(t * 1.3) * 2;
      for (let y = 5; y < 22; y += 2) px(96 + sway * (y - 5) / 17, y, C.metal);
      rect(92 + sway, 22, 101 + sway, 24, C.metal);
      rect(93 + sway, 24, 100 + sway, 31, C.lantern, true);
      rect(92 + sway, 31, 101 + sway, 33, C.metal);
      // Holzboden
      rect(0, 96, W, H, (x, y) => shade(C.floor, 0.8 + 0.3 * (((x + y * 7) % 23) < 2 ? 0 : 1)));
    }

    /* ---------- runder Tisch ---------- */
    function table() {
      ell(TABLE.x, TABLE.y + 5, TABLE.rx, TABLE.ry, C.tableEdge);
      ell(TABLE.x, TABLE.y, TABLE.rx, TABLE.ry, (x, y) => shade(C.table, 0.85 + 0.2 * Math.sin(Math.hypot(x - TABLE.x, (y - TABLE.y) * 3.6) * 0.5)));
      for (let a = 0; a < Math.PI * 2; a += 0.05) px(TABLE.x + Math.cos(a) * (TABLE.rx - 1), TABLE.y + Math.sin(a) * (TABLE.ry - 0.6), shade(C.table, 1.25));
    }
    function candleAndStuff() {
      rect(CANDLE[0] - 1.5, CANDLE[1] - 6, CANDLE[0] + 1.5, CANDLE[1] + 1, C.candle, true);
      const fl = Math.round(Math.sin(t * 17) * 0.6);
      px(CANDLE[0] + fl, CANDLE[1] - 9, C.flame, true);
      px(CANDLE[0], CANDLE[1] - 8, C.flame, true); px(CANDLE[0] - 1, CANDLE[1] - 8, C.flame, true); px(CANDLE[0] + 1, CANDLE[1] - 8, C.flame, true);
      px(CANDLE[0], CANDLE[1] - 7, C.core, true);
      // Gold des Drachen
      for (let k = 0; k < 10; k++) {
        const gx = 99 + (k % 5) * 2.2, gy = 88 - Math.floor(k / 5) * 1.6;
        px(gx, gy, Math.sin(t * 3 + k * 1.7) > 0.8 ? [255, 255, 220] : C.gold, true);
      }
      // Krüge
      [[64, 87], [124, 89]].forEach(([mx, my]) => { rect(mx, my - 5, mx + 4, my, C.mug); rect(mx, my - 6, mx + 4, my - 5, C.foam); rect(mx + 4, my - 4, mx + 5, my - 1, C.mug); });
    }

    /* ---------- Würfel und Becher ---------- */
    function die(x, y, v) {
      rect(x, y, x + 5, y + 5, C.die, true);
      PIPS[v].forEach(([a, b]) => px(x + 1 + a * 1.5, y + 1 + b * 1.5, C.pip, true));
    }
    function cup(x, y, lift, dx, sc) {
      const w = 3.4 * sc, h = 7 * sc, by = y - lift;
      poly([[x - w * 0.75 + dx, by - h], [x + w * 0.75 + dx, by - h], [x + w + dx, by], [x - w + dx, by]], C.cup);
      rect(x - w + dx, by - 1, x + w + dx, by, C.cupRim);
      if (lift > 1) ell(x + dx, by - h * 0.5, w * 0.8, 2.2 * sc, C.skin);
    }
    const cupSpot = s => [s.x + (TABLE.x - s.x) * 0.38, s.y + (TABLE.y - s.y) * 0.5 + 6];

    /* ---------- Figuren ---------- */
    function torso(x, y, w, sc, c) {
      poly([[x - w * 0.36 * sc, y - 14 * sc], [x + w * 0.36 * sc, y - 14 * sc], [x + w * 0.5 * sc, y + 4], [x - w * 0.5 * sc, y + 4]], c);
      ell(x, y - 13 * sc, w * 0.42 * sc, 2.5 * sc, c);
    }
    function eyes(x, y, gap, c, blink) {
      if (blink) { px(x - gap, y, C.eyeDark); px(x + gap, y, C.eyeDark); return; }
      px(x - gap, y, c, true); px(x + gap, y, c, true);
    }
    const mouth = (x, y, talk, c) => { px(x, y, c, true); if (talk && Math.sin(t * 20) > 0) px(x, y + 1, c, true); };

    const DRAW = {
      kobold(s, st) {
        const k = s.sc, hx = s.x, hy = s.y - 20 * k + st.bob, wig = Math.sin(t * 3) * 1.2;
        torso(s.x, s.y, 15, k, C.koboldVest);
        poly([[hx - 3.5 * k, hy - 2 * k], [hx - 10 * k, hy - 9 * k - wig], [hx - 5 * k, hy + 1.5 * k]], C.kobold);
        poly([[hx + 3.5 * k, hy - 2 * k], [hx + 10 * k, hy - 9 * k + wig], [hx + 5 * k, hy + 1.5 * k]], C.kobold);
        ell(hx, hy, 6 * k, 6 * k, C.kobold);
        eyes(hx, hy - 1 * k, 2.2 * k, C.koboldEye, st.blink);
        mouth(hx, hy + 2.5 * k, st.talk, [255, 250, 230]);
      },
      zwerg(s, st) {
        const k = s.sc, hx = s.x, hy = s.y - 20 * k + st.bob;
        torso(s.x, s.y, 19, k, C.leather);
        ell(hx, hy, 5.6 * k, 5.8 * k, C.skin);
        ell(hx, hy - 2 * k, 6.4 * k, 5.4 * k, C.helmet, false, (x, y) => y < hy - 1.8 * k);
        rect(hx - 6.8 * k, hy - 2.4 * k, hx + 6.8 * k, hy - 1.2 * k, shade(C.helmet, 1.15));
        poly([[hx - 5.8 * k, hy + 1.6 * k], [hx + 5.8 * k, hy + 1.6 * k], [hx + 2.5 * k, hy + 12 * k], [hx, hy + 14 * k], [hx - 2.5 * k, hy + 12 * k]], C.zwergBeard);
        px(hx, hy + 0.8 * k, shade(C.skin, 0.85));
        eyes(hx, hy - 0.4 * k, 2.2 * k, C.eyeDark, st.blink);
        mouth(hx, hy + 3 * k, st.talk, [120, 40, 20]);
      },
      elfe(s, st) {
        const k = s.sc, hx = s.x, hy = s.y - 20 * k + st.bob;
        ell(hx, hy + 5 * k, 7.4 * k, 11 * k, C.hair);
        torso(s.x, s.y, 15, k, C.elfDress);
        poly([[hx - 4.4 * k, hy], [hx - 8.6 * k, hy - 3.4 * k], [hx - 4.4 * k, hy + 1.8 * k]], C.skin);
        poly([[hx + 4.4 * k, hy], [hx + 8.6 * k, hy - 3.4 * k], [hx + 4.4 * k, hy + 1.8 * k]], C.skin);
        ell(hx, hy, 4.8 * k, 5.3 * k, C.skin);
        ell(hx, hy - 3 * k, 5.2 * k, 2.8 * k, C.hair, false, (x, y) => y < hy - 1.8 * k);
        eyes(hx, hy - 0.2 * k, 1.8 * k, [60, 140, 80], st.blink);
        mouth(hx, hy + 2.4 * k, st.talk, [200, 80, 80]);
        for (let j = 0; j < 7; j++) px(hx + (6 + j * 0.9) * k, s.y - (2 + j * 1.5) * k, C.wand);
        for (let j = 0; j < 7; j++) {
          const p = (t * 0.9 + j / 7) % 1;
          px(hx + (12 + Math.cos(p * 9) * (2 + p * 5)) * k, s.y - (13 + p * 9 - Math.sin(p * 9) * 2) * k, C.magic, true);
        }
      },
      drache(s, st) {
        const k = s.sc, hx = s.x, hy = s.y - 22 * k + st.bob, fl = Math.sin(t * 2.4) * 2.5;
        poly([[hx - 7 * k, s.y - 13 * k], [hx - 19 * k, s.y - 27 * k - fl], [hx - 17 * k, s.y - 19 * k - fl * 0.5], [hx - 15 * k, s.y - 12 * k], [hx - 10 * k, s.y - 7 * k]], C.wing);
        poly([[hx + 7 * k, s.y - 13 * k], [hx + 19 * k, s.y - 27 * k - fl], [hx + 17 * k, s.y - 19 * k - fl * 0.5], [hx + 15 * k, s.y - 12 * k], [hx + 10 * k, s.y - 7 * k]], C.wing);
        torso(s.x, s.y, 24, k, C.drache);
        ell(s.x, s.y - 4 * k, 7 * k, 8 * k, C.belly);
        poly([[hx - 5 * k, hy - 4 * k], [hx - 9 * k, hy - 11 * k], [hx - 3 * k, hy - 6 * k]], C.horn);
        poly([[hx + 5 * k, hy - 4 * k], [hx + 9 * k, hy - 11 * k], [hx + 3 * k, hy - 6 * k]], C.horn);
        ell(hx, hy, 8 * k, 6.4 * k, C.drache);
        ell(hx, hy + 3.6 * k, 5.6 * k, 3.2 * k, C.belly);
        px(hx - 1.5 * k, hy + 2.6 * k, C.eyeDark); px(hx + 1.5 * k, hy + 2.6 * k, C.eyeDark);
        eyes(hx, hy - 1.6 * k, 3.4 * k, C.dragonEye, st.blink || st.caught);
        mouth(hx, hy + 5.2 * k, st.talk, [120, 30, 20]);
      },
      magier(s, st) {
        const k = s.sc, hx = s.x, hy = s.y - 20 * k + st.bob;
        torso(s.x, s.y, 19, k, C.robe);
        ell(hx, hy, 4.8 * k, 5.3 * k, C.skin);
        poly([[hx - 5.2 * k, hy + 1.4 * k], [hx + 5.2 * k, hy + 1.4 * k], [hx + 2.6 * k, hy + 14 * k], [hx, hy + 17 * k], [hx - 2.6 * k, hy + 14 * k]], C.beard);
        poly([[hx - 8.5 * k, hy - 2.6 * k], [hx + 8.5 * k, hy - 2.6 * k], [hx + 2.5 * k, hy - 17 * k], [hx + 6 * k, hy - 20 * k]], C.hat);
        ell(hx, hy - 2.6 * k, 10 * k, 1.8 * k, C.hat);
        px(hx - 2 * k, hy - 8 * k, C.hatStar, true); px(hx + 2.5 * k, hy - 12 * k, C.hatStar, true); px(hx, hy - 5 * k, C.hatStar, true);
        eyes(hx, hy - 0.4 * k, 1.9 * k, C.eyeDark, st.blink);
        mouth(hx, hy + 2.6 * k, st.talk, [120, 70, 70]);
        const fx = hx - 15 * k, fy = hy + 4 * k + Math.sin(t * 2.1) * 1.5;
        die(fx - 2.5, fy - 2.5, 5);
        for (let j = 0; j < 5; j++) { const a = t * 2.6 + j * 1.26; px(fx + Math.cos(a) * 5, fy + Math.sin(a) * 3.4, C.spark, true); }
      },
      dieb(s, st) {
        const k = s.sc, hx = s.x, hy = s.y - 20 * k + st.bob;
        torso(s.x, s.y, 20, k, C.hood);
        ell(hx, hy, 7.4 * k, 8 * k, C.hood);
        ell(hx, hy + 1.2 * k, 4.4 * k, 4.8 * k, C.skinDark);
        rect(hx - 5 * k, hy - 0.4 * k, hx + 5 * k, hy + 1.4 * k, C.mask);
        eyes(hx, hy + 0.4 * k, 1.9 * k, [250, 250, 240], st.blink);
        if (st.shh) rect(hx - 0.6 * k, hy + 2 * k, hx + 0.8 * k, hy + 6 * k, C.skin);
        else mouth(hx, hy + 3.2 * k, st.talk, st.grin ? [255, 240, 220] : [110, 50, 50]);
      }
    };

    /* ---------- Sprechblase mit Bild statt Text ---------- */
    function glyph(ch, x, y, c) {
      const g = FONT[ch];
      g.forEach((row, r) => Array.from(row).forEach((b, q) => { if (b === '1') px(x + q, y + r, c, true); }));
      return g[0].length + 1;
    }
    function bubble(s, l, since) {
      const items = l.bid ? [String(l.bid)] : Array.from(l.say);
      const contentW = items.reduce((w, ch) => w + FONT[ch][0].length + 1, 0) + (l.bid ? 7 : 0) - 1;
      const w = contentW + 6, h = 10;
      const top = s.y - 20 * s.sc - (s.who === 'magier' ? 30 : s.who === 'drache' ? 22 : 18) * s.sc;
      const ax = s.x + (s.who === 'drache' ? 12 : 0);
      const x0 = Math.max(1, Math.min(W - w - 1, Math.round(ax - w / 2)));
      const pop = Math.min(1, since * 6);
      if (pop < 0.5) { ell(ax, top + h / 2, w * 0.3, h * 0.3, C.bubble, true); return; }
      rect(x0 + 1, top, x0 + w - 1, top + h, C.bubble, true);
      rect(x0, top + 1, x0 + w, top + h - 1, C.bubble, true);
      poly([[ax - 2, top + h - 1], [ax + 2, top + h - 1], [s.x + (ax - s.x) * 0.4, top + h + 3]], C.bubble, true);
      let cx = x0 + 3;
      items.forEach(ch => { cx += glyph(ch, cx, top + 3, l.say ? [210, 50, 40] : C.ink); });
      if (l.bid) die(cx + 1, top + 2.5, 6);
    }

    /* ---------- Feuer, wenn der Drache erwischt wird ---------- */
    const fireStrength = () => { const k = (T - FIRE_FROM) / (FIRE_TO - FIRE_FROM); return k <= 0 || k >= 1 ? 0 : Math.sin(k * Math.PI); };
    function fire(x, y) {
      for (let n = 0; n < 240; n++) {
        if (hash(n * 3.1) > fireGlow) continue;
        const p = (T * 1.8 + n / 240) % 1, spread = 1 + p * 8;
        const fx = x + p * 26 + Math.sin(n * 2.3 + p * 9) * spread * 0.7;
        const fy = y - p * 30 + Math.cos(n * 1.7 + p * 7) * spread * 0.4;
        px(fx, fy, p < 0.2 ? C.core : p < 0.45 ? C.flame : p < 0.75 ? C.ember : C.smoke, p < 0.75);
      }
    }

    /* ---------- Ausgabe: Pixel → Punktgröße und Farbe ---------- */
    function output(s) {
      const Ch = s.chars, R = s.rgba;
      for (let i = 0, y = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
        const L = emit[i] ? 1.15 : light(x + 0.5, y + 0.5) * (0.9 + NOISE[i] * 0.2);
        const r = Math.min(255, buf[i * 3] * L), g = Math.min(255, buf[i * 3 + 1] * L), b = Math.min(255, buf[i * 3 + 2] * L);
        const Y = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        const lv = emit[i] ? 7 : Math.max(1, Math.min(6, Math.round(Y * 9)));
        // Farbe kräftig halten, die Helligkeit steckt in der Punktgröße
        const m = Math.max(r, g, b, 1), boost = Math.min(2.2, 210 / m);
        const k4 = i * 4;
        Ch[i] = LV[lv]; R[k4] = Math.min(255, r * boost); R[k4 + 1] = Math.min(255, g * boost); R[k4 + 2] = Math.min(255, b * boost); R[k4 + 3] = 255;
      }
    }

    function render(s, time) {
      t = time; T = ((time % LOOP) + LOOP) % LOOP;
      flick = 0.9 + Math.sin(t * 13) * 0.06 + Math.sin(t * 5.7) * 0.05;
      flick2 = 0.88 + Math.sin(t * 9.1) * 0.08 + Math.sin(t * 3.3) * 0.05;
      fireGlow = fireStrength();
      emit.fill(0);

      room();
      const back = SEATS.filter(s => s.y < TABLE.y), side = SEATS.filter(s => s.y >= TABLE.y);
      const state = (s, i) => {
        const talk = TALK.some(l => l.who === s.who && T >= l.from && T < l.to);
        return {
          bob: Math.sin(t * 1.6 + i * 1.1) * 0.5,
          blink: ((t * 0.55 + i * 0.37) % 3.7) < 0.14,
          talk,
          caught: s.who === 'drache' && T >= REVEAL_FROM + 0.4 && T < REVEAL_TO,
          shh: s.who === 'dieb' && !talk && T % 8 > 5.5,
          grin: s.who === 'dieb' && T >= REVEAL_FROM
        };
      };
      back.forEach(s => DRAW[s.who](s, state(s, SEATS.indexOf(s))));
      table();
      candleAndStuff();
      // Becher: schütteln, aufknallen, liegen lassen, zum Aufdecken heben; darunter die Würfel
      const up = T >= REVEAL_FROM && T < REVEAL_TO ? Math.min(1, (T - REVEAL_FROM) / 0.35, (REVEAL_TO - T) / 0.35) : 0;
      const cups = () => SEATS.forEach((s, i) => {
        const [cx, cy] = cupSpot(s), shaking = T < SHAKE_END;
        if (up > 0.6) s.dice.forEach((v, j) => die(cx - 6 + j * 6.5, cy - 4, v));
        const lift = shaking ? 9 + Math.sin(t * 9 + i) * 1.5 : up * 11;
        const dx = shaking ? Math.round(Math.sin(t * 38 + i * 2) * 1.4) : 0;
        cup(cx, cy, lift, dx, Math.max(0.85, s.sc));
        if (T >= SHAKE_END && T < SHAKE_END + 0.25) { px(cx - 6, cy, C.die, true); px(cx + 6, cy, C.die, true); }
      });
      cups();
      side.forEach(s => DRAW[s.who](s, state(s, SEATS.indexOf(s))));
      if (fireGlow > 0) { const d = SEATS[3]; fire(d.x + 2, d.y - 22 * d.sc + 4); }
      TALK.forEach(l => {
        if (T < l.from || T >= l.to) return;
        bubble(SEATS.find(s => s.who === l.who), l, T - l.from);
      });
      output(s);
    }

    return { render, cols: W, rows: H };
  }

  global.AsciiScenes = Object.assign(global.AsciiScenes || {}, { tavernScene });
})(window);
