// kacisDokunmaTest.js — Kacis? tahtasi: izgara tek SVG deseni, dokunma tek dinleyici + hucre hesabi (hucre div'leri yok).
// GERCEK index.html, headless Chrome (tek Chrome). Bolum 5, 40 ve en buyuk bolumde:
//  - izgara: .kc-cell-bg yok; tek .kc-izgara deseni, desen adimi = Kacis.adim(), hucre = adim - KC_GAP, kose yaricapi %24
//  - dokunma (eski hucre div'leriyle ayni alan): her yilan hucresinin merkezi o yilan; ayni yilanin ardisik iki hucresi
//    arasindaki bosluk o yilan; bos hucre merkezi ve farkli yilanlar arasindaki bosluk hicbir yilan
//  - gercek click: engelsiz yilana dokununca cikar, bos noktaya dokununca hicbir sey olmaz (kalp / yilan sayisi ayni)
//  - gorunen ekranin (#screen-kacis-level1) oge sayisi < 2000 (docs/PERFORMANS.md kural 4)
// Chrome yoksa ATLANDI.  Calistirma:  node tools/kacisDokunmaTest.js
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), url = require('url'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let gecti = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; }
}
const chrome = [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(a => a && fs.existsSync(a));
console.log('Kacis tahtasi: izgara deseni ve dokunma hesabi');
if (!chrome) { console.log('  ATLANDI (Chrome yok): CHROME_YOL verin; basarisiz sayilmadi'); process.exit(0); }

const bolumler = (() => { const k = { window: {} }; k.window.window = k.window; require('vm').createContext(k);
  require('vm').runInContext(fs.readFileSync(path.join(KOK, 'js', 'bolumler.js'), 'utf8'), k); return k.window.BOLUMLER; })();
const enCok = bolumler.reduce((m, b, i) => (b.snakes.length > m.n ? { n: b.snakes.length, no: i + 1 } : m), { n: 0, no: 1 });

// sayfada: her yilan hucresi / bosluk / bos hucre icin beklenen ile Kacis.dokunulan karsilastirilir
const DENETLE = `(function(){
  var K = Kacis, L = document.getElementById('kcSnakeLayer'), R = L.getBoundingClientRect(), z = R.width / L.offsetWidth, a = K.adim(), G = 3, h = [];
  var Y = K.yilanlar(), dolu = {}, mxr = 0, mxc = 0;
  Y.forEach(function(s){ s.cells.forEach(function(c, i){ dolu[c[0] + '_' + c[1]] = { id: s.id, i: i }; }); });
  var nokta = function(x, y){ return K.dokunulan(R.left + x * z, R.top + y * z); };
  var n = 0;
  Y.forEach(function(s){ s.cells.forEach(function(c, i){
    n++; mxr = Math.max(mxr, c[0]); mxc = Math.max(mxc, c[1]);
    var x = c[1] * a + (a - G) / 2, y = c[0] * a + (a - G) / 2, g;
    if ((g = nokta(x, y)) !== s.id) h.push('merkez ' + s.id + ' ' + c + ' -> ' + g);
    var o = s.cells[i + 1];
    if (o) { var bx = (c[1] + o[1]) / 2 * a + (a - G) / 2, by = (c[0] + o[0]) / 2 * a + (a - G) / 2;
      if ((g = nokta(bx, by)) !== s.id) h.push('ardisik bosluk ' + s.id + ' ' + c + ' -> ' + g); }
    // sag ve alt komsu baska yilansa (ya da ayni yilanin ardisik olmayan hucresi) aradaki bosluk kimsenin degil
    [[0, 1], [1, 0]].forEach(function(d){
      var k = dolu[(c[0] + d[0]) + '_' + (c[1] + d[1])]; if (!k) return;
      if (k.id === s.id && Math.abs(k.i - i) === 1) return;
      var x2 = d[1] ? (c[1] + 1) * a - G / 2 : c[1] * a + (a - G) / 2, y2 = d[0] ? (c[0] + 1) * a - G / 2 : c[0] * a + (a - G) / 2;
      if ((g = nokta(x2, y2)) !== null) h.push('ayri bosluk ' + s.id + '/' + k.id + ' ' + c + ' -> ' + g);
    });
  }); });
  var bos = 0;
  for (var r = 0; r <= mxr; r++) for (var c = 0; c <= mxc; c++) if (!dolu[r + '_' + c]) { bos++; var g2 = nokta(c * a + (a - G) / 2, r * a + (a - G) / 2); if (g2 !== null) h.push('bos hucre ' + r + ',' + c + ' -> ' + g2); }
  var P = document.querySelector('.kc-izgara pattern'), PR = P && P.querySelector('rect'), IZ = document.querySelector('.kc-izgara').getBoundingClientRect();
  return { h: h.slice(0, 8), hs: h.length, n: n, bos: bos, adim: a, desen: P ? Number(P.getAttribute('width')) : 0, hucre: PR ? Number(PR.getAttribute('width')) : 0,
    rx: PR ? Number(PR.getAttribute('rx')) : 0, hucreDiv: document.querySelectorAll('.kc-cell-bg, .kc-snake').length, izgara: document.querySelectorAll('.kc-izgara').length,
    hizaX: Math.abs(IZ.left - R.left), hizaY: Math.abs(IZ.top - R.top), ekran: document.querySelectorAll('#screen-kacis-level1 *').length };
})()`;
// gercek click: engelsiz yilan cikar; bos noktaya dokunus etkisiz
const TIKLA = `(async function(){
  var K = Kacis, L = document.getElementById('kcSnakeLayer'), Y = K.yilanlar(), V = { right: [0, 1], left: [0, -1], down: [1, 0], up: [-1, 0] };
  var kalp = function(){ return document.querySelectorAll('#kcHearts .kc-heart.lost').length; };
  var tik = function(x, y){ L.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: x, clientY: y })); };
  var R = L.getBoundingClientRect(), z = R.width / L.offsetWidth, a = K.adim(), dolu = {}, mr = 0, mc = 0;
  Y.forEach(function(s){ s.cells.forEach(function(c){ dolu[c[0] + '_' + c[1]] = 1; mr = Math.max(mr, c[0]); mc = Math.max(mc, c[1]); }); });
  var bosR = -1, bosC = -1;
  for (var r = 0; r <= mr && bosR < 0; r++) for (var c = 0; c <= mc; c++) if (!dolu[r + '_' + c]) { bosR = r; bosC = c; break; }
  var k0 = kalp(), n0 = Y.length;
  if (bosR >= 0) tik(R.left + (bosC * a + (a - 3) / 2) * z, R.top + (bosR * a + (a - 3) / 2) * z);
  await new Promise(function(r){ setTimeout(r, 120); });
  var bosEtki = kalp() !== k0 || K.yilanlar().length !== n0;
  var serbest = Y.filter(function(s){ var b = s.cells[s.cells.length - 1], v = V[s.dir];
    return !Y.some(function(t){ return t.cells.some(function(c){ if (t.id === s.id && c === b) return false;
      var dr = c[0] - b[0], dc = c[1] - b[1]; return v[0] === 0 ? (dr === 0 && dc * v[1] > 0) : (dc === 0 && dr * v[0] > 0); }); }); })[0];
  if (!serbest) return { bosEtki: bosEtki, serbest: null };
  var p = K.dokunmaNoktasi(serbest.id); tik(p.x, p.y);
  var cikti = !K.yilanlar().some(function(s){ return s.id === serbest.id; });
  return { bosEtki: bosEtki, serbest: serbest.id, cikti: cikti, kalp: kalp() - k0 };
})()`;

(async () => {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'kacis-dokun-')), port = String(9800 + Math.floor(Math.random() * 400));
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
    const hazir = async () => { for (let i = 0; i < 80 && !(await deger('document.readyState === "complete" && !!window.KacisMod && !!document.getElementById("cardKacis")').catch(() => false)); i++) await sleep(150); };
    for (const no of [5, 40, enCok.no]) {
      await gonder('Page.navigate', { url: url.pathToFileURL(sayfa).href });
      await hazir();
      await deger('localStorage.clear(), location.reload(), 1').catch(() => 0);
      await sleep(400); await hazir();
      await deger('(function(){ AppProgress.unlocked = ' + no + '; var k = document.getElementById("cardKacis"); k.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true, pointerType: "touch" })); k.click(); return 1; })()');
      await sleep(1300);
      await deger('document.getElementById("kcModeNormal").click(), 1');
      await sleep(1000);
      const acilan = await deger('(function(){ var e = [].slice.call(document.querySelectorAll(".kc-node-active")).find(function(x){ return x.dataset.level == ' + no + '; }); if (!e) return 0; e.click(); return 1; })()');
      await sleep(2500);
      const d = acilan ? await deger(DENETLE) : null;
      dene('bolum ' + no + (d ? ' (' + d.n + ' yilan hucresi, ' + d.bos + ' bos hucre)' : '') + ': izgara tek desen, hucre div\'i yok, desen adimi = dokunma adimi', () => {
        assert.ok(d, 'bolum acilamadi');
        assert.strictEqual(d.hucreDiv, 0, '.kc-cell-bg / .kc-snake kaldi');
        assert.strictEqual(d.izgara, 1);
        assert.ok(Math.abs(d.desen - d.adim) < 1e-6 && Math.abs(d.hucre - (d.adim - 3)) < 1e-6, 'desen ' + d.desen + ' hucre ' + d.hucre + ' adim ' + d.adim);
        assert.ok(Math.abs(d.rx - d.hucre * 0.24) < 0.01, 'kose yaricapi ' + d.rx);
        assert.ok(d.hizaX < 0.01 && d.hizaY < 0.01, 'izgara ile yilan katmani hizasi ' + d.hizaX + ',' + d.hizaY);
      });
      dene('bolum ' + no + ': dokunma alani eski hucre div\'leriyle ayni (merkez, ardisik bosluk, ayri bosluk, bos hucre)', () => {
        assert.ok(d && d.hs === 0, d ? d.hs + ' uyusmazlik: ' + d.h.join('; ') : 'yok');
      });
      dene('bolum ' + no + ': gorunen ekran < 2000 oge' + (d ? ' (' + d.ekran + ')' : ''), () => { assert.ok(d && d.ekran < 2000, d && String(d.ekran)); });
      const t = acilan ? await deger(TIKLA) : null;
      dene('bolum ' + no + ': gercek click: bos noktaya dokunus etkisiz, engelsiz yilan cikar, kalp gitmez', () => {
        assert.ok(t, 'yok');
        assert.strictEqual(t.bosEtki, false, 'bos nokta etki etti');
        assert.ok(t.serbest, 'engelsiz yilan bulunamadi');
        assert.strictEqual(t.cikti, true, t.serbest + ' cikmadi');
        assert.strictEqual(t.kalp, 0, 'kalp gitti');
      });
    }
    ws.close();
    console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
    bitir(process.exitCode || 0);
  } catch (e) { console.log('  HATA ' + String(e && e.stack || e)); bitir(1); }
})();
