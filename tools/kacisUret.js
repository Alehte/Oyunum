#!/usr/bin/env node
/* ============================================================
   KAÇIŞ? BÖLÜM ÜRETİCİ 16-250  (yalnızca geliştirme aracı)

   Kullanım (proje kökünde):
     node tools/kacisUret.js            js/bolumler.js'in 16-250 kısmını üretir
     node tools/kacisUret.js --kontrol  yazmaz; dosya üreticinin çıktısıyla aynı mı?

   1-15 (öğrenme bölümleri) METİN OLARAK olduğu gibi kopyalanır; yazmadan önce
   çözülmüş halleri eskiyle deepStrictEqual karşılaştırılır.
   Sabit tohumlu (mulberry32) — her çalıştırma aynı dosyayı üretir.

   ÖLÇÜLER (tools/kacisCozTest.js):
     M = kahramandan önce mutlaka çıkarılması gereken yılan sayısı
     D = bu bağımlılık ağacında en uzun zincir, tuzak = gerekmeyen yılanlar
     Z = M + 2D + tuzak/2 (tek sayılık zorluk)

   EĞRİ (neden böyle): ilk tabloda 15 -> 16 arasında tuzak 9 -> 16, tahta
   12x15 -> 17x20 birden sıçrıyordu; 80-250 arasında 102 bölüm komşusuyla aynı
   ölçüdeydi; 101 sonrası her 20 bölümde bir Z yarıya inip geri çıkıyordu.
     Z_CAPA   ana eğri; 1-100'ün ve 250'nin eski düzeyi korunur.
     DALGA    her onlu blok hafif bir nefesle başlar (Z ~%9 iner), sonra her
              bölümde %1-5 artarak blok sonunda doruğa çıkar.
     TUR_SIRA blok içinde arka arkaya iki bölüm asla aynı türde değildir.

   TÜRLER (yeni kural YOK, yalnız tahta karakteri):
     denge     1-100'ün eski dokusu: yılan boyu 2-5, doluluk ~0.39
     uzun      4-7 hücrelik yılanlar, daha geniş tahta, daha az tuzak
     siki      küçük ama yoğun tahta, doluluk ~0.50 (hücreler ekranda büyük)
     kalabalik çok sayıda kısa yılan, bol tuzak, zincir bir kısa
     zincir    zincir üç uzun, tuzak az
     nefes     seyrek tahta, zincir bir kısa
   Tahta mobil sınırı 30x35, yılan sayısı en çok 117 (DOM bütçesi).

   YAPIM (çözülebilirlik yapı gereği):
     Yılanlar sırayla konur. "Gereken" yılan Y, gereken bir X'in yoluna en az
     bir hücreyle oturur ve KENDİ yolu o ana kadar konan her şeyden boştur.
     Böylece bağımlılık okları hep önce konandan sonra konana gider (döngü
     yok); ters sırayla çıkarmak kalp kaybetmeden kahramanı kurtarır.
     Tuzak yılanlar gereken hiçbir yılanın yoluna hücre koymaz (yoksa gereken
     olurdu); kendi yolları serbest, çoğu bilerek kapalı seçilir.
     Sonuç kacisCozTest.js'teki cözücüyle (kacis.js simulateExit) ölçülür;
     hedef ölçü tutmazsa aynı bölüm sıradaki alt tohumla yeniden kurulur.
   ============================================================ */
'use strict';
var fs = require('fs');
var path = require('path');
var assert = require('assert');
var coz = require('./kacisCozTest.js');
var yapici = require('../js/kacisKur.js');          // kur + mulberry32 (günlük görevle ortak)
var mulberry32 = yapici.mulberry32, kur = yapici.kur;

