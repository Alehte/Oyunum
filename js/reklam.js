// reklam.js — REKLAM KATMANI. Oyunlar ve market yalnizca window.Reklam'i cagirir.
// Yuklenme sirasi: core.js -> reklamAyar.js -> reklam.js -> marketKatalog.js -> market.js
//
// SAGLAYICI (reklami gercekten kim gosteriyor) acilista bir kez secilir:
//   sahte : adreste ?reklamTest=1 (hazir) ya da ?reklamTest=2 (hazir degil) VE
//           ReklamAyar.REKLAM_TEST acik VE yerel adres (bkz. yerelAdres). Yalnizca
//           gelistirme: tam ekran "Reklam (test)".
//   yerel : Capacitor yerel uygulamasi (Capacitor.isNativePlatform()). Gercek AdMob
//           (@capacitor-community/admob 9.x). Ayrintilar asagida "YEREL SAGLAYICI".
//           Eklenti bulunamazsa hicbir birim hazir degil (dugmeler pasif), hicbir sey patlamaz.
//   yok   : normal tarayici / PWA. destekleniyor() false -> butun reklam dugmeleri gizli.
//
// KURALLAR
//   - Odul YALNIZCA odulluGoster {odul:true} donunce verilir (cagiran yazar).
//   - Ayni anda tek reklam: acikken gelen ikinci cagri hemen {odul:false} / {gosterildi:false}.
//   - Gecis reklami: yalnizca Kacis ('kacis') ve Sirala Dur ('ss') bolum tamamlandi
//     ekranindan sonra; tamamlanan bolum no 1-2 ise yok; oturumda en az 4 bolum
//     tamamlamada bir (iki oyun birlikte sayilir); iki gecis arasi ve uygulama
//     acilisindan sonra en az 3 dk; odullu reklamdan sonra 3 dk yok; NO ADS
//     ('ait_noads') aciksa hic yok. NO ADS odullu reklamlari KAPATMAZ.
//   Kurallar gecisKarari() icinde saftir (tools/reklamTest.js dener).

