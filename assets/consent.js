/* Cookie-Banner + Google Analytics 4 (G-WSEP9GXMK7).
   GA wird erst nach Zustimmung geladen; vorher gehen keine Daten an Google.
   Wahl in localStorage "sfy_consent" ('yes' / 'no'). Link [data-sfy-consent] öffnet den Banner erneut. */
(function () {
  var GA = 'G-WSEP9GXMK7', KEY = 'sfy_consent';
  var lang = (document.documentElement.lang || 'de').slice(0, 2);
  var P = lang === 'it' ? '/it' : lang === 'en' ? '/en' : '';
  var T = {
    de: { t: 'Wir verwenden Cookies von Google Analytics, um zu verstehen, wie unsere Website genutzt wird. Das passiert nur, wenn du zustimmst.',
          more: 'Datenschutz', no: 'Ablehnen', yes: 'Zustimmen', set: 'Cookie-Einstellungen' },
    it: { t: 'Utilizziamo i cookie di Google Analytics per capire come viene usato il nostro sito. Solo se acconsenti.',
          more: 'Privacy', no: 'Rifiuta', yes: 'Accetta', set: 'Impostazioni cookie' },
    en: { t: 'We use Google Analytics cookies to understand how our website is used. Only if you agree.',
          more: 'Privacy policy', no: 'Decline', yes: 'Accept', set: 'Cookie settings' }
  }[lang] || null;
  if (!T) return;

  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function put(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  var loaded = false;
  function loadGA() {
    if (loaded) return; loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { dataLayer.push(arguments); };
    gtag('consent', 'default', { analytics_storage: 'granted', ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied' });
    gtag('js', new Date());
    gtag('config', GA);
    var s = document.createElement('script');
    s.async = true; s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA;
    document.head.appendChild(s);
  }
  function dropCookies() {
    document.cookie.split(';').forEach(function (c) {
      var n = c.split('=')[0].trim();
      if (/^_ga/.test(n)) {
        var h = location.hostname;
        [h, '.' + h, '.' + h.replace(/^www\./, '')].forEach(function (d) {
          document.cookie = n + '=; Max-Age=0; path=/; domain=' + d;
        });
        document.cookie = n + '=; Max-Age=0; path=/';
      }
    });
  }

  var box;
  function show() {
    if (box) { box.hidden = false; return; }
    box = document.createElement('div');
    box.className = 'sfy-consent';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', T.set);
    box.innerHTML = '<p>' + T.t + ' <a href="' + P + '/policies/privacy-policy/">' + T.more + '</a></p>' +
      '<div class="sfy-consent__btns"><button type="button" class="sfy-consent__no">' + T.no + '</button>' +
      '<button type="button" class="sfy-consent__yes">' + T.yes + '</button></div>';
    box.querySelector('.sfy-consent__no').onclick = function () {
      var was = get() === 'yes';
      put('no'); box.hidden = true;
      if (was || loaded) {
        if (window.gtag) gtag('consent', 'update', { analytics_storage: 'denied' });
        window['ga-disable-' + GA] = true;
        dropCookies(); location.reload();
      }
    };
    box.querySelector('.sfy-consent__yes').onclick = function () { put('yes'); box.hidden = true; loadGA(); };
    document.body.appendChild(box);
  }

  function init() {
    var c = get();
    if (c === 'yes') loadGA(); else if (c === 'no') dropCookies(); else show();
    // Link „Cookie-Einstellungen“ im Footer neben Datenschutz
    var pl = document.querySelector('footer a[href*="/policies/privacy-policy"]');
    if (pl && pl.parentNode && pl.parentNode.tagName === 'LI' && !document.querySelector('footer [data-sfy-consent]')) {
      var li = document.createElement('li');
      li.innerHTML = '<a href="#" data-sfy-consent>' + T.set + '</a>';
      pl.parentNode.parentNode.insertBefore(li, pl.parentNode.nextSibling);
    }
    document.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('[data-sfy-consent]');
      if (a) { e.preventDefault(); show(); }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
