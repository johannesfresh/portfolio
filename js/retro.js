/* retro.js – Design "Retro" (PC-Desktop um 1995): Uhr in der Taskleiste, Startmenü am Logo,
   Fensterknöpfe (minimieren, maximieren, schließen mit Fehlerfenster), aktiver Abschnitt als
   gedrückter Taskleisten-Knopf, kurzer Boot-Bildschirm beim Wechsel ins Design.
   Alles Eingefügte ist außerhalb des Designs per CSS unsichtbar und wird beim Verlassen zurückgesetzt. */
(function () {
  'use strict';

  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const CLOCK_MS = 15000;
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const isRetro = () => root.getAttribute('data-design') === 'retro';
  const en = () => root.lang === 'en';
  const both = (de, eng) => '<span class="de">' + de + '</span><span class="en">' + eng + '</span>';

  /* ---------- Uhr ---------- */
  let clock = null, clockTimer = null;
  function tick() {
    if (!clock) return;
    const d = new Date();
    clock.textContent = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function ensureClock() {
    if (clock) return;
    clock = document.createElement('span');
    clock.className = 'tray-clock';
    clock.setAttribute('aria-hidden', 'true');
    const lang = $('header.top .lang');
    if (lang) lang.after(clock);
  }

  /* ---------- Fehlerfenster beim Schließen ---------- */
  let alertBox = null, alertReturn = null;
  function showAlert(from) {
    if (!alertBox) {
      alertBox = document.createElement('div');
      alertBox.className = 'rt-alert';
      alertBox.setAttribute('role', 'alertdialog');
      alertBox.setAttribute('aria-labelledby', 'rt-alert-title');
      alertBox.setAttribute('aria-describedby', 'rt-alert-text');
      alertBox.innerHTML =
        '<div class="rt-alert-bar" id="rt-alert-title">portfolio.exe</div>' +
        '<div class="rt-alert-body"><i aria-hidden="true">✕</i><p id="rt-alert-text">' +
        both('Dieses Fenster kann nicht geschlossen werden. Es enthält wichtige Inhalte für Ihre Personalentscheidung.',
          'This window cannot be closed. It contains important content for your hiring decision.') +
        '</p></div><button type="button" class="rt-alert-ok">OK</button>';
      document.body.appendChild(alertBox);
      alertBox.querySelector('.rt-alert-ok').addEventListener('click', hideAlert);
    }
    alertReturn = from;
    alertBox.hidden = false;
    alertBox.querySelector('.rt-alert-ok').focus();
  }
  function hideAlert() {
    if (!alertBox || alertBox.hidden) return;
    alertBox.hidden = true;
    if (alertReturn) alertReturn.focus();
  }

  /* ---------- Startmenü ---------- */
  let menu = null;
  const logo = $('.logo');
  function buildMenu() {
    if (menu) return;
    menu = document.createElement('div');
    menu.className = 'rt-menu';
    menu.id = 'rt-menu';
    menu.hidden = true;
    menu.innerHTML =
      '<div class="rt-band" aria-hidden="true">Johannes <b>Frisch</b> ’95</div>' +
      '<ul class="rt-items">' +
      '<li><a href="#ueber"><span class="ico" aria-hidden="true">👤</span>' + both('Über mich', 'About me') + '</a></li>' +
      '<li><a href="#projekte"><span class="ico" aria-hidden="true">📁</span>' + both('Projekte', 'Projects') + '</a></li>' +
      '<li><a href="#werdegang"><span class="ico" aria-hidden="true">📄</span>' + both('Werdegang', 'Background') + '</a></li>' +
      '<li><a href="#kontakt"><span class="ico" aria-hidden="true">✉️</span>' + both('Kontakt', 'Contact') + '</a></li>' +
      '<li><hr></li>' +
      '<li><button type="button" data-go="term"><span class="ico" aria-hidden="true">🖥️</span>' + both('Zurück zum Zeichen-Design', 'Back to the text design') + '</button></li>' +
      '<li><a href="impressum.html"><span class="ico" aria-hidden="true">§</span>Impressum</a></li>' +
      '</ul>';
    document.body.appendChild(menu);
    menu.addEventListener('click', e => {
      const go = e.target.closest('[data-go]');
      if (go) {
        const b = $('.switch button[data-design="' + go.dataset.go + '"]');
        if (b) b.click();
      }
      if (e.target.closest('a, button')) closeMenu();
    });
  }
  function openMenu() {
    buildMenu();
    menu.hidden = false;
    logo.setAttribute('aria-expanded', 'true');
    const first = menu.querySelector('a, button');
    if (first) first.focus();
  }
  function closeMenu() {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    if (logo) logo.setAttribute('aria-expanded', 'false');
  }
  if (logo) {
    logo.addEventListener('click', e => {
      if (!isRetro()) return;
      e.preventDefault();
      if (menu && !menu.hidden) closeMenu(); else openMenu();
    });
  }
  document.addEventListener('click', e => {
    if (menu && !menu.hidden && !e.target.closest('.rt-menu, .logo')) closeMenu();
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (menu && !menu.hidden) { closeMenu(); if (logo) logo.focus(); }
    hideAlert();
  });

  /* ---------- Fensterknöpfe in jeder Titelleiste ---------- */
  function ensureWinButtons() {
    const heads = [...$$('section.block .sec-head'), $('.hero > .wrap')].filter(Boolean);
    heads.forEach(head => {
      if (head.querySelector(':scope > .win-btns')) return;
      const box = document.createElement('div');
      box.className = 'win-btns';
      box.innerHTML =
        '<button type="button" data-act="min" aria-label="' + (en() ? 'Minimise' : 'Minimieren') + '">_</button>' +
        '<button type="button" data-act="max" aria-label="' + (en() ? 'Maximise' : 'Maximieren') + '">□</button>' +
        '<button type="button" data-act="close" aria-label="' + (en() ? 'Close' : 'Schließen') + '">✕</button>';
      head.appendChild(box);
      box.addEventListener('click', e => {
        const b = e.target.closest('button');
        if (!b) return;
        const section = head.closest('section');
        if (b.dataset.act === 'min' && section) section.classList.toggle('is-min');
        if (b.dataset.act === 'max' && section) section.classList.toggle('is-max');
        if (b.dataset.act === 'close') showAlert(b);
      });
    });
  }

  /* ---------- Aktiver Abschnitt als gedrückter Taskleisten-Knopf ---------- */
  let io = null;
  const links = $$('nav.links a[href^="#"]');
  function watchSections() {
    io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(a => {
        if (a.getAttribute('href') === '#' + e.target.id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    }), { rootMargin: '-40% 0px -55% 0px' });
    links.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean).forEach(s => io.observe(s));
  }

  /* ---------- Boot-Bildschirm (nur beim Wechsel ins Design) ---------- */
  function boot() {
    if (reduce) return;
    const lines = en()
      ? ['<b>JF-BIOS v4.51</b>  (c) 1995 Johannes Frisch', '', 'Memory test ......... 640K OK', 'Detecting projects .. 6 found', 'Loading portfolio.exe ']
      : ['<b>JF-BIOS v4.51</b>  (c) 1995 Johannes Frisch', '', 'Speichertest ........ 640K OK', 'Suche Projekte ...... 6 gefunden', 'Lade portfolio.exe '];
    const el = document.createElement('div');
    el.className = 'rt-boot';
    el.setAttribute('aria-hidden', 'true');
    document.body.appendChild(el);
    let i = 0, bars = 0;
    const step = setInterval(() => {
      if (i < lines.length) { el.innerHTML += (i ? '\n' : '') + lines[i++]; return; }
      if (bars < 8) { el.innerHTML += '█'; bars++; return; }
      clearInterval(step);
      el.remove();
    }, 110);
  }

  /* ---------- An und aus ---------- */
  let active = false;
  function start(fromSwitch) {
    if (active) return;
    active = true;
    ensureClock();
    tick();
    clockTimer = setInterval(tick, CLOCK_MS);
    ensureWinButtons();
    watchSections();
    if (logo) {
      logo.setAttribute('aria-haspopup', 'menu');
      logo.setAttribute('aria-controls', 'rt-menu');
      logo.setAttribute('aria-expanded', 'false');
    }
    if (fromSwitch) boot();
  }
  function stop() {
    if (!active) return;
    active = false;
    clearInterval(clockTimer);
    if (io) io.disconnect();
    closeMenu();
    hideAlert();
    links.forEach(a => a.removeAttribute('aria-current'));
    $$('section.block').forEach(s => s.classList.remove('is-min', 'is-max'));
    if (logo) ['aria-haspopup', 'aria-controls', 'aria-expanded'].forEach(a => logo.removeAttribute(a));
  }

  document.addEventListener('jf:design', e => { if (e.detail === 'retro') start(true); else stop(); });
  if (isRetro()) start(false);
})();
