// perfTest.js — performans kurallari ve kalite katmani denetimi (docs/PERFORMANS.md).
// Calistirma:  node tools/perfTest.js            (statik kurallar + js/kalite.js birim denemeleri; Chrome gerekmez)
//              node tools/perfTest.js --butce    (ek: headless Chrome'da tools/perfOlc.js ile butce olcumu, ~3-4 dk;
//                                                 Chrome yoksa ATLANDI, basarisiz sayilmaz)
// Statik kurallar kaynak metninde denetlenir: kodda shadowBlur yok; @keyframes icinde yerlesim ozelligi (top/left/width/
// height/margin/padding/inset/font-size) yok; yerlesim ozelligi gecisi yalniz bilinen istisnalarda; sonsuz animasyonlar
// yalniz transform/opacity (bilinen istisnalar dusuk kalitede durur); kalici ogelerde will-change yok (2048 .tile olculmus istisna); offstage ekranlar
// content-visibility:hidden; js/kalite.js sw CEKIRDEK'te ve head'de; efekt dosyalari Kalite'ye bagli.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert'), cp = require('child_process'), os = require('os');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');

let gecti = 0, atlandi = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; }
}

const CSS = oku('style.css');
const JS = fs.readdirSync(path.join(KOK, 'js')).filter(f => f.endsWith('.js')).map(f => ({ ad: 'js/' + f, metin: oku('js/' + f) }));
const yorumsuz = s => s.replace(/\/\*[\s\S]*?\*\//g, '');

// @keyframes bloklari: [ad, govde, dosya]
function kareBloklari(metin, dosya) {
  const out = [], re = /@(?:-webkit-)?keyframes\s+([\w-]+)\s*\{/g; let m;
  while ((m = re.exec(metin))) {
    let d = 1, i = re.lastIndex;
    while (i < metin.length && d) { if (metin[i] === '{') d++; else if (metin[i] === '}') d--; i++; }
    out.push([m[1], metin.slice(re.lastIndex, i - 1), dosya]);
  }
  return out;
}
const KARELER = kareBloklari(yorumsuz(CSS), 'style.css');
JS.forEach(f => kareBloklari(f.metin, f.ad).forEach(b => KARELER.push(b)));   // JS'in enjekte ettigi stiller (kacis.js kcInjectStyles)
const YERLESIM = /(^|[;{\s])(top|left|right|bottom|width|height|min-width|min-height|max-width|max-height|margin(-[a-z]+)?|padding(-[a-z]+)?|inset|font-size|border-width|line-height)\s*:/;

console.log('performans kurallari (statik)');

dene('kodda shadowBlur yok (canvas golge bulaniklastirmasi cok pahali)', () => {
  const ihlal = JS.filter(f => /shadowBlur/.test(f.metin)).map(f => f.ad);
  assert.deepStrictEqual(ihlal, [], 'shadowBlur: ' + ihlal.join(', '));
});

dene('@keyframes icinde yerlesim ozelligi canlandirilmiyor (yalniz transform/opacity ve boya)', () => {
  const ihlal = KARELER.filter(b => YERLESIM.test(b[1])).map(b => b[2] + ' ' + b[0]);
  assert.ok(KARELER.length > 40, 'keyframes bulunamadi: ' + KARELER.length);
  assert.deepStrictEqual(ihlal, [], 'yerlesim ozelligi canlanan keyframes: ' + ihlal.join(', '));
});

// Bilinen istisnalar (yeni kod EKLEMEZ): ayarlar paneli bottom ile kayar (nadiren, tek oge); Sirala Dur dokum seridi
// yuksekligi (tasarim geregi kisa, tek oge). Listeyi buyutmek yerine transform kullan.
const GECIS_ISTISNA = ['.sheet', '.ss-akis'];
dene('yerlesim ozelligi gecisi (transition) yalniz bilinen istisnalarda: ' + GECIS_ISTISNA.join(', '), () => {
  const css = yorumsuz(CSS), re = /([^{}]+)\{([^{}]*)\}/g, ihlal = []; let m;
  while ((m = re.exec(css))) {
    const t = /(?:^|;)\s*transition\s*:\s*([^;]+)/.exec(m[2]);
    if (!t || !/(^|,)\s*(top|left|right|bottom|width|height|margin|padding|all)\b/.test(t[1])) continue;
    const secici = m[1].trim().replace(/\s+/g, ' ');
    if (GECIS_ISTISNA.indexOf(secici) < 0) ihlal.push(secici + ' { transition:' + t[1].trim() + ' }');
  }
  assert.deepStrictEqual(ihlal, []);
});

// Sonsuz animasyonlar transform/opacity disinda bir sey canlandirmasin (her karede yeniden boyama). Istisnalar eski dekor
// animasyonlaridir ve dusuk kalitede durur (style.css KALITE KATMANI).
const SONSUZ_ISTISNA = { kcCrawl: 'stroke-dashoffset', ssYolAk: 'stroke-dashoffset', wildPulse: 'filter', ssAkisKay: 'background-position (dokum suresince)',
  ssoBagetKar: 'karistirma suresince', ssoCalkala: 'karistirma suresince', yukleDon: 'yukleme gostergesi',
  ssoHazir: 'box-shadow (karistir dugmesi hazir nabzi; dusukte durur)' };
dene('sonsuz animasyonlar yalniz transform/opacity (istisnalar: ' + Object.keys(SONSUZ_ISTISNA).join(', ') + ')', () => {
  const css = yorumsuz(CSS), adlar = new Set(), re = /animation\s*:\s*([^;}]+)/g; let m;
  while ((m = re.exec(css))) m[1].split(',').forEach(p => { if (/\binfinite\b/.test(p)) { const a = p.trim().split(/\s+/)[0]; adlar.add(a); } });
  const ihlal = [];
  adlar.forEach(a => {
    if (SONSUZ_ISTISNA[a]) return;
    KARELER.filter(b => b[0] === a).forEach(b => {
      const ozellik = (b[1].match(/([a-z-]+)\s*:/g) || []).map(x => x.replace(/\s*:$/, ''));
      const kotu = ozellik.filter(o => !/^(transform|opacity|animation-timing-function|offset-distance)$/.test(o));
      if (kotu.length) ihlal.push(a + ' (' + Array.from(new Set(kotu)).join(', ') + ')');
    });
  });
  assert.ok(adlar.size > 10, 'sonsuz animasyon bulunamadi');
  assert.deepStrictEqual(ihlal, []);
});

dene('dusuk kalitede sonsuz boya animasyonu istisnalari durur (kcCrawl, ssYolAk, wildPulse, ssoHazir)', () => {
  assert.ok(/html\[data-kalite="dusuk"\] \.sso-karistir\.hazir\{animation:none;\}/.test(CSS), 'sso-karistir nabzi dusukte durmuyor');
  assert.ok(/html\[data-kalite="dusuk"\] :is\([^)]*\.kc-path-glow[^)]*\.ss-yol-serit[^)]*\)\{animation:none;\}/.test(CSS), 'kc-path-glow / ss-yol-serit dusukte durmuyor');
  assert.ok(/html\[data-kalite="dusuk"\] \.tile\[data-v="wild"\]\{[^}]*animation:none/.test(CSS), 'wild karo nabzi dusukte durmuyor');
});

// Istisna (olculmus): 2048 .tile will-change:translate KALIR. Kaldirildiginda her hamlede 100'e kadar karo icin katman acilip
// kapaniyor, raster suresi 3 katina cikiyordu (perfOlc h2048-10 4x yazilim: raster ~258 -> ~849 ms; docs/PERFORMANS.md kural 3).
dene('kalici ve cok sayidaki ogelerde will-change yok (.tp-cell, .kc-snake, .mk-kart, .app-screen, .bd-tile; .tile olculmus istisna)', () => {
  const css = yorumsuz(CSS), re = /([^{}]+)\{([^{}]*)\}/g, ihlal = []; let m;
  while ((m = re.exec(css))) {
    if (!/will-change\s*:\s*(?!auto)/.test(m[2])) continue;
    m[1].split(',').map(s => s.trim()).forEach(s => {
      if (/^(\.tp-cell|\.kc-snake|\.mk-kart|\.app-screen|\.bd-tile|\.board|\.tp-blok)$/.test(s)) ihlal.push(s);
    });
  }
  assert.deepStrictEqual(ihlal, []);
});

