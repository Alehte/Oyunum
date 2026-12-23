// ekranYakala.js — uygulamanin ekranlarinin ekran goruntusu (gorsel inceleme / once-sonra). Test degildir.
// GERCEK index.html + style.css + js/ tek headless Chrome'da (kendi yerel http sunucusu, 127.0.0.1), her ekran icin temiz depolama +
// yeniden yukleme, hazirlik adimlari, sonra her boyutta Page.captureScreenshot. Chrome her calistirmada bir kez acilir, sonda kapanir.
//
// Kullanim:
//   node tools/ekranYakala.js --cikti <klasor>                       (tum ekranlar, 360x640 ve 390x844)
//   node tools/ekranYakala.js --cikti <klasor> --ekran ana,market --boyut 390x844 --hafif
//   Diger: --kok <klasor> (baska bir calisma agaci, ornegin onceki surumun kopyasi), --onek once- (dosya adi oneki),
//          --olc '<ifade>' (hazirliktan sonra sayfada degerlendirip JSON yazar; goruntu yine alinir),
//          --sorgu giris=1 (adrese ek sorgu; ornegin giris kartlarini otomasyonda zorla),
//          --isik 0 (ates bocegini gizle; varsayilan 1: gercek gorunum), --liste (ekran adlari), --dpr 1, --port 9482
// Dosya adi: <onek><ekran>-<G>x<Y>[-hafif].png. --hafif: adrese ?kalite=dusuk ("Efektleri azalt" acik).
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const sleep = ms => new Promise(r => setTimeout(r, ms));

function argOku() {
  const a = process.argv.slice(2), o = { kok: path.join(__dirname, '..'), cikti: null, ekran: null, boyut: ['360x640', '390x844'], hafif: false,
    onek: '', isik: 1, liste: false, dpr: 1, port: 9482, sorgu: '', olc: null };
  for (let i = 0; i < a.length; i++) {
    const k = a[i], v = a[i + 1];
    if (k === '--kok') { o.kok = path.resolve(v); i++; }
    else if (k === '--cikti') { o.cikti = path.resolve(v); i++; }
    else if (k === '--ekran') { o.ekran = v.split(',').map(s => s.trim()).filter(Boolean); i++; }
    else if (k === '--boyut') { o.boyut = v.split(',').filter(s => /^\d+x\d+$/.test(s)); i++; }
    else if (k === '--hafif') o.hafif = true;
    else if (k === '--onek') { o.onek = v; i++; }
    else if (k === '--isik') { o.isik = Number(v) ? 1 : 0; i++; }
    else if (k === '--dpr') { o.dpr = Number(v) || 1; i++; }
    else if (k === '--port') { o.port = Number(v); i++; }
    else if (k === '--liste') o.liste = true;
    else if (k === '--sorgu') { o.sorgu = v; i++; }
    else if (k === '--olc') { o.olc = v; i++; }
    else throw new Error('bilinmeyen parametre: ' + k);
  }
  return o;
}

// Ekranlar: her biri hazirlik adimlari (sayfada calisan ifade + bekleme ms). kart(): ana ekrandaki oyun kartina dokunus (pointerdown + click).
const kart = (id, hazir) => [['(function(){ var k = document.getElementById("' + id + '"); k.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true, pointerType: "touch" })); k.click(); return 1; })()', 0],
  ['bekle:' + hazir, 1200]];
