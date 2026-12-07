// yerelUygulamaTest.js — Capacitor yerel uygulamasi (https://localhost kokeni) gelistirme / test kancalarini ACMAZ;
// ayni adres tarayicida (Capacitor yok) eskisi gibi acar. DOM'suz (vm), Chrome gerekmez. Calistirma:  node tools/yerelUygulamaTest.js
// Denenen kopyalar (hepsi gercek dosya yuklenerek):
//   js/reklam.js        ?reklamTest sahte modu (saglayici 'yerel' / 'sahte')
//   js/kalite.js        ?kalite zorlamasi, ?kaliteOlc (otomasyon altinda acilis olcumu)
//   js/hedef2048.js     Game2048._test
//   js/atesBocegiOyun.js ?enYuksekBolge kaydi, window.bolgeGit (atesBocegi.js de gercek; DOM her ozelligi kabul eden vekil nesne)
//   js/fpsGosterge.js   ?fps=1 (gosterge dugumu / rAF)
//   js/core.js          ?gelistirme (AppGelistirme + kayitli eski deger)
//   index.html          servis calisani kaydi betigi (sayfadan kesilir, sahte navigator ile calistirilir)
// Sinir: DOM vekil nesnedir (her ozellik / cagri yeni vekil doner); 2048 ve Suzul'un yalniz yukleme ani denenir, oyun akisi degil.
// bolgeGit cagrisi denenmez (yalniz tanimli / tanimsiz). Gercek WebView / Capacitor koprusu burada yok: isNativePlatform sahtedir.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');

const denemeler = [];
function dene(ad, fn) { denemeler.push([ad, fn]); }

// Capacitor yerel uygulamasinin varsayilan kokeni; tarayici durumu ayni adres, Capacitor yok.
const UYGULAMA = { protocol: 'https:', hostname: 'localhost' };
const DURUMLAR = [['yerel uygulama', true], ['tarayici localhost', false]];

// Her ozelligi / cagriyi kabul eden vekil (DOM yerine). Sayiya / metne 0 olarak doner; Promise sanilmasin diye then yok.
function her() {
  const f = function () {};
  return new Proxy(f, {
    get(t, k) {
      if (k === Symbol.toPrimitive) return () => 0;
      if (k === 'then') return undefined;
      if (!(k in t)) t[k] = her();
      return t[k];
    },
    apply() { return her(); },
    construct() { return her(); },
    set(t, k, v) { t[k] = v; return true; }
  });
}
function depoKur(ilk) {
  const depo = Object.assign({}, ilk || {});
  return {
    depo,
    localStorage: { getItem: k => (k in depo ? depo[k] : null), setItem: (k, v) => { depo[k] = String(v); }, removeItem: k => { delete depo[k]; } },
    // core.js AppStore gibi: JSON
    AppStore: {
      get: (k, d) => { if (!(k in depo)) return d; try { return JSON.parse(depo[k]); } catch (e) { return d; } },
      set: (k, v) => { depo[k] = JSON.stringify(v); }, del: k => { delete depo[k]; }
    }
  };
}
// Ortak sahte pencere: vm baglaminin kendisi (window === global).
function pencere(o) {
  const d = depoKur(o.depo);
  const w = {
    location: Object.assign({}, UYGULAMA, { search: o.search || '', href: 'https://localhost/index.html' + (o.search || '') }),
    document: o.document || her(), navigator: o.navigator || her(), history: her(), screen: her(),
    console: { log() {}, warn() {}, error() {} }, Math, JSON, Date, Promise, Number, String,
    setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame() {},
    addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; }, CustomEvent: function () {},
    matchMedia: () => ({ matches: false, addEventListener() {} }), performance: { now: () => 0 },
    localStorage: d.localStorage
  };
  if (o.appStore) w.AppStore = d.AppStore;
  if (o.yerel) w.Capacitor = { isNativePlatform: () => true };
  w.window = w;
  return { w, depo: d.depo };
}
function calistir(w, dosyalar) {
  const ctx = vm.createContext(w);
  dosyalar.forEach(f => vm.runInContext(oku(f), ctx, { filename: f }));
  return ctx;
}

