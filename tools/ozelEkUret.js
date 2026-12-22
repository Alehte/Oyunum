// ozelEkUret.js — Sırala Dur özel (renk karışımı) bölümlerinin tohum seçim tablosu (js/suSiralaOzel.js TOHUM_EK).
//   node tools/ozelEkUret.js            tabloyu üretip dosyaya yazar      node tools/ozelEkUret.js --kontrol   yalnız karşılaştırır
// Neden: çözüm uzunluğu 31-100 arasında 19-29 hamle arasında gelişigüzel geziyordu (54: 26, 55: 19 gibi). Her bölüm için 36
// tohumdan, hedef eğriye en yakın çözüm uzunluğunu veren seçilir (eşitlikte ilk). Bölümler yapıları gereği çözülebilir.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const DOSYA = path.join(__dirname, '..', 'js', 'suSiralaOzel.js'), SON = 100;
const CAPA = [[1, 6], [3, 7], [4, 11], [6, 12], [15, 16.5], [25, 19], [26, 20], [40, 22.5], [100, 26.5]], DALGA = [-1, 0, 0.5, 1];
function hedef(n) {
  for (let i = 1; i < CAPA.length; i++) if (n <= CAPA[i][0]) {
    const a = CAPA[i - 1], b = CAPA[i];
    return a[1] + (b[1] - a[1]) * (n - a[0]) / (b[0] - a[0]) + (n > 6 ? DALGA[(n - 7) % 4] : 0);
  }
  return CAPA[CAPA.length - 1][1];
}
function yukle() {
  const w = {}; w.window = w; vm.createContext(w);
  ['suSirala.js', 'suSiralaOzel.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8'), w));
  return w.SuSiralaOzel;
}
function tablo() {
  const O = yukle(); let s = '';
  for (let n = 1; n <= SON; n++) {
    const h = hedef(n); let en = null;
    for (let e = 0; e < 36; e++) { const f = Math.abs(O.ozelTahtaKur(n, O.ozelTohum(n, e)).cozumHamle - h); if (!en || f < en.f) en = { e, f }; }
    s += n <= 2 ? '0' : en.e.toString(36);          // 1-2: öğretici bölümler olduğu gibi
  }
  return s;
}
module.exports = { hedef, tablo, yukle };
if (require.main === module) {
  const metin = fs.readFileSync(DOSYA, 'utf8'), t = tablo(), R = /var TOHUM_EK = '([0-9a-z]*)'/;
  if (process.argv[2] === '--kontrol') { const ayni = R.exec(metin)[1] === t; console.log(ayni ? 'GUNCEL' : 'FARKLI: node tools/ozelEkUret.js'); process.exit(ayni ? 0 : 1); }
  fs.writeFileSync(DOSYA, metin.replace(R, "var TOHUM_EK = '" + t + "'")); console.log('Yazildi: js/suSiralaOzel.js ' + t);
}
