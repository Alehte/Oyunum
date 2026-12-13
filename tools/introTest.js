// introTest.js — acilis animasyonu (js/intro.js) denemeleri.
//   node tools/introTest.js
//
// Statik: markup / sw listesi / tek sabit (STUDYO_ADI) / animasyonlar yalniz transform + opacity / reklam.js UMP bekleme.
// Headless Chrome (CDP, yerel sunucu; yoksa ATLANDI):
//   1) otomasyon altinda (webdriver) intro gosterilmez, perde hemen kalkar
//   2) ?intro=oto: perde gorunur, ~2,5 sn icinde biter, perde DOM'dan kalkar, gercek logo gorunur, 'intro-bitti' gelir,
//      ucus ani logo ana ekrandaki logonun gercek konumuna iner (FLIP hedefi), toplam sure <= 3 sn
//   3) dokunma: perde 600 ms icinde kalkar
//   4) tek seferlik: ayni oturumda yeniden yukleme / yeniden gezinme tekrar gostermez
//   5) "Efektleri azalt" (?kalite=dusuk): yalniz yumusak solma, <= ~0,9 sn, studyo adi gorunmez
//   6) hata (hedef logo yok): intro sessizce biter, ana ekran acilir
//   7) intro betigi hic yuklenmese de CSS guvenligi perdeyi 6 sn'de kaldirir (CSS kurali varligi)
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');

let gecti = 0, atlandi = 0;
async function deneA(ad, fn) {
  try { await fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.stack || e)); process.exitCode = 1; }
}
function dene(ad, fn) { try { fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.stack || e)); process.exitCode = 1; } }

// ---------------- statik ----------------
const INTRO = oku('js/intro.js'), HTML = oku('index.html'), CSS = oku('style.css'), SW = oku('sw.js'), REKLAM = oku('js/reklam.js');
console.log('intro (statik)');
dene('markup: perde index.html\'de, intro.js perdeden hemen sonra yuklenir ve sw.js onbellek listesinde', () => {
  assert.ok(/<div class="intro" id="intro"/.test(HTML), 'perde yok');
  assert.ok(HTML.indexOf('<script src="js/intro.js"></script>') > HTML.indexOf('id="intro"'), 'intro.js perdeden once');
  assert.ok(HTML.indexOf('js/intro.js') < HTML.indexOf('js/core.js'), 'intro.js core.js\'ten once olmali');
  assert.ok(/'js\/intro\.js'/.test(SW), 'sw.js listesinde yok');
});
dene('studyo adi TEK sabit (STUDYO_ADI); markupta sabit metin yok', () => {
  assert.strictEqual((INTRO.match(/Lehte Studios/g) || []).length, 1, 'ad birden fazla yerde');
  assert.ok(/var STUDYO_ADI = 'Lehte Studios';/.test(INTRO));
  assert.ok(HTML.indexOf('Lehte') < 0, 'index.html icinde sabit ad');
});
dene('animasyon anahtar kareleri yalniz transform / opacity (yerlesim ozelligi yok)', () => {
  const kf = INTRO.match(/\[\{[^\]]*\}\]/g) || [];
  assert.ok(kf.length >= 6, 'anahtar kare bulunamadi: ' + kf.length);
  kf.forEach(k => assert.ok(!/(^|[{,\s])(top|left|right|bottom|width|height|margin|padding|inset|font-size|border|filter|box-shadow)\s*:/.test(k), 'yerlesim / agir ozellik: ' + k));
});
dene('CSS guvenligi: perde 6 sn sonra kendiliginden kalkar; gercek logo da gorunur olur; hafif modda sahne yok', () => {
  assert.ok(/\.intro\{[^}]*animation:introGuvenlik[^}]*6s forwards/.test(CSS), 'perde guvenligi');
  assert.ok(/@keyframes introGuvenlik\{to\{opacity:0; visibility:hidden;\}\}/.test(CSS));
  assert.ok(/\.intro-aktif #screen-home \.icon-main\{opacity:0; animation:introLogoGuvenlik[^}]*6s forwards/.test(CSS));
  assert.ok(/html\[data-hafif="1"\] \.intro-sahne\{display:none;\}/.test(CSS));
});
dene('intro betigi: hata yutulur (try/catch), idempotent bitir, dokunma / tus atlar, yalniz soguk acilis, otomasyonda yok', () => {
  assert.ok(/function bitir\(\)/.test(INTRO) && /if \(durum\.bitti\) return;/.test(INTRO));
  assert.ok(/pointerdown/.test(INTRO) && /Escape/.test(INTRO));
  assert.ok(/ait_intro/.test(INTRO) && /type !== 'navigate'/.test(INTRO) && /\.webdriver/.test(INTRO) && /HeadlessChrome/.test(INTRO));
  assert.ok(/getBoundingClientRect/.test(INTRO) && !/\d+px/.test(INTRO.replace(/'[^']*px[^']*'/g, '').replace(/\/\/[^\n]*/g, '')), 'sabit piksel');
});
dene('UMP: riza formunun GOSTERILMESI intro bitene kadar bekler (baslatma beklemez); zaman asimi var', () => {
  assert.ok(/introBekle\(\)\.then\(function \(\) \{ return cagir\('showConsentForm'\); \}\)/.test(REKLAM));
  assert.ok(/'intro-bitti'/.test(REKLAM) && /setTimeout\(bit, 4500\)/.test(REKLAM));
  const i = REKLAM.indexOf("cagir('requestConsentInfo', AYAR.rizaAyari())");
  assert.ok(i > 0 && REKLAM.slice(i - 60, i).indexOf('introBekle') < 0, 'requestConsentInfo intro beklememeli');
});

