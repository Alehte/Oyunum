// surumUyari.js — "Yeni sürüm var" uyarısı (yalnız yerel Capacitor uygulaması; eklenti yok).
// Akış: açılış animasyonu (intro-bitti) + UMP/rıza akışı (riza-bitti) bittikten sonra, çevrimiçiyse
// https://alehte.github.io/Oyunum/surum.json (cache:'no-store', en çok 3 sn) okunur. Uzak versionCode, yüklü sürümden
// (window.AppSurum: tools/wwwHazirla.js build.gradle'dan www/index.html'e yazar) büyükse ana ekranda küçük, engellemeyen
// bir kart gösterilir. "Güncelle" Play sayfasını sistem tarayıcısında / Play'de açar (<a target=_blank>, gizlilik bağlantısıyla aynı yol);
// "Sonra" 24 saat susturur (localStorage). Her hatada (çevrimdışı, bozuk JSON, zaman aşımı) sessizce geçilir; zorunlu güncelleme yok.
// Oyun mantığına / ilerleme kayıtlarına / reklam akışına dokunmaz. Test: tools/surumTest.js
(function () {
  'use strict';

  var SURUM_URL = 'https://alehte.github.io/Oyunum/surum.json';
  var PLAY_URL = 'https://play.google.com/store/apps/details?id=com.alehte.allintogether';
  var SONRA_ANAHTAR = 'ait_surum_sonra';          // son "Sonra" zamanı (ms)
  var SONRA_MS = 24 * 60 * 60 * 1000;
  var ZAMAN_ASIMI_MS = 3000;
  var INTRO_BEKLEME_MS = 6000;
  var RIZA_BEKLEME_MS = 90000;                     // UMP formu kullanıcı etkileşimi ister; yine de sonsuza beklenmez

  function sayi(v) { var n = Number(v); return (typeof v === 'number' || typeof v === 'string') && isFinite(n) && n % 1 === 0 && n >= 0 ? n : null; }

  // "Sonra" etkin mi? (24 saat içinde bastıysa true). Saat geriye alınmışsa (gelecek zaman) etkin sayılmaz.
  function sonraAktif(depo, simdi) {
    try {
      var t = sayi(depo.getItem(SONRA_ANAHTAR));
      return t !== null && t <= simdi && simdi - t < SONRA_MS;
    } catch (e) { return false; }
  }
  function sonraYaz(depo, simdi) { try { depo.setItem(SONRA_ANAHTAR, String(simdi)); } catch (e) { /* depo yok */ } }

  // Uzak JSON metninden versionCode (geçersizse null)
  function uzakKod(metin) {
    try {
      var o = JSON.parse(metin);
      return o && typeof o === 'object' ? sayi(o.versionCode) : null;
    } catch (e) { return null; }
  }

  // fetchFn(url, ayar) -> Promise<Response>; zaman aşımı / hata / bozuk gövde: null döner (asla reddetmez)
  function uzakGetir(fetchFn, setT, clearT, AbortC) {
    return new Promise(function (coz) {
      var bitti = false, t = null, ac = null;
      function son(v) { if (bitti) return; bitti = true; try { clearT(t); } catch (e) { /* yok */ } coz(v); }
      try {
        t = setT(function () { try { if (ac) ac.abort(); } catch (e) { /* yok */ } son(null); }, ZAMAN_ASIMI_MS);
        var ayar = { cache: 'no-store' };
        if (AbortC) { ac = new AbortC(); ayar.signal = ac.signal; }
        Promise.resolve(fetchFn(SURUM_URL, ayar)).then(function (y) {
          if (!y || y.ok === false) return null;
          return y.text();
        }).then(function (m) { son(m == null ? null : uzakKod(m)); }, function () { son(null); });
      } catch (e) { son(null); }
    });
  }

  // Ana karar. ortam: { yerel, kurulu (sayı|null), cevrimici, depo, simdi, fetch, setTimeout, clearTimeout, AbortController }
  // Doner: Promise<{ goster: boolean, neden: string, uzak?: number }>
  function kontrolEt(o) {
    function hayir(n) { return Promise.resolve({ goster: false, neden: n }); }
    try {
      if (!o.yerel) return hayir('yerel-degil');
      if (sayi(o.kurulu) === null) return hayir('kurulu-bilinmiyor');
      if (!o.cevrimici) return hayir('cevrimdisi');
      if (sonraAktif(o.depo, o.simdi())) return hayir('sonra');
      return uzakGetir(o.fetch, o.setTimeout, o.clearTimeout, o.AbortController).then(function (uzak) {
        if (uzak === null) return { goster: false, neden: 'uzak-yok' };
        return uzak > o.kurulu ? { goster: true, neden: 'yeni', uzak: uzak } : { goster: false, neden: 'guncel', uzak: uzak };
      });
    } catch (e) { return hayir('hata'); }
  }

  var API = {
    SURUM_URL: SURUM_URL, PLAY_URL: PLAY_URL, SONRA_ANAHTAR: SONRA_ANAHTAR, SONRA_MS: SONRA_MS, ZAMAN_ASIMI_MS: ZAMAN_ASIMI_MS,
    sonraAktif: sonraAktif, sonraYaz: sonraYaz, uzakKod: uzakKod, kontrolEt: kontrolEt
  };
  if (typeof window !== 'undefined') window.AppSurumUyari = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ---- tarayıcı bağlantısı (testte window / document yoksa çalışmaz) ----
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  var w = window;

  function yerelMi() {
    try { return !!(w.Capacitor && typeof w.Capacitor.isNativePlatform === 'function' && w.Capacitor.isNativePlatform()); }
    catch (e) { return false; }
  }
  function kuruluKod() { try { return w.AppSurum ? sayi(w.AppSurum.versionCode) : null; } catch (e) { return null; } }

  // Bir olayı (ya da zaten olduysa hemen) bekler; en çok ms sonra devam eder
  function bekle(hazirMi, olay, ms) {
    return new Promise(function (coz) {
      var t = null;
      function bit() { clearTimeout(t); try { w.removeEventListener(olay, bit); } catch (e) { /* yok */ } coz(); }
      try {
        if (hazirMi()) { coz(); return; }
        w.addEventListener(olay, bit);
        t = setTimeout(bit, ms);
      } catch (e) { coz(); }
    });
  }

  function kartiGoster() {
    var kart = document.getElementById('surumKart');
    if (!kart) return;
    var sonra = document.getElementById('surumSonra');
    var guncelle = document.getElementById('surumGuncelle');
    if (guncelle) guncelle.setAttribute('href', PLAY_URL);
    if (sonra) sonra.addEventListener('click', function () {
      var depo = null; try { depo = w.localStorage; } catch (e) { /* yok */ }
      if (depo) sonraYaz(depo, Date.now());
      kart.hidden = true;
    });
    kart.hidden = false;
  }

  function baslat() {
    if (!yerelMi()) return;   // web / tarayıcı: hiçbir şey yapılmaz
    bekle(function () { return !w.AppIntro || w.AppIntro.bitti !== false; }, 'intro-bitti', INTRO_BEKLEME_MS)
      .then(function () { return bekle(function () { return w.AppRizaBitti === true; }, 'riza-bitti', RIZA_BEKLEME_MS); })
      .then(function () {
        var depo = null; try { depo = w.localStorage; } catch (e) { /* yok */ }
        return kontrolEt({
          yerel: true, kurulu: kuruluKod(), cevrimici: w.navigator ? w.navigator.onLine !== false : true,
          depo: depo || { getItem: function () { return null; }, setItem: function () {} },
          simdi: function () { return Date.now(); },
          fetch: function (u, a) { return w.fetch(u, a); }, setTimeout: function (f, ms) { return w.setTimeout(f, ms); },
          clearTimeout: function (t) { w.clearTimeout(t); }, AbortController: w.AbortController
        });
      })
      .then(function (s) { if (s && s.goster) kartiGoster(); })
      .then(null, function () { /* sessizce geç */ });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', baslat);
  else baslat();
})();
