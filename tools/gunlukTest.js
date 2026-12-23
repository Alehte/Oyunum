// gunlukTest.js — günün görevi: seri / ödül / gün kuralları (js/gunluk.js çekirdeği) ve 728 günün tamamının çözücü doğrulaması
// (js/gunlukBolum.js). Tarayıcı gerekmez. Akış testi: tools/gunlukAkisTest.js.   Çalıştırma: node tools/gunlukTest.js
'use strict';
const assert = require('assert'), path = require('path'), fs = require('fs');
const G = require('../js/gunluk.js'), U = require('./gunlukUret.js'), coz = require('./kacisCozTest.js'), S0 = require('./suSiralaUret.js');
let gecti = 0;
function dene(ad, fn) { try { fn(); gecti++; console.log('  ok  ' + ad); } catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; } }
const D = (s) => { const m = /^(\d+)-(\d+)-(\d+)(?: (\d+):(\d+))?$/.exec(s); return new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 12), +(m[5] || 0)); };
const g0 = G.gunNo(D('2026-12-22'));

console.log('Gün ve seri kuralları');
dene('gün numarası yerel takvim günü; gece yarısında tam 1 artar', () => {
  assert.strictEqual(G.gunNo(D('2026-12-22 23:59')) + 1, G.gunNo(D('2026-12-23 00:00')));
  assert.strictEqual(G.gunNo(D('2026-12-22 00:00')), G.gunNo(D('2026-12-22 23:59')));
  assert.strictEqual(G.gunNo(D('2028-03-01')) - G.gunNo(D('2028-02-28')), 2, 'artık yıl');
  const t = G.gunTarihi(g0); assert.deepStrictEqual([t.yil, t.ay, t.gun, t.hafta], [2026, 11, 22, 2]);
  for (let i = 0; i < 800; i++) assert.strictEqual(G.gunNo(new Date(2026, 0, 1 + i, 3)), G.gunNo(new Date(2026, 0, 1)) + i);   // yaz saati geçişleri
});
const iki = (d, g, b) => { G.bitir(d, 'kacis', g, b === undefined ? g : b); return G.bitir(d, 'sirala', g, b === undefined ? g : b); };   // günün iki bölümü
dene('tek bölüm: saklanır ama ödül ve seri yok; ikisi bitince ödül + seri; tekrar oynama sayılmaz', () => {
  for (const [a, b] of [['kacis', 'sirala'], ['sirala', 'kacis']]) {
    const d = G.bosDurum();
    assert.deepStrictEqual(G.bitir(d, a, g0, g0), { yeni: true, odul: 0, bonus: 0, seri: 0, tam: false });
    assert.deepStrictEqual([d.gecmis[g0], d.sonGun, d.odulGun], [G.BIT[a], -1, -1]);
    assert.strictEqual(G.onar(JSON.parse(JSON.stringify(d))).gecmis[g0], G.BIT[a], 'yarım bölüm kayıttan geri gelir');
    assert.deepStrictEqual(G.bitir(d, a, g0, g0), { yeni: false, odul: 0, bonus: 0, seri: 0, tam: false });
    assert.deepStrictEqual(G.bitir(d, b, g0, g0), { yeni: true, odul: G.ODUL, bonus: 0, seri: 1, tam: true });
    assert.deepStrictEqual(G.bitir(d, b, g0, g0), { yeni: false, odul: 0, bonus: 0, seri: 1, tam: true });
  }
});
dene('yarım gün seriyi sürdürmez: ertesi gün hâlâ 1 den başlar', () => {
  const d = G.bosDurum(); iki(d, g0); G.bitir(d, 'kacis', g0 + 1, g0 + 1);
  assert.strictEqual(G.seriOku(d, g0 + 2), 0); assert.strictEqual(iki(d, g0 + 2).seri, 1);
});
dene('7 günlük seri: 7., 14., 21. günde bonus; kusursuz hafta = 1800 altın (bir Nadir tema)', () => {
  const d = G.bosDurum(); let top = 0;
  for (let i = 1; i <= 21; i++) { const s = iki(d, g0 + i); assert.strictEqual(s.bonus, i % 7 ? 0 : G.SERI_ODUL, 'gün ' + i); assert.strictEqual(s.odul, G.ODUL + s.bonus); if (i <= 7) top += s.odul; }
  assert.strictEqual(top, 1800);
  assert.deepStrictEqual([G.yol(0, false), G.yol(3, false), G.yol(6, false), G.yol(7, true), G.yol(7, false), G.yol(8, true)].map(y => [y.dolu, y.bugun]), [[0, 0], [3, 3], [6, 6], [7, 6], [0, 0], [1, 0]]);
});
dene('sürüm 1 göçü: kazanılmış seri kalır; bugün yarımken alınan eski ödül yeni ödülü engellemez, tam gün yeniden ödenmez', () => {
  const v1 = b => ({ surum: 1, sonGun: g0, seri: 5, enIyi: 9, odulGun: g0, gecmis: { [g0]: b, [g0 - 1]: 2 } });
  let d = G.onar(v1(1)); G.yariGoc(d, g0);
  let s = G.bitir(d, 'sirala', g0, g0); assert.deepStrictEqual([s.odul, s.seri, d.enIyi], [G.ODUL, 5, 9]);
  assert.strictEqual(iki(d, g0 + 1).seri, 6);
  d = G.onar(v1(3)); G.yariGoc(d, g0); assert.strictEqual(d.odulGun, g0); assert.strictEqual(G.bitir(d, 'kacis', g0, g0).odul, 0);
  d = G.onar(v1(1)); G.yariGoc(d, g0 + 1); assert.deepStrictEqual([d.odulGun, G.seriOku(d, g0 + 1)], [g0, 5], 'dünkü seri durur');
});
dene('kilit: iki eşik de geçilmeden kapalı; eşiği geçmiş eski kayıtta açık', () => {
  const P = (k, s) => ({ unlocked: k, ssAcik: s, kacisHearts: {}, ssYildiz: {} });
  assert.deepStrictEqual(G.kilit(P(1, 1)), { kacis: false, sirala: false, acik: false });
  assert.deepStrictEqual(G.kilit(P(G.ESIK.kacis, G.ESIK.sirala)), { kacis: false, sirala: false, acik: false }, 'bölüm açık ama geçilmemiş');
  assert.deepStrictEqual(G.kilit(P(G.ESIK.kacis + 1, 1)), { kacis: true, sirala: false, acik: false });
  assert.deepStrictEqual(G.kilit(P(G.ESIK.kacis + 1, G.ESIK.sirala + 1)), { kacis: true, sirala: true, acik: true });
  assert.strictEqual(G.kilit({ unlocked: 1, ssAcik: 1, kacisHearts: { 20: 1 }, ssYildiz: { 22: 3 } }).acik, true, 'yalnız kalp / yıldız kaydı');
  [null, undefined, {}, { unlocked: 'x', ssAcik: NaN }].forEach(p => assert.strictEqual(G.kilit(p).acik, false));
});
dene('seri: ardışık günlerde artar; bir gün atlanınca 1', () => {
  const d = G.bosDurum();
  iki(d, g0); iki(d, g0 + 1); assert.strictEqual(iki(d, g0 + 2).seri, 3);
  assert.strictEqual(G.seriOku(d, g0 + 3), 3, 'ertesi gün henüz oynanmadı: seri durur');
  assert.strictEqual(G.seriOku(d, g0 + 4), 0, 'bir gün atlandı');
  assert.strictEqual(iki(d, g0 + 4).seri, 1); assert.strictEqual(d.enIyi, 3);
});
dene('gece yarısı: 23:59 da başlayan bölüm başladığı güne sayılır, yeni günün görevi ve ödülü durur', () => {
  const d = G.bosDurum(); iki(d, g0 - 1); G.bitir(d, 'kacis', g0, g0);
  const s = G.bitir(d, 'sirala', g0, g0 + 1);
  assert.deepStrictEqual([s.yeni, s.odul, s.seri], [true, G.ODUL, 2]);
  assert.strictEqual(d.gecmis[g0 + 1], undefined);
  assert.deepStrictEqual([iki(d, g0 + 1).odul, d.seri], [G.ODUL, 3]);
});
dene('saat 1 gün geri: aynı gün ve eski gün yeniden ödenmez, seri artmaz', () => {
  const d = G.bosDurum(); iki(d, g0);
  assert.strictEqual(G.saatUyarla(d, g0 - 1), false);
  const s = iki(d, g0 - 1);
  assert.deepStrictEqual([s.odul, d.seri, d.odulGun], [0, 1, g0]);
  assert.strictEqual(G.bitir(d, 'sirala', g0, g0).odul, 0);
  assert.strictEqual(iki(d, g0 + 1).odul, G.ODUL);
});
dene('saat çok ileri kurulup düzeltilirse seri korunur; bugün ödül yok, yarın normal', () => {
  const d = G.bosDurum(); [0, 1, 2].forEach(i => iki(d, g0 + i));
  iki(d, g0 + 400); d.seri = 4;                        // ileri tarihte oynandı
  assert.strictEqual(G.saatUyarla(d, g0 + 3), true);
  assert.strictEqual(G.seriOku(d, g0 + 3), 4);
  assert.strictEqual(iki(d, g0 + 3).odul, 0);
  const s = iki(d, g0 + 4); assert.deepStrictEqual([s.odul, s.seri], [G.ODUL, 5]);
});
dene('ileri geri saat oyunu: bir güne en fazla bir ödül, toplam ödül <= ileri gidilen gün', () => {
  const d = G.bosDurum(); let top = 0, b = g0, ileri = 0; const r = S0.yukle().S.rngOlustur(7);
  for (let i = 0; i < 3000; i++) {
    const y = b + Math.floor(r() * 7) - 3; if (y > b) ileri += y - b; b = y;
    G.saatUyarla(d, b); const s = G.bitir(d, r() < .5 ? 'kacis' : 'sirala', b, b); top += (s.odul - s.bonus) / G.ODUL;
    assert.ok(top <= ileri + 1, 'adım ' + i);
  }
});
dene('saat bölüm sırasında 1 günden çok geri alındıysa görev sayılmaz', () => {
  const d = G.bosDurum(); assert.strictEqual(G.bitir(d, 'kacis', g0, g0 - 5).yeni, false); assert.deepStrictEqual(d, G.bosDurum());
});
dene('bozuk kayıt onarılır, geçerli alan korunur; eski günler budanır', () => {
  [null, 5, 'x', [], { seri: 'a', gecmis: 3 }].forEach(k => assert.deepStrictEqual(G.onar(k), G.bosDurum()));
  assert.deepStrictEqual(G.onar({ surum: 1, sonGun: 5, seri: 4, enIyi: 2, odulGun: 5, gecmis: { 5: 3, x: 1, 4: 9 } }), { surum: 2, sonGun: 5, seri: 4, enIyi: 4, odulGun: 5, gecmis: { 5: 3, 4: 1 } });
  const d = G.bosDurum(); for (let i = 0; i < 120; i++) iki(d, g0 + i);
  assert.ok(Object.keys(d.gecmis).length <= 36); assert.strictEqual(d.seri, 120);
});
dene('ait_progress e yazılmaz, yalnız kilit için okunur (kaynak denetimi)', () => {
  const m = fs.readFileSync(path.join(__dirname, '..', 'js', 'gunluk.js'), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/ait_progress|AppSaveProgress/.test(m)); assert.strictEqual((m.match(/AppProgress/g) || []).length, 1); assert.ok(/kilit\(global\.AppProgress\)/.test(m));
});

