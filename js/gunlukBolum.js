// gunlukBolum.js — GÜNLÜK GÖREV bölümleri (Kaçış? + Sırala Dur). DOM yok, kayıt yok; yalnız "gün numarası -> bölüm".
// Aynı takvim gününde her cihaz aynı bölümü kurar: sunucu yok, Math.random yok. Gün numarası js/gunluk.js gunNo()'dan gelir
// (1970-01-01 = 0, yerel takvim günü).
//
// Bölümler bir CEVRIM (728 gün = 104 hafta) boyunca farklıdır, sonra başa döner. 728 gün de tools/gunlukUret.js ile üretilirken
// çözücüden geçti; tools/gunlukTest.js hepsini yeniden doğrular. Telefonda arama yapılmaz: tablo, o güne uyan tohumun sırasını verir.
// Haftanın günü bölümün türünü belirler (HAFTA); zorluk hep orta bantta kalır, hafta sonu biraz artar.
(function (global) {
  'use strict';

  var CEVRIM = 728;                       // 7'nin katı: tür haftanın gününe oturur
  var TEMEL = [[2, 18], [3, 25], [4, 27], [5, 30]], SIKI = [[2, 26], [3, 30], [4, 26], [5, 18]], UZUN = [[4, 25], [5, 30], [6, 25], [7, 20]];

  // Haftanın günü (0 = pazar). Kaçış ölçüleri: M gereken yılan, D zincir derinliği, tuzak = gerekmeyen yılan (tools/kacisCozTest.js).
  var KACIS_HAFTA = [
    { cols: 19, rows: 23, M: 22, D: 8,  tuzak: 21, boy: TEMEL },   // pazar
    { cols: 17, rows: 21, M: 18, D: 7,  tuzak: 18, boy: TEMEL },   // pazartesi
    { cols: 15, rows: 19, M: 20, D: 7,  tuzak: 17, boy: SIKI  },   // salı: küçük, sıkışık
    { cols: 19, rows: 23, M: 17, D: 9,  tuzak: 15, boy: UZUN  },   // çarşamba: uzun yılanlar
    { cols: 18, rows: 22, M: 19, D: 10, tuzak: 16, boy: TEMEL },   // perşembe: derin zincir
    { cols: 18, rows: 22, M: 20, D: 8,  tuzak: 20, boy: TEMEL },   // cuma
    { cols: 16, rows: 20, M: 22, D: 8,  tuzak: 18, boy: SIKI  }    // cumartesi
  ];
  // Sırala Dur: renk sayısı, şişe boyu ağırlıkları [3'lük, 4'lük, 5'lik], perdeli şişe sayısı.
  var SIRALA_HAFTA = [
    { renk: 8, kap: [1, 2, 1], perde: 2 },
    { renk: 7, kap: [0, 1, 0], perde: 0 },
    { renk: 7, kap: [1, 2, 1], perde: 0 },
    { renk: 7, kap: [0, 1, 0], perde: 2 },
    { renk: 8, kap: [1, 2, 1], perde: 0 },
    { renk: 8, kap: [0, 1, 0], perde: 2 },
    { renk: 8, kap: [1, 1, 1], perde: 0 }
  ];

  // @@TABLO-BASI (tools/gunlukUret.js yazar; elle düzenlenmez)
  var KACIS_TABLO = '05080000000000090000000201030502020002000202000a02000201060003060100020104000001020100000005030006050003000003000207000000000f03010000000a0202030001030600000307000100020g03040502020006080702000b030000060101000007000201020900040101000100010m00020700040b000007000302000302070301040402000201010002050002000002030204020400010302030601000300000008000304050001060403030208020100050001090104050500010c01010603070502010309020204000i0202020009080403050100040200020000020300000009000007000a030101020007010301030h0002010e040200080e00040300020d080202010000020e0002000607060105050507000801000e0000050j020501010100010d040000010100010101040002010a030200030a03030002040400000204010003010701030106000000060000040103050703040302000604000003000501010107010401030002050202080301070200050200000302030001000j03010700000501020508010701020f0304020002030300050005000700070706050109000503000001000603010505040c00020304020501020a0000000000010001000207020401010200000g000000000102000302030602000b000002020204030004020601070c0200000601030i0500090104060002000405020406030100000105060a080005010105000006010100020602010004070001000d0600010609040000000203000502020204010102030308070103030204060606010700050e050105000202030009000600020501000304000209030x0000070601000301010707000100020702010100040b03000300010402070101000100000402040b010909040401020203090601000200020901040100020004010003040704030400020305040001020004070v05040001040005040500010102020001010001000101000000000005000800000200';
  var SIRALA_TABLO = '00r100p000r000q000k000j000m100o000o501q002r000o000l000k001o100p000p400r200m000l000l301q100o202p000q400n001o000k000q000n101r401o000n300n000m100o000p400p001n100l000k001l000r000p100r000o000l001l000k000o000p000n100r200n000m100m000o100o000n201p300l000m000k201o001p202q000q200l100m000l000p100n101p101r000k000j000l001r100p300r000p000n000n000l002q300p000r800o000l300l100l500p100p000q004q400l000o100n101m400m001n001o000k000m200m600p300o300p100r200k000n000j001p500r000r700p000k100m000n100q300o000q800o200n000j100n201q300r000o100m100l000n200l000q000q100r100q801l000m002l601q100o000o201p700k200m100l000q200p001r100o200m000l000n000r000p000p001q000n301n300n102r100o200m000q000n000j000k000r300o000p401q300k000j300m000q500o000r000q200m200m000j000q300q401q400r400l000m000l000p000n000q100q000m000n500k000r700p101r000q100m000o000o200q600q001r000n200k001k000o200n700q000p500n000k602n000k000o000q102q301p000l001k000m001o000p200o000q100l000o200o000q000q000r100o000j002m100m001n000r100r000o000m201o700o701q200m701p204r100n200k000m001r000p102n001n301o000o000n303n500o100r100q000l000l500n000r000p001o600p100o400l000l000r000o000q300r000m200k000k000q500p101o000n300n600o000o400m000q000p400q200k200k700k002r100o000r000n000j002m000n001q400o200qd00q300o000o000n000r900q001r100r000l101k000k100q100o000p000r300o002j000k400n001r300o000n100l000m000l000o000p100m400o200l100l000l103p000o802o200n000o001k100l002r000q200o002n000k001n000k101r200n005m203m000l000o000m302q400p400o300n700n302m000o000r000p002q001r000n000m100o300q700q000r901r300l000n200n000p200n000r100n200j000l200m000q200q202m000r000l000m000n300q000r000r000r700m400l000k000p000o001p300p100j000m000l000q201o000n000r000m100j000l500p100o101p000q000l100k500l300p000p000q000o200n000m000l000n200o800o300o200m000m000j602r100m000r001m000k000n000l400p100p001o200p400l101n000l001o100m000o001m100o201l000k000r400m300m100r400n300l000l200p600o001q100o500k000o400n000q300q000o001m000k200o200l100o000n000m000m500k000l000o000p000p001q000m000m200j000n300n400m000p001q000n000n200l101r300o000q200n600l000m000m100o100n001m000n100l601n100m000o300q000m000ra00j000n000m000n100r100p201n400n000l000k000o000q000m000q100l000k100l600o400p300q000o400m000m300l000p000p000p000q600l100o000n100q000n200p000q401m000o200l001p000o000r300q000l100l000m000o000m102q100p200k400n000n003p100p000r004p000l000l000m000p000q000r000p000m000j000l000p000p000q000r200m100k000o000q100p002n500q000k000j000k200q000n101q300q000n000m000n000q500p500p000p200n001o200k000p000o000m100q000m400n100m000q000q002r200r000n000m600n001q100p300r000n000m400n000l100m100o002n500o000k000k600k000r300p100p102r000j000l000n200p500m000m100q200o000n100k500r000o001p001q200l501m000l000m000p004q100n400n001l100l000q000q500p000o300k000k000l000n000o000p402o000o000k000m001o000q000n000o100l600n000k000r101p000p001q000l000m000m001o500n000o001q000l100l000l300m300n000q000p200n002o000k000r000o602q000p000k000k000n000q300o001m000r100j000n000l000o001n000p002p700l001o000j1';
  // @@TABLO-SONU

  function sira(gun) { return ((gun % CEVRIM) + CEVRIM) % CEVRIM; }
  function haftaGunu(gun) { return ((gun + 4) % 7 + 7) % 7; }          // 1970-01-01 perşembe

  // ---- Kaçış? ----  tablo: gün başına 2 hane (36'lık) = tohum sırası
  function kacisTohum(s, alt) { return s * 7919 + alt * 104729 + 777013; }
  function kacisAyar(gun) { return KACIS_HAFTA[haftaGunu(gun)]; }
  function kacisKur(gun, alt) {
    var h = kacisAyar(gun), K = global.KacisKur;
    var ys = K.kur(h, K.mulberry32(kacisTohum(sira(gun), alt)));
    if (!ys) return null;
    var P = global.KACIS_PALET || [];
    return { cols: h.cols, rows: h.rows, gun: gun, snakes: ys.map(function (hs, i) {
      var y = { id: i === 0 ? 'green' : 's' + (i - 1), color: P[i], cells: hs };
      if (i === 0) y.isHero = true;
      return y;
    }) };
  }
  function kacis(gun) { return kacisKur(gun, parseInt(KACIS_TABLO.substr(sira(gun) * 2, 2), 36)); }

  // ---- Sırala Dur ----  tablo: gün başına 4 hane (36'lık) = tohum sırası (2), en kısa çözüm (1), tuzak yüzdesi (1)
  function siralaTohum(s, k) { return (Math.imul(s + 5000, 2654435761) ^ Math.imul(k + 1, 0x85EBCA6B)) >>> 0; }
  function siralaProfil(gun) {
    var h = SIRALA_HAFTA[haftaGunu(gun)];
    return { bolumNo: 0, gun: gun, renk: h.renk, bos: 2, kapasiteAgirlik: h.kap, gizliTup: h.perde, gizliTam: h.perde > 0,
             tuzakAlt: 0, tuzakUst: 20, tanitim: null };
  }
  function sirala(gun) {
    var s = sira(gun), t = SIRALA_TABLO.substr(s * 4, 4);
    // hamle bütçesi normal bölümlerle aynı oran: en kısa çözümün 1,3 katı (tools/suSiralaUret.js butce)
    return global.SuSirala.bolumKur(siralaProfil(gun), siralaTohum(s, parseInt(t.substr(0, 2), 36)),
      parseInt(t[3], 36), Math.ceil(parseInt(t[2], 36) * 13 / 10));
  }

  var API = { CEVRIM: CEVRIM, KACIS_HAFTA: KACIS_HAFTA, SIRALA_HAFTA: SIRALA_HAFTA, sira: sira, haftaGunu: haftaGunu,
    kacisAyar: kacisAyar, kacisKur: kacisKur, kacis: kacis, siralaProfil: siralaProfil, siralaTohum: siralaTohum, sirala: sirala };
  global.GunlukBolum = API;
})(window);
