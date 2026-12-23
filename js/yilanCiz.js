// yilanCiz.js — Kacis? yilan cizimi. TEK KAYNAK: oyun (js/kacis.js) ve Market / Envanter onizlemesi (js/marketEkran.js).
//
// Yontem (docs/GORSEL-DIL.md bolum 13): her yilan bir SVG kabinda.
//   - Govde: ayni noktalari paylasan polyline katmanlari (golge > kontur > yan ton > ana ton > desen > sirt isigi).
//     Desenler stroke-dasharray ile cizilir: govdeyi izler, kivrimlarda kopmaz, cikista govdeyle birlikte kayar.
//   - Kafa ve kuyruk ucu: ayri <g>; yalniz transform (translate + rotate) ile yerlesir. Kafa govdeden genis,
//     gozler (ak, iris / bebek, parlama), burun delikleri; kuyruk incelerek biter.
//   - Doku / golge / ton bir kez kurulur; hareket sirasinda yalniz polyline noktalari ve kafa / kuyruk transform'u yazilir.
//   - Hitbox degismez: dokunma alani kacis.js'teki hucre div'leridir; cizim hucrenin icinde kalir.
//   - Kafa, goz, kuyruk ucu ve dil paylasilan <defs> tanimlarindan <use> ile cogaltilir; renkler CSS degiskeni (renkDegis).
//   - Ayrinti seviyesi (tam / orta / sade): buyuk bolumlerde desen, sonra goz ayrintisi duser (AYRINTI bolumu).
// Disari: window.YilanCiz = { kur, stil, gozAk, temaIdBul, ogeSayisi, AYRINTILAR }
(function () {
  'use strict';

  // ---------------------------------------------------------------
  // RENK
  // ---------------------------------------------------------------
  function rgb(h) {
    if (typeof h !== 'string' || h.charAt(0) !== '#') return [136, 136, 136];
    if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3];
    return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)];
  }
  function hex(c) {
    return '#' + c.map(function (v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }).join('');
  }
  function karis(a, b, t) { var x = rgb(a), y = rgb(b); return hex([0, 1, 2].map(function (i) { return x[i] + (y[i] - x[i]) * t; })); }
  function koyu(h, t) { return karis(h, '#000000', t); }
  function acik(h, t) { return karis(h, '#FFFFFF', t); }
  // doygunluk carpani (HSL): bolum renkleri birbirinden net ayrilsin, renk kimligi (ton) aynen kalir
  function doygun(h, k) {
    var c = rgb(h).map(function (v) { return v / 255; });
    var mx = Math.max(c[0], c[1], c[2]), mn = Math.min(c[0], c[1], c[2]), l = (mx + mn) / 2, d = mx - mn, s, hu;
    if (!d) return h;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    if (mx === c[0]) hu = (c[1] - c[2]) / d + (c[1] < c[2] ? 6 : 0); else if (mx === c[1]) hu = (c[2] - c[0]) / d + 2; else hu = (c[0] - c[1]) / d + 4;
    hu /= 6; s = Math.min(1, s * k);
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; if (t < 1 / 6) return p + (q - p) * 6 * t; if (t < 1 / 2) return q; if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6; return p; }
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    return hex([f(p, q, hu + 1 / 3), f(p, q, hu), f(p, q, hu - 1 / 3)].map(function (v) { return v * 255; }));
  }

  // ---------------------------------------------------------------
  // KARAKTERLER (tema kimlikleri marketKatalog.js'ten; burada yalniz gorunus)
  // Desen birimleri k (= hucre govde kalinligi) cinsinden; kal: govde genisligine (bw) orani.
  // ---------------------------------------------------------------
  var GOZ_AK = '#F7F4EA';
  function temel(c, o) {
    return {
      yan: koyu(c, 0.24), ana: c, sirt: acik(c, 0.42), sirtOp: 0.55, kontur: koyu(c, 0.58),
      desen: [], kafa: { sekil: 'yuvarlak', gozAk: GOZ_AK, iris: null, bebek: 'yuvarlak', bebekRenk: '#141A16', isaret: null },
      kor: null, hedef: !!o.hedef
    };
  }
  // Varsayilan (orijinal) yilan: bolumun renkleri, ince pul halkalari + sirtta pul noktalari
  function varsayilanStil(c, o) {
    var s = temel(doygun(c, 1.12), o);
    s.desen = [
      { renk: koyu(s.ana, 0.4), op: 0.2, kal: 1, dash: [0.05, 0.21], uc: 'butt', ofset: 0.14 }, // pul halkalari
      { renk: acik(s.ana, 0.6), op: 0.42, kal: 0.11, dash: [0.001, 0.26], uc: 'round', ofset: 0.13 }   // sirt pullari
    ];
    if (o.hedef) { s.sirt = acik(s.ana, 0.62); s.sirtOp = 0.9; s.sirtKal = 0.3; }     // kahraman: acik sirt seridi (eski imza)
    return s;
  }
  // tema karakterleri: v = deri.govde / deri.hedef parcasi, c = bu yilanin rengi
  var KARAKTER = {
    toprak: function (s, c, v) {                       // toprak: duzensiz koyu lekeler + kum taneleri, kehribar goz, yarik bebek
      s.desen = [
        { renk: koyu(c, 0.5), op: 0.72, kal: 0.62, dash: [0.16, 0.13, 0.07, 0.24, 0.11, 0.18], uc: 'round' },
        { renk: acik(c, 0.45), op: 0.5, kal: 0.09, dash: [0.001, 0.15], uc: 'round', ofset: 0.07 }
      ];
      s.kafa.gozAk = '#24180C'; s.kafa.iris = '#D9A441'; s.kafa.bebek = 'yarik'; s.kafa.isaret = 'kapak';
    },
    buz: function (s, c) {                             // buz: keskin parlak sirt cizgisi + kiragi catlaklari, sivri kafa, buz mavisi goz
      s.sirt = '#FFFFFF'; s.sirtOp = 0.75; s.sirtKal = 0.12;
      s.desen = [
        { renk: '#FFFFFF', op: 0.32, kal: 1, dash: [0.02, 0.2, 0.02, 0.36], uc: 'butt' },
        { renk: koyu(c, 0.3), op: 0.16, kal: 0.56, dash: [0.3, 0.3], uc: 'butt', ofset: 0.1 }
      ];
      s.kafa.sekil = 'sivri'; s.kafa.gozAk = '#16263A'; s.kafa.iris = '#8FD6F2'; s.kafa.isaret = 'parilti';
    },
    kumsal: function (s, c) {                          // kumsal: sik kum benekleri + dalga seridi, iri yuvarlak gozler
      s.desen = [
        { renk: acik(c, 0.45), op: 0.55, kal: 1, dash: [0.1, 0.26], uc: 'butt' },                   // kum dalgacigi
        { renk: koyu(c, 0.42), op: 0.6, kal: 0.09, dash: [0.001, 0.09], uc: 'round', ofset: 0.04 }    // kum taneleri
      ];
      s.kafa.gozBuyuk = 1.12; s.kafa.gozAk = '#2A1E14'; s.kafa.bebekRenk = '#0C0805';
    },
    murekkep: function (s, c) {                        // murekkep: farkli boyda murekkep lekeleri + ince kalem cizgisi, kafada damla
      s.ana = acik(c, 0.14); s.yan = c;   // yan: kara konturdan ayrilsin (siluet)
      s.sirt = acik(c, 0.62); s.sirtOp = 0.75; s.sirtKal = 0.06;
      s.desen = [
        { renk: '#12122A', op: 0.78, kal: 0.6, dash: [0.26, 0.12, 0.1, 0.2, 0.05, 0.24], uc: 'round' },
        { renk: '#12122A', op: 0.6, kal: 0.16, dash: [0.001, 0.37], uc: 'round', ofset: 0.5 }
      ];
      s.kafa.isaret = 'damla'; s.kafa.bebekBuyuk = 1.3;
    },
    kiraz: function (s, c) {                           // kiraz: koyu bogum seritleri + guclu parlak, kahramanda yaprak
      s.sirt = '#FFFFFF'; s.sirtOp = 0.5; s.sirtKal = 0.17;
      s.desen = [
        { renk: koyu(c, 0.42), op: 0.6, kal: 1, dash: [0.16, 0.36], uc: 'butt' },
        { renk: '#FFFFFF', op: 0.7, kal: 0.08, dash: [0.001, 0.52], uc: 'round', ofset: 0.3 }
      ];
      s.kafa.isaret = s.hedef ? 'yaprak' : 'parlak';
    },
    sedef: function (s, c) {                           // sedef: pembe / mavi yanardoner pariltilar, siyah inci goz
      s.sirt = '#FFFFFF'; s.sirtOp = 0.85; s.sirtKal = 0.14;
      s.desen = [
        { renk: '#F2B8D4', op: 0.45, kal: 0.6, dash: [0.42, 0.42], uc: 'round' },
        { renk: '#A8D4F2', op: 0.4, kal: 0.6, dash: [0.42, 0.42], uc: 'round', ofset: 0.42 }
      ];
      s.kafa.gozAk = '#2A2340'; s.kafa.iris = '#6E5E9A'; s.kafa.bebekRenk = '#0E0B18'; s.kafa.isaret = 'parlak';
    },
    cini: function (s, c, v) {                         // cini: krem kenar + krem nokta motifi + ince bordur, kafada lale
      var krem = v.kontur || '#F4EEDF';
      s.kontur = krem;
      s.desen = [
        { renk: krem, op: 0.85, kal: 1, dash: [0.03, 0.3], uc: 'butt' },
        { renk: krem, op: 0.95, kal: 0.3, dash: [0.001, 0.33], uc: 'round', ofset: 0.165 },
        { renk: koyu(c, 0.4), op: 0.9, kal: 0.12, dash: [0.001, 0.33], uc: 'round', ofset: 0.165 }
      ];
      s.kafa.isaret = 'lale'; s.kafa.isaretRenk = krem; s.kafa.gozAk = s.hedef ? '#12284C' : krem; s.kafa.iris = s.hedef ? '#6FA8E8' : '#2E5FA8';
    },
    vitray: function (s, c, v) {                       // vitray: renkli cam bolmeler (komsu palet renkleri), kalin kursun hatlar, cam parlamasi
      var p = (v.renkler && v.renkler.length > 1) ? v.renkler : [c], i = p.indexOf(c), c2 = p[(i + 1) % p.length], c3 = p[(i + 2) % p.length];
      s.sirtOp = 0.35;
      s.desen = [
        { renk: c2, op: 1, kal: 0.74, dash: [0.36, 0.72], uc: 'butt', ofset: 0.36 },
        { renk: c3, op: 1, kal: 0.74, dash: [0.36, 0.72], uc: 'butt', ofset: 0.72 },
        { renk: v.kontur || '#0E1018', op: 0.95, kal: 1, dash: [0.06, 0.3], uc: 'butt', ofset: 0.03 },
        { renk: '#FFFFFF', op: 0.5, kal: 0.12, dash: [0.12, 0.24], uc: 'round', ofset: 0.25 }
      ];
      if (s.hedef) s.desen.splice(0, 2);
      s.kafa.gozAk = '#0E1018'; s.kafa.iris = '#F0C25C'; s.kafa.isaret = 'kursun'; s.kafa.isaretRenk = v.kontur || '#0E1018';
    },
    limon: function (s, c) {                           // limon: ak zar dilimleri + kabuk gozenekleri, yaprak yesili goz
      s.sirt = '#FFFFFF'; s.sirtOp = 0.45; s.sirtKal = 0.14;
      s.desen = [
        { renk: '#FFFDE6', op: 0.62, kal: 0.86, dash: [0.05, 0.37], uc: 'butt' },
        { renk: koyu(c, 0.34), op: 0.5, kal: 0.08, dash: [0.001, 0.14], uc: 'round', ofset: 0.07 }
      ];
      s.kafa.gozAk = '#23260C'; s.kafa.iris = '#A6D84A'; s.kafa.isaret = 'parlak';
    },
    obsidyen: function (s, c) {                        // obsidyen: kesik cam yuzeyleri (acik / koyu plaka), mor yansima, sivri kafa
      s.sirt = '#FFFFFF'; s.sirtOp = 0.8; s.sirtKal = 0.07;
      s.desen = [
        { renk: acik(c, 0.3), op: 0.75, kal: 0.66, dash: [0.26, 0.3], uc: 'butt' },
        { renk: koyu(c, 0.5), op: 0.8, kal: 1, dash: [0.04, 0.52], uc: 'butt', ofset: 0.3 },
        { renk: '#C3B2F5', op: 0.5, kal: 0.24, dash: [0.14, 0.42], uc: 'butt', ofset: 0.5 }
      ];
      s.kafa.sekil = 'sivri'; s.kafa.gozAk = '#EDF1F8'; s.kafa.iris = '#6A55B8'; s.kafa.isaret = 'parilti';
    },
    tavus: function (s, c) {                           // tavus: altin halkali tuy gozleri, kafada altin sorguc
      s.sirtOp = 0.3;
      s.desen = [
        { renk: '#F0C24C', op: 0.95, kal: 0.52, dash: [0.001, 0.56], uc: 'round', ofset: 0.1 },
        { renk: '#1FC4B2', op: 1, kal: 0.36, dash: [0.001, 0.56], uc: 'round', ofset: 0.1 },
        { renk: '#101C48', op: 1, kal: 0.17, dash: [0.001, 0.56], uc: 'round', ofset: 0.1 }
      ];
      s.kafa.isaret = 'lale'; s.kafa.isaretRenk = '#F0C24C'; s.kafa.gozAk = s.hedef ? '#0B2A18' : '#F7F1DC'; s.kafa.iris = s.hedef ? '#8FF5B0' : '#137F8C';
    },
    lav: function (s, c) {                             // lav: akkor govde ustunde duzensiz kara kabuk plakalari; araliklar parlayan dikis
      var kor = s.hedef ? '#5FE586' : (rgb(c)[0] > 180 ? acik(c, 0.12) : '#F07A2A');
      var kabuk = s.hedef ? '#0F2A18' : koyu(c, 0.66), A = [0.34, 0.05, 0.2, 0.07, 0.46, 0.04, 0.26, 0.06];
      s.yan = koyu(kor, 0.62); s.ana = koyu(kor, 0.08); s.kabuk = kabuk; s.sirt = acik(kabuk, 0.2); s.sirtOp = 0.5; s.sirtKal = 0.08;
      s.desen = [
        { renk: kabuk, op: 1, kal: 0.6, dash: A, uc: 'butt' },                                        // kabuk plakalari (kenarda akkor serit kalir)
        { renk: kabuk, op: 1, kal: 0.3, dash: [0.2, 0.12, 0.3, 0.1, 0.25, 0.08], uc: 'butt', ofset: 0.15 },  // dikisleri yer yer kapatir
        { renk: acik(kabuk, 0.12), op: 0.4, kal: 0.36, dash: [0.12, 0.3, 0.08, 0.36], uc: 'round', ofset: 0.06 }  // kabuk dokusu
      ];
      // kor (nefes alan isik): yalniz dikislerin ustunde; A'nin tumleyeni
      s.kor = { renk: acik(kor, 0.45), kal: 0.74, dash: A.slice(1).concat(A[0]), ofset: A[0] };
      s.kafa.iris = '#FFB347'; s.kafa.bebek = 'yarik'; s.kafa.isaret = 'kor'; s.kafa.isaretRenk = kor;
    }
  };

  // ad: tema kimligi (yoksa varsayilan); v: temanin deri nesnesi; renk: bolumun yilan rengi
  function stil(ad, v, renk, hedef, sira) {
    var o = { hedef: !!hedef };
    if (!ad || !v || v.yerlesik || !KARAKTER[ad]) return varsayilanStil(renk || '#888888', o);
    var p = hedef ? v.hedef : v.govde;
    if (!p || !p.renkler || !p.renkler.length) return varsayilanStil(renk || '#888888', o);
    var c = p.renkler[(sira || 0) % p.renkler.length];
    var s = temel(c, o);
    if (p.kontur) s.kontur = p.kontur;
    KARAKTER[ad](s, c, p);
    // kahraman her temada YESIL vurguyla ayirt edilir (market.js yesilMi dogrular)
    if (hedef && p.vurgu) {
      s.vurgu = { renk: p.vurgu, dash: p.vurguTip === 'damar' ? [0.34, 0.5] : null, kal: 0.32 };
      if (p.vurguTip === 'kontur') s.kontur = p.vurgu;
    }
    return s;
  }

  function temaIdBul(v) {
    var K = window.AppMarketKatalog, i;
    if (!v || !K || !K.TEMALAR) return null;
    for (i = 0; i < K.TEMALAR.length; i++) if (K.TEMALAR[i].deri === v) return K.TEMALAR[i].id;
    return null;
  }

  // ---------------------------------------------------------------
  // SVG YAPI
  // ---------------------------------------------------------------
  // Yapi once sanal agac olarak kurulur; her gercek kap icin TEK insertAdjacentHTML ile ayristirilir, sonra sanal dugumler
  // gercek ogelere baglanir (v.e). Yilan basina ~35 createElementNS + ~150 setAttribute yerine tek ayristirma: bolum girisi hizli.
  var kurulum = null;   // { kaplar: [gercek kap], dugumler: [[o kaba eklenecek sanal kok dugumler]] }
  function el(ad, ana, nit) {
    var v = { ad: ad, nit: nit, cocuk: [], e: null }, i;
    if (ana && ana.cocuk) ana.cocuk.push(v);
    else if (ana) {
      i = kurulum.kaplar.indexOf(ana);
      if (i < 0) { i = kurulum.kaplar.push(ana) - 1; kurulum.dugumler.push([]); }
      kurulum.dugumler[i].push(v);
    }
    return v;
  }
  function kacir(x) { return String(x).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'); }
  function yaz(v) {
    var s = '<' + v.ad, k, i;
    for (k in v.nit) if (v.nit[k] !== null && v.nit[k] !== undefined) s += ' ' + k + '="' + kacir(v.nit[k]) + '"';
    s += '>';
    for (i = 0; i < v.cocuk.length; i++) s += yaz(v.cocuk[i]);
    return s + '</' + v.ad + '>';
  }
  function bagla(v, e) {
    v.e = e;
    for (var i = 0, c = e.firstElementChild; i < v.cocuk.length; i++, c = c.nextElementSibling) bagla(v.cocuk[i], c);
  }
  function bitir() {
    for (var i = 0; i < kurulum.kaplar.length; i++) {
      var kap = kurulum.kaplar[i], L = kurulum.dugumler[i], once = kap.lastElementChild, e;
      kap.insertAdjacentHTML('beforeend', L.map(yaz).join(''));
      e = once ? once.nextElementSibling : kap.firstElementChild;
      for (var j = 0; j < L.length; j++, e = e.nextElementSibling) bagla(L[j], e);
    }
    kurulum = null;
  }
  function f(v) { return Math.round(v * 100) / 100; }
  // kafa (yerel: +x ileri, merkez = kafa hucresi merkezi). B: govde yari genisligi, H: kafa yari genisligi (k biriminde)
  function kafaYolu(sekil, k, B, H, kapali) {
    var n = sekil === 'sivri' ? 0.485 : 0.45, b = sekil === 'sivri' ? 0.12 : 0.24;
    var d = 'M' + f(-0.3 * k) + ',' + f(-B * k) +
      ' C' + f(-0.12 * k) + ',' + f(-B * k) + ' ' + f(-0.06 * k) + ',' + f(-H * k) + ' ' + f(0.1 * k) + ',' + f(-H * k) +
      ' C' + f(0.32 * k) + ',' + f(-H * k) + ' ' + f(n * k) + ',' + f(-b * k) + ' ' + f(n * k) + ',0' +
      ' C' + f(n * k) + ',' + f(b * k) + ' ' + f(0.32 * k) + ',' + f(H * k) + ' ' + f(0.1 * k) + ',' + f(H * k) +
      ' C' + f(-0.06 * k) + ',' + f(H * k) + ' ' + f(-0.12 * k) + ',' + f(B * k) + ' ' + f(-0.3 * k) + ',' + f(B * k);
    return kapali ? d + 'Z' : d;
  }
  // kuyruk ucu (yerel: -x geriye, merkez = kuyruk hucresi merkezi)
  function kuyrukYolu(k, B, kapali) {
    // govde genisliginden yuvarlak, ince bir uca: kenarlar duz egriyle daralir, uc kucuk bir yay
    // incelme bir hucre boyunca: govde kuyruk hucresinin yarisindan (x = +0.5) baslar, uc -0.45'te
    var d = 'M' + f(0.54 * k) + ',' + f(-B * k) +
      ' C' + f(0.2 * k) + ',' + f(-B * k) + ' ' + f(-0.14 * k) + ',' + f(-0.22 * k) + ' ' + f(-0.39 * k) + ',' + f(-0.085 * k) +
      ' Q' + f(-0.47 * k) + ',0 ' + f(-0.39 * k) + ',' + f(0.085 * k) +
      ' C' + f(-0.14 * k) + ',' + f(0.22 * k) + ' ' + f(0.2 * k) + ',' + f(B * k) + ' ' + f(0.54 * k) + ',' + f(B * k);
    return kapali ? d + 'Z' : d;
  }
  function dashYaz(dash, k) { return dash.map(function (v) { return f(v * k); }).join(' '); }
  // daire / elips tek path parcasi olarak (iki goz ayni path'te: oge sayisi yarıya iner, gorunum ayni)
  function daire(cx, cy, rx, ry) {
    return 'M' + f(cx - rx) + ',' + f(cy) + ' a' + f(rx) + ',' + f(ry) + ' 0 1,0 ' + f(2 * rx) + ',0 a' + f(rx) + ',' + f(ry) + ' 0 1,0 ' + f(-2 * rx) + ',0';
  }

  // ---------------------------------------------------------------
  // AYRINTI SEVIYESI (docs/GORSEL-DIL.md bolum 13, docs/PERFORMANS.md kural 4)
  // Ayni cizim; buyuk bolumlerde yalniz katman eksilir:
  //   tam  : butun desen katmanlari, tam goz (ak + iris + bebek + parlama), lav koru. Market, Envanter, kucuk bolumler.
  //   orta : yalniz ana desen (ilk katman). Hafif kipte en az bu.
  //   sade : desen yok, goz = ak + tek bebek (iris rengi varsa onunla), lav koru yok.
  // Seviyeyi kacis.js bolum basina secer: yilanlarin toplam ogesi butceyi asarsa once desen, sonra goz ayrintisi duser.
  // ---------------------------------------------------------------
  var AYRINTI = { tam: 0, orta: 1, sade: 2 };
  function ayrintiNo(a) { return AYRINTI[a] || 0; }
  function desenler(s, a) { var n = ayrintiNo(a); return n === 0 ? s.desen : n === 1 ? s.desen.slice(0, 1) : []; }
  function korVar(s, a) { return !!s.kor && ayrintiNo(a) < 2; }
  // bir yilanin oyundaki ogeleri (kur ile birebir). Paylasilan tanimlar (paylas) ayrica, bolum basina bir kez sayilir.
  var ISARET_OGE = { kapak: 1, parilti: 1, damla: 1, parlak: 1, yaprak: 2, lale: 2, kursun: 1, kor: 1 };
  function ogeSayisi(s, a, korlu, paylas) {
    var n = ayrintiNo(a), sade = n >= 2, kf = s.kafa;
    var goz = 2 + (kf.iris && !sade ? 1 : 0) + (sade ? 0 : 1);                  // ak, iris, bebek, parlama
    if (sade && !s.hedef) return 1 + 3 + 1 + goz;                               // yalin: svg, kontur / ana / desen (ya da sirt), kafa, goz
    var kafa = 3 + 1 + (s.vurgu ? 1 : 0) + (ISARET_OGE[kf.isaret] || 0) + 1;    // kontur, yan, ana, sirt, vurgu, isaret, burun
    var t = 1 + 5 + desenler(s, a).length + (s.vurgu ? 1 : 0) + 1;              // svg, golge / kontur / yan / ana / sirt, desen, vurgu, kafa <g>
    t += paylas ? 1 + 1 + 1 + (s.hedef ? 1 : 0)                                 // kuyruk, kafa, goz, dil: birer <use>
                : 5 + kafa + 1 + goz + (s.hedef ? 2 : 0);                         // satir ici: kuyruk <g> + 4, kafa, goz <g> + path'ler, dil <g> + path
    return t + (korlu && korVar(s, a) ? 2 : 0);
  }

  // ---------------------------------------------------------------
  // PAYLASILAN TANIMLAR: kafa, goz, kuyruk ucu ve dil her yilanda ayni sekildir; bir kez <defs> icinde kurulur,
  // yilanlar <use> ile cogaltir. Renkler tanimda sabit degil: CSS degiskeni (--yk kontur, --yy yan, --ya ana, --ys sirt, ...),
  // degerleri yilanin kabina yazilir. Boylece her bolumde her yilanin rengi farkli olsa da sekil basina TEK tanim yeter.
  // ---------------------------------------------------------------
  var tanimSay = 0;
  function tanim(on, imza, kurucu) {
    if (on.bellek[imza]) return on.bellek[imza];
    var id = 'yc' + (++tanimSay), g = el('g', on.kap, { id: id });
    kurucu(g);
    return (on.bellek[imza] = id);
  }
  function isaretRenk(s) {
    var kf = s.kafa;
    return kf.isaret === 'kapak' ? koyu(s.ana, 0.4) : kf.isaret === 'damla' ? koyu(s.ana, 0.6) : (kf.isaretRenk || '#FFFFFF');
  }
  function renkDegis(s) {
    var kf = s.kafa;
    return '--yk:' + s.kontur + ';--yy:' + s.yan + ';--ya:' + (s.kabuk || s.ana) + ';--ys:' + s.sirt + ';--yso:' + s.sirtOp +
      ';--yso2:' + f(s.sirtOp * 0.8) + ';--yn:' + koyu(s.kabuk || s.ana, 0.7) + ';--yr:' + isaretRenk(s) + ';--yv:' + (s.vurgu ? s.vurgu.renk : '#000') +
      ';--yg:' + kf.gozAk + ';--yh:' + koyu(s.yan, 0.5) + ';--yi:' + (kf.iris || kf.bebekRenk) + ';--yb:' + kf.bebekRenk;
  }

  // kap: <svg> ya da <g>. o: { k (hucre govde kalinligi px), stil (stil() sonucu), ekstra (ipucu halesi + engel flasi),
  //   korKap (lav kor katmani icin ayri <svg>, istege bagli), ayrinti ('tam' | 'orta' | 'sade', varsayilan tam),
  //   tanim (paylasilan <defs>; yoksa kabin icinde kendi <defs>'i kurulur: Market onizlemesi tek basina serilestirilir) }
  // Donen tutamac: guncelle(noktalar [[x,y],...] kuyruk -> kafa, px), kirp(), dil(), dugumler
  function kur(kap, o) {
    var k = o.k, s = o.stil, BW = 0.8, B = BW / 2, H = 0.43, bw = k * BW, cizgiler = [], i, ay = ayrintiNo(o.ayrinti);
    var sade = ay >= 2, yalin = sade && !s.hedef;   // yalin: sade ayrintida kahraman disi yilan (asagida)
    kurulum = { kaplar: [], dugumler: [] };
    // paylas: kafa / goz / kuyruk <defs> + <use> (o.tanim verilince); yoksa ayni tanim kabin icinde satir ici kurulur
    var on = o.tanim && o.paylas !== false ? { kap: o.tanim, bellek: o.tanim._ycTanim || (o.tanim._ycTanim = {}), paylas: true } : { paylas: false };
    kap.style.cssText += ';' + renkDegis(s);
    function parca(ana, imza, kurucu, nit) {
      nit = nit || {};
      if (!on.paylas) { var g = el('g', ana, nit); kurucu(g); return g; }
      nit.href = '#' + tanim(on, imza, kurucu);
      return el('use', ana, nit);
    }
    function cizgi(ana, renk, kal, op, sinif, dash, uc, ofset) {
      var p = el('polyline', ana, { fill: 'none', 'stroke-linejoin': 'round', stroke: renk, 'stroke-width': f(kal), 'stroke-opacity': op === 1 || op === undefined ? null : op, 'class': sinif,
        'stroke-dasharray': dash ? dashYaz(dash, k) : null, 'stroke-dashoffset': ofset ? f(-ofset * k) : null, style: uc ? 'stroke-linecap:' + uc : null });
      cizgiler.push(p);
      return p;
    }
    var isaret = null, flas = null, kor = null, dil = null, ka, ku = null, tekKafa = false;
    var konturK = Math.max(1.4, k * 0.07) * 2, kf = s.kafa, sk = s.sirtKal || 0.26, fk = f(k);
    var gb = kf.gozBuyuk || 1, bb = kf.bebekBuyuk || 1, iris = !!kf.iris && !sade;
    // gozler: ak (+ alttaki halka: konturu paint-order ile once boyanir, ic yarisini ak orter), iris / bebek, parlama.
    // Iki goz ayni path'lerde (renk basina bir path); kirpma x ekseninde basar, iki gozun merkezi ayni x'te (transform-box: fill-box)
    function gozler(t) {
      var L = [], ek = function (a, b, c) { var v = el(a, b, c); L.push(v); return v; };
      var gr = 0.104 * k * gb, hk = Math.max(0.6, k * 0.02), cx = 0.14 * k, Y = [-0.222 * k, 0.222 * k];
      function iki(fn) { return Y.map(fn).join(' '); }
      ek('path', t, { d: iki(function (cy) { return daire(cx, cy, gr, gr); }), style: 'fill:var(--yg);stroke:var(--yh)', 'stroke-opacity': 0.55, 'stroke-width': f(hk * 2), 'paint-order': 'stroke' });
      if (iris) ek('path', t, { d: iki(function (cy) { return daire(cx + 0.02 * k, cy, gr * 0.72, gr * 0.72); }), style: 'fill:var(--yi)' });
      // sade: tek bebek; temanin iris rengi varsa onunla (kehribar / buz mavisi goz kimligi kalir)
      var bs = 'fill:var(' + (sade && kf.iris ? '--yi' : '--yb') + ')';
      if (kf.bebek === 'yarik') ek('path', t, { d: iki(function (cy) { return daire(cx + 0.025 * k, cy, gr * 0.2, gr * 0.62); }), style: bs });
      else ek('path', t, { d: iki(function (cy) { return daire(cx + 0.03 * k, cy, gr * 0.5 * bb, gr * 0.5 * bb); }), style: bs });
      if (!sade) ek('path', t, { d: Y.map(function (cy, j) { var r = Math.max(0.5, gr * 0.26); return daire(cx - 0.017 * k, cy - (j ? 1 : -1) * 0.029 * k - 0.021 * k, r, r); }).join(' '), fill: '#FFFFFF' });
      return L;
    }

    if (yalin) {
      // YALIN (sade, kahraman disi): ayni renk ve bicim, en az oge. Kontur, kafa (kontur + ana tek path), ana govde (yan tonu
      // kenarda kontur halkasiyla birlesir), tek desen cizgisi, gozler. Golge, kuyruk incelmesi, ikincil desenler ve kafa susu
      // yok; uclar yuvarlak. Kafa kontur halkasinin ustunde, ana govdenin altinda: boyun cizgisini govde orter. Kap yok:
      // yerlesim transform'u kafa ve goz path'lerine ayri yazilir (yilan basina 7 oge).
      // Ucuz zenginlik (oge eklemeden): sirt seridi yerine gorunumun ANA desen cizgisi (varsayilanda pul halkalari, vitrayda cam
      // bolmeleri, lavda kabuk plakalari): gorunum kimligi sade bolumde de okunur. Gozler biraz iri (belirgin).
      cizgi(kap, s.kontur, bw + konturK, 1, 'yc-govde', null, 'round');
      ka = el('path', kap, { 'class': 'yc-kafa', d: kafaYolu(kf.sekil, k, B, H, true), style: 'fill:var(--ya);stroke:var(--yk)', 'stroke-width': f(konturK), 'paint-order': 'stroke', 'stroke-linejoin': 'round' });
      cizgi(kap, s.ana, bw, 1, 'yc-govde', null, 'round');
      var d0 = s.desen[0];
      if (d0) cizgi(kap, d0.renk, bw * d0.kal, d0.op, 'yc-desen', d0.dash, d0.uc || 'butt', d0.ofset || 0);
      else cizgi(kap, s.sirt, bw * sk, s.sirtOp, 'yc-sirt', null, 'round');
      gb *= 1.12;
      ka.gz = gozler(kap);
      tekKafa = true;
    } else {
      // zemin golgesi: govdenin hemen alti, ayni hucrelerin icinde (bulaniklik yok)
      var golge = cizgi(kap, '#000000', bw * 0.96, 0.3, 'yc-golge', null, 'round');
      golge.nit.transform = 'translate(' + f(k * 0.04) + ',' + f(k * 0.09) + ')';
      cizgi(kap, s.kontur, bw + konturK, 1, 'yc-govde', null, 'butt');
      // kuyruk ucu (govdenin ustu, desenin alti: govde katmanlari ucta incelir): kontur, yan, ana, sirt
      ku = parca(kap, 'ku|' + fk + '|' + sk, function (t) {
        el('path', t, { d: kuyrukYolu(k, B, false), fill: 'none', style: 'stroke:var(--yk)', 'stroke-width': f(konturK), 'stroke-linejoin': 'round' });
        el('path', t, { d: kuyrukYolu(k, B, true), style: 'fill:var(--yy)' });
        el('path', t, { d: kuyrukYolu(k, B, true), style: 'fill:var(--ya)', transform: 'scale(1,.74)' });
        el('path', t, { d: kuyrukYolu(k, B, true), style: 'fill:var(--ys);fill-opacity:var(--yso)', transform: 'scale(.9,' + f(sk) + ')' });
      }, { 'class': 'yc-kuyruk' });
      cizgi(kap, s.yan, bw, 1, 'yc-govde', null, 'butt');
      cizgi(kap, s.ana, bw * 0.74, 1, 'yc-govde', null, 'butt');
      var D = desenler(s, o.ayrinti);
      for (i = 0; i < D.length; i++) {
        var d = D[i];
        cizgi(kap, d.renk, bw * d.kal, d.op, 'yc-desen', d.dash, d.uc || 'butt', d.ofset || 0);
      }
      cizgi(kap, s.sirt, bw * sk, s.sirtOp, 'yc-sirt', null, 'butt');
      if (s.vurgu) cizgi(kap, s.vurgu.renk, bw * s.vurgu.kal, 1, 'yc-vurgu', s.vurgu.dash, s.vurgu.dash ? 'round' : 'butt');
      // kafa: <g> (yerlesim transform'u + kirpma / dil siniflari) icinde govde, goz ve dil
      ka = el('g', kap, { 'class': 'yc-kafa' });
      parca(ka, 'ka|' + fk + '|' + kf.sekil + '|' + kf.isaret + '|' + !!s.vurgu, function (t) {
        el('path', t, { d: kafaYolu(kf.sekil, k, B, H, false), fill: 'none', style: 'stroke:var(--yk)', 'stroke-width': f(konturK), 'stroke-linejoin': 'round' });
        el('path', t, { d: kafaYolu(kf.sekil, k, B, H, true), style: 'fill:var(--yy)' });
        el('path', t, { d: kafaYolu(kf.sekil, k, B, H, true), style: 'fill:var(--ya)', transform: 'translate(' + f(-0.02 * k) + ',0) scale(.94,.74)' });
        el('ellipse', t, { cx: f(0.08 * k), cy: 0, rx: f(0.26 * k), ry: f(0.1 * k), style: 'fill:var(--ys);fill-opacity:var(--yso2)' });
        if (s.vurgu) el('ellipse', t, { cx: f(-0.08 * k), cy: 0, rx: f(0.2 * k), ry: f(0.06 * k), style: 'fill:var(--yv)' });
        kafaIsaret(t, kf, k);
        // burun delikleri
        var nr = Math.max(0.5, 0.024 * k), nx = 0.38 * k;
        el('path', t, { d: daire(nx, -0.09 * k, nr, nr) + ' ' + daire(nx, 0.09 * k, nr, nr), style: 'fill:var(--yn)', 'fill-opacity': 0.7 });
      });
      parca(ka, 'gz|' + fk + '|' + gb + '|' + bb + '|' + !!kf.iris + '|' + kf.bebek + '|' + sade, gozler, { 'class': 'yc-goz' });
      // dil (yalniz kahraman; gizli, ara sira cikar)
      if (s.hedef) {
        dil = parca(ka, 'dl|' + fk, function (t) {
          el('path', t, { d: 'M' + f(0.44 * k) + ',0 L' + f(0.66 * k) + ',0 L' + f(0.75 * k) + ',' + f(-0.07 * k) + ' M' + f(0.66 * k) + ',0 L' + f(0.75 * k) + ',' + f(0.07 * k),
            fill: 'none', stroke: '#D8434E', 'stroke-width': f(Math.max(1, 0.045 * k)), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        }, { 'class': 'yc-dil', opacity: 0 });
      }
      // lav: nefes alan kor katmani ayri SVG'de (yalniz opakligi canlanir; govde yeniden boyanmaz). Sade ayrintida yok.
      if (korVar(s, o.ayrinti) && o.korKap) kor = cizgi(o.korKap, s.kor.renk, bw * s.kor.kal, 1, 'yc-kor', s.kor.dash, 'butt', s.kor.ofset || 0);
    }

    bitir();
    cizgiler = cizgiler.map(function (v) { return v.e; });
    var yerlesen = [ka.e].concat((ka.gz || []).map(function (v) { return v.e; }));   // kafa ile birlikte yerlesen ogeler
    ka = ka.e; ku = ku && ku.e; dil = dil && dil.e; kor = kor && kor.e;
    var sonKa = 0, sonKu = 0, sonTam = '', sonNokta = '', tamNokta = cizgiler.map(function (p) { return /kc-govde-isaret|kc-govde-flas|yc-golge/.test(p.getAttribute('class') || ''); });
    function aci(a, b) { return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; }
    function guncelle(n, yon) {
      var g0 = n, str;
      // kayma uclarinda ardisik ayni noktalar olabilir: yon ilk sifir olmayan komsu parcadan alinir (atan2(0,0) = 0 sicramasi yok)
      var iK = 1, iB = n.length - 2;
      while (iK < n.length - 1 && n[iK][0] === n[0][0] && n[iK][1] === n[0][1]) iK++;
      while (iB > 0 && n[iB][0] === n[n.length - 1][0] && n[iB][1] === n[n.length - 1][1]) iB--;
      if (n.length > 1 && !yalin) {   // govde kuyruk hucresinin ortasindan degil yarisindan baslar: incelme bir hucreye yayilir
        var dx = n[iK][0] - n[0][0], dy = n[iK][1] - n[0][1], u = Math.hypot(dx, dy) || 1, t = Math.min(0.5 * k, u * 0.5) / u;
        g0 = [[n[0][0] + dx * t, n[0][1] + dy * t]].concat(n.slice(1));
      }
      str = g0.map(function (p) { return f(p[0]) + ',' + f(p[1]); }).join(' ');
      if (str !== sonNokta) {
        var tam = n.map(function (p) { return f(p[0]) + ',' + f(p[1]); }).join(' '), yaz = str;
        if (n.length === 1) { tam += ' ' + f(n[0][0] + 0.01) + ',' + f(n[0][1]); yaz = tam; }
        for (var q = 0; q < cizgiler.length; q++) cizgiler[q].setAttribute('points', tamNokta[q] ? tam : yaz);
        sonNokta = str; sonTam = tam;
      }
      var son = n[n.length - 1], ilk = n[0], hep = n.length > 1 && !(iK === n.length - 1 && n[iK][0] === ilk[0] && n[iK][1] === ilk[1]);
      var ka2 = hep ? aci(n[iB], son) : (yon !== undefined ? yon : sonKa), ku2 = hep ? aci(ilk, n[iK]) : (n.length > 1 ? sonKu : ka2);
      sonKa = ka2; sonKu = ku2;
      var tr = 'translate(' + f(son[0]) + ',' + f(son[1]) + ') rotate(' + f(ka2) + ')';
      for (var e = 0; e < yerlesen.length; e++) yerlesen[e].setAttribute('transform', tr);
      if (ku) ku.setAttribute('transform', 'translate(' + f(ilk[0]) + ',' + f(ilk[1]) + ') rotate(' + f(ku2) + ')');
    }
    var kirpT = 0, dilT = 0;
    return {
      guncelle: guncelle, kor: kor,
      // ipucu halesi + engel flasi (o.ekstra): ilk gerektiginde kurulur (her yilanda iki tam cizgi daha az DOM)
      ekstra: function () {
        if (!o.ekstra || isaret) return;
        kurulum = { kaplar: [], dugumler: [] };
        var vi = el('polyline', kap, { fill: 'none', 'stroke-linejoin': 'round', stroke: '#FFE896', 'stroke-width': f(k + 7), 'class': 'kc-govde-isaret', style: 'stroke-linecap:round' });
        var vf = el('polyline', kap, { fill: 'none', 'stroke-linejoin': 'round', stroke: 'rgba(226,60,60,.62)', 'stroke-width': f(bw + 2), 'class': 'kc-govde-flas', style: 'stroke-linecap:round' });
        bitir();
        isaret = vi.e; flas = vf.e;
        kap.insertBefore(isaret, kap.firstChild);
        [isaret, flas].forEach(function (p) { cizgiler.push(p); tamNokta.push(true); if (sonTam) p.setAttribute('points', sonTam); });
      },
      kirp: function () { if (tekKafa) return; ka.classList.add('yc-kirp'); clearTimeout(kirpT); kirpT = setTimeout(function () { ka.classList.remove('yc-kirp'); }, 260); },
      dil: function () { if (!dil) return false; ka.classList.add('yc-dilcik'); clearTimeout(dilT); dilT = setTimeout(function () { ka.classList.remove('yc-dilcik'); }, 620); return true; },
      kaldir: function () { clearTimeout(kirpT); clearTimeout(dilT); if (kor && kor.parentNode) kor.parentNode.removeChild(kor); }
    };
  }

  // kafa ustu tema isareti (karakter detayi)
  // renkli isaretler --yr degiskeninden (renkDegis / isaretRenk): tanim paylasilir, renk yilanin kabindan gelir
  function kafaIsaret(ka, kf, k) {
    switch (kf.isaret) {
      case 'kapak':    // toprak: koyu kafa plakasi
        el('path', ka, { d: 'M' + f(-0.12 * k) + ',' + f(-0.13 * k) + ' Q' + f(0.18 * k) + ',' + f(-0.2 * k) + ' ' + f(0.34 * k) + ',0 Q' + f(0.18 * k) + ',' + f(0.2 * k) + ' ' + f(-0.12 * k) + ',' + f(0.13 * k) + 'Z', style: 'fill:var(--yr)', 'fill-opacity': 0.55 });
        break;
      case 'parilti':  // buz: kafada dort uclu parilti
        el('path', ka, { d: 'M' + f(0.02 * k) + ',' + f(-0.09 * k) + ' L' + f(0.045 * k) + ',' + f(-0.02 * k) + ' L' + f(0.11 * k) + ',0 L' + f(0.045 * k) + ',' + f(0.02 * k) + ' L' + f(0.02 * k) + ',' + f(0.09 * k) + ' L' + f(-0.005 * k) + ',' + f(0.02 * k) + ' L' + f(-0.07 * k) + ',0 L' + f(-0.005 * k) + ',' + f(-0.02 * k) + 'Z', fill: '#FFFFFF', 'fill-opacity': 0.9 });
        break;
      case 'damla':    // murekkep: kafada murekkep damlasi
        el('path', ka, { d: 'M' + f(-0.14 * k) + ',0 Q' + f(0.02 * k) + ',' + f(-0.1 * k) + ' ' + f(0.08 * k) + ',0 Q' + f(0.02 * k) + ',' + f(0.1 * k) + ' ' + f(-0.14 * k) + ',0Z', style: 'fill:var(--yr)' });
        break;
      case 'parlak':   // kiraz / sedef: tepede parlak hilal
        el('ellipse', ka, { cx: f(0.2 * k), cy: f(-0.12 * k), rx: f(0.12 * k), ry: f(0.045 * k), fill: '#FFFFFF', 'fill-opacity': 0.7, transform: 'rotate(-18 ' + f(0.2 * k) + ' ' + f(-0.12 * k) + ')' });
        break;
      case 'yaprak':   // kiraz kahramani: sap ve yaprak
        el('path', ka, { d: 'M' + f(-0.2 * k) + ',0 Q' + f(-0.05 * k) + ',' + f(-0.16 * k) + ' ' + f(0.14 * k) + ',' + f(-0.05 * k) + ' Q' + f(-0.02 * k) + ',' + f(0.06 * k) + ' ' + f(-0.2 * k) + ',0Z', fill: '#46C976' });
        el('path', ka, { d: 'M' + f(-0.2 * k) + ',0 L' + f(0.08 * k) + ',' + f(-0.06 * k), stroke: '#2C8A4E', 'stroke-width': f(Math.max(0.6, 0.02 * k)), fill: 'none' });
        break;
      case 'lale':     // cini: uc yaprakli lale motifi
        el('path', ka, { d: 'M' + f(-0.16 * k) + ',0 Q' + f(-0.02 * k) + ',' + f(-0.12 * k) + ' ' + f(0.1 * k) + ',' + f(-0.05 * k) + ' Q' + f(0.02 * k) + ',0 ' + f(0.1 * k) + ',' + f(0.05 * k) + ' Q' + f(-0.02 * k) + ',' + f(0.12 * k) + ' ' + f(-0.16 * k) + ',0Z', style: 'fill:var(--yr)', 'fill-opacity': 0.95 });
        el('circle', ka, { cx: f(0.16 * k), cy: 0, r: f(0.035 * k), style: 'fill:var(--yr)' });
        break;
      case 'kursun':   // vitray: kafada kursun hatli cam ucgen
        el('path', ka, { d: 'M' + f(-0.12 * k) + ',' + f(-0.12 * k) + ' L' + f(0.2 * k) + ',0 L' + f(-0.12 * k) + ',' + f(0.12 * k) + 'Z', fill: '#FFFFFF', 'fill-opacity': 0.28, style: 'stroke:var(--yr)', 'stroke-width': f(Math.max(0.8, 0.04 * k)), 'stroke-linejoin': 'round' });
        break;
      case 'kor':      // lav: kafada akkor catlak
        el('path', ka, { d: 'M' + f(-0.2 * k) + ',' + f(0.02 * k) + ' L' + f(-0.04 * k) + ',' + f(-0.05 * k) + ' L' + f(0.06 * k) + ',' + f(0.03 * k) + ' L' + f(0.2 * k) + ',' + f(-0.02 * k), style: 'stroke:var(--yr)', 'stroke-width': f(Math.max(0.8, 0.05 * k)), fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        break;
    }
  }

  window.YilanCiz = {
    kur: kur, stil: stil, temaIdBul: temaIdBul, ogeSayisi: ogeSayisi, AYRINTILAR: ['tam', 'orta', 'sade'],
    gozAk: function (ad, v, hedef) { return stil(ad, v, '#888888', hedef, 0).kafa.gozAk; },
    _renk: { doygun: doygun, koyu: koyu, acik: acik }
  };
})();
