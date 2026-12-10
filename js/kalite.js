// kalite.js — "Efektleri azalt" (hafif mod): TEK merkezi bayrak, html[data-hafif="1"].
// YALNIZ cizim / DOM maliyetini ayarlar; oyun kurallari, skor, uretim, rastgelelik sirasi ve kayitlar degismez. Efekt kodu
// parcacik sayisini kisarken Math.random cagri sayisini KORUR (yalniz dugum uretmez).
//
// Bayrak aciksa (style.css "HAFIF MOD" bolumu + oyun kodlari):
//   backdrop-filter / blur, agir filter ve golge animasyonlari, sonsuz dekor animasyonlari, yagmur / suzulme / parcacik
//   efektleri ve ekran sallama kapanir; duz yari saydam arka planlar kullanilir. Parcacik %30, canvas DPR tavani 1.
//   Eski "Animasyonlari azalt" sinifi (.phone.reduced-motion) da bu bayraktan turer (js/core.js abone olur): ayri ayar yok.
//
// Bayragin kaynagi (oncelik sirasiyla):
//   1) elle  : Ayarlar > "Efektleri azalt" (Kalite.ayarla). Kayit: localStorage 'ait_efekt' = { v:1, elle:true|false|null, oto:bool }
//              (ilerleme / market kaydina girmez; bozuk deger yok sayilir).
//   2) oto   : sessiz otomatik koruma (asagida) bir kez actiysa kalici (oto:true).
//   3) sistem: prefers-reduced-motion acik -> bastan acik.
// Kullanici dugmeyi kendisi KAPATIRSA (elle:false) otomatik koruma o oturumda devreye girmez; sonraki oturumda yeniden olcer
// ve gerekirse acar (elle:null, oto:true).
//
// Eski kayit gecisi (yeni anahtar yokken bir kez; eski anahtarlar SILINMEZ, yalniz okunur):
//   ait_kalite.secim 'dusuk' / 'orta' (elle)          -> elle:true
//   ait_kalite.secim 'oto' ve oto 'dusuk' / 'orta'     -> oto:true (eski otomatik sistem bu cihazda dusurmustu)
//   ait_settings.reducedMotion true (elle secilmis)    -> elle:true
//   ait_sallama (ayri "Ekran sallama" ayari) kalkti: sallama artik yalniz bayrakla kapanir.
//
// SESSIZ OTOMATIK KORUMA: kare suresi requestAnimationFrame ile olculur, yalniz oyuncu etkinken (dokunma / tus, Kalite.olc()
// cagrisi, Suzul dongusunun Kalite.nabiz()'i); 4 sn etkinlik yoksa olcum durur (pil). Sayfa gizliyken, reklam acikken
// (Reklam.acikMi) ve ekran / panel gecisinden sonraki KORU.gecis ms olculmez; 250 ms'den uzun kopukluk (arka plan, GC) seriyi
// sifirlar. 1 sn'lik dilimlerde karelerin en az %75'i 24 ms'yi asiyorsa (ya da dilimde 8'den az kare varsa) dilim "yavas";
// 5 ardisik yavas dilim -> bayrak acilir, kaydedilir, olcum biter. Arayuzde gosterilmez, bildirim yok. Oturum icinde geri
// kapanmaz (salinim yok). Kare basina bellek ayrilmaz (yalniz sayilar).
// Otomasyon altinda (navigator.webdriver / HeadlessChrome) olcum yapilmaz: testler belirlenimci.
//
// Gelistirme (YALNIZ yerel adreste; js/reklam.js yerelAdres kurali): ?kalite=dusuk|yuksek bayragi bu oturum icin zorlar
// (dusuk: acik, yuksek: kapali; kaydedilmez); ?kaliteOlc=1 otomasyon altinda da olcumu acar. Yayindaki adreste ikisi de etkisiz.
//
// API: Kalite.hafif(), Kalite.ayarla(bool), Kalite.elle() (true|false|null), Kalite.seviye() ('yuksek' | 'dusuk': hafif
//      bayraginin efekt.js tablolari icin adi), Kalite.parcacikSayisi(taban), Kalite.parcacikTut(i, taban),
//      Kalite.efektAcikMi('titreme'|'konfeti'|'blur'), Kalite.dprTavan(), Kalite.dpr(), Kalite.abone(fn(seviye, onceki)) -> birak(),
//      Kalite.olc() (oyun / ekran basladi: olcumu ac), Kalite.nabiz() (oyun dongusu: olcum canli), Kalite.bekle(ms) (gecis: olcme).
//      Degisimde window 'kalitedegisti' olayi da yayilir (detail: { hafif, seviye, onceki }).
(function () {
  'use strict';

  var ANAHTAR = 'ait_efekt';
  // Otomatik koruma esikleri (ms / oran)
  var KORU = { esik: 24, pay: 0.75, enAzKare: 8, dilim: 1000, ardisik: 5, kopuk: 250, isinma: 500, gecis: 700, bos: 4000 };
  var DPR = { normal: 2, hafif: 1 };
  var PARCACIK_HAFIF = 0.3;

  // js/reklam.js yerelAdres ile ayni kural (kopya; js/fpsGosterge.js ve hedef2048.js de ayni kopyayi tasir)
  // Capacitor yerel uygulamasi (https://localhost kokeni) yerel adres sayilmaz: ilk satir js/reklam.js yerelMi kurali.
  function yerelAdres() {
    try { if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) return false; }
    catch (e) { /* denetlenemedi: reklam.js yerelMi gibi yerel uygulama sayilmaz */ }
    var l = window.location || {};
    if (l.protocol === 'file:') return true;
    var h = String(l.hostname || '').toLowerCase();
    if (/^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(h)) return true;
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (!m) return false;
    var a = Number(m[1]), b = Number(m[2]);
    if (Number(m[3]) > 255 || Number(m[4]) > 255) return false;
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  }
  function otomasyon() {
    var n = window.navigator || {};
    return !!n.webdriver || /HeadlessChrome/.test(String(n.userAgent || ''));
  }
  var sistemSorgu = null;
  try { sistemSorgu = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null; } catch (e) { sistemSorgu = null; }
  function sistemAzalt() { return !!(sistemSorgu && sistemSorgu.matches); }
  function simdi() { return window.performance && window.performance.now ? window.performance.now() : Date.now(); }

  // ---- kayit ----
  function jsonOku(ad) {
    try { return JSON.parse(window.localStorage.getItem(ad)); } catch (e) { return null; }
  }
  function gocEt() {
    var o = { elle: null, oto: false }, k = jsonOku('ait_kalite'), a = jsonOku('ait_settings');
    if (k && typeof k === 'object') {
      if (k.secim === 'dusuk' || k.secim === 'orta') o.elle = true;
      else if (k.secim === 'oto' && (k.oto === 'dusuk' || k.oto === 'orta')) o.oto = true;
    }
    if (a && typeof a === 'object' && a.reducedMotion === true && a.rmElle !== false) o.elle = true;
    return o;
  }
  function oku() {
    var k = jsonOku(ANAHTAR);
    if (k && typeof k === 'object' && k.v === 1) return { elle: k.elle === true || k.elle === false ? k.elle : null, oto: k.oto === true, yeni: false };
    var g = gocEt(); g.yeni = true;
    return g;
  }
  function yaz() {
    try { window.localStorage.setItem(ANAHTAR, JSON.stringify({ v: 1, elle: kayit.elle, oto: kayit.oto })); }
    catch (e) { /* depo yok: oturum boyu bellekte */ }
  }

  // ---- durum ----
  var kayit = oku();
  if (kayit.yeni) yaz();                                         // gecis bir kez: sonraki acilista yeni anahtar okunur
  var zorla = null, olcZorla = false;
  if (yerelAdres()) {
    var arama = (window.location && typeof window.location.search === 'string') ? window.location.search : '';
    var mz = /[?&]kalite=(yuksek|dusuk)(?:&|$)/.exec(arama);
    if (mz) zorla = mz[1] === 'dusuk';
    olcZorla = /[?&]kaliteOlc=1(?:&|$)/.test(arama);
  }
  var OTOMASYON = otomasyon();
  var otoKapali = false;                                         // kullanici bu oturumda kendisi kapatti: otomatik koruma yok
  var etkin = null, aboneler = [];

  function hesapla() {
    if (zorla !== null) return zorla;
    if (kayit.elle !== null) return kayit.elle;
    return kayit.oto || sistemAzalt();
  }
  function seviyeAdi(h) { return h ? 'dusuk' : 'yuksek'; }
  function uygula() {
    var yeni = hesapla(), onceki = etkin;
    if (yeni === etkin) return;
    etkin = yeni;
    var kok = document.documentElement;
    if (kok) { if (etkin) kok.setAttribute('data-hafif', '1'); else kok.removeAttribute('data-hafif'); }
    dinleGuncelle();
    if (onceki === null) return;                                 // ilk uygulama: bildirim yok
    for (var i = 0; i < aboneler.length; i++) {
      try { aboneler[i](seviyeAdi(etkin), seviyeAdi(onceki)); } catch (e) { if (window.console) console.error(e); }
    }
    try { window.dispatchEvent(new CustomEvent('kalitedegisti', { detail: { hafif: etkin, seviye: seviyeAdi(etkin), onceki: seviyeAdi(onceki) } })); }
    catch (e) { /* eski tarayici */ }
  }

  // ---- sessiz otomatik koruma ----
  var olcAcik = false, raf = 0, sonT = 0, dilimBas = 0, dilimN = 0, dilimYavas = 0, seri = 0;
  var sonEtkinlik = 0, bekleT = 0, nabizVar = false, dinliyor = false;
  function izinVar() { return zorla === null && (!OTOMASYON || olcZorla) && !!window.requestAnimationFrame; }
  function olcGerekli() { return izinVar() && etkin === false && !otoKapali; }
  function reklamAcik() { var R = window.Reklam; return !!(R && typeof R.acikMi === 'function' && R.acikMi()); }
  function dilimSifirla(bas) { dilimBas = bas; dilimN = 0; dilimYavas = 0; }
  function olcBasla() {
    if (olcAcik || !olcGerekli() || document.hidden) return false;
    olcAcik = true; sonT = 0; seri = 0;
    dilimSifirla(simdi() + KORU.isinma);                         // ilk anlar (sayfa / oyun kurulumu) sayilmaz
    raf = window.requestAnimationFrame(kare);
    return true;
  }
  function olcDur() {
    olcAcik = false; seri = 0; nabizVar = false;
    if (raf && window.cancelAnimationFrame) window.cancelAnimationFrame(raf);
    raf = 0;
  }
  function kare(t) {
    raf = 0;
    if (!olcAcik) return;
    if (nabizVar) { nabizVar = false; sonEtkinlik = t; }
    if (t - sonEtkinlik > KORU.bos) { olcDur(); return; }        // oyuncu bosta: olcum durur
    var dt = sonT ? t - sonT : 0;
    sonT = t;
    if (document.hidden || t < bekleT || dt > KORU.kopuk || reklamAcik()) {
      seri = 0; dilimSifirla(t);                                 // gecis / reklam / kopukluk: seri bastan
    } else if (dt > 0 && t >= dilimBas) {
      dilimN++;
      if (dt > KORU.esik) dilimYavas++;
      if (t - dilimBas >= KORU.dilim) {
        seri = (dilimN < KORU.enAzKare || dilimYavas >= dilimN * KORU.pay) ? seri + 1 : 0;
        dilimSifirla(t);
        if (seri >= KORU.ardisik) { otoAc(); return; }
      }
    }
    raf = window.requestAnimationFrame(kare);
  }
  function otoAc() {
    olcDur();
    kayit.oto = true; kayit.elle = null;                         // kalici; oturum icinde geri kapanmaz
    yaz(); uygula();
  }
  function etkinlik() {
    sonEtkinlik = simdi();
    if (!olcAcik) olcBasla();
  }
  function gorunurluk() {
    if (document.hidden) { olcDur(); return; }
    bekleT = simdi() + KORU.gecis;
  }
  function gecis() { bekleT = simdi() + KORU.gecis; }
  var DINLE = { capture: true, passive: true };
  function dinleGuncelle() {
    var gerek = olcGerekli();
    if (gerek && !dinliyor && document.addEventListener) {
      dinliyor = true;
      document.addEventListener('pointerdown', etkinlik, DINLE);
      document.addEventListener('pointermove', etkinlik, DINLE);
      document.addEventListener('keydown', etkinlik, DINLE);
      document.addEventListener('visibilitychange', gorunurluk);
      window.addEventListener('appekran', gecis);
    } else if (!gerek && dinliyor) {
      dinliyor = false;
      document.removeEventListener('pointerdown', etkinlik, DINLE);
      document.removeEventListener('pointermove', etkinlik, DINLE);
      document.removeEventListener('keydown', etkinlik, DINLE);
      document.removeEventListener('visibilitychange', gorunurluk);
      window.removeEventListener('appekran', gecis);
    }
    if (!gerek) olcDur();
  }

  if (sistemSorgu) {
    var sistemDegisti = function () { uygula(); };
    if (sistemSorgu.addEventListener) sistemSorgu.addEventListener('change', sistemDegisti);
    else if (sistemSorgu.addListener) sistemSorgu.addListener(sistemDegisti);
  }

  var Kalite = {
    hafif: function () { return etkin; },
    elle: function () { return kayit.elle; },
    // Ayarlar > "Efektleri azalt". Kapatmak: bu oturumda otomatik koruma yok, onceki otomatik karar silinir.
    ayarla: function (acik) {
      acik = !!acik;
      zorla = null;
      kayit.elle = acik;
      if (!acik) { kayit.oto = false; otoKapali = true; }
      yaz(); uygula(); dinleGuncelle();
      return etkin;
    },
    seviye: function () { return seviyeAdi(etkin); },
    // taban adet -> uretilecek adet (taban > 0 ise en az 1). Cagiran rastgele sayilari yine taban kadar cekmeli.
    parcacikSayisi: function (taban) {
      taban = Number(taban) || 0;
      if (taban <= 0) return 0;
      return etkin ? Math.max(1, Math.round(taban * PARCACIK_HAFIF)) : taban;
    },
    // taban adetlik dongunun i. ogesi uretilsin mi? (parcacikSayisi kadar oge, aralikta esit dagilir). Dongu rastgele
    // sayilari bundan ONCE ceker: Math.random cagri sirasi bayraktan bagimsiz kalir.
    parcacikTut: function (i, taban) {
      var m = Kalite.parcacikSayisi(taban);
      if (m >= taban) return true;
      return Math.floor((i + 1) * m / taban) > Math.floor(i * m / taban);
    },
    efektAcikMi: function (ad) { return ad === 'konfeti' ? true : !etkin; },
    dprTavan: function () { return etkin ? DPR.hafif : DPR.normal; },
    dpr: function () { return Math.min(window.devicePixelRatio || 1, etkin ? DPR.hafif : DPR.normal); },
    abone: function (fn) {
      if (typeof fn !== 'function') return function () {};
      aboneler.push(fn);
      return function () { var i = aboneler.indexOf(fn); if (i >= 0) aboneler.splice(i, 1); };
    },
    // oyun / ekran basladi: olcumu acar (gerekmiyorsa false)
    olc: function () {
      if (!olcGerekli()) return false;
      sonEtkinlik = simdi();
      if (!olcAcik) olcBasla();
      return olcAcik;
    },
    // oyun dongusu kare basina (Suzul kosusu): ucuz, bellek ayirmaz
    nabiz: function () {
      if (olcAcik) { nabizVar = true; return; }
      if (dinliyor && olcGerekli()) { sonEtkinlik = simdi(); olcBasla(); }
    },
    // ekran / panel gecisi: bu sure olculmez
    bekle: function (ms) { var b = simdi() + (ms > 0 ? ms : KORU.gecis); if (b > bekleT) bekleT = b; },
    _KORU: KORU,
    _durum: function () {
      return { hafif: etkin, elle: kayit.elle, oto: kayit.oto, otoKapali: otoKapali, olcAcik: olcAcik, seri: seri,
               dilimN: dilimN, dilimYavas: dilimYavas, dinliyor: dinliyor };
    }
  };
  window.Kalite = Kalite;
  uygula();
  dinleGuncelle();
})();
