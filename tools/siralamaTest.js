// siralamaTest.js — Play Games sıralaması (js/siralamaAyar.js + js/siralama.js): kapalı durumlar, giriş, gönderim, akla yatkınlık.
// Calistirma:  node tools/siralamaTest.js        (Chrome gerekmez; sahte Capacitor köprüsü)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const oku = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
let gecti = 0; const kuyruk = [];
const dene = (ad, fn) => kuyruk.push([ad, fn]);
const bekle = () => new Promise(r => setTimeout(r, 5));

// o: { kimlik, yerel, girisli, girisSonucu, cevrimici, gonderimBozuk, depo, simdi }
function ortam(o) {
  o = Object.assign({ kimlik: true, yerel: true, girisli: true, girisSonucu: true, cevrimici: true, depo: {} }, o);
  const cagri = [], dinle = {}, dugme = oyun => ({ hidden: true, oyun, getAttribute: () => oyun, closest: s => (s === '[data-siralama]' ? dugme_[oyun] : null) });
  const dugme_ = {}; ['h2048', 'tempo', 'ates'].forEach(a => { dugme_[a] = dugme(a); });
  const satir = { hidden: true }, bag = { textContent: '', closest: s => (s === '#siralamaBtn' ? bag : null) };
  const P = {
    durum: () => { cagri.push(['durum']); return Promise.resolve({ girisli: o.girisli }); },
    giris: () => { cagri.push(['giris']); o.girisli = o.girisSonucu; return Promise.resolve({ girisli: o.girisli }); },
    gonder: a => { cagri.push(['gonder', a.tablo, a.puan]); return o.gonderimBozuk ? Promise.reject(new Error('ağ')) : Promise.resolve({ tamam: true }); },
    goster: a => { cagri.push(['goster', a.tablo || '']); return Promise.resolve({ tamam: true }); }
  };
  const nav = { onLine: o.cevrimici }, belge = { hidden: false, querySelectorAll: () => Object.values(dugme_), getElementById: i => (i === 'siralamaSatir' ? satir : i === 'siralamaBtn' ? bag : null),
    addEventListener: (t, f) => { dinle[t] = f; } };
  const win = { addEventListener: (t, f) => { dinle[t] = f; }, AppReset: [], AppStore: { get: (k, d) => (k in o.depo ? JSON.parse(o.depo[k]) : d), set: (k, v) => { o.depo[k] = JSON.stringify(v); }, del: k => { delete o.depo[k]; } } };
  if (o.yerel) win.Capacitor = { isNativePlatform: () => true, isPluginAvailable: () => !o.eklentiYok, Plugins: { Siralama: P } };
  let ayar = oku('js/siralamaAyar.js');
  if (o.kimlik) ayar = ayar.replace("UYGULAMA_ID = 'YAPISTIR_ID'", "UYGULAMA_ID = '123456789012'").replace("h2048: 'YAPISTIR_ID'", "h2048: 'CgkI_h2048'").replace("tempo: 'YAPISTIR_ID'", "tempo: 'CgkI_tempo'").replace("ates:  'YAPISTIR_ID'", "ates:  'CgkI_ates0'");
  const ctx = { window: win, document: belge, navigator: nav, Promise, Date, console };
  vm.createContext(ctx); vm.runInContext(ayar + '\n' + oku('js/siralama.js'), ctx);
  return { S: win.Siralama, win, cagri, dinle, dugme: dugme_, satir, bag, nav, depo: o.depo, o, gonderilen: () => cagri.filter(c => c[0] === 'gonder').map(c => c.slice(1)) };
}
const TAM = { h2048: { tahta: 5 }, tempo: { hamle: 60 }, ates: { sure: 90 } };

[['kimlik boş', { kimlik: false }], ['web (Capacitor yok)', { yerel: false }], ['eklenti yok', { eklentiYok: true }]].forEach(([ad, o]) =>
  dene('kapalı: ' + ad + ' → köprüye çağrı yok, düğmeler ve Ayarlar satırı gizli, hata yok', async () => {
    const x = ortam(o); await bekle();
    assert.strictEqual(await x.S.gonder('h2048', 400, TAM.h2048), false); assert.strictEqual(await x.S.goster('h2048'), false); assert.strictEqual(await x.S.giris(), false);
    assert.deepStrictEqual(x.cagri, []); assert(Object.values(x.dugme).every(d => d.hidden)); assert.strictEqual(x.satir.hidden, true);
    assert.deepStrictEqual(Object.keys(x.dinle), [], 'dinleyici kurulmamalı'); assert.deepStrictEqual(x.depo, {});
  }));
