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

// Bilinen istisnalar (yeni kod EKLEMEZ): Sirala Dur dokum seridi
// yuksekligi (tasarim geregi kisa, tek oge). Listeyi buyutmek yerine transform kullan.
const GECIS_ISTISNA = ['.ss-akis'];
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
// animasyonlaridir ve hafif modda durur (style.css HAFIF MOD).
// (gorsel donusum E: kcCrawl, ssYolAk, yukleDon, ssoHazir kaldirildi; kalan istisnalar oyun alaninin kendi cizimi)
// Gerekceli istisna (gorsel ince ayar): yalniz iki bolum haritasinin yolu 7-8 sn'de bir kez akar (stroke-dashoffset; SVG kesikli cizgi
// transform ile akitilamaz). Yalniz harita ekranlari gorunurken kosar (offstage'de js/core.js ekranUyut duraklatir; steps(): saniyede ~9 boyama), hafif / reduced-motion'da durur.
const SONSUZ_ISTISNA = { kcYolAk: 'stroke-dashoffset (Kacis? haritasi yolu, 7 sn)', ssYolAk: 'stroke-dashoffset (Sirala Dur haritasi yolu, 8 sn)', wildPulse: 'filter', ssAkisKay: 'background-position (dokum suresince)',
  ssoBagetKar: 'karistirma suresince', ssoCalkala: 'karistirma suresince' };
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

