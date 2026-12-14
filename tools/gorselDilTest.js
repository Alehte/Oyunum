// gorselDilTest.js — "gece" görsel dili temeli (css/jetonlar.css, docs/GORSEL-DIL.md). Chrome gerekmez.
// Çalıştırma:  node tools/gorselDilTest.js
// Denenenler: palet değerleri (site ile aynı); metin tonlarının kontrastı >= 7:1 (gece ve yüzey üstünde; --yazi-soluk hariç, yalnız büyük başlık);
//   oyun renkleri sabit; jetonlar TEK kaynakta; boşluk 4 px tabanlı, köşe 18; ızgara zemini statik (animasyonsuz) ve hafif kipte kapalı;
//   sw / index / wwwHazirla yeni dosyayı tanır; süzülen arka plan şekilleri (home-bg) kullanılmıyor.
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
const J = oku('css/jetonlar.css'), CSS = oku('style.css');

let gecti = 0, kaldi = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { kaldi++; console.log('  HATA ' + ad + '\n       ' + String(e && e.message || e).split('\n').join('\n       ')); }
}
// :root, .phone{...} bloğundaki jeton değeri
const kok = J.slice(J.indexOf(':root, .phone{'), J.indexOf('}', J.indexOf(':root, .phone{')));
function jeton(ad) {
  const m = new RegExp('--' + ad.replace(/[-]/g, '\\-') + ':([^;]+);').exec(kok);
  assert.ok(m, '--' + ad + ' yok');
  return m[1].trim();
}
function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
const oran = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

console.log('gorselDil: gece paleti, jetonlar, zemin');
dene('palet: site ile ayni degerler (gece, yuzey, isik, izgara, oyun renkleri)', () => {
  const beklenen = { gece: '#060A14', yuzey: '#0D1526', 'yazi-1': '#ECEFF6', 'yazi-3': '#98A4BC', 'yazi-soluk': '#5A6682', isik: '#FFD36B', izgara: '#5EE08F',
    'oyun-2048': '#C4A5FF', 'oyun-kacis': '#5EE08F', 'oyun-tempo': '#FFA45C', 'oyun-sirala': '#8FB8FF', 'oyun-ates': '#FFD36B' };
  Object.keys(beklenen).forEach(k => assert.strictEqual(jeton(k).toUpperCase(), beklenen[k], k));
});
dene('kontrast: --yazi-1/2/3 gece ve yuzey ustunde >= 7:1; --yazi-soluk yalniz buyuk baslik (3:1 alti degil)', () => {
  ['yazi-1', 'yazi-2', 'yazi-3', 'isik'].forEach(k => ['gece', 'yuzey'].forEach(z => {
    const o = oran(jeton(k), jeton(z));
    assert.ok(o >= 7, '--' + k + ' / --' + z + ' = ' + o.toFixed(2));
  }));
  assert.ok(oran(jeton('yazi-soluk'), jeton('gece')) >= 3, '--yazi-soluk buyuk baslik icin >= 3:1');
  assert.ok(oran(jeton('isik-yazi'), jeton('isik')) >= 7, 'isik ustundeki yazi');
});
dene('oyun renkleri her biri gece ustunde okunur (>= 7:1)', () => {
  ['oyun-2048', 'oyun-kacis', 'oyun-tempo', 'oyun-sirala', 'oyun-ates'].forEach(k => assert.ok(oran(jeton(k), jeton('gece')) >= 7, k));
});
dene('bosluk 4 px tabanli, kose 18 px, govde yazisi >= 14 px, Fredoka', () => {
  const s = [1, 2, 3, 4, 5, 6, 7, 8].map(n => parseInt(jeton('s-' + n), 10));
  assert.deepStrictEqual(s, [4, 8, 12, 16, 24, 32, 48, 64]);
  s.forEach(v => assert.strictEqual(v % 4, 0));
  assert.strictEqual(jeton('r-lg'), '18px'); assert.strictEqual(jeton('radius'), 'var(--r-lg)');
  assert.ok(parseInt(jeton('fs-govde'), 10) >= 14);
  assert.ok(/^'Fredoka'/.test(jeton('font')));
  assert.ok(/clamp\(/.test(jeton('fs-ekran')) && /clamp\(/.test(jeton('fs-hero')), 'buyuk basliklar clamp');
});
dene('jetonlar TEK kaynakta: style.css jeton tanimlamaz (yalniz kullanir)', () => {
  ['gece', 'yuzey', 'yazi-1', 'vurgu', 'r-lg', 's-1', 'fs-govde', 'golge-1', 'cam-zemin-duz', 'zemin-izgara', 'oyun-2048'].forEach(k =>
    assert.ok(!new RegExp('(^|[;{\\s])--' + k + ':').test(CSS.replace(/#screen-[a-z-]+\{[^}]*\}/g, '')), 'style.css icinde tanimli: --' + k));
});
dene('zemin: .phone izgara + gece; izgara statik (animasyon / filtre yok), hafif kipte kapali', () => {
  assert.ok(/\.phone\{[^}]*background:var\(--zemin-izgara\), var\(--gece\)/.test(CSS.replace(/\n/g, ' ')), '.phone zemini');
  const izg = /--zemin-izgara:([\s\S]*?);\n/.exec(J)[1];
  assert.ok(/linear-gradient\(to right/.test(izg) && /linear-gradient\(to bottom/.test(izg) && /var\(--izgara-boy\)/.test(izg));
  assert.ok(!/animation|filter|blur/.test(izg), 'izgara animasyonsuz');
  assert.ok(/html\[data-hafif="1"\] \.phone\{background-image:none;\}/.test(CSS), 'hafif kip izgarayi kapatmali');
});
dene('suzulen arka plan sekilleri (home-bg) hicbir yerde kullanilmiyor', () => {
  assert.ok(!/home-bg/.test(oku('index.html')) && !/url\(img\/home-bg/.test(CSS) && !/home-bg/.test(oku('sw.js')));
});
dene('yeni dosya: index baglantisi jetonlar.css, style.css oncesinde; sw CEKIRDEK; wwwHazirla css/ klasoru', () => {
  const idx = oku('index.html');
  assert.ok(idx.indexOf('css/jetonlar.css') > 0 && idx.indexOf('css/jetonlar.css') < idx.indexOf('href="style.css"'));
  assert.ok(oku('sw.js').indexOf("'css/jetonlar.css'") >= 0);
  assert.ok(/dizinler: \[[^\]]*'css'/.test(oku('tools/wwwHazirla.js')));
});
dene('market ust sekmesi kayan listenin ustunde: blur yok', () => {
  const m = /\.mk-ustsekme\{[^}]*\}/.exec(CSS)[0];
  assert.ok(!/backdrop-filter/.test(m), "mk-ustsekme backdrop-filter");
});

console.log(gecti + '/' + (gecti + kaldi) + ' deneme gecti');
if (kaldi) process.exitCode = 1;
