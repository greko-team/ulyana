'use strict';
/* ДЕМО Ulyana: «сервер» усередині браузера. Справжній код магазину (engine.js) + база демо (demo.sqlite) у пам'яті;
   зміни зберігаються в IndexedDB цього браузера, тож сайт і адмінка бачать одні й ті самі дані. Кнопка «Почати заново» — повертає початкові дані. */
importScripts('sql-wasm.js', 'engine.js');
const VER = '1797449715';
const SCOPE = new URL(self.registration.scope), BASE = SCOPE.pathname;   // напр. /ulyana-demo/
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

/* ---------- IndexedDB: база демо, фото, cookie ---------- */
const idb = () => new Promise((ok, no) => { const r = indexedDB.open('ulyana-demo', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const kvGet = async (k) => { const d = await idb(); return new Promise((ok, no) => { const r = d.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); };
const kvSet = async (k, v) => { const d = await idb(); return new Promise((ok, no) => { const t = d.transaction('kv', 'readwrite'); v === undefined ? t.objectStore('kv').delete(k) : t.objectStore('kv').put(v, k); t.oncomplete = () => ok(); t.onerror = () => no(t.error); }); };

let E = null, booting = null, jar = {}, dirty = false;
const kyivDay = (t) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Kyiv' }).format(t);
/** Початкові дані «переносимо» на сьогодні: замовлення вчорашні лишаються вчорашніми, блокнот і відкладене — актуальні. */
function shiftToToday(db) {
  const at = Number((db.exec("SELECT value FROM kv WHERE key='demo_snapshot_at'")[0] || { values: [[0]] }).values[0][0]); if (!at) return;
  const days = Math.round((Date.parse(kyivDay(Date.now())) - Date.parse(kyivDay(at))) / 864e5); if (!days) return;
  const ms = days * 864e5;
  for (const [t] of db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")[0].values) {
    for (const c of (db.exec(`PRAGMA table_info("${t}")`)[0] || { values: [] }).values) {
      const name = c[1], type = String(c[2]).toUpperCase();
      if (type.includes('INT')) db.run(`UPDATE "${t}" SET "${name}"="${name}"+? WHERE typeof("${name}")='integer' AND "${name}">1500000000000 AND "${name}"<2500000000000`, [ms]);
      else if (type.includes('TEXT') && t !== 'kv') db.run(`UPDATE "${t}" SET "${name}"=date("${name}", ?) WHERE "${name}" GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'`, [(days > 0 ? '+' : '') + days + ' days']);
    }
  }
  db.run("UPDATE kv SET value=? WHERE key='demo_snapshot_at'", [String(at + ms)]);
}
async function boot() {
  const SQL = await initSqlJs({ locateFile: (f) => BASE + f });
  let bytes = await kvGet('db'), fresh = false;
  if (!bytes || (await kvGet('ver')) !== VER) { bytes = new Uint8Array(await (await fetch(BASE + 'demo.sqlite', { cache: 'no-cache' })).arrayBuffer()); fresh = true; }
  const sdb = new SQL.Database(bytes); self.__demoSql = sdb; if (fresh) shiftToToday(sdb);
  const files = (await kvGet('files')) || {}; self.__demoFiles = new Map(Object.entries(files).map(([k, v]) => [k, DemoEngine.Buffer.from(v)]));
  self.__demoFileSaved = () => { dirty = true; };
  jar = (fresh ? null : await kvGet('jar')) || {};
  E = DemoEngine.init({ siteBase: SCOPE.href });
  if (fresh) { jar = { ul_admin: E.newSession() }; await save(); await kvSet('ver', VER); }
}
async function save() {
  if (!E) return; const b = self.__demoSql.export(); self.__demoSql.run('PRAGMA foreign_keys=ON');
  await kvSet('db', b); await kvSet('jar', jar);
  const files = {}; for (const [k, v] of self.__demoFiles) files[k] = new Uint8Array(v); await kvSet('files', files); dirty = false;
}
const ready = () => (E ? Promise.resolve() : (booting = booting || boot().catch((e) => { booting = null; throw e; })));
setInterval(() => { if (dirty) save().catch(() => {}); }, 15000);

/* ---------- маршрути ---------- */
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
async function api(req, p) {
  await ready();
  const u = new URL(req.url), body = req.method === 'GET' || req.method === 'HEAD' ? null : new Uint8Array(await req.arrayBuffer());
  // сесія адмінки: якщо минула (о 04:00 за Києвом) — демо входить само, крім випадку, коли натиснули «Вийти»
  if (p.startsWith('/admin/api/') && !jar.ul_admin && !jar.out) jar.ul_admin = E.newSession();
  const headers = { host: 'localhost:8080', origin: E.origin, 'content-type': req.headers.get('content-type') || '', 'x-ul-client': req.headers.get('x-ul-client') || '', accept: req.headers.get('accept') || '',
    cookie: Object.entries(jar).filter(([k]) => k !== 'out').map(([k, v]) => k + '=' + v).join('; '), 'user-agent': 'demo' };
  const r = await E.handle({ method: req.method, url: p + u.search, headers, body });
  const sc = r.headers['set-cookie']; for (const c of [].concat(sc || [])) { const m = String(c).match(/^([^=]+)=([^;]*)/); if (!m) continue; if (!m[2] || /Max-Age=0/i.test(c)) { delete jar[m[1]]; if (m[1] === 'ul_admin') jar.out = 1; } else { jar[m[1]] = m[2]; if (m[1] === 'ul_admin') delete jar.out; } }
  if (req.method !== 'GET' || /\/api\/orders\/|\/admin\/api\/(orders|inbox|dashboard)/.test(p)) { dirty = true; await save(); }
  const h = new Headers(); for (const [k, v] of Object.entries(r.headers)) if (!['set-cookie', 'content-length', 'content-security-policy', 'strict-transport-security'].includes(k)) h.set(k, String(v));
  return new Response(r.status === 204 || r.status === 304 ? null : r.body, { status: r.status, headers: h });
}
/** Куди повертає «банк» після оплати: /pay-result?order=… → сторінка замовлення; посилання на оплату → його сторінка. */
const backOf = (url) => { try { const u = new URL(url); const o = u.searchParams.get('order'); return o ? '#/order/' + o : (u.hash || '#/'); } catch (_) { return '#/'; } };
async function demoOp(req, p) {
  if (p === '/__demo/reset') { E = null; booting = null; await kvSet('db', undefined); await kvSet('files', undefined); await kvSet('jar', undefined); return json({ ok: true }); }
  await ready();
  const u = new URL(req.url);
  if (p === '/__demo/inv') { const i = E.mono.info(u.searchParams.get('id')); return i ? json({ amount: i.amount / 100, destination: i.destination, status: i.status, back: backOf(i.redirectUrl) }) : json({ error: 'not_found' }, 404); }
  if (p === '/__demo/pay') { const b = await req.json(); const i = E.mono.info(b.id); if (!i) return json({ error: 'not_found' }, 404); if (b.ok) E.mono.setStatus(b.id, 'success'); await save(); return json({ back: backOf(i.redirectUrl) }); }
  if (p === '/__demo/errs') return json({ errs: self.__errs || [] });
  return json({ error: 'not_found' }, 404);
}
async function media(kind, name) {
  await ready(); const f = self.__demoFiles.get(`/data/media/${kind}/${name}.jpg`);
  if (f && f.length) return new Response(f, { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'no-store' } });
  return fetch(BASE + `img/${kind}/${name}.jpg`);
}
async function page(file) {
  const r = await fetch(BASE + file, { cache: 'no-cache' }); let html = await r.text();
  html = html.replace('<head>', `<head>\n<script>window.DEMO_BASE=${JSON.stringify(BASE)};</script><script src="${BASE}demo-ui.js"></script><link rel="stylesheet" href="${BASE}demo-ui.css">`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url); if (u.origin !== location.origin) return;
  let p = u.pathname; if (p.startsWith(BASE)) p = '/' + p.slice(BASE.length);
  let m;
  if (p.startsWith('/api/') || p.startsWith('/admin/api/')) return e.respondWith(api(e.request, p).catch((er) => { self.__errs = (self.__errs || []).concat(p + ': ' + (er && er.stack || er)); return json({ error: { code: 'demo', message: 'Демо: ' + (er && er.message) } }, 500); }));
  if (p.startsWith('/__demo/')) return e.respondWith(demoOp(e.request, p));
  if ((m = p.match(/^\/img\/(t|f)\/([0-9A-Za-z]{1,16}-[0-9a-f]{8})\.jpg$/))) return e.respondWith(media(m[1], m[2]));
  if (e.request.mode === 'navigate') {
    if (p === '/' || p === '/index.html') return e.respondWith(page('app/site.html'));
    if (p === '/admin' || p === '/admin/' || p === '/admin/index.html') { if (p === '/admin') return e.respondWith(Response.redirect(BASE + 'admin/', 302)); return e.respondWith(page('app/admin.html')); }
  }
  if (!u.pathname.startsWith(BASE)) return e.respondWith(fetch(BASE + p.slice(1)));   // «/css/style.css» → папка демо
});
