// siralama.js — sonsuz oyunların sıralaması (Google Play Games). Yerel köprü: android/…/SiralamaEklenti.java
//
// İLKE: sıralama oyunun hiçbir akışını bekletmez ve hiçbir şeyi zorunlu kılmaz. Kimlik boşken, web'de, çevrimdışıyken ya da
// giriş yokken her çağrı sessizce döner ve sıralama düğmeleri gizli kalır.
//
//   [data-siralama="<oyun>"]  : tabloyu açan düğme. Yalnız giriş yapılmış ve çevrimiçiyken görünür.
//   #siralamaSatir            : Ayarlar satırı. Kimlik varsa ve yerel uygulamadaysa görünür; girişin tek yeri burasıdır.
//
// Puan yalnız koşu bitince gönderilir. Gönderilemeyen puan AYNI sıralama gününde (UTC-7) tutulur ve bağlanınca gönderilir;
// eski günün puanı bugünün günlük tablosuna düşmesin diye ertesi gün atılır. Anahtar: 'ait_siralama' { oyun: { p, g } }.
(function () {
  'use strict';
  var A = window.SiralamaAyar, ANAHTAR = 'ait_siralama';
  var eklenti = null, girisli = false, mesgul = false, sonGonderilen = {};

  // ---------------------------------------------------------------
  // AKLA YATKINLIK — bariz imkânsız puan gönderilmez. Sınırlar geniş tutulur: gerçek oyuncu hiçbirine takılmaz.
  //   h2048 : birleşme puanı hep 4'ün katıdır (en küçük birleşme 2+2)
  //   tempo : tek hamlenin en çok puanı ~23 bin (6 hat + tam temizlik, x5); uzun koşuda hamle başına ortalama 1500'ü geçemez
  //   ates  : bütün toz ve kıvılcım x4 çarpanla toplansa bile saniyede ~35-55 puan (tools/siralamaTest.js ölçer)
  // ---------------------------------------------------------------
  var UST = { h2048: 20000000, tempo: 5000000, ates: 2000000 };
  var TEMPO_ILK = 25000, TEMPO_HAMLE_EN_COK = 1500, ATES_SANIYE_EN_COK = 100;
  function makulMu(oyun, puan, kanit) {
    kanit = kanit || {};
    if (!Object.prototype.hasOwnProperty.call(UST, oyun)) return false;
    if (typeof puan !== 'number' || !isFinite(puan) || Math.floor(puan) !== puan || puan <= 0 || puan > UST[oyun]) return false;
    if (oyun === 'h2048') return kanit.tahta === 5 && puan % 4 === 0;
    if (oyun === 'tempo') return kanit.hamle > 0 && puan <= TEMPO_ILK + kanit.hamle * TEMPO_HAMLE_EN_COK;
    return kanit.sure > 0 && puan <= 500 + kanit.sure * ATES_SANIYE_EN_COK;
  }

  // Tabloların günü UTC-7'de döner (Play Games belgesi)
  function gun(ms) { return new Date((ms === undefined ? Date.now() : ms) - 7 * 3600000).toISOString().slice(0, 10); }

  // ---------------------------------------------------------------
  // KÖPRÜ
  // ---------------------------------------------------------------
  function eklentiBul() {
    try {
      var C = window.Capacitor;
      if (!C || typeof C.isNativePlatform !== 'function' || !C.isNativePlatform()) return null;
      if (typeof C.isPluginAvailable === 'function' && !C.isPluginAvailable('Siralama')) return null;
      return (C.Plugins && C.Plugins.Siralama) || (typeof C.registerPlugin === 'function' ? C.registerPlugin('Siralama') : null);
    } catch (e) { return null; }
  }
  // Her zaman Promise<nesne|null>; hata hiçbir zaman dışarı çıkmaz
  function cagir(ad, arg) {
    try { return Promise.resolve(eklenti[ad](arg || {})).then(function (r) { return r || {}; }, function () { return null; }); }
    catch (e) { return Promise.resolve(null); }
  }
  function cevrimici() { return !(typeof navigator !== 'undefined' && navigator.onLine === false); }
  function yapilandirildi() { return !!(A && A.uygulamaId() && eklenti); }
  function hazirMi(oyun) { return !!(yapilandirildi() && girisli && cevrimici() && (!oyun || A.tablo(oyun))); }

  // ---------------------------------------------------------------
  // PUAN
  // ---------------------------------------------------------------
  function bekleyen() { var b = window.AppStore ? window.AppStore.get(ANAHTAR, {}) : {}; return b && typeof b === 'object' && !Array.isArray(b) ? b : {}; }
  function bekleyenYaz(b) { if (!window.AppStore) return; if (Object.keys(b).length) window.AppStore.set(ANAHTAR, b); else window.AppStore.del(ANAHTAR); }
  function gonder(oyun, puan, kanit) {
    if (!yapilandirildi() || !A.tablo(oyun) || !makulMu(oyun, puan, kanit)) return Promise.resolve(false);
    if (sonGonderilen[oyun] === puan) return Promise.resolve(false);      // aynı koşu iki yerden bildirilirse
    sonGonderilen[oyun] = puan;
    var b = bekleyen(), g = gun(), e = b[oyun];
    if (!e || e.g !== g || !(e.p >= puan)) { b[oyun] = { p: puan, g: g }; bekleyenYaz(b); }
    return bosalt();
  }
  // bekleyen puanları sırayla yollar; başarılı olan silinir, eski günün puanı atılır
  function bosalt() {
    if (!hazirMi()) return Promise.resolve(false);
    var b = bekleyen(), g = gun(), s = Promise.resolve(false);
    Object.keys(b).forEach(function (oyun) {
      var e = b[oyun], t = A.tablo(oyun);
      if (!e || e.g !== g || !t || typeof e.p !== 'number') { delete b[oyun]; return; }
      s = s.then(function () { return cagir('gonder', { tablo: t, puan: e.p }); }).then(function (r) {
        if (!r || !r.tamam) return false;
        var s2 = bekleyen(); if (s2[oyun] && s2[oyun].p === e.p) { delete s2[oyun]; bekleyenYaz(s2); }
        return true;
      });
    });
    bekleyenYaz(b);
    return s;
  }

  // ---------------------------------------------------------------
  // ARAYÜZ
  // ---------------------------------------------------------------
  function ciz() {
    var b = document.querySelectorAll('[data-siralama]'), i, satir = document.getElementById('siralamaSatir'), d = document.getElementById('siralamaBtn');
    for (i = 0; i < b.length; i++) b[i].hidden = !hazirMi(b[i].getAttribute('data-siralama'));
    if (satir) satir.hidden = !yapilandirildi() || !cevrimici();
    if (d) d.textContent = girisli ? 'Sıralama tabloları' : 'Google Play Games ile bağlan';
  }
  function durumYaz(r) { girisli = !!(r && r.girisli); ciz(); return girisli ? bosalt().then(function () { return true; }) : false; }
  function yenile() { if (!yapilandirildi()) { ciz(); return Promise.resolve(false); } return cagir('durum').then(durumYaz); }
  function giris() {
    if (!yapilandirildi() || mesgul) return Promise.resolve(false);
    mesgul = true;
    return cagir('giris').then(function (r) { mesgul = false; return durumYaz(r); });
  }
  // oyun verilmezse tüm tabloların listesi
  function goster(oyun) {
    if (!hazirMi(oyun) || mesgul) return Promise.resolve(false);
    mesgul = true;
    return cagir('goster', oyun ? { tablo: A.tablo(oyun) } : {}).then(function (r) { mesgul = false; if (!r || !r.tamam) return yenile().then(function () { return false; }); return true; });
  }

  function kur() {
    eklenti = A && A.uygulamaId() ? eklentiBul() : null;
    ciz();
    if (!yapilandirildi()) return;                        // web / kimlik yok: hiçbir dinleyici kurulmaz
    document.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('[data-siralama]') : null;
      if (b) { goster(b.getAttribute('data-siralama')); return; }
      if (e.target && e.target.closest && e.target.closest('#siralamaBtn')) { if (girisli) goster(''); else giris(); }
    });
    window.addEventListener('online', yenile);
    window.addEventListener('offline', ciz);
    document.addEventListener('visibilitychange', function () { if (!document.hidden && !mesgul) yenile(); });   // giriş başka ekranda tamamlanmış olabilir
    if (window.AppReset) window.AppReset.push(function () { sonGonderilen = {}; bekleyenYaz({}); });
    yenile();
  }

  window.Siralama = { gonder: gonder, goster: goster, giris: giris, hazirMi: hazirMi, yenile: yenile, _makulMu: makulMu, _gun: gun, _kur: kur };
  kur();
})();
