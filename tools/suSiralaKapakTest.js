// suSiralaKapakTest.js — Sirala Dur (normal mod) kapak / kilit kurali dogrulamasi.
// Calistirma:  node tools/suSiralaKapakTest.js        (hata varsa cikis kodu 1)
//
// KURAL (js/suSirala.js kapaliMi): n = sisedeki adet, K = sise kapasitesi, T = o rengin
// bolumdeki toplam adedi. Kapak YALNIZ sise tek renkli, perdesiz ve n == K == T iken kapanir;
// kapali sise ne kaynak ne hedef olur. n == T < K: acik, icerik (daha kucuk) bos siseye alinabilir.
// n == K < T: renk bolunmek zorunda, kapanmaz. Bolum bitisi (kazanildiMi) kapaga bagli degil.
//
// OLCUTLER
// 1) n/K/T birlesimleri, kilit (kaynak / hedef reddi), gorev ornegi, perde, bitis, Geri Al.
// 2) Esdegerlik: eski kural (ayni cekirdek, acik kilit satiri cikarilmis; git'e bagli degil) ile yeni
//    kural 250 bolumun baslangicinda ve tohumlu rastgele oyunlarda ulasilan HER durumda ayni gecerli
//    hamle listesini verir. Kilit acikca yazildi ama hamle kumesi degismedi: hicbir bolumun
//    cozulebilirligi, en kisa cozumu, yildiz butcesi degismez, kilit yuzunden softlock olusmaz.
// 3) Cozucu taramasi: 250 bolumun baslangici cozucuyle cozulur (SuSirala.CozucuOlustur);
//    kapali sise iceren rastgele ara durumlarda kapali siseler sabit tutularak cozum aranir.
// 4) T > K: hicbir bolumde, hicbir sisenin almadigi (T > en buyuk K) renk yok; liste yazilir.
// 5) Ozel mod (renk karisimi) BILGI taramasi: kati kural (n == K == T + kilit) uygulansaydi kac
//    bolumun uretec cozum yolu kilide takilirdi. Bu bolum test olcutu degildir, yalniz rapor eder.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const KOK = path.join(__dirname, '..');

let gecti = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.message || e)); process.exitCode = 1; }
}

function cekirdek(kaynak) {
  const ctx = { window: {} };
  vm.createContext(ctx);
  vm.runInContext(kaynak, ctx);
  vm.runInContext(fs.readFileSync(path.join(KOK, 'js', 'suSiralaBolumler.js'), 'utf8'), ctx);
  return ctx.window.SuSirala;
}
const S = cekirdek(fs.readFileSync(path.join(KOK, 'js', 'suSirala.js'), 'utf8'));
// Eski kural: ayni cekirdek, yalniz acik kilit satiri cikarilmis (degisiklikten onceki hamleGecerliMi).
// Git'e bagli degil; satir bulunamazsa test HATA verir (sessizce atlanmaz).
const KILIT_SATIRI = '    if (renkTamam && kaynak.length === d.kaplar[a]) return false;\n';
const cekirdekMetin = fs.readFileSync(path.join(KOK, 'js', 'suSirala.js'), 'utf8').replace(/\r\n/g, '\n');
assert.ok(cekirdekMetin.indexOf(KILIT_SATIRI) >= 0, 'acik kilit satiri bulunamadi: eski kural kurulamiyor');
const ESKI = cekirdek(cekirdekMetin.replace(KILIT_SATIRI, ''));

const D = (tupler, kaplar, gizli) => ({ tupler, kaplar, gizli: gizli || tupler.map(() => 0) });
const M = 0, MOR = 1, K = 2, S2 = 3;   // renkler: mavi, mor, kirmizi, sari