dene('sahne disi ekranlar stil/yerlesim agacindan cikar (.app-screen.offstage content-visibility:hidden)', () => {
  assert.ok(/\.app-screen\.offstage\{[^}]*content-visibility:hidden/.test(CSS));
});

dene('tema tonu kalitimsiz (@property --tema-ton inherits:false) ve .phone\'a yazilmiyor', () => {
  assert.ok(/@property --tema-ton\{syntax:'\*'; inherits:false;\}/.test(CSS));
  assert.ok(!/tonYaz\(document\.querySelector\('\.phone'\)/.test(oku('js/market.js')));
});

dene('yuksek kalite icin CSS kurali yok (mevcut gorunum birebir)', () => {
  assert.ok(!/data-kalite="yuksek"/.test(CSS));
  assert.ok(/html\[data-kalite="dusuk"\]/.test(CSS) && /data-kalite="orta"/.test(CSS));
});

dene('js/kalite.js: sw CEKIRDEK listesinde, index.html head icinde ve style.css\'ten sonra yukleniyor', () => {
  const sw = oku('sw.js'), html = oku('index.html');
  const cek = /var CEKIRDEK = \[([\s\S]*?)\];/.exec(sw);
  assert.ok(cek && /'js\/kalite\.js'/.test(cek[1]), 'CEKIRDEK icinde degil');
  const bas = html.indexOf('<script src="js/kalite.js"></script>'), head = html.indexOf('</head>'), stil = html.indexOf('href="style.css"');
  assert.ok(bas > stil && bas < head, 'kalite.js head icinde style.css\'ten sonra degil');
  assert.ok(/id="kaliteSec"/.test(html) && (html.match(/data-kalite-sec="(oto|yuksek|orta|dusuk)"/g) || []).length === 4, 'ayarlar ekraninda 4 secenek yok');
});

dene('efekt dosyalari (js/*efekt*.js) Kalite API\'sine bagli, canvas golgesi / filtre kullanmiyor', () => {
  JS.filter(f => /efekt/i.test(f.ad)).forEach(f => {
    assert.ok(/Kalite\.(parcacikSayisi|parcacikTut|efektAcikMi)\(/.test(f.metin), f.ad + ': Kalite kullanilmiyor');
    assert.ok(!/shadowBlur|\.filter\s*=|backdrop-filter/.test(f.metin), f.ad + ': golge/filtre');
  });
});

// govde metni: function ad(...) { ... } (duz parantez sayimi)
function govde(metin, ad) {
  const i = metin.indexOf('function ' + ad + '(');
  assert.ok(i >= 0, ad + ' bulunamadi');
  let j = metin.indexOf('{', i), d = 1, k = j + 1;
  while (d && k < metin.length) { if (metin[k] === '{') d++; else if (metin[k] === '}') d--; k++; }
  return metin.slice(j, k);
}
dene('Tempo efektleri dongude offset* okumuyor (patlat, hatIsigi, parcacikSac); oturma animasyonu zorunlu yerlesimsiz', () => {
  const t = oku('js/tempoKup.js');
  ['patlat', 'hatIsigi', 'parcacikSac', 'kutlama'].forEach(f => assert.ok(!/\.offset(Left|Top|Width|Height)/.test(govde(t, f)), f + ' offset okuyor'));
  assert.ok(/h\.animate\(OTUR_KARE, OTUR_AYAR\)/.test(t), 'tp-otur Web Animations ile degil');
  assert.ok(!/void sarmal\.offsetWidth/.test(govde(t, 'sars')), 'sars zorunlu yerlesim yapiyor');
});

dene('Market envanteri / vitrini yerinde guncellenir (innerHTML ile tum liste kurulmaz)', () => {
  const m = oku('js/marketEkran.js');
  assert.ok(!/el\.izgara\.innerHTML\s*=/.test(m) && !/el\.vitrin\.innerHTML\s*=/.test(m));
  assert.ok(/kartlariYerlestir\(el\.izgara, liste\)/.test(m) && /kartlariYerlestir\(el\.vitrin, liste\)/.test(m));
  assert.ok(/\.mk-izgara \.mk-kart\{content-visibility:auto; contain-intrinsic-size:/.test(CSS));
});

dene('canvas DPR kalite tavanina bagli (Suzul boyutla: Kalite.dprTavan, en cok 2)', () => {
  const a = oku('js/atesBocegiOyun.js');
  assert.ok(/Math\.min\(window\.devicePixelRatio \|\| 1, window\.Kalite \? window\.Kalite\.dprTavan\(\) : 2\)/.test(a));
});

dene('2048: tahta secim karesi transform ile konumlaniyor, nefes box-shadow canlandirmiyor, render degismeyen olcuyu yazmiyor', () => {
  const h = oku('js/hedef2048.js');
  assert.ok(/if\(el\._cw !== cw\)/.test(h), 'render her karoda width/height yaziyor');
  assert.ok(/el\.style\.transform = 'translate\(' \+ slot\.x/.test(h) && !/el\.style\.left = slot\.x/.test(h));
  const b = KARELER.find(k => k[0] === 'bdBreathe');
  assert.ok(b && !/box-shadow/.test(b[1]), 'bdBreathe box-shadow canlandiriyor');
});

dene('Kacis suzulmesinde kafa transform ile tasiniyor (kare basina left/top yazilmiyor)', () => {
  const k = oku('js/kacis.js');
  assert.ok(/head\.style\.transform = 'translate\('/.test(k) && !/head\.style\.left = \(hp/.test(k));
});

// ---------------------------------------------------------------
// js/kalite.js birim denemeleri (sahte pencere; yerel/yayin adresi, kayit, karar, parcacik sayisi)
// ---------------------------------------------------------------
console.log('kalite katmani (js/kalite.js)');
const KALITE = oku('js/kalite.js');
// Sahte pencere. Saat (performance.now) elle ilerler; rAF tek bekleyen geri cagri; MessageChannel kuyrugu elle bosaltilir
// (kare sonrasi gorev); setTimeout kuyruga yazar (zaman[i].f elle calistirilir); PerformanceObserver geri cagrisi uzun() ile beslenir.
// o.dom: #kaliteOneri / #kaliteSimdi / #kaliteNot / #sheet ogeleri; o.ekran: AppEkran.aktif() degeri (varsayilan 'home').
function kaliteKur(o) {
  o = o || {};
  const depo = Object.assign({}, o.depo || {}), attr = {}, olaylar = [], zaman = [], dinle = {}, wdinle = {};
  const saat = { t: 1000, adim: 0 }, kuyruk = [], raf = { f: null, istek: 0 }, uzunlar = [], ekran = { ad: o.ekran || 'home' };
  let p2 = null;
  const depoNesne = {
    getItem: k => (k in depo ? depo[k] : null),
    setItem: (k, v) => { if (o.depoHata) throw new Error('kota'); depo[k] = String(v); },
    removeItem: k => { delete depo[k]; }
  };
  const El = id => {
    const s = new Set();
    return { id, textContent: '', attr: {}, _s: s, setAttribute(k, v) { this.attr[k] = v; }, addEventListener(t, f) { this['_' + t] = f; },
      classList: { add: x => s.add(x), remove: x => s.delete(x), contains: x => s.has(x), toggle: (x, f) => { if (f === undefined) f = !s.has(x); if (f) s.add(x); else s.delete(x); return f; } } };
  };
  const dom = {};
  if (o.dom) ['kaliteOneri', 'kaliteSimdi', 'kaliteNot', 'sheet', 'kaliteSec'].forEach(id => { dom[id] = El(id); });
  if (o.dom) dom.kaliteSec.querySelectorAll = () => [];
  const w = {
    location: { protocol: o.protokol || 'http:', hostname: o.host || '127.0.0.1', search: o.arama || '' },
    navigator: Object.assign({ hardwareConcurrency: 8, deviceMemory: 8, userAgent: 'Mozilla/5.0 Chrome/1' }, o.nav || {}),
    devicePixelRatio: o.dpr || 3,
    matchMedia: () => ({ matches: !!o.azHareket }),
    addEventListener: (t, f) => { (wdinle[t] = wdinle[t] || []).push(f); }, removeEventListener: (t, f) => { const a = wdinle[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); }, dispatchEvent: e => { olaylar.push(e); return true; },
    CustomEvent: function (ad, i) { this.type = ad; this.detail = i && i.detail; },
    setTimeout: (f, ms) => { zaman.push({ f, ms: ms || 0 }); return zaman.length; },
    requestAnimationFrame: o.rafYok ? null : (f => { raf.f = f; return ++raf.istek; }), cancelAnimationFrame: () => { raf.f = null; },
    performance: { now: () => { saat.t += saat.adim; return saat.t; } },
    MessageChannel: o.kanalYok ? undefined : function () { this.port1 = { postMessage: d => kuyruk.push(d) }; this.port2 = { onmessage: null }; p2 = this.port2; },
    PerformanceObserver: function (f) { this.observe = () => { uzunlar.push(f); }; },
    AppEkran: { aktif: () => ekran.ad },
    Float32Array, Float64Array, console: { error: () => {} }, JSON, Math, Number, String
  };
  Object.defineProperty(w, 'localStorage', { get: () => { if (o.depoYok) throw new Error('SecurityError'); return depoNesne; } });
  w.window = w;
  w.document = { readyState: 'complete', documentElement: { setAttribute: (k, v) => { attr[k] = v; } }, getElementById: id => dom[id] || null, hidden: false,
    addEventListener: (t, f) => { (dinle[t] = dinle[t] || []).push(f); },
    removeEventListener: (t, f) => { const a = dinle[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); } };
  vm.runInNewContext(KALITE, w, { filename: 'kalite.js' });
  const ates = (t, e) => (dinle[t] || []).concat(wdinle[t] || []).slice().forEach(f => f(e || {}));
  let sonBas = 0, sonG = -1e9;
  return {
    K: w.Kalite, depo, attr, olaylar, w, zaman, dinle, saat, raf, dom, ekran,
    ates, girdi: () => ates('pointerdown'),
    // bir kare: onceki kare basindan `aralik` ms sonra rAF, `is` ms sonra kare sonrasi gorev (MessageChannel). rAF yoksa false.
    kare(is, aralik) {
      const f = raf.f; if (!f) return false;
      raf.f = null; saat.t = Math.max(saat.t, (sonBas || saat.t) + aralik); sonBas = saat.t;
      f(saat.t);
      saat.t += is;
      while (kuyruk.length) { kuyruk.shift(); if (p2 && p2.onmessage) p2.onmessage({}); }
      return true;
    },
    // ms boyunca kareler (her 1 sn'de bir girdi: oyuncu oynuyor); izleme durursa false (saat yine ms ilerler)
    oyna(ms, is, aralik, girdiYok) {
      const bas = saat.t;
      while (saat.t - bas < ms) {
        if (!girdiYok && saat.t - sonG >= 1000) { sonG = saat.t; ates('pointerdown'); }
        if (!this.kare(is, aralik)) { saat.t = bas + ms; return false; }   // izleme durdu: saat yine ilerler (dongu biter)
      }
      return true;
    },
    uzun: e => uzunlar.forEach(f => f({ getEntries: () => e })),
    zamanlayicilar: () => { const z = zaman.splice(0); z.forEach(x => x.f()); return z.length; }
  };
}

dene('varsayilan: kayit yok -> otomatik, ipucu yuksek; html[data-kalite] yazilir; DPR tavani 2', () => {
  const o = kaliteKur();
  assert.strictEqual(o.K.secim(), 'oto'); assert.strictEqual(o.K.seviye(), 'yuksek');
  assert.strictEqual(o.attr['data-kalite'], 'yuksek');
  assert.strictEqual(o.K.dprTavan(), 2); assert.strictEqual(o.K.dpr(), 2);
  assert.strictEqual(o.K.parcacikSayisi(28), 28);
  for (let i = 0; i < 28; i++) assert.strictEqual(o.K.parcacikTut(i, 28), true);
  ['titreme', 'konfeti', 'blur'].forEach(e => assert.strictEqual(o.K.efektAcikMi(e), true, e));
});

dene('bozuk / eksik / yabanci kayit yok sayilir; depo hic yoksa da calisir', () => {
  ['{bozuk', 'null', '42', '[]', '{"secim":"ultra","oto":"x"}', '{"secim":5}'].forEach(v => {
    const o = kaliteKur({ depo: { ait_kalite: v } });
    assert.strictEqual(o.K.secim(), 'oto', v); assert.strictEqual(o.K.seviye(), 'yuksek', v);
  });
  const y = kaliteKur({ depoYok: true });
  assert.strictEqual(y.K.seviye(), 'yuksek');
  assert.strictEqual(y.K.sec('dusuk'), true); assert.strictEqual(y.K.seviye(), 'dusuk');
});

dene('elle secim kalici, AYRI anahtarda (ait_kalite); ilerleme/market kaydina dokunmaz; abonelere ve olaya bildirilir', () => {
  const o = kaliteKur({ depo: { ait_progress: '{"gold":5}', ait_market: '{"s":[]}' } });
  const bildirim = []; o.K.abone((s, onceki) => bildirim.push(onceki + '>' + s));
  assert.strictEqual(o.K.sec('orta'), true);
  assert.deepStrictEqual(JSON.parse(o.depo.ait_kalite), { v: 1, secim: 'orta', oto: null });
  assert.strictEqual(o.depo.ait_progress, '{"gold":5}'); assert.strictEqual(o.depo.ait_market, '{"s":[]}');
  assert.deepStrictEqual(bildirim, ['yuksek>orta']);
  assert.strictEqual(o.olaylar.length, 1); assert.strictEqual(o.olaylar[0].type, 'kalitedegisti');
  assert.strictEqual(o.attr['data-kalite'], 'orta');
  assert.strictEqual(o.K.sec('gecersiz'), false); assert.strictEqual(o.K.seviye(), 'orta');
  const o2 = kaliteKur({ depo: { ait_kalite: o.depo.ait_kalite } });
  assert.strictEqual(o2.K.seviye(), 'orta');
});

dene('seviye etkileri: orta DPR 1,5 / parcacik %60 / blur kapali; dusuk DPR 1 / %30 / titreme kapali (konfeti acik)', () => {
  const orta = kaliteKur({ depo: { ait_kalite: '{"secim":"orta"}' } }).K, dusuk = kaliteKur({ depo: { ait_kalite: '{"secim":"dusuk"}' } }).K;
  assert.strictEqual(orta.dprTavan(), 1.5); assert.strictEqual(orta.dpr(), 1.5);
  assert.strictEqual(orta.parcacikSayisi(28), 17); assert.strictEqual(orta.efektAcikMi('blur'), false); assert.strictEqual(orta.efektAcikMi('titreme'), true);
  assert.strictEqual(dusuk.dprTavan(), 1); assert.strictEqual(dusuk.parcacikSayisi(28), 8); assert.strictEqual(dusuk.parcacikSayisi(1), 1);
  assert.strictEqual(dusuk.parcacikSayisi(0), 0);
  assert.strictEqual(dusuk.efektAcikMi('titreme'), false); assert.strictEqual(dusuk.efektAcikMi('konfeti'), true);
  [7, 28, 60, 90].forEach(n => {
    let t = 0; for (let i = 0; i < n; i++) if (dusuk.parcacikTut(i, n)) t++;
    assert.strictEqual(t, dusuk.parcacikSayisi(n), 'parcacikTut adedi ' + n);
  });
});

dene('?kalite= zorlamasi yalniz yerel adreste; kaydedilmez; yayin adresinde etkisiz', () => {
  ['127.0.0.1', 'localhost', '192.168.1.20', '10.0.0.5', '172.20.1.1'].forEach(h => {
    const o = kaliteKur({ host: h, arama: '?kalite=dusuk' });
    assert.strictEqual(o.K.seviye(), 'dusuk', h); assert.strictEqual(o.depo.ait_kalite, undefined, h + ' kaydetti');
  });
  const f = kaliteKur({ protokol: 'file:', host: '', arama: '?fps=1&kalite=orta' });
  assert.strictEqual(f.K.seviye(), 'orta');
  ['ornek.github.io', '172.32.0.1', '8.8.8.8', 'kalite.example.com'].forEach(h => {
    const o = kaliteKur({ host: h, arama: '?kalite=dusuk' });
    assert.strictEqual(o.K.seviye(), 'yuksek', h + ' zorlama etkili');
  });
  const s = kaliteKur({ arama: '?kalite=dusuk', depo: { ait_kalite: '{"secim":"orta"}' } });
  assert.strictEqual(s.K.seviye(), 'dusuk');
  s.K.sec('yuksek'); assert.strictEqual(s.K.seviye(), 'yuksek', 'elle secim zorlamayi kaldirmali');
});

dene('ipuclari: deviceMemory <= 1 dusuk, <= 2 orta; hardwareConcurrency <= 2 orta; hareketi azalt orta; 4 cekirdek yuksek', () => {
  assert.strictEqual(kaliteKur({ nav: { deviceMemory: 1 } }).K.seviye(), 'dusuk');
  assert.strictEqual(kaliteKur({ nav: { deviceMemory: 2 } }).K.seviye(), 'orta');
  assert.strictEqual(kaliteKur({ nav: { hardwareConcurrency: 2 } }).K.seviye(), 'orta');
  assert.strictEqual(kaliteKur({ azHareket: true }).K.seviye(), 'orta');
  assert.strictEqual(kaliteKur({ nav: { hardwareConcurrency: 4, deviceMemory: undefined } }).K.seviye(), 'yuksek');
  assert.strictEqual(kaliteKur({ nav: { deviceMemory: 1 }, depo: { ait_kalite: '{"secim":"yuksek"}' } }).K.seviye(), 'yuksek', 'elle secim ipucunu ezer');
  assert.strictEqual(kaliteKur({ depo: { ait_kalite: '{"secim":"oto","oto":"orta"}' } }).K.seviye(), 'orta', 'kayitli otomatik karar');
});

dene('saf karar: is suresi esigi / agir / uzun gorev payi; 30 Hz kilitli + hafif is akici; 60 Hz gostermis cihazda 33 ms aralik yavas', () => {
  const K = kaliteKur().K, Z = K._IZ, y = K._yavasMi;
  assert.strictEqual(y(4, 33.3, 0, 0), 0, '30 Hz kilitli (taban bilinmiyor), is 4 ms: akici');
  assert.strictEqual(y(4, 33.3, 0, 33.3), 0, '30 Hz kilitli (taban 33): akici');
  assert.strictEqual(y(Z.isEsik + 1, 33.3, 0, 33.3), 1, 'is yuksek: yavas (kare araligi ne olursa olsun)');
  assert.strictEqual(y(Z.isAgir + 1, 50, 0, 0), 2, 'is cok yuksek: agir');
  assert.strictEqual(y(Z.isEsik, 16.7, 0, 16.7), 0, 'esikte: akici');
  assert.strictEqual(y(3, 16.7, Z.uzunPay + 0.01, 16.7), 1, 'uzun gorev payi: yavas');
  assert.strictEqual(y(3, 33.3, 0, 16.7), 3, '60 Hz gostermis cihazda surekli 33 ms aralik (GPU / raster darbogazi): yavas (aralik)');
  assert.strictEqual(y(3, 20, 0, 16.7), 0, 'aralik taban x oran altinda: akici');
  assert.strictEqual(y(3, 33.3, 0, 25), 0, 'taban 60 Hz degil: aralik sayilmaz');
  const o = K._pencere([5, 50, 4, 6, 3], 5, [16.7, 16.7, 60, 16.7], 4, 1000, 5000, 16.7);
  assert.strictEqual(o.is, 5, 'tek uzun kare ortancayi kaydirmaz'); assert.strictEqual(o.aralik, 16.7);
  assert.ok(Math.abs(o.uzunPay - 0.2) < 1e-9); assert.strictEqual(o.yavas, 0);
  assert.strictEqual(K._ortanca(new Float32Array([3, 1, 2, 9]), 4), 2.5);
  assert.strictEqual(K._ortanca([], 0), 0);
});

dene('mikro olcum karari (muhafazakar): skor tek basina en cok orta; dusuk yalniz cok uc skor ya da uc skor + zayif ipucu', () => {
  const K = kaliteKur().K, M = K._MIKRO, m = K._mikroSeviye, b = K._birles;
  assert.ok(M.orta < M.zayifDusuk && M.zayifDusuk < M.dusuk && M.dusuk < M.dur && M.dur < M.isinmaDur, 'esik sirasi');
  assert.strictEqual(m(M.orta * 0.5), 'yuksek'); assert.strictEqual(m(M.orta + 0.01), 'orta'); assert.strictEqual(m(M.dusuk + 0.01), 'dusuk');
  assert.strictEqual(m(M.dusuk), 'orta', 'cok uc olmayan skor tek basina dusuk degil');
  assert.strictEqual(m(0), null); assert.strictEqual(m(NaN), null);
  assert.strictEqual(b('yuksek', M.orta * 0.5, 4, 2), 'yuksek', 'hizli skor: zayif ipucu tek basina dusurmez');
  assert.strictEqual(b('orta', M.orta * 0.5, 8, 8), 'orta', 'ipucu tabanin altina inilmez');
  assert.strictEqual(b('yuksek', M.orta + 1, 8, 8), 'orta');
  assert.strictEqual(b('yuksek', M.orta + 1, 4, 2), 'orta', 'orta skor + zayif ipucu: yine orta (dusuk yok)');
  assert.strictEqual(b('yuksek', M.zayifDusuk + 1, 8, 8), 'orta', 'uc skor, ipucu guclu: orta');
  assert.strictEqual(b('yuksek', M.zayifDusuk + 1, 4, 8), 'dusuk', 'uc skor + 4 cekirdek: dusuk');
  assert.strictEqual(b('yuksek', M.zayifDusuk + 1, 8, 2), 'dusuk', 'uc skor + 2 GB: dusuk');
  assert.strictEqual(b('yuksek', M.dusuk + 1, 8, 8), 'dusuk', 'cok uc skor: dusuk');
  assert.strictEqual(b('yuksek', null, 2, 1), 'yuksek', 'olcum yok: yalniz ipucu');
});

dene('otomasyon altinda (webdriver / HeadlessChrome) mikro olcum ve izleme yok; ?kaliteOlc=1 yerelde acar, yayinda etkisiz; zorlamada yok', () => {
  const a = kaliteKur({ nav: { userAgent: 'Mozilla/5.0 HeadlessChrome/158' } });
  assert.strictEqual(a.zaman.length, 0, 'acilis zamanlayicisi kuruldu'); assert.strictEqual(a.K.olc(), false); assert.strictEqual(a.raf.istek, 0);
  a.girdi(); assert.strictEqual(a.raf.istek, 0, 'girdi izleme baslatti'); assert.strictEqual(a.dinle.pointerdown, undefined, 'dinleyici kuruldu');
  const b = kaliteKur({ nav: { webdriver: true } }); assert.strictEqual(b.K.olc(), false); assert.strictEqual(b.zaman.length, 0);
  const c = kaliteKur({ nav: { userAgent: 'HeadlessChrome' }, arama: '?kaliteOlc=1' });
  assert.strictEqual(c.zaman.length, 1, 'acilis olcumu kurulmadi'); assert.strictEqual(c.K.olc(), true); assert.strictEqual(c.raf.istek, 1);
  const d = kaliteKur({ host: 'ornek.github.io', nav: { userAgent: 'HeadlessChrome' }, arama: '?kaliteOlc=1' });
  assert.strictEqual(d.K.olc(), false, 'yayinda ?kaliteOlc etkisiz'); assert.strictEqual(d.zaman.length, 0);
  const e = kaliteKur({ arama: '?kalite=orta' }); assert.strictEqual(e.K.olc(), false, 'gelistirme zorlamasinda izleme yok');
  const f = kaliteKur({ depo: { ait_kalite: '{"secim":"dusuk"}' } }); assert.strictEqual(f.K.olc(), false, 'elle dusukte izleme yok');
  const g = kaliteKur({ depo: { ait_kalite: '{"secim":"orta","oneri":"hayir"}' } }); assert.strictEqual(g.K.olc(), false, 'oneri cevaplandi: elle secimde izleme yok');
  const h = kaliteKur({ kanalYok: true }); assert.strictEqual(h.K.olc(), false, 'MessageChannel yok: izleme yok (hata da yok)');
});

dene('izleme: 30 Hz kilitli + hafif is (60 sn) dusurmez; is yuksek -> ardisik pencerelerden sonra bir seviye, bekleme, sonra bir seviye daha; dusukte izleme durur', () => {
  const a = kaliteKur(); assert.strictEqual(a.K.olc(), true);
  assert.ok(a.oyna(60000, 4, 1000 / 30)); assert.strictEqual(a.K.seviye(), 'yuksek'); assert.strictEqual(a.K._iz().dusus, 0);
  assert.strictEqual(a.K._iz().son.yavas, 0);
  const b = kaliteKur(), Z = b.K._IZ, bas = b.saat.t; b.K.olc();
  let ilk = 0; while (b.K.seviye() === 'yuksek' && b.saat.t - bas < 30000) b.oyna(100, Z.isEsik + 6, 1000 / 30);
  ilk = b.saat.t - bas;
  assert.strictEqual(b.K.seviye(), 'orta'); assert.strictEqual(JSON.parse(b.depo.ait_kalite).oto, 'orta');
  // en erken: atla + pencere + (ardisik - 1) degerlendirme araligi
  assert.ok(ilk >= Z.atla + Z.pencere + (Z.ardisik - 1) * Z.adim && ilk < Z.atla + Z.pencere + (Z.ardisik + 1) * Z.adim, 'ilk dusus ' + ilk);
  const ikinci = b.saat.t; while (b.K.seviye() === 'orta' && b.saat.t - ikinci < 30000) b.oyna(100, Z.isEsik + 6, 1000 / 30);
  assert.strictEqual(b.K.seviye(), 'dusuk'); assert.ok(b.saat.t - ikinci >= Z.bekle + Z.pencere + (Z.ardisik - 1) * Z.adim, 'bekleme yok');
  assert.strictEqual(b.K._iz().acik, false, 'dusukte izleme durmadi'); assert.strictEqual(b.raf.f, null);
  // agir: daha az ardisik degerlendirme
  const c = kaliteKur(), bc = c.saat.t; c.K.olc();
  while (c.K.seviye() === 'yuksek' && c.saat.t - bc < 30000) c.oyna(100, Z.isAgir + 10, 1000 / 30);
  assert.strictEqual(c.K.seviye(), 'orta'); assert.ok(c.saat.t - bc < Z.atla + Z.pencere + Z.agirArdisik * Z.adim + 200, 'agir dusus ' + (c.saat.t - bc));
});

dene('izleme: otomatik YUKSELTME yok; tek sicrama (2 sn agir) ve 4 sn yavas / 4 sn akici salinim (60 sn) dusurmez', () => {
  const a = kaliteKur({ depo: { ait_kalite: '{"secim":"oto","oto":"orta","m":1}' } });
  a.K.olc(); a.oyna(60000, 2, 1000 / 60);
  assert.strictEqual(a.K.seviye(), 'orta', 'akici kareler seviyeyi yukseltti');
  const b = kaliteKur(); b.K.olc();
  b.oyna(8000, 3, 1000 / 60); b.oyna(2000, 120, 1000 / 60); b.oyna(20000, 3, 1000 / 60);   // sandik acilisi / gecis benzeri sicrama
  assert.strictEqual(b.K.seviye(), 'yuksek', 'tek sicrama dusurdu');
  const c = kaliteKur(), Z = c.K._IZ; c.K.olc();
  for (let i = 0; i < 8; i++) { c.oyna(4000, Z.isEsik + 6, 1000 / 30); c.oyna(4000, 3, 1000 / 60); }
  assert.strictEqual(c.K.seviye(), 'yuksek', 'salinim dusurdu'); assert.ok(c.K._iz().acik);
  // uzun gorevler: kareler hafif ama surekli > %25 uzun gorev -> yavas
  const d = kaliteKur(), bd = d.saat.t; d.K.olc();
  while (d.K.seviye() === 'yuksek' && d.saat.t - bd < 30000) { d.oyna(500, 3, 1000 / 60); d.uzun([{ startTime: d.saat.t - 200, duration: 180 }]); }
  assert.strictEqual(d.K.seviye(), 'orta', 'uzun gorev payi dusurmedi');
});

dene('izleme: 60 Hz gosterip sonra surekli 33 ms (is kucuk: GPU / raster darbogazi) bir seviye dusurur (gorunurluk basina bir); bastan 30 Hz kilitli dusurmez', () => {
  const a = kaliteKur(), ba = a.saat.t; a.K.olc();
  a.oyna(8000, 2, 1000 / 60); assert.ok(Math.abs(a.K._iz().taban - 1000 / 60) < 0.5, 'taban ogrenilmedi ' + a.K._iz().taban);
  while (a.K.seviye() === 'yuksek' && a.saat.t - ba < 40000) a.oyna(100, 3, 1000 / 30);
  assert.strictEqual(a.K.seviye(), 'orta');
  assert.ok(!a.depo.ait_kalite || JSON.parse(a.depo.ait_kalite).oto !== 'orta', 'yalniz kare araligiyla dusus kayda yazildi');
  assert.strictEqual(a.K._iz().oturumOto, 'orta');
  assert.strictEqual(kaliteKur({ depo: a.depo }).K.seviye(), 'yuksek', 'yeni oturum yalniz kare araligi dususunu tasidi');
  a.oyna(40000, 3, 1000 / 30); assert.strictEqual(a.K.seviye(), 'orta', 'yalniz kare araligiyla ikinci dusus (gorunurluk basina bir)');
  a.oyna(20000, a.K._IZ.isEsik + 6, 1000 / 30); assert.strictEqual(a.K.seviye(), 'dusuk', 'is suresi yuksekse yine duser');
  const b = kaliteKur(); b.K.olc(); b.oyna(60000, 3, 1000 / 30);
  assert.strictEqual(b.K.seviye(), 'yuksek'); assert.strictEqual(b.K._iz().taban, 0, '30 Hz taban sayildi');
  // gizlenip donunce taban unutulur (pil tasarrufu arka planda acilmis olabilir)
  a.w.document.hidden = true; a.ates('visibilitychange'); assert.strictEqual(a.K._iz().taban, 0); assert.strictEqual(a.K._iz().acik, false);
  // acilis taban ornegi (tabanOlc) de 60 Hz'den yavas araligi taban saymaz
  const t = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"yuksek","m":1}' } }); t.zamanlayicilar();
  assert.strictEqual(t.K._iz().tabanOlcuyor, true); for (let i = 0; i < 40 && t.raf.f; i++) t.kare(1, 1000 / 30);
  assert.strictEqual(t.K._iz().tabanOlcuyor, false); assert.strictEqual(t.K._iz().taban, 0, '30 Hz acilis ornegi taban sayildi');
});

dene('izleme: oyun dongusu nabzi girdisiz izlemeyi canli tutar; <= 3 sn duraklama pencereyi sifirlamaz, uzun ara sifirlar', () => {
  const a = kaliteKur(), Z = a.K._IZ; a.K.olc();
  for (let i = 0; i < 600; i++) { a.K.nabiz(); a.kare(3, 1000 / 60); }          // 10 sn, hic girdi yok
  assert.strictEqual(a.K._iz().acik, true, 'nabiz izlemeyi canli tutmadi');
  const b = kaliteKur(); b.K.olc(); b.oyna(7000, 3, 1000 / 60);
  const bas = b.K._iz().izBas;
  assert.strictEqual(b.oyna(Z.bos + 1500, 3, 1000 / 60, true), false); assert.strictEqual(b.K._iz().acik, false);
  b.girdi(); assert.strictEqual(b.K._iz().izBas, bas, 'kisa duraklama pencereyi sifirladi');
  b.oyna(Z.bos + 1500, 3, 1000 / 60, true); b.saat.t += Z.devam + 1000; b.girdi();
  assert.ok(b.K._iz().izBas > bas, 'uzun aradan sonra pencere sifirlanmadi');
  const c = kaliteKur(); c.K.olc(); for (let i = 0; i < 50; i++) c.K.nabiz();
  assert.strictEqual(c.K._iz().acik, true);
});

dene('izleme: cok yavas cihaz (5 sn\'de 20 kareden az, agir kareler) agir sayilir ve duser; az ama hafif kare karar vermez', () => {
  const a = kaliteKur(), ba = a.saat.t; a.K.olc();
  while (a.K.seviye() === 'yuksek' && a.saat.t - ba < 30000) a.oyna(1000, 300, 300);
  assert.strictEqual(a.K.seviye(), 'orta', '300 ms kareler dusurmedi');
  const b = kaliteKur(); b.K.olc(); b.oyna(30000, 2, 300);             // seyrek ama hafif kareler (ornegin arali oturum)
  assert.strictEqual(b.K.seviye(), 'yuksek');
});

dene('dinleyiciler: izleme kalici kapaninca (en dusuk, elle Dusuk, oneriye Hayir) belge dinleyicileri ve PerformanceObserver birakilir; gerekince geri', () => {
  const a = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"yuksek","m":3}' } }); a.K.olc();   // m var: mikro olcum beklemiyor
  assert.strictEqual(a.K._iz().dinliyor, true); assert.strictEqual(a.K._iz().gozcu, true);
  for (let i = 0; i < 400 && a.K.seviye() !== 'dusuk'; i++) a.oyna(100, a.K._IZ.isAgir + 10, 1000 / 30);
  assert.strictEqual(a.K.seviye(), 'dusuk');
  assert.strictEqual(a.K._iz().dinliyor, false, 'dusukte dinleyici kaldi'); assert.strictEqual(a.K._iz().gozcu, false);
  ['pointerdown', 'pointermove', 'keydown', 'visibilitychange', 'click'].forEach(t => assert.strictEqual((a.dinle[t] || []).length, 0, t + ' birakilmadi'));
  a.K.sec('yuksek'); assert.strictEqual(a.K._iz().dinliyor, true, 'elle Yuksek: oneri icin dinleyici geri gelmedi');
  a.K.sec('dusuk'); assert.strictEqual(a.K._iz().dinliyor, false, 'elle Dusuk: dinleyici kaldi');
  const m = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"dusuk","m":3}' } }); assert.strictEqual(m.K._iz().dinliyor, false, 'acilista gereksiz dinleyici');
  const h = kaliteKur({ dom: true, depo: { ait_kalite: '{"v":1,"secim":"yuksek","oto":null,"m":3}' } }); h.K.olc();
  for (let i = 0; i < 300 && !h.K._iz().oneriAcik; i++) h.oyna(100, h.K._IZ.isEsik + 6, 1000 / 30);
  assert.strictEqual(h.K._iz().dinliyor, true, 'oneri acikken dinleyici yok');
  h.K._oneriCevap('hayir'); assert.strictEqual(h.K._iz().dinliyor, false, 'Hayir sonrasi dinleyici kaldi');
});

dene('izleme: girdi yoksa 4 sn sonra durur (rAF istegi yok); sayfa gizlenince durur; girdi yeniden baslatir, pencere bastan dolar', () => {
  const a = kaliteKur(), Z = a.K._IZ; a.K.olc();
  assert.strictEqual(a.oyna(Z.bos + 1500, 3, 1000 / 60, true), false, 'girdisiz izleme durmadi');
  assert.strictEqual(a.K._iz().acik, false); assert.strictEqual(a.raf.f, null);
  a.girdi(); assert.strictEqual(a.K._iz().acik, true); assert.ok(a.raf.f);
  a.oyna(1000, 3, 1000 / 60); a.w.document.hidden = true; a.kare(3, 16.7);
  assert.strictEqual(a.K._iz().acik, false, 'gizliyken izleme surdu'); assert.strictEqual(a.raf.f, null);
  // girdi oyun basladi sayilir: Kalite.olc ve girdi ikisi de acar
  const b = kaliteKur(); b.girdi(); assert.strictEqual(b.K._iz().acik, true);
});

dene('acilis mikro olcumu: dilim suresi -> seviye, kayda m; m varsa yeniden olcmez; eski kayitta yalniz dusurur; gizlenince bir kez yeniden', () => {
  const M = kaliteKur().K._MIKRO;
  const sur = (o, ms) => { o.saat.adim = ms; let n = 0; while (o.zaman.length && n++ < 50) o.zamanlayicilar(); o.saat.adim = 0; };   // mikroDilim saati 2 kez okur: dilim = adim
  const a = kaliteKur(); sur(a, M.dusuk + 2);
  assert.strictEqual(a.K.seviye(), 'dusuk'); const ka = JSON.parse(a.depo.ait_kalite); assert.strictEqual(ka.oto, 'dusuk'); assert.ok(ka.m > M.dusuk);
  const b = kaliteKur({ nav: { hardwareConcurrency: 8 } }); sur(b, M.orta + 0.5); assert.strictEqual(b.K.seviye(), 'orta');
  const c = kaliteKur({ nav: { hardwareConcurrency: 4 } }); sur(c, M.orta + 0.5); assert.strictEqual(c.K.seviye(), 'orta', 'orta skor + 4 cekirdek dusuk olmamali');
  const c2 = kaliteKur({ nav: { hardwareConcurrency: 4 } }); sur(c2, M.zayifDusuk + 1); assert.strictEqual(c2.K.seviye(), 'dusuk', 'uc skor + 4 cekirdek');
  const d = kaliteKur(); sur(d, 0.5); assert.strictEqual(d.K.seviye(), 'yuksek');
  // eski kayit (m yok): tek seferlik taze karar (eski oto ile birlestirilmez: yanlis kalici dusus duzelir); m varsa olcum yok
  const e = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"dusuk"}' } }); sur(e, 0.5);
  assert.strictEqual(e.K.seviye(), 'yuksek', 'eski kayit taze belirlenmedi'); assert.ok(JSON.parse(e.depo.ait_kalite).m > 0);
  const f = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"yuksek"}' } }); sur(f, M.dusuk + 2);
  assert.strictEqual(f.K.seviye(), 'dusuk', 'eski kayitta yavas cihaz dusmedi');
  // erken karar: isinma dilimi esigi net asarsa tek dilimde durur ama en cok "orta" (tek dilim kalici dusuk vermez)
  const er = kaliteKur(); er.zamanlayicilar(); er.saat.adim = M.isinmaDur + 5; er.zamanlayicilar(); er.saat.adim = 0;
  assert.strictEqual(er.K.seviye(), 'orta', 'tek dilimle erken karar orta degil'); assert.strictEqual(er.K._iz().mikro, false);
  assert.ok(JSON.parse(er.depo.ait_kalite).m > M.isinmaDur);
  // sayilan dilim esigi asarsa bir dilim daha; ikisi de asarsa dusuk (iki dilim), biri asip sonrakiler normalse tam olcum surer
  const er2 = kaliteKur(); er2.zamanlayicilar(); er2.saat.adim = 1; er2.zamanlayicilar(); er2.saat.adim = M.dur + 5; er2.zamanlayicilar();
  assert.strictEqual(er2.K._iz().mikro, true, 'tek sayilan dilimde durdu'); er2.zamanlayicilar(); er2.saat.adim = 0;
  assert.strictEqual(er2.K.seviye(), 'dusuk', 'iki dilim esigi asti ama dusuk degil'); assert.strictEqual(er2.K._iz().mikro, false);
  const er3 = kaliteKur(); er3.zamanlayicilar(); er3.saat.adim = 1; er3.zamanlayicilar(); er3.saat.adim = M.dur + 5; er3.zamanlayicilar();
  er3.saat.adim = 1; let n3 = 0; while (er3.zaman.length && n3++ < 20) er3.zamanlayicilar(); er3.saat.adim = 0;
  assert.strictEqual(er3.K.seviye(), 'yuksek', 'tek asan dilim ortancayi bozdu');
  // izleme oto yazdiysa (m = 0 isareti) sonraki acilista mikro yukseltmez; eski surum kaydi (m alani yok) ilk geciste taze
  const iz = kaliteKur(); iz.K.olc(); for (let i = 0; i < 300 && iz.K.seviye() === 'yuksek'; i++) iz.oyna(100, iz.K._IZ.isAgir + 10, 1000 / 30);
  const kz = JSON.parse(iz.depo.ait_kalite); assert.strictEqual(kz.oto, 'orta'); assert.strictEqual(kz.m, 0, 'izleme yazarken isaret yok');
  const iz2 = kaliteKur({ depo: { ait_kalite: iz.depo.ait_kalite } }); sur(iz2, 0.5);
  assert.strictEqual(iz2.K.seviye(), 'orta', 'mikro izlemenin dusurdugu seviyeyi yukseltti'); assert.ok(JSON.parse(iz2.depo.ait_kalite).m > 0);
  const iz3 = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"orta","m":0}' } }); sur(iz3, M.dusuk + 2);
  assert.strictEqual(iz3.K.seviye(), 'dusuk', 'isaretli kayitta yavas cihaz dusmedi');
  const g = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"yuksek","m":0.8}' } }); sur(g, M.dusuk + 2);
  assert.strictEqual(g.K.seviye(), 'yuksek', 'm varken yeniden olculdu');
  // sayfa gizliyken dilim: iptal; gorununce bir kez yeniden (ikinci iptalde tekrar yok)
  const h = kaliteKur(); h.zamanlayicilar(); h.w.document.hidden = true; h.zamanlayicilar();
  assert.strictEqual(h.K._iz().mikro, false); assert.strictEqual(h.depo.ait_kalite, undefined);
  h.w.document.hidden = false; h.ates('visibilitychange'); sur(h, M.dusuk + 2); assert.strictEqual(h.K.seviye(), 'dusuk', 'yeniden olcum yok');
  const p = kaliteKur(); p.zamanlayicilar(); p.w.document.hidden = true; p.zamanlayicilar();
  p.w.document.hidden = false; p.ates('visibilitychange'); p.zamanlayicilar(); p.w.document.hidden = true; p.zamanlayicilar();
  p.w.document.hidden = false; p.ates('visibilitychange'); sur(p, M.dusuk + 2);
  assert.strictEqual(p.depo.ait_kalite, undefined, 'ikinci iptalden sonra yeniden olculdu');
});