const tikla = (sec, ms) => ['(function(){ var e = document.querySelector(' + JSON.stringify(sec) + '); if (!e) throw new Error("yok: ' + sec.replace(/"/g, "'") + '"); e.click(); return 1; })()', ms || 1000];
const gunlukAc = ['Object.assign(AppProgress, { unlocked: Math.max(37, AppProgress.unlocked), ssAcik: Math.max(24, AppProgress.ssAcik) }), Gunluk.yenile(), 1', 100];   // kilit esikleri gecilmis
const GUNLUK = '#gunlukDugme, #gunlukKart';
const EKRANLAR = {
  'ana':            { ac: 'ana ekran', adim: [] },
  'ana-gunluk-acik': { ac: 'ana ekran, gunluk gorev acik', adim: [gunlukAc, ['1', 300]] },
  'ana-gunluk-kilit': { ac: 'ana ekran, kilitli gorev kosullari (Kacis gecilmis)', adim: [['AppProgress.unlocked = 37, Gunluk.yenile(), 1', 100], tikla('#gunlukDugme', 400)] },
  'ayarlar':        { ac: 'ayarlar paneli', adim: [tikla('#settingsRow', 900)] },
  'market':         { ac: 'Market (magaza vitrini)', adim: [['MarketEkran.ac(), 1', 1200]] },
  'envanter':       { ac: 'Market envanteri', adim: [['MarketEkran.ac(), 1', 900], tikla('#mkUstSekme [data-mod=envanter]', 900)] },
  '2048-tahta':     { ac: '2048 tahta secimi', adim: kart('cardHedef2048', 'window.Game2048') },
  '2048-oyun':      { ac: '2048 oyun ekrani (5x5)', adim: kart('cardHedef2048', 'window.Game2048').concat([tikla('.bd-tile[data-size="5"]', 900), tikla('.bd-tile[data-size="5"]', 1400)]) },
  'gunluk':         { ac: 'Gunun gorevi ekrani', adim: [gunlukAc, tikla(GUNLUK, 900)] },
  'gunluk-dolu':    { ac: 'Gunun gorevi, ornek seri (biri bitmis)', adim: [['(function(){ var g = Gunluk.bugun(), k = { surum: 1, sonGun: g, seri: 6, enIyi: 11, odulGun: g, gecmis: {} }; k.gecmis[g] = 1; for(var i = 1; i < 6; i++) k.gecmis[g - i] = i % 2 ? 3 : 2; localStorage.setItem("ait_gunluk", JSON.stringify(k)); location.reload(); return 1; })()', 2500], ['bekle:document.readyState === "complete" && !!window.Gunluk', 900], gunlukAc, tikla(GUNLUK, 900)] },
  'gunluk-kacis':   { ac: 'Gunun gorevi: Kacis?', adim: [gunlukAc, tikla(GUNLUK, 700), tikla('#gunluk-kacis', 2500)] },
  'gunluk-sirala':  { ac: 'Gunun gorevi: Sirala Dur', adim: [gunlukAc, tikla(GUNLUK, 700), tikla('#gunluk-sirala', 2500)] },
  'kacis-mod':      { ac: 'Kacis? mod secimi', adim: kart('cardKacis', 'window.KacisMod') },
  'kacis-harita':   { ac: 'Kacis? bolum haritasi', adim: kart('cardKacis', 'window.KacisMod').concat([tikla('#kcModeNormal', 1300)]) },
  'kacis-oyun':     { ac: 'Kacis? bolum 1', adim: kart('cardKacis', 'window.KacisMod').concat([tikla('#kcModeNormal', 1100), tikla('.kc-node-active', 3500)]) },
  'tempo':          { ac: 'Tempo Kup', adim: kart('cardTempo', 'window.TempoKup') },
  'sirala-mod':     { ac: 'Sirala Dur mod secimi', adim: kart('cardSuSirala', 'window.SuSiralaOyun') },
  'sirala-harita':  { ac: 'Sirala Dur bolum haritasi', adim: kart('cardSuSirala', 'window.SuSiralaOyun').concat([tikla('#ssModeNormal', 1300)]) },
  'sirala-oyun':    { ac: 'Sirala Dur bolum 1', adim: kart('cardSuSirala', 'window.SuSiralaOyun').concat([tikla('#ssModeNormal', 1000), ['SuSiralaOyun.bolumBaslat(1), 1', 1600]]) },
  'suzul':          { ac: 'Karanlikta Suzul giris ("Dokun ve basla")', adim: kart('cardAtes', 'window.AtesBocegiOyun').concat([['1', 800]]) },
  // sonuc / kutlama ekranlari: gorsel inceleme icin ornek icerikle acilir (oyun oynanmaz; metin bicimi oyunun kendi kodundaki gibi)
  '2048-sonuc':     { ac: '2048 oyun sonu (ornek icerik)', adim: kart('cardHedef2048', 'window.Game2048').concat([tikla('.bd-tile[data-size="5"]', 900), tikla('.bd-tile[data-size="5"]', 1400),
                      ['(function(){ document.getElementById("overlayRekor").hidden = false; document.getElementById("overlayMsg").textContent = "Hamle kalmadı"; document.getElementById("overlaySub").textContent = "Skorun: 1.240"; document.getElementById("overlay").classList.add("show"); return 1; })()', 900]]) },
  'tempo-sonuc':    { ac: 'Tempo Kup oyun sonu (ornek icerik)', adim: kart('cardTempo', 'window.TempoKup').concat([
                      ['(function(){ document.getElementById("tpOverBig").innerHTML = "<span>Yer</span> <span>Kalmadı</span>"; document.getElementById("tpOverSub").innerHTML = "Skorun: 1.240"; document.getElementById("tpOver").classList.add("show"); return 1; })()', 900]]) },
  'suzul-sonuc':    { ac: 'Suzul kosu sonu (ornek icerik)', adim: kart('cardAtes', 'window.AtesBocegiOyun').concat([
                      ['(function(){ document.getElementById("abSonBaslik").innerHTML = "<span>Işık</span> <span>Söndü</span>"; document.getElementById("abSonAlt").innerHTML = "<div class=\\"ab-sonpuan\\">1.240</div><div class=\\"ab-sonsatir\\">Rekor: 2.310  ·  Toz: 84</div>"; document.getElementById("abSonuc").classList.add("show"); return 1; })()', 900]]) },
  'sirala-sonuc':   { ac: 'Sirala Dur bolum sonu (ornek icerik)', adim: kart('cardSuSirala', 'window.SuSiralaOyun').concat([tikla('#ssModeNormal', 1000), ['SuSiralaOyun.bolumBaslat(1), 1', 1600],
                      ['(function(){ Gecis.puan(document.getElementById("ssSonucYildiz"), "yildiz", 2); Gecis.kivilcim(document.getElementById("ssSonucIsik")); Gecis.yol(document.getElementById("ssSonucYol"), 1, 2); document.getElementById("ssSonucAd").textContent = "Bölüm 1"; document.getElementById("ssSonucMetin").textContent = "12 hamlede bitirdin"; document.getElementById("ssSonuc").classList.add("show"); return 1; })()', 900]]) },
  'kacis-kutlama':  { ac: 'Kacis? bolum bitti (ornek icerik)', adim: kart('cardKacis', 'window.KacisMod').concat([tikla('#kcModeNormal', 1100), tikla('.kc-node-active', 3500),
                      ['(function(){ document.getElementById("kcWinText").innerHTML = "<span>Bölüm 1</span> <span class=\\"soluk\\">tamamlandı</span>"; Gecis.puan(document.getElementById("kcWinPuan"), "kalp", 3); Gecis.kivilcim(document.getElementById("kcWinIsik")); Gecis.yol(document.getElementById("kcWinYol"), 1, 2); document.getElementById("kcOverlay").classList.add("show"); return 1; })()', 900]]) },
  'kacis-sonuc':    { ac: 'Kacis? kalpler bitti (ornek icerik)', adim: kart('cardKacis', 'window.KacisMod').concat([tikla('#kcModeNormal', 1100), tikla('.kc-node-active', 3500),
                      ['(function(){ document.getElementById("kcFailText").textContent = "Kalplerin bitti"; document.getElementById("kcFailOverlay").classList.add("show"); return 1; })()', 900]]) },
  'suzul-duraklat': { ac: 'Suzul duraklat menusu', adim: kart('cardAtes', 'window.AtesBocegiOyun').concat([['(function(){  document.getElementById("abDuraklat").classList.add("show"); return 1; })()', 900]]) },
  'suzul-secim':    { ac: 'Karanlikta Suzul giris, bolge secimli (Bolge 3e ulasilmis)', adim: [['localStorage.setItem("ait_suzul_bolge", JSON.stringify({ v: 1, enYuksek: 3, son: 2 })), location.reload(), 1', 2500],
                      ['bekle:document.readyState === "complete" && !!document.getElementById("cardAtes")', 1200]].concat(kart('cardAtes', 'window.AtesBocegiOyun'), [['1', 800]]) }
};

const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
              '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };
function sunucu(kok) {
  return http.createServer((istek, yanit) => {
    let yol = decodeURIComponent(istek.url.split('?')[0]); if (yol === '/') yol = '/index.html';
    const dosya = path.join(kok, path.normalize(yol).replace(/^([\\/])+/, ''));
    if (yol === '/sw.js' || !dosya.startsWith(kok) || !fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) { yanit.writeHead(404); yanit.end(); return; }
    yanit.writeHead(200, { 'Content-Type': TUR[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    yanit.end(fs.readFileSync(dosya));
  });
}
function chromeBul() {
  return [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean).find(a => fs.existsSync(a)) || null;
}

(async () => {
  const o = argOku();
  if (o.liste) { Object.keys(EKRANLAR).forEach(k => console.log(k.padEnd(16) + EKRANLAR[k].ac)); return; }
  if (!o.cikti) throw new Error('--cikti <klasor> gerekli');
  const adlar = (o.ekran || Object.keys(EKRANLAR));
  const yok = adlar.filter(a => !EKRANLAR[a]); if (yok.length) throw new Error('bilinmeyen ekran: ' + yok.join(', ') + ' (--liste)');
  const chrome = chromeBul(); if (!chrome) { console.log('ATLANDI (Chrome yok)'); return; }
  fs.mkdirSync(o.cikti, { recursive: true });
  const srv = sunucu(o.kok); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const sorgu = [o.hafif ? 'kalite=dusuk' : '', o.isik ? 'isik=1' : '', o.sorgu].filter(Boolean).join('&');
  const adres = 'http://127.0.0.1:' + srv.address().port + '/index.html' + (sorgu ? '?' + sorgu : '');
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'ekran-yakala-'));
  const c = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--remote-debugging-port=' + o.port, '--user-data-dir=' + path.join(dizin, 'profil'),
    '--force-color-profile=srgb', '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });
  let ws, kod = 0;
  try {
    let sekmeler;
    for (let i = 0; i < 80; i++) { try { sekmeler = await (await fetch('http://127.0.0.1:' + o.port + '/json')).json(); if (sekmeler.some(t => t.type === 'page')) break; } catch (e) { /* Chrome acilmadi */ } await sleep(250); }
    ws = new WebSocket(sekmeler.find(t => t.type === 'page').webSocketDebuggerUrl);
    await new Promise(r => { ws.onopen = r; });
    let n = 0; const bek = {};
    ws.onmessage = m => { const d = JSON.parse(m.data); if (bek[d.id]) { bek[d.id](d); delete bek[d.id]; } };
    const gonder = (method, params) => new Promise(r => { bek[++n] = r; ws.send(JSON.stringify({ id: n, method, params: params || {} })); });
    const deger = async ifade => { const r = await gonder('Runtime.evaluate', { expression: ifade, returnByValue: true, awaitPromise: true });
      if (r.result && r.result.exceptionDetails) throw new Error(ifade.slice(0, 80) + ': ' + (r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description || 'hata'));
      return r.result && r.result.result && r.result.result.value; };
    await gonder('Page.enable'); await gonder('Runtime.enable');
    await gonder('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const koken = adres.replace(/\/index\.html.*/, '');
    for (const ad of adlar) for (const b of o.boyut) {
      const [G, Y] = b.split('x').map(Number);
      await gonder('Emulation.setDeviceMetricsOverride', { width: G, height: Y, deviceScaleFactor: o.dpr, mobile: true });
      await gonder('Storage.clearDataForOrigin', { origin: koken, storageTypes: 'all' });
      await gonder('Page.navigate', { url: adres });
      const t0 = Date.now();
      while (!(await deger('document.readyState === "complete" && !!document.getElementById("cardAtes")').catch(() => false))) { if (Date.now() - t0 > 20000) throw new Error('sayfa acilmadi'); await sleep(150); }
      await sleep(1500);
      for (const [ifade, ms] of EKRANLAR[ad].adim) {
        if (ifade.startsWith('bekle:')) { const t1 = Date.now(); while (!(await deger('!!(' + ifade.slice(6) + ')'))) { if (Date.now() - t1 > 15000) throw new Error('beklenen olmadi: ' + ifade); await sleep(100); } }
        else await deger(ifade);
        await sleep(ms);
      }
      if (o.olc) console.log('olcum ' + ad + ' ' + b + ': ' + JSON.stringify(await deger(o.olc)));
      const png = await gonder('Page.captureScreenshot', { format: 'png' });
      const dosya = path.join(o.cikti, o.onek + ad + '-' + b + (o.hafif ? '-hafif' : '') + '.png');
      fs.writeFileSync(dosya, Buffer.from(png.result.data, 'base64'));
      console.log('yazildi: ' + dosya);
    }
  } catch (e) { kod = 1; console.error(String(e && e.stack || e)); }
  try { ws && ws.close(); } catch (e) { /* kapali */ }
  try { c.kill(); } catch (e) { /* kapali */ }
  srv.close();
  setTimeout(() => { try { fs.rmSync(dizin, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* gecici */ } process.exit(kod); }, 400);
})();
