// efektTest.js — ortak efekt modulu (js/efekt.js) ve oyunlardaki rekor / hedef kutlamasi (docs/gorev-performans-efekt-suzul.md FAZ 2).
// Calistirma:  node tools/efektTest.js                 (birim denemeleri + headless Chrome entegrasyonu; Chrome yoksa ATLANDI)
//              node tools/efektTest.js --ekran DIZIN   (ek: uc kalite seviyesinde ekran goruntuleri DIZIN'e)
//              node tools/efektTest.js --birim         (yalniz birim denemeleri; Chrome gerekmez)
// Birim (sahte pencere + gercek js/kalite.js): havuz ust siniri seviye basina (yuksek 120, orta 60, dusuk 20; Kalite.parcacikSayisi),
//   bitince rAF durur ve tuval gizlenir, dusuk kalitede ve azaltilmis harekette titreme yerine parlama, konfeti kisa/az, sayfa
//   gizlenince her sey biter, DPR tavani, Kalite yoksa varsayilan, efekt Math.random cagirmaz, kare dongusunde bellek ayirma yok,
//   rekorIzci (kosu basina 1, eski rekor 0 ise yok, ikinci sans sonrasi tekrar yok, kaldigi yerden devam), sonuc konfetisi oncelikli
//   (dusukte havuz doluyken > 0), renk tablosu tasinca canli parcacik rengi ayni, tuval olcusu efekt basinda / boyut degisince.
// Entegrasyon (gercek index.html, ?kalite=yuksek|orta|dusuk): 2048 hedef karo kutlamasi (pencere zamani ayni), 2048 rekor ani (bir kez),
//   2048 kayip ekrani + ikinci sans teklifi (teklif acikken sonuc efekti yok; ayni oturumda devam: kosu basi rekor bellekte,
//   diskten devam / eski rekor 0: "Yeni Rekor!" yok), rekor ani + ayni hamlede kayip (sonuc konfetisi > 0), ekrandan cikinca efekt
//   biter, gecikmeli kutlama / teklif sonucu ekran disinda efekt baslatmaz (2048, Tempo, Suzul), Tempo rekor ani (titreme suruklemeyi kaydirmaz, bir kez),
//   Tempo oyun sonu (teklif sirasinda efekt yok, reddedince "Yeni Rekor!" + sayac), Suzul rekor ani + ikinci sans (tekrar yok) + sonuc,
//   efekt sirasinda Math.random cagrilmaz, tuval dokunmayi yutmaz.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), cp = require('child_process'), os = require('os'), http = require('http');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ARG = process.argv.slice(2);
const EKRAN = ARG.indexOf('--ekran') >= 0 ? ARG[ARG.indexOf('--ekran') + 1] : null;
const YALNIZ_BIRIM = ARG.indexOf('--birim') >= 0;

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
  try { await fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.stack || e)); process.exitCode = 1; }
}

const EFEKT = oku('js/efekt.js'), KALITE = oku('js/kalite.js'), CSS = oku('style.css');

// ---------------------------------------------------------------
// SAHTE PENCERE (efekt.js + istege bagli gercek kalite.js)
// o: { kalite: 'yuksek'|'orta'|'dusuk'|null (null: Kalite yuklenmez), azalt: .phone.reduced-motion, telefonYok, mm: matchMedia sonucu }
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
    documentElement: { setAttribute() {} },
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