dene('depodaki ayar: kimliklerin hepsi ya yer tutucu ya geçerli biçimde', () => {
  const w = {}; new Function('window', oku('js/siralamaAyar.js'))(w); const A = w.SiralamaAyar, k = oku('js/siralamaAyar.js');
  assert.deepStrictEqual(Array.from(A.OYUNLAR), ['h2048', 'tempo', 'ates']);
  if (/UYGULAMA_ID = 'YAPISTIR_ID'/.test(k)) assert.strictEqual(A.uygulamaId(), ''); else assert(/^\d{6,20}$/.test(A.uygulamaId()));
});
dene('giriş yapılmış: üç düğme görünür, puan doğru tabloya gider, bekleyen kayıt silinir', async () => {
  const x = ortam(); await bekle();
  assert(Object.values(x.dugme).every(d => !d.hidden)); assert.strictEqual(x.bag.textContent, 'Sıralama tabloları');
  await x.S.gonder('h2048', 1200, TAM.h2048); await x.S.gonder('tempo', 5130, TAM.tempo); await x.S.gonder('ates', 1777, TAM.ates);
  assert.deepStrictEqual(x.gonderilen(), [['CgkI_h2048', 1200], ['CgkI_tempo', 5130], ['CgkI_ates0', 1777]]); assert.deepStrictEqual(x.depo, {});
});
dene('giriş yok / reddedildi: düğmeler gizli, Ayarlar satırı görünür, puan bekler; giriş yapılınca gönderilir', async () => {
  const x = ortam({ girisli: false, girisSonucu: false }); await bekle();
  assert(Object.values(x.dugme).every(d => d.hidden)); assert.strictEqual(x.satir.hidden, false); assert.strictEqual(x.bag.textContent, 'Google Play Games ile bağlan');
  await x.S.gonder('tempo', 900, TAM.tempo); assert.strictEqual(await x.S.giris(), false); assert.deepStrictEqual(x.gonderilen(), []); assert(x.dugme.tempo.hidden);
  x.o.girisSonucu = true; assert.strictEqual(await x.S.giris(), true); assert.deepStrictEqual(x.gonderilen(), [['CgkI_tempo', 900]]); assert(!x.dugme.tempo.hidden);
});
dene('kendiliğinden giriş istenmez: açılışta yalnız durum sorulur', async () => { const x = ortam({ girisli: false }); await bekle(); assert.deepStrictEqual(x.cagri, [['durum']]); });
dene('çevrimdışı: düğmeler gizlenir, puan bekler, bağlanınca gider; en yüksek puan korunur', async () => {
  const x = ortam(); await bekle(); x.nav.onLine = false; x.dinle.offline(); assert(Object.values(x.dugme).every(d => d.hidden));
  await x.S.gonder('ates', 800, TAM.ates); await x.S.gonder('ates', 500, TAM.ates); assert.deepStrictEqual(x.gonderilen(), []);
  x.nav.onLine = true; await x.dinle.online(); await bekle(); assert.deepStrictEqual(x.gonderilen(), [['CgkI_ates0', 800]]); assert.deepStrictEqual(x.depo, {});
});
dene('gönderim hatası: oyun etkilenmez, puan aynı gün yeniden denenir; eski günün puanı atılır', async () => {
  const x = ortam({ gonderimBozuk: true }); await bekle(); await x.S.gonder('tempo', 700, TAM.tempo); assert(x.depo.ait_siralama, 'bekleyen yok');
  x.o.gonderimBozuk = false; await x.S.yenile(); assert.deepStrictEqual(x.gonderilen().length, 2); assert.deepStrictEqual(x.depo, {});
  const y = ortam({ depo: { ait_siralama: JSON.stringify({ tempo: { p: 9000, g: '2020-01-01' } }) } }); await bekle(); assert.deepStrictEqual(y.gonderilen(), []); assert.deepStrictEqual(y.depo, {});
});
dene('sıralama günü UTC-7 gece yarısı döner', () => { const x = ortam({ kimlik: false }); assert.strictEqual(x.S._gun(Date.UTC(2026, 11, 24, 6, 59)), '2026-12-23'); assert.strictEqual(x.S._gun(Date.UTC(2026, 11, 24, 7, 0)), '2026-12-24'); });
dene('imkânsız puanlar gönderilmez, gerçek koşular geçer', () => {
  const m = ortam({ kimlik: false }).S._makulMu;
  [['h2048', 0, 5], ['h2048', -4, 5], ['h2048', 10, 5], ['h2048', 400, 6], ['h2048', 4e7, 5], ['h2048', NaN, 5], ['h2048', '400', 5]].forEach(([o, p, t]) => assert.strictEqual(m(o, p, { tahta: t }), false, o + ' ' + p));
  assert.strictEqual(m('tempo', 90000, { hamle: 3 }), false); assert.strictEqual(m('tempo', 500, {}), false); assert.strictEqual(m('ates', 50000, { sure: 20 }), false); assert.strictEqual(m('ates', 12.5, { sure: 20 }), false); assert.strictEqual(m('baska', 4, {}), false);
  assert.strictEqual(m('h2048', 3932100, { tahta: 5 }), true); assert.strictEqual(m('tempo', 23000, { hamle: 1 }), true); assert.strictEqual(m('tempo', 180000, { hamle: 900 }), true); assert.strictEqual(m('ates', 30000, { sure: 600 }), true);
});
dene('gerçek çekirdek: Tempo botunun koşuları sınırın içinde', () => {
  const m = ortam({ kimlik: false }).S._makulMu, T = require('../js/tempoCekirdek.js');
  for (let t = 1; t <= 3; t++) {
    const o = new T.Oyun(T.rngOlustur(t)).basla();
    while (!o.bitti && o.hamle < 120) { const h = o.oneri(4)[0]; if (!h || !o.oyna(h.i, h.r, h.c)) break; assert(m('tempo', o.skor, { hamle: o.hamle }), 'skor ' + o.skor + ' hamle ' + o.hamle); }
    assert(o.hamle > 10, 'bot oynamadı');
  }
});
dene('gerçek çekirdek: Süzül\'de bütün toz ve kıvılcım x4 toplansa bile sınırın altında (Bölge 1 ve 5 başlangıcı)', () => {
  const AB = require('../js/atesBocegi.js'); let enCok = 0;
  [undefined, AB.bolgeBaslangic && AB.bolgeBaslangic(5)].forEach(bas => {
    const d = AB.oyunOlustur(3, bas), g = new Set(), m0 = d.mesafe; let toz = 0, kv = 0;
    for (let i = 0; i < 60 * 300; i++) { d.isik = 1; d.bitti = 0; d.y = 50; d.vy = 0; d.sersem = 0; d.zeminKoruma = 1; AB.adim(d, false); d.dilimler.forEach(s => { if (!g.has(s)) { g.add(s); toz += s.toz.length; kv += s.kivilcim ? 1 : 0; } }); }
    enCok = Math.max(enCok, ((d.mesafe - m0) / 4 + toz * 8 + kv * 200) / d.t);
  });
  console.log('       saniyede en çok ' + enCok.toFixed(1) + ' puan (sınır 100)'); assert(enCok > 15 && enCok < 80, String(enCok));
});
dene('oyun kodu: 2048 yalnız koşu sonunda / Yeniden başla\'da, tahta değişiminde değil; hepsi Siralama yoksa da çalışır', () => {
  const h = oku('js/hedef2048.js'), yeni = /function newGame\(\)\{[\s\S]*?\n    \}/.exec(h)[0];
  assert(!/siralamayaYolla|Siralama/.test(yeni), 'newGame tahta değişiminde de çağrılır; puan yanlış tahtaya yazılırdı');
  [h, oku('js/tempoKup.js'), oku('js/atesBocegiOyun.js')].forEach(k => { const n = (k.match(/window\.Siralama\.gonder/g) || []).length; assert.strictEqual(n, 1); assert(/if ?\(window\.Siralama/.test(k)); });
});
(async () => {
  console.log('Sıralama (Play Games köprüsü)');
  for (const [ad, fn] of kuyruk) { try { await fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + (e.stack || e).split('\n').slice(0, 3).join('\n       ')); process.exitCode = 1; } }
  console.log(gecti + ' test gecti');
})();
