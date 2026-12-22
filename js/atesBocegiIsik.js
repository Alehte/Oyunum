// atesBocegiIsik.js — oyunun imza ogesi: TEK bir isik noktasi (ates bocegi). Ekranlar bu modulu cagirir; kimse kendi kopyasini yazmaz.
//
// Gorsel: bocegin kendisi (js/bocekCiz.js, kucuk canvas; uygulamadaki her ates bocegiyle ayni cizim), feneri nokta + hale (iki
// radial-gradient) ve ucarken ardinda kalan minik yildizlar (sabit 8 ogelik havuz). Konum yalniz transform, belirme yalniz opacity.
// box-shadow / filter / blur YOK. Sayfada tek bir oge var: ayni anda en fazla BIR ates bocegi gorunur (ekran basina bir).
// Hareket mantigi lehtestudios sitesinden (js/site.js): kivrilarak gelme (Catmull-Rom yolu), dokunulan yere gitme (ustel
// yumusatma), bosta dolasma (yavas, duzensiz sin/cos); dolasma bir sure sonra durur ve ates bocegi dinlenme noktasina konar.
//
// Calisma kurallari:
//   - Dongu (requestAnimationFrame) YALNIZ hareket varken kosar. Dinlenme noktasina varinca, ekran gorunmuyorken (baska ekran, gizli
//     panel, ortu), sayfa arka plandayken ya da host kaydirmayla goruntu disina ciktiginda DURUR; bosta rAF yok.
//   - Hafif mod (html[data-hafif="1"], Kalite; prefers-reduced-motion'i da icerir) ya da prefers-reduced-motion: SABIT. Gecici
//     (gecici:true) kullanimlar (ana ekran gecisi, yukleme) bu durumda hic gosterilmez.
//   - Otomasyon (webdriver / HeadlessChrome) altinda hic gosterilmez (testler belirlenimci); ?isik=1 zorla acar (yalniz kendi testi).
//   - Oyun kurallarina, skora, kayda dokunmaz; yalniz gorunum.
//
// API:
//   AtesBocegiIsik.ac(host, sec)   host: konumlu (absolute/relative) kap; sec:
//        gorunur()  -> bool   ekran/panel su an gorunuyor mu (zorunlu)
//        dinlenme() -> {x,y}  konacagi nokta (host icerik koordinati; AtesBocegiIsik.olc ile)
//        alan()     -> {x,y,w,h}  bosta dolasacagi dikdortgen (yoksa dolasmaz, dogrudan konar)
//        giris: true          kivrilarak gelir (basla: {x,y} yoksa host'un solundan)
//        sureklikle: true     dolasma bitmez (yukleme)   |  omur: ms  sonra solup biter (gecici)
//        gecici: true         sabit modda hic gosterilmez  |  dolasMs: dolasma suresi (varsayilan 7000)  |  hiz: dolasma hizi
//   AtesBocegiIsik.birak(host?)    Gosterilen buysa solar ve durur.
//   AtesBocegiIsik.yokla()         Gorunurluk degisti (ekran, panel, ortu): donguyu gerekirse baslat / durdur.
//   AtesBocegiIsik.hedefYenile()   Dinlenme noktasi degisti (kaydirma, yeniden yerlesim): yumusakca yeni noktaya gider.
//   AtesBocegiIsik.git(x, y)       Dokunulan yere gider, sonra boslukta dolasir / konar.
//   AtesBocegiIsik.olc(host, oge, ax, ay)  oge'nin (ax, ay: 0-1) noktasinin host icerik koordinati.
//   AtesBocegiIsik.yolBoyu(yol, x, y)  SVG yolunda (x, y)'ye en yakin noktanin yol uzunlugu (gecilen yolu isitmak icin).
//   AtesBocegiIsik.onekBoyu(yol, onekD) yolun basindan, d'si onekD olan onek yolun sonuna kadar boy (tek getTotalLength; haritalar bunu kullanir).
//   AtesBocegiIsik.haritaIsik(host, nokta, gorunur)  Bolum haritasi: ates bocegi siradaki bolum dugumunun yanina konar
//        (host = harita ic kabi, nokta = {x, y, yon}; ayni tek ogeyi kullanir: ekran basina tek, oncelik haritadadir).
//   AtesBocegiIsik.durum()         { host, mod, calisiyor, sabit } (test / gozlem)
(function () {
  'use strict';

  var kok = document.documentElement;
  var DOLAS_MS = 7000, GIRIS_MS = 1900, TAKIP_MS = 1500, SOLMA_MS = 460;
  // bocek: 1 cizim birimi = OLCEK px; fener tam (0,0)'da durur (nokta ve hale oraya oturur), bas gidis yonune doner
  var OLCEK = 4, TUVAL_G = 64, TUVAL_Y = 54, MERKEZ_Y = 34, YILDIZ_N = 8, YILDIZ_ARA = 0.11, YILDIZ_OMUR = 0.9;

  function otomasyon() {
    var n = window.navigator || {};
    return !!n.webdriver || /HeadlessChrome/.test(String(n.userAgent || ''));
  }
  var zorla = /[?&]isik=1(&|$)/.test(String((window.location && window.location.search) || ''));
  var gizliMi = otomasyon() && !zorla;

  var azaltSorgu = null;
  try { azaltSorgu = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { azaltSorgu = null; }
  function sabitMi() {
    if (azaltSorgu && azaltSorgu.matches) return true;
    try { if (window.Kalite && typeof window.Kalite.hafif === 'function') return !!window.Kalite.hafif(); } catch (e) { /* bayrak yok */ }
    return kok.getAttribute('data-hafif') === '1';
  }

  var el = null, hale = null, nokta = null, bocek = null, bx = null, bdpr = 1, poz = { faz: 0, nabiz: 1, salinim: 0, g: 1, kapali: 1, sade: 0 };
  var yildiz = [], yv = new Float32Array(YILDIZ_N * 4), yBirikim = 0, ySira = 0, yCanli = 0;   // x, y, yas (0: bos), savrulma
  var uc = { yon: 1, yonHedef: 1, egim: 0, x: 0, y: 0 };
  var d = { host: null, sec: null, mod: '', x: 0, y: 0, tx: 0, ty: 0, rest: { x: 0, y: 0 }, t0: 0, son: 0, raf: 0,
            yol: null, bitis: 0, omurId: 0, solId: 0, io: null, ioGorunur: true, dinleyici: null };

  function kur() {
    if (el) return;
    el = document.createElement('div');
    el.className = 'ates-isik';
    el.setAttribute('aria-hidden', 'true');
    hale = document.createElement('i'); hale.className = 'ates-isik-hale';
    nokta = document.createElement('i'); nokta.className = 'ates-isik-nokta';
    el.appendChild(hale);
    for (var i = 0; i < YILDIZ_N; i++) { yildiz[i] = document.createElement('i'); yildiz[i].className = 'ates-isik-yildiz'; el.appendChild(yildiz[i]); }
    el.appendChild(nokta);
    bocek = document.createElement('canvas'); bocek.className = 'ates-isik-bocek';
    bdpr = Math.min(2, window.devicePixelRatio || 1); bocek.width = TUVAL_G * bdpr; bocek.height = TUVAL_Y * bdpr;
    bx = bocek.getContext ? bocek.getContext('2d') : null;
    el.appendChild(bocek);
  }

  // ---- hareket yardimcilari (site.js) ----
  function catmull(p, t) {
    var n = p.length - 1, f = t * n, i = Math.min(Math.floor(f), n - 1), u = f - i;
    var p0 = p[Math.max(i - 1, 0)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(i + 2, n)];
    function c(a, b, c2, dd) { return 0.5 * ((2 * b) + (-a + c2) * u + (2 * a - 5 * b + 4 * c2 - dd) * u * u + (-a + 3 * b - 3 * c2 + dd) * u * u * u); }
    return [c(p0.x, p1.x, p2.x, p3.x), c(p0.y, p1.y, p2.y, p3.y)];
  }
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function simdi() { return window.performance && window.performance.now ? window.performance.now() : Date.now(); }

  // basla -> hedef: dogrunun iki noktasi karsilikli yana itilir (kivrilarak gelme)
  function yolKur(a, b) {
    var dx = b.x - a.x, dy = b.y - a.y, len = Math.sqrt(dx * dx + dy * dy) || 1, nx = -dy / len, ny = dx / len, e = len * 0.22;
    return [a, { x: a.x + dx * 0.3 + nx * e, y: a.y + dy * 0.3 + ny * e }, { x: a.x + dx * 0.62 - nx * e * 0.8, y: a.y + dy * 0.62 - ny * e * 0.8 },
            { x: b.x + nx * 8, y: b.y + ny * 8 }, b];
  }

  function bocekBoya(kondu) {
    var B = window.BocekCiz;
    if (!bx || !B) return;
    poz.kapali = kondu ? 1 : 0;
    bx.setTransform(bdpr, 0, 0, bdpr, 0, 0); bx.clearRect(0, 0, TUVAL_G, TUVAL_Y);
    bx.translate(TUVAL_G / 2, MERKEZ_Y); bx.scale(OLCEK * (Math.abs(uc.yon) < 0.15 ? (uc.yon < 0 ? -0.15 : 0.15) : uc.yon), OLCEK); bx.rotate(kondu ? 0 : uc.egim); bx.translate(-B.FENER.x, -B.FENER.y);
    B.ciz(bx, B.RENK, poz);
  }
  // kanat, yon, egim ve nabiz: yalniz hareket surerken (rAF dongusunde)
  function ucus(dt, t) {
    var vx = (d.x - uc.x) / dt, vy = (d.y - uc.y) / dt, e = 1 - Math.exp(-dt * 10);
    uc.x = d.x; uc.y = d.y;
    if (Math.abs(vx) > 14) uc.yonHedef = vx < 0 ? -1 : 1;
    uc.yon += (uc.yonHedef - uc.yon) * e;
    uc.egim += (Math.max(-0.45, Math.min(0.45, vy * 0.004)) - 0.12 - uc.egim) * e;
    poz.faz += dt * 62; poz.salinim = Math.sin(t * 3.1) * 0.25; poz.nabiz = 0.5 + 0.5 * Math.sin(t * 2.6);
    nokta.style.opacity = (0.7 + 0.3 * poz.nabiz).toFixed(2); hale.style.opacity = (0.62 + 0.38 * poz.nabiz).toFixed(2);
    bocekBoya(false);
    yildizIzi(dt, Math.abs(vx) + Math.abs(vy));
  }
  function yildizIzi(dt, hiz) {
    var i, o, a, ucuyor = d.mod !== 'konak' && hiz > 26;
    yBirikim += dt;
    if (ucuyor && yBirikim >= YILDIZ_ARA) {
      yBirikim = 0; o = ySira * 4; ySira = (ySira + 1) % YILDIZ_N;
      yv[o] = d.x - uc.yon * 4; yv[o + 1] = d.y + Math.sin(poz.faz * 1.7) * 3; yv[o + 2] = 0.001; yv[o + 3] = Math.sin(poz.faz * 0.9) * 7;
    }
    yCanli = 0;
    for (i = 0; i < YILDIZ_N; i++) {
      o = i * 4;
      if (yv[o + 2] <= 0) continue;
      yv[o + 2] += dt; yv[o] += yv[o + 3] * dt; yv[o + 1] += 9 * dt; a = 1 - yv[o + 2] / YILDIZ_OMUR;
      if (a <= 0) { yv[o + 2] = 0; yildiz[i].style.opacity = '0'; continue; }
      yCanli++;
      yildiz[i].style.opacity = (a * 0.9).toFixed(2);
      yildiz[i].style.transform = 'translate(' + (yv[o] - d.x).toFixed(1) + 'px,' + (yv[o + 1] - d.y).toFixed(1) + 'px) scale(' + (0.35 + 0.65 * a).toFixed(2) + ')';
    }
  }
  // kondu: kanatlar kapanir, dongu biter; fener CSS ile yumusakca birkac kez nabiz atar (style.css atesNabiz, yalniz opacity)
  function kon() {
    for (var i = 0; i < YILDIZ_N; i++) { yv[i * 4 + 2] = 0; yildiz[i].style.opacity = '0'; }
    yCanli = 0; uc.yon = uc.yonHedef; uc.egim = 0; poz.nabiz = 0.8; poz.salinim = 0;
    nokta.style.opacity = ''; hale.style.opacity = ''; el.classList.toggle('kondu', !sabitMi());
    bocekBoya(true); boya();
  }

  function boya() {
    el.style.transform = 'translate3d(' + d.x.toFixed(1) + 'px,' + d.y.toFixed(1) + 'px,0)';
  }

  // ---- calisma kosullari ----
  function calismali() {
    if (!d.host || !d.sec || !el || document.hidden || !d.ioGorunur) return false;
    try { return !!d.sec.gorunur(); } catch (e) { return false; }
  }
  function dur() {
    if (d.raf) { cancelAnimationFrame(d.raf); d.raf = 0; }
    d.son = 0;
  }
  function basla() {
    if (d.raf || !d.mod || d.mod === 'konak' || sabitMi() || !calismali()) return;
    d.son = 0; uc.x = d.x; uc.y = d.y; el.classList.remove('kondu');
    d.raf = requestAnimationFrame(kare);
  }

  function hedefHesapla() {
    try { var r = d.sec.dinlenme(); if (r && isFinite(r.x) && isFinite(r.y)) d.rest = { x: r.x, y: r.y }; } catch (e) { /* eski nokta */ }
  }

  function kare(now) {
    d.raf = 0;
    if (!calismali() || sabitMi()) { return; }
    var dt = d.son ? Math.min((now - d.son) / 1000, 0.05) : 1 / 60;
    d.son = now;
    var t = (now - d.t0) / 1000, e;
    if (d.mod === 'giris') {
      var k = Math.max(0, Math.min((now - d.t0) / GIRIS_MS, 1)), p = catmull(d.yol, ease(k));   // rAF zamani t0'dan once olabilir: k >= 0
      d.x = p[0]; d.y = p[1];
      if (k >= 1) { d.mod = d.sec.alan ? 'dolas' : 'dinlen'; d.t0 = now; d.bitis = d.sec.sureklikle ? 0 : now + (d.sec.dolasMs || DOLAS_MS); }
    } else if (d.mod === 'dolas' || d.mod === 'takip') {
      if (d.mod === 'takip') {
        e = 1 - Math.exp(-dt * 9);
        if (now > d.bitis) { d.mod = d.sec.alan ? 'dolas' : 'dinlen'; d.t0 = now; d.bitis = d.sec.sureklikle ? 0 : now + (d.sec.dolasMs || DOLAS_MS) * 0.5; }
      } else {
        var a = d.sec.alan ? d.sec.alan() : null, h = d.sec.hiz || 1;
        if (a) {
          d.tx = a.x + a.w * (0.5 + 0.42 * Math.sin(t * 0.23 * h) * Math.cos(t * 0.09 * h));
          d.ty = a.y + a.h * (0.5 + 0.45 * Math.sin(t * 0.31 * h + 1.3));
          d.tx = d.tx * 0.85 + d.rest.x * 0.15;
        }
        e = 1 - Math.exp(-dt * 1.4 * h);
        if (d.bitis && now > d.bitis) d.mod = 'dinlen';
      }
      d.x += (d.tx - d.x) * e; d.y += (d.ty - d.y) * e;
      if (d.mod === 'dolas') { d.x += Math.sin(t * 2.7) * 0.3; d.y += Math.cos(t * 2.1) * 0.3; }
    }
    if (d.mod === 'dinlen') {
      e = 1 - Math.exp(-dt * 3);
      d.x += (d.rest.x - d.x) * e; d.y += (d.rest.y - d.y) * e;
      if (Math.abs(d.rest.x - d.x) < 0.5 && Math.abs(d.rest.y - d.y) < 0.5 && !yCanli) {
        d.x = d.rest.x; d.y = d.rest.y; d.mod = 'konak'; kon();
        return;                                  // konuldu: dongu biter, bosta rAF yok
      }
    }
    ucus(dt, t);
    boya();
    d.raf = requestAnimationFrame(kare);
  }

  // ---- dokunma: dokunulan yere git ----
  function dokun(ev) {
    if (!d.host || sabitMi() || !calismali() || d.sec.dokunma === false) return;
    var h = d.host.getBoundingClientRect();
    AtesBocegiIsik.git(ev.clientX - h.left - d.host.clientLeft + d.host.scrollLeft, ev.clientY - h.top - d.host.clientTop + d.host.scrollTop);
  }

  function ayir() {
    clearTimeout(d.omurId); clearTimeout(d.solId); dur();
    if (d.io) { try { d.io.disconnect(); } catch (e) { /* yok */ } d.io = null; }
    if (d.host && d.dinleyici) d.host.removeEventListener('pointerdown', d.dinleyici);
    d.dinleyici = null;
  }

  var bekleyenHarita = null;
  var AtesBocegiIsik = {
    olc: function (host, oge, ax, ay) {
      var r = oge.getBoundingClientRect(), h = host.getBoundingClientRect();
      return { x: r.left - h.left - host.clientLeft + host.scrollLeft + r.width * (ax == null ? 0.5 : ax),
               y: r.top - h.top - host.clientTop + host.scrollTop + r.height * (ay == null ? 0.5 : ay) };
    },

    ac: function (host, sec) {
      if (gizliMi || !host || !sec || typeof sec.gorunur !== 'function' || typeof sec.dinlenme !== 'function') return;
      var sabit = sabitMi();
      if (sabit && sec.gecici) { this.birak(); return; }
      kur();
      var ayniHost = d.host === host;
      ayir();
      clearTimeout(d.solId);
      d.host = host; d.sec = sec;
      if (el.parentNode !== host) host.appendChild(el);
      hedefHesapla();
      if ('IntersectionObserver' in window) {
        d.ioGorunur = true;
        d.io = new IntersectionObserver(function (en) {
          var g = en[en.length - 1].isIntersecting;
          if (g === d.ioGorunur) return;
          d.ioGorunur = g;
          if (g) basla(); else dur();
        });
        d.io.observe(host);
      }
      d.dinleyici = dokun;
      host.addEventListener('pointerdown', d.dinleyici, { passive: true });
      var simdiMs = simdi();
      d.t0 = simdiMs;
      if (sabit) {
        d.mod = 'konak'; d.x = d.rest.x; d.y = d.rest.y; kon();
      } else if (sec.giris) {
        var bs = sec.basla || { x: -24, y: Math.max(d.rest.y - 70, 20) };
        d.yol = yolKur({ x: bs.x, y: bs.y }, d.rest);
        d.mod = 'giris'; d.x = bs.x; d.y = bs.y; boya();
      } else if (!ayniHost || !el.classList.contains('acik')) {
        d.x = d.rest.x; d.y = d.rest.y; d.tx = d.x; d.ty = d.y; boya();      // konarak baslar (giris yok)
        d.mod = sec.alan ? 'dolas' : 'konak';
        if (d.mod === 'konak') kon();
        d.bitis = sec.sureklikle ? 0 : simdiMs + (sec.dolasMs || DOLAS_MS);
      } else {
        d.mod = 'dinlen';
      }
      // belirme: yalniz opacity (CSS gecisi); konum yerlestikten sonraki karede
      requestAnimationFrame(function () { if (d.host === host && el) el.classList.add('acik'); });
      if (sec.omur && !sabit) d.omurId = setTimeout(function () { AtesBocegiIsik.birak(host); }, sec.omur);
      if (!sabit) basla();
    },

    birak: function (host) {
      if (host && d.host !== host) return;
      ayir();
      d.mod = ''; d.host = null; d.sec = null;
      if (!el) return;
      el.classList.remove('acik');
      var kendi = el;
      d.solId = setTimeout(function () { if (!d.host && kendi.parentNode) kendi.parentNode.removeChild(kendi); }, SOLMA_MS);
    },

    yokla: function () {
      if (!d.host) return;
      if (calismali()) { if (!sabitMi() && d.mod && d.mod !== 'konak') basla(); } else { dur(); }
    },

    hedefYenile: function () {
      if (!d.host || !d.sec) return;
      var onceki = d.rest;
      hedefHesapla();
      if (onceki.x === d.rest.x && onceki.y === d.rest.y) return;
      if (sabitMi()) { d.x = d.rest.x; d.y = d.rest.y; kon(); return; }
      if (d.mod === 'konak' || d.mod === 'dinlen') { d.mod = 'dinlen'; basla(); }
    },

    git: function (x, y) {
      if (!d.host || sabitMi()) return;
      d.tx = x; d.ty = y; d.mod = 'takip'; d.bitis = simdi() + TAKIP_MS; d.t0 = simdi();
      basla();
    },

    // Yolun basindan bir noktaya kadar boy, ONEK yolla: onekD, yolun d'sinin ilk parcalari (harita yollarinda dugum basina bir
    // egri parcasi var: k. dugume kadar onek = ilk k-1 parca). Tek getTotalLength: yolBoyu'nun 320 getPointAtLength ornegi uzun
    // yolda (250 bolum) 4x kismada ~3,5 sn suruyordu. Sonuc tam (ornekleme yok).
    onekBoyu: function (yol, onekD) {
      var d = yol.getAttribute('d');
      yol.setAttribute('d', onekD);
      try { return yol.getTotalLength(); } finally { yol.setAttribute('d', d); }
    },

    yolBoyu: function (yol, x, y) {
      var L = yol.getTotalLength(), en = 0, enD = Infinity, i, n = 320, p, dd;
      for (i = 0; i <= n; i++) {
        p = yol.getPointAtLength(L * i / n); dd = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y);
        if (dd < enD) { enD = dd; en = L * i / n; }
      }
      return en;
    },

    // Harita ekrani gorunmuyorken (cizim, ekran gecisinden ONCE yapilir) mevcut ates bocegini calmaz: harita gorunur olunca
    // ('appekran') konar. Gorunuyorsa (geri donus) hemen konar.
    haritaIsik: function (host, nokta, gorunur) {
      var yon = nokta.yon || 1, hedef = { x: nokta.x + yon * 50, y: nokta.y - 8 };
      var sec = {
        giris: true, dolasMs: 4200, dokunma: false, gorunur: gorunur,
        basla: { x: nokta.x - yon * 120, y: nokta.y + 150 },
        dinlenme: function () { return hedef; },
        alan: function () { return { x: hedef.x - 22, y: hedef.y - 22, w: 44, h: 36 }; }
      };
      var g = false;
      try { g = !!gorunur(); } catch (e) { g = false; }
      if (g) { bekleyenHarita = null; this.ac(host, sec); } else { bekleyenHarita = { host: host, sec: sec }; }
    },

    durum: function () { return { host: d.host, mod: d.mod, calisiyor: !!d.raf, sabit: sabitMi(), gizli: gizliMi, x: d.x, y: d.y }; }
  };
  window.AtesBocegiIsik = AtesBocegiIsik;

  // ekran / sayfa / kalite degisimleri
  document.addEventListener('visibilitychange', function () { AtesBocegiIsik.yokla(); });
  window.addEventListener('appekran', function () {
    var b = bekleyenHarita;
    if (b) { var g = false; try { g = !!b.sec.gorunur(); } catch (e) { g = false; } if (g) { bekleyenHarita = null; AtesBocegiIsik.ac(b.host, b.sec); return; } }
    AtesBocegiIsik.yokla();
  });
  window.addEventListener('kalitedegisti', function () {
    if (!d.host) return;
    if (sabitMi()) { dur(); hedefHesapla(); d.mod = 'konak'; d.x = d.rest.x; d.y = d.rest.y; kon(); if (d.sec && d.sec.gecici) AtesBocegiIsik.birak(); }
    else { d.mod = 'dinlen'; basla(); }
  });
  var yenId = 0;
  window.addEventListener('resize', function () { clearTimeout(yenId); yenId = setTimeout(function () { AtesBocegiIsik.hedefYenile(); }, 150); });
})();