console.log('1) n / K / T birlesimleri ve kilit');
dene('n == T < K (5\'likte 3 mavi, T 3): kapanmaz, kucuk bos siseye alinabilir', () => {
  const d = D([[M, M, M], [], [MOR, MOR, MOR, MOR]], [5, 3, 4]);
  assert.strictEqual(S.kapaliMi(d, 0), false);
  assert.strictEqual(S.hamleGecerliMi(d, 0, 1), true, '3\'luk bos siseye alinabilmeli');
  S.hamleUygula(d, 0, 1);
  assert.deepStrictEqual(d.tupler[1], [M, M, M]);
  assert.strictEqual(S.kapaliMi(d, 1), true, '3\'luk siseye gecince n == K == T: kapanir');
});
dene('n == T < K: ayni / buyuk bos siseye tasima eski kuralla yine yasak (dokme kurallari degismedi)', () => {
  const d = D([[M, M, M], [], []], [4, 4, 5]);
  assert.strictEqual(S.hamleGecerliMi(d, 0, 1), false);
  assert.strictEqual(S.hamleGecerliMi(d, 0, 2), false);
});
dene('n == K < T (3\'lukte 3 mor, T 5): kapanmaz, kaynak olabilir', () => {
  const d = D([[MOR, MOR, MOR], [MOR, MOR], []], [3, 5, 3]);
  assert.strictEqual(S.kapaliMi(d, 0), false);
  assert.strictEqual(S.hamleGecerliMi(d, 0, 1), true);
});
dene('n == K == T: kapanir; kaynak olamaz (bos, ayni renk ustu, buyuk sise)', () => {
  const d = D([[M, M, M], [], [], [K]], [3, 3, 5, 4]);
  assert.strictEqual(S.kapaliMi(d, 0), true);
  for (const b of [1, 2, 3]) assert.strictEqual(S.hamleGecerliMi(d, 0, b), false, 'hedef ' + b);
});
dene('kapali sise hedef olamaz', () => {
  const d = D([[M, M, M], [K, K], [K]], [3, 3, 3]);
  assert.strictEqual(S.kapaliMi(d, 0), true);
  assert.strictEqual(S.hamleGecerliMi(d, 1, 0), false);
  assert.strictEqual(S.hamleGecerliMi(d, 2, 0), false);
});
dene('n < K, n < T ve karisik sise: kapanmaz', () => {
  const d = D([[M, M], [M, K], [K, K]], [3, 3, 3]);
  for (let i = 0; i < 3; i++) assert.strictEqual(S.kapaliMi(d, i), false, 'sise ' + i);
  assert.strictEqual(S.kapaliMi(D([[], [M]], [3, 3]), 0), false, 'bos sise kapanmaz');
});
dene('perdeli sise n == K == T olsa bile kapanmaz (oyuncu goremiyor)', () => {
  const d = D([[M, M, M], [K, K, K]], [3, 3], [2, 0]);
  assert.strictEqual(S.kapaliMi(d, 0), false);
  assert.strictEqual(S.kapaliMi(d, 1), true);
});
dene('gorev ornegi: A 5\'lik 3 mavi, B 3\'luk 2 mor, C 3 mor, bos 3\'luk; mavi T 3, mor T 5', () => {
  // A(0) 5'lik, B(1) 3'luk, C(2) 3'luk, E(3) bos 3'luk. Mavi A'ya dokulmus durumda baslar.
  const d = D([[M, M, M], [MOR, MOR], [MOR, MOR, MOR], []], [5, 3, 3, 3]);
  assert.strictEqual(S.kapaliMi(d, 0), false, 'mavi 5\'likte: kapak kapanmamali');
  assert.strictEqual(S.kazanildiMi(d), false, 'mor iki sisede: bitmedi');
  assert.ok(S.hamleGecerliMi(d, 0, 3), 'mavi 3\'luk bos siseye dokulebilmeli');
  S.hamleUygula(d, 0, 3);
  assert.strictEqual(S.kapaliMi(d, 3), true, 'mavi 3\'lukte: kapanmali');
  for (let b = 0; b < 4; b++) if (b !== 3) {
    assert.strictEqual(S.hamleGecerliMi(d, 3, b), false, 'kapali mavi kaynak olamaz -> ' + b);
    assert.strictEqual(S.hamleGecerliMi(d, b, 3), false, 'kapali mavi hedef olamaz <- ' + b);
  }
  assert.ok(S.hamleGecerliMi(d, 1, 0)); S.hamleUygula(d, 1, 0);
  assert.ok(S.hamleGecerliMi(d, 2, 0)); S.hamleUygula(d, 2, 0);
  assert.deepStrictEqual(d.tupler[0], [MOR, MOR, MOR, MOR, MOR]);
  assert.strictEqual(S.kapaliMi(d, 0), true, '5 mor A\'da: kapanmali');
  assert.strictEqual(S.kazanildiMi(d), true);
});
dene('bitis kapaga bagli degil: 5\'likte 3 mavi (kapaksiz) iken de bolum biter', () => {
  const d = D([[M, M, M], [MOR, MOR, MOR], []], [5, 3, 3]);
  assert.strictEqual(S.kapaliMi(d, 0), false);
  assert.strictEqual(S.kazanildiMi(d), true);
});
dene('bitis: her sise tek renkli ama bir renk iki sisede -> bitmedi (mevcut kosul korunur)', () => {
  const d = D([[M, M], [M], [MOR, MOR, MOR]], [3, 3, 3]);
  assert.strictEqual(S.kazanildiMi(d), false);
});

