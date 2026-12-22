// yilanButceTest.js — Kacis? yilan ogesi butcesi (docs/PERFORMANS.md kural 4, docs/GORSEL-DIL.md bolum 13).
// 1) Hesap: her bolum (normal + ozel) x her yilan gorunumu x hafif kip: kacis.js'in sectigi ayrinti seviyesinde
//    yilanlarin DOM ogesi (YilanCiz.ogeSayisi + tanim payi) ve cizilen ogesi (<use> golge agaclari dahil) butceleri asmaz;
//    hafif kipte seviye en az orta; kucuk bolumler tam; secilen seviye gereksiz yere dusuk degil.
// 2) Gercek DOM (headless Chrome, GERCEK index.html): en buyuk bolumlerde yilan katmanindaki SVG ogeleri butceyi asmaz,
//    ogeSayisi gercek sayimla birebir tutar, paylasilan tanimlar tanim payini asmaz. Chrome yoksa 2. kisim ATLANDI.
// Calistirma:  node tools/yilanButceTest.js
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), url = require('url'), vm = require('vm'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let gecti = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; }
}

// ---- kaynaklar ----
const kutu = { window: {} };
kutu.window.window = kutu.window;
vm.createContext(kutu);
['js/bolumler.js', 'js/ozel_bolumler.js', 'js/marketKatalog.js', 'js/yilanCiz.js'].forEach(d => vm.runInContext(fs.readFileSync(path.join(KOK, d), 'utf8'), kutu, { filename: d }));
const W = kutu.window, YC = W.YilanCiz, K = W.AppMarketKatalog;
const kacis = fs.readFileSync(path.join(KOK, 'js', 'kacis.js'), 'utf8').replace(/\r\n/g, '\n');   // Windows çalışma ağacı CRLF olabilir
const sabit = /const KC_YILAN_BUTCE = (\d+), KC_TANIM_PAY = (\d+);.*\n\s*const KC_CIZIM_BUTCE = (\d+);.*\n\s*const KC_PAYLAS = (true|false);/.exec(kacis);
const BUTCE = sabit ? Number(sabit[1]) : NaN, PAY = sabit ? Number(sabit[2]) : NaN, CIZIM = sabit ? Number(sabit[3]) : NaN, PAYLAS = sabit ? sabit[4] === 'true' : true;
const bas = kacis.indexOf('    function kcAyrintiSec(){'), son = bas >= 0 ? kacis.indexOf('\n    }\n', bas) : -1;

console.log('Yilan ogesi butcesi: hesap');
dene('kacis.js butce sabitleri (KC_YILAN_BUTCE 1200, KC_CIZIM_BUTCE) ve kcAyrintiSec var', () => {
  assert.strictEqual(BUTCE, 1200);
  // cizim butcesi DOM butcesinden bagimsiz (<use> golge agaclari dahil sayilir): olcumle ayarlanir, makul aralikta kalmali
  assert.ok(CIZIM >= BUTCE / 2 && CIZIM <= 2 * BUTCE, 'cizim butcesi ' + CIZIM);
  assert.ok(PAY > 0 && PAY < 200, 'tanim payi ' + PAY);
  assert.ok(bas >= 0 && son > bas, 'kcAyrintiSec bulunamadi');
  assert.deepStrictEqual(Array.from(YC.AYRINTILAR), ['tam', 'orta', 'sade']);
});

// kacis.js kcStil ile ayni: aktif deri (yerlesik degilse) + yilanin rengi ve sirasi
const gorunumler = [{ id: 'varsayilan', deri: null }].concat(K.TEMALAR.filter(t => t.deri && !t.deri.yerlesik && t.deri.govde).map(t => ({ id: t.id, deri: t.deri })));
function stilFn(g) { return s => YC.stil(g.deri ? YC.temaIdBul(g.deri) : null, g.deri, s.color, !!s.isHero, s._sira || 0); }
function sec(snakes, g, hafif) {
  const ctx = { window: W, kcSnakes: snakes, kcStil: stilFn(g), document: { documentElement: { getAttribute: a => (a === 'data-hafif' && hafif ? '1' : null) } } };
  vm.createContext(ctx);
  vm.runInContext('const KC_YILAN_BUTCE = ' + BUTCE + ', KC_TANIM_PAY = ' + PAY + ', KC_CIZIM_BUTCE = ' + CIZIM + ', KC_PAYLAS = ' + PAYLAS + ';\n' + kacis.slice(bas, son + 6) + '\nthis.sonuc = kcAyrintiSec();', ctx);
  return ctx.sonuc;
}
function toplam(snakes, g, a) { const st = stilFn(g); return (PAYLAS ? PAY : 0) + snakes.reduce((t, s, i) => t + YC.ogeSayisi(st(Object.assign({}, s, { _sira: i })), a, i < 48, PAYLAS), 0); }
function cizim(snakes, g, a) { const st = stilFn(g); return snakes.reduce((t, s, i) => t + YC.ogeSayisi(st(Object.assign({}, s, { _sira: i })), a, i < 48, false), 0); }
const sigar = (b, g, a) => toplam(b.snakes, g, a) <= BUTCE && cizim(b.snakes, g, a) <= CIZIM;

