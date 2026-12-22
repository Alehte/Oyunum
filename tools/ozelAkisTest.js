// ozelAkisTest.js — Sırala Dur özel, gerçek sayfa: bölüm sonuna kadar oynama ve SON HAMLE SÜRERKEN çıkış (kazanım yazılır, eski
// animasyon yeni bölüme işlemez). Tek headless Chrome.  node tools/ozelAkisTest.js
'use strict';
const assert = require('assert');
// çözüm yolunu dokunarak oynar; son hamleden sonra beklemez (cikis: true) ya da kutlamayı bekler
const OYNA = (no, cikis) => `(async function(){ var u = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }, L = SuSiralaOzel.cozumYolu(SuSiralaOzel.OzelOyunOlustur(${no}).durum);
  var bos = async function(){ for (var i = 0; i < 80 && document.querySelector('#ssoSahne .ss-dokuyor, #ssoSahne .bat, #ssoSahne .cik'); i++) await u(50); await u(60); };
  for (var i = 0; i < L.length; i++) { var h = L[i]; await bos();
    if (h.b === -1) document.querySelector('#ssoKaplar .sso-karistir[data-i="' + h.a + '"]').click();
    else { document.querySelector('#ssoSiseler .ss-tup[data-i="' + h.a + '"]').click(); (document.querySelector('#ssoSiseler .ss-tup[data-i="' + h.b + '"]') || document.querySelector('#ssoKaplar .sso-kap[data-i="' + h.b + '"]')).click(); } }
  if (${cikis}) return L.length; for (var k = 0; k < 60 && !document.getElementById('ssoSonuc').classList.contains('show'); k++) await u(50);
  return document.getElementById('ssoSonuc').classList.contains('show') ? L.length : 0; })()`;
(async () => {
  const T = await require('./tarayici.js').ac({ port: 9497 });
  if (!T) { console.log('ATLANDI (Chrome yok)'); return; }
  let gecti = 0;
  const dene = async (ad, fn) => { try { await fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; } };
  const aktif = a => T.bekle(`AppEkran.aktif() === '${a}'`), kayit = () => T.js('(function(){ var p = JSON.parse(localStorage.getItem("ait_progress")); return { acik: p.ssoAcik, y: p.ssoYildiz, altin: p.gold }; })()');
  const ac = async no => { await T.js(`SuSiralaOzelOyun.bolumBaslat(${no}), 1`); await aktif('ssoOyun'); await T.uyu(500); await T.uyu(2600); await T.js('document.querySelectorAll("#screen-susirala-ozeloyun .sso-dg-btn").forEach(function(e){ e.click(); }), 1'); await T.uyu(200); };
  try {
    await T.git();
    await T.js('localStorage.setItem("ait_progress", JSON.stringify(Object.assign(AppKayitGoc.varsayilan(), { gold: 100, ssAcik: 60, ssoAcik: 5 }))); 1'); await T.yenile();
    await T.js('document.getElementById("cardSuSirala").click(), 1'); await aktif('ssMod'); await T.uyu(450); await T.js('document.getElementById("ssModeOzel").click(), 1'); await aktif('ssoHarita'); await T.uyu(450);
    await dene('bölüm 5 dokunarak biter: kutlama, kayıt ve altın bir kez', async () => {
      await ac(5); assert.ok(await T.js(OYNA(5, false)) > 0, 'kutlama açılmadı'); const k = await kayit();
      assert.strictEqual(k.acik, 6); assert.ok(k.y[5] >= 1); assert.strictEqual(k.altin, 100 + 15 * k.y[5]);
      await T.js('document.getElementById("ssoOyunBackBtn").click(), 1'); await aktif('ssoHarita'); await T.uyu(500); assert.deepStrictEqual(await kayit(), k, 'çıkışta ikinci kez yazılmadı');
    });
    await dene('bölüm 6: son hamle sürerken geri, hemen başka bölüm: kazanım yazıldı, harita güncel, yeni bölüm bozulmadı', async () => {
      const once = await kayit(); await ac(6); await T.js(OYNA(6, true)); await T.js('document.getElementById("ssoOyunBackBtn").click(), 1'); await aktif('ssoHarita');
      const k = await kayit(); assert.strictEqual(k.acik, 7, 'bölüm 7 açıldı'); assert.ok(k.y[6] >= 1); assert.ok(k.altin > once.altin);
      assert.ok(!(await T.js('document.querySelectorAll("#ssoHaritaIzgara .sso-node")[6].disabled')), 'haritada 7 açık');
      await T.js('SuSiralaOzelOyun.bolumBaslat(7), 1'); await aktif('ssoOyun'); const cizim = await T.js('document.getElementById("ssoSiseler").innerText + document.querySelectorAll("#ssoSiseler .ss-sivi").length + "/" + document.querySelectorAll("#ssoKaplar .sso-sivilar > *").length');
      await T.uyu(3000); assert.strictEqual(await T.js('document.getElementById("ssoSiseler").innerText + document.querySelectorAll("#ssoSiseler .ss-sivi").length + "/" + document.querySelectorAll("#ssoKaplar .sso-sivilar > *").length'), cizim, 'eski hamle yeni tahtaya işlemedi');
      assert.ok(!(await T.js('document.getElementById("ssoSonuc").classList.contains("show")'))); assert.strictEqual((await kayit()).acik, 7);
    });
    assert.deepStrictEqual(T.hatalar, []); console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
  } finally { await T.kapat(); }
})().catch(e => { console.log('HATA ' + e.stack); process.exitCode = 1; });
