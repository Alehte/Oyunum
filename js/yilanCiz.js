// yilanCiz.js — Kacis? yilan cizimi. TEK KAYNAK: oyun (js/kacis.js) ve Market / Envanter onizlemesi (js/marketEkran.js).
//
// Yontem (docs/GORSEL-DIL.md bolum 13): her yilan bir SVG kabinda.
//   - Govde: ayni noktalari paylasan polyline katmanlari (golge > kontur > yan ton > ana ton > desen > sirt isigi).
//     Desenler stroke-dasharray ile cizilir: govdeyi izler, kivrimlarda kopmaz, cikista govdeyle birlikte kayar.
//   - Kafa ve kuyruk ucu: ayri <g>; yalniz transform (translate + rotate) ile yerlesir. Kafa govdeden genis,
//     gozler (ak, iris / bebek, parlama), burun delikleri; kuyruk incelerek biter.
//   - Doku / golge / ton bir kez kurulur; hareket sirasinda yalniz polyline noktalari ve kafa / kuyruk transform'u yazilir.
//   - Hitbox degismez: dokunma alani kacis.js'teki hucre div'leridir; cizim hucrenin icinde kalir.
// Disari: window.YilanCiz = { kur, stil, gozAk, temaIdBul }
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
      s.kafa.gozBuyuk = 1.18; s.kafa.gozAk = '#2A1E14'; s.kafa.bebekRenk = '#0C0805';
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
    var n = sekil === 'sivri' ? 0.5 : 0.47, b = sekil === 'sivri' ? 0.12 : 0.24;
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

  // kap: <svg> ya da <g>. o: { k (hucre govde kalinligi px), stil (stil() sonucu), ekstra (ipucu halesi + engel flasi),
  //   korKap (lav kor katmani icin ayri <svg>, istege bagli) }
  // Donen tutamac: guncelle(noktalar [[x,y],...] kuyruk -> kafa, px), kirp(), dil(), dugumler
  function kur(kap, o) {
    var k = o.k, s = o.stil, BW = 0.8, B = BW / 2, H = 0.47, bw = k * BW, cizgiler = [], g, i;
    kurulum = { kaplar: [], dugumler: [] };
    function cizgi(ana, renk, kal, op, sinif, dash, uc, ofset) {
      var p = el('polyline', ana, { fill: 'none', 'stroke-linejoin': 'round', stroke: renk, 'stroke-width': f(kal), 'stroke-opacity': op === 1 || op === undefined ? null : op, 'class': sinif,
        'stroke-dasharray': dash ? dashYaz(dash, k) : null, 'stroke-dashoffset': ofset ? f(-ofset * k) : null, style: uc ? 'stroke-linecap:' + uc : null });
      cizgiler.push(p);
      return p;
    }
    var isaret = null;
    // zemin golgesi: govdenin hemen alti, ayni hucrelerin icinde (bulaniklik yok)
    var golge = cizgi(kap, '#000000', bw * 0.96, 0.3, 'yc-golge', null, 'round');
    golge.nit.transform = 'translate(' + f(k * 0.04) + ',' + f(k * 0.09) + ')';
    cizgi(kap, s.kontur, bw + Math.max(1.4, k * 0.07) * 2, 1, 'yc-govde', null, 'butt');
    // kuyruk (govdenin ustu, desenin alti: govde katmanlari ucta incelir)
    var ku = el('g', kap, { 'class': 'yc-kuyruk' }), konturK = Math.max(1.4, k * 0.07) * 2;
    el('path', ku, { d: kuyrukYolu(k, B, false), fill: 'none', stroke: s.kontur, 'stroke-width': f(konturK), 'stroke-linejoin': 'round' });
    el('path', ku, { d: kuyrukYolu(k, B, true), fill: s.yan });
    el('path', ku, { d: kuyrukYolu(k, B, true), fill: s.kabuk || s.ana, transform: 'scale(1,.74)' });
    cizgi(kap, s.yan, bw, 1, 'yc-govde', null, 'butt');
    cizgi(kap, s.ana, bw * 0.74, 1, 'yc-govde', null, 'butt');
    for (i = 0; i < s.desen.length; i++) {
      var d = s.desen[i];
      cizgi(kap, d.renk, bw * d.kal, d.op, 'yc-desen', d.dash, d.uc || 'butt', d.ofset || 0);
    }
    cizgi(kap, s.sirt, bw * (s.sirtKal || 0.26), s.sirtOp, 'yc-sirt', null, 'butt');
    if (s.vurgu) cizgi(kap, s.vurgu.renk, bw * s.vurgu.kal, 1, 'yc-vurgu', s.vurgu.dash, s.vurgu.dash ? 'round' : 'butt');
    el('path', ku, { d: kuyrukYolu(k, B, true), fill: s.sirt, 'fill-opacity': s.sirtOp, transform: 'scale(.9,' + f(s.sirtKal || 0.26) + ')' });
    // kafa
    var ka = el('g', kap, { 'class': 'yc-kafa' }), kf = s.kafa;
    el('path', ka, { d: kafaYolu(kf.sekil, k, B, H, false), fill: 'none', stroke: s.kontur, 'stroke-width': f(konturK), 'stroke-linejoin': 'round' });
    el('path', ka, { d: kafaYolu(kf.sekil, k, B, H, true), fill: s.yan });
    el('path', ka, { d: kafaYolu(kf.sekil, k, B, H, true), fill: s.kabuk || s.ana, transform: 'translate(' + f(-0.02 * k) + ',0) scale(.94,.74)' });
    el('ellipse', ka, { cx: f(0.08 * k), cy: 0, rx: f(0.26 * k), ry: f(0.1 * k), fill: s.sirt, 'fill-opacity': f(s.sirtOp * 0.8) });
    if (s.vurgu) el('ellipse', ka, { cx: f(-0.08 * k), cy: 0, rx: f(0.2 * k), ry: f(0.06 * k), fill: s.vurgu.renk });
    kafaIsaret(ka, kf, k, s);
    // burun delikleri
    var nr = f(Math.max(0.5, 0.024 * k)), nx = f(0.38 * k);
    el('path', ka, { d: [-1, 1].map(function (y) { var cy = f(y * 0.09 * k); return 'M' + f(nx - nr) + ',' + cy + ' a' + nr + ',' + nr + ' 0 1,0 ' + f(2 * nr) + ',0 a' + nr + ',' + nr + ' 0 1,0 ' + f(-2 * nr) + ',0'; }).join(' '),
      fill: koyu(s.kabuk || s.ana, 0.7), 'fill-opacity': 0.7 });
    // gozler: ak (+ alttaki halka: konturu paint-order ile once boyanir, ic yarisini ak orter), iris / bebek, parlama.
    // Iki goz tek <g>: kirpma x ekseninde basar, iki gozun merkezi ayni x'te (transform-box: fill-box)
    var gb = kf.gozBuyuk || 1, gr = 0.125 * k * gb, gg = el('g', ka, { 'class': 'yc-goz' }), hk = Math.max(0.6, k * 0.02);
    [-1, 1].forEach(function (y) {
      var cx = 0.15 * k, cy = y * 0.255 * k;
      el('circle', gg, { cx: f(cx), cy: f(cy), r: f(gr), fill: kf.gozAk, stroke: koyu(s.yan, 0.5), 'stroke-opacity': 0.55, 'stroke-width': f(hk * 2), 'paint-order': 'stroke' });
      if (kf.iris) el('circle', gg, { cx: f(cx + 0.02 * k), cy: f(cy), r: f(gr * 0.72), fill: kf.iris });
      var bb = kf.bebekBuyuk || 1;
      if (kf.bebek === 'yarik') el('ellipse', gg, { cx: f(cx + 0.025 * k), cy: f(cy), rx: f(gr * 0.2), ry: f(gr * 0.62), fill: kf.bebekRenk });
      else el('circle', gg, { cx: f(cx + 0.03 * k), cy: f(cy), r: f(gr * 0.5 * bb), fill: kf.bebekRenk });
      el('circle', gg, { cx: f(cx - 0.02 * k), cy: f(cy - y * 0.035 * k - 0.025 * k), r: f(Math.max(0.5, gr * 0.26)), fill: '#FFFFFF' });
    });
    // dil (yalniz kahraman; gizli, ara sira cikar)
    var dil = null;
    if (s.hedef) {
      dil = el('g', ka, { 'class': 'yc-dil', opacity: 0 });
      el('path', dil, { d: 'M' + f(0.44 * k) + ',0 L' + f(0.66 * k) + ',0 L' + f(0.75 * k) + ',' + f(-0.07 * k) + ' M' + f(0.66 * k) + ',0 L' + f(0.75 * k) + ',' + f(0.07 * k),
        fill: 'none', stroke: '#D8434E', 'stroke-width': f(Math.max(1, 0.045 * k)), 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
    }
    var flas = null;
    // lav: nefes alan kor katmani ayri SVG'de (yalniz opakligi canlanir; govde yeniden boyanmaz)
    var kor = null;
    if (s.kor && o.korKap) kor = cizgi(o.korKap, s.kor.renk, bw * s.kor.kal, 1, 'yc-kor', s.kor.dash, 'butt', s.kor.ofset || 0);

    bitir();
    cizgiler = cizgiler.map(function (v) { return v.e; });
    ka = ka.e; ku = ku.e; dil = dil && dil.e; kor = kor && kor.e;
    var sonKa = 0, sonKu = 0, sonTam = '', sonNokta = '', tamNokta = cizgiler.map(function (p) { return /kc-govde-isaret|kc-govde-flas|yc-golge/.test(p.getAttribute('class') || ''); });
    function aci(a, b) { return Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI; }
    function guncelle(n, yon) {
      var g0 = n, str;
      // kayma uclarinda ardisik ayni noktalar olabilir: yon ilk sifir olmayan komsu parcadan alinir (atan2(0,0) = 0 sicramasi yok)
      var iK = 1, iB = n.length - 2;
      while (iK < n.length - 1 && n[iK][0] === n[0][0] && n[iK][1] === n[0][1]) iK++;
      while (iB > 0 && n[iB][0] === n[n.length - 1][0] && n[iB][1] === n[n.length - 1][1]) iB--;
      if (n.length > 1) {   // govde kuyruk hucresinin ortasindan degil yarisindan baslar: incelme bir hucreye yayilir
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
      ka.setAttribute('transform', 'translate(' + f(son[0]) + ',' + f(son[1]) + ') rotate(' + f(ka2) + ')');
      ku.setAttribute('transform', 'translate(' + f(ilk[0]) + ',' + f(ilk[1]) + ') rotate(' + f(ku2) + ')');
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
      kirp: function () { ka.classList.add('yc-kirp'); clearTimeout(kirpT); kirpT = setTimeout(function () { ka.classList.remove('yc-kirp'); }, 260); },
      dil: function () { if (!dil) return false; ka.classList.add('yc-dilcik'); clearTimeout(dilT); dilT = setTimeout(function () { ka.classList.remove('yc-dilcik'); }, 620); return true; },
      kaldir: function () { clearTimeout(kirpT); clearTimeout(dilT); if (kor && kor.parentNode) kor.parentNode.removeChild(kor); }
    };
  }

  // kafa ustu tema isareti (karakter detayi)
  function kafaIsaret(ka, kf, k, s) {
    var r = kf.isaretRenk;
    switch (kf.isaret) {
      case 'kapak':    // toprak: koyu kafa plakasi
        el('path', ka, { d: 'M' + f(-0.12 * k) + ',' + f(-0.13 * k) + ' Q' + f(0.18 * k) + ',' + f(-0.2 * k) + ' ' + f(0.34 * k) + ',0 Q' + f(0.18 * k) + ',' + f(0.2 * k) + ' ' + f(-0.12 * k) + ',' + f(0.13 * k) + 'Z', fill: koyu(s.ana, 0.4), 'fill-opacity': 0.55 });
        break;
      case 'parilti':  // buz: kafada dort uclu parilti
        el('path', ka, { d: 'M' + f(0.02 * k) + ',' + f(-0.09 * k) + ' L' + f(0.045 * k) + ',' + f(-0.02 * k) + ' L' + f(0.11 * k) + ',0 L' + f(0.045 * k) + ',' + f(0.02 * k) + ' L' + f(0.02 * k) + ',' + f(0.09 * k) + ' L' + f(-0.005 * k) + ',' + f(0.02 * k) + ' L' + f(-0.07 * k) + ',0 L' + f(-0.005 * k) + ',' + f(-0.02 * k) + 'Z', fill: '#FFFFFF', 'fill-opacity': 0.9 });
        break;
      case 'damla':    // murekkep: kafada murekkep damlasi
        el('path', ka, { d: 'M' + f(-0.14 * k) + ',0 Q' + f(0.02 * k) + ',' + f(-0.1 * k) + ' ' + f(0.08 * k) + ',0 Q' + f(0.02 * k) + ',' + f(0.1 * k) + ' ' + f(-0.14 * k) + ',0Z', fill: koyu(s.ana, 0.6) });
        break;
      case 'parlak':   // kiraz / sedef: tepede parlak hilal
        el('ellipse', ka, { cx: f(0.2 * k), cy: f(-0.12 * k), rx: f(0.12 * k), ry: f(0.045 * k), fill: '#FFFFFF', 'fill-opacity': 0.7, transform: 'rotate(-18 ' + f(0.2 * k) + ' ' + f(-0.12 * k) + ')' });
        break;
      case 'yaprak':   // kiraz kahramani: sap ve yaprak
        el('path', ka, { d: 'M' + f(-0.2 * k) + ',0 Q' + f(-0.05 * k) + ',' + f(-0.16 * k) + ' ' + f(0.14 * k) + ',' + f(-0.05 * k) + ' Q' + f(-0.02 * k) + ',' + f(0.06 * k) + ' ' + f(-0.2 * k) + ',0Z', fill: '#46C976' });
        el('path', ka, { d: 'M' + f(-0.2 * k) + ',0 L' + f(0.08 * k) + ',' + f(-0.06 * k), stroke: '#2C8A4E', 'stroke-width': f(Math.max(0.6, 0.02 * k)), fill: 'none' });
        break;
      case 'lale':     // cini: uc yaprakli lale motifi
        el('path', ka, { d: 'M' + f(-0.16 * k) + ',0 Q' + f(-0.02 * k) + ',' + f(-0.12 * k) + ' ' + f(0.1 * k) + ',' + f(-0.05 * k) + ' Q' + f(0.02 * k) + ',0 ' + f(0.1 * k) + ',' + f(0.05 * k) + ' Q' + f(-0.02 * k) + ',' + f(0.12 * k) + ' ' + f(-0.16 * k) + ',0Z', fill: r, 'fill-opacity': 0.95 });
        el('circle', ka, { cx: f(0.16 * k), cy: 0, r: f(0.035 * k), fill: r });
        break;
      case 'kursun':   // vitray: kafada kursun hatli cam ucgen
        el('path', ka, { d: 'M' + f(-0.12 * k) + ',' + f(-0.12 * k) + ' L' + f(0.2 * k) + ',0 L' + f(-0.12 * k) + ',' + f(0.12 * k) + 'Z', fill: '#FFFFFF', 'fill-opacity': 0.28, stroke: r, 'stroke-width': f(Math.max(0.8, 0.04 * k)), 'stroke-linejoin': 'round' });
        break;
      case 'kor':      // lav: kafada akkor catlak
        el('path', ka, { d: 'M' + f(-0.2 * k) + ',' + f(0.02 * k) + ' L' + f(-0.04 * k) + ',' + f(-0.05 * k) + ' L' + f(0.06 * k) + ',' + f(0.03 * k) + ' L' + f(0.2 * k) + ',' + f(-0.02 * k), stroke: r, 'stroke-width': f(Math.max(0.8, 0.05 * k)), fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' });
        break;
    }
  }

  window.YilanCiz = {
    kur: kur, stil: stil, temaIdBul: temaIdBul,
    gozAk: function (ad, v, hedef) { return stil(ad, v, '#888888', hedef, 0).kafa.gozAk; },
    _renk: { doygun: doygun, koyu: koyu, acik: acik }
  };
})();
