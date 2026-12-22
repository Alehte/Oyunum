// bocekCizTest.js — ateş böceğinin tek çizimi (js/bocekCiz.js): bütün kullanıcılar aynı dosyayı çağırır, simge üreticiyle aynıdır,
// çizim nesne üretmez, Süzül'ün yıldız izi sabit havuzdur.  node tools/bocekCizTest.js [--simge] (index.html simgesini yeniden yazar)
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const KOK = path.join(__dirname, '..'), oku = f => fs.readFileSync(path.join(KOK, f), 'utf8').replace(/\r\n/g, '\n');
require('../js/bocekCiz.js');
const B = globalThis.BocekCiz, HTML = oku('index.html'), SIMGE = /<g transform="translate\(40 34\) rotate\(-10\) scale\(6\.4\)">([\s\S]*?)<\/g><\/svg><\/div>/;
if (process.argv.includes('--simge')) { const h = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8'), m = SIMGE.exec(h); fs.writeFileSync(path.join(KOK, 'index.html'), h.replace(m[1], () => B.svg())); console.log('simge yazıldı'); process.exit(0); }
let gecti = 0;
function dene(ad, fn) { try { fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; } }
const OYUN = oku('js/atesBocegiOyun.js'), ISIK = oku('js/atesBocegiIsik.js'), MARKET = oku('js/marketEkran.js');

dene('üç kullanıcı da BocekCiz.ciz çağırır; index.html onu kullananlardan önce yükler, çevrimdışı önbellekte', () => {
  assert.ok(/BocekCiz\.ciz\(c, R, P\)/.test(OYUN) && /B\.ciz\(bx, B\.RENK, poz\)/.test(ISIK) && /BocekCiz\.ciz\(x, /.test(MARKET));
  assert.ok(HTML.indexOf('js/bocekCiz.js') > 0 && HTML.indexOf('js/bocekCiz.js') < HTML.indexOf('js/atesBocegiIsik.js'));
  assert.ok(/CEKIRDEK = \[[^\]]*'js\/bocekCiz\.js'/.test(oku('sw.js')));
});
dene('ana ekran simgesi üreticinin çıktısıyla birebir aynı', () => assert.strictEqual(SIMGE.exec(HTML)[1], B.svg(), 'node tools/bocekCizTest.js --simge'));
dene('açık ve kapalı duruş: kayıt / geri yükleme dengeli, bütün renkler kullanılır, kapalıda uçuş kanadı yok', () => {
  const say = kapali => {
    const o = { derin: 0, renk: new Set(), dolgu: 0 }, c = new Proxy({}, { get: (h, k) => k === 'save' ? () => o.derin++ : k === 'restore' ? () => o.derin-- : k === 'fill' ? () => { o.dolgu++; o.renk.add(h.fillStyle); } : k in h ? h[k] : () => {}, set: (h, k, v) => { h[k] = v; assert.ok(v === v && v !== undefined, k); return true; } });
    B.ciz(c, B.RENK, { faz: 1.3, nabiz: .4, salinim: .1, g: .8, kapali }); assert.strictEqual(o.derin, 0); return o;
  };
  const a = say(0), k = say(1);
  ['koyu', 'kin', 'plaka', 'kanat', 'isik', 'parlak'].forEach(r => assert.ok(a.renk.has(B.RENK[r]), r));
  assert.ok(!k.renk.has(B.RENK.kanat) && k.dolgu < a.dolgu);
});
dene('kare başına nesne yok: 60 000 çizimde bellek büyümez', () => {
  if (!global.gc) { require('v8').setFlagsFromString('--expose_gc'); global.gc = require('vm').runInNewContext('gc'); }
  const f = () => {}, c = {}; ['save', 'restore', 'translate', 'rotate', 'scale', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'arc', 'fill', 'stroke'].forEach(k => { c[k] = f; });
  const poz = { faz: 0, nabiz: 1, salinim: .1, g: 1, kapali: 0, sade: 0 };
  for (let i = 0; i < 5000; i++) B.ciz(c, B.RENK, poz); global.gc(); const once = process.memoryUsage().heapUsed;
  for (let i = 0; i < 60000; i++) { poz.faz = i * .3; B.ciz(c, B.RENK, poz); } const fark = process.memoryUsage().heapUsed - once;
  assert.ok(fark < 60000 * 200, 'çizim başına ' + (fark / 60000).toFixed(0) + ' bayt');
});
dene('Süzül yıldız izi: sabit 12 yuvalı havuz; hafif kip, azaltılmış hareket ve düşük kalitede kapalı; oyunun rastgele dizisine dokunmaz', () => {
  const g = /function yildizIzi[\s\S]*?\n  \}\n/.exec(OYUN)[0];
  assert.ok(/YILDIZ_HAVUZ = 12/.test(OYUN) && /new Float32Array\(YILDIZ_HAVUZ \* 5\)/.test(OYUN));
  assert.ok(/if \(azHareketOn \|\| sade/.test(g) && !/Math\.random|new |\[\]|\{\}/.test(g));
});
console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
