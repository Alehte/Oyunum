// gunlukAkisTest.js — günün görevi, gerçek sayfada uçtan uca (tek headless Chrome): iki bölüm oynanıp bitirilir, altın / seri / kayıt,
// normal ilerlemenin değişmemesi, uygulama açıkken gece yarısı, saat geri alma, geri tuşu, yeniden açılış.  node tools/gunlukAkisTest.js
'use strict';
const assert = require('assert');
// sayfanın saati: gerçek akış + kaydırma (window.__kay ms). Date.now ve new Date() aynı saati görür.
const SAAT = `(function(){ var G = Date, bas = G.now(), hedef = new G(2026, 11, 22, 23, 58, 0).getTime(); window.__kay = Number(sessionStorage.getItem('__kay') || 0);
  function S(a){ if(!(this instanceof S)) return new G(S.now()).toString(); return arguments.length === 0 ? new G(S.now()) : arguments.length === 1 ? new G(a) : new (Function.prototype.bind.apply(G, [null].concat([].slice.call(arguments))))(); }
  S.now = function(){ return hedef + (G.now() - bas) + window.__kay; }; S.UTC = G.UTC; S.parse = G.parse; S.prototype = G.prototype; window.Date = S;
  window.__saat = function(ms){ window.__kay = ms; sessionStorage.setItem('__kay', ms); document.dispatchEvent(new Event('visibilitychange')); }; })();`;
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
(async () => {
  const T = await require('./tarayici.js').ac({ port: 9491, oncesi: SAAT });
  if (!T) { console.log('ATLANDI (Chrome yok)'); return; }
  let gecti = 0;
  const dene = async (ad, fn) => { try { await fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; } };
  const U = require('./gunlukUret.js'), S = require('./suSiralaUret.js'), G = require('../js/gunluk.js');
  const gun = G.gunNo(new Date(2026, 11, 22)), aktif = a => T.bekle(`AppEkran.aktif() === '${a}'`), durum = () => T.js('Gunluk.durum()');
  const ilerleme = async () => { const p = JSON.parse(await T.js('localStorage.getItem("ait_progress")')), o = {};
    ['surum', 'unlocked', 'best', 'kacisHearts', 'ssAcik', 'ssYildiz', 'ssoAcik', 'ssoYildiz', 'hediye', 'atesBocegi'].forEach(k => { o[k] = p[k]; }); return o; };
  try {
    await T.git();
    await T.js('localStorage.setItem("ait_progress", JSON.stringify(Object.assign(AppKayitGoc.varsayilan(), { unlocked: 37, gold: 500, kacisHearts: { 1: 3 }, ssAcik: 24, ssYildiz: { 1: 3 } })))'); await T.yenile();
    const once = await ilerleme();
    await dene('ana ekran kartı görev ekranını açar', async () => { await T.js('document.getElementById("gunlukKart").click()'); await aktif('gunluk'); assert.strictEqual(await T.js('document.getElementById("gunlukTarih").textContent'), '22 Aralık'); });
    await dene('Kaçış? görevi oynanır, biter: seri 1, +40 altın, görev ekranına kendiliğinden döner', async () => {
      await T.js('document.getElementById("gunluk-kacis").click()'); await aktif('kacisLevel1'); await T.uyu(500);
      assert.strictEqual(await T.js('document.getElementById("kcLevelTitle") ? document.getElementById("kcLevelTitle").textContent : "Günün görevi"'), 'Günün görevi');
      assert.strictEqual(await T.js(KACIS_COZ), true, 'kazanma ekranı');
      const d = await durum(); assert.deepStrictEqual([d.seri, d.odulGun, d.gecmis[gun]], [1, gun, 1]);
      assert.strictEqual(await T.js('AppGold.get()'), 540); await aktif('gunluk');
      assert.ok(await T.js('document.getElementById("gunluk-kacis").classList.contains("bitti")'));
    });
    await dene('uygulama açıkken gece yarısı: 23:59 da başlayan Sırala Dur görevi 22 Aralık a sayılır, ekran yeni güne geçer', async () => {
      await T.js('document.getElementById("gunluk-sirala").click()'); await aktif('ssOyun'); await T.uyu(400);
      await T.js('__saat(3 * 60000)');
      const w = U.yukle(), yol = S.enKisaCozum(w.GunlukBolum.sirala(gun)).yol;
      assert.strictEqual(await T.js(SIRALA_COZ(yol)), true, 'sonuç kartı');
      const d = await durum(); assert.deepStrictEqual([d.gecmis[gun], d.gecmis[gun + 1], d.seri], [3, undefined, 1]);
      assert.strictEqual(await T.js('AppGold.get()'), 540, 'ikinci görev ek altın vermez'); await aktif('gunluk');
      await T.bekle('document.getElementById("gunlukTarih").textContent === "23 Aralık"');
      assert.ok(!(await T.js('document.getElementById("gunluk-sirala").classList.contains("bitti")')));
    });
    await dene('saat geri alınınca (22 Aralık) altın ve seri yeniden verilmez', async () => {
      await T.js('__saat(-60000)'); assert.strictEqual((await T.js(`Gunluk.bitti('kacis', ${gun}).odul`)), 0);
      assert.strictEqual(await T.js('AppGold.get()'), 540); await T.js('__saat(3 * 60000)');
    });
    await dene('telefonun geri tuşu: oyundan görev ekranına, oradan ana ekrana', async () => {
      await T.js('document.getElementById("gunluk-kacis").click()'); await aktif('kacisLevel1'); await T.uyu(500);
      await T.js('history.back()'); await aktif('gunluk'); await T.uyu(500); await T.js('history.back()'); await aktif('home');
      assert.strictEqual(await T.js('document.getElementById("gunlukKart").dataset.durum'), 'yeni');
    });
    await dene('görevden sonra normal Kaçış? bölümü yerinde: harita 37. bölümde', async () => {
      await T.js('document.getElementById("cardKacis").click()'); await aktif('kacisMode'); await T.uyu(450); await T.js('document.getElementById("kcModeNormal").click()'); await aktif('kacisLevels');
      assert.ok(await T.js('!!document.querySelector(".kc-node-siradaki")')); await T.js('document.getElementById("kacisLevelsBackBtn").click()'); await aktif('kacisMode');
    });
    await dene('normal ilerleme (altın dışında) hiç değişmedi; yeniden açılışta seri durur', async () => {
      assert.deepStrictEqual(await ilerleme(), once); await T.yenile(); assert.strictEqual((await durum()).seri, 1);
      assert.strictEqual(await T.js('document.getElementById("gunlukKartSeri").textContent'), '1');
    });
    await dene('konsol hatası yok', async () => assert.deepStrictEqual(T.hatalar, []));
  } finally { await T.kapat(); }
  console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
})().catch(e => { console.error(e); process.exit(1); });
