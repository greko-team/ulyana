/* Демо-дані магазину Ulyana: сукні, категорії, фото товарів (assets/img/<id>.jpg — картка, <id>-1…n.jpg — галерея). */
(function () {
  var SHAPES = {
    slip: { body: 'M118,96 Q150,126 182,96 L188,150 Q187,174 180,190 Q200,290 214,362 Q150,376 86,362 Q100,290 120,190 Q113,174 112,150 Z', extra: '<path d="M128,42 L121,97 M172,42 L179,97" stroke="SHADE" stroke-width="2.4" fill="none" stroke-linecap="round"/>', folds: 'M138,200 Q132,290 120,356 M160,205 Q166,290 176,360 M150,210 Q150,290 150,366' },
    aline: { body: 'M120,70 Q150,88 180,70 L200,78 L215,112 L196,120 L186,102 L184,150 Q182,170 178,182 L222,352 Q150,368 78,352 L122,182 Q118,170 116,150 L114,102 L104,120 L85,112 L100,78 Z', extra: '', folds: 'M132,195 L106,346 M150,192 L150,362 M168,195 L194,346' },
    wrap: { body: 'M122,62 L150,128 L178,62 L198,70 Q215,142 224,222 L208,226 Q200,162 188,112 L186,160 Q183,178 178,188 Q201,290 216,382 Q150,394 84,382 Q99,290 122,188 Q117,178 114,160 L112,112 Q100,162 92,226 L76,222 Q85,142 102,70 Z', extra: '<path d="M150,128 Q166,160 182,190 M165,250 L178,378" stroke="SHADE" stroke-width="2" fill="none"/>', folds: 'M136,205 Q128,300 112,376 M154,210 Q152,300 150,384' },
    shirt: { body: 'M126,58 L150,74 L174,58 L196,68 L213,113 L196,121 L186,102 L184,170 L188,184 Q204,282 212,352 Q150,366 88,352 Q96,282 112,184 L116,170 L114,102 L104,121 L87,113 L104,68 Z', extra: '<path d="M126,58 L140,86 L150,74 L160,86 L174,58" fill="none" stroke="SHADE" stroke-width="2"/><rect x="113" y="168" width="74" height="13" rx="2" fill="SHADE"/><circle cx="150" cy="104" r="2.4" fill="SHADE"/><circle cx="150" cy="132" r="2.4" fill="SHADE"/><circle cx="150" cy="156" r="2.4" fill="SHADE"/><circle cx="150" cy="215" r="2.4" fill="SHADE"/>', folds: 'M134,196 Q126,280 116,346 M166,196 Q174,280 184,346' },
    mini: { body: 'M124,64 Q150,94 176,64 L185,70 Q187,120 185,150 Q183,165 178,176 L202,264 Q150,276 98,264 L122,176 Q117,165 115,150 Q113,120 115,70 Z', extra: '', folds: 'M140,190 L124,262 M160,190 L176,262' },
  };
  var BG = [['#f3f2ee', '#e6e4dd'], ['#f1f0eb', '#e2e0d8'], ['#f4f3f0', '#e8e6e0'], ['#efeee9', '#e0ded6']];   // теплі сіро-бежеві, як тло бренду
  function shade(hex, k) { var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; var f = function (c) { return Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); }; return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')'; }
  /** Ілюстрація сукні: view 0 — спереду, 1 — деталь (ближче), 2 — на іншому тлі. */
  function img(p, view) {
    var B = window.UL.bgs || BG, s = SHAPES[p.shape], bg = B[(p.n + (view || 0)) % B.length], light = parseInt(p.hex.slice(1), 16) > 0xd8d8d8, id = 'g' + p.id + (view || 0);
    var vb = view === 1 ? '70 50 160 213' : '0 0 300 400', sh = shade(p.hex, light ? -0.12 : -0.28);
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + vb + '" preserveAspectRatio="xMidYMid slice">' +
      '<defs><linearGradient id="b' + id + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + bg[0] + '"/><stop offset="1" stop-color="' + bg[1] + '"/></linearGradient>' +
      '<linearGradient id="d' + id + '" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + shade(p.hex, light ? 0.1 : 0.16) + '"/><stop offset=".55" stop-color="' + p.hex + '"/><stop offset="1" stop-color="' + shade(p.hex, light ? -0.1 : -0.22) + '"/></linearGradient></defs>' +
      '<rect x="-50" y="-50" width="400" height="500" fill="url(#b' + id + ')"/>' + (view === 2 ? '<rect x="-50" y="300" width="400" height="200" fill="' + bg[1] + '" opacity=".6"/>' : '') +
      '<ellipse cx="150" cy="' + (p.shape === 'mini' ? 285 : p.shape === 'wrap' ? 396 : 376) + '" rx="78" ry="9" fill="#000" opacity="' + (window.UL.bgs ? '.18' : '.07') + '"/>' +
      '<path d="M150,30 L150,44 M128,44 Q150,32 172,44" stroke="' + (window.UL.hanger || '#9c9a92') + '" stroke-width="2" fill="none" stroke-linecap="round"/>' +
      '<path d="' + s.body + '" fill="url(#d' + id + ')"/>' + s.extra.replace(/SHADE/g, sh) +
      '<path d="' + s.folds + '" stroke="' + (light ? 'rgba(0,0,0,.07)' : 'rgba(255,255,255,.13)') + '" stroke-width="3" fill="none" stroke-linecap="round"/></svg>');
  }
  /* [id, назва, фасон (для кружечків кольорів — у кожної моделі свій), колір, назва кольору, ціна, стара ціна, теги, опис, тканина, новинка, кількість фото] */
  var P = [
    ['perla', 'Перла', 'perla', '#efe6d4', 'Молочний', 3490, null, ['maxi', 'evening'], 'Молочна сукня з мереживом, рукавами-ліхтариками й поясом-бантом на спині.', '100% бавовна', 1, 5],
    ['kvitka', 'Квітка', 'kvitka', '#e9dccb', 'Молочний у квіти', 2890, null, ['maxi', 'casual'], 'Квіткова сукня з V-вирізом, розкльошеними рукавами та розрізом спереду.', '100% віскоза', 1, 5],
    ['nebo', 'Небо', 'nebo', '#c9d6e3', 'Блакитний', 3190, null, ['maxi', 'casual'], 'Блакитна сукня з широкими рукавами й поясом на зав’язках.', '70% льон, 30% віскоза', 1, 4],
    ['nich', 'Ніч', 'nich', '#1e1e1e', 'Чорний', 3390, null, ['maxi', 'evening'], 'Чорна сукня з рукавами-кейп і шарфом-зав’язкою біля горловини.', '95% поліестер, 5% еластан', 0, 4],
    ['lon', 'Льон', 'lon', '#e6ded1', 'Бежевий', 2990, 3490, ['maxi', 'casual'], 'Лляна сукня з пишною спідницею та рукавами на манжетах із зав’язками.', '100% льон', 0, 3],
    ['zelen', 'Зелень', 'zelen', '#4f7a3a', 'Трав’яний', 3290, null, ['midi', 'casual'], 'Зелена міді з драпуванням на ліфі, рукавами-ліхтариками й корсетною шнурівкою на спині.', '100% бавовна', 1, 5],
    ['olyva', 'Олива', 'olyva', '#4b4a3c', 'Оливковий', 3190, null, ['maxi', 'casual'], 'Сукня кольору оливи з квадратним вирізом і довгими рукавами.', '70% бавовна, 30% поліестер', 0, 4],
    ['shokolad', 'Шоколад', 'shokolad', '#4a2a24', 'Шоколадний', 3290, null, ['maxi', 'evening'], 'Шоколадна максі зі шнурівкою на ліфі та пишними рукавами.', '100% віскоза', 1, 4],
    ['pisok', 'Пісок', 'pisok', '#d8c4b0', 'Пісочний', 2490, 2890, ['home', 'set'], 'Домашній комплект: сорочка з об’ємними рукавами й широкі штани.', '100% віскоза', 0, 3],
    ['pudra', 'Пудра', 'pudra', '#d9b2b4', 'Пудровий', 2390, null, ['home', 'set'], 'Пудровий комплект для дому: сорочка на ґудзиках і штани.', '100% віскоза', 1, 1],
  ];
  var SIZES = ['S', 'M', 'L', 'XL'];   // як у розмірній сітці магазину
  var products = P.map(function (r, n) {
    return { id: r[0], n: n, title: r[1], shape: r[2], hex: r[3], color: r[4], price: r[5], old: r[6], tags: r[7], desc: r[8], fabric: r[9], isNew: !!r[10], ph: r[11] || 1,
      sizes: SIZES.map(function (s, k) { return { s: s, ok: (n * 7 + k * 3) % 5 !== 0 }; }) };
  });
  window.UL = {
    products: products, img: function (p, v) { return 'assets/img/' + p.id + (v ? '-' + v : '') + '.jpg'; }, svg: img, views: function (p) { var a = []; for (var k = 0; k < p.ph; k++) a.push(k); return a; },
    cats: [['all', 'Усі'], ['new', 'Новинки'], ['evening', 'Вечірні'], ['casual', 'На щодень'], ['midi', 'Міді'], ['maxi', 'Максі'], ['home', 'Для дому'], ['sale', 'Знижки']],
    money: function (n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' ₴'; },
  };
})();
