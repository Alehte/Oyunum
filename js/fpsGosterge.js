// fpsGosterge.js — kucuk kare (FPS) gostergesi: ekranin sol ust kosesinde.
// Iki acilis yolu:
//   1) GIZLI DOKUNUS (her yerde, yerel uygulama dahil): Ayarlar'daki surum yazisina (.sheet-surum) 7 kez hizli dokunmak
//      gostergeyi acar / kapatir. Kapali baslar; durum kaydedilmez (localStorage / kayit yok), oturum icinde kalir.
//   2) GELISTIRME: yalniz yerel adreste (js/reklam.js yerelAdres ile ayni kural: file://, localhost, 127.0.0.1, [::1],
//      ozel ag IP'leri 10.x / 192.168.x / 172.16-31.x) VE adreste ?fps=1 varken acik baslar. Yerel uygulamada (Capacitor)
//      ?fps=1 etkisizdir (diger test kancalari gibi).
// Gosterilen (saniyede 4 kez yazilir; kare basina bellek ayirmaz, DOM'a yalniz guncellemede dokunur):
//   FPS <anlik>   son ~0,5 sn'deki kare hizi
//   ort <n>       son ~3 sn'nin ortalama kare hizi
//   p95 <ms>      son ~3 sn'deki kare surelerinin %95'lik dilimi
//   >50 <n>       acildigindan beri 50 ms'den uzun kare (1 sn ustu bosluklar - arka plan - sayilmaz)
//   hafif ac|kapa "Efektleri azalt" (js/kalite.js) durumu
// Kapaliyken ve sayfa gizliyken rAF yok. Oyun kodu buna bagli degildir; hile / kayit degisikligi yok, yalniz olcum.
(function () {
  'use strict';

  // js/reklam.js yerelAdres ile ayni kural (kopya; reklam.js bunu disari acmiyor, hedef2048.js de ayni kopyayi tasir)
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

  var GUNCELLE_MS = 250, ANLIK_MS = 500, UZUN_MS = 50, BOSLUK_MS = 1000;
  var HALKA = 256;                                   // ~3-4 sn kare suresi (60 Hz'de 180 kare yeter)
  var PENCERE_MS = 3000;
  var DOKUNUS = 7, DOKUNUS_ARA_MS = 700;             // 7 dokunus, aralari en cok 700 ms

  var halka = new Float32Array(HALKA), sirali = new Float32Array(HALKA);
  var bas = 0, adet = 0;                             // halka: en eski bas, adet kadar kayit
  var el = null, acik = false, raf = 0, son = 0, sonYaz = 0, uzunSayac = 0;
  var dokunSay = 0, dokunSon = 0;

  function kur() {
    if (el) return;
    el = document.createElement('div');
    el.className = 'fps-gosterge';
    el.setAttribute('aria-hidden', 'true');
    el.textContent = 'FPS --';
  }

  function hafifMi() {
    try { if (window.Kalite && typeof window.Kalite.hafif === 'function') return !!window.Kalite.hafif(); } catch (e) { /* yok */ }
    return !!(document.documentElement && document.documentElement.getAttribute && document.documentElement.getAttribute('data-hafif') === '1');
  }

  function yaz() {
    // son PENCERE_MS icindeki kareler (halkanin sonundan geriye): toplam, sayi; anlik pencere ayri
    var i, d, top = 0, n = 0, anlikTop = 0, anlikN = 0;
    for (i = adet - 1; i >= 0; i--) {
      d = halka[(bas + i) % HALKA];
      if (top + d > PENCERE_MS && n > 0) break;
      sirali[n] = d; top += d; n++;
      if (anlikTop < ANLIK_MS) { anlikTop += d; anlikN++; }
    }
    var p95 = 0;
    if (n) {
      var alt = sirali.subarray(0, n);               // ayni tamponun gorunumu (kopya yok); yalniz guncellemede
      alt.sort();
      p95 = alt[Math.min(n - 1, Math.floor(n * 0.95))];
    }
    var anlik = anlikTop ? anlikN * 1000 / anlikTop : 0, ort = top ? n * 1000 / top : 0;
    el.textContent = 'FPS ' + Math.round(anlik) + '  ort ' + Math.round(ort) + '  p95 ' + p95.toFixed(1) + ' ms\n>50: ' + uzunSayac +
      '  hafif ' + (hafifMi() ? 'açık' : 'kapalı');
    el.classList.toggle('kotu', ort < 45 || p95 > 34);
  }

  function adim(t) {
    raf = 0;
    if (!acik || document.hidden) return;
    if (son) {
      var d = t - son;
      if (d > 0 && d < BOSLUK_MS) {                  // arka plandan donus / sekme gizliyken olusan bosluk sayilmaz
        if (adet < HALKA) { halka[(bas + adet) % HALKA] = d; adet++; }
        else { halka[bas] = d; bas = (bas + 1) % HALKA; }
        if (d > UZUN_MS) uzunSayac++;
      }
    }
    son = t;
    if (t - sonYaz >= GUNCELLE_MS) { sonYaz = t; yaz(); }
    raf = requestAnimationFrame(adim);
  }

  function baslat() {
    if (raf || !acik || document.hidden) return;
    son = 0;
    raf = requestAnimationFrame(adim);
  }
  function durdur() {
    if (raf) { cancelAnimationFrame(raf); raf = 0; }
    son = 0;
  }

  function ac() {
    if (acik) return;
    kur();
    acik = true; bas = 0; adet = 0; uzunSayac = 0; sonYaz = 0;
    el.textContent = 'FPS --';
    if (!el.parentNode && document.body) document.body.appendChild(el);
    baslat();
  }
  function kapat() {
    if (!acik) return;
    acik = false;
    durdur();
    if (el && el.parentNode) el.parentNode.removeChild(el);
  }

  // Gizli dokunus: belge duzeyinde tek dinleyici (Ayarlar paneli sonradan kurulsa da calisir)
  function tikla(e) {
    var h = e && e.target;
    if (!h || !h.closest || !h.closest('.sheet-surum')) return;
    var simdi = (window.performance && window.performance.now) ? window.performance.now() : Date.now();
    dokunSay = (dokunSon && simdi - dokunSon <= DOKUNUS_ARA_MS) ? dokunSay + 1 : 1;
    dokunSon = simdi;
    if (dokunSay >= DOKUNUS) { dokunSay = 0; dokunSon = 0; if (acik) kapat(); else ac(); }
  }
  document.addEventListener('click', tikla, { passive: true });
  document.addEventListener('visibilitychange', function () { if (document.hidden) durdur(); else baslat(); });

  window.FpsGosterge = { ac: ac, kapat: kapat, acikMi: function () { return acik; } };

  // Gelistirme yolu: yerel adreste ?fps=1 acik baslar
  if (!yerelAdres()) return;
  var s = (window.location && typeof window.location.search === 'string') ? window.location.search : '';
  if (!/[?&]fps=1(?:&|$)/.test(s)) return;
  if (document.body) ac(); else document.addEventListener('DOMContentLoaded', ac);
})();
