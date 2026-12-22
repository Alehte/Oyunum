// tarayici.js — tarayıcı testlerinin ortak yardımcısı (test değildir): yerel sunucu + TEK headless Chrome + CDP.
//   const T = await require('./tarayici.js').ac({ port, sorgu, boyut:[390,844], oncesi:'<sayfa kodundan önce çalışan betik>' });
//   T null ise Chrome yok (test ATLANDI yazmalı). T.js(ifade), T.bekle(ifade, ms), T.git(sorgu), T.yenile(), T.boyut(g,y), T.kisma(n),
//   T.dokun(x,y), T.gonder(yontem, prm), T.hatalar (konsol hataları + yakalanmamış istisnalar), T.kapat()
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const uyu = ms => new Promise(r => setTimeout(r, ms));
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
function chromeBul() {
  return [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find(a => fs.existsSync(a)) || null;
}
async function ac(o) {
  o = Object.assign({ kok: path.join(__dirname, '..'), port: 9490, sorgu: '', boyut: [390, 844], oncesi: '', arg: [] }, o);
  const chrome = chromeBul(); if (!chrome) return null;
  const srv = http.createServer((istek, yanit) => {
    let yol = decodeURIComponent(istek.url.split('?')[0]); if (yol === '/') yol = '/index.html';
    const dosya = path.join(o.kok, path.normalize(yol).replace(/^([\\/])+/, ''));
    if (yol === '/sw.js' || !dosya.startsWith(path.resolve(o.kok)) || !fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) { yanit.writeHead(404); yanit.end(); return; }
    yanit.writeHead(200, { 'Content-Type': TUR[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    yanit.end(fs.readFileSync(dosya));
  });
  o.kok = path.resolve(o.kok);
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const kokAdres = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'ait-test-'));
  const c = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + o.port, '--user-data-dir=' + path.join(dizin, 'profil'),
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--mute-audio'].concat(o.arg, 'about:blank'), { stdio: 'ignore' });
  const kapandi = new Promise(r => c.once('exit', r));
  let ws; const hatalar = [], bek = {}; let n = 0;
  async function kapat() {
    try { gonder('Browser.close').catch(() => {}); } catch (e) { /* kapalı */ }
    const t = setTimeout(() => { try { c.kill(); } catch (e) { /* bitti */ } }, 4000); await kapandi; clearTimeout(t);
    srv.closeAllConnections && srv.closeAllConnections(); srv.close();
    try { fs.rmSync(dizin, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* geçici klasör */ }
  }
  function gonder(yontem, prm) {
    return new Promise((ok, red) => {
      const id = ++n, z = setTimeout(() => { delete bek[id]; red(new Error('CDP zaman aşımı: ' + yontem)); }, 60000);
      bek[id] = m => { clearTimeout(z); m.error ? red(new Error(yontem + ': ' + m.error.message)) : ok(m.result); };
      ws.send(JSON.stringify({ id, method: yontem, params: prm || {} }));
    });
  }
  try {
    let s; for (let i = 0; i < 120; i++) { try { s = await (await fetch('http://127.0.0.1:' + o.port + '/json')).json(); if (s.some(t => t.type === 'page')) break; } catch (e) { /* açılıyor */ } await uyu(150); }
    ws = new WebSocket(s.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise((r, h) => { ws.onopen = r; ws.onerror = h; });
    ws.onmessage = ev => {
      const m = JSON.parse(ev.data);
      if (m.id && bek[m.id]) { bek[m.id](m); delete bek[m.id]; return; }
      if (m.method === 'Runtime.exceptionThrown') { const e = m.params.exceptionDetails; hatalar.push((e.exception && e.exception.description) || e.text); }
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') hatalar.push('console.error: ' + m.params.args.map(a => a.value || a.description).join(' '));
    };
    await gonder('Page.enable'); await gonder('Runtime.enable');
    if (o.oncesi) await gonder('Page.addScriptToEvaluateOnNewDocument', { source: o.oncesi });
  } catch (e) { await kapat(); throw e; }
  const T = {
    hatalar, gonder, kapat, uyu,
    async js(ifade) {
      const r = await gonder('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw new Error('sayfa: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text) + ' <- ' + ifade.slice(0, 120));
      return r.result.value;
    },
    async bekle(ifade, ms) {
      const son = Date.now() + (ms || 8000);
      for (;;) { let v = false; try { v = await T.js(ifade); } catch (e) { if (Date.now() > son) throw e; } if (v) return v; if (Date.now() > son) throw new Error('beklenen olmadı: ' + ifade); await uyu(60); }
    },
    async git(sorgu) {
      await gonder('Page.navigate', { url: kokAdres + '?' + [o.sorgu, sorgu].filter(Boolean).join('&') });
      await T.bekle('document.readyState === "complete" && !!window.AppEkran && (!window.AppIntro || window.AppIntro.bitti !== false)', 20000);
    },
    async yenile() { await gonder('Page.reload'); await uyu(200); await T.bekle('document.readyState === "complete" && !!window.AppEkran && (!window.AppIntro || window.AppIntro.bitti !== false)', 20000); },
    boyut: (g, y) => gonder('Emulation.setDeviceMetricsOverride', { width: g, height: y, deviceScaleFactor: 1, mobile: true }),
    kisma: k => gonder('Emulation.setCPUThrottlingRate', { rate: k }),
    async dokun(x, y) {
      await gonder('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
      await gonder('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    }
  };
  try { await T.boyut(o.boyut[0], o.boyut[1]); } catch (e) { await kapat(); throw e; }
  return T;
}
// sayfa içinde oynayan betikler: Kaçış? tahtasını dokunarak bitirir / Sırala Dur'da verilen hamle yolunu oynar; dönen: sonuç ekranı açıldı mı
const KACIS_COZ = `(async function(){ var son = Date.now() + 40000;
  while(AppEkran.aktif() === 'kacisLevel1' && !document.getElementById('kcOverlay').classList.contains('show') && Date.now() < son){
    document.getElementById('kcHintBtn').disabled = false;
    var L = Kacis.yilanlar(), occ = {}; L.forEach(function(s){ s.cells.forEach(function(c){ occ[c[0]+','+c[1]] = s.id; }); });
    var Y = {U:[-1,0],D:[1,0],L:[0,-1],R:[0,1]};
    function acik(s){ var k = s.cells[s.cells.length-1], d = Y[s.dir] || Y[String(s.dir)[0].toUpperCase()], r = k[0]+d[0], c = k[1]+d[1]; while(r > -1 && c > -1 && r < 60 && c < 60){ if(occ[r+','+c]) return false; r += d[0]; c += d[1]; } return true; }
    var h = L.filter(function(s){ return s.isHero; })[0], s = h && acik(h) ? h : L.filter(acik)[0];
    if(s){ var p = Kacis.dokunmaNoktasi(s.id), el = document.elementFromPoint(p.x, p.y) || document.body;
      ['pointerdown','pointerup','click'].forEach(function(t){ el.dispatchEvent(new (t === 'click' ? MouseEvent : PointerEvent)(t, {bubbles:true, clientX:p.x, clientY:p.y, pointerId:1, isPrimary:true, pointerType:'touch'})); }); }
    await new Promise(function(r){ setTimeout(r, 90); });
  } return document.getElementById('kcOverlay').classList.contains('show'); })()`;
const SIRALA_COZ = yol => `(async function(){ var yol = ${JSON.stringify(yol)};
  for(var i = 0; i < yol.length; i++) for(var k = 0; k < 2; k++){ var t = document.querySelector('#ssTahta .ss-tup[data-i="' + yol[i][k] + '"]') || document.querySelectorAll('#ssTahta .ss-tup')[yol[i][k]]; t.click(); await new Promise(function(r){ setTimeout(r, k ? 1500 : 30); }); }
  return document.getElementById('ssSonuc').classList.contains('show'); })()`;
module.exports = { KACIS_COZ, SIRALA_COZ, ac, chromeBul };
