/* CASHIN Projects — site-wide language switch (EN | عربي)
   Add to any page's <head>:  <script src="lang.js"></script>
   Each page keeps its original language in the HTML. The other language comes from
   i18n/<page-name>.json  →  { "pairs": [[original, translation], ...],
                               "html":  [[originalInnerHTML, translatedInnerHTML], ...],
                               "patterns": [["regex", "replacement"], ...] }
   The choice is remembered across pages (localStorage) and can be forced with ?lang=ar / ?lang=en. */
(function () {
  var KEY = 'cashin-site-lang';
  var root = document.documentElement;
  var BASE = (root.getAttribute('lang') || 'en').slice(0, 2) === 'ar' ? 'ar' : 'en';
  var BASE_DIR = root.getAttribute('dir') || (BASE === 'ar' ? 'rtl' : 'ltr');
  var page = (location.pathname.split('/').pop() || 'index.html').replace(/\.html?$/, '') || 'index';
  if (root.getAttribute('data-i18n')) page = root.getAttribute('data-i18n');

  function saved() {
    var q = new URLSearchParams(location.search).get('lang');
    if (q === 'ar' || q === 'en') { store(q); return q; }
    try { var v = localStorage.getItem(KEY); if (v === 'ar' || v === 'en') return v; } catch (e) {}
    return null;
  }
  function store(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }

  root.setAttribute('data-page', page);
  (function () {
    var head = document.head || root;
    if (!document.querySelector('link[href$="site.css"]')) { var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'site.css'; head.appendChild(l); }
    if (!document.querySelector('link[href*="family=Alexandria"]')) { var g = document.createElement('link'); g.rel = 'stylesheet'; g.href = 'https://fonts.googleapis.com/css2?family=Alexandria:wght@400;500;600;700&display=swap'; head.appendChild(g); }
  })();

  var want = saved() || BASE;
  var current = BASE;

  /* Hide the page briefly while it switches, so the original language doesn't flash. */
  var css = document.createElement('style');
  css.textContent =
    'html.i18n-wait body{opacity:0}' +
    '.lang-switch{display:inline-flex;align-items:center;gap:2px;padding:3px;border-radius:999px;background:rgba(6,16,41,.86);border:1px solid rgba(255,255,255,.18);box-shadow:0 6px 20px rgba(0,0,0,.18);font:600 13px/1 Gellix,Alexandria,system-ui,sans-serif!important;direction:ltr;-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px)}' +
    '.lang-switch button{all:unset;cursor:pointer;min-width:44px;height:34px;padding:0 12px;border-radius:999px;display:inline-flex;align-items:center;justify-content:center;color:#C7D4EE;font:inherit!important;box-sizing:border-box}' +
    '.lang-switch button[aria-pressed=true]{background:#32D8D4;color:#001B4D}' +
    '.lang-switch button:focus-visible{outline:2px solid #32D8D4;outline-offset:2px}' +
    '.lang-switch.floating{position:fixed;z-index:2147483000;bottom:16px;right:16px}' +
    '@media print{.lang-switch{display:none!important}}' +
    /* drawings keep the direction they were drawn in, so labels stay where they belong */
    'html.i18n-swapped svg{direction:' + BASE_DIR + '}html.i18n-swapped svg text,html.i18n-swapped svg tspan{unicode-bidi:plaintext}';
  (document.head || root).appendChild(css);

  if (want !== BASE) {
    root.classList.add('i18n-wait');
    setTimeout(function () { root.classList.remove('i18n-wait'); }, 2500);
  }

  var dict = null, loading = null;
  function load() {
    if (dict) return Promise.resolve(dict);
    if (loading) return loading;
    loading = fetch('i18n/' + page + '.json', { cache: 'no-cache' })
      .then(function (r) { return r.ok ? r.json() : {}; })
      .catch(function () { return {}; })
      .then(function (d) {
        var norm = function (s) { return String(s).replace(/\s+/g, ' ').trim(); };
        dict = { text: new Map(), html: new Map(), pat: [] };
        (d.pairs || []).forEach(function (p) { dict.text.set(norm(p[0]), p[1]); });
        (d.html || []).forEach(function (p) { dict.html.set(norm(p[0]), p[1]); });
        (d.patterns || []).forEach(function (p) { dict.pat.push([new RegExp('^' + p[0] + '$'), p[1]]); });
        dict.norm = norm;
        return dict;
      });
    return loading;
  }

  var origText = new WeakMap(), origHTML = new WeakMap(), origAttr = new WeakMap();
  var touchedText = new Set(), touchedHTML = new Set(), touchedAttr = new Set();
  var busy = false;
  var SKIP = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, TEMPLATE: 1 };
  var ATTRS = ['title', 'alt', 'placeholder', 'aria-label'];

  function lookup(s) {
    var k = dict.norm(s);
    if (!k) return null;
    if (dict.text.has(k)) return dict.text.get(k);
    for (var i = 0; i < dict.pat.length; i++) if (dict.pat[i][0].test(k)) return k.replace(dict.pat[i][0], dict.pat[i][1]);
    return null;
  }

  var INLINE = { B: 1, STRONG: 1, EM: 1, I: 1, SPAN: 1, A: 1, BR: 1, SMALL: 1, SUP: 1, SUB: 1, CODE: 1, MARK: 1, U: 1, BDI: 1, ABBR: 1 };
  function inlineOnly(n) {
    var all = n.getElementsByTagName('*');
    if (all.length > 12) return false;
    for (var i = 0; i < all.length; i++) if (!INLINE[all[i].tagName] || all[i].id) return false;
    return true;
  }
  function inSwitch(n) { return n.closest && n.closest('.lang-switch, .site-bar'); }

  function translateTree(node) {
    if (!dict) return;
    if (node.nodeType === 3) { translateText(node); return; }
    if (node.nodeType !== 1 || SKIP[node.tagName] || inSwitch(node)) return;
    if (dict.html.size && node.children.length && inlineOnly(node)) {
      var k = dict.norm(node.innerHTML);
      if (dict.html.has(k) && !origHTML.has(node)) {
        origHTML.set(node, node.innerHTML); touchedHTML.add(node);
        node.innerHTML = dict.html.get(k); return;
      }
    }
    ATTRS.forEach(function (a) {
      if (!node.hasAttribute(a)) return;
      var t = lookup(node.getAttribute(a));
      if (t == null) return;
      var m = origAttr.get(node) || {};
      if (!(a in m)) m[a] = node.getAttribute(a);
      origAttr.set(node, m); touchedAttr.add(node);
      node.setAttribute(a, t);
    });
    if (node.tagName === 'INPUT' && (node.type === 'button' || node.type === 'submit') && node.value) {
      var tv = lookup(node.value); if (tv != null) { var mm = origAttr.get(node) || {}; if (!('value' in mm)) mm.value = node.value; origAttr.set(node, mm); touchedAttr.add(node); node.value = tv; }
    }
    if (node.tagName === 'OPTION') {
      var to = lookup(node.textContent); if (to != null) { if (!origText.has(node)) { origText.set(node, node.textContent); touchedText.add(node); } node.textContent = to; return; }
    }
    for (var c = node.firstChild; c; c = c.nextSibling) translateTree(c);
  }

  function translateText(t) {
    if (origText.has(t)) return;
    var p = t.parentNode;
    if (!p || SKIP[p.nodeName] || inSwitch(p)) return;
    var v = t.nodeValue, tr = lookup(v);
    if (tr == null) return;
    origText.set(t, v); touchedText.add(t);
    var lead = v.match(/^\s*/)[0], trail = v.match(/\s*$/)[0];
    t.nodeValue = lead + tr + trail;
  }

  function restore() {
    touchedHTML.forEach(function (n) { if (origHTML.has(n)) { n.innerHTML = origHTML.get(n); origHTML.delete(n); } });
    touchedText.forEach(function (n) { if (origText.has(n)) { if (n.nodeType === 3) n.nodeValue = origText.get(n); else n.textContent = origText.get(n); origText.delete(n); } });
    touchedAttr.forEach(function (n) { var m = origAttr.get(n); if (m) { for (var a in m) { if (a === 'value') n.value = m[a]; else n.setAttribute(a, m[a]); } origAttr.delete(n); } });
    touchedHTML.clear(); touchedText.clear(); touchedAttr.clear();
  }

  var titleOrig = null;
  function apply(lang) {
    busy = true;
    if (lang === BASE) {
      restore();
      if (titleOrig != null) document.title = titleOrig;
      root.setAttribute('lang', BASE); root.setAttribute('dir', BASE_DIR);
      root.classList.remove('i18n-swapped');
    } else {
      if (titleOrig == null) titleOrig = document.title;
      var tt = lookup(titleOrig); if (tt != null) document.title = tt;
      translateTree(document.body);
      root.setAttribute('lang', lang); root.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
      root.classList.add('i18n-swapped');
    }
    current = lang;
    if (mo) mo.takeRecords(); /* drop the change records our own edits just made */
    busy = false;
    document.querySelectorAll('.lang-switch button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === lang)); });
    var back = document.querySelector('.site-bar .back');
    if (back) { var lbl = lang === 'ar' ? 'كل المشاريع' : 'All projects'; back.querySelector('span').textContent = lbl; back.setAttribute('aria-label', lbl); }
    root.classList.remove('i18n-wait');
    try { document.dispatchEvent(new CustomEvent('langchange', { detail: { lang: lang, base: BASE } })); } catch (e) {}
  }

  function setLang(lang) {
    store(lang);
    if (lang === current) return;
    if (lang === BASE) apply(lang); else load().then(function () { apply(lang); });
  }

  function buildSwitch() {
    var box = document.createElement('div');
    box.className = 'lang-switch';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Language / اللغة');
    box.innerHTML = '<button type="button" data-lang="en" lang="en">EN</button><button type="button" data-lang="ar" lang="ar">عربي</button>';
    box.addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) setLang(b.dataset.lang); });
    var slot = document.querySelector('[data-lang-switch]');
    if (!slot) {
      var bar = document.createElement('header');
      bar.className = 'site-bar';
      bar.innerHTML = '<div class="in"><a class="logo" href="/" aria-label="CASHIN"><img src="img/logo-white.png" alt="CASHIN"></a>' +
        '<div class="end"><a class="back" href="/"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg><span></span></a><span data-lang-switch></span></div></div>';
      document.body.insertBefore(bar, document.body.firstChild);
      slot = bar.querySelector('[data-lang-switch]');
    }
    slot.appendChild(box);
    box.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.lang === current)); });
    var bk = document.querySelector('.site-bar .back');
    if (bk) { var t0 = current === 'ar' ? 'كل المشاريع' : 'All projects'; bk.querySelector('span').textContent = t0; bk.setAttribute('aria-label', t0); }
  }

  var mo = null;
  function start() {
    buildSwitch();
    mo = new MutationObserver(function (list) {
      if (busy || current === BASE || !dict) return;
      busy = true;
      list.forEach(function (m) {
        if (m.type === 'characterData') { origText.delete(m.target); translateText(m.target); }
        else m.addedNodes.forEach(translateTree);
      });
      mo.takeRecords();
      busy = false;
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    if (want !== BASE) setLang(want);
    else root.classList.remove('i18n-wait');
  }

  window.SiteLang = { get: function () { return current; }, base: BASE, set: setLang };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
