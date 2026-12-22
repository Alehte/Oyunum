// kacisKur.js — Kaçış? tahtası kuran sabit tohumlu yapıcı (DOM yok, oyun durumu yok).
// Kullananlar: js/gunlukBolum.js (günlük görev, telefonda) ve tools/kacisUret.js (bölüm dosyası üretimi). Tek kaynak burasıdır.
// Kurulan her tahta yapısı gereği çözülebilir: "gereken" yılanlar ters sırayla çıkarılınca kahraman kalp kaybetmeden kurtulur
// (ayrıntı tools/kacisUret.js başlığında). Aynı ayar + aynı tohum her cihazda aynı tahtayı verir: yalnız tamsayı işlemi ve
// kendi üretecini kullanır, Math.random çağırmaz.
// kur(h, rnd): h = { cols, rows, M, D, tuzak, boy:[[uzunluk, ağırlık], ...] } -> [[ [r,c], ... ], ...] (ilk yılan kahraman) ya da null.
(function (global) {
  'use strict';

  var YON = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function agirlikliSec(rnd, tablo) {
    var top = 0, i; for (i = 0; i < tablo.length; i++) top += tablo[i][1];
    var x = rnd() * top;
    for (i = 0; i < tablo.length; i++) { x -= tablo[i][1]; if (x < 0) return tablo[i][0]; }
    return tablo[tablo.length - 1][0];
  }

  // ---- tek bölüm kurma denemesi ----
  function kur(h, rnd) {
    var R = h.rows, C = h.cols, A = R * C;
    var dolu = new Int16Array(A).fill(-1);       // hücre -> yılan sırası
    var maske = new Int16Array(A).fill(-1);      // gereken yolların üstünde: en derin yolun derinliği
    var yilanlar = [], gerekenler = [];           // gerekenler: {i, yol:[hucre], d}
    function ic(r, c) { return r >= 0 && r < R && c >= 0 && c < C; }
    function yol(bas, yon) {                     // kafanın önünden tahta kenarına
      var out = [], r = bas[0] + yon[0], c = bas[1] + yon[1];
      while (ic(r, c)) { out.push(r * C + c); r += yon[0]; c += yon[1]; }
      return out;
    }
    // anchor'dan başlayan rastgele, kendini kesmeyen yürüyüş (L hücre)
    function yuru(bas, L, tuzakMi) {
      var hs = [bas], kume = {}; kume[bas[0] * C + bas[1]] = 1;
      for (var k = 1; k < L; k++) {
        var son = hs[hs.length - 1], aday = [];
        for (var y = 0; y < 4; y++) {
          var r = son[0] + YON[y][0], c = son[1] + YON[y][1], a = r * C + c;
          if (!ic(r, c) || dolu[a] >= 0 || kume[a] || (tuzakMi && maske[a] >= 0)) continue;
          aday.push([r, c]);
        }
        if (!aday.length) return null;
        var s = aday[Math.floor(rnd() * aday.length)];
        hs.push(s); kume[s[0] * C + s[1]] = 1;
      }
      return hs;
    }
    // hücreler (kuyruk->kafa) için yön ve yol; kendi gövdesi yolda ise null
    function yonYol(hs) {
      var a = hs[hs.length - 2], b = hs[hs.length - 1], yon = [b[0] - a[0], b[1] - a[1]];
      var y = yol(b, yon), kendi = {};
      hs.forEach(function (x) { kendi[x[0] * C + x[1]] = 1; });
      for (var i = 0; i < y.length; i++) if (kendi[y[i]]) return null;
      return y;
    }
    function koy(hs, gerekD, y) {
      var i = yilanlar.length;
      yilanlar.push(hs);
      hs.forEach(function (x) { dolu[x[0] * C + x[1]] = i; });
      if (gerekD !== null) {
        gerekenler.push({ i: i, yol: y, d: gerekD });
        y.forEach(function (a) { if (maske[a] < gerekD) maske[a] = gerekD; });
      }
    }
    function yolBos(y) { for (var i = 0; i < y.length; i++) if (dolu[y[i]] >= 0) return false; return true; }

    // kahraman: 3-5 hücre, önünde 9-16 hücrelik yol (küçük tahtada 6+)
    var enAzYol = Math.min(9, Math.floor(Math.min(R, C) / 2)), deneme;
    for (deneme = 0; deneme < 400; deneme++) {
      var hb = [Math.floor(rnd() * R), Math.floor(rnd() * C)];
      var hs0 = yuru(hb, 3 + Math.floor(rnd() * 3), false);
      if (!hs0) continue;
      hs0.reverse();                              // hb kafa
      var y0 = yonYol(hs0);
      if (!y0 || y0.length < enAzYol || y0.length > 16) continue;
      koy(hs0, 0, y0); break;
    }
    if (!yilanlar.length) return null;

    function gerekenKoy(hedefD) {                 // hedefD: hedef alınacak X derinliği (null = < D herhangi)
      var adaylar = gerekenler.filter(function (g) {
        return (hedefD === null ? g.d < h.D : g.d === hedefD) && g.yol.some(function (a) { return dolu[a] < 0; });
      });
      if (!adaylar.length) return false;
      for (var k = 0; k < 60; k++) {
        var X = adaylar[Math.floor(rnd() * adaylar.length)];
        var bos = X.yol.filter(function (a) { return dolu[a] < 0; });
        var an = bos[Math.floor(rnd() * bos.length)];
        var hs = yuru([Math.floor(an / C), an % C], agirlikliSec(rnd, h.boy), false);
        if (!hs) continue;
        if (rnd() < 0.5) hs.reverse();
        for (var yonDene = 0; yonDene < 2; yonDene++, hs.reverse()) {
          var y = yonYol(hs);
          if (!y || !yolBos(y)) continue;
          var d = -1;
          hs.forEach(function (x) { var m = maske[x[0] * C + x[1]]; if (m > d) d = m; });
          d += 1;
          if (d > h.D || (hedefD !== null && d !== hedefD + 1)) continue;
          koy(hs, d, y); return true;
        }
      }
      return false;
    }
    function tuzakKoy() {
      for (var k = 0; k < 80; k++) {
        var r = Math.floor(rnd() * R), c = Math.floor(rnd() * C), a = r * C + c;
        if (dolu[a] >= 0 || maske[a] >= 0) continue;
        var hs = yuru([r, c], agirlikliSec(rnd, h.boy), true);
        if (!hs) continue;
        var kapaliIste = rnd() < 0.85;
        for (var yonDene = 0; yonDene < 2; yonDene++, hs.reverse()) {
          var y = yonYol(hs);
          if (!y) continue;
          if (kapaliIste && yolBos(y)) continue;
          koy(hs, null, y); return true;
        }
      }
      return false;
    }

    // önce D derinliğinde bir zincir, sonra kalan gereken + tuzak karışık
    var enDerin = 0;
    while (enDerin < h.D) { if (!gerekenKoy(enDerin)) return null; enDerin++; }
    var sira = [], i;
    for (i = gerekenler.length - 1; i < h.M; i++) sira.push('g');
    for (i = 0; i < h.tuzak; i++) sira.push('t');
    for (i = sira.length - 1; i > 0; i--) { var j = Math.floor(rnd() * (i + 1)), x = sira[i]; sira[i] = sira[j]; sira[j] = x; }
    for (i = 0; i < sira.length; i++) if (!(sira[i] === 'g' ? gerekenKoy(null) : tuzakKoy())) return null;
    return yilanlar;
  }

  var API = { mulberry32: mulberry32, kur: kur };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else global.KacisKur = API;
})(typeof window !== 'undefined' ? window : this);