dene('hafif modda ve reduced-motion icinde harita yolu akisi durur (kcYolAk, ssYolAk); yavas: 6-8 sn', () => {
  assert.ok(/html\[data-hafif="1"\] \.kc-path-glow, html\[data-hafif="1"\] \.ss-yol-serit[^{]*\{animation:none;\}/.test(CSS), 'hafif');
  assert.ok(/\.phone\.reduced-motion \.kc-path-glow, \.phone\.reduced-motion \.ss-yol-serit[^{]*\{animation:none;\}/.test(CSS), 'reduced-motion');
  assert.ok(/prefers-reduced-motion: reduce\)\{\s*\.kc-path-glow, \.ss-yol-serit/.test(CSS), 'prefers-reduced-motion');
  const sure = n => parseFloat((new RegExp('animation:' + n + ' ([\\d.]+)s').exec(CSS) || [])[1]);
  assert.ok(sure('kcYolAk') >= 6 && sure('kcYolAk') <= 8 && sure('ssYolAk') >= 6 && sure('ssYolAk') <= 8, 'sure 6-8 sn');
});
dene('hafif modda sonsuz boya animasyonu istisnalari durur (wildPulse)', () => {
  assert.ok(/html\[data-hafif="1"\] \.tile\[data-v="wild"\]\{[^}]*animation:none/.test(CSS), 'wild karo nabzi hafifte durmuyor');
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

dene('tek bayrak: CSS yalniz html[data-hafif="1"] okur; eski data-kalite seviyeleri ve ayri ayar anahtarlari kalmadi', () => {
  assert.ok(/html\[data-hafif="1"\]/.test(CSS));
  assert.ok(!/data-kalite/.test(CSS), 'style.css data-kalite okuyor');
  const html = oku('index.html');
  assert.ok(!/data-kalite-sec|id="kaliteSec"|id="kaliteOneri"|id="motionSwitch"|id="sallamaSwitch"/.test(html), 'eski kalite / animasyon / sallama dugmeleri duruyor');
  JS.forEach(f => assert.ok(!/data-kalite|ait_sallama|AppFX\.sallama|settings\.reducedMotion/.test(f.metin.replace(/^\s*\/\/.*$/gm, '')) || f.ad === 'js/kalite.js',
    f.ad + ': eski kalite / sallama / animasyon ayari okunuyor'));
});

dene('js/kalite.js: sw CEKIRDEK listesinde, index.html head icinde ve style.css\'ten sonra yukleniyor; Ayarlar\'da tek "Efektleri azalt" anahtari', () => {
  const sw = oku('sw.js'), html = oku('index.html');
  const cek = /var CEKIRDEK = \[([\s\S]*?)\];/.exec(sw);
  assert.ok(cek && /'js\/kalite\.js'/.test(cek[1]), 'CEKIRDEK icinde degil');
  const bas = html.indexOf('<script src="js/kalite.js"></script>'), head = html.indexOf('</head>'), stil = html.indexOf('href="style.css"');
  assert.ok(bas > stil && bas < head, 'kalite.js head icinde style.css\'ten sonra degil');
  assert.strictEqual((html.match(/id="efektSwitch"/g) || []).length, 1, 'efektSwitch yok');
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

dene('canvas DPR hafif bayragina bagli (Suzul boyutla: Kalite.dprTavan, en cok 2)', () => {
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
  // Yilan cizimi js/yilanCiz.js'e tasindi: kafa (gozler dahil) SVG <g>; suzulmede her karede yalniz noktalar +
  // kafa / kuyruk transform ozniteligi yazilir (hucre div'leri gizli, left/top hic yazilmaz).
  const k = oku('js/kacis.js'), y = oku('js/yilanCiz.js');
  assert.ok(/yh\.guncelle\(pts\.map/.test(k), 'suzulme kareleri YilanCiz tutamacindan gecmeli');
  assert.ok(!/head\.style\.(left|top) = \(hp/.test(k) && !/style\.(left|top)/.test(y), 'kare basina left/top yaziliyor');
  // kafa ile birlikte yerlesen ogeler (kafa; yalin ayrintida ayrica goz path'leri) ayni translate+rotate'i alir: yerlesen[]
  assert.ok(/var tr = 'translate\(/.test(y) && /yerlesen\[e\]\.setAttribute\('transform', tr\)/.test(y) && /ku\.setAttribute\('transform', 'translate\(/.test(y), 'kafa / kuyruk transform ile yerlesmeli');
});

// ---------------------------------------------------------------
// js/kalite.js birim denemeleri: "Efektleri azalt" tek bayragi (html[data-hafif]) ve sessiz otomatik koruma
// (sahte pencere; saat ve rAF elle ilerler)
// ---------------------------------------------------------------
console.log('hafif bayragi ve otomatik koruma (js/kalite.js)');
const KALITE = oku('js/kalite.js');
// o: { depo, sistem (prefers-reduced-motion), arama, host, protokol, ua, webdriver, depoYok, rafYok, reklamAcik }
function kaliteKur(o) {
  o = o || {};
  const depo = Object.assign({}, o.depo || {}), attr = {}, olaylar = [], dinle = {}, wdinle = {}, mdinle = [];
  const saat = { t: 1000 }, raf = { f: null, istek: 0 }, reklam = { acik: !!o.reklamAcik };
  const depoNesne = {
    getItem: k => (k in depo ? depo[k] : null),
    setItem: (k, v) => { depo[k] = String(v); },
    removeItem: k => { delete depo[k]; }
  };
  const ekle = (h, t, f) => { (h[t] = h[t] || []).push(f); };
  const cikar = (h, t, f) => { const a = h[t] || []; const i = a.indexOf(f); if (i >= 0) a.splice(i, 1); };
  const w = {
    location: { protocol: o.protokol || 'http:', hostname: o.host || '127.0.0.1', search: o.arama || '' },
    navigator: { userAgent: o.ua || 'Mozilla/5.0 Chrome/1', webdriver: !!o.webdriver },
    devicePixelRatio: 3,
    matchMedia: () => ({ get matches() { return !!o.sistem; }, addEventListener: (t, f) => mdinle.push(f) }),
    addEventListener: (t, f) => ekle(wdinle, t, f), removeEventListener: (t, f) => cikar(wdinle, t, f),
    dispatchEvent: e => { olaylar.push(e); return true; },
    CustomEvent: function (ad, i) { this.type = ad; this.detail = i && i.detail; },
    requestAnimationFrame: o.rafYok ? undefined : (f => { raf.f = f; return ++raf.istek; }), cancelAnimationFrame: () => { raf.f = null; },
    performance: { now: () => saat.t },
    Reklam: { acikMi: () => reklam.acik },
    console: { error: () => {} }, JSON, Math, Number, String, Date
  };
  Object.defineProperty(w, 'localStorage', { get: () => { if (o.depoYok) throw new Error('SecurityError'); return depoNesne; } });
  w.window = w;
  w.document = { readyState: 'complete', hidden: false,
    documentElement: { setAttribute: (k, v) => { attr[k] = v; }, removeAttribute: k => { delete attr[k]; } },
    addEventListener: (t, f) => ekle(dinle, t, f), removeEventListener: (t, f) => cikar(dinle, t, f) };
  vm.runInNewContext(KALITE, w, { filename: 'kalite.js' });
  const ates = (t, e) => (dinle[t] || []).concat(wdinle[t] || []).slice().forEach(f => f(e || {}));
  let sonG = -1e9;
  const r = {
    K: w.Kalite, depo, attr, olaylar, w, dinle, wdinle, saat, raf, reklam, ates,
    hafif: () => attr['data-hafif'] === '1',
    // tek kare: `aralik` ms sonra rAF; rAF istegi yoksa false
    kare(aralik) { const f = raf.f; if (!f) return false; raf.f = null; saat.t += aralik; f(saat.t); return true; },
    // ms boyunca `aralik` ms'lik kareler; girdi her 1 sn (oyuncu oynuyor). aralik fonksiyon olabilir (gecen ms -> aralik).
    oyna(ms, aralik, girdiYok) {
      const bas = saat.t;
      while (saat.t - bas < ms) {
        if (!girdiYok && saat.t - sonG >= 1000) { sonG = saat.t; ates('pointerdown'); }
        if (!r.kare(typeof aralik === 'function' ? aralik(saat.t - bas) : aralik)) { saat.t = bas + ms; return false; }
      }
      return true;
    },
    sistemDegis(v) { o.sistem = v; mdinle.forEach(f => f()); }
  };
  return r;
}
const kayitOku = a => JSON.parse(a.depo.ait_efekt);

dene('varsayilan: kayit yok -> kapali, html[data-hafif] yok; kayit { v:1, elle:null, oto:false }; DPR 2, parcacik tam, efektler acik', () => {
  const a = kaliteKur();
  assert.strictEqual(a.K.hafif(), false); assert.strictEqual(a.hafif(), false); assert.strictEqual(a.K.seviye(), 'yuksek');
  assert.deepStrictEqual(kayitOku(a), { v: 1, elle: null, oto: false });
  assert.strictEqual(a.K.dprTavan(), 2); assert.strictEqual(a.K.dpr(), 2);
  assert.strictEqual(a.K.parcacikSayisi(28), 28);
  for (let i = 0; i < 28; i++) assert.strictEqual(a.K.parcacikTut(i, 28), true);
  ['titreme', 'konfeti', 'blur'].forEach(e => assert.strictEqual(a.K.efektAcikMi(e), true, e));
});

dene('prefers-reduced-motion: bayrak bastan acik (olcum dinleyicisi kurulmaz); sistem tercihi degisince izler; elle kapatma gecerli', () => {
  const a = kaliteKur({ sistem: true });
  assert.strictEqual(a.hafif(), true); assert.strictEqual(a.K._durum().dinliyor, false);
  a.sistemDegis(false); assert.strictEqual(a.hafif(), false);
  a.sistemDegis(true); assert.strictEqual(a.hafif(), true);
  a.K.ayarla(false); assert.strictEqual(a.hafif(), false);
  const b = kaliteKur({ sistem: true, depo: { ait_efekt: a.depo.ait_efekt } });
  assert.strictEqual(b.hafif(), false, 'elle kapatma yeniden yuklemede korunmadi');
});

dene('hafif etkileri: DPR 1, parcacik %30 (en az 1), titreme / blur kapali, konfeti acik; seviye() "dusuk"', () => {
  const K = kaliteKur({ depo: { ait_efekt: '{"v":1,"elle":true,"oto":false}' } }).K;
  assert.strictEqual(K.hafif(), true); assert.strictEqual(K.seviye(), 'dusuk');
  assert.strictEqual(K.dprTavan(), 1); assert.strictEqual(K.dpr(), 1);
  assert.strictEqual(K.parcacikSayisi(28), 8); assert.strictEqual(K.parcacikSayisi(1), 1); assert.strictEqual(K.parcacikSayisi(0), 0);
  let n = 0; for (let i = 0; i < 28; i++) if (K.parcacikTut(i, 28)) n++;
  assert.strictEqual(n, 8);
  assert.strictEqual(K.efektAcikMi('titreme'), false); assert.strictEqual(K.efektAcikMi('blur'), false); assert.strictEqual(K.efektAcikMi('konfeti'), true);
});

dene('ayarla: kalici AYRI anahtarda (ait_efekt); ilerleme / market kaydina dokunmaz; abonelere ve olaya bildirilir', () => {
  const a = kaliteKur({ depo: { ait_progress: '{"gold":5}', ait_market: '{"s":[]}' } });
  const bildirim = []; a.K.abone((s, onceki) => bildirim.push(onceki + '>' + s));
  assert.strictEqual(a.K.ayarla(true), true);
  assert.deepStrictEqual(kayitOku(a), { v: 1, elle: true, oto: false });
  assert.strictEqual(a.depo.ait_progress, '{"gold":5}'); assert.strictEqual(a.depo.ait_market, '{"s":[]}');
  assert.deepStrictEqual(bildirim, ['yuksek>dusuk']);
  assert.strictEqual(a.olaylar.length, 1); assert.strictEqual(a.olaylar[0].type, 'kalitedegisti'); assert.strictEqual(a.olaylar[0].detail.hafif, true);
  assert.strictEqual(a.hafif(), true);
  a.K.ayarla(false);
  assert.deepStrictEqual(kayitOku(a), { v: 1, elle: false, oto: false }); assert.strictEqual(a.hafif(), false);
  assert.deepStrictEqual(bildirim, ['yuksek>dusuk', 'dusuk>yuksek']);
});

dene('eski kayit gecisi (bir kez; eski anahtarlar silinmez): elle Dusuk / Orta ve "Animasyonlari azalt" -> elle acik; eski otomatik dusuk / orta -> oto', () => {
  const D = [
    [{ ait_kalite: '{"v":1,"secim":"dusuk","oto":null}' }, { elle: true, oto: false }],
    [{ ait_kalite: '{"v":1,"secim":"orta","oto":null}' }, { elle: true, oto: false }],
    [{ ait_kalite: '{"v":1,"secim":"oto","oto":"orta","m":12}' }, { elle: null, oto: true }],
    [{ ait_kalite: '{"v":1,"secim":"oto","oto":"dusuk"}' }, { elle: null, oto: true }],
    [{ ait_kalite: '{"v":1,"secim":"oto","oto":"yuksek"}' }, { elle: null, oto: false }],
    [{ ait_kalite: '{"v":1,"secim":"yuksek","oto":"dusuk"}' }, { elle: null, oto: false }],
    [{ ait_settings: '{"sfx":70,"reducedMotion":true,"rmElle":true}' }, { elle: true, oto: false }],
    [{ ait_settings: '{"sfx":70,"reducedMotion":true}' }, { elle: true, oto: false }],
    [{ ait_settings: '{"sfx":70,"reducedMotion":false,"rmElle":true}', ait_sallama: '0' }, { elle: null, oto: false }],
    [{ ait_kalite: '{bozuk', ait_settings: '42' }, { elle: null, oto: false }]
  ];
  D.forEach(([depo, bek]) => {
    const a = kaliteKur({ depo });
    assert.deepStrictEqual(kayitOku(a), Object.assign({ v: 1 }, bek), JSON.stringify(depo));
    assert.strictEqual(a.hafif(), bek.elle === true || bek.oto, JSON.stringify(depo));
    Object.keys(depo).forEach(k => assert.strictEqual(a.depo[k], depo[k], k + ' degisti'));
  });
  // yeni anahtar varken eski kayit okunmaz
  const y = kaliteKur({ depo: { ait_kalite: '{"secim":"dusuk"}', ait_efekt: '{"v":1,"elle":false,"oto":false}' } });
  assert.strictEqual(y.hafif(), false);
});

dene('bozuk / yabanci ait_efekt yok sayilir; depo hic yoksa da calisir (oturum boyu bellekte)', () => {
  ['{bozuk', 'null', '42', '[]', '{"v":2,"elle":true}', '{"v":1,"elle":"evet","oto":1}'].forEach(v => {
    const a = kaliteKur({ depo: { ait_efekt: v } });
    assert.strictEqual(a.hafif(), false, v);
  });
  const y = kaliteKur({ depoYok: true });
  assert.strictEqual(y.K.hafif(), false); assert.strictEqual(y.K.ayarla(true), true); assert.strictEqual(y.hafif(), true);
});

dene('?kalite=dusuk|yuksek zorlamasi yalniz yerel adreste; kaydedilmez; zorlamada olcum yok; yayin adresinde etkisiz', () => {
  const a = kaliteKur({ arama: '?kalite=dusuk' });
  assert.strictEqual(a.hafif(), true); assert.deepStrictEqual(kayitOku(a), { v: 1, elle: null, oto: false });
  const b = kaliteKur({ arama: '?kalite=yuksek', sistem: true });
  assert.strictEqual(b.hafif(), false); assert.strictEqual(b.K._durum().dinliyor, false);
  const c = kaliteKur({ arama: '?kalite=dusuk', host: 'alehte.github.io', protokol: 'https:' });
  assert.strictEqual(c.hafif(), false);
  b.K.ayarla(true); assert.strictEqual(b.hafif(), true, 'elle secim zorlamayi kaldirmadi');
});

dene('otomatik koruma: surekli 40 ms kareler ~5,5 sn -> bayrak acilir, kaydedilir (oto), olcum durur; oturumda geri kapanmaz', () => {
  const a = kaliteKur();
  assert.strictEqual(a.K._durum().dinliyor, true);
  a.oyna(5000, 40);
  assert.strictEqual(a.hafif(), false, '5 sn yetmemeli (isinma + 5 dilim)');
  a.oyna(1200, 40);
  assert.strictEqual(a.hafif(), true, 'acilmadi');
  assert.deepStrictEqual(kayitOku(a), { v: 1, elle: null, oto: true });
  assert.strictEqual(a.raf.f, null, 'olcum durmadi'); assert.strictEqual(a.K._durum().dinliyor, false);
  a.oyna(20000, 16); assert.strictEqual(a.hafif(), true, 'akici karelerle geri kapandi');
  const b = kaliteKur({ depo: { ait_efekt: a.depo.ait_efekt } });
  assert.strictEqual(b.hafif(), true, 'yeniden yuklemede korunmadi');
});

dene('otomatik koruma: 60 sn akici (16 ms) ya da 30 Hz sinirinin altinda (22 ms) acmaz; 2 sn yavas / 2 sn akici salinim acmaz', () => {
  const a = kaliteKur(); a.oyna(60000, 16); assert.strictEqual(a.hafif(), false);
  const b = kaliteKur(); b.oyna(60000, 22); assert.strictEqual(b.hafif(), false);
  const c = kaliteKur(); c.oyna(60000, g => (Math.floor(g / 2000) % 2 ? 16 : 40)); assert.strictEqual(c.hafif(), false);
  // dilimin %75'inden azi yavas (her 3 karede 2 yavas) acmaz
  const d = kaliteKur(); let i = 0; d.oyna(30000, () => (i++ % 3 ? 40 : 16)); assert.strictEqual(d.hafif(), false);
});

dene('otomatik koruma: kopukluk (> 250 ms), sayfa gizli, reklam acik ve ekran / panel gecisi seriyi sifirlar', () => {
  // her 2,5 sn'de bir 300 ms kopukluk: 3 ardisik yavas dilime ulasilmaz
  const a = kaliteKur(); a.oyna(30000, g => (g % 2500 < 40 ? 300 : 40)); assert.strictEqual(a.hafif(), false, 'kopukluk');
  // reklam acikken yavas kareler sayilmaz; kapaninca yeniden sayilir
  const b = kaliteKur({ reklamAcik: true }); b.oyna(20000, 40); assert.strictEqual(b.hafif(), false, 'reklam');
  b.reklam.acik = false; b.oyna(6000, 40); assert.strictEqual(b.hafif(), true, 'reklam kapaninca acilmadi');
  // her 2 sn'de ekran gecisi (appekran) ya da panel (Kalite.bekle): 700 ms olculmez -> acmaz
  const c = kaliteKur(); let son = -1e9;
  c.oyna(30000, g => { if (g - son >= 2000) { son = g; c.ates('appekran'); } return 40; }); assert.strictEqual(c.hafif(), false, 'gecis');
  const d = kaliteKur(); son = -1e9;
  d.oyna(30000, g => { if (g - son >= 2000) { son = g; d.K.bekle(); } return 40; }); assert.strictEqual(d.hafif(), false, 'panel');
  // gizlenince olcum durur; gorunur olunca girdiyle yeniden, gecis payindan sonra sayar
  const e = kaliteKur(); e.oyna(2500, 40);
  e.w.document.hidden = true; e.ates('visibilitychange'); assert.strictEqual(e.raf.f, null, 'gizlenince durmadi');
  e.w.document.hidden = false; e.ates('visibilitychange'); e.ates('pointerdown'); e.oyna(5000, 40); assert.strictEqual(e.hafif(), false, 'gizlenme oncesi seri sayildi');
  e.oyna(2000, 40); assert.strictEqual(e.hafif(), true);
});

dene('kullanici kapatirsa (ayarla(false)) bu oturumda otomatik koruma yok; sonraki oturumda yeniden olcer ve acabilir', () => {
  const a = kaliteKur({ depo: { ait_efekt: '{"v":1,"elle":null,"oto":true}' } });
  assert.strictEqual(a.hafif(), true);
  a.K.ayarla(false);
  assert.strictEqual(a.hafif(), false); assert.strictEqual(a.K._durum().dinliyor, false); assert.strictEqual(a.K.olc(), false);
  a.ates('pointerdown'); assert.strictEqual(a.raf.f, null);
  a.oyna(20000, 60); assert.strictEqual(a.hafif(), false);
  const b = kaliteKur({ depo: { ait_efekt: a.depo.ait_efekt } });
  assert.strictEqual(b.hafif(), false); assert.strictEqual(b.K._durum().dinliyor, true);
  b.oyna(6500, 40);
  assert.strictEqual(b.hafif(), true); assert.deepStrictEqual(kayitOku(b), { v: 1, elle: null, oto: true });
});

dene('olcum yalniz oyuncu etkinken: girdi yoksa 4 sn sonra durur; Kalite.olc() / nabiz() acar ve canli tutar', () => {
  const a = kaliteKur();
  assert.strictEqual(a.raf.f, null, 'girdi olmadan olcum basladi');
  a.ates('pointerdown'); assert.ok(a.raf.f, 'girdi olcumu baslatmadi');
  a.oyna(6000, 16, true); assert.strictEqual(a.raf.f, null, '4 sn bosta durmadi');
  assert.strictEqual(a.K.olc(), true); assert.ok(a.raf.f);
  // Suzul dongusu: girdi yok ama her kare nabiz -> olcum surer ve yavaslikta acar
  const bas = a.saat.t;
  while (a.saat.t - bas < 7000) { a.K.nabiz(); if (!a.kare(40)) break; }
  assert.strictEqual(a.hafif(), true, 'nabizla olcum surmedi');
  const b = kaliteKur(); b.K.nabiz(); assert.ok(b.raf.f, 'nabiz olcumu baslatmadi');
});

dene('otomasyon altinda (webdriver / HeadlessChrome) olcum yok; ?kaliteOlc=1 yerelde acar, yayinda etkisiz; rAF yoksa olcum yok', () => {
  const a = kaliteKur({ webdriver: true }); assert.strictEqual(a.K._durum().dinliyor, false); assert.strictEqual(a.K.olc(), false);
  const b = kaliteKur({ ua: 'Mozilla/5.0 HeadlessChrome/1', arama: '?kaliteOlc=1' }); assert.strictEqual(b.K._durum().dinliyor, true);
  b.oyna(6500, 40); assert.strictEqual(b.hafif(), true);
  const c = kaliteKur({ webdriver: true, arama: '?kaliteOlc=1', host: 'alehte.github.io', protokol: 'https:' });
  assert.strictEqual(c.K._durum().dinliyor, false);
  const d = kaliteKur({ rafYok: true }); assert.strictEqual(d.K.olc(), false);
});

dene('olcum karesi bellek ayirmaz (kare govdesinde nesne / dizi / closure / new yok)', () => {
  const i = KALITE.indexOf('function kare('); assert.ok(i >= 0);
  let j = KALITE.indexOf('{', i), d = 1, k = j + 1;
  while (d && k < KALITE.length) { if (KALITE[k] === '{') d++; else if (KALITE[k] === '}') d--; k++; }
  const g = KALITE.slice(j + 1, k - 1).replace(/\/\/[^\n]*/g, '');
  assert.ok(!/\bnew\b|\[|function\s*\(|=>|\{\s*\w+\s*:/.test(g), 'kare govdesinde ayirma: ' + g);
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
