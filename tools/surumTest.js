// surumTest.js — "Yeni sürüm var" uyarısı (js/surumUyari.js) mantık testleri. Chrome gerekmez.
// Çalıştırma:  node tools/surumTest.js
// Denenenler: uzak > / = / < yüklü; çevrimdışı; bozuk JSON; zaman aşımı; ağ hatası; "Sonra" 24 saat kuralı;
//   web'de (yerel değil) çalışmaz; yüklü sürüm bilinmiyorsa susar; fetch cache:'no-store'; statik bağlantılar (sw, index, Play bağlantısı).
'use strict';
const fs = require('fs'), path = require('path'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
const S = require('../js/surumUyari.js');

let gecti = 0, kaldi = 0;
const isler = [];
function dene(ad, fn) { isler.push({ ad, fn }); }

function depoYap(ilk) {
  const m = Object.assign({}, ilk || {});
  return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, m };
}
// Sahte ortam. fetchDavranis: (url, ayar) => Promise<Response benzeri>
function ortam(o) {
  o = o || {};
  const cagrilar = [];
  const e = {
    yerel: o.yerel !== false, kurulu: 'kurulu' in o ? o.kurulu : 4, cevrimici: o.cevrimici !== false,
    depo: o.depo || depoYap(), simdi: () => ('simdi' in o ? o.simdi : 1000000000000),
    fetch: (u, a) => { cagrilar.push({ u, a }); return o.fetch ? o.fetch(u, a) : Promise.reject(new Error('fetch yok')); },
    setTimeout: o.setTimeout || setTimeout, clearTimeout: o.clearTimeout || clearTimeout, AbortController: o.AbortController || undefined
  };
  e.cagrilar = cagrilar;
  return e;
}
const cevap = (metin, ok) => () => Promise.resolve({ ok: ok !== false, text: () => Promise.resolve(metin) });
const kodlu = n => cevap(JSON.stringify({ versionCode: n, versionName: 'x' }));

dene('uzak > yüklü: kart gösterilir', () =>
  S.kontrolEt(ortam({ kurulu: 4, fetch: kodlu(5) })).then(r => { assert.strictEqual(r.goster, true); assert.strictEqual(r.uzak, 5); }));
dene('uzak = yüklü: gösterilmez', () =>
  S.kontrolEt(ortam({ kurulu: 4, fetch: kodlu(4) })).then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'guncel'); }));
dene('uzak < yüklü: gösterilmez', () =>
  S.kontrolEt(ortam({ kurulu: 5, fetch: kodlu(4) })).then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'guncel'); }));
dene('çevrimdışı: fetch hiç çağrılmaz, sessizce geçer', () => {
  const e = ortam({ cevrimici: false, fetch: kodlu(9) });
  return S.kontrolEt(e).then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'cevrimdisi'); assert.strictEqual(e.cagrilar.length, 0); });
});
dene('ağ hatası (fetch reddeder): sessizce geçer', () =>
  S.kontrolEt(ortam({ fetch: () => Promise.reject(new TypeError('Failed to fetch')) })).then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'uzak-yok'); }));
dene('fetch eşzamanlı hata fırlatır: sessizce geçer', () =>
  S.kontrolEt(ortam({ fetch: () => { throw new Error('boom'); } })).then(r => assert.strictEqual(r.goster, false)));
dene('HTTP hata kodu (ok=false): geçer', () =>
  S.kontrolEt(ortam({ fetch: cevap('{"versionCode": 9}', false) })).then(r => assert.strictEqual(r.goster, false)));
['{bozuk', '', 'null', '[]', '{"versionCode": "abc"}', '{"versionCode": -1}', '{"versionCode": 4.5}', '{"versionName": "1"}', '{"versionCode": null}'].forEach(m =>
  dene('bozuk / geçersiz JSON (' + m + '): geçer', () =>
    S.kontrolEt(ortam({ fetch: cevap(m) })).then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'uzak-yok'); })));
dene('versionCode metin olarak gelirse ("5") sayı sayılır', () =>
  S.kontrolEt(ortam({ kurulu: 4, fetch: cevap('{"versionCode": "5"}') })).then(r => assert.strictEqual(r.goster, true)));