console.log('2) Geri Al (oyun oturumu)');
dene('kapatan dokum geri alinca kapak kalkar, sise yeniden secilebilir / hedef olur', () => {
  const o = S.OyunOlustur(1);
  o.durum = D([[M, M, M], [MOR, MOR], [MOR, MOR, MOR], []], [5, 3, 3, 3]);
  const r = o.dok(0, 3);
  assert.ok(r && r.adet === 3);
  assert.strictEqual(S.kapaliMi(o.durum, 3), true);
  assert.strictEqual(o.dok(3, 0), null, 'kapali sise kaynak olamaz (oturum)');
  assert.ok(o.geriAl());
  assert.strictEqual(S.kapaliMi(o.durum, 3), false);
  assert.strictEqual(S.kapaliMi(o.durum, 0), false, 'mavi 5\'likte: yine acik');
  assert.ok(S.hamleGecerliMi(o.durum, 0, 3), 'geri aldiktan sonra ayni hamle yeniden yapilabilir');
});
dene('kapali durumdaki tahtaya geri donmek (Geri Al ile) kapagi ve kilidi geri getirir', () => {
  const o = S.OyunOlustur(1);
  o.durum = D([[M, M, M], [MOR, MOR], [MOR, MOR, MOR], [], []], [5, 3, 3, 3, 3]);
  o.dok(0, 3);           // mavi kapandi
  o.dok(1, 4);           // baska hamle
  assert.ok(o.geriAl());
  assert.strictEqual(S.kapaliMi(o.durum, 3), true);
  assert.strictEqual(S.hamleGecerliMi(o.durum, 3, 4), false);
});

console.log('3) Esdegerlik ve cozucu taramasi (250 bolum)');
const ozet = { durum: 0, kapaliDurum: 0, fark: 0, cozulmeyen: [], tasan: [], kapaliCozum: 0, kapaliCozumYok: [] };
function hamleImza(Sx, d) { return Sx.gecerliHamleler(d).map(h => h[0] + '>' + h[1]).join(' '); }
dene('her bolumde rastgele oyun boyunca eski ve yeni kural ayni hamle listesini verir', () => {
  const rng = S.rngOlustur(20261217);
  const farklar = [];
  for (let n = 1; n <= 250; n++) {
    const B = S.bolumUret(n);
    for (let oyunNo = 0; oyunNo < 12; oyunNo++) {
      const d = { tupler: B.tupler.map(t => t.slice()), kaplar: B.kaplar.slice(), gizli: B.gizli.slice() };
      for (let adim = 0; adim < 80; adim++) {
        ozet.durum++;
        let kapali = false;
        for (let i = 0; i < d.tupler.length; i++) if (S.kapaliMi(d, i)) kapali = true;
        if (kapali) ozet.kapaliDurum++;
        const yeni = hamleImza(S, d), eski = hamleImza(ESKI, d);
        if (yeni !== eski) { ozet.fark++; if (farklar.length < 5) farklar.push(n + ': ' + JSON.stringify(d.tupler)); }
        const H = S.gecerliHamleler(d);
        if (!H.length || S.kazanildiMi(d)) break;
        const h = H[Math.floor(rng() * H.length)];
        S.hamleUygula(d, h[0], h[1]);
      }
    }
  }
  assert.deepStrictEqual(farklar, [], 'eski / yeni hamle listesi farkli');
  assert.ok(ozet.kapaliDurum > 1000, 'rastgele oyunda kapali sise yeterince gorulmedi: test anlamsiz (' + ozet.kapaliDurum + ')');
});
dene('250 bolumun baslangici cozulebilir (yeni kuralla)', () => {
  for (let n = 1; n <= 250; n++) {
    const B = S.bolumUret(n);
    const c = S.CozucuOlustur(400000);
    const ok = c.cozulurMu(B);
    if (c.tastiMi()) ozet.tasan.push(n);
    else if (!ok) ozet.cozulmeyen.push(n);
  }
  assert.deepStrictEqual(ozet.cozulmeyen, [], 'cozulemeyen bolum');
});
dene('kapali sise iceren ara durumlar: cozulebilirlik eski kuralla ayni (kilit softlock uretmez)', () => {
  const rng = S.rngOlustur(4242);
  const yanlis = [];
  for (let n = 1; n <= 250; n += 5) {
    const B = S.bolumUret(n);
    const d = { tupler: B.tupler.map(t => t.slice()), kaplar: B.kaplar.slice(), gizli: B.gizli.map(() => 0) };
    for (let adim = 0; adim < 60; adim++) {
      let kapali = false;
      for (let i = 0; i < d.tupler.length; i++) if (S.kapaliMi(d, i)) kapali = true;
      if (kapali && !S.kazanildiMi(d)) {
        const cy = S.CozucuOlustur(150000), ce = ESKI.CozucuOlustur(150000);
        const y = cy.cozulurMu(d), e = ce.cozulurMu(d);
        if (!cy.tastiMi() && !ce.tastiMi()) {
          ozet.kapaliCozum++;
          if (y !== e) yanlis.push(n + '@' + adim);
          if (!y) ozet.kapaliCozumYok.push(n + '@' + adim);
        }
        break;
      }
      const H = S.gecerliHamleler(d);
      if (!H.length || S.kazanildiMi(d)) break;
      // kapanma olasiligini arttir: tam dolduran hamleleri one al
      let h = H[Math.floor(rng() * H.length)];
      for (const x of H) if (d.tupler[x[1]].length + 1 >= d.kaplar[x[1]] && rng() < 0.5) { h = x; break; }
      S.hamleUygula(d, h[0], h[1]);
    }
  }
  assert.deepStrictEqual(yanlis, []);
});
dene('T > K: her bolumde her rengi tamamen alabilen en az bir sise var', () => {
  const liste = [];
  for (let n = 1; n <= 250; n++) {
    const B = S.bolumUret(n), say = {};
    B.tupler.forEach(t => t.forEach(r => { say[r] = (say[r] || 0) + 1; }));
    const enBuyuk = Math.max.apply(null, B.kaplar);
    for (const r in say) if (say[r] > enBuyuk) liste.push(n + ':' + r + ' T' + say[r] + ' > K' + enBuyuk);
  }
  assert.deepStrictEqual(liste, []);
});
console.log('       tarama: ' + ozet.durum + ' durum (' + ozet.kapaliDurum + ' tanesinde kapali sise), hamle farki ' + ozet.fark +
  '; cozulemeyen bolum ' + ozet.cozulmeyen.length + ', cozucu siniri asilan ' + ozet.tasan.length +
  (ozet.tasan.length ? ' (' + ozet.tasan.join(',') + ')' : '') +
  '; kapali siseli ara durum ' + ozet.kapaliCozum + ' (cozumsuz ' + ozet.kapaliCozumYok.length + ', eski kuralla da ayni)');

