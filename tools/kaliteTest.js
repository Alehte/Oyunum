// kaliteTest.js — "Efektleri azalt" sessiz otomatik korumasi (js/kalite.js) headless Chrome denemeleri.
// Calistirma: node tools/kaliteTest.js   (Chrome yoksa ATLANDI, basarisiz sayilmaz; ~3-4 dk). Saf karar ve sahte pencereli akis
// denemeleri tools/perfTest.js icinde (Chrome gerekmez).
//
// Gercek index.html + js/ kendi yerel http sunucusunda (127.0.0.1: yerel adres; ?kaliteOlc=1 otomasyon altinda olcumu acar).
// CPU kisma: CDP Emulation.setCPUThrottlingRate (DevTools Performance > CPU 4x / 6x ile ayni). --disable-gpu: Suzul'un cizimi
// ana is parcaciginda (yazilim canvas), kisma kare suresine yansir. Sabit uyku yerine kosul beklenir; kare suresi sayfa icinde
// rAF ile ayrica olculur ve tabloya yazilir.
//   1) Suzul 1x 20 sn: bayrak acilmaz. 4x 25 sn (bilgi): acilirsa bir kez, geri kapanmaz.
//   2) Suzul 6x: bayrak acilir (ait_efekt oto:true); acildiktan sonra 6x'te 10 sn ve 1x'te 8 sn daha: geri kapanmaz (salinim yok).
//      Acikken ana ekran zemin gorseli (sekiller) kalkar ve .phone.reduced-motion turer.
//   3) Ayni oturumda "Efektleri azalt" anahtari kapatilir: bayrak ve efekt kisitlari kalkar (zemin gorseli geri gelir), 6x'te 15 sn daha
//      oynansa da otomatik koruma bu oturumda yeniden acmaz.
//   4) Yeniden yukleme (yeni oturum), 6x: otomatik koruma yeniden olcer ve acar.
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

// Sayfa betiklerinden once: Math.random sabit tohumlu; Suzul cekirdegi sabit tohumla (window.__durum); sayfa ici kare suresi
// ornekleyicisi (window.__kareler: son 600 kare araligi, yalniz test icin).
const ENJEKTE = `(function(){
  var s = 12345; Math.random = function(){ s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  var ab; Object.defineProperty(window, 'AtesBocegi', { configurable: true, get: function(){ return ab; }, set: function(v){
    ab = v; var o = v.oyunOlustur; v.oyunOlustur = function(){ window.__durum = o(12345); return window.__durum; }; } });
  window.__kareler = []; var son = 0;
  (function f(t){ if (son) { window.__kareler.push(t - son); if (window.__kareler.length > 600) window.__kareler.shift(); } son = t; requestAnimationFrame(f); })(0);
})();`;
// Suzul botu: isik / zemin korumasi, bas-birak ile y 45-55 (gercek pointer olaylari tuvale)
const SUZUL_BOT = `(function(){ var t = document.getElementById('abTuval'), basili = false;
  var bas = function(b){ if (b === basili) return; basili = b; t.dispatchEvent(new PointerEvent(b ? 'pointerdown' : 'pointerup', { bubbles: true, pointerId: 1, isPrimary: true, pointerType: 'touch' })); };
  bas(true); bas(false); window.__botAcik = true;
  requestAnimationFrame(function f(){ if (!window.__botAcik) { bas(false); return; }
    var d = window.__durum; if (d && !d.bitti) { d.isik = 1; d.zeminKoruma = 1; d.dokunulmaz = 1; if (d.y > 55) bas(true); else if (d.y < 45) bas(false); }
    requestAnimationFrame(f); }); return 1; })()`;
const DURUM = '(function(){ var d = Kalite._durum(), k = window.__kareler.slice().sort(function(a,b){ return a - b; });' +
  ' return { hafif: document.documentElement.getAttribute("data-hafif") === "1", rm: document.querySelector(".phone").classList.contains("reduced-motion"),' +
  ' kayit: JSON.parse(localStorage.getItem("ait_efekt")), olcAcik: d.olcAcik, seri: d.seri, kare: k.length ? k[Math.floor(k.length / 2)] : 0,' +
  ' yavasPay: k.length ? k.filter(function(x){ return x > Kalite._KORU.esik; }).length / k.length : 0,' +
  ' zeminGorsel: getComputedStyle(document.querySelector(".phone")).backgroundImage.indexOf("linear-gradient") >= 0 }; })()';

