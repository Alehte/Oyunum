// marketKatalog.js — MARKET tema tablosu. SAF VERI, mantik yok.
//
// TEK URUN = TEK TEMA
// Bir tema satin alininca / kutudan cikinca BES oyuna birden uygulanir:
//   deri : Kacis? yilan derisi            (ozel bolumlerde uygulanmaz)
//   karo : Hedef 2048 karolari + tahta zemini
//   blok : Tempo Kup bloklari
//   sise : Sirala Dur cam sisesi + kapagi  (sivi renkleri oyunun kendi paleti)
//          siluet (govde bicimi) nadirlikle zenginlesir:
//            siradan  -> standart tup
//            nadir    -> omuzlu (Murekkep), bombeli (Kiraz), damla (Sedef),
//                         koseli (Obsidyen)
//            ender    -> vazo (Cini), iksir (Vitray), bogumlu (Tavus)
//            efsanevi -> kum saati (Lav)
//          Siluet yalnizca gorseldir; kapasite ve dokme degismez.
//   isik : Ates Bocegi isigi, tozu, izi ve karanlik tonu; ayrica (tasarim 12.3) 4 bolge zemin tonu,
//          engel dolgu/kenar, bocek govdesi, halo, uzak katman tonu ve tehlike tonu
//   ton  : ana ekran + market icin renk tonu (yari saydam CSS gradyani)
// Oyunlarin kendi arka planlari temayla DEGISMEZ (istisna: Karanlikta Suzul bolge tonlari, isik.bolgeler).
//
// KURAL: 'varsayilan' temanin butun parcalari { yerlesik:true } seklindedir;
// bu "oyun hicbir seyi ezmesin, kendi cizimi aynen kalsin" demektir.
//
// Efsanevi temalarda `animasyon` alani vardir; hareketi style.css yapar.
// Diger kademelerde animasyon YOK.

