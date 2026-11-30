/* flow.js – Design "Pipeline": Start, Lade-Zähler, Live-HUD, Navigations-Pille, Conversion.
   Lädt GSAP, ScrollTrigger und Lenis (lokal aus vendor/) erst, wenn das Design aktiv ist,
   und baut beim Wechsel in ein anderes Design alles wieder ab. Die Szenen stehen in flow-fx.js. */
(function () {
  'use strict';

  const root = document.documentElement;
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const VENDOR = ['vendor/gsap.min.js', 'vendor/ScrollTrigger.min.js', 'vendor/lenis.min.js'];
  const LOADER_S = 1.7;     // Dauer des Zählers in Sekunden
  const SPARKS = 26;        // Funken bei der Conversion
  const $ = sel => document.querySelector(sel);
  const $$ = sel => Array.from(document.querySelectorAll(sel));
  const isFlow = () => root.getAttribute('data-design') === 'flow';
  const lang = () => (root.lang === 'en' ? 'en' : 'de');

  /* ---------- Bibliotheken nachladen (einmal) ---------- */
  let libs = null;
  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error('Konnte ' + src + ' nicht laden'));
      document.head.appendChild(s);
    });
  }
  function loadLibs() {
    if (!libs) libs = VENDOR.reduce((p, src) => p.then(() => loadScript(src)), Promise.resolve());
    return libs;
  }

  /* ---------- Live-HUD: dein Besuch als Funnel ---------- */
  const hud = (function () {
    const box = $('.fl-hud');
    let timer = null, io = null, t0 = 0, maxDepth = 0, queued = false, openTimer = null;
    // Funnel kurz aufklappen, damit man den neuen Schritt sieht
    function peek() {
      box.classList.add('is-open');
      clearTimeout(openTimer);
      openTimer = setTimeout(() => box.classList.remove('is-open'), 2800);
    }
    const mark = step => {
      const li = box && box.querySelector('[data-step="' + step + '"]');
      if (!li || li.classList.contains('on')) return;
      li.classList.add('on');
      peek();
    };
    function depth() {
      queued = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const d = max > 0 ? Math.round((window.scrollY / max) * 100) : 0;
      maxDepth = Math.max(maxDepth, d);
      const el = box.querySelector('.fl-depth');
      if (el) el.textContent = maxDepth + ' %';
    }
    const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(depth); } };
    function tick() {
      const s = Math.floor((Date.now() - t0) / 1000);
      const el = box.querySelector('.fl-time');
      if (el) el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
    }
    return {
      mark,
      start() {
        if (!box) return;
        if (!t0) t0 = Date.now();
        setTimeout(() => mark('top'), 600);
        timer = setInterval(tick, 1000);
        tick();
        // Werdegang zählt mit zu "Projekte angesehen"
        io = new IntersectionObserver(es => es.forEach(e => {
          if (e.isIntersecting) mark(e.target.id === 'werdegang' ? 'projekte' : e.target.id);
        }), { rootMargin: '-35% 0px -45% 0px' });
        ['ueber', 'projekte', 'werdegang', 'kontakt'].forEach(id => { const s = document.getElementById(id); if (s) io.observe(s); });
        window.addEventListener('scroll', onScroll, { passive: true });
        depth();
      },
      stop() {
        clearInterval(timer);
        if (io) io.disconnect();
        window.removeEventListener('scroll', onScroll);
      }
    };
  })();

  /* ---------- Navigations-Pille und Fortschrittslinie ---------- */
  const nav = (function () {
    const links = $$('nav.links a[href^="#"]');
    let pill = null, bar = null, io = null, ro = null, active = null, queued = false;
    function place() {
      if (!pill) return;
      if (!active || !active.offsetWidth) { pill.classList.remove('on'); return; }
      const px = 10, py = 5;
      pill.style.setProperty('--x', (active.offsetLeft - px) + 'px');
      pill.style.setProperty('--y', (active.offsetTop - py) + 'px');
      pill.style.setProperty('--w', (active.offsetWidth + px * 2) + 'px');
      pill.style.setProperty('--h', (active.offsetHeight + py * 2) + 'px');
      pill.classList.add('on');
    }
    function setActive(id) {
      const next = id ? links.find(a => a.getAttribute('href') === '#' + id) || null : null;
      if (next === active) return;
      links.forEach(a => a.classList.remove('is-active'));
      if (next) next.classList.add('is-active');
      active = next;
      place();
    }
    function paint() {
      queued = false;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar) bar.style.setProperty('--p', max > 0 ? (window.scrollY / max).toFixed(4) : '0');
      if (window.scrollY < window.innerHeight * 0.35) setActive(null);
    }
    const onScroll = () => { if (!queued) { queued = true; requestAnimationFrame(paint); } };
    const onLang = () => requestAnimationFrame(place);
    return {
      start() {
        const navEl = $('nav.links'), head = $('header.top');
        if (navEl) { pill = document.createElement('span'); pill.className = 'fl-pill'; pill.setAttribute('aria-hidden', 'true'); navEl.prepend(pill); }
        if (head) { bar = document.createElement('span'); bar.className = 'fl-progress'; bar.setAttribute('aria-hidden', 'true'); head.appendChild(bar); }
        io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) setActive(e.target.id); }), { rootMargin: '-40% 0px -55% 0px' });
        links.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean).forEach(s => io.observe(s));
        if ('ResizeObserver' in window && navEl) { ro = new ResizeObserver(place); ro.observe(navEl); }
        $$('.lang button').forEach(b => b.addEventListener('click', onLang));
        window.addEventListener('scroll', onScroll, { passive: true });
        paint();
      },
      stop() {
        if (io) io.disconnect();
        if (ro) ro.disconnect();
        $$('.lang button').forEach(b => b.removeEventListener('click', onLang));
        window.removeEventListener('scroll', onScroll);
        if (pill) pill.remove();
        if (bar) bar.remove();
        links.forEach(a => a.classList.remove('is-active'));
        pill = bar = active = null;
      }
    };
  })();

  /* ---------- Conversion: Klick auf Mail, Telefon oder "kopieren" ---------- */
  function sparks(x, y) {
    if (reduce || !window.gsap) return;
    for (let i = 0; i < SPARKS; i++) {
      const s = document.createElement('i');
      s.className = 'fl-spark' + (i % 3 === 0 ? ' c' : '');
      document.body.appendChild(s);
      const a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 120;
      window.gsap.fromTo(s, { x, y, scale: 1, rotation: 0, opacity: 1 }, {
        x: x + Math.cos(a) * r, y: y + Math.sin(a) * r + 40, rotation: Math.random() * 360, scale: 0.3, opacity: 0,
        duration: 0.9 + Math.random() * 0.5, ease: 'expo.out', onComplete: () => s.remove()
      });
    }
  }
  let toastTimer = null;
  function onContact(e) {
    if (!isFlow() || !e.target.closest('a, button')) return;
    hud.mark('conv');
    const t = $('.fl-toast');
    if (t) {
      t.textContent = lang() === 'en' ? 'Conversion tracked ✓  Thanks for reaching out!' : 'Conversion erfasst ✓  Danke für deine Nachricht!';
      t.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
    }
    sparks(e.clientX || window.innerWidth / 2, e.clientY || window.innerHeight / 2);
  }
  const contact = $('#contact-links');
  if (contact) contact.addEventListener('click', onContact);

  /* ---------- Lade-Zähler (erster Besuch) oder Vorhang (Wechsel ins Design) ---------- */
  function loader(gsap) {
    const steps = lang() === 'en'
      ? ['fetching portfolio', 'loading projects', 'connecting marketing × data', 'starting pipeline']
      : ['portfolio holen', 'projekte laden', 'marketing × daten verbinden', 'pipeline starten'];
    const el = document.createElement('div');
    el.className = 'fl-loader';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML =
      '<div class="fl-loader-top"><span>Johannes Frisch</span><span>( Pipeline )</span><span>' + new Date().getFullYear() + '</span></div>' +
      '<div class="fl-loader-bar"><i></i></div>' +
      '<ol class="fl-loader-log">' + steps.map(s => '<li><b>▸</b> ' + s + ' <b class="ok">✓</b></li>').join('') + '</ol>' +
      '<div class="fl-loader-num"><span>0</span><small>%</small></div>';
    document.body.appendChild(el);
    const num = el.querySelector('.fl-loader-num span');
    const count = { v: 0 };
    return new Promise(resolve => {
      gsap.timeline({ onComplete: () => el.remove() })
        .to(count, { v: 100, duration: LOADER_S, ease: 'power2.inOut', onUpdate: () => { num.textContent = Math.round(count.v); } }, 0)
        .to(el.querySelector('.fl-loader-bar i'), { scaleX: 1, duration: LOADER_S, ease: 'power2.inOut' }, 0)
        .from(el.querySelectorAll('.fl-loader-log li'), { opacity: 0, x: -20, stagger: LOADER_S / 5, duration: 0.4, ease: 'power2.out' }, 0.1)
        .from(el.querySelectorAll('.fl-loader-log .ok'), { opacity: 0, stagger: LOADER_S / 5, duration: 0.1 }, 0.4)
        .to(el, { yPercent: -100, duration: 1, ease: 'expo.inOut' }, '+=0.15')
        .call(resolve, null, '-=0.55');
    });
  }
  function curtain(gsap) {
    const el = document.createElement('div');
    el.className = 'fl-curtain';
    el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<i></i><i></i><i></i><i></i><i></i><i></i>';
    document.body.appendChild(el);
    const cols = el.querySelectorAll('i');
    return new Promise(resolve => {
      gsap.timeline({ onComplete: () => el.remove() })
        .set(cols, { scaleY: 1, transformOrigin: 'top' })
        .to(cols, { scaleY: 0, duration: 0.8, ease: 'expo.inOut', stagger: 0.05 })
        .call(resolve, null, 0.25);
    });
  }

  /* ---------- An- und Abschalten ---------- */
  let active = false, lenis = null, onTick = null;
  async function start(fromSwitch) {
    if (active) return;
    active = true;
    hud.start();
    nav.start();
    if (reduce) { root.classList.remove('fl-intro'); return; }
    try {
      await loadLibs();
    } catch (err) {
      console.error(err);
      root.classList.remove('fl-intro');
      return;
    }
    if (!active) return; // inzwischen wieder weggeschaltet
    const { gsap, ScrollTrigger, Lenis } = window;
    gsap.registerPlugin(ScrollTrigger);
    lenis = new Lenis({ lerp: 0.1, anchors: { offset: -64 } });
    lenis.on('scroll', ScrollTrigger.update);
    onTick = time => { if (lenis) lenis.raf(time * 1000); };
    gsap.ticker.add(onTick);
    gsap.ticker.lagSmoothing(0);

    let firstVisit = false;
    try { firstVisit = sessionStorage.getItem('jf-intro') !== '1'; sessionStorage.setItem('jf-intro', '1'); } catch (e) { /* privater Modus */ }
    const fx = window.FlowFx;
    if (fx) fx.prepare(gsap, ScrollTrigger);
    const intro = fromSwitch ? curtain(gsap) : firstVisit ? loader(gsap) : Promise.resolve();
    root.classList.remove('fl-intro');
    await intro;
    if (active && fx) fx.play();
  }
  function stop() {
    if (!active) return;
    active = false;
    hud.stop();
    nav.stop();
    if (window.FlowFx) window.FlowFx.stop();
    if (lenis) {
      window.gsap.ticker.remove(onTick);
      lenis.destroy();
      lenis = null;
    }
  }

  document.addEventListener('jf:design', e => { if (e.detail === 'flow') start(true); else stop(); });
  if (isFlow()) start(false);
  else root.classList.remove('fl-intro');
})();
