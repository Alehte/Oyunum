// guncellemeTest.js — Play içi esnek güncelleme (js/guncelleme.js): mantık, bağlantılar ve gerçek sayfada sahte eklentiyle uçtan uca akış.
//   node tools/guncellemeTest.js [--resim <dosya.png>]
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path'), vm = require('vm');
const KOK = path.join(__dirname, '..'), oku = f => fs.readFileSync(path.join(KOK, f), 'utf8').replace(/\r\n/g, '\n');
const { kur } = require('../js/guncelleme.js');
let gecti = 0;
async function dene(ad, fn) { try { await fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; } }
function ortam(bilgi, kod) {
  const o = { cagri: [], kart: [], soruldu: false, dinle: null, bilgi };
  o.G = kur({
    eklenti: {
      async getAppUpdateInfo() { o.cagri.push('bilgi'); if (o.bilgi instanceof Error) throw o.bilgi; return o.bilgi; },
      async startFlexibleUpdate() { o.cagri.push('pencere'); if (kod instanceof Error) throw kod; return { code: kod }; },
      async completeFlexibleUpdate() { o.cagri.push('kur'); if (o.kurHata) throw new Error('yer yok'); },
      async addListener(ad, f) { assert.strictEqual(ad, 'onFlexibleUpdateStateChange'); o.dinle = f; }
    },
    hazir: () => o.hazir, kart: g => o.kart.push(g), soruldu: () => o.soruldu, sorulduYaz: () => { o.soruldu = true; }
  });
  return o;
}
const VAR = { updateAvailability: 2, flexibleUpdateAllowed: true, installStatus: 0 };
(async () => {
  await dene('güncelleme var, kabul: pencere bir kez; indirme bitince düğme bir kez; "Yeniden başlat" kurar', async () => {
    const o = ortam(VAR, 0); assert.strictEqual(await o.G.ac(), 'kabul'); assert.deepStrictEqual([o.cagri, o.kart], [['bilgi', 'pencere'], []]);
    o.dinle({ installStatus: 2, bytesDownloaded: 5 }); assert.deepStrictEqual(o.kart, []);
    o.dinle({ installStatus: 11 }); o.dinle({ installStatus: 11 }); assert.deepStrictEqual(o.kart, [true]);
    assert.strictEqual(await o.G.yenidenBaslat(), true); assert.strictEqual(o.cagri.pop(), 'kur');
  });
  await dene('red: aynı oturumda yeniden sorulmaz', async () => {
    const o = ortam(VAR, 1); assert.strictEqual(await o.G.ac(), 'red'); assert.strictEqual(await o.G.ac(), 'soruldu'); assert.strictEqual(o.cagri.filter(c => c === 'pencere').length, 1);
  });
  await dene('güncel / esnek izin yok / bilinmiyor / Play yok (hata): pencere ve düğme yok, hata taşmaz', async () => {
    for (const b of [{ updateAvailability: 1 }, { updateAvailability: 2, flexibleUpdateAllowed: false }, { updateAvailability: 0 }, null, new Error('API_NOT_AVAILABLE')]) {
      const o = ortam(b, 0); await o.G.ac(); assert.ok(!o.cagri.includes('pencere')); assert.deepStrictEqual(o.kart, []); assert.strictEqual(o.soruldu, false);
    }
    const o = ortam(VAR, new Error('x')); assert.strictEqual(await o.G.ac(), 'hata');
  });
  await dene('önceki oturumda inmiş: pencere açılmadan düğme gelir; iniyorsa yalnız dinlenir', async () => {
    let o = ortam({ updateAvailability: 3, installStatus: 11 }); assert.strictEqual(await o.G.ac(), 'inmis'); assert.deepStrictEqual([o.kart, o.cagri], [[true], ['bilgi']]);
    o = ortam({ updateAvailability: 3, installStatus: 2 }); assert.strictEqual(await o.G.ac(), 'iniyor'); o.dinle({ installStatus: 11 }); assert.deepStrictEqual(o.kart, [true]);
  });
  await dene('arkadayken biten indirme öne gelince görülür; güncelleme yoksa öne gelişte Play\'e sorulmaz', async () => {
    let o = ortam(VAR, 0); await o.G.ac(); o.bilgi = { updateAvailability: 3, installStatus: 11 }; await o.G.onde(); assert.deepStrictEqual(o.kart, [true]);
    o = ortam({ updateAvailability: 1 }); await o.G.ac(); assert.strictEqual(await o.G.onde(), 'gerek-yok'); assert.strictEqual(o.cagri.length, 1);
  });
  await dene('kurulum hatası (yer yok): düğme gizlenir, uygulama sürer; açılış bitmeden Play\'e sorulmaz', async () => {
    let o = ortam(VAR, 0); await o.G.ac(); o.dinle({ installStatus: 11 }); o.kurHata = true; assert.strictEqual(await o.G.yenidenBaslat(), false); assert.deepStrictEqual(o.kart, [true, false]);
    o = ortam(VAR, 0); let ac; o.hazir = new Promise(r => { ac = r; }); const s = o.G.ac(); await new Promise(r => setTimeout(r, 20)); assert.deepStrictEqual(o.cagri, []); ac(); assert.strictEqual(await s, 'kabul');
  });
  await dene('web ve iOS: dosya yüklenince hiçbir şey yapmaz', async () => {
    for (const C of [undefined, { isNativePlatform: () => false, getPlatform: () => 'web' }, { isNativePlatform: () => true, getPlatform: () => 'ios', Plugins: { AppUpdate: {} } }]) {
      let n = 0; const w = { Capacitor: C, addEventListener() { n++; } }, d = { readyState: 'complete', addEventListener() { n++; }, getElementById() { n++; return null; } };
      vm.runInNewContext(oku('js/guncelleme.js'), { window: w, document: d, Promise, setTimeout, clearTimeout }); assert.strictEqual(n, 0);
    }
  });
  await dene('bağlantılar: eski kart ve betik yok, surum.json duruyor ve yayınlanıyor; yeni betik önbellekte; eklenti sürümü sabit ve android projesinde', () => {
    const idx = oku('index.html'), sw = oku('sw.js'), css = oku('style.css');
    assert.ok(!/surumKart|surumUyari|surumGuncelle/.test(idx + sw + css) && !fs.existsSync(path.join(KOK, 'js/surumUyari.js')));
    assert.ok(/id="guncellemeKart"[^>]* hidden/.test(idx) && idx.indexOf('js/reklam.js') < idx.indexOf('js/guncelleme.js') && sw.indexOf("'js/guncelleme.js'") > 0);
    assert.ok(Number.isInteger(JSON.parse(oku('surum.json')).versionCode) && /cp surum\.json _site\//.test(oku('.github/workflows/pages.yml')));
    const p = JSON.parse(oku('package.json')).dependencies; assert.strictEqual(p['@capawesome/capacitor-app-update'], '9.0.0'); assert.ok(/^9\./.test(p['@capacitor/core']));
    assert.ok(/:capawesome-capacitor-app-update/.test(oku('android/capacitor.settings.gradle')) && /project\(':capawesome-capacitor-app-update'\)/.test(oku('android/app/capacitor.build.gradle')));
    assert.ok(/YAYINLANDIKTAN sonra/.test(oku('docs/ANDROID-DERLEME.md')) && /esnek güncelleme/i.test(oku('docs/ANDROID-DERLEME.md')));
  });
  // gerçek sayfa: uygulama ortamı taklidi (AdMob rıza bilgisi "reklam istenemez" döner: rıza akışı biter, reklam yüklenmez)
  const T = await require('./tarayici.js').ac({ port: 9493, oncesi: `window.__c = []; window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: { AdMob: {
    requestConsentInfo: async () => ({ status: 'NOT_REQUIRED', canRequestAds: false }), addListener: async () => ({ remove() {} }) }, AppUpdate: {
    getAppUpdateInfo: async () => { __c.push('bilgi'); return { updateAvailability: 2, flexibleUpdateAllowed: true, installStatus: 0 }; },
    startFlexibleUpdate: async () => { __c.push('pencere'); return { code: +(localStorage.getItem('testKod') || 0) }; },
    completeFlexibleUpdate: async () => { __c.push('kur'); }, addListener: async (ad, f) => { window.__durum = f; } } } };` });
  if (!T) console.log('  ATLANDI: gerçek sayfa (Chrome yok)');
  else try {
    const gorunur = () => T.js('(function(){ var k = document.getElementById("guncellemeKart"), r = k.getBoundingClientRect(), b = document.getElementById("guncellemeBaslat").getBoundingClientRect(), o = document.getElementById("gamesScroll").getBoundingClientRect(); return !k.hidden && r.height > 0 ? { ust: r.top, alt: r.bottom, sol: r.left, sag: r.right, dugme: b.height, oyna: o.top } : null; })()');
    await dene('gerçek sayfa: pencere bir kez açılır; oyun sürerken inen güncelleme ana ekranda 44 px düğmeyle görünür ve kurar; hata yok', async () => {
      await T.git(); await T.bekle('__c.indexOf("pencere") >= 0', 12000); assert.strictEqual(await gorunur(), null);
      const oyna = await T.js('document.getElementById("gamesScroll").getBoundingClientRect().top');
      await T.js('document.getElementById("cardKacis").click(), 1'); await T.bekle('AppEkran.aktif() === "kacisMode"', 8000); await T.js('__durum({ installStatus: 11 }), 1'); await T.uyu(300);
      assert.strictEqual(await gorunur() !== null && await T.js('AppEkran.aktif()') === 'home', false, 'oyun bölünmez');
      await T.js('history.back(), 1'); await T.bekle('AppEkran.aktif() === "home"', 4000); await T.uyu(500);
      const g = await gorunur(); assert.ok(g && g.dugme >= 44 && g.alt <= g.oyna && g.sol >= 0 && g.sag <= 390, JSON.stringify(g)); assert.strictEqual(g.oyna, oyna, 'yerleşim kaymaz');
      const ri = process.argv.indexOf('--resim'); if (ri > 0) fs.writeFileSync(process.argv[ri + 1], Buffer.from((await T.gonder('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
      await T.boyut(320, 568); await T.uyu(200); const k = await gorunur(); assert.ok(k.alt <= k.oyna && k.ust >= 60, 'küçük ekranda kartları ve altın sayacını örtmez: ' + JSON.stringify(k));
      await T.js('document.getElementById("guncellemeBaslat").click(), 1'); await T.uyu(100); assert.deepStrictEqual(await T.js('__c'), ['bilgi', 'pencere', 'kur']); assert.deepStrictEqual(T.hatalar, []);
    });
    await dene('gerçek sayfa: aynı oturumda yenilemede yeniden sorulmaz', async () => {
      await T.yenile(); await T.bekle('__c.indexOf("bilgi") >= 0', 12000); await T.uyu(300); assert.deepStrictEqual(await T.js('__c'), ['bilgi']);
    });
  } finally { await T.kapat(); }
  console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
})();