// ---------------- tarayici ----------------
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
function chromeBul() {
  return [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    .filter(Boolean).find(a => fs.existsSync(a)) || null;
}
async function tarayici(chrome) {
  const srv = sunucu(); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const koken = 'http://127.0.0.1:' + srv.address().port, port = 11100 + Math.floor(Math.random() * 600);
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'intro-test-'));
  const c = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(dizin, 'profil'),
    '--force-color-profile=srgb', '--no-first-run', '--no-default-browser-check', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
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
  await gonder('Runtime.enable'); await gonder('Page.enable');
  await gonder('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  // sayfa betiklerinden once: intro olaylari ve zamanlari kaydedilir (yalniz test icin)
  await gonder('Page.addScriptToEvaluateOnNewDocument', { source:
    'window.__t0 = performance.now(); window.__bitis = 0; window.addEventListener("intro-bitti", function(){ window.__bitis = performance.now() - window.__t0; });' +
    'document.addEventListener("DOMContentLoaded", function(){ var k = document.getElementById("intro"); window.__perdeVardi = !!k; });' });
  const git = async (yol) => { await gonder('Page.navigate', { url: koken + yol }); await sleep(150); };
  const kapat = async () => { try { ws.close(); } catch (e) { /* kapali */ } try { c.kill(); } catch (e) { /* kapali */ } srv.close(); await sleep(300);
    try { fs.rmSync(dizin, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* gecici */ } };
  const bekle = async (ifade, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await deger('!!(' + ifade + ')')) return Date.now() - t0; await sleep(50); } throw new Error('beklenen olmadi: ' + ifade); };
  return { koken, gonder, deger, git, bekle, hatalar, kapat };
}

const PERDE_YOK = '!document.getElementById("intro")';
const LOGO_GORUNUR = 'getComputedStyle(document.querySelector("#screen-home .icon-main")).opacity === "1"';

