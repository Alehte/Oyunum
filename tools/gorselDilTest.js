// gorselDilTest.js — "gece" görsel dili temeli (css/jetonlar.css, docs/GORSEL-DIL.md). Chrome gerekmez.
// Çalıştırma:  node tools/gorselDilTest.js
// Denenenler: palet değerleri (site ile aynı); metin tonlarının kontrastı >= 7:1 (gece ve yüzey üstünde; --yazi-soluk hariç, yalnız büyük başlık);
//   oyun renkleri sabit; jetonlar TEK kaynakta; boşluk 4 px tabanlı, köşe 18; ızgara zemini statik (animasyonsuz) ve hafif kipte kapalı;
//   sw / index / wwwHazirla yeni dosyayı tanır; süzülen arka plan şekilleri (home-bg) kullanılmıyor.
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
const J = oku('css/jetonlar.css'), CSS = oku('style.css');

let gecti = 0, kaldi = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { kaldi++; console.log('  HATA ' + ad + '\n       ' + String(e && e.message || e).split('\n').join('\n       ')); }
}
// :root, .phone{...} bloğundaki jeton değeri
const kok = J.slice(J.indexOf(':root, .phone{'), J.indexOf('}', J.indexOf(':root, .phone{')));
function jeton(ad) {
  const m = new RegExp('--' + ad.replace(/[-]/g, '\\-') + ':([^;]+);').exec(kok);
  assert.ok(m, '--' + ad + ' yok');
  return m[1].trim();
}
function lum(hex) {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
  return .2126 * c[0] + .7152 * c[1] + .0722 * c[2];
}
const oran = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