window.AppMarketKatalog = (function () {
  'use strict';

  // ---------------------------------------------------------------
  // NADIRLIK KADEMELERI
  // fiyat : Gunun Seckisi'ndeki dogrudan satis fiyati (jeton)
  // ---------------------------------------------------------------
  var NADIRLIK = {
    siradan:  { ad: 'Sıradan',  renk: '#8A8F98', parlak: '#B9BEC7', fiyat: 800,  sira: 0 },
    nadir:    { ad: 'Nadir',    renk: '#3B82F6', parlak: '#7DAEFF', fiyat: 1800, sira: 1 },
    ender:    { ad: 'Ender',    renk: '#A855F7', parlak: '#CB93FF', fiyat: 4000, sira: 2 },
    efsanevi: { ad: 'Efsanevi', renk: '#FBBF24', parlak: '#FFDA7A', fiyat: 8000, sira: 3 }
  };

  // ---------------------------------------------------------------
  // KUTULAR — ihtimal toplami 1.00. Once nadirlik cekilir, sonra o
  // nadirlikten bir tema. Sahip olunan tema cikmaz; bos grubun orani
  // dolu gruplara orantili dagitilir (bkz. market.js sandikDagilimi).
  // ---------------------------------------------------------------
  var SANDIKLAR = [
    { id: 'gumus', ad: 'Gümüş Kutu', fiyat: 1000, renk: '#B8C4D4',
      ihtimal: { siradan: 0.59375, nadir: 0.35625, ender: 0.05, efsanevi: 0 } },
    { id: 'altin', ad: 'Altın Kutu', fiyat: 3500, renk: '#F0B93C',
      ihtimal: { siradan: 0.10, nadir: 0.35, ender: 0.30, efsanevi: 0.25 } }
  ];

  var YERLESIK = { yerlesik: true };

  var TEMALAR = [

    // =============================================================
    // VARSAYILAN — ucretsiz, bastan sahip, seckiye/kutuya girmez
    // =============================================================
    { id: 'varsayilan', ad: 'Varsayılan', nadirlik: 'siradan', varsayilan: true,
      ton: YERLESIK, deri: YERLESIK, karo: YERLESIK, blok: YERLESIK, sise: YERLESIK, isik: YERLESIK },

    // #############################################################
    // TOPRAK (siradan) — islak kakao toprak, kuru kil, yosun. Mat ve sicak.
    // #############################################################
    {
      id: 'toprak', ad: 'Toprak', nadirlik: 'siradan',
      ton: { css: 'linear-gradient(175deg, rgba(122,84,46,.46) 0%, rgba(58,40,22,.50) 55%, rgba(30,20,12,.62) 100%)' },
      isik: { isik: '#F2C078', toz: '#FFE0A8', vurgu: '#9CCB6A', karanlik: '#120C07',
              iz: { renk: '#D99A4E', sekil: 'cizgi' },
              bolgeler: ['#3A3A1C', '#46281C', '#2A3A30', '#493919'],
              engel: { dolgu: '#150D07', kenar: '#F3E3CC' }, uzak: '#C49A6C',
              govde: { koyu: '#201408', kin: '#3C2814', plaka: '#4C341E', kanat: '#FFF2DE' },
              halo: '#E8A050', haloHalka: 0.16, tehlike: { ton: '#C8501A', bitki: '#9CCB6A' } },
      deri: {
        govde: { tip: 'benekli', renkler: ['#9C7A55', '#7E5F3E', '#B69572', '#6A4C30'], kontur: '#3B2A1B' },
        // hedef: topragin altindaki canli kok — kesintili yesil damar
        hedef: { tip: 'benekli', renkler: ['#5E8A4C'], kontur: '#24401F', vurgu: '#7BE07A', vurguTip: 'damar' }
      },
      karo: {
        zemin: '#17120D',
        palet: {
          '2': ['#241A12', '#AD9978'], '4': ['#2C2016', '#B49C77'], '8': ['#35271A', '#C0A67F'],
          '16': ['#3F2E1E', '#CCB088'], '32': ['#4A3722', '#D8BA90'], '64': ['#574026', '#E6C89F'],
          '128': ['#654A2A', '#F3DAB7'], '256': ['#75552E', '#FDF0DF'], '512': ['#876132', '#FFFFFF'],
          '1024': ['#9B7038', '#000000'], '2048': ['#C9A25A', '#241705'],
          'wild': ['#E8C46A', '#3A2A08'], 'kilit': ['#33302B', '#B3AFA7'], 'duvar': ['#1E1A14', '#453E33']
        }
      },
      blok: { renkler: ['#B4623A', '#7E8C4E', '#D2B78A', '#9C6B45', '#5F8A5C', '#8A6240', '#C99A4E'],
              kenar: 'rgba(40,24,12,.55)', koseYaricap: '24%', parlama: false },
      sise: { cam: 'rgba(196,150,96,.16)', kenar: 'rgba(214,176,128,.66)', parlama: 0.22,
              kapak: 'mantar', kapakRenk: '#B07E48' }
    },

    // #############################################################
    // BUZ (siradan) — donmus gol. Tek soguk siradan tema.
    // #############################################################
    {
      id: 'buz', ad: 'Buz', nadirlik: 'siradan',
      ton: { css: 'linear-gradient(178deg, rgba(110,170,215,.40) 0%, rgba(40,84,128,.40) 55%, rgba(14,30,52,.58) 100%)' },
      isik: { isik: '#BFE9FF', toz: '#E6F7FF', vurgu: '#7FF0D0', karanlik: '#060D16',
              iz: { renk: '#8FD0F2', sekil: 'cizgi' },
              bolgeler: ['#26383C', '#30344A', '#1D3846', '#34363F'],
              engel: { dolgu: '#07101A', kenar: '#E2F4FF' }, uzak: '#A8D8F4',
              govde: { koyu: '#0E1620', kin: '#1E2C3C', plaka: '#2A3A4C', kanat: '#EAF8FF' },
              halo: '#8FD8FF', haloHalka: 0.16, tehlike: { ton: '#FF5A6A', bitki: '#7FF0D0' } },
      deri: {
        govde: { tip: 'duz', renkler: ['#BBD4E4', '#9CBBD0', '#D8E9F2', '#8AA9C0'], kontur: '#3E5C74', parlak: true },
        // hedef: buzun altindan gorunen tek canli renk — parlak yesil kontur
        hedef: { tip: 'duz', renkler: ['#7CCFA4'], kontur: '#2FA97A', vurgu: '#35D98A', vurguTip: 'kontur', parlak: true }
      },
      karo: {
        zemin: '#0E1620',
        palet: {
          '2': ['#17222E', '#8AA3B8'], '4': ['#1B2A38', '#8DAAC0'], '8': ['#203243', '#94B4CA'],
          '16': ['#253B4E', '#9FC0D6'], '32': ['#2B455A', '#ACCEE3'], '64': ['#325067', '#BFDFF0'],
          '128': ['#395C75', '#D8F0FC'], '256': ['#416984', '#FFFFFF'], '512': ['#4A7894', '#FFFFFF'],
          '1024': ['#5A8FAC', '#000000'], '2048': ['#A8DFF0', '#0B2230'],
          'wild': ['#E8CE7A', '#2E2408'], 'kilit': ['#2A3038', '#A8B0B9'], 'duvar': ['#161C24', '#3A4550']
        }
      },
      blok: { renkler: ['#BBD4E4', '#7FB4CC', '#D8E9F2', '#8FD0C4', '#9C8FD0', '#5E93B2', '#A6B8D8'],
              kenar: 'rgba(52,88,116,.75)', koseYaricap: '14%', parlama: true },
      sise: { cam: 'rgba(170,215,245,.20)', kenar: 'rgba(210,238,255,.86)', parlama: 0.5,
              kapak: 'duz', kapakRenk: '#5FA4DC' }
    },

    // #############################################################
    // KUMSAL (siradan) — acik kum ve sig deniz.
    // #############################################################
    {
      id: 'kumsal', ad: 'Kumsal', nadirlik: 'siradan',
      ton: { css: 'linear-gradient(180deg, rgba(64,150,144,.42) 0%, rgba(60,104,104,.32) 50%, rgba(196,160,104,.46) 100%)' },
      isik: { isik: '#FFE9B8', toz: '#FFF4D6', vurgu: '#58C4B4', karanlik: '#08110F',
              iz: { renk: '#5CC4B4', sekil: 'cizgi' },
              bolgeler: ['#123B44', '#283847', '#003D33', '#3E3825'],
              engel: { dolgu: '#09130F', kenar: '#F5ECD8' }, uzak: '#8ED2C6',
              govde: { koyu: '#14201C', kin: '#22362E', plaka: '#2E463C', kanat: '#F2FFFA' },
              halo: '#5CC4B4', haloHalka: 0.16, tehlike: { ton: '#FF6A3C', bitki: '#58C4B4' } },
      deri: {
        govde: { tip: 'duz', renkler: ['#E0C79B', '#C9A87A', '#8FC7C2', '#EFDCBC'], kontur: '#6E5B41' },
        // hedef: govdeye sarilmis deniz yosunu seridi
        hedef: { tip: 'duz', renkler: ['#7DBB6E'], kontur: '#2C4A30', vurgu: '#2F8A4C', vurguTip: 'cizgi' }
      },
      karo: {
        zemin: '#141C1E',
        palet: {
          '2': ['#23201A', '#AB9D88'], '4': ['#2D291F', '#B5A68C'], '8': ['#383124', '#C1B092'],
          '16': ['#443B29', '#D2C0A0'], '32': ['#51462E', '#E3D0AD'], '64': ['#5F5233', '#F2E3C5'],
          '128': ['#6F5F38', '#FEFBF3'], '256': ['#80703E', '#FFFFFF'], '512': ['#2F6E6A', '#FFFFFF'],
          '1024': ['#3A8C84', '#000000'], '2048': ['#58C4B4', '#04241F'],
          'wild': ['#F0CE7A', '#3A2C08'], 'kilit': ['#33302A', '#B4AFA7'], 'duvar': ['#1E1B16', '#464036']
        }
      },
      blok: { renkler: ['#E2C99C', '#E89A78', '#5CC4B4', '#F2D06A', '#A89070', '#7FB8D4', '#2F8E86'],
              kenar: 'rgba(90,70,40,.45)', koseYaricap: '28%', parlama: false },
      sise: { cam: 'rgba(120,205,195,.16)', kenar: 'rgba(238,216,172,.76)', parlama: 0.3,
              kapak: 'mantar', kapakRenk: '#D9B77E' }
    },

    // #############################################################
    // LIMON (siradan) — limon bahcesi: sari kabuk, ak zar, yaprak yesili.
    // #############################################################
    {
      id: 'limon', ad: 'Limon', nadirlik: 'siradan',
      ton: { css: 'linear-gradient(176deg, rgba(200,182,52,.38) 0%, rgba(106,112,36,.40) 52%, rgba(28,34,14,.60) 100%)' },
      isik: { isik: '#FFF07A', toz: '#FFFBD0', vurgu: '#B8E05A', karanlik: '#0E1206',
              iz: { renk: '#E8D23A', sekil: 'cizgi' },
              bolgeler: ['#37390A', '#473205', '#20391A', '#403A24'],
              engel: { dolgu: '#121406', kenar: '#FFF9D2' }, uzak: '#D8CC6A',
              govde: { koyu: '#1A1C08', kin: '#34380F', plaka: '#464B16', kanat: '#FFFDE8' },
              halo: '#F2DC4A', haloHalka: 0.16, tehlike: { ton: '#FF6A3C', bitki: '#A8E05A' } },
      deri: {
        govde: { tip: 'duz', renkler: ['#F0D23C', '#D9B62A', '#F7E57A', '#CDBE3A'], kontur: '#6B5A12' },
        // hedef: dalinda ham limon — yesil kabuk, parlak yesil kontur
        hedef: { tip: 'duz', renkler: ['#3F9A4A'], kontur: '#5FE57A', vurgu: '#5FE57A', vurguTip: 'kontur' }
      },
      karo: {
        zemin: '#171808',
        palet: {
          '2': ['#22230F', '#A4A59D'], '4': ['#2B2D13', '#B1B1A8'], '8': ['#373A17', '#C1C2B7'],
          '16': ['#454A1B', '#D4D5CB'], '32': ['#575C1F', '#F3F4EF'], '64': ['#6B6F22', '#FFFFFF'],
          '128': ['#7F8024', '#000000'], '256': ['#A39F2A', '#181806'], '512': ['#BDB22A', '#2F2C0A'],
          '1024': ['#D9C62F', '#433D0F'], '2048': ['#FBE24A', '#584F1A'], 'wild': ['#BFE58A', '#3F4C2E'],
          'kilit': ['#303026', '#B7B7B3'], 'duvar': ['#1C1C12', '#454534']
        }
      },
      blok: { renkler: ['#F2D43C', '#A8C24A', '#F7EDB0', '#E0A52E', '#7FA23A', '#D6C25E', '#F0B85A'],
              kenar: 'rgba(80,70,10,.5)', koseYaricap: '34%', parlama: false },
      sise: { cam: 'rgba(232,214,96,.15)', kenar: 'rgba(244,232,140,.74)', parlama: 0.28,
              kapak: 'mantar', kapakRenk: '#9BB84A' }
    },

    // #############################################################
    // MUREKKEP (nadir) — kagida dagilan indigo murekkep.
    // #############################################################
    {
      id: 'murekkep', ad: 'Mürekkep', nadirlik: 'nadir',
      ton: { css: 'linear-gradient(176deg, rgba(86,96,200,.44) 0%, rgba(52,40,128,.46) 55%, rgba(12,14,36,.66) 100%)' },
      isik: { isik: '#AEB8FF', toz: '#DCE1FF', vurgu: '#7FE0C0', karanlik: '#07081A',
              iz: { renk: '#7C88F0', sekil: 'cizgi' },
              bolgeler: ['#163A48', '#30225A', '#1E2858', '#383048'],
              engel: { dolgu: '#090A1E', kenar: '#E4E6FF' }, uzak: '#8C94E8',
              govde: { koyu: '#10102A', kin: '#1E1E44', plaka: '#2A2A58', kanat: '#ECEEFF' },
              halo: '#7C88F0', haloHalka: 0.18, tehlike: { ton: '#FF5C8C', bitki: '#7FE0C0' } },
      deri: {
        govde: { tip: 'benekli', renkler: ['#4A4A8C', '#42427E', '#5E5EA6', '#3A3A74'], kontur: '#16162E' },
        // hedef: kagida dusen ikinci renk — govde boyunca yesil murekkep cizgisi
        hedef: { tip: 'benekli', renkler: ['#2F7F5C'], kontur: '#12281F', vurgu: '#5CE8A0', vurguTip: 'cizgi' }
      },
      karo: {
        zemin: '#101226',
        palet: {
          '2': ['#171A2E', '#9298BD'], '4': ['#1C2038', '#969DC4'], '8': ['#212643', '#9EA5CD'],
          '16': ['#272D4E', '#A6AED5'], '32': ['#2E345A', '#AEB7DE'], '64': ['#353C66', '#B9C3E9'],
          '128': ['#3D4573', '#C8D1F4'], '256': ['#464F81', '#DAE2FC'], '512': ['#505A90', '#F2F5FF'],
          '1024': ['#5C68A2', '#FFFFFF'], '2048': ['#A0AEEE', '#0E1226'],
          'wild': ['#E0C878', '#2E2608'], 'kilit': ['#26283A', '#A2A8BB'], 'duvar': ['#14162A', '#363A56']
        }
      },
      blok: { renkler: ['#5E68C4', '#8A5EC4', '#3E7EC4', '#E0DCEE', '#4450A0', '#A0A8F0', '#6E4E9E'],
              kenar: 'rgba(16,20,48,.8)', koseYaricap: '32%', parlama: false },
      sise: { cam: 'rgba(96,104,196,.22)', kenar: 'rgba(164,174,244,.76)', parlama: 0.28,
              kapak: 'duz', kapakRenk: '#4A4AA0', siluet: 'omuzlu' }
    },

    // #############################################################
    // KIRAZ (nadir) — koyu visne ve solgun gul. Yuvarlak formlar.
    // #############################################################
    {
      id: 'kiraz', ad: 'Kiraz', nadirlik: 'nadir',
      ton: { css: 'linear-gradient(174deg, rgba(190,60,92,.42) 0%, rgba(110,24,52,.46) 55%, rgba(26,8,14,.64) 100%)' },
      isik: { isik: '#FFB3C6', toz: '#FFDCE5', vurgu: '#A6E08A', karanlik: '#14060B',
              iz: { renk: '#F07A98', sekil: 'cizgi' },
              bolgeler: ['#3C2430', '#48203E', '#2E2840', '#46282A'],
              engel: { dolgu: '#16080E', kenar: '#FFE4EC' }, uzak: '#D88EAE',
              govde: { koyu: '#200A12', kin: '#3A1424', plaka: '#4C1C30', kanat: '#FFEEF3' },
              halo: '#FF8FB0', haloHalka: 0.16, tehlike: { ton: '#FF4060', bitki: '#A6E08A' } },
      deri: {
        govde: { tip: 'seritli', renkler: ['#A8324E', '#7E203A', '#C45E76', '#5E1428'], kontur: '#3A0C1C' },
        // hedef: meyvenin sapi ve yapragi — govdeyi saran yesil kontur
        hedef: { tip: 'seritli', renkler: ['#3F8F57'], kontur: '#5FE08C', vurgu: '#5FE08C', vurguTip: 'kontur' }
      },
      karo: {
        zemin: '#180C12',
        palet: {
          '2': ['#24101A', '#BF8899'], '4': ['#2C1420', '#C48A9B'], '8': ['#351826', '#CB8FA1'],
          '16': ['#3F1C2C', '#D394A6'], '32': ['#4A2032', '#DD9CAF'], '64': ['#562539', '#E7A4B8'],
          '128': ['#632A40', '#F2AFC3'], '256': ['#713048', '#FCBFD0'], '512': ['#813651', '#FFD2DE'],
          '1024': ['#963E5D', '#FFEFF3'], '2048': ['#E2748F', '#2A0C16'],
          'wild': ['#E8C46A', '#3A2A08'], 'kilit': ['#2E2A2C', '#AEA7AA'], 'duvar': ['#1C1418', '#45383C']
        }
      },
      blok: { renkler: ['#C4425E', '#8E2440', '#E07E96', '#F0DCD2', '#A85E6E', '#D65A4A', '#7E9E68'],
              kenar: 'rgba(60,10,26,.5)', koseYaricap: '42%', parlama: true },
      sise: { cam: 'rgba(226,116,143,.16)', kenar: 'rgba(244,166,186,.78)', parlama: 0.4,
              kapak: 'halka', kapakRenk: '#C4425E', siluet: 'bombeli' }
    },

    // #############################################################
    // SEDEF (nadir) — inci ici. Acik, yanardoner. Tek acik nadir tema.
    // #############################################################
    {
      id: 'sedef', ad: 'Sedef', nadirlik: 'nadir',
      ton: { css: 'linear-gradient(168deg, rgba(244,190,220,.38) 0%, rgba(190,180,230,.30) 50%, rgba(150,196,236,.36) 100%)' },
      isik: { isik: '#F6E6FF', toz: '#FFF0FA', vurgu: '#9FE0D0', karanlik: '#120D16',
              iz: { renk: '#E3A9C8', sekil: 'cizgi' },
              bolgeler: ['#353746', '#413452', '#2A384B', '#3D373E'],
              engel: { dolgu: '#130E18', kenar: '#F7EEFF' }, uzak: '#CABAEA',
              govde: { koyu: '#1E1424', kin: '#342640', plaka: '#44344E', kanat: '#FFF6FF' },
              halo: '#E3B8FF', haloHalka: 0.14, tehlike: { ton: '#FF6AA0', bitki: '#9FE0D0' } },
      deri: {
        govde: { tip: 'kristal', renkler: ['#F0E3EA', '#E6D8E8', '#DCE7F2', '#F2E6D8'], kontur: '#B596B0', parlak: true },
        // hedef: inci icindeki yesil su — ince yesil cizgi
        hedef: { tip: 'kristal', renkler: ['#9FDDB4'], kontur: '#3F9A68', vurgu: '#2E9A63', vurguTip: 'cizgi', parlak: true }
      },
      karo: {
        zemin: '#CBB9CE',
        motif: { tip: 'yay', renk: '#FFFFFF', opaklik: .22, boy: '70%', yerlesim: 'merkez' },
        palet: {
          '2': ['#F3D9EA', '#624867'], '4': ['#ECC7E4', '#593D60'], '8': ['#E2B2DE', '#4E3258'],
          '16': ['#D59CDA', '#3F254C'], '32': ['#C687D2', '#2B1837'], '64': ['#B473C8', '#08040B'],
          '128': ['#A15FBE', '#000000'], '256': ['#8D4EB0', '#FFFFFF'], '512': ['#7A3FA0', '#F6ECFF'],
          '1024': ['#672F8E', '#FAF2FF'], '2048': ['#4F2076', '#FFF7FF'],
          'wild': ['#E8C46A', '#3A2A08'], 'kilit': ['#C9BBCB', '#413844'], 'duvar': ['#AE9DB2', '#3E3444']
        }
      },
      blok: { renkler: ['#E88BB2', '#8FBBE8', '#EAC96E', '#B98FE0', '#7FD1AE', '#E8A06E', '#9CA6D6'],
              kenar: 'rgba(255,255,255,.55)', koseYaricap: '26%', parlama: true,
              motif: { tip: 'yay', renk: '#FFFFFF', opaklik: .38, boy: '70%', yerlesim: 'merkez' } },
      sise: { cam: 'rgba(255,236,248,.24)', kenar: 'rgba(255,238,248,.92)', parlama: 0.62,
              kapak: 'halka', kapakRenk: '#E3A9C8', siluet: 'damla' }
    },

    // #############################################################
    // OBSIDYEN (nadir) — kesilmis kara volkan cami, gumus kenar, mor yansima.
    // Katalogdaki tek renksiz (kara / gumus) tema.
    // #############################################################
    {
      id: 'obsidyen', ad: 'Obsidyen', nadirlik: 'nadir',
      ton: { css: 'linear-gradient(172deg, rgba(150,158,176,.34) 0%, rgba(70,74,90,.40) 50%, rgba(10,11,16,.70) 100%)' },
      isik: { isik: '#E6ECF5', toz: '#FFFFFF', vurgu: '#C3B2F5', karanlik: '#07080B',
              iz: { renk: '#C2CBDD', sekil: 'cizgi' },
              bolgeler: ['#17181B', '#2A2130', '#122326', '#2E2623'],
              engel: { dolgu: '#050608', kenar: '#E9EDF4' }, uzak: '#8D94A4',
              govde: { koyu: '#0A0B0E', kin: '#1E2128', plaka: '#2A2E37', kanat: '#F4F7FF' },
              halo: '#AEB8D0', haloHalka: 0.14, tehlike: { ton: '#FF5A5A', bitki: '#7FE0A8' } },
      deri: {
        govde: { tip: 'kristal', renkler: ['#3A3E4A', '#5A6072', '#2E313C', '#7A8296'], kontur: '#C9D0DE', parlak: true },
        // hedef: icinden yesil gecen cam — yesil govde, yesil kontur
        hedef: { tip: 'kristal', renkler: ['#1F6A44'], kontur: '#4FE08A', vurgu: '#4FE08A', vurguTip: 'kontur', parlak: true }
      },
      karo: {
        zemin: '#0B0C10',
        motif: { tip: 'kesik', renk: '#FFFFFF', opaklik: .10, boy: '100%', yerlesim: 'merkez' },
        palet: {
          '2': ['#17191F', '#9B9C9F'], '4': ['#1E2129', '#A3A4A7'], '8': ['#272B35', '#AFB1B4'],
          '16': ['#323743', '#BBBDC1'], '32': ['#404655', '#D3D4D8'], '64': ['#505769', '#EFF0F2'],
          '128': ['#5F677B', '#FFFFFF'], '256': ['#8992A6', '#0A0A0C'], '512': ['#A2ABBE', '#25272C'],
          '1024': ['#BBC3D3', '#36393D'], '2048': ['#EEF2F9', '#535557'], 'wild': ['#C9B8FF', '#3A354A'],
          'kilit': ['#26282E', '#AAABAD'], 'duvar': ['#101116', '#3C404A']
        }
      },
      blok: { renkler: ['#AEB6C8', '#6C7488', '#E4E9F2', '#8C7FB4', '#5E8794', '#4C5364', '#B39AAE'],
              kenar: 'rgba(226,234,250,.55)', koseYaricap: '10%', parlama: true,
              motif: { tip: 'kesik', renk: '#FFFFFF', opaklik: .22, boy: '100%', yerlesim: 'merkez' } },
      sise: { cam: 'rgba(150,160,184,.18)', kenar: 'rgba(214,222,238,.82)', parlama: 0.55,
              kapak: 'duz', kapakRenk: '#6C7488', siluet: 'koseli' }
    },

    // #############################################################
    // CINI (ender) — Iznik. Krem zemin, kobalt, turkuaz, mercan vurgu.
    // Acik karolarda sayilar siyaha yakin (okunurluk).
    // #############################################################
    {
      id: 'cini', ad: 'Çini', nadirlik: 'ender',
      ton: { css: 'linear-gradient(172deg, rgba(58,121,198,.50) 0%, rgba(30,74,140,.44) 52%, rgba(46,158,158,.38) 100%)' },
      isik: { isik: '#9FD0FF', toz: '#F4EEDF', vurgu: '#FFA892', karanlik: '#06101E',
              iz: { renk: '#3F9FE0', sekil: 'damla' },
              bolgeler: ['#093A33', '#1C2A66', '#083657', '#2A392A'],
              engel: { dolgu: '#06122A', kenar: '#F4EEDF' }, uzak: '#5C97D8',
              govde: { koyu: '#0A1830', kin: '#16305A', plaka: '#1E3E70', kanat: '#F4EEDF' },
              halo: '#3F9FE0', haloHalka: 0.18, tehlike: { ton: '#E8402C', bitki: '#2EC4A0' } },
      deri: {
        govde: { tip: 'seritli', renkler: ['#2E5FA8', '#3F79C6', '#2E9E9E', '#25518E'], kontur: '#F4EEDF' },
        // hedef: beyaz cini uzerine yesil firca borduru
        hedef: { tip: 'seritli', renkler: ['#6CC488'], kontur: '#F4EEDF', vurgu: '#1F7A48', vurguTip: 'cizgi' }
      },
      karo: {
        zemin: '#E2D7BC',
        motif: { tip: 'cini', renk: '#173B6E', opaklik: .20, boy: '80%', yerlesim: 'merkez' },
        palet: {
          '2': ['#EDE6D2', '#221D12'], '4': ['#E3DCC4', '#221D12'], '8': ['#CFE0E4', '#0F2A30'],
          '16': ['#B4D2DC', '#0C262E'], '32': ['#8FC3CE', '#08222A'], '64': ['#63A9C4', '#041C24'],
          '128': ['#4A8ECB', '#000001'], '256': ['#3A76BE', '#FFFFFF'], '512': ['#2E5FA8', '#F6F9FF'],
          '1024': ['#24488A', '#F2F7FF'], '2048': ['#C7453A', '#FFFFFF'],
          'wild': ['#E0A83C', '#3A2405'], 'kilit': ['#C9C2AE', '#423E31'], 'duvar': ['#A79E86', '#4A4436']
        }
      },
      blok: { renkler: ['#2E5FA8', '#2E9E9E', '#C7453A', '#F2EADA', '#5C97D8', '#2E9E63', '#E0A83C'],
              kenar: 'rgba(244,238,223,.9)', koseYaricap: '20%', parlama: true,
              motif: { tip: 'cini', renk: '#173B6E', opaklik: .30, boy: '84%', yerlesim: 'merkez' } },
      sise: { cam: 'rgba(92,151,216,.18)', kenar: 'rgba(244,238,223,.9)', parlama: 0.42,
              kapak: 'duz', kapakRenk: '#2E5FA8', siluet: 'vazo' }
    },

    // #############################################################
    // VITRAY (ender) — kursun konturlu renkli cam, arkadan gelen isik.
    // #############################################################
    {
      id: 'vitray', ad: 'Vitray', nadirlik: 'ender',
      ton: { css: 'linear-gradient(160deg, rgba(196,58,74,.40) 0%, rgba(126,58,180,.38) 48%, rgba(58,110,196,.42) 100%)' },
      isik: { isik: '#FFD36A', toz: '#FFE9A8', vurgu: '#4FD98A', karanlik: '#0A0B12',
              iz: { renkler: ['#E8566A', '#5C8FE8', '#A06AE0'], sekil: 'baklava' },
              bolgeler: ['#0A3E25', '#3E1660', '#0E2A6E', '#56301A'],
              engel: { dolgu: '#0E1018', kenar: '#FFE7A8' }, uzak: '#A06AE0',
              govde: { koyu: '#0E1018', kin: '#5A1A2C', plaka: '#1C3C78', kanat: '#FFF2C8' },
              halo: '#C080FF', haloHalka: 0.18, tehlike: { ton: '#E8566A', bitki: '#4FD98A' } },
      deri: {
        govde: { tip: 'kristal', renkler: ['#C43A4A', '#3A6EC4', '#7E3AB4', '#D8A32E'], kontur: '#0E1018', parlak: true },
        // hedef: yesil cam panel, kursun konturun yerini yesil aliyor
        hedef: { tip: 'kristal', renkler: ['#1E6B4A'], kontur: '#0E1018', vurgu: '#37C46B', vurguTip: 'kontur', parlak: true }
      },
      karo: {
        zemin: '#0E1018',
        motif: { tip: 'bolme', renk: '#08090E', opaklik: .16, boy: '50%', yerlesim: 'doseme' },
        palet: {
          '2': ['#1C2233', '#8FA3C8'], '4': ['#23304A', '#9FB6DC'], '8': ['#2A4370', '#B6CCF2'],
          '16': ['#2F5AA0', '#E9F2FF'], '32': ['#3A6EC4', '#FFFFFF'], '64': ['#6A3FA8', '#F0E5FF'],
          '128': ['#8B3FA8', '#FDFAFF'], '256': ['#B03A72', '#FFFFFF'], '512': ['#C43A4A', '#FFFFFF'],
          '1024': ['#D8632E', '#000000'], '2048': ['#E8C24A', '#2A1E04'],
          'wild': ['#F0D97A', '#332504'], 'kilit': ['#2A2E3A', '#A7ADB9'], 'duvar': ['#171A22', '#3E4454']
        }
      },
      blok: { renkler: ['#C43A4A', '#3A6EC4', '#7E3AB4', '#E8C24A', '#2FA98A', '#D8632E', '#B03A72'],
              kenar: '#0E1018', koseYaricap: '14%', parlama: true,
              motif: { tip: 'bolme', renk: '#08090E', opaklik: .26, boy: '50%', yerlesim: 'doseme' } },
      sise: { cam: 'rgba(126,58,180,.18)', kenar: 'rgba(232,194,74,.86)', parlama: 0.5,
              kapak: 'halka', kapakRenk: '#7E3AB4', siluet: 'iksir' }
    },

    // #############################################################
    // TAVUS (ender) — tavus kusu tuyu: zumrut-turkuaz, gece mavisi, mor, altin goz.
    // #############################################################
    {
      id: 'tavus', ad: 'Tavus', nadirlik: 'ender',
      ton: { css: 'linear-gradient(174deg, rgba(16,140,140,.50) 0%, rgba(44,60,160,.46) 50%, rgba(206,160,52,.38) 100%)' },
      isik: { isik: '#FFE08A', toz: '#F2FFF6', vurgu: '#4FE8D0', karanlik: '#03100F',
              iz: { renkler: ['#18B6A6', '#5A7CF0', '#E8BC4A'], sekil: 'damla' },
              bolgeler: ['#073E3D', '#341F6E', '#0A4024', '#46340A'],
              engel: { dolgu: '#031614', kenar: '#FFF0C0' }, uzak: '#4FC8C0',
              govde: { koyu: '#061C22', kin: '#0E3A44', plaka: '#17508A', kanat: '#E9FFF6' },
              halo: '#2FC8B8', haloHalka: 0.18, tehlike: { ton: '#FF5A4A', bitki: '#9CE86A' } },
      deri: {
        govde: { tip: 'benekli', renkler: ['#157A8C', '#2B50B4', '#6A3AA8', '#0E5E78'], kontur: '#E8BC4A', parlak: true },
        // hedef: boyundaki zumrut parlaklik — yesil govde, yesil kontur
        hedef: { tip: 'benekli', renkler: ['#1E8F4E'], kontur: '#6FF598', vurgu: '#6FF598', vurguTip: 'kontur', parlak: true }
      },
      karo: {
        zemin: '#061A1E',
        motif: { tip: 'tuy', renk: '#F2CF6A', opaklik: .18, boy: '88%', yerlesim: 'merkez' },
        palet: {
          '2': ['#0B2A30', '#A0ACAE'], '4': ['#0C343C', '#AAB8BB'], '8': ['#0D424C', '#B9C8CB'],
          '16': ['#0F5260', '#D1DEE1'], '32': ['#126674', '#F8FAFB'], '64': ['#12707C', '#FFFFFF'],
          '128': ['#1B5FA0', '#FDFDFE'], '256': ['#2E4CB4', '#ECEFF8'], '512': ['#5B3DB0', '#EDEAF6'],
          '1024': ['#8A3A9E', '#FBF9FC'], '2048': ['#F0C24C', '#4A3C18'], 'wild': ['#BFF5DE', '#43564E'],
          'kilit': ['#24312F', '#AEB3B2'], 'duvar': ['#081315', '#30444A']
        }
      },
      blok: { renkler: ['#17A398', '#2F5FD0', '#F0C24C', '#7A46C0', '#2FBF86', '#1C7FA8', '#E8E2C0'],
              kenar: 'rgba(242,207,106,.75)', koseYaricap: '30%', parlama: true,
              motif: { tip: 'tuy', renk: '#0A1E3A', opaklik: .28, boy: '84%', yerlesim: 'merkez' } },
      sise: { cam: 'rgba(40,180,170,.18)', kenar: 'rgba(240,198,92,.9)', parlama: 0.5,
              kapak: 'halka', kapakRenk: '#2F5FD0', siluet: 'bogumlu' }
    },

    // #############################################################
    // LAV (efsanevi) — bazalt kabuk, altindan akan akkor.
    // Katalogdaki TEK animasyonlu tema: karolar nabiz gibi parlar, yilan
    // derisinden isik dalgasi gecer, bloklardan kivilcim yukselir.
    // #############################################################
    {
      id: 'lav', ad: 'Lav', nadirlik: 'efsanevi',
      ton: { css: 'linear-gradient(172deg, rgba(190,44,26,.44) 0%, rgba(96,26,12,.48) 50%, rgba(240,110,24,.42) 100%)' },
      isik: { isik: '#FFA64A', toz: '#FFD98A', vurgu: '#7CF0A0', karanlik: '#120604',
              iz: { renk: '#FF6A2A', renk2: '#FFD07A', sekil: 'akkor' },
              animasyon: 'lav',
              bolgeler: ['#3A1C10', '#46141A', '#2E2020', '#4A2C0E'],
              engel: { dolgu: '#140604', kenar: '#FFDCC0' }, uzak: '#C0583A',
              govde: { koyu: '#140806', kin: '#3A140A', plaka: '#4E1E0E', kanat: '#FFE6C0' },
              halo: '#FF6A2A', haloHalka: 0.2, tehlike: { ton: '#FF3A0A', bitki: '#7CF0A0' } },
      deri: {
        animasyon: 'lav',
        govde: { tip: 'seritli', renkler: ['#4A3024', '#E8622A', '#744E3A', '#C47A10'], kontur: '#0A0503', parlak: true },
        // hedef: sogumus lavda yesil alev — kontur olarak yaniyor
        hedef: { tip: 'seritli', renkler: ['#184D2D'], kontur: '#06140C', vurgu: '#4FE07A', vurguTip: 'kontur', parlak: true }
      },
      karo: {
        zemin: '#140A06', animasyon: 'lav',
        motif: { tip: 'catlak', renk: '#FFB066', opaklik: .18, boy: '80%', yerlesim: 'merkez' },
        palet: {
          '2': ['#241611', '#B5917A'], '4': ['#2E1B13', '#C29578'], '8': ['#3A2016', '#D6A07E'],
          '16': ['#4C2616', '#EDA878'], '32': ['#642C14', '#FFB584'], '64': ['#7E3312', '#FFCBA2'],
          '128': ['#9A3B10', '#FFEBD8'], '256': ['#B8460D', '#FFFFFF'], '512': ['#D4560A', '#000000'],
          '1024': ['#EE6A0A', '#200C01'], '2048': ['#FFA426', '#3A1602'],
          'wild': ['#FFD98A', '#3A2404'], 'kilit': ['#2A231F', '#ADA199'], 'duvar': ['#180F0A', '#4A3A30']
        }
      },
      blok: { renkler: ['#E8622A', '#FF8A3C', '#B8300E', '#FFA426', '#8E3A14', '#FFD07A', '#D4460A'],
              kenar: '#0A0503', koseYaricap: '14%', parlama: true, animasyon: 'lav',
              motif: { tip: 'catlak', renk: '#2A0E04', opaklik: .26, boy: '86%', yerlesim: 'merkez' } },
      sise: { cam: 'rgba(255,120,40,.15)', kenar: 'rgba(255,154,74,.84)', parlama: 0.36,
              kapak: 'halka', kapakRenk: '#E8622A', animasyon: 'lav', siluet: 'kumSaati' }
    }
  ];

  // ---------------------------------------------------------------
  // GOC (v1 -> v2): eski katalogda urunler 'oyun.tur.aile' bicimindeydi ve
  // 15 aile vardi. Yeni katalogda olmayan ailelerin parcalari icin oyuncuya
  // parca basina o gunku fiyati kadar jeton iade edilir.
  // ---------------------------------------------------------------
  var ESKI_AILE_IADE = { pas: 400, duman: 400, lavanta: 900, amber: 900, disli: 2000, bulutsu: 4000 };

  return {
    NADIRLIK: NADIRLIK,
    SANDIKLAR: SANDIKLAR,
    TEMALAR: TEMALAR,
    ESKI_AILE_IADE: ESKI_AILE_IADE
  };
})();