// ---- reklam.js ----
DURUMLAR.forEach(([ad, yerel]) => dene('reklam ' + ad + ': ?reklamTest=1 -> ' + (yerel ? "'yerel' (sahte mod kapali)" : "'sahte'"), () => {
  ['?reklamTest=1', '?reklamTest=2'].forEach(q => {
    const { w } = pencere({ search: q, yerel, appStore: true });
    calistir(w, ['js/reklamAyar.js', 'js/reklam.js']);
    assert.strictEqual(w.ReklamAyar.REKLAM_TEST, true, 'reklamAyar REKLAM_TEST varsayilani degisti');
    assert.strictEqual(w.Reklam._saglayici(), yerel ? 'yerel' : 'sahte', q);
  });
}));

// ---- kalite.js ----
function kaliteKur(o) {
  const zaman = [], attr = {};
  const { w } = pencere({
    search: o.search, yerel: o.yerel,
    navigator: { hardwareConcurrency: 8, deviceMemory: 8, userAgent: o.ua || 'Mozilla/5.0 Chrome/1' },
    document: { readyState: 'complete', hidden: false, documentElement: { setAttribute: (k, v) => { attr[k] = v; } }, getElementById: () => null,
                addEventListener() {}, removeEventListener() {} }
  });
  w.setTimeout = (f, ms) => { zaman.push({ f, ms }); return zaman.length; };
  w.devicePixelRatio = 3; w.Float32Array = Float32Array; w.Float64Array = Float64Array;
  w.MessageChannel = function () { this.port1 = { postMessage() {} }; this.port2 = { onmessage: null }; };
  w.PerformanceObserver = function () { this.observe = () => {}; };
  w.AppEkran = { aktif: () => 'home' };
  calistir(w, ['js/kalite.js']);
  return { K: w.Kalite, attr, zaman };
}
DURUMLAR.forEach(([ad, yerel]) => dene('kalite ' + ad + ': ?kalite=dusuk ' + (yerel ? 'etkisiz' : 'zorlar') + ', ?kaliteOlc=1 ' + (yerel ? 'etkisiz' : 'acar'), () => {
  const a = kaliteKur({ search: '?kalite=dusuk', yerel });
  assert.strictEqual(a.K.seviye(), yerel ? 'yuksek' : 'dusuk');
  assert.strictEqual(a.attr['data-kalite'], yerel ? 'yuksek' : 'dusuk');
  // otomasyon altinda acilis olcumu yalniz ?kaliteOlc=1 ile (yerel adreste) kurulur
  const b = kaliteKur({ search: '?kaliteOlc=1', yerel, ua: 'Mozilla/5.0 HeadlessChrome/1' });
  assert.strictEqual(b.zaman.length, yerel ? 0 : 1, 'acilis olcumu zamanlayicisi');
}));

// ---- hedef2048.js ----
DURUMLAR.forEach(([ad, yerel]) => dene('2048 ' + ad + ': Game2048._test ' + (yerel ? 'tanimsiz' : 'tanimli'), () => {
  const { w } = pencere({ yerel, appStore: true });
  w.AppProgress = her();
  calistir(w, ['js/hedef2048.js']);
  assert.strictEqual(typeof w.Game2048, 'object', 'Game2048 yuklenmedi');
  assert.strictEqual(typeof w.Game2048._test, yerel ? 'undefined' : 'object');
}));

// ---- atesBocegiOyun.js ----
DURUMLAR.forEach(([ad, yerel]) => dene('Suzul ' + ad + ': ?enYuksekBolge=3 ' + (yerel ? 'yazmaz, bolgeGit tanimsiz' : 'yazar, bolgeGit tanimli'), () => {
  const { w, depo } = pencere({ search: '?enYuksekBolge=3', yerel, appStore: true });
  w.AppProgress = her();
  calistir(w, ['js/atesBocegi.js', 'js/atesBocegiOyun.js']);
  assert.strictEqual(typeof w.AtesBocegiOyun, 'object', 'AtesBocegiOyun yuklenmedi');
  assert.strictEqual(typeof w.bolgeGit, yerel ? 'undefined' : 'function');
  if (yerel) assert.strictEqual(depo.ait_suzul_bolge, undefined, 'yerel uygulamada bolge kaydi yazildi');
  else assert.deepStrictEqual(JSON.parse(depo.ait_suzul_bolge), { v: 1, enYuksek: 3, son: 1 });
}));

