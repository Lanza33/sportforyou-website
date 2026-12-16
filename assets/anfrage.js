/* SportForYou – Anfrageliste statt Warenkorb, Formulare, Suche, Marken-Filter (ohne Shopify) */
(function () {
  'use strict';
  var KEY = 'sfy_req';
  var CFG = window.SFY_CFG || {};
  var T = CFG.t || {};
  var P = CFG.prefix || '';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var fmt = function (v) {
    var n = v.toLocaleString(CFG.lang === 'en' ? 'en-GB' : 'de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return CFG.lang === 'en' ? '€' + n : n + ' €';
  };
  var escH = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  /* ---------- Produktindex ---------- */
  var IDX = null;
  function index() {
    if (!IDX) IDX = fetch('/assets/produkte-' + (CFG.lang || 'de') + '.json').then(function (r) { return r.json(); }).then(function (a) {
      var by = {}, byVar = {};
      a.forEach(function (p) { by[p.h] = p; p.var.forEach(function (v) { byVar[v[0]] = p; }); });
      return { list: a, by: by, byVar: byVar };
    });
    return IDX;
  }

  /* ---------- Speicher ---------- */
  function load() { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { return []; } }
  function save(a) { try { localStorage.setItem(KEY, JSON.stringify(a)); } catch (e) {} count(); }
  function add(h, vid, q) {
    var a = load(), k = a.find(function (x) { return x.h === h && String(x.v) === String(vid); });
    if (k) k.q = Math.min(999, k.q + q); else a.push({ h: h, v: vid, q: q });
    save(a);
  }
  function count() {
    var n = load().reduce(function (s, x) { return s + x.q; }, 0);
    $$('[data-sfy-req-count]').forEach(function (el) { el.textContent = n ? String(n) : ''; });
  }

  /* ---------- Toast ---------- */
  function toast(msg, link) {
    var t = $('.sfy-req-toast');
    if (!t) { t = document.createElement('div'); t.className = 'sfy-req-toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.innerHTML = escH(msg) + (link ? ' <a href="' + P + '/anfrage/">' + escH(T.toList) + ' →</a>' : '');
    t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(function () { t.classList.remove('on'); }, 4000);
  }

  /* ---------- Klicks ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-sfy-req-add]');
    if (b) {
      e.preventDefault();
      var h = b.getAttribute('data-sfy-req-add');
      var box = b.closest('[data-sfy-product]');
      var sel = box && $('[data-sfy-req-variant]', box);
      var vin = box && $('input.product-variant-id', box);
      var qi = box && $('[data-sfy-req-qty], .quantity__input', box);
      var q = Math.max(1, parseInt(qi ? qi.value : 1, 10) || 1);
      index().then(function (ix) {
        var p = ix.by[h]; if (!p) return;
        var vid = (sel && sel.value) || (vin && vin.value) || b.getAttribute('data-v') || p.var[0][0];
        if (!p.var.some(function (v) { return String(v[0]) === String(vid); })) vid = p.var[0][0];
        add(h, vid, q);
        toast(T.added, true);
      });
      return;
    }
    var qb = e.target.closest('[data-sfy-qty]');
    if (qb) {
      var inp = $('input', qb.parentNode);
      inp.value = Math.max(1, Math.min(999, (parseInt(inp.value, 10) || 1) + parseInt(qb.getAttribute('data-sfy-qty'), 10)));
      return;
    }
    var th = e.target.closest('[data-sfy-thumb]');
    if (th) {
      var main = $('[data-sfy-main]'); if (main) main.src = th.getAttribute('data-sfy-thumb');
      $$('[data-sfy-thumb]').forEach(function (x) { x.classList.toggle('is-on', x === th); });
    }
  });

  /* Variante → Preis */
  document.addEventListener('change', function (e) {
    var s = e.target.closest('[data-sfy-req-variant]');
    if (!s) return;
    var o = s.options[s.selectedIndex], pr = $('[data-sfy-price]');
    if (pr && o.getAttribute('data-price')) pr.textContent = o.getAttribute('data-price');
  });

  /* Original-Varianten-Auswahl des Shops (variant-selects) ohne Server */
  function onVariant(vs) {
    var box = vs.closest('[data-sfy-product]'); if (!box) return;
    var vals = $$('select', vs).map(function (x) { return x.value; })
      .concat($$('input[type=radio]:checked', vs).map(function (x) { return x.value; }));
    index().then(function (ix) {
      var p = ix.by[box.getAttribute('data-sfy-product')]; if (!p) return;
      var v = p.var.find(function (y) { return y[1] === vals.join(' / '); }) ||
        p.var.find(function (y) { var t = y[1].split(' / '); return vals.every(function (x) { return t.indexOf(x) >= 0; }); });
      if (!v) return;
      $$('input.product-variant-id, input[name=id]', box).forEach(function (i) { i.value = v[0]; });
      if (v[3] != null) $$('.price .price-item--regular, .price .price-item--sale', box).forEach(function (el) { el.textContent = fmt(v[3]); });
      try { var u = new URL(location.href); u.searchParams.set('variant', v[0]); history.replaceState(null, '', u); } catch (e) {}
    });
  }
  document.addEventListener('change', function (e) {
    var vs = e.target.closest('variant-selects'); if (vs) onVariant(vs);
  });

  /* ---------- Kollektionen: Filter (Marke, Preis), Sortierung, 12 pro Seite – wie im Shop, nur im Browser ---------- */
  var PER = 12;
  function num(x) { x = String(x || '').replace(/[^\d,.]/g, ''); if (!x) return null; x = x.replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.'); var n = parseFloat(x); return isNaN(n) ? null : n; }
  function initColl() {
    var grid = $('[data-sfy-coll]'); if (!grid) return;
    var items = $$(':scope > li', grid), orig = items.slice();
    var forms = $$('#FacetFiltersForm, #FacetFiltersFormMobile, #FacetSortForm');
    var st = (function () {
      var q = new URLSearchParams(location.search);
      return { v: q.getAll('filter.p.vendor'), gte: q.get('filter.v.price.gte') || '', lte: q.get('filter.v.price.lte') || '',
        sort: q.get('sort_by') || 'price-descending', page: Math.max(1, parseInt(q.get('page'), 10) || 1) };
    })();
    var pager = document.createElement('div'); pager.className = 'sfy-pager';
    grid.parentNode.appendChild(pager);
    var countTpl = ($('#ProductCountDesktop') || {}).textContent || '';
    function sync() {
      $$('input[name="filter.p.vendor"]').forEach(function (c) { c.checked = st.v.indexOf(c.value) >= 0; });
      $$('input[name="filter.v.price.gte"]').forEach(function (c) { c.value = st.gte; });
      $$('input[name="filter.v.price.lte"]').forEach(function (c) { c.value = st.lte; });
      $$('select[name="sort_by"]').forEach(function (c) { c.value = st.sort; });
      $$('.facets__summary .facets__selected').forEach(function (el) { el.textContent = ' (' + st.v.length + ')'; el.classList.toggle('hidden', !st.v.length); });
    }
    function apply(push) {
      index().then(function (ix) {
        var lo = num(st.gte), hi = num(st.lte);
        var list = orig.filter(function (li) {
          var p = ix.by[li.getAttribute('data-h')]; if (!p) return !st.v.length && lo == null && hi == null;
          if (st.v.length && st.v.indexOf(p.v) < 0) return false;
          if (lo != null && (p.pm == null || p.pm < lo)) return false;
          if (hi != null && (p.p == null || p.p > hi)) return false;
          return true;
        });
        var key = function (li) { return ix.by[li.getAttribute('data-h')] || {}; };
        var s = st.sort;
        if (s === 'price-descending') { /* Reihenfolge wie im Live-Shop belassen (dort schon teuer → billig) */ }
        else if (s === 'price-ascending') list.sort(function (a, b) { return (key(a).p == null ? 1e9 : key(a).p) - (key(b).p == null ? 1e9 : key(b).p); });
        else if (s === 'title-ascending' || s === 'title-descending') {
          list.sort(function (a, b) { return String(key(a).t).localeCompare(String(key(b).t)); });
          if (s === 'title-descending') list.reverse();
        }
        var pages = Math.max(1, Math.ceil(list.length / PER));
        if (st.page > pages) st.page = pages;
        var show = list.slice((st.page - 1) * PER, st.page * PER);
        orig.forEach(function (li) { li.hidden = true; });
        show.forEach(function (li, i) { li.hidden = false; li.style.setProperty('--animation-order', i + 1); grid.appendChild(li); });
        var n = list.length, txt = countTpl.replace(/\d+/, n);
        ['#ProductCountDesktop', '#ProductCount'].forEach(function (id) { var el = $(id); if (el) el.textContent = txt; });
        $$('.mobile-facets__count').forEach(function (el) { el.textContent = txt; });
        pager.innerHTML = pages < 2 ? '' : pagerHtml(st.page, pages);
        sync();
        var q = new URLSearchParams();
        st.v.forEach(function (v) { q.append('filter.p.vendor', v); });
        if (st.gte) q.set('filter.v.price.gte', st.gte);
        if (st.lte) q.set('filter.v.price.lte', st.lte);
        if (st.sort !== 'price-descending') q.set('sort_by', st.sort);
        if (st.page > 1) q.set('page', st.page);
        var url = location.pathname + (q.toString() ? '?' + q : '');
        if (push === true) history.pushState(null, '', url); else history.replaceState(null, '', url);
      });
    }
    function pagerHtml(cur, pages) {
      var arrow = '<svg aria-hidden="true" focusable="false" class="icon icon-caret" viewBox="0 0 10 6"><path fill="currentColor" fill-rule="evenodd" d="M9.354.646a.5.5 0 0 0-.708 0L5 4.293 1.354.646a.5.5 0 0 0-.708.708l4 4a.5.5 0 0 0 .708 0l4-4a.5.5 0 0 0 0-.708" clip-rule="evenodd"/></svg>';
      var li = [];
      if (cur > 1) li.push('<li><a href="#" data-pg="' + (cur - 1) + '" class="pagination__item pagination__item--next pagination__item-arrow link motion-reduce" aria-label="&lsaquo;"><span class="svg-wrapper">' + arrow + '</span></a></li>');
      for (var i = 1; i <= pages; i++) {
        if (pages > 7 && i !== 1 && i !== pages && Math.abs(i - cur) > 1) { if (li[li.length - 1] !== '…') li.push('…'); continue; }
        li.push(i === cur ? '<li><span class="pagination__item pagination__item--current" aria-current="page">' + i + '</span></li>'
          : '<li><a href="#" data-pg="' + i + '" class="pagination__item link">' + i + '</a></li>');
      }
      if (cur < pages) li.push('<li><a href="#" data-pg="' + (cur + 1) + '" class="pagination__item pagination__item--prev pagination__item-arrow link motion-reduce" aria-label="&rsaquo;"><span class="svg-wrapper">' + arrow + '</span></a></li>');
      return '<div class="pagination-wrapper"><nav class="pagination" role="navigation"><ul class="pagination__list list-unstyled" role="list">' +
        li.map(function (x) { return x === '…' ? '<li><span class="pagination__item">…</span></li>' : x; }).join('') + '</ul></nav></div>';
    }
    pager.addEventListener('click', function (e) {
      var a = e.target.closest('[data-pg]'); if (!a) return;
      e.preventDefault(); st.page = +a.getAttribute('data-pg'); apply(true);
      var top = $('#ProductGridContainer') || grid; window.scrollTo({ top: top.getBoundingClientRect().top + window.scrollY - 120, behavior: 'smooth' });
    });
    forms.forEach(function (f) {
      f.addEventListener('submit', function (e) { e.preventDefault(); });
      f.addEventListener('change', function (e) {
        var t = e.target;
        if (t.name === 'filter.p.vendor') {
          st.v = st.v.filter(function (x) { return x !== t.value; }); if (t.checked) st.v.push(t.value);
        } else if (t.name === 'filter.v.price.gte') st.gte = t.value;
        else if (t.name === 'filter.v.price.lte') st.lte = t.value;
        else if (t.name === 'sort_by') st.sort = t.value;
        else return;
        st.page = 1; apply(true);
      });
    });
    window.addEventListener('popstate', function () { location.reload(); });
    apply();
  }

  /* Platz-Berater: Positionen in die Anfrageliste übernehmen */
  window.sfyReqCartAdd = function (opts) {
    return index().then(function (ix) {
      var items = JSON.parse(opts.body).items || [];
      items.forEach(function (it) { var p = ix.byVar[it.id]; if (p) add(p.h, it.id, it.quantity); });
      return { ok: true };
    });
  };

  /* ---------- Anfrageliste ---------- */
  var RL = {
    de: { n: function (a, q) { return a + (a === 1 ? ' Artikel' : ' Artikel') + ' · ' + q + ' Stück'; }, each: 'je Stück', more: 'Weitere Produkte hinzufügen', clear: 'Liste leeren', undo: 'Rückgängig', removed: 'Artikel entfernt.', variant: 'Ausführung' },
    it: { n: function (a, q) { return a + (a === 1 ? ' articolo' : ' articoli') + ' · ' + q + (q === 1 ? ' pezzo' : ' pezzi'); }, each: 'cad.', more: 'Aggiungi altri prodotti', clear: 'Svuota la lista', undo: 'Annulla', removed: 'Articolo rimosso.', variant: 'Variante' },
    en: { n: function (a, q) { return a + (a === 1 ? ' item' : ' items') + ' · ' + q + (q === 1 ? ' piece' : ' pieces'); }, each: 'each', more: 'Add more products', clear: 'Clear list', undo: 'Undo', removed: 'Item removed.', variant: 'Option' }
  }[CFG.lang || 'de'];
  var ICO_X = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var ICO_PLUS = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  var lastRemoved = null;

  function lineOf(ix, x) {
    var p = ix.by[x.h], v = p.var.find(function (y) { return String(y[0]) === String(x.v); }) || p.var[0];
    return { p: p, v: v, price: v[3] };
  }
  function itemHTML(ix, x, i) {
    var L = lineOf(ix, x), p = L.p, v = L.v, url = P + '/products/' + p.h;
    return '<div class="sfy-req__it" data-row="' + i + '">' +
      '<a class="sfy-req__img" href="' + url + '"><img src="' + p.i + '" alt="' + escH(p.t) + '" loading="lazy"></a>' +
      '<div class="sfy-req__txt"><small>' + escH(p.v) + '</small><a class="sfy-req__ttl" href="' + url + '">' + escH(p.t) + '</a>' +
      '<div class="sfy-req__meta">' + (p.var.length > 1 ? '<span class="sfy-req__var">' + escH(v[1]) + '</span>' : '') +
      (v[2] ? '<span>' + T.sku + ' ' + escH(v[2]) + '</span>' : '') + '</div></div>' +
      '<div class="sfy-req__r"><div class="sfy-qty"><button type="button" data-i="' + i + '" data-d="-1" aria-label="' + T.less + '">−</button>' +
      '<input type="number" min="1" max="999" value="' + x.q + '" data-i="' + i + '" aria-label="' + T.qty + '">' +
      '<button type="button" data-i="' + i + '" data-d="1" aria-label="' + T.more + '">+</button></div>' +
      '<div class="sfy-req__prw"><span class="sfy-req__pr" data-pr="' + i + '"></span><span class="sfy-req__each" data-each="' + i + '"></span></div></div>' +
      '<button type="button" class="sfy-req__rm" data-rm="' + i + '" aria-label="' + T.remove + '" title="' + T.remove + '">' + ICO_X + '</button></div>';
  }
  /* Preise, Summen und Zähler aktualisieren, ohne die Liste neu zu zeichnen */
  function refreshSums(root) {
    var ix = root._ix, a = load().filter(function (x) { return ix.by[x.h]; });
    var total = 0, priced = true, pcs = 0;
    a.forEach(function (x, i) {
      var L = lineOf(ix, x); pcs += x.q;
      if (L.price) total += L.price * x.q; else priced = false;
      var pr = $('[data-pr="' + i + '"]', root), ea = $('[data-each="' + i + '"]', root), inp = $('input[data-i="' + i + '"]', root);
      if (pr) pr.textContent = L.price ? fmt(L.price * x.q) : T.poa;
      if (ea) { ea.textContent = L.price && x.q > 1 ? fmt(L.price) + ' ' + RL.each : ''; }
      if (inp && document.activeElement !== inp) inp.value = x.q;
    });
    var c = $('[data-sfy-req-n]'); if (c) { c.textContent = a.length ? RL.n(a.length, pcs) : ''; c.hidden = !a.length; }
    $('[data-sfy-req-sum]').hidden = !a.length || !total;
    $('[data-sfy-req-total]').textContent = (priced ? '' : T.from) + fmt(total);
    root._items = a;
  }
  function renderList() {
    var root = $('[data-sfy-req-list]'); if (!root) return;
    index().then(function (ix) {
      var a = load().filter(function (x) { return ix.by[x.h]; });
      var box = root.closest('.sfy-req__list'), n = a.length;
      if (box) {
        box.classList.toggle('is-empty', !n);
        box.classList.toggle('is-one', n === 1);
        box.classList.toggle('is-few', n >= 2 && n <= 3);
        box.classList.toggle('is-many', n >= 4);
      }
      root.innerHTML = a.map(function (x, i) { return itemHTML(ix, x, i); }).join('') +
        (lastRemoved ? '<div class="sfy-req__undo" role="status"><span>' + RL.removed + '</span><button type="button" data-undo>' + RL.undo + '</button></div>' : '') +
        (n ? '<div class="sfy-req__tools"><a class="sfy-req__addmore" href="' + P + '/collections/platzausstattung/">' + ICO_PLUS + '<span>' + RL.more + '</span></a>' +
          (n >= 4 ? '<button type="button" class="sfy-req__clear" data-clear>' + RL.clear + '</button>' : '') + '</div>' : '');
      $('[data-sfy-req-empty]').hidden = n > 0;
      root._ix = ix;
      refreshSums(root);
    });
  }
  function removeRow(root, i) {
    var a = load(), row = $('[data-row="' + i + '"]', root);
    lastRemoved = { x: a[i], i: i };
    a.splice(i, 1); save(a);
    if (row && window.matchMedia && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      row.style.height = row.offsetHeight + 'px'; row.offsetHeight; row.classList.add('is-out');
      setTimeout(renderList, 280);
    } else renderList();
    clearTimeout(removeRow._t); removeRow._t = setTimeout(function () { lastRemoved = null; var u = $('.sfy-req__undo'); if (u) u.remove(); }, 8000);
  }
  document.addEventListener('click', function (e) {
    var root = $('[data-sfy-req-list]'); if (!root || !root.contains(e.target)) return;
    var t = e.target.closest('button'); if (!t) return;
    var a = load();
    if (t.hasAttribute('data-rm')) removeRow(root, +t.getAttribute('data-rm'));
    else if (t.hasAttribute('data-undo')) {
      if (lastRemoved) { a.splice(Math.min(lastRemoved.i, a.length), 0, lastRemoved.x); lastRemoved = null; save(a); renderList(); }
    } else if (t.hasAttribute('data-clear')) {
      lastRemoved = null; save([]); renderList();
    } else if (t.hasAttribute('data-d')) {
      var i = +t.getAttribute('data-i'); a[i].q = Math.max(1, Math.min(999, a[i].q + +t.getAttribute('data-d'))); save(a);
      var inp = $('input[data-i="' + i + '"]', root); if (inp) inp.value = a[i].q;
      var pr = $('[data-pr="' + i + '"]', root); if (pr) { pr.classList.remove('is-bump'); pr.offsetWidth; pr.classList.add('is-bump'); }
      refreshSums(root);
    }
  });
  document.addEventListener('input', function (e) {
    var root = $('[data-sfy-req-list]'); if (!root || !root.contains(e.target) || !e.target.hasAttribute('data-i')) return;
    var v = parseInt(e.target.value, 10); if (!v) return;
    var a = load(), i = +e.target.getAttribute('data-i'); a[i].q = Math.max(1, Math.min(999, v)); save(a); refreshSums(root);
  });
  document.addEventListener('change', function (e) {
    var root = $('[data-sfy-req-list]'); if (!root || !root.contains(e.target) || !e.target.hasAttribute('data-i')) return;
    var a = load(), i = +e.target.getAttribute('data-i'); a[i].q = Math.max(1, Math.min(999, parseInt(e.target.value, 10) || 1)); save(a);
    e.target.value = a[i].q; refreshSums(root);
  });

  function listText() {
    var root = $('[data-sfy-req-list]'); if (!root || !root._items || !root._items.length) return '';
    var ix = root._ix;
    return root._items.map(function (x) {
      var p = ix.by[x.h], v = p.var.find(function (y) { return String(y[0]) === String(x.v); }) || p.var[0];
      return x.q + ' × ' + p.t + (p.var.length > 1 ? ' – ' + v[1] : '') + (v[2] ? ' [' + v[2] + ']' : '') +
        ' – ' + (v[3] ? fmt(v[3] * x.q) : 'Preis auf Anfrage') + '\n   ' + location.origin + P + '/products/' + p.h;
    }).join('\n');
  }

  /* ---------- Formulare (Anfrage, Angebot, Kontakt, Widerruf) ---------- */
  function fields(form) {
    var out = [], fd = new FormData(form);
    fd.forEach(function (v, k) {
      if (k === 'form_type' || k === 'utf8' || k === 'botcheck' || k === 'contact[Datenschutz-Einwilligung]' || k === 'Datenschutz-Einwilligung') return;
      k = k.replace(/^contact\[(.*)\]$/, '$1');
      if (k === 'body') k = 'Nachricht';
      if (String(v).trim()) out.push([k, String(v).trim()]);
    });
    return out;
  }
  function msg(form, text, ok) {
    var m = $('[data-sfy-form-msg]', form);
    if (!m) { m = document.createElement('p'); m.className = 'sfy-form__msg'; m.setAttribute('role', 'status'); form.appendChild(m); }
    m.hidden = false; m.className = 'sfy-form__msg ' + (ok ? 'is-ok' : 'is-err'); m.textContent = text;
  }
  document.addEventListener('submit', function (e) {
    var form = e.target.closest('form.sfy-form'); if (!form) return;
    e.preventDefault();
    if (!form.checkValidity()) { form.reportValidity(); return; }
    var hp = form.querySelector('[name=botcheck]'); if (hp && hp.checked) return;
    var f = fields(form), get = function (k) { var x = f.find(function (y) { return y[0] === k; }); return x ? x[1] : ''; };
    var subject = (get('Betreff') || 'Anfrage über die Website') + ' – ' + (get('name') || '');
    var items = form.matches('[data-sfy-form="anfrage"]') ? listText() : '';
    var body = f.filter(function (x) { return x[0] !== 'Betreff'; }).map(function (x) { return x[0] + ': ' + x[1]; }).join('\n') +
      (items ? '\n\nArtikel:\n' + items : '') + '\n\nSprache der Website: ' + (CFG.lang || 'de').toUpperCase();
    var btn = form.querySelector('[type=submit]');
    if (CFG.web3forms_key) {
      btn.disabled = true; btn.setAttribute('aria-busy', 'true');
      fetch('https://api.web3forms.com/submit', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ access_key: CFG.web3forms_key, subject: subject, from_name: 'SportForYou Website', replyto: get('email'), email: get('email'), name: get('name'), message: body })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (!j.success) throw new Error(j.message);
        form.reset();
        if (items) { save([]); renderList(); }
        msg(form, T.ok, true);
      }).catch(function () {
        msg(form, T.err.replace('{email}', CFG.email), false);
      }).then(function () { btn.disabled = false; btn.removeAttribute('aria-busy'); });
    } else {
      location.href = 'mailto:' + CFG.email + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
      msg(form, T.mailto, true);
    }
  }, true);

  /* ---------- Karten für Suche & Marken ---------- */
  function card(p) {
    var price = p.p == null ? T.poa : (p.pm !== p.p ? T.from : '') + fmt(p.p);
    return '<li class="grid__item"><div class="card-wrapper product-card-wrapper underline-links-hover"><div class="card card--card card--media color-scheme-1 gradient" style="--ratio-percent:100%">' +
      '<div class="card__inner ratio" style="--ratio-percent:100%"><div class="card__media"><div class="media media--transparent"><img src="' + p.i + '" alt="' + escH(p.t) + '" loading="lazy" width="600" height="600"></div></div>' +
      (p.top ? '<div class="card__badge top left"><span class="badge sfy-badge sfy-badge--top">Top</span></div>' : '') + '</div>' +
      '<div class="card__content"><div class="card__information"><div class="caption-with-letter-spacing light sfy-vendor">' + escH(p.v) + '</div>' +
      '<h3 class="card__heading h5"><a href="' + P + '/products/' + p.h + '" class="full-unstyled-link">' + escH(p.t) + '</a></h3>' +
      '<div class="card-information"><div class="price"><div class="price__container"><div class="price__regular"><span class="price-item price-item--regular">' + price + '</span></div></div></div>' +
      '<p class="sfy-stock">✓ ' + escH(p.l) + '</p></div></div>' +
      '<div class="quick-add"><button type="button" class="quick-add__submit button button--full-width button--secondary sfy-req-add" data-sfy-req-add="' + p.h + '">' + T.add + '</button></div></div></div></div></li>';
  }
  function showGrid(el, list, cnt) {
    list.sort(function (a, b) { return (b.p || 0) - (a.p || 0); });
    el.innerHTML = '<ul class="grid product-grid contains-card contains-card--product grid--4-col-desktop grid--2-col-tablet-down" role="list">' + list.map(card).join('') + '</ul>';
    if (cnt) cnt.textContent = T.count.replace('{n}', list.length);
  }
  function initSearch() {
    var g = $('[data-sfy-search-grid]'); if (!g) return;
    var q = new URLSearchParams(location.search).get('q') || '', inp = $('[data-sfy-search-input]');
    if (inp) inp.value = q;
    if (!q.trim()) return;
    index().then(function (ix) {
      var words = q.toLowerCase().split(/\s+/).filter(Boolean);
      var res = ix.list.filter(function (p) {
        var hay = (p.t + ' ' + p.v + ' ' + p.var.map(function (v) { return v[2] + ' ' + v[1]; }).join(' ')).toLowerCase();
        return words.every(function (w) { return hay.indexOf(w) >= 0; });
      });
      showGrid(g, res, $('[data-sfy-count]'));
      if (!res.length) g.innerHTML = '<p>' + T.none.replace('{url}', P + '/anfrage/') + '</p>';
    });
  }
  function initVendor() {
    var g = $('[data-sfy-vendor-grid]'); if (!g) return;
    var q = new URLSearchParams(location.search).get('q') || '';
    var t = $('[data-sfy-vendor-title]'); if (t) t.textContent = q || T.brand;
    if (q) document.title = q + ' – SportForYou';
    index().then(function (ix) {
      showGrid(g, ix.list.filter(function (p) { return p.v.toLowerCase() === q.toLowerCase(); }), $('[data-sfy-count]'));
    });
  }

  function init() { count(); renderList(); initSearch(); initVendor(); initColl(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.addEventListener('storage', function (e) { if (e.key === KEY) { count(); renderList(); } });
})();
