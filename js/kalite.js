// kalite.js — grafik kalitesi katmani: 'yuksek' | 'orta' | 'dusuk' (docs/PERFORMANS.md).
// YALNIZ cizim/DOM maliyetini ayarlar; oyun kurallari, skor, uretim, rastgelelik sirasi ve kayitlar hicbir seviyede
// degismez. Efekt kodu parcacik sayisini kisarken Math.random cagri sayisini KORUR (yalniz dugum uretmez).
//
// Seviye ne degistirir (CSS: html[data-kalite="..."], style.css "KALITE KATMANI" bolumu):
//   yuksek : mevcut gorunum (birebir). Canvas DPR tavani 2.
//   orta   : backdrop-filter / filter: blur kapali, buyuk parlama golgeleri sade, parcacik %60, canvas DPR tavani 1,5.
//   dusuk  : ortadakilere ek olarak sonsuz arka plan animasyonlari durur, gecisler kisalir, parcacik %30,
//            titreme (sarsma) yerine tek kare parlama, canvas DPR tavani 1.
//
// Secim: Ayarlar > Grafik kalitesi (Otomatik / Yuksek / Orta / Dusuk). Kayit AYRI anahtarda: localStorage 'ait_kalite'
// = { v:1, secim:'oto'|'yuksek'|'orta'|'dusuk', oto:'yuksek'|'orta'|'dusuk'|null, m?:sayi, oneri?:'evet'|'hayir' } (ait_progress /
// market kaydina girmez; bozuk ya da eksik deger yok sayilir, varsayilan 'oto'). m: acilis mikro olcumunun skoru (ms; yapildi
// isareti), oneri: "Grafik kalitesini dusur" onerisine verilen cevap (bir daha sorulmaz). Ikisi de yalniz varsa yazilir: eski
// kayit ({v:1, secim, oto}) aynen okunur, eski surum yeni kaydin fazla alanlarini yok sayar.
// Otomatik (docs/PERFORMANS.md bolum 2):
//   1) Taban: ipuclari (navigator.deviceMemory <= 1 -> dusuk, <= 2 -> orta; hardwareConcurrency <= 2 -> orta; prefers-reduced-motion -> orta).
//   2) Acilis mikro olcumu (yalniz m yokken: ilk acilis, eski surum kaydi, elle secimden Otomatik'e donus; ~1 sn sonra, ayarlardan
//      donuste panel gecisinden sonra): 6 kisa dilim (sabit CPU dongusu + 120x120 ekran disi canvas cizimi, dilimler arasi 40 ms;
//      ilki isinma), ortanca dilim suresi skor; esigi net asan dilimde hemen karar. Muhafazakar: skor tek basina en cok "orta",
//      "dusuk" yalniz cok uc skorda ya da uc skor + zayif ipucunda (MIKRO). Sonuc tek seferlik taze karardir (eski oto ile
//      birlestirilmez). Elle -> Otomatik donusunde olcum bitene kadar onceki seviye korunur.
//   3) Oyun ici izleme: girdi (dokunma / tus) ya da Kalite.olc() ile baslar, 4 sn girdi yoksa / sayfa gizlenince durur. Kare basina
//      IS SURESI: rAF zaman damgasindan kare sonrasi gorevin (MessageChannel) basina kadar (betik + stil + yerlesim + boyama;
//      kare suresi degil: 30 Hz'e kilitli cihazda aralik 33 ms ama is kucuk). Kayan 5 sn pencere (halka tampon), her 1 sn: is
//      ortancasi > isEsik ya da uzun gorev (> 50 ms) payi > uzunPay ya da kare araligi ortancasi bu gorunurlukte olculen taban aralik
//      x aralikOran'i asiyorsa (60 Hz yapabildigini gosteren cihazda GPU / raster darbogazi) pencere "yavas"; is ortancasi > isAgir
//      "agir". 6 ardisik yavas (birbirinden ayrik iki pencere: tek bir sicrama iki pencereyi birden dolduramaz) ya da 3 ardisik agir
//      degerlendirme -> bir seviye dusur. 5 sn'de 20 kareden az ama is / uzun gorev yuksekse "agir". Oturum basinin ve her dususun
//      ilk anlari sayilmaz (atla / bekle); <= 3 sn girdi duraklamasi pencereyi sifirlamaz; Suzul kosusu Kalite.nabiz() ile izlemeyi
//      canli tutar. Yalniz kare araligiyla dusus kayda yazilmaz (sayfa omru). Otomatik YUKSELTME YOK; kullanici ayarlardan elle
//      yukseltir ya da elle secimden "Otomatik"e donunce cihaz yeniden olculur. Izleme kalici kapaninca (en dusuk, elle Dusuk, oneriye
//      Hayir) belge dinleyicileri ve PerformanceObserver birakilir.
//   4) Elle Yuksek / Orta secilmisken surekli yavaslik -> tek seferlik oneri (#kaliteOneri: "Oyun akici degil mi? Grafik kalitesini
//      dusur" Evet / Hayir), oyunu bolmemek icin ana ekranda (ayarlar kapali); acikken ekran degisir ya da ayarlar acilirsa cevapsiz
//      gizlenir, ana ekrana donunce yeniden gosterilir. Evet: Otomatik'e gecer, bir alt seviyeden baslar. Cevap
//      kalicidir, bir daha sorulmaz. Otomatik secimde oneri yok (sistem kendisi dusurur; en dusukte dusurulecek seviye yok).
// Otomasyon altinda (navigator.webdriver ya da HeadlessChrome) mikro olcum ve izleme yapilmaz: testler belirlenimci.
//
// Gelistirme (YALNIZ yerel adreste; js/reklam.js yerelAdres kurali): ?kalite=dusuk|orta|yuksek seviyeyi bu oturum icin
// zorlar (kaydedilmez); ?kaliteOlc=1 otomasyon altinda da mikro olcumu ve izlemeyi calistirir. Yayindaki adreste ikisi de etkisiz.
//
// API: Kalite.seviye(), Kalite.secim(), Kalite.sec('oto'|'yuksek'|'orta'|'dusuk'), Kalite.parcacikSayisi(taban), Kalite.parcacikTut(i, taban),
//      Kalite.efektAcikMi('titreme'|'konfeti'|'blur'), Kalite.dprTavan(), Kalite.dpr(), Kalite.abone(fn) -> birak(),
//      Kalite.olc() (oyun basladi: izlemeyi ac; acildiysa true), Kalite.nabiz() (oyun dongusu: izleme canli); degisimde window 'kalitedegisti' olayi da yayilir (detail: { seviye, onceki }).
(function () {
  'use strict';

  var ANAHTAR = 'ait_kalite';
  var SEVIYE = ['yuksek', 'orta', 'dusuk'];
  var SECIM = ['oto', 'yuksek', 'orta', 'dusuk'];
  var DPR_TAVAN = { yuksek: 2, orta: 1.5, dusuk: 1 };
  var PARCACIK_ORAN = { yuksek: 1, orta: 0.6, dusuk: 0.3 };
  var EFEKT = {
    yuksek: { titreme: true, konfeti: true, blur: true },
    orta:   { titreme: true, konfeti: true, blur: false },
    dusuk:  { titreme: false, konfeti: true, blur: false }
  };
  // Acilis mikro olcumu: dilim = dongu adim CPU + sekil adet yari saydam gradyanli daire (120x120 CPU tuvali, getImageData ile
  // rasterlanir); gelistirme makinesinde (i5-7200U) 1x dilim 2,8-6,7 ms. Skor = sayilan dilimlerin ortancasi (ms). Muhafazakar:
  // telefon JS'i masaustunden yavas, orta segment telefon (makinenin ~1-4 kati, <= ~12 ms) yuksekte kalmali.
  //   skor > orta (24, makinenin ~4-8 kati: A53 sinifi)              -> orta
  //   skor > zayifDusuk (45, ~7-16 kat) ve <= 4 cekirdek / <= 2 GB    -> dusuk
  //   skor > dusuk (70, ~10-25 kat: cok uc)                          -> dusuk
  // Erken karar: isinma dilimi > isinmaDur ya da sayilan bir dilim > dur ise o dilimle karar verilir, olcum biter (zayif cihazda
  // uzun gorev zinciri uretmez). Ayarlarda "Otomatik"e donuste panel gecisi bitene kadar (secGecikme) baslamaz. docs/PERFORMANS.md bolum 2.
  var MIKRO = { gecikme: 1000, secGecikme: 500, dilim: 5, ara: 40, dongu: 50000, sekil: 30, orta: 24, zayifDusuk: 45, dusuk: 70,
                dur: 105, isinmaDur: 140 };
  // Oyun ici izleme (ms). Esikler tools/kaliteTest.js olcumu (docs/PERFORMANS.md bolum 2).
  var IZ = { pencere: 5000, adim: 1000, atla: 500, bos: 4000, devam: 3000, bekle: 1500, enAzKare: 20, ardisik: 6, agirArdisik: 3,
             isEsik: 12, isAgir: 32, uzunPay: 0.25, aralikOran: 1.6, aralikEnAz: 24, tabanEnCok: 20,
             tampon: 1024, uzunTampon: 64, tabanKare: 30, tabanSure: 800 };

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
  // otomasyon (WebDriver / headless Chrome testleri): otomatik olcum yapilmaz, seviye ipucundan ya da kayittan gelir
  function otomasyon() {
    var n = window.navigator || {};
    return !!n.webdriver || /HeadlessChrome/.test(String(n.userAgent || ''));
  }
  function sira(s) { var i = SEVIYE.indexOf(s); return i < 0 ? 0 : i; }
  function gecerliSeviye(s) { return SEVIYE.indexOf(s) >= 0; }

  // ---- kayit (ayri anahtar; bozuk/eksik deger yok sayilir) ----
  function oku() {
    var k = null;
    try { k = JSON.parse(window.localStorage.getItem(ANAHTAR)); } catch (e) { k = null; }
    if (!k || typeof k !== 'object') k = {};
    return { secim: SECIM.indexOf(k.secim) >= 0 ? k.secim : 'oto', oto: gecerliSeviye(k.oto) ? k.oto : null,
             m: typeof k.m === 'number' && isFinite(k.m) && k.m >= 0 ? k.m : null,   // 0: izleme yazdi, mikro yapilmadi (isaret)
             oneri: k.oneri === 'evet' || k.oneri === 'hayir' ? k.oneri : null };
  }
  function yaz() {
    var o = { v: 1, secim: kayit.secim, oto: kayit.oto };
    if (kayit.m !== null) o.m = kayit.m;                        // yeni alanlar yalniz varsa: eski bicim aynen kalir
    if (kayit.oneri) o.oneri = kayit.oneri;
    try { window.localStorage.setItem(ANAHTAR, JSON.stringify(o)); } catch (e) { /* depo yok: oturum boyu bellekte */ }
  }

  // ---- ipuclari ----
  function ipucuSeviye() {
    var n = window.navigator || {}, i = 0, dm = Number(n.deviceMemory), hc = Number(n.hardwareConcurrency), rm = false;
    try { rm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { rm = false; }
    if (dm > 0 && dm <= 1) i = 2; else if (dm > 0 && dm <= 2) i = Math.max(i, 1);
    if (hc > 0 && hc <= 2) i = Math.max(i, 1);
    if (rm) i = Math.max(i, 1);
    return SEVIYE[i];
  }
  // ---- saf karar fonksiyonlari (tools/perfTest.js dener) ----
  // a[0..n-1] ortancasi. Tipli dizide yerinde siralar (degerlendirme ara dizisi; kare basina degil, saniyede bir).
  function ortanca(a, n) {
    if (!(n > 0)) return 0;
    var b = a.subarray ? a.subarray(0, n).sort() : Array.prototype.slice.call(a, 0, n).sort(function (x, y) { return x - y; });
    return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2;
  }
  // Bir pencerenin karari: 0 akici, 1 yavas, 2 agir, 3 yalniz kare araligiyla yavas. is: is suresi ortancasi, aralik: kare araligi ortancasi (0: bilinmiyor),
  // uzunPay: uzun gorevlerin pencere suresine orani, taban: bu gorunurlukte olculen en kisa aralik ortancasi (0: bilinmiyor).
  // Kare araligi tek basina yalniz cihaz bu gorunurlukte 60 Hz (taban <= tabanEnCok) gosterdiyse sayilir: bastan 30 Hz'e kilitli
  // (iOS Dusuk Guc, pil tasarrufu) cihazda aralik 33 ms, is kucuk -> akici. Kare araligiyla (3) gorunurluk basina en cok bir dusus
  // (oturum ortasinda acilan pil tasarrufu 60 Hz'i 30 Hz'e indirirse en fazla bir seviye yanlis dusus).
  function yavasMi(is, aralik, uzunPay, taban) {
    if (is > IZ.isAgir) return 2;
    if (is > IZ.isEsik || uzunPay > IZ.uzunPay) return 1;
    if (taban > 0 && taban <= IZ.tabanEnCok && aralik >= IZ.aralikEnAz && aralik >= taban * IZ.aralikOran) return 3;
    return 0;
  }
  function pencere(isler, n, araliklar, m, uzunMs, sure, taban) {
    var o = { is: ortanca(isler, n), aralik: m > 0 ? ortanca(araliklar, m) : 0, uzunPay: sure > 0 ? uzunMs / sure : 0, yavas: 0 };
    o.yavas = yavasMi(o.is, o.aralik, o.uzunPay, taban);
    return o;
  }
  // Mikro olcum skoru (ms) -> seviye, ipucusuz (gecersiz skor: null). Tek basina dusuk yalniz cok uc skorda.
  function mikroSeviye(skor) {
    if (!(skor > 0)) return null;
    return skor > MIKRO.dusuk ? 'dusuk' : (skor > MIKRO.orta ? 'orta' : 'yuksek');
  }
  // Ipucu + mikro skor: en dusugu. Uc skor (> zayifDusuk) ancak zayif ipucuyla (<= 4 cekirdek ya da <= 2 GB) birlikte dusuk.
  function birles(ipucu, skor, hc, dm) {
    var m = sira(mikroSeviye(skor));
    if (skor > MIKRO.zayifDusuk && ((hc > 0 && hc <= 4) || (dm > 0 && dm <= 2))) m = 2;
    return SEVIYE[Math.max(sira(ipucu), m)];
  }
  // Oneri yalniz elle Yuksek / Orta secilmisken ve daha once sorulmadiysa
  function oneriUygun(secim, oneri) { return (secim === 'yuksek' || secim === 'orta') && !oneri; }

  // ---- durum ----
  var kayit = oku();
  var zorla = null, olcZorla = false;
  if (yerelAdres()) {
    var arama = (window.location && typeof window.location.search === 'string') ? window.location.search : '';
    var mz = /[?&]kalite=(yuksek|orta|dusuk)(?:&|$)/.exec(arama);
    if (mz) zorla = mz[1];
    olcZorla = /[?&]kaliteOlc=1(?:&|$)/.test(arama);
  }
  var taban = ipucuSeviye();
  var etkin = null, aboneler = [];
  var oturumOto = null;                                          // yalniz kare araligiyla (tip 3) dusus: kayda yazilmaz, bu sayfa omru

  function hesapla() {
    if (zorla) return zorla;
    if (kayit.secim !== 'oto') return kayit.secim;
    var o = kayit.oto || taban;
    return oturumOto && sira(oturumOto) > sira(o) ? oturumOto : o;
  }
  function uygula() {
    var yeni = hesapla(), onceki = etkin;
    if (yeni === etkin) return;
    etkin = yeni;
    durT = -1e9;                                                   // eski seviyenin izleme ornekleri atilir (bir sonraki oturum bastan)
    if (izAcik) izSifirla(simdi() + IZ.bekle);
    if (document.documentElement) document.documentElement.setAttribute('data-kalite', etkin);
    if (onceki === null) return;                                // ilk uygulama: bildirim yok
    for (var i = 0; i < aboneler.length; i++) { try { aboneler[i](etkin, onceki); } catch (e) { if (window.console) console.error(e); } }
    try { window.dispatchEvent(new CustomEvent('kalitedegisti', { detail: { seviye: etkin, onceki: onceki } })); } catch (e) { /* eski tarayici */ }
    arayuzYaz();
  }

  // ---- izin: otomasyon altinda olcum / izleme yok (yerelde ?kaliteOlc=1 acar); gelistirme zorlamasinda yok ----
  var OTOMASYON = otomasyon();
  function izinVar() { return !zorla && (!OTOMASYON || olcZorla); }
  function simdi() { return window.performance.now(); }

  // ---- acilis mikro olcumu (ana ekrani bloklamaz: 6 kisa dilim, aralarinda 40 ms) ----
  var tazeOlcum = false, izlemeYazdi = false, mikroAsim = 0;   // tazeOlcum: elle -> Otomatik; izlemeYazdi: bu oturumda izleme oto yazdi
  var mikroCalisiyor = false, mikroK = 0, mikroSure = null, mikroCtx = null, mikroGrad = null, mikroIptal = false, mikroTekrar = false;
  function mikroGerekli() {
    return izinVar() && kayit.secim === 'oto' && !(kayit.m > 0) && !!window.performance && typeof window.setTimeout === 'function';
  }
  function mikroBasla(gecikme) {
    if (mikroCalisiyor || !mikroGerekli()) return false;
    mikroCalisiyor = true; mikroK = 0; mikroAsim = 0;
    if (!mikroSure) mikroSure = window.Float64Array ? new Float64Array(MIKRO.dilim) : [];
    window.setTimeout(mikroAdim, gecikme || 0);
    return true;
  }
  function mikroTuvalKur() {
    mikroCtx = false;
    try {
      var t = document.createElement('canvas'), c;
      t.width = 120; t.height = 120;
      c = t.getContext('2d', { willReadFrequently: true });          // CPU tuvali: cihazlar arasi ayni yol, geri okuma ucuz
      if (!c || !c.createRadialGradient || !c.getImageData) return;
      mikroGrad = c.createRadialGradient(60, 60, 4, 60, 60, 70);
      mikroGrad.addColorStop(0, 'rgba(255,220,140,0.9)'); mikroGrad.addColorStop(1, 'rgba(40,60,120,0.2)');
      mikroCtx = c;
    } catch (e) { mikroCtx = false; }
  }
  // Tek dilim (ms): sabit CPU dongusu + sabit cizim; getImageData kayitli cizimi bu dilimde rasterlatir
  var mikroSon = 0;
  function mikroDilim() {
    var t0 = simdi(), i, x = 0, c;
    for (i = 1; i <= MIKRO.dongu; i++) x += Math.sqrt(i) * Math.sin(i * 0.001);
    if (mikroCtx === null) mikroTuvalKur();
    c = mikroCtx;
    if (c) {
      c.globalAlpha = 1; c.fillStyle = '#10141C'; c.fillRect(0, 0, 120, 120);
      c.fillStyle = mikroGrad; c.globalAlpha = 0.6;
      for (i = 0; i < MIKRO.sekil; i++) { c.beginPath(); c.arc((i * 37) % 120, (i * 53) % 120, 14 + (i % 5) * 3, 0, 6.2832); c.fill(); }
      c.globalAlpha = 1;
      try { x += c.getImageData(0, 0, 1, 1).data[0]; } catch (e) { /* okunamadi: yalniz CPU */ }
    }
    mikroSon = x;                                                    // dongu sonucu kullanilir (eniyilestirici atmasin)
    return simdi() - t0;
  }
  function mikroAdim() {
    if (!mikroCalisiyor) return;
    if (!mikroGerekli()) { mikroCalisiyor = false; return; }          // bu arada elle secim yapildi
    if (document.hidden) { mikroCalisiyor = false; mikroIptal = true; return; }   // arka plan: sayfa gorununce bir kez yeniden
    var d = mikroDilim();
    // ilk dilim isinma (JIT, tuval kurulumu): sayilmaz. Erken karar (uzun gorev zinciri olmasin): isinma esigi net asarsa hemen,
    // en cok "orta". Sayilan dilim esigi asarsa bir dilim daha; ikisi de asarsa (en kucuguyle) karar, dusuk olabilir.
    if (mikroK === 0 && d > MIKRO.isinmaDur) { mikroCalisiyor = false; mikroUygula(d, true); return; }
    if (mikroK > 0 && d > MIKRO.dur) {
      if (mikroAsim > 0) { mikroCalisiyor = false; mikroUygula(Math.min(mikroAsim, d), false); return; }
      mikroAsim = d;
    }
    if (mikroK > 0) mikroSure[mikroK - 1] = d;
    mikroK++;
    if (mikroK <= MIKRO.dilim) { window.setTimeout(mikroAdim, MIKRO.ara); return; }
    mikroCalisiyor = false;
    mikroUygula(ortanca(mikroSure, MIKRO.dilim));
  }
  // tavanOrta: erken karar (tek dilim), mikro payi en cok "orta" (ipucu yine dusuk diyebilir).
  // Taze karar (mevcut oto'yu yukseltebilir) yalniz iki durumda: eski surum kaydinin ilk gecisi (m alani yok ve bu surumun izlemesi
  // yazmamis) ya da kullanicinin elle secimden Otomatik'e donusu. Diger her durumda (m = 0 isareti: izleme yazdi) yalniz dusurur.
  function mikroUygula(skor, tavanOrta) {
    if (kayit.secim !== 'oto' || zorla) return;
    var n = window.navigator || {}, hc = Number(n.hardwareConcurrency), dm = Number(n.deviceMemory), b;
    b = tavanOrta ? SEVIYE[Math.max(sira(taban), Math.min(1, sira(birles('yuksek', skor, hc, dm))))] : birles(taban, skor, hc, dm);
    var taze = tazeOlcum || (kayit.m === null && !izlemeYazdi);
    kayit.oto = taze || !kayit.oto ? b : SEVIYE[Math.max(sira(kayit.oto), sira(b))];
    kayit.m = Math.max(0.01, Math.round(skor * 100) / 100);
    tazeOlcum = false;
    yaz(); uygula(); arayuzYaz(); dinleGuncelle();
    tabanOlc();
  }

  // ---- taban kare araligi: bu gorunurlukte ekranin hizi (kisa rAF ornegi, en cok 30 kare / 0,8 sn; izleme pencerelerinden de ogrenir) ----
  var tabanAralik = 0, tabanOlcuyor = false;
  function tabanOlc() {
    if (tabanOlcuyor || izAcik || !izGerekli() || document.hidden) return false;
    izHazirla();
    tabanOlcuyor = true;
    var bas = 0, son = 0, k = 0;
    function adim(t) {
      if (!tabanOlcuyor) return;
      if (document.hidden || izAcik) { tabanOlcuyor = false; return; }   // izleme baslarsa o ogrenir
      if (!bas) bas = t; else if (k < IZ.tabanKare) kAr[k++] = t - son;
      son = t;
      if (k < IZ.tabanKare && t - bas < IZ.tabanSure) { window.requestAnimationFrame(adim); return; }
      tabanOlcuyor = false;
      if (k >= 10) { var a = ortanca(kAr, k); if (a > 0 && a <= IZ.tabanEnCok && (!tabanAralik || a < tabanAralik)) tabanAralik = a; }
    }
    window.requestAnimationFrame(adim);
    return true;
  }

  // ---- oyun ici izleme (kare basina: iki zaman damgasi + tek postMessage; bellek ayirma yok, DOM'a dokunmaz) ----
  var izAcik = false, izRaf = 0, kanal = null, kareT = 0, oncekiT = 0, sonAralik = 0, bekleyen = false;
  var izBas = 0, sonEtkinlik = 0, sonDeger = 0, ardisik = 0, agir = 0, dususSay = 0, sonOzet = null, dinliyor = false, aralikDustu = false;
  var nabizVar = false, durT = -1e9, gozcu = null;
  var zIs = null, zAr = null, zT = null, zBas = 0, zSay = 0, kIs = null, kAr = null, uT = null, uD = null, uBas = 0, uSay = 0;
  function izAltyapi() {
    return !!(window.requestAnimationFrame && window.MessageChannel && window.performance && window.performance.now && window.Float32Array);
  }
  function izGerekli() {
    if (!izinVar() || !izAltyapi()) return false;
    if (kayit.secim === 'oto') return sira(etkin || hesapla()) < 2;   // en dusukte dusurulecek seviye yok
    return oneriUygun(kayit.secim, kayit.oneri) && !oneriBekliyor && !oneriAcik;   // elle secim: yalniz oneri icin
  }
  function izHazirla() {
    if (zIs) return;
    var N = IZ.tampon;
    zIs = new Float32Array(N); zAr = new Float32Array(N); zT = new Float64Array(N); kIs = new Float32Array(N); kAr = new Float32Array(N);
    uT = new Float64Array(IZ.uzunTampon); uD = new Float32Array(IZ.uzunTampon);
    kanal = new window.MessageChannel(); kanal.port2.onmessage = izMesaj;
  }
  function gozcuKur() {
    if (gozcu || !window.PerformanceObserver) return;
    try { gozcu = new window.PerformanceObserver(uzunGorev); gozcu.observe({ type: 'longtask', buffered: false }); }
    catch (e) { gozcu = null; }                                      // longtask desteklenmiyor: yalniz is suresi
  }
  function uzunGorev(l) {
    if (!izAcik) return;
    var e = l.getEntries(), i;
    for (i = 0; i < e.length; i++) {
      uT[uBas] = e[i].startTime; uD[uBas] = e[i].duration;
      uBas = (uBas + 1) % IZ.uzunTampon; if (uSay < IZ.uzunTampon) uSay++;
    }
  }
  function izSifirla(bas) { izBas = bas; zSay = 0; zBas = 0; uSay = 0; uBas = 0; ardisik = 0; agir = 0; seriIs = 0; seriAralik = 0; }
  var seriIs = 0, seriAralik = 0;                                   // ardisik serideki is (tip 1-2) / yalniz aralik (tip 3) pencereleri
  function izBasla() {
    izHazirla(); gozcuKur();
    var s = simdi();
    // kisa duraklama (<= devam ms) pencereyi / sayaclari sifirlamaz; uzun ara ya da gizlenme sonrasi bastan (ilk anlar sayilmaz)
    if (s - durT > IZ.devam) izSifirla(s + IZ.atla);
    izAcik = true; sonEtkinlik = s; sonDeger = s; bekleyen = false; oncekiT = 0; sonAralik = 0; nabizVar = false;
    izRaf = window.requestAnimationFrame(izKare);
  }
  function izDur(sifirla) {
    if (izAcik) durT = sifirla ? -1e9 : simdi();
    izAcik = false; bekleyen = false;
    if (izRaf && window.cancelAnimationFrame) window.cancelAnimationFrame(izRaf);
    izRaf = 0;
  }
  function izKare(t) {
    izRaf = 0;
    if (!izAcik) return;
    if (document.hidden) { izDur(true); return; }
    if (bekleyen) ornekEkle(t - kareT, t);                         // onceki karenin isi bu kareye tasti (mesaj gelmeden yeni kare)
    sonAralik = oncekiT ? t - oncekiT : 0; oncekiT = t;
    kareT = t; bekleyen = true;
    kanal.port1.postMessage(0);                                      // kare isi (betik + stil + yerlesim + boyama) bitince calisir
    izRaf = window.requestAnimationFrame(izKare);
  }
  function izMesaj() {
    if (!bekleyen || !izAcik) return;
    bekleyen = false;
    var s = simdi();
    ornekEkle(s - kareT, s);
    if (nabizVar) { nabizVar = false; sonEtkinlik = s; }            // oyun dongusu calisiyor (Kalite.nabiz): girdi sayilir
    if (s - sonEtkinlik > IZ.bos) { izDur(); return; }               // girdi yok: oyun beklemede, izleme durur (pil)
    if (s - sonDeger >= IZ.adim) { sonDeger = s; degerlendir(s); }
  }
  function ornekEkle(is, s) {
    if (s < izBas) return;
    zIs[zBas] = is; zAr[zBas] = sonAralik > 0 && sonAralik < 1000 ? sonAralik : 0; zT[zBas] = s;
    zBas = (zBas + 1) % IZ.tampon; if (zSay < IZ.tampon) zSay++;
  }
  function degerlendir(s) {
    var alt = s - IZ.pencere, n = 0, m = 0, i, j, u = 0, N = IZ.tampon, o;
    for (i = 0; i < zSay; i++) { j = (zBas - 1 - i + N) % N; if (zT[j] < alt) break; kIs[n++] = zIs[j]; if (zAr[j] > 0) kAr[m++] = zAr[j]; }
    if (s - izBas < IZ.pencere) {                                    // pencere dolmadi: karar yok, yalniz taban aralik ogrenilir
      if (m >= IZ.enAzKare) { o = ortanca(kAr, m); if (o > 0 && o <= IZ.tabanEnCok && (!tabanAralik || o < tabanAralik)) tabanAralik = o; }
      return null;
    }
    for (i = 0; i < uSay; i++) { j = (uBas - 1 - i + IZ.uzunTampon) % IZ.uzunTampon; if (uT[j] + uD[j] > alt) u += Math.min(uD[j], uT[j] + uD[j] - alt); }
    o = pencere(kIs, n, kAr, m, u, IZ.pencere, tabanAralik);
    if (n < IZ.enAzKare) {                                           // 5 sn'de 20 kareden az: ya cok yavas ya da arali oturum
      if (!(o.is > IZ.isEsik || o.uzunPay > IZ.uzunPay)) return null; // hafif kareler / uzun gorev yok: karar yok, sayaclar ayni
      o.yavas = 2;                                                   // agir kareler ya da uzun gorevler: agir
    }
    sonOzet = o;
    if (!o.yavas && o.aralik > 0 && o.aralik <= IZ.tabanEnCok && (!tabanAralik || o.aralik < tabanAralik)) tabanAralik = o.aralik;
    if (o.yavas && !(o.yavas === 3 && aralikDustu)) { ardisik++; if (o.yavas === 3) seriAralik++; else seriIs++; }
    else { ardisik = 0; seriIs = 0; seriAralik = 0; }
    agir = o.yavas === 2 ? agir + 1 : 0;
    if (ardisik >= IZ.ardisik || agir >= IZ.agirArdisik) yavasBulundu(s);
    return o;
  }
  function yavasBulundu(s) {
    // kalici mi: katki veren pencerelerin cogunlugu is suresine (tip 1-2) dayaniyorsa; yoksa yalniz aralik kurali (tip 3)
    var araliktan = agir < IZ.agirArdisik && seriIs < seriAralik;
    ardisik = 0; agir = 0; seriIs = 0; seriAralik = 0;
    if (kayit.secim === 'oto') {
      var i = sira(etkin);
      if (i < 2) {                                                   // bir seviye; YUKSELTME yok
        dususSay++;
        if (araliktan) { oturumOto = SEVIYE[i + 1]; aralikDustu = true; }   // yalniz kare araligi: kalici kayda yazilmaz
        else { kayit.oto = SEVIYE[i + 1]; if (kayit.m === null) kayit.m = 0; izlemeYazdi = true; yaz(); }   // m = 0: mikro yukseltemez
        uygula();
      }
      izSifirla(s + IZ.bekle);                                       // yeni seviyenin kurulum takilmasi sayilmaz, pencere yeniden dolar
      if (!izGerekli()) { izDur(); dinleGuncelle(); }
      return;
    }
    if (oneriUygun(kayit.secim, kayit.oneri)) { oneriBekliyor = true; izDur(); oneriDene(); }
  }
  // Oyun dongusu kare basina cagirir (Suzul kosusu): izleme acikken yalniz bayrak; kapaliysa ve gerekiyorsa acar. Bellek ayirmaz.
  function nabiz() {
    if (izAcik) { nabizVar = true; return; }
    if (dinliyor && izGerekli()) izBasla();
  }
  // Girdi: izlemeyi acar / acik tutar (yalniz zaman damgasi)
  function etkinlik() {
    if (izAcik) { sonEtkinlik = simdi(); return; }
    if (izGerekli()) izBasla();
  }
  // Tus: girdi sayilir; acik oneri klavyeyle acilan ayarlar / ekran degisiminde de gizlenir
  function tus() { etkinlik(); if (oneriAcik) window.setTimeout(oneriDene, 0); }
  function gorunurluk() {
    if (document.hidden) { izDur(true); tabanAralik = 0; aralikDustu = false; return; }   // ekran hizi (pil tasarrufu) arka planda degismis olabilir
    if (mikroIptal && !mikroTekrar) { mikroIptal = false; mikroTekrar = true; window.setTimeout(acilisOlcumu, MIKRO.gecikme); }
    else window.setTimeout(tabanOlc, MIKRO.gecikme);
    oneriDene();
  }
  // Belge dinleyicileri yalniz is varken: izleme gerekebilir, mikro olcum suruyor / yeniden denenecek ya da oneri bekliyor / acik.
  // Izleme kalici kapaninca (Hayir, en dusuk, elle Dusuk) dinleyiciler ve PerformanceObserver birakilir; gerekince yeniden kurulur.
  var DINLE = { capture: true, passive: true };
  function dinleGerekli() { return izinVar() && (izGerekli() || mikroCalisiyor || mikroIptal || oneriBekliyor || oneriAcik || mikroGerekli()); }
  function dinleKur() {
    if (dinliyor || !izinVar() || !document.addEventListener) return;
    dinliyor = true;
    document.addEventListener('pointerdown', etkinlik, DINLE);
    document.addEventListener('pointermove', etkinlik, DINLE);
    document.addEventListener('keydown', tus, DINLE);
    document.addEventListener('visibilitychange', gorunurluk);
    document.addEventListener('click', oneriTetik, true);
    if (window.addEventListener) { window.addEventListener('popstate', oneriTetik); window.addEventListener('appekran', ekranDegisti); }
  }
  function dinleBirak() {
    if (!dinliyor) return;
    dinliyor = false;
    document.removeEventListener('pointerdown', etkinlik, DINLE);
    document.removeEventListener('pointermove', etkinlik, DINLE);
    document.removeEventListener('keydown', tus, DINLE);
    document.removeEventListener('visibilitychange', gorunurluk);
    document.removeEventListener('click', oneriTetik, true);
    if (window.removeEventListener) { window.removeEventListener('popstate', oneriTetik); window.removeEventListener('appekran', ekranDegisti); }
    if (gozcu) { try { gozcu.disconnect(); } catch (e) { /* zaten birakildi */ } gozcu = null; }
    izDur(true);
  }
  function dinleGuncelle() { if (dinleGerekli()) dinleKur(); else dinleBirak(); }

  // ---- oneri penceresi (index.html #kaliteOneri): oyunu bolmez, ana ekranda gosterilir ----
  var oneriBekliyor = false, oneriAcik = false, oneriZaman = 0;
  // Tiklama / geri tusu: acik oneri ekran degisince ya da ayarlar acilinca hemen (tiklamanin hemen ardindan) cevapsiz gizlenir;
  // bekleyen oneri gezinme bitince ana ekranda gosterilir.
  function oneriTetik() {
    if (oneriAcik) { window.setTimeout(oneriDene, 0); return; }
    if (!oneriBekliyor || oneriZaman) return;
    oneriZaman = window.setTimeout(function () { oneriZaman = 0; oneriDene(); }, 500);   // gezinme (geri dugmesi) bitince
  }
  // core.js ekran gecisi (slideForward / slideBack: window 'appekran'): acik oneri hemen gizlenir (oyun dosyalari ilk kez yuklenip
  // gecis tiklamadan sonra olsa da), ana ekrana donuste bekleyen oneri gosterilir.
  function ekranDegisti() { if (oneriAcik) oneriDene(); else oneriTetik(); }
  function oneriYeri() {                                             // ana ekran, sayfa gorunur ve ayarlar kapali mi
    var e = window.AppEkran, ayar = document.getElementById('sheet');
    if (document.hidden) return false;
    if (e && e.aktif && e.aktif() !== 'home') return false;
    return !(ayar && ayar.classList && ayar.classList.contains('show'));
  }
  function oneriGizle(el) { if (el) { el.classList.remove('gorunur'); el.setAttribute('aria-hidden', 'true'); } }
  function oneriDene() {
    if (!(oneriBekliyor || oneriAcik) || !document.getElementById) return false;
    var el = document.getElementById('kaliteOneri');
    if (!el) return false;
    if (!oneriYeri()) {                                              // oyun / baska ekran / ayarlar: cevapsiz gizle, ana ekranda yeniden
      if (oneriAcik) { oneriAcik = false; oneriBekliyor = true; oneriGizle(el); }
      return false;
    }
    if (oneriAcik) return true;
    oneriBekliyor = false; oneriAcik = true;
    el.classList.add('gorunur'); el.setAttribute('aria-hidden', 'false');
    return true;
  }
  function oneriCevap(c) {
    if (c !== 'evet' && c !== 'hayir') return false;
    oneriGizle(document.getElementById ? document.getElementById('kaliteOneri') : null);
    oneriAcik = false; oneriBekliyor = false;
    kayit.oneri = c;                                                 // kalici: bir daha sorulmaz
    if (c === 'evet' && oneriUygun(kayit.secim, null)) {
      kayit.oto = SEVIYE[Math.min(2, sira(kayit.secim) + 1)];        // Otomatik, bir alt seviyeden; gerekirse izleme daha da dusurur
      if (kayit.m === null) kayit.m = 0;                             // mikro bu karari yukseltemez
      kayit.secim = 'oto';
    }
    yaz(); uygula(); arayuzYaz(); dinleGuncelle();
    return true;
  }

  function acilisOlcumu() { if (!mikroBasla()) tabanOlc(); }
  function acilis() { dinleGuncelle(); if (izinVar() && window.setTimeout) window.setTimeout(acilisOlcumu, MIKRO.gecikme); }
  if (document.readyState === 'complete') acilis();
  else window.addEventListener('load', acilis);

  // ---- Ayarlar ekrani: "Grafik kalitesi" (index.html #kaliteSec) ----
  var AD = { oto: 'Otomatik', yuksek: 'Yüksek', orta: 'Orta', dusuk: 'Düşük' };
  function arayuzYaz() {
    var kap = document.getElementById('kaliteSec');
    if (!kap) return;
    var d = kap.querySelectorAll('[data-kalite-sec]'), i, s;
    for (i = 0; i < d.length; i++) {
      s = d[i].getAttribute('data-kalite-sec') === kayit.secim;
      d[i].setAttribute('aria-checked', s ? 'true' : 'false');
      d[i].classList.toggle('secili', s);
    }
    var oto = kayit.secim === 'oto', simdiEl = document.getElementById('kaliteSimdi'), not = document.getElementById('kaliteNot');
    if (simdiEl) simdiEl.textContent = oto ? 'şu an: ' + AD[etkin] : '';      // Otomatik dugmesinde etkin seviye (ayrac: index.html .kalite-ayrac)
    if (not) not.textContent = (oto ? 'Otomatik (şu an: ' + AD[etkin] + '): cihaza ve oyun sırasındaki akıcılığa göre seçilir, kendiliğinden yükselmez. ' : '') +
      'Düşük kalite efektleri ve arka plan animasyonlarını sadeleştirir; oyun aynı kalır.';
  }
  function arayuzKur() {
    var kap = document.getElementById('kaliteSec'), on = document.getElementById('kaliteOneri');
    if (on) on.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-kalite-oneri]') : null;
      if (b) oneriCevap(b.getAttribute('data-kalite-oneri'));
    });
    if (!kap) return;
    kap.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-kalite-sec]') : null;
      if (b) Kalite.sec(b.getAttribute('data-kalite-sec'));
    });
    arayuzYaz();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arayuzKur);
  else arayuzKur();

  var Kalite = {
    SEVIYELER: SEVIYE.slice(),
    seviye: function () { return etkin; },
    secim: function () { return kayit.secim; },
    sec: function (s) {
      if (SECIM.indexOf(s) < 0) return false;
      var onceki = kayit.secim;
      zorla = null;                                             // elle secim gelistirme zorlamasini da kaldirir
      kayit.secim = s;
      // elle secimden Otomatik'e donus: cihaz yeniden olculur (otomatigin yukselebildigi tek yol, kullanicinin kendi secimi).
      // Olcum bitene kadar onceki (elle) seviye korunur: tek kalitedegisti, Suzul'de cift kurulum yok. Olcum panel gecisinden sonra.
      // Mikro olcum calisamiyorsa (otomasyon, eski tarayici) eski anlam: ipucu seviyesi.
      if (s === 'oto' && onceki !== 'oto') {
        kayit.m = null; oturumOto = null;
        if (mikroGerekli()) { kayit.oto = etkin || null; tazeOlcum = true; } else kayit.oto = null;
      }
      yaz();
      uygula(); arayuzYaz();
      if (s === 'oto' && !mikroBasla(onceki !== 'oto' ? MIKRO.secGecikme : 0)) tabanOlc();
      dinleGuncelle();
      if (izAcik && !izGerekli()) izDur();
      return true;
    },
    // taban adet -> bu seviyede uretilecek adet (taban > 0 ise en az 1). Cagiran rastgele sayilari yine taban kadar cekmeli.
    parcacikSayisi: function (taban) {
      taban = Number(taban) || 0;
      if (taban <= 0) return 0;
      return Math.max(1, Math.round(taban * PARCACIK_ORAN[etkin]));
    },
    // taban adetlik dongunun i. ogesi uretilsin mi? (parcacikSayisi kadar oge, aralikta esit dagilir; yuksekte hep true).
    // Dongu rastgele sayilari bundan ONCE ceker: Math.random cagri sirasi seviyeden bagimsiz kalir.
    parcacikTut: function (i, taban) {
      var m = Kalite.parcacikSayisi(taban);
      if (m >= taban) return true;
      return Math.floor((i + 1) * m / taban) > Math.floor(i * m / taban);
    },
    efektAcikMi: function (ad) { var e = EFEKT[etkin]; return !!(e && e[ad]); },
    dprTavan: function () { return DPR_TAVAN[etkin]; },
    dpr: function () { return Math.min(window.devicePixelRatio || 1, DPR_TAVAN[etkin]); },
    abone: function (fn) {
      if (typeof fn !== 'function') return function () {};
      aboneler.push(fn);
      return function () { var i = aboneler.indexOf(fn); if (i >= 0) aboneler.splice(i, 1); };
    },
    // oyun / ekran basladi: otomatik (ya da oneri bekleyen elle) secimde oyun ici izlemeyi acar; acildiysa true (yalniz dusurur)
    olc: function () {
      if (!izGerekli()) return false;
      dinleKur();
      if (izAcik) sonEtkinlik = simdi(); else izBasla();
      return true;
    },
    // oyun dongusu kare basina (Suzul kosusu): izlemeyi canli tutar; ucuz, bellek ayirmaz
    nabiz: nabiz,
    // test kancalari (saf karar fonksiyonlari, sabitler, anlik durum)
    _yavasMi: yavasMi, _pencere: pencere, _ortanca: ortanca, _mikroSeviye: mikroSeviye, _birles: birles, _oneriUygun: oneriUygun,
    _IZ: IZ, _MIKRO: MIKRO, _oneriCevap: oneriCevap,
    _iz: function () {
      return { acik: izAcik, ardisik: ardisik, agir: agir, dusus: dususSay, taban: tabanAralik, son: sonOzet, oneriBekliyor: oneriBekliyor,
               oneriAcik: oneriAcik, m: kayit.m, mikro: mikroCalisiyor, tabanOlcuyor: tabanOlcuyor, dinliyor: dinliyor, gozcu: !!gozcu,
               oturumOto: oturumOto, izBas: izBas };
    }
  };
  window.Kalite = Kalite;
  uygula();
})();