window.Reklam = (function () {
  'use strict';

  var AYAR = window.ReklamAyar || { REKLAM_TEST: false, birimId: function () { return null; }, tur: function () { return null; } };
  var NOADS_ANAHTAR = 'ait_noads';

  var KURAL = {
    oyunlar: { kacis: 1, ss: 1 },   // gecis reklami gosterilebilen oyunlar
    ilkBolumler: 2,                 // tamamlanan bolum no <= 2 ise gecis yok
    enAzBolum: 4,                   // son gecisten (oturum basindan) beri en az bu kadar bolum
    gecisAraMs: 3 * 60 * 1000,      // iki gecis arasi (ve acilistan sonra ilk gecis)
    odulluSonrasiMs: 3 * 60 * 1000, // odullu reklamdan sonra gecis yok
    sahteOdulluSn: 3,
    sahteGecisSn: 2
  };

  // ---------------------------------------------------------------
  // SAF KURAL: gecis reklami gosterilebilir mi?
  // d      : { sonGecis, sonOdullu, sayac }   (ms, ms, adet)
  // baglam : { oyun, bolum }                   (bolum = tamamlanan bolumun numarasi)
  // Donus  : '' (uygun) ya da engelin adi.
  // ---------------------------------------------------------------
  function gecisKarari(d, baglam, simdi, noads) {
    if (noads) return 'noads';
    if (!baglam || !KURAL.oyunlar[baglam.oyun]) return 'oyun';
    var b = baglam.bolum;
    if (typeof b !== 'number' || !isFinite(b) || b <= KURAL.ilkBolumler) return 'ilkBolum';
    if (!(d.sayac >= KURAL.enAzBolum)) return 'sayac';
    if (simdi - d.sonOdullu < KURAL.odulluSonrasiMs) return 'odullu';
    if (simdi - d.sonGecis < KURAL.gecisAraMs) return 'aralik';
    return '';
  }

  // Oturum durumu (kaydedilmez: yeni oturum = sayac 0, acilis ani = son gecis)
  var durum = { sonGecis: Date.now(), sonOdullu: -Infinity, sayac: 0 };
  var mesgul = false;

  function noAdsMi() {
    try { return !!(window.AppStore && window.AppStore.get(NOADS_ANAHTAR, false)); } catch (e) { return false; }
  }

  // ---------------------------------------------------------------
  // SAGLAYICILAR — hepsi ayni yuz:
  //   hazirMi(id) -> bool, odullu(id) -> Promise<bool (sonuna kadar izlendi)>,
  //   gecis(id) -> Promise<bool (gosterildi)>
  // ---------------------------------------------------------------
  // Sahte mod YALNIZCA yerel adreste: file://, localhost, 127.0.0.1, [::1] ve ozel ag
  // IP'leri (10.x, 192.168.x, 172.16-31.x; telefondan yerel agla test icin). Yayindaki
  // adreste ?reklamTest sorgusu etkisizdir (bedava odul alinmasin).
  // Capacitor yerel uygulamasi (yerelMi) sayfayi https://localhost kokeninden sunar: orada
  // yerel adres SAYILMAZ, sahte mod kapali kalir (gercek kullanicida test kancasi acilmasin).
  // Bu ilk satir kopyalarda da var: kalite.js, fpsGosterge.js, hedef2048.js, atesBocegiOyun.js, core.js (?gelistirme).
  function yerelAdres() {
    if (yerelMi()) return false;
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

  function sahteMod() {
    if (AYAR.REKLAM_TEST !== true || !yerelAdres()) return 0;
    var s = (window.location && typeof window.location.search === 'string') ? window.location.search : '';
    var m = /[?&]reklamTest=([12])(?:&|$)/.exec(s);
    return m ? Number(m[1]) : 0;
  }

  function yerelMi() {
    try { return !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()); }
    catch (e) { return false; }
  }

  // Sahte reklam katmani (yalnizca gelistirme). odulluMu: geri sayim biterse true,
  // "Kapat (odulsuz)" false. Gecis katmani her durumda true (gosterildi).
  function sahteKatman(odulluMu) {
    return new Promise(function (bitir) {
      var kok = document.querySelector('.phone') || document.body;
      var kat = document.createElement('div');
      kat.className = 'rk-test' + (odulluMu ? '' : ' gecis');
      kat.setAttribute('role', 'dialog');
      kat.setAttribute('aria-modal', 'true');
      var etiket = document.createElement('div');
      etiket.className = 'rk-test-etiket';
      etiket.textContent = odulluMu ? 'Reklam (test)' : 'Geçiş reklamı (test)';
      var alt = document.createElement('div');
      alt.className = 'rk-test-alt';
      alt.textContent = odulluMu ? 'Sonuna kadar izlersen ödül verilir' : 'Birazdan kapanacak';
      var sayac = document.createElement('div');
      sayac.className = 'rk-test-sayac';
      var kapat = document.createElement('button');
      kapat.className = 'rk-test-kapat';
      kapat.type = 'button';
      kapat.textContent = odulluMu ? 'Kapat (ödülsüz)' : 'Kapat';
      kat.appendChild(etiket); kat.appendChild(alt); kat.appendChild(sayac); kat.appendChild(kapat);
      kok.appendChild(kat);

      var kalan = odulluMu ? KURAL.sahteOdulluSn : KURAL.sahteGecisSn, bitti = false;
      sayac.textContent = kalan;
      var zaman = setInterval(function () {
        kalan--;
        if (kalan > 0) { sayac.textContent = kalan; return; }
        son(true);
      }, 1000);
      function son(tamam) {
        if (bitti) return;
        bitti = true;
        clearInterval(zaman);
        if (kat.parentNode) kat.parentNode.removeChild(kat);
        bitir(odulluMu ? tamam : true);
      }
      kapat.addEventListener('click', function () { son(false); });
    });
  }

  var SAHTE = {
    ad: 'sahte',
    hazirMi: function () { return sahteMod() === 1; },
    odullu: function () { return sahteKatman(true); },
    gecis: function () { return sahteKatman(false); }
  };

  // ---------------------------------------------------------------
  // YEREL SAGLAYICI: @capacitor-community/admob 9.x (Android, Capacitor yerel uygulamasi)
  //
  // Eklentiye erisim: paketleyici yok, import yok. window.Capacitor.Plugins.AdMob (Android
  // koprusunun kurdugu nesne) ya da window.Capacitor.registerPlugin('AdMob'); ikisi de
  // try/catch icinde. Bulunamazsa hicbir birim hazir degil, hicbir sey patlamaz.
  // DIKKAT: eklenti vekil (Proxy) olabilir; Promise.resolve'a / then donusune VERILMEZ
  // (vekilin 'then' ozelligi yerel cagri sanilir).
  //
  // BASLATMA (sayfa acilisinda bir kez, arka planda; oyun beklemez):
  //   requestConsentInfo (UMP) -> status 'REQUIRED' ve form varsa showConsentForm ->
  //   canRequestAds true ise initialize (yas/hedefleme: ReklamAyar.baslatmaAyari) ->
  //   odullu ve gecis reklamlarini on yukle. canRequestAds false: reklam yuklenmez
  //   (dugmeler 'pasif', oyun calisir).
  //   Kisisellestirilmemis reklam: rizayi reddeden kullanicida bunu SDK kendisi, UMP'nin
  //   yazdigi TCF dizesine bakarak uygular. Bu yuzden istekte npa bayragi YOK (eklemek
  //   rizayi veren kullaniciyi da kisisellestirilmemise dusururdu).
  //   requestConsentInfo / initialize hata verir ya da zaman asimina ugrarsa (cevrimdisi vb.)
  //   bu oturumda reklam yuklenmez; 'online' olayinda ve belge yeniden gorunur oldugunda en
  //   cok ADMOB.yenidenBaslatma kez yeniden denenir. navigator.onLine false iken denenmez
  //   (hak da harcanmaz). Haklar bittiyse 'online' olayi oturumda BIR kez daha deneme
  //   hakki verir (sonra yine durur). Riza formu kullanici etkilesimidir:
  //   ona zaman asimi YOK (form hic donmezse oyun zaten beklemedigi icin sorun yok).
  //
  // YUVALAR: odullu icin TEK, gecis icin TEK yuva (bos | yukleniyor | hazir | gosteriliyor).
  //   BILINEN SINIR: uc odullu birim tek yuvayi paylasir. hazirMi('ikinci_sans') yuva baska
  //   bir odullu birimin kimligiyle yuklense de true der; gercek modda (REKLAM_TEST false)
  //   gosterim AdMob'da yanlis birime yazilabilir (gelir dogru hesaba, rapor yanlis birime).
  //   Test modunda uc birim zaten ayni test kimligini kullanir.
  //   Yukleme hatasi: geri cekilmeli yeniden deneme (30 sn, 60 sn, 120 sn, ... en cok 5 dk);
  //   bekleme surerken hazirMi yoklamasi (pencerenin saniyelik dugmeYaz'i) yeni yukleme
  //   baslatmaz. Yukleme surerken de ikinci yukleme baslamaz.
  //
  // GOSTERIM (odullu ve gecis ayni yapi):
  //   show* cagrilir. Showed olayi ADMOB.acilmaMs icinde gelmezse -> false (acilamayan
  //   reklam, akis takilmaz). Showed geldiyse reklam ACILMIS sayilir, zaman asimiyla
  //   KESILMEZ; sonuc Dismissed olayinda verilir:
  //     odullu: odul = Rewarded olayi ya da showRewardVideoAd promise'inin resolve'u geldi mi
  //             (Android'de promise odul kazanildigi AN resolve olur, reklam hala ekrandadir;
  //             odulsuz kapatilinca REWARDED_AD_CANCELLED ile reject olur, Dismissed ayrica gelir).
  //     gecis : true (showInterstitial promise'i show() cagrilinca hemen resolve olur, sonuc degil).
  //   FailedToShow ya da Showed'dan ONCE gelen reject -> false.
  //   Emniyet agi (Dismissed hic gelmezse): uygulama arka plana gidip (visibilitychange
  //   'hidden' / window blur) yeniden on plana dondukten (visible / focus) ADMOB.onPlanMs sonra
  //   o ana kadarki odul durumuyla sonuclanir; ayrica Showed'dan ADMOB.ustSinirMs sonra
  //   (o an belge gizliyse ust sinir sonuc vermez: on plana donuste emniyet agi sonuclar).
  //   Once arka plan sarti: reklam ekrandayken gelen anlamsiz bir 'focus' sonucu erken
  //   kesmesin. Showed zaman asimi dolarken belge gizliyse (reklam ekranda olabilir) sonuc
  //   ertelenir; on plana donuste ADMOB.onPlanMs icinde Showed yine yoksa false.
  //   Sonuc bir kez verilir, gec gelen olaylar yok sayilir. Bitince yuva bosalir,
  //   ADMOB.yenidenYukleMs sonra yeniden on yuklenir.
  // ---------------------------------------------------------------
  var ADMOB = {
    cagriMs: 30000,                 // requestConsentInfo / initialize / prepare* zaman asimi
    acilmaMs: 10000,                // show* -> Showed olayi icin en uzun bekleme
    onPlanMs: 5000,                 // emniyet agi: on plana donduktan sonra bekleme
    ustSinirMs: 5 * 60 * 1000,      // Showed'dan sonra en uzun bekleme
    yenidenYukleMs: 2000,           // gosterim bitince yeni on yukleme gecikmesi
    geriCekilMs: 30000,             // yukleme hatasi: 30 sn, 60 sn, 120 sn ...
    geriCekilEnCokMs: 5 * 60 * 1000,//   ... en cok 5 dk
    bayatMs: 50 * 60 * 1000,        // yuklu reklam SDK'da 1 saatte eskir; 50 dk'dan eskisi atilip yeniden yuklenir
    yenidenBaslatma: 3              // riza/baslatma hatasinda en cok bu kadar yeniden deneme
  };

  // Eklenti olay adlari ve yontemleri (node_modules/@capacitor-community/admob dist/esm
  // *-plugin-events.enum.d.ts ve android RewardedAdShowCallback.java ile dogrulandi).
  var ADMOB_TUR = {
    odullu: {
      hazirla: 'prepareRewardVideoAd', goster: 'showRewardVideoAd',
      acildi: 'onRewardedVideoAdShowed', acilamadi: 'onRewardedVideoAdFailedToShow',
      kapandi: 'onRewardedVideoAdDismissed', odul: 'onRewardedVideoAdReward'
    },
    gecis: {
      hazirla: 'prepareInterstitial', goster: 'showInterstitial',
      acildi: 'interstitialAdShowed', acilamadi: 'interstitialAdFailedToShow',
      kapandi: 'interstitialAdDismissed', odul: ''
    }
  };

  var eklenti = null;
  // durum: 'yok' (eklenti yok / baslamadi) | 'calisiyor' | 'tamam' (reklam istenebilir) |
  //        'izinYok' (canRequestAds false) | 'hata' (riza/baslatma basarisiz)
  var hazirlik = { durum: 'yok', baslatildi: false, yenidenDeneme: 0, cevrimiciEk: false, gizlilik: false, gizlilikAcik: false };

  function yuvaYap(tur) {
    return { tur: tur, t: ADMOB_TUR[tur], durum: 'bos', id: null, yuklenen: '', zaman: 0,
      hata: 0, geriCekilme: null, nesil: 0, aktif: null };
  }
  var yuvalar = { odullu: yuvaYap('odullu'), gecis: yuvaYap('gecis') };

  function eklentiBul() {
    var C = null;
    try { C = window.Capacitor || null; } catch (e) { return null; }
    if (!C) return null;
    try {
      var p = C.Plugins && C.Plugins.AdMob;
      if (p && typeof p.requestConsentInfo === 'function') return p;
    } catch (e) { /* sonraki yol */ }
    try {
      if (typeof C.registerPlugin === 'function') {
        var r = C.registerPlugin('AdMob');
        if (r) return r;
      }
    } catch (e) { /* eklenti yok */ }
    return null;
  }

  // Eklenti yontemi; her zaman Promise (yontem yoksa / istisna atarsa reject).
  function cagir(ad, arg) {
    try {
      var f = eklenti ? eklenti[ad] : null;
      if (typeof f !== 'function') return Promise.reject(new Error('AdMob.' + ad + ' yok'));
      return Promise.resolve(f.call(eklenti, arg === undefined ? {} : arg));
    } catch (e) { return Promise.reject(e); }
  }

  // Kullanici beklemeyen adimlara zaman asimi.
  function sureli(p, ms) {
    return new Promise(function (ok, hata) {
      var z = setTimeout(function () { hata(new Error('zaman asimi')); }, ms);
      p.then(function (v) { clearTimeout(z); ok(v); }, function (e) { clearTimeout(z); hata(e); });
    });
  }

  function gizliMi() {
    try {
      return typeof document !== 'undefined' && !!document &&
        (document.visibilityState === 'hidden' || document.hidden === true);
    } catch (e) { return false; }
  }

  // ---- riza + baslatma ----
  function rizaBilgisi(b) {
    if (b && typeof b.privacyOptionsRequirementStatus === 'string') {
      hazirlik.gizlilik = b.privacyOptionsRequirementStatus === 'REQUIRED';
      gizlilikSatiriYaz();
    }
  }

  // Acilis animasyonu (window.AppIntro) suruyorsa 'intro-bitti' olayini bekler; yoksa ya da bittiyse hemen devam.
  // Animasyon takilirsa 4,5 sn sonra beklemeyi birakir: riza akisi asla kilitlenmez.
  function introBekle() {
    return new Promise(function (coz) {
      try {
        var w = typeof window !== 'undefined' ? window : null;
        if (!w || !w.AppIntro || w.AppIntro.bitti !== false || typeof w.addEventListener !== 'function') { coz(); return; }
        var t = setTimeout(bit, 4500);
        function bit() { clearTimeout(t); try { w.removeEventListener('intro-bitti', bit); } catch (e) { /* yok */ } coz(); }
        w.addEventListener('intro-bitti', bit);
      } catch (e) { coz(); }
    });
  }

  function rizaVeBaslat() {
    if (!eklenti || hazirlik.durum === 'calisiyor' || hazirlik.durum === 'tamam') return;
    hazirlik.durum = 'calisiyor';
    sureli(cagir('requestConsentInfo', AYAR.rizaAyari()), ADMOB.cagriMs)
      .then(function (bilgi) {
        rizaBilgisi(bilgi);
        if (bilgi && bilgi.status === 'REQUIRED' && bilgi.isConsentFormAvailable === true) {
          // kullanici etkilesimi: zaman asimi yok
          // Form, acilis animasyonu (js/intro.js) bitene kadar bekler; UMP BASLATMASI (requestConsentInfo) beklemez.
          return introBekle().then(function () { return cagir('showConsentForm'); }).then(function (b) { rizaBilgisi(b); return b; });
        }
        return bilgi;
      })
      .then(izinliyseBaslat)
      .then(null, function () { hazirlik.durum = 'hata'; })
      .then(function () { rizaBitti(); });
  }

  // Riza akisi (UMP formu dahil) sona erdi: js/guncelleme.js gibi dinleyiciler formun ustune binmesin diye haber verilir.
  function rizaBitti() {
    try { window.AppRizaBitti = true; window.dispatchEvent(new CustomEvent('riza-bitti')); } catch (e) { /* eski WebView / test */ }
  }

  // bilgi: riza bilgisi. canRequestAds true ise (gerekirse) initialize + on yukleme.
  function izinliyseBaslat(bilgi) {
    if (!bilgi || bilgi.canRequestAds !== true) { izinYok(); return Promise.resolve(); }
    if (hazirlik.baslatildi) { hazirlik.durum = 'tamam'; onYukle(); return Promise.resolve(); }
    return sureli(cagir('initialize', AYAR.baslatmaAyari()), ADMOB.cagriMs).then(function () {
      hazirlik.baslatildi = true;
      hazirlik.durum = 'tamam';
      onYukle();
    });
  }

  // Reklam istenemez: yuklu / yuklenen reklamlar birakilir (gosterilmekte olana dokunulmaz).
  function izinYok() {
    hazirlik.durum = 'izinYok';
    ['odullu', 'gecis'].forEach(function (tur) {
      var y = yuvalar[tur];
      clearTimeout(y.geriCekilme); y.geriCekilme = null;
      if (y.durum !== 'gosteriliyor') { y.durum = 'bos'; y.nesil++; }
    });
  }

  function cevrimdisiMi() {
    try { return typeof navigator !== 'undefined' && !!navigator && navigator.onLine === false; }
    catch (e) { return false; }
  }

  // cevrimici: 'online' olayindan cagrildi. Haklar bittiyse oturumda bir kez ek deneme.
  function yenidenDene(cevrimici) {
    if (hazirlik.durum !== 'hata' || cevrimdisiMi()) return;   // cevrimdisi: denenmez, hak harcanmaz
    if (hazirlik.yenidenDeneme >= ADMOB.yenidenBaslatma) {
      if (cevrimici !== true || hazirlik.cevrimiciEk) return;
      hazirlik.cevrimiciEk = true;
    }
    hazirlik.yenidenDeneme++;
    rizaVeBaslat();
  }

  // ---- yukleme ----
  function ilkOdulluId() {
    var b = AYAR.BIRIMLER || [];
    for (var i = 0; i < b.length; i++) {
      if (AYAR.tur(b[i]) === 'odullu' && AYAR.birimId(b[i])) return AYAR.birimId(b[i]);
    }
    return null;
  }

  function onYukle() {
    yukle(yuvalar.odullu, yuvalar.odullu.id || ilkOdulluId());
    yukle(yuvalar.gecis, AYAR.birimId('gecis'));
  }

  // Yuva bos, geri cekilme beklemesi yok ve reklam istenebiliyorsa yukler; aksi halde hicbir sey yapmaz.
  function yukle(y, id) {
    if (hazirlik.durum !== 'tamam' || !id || y.durum !== 'bos' || y.geriCekilme) return;
    var nesil = ++y.nesil;
    y.durum = 'yukleniyor';
    y.id = id;
    sureli(cagir(y.t.hazirla, AYAR.yuklemeAyari(id)), ADMOB.cagriMs).then(function (bilgi) {
      if (nesil !== y.nesil || y.durum !== 'yukleniyor') return;
      y.durum = 'hazir';
      y.hata = 0;
      y.zaman = Date.now();
      y.yuklenen = (bilgi && typeof bilgi.adUnitId === 'string') ? bilgi.adUnitId : '';
    }, function () {
      if (nesil !== y.nesil || y.durum !== 'yukleniyor') return;
      y.durum = 'bos';
      y.hata++;
      var ms = Math.min(ADMOB.geriCekilMs * Math.pow(2, y.hata - 1), ADMOB.geriCekilEnCokMs);
      y.geriCekilme = setTimeout(function () { y.geriCekilme = null; yukle(y, y.id); }, ms);
    });
  }

  function yerelHazirMi(id, birim) {
    var y = yuvalar[AYAR.tur(birim)];
    if (!y || hazirlik.durum !== 'tamam') return false;
    if (y.durum === 'hazir' && Date.now() - y.zaman > ADMOB.bayatMs) { y.durum = 'bos'; y.nesil++; }
    if (y.durum === 'hazir') return true;
    yukle(y, id);
    return false;
  }

  // ---- gosterim ----
  function yerelGoster(y) {
    return new Promise(function (bitir) {
      if (hazirlik.durum !== 'tamam' || y.durum !== 'hazir') { bitir(false); return; }
      var odullu = y.tur === 'odullu';
      var o = { acildi: false, odul: false, bitti: false, gitti: false, ertelendi: false, zA: null, zU: null, zN: null };
      y.durum = 'gosteriliyor';
      y.aktif = o;

      function sonuc() { return odullu ? o.odul : true; }
      function son(deger) {
        if (o.bitti) return;
        o.bitti = true;
        clearTimeout(o.zA); clearTimeout(o.zU); clearTimeout(o.zN);
        if (y.aktif === o) y.aktif = null;
        y.durum = 'bos';
        y.nesil++;
        // kisa gecikme; bu surede hazirMi yoklamasi da yukleme baslatmaz
        clearTimeout(y.geriCekilme);
        y.geriCekilme = setTimeout(function () { y.geriCekilme = null; yukle(y, y.id); }, ADMOB.yenidenYukleMs);
        bitir(deger === true);
      }
      function acildi() {
        if (o.acildi || o.bitti) return;
        o.acildi = true;
        clearTimeout(o.zA);
        o.zU = setTimeout(function () {
          o.zU = null;
          // belge gizli: reklam etkinligi hala ustte olabilir (kullanici reklamin ortasinda
          // Home'a basip uzun sure disarida kaldi). Sonuc ertelenir; on plana donuste
          // emniyet agi (ADMOB.onPlanMs) sonuclar, arada gelen Reward / Dismissed gecerli.
          if (gizliMi()) { o.gitti = true; return; }
          son(sonuc());
        }, ADMOB.ustSinirMs);
      }

      o.olay = function (ad) {
        if (o.bitti) return;
        if (ad === 'acildi') acildi();
        else if (ad === 'odul') o.odul = true;
        else if (ad === 'kapandi') son(o.acildi ? sonuc() : (odullu && o.odul));
        else if (ad === 'acilamadi') son(odullu && o.odul);
      };
      o.arkaPlan = function () {
        if (o.bitti) return;
        o.gitti = true;
        clearTimeout(o.zN); o.zN = null;
      };
      o.onPlan = function () {
        if (o.bitti || o.zN || !o.gitti || (!o.acildi && !o.ertelendi)) return;
        o.zN = setTimeout(function () {
          o.zN = null;
          if (gizliMi()) return;
          son(o.acildi ? sonuc() : false);
        }, ADMOB.onPlanMs);
      };

      o.zA = setTimeout(function () {
        if (o.acildi || o.bitti) return;
        if (gizliMi()) { o.ertelendi = true; o.gitti = true; return; }   // reklam ekranda olabilir
        son(false);
      }, ADMOB.acilmaMs);

      cagir(y.t.goster, y.yuklenen ? { adId: y.yuklenen } : {}).then(function () {
        if (o.bitti) return;
        if (odullu) { o.odul = true; acildi(); }   // odul kazanildi (reklam hala ekranda)
      }, function () {
        if (o.bitti) return;
        if (!o.acildi) son(false);                  // Showed'dan once red: acilamadi
        // Showed'dan sonra red (REWARDED_AD_CANCELLED): sonuc Dismissed'da
      });
    });
  }

  // ---- olaylar ----
  function olaylariDinle() {
    ['odullu', 'gecis'].forEach(function (tur) {
      var y = yuvalar[tur], t = y.t;
      [['acildi', t.acildi], ['acilamadi', t.acilamadi], ['kapandi', t.kapandi], ['odul', t.odul]].forEach(function (c) {
        if (!c[1]) return;
        try {
          var r = eklenti.addListener(c[1], function () {
            try { if (y.aktif) y.aktif.olay(c[0]); } catch (e) { /* yok say */ }
          });
          if (r && typeof r.then === 'function') r.then(null, function () {});
        } catch (e) { /* dinlenemedi: Showed gelmez, gosterim zaman asimiyla false */ }
      });
    });
  }

  function sayfaOlaylari() {
    function aktifler(fn) {
      ['odullu', 'gecis'].forEach(function (t) { var a = yuvalar[t].aktif; if (a) fn(a); });
    }
    function arka() { aktifler(function (a) { a.arkaPlan(); }); }
    function on() { aktifler(function (a) { a.onPlan(); }); }
    try {
      if (typeof document !== 'undefined' && document && typeof document.addEventListener === 'function') {
        document.addEventListener('visibilitychange', function () {
          if (gizliMi()) arka();
          else { on(); yenidenDene(); }
        });
      }
    } catch (e) { /* yok */ }
    try {
      if (typeof window.addEventListener === 'function') {
        window.addEventListener('blur', arka);
        window.addEventListener('focus', on);
        window.addEventListener('online', function () { yenidenDene(true); });
      }
    } catch (e) { /* yok */ }
  }

  // ---- gizlilik secenekleri (UMP privacyOptionsRequirementStatus 'REQUIRED', AB) ----
  // Ayarlar alt bilgisindeki #reklamGizlilikSatir yalniz bu durumda gorunur.
  function gizlilikSecenekleriGerekli() { return !!(eklenti && saglayici === YEREL && hazirlik.gizlilik); }

  // Promise<boolean>: form acildiysa true. Formdan sonra riza bilgisi yeniden okunur
  // (canRequestAds degisebilir: reklam yuklemesi durur ya da baslar).
  function gizlilikSecenekleriAc() {
    if (!gizlilikSecenekleriGerekli() || hazirlik.gizlilikAcik) return Promise.resolve(false);
    hazirlik.gizlilikAcik = true;
    return cagir('showPrivacyOptionsForm').then(function () { return true; }, function () { return false; })
      .then(function (acildi) {
        return sureli(cagir('requestConsentInfo', AYAR.rizaAyari()), ADMOB.cagriMs).then(function (b) {
          rizaBilgisi(b);
          if (!b || b.canRequestAds !== true) { izinYok(); return; }
          if (hazirlik.durum === 'tamam' || hazirlik.durum === 'calisiyor') return;
          hazirlik.durum = 'calisiyor';
          return izinliyseBaslat(b).then(null, function () { hazirlik.durum = 'hata'; });
        }).then(function () { return acildi; }, function () { return acildi; });
      })
      .then(function (acildi) { hazirlik.gizlilikAcik = false; return acildi; });
  }

  function belgeOgesi(id) {
    try {
      return (typeof document !== 'undefined' && document && typeof document.getElementById === 'function')
        ? document.getElementById(id) : null;
    } catch (e) { return null; }
  }
  function gizlilikSatiriYaz() {
    var s = belgeOgesi('reklamGizlilikSatir');
    if (s) s.hidden = !gizlilikSecenekleriGerekli();
  }
  function gizlilikSatiriKur() {
    var d = belgeOgesi('reklamGizlilikBtn');
    try { if (d && typeof d.addEventListener === 'function') d.addEventListener('click', function () { gizlilikSecenekleriAc(); }); }
    catch (e) { /* yok */ }
  }

  function admobKur() {
    if (typeof AYAR.baslatmaAyari !== 'function' || typeof AYAR.rizaAyari !== 'function' ||
        typeof AYAR.yuklemeAyari !== 'function') return;
    eklenti = eklentiBul();
    if (!eklenti) return;
    olaylariDinle();
    sayfaOlaylari();
    gizlilikSatiriKur();
    rizaVeBaslat();
  }

  var YEREL = {
    ad: 'yerel',
    hazirMi: function (id, birim) { return yerelHazirMi(id, birim); },
    odullu: function () { return yerelGoster(yuvalar.odullu); },
    gecis: function () { return yerelGoster(yuvalar.gecis); }
  };

  var YOK = {
    ad: 'yok',
    hazirMi: function () { return false; },
    odullu: function () { return Promise.resolve(false); },
    gecis: function () { return Promise.resolve(false); }
  };

  var saglayici = sahteMod() ? SAHTE : (yerelMi() ? YEREL : YOK);
  if (saglayici === YEREL) admobKur();   // riza + baslatma arka planda; oyun beklemez

  // ---------------------------------------------------------------
  // TEMEL API
  // ---------------------------------------------------------------
  function destekleniyor() { return saglayici !== YOK; }

  function hazirMi(birim) {
    if (!destekleniyor()) return false;
    var id = AYAR.birimId(birim);
    if (!id) return false;                 // bilinmeyen birim / release'te yer tutucu
    try { return !!saglayici.hazirMi(id, birim); } catch (e) { return false; }
  }

  function acikMi() { return mesgul; }

  // Promise<{odul:boolean}>. Odulu CAGIRAN verir, yalnizca odul:true ise.
  function odulluGoster(birim) {
    if (mesgul || AYAR.tur(birim) !== 'odullu' || !hazirMi(birim)) return Promise.resolve({ odul: false });
    mesgul = true;
    var p;
    try { p = Promise.resolve(saglayici.odullu(AYAR.birimId(birim), birim)); }
    catch (e) { p = Promise.resolve(false); }
    return p.then(function (r) { return r === true; }, function () { return false; })
      .then(function (odul) {
        mesgul = false;
        durum.sonOdullu = Date.now();     // izlendi ya da kapatildi: 3 dk gecis yok
        return { odul: odul };
      });
  }

  // Bolum tamamlandi ANINDA (kazanma ekrani acilirken) cagrilir. Yalnizca
  // 'kacis' ve 'ss' sayilir; diger oyunlarda bir sey yapmaz. Donus: sayac.
  function bolumTamamlandi(baglam) {
    if (baglam && KURAL.oyunlar[baglam.oyun]) durum.sayac++;
    return durum.sayac;
  }

  // Bolum tamamlandi ekranindan CIKARKEN (Sonraki / Haritaya) cagrilir; kurallar
  // burada uygulanir. Promise<{gosterildi:boolean, neden:string}>. Oyun bunu
  // beklemeden de devam edebilir ama beklemesi onerilir (reklam kapaninca devam).
  function gecisGoster(baglam) {
    if (mesgul) return Promise.resolve({ gosterildi: false, neden: 'mesgul' });
    var neden = gecisKarari(durum, baglam, Date.now(), noAdsMi());
    if (!neden && !hazirMi('gecis')) neden = 'hazirDegil';     // sayac korunur, sonra yine denenir
    if (neden) return Promise.resolve({ gosterildi: false, neden: neden });
    mesgul = true;
    var p;
    try { p = Promise.resolve(saglayici.gecis(AYAR.birimId('gecis'))); }
    catch (e) { p = Promise.resolve(false); }
    return p.then(function (r) { return r === true; }, function () { return false; })
      .then(function (oldu) {
        mesgul = false;
        if (oldu) { durum.sonGecis = Date.now(); durum.sayac = 0; }
        return { gosterildi: oldu, neden: oldu ? '' : 'hata' };
      });
  }

  // 'gizli' (destek yok: dugmeyi hic gosterme) | 'pasif' (hazir degil: pasif +
  // "Reklam hazır değil") | 'hazir'
  function dugmeDurumu(birim) {
    if (!destekleniyor()) return 'gizli';
    return hazirMi(birim) ? 'hazir' : 'pasif';
  }

  // ---------------------------------------------------------------
  // ORTAK PENCERE (secim + ikinci sans). Siniflar style.css "REKLAM" bolumunde.
  // ---------------------------------------------------------------
  var KAMERA_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 7l-7 5 7 5V7Z"/>' +
    '<rect x="1" y="5" width="15" height="14" rx="2"/></svg>';
  var HAZIR_DEGIL = 'Reklam hazır değil';

  var acikPencere = null;   // { kapat(deger) }

  // o: { baslik, metin, secenekler:[{deger, etiket, alt, birim, pasif}], iptal, esit }
  // Donus: Promise<deger | null>. Reklamli secenek (birim verilmis) tiklaninca reklam
  // burada oynatilir; deger YALNIZCA odul:true ise doner, degilse null.
  function pencere(o) {
    return new Promise(function (bitir) {
      // reklam oynarken yeni pencere acilmaz; oynayan reklama ve onun odulune dokunulmaz
      if (mesgul || (acikPencere && acikPencere.bekliyorMu())) { bitir(null); return; }
      if (acikPencere) acikPencere.kapat(null);
      var gorunen = (o.secenekler || []).filter(function (s) { return !s.birim || dugmeDurumu(s.birim) !== 'gizli'; });
      if (!gorunen.length) { bitir(null); return; }

      var kok = document.querySelector('.phone') || document.body;
      var ortu = document.createElement('div');
      ortu.className = 'rk-ortu';
      ortu.setAttribute('role', 'dialog');
      ortu.setAttribute('aria-modal', 'true');
      try {                               // yalniz gorunum: pencere o anki oyunun rengini alir (yoksa marka turkuazi)
        var ekranRenk = getComputedStyle(kok.querySelector('.app-screen:not(.offstage)'));
        ['--vurgu', '--vurgu-rgb', '--vurgu-yazi'].forEach(function (j) { ortu.style.setProperty(j, ekranRenk.getPropertyValue(j)); });
      } catch (e) {}
      var kart = document.createElement('div');
      kart.className = 'rk-kart';
      if (o.baslik) {
        var b = document.createElement('div');
        b.className = 'rk-baslik';
        b.textContent = o.baslik;
        kart.appendChild(b);
      }
      if (o.metin) {
        var m = document.createElement('div');
        m.className = 'rk-metin';
        m.textContent = o.metin;
        kart.appendChild(m);
      }
      var liste = document.createElement('div');
      liste.className = 'rk-dugmeler' + (o.esit ? ' esit' : '');
      kart.appendChild(liste);

      var dugmeler = [], bekliyor = false, bitti = false, yoklama = null;

      function dugmeYaz(k) {
        var s = k.s, d = k.el, reklamli = !!s.birim;
        var st = reklamli ? dugmeDurumu(s.birim) : 'hazir';
        var pasif = !!s.pasif || st === 'pasif';
        d.disabled = pasif || bekliyor;
        d.classList.toggle('pasif', pasif);
        d.innerHTML = '';
        var ana = document.createElement('span');
        ana.className = 'rk-btn-ana';
        if (reklamli) ana.innerHTML = KAMERA_SVG;
        ana.appendChild(document.createTextNode(reklamli && st === 'pasif' ? HAZIR_DEGIL : s.etiket));
        d.appendChild(ana);
        if (s.alt && !(reklamli && st === 'pasif')) {
          var alt = document.createElement('span');
          alt.className = 'rk-btn-alt';
          alt.textContent = s.alt;
          d.appendChild(alt);
        }
      }

      gorunen.forEach(function (s) {
        var d = document.createElement('button');
        d.type = 'button';
        d.className = 'rk-btn ' + (s.birim ? 'rk-reklam' : 'rk-normal');
        var k = { s: s, el: d };
        dugmeYaz(k);
        d.addEventListener('click', function () {
          if (bekliyor || d.disabled) return;
          if (!s.birim) { kapat(s.deger); return; }
          bekliyor = true;
          dugmeler.forEach(dugmeYaz);
          odulluGoster(s.birim).then(function (r) { kapat(r.odul ? s.deger : null); });
        });
        dugmeler.push(k);
        liste.appendChild(d);
      });

      if (o.iptal) {
        var ip = document.createElement('button');
        ip.type = 'button';
        ip.className = 'rk-iptal';
        ip.textContent = o.iptal;
        ip.addEventListener('click', function () { if (!bekliyor) kapat(null); });
        kart.appendChild(ip);
      }

      ortu.appendChild(kart);
      kok.appendChild(ortu);

      // hazir olmayan reklam sonradan yuklenirse dugme kendiliginden acilsin
      if (gorunen.some(function (s) { return !!s.birim; })) {
        yoklama = setInterval(function () { if (!bekliyor) dugmeler.forEach(dugmeYaz); }, 1000);
      }

      function kapat(deger) {
        if (bitti) return;
        bitti = true;
        clearInterval(yoklama);
        if (ortu.parentNode) ortu.parentNode.removeChild(ortu);
        if (acikPencere === kayit) acikPencere = null;
        bitir(deger === undefined ? null : deger);
      }
      var kayit = { kapat: kapat, bekliyorMu: function () { return bekliyor; } };
      acikPencere = kayit;
    });
  }

  // Acik pencereyi "vazgec / hayir" (null) ile kapatir; reklam oynarken kapatmaz.
  // Donus: pencere kapatildiysa true.
  function pencereKapat() {
    if (!acikPencere || acikPencere.bekliyorMu()) return false;
    acikPencere.kapat(null);
    return true;
  }

  // Telefonun geri tusu kancasi: core.js popstate isleyicisi EN BASTA cagirir.
  // Donus true ise geri tusu burada tuketildi; core.js ekrani degistirmez, gecmis
  // kaydini yeniden iter. Acik pencere "vazgec / hayir" sayilir; reklam oynarken
  // (sahte katman ya da pencerede bekleyen reklam) geri tusu yok sayilir.
  function geriTusu() {
    if (mesgul) return true;
    if (acikPencere) { pencereKapat(); return true; }
    return false;
  }

  // Genel secim penceresi. Ornek (Kacis ipucu):
  //   Reklam.secim({ baslik:'İpucu', secenekler:[
  //     { deger:'altin',  etiket:'20 altın', alt:'Tek hamle', pasif: AppGold.get() < 20 },
  //     { deger:'reklam', etiket:'Reklam izle', alt:'10 hamleye kadar', birim:'ipucu_joker' } ],
  //     iptal:'Vazgeç' }).then(function (d) { ... d: 'altin' | 'reklam' (odul alindi) | null });
  // Reklam desteklenmiyorsa reklamli secenek hic cizilmez; gorunen secenek kalmazsa
  // pencere acilmadan null doner.
  function secim(o) { return pencere(o || {}); }

  // Ikinci sans penceresi. Promise<boolean>: true YALNIZCA reklam sonuna kadar
  // izlendiyse. Destek yoksa pencere hic acilmaz, hemen false. Iki dugme esit belirginlikte.
  function ikinciSans(o) {
    o = o || {};
    if (!destekleniyor()) return Promise.resolve(false);
    return pencere({
      baslik: o.baslik || 'Devam etmek ister misin?',
      metin: o.metin || '',
      esit: true,
      secenekler: [
        { deger: true, etiket: o.evet || 'Reklam izle, devam et', birim: 'ikinci_sans' },
        { deger: false, etiket: o.hayir || 'Hayır, bitir' }
      ]
    }).then(function (d) { return d === true; });
  }

  return {
    destekleniyor: destekleniyor,
    hazirMi: hazirMi,
    odulluGoster: odulluGoster,
    gecisGoster: gecisGoster,
    bolumTamamlandi: bolumTamamlandi,
    dugmeDurumu: dugmeDurumu,
    acikMi: acikMi,
    secim: secim,
    ikinciSans: ikinciSans,
    pencereKapat: pencereKapat,
    geriTusu: geriTusu,
    noAdsMi: noAdsMi,
    gizlilikSecenekleriGerekli: gizlilikSecenekleriGerekli,
    gizlilikSecenekleriAc: gizlilikSecenekleriAc,
    HAZIR_DEGIL: HAZIR_DEGIL,
    KAMERA_SVG: KAMERA_SVG,
    // saf kural + test kancalari (oyunlar kullanmaz)
    gecisKarari: gecisKarari,
    KURAL: KURAL,
    _durum: function () { return { sonGecis: durum.sonGecis, sonOdullu: durum.sonOdullu, sayac: durum.sayac }; },
    _saglayici: function () { return saglayici.ad; },
    _admob: function () {
      return { ADMOB: ADMOB, eklenti: !!eklenti, durum: hazirlik.durum, yenidenDeneme: hazirlik.yenidenDeneme,
        gizlilik: hazirlik.gizlilik, odullu: yuvalar.odullu.durum, gecis: yuvalar.gecis.durum,
        odulluId: yuvalar.odullu.id, gecisId: yuvalar.gecis.id };
    },
    _saglayiciAyarla: function (s) { saglayici = s; }
  };
})();