var HEDEF = path.join(__dirname, '..', 'js', 'bolumler.js');
var ILK = 15, SON = 250, YILAN_UST = 117;
var Z_CAPA = [[15, 33], [30, 47], [50, 60], [80, 77], [100, 85], [250, 112]];
var D_CAPA = [[15, 7], [30, 8], [60, 9], [100, 10], [175, 11], [250, 12]];
var TUR_SIRA = ['nefes', 'denge', 'uzun', 'siki', 'denge', 'kalabalik', 'zincir', 'siki', 'uzun', 'zincir'];
var DALGA = [-0.06, -0.045, -0.03, -0.015, 0, 0.005, 0.015, 0.02, 0.03, 0.04];
// q: tuzak / M oranı, d: zincir farkı, dol: tahta doluluğu, boy: [yılan boyu, ağırlık]
var TURLER = {
  denge:     { q: 1,    d: 0,  dol: 0.39, boy: [[2, 18], [3, 25], [4, 27], [5, 30]] },
  uzun:      { q: 0.75, d: 1,  dol: 0.42, boy: [[4, 20], [5, 30], [6, 30], [7, 20]] },
  siki:      { q: 0.85, d: 0,  dol: 0.50, boy: [[2, 26], [3, 30], [4, 26], [5, 18]] },
  kalabalik: { q: 1.35, d: -1, dol: 0.42, boy: [[2, 40], [3, 40], [4, 20]] },
  zincir:    { q: 0.8,  d: 3,  dol: 0.39, boy: [[2, 18], [3, 25], [4, 27], [5, 30]] },
  nefes:     { q: 0.9,  d: -1, dol: 0.34, boy: [[2, 18], [3, 25], [4, 27], [5, 30]] }
};

// ---- hedef ölçüler ----
function ara(capa, n) {                      // parça parça doğrusal
  for (var i = 1; i < capa.length; i++) if (n <= capa[i][0]) {
    var a = capa[i - 1], b = capa[i];
    return a[1] + (b[1] - a[1]) * (n - a[0]) / (b[0] - a[0]);
  }
  return capa[capa.length - 1][1];
}
function hedef(n) {
  var k = (n - 1) % 10, tur = TUR_SIRA[k], t = TURLER[tur];
  var Z = ara(Z_CAPA, n) * (1 + DALGA[k]), D = Math.round(ara(D_CAPA, n)) + t.d;
  var kalan = Z - 2 * D, M = Math.round(kalan / (1 + t.q / 2)), tuzak = Math.round((kalan - M) * 2);
  while (M + tuzak + 1 > YILAN_UST) { M++; tuzak -= 2; }        // Z aynı kalır
  var top = 0, pay = 0;
  t.boy.forEach(function (x) { top += x[0] * x[1]; pay += x[1]; });
  var alan = (M + tuzak + 1) * (top / pay) / t.dol;
  var cols = Math.min(30, Math.round(Math.sqrt(alan / 1.17)));
  return { cols: cols, rows: Math.min(35, Math.round(alan / cols)), M: M, D: D, tuzak: tuzak, boy: t.boy, tur: tur };
}

function bolumUret(n) {
  var h = hedef(n);
  for (var alt = 0; alt < 2000; alt++) {
    var rnd = mulberry32(n * 7919 + alt * 104729 + 12345);
    var ys = kur(h, rnd);
    if (!ys) continue;
    var b = { cols: h.cols, rows: h.rows, snakes: ys.map(function (hs, i) {
      var y = { id: i === 0 ? 'green' : 's' + (i - 1), cells: hs };
      if (i === 0) y.isHero = true;
      return y;
    }) };
    var o = coz.analiz(b);
    if (o.M !== h.M || o.D !== h.D || o.tuzak !== h.tuzak || o.kendiniKeser.length) continue;
    return { b: b, h: h, o: o, alt: alt };
  }
  throw new Error(n + '. bolum uretilemedi');
}

// ---- kompakt biçim ----
function k36(v) { if (!(v >= 0 && v < 36)) throw new Error('36\'lik taban disi: ' + v); return v.toString(36); }
function kompakt(b) {
  return k36(b.cols) + k36(b.rows) + ' ' + b.snakes.map(function (y) {
    var w = k36(y.cells[0][0]) + k36(y.cells[0][1]);
    for (var i = 1; i < y.cells.length; i++) {
      var dr = y.cells[i][0] - y.cells[i - 1][0], dc = y.cells[i][1] - y.cells[i - 1][1];
      w += dr === -1 ? 'U' : dr === 1 ? 'D' : dc === -1 ? 'L' : 'R';
    }
    return w;
  }).join(' ');
}

