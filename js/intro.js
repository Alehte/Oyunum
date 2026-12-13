// js/intro.js — acilis animasyonu (soguk acilista bir kez).
//
// Akis (toplam ~2,3 sn; dokununca / tusla hemen atlanir):
//   1) koyu zeminde STUDYO_ADI fade + hafif olcek, ince neon cizgi ve parilti belirir (~0,8 sn)
//   2) oyun logosu belirir, studyo adi solar
//   3) logo, ana ekrandaki GERCEK logonun konumuna kuculerek ve kayarak gider (FLIP: hedef getBoundingClientRect ile o an
//      olculur, sabit piksel yok; yalniz transform / opacity), zemin solar, intro DOM'dan kalkar, gercek logo gorunur.
//
// Kurallar:
//  - Oyunun yuklenmesini, ilerleme okumayi, reklam / UMP baslatmayi GECIKTIRMEZ: betik kucuk ve esenkron degil is yapmaz,
//    animasyonlar Web Animations ile derleyicide calisir. Yalniz UMP rizasinin GOSTERILMESI intro bitene kadar bekler
//    (js/reklam.js introBekle: 'intro-bitti' olayi; en cok 4,5 sn sonra beklemeyi birakir).
//  - Yalniz soguk acilista: sessionStorage 'ait_intro' bayragi + sayfa 'navigate' ile acilmis olmali (yeniden yukleme /
//    geri-ileri / arka plandan donus tekrar gostermez). Otomasyon altinda (webdriver / HeadlessChrome) gosterilmez: ?intro=1 ZORLA gosterir (her kurali gecer), ?intro=oto yalniz bu engeli kaldirir (testler), ?intro=0 kapatir.
//  - "Efektleri azalt" (html[data-hafif], prefers-reduced-motion'i da icerir): yalniz ~0,5 sn yumusak solma.
//  - Herhangi bir hatada intro sessizce biter, ana ekran acilir; style.css'teki CSS guvenligi 6 sn sonra perdeyi her durumda kaldirir.
(function () {
  'use strict';

  // Studyo adi TEK yerde: degistirmek icin yalniz bu satir.
  var STUDYO_ADI = 'Lehte Studios';
  var SURE = { studyo: 800, bekle: 200, gecis: 350, tut: 150, ucus: 700, hafif: 500, atla: 140 };
  var BAYRAK = 'ait_intro';
  var TOPLAM_GUVENLIK_MS = 5000;   // style.css CSS guvenligi (6 sn) bundan sonra

  var kok = document.getElementById('intro');
  if (!kok) return;
  var kokEl = document.documentElement;
  var durum = { bitti: false, bitiyor: false };
  var zamanlar = [], animler = [];
  window.AppIntro = { bitti: false, studyoAdi: STUDYO_ADI, sureler: SURE, atla: function () { atla(); } };

  function hafifMi() {
    try { return kokEl.getAttribute('data-hafif') === '1'; } catch (e) { return false; }
  }

  // js/kalite.js ile ayni tanim: webdriver ya da HeadlessChrome
  function otomasyon() {
    var n = window.navigator || {};
    return !!n.webdriver || /HeadlessChrome/.test(String(n.userAgent || ''));
  }

  function atlanmali() {
    try {
      var q = location.search || '';
      if (/[?&]intro=0(&|$)/.test(q)) return true;
      // ?intro=1: ZORLA goster (tek seferlik / yeniden yukleme / otomasyon kurallarinin hepsini gecer; gelistirme icin)
      if (/[?&]intro=1(&|$)/.test(q)) return false;
      // ?intro=oto: yalniz otomasyon engelini kaldirir, dogal tek seferlik kurallar gecerli kalir (testler icin)
      if (otomasyon() && !/[?&]intro=oto(&|$)/.test(q)) return true;
      // Varsayilan (parametresiz; yerel Capacitor uygulamasi ve web ayni): yalniz SOGUK ACILIS, oturumda BIR KEZ.
      var nav = window.performance && performance.getEntriesByType ? performance.getEntriesByType('navigation')[0] : null;
      if (nav && nav.type && nav.type !== 'navigate') return true;
      if (window.sessionStorage.getItem(BAYRAK)) return true;
    } catch (e) { /* sessionStorage yok: yine de goster */ }
    return false;
  }

  function bayrakYaz() { try { window.sessionStorage.setItem(BAYRAK, '1'); } catch (e) { /* yok */ } }

  function zamanla(fn, ms) {
    var t = setTimeout(function () { try { fn(); } catch (e) { bitir(); } }, ms);
    zamanlar.push(t);
  }
  function an(el, kf, opt) {
    var a = el.animate(kf, opt);
    animler.push(a);
    return a;
  }

  // idempotent: perdeyi kaldirir, gercek logoyu gosterir, bekleyenlere haber verir
  function bitir() {
    if (durum.bitti) return;
    durum.bitti = true;
    zamanlar.forEach(clearTimeout);
    animler.forEach(function (a) { try { a.cancel(); } catch (e) { /* bitmis */ } });
    try { if (kok.parentNode) kok.parentNode.removeChild(kok); } catch (e) { /* yok */ }
    kokEl.classList.remove('intro-aktif');
    window.AppIntro.bitti = true;
    try { window.dispatchEvent(new CustomEvent('intro-bitti')); } catch (e) { /* eski WebView */ }
  }

  // dokunma / tus: hemen (kisa solmayla) bitir
  function atla() {
    if (durum.bitti || durum.bitiyor) return;
    durum.bitiyor = true;
    zamanlar.forEach(clearTimeout);
    try {
      var a = kok.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SURE.atla, fill: 'forwards' });
      a.onfinish = bitir;
      setTimeout(bitir, SURE.atla + 200);
    } catch (e) { bitir(); }
  }

  function bul(s) { return kok.querySelector(s); }

  function oynat() {
    var studyo = bul('.intro-studyo'), cizgi = bul('.intro-cizgi'), isik = bul('.intro-isik'),
        logo = bul('.intro-logo'), zemin = bul('.intro-zemin'), ad = bul('.intro-ad');
    ad.textContent = STUDYO_ADI;
    var yumusak = 'cubic-bezier(.2,.7,.2,1)';

    // 1) studyo adi
    an(studyo, [{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'scale(1)' }], { duration: SURE.studyo, easing: yumusak, fill: 'forwards' });
    an(cizgi, [{ opacity: 0, transform: 'scaleX(0)' }, { opacity: 1, transform: 'scaleX(1)' }], { duration: SURE.studyo, delay: 150, easing: yumusak, fill: 'both' });
    an(isik, [{ opacity: 0 }, { opacity: 1, offset: .6 }, { opacity: .6 }], { duration: SURE.studyo + 200, fill: 'forwards' });

    // 2) logo belirir, studyo solar
    zamanla(function () {
      an(studyo, [{ opacity: 1 }, { opacity: 0 }], { duration: SURE.gecis, fill: 'forwards' });
      an(logo, [{ opacity: 0, transform: 'scale(.9)' }, { opacity: 1, transform: 'scale(1)' }], { duration: SURE.gecis, easing: yumusak, fill: 'forwards' });
      // 3) FLIP: hedef konum bu anda olculur
      zamanla(function () {
        var hedef = document.querySelector('#screen-home .icon-main');
        var h = hedef && hedef.getBoundingClientRect(), r = logo.getBoundingClientRect();
        if (!h || !(h.width > 0) || !(r.width > 0)) { bitir(); return; }
        var dx = (h.left + h.width / 2) - (r.left + r.width / 2), dy = (h.top + h.height / 2) - (r.top + r.height / 2), s = h.width / r.width;
        var u = an(logo, [{ transform: 'translate(0px,0px) scale(1)' }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + s + ')' }],
          { duration: SURE.ucus, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' });
        an(zemin, [{ opacity: 1 }, { opacity: 0 }], { duration: SURE.ucus, easing: 'ease-out', fill: 'forwards' });
        u.onfinish = bitir;
      }, SURE.gecis + SURE.tut);
    }, SURE.studyo + SURE.bekle);
  }

  function hafifSolma() {
    try {
      var a = kok.animate([{ opacity: 1 }, { opacity: 0 }], { duration: SURE.hafif, easing: 'ease-out', fill: 'forwards' });
      animler.push(a);
      a.onfinish = bitir;
    } catch (e) { bitir(); }
  }

  function baslat() {
    try {
      if (atlanmali() || typeof kok.animate !== 'function') { bitir(); return; }
      bayrakYaz();
      window.AppIntro.bitti = false;
      if (window.Kalite && typeof window.Kalite.bekle === 'function') window.Kalite.bekle(3000);   // otomatik koruma intro karelerini saymaz
      kokEl.classList.add('intro-aktif');
      kok.addEventListener('pointerdown', atla);
      window.addEventListener('keydown', function ky(e) {
        if (durum.bitti) { window.removeEventListener('keydown', ky); return; }
        if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') atla();
      });
      zamanla(bitir, TOPLAM_GUVENLIK_MS);   // son guvenlik: ne olursa olsun perde kalkar
      if (hafifMi()) { hafifSolma(); return; }
      // yazi tipi inene kadar (en cok 250 ms) bekle: ad yedek fontla kisa sure cizilmesin. Oyunun yuklenmesini beklemez.
      var basladi = false;
      function git() { if (basladi || durum.bitti || durum.bitiyor) return; basladi = true; try { oynat(); } catch (e) { bitir(); } }
      zamanla(git, 250);
      try { if (document.fonts && document.fonts.load) document.fonts.load('400 28px Fredoka').then(git, git); } catch (e) { /* zamanlayici baslatir */ }
    } catch (e) { bitir(); }
  }

  baslat();
})();
