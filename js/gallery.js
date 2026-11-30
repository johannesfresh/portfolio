/* gallery.js – Bilder groß ansehen (Lightbox) und Projekt-Details als Dialog.
   Bildergruppen: jedes Element mit data-gallery="name"; alle <img> darin (außer ASCII-Rahmen) werden klickbar.
   Projekt-Details: Karten mit data-project="id" öffnen <dialog id="id">; der Link #id öffnet ihn direkt. */
(function () {
  'use strict';

  const root = document.documentElement;
  const t = (de, en) => (root.lang === 'en' ? en : de);
  const SWIPE_MIN_PX = 50;

  /* Seite hinter offenen Dialogen nicht mitscrollen lassen */
  function syncScrollLock() {
    root.classList.toggle('modal-open', !!document.querySelector('dialog[open]'));
  }
  // Klick auf die abgedunkelte Fläche um den Dialog herum schließt ihn
  function closeOnBackdrop(dialog) {
    dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
    dialog.addEventListener('close', syncScrollLock);
  }

  /* ---------- Lightbox ---------- */
  const lb = document.createElement('dialog');
  lb.className = 'lb';
  lb.innerHTML =
    '<figure class="lb-fig"><img class="lb-img" alt=""><figcaption class="lb-cap"></figcaption></figure>' +
    '<span class="lb-count" aria-live="polite"></span>' +
    '<button type="button" class="lb-btn lb-prev"><span aria-hidden="true">‹</span></button>' +
    '<button type="button" class="lb-btn lb-next"><span aria-hidden="true">›</span></button>' +
    '<button type="button" class="lb-close"><span aria-hidden="true">✕</span></button>';
  document.body.appendChild(lb);

  const lbImg = lb.querySelector('.lb-img');
  const lbCap = lb.querySelector('.lb-cap');
  const lbCount = lb.querySelector('.lb-count');
  const prevBtn = lb.querySelector('.lb-prev');
  const nextBtn = lb.querySelector('.lb-next');
  const closeBtn = lb.querySelector('.lb-close');
  let items = [];
  let index = 0;

  function captionOf(img) {
    const fig = img.closest('figure');
    const cap = fig && fig.querySelector('figcaption');
    // Bei zweisprachigen Unterschriften nur die sichtbare Sprache übernehmen
    const lang = cap && cap.querySelector(root.lang === 'en' ? '.en' : '.de');
    const source = lang || cap;
    return (source ? source.textContent : img.alt || '').trim();
  }

  function show(i) {
    index = (i + items.length) % items.length;
    const img = items[index];
    lbImg.src = img.currentSrc || img.src;
    lbImg.alt = img.alt || '';
    lbCap.textContent = captionOf(img);
    const many = items.length > 1;
    lbCount.textContent = many ? (index + 1) + ' / ' + items.length : '';
    prevBtn.hidden = !many;
    nextBtn.hidden = !many;
  }

  function openLightbox(group, i) {
    items = group;
    prevBtn.setAttribute('aria-label', t('Vorheriges Bild', 'Previous image'));
    nextBtn.setAttribute('aria-label', t('Nächstes Bild', 'Next image'));
    closeBtn.setAttribute('aria-label', t('Schließen', 'Close'));
    lb.setAttribute('aria-label', t('Bildansicht', 'Image viewer'));
    show(i);
    if (!lb.open) lb.showModal();
    syncScrollLock();
    closeBtn.focus();
  }

  prevBtn.addEventListener('click', () => show(index - 1));
  nextBtn.addEventListener('click', () => show(index + 1));
  closeBtn.addEventListener('click', () => lb.close());
  lb.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); show(index - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); show(index + 1); }
  });
  // Klick neben das Bild schließt, Klick aufs Bild selbst nicht
  lb.addEventListener('click', e => {
    if (e.target === lb || e.target.classList.contains('lb-fig')) lb.close();
  });
  lb.addEventListener('close', syncScrollLock);

  // Wischen auf dem Handy
  let startX = null;
  lb.addEventListener('pointerdown', e => { startX = e.clientX; });
  lb.addEventListener('pointerup', e => {
    if (startX === null || items.length < 2) return;
    const dx = e.clientX - startX;
    startX = null;
    if (Math.abs(dx) >= SWIPE_MIN_PX) show(index + (dx < 0 ? 1 : -1));
  });

  function labelZoomable(img) {
    img.setAttribute('aria-label', t('Bild vergrößern: ', 'Enlarge image: ') + (img.alt || ''));
  }

  document.querySelectorAll('[data-gallery]').forEach(groupEl => {
    const group = Array.from(groupEl.querySelectorAll('img')).filter(img => !img.closest('.ascii-frame'));
    group.forEach((img, i) => {
      img.classList.add('zoomable');
      img.tabIndex = 0;
      img.setAttribute('role', 'button');
      labelZoomable(img);
      img.addEventListener('click', e => { e.stopPropagation(); openLightbox(group, i); });
      img.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLightbox(group, i); }
      });
    });
  });
  // Bildbeschriftungen beim Sprachwechsel mitziehen
  document.querySelectorAll('.lang button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('img.zoomable').forEach(labelZoomable);
  }));

  /* ---------- Projekt-Details ---------- */
  function openProject(id, opener) {
    const dialog = document.getElementById(id);
    if (!dialog || dialog.tagName !== 'DIALOG' || dialog.open) return;
    dialog.showModal();
    dialog.scrollTop = 0;
    syncScrollLock();
    if (history.replaceState) history.replaceState(null, '', '#' + id);
    dialog._opener = opener || null;
  }

  document.querySelectorAll('dialog.pd').forEach(dialog => {
    closeOnBackdrop(dialog);
    dialog.querySelector('.pd-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      if (location.hash === '#' + dialog.id && history.replaceState) {
        history.replaceState(null, '', location.pathname + location.search);
      }
      if (dialog._opener) dialog._opener.focus();
    });
  });

  document.querySelectorAll('.card[data-project]').forEach(card => {
    const id = card.dataset.project;
    const btn = card.querySelector('.card-more');
    if (btn) btn.addEventListener('click', () => openProject(id, btn));
    // Die ganze Karte ist klickbar, Links und Knöpfe darin behalten ihre eigene Funktion
    card.addEventListener('click', e => {
      if (e.target.closest('a, button')) return;
      openProject(id, btn);
    });
  });

  /* ---------- Skills: Klick führt zum passenden Projekt ---------- */
  // Ziel kurz aufleuchten lassen, damit man sieht, wo man gelandet ist (auch beim zweiten Klick auf denselben Skill)
  function flash(el) {
    el.classList.remove('is-flash');
    void el.offsetWidth; // Animation neu starten
    el.classList.add('is-flash');
  }
  document.querySelectorAll('.chips-links a[href^="#"]').forEach(link => {
    link.addEventListener('click', e => {
      const id = link.getAttribute('href').slice(1);
      const target = document.getElementById(id);
      if (!target) return;
      if (target.tagName === 'DIALOG') {
        e.preventDefault();
        openProject(id, link);
        return;
      }
      flash(target);
    });
  });
  document.addEventListener('animationend', e => {
    if (e.animationName === 'jump-flash') e.target.classList.remove('is-flash');
  });

  // Direktlink, z. B. index.html#projekt-bmw
  const hashId = decodeURIComponent(location.hash.slice(1));
  if (/^projekt-[a-z]+$/.test(hashId)) openProject(hashId);
})();
