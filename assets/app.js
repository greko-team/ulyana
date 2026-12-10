/* Демо вітрини Ulyana, раунд 2: меню лише зверху, усе інше — у бічному меню ☰, з першого екрана — сукні. ?v=1…6 */
(function () {
  var V = [
    { name: 'Галерея', desc: 'Тло як у бренду, рукописне лого по центру, одразу сітка суконь без рамок.', logo: 'script', top: 'none', card: 'plain', bg: '#e6e5de' },
    { name: 'Вітрина', desc: 'Сукні на світлих картках із заокругленням, тонкий рядок «нова колекція».', logo: 'script', top: 'line', card: 'tile', bg: '#dfded6' },
    { name: 'Журнал', desc: 'Лого як в Instagram (ULYANA), гострі кути, перша сукня велика.', logo: 'word', top: 'none', card: 'sharp', bg: '#e9e8e2' },
    { name: 'Стрічка', desc: 'Одна сукня на всю ширину, як пост в Instagram: фото гортається, розмір і «в кошик» одразу під ним.', logo: 'word', top: 'none', card: 'feed', bg: '#e4e3dc' },
    { name: 'Компактний', desc: 'Три сукні в ряд: на екрані більше моделей, швидше гортати.', logo: 'script', top: 'none', card: 'compact', bg: '#dfded6' },
    { name: 'Мінімум', desc: 'Найменше тексту: фото й ціна, назва — при наведенні чи на сторінці сукні.', logo: 'word', top: 'none', card: 'min', bg: '#e7e6df' },
  ];
  /* палітри: світло-сіре тло, темний текст. [назва, тло, картка, текст, приглушений, тло фото 1, тло фото 2] */
  var PAL = [
    ['Світлий сірий', '#ececec', '#f6f6f6', '#1f1f1f', '#676767', '#f3f3f3', '#e4e4e4', ''],
    ['Сірий + шапка як лого', '#e6e6e6', '#f4f4f4', '#262626', '#606060', '#efefef', '#dedede', '#5c5c5c'],
    ['Середній сірий', '#d2d2d2', '#ebebeb', '#1a1a1a', '#515151', '#e2e2e2', '#cbcbcb', ''],
    ['Блакитно-сірий', '#dbe2ea', '#eff2f6', '#18232f', '#525c67', '#e8ecf1', '#d3dae2', ''],
    ['Сіро-зелений', '#dde4dd', '#f0f3f0', '#1f2b24', '#58625c', '#e9ede9', '#d5dcd5', ''],
    ['Сіро-лавандовий', '#e2e0ea', '#f2f1f6', '#272333', '#5f5c6a', '#ecebf1', '#dad8e2', ''],
    ['Сталевий + темна шапка', '#cfd3d8', '#e9ebed', '#14181c', '#55595e', '#e0e2e6', '#c8ccd0', '#2f3337'],
    ['Контрастний', '#e3e3e3', '#f7f7f7', '#0f0f0f', '#646464', '#ededed', '#dbdbdb', ''],
    ['Карамель', '#b38f6f', '#f1ebe3', '#1f1f1f', '#3b3631', '#ffffff', '#ffffff', ''],
    ['Льон + олива', '#EBE0D3', '#f6f1ea', '#2b2b27', '#5d5a50', '#ffffff', '#ffffff', ''],
    ['Молочний', '#f8f5f0', '#efe7de', '#2b2b27', '#6b655c', '#ffffff', '#ffffff', ''],
  ];
  /* оливкові відтінки бренду — акцент сайту (з палітри у «кольори»): [назва, колір] */
  var TONES = [
    ['Olive cream', '#F1EED9'], ['Sage olive', '#D9D9B9'], ['Soft olive', '#C3C59B'], ['Dusty olive', '#AAAD7C'], ['Olive leaf', '#929661'],
    ['Classic olive', '#7C814F'], ['Moss', '#666B43'], ['Deep olive', '#4F5537'], ['Forest olive', '#363D2B'],
  ];
  var q = new URLSearchParams(location.search), N = V.length, vi = Math.min(N, Math.max(1, parseInt(q.get('v'), 10) || 1)), C = V[vi - 1];
  var clean = !q.get('v') && !q.get('p');   // без параметрів — обраний дизайн (стиль 1, лляне тло, оливковий акцент) без панелі вибору варіантів
  var NP = PAL.length, pi = clean ? (q.get('t') || q.get('m') ? 10 : 11) : q.get('p') ? Math.min(NP, Math.max(1, parseInt(q.get('p'), 10) || 1)) : 0, PP = pi ? PAL[pi - 1] : null;
  if (clean) document.documentElement.classList.add('clean');
  document.documentElement.dataset.v = vi; document.documentElement.style.setProperty('--bg', PP ? PP[1] : C.bg);
  if (PP) {
    var rs = document.documentElement.style; document.documentElement.classList.add('lightpal');   // світла тема: світло-сіре тло, темний текст
    rs.setProperty('--card', PP[2]); rs.setProperty('--surface', PP[2]); rs.setProperty('--text', PP[3]); rs.setProperty('--muted', PP[4]); rs.setProperty('--accent', PP[3]); rs.setProperty('--on-accent', PP[2]); rs.setProperty('--line', 'rgba(0,0,0,.1)');
    if (PP[7]) { document.documentElement.classList.add('hdrdark'); rs.setProperty('--hdrbg', PP[7]); }   // темна шапка в кольорі лого
    window.UL.bgs = [['#ffffff', '#ffffff']]; window.UL.hanger = '#8e8e8e';   // фото суконь на чисто білому, щоб не зливались із тлом сайту
    var mt = document.createElement('meta'); mt.name = 'theme-color'; mt.content = PP[1]; document.head.appendChild(mt);
  }
  var ti = 5;
  var lum = function (h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(function (c) { c /= 255; return c <= .03928 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4); }).reduce(function (a, c, k) { return a + c * [.2126, .7152, .0722][k]; }, 0); };
  var mix = function (h, k, base) { var a = parseInt(h.slice(1), 16), b = parseInt(base.slice(1), 16); return '#' + [16, 8, 0].map(function (sh) { var v = Math.round(((a >> sh) & 255) * k + ((b >> sh) & 255) * (1 - k)); return ('0' + v.toString(16)).slice(-2); }).join(''); };
  function tone(k) {   // оливковий акцент варіанта
    ti = k; var h = TONES[k][1], L = lum(h), rs = document.documentElement.style;
    var ink = L <= .29 ? h : '#4F5537';   // світлі відтінки на лляному тлі не читаються — для лого й кнопок беремо глибоку оливку
    rs.setProperty('--ink', ink); rs.setProperty('--accent', ink); rs.setProperty('--on-accent', '#f7f3ec');
    if (mode === 'a') { rs.setProperty('--plate', L > .45 ? h : mix(h, .22, '#fbf8f2')); rs.setProperty('--plate-text', '#2b2b27'); rs.setProperty('--plate-muted', '#5d5a50'); }
    else { rs.setProperty('--plate', h); rs.setProperty('--plate-text', L > .3 ? '#2b2b27' : '#f7f3ec'); rs.setProperty('--plate-muted', L > .3 ? '#4a4840' : '#dcd6c8'); }   // підложка — сам фірмовий колір
  }
  /* режим картки: a — обводка картки й фото, оливка на кнопках; b — підложка фірмового кольору без обводки картки, фото з тонкою обводкою; c — лише підложка, без жодних обводок */
  var mode = /^[abc]$/.test(q.get('m') || '') ? q.get('m') : 'a';
  document.documentElement.classList.add('mode-' + mode);
  if (/^(s|0)$/.test(q.get('r') || '')) document.documentElement.classList.add('rad-' + q.get('r'));   // кути картки й фото: s — як у кнопок, 0 — прямі
  if (window.UL_T) ti = Math.min(TONES.length - 1, Math.max(0, window.UL_T - 1));   // варіант можна задати й зі сторінки
  else if (q.get('t')) ti = Math.min(TONES.length - 1, Math.max(0, (parseInt(q.get('t'), 10) || 1) - 1));   // ?t=1…9 — для локальних скриншотів
  if (pi === 11) {   // молочна концепція: акцент #d8c9ba, лого й текст темно-сірі, карток-підложок немає
    var rn = document.documentElement.style; document.documentElement.classList.remove('mode-' + mode); document.documentElement.classList.add('mode-n');
    rn.setProperty('--ink', '#2b2b27'); rn.setProperty('--accent', '#d8c9ba'); rn.setProperty('--on-accent', '#2b2b27');
  } else tone(ti);
  var D = window.UL, $ = function (s, r) { return (r || document).querySelector(s); }, $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var money = D.money, P = D.products, byId = function (id) { return P.filter(function (p) { return p.id === id; })[0]; };
  var I = { menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 017-2.6A4 4 0 0119 10c0 5.6-7 10-7 10z"/>', bag: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8a3 3 0 016 0"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>',
    chev: '<path d="M9 5l7 7-7 7"/>', x: '<path d="M6 6l12 12M18 6L6 18"/>', back: '<path d="M15 5l-7 7 7 7"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', chat: '<path d="M4 5h16v11H9l-5 4z"/>', box: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z M4 8l8 4 8-4 M12 12v8"/>', ig: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="17" cy="7" r=".6" fill="currentColor"/>' };
  var ic = function (n, s) { return '<svg class="ic" viewBox="0 0 24 24" width="' + (s || 22) + '" height="' + (s || 22) + '" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + I[n] + '</svg>'; };
  var logo = function () { return C.logo === 'word' ? '<span class="word">ULYANA</span>' : '<span class="logo" role="img" aria-label="Ulyana"></span>'; };
  var store = function (k, v) { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  var cart = store('ul_cart') || [], fav = store('ul_fav') || [];
  cart = cart.filter(function (l) { return byId(l.id); });
  var saveCart = function () { store('ul_cart', cart); badges(); }, saveFav = function () { store('ul_fav', fav); badges(); };
  var cartN = function () { return cart.reduce(function (a, l) { return a + l.qty; }, 0); }, cartSum = function () { return cart.reduce(function (a, l) { return a + byId(l.id).price * l.qty; }, 0); };

  /* ---------- оболонка: панель варіантів, шапка, бічне меню, кошик ---------- */
  var shell = document.createElement('div'); shell.id = 'app'; document.body.appendChild(shell);   // не затираємо <link>/<script> поруч
  shell.innerHTML = (clean ? '' : PP && q.get('pp') ? '<div class="demo"><a href="palettes.html">← Усі палітри</a><span><b>' + pi + '/' + NP + '</b> · ' + esc(PP[0]) + '</span><span class="demo__nav"><a href="?v=' + vi + '&p=' + (pi === 1 ? NP : pi - 1) + '&pp=1' + location.hash + '" aria-label="Попередня">‹</a><a href="?v=' + vi + '&p=' + (pi === NP ? 1 : pi + 1) + '&pp=1' + location.hash + '" aria-label="Наступна">›</a></span></div>'
      : '<div class="demo"><a href="index.html">← Усі варіанти</a><span><b>' + vi + '/' + N + '</b> · ' + esc(C.name) + '</span><span class="demo__nav"><a href="?v=' + (vi === 1 ? N : vi - 1) + (pi ? '&p=' + pi : '') + location.hash + '" aria-label="Попередній">‹</a><a href="?v=' + (vi === N ? 1 : vi + 1) + (pi ? '&p=' + pi : '') + location.hash + '" aria-label="Наступний">›</a></span></div>') +
    '<header class="hdr' + (C.dark ? ' hdr--dark' : '') + '"><div class="hdr__in"><button class="ib" data-go="menu" aria-label="Меню">' + ic('menu') + '</button><a href="#/" class="hdr__logo" aria-label="Ulyana — на головну">' + logo() + '</a>' +
    '<div class="hdr__a"><button class="ib" data-go="search" aria-label="Пошук">' + ic('search') + '</button><button class="ib" data-go="cart" aria-label="Кошик">' + ic('bag') + '<i class="cnt" data-c="cart"></i></button></div></div></header>' +
    '<main id="view"></main><footer class="foot"><span class="foot__l">' + logo() + '</span><nav><a href="#/info/delivery">Доставка й оплата</a><a href="#/info/returns">Повернення</a><a href="#/info/oferta">Оферта</a><a href="#/info/contacts">Контакти</a></nav></footer>' +
    '<div class="scrim" id="scrim"></div><aside class="dr dr--left" id="menu" aria-label="Меню"></aside><aside class="dr dr--right" id="cart" aria-label="Кошик"></aside><aside class="dr dr--right" id="consult" aria-label="Консультація"></aside><div class="toast" id="toast"></div>';
  var view = $('#view');
  function badges() { $$('[data-c=cart]').forEach(function (e) { e.textContent = cartN() || ''; }); $$('[data-c=fav]').forEach(function (e) { e.textContent = fav.length || ''; }); }
  function toast(t) { var e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(function () { e.classList.remove('on'); }, 1800); }
  var opened = null;
  function open(id) { close(); opened = id; if (id === 'menu') drawMenu(); else if (id === 'consult') drawConsult('pick'); else drawCart(); $('#' + id).classList.add('on'); $('#scrim').classList.add('on'); document.body.classList.add('locked'); }
  function close() { if (!opened) return; $('#' + opened).classList.remove('on'); $('#scrim').classList.remove('on'); document.body.classList.remove('locked'); opened = null; }
  $('#scrim').onclick = close; document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  /* ---------- консультація щодо сукні: Instagram Direct або чат на сайті ---------- */
  var IG_USER = 'ulyana_clothing_studio';   // нік магазину в Instagram
  var curP = null, chatLog = [];
  function prodLink(p) { return location.href.split('#')[0] + '#/p/' + p.id; }
  function drawConsult(mode) {
    var p = curP, el = $('#consult');
    var mini = p ? '<div class="cl__r cs__p"><img src="' + D.img(p, 0) + '" alt=""><div><b>' + esc(p.title) + '</b><small>' + esc(p.color) + '</small></div><b>' + money(p.price) + '</b></div>' : '';
    if (mode === 'pick') {
      el.innerHTML = '<div class="dr__h"><b>Консультація</b><button class="ib" data-x aria-label="Закрити">' + ic('x') + '</button></div><div class="dr__b">' + mini +
        '<p class="cs__t">Як вам зручніше поставити питання?</p>' +
        '<a class="cs__o" href="https://ig.me/m/' + IG_USER + '" target="_blank" rel="noopener" data-ig>' + ic('ig', 24) + '<span><b>Написати в Instagram</b><small>Відкриємо наш Direct. Посилання на сукню скопіюється — просто вставте його в повідомлення.</small></span></a>' +
        '<button class="cs__o" data-chat>' + ic('chat', 24) + '<span><b>Чат на сайті</b><small>Сукня вже буде прикріплена до розмови. Відповідаємо щодня 9:00–20:00.</small></span></button></div>';
      $('[data-ig]', el).onclick = function () {   // копіюємо в момент натиску — так браузер дозволяє доступ до буфера
        var t = p ? 'Вітаю! Питання щодо сукні «' + p.title + '»: ' + prodLink(p) : '';
        try { navigator.clipboard.writeText(t).then(function () { toast('Посилання на сукню скопійовано'); }, function () {}); } catch (e) {}
      };
      $('[data-chat]', el).onclick = function () { drawConsult('chat'); };
    } else {
      if (!chatLog.length || chatLog.pid !== (p && p.id)) { chatLog = [{ me: 0, t: 'Вітаємо! Підкажемо щодо розміру, тканини чи наявності — пишіть.' }]; chatLog.pid = p && p.id; }
      el.innerHTML = '<div class="dr__h"><button class="ib" data-back aria-label="Назад">' + ic('back') + '</button><b>Чат з Ulyana</b><button class="ib" data-x aria-label="Закрити">' + ic('x') + '</button></div>' +
        '<div class="dr__b cs__m">' + mini + chatLog.map(function (m) { return '<p class="msg' + (m.me ? ' msg--me' : '') + '">' + esc(m.t) + '</p>'; }).join('') + '</div>' +
        '<form class="cs__f"><input placeholder="Ваше питання…" aria-label="Повідомлення" autocomplete="off"><button class="ib" aria-label="Надіслати">' + ic('chev') + '</button></form>';
      var box = $('.cs__m', el); box.scrollTop = box.scrollHeight;
      $('[data-back]', el).onclick = function () { drawConsult('pick'); };
      $('form', el).onsubmit = function (e) {
        e.preventDefault(); var v = $('input', el).value.trim(); if (!v) return;
        chatLog.push({ me: 1, t: v }); drawConsult('chat');
        if (chatLog.filter(function (m) { return m.me; }).length === 1) setTimeout(function () { chatLog.push({ me: 0, t: 'Дякуємо! Консультант відповість тут найближчим часом.' }); if (opened === 'consult') drawConsult('chat'); }, 900);
        setTimeout(function () { var i = $('#consult input'); if (i) i.focus(); }, 50);
      };
    }
    $$('[data-x]', el).forEach(function (b) { b.onclick = close; });
  }

  /* бічне меню: тут усе, що не сукні */
  function count(c) { return c === 'all' ? P.length : c === 'new' ? P.filter(function (p) { return p.isNew; }).length : c === 'sale' ? P.filter(function (p) { return p.old; }).length : P.filter(function (p) { return p.tags.indexOf(c) > -1; }).length; }
  function drawMenu() {
    $('#menu').innerHTML = '<div class="dr__h">' + logo() + '<button class="ib" data-x aria-label="Закрити">' + ic('x') + '</button></div><div class="dr__b">' +
      '<label class="srch">' + ic('search', 18) + '<input id="ms" type="search" placeholder="Пошук суконь" enterkeyhint="search"></label>' +
      '<p class="dr__s">Сукні</p><nav class="ml">' + D.cats.map(function (c) { return '<a href="#/c/' + c[0] + '">' + c[1] + '<small>' + count(c[0]) + '</small></a>'; }).join('') + '</nav>' +
      '<p class="dr__s">Мої</p><nav class="ml"><a href="#/fav">' + ic('heart', 18) + ' Обране<small data-c="fav"></small></a><a href="#/orders">' + ic('box', 18) + ' Мої замовлення</a><a href="#" data-go="consult">' + ic('chat', 18) + ' Консультація</a><a href="https://instagram.com/' + IG_USER + '" target="_blank" rel="noopener">' + ic('ig', 18) + ' Instagram</a></nav>' +
      '<nav class="ml ml--s"><a href="#/info/delivery">Доставка й оплата</a><a href="#/info/returns">Повернення та обмін</a><a href="#/info/sizes">Таблиця розмірів</a><a href="#/info/contacts">Контакти</a><a href="#/info/oferta">Публічна оферта</a></nav></div>';
    $('[data-x]', $('#menu')).onclick = close; badges();
    var ms = $('#ms'); ms.addEventListener('keydown', function (e) { if (e.key === 'Enter') { search = ms.value.trim(); location.hash = '#/c/all'; close(); route(); } });
    $$('#menu a[href^="#/"]').forEach(function (a) { a.addEventListener('click', close); });
  }
  function drawCart() {
    var el = $('#cart'), sum = cartSum();
    el.innerHTML = '<div class="dr__h"><b>Кошик</b><button class="ib" data-x aria-label="Закрити">' + ic('x') + '</button></div><div class="dr__b">' +
      (cart.length ? '<div class="cl">' + cart.map(function (l, k) { var p = byId(l.id); return '<div class="cl__r"><img src="' + D.img(p, 0) + '" alt=""><div><b>' + esc(p.title) + '</b><small>' + esc(p.color) + ' · ' + l.size + '</small><div class="step"><button data-q="' + k + '" data-d="-1" aria-label="Менше">' + ic('minus', 15) + '</button><span>' + l.qty + '</span><button data-q="' + k + '" data-d="1" aria-label="Більше">' + ic('plus', 15) + '</button></div></div><b>' + money(p.price * l.qty) + '</b></div>'; }).join('') + '</div>' +
        '<div class="tot"><span>Разом</span><b>' + money(sum) + '</b></div><p class="muted small">Доставка за тарифами Нової пошти</p><a class="btn btn--wide" href="#/checkout">Оформити замовлення</a>'
        : '<div class="empty">' + ic('bag', 36) + '<b>Кошик порожній</b><button class="btn" data-x2>До суконь</button></div>') + '</div>';
    $('[data-x]', el).onclick = close; var x2 = $('[data-x2]', el); if (x2) x2.onclick = function () { close(); location.hash = '#/'; };
    $$('[data-q]', el).forEach(function (b) { b.onclick = function () { var l = cart[+b.dataset.q]; l.qty += +b.dataset.d; if (l.qty < 1) cart.splice(+b.dataset.q, 1); saveCart(); drawCart(); }; });
    var co = $('a[href="#/checkout"]', el); if (co) co.addEventListener('click', close);
  }

  /* ---------- картки ---------- */
  var heart = function (p) { return '<button class="fav' + (fav.indexOf(p.id) > -1 ? ' on' : '') + '" data-fav="' + p.id + '" aria-label="В обране">' + ic('heart', 19) + '</button>'; };
  var price = function (p) { return '<span class="pr">' + money(p.price) + (p.old ? ' <s>' + money(p.old) + '</s>' : '') + '</span>'; };
  var badge = function (p) { return p.old ? '<em class="bd bd--sale">−' + Math.round((1 - p.price / p.old) * 100) + '%</em>' : p.isNew ? '<em class="bd">Новинка</em>' : ''; };
  function sizes(p) { return '<div class="sz">' + p.sizes.map(function (s) { return '<button type="button" ' + (s.ok ? '' : 'disabled ') + 'data-sz="' + s.s + '" data-pid="' + p.id + '">' + s.s + '</button>'; }).join('') + '</div>'; }
  function card(p, k) {
    if (C.card === 'feed') return '<article class="feed"><div class="feed__gal"><div class="gal">' + D.views(p).map(function (v) { return '<img src="' + D.img(p, v) + '" alt="" loading="lazy">'; }).join('') + '</div>' + badge(p) + heart(p) + '' + (D.views(p).length > 1 ? '<div class="dots">' + D.views(p).map(function (k) { return '<i' + (k ? '' : ' class="on"') + '></i>'; }).join('') + '</div>' : '') + '</div>' +
      '<div class="feed__i"><a href="#/p/' + p.id + '" class="feed__t"><b>' + esc(p.title) + '</b>' + price(p) + '</a><small class="muted">' + esc(p.color) + ' · ' + esc(p.fabric) + '</small>' + sizes(p) + '<button class="btn btn--wide" data-add="' + p.id + '">В кошик</button></div></article>';
    var big = C.card === 'sharp' && k === 0 ? ' c--big' : '';
    return '<div class="cw' + big + '"><a class="c c--' + C.card + '" href="#/p/' + p.id + '"><span class="c__img"><img src="' + D.img(p, big ? 2 : 0) + '" alt="" loading="lazy">' + badge(p) + '</span>' +
      (C.card === 'min' ? '<span class="c__t"><span class="c__n">' + esc(p.title) + '</span>' + price(p) + '</span>' : '<span class="c__t"><b>' + esc(p.title) + '</b>' + price(p) + '</span>') + '</a>' + heart(p) + '</div>';
  }

  /* ---------- головна = каталог: з першого екрана — сукні ---------- */
  var search = '', sort = 'new';
  function catalog(cat) {
    cat = cat || 'all';
    var list = P.filter(function (p) { return cat === 'all' ? true : cat === 'new' ? p.isNew : cat === 'sale' ? !!p.old : p.tags.indexOf(cat) > -1; })
      .filter(function (p) { return !search || (p.title + ' ' + p.color + ' ' + p.desc).toLowerCase().indexOf(search.toLowerCase()) > -1; })
      .sort(function (a, b) { return sort === 'cheap' ? a.price - b.price : sort === 'exp' ? b.price - a.price : (b.isNew - a.isNew) || a.n - b.n; });
    var h = (C.top === 'line' && cat === 'all' && !search ? '<a class="line" href="#/c/new">Нова колекція · зима 2026 <span>Дивитись →</span></a>' : '') +
      '<div class="chips">' + D.cats.map(function (c) { return '<a href="#/c/' + c[0] + '" class="' + (c[0] === cat ? 'on' : '') + '">' + c[1] + '</a>'; }).join('') + '</div>' +
      (search ? '<p class="found">Пошук «' + esc(search) + '»: ' + list.length + ' <button class="lnk" data-go="clear">скинути</button></p>' : '') +
      '<div class="bar"><span class="muted">' + list.length + ' ' + (list.length % 10 === 1 && list.length !== 11 ? 'модель' : list.length % 10 >= 2 && list.length % 10 <= 4 && (list.length < 10 || list.length > 20) ? 'моделі' : 'моделей') + '</span><select id="sort" aria-label="Сортування"><option value="new">Новинки</option><option value="cheap">Дешевші</option><option value="exp">Дорожчі</option></select></div>' +
      (list.length ? '<div class="grid grid--' + C.card + '">' + list.map(card).join('') + '</div>' : '<div class="empty"><b>Нічого не знайдено</b><button class="btn" data-go="clear">Показати всі сукні</button></div>');
    view.innerHTML = h;
    $('#sort').value = sort; $('#sort').onchange = function () { sort = this.value; catalog(cat); bind(view); };
    var on = $('.chips .on'), ch = $('.chips'); if (on && ch) ch.scrollLeft = on.offsetLeft - (ch.clientWidth - on.offsetWidth) / 2;   // не scrollIntoView: у фреймі він гортає й батьківську сторінку
  }

  /* ---------- сторінка сукні ---------- */
  function product(id) {
    var p = byId(id); if (!p) return catalog();
    curP = p;   // для вікна консультації
    var same = P.filter(function (x) { return x.shape === p.shape && x.id !== p.id; });
    view.innerHTML = '<a class="crumb" href="#/" data-go="back">' + ic('back', 16) + ' Назад</a><article class="pd"><div class="pd__gal"><div class="gal">' + D.views(p).map(function (k) { return '<img src="' + D.img(p, k) + '" alt="">'; }).join('') + '</div>' + (D.views(p).length > 1 ? '<div class="dots">' + D.views(p).map(function (k) { return '<i' + (k ? '' : ' class="on"') + '></i>'; }).join('') + '</div>' : '') + '' + heart(p) + '</div>' +
      '<div class="pd__i">' + badge(p) + '<h1>' + esc(p.title) + '</h1>' + price(p) + '<p class="lbl">Колір: <b>' + esc(p.color) + '</b></p><div class="sw">' + [p].concat(same).slice(0, 4).map(function (x) { return '<a href="#/p/' + x.id + '" class="' + (x.id === p.id ? 'on' : '') + '" style="background:' + x.hex + '" title="' + esc(x.color) + '"></a>'; }).join('') + '</div>' +
      '<p class="lbl">Розмір <a href="#/info/sizes">Таблиця розмірів</a></p>' + sizes(p) + '<button class="btn btn--buy btn--wide" data-add="' + p.id + '" data-buy="1">Купити · ' + money(p.price) + '</button><button class="btn btn--wide" data-add="' + p.id + '">В кошик</button>' +
      '<div class="acc"><details open><summary>Опис</summary><p>' + esc(p.desc) + '</p></details><details><summary>Склад і догляд</summary><p>' + esc(p.fabric) + '. Делікатне прання при 30°.</p></details><details><summary>Доставка й повернення</summary><p>Нова пошта 1–2 дні: відділення, поштомат або кур’єр. Повернення 14 днів — безкоштовно.</p></details><a class="acc__row" href="#" data-go="consult">Консультація щодо сукні ' + ic('chat', 18) + '</a></div></div></article>' +
      (same.length ? '<h2 class="sh">Схожі</h2><div class="rail">' + same.map(card).join('') + '</div>' : '');
  }

  /* ---------- інші сторінки (з бічного меню) ---------- */
  function pageHead(t) { return '<a class="crumb" href="#/" data-go="back">' + ic('back', 16) + ' Назад</a><h1 class="pt">' + t + '</h1>'; }
  function favs() { var l = P.filter(function (p) { return fav.indexOf(p.id) > -1; }); view.innerHTML = pageHead('Обране') + (l.length ? '<div class="grid grid--' + (C.card === 'feed' ? 'plain' : C.card) + '">' + l.map(card).join('') + '</div>' : '<div class="empty">' + ic('heart', 36) + '<b>Тут буде те, що сподобалось</b><a class="btn" href="#/">До суконь</a></div>'); }
  function orders() { view.innerHTML = pageHead('Мої замовлення') + '<div class="card"><div class="ord"><b>UL-7Q2M4K</b><span class="muted">3 грудня</span></div><p class="ord__s">Відправлено · ТТН 20450123456789</p><p class="muted small">Перла, M · 2 890 ₴</p></div><p class="muted small">Замовлення з іншого пристрою можна знайти за номером і телефоном.</p>'; }
  var INFO = { delivery: ['Доставка й оплата', 'Нова пошта: відділення, поштомат або кур’єр, 1–2 дні. Оплата карткою, Apple Pay чи Google Pay: передоплата 300 ₴ і решта при отриманні, або вся сума одразу.'], returns: ['Повернення та обмін', 'Протягом 14 днів після отримання — «легке повернення» Нової пошти, для вас безкоштовно. Обмін — повернення й нове замовлення.'], sizes: ['Таблиця розмірів', 'XS — 40–42 · S — 42–44 · M — 44–46 · L — 46–48 · XL — 48–50. Сумніваєтесь — напишіть, підкажемо.'], contacts: ['Контакти', 'Telegram, Instagram і чат на сайті. Пн–Пт 9:00–18:00, Сб 10:00–14:00.'], oferta: ['Публічна оферта', 'Тут буде текст оферти з адмінки.'] };
  /* розмірна сітка магазину: [розмір, український, обхват бюста, талії, стегон], см */
  var SZT = [['S', 40, 80, 64, 88], ['S', 42, 84, 68, 92], ['M', 44, 88, 72, 96], ['M', 46, 92, 76, 100], ['L', 48, 96, 80, 104], ['L', 50, 100, 84, 108], ['XL', 52, 104, 88, 112]];
  function sizeTable() {
    return '<div class="szt"><table><thead><tr><th>Розмір</th><th>UA</th><th>Бюст</th><th>Талія</th><th>Стегна</th></tr></thead><tbody>' +
      SZT.map(function (r, i) { var first = !i || SZT[i - 1][0] !== r[0], span = SZT.filter(function (x) { return x[0] === r[0]; }).length;
        return '<tr' + (first ? ' class="g"' : '') + '>' + (first ? '<th rowspan="' + span + '">' + r[0] + '</th>' : '') + '<td>' + r.slice(1).join('</td><td>') + '</td></tr>'; }).join('') +
      '</tbody></table><p class="szt__n">Обхвати в сантиметрах. Міряйте по найширшій частині грудей і стегон та по лінії талії. Якщо ваші заміри між розмірами чи сумніваєтеся — напишіть нам, підкажемо.</p></div>';
  }
  function info(k) { var x = INFO[k] || INFO.contacts; view.innerHTML = pageHead(x[0]) + (k === 'sizes' ? sizeTable() : '<div class="card"><p>' + x[1] + '</p></div>'); }
  function checkout() {
    if (!cart.length) { location.hash = '#/'; return; } var sum = cartSum(), pre = Math.min(300, sum);
    view.innerHTML = pageHead('Оформлення') + '<div class="co"><form class="form" onsubmit="return false"><div class="fg"><label>Прізвище<input></label><label>Ім’я<input></label></div><label>Телефон<input type="tel" placeholder="0XX XXX XX XX"></label><label>E-mail <small class="muted">(необов’язково)</small><input type="email"></label>' +
      '<div class="seg"><label><input type="radio" name="dl" checked><span>Відділення</span></label><label><input type="radio" name="dl"><span>Поштомат</span></label><label><input type="radio" name="dl"><span>Кур’єр</span></label></div><label>Місто і відділення<input placeholder="київ 2"></label>' +
      '<label class="opt"><input type="radio" name="pm" checked><span><b>Передоплата ' + money(pre) + '</b><small>решту ' + money(sum - pre) + ' — при отриманні</small></span></label><label class="opt"><input type="radio" name="pm"><span><b>Уся сума — ' + money(sum) + '</b><small>на пошті — лише доставка</small></span></label>' +
      '<label class="agree"><input type="checkbox" checked> Погоджуюсь з умовами оферти</label><button class="btn btn--wide" data-go="pay">Сплатити ' + money(pre) + '</button></form>' +
      '<aside class="card">' + cart.map(function (l) { var p = byId(l.id); return '<div class="cl__r"><img src="' + D.img(p, 0) + '" alt=""><div><b>' + esc(p.title) + '</b><small>' + l.size + ' · ' + l.qty + ' шт.</small></div><b>' + money(p.price * l.qty) + '</b></div>'; }).join('') + '<div class="tot"><span>Разом</span><b>' + money(sum) + '</b></div></aside></div>';
  }

  /* ---------- маршрути й події ---------- */
  var trail = [], scrolls = {};   // шлях переходів усередині сайту й прокрутка кожної сторінки
  function route() {
    close();
    var cur = location.hash || '#/', last = trail[trail.length - 1], back = trail.length > 1 && trail[trail.length - 2] === cur;
    if (last) scrolls[last] = window.scrollY;
    if (back) trail.pop(); else if (last !== cur) trail.push(cur);
    var h = location.hash.replace(/^#\/?/, '').split('/'), r = h[0] || '';
    if (r === 'p') product(h[1]); else if (r === 'fav') favs(); else if (r === 'orders') orders(); else if (r === 'info') info(h[1]); else if (r === 'checkout') checkout(); else catalog(r === 'c' ? h[1] : 'all');
    bind(view); badges(); window.scrollTo(0, back ? scrolls[cur] || 0 : 0);
  }
  function bind(root) {
    $$('[data-fav]', root).forEach(function (b) { b.onclick = function (e) { e.preventDefault(); var id = b.dataset.fav, i = fav.indexOf(id); if (i > -1) fav.splice(i, 1); else fav.push(id); saveFav(); $$('[data-fav="' + id + '"]').forEach(function (x) { x.classList.toggle('on', i < 0); }); toast(i < 0 ? 'Додано в обране' : 'Прибрано з обраного'); }; });
    $$('.gal', root).forEach(function (g) { g.addEventListener('scroll', function () { var i = Math.round(g.scrollLeft / g.clientWidth); $$('.dots i', g.parentNode).forEach(function (d, k) { d.classList.toggle('on', k === i); }); }, { passive: true }); });
    $$('[data-sz]', root).forEach(function (b) { b.onclick = function () { $$('[data-pid="' + b.dataset.pid + '"]', root).forEach(function (x) { x.classList.toggle('on', x === b); }); }; });
    $$('[data-add]', root).forEach(function (b) { b.onclick = function () {
      var id = b.dataset.add, sz = $('[data-pid="' + id + '"].on', b.parentNode) || $('[data-pid="' + id + '"].on', root); if (!sz) { toast('Оберіть розмір'); return; }
      var l = cart.filter(function (x) { return x.id === id && x.size === sz.dataset.sz; })[0];
      if (b.dataset.buy) { if (!l) cart.push({ id: id, size: sz.dataset.sz, qty: 1 }); saveCart(); location.hash = '#/checkout'; return; }   // «Купити» — одразу до оформлення
      if (l) l.qty++; else cart.push({ id: id, size: sz.dataset.sz, qty: 1 }); saveCart(); toast('Додано в кошик · ' + sz.dataset.sz); }; });
  }
  document.addEventListener('click', function (e) {
    var g = e.target.closest('[data-go]'); if (!g) return; e.preventDefault(); var a = g.dataset.go;
    if (a === 'menu') open('menu'); else if (a === 'cart') open('cart');
    else if (a === 'search') { open('menu'); setTimeout(function () { $('#ms').focus(); }, 250); }
    else if (a === 'clear') { search = ''; location.hash = '#/c/all'; route(); }
    else if (a === 'back') { if (trail.length > 1) history.back(); else location.hash = '#/'; }   // туди, звідки прийшли
    else if (a === 'consult') open('consult');
    else if (a === 'pay') toast('Це демо дизайну — оплати немає');
  });
  window.addEventListener('hashchange', route);
  window.addEventListener('scroll', function () { document.body.classList.toggle('scrolled', window.scrollY > 10); }, { passive: true });
  document.title = 'Ulyana — варіант ' + vi + ' · ' + C.name;
  route();
  if (q.get('open') === 'menu' || q.get('open') === 'cart') open(q.get('open'));   // для перегляду: одразу відкрите меню чи кошик
})();
