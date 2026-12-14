// pagesTest.js — GitHub Pages yayini (.github/workflows/pages.yml) eksiksiz mi?
//   node tools/pagesTest.js
// index.html, gizlilik.html ve sw.js'in andigi her yerel dosya, pages.yml'deki cp satirlariyla _site'a kopyalanmali:
// kok dosyalar adlariyla, alt klasorler "cp -r" listesiyle. (Eksik klasor: Pages yayini eksik kalir; ornegin css/jetonlar.css.)
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');

let gecti = 0, kaldi = 0;
function dene(ad, fn) { try { fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { kaldi++; console.log('  HATA ' + ad + '\n       ' + (e && e.message || e)); } }

const YML = oku('.github/workflows/pages.yml').replace(/\r/g, '');
const cpSatirlar = YML.split('\n').map(s => s.trim()).filter(s => /^cp\s/.test(s));
const dizinler = new Set(), kokDosyalar = new Set(), desenler = [];
cpSatirlar.forEach(s => {
  const a = s.replace(/^cp\s+(-r\s+)?/, '').replace(/\s+_site\/?$/, '').split(/\s+/);
  a.forEach(x => {
    if (/^cp$/.test(x)) return;
    if (/^-r$/.test(s.split(/\s+/)[1])) dizinler.add(x.replace(/\/$/, ''));
    else if (/\*/.test(x)) desenler.push(new RegExp('^' + x.replace(/[.+]/g, '\\$&').replace(/\*/g, '.*') + '$'));
    else kokDosyalar.add(x);
  });
});

// yerel referanslar
function htmlRef(f) {
  const s = oku(f).replace(/<!--[\s\S]*?-->/g, '');
  return [...s.matchAll(/(?:src|href)="([^"]*)"/g)].map(m => m[1]).filter(x => x && !/^(#|https?:|mailto:|tel:|data:)/.test(x));
}
function swRef() {
  const s = oku('sw.js'), out = [];
  ['CEKIRDEK', 'OYUNLAR'].forEach(ad => {
    const m = new RegExp('var ' + ad + ' = \\[([\\s\\S]*?)\\];').exec(s);
    if (m) [...m[1].matchAll(/'([^']+)'/g)].forEach(x => out.push(x[1]));
  });
  return out;
}
function kopyalanir(ref, dz) {
  dz = dz || dizinler;
  const temiz = ref.replace(/^\.\//, '').split(/[?#]/)[0];
  if (temiz === '' || temiz === '/') return true;                 // './' = index.html
  const ust = temiz.split('/')[0];
  if (temiz.indexOf('/') > 0) return dz.has(ust);
  return kokDosyalar.has(temiz) || desenler.some(r => r.test(temiz));
}

console.log('pages.yml (yayin klasoru)');
dene('cp -r listesi var ve css, js, img, fonts klasorlerini icerir', () => {
  ['css', 'js', 'img', 'fonts'].forEach(d => assert.ok(dizinler.has(d), d + ' pages.yml cp -r listesinde yok'));
});
['index.html', 'gizlilik.html'].forEach(f => dene(f + ': andigi her yerel dosyanin klasoru / adi pages.yml cp listesinde', () => {
  const eksik = htmlRef(f).filter(r => !kopyalanir(r));
  assert.deepStrictEqual(eksik, [], 'pages.yml kopyalamiyor: ' + eksik.join(', '));
}));
dene('sw.js CEKIRDEK + OYUNLAR: her dosyanin klasoru / adi pages.yml cp listesinde', () => {
  const ref = swRef(); assert.ok(ref.length > 20, 'sw.js listesi okunamadi');
  const eksik = ref.filter(r => !kopyalanir(r));
  assert.deepStrictEqual(eksik, [], 'pages.yml kopyalamiyor: ' + eksik.join(', '));
});
dene('yayin dogrulamasi tools/pagesDenetle.js ile yapilir (index.html + gizlilik.html + sw.js)', () => {
  assert.ok(/node tools\/pagesDenetle\.js _site/.test(YML), 'pages.yml pagesDenetle.js cagirmiyor');
  assert.ok(!/\[ -f "_site\/\$f" \]/.test(YML), 'eski grep / [ -f ] dongusu kalmis');
});
const D = require('./pagesDenetle');
dene('pagesDenetle.yerelYol: dosya olmayan baglantilar atlanir, ./ ve / index.html, ?sorgu #parca ayrilir', () => {
  assert.strictEqual(D.yerelYol('./'), 'index.html');
  assert.strictEqual(D.yerelYol('/'), 'index.html');
  ['mailto:lehtestudios@gmail.com', 'tel:+905550000000', '#bolum', 'https://alehte.github.io/Oyunum/', 'http://x.y/z.css', '//cdn.x/y.js', 'javascript:void(0)', 'data:image/png;base64,AA', '']
    .forEach(r => assert.strictEqual(D.yerelYol(r), null, r));
  assert.strictEqual(D.yerelYol('dosya.css?v=2'), 'dosya.css');
  assert.strictEqual(D.yerelYol('css/jetonlar.css#x'), 'css/jetonlar.css');
  assert.strictEqual(D.yerelYol('/js/core.js'), 'js/core.js');
});
dene('pagesDenetle.denetle: dosya olmayan baglantilar eksik sayilmaz, gercekten eksik dosya yakalanir', () => {
  const os = require('os'), kok = fs.mkdtempSync(path.join(os.tmpdir(), 'pages-'));
  const site = path.join(kok, '_site'); fs.mkdirSync(site); fs.mkdirSync(path.join(kok, 'js'));
  fs.writeFileSync(path.join(kok, 'index.html'), '<a href="./">a</a><a href="/">b</a><a href="mailto:a@b.c">m</a><a href="tel:1">t</a>' +
    '<a href="#bolum">c</a><a href="https://x.y/">d</a><link href="dosya.css?v=2"><script src="css/yok.js"></script>');
  fs.writeFileSync(path.join(kok, 'gizlilik.html'), '<a href="mailto:a@b.c">m</a><a href="./">geri</a>');
  fs.writeFileSync(path.join(kok, 'sw.js'), "var CEKIRDEK = ['./', 'index.html'];");
  fs.writeFileSync(path.join(kok, 'js', 'core.js'), '');
  ['index.html', 'dosya.css'].forEach(f => fs.writeFileSync(path.join(site, f), ''));
  try { assert.deepStrictEqual(D.denetle(kok, site), ['css/yok.js']); }
  finally { fs.rmSync(kok, { recursive: true, force: true }); }
});
dene('denetimin kendisi: css klasoru cp listesinden cikarilirsa yakalanir', () => {
  assert.ok(htmlRef('index.html').some(r => /^css\//.test(r)), 'index.html css/ referansi tasimiyor (test bos kaldi)');
  const kopya = new Set(dizinler); kopya.delete('css');
  assert.strictEqual(kopyalanir('css/jetonlar.css'), true);
  assert.strictEqual(kopyalanir('css/jetonlar.css', kopya), false, 'css cp listesinden cikinca yakalanmali');
});

console.log(gecti + '/' + (gecti + kaldi) + ' deneme gecti');
if (kaldi) process.exitCode = 1;
