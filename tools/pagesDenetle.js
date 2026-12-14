// pagesDenetle.js — GitHub Pages yayin klasorunde (_site) index.html, gizlilik.html ve sw.js'in andigi her yerel dosya var mi?
//   node tools/pagesDenetle.js _site      (pages.yml "Yayin klasorunu hazirla" adimi cagirir; eksik varsa exit 1)
// Dosya olmayan baglantilar atlanir: #parca, mailto:, tel:, javascript:, data:, http(s)://, //alan. "./" ve "/" = index.html.
// ?sorgu ve #parca dosya yolundan ayrilir. Dosya adlari buyuk/kucuk harf duyarli (Pages Linux).
'use strict';
const fs = require('fs'), path = require('path');

// baglanti -> _site icindeki dosya yolu; dosya degilse null
function yerelYol(ref) {
  let r = String(ref == null ? '' : ref).trim();
  if (!r || /^(#|mailto:|tel:|javascript:|data:|https?:|\/\/)/i.test(r)) return null;
  r = r.split(/[?#]/)[0];
  r = r.replace(/^\.\//, '').replace(/^\//, '');
  if (r === '' || r.endsWith('/')) r += 'index.html';
  return r;
}

function htmlRef(metin) {
  const s = String(metin).replace(/<!--[\s\S]*?-->/g, '');
  return [...s.matchAll(/(?:src|href)="([^"]*)"/g)].map(m => m[1]);
}

function swRef(metin) {
  return [...String(metin).matchAll(/'([a-zA-Z0-9_./-]*\.(?:js|css|json|webp|png|woff2|html))'/g)].map(m => m[1]);
}

// kok: kaynak klasor (html/sw okunur), site: yayin klasoru; donen: eksik dosya listesi
function denetle(kok, site) {
  const oku = f => fs.readFileSync(path.join(kok, f), 'utf8');
  const refler = [].concat(htmlRef(oku('index.html')), htmlRef(oku('gizlilik.html')), swRef(oku('sw.js')), swRef(oku('js/core.js')));
  const eksik = [];
  refler.forEach(ref => {
    const y = yerelYol(ref);
    if (y && !fs.existsSync(path.join(site, y)) && eksik.indexOf(y) < 0) eksik.push(y);
  });
  return eksik;
}

module.exports = { yerelYol, htmlRef, swRef, denetle };

if (require.main === module) {
  const site = process.argv[2] || '_site';
  const eksik = denetle(process.cwd(), site);
  eksik.forEach(f => console.log('EKSIK: ' + f));
  if (eksik.length) process.exitCode = 1;
  else console.log('Pages denetimi: eksik dosya yok');
}