if (bas >= 0 && son > bas && sabit) {
  const bolumler = [].concat((W.BOLUMLER || []).map((b, i) => ({ ad: 'normal ' + (i + 1), b })), (W.OZEL_BOLUMLER || []).map((b, i) => ({ ad: 'ozel ' + (i + 1), b })));
  const asan = [], hafifTam = [], say = { tam: 0, orta: 0, sade: 0 };
  let enBuyuk = { n: 0 };
  bolumler.forEach(({ ad, b }) => gorunumler.forEach(g => [false, true].forEach(hafif => {
    const a = sec(b.snakes, g, hafif), n = toplam(b.snakes, g, a), c = cizim(b.snakes, g, a);
    if (n > BUTCE) asan.push(ad + ' ' + g.id + (hafif ? ' hafif' : '') + ': ' + a + ' ' + n);
    // en sade seviye bile cizim butcesini asabilir (o zaman sade kalir); DOM butcesi her zaman tutar
    if (c > CIZIM && a !== 'sade') asan.push(ad + ' ' + g.id + (hafif ? ' hafif' : '') + ': ' + a + ' cizim ' + c);
    if (hafif && a === 'tam') hafifTam.push(ad + ' ' + g.id);
    if (!hafif && g.id === 'varsayilan') say[a]++;
    if (n > enBuyuk.n) enBuyuk = { n, ad: ad + ' ' + g.id + (hafif ? ' hafif' : '') + ' (' + a + ')' };
  })));
  dene('her bolum x her gorunum x hafif: yilan ogeleri <= ' + BUTCE + ' (en yuksek: ' + enBuyuk.ad + ' ' + enBuyuk.n + ')', () => assert.deepStrictEqual(asan, []));
  dene('hafif kipte ayrinti en az orta', () => assert.deepStrictEqual(hafifTam, []));
  dene('kucuk bolumler tam ayrinti (ilk 10 normal bolum, butun gorunumler)', () => {
    const tamDegil = [];
    (W.BOLUMLER || []).slice(0, 10).forEach((b, i) => gorunumler.forEach(g => { const a = sec(b.snakes, g, false); if (a !== 'tam') tamDegil.push((i + 1) + ' ' + g.id + ' ' + a); }));
    assert.deepStrictEqual(tamDegil, []);
  });
  dene('orta buyuklukte bolum (40, 54 yilan) tam ya da orta (butun gorunumler, normal ve hafif)', () => {
    const sade = [], b = (W.BOLUMLER || [])[39];
    gorunumler.forEach(g => [false, true].forEach(h => { const a = sec(b.snakes, g, h); if (a === 'sade') sade.push(g.id + (h ? ' hafif' : '')); }));
    assert.deepStrictEqual(sade, []);
  });
  dene('seviye en dusuk gerekeni: bir ust seviye butceyi asardi', () => {
    const fazla = [];
    bolumler.forEach(({ ad, b }) => gorunumler.forEach(g => {
      const a = sec(b.snakes, g, false), i = YC.AYRINTILAR.indexOf(a);
      if (i > 0 && sigar(b, g, YC.AYRINTILAR[i - 1])) fazla.push(ad + ' ' + g.id + ' ' + a);
    }));
    assert.deepStrictEqual(fazla, []);
  });
  console.log('       varsayilan gorunum, normal kip: tam ' + say.tam + ', orta ' + say.orta + ', sade ' + say.sade + ' bolum');
}

// ---- 2) gercek DOM ----
const chrome = [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(a => a && fs.existsSync(a));
console.log('Yilan ogesi butcesi: gercek DOM');
if (!chrome) { console.log('  ATLANDI (Chrome yok): CHROME_YOL verin; basarisiz sayilmadi'); console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : '')); process.exit(process.exitCode || 0); }

// en cok yilanli normal bolum + ayni bolumde en cok desenli / korlu gorunumler + bolum 40 + kucuk bolum
const enCok = (W.BOLUMLER || []).reduce((m, b, i) => (b.snakes.length > m.n ? { n: b.snakes.length, no: i + 1 } : m), { n: 0, no: 1 });
const DURUMLAR = [[enCok.no, ''], [enCok.no, 'vitray'], [enCok.no, 'lav'], [40, ''], [40, 'lav'], [3, 'vitray'], [12, 'lav']];
const OLC = '(function(){ var L = document.getElementById("kcSnakeLayer"), YC = YilanCiz, v = AppMarket.aktif("kacis", "deri"); v = (v && !v.yerlesik) ? v : null;' +
  ' var b = BOLUMLER[__bolum - 1], a = L.dataset.ayrinti, bek = 0;' +
  ' b.snakes.forEach(function(s, i){ bek += YC.ogeSayisi(YC.stil(v ? YC.temaIdBul(v) : null, v, s.color, !!s.isHero, i), a, i < 48, ' + PAYLAS + '); });' +
  ' var tanim = L.querySelectorAll(".kc-yc-tanim, .kc-yc-tanim *").length;' +
  ' return { ayrinti: a, yilan: L.querySelectorAll("svg, svg *").length, tanim: tanim, bek: bek, govde: L.querySelectorAll("svg.kc-govde:not(.kc-govde-kor)").length, n: b.snakes.length }; })()';

