// kaliteTest.js — otomatik kalite secimi (js/kalite.js) headless Chrome denemeleri (docs/PERFORMANS.md bolum 2).
// Calistirma: node tools/kaliteTest.js   (Chrome yoksa ATLANDI, basarisiz sayilmaz; ~4-5 dk). Saf karar fonksiyonlari ve sahte
// pencereli akis denemeleri tools/perfTest.js icinde (Chrome gerekmez).
//
// Gercek index.html + js/ kendi yerel http sunucusunda (127.0.0.1: yerel adres, ?kaliteOlc=1 otomasyon altinda olcumu acar).
// CPU kisma: CDP Emulation.setCPUThrottlingRate. Varsayilan --disable-gpu (yazilim canvas: Suzul'un cizimi ana is parcaciginda,
// is suresi buyuk); GPU yolu ayri bir Chrome ile. Zamanlamaya duyarli degil: sabit uyku yerine kosul beklenir, esikler genis paylidir
// (her senaryonun olculen is suresi ortancasi ile esik arasinda en az ~1,4 kat). Sonuclar tablo olarak yazilir.
//   1) Acilis mikro olcumu 1x / 4x / 6x: 1x yuksek; kismali skor 1x'ten buyuk (6x en az 2 kati); seviye skor + ipucuyla tutarli.
//   2) Suzul yazilim canvas 4x / 6x: yuksek -> orta -> dusuk, yalniz asagi, adimlar arasi bekleme; dusukte izleme durur.
//   3) GPU yolu Suzul 4x / 6x ve DOM oyunlari (Tempo, 2048) 1x / 6x: 25 sn oyunda dusmez.
//   4) 30 Hz'e kilitli rAF (pil tasarrufu benzetimi) + hafif is, 1x / 4x: dusmez (aralik ~33 ms, is kucuk).
//   5) 60 Hz'den 30 Hz'e inen kareler, is kucuk (GPU / raster darbogazi benzetimi): bir seviye duser.
//   6) Oneri: elle Yuksek + yavas Suzul: oyun sirasinda cikmaz, ana ekrana donunce cikar; acikken oyun kartina basinca cevapsiz gizlenir,
//      Suzul tuvalinin gercek dokunusu calisir, ana ekranda yeniden cikar; Hayir kalici (yeniden yuklemede izleme yok).
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));

