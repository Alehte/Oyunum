// bocekCiz.js — ateş böceğinin TEK çizimi (yandan, başı sağda): baş + göz, kıvrık antenler, göğüs kalkanı, açık kın kanatları,
// yarı saydam uçuş kanatları, bacaklar, ışık veren boğumlu karın. Süzül tuvali, gezen ışık (js/atesBocegiIsik.js), market önizlemesi
// ve ana ekran simgesi aynı şekilleri kullanır; kimse kendi böceğini çizmez.
// Şekiller komut dizileridir (M/L/Q/C/Z + sayılar), birim = gövde yarıçapı 2,4; merkez (0,0) göğsün arkası. Çizim nesne üretmez.
//   BocekCiz.ciz(c, renk, poz)  renk: {koyu, kin, plaka, kanat, isik, parlak}   c: 2d bağlam (yerleşim ve ölçek çağıranda)
//        poz: { faz (kanat, radyan), nabiz 0..1, salinim (anten), g (genel opaklık), kapali (1: konmuş, kanat kapalı), sade (1: bacak ve damar yok) }
//   BocekCiz.svg(renk)          aynı çizimin durağan SVG parçası (index.html ana ekran simgesi; tools/bocekCizTest.js eşitliği dener)
//   BocekCiz.RENK               yerleşik renkler;  BocekCiz.FENER {x, y}  ışığın merkezi (parıltı buraya oturur)
(function (global) {
  'use strict';
  var RENK = { koyu: '#1A1410', kin: '#2E2219', plaka: '#3A2C20', kanat: '#FFFFFF', isik: '#FFD36B', parlak: '#FFF4D2' };
  var FENER = { x: -2.35, y: 0.42 }, KONTUR = 'rgba(255,255,255,0.35)';
  var KARIN = ['M', 0.5, -0.5, 'C', -0.8, -0.78, -2.3, -0.62, -3.35, 0.38, 'C', -3.6, 0.72, -3.3, 1.02, -2.9, 1.02, 'C', -1.7, 1.12, -0.3, 0.98, 0.6, 0.6, 'Z'];
  var ISIK = ['M', -1.28, -0.5, 'C', -2.2, -0.4, -2.9, 0.02, -3.3, 0.46, 'C', -3.46, 0.72, -3.24, 0.92, -2.88, 0.92, 'C', -2.3, 0.96, -1.7, 0.96, -1.2, 0.9, 'Q', -1.02, 0.2, -1.28, -0.5, 'Z'];
  var OZ = ['M', -1.7, -0.02, 'C', -2.4, 0.02, -2.9, 0.32, -2.98, 0.56, 'C', -2.7, 0.78, -2.1, 0.74, -1.66, 0.62, 'Q', -1.52, 0.3, -1.7, -0.02, 'Z'];
  var BOGUM = ['M', -0.5, -0.62, 'Q', -0.3, 0.2, -0.46, 0.95, 'M', -1.9, -0.36, 'Q', -1.68, 0.3, -1.84, 0.93, 'M', -2.52, -0.08, 'Q', -2.32, 0.4, -2.46, 0.93];
  var GOGUS = ['M', -0.35, -0.42, 'C', 0.1, -0.86, 1.1, -0.8, 1.42, -0.24, 'C', 1.55, 0.3, 1.2, 0.74, 0.5, 0.78, 'C', -0.2, 0.8, -0.55, 0.2, -0.35, -0.42, 'Z'];
  var KALKAN = ['M', 0.2, -0.72, 'C', 0.8, -1, 1.62, -0.78, 1.86, -0.12, 'C', 1.4, -0.28, 0.8, -0.3, 0.3, -0.16, 'Q', 0.08, -0.42, 0.2, -0.72, 'Z'];
  var BAS = ['M', 1.3, -0.3, 'C', 1.7, -0.56, 2.3, -0.3, 2.32, 0.1, 'C', 2.32, 0.5, 1.8, 0.62, 1.42, 0.42, 'Q', 1.16, 0.1, 1.3, -0.3, 'Z'];
  var ANTEN = ['M', 2.05, -0.28, 'Q', 2.35, -1.05, 3.05, -1.2, 'M', 2.2, -0.12, 'Q', 2.8, -0.66, 3.5, -0.56];
  var BACAK = ['M', 1.05, 0.62, 'L', 1.3, 1.16, 'L', 0.98, 1.5, 'M', 0.5, 0.74, 'L', 0.52, 1.3, 'L', 0.1, 1.58, 'M', -0.05, 0.72, 'L', -0.3, 1.24, 'L', -0.78, 1.42];
  // kanatlar kökten (0,0) sola uzanır; açı ve kök çizimde verilir
  var UCUS = ['M', 0, 0, 'C', -0.9, -0.95, -2.6, -1.05, -3.5, -0.35, 'C', -3.8, 0.05, -3.2, 0.4, -2.4, 0.38, 'C', -1.4, 0.36, -0.5, 0.25, 0, 0, 'Z'];
  var DAMAR = ['M', -0.2, -0.06, 'Q', -1.8, -0.5, -3.2, -0.22, 'M', -0.8, -0.1, 'Q', -1.8, 0.05, -2.7, 0.2];
  var KIN = ['M', 0, 0.1, 'C', -0.4, -0.62, -1.9, -0.7, -2.7, -0.08, 'C', -2.2, 0.3, -0.8, 0.42, 0, 0.1, 'Z'];
  var KOK = { x: 0.45, y: -0.6 };
  // duruş: [uzak uçuş, yakın uçuş, uzak kın, yakın kın] açıları (radyan, saat yönü +); kapalı duruşta kın karnın üstüne iner
  var ACIK = [1.12, 0.78, 1.0, 0.56], KAPALI = [0, 0, -0.14, -0.22];

  function yol(c, d) {
    var i = 0, n = d.length, k;
    c.beginPath();
    while (i < n) {
      k = d[i];
      if (k === 'M') { c.moveTo(d[i + 1], d[i + 2]); i += 3; }
      else if (k === 'L') { c.lineTo(d[i + 1], d[i + 2]); i += 3; }
      else if (k === 'Q') { c.quadraticCurveTo(d[i + 1], d[i + 2], d[i + 3], d[i + 4]); i += 5; }
      else if (k === 'C') { c.bezierCurveTo(d[i + 1], d[i + 2], d[i + 3], d[i + 4], d[i + 5], d[i + 6]); i += 7; }
      else { c.closePath(); i += 1; }
    }
  }
  function kanat(c, d, x, aci, alfa, r, kontur, damar) {
    c.save(); c.translate(x, KOK.y); c.rotate(aci);
    c.globalAlpha = alfa; c.fillStyle = r; yol(c, d); c.fill();
    c.strokeStyle = kontur; c.lineWidth = 0.09; c.stroke();
    if (damar) { c.lineWidth = 0.06; yol(c, DAMAR); c.stroke(); }
    c.restore();
  }

  function ciz(c, renk, poz) {
    var g = poz.g == null ? 1 : poz.g, nb = poz.nabiz == null ? 1 : poz.nabiz, f = poz.faz || 0, sw = poz.salinim || 0, kapali = !!poz.kapali;
    var A = kapali ? KAPALI : ACIK, v1 = kapali ? 0 : Math.sin(f) * 0.52, v2 = kapali ? 0 : Math.sin(f + 0.9) * 0.52, kv = kapali ? 0 : Math.sin(f + 0.4) * 0.05;
    c.lineJoin = 'round'; c.lineCap = 'round';
    if (!kapali) {
      kanat(c, UCUS, KOK.x + 0.12, A[0] + v2, 0.24 * g, renk.kanat, renk.kanat, false);                          // uzak uçuş kanadı
      kanat(c, KIN, KOK.x + 0.12, A[2] + kv, 0.8 * g, renk.kin, KONTUR, false);                                  // uzak kın
    }
    if (!poz.sade) { c.globalAlpha = g; c.strokeStyle = KONTUR; c.lineWidth = 0.24; yol(c, BACAK); c.stroke(); c.strokeStyle = renk.koyu; c.lineWidth = 0.13; c.stroke(); }
    c.globalAlpha = g; c.fillStyle = renk.koyu; yol(c, KARIN); c.fill();                                          // karın
    c.strokeStyle = KONTUR; c.lineWidth = 0.1; c.stroke();
    c.globalAlpha = (0.72 + 0.28 * nb) * g; c.fillStyle = renk.isik; yol(c, ISIK); c.fill();                      // ışık veren boğumlar
    c.globalAlpha = (0.45 + 0.55 * nb) * g; c.fillStyle = renk.parlak; yol(c, OZ); c.fill();
    c.globalAlpha = 0.5 * g; c.strokeStyle = renk.koyu; c.lineWidth = 0.1; yol(c, BOGUM); c.stroke();
    c.globalAlpha = g; c.fillStyle = renk.koyu; yol(c, GOGUS); c.fill(); c.strokeStyle = KONTUR; c.lineWidth = 0.1; c.stroke();
    c.strokeStyle = KONTUR; c.lineWidth = 0.24; if (sw) { c.save(); c.translate(0, sw * 0.4); } yol(c, ANTEN); c.stroke();
    c.strokeStyle = renk.koyu; c.lineWidth = 0.12; c.stroke(); if (sw) c.restore();
    c.fillStyle = renk.koyu; yol(c, BAS); c.fill(); c.strokeStyle = KONTUR; c.lineWidth = 0.1; c.stroke();         // baş
    c.fillStyle = renk.plaka; yol(c, KALKAN); c.fill(); c.stroke();                                               // göğüs kalkanı
    c.globalAlpha = 0.9 * g; c.fillStyle = renk.parlak; c.beginPath(); c.arc(1.92, 0.02, 0.17, 0, 6.2832); c.fill();   // göz
    kanat(c, KIN, KOK.x, A[3] + kv, g, renk.kin, KONTUR, false);                                                  // yakın kın
    if (!kapali) kanat(c, UCUS, KOK.x - 0.05, A[1] + v1, 0.42 * g, renk.kanat, renk.kanat, !poz.sade);            // yakın uçuş kanadı
    c.globalAlpha = 1;
  }

  function svg(renk) {
    var r = renk || RENK;
    function p(d, ek) { return '<path d="' + d.join(' ') + '" ' + ek + '/>'; }
    function k(d, x, aci, alfa, dolgu, kontur) {
      return '<g transform="translate(' + x + ' ' + KOK.y + ') rotate(' + Math.round(aci * 57.2958) + ')" opacity="' + alfa + '">' + p(d, 'fill="' + dolgu + '" stroke="' + kontur + '" stroke-width=".09"') + '</g>';
    }
    var K = 'stroke="#FFF" stroke-opacity=".35" stroke-width=".1"', B = 'fill="none" stroke-linecap="round" stroke-linejoin="round"';
    return k(UCUS, 0.57, ACIK[0], 0.45, r.kanat, r.kanat) + k(KIN, 0.57, ACIK[2], 0.8, r.kin, 'rgba(255,255,255,.35)') +
      p(BACAK, B + ' stroke="#FFF" stroke-opacity=".35" stroke-width=".26"') + p(BACAK, B + ' stroke="' + r.koyu + '" stroke-width=".14"') +
      p(KARIN, 'fill="' + r.koyu + '" ' + K) + p(ISIK, 'fill="' + r.isik + '"') + p(OZ, 'fill="' + r.parlak + '"') +
      p(BOGUM, B + ' stroke="' + r.koyu + '" stroke-opacity=".5" stroke-width=".1"') + p(GOGUS, 'fill="' + r.koyu + '" ' + K) +
      p(ANTEN, B + ' stroke="#FFF" stroke-opacity=".35" stroke-width=".26"') + p(ANTEN, B + ' stroke="' + r.koyu + '" stroke-width=".14"') + p(BAS, 'fill="' + r.koyu + '" ' + K) + p(KALKAN, 'fill="' + r.plaka + '" ' + K) +
      '<circle cx="1.92" cy=".02" r=".17" fill="' + r.parlak + '"/>' + k(KIN, 0.45, ACIK[3], 1, r.kin, 'rgba(255,255,255,.35)') + k(UCUS, 0.4, ACIK[1], 0.6, r.kanat, r.kanat);
  }

  global.BocekCiz = { ciz: ciz, svg: svg, RENK: RENK, FENER: FENER };
})(typeof window !== 'undefined' ? window : globalThis);
