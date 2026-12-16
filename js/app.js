/* Ulyana — вітрина: каталог суконь, кошик, оформлення
   (1 товар — передоплата або вся сума, 2+ — лише вся сума; за кордон — уся сума з доставкою), оплата monobank, «Мої замовлення»,
   обмін, чат, посилання від магазину. Без залежностей, маршрути через #/. */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement;
  var $ = function (s, r) { return (r || doc).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || doc).querySelectorAll(s)); };
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var money = function (n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₴'; };
  var src = function (code, size) { return '/img/' + size + '/' + code + '.jpg'; };
  var store = function (k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  var getJ = function (u, opt) { return fetch(u, opt).then(function (x) { return x.json().catch(function () { return {}; }).then(function (j) { return { status: x.status, ok: x.ok, j: j }; }); }); };
  var postJ = function (u, body, headers) { return getJ(u, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, headers || {}), body: JSON.stringify(body || {}) }); };
  var reduced = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- іконки й лого ---------- */
  var I = { menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>', bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 016 0"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    chev: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8"/>',
    ig: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>', tt: '<path d="M14 4c.4 2.4 1.8 3.8 4 4v3c-1.5 0-2.8-.4-4-1.2V15a5 5 0 11-5-5v3a2 2 0 102 2V4z"/>', send: '<path d="M5 12h13M13 6l6 6-6 6"/>' };
  var ic = function (n, s) { return '<svg class="ic" viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + '</svg>'; };
  var LOGO = $('#logo-tpl').innerHTML;

  /* ---------- дані ---------- */
  var P = [], LAYOUT = { menu: [], filters: [] }, LABEL = {}, DOCS = [], SHOP = { hours: '', instagram: '', tiktok: '' }, COUNTRIES = [];
  var PREPAY = 300, MINO = 300, catalogError = false, catOk = false;
  function adapt(a) {
    var cols = []; a.variants.forEach(function (v) { if (v.color && !cols.some(function (c) { return c.hex === v.color; })) cols.push({ hex: v.color, name: v.colorName || '' }); });
    var sizes = []; a.variants.forEach(function (v) { if (v.size && sizes.indexOf(v.size) < 0) sizes.push(v.size); });
    return { id: a.id, handle: a.handle, title: a.title, desc: a.desc, price: a.price, tags: a.tags || [], variants: a.variants, colors: cols.length ? cols : null, sizes: sizes.length ? sizes : null, images: a.images || [], soldout: a.soldout, soon: !!a.soon, noReturn: !!a.noReturn };
  }
  function loadCatalog() {
    return fetch('/api/catalog', { headers: { Accept: 'application/json' } }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { P = d.products.map(adapt); catOk = true; LAYOUT = d.layout || LAYOUT; LABEL = d.labels || {}; sIdx = null; catalogError = false; }).catch(function () { if (!P.length) catalogError = true; });
  }
  function byId(id) { for (var i = 0; i < P.length; i++) if (P[i].id === id) return P[i]; return null; }
  function byHandle(h) { for (var i = 0; i < P.length; i++) if (P[i].handle === h) return P[i]; return null; }
  function vOf(p, i) { if (!p || !p.variants) return null; for (var k = 0; k < p.variants.length; k++) if (p.variants[k].sku === i.v) return p.variants[k]; return null; }
  function optTxt(o) {   // «пудра · M» для варіанта каталогу ({color:hex,colorName}) або позиції замовлення ({color:назва,size}); покупцю — лише назва кольору
    if (!o) return ''; var name = 'hex' in o ? o.color : o.colorName; return [name, o.size].filter(Boolean).map(esc).join(' · ');
  }
  var NP_ON = false;   // налаштування оплати й доставки — до першого показу сторінки (інакше оформлення намалюється без підказок НП)
  var boot = Promise.all([
    fetch('/api/np/status').then(function (x) { return x.json(); }).then(function (st) { if (st.prepay > 0) PREPAY = st.prepay; if (st.minOrder > 0) MINO = st.minOrder; NP_ON = !!st.enabled; }).catch(function () {}),
    fetch('/api/intl/countries').then(function (x) { return x.json(); }).then(function (j) { COUNTRIES = j.countries || []; }).catch(function () {}),
    fetch('/api/size-table').then(function (x) { return x.json(); }).then(function (j) { SZT = j; }).catch(function () {}),
  ]);
  function track(t, ref) { try { if (navigator.doNotTrack === '1') return; var b = JSON.stringify({ t: t, ref: ref || '' }); if (navigator.sendBeacon) navigator.sendBeacon('/api/track', new Blob([b], { type: 'application/json' })); else fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: b, keepalive: true }); } catch (e) {} }
  try { if (!sessionStorage.getItem('ul_v')) { sessionStorage.setItem('ul_v', '1'); track('visit'); } } catch (e) {}

  /* ---------- ключі браузера: кошик, обране, «Мої замовлення», чат ---------- */
  function rndKey() { try { var a = new Uint8Array(12); crypto.getRandomValues(a); return [].map.call(a, function (x) { return ('0' + x.toString(16)).slice(-2); }).join(''); } catch (e) { return String(Date.now()) + Math.random().toString(16).slice(2); } }
  function hash(str) { var h = 5381; for (var i = 0; i < str.length; i++) h = ((h * 33) ^ str.charCodeAt(i)) >>> 0; return h.toString(36); }
  function checkoutKey(skus) { var k = store('ul_key'); if (!k) { k = 'k' + rndKey(); store('ul_key', k); } return k + '-' + hash(skus.slice().sort().join('|')); }   // той самий набір → те саме замовлення
  function rotateKey() { try { localStorage.removeItem('ul_key'); } catch (e) {} }
  function pendList() { var l = store('ul_orders'); return Array.isArray(l) ? l : []; }
  function savePend(l) { store('ul_orders', l); }
  function pendById(id) { return pendList().filter(function (x) { return x.id === id; })[0]; }
  function addPend(e) { savePend(pendList().filter(function (x) { return x.id !== e.id; }).concat([e])); }
  function removePend(id) { savePend(pendList().filter(function (x) { return x.id !== id; })); }
  function myList() { var l = store('ul_my'); return Array.isArray(l) ? l : []; }
  function addMy(id, secret) { if (!id || !secret) return; var l = myList().filter(function (x) { return x.id !== id; }); l.unshift({ id: id, secret: secret, at: Date.now() }); store('ul_my', l.slice(0, 60)); }
  function myById(id) { return myList().filter(function (x) { return x.id === id; })[0] || null; }
  function cid() { var k = store('ul_cid'); if (typeof k !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(k)) { k = 'c' + rndKey() + rndKey(); store('ul_cid', k); } return k; }
  var cart = store('ul_cart') || [], fav = store('ul_fav') || [];
  if (!Array.isArray(fav)) fav = [];
  function saveCart() { store('ul_cart', cart); badges(); }
  function saveFav() { store('ul_fav', fav); badges(); }
  function selLines() { return cart.filter(function (i) { return i.sel !== false; }); }
  function cartN() { return cart.reduce(function (a, i) { var v = vOf(byId(i.id), i); return a + (v && v.inStock ? i.qty : 0); }, 0); }
  function cartTotal() { return selLines().reduce(function (a, i) { var v = vOf(byId(i.id), i); return a + (v ? v.price * i.qty : 0); }, 0); }
  function selQty() { return selLines().reduce(function (a, i) { return a + i.qty; }, 0); }
  function settleOrder(id) {   // оплачене замовлення: прибираємо з кошика лише його позиції
    var e = pendById(id);
    if (e && e.skus) { cart = cart.filter(function (i) { var v = vOf(byId(i.id), i); return !(v && e.skus.indexOf(v.sku) >= 0); }); saveCart(); }
    removePend(id); rotateKey();
  }

  /* ---------- оболонка: шапка, бічне меню, кошик, консультація ---------- */
  var shell = doc.createElement('div'); shell.id = 'app'; doc.body.appendChild(shell);
  shell.innerHTML = '<header class="hdr"><div class="hdr__in"><button class="ib" data-go="menu" aria-label="Меню">' + ic('menu') + '<i class="cnt" data-c="chat"></i></button><a href="#/" class="hdr__logo" aria-label="Ulyana — на головну">' + LOGO + '</a>' +
    '<div class="hdr__a"><button class="ib" data-go="search" aria-label="Пошук">' + ic('search') + '</button><button class="ib" data-go="cart" aria-label="Кошик">' + ic('bag') + '<i class="cnt" data-c="cart"></i></button></div></div></header>' +
    '<main id="view"></main><footer class="foot"><span class="foot__l">' + LOGO + '</span><nav id="footDocs"></nav><nav class="soc" id="footSoc"></nav></footer>' +
    '<div class="scrim" id="scrim"></div><aside class="dr dr--left" id="menu" aria-label="Меню"></aside><aside class="dr dr--right" id="cart" aria-label="Кошик"></aside><aside class="dr dr--right" id="consult" aria-label="Консультація"></aside><div class="toast" id="toast" role="status"></div>';
  var view = $('#view');
  function badges() {
    $$('[data-c=cart]').forEach(function (e) { e.textContent = cartN() || ''; });
    $$('[data-c=fav]').forEach(function (e) { e.textContent = fav.filter(byId).length || ''; });
    $$('[data-c=chat]').forEach(function (e) { e.textContent = chat.unread || ''; });
  }
  function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 2000); }
  var opened = null;
  function open(id, arg) {
    close(); opened = id;
    if (id === 'menu') drawMenu(); else if (id === 'consult') drawConsult(arg === undefined ? 'pick' : arg); else drawCart();
    $('#' + id).classList.add('on'); $('#scrim').classList.add('on'); doc.body.classList.add('locked');
    if (id === 'consult' && arg === 'chat') chatStart();
  }
  function close() { if (!opened) return; if (opened === 'consult') chatStop(); $('#' + opened).classList.remove('on'); $('#scrim').classList.remove('on'); doc.body.classList.remove('locked'); opened = null; }
  $('#scrim').onclick = close; doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  /* бічне меню: категорії (з адмінки), пошук, мої, документи */
  function catItems() { var l = []; LAYOUT.menu.forEach(function (g) { g.items.forEach(function (i) { l.push({ label: i.label, tags: i.tags, group: g.title }); }); }); return l; }
  function catHref(tags) { return tags.length ? '#/c/' + tags.map(encodeURIComponent).join('+') : '#/'; }
  function count(tags) { return P.filter(function (p) { return tags.every(function (t) { return p.tags.indexOf(t) > -1; }); }).length; }
  function docLinks() { return DOCS.map(function (d) { return '<a href="#/doc/' + d.slug + '">' + esc(d.title) + '</a>'; }).join(''); }
  function drawMenu() {
    $('#menu').innerHTML = '<div class="dr__h">' + LOGO + '<button class="ib" data-x aria-label="Закрити">' + ic('x') + '</button></div><div class="dr__b">' +
      '<form class="srch" id="ms">' + ic('search', 18) + '<input type="search" placeholder="Пошук суконь" enterkeyhint="search" aria-label="Пошук"></form>' +
      LAYOUT.menu.map(function (g) { return '<p class="dr__s">' + esc(g.title) + '</p><nav class="ml">' + g.items.map(function (i) { return '<a href="' + catHref(i.tags) + '">' + esc(i.label) + '<small>' + count(i.tags) + '</small></a>'; }).join('') + '</nav>'; }).join('') +
      '<p class="dr__s">Мої</p><nav class="ml"><a href="#/fav">' + ic('heart', 18) + ' Обране<small data-c="fav"></small></a><a href="#/orders">' + ic('box', 18) + ' Мої замовлення</a><a href="#" data-go="consult">' + ic('chat', 18) + ' Консультація<small data-c="chat"></small></a>' +
      '<a href="https://instagram.com/' + esc(igHandle()) + '" target="_blank" rel="noopener">' + ic('ig', 18) + ' Instagram</a>' + (SHOP.tiktok ? '<a href="' + esc(SHOP.tiktok) + '" target="_blank" rel="noopener">' + ic('tt', 18) + ' TikTok</a>' : '') + '</nav>' +
      '<nav class="ml ml--s"><a href="#/info/sizes">Таблиця розмірів</a>' + docLinks() + '</nav></div>';
    $('[data-x]', $('#menu')).onclick = close; badges();
    $('#ms').onsubmit = function (e) { e.preventDefault(); var q = $('#ms input').value.trim(); if (q) { close(); location.hash = '#/s/' + encodeURIComponent(q); } };
    $$('#menu a[href^="#/"]').forEach(function (a) { a.addEventListener('click', close); });
  }

  /* кошик: позначені позиції йдуть у замовлення; нижче — неоплачені замовлення з цього пристрою */
  function drawCart() {
    var el = $('#cart'); cart = cart.filter(function (i) { return vOf(byId(i.id), i); });
    var sum = cartTotal(), sel = selLines();
    el.innerHTML = '<div class="dr__h"><b>Кошик</b><button class="ib" data-x aria-label="Закрити">' + ic('x') + '</button></div><div class="dr__b">' +
      (cart.length ? '<div class="cl">' + cart.map(function (l, k) {
        var p = byId(l.id), v = vOf(p, l);
        return '<div class="cl__r cl__r--sel"><label class="cl__chk" title="Включити в замовлення"><input type="checkbox" data-sel="' + k + '"' + (l.sel !== false ? ' checked' : '') + ' aria-label="Включити в замовлення"></label><a href="#/p/' + esc(p.handle) + '" data-close><img src="' + src(p.images[0], 't') + '" alt=""></a><div><b>' + esc(p.title) + '</b><small>' + optTxt(v) + (v.inStock ? '' : ' · немає в наявності') + '</small>' +
          '<div class="step"><button data-q="' + k + '" data-d="-1" aria-label="Менше">' + ic('minus', 15) + '</button><span>' + l.qty + '</span><button data-q="' + k + '" data-d="1" aria-label="Більше">' + ic('plus', 15) + '</button></div></div><b>' + money(v.price * l.qty) + '</b></div>';
      }).join('') + '</div>' +
        '<div class="tot"><span>Разом</span><b>' + money(sum) + '</b></div>' +
        (!sel.length ? '<span class="btn btn--wide is-off">Оберіть сукні для замовлення</span>'
          : sum < MINO ? '<span class="btn btn--wide is-off">Мінімальне замовлення — ' + money(MINO) + '</span><p class="muted small center">Додайте ще на ' + money(MINO - sum) + '</p>'
            : '<a class="btn btn--wide" href="#/checkout" data-close>Оформити замовлення' + (sel.length < cart.length ? ' (' + sel.length + ' з ' + cart.length + ')' : '') + '</a>') +
        '<p class="muted small">' + (selQty() > 1 ? 'Замовлення з 2 і більше суконь оплачується повністю одразу.' : 'Одну сукню можна оплатити передоплатою ' + money(PREPAY) + ' або повністю.') + ' Доставка — за тарифами Нової пошти.</p>'
        : '<div class="empty">' + ic('bag', 36) + '<b>Кошик порожній</b><a class="btn" href="#/" data-close>До суконь</a></div>') +
      '<div id="pendBox"></div></div>';
    $('[data-x]', el).onclick = close;
    $$('[data-q]', el).forEach(function (b) { b.onclick = function () { var l = cart[+b.dataset.q]; l.qty = Math.min(10, l.qty + (+b.dataset.d)); if (l.qty < 1) cart.splice(+b.dataset.q, 1); saveCart(); drawCart(); }; });
    $$('[data-sel]', el).forEach(function (c) { c.onchange = function () { cart[+c.dataset.sel].sel = c.checked; saveCart(); drawCart(); }; });
    $$('[data-close]', el).forEach(function (a) { a.addEventListener('click', close); });
    drawPending($('#pendBox'));
  }
  function drawPending(box) {
    var l = pendList(); if (!box || !l.length) return;
    Promise.all(l.map(function (e) { return getJ('/api/orders/' + e.id).then(function (r) { return r.ok ? r.j : r.status === 404 ? { id: e.id, status: 'cancelled' } : null; }).catch(function () { return null; }); })).then(function (os) {
      os.forEach(function (o) { if (!o) return; if (['paid', 'receipt_done', 'shipped', 'needs_attention'].indexOf(o.status) >= 0) settleOrder(o.id); else if (o.status === 'expired' || o.status === 'cancelled') removePend(o.id); });
      var live = os.filter(function (o) { return o && o.status === 'pending_payment'; });
      if (!live.length || !box.isConnected) return;
      box.innerHTML = '<p class="dr__s">Не оплачено</p>' + live.map(function (o) {
        return '<div class="card pord"><div class="ord"><b>' + esc(o.id) + '</b><span>' + money(o.total) + '</span></div><div class="pord__a"><a class="btn" href="#/order/' + esc(o.id) + '" data-close>Оплатити</a><button class="btn btn--ghost" data-cancel="' + esc(o.id) + '">Скасувати</button></div></div>';
      }).join('');
      $$('[data-close]', box).forEach(function (a) { a.addEventListener('click', close); });
      $$('[data-cancel]', box).forEach(function (b) { b.onclick = function () { var p = pendById(b.dataset.cancel); if (p) cancelPending(p, drawCart); }; });
    });
  }
  function cancelPending(p, done) {
    postJ('/api/orders/' + p.id + '/cancel', { secret: p.secret }).then(function (x) {
      if (x.status === 200 || x.status === 404) { removePend(p.id); done(); } else if (x.status === 409) { close(); location.hash = '#/order/' + p.id; } else toast((x.j.error && x.j.error.message) || 'Не вдалося скасувати. Спробуйте ще раз');
    }).catch(function () { toast('Немає зв’язку із сервером'); });
  }
  function addToCart(p, v, buy) {
    track('cart', p.id);
    var l = cart.filter(function (x) { return x.id === p.id && x.v === v.sku; })[0];
    if (buy) { cart.forEach(function (c) { c.sel = false; }); if (!l) cart.push({ id: p.id, v: v.sku, qty: 1, sel: true }); else l.sel = true; saveCart(); location.hash = '#/checkout'; return; }   // «Купити» — лише ця сукня
    if (l) l.qty = Math.min(10, l.qty + 1); else cart.push({ id: p.id, v: v.sku, qty: 1 });
    saveCart(); toast('Додано в кошик' + (v.size ? ' · ' + v.size : ''));
  }

  /* ---------- картки ---------- */
  var heart = function (p) { var on = fav.indexOf(p.id) > -1; return '<button class="fav' + (on ? ' on' : '') + '" data-fav="' + esc(p.id) + '" aria-pressed="' + on + '" aria-label="' + (on ? 'Прибрати з обраного' : 'В обране') + '">' + ic('heart', 19) + '</button>'; };
  var price = function (p) { return '<span class="pr">' + money(p.price) + '</span>'; };
  var badge = function (p) { return p.soldout ? '<em class="bd">' + (p.soon ? 'Скоро в наявності' : 'Немає в наявності') + '</em>' : ''; };
  function card(p) {
    return '<div class="cw"><a class="c c--plain" href="#/p/' + esc(p.handle) + '"><span class="c__img"><img src="' + src(p.images[0], 't') + '" alt="' + esc(p.title) + '" loading="lazy" decoding="async">' + badge(p) + '</span>' +
      '<span class="c__t"><b>' + esc(p.title) + '</b>' + price(p) + '</span></a>' + heart(p) + '</div>';
  }

  /* ---------- каталог: з першого екрана — сукні; категорії й фільтри — з адмінки ---------- */
  var sort = 'def';
  function hasAll(tags, list) { return list.every(function (t) { return tags.indexOf(t) > -1; }); }
  function titleOf(tags) { return tags.map(function (t) { return LABEL[t] || ''; }).filter(Boolean).join(' · '); }
  function listFor(tags) {
    var l = P.filter(function (p) { return hasAll(p.tags, tags); });
    if (sort === 'cheap') l = l.slice().sort(function (a, b) { return a.price - b.price; }); else if (sort === 'exp') l = l.slice().sort(function (a, b) { return b.price - a.price; });
    return l;
  }
  function nextTags(tags, item, g) {   // фільтр: «один із групи» або «кілька»
    var on = hasAll(tags, item.tags);
    if (g.mode === 'multi') return on ? tags.filter(function (t) { return item.tags.indexOf(t) < 0; }) : tags.concat(item.tags.filter(function (t) { return tags.indexOf(t) < 0; }));
    var all = []; g.items.forEach(function (i) { all = all.concat(i.tags); });
    var next = tags.filter(function (t) { return all.indexOf(t) < 0; }); return on ? next : next.concat(item.tags);
  }
  var nWord = function (n) { return n % 10 === 1 && n % 100 !== 11 ? 'модель' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'моделі' : 'моделей'; };
  function catalog(tags) {
    if (catalogError) { view.innerHTML = '<div class="empty"><b>Каталог тимчасово недоступний</b><p class="muted">Спробуйте оновити сторінку за кілька хвилин.</p></div>'; return; }
    if (!P.length) { view.innerHTML = '<div class="empty"><b>Скоро відкриття</b><p class="muted">Ми готуємо перші сукні. Завітайте трохи згодом.</p></div>'; return; }
    var cats = catItems(), list = listFor(tags);
    var seen = {}; cats.forEach(function (c) { seen[c.tags.join('+')] = 1; });
    var fl = []; LAYOUT.filters.forEach(function (g) { g.items.forEach(function (i) { var k = i.tags.join('+'); if (seen[k]) return; seen[k] = 1; fl.push('<a href="' + catHref(nextTags(tags, i, g)) + '" class="fch' + (hasAll(tags, i.tags) ? ' on' : '') + '">' + esc(i.label) + '</a>'); }); });
    view.innerHTML = (cats.length || fl.length ? '<div class="chips"><a href="#/" class="' + (tags.length ? '' : 'on') + '">Усі</a>' + cats.map(function (c) { return '<a href="' + catHref(c.tags) + '" class="' + (tags.length && hasAll(tags, c.tags) && hasAll(c.tags, tags) ? 'on' : '') + '">' + esc(c.label) + '</a>'; }).join('') + fl.join('') + '</div>' : '') +
      (tags.length && titleOf(tags) ? '<h1 class="pt pt--cat">' + esc(titleOf(tags)) + '</h1>' : '') +
      '<div class="bar"><span class="muted">' + list.length + ' ' + nWord(list.length) + '</span>' + 
      '<select id="sort" aria-label="Сортування"><option value="def">Спершу нові</option><option value="cheap">Дешевші</option><option value="exp">Дорожчі</option></select></div>' +
      (list.length ? '<div class="grid grid--plain">' + list.map(card).join('') + '</div>' : '<div class="empty"><b>Тут поки що немає суконь</b><a class="btn" href="#/">Усі сукні</a></div>');
    $('#sort').value = sort; $('#sort').onchange = function () { sort = this.value; catalog(tags); bind(view); };
    var on = $('.chips .on'), ch = $('.chips'); if (on && ch) ch.scrollLeft = on.offsetLeft - (ch.clientWidth - on.offsetWidth) / 2;
  }
  var sIdx = null;
  function search(q) {
    if (!q || !q.trim() || !window.UlSearch) return [];
    if (!sIdx) { var secOf = {}; LAYOUT.menu.concat(LAYOUT.filters).forEach(function (g) { g.items.forEach(function (i) { i.tags.forEach(function (t) { (secOf[t] = secOf[t] || []).push(g.title); }); }); });
      sIdx = window.UlSearch.build(P, { label: function (t) { return LABEL[t] || ''; }, sectionsOf: function (t) { return secOf[t]; }, extra: function () { return 'сукня '; } }); }
    return sIdx.search(q);
  }
  function searchPage(q) {
    var l = search(q); setTimeout(function () { track(l.length ? 'search' : 'search0', q); }, 0);
    view.innerHTML = pageHead('Пошук') + '<p class="found">' + (l.length ? 'За запитом «' + esc(q) + '» знайдено: ' + l.length : 'За запитом «' + esc(q) + '» нічого не знайдено. Перевірте написання або спробуйте інше слово.') + '</p>' +
      (l.length ? '<div class="grid grid--plain">' + l.map(card).join('') + '</div>' : '<div class="empty"><a class="btn" href="#/">Усі сукні</a></div>');
  }

  /* ---------- сторінка сукні ---------- */
  var curP = null;
  function product(handle) {
    var p = byHandle(handle); if (!p) { view.innerHTML = pageHead('Сукню не знайдено') + '<div class="empty"><a class="btn" href="#/">До суконь</a></div>'; return; }
    curP = p; track('view', p.id);
    var color = p.colors && p.colors.length === 1 ? p.colors[0].hex : null, size = null;
    var same = P.filter(function (x) { return x.id !== p.id && x.tags.some(function (t) { return p.tags.indexOf(t) > -1; }); }).slice(0, 8);
    var imgs = p.images.length ? p.images : [''];
    view.innerHTML = '<a class="crumb" href="#/" data-go="back">' + ic('back', 16) + ' Назад</a><article class="pd"><div class="pd__gal"><div class="gal">' + imgs.map(function (c, i) { return '<img src="' + src(c, 'f') + '" alt="' + esc(p.title) + '"' + (i ? ' loading="lazy"' : '') + '>'; }).join('') + '</div>' +
      (imgs.length > 1 ? '<div class="dots">' + imgs.map(function (c, k) { return '<i' + (k ? '' : ' class="on"') + '></i>'; }).join('') + '</div>' : '') + heart(p) + '</div>' +
      '<div class="pd__i">' + badge(p) + '<h1>' + esc(p.title) + '</h1>' + price(p) +
      (p.colors ? '<p class="lbl">Колір: <b id="cname"></b></p><div class="sw" id="colors">' + p.colors.map(function (c) { var any = p.variants.some(function (v) { return v.color === c.hex && v.inStock; }); return '<button type="button" data-c="' + esc(c.hex) + '" style="background:' + esc(c.hex) + '" title="' + esc(c.name || 'Колір') + '" aria-label="' + esc(c.name || 'Колір') + (any ? '' : ' — немає в наявності') + '"' + (any ? '' : ' class="out"') + '></button>'; }).join('') + '</div>' : '') +
      (p.sizes ? '<p class="lbl">Розмір <a href="#/info/sizes">Таблиця розмірів</a></p><div class="sz" id="sizes"></div>' : '') +
      '<p class="hint" id="hint" role="alert"></p>' +
      (p.soldout ? '<button class="btn btn--wide" disabled>' + (p.soon ? 'Скоро знову в наявності' : 'Немає в наявності') + '</button>' + (p.soon ? '<button class="btn btn--ghost btn--wide" data-fav-save>' + (fav.indexOf(p.id) > -1 ? 'Збережено в обраному' : 'Додати в обране, щоб не загубити') + '</button>' : '')
        : '<button class="btn btn--buy btn--wide" id="buy">Купити · ' + money(p.price) + '</button><button class="btn btn--wide" id="add">В кошик</button>') +
      '<div class="acc"><details open><summary>Опис</summary><p>' + esc(p.desc || p.title).replace(/\n/g, '<br>') + '</p>' + (/^\d+$/.test(p.id) ? '<p class="pd__art">Артикул ' + esc(p.id) + '</p>' : '') + '</details>' +
      '<details><summary>Доставка й оплата</summary><p>Нова пошта по Україні: відділення, поштомат або кур’єр. Одну сукню можна оплатити передоплатою ' + money(PREPAY) + ' (решта — при отриманні) або повністю; 2 і більше — оплата одразу. Доставляємо й за кордон.</p></details>' +
      '<details><summary>Обмін</summary><p>' + (p.noReturn ? 'Ця сукня не підлягає обміну, якщо вона належної якості. Брак чи помилку в замовленні ми, звісно, виправимо.' : 'Протягом 14 днів з отримання сукню можна обміняти на інший розмір або іншу модель (без слідів носіння, з бирками). Повернення коштів — лише за брак чи нашу помилку.') + '</p></details>' +
      '<a class="acc__row" href="#" data-go="consult">Консультація щодо сукні ' + ic('chat', 18) + '</a></div></div></article>' +
      (same.length ? '<h2 class="sh">Схожі</h2><div class="rail">' + same.map(card).join('') + '</div>' : '');
    var sz = $('#sizes'), cl = $('#colors'), hint = $('#hint');
    function pick() { for (var k = 0; k < p.variants.length; k++) { var v = p.variants[k]; if ((!p.colors || v.color === color) && (!p.sizes || v.size === size)) return v; } return null; }
    function draw() {
      if (cl) { $$('button', cl).forEach(function (b) { b.classList.toggle('on', b.dataset.c === color); }); var c0 = (p.colors || []).filter(function (c) { return c.hex === color; })[0]; $('#cname').textContent = c0 ? c0.name : 'оберіть'; }
      if (sz) {
        if (size && !p.variants.some(function (v) { return v.size === size && (!color || v.color === color) && v.inStock; })) size = null;
        sz.innerHTML = p.sizes.map(function (s0) { var vs = p.variants.filter(function (v) { return v.size === s0 && (!color || v.color === color); }), ok = vs.some(function (v) { return v.inStock; }); if (color && !vs.length) return ''; return '<button type="button" data-s="' + esc(s0) + '"' + (ok ? '' : ' disabled') + (s0 === size ? ' class="on"' : '') + '>' + esc(s0) + '</button>'; }).join('');
      }
      var vv = pick(), none = color && !p.variants.some(function (v) { return v.color === color && v.inStock; }); hint.textContent = none ? 'Цього кольору зараз немає в наявності' : vv && vv.inStock && vv.left <= 2 ? 'Залишилось ' + vv.left + ' шт.' : '';
    }
    if (cl) cl.onclick = function (e) { var b = e.target.closest('button'); if (!b || b.disabled) return; color = b.dataset.c; draw(); };
    if (sz) sz.onclick = function (e) { var b = e.target.closest('button'); if (!b || b.disabled) return; size = b.dataset.s; draw(); };
    draw();
    function go(buy) {
      if (p.colors && !color) { hint.textContent = 'Оберіть колір'; return; }
      if (p.sizes && !size) { hint.textContent = color && !p.variants.some(function (v) { return v.color === color && v.inStock; }) ? 'Цього кольору зараз немає в наявності' : 'Оберіть розмір'; sz.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' }); return; }
      var v = pick(); if (!v || !v.inStock) { hint.textContent = 'Такого варіанта зараз немає в наявності'; return; }
      var have = 0; cart.forEach(function (c) { if (c.id === p.id && c.v === v.sku) have = c.qty; });
      if (!buy && have + 1 > v.left) { hint.textContent = 'Доступно лише ' + v.left + ' шт. (у кошику вже ' + have + ')'; return; }
      addToCart(p, v, buy);
    }
    var a = $('#add'), b = $('#buy'), fs = $('[data-fav-save]');
    if (a) a.onclick = function () { go(false); }; if (b) b.onclick = function () { go(true); };
    if (fs) fs.onclick = function () { if (fav.indexOf(p.id) < 0) { fav.push(p.id); saveFav(); } fs.textContent = 'Збережено в обраному'; };
  }

  /* ---------- інші сторінки ---------- */
  function pageHead(t) { return '<a class="crumb" href="#/" data-go="back">' + ic('back', 16) + ' Назад</a><h1 class="pt">' + t + '</h1>'; }
  function favs() { var l = fav.map(byId).filter(Boolean); view.innerHTML = pageHead('Обране') + (l.length ? '<div class="grid grid--plain">' + l.map(card).join('') + '</div>' : '<div class="empty">' + ic('heart', 36) + '<b>Тут буде те, що сподобалось</b><a class="btn" href="#/">До суконь</a></div>'); }
  /* таблиця розмірів (одна на всі сукні) — з адмінки: колонки — розмір і число (S 40…), рядки — обхвати, см */
  var SZT = null;
  function sizeTable() {
    var T = SZT; if (!T || !T.cols || !T.cols.length) return '<div class="card"><p class="muted">Таблиця розмірів скоро з’явиться.</p></div>';
    var groups = []; T.cols.forEach(function (c, k) { var g = groups[groups.length - 1]; if (g && g[0] === c[0]) g[1].push(k); else groups.push([c[0], [k]]); });
    var ends = groups.map(function (g) { return g[1][g[1].length - 1]; }), n = T.cols.length;
    var cls = function (k) { return ends.indexOf(k) > -1 && k < n - 1 ? ' class="ge"' : ''; };
    return '<div class="szt"><table><thead><tr><th rowspan="2" class="szt__h">Розмір</th>' + groups.map(function (g, i) { return '<th colspan="' + g[1].length + '"' + (i < groups.length - 1 ? ' class="ge"' : '') + '>' + esc(g[0]) + '</th>'; }).join('') + '</tr>' +
      '<tr class="ua">' + T.cols.map(function (c, k) { return '<th' + cls(k) + '>' + esc(c[1]) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      T.rows.map(function (r) { var w = String(r[0]).split(' '); return '<tr><th>' + esc(w[0]) + ' <span>' + esc(w.slice(1).join(' ')) + '</span></th>' + T.cols.map(function (c, k) { return '<td' + cls(k) + '>' + esc((r[1] || [])[k] || '') + '</td>'; }).join('') + '</tr>'; }).join('') +
      '</tbody></table>' + (T.note ? '<p class="szt__n">' + esc(T.note) + '</p>' : '') + '</div>';
  }
  /* документи магазину (тексти з адмінки): рядки ВЕЛИКИМИ — заголовки, решта — абзаци */
  function docHtml(title, body) {
    var out = [], lines = String(body).split('\n');
    var link = function (t) { return t.replace(/https?:\/\/[^\s<]+/g, function (u) { return '<a href="' + u + '" target="_blank" rel="noopener nofollow">' + u + '</a>'; }).replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, function (m) { return '<a href="mailto:' + m + '">' + m + '</a>'; }); };
    lines.forEach(function (raw, i) {
      var t = raw.trim(); if (!t) return;
      var head = t.length <= 70 && t.indexOf(',') < 0 && !/\p{Ll}/u.test(t) && (t.match(/\p{Lu}/gu) || []).length >= 3;
      if (head && i < 3 && t.toLowerCase() === String(title).toLowerCase()) return;
      out.push(head ? '<h2>' + esc(t) + '</h2>' : '<p>' + link(esc(t)) + '</p>');
    });
    return out.join('');
  }
  function docPage(slug) {
    view.innerHTML = pageHead('…') + '<div class="card doc" id="doc"><p class="muted">Завантаження…</p></div>';
    getJ('/api/docs/' + slug).then(function (r) {
      if (!r.ok) throw 0; var h = $('.pt'); if (h) h.textContent = r.j.title; doc.title = r.j.title + ' — Ulyana';
      $('#doc').innerHTML = '<p class="muted small">Редакція від ' + new Date(r.j.updatedAt).toLocaleDateString('uk-UA') + '</p>' + docHtml(r.j.title, r.j.body);
    }).catch(function () { view.innerHTML = pageHead('Документ не знайдено') + '<div class="empty"><a class="btn" href="#/">На головну</a></div>'; });
  }
  function loadDocs() {
    return getJ('/api/docs').then(function (r) {
      DOCS = r.j.docs || []; SHOP = r.j.shop || SHOP;
      $('#footDocs').innerHTML = '<a href="#/info/sizes">Таблиця розмірів</a>' + docLinks();
      $('#footSoc').innerHTML = (SHOP.instagram ? '<a href="' + esc(SHOP.instagram) + '" target="_blank" rel="noopener" aria-label="Instagram">' + ic('ig', 20) + '</a>' : '') + (SHOP.tiktok ? '<a href="' + esc(SHOP.tiktok) + '" target="_blank" rel="noopener" aria-label="TikTok">' + ic('tt', 20) + '</a>' : '');
    }).catch(function () {});
  }
  function docLink(slug, text) { return DOCS.some(function (d) { return d.slug === slug; }) ? '<a href="#/doc/' + slug + '" target="_blank" rel="noopener">' + text + '</a>' : ''; }
  function igHandle() { var m = String(SHOP.instagram || '').match(/instagram\.com\/([A-Za-z0-9._]+)/); return m ? m[1] : 'ulyana_clothing_studio'; }   // з налаштувань, інакше — Instagram магазину

  /* ---------- оформлення ---------- */
  function offerOn(sel) {   // кошик точно такий, як у посиланні від магазину
    var o = store('ul_offer'); if (!o || !o.token || !o.items) return null;
    var got = {}; sel.forEach(function (i) { var v = vOf(byId(i.id), i); if (v) got[v.sku] = (got[v.sku] || 0) + i.qty; });
    var a = Object.keys(o.items), b = Object.keys(got); return a.length === b.length && a.every(function (k) { return got[k] === o.items[k]; }) ? o : null;
  }
  function checkout() {
    track('checkout');
    var sel = selLines(); cart = cart.filter(function (i) { return vOf(byId(i.id), i); });
    if (!sel.length) { view.innerHTML = pageHead('Оформлення') + '<div class="empty"><b>Не обрано жодної сукні</b><p class="muted">Відкрийте кошик і позначте сукні для замовлення.</p><a class="btn" href="#/">До суконь</a></div>'; return; }
    var ofr = offerOn(sel), qty = selQty(), sv = store('ul_form') || {};
    var dl = sv.delivery === 'courier' || sv.delivery === 'intl' ? sv.delivery : 'branch';
    if (dl === 'intl' && !COUNTRIES.length) dl = 'branch';
    var payFull = !!store('ul_payfull');
    var f0 = function (n, l, t, ac, ph) { return '<label data-f="' + n + '">' + l + '<input name="' + n + '" type="' + (t || 'text') + '"' + (ac ? ' autocomplete="' + ac + '"' : ' autocomplete="off"') + (ph ? ' placeholder="' + esc(ph) + '"' : '') + '></label>'; };
    view.innerHTML = pageHead('Оформлення') + (ofr ? '<p class="note-ok">Ці сукні для вас підібрав магазин. Залишилось вказати доставку й оплатити.</p>' : '') + '<div id="coBan"></div><div class="co"><form class="form" id="coForm" novalidate>' +
      '<div class="seg" role="radiogroup" aria-label="Доставка"><label><input type="radio" name="dl" value="branch"><span>Нова пошта</span></label><label><input type="radio" name="dl" value="courier"><span>Кур’єр</span></label>' + (COUNTRIES.length ? '<label><input type="radio" name="dl" value="intl"><span>За кордон</span></label>' : '') + '</div>' +
      '<div data-dl="ua"><div class="fg">' + f0('lastName', 'Прізвище', 'text', 'family-name') + f0('firstName', 'Ім’я', 'text', 'given-name') + '</div><p class="muted small">Як у документі: за ним Нова пошта видасть посилку.</p></div>' +
      '<div data-dl="intl" hidden>' + '<label data-f="country">Країна<select name="country"><option value="">Оберіть країну</option>' + COUNTRIES.map(function (c) { return '<option>' + esc(c.country) + '</option>'; }).join('') + '</select></label>' + f0('latinName', 'Ім’я та прізвище латиницею', 'text', 'name', 'Olena Petrenko') + f0('intlCity', 'Місто (латиницею)', 'text', 'address-level2', 'Berlin') + f0('address', 'Адреса (латиницею): вулиця, будинок, квартира', 'text', 'street-address') + f0('postcode', 'Поштовий індекс', 'text', 'postal-code') + '<p class="muted small">Вкажіть e-mail або український телефон — хоча б одне.</p></div>' +
      f0('phone', 'Телефон', 'tel', 'tel', '0XX XXX XX XX') + '<label data-f="email"><span>E-mail <small data-opt>(необов’язково)</small></span><input name="email" type="email" autocomplete="email" placeholder="для чека й номера накладної"></label>' +
      '<div data-dl="branch"><label data-f="np" class="nph">Відділення або поштомат Нової пошти<input name="np" autocomplete="off" placeholder="Почніть вводити: київ 2"></label><label data-f="city" hidden>Місто<input name="city" autocomplete="address-level2"></label></div>' +
      '<div data-dl="courier" hidden><label data-f="cCity" class="nph">Місто<input name="cCity" autocomplete="off" placeholder="Почніть вводити: київ"></label><label data-f="cStreet" class="nph">Вулиця<input name="cStreet" autocomplete="off" placeholder="Спершу оберіть місто"><small class="muted">Немає у підказках? Впишіть вручну — ми уточнимо адресу.</small></label><div class="fg">' + f0('house', 'Будинок') + f0('flat', 'Квартира (необов’язково)') + '</div></div>' +
      '<label>Коментар до замовлення<textarea name="note" rows="2"></textarea></label><div id="payBox"></div>' +
      (docLink('oferta', 'x') ? '<label class="agree" id="coAgree"><input type="checkbox" name="agree"> <span>Погоджуюсь з ' + docLink('oferta', 'умовами оферти') + (docLink('returns', 'x') ? ', ' + docLink('returns', 'умовами обміну') : '') + (docLink('privacy', 'x') ? ' та ' + docLink('privacy', 'політикою конфіденційності') : '') + '</span></label>' : '') +
      '<p class="err" id="coErr" role="alert" hidden></p><button class="btn btn--wide" type="submit" id="coPay">Перейти до оплати</button><p class="muted small">Оплата карткою, Apple Pay або Google Pay.' + (SHOP.hours ? ' Замовлення опрацьовуємо: ' + esc(SHOP.hours) + '.' : '') + '</p></form>' +
      '<aside class="card">' + sel.map(function (l) { var p = byId(l.id), v = vOf(p, l); return '<div class="cl__r"><img src="' + src(p.images[0], 't') + '" alt=""><div><b>' + esc(p.title) + '</b><small>' + optTxt(v) + ' · ' + l.qty + ' шт.</small></div><b>' + money(v.price * l.qty) + '</b></div>'; }).join('') + '<div id="sumBox"></div></aside></div>';
    var f = $('#coForm'), E = f.elements;
    if (E.agree) E.agree.addEventListener('change', function () { if (this.checked) $('#coAgree').classList.remove('err'); });   // поставили галочку — червоне зникає
    ['lastName', 'firstName', 'phone', 'email', 'note', 'latinName', 'intlCity', 'address', 'postcode'].forEach(function (k) { if (E[k] && sv[k]) E[k].value = sv[k]; });
    if (sv.country && E.country) E.country.value = sv.country;
    var npSel = sv.npSel || null, caddr = Object.assign({ cityRef: '', city: '', streetRef: '', street: '', house: '', flat: '' }, sv.addr || {});
    if (npSel) { E.np.value = npSel.warehouse ? npSel.city + ', ' + npSel.warehouse : (sv.np || ''); E.np.parentNode.classList.add('ok'); }
    E.cCity.value = caddr.city; E.cStreet.value = caddr.street; E.house.value = caddr.house; E.flat.value = caddr.flat;
    if (caddr.cityRef) E.cCity.parentNode.classList.add('ok'); if (caddr.streetRef) E.cStreet.parentNode.classList.add('ok');
    if (!NP_ON) { E.np.placeholder = 'Місто й номер відділення'; $('[data-f=city]', f).hidden = false; E.city.value = sv.city || ''; }
    function shipCost() { var c = COUNTRIES.filter(function (x) { return x.country === E.country.value; })[0]; return c ? c.first + c.next * Math.max(0, qty - 1) : null; }
    function setDl(v) {
      dl = v; $$('[name=dl]', f).forEach(function (x) { x.checked = x.value === v; });
      $$('[data-dl]', f).forEach(function (b) { var k = b.dataset.dl; b.hidden = !(k === v || (k === 'ua' && v !== 'intl')); });
      $('[data-opt]', f).hidden = v === 'intl'; E.phone.placeholder = v === 'intl' ? 'Український номер, необов’язково' : '0XX XXX XX XX'; drawPay();
    }
    $$('[name=dl]', f).forEach(function (x) { x.onchange = function () { setDl(x.value); }; });
    if (E.country) E.country.onchange = drawPay;
    function drawPay() {
      var t = cartTotal(), intl = dl === 'intl', ship = intl ? shipCost() : 0, multi = qty > 1, low = !ofr && t < MINO;
      var full = intl || multi || payFull || t <= PREPAY, pp = full ? t + (ship || 0) : PREPAY, cod = full ? 0 : t - PREPAY;
      var rows = '<div class="tot"><span>Сукні</span><b>' + money(t) + '</b></div>' + (intl ? '<div class="tot tot--s"><span>Доставка за кордон</span><b>' + (ship === null ? '—' : money(ship)) + '</b></div><div class="tot"><span>Разом</span><b>' + (ship === null ? '—' : money(t + ship)) + '</b></div>' : '');
      $('#sumBox').innerHTML = rows + (low ? '<p class="err">Мінімальна сума замовлення — ' + money(MINO) + '. Додайте ще на ' + money(MINO - t) + '.</p>'
        : intl ? '<p class="muted small">Оплата повністю одразу. Після зважування посилки повернемо різницю за доставку або повідомимо про доплату. Мито країни отримувача (якщо є) сплачує отримувач.</p>'
        : cod > 0 ? '<div class="tot tot--s"><span>Передоплата зараз</span><b>' + money(pp) + '</b></div><div class="tot tot--s"><span>При отриманні</span><b>' + money(cod) + '</b></div><p class="muted small">Решту й доставку за тарифами Нової пошти оплачуєте при отриманні посилки. Якщо відмовитесь від посилки на пошті, передоплата ' + money(PREPAY) + ' не повертається — вона покриває доставку в обидва боки.</p>'
        : '<p class="muted small">На Новій пошті ви оплачуєте лише доставку. Якщо відмовитесь від посилки на пошті, повернемо суму мінус ' + money(PREPAY) + ' за доставку в обидва боки.</p>');
      $('#payBox').innerHTML = !intl && !low && !multi && t > PREPAY ? '<label class="opt"><input type="radio" name="pm" value="pre"' + (full ? '' : ' checked') + '><span><b>Передоплата ' + money(PREPAY) + '</b><small>решту ' + money(t - PREPAY) + ' — при отриманні</small></span></label><label class="opt"><input type="radio" name="pm" value="full"' + (full ? ' checked' : '') + '><span><b>Уся сума — ' + money(t) + '</b><small>на пошті — лише доставка</small></span></label>'
        : !intl && multi && !low ? '<p class="muted small">Замовлення з 2 і більше суконь оплачується повністю одразу.</p>' : '';
      $$('[name=pm]', f).forEach(function (x) { x.onchange = function () { payFull = x.value === 'full'; store('ul_payfull', payFull ? 1 : 0); drawPay(); }; });
      var b = $('#coPay'); b.disabled = low || (intl && ship === null); b.textContent = low ? 'Мінімальне замовлення — ' + money(MINO) : intl && ship === null ? 'Оберіть країну' : 'Сплатити ' + money(pp);
    }
    setDl(dl);
    /* незавершена оплата того самого кошика */
    var ck = checkoutKey(sel.map(function (i) { var v = vOf(byId(i.id), i); return v ? v.sku + 'x' + i.qty : null; }).filter(Boolean)), pend = pendList().filter(function (x) { return x.key === ck; })[0];
    if (pend) { $('#coBan').innerHTML = '<div class="card">Ви не завершили оплату замовлення <b>' + esc(pend.id) + '</b>.<div class="pord__a"><a class="btn" href="#/order/' + esc(pend.id) + '">До замовлення</a><button class="btn btn--ghost" id="cancelPend">Скасувати його</button></div></div>'; $('#cancelPend').onclick = function () { cancelPending(pend, checkout); }; }
    /* підказки Нової пошти */
    function hints(inp, load, pick) {
      var box = inp.parentNode, ul = doc.createElement('ul'), tm = null, seq = 0; ul.className = 'npl'; ul.hidden = true; box.appendChild(ul);
      inp.addEventListener('input', function () { pick(null); box.classList.remove('ok'); clearTimeout(tm); var q = inp.value.trim(); if (q.length < 2) { ul.hidden = true; return; }
        tm = setTimeout(function () { var my = ++seq; load(q).then(function (items) { if (my !== seq) return;
          ul.innerHTML = items.length ? items.map(function (it, k) { return '<li><button type="button" data-k="' + k + '">' + esc(it.label) + '</button></li>'; }).join('') : '<li class="npl__e">Нічого не знайдено</li>'; ul.hidden = false;
          $$('button', ul).forEach(function (b) { b.onclick = function () { var it = items[+b.dataset.k]; if (it.type === 'city') { inp.value = it.fill; inp.focus(); inp.dispatchEvent(new Event('input')); return; } inp.value = it.label; ul.hidden = true; box.classList.remove('err'); box.classList.add('ok'); pick(it); }; });
        }).catch(function () {}); }, 250); });
      doc.addEventListener('click', function (e) { if (!box.contains(e.target)) ul.hidden = true; });
    }
    var items = function (u) { return getJ(u).then(function (r) { return r.j.items || []; }); };
    if (NP_ON) hints(E.np, function (q) { return items('/api/np/suggest?q=' + encodeURIComponent(q)); }, function (it) { npSel = it && it.warehouseRef ? { cityRef: it.cityRef, settlementRef: it.settlementRef, warehouseRef: it.warehouseRef, city: it.city, warehouse: it.warehouse } : null; });
    hints(E.cCity, function (q) { return items('/api/np/cities?q=' + encodeURIComponent(q)).then(function (l) { return l.map(function (x) { return Object.assign({ label: x.city + (x.area ? ', ' + x.area : '') }, x); }); }); }, function (it) {
      caddr.cityRef = it ? it.cityRef : ''; caddr.city = it ? it.city : ''; if (it) { E.cCity.value = it.city; caddr.streetRef = ''; caddr.street = ''; E.cStreet.value = ''; E.cStreet.placeholder = 'Почніть вводити назву вулиці'; E.cStreet.focus(); } });
    hints(E.cStreet, function (q) { return caddr.cityRef ? items('/api/np/streets?cityRef=' + caddr.cityRef + '&q=' + encodeURIComponent(q)).then(function (l) { return l.map(function (x) { return { label: x.name, ref: x.ref }; }); }) : Promise.resolve([]); }, function (it) { caddr.streetRef = it ? it.ref : ''; caddr.street = it ? it.label : ''; if (it) E.house.focus(); });
    E.cStreet.addEventListener('input', function () { if (E.cStreet.value.trim() !== caddr.street) caddr.streetRef = ''; });
    function err(t) { var e = $('#coErr'); e.textContent = t; e.hidden = !t; }
    function mark(n) { var el = $('[data-f="' + n + '"]', f); if (el) el.classList.add('err'); }
    f.onsubmit = function (e) {
      e.preventDefault(); $$('.err', f).forEach(function (x) { if (x.dataset && x.dataset.f) x.classList.remove('err'); }); err('');
      var intl = dl === 'intl', bad = null;
      if (intl) {
        if (!E.country.value) bad = ['country', 'Оберіть країну'];
        else if (!/^[A-Za-z][A-Za-z' .-]+ [A-Za-z][A-Za-z' .-]+$/.test(E.latinName.value.trim())) bad = ['latinName', 'Вкажіть ім’я та прізвище латиницею'];
        else if (!E.intlCity.value.trim()) bad = ['intlCity', 'Вкажіть місто'];
        else if (E.address.value.trim().length < 5) bad = ['address', 'Вкажіть адресу'];
        else if (!E.postcode.value.trim()) bad = ['postcode', 'Вкажіть поштовий індекс'];
        else if (!E.phone.value.trim() && !E.email.value.trim()) bad = ['email', 'Вкажіть e-mail або український телефон'];
      } else {
        if (!E.lastName.value.trim()) bad = ['lastName', 'Вкажіть прізвище'];
        else if (!E.firstName.value.trim()) bad = ['firstName', 'Вкажіть ім’я'];
        else if (E.phone.value.replace(/\D/g, '').length < 9) bad = ['phone', 'Перевірте номер мобільного: 0XX XXX XX XX'];
        else if (dl === 'courier') {
          caddr.house = E.house.value.trim(); caddr.flat = E.flat.value.trim();
          if (!caddr.cityRef) bad = ['cCity', 'Оберіть місто зі списку підказок'];
          else if ((caddr.street = caddr.streetRef ? caddr.street : E.cStreet.value.trim()).length < 2) bad = ['cStreet', 'Вкажіть вулицю'];
          else if (!/^\d/.test(caddr.house)) bad = ['house', 'Вкажіть номер будинку'];
        } else if (NP_ON && !npSel) bad = ['np', 'Оберіть відділення зі списку підказок'];
        else if (!NP_ON && (!E.np.value.trim() || !E.city.value.trim())) bad = [E.city.value.trim() ? 'np' : 'city', 'Вкажіть місто й відділення'];
      }
      if (!bad && E.agree && !E.agree.checked) bad = ['agree', 'Підтвердіть, що погоджуєтесь з умовами оферти'];
      if (bad) { if (bad[0] === 'agree') $('#coAgree').classList.add('err'); else mark(bad[0]); var inp = E[bad[0]]; if (inp && inp.focus) inp.focus(); err(bad[1]); return; }
      var its = selLines().map(function (i) { var v = vOf(byId(i.id), i); return v ? { sku: v.sku, qty: i.qty } : null; }).filter(Boolean);
      var skus = its.map(function (i) { return i.sku; }), key = checkoutKey(its.map(function (i) { return i.sku + 'x' + i.qty; }));
      var cust = { lastName: E.lastName.value, firstName: E.firstName.value, phone: E.phone.value, email: E.email.value, note: E.note.value, delivery: dl,
        npSel: npSel, city: npSel ? npSel.city : E.city.value, np: npSel ? npSel.warehouse : E.np.value, addr: caddr,
        country: E.country ? E.country.value : '', latinName: E.latinName.value, intlCity: E.intlCity.value, address: E.address.value, postcode: E.postcode.value };
      store('ul_form', Object.assign({}, cust, { addr: caddr }));
      var b = $('#coPay'); b.disabled = true; b.textContent = 'Переходимо до оплати…';
      postJ('/api/orders', { key: key, client: cid(), items: its, offer: ofr ? ofr.token : undefined, expectTotal: cartTotal(), payFull: payFull || qty > 1, agree: !!(E.agree && E.agree.checked), customer: cust }).then(function (r) {
        if (r.status === 201) { addPend({ id: r.j.id, secret: r.j.secret, key: key, skus: skus }); addMy(r.j.id, r.j.secret); if (r.j.paymentUrl) location.href = r.j.paymentUrl; else location.hash = '#/order/' + r.j.id; return; }
        var er = r.j.error || {};
        if (r.status === 409 && er.code === 'already_paid') { location.hash = '#/order/' + er.details.id; return; }
        if (r.status === 409 && er.code === 'out_of_stock') {
          (er.details || []).forEach(function (d) { cart = cart.map(function (c) { var v = vOf(byId(c.id), c); if (v && v.sku === d.sku) c.qty = Math.min(c.qty, d.available); return c; }).filter(function (c) { return c.qty > 0; }); }); saveCart();
          var m = 'На жаль, ' + (er.details || []).map(function (d) { return '«' + d.title + (d.size ? ', ' + d.size : '') + '» (є: ' + d.available + ')'; }).join('; ') + ' — вже немає в потрібній кількості.';
          loadCatalog().then(function () { if (!selLines().length) { view.innerHTML = pageHead('Сукню щойно купили') + '<div class="empty"><p>' + esc(m) + '</p><a class="btn" href="#/">До суконь</a></div>'; return; } checkout(); var e2 = $('#coErr'); e2.textContent = m + ' Ми оновили кошик — перевірте й підтвердіть ще раз.'; e2.hidden = false; });
          return;
        }
        if (r.status === 409 && er.code === 'price_changed') { loadCatalog().then(function () { checkout(); var e2 = $('#coErr'); e2.textContent = 'Ціна щойно змінилась. Нова сума: ' + money(er.details.total) + '. Перевірте й підтвердіть ще раз.'; e2.hidden = false; }); return; }
        if (r.status === 422 && er.details) {
          if (er.details.agree && !E.agree) { loadDocs().then(function () { checkout(); var e2 = $('#coErr'); e2.textContent = 'Ми оновили умови магазину. Ознайомтесь і підтвердіть ще раз.'; e2.hidden = false; }); return; }
          var map = { name: ['lastName', 'firstName'], city: dl === 'courier' ? ['cCity'] : ['np'], street: ['cStreet'] };
          Object.keys(er.details).forEach(function (k) { (map[k] || [k]).forEach(mark); if (k === 'agree') $('#coAgree').classList.add('err'); });
          err(Object.keys(er.details).map(function (k) { return er.details[k]; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join('. '));
        } else { if (/^offer_/.test(er.code || '')) { try { localStorage.removeItem('ul_offer'); } catch (e2) {} } err(er.message || 'Не вдалося оформити замовлення. Спробуйте пізніше'); }
        b.disabled = false; drawPay();
      }).catch(function () { err('Немає зв’язку із сервером. Спробуйте ще раз'); b.disabled = false; drawPay(); });
    };
  }

  /* ---------- сторінка замовлення: повернення з оплати, статус, шлях посилки ---------- */
  var orderTimer = null;
  function itemsHtml(items) {
    return '<div class="cl">' + (items || []).map(function (i) {
      var img = i.image ? '<img src="' + src(i.image, 't') + '" alt="">' : '<span class="cl__ph"></span>';
      return '<div class="cl__r">' + (i.handle ? '<a href="#/p/' + esc(i.handle) + '">' + img + '</a>' : img) + '<div><b>' + esc(i.title) + '</b><small>' + [optTxt(i), i.qty + ' шт.'].filter(Boolean).join(' · ') + '</small></div><b>' + money(i.price * i.qty) + '</b></div>';
    }).join('') + '</div>';
  }
  function exchHtml(o) {
    if (!o.returns || !o.returns.length) return '';
    return o.returns.map(function (r) {
      var t = r.status === 'exchanged' ? 'Обмін: сукню отримали, відправляємо вам іншу новою посилкою'
        : r.status === 'rejected' ? 'Обмін відхилено' + (r.adminNote ? ': ' + esc(r.adminNote) : '')
        : r.status === 'refunded' ? 'Кошти повернено' + (r.refund != null ? ' (' + money(r.refund) + ')' : '')
        : r.status === 'received' ? 'Посилку отримали — оглядаємо сукню й готуємо обмін'
        : r.ttn ? 'Накладна для повернення: <b>' + esc(r.ttn) + '</b>. Вкладіть сукню й здайте посилку в будь-якому відділенні Нової пошти' + (r.npTtnStatus ? ' · ' + esc(r.npTtnStatus) : '')
        : r.npNumber ? 'Заявку № ' + esc(r.npNumber) + ' створено в Новій пошті. Номер накладної з’явиться тут найближчим часом'
        : 'Заявку на обмін прийнято. Номер накладної для відправлення з’явиться тут найближчим часом';
      return '<div class="card exch"><p class="muted small">Обмін · ' + (r.items.length ? r.items.map(function (i) { return esc(i.title) + (i.size ? ' (' + esc(i.size) + ')' : '') + ' × ' + i.qty; }).join(', ') : 'оформлено у відділенні') + '</p><p>' + t + '</p></div>';
    }).join('');
  }
  function trackHtml(o) {
    if (!o.track || !o.track.events || !o.track.events.length) return '';
    var ev = o.track.events;
    return '<div class="card trk"><div class="ord"><b>' + (o.track.delivered ? 'Посилку отримано' : 'Де посилка') + '</b>' + (o.track.eta && !o.track.delivered ? '<span class="muted small">Очікується: ' + esc(String(o.track.eta).replace(/(\d{1,2}:\d{2}):\d{2}/, '$1')) + '</span>' : '') + '</div><ol>' +
      ev.slice().reverse().map(function (e, i) { var d = new Date(e.at); return '<li' + (i ? '' : ' class="on"') + '><span>' + esc(e.status) + (e.place ? '<small>' + esc(e.place) + '</small>' : '') + '</span><time>' + d.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }) + '</time></li>'; }).join('') + '</ol></div>';
  }
  function orderPage(id) {
    clearTimeout(orderTimer); view.innerHTML = pageHead('Замовлення ' + esc(id)) + '<div id="ord"><p class="muted">Перевіряємо статус замовлення…</p></div>';
    var tries = 0, sig = '';
    function draw(o) {
      if (['paid', 'receipt_done', 'shipped', 'needs_attention'].indexOf(o.status) >= 0) settleOrder(o.id); else if (o.status === 'expired' || o.status === 'cancelled') removePend(o.id);
      var ns = JSON.stringify([o.status, o.payment, o.issue, o.paymentUrl, o.ttn, o.total, o.items.length, o.returns, !!o.returnable, o.track]); if (ns === sig) return; sig = ns;
      var cod = o.cod > 0, st = o.status, head, body = '', items = itemsHtml(o.items) + (o.ship > 0 ? '<div class="tot tot--s"><span>Доставка за кордон</span><b>' + money(o.ship) + '</b></div>' : '') + '<div class="tot"><span>Разом</span><b>' + money(o.total) + '</b></div>';
      if (st === 'paid' || st === 'receipt_done') { head = cod ? 'Дякуємо! Передоплату отримано' : 'Дякуємо! Оплату отримано'; body = '<p>Ми готуємо посилку й надішлемо її Новою поштою.' + (cod ? ' Решту <b>' + money(o.cod) + '</b> і доставку ви оплачуєте при отриманні.' : '') + '</p>' + trackHtml(o) + items; }
      else if (st === 'shipped') { head = o.delivered ? 'Посилку отримано' : 'Замовлення відправлено'; body = (o.ttn ? '<p>Номер накладної: <b>' + esc(o.ttn) + '</b>.' + (cod && !o.delivered ? ' При отриманні: <b>' + money(o.cod) + '</b> + доставка.' : '') + '</p>' : '') + trackHtml(o) + items + exchHtml(o) + (o.returnable ? '<a class="btn btn--ghost btn--wide" href="#/return/' + esc(o.id) + '">Обміняти сукню</a>' : o.returnAfterDelivery ? '<p class="muted small">Обмін можна оформити, коли отримаєте посилку.</p>' : ''); }
      else if (st === 'refunded') { head = 'Кошти повернено'; body = '<p>Кошти за замовлення повернено на вашу картку. Строк зарахування залежить від вашого банку.</p>' + items; }
      else if (o.issue === 'refused') { head = 'Ви відмовились від посилки'; body = '<p>Посилку повертають нам. ' + (!(o.refundOnRefuse > 0) ? 'Передоплата покриває доставку в обидва боки і не повертається.' : 'Коли посилка повернеться, ми повернемо ' + money(o.refundOnRefuse) + ' — сума мінус ' + money(o.refuseFee) + ' за доставку.') + ' Якщо це сталося помилково — напишіть нам.</p>' + items; }
      else if (st === 'needs_attention' && o.issue === 'no_stock') { head = 'Сукню купили, поки йшла оплата'; body = '<p>На жаль, поки банк проводив оплату, цю сукню купив інший покупець. Ми повернемо ' + money(o.prepay) + ' на вашу картку найближчим часом і напишемо вам. Вибачте за незручність.</p>' + items; }
      else if (st === 'needs_attention') { head = 'Оплату отримано'; body = '<p>У замовлення виникло невелике питання — ми зв’яжемося з вами найближчим часом.</p>' + items; }
      else if (st === 'expired' || st === 'cancelled') { head = 'Замовлення не оформлено'; body = '<p>Замовлення не оплачено або скасовано. Якщо ви вже заплатили — напишіть нам, указавши номер <b>' + esc(o.id) + '</b>.</p><a class="btn btn--wide" href="#/">До суконь</a>'; }
      else if (o.payment === 'processing') { head = 'Банк обробляє оплату'; body = '<p>Зазвичай це кілька хвилин — сторінка оновиться сама. Не оплачуйте вдруге.</p>' + items; }
      else { head = o.payment === 'failed' ? 'Банк не провів оплату' : 'Очікуємо оплату'; body = (o.payment === 'failed' ? '<p class="err">Оплата не пройшла: гроші не списано. Спробуйте ще раз — можна іншою карткою.</p>' : '') + (cod ? '<p>Передоплата зараз: <b>' + money(o.prepay) + '</b>, решта <b>' + money(o.cod) + '</b> — при отриманні.</p>' : '') + items +
        (o.paymentUrl ? '<a class="btn btn--wide" href="' + esc(o.paymentUrl) + '">' + (cod ? 'Сплатити передоплату ' + money(o.prepay) : 'Оплатити ' + money(o.prepay || o.total)) + '</a>' : '') + '<button class="btn btn--ghost btn--wide" id="newpay">Нове посилання на оплату</button><button class="lnk" id="cancelord">Скасувати замовлення</button><p class="err" id="payerr" role="alert"></p>'; }
      $('.pt').textContent = head;
      $('#ord').innerHTML = '<p class="muted small">Замовлення ' + esc(o.id) + '</p>' + body + '<a class="acc__row" href="#" data-go="consult">Є питання щодо замовлення? Напишіть нам ' + ic('chat', 18) + '</a>';
      var co = $('#cancelord'); if (co) co.onclick = function () { var p = pendById(o.id); if (!p) { $('#payerr').textContent = 'Скасувати можна з того пристрою, де оформлено замовлення'; return; } cancelPending(p, function () { location.hash = '#/'; }); };
      var np = $('#newpay'); if (np) np.onclick = function () { var mine = myById(o.id); if (!mine) { $('#payerr').textContent = 'Нове посилання можна створити з того пристрою, де оформлено замовлення'; return; } np.disabled = true;
        postJ('/api/orders/' + o.id + '/pay', { secret: mine.secret }).then(function (x) { if (x.ok && x.j.paymentUrl) location.href = x.j.paymentUrl; else { $('#payerr').textContent = (x.j.error && x.j.error.message) || 'Не вдалося створити посилання'; np.disabled = false; if (x.j.error && x.j.error.code === 'already_paid') { sig = ''; load(); } } }).catch(function () { $('#payerr').textContent = 'Немає зв’язку із сервером'; np.disabled = false; }); };
    }
    function load() {
      if (!/^#\/order\//.test(location.hash)) return;
      var mine = myById(id);
      (mine ? postJ('/api/my/orders', { orders: [mine] }).then(function (r) { if (!r.ok) throw r.status; return r.j.orders[0] || getJ('/api/orders/' + id).then(function (x) { if (!x.ok) throw x.status; return x.j; }); })
        : getJ('/api/orders/' + id).then(function (x) { if (!x.ok) throw x.status; return x.j; }))
        .then(function (o) { draw(o); if (o.status === 'pending_payment' && ++tries < 80) orderTimer = setTimeout(load, 2500); })
        .catch(function (s) { if (s === 404) view.innerHTML = pageHead('Замовлення не знайдено') + '<div class="empty"><a class="btn" href="#/">До суконь</a></div>'; else orderTimer = setTimeout(load, 4000); });
    }
    load();
  }

  /* ---------- мої замовлення (з цього браузера + знайти за номером і телефоном) ---------- */
  var ST = { pending_payment: 'Очікує оплати', paid: 'Оплачено, готуємо посилку', receipt_done: 'Оплачено, готуємо посилку', shipped: 'Відправлено', needs_attention: 'Оплачено, ми зв’яжемося з вами', expired: 'Не оплачено', cancelled: 'Скасовано', refunded: 'Кошти повернено' };
  function ordersPage() {
    var l = myList(), find = '<details class="card"><summary>Замовлення з іншого пристрою?</summary><form id="myFind" class="form" novalidate><input name="id" placeholder="Номер, напр. UL-AB12CD34" autocomplete="off" autocapitalize="characters"><input name="phone" type="tel" placeholder="Телефон із замовлення" autocomplete="tel"><button class="btn" type="submit">Знайти</button><p class="err" id="myFindErr" role="alert"></p></form></details>';
    view.innerHTML = pageHead('Мої замовлення') + '<div id="myBox">' + (l.length ? '<p class="muted">Завантажуємо…</p>' : '<div class="empty">' + ic('box', 36) + '<b>Тут з’являться ваші замовлення</b></div>') + '</div>' + find;
    bindFind();
    if (!l.length) return;
    postJ('/api/my/orders', { orders: l.map(function (x) { return { id: x.id, secret: x.secret }; }) }).then(function (r) {
      var now = Date.now(), list = (r.j.orders || []).filter(function (o) { return !((o.status === 'expired' || o.status === 'cancelled') && now - o.createdAt > 3 * 864e5); });
      $('#myBox').innerHTML = list.length ? list.map(function (o) {
        return '<div class="card myo' + (o.status === 'expired' || o.status === 'cancelled' ? ' is-faded' : '') + '"><div class="ord"><b>' + esc(o.id) + '</b><span class="muted">' + new Date(o.createdAt).toLocaleDateString('uk-UA', { day: 'numeric', month: 'long' }) + '</span></div><p class="ord__s">' + esc(o.status === 'shipped' && o.delivered ? 'Отримано' : ST[o.status] || o.status) + (o.ttn ? ' · ТТН ' + esc(o.ttn) : '') + '</p>' +
          itemsHtml(o.items) + (o.ship > 0 ? '<div class="tot tot--s"><span>Доставка за кордон</span><b>' + money(o.ship) + '</b></div>' : '') + '<div class="tot tot--s"><span>Разом</span><b>' + money(o.total) + '</b></div>' + (o.cod > 0 ? '<p class="muted small">Передоплата ' + money(o.prepay) + ' · ' + (o.delivered ? 'при отриманні сплачено ' : 'при отриманні ') + money(o.cod) + '</p>' : '') + exchHtml(o) +
          '<div class="pord__a">' + (o.status === 'pending_payment' ? '<a class="btn" href="#/order/' + esc(o.id) + '">Оплатити</a>' : '') + (o.returnable ? '<a class="btn btn--ghost" href="#/return/' + esc(o.id) + '">Обміняти</a>' : '') + '<a class="btn btn--ghost" href="#/order/' + esc(o.id) + '">Детальніше</a></div></div>';
      }).join('') : '<div class="empty">' + ic('box', 36) + '<b>Тут з’являться ваші замовлення</b></div>';
    }).catch(function () { $('#myBox').innerHTML = '<p class="err">Не вдалося завантажити замовлення. Перевірте зв’язок.</p>'; });
  }
  function bindFind() {
    var f = $('#myFind'); if (!f) return;
    f.onsubmit = function (e) {
      e.preventDefault(); var er = $('#myFindErr'), b = f.querySelector('button'); er.textContent = '';
      var id = f.elements.id.value.trim().toUpperCase().replace(/\s+/g, ''); if (/^[A-Z0-9]{8}$/.test(id)) id = 'UL-' + id;
      if (!/^UL-[A-Z0-9]{8}$/.test(id)) { er.textContent = 'Номер замовлення має вигляд UL-AB12CD34'; return; }
      if (f.elements.phone.value.replace(/\D/g, '').length < 9) { er.textContent = 'Вкажіть телефон, який ви вводили в замовленні'; return; }
      b.disabled = true;
      postJ('/api/my/find', { id: id, phone: f.elements.phone.value }).then(function (x) { if (x.ok) { addMy(x.j.id, x.j.secret); ordersPage(); } else { er.textContent = (x.j.error && x.j.error.message) || 'Не знайдено'; b.disabled = false; } }).catch(function () { er.textContent = 'Немає зв’язку із сервером'; b.disabled = false; });
    };
  }

  /* ---------- обмін сукні (замість повернення грошей) ---------- */
  var REASONS = [['size', 'Не підійшов розмір'], ['like', 'Хочу іншу сукню'], ['defect', 'Брак або пошкодження'], ['wrong', 'Надіслали не ту сукню'], ['other', 'Інша причина']];
  function exchangePage(id) {
    var mine = myById(id);
    if (!mine) { view.innerHTML = pageHead('Обмін') + '<div class="card"><p>Обмін оформлюється з пристрою, де зроблено замовлення, або додайте замовлення в «Моїх замовленнях» за номером і телефоном.</p></div><a class="btn btn--wide" href="#/orders">Мої замовлення</a>'; return; }
    view.innerHTML = pageHead('Обмін сукні') + '<div id="rt"><p class="muted">Завантажуємо…</p></div>';
    postJ('/api/my/orders', { orders: [mine] }).then(function (r) {
      var o = r.j.orders && r.j.orders[0], box = $('#rt'); if (!box) return;
      if (!o || !o.returnable) { box.innerHTML = '<div class="card"><p>' + (o && o.returnAfterDelivery ? 'Обмін можна оформити, коли ви отримаєте посилку у відділенні Нової пошти.' : o && o.status !== 'shipped' ? 'Обмін можна оформити, коли замовлення буде відправлено.' : 'Строк обміну минув, сукні вже обміняно, або це замовлення за кордон (без обміну). Якщо щось не так — напишіть нам.') + '</p></div><a class="btn btn--wide" href="#/order/' + esc(id) + '">До замовлення</a>'; return; }
      var sel = {}, reason = '', note = '';
      function draw() {
        var allowNo = reason === 'defect' || reason === 'wrong';
        box.innerHTML = '<p class="muted">Протягом 14 днів з отримання сукню можна обміняти на інший розмір або іншу модель. Без слідів носіння, з бирками й упаковкою.</p><form class="form" id="rtForm" novalidate><p class="dr__s">Що обмінюєте</p>' +
          o.returnable.items.map(function (i) {
            var off = i.left < 1 || (i.noReturn && !allowNo), q = sel[i.idx] || 0, img = i.image ? '<img src="' + src(i.image, 't') + '" alt="">' : '<span class="cl__ph"></span>';
            return '<div class="cl__r' + (off ? ' is-faded' : '') + '">' + img + '<div><b>' + esc(i.title) + '</b><small>' + [optTxt(i), money(i.price)].filter(Boolean).join(' · ') + (i.noReturn ? ' · обмін лише за брак чи нашу помилку' : '') + '</small></div>' +
              (off ? '<span></span>' : i.left > 1 ? '<div class="step"><button type="button" data-rq="-1" data-i="' + i.idx + '">' + ic('minus', 15) + '</button><span>' + q + '</span><button type="button" data-rq="1" data-i="' + i.idx + '">' + ic('plus', 15) + '</button></div>' : '<input type="checkbox" class="cl__c" data-rc="' + i.idx + '"' + (q ? ' checked' : '') + ' aria-label="Обміняти">') + '</div>';
          }).join('') +
          '<p class="dr__s">Причина</p><div class="fchips">' + REASONS.map(function (x) { return '<a href="#" class="' + (reason === x[0] ? 'on' : '') + '" data-rr="' + x[0] + '">' + x[1] + '</a>'; }).join('') + '</div>' +
          '<label data-f="note">На що обміняти<textarea name="note" rows="2" maxlength="500" placeholder="Наприклад: ця ж сукня, розмір M; або модель «…»">' + esc(note) + '</textarea></label>' +
          '<div class="card"><p><b>Як це працює</b></p><p class="muted small">1. Оформіть обмін тут. 2. Нова пошта створить накладну — вкладіть сукню й здайте посилку в будь-якому відділенні. 3. Ми отримаємо й перевіримо сукню та відправимо нову. Якщо нова дорожча — доплатите різницю, якщо дешевша — повернемо різницю. Доставку обміну оплачує покупець, крім браку чи нашої помилки.</p></div>' +
          '<p class="err" id="rtErr" role="alert" hidden></p><button class="btn btn--wide" type="submit">Оформити обмін</button></form>';
        var keep = function () { var t = $('#rtForm textarea'); if (t) note = t.value; };
        $$('[data-rq]', box).forEach(function (b) { b.onclick = function () { keep(); var i = +b.dataset.i, it = o.returnable.items.filter(function (x) { return x.idx === i; })[0]; sel[i] = Math.max(0, Math.min(it.left, (sel[i] || 0) + (+b.dataset.rq))); draw(); }; });
        $$('[data-rc]', box).forEach(function (c) { c.onchange = function () { keep(); sel[+c.dataset.rc] = c.checked ? 1 : 0; draw(); }; });
        $$('[data-rr]', box).forEach(function (a) { a.onclick = function (e) { e.preventDefault(); keep(); reason = a.dataset.rr; if (!(reason === 'defect' || reason === 'wrong')) o.returnable.items.forEach(function (i) { if (i.noReturn) sel[i.idx] = 0; }); draw(); }; });
        $('#rtForm').onsubmit = function (e) {
          e.preventDefault(); keep(); var er = $('#rtErr'), b = e.target.querySelector('[type=submit]'), show = function (t) { er.textContent = t; er.hidden = false; };
          var items = Object.keys(sel).filter(function (k) { return sel[k] > 0; }).map(function (k) { return { idx: +k, qty: sel[k] }; });
          if (!items.length) return show('Позначте сукні, які хочете обміняти'); if (!reason) return show('Оберіть причину'); if (note.trim().length < 2) return show('Напишіть, на що обміняти');
          b.disabled = true; b.textContent = 'Оформлюємо…';
          postJ('/api/my/returns', { id: mine.id, secret: mine.secret, items: items, reason: reason, note: note }).then(function (x) {
            if (!x.ok) { show((x.j.error && x.j.error.message) || 'Не вдалося оформити обмін'); b.disabled = false; b.textContent = 'Оформити обмін'; return; }
            var last = x.j.order.returns[x.j.order.returns.length - 1]; $('.pt').textContent = 'Заявку на обмін прийнято';
            box.innerHTML = exchHtml({ returns: [last] }) + '<p>Статус обміну завжди видно в «Моїх замовленнях».</p><a class="btn btn--wide" href="#/order/' + esc(o.id) + '">До замовлення</a>'; window.scrollTo(0, 0);
          }).catch(function () { show('Немає зв’язку із сервером'); b.disabled = false; b.textContent = 'Оформити обмін'; });
        };
      }
      draw();
    }).catch(function () { $('#rt').innerHTML = '<p class="err">Не вдалося завантажити замовлення. Спробуйте оновити сторінку.</p>'; });
  }

  /* ---------- посилання від магазину: кошик (Direct) і оплата на довільну суму ---------- */
  function offerPage(token) {
    view.innerHTML = '<div class="empty"><p class="muted">Відкриваємо ваше замовлення…</p></div>';
    var fail = function (t, txt) { view.innerHTML = pageHead(esc(t)) + '<div class="card"><p>' + esc(txt) + '</p></div>' + (SHOP.instagram ? '<a class="btn btn--wide" href="' + esc(SHOP.instagram) + '" target="_blank" rel="noopener">Написати нам в Instagram</a>' : '<a class="btn btn--wide" href="#/">До суконь</a>'); };
    getJ('/api/offers/' + encodeURIComponent(token)).then(function (r) {
      if (r.status !== 200) { var er = r.j.error || {}; try { localStorage.removeItem('ul_offer'); } catch (e) {} return fail(er.code === 'offer_used' ? 'Це замовлення вже оплачено' : 'Посилання не діє', er.code === 'offer_used' ? 'Дякуємо! Ми вже готуємо посилку. Статус — у «Моїх замовленнях».' : (er.message || 'Напишіть нам — надішлемо нове посилання.')); }
      var o = r.j, items = {}, add = [];
      for (var k = 0; k < o.items.length; k++) { var it = o.items[k], p = byId(it.productId), v = p && p.variants.filter(function (x) { return x.sku === it.sku; })[0];
        if (!p || !v) return fail('Сукня недоступна', 'Одна із суконь у посиланні вже не продається. Напишіть нам — підберемо заміну.');
        items[it.sku] = it.qty; add.push({ id: p.id, v: v.sku, qty: it.qty, sel: true }); }
      cart.forEach(function (c) { c.sel = false; });
      add.forEach(function (a) { var ex = cart.filter(function (c) { return c.id === a.id && c.v === a.v; })[0]; if (ex) { ex.qty = a.qty; ex.sel = true; } else cart.push(a); });
      saveCart(); store('ul_offer', { token: o.token, items: items }); location.replace('#/checkout');
    }).catch(function () { fail('Не вдалося відкрити замовлення', 'Перевірте інтернет і спробуйте ще раз.'); });
  }
  function payLinkPage(token) {
    clearTimeout(orderTimer); view.innerHTML = '<div class="empty"><p class="muted">Відкриваємо оплату…</p></div>';
    var url = '/api/paylinks/' + encodeURIComponent(token);
    var msg = function (t, txt) { view.innerHTML = pageHead(esc(t)) + '<div class="card"><p>' + esc(txt) + '</p></div>'; };
    getJ(url).then(function (r) {
      if (r.status !== 200) return msg('Посилання не діє', (r.j.error && r.j.error.message) || 'Напишіть нам — надішлемо нове посилання.');
      var o = r.j;
      if (o.state === 'paid') return msg('Оплату отримано', 'Дякуємо! Ми отримали ' + money(o.amount) + ' — «' + o.note + '».');
      if (o.state === 'processing') { msg('Банк обробляє оплату', 'Зазвичай це кілька хвилин. Сторінка оновиться сама.'); orderTimer = setTimeout(function () { if (location.hash.indexOf(token) > -1) payLinkPage(token); }, 5000); return; }
      if (o.state !== 'open') return msg('Посилання не діє', o.state === 'expired' ? 'Термін дії посилання минув. Напишіть нам — надішлемо нове.' : 'Це посилання скасовано. Напишіть нам — надішлемо нове.');
      var T = { name: ['text', 'name', 'Прізвище та ім’я'], phone: ['tel', 'tel', '0XX XXX XX XX'], email: ['email', 'email', ''], np: ['text', 'off', 'Київ, відділення №25'], address: ['text', 'street-address', 'Місто, вулиця, будинок, квартира'] };
      view.innerHTML = pageHead('Оплата') + '<form class="form" id="plForm" novalidate><div class="card"><p>' + esc(o.note) + '</p><div class="tot"><span>До сплати</span><b>' + money(o.amount) + '</b></div></div>' +
        o.fields.map(function (fl) { var t = T[fl.name] || ['text', 'off', '']; return '<label data-f="' + fl.name + '">' + esc(fl.label) + '<input name="' + fl.name + '" type="' + t[0] + '" autocomplete="' + t[1] + '"' + (t[2] ? ' placeholder="' + esc(t[2]) + '"' : '') + '></label>'; }).join('') +
        (docLink('oferta', 'x') ? '<label class="agree" id="plAgree"><input type="checkbox" name="agree"> <span>Погоджуюсь з ' + docLink('oferta', 'умовами оферти') + (docLink('privacy', 'x') ? ' та ' + docLink('privacy', 'політикою конфіденційності') : '') + '</span></label>' : '') +
        '<p class="err" id="plErr" role="alert" hidden></p><button class="btn btn--wide" type="submit">Оплатити ' + money(o.amount) + '</button><p class="muted small">Оплата карткою, Apple Pay або Google Pay.</p></form>';
      var f = $('#plForm'), show = function (t) { var e = $('#plErr'); e.textContent = t; e.hidden = !t; };
      f.onsubmit = function (e) {
        e.preventDefault(); $$('[data-f].err, .agree.err', f).forEach(function (x) { x.classList.remove('err'); }); show('');
        var body = { agree: f.elements.agree ? f.elements.agree.checked : undefined }; o.fields.forEach(function (x) { body[x.name] = f.elements[x.name].value.trim(); });
        var b = f.querySelector('[type=submit]'); b.disabled = true;
        postJ(url + '/pay', body).then(function (r2) {
          if (r2.status === 200 && r2.j.paymentUrl) { location.href = r2.j.paymentUrl; return; }
          b.disabled = false; var er = r2.j.error || {};
          if (er.details) { Object.keys(er.details).forEach(function (k) { var el = k === 'agree' ? $('#plAgree') : $('[data-f="' + k + '"]', f); if (el) el.classList.add('err'); }); show(er.details[Object.keys(er.details)[0]]); }
          else if (er.code === 'already_paid' || /^paylink_/.test(er.code || '')) payLinkPage(token); else show(er.message || 'Не вдалося перейти до оплати. Спробуйте ще раз.');
        }).catch(function () { b.disabled = false; show('Перевірте інтернет і спробуйте ще раз.'); });
      };
    }).catch(function () { msg('Не вдалося відкрити оплату', 'Перевірте інтернет і спробуйте ще раз.'); });
  }

  /* ---------- консультація: Instagram Direct або чат на сайті (справжній, з відповідями магазину) ---------- */
  var chat = { msgs: [], last: 0, unread: 0, timer: null, on: false, busy: false };
  var chatH = function () { return { 'X-Ul-Client': cid() }; };
  function drawConsult(mode) {
    var p = curP && /^#\/p\//.test(location.hash) ? curP : null, el = $('#consult'), h = igHandle();
    if (mode === 'pick' && !h) mode = 'chat';
    var mini = p ? '<div class="cl__r cs__p"><img src="' + src(p.images[0], 't') + '" alt=""><div><b>' + esc(p.title) + '</b></div><b>' + money(p.price) + '</b></div>' : '';
    if (mode === 'pick') {
      el.innerHTML = '<div class="dr__h"><b>Консультація</b><button class="ib" data-x aria-label="Закрити">' + ic('x') + '</button></div><div class="dr__b">' + mini +
        '<p class="cs__t">Як вам зручніше поставити питання?</p>' +
        '<a class="cs__o" href="https://ig.me/m/' + esc(h) + '" target="_blank" rel="noopener">' + ic('ig', 24) + '<span><b>Написати в Instagram</b><small>Відкриємо наш Direct @' + esc(h) + '.</small></span></a>' +
        '<button class="cs__o" data-chat>' + ic('chat', 24) + '<span><b>Чат на сайті</b><small>' + (p ? 'Питання про цю сукню вже буде в полі вводу. ' : '') + (SHOP.hours ? 'Відповідаємо: ' + esc(SHOP.hours) + '.' : 'Відповідаємо в робочий час.') + '</small></span></button></div>';
      $('[data-chat]', el).onclick = function () { drawConsult('chat'); chatStart(); var i = $('#consult textarea'); if (p && i && !i.value) i.value = 'Питання про ' + p.title + ': '; if (i) i.focus(); };
    } else {
      el.innerHTML = '<div class="dr__h">' + (h ? '<button class="ib" data-back aria-label="Назад">' + ic('back') + '</button>' : '') + '<b>Чат з Ulyana</b><button class="ib" data-x aria-label="Закрити">' + ic('x') + '</button></div>' +
        '<div class="dr__b cs__m" id="chatMsgs" aria-live="polite"></div><form class="cs__f" id="chatForm"><textarea rows="1" maxlength="1000" placeholder="Ваше питання…" aria-label="Повідомлення"></textarea><button class="ib" aria-label="Надіслати">' + ic('send') + '</button></form><p class="err cs__e" id="chatErr" hidden></p>';
      var bk = $('[data-back]', el); if (bk) bk.onclick = function () { chatStop(); drawConsult('pick'); };
      var ta = $('textarea', el); ta.oninput = function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 120) + 'px'; };
      ta.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) { e.preventDefault(); $('#chatForm').requestSubmit(); } };
      $('#chatForm').onsubmit = chatSend; drawChat();
    }
    $$('[data-x]', el).forEach(function (b) { b.onclick = close; });
  }
  function timeOf(ts) { var d = new Date(ts), t = d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }); return new Date().toDateString() === d.toDateString() ? t : d.toLocaleDateString('uk-UA', { day: 'numeric', month: 'short' }) + ', ' + t; }
  function drawChat() {
    var box = $('#chatMsgs'); if (!box) return; var end = box.scrollHeight - box.scrollTop - box.clientHeight < 60;
    box.innerHTML = chat.msgs.length ? chat.msgs.map(function (m) { return '<p class="msg' + (m.from === 'me' ? ' msg--me' : '') + (m.pending ? ' is-pending' : '') + '">' + esc(m.text).replace(/\n/g, '<br>') + '<time>' + (m.pending ? 'надсилаємо…' : timeOf(m.ts)) + '</time></p>'; }).join('')
      : '<p class="msg">Вітаємо! Підкажемо щодо розміру, тканини чи наявності — пишіть.' + (SHOP.hours ? ' Відповідаємо: ' + esc(SHOP.hours) + '.' : '') + '</p>';
    if (end || chat.msgs.length < 2) box.scrollTop = box.scrollHeight;
  }
  function chatPoll(delay) {
    clearTimeout(chat.timer);
    chat.timer = setTimeout(function () {
      getJ('/api/chat?after=' + chat.last, { headers: chatH() }).then(function (r) {
        var j = r.j; if (!r.ok) return;
        if (!j.chat && chat.msgs.length) { chat.msgs = []; chat.last = 0; drawChat(); }
        if (j.deleted && j.deleted.length) { chat.msgs = chat.msgs.filter(function (m) { return j.deleted.indexOf(m.id) < 0; }); drawChat(); }
        if (j.messages && j.messages.length) { j.messages.forEach(function (m) { if (!chat.msgs.some(function (x) { return x.id === m.id; })) chat.msgs.push(m); chat.last = Math.max(chat.last, m.id); }); drawChat(); }
        chat.unread = chat.on ? 0 : j.unread || 0; badges();
        if (chat.on && j.unread) postJ('/api/chat/read', {}, chatH()).catch(function () {});
      }).catch(function () {}).then(function () { chatPoll(chat.on ? 4000 : 30000); });
    }, delay);
  }
  function chatStart() { chat.on = true; chat.unread = 0; badges(); chatPoll(0); }
  function chatStop() { chat.on = false; chatPoll(30000); }
  function chatSend(e) {
    e.preventDefault(); var ta = $('#consult textarea'), t = ta.value.trim(), er = $('#chatErr'); if (!t || chat.busy) return;
    chat.busy = true; er.hidden = true; var tmp = { id: 'p' + Date.now(), from: 'me', text: t, ts: Date.now(), pending: true }; chat.msgs.push(tmp); ta.value = ''; ta.oninput(); drawChat(); $('#chatMsgs').scrollTop = 1e6;
    postJ('/api/chat', { text: t, orders: myList().slice(0, 20).map(function (x) { return { id: x.id, secret: x.secret }; }) }, chatH()).then(function (x) {
      chat.msgs = chat.msgs.filter(function (m) { return m !== tmp; });
      if (x.ok) { chat.msgs.push(x.j); chat.last = Math.max(chat.last, x.j.id); } else { ta.value = t; er.textContent = (x.j.error && x.j.error.message) || 'Не вдалося надіслати'; er.hidden = false; }
      drawChat();
    }).catch(function () { chat.msgs = chat.msgs.filter(function (m) { return m !== tmp; }); ta.value = t; er.textContent = 'Немає зв’язку. Спробуйте ще раз'; er.hidden = false; drawChat(); }).then(function () { chat.busy = false; });
  }
  if (store('ul_cid')) chatPoll(1500);   // якщо вже писали — стежимо за відповідями (значок на ☰)

  /* ---------- маршрути й події ---------- */
  var trail = [], scrolls = {};
  function route() {
    clearTimeout(orderTimer); close();
    var cur = location.hash || '#/', last = trail[trail.length - 1], back = trail.length > 1 && trail[trail.length - 2] === cur;
    if (last) scrolls[last] = window.scrollY;
    if (back) trail.pop(); else if (last !== cur) trail.push(cur);
    var h = location.hash.replace(/^#\/?/, '').split('/'), r = h[0] || '', b = decodeURIComponent(h.slice(1).join('/') || '');
    doc.title = 'Ulyana';
    if (r === 'p') product(b);
    else if (r === 's') searchPage(b);
    else if (r === 'fav') favs();
    else if (r === 'orders') ordersPage();
    else if (r === 'order' && /^UL-[A-Z0-9]{8}$/.test(b)) orderPage(b);
    else if (r === 'return' && /^UL-[A-Z0-9]{8}$/.test(b)) exchangePage(b);
    else if (r === 'checkout') checkout();
    else if (r === 'o' && /^[A-Za-z0-9_-]{12}$/.test(b)) offerPage(b);
    else if (r === 'pay' && /^[A-Za-z0-9_-]{12}$/.test(b)) payLinkPage(b);
    else if (r === 'doc' && /^[a-z]{3,20}$/.test(b)) docPage(b);
    else if (r === 'info' && b === 'sizes') view.innerHTML = pageHead('Таблиця розмірів') + sizeTable();
    else catalog(r === 'c' && b ? b.split('+').filter(function (t) { return LABEL[t]; }) : []);
    bind(view); badges(); window.scrollTo(0, back ? scrolls[cur] || 0 : 0);
  }
  function bind(root0) {
    $$('.gal', root0).forEach(function (g) { g.addEventListener('scroll', function () { var i = Math.round(g.scrollLeft / Math.max(1, g.clientWidth)); $$('.dots i', g.parentNode).forEach(function (d, k) { d.classList.toggle('on', k === i); }); }, { passive: true }); });
  }
  doc.addEventListener('click', function (e) {
    var fb = e.target.closest('[data-fav]');
    if (fb) { e.preventDefault(); var id = fb.dataset.fav, i = fav.indexOf(id); if (i > -1) fav.splice(i, 1); else fav.push(id); saveFav(); $$('[data-fav="' + id + '"]').forEach(function (x) { x.classList.toggle('on', i < 0); x.setAttribute('aria-pressed', i < 0); }); toast(i < 0 ? 'Додано в обране' : 'Прибрано з обраного'); if (location.hash === '#/fav') favs(); return; }
    var g = e.target.closest('[data-go]'); if (!g) return; e.preventDefault(); var a = g.dataset.go;
    if (a === 'menu') open('menu'); else if (a === 'cart') open('cart');
    else if (a === 'search') { open('menu'); setTimeout(function () { var i = $('#ms input'); if (i) i.focus(); }, 250); }
    else if (a === 'back') { if (trail.length > 1) history.back(); else location.hash = '#/'; }
    else if (a === 'consult') open('consult');
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('scroll', function () { doc.body.classList.toggle('scrolled', window.scrollY > 10); }, { passive: true });
  window.addEventListener('storage', function (e) { if (e.key === 'ul_cart') { cart = store('ul_cart') || []; badges(); if (opened === 'cart') drawCart(); } });
  window.addEventListener('pageshow', function (e) { if (e.persisted) { cart = store('ul_cart') || []; badges(); route(); } });
  function refreshPending() { pendList().forEach(function (e) { getJ('/api/orders/' + e.id).then(function (r) { var o = r.status === 404 ? { status: 'cancelled' } : r.ok ? r.j : null; if (!o) return; if (['paid', 'receipt_done', 'shipped', 'needs_attention'].indexOf(o.status) >= 0) settleOrder(e.id); else if (o.status === 'expired' || o.status === 'cancelled') removePend(e.id); }).catch(function () {}); }); }
  var docsReady = loadDocs();   // оформлення малюється лише з документами — інакше при прямому відкритті немає галочки оферти
  Promise.all([loadCatalog(), boot, docsReady]).then(function () { badges(); route(); refreshPending(); });
})();