dene('havuz ust siniri seviye basina: yuksek 120, orta 60, dusuk 20 (istenen adet Kalite.parcacikSayisi ile kisilir)', () => {
  const T = { yuksek: 120, orta: 60, dusuk: 20 };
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

dene('dusuk kalitede titreme yerine tek parlama; yuksek / orta titreme yalniz transform (translate)', () => {
  ['yuksek', 'orta', 'dusuk'].forEach(s => {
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

dene('DPR Kalite.dprTavan ile sinirli (yuksek 2, orta 1,5, dusuk 1); Kalite yoksa yuksek varsayilir (tavan 120, DPR 2)', () => {
  [['yuksek', 780], ['orta', 585], ['dusuk', 390]].forEach(([s, g]) => {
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
  ['yuksek', 'orta', 'dusuk', null].forEach(s => {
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
  ['konfeti','patlama','titre','vurgu','baslik','say','nabiz'].forEach(function(a){
    var f = Efekt[a]; __say[a] = 0;
    Efekt[a] = function(){ __say[a]++; var r = f.apply(Efekt, arguments); if (a === 'titre') __titre.push(r);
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
    const EKRAN_ID = { home: 'screen-home', boards2048: 'screen-2048-boards', game2048: 'screen-game-2048', tempo: 'screen-tempo', ates: 'screen-ates' };
    const gecis = (kaynak, hedef) => bekle('(function(){ var k = document.getElementById("' + EKRAN_ID[kaynak] + '"), h = document.getElementById("' + EKRAN_ID[hedef] + '"); ' +
      'return AppEkran.aktif() === "' + hedef + '" && Math.abs(h.getBoundingClientRect().left) < 1 && !document.getAnimations().some(function(a){ var e = a.effect && a.effect.target; return (e === k || e === h) && a.playState === "running"; }); })()',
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
      await gecis('home', { cardHedef2048: 'boards2048', cardTempo: 'tempo', cardAtes: 'ates' }[kart]);   // kart gecisi bitti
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

    for (const seviye of ['yuksek', 'orta', 'dusuk']) {
      const tavan = { yuksek: 120, orta: 60, dusuk: 20 }[seviye], titreBek = seviye === 'dusuk' ? 'parla' : 'titre';
      console.log('headless: ' + seviye);

      await deneA(seviye + ': 2048 hedef karo kutlamasi: parlama + konfeti + ' + titreBek + ' + patlama, pencere 1500 ms sonra; sonra rAF durur', async () => {
        // referans: ayni adimlar, Efekt cagrilari bos (efekt yokmus gibi) -> hamlenin Math.random cagri sayisi
        await ac(seviye, 'cardHedef2048', 'window.Game2048', null);
        await deger('["konfeti","patlama","titre"].forEach(function(a){ Efekt[a] = function(){ return null; }; }); 1');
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
        assert.ok(canli.parla && canli.dom > 0 && !canli.pencere && canli.d.raf && canli.d.gorunur && canli.d.parcacik > 0 && canli.d.parcacik <= tavan, 'canli: ' + JSON.stringify(canli));
        const d = await deger('__goz'), dm = await deger('({ kutlama: Game2048._test.durum().kutlamaAcik, parla: __goz.anlik.parla, dom: __goz.anlik.dom, pencere: __goz.anlik.pencere })');   // parla / dom / pencere: efektin basladigi AN (sonradan okumak yuk altinda gec kalir: 1,9 sn sonra parlama biter, 1,5 sn sonra pencere acilir)
        assert.ok(dm.kutlama && dm.parla && dm.dom > 0 && !dm.pencere, JSON.stringify(dm));
        assert.ok(d.parcacik > 0 && d.parcacik <= tavan && d.gorunur && d.raf, JSON.stringify(d));
        assert.deepStrictEqual(await deger('__titre'), [titreBek]);
        assert.deepStrictEqual(await deger('[__say.konfeti, __say.patlama, __say.vurgu]'), [1, 1, 0]);
        await ekran(seviye + '-2048-hedef');
        // oyun rastgeleligi: efektli ve efektsiz kosuda hamlenin Math.random cagri sayisi ayni (efekt tuketmedi)
        assert.strictEqual(await deger('__rasgele') - r0, efektsiz, 'Math.random cagri sayisi');
        // pencere zamani degismedi: hamle (140 ms) + KUTLAMA_GECIKME 1500 ms
        await bekle('document.getElementById("resumeAsk").classList.contains("show") && document.getElementById("resumeAsk").classList.contains("kutlama")', { ad: 'kutlama penceresi acildi' });
        // sure sayfa ici saatle (hamle ani -> 'show' sinifi ani; yoklama / CDP gecikmesi dahil degil)
        const gecen = await deger('__sT.pencere - __hamleT'), kutlamaT = await deger('__goz.anlik.t - __hamleT');
        assert.ok(gecen >= 1640 && gecen < 2400, 'pencere ' + Math.round(gecen) + ' ms sonra acildi (kutlama cagrisi hamleden ' + Math.round(kutlamaT) + ' ms sonra)');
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
        await canliBekle('__say.patlama >= 1 && __say.konfeti >= 1 && __say.titre >= 1', 'Efekt.durum()', '2048 rekor ani efektleri basladi');
        assert.strictEqual(await deger('Game2048._test.durum().score'), 16);
        assert.deepStrictEqual(await deger('[__say.patlama, __say.konfeti, __say.titre]'), [1, 1, 1]);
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
        assert.deepStrictEqual(await deger('[__say.patlama, __say.konfeti, __say.titre]'), [1, 1, 1], 'ikinci kez tetiklendi');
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
          assert.deepStrictEqual(await deger('[__say.konfeti, __say.patlama, __say.titre, Game2048._test.durum().kutlamaAcik, AppProgress.boards.indexOf(6) >= 0]'), [0, 0, 0, true, true]);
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

      await deneA(seviye + ': Suzul rekor ani (eski 1000): "Rekor!" + patlama + ' + titreBek + ' (tuval); ikinci sans sonrasi tekrar yok; sonuc karti efektleri', async () => {
        await ac(seviye, 'cardAtes', 'window.AtesBocegiOyun',
          'AppProgress.atesBocegi = { rekor: 1000, kosu: 3, gun: "", gunJeton: 0 }; window.__bas = { mesafe: 300, puan: 985 }; 1');
        await deger(SUZUL_DENETCI);
        await deger('AtesBocegiOyun.start(), 1'); await bekle('!!window.__durum', { ad: 'Suzul kosusu olustu' });
        await deger('__suzul()');
        await deger('var t = document.getElementById("abTuval"); t.dispatchEvent(new PointerEvent("pointerdown",{bubbles:true,pointerId:1,isPrimary:true,pointerType:"touch"})); t.dispatchEvent(new PointerEvent("pointerup",{bubbles:true,pointerId:1,isPrimary:true,pointerType:"touch"})); 1');
        await bekle('Math.floor(__durum.puan) > 1000', { ad: 'Suzul puani 1000 ustu (rekor ani)' });
        await canliBekle('__say.vurgu >= 1 && __say.patlama >= 1 && __say.titre >= 1', '{ d: Efekt.durum(), anim: __titreEl ? __titreEl.getAnimations().filter(function(a){ return a.playState === "running"; }).length : -1, etiket: document.querySelector(".ab-kutu.cur .l").textContent }', 'Suzul rekor ani efektleri');
        const sc = await deger('__canli');                          // efektler gorulen yoklamada canli: havuz dolu, rAF suruyor, titreme / parlama calisiyor, etiket Rekor!
        assert.ok(sc.d.parcacik > 0 && sc.d.parcacik <= tavan && sc.d.raf && sc.etiket === 'Rekor!', 'canli: ' + JSON.stringify(sc));
        const sa = await deger('__titreAn');                        // titreme cagri aninda (atomik) gozlem
        if (titreBek === 'titre') assert.ok(sa.anim > 0, 'titreme calismiyor: ' + JSON.stringify(sa)); else assert.ok(sa.parlama === true, 'parlama yok: ' + JSON.stringify(sa));
        await kare(8);                                              // negatif iddia (konfeti 0, tek tetik) oncesi
        assert.deepStrictEqual(await deger('[__say.vurgu, __say.patlama, __say.titre, __say.konfeti]'), [1, 1, 1, 0]);
        assert.deepStrictEqual(await deger('__titre'), [titreBek]);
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
        assert.deepStrictEqual(await deger('[__say.vurgu, __say.patlama, __say.titre]'), [1, 1, 1], 'ikinci sanstan sonra tekrar tetiklendi');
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
