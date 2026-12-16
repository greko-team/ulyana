/* Ulyana — адмінка. Без бібліотек. Усі дані з сервера екрануються перед вставкою в HTML. */
(function () {
  'use strict';
  var app = document.getElementById('app');
  var state = { authed: false, configured: false, view: 'products', filter: 'all', q: '', editing: null, ofilter: 'todo' };
  /* пам'ятаємо розділ, щоб після оновлення сторінки лишитись там само */
  (function () { try { var v = JSON.parse(localStorage.getItem('ul_adm_view') || 'null'); if (v && typeof v.view === 'string') { state.view = v.view; if (v.ofilter) state.ofilter = v.ofilter; if (v.editing) state.editing = v.editing; } } catch (e) {} })();
  function saveView() { try { localStorage.setItem('ul_adm_view', JSON.stringify({ view: state.view, ofilter: state.ofilter, editing: state.editing || null })); } catch (e) {} }
  var STATUS = { pending_payment: ['Очікує оплати', 'b-draft'], paid: ['Оплачено: пробити чек', 'b-warn'], receipt_done: ['Чек пробито: здати на НП', 'b-draft'], shipped: ['В дорозі', 'b-pub'], expired: ['Прострочено', 'b-grey'], cancelled: ['Скасовано', 'b-grey'], needs_attention: ['Потребує уваги', 'b-warn'], refunded: ['Кошти повернено', 'b-grey'] };

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function dt(ms) { return ms ? new Date(ms).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; }
  function money(n) { return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0') + '\u00a0₴'; }
  function b2buf(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a.buffer; }
  function buf2b(buf) { var a = new Uint8Array(buf), s = ''; for (var i = 0; i < a.length; i++) s += String.fromCharCode(a[i]); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function buf2b64(buf) { var a = new Uint8Array(buf), s = '', k = 0x8000; for (var i = 0; i < a.length; i += k) s += String.fromCharCode.apply(null, a.subarray(i, i + k)); return btoa(s); }

  function api(method, path, body) {
    return fetch('/admin/api' + path, { method: method, credentials: 'same-origin', headers: body !== undefined ? { 'Content-Type': 'application/json' } : {}, body: body !== undefined ? JSON.stringify(body) : undefined })
      .then(function (r) { return r.json().catch(function () { return null; }).then(function (j) {
        if (!r.ok) { var e = new Error((j && j.error && j.error.message) || ('Помилка ' + r.status)); e.status = r.status; e.code = j && j.error && j.error.code; e.details = j && j.error && j.error.details; if (r.status === 401 && state.authed && path.indexOf('/auth/') !== 0) { state.authed = false; start(); } throw e; }
        return j; }); });
  }
  function msg(el, text, kind) { el.innerHTML = text ? '<div class="msg ' + (kind || 'err') + '" role="alert">' + esc(text) + '</div>' : ''; }

  /* ---------------- passkey ---------------- */
  function createOpts(o) { var pk = o.publicKey; return { publicKey: Object.assign({}, pk, { challenge: b2buf(pk.challenge), user: Object.assign({}, pk.user, { id: b2buf(pk.user.id) }), excludeCredentials: (pk.excludeCredentials || []).map(function (c) { return Object.assign({}, c, { id: b2buf(c.id) }); }) }) }; }
  function getOpts(o) { var pk = o.publicKey; return { publicKey: Object.assign({}, pk, { challenge: b2buf(pk.challenge), allowCredentials: (pk.allowCredentials || []).map(function (c) { return Object.assign({}, c, { id: b2buf(c.id) }); }) }) }; }
  function passkeyOk() { return !!(window.PublicKeyCredential && navigator.credentials); }
  function priceOk(v) { return /^\d{1,6}$/.test(String(v == null ? '' : v).replace(/[\s\u00a0₴]|грн\.?/gi, '')) && Number(String(v).replace(/\D/g, '')) >= 1; }
  function friendly(e) {
    if (e && e.code === 'owner_required') { ownerGate().then(render, function () {}); return 'Це може зробити лише власниця: підтвердіть кодом із її пошти.'; }
    if (e && e.name === 'NotAllowedError') return 'Підтвердження скасовано або час минув. Спробуйте ще раз.';
    if (e && e.name === 'InvalidStateError') return 'Цей ключ уже зареєстровано.';
    if (e && e.name === 'SecurityError') return 'Браузер не дозволяє passkey на цій адресі. Відкривайте адмінку через http://localhost або через https.';
    return (e && e.message) || 'Сталася помилка';
  }
  function registerKey(setupCode, name, stepUp) {
    return api('POST', '/auth/register/options', setupCode ? { setupCode: setupCode } : stepUp).then(function (o) {
      return navigator.credentials.create(createOpts(o)).then(function (c) {
        return api('POST', '/auth/register/verify', { challengeId: o.challengeId, name: name, credential: { id: c.id, rawId: buf2b(c.rawId), type: c.type, response: { clientDataJSON: buf2b(c.response.clientDataJSON), attestationObject: buf2b(c.response.attestationObject), transports: c.response.getTransports ? c.response.getTransports() : [] } } });
      });
    });
  }
  /* повторне підтвердження (Face ID / Touch ID / ключ доступу) перед заміною ключів */
  function stepUpKey() {
    return api('POST', '/auth/stepup/options').then(function (o) {
      return navigator.credentials.get(getOpts(o)).then(function (c) {
        var r = c.response;
        return api('POST', '/auth/stepup/verify', { challengeId: o.challengeId, credential: { id: c.id, rawId: buf2b(c.rawId), type: c.type, response: { clientDataJSON: buf2b(r.clientDataJSON), authenticatorData: buf2b(r.authenticatorData), signature: buf2b(r.signature) } } }).then(function (x) { return x.stepUp; });
      });
    });
  }
  function loginKey() {
    return api('POST', '/auth/login/options').then(function (o) {
      return navigator.credentials.get(getOpts(o)).then(function (c) {
        var r = c.response;
        return api('POST', '/auth/login/verify', { challengeId: o.challengeId, credential: { id: c.id, rawId: buf2b(c.rawId), type: c.type, response: { clientDataJSON: buf2b(r.clientDataJSON), authenticatorData: buf2b(r.authenticatorData), signature: buf2b(r.signature) } } });
      });
    });
  }

  /* ---------------- екран входу / першого налаштування ---------------- */
  function start() {
    api('GET', '/auth/status').then(function (s) { state.configured = s.configured; state.authed = s.authenticated; state.ownerEmail = s.ownerEmail || ''; state.ownerBot = s.ownerBot || ''; state.ownerUntil = s.ownerUntil || 0; render(); })
      .catch(function (e) { app.innerHTML = '<div class="wrap"><div class="msg err">' + (e && e.status === 429 ? 'Забагато спроб за хвилину. Зачекайте хвилину й оновіть сторінку.' : 'Сервер недоступний. Перевірте інтернет і оновіть сторінку.') + '</div></div>'; });
  }
  var LOGO = '<svg class="logo logo--svg" viewBox="113 78 566 80" role="img" aria-label="Ulyana"><g fill="currentColor" fill-rule="evenodd"><path d="M113 78H129V126C129 140 138 147.5 151 147.5S176 140 176 126V78H188V126C188 147.5 172 158 150.5 158S113 147.5 113 126Z"/><path d="M227 78H242V148H287.5V158H227Z"/><path d="M284 78H301.5L328.3 112.8L354 78H368L334 124V158H319V123.5Z"/><path d="M407 78H425L458 158H443L432.5 133H394.5L384 158H372ZM413.5 89.8L429.9 127H397.1Z"/><path d="M487 78H503.5L552 136V78H564V158H551L499 95.5V158H487Z"/><path transform="translate(220.5 0)" d="M407 78H425L458 158H443L432.5 133H394.5L384 158H372ZM413.5 89.8L429.9 127H397.1Z"/></g></svg>';   // рукописне лого Ulyana — як на сайті
  /* розділи власниці: код на її особисту пошту + відбиток; відкрито на 15 хв. Повертає Promise (відхиляється, якщо скасували) */
  /* Код власниці: на її пошту й у її Telegram-бот (або з сервера: npm run owner:code). Потім — відбиток.
     forAction: true — підтвердити одну зміну (повертає {stepUp, ownerCode}); інакше — відкрити розділи для перегляду на 15 хв. */
  function ownerGate(forAction) {
    if ($('#ogate')) return Promise.reject(new Error('open'));
    return new Promise(function (done, fail) {
      var el = document.createElement('div'); el.id = 'ogate'; el.className = 'ssale'; document.body.appendChild(el);
      el.innerHTML = '<div class="card ssale__box"><h2 style="margin-top:0">' + (forAction ? 'Підтвердження власниці' : 'Розділ власниці') + '</h2>' +
        '<p>' + (forAction ? 'Кожну зміну ключів і пристроїв входу власниця підтверджує новим кодом.' : 'Ключі, документи й реквізити, пристрої входу відкриває лише власниця.') + '</p>' +
        '<p class="muted">Код прийде на її особисту пошту' + (state.ownerEmail ? ' <b>' + esc(state.ownerEmail) + '</b>' : '') + ' і в її Telegram-бот. Потім — відбиток.' + (forAction ? '' : ' Переглядати можна буде 15 хвилин.') + '</p>' +
        '<div id="ogm"></div><div class="row"><button class="btn" type="button" data-send>Надіслати код</button><button class="btn ghost" type="button" data-have>Маю код</button><button class="btn ghost" type="button" data-x>Скасувати</button></div>' +
        '<div data-step2 hidden><label class="field">Код<input class="lin" data-code inputmode="numeric" maxlength="6" autocomplete="one-time-code" style="max-width:160px;letter-spacing:.2em;font-size:20px"></label><div class="row"><button class="btn" type="button" data-ok>' + (forAction ? 'Підтвердити' : 'Відкрити') + '</button></div></div></div>';
      var close = function () { el.remove(); };
      $('[data-x]', el).onclick = function () { close(); fail(new Error('cancel')); };
      $('[data-have]', el).onclick = function () { $('[data-step2]', el).hidden = false; $('[data-code]', el).focus(); };
      $('[data-send]', el).onclick = function () { var b = this; b.disabled = true;
        api('POST', '/owner/code', {}).then(function (r) { msg($('#ogm', el), 'Код надіслано: ' + r.sentTo + '. Він діє 10 хвилин.', 'ok'); $('[data-step2]', el).hidden = false; b.textContent = 'Надіслати ще раз'; setTimeout(function () { b.disabled = false; }, 60000); $('[data-code]', el).focus(); })
          .catch(function (e) { b.disabled = false; msg($('#ogm', el), e.message); }); };
      $('[data-ok]', el).onclick = function () { var b = this, code = $('[data-code]', el).value.trim(); if (!/^\d{6}$/.test(code)) { msg($('#ogm', el), 'Код — 6 цифр'); return; } b.disabled = true;
        if (forAction) { stepUpKey().then(function (tok) { close(); done({ stepUp: tok, ownerCode: code }); }).catch(function (e) { b.disabled = false; msg($('#ogm', el), friendly(e)); }); return; }
        stepUpKey().then(function (tok) { return api('POST', '/owner/unlock', { code: code, stepUp: tok }); }).then(function (r) { state.ownerUntil = r.until; close(); done(); })
          .catch(function (e) { b.disabled = false; msg($('#ogm', el), friendly(e)); }); };
    });
  }
  /* одна зміна в розділі власниці: новий код + відбиток → {stepUp, ownerCode} для запиту */
  function ownerStep() { return ownerGate(true); }
  function ownerOr(e, el, again) {
    if (!(e && e.code === 'owner_required')) return msg(el, e.message);
    el.innerHTML = '<div class="msg info">Цей розділ відкриває лише власниця (код на її пошту + відбиток). <button class="btn sm" type="button">Відкрити</button></div>';
    $('button', el).onclick = function () { ownerGate().then(again, function () {}); };
  }
  function authScreen() {
    var first = !state.configured;
    app.innerHTML = '<div class="wrap"><div class="card center auth"><div class="auth__logo">' + LOGO + '</div><p class="auth__s">Адмінка магазину</p>' +
      (first ? '<p>Перше налаштування. Введіть код із вікна Терміналу, де запущено сервер, і підтвердіть Face ID / Touch ID. Цей пристрій стане вашим ключем входу.</p><label class="field">Код налаштування<input id="code" autocomplete="off" autocapitalize="characters" placeholder="XXXX-XXXX"></label>' +
        '<label class="field">Назва пристрою<input id="devname" value="Мій пристрій" maxlength="40"></label>'
        : '<p>Вхід в адмінку за Face ID, Touch ID або ключем безпеки.</p>') +
      '<div id="m"></div><button class="btn block" id="go">' + (first ? 'Створити ключ входу' : 'Увійти') + '</button></div></div>';
    if (!passkeyOk()) msg($('#m'), 'Цей браузер не підтримує passkey.');
    else if (/^\d+\.\d+\.\d+\.\d+$/.test(location.hostname)) msg($('#m'), 'Відкрийте адмінку через http://localhost:' + location.port + '/admin/ (за IP-адресою passkey не працює).', 'info');
    $('#go').addEventListener('click', function () {
      var b = this; b.disabled = true; msg($('#m'), '');
      var p = first ? registerKey($('#code').value, $('#devname').value) : loginKey();
      p.then(function () { start(); })
        .catch(function (e) { msg($('#m'), friendly(e)); b.disabled = false; });
    });
  }

  /* ---------------- каркас ---------------- */
  var NAV = [['work', 'Робоче місце', 'M3 5h18v11H8l-5 4z M7 9h10 M7 12h6'], ['products', 'Товари', 'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10'], ['book', 'Блокнот', 'M6 3h11a2 2 0 012 2v16H6a2 2 0 01-2-2V5a2 2 0 012-2z M8 8h8 M8 12h8 M8 16h5'], ['orders', 'Замовлення', 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6'], ['np', 'Налаштування', 'M12 15a3 3 0 100-6 3 3 0 000 6z M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z'], ['analytics', 'Аналітика', 'M4 20V10 M10 20V4 M16 20v-8 M22 20H2'], ['layout', 'Меню та фільтри', 'M4 5h16 M4 12h16 M4 19h16 M8 3v4 M16 10v4 M10 17v4'], ['security', 'Безпека', 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z']];
  var SOON = [];
  function sbGet() { try { var v = localStorage.getItem('ul_sb'); if (v === null) return window.innerWidth < 800 ? '0' : '1'; return v; } catch (e) { return '1'; } }
  function sbSet(v) { try { localStorage.setItem('ul_sb', v); } catch (e) {} }
  function shell(inner) {
    var open = sbGet() === '1';
    app.innerHTML = '<div class="top"><button class="ib" id="sbToggle" type="button" aria-label="Показати або сховати меню" aria-expanded="' + open + '"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg></button><a class="brand" href="/" target="_blank" rel="noopener" title="Відкрити сайт">' + LOGO + '<small>адмінка</small></a><div class="top__r"><button class="btn ghost sm" id="out" type="button">Вийти</button></div></div>' +
      '<div class="layout' + (open ? '' : ' sb-off') + '" id="layout"><aside class="side" id="side" aria-label="Розділи"><nav>' +
      NAV.map(function (t) { return '<button class="sb' + (state.view === t[0] ? ' on' : '') + '" data-v="' + t[0] + '" type="button"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + t[2] + '"/></svg><span>' + t[1] + '</span>' + (t[0] === 'book' ? '<i class="sb__n" data-n="book" title="Відкладене з минулою датою">' + (state.bookBadge || '') + '</i>' : '') + '</button>'; }).join('') +
      '</nav></aside><div class="wrap" id="main">' + (state.npSenderMissing ? '<div class="msg err">Не вибрано відділення відправки Нової пошти — накладні не створюються. Налаштування → Нова пошта → «Відділення відправки».</div>' : '') + (state.docsTodo && state.docsTodo.length ? '<div class="msg err">У документах лишились незаповнені дані ФОП у [квадратних дужках] — покупці бачать їх на сайті: ' + state.docsTodo.map(esc).join(', ') + '. Заповніть у «Налаштування → Документи магазину».</div>' : '') + inner + '</div></div>';
    $$('.sb[data-v]').forEach(function (b) { b.addEventListener('click', function () { state.view = b.dataset.v; state.editing = null; state.colEditing = null; if (window.innerWidth < 800) sbSet('0'); render(); }); });
    $('#sbToggle').addEventListener('click', function () { var l = $('#layout'), off = l.classList.toggle('sb-off'); sbSet(off ? '0' : '1'); this.setAttribute('aria-expanded', !off); });
    $('#out').addEventListener('click', function () { api('POST', '/auth/logout', {}).then(function () { state.authed = false; start(); }); });
  }
  function render() {
    if (!state.authed) return authScreen();
    if (!state.inboxAt || Date.now() - state.inboxAt > 15000) { state.inboxAt = Date.now(); setTimeout(inboxNow, 0); }
    saveView();
    document.documentElement.removeAttribute('style');   /* незбережені кольори теми не залишаються на інших сторінках */
    stopWork(); var mn = document.getElementById('main'); if (mn) mn.classList.remove('wide');
    if (state.view === 'work') return workView();
    if (state.view === 'orders') return ordersView();
    if (state.view === 'security') return securityView();
    if (state.view === 'layout') return layoutView();
    if (state.view === 'np') return npView();
    if (state.view === 'book') return bookView();
    if (state.view === 'analytics') return analyticsView();
    if (state.view === 'collections') return state.colEditing ? colEditor(state.colEditing) : collectionsView();
    return state.editing ? editorView(state.editing) : productsView();
  }

  /* ---------------- товари ---------------- */
  /* пошук як на сайті (search.js): назва, артикул, колір, розмір, опис; спершу точний артикул */
  function findProducts(list, q) {
    q = String(q || '').trim(); if (!q) return list;
    if (/^\d+$/.test(q)) { var hit = list.filter(function (p) { return p.id === q; }).concat(list.filter(function (p) { return p.id !== q && p.id.indexOf(q) === 0; })); if (hit.length) return hit; }
    return window.UlSearch.build(list.map(function (p) { return { id: p.id, title: p.title, desc: p.description, p: p, variants: (p.sizes || []).map(function (z) { return { size: z.size, colorName: z.colorName }; }) }; }), { label: function () { return ''; }, sectionsOf: function () { return []; } }).search(q).map(function (d) { return d.p; });
  }
  function productsView() {
    shell('<h1>Товари</h1><div id="stats" class="stats"></div><div class="bar"><select id="f"><option value="all">Усі</option><option value="draft">Чернетки (ще не на сайті)</option><option value="published">На сайті</option><option value="archived">Архів</option></select>' +
      '<input id="q" class="grow" type="search" placeholder="Пошук: назва, колір, розмір або артикул"><button class="btn sm" id="newp" type="button">+ Нова сукня</button></div><div id="np"></div><div id="m"></div><div id="list" class="list"><p class="muted">Завантаження…</p></div>');
    $('#f').value = state.filter; $('#q').value = state.q;
    api('GET', '/dashboard').then(function (d) {
      if (!$('#stats')) return; $('#stats').innerHTML = '<div class="stat"><b>' + d.published + '</b><span>на сайті</span></div><div class="stat"><b>' + d.drafts + '</b><span>чернеток</span></div><div class="stat"><b>' + d.pending + '</b><span>очікують оплати</span></div>';
    });
    function load() {
      api('GET', '/products?filter=' + encodeURIComponent(state.filter) + '&q=' + encodeURIComponent(state.q)).then(function (r) {
        if (!$('#list')) return; $('#list').innerHTML = r.products.length ? r.products.map(function (p) {
          return '<button class="item" data-id="' + esc(p.id) + '">' + (p.images[0] ? '<img src="/img/t/' + esc(p.images[0]) + '.jpg" alt="">' : '<div class="ph"></div>') +
            '<span><b>' + esc(p.title) + '</b><small>арт. ' + esc(p.id) + ' · ' + money(p.price) + ' · ' + (p.sizes.length ? p.sizes.map(function (z) { return esc([z.size, z.colorName].filter(Boolean).join(' ')) + ' ' + z.qty; }).join(' · ') : 'розмірів немає') + '</small></span>' +
            '<span class="badge ' + (p.archived ? 'b-grey' : p.published ? 'b-pub' : 'b-draft') + '">' + (p.archived ? 'Архів' : p.published ? 'На сайті' : 'Чернетка') + '</span></button>';
        }).join('') : '<div class="msg info">' + (state.filter === 'archived' ? 'В архіві порожньо.' : 'Товарів немає. Натисніть «+ Нова сукня».') + '</div>';
        $$('.item').forEach(function (b) { b.addEventListener('click', function () { state.editing = b.dataset.id; render(); }); });
      }).catch(function (e) { msg($('#m'), e.message); });
    }
    load();
    $('#f').addEventListener('change', function () { state.filter = this.value; load(); });
    var t; $('#q').addEventListener('input', function () { var v = this.value; clearTimeout(t); t = setTimeout(function () { state.q = v; load(); }, 250); });
    $('#newp').addEventListener('click', function () {
      var box = $('#np'); if (box.innerHTML) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="card"><h2 style="margin-top:0">Нова сукня</h2><p class="muted">Спершу назва й ціна (ціну підтверджуєте Face ID / Touch ID). Далі в картці — фото, розміри, кількість («Поставка +»), публікація.</p>' +
        '<div class="inl"><label class="field grow">Назва<input class="lin" id="npT" maxlength="120" placeholder="Сукня «Льон»"></label><label class="field">Ціна, ₴<input class="lin" id="npP" inputmode="decimal" style="max-width:120px"></label><label class="field">Артикул (необов’язково)<input class="lin" id="npC" maxlength="9" inputmode="numeric" style="max-width:120px" placeholder="сам"></label></div>' +
        '<div id="npm"></div><div class="row"><button class="btn" id="npS" type="button">Створити</button> <button class="btn ghost" id="npX" type="button">Скасувати</button></div></div>';
      $('#npX').onclick = function () { box.innerHTML = ''; };
      $('#npS').onclick = function () {
        var b = this, t = $('#npT').value.trim(), c = $('#npC').value.trim();
        if (t.length < 2) return msg($('#npm'), 'Вкажіть назву');   // помилки — до відбитка, щоб не витрачати його даремно
        if (!priceOk($('#npP').value)) return msg($('#npm'), 'Вкажіть ціну цілим числом гривень, наприклад 2450');
        if (c && !/^[1-9]\d{0,8}$/.test(c)) return msg($('#npm'), /^\d+$/.test(c) ? 'Артикул не може починатися з нуля' : 'Артикул — лише цифри');
        b.disabled = true;
        stepUpKey().then(function (tok) { return api('POST', '/products', { title: $('#npT').value, price: $('#npP').value, code: $('#npC').value, stepUp: tok }); })
          .then(function (p) { state.editing = p.id; render(); }).catch(function (e) { b.disabled = false; msg($('#npm'), friendly(e)); });
      };
      $('#npT').focus();
    });
  }

  /* ---------------- редактор товару ---------------- */
  /* вибір кольору: 1–4 кольори в одному кружечку (клітинка, смужка…), кожен — палітра, піпетка (Chrome/Edge) або код #RRGGBB; назва для покупця */
  var EYE = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4.5l5 5M17 3a2.1 2.1 0 013 3l-2 2-3-3 2-2zM15 8l-9 9-2.5.5.5-2.5 9-9"/></svg>';
  /* фон кружечка: 2 кольори — діагональ 45°, 3 — «Y», 4 — «плюс» */
  function swBg(str) {
    var l = String(str || '').split(',').filter(Boolean);
    if (l.length < 2) return l[0] || 'transparent';
    if (l.length === 2) return 'conic-gradient(from 45deg,' + l[0] + ' 0 180deg,' + l[1] + ' 180deg 360deg)';
    if (l.length === 3) return 'conic-gradient(from -60deg,' + l[0] + ' 0 120deg,' + l[1] + ' 120deg 240deg,' + l[2] + ' 240deg 360deg)';
    return 'conic-gradient(' + l[0] + ' 0 90deg,' + l[1] + ' 90deg 180deg,' + l[2] + ' 180deg 270deg,' + l[3] + ' 270deg 360deg)';
  }
  function colorPick(id, hex, name) {
    var l = String(hex || '').split(',').filter(Boolean);
    return '<span class="cp" data-cp="' + id + '" data-v="' + esc(l.join(',')) + '"><span class="cp__sw' + (l.length ? '' : ' is-none') + '" style="' + (l.length ? 'background:' + swBg(l.join(',')) : '') + '" title="Як бачить покупець"></span>' +
      '<span class="cp__list">' + (l.length ? l : ['']).map(function (h, i) {
        return '<span class="cp__one"><label class="cp__mini" style="' + (h ? 'background:' + h : '') + '" title="Обрати колір"><input type="color" data-k="' + i + '" value="' + (h || '#ffffff') + '"></label>' +
          (window.EyeDropper ? '<button type="button" class="ib sm cp__eye" data-k="' + i + '" title="Піпетка: взяти колір з екрана" aria-label="Піпетка">' + EYE + '</button>' : '') +
          '<input class="lin cp__hex" data-k="' + i + '" value="' + esc(h) + '" maxlength="7" spellcheck="false" placeholder="#код">' +
          (l.length > 1 ? '<button type="button" class="ib sm cp__rm" data-k="' + i + '" title="Прибрати цей колір" aria-label="Прибрати">✕</button>' : '') + '</span>';
      }).join('') + (l.length && l.length < 4 ? '<button type="button" class="btn ghost sm cp__add">+ ще колір у кружечок</button>' : '') + '</span>' +
      '<label class="cp__nm">Назва кольору для покупця<input class="lin cp__name" value="' + esc(name || '') + '" maxlength="30" placeholder="напр. пудровий, клітинка"></label>' +
      (l.length ? '<button type="button" class="ib sm cp__x" title="Без кольору" aria-label="Прибрати колір повністю">✕</button>' : '') + '</span>';
  }
  function bindPicks(root, onChange) {
    $$('.cp', root).forEach(function (el) {
      var id = el.dataset.cp, nm = $('.cp__name', el);
      function list() { return String(el.dataset.v || '').split(',').filter(Boolean); }
      function redraw(l) { var nn = nm.value; var tmp = document.createElement('span'); tmp.innerHTML = colorPick(id, l.join(','), nn); var ne = tmp.firstChild; el.replaceWith(ne); onChange(id, l.join(','), nn.trim()); bindPicks(ne.parentNode, onChange); }
      function setK(k, v) { var l = list(); v = (v || '').toLowerCase(); if (!v) return; if (k >= l.length) l.push(v); else l[k] = v; redraw(l); }
      $$('input[type=color]', el).forEach(function (i) { i.addEventListener('change', function () { setK(+i.dataset.k, i.value); }); });
      $$('.cp__eye', el).forEach(function (b) { b.addEventListener('click', function () { new window.EyeDropper().open().then(function (r) { setK(+b.dataset.k, r.sRGBHex); }).catch(function () {}); }); });
      $$('.cp__hex', el).forEach(function (hx) { hx.addEventListener('change', function () { var v = hx.value.trim(); if (!v) return; v = v.replace(/^#?/, '#'); if (/^#[0-9a-fA-F]{3}$/.test(v)) v = '#' + v.slice(1).split('').map(function (c) { return c + c; }).join(''); if (!/^#[0-9a-fA-F]{6}$/.test(v)) { alert('Код кольору має вигляд #RRGGBB, наприклад #f2c6c2'); hx.value = ''; return; } setK(+hx.dataset.k, v); }); });
      $$('.cp__rm', el).forEach(function (b) { b.addEventListener('click', function () { var l = list(); l.splice(+b.dataset.k, 1); redraw(l); }); });
      var add = $('.cp__add', el); if (add) add.addEventListener('click', function () { var l = list(); if (l.length < 4) { l.push(l[l.length - 1] || '#ffffff'); redraw(l); } });
      var x = $('.cp__x', el); if (x) x.addEventListener('click', function () { nm.value = ''; redraw([]); });
      nm.addEventListener('input', function () { onChange(id, list().join(','), nm.value.trim()); });
    });
  }
  function optA(i, full) { var o = ''; if (i.color || i.hex) o += ', ' + (i.hex ? '<i class="dot" style="background:' + swBg(i.hex) + '"></i>' : '') + (full ? 'колір ' : '') + esc(i.color || i.hex); if (i.size) o += ', ' + (full ? 'розмір ' : '') + esc(i.size); return o; }
  /* обрізка фото перед додаванням: рамка у форматі сайту (3:4) — рухати пальцем/мишею, кути й повзунок змінюють розмір (формат той самий).
     Повертає {full, thumb} у base64 або null, якщо фото пропустили. */
  var CROP_W = 3, CROP_H = 4;
  function cropPhoto(file, n, total) {
    return createImageBitmap(file, { imageOrientation: 'from-image' }).catch(function () { throw new Error('Не вдалося відкрити фото «' + file.name + '»: файл пошкоджений або це не фото'); }).then(function (bmp) { return new Promise(function (done) {
      var el = document.createElement('div'); el.className = 'ssale'; document.body.appendChild(el);
      el.innerHTML = '<div class="card ssale__box crp__box"><h2 style="margin-top:0">Обріжте фото' + (total > 1 ? ' <span class="muted">' + n + ' з ' + total + '</span>' : '') + '</h2>' +
        '<p class="muted">Рамка — у форматі фото на сайті. Перетягніть її на модель; потягніть за кут або повзунком зменште рамку, щоб наблизити.</p>' +
        '<div class="crp"><canvas></canvas><div class="crp__f"><i data-c="-1,-1"></i><i data-c="1,-1"></i><i data-c="-1,1"></i><i data-c="1,1"></i></div></div>' +
        '<label class="field crp__z">Наближення<input type="range" min="30" max="100" value="100"></label>' +
        '<div class="row"><button class="btn" data-ok type="button">Готово</button><button class="btn ghost" data-skip type="button">Пропустити це фото</button></div></div>';
      var stage = $('.crp', el), cv = $('canvas', el), fr = $('.crp__f', el), zr = $('input[type=range]', el);
      var avail = Math.min($('.crp__box', el).clientWidth - 32, 640), sc = Math.min(avail / bmp.width, (window.innerHeight * 0.58) / bmp.height);
      var dw = Math.round(bmp.width * sc), dh = Math.round(bmp.height * sc), dpr = window.devicePixelRatio || 1;
      stage.style.width = dw + 'px'; stage.style.height = dh + 'px'; cv.width = dw * dpr; cv.height = dh * dpr; cv.style.width = dw + 'px'; cv.style.height = dh + 'px';
      cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      var maxW = Math.min(dw, dh * CROP_W / CROP_H), minW = Math.min(maxW, 60), f = { w: maxW, h: maxW * CROP_H / CROP_W };
      zr.min = Math.ceil(minW / maxW * 100);   // повзунок — рівно до найменшої рамки
      f.x = (dw - f.w) / 2; f.y = (dh - f.h) / 2;
      function draw() { fr.style.left = f.x + 'px'; fr.style.top = f.y + 'px'; fr.style.width = f.w + 'px'; fr.style.height = f.h + 'px'; zr.value = Math.round(f.w / maxW * 100); }
      function clampPos() { f.x = Math.max(0, Math.min(dw - f.w, f.x)); f.y = Math.max(0, Math.min(dh - f.h, f.y)); }
      function setW(w, cx, cy) { f.w = Math.max(minW, Math.min(maxW, w)); f.h = f.w * CROP_H / CROP_W; f.x = cx - f.w / 2; f.y = cy - f.h / 2; clampPos(); draw(); }
      draw();
      var drag = null;
      fr.addEventListener('pointerdown', function (e) {
        e.preventDefault(); fr.setPointerCapture(e.pointerId);
        var c = e.target.dataset.c;
        if (c) { var sx = +c.split(',')[0], sy = +c.split(',')[1]; drag = { sx: sx, sy: sy, ax: sx > 0 ? f.x : f.x + f.w, ay: sy > 0 ? f.y : f.y + f.h }; }
        else drag = { mx: e.clientX - f.x, my: e.clientY - f.y };
      });
      fr.addEventListener('pointermove', function (e) {
        if (!drag) return; var r = stage.getBoundingClientRect();
        if (drag.sx) {
          var px = e.clientX - r.left, py = e.clientY - r.top, roomX = drag.sx > 0 ? dw - drag.ax : drag.ax, roomY = drag.sy > 0 ? dh - drag.ay : drag.ay;
          var w = Math.max(minW, Math.min(Math.max(Math.abs(px - drag.ax), Math.abs(py - drag.ay) * CROP_W / CROP_H), roomX, roomY * CROP_W / CROP_H));
          f.w = w; f.h = w * CROP_H / CROP_W; f.x = drag.sx > 0 ? drag.ax : drag.ax - w; f.y = drag.sy > 0 ? drag.ay : drag.ay - f.h;
        } else { f.x = e.clientX - drag.mx; f.y = e.clientY - drag.my; clampPos(); }
        draw();
      });
      fr.addEventListener('pointerup', function () { drag = null; }); fr.addEventListener('pointercancel', function () { drag = null; });
      zr.addEventListener('input', function () { setW(maxW * zr.value / 100, f.x + f.w / 2, f.y + f.h / 2); });
      function out(hmax, q) {
        var sh = f.h / sc, sw = f.w / sc, h = Math.round(Math.min(hmax, sh)), w = Math.round(h * CROP_W / CROP_H), c2 = document.createElement('canvas');
        c2.width = w; c2.height = h; var cx = c2.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, w, h); cx.imageSmoothingQuality = 'high';
        cx.drawImage(bmp, f.x / sc, f.y / sc, sw, sh, 0, 0, w, h);
        return new Promise(function (res, rej) { c2.toBlob(function (b) { b ? res(b) : rej(new Error('Не вдалося обробити фото')); }, 'image/jpeg', q); }).then(function (b) { return b.arrayBuffer(); }).then(buf2b64);
      }
      $('[data-ok]', el).onclick = function () { this.disabled = true; Promise.all([out(1400, 0.85), out(700, 0.8)]).then(function (r) { el.remove(); done({ full: r[0], thumb: r[1] }); }, function (e) { el.remove(); alert(e.message); done(null); }); };
      $('[data-skip]', el).onclick = function () { el.remove(); done(null); };
    }); });
  }
  /*
   * Віконце дії з наявністю для одного розміру: продаж у магазині, «Поставка +», «Мінус −» (з причиною), «Відкласти для клієнтки».
   * z = { sku, title, size, color, qty, price }; kind = 'sale'|'in'|'out'|'hold'; after(r) — після успіху.
   */
  function stockDialog(z, kind, after) {
    var old = $('#sdlg'); if (old) old.remove();
    var el = document.createElement('div'); el.id = 'sdlg'; el.className = 'ssale'; document.body.appendChild(el);
    var T = { sale: 'Продано в магазині', in: 'Поставка +', out: 'Мінус −', hold: 'Відкласти для клієнтки' }[kind];
    var tomorrow = shiftDay(kyivDay(), 1);   // за Києвом, не за UTC
    el.innerHTML = '<div class="ssale__box card" role="dialog" aria-label="' + T + '"><h2 style="margin:0">' + T + '</h2><p class="muted">' + esc(z.title) + ' · <b>' + esc([z.size, z.color].filter(Boolean).join(' ') || '—') + '</b> · зараз ' + z.qty + ' шт.</p>' +
      '<div class="inl"><label class="field">Кількість<input class="lin" id="sdQ" type="number" min="1" value="1" inputmode="numeric" style="max-width:90px"></label>' +
      (kind === 'sale' ? '<label class="field">Ціна за 1, ₴<input class="lin" id="sdP" inputmode="decimal" value="' + z.price + '" style="max-width:120px"></label>' : '') +
      (kind === 'hold' ? '<label class="field">Для кого<input class="lin" id="sdC" maxlength="80" placeholder="Ім’я клієнтки"></label><label class="field">До якої дати<input class="lin" id="sdU" type="date" value="' + tomorrow + '"></label>' : '') + '</div>' +
      (kind === 'out' ? '<div class="pick2"><label class="chk"><input type="radio" name="sdR" value="defect"> Брак</label><label class="chk"><input type="radio" name="sdR" value="lost"> Загубили</label><label class="chk"><input type="radio" name="sdR" value="mistake"> Помилились при внесенні</label></div>' : '') +
      (kind === 'sale' || kind === 'out' || kind === 'hold' ? '<label class="field">Коментар' + (kind === 'sale' ? ' (наприклад, «знижка»)' : '') + '<input class="lin" id="sdN" maxlength="200"></label>' : '') +
      '<div data-m></div><div class="row"><button class="btn" id="sdOk" type="button">' + (kind === 'sale' ? 'Записати продаж' : kind === 'in' ? 'Додати' : kind === 'out' ? 'Відняти' : 'Відкласти') + '</button><button class="btn ghost" id="sdX" type="button">Скасувати</button></div></div>';
    $('#sdX').onclick = function () { el.remove(); };
    $('#sdQ').focus(); $('#sdQ').select();
    $('#sdOk').onclick = function () {
      var b = this, body = { sku: z.sku, qty: +$('#sdQ').value, note: $('#sdN') ? $('#sdN').value : '' }; b.disabled = true;
      if (kind === 'sale') body.price = $('#sdP').value;
      if (kind === 'out') { var r = $('input[name=sdR]:checked', el); body.reason = r ? r.value : ''; }
      var req = kind === 'hold' ? api('POST', '/holds', Object.assign(body, { client: $('#sdC').value, until: $('#sdU').value })) : api('POST', '/book', Object.assign(body, { kind: kind }));
      req.then(function (r) { el.remove(); if (after) after(r || {}); }).catch(function (e) { b.disabled = false; msg($('[data-m]', el), e.message); });
    };
  }
  function editorView(id) {
    shell('<p class="muted">Завантаження…</p>');
    api('GET', '/products/' + encodeURIComponent(id)).then(function (p) {
      var imgs = p.images.slice();
      var tg = function (t) { return p.tags.indexOf(t) > -1 ? ' checked' : ''; }; void tg;
      $('#main').innerHTML = '<button class="btn ghost sm" id="back">← До списку</button><h1 style="margin-top:12px">' + esc(p.title) + '</h1>' +
        '<p class="muted">Артикул ' + esc(p.id) + ' · ціна <b>' + money(p.price) + '</b> <button class="lnk" id="price" type="button">змінити ціну</button>' + (p.archived ? ' · <span class="badge b-grey">в архіві</span>' : '') + '</p><div id="m"></div>' +
        '<label class="field">Назва на сайті<input id="title" maxlength="140" value="' + esc(p.title) + '"></label>' +
        '<label class="field">Опис<textarea id="desc" maxlength="2000">' + esc(p.description) + '</textarea></label>' +
        '<h2>Де показувати товар</h2>' + placeHtml(p) +
        '<h2>Фото</h2><p class="muted">Перше фото показується в каталозі, друге з’являється при наведенні. Рекомендуємо: спочатку на моделі, потім на білому фоні.</p><div class="imgs" id="imgs"></div>' +
        '<label class="btn ghost sm" style="cursor:pointer">Додати фото<input id="file" type="file" accept="image/*" multiple hidden></label>' +
        '<h2>Кольори, розміри та кількість</h2><p class="muted">Онлайн-оплата віднімає розмір сама. Продаж у магазині, поставку, брак чи «відкласти» — кнопками біля розміру. Продажі записуються в блокнот, поставки й мінуси — в історію нижче. Новий розмір: допишіть його й натисніть «Зберегти», потім «Поставка +».</p>' +
        '<div id="sizes"></div><div class="bar"><button class="btn ghost sm" id="addcol" type="button">+ Додати колір</button></div>' +
        '<details class="hist" id="hist"><summary>Історія поставок і мінусів</summary><div id="histL"></div></details>' +
        '<div class="checks" style="margin-top:18px"><label><input type="checkbox" id="noret"' + (p.noReturn ? ' checked' : '') + '> Не підлягає поверненню. Покупець побачить це на сторінці товару</label><label><input type="checkbox" id="soon"' + (p.soon ? ' checked' : '') + '> Скоро знову в наявності: коли товар закінчиться, на сайті буде «Скоро в наявності» замість «Немає в наявності»</label><label><input type="checkbox" id="pub"' + (p.published ? ' checked' : '') + (p.archived ? ' disabled' : '') + '> <b>Показувати на сайті</b></label></div>' +
        '<div class="sticky"><button class="btn" id="save">Зберегти</button><button class="btn ghost" id="cancel">Скасувати зміни</button><span class="grow"></span>' + (p.archived ? '<button class="btn ghost" id="unarch" type="button">Повернути з архіву</button>' : '<button class="btn ghost" id="arch" type="button">Прибрати в архів</button>') + '</div>';
      var groups = []; (p.sizes || []).forEach(function (x) { var k = x.color || ''; var g = groups.filter(function (y) { return (y.color || '') === k; })[0]; if (!g) { g = { color: x.color || '', colorName: x.colorName || '', rows: [] }; groups.push(g); } g.rows.push({ sku: x.sku, size: x.size || '', qty: x.qty, reserved: x.reserved, held: x.held }); });
      if (!groups.length) groups.push({ color: '', colorName: '', rows: [] });
      function flatSizes() { var out = []; groups.forEach(function (g) { g.rows.forEach(function (x) { if (String(x.size).trim()) out.push({ sku: x.sku || null, size: x.size, color: g.color, colorName: g.colorName }); }); }); return out; }
      function drawSizes() {
        var box = $('#sizes'); if (!box) return;
        box.innerHTML = groups.map(function (g, gi) {
          return '<div class="cgrp"><div class="cgrp__h"><span class="lbl">Колір</span>' + colorPick('g' + gi, g.color, g.colorName) + (groups.length > 1 ? '<button type="button" class="btn ghost sm cgrp__del" data-gdel="' + gi + '">Видалити цей колір</button>' : '') + '</div>' +
            (g.rows.length ? g.rows.map(function (x, i) {
              return '<div class="szrow"><input class="lin" data-s="size" data-g="' + gi + '" data-i="' + i + '" maxlength="10" value="' + esc(x.size) + '" placeholder="Розмір">' +
                (x.sku ? '<span class="szq"><b>' + x.qty + '</b> шт.' + (x.reserved ? ' · з них оплачено онлайн ' + x.reserved : '') + (x.held ? ' · з них відкладено ' + x.held : '') + '</span><span class="szb"><button class="btn sm" type="button" data-op="sale" data-g="' + gi + '" data-i="' + i + '">Продано</button><button class="btn ghost sm" type="button" data-op="in" data-g="' + gi + '" data-i="' + i + '">Поставка +</button><button class="btn ghost sm" type="button" data-op="out" data-g="' + gi + '" data-i="' + i + '">Мінус −</button><button class="btn ghost sm" type="button" data-op="hold" data-g="' + gi + '" data-i="' + i + '">Відкласти</button></span>' : '<span class="muted">новий — збережіть, потім «Поставка +»</span>') +
                (x.qty || x.reserved || x.held ? '' : '<button class="lnk" type="button" data-del="' + gi + ':' + i + '">прибрати</button>') + '</div>';
            }).join('') : '<p class="muted">Розмірів ще немає.</p>') +
            '<div class="bar"><input data-qadd="' + gi + '" placeholder="Швидко: S, M, L або 42, 44, 46" class="grow lin"><button class="btn ghost sm" data-qbtn="' + gi + '" type="button">Додати розміри</button></div></div>';
        }).join('');
        bindPicks(box, function (id, c, n) { var g = groups[+id.slice(1)]; g.color = c; g.colorName = n; });
        $$('[data-s]', box).forEach(function (inp) { inp.addEventListener('input', function () { groups[+inp.dataset.g].rows[+inp.dataset.i].size = inp.value; }); });
        $$('[data-del]', box).forEach(function (b) { b.addEventListener('click', function () { var a = b.dataset.del.split(':'); groups[+a[0]].rows.splice(+a[1], 1); drawSizes(); }); });
        $$('[data-gdel]', box).forEach(function (b) { b.addEventListener('click', function () { var g = groups[+b.dataset.gdel]; if (g.rows.some(function (x) { return x.qty || x.reserved || x.held; })) { alert('У цьому кольорі ще є сукні. Спершу «Мінус −» для кожного розміру.'); return; } groups.splice(+b.dataset.gdel, 1); drawSizes(); }); });
        $$('[data-qbtn]', box).forEach(function (b) { b.addEventListener('click', function () { var gi = +b.dataset.qbtn, g = groups[gi], inp = $('[data-qadd="' + gi + '"]', box); inp.value.split(/[,;\s]+/).filter(Boolean).forEach(function (v) { if (!g.rows.some(function (x) { return String(x.size).toLowerCase() === v.toLowerCase(); })) g.rows.push({ size: v, qty: 0 }); }); drawSizes(); }); });
        $$('[data-op]', box).forEach(function (b) { b.addEventListener('click', function () {
          var g = groups[+b.dataset.g], x = g.rows[+b.dataset.i];
          stockDialog({ sku: x.sku, title: p.title, size: x.size, color: g.colorName, qty: x.qty, price: p.price }, b.dataset.op, function (r) {
            msg($('#m'), (r.flagged && r.flagged.length ? 'Записано. Увага: цей розмір уже оплачено онлайн (' + r.flagged.join(', ') + ') — перевірте ці замовлення. ' : (b.dataset.op === 'sale' ? 'Записано в блокнот. ' : 'Записано. ')) + (r.warn || '') + (r.cleared && r.cleared.length ? ' Наявність є — знято «перевірте наявність»: ' + r.cleared.join(', ') + '.' : ''), r.flagged && r.flagged.length ? 'err' : 'ok');
            api('GET', '/products/' + encodeURIComponent(p.id)).then(function (np) { np.sizes.forEach(function (z) { groups.forEach(function (gg) { gg.rows.forEach(function (row) { if (row.sku === z.sku) { row.qty = z.qty; row.reserved = z.reserved; row.held = z.held; } }); }); }); drawSizes(); }); drawHist();
          });
        }); });
      }
      drawSizes();
      /* поставки й мінуси цієї сукні: видалити — скасувати дію, запис лишається закресленим */
      function drawHist() {
        var RS = { defect: 'брак', lost: 'загубили', mistake: 'помилка' }, when = function (t) { return new Date(t).toLocaleString('uk-UA', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };
        api('GET', '/products/' + encodeURIComponent(p.id) + '/moves').then(function (r) {
          if (!$('#histL')) return;
          $('#histL').innerHTML = r.moves.length ? r.moves.map(function (m) { return '<div class="bkr' + (m.deleted ? ' del' : '') + '"><div class="grow"><div>' + (m.kind === 'in' ? '<span class="badge b-pub">поставка +</span> ' : '<span class="badge b-grey">мінус −</span> ') + esc([m.size, m.color].filter(Boolean).join(' ')) + ' × ' + m.qty + '</div>' +
            '<small class="muted">' + when(m.at) + (m.reason ? ' · ' + RS[m.reason] : '') + (m.note ? ' · ' + esc(m.note) : '') + (m.deleted ? ' · видалено' : '') + '</small></div>' + (m.deleted ? '' : '<button class="lnk" type="button" data-hdel="' + m.id + '">видалити</button>') + '</div>'; }).join('') : '<p class="muted">Поставок і мінусів ще не було.</p>';
          $$('[data-hdel]').forEach(function (b) { b.onclick = function () { if (!confirm('Видалити запис? Кількість розміру повернеться як була, а запис лишиться закресленим.')) return; b.disabled = true;
            api('POST', '/book/' + b.dataset.hdel + '/delete', {}).then(function () { editorView(p.id); }).catch(function (e) { b.disabled = false; msg($('#m'), e.message); }); }; });
        }).catch(function () {});
      }
      drawHist();
      $('#addcol').addEventListener('click', function () { var last = groups[groups.length - 1]; groups.push({ color: '', colorName: '', rows: (last ? last.rows : []).map(function (x) { return { size: x.size, qty: 0 }; }) }); drawSizes(); });
      function drawImgs() {
        $('#imgs').innerHTML = imgs.map(function (n, i) { return '<div class="im">' + (i === 0 ? '<span class="first">головне</span>' : '') + '<img src="/img/t/' + esc(n) + '.jpg" alt=""><div class="acts"><button data-a="l" data-i="' + i + '" aria-label="Лівіше">←</button><button data-a="d" data-i="' + i + '" aria-label="Видалити">✕</button><button data-a="r" data-i="' + i + '" aria-label="Правіше">→</button></div></div>'; }).join('');
        $$('#imgs button').forEach(function (b) { b.addEventListener('click', function () {
          var i = +b.dataset.i, a = b.dataset.a;
          if (a === 'd') imgs.splice(i, 1); else if (a === 'l' && i > 0) { var t = imgs[i]; imgs[i] = imgs[i - 1]; imgs[i - 1] = t; } else if (a === 'r' && i < imgs.length - 1) { var t2 = imgs[i]; imgs[i] = imgs[i + 1]; imgs[i + 1] = t2; }
          drawImgs();
        }); });
      }
      drawImgs();
      $('#back').addEventListener('click', function () { state.editing = null; render(); });
      $('#cancel').addEventListener('click', function () { render(); });
      $('#price').addEventListener('click', function () {
        var v = prompt('Нова ціна, ₴ (для всіх розмірів). Далі — Face ID / Touch ID', p.price); if (v === null) return;
        if (!priceOk(v)) { msg($('#m'), 'Вкажіть ціну цілим числом гривень, наприклад 2450'); return; }   // до відбитка
        stepUpKey().then(function (tok) { return api('PUT', '/products/' + encodeURIComponent(p.id) + '/price', { price: v, stepUp: tok }); }).then(function () { render(); }).catch(function (e) { msg($('#m'), friendly(e)); });
      });
      if ($('#arch')) $('#arch').addEventListener('click', function () {
        if (!confirm('Прибрати «' + p.title + '» в архів? З сайту вона зникне; історія замовлень і блокнота лишиться. Повернути можна з фільтра «Архів».')) return;
        stepUpKey().then(function (tok) { return api('POST', '/products/' + encodeURIComponent(p.id) + '/archive', { stepUp: tok }); }).then(function () { state.editing = null; render(); }).catch(function (e) { msg($('#m'), friendly(e)); });
      });
      if ($('#unarch')) $('#unarch').addEventListener('click', function () { api('POST', '/products/' + encodeURIComponent(p.id) + '/unarchive', {}).then(function () { render(); }).catch(function (e) { msg($('#m'), e.message); }); });
      $('#file').addEventListener('change', function () {
        var files = Array.prototype.slice.call(this.files), input = this; if (!files.length) return; msg($('#m'), '', 'info');
        var added = 0, errs = [];
        files.reduce(function (chain, f, i) { return chain.then(function () {
          return cropPhoto(f, i + 1, files.length).then(function (r) { if (!r) return; return api('POST', '/products/' + encodeURIComponent(p.id) + '/images', r).then(function (x) { imgs.push(x.name); added++; drawImgs(); }); })
            .catch(function (e) { errs.push(e.message); });   // одне погане фото не зупиняє решту
        }); }, Promise.resolve()).then(function () { msg($('#m'), (added ? 'Фото додано: ' + added + '. Натисніть «Зберегти», щоб порядок і видалення набули чинності.' : 'Фото не додано.') + (errs.length ? ' Не додано: ' + errs.join('; ') : ''), errs.length ? 'err' : added ? 'ok' : 'info'); }).then(function () { input.value = ''; });
      });
      $('#save').addEventListener('click', function () {
        var b = this; b.disabled = true; msg($('#m'), '');
        api('PUT', '/products/' + encodeURIComponent(p.id) + '/sizes', { sizes: flatSizes() })
          .then(function () { return api('PUT', '/products/' + encodeURIComponent(p.id), { title: $('#title').value, description: $('#desc').value, placements: $$('.plc input').filter(function (c) { return c.checked; }).map(function (c) { return +c.value; }), tags: [], images: imgs, published: $('#pub').checked, noReturn: $('#noret').checked, soon: $('#soon').checked }); })
          .then(function (r) { render(); setTimeout(function () { msg($('#m'), r.published ? 'Збережено. Товар видно на сайті.' : 'Збережено (товар не показується на сайті).', 'ok'); }, 300); })
          .catch(function (e) { msg($('#m'), e.message); window.scrollTo(0, 0); }).then(function () { b.disabled = false; });
      });
    }).catch(function (e) { msg($('#main'), e.message); });
  }

  /* ---------------- замовлення ---------------- */
  function copyBtn(text, label) { return '<button class="btn ghost sm" type="button" data-copy="' + esc(text) + '">' + esc(label) + '</button>'; }
  /* ---------------- замовлення: спільна картка (сторінка «Замовлення», «Робоче місце», чат) ---------------- */
  var RST = { requested: ['Заявка: створюємо ТТН', 'b-draft'], awaiting: ['Чекаємо посилку', 'b-draft'], received: ['Отримано: повернути кошти або обмін', 'b-warn'], refunded: ['Кошти повернено', 'b-pub'], exchanged: ['Обміняно', 'b-pub'], rejected: ['Відхилено', 'b-grey'] };
  function retHtml(o, r, ro) {   // ro — лише перегляд (блокнот): без кнопок дій
    var s = RST[r.status] || [r.status, 'b-grey'], a = '';
    if (r.status === 'requested' || r.status === 'awaiting') {
      if (r.npError) a += '<div class="msg err">ТТН повернення не створено: ' + esc(r.npError) + '</div><button class="btn sm" data-ra="ttn" data-r="' + r.id + '">Створити ТТН ще раз</button> ';
      if (!r.ttn) a += '<span class="inl"><input data-rt="' + r.id + '" inputmode="numeric" placeholder="ТТН повернення вручну"><button class="btn ghost sm" data-ra="manual" data-r="' + r.id + '">Зберегти</button></span> ';
      a += '<button class="btn sm" data-ra="received" data-r="' + r.id + '">Посилку отримано — позначити товари</button> <button class="btn danger sm" data-ra="reject" data-r="' + r.id + '">Відхилити</button>';
    }
 if (r.status === 'received') a += '<button class="btn ghost sm" data-ra="exch" data-r="' + r.id + '">Обмін — нове замовлення</button> ';
    if (['received', 'refunded', 'exchanged'].indexOf(r.status) > -1) a += r.restockedAt ? '<span class="badge b-pub">повернуто на сайт ' + dt(r.restockedAt) + '</span> ' : '<button class="btn sm" data-ra="restock" data-r="' + r.id + '" title="Сукня ціла — знову в наявності на сайті (як «Поставка +»)">Повернути на сайт</button> ';
    if (r.status === 'received') a += '<button class="btn sm" data-ra="mref" data-r="' + r.id + '" data-amt="' + r.amount + '" data-cost="' + esc(r.npCost || '') + '">Повернули кошти вручну (' + money(r.amount) + ')</button>';
    return '<div class="ret"><div class="ret__h"><b>Повернення</b><span class="badge ' + s[1] + '">' + esc(s[0]) + '</span><span class="muted">' + dt(r.createdAt) + '</span><b>' + money(r.amount) + '</b></div>' +
      (r.items.length ? '<div>' + r.items.map(function (i) { return '<span class="cbcode">' + esc(String(i.sku).split('~')[0]) + '</span> ' + esc(i.title) + optA(i) + ' × ' + i.qty; }).join('; ') + '</div>' : '<div class="muted">Які товари повертають — побачите, коли прийде посилка.</div>') +
      '<div class="muted">' + (r.fromBranch ? 'Оформлено у відділенні Нової пошти («легке повернення»)' : 'Причина: ' + esc(r.reason) + (r.note ? ' · «' + esc(r.note) + '»' : '')) + '</div>' +
      (r.npTtnStatus && (r.status === 'requested' || r.status === 'awaiting') ? '<div class="muted">Нова пошта: ' + esc(r.npTtnStatus) + '</div>' : '') +
      (r.ttn ? '<div>ТТН повернення: <b>' + esc(r.ttn) + '</b> ' + copyBtn(r.ttn, 'Копіювати') + (r.npCost ? ' <span class="muted">доставка ' + esc(r.npCost) + ' ₴</span>' : '') + '</div>' : (r.npNumber ? '<div class="muted">Заявка НП № ' + esc(r.npNumber) + ' · ТТН з’явиться після обробки</div>' : '')) +
      (r.status === 'refunded' ? '<div class="msg ok">Повернено ' + money(r.refund) + '. Не забудьте пробити чек повернення на касі.</div>' : '') +
      (r.status === 'exchanged' ? '<div class="msg ok">' + esc(r.adminNote || 'Обміняно') + '</div>' : '') +
      (r.status === 'rejected' && r.adminNote ? '<div class="muted">Причина відмови: ' + esc(r.adminNote) + '</div>' : '') +
      (a && !ro ? '<div class="row">' + a + '</div>' : '') + '<div class="slot"></div></div>';
  }
  var openOrd = {};   /* які замовлення розгорнуті (зберігається між оновленнями списку) */
  function fmtDay(t) { var d = new Date(t); return d.toLocaleDateString('uk-UA', { day: '2-digit', month: '2-digit' }) + ' ' + d.toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }); }
  function trackHtml(o) {
    var ev = o.npEvents || []; if (!o.npTtn) return '';
    return '<div class="otrack"><div class="otrack__h"><b>Шлях посилки</b>' + (o.npEta && !o.deliveredAt ? '<span class="muted">Плановий час доставки: ' + esc(o.npEta) + '</span>' : '') + '<button class="btn ghost sm" data-a="track" data-id="' + esc(o.id) + '" type="button">Оновити</button></div>' +
      (ev.length ? '<ol class="tl">' + ev.map(function (e, i) { return '<li class="' + (i === ev.length - 1 ? 'on' : '') + '"><span class="tl__t">' + esc(e.status) + (e.place ? '<small>' + esc(e.place) + '</small>' : '') + '</span><span class="muted">' + fmtDay(e.at) + '</span></li>'; }).join('') + '</ol>' : '<p class="muted">Статусів ще немає.</p>') + '</div>';
  }
  function orderCard(o, opt) {
    opt = opt || {}; (window.__ordIdx = window.__ordIdx || {})[o.id] = o;
    var s = o.deliveredAt ? ['Отримано', 'b-pub'] : (STATUS[o.status] || [o.status, 'b-grey']), c = o.customer, btns = '';
    if (o.status === 'paid') btns += '<button class="btn sm" data-a="receipt" data-id="' + esc(o.id) + '">Чек пробито</button> ';
    if (o.npEnabled && !o.npTtn && (o.status === 'paid' || o.status === 'receipt_done')) btns += '<button class="btn sm" data-a="waybill" data-id="' + esc(o.id) + '">Створити накладну НП</button> ';
    if (o.payUrl) btns += copyBtn(o.payUrl, 'Копіювати посилання на оплату') + ' ';
    if (o.attention && o.attention.code === 'exchange_diff') btns += '<button class="btn sm" data-a="exdiff" data-id="' + esc(o.id) + '">Різницю повернуто (' + money(o.exchDiff || 0) + ')</button> ';   // створене в адмінці: клієнтка ще не оплатила
    if (['paid', 'receipt_done', 'shipped', 'needs_attention'].indexOf(o.status) > -1) btns += '<button class="btn ghost sm" data-a="paylink" data-id="' + esc(o.id) + '" title="Посилання на оплату довільної суми, наприклад доплата за обмін">Доплата за посиланням</button> ';
    if (o.status === 'pending_payment') btns += '<button class="btn danger sm" data-a="cancel" data-id="' + esc(o.id) + '">Скасувати</button> ';
    if (o.canHide) btns += '<button class="btn ghost sm" data-a="hide" data-id="' + esc(o.id) + '" title="Випадкове чи дубльоване замовлення: покупець більше не бачитиме його в «Моїх замовленнях», у вас воно лишиться">' + (o.status === 'pending_payment' ? 'Скасувати й прибрати в покупця' : 'Прибрати в покупця') + '</button> ';
    if (o.attention && o.attention.code === 'np_refused') btns += o.restockedAt ? '<span class="badge b-pub">повернуто на сайт</span> ' : '<button class="btn sm" data-a="restock" data-id="' + esc(o.id) + '" title="Посилка приїхала назад і сукня ціла — знову в наявності на сайті">Посилка в магазині — повернути на сайт</button> ';
    if (o.attention && o.attention.code === 'np_refused' && (!(o.refundOnRefuse > 0) || !(o.refundLeft > 0))) btns += '<button class="btn sm" data-a="cancel" data-refused="1" data-id="' + esc(o.id) + '">Посилка повернулась — закрити замовлення</button> ';
    if (o.attention && o.attention.code === 'np_refused' && o.refundOnRefuse > 0 && o.refundLeft > 0) btns += '<button class="btn danger sm" data-a="refund" data-id="' + esc(o.id) + '" data-amt="' + Math.min(o.refundLeft, o.refundOnRefuse) + '">Посилка повернулась — кошти повернуто (' + money(Math.min(o.refundLeft, o.refundOnRefuse)) + ')</button> ';   // повна оплата: сума мінус доставка в обидва боки
    if (o.attention && o.attention.code === 'np_refused' && o.refundLeft > 0 && o.refundLeft > (o.refundOnRefuse || 0)) btns += '<button class="btn ghost sm" data-a="refund" data-id="' + esc(o.id) + '" data-amt="' + o.refundLeft + '" title="Брак, не той товар чи інша наша помилка: доставку оплачуємо ми, покупцю — усі сплачені кошти">Брак / наша помилка — повернуто все (' + money(o.refundLeft) + ')</button> ';
    else if ((o.status === 'paid' || o.status === 'needs_attention') && o.refundLeft > 0 && !(o.attention && o.attention.code === 'np_refused')) {
      if (o.attention && (o.attention.code === 'duplicate_payment' || o.attention.code === 'overpaid') && o.refundLeft > o.prepay) btns += '<button class="btn sm" data-a="refundextra" data-id="' + esc(o.id) + '" data-amt="' + (o.refundLeft - o.prepay) + '">Зайвий платіж повернуто</button> ';
      btns += '<button class="btn danger sm" data-a="refund" data-id="' + esc(o.id) + '" data-amt="' + o.refundLeft + '">Скасувати — кошти повернуто</button> ';
    }
    if (o.status === 'needs_attention' && !(o.refundLeft > 0) && !(o.attention && o.attention.code === 'np_refused')) btns += '<button class="btn danger sm" data-a="cancel" data-id="' + esc(o.id) + '">Скасувати</button> ';
    var stockWarn = o.attention && o.attention.code === 'check_stock';
    if (stockWarn) btns += '<button class="btn sm" data-a="receiptok" data-id="' + esc(o.id) + '">Товар є, все гаразд</button> ';
    else if (stockWarn) btns += '<button class="btn sm" data-a="stockok" data-id="' + esc(o.id) + '">Товар є, все гаразд</button> ';
    if (o.canReturn) btns += '<button class="btn ghost sm" data-a="mkreturn" data-id="' + esc(o.id) + '">Оформити повернення</button> ';
    if (o.chatId && !opt.inChat) btns += '<button class="btn ghost sm" data-a="chat" data-chat="' + o.chatId + '">Чат із покупцем</button> ';
    var imgs = o.items.slice(0, 3).map(function (i) { return i.image ? '<img src="/img/t/' + esc(i.image) + '.jpg" alt="" loading="lazy">' : '<span class="ph"></span>'; }).join('') + (o.items.length > 3 ? '<span class="more">+' + (o.items.length - 3) + '</span>' : '');
    var qty = o.items.reduce(function (a, i) { return a + i.qty; }, 0);
    var next = o.status === 'paid' ? 'Пробийте чек у касі' : o.status === 'receipt_done' && o.npTtn && (!o.npStatusCode || o.npStatusCode === 1) ? 'Здайте посилку у відділення' : '';
    var warnAtt = o.attention && o.status !== 'needs_attention';   // оплачене, але з тривогою (каса, подвійна оплата)
    var sub = [o.staleShip ? 'Посилку не здано понад добу' : '', stockWarn ? 'Перевірте наявність: розмір продали в магазині' : '', next, o.npStatus && !next ? 'НП: ' + o.npStatus : '', o.attention && o.status === 'needs_attention' ? o.attention.text : ''].filter(Boolean)[0] || '';
    var open = !!openOrd[o.id] || !!opt.open;
    return '<div class="order' + (open ? ' open' : '') + (o.status === 'needs_attention' || warnAtt ? ' is-warn' : '') + '" data-oid="' + esc(o.id) + '">' +
      '<button class="ohead" type="button" data-tg="' + esc(o.id) + '" aria-expanded="' + open + '"><span class="othumbs">' + imgs + '</span>' +
      '<span class="ohead__m"><span class="ohead__r"><b>' + esc(o.id) + '</b><span class="badge ' + s[1] + '">' + esc(s[0]) + '</span>' + (o.source === 'offer' ? '<span class="badge b-grey" title="Клієнтка оформила за посиланням, яке ви їй надіслали">Через посилання (Direct)</span>' : o.source === 'admin' ? '<span class="badge b-grey">Створено в адмінці</span>' : o.source === 'exchange' ? '<span class="badge b-grey" title="Замовлення-обмін: у виручку йде лише доплата">Обмін</span>' : '') + (o.hiddenAt ? '<span class="badge b-grey" title="Покупець не бачить це замовлення">приховано</span>' : '') + '</span><span class="ohead__c">' + esc(c.name) + ' · ' + qty + ' шт. · ' + dt(o.createdAt) + '</span>' + (sub ? '<span class="ohead__s">' + esc(sub.charAt(0).toUpperCase() + sub.slice(1)) + '</span>' : '') + '</span>' +
      '<span class="ohead__p"><b>' + money(o.total) + '</b>' + (o.cod > 0 ? '<small>' + money(o.prepay).replace(' ₴', '') + ' + ' + money(o.cod) + '</small>' : '') + '</span><svg class="chev" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>' +
      '<div class="obody">' +
      (o.staleShip ? '<div class="msg err">Накладну створено понад добу тому, а посилку ще не здано у відділення. Перевірте, чи не переплутали посилки.</div>' : '') +
      (o.attention ? '<div class="msg err">' + esc(o.attention.text.charAt(0).toUpperCase() + o.attention.text.slice(1)) + '</div>' : '') +
      (o.stockHint ? '<div class="msg info">' + esc(o.stockHint) + '</div>' : '') +
      '<div class="ogrid"><div><div class="olbl">Покупець</div><b>' + esc(c.name) + '</b><br><a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a> ' + copyBtn(c.phone, 'Копіювати') + (c.email ? '<br><a href="mailto:' + esc(c.email) + '">' + esc(c.email) + '</a> ' + copyBtn(c.email, 'Копіювати') + mailHtml(o) : '') + (o.paylinks && o.paylinks.length ? '<p class="muted">' + o.paylinks.map(function (p) { return 'Доплата за посиланням: <b>' + money(p.amount) + '</b> — ' + PL_ST[p.state] + (p.state === 'open' ? ' ' + copyBtn(p.url, 'Копіювати посилання') : ''); }).join('<br>') + '</p>' : '') + (c.note ? '<p class="muted">«' + esc(c.note) + '»</p>' : '') + '</div>' +
      '<div><div class="olbl">Доставка</div>' + esc(c.city) + ', ' + esc(c.np) +
      (o.npTtn ? '<div style="margin-top:6px">ТТН <b>' + esc(o.npTtn) + '</b> ' + copyBtn(o.npTtn, 'Копіювати') + ' <a href="/admin/api/orders/' + esc(o.id) + '/waybill.pdf" target="_blank" rel="noopener">Друк</a></div>' : '') +
      (o.npError && !o.npTtn ? '<div class="msg err">Накладну не створено: ' + esc(o.npError) + '</div>' : '') + (o.ttn && o.ttn !== o.npTtn ? '<div class="muted">ТТН: ' + esc(o.ttn) + '</div>' : '') + '</div>' +
      '<div><div class="olbl">Оплата</div>' + (o.cod > 0 ? (o.payFull ? 'Сплачено (monobank): <b>' : 'Передоплата (monobank): <b>') + money(o.prepay) + '</b><br>Контроль оплати на НП: <b>' + money(o.cod) + '</b>' : 'Сплачено: <b>' + money(o.total) + '</b>') +
      (o.refunded > 0 ? '<br>Повернено через банк: <b>' + money(o.refunded) + '</b>' : '') + (o.manualRefunded > 0 ? '<br>Повернено вручну: <b>' + money(o.manualRefunded) + '</b>' : '') + '</div></div>' +
      '<div class="olbl">Товари</div><div class="olist">' + o.items.map(function (i) { return '<div class="oli">' + (i.image ? '<img src="/img/t/' + esc(i.image) + '.jpg" alt="" loading="lazy">' : '<span class="ph"></span>') + '<div><b>' + esc(i.title) + '</b><div class="oli__c"><span class="cbcode" title="Код товару">' + esc(String(i.sku).split('~')[0]) + '</span>' + copyBtn(String(i.sku).split('~')[0], 'Копіювати') + '<span class="muted">' + optA(i, 1).replace(/^, /, '') + ' · ' + i.qty + ' шт.</span></div>' + (o.canEdit ? '<div class="row" style="margin-top:4px"><button class="btn ghost sm" data-a="swap" data-id="' + esc(o.id) + '" data-ix="' + i.idx + '">Замінити</button>' + (o.items.length > 1 ? ' <button class="btn ghost sm" data-a="drop" data-id="' + esc(o.id) + '" data-ix="' + i.idx + '">Прибрати</button>' : '') + '</div>' : '') + '</div><b>' + money(i.price * i.qty) + '</b></div>'; }).join('') + '</div>' +
      (o.hiddenAt ? '<p class="muted">Приховано від покупця ' + dt(o.hiddenAt) + ': у «Моїх замовленнях» його немає.</p>' : '') +
      (o.status === 'paid' ? '<p class="muted">Пробийте ці сукні в касі як звичайний продаж' + (c.email ? ' (щоб покупець отримав електронний чек, вставте в касі його e-mail — кнопка «Копіювати» вище)' : '') + ', роздрукуйте чек і покладіть у посилку, потім натисніть «Чек пробито». Відправку сайт побачить сам, коли посилку приймуть у відділенні.</p>' : '') +
      trackHtml(o) +
      (!o.npTtn && o.status === 'receipt_done' && !opt.view ? '<div class="inl wide" style="margin-top:8px"><input class="ttn" data-t="' + esc(o.id) + '" inputmode="numeric" placeholder="ТТН, якщо відправили без накладної сайту"> <button class="btn ghost sm" data-a="ship" data-id="' + esc(o.id) + '">Позначити відправленим</button></div>' : '') +
      (o.returns || []).map(function (r) { return retHtml(o, r, opt.view); }).join('') +
      (o.intl ? '<div class="intl"><div class="olbl">За кордон · ' + esc(o.intl.country || '') + '</div><p style="margin:0 0 6px"><b>' + esc(o.intl.latinName || '') + '</b><br>' + esc(o.intl.address || '') + '</p>' +
        '<p style="margin:0 0 8px">Доставка за тарифом (сплачено): <b>' + money(o.intl.ship) + '</b>' + (o.intl.actual != null ? ' · фактично: <b>' + money(o.intl.actual) + '</b> · ' + (o.intl.diff > 0 ? 'повернути клієнту <b>' + money(o.intl.diff) + '</b>' : o.intl.diff < 0 ? 'клієнт доплачує <b>' + money(-o.intl.diff) + '</b>' : 'без різниці') : '') + (o.intl.settled ? ' · <span class="badge b-pub">різницю враховано</span>' : '') + '</p>' +
        (o.intl.settled || opt.view ? '' : '<div class="inl wide"><input data-ia="' + esc(o.id) + '" inputmode="decimal" placeholder="Фактична вартість доставки, ₴" value="' + (o.intl.actual != null ? o.intl.actual : '') + '"><button class="btn ghost sm" data-a="intlact" data-id="' + esc(o.id) + '" type="button">Зберегти</button>' + (o.intl.actual != null ? '<button class="btn sm" data-a="intlset" data-id="' + esc(o.id) + '" type="button">' + (o.intl.diff > 0 ? 'Різницю повернуто' : o.intl.diff < 0 ? 'Створити посилання на доплату' : 'Позначити враховано') + '</button>' : '') + '</div><p class="muted">Накладну за кордон оформлюють у відділенні — номер внесіть кнопкою «Відправлено». Повернення різниці — у кабінеті monobank.</p>') + '</div>' : '') +
      (btns && !opt.view ? '<div class="row">' + btns + '</div>' : '') + (opt.view ? '<p class="muted small">Лише перегляд. Дії із замовленням — на робочому місці.</p>' : '') + '<div class="slot"></div></div></div>';
  }
  /* одна «рамка» дії під карткою: сума повернення, причина відмови, вибір товарів для повернення */
  function slotOf(btn) { var sl = btn.closest('.ret') ? btn.closest('.ret').querySelector('.slot') : btn.closest('.order').querySelector('.obody > .slot'); return sl; }
  function bindOrders(root, reload, m, onChat) {
    function done(t) { msg(m, t, 'ok'); reload(); }
    function fail(e) { msg(m, e.message); }
    function restock(path, b) {
      if (!confirm('Сукня ціла й готова до продажу? Розміри з цієї посилки знову з’являться на сайті (запис «Поставка +» з позначкою повернення). Якщо є брак — не повертайте.')) return; b.disabled = true;
      api('POST', path, {}).then(function (x) { done((x.note ? x.note + ' ' : 'Повернуто на сайт: ' + (x.added.join(', ') || 'нічого') + '.') + (x.skipped.length ? ' Не повернуто (розміру вже немає в картці): ' + x.skipped.join(', ') + ' — додайте вручну.' : '')); }).catch(function (e) { b.disabled = false; fail(e); });
    }
    function act(path, body, ok) { return api('POST', path, body || {}).then(function () { done(ok); }).catch(fail); }
    $$('[data-copy]', root).forEach(function (b) { b.addEventListener('click', function () { navigator.clipboard.writeText(b.dataset.copy).then(function () { var t = b.textContent; b.textContent = 'Скопійовано'; setTimeout(function () { b.textContent = t; }, 1200); }); }); });
    $$('[data-tg]', root).forEach(function (h) { h.addEventListener('click', function () {
      var card = h.closest('.order'), id = h.dataset.tg, on = !card.classList.contains('open');
      card.classList.toggle('open', on); h.setAttribute('aria-expanded', on); if (on) openOrd[id] = 1; else delete openOrd[id];
      if (on && card.querySelector('[data-a=track]') && !card.dataset.tracked) { card.dataset.tracked = 1; api('POST', '/orders/' + id + '/track', {}).then(function (x) { var t = document.createElement('div'); t.innerHTML = trackHtml(x); var old = card.querySelector('.otrack'); if (old && t.firstChild) { old.replaceWith(t.firstChild); bindOrders(card.querySelector('.otrack'), reload, m, onChat); } }).catch(function () {}); }
    }); });
    $$('[data-a]', root).forEach(function (b) { b.addEventListener('click', function () {
      var id = b.dataset.id, a = b.dataset.a;
      if (a === 'paylink') { payLinkForm(slotOf(b), { orderRef: id }); return; }
      if (a === 'exdiff') { if (!confirm('Різницю за обмін клієнтці повернуто (у кабінеті monobank або переказом)?')) return; b.disabled = true; act('/orders/' + id + '/exchange-diff', {}, 'Готово: різницю за обмін позначено як повернену.'); return; }
      if (a === 'intlact') { var ia = root.querySelector('[data-ia="' + id + '"]'); b.disabled = true; act('/orders/' + id + '/intl-actual', { amount: (ia && ia.value || '').trim() }, 'Фактичну вартість доставки збережено.'); return; }
      if (a === 'intlset') { if (!confirm('Різницю за доставку врахувати зараз?' )) return; b.disabled = true; api('POST', '/orders/' + id + '/intl-settle', {}).then(function (x) { done(x.payUrl ? 'Посилання на доплату створено — скопіюйте його в картці замовлення й надішліть клієнтці.' : 'Готово: різницю враховано. Поверніть її в кабінеті monobank.'); }).catch(fail); return; }
      if (a === 'stockok') { if (!confirm('Товар для замовлення ' + id + ' точно є і ви його відправите?')) return; b.disabled = true; api('POST', '/orders/' + id + '/receipt-ok', {}).then(function () { done('Готово: позначку знято.'); }).catch(function (e) { b.disabled = false; fail(e); }); return; }
      if (a === 'receiptok') { if (!confirm('Сукня для цього замовлення точно є?')) return; b.disabled = true; api('POST', '/orders/' + id + '/receipt-ok', {}).then(function () { done('Готово: попередження знято.'); }).catch(function (e) { b.disabled = false; fail(e); }); return; }
      if (a === 'track') { b.disabled = true; api('POST', '/orders/' + id + '/track', {}).then(function () { done('Статус оновлено.'); }).catch(function (e) { b.disabled = false; fail(e); }); return; }
      if (a === 'mail') { var kn = b.dataset.k === 'paid' ? '«оплачено»' : 'з номером накладної'; if (!confirm('Надіслати покупцю лист ' + kn + '?')) return; b.disabled = true; b.textContent = 'Надсилаю…'; api('POST', '/orders/' + id + '/mail', { kind: b.dataset.k }).then(function () { done('Лист ' + kn + ' надіслано.'); }).catch(function (e) { b.disabled = false; fail(e); }); return; }
      if (a === 'receipt') { if (confirm('Ви вже пробили чек у касі для ' + id + '?')) act('/orders/' + id + '/receipt', {}, 'Чек позначено як пробитий.'); }
      else if (a === 'waybill') { b.disabled = true; act('/orders/' + id + '/waybill', {}, 'Накладну створено.'); }
      else if (a === 'ship') { var ttn = ($('[data-t="' + id + '"]', root).value || '').trim(); act('/orders/' + id + '/ship', { ttn: ttn }, 'Позначено як відправлене.'); }
      else if (a === 'restock') restock('/orders/' + id + '/restock', b);
      else if (a === 'cancel' && b.dataset.refused) { if (confirm('Посилка вже повернулась до вас (ви забрали її у відділенні)? Закривайте замовлення лише після цього.')) act('/orders/' + id + '/cancel', {}, 'Замовлення закрито. Сукню, що повернулась, додайте в картці товару — «Поставка +», щоб вона знову з’явилась на сайті.'); }
      else if (a === 'cancel') { if (confirm('Скасувати замовлення ' + id + '?')) act('/orders/' + id + '/cancel', {}, 'Замовлення скасовано.'); }
      else if (a === 'refund') refundForm(slotOf(b), '/orders/' + id + '/refund', +b.dataset.amt, '', 'Повернення позначено, замовлення закрито. Пробийте чек повернення на касі, якщо чек продажу вже був.');
      else if (a === 'refundextra') refundForm(slotOf(b), '/orders/' + id + '/refund', +b.dataset.amt, '', 'Повернення зайвого платежу позначено, замовлення лишається в роботі.');
      else if (a === 'chat') { if (onChat) onChat(+b.dataset.chat); else { state.view = 'work'; state.chatId = +b.dataset.chat; render(); } }
      else if (a === 'mkreturn') returnForm(slotOf(b), id);
      else if (a === 'hide') { if (confirm('Прибрати замовлення ' + id + ' у покупця?' + (b.textContent.indexOf('Скасувати') === 0 ? ' Воно ще не оплачене — його буде скасовано.' : '') + ' Покупець більше не бачитиме його на сайті, у вас воно лишиться з позначкою «приховано».')) act('/orders/' + id + '/hide', {}, 'Замовлення прибрано в покупця.'); }
      else if (a === 'drop') { var od = (window.__ordIdx || {})[id], it = od && od.items[+b.dataset.ix]; if (it && confirm('Прибрати з замовлення ' + id + ' «' + it.title + (it.size ? ', ' + it.size : '') + '»? Сума зменшиться на ' + money(it.price * it.qty) + '.')) swapGo(id, { idx: +b.dataset.ix, sku: '' }); }
      else if (a === 'swap') swapForm(slotOf(b), id, +b.dataset.ix);
    }); });
    $$('[data-ra]', root).forEach(function (b) { b.addEventListener('click', function () {
      var r = b.dataset.r, a = b.dataset.ra;
      if (a === 'ttn') { b.disabled = true; act('/returns/' + r + '/ttn', {}, 'ТТН повернення створено.'); }
      else if (a === 'restock') restock('/returns/' + r + '/restock', b);
      else if (a === 'manual') act('/returns/' + r + '/manual-ttn', { ttn: ($('[data-rt="' + r + '"]', root).value || '').trim() }, 'ТТН збережено.');
      else if (a === 'received') {
        var oo = (window.__ordIdx || {})[b.closest('.order').dataset.oid], rr = oo && oo.returns.filter(function (x) { return String(x.id) === String(r); })[0], sl = slotOf(b); if (!oo || !rr) return;
        sl.innerHTML = '<div class="rform"><p><b>Які товари прийшли в посилці повернення?</b> Огляньте їх: без слідів використання, бирки на місці. Сума повернення порахується з позначених.</p>' +
          oo.items.map(function (it) { var pre = rr.items.filter(function (x) { return x.title === it.title && (x.size || '') === (it.size || ''); })[0]; return '<label class="rpick"><input type="checkbox" data-ix="' + it.idx + '"' + (pre ? ' checked' : '') + '> ' + esc(it.title) + optA(it) + ' · ' + money(it.price) + ' <select data-iq="' + it.idx + '">' + Array.from({ length: it.qty }, function (_, k) { return '<option' + (pre && pre.qty === k + 1 ? ' selected' : '') + '>' + (k + 1) + '</option>'; }).join('') + '</select> шт.</label>'; }).join('') +
          '<div class="row"><button class="btn sm" data-ok>Підтвердити отримання</button> <button class="btn ghost sm" data-x>Скасувати</button></div><p class="muted">Наявність на сайті одразу не зміниться: якщо сукня ціла, натисніть потім «Повернути на сайт» у цій заявці. У касі оформіть повернення як зазвичай.</p></div>';
        sl.querySelector('[data-x]').onclick = function () { sl.innerHTML = ''; };
        sl.querySelector('[data-ok]').onclick = function () { var items = $$('[data-ix]', sl).filter(function (c) { return c.checked; }).map(function (c) { return { idx: +c.dataset.ix, qty: +$('[data-iq="' + c.dataset.ix + '"]', sl).value }; }); if (!items.length) { alert('Позначте хоча б один товар'); return; } act('/returns/' + r + '/received', { items: items }, 'Отримання позначено. Тепер поверніть кошти покупцю вручну й натисніть «Повернули кошти вручну».'); };
      }
      else if (a === 'exch') { var oo2 = (window.__ordIdx || {})[b.closest('.order').dataset.oid], rr2 = oo2 && oo2.returns.filter(function (x) { return String(x.id) === String(r); })[0]; if (oo2) newOrderForm(slotOf(b), { customer: oo2.customer, exchangeReturnId: +r, fromOrder: oo2.id, credit: rr2 ? rr2.amount : 0 }, function (t) { done(t); }); }
      else if (a === 'reject') { var sl = slotOf(b); sl.innerHTML = '<div class="inl wide"><input placeholder="Причина відмови (побачить покупець)" maxlength="300"><button class="btn danger sm">Відхилити</button><button class="btn ghost sm" data-x>Скасувати</button></div>';
        sl.querySelector('[data-x]').onclick = function () { sl.innerHTML = ''; }; var inp = sl.querySelector('input'); inp.focus();
        sl.querySelector('.danger').onclick = function () { act('/returns/' + r + '/reject', { note: inp.value }, 'Повернення відхилено.'); }; }
      else if (a === 'refund') refundForm(slotOf(b), '/returns/' + r + '/refund', +b.dataset.amt, b.dataset.cost, 'Кошти повернено. Пробийте чек повернення на касі.');
      else if (a === 'mref') { var ms = slotOf(b); ms.innerHTML = '<div class="inl wide"><span>Сума, ₴</span><input inputmode="decimal" value="' + b.dataset.amt + '" style="width:110px"><input placeholder="Коментар (необов’язково)" maxlength="200"><button class="btn sm">Позначити повернення</button><button class="btn ghost sm" data-x>Скасувати</button></div><p class="muted" style="margin:6px 0 0">Перекажіть гроші покупцю самі (з рахунку ФОП на його картку), потім позначте тут. Сайт нічого не переказує.' + (b.dataset.cost ? ' Доставка повернення коштувала ' + esc(b.dataset.cost) + ' ₴.' : '') + '</p>';
        ms.querySelector('[data-x]').onclick = function () { ms.innerHTML = ''; }; var mi = ms.querySelectorAll('input');
        ms.querySelector('.btn:not(.ghost)').onclick = function () {
          var body = { amount: mi[0].value.trim(), note: mi[1].value };
          api('POST', '/returns/' + r + '/manual-refund', body).catch(function (e) { if (e.code === 'over_return' && confirm(e.message + '?')) { body.confirmOver = true; return api('POST', '/returns/' + r + '/manual-refund', body); } throw e; })
            .then(function () { done('Повернення позначено. Пробийте чек повернення на касі.'); }).catch(fail); }; }
    }); });
    function swapGo(id, body) {
      return api('POST', '/orders/' + id + '/items', body).then(function (r) {
        done('Товар замінено. Нова сума ' + money(r.total) + '.' + (r.cod > 0 ? ' На пошті покупець доплатить ' + money(r.cod) + ' («Контроль оплати»).' : '') + (r.surcharge > 0 ? ' Покупець має доплатити ' + money(r.surcharge) + ' за посиланням — скопіюйте його в картці замовлення й надішліть. Накладна створиться після оплати.' : '') + (r.overpaid > 0 ? ' Покупець переплатив ' + money(r.overpaid) + ': поверніть різницю в кабінеті monobank і натисніть «Зайвий платіж повернуто».' : '') + (r.waybill ? ' Накладну перестворено: ' + r.waybill + '.' : '') + ' Напишіть покупцю про заміну.');
      }).catch(fail);
    }
    /* заміна товару: пошук як на сайті, наявність, кількість */
    function swapForm(sl, id, ix) {
      var od = (window.__ordIdx || {})[id], it = od && od.items[ix]; if (!it) return;
      sl.innerHTML = '<div class="rform"><b>Замінити «' + esc(it.title) + optA(it) + '» (' + it.qty + ' шт.)</b><div class="inl wide"><input data-sq placeholder="Назва, колір або артикул" autocomplete="off"> <span>шт.</span><input data-sn type="number" min="1" max="10" value="' + it.qty + '" style="width:64px"> <button class="btn ghost sm" data-x>Скасувати</button></div><div data-sl class="npl"></div>' +
        '<p style="margin:8px 0 4px"><b>Якщо новий товар дорожчий, покупець доплатить:</b></p><label class="chk"><input type="radio" name="via' + id + '" value="cod" checked> на пошті («Контроль оплати» в накладній)</label> <label class="chk"><input type="radio" name="via' + id + '" value="link"> за посиланням на оплату (накладна — після оплати)</label>' +
        '<p class="muted">Покупець має погодитись на заміну. Нова сума порахується за поточною ціною; якщо дешевше — повернете різницю вручну. Накладну сайт перестворить сам.</p></div>';
      var q = $('[data-sq]', sl), lst = $('[data-sl]', sl), tm = null; q.focus();
      $('[data-x]', sl).onclick = function () { sl.innerHTML = ''; };
      q.addEventListener('input', function () { clearTimeout(tm); var t = q.value.trim(); if (t.length < 2) { lst.innerHTML = ''; return; } tm = setTimeout(function () {
        api('GET', '/variants?q=' + encodeURIComponent(t)).then(function (r) { if (q.value.trim() !== t) return;
          lst.innerHTML = r.items.length ? r.items.map(function (v, k) { var none = v.available !== null && v.available < 1; return '<button type="button" class="npo"' + (none ? ' disabled' : '') + ' data-k="' + k + '"><b>' + esc(v.code) + '</b> · ' + esc(v.title) + (v.color ? ', ' + esc(v.color) : '') + (v.size ? ', ' + esc(v.size) : '') + ' · ' + money(v.price) + ' · ' + (v.available === null ? 'наявність невідома' : 'є ' + v.available + ' шт.') + '</button>'; }).join('') : '<p class="muted">Нічого не знайдено.</p>';
          $$('[data-k]', lst).forEach(function (bt) { bt.onclick = function () { var v = r.items[+bt.dataset.k], n = +$('[data-sn]', sl).value || 1;
            if (!confirm('Замінити «' + it.title + (it.size ? ', ' + it.size : '') + '» на «' + v.title + (v.color ? ', ' + v.color : '') + (v.size ? ', ' + v.size : '') + '» × ' + n + ' (' + money(v.price * n) + ')? Покупець погодився?')) return;
            var vi = sl.querySelector('input[name="via' + id + '"]:checked'); swapGo(id, { idx: ix, sku: v.sku, qty: n, via: vi ? vi.value : 'cod' }); }; });
        }).catch(function (e) { lst.innerHTML = '<p class="msg err">' + esc(e.message) + '</p>'; });
      }, 250); });
    }
    function refundForm(sl, path, amt, cost, ok) {
      sl.innerHTML = '<div class="inl wide"><span>Сума, ₴</span><input inputmode="decimal" value="' + amt + '" style="width:110px"><button class="btn sm">Кошти повернуто — позначити</button><button class="btn ghost sm" data-x>Скасувати</button></div>' +
        '<p class="muted" style="margin:6px 0 0"><b>Спершу поверніть гроші самі</b> в кабінеті monobank (web.monobank.ua → Еквайринг → цей платіж → «Повернути»), потім позначте тут. Сайт гроші не переказує.' + (cost ? ' Доставка повернення коштувала ' + esc(cost) + ' ₴: якщо її оплачує покупець, відніміть цю суму.' : '') + '</p>';
      sl.querySelector('[data-x]').onclick = function () { sl.innerHTML = ''; };
      var go = sl.querySelector('.btn:not(.ghost)'), inp = sl.querySelector('input');
      go.onclick = function () { var v = inp.value.trim(), oid = (path.match(/UL-[A-Z0-9]{8}/) || [])[0], o = oid && window.__ordIdx && window.__ordIdx[oid];
        var who = o ? ' покупцю ' + o.customer.name + ' за замовлення ' + o.id + ' (' + o.items.map(function (i) { return i.title + (i.size ? ' ' + i.size : ''); }).join(', ') + ')' : ' на картку покупця';
        if (!confirm('Ви вже повернули ' + v + ' ₴' + who + ' у кабінеті monobank? Позначку не можна скасувати.')) return; go.disabled = true; api('POST', path, { amount: v }).then(function () { done(ok); }).catch(function (e) { go.disabled = false; fail(e); }); };
    }
    function returnForm(sl, id) {
      api('GET', '/orders/' + id).then(function (o) {
        sl.innerHTML = '<div class="rform"><b>Нове повернення</b>' + o.items.map(function (i) { return '<label class="inl"><input type="number" min="0" max="' + i.qty + '" value="0" data-ri="' + i.idx + '" style="width:64px"> ' + esc(i.title) + optA(i) + ' (у замовленні ' + i.qty + ')</label>'; }).join('') +
          '<select data-rr><option value="size">Не підійшов розмір</option><option value="like">Не сподобався товар</option><option value="defect">Брак або пошкодження</option><option value="wrong">Надіслали не той товар</option><option value="other">Інша причина</option></select>' +
          '<div class="row"><button class="btn sm">Створити повернення</button><button class="btn ghost sm" data-x>Скасувати</button></div></div>';
        sl.querySelector('[data-x]').onclick = function () { sl.innerHTML = ''; };
        sl.querySelector('.btn:not(.ghost)').onclick = function () {
          var items = $$('[data-ri]', sl).map(function (x) { return { idx: +x.dataset.ri, qty: +x.value }; }).filter(function (x) { return x.qty > 0; });
          act('/orders/' + id + '/return', { items: items, reason: sl.querySelector('[data-rr]').value }, 'Повернення створено.');
        };
      }).catch(fail);
    }
  }

  /* ---------------- нове замовлення з адмінки: обмін, Instagram, телефон ---------------- */
  /* ---------- листи покупцю: лише кнопкою, за бажанням ---------- */
  function mailHtml(o) {
    var sent = {}; (o.mails || []).forEach(function (x) { sent[x.kind] = x; });
    var st = (o.mails || []).length ? '<div class="muted">Листи: ' + o.mails.map(function (x) { return ({ paid: 'оплачено', shipped: 'накладна' }[x.kind] || x.kind) + (x.status === 'sent' ? ' ✓' + (x.sentAt ? ' ' + new Date(x.sentAt).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '') : x.status === 'failed' ? ' ✗ не доставлено' : x.status === 'skipped' ? ' — не потрібен' : ' — у черзі'); }).join(', ') + '</div>' : '';
    if (!o.mailOn || ['paid', 'receipt_done', 'shipped'].indexOf(o.status) < 0) return st;
    var b = '<button class="btn ghost sm" data-a="mail" data-k="paid" data-id="' + esc(o.id) + '" type="button">' + (sent.paid && sent.paid.status === 'sent' ? 'Ще раз: лист «оплачено»' : 'Надіслати лист «оплачено»') + '</button>';
    if (o.status === 'shipped' && (o.ttn || o.npTtn)) b += ' <button class="btn ghost sm" data-a="mail" data-k="shipped" data-id="' + esc(o.id) + '" type="button">' + (sent.shipped && sent.shipped.status === 'sent' ? 'Ще раз: лист з накладною' : 'Надіслати лист з накладною') + '</button>';
    return st + '<div style="margin-top:6px">' + b + '</div>';
  }

  /* ---------- посилання-кошик для клієнтки ---------- */
  var OFFER_ST = { 'new': 'ще не відкривала', opened: 'відкрила, не оформила', ordered: 'оформила, чекає оплати', paid: 'оплачено', expired: 'термін минув', cancelled: 'скасовано' };
  function offerText(o) { var d = Math.max(1, Math.round((o.expiresAt - o.createdAt) / 864e5)); return 'Вітаємо! Ваше замовлення в Ulyana готове: ' + o.url + ' — залишилось вказати дані доставки й обрати оплату (передоплата або вся сума). Посилання діє ' + d + (d === 1 ? ' день' : d < 5 ? ' дні' : ' днів') + '.'; }
  function offerResult(o) {
    return '<div class="msg ok">Посилання створено (' + o.items.length + ' поз., ' + money(o.total) + '). Надішліть клієнтці в Direct:<br><b style="word-break:break-all">' + esc(o.url) + '</b> ' + copyBtn(o.url, 'Копіювати посилання') +
      '<p style="margin:10px 0 4px">Або готовим повідомленням:</p><div class="muted" style="white-space:pre-wrap">' + esc(offerText(o)) + '</div>' + copyBtn(offerText(o), 'Копіювати повідомлення') + '</div>';
  }
  function bindCopy(root) { $$('[data-copy]', root).forEach(function (cb) { cb.onclick = function () { navigator.clipboard.writeText(cb.dataset.copy).then(function () { cb.textContent = 'Скопійовано'; }); }; }); }
  /* «До виконання»: посилання для клієнток, за якими ще не оплатили (створені, відкриті, оформлені) */
  function offersWaiting(box, reload) {
    api('GET', '/offers').then(function (r) {
      var act = r.offers.filter(function (o) { return o.state === 'new' || o.state === 'opened' || o.state === 'ordered'; });
      if (!act.length) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="card"><h2 style="margin-top:0">Посилання, що чекають оплати (' + act.length + ')</h2><p class="muted">Ви створили — клієнтка ще не оплатила. Після оплати замовлення з’явиться нижче з позначкою «Через посилання (Direct)».</p>' +
        act.map(function (o) {
          var left = Math.max(0, Math.ceil((o.expiresAt - Date.now()) / 864e5));
          return '<div class="inl wide offrow"><div class="grow"><span class="badge b-draft">' + esc(OFFER_ST[o.state]) + '</span> <b>' + money(o.total) + '</b>' + (o.orderId ? ' · ' + esc(o.orderId) : '') +
            ' <span class="muted">· створено ' + new Date(o.createdAt).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + ' · діє ще ' + left + ' дн.</span>' +
            '<div class="muted">' + o.items.map(function (i) { return esc(i.title) + (i.color ? ', ' + esc(i.color) : '') + (i.size ? ', ' + esc(i.size) : '') + ' × ' + i.qty; }).join('; ') + '</div></div>' +
            copyBtn(o.url, 'Копіювати') + ' <button class="btn ghost sm" data-oc="' + esc(o.token) + '" type="button">Скасувати</button></div>';
        }).join('') + '</div>';
      bindCopy(box);
      $$('[data-oc]', box).forEach(function (b) { b.onclick = function () { if (!confirm('Скасувати посилання? Клієнтка більше не зможе ним оплатити.')) return; api('POST', '/offers/' + b.dataset.oc + '/cancel', {}).then(reload).catch(function (e) { alert(e.message); }); }; });
    }).catch(function () { box.innerHTML = ''; });
  }
  /* Оплата на довільну суму: сума, за що, які поля заповнює покупець (галочки). Не замовлення — залишки й накладні не зачіпає */
  var PL_FIELDS = [['name', 'ПІБ'], ['phone', 'Телефон'], ['email', 'E-mail'], ['np', 'Відділення Нової пошти'], ['address', 'Адреса для кур’єра']];
  var PL_ST = { open: 'чекає оплати', paid: 'оплачено', expired: 'прострочено', cancelled: 'скасовано' };
  function payLinkForm(box, pre) {
    box.innerHTML = '<div class="card rform"><h2 style="margin-top:0">Оплата на довільну суму</h2><p class="muted">Наприклад, доплата за обмін на дорожчий товар. Покупець відкриє посилання, заповнить лише відмічене й оплатить через monobank. Залишки й накладні це не зачіпає; чек пробийте на касі самі.</p>' +
      '<div class="inl wide"><label class="field">Сума, ₴<input class="lin" data-pa type="text" inputmode="decimal" placeholder="650"></label><label class="field grow">За що (покупець бачить цей текст)<input class="lin" data-pn type="text" maxlength="140" value="' + esc(pre.orderRef ? 'Доплата за обмін, замовлення ' + pre.orderRef : '') + '"></label></div>' +
      '<label class="field">Замовлення, до якого це стосується <small class="muted">(необов’язково)</small><input class="lin" data-po type="text" placeholder="UL-XXXXXXXX" value="' + esc(pre.orderRef || '') + '"></label>' +
      '<p style="margin:10px 0 4px"><b>Що заповнює покупець</b> <span class="muted">— нічого не відмічено: лише оплата</span></p><div class="plf">' + PL_FIELDS.map(function (f) { return '<label class="chk"><input type="checkbox" data-pf="' + f[0] + '"' + (f[0] === 'name' || f[0] === 'phone' ? ' checked' : '') + '> ' + f[1] + '</label>'; }).join('') + '</div>' +
      '<label class="field">Діє, днів<input class="lin" data-pd type="number" min="1" max="14" value="3" style="max-width:90px"></label>' +
      '<div data-res></div><div class="row"><button class="btn sm" data-go type="button">Створити посилання</button> <button class="btn ghost sm" data-x type="button">Закрити</button></div><div data-pl style="margin-top:14px"></div></div>';
    var q = function (s) { return box.querySelector(s); };
    q('[data-x]').onclick = function () { box.innerHTML = ''; };
    function list() {
      api('GET', '/paylinks').then(function (r) {
        var el = q('[data-pl]'); if (!el) return;
        el.innerHTML = r.paylinks.length ? '<h3 style="margin:0 0 6px">Останні посилання</h3>' + r.paylinks.slice(0, 15).map(function (p) {
          return '<div class="inl wide offrow"><div class="grow"><span class="badge ' + (p.state === 'paid' ? 'b-pub' : p.state === 'open' ? 'b-draft' : 'b-grey') + '">' + PL_ST[p.state] + '</span> <b>' + money(p.amount) + '</b> · ' + esc(p.note) +
            '<div class="muted">' + new Date(p.createdAt).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + (p.customer ? ' · ' + esc([p.customer.name, p.customer.phone, p.customer.email, p.customer.np, p.customer.address].filter(Boolean).join(', ')) : '') + '</div></div>' +
            (p.state === 'open' ? copyBtn(p.url, 'Копіювати') + ' <button class="btn ghost sm" data-pc="' + esc(p.token) + '" type="button">Скасувати</button>' : '') + '</div>';
        }).join('') : '';
        bindCopy(el);
        $$('[data-pc]', el).forEach(function (b) { b.onclick = function () { if (!confirm('Скасувати посилання? Покупець більше не зможе ним оплатити.')) return; b.disabled = true; api('POST', '/paylinks/' + b.dataset.pc + '/cancel', {}).then(list).catch(function (e) { b.disabled = false; alert(e.message); }); }; });
      }).catch(function () {});
    }
    q('[data-go]').onclick = function () {
      var b = this, fields = $$('[data-pf]', box).filter(function (i) { return i.checked; }).map(function (i) { return i.dataset.pf; });
      b.disabled = true;
      api('POST', '/paylinks', { amount: q('[data-pa]').value.trim(), note: q('[data-pn]').value.trim(), orderRef: q('[data-po]').value.trim() || undefined, fields: fields, days: q('[data-pd]').value })
        .then(function (p) { b.disabled = false; q('[data-res]').innerHTML = '<div class="msg ok">Посилання на ' + money(p.amount) + ' створено. Надішліть його покупцю:<br><b style="word-break:break-all">' + esc(p.url) + '</b><br>' + copyBtn(p.url, 'Копіювати посилання') + '</div>'; bindCopy(q('[data-res]')); list(); })
        .catch(function (e) { b.disabled = false; q('[data-res]').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
    };
    list();
  }
  function offersList(box) {
    box.innerHTML = '<div class="card"><h2 style="margin-top:0">Посилання для клієнток</h2><div data-ol><p class="muted">Завантаження…</p></div><div class="row"><button class="btn ghost sm" data-x type="button">Закрити</button></div></div>';
    box.querySelector('[data-x]').onclick = function () { box.innerHTML = ''; };
    api('GET', '/offers').then(function (r) {
      var el = box.querySelector('[data-ol]');
      el.innerHTML = r.offers.length ? r.offers.map(function (o) {
        return '<div class="inl wide offrow"><div class="grow"><b>' + new Date(o.createdAt).toLocaleString('uk-UA', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) + '</b> · ' + money(o.total) + ' · <span' + (o.state === 'paid' ? ' style="color:#2a7a3b;font-weight:600"' : '') + '>' + esc(OFFER_ST[o.state] || o.state) + '</span>' + (o.orderId ? ' · ' + esc(o.orderId) : '') +
          '<div class="muted">' + o.items.map(function (i) { return esc(i.title) + (i.color ? ', ' + esc(i.color) : '') + (i.size ? ', ' + esc(i.size) : '') + ' × ' + i.qty; }).join('; ') + '</div></div>' +
          (o.state !== 'paid' && o.state !== 'cancelled' && o.state !== 'expired' ? copyBtn(o.url, 'Копіювати') + ' <button class="btn ghost sm" data-oc="' + esc(o.token) + '" type="button">Скасувати</button>' : '') + '</div>';
      }).join('') : '<p class="muted">Посилань ще немає. Створіть: «+ Нове замовлення» → «Посилання для клієнтки».</p>';
      bindCopy(el);
      $$('[data-oc]', el).forEach(function (b) { b.onclick = function () { if (!confirm('Скасувати посилання? Клієнтка більше не зможе ним оплатити.')) return; api('POST', '/offers/' + b.dataset.oc + '/cancel', {}).then(function () { offersList(box); }).catch(function (e) { alert(e.message); }); }; });
    }).catch(function (e) { box.querySelector('[data-ol]').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
  }

  /* «+ Створити»: повноцінне замовлення (сукні з каталогу) або просто оплата на суму (доплата тощо) */
  function createChooser(box, onDone) {
    box.innerHTML = '<div class="card"><h2 style="margin-top:0">Що створюємо?</h2><div class="pick2"><button class="opt" data-c="order" type="button"><span><b>Замовлення</b><small>Ви обираєте сукні з каталогу. Клієнтка отримає посилання й оплатить — або ви самі впишете її дані.</small></span></button>' +
      '<button class="opt" data-c="pay" type="button"><span><b>Оплата на суму</b><small>Просто сума, яку треба оплатити: доплата за обмін, доставка, індивідуальне замовлення.</small></span></button></div><div class="row"><button class="btn ghost sm" data-x type="button">Закрити</button></div></div>';
    box.querySelector('[data-x]').onclick = function () { box.innerHTML = ''; };
    box.querySelector('[data-c=order]').onclick = function () { newOrderForm(box, {}, onDone); };
    box.querySelector('[data-c=pay]').onclick = function () { payLinkForm(box, {}); };
  }
  function newOrderForm(box, pre, onDone) {
    var c = pre.customer || {}, nm = String(c.name || '').trim().split(/\s+/), lines = [], sel = c.npSel || null, addr = c.delivery === 'courier' ? c.addr : null, ex = pre.exchangeReturnId != null;
    box.innerHTML = '<div class="card rform"><h2 style="margin-top:0">' + (ex ? 'Обмін: нове замовлення для ' + esc(c.name || '') : 'Нове замовлення') + '</h2>' +
      '<div class="olbl">Товари</div><div data-lines></div><input class="lin" data-n="iq" placeholder="Додати товар: назва, колір або артикул" autocomplete="off"><div class="npl" data-il></div>' +
      '<div data-cust><div class="inl wide"><input class="lin" data-n="last" placeholder="Прізвище" value="' + esc(nm[0] || '') + '"><input class="lin" data-n="first" placeholder="Ім’я" value="' + esc(nm.slice(1).join(' ')) + '"></div>' +
      '<div class="inl wide"><input class="lin" data-n="phone" placeholder="Телефон 0XX XXX XX XX" value="' + esc(c.phone || '') + '"><input class="lin" data-n="email" placeholder="E-mail (необов’язково)" value="' + esc(c.email || '') + '"></div>' +
      '<div class="olbl">Доставка</div><div data-dl>' + (sel || addr ? '<p>' + esc(c.city || '') + ', ' + esc(c.np || '') + ' <button class="btn ghost sm" data-chg type="button">Інше відділення</button></p>' : '') + '</div>' +
      '<div data-dsearch' + (sel || addr ? ' hidden' : '') + '><input class="lin" data-n="npq" placeholder="Місто і номер відділення, напр. київ 2" autocomplete="off"><div class="npl" data-npl></div></div></div>' +
      (ex ? '<div class="msg info">Обмін: зараховано <b>' + money(pre.credit || 0) + '</b> за повернену сукню. Якщо нова сукня дорожча — різницю клієнтка доплатить, якщо дешевша — сайт нагадає повернути їй різницю.</div><div class="olbl">Якщо нова дорожча — доплата</div><label class="chk"><input type="radio" name="nm-via" value="cod" checked> на пошті («Контроль оплати»)</label> <label class="chk"><input type="radio" name="nm-via" value="link"> за посиланням (накладна — після оплати)</label>'
        : '<div class="olbl">Дані й доставка клієнтки</div><label class="opt"><input type="radio" name="nm-pay" value="offer" checked><span><b>Клієнтка впише сама</b><small>Сайт дасть посилання (наприклад, для Direct): клієнтка відкриє його, впише доставку й обере передоплату чи всю суму.</small></span></label>' +
          '<div data-offer class="inl">Посилання діє <select data-n="days"><option value="1">1 день</option><option value="3" selected>3 дні</option><option value="7">7 днів</option><option value="14">14 днів</option></select></div>' +
          '<label class="opt"><input type="radio" name="nm-pay" value="link"><span><b>Я впишу дані сама</b><small>Впишіть ПІБ, телефон і відділення вище — клієнтці надішлете лише посилання на оплату (діє добу).</small></span></label>' +
          '<div data-link class="inl"><label class="chk"><input type="radio" name="nm-full" value="0" checked> передоплата, решта на пошті</label> <label class="chk"><input type="radio" name="nm-full" value="1"> уся сума</label> <span class="muted">(2 і більше суконь — завжди вся сума)</span></div>') +
      '<p><b data-total>Разом: 0 ₴</b></p><div class="row"><button class="btn sm" data-go type="button">Створити замовлення</button> <button class="btn ghost sm" data-x type="button">Скасувати</button></div><div data-res></div></div>';
    var $b = function (q) { return box.querySelector(q); }, inp = function (n) { return $b('[data-n=' + n + ']'); };
    function payMode() { if (ex) return 'paid'; var r = box.querySelector('[name=nm-pay]:checked'); return r ? r.value : 'link'; }
    function drawPay() { if ($b('[data-paid]')) $b('[data-paid]').hidden = payMode() !== 'paid'; if ($b('[data-link]')) $b('[data-link]').hidden = payMode() !== 'link'; $b('[data-cust]').hidden = payMode() === 'offer'; if ($b('[data-offer]')) $b('[data-offer]').hidden = payMode() !== 'offer'; $b('[data-go]').textContent = payMode() === 'offer' ? 'Створити посилання' : 'Створити замовлення'; }
    $$('[name=nm-pay]', box).forEach(function (r) { r.onchange = drawPay; }); drawPay();
    function drawLines() {
      $b('[data-lines]').innerHTML = lines.length ? lines.map(function (l, i) { return '<div class="inl wide"><span class="grow">' + esc(l.label) + ' · ' + money(l.price) + (l.avail != null ? ' <span class="muted">(є ' + l.avail + ')</span>' : '') + '</span> <input type="number" min="1" max="' + lmax(l) + '" value="' + l.qty + '" data-q="' + i + '" style="width:60px"> шт. <button class="btn ghost sm" data-rm="' + i + '" type="button">✕</button></div>'; }).join('') : '<p class="muted">Ще нічого не додано.</p>';
      $$('[data-q]', box).forEach(function (x) { x.oninput = function () { var l = lines[+x.dataset.q], v = Math.max(1, Math.min(lmax(l), +x.value || 1)); l.qty = v; if (+x.value > v) { x.value = v; $b('[data-res]').innerHTML = '<div class="msg info">«' + esc(l.label) + '»: у наявності лише ' + lmax(l) + ' шт.</div>'; } total(); }; });
      $$('[data-rm]', box).forEach(function (x) { x.onclick = function () { lines.splice(+x.dataset.rm, 1); drawLines(); }; });
      total();
    }
    function lmax(l) { return Math.max(1, Math.min(10, l.avail == null ? 10 : l.avail)); }   // не більше, ніж є в наявності
    function total() { $b('[data-total]').textContent = 'Разом: ' + money(lines.reduce(function (a, l) { return a + l.price * l.qty; }, 0)); }
    drawLines();
    var t1; inp('iq').oninput = function () { clearTimeout(t1); var q = inp('iq').value.trim(); if (q.length < 2) { $b('[data-il]').innerHTML = ''; return; } t1 = setTimeout(function () {
      api('GET', '/variants?q=' + encodeURIComponent(q)).then(function (r) { if (inp('iq').value.trim() !== q) return;
        $b('[data-il]').innerHTML = r.items.length ? r.items.map(function (v, k) { return '<button type="button" class="npo"' + (v.available !== null && v.available < 1 ? ' disabled' : '') + ' data-k="' + k + '"><b>' + esc(v.code) + '</b> · ' + esc(v.title) + (v.color ? ', ' + esc(v.color) : '') + (v.size ? ', ' + esc(v.size) : '') + ' · ' + money(v.price) + ' · ' + (v.available === null ? 'наявність невідома' : 'є ' + v.available + ' шт.') + '</button>'; }).join('') : '<p class="muted">Нічого не знайдено.</p>';
        $$('[data-k]', $b('[data-il]')).forEach(function (bt) { bt.onclick = function () { var v = r.items[+bt.dataset.k], ex2 = lines.filter(function (l) { return l.sku === v.sku; })[0];
          if (ex2) { if (ex2.qty >= lmax(ex2)) { $b('[data-res]').innerHTML = '<div class="msg info">«' + esc(ex2.label) + '»: у наявності лише ' + lmax(ex2) + ' шт.</div>'; } ex2.qty = Math.min(lmax(ex2), ex2.qty + 1); }
          else lines.push({ sku: v.sku, qty: 1, price: v.price, avail: v.available, label: v.title + (v.color ? ', ' + v.color : '') + (v.size ? ', ' + v.size : '') + ' (' + v.code + ')' });
          inp('iq').value = ''; $b('[data-il]').innerHTML = ''; drawLines(); }; });
      }).catch(function (e) { $b('[data-il]').innerHTML = '<p class="msg err">' + esc(e.message) + '</p>'; }); }, 250); };
    var chg = $b('[data-chg]'); if (chg) chg.onclick = function () { sel = null; addr = null; $b('[data-dl]').innerHTML = ''; $b('[data-dsearch]').hidden = false; inp('npq').focus(); };
    var t2; inp('npq').oninput = function () { clearTimeout(t2); var q = inp('npq').value.trim(); sel = null; if (q.length < 2) { $b('[data-npl]').innerHTML = ''; return; } t2 = setTimeout(function () {
      api('GET', '/np/suggest?q=' + encodeURIComponent(q)).then(function (r) { if (inp('npq').value.trim() !== q) return;
        $b('[data-npl]').innerHTML = r.items.map(function (x, i) { return '<button type="button" class="npo" data-w="' + i + '">' + esc(x.label) + '</button>'; }).join('') || '<p class="muted">Нічого не знайдено.</p>';
        $$('[data-w]', $b('[data-npl]')).forEach(function (bt) { bt.onclick = function () { var x = r.items[+bt.dataset.w];
          if (x.type === 'city') { inp('npq').value = x.fill; inp('npq').oninput(); inp('npq').focus(); return; }
          sel = { cityRef: x.cityRef, settlementRef: x.settlementRef, warehouseRef: x.warehouseRef, city: x.city, warehouse: x.warehouse }; inp('npq').value = x.label; $b('[data-npl]').innerHTML = ''; }; });
      }).catch(function (e) { $b('[data-npl]').innerHTML = '<p class="msg err">' + esc(e.message) + '</p>'; }); }, 300); };
    $b('[data-x]').onclick = function () { box.innerHTML = ''; };
    $b('[data-go]').onclick = function () {
      var go = this; if (!lines.length) { alert('Додайте хоча б один товар'); return; }
      if (payMode() === 'offer') { go.disabled = true;
        api('POST', '/offers', { items: lines.map(function (l) { return { sku: l.sku, qty: l.qty }; }), days: +inp('days').value }).then(function (o) {
          $b('[data-res]').innerHTML = offerResult(o); bindCopy($b('[data-res]')); go.hidden = true;
        }).catch(function (e) { go.disabled = false; $b('[data-res]').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
        return; }
      var cust = { lastName: inp('last').value, firstName: inp('first').value, phone: inp('phone').value, email: inp('email').value };
      if (addr) { cust.delivery = 'courier'; cust.addr = addr; } else if (sel) { cust.npSel = sel; cust.city = sel.city; cust.np = sel.warehouse; } else { alert('Оберіть відділення зі списку'); return; }
      var body = { customer: cust, items: lines.map(function (l) { return { sku: l.sku, qty: l.qty }; }), mode: payMode(), via: (box.querySelector('[name=nm-via]:checked') || {}).value, payFull: (box.querySelector('[name=nm-full]:checked') || {}).value === '1' };
      if (ex) body.exchangeReturnId = pre.exchangeReturnId;
      if (body.mode === 'paid' && !confirm('Оформити обмін? Повернення буде закрито як обмін, сайт одразу створить накладну на нову сукню.')) return;
      go.disabled = true;
      api('POST', '/orders', body).then(function (r) {
        if (r.paymentUrl) { $b('[data-res]').innerHTML = '<div class="msg ok">Замовлення ' + esc(r.id) + ' створено. Надішліть покупцю посилання на оплату (діє добу):<br><b style="word-break:break-all">' + esc(r.paymentUrl) + '</b> ' + copyBtn(r.paymentUrl, 'Копіювати') + '</div>';
          var cb = $b('[data-copy]'); if (cb) cb.onclick = function () { navigator.clipboard.writeText(cb.dataset.copy).then(function () { cb.textContent = 'Скопійовано'; }); };
          $b('[data-go]').hidden = true; }   // список не оновлюємо, щоб посилання не зникло з екрана
        else { box.innerHTML = ''; if (onDone) onDone('Обмін оформлено: замовлення ' + r.id + '.' + (r.cod > 0 ? ' Доплата на пошті ' + money(r.cod) + '.' : '') + (r.surcharge > 0 ? ' Доплата ' + money(r.surcharge) + ' за посиланням — скопіюйте його в картці замовлення; накладна створиться після оплати.' : '') + (r.exchDiff > 0 ? ' Нова сукня дешевша — поверніть клієнтці ' + money(r.exchDiff) + ' і натисніть «Різницю повернуто» в картці.' : '') + ' Пробийте чек і відправте посилку.'); }
      }).catch(function (e) { go.disabled = false; var d = e.details && typeof e.details === 'object' && !Array.isArray(e.details) ? Object.keys(e.details).map(function (k) { return e.details[k]; }).join('. ') : ''; $b('[data-res]').innerHTML = '<div class="msg err">' + esc(d || e.message) + '</div>'; });
    };
  }

  function bookBadge(n) { state.bookBadge = n || 0; $$('[data-n=book]').forEach(function (e) { e.textContent = n ? n : ''; }); }   // число пам'ятаємо: меню перемальовується на кожній сторінці
  function inboxNow() { if (!state.authed) return; api('GET', '/inbox').then(function (x) { bookBadge(x.holdsOverdue); var had = (state.docsTodo || []).length + (state.npSenderMissing ? 1 : 0); state.docsTodo = x.docsTodo; state.npSenderMissing = x.npSenderMissing; if (had && !x.npSenderMissing && !(x.docsTodo || []).length && !state.editing) render(); if (!had && ((x.docsTodo && x.docsTodo.length) || x.npSenderMissing) && !state.editing) render(); }).catch(function () {}); }
  setInterval(function () { if (state.authed && !document.hidden) api('GET', '/inbox').then(function (x) { bookBadge(x.holdsOverdue); state.docsTodo = x.docsTodo; state.npSenderMissing = x.npSenderMissing; }).catch(function () {}); }, 20000);

  /* ---------------- блокнот: продажі в магазині + онлайн за день, поставки й мінуси, «Відкладено», звіт ---------------- */
  function kyivDay(t) { return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(t || Date.now()); }
  function shiftDay(d, n) { var x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); }
  function dayName(d) { return new Date(d + 'T12:00:00Z').toLocaleDateString('uk-UA', { weekday: 'long', day: 'numeric', month: 'long' }); }
  /* підбір сукні й розміру для запису (пошук як на сайті) */
  function pickVariant(box, kind, onDone) {
    box.innerHTML = '<div class="card"><div class="bar"><input class="lin grow" id="pvq" type="search" placeholder="Сукня: назва, колір, розмір або артикул"><button class="btn ghost sm" id="pvx" type="button">Закрити</button></div><div id="pvl" class="pvl"></div></div>';
    var q = $('#pvq', box), t; q.focus();
    $('#pvx', box).onclick = function () { box.innerHTML = ''; };
    q.oninput = function () { clearTimeout(t); var v = q.value.trim(); if (v.length < 2) { $('#pvl', box).innerHTML = ''; return; } t = setTimeout(function () {
      api('GET', '/variants?q=' + encodeURIComponent(v)).then(function (r) {
        if (q.value.trim() !== v) return;
        var by = {}; r.items.forEach(function (i) { (by[i.code] = by[i.code] || { title: i.title, image: i.image, price: i.price, list: [] }).list.push(i); });
        $('#pvl', box).innerHTML = Object.keys(by).length ? Object.keys(by).map(function (k) { var g = by[k]; return '<div class="pvg">' + (g.image ? '<img src="/img/t/' + esc(g.image) + '.jpg" alt="">' : '<span class="ph"></span>') + '<div><b>' + esc(g.title) + '</b> <span class="muted">арт. ' + esc(k) + ' · ' + money(g.price) + '</span><div class="pvs">' +
          g.list.map(function (i) { var off = kind !== 'in' && !i.qty; return '<button class="tg" type="button" data-sku="' + esc(i.sku) + '"' + (off ? ' disabled' : '') + '>' + esc([i.size, i.color].filter(Boolean).join(' ') || '—') + ' <small>' + i.qty + ' шт.' + (i.reserved ? ' · ' + i.reserved + ' оплачено онлайн' : '') + (i.held ? ' · ' + i.held + ' відкладено' : '') + '</small></button>'; }).join('') + '</div></div></div>'; }).join('') : '<p class="muted">Нічого не знайдено.</p>';
        $$('[data-sku]', box).forEach(function (b) { b.onclick = function () { var i = r.items.filter(function (x) { return x.sku === b.dataset.sku; })[0]; stockDialog({ sku: i.sku, title: i.title, size: i.size, color: i.color, qty: i.qty, price: i.price }, kind, function (res) { box.innerHTML = ''; onDone(res); }); }; });
      }).catch(function (e) { $('#pvl', box).innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
    }, 250); };
  }
  function bookView() {
    var d = state.bookDay || kyivDay();
    shell('<div class="bk__h"><h1>Блокнот</h1><div class="bar"><button class="btn ghost sm" id="bkP" type="button" aria-label="Попередній день">←</button><b class="bk__d" id="bkD"></b><button class="btn ghost sm" id="bkN" type="button" aria-label="Наступний день">→</button><button class="btn ghost sm" id="bkT" type="button">Сьогодні</button><span class="grow"></span><button class="btn ghost sm" id="bkR" type="button">Звіт за період</button></div></div>' +
      '<div class="bar"><button class="btn" id="bkSale" type="button">+ Продаж у магазині</button><button class="btn ghost" id="bkHold" type="button">Відкласти</button></div>' +
      '<div id="bkPick" class="gapb"></div><div id="m"></div><div id="bkSum" class="stats"></div><div class="bk"><section><h2>Магазин</h2><div id="bkShop"><p class="muted">Завантаження…</p></div></section><section><h2>Онлайн</h2><div id="bkOnl"></div></section></div><h2>Відкладено для клієнток</h2><div id="bkHolds"></div>');
    $('#bkD').textContent = dayName(d) + (d === kyivDay() ? ' · сьогодні' : '');
    $('#bkN').disabled = d >= kyivDay();
    $('#bkP').onclick = function () { state.bookDay = shiftDay(d, -1); bookView(); };
    $('#bkN').onclick = function () { state.bookDay = shiftDay(d, 1); bookView(); };
    $('#bkT').onclick = function () { state.bookDay = null; bookView(); };
    $('#bkR').onclick = function () { bookReport(); };
    // повідомлення переживає перемальовування блокнота (інакше попередження зникало одразу)
    var after = function (r) { var bad = r && ((r.flagged && r.flagged.length) || r.warn);
      state.bookMsg = [[r && r.flagged && r.flagged.length ? 'Записано. Увага: цей розмір уже оплачено онлайн (' + r.flagged.join(', ') + ') — перевірте ці замовлення.' : 'Записано.', r && r.warn, r && r.cleared && r.cleared.length ? 'Наявність є — знято «перевірте наявність»: ' + r.cleared.join(', ') + '.' : ''].filter(Boolean).join(' '), bad ? 'err' : 'ok'];
      state.bookDay = null; bookView(); };
    $('#bkSale').onclick = function () { pickVariant($('#bkPick'), 'sale', after); };
    $('#bkHold').onclick = function () { pickVariant($('#bkPick'), 'hold', function () { state.bookMsg = ['Відкладено: на сайті цієї сукні тепер менше.', 'ok']; bookView(); }); };
    if (state.bookMsg) { msg($('#m'), state.bookMsg[0], state.bookMsg[1]); state.bookMsg = null; }
    var tm = function (t) { return new Date(t).toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }); };
    var RS = { defect: 'брак', lost: 'загубили', mistake: 'помилка' };
    api('GET', '/book?day=' + d).then(function (r) {
      var T = r.totals;
      $('#bkSum').innerHTML = '<div class="stat"><b>' + money(T.shop.sum) + '</b><span>магазин · ' + T.shop.n + ' шт.</span></div><div class="stat"><b>' + money(T.online.sum) + '</b><span>онлайн · ' + T.online.n + ' замовл.</span></div><div class="stat"><b>' + money(T.shop.sum + T.online.sum) + '</b><span>разом</span></div>' + (function () { var bk = r.online.reduce(function (x, o) { return x + (o.back || 0); }, 0); return bk ? '<div class="stat"><b>−' + money(bk) + '</b><span>з них потім повернуто</span></div>' : ''; })();
      $('#bkShop').innerHTML = r.moves.length ? r.moves.map(function (m) {
        return '<div class="bkr' + (m.deleted ? ' del' : '') + '">' + (m.image ? '<img src="/img/t/' + esc(m.image) + '.jpg" alt="">' : '<span class="ph"></span>') + '<div class="grow"><div><b>' + esc(m.title) + '</b> ' + esc([m.size, m.color].filter(Boolean).join(' ')) + (m.qty > 1 ? ' × ' + m.qty : '') + (m.kind === 'sale' ? ' · <b>' + money(m.price * m.qty) + '</b>' : '') + '</div>' +
          '<small class="muted">' + tm(m.at) + (m.reason ? ' · ' + RS[m.reason] : '') + (m.note ? ' · ' + esc(m.note) : '') + (m.deleted ? ' · видалено ' + tm(m.deleted.at) : '') + '</small></div>' +
          (m.deleted ? '' : '<button class="lnk" type="button" data-del="' + m.id + '">видалити</button>') + '</div>';
      }).join('') : '<p class="muted">Записів немає.</p>';
      var SH = { wait: ['', 'ще не відправлено'], going: ['or', 'їде до покупця'], got: ['gr', 'забрали'], back: ['rd', 'відмова — повертається'], home: ['rd', 'відмова — посилка повернулась'] };
      $('#bkOnl').innerHTML = r.online.length ? r.online.map(function (o) { var sh = SH[o.ship] || SH.wait; return '<div class="bkr bkr--o' + (o.issue ? ' bad' : '') + '" data-oo="' + esc(o.id) + '" role="button" tabindex="0" title="Натисніть — деталі замовлення"><span class="lamp ' + sh[0] + '" title="' + sh[1] + '"></span><div class="grow"><div><b>' + esc(o.id) + '</b> · ' + esc(o.name) + ' · <b>' + money(o.total) + '</b>' + (o.cod > 0 ? ' <span class="muted">(' + money(o.total - o.cod) + ' + ' + money(o.cod) + ' поштою)</span>' : '') + ' <small class="muted">' + sh[1] + '</small>' + (o.issue ? ' <b class="bkr__why">' + esc(o.issue) + '</b>' : '') + '</div><small class="muted">' + tm(o.at) + ' · ' + o.items.map(function (i) { return esc(i.title) + ' ' + esc([i.size, i.color].filter(Boolean).join(' ')) + (i.qty > 1 ? ' × ' + i.qty : ''); }).join(', ') + '</small></div><span class="bkr__more">деталі ▾</span></div><div class="bkd" data-od="' + esc(o.id) + '" hidden></div>'; }).join('') : '<p class="muted">Онлайн-замовлень цього дня немає.</p>';
      // деталі онлайн-замовлення прямо в блокноті — те саме, що на робочому місці, лише для перегляду
      $$('[data-oo]').forEach(function (row) { var box = $('[data-od="' + row.dataset.oo + '"]'), open = function () {
        if (!box.hidden) { box.hidden = true; row.querySelector('.bkr__more').textContent = 'деталі ▾'; return; }
        box.hidden = false; row.querySelector('.bkr__more').textContent = 'згорнути ▴'; box.innerHTML = '<p class="muted">Завантаження…</p>';
        api('GET', '/orders/' + row.dataset.oo).then(function (o) { box.innerHTML = orderCard(o, { view: true, open: true }); $$('[data-copy]', box).forEach(function (b) { b.onclick = function (e) { e.stopPropagation(); navigator.clipboard.writeText(b.dataset.copy).then(function () { b.textContent = 'Скопійовано'; }); }; }); }).catch(function (e) { msg(box, e.message); });
      }; row.onclick = open; row.onkeydown = function (e) { if (e.key === 'Enter') open(); }; });
      $$('[data-del]').forEach(function (b) { b.onclick = function () { if (!confirm('Видалити запис? Дію буде скасовано (розмір повернеться або відніметься), а запис лишиться в історії закресленим.')) return; b.disabled = true; api('POST', '/book/' + b.dataset.del + '/delete', {}).then(function (x) { if (x.flagged && x.flagged.length) alert('Увага: цей розмір оплачено онлайн (' + x.flagged.join(', ') + ') — перевірте замовлення.'); bookView(); }).catch(function (e) { b.disabled = false; msg($('#m'), e.message); }); }; });
    }).catch(function (e) { msg($('#m'), e.message); });
    api('GET', '/holds').then(function (r) {
      bookBadge(r.holds.filter(function (h) { return h.overdue; }).length);
      $('#bkHolds').innerHTML = r.holds.length ? '<div class="card scl">' + r.holds.map(function (h) { return '<div class="bkr' + (h.overdue ? ' late' : '') + '">' + (h.image ? '<img src="/img/t/' + esc(h.image) + '.jpg" alt="">' : '<span class="ph"></span>') + '<div class="grow"><b>' + esc(h.title) + '</b> ' + esc([h.size, h.color].filter(Boolean).join(' ')) + (h.qty > 1 ? ' × ' + h.qty : '') + ' — ' + esc(h.client) + '<br><small class="muted">до ' + new Date(h.until + 'T12:00:00Z').toLocaleDateString('uk-UA') + (h.overdue ? ' · <b style="color:var(--bad)">дата минула</b>' : '') + (h.note ? ' · ' + esc(h.note) : '') + '</small></div><button class="btn ghost sm" type="button" data-ext="' + h.id + '" data-u="' + esc(h.until) + '">Продовжити</button><button class="btn sm" type="button" data-rel="' + h.id + '">Зняти</button></div>'; }).join('') + '</div>' : '<p class="muted">Нічого не відкладено.</p>';
      $$('[data-rel]').forEach(function (b) { b.onclick = function () { b.disabled = true; api('POST', '/holds/' + b.dataset.rel + '/release', {}).then(function () { bookView(); }).catch(function (e) { b.disabled = false; msg($('#m'), e.message); }); }; });
      $$('[data-ext]').forEach(function (b) { b.onclick = function () {   // нова дата: від пізнішої з «сьогодні» і поточної дати — строк ніколи непомітно не скорочується
        var from = b.dataset.u > kyivDay() ? b.dataset.u : kyivDay(), el = document.createElement('div'); el.className = 'ssale'; document.body.appendChild(el);
        el.innerHTML = '<div class="card ssale__box" style="max-width:360px"><h2 style="margin-top:0">Продовжити відкладене</h2><p class="muted">Зараз до ' + new Date(b.dataset.u + 'T12:00:00Z').toLocaleDateString('uk-UA') + '</p><label class="field">Нова дата<input class="lin" type="date" data-d min="' + kyivDay() + '" value="' + shiftDay(from, 3) + '"></label><div id="exm"></div><div class="row"><button class="btn" type="button" data-ok>Зберегти</button><button class="btn ghost" type="button" data-x>Скасувати</button></div></div>';
        $('[data-x]', el).onclick = function () { el.remove(); };
        $('[data-ok]', el).onclick = function () { api('POST', '/holds/' + b.dataset.ext + '/extend', { until: $('[data-d]', el).value }).then(function () { el.remove(); bookView(); }).catch(function (e) { msg($('#exm', el), e.message); }); };
      }; });
    }).catch(function () {});
  }
  function bookReport() {
    var to = kyivDay(), from = shiftDay(to, -6);
    shell('<button class="btn ghost sm" id="bkB" type="button">← До блокнота</button><h1 style="margin-top:12px">Звіт за період</h1><div class="bar"><button class="tab" data-rp="7">7 днів</button><button class="tab" data-rp="30">30 днів</button><button class="tab" data-rp="m">Цей місяць</button><label class="field">Від<input class="lin" type="date" id="rpF"></label><label class="field">До<input class="lin" type="date" id="rpT"></label><button class="btn sm" id="rpGo" type="button">Показати</button></div><div id="m"></div><div id="rp"></div>');
    $('#bkB').onclick = function () { bookView(); };
    function load(f, t) {
      $('#rpF').value = f; $('#rpT').value = t;
      api('GET', '/book/report?from=' + f + '&to=' + t).then(function (r) {
        var T = r.total;
        $('#rp').innerHTML = '<div class="stats"><div class="stat"><b>' + money(T.shop.sum) + '</b><span>магазин · ' + T.shop.n + ' шт.</span></div><div class="stat"><b>' + money(T.online.sum) + '</b><span>онлайн · ' + T.online.n + ' замовл.</span></div><div class="stat"><b>' + money(T.shop.sum + T.online.sum) + '</b><span>разом</span></div>' +
          '</div>' +
          (r.days.length ? '<div class="card"><table class="tbl"><thead><tr><th>День</th><th class="r">Магазин</th><th class="r">Онлайн</th><th class="r">Разом</th></tr></thead><tbody>' + r.days.map(function (x) { return '<tr><td><button class="lnk" type="button" data-day="' + x.day + '">' + esc(dayName(x.day)) + '</button></td><td class="r">' + money(x.shop.sum) + ' <small class="muted">(' + x.shop.n + ')</small></td><td class="r">' + money(x.online.sum) + ' <small class="muted">(' + x.online.n + ')</small></td><td class="r"><b>' + money(x.shop.sum + x.online.sum) + '</b></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="muted">За цей період продажів немає.</p>');
        $$('[data-day]').forEach(function (b) { b.onclick = function () { state.bookDay = b.dataset.day; bookView(); }; });
      }).catch(function (e) { msg($('#m'), e.message); });
    }
    $$('[data-rp]').forEach(function (b) { b.onclick = function () { var t = kyivDay(); load(b.dataset.rp === 'm' ? t.slice(0, 8) + '01' : shiftDay(t, -(+b.dataset.rp - 1)), t); }; });
    $('#rpGo').onclick = function () { load($('#rpF').value, $('#rpT').value); };
    load(from, to);
  }
  /* період для «Усі» й «За кордон»: типово останні N днів (Налаштування); ті, що чекають дій, видно завжди */
  function perQuery() { var p = state.oper; return p ? '&from=' + encodeURIComponent(p.from) + (p.to ? '&to=' + p.to : '') : ''; }
  function periodBar(el, info, onChange) {
    if (!el) return; var p = state.oper, t = kyivDay(), d = info && info.days || 3;
    var cur = !p ? 'def' : p.from === 'all' ? 'all' : p.k || 'own';
    el.innerHTML = '<div class="bar per"><select data-per><option value="def">Останні ' + d + ' ' + (d === 1 ? 'день' : d < 5 ? 'дні' : 'днів') + '</option><option value="7">7 днів</option><option value="30">30 днів</option><option value="month">Цей місяць</option><option value="all">Усі</option><option value="own">Свій період</option></select>' +
      '<span data-own' + (cur === 'own' ? '' : ' hidden') + '><input type="date" data-f value="' + esc(p && p.from !== 'all' ? p.from : info && info.from && info.from > '2010' ? info.from : shiftDay(t, -30)) + '" max="' + t + '"> — <input type="date" data-t value="' + esc((p && p.to) || t) + '" max="' + t + '"></span>' +
      '<small class="muted">замовлення, що чекають дій, показані завжди</small></div>';
    var sel = $('[data-per]', el); sel.value = cur;
    function own() { var f = $('[data-f]', el).value, to = $('[data-t]', el).value; if (f && to && f <= to) { state.oper = { k: 'own', from: f, to: to }; onChange(); } }
    sel.onchange = function () { var v = sel.value; $('[data-own]', el).hidden = v !== 'own';
      if (v === 'def') state.oper = null; else if (v === 'all') state.oper = { from: 'all' }; else if (v === 'month') state.oper = { k: 'month', from: t.slice(0, 8) + '01', to: t }; else if (v === 'own') return own(); else state.oper = { k: v, from: shiftDay(t, 1 - Number(v)), to: t };
      onChange(); };
    $('[data-f]', el).onchange = own; $('[data-t]', el).onchange = own;
  }
  function ordersView() {
    var q0 = state.oq || '';
    shell('<h1>Замовлення</h1><div class="bar"><button class="tab' + (state.ofilter === 'todo' ? ' on' : '') + '" data-of="todo">До виконання</button><button class="tab' + (state.ofilter === 'returns' ? ' on' : '') + '" data-of="returns">Повернення</button><button class="tab' + (state.ofilter === 'intl' ? ' on' : '') + '" data-of="intl">За кордон</button><button class="tab' + (state.ofilter === 'all' ? ' on' : '') + '" data-of="all">Усі</button><button class="btn ghost sm" id="refresh">Оновити</button><button class="btn sm" id="newo" type="button">+ Створити</button><button class="btn ghost sm" id="offl" type="button">Посилання для клієнток</button></div>' +
      '<div class="bar"><input id="oq" class="grow" type="search" placeholder="Пошук: ім’я, прізвище, телефон, ТТН, номер замовлення, товар" value="' + esc(q0) + '"></div><div id="perBox"></div><div id="m"></div><div id="newoBox"></div><div id="list"><p class="muted">Завантаження…</p></div>');
    $('#newo').addEventListener('click', function () { createChooser($('#newoBox'), function (t) { msg($('#m'), t, 'ok'); load(); }); });
    $('#offl').addEventListener('click', function () { offersList($('#newoBox')); });
    $$('[data-of]').forEach(function (b) { b.addEventListener('click', function () { state.ofilter = b.dataset.of; saveView(); ordersView(); }); });
    $('#refresh').addEventListener('click', function () { load(); });
    var t; $('#oq').addEventListener('input', function () { var v = this.value; clearTimeout(t); t = setTimeout(function () { state.oq = v.trim(); load(); }, 250); });
    function load() {
      var q = state.oq || '', f = state.ofilter === 'todo' || state.ofilter === 'intl' ? state.ofilter : 'all', per = !q && state.ofilter !== 'returns' && f !== 'todo';
      var path = q ? '/orders?q=' + encodeURIComponent(q) : state.ofilter === 'returns' ? '/returns?status=all' : '/orders?filter=' + f + (per ? perQuery() : '');
      api('GET', path).then(function (r) {
        var el = $('#list'); if (!el) return;
        if (per) periodBar($('#perBox'), r, load); else if ($('#perBox')) $('#perBox').innerHTML = '';
        el.innerHTML = (!q && state.ofilter === 'todo' ? '<div id="offWait"></div>' : '') + (r.orders.length ? (q ? '<p class="muted">Знайдено: ' + r.orders.length + '</p>' : '') + r.orders.map(function (o) { return orderCard(o); }).join('')
          : '<div class="msg info">' + (q ? 'Нічого не знайдено. Спробуйте частину телефону, прізвище або номер ТТН.' : state.ofilter === 'todo' ? 'Усе виконано. Нових оплачених замовлень немає.' : state.ofilter === 'returns' ? 'Повернень поки немає.' : 'Замовлень поки немає.') + '</div>');
        bindOrders(el, load, $('#m'));
        if ($('#offWait')) offersWaiting($('#offWait'), load);
      }).catch(function (e) { msg($('#m'), e.message); });
    }
    load();
  }

  /* ---------------- «Робоче місце»: замовлення зліва, звернення покупців справа ---------------- */
  var workTimers = [];
  function stopWork() { workTimers.forEach(clearInterval); workTimers = []; document.title = 'Ulyana · адмінка'; }
  function beep() { try { var C = window.AudioContext || window.webkitAudioContext; if (!C) return; var c = beep.c || (beep.c = new C()), o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = 880; g.gain.setValueAtTime(0.0001, c.currentTime); g.gain.exponentialRampToValueAtTime(0.18, c.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + 0.35); o.connect(g); g.connect(c.destination); o.start(); o.stop(c.currentTime + 0.4); } catch (e) {} }
  function workView() {
    stopWork();
    var ws = state.ws || (state.ws = { left: 'todo', chats: 'open', cq: '' });
    var cOpen = (function () { try { return localStorage.getItem('ul_chat') === '1'; } catch (e) { return false; } })();
    shell('<div class="wk' + (cOpen ? '' : ' wk--cc') + '" id="wk"><section class="wk__col"><div class="wk__h"><h1>Замовлення</h1><div class="bar"><button class="tab" data-wl="todo">До виконання<i id="nTodo"></i></button><button class="tab" data-wl="returns">Повернення<i id="nRet"></i></button><button class="tab" data-wl="intl">За кордон</button><button class="tab" data-wl="all">Усі</button><button class="btn ghost sm" id="newo" type="button">+ Створити</button></div>' +
      '<input id="oq" class="sq" type="search" placeholder="Пошук: ім’я, телефон, ТТН, номер, товар" value="' + esc(state.oq || '') + '"><div id="perBox"></div></div><div id="m"></div><div id="list" class="wk__scroll"><div id="newoBox"></div><div id="olist"><p class="muted">Завантаження…</p></div></div></section>' +
      '<section class="wk__col wk__chat"><button class="wk__cc" id="ccOpen" type="button"><b>Звернення</b><span class="badge b-warn" id="ccN" hidden></span><span class="wk__ccl" id="ccLast">нових немає</span><span class="wk__cct">Розгорнути ▾</span></button><div class="wk__h"><h1>Звернення <button class="btn ghost sm" id="ccClose" type="button">Згорнути</button></h1><div class="bar"><button class="tab" data-wc="open">Відкриті<i id="nChat"></i></button><button class="tab" data-wc="archived">Архів</button><label class="snd"><input type="checkbox" id="snd"' + (state.sound !== false ? ' checked' : '') + '> звук</label></div>' +
      '<input id="cq" class="sq" type="search" placeholder="Пошук у зверненнях: ім’я, телефон, текст" value="' + esc(ws.cq) + '"></div><div id="cpane" class="wk__scroll"></div></section></div>');
    $('#main').classList.add('wide');
    /* звернення згорнуто в рядок над замовленнями: нове повідомлення видно в рядку, натиснули — розгорнулось */
    function chatPanel(open) { cOpen = open; $('#wk').classList.toggle('wk--cc', !open); try { localStorage.setItem('ul_chat', open ? '1' : '0'); } catch (e) {} }
    $('#ccOpen').onclick = function () { chatPanel(true); };
    $('#ccClose').onclick = function () { chatPanel(false); };
    function marks() { $$('[data-wl]').forEach(function (b) { b.classList.toggle('on', b.dataset.wl === ws.left && !state.oq); }); $$('[data-wc]').forEach(function (b) { b.classList.toggle('on', b.dataset.wc === ws.chats); }); }
    $$('[data-wl]').forEach(function (b) { b.addEventListener('click', function () { ws.left = b.dataset.wl; state.oq = ''; $('#oq').value = ''; marks(); loadOrders(); }); });
    $$('[data-wc]').forEach(function (b) { b.addEventListener('click', function () { ws.chats = b.dataset.wc; state.chatId = null; marks(); loadChats(); }); });
    $('#newo').addEventListener('click', function () { createChooser($('#newoBox'), function (t) { msg($('#m'), t, 'ok'); loadOrders(); }); });
    $('#snd').addEventListener('change', function () { state.sound = this.checked; if (this.checked) beep(); });
    var t1; $('#oq').addEventListener('input', function () { var v = this.value; clearTimeout(t1); t1 = setTimeout(function () { state.oq = v.trim(); marks(); loadOrders(); }, 250); });
    var t2; $('#cq').addEventListener('input', function () { var v = this.value; clearTimeout(t2); t2 = setTimeout(function () { ws.cq = v.trim(); state.chatId = null; loadChats(); }, 250); });
    marks();
    var ordersSig = '';
    function loadOrders(quiet) {
      var q = state.oq || '', per = !q && (ws.left === 'all' || ws.left === 'intl'), path = q ? '/orders?q=' + encodeURIComponent(q) : ws.left === 'returns' ? '/returns?status=open' : '/orders?filter=' + ws.left + (per ? perQuery() : '');
      return api('GET', path).then(function (r) {
        if (per) { if (!quiet || !$('#perBox [data-per]')) periodBar($('#perBox'), r, function () { loadOrders(); }); } else if ($('#perBox')) $('#perBox').innerHTML = '';
        var el = $('#olist'); if (!el) return; var sig = JSON.stringify(r.orders);
        if (quiet && sig === ordersSig) return; if (quiet && el.querySelector('.slot:not(:empty), input:focus')) return;   // не заважаємо, якщо власниця щось вводить
        ordersSig = sig;
        el.innerHTML = r.orders.length ? r.orders.map(function (o) { return orderCard(o); }).join('') : '<div class="msg info">' + (q ? 'Нічого не знайдено.' : ws.left === 'todo' ? 'Нових оплачених замовлень немає.' : ws.left === 'returns' ? 'Відкритих повернень немає.' : 'Замовлень поки немає.') + '</div>';
        bindOrders(el, function () { loadOrders(); }, $('#m'), function (cid) { ws.chats = 'open'; marks(); chatPanel(true); openChat(cid); });
      }).catch(function (e) { msg($('#m'), e.message); });
    }
    /* --- звернення --- */
    function loadChats(quiet) {
      if (state.chatId) return;
      return api('GET', '/chats?status=' + ws.chats + '&q=' + encodeURIComponent(ws.cq)).then(function (r) {
        var el = $('#cpane'); if (!el || state.chatId) return;
        if (ws.chats === 'open') { var nw = r.chats.filter(function (c) { return c.unread; })[0]; $('#ccLast').textContent = nw ? (nw.name || 'Покупець') + ': ' + (nw.lastText || '') : 'нових немає'; }
        el.innerHTML = r.chats.length ? r.chats.map(function (c) {
          return '<button class="ch' + (c.unread ? ' is-new' : '') + '" data-c="' + c.id + '"><span class="ch__n"><b>' + esc(c.name || 'Покупець без замовлення') + '</b>' + (c.name && !c.confirmed ? ' <small title="Ім’я з неоплаченого замовлення: його міг вписати будь-хто">не підтверджено</small>' : '') + (c.unread ? '<i>' + c.unread + '</i>' : '') + '<small>' + dt(c.lastAt) + '</small></span>' +
            '<span class="ch__p">' + esc(c.phone || '') + (c.orders.length ? ' · ' + esc(c.orders.slice(0, 2).join(', ')) + (c.orders.length > 2 ? '…' : '') : '') + '</span><span class="ch__t">' + (c.lastFrom === 'admin' ? 'Ви: ' : '') + esc(c.lastText) + '</span></button>';
        }).join('') : '<div class="msg info">' + (ws.cq ? 'Нічого не знайдено.' : ws.chats === 'open' ? 'Нових звернень немає. Коли покупець напише в чат, звернення з’явиться тут.' : 'Архів порожній.') + '</div>';
        $$('[data-c]', el).forEach(function (b) { b.addEventListener('click', function () { openChat(+b.dataset.c); }); });
      }).catch(function () {});
    }
    var thread = { id: null, last: 0 };
    function openChat(id) {
      state.chatId = id; thread = { id: id, last: 0 };
      var el = $('#cpane'); el.innerHTML = '<p class="muted">Завантаження…</p>';
      api('GET', '/chats/' + id + '?orders=1').then(function (r) {
        if (state.chatId !== id) return; var c = r.chat;
        el.innerHTML = '<div class="th"><div class="th__h"><button class="btn ghost sm" id="thBack">← Усі звернення</button><div class="th__who"><b>' + esc(c.name || 'Покупець') + '</b>' + (c.phone ? ' · <a href="tel:' + esc(c.phone) + '">' + esc(c.phone) + '</a>' : '') + '</div>' +
          (c.status === 'open' ? '<button class="btn sm" id="thArch" title="Звернення виконане: перенести в архів">Виконано → в архів</button>' : '<button class="btn ghost sm" id="thOpen">Повернути з архіву</button>') + '</div>' +
          (r.orders && r.orders.length ? '<details class="th__o"><summary>Замовлення покупця: ' + r.orders.map(function (o) { return esc(o.id) + ' (' + esc((STATUS[o.status] || [o.status])[0]) + ')'; }).join(', ') + '</summary><div id="thOrders">' + r.orders.map(function (o) { return orderCard(o, { inChat: true }); }).join('') + '</div></details>' : '') +
          '<div class="th__m" id="thM"></div>' + (c.status === 'open' ? '<form class="th__f" id="thF"><textarea id="thIn" rows="2" maxlength="1000" placeholder="Відповідь покупцю (Enter — надіслати, Shift+Enter — новий рядок)"></textarea><button class="btn">Надіслати</button></form>' : '<p class="muted" style="text-align:center">Звернення в архіві. Покупець бачить чистий чат.</p>') + '</div>';
        if ($('#thOrders')) bindOrders($('#thOrders'), function () { openChat(id); }, $('#m'));
        $('#thBack').onclick = function () { state.chatId = null; loadChats(); };
        if ($('#thArch')) $('#thArch').onclick = function () { api('POST', '/chats/' + id + '/archive', {}).then(function () { state.chatId = null; msg($('#m'), 'Звернення перенесено в архів.', 'ok'); loadChats(); }).catch(function (e) { msg($('#m'), e.message); }); };
        if ($('#thOpen')) $('#thOpen').onclick = function () { api('POST', '/chats/' + id + '/reopen', {}).then(function () { ws.chats = 'open'; marks(); openChat(id); }).catch(function (e) { msg($('#m'), e.message); }); };
        addMsgs(r.messages);
        var f = $('#thF'); if (f) {
          var inp = $('#thIn'); inp.focus();
          inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); f.requestSubmit(); } });
          f.addEventListener('submit', function (e) { e.preventDefault(); var t = inp.value.trim(); if (!t) return; inp.disabled = true;
            api('POST', '/chats/' + id + '/messages', { text: t }).then(function (mm) { inp.value = ''; addMsgs([mm]); }).catch(function (e2) { msg($('#m'), e2.message); }).then(function () { inp.disabled = false; inp.focus(); }); });
        }
      }).catch(function (e) { msg($('#m'), e.message); state.chatId = null; loadChats(); });
    }
    function addMsgs(list) {
      var box = $('#thM'); if (!box || !list.length) return;
      list.forEach(function (mm) { if (mm.id <= thread.last) return; thread.last = mm.id; var d = document.createElement('div'); d.dataset.mid = mm.id; drawMsg(d, mm); box.appendChild(d); });
      box.scrollTop = box.scrollHeight;
    }
    /* видалити повідомлення може лише оператор і лише з повторним Face ID / Touch ID: покупець його більше не бачить, тут воно лишається закресленим */
    function drawMsg(d, mm) {
      d.className = 'cm ' + (mm.from === 'me' ? 'cm--me' : 'cm--them') + (mm.deleted ? ' is-del' : '');
      d.innerHTML = (mm.deleted ? '' : '<button type="button" class="cm__del" title="Видалити повідомлення (покупець перестане його бачити)" aria-label="Видалити повідомлення">✕</button>') + '<p>' + esc(mm.text).replace(/\n/g, '<br>') + '</p><time>' + dt(mm.ts) + '</time>' + (mm.deleted ? '<span class="cm__dl">видалено ' + dt(mm.deleted) + ' — покупець не бачить</span>' : '');
      var del = d.querySelector('.cm__del'); if (!del) return;
      del.onclick = function () {
        if (!confirm('Видалити це повідомлення? Покупець більше не бачитиме його в чаті. Далі підтвердіть Face ID / Touch ID.')) return;
        del.disabled = true;
        stepUpKey().then(function (tok) { return api('POST', '/chats/' + thread.id + '/messages/' + mm.id + '/delete', { stepUp: tok }); })
          .then(function () { mm.deleted = Date.now(); drawMsg(d, mm); })
          .catch(function (e) { del.disabled = false; msg($('#m'), friendly(e)); });
      };
    }
    /* --- опитування: нові оплати, нові повідомлення --- */
    var seen = null;
    function poll() {
      api('GET', '/inbox').then(function (x) {
        if (!$('#cpane')) return stopWork();
        bookBadge(x.holdsOverdue); state.docsTodo = x.docsTodo;
        $('#nTodo').textContent = x.toProcess ? ' ' + x.toProcess : ''; $('#nRet').textContent = x.returnsOpen ? ' ' + x.returnsOpen : ''; $('#nChat').textContent = x.unreadChats ? ' ' + x.unreadChats : ''; $('#ccN').hidden = !x.unreadChats; $('#ccN').textContent = x.unreadChats ? 'нових: ' + x.unreadChats : ''; $('#ccOpen').classList.toggle('is-new', !!x.unreadChats);
        document.title = (x.unreadChats + x.toProcess ? '(' + (x.unreadChats + x.toProcess) + ') ' : '') + 'Ulyana · робоче місце';
        if (seen && (x.lastPaidAt > seen.lastPaidAt || x.lastMsgAt > seen.lastMsgAt) && state.sound !== false) beep();
        if (seen && x.lastPaidAt !== seen.lastPaidAt) loadOrders(true);
        seen = x;
      }).catch(function () {});
      if (state.chatId) api('GET', '/chats/' + state.chatId + '?after=' + thread.last).then(function (r) { if (r.chat.id === state.chatId) addMsgs(r.messages); }).catch(function () {}); else loadChats(true);
    }
    loadOrders(); if (state.chatId) openChat(state.chatId); else loadChats(); poll();
    workTimers.push(setInterval(poll, 4000), setInterval(function () { loadOrders(true); }, 30000));
  }

  /* ---------------- добірки (власні фільтри) ---------------- */
  function collectionsView() {
    shell('<h1>Добірки</h1><p class="muted" style="margin-top:-6px">Добірка — це власна мітка для товарів (наприклад «Осінь», «Розпродаж», «Для мам»). Створіть її й додайте багато товарів одразу. Потім у розділі «Меню та фільтри» ви самі вирішите, де вона з’явиться на сайті.</p>' +
      '<div class="bar"><input id="cname" class="grow" maxlength="40" placeholder="Назва нової добірки"><button class="btn sm" id="cadd">Створити</button></div><div id="m"></div><div id="list" class="list"><p class="muted">Завантаження…</p></div>');
    function load() {
      api('GET', '/collections').then(function (r) {
        if (!$('#list')) return; $('#list').innerHTML = r.collections.length ? r.collections.map(function (c) {
          return '<button class="item item--col" data-id="' + c.id + '"><span class="ph">' + c.count + '</span><span><b>' + esc(c.name) + '</b><small>' + (c.menu ? 'у меню' : 'не в меню') + ' · ' + (c.filter ? 'у фільтрі' : 'не у фільтрі') + ' · товарів: ' + c.count + '</small></span><span class="badge b-grey">Змінити</span></button>';
        }).join('') : '<div class="msg info">Добірок ще немає. Створіть першу.</div>';
        $$('.item--col').forEach(function (b) { b.addEventListener('click', function () { state.colEditing = +b.dataset.id; render(); }); });
      }).catch(function (e) { msg($('#m'), e.message); });
    }
    load();
    function create() { var n = $('#cname').value.trim(); if (!n) return; api('POST', '/collections', { name: n }).then(function (r) { state.colEditing = r.id; render(); }).catch(function (e) { msg($('#m'), e.message); }); }
    $('#cadd').addEventListener('click', create); $('#cname').addEventListener('keydown', function (e) { if (e.key === 'Enter') create(); });
  }
  function colEditor(id) {
    shell('<p><a href="#" id="back">← Усі добірки</a></p><h1>Добірка</h1><div id="m"></div><div id="box"><p class="muted">Завантаження…</p></div>');
    $('#back').addEventListener('click', function (e) { e.preventDefault(); state.colEditing = null; render(); });
    Promise.all([api('GET', '/collections/' + id), api('GET', '/products?filter=all&q=')]).then(function (rs) {
      var c = rs[0], all = rs[1].products, sel = {}; c.productIds.forEach(function (x) { sel[x] = true; });
      var q = '', mode = 'all';
      $('#box').innerHTML = '<div class="card"><label class="field">Назва<input id="nm" maxlength="40" value="' + esc(c.name) + '"></label>' +
        '<p class="muted">Щоб добірка з’явилась у боковому меню або у фільтрі на сайті, додайте її у розділі «Меню та фільтри».</p></div>' +
        '<h2>Товари в добірці: <span id="cnt"></span></h2><div class="bar"><input id="pq" class="grow" type="search" placeholder="Пошук: назва, колір, розмір або артикул"><select id="pm"><option value="all">Усі</option><option value="in">Вибрані</option><option value="out">Не вибрані</option></select></div>' +
        '<div class="bar"><button class="btn ghost sm" id="allOn" type="button">Вибрати всі знайдені</button><button class="btn ghost sm" id="allOff" type="button">Зняти всі знайдені</button></div><div id="plist" class="list"></div>' +
        '<div class="sticky"><button class="btn" id="save" type="button">Зберегти</button><button class="btn danger" id="del" type="button">Видалити добірку</button></div>';
      function shown() { return findProducts(all, q).filter(function (p) { return mode === 'all' || (mode === 'in') === !!sel[p.id]; }); }
      function draw() {
        var l = shown(); $('#cnt').textContent = Object.keys(sel).filter(function (k) { return sel[k]; }).length;
        $('#plist').innerHTML = l.length ? l.map(function (p) { return '<label class="item item--pick"><input type="checkbox" data-p="' + esc(p.id) + '"' + (sel[p.id] ? ' checked' : '') + '>' + (p.images[0] ? '<img src="/img/t/' + esc(p.images[0]) + '.jpg" alt="">' : '<div class="ph"></div>') + '<span><b>' + esc(p.title) + '</b><small>арт. ' + esc(p.id) + (p.published ? '' : ' · чернетка') + '</small></span></label>'; }).join('') : '<div class="msg info">Нічого не знайдено.</div>';
        $$('[data-p]').forEach(function (i) { i.addEventListener('change', function () { sel[i.dataset.p] = i.checked; if (mode !== 'all') { draw(); } else $('#cnt').textContent = Object.keys(sel).filter(function (k) { return sel[k]; }).length; }); });
      }
      draw();
      var t; $('#pq').addEventListener('input', function () { var v = this.value; clearTimeout(t); t = setTimeout(function () { q = v; draw(); }, 200); });
      $('#pm').addEventListener('change', function () { mode = this.value; draw(); });
      $('#allOn').addEventListener('click', function () { shown().forEach(function (p) { sel[p.id] = true; }); draw(); });
      $('#allOff').addEventListener('click', function () { shown().forEach(function (p) { sel[p.id] = false; }); draw(); });
      $('#save').addEventListener('click', function () {
        var b = this; b.disabled = true; msg($('#m'), '');
        api('PUT', '/collections/' + id, { name: $('#nm').value, menu: true, filter: true })
          .then(function () { return api('PUT', '/collections/' + id + '/products', { ids: Object.keys(sel).filter(function (k) { return sel[k]; }) }); })
          .then(function (r) { msg($('#m'), 'Збережено. У добірці товарів: ' + r.count + '. Додайте її в меню або фільтр у розділі «Меню та фільтри».', 'ok'); window.scrollTo(0, 0); })
          .catch(function (e) { msg($('#m'), e.message); window.scrollTo(0, 0); }).then(function () { b.disabled = false; });
      });
      $('#del').addEventListener('click', function () { if (!confirm('Видалити добірку «' + c.name + '»? Самі товари залишаться.')) return; api('DELETE', '/collections/' + id).then(function () { state.colEditing = null; render(); }).catch(function (e) { msg($('#m'), e.message); }); });
    }).catch(function (e) { msg($('#m'), e.message); });
  }

  function placeHtml(p) {
    if (!p.layout.length) return '<p class="muted">Розділів меню ще немає: створіть їх у «Меню, фільтри, добірки». Без вибору товар буде лише в «Усі товари».</p>';
    return '<p class="muted">Відмітьте пункти, у яких має бути товар (можна кілька). Нічого не відмічено — товар буде лише в «Усі товари».</p><div class="plc">' + p.layout.map(function (sc) {
      return '<div class="plc__g"><b>' + esc(sc.title) + '</b>' + (sc.items.length ? sc.items.map(function (it) { return '<label class="chk"><input type="checkbox" value="' + it.id + '"' + (p.placements.indexOf(it.id) > -1 ? ' checked' : '') + '> ' + esc(it.label) + '</label>'; }).join('') : '<span class="muted">у розділі ще немає пунктів</span>') + '</div>';
    }).join('') + '</div>';
  }

  /* ---------------- меню та фільтри: одна структура «розділи → пункти» ---------------- */
  var allProducts = null;
  function layoutView() {
    shell('<h1>Меню та фільтри</h1>' +
      '<div class="card help"><b>Як це працює</b><ul>' +
      '<li><b>Розділ</b> (наприклад «Колекції», «Новинки», «Розпродаж»): заголовок у боковому меню та у фільтрі. Галочками оберіть, де він показується.</li>' +
      '<li><b>Пункт</b> (наприклад «Вечірні», «Літні», «Повсякденні»): рядок усередині розділу. Це лише назва.</li>' +
      '<li>Товари додаються в пункти <b>у картці товару</b> («Де показувати товар») або тут кнопкою «Вибрати товари» (зручно для багатьох одразу). Товар без пунктів видно лише в «Усі товари».</li>' +
      '<li>Стрілки ↑↓ міняють порядок, ✕ видаляє. Після змін натисніть <b>«Зберегти»</b>.</li></ul></div>' +
      '<div id="m"></div><div id="box"><p class="muted">Завантаження…</p></div>');
    api('GET', '/layout').then(function (L) {
      var secs = L.sections;
      function mv(arr, i, d) { var j = i + d; if (j < 0 || j >= arr.length) return; var t = arr[i]; arr[i] = arr[j]; arr[j] = t; }
      function ctl(act, g, i) { return '<span class="mv"><button type="button" class="ib sm" data-act="up" data-g="' + g + '" data-i="' + i + '" aria-label="Вгору">↑</button><button type="button" class="ib sm" data-act="down" data-g="' + g + '" data-i="' + i + '" aria-label="Вниз">↓</button><button type="button" class="ib sm danger" data-act="del" data-g="' + g + '" data-i="' + i + '" aria-label="Видалити">✕</button></span>'; }
      function itemHtml(it, gi, ii) {
        return '<div class="litem"><div class="lrow"><input class="lin" data-f="label" data-g="' + gi + '" data-i="' + ii + '" maxlength="40" value="' + esc(it.label) + '" placeholder="Назва пункту (наприклад, Для дівчат)">' + ctl('item', gi, ii) + '</div>' +
          '<div class="lrow"><span class="muted">Товарів у пункті: <b data-cnt="' + gi + '-' + ii + '">' + (it.products ? it.products.length : it.count) + '</b></span><button type="button" class="btn ghost sm" data-act="pick" data-g="' + gi + '" data-i="' + ii + '">Вибрати товари</button></div><div class="picker" id="pk-' + gi + '-' + ii + '" hidden></div></div>';
      }
      function secHtml(sc, gi) {
        return '<div class="card lgrp"><div class="lhead"><input class="lin" data-f="title" data-g="' + gi + '" maxlength="40" value="' + esc(sc.title) + '" placeholder="Назва розділу (наприклад, Взуття)">' + ctl('sec', gi, -1) + '</div>' +
          '<div class="lrow2"><label class="chk"><input type="checkbox" data-f="menu" data-g="' + gi + '"' + (sc.menu ? ' checked' : '') + '> Показувати в боковому меню</label><label class="chk"><input type="checkbox" data-f="filter" data-g="' + gi + '"' + (sc.filter ? ' checked' : '') + '> Показувати у фільтрі</label>' +
          (sc.filter ? '<label class="muted">У фільтрі можна вибрати: <select data-f="mode" data-g="' + gi + '"><option value="single"' + (sc.mode === 'single' ? ' selected' : '') + '>один пункт</option><option value="multi"' + (sc.mode === 'multi' ? ' selected' : '') + '>кілька пунктів</option></select></label>' : '') + '</div>' +
          sc.items.map(function (it, ii) { return itemHtml(it, gi, ii); }).join('') + '<button type="button" class="btn ghost sm" data-act="additem" data-g="' + gi + '">+ Додати пункт</button></div>';
      }
      function draw() {
        $('#box').innerHTML = secs.map(secHtml).join('') + '<button type="button" class="btn ghost" data-act="addsec">+ Додати розділ</button>' +
          (secs.length ? '' : '<p class="muted">Поки порожньо. Натисніть «+ Додати розділ», назвіть його (наприклад «Одяг») і додайте пункти.</p>') +
          '<div class="sticky"><button class="btn" id="save" type="button">Зберегти</button><button class="btn ghost" id="reset" type="button">Очистити все</button></div>';
        bind();
      }
      function openPicker(gi, ii) {
        var it = secs[gi].items[ii], box = $('#pk-' + gi + '-' + ii);
        if (!box.hidden) { box.hidden = true; return; }
        box.hidden = false; box.innerHTML = '<p class="muted">Завантаження товарів…</p>';
        var need = [];
        if (!allProducts) need.push(api('GET', '/products?filter=all&q=').then(function (r) { allProducts = r.products; }));
        if (!it.products) { if (it.collection) need.push(api('GET', '/collections/' + it.collection).then(function (r) { it.products = r.productIds; })); else it.products = []; }
        Promise.all(need).then(function () {
          var sel = {}, q = '', mode = 'all'; it.products.forEach(function (x) { sel[x] = true; });
          box.innerHTML = '<div class="bar"><input class="grow pq" type="search" placeholder="Пошук: назва, колір, розмір або артикул"><select class="pm"><option value="all">Усі</option><option value="in">Вибрані</option><option value="out">Не вибрані</option></select></div>' +
            '<div class="bar"><button class="btn ghost sm aon" type="button">Вибрати всі знайдені</button><button class="btn ghost sm aoff" type="button">Зняти всі знайдені</button></div><div class="plist"></div>';
          function shown() { return findProducts(allProducts, q).filter(function (p) { return mode === 'all' || (mode === 'in') === !!sel[p.id]; }); }
          function sync() { it.products = Object.keys(sel).filter(function (k) { return sel[k]; }); var c = $('[data-cnt="' + gi + '-' + ii + '"]'); if (c) c.textContent = it.products.length; }
          function list() {
            var l = shown(); $('.plist', box).innerHTML = l.length ? l.map(function (p) { return '<label class="item item--pick"><input type="checkbox" data-p="' + esc(p.id) + '"' + (sel[p.id] ? ' checked' : '') + '>' + (p.images[0] ? '<img src="/img/t/' + esc(p.images[0]) + '.jpg" alt="">' : '<div class="ph"></div>') + '<span><b>' + esc(p.title) + '</b><small>арт. ' + esc(p.id) + (p.published ? '' : ' · чернетка') + '</small></span></label>'; }).join('') : '<div class="msg info">Нічого не знайдено.</div>';
            $$('[data-p]', box).forEach(function (c) { c.addEventListener('change', function () { sel[c.dataset.p] = c.checked; sync(); if (mode !== 'all') list(); }); });
          }
          list();
          var t; $('.pq', box).addEventListener('input', function () { var v = this.value; clearTimeout(t); t = setTimeout(function () { q = v; list(); }, 200); });
          $('.pm', box).addEventListener('change', function () { mode = this.value; list(); });
          $('.aon', box).addEventListener('click', function () { shown().forEach(function (p) { sel[p.id] = true; }); sync(); list(); });
          $('.aoff', box).addEventListener('click', function () { shown().forEach(function (p) { sel[p.id] = false; }); sync(); list(); });
        }).catch(function (e) { box.innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
      }
      function bind() {
        $$('input[data-f]').forEach(function (i) { i.addEventListener(i.type === 'checkbox' ? 'change' : 'input', function () {
          var g = +i.dataset.g, f = i.dataset.f, ii = i.dataset.i === undefined ? -1 : +i.dataset.i;
          if (f === 'title') secs[g].title = i.value; else if (f === 'label') secs[g].items[ii].label = i.value; else if (f === 'menu') secs[g].menu = i.checked; else if (f === 'filter') { secs[g].filter = i.checked; draw(); }
        }); });
        $$('select[data-f=mode]').forEach(function (i) { i.addEventListener('change', function () { secs[+i.dataset.g].mode = i.value; }); });
        $$('[data-act]').forEach(function (b) { b.addEventListener('click', function () {
          var a = b.dataset.act, g = +b.dataset.g, i = b.dataset.i === undefined ? -1 : +b.dataset.i;
          if (a === 'pick') { openPicker(g, i); return; }
          if (false) {}
          else if (a === 'additem') secs[g].items.push({ label: '', collection: null, count: 0 });
          else if (a === 'addsec') secs.push({ title: '', menu: true, filter: true, mode: 'single', items: [] });
          else if (a === 'up' || a === 'down') { if (i < 0) mv(secs, g, a === 'up' ? -1 : 1); else mv(secs[g].items, i, a === 'up' ? -1 : 1); }
          else if (a === 'del') { if (i < 0) { if (!confirm('Видалити розділ «' + (secs[g].title || 'без назви') + '» разом з усіма пунктами?')) return; secs.splice(g, 1); } else secs[g].items.splice(i, 1); }
          draw(); }); });
        $('#save').addEventListener('click', function () {
          var b = this; b.disabled = true; msg($('#m'), '');
          api('PUT', '/layout', { sections: secs.map(function (sc) { return { title: sc.title, menu: sc.menu, filter: sc.filter, mode: sc.mode, items: sc.items.map(function (it) { var o = { label: it.label, collection: it.collection }; if (it.products) o.products = it.products; return o; }) }; }) })
            .then(function (r) { secs = r.sections; allProducts = null; draw(); msg($('#m'), 'Збережено. Зміни вже видно на сайті (оновіть сторінку сайту).', 'ok'); window.scrollTo(0, 0); })
            .catch(function (e) { msg($('#m'), e.message); b.disabled = false; window.scrollTo(0, 0); });
        });
        $('#reset').addEventListener('click', function () { if (!confirm('Очистити все меню та фільтри? Розділи, пункти й розподіл товарів по них буде видалено.')) return; api('DELETE', '/layout').then(function (r) { secs = r.sections; draw(); msg($('#m'), 'Все очищено.', 'ok'); }).catch(function (e) { msg($('#m'), e.message); }); });
      }
      draw();
    }).catch(function (e) { msg($('#main'), e.message); });
  }

  /* ---------------- теми й палітра ---------------- */
  function themeView() {
    shell('<h1>Теми й палітра</h1><p class="muted">Налаштуйте кольори: натисніть на квадрат, щоб обрати колір, або впишіть код. Адмінка одразу показує нові кольори, на сайті вони з’являться після «Зберегти».</p><div id="m"></div><div id="box"><p class="muted">Завантаження…</p></div>');
    api('GET', '/theme').then(function (r) {
      var th = r.theme, def = r.presets.classic, FIELDS = [['cream', 'Фон сайту'], ['card', 'Картки та панелі'], ['brown', 'Акцент (лого, кнопки, заголовки)'], ['ink', 'Текст']];
      function draw() {
        var rs = document.documentElement.style, hx = th.brown.replace('#', ''); rs.setProperty('--cream', th.cream); rs.setProperty('--card', th.card); rs.setProperty('--brown', th.brown); rs.setProperty('--ink', th.ink); rs.setProperty('--br', [0, 2, 4].map(function (i) { return parseInt(hx.substr(i, 2), 16); }).join(','));   /* адмінка одразу в нових кольорах */
        $('#box').innerHTML = '<div class="card cols">' + FIELDS.map(function (f) { return '<label class="field">' + f[1] + '<span class="colrow"><input type="color" data-c="' + f[0] + '" value="' + th[f[0]] + '" aria-label="Палітра"><input class="lin hexin" data-h="' + f[0] + '" value="' + th[f[0]] + '" maxlength="7" spellcheck="false" aria-label="Код кольору"></span></label>'; }).join('') + '</div>' +
          '<div class="prev" style="background:' + th.cream + ';color:' + th.ink + '"><p style="color:' + th.brown + ';font-family:var(--head);font-size:22px;margin:0 0 8px">Ulyana</p><div style="background:' + th.card + ';border:1px solid ' + th.brown + '33;border-radius:16px;padding:14px;max-width:320px"><b>Костюм святковий</b><p style="margin:6px 0 12px">1 290 грн</p><span style="background:' + th.brown + ';color:' + th.cream + ';border-radius:999px;padding:9px 18px;display:inline-block">Додати до кошика</span></div></div>' +
          '<div class="sticky"><button class="btn" id="save" type="button">Зберегти</button> <button class="btn ghost" id="def" type="button">Стандартні кольори</button></div>';
        $$('input[data-c]').forEach(function (i) { i.addEventListener('change', function () { th[i.dataset.c] = i.value; draw(); }); });
        $$('input[data-h]').forEach(function (i) { i.addEventListener('change', function () {
          var v = i.value.trim().replace(/^#?/, '#'); if (/^#[0-9a-fA-F]{3}$/.test(v)) v = '#' + v.slice(1).split('').map(function (c) { return c + c; }).join('');
          if (!/^#[0-9a-fA-F]{6}$/.test(v)) { msg($('#m'), 'Код кольору має вигляд #RRGGBB, наприклад #2b2b2b'); i.value = th[i.dataset.h]; return; }
          msg($('#m'), ''); th[i.dataset.h] = v.toLowerCase(); draw(); }); });
        $('#def').addEventListener('click', function () { th = { cream: def.cream, card: def.card, brown: def.brown, ink: def.ink }; draw(); msg($('#m'), 'Повернено стандартні кольори. Натисніть «Зберегти», щоб застосувати.', 'ok'); });
        $('#save').addEventListener('click', function () { api('PUT', '/theme', th).then(function (x) { th = x.theme; draw(); var l = document.getElementById('themeCss'); if (l) l.href = '/theme.css?v=' + Date.now(); msg($('#m'), 'Збережено. Адмінка вже в нових кольорах; сайт оновить їх після перезавантаження сторінки.', 'ok'); }).catch(function (e) { msg($('#m'), e.message); }); });
      }
      draw();
    }).catch(function (e) { msg($('#main'), e.message); });
  }

  /* ---------------- Нова пошта: відправник і відділення відправки ---------------- */
  /* тарифи доставки за кордон: країна, ціна за 1-шу сукню й за кожну наступну; зберігаються лише з Face ID */
  function intlTariffs(box) {
    var rows = [];
    function draw(m) {
      box.innerHTML = '<div class="card"><p class="muted" style="margin-top:0">Покупець за кордоном обирає країну зі списку — сайт сам рахує доставку: ціна за 1-шу сукню + ціна за кожну наступну. Покупець платить усе одразу; після зважування посилки ви вписуєте фактичну вартість у картці замовлення (вкладка «За кордон»). Ставте з невеликим запасом.</p>' +
        '<div class="trf">' + (rows.length ? rows.map(function (t, i) { return '<div class="trf__r"><label>Країна<input class="lin" data-k="country" data-i="' + i + '" value="' + esc(t.country) + '" placeholder="Напр.: Німеччина"></label><label>За 1-шу сукню, ₴<input class="lin" data-k="first" data-i="' + i + '" inputmode="numeric" value="' + esc(t.first) + '"></label><label>За кожну наступну, ₴<input class="lin" data-k="next" data-i="' + i + '" inputmode="numeric" value="' + esc(t.next) + '"></label><button class="ib sm danger" data-del="' + i + '" type="button" title="Прибрати країну" aria-label="Прибрати країну">✕</button></div>'; }).join('') : '<p class="muted">Країн ще немає — доставка за кордон на сайті не показується.</p>') + '</div>' +
        '<div class="row"><button class="btn ghost sm" id="trfAdd" type="button">+ Додати країну</button><button class="btn sm" id="trfSave" type="button">Зберегти тарифи</button></div><div id="trfMsg"></div></div>';
      if (m) msg($('#trfMsg'), m[0], m[1]);
      $$('[data-k]', box).forEach(function (inp) { inp.oninput = function () { rows[+inp.dataset.i][inp.dataset.k] = inp.value; }; });
      $$('[data-del]', box).forEach(function (b) { b.onclick = function () { rows.splice(+b.dataset.del, 1); draw(); }; });
      $('#trfAdd').onclick = function () { rows.push({ country: '', first: '', next: '' }); draw(); var l = $$('[data-k=country]', box); if (l.length) l[l.length - 1].focus(); };
      $('#trfSave').onclick = function () {
        var b = this; b.disabled = true; b.textContent = 'Підтвердіть вхід…';
        stepUpKey().then(function (tok) { return api('PUT', '/intl/tariffs', { tariffs: rows.filter(function (t) { return t.country || t.first || t.next; }), stepUp: tok }); })
          .then(function (x) { rows = x.tariffs.map(function (t) { return { country: t.country, first: String(t.first), next: String(t.next) }; }); draw(['Тарифи збережено. Покупці вже бачать ці країни.', 'ok']); })
          .catch(function (e) { b.disabled = false; b.textContent = 'Зберегти тарифи'; msg($('#trfMsg'), e.name === 'NotAllowedError' ? 'Підтвердження скасовано' : e.message); });
      };
    }
    api('GET', '/intl/tariffs').then(function (x) { rows = x.tariffs.map(function (t) { return { country: t.country, first: String(t.first), next: String(t.next) }; }); draw(); }).catch(function (e) { box.innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
  }
  function npView() {
    shell('<h1>Налаштування</h1><h2 class="sect">Замовлення</h2><div class="card" id="odBox"><label class="field">У «Усі» й «За кордон» типово показувати замовлення за останні<span class="inl"><input class="lin" id="odN" type="number" min="1" max="365" style="max-width:90px"> днів <button class="btn sm" id="odS" type="button">Зберегти</button></span></label><p class="muted">Ті, що чекають дій (оплачені, не відправлені, з проблемою), видно завжди. Інший період можна вибрати прямо над списком.</p><div id="odM"></div></div><h2 class="sect">Нова пошта</h2><p class="muted">Після передоплати сайт сам створює накладну: доставку платить отримувач, решту суми — «Контроль оплати» (гроші надходять на рахунок ФОП). ФОП, контактна особа й телефон підтягуються з кабінету НП, відділення відправки обираєте тут.</p><div id="m"></div><div id="box"><p class="muted">Завантаження…</p></div><h2 class="sect">Ключі доступу</h2><p class="muted">Ключі можна лише вставити або замінити — переглянути збережений ключ неможливо ні тут, ні будь-де на сайті. Перед збереженням сайт перевіряє, що ключ належить саме вашому ФОП, просить підтвердити вхід (Face ID / Touch ID) і надсилає сповіщення в Telegram.</p><div id="km"></div><div id="keys"><p class="muted">Завантаження…</p></div>' +
      '<h2 class="sect">Доставка за кордон</h2><div id="intlBox"></div><h2 class="sect">Графік роботи й соцмережі</h2><div id="shopBox"></div><h2 class="sect">Таблиця розмірів</h2><p class="muted">Її бачать покупці в картці кожної сукні («Таблиця розмірів»). Одна таблиця на весь магазин.</p><div id="szm"></div><div id="szBox"><p class="muted">Завантаження…</p></div><h2 class="sect">Документи магазину</h2><p class="muted">Оферта, доставка, повернення, конфіденційність і контакти — їх бачать покупці (посилання внизу сайту й на оформленні). Вставте текст як є: заголовки великими літерами стануть заголовками, [САЙТ] і [ДАТА] сайт підставить сам (адреса сайту й дата збереження). Збереження потребує Face ID / Touch ID, про зміну прийде сповіщення в Telegram. Поки оферту не вставлено, галочки «погоджуюсь з умовами» на оформленні немає.</p><div id="dm"></div><div id="docs"><p class="muted">Завантаження…</p></div>');
    intlTariffs($('#intlBox'));
    var tmr = null;
    function draw(v) {
      if (!v.enabled) { $('#box').innerHTML = '<div class="msg info">Нову пошту ще не підключено. Вставте API-ключ у розділі «Ключі доступу» нижче — тоді тут з’являться відправник із вашого кабінету НП і вибір відділення відправки.</div>'; return; }
      $('#box').innerHTML = 
        '<div class="card"><h2>Відправник</h2>' + (v.name ? '<p><b>' + esc(v.name) + '</b><br>' + esc(v.contact || '—') + (v.phone ? ', +' + esc(v.phone) : '') + '</p>' : '<p class="muted">Ще не підтягнуто з кабінету НП.</p>') +
        '<button class="btn ghost sm" id="npref" type="button">Оновити з кабінету НП</button></div>' +
        '<div class="card"><h2>Відділення відправки</h2>' + (v.warehouse ? '<p><b>' + esc(v.city) + '</b> — ' + esc(v.warehouse) + '</p>' : '<p class="msg err">Відділення не вибрано — накладні не створюватимуться.</p>') +
        '<label class="field">' + (v.warehouse ? 'Змінити: ' : '') + 'місто і номер відділення<input class="lin" id="npq" placeholder="Напр.: Березне 1" autocomplete="off"></label><div id="npl" class="npl"></div></div>' +
        '<div class="card"><h2>Оплата на сайті</h2><p class="muted">Замовлення з 1 товару покупець оплачує на вибір: передоплату (решта — при отриманні через «Контроль оплати») або всю суму. Замовлення з 2 і більше товарів — лише вся сума одразу. Обидві суми — не менше 300 ₴.</p><div class="inl"><label class="field">Передоплата, ₴<input class="lin" id="ppv" inputmode="decimal" value="' + v.prepay + '" style="max-width:120px"></label><label class="field">Мінімальна сума замовлення, ₴<input class="lin" id="ppm" inputmode="decimal" value="' + v.minOrder + '" style="max-width:120px"></label><button class="btn sm" id="pps" type="button">Зберегти</button></div></div>' +
        '<div class="card"><h2>Довідник відділень</h2><p class="muted">Підказки відділень для покупців беруться з власної бази сайту: вона оновлюється з Нової пошти щоночі (нові відділення з’являються, закриті зникають).</p><p>' + (v.directory && v.directory.count ? 'Відділень і поштоматів: <b>' + v.directory.count + '</b>' + (v.directory.at ? ' · оновлено ' + dt(v.directory.at) : '') : '<span class="muted">Ще не завантажено — підказки поки йдуть напряму з Нової пошти.</span>') + '</p><button class="btn ghost sm" id="npdir" type="button">Оновити зараз</button></div>' +
        '<div class="card"><h2>Статуси посилок</h2><p class="muted">Сайт сам перевіряє статуси накладних кожні 15 хвилин: коли посилку здали у відділення, замовлення стає «Відправлено»; коли покупець отримав — приходить сповіщення; відмова — замовлення «Потребує уваги».</p><button class="btn ghost sm" id="nptr" type="button">Перевірити зараз</button></div>' +
        (v.complete ? '<p class="msg ok">✓ Усе заповнено: накладні створюватимуться автоматично після оплати.</p>' : '');
      $('#pps').addEventListener('click', function () { api('PUT', '/np/prepay', { amount: $('#ppv').value.trim(), minOrder: $('#ppm').value.trim() }).then(function (x) { draw(x); msg($('#m'), 'Збережено: передоплата ' + x.prepay + ' ₴, мінімальна сума ' + x.minOrder + ' ₴.', 'ok'); }).catch(function (e) { msg($('#m'), e.message); }); });
      $('#nptr').addEventListener('click', function () { var b = this; b.disabled = true; api('POST', '/np/track', {}).then(function (x) { b.disabled = false; msg($('#m'), x.changed ? 'Оновлено статусів: ' + x.changed + '.' : 'Нових статусів немає.', 'ok'); }).catch(function (e) { b.disabled = false; msg($('#m'), e.message); }); });
      $('#npdir').addEventListener('click', function () { var b = this; b.disabled = true; b.textContent = 'Завантажую… (до хвилини)'; api('POST', '/np/directory', {}).then(function (x) { draw(x); msg($('#m'), 'Довідник оновлено: ' + x.directory.count + ' відділень.', 'ok'); }).catch(function (e) { b.disabled = false; b.textContent = 'Оновити зараз'; msg($('#m'), e.message); }); });
      $('#npref').addEventListener('click', function () { var b = this; b.disabled = true; api('POST', '/np/sender/refresh', {}).then(function (x) { draw(x); msg($('#m'), 'Дані відправника оновлено з кабінету НП.', 'ok'); }).catch(function (e) { b.disabled = false; msg($('#m'), e.message); }); });
      var q = $('#npq');
      q.addEventListener('input', function () { clearTimeout(tmr); var t = q.value.trim(); if (t.length < 2) { $('#npl').innerHTML = ''; return; } tmr = setTimeout(function () { find(t); }, 300); });
      function find(t) {
        api('GET', '/np/suggest?q=' + encodeURIComponent(t)).then(function (r) {
          if (q.value.trim() !== t) return;
          $('#npl').innerHTML = r.items.length ? r.items.map(function (x, i) { return '<button type="button" class="npo" data-i="' + i + '">' + esc(x.label) + '</button>'; }).join('') : '<p class="muted">Нічого не знайдено. Напишіть місто українською і номер, напр. «Березне 1».</p>';
          $$('.npo', $('#npl')).forEach(function (b) { b.addEventListener('click', function () {
            var x = r.items[+b.dataset.i];
            if (x.type === 'city') { q.value = x.fill; q.focus(); find(x.fill.trim()); return; }
            if (v.warehouse && !confirm('Змінити відділення відправки на «' + x.label + '»? Нові накладні створюватимуться звідти.')) return;
            api('PUT', '/np/sender', { cityRef: x.cityRef, warehouseRef: x.warehouseRef, q: t }).then(function (nv) { draw(nv); msg($('#m'), 'Збережено: ' + x.label, 'ok'); }).catch(function (e) { msg($('#m'), e.message); });
          }); });
        }).catch(function (e) { $('#npl').innerHTML = '<p class="msg err">' + esc(e.message) + '</p>'; });
      }
    }
    api('GET', '/np/sender').then(function (v) {
      if (!v.enabled) { $('#box').innerHTML = '<div class="msg">Інтеграцію з Новою поштою вимкнено.</div>'; return; }
      draw(v); if (!v.name) $('#npref').click();
    }).catch(function (e) { msg($('#main'), e.message); });
    keysBox(); docsBox(); sizeTableBox();
    api('GET', '/settings/orders-days').then(function (r) { if ($('#odN')) $('#odN').value = r.days; });
    $('#odS').onclick = function () { api('PUT', '/settings/orders-days', { days: +$('#odN').value }).then(function (r) { state.oper = null; msg($('#odM'), 'Збережено: останні ' + r.days + ' дн.', 'ok'); }).catch(function (e) { msg($('#odM'), e.message); }); };
  }

  /* таблиця розмірів для покупців: колонки (літера + номер), рядки (обхват + значення), примітка */
  function sizeTableBox() {
    var t;
    function draw() {
      var head = '<tr><th></th>' + t.cols.map(function (c, i) { return '<th><input class="lin szi" data-c="' + i + '" data-k="0" value="' + esc(c[0]) + '" placeholder="S" aria-label="Розмір"><input class="lin szi" data-c="' + i + '" data-k="1" value="' + esc(c[1]) + '" placeholder="42" aria-label="Номер"><button class="lnk" data-dc="' + i + '" type="button" title="Прибрати колонку">×</button></th>'; }).join('') + '<th><button class="btn ghost sm" data-ac type="button">+ розмір</button></th></tr>';
      var body = t.rows.map(function (r, j) { return '<tr><th><input class="lin szn" data-r="' + j + '" value="' + esc(r[0]) + '" placeholder="Обхв. бюста" aria-label="Назва рядка"></th>' + t.cols.map(function (_, i) { return '<td><input class="lin szi" data-r="' + j + '" data-i="' + i + '" inputmode="decimal" value="' + esc(r[1][i] || '') + '"></td>'; }).join('') + '<td><button class="lnk" data-dr="' + j + '" type="button" title="Прибрати рядок">×</button></td></tr>'; }).join('');
      $('#szBox').innerHTML = '<div class="card"><div class="szt"><table><thead>' + head + '</thead><tbody>' + body + '</tbody></table></div><p><button class="btn ghost sm" data-ar type="button">+ рядок (обхват)</button></p>' +
        '<label class="field">Примітка під таблицею<textarea class="lin" id="szNote" rows="3">' + esc(t.note || '') + '</textarea></label><div class="row"><button class="btn sm" id="szSave" type="button">Зберегти</button> <a class="btn ghost sm" href="/" target="_blank" rel="noopener">Відкрити сайт</a></div></div>';
      $$('[data-k]', $('#szBox')).forEach(function (x) { x.oninput = function () { t.cols[+x.dataset.c][+x.dataset.k] = x.value; }; });
      $$('[data-i]', $('#szBox')).forEach(function (x) { x.oninput = function () { t.rows[+x.dataset.r][1][+x.dataset.i] = x.value; }; });
      $$('.szn', $('#szBox')).forEach(function (x) { x.oninput = function () { t.rows[+x.dataset.r][0] = x.value; }; });
      $('#szNote').oninput = function () { t.note = this.value; };
      $('[data-ac]', $('#szBox')).onclick = function () { if (t.cols.length >= 14) return; t.cols.push(['', '']); t.rows.forEach(function (r) { r[1].push(''); }); draw(); };
      $('[data-ar]', $('#szBox')).onclick = function () { if (t.rows.length >= 10) return; t.rows.push(['', t.cols.map(function () { return ''; })]); draw(); };
      $$('[data-dc]', $('#szBox')).forEach(function (b) { b.onclick = function () { if (t.cols.length < 2) return; var i = +b.dataset.dc; t.cols.splice(i, 1); t.rows.forEach(function (r) { r[1].splice(i, 1); }); draw(); }; });
      $$('[data-dr]', $('#szBox')).forEach(function (b) { b.onclick = function () { if (t.rows.length < 2) return; t.rows.splice(+b.dataset.dr, 1); draw(); }; });
      $('#szSave').onclick = function () { var b = this; b.disabled = true; api('PUT', '/settings/size-table', t).then(function (x) { t = x; draw(); msg($('#szm'), 'Таблицю збережено — покупці вже бачать нову.', 'ok'); }).catch(function (e) { b.disabled = false; msg($('#szm'), e.message); }); };
    }
    api('GET', '/settings/size-table').then(function (x) { t = { cols: x.cols.map(function (c) { return c.slice(); }), rows: x.rows.map(function (r) { return [r[0], x.cols.map(function (_, i) { return r[1][i] || ''; })]; }), note: x.note || '' }; draw(); }).catch(function (e) { $('#szBox').innerHTML = '<div class="msg err">' + esc(e.message) + '</div>'; });
  }
  function docsBox() {
    function draw(list) {
      $('#docs').innerHTML = list.map(function (d) {
        return '<div class="card key" data-slug="' + d.slug + '"><div class="key__h"><b>' + esc(d.title) + '</b>' + (d.updatedAt ? '<span class="badge b-pub">на сайті</span> <span class="muted">змінено ' + dt(d.updatedAt) + '</span>' : '<span class="badge b-grey">не вставлено</span>') +
          '<button class="btn ghost sm" data-dopen type="button">' + (d.updatedAt ? 'Змінити' : 'Вставити') + '</button>' + (d.updatedAt ? ' <a class="btn ghost sm" href="/#/doc/' + d.slug + '" target="_blank" rel="noopener">Як бачить покупець</a>' : '') + '</div>' +
          '<div class="key__f" hidden><textarea class="lin" data-dt rows="16" style="width:100%;font:14px/1.45 ui-monospace,Menlo,monospace" spellcheck="true"></textarea>' +
          '<div class="row"><button class="btn sm" data-dsave type="button">Зберегти</button> <button class="btn ghost sm" data-dx type="button">Скасувати</button>' + (d.updatedAt ? ' <button class="btn danger sm" data-dclr type="button">Прибрати з сайту</button>' : '') + '</div></div></div>';
      }).join('');
      $$('.key', $('#docs')).forEach(function (el) {
        var d = list.filter(function (x) { return x.slug === el.dataset.slug; })[0], f = $('.key__f', el), ta = $('[data-dt]', el);
        $('[data-dopen]', el).onclick = function () { f.hidden = !f.hidden; if (!f.hidden) { ta.value = d.body; ta.focus(); } };
        $('[data-dx]', el).onclick = function () { f.hidden = true; };
        function save(body, okText) {
          var b = $('[data-dsave]', el); b.disabled = true; b.textContent = 'Підтвердіть вхід…';
          stepUpKey().then(function (tok) { b.textContent = 'Зберігаю…'; return api('PUT', '/settings/docs/' + d.slug, { body: body, stepUp: tok }); })
            .then(function () { return api('GET', '/settings/docs'); }).then(function (r) { draw(r.docs); shopCard(r.shop); msg($('#dm'), okText, 'ok'); })
            .catch(function (e) { b.disabled = false; b.textContent = 'Зберегти'; msg($('#dm'), friendly(e)); });
        }
        $('[data-dsave]', el).onclick = function () { var t = ta.value.trim(); if (!t) { alert('Текст порожній. Щоб прибрати документ із сайту, натисніть «Прибрати з сайту».'); return; } save(t, '«' + d.title + '» збережено. Покупці вже бачать нову редакцію.'); };
        var clr = $('[data-dclr]', el); if (clr) clr.onclick = function () { if (confirm('Прибрати «' + d.title + '» із сайту?' + (d.slug === 'oferta' ? ' Без оферти галочка згоди на оформленні зникне.' : ''))) save('', '«' + d.title + '» прибрано з сайту.'); };
      });
    }
    function shopCard(sh) {
      var el = document.createElement('div'); el.className = 'card';
      el.innerHTML = '<p class="muted" style="margin-top:0">Графік бачать покупці в чаті й на оформленні. Instagram і TikTok — кнопки в підвалі сайту й у меню; Instagram ще й у «Консультації» (написати в Direct). Порожнє поле — кнопки немає.</p>' +
        '<label class="field">Графік роботи<input class="lin" data-sh="hours" maxlength="160" placeholder="Пн–Пт 9:00–18:00, Сб 10:00–14:00, Нд — вихідний" value="' + esc(sh.hours) + '"></label>' +
        '<label class="field">Instagram (нік або посилання)<input class="lin" data-sh="instagram" maxlength="120" placeholder="@ulyana_clothing_studio" value="' + esc(sh.instagram) + '"></label>' +
        '<label class="field">TikTok (нік або посилання)<input class="lin" data-sh="tiktok" maxlength="120" placeholder="@ulyana_clothing_studio" value="' + esc(sh.tiktok || '') + '"></label>' +
        '<button class="btn sm" data-shs type="button">Зберегти</button>';
      var box = $('#shopBox'); if (!box) return; box.innerHTML = ''; box.appendChild(el);
      $('[data-shs]', el).onclick = function () { var b = this; b.disabled = true;
        stepUpKey().then(function (tok) { return api('PUT', '/settings/shop', Object.assign({ stepUp: tok }, { hours: $('[data-sh=hours]', el).value, instagram: $('[data-sh=instagram]', el).value, tiktok: $('[data-sh=tiktok]', el).value })); })
          .then(function (x) { $('[data-sh=instagram]', el).value = x.instagram; $('[data-sh=tiktok]', el).value = x.tiktok; msg($('#dm'), 'Збережено.', 'ok'); }).catch(function (e) { msg($('#dm'), friendly(e)); }).then(function () { b.disabled = false; }); };
    }
    api('GET', '/settings/docs').then(function (r) { draw(r.docs); shopCard(r.shop); }).catch(function (e) { ownerOr(e, $('#docs'), render); });
  }

  function keysBox() {
    function dd(t) { return t ? new Date(t).toLocaleDateString('uk-UA') : ''; }
    function draw(st) {
      $('#keys').innerHTML = (st.locked ? '' : '<div class="msg err">На сервері ще не вписано SHOP_EDRPOU (ІПН/ЄДРПОУ ФОП) у tokens.txt. Без нього заміна ключів вимкнена: саме за ним сайт перевіряє, що ключ ваш.</div>') +
        st.items.map(function (k) {
          var stat = k.broken ? '<span class="badge b-warn">не працює — вставте ключ заново</span>' : k.source === 'admin' ? '<span class="badge b-pub">вставлено …' + esc(k.last4) + '</span> <span class="muted">' + dd(k.setAt) + (k.owner ? ' · ' + esc(k.owner) : '') + '</span>' : '<span class="badge b-grey">не задано</span>';
          var exp = k.expires && k.expiresAt ? '<div class="' + (k.warn ? 'msg err' : 'muted') + '">' + (k.daysLeft > 0 ? 'Діє до ' + dd(k.expiresAt) + (k.warn ? ' — залишилось ' + k.daysLeft + ' дн. Продовжіть у кабінеті або вставте новий.' : '') : 'Строк дії закінчився ' + dd(k.expiresAt) + '. Вставте новий ключ.') + '</div>' : '';
          return '<div class="card key" data-g="' + k.group + '"><div class="key__h"><b>' + esc(k.label) + '</b>' + stat + '<button class="btn ghost sm" data-kopen type="button">' + (k.source === 'none' ? 'Вставити' : 'Замінити') + '</button>' + (k.source === 'admin' ? '<button class="btn danger sm" data-kdel type="button" title="Видалити ключ із сайту: сервіс одразу вимкнеться">Розірвати з’єднання</button>' : '') + '</div>' + exp +
            (k.group === 'telegram' && k.source !== 'none' ? '<div class="key__tg">' + (k.chatLinked ? '<span class="badge b-pub">ваш чат підключено</span> <button class="btn ghost sm" data-tglink type="button">Підключити інший чат</button>' : '<span class="msg err" style="display:inline-block">Сповіщення ще не надходять: підключіть Telegram робочого телефона</span> <button class="btn sm" data-tglink type="button">Підключити мій Telegram</button>') + '<p class="muted" data-tgmsg hidden></p></div>' : '') +
            '<div class="key__f" hidden><p class="muted">Де взяти: ' + esc(k.where) + '</p>' + k.fields.map(function (f) { return '<label class="field">' + esc(f.label) + '<input class="lin" data-kf="' + f.name + '" type="' + (f.name === 'GMAIL_USER' ? 'email' : 'password') + '" autocomplete="off" spellcheck="false"></label>'; }).join('') +
            (k.expires ? '<label class="field">Діє до (дата з кабінету)<input class="lin" data-kexp type="date" value="' + new Date(Date.now() + 365 * 864e5).toISOString().slice(0, 10) + '"></label>' : '') +
            '<div class="row"><button class="btn sm" data-ksave type="button">Перевірити й зберегти</button> <button class="btn ghost sm" data-kx type="button">Скасувати</button></div></div></div>';
        }).join('');
      $$('.key', $('#keys')).forEach(function (el) {
        var f = $('.key__f', el);
        $('[data-kopen]', el).onclick = function () { f.hidden = !f.hidden; if (!f.hidden) $('[data-kf]', f).focus(); };
        $('[data-kx]', el).onclick = function () { $$('[data-kf]', f).forEach(function (i) { i.value = ''; }); f.hidden = true; };
        var tg = $('[data-tglink]', el); if (tg) tg.onclick = function () {   // власниця лише натискає «Start» у боті — сайт сам запам'ятовує її чат
          var m = $('[data-tgmsg]', el), win = null; tg.disabled = true; m.hidden = false; m.textContent = 'Підтвердження власниці…';
          ownerStep().then(function (oc) { win = window.open('', '_blank'); m.textContent = 'Відкриваю бота…'; return api('POST', '/settings/telegram/link', oc); }).then(function (r) {
            if (win) win.location = r.url;   // якщо браузер не відкрив вікно — нижче є посилання
            m.innerHTML = 'У Telegram відкрився бот ' + esc(r.bot) + '. Натисніть <b>«Start»</b> (або «Почати»), потім поверніться сюди. Якщо бот не відкрився — <a href="' + esc(r.url) + '" target="_blank" rel="noopener">відкрийте за посиланням</a>.';
            var until = r.expiresAt;
            (function poll() {
              if (Date.now() > until) { tg.disabled = false; m.textContent = 'Час вийшов. Натисніть кнопку ще раз.'; return; }
              api('POST', '/settings/telegram/check', {}).then(function (c) {
                if (c.linked) { msg($('#km'), 'Telegram підключено' + (c.name ? ' (' + c.name + ')' : '') + '. Тестове повідомлення вже в чаті.', 'ok'); api('GET', '/settings/keys').then(draw); }
                else setTimeout(poll, 2500);
              }).catch(function (e) { tg.disabled = false; m.textContent = e.message; });
            })();
          }).catch(function (e) { if (win) win.close(); tg.disabled = false; m.textContent = e.message; });
        };
        var del = $('[data-kdel]', el); if (del) del.onclick = function () {   // аварійно: ключ стирається, сервіс вимикається одразу
          var g = el.dataset.g, what = { mono: 'оплата на сайті вимкнеться — покупці побачать «оплата тимчасово недоступна», нові замовлення не прийматимуться', np: 'накладні Нової пошти не створюватимуться, підказки відділень на оформленні зникнуть', telegram: 'сповіщення в Telegram не приходитимуть', mail: 'листи покупцям не надсилатимуться' }[g];
          if (!confirm('Розірвати з’єднання й видалити цей ключ із сайту?\n\nПоки не вставите новий: ' + what + '.\n\nСам ключ у кабінеті сервісу це не вимикає — за потреби відкличте його й там.')) return;
          del.disabled = true; del.textContent = 'Підтвердіть вхід…';
          ownerStep().then(function (oc) { return api('POST', '/settings/keys/' + g + '/remove', oc); })
            .then(function (st2) { draw(st2); msg($('#km'), 'З’єднання розірвано, ключ видалено. Вставте правильний ключ, коли будете готові.', 'ok'); })
            .catch(function (e) { del.disabled = false; del.textContent = 'Розірвати з’єднання'; msg($('#km'), e.name === 'NotAllowedError' ? 'Підтвердження скасовано' : e.message); });
        };
        $('[data-ksave]', el).onclick = function () {
          var b = this, vals = {}; $$('[data-kf]', f).forEach(function (i) { vals[i.dataset.kf] = i.value.trim(); });
          var ex = $('[data-kexp]', f); b.disabled = true; b.textContent = 'Підтвердіть вхід…';
          ownerStep().then(function (oc) { b.textContent = 'Перевіряю ключ…'; return api('PUT', '/settings/keys/' + el.dataset.g, Object.assign(oc, { values: vals, expiresAt: ex ? ex.value : undefined })); })
            .then(function (st2) { draw(st2); msg($('#km'), 'Ключ перевірено й збережено. Сайт уже працює з новим ключем.', 'ok'); })
            .catch(function (e) { b.disabled = false; b.textContent = 'Перевірити й зберегти'; msg($('#km'), e.name === 'NotAllowedError' ? 'Підтвердження скасовано' : e.message); });
        };
      });
    }
    api('GET', '/settings/keys').then(draw).catch(function (e) { ownerOr(e, $('#keys'), render); });
  }

  /* ---------------- аналітика ---------------- */
  function analyticsView() {
    var days = state.adays || 30;
    shell('<h1>Аналітика</h1><div class="bar"><select id="days"><option value="7">7 днів</option><option value="30">30 днів</option><option value="90">90 днів</option></select><span class="muted">Анонімно: без cookies і без особистих даних відвідувачів.</span></div><div id="box"><p class="muted">Завантаження…</p></div>');
    $('#days').value = String(days); $('#days').addEventListener('change', function () { state.adays = +this.value; analyticsView(); });
    api('GET', '/analytics?days=' + days).then(function (a) {
      var t = a.totals, pct = function (x, y) { return y ? Math.round(x / y * 1000) / 10 + '%' : '—'; };
      var tile = function (k, v, s) { return '<div class="tile"><span>' + k + '</span><b>' + v + '</b>' + (s ? '<small>' + s + '</small>' : '') + '</div>'; };
      var max = Math.max.apply(null, a.series.map(function (d) { return d.revenue; }).concat([1])), W = 760, H = 150, bw = W / a.series.length;
      var bars = a.series.map(function (d, i) { var h = Math.round(d.revenue / max * (H - 24)); return '<g><title>' + d.day + ': ' + money(d.revenue) + ', замовлень ' + d.orders + ', візитів ' + d.visits + '</title><rect x="' + (i * bw + 1) + '" y="' + (H - h - 14) + '" width="' + Math.max(1, bw - 2) + '" height="' + Math.max(h, d.revenue ? 2 : 0) + '" rx="2" fill="currentColor"/></g>'; }).join('');
      var list = function (rows, f, empty) { return rows.length ? '<table>' + rows.map(f).join('') + '</table>' : '<p class="muted">' + empty + '</p>'; };
      $('#box').innerHTML = '<div class="tiles">' + tile('Візити', t.visits) + tile('Переглядів товарів', t.views) + tile('Додано в кошик', t.carts) + tile('Дійшли до оформлення', t.checkouts, pct(t.checkouts, t.visits) + ' від візитів') + tile('Оплачені замовлення', t.orders, pct(t.orders, t.visits) + ' від візитів') + tile('Виторг', money(t.revenue)) + tile('Середній чек', money(t.avg)) + '</div>' +
        '<h2>Виторг по днях</h2><div class="card chart"><svg viewBox="0 0 ' + W + ' ' + H + '" width="100%" role="img" aria-label="Виторг по днях">' + bars + '</svg><div class="axis"><span>' + a.series[0].day + '</span><span>макс. ' + money(max) + '</span><span>' + a.series[a.series.length - 1].day + '</span></div></div>' +
        '<div class="two"><div><h2>Найчастіше дивляться</h2>' + list(a.topViewed, function (r) { return '<tr><td>' + esc(r.title) + '</td><td class="r">' + r.n + '</td></tr>'; }, 'Поки немає даних') + '</div>' +
        '<div><h2>Найчастіше кладуть у кошик</h2>' + list(a.topCarted, function (r) { return '<tr><td>' + esc(r.title) + '</td><td class="r">' + r.n + '</td></tr>'; }, 'Поки немає даних') + '</div>' +
        '<div><h2>Найбільше купують</h2>' + list(a.topSold, function (r) { return '<tr><td>' + esc(r.title) + '</td><td class="r">' + r.n + ' шт · ' + money(r.s) + '</td></tr>'; }, 'Поки немає оплачених замовлень') + '</div>' +
        '<div><h2>Що шукають</h2>' + list(a.searches, function (r) { return '<tr><td>' + esc(r.q) + '</td><td class="r">' + r.n + '</td></tr>'; }, 'Поки немає даних') + '</div>' +
        '<div><h2>Шукали, але нічого не знайшли</h2>' + list(a.noResult, function (r) { return '<tr><td>' + esc(r.q) + '</td><td class="r">' + r.n + '</td></tr>'; }, 'Усе знаходилось') + '<p class="muted">Це підказка, які товари чи слова варто додати.</p></div></div>';
    }).catch(function (e) { msg($('#box'), e.message); });
  }

  /* ---------------- безпека ---------------- */
  function securityView() {
    shell('<h1>Безпека</h1><div id="m"></div>' +
      '<div class="card"><h2 style="margin-top:0">Доступ власниці</h2><p class="muted">Код приходить на особисту пошту власниці' + (state.ownerEmail ? ' <b>' + esc(state.ownerEmail) + '</b>' : ' (не вказано: OWNER_EMAIL у tokens.txt)') + ' і в її Telegram-бот' + (state.ownerBot ? ' <b>' + esc(state.ownerBot) + '</b>' : ' (не підключено: на сервері npm run owner:bot)') + '. Пошту й бота власниці з адмінки змінити не можна — лише на сервері. Розділи власниці відкриваються кодом на 15 хв (документи й реквізити в цей час можна правити); кожна зміна ключів і пристроїв — ще раз новий код.</p>' +
      '<div class="row"><button class="btn ghost sm" id="olock" type="button">Закрити розділи власниці</button><button class="btn ghost sm" id="lall" type="button">Вийти на всіх інших пристроях</button></div></div>' +
      '<div class="card" style="margin-top:14px"><h2 style="margin-top:0">Ключі входу</h2><div id="keys"><p class="muted">Завантаження…</p></div>' +
      '<p class="muted">Радимо мати щонайменше два ключі (наприклад, ноутбук і телефон), щоб не втратити доступ.</p><div class="row"><input id="kname" maxlength="40" placeholder="Назва пристрою" style="border:1px solid var(--line);border-radius:999px;padding:9px 14px;font-size:15px"><button class="btn sm" id="add">Додати ключ</button></div></div>' +
      '<div class="card" style="margin-top:14px"><h2 style="margin-top:0">Якщо втрачено доступ</h2><p>Скинути ключі можна лише на комп’ютері, де працює сервер, командою <code>npm run admin:reset</code>. Через сайт це зробити неможливо, і це свідомо.</p></div>');
    $('#olock').onclick = function () { api('POST', '/owner/lock', {}).then(function () { state.ownerUntil = 0; msg($('#m'), 'Розділи власниці закрито.', 'ok'); load(); }); };
    $('#lall').onclick = function () { if (!confirm('Завершити вхід на всіх інших пристроях? Там доведеться увійти знову.')) return; ownerStep().then(function (oc) { return api('POST', '/auth/logout-all', oc); }).then(function (r) { msg($('#m'), 'Готово: завершено входів — ' + r.closed + '.', 'ok'); }).catch(function (e) { msg($('#m'), friendly(e)); }); };
    function load() {
      api('GET', '/credentials').then(function (r) {
        if (!$('#keys')) return; $('#keys').innerHTML = '<table><tr><th>Назва</th><th>Додано</th><th>Останній вхід</th><th></th></tr>' + r.credentials.map(function (c) { return '<tr><td>' + esc(c.name) + '</td><td>' + dt(c.createdAt) + '</td><td>' + dt(c.lastUsedAt) + '</td><td>' + (r.credentials.length > 1 ? '<button class="btn danger sm" data-d="' + esc(c.id) + '">Видалити</button>' : '') + '</td></tr>'; }).join('') + '</table>';
        $$('[data-d]').forEach(function (b) { b.addEventListener('click', function () { if (!confirm('Видалити цей ключ?')) return; ownerStep().then(function (oc) { return api('POST', '/credentials/' + b.dataset.d + '/delete', oc); }).then(load).catch(function (e) { msg($('#m'), friendly(e)); }); }); });
      }).catch(function (e) { ownerOr(e, $('#keys'), load); });
    }
    load();
    $('#add').addEventListener('click', function () {
      var b = this; b.disabled = true; msg($('#m'), '');
      msg($('#m'), 'Спершу підтвердіть, що це ви, наявним ключем, потім — новим пристроєм.', 'ok');
      ownerStep().then(function (oc) { return registerKey(null, $('#kname').value || 'Новий пристрій', oc); }).then(function () { msg($('#m'), 'Ключ додано.', 'ok'); $('#kname').value = ''; load(); }).catch(function (e) { msg($('#m'), friendly(e)); }).then(function () { b.disabled = false; });
    });
  }

  start();
})();
