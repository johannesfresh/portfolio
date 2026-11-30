/* flow-fx.js – Szenen für das Design "Pipeline" (GSAP + ScrollTrigger, gestartet von flow.js).
   prepare(): Text zerlegen und Startzustände setzen, solange Lader oder Vorhang davor liegen.
   play():    Hero-Auftritt und alle Scroll-Szenen anlegen.
   stop():    alles zurücksetzen; die zerlegten Texte bleiben, sind außerhalb des Designs aber ungestylt. */
(function () {
  'use strict';

  const HIGHLIGHT = ['marketing', 'daten', 'technik', 'data', 'tech'];
  const LINE_INSET = 34;      // Datenleitung so weit links vom Textanfang
  const PACKETS = 3;          // Datenpakete, die auf der Leitung laufen
  const TICKER_S = 38;        // Sekunden für eine Runde des Tickers
  const TILT_DEG = 6;
  const MAGNET = 0.3;
  const root = document.documentElement;
  const $ = (sel, ctx) => (ctx || document).querySelector(sel);
  const $$ = (sel, ctx) => Array.from((ctx || document).querySelectorAll(sel));
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  let gsap = null, ST = null, ctx = null, prepared = false;
  let cleanups = [];
  const listen = (el, type, fn, opt) => { el.addEventListener(type, fn, opt); cleanups.push(() => el.removeEventListener(type, fn, opt)); };

  /* ================= Text zerlegen (einmalig) ================= */
  function mask(nodes) {
    const m = document.createElement('span'); m.className = 'fl-mask';
    const r = document.createElement('span'); r.className = 'fl-rise';
    nodes[0].parentNode.insertBefore(m, nodes[0]);
    nodes.forEach(n => r.appendChild(n));
    m.appendChild(r);
  }
  function splitWords(el) {
    const parts = el.textContent.split(/(\s+)/);
    el.textContent = '';
    parts.forEach(w => {
      if (!w) return;
      if (/^\s+$/.test(w)) { el.appendChild(document.createTextNode(w)); return; }
      const [, word, punct] = w.match(/^(.*?)([.,;:!?]*)$/);
      const s = document.createElement('span');
      s.className = 'fl-w' + (HIGHLIGHT.includes(word.toLowerCase()) ? ' fl-hl' : '');
      s.textContent = word;
      el.appendChild(s);
      if (punct) { const p = document.createElement('span'); p.className = 'fl-w'; p.textContent = punct; el.appendChild(p); }
    });
  }
  function splitOnce() {
    if (prepared) return;
    prepared = true;
    const h1 = $('.hero h1');
    if (h1) Array.from(h1.childNodes).forEach(n => { if (n.nodeType === 3 && n.textContent.trim()) mask([n]); });
    $$('.sec-head h2').forEach(h2 => { if (h2.childNodes.length) mask(Array.from(h2.childNodes)); });
    const st = $('.about-text p:first-child');
    if (st) $$('.de, .en', st).forEach(splitWords);
    const track = $('.fl-ticker-track');
    if (track) track.innerHTML += track.innerHTML; // zweite Hälfte für die Endlosschleife
  }

  const fmt = (v, dec) => (dec ? v.toFixed(dec) : String(Math.round(v))).replace('.', root.lang === 'en' ? '.' : ',');
  const showKpis = () => $$('.fl-kpi b').forEach(b => { b.textContent = fmt(parseFloat(b.dataset.count), parseInt(b.dataset.dec || '0', 10)); });

  /* ================= Datenleitung durch die ganze Seite ================= */
  function dataLine() {
    const main = $('main');
    if (!main) return;
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'fl-line');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML =
      '<defs><linearGradient id="fl-grad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="1000">' +
      '<stop offset="0" stop-color="#4fd1ff"/><stop offset="1" stop-color="#c6f432"/></linearGradient></defs>' +
      '<path class="base" fill="none" stroke-width="1.5"/><path class="live" fill="none" stroke-width="2.5" stroke-linecap="round"/>';
    main.prepend(svg);
    const base = $('.base', svg), live = $('.live', svg), grad = $('#fl-grad', svg);
    // Die Leitung ist gerade; beim Scrollen biegt sie sich wie ein Seil, das man mitzieht, und federt zurück
    let nodes = [], pkts = [], anchors = [], x = 0, yEnd = 0, maxSwing = 0;
    let len = 0, drawn = 0, tipY = 0, swing = 0, pull = 0;

    function pathD(s) {
      let d = 'M' + x + ' ' + anchors[0];
      for (let i = 1; i < anchors.length; i++) {
        const a = anchors[i - 1], b = anchors[i], dy = b - a;
        const k = s * (i % 2 ? 1 : -1); // Bögen wechseln die Seite
        d += ' C' + (x + k) + ' ' + (a + dy * 0.35) + ' ' + (x - k) + ' ' + (a + dy * 0.65) + ' ' + x + ' ' + b;
      }
      return d + ' L' + x + ' ' + yEnd;
    }
    function draw() {
      const d = pathD(swing);
      base.setAttribute('d', d);
      live.setAttribute('d', d);
      len = live.getTotalLength();
      live.style.strokeDasharray = len;
      // Bögen sind flach: der gezeichnete Anteil folgt der Höhe
      drawn = len * Math.min(1, Math.max(0, (tipY - anchors[0]) / (yEnd - anchors[0])));
      live.style.strokeDashoffset = len - drawn;
    }
    function update() {
      tipY = window.innerHeight * 0.62 - main.getBoundingClientRect().top;
      nodes.forEach(n => n.classList.toggle('on', +n.dataset.y <= tipY));
      draw();
    }
    function build() {
      const mRect = main.getBoundingClientRect();
      const wrap = $('.hero .wrap');
      const w = main.clientWidth, h = main.scrollHeight;
      const left = wrap ? wrap.getBoundingClientRect().left - mRect.left : 0;
      x = left > 50 ? left + 16 - LINE_INSET : 7;
      maxSwing = left > 50 ? 34 : 6;
      yEnd = h - 40;
      anchors = [$('.hero h1'), ...$$('.sec-head h2')].filter(Boolean)
        .map(el => el.getBoundingClientRect().top - mRect.top + el.offsetHeight / 2);
      if (!anchors.length) anchors = [0];
      svg.setAttribute('width', w);
      svg.setAttribute('height', h);
      svg.setAttribute('viewBox', '0 0 ' + w + ' ' + h);
      grad.setAttribute('y2', h);
      $$('.node, .pkt', svg).forEach(n => n.remove());
      nodes = anchors.map(y => {
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('class', 'node'); c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', 6);
        c.dataset.y = y; svg.appendChild(c); return c;
      });
      pkts = Array.from({ length: PACKETS }, () => {
        const c = document.createElementNS(NS, 'circle');
        c.setAttribute('class', 'pkt'); c.setAttribute('r', 3); svg.appendChild(c); return c;
      });
      update();
    }
    function frame(time) {
      // Zug aus dem Scroll-Tempo klingt ab, die Biegung folgt ihm weich
      pull *= 0.9;
      const next = swing + (pull - swing) * 0.14;
      if (Math.abs(next - swing) > 0.02 || Math.abs(next) > 0.02) { swing = Math.abs(next) < 0.02 ? 0 : next; draw(); }
      pkts.forEach((p, k) => {
        if (drawn < 60) { p.setAttribute('opacity', 0); return; }
        const pt = live.getPointAtLength((((time * 0.09) + k / PACKETS) % 1) * drawn);
        p.setAttribute('cx', pt.x); p.setAttribute('cy', pt.y); p.setAttribute('opacity', 1);
      });
    }
    build();
    ST.create({
      trigger: main, start: 'top bottom', end: 'bottom top', onRefresh: build,
      onUpdate: self => {
        const v = self.getVelocity(); // px/s, Vorzeichen = Richtung
        pull = Math.max(-maxSwing, Math.min(maxSwing, -v / 60));
        update();
      }
    });
    gsap.ticker.add(frame);
    cleanups.push(() => { gsap.ticker.remove(frame); svg.remove(); });
  }

  /* ================= ASCII-Bilder setzen sich aus Partikeln zusammen ================= */
  // [Rahmen, Canvas, Seite, von der die Partikel kommen]
  const SWARMS = [
    ['#me-wrap', '#me-canvas', 1],
    ['.gp-sky', '#mountain-canvas', -1],
    ['#logo-wrap', '#logo-canvas', 1],
    ['#gp-view', '#gp-canvas', -1],
    ['#fd-wrap', '#fd-canvas', -1],
    ['.tv-sky', '#tavern-canvas', 1],
    ['.side-col .stage', '#ads-canvas', 1],
    ['.bouquet .stage', '#bouquet-canvas', 1]
  ];
  const swarmParts = () => SWARMS.map(([w, c, side]) => ({ wrap: $(w), canvas: $(c), side })).filter(s => s.wrap && s.canvas);

  // Bis die Partikel da sind: ASCII-Canvas und Foto darunter unsichtbar (zeichnen läuft weiter)
  function hideSwarms() {
    swarmParts().forEach(({ wrap, canvas }) => {
      gsap.set(canvas, { opacity: 0 });
      const img = $(':scope > img', wrap);
      if (img) gsap.set(img, { opacity: 0 });
    });
  }
  function swarmIn({ wrap, canvas, side }) {
    const effect = wrap.asciiEffect;
    if (effect && effect.settle) effect.settle(1800); // fertiges ASCII-Bild, Auflösen erst nach der Landung
    const show = () => {
      // Das Mosaik ist in diesem Bild deckungsgleich: sofort umschalten, ohne Überblendung
      const img = $(':scope > img', wrap);
      gsap.set(canvas, { opacity: 1 });
      if (img) gsap.set(img, { opacity: 1 });
    };
    if (!window.FlowParticles) { show(); return; }
    window.FlowParticles.assemble(canvas, { side }).then(show);
  }
  function swarms() {
    swarmParts().forEach(s => {
      if (s.wrap.id === 'me-wrap') return; // Porträt startet im Hero-Auftritt
      ST.create({ trigger: s.wrap, start: 'top 80%', once: true, onEnter: () => swarmIn(s) });
    });
    cleanups.push(() => { if (window.FlowParticles) window.FlowParticles.stopAll(); });
  }

  /* ================= Pinterest-Pipeline als Sequenz ================= */
  function pipeline() {
    const pipe = $('.fl-pipe');
    if (!pipe) return;
    pipe.classList.add('is-live');
    cleanups.push(() => { pipe.classList.remove('is-live'); $$('.fl-st', pipe).forEach(s => s.classList.remove('on')); });
    const list = $('.fl-st-list', pipe), sts = $$('.fl-st', pipe), packet = $('.fl-packet', pipe), pins = $$('.fl-pins span', pipe);
    const pos = i => {
      const dot = $('i', sts[i]);
      return {
        x: list.offsetLeft + sts[i].offsetLeft + dot.offsetLeft + dot.offsetWidth / 2 - packet.offsetWidth / 2,
        y: list.offsetTop + sts[i].offsetTop + dot.offsetTop + dot.offsetHeight / 2 - packet.offsetHeight / 2
      };
    };
    const labels = [];
    const tl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: pipe, start: 'top 78%', end: 'bottom 38%', scrub: 0.6, invalidateOnRefresh: true,
        onUpdate: () => sts.forEach((s, i) => s.classList.toggle('on', tl.time() >= labels[i] - 0.01))
      }
    });
    tl.set(list, { '--pp': 0 })
      .set(pins, { scale: 0, y: -30, opacity: 0 })
      .set(packet, { x: () => pos(0).x, y: () => pos(0).y, opacity: 0, scale: 1 })
      .to(packet, { opacity: 1, duration: 0.3 });
    labels.push(tl.duration());
    for (let i = 1; i < sts.length; i++) {
      tl.to(packet, { x: () => pos(i).x, y: () => pos(i).y, duration: 1, ease: 'power1.inOut' });
      labels.push(tl.duration());
      if (i === 3) tl.to(packet, { scale: 1.6, rotation: 10, duration: 0.25, yoyo: true, repeat: 1 }); // Gemini schreibt die Texte
    }
    tl.to(list, { '--pp': 1, duration: labels[labels.length - 1] - labels[0], ease: 'power1.inOut' }, labels[0])
      .to(packet, { scale: 0, opacity: 0, duration: 0.4 })
      .to(pins, { scale: 1, y: 0, opacity: 1, rotation: i => (i - 2) * 4, stagger: 0.18, duration: 0.6, ease: 'back.out(2)' }, '-=0.2');
  }

  /* ================= Ticker: Tempo und Richtung folgen dem Scrollen ================= */
  function ticker() {
    const track = $('.fl-ticker-track');
    if (!track) return;
    const loop = gsap.to(track, { xPercent: -50, duration: TICKER_S, ease: 'none', repeat: -1 });
    loop.totalTime(TICKER_S * 500); // weit vorspulen, damit es auch rückwärts laufen kann
    let dir = 1;
    ST.create({
      start: 0, end: 'max',
      onUpdate: self => {
        const v = self.getVelocity();
        if (v) dir = v < 0 ? -1 : 1;
        gsap.timeline({ overwrite: true })
          .to(loop, { timeScale: dir * (1 + Math.min(Math.abs(v) / 220, 9)), duration: 0.2 })
          .to(loop, { timeScale: dir, duration: 1.2 });
      }
    });
  }

  /* ================= Einblenden beim Scrollen ================= */
  const REVEAL = '.sec-head .sub, .about-text p:not(:first-child), .profile, .pillar, .chips-hint, .project, .card, .timeline > li, .side-col, .contact-box > *';
  function reveals() {
    const items = $$(REVEAL).filter(el => !el.closest('dialog'));
    gsap.set(items, { y: 48, opacity: 0 });
    ST.batch(items, {
      start: 'top 90%', once: true,
      onEnter: batch => {
        gsap.to(batch, { y: 0, opacity: 1, duration: 1.1, ease: 'expo.out', stagger: 0.09, clearProps: 'transform' });
        batch.forEach(el => {
          const chips = $$('.chips li', el);
          if (chips.length) gsap.fromTo(chips, { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.6, ease: 'back.out(2.2)', stagger: 0.035, delay: 0.25, clearProps: 'all' });
        });
      }
    });
    // Überschriften fahren aus der Maske
    $$('.sec-head').forEach(head => {
      gsap.timeline({ scrollTrigger: { trigger: head, start: 'top 88%', once: true } })
        .from($$('.fl-rise', head), { yPercent: 115, duration: 1.1, ease: 'expo.out' })
        .from($$('.cmt', head), { scale: 0, opacity: 0, duration: 0.6, ease: 'back.out(2)' }, 0.15);
    });
    // GipfelPfad-Bilder: Rahmen öffnet sich, Bild zoomt zurück
    $$('.gp-shots figure').forEach((fig, i) => {
      const st = { trigger: fig, start: 'top 88%', once: true };
      gsap.fromTo(fig, { clipPath: 'inset(16% 12% 16% 12% round 12px)' },
        { clipPath: 'inset(0% 0% 0% 0% round 0px)', duration: 1.4, ease: 'expo.out', delay: (i % 2) * 0.12, scrollTrigger: st });
      const img = $('img', fig);
      if (img) gsap.fromTo(img, { scale: 1.25 }, { scale: 1, duration: 1.8, ease: 'expo.out', delay: (i % 2) * 0.12, scrollTrigger: { ...st } });
    });
    // Werdegang: Leitung füllt sich mit dem Scrollen
    const tlEl = $('.timeline');
    if (tlEl) gsap.fromTo(tlEl, { '--tl': 0 }, { '--tl': 1, ease: 'none', scrollTrigger: { trigger: tlEl, start: 'top 70%', end: 'bottom 60%', scrub: true } });
  }

  /* ================= Satz leuchtet Wort für Wort ================= */
  function statement() {
    const p = $('.about-text p:first-child');
    if (!p) return;
    $$('.de, .en', p).forEach(langEl => {
      gsap.fromTo($$('.fl-w', langEl), { '--o': 0.12 }, {
        '--o': 1, ease: 'none', stagger: 0.12,
        scrollTrigger: { trigger: p, start: 'top 85%', end: 'bottom 40%', scrub: true }
      });
    });
  }

  /* ================= Hero: Parallaxe beim Wegscrollen ================= */
  function heroParallax() {
    const hero = $('.hero');
    if (!hero) return;
    const st = { trigger: hero, start: 'top top', end: 'bottom top', scrub: true };
    gsap.to('.hero h1', { yPercent: -28, ease: 'none', scrollTrigger: st });
    gsap.to('.portrait-col', { yPercent: 12, ease: 'none', scrollTrigger: { ...st } });
  }

  /* ================= Zeiger-Spielereien ================= */
  function pointerFx() {
    if (!finePointer) return;
    $$('.btn').forEach(btn => {
      const xTo = gsap.quickTo(btn, 'x', { duration: 0.5, ease: 'expo.out' });
      const yTo = gsap.quickTo(btn, 'y', { duration: 0.5, ease: 'expo.out' });
      listen(btn, 'pointermove', e => {
        const r = btn.getBoundingClientRect();
        xTo((e.clientX - r.left - r.width / 2) * MAGNET);
        yTo((e.clientY - r.top - r.height / 2) * MAGNET);
      });
      listen(btn, 'pointerleave', () => { xTo(0); yTo(0); });
      cleanups.push(() => gsap.set(btn, { clearProps: 'transform' }));
    });
    $$('.pillar, .card').forEach(card => {
      card.classList.add('fl-tilt');
      listen(card, 'pointermove', e => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
        card.style.setProperty('--ry', (px * TILT_DEG * 2).toFixed(2) + 'deg');
        card.style.setProperty('--rx', (-py * TILT_DEG * 2).toFixed(2) + 'deg');
        card.style.setProperty('--gx', ((px + 0.5) * 100).toFixed(1) + '%');
        card.style.setProperty('--gy', ((py + 0.5) * 100).toFixed(1) + '%');
      });
      listen(card, 'pointerleave', () => { card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg'); });
      cleanups.push(() => { card.classList.remove('fl-tilt'); ['--rx', '--ry', '--gx', '--gy'].forEach(v => card.style.removeProperty(v)); });
    });
  }

  /* ================= Öffentliche Schnittstelle ================= */
  const HERO_PARTS = '.hero .prompt, .hero .lead, .hero .seeking, .hero .cta, .hero .facts, .fl-kpi';

  window.FlowFx = {
    prepare(g, scrollTrigger) {
      gsap = g; ST = scrollTrigger;
      splitOnce();
      ctx = gsap.context(() => {
        gsap.set('.hero .fl-rise', { yPercent: 115 });
        gsap.set(HERO_PARTS, { y: 34, opacity: 0 });
        gsap.set('.fl-ticker', { opacity: 0 });
        hideSwarms();
      });
    },
    play() {
      if (!ctx) return;
      ctx.add(() => {
        const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
        tl.to('.hero .fl-rise', { yPercent: 0, duration: 1.3, stagger: 0.12 })
          .to(HERO_PARTS, { y: 0, opacity: 1, duration: 1.1, stagger: 0.07, clearProps: 'transform' }, 0.35)
          .to('.fl-ticker', { opacity: 1, duration: 0.8 }, 0.8)
          // Porträt: Rahmen steht, dann fliegen die Partikel von rechts hinein
          .call(() => { const me = swarmParts().find(s => s.wrap.id === 'me-wrap'); if (me) swarmIn(me); }, null, 0.35);
        $$('.fl-kpi b').forEach((b, i) => {
          const end = parseFloat(b.dataset.count), dec = parseInt(b.dataset.dec || '0', 10), o = { v: 0 };
          tl.to(o, { v: end, duration: 1.6, ease: 'power3.out', onUpdate: () => { b.textContent = fmt(o.v, dec); } }, 0.6 + i * 0.1);
        });
        reveals();
        statement();
        heroParallax();
        ticker();
        pipeline();
        swarms();
        dataLine();
        pointerFx();
        ST.refresh();
        // Elemente, an denen man schon vorbeigescrollt ist, sofort zeigen
        $$(REVEAL).forEach(el => { if (el.getBoundingClientRect().bottom < 0) gsap.set(el, { y: 0, opacity: 1 }); });
      });
      // Sprache, Bilder und Schriften verschieben die Höhen: danach neu messen
      $$('.lang button').forEach(b => listen(b, 'click', () => {
        showKpis(); // Dezimalzeichen folgt der Sprache: 1,7 / 1.7
        setTimeout(() => ST.refresh(), 60);
      }));
      if (document.readyState !== 'complete') listen(window, 'load', () => ST.refresh(), { once: true });
    },
    stop() {
      cleanups.forEach(fn => fn());
      cleanups = [];
      if (ctx) { ctx.revert(); ctx = null; }
      showKpis();
    }
  };
})();
