// efektTest.js — ortak efekt modulu (js/efekt.js) ve oyunlardaki rekor / hedef kutlamasi (docs/gorev-performans-efekt-suzul.md FAZ 2).
// Calistirma:  node tools/efektTest.js                 (birim denemeleri + headless Chrome entegrasyonu; Chrome yoksa ATLANDI)
//              node tools/efektTest.js --ekran DIZIN   (ek: uc kalite seviyesinde ekran goruntuleri DIZIN'e)
//              node tools/efektTest.js --birim         (yalniz birim denemeleri; Chrome gerekmez)
//              node tools/efektTest.js --yalniz "hafif:"  (yalniz adi eslesen headless denemeler)
// Birim (sahte pencere + gercek js/kalite.js): havuz ust siniri normal 120, "Efektleri azalt" (dusuk) 20 (Kalite.parcacikSayisi),
//   bitince rAF durur ve tuval gizlenir, dusuk kalitede ve azaltilmis harekette titreme yerine parlama, konfeti kisa/az, sayfa
//   gizlenince her sey biter, DPR tavani, Kalite yoksa varsayilan, efekt Math.random cagirmaz, kare dongusunde bellek ayirma yok,
//   rekorIzci (kosu basina 1, eski rekor 0 ise yok, ikinci sans sonrasi tekrar yok, kaldigi yerden devam), sonuc konfetisi oncelikli
//   (dusukte havuz doluyken > 0), renk tablosu tasinca canli parcacik rengi ayni, tuval olcusu efekt basinda / boyut degisince.
// Entegrasyon (gercek index.html, ?kalite=yuksek|dusuk): 2048 hedef karo kutlamasi (pencere zamani ayni), 2048 rekor ani (bir kez),
//   2048 kayip ekrani + ikinci sans teklifi (teklif acikken sonuc efekti yok; ayni oturumda devam: kosu basi rekor bellekte,
//   diskten devam / eski rekor 0: "Yeni Rekor!" yok), rekor ani + ayni hamlede kayip (sonuc konfetisi > 0), ekrandan cikinca efekt
//   biter, gecikmeli kutlama / teklif sonucu ekran disinda efekt baslatmaz (2048, Tempo, Suzul), Tempo rekor ani (titreme suruklemeyi kaydirmaz, bir kez),
//   Tempo oyun sonu (teklif sirasinda efekt yok, reddedince "Yeni Rekor!" + sayac), Suzul rekor ani + ikinci sans (tekrar yok) + sonuc,
//   efekt sirasinda Math.random cagrilmaz, tuval dokunmayi yutmaz.
// His (gorev-guncelleme-3 IS 5): birimde tablo (seviye -> parametre), kalite / azaltilmis hareket / ayar, cakisma ve ayni gorevde
//   birlesme, seviye 6 beklemesi, sallama / parlama kareleri, 2048 deger -> seviye; headless'ta 2048 128 / 1024 / 2048 kademeleri,
//   coklu birlesmede tek sallama, sallarken kaydirma (karo olcusu bozulmaz), hedef kutlamasi tek sallama (5x5, 6x6), "Efektleri azalt" anahtari.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), cp = require('child_process'), os = require('os'), http = require('http');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ARG = process.argv.slice(2);
const EKRAN = ARG.indexOf('--ekran') >= 0 ? ARG[ARG.indexOf('--ekran') + 1] : null;
const YALNIZ_BIRIM = ARG.indexOf('--birim') >= 0;
const SUZGEC = ARG.indexOf('--yalniz') >= 0 ? new RegExp(ARG[ARG.indexOf('--yalniz') + 1]) : null;   // --yalniz <regex>: yalniz adi eslesen headless denemeler

// ---------------------------------------------------------------
// BEKLEME YARDIMCILARI (headless entegrasyon testleri icin; yeni efekt testleri de bunlari KULLANMALI)
// Kural: sabit sleep(ms) ile "yeterince bekledim" denmez; yuk altinda (yavas makine, paralel surec) kirilir.
// bek = bekleciler(deger)   // deger: Runtime.evaluate sarmalayicisi (awaitPromise + returnByValue)
//   await bek.bekle(ifade, { zaman: 30000, aralik: 50, ad: 'okunur ad' })
//       Sayfada `ifade` (JS ifadesi) dogru olana kadar yoklar; dogru olur olmaz doner (basari gecikmez).
//       Zaman asiminda Error: hangi kosul (ad / ifade) ve SON okunan deger mesajda. Zaman asimlari cömert tutulur
//       (varsayilan 30 sn); yalniz "hic olmuyor" durumunu yakalar, hizi olcmez. Sayfa yenilenirken gecici hata yoklamada yutulur.
//   await bek.kare(n)
//       Sayfada n adet requestAnimationFrame karesi gecene kadar bekler (varsayilan 2). Duvar saati degil, tarayici karesi:
//       yuk altinda kare gec gelir, bekleme de orantili uzar. NEGATIF iddialar ("efekt baslamadi / tekrar yok") icin kullan:
//       once olmasi gereken olayin kendisini bekle() ile bekle (ornegin pencere acildi, skor degisti), sonra kare(3) ile
//       gecikmeli bir efektin baslamasina firsat ver, sonra "yok" iddiasini dene. Salt sure beklemek yok.
//   Olay gostergesi bulunamazsa test tarafinda gozlemci enjekte et (MutationObserver, document.getAnimations(), rAF sayaci)
//   ve bekle() onu okusun. Sabit sure yalniz kacinilmazsa ve nedeni yorumda yazilirsa kullanilir.
// ---------------------------------------------------------------
function bekleciler(deger) {
  async function bekle(ifade, o) {
    o = o || {};
    const zaman = o.zaman || 30000, aralik = o.aralik || 50, ad = o.ad || String(ifade).replace(/\s+/g, ' ').slice(0, 160);
    const t0 = Date.now();
    let son = '(hic okunamadi)';
    for (;;) {
      try {
        const r = await deger('(function(){ try { var v = (' + ifade + '); return { ok: !!v, s: (v !== null && typeof v === "object") ? JSON.stringify(v) : String(v) }; }' +
          ' catch (e) { return { ok: false, s: "istisna: " + e.message }; } })()');
        if (r.ok) return true;
        son = String(r.s).slice(0, 200);
      } catch (e) { son = 'degerlendirme hatasi: ' + String(e.message).slice(0, 200); }   // sayfa gecisi sirasinda gecici olabilir
      if (Date.now() - t0 >= zaman) throw new Error('BEKLEME ZAMAN ASIMI (' + zaman + ' ms): ' + ad + ' | son deger: ' + son);
      await sleep(aralik);                                                                 // yoklama araligi (kosul beklemesi; sabit bekleme degil)
    }
  }
  const kare = n => deger('new Promise(function(c){ var k = 0; requestAnimationFrame(function f(){ if (++k < ' + (n || 2) + ') requestAnimationFrame(f); else c(1); }); })');
  return { bekle, kare };
}

let gecti = 0, atlandi = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.stack || e)); process.exitCode = 1; }
}
async function deneA(ad, fn) {
  if (SUZGEC && !SUZGEC.test(ad)) return;
  try { await fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.stack || e)); process.exitCode = 1; }
}

const EFEKT = oku('js/efekt.js'), KALITE = oku('js/kalite.js'), CSS = oku('style.css');

// ---------------------------------------------------------------
// SAHTE PENCERE (efekt.js + istege bagli gercek kalite.js)
// o: { kalite: 'yuksek'|'dusuk'|null (null: Kalite yuklenmez), azalt: .phone.reduced-motion, telefonYok, mm: matchMedia sonucu }
// ---------------------------------------------------------------
function ortam(o) {
  o = o || {};
  const raf = [], anim = [], zaman = [], dinle = {}, wdinle = {}, boya = [];
  let rafNo = 0, simdi = 1000;
  function El(tag, sinif) {
    const s = new Set(sinif || []);
    const e = {
      tagName: tag, style: {}, children: [], textContent: '', attr: {},
      classList: { add: (...a) => a.forEach(x => s.add(x)), remove: (...a) => a.forEach(x => s.delete(x)), contains: x => s.has(x),
                   toggle: (x, f) => { if (f === undefined) f = !s.has(x); if (f) s.add(x); else s.delete(x); return f; } },
      _s: s,
      setAttribute(k, v) { this.attr[k] = v; },
      appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
      getBoundingClientRect: () => ({ left: 20, top: 40, width: 100, height: 50, right: 120, bottom: 90 }),
      animate(k, a) { anim.push({ el: e, k, a }); return { cancel() {} }; },
      clientWidth: 390, clientHeight: 844, clientLeft: 0, clientTop: 0
    };
    Object.defineProperty(e, 'className', { get: () => Array.from(s).join(' '), set: v => { s.clear(); String(v).split(/\s+/).filter(Boolean).forEach(x => s.add(x)); } });
    return e;
  }
  const cagri = { fillRect: 0, clearRect: 0, arc: 0, setTransform: 0 };
  const ctx = { setTransform() { cagri.setTransform++; }, clearRect() { cagri.clearRect++; }, fillRect() { cagri.fillRect++; },
                beginPath() {}, arc() { cagri.arc++; }, stroke() {}, globalAlpha: 1, fillStyle: '', strokeStyle: '', lineWidth: 1 };
  ctx.fillRect = function () { cagri.fillRect++; boya.push(this.fillStyle); };
  let tuval = null;
  const phone = El('div', o.azalt ? ['phone', 'reduced-motion'] : ['phone']);
  const body = El('body');
  const document = {
    hidden: false, readyState: 'complete', body,
    documentElement: { setAttribute() {}, removeAttribute() {} },
    querySelector: s => (s === '.phone' && !o.telefonYok ? phone : null),
    getElementById: () => null,
    createElement: t => { const e = El(t); if (t === 'canvas') { e.width = 300; e.height = 150; e.getContext = () => ctx; tuval = e; } return e; },
    addEventListener: (t, f) => { (dinle[t] = dinle[t] || []).push(f); },
    removeEventListener() {}
  };
  const w = {
    document, devicePixelRatio: 3, innerWidth: 390, innerHeight: 844,
    location: { protocol: 'http:', hostname: '127.0.0.1', search: o.kalite ? '?kalite=' + o.kalite : '' },
    navigator: { webdriver: true, hardwareConcurrency: 8, deviceMemory: 8, userAgent: 'Mozilla/5.0 Chrome/1' },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    matchMedia: () => ({ matches: !!o.mm }),
    addEventListener: (t, f) => { (wdinle[t] = wdinle[t] || []).push(f); }, dispatchEvent() { return true; },
    CustomEvent: function (ad, i) { this.type = ad; this.detail = i && i.detail; },
    requestAnimationFrame: f => { raf.push({ id: ++rafNo, f }); return rafNo; },
    cancelAnimationFrame: id => { const i = raf.findIndex(x => x.id === id); if (i >= 0) raf.splice(i, 1); },
    setTimeout: (f, ms) => { zaman.push({ f, t: simdi + (ms || 0) }); return zaman.length; }, clearTimeout() {},
    console, Float32Array, Float64Array, Uint8Array, JSON, Number, String, Date
  };
  w.window = w;
  vm.createContext(w);
  vm.runInContext('var __rasgele = 0; Math.random = (function(){ var s = 7; return function(){ __rasgele++; s = (s * 16807) % 2147483647; return s / 2147483647; }; })();', w);
  if (o.kalite) vm.runInContext(KALITE, w, { filename: 'kalite.js' });
  vm.runInContext(EFEKT, w, { filename: 'efekt.js' });
  const E = w.Efekt;
  return {
    w, E, El, anim, cagri, phone, tuval: () => tuval, dinle, boya,
    boyutDegis() { (wdinle.resize || []).forEach(f => f()); },
    rasgele: () => vm.runInContext('__rasgele', w),
    bekleyenRaf: () => raf.length,
    // bir kare: bekleyen rAF geri cagirmalari (ms sonra)
    kare(ms) { simdi += ms || 16; const L = raf.splice(0); L.forEach(x => x.f(simdi)); },
    // efekt bitene kadar kare; donus: kare sayisi
    bitir(enCok) { let k = 0; while (raf.length && k < (enCok || 1000)) { this.kare(16); k++; } return k; },
    zamanIlerlet(ms) { simdi += ms; zaman.filter(z => z.t <= simdi).forEach(z => { z.f(); z.t = Infinity; }); },
    gizle() { document.hidden = true; (dinle.visibilitychange || []).forEach(f => f()); }
  };
}

function govde(metin, ad) {
  const i = metin.indexOf('function ' + ad + '(');
  assert.ok(i >= 0, ad + ' bulunamadi');
  let j = metin.indexOf('{', i), d = 1, k = j + 1;
  while (d && k < metin.length) { if (metin[k] === '{') d++; else if (metin[k] === '}') d--; k++; }
  return metin.slice(j, k);
}

console.log('efekt modulu (js/efekt.js, birim)');

dene('havuz ust siniri: normal 120, "Efektleri azalt" 20 (istenen adet Kalite.parcacikSayisi ile kisilir)', () => {
  const T = { yuksek: 120, dusuk: 20 };
  Object.keys(T).forEach(s => {
    const o = ortam({ kalite: s });
    assert.strictEqual(o.w.Kalite.seviye(), s);
    o.E.konfeti({ adet: 500 }); o.E.patlama(50, 50, { adet: 500 });
    assert.strictEqual(o.E.durum().parcacik, T[s], s + ' tavan');
    assert.strictEqual(o.E.durum().tavan, T[s]);
    const b = ortam({ kalite: s });
    const n = b.E.konfeti({ adet: 90 });
    assert.strictEqual(n, Math.min(b.w.Kalite.parcacikSayisi(90), T[s]), s + ' konfeti 90 -> ' + n);
  });
  // tavan doluyken yeni efekt parcacik uretmez (bellek ayirmaz), mevcutlar bitince yine uretir
  const o = ortam({ kalite: 'dusuk' });
  o.E.konfeti({ adet: 500 });
  assert.strictEqual(o.E.konfeti({ adet: 10 }), 0);
  o.bitir();
  assert.ok(o.E.konfeti({ adet: 10 }) > 0);
});

dene('bitince rAF durur, tuval gizlenir ve temizlenir; sure 1.2-2 sn arasi (varsayilan 1,6 sn)', () => {
  const o = ortam({ kalite: 'yuksek' });
  o.E.konfeti();
  const t = o.tuval();
  assert.ok(t && t.classList.contains('acik'), 'tuval acik degil');
  assert.strictEqual(o.bekleyenRaf(), 1);
  const k = o.bitir();
  const sn = k * 16 / 1000;
  assert.ok(sn >= 1.0 && sn <= 2.0, 'sure ' + sn);
  assert.strictEqual(o.bekleyenRaf(), 0, 'rAF surekli');
  assert.strictEqual(o.E.durum().raf, false);
  assert.strictEqual(t.classList.contains('acik'), false, 'tuval gizlenmedi');
  assert.strictEqual(o.E.durum().parcacik, 0);
  // bos karede bir sey istenmez: ek kare yok
  o.kare(16); assert.strictEqual(o.bekleyenRaf(), 0);
  // tuval dokunmayi yutmaz
  assert.ok(/\.efekt-tuval\{[^}]*pointer-events:none[^}]*display:none/.test(CSS), '.efekt-tuval pointer-events:none / gizli degil');
  assert.ok(/\.efekt-tuval\.acik\{display:block;\}/.test(CSS));
});

