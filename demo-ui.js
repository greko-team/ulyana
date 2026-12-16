/* ДЕМО Ulyana (лише для показу): плашка «Демо», імітація оплати й відбитка. На справжньому сайті цього файлу немає. */
(function () {
  'use strict';
  var BASE = window.DEMO_BASE || '/', isAdmin = location.pathname.indexOf(BASE + 'admin') === 0;
  var b64u = function (buf) { var s = ''; new Uint8Array(buf).forEach(function (c) { s += String.fromCharCode(c); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
  var enc = function (s) { return new TextEncoder().encode(s).buffer; };
  function toast(t) { var d = document.createElement('div'); d.className = 'dm-toast'; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600); }
  /* «Відбиток»: у демо підтверджується автоматично */
  var DEF = 'ZGVtby1rZXktMQ';
  function fakeCred(id, kind) {
    var cd = enc(JSON.stringify({ type: kind, demoId: id }));
    return { id: id, rawId: enc(id), type: 'public-key', authenticatorAttachment: 'platform', getClientExtensionResults: function () { return {}; },
      response: { clientDataJSON: cd, attestationObject: enc('demo'), authenticatorData: enc('demo'), signature: enc('demo'), userHandle: null, getTransports: function () { return ['internal']; } } };
  }
  var creds = {
    create: function () { var id = 'demo-' + Math.random().toString(36).slice(2, 12); try { localStorage.setItem('dmCred', id); } catch (_) {} toast('Демо: Face ID / Touch ID підтверджено'); return new Promise(function (ok) { setTimeout(function () { ok(fakeCred(id, 'webauthn.create')); }, 500); }); },
    get: function (o) { var a = o && o.publicKey && o.publicKey.allowCredentials, id = a && a.length ? b64u(a[0].id) : null; if (!id) { try { id = localStorage.getItem('dmCred'); } catch (_) {} } toast('Демо: Face ID / Touch ID підтверджено'); return new Promise(function (ok) { setTimeout(function () { ok(fakeCred(id || DEF, 'webauthn.get')); }, 500); }); },
  };
  try { Object.defineProperty(navigator, 'credentials', { value: creds, configurable: true }); } catch (_) {}
  if (!window.PublicKeyCredential) window.PublicKeyCredential = function () {};
  window.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = function () { return Promise.resolve(true); };

  /* Демо-оплата замість сторінки monobank */
  function payOverlay(id) {
    fetch(BASE + '__demo/inv?id=' + encodeURIComponent(id)).then(function (r) { return r.json(); }).then(function (i) {
      if (!i || i.error) return;
      var d = document.createElement('div'); d.className = 'dm-pay';
      d.innerHTML = '<div class="dm-pay__c"><div class="dm-pay__b">ДЕМО-ОПЛАТА</div><p class="dm-pay__t">' + (i.destination || 'Оплата замовлення').replace(/[<>&]/g, '') + '</p><p class="dm-pay__s">' + Number(i.amount).toLocaleString('uk-UA') + ' ₴</p>' +
        '<p class="dm-pay__n">На справжньому сайті тут відкривається сторінка monobank, де покупчиня платить карткою, Apple Pay чи Google Pay. У демо гроші не списуються.</p>' +
        '<button class="dm-pay__ok" type="button">Оплатити (демо)</button><button class="dm-pay__x" type="button">Закрити, не оплачувати</button></div>';
      document.body.appendChild(d);
      var go = function (ok) { fetch(BASE + '__demo/pay', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: id, ok: ok }) }).then(function (r) { return r.json(); }).then(function (j) { d.remove(); location.hash = j.back || i.back || '#/'; }); };
      d.querySelector('.dm-pay__ok').onclick = function () { this.disabled = true; this.textContent = 'Оплачуємо…'; go(true); };
      d.querySelector('.dm-pay__x').onclick = function () { go(false); };
    });
  }
  function onHash() { var m = location.hash.match(/^#\/demo-pay\/([A-Za-z0-9_]+)/); if (m) payOverlay(m[1]); }
  window.addEventListener('hashchange', onHash);

  /* Плашка «Демо» */
  function bar() {
    var w = document.createElement('div'); w.className = 'dm-bar';
    w.innerHTML = '<button class="dm-bar__t" type="button" aria-expanded="false">Демо</button><div class="dm-bar__m" hidden>' +
      '<p>Це демо: справжній сайт і адмінка Ulyana з вигаданими замовленнями. Можна натискати все: дані зберігаються лише у вашому браузері.</p>' +
      '<a href="' + BASE + '">Відкрити сайт</a><a href="' + BASE + 'admin/">Відкрити адмінку</a><a href="' + BASE + 'help.html">Інструкція</a>' +
      '<button type="button" class="dm-reset">Почати демо заново</button></div>';
    document.body.appendChild(w);
    var t = w.querySelector('.dm-bar__t'), m = w.querySelector('.dm-bar__m');
    t.onclick = function () { m.hidden = !m.hidden; t.setAttribute('aria-expanded', String(!m.hidden)); };
    w.querySelector('.dm-reset').onclick = function () { if (!confirm('Повернути демо до початкових даних? Усе, що ви змінили, зникне.')) return; fetch(BASE + '__demo/reset', { method: 'POST' }).then(function () { try { localStorage.clear(); } catch (_) {} location.href = isAdmin ? BASE + 'admin/' : BASE; }); };
  }
  document.addEventListener('DOMContentLoaded', function () { bar(); onHash(); });
})();