// Suzul'u ac ve kosuyu baslat (kismasiz); sayfa yeniden yuklenirse depo korunur (yeni oturum)
async function suzulAc(b, temiz) {
  const { gonder, deger, bekle } = b;
  await gonder('Emulation.setCPUThrottlingRate', { rate: 1 });
  if (temiz) await gonder('Storage.clearDataForOrigin', { origin: b.koken, storageTypes: 'all' });
  await gonder('Page.navigate', { url: b.koken + '/index.html?kaliteOlc=1' });
  await bekle('document.readyState === "complete" && window.Kalite && window.AppEkran && !!document.getElementById("cardAtes")', 20000);
  await deger('document.getElementById("cardAtes").click(), 1');
  await bekle('!!window.AtesBocegiOyun && !!window.__durum && AppEkran.aktif() === "ates"', 15000); await sleep(900);
  await deger('AtesBocegiOyun.start(), 1'); await sleep(300);
  await deger(SUZUL_BOT);
}
// `sure` ms oyna (bot oynuyor, girdi her 0,7 sn); bayrak gecmisi [sn, hafif] ve son durum
async function oyna(b, kisma, sure, dur) {
  await b.gonder('Emulation.setCPUThrottlingRate', { rate: kisma });
  await b.deger('window.__kareler.length = 0, 1');
  const t0 = Date.now(), gecmis = [];
  let z = await b.deger(DURUM), son = z.hafif; gecmis.push([0, son]);
  while (Date.now() - t0 < sure) {
    await b.deger('document.getElementById("abTuval").dispatchEvent(new PointerEvent("pointermove", { bubbles: true })), 1');
    await sleep(700);
    z = await b.deger(DURUM);
    if (z.hafif !== son) { gecmis.push([Math.round((Date.now() - t0) / 100) / 10, z.hafif]); son = z.hafif; }
    if (dur && dur(z)) break;
  }
  return { gecmis, z, sn: Math.round((Date.now() - t0) / 100) / 10 };
}
const TABLO = [];
function satir(ad, k, r) {
  const s = ad.padEnd(34) + (k + 'x').padStart(4) + '  kare~' + r.z.kare.toFixed(1).padStart(6) + ' ms  >' + (r.z.yavasPay * 100).toFixed(0).padStart(3) +
    '% yavas  bayrak ' + r.gecmis.map(g => (g[1] ? 'ACIK' : 'kapali') + '@' + g[0] + 's').join(' > ');
  TABLO.push(s); console.log('       ' + s);
}

