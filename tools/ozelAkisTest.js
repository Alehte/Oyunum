// ozelAkisTest.js — Sırala Dur özel, gerçek sayfa: bölüm sonuna kadar oynama ve SON HAMLE SÜRERKEN çıkış (kazanım yazılır, eski
// animasyon yeni bölüme işlemez), kutlama beklemesinde "Baştan başla". Ayrıca Kaçış? özel ızgarasında eski kaydın numaraları ve
// iki oyunun mod ekranında kilit simgesinin yazıya binmediği. Tek headless Chrome.  node tools/ozelAkisTest.js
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
// kilitli "Özel Bölümler" kartı: kilit simgesi ile yazı satırları arasındaki en küçük yatay boşluk (px)
const KILIT_BOSLUK = (kart, on) => `(function(){ var k = document.getElementById('${kart}').querySelector('.${on}-mode-lock').getBoundingClientRect(), en = 999;
  document.querySelectorAll('#${kart} .${on}-mode-text > *').forEach(function(e){ var r = document.createRange(); r.selectNodeContents(e); [].forEach.call(r.getClientRects(), function(s){ en = Math.min(en, k.left - s.right); }); });
  return k.width > 0 ? en : -999; })()`;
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
    await dene('bölüm 7: kutlama beklemesinde "Baştan başla": kazanım bir kez yazılır, bölüm sıfırlanır, kutlama gelmez', async () => {
      const once = await kayit(); await ac(7); await T.js(OYNA(7, true));
      // kayıt yazılır yazılmaz (kutlamadan önceki 240 ms içinde) düğmeye basılır
      const an = await T.js(`(async function(){ var d = document.getElementById('ssoBastanBtn'), s = document.getElementById('ssoSonuc'); for (var i = 0; i < 600; i++) { if (JSON.parse(localStorage.getItem('ait_progress')).ssoAcik === 8) { var r = { acikti: s.classList.contains('show'), pasif: d.disabled, hamle: document.getElementById('ssoHamle').textContent }; d.click(); r.sonra = document.getElementById('ssoHamle').textContent; return r; } await new Promise(function(r){ setTimeout(r, 10); }); } return null; })()`);
      assert.ok(an, 'kazanım yazılmadı'); assert.ok(!an.acikti && !an.pasif, 'kutlama beklemesinde basıldı'); assert.notStrictEqual(an.hamle, '0');
      assert.strictEqual(an.sonra, '0', 'bölüm sıfırlanmadı'); await T.uyu(2600);
      assert.ok(!(await T.js('document.getElementById("ssoSonuc").classList.contains("show")')), 'kutlama geldi'); assert.strictEqual(await T.js('document.getElementById("ssoLevelTitle").textContent'), 'Özel 7');
      const k = await kayit(); assert.strictEqual(k.acik, 8); assert.ok(k.y[7] >= 1); assert.strictEqual(k.altin, once.altin + 15 * k.y[7]);
      assert.ok(await T.js(OYNA(7, false)) > 0, 'yeniden kazanınca kutlama gelmedi'); assert.deepStrictEqual(await kayit(), k, 'ikinci kez ödenmedi');
    });
    await T.js('localStorage.setItem("ait_progress", JSON.stringify(Object.assign(AppKayitGoc.varsayilan(), { unlocked: 30, kacisHearts: { 20: 3, o1: 3, o2: 1, o5: 2 } }))); 1'); await T.yenile();
    await dene('Kaçış? özel: eski kayıtta geçilen numaralar (1, 2, 5) geçilmiş, sayaç 3 / 20', async () => {
      await T.js('document.getElementById("cardKacis").click(), 1'); await aktif('kacisMode'); await T.uyu(450);
      assert.strictEqual(await T.js('document.getElementById("kcModeOzelMeta").textContent'), '3 / 20 bölüm'); await T.js('document.getElementById("kcModeOzel").click(), 1'); await aktif('kacisOzel');
      assert.deepStrictEqual(await T.js('[].map.call(document.querySelectorAll("#kcOzelGrid .kc-ozel-card"), function(e){ return e.querySelector(".kc-ozel-done") ? Number(e.dataset.level) : 0; }).filter(Boolean)'), [1, 2, 5]);
    });
    await T.js('localStorage.clear(), 1'); await T.yenile();
    for (const [ad, ana, ekran, kartNo, on] of [['Kaçış?', 'cardKacis', 'kacisMode', 'kcModeOzel', 'kc'], ['Sırala Dur', 'cardSuSirala', 'ssMod', 'ssModeOzel', 'ss']]) {
      await T.js(`document.getElementById("${ana}").click(), 1`); await aktif(ekran); await T.uyu(450);
      await dene(ad + ' mod ekranı: kilit simgesi yazıya binmiyor (320, 360, 390)', async () => {
        for (const [g, y] of [[320, 568], [360, 640], [390, 844]]) { await T.boyut(g, y); await T.uyu(150); const b = await T.js(KILIT_BOSLUK(kartNo, on)); assert.ok(b >= 4, g + 'x' + y + ': boşluk ' + b.toFixed(1) + ' px'); }
      });
      await T.boyut(390, 844); await T.yenile();
    }
    assert.deepStrictEqual(T.hatalar, []); console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
  } finally { await T.kapat(); }
})().catch(e => { console.log('HATA ' + e.stack); process.exitCode = 1; });
