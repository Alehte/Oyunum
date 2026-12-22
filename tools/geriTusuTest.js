// geriTusuTest.js — telefonun geri tuşu (history.back) ve hızlı gezinme; gerçek sayfa, tek headless Chrome.  node tools/geriTusuTest.js
'use strict';
const assert = require('assert');
(async () => {
  const T = await require('./tarayici.js').ac({ port: 9496 });
  if (!T) { console.log('ATLANDI (Chrome yok)'); return; }
  let gecti = 0;
  const dene = async (ad, fn) => { try { await fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; } };
  const tikla = s => T.js(`document.querySelector(${JSON.stringify(s)}).click(), 1`), aktif = a => T.bekle(`AppEkran.aktif() === '${a}'`), geri = async () => { await T.js('history.back(), 1'); await T.uyu(450); };
  const sinif = (s, k) => T.js(`document.querySelector(${JSON.stringify(s)}).classList.contains('${k}')`), derin = () => T.js('history.length');
  try {
    await T.git();
    await T.js('localStorage.setItem("ait_progress", JSON.stringify(Object.assign(AppKayitGoc.varsayilan(), { unlocked: 60, gold: 9000, ssAcik: 60 }))); 1'); await T.yenile();
    await dene('ayarlar açıkken geri tuşu paneli kapatır, sayfadan çıkmaz; düğmeyle kapanınca fazladan geçmiş kaydı kalmaz', async () => {
      const sayfa = await T.js('window.__iz = Math.random()');
      await tikla('#settingsRow'); await T.uyu(300); assert.ok(await sinif('#sheet', 'show')); await geri();
      assert.ok(!(await sinif('#sheet', 'show'))); assert.strictEqual(await T.js('window.__iz'), sayfa, 'sayfa değişmedi');
      await tikla('#settingsRow'); await T.uyu(200); await tikla('#sheetBackdrop'); await T.uyu(300); assert.ok(!(await sinif('#sheet', 'show')));
      await tikla('#cardKacis'); await aktif('kacisMode'); await T.uyu(450); await geri(); assert.strictEqual(await T.js('AppEkran.aktif()'), 'home');
      assert.strictEqual(await T.js('history.state && history.state.s'), 'home', 'geçmiş ana ekran kaydında');
    });
    await dene('paneli kapatıp hemen oyuna girmek: her ekran bir geri tuşuyla kapanır', async () => {
      await tikla('#settingsRow'); await T.uyu(300); await T.js('document.getElementById("sheetBackdrop").click(); document.getElementById("cardSuSirala").click(); 1');
      await aktif('ssMod'); await T.uyu(500); await tikla('#ssModeNormal'); await aktif('ssHarita'); await T.uyu(450);
      await geri(); assert.strictEqual(await T.js('AppEkran.aktif()'), 'ssMod'); await geri(); assert.strictEqual(await T.js('AppEkran.aktif()'), 'home');
    });
    await dene('market sonuç kartı: geri tuşu önce kartı kapatır, sonra ana ekrana döner; ana ekrana kart taşınmaz', async () => {
      await tikla('#marketRow'); await aktif('market'); await T.uyu(700);
      await T.js('(function(){ var b = [].find.call(document.querySelectorAll("#mkGovde [data-eylem=al]"), function(e){ return !e.disabled; }); b.click(); })(), 1'); await T.uyu(300);
      assert.ok(await sinif('#mkSonuc', 'gorunur')); await geri();
      assert.ok(!(await sinif('#mkSonuc', 'gorunur'))); assert.strictEqual(await T.js('AppEkran.aktif()'), 'market'); await geri();
      assert.strictEqual(await T.js('AppEkran.aktif()'), 'home');
      await tikla('#marketRow'); await aktif('market'); await T.uyu(600);
      await T.js('(function(){ var b = [].find.call(document.querySelectorAll("#mkGovde [data-eylem=al]"), function(e){ return !e.disabled; }); if (b) b.click(); document.getElementById("marketBackBtn").click(); })(), 1');
      assert.ok(!(await sinif('#mkSonuc', 'gorunur'))); await T.uyu(450);
    });
    await dene('çift dokunuş: iki düğüme art arda dokununca ilk bölüm açılır, başlık ile tahta aynı', async () => {
      await tikla('#cardKacis'); await aktif('kacisMode'); await T.uyu(450); await tikla('#kcModeNormal'); await aktif('kacisLevels'); await T.uyu(450);
      await T.js('document.querySelector(".kc-node[data-level=\\"20\\"]").click(); document.querySelector(".kc-node[data-level=\\"30\\"]").click(); 1'); await T.uyu(700);
      assert.strictEqual(await T.js('document.getElementById("kcLevelTitle").textContent'), 'Bölüm 20');
      assert.strictEqual(await T.js('Kacis.yilanlar().length'), await T.js('BOLUMLER[19].snakes.length'));
    });
    await dene('tahta kurulmadan geri: harita açılır, bölüm yüklenmez, takılı gizli içerik kalmaz; yeniden girince tahta gelir', async () => {
      await geri(); await T.js('document.querySelector(".kc-node[data-level=\\"25\\"]").click(); document.getElementById("kc1BackBtn").click(); 1'); await T.uyu(700);
      assert.strictEqual(await T.js('AppEkran.aktif()'), 'kacisLevels'); assert.strictEqual(await T.js('document.querySelectorAll(".bekle").length'), 0);
      await T.js('document.querySelector(".kc-node[data-level=\\"25\\"]").click(), 1'); await T.uyu(700); assert.ok(await T.js('Kacis.yilanlar().length') > 5);
      assert.strictEqual(await T.js('getComputedStyle(document.querySelector("#screen-kacis-level1 .kc-board-wrap")).visibility'), 'visible');
    });
    await dene('Süzül: açılıştan hemen geri dönünce koşu başlamaz; yeniden girince tuval çizilir', async () => {
      await geri(); await geri(); await geri(); assert.strictEqual(await T.js('AppEkran.aktif()'), 'home');
      await tikla('#cardAtes'); await aktif('ates'); await T.uyu(700); await geri();
      await T.js('document.getElementById("cardAtes").click(); document.getElementById("atesBackBtn").click(); 1'); await T.uyu(500); assert.strictEqual(await T.js('AppEkran.aktif()'), 'home');
      await tikla('#cardAtes'); await T.uyu(700); assert.ok(await T.js('document.getElementById("abTuval").width') > 300); await geri();
    });
    await dene('oyun açılırken geri: geçiş beklenmez, ana ekran hemen etkin olur (ikinci geri oyun görünürken uygulamadan çıkarmaz)', async () => {
      await T.uyu(400); await tikla('#cardTempo'); await T.uyu(60); assert.strictEqual(await T.js('AppEkran.aktif()'), 'tempo');
      await T.js('history.back(), 1'); await T.uyu(80); assert.strictEqual(await T.js('AppEkran.aktif()'), 'home'); await T.uyu(400);
      assert.strictEqual(await T.js('document.querySelectorAll(".app-screen:not(.offstage)").length'), 1);
    });
    await dene('ilerlemeyi sıfırla: hızlı çift dokunuş silmez; yazı okunduktan sonraki ikinci dokunuş siler', async () => {
      const altin = () => T.js('AppProgress.gold'); await T.js('AppProgress.gold = 77; AppSaveProgress({ gold: 77 }); 1'); await tikla('#settingsRow'); await T.uyu(300);
      await tikla('#resetBtn'); await tikla('#resetBtn'); assert.strictEqual(await altin(), 77); await T.uyu(800); await tikla('#resetBtn'); assert.strictEqual(await altin(), 0);
      await geri();
    });
    assert.deepStrictEqual(T.hatalar, []);
    console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
  } finally { await T.kapat(); }
})().catch(e => { console.log('HATA ' + e.stack); process.exitCode = 1; });
