// atesBocegiBolgeSecimTest.js — Karanlikta Suzul 7.1 / 7.2 (acilis yazisi ve bolge secimi) GERCEK index.html + style.css + js/ ile
// headless Chrome'da, yerel http sunucusu uzerinden (127.0.0.1: reklam.js sahte modu ve gelistirme kancalari yalniz yerel adreste).
// 390x844 telefon, iki mod: normal ve ?reklamTest=1. Her mod taze profil.
//   - ?enYuksekBolge=N gelistirme kancasi kaydi yazar; secim katmani gorunur (enYuksekBolge >= 2), kilitli dugme gercek dokunusla secilmez,
//     acik dugmeye gercek dokunus kosuyu hemen o bolgenin baslangic mesafesinden baslatir (puan 0), son secilen bir sonraki acilista vurgulu.
//   - bolgeGit(N) konsol kancasi; oyunOlustur(t, {mesafe, puan}) test kancasi (window.__bas) calisir.
//   - normal: olum -> sonuc karti (ikinci sans yok); ?reklamTest=1: olum -> ikinci sans teklifi -> sahte reklam -> ayni mesafeden devam,
//     ikinci olumde teklif yok, odeme bir kez.
//   - katmanda blur / filtre yok, DOM az; konsol hatasi / istisna 0.
//   - Ekran goruntusu: secim katmani 10 tema (varsayilan + 9) tek toplu PNG (arguman: cikti yolu).
// Bekleme: tools/efektTest.js bekleciler yapisi (kosul yoklama + tarayici karesi); sabit "yeterince bekledim" uykusu yok.
// Kullanim:  node tools/atesBocegiBolgeSecimTest.js [toplu.png]   Chrome yoksa ATLANDI.
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'), assert = require('assert');
const KOK = path.join(__dirname, '..'), CIKTI = process.argv[2];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const AB = require(path.join(KOK, 'js', 'atesBocegi.js'));
const KAD = AB.AYAR.zorluk.KADEME;
const TEMALAR = ['varsayilan', 'toprak', 'buz', 'kumsal', 'murekkep', 'kiraz', 'sedef', 'cini', 'vitray', 'lav'];