dene('zaman aşımı: yanıt gelmezse ~3 sn sonra geçer, istek iptal edilir (sahte saat)', () => {
  const bekleyen = [];
  let iptal = false;
  class AC { constructor() { this.signal = {}; } abort() { iptal = true; } }
  const e = ortam({
    fetch: () => new Promise(() => {}),
    setTimeout: (f, ms) => { bekleyen.push({ f, ms }); return bekleyen.length; }, clearTimeout: () => {}, AbortController: AC
  });
  const p = S.kontrolEt(e);
  assert.strictEqual(bekleyen.length, 1);
  assert.strictEqual(bekleyen[0].ms, 3000, 'zaman aşımı 3 sn olmalı');
  bekleyen[0].f();
  return p.then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'uzak-yok'); assert.ok(iptal, 'istek iptal edilmedi'); });
});
dene('zaman aşımı sonrası gelen geç yanıt sonucu değiştirmez', () => {
  let coz; const bekleyen = [];
  const e = ortam({ fetch: () => new Promise(r => { coz = r; }), setTimeout: (f) => { bekleyen.push(f); return 1; }, clearTimeout: () => {} });
  const p = S.kontrolEt(e);
  bekleyen[0]();
  coz({ ok: true, text: () => Promise.resolve('{"versionCode": 99}') });
  return p.then(r => assert.strictEqual(r.goster, false));
});
dene('gerçek saatle: hızlı yanıt zamanlayıcıyı temizler (asılı kalmaz)', () => {
  let temizlendi = 0;
  const e = ortam({ fetch: kodlu(5), clearTimeout: t => { temizlendi++; clearTimeout(t); } });
  return S.kontrolEt(e).then(r => { assert.strictEqual(r.goster, true); assert.ok(temizlendi >= 1); });
});
dene('fetch cache:no-store ve sabit adresle çağrılır', () => {
  const e = ortam({ fetch: kodlu(5) });
  return S.kontrolEt(e).then(() => {
    assert.strictEqual(e.cagrilar.length, 1);
    assert.strictEqual(e.cagrilar[0].u, 'https://alehte.github.io/Oyunum/surum.json');
    assert.strictEqual(e.cagrilar[0].a.cache, 'no-store');
  });
});
dene('yerel değil (web): hiçbir şey yapılmaz, fetch yok', () => {
  const e = ortam({ yerel: false, fetch: kodlu(9) });
  return S.kontrolEt(e).then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'yerel-degil'); assert.strictEqual(e.cagrilar.length, 0); });
});
dene('yüklü sürüm bilinmiyorsa (AppSurum yok) susar, fetch yok', () => {
  const e = ortam({ kurulu: null, fetch: kodlu(9) });
  return S.kontrolEt(e).then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'kurulu-bilinmiyor'); assert.strictEqual(e.cagrilar.length, 0); });
});

// "Sonra" 24 saat kuralı
const T0 = 1700000000000, SAAT = 3600 * 1000;
dene('"Sonra" yazılır, 24 saat dolmadan kart gösterilmez ve fetch yapılmaz', () => {
  const depo = depoYap();
  S.sonraYaz(depo, T0);
  assert.strictEqual(depo.m[S.SONRA_ANAHTAR], String(T0));
  const e = ortam({ depo, simdi: T0 + 23 * SAAT + 59 * 60000, fetch: kodlu(9) });
  return S.kontrolEt(e).then(r => { assert.strictEqual(r.goster, false); assert.strictEqual(r.neden, 'sonra'); assert.strictEqual(e.cagrilar.length, 0); });
});
dene('"Sonra"dan 24 saat sonra kart yeniden gösterilir', () =>
  S.kontrolEt(ortam({ depo: depoYap({ [S.SONRA_ANAHTAR]: String(T0) }), simdi: T0 + 24 * SAAT, fetch: kodlu(9) })).then(r => assert.strictEqual(r.goster, true)));
