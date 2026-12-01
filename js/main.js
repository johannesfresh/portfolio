/* main.js – Sprache, Kontakt, ASCII-Effekte verdrahten */
(function () {
  'use strict';

  /* ======= HIER EINTRAGEN: Kontakt (leer = Platzhalter wird angezeigt) ======= */
  const CONTACT = {
    email: 'johfrigym@gmail.com',
    phone: '',        // bewusst leer: keine Telefonnummer auf der öffentlichen Seite
    linkedin: 'https://www.linkedin.com/in/johannes-frisch/',
    linkedinEn: 'https://www.linkedin.com/in/johannes-frisch/?locale=en_US',  // englisches Zweitprofil
    github: 'https://github.com/johannesfresh',
    cv: ''            // z. B. 'lebenslauf.pdf' (Datei neben index.html legen)
  };

  const $ = id => document.getElementById(id);
  const root = document.documentElement;

  /* ---------- Sprache ---------- */
  // Links mit data-href-de/data-href-en führen zur Fassung in der gerade gewählten Sprache
  function syncLangLinks(l) {
    document.querySelectorAll('a[data-href-de][data-href-en]').forEach(a => {
      a.href = l === 'en' ? a.dataset.hrefEn : a.dataset.hrefDe;
    });
  }
  function setLang(l) {
    root.setAttribute('data-lang', l);
    root.lang = l;
    syncLangLinks(l);
    document.querySelectorAll('.lang button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.set === l)));
    try { localStorage.setItem('jf-lang', l); } catch (e) { /* privater Modus */ }
  }
  let lang = 'de';
  try {
    const saved = localStorage.getItem('jf-lang');
    if (saved === 'de' || saved === 'en') lang = saved;
    else if (!(navigator.language || 'de').toLowerCase().startsWith('de')) lang = 'en';
  } catch (e) { /* privater Modus */ }
  setLang(lang);
  document.querySelectorAll('.lang button').forEach(b => b.addEventListener('click', () => setLang(b.dataset.set)));

  /* ---------- Design: Zeichen, Magazin, Karte, Druck, Klartext oder Retro ---------- */
  // 'flow' (Pipeline) ist stillgelegt, siehe Hinweis im <head> von index.html
  const DESIGNS = ['term', 'mag', 'topo', 'riso', 'swiss', 'retro'];
  function setDesign(d) {
    const design = DESIGNS.includes(d) ? d : 'term';
    if (design === 'term') root.removeAttribute('data-design');
    else root.setAttribute('data-design', design);
    document.querySelectorAll('.switch button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.design === design)));
    try { localStorage.setItem('jf-design', design); } catch (e) { /* privater Modus */ }
    if (design === 'riso' && window.Riso) window.Riso.refresh();
    if (design === 'topo' && window.Topo) window.Topo.refresh();
    // Designs mit eigener Logik (z. B. Retro) bauen sich bei diesem Ereignis auf und ab
    document.dispatchEvent(new CustomEvent('jf:design', { detail: design }));
  }
  setDesign(root.getAttribute('data-design') || 'term');
  document.querySelectorAll('.switch button').forEach(b => b.addEventListener('click', () => setDesign(b.dataset.design)));

  /* ---------- Kontakt ---------- */
  (function () {
    const box = $('contact-links'), todo = $('contact-todo');
    if (!box) return;
    const links = [];
    const isMail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(CONTACT.email);
    const isUrl = u => /^https:\/\/[^\s]+$/.test(u);
    if (isMail) links.push(['mailto:' + CONTACT.email, CONTACT.email, 'mail']);
    // Telefon: nur Ziffern, Leerzeichen, +, /, (, ), - zulassen; der Link wählt die reinen Ziffern
    if (/^\+?[\d\s/()-]{6,}$/.test(CONTACT.phone)) {
      links.push(['tel:' + CONTACT.phone.replace(/[^\d+]/g, ''), CONTACT.phone.trim(), 'tel']);
    }
    if (isUrl(CONTACT.linkedin)) links.push([CONTACT.linkedin, 'LinkedIn', 'in']);
    if (isUrl(CONTACT.github)) links.push([CONTACT.github, 'GitHub', 'gh']);
    // Lebenslauf: nur eine relative .pdf-Datei oder eine https-Adresse zulassen
    const hasCv = /^(https:\/\/[^\s]+|[\w./-]+)\.pdf$/i.test(CONTACT.cv);
    if (hasCv) {
      links.push([CONTACT.cv, root.lang === 'en' ? 'CV (PDF)' : 'Lebenslauf (PDF)', 'cv']);
      const cta = document.querySelector('.hero .cta');
      if (cta) {
        const a = document.createElement('a');
        a.className = 'btn ghost';
        a.href = CONTACT.cv;
        a.target = '_blank'; a.rel = 'noopener';
        a.innerHTML = '<span class="de">Lebenslauf (PDF)</span><span class="en">CV (PDF)</span>';
        cta.appendChild(a);
      }
    }
    links.forEach(([href, label, kind]) => {
      const a = document.createElement('a');
      a.className = 'contact-link';
      a.href = href;
      const isExternal = kind !== 'mail' && kind !== 'tel';
      if (isExternal) { a.target = '_blank'; a.rel = 'noopener'; }
      const k = document.createElement('span'); k.className = 'k'; k.textContent = kind;
      const v = document.createElement('span'); v.textContent = label + (kind === 'tel' ? '' : ' ↗');
      a.append(k, v);
      if (kind === 'in' && isUrl(CONTACT.linkedinEn)) {
        a.dataset.hrefDe = href;
        a.dataset.hrefEn = CONTACT.linkedinEn;
      }
      box.appendChild(a);
      if (kind === 'mail') {
        // mailto: klappt nicht in jeder Umgebung, deshalb zusätzlich kopieren
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'copy-btn';
        const label = () => (root.lang === 'en' ? 'copy address' : 'adresse kopieren');
        b.textContent = label();
        b.addEventListener('click', () => {
          const done = ok => { b.textContent = ok ? (root.lang === 'en' ? 'copied ✓' : 'kopiert ✓') : CONTACT.email; setTimeout(() => { b.textContent = label(); }, 1800); };
          try { navigator.clipboard.writeText(CONTACT.email).then(() => done(true), () => done(false)); } catch (e) { done(false); }
        });
        box.appendChild(b);
      }
    });
    if (links.length && todo) todo.hidden = true;
    syncLangLinks(root.lang);
  })();

  const year = $('year');
  if (year) year.textContent = String(new Date().getFullYear());

  /* ---------- ASCII ---------- */
  if (!window.Ascii || !window.AsciiScenes) return;
  const { AsciiImage, AsciiScene } = window.Ascii;
  const { summitScene, adsScene } = window.AsciiScenes;
  const small = window.matchMedia('(max-width: 560px)').matches;

  function startAscii() {
    // Porträt: 3D-Punktwolke (js/portrait3d.js); fehlt die Datei, bleibt der ASCII-Halbton von früher
    if (window.Portrait3D) {
      window.Portrait3D.create({ wrap: $('me-wrap'), img: $('me-img'), canvas: $('me-canvas'), button: $('me-toggle'), accent: [143, 163, 255] });
    } else {
      AsciiImage({
        wrap: $('me-wrap'), img: $('me-img'), canvas: $('me-canvas'), button: $('me-toggle'), key: 'me',
        mode: 'none', lens: true, cell: small ? 3.6 : 4.2, sample: { halftone: true, gamma: 0.85, posY: 0.35, detail: 0.7, lift: 0.25, floor: 0.08, sat: 0.35 }, accent: [143, 163, 255]
      });
    }
    AsciiImage({
      wrap: $('logo-wrap'), img: $('logo-img'), canvas: $('logo-canvas'), button: $('logo-toggle'), key: 'logo',
      mode: 'none', lens: true, cell: small ? 3.2 : 3.4, accent: [127, 207, 155], sample: { edge: 0.5, gamma: 1, sat: 0.3 }, bg: [10, 26, 17]
    });
    AsciiImage({
      wrap: $('gp-view'), img: $('gp-img'), canvas: $('gp-canvas'), button: $('gp-toggle'), key: 'gp',
      mode: 'dissolve', cell: small ? 3.6 : 4.4, sample: { halftone: true, detail: 0.5, floor: 0.06, sat: 0.4 }, accent: [127, 207, 155], holdMs: 900
    });
    AsciiImage({
      wrap: $('fd-wrap'), img: $('fd-img'), canvas: $('fd-canvas'), button: $('fd-toggle'), key: 'fd',
      mode: 'dissolve', cell: small ? 3.6 : 4.4, sample: { halftone: true, detail: 0.5, floor: 0.06, sat: 0.4 }, accent: [255, 186, 90], holdMs: 900
    });
    // Bildrahmen, die im Druck-Design ein zweifarbiges Riso-Raster bekommen
    if (window.Riso) {
      window.Riso.init([
        { wrap: $('me-wrap'), img: $('me-img'), key: 'me', posY: 0.35 },
        { wrap: $('gp-view'), img: $('gp-img'), key: 'gp' },
        { wrap: $('fd-wrap'), img: $('fd-img'), key: 'fd' }
      ], small ? 4 : 5);
    }
    const m = summitScene();
    AsciiScene({ canvas: $('mountain-canvas'), cols: m.cols, rows: m.rows, dots: true, fps: 12, render: m.render, t0: 10, bg: '#07090e' });
    const ad = adsScene();
    AsciiScene({ canvas: $('ads-canvas'), cell: small ? 4 : 4.4, fps: 18, setup: ad.setup, render: ad.render, bg: '#0a0d14' });
    if (window.AsciiScenes.bouquetScene && $('bouquet-canvas')) {
      const b = window.AsciiScenes.bouquetScene();
      AsciiScene({ canvas: $('bouquet-canvas'), cell: small ? 3.6 : 3.8, fps: 24, setup: b.setup, render: b.render, t0: 2 });
    }
    // Flunkerdrache-Spielabend in der Taverne: festes Punkteraster wie der Berg
    if (window.AsciiScenes.tavernScene && $('tavern-canvas')) {
      const tv = window.AsciiScenes.tavernScene();
      AsciiScene({ canvas: $('tavern-canvas'), cols: tv.cols, rows: tv.rows, dots: true, fps: 16, render: tv.render, bg: '#0c0806' });
    }
  }
  // Glyph-Atlas braucht die Webfont, sonst wird eine Ersatzschrift gerastert
  const fontReady = document.fonts && document.fonts.load
    ? Promise.race([document.fonts.load('600 12px "JetBrains Mono"'), new Promise(r => setTimeout(r, 2500))])
    : Promise.resolve();
  fontReady.then(startAscii, startAscii);
})();