console.log('gorselDil: gece paleti, jetonlar, zemin');
dene('palet: site ile ayni degerler (gece, yuzey, isik, izgara, oyun renkleri)', () => {
  const beklenen = { gece: '#060A14', yuzey: '#0D1526', 'yazi-1': '#ECEFF6', 'yazi-3': '#98A4BC', 'yazi-soluk': '#5A6682', isik: '#FFD36B', izgara: '#5EE08F',
    'oyun-2048': '#C4A5FF', 'oyun-kacis': '#5EE08F', 'oyun-tempo': '#FFA45C', 'oyun-sirala': '#8FB8FF', 'oyun-ates': '#FFD36B' };
  Object.keys(beklenen).forEach(k => assert.strictEqual(jeton(k).toUpperCase(), beklenen[k], k));
});
dene('kontrast: --yazi-1/2/3 gece ve yuzey ustunde >= 7:1; --yazi-soluk yalniz buyuk baslik (3:1 alti degil)', () => {
  ['yazi-1', 'yazi-2', 'yazi-3', 'isik'].forEach(k => ['gece', 'yuzey'].forEach(z => {
    const o = oran(jeton(k), jeton(z));
    assert.ok(o >= 7, '--' + k + ' / --' + z + ' = ' + o.toFixed(2));
  }));
  assert.ok(oran(jeton('yazi-soluk'), jeton('gece')) >= 3, '--yazi-soluk buyuk baslik icin >= 3:1');
  assert.ok(oran(jeton('isik-yazi'), jeton('isik')) >= 7, 'isik ustundeki yazi');
});
dene('oyun renkleri her biri gece ustunde okunur (>= 7:1)', () => {
  ['oyun-2048', 'oyun-kacis', 'oyun-tempo', 'oyun-sirala', 'oyun-ates'].forEach(k => assert.ok(oran(jeton(k), jeton('gece')) >= 7, k));
});
dene('bosluk 4 px tabanli, kose 18 px, govde yazisi >= 14 px, Fredoka', () => {
  const s = [1, 2, 3, 4, 5, 6, 7, 8].map(n => parseInt(jeton('s-' + n), 10));
  assert.deepStrictEqual(s, [4, 8, 12, 16, 24, 32, 48, 64]);
  s.forEach(v => assert.strictEqual(v % 4, 0));
  assert.strictEqual(jeton('r-lg'), '18px'); assert.strictEqual(jeton('radius'), 'var(--r-lg)');
  assert.ok(parseInt(jeton('fs-govde'), 10) >= 14);
  assert.ok(/^'Fredoka'/.test(jeton('font')));
  assert.ok(/clamp\(/.test(jeton('fs-ekran')) && /clamp\(/.test(jeton('fs-hero')), 'buyuk basliklar clamp');
});
dene('jetonlar TEK kaynakta: style.css jeton tanimlamaz (yalniz kullanir)', () => {
  ['gece', 'yuzey', 'yazi-1', 'vurgu', 'r-lg', 's-1', 'fs-govde', 'golge-1', 'cam-zemin-duz', 'zemin-izgara', 'oyun-2048'].forEach(k =>
    assert.ok(!new RegExp('(^|[;{\\s])--' + k + ':').test(CSS.replace(/(:is\([^)]*\)|#screen-[a-z-]+)\{[^}]*\}/g, '')), 'style.css icinde tanimli: --' + k));
});
dene('zemin: .phone izgara + gece; izgara statik (animasyon / filtre yok), hafif kipte kapali', () => {
  assert.ok(/\.phone\{[^}]*background:var\(--zemin-izgara\), var\(--gece\)/.test(CSS.replace(/\n/g, ' ')), '.phone zemini');
  const izg = /--zemin-izgara:([\s\S]*?);\r?\n/.exec(J)[1];   // \r?: Windows (CRLF) kopyasinda da
  assert.ok(/linear-gradient\(to right/.test(izg) && /linear-gradient\(to bottom/.test(izg) && /var\(--izgara-boy\)/.test(izg));
  assert.ok(!/animation|filter|blur/.test(izg), 'izgara animasyonsuz');
  assert.ok(/html\[data-hafif="1"\] \.phone\{background-image:none;\}/.test(CSS), 'hafif kip izgarayi kapatmali');
});
dene('suzulen arka plan sekilleri (home-bg) hicbir yerde kullanilmiyor', () => {
  assert.ok(!/home-bg/.test(oku('index.html')) && !/url\(img\/home-bg/.test(CSS) && !/home-bg/.test(oku('sw.js')));
});
dene('yeni dosya: index baglantisi jetonlar.css, style.css oncesinde; sw CEKIRDEK; wwwHazirla css/ klasoru', () => {
  const idx = oku('index.html');
  assert.ok(idx.indexOf('css/jetonlar.css') > 0 && idx.indexOf('css/jetonlar.css') < idx.indexOf('href="style.css"'));
  assert.ok(oku('sw.js').indexOf("'css/jetonlar.css'") >= 0);
  assert.ok(/dizinler: \[[^\]]*'css'/.test(oku('tools/wwwHazirla.js')));
});
dene('market ust sekmesi kayan listenin ustunde: blur yok', () => {
  const m = /\.mk-ustsekme\{[^}]*\}/.exec(CSS)[0];
  assert.ok(!/backdrop-filter/.test(m), "mk-ustsekme backdrop-filter");
});

// ---- Aşama B: Ayarlar + Market + Envanter ----
// bloklar baslik metnine degil acik isaret yorumlarina baglidir: /* @@BLOK:B */ ... C1, C2, C3, SON
const blok = (a, b) => CSS.slice(CSS.indexOf('/* @@BLOK:' + a + ' */'), CSS.indexOf('/* @@BLOK:' + b + ' */'));
// yalniz gercek kullanim: backdrop-filter (none disinda) veya filter icinde blur()
const BLUR = /backdrop-filter:\s*(?!none)|(^|[;{\s])filter:[^;}]*blur\(/;
const B = blok('B', 'C1');
dene('B: nadirlik metin tonlari yuzey ustunde >= 7:1; kenar renkleri jetonlardan', () => {
  ['siradan', 'nadir', 'ender', 'efsanevi'].forEach(n => {
    const o = oran(jeton('nadirlik-yazi-' + n), jeton('yuzey'));
    assert.ok(o >= 7, n + ' ' + o.toFixed(2));
    assert.ok(jeton('nadirlik-' + n));
  });
  assert.ok(oran(jeton('tehlike'), jeton('yuzey')) >= 7, 'tehlike metni');
  assert.ok(oran('#FFD166', jeton('yuzey')) >= 7, 'market vurgusu (altin)');
});
dene('B: blok jeton kullanir; blur / backdrop-filter / parilti golgesi / sonsuz animasyon yok', () => {
  assert.ok(B.length > 3000, 'B blogu bulunamadi');
  assert.ok(!BLUR.test(B), 'blur');
  assert.ok(!/infinite/.test(B), 'sonsuz animasyon');
  assert.ok(!/box-shadow:\s*0 0 \d/.test(B), 'renkli parilti golgesi');
  assert.ok(!/@keyframes/.test(B), 'B blogu yeni keyframes tanimlamaz (yalniz opacity gecisi)');
  assert.ok(!/(^|[^-\w])font-size:\s*(\d|1[0-3])(\.\d+)?px/.test(B), '14 px alti yazi boyutu');
  assert.ok(/transition:opacity var\(--gecis\)/.test(B), 'uyanma = opacity gecisi');
});
dene('B: dokunma >= 44 px: geri, sekmeler, kapat, anahtar, i, kaydirici, kart dugmeleri', () => {
  ['#screen-market .back-btn{width:var(--dokunma); height:var(--dokunma)', '.mk-ustsekme button{min-height:var(--dokunma)', '.sheet-close{width:var(--dokunma); height:var(--dokunma)',
    ".switch::before{content:''; position:absolute; inset:-9px -4px", '.bilgi-btn{position:relative; isolation:isolate; width:var(--dokunma); height:var(--dokunma)',
    'input[type="range"]{height:var(--dokunma)', ".mk-btn::after{content:''; position:absolute; inset:-2px 0"].forEach(p => assert.ok(B.indexOf(p) >= 0, 'yok: ' + p));
  assert.strictEqual(parseInt(jeton('dokunma'), 10), 44);
});
dene('B: gorunur odak halkasi ve hafif / azaltilmis hareket kapatmasi', () => {
  assert.ok(/outline:var\(--odak-halka\)/.test(B));
  assert.ok(/html\[data-hafif="1"\] :is\(\.set-item, \.mk-kart, \.mk-sandik\)::before[^{]*\{transition:none;\}/.test(B));
  assert.ok(/prefers-reduced-motion: reduce/.test(B) && /\.phone\.reduced-motion :is\(\.set-item/.test(B));
});
dene('B: iki satirlik ekran basliklari (--fs-ekran) Ayarlar ve Market, eski .mk-title yok', () => {
  const idx = oku('index.html');
  assert.ok(/<h3 class="ekran-baslik"><span>Ayarlar<\/span><span class="soluk">/.test(idx));
  assert.ok(/<h2 class="ekran-baslik mk-baslik"><span>Market<\/span><span class="soluk">/.test(idx));
  assert.ok(/\.ekran-baslik\{[^}]*font-size:var\(--fs-ekran\)/.test(B) && !/mk-title/.test(CSS) && !/mk-title/.test(idx));
});

const C = blok('C1', 'SON');
dene('C: oyun kabugu / secim / sonuc bloklari jeton kullanir; blur, parilti golgesi, sonsuz animasyon yok', () => {
  assert.ok(C.length > 6000, 'C blogu bulunamadi');
  assert.ok(!BLUR.test(CSS), 'style.css blur / backdrop-filter');
  assert.ok(!/infinite/.test(C), 'sonsuz animasyon');
  assert.ok(!/box-shadow:\s*0 0 \d/.test(C), 'renkli parilti golgesi');
  (C.match(/@keyframes [A-Za-z]+\{[^@]*?\}\s*\}|@keyframes [A-Za-z]+\{[^}]*\}[^}]*\}/g) || []).forEach(k =>
    assert.ok(!/box-shadow|filter/.test(k), 'keyframes box-shadow/filter: ' + k.slice(0, 30)));
});
dene('C: oyun renkleri tek isik: 5 ekran grubu --vurgu atar, kontrast >= 7:1 (yuzeyde)', () => {
  ['2048', 'kacis', 'tempo', 'sirala', 'ates'].forEach(k => {
    assert.ok(new RegExp('--vurgu:var\\(--oyun-' + k).test(C), 'vurgu ' + k);
    assert.ok(oran(jeton('oyun-' + k), jeton('yuzey')) >= 7 || oran(jeton('oyun-' + k), jeton('gece')) >= 7, 'kontrast ' + k);
  });
  assert.ok(oran(jeton('altin'), jeton('yuzey')) >= 7, 'altin');
});
dene('C: geri dugmesi ortak 44 px, oyun ici dugmeler >= 44 px + gorunur odak halkasi', () => {
  assert.ok(/\.back-btn\{[^}]*width:var\(--dokunma\)[^}]*height:var\(--dokunma\)/.test(C));
  assert.ok(/min-height:var\(--dokunma\)/.test(C) && /outline:var\(--odak-halka\)/.test(C));
});
dene('C: 8 secim ekraninda (gunun gorevi dahil) iki satirlik ekran basligi; eski bd/kc/ss baslik siniflari yok', () => {
  const idx = oku('index.html');
  assert.strictEqual((idx.match(/class="ekran-baslik ekran-baslik-sec"/g) || []).length, 8);
  assert.ok(!/class="(bd-title|kc-map-title|ss-map-title)"/.test(idx));
});
dene('C: pencereler --perde orteu + --yuzey kart, sonuc basliklari --fs-ekran, karanlik->isik yalniz opacity, hafif/reduced-motion kapatir', () => {
  assert.ok(/background:var\(--perde\)/.test(C) && /\.ra-card[^{]*\{background:var\(--yuzey\)/.test(C));
  assert.ok(/\.kc-big-text[^{]*\{[^}]*font-size:var\(--fs-ekran\)/.test(C));
  assert.ok(/@keyframes geceIsik\{from\{opacity:0;\} to\{opacity:1;\}\}/.test(C));
  assert.ok(/html\[data-hafif="1"\] :is\([^)]*\)\.show::before\{display:none;\}/.test(C) && /\.phone\.reduced-motion :is\([^)]*\)\.show::before/.test(C));
});
dene('C: pasif dugme/kart opacity yerine renk jetonu', () => {
  assert.ok(/--yazi-pasif/.test(C) && /--yuzey-pasif/.test(C));
  assert.ok(/\.kc-mode-card, \.ss-mode-card\)\.locked\{filter:none; opacity:1;/.test(C));
});

dene('C: ikincil pencere dugmeleri --yuzey + cizgi (yalniz ilk/ana eylem --vurgu); bos yildiz >= 3:1; orter isolation', () => {
  assert.ok(/button:not\(\.birincil\)[^{]*\{\s*background:var\(--yuzey\) !important/.test(C), 'ikincil');
  assert.ok(/button\.birincil[^{]*\{\s*background:var\(--vurgu\)/.test(C) && !/first-of-type/.test(C), 'birincil: acik .birincil sinifi');
  ['overlayBtn', 'tpAgain', 'abDevam', 'abTekrar', 'kcRetryBtn', 'raYes'].forEach(id => assert.ok(new RegExp('class="[^"]*birincil[^"]*" id="' + id + '"').test(oku('index.html')), 'birincil sinif: ' + id));
  assert.ok(/\.ss-sonuc-yildiz, \.sso-sonuc-yildiz\{color:var\(--yazi-soluk\)/.test(C));
  assert.ok(oran(jeton('yazi-soluk'), jeton('yuzey')) >= 3, 'bos yildiz kontrasti');
  assert.ok(/:is\(\.overlay, \.kc-overlay, \.tp-over, \.ab-ortu, \.ss-sonuc, \.sso-sonuc, \.resume-ask\)\{isolation:isolate;\}/.test(C));
});

const F = CSS.slice(CSS.indexOf('/* @@BLOK:F */'));
dene('F: ipucu dugmeleri kutusuz (zemin yok, >= 44 px, odak halkasi), pasif halde de kutu yok', () => {
  assert.ok(/\.phone :is\(\.ss-joker, \.hint-btn, \.kc-bastan-btn, \.ss-alt-btn, \.sso-alt-btn\)[^{]*\{[^}]*background:none; border-color:transparent; box-shadow:none;\}/.test(F));
  assert.ok(/\.phone button:is\(\.ss-joker[^{]*:is\(:disabled, \[disabled\], \.pasif\)[^{]*\{[^}]*background:none/.test(F), 'pasif de kutusuz');
  assert.ok(/min-width:var\(--dokunma\); min-height:var\(--dokunma\)/.test(F) && /\.ss-joker:focus-visible\{outline:var\(--odak-halka\)/.test(F));
  assert.ok(/\.phone \.ss-joker-sayi\{background:none/.test(F));
});
dene('F: bolum haritalari: gecilen yol oyun renginde soluk isik, siradaki dugum radial-gradient + opacity, yol akisi 6-8 sn', () => {
  assert.ok(/\.kc-path-gecilen\{[^}]*rgb\(var\(--vurgu-rgb\)/.test(F) && /\.ss-yol-gecilen\{[^}]*rgb\(var\(--vurgu-rgb\)/.test(F));
  assert.ok(/\.kc-node-siradaki::before, \.ss-node-siradaki::before\{[^}]*radial-gradient/.test(F));
  assert.ok(/@keyframes yolNabiz\{0%, 100%\{opacity:\.65;\} 50%\{opacity:1;\}\}/.test(F), 'nabiz yalniz opacity');
  const sure = n => parseFloat((new RegExp('animation:' + n + ' ([\\d.]+)s').exec(F) || [])[1]);
  assert.ok(sure('kcYolAk') >= 6 && sure('kcYolAk') <= 8 && sure('ssYolAk') >= 6 && sure('ssYolAk') <= 8);
});
dene('F: dekor sabit (radial-gradient, hareket yok) ve hafif / reduced-motion kapatir; Sirala raf isigi; oyun isigi belirgin', () => {
  assert.ok(/#screen-susirala-harita::before\{[^}]*radial-gradient/.test(F) && /#screen-kacis-levels::before\{[^}]*radial-gradient/.test(F));
  assert.ok(!/#screen-(susirala-harita|kacis-levels)::before\{[^}]*animation/.test(F));
  assert.ok(/html\[data-hafif="1"\] #screen-susirala-harita::before, html\[data-hafif="1"\] #screen-kacis-levels::before\{display:none;\}/.test(F));
  assert.ok(/\.phone\.reduced-motion #screen-susirala-harita::before/.test(F) && /prefers-reduced-motion: reduce\)\{[^}]*animation:none/.test(F));
  assert.ok(/#screen-susirala-oyun \.ss-tahta::after[^{]*\{[^}]*radial-gradient/.test(F), 'raf isigi');
  assert.ok(/--oyun-isik:radial-gradient\([^;]*\/ \.26\)/.test(oku('css/jetonlar.css')), 'oyun isigi biraz daha belirgin');
});
dene('F: harita JS yalniz gorunum (gecilen yol, siradaki sinifi, ates bocegi, hata yutulur)', () => {
  const kc = oku('js/kacis.js'), ss = oku('js/suSiralaOyun.js'), md = oku('js/atesBocegiIsik.js');
  assert.ok(/kc-path-gecilen/.test(kc) && /kc-node-siradaki/.test(kc) && /haritaIsik/.test(kc) && /yalniz gorunum/.test(kc));
  assert.ok(/ss-yol-gecilen/.test(ss) && /ss-node-siradaki/.test(ss) && /haritaIsik/.test(ss));
  assert.ok(/haritaIsik: function/.test(md) && /yolBoyu: function/.test(md));
});

console.log(gecti + '/' + (gecti + kaldi) + ' deneme gecti');
if (kaldi) process.exitCode = 1;