dene('"Efektleri azalt" acikken titreme yerine tek parlama; normalde titreme yalniz transform (translate)', () => {
  ['yuksek', 'dusuk'].forEach(s => {
    const o = ortam({ kalite: s }), el = o.El('div');
    const sonuc = o.E.titre(el, 340, 5);
    if (s === 'dusuk') {
      assert.strictEqual(sonuc, 'parla', s);
      assert.strictEqual(o.anim.filter(a => a.el === el).length, 0, 'dusukte transform canlandi');
      assert.strictEqual(o.E.durum().parlama, true);
      o.bitir(); assert.strictEqual(o.E.durum().parlama, false); assert.strictEqual(o.bekleyenRaf(), 0);
    } else {
      assert.strictEqual(sonuc, 'titre', s);
      const a = o.anim.filter(x => x.el === el)[0];
      assert.ok(a && a.a.duration === 340, 'sure');
      a.k.forEach(kare => assert.deepStrictEqual(Object.keys(kare), ['transform'], 'yalniz transform'));
      assert.ok(a.k.every(kare => /^translate\(/.test(kare.transform)));
      assert.strictEqual(o.E.durum().parlama, false);
    }
  });
});

dene('azaltilmis hareket (.phone.reduced-motion ya da prefers-reduced-motion): parlama, konfeti az ve kisa, sayac aninda, baslik/nabiz yok', () => {
  [{ azalt: true }, { telefonYok: true, mm: true }].forEach(sec => {
    const o = ortam(Object.assign({ kalite: 'yuksek' }, sec)), el = o.El('div');
    assert.strictEqual(o.E.titre(el), 'parla');
    assert.strictEqual(o.anim.length, 0);
    o.bitir();
    const n = o.E.konfeti({ adet: 90, sure: 1800 });
    assert.ok(n > 0 && n <= 24, 'konfeti adet ' + n);
    const k = o.bitir();
    assert.ok(k * 16 <= 1000 + 32, 'konfeti suresi ' + (k * 16) + ' ms');
    const s = o.El('div');
    o.E.say(s, 1234, { onEk: 'Skorun: ' });
    assert.strictEqual(s.textContent, 'Skorun: 1234');
    assert.strictEqual(o.E.durum().sayac, 0);
    assert.strictEqual(o.E.baslik(el), false); assert.strictEqual(o.E.nabiz(el), false);
    assert.strictEqual(o.anim.length, 0);
  });
});

dene('dusukte konfeti kisa (en cok 1,1 sn); yuksekte istenen sure (1,8 sn)', () => {
  const y = ortam({ kalite: 'yuksek' }), d = ortam({ kalite: 'dusuk' });
  y.E.konfeti({ sure: 1800 }); d.E.konfeti({ sure: 1800 });
  const ky = y.bitir(), kd = d.bitir();
  assert.ok(ky * 16 > 1500 && ky * 16 <= 1800 + 32, 'yuksek ' + ky * 16);
  assert.ok(kd * 16 <= 1100 + 32, 'dusuk ' + kd * 16);
});

dene('sayac: textContent ile artar, son metin her yolda onEk + hedef; bitince sonra() bir kez', () => {
  const o = ortam({ kalite: 'yuksek' }), el = o.El('div');
  let sonra = 0;
  o.E.say(el, 5000, { onEk: 'Skorun: ', sure: 900, sonra: () => sonra++ });
  assert.strictEqual(el.textContent, 'Skorun: 0');
  for (let i = 0; i < 20; i++) o.kare(16);
  const ara = Number(el.textContent.replace('Skorun: ', ''));
  assert.ok(ara > 0 && ara < 5000, 'ara deger ' + el.textContent);
  o.bitir();
  assert.strictEqual(el.textContent, 'Skorun: 5000'); assert.strictEqual(sonra, 1);
  assert.strictEqual(o.bekleyenRaf(), 0);
});

dene('sayfa gizlenince her sey hemen biter: parcacik 0, rAF yok, tuval gizli, sayac son degerinde', () => {
  const o = ortam({ kalite: 'yuksek' }), el = o.El('div');
  o.E.konfeti(); o.E.patlama(10, 10); o.E.titre(o.El('div')); o.E.say(el, 77);
  o.kare(16); o.kare(16);
  o.gizle();
  const d = o.E.durum();
  assert.strictEqual(d.parcacik, 0); assert.strictEqual(d.halka, 0); assert.strictEqual(d.raf, false); assert.strictEqual(d.gorunur, false);
  assert.strictEqual(o.bekleyenRaf(), 0);
  assert.strictEqual(el.textContent, '77');
  assert.strictEqual(o.tuval().classList.contains('acik'), false);
});

dene('DPR Kalite.dprTavan ile sinirli (normal 2, hafif 1); Kalite yoksa normal varsayilir (tavan 120, DPR 2)', () => {
  [['yuksek', 780], ['dusuk', 390]].forEach(([s, g]) => {
    const o = ortam({ kalite: s }); o.E.konfeti();
    assert.strictEqual(o.tuval().width, g, s); assert.strictEqual(o.tuval().height, Math.round(844 * g / 390), s);
  });
  const o = ortam({ kalite: null });
  assert.strictEqual(o.w.Kalite, undefined);
  o.E.konfeti({ adet: 500 });
  assert.strictEqual(o.E.durum().parcacik, 120); assert.strictEqual(o.tuval().width, 780);
  assert.strictEqual(o.E.titre(o.El('div')), 'titre');
});

dene('efekt oyun rastgeleligini tuketmez: hicbir API ve kare Math.random cagirmaz (kaynakta da yok)', () => {
  ['yuksek', 'dusuk', null].forEach(s => {
    const o = ortam({ kalite: s }), el = o.El('div');
    o.E.konfeti(); o.E.konfeti({ adet: 300, renkler: ['#fff'] }); o.E.patlama(1, 2, { adet: 40, halka: true }); o.E.titre(el); o.E.parla(el);
    o.E.nabiz(el); o.E.baslik(el); o.E.say(el, 100); o.E.vurgu(el, o.El('div'), 'Rekor!', 1000);
    o.bitir(); o.E.rekorIzci(10, 0).kontrol(20);
    assert.strictEqual(o.rasgele(), 0, (s || 'Kalite yok') + ': Math.random cagrildi');
  });
  assert.ok(!/Math\.random/.test(EFEKT.replace(/\/\/.*$/gm, '')), 'efekt.js kodu Math.random iceriyor');
});

dene('kare dongusunde bellek ayirma yok (kare, ciz, sayacIlerlet: new / function / dizi / gradyan yok)', () => {
  ['kare', 'ciz', 'sayacIlerlet', 'sil', 'halkaSil'].forEach(f => {
    const g = govde(EFEKT, f);
    assert.ok(!/\bnew\s/.test(g), f + ': new');
    assert.ok(!/\bfunction\b/.test(g), f + ': closure');
    assert.ok(!/\[\s*\]|\[\s*[^\]\s]+\s*,/.test(g.replace(/\[[a-zA-Z_.+ *0-9()-]+\]/g, '')), f + ': dizi');
    assert.ok(!/create(Radial|Linear)Gradient|getBoundingClientRect|offset(Width|Height|Left|Top)/.test(g), f + ': gradyan / olcu okuma');
  });
  assert.ok(/new Float32Array\(HAVUZ \* ALAN\)/.test(EFEKT), 'havuz Float32Array degil');
});

dene('vurgu: etiket gecici "Rekor!", kutu .efekt-rekor; sure dolunca ya da vurguKaldir ile eski metin geri gelir', () => {
  const o = ortam({ kalite: 'yuksek' }), kutu = o.El('div'), et = o.El('div');
  et.textContent = 'Skor';
  o.E.vurgu(kutu, et, 'Rekor!', 1800);
  assert.strictEqual(et.textContent, 'Rekor!'); assert.ok(kutu.classList.contains('efekt-rekor'));
  o.zamanIlerlet(1800);
  assert.strictEqual(et.textContent, 'Skor'); assert.ok(!kutu.classList.contains('efekt-rekor'));
  o.E.vurgu(kutu, et, 'Rekor!', 1800); o.E.vurgu(kutu, et, 'Rekor!', 1800);   // iki kez ust uste: eski metin kaybolmaz
  o.E.vurguKaldir(kutu, et);
  assert.strictEqual(et.textContent, 'Skor');
});

dene('sonuc konfetisi oncelikli: dusukte havuz rekor aniyla doluyken (ayni hamlede kayip) en eski parcaciklar atilir, konfeti > 0, tavan asilmaz', () => {
  const o = ortam({ kalite: 'dusuk' });
  o.E.patlama(50, 50, { adet: 26 }); o.E.konfeti({ adet: 40, sure: 1300 });   // rekor ani (2048 / Tempo ile ayni adetler)
  assert.strictEqual(o.E.durum().parcacik, 20, 'havuz dolu degil');
  assert.strictEqual(o.E.konfeti({ adet: 100, sure: 1800 }), 0, 'onceliksiz konfeti eskisi gibi uretmez');
  const n = o.E.konfeti({ adet: 100, sure: 1800, oncelik: true });
  assert.ok(n > 0, 'sonuc konfetisi ' + n);
  assert.strictEqual(o.E.durum().parcacik, 20, 'tavan asildi');
  o.bitir(); assert.strictEqual(o.bekleyenRaf(), 0);
  // yuksekte havuz bos: oncelik bir sey silmez, adet ayni
  const y = ortam({ kalite: 'yuksek' }), y2 = ortam({ kalite: 'yuksek' });
  assert.strictEqual(y.E.konfeti({ adet: 100, oncelik: true }), y2.E.konfeti({ adet: 100 }));
});

dene('renk tablosu tasinca canli parcacigin rengi degismez (40 farkli renkli efekt ust uste); bos yuva yeniden kullanilir', () => {
  const o = ortam({ kalite: 'yuksek' });
  o.E.konfeti({ adet: 5, sure: 1800, renkler: ['#111111'] });
  for (let i = 0; i < 40; i++) o.E.patlama(100, 100, { adet: 1, halka: false, renkler: ['#' + (0x200000 + i * 4099).toString(16)] });
  o.boya.length = 0; o.kare(16);
  assert.ok(o.boya.filter(x => x === '#111111').length >= 5, 'konfeti rengi degisti: ' + o.boya.filter(x => x === '#111111').length);
  for (let k = 0; k < 62; k++) o.kare(16);                       // kivilcimlar biter (en cok 0,9 sn), konfeti surer (en az 1,26 sn)
  const d = o.E.durum(); assert.strictEqual(d.parcacik, 5, JSON.stringify(d));
  o.E.patlama(100, 100, { adet: 2, halka: false, renkler: ['#ABCDEF'] });
  o.boya.length = 0; o.kare(16);
  assert.strictEqual(o.boya.filter(x => x === '#111111').length, 5);
  assert.strictEqual(o.boya.filter(x => x === '#ABCDEF').length, 2, 'bos yuva kullanilmadi');
  // ayni renk ayni yuva: tekrar eden renk tabloyu doldurmaz
  const t = ortam({ kalite: 'yuksek' });
  for (let i = 0; i < 100; i++) t.E.patlama(10, 10, { adet: 1, halka: false, renkler: ['#222222', '#333333'] });
  t.boya.length = 0; t.kare(16);
  assert.ok(t.boya.length > 0 && t.boya.every(x => x === '#222222' || x === '#333333'), Array.from(new Set(t.boya)).join(','));
});

dene('tuval olcusu her efekt basinda okunur; efekt suruyorken pencere boyutu degisirse guncellenir', () => {
  const o = ortam({ kalite: 'yuksek' });
  o.E.konfeti();
  assert.deepStrictEqual([o.tuval().width, o.tuval().height], [780, 1688]);
  o.phone.clientWidth = 500;                                      // olcu degisti, efekt suruyor: yeni efekt yeni olcuyu okur
  o.E.patlama(10, 10, { adet: 4 });
  assert.deepStrictEqual([o.tuval().width, o.tuval().height], [1000, 1688]);
  o.phone.clientHeight = 600; o.boyutDegis();                     // efekt suruyor, pencere boyutu degisti
  assert.deepStrictEqual([o.tuval().width, o.tuval().height], [1000, 1200]);
  assert.strictEqual(o.E.durum().gorunur, true);
  o.kare(16); assert.ok(o.cagri.fillRect > 0);
  o.bitir();
  o.phone.clientWidth = 390; o.boyutDegis();                      // efekt yokken bir sey yapilmaz
  assert.strictEqual(o.tuval().width, 1000);
  o.E.konfeti();
  assert.deepStrictEqual([o.tuval().width, o.tuval().height], [780, 1200]);
});

dene('rekorIzci: kosu basina 1 kez, eski rekor 0 ise hic, ikinci sans (ayni izci) sonrasi tekrar yok, kaldigi yerden devam', () => {
  const E = ortam({ kalite: 'yuksek' }).E;
  let iz = E.rekorIzci(100, 0);
  assert.deepStrictEqual([50, 100, 101, 150, 400].map(s => iz.kontrol(s)), [false, false, true, false, false]);
  assert.strictEqual(iz.tetiklendi, true);
  // ikinci sans: kosu surer, ayni izci -> skor artsa da tekrar yok
  assert.strictEqual(iz.kontrol(1000), false);
  // yeni kosu: yeni izci, eski rekor artik 400 (kosu basinda okunan)
  iz = E.rekorIzci(400, 0);
  assert.strictEqual(iz.kontrol(300), false); assert.strictEqual(iz.kontrol(401), true);
  // ilk oyun (eski rekor 0): hic tetiklenmez
  iz = E.rekorIzci(0, 0);
  assert.deepStrictEqual([1, 10, 1e6].map(s => iz.kontrol(s)), [false, false, false]);
  assert.strictEqual(iz.tetiklendi, false);
  // kaldigi yerden devam: skor eski rekoru zaten asmis -> tetiklenmis baslar
  iz = E.rekorIzci(100, 150);
  assert.strictEqual(iz.tetiklendi, true); assert.strictEqual(iz.kontrol(200), false);
  iz = E.rekorIzci(100, 90);
  assert.strictEqual(iz.tetiklendi, false); assert.strictEqual(iz.kontrol(101), true);
  iz = E.rekorIzci(100, 0); iz.isaretle(); assert.strictEqual(iz.kontrol(500), false);
});

dene('oyunlar efekti yalniz window.Efekt varsa cagirir; efekt.js uc oyunda yuklenir ve sw OYUNLAR icinde', () => {
  const core = oku('js/core.js'), sw = oku('sw.js');
  ['h2048', 'tempo', 'ates'].forEach(a => assert.ok(new RegExp(a + ":\\s*\\['js/efekt\\.js'").test(core), a + ' efekt.js yuklemiyor'));
  assert.ok(/var OYUNLAR = \[[\s\S]*'js\/efekt\.js'[\s\S]*\];/.test(sw));
  [['js/hedef2048.js', 3], ['js/tempoKup.js', 2], ['js/atesBocegiOyun.js', 2]].forEach(([f]) => {
    const m = oku(f);
    assert.ok(/window\.Efekt \? window\.Efekt\.rekorIzci\(/.test(m), f + ': rekorIzci korumasiz');
    // Efekt kullanan her fonksiyon once E'yi denetler
    assert.ok(!/[^.\w]Efekt\.(konfeti|patlama|titre|say|vurgu|baslik)\(/.test(m.replace(/window\.Efekt\./g, '')), f + ': korumasiz Efekt cagrisi');
  });
  assert.ok(/id="overlayRekor" hidden/.test(oku('index.html')), '2048 kayip ekraninda gizli "Yeni Rekor!" basligi yok');
});

// ---------------------------------------------------------------
// HIS (sallama + parlama; docs/gorev-guncelleme-3.md IS 5) — saf fonksiyonlar ve sahte pencerede akis
// ---------------------------------------------------------------
console.log('his sistemi (js/efekt.js, birim)');
// sahte pencere + elle ilerleyen performance.now (efekt.js zamani cagri aninda okur)
function hisOrtam(o) {
  const x = ortam(o); let T = 5000;
  x.w.performance = { now: () => T };
  x.ilerle = ms => { T += ms; };
  x.sallamalar = el => x.anim.filter(a => a.el === el);
  x.parlamalar = () => x.anim.filter(a => a.el.className.split(' ').indexOf('efekt-his') >= 0);
  return x;
}
const TABLO = { genlik: [0, 1.5, 3, 5, 8, 12, 18], sure: [0, 180, 240, 300, 380, 480, 650], parlama: [0, 0.04, 0.07, 0.10, 0.15, 0.22, 0.35] };

dene('his tablosu tek yerde (Efekt.HIS, 0-6; seviye 5 dahil): seviye -> genlik / sure / parlama; seviye 6 kayma + %1-2 olcek; genlik ekran genisligine gore', () => {
  const E = ortam({ kalite: 'yuksek' }).E;
  assert.strictEqual(E.HIS.length, 7);
  ['genlik', 'sure', 'parlama'].forEach(k => assert.strictEqual(JSON.stringify(E.HIS.map(s => s[k])), JSON.stringify(TABLO[k]), k));
  for (let s = 0; s <= 6; s++) {
    const p = E._hisParam(s, { kalite: 'yuksek', genislik: 390 });
    assert.strictEqual(p.seviye, s);
    assert.strictEqual(p.genlik, TABLO.genlik[s], 'genlik ' + s); assert.strictEqual(p.sure, TABLO.sure[s]); assert.strictEqual(p.parlama, TABLO.parlama[s]);
    assert.strictEqual(p.sallama, s > 0, 'sallama ' + s);
    assert.strictEqual(p.kayma > 0, s === 6, 'kayma ' + s);
    assert.ok(s === 6 ? p.olcek >= 0.01 && p.olcek <= 0.02 : p.olcek === 0, 'olcek ' + s + ': ' + p.olcek);
    assert.strictEqual(p.bekleme, s === 6 ? 600 : 0);
  }
  // gorunum birimi: genislikle orantili (0,8-1,6 kat)
  assert.strictEqual(E._hisParam(6, { kalite: 'yuksek', genislik: 585 }).genlik, 27);
  assert.strictEqual(E._hisParam(6, { kalite: 'yuksek', genislik: 1200 }).genlik, 18 * 1.6);
  assert.strictEqual(E._hisParam(6, { kalite: 'yuksek', genislik: 200 }).genlik, 18 * 0.8);
  // aralik disi seviye kirpilir
  assert.strictEqual(E._hisParam(9, { kalite: 'yuksek', genislik: 390 }).seviye, 6);
  assert.strictEqual(E._hisParam(-2, { kalite: 'yuksek', genislik: 390 }).parlama, 0);
});

dene('his "Efektleri azalt" / erisilebilirlik (saf): hafif (dusuk) ve azaltilmis hareket yalniz parlama, normal tam; azaltilmis harekette parlama dusuk', () => {
  const E = ortam({ kalite: 'yuksek' }).E;
  for (let s = 1; s <= 6; s++) {
    const y = E._hisParam(s, { kalite: 'yuksek', genislik: 390 }),
      d = E._hisParam(s, { kalite: 'dusuk', genislik: 390 }), az = E._hisParam(s, { kalite: 'yuksek', az: true, genislik: 390 });
    assert.ok(y.sallama && y.genlik === TABLO.genlik[s], 'normal tam: ' + s);
    [d, az].forEach((p, i) => { assert.strictEqual(p.sallama, false, ['dusuk', 'az'][i] + ' ' + s); assert.strictEqual(p.genlik, 0); assert.strictEqual(p.olcek, 0); assert.strictEqual(p.kayma, 0); });
    assert.strictEqual(d.parlama, y.parlama, 'dusukte parlama tam');
    assert.ok(az.parlama > 0 && az.parlama <= y.parlama * 0.5, 'azaltilmis hareket parlama dusuk: ' + az.parlama);
  }
  // Kalite.efektAcikMi('titreme') false ise (dusuk) sallama yok
  assert.strictEqual(E._hisParam(4, { kalite: 'yuksek', titreme: false }).sallama, false);
});

dene('his cakisma (saf karar): yeni daha yuksekse devralir, suren esit / dusuk yok sayilir, bitince her seviye; seviye 6 bekleme 600 ms (bitisten)', () => {
  const E = ortam({ kalite: 'yuksek' }).E, K = E._hisKarar, son = new Float64Array(7);
  assert.strictEqual(K(0, 0, 0, son, 100), false); assert.strictEqual(K(7, 0, 0, son, 100), false);
  for (let s = 1; s <= 6; s++) assert.strictEqual(K(s, 0, 0, son, 100), true, 'bos yuva ' + s);
  // suren 3 (bitis 400): 4 / 6 devralir, 3 / 2 / 1 yok sayilir
  [[1, false], [2, false], [3, false], [4, true], [6, true]].forEach(([s, b]) => assert.strictEqual(K(s, 3, 400, son, 200), b, 'suren 3, yeni ' + s));
  assert.strictEqual(K(1, 3, 400, son, 400), true, 'bitti: dusuk de olur');
  // seviye 6: son bitis 1000 -> 1600'e kadar 6 yok sayilir (suren yokken bile); diger seviyeler etkilenmez
  son[6] = 1000;
  assert.strictEqual(K(6, 0, 0, son, 1599), false); assert.strictEqual(K(6, 0, 0, son, 1600), true);
  assert.strictEqual(K(4, 0, 0, son, 1200), true, 'bekleme yalniz ayni seviye');
  assert.strictEqual(E._titreSeviye(3), 2); assert.strictEqual(E._titreSeviye(4), 3); assert.strictEqual(E._titreSeviye(5), 3); assert.strictEqual(E._titreSeviye(30), 6);
});

dene('his akisi: ayni gorevde biriken istekler (2, 4, 1) tek uygulama (en yuksek 4); suren 4 varken 3 / 4 yok, 5 keser; titre ayni yuvada (cift sallama yok)', () => {
  const x = hisOrtam({ kalite: 'yuksek' }), E = x.E, el = x.El('div');
  assert.strictEqual(E.his(0, el), false);
  E.his(2, el); E.his(4, el); E.his(1, el);
  assert.strictEqual(E.hisDurum().bekleyen, 4);
  assert.strictEqual(x.sallamalar(el).length, 0, 'gorev bitmeden uygulandi');
  E._hisBosalt();
  let d = E.hisDurum();
  assert.strictEqual(x.sallamalar(el).length, 1, 'tek sallama');
  assert.strictEqual(x.parlamalar().length, 1, 'tek parlama');
  assert.deepStrictEqual([d.aktif, d.son.seviye, d.sayac.uygulanan, d.sayac.istek], [4, 4, 1, 4]);
  // suren 4: 3 ve 4 yok sayilir, sallama sayisi degismez
  x.ilerle(100); E.his(3, el); E._hisBosalt(); E.his(4, el); E._hisBosalt();
  d = E.hisDurum(); assert.strictEqual(d.sayac.uygulanan, 1); assert.strictEqual(d.sayac.yoksayilan, 2); assert.strictEqual(x.sallamalar(el).length, 1);
  // titre (siddet 4 -> esdeger 3) suren 4'u kesmez
  assert.strictEqual(E.titre(el, 320, 4), null);
  assert.strictEqual(x.sallamalar(el).length, 1, 'titre cift sallama yapti');
  // 5 keser ve devralir
  E.his(5, el); E._hisBosalt();
  d = E.hisDurum(); assert.deepStrictEqual([d.aktif, d.sayac.uygulanan, x.sallamalar(el).length], [5, 2, 2]);
  // sure dolunca (480 ms) dusuk seviye yine olur; suren titre (esdeger 3) iken his(2) yok, his(4) keser
  x.ilerle(480); assert.strictEqual(E.hisDurum().aktif, 0);
  assert.strictEqual(E.titre(el, 320, 4), 'titre');
  E.his(2, el); E._hisBosalt(); assert.strictEqual(E.hisDurum().aktif, 3);
  E.his(4, el); E._hisBosalt(); assert.strictEqual(E.hisDurum().aktif, 4);
  assert.strictEqual(x.rasgele(), 0, 'his Math.random cagirdi');
  // dur(): sallama / parlama kesilir, bekleyen istek atilir, katman gizlenir
  E.his(6, el); E.dur(); E._hisBosalt();
  d = E.hisDurum(); assert.deepStrictEqual([d.aktif, d.bekleyen, d.parliyor, d.sayac.uygulanan], [0, 0, false, 3]);
  assert.strictEqual(x.parlamalar()[0].el.classList.contains('acik'), false);
});

dene('his seviye 6 bekleme: bitisinden sonra 600 ms ayni seviye yok sayilir (kutlama + birlesme ust uste: tek), diger seviyeler etkilenmez', () => {
  const x = hisOrtam({ kalite: 'yuksek' }), E = x.E, el = x.El('div');
  E.his(6, el); E._hisBosalt();
  x.ilerle(300); E.his(6, el); E._hisBosalt();                  // surerken esit
  x.ilerle(350 + 599); E.his(6, el); E._hisBosalt();            // bitti (650), bekleme 600 ms suruyor
  assert.deepStrictEqual([E.hisDurum().sayac.uygulanan, E.hisDurum().sayac.yoksayilan], [1, 2]);
  E.his(4, el); E._hisBosalt();                                 // baska seviye olur
  assert.strictEqual(E.hisDurum().sayac.uygulanan, 2);
  x.ilerle(380 + 1); E.his(6, el); E._hisBosalt();              // bitisten 600+ ms sonra
  assert.strictEqual(E.hisDurum().sayac.uygulanan, 3);
  assert.strictEqual(x.sallamalar(el).length, 3);
});

dene('his sallama kareleri: yalniz transform (translate, seviye 6 + scale), sonumlu, sifirdan baslar / biter; parlama tek katman, yalniz opacity, tepe = tablo', () => {
  const x = hisOrtam({ kalite: 'yuksek' }), E = x.E, el = x.El('div');
  E.his(6, el); E._hisBosalt();
  const a = x.sallamalar(el)[0];
  assert.strictEqual(a.a.duration, 650);
  a.k.forEach(k => assert.deepStrictEqual(Object.keys(k), ['transform']));
  assert.ok(a.k.every(k => /^translate\(-?[\d.]+px,-?[\d.]+px\) scale\([\d.]+\)$/.test(k.transform)), a.k.map(k => k.transform).join(' | '));
  assert.strictEqual(a.k[0].transform, 'translate(0px,0px) scale(1)'); assert.strictEqual(a.k[a.k.length - 1].transform, 'translate(0px,0px) scale(1)');
  const olc = a.k.map(k => Number(/scale\(([\d.]+)\)/.exec(k.transform)[1]));
  assert.ok(Math.max.apply(null, olc) > 1.009 && Math.max.apply(null, olc) <= 1.02, 'olcek vurusu ' + Math.max.apply(null, olc));
  // sonumlu salinim (kayma yok: seviye 4): son yarinin en buyuk sapmasi ilk yaridakinden kucuk, en buyuk sapma <= genlik
  const y = hisOrtam({ kalite: 'yuksek' }), el2 = y.El('div');
  y.E.his(4, el2); y.E._hisBosalt();
  const k4 = y.sallamalar(el2)[0].k, sap = k4.map(k => { const m = /translate\((-?[\d.]+)px,(-?[\d.]+)px\)/.exec(k.transform); return Math.hypot(Number(m[1]), Number(m[2])); });
  const yari = Math.floor(sap.length / 2);
  assert.ok(Math.max.apply(null, sap.slice(yari)) < Math.max.apply(null, sap.slice(0, yari)), 'sonumlu degil: ' + sap.map(v => v.toFixed(1)).join(','));
  assert.ok(Math.max.apply(null, sap) <= 8 + 1e-6 && Math.max.apply(null, sap) > 4, 'genlik ' + Math.max.apply(null, sap));
  assert.ok(k4.every(k => !/scale/.test(k.transform)), 'seviye 4 olcek');
  // parlama: tek katman (.phone icinde, ikinci his ayni katman), yalniz opacity, tepe 0.35
  const p = x.parlamalar();
  assert.strictEqual(p.length, 1);
  p[0].k.forEach(k => assert.ok(Object.keys(k).every(a2 => a2 === 'opacity' || a2 === 'offset' || a2 === 'easing'), JSON.stringify(k)));
  assert.strictEqual(Math.max.apply(null, p[0].k.map(k => k.opacity)), 0.35);
  assert.strictEqual(x.phone.children.filter(c => c.className.indexOf('efekt-his') >= 0).length, 1);
  x.ilerle(700 + 600); E.his(5, el); E._hisBosalt();
  assert.strictEqual(x.parlamalar().length, 2); assert.strictEqual(x.phone.children.filter(c => c.className.indexOf('efekt-his') >= 0).length, 1, 'ikinci katman');
  assert.ok(/\.efekt-his\{[^}]*pointer-events:none[^}]*display:none/.test(CSS), '.efekt-his pointer-events:none / gizli degil');
  assert.ok(!/\.efekt-his[^{]*\{[^}]*filter/.test(CSS), '.efekt-his filter kullaniyor');
});

dene('his sahte pencerede "Efektleri azalt": hafif (dusuk) ve azaltilmis harekette yalniz parlama (titre de parla), azaltilmis harekette parlama dusuk; normalde sallar', () => {
  [['dusuk', {}], ['yuksek', { azalt: true }], ['yuksek', { telefonYok: true, mm: true }]].forEach(([s, ek]) => {
    const x = hisOrtam(Object.assign({ kalite: s }, ek)), E = x.E, el = x.El('div');
    E.his(4, el); E._hisBosalt();
    const d = E.hisDurum(), ad = s + ' ' + JSON.stringify(ek);
    assert.strictEqual(x.parlamalar().length, 1, ad + ' parlama');
    assert.strictEqual(x.sallamalar(el).length, 0, ad + ' salladi'); assert.strictEqual(d.son.sallama, false);
    assert.strictEqual(d.son.parlama, (ek.azalt || ek.mm) ? 0.15 * 0.4 : 0.15, ad + ' parlama ' + d.son.parlama);
    assert.strictEqual(E.titre(x.El('div'), 320, 4), 'parla', ad + ' titre');
  });
  // normal: sallar; ayri "Ekran sallama" ayari yok (AppFX.sallama okunmaz)
  const x = hisOrtam({ kalite: 'yuksek' }); x.w.AppFX = { sallama: () => false };
  const el = x.El('div'); x.E.his(1, el); x.E._hisBosalt(); assert.strictEqual(x.sallamalar(el).length, 1);
});

dene('2048 deger -> seviye tablosu (Efekt.HIS_OLAY.h2048): < 128 yok, 128 1, 256 2, 512 3, 1024 4, >= 2048 6; hamle basina en buyuk karoyla TEK cagri', () => {
  const E = ortam({ kalite: 'yuksek' }).E;
  const D = [2, 4, 64, 127, 128, 255, 256, 511, 512, 1024, 2047, 2048, 4096, 8192, 32768, 131072];
  assert.deepStrictEqual(D.map(E.hisSeviye2048), [0, 0, 0, 0, 1, 1, 2, 2, 3, 4, 4, 6, 6, 6, 6, 6]);
  assert.strictEqual(E.HIS_OLAY.h2048Hedef, 6);
  const m = oku('js/hedef2048.js');
  // birlesme dongusunde en buyuk karo toplanir, hamle sonunda tek his; hedef kutlamasi ve rekor ani titre yerine his
  assert.ok(/if\(t\.value > enBuyuk\) enBuyuk = t\.value;/.test(m), 'en buyuk karo toplanmiyor');
  assert.strictEqual((m.match(/hisBirlesme\(enBuyuk\)/g) || []).length, 1);
  assert.ok(/E\.his\(E\.HIS_OLAY\.h2048Hedef, wrapEl\)/.test(govde(m, 'kutlamaEfekt')), 'kutlama his(6) degil');
  assert.ok(/E\.his\(E\.HIS_OLAY\.h2048Rekor, wrapEl\)/.test(govde(m, 'rekorAni')), 'rekor ani his degil');
  assert.ok(/efektEkranda\(\)/.test(govde(m, 'hisBirlesme')), 'ekran disinda his');
  // ayni hamlede 128 + 512 + 256 birlesmesi + rekor ani: tek uygulama, seviye 3
  const x = hisOrtam({ kalite: 'yuksek' }), el = x.El('div');
  x.E.his(x.E.hisSeviye2048(512), el); x.E.his(x.E.HIS_OLAY.h2048Rekor, el); x.E._hisBosalt();
  assert.deepStrictEqual([x.E.hisDurum().son.seviye, x.sallamalar(el).length], [3, 1]);
});

// ---------------------------------------------------------------
dene('his olay tablosu (Efekt.HIS_OLAY, IS 6): Tempo hat / carpan / tam, Kacis kalp 2 / bolum 3, Sirala renk 1 / bolum 3, Suzul carpma 3 / olum 4 / bolge 2 / rekor 4', () => {
  const E = ortam({ kalite: 'yuksek' }).E, O = E.HIS_OLAY;
  assert.deepStrictEqual([O.kacisKalp, O.kacisBolum, O.siralaRenk, O.siralaBolum, O.suzulCarpma, O.suzulOlum, O.suzulBolge, O.suzulRekor, O.tempoTam],
    [2, 3, 1, 3, 3, 4, 2, 4, 6]);
  // Tempo: [hat, carpan, tam] -> seviye. Tek hat 1-2, 2 hat 2-3, 3 hat 4, 4+ hat 5, tam temizlik 6; hat yoksa 0
  const T = [[0, 1, false, 0], [0, 5, false, 0], [1, 1, false, 1], [1, 2, false, 1], [1, 3, false, 2], [2, 1, false, 2], [2, 4, false, 3],
    [3, 1, false, 4], [3, 6, false, 4], [4, 1, false, 5], [5, 8, false, 5], [9, 1, false, 5], [1, 1, true, 6], [2, 5, true, 6]];
  T.forEach(([h, c, t, b]) => assert.strictEqual(E.hisSeviyeTempo(h, c, t), b, h + ' hat, x' + c + (t ? ', tam' : '')));
});

dene('his oyun baglantilari (kaynak): Tempo CSS sarsmasi his yuvasinda (tek sallama, surukleme olcusu sallanmayan konuma cevrilir); Kacis / Sirala / Suzul olaylari tabloyu kullanir, sik olaylarda his yok; efekt.js her oyunda yuklenir', () => {
  const tp = oku('js/tempoKup.js'), ab = oku('js/atesBocegiOyun.js'), kc = oku('js/kacis.js'), core = oku('js/core.js');
  const sars = govde(tp, 'sars');
  assert.ok(/E\.hisSeviyeTempo\(e\.hat, e\.carpan, e\.tam\)/.test(sars) && /E\.his\(s, sarmal\)/.test(sars), 'Tempo sars his degil');
  assert.ok(!/tp-sars|tp-flas/.test(tp.replace(/\/\/.*$/gm, '')) && !/\.tp-sars|tpSars|\.tp-flas/.test(CSS), 'eski Tempo CSS sarsmasi duruyor');
  assert.strictEqual((govde(tp, 'yerlestir').match(/sars\(e\)/g) || []).length, 2, 'Tempo: tam ve hat dalinda tek sars(e)');
  assert.ok(/transformOrigin/.test(govde(tp, 'olcu')), 'Tempo surukleme olcusu sallamayi duzeltmiyor');
  // Suzul: carpma / olum / bolge / rekor tablodan; isik (toz), kivilcim, yutulma dallarinda his yok
  const isle = govde(ab, 'olayIsle');
  ['hasar', 'bomba', 'sarmasik', 'ag', 'sersem'].forEach(t => {
    const dal = isle.slice(isle.indexOf("o.tur === '" + t + "'")).split(/\n\s*else if/)[0];
    assert.ok(/hisVer\('suzulCarpma', tuval\)/.test(dal), 'Suzul ' + t + ' carpma his yok');
  });
  ['toz', 'kivilcim', 'yutuldu', 'uyandi', 'zemin', 'sarmasikUyari'].forEach(t => {
    const dal = isle.slice(isle.indexOf("o.tur === '" + t + "'")).split(/\n\s*else if/)[0];
    assert.ok(!/hisVer/.test(dal), 'Suzul ' + t + ' (sik / hafif olay) his cagiriyor');
  });
  assert.ok(/hisVer\('suzulBolge', null\)/.test(isle), 'bolge gecisi yalniz parlama degil');
  assert.ok(/hisVer\('suzulOlum', tuval\)/.test(isle));
  assert.ok(/E\.his\(E\.HIS_OLAY\.suzulRekor, tuval\)/.test(govde(ab, 'rekorAni')), 'Suzul rekor his(4) degil');
  // Kacis / Sirala
  assert.ok(/kcHis\('kacisKalp'\)/.test(govde(kc, 'loseHeart')) && /kcHis\('kacisBolum'\)/.test(govde(kc, 'showWinCelebration')));
  ['js/suSiralaOyun.js', 'js/suSiralaOzelOyun.js'].forEach(f => {
    const m = oku(f);
    assert.ok(/hisVer\('siralaRenk'\)/.test(govde(m, 'tamamlanmaKontrol')) && /hisVer\('siralaBolum'\)/.test(govde(m, 'bolumBitti')), f);
  });
  ['h2048', 'kacis', 'susirala', 'tempo', 'ates'].forEach(a => assert.ok(new RegExp(a + ":\\s*\\['js/efekt\\.js'").test(core), a + ' efekt.js yuklemiyor'));
  // adalet / oyun cekirdegi his kullanmaz
  assert.ok(!/Efekt/.test(oku('js/atesBocegi.js')) && !/Efekt/.test(oku('js/tempoCekirdek.js')), 'cekirdek efekte bagli');
});

// ---------------------------------------------------------------
// HEADLESS ENTEGRASYON
// ---------------------------------------------------------------
function chromeBul() {
  const adaylar = [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].filter(Boolean);
  return adaylar.find(a => fs.existsSync(a)) || null;
}
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
              '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2' };
function sunucu() {
  return http.createServer((istek, yanit) => {
    let yol = decodeURIComponent(istek.url.split('?')[0]); if (yol === '/') yol = '/index.html';
    const dosya = path.join(KOK, path.normalize(yol).replace(/^([\\/])+/, ''));
    if (yol === '/sw.js' || !dosya.startsWith(KOK) || !fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) { yanit.writeHead(404); yanit.end(); return; }
    yanit.writeHead(200, { 'Content-Type': TUR[path.extname(dosya)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    yanit.end(fs.readFileSync(dosya));
  });
}
async function baglan(port) {
  let sekmeler;
  for (let i = 0; i < 80; i++) {
    try { sekmeler = await (await fetch('http://127.0.0.1:' + port + '/json')).json(); if (sekmeler.some(t => t.type === 'page')) break; } catch (e) { /* acilmadi */ }
    await sleep(250);
  }
  const ws = new WebSocket(sekmeler.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, h) => { ws.onopen = r; ws.onerror = h; });
  let n = 0; const bek = {}, hatalar = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (bek[d.id]) { bek[d.id](d); delete bek[d.id]; }
    if (d.method === 'Runtime.exceptionThrown') hatalar.push('istisna: ' + JSON.stringify(d.params.exceptionDetails).slice(0, 400));
    if (d.method === 'Runtime.consoleAPICalled' && d.params.type === 'error') hatalar.push('console.error: ' + JSON.stringify(d.params.args).slice(0, 400));
  };
  const gonder = (method, params) => new Promise((r, h) => {
    bek[++n] = d => d.error ? h(new Error(method + ': ' + JSON.stringify(d.error))) : r(d.result);
    ws.send(JSON.stringify({ id: n, method, params: params || {} }));
  });
  const deger = async ifade => {
    const r = await gonder('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(ifade.slice(0, 100) + ' -> ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
    return r.result.value;
  };
  return { ws, gonder, deger, hatalar };
}

// Her belgede sayfa betiklerinden once: tohumlu ve SAYAN Math.random; Suzul kancasi (oyunOlustur sarilir, __bas ile baslar,
// durum window.__durum'da; tools/perfOlc.js ile ayni yontem). Yalniz test.
const ENJEKTE = `(function(){
  var s = 12345;
  window.__rasgele = 0;
  Math.random = function(){ window.__rasgele++; s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  var ab;
  Object.defineProperty(window, 'AtesBocegi', { configurable: true, get: function(){ return ab; }, set: function(v){
    ab = v; var o = v.oyunOlustur;
    v.oyunOlustur = function(t){ window.__durum = o(777, window.__bas); return window.__durum; };
  } });
})();`;
// Efekt cagri sayaclari (oyunlar window.Efekt.X'i cagri aninda okur) + titre sonuclari + ikinci sans taklidi
const SAYAC = `(function(){
  window.__say = {}; window.__titre = [];
  ['konfeti','patlama','titre','vurgu','baslik','say','nabiz','his'].forEach(function(a){
    var f = Efekt[a]; __say[a] = 0;
    Efekt[a] = function(){ __say[a]++; if (a === 'his') (window.__hisArg = window.__hisArg || []).push(arguments[0]); var r = f.apply(Efekt, arguments); if (a === 'titre') __titre.push(r);
      if (a === 'titre') { var te = arguments[0]; window.__titreEl = te;
        // titreme CAGRI ANINDA (atomik): calisan animasyon sayisi (getAnimations), parlama, tahta olcusu; sonra titreme boyunca her karede tahta olcusu ayni mi
        var cal = function(){ return te && te.getAnimations ? te.getAnimations().filter(function(x){ return x.playState === 'running'; }).length : 0; };
        window.__titreAn = { anim: cal(), parlama: Efekt.durum().parlama, rect: window.__tahtaRect ? __tahtaRect() : null, bozuk: 0, kare: 0 };
        (function g(n){ var an = cal(); if (an > 0) { __titreAn.kare++; if (window.__tahtaRect && __tahtaRect() !== __titreAn.rect) __titreAn.bozuk++; } if (n < 90 && (an > 0 || n < 2)) requestAnimationFrame(function(){ g(n + 1); }); })(0); }
      if (a === 'vurgu') { var kb = arguments[0], et = arguments[1], vt = performance.now();
        window.__vurgu = { kutu: kb ? kb.classList.contains('efekt-rekor') : null, cur: kb ? kb.classList.contains('cur') : null, metin: et ? et.textContent : null, t: vt, bitisT: 0 };
        if (et) { var vm = new MutationObserver(function(){ if (et.textContent !== 'Rekor!' && !__vurgu.bitisT) { __vurgu.bitisT = performance.now(); vm.disconnect(); } }); vm.observe(et, { childList: true, characterData: true, subtree: true }); } }   // sure iddiasi sayfa ici saatle   // vurgu ANINDA kutu sinifi + etiket metni (1,8 sn sonra eski haline doner)
      if (a === 'konfeti' || a === 'patlama') { var q = Efekt.durum(); if (q.parcacik > __goz.parcacik) __goz.parcacik = q.parcacik; if (q.gorunur) __goz.gorunur = true; if (q.raf) __goz.raf = true;
        if (!__raf.calisiyor && q.raf) { __raf.calisiyor = true; __raf.bas = performance.now(); }
        if (a === 'konfeti' && !__goz.anlik) { var ra = document.getElementById('resumeAsk'); __goz.anlik = { parla: !!document.querySelector('.tile.hedef-parla'), dom: document.querySelectorAll('.tile-parca.konfeti').length, pencere: !!(ra && ra.classList.contains('show')), t: performance.now() }; } }
      return r; };
  });
  window.__goz = { parcacik: 0, gorunur: false, raf: false, anlik: null };
  // efekt rAF dongusu suresi (sayfa ici saat): basla = konfeti / patlama cagrisi, bitis = ilk karede durum().raf false; her bitis __raf.sure'ye eklenir
  window.__raf = { calisiyor: false, bas: 0, sure: [] };
  requestAnimationFrame(function izle(){ var q = Efekt.durum(); if (__raf.calisiyor && !q.raf) { __raf.calisiyor = false; __raf.sure.push(performance.now() - __raf.bas); } requestAnimationFrame(izle); });   // cagri aninda gozlenen en yuksek parcacik sayisi / tuval gorunur / rAF calisiyor (efekt ~1,5 sn surer; sonradan okumak yuk altinda gec kalir)
  window.__teklifSayi = 0;
  Reklam.destekleniyor = function(){ return true; };
  Reklam.ikinciSans = function(){ __teklifSayi++; window.__teklifT = performance.now(); return new Promise(function(r){ window.__teklif = r; }); };
  return 1;
})()`;
// Suzul denetcisi: isik / zemin korumasi, bocek y 47 (tools/perfOlc.js 'sabit' modu)
const SUZUL_DENETCI = `window.__suzul = function(){
  window.__suzulAcik = true;
  requestAnimationFrame(function f(){
    if (!window.__suzulAcik) return;
    var d = window.__durum;
    if (d && !d.bitti) { d.isik = 1; d.zeminKoruma = 1; d.dokunulmaz = 1; d.y = 47; d.vy = 0; d.ay = 0; }
    requestAnimationFrame(f);
  });
  return 1;
}; 1`;
// Tempo: ilk sigan konuma surukle (sentetik pointer olaylari; tempoKup.js hayaletKonumu'nun tersi: kazanc 1.08, kaldirDokunma 38)
const TEMPO_BOT = `window.__tempoHedef = function(){
  var hc = document.querySelectorAll('#tpBoard .tp-cell'), N = Math.round(Math.sqrt(hc.length)), dolu = [], i;
  for (i = 0; i < hc.length; i++) dolu.push(hc[i].classList.contains('filled'));
  var a = hc[0].getBoundingClientRect(), b = hc[1].getBoundingClientRect(), m = { sol: a.left, ust: a.top, adim: b.left - a.left, boy: a.width };
  var yuvalar = document.querySelectorAll('#tpTray .tp-slot');
  for (var y = 0; y < yuvalar.length; y++) {
    var pe = yuvalar[y].querySelector('.tp-piece:not(.used)'); if (!pe) continue;
    var hs = [].map.call(pe.querySelectorAll('i.tp-blok'), function(e){ return [Number(e.style.gridRow) - 1, Number(e.style.gridColumn) - 1]; });
    var sw = 0, sh = 0; hs.forEach(function(h){ sh = Math.max(sh, h[0] + 1); sw = Math.max(sw, h[1] + 1); });
    for (var r = 0; r + sh <= N; r++) for (var c = 0; c + sw <= N; c++) {
      if (!hs.every(function(h){ return !dolu[(r + h[0]) * N + c + h[1]]; })) continue;
      var pr = pe.getBoundingClientRect(), x0 = pr.left + pr.width / 2, y0 = pr.top + pr.height / 2;
      var w = sw * m.adim - (m.adim - m.boy), h = sh * m.adim - (m.adim - m.boy), gx = m.sol + c * m.adim, gy = m.ust + r * m.adim;
      return { pe: pe, x0: x0, y0: y0, x: x0 + (gx + w / 2 - x0) / 1.08, y: y0 + (gy + h + 38 - y0) / 1.08 };
    }
  }
  return null;
};
window.__tempoBasla = function(){
  var h = __tempoHedef(); if (!h) return 0;
  window.__tpH = h;
  h.pe.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 5, isPrimary: true, pointerType: 'touch', clientX: h.x0, clientY: h.y0, button: 0 }));
  return 1;
};
window.__tempoTasi = function(k){ var h = __tpH, x = h.x0 + (h.x - h.x0) * k, y = h.y0 + (h.y - h.y0) * k;
  document.body.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 5, isPrimary: true, pointerType: 'touch', clientX: x, clientY: y })); return 1; };
window.__tempoBirak = function(){ var h = __tpH;
  document.body.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 5, isPrimary: true, pointerType: 'touch', clientX: h.x, clientY: h.y })); return 1; };
window.__tahtaRect = function(){ var r = document.getElementById('tpBoard').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].join(','); };
1`;
// Tempo: bitmis (yer kalmadi) oyun kaydi uret: cekirdekle ilk sigan konuma oyna (UI'ya dokunmaz). rb: oyun basindaki rekor.
const TEMPO_BITMIS = `(function(){
  var C = TempoCekirdek, o = new C.Oyun().basla(), g = 0, N = C.N;
  while (!o.bitti && g++ < 400) {
    var ok = false;
    for (var i = 0; i < 3 && !ok; i++) for (var r = 0; r < N && !ok; r++) for (var c = 0; c < N && !ok; c++) if (o.konabilir(i, r, c)) { o.oyna(i, r, c); ok = true; }
    if (!ok) break;
  }
  var renk = []; for (var k = 0; k < N * N; k++) renk.push((o.b[Math.floor(k / N)] & (1 << (k % N))) ? 1 : -1);
  var rb = Math.max(1, Math.floor(o.skor / 2));
  AppProgress.tempoBest = rb;
  AppProgress.tempoOyun = { k: o.kayit(), r: renk, t: [0, 1, 2], rb: rb, tb: 0, ib: 1 };
  return { bitti: o.bitti, skor: o.skor, rb: rb };
})()`;

// 2048: sola hamlede ust satirda 16+16 birlesir (skor +32), tek bos hucre dolar, hamle kalmaz (alt satirlar 8/64 dama)
const KAYIP_TAHTA = '(function(){ var T = Game2048._test; T.temizle(); [16, 16, 64, 8, 64].forEach(function(v, c){ T.karoKoy(0, c, v); }); ' +
  'for (var r = 1; r < 5; r++) for (var c = 0; c < 5; c++) T.karoKoy(r, c, (r + c) % 2 ? 64 : 8); return 1; })()';
const DOLU_TAHTA = []; for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) DOLU_TAHTA.push([r, c, (r + c) % 2 ? 4 : 2, 0, 0, 0]);
// Efekt.konfeti donus degerleri (__say sarmalayicisinin ustune)
const KONFETI_DONUS = '(function(){ var f = Efekt.konfeti; window.__konfetiDon = []; Efekt.konfeti = function(){ var r = f.apply(Efekt, arguments); __konfetiDon.push(r); return r; }; })(); ';

async function entegrasyon() {
  const chrome = chromeBul();
  if (!chrome) { console.log('  ATLANDI headless entegrasyon (Chrome yok: CHROME_YOL)'); atlandi++; return; }
  if (EKRAN) fs.mkdirSync(EKRAN, { recursive: true });
  const srv = sunucu(); await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const koken = 'http://127.0.0.1:' + srv.address().port, port = 9300 + Math.floor(Math.random() * 400);
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'efekt-test-'));
  const c = cp.spawn(chrome, ['--headless=new', '--remote-debugging-port=' + port, '--user-data-dir=' + path.join(dizin, 'profil'),
    '--force-color-profile=srgb', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  try {
    const cdp = await baglan(port), { gonder, deger } = cdp;
    const { bekle, kare } = bekleciler(deger);
    // ekran gecisi bitti: hedef ekran etkin (AppEkran.aktif), yerine oturdu (sol kenar 0) ve iki ekranda calisan CSS gecisi yok.
    // (Kaynak ekranin 'offstage' sinifina guvenilmez: core.js armScreenSettle ic ogelerin transitionend'iyle erken bitebilir.)
    const EKRAN_ID = { home: 'screen-home', boards2048: 'screen-2048-boards', game2048: 'screen-game-2048', tempo: 'screen-tempo', ates: 'screen-ates',
      kacisMode: 'screen-kacis-mode', kacisLevels: 'screen-kacis-levels', kacisLevel1: 'screen-kacis-level1',
      ssMod: 'screen-susirala-mode', ssHarita: 'screen-susirala-harita', ssOyun: 'screen-susirala-oyun' };
    const gecis = (kaynak, hedef) => bekle('(function(){ var k = document.getElementById("' + EKRAN_ID[kaynak] + '"), h = document.getElementById("' + EKRAN_ID[hedef] + '"); ' +
      'return AppEkran.aktif() === "' + hedef + '" && Math.abs(h.getBoundingClientRect().left) < 1 && Math.abs(h.getBoundingClientRect().top - h.parentNode.getBoundingClientRect().top) < 1 && !document.getAnimations().some(function(a){ var e = a.effect && a.effect.target; return (e === k || e === h) && a.playState === "running"; }); })()',
      { ad: 'ekran gecisi bitti: ' + kaynak + ' -> ' + hedef });
    // sayfa ici zaman damgasi: t0 (tetikleme ani)
    const damga = () => deger('window.__t0 = performance.now(), 1');
    // bir ogenin sinifi belirince sayfa ici saatle __sT[ad] damgasi (MutationObserver; yoklama gecikmesi sureye girmez)
    const sinifIzle = (id, sinif, ad) => deger('(function(){ var e = document.getElementById("' + id + '"); window.__sT = window.__sT || {}; function k(){ if (e.classList.contains("' + sinif + '") && !__sT["' + ad + '"]) __sT["' + ad + '"] = performance.now(); } k(); new MutationObserver(k).observe(e, { attributes: true, attributeFilter: ["class"] }); return 1; })()');
    // kosul dogru gorulen AYNI yoklamada canli goruntu (window.__canli): olay ile okuma arasindaki yuk gecikmesi 'surerken' iddiasini bozmaz
    const canliBekle = (kosul, canli, ad) => bekle('(function(){ if (!(' + kosul + ')) return false; window.__canli = (' + canli + '); return true; })()', { ad });
    // efekt rAF dongusu bitti ve suresi (sayfa ici saat, basladigi andan) en cok `limit` ms (eski ortuk sinir: bekleme zaman asimi)
    const efektBitti = async (limit, ad) => {
      await bekle('!__raf.calisiyor && __raf.sure.length > 0', { ad });
      const s = await deger('__raf.sure.splice(0)');
      assert.ok(Math.max.apply(null, s) < limit, ad + ': efekt suresi ' + JSON.stringify(s.map(Math.round)) + ' ms >= ' + limit);
    };
    // tetikleme anindan (window.__t0) bir sayfa ici damgaya kadar gecen sure < limit
    const sureAltinda = async (damgaIfade, limit, ad) => { const g = await deger(damgaIfade + ' - __t0'); assert.ok(g < limit, ad + ': ' + Math.round(g) + ' ms >= ' + limit); };
    const ekran = async ad => { if (!EKRAN) return; const g = await gonder('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(EKRAN, ad + '.png'), Buffer.from(g.data, 'base64')); };
    await gonder('Runtime.enable'); await gonder('Page.enable');
    if (Number(process.env.CPU_YAVAS) > 1) await gonder('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU_YAVAS) });   // yuk simulasyonu (yalniz dogrulama): CPU_YAVAS=4 -> sayfa 4 kat yavas
    await gonder('Page.addScriptToEvaluateOnNewDocument', { source: ENJEKTE });
    await gonder('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await gonder('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    const ac = async (seviye, kart, oyun, hazirlik) => {
      cdp.hatalar.length = 0;
      await gonder('Storage.clearDataForOrigin', { origin: koken, storageTypes: 'all' });
      await gonder('Page.navigate', { url: koken + '/index.html?kalite=' + seviye });
      await bekle('document.readyState === "complete" && !!window.AppProgress && !!window.Kalite && !!document.getElementById("' + kart + '")', { zaman: 60000, ad: 'sayfa yuklendi (' + kart + ')' });
      await kare(24);                                             // ilk boyama / acilis betikleri otursun (eski 400 ms ~ 24 kare)
      if (hazirlik) await deger(hazirlik);
      if (await deger('!!window.Efekt && !window.__say')) await deger(SAYAC);   // oyun dosyalari onceden yuklendiyse: sayac / taklit acilistan once
      await deger('document.getElementById(' + JSON.stringify(kart) + ').click(), 1');
      await bekle(oyun + ' && window.Efekt', { zaman: 60000, ad: 'oyun yuklendi: ' + oyun });
      await gecis('home', { cardHedef2048: 'boards2048', cardTempo: 'tempo', cardAtes: 'ates', cardKacis: 'kacisMode', cardSuSirala: 'ssMod' }[kart]);   // kart gecisi bitti
      if (!(await deger('!!window.__say'))) await deger(SAYAC);
      assert.strictEqual(await deger('Kalite.seviye()'), seviye);
    };
    const hataYok = () => assert.deepStrictEqual(cdp.hatalar, [], 'sayfa hatasi');
    const D = () => deger('Efekt.durum()');
    // 2048: ekrandan cik ve ayni oturumda geri gel (liveSession ile sessiz devam)
    const cikDon = async () => {
      await deger('slideBack("game2048","boards2048"), 1'); await gecis('game2048', 'boards2048');
      await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
    };

    for (const seviye of ['yuksek', 'dusuk']) {
      const tavan = { yuksek: 120, dusuk: 20 }[seviye], titreBek = seviye === 'dusuk' ? 'parla' : 'titre';
      console.log('headless: ' + seviye);

      await deneA(seviye + ': 2048 hedef karo kutlamasi: parlama + konfeti + ' + titreBek + ' + patlama, pencere 1500 ms sonra; sonra rAF durur', async () => {
        // referans: ayni adimlar, Efekt cagrilari bos (efekt yokmus gibi) -> hamlenin Math.random cagri sayisi
        await ac(seviye, 'cardHedef2048', 'window.Game2048', null);
        await deger('["konfeti","patlama","titre","his"].forEach(function(a){ Efekt[a] = function(){ return null; }; }); 1');
        await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
        await deger('Game2048._test.temizle(); Game2048._test.karoKoy(0,0,1024); Game2048._test.karoKoy(0,1,1024); 1');
        const q0 = await deger('__rasgele');
        await deger('Game2048._test.hamle("left"), 1');
        await bekle('Game2048._test.durum().kutlamaAcik', { ad: '2048 hedef hamlesi tamamlandi (kutlama acik)' });   // hamle zamanlayicisi bitti: tum rastgele cagrilar yapildi
        await kare(27);                                             // eski 450 ms
        const efektsiz = await deger('__rasgele') - q0;
        await ac(seviye, 'cardHedef2048', 'window.Game2048', null);
        await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
        await deger('Game2048._test.temizle(); Game2048._test.karoKoy(0,0,1024); Game2048._test.karoKoy(0,1,1024); 1');
        const r0 = await deger('__rasgele');
        await sinifIzle('resumeAsk', 'show', 'pencere');
        await deger('window.__hamleT = performance.now(), Game2048._test.hamle("left"), 1');
        await bekle('Game2048._test.durum().kutlamaAcik', { ad: '2048 hedef hamlesi tamamlandi (kutlama acik)' });
        // kutlama gorulen AYNI yoklamada canli durum / parlama / DOM konfetisi
        await canliBekle('__goz.anlik', '{ d: Efekt.durum(), parla: !!document.querySelector(".tile.hedef-parla"), dom: document.querySelectorAll(".tile-parca.konfeti").length, pencere: document.getElementById("resumeAsk").classList.contains("show") }', 'kutlama efekti basladi (ilk konfeti cagrisi)');
        const canli = await deger('__canli');
        // hafif modda (.phone.reduced-motion ayni bayraktan) karo parlamasi / DOM konfetisi yok, pencere hemen acilir
        const hf = seviye === 'dusuk';
        assert.ok((hf ? !canli.parla && canli.dom === 0 : canli.parla && canli.dom > 0 && !canli.pencere) && canli.d.raf && canli.d.gorunur && canli.d.parcacik > 0 && canli.d.parcacik <= tavan, 'canli: ' + JSON.stringify(canli));
        const d = await deger('__goz'), dm = await deger('({ kutlama: Game2048._test.durum().kutlamaAcik, parla: __goz.anlik.parla, dom: __goz.anlik.dom, pencere: __goz.anlik.pencere })');   // parla / dom / pencere: efektin basladigi AN (sonradan okumak yuk altinda gec kalir: 1,9 sn sonra parlama biter, 1,5 sn sonra pencere acilir)
        assert.ok(dm.kutlama && (hf ? !dm.parla && dm.dom === 0 : dm.parla && dm.dom > 0 && !dm.pencere), JSON.stringify(dm));
        assert.ok(d.parcacik > 0 && d.parcacik <= tavan && d.gorunur && d.raf, JSON.stringify(d));
        // 2048 sallamasi his sistemiyle (titre yok): birlesme his(6) + kutlama his(6) ayni gorevde -> TEK uygulama (dusukte yalniz parlama)
        assert.deepStrictEqual(await deger('__titre'), [], '2048 titre cagirdi');
        const hd = await deger('Efekt.hisDurum()');
        assert.deepStrictEqual([hd.son.seviye, hd.sayac.uygulanan, hd.sayac.sallama, hd.sayac.parlama, hd.son.sallama], [6, 1, seviye === 'dusuk' ? 0 : 1, 1, seviye !== 'dusuk'], JSON.stringify(hd));
        assert.ok(hd.sayac.istek >= 2, 'birlesme + kutlama his istegi: ' + JSON.stringify(hd.sayac));
        assert.deepStrictEqual(await deger('[__say.konfeti, __say.patlama, __say.vurgu]'), [1, 1, 0]);
        await ekran(seviye + '-2048-hedef');
        // oyun rastgeleligi: efektli ve efektsiz kosuda hamlenin Math.random cagri sayisi ayni (efekt tuketmedi)
        assert.strictEqual(await deger('__rasgele') - r0, efektsiz, 'Math.random cagri sayisi');
        // pencere zamani degismedi: hamle (140 ms) + KUTLAMA_GECIKME 1500 ms
        await bekle('document.getElementById("resumeAsk").classList.contains("show") && document.getElementById("resumeAsk").classList.contains("kutlama")', { ad: 'kutlama penceresi acildi' });
        // sure sayfa ici saatle (hamle ani -> 'show' sinifi ani; yoklama / CDP gecikmesi dahil degil)
        const gecen = await deger('__sT.pencere - __hamleT'), kutlamaT = await deger('__goz.anlik.t - __hamleT');
        assert.ok(hf ? gecen < 1200 : gecen >= 1640 && gecen < 2400, 'pencere ' + Math.round(gecen) + ' ms sonra acildi (kutlama cagrisi hamleden ' + Math.round(kutlamaT) + ' ms sonra)');
        await efektBitti(2500, 'efekt bitti (rAF durdu)');
        const s = await D();
        assert.ok(!s.gorunur && s.parcacik === 0, JSON.stringify(s));
        assert.strictEqual(await deger('getComputedStyle(document.querySelector(".efekt-tuval")).display'), 'none');
        hataYok();
      });

      await deneA(seviye + ': 2048 rekor ani (eski rekor 8): bir kez; ikinci birlesmede tekrar yok; tuval dokunmayi yutmaz', async () => {
        await ac(seviye, 'cardHedef2048', 'window.Game2048', 'AppProgress.bests = { b5: 8 }; 1');
        await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
        await deger('Game2048._test.temizle(); Game2048._test.karoKoy(4,0,8); Game2048._test.karoKoy(4,1,8); 1');
        await deger('Game2048._test.hamle("left"), 1');
        await canliBekle('__say.patlama >= 1 && __say.konfeti >= 1 && __say.his >= 1', 'Efekt.durum()', '2048 rekor ani efektleri basladi');
        assert.strictEqual(await deger('Game2048._test.durum().score'), 16);
        assert.deepStrictEqual(await deger('[__say.patlama, __say.konfeti, __say.his, __say.titre]'), [1, 1, 1, 0]);
        await bekle('Efekt.hisDurum().sayac.uygulanan >= 1', { ad: 'rekor ani his uygulandi' });   // mikro gorevde uygulanir
        assert.deepStrictEqual(await deger('[Efekt.hisDurum().son.seviye, Efekt.hisDurum().sayac.uygulanan]'), [3, 1], 'rekor ani his(3) degil (16 birlesmesi < 128: birlesme his yok)');
        const d = await deger('__goz');                             // cagri aninda gozlenen havuz
        assert.ok(d.parcacik > 0 && d.parcacik <= tavan, JSON.stringify(d));
        const cl = await deger('__canli');                          // kosul gorulen yoklamada canli durum: efekt SURUYOR
        assert.ok(cl.parcacik > 0 && cl.parcacik <= tavan && cl.raf && cl.gorunur, 'canli: ' + JSON.stringify(cl));
        // dokunma tuvalden gecer (pointer-events:none): ortadaki oge tuval degil
        assert.strictEqual(await deger('document.elementFromPoint(195, 600).classList.contains("efekt-tuval")'), false);
        assert.strictEqual(await deger('getComputedStyle(document.querySelector(".efekt-tuval")).pointerEvents'), 'none');
        await ekran(seviye + '-2048-rekor');
        await efektBitti(3000, 'rekor efekti bitti');
        await deger('Game2048._test.karoKoy(3,0,4); Game2048._test.karoKoy(3,1,4); Game2048._test.hamle("left"), 1');
        // hamle zamanlayicisi bitti: skor artti VE kayit yazildi (saveState, rekorGuncelle'den hemen once ayni geri cagrida)
        await bekle('Game2048._test.durum().score > 16 && AppProgress.g2048active && AppProgress.g2048active.score > 16', { ad: '2. hamle tamamlandi' });
        await kare(18);                                             // negatif iddia (tekrar yok) oncesi: eski 300 ms ~ 18 kare
        assert.deepStrictEqual(await deger('[__say.patlama, __say.konfeti, __say.his, Efekt.hisDurum().sayac.uygulanan]'), [1, 1, 1, 1], 'ikinci kez tetiklendi');
        assert.strictEqual((await D()).parcacik, 0);
        hataYok();
      });

      await deneA(seviye + ': 2048 kayip + rekor (ayni oturumda devam): teklif acikken sonuc efekti yok; reddedince "Yeni Rekor!" + konfeti + sayac; devamdan sonra rekor ani tekrar yok', async () => {
        await ac(seviye, 'cardHedef2048', 'window.Game2048', 'AppProgress.bests = { b5: 8 }; 1');
        await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
        await deger('Game2048._test.temizle(); Game2048._test.karoKoy(4,0,8); Game2048._test.karoKoy(4,1,8); Game2048._test.hamle("left"), 1');
        await bekle('__say.patlama >= 1', { ad: '2048 rekor ani efekti basladi' });
        assert.deepStrictEqual(await deger('[Game2048._test.durum().score, Game2048._test.durum().best, __say.patlama]'), [16, 16, 1]);
        await cikDon();                                             // ayni oturum: liveSession ile sessiz devam (skor == rekor)
        assert.strictEqual(await deger('Game2048._test.durum().score'), 16);
        await deger(KAYIP_TAHTA + ', Game2048._test.hamle("left"), 1');
        await bekle('__teklifSayi === 1', { ad: 'ikinci sans teklifi acildi' });
        await kare(18);                                             // negatif iddia (teklif acikken sonuc efekti yok) oncesi: eski 300 ms ~ 18 kare
        assert.deepStrictEqual(await deger('[document.getElementById("overlay").classList.contains("show"), __say.patlama, __say.konfeti, __say.baslik, __say.say]'), [false, 1, 1, 0, 0]);
        await deger('window.__subDegerler = []; new MutationObserver(function(){ __subDegerler.push([document.getElementById("overlaySub").textContent, performance.now()]); }).observe(document.getElementById("overlaySub"), { childList: true, characterData: true, subtree: true }); 1');
        await deger('__goz.parcacik = 0; 1');                        // sonuc konfetisi havuzu ayri dogrulansin (rekor aninin parcaciklari sayilmasin)
        await deger('__teklif(false), 1');
        await bekle('document.getElementById(\"overlay\").classList.contains(\"show\") && __say.say >= 1', { ad: 'kayip ekrani + sonuc efektleri' });
        assert.deepStrictEqual(await deger('[document.getElementById("overlay").classList.contains("show"), document.getElementById("overlayRekor").hidden, __say.patlama, __say.konfeti, __say.baslik, __say.say]'), [true, false, 1, 2, 1, 1]);
        assert.strictEqual(await deger('document.getElementById("overlayMsg").textContent'), 'Hamle kalmadı');
        const sg = await deger('__goz.parcacik');
        assert.ok(sg > 0 && sg <= tavan, 'sonuc konfetisi parcacik ' + sg);
        await ekran(seviye + '-2048-sonuc');
        await efektBitti(3000, 'sonuc efekti bitti');
        await bekle('__subDegerler.length > 0 && __subDegerler[__subDegerler.length - 1][0] === "Skorun: 48"', { ad: 'sayac son degerine ulasti' });
        // sayac asamali: MutationObserver'in gordugu degerlerde 48'den farkli ara deger var (gec okunan metin yuk altinda zaten 48 olabilir)
        const gorulen = await deger('__subDegerler');
        const ara = gorulen.filter(x => /^Skorun: \d+$/.test(x[0]) && x[0] !== 'Skorun: 48');
        if (seviye === 'dusuk') {                                   // hafif mod: sayac aninda son degere
          assert.strictEqual(ara.length, 0, 'hafifte sayac anlik olmali: ' + JSON.stringify(gorulen));
          assert.strictEqual(await deger('document.getElementById("overlaySub").textContent'), 'Skorun: 48');
          hataYok();
          return;
        }
        assert.ok(ara.length > 0, 'sayac: ' + JSON.stringify(gorulen));
        // sayac suresi (sayfa ici saat): ilk ara deger ile son deger (48) arasi > 250 ms (eski: 250 ms sonra hala ara deger)
        const sonDeger = gorulen.filter(x => x[0] === 'Skorun: 48').pop();
        assert.ok(sonDeger && sonDeger[1] - ara[0][1] > 250, 'sayac suresi ' + (sonDeger ? Math.round(sonDeger[1] - ara[0][1]) : '?') + ' ms: ' + JSON.stringify(gorulen));
        assert.strictEqual(await deger('document.getElementById("overlaySub").textContent'), 'Skorun: 48');
        hataYok();
      });

      await deneA(seviye + ': 2048 uygulama yeniden acildi (diskten devam, skor 5000 > rekor 3000): kosu basi rekor bilinmez, kayipta "Yeni Rekor!" / konfeti yok', async () => {
        await ac(seviye, 'cardHedef2048', 'window.Game2048',
          'AppProgress.bests = { b5: 3000 }; AppProgress.g2048active = ' + JSON.stringify({ size: 5, score: 5000, tiles: DOLU_TAHTA, milestones: [] }) + '; 1');
        await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
        await deger('document.getElementById("raYes").click(), 1');
        await bekle('__teklifSayi === 1', { ad: 'ikinci sans teklifi acildi' });
        await kare(18);                                             // negatif iddia oncesi: eski 300 ms ~ 18 kare
        assert.deepStrictEqual(await deger('[document.getElementById("overlay").classList.contains("show"), __say.konfeti, __say.baslik, __say.say]'), [false, 0, 0, 0]);
        await deger('__teklif(false), 1');
        await bekle('document.getElementById(\"overlay\").classList.contains(\"show\")', { ad: 'kayip ekrani acildi' });
        await kare(15);                                             // negatif iddia (efekt yok) oncesi: eski 250 ms ~ 15 kare
        assert.deepStrictEqual(await deger('[document.getElementById("overlay").classList.contains("show"), document.getElementById("overlayRekor").hidden, __say.konfeti, __say.baslik, __say.say, __say.patlama]'), [true, true, 0, 0, 0, 0]);
        assert.strictEqual(await deger('document.getElementById("overlaySub").textContent'), 'Skorun: 5000');
        // skor kutusu rekor isigi eski davranis (recordBroken: skor >= rekor)
        assert.strictEqual(await deger('document.getElementById("scoreBox").classList.contains("record")'), true);
        assert.strictEqual(await deger('AppProgress.bests.b5'), 5000);
        hataYok();
      });

      await deneA(seviye + ': 2048 rekor ani + ayni hamlede kayip (teklif yok): sonuc konfetisi > 0 (havuz dolu olsa da); ekrandan cikinca efekt biter', async () => {
        await ac(seviye, 'cardHedef2048', 'window.Game2048', 'AppProgress.bests = { b5: 8 }; 1');
        await deger(KONFETI_DONUS + 'Reklam.destekleniyor = function(){ return false; }; 1');
        await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
        await deger(KAYIP_TAHTA + ', Game2048._test.hamle("left"), 1');
        // kosul gorulen AYNI yoklamada, tek evaluate icinde: cikmadan once efekt SURUYOR, cikinca BITTI (araya CDP / yuk gecikmesi girmez)
        await canliBekle('document.getElementById(\"overlay\").classList.contains(\"show\") && __say.konfeti >= 2 && __say.baslik >= 1', '(function(){ var a = Efekt.durum(); slideBack("game2048","boards2048"); return [a, Efekt.durum()]; })()', 'kayip ekrani + rekor + sonuc konfetisi (ayni yoklamada ekrandan cikis)');
        assert.deepStrictEqual(await deger('[Game2048._test.durum().score, __say.patlama, __say.konfeti, __say.baslik, document.getElementById("overlayRekor").hidden]'), [32, 1, 2, 1, false]);
        const kd = await deger('__konfetiDon');
        assert.ok(kd.length === 2 && kd[1] > 0, 'sonuc konfetisi ' + JSON.stringify(kd));
        const d = await deger('__goz'); assert.ok(d.parcacik > 0 && d.parcacik <= tavan && d.raf, JSON.stringify(d));
        const [once, sonra] = await deger('__canli');
        assert.ok(once.parcacik > 0 && once.raf && once.gorunur, 'cikmadan once efekt surmuyordu: ' + JSON.stringify(once));
        const s = sonra;
        assert.ok(s.parcacik === 0 && !s.raf && !s.gorunur, 'ekrandan cikinca efekt surdu: ' + JSON.stringify(s));
        assert.strictEqual(await deger('document.getElementById("overlaySub").textContent'), 'Skorun: 32', 'sayac son degerinde degil');
        hataYok();
      });

      if (seviye === 'yuksek') {
        await deneA(seviye + ': 2048 ayni oturumda devam, eski rekor 0 (ilk oyun, skor == rekor): rekor ani yok, kayipta "Yeni Rekor!" yok', async () => {
          await ac(seviye, 'cardHedef2048', 'window.Game2048', 'AppProgress.bests = {}; 1');
          await deger('Reklam.destekleniyor = function(){ return false; }; 1');
          await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
          await deger('Game2048._test.temizle(); Game2048._test.karoKoy(4,0,2); Game2048._test.karoKoy(4,1,2); Game2048._test.hamle("left"), 1');
          await bekle('Game2048._test.durum().best === 4', { ad: 'hamle tamamlandi (skor / rekor 4)' });
          assert.deepStrictEqual(await deger('[Game2048._test.durum().score, Game2048._test.durum().best]'), [4, 4]);
          await cikDon();
          await deger(KAYIP_TAHTA + ', Game2048._test.hamle("left"), 1');
          await bekle('AppProgress.bests.b5 === 36 && document.getElementById(\"overlay\").classList.contains(\"show\")', { ad: 'kayip ekrani acildi (rekor 36)' });
          await kare(18);                                             // negatif iddia (efekt yok) oncesi: eski 300 ms ~ 18 kare
          assert.deepStrictEqual(await deger('[document.getElementById("overlay").classList.contains("show"), document.getElementById("overlayRekor").hidden, __say.patlama, __say.konfeti, __say.baslik, __say.say]'), [true, true, 0, 0, 0, 0]);
          assert.strictEqual(await deger('AppProgress.bests.b5'), 36);
          hataYok();
        });

        await deneA(seviye + ': 2048 diskten devam, skor == rekor (20): rekoru gecince rekor ani yok, kayipta "Yeni Rekor!" yok', async () => {
          await ac(seviye, 'cardHedef2048', 'window.Game2048',
            'AppProgress.bests = { b5: 20 }; AppProgress.g2048active = ' + JSON.stringify({ size: 5, score: 20, tiles: [[4, 0, 8, 0, 0, 0], [4, 1, 8, 0, 0, 0]], milestones: [] }) + '; 1');
          await deger('Reklam.destekleniyor = function(){ return false; }; 1');
          await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
          await deger('document.getElementById("raYes").click(), 1');
          await bekle('!document.getElementById("resumeAsk").classList.contains("show") && Game2048._test.durum().score === 20', { ad: 'oyun diskten devam etti (skor 20)' });
          await deger('Game2048._test.hamle("left"), 1');
          await bekle('Game2048._test.durum().score === 36 && AppProgress.bests.b5 === 36', { ad: 'hamle tamamlandi (skor / rekor 36)' });
          await kare(18);                                             // negatif iddia (rekor ani yok) oncesi: eski 300 ms ~ 18 kare
          assert.deepStrictEqual(await deger('[Game2048._test.durum().score, AppProgress.bests.b5, __say.patlama, __say.konfeti]'), [36, 36, 0, 0]);
          await cikDon();                                           // ayni oturumda tekrar devam: kosu basi rekor hala bilinmiyor
          await deger(KAYIP_TAHTA + ', Game2048._test.hamle("left"), 1');
          await bekle('document.getElementById(\"overlay\").classList.contains(\"show\")', { ad: 'kayip ekrani acildi' });
          await kare(18);                                             // negatif iddia (efekt yok) oncesi: eski 300 ms ~ 18 kare
          assert.deepStrictEqual(await deger('[document.getElementById("overlay").classList.contains("show"), document.getElementById("overlayRekor").hidden, __say.patlama, __say.konfeti, __say.baslik]'), [true, true, 0, 0, 0]);
          hataYok();
        });

        await deneA(seviye + ': 2048 hedef karo hamlesinden hemen sonra ekrandan cikis: kutlama efekti baslamaz; tahta acilisi ve pencere zamanlayicisi ayni', async () => {
          await ac(seviye, 'cardHedef2048', 'window.Game2048', null);
          await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
          await sinifIzle('resumeAsk', 'show', 'pencere');
          await deger('window.__hamleT = performance.now(), Game2048._test.temizle(), Game2048._test.karoKoy(0,0,1024), Game2048._test.karoKoy(0,1,1024), Game2048._test.hamle("left"), slideBack("game2048","boards2048"), 1');
          await bekle('Game2048._test.durum().kutlamaAcik', { ad: 'hedef hamlesi tamamlandi (kutlama acik)' });
          await gecis('game2048', 'boards2048');
          await kare(27);                                             // negatif iddia (kutlama efekti baslamadi) oncesi: eski 450 ms ~ 27 kare
          assert.deepStrictEqual(await deger('[__say.konfeti, __say.patlama, __say.titre, __say.his, Game2048._test.durum().kutlamaAcik, AppProgress.boards.indexOf(6) >= 0]'), [0, 0, 0, 0, true, true]);
          const d = await D(); assert.ok(d.parcacik === 0 && !d.raf, JSON.stringify(d));
          await bekle('document.getElementById("resumeAsk").classList.contains("show")', { ad: 'kutlama penceresi acildi' });
          const pg = await deger('__sT.pencere - __hamleT');       // pencere zamanlayicisi ayni (1640 ms alt sinir; eski ortuk ust sinir: 450 + 2500 ms)
          assert.ok(pg >= 1640 && pg < 2950, 'pencere ' + Math.round(pg) + ' ms sonra acildi');
          hataYok();
        });

        await deneA(seviye + ': Tempo teklif acikken ekrandan cikis, sonra red: odeme ve bitis ekrani ayni, sonuc efekti yok', async () => {
          await ac(seviye, 'cardTempo', 'window.TempoKup', 'AppYukle.oyun("tempo").then(function(){ window.__b = ' + TEMPO_BITMIS + '; window.__altin0 = AppGold.get(); return 1; })');
          const b = await deger('__b'), altin0 = await deger('__altin0');
          assert.ok(b.bitti && b.skor > b.rb, JSON.stringify(b));
          await damga();
          await bekle('__teklifSayi === 1', { ad: 'Tempo ikinci sans teklifi acildi' });
          await sureAltinda('__teklifT', 3000, 'Tempo teklifi');
          await deger('slideBack("tempo","home"), 1');
          await gecis('tempo', 'home');
          await deger('__teklif(false), 1');
          await bekle('document.getElementById("tpOver").classList.contains("show")', { ad: 'Tempo bitis ekrani acildi' });
          await kare(12);                                             // negatif iddia (sonuc efekti yok) oncesi: eski 200 ms ~ 12 kare
          assert.deepStrictEqual(await deger('[document.getElementById("tpOver").classList.contains("show"), __say.konfeti, __say.baslik, __say.say, __say.nabiz]'), [true, 0, 0, 0, 0]);
          assert.ok(/Yeni.*Rekor!/.test(await deger('document.getElementById("tpOverBig").textContent')));
          assert.strictEqual(await deger('document.querySelector(".tp-over-skor").textContent'), b.skor.toLocaleString('tr-TR'));
          const toplam = await deger('(function(){ var b = document.querySelector("#tpOverSub .tp-over-odul b"); return b ? Number(b.textContent.replace(/\\D/g, "")) : 0; })()');
          assert.strictEqual(await deger('AppGold.get()') - altin0, toplam);
          assert.strictEqual((await D()).parcacik, 0);
          hataYok();
        });

        await deneA(seviye + ': Suzul teklif sonucu ekran disindayken gelir: odeme ve sonuc ayni, sonuc efekti yok', async () => {
          await ac(seviye, 'cardAtes', 'window.AtesBocegiOyun',
            'AppProgress.atesBocegi = { rekor: 1000, kosu: 3, gun: "", gunJeton: 0 }; window.__bas = { mesafe: 300, puan: 985 }; 1');
          await deger(SUZUL_DENETCI);
          await deger('AtesBocegiOyun.start(), 1'); await bekle('!!window.__durum', { ad: 'Suzul kosusu olustu' });
          await deger('__suzul()');
          await deger('var t = document.getElementById("abTuval"); t.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerId:1,isPrimary:true,pointerType:"touch"})); t.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:1,isPrimary:true,pointerType:"touch"})); 1');
          await bekle('Math.floor(__durum.puan) > 1010', { ad: 'Suzul puani 1010 ustu (rekor gecildi)' });
          await deger('window.__t0 = performance.now(); __suzulAcik = false; __durum.isik = 0; __durum.dokunulmaz = 0; 1');
          await bekle('__teklifSayi === 1', { ad: 'Suzul ikinci sans teklifi acildi' });
          await sureAltinda('__teklifT', 5000, 'Suzul teklifi');
          const k0 = await deger('[__say.konfeti, __say.baslik, __say.say]');
          await deger('slideBack("ates","home"), 1');                // dur() cagrilmadan ekran gecisi: teklif sonucu gec gelir
          await gecis('ates', 'home');
          await deger('__teklif(false), 1');
          await bekle('AppProgress.atesBocegi.rekor > 1000', { ad: 'teklif sonucu islendi (rekor kaydedildi)' });
          await kare(12);                                             // negatif iddia (ekran disinda sonuc efekti yok) oncesi: eski 200 ms ~ 12 kare
          assert.deepStrictEqual(await deger('[__say.konfeti, __say.baslik, __say.say]'), k0, 'ekran disinda sonuc efekti basladi');
          assert.ok(await deger('AppProgress.atesBocegi.rekor') > 1000, 'rekor kaydedilmedi');
          assert.ok(/Rekor!/.test(await deger('document.getElementById("abSonBaslik").innerHTML')));
          assert.strictEqual((await D()).parcacik, 0);
          hataYok();
        });
      }

      await deneA(seviye + ': Tempo rekor ani: "Rekor!" + patlama + konfeti + ' + titreBek + ' (skor cubugu); titreme sirasinda surukleme kaymaz/kopmaz; bir kez', async () => {
        await ac(seviye, 'cardTempo', 'window.TempoKup', 'AppProgress.tempoBest = 1; 1');
        await deger(TEMPO_BOT);
        const rect0 = await deger('__tahtaRect()');
        assert.strictEqual(await deger('__tempoBasla()'), 1);
        for (let k = 1; k <= 6; k++) { await deger('__tempoTasi(' + k / 6 + ')'); await kare(1); }   // bir surukleme adimi = bir tarayici karesi
        await deger('__tempoBirak()');
        // efektler gorulen AYNI yoklamada: titreme CALISIYOR (getAnimations; dusukte tek parlama), tahta olcusu ayni, etiket 'Rekor!'
        await canliBekle('Number(document.getElementById("tpBest").textContent.replace(/\\D/g, "")) > 1 && __say.vurgu >= 1 && __say.titre >= 1 && __say.konfeti >= 1 && __say.patlama >= 1',
          '{ rect: __tahtaRect(), anim: __titreEl ? __titreEl.getAnimations().filter(function(a){ return a.playState === "running"; }).length : -1, parlama: Efekt.durum().parlama, etiket: document.querySelector(".tp-box.cur .l").textContent }', 'Tempo rekor ani (yerlestirme + efektler)');
        const tc = await deger('__canli');
        const ta = await deger('__titreAn');                        // titreme cagri aninda (atomik) gozlem: calisiyor mu, tahta kaydi mi
        if (titreBek === 'titre') assert.ok(ta.anim > 0, 'titreme calismiyor: ' + JSON.stringify(ta)); else assert.ok(ta.parlama === true, 'parlama yok: ' + JSON.stringify(ta));
        assert.strictEqual(ta.rect, rect0, 'tahta titreme baslarken kaymis');
        assert.strictEqual(ta.bozuk, 0, 'tahta titreme boyunca kaydi: ' + JSON.stringify(ta));
        assert.strictEqual(tc.rect, rect0, 'tahta titremeyle kaydi');
        assert.strictEqual(tc.etiket, 'Rekor!');
        const s1 = await deger('Number(document.getElementById("tpBest").textContent.replace(/\\D/g, ""))');
        assert.ok(s1 > 1, 'yerlestirme olmadi');
        assert.deepStrictEqual(await deger('[__say.vurgu, __say.patlama, __say.konfeti, __say.titre]'), [1, 1, 1, 1]);
        assert.deepStrictEqual(await deger('__titre'), [titreBek]);
        assert.deepStrictEqual(await deger('[__vurgu.kutu && __vurgu.cur, __vurgu.metin]'), [true, 'Rekor!']);   // vurgu aninda (sonradan okumak yuk altinda gec kalir)
        // titreme suruyorken (ilk 320 ms) ikinci surukleme: tahta olcusu ayni, parca yerlesir
        assert.strictEqual(await deger('__tahtaRect()'), rect0, 'tahta titremeyle kaydi');
        assert.strictEqual(await deger('__tempoBasla()'), 1);
        for (let k = 1; k <= 6; k++) { await deger('__tempoTasi(' + k / 6 + ')'); await kare(1); }
        assert.strictEqual(await deger('!!document.querySelector(".tp-ghost")'), true, 'surukleme koptu');
        await deger('__tempoBirak()');
        await bekle('Number(document.getElementById("tpBest").textContent.replace(/\\D/g, "")) > ' + s1, { ad: 'ikinci parca yerlesti (rekor > ' + s1 + ')' });
        await kare(4);                                              // negatif iddia (ikinci kez tetiklenmedi) oncesi: eski 60 ms ~ 4 kare
        const s2 = await deger('Number(document.getElementById("tpBest").textContent.replace(/\\D/g, ""))');
        assert.ok(s2 > s1, 'ikinci parca yerlesmedi (' + s1 + ' -> ' + s2 + ')');
        await ekran(seviye + '-tempo-rekor');
        assert.deepStrictEqual(await deger('[__say.vurgu, __say.patlama, __say.konfeti, __say.titre]'), [1, 1, 1, 1], 'ikinci kez tetiklendi');
        await efektBitti(3000, 'Tempo rekor efekti bitti');
        await bekle('document.querySelector(".tp-box.cur .l").textContent === "Skor"', { ad: '"Rekor!" etiketi eski haline dondu' });
        // vurgu suresi sayfa ici saatle: 1800 ms (alt sinir) .. eski ortuk ust sinir 1800 + 1600
        const vs = await deger('__vurgu.bitisT - __vurgu.t');
        assert.ok(vs >= 1750 && vs < 3400, 'vurgu suresi ' + Math.round(vs) + ' ms');
        assert.strictEqual(await deger('document.querySelector(".tp-box.cur .l").textContent'), 'Skor');
        hataYok();
      });

      await deneA(seviye + ': Tempo oyun sonu (rekor): teklif acikken efekt yok; reddedince baslik + konfeti + sayac + altin nabzi, odul ayni', async () => {
        // dosyalar onceden yuklenir, bitmis (teklif bekleyen) kayit uretilir, sonra oyun acilir: start() kaydi yukler, teklifi sorar
        await ac(seviye, 'cardTempo', 'window.TempoKup', 'AppYukle.oyun("tempo").then(function(){ window.__b = ' + TEMPO_BITMIS + '; window.__altin0 = AppGold.get(); return 1; })');
        const b = await deger('__b'), altin0 = await deger('__altin0');
        assert.ok(b.bitti && b.skor > b.rb, JSON.stringify(b));
        await damga();
        await bekle('__teklifSayi === 1', { ad: 'Tempo ikinci sans teklifi acildi' });
        await sureAltinda('__teklifT', 3000, 'Tempo teklifi');
        await kare(3);                                              // negatif iddia (teklif acikken efekt yok) oncesi
        assert.deepStrictEqual(await deger('[document.getElementById("tpOver").classList.contains("show"), __say.konfeti, __say.baslik, __say.say]'), [false, 0, 0, 0]);
        await deger('__teklif(false), 1');
        await bekle('document.getElementById("tpOver").classList.contains("show") && __say.say >= 1', { ad: 'Tempo bitis ekrani + sonuc efektleri' });
        assert.deepStrictEqual(await deger('[document.getElementById("tpOver").classList.contains("show"), __say.konfeti, __say.baslik, __say.say]'), [true, 1, 1, 1]);
        assert.ok(/Yeni.*Rekor!/.test(await deger('document.getElementById("tpOverBig").textContent')));
        await ekran(seviye + '-tempo-sonuc');
        await efektBitti(3000, 'Tempo sonuc efekti bitti');
        const yazi = b.skor.toLocaleString('tr-TR');
        assert.strictEqual(await deger('document.querySelector(".tp-over-skor").textContent'), yazi);
        // odul: odenen altin = ekrandaki "Toplam" (yoksa 0); efekt yalniz gosterir
        const toplam = await deger('(function(){ var b = document.querySelector("#tpOverSub .tp-over-odul b"); return b ? Number(b.textContent.replace(/\\D/g, "")) : 0; })()');
        assert.strictEqual(await deger('AppGold.get()') - altin0, toplam);
        hataYok();
      });

      await deneA(seviye + ': Suzul rekor ani (eski 1000): "Rekor!" + patlama + his(4) (tuval; ' + titreBek + '); ikinci sans sonrasi tekrar yok; sonuc karti efektleri', async () => {
        await ac(seviye, 'cardAtes', 'window.AtesBocegiOyun',
          'AppProgress.atesBocegi = { rekor: 1000, kosu: 3, gun: "", gunJeton: 0 }; window.__bas = { mesafe: 300, puan: 985 }; 1');
        await deger(SUZUL_DENETCI);
        await deger('AtesBocegiOyun.start(), 1'); await bekle('!!window.__durum', { ad: 'Suzul kosusu olustu' });
        await deger('__suzul()');
        await deger('var t = document.getElementById("abTuval"); t.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerId:1,isPrimary:true,pointerType:"touch"})); t.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:1,isPrimary:true,pointerType:"touch"})); 1');
        await bekle('Math.floor(__durum.puan) > 1000', { ad: 'Suzul puani 1000 ustu (rekor ani)' });
        await canliBekle('__say.vurgu >= 1 && __say.patlama >= 1 && (window.__hisArg || []).indexOf(4) >= 0', '{ d: Efekt.durum(), etiket: document.querySelector(".ab-kutu.cur .l").textContent }', 'Suzul rekor ani efektleri');
        const sc = await deger('__canli');                          // efektler gorulen yoklamada canli: havuz dolu, rAF suruyor, etiket Rekor!
        assert.ok(sc.d.parcacik > 0 && sc.d.parcacik <= tavan && sc.d.raf && sc.etiket === 'Rekor!', 'canli: ' + JSON.stringify(sc));
        await bekle('Efekt.hisDurum().son && Efekt.hisDurum().son.seviye === 4', { ad: 'Suzul rekor his(4) uygulandi' });
        const sa = await deger('Efekt.hisDurum()');                 // dusukte yalniz parlama, yuksek / ortada tuval sallanir
        assert.deepStrictEqual([sa.son.sallama, sa.sayac.parlama >= 1], [titreBek === 'titre', true], 'his: ' + JSON.stringify(sa));
        await kare(8);                                              // negatif iddia (konfeti 0, tek tetik) oncesi
        assert.deepStrictEqual(await deger('[__say.vurgu, __say.patlama, __say.titre, __say.konfeti, __hisArg.filter(function(x){ return x === 4; }).length]'), [1, 1, 0, 0, 1]);
        assert.deepStrictEqual(await deger('__titre'), []);
        assert.deepStrictEqual(await deger('[__vurgu.kutu && __vurgu.cur, __vurgu.metin]'), [true, 'Rekor!']);   // vurgu aninda (sonradan okumak yuk altinda gec kalir)
        assert.strictEqual(await deger('__durum.bitti'), 0, 'oyun durdu');
        const d = await deger('__goz'); assert.ok(d.parcacik > 0 && d.parcacik <= tavan, JSON.stringify(d));
        await ekran(seviye + '-suzul-rekor');
        await efektBitti(3000, 'Suzul rekor efekti bitti');
        await bekle('document.querySelector(".ab-kutu.cur .l").textContent !== "Rekor!"', { ad: 'Suzul rekor etiketi eski haline dondu' });
        const vs = await deger('__vurgu.bitisT - __vurgu.t');        // vurgu suresi sayfa ici saatle
        assert.ok(vs >= 1750 && vs < 3400, 'vurgu suresi ' + Math.round(vs) + ' ms');
        // olum -> ikinci sans teklifi: sonuc efekti yok
        await deger('window.__t0 = performance.now(); __suzulAcik = false; __durum.isik = 0; __durum.dokunulmaz = 0; 1');
        await bekle('__teklifSayi === 1', { ad: 'Suzul ikinci sans teklifi acildi' });
        await sureAltinda('__teklifT', 5000, 'Suzul teklifi');
        await kare(3);                                              // negatif iddia (teklif acikken sonuc efekti yok) oncesi
        assert.deepStrictEqual(await deger('[document.getElementById("abSonuc").classList.contains("show"), __say.konfeti, __say.baslik, __say.say]'), [false, 0, 0, 0]);
        const p0 = await deger('__durum.puan');
        await deger('__teklif(true); __suzul(); 1');
        // geri sayim (dunya donuk, kare tabanli) bitti ve kosu surerek puan artiyor
        await bekle('__durum.bitti === 0 && !document.getElementById("abGeriSayim").classList.contains("show") && __durum.puan > ' + p0 + ' + 1', { ad: 'ikinci sans: geri sayim bitti, kosu suruyor' });
        assert.strictEqual(await deger('__durum.bitti'), 0);
        // rekor his(4) bir kez + ilk olum his(4) (HIS_OLAY.suzulOlum): 2; rekor ani tekrar yok
        assert.deepStrictEqual(await deger('[__say.vurgu, __say.patlama, __say.titre, __hisArg.filter(function(x){ return x === 4; }).length]'), [1, 1, 0, 2], 'ikinci sanstan sonra tekrar tetiklendi');
        // ikinci olum: hak kullanildi -> dogrudan sonuc karti, yeni rekor efektleri
        await sinifIzle('abSonuc', 'show', 'sonuc');
        await deger('window.__t0 = performance.now(); __suzulAcik = false; __durum.isik = 0; __durum.dokunulmaz = 0; 1');
        await bekle('document.getElementById("abSonuc").classList.contains("show") && __say.konfeti >= 1 && __say.baslik >= 1 && __say.say >= 1', { ad: 'Suzul sonuc karti + yeni rekor efektleri' });
        await sureAltinda('__sT.sonuc', 5000, 'Suzul sonuc karti');
        await kare(9);                                              // eski 150 ms
        assert.strictEqual(await deger('__teklifSayi'), 1);
        assert.deepStrictEqual(await deger('[__say.konfeti, __say.baslik, __say.say]'), [1, 1, 1]);
        assert.ok(/Rekor!/.test(await deger('document.getElementById("abSonBaslik").innerHTML')));
        await ekran(seviye + '-suzul-sonuc');
        await efektBitti(3000, 'Suzul sonuc efekti bitti');
        const p = await deger('AppProgress.atesBocegi.rekor');
        assert.strictEqual(await deger('document.querySelector(".ab-sonpuan").textContent'), p.toLocaleString('tr-TR'));
        hataYok();
      });

      await deneA(seviye + ': tarayicida efekt API (konfeti/patlama/titre/say, 60 kare) Math.random cagirmaz', async () => {
        await ac(seviye, 'cardTempo', 'window.TempoKup', null);
        const n = await deger('(function(){ var r0 = __rasgele, el = document.getElementById("tpScore"); Efekt.konfeti(); Efekt.patlama(100, 100); Efekt.titre(el.parentNode); ' +
          'Efekt.say(el, 50); return new Promise(function(c){ var k = 0; requestAnimationFrame(function f(){ if (++k < 60) requestAnimationFrame(f); else c(__rasgele - r0); }); }); })()');
        assert.strictEqual(n, 0);
        hataYok();
      });
    }

    // ---- HIS (gorev-guncelleme-3 IS 5): 2048 deger kademeli sallama, hedef kutlamasi tek sallama, sallarken kaydirma, ayar anahtari.
    // Yalniz yuksek kalite (kalite seviyeleri birimde ve yukaridaki hedef kutlamasi denemesinde). Sabit bekleme yok: kosul / kare.
    console.log('headless: his (yuksek)');
    const WRAP = 'document.querySelector("#screen-game-2048 .board-wrap")';
    // tahta kapsayicisinda baslayan her sallama (Efekt.his -> el.animate) sayfa ici kaydedilir: sure, kare sayisi, olcek var mi
    const SALLAMA_IZ = '(function(){ var w = ' + WRAP + '; if (w.__iz) return 1; w.__iz = 1; var an = w.animate; window.__sall = [];' +
      ' w.animate = function(k, o){ var a = an.apply(this, arguments); __sall.push({ sure: o && o.duration, kare: k.length, olcek: /scale/.test(k[1].transform), t: performance.now() }); return a; }; return 1; })()';
    const h2048Ac = async (hazirlik, boyut) => {
      await ac('yuksek', 'cardHedef2048', 'window.Game2048', hazirlik);
      await deger('Game2048.start(' + boyut + '); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
      await deger(SALLAMA_IZ);
    };
    // tahtayi kur, sola kaydir; his uygulanana kadar bekle (+3 kare: ikinci uygulama olmadi); donus: yeni sallamalar + his durumu
    const hisHamle = async (karolar, ad) => {
      await bekle('Efekt.hisDurum().aktif === 0 && ' + WRAP + '.getAnimations().length === 0', { ad: ad + ': onceki his bitti' });
      const u0 = await deger('Efekt.hisDurum().sayac.uygulanan'), n0 = await deger('__sall.length');
      await deger('(function(){ var T = Game2048._test; T.temizle(); ' + JSON.stringify(karolar) + '.forEach(function(k){ T.karoKoy(k[0], k[1], k[2]); }); T.hamle("left"); return 1; })()');
      await bekle('Efekt.hisDurum().sayac.uygulanan > ' + u0, { ad: ad + ': his uygulandi' });
      await kare(3);
      return deger('({ yeni: __sall.slice(' + n0 + '), d: Efekt.hisDurum(), u: Efekt.hisDurum().sayac.uygulanan - ' + u0 + ', kutlama: Game2048._test.durum().kutlamaAcik })');
    };
    // Sallama (olcek vurusu) surerken asagi kaydirma, ATOMIK (yuk altinda da belirlenimci): tek rAF geri cagirisinda his(6) uygulanir
    // (seviye 6 beklemesi bitene kadar her karede yeniden denenir), sallama animasyonu durdurulup olcek tepesine (78 ms) alinir,
    // olcek okunur, sentetik TouchEvent ile kaydirilir (2048 dinleyicisi ekran ogesinde; hamlenin ilk render'i ayni gorevde olcer),
    // karo genislikleri okunur, animasyon yeniden oynatilir. Hicbir adim sure penceresine yetismeye dayanmaz.
    const KAYDIR_SALLARKEN = 'new Promise(function(c){ var w = ' + WRAP + ', sc = document.getElementById("screen-game-2048"), k = 0;' +
      ' function olcek(){ var m = getComputedStyle(w).transform; if (!m || m === "none") return 1; var v = /matrix\\(([^,]+),\\s*([^,]+)/.exec(m); return v ? Math.hypot(Number(v[1]), Number(v[2])) : 1; }' +
      ' requestAnimationFrame(function f(){ Efekt.his(6, w); if (!Efekt._hisBosalt()) { if (++k < 900) requestAnimationFrame(f); else c({ hata: "his(6) uygulanmadi" }); return; }' +
      '  var an = w.getAnimations(); if (an.length !== 1) { c({ hata: "sallama sayisi " + an.length }); return; }' +
      '  an[0].pause(); an[0].currentTime = 78; var s = olcek();' +
      '  var r = document.getElementById("board").getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height * 0.3, s0 = JSON.stringify(Game2048._test.durum().karolar);' +
      '  function dokun(tur, yy){ var t = new Touch({ identifier: 7, target: sc, clientX: x, clientY: yy }); sc.dispatchEvent(new TouchEvent(tur, { bubbles: true, cancelable: true, touches: tur === "touchend" ? [] : [t], changedTouches: [t] })); }' +
      '  dokun("touchstart", y); dokun("touchmove", y + 40); dokun("touchend", y + 90);' +
      '  var g = [].map.call(document.querySelectorAll("#tileLayer .tile"), function(e){ return e.style.width; }), s1 = olcek(), hareket = JSON.stringify(Game2048._test.durum().karolar) !== s0;' +
      '  an[0].play(); c({ olcek: s, olcekSonra: s1, hareket: hareket, kare: k, genislik: g }); }); })';

    await deneA('his: 2048 128 / 1024 / 2048 birlesmesi seviye 1 / 4 / 6 (sure 180 / 380 / 650); ayni hamlede coklu birlesme tek sallama (en yuksek); sallarken kaydirma calisir, karo olculeri bozulmaz', async () => {
      await h2048Ac('AppProgress.boards = [5,6]; 1', 5);           // 6x6 zaten acik: 2048 kutlamasiz (yalniz birlesme his'i)
      let h = await hisHamle([[0, 0, 64], [0, 1, 64], [4, 0, 2], [4, 1, 2]], '128');
      assert.deepStrictEqual([h.d.son.seviye, h.u, h.yeni.length, h.yeni[0].sure, h.yeni[0].olcek], [1, 1, 1, 180, false], '128: ' + JSON.stringify(h));
      h = await hisHamle([[0, 0, 512], [0, 1, 512], [2, 0, 128], [2, 1, 128], [4, 0, 256], [4, 1, 256]], '1024 + 256 + 512');
      assert.deepStrictEqual([h.d.son.seviye, h.u, h.yeni.length, h.yeni[0].sure], [4, 1, 1, 380], 'coklu: ' + JSON.stringify(h));
      assert.ok(h.d.sayac.istek >= 1 && Math.abs(h.d.son.genlik - 8) < 1e-9, JSON.stringify(h.d.son));
      const ref = await deger('document.querySelector("#tileLayer .tile").style.width');   // sallanmayan olcu
      h = await hisHamle([[0, 0, 1024], [0, 1, 1024]], '2048');
      assert.deepStrictEqual([h.d.son.seviye, h.u, h.yeni.length, h.yeni[0].sure, h.yeni[0].olcek, h.kutlama], [6, 1, 1, 650, true, false], '2048: ' + JSON.stringify(h));
      // sallama (olcek vurusu) surerken asagi kaydirma (atomik): hamle olur, ayni gorevde yazilan karo genislikleri sallanmayan olcuyle ayni
      const k = await deger(KAYDIR_SALLARKEN);
      assert.ok(!k.hata && k.olcek > 1.01 && k.olcekSonra === k.olcek && k.hareket, 'kaydirma olcek vurusu sirasinda degil / hamle yok: ' + JSON.stringify(k));
      assert.ok(k.genislik.length > 0 && k.genislik.every(g => g === ref), 'sallarken karo olcusu bozuldu: ' + ref + ' / ' + JSON.stringify(k.genislik));
      await bekle('Game2048._test.durum().karolar.some(function(t){ return t[2] === 2048 && t[0] > 0 && t[1] === 0; })', { ad: 'sallarken kaydirma hamlesi (2048 asagi indi)' });
      // sallama bitti, karolar oturdu: her karo bir hucrenin ustunde, genislik ayni
      await bekle('Efekt.hisDurum().aktif === 0 && ' + WRAP + '.getAnimations().length === 0 && [].every.call(document.querySelectorAll("#tileLayer .tile"), function(e){ return e.getAnimations().length === 0; })', { ad: 'sallama bitti, karolar oturdu' });
      const yer = await deger('(function(){ var h = [].map.call(document.querySelectorAll("#board .cell-bg"), function(e){ return e.getBoundingClientRect(); });' +
        ' return [].map.call(document.querySelectorAll("#tileLayer .tile"), function(e){ var r = e.getBoundingClientRect(); return [e.style.width, h.some(function(c){ return Math.abs(c.left - r.left) < 0.6 && Math.abs(c.top - r.top) < 0.6; })]; }); })()');
      assert.ok(yer.every(y => y[0] === ref && y[1]), 'karo yerlesimi: ' + JSON.stringify(yer));
      assert.strictEqual(await deger('getComputedStyle(' + WRAP + ').transform'), 'none', 'sallama bitince transform kalmis');
      // parlama (sure * 1,1) bitince katman gizlenir (onfinish)
      await bekle('!Efekt.hisDurum().parliyor && getComputedStyle(document.querySelector(".efekt-his")).display === "none"', { ad: 'parlama bitti, katman gizlendi' });
      hataYok();
    });

    await deneA('his: hedef karo kutlamasi (5x5 2048, 6x6 4096) maks seviye TEK sallama (birlesme + kutlama birlesir), cift sallama yok', async () => {
      for (const [boyut, hazirlik, deger2] of [[5, null, 1024], [6, 'AppProgress.boards = [5,6]; AppProgress.h2048OnMesaj = 1; 1', 2048]]) {
        await h2048Ac(hazirlik, boyut);
        await deger('Game2048._test.temizle(); Game2048._test.karoKoy(0,0,' + deger2 + '); Game2048._test.karoKoy(0,1,' + deger2 + '); Game2048._test.hamle("left"), 1');
        await bekle('Game2048._test.durum().kutlamaAcik && Efekt.hisDurum().sayac.uygulanan >= 1', { ad: boyut + 'x' + boyut + ' kutlama + his' });
        await canliBekle('__sall.length >= 1', '{ calisan: ' + WRAP + '.getAnimations().length }', boyut + 'x' + boyut + ' sallama basladi');
        assert.ok((await deger('__canli')).calisan <= 1, 'ayni anda birden cok sallama');
        await kare(10);
        const d = await deger('({ s: __sall, h: Efekt.hisDurum() })');
        assert.deepStrictEqual([d.s.length, d.s[0].sure, d.h.son.seviye, d.h.sayac.uygulanan, d.h.sayac.sallama, d.h.sayac.parlama], [1, 650, 6, 1, 1, 1], boyut + ': ' + JSON.stringify(d));
        assert.ok(d.h.sayac.istek >= 2, 'birlesme + kutlama istegi: ' + JSON.stringify(d.h.sayac));
        assert.deepStrictEqual(await deger('__titre'), []);
      }
      hataYok();
    });

    await deneA('"Efektleri azalt" anahtari: varsayilan kapali; acinca html[data-hafif] + .phone.reduced-motion, his yalniz parlama; kalici (ait_efekt, ilerleme kaydina girmez); eski "Animasyonlari azalt" kaydi tasinir', async () => {
      // ?kalite= zorlamasi yok: anahtarin kendi kaydi denenir
      const yukle = async () => {
        await deger('window.__eskiSayfa = 1');
        await gonder('Page.navigate', { url: koken + '/index.html' });
        await bekle('!window.__eskiSayfa && document.readyState === "complete" && !!window.AppFX && !!document.getElementById("efektSwitch")', { zaman: 60000, ad: 'sayfa yeniden yuklendi' });
      };
      const durum = () => deger('[document.getElementById("efektSwitch").getAttribute("aria-checked"), document.documentElement.getAttribute("data-hafif"), document.querySelector(".phone").classList.contains("reduced-motion"), JSON.parse(localStorage.getItem("ait_efekt")).elle]');
      cdp.hatalar.length = 0;
      await gonder('Storage.clearDataForOrigin', { origin: koken, storageTypes: 'all' });
      await yukle();
      assert.deepStrictEqual(await durum(), ['false', null, false, null], 'varsayilan');
      await deger('document.getElementById("efektSwitch").click(), 1');
      assert.deepStrictEqual(await durum(), ['true', '1', true, true], 'acildi');
      assert.strictEqual(await deger('/efekt|hafif/.test(String(localStorage.getItem("ait_settings")) + String(localStorage.getItem("ait_progress")))'), false, 'ayar ilerleme / ayarlar kaydina girdi');
      await yukle();
      assert.deepStrictEqual(await durum(), ['true', '1', true, true], 'yeniden acilista kalici degil');
      // aciksa 2048'de his(4): sallama yok, parlama var
      await deger('document.getElementById("cardHedef2048").click(), 1');
      await bekle('window.Game2048 && window.Efekt', { zaman: 60000, ad: 'oyun yuklendi' }); await gecis('home', 'boards2048');
      await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
      await deger(SALLAMA_IZ);
      await deger('Efekt.his(4, ' + WRAP + '), 1');
      await bekle('Efekt.hisDurum().sayac.uygulanan === 1', { ad: 'his uygulandi' });
      assert.deepStrictEqual(await deger('[__sall.length, Efekt.hisDurum().sayac.sallama, Efekt.hisDurum().sayac.parlama, Efekt.hisDurum().son.sallama, Efekt.titre(' + WRAP + ', 320, 4)]'), [0, 0, 1, false, 'parla'], 'aciksa salladi');
      // kapat: kalici, sallama geri gelir
      await yukle();
      await deger('document.getElementById("efektSwitch").click(), 1');
      assert.deepStrictEqual(await durum(), ['false', null, false, false]);
      await yukle();
      assert.deepStrictEqual(await durum(), ['false', null, false, false], 'kapali kalici degil');
      // eski surum kaydi: "Animasyonlari azalt" elle acik, yeni anahtar yok -> acik baslar, eski anahtar silinmez
      await deger('localStorage.removeItem("ait_efekt"); localStorage.setItem("ait_settings", JSON.stringify({ sfx: 70, reducedMotion: true, rmElle: true })), 1');
      await yukle();
      assert.deepStrictEqual(await durum(), ['true', '1', true, true], 'eski kayit tasinmadi');
      assert.strictEqual(JSON.parse(await deger('localStorage.getItem("ait_settings")')).reducedMotion, true, 'eski kayit silindi');
      hataYok();
    });
    // ---- HIS (gorev-guncelleme-3 IS 6): Tempo, Suzul, Kacis, Sirala. Yalniz yuksek kalite; sabit bekleme yok (kosul / kare / atomik). ----
    console.log('headless: his oyunlar (yuksek)');
    // bir ogede baslayan her Web Animations sallamasi sayfa ici kaydedilir (__sall2: sure, olcek var mi)
    const animIz = secici => deger('(function(){ var w = document.querySelector(' + JSON.stringify(secici) + '); window.__sall2 = []; if (w.__iz2) return 1; w.__iz2 = 1; var an = w.animate;' +
      ' w.animate = function(k, o){ var a = an.apply(this, arguments); __sall2.push({ sure: o && o.duration, olcek: /scale/.test(k[1] && k[1].transform) }); return a; }; return 1; })()');
    // Tempo: yarim oyun kaydi (tahta satirlari bit maskesi, tepside uc 1x1 parca), tempo dosyalari once yuklenir
    const TEMPO_KUR = satirlar => 'AppYukle.oyun("tempo").then(function(){ var C = TempoCekirdek, o = new C.Oyun().basla(); o.b = ' + JSON.stringify(satirlar) + ';' +
      ' o.tepsi = [0, 1, 2].map(function(){ return { s: 0, kullanildi: false }; }); o.hamle = 1; o.seri = 0; o.sabir = 0;' +
      ' var r = []; for (var k = 0; k < 64; k++) r.push((o.b[Math.floor(k / 8)] & (1 << (k % 8))) ? 1 : -1);' +
      ' AppProgress.tempoBest = 0; AppProgress.tempoOyun = { k: o.kayit(), r: r, t: [0, 1, 2], rb: 0, tb: 0 }; return 1; })';
    const tempoAc = async satirlar => {
      await ac('yuksek', 'cardTempo', 'window.TempoKup', TEMPO_KUR(satirlar));
      await deger(TEMPO_BOT); await animIz('#tpBoardWrap');
    };
    const tempoKoy = async () => {
      assert.strictEqual(await deger('__tempoBasla()'), 1, 'surukleme baslamadi');
      await deger('__tempoTasi(0.5), 1'); await kare(2); await deger('__tempoTasi(1), 1'); await kare(2); await deger('__tempoBirak(), 1');
    };

    await deneA('his: Tempo tam ekran temizligi -> seviye 6 (tahta sarmali sallanir, olcek vurusu) + konfeti; tek hat -> seviye 1', async () => {
      await tempoAc([127, 0, 0, 0, 0, 0, 0, 0]);                 // ust satirda 7 dolu hucre: 1x1 parca (0,7) satiri ve tahtayi temizler
      await tempoKoy();
      await canliBekle('Efekt.hisDurum().sayac.uygulanan >= 1', '{ konfeti: document.querySelectorAll(".tp-kutlama i").length, tam: !!document.querySelector(".tp-fullclear") }', 'Tempo tam temizlik his');
      const c = await deger('__canli'), d = await deger('({ h: Efekt.hisDurum(), s: __sall2, a: __hisArg })');
      assert.ok(c.tam && c.konfeti > 0, 'tam temizlik konfetisi yok: ' + JSON.stringify(c));
      assert.deepStrictEqual([d.h.son.seviye, d.h.sayac.uygulanan, d.s.length, d.s[0].sure, d.s[0].olcek], [6, 1, 1, 650, true], JSON.stringify(d));
      await tempoAc([127, 1, 0, 0, 0, 0, 0, 0]);                 // ust satir temizlenir, alt satirda hucre kalir: tek hat (tam degil)
      await tempoKoy();
      await bekle('Efekt.hisDurum().sayac.uygulanan >= 1', { ad: 'Tempo tek hat his' });
      await kare(3);
      const t = await deger('({ h: Efekt.hisDurum(), s: __sall2, tam: !!document.querySelector(".tp-fullclear") })');
      assert.deepStrictEqual([t.h.son.seviye, t.h.sayac.uygulanan, t.s.length, t.s[0].sure, t.tam], [1, 1, 1, 180, false], JSON.stringify(t));
      hataYok();
    });

    await deneA('his: Tempo tahta sallanirken (seviye 6, olcek vurusu) surukleme: hayalet parmagi sallanmayan olcuyle izler, parca hedef hucreye konur', async () => {
      await tempoAc([0, 0, 0, 0, 0, 0, 0, 0]);
      // ATOMIK: tek rAF geri cagirisinda his(6) uygulanir, sallama durdurulur; t = 0'da (transformsuz) hedef / parmak noktasi ve hucre boyu
      // olculur, sonra olcek tepesine (78 ms) alinip surukleme baslar, tasinir, birakilir; sonuc okunur, sallama yeniden oynar.
      const r = await deger('new Promise(function(c){ var w = document.getElementById("tpBoardWrap"), k = 0;' +
        ' function mat(){ var v = /matrix\\(([^)]+)\\)/.exec(getComputedStyle(w).transform); return v ? v[1].split(",").map(Number) : [1, 0, 0, 1, 0, 0]; }' +
        ' requestAnimationFrame(function f(){ Efekt.his(6, w); if (!Efekt._hisBosalt()) { if (++k < 900) requestAnimationFrame(f); else c({ hata: "his(6) uygulanmadi" }); return; }' +
        '  var an = w.getAnimations(); if (an.length !== 1) { c({ hata: "sallama " + an.length }); return; }' +
        '  an[0].pause(); an[0].currentTime = 0; var m0 = mat(), h = __tempoHedef(), boy = document.querySelector("#tpBoard .tp-cell").getBoundingClientRect().width;' +
        '  an[0].currentTime = 78; var m = mat();' +
        '  window.__tpH = h; h.pe.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 5, isPrimary: true, pointerType: "touch", clientX: h.x0, clientY: h.y0, button: 0 }));' +
        '  __tempoTasi(1); var g = document.querySelector(".tp-ghost"), gt = g ? g.style.transform : "";' +
        '  __tempoBirak();' +
        '  var dolu = [].map.call(document.querySelectorAll("#tpBoard .tp-cell"), function(e, i){ return e.classList.contains("filled") ? i : -1; }).filter(function(i){ return i >= 0; });' +
        '  an[0].play();' +
        '  var px = h.x0 + (h.x - h.x0) * 1.08, py = h.y0 + (h.y - h.y0) * 1.08;' +
        '  c({ m0: m0, m: m, gt: gt, beklenen: [px - boy / 2, py - boy - 38], dolu: dolu }); }); })');
      assert.ok(!r.hata, JSON.stringify(r));
      assert.deepStrictEqual(r.m0, [1, 0, 0, 1, 0, 0], 't = 0 transformsuz degil');
      assert.ok(r.m[0] > 1.005 && Math.hypot(r.m[4], r.m[5]) > 2, 'surukleme sallama sirasinda degil: ' + JSON.stringify(r.m));
      const gx = (/translate3d\(([-\d.]+)px,\s*([-\d.]+)px/.exec(r.gt) || []).slice(1).map(Number);   // hayalet konumu (toFixed(1) yazilir)
      assert.ok(gx.length === 2 && Math.abs(gx[0] - r.beklenen[0]) < 0.06 && Math.abs(gx[1] - r.beklenen[1]) < 0.06, 'hayalet sallamayla kaydi: ' + r.gt + ' / ' + JSON.stringify(r.beklenen));
      assert.deepStrictEqual(r.dolu, [0], 'parca hedef hucreye (0,0) konmadi: ' + JSON.stringify(r.dolu));
      hataYok();
    });

    await deneA('his: Suzul tavana carpma (sersem) -> seviye 3 tuvalde; sallarken olculen alan, tuval yerlesim kutusu ve cozunurlugu ayni, kosu surer', async () => {
      await ac('yuksek', 'cardAtes', 'window.AtesBocegiOyun', 'AppProgress.atesBocegi = { rekor: 0, kosu: 3, gun: "", gunJeton: 0 }; window.__bas = { mesafe: 300, puan: 0 }; 1');
      await deger(SUZUL_DENETCI);
      await deger('AtesBocegiOyun.start(), 1'); await bekle('!!window.__durum', { ad: 'Suzul kosusu olustu' });
      await deger('__suzul()');
      await deger('var t = document.getElementById("abTuval"); t.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerId:1,isPrimary:true,pointerType:"touch"})); t.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:1,isPrimary:true,pointerType:"touch"})); 1');
      await bekle('__durum.puan > 2 && !__durum.bitti', { ad: 'Suzul kosusu suruyor' });
      const GEO = '[document.getElementById("abAlan").getBoundingClientRect(), document.getElementById("abTuval")].map(function(x, i){ return i ? [x.offsetLeft, x.offsetTop, x.offsetWidth, x.offsetHeight, x.width, x.height].join(",") : [x.left, x.top, x.width, x.height].join(","); }).join(" | ")';
      const ilk = await deger(GEO);
      // denetci durur, bocek tavanin hemen altinda yukari hizla: sonraki adimda tavana carpar (cekirdek 'sersem' olayi)
      await deger('window.__hisArg = []; __suzulAcik = false; (function(){ var d = __durum; d.y = 4.2; d.vy = -40; d.ay = -170; d.sersem = 0; d.isik = 1; d.dokunulmaz = 1; })(), 1');
      await bekle('__hisArg.indexOf(3) >= 0 && Efekt.hisDurum().son && Efekt.hisDurum().son.seviye === 3', { ad: 'Suzul sersem his(3)' });
      // ATOMIK: tuval sallamasi durdurulup 120 ms'ye alinir (gerekirse yeniden tetiklenir), transform ve geometri ayni gorevde okunur
      const r = await deger('new Promise(function(c){ var t = document.getElementById("abTuval"), k = 0; requestAnimationFrame(function f(){' +
        ' var an = t.getAnimations(); if (!an.length) { Efekt.his(3, t); Efekt._hisBosalt(); an = t.getAnimations(); }' +
        ' if (!an.length) { if (++k < 900) requestAnimationFrame(f); else c({ hata: "sallama yok" }); return; }' +
        ' an[0].pause(); an[0].currentTime = 120; var tr = getComputedStyle(t).transform, g = ' + GEO + '; an[0].play(); c({ tr: tr, g: g, sersem: __durum.sersem > 0 }); }); })');
      assert.ok(!r.hata && r.tr !== 'none', 'tuval sallanmiyor: ' + JSON.stringify(r));
      assert.strictEqual(r.g, ilk, 'sallama olcu / cozunurluk degistirdi');
      assert.strictEqual(await deger('Efekt.hisDurum().son.sallama'), true);
      await deger('__suzul()');
      await bekle('!__durum.bitti && !(__durum.sersem > 0) && Efekt.hisDurum().aktif === 0', { ad: 'sersem bitti, kosu suruyor' });
      assert.strictEqual(await deger(GEO), ilk);
      assert.strictEqual(await deger('getComputedStyle(document.getElementById("abTuval")).transform'), 'none');
      hataYok();
    });

    await deneA('his: Kacis kalp kaybi -> seviye 2 (.kc-board-wrap sallanir)', async () => {
      await ac('yuksek', 'cardKacis', 'window.Kacis', 'AppProgress.unlocked = 5; 1');
      await deger('document.getElementById("kcModeNormal").click(), 1'); await gecis('kacisMode', 'kacisLevels');
      await bekle('!!document.querySelector(".kc-node-active[data-level=\\"5\\"]")', { ad: 'Kacis haritasi' });
      await deger('document.querySelector(".kc-node-active[data-level=\\"5\\"]").click(), 1'); await gecis('kacisLevels', 'kacisLevel1');
      // hucre div'leri (.kc-snake) yok: dokunma tek dinleyici + hucre hesabi (kacis.js kcDokunulan); yilan = govde SVG'si
      await bekle('document.querySelectorAll("#kcSnakeLayer svg.kc-govde").length > 0', { ad: 'Kacis yilanlari kuruldu' });
      await animIz('#screen-kacis-level1 .kc-board-wrap');
      await deger('window.__hisArg = []; 1');
      // yilanlara sirayla dokun: ilk engelli yilanda kalp gider (engelsizler cikar)
      // dokunus: yilanin kafa hucresine (Kacis.dokunmaNoktasi) yilan katmaninda gercek koordinatli click
      const k = await deger('(function(){ var ids = Kacis.yilanlar().map(function(s){ return s.id; }), L = document.getElementById("kcSnakeLayer");' +
        ' function kayip(){ return document.querySelectorAll("#kcHearts .kc-heart.lost").length; }' +
        ' for (var i = 0; i < ids.length; i++) { var p = Kacis.dokunmaNoktasi(ids[i]); if (!p) continue;' +
        '  var h0 = kayip(); L.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: p.x, clientY: p.y })); if (kayip() > h0) return { kayip: 1, n: ids.length, sira: i }; } return { kayip: 0, n: ids.length }; })()');
      assert.strictEqual(k.kayip, 1, 'kalp kaybi olmadi: ' + JSON.stringify(k));
      await bekle('Efekt.hisDurum().sayac.uygulanan >= 1', { ad: 'Kacis kalp his' });
      await kare(3);
      const d = await deger('({ h: Efekt.hisDurum(), s: __sall2, a: __hisArg })');
      assert.deepStrictEqual([d.a, d.h.son.seviye, d.h.sayac.uygulanan, d.s.length, d.s[0].sure], [[2], 2, 1, 1, 240], JSON.stringify(d));
      hataYok();
    });

    // "Efektleri azalt" gercekten efektsiz: hafif modda gorunen ekranda (sahne disi ekranlar haric) suren SONSUZ CSS / Web animasyonu yok.
    // Sonlu animasyonlar (ekran gecisi, dokum, belirme) serbest; oyun ici bilgi veren sabit vurgular kalir.
    await deneA('hafif: ana ekran, Market, Kacis / Sirala haritasi, Tempo, 2048, Suzul: gorunen ekranda sonsuz animasyon yok', async () => {
      const SONSUZ = '(function(){ return document.getAnimations().filter(function(a){ var e = a.effect, t = e && e.target, s = t && t.closest && t.closest(".app-screen");' +
        ' return a.playState === "running" && e.getComputedTiming().iterations === Infinity && !(s && s.classList.contains("offstage")); })' +
        '.map(function(a){ var t = a.effect.target; return (a.animationName || "waapi") + "@" + (t.id || t.className || t.tagName); }); })()';
      const bul = {};
      const topla = async ad => { await kare(30); const L = await deger(SONSUZ); if (L.length) bul[ad] = L; };
      await ac('dusuk', 'cardKacis', 'window.KacisMod', 'AppProgress.unlocked = 12; 1');
      await topla('kacisMode');
      await deger('document.getElementById("kcModeNormal").click(), 1'); await gecis('kacisMode', 'kacisLevels'); await topla('kacisLevels');
      await deger('document.querySelector(".kc-node-active").click(), 1'); await gecis('kacisLevels', 'kacisLevel1'); await kare(60); await topla('kacisLevel1');
      await ac('dusuk', 'cardSuSirala', 'window.SuSiralaOyun', 'AppProgress.ssAcik = 12; 1');
      await deger('document.getElementById("ssModeNormal").click(), 1'); await gecis('ssMod', 'ssHarita'); await topla('ssHarita');
      await deger('SuSiralaOyun.bolumBaslat(5), 1'); await gecis('ssHarita', 'ssOyun'); await topla('ssOyun');
      await ac('dusuk', 'cardTempo', 'window.TempoKup', null); await topla('tempo');
      await ac('dusuk', 'cardHedef2048', 'window.Game2048', null);
      await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048'); await topla('game2048');
      await ac('dusuk', 'cardAtes', 'window.AtesBocegiOyun', null); await topla('ates');
      await deger('history.back(), 1'); await gecis('ates', 'home'); await topla('home');
      await deger('MarketEkran.ac(), 1'); await kare(60); await topla('market');
      await deger('document.querySelector("#mkUstSekme [data-mod=envanter]").click(), 1'); await kare(60); await topla('envanter');
      assert.deepStrictEqual(bul, {}, 'hafif modda suren sonsuz animasyon');
      hataYok();
    });

    // Ekran disi dongu yok: bir oyuna girip ana ekrana donunce oyunun rAF dongusu durur. Sayac: sayfa icinde requestAnimationFrame
    // sarmalayicisi (oyunlar cagri aninda window.requestAnimationFrame'i okur) ve cagiran dosya:satir; olcum penceresi 90 kare.
    await deneA('ekran disi dongu yok: oyundan / Market\'ten ana ekrana donunce rAF durur; sahne disi ekranda sonsuz animasyon yok', async () => {
      const SARMA = '(' + function () {
        if (window.__rafSar) return 1;
        window.__rafSar = 1; window.__rafSay = 0; window.__rafKim = {};
        var o = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = function (f) {
          var m = (new Error().stack || '').match(/js\/\w+\.js:\d+/), k = m ? m[0] : '?';
          window.__rafSay++; window.__rafKim[k] = (window.__rafKim[k] || 0) + 1; return o(f);
        };
        return 1;
      }.toString() + ')()';
      // sahne disi (offstage) ekranlardaki suren sonsuz animasyonlar: gorunmezler ama surekli kare urettirir
      const OFF = '(function(){ return document.getAnimations().filter(function(a){ var t = a.effect && a.effect.target, s = t && t.closest && t.closest(".app-screen");' +
        ' return a.playState === "running" && a.effect.getComputedTiming().iterations === Infinity && s && s.classList.contains("offstage"); })' +
        '.map(function(a){ var t = a.effect.target; return (a.animationName || "waapi") + "@" + (t.id || String(t.className)); }); })()';
      const offstage = {};
      const say = async () => { await deger(SARMA); await kare(30); await deger('__rafSay = 0, __rafKim = {}, 1'); await kare(90);
        const o = await deger(OFF); if (o.length) offstage[(await deger('AppEkran.aktif()')) + '#' + Object.keys(offstage).length] = o;
        return deger('({ n: __rafSay, kim: __rafKim })'); };
      const eve = async ad => { for (let i = 0; i < 3 && await deger('AppEkran.aktif() !== "home"'); i++) { await deger('history.back(), 1'); await kare(40); }
        await bekle('AppEkran.aktif() === "home"', { ad: ad + ' -> home' }); await kare(20); };
      const sonuc = {};
      await ac('yuksek', 'cardHedef2048', 'window.Game2048', null);
      await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048'); await kare(30);
      await eve('2048'); sonuc.h2048 = await say();
      await ac('yuksek', 'cardTempo', 'window.TempoKup', null); await kare(30);
      await eve('tempo'); sonuc.tempo = await say();
      await ac('yuksek', 'cardAtes', 'window.AtesBocegiOyun', null); await kare(30);
      await deger('document.getElementById("abTuval").dispatchEvent(new PointerEvent("pointerdown", { pointerId: 1, bubbles: true })), 1'); await kare(60);
      await eve('suzul'); sonuc.suzul = await say();
      await ac('yuksek', 'cardAtes', 'window.AtesBocegiOyun', null); await kare(30);   // "Dokun ve basla" bekleyisinden dokunmadan cik (ipucu nefesi)
      await eve('suzul-bekle'); sonuc.suzulBekle = await say();
      await ac('yuksek', 'cardKacis', 'window.KacisMod', 'AppProgress.unlocked = 12; 1');
      await deger('document.getElementById("kcModeNormal").click(), 1'); await gecis('kacisMode', 'kacisLevels');
      await deger('document.querySelector(".kc-node-active").click(), 1'); await gecis('kacisLevels', 'kacisLevel1'); await kare(60);
      await eve('kacis'); sonuc.kacis = await say();
      await ac('yuksek', 'cardSuSirala', 'window.SuSiralaOyun', 'AppProgress.ssAcik = 12; 1');
      await deger('document.getElementById("ssModeNormal").click(), 1'); await gecis('ssMod', 'ssHarita');
      await deger('SuSiralaOyun.bolumBaslat(5), 1'); await gecis('ssHarita', 'ssOyun'); await kare(30);
      await eve('sirala'); sonuc.sirala = await say();
      await deger('MarketEkran.ac(), 1'); await kare(60); await deger('MarketEkran.kapat(), 1'); await kare(60);
      sonuc.market = await say();
      // '?': test duzeneginin kendi kare beklemesi (sayfa ici eval, js/ dosyasi yok); js/... cagiran kalmamali
      const kalan = {};
      Object.keys(sonuc).forEach(k => { const js = Object.keys(sonuc[k].kim).filter(x => x !== '?'); if (js.length) kalan[k] = js.map(x => x + ' x' + sonuc[k].kim[x]); });
      assert.deepStrictEqual(kalan, {}, 'ana ekranda suren oyun rAF dongusu');
      assert.deepStrictEqual(offstage, {}, 'sahne disi ekranda suren sonsuz animasyon');
      hataYok();
    });

    // Ses baglami onceden: AudioContext olusturmak pahali (perfOlc suzul-b5 4x ~150 ms uzun gorev, oyunda ilk seste). Ilk dokunustan
    // sonra bosta tek ortak baglam kurulur (core.js); oyun sesleri ve 2048 yeni baglam acmaz; ses kapaliyken (sfx 0) hic kurulmaz.
    await deneA('ses: ilk dokunustan sonra ortak AudioContext bosta kurulur; oyun sesi / 2048 yeni baglam acmaz; ses kapaliyken kurulmaz', async () => {
      const SAR = '(' + function () {
        window.__acSay = 0;
        var A = window.AudioContext || window.webkitAudioContext, S = function () { window.__acSay++; return new A(); };
        S.prototype = A.prototype; window.AudioContext = S; return 1;
      }.toString() + ')()';
      const DOKUN = 'document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, pointerId: 1, isPrimary: true })), 1';
      // sayfanin kendi bos zaman kuyrugu bosaldi: ayni zaman asimiyla sonradan istenen rIC calisti
      const bosta = async ad => { await deger('window.__ric = 0, requestIdleCallback(function(){ window.__ric = 1; }), 1'); await bekle('__ric === 1', { ad }); };
      const yukle = async ayar => {
        await gonder('Storage.clearDataForOrigin', { origin: koken, storageTypes: 'all' });
        await gonder('Page.navigate', { url: koken + '/index.html' });
        await bekle('document.readyState === "complete" && !!window.AppFX && !!window.AppProgress', { zaman: 60000, ad: 'sayfa yuklendi' });
        if (ayar) {
          await deger('localStorage.setItem("ait_settings", ' + JSON.stringify(JSON.stringify(ayar)) + '), 1');
          await gonder('Page.navigate', { url: koken + '/index.html' });
          await bekle('document.readyState === "complete" && !!window.AppFX && !!window.AppProgress', { zaman: 60000, ad: 'sayfa yuklendi (ayar)' });
        }
        await kare(10); await deger(SAR);
      };
      await yukle(null);
      await bosta('dokunussuz bos zaman');
      assert.strictEqual(await deger('__acSay'), 0, 'dokunustan once ses baglami kuruldu');
      await deger(DOKUN);
      await bekle('__acSay === 1', { ad: 'ilk dokunustan sonra ses baglami bosta kuruldu' });
      await deger('AppFX.tone(440, 440, 0.05, "sine", 0.01), AppFX.tone(660, 660, 0.05, "sine", 0.01), 1');
      assert.strictEqual(await deger('__acSay'), 1, 'oyun sesi yeni baglam acti');
      assert.strictEqual(await deger('AppFX.ses() === AppFX.ses()'), true);
      await ac('yuksek', 'cardHedef2048', 'window.Game2048', null);   // yeni sayfa: 2048 sesi ortak baglami kullanir
      await deger(SAR); await deger('AppFX.ses(), 1'); assert.strictEqual(await deger('__acSay'), 1);   // ortak baglam (bosluk beklenmeden)
      await deger('Game2048.start(5); slideForward("boards2048","game2048"); 1'); await gecis('boards2048', 'game2048');
      // hedef karo (1024 + 1024 -> 2048, 5x5 hedefi): kutlama sesi playWinSound (3 nota, en gec 180 ms sonra)
      await deger('Game2048._test.temizle(); Game2048._test.karoKoy(0,0,1024); Game2048._test.karoKoy(0,1,1024); Game2048._test.hamle("left"); 1');
      await bekle('Game2048._test.durum().kutlamaAcik', { ad: '2048 hedef kutlamasi' }); await kare(30);
      assert.strictEqual(await deger('__acSay'), 1, '2048 ayri ses baglami acti');
      await yukle({ sfx: 0, music: 45, haptics: true, lang: 'tr' });
      await deger(DOKUN); await bosta('ses kapali: dokunustan sonra bos zaman');
      assert.strictEqual(await deger('__acSay'), 0, 'ses kapaliyken baglam kuruldu');
      hataYok();
    });

    // Sayfa gercekten bosta: oyunlar / haritalar / Suzul bekleyisi gezilip ana ekrana donulunce kare uretilmez (en uzun bos dilim ~50 ms;
    // surekli kare varken <= 16 ms). Duzeneksiz sayfa: ac()'in sayac enjeksiyonu kendi kare dongusunu kurar, burada kullanilmaz.
    await deneA('ekran disi: oyunlar, haritalar ve Suzul bekleyisi gezilince ana ekran bosta (kare uretilmiyor)', async () => {
      const BOS = 'new Promise(function(r){ var en = 0, n = 0; (function f(d){ if (d) en = Math.max(en, d.timeRemaining()); if (++n < 40) requestIdleCallback(f); else r(Math.round(en)); })(); })';
      const yukle = async () => {
        await gonder('Storage.clearDataForOrigin', { origin: koken, storageTypes: 'all' });
        await gonder('Page.navigate', { url: koken + '/index.html?kalite=yuksek' });
        await bekle('document.readyState === "complete" && !!window.AppProgress', { zaman: 60000, ad: 'sayfa yuklendi' }); await kare(60);
      };
      // acilis / gecis isleri bitince bosa duser (en cok 15 sn); suren sonsuz animasyon varken hic dusmez
      // dongu Node tarafinda: deger() Promise'i bekler (bekle() ifadeyi esanli degerlendirir, Promise'i beklemez)
      const bosBekle = async () => { let v = -1; for (const t0 = Date.now(); Date.now() - t0 < 15000;) { v = await deger(BOS); if (typeof v === 'number' && v >= 40) break; }
        if (!(v >= 40)) suren.push(await deger('AppEkran.aktif() + ": " + document.getAnimations().filter(function(a){ return a.playState === "running"; }).map(function(a){ var t = a.effect.target; return (a.animationName || a.transitionProperty || "waapi") + "@" + (t.id || String(t.className).slice(0, 40)); }).join(",")'));
        return v; };
      const suren = [];
      // taze acilis dort kez: sahne disi ekranda acilista kosan sonlu animasyon (eski .record-fx recFxPulse) yuklemelerin ~%40'inda takiliyordu
      const taze = []; for (let i = 0; i < 4; i++) { await yukle(); taze.push(await bosBekle()); }
      const sonuc = { taze: Math.min.apply(null, taze) };
      const git = async (ifade, ekran) => { await deger(ifade + ', 1'); await bekle('AppEkran.aktif() === "' + ekran + '"', { zaman: 60000, ad: ekran }); await kare(60); };
      const eve = async ad => { for (let i = 0; i < 4 && await deger('AppEkran.aktif() !== "home"'); i++) { await deger('history.back(), 1'); await kare(40); }
        await bekle('AppEkran.aktif() === "home"', { ad: ad + ' -> home' }); await kare(60); sonuc[ad] = await bosBekle(); };
      await git('document.getElementById("cardKacis").click()', 'kacisMode'); await git('document.getElementById("kcModeNormal").click()', 'kacisLevels'); await eve('kacisHarita');
      await git('document.getElementById("cardSuSirala").click()', 'ssMod'); await git('document.getElementById("ssModeNormal").click()', 'ssHarita'); await eve('siralaHarita');
      await git('document.getElementById("cardAtes").click()', 'ates'); await eve('suzulBekleyis');
      await git('document.getElementById("cardTempo").click()', 'tempo'); await eve('tempo');
      await git('document.getElementById("cardHedef2048").click()', 'boards2048'); await eve('h2048');
      // eski kodda (sahne disi sonsuz animasyon) ziyaret sonrasi olcumler 16 ms
      const mesgul = Object.keys(sonuc).filter(k => !(typeof sonuc[k] === 'number' && sonuc[k] >= 40));
      assert.deepStrictEqual(Object.keys(sonuc), ['taze', 'kacisHarita', 'siralaHarita', 'suzulBekleyis', 'tempo', 'h2048']);
      assert.deepStrictEqual(mesgul, [], 'bosta degil (en uzun bos dilim, ms): ' + JSON.stringify(sonuc) + ' suren: ' + JSON.stringify(suren));
      hataYok();
    });

    // Uyandirma: yeniden kurulmayan ekranda (Kacis mod secimi) AYNI Animation nesnesi sahne disinda duraklar, ekran geri gelince surer.
    // (Haritalar her giriste yeniden kurulur, yeni animasyonlar zaten 'running' baslar; uyandirma yolunu sinamaz.)
    await deneA('ekran disi: yeniden kurulmayan ekrana donunce ayni sonsuz animasyon kaldigi yerden surer; sonlu animasyona dokunulmaz', async () => {
      await ac('yuksek', 'cardKacis', 'window.KacisMod', 'AppProgress.unlocked = 12; 1');
      await deger('(function(){ var e = document.createElement("div"); e.id = "__uyanTest"; document.getElementById("screen-kacis-mode").appendChild(e);' +
        ' window.__uyan = e.animate([{ opacity: 1 }, { opacity: 0.5 }], { duration: 2000, iterations: Infinity });' +
        ' window.__sonlu = e.animate([{ transform: "none" }, { transform: "none" }], { duration: 60000 }); return 1; })()');
      await kare(10);
      await deger('document.getElementById("kcModeNormal").click(), 1'); await gecis('kacisMode', 'kacisLevels'); await kare(20);
      assert.deepStrictEqual(await deger('[__uyan.playState, __sonlu.playState]'), ['paused', 'running'], 'sahne disinda');
      const t = await deger('__uyan.currentTime');
      await deger('history.back(), 1'); await gecis('kacisLevels', 'kacisMode'); await kare(20);
      assert.deepStrictEqual(await deger('[__uyan.playState, __sonlu.playState]'), ['running', 'running'], 'geri gelince');
      assert.ok(await deger('__uyan.currentTime') >= t, 'kaldigi yerden');
      hataYok();
    });

    // Giris karti (js/core.js AppGiris): otomasyonda kendiliginden acilmaz (testler belirlenimci), "?" acar; ?giris=1 ile ilk giriste
    // bir kez acilir ve YENI anahtar ait_giris'e yazilir; acikken tuslar oyuna gecmez (Suzul bosluk ile kosuya baslamaz).
    await deneA('giris karti: ilk giriste bir kez, "?" / duraklat menusu yeniden acar; acikken dokunus ve tus oyuna gecmez', async () => {
      const git = async ek => {
        cdp.hatalar.length = 0;
        await gonder('Storage.clearDataForOrigin', { origin: koken, storageTypes: 'all' });
        await gonder('Page.navigate', { url: koken + '/index.html?kalite=yuksek' + ek });
        await bekle('document.readyState === "complete" && !!window.AppGiris && !!document.getElementById("cardAtes")', { zaman: 60000, ad: 'sayfa yuklendi (giris)' });
        await kare(10);
      };
      const kartla = async (kart, hazir, ekran) => { await deger('document.getElementById("' + kart + '").click(), 1'); await bekle(hazir, { zaman: 60000, ad: hazir }); await gecis('home', ekran); };
      const ACIK = '!!document.querySelector(".giris-ortu.acik")';
      // otomasyon: kendiliginden yok; "?" acar, Basla kapatir, kayit yazilmaz degil (gosterilen kart goruldu sayilir)
      await git('');
      await kartla('cardSuSirala', 'window.SuSiralaOyun', 'ssMod'); await kare(50);
      assert.strictEqual(await deger(ACIK), false, 'otomasyonda kendiliginden acildi');
      assert.strictEqual(await deger('document.querySelectorAll(".giris-yardim").length'), 4, '"?" dugmesi (Suzul haric 4 giris ekrani)');
      await deger('document.querySelector("#screen-susirala-mode .giris-yardim").click(), 1'); await kare(3);
      assert.deepStrictEqual(await deger('[document.querySelector("#screen-susirala-mode .giris-ortu .giris-baslik").textContent, document.activeElement.className]'), ['Sırala Dur', 'giris-basla birincil']);
      await deger('document.querySelector(".giris-basla").click(), 1');
      await bekle('!document.querySelector(".giris-ortu")', { zaman: 3000, ad: 'kart kapandi' });
      // ?giris=1: Suzul'e ilk giriste acilir; bosluk kosuyu baslatmaz, karti kapatir; ikinci giriste acilmaz; duraklat menusu acar
      await git('&giris=1');
      await kartla('cardAtes', 'window.AtesBocegiOyun', 'ates');
      await bekle('!!document.querySelector("#screen-ates .giris-ortu.acik")', { zaman: 5000, ad: 'Suzul giris karti acildi' });
      assert.deepStrictEqual(await deger('JSON.parse(localStorage.getItem("ait_giris"))'), { ates: 1 });
      // Tab odak tuzagi: odak kartin tek dugmesinde kalir
      await gonder('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Tab', key: 'Tab', windowsVirtualKeyCode: 9 });
      await gonder('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Tab', key: 'Tab', windowsVirtualKeyCode: 9 });
      assert.strictEqual(await deger('!!(document.activeElement && document.activeElement.classList.contains("giris-basla"))'), true, 'Tab odagi karttan kacirdi');
      await gonder('Input.dispatchKeyEvent', { type: 'keyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
      await gonder('Input.dispatchKeyEvent', { type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32 });
      await bekle('!document.querySelector(".giris-ortu")', { zaman: 3000, ad: 'bosluk karti kapatti' });
      await kare(20);
      assert.strictEqual(await deger('document.getElementById("abIpucu").classList.contains("show")'), true, 'kart acikken kosu basladi');
      // gercek dokunus (CDP fare): kart disinda ortuye basmak karti kapatir, dokunus tuvale / oyuna gecmez
      await deger('AppGiris.goster("ates"), 1'); await bekle(ACIK, { zaman: 3000, ad: 'kart yeniden acildi' });
      const nokta = await deger('(function(){ var r = document.querySelector("#screen-ates .giris-ortu").getBoundingClientRect(), k = document.querySelector(".giris-kart").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round((k.bottom + r.bottom) / 2) }; })()');
      await gonder('Input.dispatchMouseEvent', { type: 'mousePressed', x: nokta.x, y: nokta.y, button: 'left', clickCount: 1 });
      await kare(6);
      assert.strictEqual(await deger('document.getElementById("abIpucu").classList.contains("show")'), true, 'kart ortusune basmak kosuyu baslatti');
      await gonder('Input.dispatchMouseEvent', { type: 'mouseReleased', x: nokta.x, y: nokta.y, button: 'left', clickCount: 1 });
      await bekle('!document.querySelector(".giris-ortu.acik")', { zaman: 3000, ad: 'kart disi dokunus karti kapatti' });
      await kare(20);
      assert.strictEqual(await deger('document.getElementById("abIpucu").classList.contains("show")'), true, 'kart disi dokunus kosuyu baslatti');
      await deger('history.back(), 1'); await gecis('ates', 'home');
      await deger('document.getElementById("cardAtes").click(), 1'); await gecis('home', 'ates'); await kare(50);
      assert.strictEqual(await deger(ACIK), false, 'ikinci giriste yeniden acildi');
      await deger('document.getElementById("abNasil").click(), 1'); await kare(3);
      assert.strictEqual(await deger(ACIK), true, 'duraklat menusundeki Nasil oynanir');
      await deger('history.back(), 1'); await gecis('ates', 'home');
      assert.strictEqual(await deger('!!document.querySelector(".giris-ortu")'), false, 'ekrandan cikinca kart kapanir');
      hataYok();
    });

    await deneA('his: Sirala Dur bir sise tek renkle tamamlaninca -> seviye 1 (.ss-board-wrap sallanir) + mevcut konfeti', async () => {
      await ac('yuksek', 'cardSuSirala', 'window.SuSiralaOyun', null);
      await deger('document.getElementById("ssModeNormal").click(), 1'); await gecis('ssMod', 'ssHarita');
      await deger('SuSiralaOyun.bolumBaslat(1), 1'); await gecis('ssHarita', 'ssOyun');
      await bekle('document.querySelectorAll("#ssTahta .ss-tup").length > 0', { ad: 'Sirala tahtasi kuruldu' });
      await animIz('#screen-susirala-oyun .ss-board-wrap');
      // cekirdekle (ayni bolum, ayni baslangic) ilk renk tamamlanmasina giden en kisa hamle dizisi (BFS, en cok 6 hamle)
      const plan = await deger('(function(){ var S = SuSirala, d0 = S.OyunOlustur(1).durum;' +
        ' function tamam(d, i){ return S.kapaliMi(d, i); }' +
        ' var ilk = d0.tupler.map(function(t, i){ return tamam(d0, i); }), kuyruk = [{ d: d0, yol: [] }];' +
        ' while (kuyruk.length) { var q = kuyruk.shift(); if (q.yol.length >= 6) continue; var H = S.gecerliHamleler(q.d);' +
        '  for (var j = 0; j < H.length; j++) { var d = S.klonla(q.d); S.hamleUygula(d, H[j][0], H[j][1]); var yol = q.yol.concat([H[j]]);' +
        '   for (var i = 0; i < d.tupler.length; i++) if (!ilk[i] && tamam(d, i)) return yol; kuyruk.push({ d: d, yol: yol }); } } return null; })()');
      assert.ok(plan && plan.length, 'renk tamamlama plani yok');
      await deger('window.__hisArg = []; 1');
      const BOS = '!document.querySelector("#ssTahta .ss-dokuyor, #ssTahta .ss-dk-hedef, #ssTahta .ss-dk-akis")';
      for (const [a, b] of plan) {
        await bekle(BOS, { ad: 'Sirala dokum bitti' });
        await deger('document.querySelector("#ssTahta .ss-tup[data-i=\\"' + a + '\\"]").click(), document.querySelector("#ssTahta .ss-tup[data-i=\\"' + b + '\\"]").click(), 1');
      }
      await canliBekle('__hisArg.indexOf(1) >= 0 && Efekt.hisDurum().sayac.uygulanan >= 1', '{ konfeti: document.querySelectorAll("#ssTahta .ss-konfeti").length, tamam: !!document.querySelector("#ssTahta .ss-tamamlandi") }', 'Sirala renk tamamlandi his');
      const c = await deger('__canli'); await kare(3);
      const d = await deger('({ h: Efekt.hisDurum(), s: __sall2, a: __hisArg })');
      assert.ok(c.tamam && c.konfeti > 0, 'tamamlanma konfetisi / sinifi yok: ' + JSON.stringify(c));
      assert.deepStrictEqual([d.a, d.h.son.seviye, d.h.sayac.uygulanan, d.s.length, d.s[0].sure], [[1], 1, 1, 1, 180], JSON.stringify(d));
      hataYok();
    });
    cdp.ws.close();
  } finally {
    const canli = c.exitCode === null && c.signalCode === null;      // Chrome ana sureci hala calisiyor mu
    const cikti = new Promise(r => { if (canli) c.once('exit', r); else r(); });
    // Chrome yardimci surecleri sunucuya acik baglanti tutar; yuk altinda sunucu / surec kapanmayip testi asili birakiyordu
    if (canli && process.platform === 'win32' && c.pid) { try { cp.spawnSync('taskkill', ['/PID', String(c.pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) { /* kapanmis */ } }
    if (canli) { try { c.kill(); } catch (e) { /* kapanmis */ } }
    if (srv.closeAllConnections) srv.closeAllConnections();
    srv.close();
    if (canli) await Promise.race([cikti, sleep(5000)]);                   // Chrome sureci kapanana kadar (olay: 'exit'; en cok 5 sn, dosya kilidi icin)
    try { fs.rmSync(dizin, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* gecici dizin */ }
  }
}

(async () => {
  if (!YALNIZ_BIRIM) { console.log('oyun entegrasyonu (headless Chrome)'); await entegrasyon(); }
  console.log(gecti + ' test gecti' + (atlandi ? ', ' + atlandi + ' atlandi' : ''));
})().catch(e => { console.log('HATA ' + e.stack); process.exitCode = 1; })
  // Yuk altinda artakalan Chrome yardimci sureci / acik baglanti olay dongusunu acik tutup testi sonsuza dek asili birakabiliyordu: sonuc yazildiktan sonra zorla cik
  .then(() => setTimeout(() => process.exit(process.exitCode || 0), 300));
