// zorlukOlc.js — bölümlü oyunların tüm bölümlerini çözücülerle ölçer (yalnız geliştirme aracı, test değildir).
//   node tools/zorlukOlc.js [--json dosya] [--kok klasör]
// Kaçış?  : M (önce çıkarılması gereken), D (zincir), tuzak; Z = M + 2D + tuzak/2 (tools/kacisCozTest.js zorluk)
// Özel    : tüm yılanlar çıkar; yılan sayısı, başta serbest olan, katman (en uzun bekleme zinciri); Z = yılan/2 + 2 x katman
// Sırala  : en kısa çözüm (A*), yol boyu tuzak %, perdeli şişe; Z = en kısa + tuzak/4 + 1,5 x perde
// S. özel : modülün kendi referans çözümü (cozumHamle)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const a = process.argv.slice(2), al = (k, y) => { const i = a.indexOf(k); return i < 0 ? y : a[i + 1]; };
const KOK = path.resolve(al('--kok', path.join(__dirname, '..')));
const K = require(path.join(KOK, 'tools', 'kacisCozTest.js')), U = require(path.join(KOK, 'tools', 'suSiralaUret.js'));

function kacis() { return K.yukle(path.join(KOK, 'js', 'bolumler.js')).map((b, i) => { const o = K.analiz(b); return { n: i + 1, M: o.M, D: o.D, tuzak: o.tuzak, tahta: b.cols + 'x' + b.rows, Z: K.zorluk(o) }; }); }
function katmanlar(b) {                       // kaç "tur"da biter: her turda o an serbest olan bütün yılanlar çıkar
  K.KURAL.KC_ROWS = b.rows; K.KURAL.KC_COLS = b.cols;      // oyunun kendi çıkış kuralı (kendi kuyruğu yoldan çekilirse geçer)
  let L = b.snakes.map(s => ({ id: s.id, cells: s.cells, dir: K.KURAL.deriveDir(s.cells, s.dir) })), tur = 0, ilk = 0;
  while (L.length) {
    const dolu = new Map(); L.forEach(s => s.cells.forEach(c => dolu.set(c[0] + '_' + c[1], s.id)));
    const cik = L.filter(s => K.KURAL.simulateExit(s, dolu, false) === null);
    if (!cik.length) return null;
    if (!tur) ilk = cik.length; tur++; L = L.filter(s => cik.indexOf(s) < 0);
  }
  return { tur, ilk };
}
function kacisOzel() {
  const w = {}; w.window = w; vm.createContext(w); vm.runInContext(fs.readFileSync(path.join(KOK, 'js', 'ozel_bolumler.js'), 'utf8'), w);
  return Array.from(w.OZEL_BOLUMLER).map((b, i) => { const k = katmanlar(b); return { n: i + 1, ad: b.ad, yilan: b.snakes.length, serbest: k ? k.ilk : 0, katman: k ? k.tur : -1, Z: k ? b.snakes.length / 2 + 2 * k.tur : -1 }; });
}
function sirala() {
  const { S } = U.yukle(), L = [];
  for (let n = 1; n <= 250; n++) {
    const B = S.bolumUret(n), c = U.enKisaCozum(B), t = c.yol ? U.yolTuzakOrani(B, c.yol) : -1, p = B.gizli.filter(x => x > 0).length, k = c.yol ? c.yol.length : -1;
    L.push({ n, renk: B.renkSayisi, bos: B.bosTup, enKisa: k, tuzak: t, perde: p, butce: B.cozumHamle, tur: B.profil.tur || '', boy: U.farkliBoy(B), Z: k + Math.max(0, t) / 4 + 1.5 * p });
  }
  return L;
}
function siralaOzel() {                       // en kısa çözüm değil: kurulumun kendi çözüm yolu (hamle), kurulum özeti
  const w = {}; w.window = w; vm.createContext(w);
  ['suSirala.js', 'suSiralaOzel.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(KOK, 'js', f), 'utf8'), w));
  return Array.from({ length: 100 }, (_, i) => { const b = w.SuSiralaOzel.ozelBolumUret(i + 1); return { n: i + 1, hedef: b.hedefler.length, sise: b.tupler.length, Z: b.cozumHamle }; });
}
module.exports = { siralaOzel, kacis, kacisOzel, sirala, katmanlar };
if (require.main === module) {
  const s = { kacis: kacis(), kacisOzel: kacisOzel(), sirala: sirala() };
  s.siralaOzel = siralaOzel();
  if (al('--json')) fs.writeFileSync(al('--json'), JSON.stringify(s));
  const yaz = (ad, L, f) => { console.log('\n' + ad); let m = ''; L.forEach((x, i) => { m += f(x).padEnd(24); if (i % 6 === 5) { console.log(m); m = ''; } }); if (m) console.log(m); };
  yaz('Kaçış? özel (n yılan/serbest/katman Z)', s.kacisOzel, x => x.n + ' ' + x.yilan + '/' + x.serbest + '/' + x.katman + ' Z' + x.Z);
  yaz('Sırala Dur (n renk/enKısa/tuzak%/perde Z)', s.sirala, x => x.n + ' ' + x.renk + '/' + x.enKisa + '/' + x.tuzak + '/' + x.perde + ' Z' + x.Z.toFixed(0));
}
