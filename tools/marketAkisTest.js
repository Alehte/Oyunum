// marketAkisTest.js — market yerinde guncelleme DOM akisi, GERCEK index.html ile headless Chrome'da (CDP; sandikYakala.js duzeni).
// Akis: vitrinden satin al (altin fiyat kadar duser, kart vitrinden kalkar) -> Sonra -> Envanter -> Kullan (secili kart en ustte,
// tek secili, sahip olunanlar once, altin degismez, onizleme dugumu tasinir, degismeyen kart yeniden kurulmaz) -> vitrinin
// hepsini al (bos vitrin). Her adimda IntersectionObserver'in izledigi her dugum belgede olmali (kopuk dugum izlenmez).
// Chrome yoksa ATLANDI (basarisiz sayilmaz).  Calistirma:  node tools/marketAkisTest.js
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), url = require('url');
const KOK = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));

const chrome = [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].find(a => a && fs.existsSync(a));
console.log('market yerinde guncelleme (headless DOM akisi)');
if (!chrome) { console.log('  ATLANDI (Chrome yok): CHROME_YOL verin; basarisiz sayilmadi'); process.exit(0); }

// IntersectionObserver izleme kaydi (sayfanin betiklerinden once)
const IZ = '<script>(function(){var IO=window.IntersectionObserver;if(!IO)return;window.__izlenen=new Set();' +
  'var o=IO.prototype.observe,u=IO.prototype.unobserve;' +
  'IO.prototype.observe=function(e){__izlenen.add(e);return o.call(this,e)};' +
  'IO.prototype.unobserve=function(e){__izlenen.delete(e);return u.call(this,e)};})();</script>';

const AKIS = '(async function(){var M=AppMarket,h=[],w=function(ms){return new Promise(function(r){setTimeout(r,ms)})};' +
  'function ok(c,m){if(!c)h.push(m)}' +
  'function kopuk(ad){if(window.__izlenen)__izlenen.forEach(function(e){if(!e.isConnected)h.push(ad+": kopuk dugum izleniyor")})}' +
  'function kapat(){var s=document.querySelector("#mkSonuc [data-eylem=sonucKapat]");if(s)s.click()}' +
  'AppProgress.gold=99999;MarketEkran.ac();await w(400);' +
  'var b=document.querySelector("#mkVitrin [data-eylem=al]");if(!b)return JSON.stringify(["vitrinde alinabilir tema yok"]);' +
  'var id=b.getAttribute("data-id"),f=M.fiyat(id),g0=AppGold.get(),vk=document.querySelectorAll("#mkVitrin .mk-kart").length;' +
  'b.click();await w(50);' +
  'ok(M.sahipMi(id),"satin alinmadi");ok(AppGold.get()===g0-f,"altin "+AppGold.get()+" != "+(g0-f));' +
  'ok(document.getElementById("mkSonuc").classList.contains("gorunur"),"sonuc acilmadi");' +
  'ok(document.querySelectorAll("#mkVitrin .mk-kart").length===vk-1,"alinan kart vitrinden kalkmadi");kopuk("satin alma");' +
  'kapat();document.querySelector("[data-mod=envanter]").click();await w(150);' +
  'var iz=document.getElementById("mkIzgara"),kil=iz.querySelector(".mk-kart.kilitli"),kb=iz.querySelector("[data-eylem=sec][data-id=\\""+id+"\\"]");' +
  'if(!kb)return JSON.stringify(h.concat(["envanterde Kullan yok"]));' +
  'var oz=kb.closest(".mk-kart").querySelector(".mk-onizleme"),g1=AppGold.get(),once=M.seciliId();' +
  'kb.click();await w(50);' +
  'ok(M.seciliId()===id,"secili degil");ok(AppGold.get()===g1,"Kullan altini degistirdi");' +
  'var ilk=iz.firstElementChild;ok(ilk&&ilk.classList.contains("secili")&&!!ilk.querySelector(".mk-btn.secili"),"secili kart en ustte degil");' +
  'ok(ilk&&ilk.querySelector(".mk-onizleme")===oz,"onizleme tasinmadi (yeniden kuruldu)");' +
  // Kacis onizlemesi YilanCiz ciktisi (data URL <img>): bos / bozuk olmamali, kafa ve goz icermeli, resim cozulmeli
  'var yi=ilk&&ilk.querySelector(".mo-yilan-img"),ys=yi?decodeURIComponent(yi.src):"";' +
  'ok(ys.indexOf("data:image/svg+xml")===0&&ys.indexOf("yc-kafa")>0&&ys.indexOf("yc-goz")>0,"kacis onizlemesi yok / bos");' +
  'if(yi){try{await yi.decode();ok(yi.naturalWidth>0,"kacis onizlemesi cozulmedi")}catch(e){h.push("kacis onizlemesi cozulmedi: "+e)}}' +
  'ok(iz.querySelectorAll(".mk-kart.secili").length===1,"tek secili kart yok");' +
  'ok(iz.querySelectorAll(".mk-kart").length===M.temalar().length,"kart sayisi");' +
  'var k=[].slice.call(iz.children),i=k.findIndex(function(x){return x.classList.contains("kilitli")});' +
  'ok(i<0||k.slice(i).every(function(x){return x.classList.contains("kilitli")}),"sira: sahip olunanlar once degil");' +
  'ok(!kil||kil.isConnected,"degismeyen (kilitli) kart yeniden kuruldu");' +
  'ok(!!iz.querySelector("[data-eylem=sec][data-id=\\""+once+"\\"]"),"onceki tema Kullan dugmesine donmedi");kopuk("Kullan");' +
  // oyun sekmeleri: karo tek dokunusla yalniz o oyuna secer; Hepsine uygula bes oyuna tasir; sekme degisince sahne o oyunundur
  'var sek=function(o){document.querySelector("#mkOyunSekme [data-oyun=\\""+o+"\\"]").click()},sah={h2048:".mo-board",kacis:".mo-yilan",tempo:".mo-bloklar",susirala:".mo-siseler",ates:".mo-ates"};' +
  'for(var oy of M.OYUNLAR){sek(oy);await w(30);var kr=iz.querySelectorAll(".mk-karo");ok(kr.length===M.temalar().length,oy+": karo sayisi "+kr.length);' +
  'ok(!!kr[0].querySelector(sah[oy])&&kr[0].querySelectorAll(".mo-sahne").length===1,oy+": sahne");ok(iz.querySelectorAll(".mk-karo.secili").length===1&&iz.querySelector(".mk-karo.secili").getAttribute("data-id")===M.seciliId(oy),oy+": secili karo")}' +
  'sek("tempo");await w(30);iz.querySelector(".mk-karo[data-id=varsayilan]").click();await w(30);' +
  'ok(M.seciliId("tempo")==="varsayilan"&&M.seciliId("kacis")===id&&M.seciliId()===id,"karo yalniz o oyuna secmedi");' +
  'iz.querySelector("[data-eylem=kilitli]").click();ok(M.seciliId("tempo")==="varsayilan","kilitli karo secildi");kopuk("karo");' +
  'document.querySelector("#mkSecim [data-eylem=sec]").click();await w(30);ok(M.OYUNLAR.every(function(o){return M.seciliId(o)==="varsayilan"}),"Hepsine uygula");' +
  'ok(!document.querySelector("#mkSecim [data-eylem=sec]"),"hepsi ayniyken dugme kalkmadi");sek("");await w(30);ok(iz.querySelectorAll(".mk-kart").length===M.temalar().length,"Hepsi sekmesi");' +
  'document.querySelector("[data-mod=magaza]").click();await w(50);' +
  'for(var n=0,x;n<12&&(x=document.querySelector("#mkVitrin [data-eylem=al]"));n++){x.click();kapat();await w(20)}' +
  'ok(!document.querySelector("#mkVitrin .mk-kart")&&!!document.querySelector("#mkVitrin .mk-vitrin-bos"),"vitrin bosalmadi");kopuk("bos vitrin");' +
  'return JSON.stringify(h)})()';