dene('"Sonra" kaydı gelecekte (saat geri alındı) ya da bozuksa yok sayılır', () => {
  const g = S.sonraAktif(depoYap({ [S.SONRA_ANAHTAR]: String(T0 + 5 * SAAT) }), T0);
  const b = S.sonraAktif(depoYap({ [S.SONRA_ANAHTAR]: 'abc' }), T0);
  assert.strictEqual(g, false); assert.strictEqual(b, false);
  assert.strictEqual(S.sonraAktif({ getItem() { throw new Error('depo kapali'); } }, T0), false);
});
dene('sonraAktif sınırları: 24 saatten 1 ms önce açık, tam 24 saatte kapalı', () => {
  const d = depoYap({ [S.SONRA_ANAHTAR]: String(T0) });
  assert.strictEqual(S.sonraAktif(d, T0 + 24 * SAAT - 1), true);
  assert.strictEqual(S.sonraAktif(d, T0 + 24 * SAAT), false);
});
dene('depo yazma hatası sessiz (sonraYaz fırlatmaz)', () => S.sonraYaz({ setItem() { throw new Error('dolu'); } }, T0));

// statik denetimler
dene('statik: sw önbellek listesinde; surum.json listelerde yok; index betiği reklam.js sonrasında; Play bağlantısı güvenli', () => {
  const sw = oku('sw.js'), idx = oku('index.html');
  assert.ok(sw.indexOf("'js/surumUyari.js'") >= 0, 'sw CEKIRDEK');
  assert.ok(!/'surum\.json'/.test(sw.replace(/\/\/.*$/gm, '')) || /pathname\.slice\(-11\) === '\/surum\.json'/.test(sw), 'surum.json listede olmamali');
  assert.ok(idx.indexOf('js/reklam.js') < idx.indexOf('js/surumUyari.js'), 'betik sirasi');
  assert.ok(/id="surumGuncelle" href="https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.alehte\.allintogether" target="_blank" rel="noopener"/.test(idx), 'Play baglantisi');
  assert.ok(/id="surumKart"[^>]* hidden/.test(idx), 'kart varsayilan gizli');
  assert.ok(S.PLAY_URL === 'https://play.google.com/store/apps/details?id=com.alehte.allintogether');
  const k = oku('js/surumUyari.js');
  assert.ok(!/window\.open|location\.(href|assign|replace)\s*=/.test(k), 'WebView icinde gezinme yok');
  const kaynakSurum = JSON.parse(oku('surum.json'));
  assert.ok(Number.isInteger(kaynakSurum.versionCode) && typeof kaynakSurum.versionName === 'string');
  assert.ok(/cp surum\.json _site\//.test(oku('.github/workflows/pages.yml')), 'Pages surum.json kopyalamali');
});
dene('statik: CSS yalniz opacity animasyonu, hafif / azaltilmis harekette kapali', () => {
  const css = oku('style.css');
  assert.ok(/.surum-kart{position:absolute;[^}]*bottom:100%/.test(css), 'kart kaplama olmali (yerlesimi kaydirmaz)');
  assert.ok(/.ana-eylem{position:relative;/.test(css));
  assert.ok(/:root, \.phone\{[^}]*--cam-zemin-duz:/.test(oku('css/jetonlar.css')),'--cam-zemin-duz :root icinde tanimli olmali');
  assert.ok(!/--cam-zemin-duz:/.test(css), 'jeton tek kaynak: style.css icinde yeniden tanimlanmamali');
  assert.ok(/@keyframes surumGir\{from\{opacity:0;\} to\{opacity:1;\}\}/.test(css));
  assert.ok(/html\[data-hafif="1"\] \.surum-kart[^{]*\{animation:none;\}/.test(css));
  assert.ok(/prefers-reduced-motion: reduce\)\{\.surum-kart\{animation:none;\}\}/.test(css));
});
dene('statik: ANDROID-DERLEME.md yayin sonrasi surum.json adimini icerir', () =>
  assert.ok(/YAYINLANDIKTAN sonra\*\* repo k.*surum\.json/.test(oku('docs/ANDROID-DERLEME.md'))));

console.log('surumUyari: yeni surum uyarisi mantigi');
isler.reduce((p, t) => p.then(() => Promise.resolve().then(t.fn).then(
  () => { gecti++; console.log('  ok  ' + t.ad); },
  e => { kaldi++; console.log('  HATA ' + t.ad + '\n       ' + String(e && e.message || e).split('\n').join('\n       ')); })), Promise.resolve())
  .then(() => { console.log(gecti + '/' + (gecti + kaldi) + ' deneme gecti'); if (kaldi) process.exitCode = 1; });
