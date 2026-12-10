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
  /* лого магазину — вбудований SVG (маска з картинкою в Safari на iPhone обрізала хвіст «y») */
  var LOGO_SVG = '<svg class="logo logo--svg" viewBox="-4 -4 1250.53 518.34" role="img" aria-label="Ulyana"><path fill="currentColor" fill-rule="evenodd" d="M186.15 230.06C190.42 234.44 179.44 250.23 176.98 256.08C166.72 280.42 153.38 311.04 172.28 334.81C176.87 340.57 184.19 350.29 192.63 349.17C202.68 347.83 196.8 336.21 197.1 330.12C198.16 308.16 206.42 291.21 215.13 271.4C244.02 205.68 279.26 144.37 316.68 83.22C326.89 66.52 347.02 31.9 326.07 16.67C312.46 6.77 270.96 67.44 264.1 79.74C230.04 140.74 164.81 208.38 113.61 256.48C105.06 264.51 62.51 303.24 52.12 299.19C33.3 291.85 57.69 236.68 63.7 224.81C92.78 167.37 130.84 111.25 170.36 60.49C178.57 49.93 206.96 16.08 192.14 4.44C166.66 -15.58 124.85 45.8 112.17 62.34C73.92 112.22 39.68 166.08 14.61 224.02C1.55 254.22 -7.17 288.51 10.13 319.18C15.62 328.91 24.26 335.36 34.94 338.49C78.53 351.24 124.39 296.31 151.22 267.8C159.03 259.51 182.96 226.94 186.15 230.06ZM399.98 224.89C397.25 222.81 382.21 242.99 378.68 246.92C360.13 267.61 341.27 291.03 317.06 305.36C309.22 310 293.63 321.86 288.03 308.2C277.95 283.62 304.83 263.1 320.52 250.11C364.71 213.56 405.63 165.08 433.52 114.8C443.76 96.34 465.52 42.12 429.45 36.42C403.2 32.28 373.37 65.08 357.79 82.44C313.25 132.08 278.55 194.08 257.31 257.29C248.27 284.21 244.17 321.77 269.29 341.75C305.02 370.18 368.45 298.22 385.81 271.19C390.31 264.18 405.01 230.01 399.98 224.89ZM311.51 224.43C314.9 227.61 337.94 201.38 341.92 196.78C366.21 168.68 387.61 137.58 408.3 106.77C412.31 100.79 428.54 80.81 422.24 74.16C417.1 69.32 395.7 97.58 391.74 101.98C366.73 129.81 343.06 159.34 325 192.36C322.07 197.71 308.18 220.89 311.51 224.43ZM434.54 307.46C428.43 301.21 442.18 285.31 445.75 279.1C454.89 263.25 499.86 207.39 487.27 191.13C471.55 170.83 453.23 198.38 444.16 211.1C423.67 239.86 383.08 294.98 398.9 331.06C412.4 361.86 445.03 335.95 461.16 322.18C464.16 319.61 475.06 304.25 478.06 306.97C485.49 314.58 456.61 348.11 448.85 353.62C411.42 380.18 361.28 394.82 340.3 439.8C329.9 462.07 330.81 495.15 356.18 507C380.69 518.44 408.09 492.97 423.47 476.71C451.09 447.53 464.1 408.15 489.86 377.66C514.38 348.64 551.64 328.35 578.7 300.27C588.79 289.8 633.37 237.61 619.74 223.65C615.82 222.12 604.89 238.33 601.45 241.78C582.02 261.24 564.89 283.02 543.9 300.92C539.73 304.47 522.62 321.45 519.34 318.26C515.38 314.2 529.96 294.12 533.09 288.59C547.13 263.75 562.25 237.12 572.58 210.51C576.6 200.17 582.91 186.21 569.45 180.5C554.96 174.36 544.49 187.93 535.94 198.3C513.73 225.25 492.91 253.49 469.26 279.24C464.62 284.28 438.39 311.21 434.54 307.46ZM701 305.3C706.87 308.48 706.51 345.24 732.26 342.33C761.4 339.05 804.01 292.92 817.17 267.98C820.86 260.97 829.71 234.74 824.72 229.64C820.67 228.13 813.17 241.85 810.06 245.04C794.34 261.14 780.27 279.42 762.43 293.31C758.52 296.36 746.63 311.45 741.54 306.45C733.08 297.86 745.37 282.71 750.54 274.15C764.44 251.13 790.51 225.6 765.72 201.27C755.67 191.41 741.38 181.42 726.75 181.31C684.1 181 628.79 249.79 617.54 287.14C611.78 306.27 609.99 344.77 636.78 349.42C668.13 354.85 686.99 305.45 701 305.3ZM918.3 254.22C920.68 256.66 914.7 271.53 913.42 276.32C908.03 296.57 896.88 312.11 909.84 332.3C913.61 338.18 918.89 342.99 925.81 344.7C960.76 353.35 1007.1 298.23 1024.19 272.89C1029.93 264.37 1044.08 238.19 1035.6 229.51C1029.16 228.11 1022.73 241.48 1018.61 245.65C1001.85 262.6 987.33 282.38 967.88 296.49C962.55 300.36 948.65 314.42 942.05 307.97C937.68 303.49 950.22 286.12 952.91 280.79C961.85 263.09 1006.31 207.2 987.56 191.09C965.49 172.14 922.11 217.99 907.55 232.47C903.64 236.36 887.48 256.31 884.34 253.25C880.6 249.42 889.44 239.99 892.01 236.13C900.92 222.74 922.14 185.46 893.95 180.06C883.38 178.04 867.68 206.22 862.99 214.32C846.72 242.44 820.09 277.48 809.8 307.17C805.47 319.67 801.53 338.09 813.41 347.62C824 356.12 831.53 343.29 838.41 336.29C857.53 316.82 874.38 295.11 893.6 275.65C897.43 271.77 915.57 251.56 918.3 254.22ZM1116.25 305.3C1123.22 311.1 1121.76 346.47 1147.76 343.33C1177.41 339.75 1220.06 293.51 1233.13 267.96C1236.67 261.04 1245.3 234.33 1240.72 229.64C1236.64 228.11 1229.16 242.04 1226.06 245.27C1210.27 261.72 1195.8 280.04 1177.82 294.23C1173.99 297.25 1161.81 312.62 1156.65 307.57C1148.55 299.32 1161.39 282.75 1166.22 274.77C1180.41 251.34 1205.7 226.28 1180.39 201.67C1170.65 192.2 1156.96 182.49 1142.85 182.25C1099.65 181.53 1043.86 251.36 1032.64 289.08C1026.91 308.34 1025.88 346.49 1052.87 350.54C1083.6 355.14 1104.22 305.44 1116.25 305.3ZM652.57 309.48C655.99 312.53 673.7 296.46 676.85 293.36C695.21 275.31 711.66 255.72 727.43 235.39C731.07 230.7 743.63 224.03 743.89 218.81C721.71 197.74 673.66 261.31 662.68 278.06C659.01 283.65 647.26 303.58 652.57 309.48ZM1067.63 310.54C1071.22 313.74 1088.77 297.77 1091.88 294.67C1110.2 276.37 1126.63 257.13 1142.5 236.67C1146.1 232.02 1158.65 224.88 1158.89 219.81C1158.26 207.53 1133.82 220.49 1129.96 223.13C1107.83 238.31 1087.6 260.76 1074.82 284.47C1072.17 289.39 1063.72 306.19 1067.63 310.54ZM363.67 475.58C367.87 479.14 380.63 466.45 383.72 463.86C400.42 449.87 412.12 433.34 424.27 415.56C426.52 412.26 436.37 400.8 433.58 397.5C429.96 394.44 415.26 405.9 411.64 408.39C401.32 415.5 352.3 462.39 363.67 475.58Z"/></svg>';
  var logo = function () { return C.logo === 'word' ? '<span class="word">ULYANA</span>' : clean ? LOGO_SVG : '<span class="logo" role="img" aria-label="Ulyana"></span>'; };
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
  /* розмірна сітка магазину — у тому ж вигляді, що й на картинці магазину: колонки — розміри (S 40/42, M 44/46, L 48/50, XL 52), рядки — обхвати, см */
  var SZT = { groups: [['S', [40, 42]], ['M', [44, 46]], ['L', [48, 50]], ['XL', [52]]],
    rows: [['Обхв. бюста', [80, 84, 88, 92, 96, 100, 104]], ['Обхв. талії', [64, 68, 72, 76, 80, 84, 88]], ['Обхв. стегон', [88, 92, 96, 100, 104, 108, 112]]] };
  function sizeTable() {
    var ends = [], n = 0; SZT.groups.forEach(function (g) { n += g[1].length; ends.push(n - 1); });   // останні колонки груп — для товстішої лінії
    var cls = function (k) { return ends.indexOf(k) > -1 && k < n - 1 ? ' class="ge"' : ''; };
    var ua = [].concat.apply([], SZT.groups.map(function (g) { return g[1]; }));
    return '<div class="szt"><table><thead><tr><th rowspan="2" class="szt__h">Розмір</th>' + SZT.groups.map(function (g, i) { return '<th colspan="' + g[1].length + '"' + (i < SZT.groups.length - 1 ? ' class="ge"' : '') + '>' + g[0] + '</th>'; }).join('') + '</tr>' +
      '<tr class="ua">' + ua.map(function (v, k) { return '<th' + cls(k) + '>' + v + '</th>'; }).join('') + '</tr></thead><tbody>' +
      SZT.rows.map(function (r) { var w = r[0].split(' '); return '<tr><th>' + w[0] + ' <span>' + w.slice(1).join(' ') + '</span></th>' + r[1].map(function (v, k) { return '<td' + cls(k) + '>' + v + '</td>'; }).join('') + '</tr>'; }).join('') +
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
