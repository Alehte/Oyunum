#!/usr/bin/env node
/* gunlukUret.js — günlük görevin tohum tablosunu üretir (js/gunlukBolum.js @@TABLO bloğu). Yalnız geliştirme aracı.
     node tools/gunlukUret.js            üretir ve yazar
     node tools/gunlukUret.js --kontrol  yazmaz; dosya üreticinin çıktısıyla aynı mı?
   728 günün her biri için ilk uygun tohum alınır:
     Kaçış: ölçüler (M, D, tuzak) haftanın gününün hedefiyle birebir, kendi gövdesine çarpan yılan yok, 3 kalple kayıpsız çözülüyor.
     Sırala: başta hazır renk yok, karışık boyda en az iki şişe boyu, perde sayısı tutuyor, A* en kısa çözüm orta bantta
             (SIRALA_PENCERE), yol boyu tuzak oranı <= %20, perdeli günde bilgisiz oyuncu botu da bitirebiliyor. */
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const KOK = path.join(__dirname, '..'), HEDEF = path.join(KOK, 'js', 'gunlukBolum.js');
const coz = require('./kacisCozTest.js'), U = require('./suSiralaUret.js');

/* renk sayısı -> en kısa çözüm penceresi (hamle) */
const SIRALA_PENCERE = { 7: [19, 24], 8: [22, 27] };
const TUZAK_UST = 20;
/* bilgisiz bot: üretimde bu tohumlar; hepsi en fazla 3 kez baştan başlayarak bitirmeli */
const BOT = [1, 2, 3, 4, 5, 6, 7, 8];

function yukle(metin) {
  const w = {}; w.window = w; vm.createContext(w);
  ['kacisKur.js', 'bolumler.js', 'suSirala.js'].forEach(f => vm.runInContext(fs.readFileSync(path.join(KOK, 'js', f), 'utf8'), w));
  vm.runInContext(metin || fs.readFileSync(HEDEF, 'utf8'), w);
  return w;
}
function kacisUygun(b, h) {
  const o = coz.analiz(b);
  if (o.M !== h.M || o.D !== h.D || o.tuzak !== h.tuzak || o.kendiniKeser.length) return false;
  const r = coz.oynat(b, o.hamle);
  return r.bitti && r.kalp === 3;
}
/* uygunsa { enKisa, tuzak }, değilse null */
function siralaUygun(w, d) {
  const S = w.SuSirala, p = d.profil;
  if (S.bedavaMi(d)) return null;
  if (p.kapasiteAgirlik[0] && U.farkliBoy(d) < 2) return null;
  if (d.gizli.filter(x => x > 0).length !== p.gizliTup) return null;
  const c = U.enKisaCozum(d, 60000), pen = SIRALA_PENCERE[p.renk];
  if (!c.yol || c.yol.length < pen[0] || c.yol.length > pen[1] || !U.yoluDogrula(d, c.yol)) return null;
  const tz = U.yolTuzakOrani(d, c.yol);
  if (tz < 0 || tz > TUZAK_UST) return null;
  if (p.gizliTup && U.bilgisizBasarisiz(d, BOT) > 0) return null;
  return { enKisa: c.yol.length, tuzak: tz };
}
const h36 = (v, n) => { const s = v.toString(36); if (s.length > n) throw new Error('tablo hanesi taşti: ' + v); return s.padStart(n, '0'); };

function tablo(w, bildir) {
  const G = w.GunlukBolum, S = w.SuSirala; let K = '', T = '';
  for (let g = 0; g < G.CEVRIM; g++) {
    let alt = 0;
    for (;; alt++) { const b = G.kacisKur(g, alt); if (b && kacisUygun(b, G.kacisAyar(g))) break; if (alt > 1290) throw new Error('kacis gun ' + g); }
    K += h36(alt, 2);
    for (let k = 0;; k++) {
      if (k > 1290) throw new Error('sirala gun ' + g);
      const p = G.siralaProfil(g), tohum = G.siralaTohum(g, k), d = S.tahtaKur(p, tohum);
      d.gizli = S.perdeKur(d.tupler, p, tohum);
      const u = siralaUygun(w, d);
      if (u) { T += h36(k, 2) + h36(u.enKisa, 1) + h36(u.tuzak, 1); break; }
    }
    if (bildir && g % 50 === 49) console.log((g + 1) + ' gün');
  }
  return { K, T };
}
function metinUret(bildir) {
  const m = fs.readFileSync(HEDEF, 'utf8'), t = tablo(yukle(m), bildir);
  return m.replace(/var KACIS_TABLO = '[^']*';/, "var KACIS_TABLO = '" + t.K + "';").replace(/var SIRALA_TABLO = '[^']*';/, "var SIRALA_TABLO = '" + t.T + "';");
}
module.exports = { yukle, kacisUygun, siralaUygun, SIRALA_PENCERE, TUZAK_UST, BOT };

if (require.main === module) {
  const c = metinUret(true);
  if (process.argv[2] === '--kontrol') {
    const ayni = c === fs.readFileSync(HEDEF, 'utf8');
    console.log(ayni ? 'GUNCEL' : 'FARKLI: node tools/gunlukUret.js'); process.exit(ayni ? 0 : 1);
  }
  fs.writeFileSync(HEDEF, c); console.log('Yazildi: js/gunlukBolum.js');
}
