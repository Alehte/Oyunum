// reklamAyar.js — reklam birim kimlikleri TEK yerde.
// Yuklenme sirasi: core.js -> reklamAyar.js -> reklam.js -> marketKatalog.js -> market.js
//
// REKLAM_TEST = true  : Google'in TEST kimlikleri kullanilir (gelistirme).
//                       Tarayicidaki sahte reklam modu (?reklamTest=1 / =2) yalnizca bu
//                       bayrak acikken calisir. Yerel uygulamada AdMob'a isTesting ve
//                       initializeForTesting da bu bayrakla gider (baslatmaAyari / yuklemeAyari).
// REKLAM_TEST = false : gercek (release) kimlikler (uretim surumu, varsayilan). Yer tutucu ('YAPISTIR_ID') kalan
//                       birim "hazir degil" sayilir: reklam gosterilmez, hata verilmez.
//
// UYARI: gercek kimliklerle gelistirirken / denerken KENDI REKLAMINA ASLA TIKLAMA.
// AdMob bunu gecersiz trafik sayar, hesap askiya alinabilir. Gelistirme hep TEST
// kimlikleriyle (REKLAM_TEST = true) yapilir.
//
// Birim adlari (oyunlar yalnizca bunlari bilir):
//   ipucu_joker : Kacis ipucu, Sirala Dur jokerleri   (odullu)
//   ikinci_sans : kayip aninda "devam et"             (odullu)
//   altin_x2    : market +200 altin ve %20 indirim    (odullu; adi tarihsel)
//   gecis       : bolum arasi gecis reklami           (gecis)

window.ReklamAyar = (function () {
  'use strict';

  var REKLAM_TEST = false;

  var YER_TUTUCU = 'YAPISTIR_ID';

  // Google'in herkese acik TEST kimlikleri
  var TEST = {
    uygulama: 'ca-app-pub-3940256099942544~3347511713',
    odullu:   'ca-app-pub-3940256099942544/5224354917',
    gecis:    'ca-app-pub-3940256099942544/1033173712'
  };

  // Gercek kimlikler (release)
  var GERCEK = {
    uygulama: 'ca-app-pub-2250901316269310~9912780818',
    birimler: {
      ipucu_joker: 'ca-app-pub-2250901316269310/3715164437',
      ikinci_sans: 'ca-app-pub-2250901316269310/6421218822',
      altin_x2:    'ca-app-pub-2250901316269310/5467229808',
      gecis:       'ca-app-pub-2250901316269310/5223687222'   // gecis_bolum_arasi
    }
  };

  var TUR = { ipucu_joker: 'odullu', ikinci_sans: 'odullu', altin_x2: 'odullu', gecis: 'gecis' };

  // YAS / ICERIK HEDEFLEMESI (yalniz yerel uygulama, AdMob eklentisi). Tek yer burasi.
  //   maxAdContentRating 'ParentalGuidance' : en cok PG icerikli reklam (G + PG).
  //   tagForChildDirectedTreatment false    : uygulama cocuklara yonelik (COPPA) isaretlenmez.
  //   tagForUnderAgeOfConsent false         : kullanici AB riza yasinin altinda isaretlenmez.
  var HEDEFLEME = {
    maxAdContentRating: 'ParentalGuidance',
    tagForChildDirectedTreatment: false,
    tagForUnderAgeOfConsent: false
  };

  // AdMob.initialize secenekleri. initializeForTesting REKLAM_TEST'e bagli (test cihazi listesi bos).
  function baslatmaAyari() {
    return {
      initializeForTesting: REKLAM_TEST,
      testingDevices: [],
      tagForChildDirectedTreatment: HEDEFLEME.tagForChildDirectedTreatment,
      tagForUnderAgeOfConsent: HEDEFLEME.tagForUnderAgeOfConsent,
      maxAdContentRating: HEDEFLEME.maxAdContentRating
    };
  }

  // AdMob.requestConsentInfo (UMP) secenekleri. debugGeography / test cihazi verilmez.
  function rizaAyari() {
    return { tagForUnderAgeOfConsent: HEDEFLEME.tagForUnderAgeOfConsent };
  }

  // prepareRewardVideoAd / prepareInterstitial secenekleri. isTesting REKLAM_TEST'e bagli.
  function yuklemeAyari(id) {
    return { adId: id, isTesting: REKLAM_TEST };
  }

  function gecerliId(id) { return typeof id === 'string' && id !== '' && id.indexOf(YER_TUTUCU) < 0; }

  // Birimin kimligi; bilinmeyen birim ya da yer tutucu ise null.
  function birimId(birim) {
    if (!Object.prototype.hasOwnProperty.call(TUR, birim)) return null;
    var id = REKLAM_TEST ? TEST[TUR[birim]] : GERCEK.birimler[birim];
    return gecerliId(id) ? id : null;
  }

  return {
    REKLAM_TEST: REKLAM_TEST,
    YER_TUTUCU: YER_TUTUCU,
    BIRIMLER: Object.keys(TUR),
    tur: function (birim) { return Object.prototype.hasOwnProperty.call(TUR, birim) ? TUR[birim] : null; },
    uygulamaId: function () { return REKLAM_TEST ? TEST.uygulama : GERCEK.uygulama; },
    birimId: birimId,
    baslatmaAyari: baslatmaAyari,
    rizaAyari: rizaAyari,
    yuklemeAyari: yuklemeAyari
  };
})();