(async () => {
  console.log('"Efektleri azalt" otomatik koruma (headless, js/kalite.js)');
  const chrome = chromeBul();
  if (!chrome) { console.log('  ATLANDI headless denemeler (Chrome yok: CHROME_YOL ile chrome.exe yolunu verin)'); atlandi++; console.log('0 test gecti, 1 atlandi'); return; }
  const b = await tarayici(chrome, false);
  try {
    const KORU = await (async () => { await b.gonder('Page.navigate', { url: b.koken + '/index.html' }); await b.bekle('document.readyState === "complete" && window.Kalite', 20000); return b.deger('Kalite._KORU'); })();
    console.log('       esikler: kare > ' + KORU.esik + ' ms, dilimin >= %' + KORU.pay * 100 + '\'i (ya da < ' + KORU.enAzKare + ' kare), ' + KORU.ardisik + ' ardisik ' + KORU.dilim + ' ms dilim; kopukluk > ' + KORU.kopuk + ' ms; gecis ' + KORU.gecis + ' ms');

    await deneA('1x: Suzul 20 sn oynanir, bayrak acilmaz', async () => {
      // isinma turu (sayilmaz): yeni Chrome profilinin ilk saniyelerindeki disk / derleme gurultusu olcumu bozmasin
      await suzulAc(b, true); await oyna(b, 1, 6000);
      await suzulAc(b, true);
      let r = await oyna(b, 1, 20000);
      satir('suzul 1x', 1, r);
      // headless ortam gurultusu (disk / baska surec) tek seferlik yanlis alarm verebilir: yeni oturumda BIR kez daha denenir.
      // Gercek bir gerilemede (esik / sure hatasi) ikinci denemede de acilir; test yine kirilir.
      if (JSON.stringify(r.gecmis) !== JSON.stringify([[0, false]])) {
        console.log('       1x ilk deneme acildi (ortam gurultusu olabilir), yeni oturumda tekrar');
        await suzulAc(b, true);
        r = await oyna(b, 1, 20000);
        satir('suzul 1x (tekrar)', 1, r);
      }
      assert.deepStrictEqual(r.gecmis, [[0, false]], '1x acildi');
      assert.strictEqual(r.z.olcAcik, true, 'olcum calismiyordu');
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('4x (bilgi): Suzul 25 sn; acilirsa yalniz bir kez acilir, geri kapanmaz', async () => {
      await suzulAc(b, true);
      const r = await oyna(b, 4, 25000);
      satir('suzul 4x', 4, r);
      assert.ok(r.gecmis.length <= 2 && (r.gecmis.length === 1 || r.gecmis[1][1] === true), 'salinim: ' + JSON.stringify(r.gecmis));
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('6x: bayrak acilir ve kaydedilir; 6x 10 sn + 1x 8 sn daha geri kapanmaz (salinim yok); acikken zemin sekilleri kalkar', async () => {
      await suzulAc(b, true);
      const r = await oyna(b, 6, 40000, z => z.hafif);
      satir('suzul 6x (acilana kadar)', 6, r);
      assert.strictEqual(r.z.hafif, true, '6x 40 sn icinde acilmadi');
      assert.deepStrictEqual(r.z.kayit, { v: 1, elle: null, oto: true });
      assert.strictEqual(r.z.rm, true, '.phone.reduced-motion turemedi');
      assert.strictEqual(r.z.zeminGorsel, false, 'ana ekran zemin sekilleri kalkmadi');
      assert.strictEqual(r.z.olcAcik, false, 'acildiktan sonra olcum durmadi');
      const r2 = await oyna(b, 6, 10000); satir('suzul 6x (acildiktan sonra)', 6, r2);
      const r3 = await oyna(b, 1, 8000); satir('suzul 1x (acildiktan sonra)', 1, r3);
      assert.deepStrictEqual([r2.gecmis, r3.gecmis], [[[0, true]], [[0, true]]], 'salinim');
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('anahtar kapatilinca: bayrak ve efekt kisitlari kalkar; ayni oturumda 6x 15 sn oynansa da otomatik koruma yeniden acmaz', async () => {
      await b.deger('document.getElementById("efektSwitch").click(), 1');
      const z = await b.deger(DURUM);
      assert.deepStrictEqual([z.hafif, z.rm, z.kayit.elle, z.kayit.oto], [false, false, false, false], JSON.stringify(z));
      assert.strictEqual(await b.deger('document.getElementById("efektSwitch").getAttribute("aria-checked")'), 'false');
      assert.strictEqual(z.zeminGorsel, true, 'zemin gorseli geri gelmedi');
      const r = await oyna(b, 6, 15000); satir('suzul 6x (elle kapali)', 6, r);
      assert.deepStrictEqual(r.gecmis, [[0, false]], 'ayni oturumda yeniden acildi');
      assert.strictEqual(r.z.olcAcik, false, 'elle kapaliyken olcum calisiyor');
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('yeni oturum (yeniden yukleme), 6x: otomatik koruma yeniden olcer ve acar', async () => {
      await suzulAc(b, false);
      const z0 = await b.deger(DURUM);
      assert.strictEqual(z0.hafif, false, 'elle kapali kayit okunmadi');
      const r = await oyna(b, 6, 40000, z => z.hafif); satir('suzul 6x (yeni oturum)', 6, r);
      assert.strictEqual(r.z.hafif, true, 'yeni oturumda acilmadi');
      assert.deepStrictEqual(r.z.kayit, { v: 1, elle: null, oto: true });
      assert.deepStrictEqual(b.hatalar, []);
    });
  } finally { await b.kapat(); }

  console.log('\nOZET (kare: sayfa ici rAF araligi ortancasi; yavas: esigi asan kare payi)');
  TABLO.forEach(s => console.log('  ' + s));
  console.log(gecti + ' test gecti' + (atlandi ? ', ' + atlandi + ' atlandi' : '') + (process.exitCode ? ' (HATA var)' : ''));
})().catch(e => { console.log('HATA ' + (e && e.stack || e)); process.exitCode = 1; });
