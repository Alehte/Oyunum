// gecisTest.js — bölüm sonu kutlaması, sonraki bölüme geçiş, haritaya dönüş ve kaybetme ekranı; gerçek sayfa, tek headless Chrome.
//   node tools/gecisTest.js [--resim <klasör>]
'use strict';
const assert = require('assert'), fs = require('fs'), path = require('path');
const { ac, KACIS_COZ, SIRALA_COZ } = require('./tarayici.js');
const ri = process.argv.indexOf('--resim'), RESIM = ri > 0 ? process.argv[ri + 1] : null;
(async () => {
  const T = await ac({ port: 9492 });
  if (!T) { console.log('ATLANDI (Chrome yok)'); return; }
  let gecti = 0;
  const dene = async (ad, fn) => { try { await fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; } };
  const aktif = a => T.bekle(`AppEkran.aktif() === '${a}'`), S = require('./suSiralaUret.js');
  const resim = async ad => { if (!RESIM) return; const r = await T.gonder('Page.captureScreenshot', { format: 'png' }); fs.mkdirSync(RESIM, { recursive: true }); fs.writeFileSync(path.join(RESIM, ad + '.png'), Buffer.from(r.data, 'base64')); };
  const tikla = s => T.js(`document.querySelector(${JSON.stringify(s)}).click()`);
  const dokun = s => T.js(`(function(){ var e = document.querySelector(${JSON.stringify(s)}); e.dispatchEvent(new MouseEvent('click', { bubbles: true })); return 1; })()`);
  // düğüm görünür mü ve haritanın orta bölgesinde mi
  const odak = (sarma, dugum) => T.js(`(function(){ var s = document.querySelector(${JSON.stringify(sarma)}).getBoundingClientRect(), d = document.querySelector(${JSON.stringify(dugum)}); if(!d) return 'dugum yok'; var r = d.getBoundingClientRect(), y = (r.top + r.height / 2 - s.top) / s.height; return y > .2 && y < .8 ? 'ok' : 'y=' + y.toFixed(2); })()`);
  try {
    await T.git();
    await T.js('localStorage.setItem("ait_progress", JSON.stringify(Object.assign(AppKayitGoc.varsayilan(), { unlocked: 8, gold: 500, kacisHearts: { 1: 3 }, ssAcik: 6, ssYildiz: { 1: 3 } })))'); await T.yenile();
    await T.js('window.__reklam = []; 1');
    await tikla('#cardKacis'); await aktif('kacisMode'); await T.uyu(450); await tikla('#kcModeNormal'); await aktif('kacisLevels'); await T.uyu(450);
    await dene('Kaçış? haritası ilk açılışta sıradaki bölümü (8) gösterir', async () => assert.strictEqual(await odak('#kcPathWrap', '.kc-node[data-level="8"]'), 'ok'));
    await tikla('.kc-node[data-level="3"]'); await aktif('kacisLevel1'); await T.uyu(500);
    await dene('kutlama: kalpler, ad, yol 3 -> 4; 350 ms içindeki dokunuş geçmez, sonraki dokunuş beklemeden geçirir', async () => {
      assert.strictEqual(await T.js(KACIS_COZ), true);
      assert.strictEqual(await T.js('document.getElementById("kcWinText").textContent'), 'Bölüm 3 tamamlandı');
      assert.strictEqual(await T.js('document.getElementById("kcWinYol").textContent'), '34');
      assert.strictEqual(await T.js('document.querySelectorAll("#kcWinPuan i.dolu").length'), 3);
      await T.uyu(500); await resim('kacis-kutlama');
      const t = Date.now(); await dokun('#kcOverlay'); await T.bekle('document.getElementById("kcLevelTitle").textContent === "Bölüm 4"', 700); assert.ok(Date.now() - t < 700);
      assert.ok(!(await T.js('document.getElementById("kcOverlay").classList.contains("show")')));
      await T.uyu(2200); assert.strictEqual(await T.js('document.getElementById("kcLevelTitle").textContent'), 'Bölüm 4', 'zamanlayıcı ikinci kez geçirmedi');
    });
    await dene('bölümden haritaya dönüş: son oynanan bölüm (4) ortada ve parlıyor', async () => {
      await tikla('#kc1BackBtn'); await aktif('kacisLevels'); await T.uyu(950); await resim('kacis-harita');
      assert.strictEqual(await odak('#kcPathWrap', '.kc-node[data-level="4"]'), 'ok');
      assert.ok(await T.js('document.querySelector(".kc-node[data-level=\\"4\\"]").classList.contains("kt-vurgu")'));
    });
    await tikla('.kc-node[data-level="8"]'); await aktif('kacisLevel1'); await T.uyu(500);
    await dene('kaybetme: üç hatada bilgi ve iki eylem; Tekrar dene aynı bölümü kurar', async () => {
      const ok = await T.js(`(async function(){ for(var n = 0; n < 3; n++){ var L = Kacis.yilanlar(), occ = {}; L.forEach(function(s){ s.cells.forEach(function(c){ occ[c] = s.id; }); });
        var Y = {U:[-1,0],D:[1,0],L:[0,-1],R:[0,1]}, s = L.filter(function(s){ var k = s.cells[s.cells.length-1], d = Y[String(s.dir)[0].toUpperCase()], r = k[0]+d[0], c = k[1]+d[1]; while(r > -1 && c > -1 && r < 60 && c < 60){ if(occ[[r,c]]) return true; r += d[0]; c += d[1]; } return false; })[0];
        var p = Kacis.dokunmaNoktasi(s.id); document.elementFromPoint(p.x, p.y).dispatchEvent(new MouseEvent('click', { bubbles:true, clientX:p.x, clientY:p.y })); await new Promise(function(r){ setTimeout(r, 700); }); }
        return 1; })()`); assert.ok(ok);
      await T.bekle('document.getElementById("kcFailOverlay").classList.contains("show") || !!document.querySelector(".rk-ortu")', 3000);
      await T.uyu(500);
      if (await T.js('!!document.querySelector(".rk-ortu")')) { await resim('ikinci-sans'); await T.js('[].slice.call(document.querySelectorAll(".rk-btn")).pop().click()'); await T.uyu(500); }
      await resim('kacis-kaybetme');
      assert.ok((await T.js('document.getElementById("kcFailAlt").textContent')).length > 10);
      await tikla('#kcRetryBtn'); await T.uyu(300);
      assert.ok(!(await T.js('document.getElementById("kcFailOverlay").classList.contains("show")'))); assert.strictEqual(await T.js('document.getElementById("kcLevelTitle").textContent'), 'Bölüm 8');
    });
    await tikla('#kc1BackBtn'); await aktif('kacisLevels'); await T.uyu(450); await tikla('#kacisLevelsBackBtn'); await aktif('kacisMode'); await T.uyu(450); await T.js('history.back()'); await aktif('home'); await T.uyu(450);

    await T.js('document.getElementById("cardSuSirala").click()'); await aktif('ssMod'); await T.uyu(450); await tikla('#ssModeNormal'); await aktif('ssHarita'); await T.uyu(450);
    await dene('Sırala Dur haritası ilk açılışta sıradaki bölümü (6) gösterir', async () => assert.strictEqual(await odak('#ssPathWrap', '.ss-node-siradaki'), 'ok'));
    await T.js('SuSiralaOyun.bolumBaslat(2)'); await aktif('ssOyun'); await T.uyu(500);
    const yol = S.enKisaCozum(S.yukle().S.bolumUret(2)).yol;
    await dene('Sırala Dur kutlaması: yıldızlar, ad, yol 2 -> 3; dokununca sonraki bölüm', async () => {
      assert.strictEqual(await T.js(SIRALA_COZ(yol)), true); await resim('sirala-kutlama');
      assert.strictEqual(await T.js('document.getElementById("ssSonucAd").textContent'), 'Bölüm 2'); assert.strictEqual(await T.js('document.getElementById("ssSonucYol").textContent'), '23');
      await T.uyu(450); await dokun('#ssSonuc'); await T.bekle('document.getElementById("ssLevelTitle").textContent === "Bölüm 3"', 1500);
    });
    await dene('Sırala Dur haritaya dönüş: kaydırma sürerken dokunuş anında son bölüme (3) götürür', async () => {
      await tikla('#ssOyunBackBtn'); await aktif('ssHarita'); await T.uyu(120);
      await T.js('document.getElementById("ssPathWrap").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); 1');
      assert.strictEqual(await odak('#ssPathWrap', '#ssPathWrap .kt-vurgu'), 'ok'); await resim('sirala-harita');
    });
    await dene('ikinci şans penceresi oyunun renginde, iki düğme aynı boyda', async () => {
      await T.git('reklamTest=1'); await T.js('document.getElementById("cardKacis").click()'); await aktif('kacisMode'); await T.uyu(450);
      await T.js('Reklam.ikinciSans({ baslik: "Kalplerin bitti", metin: "Reklam izle, 1 kalple kaldığın yerden devam et." }), 1'); await T.uyu(450); await resim('ikinci-sans');
      const b = await T.js('[].map.call(document.querySelectorAll(".rk-btn"), function(e){ var r = e.getBoundingClientRect(); return [r.width, r.height]; })');
      assert.strictEqual(b.length, 2); assert.deepStrictEqual(b[0], b[1]);
      assert.strictEqual(await T.js('document.querySelector(".rk-ortu").style.getPropertyValue("--vurgu-rgb").trim()'), '94 224 143'); await T.js('Reklam.pencereKapat()');
    });
    await dene('konsol hatası yok', async () => assert.deepStrictEqual(T.hatalar, []));
  } finally { await T.kapat(); }
  console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
})().catch(e => { console.error(e); process.exit(1); });