(async () => {
  const chrome = chromeBul();
  console.log('intro (headless Chrome)');
  if (!chrome) { console.log('  ATLANDI (Chrome yok: CHROME_YOL)'); atlandi++; return; }
  const b = await tarayici(chrome);
  try {
    await deneA('1) otomasyon altinda (webdriver) intro gosterilmez: perde yok, gercek logo gorunur, UMP beklemez', async () => {
      await b.git('/');
      await b.bekle('window.AppEkran', 8000);
      assert.strictEqual(await b.deger(PERDE_YOK), true, 'perde kalmadi');
      assert.strictEqual(await b.deger(LOGO_GORUNUR), true);
      assert.notStrictEqual(await b.deger('window.AppIntro && window.AppIntro.bitti === false'), true, 'intro bitmemis gorunuyor');
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('2) ?intro=oto: perde gorunur, <= 3 sn icinde biter, FLIP hedefi gercek logonun konumu, perde kalkar, gercek logo gorunur, olay gelir', async () => {
      await b.deger('sessionStorage.clear()');
      await b.git('/?intro=oto');
      await b.bekle('window.AppIntro', 3000);
      assert.strictEqual(await b.deger('window.AppIntro.bitti'), false, 'intro basladi ama bitti=true');
      assert.strictEqual(await b.deger('!!document.getElementById("intro")'), true, 'perde yok');
      assert.strictEqual(await b.deger('document.documentElement.classList.contains("intro-aktif")'), true);
      assert.strictEqual(await b.deger('getComputedStyle(document.querySelector("#screen-home .icon-main")).opacity'), '0', 'gercek logo intro surerken gizli olmali');
      assert.strictEqual(await b.deger('document.getElementById("introAd").textContent'), 'Lehte Studios');
      // ucus ani: intro logosunun merkezi gercek logonun merkezine yaklasir (son karede hedefe yakin), boyutu hedef boyuta iner
      await b.bekle('document.getAnimations().some(function(a){ var k = a.effect && a.effect.target; return k && k.className === "intro-logo" && a.effect.getKeyframes().some(function(f){ return /translate/.test(f.transform || ""); }); })', 4000);
      const hedef = await b.deger('(function(){ var r = document.querySelector("#screen-home .icon-main").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; })()');
      await b.bekle('window.AppIntro.bitti === true', 4000);
      const sure = await b.deger('window.__bitis');
      assert.ok(sure > 1500 && sure <= 3200, 'toplam sure ' + Math.round(sure) + ' ms (1,5-3,2 sn beklenir)');
      assert.strictEqual(await b.deger(PERDE_YOK), true, 'perde DOM\'dan kalkmadi');
      assert.strictEqual(await b.deger('document.documentElement.classList.contains("intro-aktif")'), false);
      assert.strictEqual(await b.deger(LOGO_GORUNUR), true, 'gercek logo gorunmuyor');
      const son = await b.deger('(function(){ var r = document.querySelector("#screen-home .icon-main").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width }; })()');
      assert.ok(Math.abs(son.x - hedef.x) < 1 && Math.abs(son.y - hedef.y) < 1 && Math.abs(son.w - hedef.w) < 1, 'gercek logo kaydi ' + JSON.stringify([hedef, son]));
      assert.strictEqual(await b.deger('sessionStorage.getItem("ait_intro")'), '1');
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('3) FLIP hedefi: ucusun son anahtar karesi gercek logonun merkez / olcegine esit (sabit piksel degil)', async () => {
      await b.deger('sessionStorage.clear()');
      await b.git('/?intro=oto');
      await b.bekle('document.getAnimations().some(function(a){ var k = a.effect && a.effect.target; return k && k.className === "intro-logo" && a.effect.getKeyframes().some(function(f){ return /translate/.test(f.transform || ""); }); })', 5000);
      const o = await b.deger('(function(){ var a = document.getAnimations().filter(function(a){ var k = a.effect && a.effect.target; return k && k.className === "intro-logo" && a.effect.getKeyframes().some(function(f){ return /translate/.test(f.transform || ""); }); })[0];' +
        ' var kf = a.effect.getKeyframes(), son = /translate\\(([-\\d.e]+)px,\\s*([-\\d.e]+)px\\) scale\\(([-\\d.e]+)\\)/.exec(kf[kf.length - 1].transform);' +
        ' var l = a.effect.target, r = l.getBoundingClientRect(); var h = document.querySelector("#screen-home .icon-main").getBoundingClientRect();' +
        ' a.pause(); a.currentTime = a.effect.getComputedTiming().endTime; var e = l.getBoundingClientRect();' +
        ' return { sx: e.left + e.width / 2, sy: e.top + e.height / 2, sw: e.width, hx: h.left + h.width / 2, hy: h.top + h.height / 2, hw: h.width, dx: +son[1], dy: +son[2], s: +son[3] }; })()');
      assert.ok(Math.abs(o.sx - o.hx) < 1.5 && Math.abs(o.sy - o.hy) < 1.5, 'merkez ' + JSON.stringify(o));
      assert.ok(Math.abs(o.sw - o.hw) < 1.5, 'boyut ' + JSON.stringify(o));
      assert.ok(o.s > 0.5 && o.s < 1, 'olcek kuculme ' + o.s);
      await b.deger('window.AppIntro.atla()'); await b.bekle(PERDE_YOK, 2000);
    });

    await deneA('4) dokunma: perde 600 ms icinde kalkar, olay gelir, gercek logo gorunur', async () => {
      await b.deger('sessionStorage.clear()');
      await b.git('/?intro=oto');
      await b.bekle('window.AppIntro && document.getElementById("intro")', 3000);
      await sleep(400);
      await b.deger('document.getElementById("intro").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))');
      const ms = await b.bekle(PERDE_YOK, 1500);
      assert.ok(ms < 700, 'atlama ' + ms + ' ms');
      assert.strictEqual(await b.deger('window.AppIntro.bitti'), true);
      assert.strictEqual(await b.deger(LOGO_GORUNUR), true);
      assert.deepStrictEqual(b.hatalar, []);
    });

    await deneA('5) tek seferlik: ayni oturumda yeniden yukleme ve yeniden gezinme intro gostermez', async () => {
      await b.deger('sessionStorage.clear()');
      await b.git('/?intro=oto');
      await b.bekle('window.AppIntro && window.AppIntro.bitti === true', 6000);
      await b.gonder('Page.reload'); await sleep(300);
      await b.bekle('window.AppEkran', 8000);
      assert.strictEqual(await b.deger(PERDE_YOK), true, 'yeniden yuklemede perde');
      assert.strictEqual(await b.deger('window.AppIntro && window.AppIntro.bitti === false'), false);
      await b.git('/?intro=oto');
      await b.bekle('window.AppEkran', 8000);
      assert.strictEqual(await b.deger(PERDE_YOK), true, 'yeniden gezinmede perde');
      assert.strictEqual(await b.deger('window.AppIntro && window.AppIntro.bitti === false'), false);
    });

    await deneA('5b) ?intro=1 zorlar: oturum bayragi ve otomasyon engeline ragmen perde DOMda; atlaninca kalkar', async () => {
      await b.git('/?intro=1');
      // Yarisa bagli degil: perde DOM'da bulunana ve intro sürerken (bitti === false) beklenir; ardindan atlatilir
      await b.bekle('!!document.getElementById("intro") && window.AppIntro && window.AppIntro.bitti === false', 6000);
      await b.deger('window.AppIntro.atla()');
      await b.bekle(PERDE_YOK, 2000);
      assert.strictEqual(await b.deger('window.AppIntro.bitti'), true, 'atlandiktan sonra bitti olmali');
      assert.strictEqual(await b.deger(PERDE_YOK), true, 'perde DOMdan kalkmadi');
    });

    await deneA('6) "Efektleri azalt" (hafif): yalniz ~0,5 sn solma, studyo adi gorunmez, toplam <= 1 sn', async () => {
      await b.deger('sessionStorage.clear()');
      await b.git('/?intro=oto&kalite=dusuk');
      await b.bekle('window.AppIntro', 3000);
      assert.strictEqual(await b.deger('getComputedStyle(document.querySelector(".intro-sahne")).display'), 'none');
      await b.bekle('window.AppIntro.bitti === true', 3000);
      const sure = await b.deger('window.__bitis');
      assert.ok(sure < 1000, 'hafif intro ' + Math.round(sure) + ' ms');
      assert.strictEqual(await b.deger(PERDE_YOK), true);
      assert.strictEqual(await b.deger(LOGO_GORUNUR), true);
    });

    await deneA('7) hata: hedef logo yoksa (FLIP olculemez) intro sessizce biter, ana ekran acik kalir', async () => {
      await b.deger('sessionStorage.clear()');
      await b.gonder('Page.addScriptToEvaluateOnNewDocument', { source: 'document.addEventListener("DOMContentLoaded", function(){ if (/hedefsiz/.test(location.search)) { var i = document.querySelector("#screen-home .icon-main"); if (i) i.className = i.className.replace("icon-main", "x-main"); } });' });
      await b.git('/?intro=oto&hedefsiz=1');
      await b.bekle('window.AppIntro && window.AppIntro.bitti === true', 7000);
      assert.strictEqual(await b.deger(PERDE_YOK), true);
      assert.strictEqual(await b.deger('document.documentElement.classList.contains("intro-aktif")'), false);
      assert.strictEqual(await b.deger('!!window.AppEkran'), true, 'ana ekran / core calismiyor');
    });
  } finally { await b.kapat(); }
})().then(() => {
  console.log(gecti + ' test gecti' + (atlandi ? ', ' + atlandi + ' atlandi' : '') + (process.exitCode ? ' (HATA var)' : ''));
}).catch(e => { console.log('HATA ' + (e && e.stack || e)); process.exitCode = 1; });
