// oyunTemaTest.js — oyun başına tema (js/market.js `o` alanı): kayıt göçü, seçim, "Hepsine uygula", öne çıkan tema (ana ekran tonu).
// Calistirma:  node tools/oyunTemaTest.js        (Chrome gerekmez)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const oku = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
let gecti = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; }
}
const kopya = o => JSON.parse(JSON.stringify(o));

// core.js göçü + market.js, gerçek açılış sırasıyla. diskteki: 'ait_progress' kaydı (nesne) ya da null.
const core = oku('core.js'), GOC = core.slice(core.indexOf('const KAYIT_SURUM'), core.indexOf('window.AppKayitGoc')) + '\nthis.gocEt = gocEt;';
function ac(diskteki) {
  const g = {}; vm.runInNewContext(GOC, g);
  const p = kopya(g.gocEt(diskteki ? kopya(diskteki) : null).p), ekran = {}, uygulanan = [];
  const el = id => ekran[id] || (ekran[id] = { id, ton: null, sinif: new Set(), style: { setProperty(k, v) { ekran[id][k] = v; }, removeProperty(k) { delete ekran[id][k]; } },
    classList: { add: s => ekran[id].sinif.add(s), remove: (...s) => s.forEach(x => ekran[id].sinif.delete(x)), toggle: (s, v) => ekran[id].sinif[v ? 'add' : 'delete'](s) },
    setAttribute() { uygulanan.push(id); }, removeAttribute() { uygulanan.push(id); } });
  const win = { AppProgress: p, AppSaveProgress(d) { win.disk = kopya(Object.assign({}, win.AppProgress, d)); }, AppReset: [], AppStore: { get: (k, d) => d, set() {} }, AppGold: { get: () => win.AppProgress.gold, harca: () => true, add() {} },
    AtesBocegiOyun: { temaDegisti() { uygulanan.push('ates'); } } };
  const ctx = { window: win, document: { getElementById: el }, console };
  vm.createContext(ctx);
  // kayit sayfadaki gibi AYNI baglamda ayristirilir (market.js diziyi instanceof Array ile dogrular)
  win.AppProgress = vm.runInContext('JSON.parse(' + JSON.stringify(JSON.stringify(p)) + ')', ctx);
  win.AppReset = vm.runInContext('[]', ctx);
  vm.runInContext(oku('marketKatalog.js') + '\n' + oku('market.js'), ctx);
  return { M: win.AppMarket, win, p: win.AppProgress, ton: () => ekran['screen-home']['--tema-ton'] || null, uygulanan };
}
const eskiKayit = (a, s) => ({ surum: 3, gold: 777, unlocked: 40, kacisHearts: { 1: 3 }, market: { surum: 2, s: s || ['toprak', 'sedef', 'lav'], a, ri: [], v: { g: 'x', i: ['buz'] }, h: '2026-12-01', ra: { g: '2026-12-01', n: 2 }, ig: '2026-12-01', ih: 1 } });
const PARCA = { h2048: 'karo', kacis: 'deri', tempo: 'blok', susirala: 'sise', ates: 'isik' };

