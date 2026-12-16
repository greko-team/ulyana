/* Розумний пошук: нормалізація (укр/рос, і/и/ї), розкладка EN→UA, прості закінчення, синоніми,
   відповідність за початком слова та з одруківками, шукає в назві, описі, розділах/пунктах меню, розмірах. */
(function (root) {
  'use strict';
  var EN = "qwertyuiop[]asdfghjkl;'zxcvbnm,./", UA = 'йцукенгшщзхїфівапролджєячсмитьбю.';
  var map = {}; for (var i = 0; i < EN.length; i++) map[EN[i]] = UA[i];
  function fixLayout(s) { return s.replace(/[a-z\[\];',.\/]/g, function (c) { return map[c] || c; }); }
  /* латиницею «futbolka», «suknia», «plattia» → кирилиця */
  var TR = [['shch', 'щ'], ['sch', 'щ'], ['zh', 'ж'], ['kh', 'х'], ['ts', 'ц'], ['ch', 'ч'], ['sh', 'ш'], ['yu', 'ю'], ['iu', 'ю'], ['ya', 'я'], ['ia', 'я'], ['ye', 'є'], ['ie', 'є'], ['yi', 'ї'], ['yo', 'ьо'],
    ['a', 'а'], ['b', 'б'], ['v', 'в'], ['w', 'в'], ['h', 'х'], ['g', 'г'], ['d', 'д'], ['e', 'е'], ['z', 'з'], ['y', 'и'], ['i', 'і'], ['j', 'й'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['f', 'ф'], ['c', 'к'], ['q', 'к'], ['x', 'кс']];
  function translit(s) { var out = '', i = 0; s = String(s).toLowerCase(); while (i < s.length) { var hit = null; for (var k = 0; k < TR.length; k++) if (s.substr(i, TR[k][0].length) === TR[k][0]) { hit = TR[k]; break; } if (hit) { out += hit[1]; i += hit[0].length; } else { out += s[i]; i++; } } return out; }
  /* російські слова, яких немає в українських назвах: «платье» → сукня (і навпаки працює через нормалізацію і/и, є/е) */
  var RU = { плат: 'сукня', плать: 'сукня', платьиц: 'сукня', сарафан: 'сарафан', юбк: 'спідниця', блуз: 'блуза', рубашк: 'сорочка', жакет: 'жакет', пиджак: 'жакет', костюм: 'костюм', кардиган: 'кардиган', пальт: 'пальто',
    вечерн: 'вечірній', праздничн: 'святковий', нарядн: 'святковий', свадебн: 'весільний', коктейльн: 'коктейльний', длинн: 'довгий', миди: 'міді', макси: 'максі', мини: 'міні', летн: 'літній', зимн: 'зимовий', тепл: 'теплий',
    бел: 'білий', белый: 'білий', черн: 'чорний', чёрн: 'чорний', красн: 'червоний', син: 'синій', розов: 'рожевий', голуб: 'блакитний', бежев: 'бежевий', сер: 'сірий', желт: 'жовтий', молочн: 'молочний', бордов: 'бордовий',
    зелен: 'зелений', лен: 'льон', льнян: 'льон', ноч: 'ніч', жемчуг: 'перла', жемчужн: 'перла', цвет: 'квітка', цветоч: 'квітка', песок: 'пісок', песочн: 'пісок', пудров: 'пудра', оливков: 'олива',
    dress: 'сукня', dresses: 'сукня', black: 'чорний', white: 'білий', red: 'червоний', green: 'зелений', blue: 'синій', pink: 'рожевий', beige: 'бежевий', linen: 'льон', night: 'ніч', flower: 'квітка', pearl: 'перла', sand: 'пісок', sky: 'небо', желт: 'жовтий', сер: 'сірий', голуб: 'блакитний', бежев: 'бежевий', тепл: 'теплий', летн: 'літній', зимн: 'зимовий', праздничн: 'святковий', нарядн: 'святковий', вязан: 'вязаний', комбинезон: 'комбінезон' };
  function ruToUa(q) { return String(q).toLowerCase().split(/\s+/).map(function (w) { var n = w.replace(/ё/g, 'е'); for (var k = n.length; k >= 3; k--) if (RU[n.slice(0, k)]) return RU[n.slice(0, k)]; return w; }).join(' '); }
  function norm(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/[’'ʼ`]/g, '').replace(/ё/g, 'е').replace(/ы/g, 'и').replace(/э/g, 'е').replace(/ъ/g, '')
      .replace(/[іїи]/g, 'и').replace(/є/g, 'е').replace(/ґ/g, 'г').replace(/[^a-z0-9а-я]+/g, ' ').trim();
  }
  var ENDS = ['ами', 'ями', 'ого', 'ому', 'ими', 'ова', 'ове', 'ове', 'ових', 'ий', 'ой', 'ую', 'ою', 'ею', 'ам', 'ям', 'ах', 'ях', 'ив', 'ей', 'ом', 'ем', 'им', 'ки', 'ку', 'ка', 'ти', 'ть', 'ла', 'ло', 'ли', 'ов', 'а', 'я', 'у', 'ю', 'е', 'и', 'о', 'й', 'ь', 'ы'];
  ENDS.sort(function (a, b) { return b.length - a.length; });
  function stem(w) {
    if (w.length <= 4 || /^\d/.test(w)) return w;
    for (var i = 0; i < ENDS.length; i++) { var e = ENDS[i]; if (w.length - e.length >= 4 && w.slice(-e.length) === e) { w = w.slice(0, -e.length); break; } }
    // прикметникові суфікси: святковий → святков → святк; святкове → святков
    return w.length > 5 ? w.replace(/(ськ|цьк|ков|нн|ов|ев|ин)$/, '') : w;
  }
  var GROUPS = [
    'одяг одеж сукн плат сарафан',
    'свят святков нарядн урочист парадн вечірн вечерн коктейл',
    'довг максі макси',
    'коротк міні мини',
    'тепл зимов утеплен',
    'літн леттн лет'
  ].map(function (g) { return g.split(' ').map(function (x) { return stem(norm(x)); }); });
  var syn = {}; GROUPS.forEach(function (g, gi) { g.forEach(function (w) { (syn[w] = syn[w] || []).push(gi); }); });
  function lev1(a, b, max) { // відстань Левенштейна з обмеженням
    if (Math.abs(a.length - b.length) > max) return false;
    var prev = [], cur = [], i, j; for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) { cur = [i]; var best = i; for (j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (cur[j] < best) best = cur[j]; } if (best > max) return false; prev = cur; }
    return prev[b.length] <= max;
  }
  function tokens(s) { return norm(s).split(' ').filter(Boolean); }

  /** products: [{id,title,desc,type,tags,variants,...}], ctx: {label(tag), sectionsOf(tag)->[titles], extra(p)->string} */
  function build(products, ctx) {
    var docs = products.map(function (p) {
      var f = [];
      function add(text, w) { tokens(text).forEach(function (t) { f.push({ t: t, s: stem(t), w: w }); }); }
      add(p.title, 5); add(p.type || '', 3);
      (p.tags || []).forEach(function (t) { add(ctx.label(t) || '', 4); (ctx.sectionsOf(t) || []).forEach(function (x) { add(x, 4); }); });
      add(p.desc || '', 2); add(String(p.id || ''), 3);
      (p.variants || []).forEach(function (v) { if (v.size) add(String(v.size), 1.5); if (v.colorName) add(String(v.colorName), 1.5); });
      if (ctx.extra) add(ctx.extra(p), 2);
      return { p: p, f: f, title: norm(p.title) };
    });
    function matchTok(q, last, d) { // повертає якість збігу токена запиту із документом (0..1) і вагу поля
      var best = 0, qs = q.s, ql = q.t.length, i, f, quality, k;
      for (i = 0; i < d.f.length; i++) {
        f = d.f[i]; quality = 0;
        if (f.t === q.t) quality = 1;
        else if (f.s === qs && qs.length >= 3) quality = .95;
        else if (qs.length >= 3 && (f.s.indexOf(qs) === 0 || (f.s.length >= 3 && qs.indexOf(f.s) === 0 && f.s.length >= qs.length - 3))) quality = .85;
        else if (last && ql >= 2 && f.t.indexOf(q.t) === 0) quality = .8;
        else if (q.syn && q.syn.length && f.syn === undefined) { f.syn = syn[f.s] || null; }
        if (!quality && q.syn && f.syn) { for (k = 0; k < q.syn.length; k++) if (f.syn.indexOf(q.syn[k]) > -1) { quality = .6; break; } }
        if (!quality && ql >= 5 && f.s.length >= 4 && lev1(qs, f.s, ql >= 9 ? 2 : 1)) quality = .5;
        if (quality && quality * f.w > best) best = quality * f.w;
      }
      return best;
    }
    function run(qs, useSyn) {
      var qt = tokens(qs).map(function (t, i, a) { var s = stem(t); return { t: t, s: s, syn: useSyn ? (syn[s] || null) : null, last: i === a.length - 1 }; });
      if (!qt.length) return [];
      var res = [];
      var cnt = qt.map(function () { return 0; });
      docs.forEach(function (d) {
        var sum = 0, hit = 0, which = [];
        qt.forEach(function (q, i) { var m = matchTok(q, q.last, d); if (m > 0) { hit++; sum += m; which.push(i); cnt[i]++; } });
        if (hit) res.push({ p: d.p, hit: hit, which: which, score: sum + (hit === qt.length ? 3 : 0) + (d.title.indexOf(qt[0].t) === 0 ? 1 : 0) });
      });
      var all = res.filter(function (r) { return r.hit === qt.length; });
      // частковий збіг лише за «загальним» словом (на кшталт «сукня», що є в усіх) — не результат: «чорна сукня» не має показувати всі сукні
      var generic = function (i) { return docs.length > 2 && cnt[i] >= docs.length * 0.8; };
      if (!all.length && qt.length > 1) all = res.filter(function (r) { return r.hit >= Math.ceil(qt.length / 2) && r.which.some(function (i) { return !generic(i); }); }), all.partial = true;
      all.sort(function (a, b) { return b.score - a.score; });
      return all;
    }
    return {
      search: function (q) {
        var lo = String(q).toLowerCase(), alt = fixLayout(lo), lat = /[a-z]/.test(lo) ? translit(lo) : lo, ru = ruToUa(lo), r = run(q, false);
        if (!r.length && ru !== lo) r = run(ru, false);         // російською: «платье» → «сукня»
        if (!r.length && lat !== lo) r = run(ruToUa(lat), false); // латиницею: «futbolka», «platie»
        if (!r.length && alt !== lo) r = run(alt, false);       // набрано в англійській розкладці
        if (!r.length) r = run(q, true);                       // синоніми лише коли прямих збігів немає
        if (!r.length && ru !== lo) r = run(ru, true);
        if (!r.length && alt !== lo) r = run(alt, true);
        return r.map(function (x) { return x.p; });
      }
    };
  }
  var api = { build: build, norm: norm, stem: stem, lev: lev1, fixLayout: fixLayout, translit: translit, ruToUa: ruToUa };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.UlSearch = api;
})(this);
