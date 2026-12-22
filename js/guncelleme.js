// guncelleme.js — Play içi ESNEK güncelleme (yalnız Android uygulaması; @capawesome/capacitor-app-update 9.0.0, Google Play Core).
// Akış: açılış (intro-bitti) ve rıza (riza-bitti) bitince, ana ekrandayken Play'e sorulur. Güncelleme varsa Google'ın kendi esnek
// güncelleme penceresi açılır; kabul edilirse arkada iner, oyun sürer. İndirme bitince ana ekranda "Yeniden başlat" düğmesi çıkar.
// Reddedilirse aynı oturumda yeniden sorulmaz. İnmiş ama kurulmamış güncelleme (uygulama kapandıysa) sonraki açılışta doğrudan düğmeyi getirir.
// Web'de, Play dışı kurulumda, çevrimdışıyken ve her hatada sessizce hiçbir şey olmaz. Kayda ve reklam akışına dokunmaz.
// Test: tools/guncellemeTest.js; Play'de deneme: docs/ANDROID-DERLEME.md
(function () {
  'use strict';
  var VAR = 2, SURUYOR = 3, INDI = 11, KABUL = 0;      // eklentinin AppUpdateAvailability / FlexibleUpdateInstallStatus / AppUpdateResultCode değerleri
  var INTRO_BEKLEME_MS = 6000, RIZA_BEKLEME_MS = 90000;

  // o: { eklenti, hazir(), kart(goster), soruldu(), sorulduYaz() }. Döner: Promise<neden> (test / gözlem). Asla reddetmez.
  function kur(o) {
    var E = o.eklenti, dinleniyor = false, indi = false;
    function bitti() { if (!indi) { indi = true; o.kart(true); } }
    function dinle() {
      if (dinleniyor) return Promise.resolve();
      dinleniyor = true;
      return Promise.resolve(E.addListener('onFlexibleUpdateStateChange', function (s) { if (s && s.installStatus === INDI) bitti(); }));
    }
    function yokla() {
      return Promise.resolve().then(function () { return E.getAppUpdateInfo(); }).then(function (b) {
        if (!b) return 'bilgi-yok';
        if (b.installStatus === INDI) { bitti(); return 'inmis'; }
        if (b.updateAvailability === SURUYOR) return dinle().then(function () { return 'iniyor'; });
        if (b.updateAvailability !== VAR || !b.flexibleUpdateAllowed) return 'guncel';
        if (o.soruldu()) return 'soruldu';
        o.sorulduYaz();                                 // pencere açılmadan yazılır: çökme / geri tuşu ikinci kez sordurmaz
        return dinle().then(function () { return E.startFlexibleUpdate(); }).then(function (r) { return r && r.code === KABUL ? 'kabul' : 'red'; });
      }).then(null, function () { return 'hata'; });
    }
    return {
      ac: function () { return Promise.resolve(o.hazir()).then(yokla).then(null, function () { return 'hata'; }); },
      // uygulama öne gelince: indirme arkada bitmiş olabilir (olay kaçar); yalnız bakılır, yeni pencere açılmaz
      onde: function () {
        if (indi || !dinleniyor) return Promise.resolve('gerek-yok');
        return Promise.resolve().then(function () { return E.getAppUpdateInfo(); }).then(function (b) { if (b && b.installStatus === INDI) bitti(); return 'bakildi'; }, function () { return 'hata'; });
      },
      yenidenBaslat: function () {
        return Promise.resolve().then(function () { return E.completeFlexibleUpdate(); }).then(function () { return true; }, function () { indi = false; o.kart(false); return false; });
      }
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = { kur: kur };
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  var w = window;

  function eklentiBul() {
    try { var C = w.Capacitor; return C && C.isNativePlatform && C.isNativePlatform() && C.getPlatform() === 'android' && C.Plugins && C.Plugins.AppUpdate || null; }
    catch (e) { return null; }
  }
  // koşul sağlanana kadar olayı bekler (ms verilirse en çok o kadar)
  function bekle(kosul, olay, ms) {
    return new Promise(function (coz) {
      var t = null;
      function bak() { if (kosul()) son(); }
      function son() { clearTimeout(t); w.removeEventListener(olay, bak); coz(); }
      if (kosul()) { coz(); return; }
      w.addEventListener(olay, bak);
      if (ms) t = setTimeout(son, ms);
    });
  }

  function baslat() {
    var E = eklentiBul();
    if (!E) return;
    var soruldu = false, G = kur({
      eklenti: E,
      soruldu: function () { try { return soruldu || w.sessionStorage.getItem('guncellemeSoruldu') === '1'; } catch (e) { return soruldu; } },
      sorulduYaz: function () { soruldu = true; try { w.sessionStorage.setItem('guncellemeSoruldu', '1'); } catch (e) { /* bellek yeter */ } },
      kart: function (goster) { var k = document.getElementById('guncellemeKart'); if (k) k.hidden = !goster; },
      hazir: function () {
        return bekle(function () { return !w.AppIntro || w.AppIntro.bitti !== false; }, 'intro-bitti', INTRO_BEKLEME_MS)
          .then(function () { return bekle(function () { return w.AppRizaBitti === true; }, 'riza-bitti', RIZA_BEKLEME_MS); })
          .then(function () { return bekle(function () { return !w.AppEkran || w.AppEkran.aktif() === 'home'; }, 'appekran'); });   // oyunun ortasında sorulmaz
      }
    });
    var d = document.getElementById('guncellemeBaslat');
    if (d) d.addEventListener('click', function () { d.disabled = true; G.yenidenBaslat().then(function () { d.disabled = false; }); });
    document.addEventListener('visibilitychange', function () { if (!document.hidden) G.onde(); });
    G.ac();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', baslat); else baslat();
})();