console.log('4) Ozel mod (renk karisimi) bilgi taramasi — olcut degil');
(function () {
  const ctxO = { window: {} };
  vm.createContext(ctxO);
  vm.runInContext(fs.readFileSync(path.join(KOK, 'js', 'suSirala.js'), 'utf8'), ctxO);
  vm.runInContext(fs.readFileSync(path.join(KOK, 'js', 'suSiralaOzel.js'), 'utf8'), ctxO);
  const O = ctxO.window.SuSiralaOzel;
  const kl = d => ({ tupler: d.tupler.map(t => t.slice()), kaplar: d.kaplar, kapMi: d.kapMi, hedefler: d.hedefler });
  // Kati kural: normal sise tek renkli, n == K, ve o rengin TUM birimleri (kaplar dahil) burada
  function katiKapali(d, i) {
    if (d.kapMi[i]) return false;
    const t = d.tupler[i];
    if (!t.length || t.length !== d.kaplar[i]) return false;
    for (let k = 1; k < t.length; k++) if (t[k] !== t[0]) return false;
    for (let j = 0; j < d.tupler.length; j++) if (j !== i && d.tupler[j].indexOf(t[0]) >= 0) return false;
    return true;
  }
  function suankiKapak(d, i) {
    if (d.kapMi[i]) return false;
    const t = d.tupler[i];
    if (!t.length || t.length !== d.kaplar[i]) return false;
    for (let k = 1; k < t.length; k++) if (t[k] !== t[0]) return false;
    return true;
  }
  let takilan = 0, tutarsiz = 0;
  const ornek = [];
  for (let n = 1; n <= 100; n++) {
    const T = O.ozelTahtaKur(n, (n * 2246822519 + 7919) >>> 0);
    const d = kl(T), yol = [];
    for (let i = T.bozmaHamleleri.length - 1; i >= 0; i--) yol.push([T.bozmaHamleleri[i][0], T.bozmaHamleleri[i][1]]);
    for (let g = 0; g < T.hedefler.length; g++) { const kap = T.normalSayisi + g; yol.push([2 * g, kap], [2 * g + 1, kap], [kap, -1]); }
    let takildi = false, tut = false;
    for (const m of yol) {
      for (let i = 0; i < d.tupler.length; i++) if (suankiKapak(d, i) && !katiKapali(d, i)) tut = true;
      if (m[1] !== -1 && katiKapali(d, m[0])) { takildi = true; }
      O.hamleIsle(d, m[0], m[1]);
    }
    if (takildi) { takilan++; if (ornek.length < 10) ornek.push(n); }
    if (tut) tutarsiz++;
  }
  console.log('       100 ozel bolum: uretec cozum yolu kati kilide takilan ' + takilan + ' (ornek ' + ornek.join(',') +
    '); su anki kapagin "T > K" iken de kapandigi bolum ' + tutarsiz);
})();

console.log(gecti + ' test gecti' + (process.exitCode ? ' — HATA VAR' : ''));