(async () => {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-akis-')), port = String(9800 + Math.floor(Math.random() * 400));
  let html = fs.readFileSync(path.join(KOK, 'index.html'), 'utf8');
  html = html.replace('<head>', '<head><base href="' + url.pathToFileURL(KOK + path.sep).href + '">' + IZ);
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
    // kisa ekran: envanterin alt kartlari onizlemesini bekler (gozcu devrede)
    await gonder('Emulation.setDeviceMetricsOverride', { width: 390, height: 700, deviceScaleFactor: 2, mobile: true });
    await gonder('Page.navigate', { url: url.pathToFileURL(sayfa).href });
    // sabit bekleme yok: betikler yuklenip market hazir olana dek yoklanir (yuklu makinede 2 sn yetmiyordu)
    for (let i = 0; i < 100; i++) { const h = await gonder('Runtime.evaluate', { expression: 'document.readyState==="complete"&&!!window.AppMarket&&!!window.MarketEkran&&!!window.AppEkran', returnByValue: true }); if (h.result && h.result.result && h.result.result.value === true) break; await sleep(200); }
    await sleep(300);
    const r = await gonder('Runtime.evaluate', { expression: AKIS, awaitPromise: true, returnByValue: true });
    // en dar ekran: oyun sekmesindeki karolarin onizlemesi gizlenmez (beşli serit kurali yalniz serit icindir)
    await gonder('Emulation.setDeviceMetricsOverride', { width: 320, height: 568, deviceScaleFactor: 1, mobile: true });
    const dar = await gonder('Runtime.evaluate', { expression: '(async function(){document.querySelector("[data-mod=envanter]").click();var h=[];for(var o of AppMarket.OYUNLAR){document.querySelector("#mkOyunSekme [data-oyun=\\""+o+"\\"]").click();await new Promise(function(r){setTimeout(r,60)});var s=document.querySelector("#mkIzgara .mk-karo .mo-sahne");if(!s||s.offsetWidth<20||s.offsetHeight<20)h.push("320px "+o+": onizleme gorunmuyor")}return JSON.stringify(h)})()', awaitPromise: true, returnByValue: true });
    ws.close();
    const v = r.result && r.result.result && r.result.result.value;
    if (typeof v !== 'string') { console.log('  HATA akis calismadi: ' + JSON.stringify(r.result && (r.result.exceptionDetails || r.result)).slice(0, 400)); bitir(1); return; }
    const hatalar = JSON.parse(v).concat(JSON.parse((dar.result && dar.result.result && dar.result.result.value) || '["320px denetimi calismadi"]'));
    const ad = 'satin al -> Kullan: altin, secili, sira, onizleme tasima, Kacis onizleme resmi, degismeyen kart aynen; bos vitrin; gozcu kopuk dugum izlemiyor';
    if (hatalar.length) { console.log('  HATA ' + ad + '\n       ' + hatalar.join('; ')); bitir(1); return; }
    console.log('  ok  ' + ad);
    console.log('1 gecti');
    bitir(0);
  } catch (e) { console.log('  HATA ' + String(e && e.stack || e)); bitir(1); }
})();