dene('kayit uyumu: eski {v:1, secim, oto} aynen okunur ve yazilir; m / oneri yalniz varsa; bozuk m / oneri yok sayilir', () => {
  const a = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"orta","oto":"dusuk"}' } });
  assert.strictEqual(a.K.seviye(), 'orta'); a.K.sec('orta');
  assert.deepStrictEqual(JSON.parse(a.depo.ait_kalite), { v: 1, secim: 'orta', oto: 'dusuk' });
  const b = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"orta","m":"x","oneri":"belki"}' } });
  assert.strictEqual(b.K.seviye(), 'orta'); assert.strictEqual(b.K._iz().m, null);
  const c = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"yuksek","oto":null,"m":1.5,"oneri":"hayir"}' } });
  c.K.sec('yuksek'); assert.deepStrictEqual(JSON.parse(c.depo.ait_kalite), { v: 1, secim: 'yuksek', oto: null, m: 1.5, oneri: 'hayir' });
});

dene('oneri: elle Yuksek + surekli yavaslik -> oyun ekraninda gosterilmez, ana ekranda gosterilir; Hayir kalici (bir daha yok); Evet -> Otomatik bir alt', () => {
  const yavas = o => { const b = o.saat.t; while (!o.K._iz().oneriBekliyor && !o.K._iz().oneriAcik && o.saat.t - b < 30000) o.oyna(100, o.K._IZ.isEsik + 6, 1000 / 30); };
  const a = kaliteKur({ dom: true, ekran: 'ates', depo: { ait_kalite: '{"v":1,"secim":"yuksek","oto":null}' } });
  assert.strictEqual(a.K.olc(), true); yavas(a);
  assert.strictEqual(a.K.seviye(), 'yuksek', 'elle secim otomatikce degisti');
  assert.strictEqual(a.K._iz().oneriBekliyor, true); assert.strictEqual(a.dom.kaliteOneri._s.has('gorunur'), false, 'oyun sirasinda gosterildi');
  assert.strictEqual(a.K._iz().acik, false, 'oneri beklerken izleme surdu');
  a.ekran.ad = 'home'; a.ates('click'); a.zamanlayicilar();
  assert.strictEqual(a.dom.kaliteOneri._s.has('gorunur'), true, 'ana ekranda gosterilmedi'); assert.strictEqual(a.dom.kaliteOneri.attr['aria-hidden'], 'false');
  a.dom.kaliteOneri._click({ target: { closest: () => ({ getAttribute: () => 'hayir' }) } });
  assert.strictEqual(a.dom.kaliteOneri._s.has('gorunur'), false); assert.strictEqual(a.K.seviye(), 'yuksek');
  assert.strictEqual(JSON.parse(a.depo.ait_kalite).oneri, 'hayir');
  assert.strictEqual(a.K.olc(), false, 'Hayir sonrasi izleme / oneri yeniden');
  const a2 = kaliteKur({ dom: true, depo: { ait_kalite: a.depo.ait_kalite } }); assert.strictEqual(a2.K.olc(), false, 'Hayir kalici degil');
  // Evet: Otomatik, bir alt seviyeden; izleme otomatik olarak surer
  const b = kaliteKur({ dom: true, ekran: 'home', depo: { ait_kalite: '{"v":1,"secim":"orta","oto":null}' } });
  b.K.olc(); yavas(b); assert.strictEqual(b.K._iz().oneriAcik, true, 'ana ekranda hemen gosterilmedi');
  // acikken: izleme yeniden acilmaz; ekran degisirse / ayarlar acilirsa cevapsiz gizlenir, ana ekranda yeniden gosterilir
  assert.strictEqual(b.K.olc(), false, 'oneri acikken izleme acildi'); b.girdi(); assert.strictEqual(b.K._iz().acik, false);
  b.ekran.ad = 'ates'; b.ates('click'); b.zamanlayicilar();
  assert.strictEqual(b.dom.kaliteOneri._s.has('gorunur'), false, 'ekran degisince gizlenmedi'); assert.strictEqual(b.dom.kaliteOneri.attr['aria-hidden'], 'true');
  assert.strictEqual(b.K._iz().oneriBekliyor, true); assert.strictEqual(JSON.parse(b.depo.ait_kalite).oneri, undefined, 'cevap yazildi');
  b.ekran.ad = 'home'; b.ates('popstate'); b.ates('click'); b.zamanlayicilar();
  assert.strictEqual(b.dom.kaliteOneri._s.has('gorunur'), true, 'ana ekranda yeniden gosterilmedi');
  // oyun dosyalari ilk kez yuklenip gecis tiklamadan sonra olursa: core.js 'appekran' olayi hemen gizler
  b.ekran.ad = 'tempo'; b.ates('appekran');
  assert.strictEqual(b.dom.kaliteOneri._s.has('gorunur'), false, 'appekran ile gizlenmedi');
  b.ekran.ad = 'home'; b.ates('appekran'); b.zamanlayicilar(); assert.strictEqual(b.dom.kaliteOneri._s.has('gorunur'), true, 'appekran ile ana ekranda gosterilmedi');
  b.dom.sheet._s.add('show'); b.ates('keydown'); b.zamanlayicilar();
  assert.strictEqual(b.dom.kaliteOneri._s.has('gorunur'), false, 'ayarlar acilinca gizlenmedi');
  b.dom.sheet._s.delete('show'); b.ates('click'); b.zamanlayicilar(); assert.strictEqual(b.K._iz().oneriAcik, true);
  b.K._oneriCevap('evet');
  assert.strictEqual(b.K.secim(), 'oto'); assert.strictEqual(b.K.seviye(), 'dusuk');
  assert.deepStrictEqual(JSON.parse(b.depo.ait_kalite), { v: 1, secim: 'oto', oto: 'dusuk', m: 0, oneri: 'evet' });
  // otomatik secimde oneri cikmaz (sistem kendisi dusurur); en dusukte de cikmaz
  const c = kaliteKur({ dom: true }); c.K.olc(); for (let i = 0; i < 400 && c.K.seviye() !== 'dusuk'; i++) c.oyna(100, c.K._IZ.isEsik + 6, 1000 / 30);
  assert.strictEqual(c.K._iz().oneriBekliyor || c.K._iz().oneriAcik, false); assert.strictEqual(c.K.olc(), false);
  // ayarlar acikken gosterilmez
  const d = kaliteKur({ dom: true, depo: { ait_kalite: '{"secim":"yuksek"}' } }); d.dom.sheet._s.add('show'); d.K.olc(); yavas(d);
  assert.strictEqual(d.K._iz().oneriAcik, false); d.dom.sheet._s.delete('show'); d.ates('click'); d.zamanlayicilar(); assert.strictEqual(d.K._iz().oneriAcik, true);
});