console.log('728 günün bölümleri');
const w = U.yukle(), B = w.GunlukBolum, L = B.CEVRIM; w.window = w;
dene('belirlenimli: ayrı yüklenen iki kopya aynı bölümleri verir; Math.random yok', () => {
  const w2 = U.yukle();
  [w, w2].forEach(x => { require('vm').runInContext('Math.random = function(){ throw new Error("Math.random"); }', x); });
  for (let g = g0; g < g0 + 60; g++) {
    assert.strictEqual(JSON.stringify(B.kacis(g)), JSON.stringify(w2.GunlukBolum.kacis(g)));
    assert.strictEqual(JSON.stringify(B.sirala(g)), JSON.stringify(w2.GunlukBolum.sirala(g)));
  }
});
dene('eşikler: günlük bölümlerdeki her mekanik eşikte ya da öncesinde görülmüş', () => {
  const N = coz.yukle(path.join(__dirname, '..', 'js', 'bolumler.js')).slice(0, G.ESIK.kacis), S = w.SuSirala, gor = { boy: 0, D: 0, tuzak: 0 };
  N.forEach(b => { const o = coz.analiz(b); gor.D = Math.max(gor.D, o.D); gor.tuzak = Math.max(gor.tuzak, o.tuzak); b.snakes.forEach(y => { gor.boy = Math.max(gor.boy, y.cells.length); }); });
  B.KACIS_HAFTA.forEach((h, i) => { assert.ok(h.D <= gor.D, 'zincir ' + i); assert.ok(Math.max(...h.boy.map(x => x[0])) <= gor.boy, 'boy ' + i); });
  const boy = new Set(); let perde = false, renk = 0;
  for (let n = 1; n <= G.ESIK.sirala; n++) { const p = S.bolumProfili(n); p.kapasiteAgirlik.forEach((a, i) => { if (a) boy.add(i); }); if (p.gizliTup) perde = true; renk = Math.max(renk, p.renk); }
  B.SIRALA_HAFTA.forEach(h => { h.kap.forEach((a, i) => { if (a) assert.ok(boy.has(i), 'şişe boyu ' + i); }); if (h.perde) assert.ok(perde); assert.ok(h.renk <= renk); });
  const once = new Set(); for (let n = 1; n < G.ESIK.sirala; n++) S.bolumProfili(n).kapasiteAgirlik.forEach((a, i) => { if (a) once.add(i); });
  assert.ok(!once.has(2), 'eşik gereğinden geç değil: 5 lik şişe tam eşik bölümünde tanıtılıyor');
});
const Z = [], zor = b => coz.zorluk(coz.analiz(b));
dene('Kaçış: her gün çözülebilir (3 kalp, kayıpsız), geçerli, ölçü haftanın gününe uygun', () => {
  const pal = Array.from(w.KACIS_PALET);
  for (let g = g0; g < g0 + L; g++) {
    const b = JSON.parse(JSON.stringify(B.kacis(g)));
    assert.ok(U.kacisUygun(b, B.kacisAyar(g)), 'gün ' + g);
    assert.deepStrictEqual(coz.gecerlilik(b, pal), [], 'gün ' + g);
    Z.push(zor(b));
  }
});
dene('Kaçış zorluğu orta: normal 25-50. bölüm aralığında', () => {
  const N = coz.yukle(path.join(__dirname, '..', 'js', 'bolumler.js')), alt = zor(N[19]), ust = zor(N[49]);
  assert.ok(Math.min(...Z) >= alt * .9 && Math.max(...Z) <= ust, Math.min(...Z) + '-' + Math.max(...Z) + ' / ' + alt + '-' + ust);
});
const uz = [];
dene('Sırala Dur: her gün çözülebilir, en kısa çözüm ve tuzak orta bantta, bütçe tabloyla aynı', () => {
  for (let g = g0; g < g0 + L; g++) {
    const b = B.sirala(g), u = U.siralaUygun(w, b);
    assert.ok(u, 'gün ' + g); uz.push(u.enKisa);
    assert.strictEqual(b.cozumHamle, S0.butce(u.enKisa), 'gün ' + g); assert.strictEqual(b.tuzakOrani, u.tuzak);
  }
});
dene('728 gün birbirinden farklı', () => {
  const k = new Set(), s = new Set();
  for (let g = 0; g < L; g++) { k.add(JSON.stringify(B.kacis(g).snakes.map(x => x.cells))); s.add(JSON.stringify(B.sirala(g).tupler)); }
  assert.deepStrictEqual([k.size, s.size], [L, L]);
});
console.log('  Kaçış Z ' + Math.min(...Z) + '-' + Math.max(...Z) + ' | Sırala en kısa çözüm ' + Math.min(...uz) + '-' + Math.max(...uz) + ' hamle');
console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
