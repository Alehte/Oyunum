// gunlukAkisTest.js — günün görevi, gerçek sayfada uçtan uca (tek headless Chrome): iki bölüm oynanıp bitirilir, altın / seri / kayıt,
// normal ilerlemenin değişmemesi, uygulama açıkken gece yarısı, saat geri alma, geri tuşu, yeniden açılış.  node tools/gunlukAkisTest.js
'use strict';
const assert = require('assert');
// sayfanın saati: gerçek akış + kaydırma (window.__kay ms). Date.now ve new Date() aynı saati görür.
const SAAT = `(function(){ var G = Date, bas = G.now(), hedef = new G(2026, 11, 22, 23, 58, 0).getTime(); window.__kay = Number(sessionStorage.getItem('__kay') || 0);
  function S(a){ if(!(this instanceof S)) return new G(S.now()).toString(); return arguments.length === 0 ? new G(S.now()) : arguments.length === 1 ? new G(a) : new (Function.prototype.bind.apply(G, [null].concat([].slice.call(arguments))))(); }
  S.now = function(){ return hedef + (G.now() - bas) + window.__kay; }; S.UTC = G.UTC; S.parse = G.parse; S.prototype = G.prototype; window.Date = S;
  window.__saat = function(ms){ window.__kay = ms; sessionStorage.setItem('__kay', ms); document.dispatchEvent(new Event('visibilitychange')); }; })();`;
const { KACIS_COZ, SIRALA_COZ } = require('./tarayici.js');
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
    await dene('yeni oyuncu: simge kilitli; dokununca iki koşul; biri geçilince işaretlenir; dışarı dokununca kapanır', async () => {
      await T.js('Object.assign(AppProgress, { unlocked: 1, ssAcik: 1, kacisHearts: {}, ssYildiz: {} }); Gunluk.yenile(); document.getElementById("gunlukDugme").click()');
      const kutu = () => T.js('[document.getElementById("gunlukDugme").dataset.durum, document.getElementById("gunlukKilit").hidden, [].map.call(document.querySelectorAll("#gunlukKilit .gn-kosul"), function(e){ return (e.classList.contains("tamam") ? "+" : "-") + e.textContent; })]');
      assert.deepStrictEqual(await kutu(), ['kilitli', false, ['-Kaçış’ta 20. bölümü geç', '-Sırala Dur’da 22. bölümü geç']]);
      assert.strictEqual(await T.js('AppEkran.aktif()'), 'home');
      await T.js('document.body.click(); AppProgress.unlocked = 21; Gunluk.yenile(); document.getElementById("gunlukDugme").click()');
      assert.deepStrictEqual((await kutu())[2], ['+Kaçış’ta 20. bölümü geç, tamam', '-Sırala Dur’da 22. bölümü geç']);
      await T.js('document.body.click()'); assert.strictEqual((await kutu())[1], true); await T.js('Gunluk.oyna("kacis")'); await T.uyu(400); assert.strictEqual(await T.js('AppEkran.aktif()'), 'home');
      await T.yenile(); assert.strictEqual((await kutu())[0], 'yeni', 'eşiği geçmiş kayıtta açık başlar');
    });
    await dene('ana ekran simgesi görev ekranını açar', async () => { await T.js('document.getElementById("gunlukDugme").click()'); await aktif('gunluk'); assert.strictEqual(await T.js('document.getElementById("gunlukTarih").textContent'), '22 Aralık'); });
    await dene('Kaçış? bölümü biter: yarım saklanır, altın ve seri henüz yok, görev ekranına kendiliğinden döner', async () => {
      await T.js('document.getElementById("gunluk-kacis").click()'); await aktif('kacisLevel1'); await T.uyu(500);
      assert.strictEqual(await T.js('document.getElementById("kcLevelTitle") ? document.getElementById("kcLevelTitle").textContent : "Günün görevi"'), 'Günün görevi');
      assert.strictEqual(await T.js(KACIS_COZ), true, 'kazanma ekranı');
      const d = await durum(); assert.deepStrictEqual([d.seri, d.odulGun, d.gecmis[gun]], [0, -1, 1]);
      assert.strictEqual(await T.js('JSON.parse(localStorage.getItem("ait_gunluk")).gecmis[' + gun + ']'), 1);
      assert.strictEqual(await T.js('document.getElementById("kcWinNot").textContent'), 'Yarısı tamam, bir bölüm kaldı');
      assert.strictEqual(await T.js('AppGold.get()'), 500); await aktif('gunluk');
      assert.ok(await T.js('document.getElementById("gunluk-kacis").classList.contains("bitti")'));
    });
    await dene('uygulama açıkken gece yarısı: 23:59 da başlayan Sırala Dur görevi 22 Aralık a sayılır, ekran yeni güne geçer', async () => {
      await T.js('document.getElementById("gunluk-sirala").click()'); await aktif('ssOyun'); await T.uyu(400);
      await T.js('__saat(3 * 60000)');
      const w = U.yukle(), yol = S.enKisaCozum(w.GunlukBolum.sirala(gun)).yol;
      assert.strictEqual(await T.js(SIRALA_COZ(yol)), true, 'sonuç kartı');
      const d = await durum(); assert.deepStrictEqual([d.gecmis[gun], d.gecmis[gun + 1], d.seri], [3, undefined, 1]);
      assert.strictEqual(await T.js('AppGold.get()'), 700, 'iki bölüm bitince +200'); await aktif('gunluk');
      await T.bekle('document.getElementById("gunlukTarih").textContent === "23 Aralık"');
      assert.ok(!(await T.js('document.getElementById("gunluk-sirala").classList.contains("bitti")')));
    });
    await dene('saat geri alınınca (22 Aralık) altın ve seri yeniden verilmez', async () => {
      await T.js('__saat(-60000)'); assert.strictEqual((await T.js(`Gunluk.bitti('kacis', ${gun}).odul`)), 0);
      assert.strictEqual(await T.js('AppGold.get()'), 700); await T.js('__saat(3 * 60000)');
    });
    await dene('telefonun geri tuşu: oyundan görev ekranına, oradan ana ekrana', async () => {
      await T.js('document.getElementById("gunluk-kacis").click()'); await aktif('kacisLevel1'); await T.uyu(500);
      await T.js('history.back()'); await aktif('gunluk'); await T.uyu(500); await T.js('history.back()'); await aktif('home');
      assert.strictEqual(await T.js('document.getElementById("gunlukDugme").dataset.durum'), 'yeni');
    });
    await dene('görevden sonra normal Kaçış? bölümü yerinde: harita 37. bölümde', async () => {
      await T.js('document.getElementById("cardKacis").click()'); await aktif('kacisMode'); await T.uyu(450); await T.js('document.getElementById("kcModeNormal").click()'); await aktif('kacisLevels');
      assert.ok(await T.js('!!document.querySelector(".kc-node-siradaki")')); await T.js('document.getElementById("kacisLevelsBackBtn").click()'); await aktif('kacisMode');
    });
    await dene('normal ilerleme (altın dışında) hiç değişmedi; yeniden açılışta seri durur', async () => {
      assert.deepStrictEqual(await ilerleme(), once); await T.yenile(); await T.js('Gunluk.ekranCiz()'); assert.strictEqual((await durum()).seri, 1);
      assert.strictEqual(await T.js('document.getElementById("gunlukSeri").textContent'), '1');
    });
    await dene('konsol hatası yok', async () => assert.deepStrictEqual(T.hatalar, []));
  } finally { await T.kapat(); }
  console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
})().catch(e => { console.error(e); process.exit(1); });