dene('ayarlar: Otomatik secimde etkin seviye gorunur ("şu an: Orta"); elle secim otomatigi gecer; elle -> Otomatik yeniden olcer', () => {
  const a = kaliteKur({ dom: true, depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"orta","m":2}' } });
  a.K.sec('oto');
  assert.strictEqual(a.dom.kaliteSimdi.textContent, 'şu an: Orta'); assert.ok(/^Otomatik \(şu an: Orta\)/.test(a.dom.kaliteNot.textContent), a.dom.kaliteNot.textContent);
  a.K.sec('yuksek'); assert.strictEqual(a.K.seviye(), 'yuksek'); assert.strictEqual(a.dom.kaliteSimdi.textContent, '');
  assert.ok(!/Otomatik/.test(a.dom.kaliteNot.textContent));
  const olay0 = a.olaylar.length; a.zaman.length = 0;
  a.K.sec('oto');
  const k = JSON.parse(a.depo.ait_kalite); assert.strictEqual(k.oto, 'yuksek', 'elle -> Otomatik: olcum bitene kadar onceki seviye'); assert.strictEqual(k.m, undefined);
  assert.strictEqual(a.K._iz().mikro, true, 'yeniden olcum baslamadi'); assert.strictEqual(a.K.seviye(), 'yuksek', 'olcum bitene kadar onceki seviye korunmali');
  assert.strictEqual(a.olaylar.length, olay0, 'olcum bitmeden kalitedegisti');
  assert.ok(a.zaman.some(z => z.ms >= 400), 'olcum panel gecisini beklemiyor');
  a.saat.adim = a.K._MIKRO.orta + 0.3; let n = 0; while (a.zaman.length && n++ < 50) a.zamanlayicilar(); a.saat.adim = 0;
  assert.strictEqual(a.K.seviye(), 'orta'); assert.strictEqual(a.dom.kaliteSimdi.textContent, 'şu an: Orta');
  assert.strictEqual(a.olaylar.length, olay0 + 1, 'tek kalitedegisti olmali');
  // Otomatik zaten seciliyken yeniden Otomatik: olcum / sifirlama yok
  const b = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"dusuk","m":2}' } }); b.K.sec('oto');
  assert.strictEqual(b.K.seviye(), 'dusuk'); assert.strictEqual(b.K._iz().mikro, false);
  // elle -> Otomatik ama mikro calisamiyor (otomasyon): eski anlam, ipucu seviyesi
  const c = kaliteKur({ nav: { webdriver: true, deviceMemory: 2 }, depo: { ait_kalite: '{"v":1,"secim":"dusuk","oto":null}' } });
  c.K.sec('oto'); assert.strictEqual(c.K.seviye(), 'orta', 'ipucuna donmedi'); assert.strictEqual(JSON.parse(c.depo.ait_kalite).oto, null);
  // elle -> Otomatik, mikro: taze karar elle seviyenin ustune cikabilir (kullanicinin kendi istegi)
  const d = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"dusuk","oto":null,"m":0}' } }); d.K.sec('oto');
  assert.strictEqual(d.K.seviye(), 'dusuk'); d.saat.adim = 0.5; let m = 0; while (d.zaman.length && m++ < 50) d.zamanlayicilar(); d.saat.adim = 0;
  assert.strictEqual(d.K.seviye(), 'yuksek', 'elle -> Otomatik taze olculmedi');
  // seviye degisince izleme penceresi bastan (eski seviyenin ornekleri atilir)
  const e = kaliteKur({ depo: { ait_kalite: '{"v":1,"secim":"oto","oto":"yuksek","m":2}' } }); e.K.olc(); e.oyna(7000, 3, 1000 / 60);
  const bas = e.K._iz().izBas; e.K.sec('orta'); assert.ok(e.K._iz().izBas > bas + 6000, 'seviye degisiminde pencere sifirlanmadi');
});