// ---- fpsGosterge.js ----
DURUMLAR.forEach(([ad, yerel]) => dene('fps ' + ad + ': ?fps=1 ' + (yerel ? 'gosterge kurmaz' : 'gosterge kurar'), () => {
  let dugum = 0, raf = 0;
  const { w } = pencere({ search: '?fps=1', yerel,
    document: { body: { appendChild() { dugum++; } }, createElement: () => ({ setAttribute() {}, classList: { toggle() {} } }), addEventListener() {} } });
  w.requestAnimationFrame = () => ++raf;
  calistir(w, ['js/fpsGosterge.js']);
  assert.strictEqual(dugum, yerel ? 0 : 1, 'gosterge dugumu');
  assert.strictEqual(raf, yerel ? 0 : 1, 'rAF');
}));

// ---- core.js ?gelistirme ----
DURUMLAR.forEach(([ad, yerel]) => dene('core ' + ad + ': ?gelistirme=1 ' + (yerel ? 'etkisiz, eski kayit yok sayilir' : 'acar ve kaydeder'), () => {
  const a = pencere({ search: '?gelistirme=1', yerel });
  calistir(a.w, ['js/core.js']);
  assert.strictEqual(a.w.AppGelistirme, !yerel);
  assert.strictEqual(a.depo.ait_gelistirme, yerel ? undefined : 'true');
  // onceden (tarayicida) kaydedilmis bayrak: yerel uygulamada yok sayilir, silinmez
  const b = pencere({ yerel, depo: { ait_gelistirme: 'true' } });
  calistir(b.w, ['js/core.js']);
  assert.strictEqual(b.w.AppGelistirme, !yerel);
  assert.strictEqual(b.depo.ait_gelistirme, 'true');
}));

// ---- index.html servis calisani kaydi ----
function swBetigi() {
  const html = oku('index.html');
  const betikler = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).filter(s => s.indexOf("serviceWorker.register('sw.js')") >= 0);
  assert.strictEqual(betikler.length, 1, 'servis calisani betigi bulunamadi / birden fazla');
  return betikler[0];
}
function swKur(o) {
  const kayit = [], dinle = {};
  const sw = {
    controller: null, ready: new Promise(() => {}),
    register: yol => { kayit.push(yol); return Promise.resolve({ waiting: null }); },
    addEventListener() {}
  };
  const w = {
    location: { protocol: o.protocol || 'https:', hostname: 'localhost' },
    navigator: o.swYok ? {} : { serviceWorker: sw },
    document: { hidden: false, addEventListener() {}, getElementById: () => null },
    addEventListener: (t, f) => { (dinle[t] = dinle[t] || []).push(f); },
    setTimeout: () => 0
  };
  if (o.yerel) w.Capacitor = { isNativePlatform: () => true };
  if (o.capWeb) w.Capacitor = { isNativePlatform: () => false };
  if (o.capHata) w.Capacitor = { isNativePlatform: () => { throw new Error('kopru'); } };
  w.window = w;
  vm.runInContext(swBetigi(), vm.createContext(w), { filename: 'index.html#sw' });
  (dinle.load || []).forEach(f => f({}));
  return { kayit, yuklemeDinleyici: (dinle.load || []).length };
}
dene("index.html SW: yerel uygulamada register cagrilmaz, load dinleyicisi de kurulmaz", () => {
  const r = swKur({ yerel: true });
  assert.deepStrictEqual(r.kayit, []); assert.strictEqual(r.yuklemeDinleyici, 0);
});
dene("index.html SW: tarayicida (localhost / https) register('sw.js') bir kez", () => {
  assert.deepStrictEqual(swKur({}).kayit, ['sw.js']);
  // Capacitor var ama isNativePlatform false (web platformu): tarayici gibi
  const w = swKur({ capWeb: true }); assert.deepStrictEqual(w.kayit, ['sw.js']); assert.strictEqual(w.yuklemeDinleyici, 1);
});
dene('index.html SW: file:// ve serviceWorker yoksa eskisi gibi kayit yok; isNativePlatform hata atarsa tarayici sayilir', () => {
  assert.deepStrictEqual(swKur({ protocol: 'file:' }).kayit, []);
  assert.deepStrictEqual(swKur({ swYok: true }).kayit, []);
  assert.deepStrictEqual(swKur({ capHata: true }).kayit, ['sw.js']);
});

// ---- calistir ----
(async () => {
  let gecti = 0;
  for (const [ad, fn] of denemeler) {
    try { await fn(); gecti++; console.log('  ok  ' + ad); }
    catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.message)); process.exitCode = 1; }
  }
  console.log(gecti + '/' + denemeler.length + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
})();
