/* SportForYou – Erweiterungen für Dawn (ohne externe Abhängigkeiten) */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const T = Object.assign({ wishAdded: '♥', wishRemoved: '', wishEmpty: '', added: '✓', error: 'Error' }, window.sfyStrings || {});
  const R = Object.assign({ cart_add_url: '/cart/add', cart_update_url: '/cart/update', cart_url: '/cart' }, window.routes || {});
  const hasPubSub = () => typeof subscribe === 'function' && typeof PUB_SUB_EVENTS !== 'undefined';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const store = {
    get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* privater Modus */ } },
  };
  const json = (url, body) =>
    fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    }).then((r) => r.json().then((d) => (r.ok ? d : Promise.reject(d))));

  /* ---------- Toast ---------- */
  let toastEl, toastTimer;
  function toast(msg) {
    if (!msg) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'sfy-toast';
      toastEl.setAttribute('role', 'status');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('is-on'), 2600);
  }

  /* ---------- Hero-Slider ---------- */
  function initHero(root) {
    if (root.dataset.ready) return;
    root.dataset.ready = '1';
    const slides = $$('.sfy-hero__slide', root);
    const dots = $$('[data-sfy-hero-dot]', root);
    if (slides.length < 2) return;
    let i = 0, timer;
    const ms = parseInt(root.dataset.interval, 10) || 0;
    const go = (n) => {
      i = (n + slides.length) % slides.length;
      slides.forEach((s, k) => {
        s.classList.toggle('is-on', k === i);
        s.setAttribute('aria-hidden', k === i ? 'false' : 'true');
        s.inert = k !== i;
      });
      dots.forEach((d, k) => (k === i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
    };
    const stop = () => { clearInterval(timer); root.classList.remove('is-run'); };
    const play = () => {
      stop();
      if (ms > 0 && !reduceMotion) { void root.offsetWidth; root.classList.add('is-run'); timer = setInterval(() => go(i + 1), ms); }
    };
    go(0);
    dots.forEach((d) => d.addEventListener('click', () => { go(+d.dataset.sfyHeroDot); play(); }));
    $('[data-sfy-hero-prev]', root)?.addEventListener('click', () => { go(i - 1); play(); });
    $('[data-sfy-hero-next]', root)?.addEventListener('click', () => { go(i + 1); play(); });
    root.addEventListener('mouseenter', stop);
    root.addEventListener('mouseleave', play);
    root.addEventListener('focusin', stop);
    root.addEventListener('focusout', play);
    let x0 = null;
    root.addEventListener('touchstart', (e) => (x0 = e.touches[0].clientX), { passive: true });
    root.addEventListener('touchend', (e) => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0;
      if (Math.abs(dx) > 40) { go(i + (dx < 0 ? 1 : -1)); play(); }
      x0 = null;
    });
    document.addEventListener('shopify:block:select', (e) => {
      const k = slides.indexOf(e.target);
      if (k > -1) { stop(); go(k); }
    });
    play();
  }

  /* ---------- Wunschliste & Zuletzt angesehen ---------- */
  const WISH = 'sfy:wishlist';
  const RECENT = 'sfy:recent';
  const tile = (p) => `
    <li class="sfy-tile">
      <a href="${esc(p.url)}">
        <span class="sfy-tile__img">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" width="600" height="600">` : ''}</span>
        ${p.vendor ? `<small>${esc(p.vendor)}</small>` : ''}
        <strong>${esc(p.title)}</strong>
        <span class="sfy-tile__price">${esc(p.price)}</span>
      </a>
      <button type="button" class="sfy-wish" data-sfy-wish data-handle="${esc(p.handle)}" data-title="${esc(p.title)}" data-url="${esc(p.url)}"
        data-vendor="${esc(p.vendor)}" data-img="${esc(p.img)}" data-price="${esc(p.price)}" aria-pressed="false">
        <svg class="sfy-ic" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M12 20s-7.5-4.6-9.2-9.3C1.6 7.3 3.8 4 7.2 4c2 0 3.6 1.1 4.8 2.8C13.2 5.1 14.8 4 16.8 4c3.4 0 5.6 3.3 4.4 6.7C19.5 15.4 12 20 12 20z"/></svg>
      </button>
    </li>`;

  function syncWish() {
    const list = store.get(WISH, []);
    const set = new Set(list.map((p) => p.handle));
    $$('[data-sfy-wish]').forEach((b) => {
      const on = set.has(b.dataset.handle);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      const label = on ? b.dataset.labelRemove : b.dataset.labelAdd;
      if (label) b.setAttribute('aria-label', label);
      else if (!b.hasAttribute('aria-label') || b.closest('.sfy-tile')) b.setAttribute('aria-label', b.dataset.title || '♥');
    });
    const n = list.length ? String(list.length) : '';
    $$('[data-sfy-wish-count]').forEach((c) => { if (c.textContent !== n) c.textContent = n; });
  }

  function renderWishPage() {
    const page = $('[data-sfy-wishlist-page]');
    if (!page) return;
    const list = store.get(WISH, []);
    $('[data-sfy-wishlist-list]', page).innerHTML = list.map(tile).join('');
    $('[data-sfy-wishlist-empty]', page).hidden = list.length > 0;
  }

  function toggleWish(btn) {
    const d = btn.dataset;
    let list = store.get(WISH, []);
    const idx = list.findIndex((p) => p.handle === d.handle);
    if (idx > -1) {
      list.splice(idx, 1);
      toast(T.wishRemoved);
    } else {
      list.unshift({ handle: d.handle, title: d.title, url: d.url, vendor: d.vendor, img: d.img, price: d.price });
      list = list.slice(0, 60);
      toast(T.wishAdded);
    }
    store.set(WISH, list);
    syncWish();
    if (btn.closest('[data-sfy-wishlist-page]')) renderWishPage();
  }

  function initRecent() {
    const snap = $('#SfyProductSnap');
    let list = store.get(RECENT, []);
    let current = null;
    if (snap) {
      try {
        current = JSON.parse(snap.textContent);
        list = [current, ...list.filter((p) => p.handle !== current.handle)].slice(0, 13);
        store.set(RECENT, list);
      } catch (e) { /* ignorieren */ }
    }
    $$('[data-sfy-recent]').forEach((sec) => {
      const limit = parseInt(sec.dataset.limit, 10) || 6;
      const items = list.filter((p) => !current || p.handle !== current.handle).slice(0, limit);
      if (!items.length) return;
      $('[data-sfy-recent-list]', sec).innerHTML = items.map(tile).join('');
      sec.hidden = false;
    });
  }

  /* ---------- Schläger-Berater ---------- */
  function initQuiz(dlg) {
    if (dlg.dataset.ready) return;
    dlg.dataset.ready = '1';
    const steps = $$('.sfy-quiz__step', dlg);
    const title = $('[data-sfy-quiz-title]', dlg);
    const count = $('[data-sfy-quiz-count]', dlg);
    const prog = $('.sfy-quiz__prog i', dlg);
    const back = $('[data-sfy-quiz-back]', dlg);
    let targets = {};
    try { targets = JSON.parse(dlg.dataset.targets); } catch (e) { /* leer */ }
    const ans = {};
    let cur = 0;
    const show = (n) => {
      cur = n;
      steps.forEach((s, k) => (s.hidden = k !== n));
      title.textContent = steps[n].dataset.title;
      count.textContent = (count.dataset.template || '').replace('[n]', n + 1);
      prog.style.width = ((n + 1) / steps.length) * 100 + '%';
      back.hidden = n === 0;
      $$('.sfy-quiz__opt', steps[n]).forEach((o) => o.classList.toggle('is-on', ans[steps[n].dataset.step] === o.dataset.value));
      requestAnimationFrame(() => $('.sfy-quiz__opt', steps[n])?.focus());
    };
    const finish = () => {
      const base = targets[ans.sport] || R.cart_url.replace(/cart$/, 'collections/all');
      const u = new URL(base, location.origin);
      u.searchParams.set('sort_by', 'best-selling');
      const [min, max] = (ans.budget || '').split('-');
      if (min) u.searchParams.set('filter.v.price.gte', min);
      if (max) u.searchParams.set('filter.v.price.lte', max);
      if (dlg.dataset.levelFilter === 'true') {
        const vals = (dlg.dataset.levelValues || '').split(',').map((v) => v.trim());
        const map = { beginner: vals[0], intermediate: vals[1], advanced: vals[2] };
        if (map[ans.level]) u.searchParams.append('filter.p.m.custom.level', map[ans.level]);
      }
      u.searchParams.set('adv', `${ans.level}.${ans.style}`);
      location.href = u.pathname + u.search;
    };
    dlg.addEventListener('click', (e) => {
      const opt = e.target.closest('.sfy-quiz__opt');
      if (opt) {
        ans[steps[cur].dataset.step] = opt.dataset.value;
        if (cur < steps.length - 1) show(cur + 1);
        else finish();
        return;
      }
      if (e.target === dlg) dlg.close(); // Klick auf den Hintergrund
    });
    back.addEventListener('click', () => cur > 0 && show(cur - 1));
    dlg.sfyOpen = () => { show(0); dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', ''); };
  }

  function initAdvisorNote() {
    const note = $('[data-sfy-adv-note]');
    const adv = new URLSearchParams(location.search).get('adv');
    if (!note || !adv) return;
    const [level, style] = adv.split('.');
    const p = $('p', note);
    const lab = (k) => (k && p.dataset[k]) || '';
    if (!lab(level) && !lab(style)) return;
    p.textContent = (p.dataset.template || '').replace('[level]', lab(level)).replace('[style]', lab(style));
    note.hidden = false;
  }

  /* ---------- Karte erst nach Klick (DSGVO) ---------- */
  function loadIframe(box, title) {
    const src = box.dataset.src;
    if (!src || $('iframe', box)) return;
    const f = document.createElement('iframe');
    f.src = src;
    f.title = title || '';
    f.loading = 'lazy';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    box.appendChild(f);
    $$('button, small, .sfy-loc__ph', box).forEach((el) => el.remove());
  }

  /* ---------- Sticky „In den Warenkorb“ ---------- */
  function initSticky() {
    const bar = $('[data-sfy-sticky-atc]');
    const realBtn = $('product-info product-form [name="add"], .product product-form [name="add"]');
    if (!bar || !realBtn) return;
    bar.hidden = false;
    const btn = $('[data-sfy-sticky-btn]', bar);
    const price = $('[data-sfy-sticky-price]', bar);
    let visible = false, footerVisible = false;
    const setState = () => {
      const on = visible && !footerVisible;
      bar.classList.toggle('is-on', on);
      bar.inert = !on;
      document.body.classList.toggle('sfy-sticky-on', on);
      document.body.style.setProperty('--sfy-sticky-h', on && window.innerWidth < 990 ? bar.offsetHeight + 'px' : '0px');
    };
    new IntersectionObserver(([e]) => {
      visible = !e.isIntersecting && e.boundingClientRect.top < 0;
      setState();
    }).observe(realBtn);
    const footer = $('.footer');
    if (footer) new IntersectionObserver(([e]) => { footerVisible = e.isIntersecting; setState(); }).observe(footer);
    const mirror = () => {
      const b = $('product-info product-form [name="add"], .product product-form [name="add"]');
      if (!b) return;
      btn.disabled = b.disabled || b.getAttribute('aria-disabled') === 'true';
      const label = $('span', b)?.textContent.trim();
      if (label) btn.textContent = label;
      const box = $('.product__info-container [id^="price-"] .price');
      if (box && price) {
        const el = box.classList.contains('price--on-sale') ? $('.price__sale .price-item--sale', box) : $('.price__regular .price-item--regular', box);
        if (el && el.textContent.trim()) price.textContent = el.textContent.trim();
      }
    };
    btn.addEventListener('click', () => {
      const b = $('product-info product-form [name="add"], .product product-form [name="add"]');
      if (b && !b.disabled) b.click();
    });
    if (hasPubSub()) {
      subscribe(PUB_SUB_EVENTS.variantChange, () => setTimeout(mirror, 50));
    }
    mirror();
  }

  /* ---------- Warenkorb: Rabattcode, Cross-Selling, Zähler ---------- */
  const drawer = () => $('cart-drawer');
  const onCartPage = () => !!$('cart-items:not(cart-drawer-items)') && !drawer()?.classList.contains('active');

  function rerender(state) {
    const d = drawer();
    if (d && state.sections && state.sections['cart-drawer'] && !onCartPage()) {
      d.renderContents(state);
      document.dispatchEvent(new CustomEvent('sfy:cart-rendered'));
    } else {
      location.reload();
    }
  }

  function updateCount() {
    json(R.cart_url + '.js').then((c) => {
      const n = c.item_count > 0 ? String(c.item_count) : '';
      $$('[data-sfy-cart-count]').forEach((el) => { if (el.textContent !== n) { el.textContent = n; bump(el); } });
    }).catch(() => {});
  }

  async function setDiscounts(codes, form) {
    const msg = form?.closest('.sfy-code')?.querySelector('.sfy-code__msg');
    try {
      const res = await json(R.cart_update_url + '.js', {
        discount: codes.join(','),
        sections: 'cart-drawer,cart-icon-bubble',
        sections_url: location.pathname,
      });
      const added = codes[codes.length - 1];
      const hit = (res.discount_codes || []).find((d) => d.code.toLowerCase() === String(added || '').toLowerCase());
      if (form && hit && !hit.applicable && msg) {
        msg.textContent = msg.dataset.error;
        msg.hidden = false;
      }
      rerender(res);
    } catch (e) {
      if (msg) { msg.textContent = msg.dataset.error || T.error; msg.hidden = false; }
    }
  }

  const currentCodes = () => json(R.cart_url + '.js').then((c) => (c.discount_codes || []).map((d) => d.code)).catch(() => []);

  /* ---------- Klick-Delegation (funktioniert auch nach AJAX-Neuaufbau) ---------- */
  document.addEventListener('click', async (e) => {
    const t = e.target;
    const wish = t.closest('[data-sfy-wish]');
    if (wish) { e.preventDefault(); toggleWish(wish); return; }

    const qo = t.closest('[data-sfy-quiz-open]');
    if (qo) {
      const dlg = document.getElementById(qo.dataset.sfyQuizOpen);
      if (dlg) { initQuiz(dlg); dlg.sfyOpen(); }
      return;
    }

    const map = t.closest('[data-sfy-map-load]');
    if (map) { loadIframe(map.closest('[data-sfy-map]'), 'Google Maps'); return; }

    const rm = t.closest('[data-sfy-discount-remove]');
    if (rm) {
      rm.disabled = true;
      const codes = (await currentCodes()).filter((c) => c.toLowerCase() !== rm.dataset.sfyDiscountRemove.toLowerCase());
      setDiscounts(codes);
      return;
    }

    const add = t.closest('[data-sfy-add]');
    if (add) {
      add.setAttribute('aria-busy', 'true');
      try {
        const res = await json(R.cart_add_url + '.js', {
          items: [{ id: +add.dataset.sfyAdd, quantity: 1 }],
          sections: 'cart-drawer,cart-icon-bubble',
          sections_url: location.pathname,
        });
        toast(T.added);
        if (typeof publish === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') publish(PUB_SUB_EVENTS.cartUpdate, { source: 'sfy-xsell', cartData: res });
        rerender(res);
      } catch (err) {
        toast(err?.description || err?.message || T.error);
        add.removeAttribute('aria-busy');
      }
      return;
    }

    /* Bottom-Navigation */
    if (t.closest('[data-sfy-open-menu]')) {
      const s = $('header-drawer details > summary');
      if (s) {
        $('sticky-header')?.reveal?.();
        if (!s.parentElement.hasAttribute('open')) s.click();
      } else location.href = R.cart_url.replace(/cart$/, 'collections');
      return;
    }
    if (t.closest('[data-sfy-open-search]')) {
      const s = $$('details-modal.header__search summary').find((el) => el.offsetParent !== null) || $('details-modal.header__search summary');
      if (s) s.click();
      else location.href = R.cart_url.replace(/cart$/, 'search');
      return;
    }
    const oc = t.closest('[data-sfy-open-cart]');
    if (oc && drawer() && !$('cart-items:not(cart-drawer-items)')) {
      e.preventDefault();
      drawer().open(oc);
    }
  });

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('[data-sfy-discount]');
    if (!form) return;
    e.preventDefault();
    const code = form.code.value.trim();
    if (!code) return;
    form.querySelector('button')?.setAttribute('aria-busy', 'true');
    const codes = (await currentCodes()).filter((c) => c.toLowerCase() !== code.toLowerCase());
    setDiscounts([...codes, code], form);
  });

  /* ---------- Formulare ---------- */
  function initForms() {
    const q = new URLSearchParams(location.search);
    if (q.has('contact_posted') || (location.hash && location.hash.startsWith('#Sfy'))) {
      $$('[data-sfy-open-on-post]').forEach((d) => {
        d.open = true;
        d.scrollIntoView({ block: 'center' });
      });
    }
    const product = q.get('product');
    if (product) $$('[data-sfy-prefill="product"]').forEach((el) => (el.value = product.slice(0, 200)));
  }

  /* ---------- Effekte: Einblenden beim Scrollen ---------- */
  const FX_SEL = [
    '.sfy-sec__head', '.sfy-sport', '.sfy-trust__item', '.sfy-advisor__copy', '.sfy-advisor__steps > *',
    '.sfy-b2b__copy', '.sfy-b2b__item', '.sfy-b2b__img', '.sfy-brands__viewport', '.sfy-insta > li',
    '.sfy-loc__card', '.sfy-loc__map', '.sfy-nl__copy', '.sfy-nl form', '.sfy-tiles > *', '.sfy-chips', '.sfy-empty',
    '.sfy-fc-head', '.sfy-spp__card', '.sfy-courts__k', '.sfy-courts h2', '.sfy-courts__lead', '.sfy-courts__list li',
    '.sfy-courts__cta', '.sfy-courts__im', '.sfy-rev__head', '.sfy-rev', '.sfy-rev__btns',
  ].join(',');
  /* Varianten: von links, Bild-Enthüllung, Zoom */
  const FX_VAR = [['.sfy-courts__list li', 'sfy-rv--l'], ['.sfy-courts__im', 'sfy-rv--img'], ['.sfy-spp__card, .sfy-rev', 'sfy-rv--zoom']];
  const fxOn = () => document.documentElement.hasAttribute('data-sfy-fx') && !reduceMotion && !window.Shopify?.designMode && 'IntersectionObserver' in window;
  let fxIO;
  function initFx(root = document) {
    if (!fxOn()) return;
    document.documentElement.classList.add('sfy-fx');
    fxIO ||= new IntersectionObserver((entries) => entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      el.classList.add('is-in');
      fxIO.unobserve(el);
      /* danach Klassen entfernen, damit eigene Hover-Übergänge wieder greifen */
      setTimeout(() => el.classList.remove('sfy-rv', 'is-in', 'sfy-rv--l', 'sfy-rv--img', 'sfy-rv--zoom'), 1100 + (parseInt(el.style.getPropertyValue('--fx-d'), 10) || 0));
    }), { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });
    $$(FX_SEL, root).forEach((el) => {
      if (el.dataset.fx) return;
      el.dataset.fx = '1';
      const sib = el.parentElement ? Array.from(el.parentElement.children).filter((c) => c.matches(FX_SEL)) : [];
      el.style.setProperty('--fx-d', `${Math.min(sib.indexOf(el), 6) * 70}ms`);
      el.classList.add('sfy-rv');
      FX_VAR.forEach(([s, c]) => { if (el.matches(s)) el.classList.add(c); });
      fxIO.observe(el);
    });
    initScrollFx();
  }
  /* Scroll-Fortschritt, Parallax und Hero-Ausblenden – ein rAF pro Frame */
  let scrollFxDone = false;
  function initScrollFx() {
    if (scrollFxDone) return;
    scrollFxDone = true;
    const bar = document.createElement('div');
    bar.className = 'sfy-progress';
    bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    const root = document.documentElement;
    /* Parallax nur auf großen Bildschirmen – auf Handys kostet es mehr, als es bringt */
    const wide = window.matchMedia('(min-width: 990px)');
    /* Nur Parallax-Elemente beobachten, die gerade (fast) sichtbar sind */
    const near = new Set();
    const pxIO = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => entries.forEach((e) => {
      e.isIntersecting ? near.add(e.target) : near.delete(e.target);
    }), { rootMargin: '100px 0px' }) : null;
    const watchParallax = () => { if (pxIO) $$('.sfy-courts__im, .sfy-spp__card').forEach((el) => { if (!el.dataset.px) { el.dataset.px = '1'; pxIO.observe(el); } }); };
    watchParallax();
    document.addEventListener('shopify:section:load', watchParallax);
    let ticking = false, lastSp = '', lastHp = '';
    const update = () => {
      ticking = false;
      /* 1) Erst alles messen … */
      const y = window.scrollY;
      const vh = window.innerHeight;
      const max = root.scrollHeight - vh;
      const sp = max > 0 ? Math.min(1, y / max).toFixed(3) : '0';
      const hero = document.querySelector('.sfy-hero');
      const hp = hero ? Math.min(1, Math.max(0, y / (hero.offsetHeight || 1))).toFixed(3) : '';
      const moves = wide.matches ? Array.from(near, (el) => {
        const r = el.getBoundingClientRect();
        return [el, `${(((r.top + r.height / 2 - vh / 2) / vh) * -28).toFixed(1)}px`];
      }) : [];
      /* 2) … dann schreiben – und nur dort, wo es wirkt (nicht auf <html>, sonst rechnet der Browser die ganze Seite neu) */
      if (sp !== lastSp) { bar.style.setProperty('--sfy-sp', sp); lastSp = sp; }
      if (hero && hp !== lastHp) { hero.style.setProperty('--sfy-hp', hp); lastHp = hp; }
      moves.forEach(([el, v]) => el.style.setProperty('--sfy-py', v));
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    update();
  }
  /* Kleiner „Hüpfer“ am Warenkorb-Zähler, wenn sich die Anzahl ändert */
  function bump(el) {
    if (!fxOn()) return;
    el.classList.remove('sfy-bump'); void el.offsetWidth; el.classList.add('sfy-bump');
  }

  /* ---------- Start ---------- */
  function init() {
    $$('[data-sfy-hero]').forEach(initHero);
    syncWish();
    renderWishPage();
    initRecent();
    initAdvisorNote();
    initSticky();
    initForms();
    initFx();
    if (hasPubSub()) subscribe(PUB_SUB_EVENTS.cartUpdate, updateCount);
    /* Herz-Status nach AJAX-Neuaufbau (Filter, Schnellansicht, Warenkorb) aktualisieren */
    let raf;
    new MutationObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(syncWish); })
      .observe(document.body, { childList: true, subtree: true });
    window.addEventListener('storage', (e) => { if (e.key === WISH) { syncWish(); renderWishPage(); } });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  /* Theme-Editor: Sektionen neu initialisieren */
  document.addEventListener('shopify:section:load', (e) => {
    $$('[data-sfy-hero]', e.target).forEach(initHero);
    syncWish();
    initRecent();
    initFx(e.target);
  });
})();
