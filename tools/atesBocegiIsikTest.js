// atesBocegiIsikTest.js — ates bocegi imza ogesi (js/atesBocegiIsik.js) ve asama D gecisleri.
//   node tools/atesBocegiIsikTest.js
//
// Statik: tek ortak modul (sw.js / index.html / wwwHazirla), yalniz transform + opacity (box-shadow / filter / blur yok),
//   sonsuz CSS animasyonu yok, bosta rAF kosmaz (dongu kosullari), hafif / reduced-motion / otomasyon kurallari, geçiş dili,
//   sandik acilisi sinematik (hüzme) ve yukleme ekraninda spinner yok.
// Headless Chrome (CDP, yerel sunucu; yoksa ATLANDI; otomasyon altinda ates bocegi ?isik=1 ile acilir):
//   market: ekranda tek ates bocegi, sandiga / basliga konar, konunca rAF durur; ekrandan cikinca solar ve durur;
//   ayarlar paneli: panelin icinde, kapaninca gider; hafif mod: sabit; arka plan sekmesi: durur; ekran gecisi karanliktan isiga.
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
const MOD = oku('js/atesBocegiIsik.js'), HTML = oku('index.html'), CSS = oku('style.css'), SW = oku('sw.js'), CORE = oku('js/core.js'), MARKET = oku('js/marketEkran.js');
const D = CSS.slice(CSS.indexOf('/* @@BLOK:D */'), CSS.indexOf('/* @@BLOK:SON */'));
console.log('ates bocegi isigi (statik)');
dene('tek ortak modul: index.html core.js\'ten ONCE yukler, sw.js CEKIRDEK\'te, yalniz bir dosya ates bocegi tanimlar', () => {
  assert.ok(HTML.indexOf('js/atesBocegiIsik.js') > 0 && HTML.indexOf('js/atesBocegiIsik.js') < HTML.indexOf('js/core.js'));
  assert.ok(/CEKIRDEK = \[[^\]]*'js\/atesBocegiIsik\.js'/.test(SW));
  assert.ok(!/ates-isik/.test(MARKET.replace(/AtesBocegiIsik/g, '')) && !/ates-isik/.test(CORE), 'ekranlar kendi ates bocegi katmanini yazmaz');
  assert.strictEqual((MOD.match(/createElement\('div'\)/g) || []).length, 1, 'tek oge');
});
dene('gorunum: bocek tek ortak cizimden (js/bocekCiz.js), iki radial-gradient + opacity; box-shadow / filter / blur / sonsuz animasyon yok; konum yalniz transform', () => {
  assert.ok((D.match(/radial-gradient/g) || []).length >= 2);
  const ab = D.slice(D.indexOf('.ates-isik{'), D.indexOf('/* ekran geçişi'));
  assert.ok(!/box-shadow|filter|blur|infinite|will-change/.test(ab), 'yasak ozellik');
  assert.ok(/B\.ciz\(bx, B\.RENK, poz\)/.test(MOD) && !/\.ellipse\(|bezierCurveTo/.test(MOD), 'kendi bocek cizimi yok');
  assert.ok(/YILDIZ_N = 8/.test(MOD) && /new Float32Array\(YILDIZ_N \* 4\)/.test(MOD), 'yildiz izi sabit havuz');
  assert.ok(/transform = 'translate3d\(/.test(MOD) && !/\.(left|top) = /.test(MOD), 'konum transform');
  assert.ok(!/infinite/.test(D), 'D blogunda sonsuz animasyon yok');
});
dene('dongu kurallari: bosta rAF yok (konunca biter), gizli sekme / goruntu disi / sabit modda calismaz', () => {
  assert.ok(/mod === 'konak'/.test(MOD) && /return;\s*\/\/ konuldu: dongu biter/.test(MOD));
  assert.ok(/document\.hidden/.test(MOD) && /IntersectionObserver/.test(MOD) && /visibilitychange/.test(MOD) && /appekran/.test(MOD));
  assert.ok(/prefers-reduced-motion/.test(MOD) && /Kalite\.hafif/.test(MOD) && /kalitedegisti/.test(MOD));
  assert.ok(/otomasyon\(\) && !zorla/.test(MOD), 'otomasyon altinda gizli');
  assert.ok(/gecici/.test(MOD) && /sabit && sec\.gecici/.test(MOD), 'gecici kullanim sabit modda gosterilmez');
});
dene('yerler: yukleme (spinner yok), market (sandik / bos durum / baslik yuvasi), ayarlar (aktif satir), ana ekran (intro sonrasi)', () => {
  assert.ok(/function yukleIsik/.test(CORE) && /yukleIsik\(true\)/.test(CORE) && /yukleIsik\(false\)/.test(CORE));
  assert.ok(/\.yukle-ortu i\{display:none;\}/.test(D), 'donen halka kalkti');
  assert.ok(/mk-sandik-svg/.test(MARKET) && /mk-vitrin-bos/.test(MARKET) && /mk-baslik/.test(MARKET) && /AtesBocegiIsik/.test(MARKET));
  assert.ok(/KILIT_ISIK/.test(CORE) && /clearTimeout\(kilitIsikId\)/.test(CORE) && /kilitIsikId = setTimeout/.test(CORE) && /function ayarIsik/.test(CORE) && /\.switch\[aria-checked=/.test(CORE) && /'intro-bitti'/.test(CORE));
});
dene('gecis dili: karanliktan isiga (gelen 0 -> 1, 28 px, kisa bekleme), yalniz opacity / transform; hafif modda anlik', () => {
  assert.ok(/GECIS_PX = 28/.test(CORE) && /GECIS_BEKLE = '0s, \.07s'/.test(CORE));
  assert.ok(!/translateX\(100%\)|translateX\(-100%\)/.test(CORE.slice(CORE.indexOf('function slideForward'), CORE.indexOf('OYUN DOSYALARINI'))));
  assert.ok(/\.app-screen\{transition:transform \.24s[^;]*, opacity \.2s ease;\}/.test(D));
  assert.ok(/html\[data-hafif="1"\] \.app-screen\{transition:none !important;\}/.test(CSS));
});
dene('sandik acilisi sinematik: karanlik -> tek huzme -> sandik -> isik -> odul; odul / sandik mantigi ayni', () => {
  assert.ok(/mk-acilis-huzme/.test(MARKET) && /@keyframes mkHuzme\{from\{opacity:0; transform:scaleY\(\.15\);\} to\{opacity:1; transform:scaleY\(1\);\}\}/.test(D));
  assert.ok(/background:var\(--perde\)/.test(D.slice(D.indexOf('.mk-sonuc{'))));
  assert.ok(/ACILIS_MS = 1560/.test(MARKET) && /M\.sandikAc\(id\)/.test(MARKET) && /acilisGoster\(s, sonuc\);/.test(MARKET));
  assert.ok(/data-hafif'\) === '1'\) \{ sonucGoster\(sonuc\); return; \}/.test(MARKET), 'hafif modda animasyon yok');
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


const SAY = 'document.querySelectorAll(".ates-isik").length';
const ACIK = 'document.querySelectorAll(".ates-isik.acik").length';
const DURUM = 'JSON.stringify((function(){ var d = window.AtesBocegiIsik.durum(); return { host: d.host && d.host.id, mod: d.mod, calisiyor: d.calisiyor, sabit: d.sabit, gizli: d.gizli }; })())';
const durum = async b => JSON.parse(await b.deger(DURUM));

(async () => {
  const chromeYol = chromeBul();
  console.log('ates bocegi isigi (headless Chrome)');
  if (!chromeYol) { console.log('  ATLANDI (Chrome yok: CHROME_YOL)'); atlandi++; return; }
  const b = await tarayici(chromeYol);
  try {
    await deneA('otomasyon altinda (?isik=1 yok) ates bocegi hic gosterilmez: DOM\'da oge yok', async () => {
      await b.git('/?intro=0');
      await b.bekle('window.AppEkran && window.AtesBocegiIsik', 8000);
      await b.deger('document.getElementById("marketRow").click()');
      await sleep(900);
      assert.strictEqual(await b.deger(SAY), 0);
      assert.strictEqual((await durum(b)).gizli, true);
    });

    await deneA('market: ekranda TEK ates bocegi (radial-gradient, filter / golge yok), sandik / baslik yuvasina konar, konunca rAF durur', async () => {
      await b.git('/?intro=0&isik=1');
      await b.bekle('window.AppEkran && window.AtesBocegiIsik', 8000);
      await b.deger('document.getElementById("marketRow").click()');
      await b.bekle('document.querySelectorAll(".ates-isik.acik").length === 1', 4000);
      assert.strictEqual(await b.deger(SAY), 1, 'sayfada tek oge');
      const st = JSON.parse(await b.deger('JSON.stringify((function(){ var n = document.querySelector(".ates-isik"), h = n.querySelector(".ates-isik-hale"), p = n.querySelector(".ates-isik-nokta");' +
        ' var a = getComputedStyle(h), c = getComputedStyle(p); return { host: n.parentNode.id, hale: a.backgroundImage, nokta: c.backgroundImage, bs: [a.boxShadow, c.boxShadow, getComputedStyle(n).boxShadow], f: [a.filter, c.filter, getComputedStyle(n).filter], ana: n.parentNode.id }; })())'));
      assert.strictEqual(st.host, 'screen-market');
      assert.ok(/radial-gradient/.test(st.hale) && /radial-gradient/.test(st.nokta));
      st.bs.forEach(v => assert.strictEqual(v, 'none')); st.f.forEach(v => assert.strictEqual(v, 'none'));
      await b.bekle('window.AtesBocegiIsik.durum().mod === "konak"', 16000);
      assert.strictEqual((await durum(b)).calisiyor, false, 'konunca dongu durmali');
      // konum degismiyor (rAF yok)
      const x1 = await b.deger('document.querySelector(".ates-isik").style.transform'); await sleep(400);
      assert.strictEqual(await b.deger('document.querySelector(".ates-isik").style.transform'), x1);
    });

    await deneA('market: gorunur olmayinca durur (arka plan sekmesi), gorununce surer; ekrandan cikinca solar ve host birakilir', async () => {
      await b.git('/?intro=0&isik=1');
      await b.bekle('window.AppEkran && window.AtesBocegiIsik', 8000);
      await b.deger('document.getElementById("marketRow").click()');
      await b.bekle('window.AtesBocegiIsik.durum().host', 4000);
      await b.deger('Object.defineProperty(document, "hidden", { configurable: true, get: function(){ return true; } }); document.dispatchEvent(new Event("visibilitychange"))');
      await sleep(150);
      assert.strictEqual((await durum(b)).calisiyor, false, 'sekme gizliyken dongu yok');
      await b.deger('delete document.hidden; document.dispatchEvent(new Event("visibilitychange"))');
      await sleep(150);
      await b.deger('document.getElementById("marketBackBtn").click()');
      await sleep(700);
      assert.strictEqual(await b.deger(ACIK), 0, 'ekrandan cikinca solmus');
      assert.strictEqual((await durum(b)).host, null);
      assert.strictEqual((await durum(b)).calisiyor, false);
    });

    await deneA('ayarlar paneli: ates bocegi panelin icinde (aktif satirin yaninda), kapaninca gider; ekran basina tek', async () => {
      await b.git('/?intro=0&isik=1');
      await b.bekle('window.AppEkran && window.AtesBocegiIsik', 8000);
      await b.deger('document.getElementById("settingsRow").click()');
      await b.bekle('document.querySelectorAll(".ates-isik.acik").length === 1', 4000);
      assert.strictEqual(await b.deger('document.querySelector(".ates-isik").parentNode.id'), 'sheet');
      assert.strictEqual(await b.deger(SAY), 1);
      await b.bekle('window.AtesBocegiIsik.durum().mod === "konak"', 8000);
      const xy = await b.deger('(function(){ var n = document.querySelector(".ates-isik").getBoundingClientRect(), s = document.querySelector("#sheet .switch[aria-checked=true]"); var r = s.closest(".set-item").getBoundingClientRect(); return [Math.round(n.top - r.top), r.height]; })()');
      assert.ok(xy[0] >= 0 && xy[0] <= xy[1], 'aktif satirin yaninda: ' + xy);
      await b.deger('document.getElementById("sheetClose").click()');
      await sleep(700);
      assert.strictEqual(await b.deger(ACIK), 0);
    });

    await deneA('bos durum: Kacis? / Sirala Dur secim ekraninda Ozel kart kilitliyse ates bocegi kilidin ustune konar (ekran basina tek), gecici: sonra solar', async () => {
      await b.git('/?intro=0&isik=1');
      await b.bekle('window.AppEkran && window.AtesBocegiIsik', 8000);
      await b.deger('document.getElementById("cardKacis").click()');
      await b.bekle('document.querySelectorAll(".ates-isik.acik").length === 1', 8000);
      assert.strictEqual(await b.deger('document.querySelector(".ates-isik").parentNode.id'), 'screen-kacis-mode');
      assert.strictEqual(await b.deger('document.getElementById("kcModeOzel").classList.contains("locked")'), true);
      assert.strictEqual(await b.deger(SAY), 1);
      await b.bekle('document.querySelectorAll(".ates-isik.acik").length === 0', 9000);   // omur (5,2 sn) sonunda solar
    });

    // gecilen yolun isikli kismi tam siradaki dugumde biter (AtesBocegiIsik.onekBoyu: onek yol boyu; ornekleme yok)
    const yolUcu = (yol, dugum) => '(function(){ var g = document.querySelector("' + yol + '"), s = parseFloat(g.style.strokeDasharray), p = g.getPointAtLength(s), m = g.getScreenCTM(),' +
      ' n = document.querySelector("' + dugum + '").getBoundingClientRect(); return Math.hypot(p.x * m.a + m.e - (n.left + n.width / 2), p.y * m.d + m.f - (n.top + n.height / 2)); })()';
    await deneA('bolum haritalari: ates bocegi siradaki bolum dugumunun yaninda (ekran basina tek), gecilen yol isinir, siradaki dugum isikli', async () => {
      await b.git('/?intro=0&isik=1');
      await b.bekle('window.AppEkran && window.AtesBocegiIsik && window.AppSaveProgress', 8000);
      await b.deger('AppSaveProgress({ unlocked: 6, ssAcik: 8 }); location.reload()');
      await sleep(1500);
      await b.bekle('window.AppEkran && window.AtesBocegiIsik', 8000);
      // Sirala Dur haritasi
      await b.deger('document.getElementById("cardSuSirala").click()');
      await b.bekle('window.AppEkran.aktif() === "ssMod"', 8000); await sleep(700);   // mod ekranindaki kilit isigi calissin: harita onu devralir
      await b.deger('document.getElementById("ssModeNormal").click()');
      await b.bekle('document.querySelectorAll(".ates-isik.acik").length === 1', 8000);
      assert.strictEqual(await b.deger('document.querySelector(".ates-isik").parentNode.id'), 'ssPathInner');
      assert.strictEqual(await b.deger(SAY), 1);
      assert.strictEqual(await b.deger('document.querySelectorAll(".ss-node-siradaki").length'), 1);
      assert.strictEqual(await b.deger('document.querySelector(".ss-node-siradaki").textContent'), '8');
      assert.ok(+(await b.deger('parseFloat(document.querySelector(".ss-yol-gecilen").style.strokeDasharray)')) > 100, 'gecilen yol uzunlugu');
      const ssUc = await b.deger(yolUcu('.ss-yol-gecilen', '.ss-node-siradaki'));
      assert.ok(ssUc < 3, 'Sirala: gecilen yol siradaki dugumde bitmiyor: ' + ssUc);
      await b.bekle('window.AtesBocegiIsik.durum().mod === "konak"', 16000);
      const yakin = await b.deger('(function(){ var a = document.querySelector(".ates-isik").getBoundingClientRect(), n = document.querySelector(".ss-node-siradaki").getBoundingClientRect(); return Math.abs((a.left + a.width / 2) - (n.left + n.width / 2)) + Math.abs((a.top) - (n.top + n.height / 2)); })()');
      assert.ok(yakin < 90, 'dugumun yaninda: ' + yakin);
      assert.strictEqual((await durum(b)).calisiyor, false, 'konunca dongu durur');
      // Kacis? haritasi
      await b.git('/?intro=0&isik=1');
      await b.bekle('window.AppEkran && window.AtesBocegiIsik', 8000);
      await b.deger('document.getElementById("cardKacis").click()');
      await b.bekle('window.AppEkran.aktif() === "kacisMode"', 8000); await sleep(700);
      await b.deger('document.getElementById("kcModeNormal").click()');
      await b.bekle('document.querySelectorAll(".ates-isik.acik").length === 1', 8000);
      assert.strictEqual(await b.deger('document.querySelector(".ates-isik").parentNode.id'), 'kcPathInner');
      assert.strictEqual(await b.deger('document.querySelector(".kc-node-siradaki").textContent'), '6');
      const kcUc = await b.deger(yolUcu('.kc-path-gecilen', '.kc-node-siradaki'));
      assert.ok(kcUc < 3, 'Kacis: gecilen yol siradaki dugumde bitmiyor: ' + kcUc);
      assert.strictEqual(await b.deger('getComputedStyle(document.querySelector(".kc-node-siradaki"), "::before").backgroundImage.indexOf("radial-gradient")'), 0);
    });

    await deneA('hafif mod (Efektleri azalt): ates bocegi SABIT (rAF yok); gecici kullanim hic gosterilmez', async () => {
      await b.git('/?intro=0&isik=1&kalite=dusuk');
      await b.bekle('window.AppEkran && window.AtesBocegiIsik', 8000);
      await b.deger('document.getElementById("marketRow").click()');
      await b.bekle('document.querySelectorAll(".ates-isik.acik").length === 1', 4000);
      const d1 = await durum(b);
      assert.strictEqual(d1.sabit, true); assert.strictEqual(d1.calisiyor, false); assert.strictEqual(d1.mod, 'konak');
      assert.strictEqual(await b.deger('getComputedStyle(document.querySelector(".ates-isik")).transitionDuration'), '0s');
      assert.strictEqual(await b.deger('getComputedStyle(document.getElementById("screen-market")).transitionDuration'), '0s', 'hafif modda ekran gecisi anlik');
      await b.deger('window.AtesBocegiIsik.birak(); window.AtesBocegiIsik.ac(document.getElementById("yukleOrtu"), { gecici: true, sureklikle: true, gorunur: function(){ return true; }, dinlenme: function(){ return { x: 10, y: 10 }; } })');
      await sleep(200);
      assert.strictEqual((await durum(b)).host, null, 'gecici kullanim sabit modda gosterilmez');
    });

    await deneA('ekran gecisi karanliktan isiga: gelen ekran opacity 0\'dan baslar (28 px), giden hizla solar; bitince sade; hafif modda anlik', async () => {
      await b.git('/?intro=0&isik=1');
      await b.bekle('window.AppEkran', 8000);
      await b.deger('window.__g = []; (function(){ var m = document.getElementById("screen-market"), h = document.getElementById("screen-home"); var t0 = performance.now();' +
        ' (function ol(){ window.__g.push([Math.round(performance.now() - t0), +getComputedStyle(m).opacity, +getComputedStyle(h).opacity]); if (performance.now() - t0 < 600) requestAnimationFrame(ol); })(); })()');
      await b.deger('document.getElementById("marketRow").click()');
      await sleep(800);
      const g = await b.deger('window.__g');
      const enAz = Math.min.apply(null, g.map(x => x[1]));
      assert.ok(enAz <= 0.1, 'gelen ekran karanliktan baslar: ' + enAz);
      assert.ok(g.some(x => x[1] < 0.5 && x[2] < 0.5) || g.some(x => x[2] === 0 || x[2] < 0.2), 'giden ekran solar (kisa karanlik)');
      const son = g[g.length - 1];
      assert.strictEqual(son[1], 1);
      assert.ok(['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(await b.deger('getComputedStyle(document.getElementById("screen-market")).transform')), 'bitince sade');
    });

    assert.deepStrictEqual(b.hatalar, [], 'sayfa hatasi: ' + b.hatalar.join(' | '));
  } finally { await b.kapat(); }
})().then(() => {
  console.log(gecti + ' test gecti' + (atlandi ? ', ' + atlandi + ' atlandi' : '') + (process.exitCode ? ' (HATA var)' : ''));
}).catch(e => { console.log('HATA ' + (e && e.stack || e)); process.exitCode = 1; });