function chromeBul() {
  const adaylar = [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  return adaylar.find(a => fs.existsSync(a)) || null;
}
let gecti = 0;
async function dene(ad, fn) {
  try { await fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; }
}

// Test kancasi (yalniz bu testin sayfaya ekledigi betik): oyunOlustur argumanlari AYNEN gecer (bolge secimi secenegi dahil);
// window.__bas verilirse onun yerine o kullanilir (eski test kancasi). Durum window.__durum, gercek secenek window.__arg.
const KANCA = '<script>(function(){var ab;Object.defineProperty(window,"AtesBocegi",{configurable:true,get:function(){return ab;},' +
  'set:function(v){ab=v;var o=v.oyunOlustur;v.oyunOlustur=function(t,s){var a=window.__bas?window.__bas:s;window.__arg=a===undefined?null:a;' +
  'window.__durum=a===undefined?o.call(this,t):o.call(this,t,a);return window.__durum;};}});})();</script>';
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
              '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
function sunucu() {
  return http.createServer((istek, yanit) => {
    let yol = decodeURIComponent(istek.url.split('?')[0]); if (yol === '/') yol = '/index.html';
    const dosya = path.join(KOK, path.normalize(yol).replace(/^([\\/])+/, ''));
    if (!dosya.startsWith(KOK) || !fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) { yanit.writeHead(404); yanit.end(); return; }
    let veri = fs.readFileSync(dosya);
    if (yol === '/js/reklamAyar.js') veri = Buffer.from(veri.toString('utf8').replace('var REKLAM_TEST = false;', 'var REKLAM_TEST = true;'));  // sahte reklam modu yalniz test sunucusunda
    if (yol === '/index.html') veri = Buffer.from(veri.toString('utf8').replace('<head>', '<head>' + KANCA));
    yanit.writeHead(200, { 'Content-Type': TUR[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    yanit.end(veri);
  });
}

// tools/efektTest.js bekleciler ile ayni: kosul dogru olana dek yoklar (dogru olur olmaz doner); kare(n): n tarayici karesi
function bekleciler(deger) {
  async function bekle(ifade, o) {
    o = o || {};
    const zaman = o.zaman || 30000, aralik = o.aralik || 50, ad = o.ad || String(ifade).replace(/\s+/g, ' ').slice(0, 160);
    const t0 = Date.now(); let son = '(hic okunamadi)';
    for (;;) {
      try {
        const r = await deger('(function(){ try { var v = (' + ifade + '); return { ok: !!v, s: (v !== null && typeof v === "object") ? JSON.stringify(v) : String(v) }; }' +
          ' catch (e) { return { ok: false, s: "istisna: " + e.message }; } })()');
        if (r.ok) return true;
        son = String(r.s).slice(0, 200);
      } catch (e) { son = 'degerlendirme hatasi: ' + String(e.message).slice(0, 200); }
      if (Date.now() - t0 >= zaman) throw new Error('BEKLEME ZAMAN ASIMI (' + zaman + ' ms): ' + ad + ' | son deger: ' + son);
      await sleep(aralik);                                                                 // yoklama araligi (kosul beklemesi)
    }
  }
  const kare = n => deger('new Promise(function(c){ var k = 0; requestAnimationFrame(function f(){ if (++k < ' + (n || 2) + ') requestAnimationFrame(f); else c(1); }); })');
  return { bekle, kare };
}

const IPUCU_GORUNUR = 'document.getElementById("abIpucu").classList.contains("show")';
const SECIM_GORUNUR = '(!document.getElementById("abSecim").hidden && getComputedStyle(document.getElementById("abSecim")).display !== "none")';
const KAYIT = 'JSON.parse(localStorage.getItem("ait_suzul_bolge") || "null")';
const merkez = sec => '(function(){ var r = document.querySelector(' + JSON.stringify(sec) + ').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()';
// belirme animasyonlari (sonlu) bitti: yalniz katman icindekiler; "Dokun ve basla" nefesi sonsuz, sayilmaz
const ANIM_BITTI = 'document.getAnimations().filter(function(a){ var t = a.effect && a.effect.target; return t && t.closest && t.closest("#abIpucu") && ' +
  'a.effect.getComputedTiming().iterations !== Infinity && a.playState === "running"; }).length === 0';

async function mod(c, ad, adres, hatalar) {
  const { gonder, deger } = c, bek = bekleciler(deger), S = {};
  const dokun = async (p) => {
    await gonder('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y, id: 1, radiusX: 3, radiusY: 3, force: 1 }] });
    await gonder('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  };
  await gonder('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await gonder('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await gonder('Page.navigate', { url: adres });
  await bek.bekle('document.readyState === "complete" && !!document.getElementById("cardAtes")', { ad: 'sayfa' });
  S.ilkKayit = await deger(KAYIT);
  await deger('document.getElementById("cardAtes").click(), 1');
  await bek.bekle('window.AppEkran && AppEkran.aktif() === "ates" && !!window.AtesBocegiOyun && !!window.__durum && ' + IPUCU_GORUNUR, { ad: 'Suzul acildi' });
  await bek.bekle(SECIM_GORUNUR, { ad: 'secim katmani gorunur', zaman: 10000 });
  await bek.bekle(ANIM_BITTI, { ad: 'katman belirme animasyonu bitti' });
  S.katman = await deger(`(function(){ var k = document.getElementById('abIpucu'), cs = getComputedStyle(k), d = [];
    for (var i = 1; i <= 5; i++) { var b = document.getElementById('abSecB' + i); d.push({ dis: b.disabled, vurgu: b.classList.contains('vurgu'), op: +getComputedStyle(b).opacity, renk: getComputedStyle(b).color }); }
    return { op: cs.opacity, bf: cs.backdropFilter || cs.webkitBackdropFilter || 'none', f: cs.filter, dugme: d, dom: k.querySelectorAll('*').length + 1,
             tema: document.getElementById('abSecimTema').textContent, bolge: document.getElementById('abAcBolge').textContent, m: __durum.mesafe, t: __durum.t,
             ust: document.elementFromPoint(195, Math.round(k.getBoundingClientRect().bottom - 20)).id }; })()`);
  // kilitli dugmeye gercek dokunus: kosu baslamaz, katman kalir
  const sonKilit = S.katman.dugme.map(x => x.dis).lastIndexOf(true) + 1;
  if (sonKilit > 0) {
    await dokun(await deger(merkez('#abSecB' + sonKilit)));
    await bek.kare(6);
    S.kilitli = await deger('({ ip: ' + IPUCU_GORUNUR + ', t: __durum.t, m: __durum.mesafe })');
  }
  // acik en yuksek dugmeye gercek dokunus: kosu hemen o bolgeden
  const hedef = S.katman.dugme.map(x => x.dis).indexOf(true) < 0 ? 5 : S.katman.dugme.map(x => x.dis).indexOf(true);
  S.hedef = hedef;
  const hp = await deger(merkez('#abSecB' + hedef));
  await dokun(hp);
  await bek.bekle('!' + IPUCU_GORUNUR + ' && __durum.t > 0.2', { ad: 'dugmeyle kosu basladi' });
  S.secildi = await deger('({ arg: window.__arg, m: __durum.mesafe, puan: __durum.puan, kademe: __durum.kademe, kayit: ' + KAYIT +
                          ', ust: document.elementFromPoint(' + hp.x + ', ' + hp.y + ').id })');
  // yeni kosu: son secilen vurgulu ve varsayilan; tuvale dokunus (dugme disi) o bolgeden baslatir
  await deger('AtesBocegiOyun.start(), 1');
  await bek.bekle(IPUCU_GORUNUR + ' && ' + SECIM_GORUNUR + ' && __durum.t === 0', { ad: 'yeni kosu katmani' });
  S.ikinci = await deger('({ vurgu: document.getElementById("abSecB' + hedef + '").classList.contains("vurgu"), m: __durum.mesafe })');
  const tp = await deger('(function(){ var r = document.getElementById("abTuval").getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.15), y: Math.round(r.top + r.height * 0.15) }; })()');
  S.tuvalUst = await deger('document.elementFromPoint(' + tp.x + ', ' + tp.y + ').id');
  await dokun(tp);
  await bek.bekle('!' + IPUCU_GORUNUR + ' && __durum.t > 0.2', { ad: 'tuval dokunusuyla kosu basladi' });
  S.tuvalBas = await deger('({ m: __durum.mesafe, arg: window.__arg })');
  // gelistirme kancasi bolgeGit(5): Bolge 5 basindan yeni kosu hemen; kayit degismez
  const kayitOnce = await deger(KAYIT);
  S.git = await deger('window.bolgeGit(5)');
  await bek.bekle('!' + IPUCU_GORUNUR + ' && __durum.mesafe >= ' + KAD[4] + ' && __durum.t > 0.2', { ad: 'bolgeGit(5)' });
  S.gitDurum = await deger('({ arg: window.__arg, kademe: __durum.kademe, puan: __durum.puan, kayit: ' + KAYIT + ' })');
  S.kayitOnce = kayitOnce;
  // eski test kancasi: __bas {mesafe, puan}
  await deger('window.__bas = { mesafe: 3000, puan: 6000 }; AtesBocegiOyun.start(), 1');
  await bek.bekle(IPUCU_GORUNUR + ' && __durum.t === 0', { ad: 'kanca kosusu' });
  S.kanca = await deger('({ m: __durum.mesafe, p: __durum.puan, k: __durum.kademe })');
  await deger('window.__bas = null, 1');
  // klavye: kilitli dugmede Enter kosu baslatmaz; odakli acik dugmede Enter / Bosluk o bolgeden baslatir (keydown erken donusu:
  // Bosluk varsayilan (son) bolgeyi baslatmaz); kosu baslayinca dugmeler odak almaz (tabIndex -1, Tab ile de)
  const tus = async (key, code, vk, text) => {
    await gonder('Input.dispatchKeyEvent', { type: 'keyDown', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, text });
    await gonder('Input.dispatchKeyEvent', { type: 'keyUp', key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk });
  };
  const ENTER = ['Enter', 'Enter', 13, '\r'], BOSLUK = [' ', 'Space', 32, ' '];
  const ACIK = '(function(){ var a = document.activeElement; return a && a.closest && a.closest("#abSecim") ? a.id : (a ? a.id || a.tagName : null); })()';
  S.klavye = {};
  await deger('AtesBocegiOyun.start(), 1');
  await bek.bekle(IPUCU_GORUNUR + ' && ' + SECIM_GORUNUR + ' && __durum.t === 0', { ad: 'klavye katmani' });
  S.klavye.acikTab = await deger('[1,2,3,4,5].map(function(i){ return document.getElementById("abSecB" + i).tabIndex; })');
  await deger('document.getElementById("abSecB' + sonKilit + '").focus(), 1');
  S.klavye.kilitOdak = await deger(ACIK);
  await tus(...ENTER); await bek.kare(6);
  S.klavye.kilitEnter = await deger('({ ip: ' + IPUCU_GORUNUR + ', t: __durum.t })');
  await deger('document.getElementById("abSecB2").focus(), 1');
  await tus(...ENTER);
  await bek.bekle('!' + IPUCU_GORUNUR + ' && __durum.t > 0.1', { ad: 'Enter ile Bolge 2' });
  S.klavye.enter = await deger('({ arg: window.__arg, son: ' + KAYIT + '.son, odak: ' + ACIK + ', tab: [1,2,3,4,5].map(function(i){ return document.getElementById("abSecB" + i).tabIndex; }), ' +
                               'vurgu: document.getElementById("abSecB2").classList.contains("vurgu"), yazi: document.getElementById("abAcBolge").textContent })');
  await tus('Tab', 'Tab', 9); await tus('Tab', 'Tab', 9);
  S.klavye.tabSonra = await deger(ACIK);
  await deger('AtesBocegiOyun.start(), 1');
  await bek.bekle(IPUCU_GORUNUR + ' && ' + SECIM_GORUNUR + ' && __durum.t === 0', { ad: 'Bosluk katmani' });
  await deger('document.getElementById("abSecB1").focus(), 1');
  await tus(...BOSLUK);
  await bek.bekle('!' + IPUCU_GORUNUR + ' && __durum.t > 0.1', { ad: 'Bosluk ile Bolge 1' });
  S.klavye.bosluk = await deger('({ arg: window.__arg, m0: window.__durum.mesafe < 200, son: ' + KAYIT + '.son })');
  // olum akisi: Bolge 2 dugmesiyle baslat, isigi bitir
  await deger('AtesBocegiOyun.start(), 1');
  await bek.bekle(IPUCU_GORUNUR + ' && ' + SECIM_GORUNUR, { ad: 'olum kosusu katmani' });
  await dokun(await deger(merkez('#abSecB2')));
  await bek.bekle('!' + IPUCU_GORUNUR + ' && __durum.t > 0.3', { ad: 'Bolge 2 kosusu' });
  S.olumOnce = await deger('({ kosu: AppProgress.atesBocegi.kosu, gold: AppProgress.gold, m: __durum.mesafe })');
  const ol = 'window.__durum.isik = 0.0001, window.__durum.dokunulmaz = 0, window.__durum.zeminKoruma = 1, 1';
  await deger(ol);
  if (ad === 'normal') {
    await bek.bekle('document.getElementById("abSonuc").classList.contains("show")', { ad: 'sonuc karti' });
    S.olum = await deger('({ teklif: !!document.querySelector(".rk-ortu"), kosu: AppProgress.atesBocegi.kosu, bo: AppProgress.atesBocegi.bo, puan: Math.floor(__durum.puan), m: __durum.mesafe })');
  } else {
    await bek.bekle('!!document.querySelector(".rk-ortu .rk-reklam")', { ad: 'ikinci sans teklifi' });
    S.teklifM = await deger('__durum.mesafe');
    await deger('document.querySelector(".rk-ortu .rk-reklam").click(), 1');
    await bek.bekle('!!document.querySelector(".rk-test")', { ad: 'sahte reklam' });
    await bek.bekle('!document.querySelector(".rk-test") && !document.querySelector(".rk-ortu") && !__durum.bitti', { ad: 'reklam bitti, kosu devam', zaman: 20000 });
    S.canlandi = await deger('({ m: __durum.mesafe, kademe: __durum.kademe, isik: __durum.isik, bo: AppProgress.atesBocegi.bo, kosu: AppProgress.atesBocegi.kosu })');
    await bek.bekle('!document.getElementById("abGeriSayim").classList.contains("show")', { ad: 'geri sayim bitti', zaman: 10000 });
    const t0 = await deger('__durum.t');
    await bek.bekle('__durum.t > ' + t0 + ' + 0.3', { ad: 'geri sayimdan sonra kosu ilerliyor' });
    await deger(ol);
    await bek.bekle('document.getElementById("abSonuc").classList.contains("show")', { ad: 'ikinci olum: sonuc karti' });
    await bek.kare(3);
    S.olum = await deger('({ teklif: !!document.querySelector(".rk-ortu"), kosu: AppProgress.atesBocegi.kosu, bo: AppProgress.atesBocegi.bo, puan: Math.floor(__durum.puan), m: __durum.mesafe })');
  }
  S.hata = hatalar.slice();
  return S;
}

// Secim katmani 10 temada: her tema sahip yapilip secilir, Suzul yeniden baslar, katmanin (#abAlan) goruntusu alinir; sayfa icinde tek tuvale dizilir
async function temaGoruntu(c) {
  const { gonder, deger } = c, bek = bekleciler(deger), parca = [];
  for (const id of TEMALAR) {
    await deger(`(function(){ var m = AppProgress.market; if (m.s.indexOf('${id}') < 0 && '${id}' !== 'varsayilan') m.s.push('${id}'); AppMarket.sec('${id}'); AtesBocegiOyun.start(); return 1; })()`);
    await bek.bekle(IPUCU_GORUNUR + ' && ' + SECIM_GORUNUR + ' && AppMarket.seciliId() === "' + id + '"', { ad: 'tema ' + id });
    await bek.kare(4);
    await bek.bekle(ANIM_BITTI, { ad: 'tema ' + id + ' animasyon' });
    const r = await deger('(function(){ var r = document.getElementById("abAlan").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, ' +
      'tema: document.getElementById("abSecimTema").textContent, vurgu: getComputedStyle(document.getElementById("screen-ates")).getPropertyValue("--ab-vurgu").trim() }; })()');
    const g = await gonder('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 0.5 } });
    parca.push({ id, b64: g.result.data, tema: r.tema, vurgu: r.vurgu });
  }
  const toplu = await deger(`(async function(L){ var W, H, s = 5, c = document.createElement('canvas'), x, i, img = [];
    for (i = 0; i < L.length; i++) { var m = new Image(); m.src = 'data:image/png;base64,' + L[i].b64; await m.decode(); img.push(m); }
    W = img[0].naturalWidth; H = img[0].naturalHeight;
    c.width = W * s + 6 * (s + 1); c.height = (H + 22) * 2 + 18; x = c.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, c.width, c.height);
    for (i = 0; i < img.length; i++) { var cx = 6 + (i % s) * (W + 6), cy = 6 + Math.floor(i / s) * (H + 28);
      x.drawImage(img[i], cx, cy + 20); x.fillStyle = '#EEE'; x.font = '600 13px sans-serif'; x.fillText(L[i].id + ' ' + L[i].vurgu, cx + 2, cy + 14); }
    return c.toDataURL('image/png').slice(22); })(${JSON.stringify(parca.map(p => ({ id: p.id, b64: p.b64, vurgu: p.vurgu })))})`);
  return { parca: parca.map(p => ({ id: p.id, tema: p.tema, vurgu: p.vurgu })), toplu };
}

async function tarayici(chrome, fn) {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'ab-bolgesecim-')), profil = path.join(dizin, 'profil');
  const c = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profil,
    '--force-color-profile=srgb', '--no-first-run', '--no-default-browser-check', 'about:blank'], { stdio: 'ignore' });
  try {
    let port = 0;
    for (let i = 0; i < 200 && !port; i++) {
      try { const t = fs.readFileSync(path.join(profil, 'DevToolsActivePort'), 'utf8').split(/\r?\n/); if (Number(t[0]) > 0) port = Number(t[0]); } catch (e) { /* henuz yok */ }
      if (!port) await sleep(100);                                                         // Chrome acilisi (dosya yoklama)
    }
    if (!port) throw new Error('Chrome DevToolsActivePort yok');
    let sekmeler = [];
    for (let i = 0; i < 100; i++) { try { sekmeler = await (await fetch('http://127.0.0.1:' + port + '/json')).json(); if (sekmeler.some(t => t.type === 'page')) break; } catch (e) { /* bekle */ } await sleep(100); }
    const ws = new WebSocket(sekmeler.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise(r => { ws.onopen = r; });
    let n = 0; const bekleyen = {}, hatalar = [];
    ws.onmessage = m => {
      const d = JSON.parse(m.data);
      if (bekleyen[d.id]) { bekleyen[d.id](d); delete bekleyen[d.id]; }
      if (d.method === 'Runtime.exceptionThrown') hatalar.push('istisna: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 300));
      if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') hatalar.push('console.error: ' + JSON.stringify(d.params.args).slice(0, 300));
    };
    const gonder = (method, params) => new Promise(r => { bekleyen[++n] = r; ws.send(JSON.stringify({ id: n, method, params: params || {} })); });
    const deger = async ifade => {
      const r = await gonder('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true });
      if (r.result.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
      return r.result.result.value;
    };
    await gonder('Runtime.enable');
    const sonuc = await fn({ gonder, deger }, hatalar);
    ws.close();
    return sonuc;
  } finally {
    try { c.kill(); } catch (e) { /* kapanmis */ }
    await sleep(300);                                                                         // Chrome dosyalari birakir (gecici dizin silinsin)
    try { fs.rmSync(dizin, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* gecici dizin */ }
  }
}

(async () => {
  console.log('Karanlikta Suzul 7.1 / 7.2: acilis yazisi ve bolge secimi (gercek sayfa, yerel sunucu, headless Chrome 390x844)');
  const chrome = chromeBul();
  if (!chrome) { console.log('  ATLANDI (Chrome yok): CHROME_YOL ile chrome.exe yolunu verin'); return; }
  const srv = sunucu(); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const kok = 'http://127.0.0.1:' + srv.address().port + '/index.html';
  const sonuclar = [];
  let goruntu = null;
  try {
    for (const [ad, adres] of [['normal', kok + '?enYuksekBolge=4'], ['reklamTest', kok + '?reklamTest=1&enYuksekBolge=3']]) {
      sonuclar.push(Object.assign({ ad }, await tarayici(chrome, (c, h) => mod(c, ad, adres, h))));
    }
    goruntu = await tarayici(chrome, async (c, h) => {
      const { deger } = c, bek = bekleciler(deger);
      await c.gonder('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await c.gonder('Page.navigate', { url: kok + '?enYuksekBolge=4' });
      await bek.bekle('document.readyState === "complete" && !!document.getElementById("cardAtes")', { ad: 'sayfa' });
      await deger('localStorage.setItem("ait_suzul_bolge", JSON.stringify({ v: 1, enYuksek: 4, son: 3 })), document.getElementById("cardAtes").click(), 1');
      await bek.bekle('window.AppEkran && AppEkran.aktif() === "ates" && !!window.__durum && ' + SECIM_GORUNUR, { ad: 'Suzul' });
      const r = await temaGoruntu(c); r.hata = h.slice(); return r;
    });
  } finally { srv.close(); }

  for (const r of sonuclar) {
    console.log('       ' + r.ad + ': katman ' + JSON.stringify(r.katman) + '\n       kilitli ' + JSON.stringify(r.kilitli) + ', secildi ' + JSON.stringify(r.secildi) +
                '\n       ikinci ' + JSON.stringify(r.ikinci) + ', tuval ' + JSON.stringify(r.tuvalBas) + ' (' + r.tuvalUst + '), bolgeGit ' + r.git + ' ' + JSON.stringify(r.gitDurum) +
                '\n       kanca ' + JSON.stringify(r.kanca) + ', olum ' + JSON.stringify(r.olumOnce) + ' -> ' + JSON.stringify(r.olum) + (r.canlandi ? ', canlandi ' + JSON.stringify(r.canlandi) + ' (teklif m ' + r.teklifM + ')' : '') +
                ', hata ' + r.hata.length);
    const en = r.ad === 'normal' ? 4 : 3;
    await dene(r.ad + ': ?enYuksekBolge=' + en + ' kaydi yazdi; secim katmani gorunur (opaklik 1), Bolge 1-' + en + ' acik, ust kilitli; Bolge 1 vurgulu (son yok)', () => {
      assert.strictEqual(r.ilkKayit, null, 'taze profil');
      assert.strictEqual(r.katman.op, '1');
      assert.deepStrictEqual(r.katman.dugme.map(x => x.dis), [1, 2, 3, 4, 5].map(i => i > en));
      assert.deepStrictEqual(r.katman.dugme.map(x => x.vurgu), [true, false, false, false, false]);
      // gorsel dil (asama C): pasif dugme opacity ile degil renk jetonuyla okunur sekilde pasif gosterilir
      r.katman.dugme.forEach((x, i) => assert.ok(x.op === 1 && (i + 1 > en ? x.renk !== r.katman.dugme[0].renk : true), 'pasif ' + (i + 1) + ' ' + x.op + ' ' + x.renk));
      assert.strictEqual(r.katman.m, 0); assert.strictEqual(r.katman.t, 0);
      assert.strictEqual(r.katman.tema, 'Gece ormanı seni bekliyor.');
      assert.strictEqual(r.katman.bolge, 'Bölge 1 · Işığı topla, karanlığa dikkat et.');
    });
    await dene(r.ad + ': katmanda blur / filtre yok, DOM az (<= 20 oge); katman dokunusu tuvale gecer (dugme disi)', () => {
      assert.strictEqual(r.katman.bf, 'none'); assert.strictEqual(r.katman.f, 'none');
      assert.ok(r.katman.dom <= 20, 'DOM ' + r.katman.dom);
      assert.strictEqual(r.katman.ust, 'abTuval'); assert.strictEqual(r.tuvalUst, 'abTuval');
    });
    await dene(r.ad + ': kilitli dugmeye gercek dokunus kosuyu baslatmaz', () => {
      assert.ok(r.kilitli && r.kilitli.ip === true && r.kilitli.t === 0 && r.kilitli.m === 0, JSON.stringify(r.kilitli));
    });
    await dene(r.ad + ': Bolge ' + r.hedef + ' dugmesi kosuyu hemen baslatir: mesafe ' + KAD[r.hedef - 1] + ', puan 0 (secenek bolgeBaslangic), son yazilir; dugme artik dokunus almaz', () => {
      assert.deepStrictEqual(r.secildi.arg, AB.bolgeBaslangic(r.hedef));
      assert.ok(r.secildi.m >= KAD[r.hedef - 1] && r.secildi.m < KAD[r.hedef - 1] + 200, 'mesafe ' + r.secildi.m);
      assert.ok(r.secildi.puan < 300, 'puan ' + r.secildi.puan); assert.strictEqual(r.secildi.kademe, r.hedef);
      assert.deepStrictEqual(r.secildi.kayit, { v: 1, enYuksek: en, son: r.hedef });
      assert.strictEqual(r.secildi.ust, 'abTuval');
    });
    await dene(r.ad + ': yeni kosuda son secilen (Bolge ' + r.hedef + ') vurgulu ve varsayilan; tuvale dokunus o bolgeden baslatir', () => {
      assert.deepStrictEqual(r.ikinci, { vurgu: true, m: KAD[r.hedef - 1] });
      assert.ok(r.tuvalBas.m > KAD[r.hedef - 1]); assert.deepStrictEqual(r.tuvalBas.arg, AB.bolgeBaslangic(r.hedef));
    });
    await dene(r.ad + ': bolgeGit(5) konsol kancasi Bolge 5 basindan baslatir (kilit sayilmaz), kayit degismez', () => {
      assert.strictEqual(r.git, true); assert.deepStrictEqual(r.gitDurum.arg, AB.bolgeBaslangic(5)); assert.strictEqual(r.gitDurum.kademe, 5);
      assert.deepStrictEqual(r.gitDurum.kayit, r.kayitOnce);
    });
    await dene(r.ad + ': klavye: kilitli dugmede Enter kosu baslatmaz; odakli dugmede Enter / Bosluk o bolgeden baslatir (Bosluk varsayilani baslatmaz); kosuda dugmeler odak almaz', () => {
      const k = r.klavye;
      console.log('       klavye ' + JSON.stringify(k));
      assert.deepStrictEqual(k.acikTab, [1, 2, 3, 4, 5].map(() => 0));
      assert.notStrictEqual(k.kilitOdak, 'abSecB' + 5, 'kilitli dugme odak aldi');
      assert.deepStrictEqual(k.kilitEnter, { ip: true, t: 0 });
      assert.deepStrictEqual(k.enter.arg, AB.bolgeBaslangic(2)); assert.strictEqual(k.enter.son, 2);
      assert.ok(!/^abSecB/.test(String(k.enter.odak)), 'odak dugmede kaldi: ' + k.enter.odak);
      assert.deepStrictEqual(k.enter.tab, [-1, -1, -1, -1, -1]);
      assert.strictEqual(k.enter.vurgu, true); assert.ok(k.enter.yazi.indexOf('Bölge 2 · ') === 0, 'katman yazisi: ' + k.enter.yazi);
      assert.ok(!/^abSecB/.test(String(k.tabSonra)), 'Tab ile gizli dugmeye odak: ' + k.tabSonra);
      assert.strictEqual(k.bosluk.arg, null, 'Bosluk varsayilan (son = 2) bolgeyi baslatti'); assert.ok(k.bosluk.m0); assert.strictEqual(k.bosluk.son, 1);
    });
    await dene(r.ad + ': oyunOlustur(t, {mesafe, puan}) test kancasi calisir (3000 / 6000, kademe 4)', () => assert.deepStrictEqual(r.kanca, { m: 3000, p: 6000, k: 4 }));
    if (r.ad === 'normal') {
      await dene('normal: olum -> sonuc karti, ikinci sans teklifi yok; odeme bir kez (kosu +1, bekleyen odeme yok)', () => {
        assert.strictEqual(r.olum.teklif, false); assert.strictEqual(r.olum.kosu, r.olumOnce.kosu + 1); assert.strictEqual(r.olum.bo, undefined);
        assert.ok(r.olumOnce.m >= KAD[1]);
      });
    } else {
      await dene('reklamTest: Bolge 2 kosusunda olum -> teklif -> sahte reklam -> ayni mesafeden devam (odeme bekler), ikinci olumde teklif yok, odeme bir kez', () => {
        assert.ok(r.olumOnce.m >= KAD[1]);
        assert.ok(Math.abs(r.canlandi.m - r.teklifM) < 1e-9 && r.canlandi.m >= KAD[1], 'mesafe ' + r.canlandi.m + ' / ' + r.teklifM);
        assert.ok(r.canlandi.isik >= AB.IKINCI_SANS.ISIK - 1e-9); assert.strictEqual(r.canlandi.bo, undefined); assert.strictEqual(r.canlandi.kosu, r.olumOnce.kosu);
        assert.strictEqual(r.olum.teklif, false); assert.strictEqual(r.olum.kosu, r.olumOnce.kosu + 1); assert.strictEqual(r.olum.bo, undefined);
      });
    }
    await dene(r.ad + ': konsol hatasi / istisna 0', () => assert.deepStrictEqual(r.hata, []));
  }
  if (goruntu) {
    console.log('       temalar: ' + goruntu.parca.map(p => p.id + ' ' + p.vurgu + ' "' + p.tema + '"').join(' | '));
    await dene('10 tema (varsayilan + 9): secim katmani tema ek cumlesi farkli ve <= 6 kelime, vurgu rengi temadan; hata 0', () => {
      assert.strictEqual(goruntu.parca.length, TEMALAR.length);
      assert.strictEqual(new Set(goruntu.parca.map(p => p.tema)).size, TEMALAR.length);
      goruntu.parca.forEach(p => assert.ok(p.tema.split(/\s+/).length <= 6, p.id));
      assert.ok(new Set(goruntu.parca.map(p => p.vurgu.toUpperCase())).size >= 8, 'vurgu renkleri temaya gore degismiyor');
      assert.deepStrictEqual(goruntu.hata, []);
    });
    if (CIKTI) { fs.mkdirSync(path.dirname(CIKTI), { recursive: true }); fs.writeFileSync(CIKTI, Buffer.from(goruntu.toplu, 'base64')); console.log('       toplu goruntu: ' + CIKTI); }
  }
  console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
})().catch(e => { console.log('  HATA ' + e.stack); process.exitCode = 1; });