let gecti = 0, atlandi = 0;
async function deneA(ad, fn) {
  try { await fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.stack || e)); process.exitCode = 1; }
}
function chromeBul() {
  return [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    .filter(Boolean).find(a => fs.existsSync(a)) || null;
}
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
              '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
function sunucu() {
  return http.createServer((istek, yanit) => {
    let yol = decodeURIComponent(istek.url.split('?')[0]); if (yol === '/') yol = '/index.html';
    const dosya = path.join(KOK, path.normalize(yol).replace(/^([\\/])+/, ''));
    if (yol === '/sw.js' || !dosya.startsWith(KOK) || !fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) { yanit.writeHead(404); yanit.end(); return; }
    yanit.writeHead(200, { 'Content-Type': TUR[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    yanit.end(fs.readFileSync(dosya));
  });
}
async function tarayici(chrome, gpu) {
  const srv = sunucu(); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const koken = 'http://127.0.0.1:' + srv.address().port, port = 10100 + Math.floor(Math.random() * 600);
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'kalite-test-'));
  const c = cp.spawn(chrome, ['--headless=new', gpu ? '' : '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(dizin, 'profil'),
    '--force-color-profile=srgb', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=390,844', 'about:blank'].filter(Boolean), { stdio: 'ignore' });
  let sek = null;
  for (let i = 0; i < 80 && !sek; i++) {
    try { const l = await (await fetch('http://127.0.0.1:' + port + '/json')).json(); sek = l.find(t => t.type === 'page') || null; } catch (e) { /* acilmadi */ }
    if (!sek) await sleep(250);
  }
  if (!sek) throw new Error('Chrome baglanmadi');
  const ws = new WebSocket(sek.webSocketDebuggerUrl);
  await new Promise((r, h) => { ws.onopen = r; ws.onerror = h; });
  let n = 0; const bek = {}, hatalar = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (bek[d.id]) { bek[d.id](d); delete bek[d.id]; }
    if (d.method === 'Runtime.exceptionThrown') hatalar.push('istisna: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 300));
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') hatalar.push('console.error: ' + JSON.stringify(d.params.args).slice(0, 300));
  };
  const gonder = (method, params) => new Promise((r, h) => {
    bek[++n] = d => d.error ? h(new Error(method + ': ' + JSON.stringify(d.error))) : r(d.result);
    ws.send(JSON.stringify({ id: n, method, params: params || {} }));
  });
  const deger = async ifade => {
    const r = await gonder('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(ifade.slice(0, 80) + ' -> ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
    return r.result.value;
  };
  const bekle = async (ifade, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await deger('!!(' + ifade + ')')) return true; await sleep(100); } throw new Error('beklenen olmadi: ' + ifade); };
  await gonder('Runtime.enable'); await gonder('Page.enable');
  await gonder('Page.addScriptToEvaluateOnNewDocument', { source: ENJEKTE });
  await gonder('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true });
  await gonder('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  const kapat = async () => { try { ws.close(); } catch (e) { /* kapali */ } try { c.kill(); } catch (e) { /* kapali */ } srv.close(); await sleep(300);
    try { fs.rmSync(dizin, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* gecici */ } };
  return { koken, gonder, deger, bekle, hatalar, kapat };
}

// Sayfa betiklerinden once: ?kayit= ile ait_kalite tohumu (mikro olcumu atlamak icin m dolu), ?rafKilit=1 rAF'i yari hiza (30 Hz) indirir,
// ?rafKilit=2 window.__kilit true olunca indirir; Math.random sabit tohumlu; Suzul cekirdegi sabit tohumla (window.__durum).
const ENJEKTE = `(function(){
  var a = location.search, m = /[?&]kayit=([^&]*)/.exec(a); if (m) localStorage.setItem('ait_kalite', decodeURIComponent(m[1]));
  var k = /[?&]rafKilit=(\\d)/.exec(a);
  if (k) { var yerel = window.requestAnimationFrame.bind(window), mod = Number(k[1]);
    window.requestAnimationFrame = function (f) { return yerel(function (t1) { if (mod === 1 || (mod === 2 && window.__kilit)) yerel(f); else f(t1); }); }; }
  var s = 12345; Math.random = function(){ s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  var ab; Object.defineProperty(window, 'AtesBocegi', { configurable: true, get: function(){ return ab; }, set: function(v){
    ab = v; var o = v.oyunOlustur; v.oyunOlustur = function(){ window.__durum = o(12345); return window.__durum; }; } });
})();`;
// Suzul botu: isik / zemin korumasi, bas-birak ile y 45-55 (gercek pointer olaylari tuvale)
const SUZUL_BOT = `(function(){ var t = document.getElementById('abTuval'), basili = false;
  var bas = function(b){ if (b === basili) return; basili = b; t.dispatchEvent(new PointerEvent(b ? 'pointerdown' : 'pointerup', { bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'touch' })); };
  bas(true); bas(false); window.__botAcik = true;
  requestAnimationFrame(function f(){ if (!window.__botAcik) { bas(false); return; }
    var d = window.__durum; if (d && !d.bitti) { d.isik = 1; d.zeminKoruma = 1; d.dokunulmaz = 1; if (d.y > 55) bas(true); else if (d.y < 45) bas(false); }
    requestAnimationFrame(f); }); return 1; })()`;
const OTO_YUKSEK = '{"v":1,"secim":"oto","oto":"yuksek","m":1}';
const DURUM = '(function(){ var i = Kalite._iz(); return { s: Kalite.seviye(), secim: Kalite.secim(), son: i.son, acik: i.acik, taban: i.taban, oneriB: i.oneriBekliyor, oneriA: i.oneriAcik }; })()';

// Sahne: temiz depo, kayit tohumu, oyun acilir (kismasiz), sonra kisma; `sure` ms oyun (girdi her 0,7 sn), seviye gecmisi + pencere ozetleri.
async function sahne(b, o) {
  const { gonder, deger, bekle } = b;
  await gonder('Emulation.setCPUThrottlingRate', { rate: 1 });
  await gonder('Storage.clearDataForOrigin', { origin: b.koken, storageTypes: 'all' });
  await gonder('Page.navigate', { url: b.koken + '/index.html?kaliteOlc=1&kayit=' + encodeURIComponent(o.kayit || OTO_YUKSEK) + (o.kilit ? '&rafKilit=' + o.kilit : '') });
  await bekle('document.readyState === "complete" && window.Kalite && window.AppEkran && !!document.getElementById("cardAtes")', 20000);
  await sleep(1300);                                                    // acilis taban ornegi (0,8 sn) biter
  if (o.oyun === 'suzul') {
    await deger('document.getElementById("cardAtes").click(), 1');
    await bekle('!!window.AtesBocegiOyun && !!window.__durum && AppEkran.aktif() === "ates"', 15000); await sleep(900);
    await deger('AtesBocegiOyun.start(), 1'); await sleep(300);
    await deger(SUZUL_BOT);
  } else if (o.oyun === '2048') {
    await deger('document.getElementById("cardHedef2048").click(), 1'); await bekle('!!window.Game2048 && !!Game2048._test', 15000); await sleep(900);
    await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await sleep(800);
  } else if (o.oyun === 'tempo') {
    await deger('document.getElementById("cardTempo").click(), 1'); await bekle('!!window.TempoKup && AppEkran.aktif() === "tempo"', 15000); await sleep(1200);
  }
  await gonder('Emulation.setCPUThrottlingRate', { rate: o.kisma });
  const t0 = Date.now(), gecmis = [], ozet = [];
  let kilitli = false;
  let z = await deger(DURUM), son = z.s; gecmis.push([0, son]);
  const YON = ['left', 'down', 'right', 'up'];
  for (let i = 0; Date.now() - t0 < o.sure; i++) {
    // girdi (oyuncu oynuyor): belge uzerinde pointerdown; 2048'de bir hamle
    await deger('document.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })), ' + (o.oyun === '2048' ? 'Game2048._test.hamle("' + YON[i % 4] + '"), ' : '') + '1');
    await sleep(700);
    if (o.kilit === 2 && !kilitli && Date.now() - t0 >= (o.kilitOnce || 7000)) { kilitli = true; await deger('window.__kilit = true, 1'); }   // oyun surerken 60 -> 30 Hz
    z = await deger(DURUM);
    if (z.son && (!ozet.length || ozet[ozet.length - 1] !== z.son)) ozet.push(z.son);
    if (z.s !== son) { gecmis.push([Math.round((Date.now() - t0) / 100) / 10, z.s]); son = z.s; }
    if (o.dur && o.dur(z)) break;
  }
  await deger('window.__botAcik = false, 1');
  await gonder('Emulation.setCPUThrottlingRate', { rate: 1 });
  const ort = a => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  return { gecmis, son: z, n: ozet.length, is: ort(ozet.map(x => x.is)), aralik: ort(ozet.map(x => x.aralik)), uzun: ort(ozet.map(x => x.uzunPay)), taban: z.taban };
}
const TABLO = [];
function satir(ad, k, r) {
  const s = ad.padEnd(30) + (k + 'x').padStart(4) + '  is~' + r.is.toFixed(1).padStart(6) + '  aralik~' + r.aralik.toFixed(1).padStart(6) + '  uzun~' +
    r.uzun.toFixed(2) + '  taban ' + (r.taban || 0).toFixed(1).padStart(5) + '  seviye ' + r.gecmis.map(g => g[1] + '@' + g[0] + 's').join(' > ');
  TABLO.push(s); console.log('       ' + s);
}
const SIRA = { yuksek: 0, orta: 1, dusuk: 2 };
function monoton(g) { for (let i = 1; i < g.length; i++) assert.ok(SIRA[g[i][1]] === SIRA[g[i - 1][1]] + 1, 'seviye yalniz bir adim asagi inmeli: ' + JSON.stringify(g)); }

(async () => {
  console.log('otomatik kalite (headless, js/kalite.js)');
  const chrome = chromeBul();
  if (!chrome) { console.log('  ATLANDI headless kalite denemeleri (Chrome yok: CHROME_YOL ile chrome.exe yolunu verin)'); atlandi++; console.log('0 test gecti, 1 atlandi'); return; }
  let b = await tarayici(chrome, false), IZ, MIKRO;
  try {
    await b.gonder('Page.navigate', { url: b.koken + '/index.html' });
    await b.bekle('document.readyState === "complete" && window.Kalite', 20000);
    IZ = await b.deger('Kalite._IZ'); MIKRO = await b.deger('Kalite._MIKRO');

    await deneA('acilis mikro olcumu (?kaliteOlc=1, kayit yok): 1x yuksek; 6x skor 1x\'in en az 2 kati, 4x ortalamasi 1x\'ten buyuk; seviye skor + ipucuyla tutarli', async () => {
      const sonuc = {};
      for (const k of [1, 4, 6]) {
        sonuc[k] = [];
        for (let tk = 0; tk < 2; tk++) {
          await b.gonder('Emulation.setCPUThrottlingRate', { rate: 1 });
          await b.gonder('Storage.clearDataForOrigin', { origin: b.koken, storageTypes: 'all' });
          await b.gonder('Emulation.setCPUThrottlingRate', { rate: k });
          await b.gonder('Page.navigate', { url: b.koken + '/index.html?kaliteOlc=1' });
          await b.bekle('document.readyState === "complete" && window.Kalite && Kalite._iz().m !== null', 30000);
          const r = await b.deger('(function(){ var n = navigator, m = Kalite._iz().m; return { m: m, s: Kalite.seviye(), bek: Kalite._birles("yuksek", m, Number(n.hardwareConcurrency), Number(n.deviceMemory)), kayit: JSON.parse(localStorage.getItem("ait_kalite")) }; })()');
          sonuc[k].push(r);
          assert.strictEqual(r.s, r.bek, k + 'x: seviye skorla tutarsiz ' + JSON.stringify(r));
          assert.strictEqual(r.kayit.m, r.m, 'm kayda yazilmadi'); assert.strictEqual(r.kayit.oto, r.s);
        }
      }
      await b.gonder('Emulation.setCPUThrottlingRate', { rate: 1 });
      const s = 'mikro skor (ms): ' + [1, 4, 6].map(k => k + 'x ' + sonuc[k].map(r => r.m + ' ' + r.s).join(', ')).join(' | ') +
        '  (esik orta > ' + MIKRO.orta + ', uc + zayif ipucu > ' + MIKRO.zayifDusuk + ', dusuk > ' + MIKRO.dusuk + ')';
      TABLO.push(s); console.log('       ' + s);
      sonuc[1].forEach(r => { assert.strictEqual(r.s, 'yuksek', '1x yuksek degil'); assert.ok(r.m * 1.5 < MIKRO.orta, '1x skor esige yakin: ' + r.m); });
      // kisma kisa gorevlerde dogrusal degil ve oynak: 6x her kosuda 1x'in en az 2 kati, 4x ortalamasi 1x'in en buyugunden buyuk
      const enCok1 = Math.max(...sonuc[1].map(r => r.m));
      sonuc[6].forEach(r => assert.ok(r.m > 2 * enCok1, '6x skor 1x\'in 2 katindan az: ' + r.m));
      assert.ok(sonuc[4].reduce((a, r) => a + r.m, 0) / sonuc[4].length > enCok1, '4x skor 1x\'ten buyuk degil');
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('Suzul yazilim canvas 4x / 6x: yuksek -> orta -> dusuk (yalniz asagi, adim arasi >= bekleme + pencere); dusukte izleme durur; yukselme yok', async () => {
      for (const k of [4, 6]) {
        const r = await sahne(b, { oyun: 'suzul', kisma: k, sure: 45000, dur: z => z.s === 'dusuk' && !z.acik });
        satir('suzul yazilim canvas', k, r);
        assert.strictEqual(r.son.s, 'dusuk', k + 'x dusuge inmedi'); monoton(r.gecmis);
        assert.strictEqual(r.son.acik, false, 'dusukte izleme durmadi');
        assert.ok(r.gecmis[2][0] - r.gecmis[1][0] >= (IZ.bekle + IZ.pencere) / 1000 - 0.8, 'iki dusus arasi bekleme yok: ' + JSON.stringify(r.gecmis));
        assert.ok(r.is > IZ.isEsik * 1.4, 'is suresi esige yakin (pay az): ' + r.is);
        assert.strictEqual(JSON.parse(await b.deger('localStorage.getItem("ait_kalite")')).oto, 'dusuk');
      }
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('DOM oyunlari (Tempo, 2048) 1x / 6x ve 30 Hz kilitli rAF + hafif is (1x / 4x): 25 sn oyunda dusmez', async () => {
      const liste = [['tempo', 1, 0], ['tempo', 6, 0], ['2048', 1, 0], ['2048', 6, 0], ['tempo', 1, 1], ['2048', 4, 1]];
      for (const [oyun, k, kilit] of liste) {
        const r = await sahne(b, { oyun, kisma: k, kilit, sure: 25000 });
        satir(oyun + (kilit ? ' (30 Hz kilitli)' : ''), k, r);
        assert.deepStrictEqual(r.gecmis, [[0, 'yuksek']], oyun + ' ' + k + 'x dustu');
        assert.ok(r.n >= 10, 'degerlendirme yok (izleme calismadi): ' + r.n);
        assert.ok(r.is * 1.4 < IZ.isEsik, 'is suresi esige yakin: ' + r.is);
        if (kilit) { assert.ok(Math.abs(r.aralik - 1000 / 30) < 4, '30 Hz degil: ' + r.aralik); assert.ok(!(r.taban > 0 && r.taban <= IZ.tabanEnCok), '30 Hz taban 60 Hz sayildi'); }
      }
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('60 Hz gosterdikten sonra 30 Hz\'e inen kareler, is kucuk (GPU / raster darbogazi benzetimi): bir seviye duser', async () => {
      const r = await sahne(b, { oyun: 'tempo', kisma: 1, kilit: 2, sure: 35000, dur: z => z.s !== 'yuksek' });
      satir('tempo 60 -> 30 Hz', 1, r);
      assert.strictEqual(r.son.s, 'orta', 'dusmedi'); assert.ok(Math.abs(r.taban - 1000 / 60) < 1.5, 'taban 60 Hz degil: ' + r.taban);
      assert.ok(r.is * 1.4 < IZ.isEsik, 'is kucuk degil: ' + r.is);
    });

    await deneA('oneri: elle Yuksek + yavas Suzul (4x): oyun sirasinda cikmaz, ana ekrana donunce cikar; Hayir kalici (yeniden yuklemede izleme yok)', async () => {
      const r = await sahne(b, { oyun: 'suzul', kisma: 4, sure: 40000, kayit: '{"v":1,"secim":"yuksek","oto":null}', dur: z => z.oneriB || z.oneriA });
      satir('suzul elle yuksek (oneri)', 4, r);
      assert.strictEqual(r.son.oneriB, true, 'oneri beklemiyor'); assert.strictEqual(r.son.s, 'yuksek', 'elle secim degisti');
      assert.strictEqual(await b.deger('document.getElementById("kaliteOneri").classList.contains("gorunur")'), false, 'oyun sirasinda gosterildi');
      await b.deger('document.getElementById("atesBackBtn").click(), 1');
      await b.bekle('AppEkran.aktif() === "home" && document.getElementById("kaliteOneri").classList.contains("gorunur")', 5000);
      assert.strictEqual(await b.deger('document.getElementById("kaliteOneri").getAttribute("aria-hidden")'), 'false');
      // oturumda ilk kez acilan (dosyalari henuz yuklenmemis) oyun: gecis tiklamadan sonra gelir; core.js 'appekran' ile gizlenmeli
      assert.strictEqual(await b.deger('!!window.TempoKup'), false, 'Tempo onceden yuklu (deneme gecersiz)');
      await b.deger('document.getElementById("cardTempo").click(), 1');
      await b.bekle('AppEkran.aktif() === "tempo"', 15000);
      await b.bekle('!document.getElementById("kaliteOneri").classList.contains("gorunur")', 1000);
      assert.strictEqual(await b.deger('Kalite._iz().oneriBekliyor'), true);
      await sleep(600);
      assert.strictEqual(await b.deger('document.getElementById("kaliteOneri").classList.contains("gorunur")'), false, 'oyun ekraninda yeniden gosterildi');
      await b.deger('document.getElementById("tempoBackBtn").click(), 1');
      await b.bekle('AppEkran.aktif() === "home" && document.getElementById("kaliteOneri").classList.contains("gorunur")', 5000);
      // acik oneri + oyun kartina basma: cevapsiz gizlenir; Suzul tuvalinin gercek dokunusu calisir (pencere dokunusu yutmaz)
      await b.deger('document.getElementById("cardAtes").click(), 1');
      await b.bekle('AppEkran.aktif() === "ates" && !document.getElementById("kaliteOneri").classList.contains("gorunur")', 3000);
      assert.strictEqual(await b.deger('Kalite._iz().oneriBekliyor'), true, 'gizlenen oneri beklemeye donmedi');
      assert.strictEqual(JSON.parse(await b.deger('localStorage.getItem("ait_kalite")')).oneri, undefined, 'cevapsiz gizlemede cevap yazildi');
      await sleep(900);
      await b.deger('AtesBocegiOyun.start(), 1'); await sleep(400);
      const nokta = await b.deger('(function(){ var r = document.getElementById("abTuval").getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * 0.8;' +
        ' return { x: x, y: y, ust: document.elementFromPoint(x, y).id, t: window.__durum ? window.__durum.t : -1 }; })()');
      assert.strictEqual(nokta.ust, 'abTuval', 'dokunus noktasinda tuval yok: ' + nokta.ust);
      const tp = [{ x: Math.round(nokta.x), y: Math.round(nokta.y), id: 1, radiusX: 4, radiusY: 4, force: 1 }];
      await b.gonder('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: tp }); await sleep(80);
      await b.gonder('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await b.bekle('window.__durum && window.__durum.t > ' + Math.max(0, nokta.t) + ' + 0.3', 5000);   // kosu basladi ve ilerliyor
      await b.deger('document.getElementById("atesBackBtn").click(), 1');
      await b.bekle('AppEkran.aktif() === "home" && document.getElementById("kaliteOneri").classList.contains("gorunur")', 5000);
      await b.deger('document.querySelector("#kaliteOneri [data-kalite-oneri=hayir]").click(), 1');
      assert.strictEqual(await b.deger('document.getElementById("kaliteOneri").classList.contains("gorunur")'), false);
      const k = JSON.parse(await b.deger('localStorage.getItem("ait_kalite")'));
      assert.strictEqual(k.oneri, 'hayir'); assert.strictEqual(k.secim, 'yuksek');
      await b.gonder('Page.navigate', { url: b.koken + '/index.html?kaliteOlc=1' });   // kayit tohumu olmadan (kalici kayit okunur)
      await b.bekle('document.readyState === "complete" && window.Kalite', 20000);
      assert.strictEqual(await b.deger('Kalite.olc()'), false, 'Hayir sonrasi izleme acildi');
      assert.strictEqual(await b.deger('Kalite.seviye()'), 'yuksek');
      assert.deepStrictEqual(b.hatalar, []);
    });
  } finally { await b.kapat(); }

  b = await tarayici(chrome, true);
  try {
    await deneA('GPU yolu: Suzul 4x / 6x 25 sn kosuda dusmez (cizim ana is parcaciginda degil, is kucuk)', async () => {
      for (const k of [4, 6]) {
        const r = await sahne(b, { oyun: 'suzul', kisma: k, sure: 25000 });
        satir('suzul gpu', k, r);
        assert.deepStrictEqual(r.gecmis, [[0, 'yuksek']], k + 'x dustu');
        assert.ok(r.n >= 10, 'degerlendirme yok: ' + r.n);
        assert.ok(r.is * 1.3 < IZ.isEsik, 'is suresi esige yakin: ' + r.is);
      }
      assert.deepStrictEqual(b.hatalar, []);
    });
  } finally { await b.kapat(); }

  console.log('\nOZET (is / aralik: pencere ortancalarinin ortancasi, ms; uzun: uzun gorev payi; taban: ogrenilen 60 Hz aralik)');
  TABLO.forEach(s => console.log('  ' + s));
  console.log(gecti + ' test gecti' + (atlandi ? ', ' + atlandi + ' atlandi' : '') + (process.exitCode ? ' (HATA var)' : ''));
})().catch(e => { console.log('HATA ' + (e && e.stack || e)); process.exitCode = 1; });