// ---------------------------------------------------------------
// Istege bagli: headless butce olcumu (tools/perfOlc.js; GPU yolu, 4x CPU kisma, yuksek kalite)
// ---------------------------------------------------------------
const BUTCE = { medyan: 20, p95: 34 };   // ms; p95 60 Hz'de 2 kare (33,3) + rAF zaman damgasi oynamasi (docs/PERFORMANS.md)
const BUTCE_SAHNE = ['market-liste', 'market-onizleme', 'market-sandik', 'tempo-surukle', 'tempo-temizle', 'suzul-b5', 'h2048-10'];
function chromeVar() {
  return [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    .filter(Boolean).some(a => fs.existsSync(a));
}
console.log('butce (headless, istege bagli)');
if (process.argv.indexOf('--butce') < 0) {
  console.log('  ATLANDI butce olcumu (istege bagli: node tools/perfTest.js --butce); basarisiz sayilmadi'); atlandi++;
} else if (!chromeVar()) {
  console.log('  ATLANDI butce olcumu (Chrome yok: CHROME_YOL ile chrome.exe yolunu verin); basarisiz sayilmadi'); atlandi++;
} else {
  dene('4x CPU kisma, GPU yolu, yuksek kalite: ' + BUTCE_SAHNE.join(', ') + ' medyan <= ' + BUTCE.medyan + ' ms, p95 <= ' + BUTCE.p95 + ' ms', () => {
    const json = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'perf-test-')), 'olcum.json');
    const r = cp.spawnSync(process.execPath, [path.join(__dirname, 'perfOlc.js'), '--gpu', '--kisma', '4', '--kalite', 'yuksek', '--sahne', BUTCE_SAHNE.join(','), '--json', json],
      { encoding: 'utf8', timeout: 15 * 60 * 1000 });
    assert.ok(fs.existsSync(json), 'perfOlc calismadi: ' + (r.stdout || '').slice(-400) + (r.stderr || '').slice(-400));
    const s = JSON.parse(fs.readFileSync(json, 'utf8')).sonuclar, asim = [];
    s.forEach(x => {
      console.log('       ' + x.sahne.padEnd(16) + ' medyan ' + x.medyan.toFixed(1) + '  p95 ' + x.p95.toFixed(1) + '  >50 ' + x.uzunKare + '  DOM ' + x.domMax);
      if (x.hata) asim.push(x.sahne + ': calisma hatasi');
      if (x.medyan > BUTCE.medyan) asim.push(x.sahne + ' medyan ' + x.medyan.toFixed(1));
      if (x.p95 > BUTCE.p95) asim.push(x.sahne + ' p95 ' + x.p95.toFixed(1));
    });
    assert.strictEqual(s.length, BUTCE_SAHNE.length, 'eksik sahne');
    assert.deepStrictEqual(asim, []);
  });
}

console.log(gecti + ' test gecti' + (atlandi ? ', ' + atlandi + ' atlandi' : '') + (process.exitCode ? ' (HATA var)' : ''));
