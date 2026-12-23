// temaTamlikTest.js — bir temanın bir oyunda EKSİK kalmasını yakalar: katalogdaki her temanın beş oyundaki parçası tam mı,
// yılan karakteri / Süzül cümlesi / şişe silueti / desen maskesi gerçekten tanımlı mı, nadirlik kuralları tutuyor mu.
// Eksik parça oyunda sessizce varsayılana düşer (hata vermez); bu yüzden burada denetlenir. Adımlar: docs/TEMA-EKLEME.md
// Calistirma:  node tools/temaTamlikTest.js        (Chrome gerekmez)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const KOK = path.join(__dirname, '..'), oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
let gecti = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; }
}
const win = { AppProgress: { gold: 0, market: null }, AppSaveProgress() {}, AppReset: [], AppStore: { get: (k, d) => d, set() {} }, AppGold: { get: () => 0 } };
const ctx = { window: win, document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] }, console };
vm.createContext(ctx);
['js/marketKatalog.js', 'js/market.js', 'js/yilanCiz.js'].forEach(f => vm.runInContext(oku(f), ctx, { filename: f }));
const K = win.AppMarketKatalog, M = win.AppMarket, Y = win.YilanCiz, TEMALAR = K.TEMALAR.filter(t => !t.varsayilan);
const MARKET = oku('js/market.js'), SUZUL = oku('js/atesBocegiOyun.js'), CSS = oku('style.css');
const HEX = /^#[0-9A-Fa-f]{6}$/, RGBA = /^(#[0-9A-Fa-f]{6}|rgba?\([^)]+\))$/;
const parca = (kaynak, bas) => { const i = kaynak.indexOf(bas); assert(i >= 0, bas + ' bulunamadı'); return kaynak.slice(i, kaynak.indexOf('\n  };', i)); };
const adlar = s => Array.from(s.matchAll(/^\s{4}(\w+):/gm)).map(m => m[1]);
const SILUET = adlar(parca(MARKET, 'var SILUETLER = {')), KAPAK = adlar(parca(MARKET, 'var KAPAK_SEKILLER = {'));
const CUMLE = adlar(parca(SUZUL, 'var TEMA_CUMLE = {')), MOTIF = Array.from(CSS.matchAll(/\[data-motif="(\w+)"\]\{--motif-sekil:/g)).map(m => m[1]);
const KARO = ['2', '4', '8', '16', '32', '64', '128', '256', '512', '1024', '2048', 'wild', 'kilit', 'duvar'];

// t temasının eksikleri (boş dizi = tam). Oyun adı mesajda: hangi oyunda ne eksik hemen görülür.
function eksikler(t) {
  const h = [], ek = (oyun, s) => h.push(t.id + ' / ' + oyun + ': ' + s), zengin = t.nadirlik !== 'siradan';
  const motif = (oyun, m) => { if (m && (MOTIF.indexOf(m.tip) < 0 || !HEX.test(m.renk))) ek(oyun, 'desen "' + m.tip + '" style.css içinde yok ya da rengi geçersiz'); };
  if (!t.ton || !/^linear-gradient\(/.test(t.ton.css || '')) ek('ana ekran', 'ton.css');
  // Hedef 2048
  const k = t.karo;
  if (!k || !HEX.test(k.zemin || '') || !k.palet) ek('h2048', 'karo zemini / paleti');
  else { KARO.forEach(d => { const p = k.palet[d]; if (!p || !HEX.test(p[0]) || !HEX.test(p[1])) ek('h2048', d + ' karosu'); }); motif('h2048', k.motif); }
  // Kaçış
  const d = t.deri;
  if (!d || !d.govde || (d.govde.renkler || []).length < 4 || !d.govde.renkler.every(c => HEX.test(c)) || !HEX.test(d.govde.kontur || '')) ek('kacis', 'deri.govde (4 renk + kontur)');
  if (!d || !d.hedef || !HEX.test(d.hedef.vurgu || '') || !(d.hedef.renkler || []).length) ek('kacis', 'deri.hedef (yeşil vurgu)');
  else {
    const kaynak = oku('js/yilanCiz.js');
    if (!new RegExp('^    ' + t.id + ': function', 'm').test(kaynak)) ek('kacis', 'yilanCiz.js KARAKTER.' + t.id + ' yok (varsayılan yılana düşer)');
  }
  // Tempo Küp
  const b = t.blok;
  if (!b || (b.renkler || []).length !== 7 || new Set(b.renkler).size !== 7 || !b.renkler.every(c => HEX.test(c))) ek('tempo', '7 ayrı blok rengi');
  else { if (!RGBA.test(b.kenar || '') || !/^\d+%$/.test(b.koseYaricap || '')) ek('tempo', 'kenar / koseYaricap'); motif('tempo', b.motif); }
  // Sırala Dur
  const s = t.sise;
  if (!s || !RGBA.test(s.cam || '') || !RGBA.test(s.kenar || '') || !HEX.test(s.kapakRenk || '') || KAPAK.indexOf(s.kapak) < 0) ek('susirala', 'cam / kenar / kapak');
  else if (zengin ? SILUET.indexOf(s.siluet) < 0 : !!s.siluet) ek('susirala', zengin ? 'siluet "' + s.siluet + '" market.js SILUETLER içinde yok' : 'sıradan temada siluet olmaz');
  // Karanlıkta Süzül
  const i = t.isik;
  if (!i || i.yerlesik || !['isik', 'toz', 'vurgu', 'karanlik', 'uzak', 'halo'].every(a => HEX.test(i[a] || '')) || !i.iz || (i.bolgeler || []).length !== 4 ||
      !i.engel || !i.govde || !i.tehlike) ek('ates', 'isik alanları');
  if (CUMLE.indexOf(t.id) < 0) ek('ates', 'atesBocegiOyun.js TEMA_CUMLE yok (varsayılan cümle görünür)');
  return h;
}

console.log('Tema tamlığı (' + TEMALAR.length + ' tema x 5 oyun)');
dene('hiçbir tema market.js tarafından devre dışı bırakılmıyor', () => assert.strictEqual(M.temalar().length, K.TEMALAR.length));
dene('her tema beş oyunda tam', () => { const h = [].concat(...TEMALAR.map(eksikler)); assert.strictEqual(h.length, 0, h.join('\n       ')); });
dene('oyunların gerçek okuması: seçilen tema her oyunda kendi parçasını verir, varsayılana düşmez', () => {
  const PARCA = { h2048: 'karo', kacis: 'deri', tempo: 'blok', susirala: 'sise', ates: 'isik' };
  assert.deepStrictEqual(Array.from(M.OYUNLAR).sort(), Object.keys(PARCA).sort());
  win.AppProgress.market.s = vm.runInContext(JSON.stringify(TEMALAR.map(t => t.id)), ctx);
  TEMALAR.forEach(t => M.OYUNLAR.forEach(o => { M.sec(t.id, o); assert.strictEqual(M.seciliId(o), t.id, t.id + ' / ' + o); assert.strictEqual(M.aktif(o, PARCA[o]), t[PARCA[o]], t.id + ' / ' + o); }));
});
dene('yılan: her temanın gövdesi ve kahramanı varsayılan yılandan farklı çizilir', () => TEMALAR.forEach(t => [false, true].forEach(h => {
  const a = JSON.stringify(Y.stil(t.id, t.deri, '#888888', h, 0)), v = JSON.stringify(Y.stil(null, null, '#888888', h, 0));
  assert.notStrictEqual(a, v, t.id);
})));
dene('yılan: kurtarılacak yılanın GÖVDESİ her temada yeşil, diğer yılanlarınki ondan ayrı ("Yeşil yılanı kurtar")', () => {
  const hsl = h => { const [r, g, b] = [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255), u = Math.max(r, g, b), a = Math.min(r, g, b), d = u - a; if (!d) return [0, 0];
    return [((u === r ? (g - b) / d + 6 : u === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) * 60, d / (1 - Math.abs(u + a - 1))]; };
  TEMALAR.forEach(t => {
    const k = hsl(t.deri.hedef.renkler[0]); assert.ok(k[0] >= 85 && k[0] <= 160 && k[1] >= .25, t.id + ' kahraman gövdesi yeşil değil: ' + k);
    t.deri.govde.renkler.forEach(r => { const c = hsl(r); assert.ok(c[1] < .2 || Math.abs(c[0] - k[0]) > 20, t.id + ' gövde ' + r + ' kahramana yakın'); });
  });
});
dene('nadirlik: siluetler ve cümleler tekrar etmez; hareket yalnız efsanevide; ender üstü temada desen var', () => {
  const sl = TEMALAR.map(t => t.sise.siluet).filter(Boolean); assert.strictEqual(new Set(sl).size, sl.length, 'aynı siluet iki temada');
  assert.strictEqual(new Set(TEMALAR.map(t => t.ad)).size, TEMALAR.length, 'aynı ad');
  TEMALAR.forEach(t => {
    assert.strictEqual(!!t.karo.animasyon, t.nadirlik === 'efsanevi', t.id + ' hareket');
    if (t.nadirlik === 'ender' || t.nadirlik === 'efsanevi') assert(t.karo.motif && t.blok.motif, t.id + ' desen');
    if (t.nadirlik === 'siradan') assert(!t.karo.motif && !t.blok.motif, t.id + ' sıradan temada desen olmaz');
  });
});
dene('karo rakamı: her temada zemine en az 4,5:1', () => {
  const L = h => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
  const kotu = []; TEMALAR.forEach(t => KARO.filter(d => d !== 'duvar').forEach(d => {
    const a = L(t.karo.palet[d][0]), b = L(t.karo.palet[d][1]), o = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); if (o < 4.5) kotu.push(t.id + ' ' + d + ' ' + o.toFixed(2)); }));
  assert.strictEqual(kotu.length, 0, kotu.join('; '));
});
dene('kutular: olasılık toplamı 1, her kademede tema var, dağılım toplamı 1', () => K.SANDIKLAR.forEach(s => {
  const t = Object.keys(s.ihtimal).reduce((a, n) => a + s.ihtimal[n], 0); assert(Math.abs(t - 1) < 1e-9, s.id + ' ' + t);
  Object.keys(s.ihtimal).forEach(n => { if (s.ihtimal[n] > 0) assert(TEMALAR.some(x => x.nadirlik === n), s.id + ' ' + n + ' boş kademe'); });
}));
dene('negatif denetim: her oyundan bir parça silinince test bunu oyun adıyla bildirir', () => {
  const boz = (oyun, fn) => { const t = JSON.parse(JSON.stringify(TEMALAR.find(x => x.nadirlik === 'ender'))); fn(t); const h = eksikler(t); assert(h.some(x => x.indexOf('/ ' + oyun + ':') >= 0), oyun + ' eksiği yakalanmadı: ' + h.join(' | ')); };
  boz('h2048', t => { delete t.karo.palet['512']; }); boz('kacis', t => { t.id = 'yeniTema'; }); boz('tempo', t => { t.blok.renkler.pop(); });
  boz('susirala', t => { t.sise.siluet = 'olmayan'; }); boz('ates', t => { t.isik.bolgeler.pop(); }); boz('tempo', t => { t.blok.motif.tip = 'olmayan'; });
});
console.log(gecti + ' test gecti');