(async () => {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'yilan-butce-')), port = String(9800 + Math.floor(Math.random() * 400));
  let html = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8');
  html = html.replace('<head>', '<head><base href="' + url.pathToFileURL(KOK + path.sep).href + '">');
  const sayfa = path.join(dizin, 'sayfa.html'); fs.writeFileSync(sayfa, html);
  const c = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(dizin, 'profil'),
    '--no-first-run', 'about:blank'], { stdio: 'ignore' });
  const bitir = kod => {
    try { c.kill(); } catch (e) { /* kapanmis */ }
    setTimeout(() => { try { fs.rmSync(dizin, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* gecici */ } process.exit(kod); }, 300);
  };
  try {
    let sekmeler;
    for (let i = 0; i < 60; i++) { try { sekmeler = await (await fetch('http://127.0.0.1:' + port + '/json')).json(); if (sekmeler.some(t => t.type === 'page')) break; } catch (e) { /* henuz acilmadi */ } await sleep(250); }
    const ws = new WebSocket(sekmeler.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise(r => { ws.onopen = r; });
    let n = 0; const bek = {};
    ws.onmessage = m => { const d = JSON.parse(m.data); if (bek[d.id]) bek[d.id](d); };
    const gonder = (method, params) => new Promise(r => { bek[++n] = r; ws.send(JSON.stringify({ id: n, method, params: params || {} })); });
    const deger = async ifade => { const r = await gonder('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true });
      if (r.result && r.result.exceptionDetails) throw new Error(ifade.slice(0, 60) + ': ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300));
      return r.result && r.result.result && r.result.result.value; };
    await gonder('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    for (const [no, tema] of DURUMLAR) {
      await gonder('Page.navigate', { url: url.pathToFileURL(sayfa).href });
      const hazir = async () => { for (let i = 0; i < 80 && !(await deger('document.readyState === "complete" && !!window.KacisMod && !!document.getElementById("cardKacis")').catch(() => false)); i++) await sleep(150); };
      await hazir();
      // onceki durumun kaydi (secili tema) tasinmasin: temiz depolamayla yeniden yukle
      await deger('localStorage.clear(), location.reload(), 1').catch(() => 0);
      await sleep(400); await hazir();
      const secili = await deger('AppMarket.seciliId ? AppMarket.seciliId("kacis") : ""').catch(() => '?');
      await deger('(function(){ AppProgress.unlocked = ' + no + '; window.__bolum = ' + no + ';' + (tema ? ' var M = AppProgress.market; if (M.s.indexOf("' + tema + '") < 0) M.s.push("' + tema + '"); AppMarket.sec("' + tema + '");' : '') +
        ' var k = document.getElementById("cardKacis"); k.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true, pointerType: "touch" })); k.click(); return 1; })()');
      await sleep(1300);
      await deger('document.getElementById("kcModeNormal").click(), 1');
      await sleep(1000);
      const acilan = await deger('(function(){ var e = [].slice.call(document.querySelectorAll(".kc-node-active")).find(function(x){ return x.dataset.level == ' + no + '; }); if (!e) return 0; e.click(); return Number(e.dataset.level); })()');
      await sleep(2500);
      const r = acilan ? await deger(OLC) : null;
      if (r) r.tema = await deger('(function(){ var v = AppMarket.aktif("kacis", "deri"); return (v && !v.yerlesik) ? YilanCiz.temaIdBul(v) : ""; })()');
      const ad = 'bolum ' + no + ' ' + (tema || 'varsayilan') + (r ? ' (' + r.n + ' yilan, ' + r.ayrinti + '): ' + r.yilan + ' oge, tanim ' + r.tanim : '');
      dene(ad + ' <= ' + BUTCE + ', ogeSayisi gercekle ayni', () => {
        assert.ok(r, 'bolum ' + no + ' acilamadi');
        assert.strictEqual(r.tema, tema, 'secili gorunum ' + r.tema + ' (onceki: ' + secili + ')');
        assert.strictEqual(r.govde, r.n, 'yilan govdesi sayisi');
        assert.ok(r.yilan <= BUTCE, r.yilan + ' > ' + BUTCE);
        assert.strictEqual(r.yilan - r.tanim, r.bek, 'ogeSayisi (' + r.bek + ') gercek yilan ogeleriyle (' + (r.yilan - r.tanim) + ') tutmuyor');
        assert.ok(r.tanim <= PAY, 'tanimlar ' + r.tanim + ' > pay ' + PAY);
        if (no === 3 || no === 12) assert.strictEqual(r.ayrinti, 'tam', 'kucuk bolum tam olmali');
      });
    }
    ws.close();
    console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
    bitir(process.exitCode || 0);
  } catch (e) { console.log('  HATA ' + String(e && e.stack || e)); bitir(1); }
})();