// ---- palet: ilk renkler aynen; ekler mevcut renklerin doygunluk/açıklığıyla, yeni tonla ----
function hsl(hex) {
  var r = parseInt(hex.substr(0, 2), 16) / 255, g = parseInt(hex.substr(2, 2), 16) / 255, b = parseInt(hex.substr(4, 2), 16) / 255;
  var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, s = 0, hh = 0, d = mx - mn;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  }
  return [(hh * 60 + 360) % 360, s, l];
}
function hex(hh, s, l) {
  var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((hh / 60) % 2 - 1)), m = l - c / 2, rgb;
  rgb = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
  return rgb.map(function (v) { v = Math.round((v + m) * 255); return (v < 16 ? '0' : '') + v.toString(16).toUpperCase(); }).join('');
}
function uzaklik(a, b) {
  var s = 0;
  for (var i = 0; i < 6; i += 2) s += Math.pow(parseInt(a.substr(i, 2), 16) - parseInt(b.substr(i, 2), 16), 2);
  return Math.sqrt(s);
}
function paletUzat(eski, adet) {
  var p = eski.slice();
  for (var k = p.length; k < adet; k++) {
    var orn = hsl(eski[1 + (k * 7) % (eski.length - 1)]);       // kahraman rengi örnek alınmaz
    var ton = (k * 137.508 + 23) % 360, aday = hex(ton, orn[1], orn[2]);
    // kahraman yeşiline eski paletteki en yakın renkten (uzaklık 56) daha yakın olmasın
    while (uzaklik(aday, eski[0]) < 56) { ton = (ton + 30) % 360; aday = hex(ton, orn[1], orn[2]); }
    p.push(aday);
  }
  return p;
}

// ---- dosya ----
function dosyaMetni() {
  var metin = fs.readFileSync(HEDEF, 'utf8');
  var girdiler = metin.match(/^    \/\/ \d+ — [^\n]*\n    '[^']*'/gm);
  var ilk = girdiler.filter(function (g) { return Number(/\/\/ (\d+)/.exec(g)[1]) <= ILK; });
  if (ilk.length !== ILK) throw new Error('1-' + ILK + ' bulunamadi');
  var eskiPalet = /var PALET = '([0-9A-Fa-f]+)'/.exec(metin)[1].match(/.{6}/g);
  var yeni = [], enCok = 0;
  for (var n = ILK + 1; n <= SON; n++) {
    var u = bolumUret(n);
    enCok = Math.max(enCok, u.b.snakes.length);
    yeni.push('    // ' + n + ' — M:' + u.o.M + ' D:' + u.o.D + ' tuzak:' + u.o.tuzak + ' | tahta ' + u.b.cols + 'x' + u.b.rows +
              (u.h.tur ? ' | tur:' + u.h.tur : '') + "\n    '" + kompakt(u.b) + "'");
  }
  // palet önceki çalıştırmada uzatılmış olabilir: yalnızca ilk 91 (1-100'ün kullandığı) taban alınır
  var taban = eskiPalet.slice(0, 91);
  var palet = paletUzat(taban, Math.max(enCok, taban.length));
  var bas = metin.slice(0, metin.indexOf('  window.BOLUMLER = [\n') + '  window.BOLUMLER = [\n'.length)
    .replace(/normal bölümleri \(\d+ adet\)/, 'normal bölümleri (' + SON + ' adet)')
    .replace(/var PALET = '[0-9A-Fa-f]+'/, "var PALET = '" + palet.join('') + "'");
  return bas + ilk.concat(yeni).join(',\n') + '\n  ].map(coz);\n})();\n';
}

module.exports = { dosyaMetni: dosyaMetni, hedef: hedef, bolumUret: bolumUret };

if (require.main === module) {
  var cikti = dosyaMetni();
  if (process.argv[2] === '--kontrol') {
    var ayni = cikti === fs.readFileSync(HEDEF, 'utf8');
    console.log(ayni ? 'GUNCEL: js/bolumler.js uretici ciktisiyla ayni' : 'FARKLI: node tools/kacisUret.js ile yeniden uret');
    process.exit(ayni ? 0 : 1);
  }
  var eski = coz.yukle(HEDEF).slice(0, ILK);
  var gecici = HEDEF + '.yeni';
  fs.writeFileSync(gecici, cikti);
  try { assert.deepStrictEqual(coz.yukle(gecici).slice(0, ILK), eski); }   // 1-100 birebir mi?
  catch (e) { fs.unlinkSync(gecici); throw e; }
  fs.renameSync(gecici, HEDEF);
  console.log('Yazildi: js/bolumler.js  (' + SON + ' bolum, ' + cikti.length + ' bayt) — 1-' + ILK + ' degismedi');
}