console.log('oyun başına tema');
dene('göç: eski kayıttaki seçili tema beş oyuna aktarılır; öteki alanlar, sahiplik ve altın aynen', () => {
  const e = eskiKayit('lav'), { M, p, ton } = ac(e);
  M.OYUNLAR.forEach(o => { assert.strictEqual(M.seciliId(o), 'lav', o); assert.strictEqual(M.aktif(o, PARCA[o]), M.bul('lav')[PARCA[o]], o); });
  assert.strictEqual(M.seciliId(), 'lav'); assert.strictEqual(ton(), M.bul('lav').ton.css);
  Object.keys(e.market).forEach(k => assert.deepStrictEqual(kopya(p.market[k]), e.market[k], 'market.' + k));
  assert.strictEqual(p.gold, 777); assert.strictEqual(p.unlocked, 40);
});
dene('göç: varsayılan temalı, market kaydı olmayan ve sürüm 1 kayıtlar', () => {
  let x = ac(eskiKayit('varsayilan')); assert.ok(x.M.OYUNLAR.every(o => x.M.seciliId(o) === 'varsayilan')); assert.strictEqual(x.ton(), null);
  x = ac(null); assert.ok(x.M.OYUNLAR.every(o => x.M.seciliId(o) === 'varsayilan'));
  x = ac({ surum: 3, gold: 5, market: { s: ['kacis.deri.buz', 'h2048.karo.buz', 'kacis.deri.pas'], a: { deri: 'kacis.deri.buz' } } });
  assert.deepStrictEqual(kopya(x.p.market.s), ['buz']); assert.ok(x.M.OYUNLAR.every(o => x.M.seciliId(o) === 'buz')); assert.strictEqual(x.p.gold, 405, 'kaldırılan aile iadesi');
});
dene('oyun başına seçim yalnız o oyunu değiştirir, kaydedilir ve yeniden açılışta aynen gelir', () => {
  const x = ac(eskiKayit('lav')); x.uygulanan.length = 0;
  assert.strictEqual(x.M.sec('toprak', 'tempo'), true);
  assert.ok(!x.uygulanan.includes('board') && !x.uygulanan.includes('ssTahta') && !x.uygulanan.includes('ates'), 'öteki oyunların düğümlerine dokunulmaz');
  assert.strictEqual(x.M.sec('sedef', 'ates'), true);
  const y = ac(x.win.disk);
  [x, y].forEach(z => assert.deepStrictEqual(kopya(z.M.OYUNLAR.map(o => z.M.seciliId(o))), ['lav', 'lav', 'toprak', 'lav', 'sedef']));
  assert.strictEqual(y.M.aktif('tempo', 'blok'), y.M.bul('toprak').blok); assert.strictEqual(y.M.aktif('kacis', 'deri'), y.M.bul('lav').deri);
  assert.deepStrictEqual(kopya(y.M.kullananlar('lav')), ['h2048', 'kacis', 'susirala']);
});
dene('hepsine uygula: oyun verilmeden seçim beş oyunu birden değiştirir', () => {
  const x = ac(eskiKayit('lav')); x.M.sec('toprak', 'tempo'); x.M.sec('sedef');
  assert.ok(x.M.OYUNLAR.every(o => x.M.seciliId(o) === 'sedef')); assert.strictEqual(x.ton(), x.M.bul('sedef').ton.css);
});
dene('sahip olunmayan tema ve bilinmeyen oyun seçilemez', () => {
  const { M } = ac(eskiKayit('lav'));
  assert.strictEqual(M.sec('buz', 'tempo'), false); assert.strictEqual(M.sec('toprak', 'yok'), false); assert.strictEqual(M.sec('yok'), false);
  assert.ok(M.OYUNLAR.every(o => M.seciliId(o) === 'lav'));
});
dene('ana ekran tonu: tek başına en çok seçili tema; eşitlikte orijinal ekran', () => {
  const s = ['toprak', 'buz', 'kumsal', 'sedef', 'lav'];
  [[['lav', 'lav', 'lav', 'toprak', 'sedef'], 'lav'], [['lav', 'lav', 'toprak', 'toprak', 'sedef'], 'varsayilan'], [['toprak', 'buz', 'kumsal', 'sedef', 'lav'], 'varsayilan'],
    [['lav', 'lav', 'toprak', 'buz', 'sedef'], 'lav'], [['varsayilan', 'varsayilan', 'varsayilan', 'lav', 'lav'], 'varsayilan'], [['varsayilan', 'varsayilan', 'lav', 'lav', 'lav'], 'lav'],
    [['varsayilan', 'varsayilan', 'lav', 'lav', 'buz'], 'varsayilan'], [['sedef', 'toprak', 'sedef', 'sedef', 'toprak'], 'sedef']].forEach(([d, b]) => {
    const x = ac(eskiKayit('varsayilan', s));
    x.M.OYUNLAR.forEach((o, i) => x.M.sec(d[i], o));
    const y = ac(x.win.disk);
    [x, y].forEach(z => { assert.strictEqual(z.M.seciliId(), b, d.join()); assert.strictEqual(z.ton(), b === 'varsayilan' ? null : z.M.bul(b).ton.css, d.join()); });
    assert.deepStrictEqual(kopya(y.M.OYUNLAR.map(o => y.M.seciliId(o))), d);
  });
});
dene('bozuk `o` alanı: seçili tema beş oyuna aktarılır; tek bozuk oyun varsayılana düşer; çökme yok', () => {
  [5, 'x', [], {}, null, { kacis: 7 }].forEach(o => { const e = eskiKayit('lav'); e.market.o = o; const { M } = ac(e); assert.ok(M.OYUNLAR.every(x => M.seciliId(x) === 'lav'), JSON.stringify(o)); });
  const e = eskiKayit('lav'); e.market.o = { h2048: 'lav', kacis: 'lav', tempo: 'lav', susirala: 'buz', ates: 'yok' };   // buz: sahip değil
  const { M } = ac(e); assert.deepStrictEqual(kopya(M.OYUNLAR.map(x => M.seciliId(x))), ['lav', 'lav', 'lav', 'varsayilan', 'varsayilan']); assert.strictEqual(M.seciliId(), 'lav');
});
dene('eski sürüm `a`yı değiştirmişse (geri dönüş) o tema geçerlidir', () => {
  const x = ac(eskiKayit('lav')); x.M.sec('toprak', 'tempo');
  const d = x.win.disk; d.market.a = 'sedef';
  const { M } = ac(d); assert.ok(M.OYUNLAR.every(o => M.seciliId(o) === 'sedef'));
});
dene('ilerlemeyi sıfırla: temalar varsayılana döner', () => {
  const x = ac(eskiKayit('lav')); delete x.p.market; x.win.AppReset.forEach(f => f());
  assert.ok(x.M.OYUNLAR.every(o => x.M.seciliId(o) === 'varsayilan')); assert.strictEqual(x.ton(), null);
});
console.log(gecti + ' test gecti');
