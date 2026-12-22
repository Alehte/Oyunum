// atesBocegiOyunTest.js — js/atesBocegiOyun.js'i sahte DOM/canvas ile dener (gorsel dogrulamaz).
// Kapsam: tek odeme, gun degisimi, yarim kosu odemez, sifirla, offstage'de rAF durur,
// olum sonrasi isik sonme akisi ekran kapaninca iptal, bozuk/yeni surum kaydi, ilk kosuda rekor yok,
// isik sonme: karanlik cokmeden kart gelmez, yeniden baslat/geri ile cift kart ve cift odeme olmaz.
// Karanliktasuzul: geri tusu yollari dur() cagirir (core.js kaynak + davranis), yutulan toz cizilmez,
// bomba/sarmasik her fazda cizim ve olay hatasiz, bomba/unlem karanlik katmanin ustunde cizilir.
// 2. tur (tasarim 12.1): tavan sersem efekti (halka + yildiz, azaltilmis harekette sabit), zemin olumu animasyonu
// (giris kilidi, sicrama + dusus, dunya donuk, sonra normal sonuc karti; azaltilmis harekette sade).
// Calistirma:  node tools/atesBocegiOyunTest.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const AB = require(path.join(__dirname, '..', 'js', 'atesBocegi.js'));
const KAYNAK = fs.readFileSync(path.join(__dirname, '..', 'js', 'atesBocegiOyun.js'), 'utf8');
const BOCEK = fs.readFileSync(path.join(__dirname, '..', 'js', 'bocekCiz.js'), 'utf8');   // tek ates bocegi cizimi

function ortam(se) {
  const o = { tuvaller: [], oyuk: 0, rafF: null, zamanlayicilar: [], goldAdd: [], yazim: 0, durum: null, t: 0, basili: false, ses: 0, sesLog: [], titresim: [], log: null };
  const proxyCtx = () => new Proxy({}, {
    get(h, k) { if (k in h) return h[k]; return (...a) => { if (o.log) o.log.push([k, a]); return /Gradient/.test(k) ? { addColorStop() {} } : undefined; }; },
    set(h, k, v) { if (k === 'globalAlpha' && o.alfaAc && o.log) o.log.push(['alpha', [v]]); if ((k === 'fillStyle' || k === 'strokeStyle') && o.stilAc && o.log) o.log.push([k, [v]]); if (k === 'globalCompositeOperation' && v === 'destination-out') o.oyuk++; h[k] = v; return true; }
  });
  const els = {};
  const el = id => els[id] || (els[id] = (() => {
    const dinle = {}, cl = new Set();
    return { id, style: { setProperty() {} }, dinle, cl,
      classList: { add: c => cl.add(c), remove: c => cl.delete(c), contains: c => cl.has(c), toggle: (c, f) => (f ? cl.add(c) : cl.delete(c)) },
      addEventListener(t, f) { dinle[t] = f; }, setAttribute() {},
      getBoundingClientRect() { return { width: 360, height: 560, left: 0, top: 0 }; },
      getContext: proxyCtx, setPointerCapture() {},
      parentNode: { classList: { toggle() {}, remove() {} }, setAttribute() {} },
      click() { if (dinle.click) dinle.click(); }, textContent: '', innerHTML: '', width: 0, height: 0 };
  })());
  ['screen-ates', 'abAlan', 'abTuval', 'abPuan', 'abRekor', 'abCarpan', 'abIsik', 'abIpucu', 'abDuraklat', 'abSonuc', 'abSonBaslik', 'abBolge',
    'abSonAlt', 'abDurBtn', 'abDevam', 'abYeniden', 'abTekrar', 'abAna', 'atesBackBtn'].forEach(el);
  // 7.2: ikinci arguman (bolge secimi secenegi) aynen gecer; Bolge 1'de arayuz yalniz tohum verir (eskisiyle ayni)
  const AB2 = Object.assign({}, AB, { oyunOlustur(t, s) { o.durum = AB.oyunOlustur(t, s); o.secenek = s; return o.durum; } });
  const sb = {
    console, Math, Date, Float32Array, Array, Number, String, JSON, parseInt, isFinite, Object, Promise,
    document: { getElementById: el, createElement: () => { const c = el('c' + Math.random()); o.tuvaller.push(c); return c; }, querySelector: () => null, addEventListener() {}, hidden: false },
    AtesBocegi: AB2, devicePixelRatio: 2, addEventListener() {},
    navigator: { deviceMemory: se && se.bellek !== undefined ? se.bellek : 8 },   // varsayilan 8 GB; se.bellek: zayif telefon yolu (null = bilinmiyor)
    requestAnimationFrame: f => { o.rafF = f; return 1; }, cancelAnimationFrame() { o.rafF = null; },
    setTimeout: f => { o.zamanlayicilar.push(f); return o.zamanlayicilar.length; },
    matchMedia: () => ({ matches: !!o.azHareket }), CoinSVG: () => '<img>',
    AppProgress: { surum: 3, gold: 10, atesBocegi: null },
    AppFX: { tone(a, b, sure, tip) { o.ses++; o.sesLog.push(['tone', a, tip]); }, seq(n, tip) { o.ses++; o.sesLog.push(['seq', n[0][0], tip]); }, vibrate(p) { o.titresim.push(p); }, olay(ad) { o.ses++; o.sesLog.push(['olay', ad]); } }
  };
  sb.AppSaveProgress = p => { Object.assign(sb.AppProgress, p); o.yazim++; };
  sb.AppGold = { add(n) { sb.AppProgress.gold += n; o.goldAdd.push(n); o.yazim++; } };
  sb.window = sb;
  if (se && se.kalite) {             // sahte js/kalite.js: seviye, DPR tavani, abonelik; degis(s) aboneleri cagirir
    const KL = { s: se.kalite, fn: [] };
    sb.Kalite = { seviye: () => KL.s, dprTavan: () => ({ yuksek: 2, orta: 1.5, dusuk: 1 })[KL.s], olc() {},
      abone(f) { KL.fn.push(f); return () => {}; } };
    o.kaliteDegis = y => { const e = KL.s; KL.s = y; KL.fn.forEach(f => f(y, e)); };
  }
  if (se && se.depo) {               // 7.2: core.js AppStore gibi (JSON; bozuk metin -> varsayilan). o.depo: anahtar -> ham metin
    o.depo = se.depo; o.depoYazim = 0;
    sb.AppStore = { get(k, d) { if (!(k in o.depo)) return d; try { return JSON.parse(o.depo[k]); } catch (e) { return d; } },
                    set(k, v) { o.depo[k] = JSON.stringify(v); o.depoYazim++; }, del(k) { delete o.depo[k]; } };
  }
  if (se && se.market) sb.AppMarket = { seciliId: () => se.market, aktif: () => ({ yerlesik: true }), isikCoz: () => null };
  vm.runInNewContext(BOCEK + '\n;' + KAYNAK, sb);
  o.sb = sb; o.O = sb.AtesBocegiOyun; o.el = el;
  o.kare = n => { for (let i = 0; i < n && o.rafF; i++) { o.t += 1000 / 60; const f = o.rafF; o.rafF = null; f(o.t); } };
  o.bas = () => { o.el('abTuval').dinle.pointerdown({ preventDefault() {}, pointerId: 1 }); o.basili = true; };
  o.birak = () => { o.el('abTuval').dinle.pointerup({}); o.basili = false; };
  o.yeni = () => { o.O.start(); o.bas(); o.kare(2); };
  o.olum = (puan, toz) => {
    o.durum.puan = puan; o.durum.toz = toz; o.durum.isik = 0.0001; o.durum.dokunulmaz = 0;
    o.kare(10);
  };
  // Sonme artik zamanlayici degil kare tabanli: "zamanlayicilari calistir" = sonme suresini (0.85 sn) bitirecek kadar kare
  o.zamanlayicilariCalistir = () => { o.kare(80); };
  return o;
}

let gecti = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; }
}
const bugun = () => { const d = new Date(), a = d.getMonth() + 1, g = d.getDate(); return d.getFullYear() + '-' + (a < 10 ? '0' : '') + a + '-' + (g < 10 ? '0' : '') + g; };

console.log('atesBocegiOyun (sahte DOM)');

dene('API: start, dur, temaDegisti, sifirla', () => {
  const o = ortam();
  ['start', 'dur', 'temaDegisti', 'sifirla'].forEach(k => assert.strictEqual(typeof o.O[k], 'function', k));
});

dene('bekleme: ilk basisa kadar adim yok; 600 kare calisir', () => {
  const o = ortam(); o.O.start(); o.kare(5);
  assert.strictEqual(o.durum.t, 0);
  o.bas(); o.kare(600); assert.ok(o.durum.t > 0.5);
});

dene('kosu sonu: kayit + jeton TEK yazimda, tek kez odenir', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30);
  const ab = o.sb.AppProgress.atesBocegi;
  assert.deepStrictEqual({ r: ab.rekor, k: ab.kosu, g: ab.gunJeton, gun: ab.gun }, { r: 2600, k: 1, g: 17, gun: bugun() });
  assert.deepStrictEqual(o.goldAdd, [92]);          // 17 kosu + 25 + 50 esik
  assert.strictEqual(o.sb.AppProgress.gold, 102);
  assert.strictEqual(o.yazim, 1);
  o.kare(10); o.zamanlayicilariCalistir();
  assert.strictEqual(o.goldAdd.length, 1);
  assert.ok(o.el('abSonuc').cl.has('show'));
});

dene('ikinci kosu: rekor altinda yalniz kosu jetonu, gunJeton birikir', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30); o.zamanlayicilariCalistir();
  o.el('abTekrar').dinle.click(); assert.ok(!o.el('abSonuc').cl.has('show'));
  o.yeni(); o.olum(1500, 12);
  const ab = o.sb.AppProgress.atesBocegi;
  assert.deepStrictEqual(o.goldAdd, [92, 10]); assert.strictEqual(ab.gunJeton, 27); assert.strictEqual(ab.kosu, 2); assert.strictEqual(ab.rekor, 2600);
});

dene('gun degisimi: eski gunun gunJeton degeri sayilmaz', () => {
  const o = ortam(); o.sb.AppProgress.atesBocegi = { rekor: 5000, kosu: 3, gun: '2000-01-01', gunJeton: 500 };
  o.yeni(); o.olum(1500, 12);
  const ab = o.sb.AppProgress.atesBocegi;
  assert.deepStrictEqual(o.goldAdd, [10]); assert.strictEqual(ab.gunJeton, 10); assert.strictEqual(ab.gun, bugun());
});

dene('gunluk sinir: gunJeton 190 + ham 24 -> 13 jeton', () => {
  const o = ortam(); o.sb.AppProgress.atesBocegi = { rekor: 99999, kosu: 3, gun: bugun(), gunJeton: 190 };
  o.yeni(); o.olum(3600, 20);
  assert.deepStrictEqual(o.goldAdd, [13]); assert.strictEqual(o.sb.AppProgress.atesBocegi.gunJeton, 214);
});

dene('bozuk kayit (null, bozuk alt alanlar) onarilir', () => {
  let o = ortam(); o.sb.AppProgress.atesBocegi = null; o.yeni(); o.olum(10, 0);
  assert.strictEqual(o.sb.AppProgress.atesBocegi.kosu, 1);
  o = ortam(); o.sb.AppProgress.atesBocegi = { rekor: 'x', kosu: -3, gun: 5, gunJeton: NaN }; o.yeni(); o.olum(3000, 20);
  const ab = o.sb.AppProgress.atesBocegi;
  assert.deepStrictEqual({ r: ab.rekor, k: ab.kosu, gun: ab.gun }, { r: 3000, k: 1, gun: bugun() });
});

dene('yarim kosu odeme yapmaz (dur), rAF durur', () => {
  const o = ortam(); o.yeni(); o.kare(60); o.O.dur();
  assert.strictEqual(o.goldAdd.length, 0); assert.strictEqual(o.sb.AppProgress.atesBocegi.kosu, 0); assert.strictEqual(o.yazim, 0); assert.strictEqual(o.rafF, null);
});

dene('sifirla: kosu atilir, rAF durur, sonra odeme yok', () => {
  const o = ortam(); o.yeni(); o.kare(30); o.O.sifirla();
  assert.strictEqual(o.rafF, null); o.zamanlayicilariCalistir(); assert.strictEqual(o.goldAdd.length, 0);
});

dene('offstage: rAF durur, girdi bos', () => {
  const o = ortam(); o.yeni(); o.kare(30);
  o.el('screen-ates').cl.add('offstage');
  o.rafF && o.kare(1);
  assert.strictEqual(o.rafF, null);
  o.el('abTuval').dinle.pointerdown({ preventDefault() {}, pointerId: 3 });   // aktifMi false: yutulur
});

dene('olum sonrasi zamanlayici ekran kapaninca iptal: kart ve ses yok', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30);
  assert.strictEqual(o.goldAdd.length, 1);           // odeme olumde yapildi
  o.el('screen-ates').cl.add('offstage');
  const ses = o.ses; o.zamanlayicilariCalistir();
  assert.ok(!o.el('abSonuc').cl.has('show')); assert.strictEqual(o.ses, ses); assert.strictEqual(o.rafF, null);
});

dene('dur() sonrasi bekleyen zamanlayici kart basmaz', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30); o.O.dur();
  o.zamanlayicilariCalistir(); assert.ok(!o.el('abSonuc').cl.has('show'));
});

dene('isik sonme: olumden hemen sonra kart YOK; isik sonerken kart gelmez, bitince tek kart', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30);
  assert.ok(o.durum.bitti); assert.ok(!o.el('abSonuc').cl.has('show'), 'olumde kart hemen gelmemeli');
  const oyuk0 = o.oyuk; o.kare(10); assert.ok(o.oyuk > oyuk0, 'isik sonerken hala cizilir');
  assert.ok(!o.el('abSonuc').cl.has('show'));
  o.kare(80);
  assert.ok(o.el('abSonuc').cl.has('show')); assert.strictEqual(o.goldAdd.length, 1);
  const o2 = o.oyuk; o.O.temaDegisti(); assert.strictEqual(o.oyuk, o2, 'sonme bitince isik yarigapi 0: delik acilmaz (tam karanlik)');
});

dene('isik sonme: dunya donar (mesafe kart gelince sabit), ses calar', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30);
  const ses = o.ses; o.kare(80); assert.ok(o.el('abSonuc').cl.has('show'));
  const m = o.durum.mesafe; o.kare(30); assert.strictEqual(o.durum.mesafe, m); assert.ok(o.ses > ses);
});

dene('isik sonme: azaltilmis harekette kisa (30 kare icinde kart)', () => {
  const o = ortam(); o.azHareket = true; o.yeni(); o.olum(2600, 30);
  o.kare(30); assert.ok(o.el('abSonuc').cl.has('show'));
});

dene('yaris: sonme sirasinda geri (dur) -> kart/cift odeme yok, yeni kosu temiz', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30); o.kare(5);
  o.O.dur(); o.kare(80);
  assert.ok(!o.el('abSonuc').cl.has('show')); assert.strictEqual(o.goldAdd.length, 1);
  o.O.start(); o.bas(); o.kare(100);
  assert.ok(!o.el('abSonuc').cl.has('show')); assert.strictEqual(o.goldAdd.length, 1);
});

dene('yaris: sonme sirasinda yeniden baslat (start) -> eski kosunun karti gelmez, odeme tek', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30); o.kare(5);
  o.O.start(); o.bas(); o.kare(90);
  assert.ok(!o.el('abSonuc').cl.has('show')); assert.strictEqual(o.goldAdd.length, 1); assert.ok(!o.durum.bitti);
});

dene('yaris: sonme sirasinda girdi/duraklat/tekrar tiklari cift islem yapmaz', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30);
  o.bas(); o.birak(); o.el('abDurBtn').dinle.click(); o.el('abDevam').dinle.click(); o.kare(80);
  assert.strictEqual(o.goldAdd.length, 1); assert.ok(o.el('abSonuc').cl.has('show')); assert.ok(!o.el('abDuraklat').cl.has('show'));
  o.el('abTekrar').dinle.click(); o.el('abTekrar').dinle.click();
  assert.strictEqual(o.goldAdd.length, 1); assert.ok(!o.el('abSonuc').cl.has('show'));
});

dene('Dokun ve basla ipucu: kosu basinda gorunur (show), dokununca kalkar', () => {
  const o = ortam(); o.O.start(); assert.ok(o.el('abIpucu').cl.has('show'));
  o.kare(30); assert.ok(o.el('abIpucu').cl.has('show'), 'dokunana kadar kalir');
  o.bas(); assert.ok(!o.el('abIpucu').cl.has('show'));
});

dene('daha yeni kayit surumu (4): kayit/odeme yok, atesBocegi dokunulmaz', () => {
  const o = ortam(); o.sb.AppProgress.surum = 4; o.sb.AppProgress.atesBocegi = 'baska';
  o.yeni(); o.olum(2600, 30);
  assert.strictEqual(o.goldAdd.length, 0); assert.strictEqual(o.yazim, 0); assert.strictEqual(o.sb.AppProgress.atesBocegi, 'baska');
});

dene('AppGold yoksa jetonluysa bile kayit yazilir (AppSaveProgress)', () => {
  const o = ortam(); o.sb.AppGold = undefined; o.yeni(); o.olum(2600, 30);
  assert.strictEqual(o.sb.AppProgress.atesBocegi.rekor, 2600); assert.strictEqual(o.yazim, 1);
});

dene('ilk kosuda "Yeni Rekor" yok; sonraki rekor kirilinca var', () => {
  const o = ortam(); o.yeni(); o.olum(500, 5); o.zamanlayicilariCalistir();
  assert.ok(!/Rekor!/.test(o.el('abSonBaslik').innerHTML));
  o.el('abTekrar').dinle.click(); o.yeni(); o.olum(900, 5); o.zamanlayicilariCalistir();
  assert.ok(/Rekor!/.test(o.el('abSonBaslik').innerHTML));
});

dene('temaDegisti: bozuk isikCoz cikmaz, paletler cizilir', () => {
  const o = ortam(); o.yeni();
  for (const sk of ['cizgi', 'damla', 'baklava', 'akkor']) {
    o.sb.AppMarket = { aktif: () => ({}), isikCoz: () => ({ isik: '#FFA64A', toz: '#FFD98A', vurgu: '#7CF0A0', karanlik: '#120604', iz: { renk: '#FF6A2A', renk2: '#FFD07A', sekil: sk }, animasyon: 'lav' }) };
    o.O.temaDegisti(); o.kare(120);
  }
  o.sb.AppMarket.isikCoz = () => { throw new Error('bozuk'); }; o.O.temaDegisti(); o.kare(5);
});

dene('gercek market.js + katalog: 10 temanin palet sonucu isikCoz ile birebir (paletOku/paletTamamla)', () => {
  const oku = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');
  const win = { AppProgress: { gold: 0 }, AppGold: { harca() { return true; }, add() {} }, AppStore: { get: (k, v) => v, set() {} },
    AppSaveProgress() {}, AppReset: [], addEventListener() {}, document: { getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] } };
  win.window = win; vm.createContext(win);
  vm.runInContext(oku('marketKatalog.js'), win); vm.runInContext(oku('market.js'), win);
  const a = KAYNAK.indexOf('  var MAKS_ADIM'), qi = KAYNAK.indexOf('  function q(id)', a);   // cizim sabitleri + YERLESIK (yerlesik palet sabitlere baglidir)
  const h = KAYNAK.indexOf('  function hexMi'), pt = KAYNAK.indexOf('  function paletTamamla'), c = KAYNAK.indexOf('  // ONBELLEKLI GORSELLER');
  assert(a > 0 && qi > a && h > 0 && pt > 0 && c > pt, 'oyun palet kodu bulunamadi');
  const kod = KAYNAK.slice(a, qi) + KAYNAK.slice(h, KAYNAK.indexOf('\n', h) + 1) + KAYNAK.slice(pt, c);
  const M = win.AppMarket, temalar = M.temalar();
  assert.strictEqual(temalar.length, 10);
  temalar.forEach(t => {
    win.AppProgress.market.s.push(t.id); assert(M.sec(t.id), t.id);
    const ic = { window: win, AppMarket: M };
    vm.runInNewContext(kod + '\nthis.p = paletOku();', ic);
    const beklenen = M.isikCoz(M.aktif('ates', 'isik')), p = JSON.parse(JSON.stringify(ic.p));
    ['isik', 'toz', 'vurgu', 'karanlik', 'animasyon'].forEach(k => assert.strictEqual(p[k], beklenen[k], t.id + '.' + k));
    assert.strictEqual(p.iz.sekil, beklenen.iz.sekil, t.id + ' sekil');
    assert.strictEqual(p.iz.renk, beklenen.iz.renk, t.id + ' renk');
    assert.strictEqual(p.iz.renk2, beklenen.iz.renk2, t.id + ' renk2');
    assert.deepStrictEqual(p.iz.renkler, Array.from(beklenen.iz.renkler || [beklenen.iz.renk, beklenen.iz.renk2]), t.id + ' renkler');
    if (t.isik && t.isik.iz && t.isik.iz.renkler) assert.deepStrictEqual(p.iz.renkler, Array.from(t.isik.iz.renkler), t.id + ' vitray renkler');
    // tema gorselligi alanlari (tasarim 12.3): oyunun cozdugu palet market isikCoz ile birebir
    ['bolgeler', 'engel', 'govde', 'halo', 'haloHalka', 'uzak', 'tehlike'].forEach(k => assert.deepStrictEqual(p[k], JSON.parse(JSON.stringify(beklenen[k])), t.id + '.' + k));
    if (!t.varsayilan) assert.notDeepStrictEqual(p.bolgeler, JSON.parse(JSON.stringify(M.isikCoz({ yerlesik: true }).bolgeler)), t.id + ' bolgeler temadan');
  });
});

// ---------------------------------------------------------------
// Tema gorselligi (tasarim 12.3): halo halkasi, bocek govdesi, onbellek
// ---------------------------------------------------------------
const TEMA_PAL = { isik: '#FFD36A', toz: '#FFE9A8', vurgu: '#4FD98A', karanlik: '#0A0B12', iz: { renk: '#E8566A', sekil: 'cizgi' }, animasyon: '',
  bolgeler: ['#0A3E25', '#3E1660', '#0E2A6E', '#56301A'], engel: { dolgu: '#0E1018', kenar: '#FFE7A8' },
  govde: { koyu: '#0E1018', kin: '#5A1A2C', plaka: '#1C3C78', kanat: '#FFF2C8' }, halo: '#C080FF', haloHalka: 0.18, uzak: '#A06AE0', tehlike: { ton: '#E8566A', bitki: '#4FD98A' } };
function temali(o, p) { o.sb.AppMarket = { aktif: () => ({}), isikCoz: () => JSON.parse(JSON.stringify(p)) }; o.O.temaDegisti(); }
function kayitliKare(o) {          // bir karede: cagrilar + atanan stiller (fillStyle/strokeStyle) sirayla
  o.log = []; const eski = o.alfaAc; o.alfaAc = false; o.kare(1); const l = o.log; o.log = null; o.alfaAc = eski; return l;
}
const KK = AB.AYAR.adalet.KARARTMA;
const tamKare = c => c[0] === 'fillRect' && c[1][0] === -KK && c[1][1] === -KK && c[1][2] === 2 * KK;

dene('halo halkasi: yerlesikte yok (karanlik deligi tek dolgu), temada karanlik deliginden sonra ikinci tam dolgu; kare basina gradyan uretilmez', () => {
  const o = ortam(); o.yeni(); o.kare(2);
  let l = kayitliKare(o);
  assert.strictEqual(l.filter(tamKare).length, 1, 'yerlesik: yalniz delik');
  assert.strictEqual(l.filter(c => /create(Radial|Linear)Gradient/.test(c[0])).length, 0, 'kare basina gradyan');
  temali(o, TEMA_PAL); o.kare(2);
  l = kayitliKare(o);
  assert.strictEqual(l.filter(tamKare).length, 2, 'tema: delik + halo halkasi');
  assert.strictEqual(l.filter(c => /create(Radial|Linear)Gradient/.test(c[0])).length, 0, 'kare basina gradyan (tema)');
  temali(o, Object.assign({}, TEMA_PAL, { haloHalka: 0 })); o.kare(2);
  assert.strictEqual(kayitliKare(o).filter(tamKare).length, 1, 'haloHalka 0: halka yok');
});

dene('halo halkasi cemberin icine girmez (kaynak): ilk durak 1/KARARTMA saydam, tepe HALO_TEPE in (1, KARARTMA), sonerken isikla solar', () => {
  const tepe = +/HALO_TEPE = ([0-9.]+)/.exec(KAYNAK)[1];
  assert(tepe > 1 && tepe < KK, 'HALO_TEPE ' + tepe);
  const g = /haloGrad = kctx\.createRadialGradient[\s\S]*?\n    \}/.exec(KAYNAK);
  assert(g, 'halo gradyani bulunamadi');
  assert(/addColorStop\(0, rgba\(pal\.halo, 0\)\);\s*haloGrad\.addColorStop\(1 \/ AD\.KARARTMA, rgba\(pal\.halo, 0\)\);/.test(g[0]), 'cember ici saydam');
  assert(/if \(haloGrad\) \{[^}]*kctx\.globalAlpha = f;/.test(KAYNAK), 'sonmeyle solar');
});

dene('arka plan temadan (kaynak): bolgeKur temanin bolge tonunu, katmanCiz temanin uzak tonunu kullanir; sabit BOLGE_TON / UZAK_MAVI yalniz yerlesikte', () => {
  const bk = /function bolgeKur[\s\S]*?\n  \}/.exec(KAYNAK)[0], kc = /function katmanCiz[\s\S]*?\n  \}/.exec(KAYNAK)[0];
  assert(/karistir\(pal\.bolgeler\[b\], pal\.isik, ISIK_KARISIM\)/.test(bk), 'bolgeKur pal.bolgeler');
  assert(!/BOLGE_TON|UZAK_MAVI/.test(bk + kc), 'sabit bolge/uzak tonu cizimde');
  assert(/karistir\(zemin, pal\.uzak, KATMAN\.uzak\)/.test(kc), 'katmanCiz pal.uzak');
  assert.strictEqual((KAYNAK.match(/BOLGE_TON/g) || []).length, 2, 'BOLGE_TON yalniz tanim + YERLESIK');
  assert.strictEqual((KAYNAK.match(/UZAK_MAVI/g) || []).length, 2, 'UZAK_MAVI yalniz tanim + YERLESIK');
});

dene('arka plan katmanlari tema degisince yeniden kurulur (gorselKur), kare basina kurulmaz', () => {
  const o = ortam(); o.yeni(); o.kare(2);
  const say = l => l.filter(c => c[0] === 'scale').length;   // bolgeKur her katman tuvalinde bir kez scale cagirir
  let l = kayitliKare(o); const once = say(l);
  o.log = []; temali(o, TEMA_PAL); o.kare(1); const kur = o.log; o.log = null;   // temaDegisti gorselKur'u hemen calistirir
  assert(say(kur) >= once + 12, 'tema degisince 4 bolge x 3 katman yeniden kurulmali: ' + say(kur) + ' / ' + once);
  l = kayitliKare(o); assert.strictEqual(say(l), once, 'sonraki karede yeniden kurulum yok');
});

dene('engeller ve tehlikeler temadan cizilir: tema degisince dal sprite onbellegi yeniden cizilir; yerlesik engel / tehlike renkleri karede kalmaz', () => {
  const o = ortam(); o.yeni(); o.kare(2);
  const s = o.durum.dilimler[0];      // her tur engel + bomba + sarmasik (faz 3) gorunur alanda
  s.engeller = [{ tur: 'dal', yon: 'ust', x: o.durum.mesafe + 14, y: 0, w: 5, h: 30 }, { tur: 'ag', x: o.durum.mesafe + 26, y: 10, w: 7, h: 16 },
    { tur: 'kus', x: o.durum.mesafe + 30, y: 66, w: 5, h: 3.5 }, { tur: 'dusen', x: o.durum.mesafe + 40, y: 14, w: 5, h: 8, faz: 0, sure: 0 }];
  s.bomba = { x: o.durum.mesafe + 25, y: 36, alindi: 0 };
  s.sarmasik = { yon: 'alt', faz: 3, ilerleme: 1, x1: o.durum.mesafe + 34, x2: o.durum.mesafe + 37, sutunlar: [{ x: o.durum.mesafe + 34, y: 76, w: 3, h: 24 }] };
  const stiller = () => { o.stilAc = true; o.log = []; o.kare(1); const l = o.log; o.log = null; o.stilAc = false; return new Set(l.filter(c => c[0] === 'fillStyle' || c[0] === 'strokeStyle').map(c => String(c[1][0]).toUpperCase())); };
  const yer = stiller();
  ['#0B0F14', '#E9EDF2'].forEach(r => assert(yer.has(r), 'yerlesik karede ' + r + ' yok'));
  o.stilAc = true; o.log = []; temali(o, TEMA_PAL); o.kare(1); const kur = o.log; o.log = null; o.stilAc = false;
  const kurS = new Set(kur.filter(c => c[0] === 'fillStyle' || c[0] === 'strokeStyle').map(c => String(c[1][0]).toUpperCase()));
  assert(kurS.has(TEMA_PAL.engel.dolgu) && kurS.has(TEMA_PAL.engel.kenar), 'dal sprite / engeller tema renkleriyle cizilmedi');
  const tema = stiller();
  ['#0B0F14', '#E9EDF2', '#FF9566', '#FF9A1F', '#FFB02E', '#7FBF3F', '#B6E26B'].forEach(r => assert(!tema.has(r), 'tema karesinde yerlesik renk ' + r));
  assert(tema.has(TEMA_PAL.engel.dolgu) && tema.has(TEMA_PAL.engel.kenar), 'engel renkleri karede');
});

dene('bocek govdesi temadan: bocekCiz sabit BOCEK_KOYU/KIN/PLAKA/KANAT kullanmaz, rk (temadan) kullanir (kaynak)', () => {
  const g = /function bocekCiz[\s\S]*?\n  \}/.exec(KAYNAK)[0];
  assert(!/BOCEK_(KOYU|KIN|PLAKA|KANAT)/.test(g), 'bocekCiz sabit govde rengi kullaniyor');
  assert(/rk\.koyu/.test(g) && /rk\.kin/.test(g) && /rk\.plaka/.test(g) && /rk\.kanat/.test(g), 'rk govde alanlari');
});

// ---------------------------------------------------------------
// Karanliktasuzul: geri tusu, yutulan toz, bomba, sarmasik
// ---------------------------------------------------------------
const CORE = fs.readFileSync(path.join(__dirname, '..', 'js', 'core.js'), 'utf8');
const M = AB.AYAR.hareket, XB = AB.AYAR.dunya.X_BOCEK, W = AB.AYAR.dunya.W, H = AB.AYAR.dunya.H;
// Sahte alan 360x560: olcek yukseklige gore (560 / H), gorunen genislik GW = 360 / olcek (W'den genis, 20:9 altinda).
const GW = Math.min(360 / (560 / H), H * AB.AYAR.dunya.ORAN_MAX);

dene('geri tusu (kaynak): core.js atesBackBtn tiklamasi ve popstate (last[1] === ates) dur() cagirir, ekran gecisinden once', () => {
  const b = /atesBackBtn\.addEventListener\('click', \(\) => \{([^}]*)\}\);/.exec(CORE);
  assert(b, 'atesBackBtn dinleyicisi bulunamadi');
  assert(/AtesBocegiOyun\.dur\(\)/.test(b[1]) && b[1].indexOf('dur()') < b[1].indexOf('slideBack'), 'atesBackBtn dur() sonra slideBack');
  const p = /function handlePopstate\(\)\{[\s\S]*?\n  \}/.exec(CORE);
  assert(p, 'handlePopstate bulunamadi');
  const g = /if\(last\[1\] === 'ates' && window\.AtesBocegiOyun\) window\.AtesBocegiOyun\.dur\(\);\s*_back\(last\[1\], last\[0\]\);/.exec(p[0]);
  assert(g, "popstate: last[1] === 'ates' -> dur() sonra _back");
});

dene('geri tusu (davranis): ekrandaki geri dugmesi yolu abAna -> atesBackBtn; dur() sonrasi rAF yok, ses kesik, odeme yok', () => {
  const o = ortam(); o.yeni(); o.kare(60);
  let geri = 0; o.el('atesBackBtn').dinle.click = () => { geri++; o.O.dur(); };       // core.js: dur() + slideBack
  o.el('abAna').dinle.click();
  assert.strictEqual(geri, 1); assert.strictEqual(o.rafF, null);
  const ses = o.ses; o.kare(120); o.zamanlayicilariCalistir();
  assert.strictEqual(o.ses, ses, 'dur() sonrasi ses yok'); assert.strictEqual(o.goldAdd.length, 0); assert.strictEqual(o.yazim, 0);
  assert.ok(!o.el('abSonuc').cl.has('show'));
});

dene('geri tusu (davranis): olum sonmesi sirasinda popstate yolu dur(): rAF durur, kart ve ikinci odeme yok', () => {
  const o = ortam(); o.yeni(); o.olum(2600, 30); o.kare(5);
  const ses = o.ses; o.O.dur(); o.kare(100);
  assert.strictEqual(o.rafF, null); assert.strictEqual(o.ses, ses); assert.strictEqual(o.goldAdd.length, 1);
  assert.ok(!o.el('abSonuc').cl.has('show'));
});

function sutunlu(x, h, yon) { return { x: x, y: yon === 'ust' ? 0 : H - h, w: 3, h: h, tx: x + 1.5, ty: yon === 'ust' ? h - 1 : H - h + 1 }; }
function ciziliyor(o) { o.log = []; o.kare(1); const l = o.log; o.log = null; return l; }

dene('yutulan toz cizilmez, alinmamis toz cizilir', () => {
  const o = ortam(); o.O.start(); o.kare(1);
  const s = o.durum.dilimler.find(d => d.toz.some(t => t.x - o.durum.mesafe > 6 && t.x - o.durum.mesafe < W - 6));
  const t = s.toz.find(t => t.x - o.durum.mesafe > 6 && t.x - o.durum.mesafe < W - 6);
  const say = () => ciziliyor(o).filter(c => c[0] === 'drawImage' && c[1].length === 5 && Math.abs(c[1][2] - (t.y - M.R_TOZ_GORSEL * 3.2)) < 1e-6 && Math.abs(c[1][3] - M.R_TOZ_GORSEL * 6.4) < 1e-6).length;
  assert.strictEqual(say(), 1, 'toz cizilmeli');
  t.yutuldu = 1; assert.strictEqual(say(), 0, 'yutulan toz cizilmemeli');
});

dene('bomba: karanlik katmanin USTUNDE cizilir (kendi isigiyla gorunur), cekirdek ve sprite', () => {
  const o = ortam(); o.O.start(); o.kare(1);
  o.durum.dilimler[0].bomba = { x: o.durum.mesafe + 30, y: 40, alindi: 0 };
  const l = ciziliyor(o);
  let kk = -1; l.forEach((c, i) => { if (c[0] === 'drawImage' && c[1].length === 3) kk = i; });   // karanlik tuvali (3 arguman) en son
  assert(kk > 0, 'karanlik katman cizimi bulunamadi');
  const bomba = l.map((c, i) => [c, i]).filter(([c, i]) => i > kk && c[0] === 'drawImage' && c[1].length === 5 && Math.abs(c[1][3] - M.R_BOMBA * 2) < 1e-6);
  assert.strictEqual(bomba.length, 1, 'bomba sprite karanligin ustunde 1 kez');
  assert.ok(l.slice(kk).some(c => c[0] === 'arc' && Math.abs(c[1][2] - M.R_BOMBA * 0.36) < 0.1 * M.R_BOMBA), 'cekirdek');
  o.durum.dilimler[0].bomba.alindi = 1;
  assert.strictEqual(ciziliyor(o).filter(c => c[0] === 'drawImage' && c[1].length === 5 && Math.abs(c[1][3] - M.R_BOMBA * 2) < 1e-6).length, 0, 'alinan bomba cizilmez');
});

dene('bomba toplama: ayri alcak ses (110 Hz sine), titresim, parcacik <= 24, isik 0,25 duser; azaltilmis harekette parcacik yok', () => {
  [false, true].forEach(az => {
    const o = ortam(); o.azHareket = az; o.yeni();
    o.durum.dilimler[0].bomba = { x: o.durum.mesafe + XB + 0.5, y: o.durum.y, alindi: 0 };
    const isik = o.durum.isik, ses0 = o.sesLog.length; o.log = [];
    o.kare(1);
    assert.ok(o.durum.dilimler[0].bomba.alindi, 'bomba alinmali');
    assert.ok(isik - o.durum.isik >= AB.AYAR.isik.BOMBA_HASAR - 1e-6);
    assert.ok(o.sesLog.slice(ses0).some(x => x[0] === 'tone' && x[1] === 110 && x[2] === 'sine'), 'bomba sesi');
    assert.ok(o.titresim.length >= 1);
    const parc = o.log.filter(c => c[0] === 'fillRect' && c[1][2] === 0.6 && c[1][3] === 0.6).length; o.log = null;
    if (az) assert.strictEqual(parc, 0); else { assert.ok(parc >= 1 && parc <= 24, 'parcacik ' + parc); }
  });
});

dene('dikenli dal hasari: agir ses (150 Hz sawtooth), diger engel hasarindan ayri; kus/dusen: 220 Hz', () => {
  const dene1 = tur => {
    const o = ortam(); o.yeni(); const mesafe = o.durum.mesafe;
    o.durum.dilimler[0].engeller = [{ tur: tur, x: mesafe + XB - 1, x0: mesafe + XB - 1, ek: 0, y: 0, w: 3, h: H, yon: 'ust' }];
    o.durum.dokunulmaz = 0; const ses0 = o.sesLog.length; o.kare(2);
    return o.sesLog.slice(ses0).map(x => x[1]);
  };
  assert.ok(dene1('dal').indexOf(150) >= 0, 'dal ses 150'); assert.ok(dene1('kus').indexOf(220) >= 0, 'kus ses 220');
  assert.ok(dene1('dal').indexOf(220) < 0);
});

dene('sarmasik: her fazda (0,1,2,3) cizim hatasiz; faz 1 unlem karanligin ustunde; faz 2-3 sarmasik cizilir; azHareket de', () => {
  [false, true].forEach(az => ['ust', 'alt'].forEach(yon => {
    const o = ortam(); o.azHareket = az; o.O.start(); o.kare(1);
    const m = o.durum.mesafe, x1 = m + 25, sut = [sutunlu(x1, 40, yon), sutunlu(x1 + 8, 40, yon)];
    const sa = { yon, x1, x2: x1 + 11, sutunlar: sut, faz: 0, sure: 0, ilerleme: 0 };
    o.durum.dilimler[0].sarmasik = sa;
    for (let faz = 0; faz <= 3; faz++) {
      sa.faz = faz; sa.ilerleme = faz === 2 ? 0.5 : faz === 3 ? 1 : 0;
      const l = ciziliyor(o);
      let kk = -1; l.forEach((c, i) => { if (c[0] === 'drawImage' && c[1].length === 3) kk = i; });
      const unlem = l.slice(kk).filter(c => c[0] === 'lineTo' && c[1][0] === 2.5 && c[1][1] === 1.7).length;
      const govde = l.slice(0, kk).filter(c => c[0] === 'ellipse' && c[1][2] === 0.5 && c[1][3] === 0.26).length;
      assert.strictEqual(unlem > 0, faz === 1, 'faz ' + faz + ' unlem');
      assert.strictEqual(govde > 0, faz >= 2, 'faz ' + faz + ' yaprak');
    }
  }));
});

const sonKaranlik = l => { let kk = -1; l.forEach((c, i) => { if (c[0] === 'drawImage' && c[1].length === 3) kk = i; }); return kk; };

dene('sarmasik hayalet siluet: faz 1-3 karanligin USTUNDE kesik cizgi (sutun zarfi + uc), faz 0da yok', () => {
  ['ust', 'alt'].forEach(yon => {
    const o = ortam(); o.O.start(); o.kare(1);
    const m = o.durum.mesafe, x1 = m + 25, sa = { yon, x1, x2: x1 + 11, sutunlar: [sutunlu(x1, 40, yon), sutunlu(x1 + 8, 40, yon)], faz: 0, sure: 0, ilerleme: 0 };
    o.durum.dilimler[0].sarmasik = sa;
    for (let faz = 0; faz <= 3; faz++) {
      sa.faz = faz; sa.ilerleme = faz === 2 ? 0.2 : faz === 3 ? 1 : 0;
      const l = ciziliyor(o), kk = sonKaranlik(l), after = l.slice(kk);
      const dash = after.filter(c => c[0] === 'setLineDash' && c[1][0].length > 0).length;
      const rects = after.filter(c => c[0] === 'rect' && Math.abs(c[1][2] - 3) < 1e-9 && Math.abs(c[1][3] - 40) < 1e-9);
      assert.strictEqual(dash > 0, faz >= 1, yon + ' faz ' + faz + ' kesik cizgi'); assert.strictEqual(rects.length, faz >= 1 ? 2 : 0, yon + ' faz ' + faz + ' zarf');
      if (faz >= 1) { const ucY = yon === 'ust' ? 40 : H - 40; assert.ok(after.some(c => c[0] === 'moveTo' && Math.abs(c[1][1] - ucY) < 1e-9), 'uc isareti'); }
    }
  });
});

dene('sarmasik ekran disi sutun (x - mesafe > GW): unlem sag kenarda, uc yuksekliginde (kacis seviyesi)', () => {
  ['ust', 'alt'].forEach(yon => {
    const o = ortam(); o.O.start(); o.kare(1);
    const m = o.durum.mesafe, x1 = m + GW + 20;
    o.durum.dilimler[0].sarmasik = { yon, x1, x2: x1 + 3, sutunlar: [sutunlu(x1, 40, yon)], faz: 1, sure: 0, ilerleme: 0 };
    const l = ciziliyor(o), after = l.slice(sonKaranlik(l));
    const tr = after.filter(c => c[0] === 'translate' && Math.abs(c[1][0] - (GW - 3.2)) < 1e-9);
    assert.strictEqual(tr.length, 1, yon + ' unlem sag kenarda');
    assert.ok(Math.abs(tr[0][1][1] - (yon === 'ust' ? 40 + M.R_CARPMA + AB.AYAR.adalet.PAY_KACIS : H - 40 - M.R_CARPMA - AB.AYAR.adalet.PAY_KACIS)) < 1e-9, yon + ' unlem y uc yuksekligi ' + tr[0][1][1]);
  });
});

dene('bomba her ekran konumunda karanligin ustunde cizilir (x = 0..GW)', () => {
  const o = ortam(); o.O.start(); o.kare(1);
  [0.5, 8, 25, 40, W - 0.5, GW - 0.5].forEach(sx => {
    o.durum.dilimler[0].bomba = { x: o.durum.mesafe + sx, y: 30, alindi: 0 };
    const l = ciziliyor(o), after = l.slice(sonKaranlik(l));
    assert.strictEqual(after.filter(c => c[0] === 'drawImage' && c[1].length === 5 && Math.abs(c[1][3] - M.R_BOMBA * 2) < 1e-6).length, 1, 'x=' + sx);
  });
});

dene('sarmasik: uyari -> kisa uyari sesi (880 Hz), carpinca hasar sesi (280 Hz triangle) + titresim; dal/diger sesinden ayri', () => {
  const o = ortam(); o.yeni();
  const m = o.durum.mesafe, x1 = m + XB + 20, sut = [sutunlu(x1, 100, 'ust')];
  o.durum.dilimler[0].sarmasik = { yon: 'ust', x1, x2: x1 + 3, sutunlar: sut, faz: 0, sure: 0, ilerleme: 0 };
  o.durum.dilimler[0].engeller = []; o.durum.dokunulmaz = 0;
  const ses0 = o.sesLog.length; o.kare(2);
  assert.ok(o.sesLog.slice(ses0).some(x => x[0] === 'seq' && x[1] === 880), 'uyari sesi');
  o.kare(200);
  assert.ok(o.sesLog.some(x => x[0] === 'tone' && x[1] === 280 && x[2] === 'triangle'), 'sarmasik hasar sesi');
  assert.ok(o.durum.isik < 1);
});

dene('yeni alanlarla 600 karelik kosu hatasiz (bomba/sarmasik uretildiyse de), temaDegisti dahil', () => {
  const o = ortam(); o.yeni();
  o.durum.puan = 3000; o.kare(600); o.O.temaDegisti(); o.kare(10);
});

console.log('Karanliktasuzul B4: gorsel iyilestirme (cizim guvenligi, performans, denetci duzeltmeleri)');

const sonDilim = o => o.durum.dilimler[o.durum.dilimler.length - 1];

dene('K-1: uzak dilimdeki (dilimler[0] degil) sarmasik faz 1 ilk karede unlem cizer (dilim onu siniri yok)', () => {
  ['ust', 'alt'].forEach(yon => {
    const o = ortam(); o.O.start(); o.kare(1);
    const m = o.durum.mesafe, x1 = m + 95, s = sonDilim(o);
    assert.notStrictEqual(s, o.durum.dilimler[0]);
    s.x = m + 140;                                           // dilim onu ekranin cok otesinde
    s.sarmasik = { yon, x1, x2: x1 + 3, sutunlar: [sutunlu(x1, 40, yon)], faz: 1, sure: 0, ilerleme: 0 };
    const l = ciziliyor(o), after = l.slice(sonKaranlik(l));
    assert.strictEqual(after.filter(c => c[0] === 'translate' && Math.abs(c[1][0] - (GW - 3.2)) < 1e-9).length, 1, yon + ' unlem ilk karede');
    s.sarmasik.faz = 2;
    const l2 = ciziliyor(o), a2 = l2.slice(sonKaranlik(l2));          // faz 2: unlem yok, kenar isareti kalir
    assert.strictEqual(a2.filter(c => c[0] === 'translate' && Math.abs(c[1][0] - (GW - 3.2)) < 1e-9).length, 0);
    assert.ok(a2.some(c => c[0] === 'moveTo' && Math.abs(c[1][0] - (GW - 2.4)) < 1e-9), 'kenar isareti');
  });
});

dene('K-a: ekran disi birden cok sutun tek unlem cizer (ust uste binmez)', () => {
  const o = ortam(); o.O.start(); o.kare(1);
  const m = o.durum.mesafe, x1 = m + GW + 20, sut = [sutunlu(x1, 30, 'ust'), sutunlu(x1 + 5, 45, 'ust'), sutunlu(x1 + 10, 20, 'ust')];
  o.durum.dilimler[0].sarmasik = { yon: 'ust', x1, x2: x1 + 13, sutunlar: sut, faz: 1, sure: 0, ilerleme: 0 };
  const l = ciziliyor(o), after = l.slice(sonKaranlik(l)), tr = after.filter(c => c[0] === 'translate' && Math.abs(c[1][0] - (GW - 3.2)) < 1e-9);
  assert.strictEqual(tr.length, 1, 'tek unlem');
  assert.ok(Math.abs(tr[0][1][1] - (45 + M.R_CARPMA + AB.AYAR.adalet.PAY_KACIS)) < 1e-9, 'en tehlikeli (en uzun) uc seviyesi');
});

dene('O-1: ekrandaki her alinmamis toz cizilir (tozun dilimi ekranin otesinde olsa da)', () => {
  const o = ortam(); o.O.start(); o.kare(1);
  const m = o.durum.mesafe, s = sonDilim(o);
  s.x = m + GW + 60;
  s.toz = [{ x: m + 30, y: 50, alindi: 0, yutuldu: 0 }];
  const say = () => ciziliyor(o).filter(c => c[0] === 'drawImage' && c[1].length === 5 && Math.abs(c[1][2] - (50 - M.R_TOZ_GORSEL * 3.2)) < 1e-6 && Math.abs(c[1][3] - M.R_TOZ_GORSEL * 6.4) < 1e-6).length;
  assert.strictEqual(say(), 1);
  s.toz[0].alindi = 1; assert.strictEqual(say(), 0);
});

dene('K-d: azaltilmis harekette bomba ve unlem sabit (titreme/nabiz/yanip sonme yok); normal harekette degisir', () => {
  [true, false].forEach(az => {
    const o = ortam(); o.azHareket = az; o.O.start(); o.kare(1);
    const m = o.durum.mesafe, x1 = m + 25;
    o.durum.dilimler[0].bomba = { x: m + 30, y: 40, alindi: 0 };
    o.durum.dilimler[0].sarmasik = { yon: 'ust', x1, x2: x1 + 3, sutunlar: [sutunlu(x1, 40, 'ust')], faz: 1, sure: 0, ilerleme: 0 };
    const ozet = () => { const l = ciziliyor(o), a = l.slice(sonKaranlik(l)); return JSON.stringify(a.filter(c => c[0] === 'translate' || c[0] === 'scale' || c[0] === 'rotate')); };
    const hepsi = []; for (let i = 0; i < 6; i++) { hepsi.push(ozet()); o.kare(3); }
    const tek = new Set(hepsi).size === 1;
    assert.strictEqual(tek, az, 'az=' + az + ' sabit mi: ' + tek);
  });
});

dene('K-e: olumcul bomba: sonme sirasinda patlama parcaciklari cizilir ve ilerler; toplam parcacik <= 24', () => {
  const o = ortam(); o.yeni();
  o.durum.isik = 0.1; o.durum.dokunulmaz = 0;
  o.durum.dilimler[0].bomba = { x: o.durum.mesafe + XB + 0.5, y: o.durum.y, alindi: 0 };
  o.kare(1);
  assert.ok(o.durum.bitti, 'olum');
  let en = 0, ilk = null, son = null;
  for (let i = 0; i < 6; i++) {
    o.log = []; o.kare(1); const p = o.log.filter(c => c[0] === 'fillRect' && c[1][2] === 0.6 && c[1][3] === 0.6); o.log = null;
    en = Math.max(en, p.length); if (!ilk && p.length) ilk = p[0][1][0]; if (p.length) son = p[0][1][0];
    assert.ok(p.length <= 24);
  }
  assert.ok(en >= 1, 'patlama gorunmeli'); assert.ok(ilk !== son, 'parcacik ilerlemeli');
});

dene('K-e: lav izi (akkor) bomba patlamasi icin en az 8 yuva birakir', () => {
  const o = ortam(); o.sb.AppMarket = { isikCoz: p => p, aktif: () => ({ isik: '#FFA64A', toz: '#FFD98A', vurgu: '#7CF0A0', karanlik: '#120604', iz: { renk: '#FF6A2A', renk2: '#FFD07A', sekil: 'akkor' }, animasyon: 'lav' }) };
  o.yeni(); o.kare(120);                                    // iz parcaciklari doldu
  o.durum.dilimler[0].bomba = { x: o.durum.mesafe + XB + 0.5, y: o.durum.y, alindi: 0 }; o.durum.dokunulmaz = 0; o.durum.isik = 1;
  o.log = []; o.kare(1);
  const tum = o.log.filter(c => c[0] === 'fillRect' && c[1][2] === 0.6 && c[1][3] === 0.6).length; o.log = null;
  assert.ok(tum <= 24 && tum >= 8, 'parcacik ' + tum);
});

dene('performans: kare basina cizim cagrisi ust siniri (yogun sahne: dal/ag/kus/dusen/bomba/sarmasik/toz); onceki surum 446, simdi < 800', () => {
  const o = ortam(); o.O.start(); o.kare(1);
  const d = o.durum, m = d.mesafe; d.puan = 3000;
  d.dilimler[0].bomba = { x: m + 30, y: 40, alindi: 0 }; d.dilimler[1].bomba = { x: m + 36, y: 60, alindi: 0 };
  const x1 = m + XB + 22;
  d.dilimler[0].sarmasik = { yon: 'ust', x1, x2: x1 + 8, sutunlar: [sutunlu(x1, 40, 'ust'), sutunlu(x1 + 4, 30, 'ust')], faz: 3, sure: 0, ilerleme: 1 };
  d.dilimler[1].sarmasik = { yon: 'alt', x1: m + 40, x2: m + 48, sutunlar: [sutunlu(m + 40, 40, 'alt')], faz: 1, sure: 0, ilerleme: 0 };
  d.dilimler[2].engeller = [{ tur: 'dal', yon: 'ust', x: m + 20, y: 0, w: 5, h: 30 }, { tur: 'dal', yon: 'alt', x: m + 20, y: 70, w: 5, h: 30 }, { tur: 'ag', x: m + 26, y: 10, w: 7, h: 17 }, { tur: 'kus', x: m + 34, y: 60, w: 5, h: 3.5 }, { tur: 'dusen', x: m + 42, y: 0, w: 5, h: 25, faz: 1 }];
  d.dilimler[2].toz = [{ x: m + 12, y: 45, alindi: 0, yutuldu: 0 }, { x: m + 16, y: 55, alindi: 0, yutuldu: 0 }];
  d.dokunulmaz = 0; d.isik = 1;
  o.kare(3);
  let en = 0; for (let i = 0; i < 10; i++) en = Math.max(en, ciziliyor(o).length);
  console.log('       kare basina cizim cagrisi (yogun sahne): ' + en);
  assert.ok(en < 800, 'cagri ' + en);
});

function yogunSahne(o) {
  const d = o.durum, m = d.mesafe; d.puan = 3000;
  d.dilimler[2].engeller = [{ tur: 'dal', yon: 'ust', x: m + 20, y: 0, w: 5, h: 30 }, { tur: 'dal', yon: 'alt', x: m + 20, y: 70, w: 5, h: 30 }, { tur: 'dal', yon: 'ust', x: m + 10, y: 0, w: 5, h: 45 }, { tur: 'dal', yon: 'alt', x: m + 10, y: 60, w: 5, h: 40 }, { tur: 'dal', yon: 'ust', x: m + 46, y: 0, w: 5, h: 35 }, { tur: 'dusen', x: m + 42, y: 0, w: 5, h: 25, faz: 1 }];
  d.dokunulmaz = 0; d.isik = 1;
}
const yolSay = l => l.filter(c => c[0] === 'lineTo' || c[0] === 'quadraticCurveTo' || c[0] === 'bezierCurveTo' || c[0] === 'arc').length;

dene('O2: dallar onbellekli: kare basina yol segmenti sinirli (5 dal + dusen dal sahnesi; onceki surum 280, simdi 18; sinir < 100)', () => {
  const o = ortam(); o.O.start(); o.kare(1); yogunSahne(o); o.kare(3);
  let en = 0; for (let i = 0; i < 10; i++) en = Math.max(en, yolSay(ciziliyor(o)));
  console.log('       kare basina yol segmenti (lineTo+quadraticCurveTo+bezierCurveTo+arc): ' + en);
  assert.ok(en < 100, 'segment ' + en);
});

dene('O2: dal onbellegi kare basina yeni tuval uretmez; sinirli (<= 24 dal tuvali)', () => {
  const o = ortam(); o.O.start(); o.kare(1); yogunSahne(o); o.kare(3);
  let n = 0; const orj = o.sb.document.createElement; o.sb.document.createElement = (...a) => { n++; return orj(...a); };
  o.kare(30);
  assert.strictEqual(n, 0, 'kare basina tuval uretimi: ' + n);
  // cok farkli yukseklikte dal: tuval sayisi sinirli (en cok 24 dal + degisimde yeniden kullanim)
  n = 0;
  for (let k = 0; k < 60; k++) { o.durum.dilimler[2].engeller = [{ tur: 'dal', yon: 'ust', x: o.durum.mesafe + 20, y: 0, w: 5, h: 10 + k * 1.3 }]; o.kare(1); }
  assert.ok(n <= 24, 'dal tuvali ' + n);
  o.sb.document.createElement = orj;
});

dene('K5: sarmasik yutan toz ~0,25 sn solarak kaybolur (azaltilmis harekette aninda)', () => {
  [false, true].forEach(az => {
    const o = ortam(); o.azHareket = az; o.yeni();
    const m = o.durum.mesafe, x1 = m + XB + 25, s = o.durum.dilimler[0];
    s.sarmasik = { yon: 'ust', x1, x2: x1 + 3, sutunlar: [sutunlu(x1, 60, 'ust')], faz: 1, sure: 99, ilerleme: 0 };
    s.engeller = []; s.toz = [{ x: x1 + 1.5, y: 30, alindi: 0, yutuldu: 0 }];
    const toz = () => ciziliyor(o).filter(c => c[0] === 'drawImage' && c[1].length === 5 && Math.abs(c[1][3] - M.R_TOZ_GORSEL * 6.4) < 1e-6 && Math.abs(c[1][2] - (30 - M.R_TOZ_GORSEL * 3.2)) < 1e-6).length;
    const sayilar = []; for (let i = 0; i < 30; i++) sayilar.push(toz());
    assert.ok(s.toz[0].yutuldu, 'yutuldu');
    if (az) assert.ok(sayilar.every(x => x === 0), 'az hareket: aninda yok');
    else { assert.ok(sayilar.slice(0, 3).some(x => x > 0), 'solma gorunmeli'); assert.ok(sayilar.slice(24).every(x => x === 0), '0,25 sn sonra yok: ' + sayilar.join('')); }
  });
});

dene('K3: bomba patlama parcaciklari dunyayla kayar (ortalama x hareketi ~ -dunya hizi)', () => {
  const o = ortam(); o.yeni();
  o.durum.dilimler[0].bomba = { x: o.durum.mesafe + XB + 0.5, y: o.durum.y, alindi: 0 };
  o.durum.isik = 1; o.durum.dokunulmaz = 0;
  const pos = () => { o.log = []; o.kare(1); const p = o.log.filter(c => c[0] === 'fillRect' && c[1][2] === 0.6 && c[1][3] === 0.6).map(c => c[1][0]); o.log = null; return p; };
  pos(); const a = pos(), b = pos();
  assert.ok(a.length >= 4 && a.length === b.length, 'parcacik ' + a.length + '/' + b.length);
  const ort = b.reduce((s, x, i) => s + (x - a[i]), 0) / b.length, hiz = AB.zorluk(0).hiz;
  assert.ok(ort < -0.7 * hiz / 60, 'ortalama dx ' + ort + ' hiz ' + hiz);
});

dene('K4: olum sonmesinde lav izi yeni parcacik uretmez (sonme sonuna dogru parcacik kalmaz)', () => {
  const o = ortam(); o.sb.AppMarket = { isikCoz: p => p, aktif: () => ({ isik: '#FFA64A', toz: '#FFD98A', vurgu: '#7CF0A0', karanlik: '#120604', iz: { renk: '#FF6A2A', renk2: '#FFD07A', sekil: 'akkor' }, animasyon: 'lav' }) };
  o.yeni(); o.kare(90);
  o.durum.isik = 0.0001; o.durum.dokunulmaz = 0; o.kare(3);
  assert.ok(o.durum.bitti, 'olum');
  o.kare(40);
  o.log = []; o.kare(1); const say = o.log.filter(c => c[0] === 'fillRect' && c[1][2] === 0.6 && c[1][3] === 0.6).length; o.log = null;
  assert.strictEqual(say, 0, 'sonme sirasinda kalan parcacik ' + say);
});

dene('feneri nabzi: azaltilmis harekette sabit, normalde degisir', () => {
  [true, false].forEach(az => {
    const o = ortam(); o.azHareket = az; o.O.start(); o.kare(1);
    // parilti (sprBocek) alfasi fenerle birlikte nabiz atar; vm icinde js/bocekCiz.js'e giden poz.nabiz okunur
    const nb = () => { let v; const B = o.sb.BocekCiz, ciz = B.ciz; B.ciz = (c, r, p) => { v = p.nabiz; ciz(c, r, p); }; o.kare(1); B.ciz = ciz; assert.ok(v >= 0 && v <= 1); return v; };
    const v = new Set(); for (let i = 0; i < 8; i++) { v.add(nb()); o.kare(4); }
    assert.strictEqual(v.size === 1, az, 'az=' + az + ' farkli deger ' + v.size);
  });
});

dene('O1: bomba patlamasi her yone: parcacik dikey hizi hem pozitif hem negatif (yatay serit degil)', () => {
  const o = ortam(); o.yeni();
  o.durum.dilimler[0].bomba = { x: o.durum.mesafe + XB + 0.5, y: o.durum.y, alindi: 0 };
  o.durum.isik = 1; o.durum.dokunulmaz = 0;
  const ys = () => { o.log = []; o.kare(1); const p = o.log.filter(c => c[0] === 'fillRect' && c[1][2] === 0.6 && c[1][3] === 0.6).map(c => c[1][1]); o.log = null; return p; };
  ys(); const a = ys(), b = ys();
  assert.ok(a.length >= 4 && a.length === b.length, 'parcacik ' + a.length + '/' + b.length);
  const dy = b.map((y, i) => y - a[i]);
  assert.ok(dy.some(v => v > 0.05) && dy.some(v => v < -0.05), 'dy ' + dy.map(v => v.toFixed(2)).join(','));
});

dene('K1: azaltilmis harekette kanat cirpmasi ve bocek hale alfa nabzi sabit; normalde degisir', () => {
  [true, false].forEach(az => {
    const o = ortam(); o.azHareket = az; o.O.start(); o.bas(); o.kare(2);
    const imza = () => { o.log = []; o.alfaAc = true; o.kare(1); o.alfaAc = false; const l = o.log; o.log = null;
      const kanat = l.filter(c => c[0] === 'ellipse' && (Math.abs(c[1][2] - 1.7) < 1e-9 || Math.abs(c[1][2] - 1.5) < 1e-9));
      const im = l.findIndex(c => c[0] === 'drawImage' && c[1].length === 5 && Math.abs(c[1][3] - M.R_GORSEL * 8) < 1e-9);
      assert.ok(im > 0 && l[im - 1][0] === 'alpha', 'bocek hale alfa');
      return JSON.stringify(kanat) + '|' + l[im - 1][1][0]; };
    const v = new Set(); for (let i = 0; i < 6; i++) { v.add(imza()); o.kare(5); }
    assert.strictEqual(v.size === 1, az, 'az=' + az + ' farkli imza ' + v.size);
  });
});

dene('K3: dal sprite onbellegi 3 desen varyanti (e.x tabanli) ayri tuval; ayni varyant yeniden kullanilir', () => {
  const o = ortam(); o.O.start(); o.kare(1);
  const m = o.durum.mesafe;
  const say = xs => { let n = 0; const orj = o.sb.document.createElement; o.sb.document.createElement = (...a) => { n++; return orj(...a); };
    // w 4,75: gercek dal hep DAL_GEN (5); onbellek anahtari (w, yuvarlanmis h, yon, varyant) rastgele tohumlu dunyadaki bir dalla
    // cakisip sayimi 2'ye dusurmesin (eskiden h 33,3 ~ 33,5 olan gercek ust dal ara sira ayni anahtari aliyordu)
    o.durum.dilimler[2].engeller = xs.map(x => ({ tur: 'dal', yon: 'ust', x: m + x, y: 0, w: 4.75, h: 33.3 })); o.kare(2); o.sb.document.createElement = orj; return n; };
  assert.strictEqual(say([10, 11, 12]), 3, '3 varyant 3 tuval');
  assert.strictEqual(say([13, 14, 15, 16, 30]), 0, 'ayni varyantlar yeniden kullanilir');
});

dene('K6: tozSon yuva aramasi bomba patlamasina ayrilmis son yuvalari almaz', () => {
  const g = /function tozSon[\s\S]*?\n  \}/.exec(KAYNAK)[0];
  assert.ok(/for \(i = 0; i < PARCACIK_TAVAN - PATLAMA_YUVA; i\+\+\)/.test(g), 'tozSon dongusu');
});

console.log('Karanliktasuzul 2. tur: tavan sersemlemesi ve zemin olumu (tasarim 12.1)');
const DUNYA = AB.AYAR.dunya;
const sabit = ad => +new RegExp('\\b' + ad + ' = ([0-9.]+)').exec(KAYNAK)[1];
const HALKA_RX = sabit('SERSEM_HALKA_RX'), HALKA_RY = sabit('SERSEM_HALKA_RY'), ZEMIN_OLUM_SN = sabit('ZEMIN_OLUM_SN');
// tavana tam hizla degdir: bir sonraki adimda sersemlik baslar
function tavanaCarp(o) { o.durum.y = DUNYA.Y_UST + 0.05; o.durum.vy = -M.VY_YUKARI; o.durum.ay = -M.A_YUKSEL; o.durum.dokunulmaz = 0; o.kare(1); }
function zemineCarp(o) { o.birak(); o.durum.y = DUNYA.Y_ALT - 0.05; o.durum.vy = M.VY_ASAGI; o.durum.ay = M.G_SUZUL; o.durum.zeminKoruma = 0; o.durum.isik = 1; o.kare(1); }
const halka = l => l.filter(c => c[0] === 'ellipse' && c[1][2] === HALKA_RX && c[1][3] === HALKA_RY);
// halka cizimini izleyen ilk SERSEM_YILDIZ moveTo cagrisi = yildizlarin ilk koseleri
function yildizlar(l) { const i = l.findIndex(c => c[0] === 'ellipse' && c[1][2] === HALKA_RX && c[1][3] === HALKA_RY); return i < 0 ? [] : l.slice(i).filter(c => c[0] === 'moveTo').slice(0, 3).map(c => c[1]); }

dene('sersem efekti: tavana carpinca bocek ustunde halka + 3 yildiz (tema vurgu rengi), ses; sersemlik bitince yok', () => {
  const o = ortam(); o.yeni(); const ses0 = o.sesLog.length;
  tavanaCarp(o);
  assert.ok(o.durum.sersem > 0, 'sersem');
  assert.ok(o.sesLog.slice(ses0).some(x => x[0] === 'tone' && x[1] === 640 && x[2] === 'triangle'), 'tavan sesi');
  const l = ciziliyor(o);
  assert.strictEqual(halka(l).length, 1, 'halka');
  const ys = yildizlar(l); assert.strictEqual(ys.length, 3, 'yildiz');
  assert.ok(Math.abs(halka(l)[0][1][1] - (o.durum.y - M.R_GORSEL - 1.2)) < 1e-9, 'halka bocegin basinin ustunde');
  assert.ok(/function sersemCiz[\s\S]*?pal\.vurgu[\s\S]*?\n  \}/.test(KAYNAK), 'renk temadan (pal.vurgu)');
  o.kare(Math.ceil(M.SERSEM_SURE * 60) + 2);
  assert.strictEqual(o.durum.sersem, 0, 'uyandi'); assert.strictEqual(halka(ciziliyor(o)).length, 0, 'uyaninca efekt yok');
  assert.strictEqual(o.durum.bitti, 0);
});
dene('sersem efekti: normal harekette yildizlar doner, azaltilmis harekette sabit (donme yok)', () => {
  [false, true].forEach(az => {
    const o = ortam(); o.azHareket = az; o.yeni(); tavanaCarp(o);
    const imza = new Set();
    for (let i = 0; i < 5; i++) {
      const l = ciziliyor(o), y = halka(l)[0][1][1];
      imza.add(JSON.stringify(yildizlar(l).map(p => [+(p[0]).toFixed(6), +(p[1] - y).toFixed(6)])));   // halkaya gore (bocek suzulurken iner)
    }
    assert.strictEqual(imza.size === 1, az, 'az=' + az + ' farkli ' + imza.size);
  });
});
dene('sersemken basili tutmak kanat cirpmasini hizlandirmaz (girdi etkisiz), miknatis kuyrugu cizilmez', () => {
  assert.ok(/kanatFaz \+= dt \* \(basili && !\(d\.sersem > 0\) \? 88 : 31\)/.test(KAYNAK), 'kanat hizi sersemken birakili gibi');
  assert.ok(/md < rm2 && md > 1 && !\(durum\.sersem > 0\)/.test(KAYNAK), 'miknatis kuyrugu sersemken yok');
});
dene('zemin olumu: temas aninda giris kilitli, odeme tek, dunya donar; once yukari sicrama, sonra ekran disina dusus; sonra sonuc karti', () => {
  const o = ortam(); o.yeni(); o.durum.puan = 2600; o.durum.toz = 30;
  zemineCarp(o);
  assert.strictEqual(o.durum.bitti, 1); assert.strictEqual(o.durum.sebep, 'zemin');
  assert.strictEqual(o.goldAdd.length, 1, 'odeme olumde bir kez'); assert.ok(!o.el('abSonuc').cl.has('show'), 'kart hemen gelmez');
  const t0 = o.durum.t, m0 = o.durum.mesafe, y0 = o.durum.y;
  o.bas(); o.el('abDurBtn').dinle.click();                             // girdi kilitli: adim yok, duraklatma yok
  assert.strictEqual(o.durum.t, t0); assert.ok(!o.el('abDuraklat').cl.has('show'));
  const ys = [];
  for (let i = 0; i < 70; i++) {
    const l = ciziliyor(o), tr = l.find(c => c[0] === 'translate' && c[1][0] === XB);
    if (tr) ys.push(tr[1][1]);
    assert.strictEqual(o.durum.t, t0, 'cekirdek adimi yok'); assert.strictEqual(o.durum.mesafe, m0, 'dunya donuk');
    if (i < 60) assert.ok(!o.el('abSonuc').cl.has('show'), 'animasyon bitmeden kart ' + i);
  }
  const enUst = Math.min(...ys), iTepe = ys.indexOf(enUst);
  assert.ok(enUst < y0 - 5, 'yukari sicrama ' + enUst); assert.ok(iTepe > 3 && iTepe < 30, 'tepe karesi ' + iTepe);
  assert.ok(ys.slice(iTepe).every((y, i, a) => i === 0 || y >= a[i - 1] - 1e-9), 'tepeden sonra hep asagi');
  assert.ok(ys[ys.length - 1] > H + 3 * M.R_GORSEL, 'ekran disina dustu ' + ys[ys.length - 1]);
  o.kare(Math.ceil(ZEMIN_OLUM_SN * 60) - 60);
  assert.ok(o.el('abSonuc').cl.has('show'), 'animasyon sonrasi normal sonuc karti'); assert.strictEqual(o.goldAdd.length, 1);
  assert.ok(/Söndü|Rekor/.test(o.el('abSonBaslik').innerHTML), 'mevcut bitis basligi');
});
dene('zemin olumu: ters donus (dikey takla) ve isik sonerek kuculur; isik olumu eski akista (sicrama yok)', () => {
  const o = ortam(); o.yeni(); zemineCarp(o);
  const sc = []; for (let i = 0; i < 30; i++) { const l = ciziliyor(o); const s = l.find(c => c[0] === 'scale' && c[1][0] === 1 && c[1][1] < 0); if (s) sc.push(s[1][1]); }
  assert.ok(sc.length > 0 && Math.min(...sc) <= -0.99, 'sirt ustu ters');
  const p = ortam(); p.yeni(); p.olum(500, 5);
  const ys = []; for (let i = 0; i < 20; i++) { const l = ciziliyor(p), tr = l.find(c => c[0] === 'translate' && c[1][0] === XB); if (tr) ys.push(tr[1][1]); }
  assert.ok(ys.every(y => y === p.durum.y), 'isik olumunde bocek yerinde soner');
});
dene('zemin olumu azaltilmis harekette sade: sicrama/dusus yok, kisa sonme (30 kare icinde kart)', () => {
  const o = ortam(); o.azHareket = true; o.yeni(); zemineCarp(o);
  const ys = []; for (let i = 0; i < 10; i++) { const l = ciziliyor(o), tr = l.find(c => c[0] === 'translate' && c[1][0] === XB); if (tr) ys.push(tr[1][1]); }
  assert.ok(ys.length && ys.every(y => y === DUNYA.Y_ALT), 'yerinde');
  o.kare(20); assert.ok(o.el('abSonuc').cl.has('show'));
});
dene('zemin olumu sonrasi yeni kosu temiz: olum turu sifirlanir, bocek yerinde cizilir, Dokun ve basla oncesi olum yok', () => {
  const o = ortam(); o.yeni(); zemineCarp(o); o.kare(90);
  assert.ok(o.el('abSonuc').cl.has('show'));
  o.el('abTekrar').dinle.click(); o.kare(120);                    // dokunmadan bekle: adim yok, olum yok
  assert.strictEqual(o.durum.t, 0); assert.strictEqual(o.durum.bitti, 0); assert.ok(o.el('abIpucu').cl.has('show'));
  const l = ciziliyor(o), tr = l.find(c => c[0] === 'translate' && c[1][0] === XB);
  assert.strictEqual(tr[1][1], DUNYA.Y_BASLA);
  o.bas(); o.kare(30); assert.strictEqual(o.durum.bitti, 0); assert.ok(o.durum.t > 0.3);
  assert.strictEqual(o.sb.AppProgress.atesBocegi.kosu, 1, 'yalniz ilk kosu kayitli');
});

console.log('FAZ B (tasarim 13): kademe yazisi ve salinan orumcek');
// Kademe esiginin hemen altina atlatir (cekirdek eksik dilimleri uretir, geridekileri atar); bocek korunur.
function atla(o, m) { const d = o.durum; d.mesafe = m; d.isik = 1; d.dokunulmaz = 100; d.zeminKoruma = 100; }
dene('kademe yazisi: esik gecisinde "Bölge N" gosterilir, oyun durmaz, 1,5 sn sonra kendiliginden kaybolur; 5ten sonra yazi yok', () => {
  const o = ortam(); o.yeni(); const b = o.el('abBolge');
  assert.ok(!b.cl.has('show'));
  atla(o, 499.5); o.kare(3);
  assert.strictEqual(b.textContent, 'Bölge 2'); assert.ok(b.cl.has('show'));
  const t0 = o.durum.t; o.kare(60); assert.ok(o.durum.t > t0 + 0.9, 'oyun durmadi'); assert.ok(b.cl.has('show'), '1 sn sonra hala gorunur');
  o.kare(40); assert.ok(!b.cl.has('show') && b.textContent === '', '1,5 sn sonra kaybolur');
  [[1599.8, 'Bölge 3'], [2799.8, 'Bölge 4'], [3999.8, 'Bölge 5']].forEach(([m, y]) => { atla(o, m); o.kare(3); assert.strictEqual(b.textContent, y); o.kare(100); });
  atla(o, 9000); o.kare(30); atla(o, 30000); o.kare(30);
  assert.ok(!b.cl.has('show') && b.textContent === '', '5ten sonra yazi yok');
  assert.strictEqual(o.durum.bitti, 0);
});
dene('kademe yazisi: ayni adimda olum (bitti) gelirse "Bölge N" gosterilmez', () => {
  const o = ortam(); o.yeni(); const b = o.el('abBolge');
  // Belirlenimli: once 400'e atlanir (bocegin yakinindaki dilimler uretilir), onlarin tozu/kivilcimi silinir; sonra esigin hemen
  // altina atlanir (yeni dilimler ufukta, bocekten uzak). Sizinti bu adimda isigi bitirir, ayni adimda kademe 2 gecilir.
  atla(o, 400); o.kare(1);
  o.durum.dilimler.forEach(s => { s.toz = []; s.kivilcim = null; s.bomba = null; });
  atla(o, 499.95); o.durum.isik = 1e-6; o.durum.dokunulmaz = 0;
  o.kare(1);
  assert.strictEqual(o.durum.bitti, 1); assert.strictEqual(o.durum.kademe, 2);
  assert.ok(!b.cl.has('show') && b.textContent === '', 'olumde yazi yok');
});
// Bomba on isareti (13): en dar ekran (GW = W = 50): bomba ekran x'i (GW, W + BOMBA_ON_ISARET] iken sag kenarda bombanin y'sinde
// bomba renkli isaret (karanligin ustunde); daha uzaktayken yok; azaltilmis harekette alfa sabit.
function darOrtam(az) {
  const o = ortam(); o.azHareket = az;
  o.el('abAlan').getBoundingClientRect = () => ({ width: 280, height: 560, left: 0, top: 0 });   // en/boy 0,5: GA = GW = W
  o.yeni(); return o;
}
const BON = AB.AYAR.uretici.BOMBA_ON_ISARET;
dene('bomba on isareti: en dar ekranda bomba W .. W + ' + BON + ' arasinda sag kenarda isaret; otesinde yok; azaltilmis harekette sabit', () => {
  [false, true].forEach(az => {
    const isaret = (sx, ad) => {
      const o = darOrtam(az); o.durum.dokunulmaz = 100;
      o.durum.dilimler[0].bomba = { x: o.durum.mesafe + sx, y: 37, alindi: 0 };
      const alfa = []; o.alfaAc = true; o.stilAc = true; o.log = []; o.kare(1); const l = o.log; o.log = null;
      const i = l.findIndex(c => c[0] === 'translate' && Math.abs(c[1][0] - (W - 1.8)) < 1e-9 && Math.abs(c[1][1] - 37) < 1e-9);
      if (i >= 0) for (let j = i; j < l.length && l[j][0] !== 'restore'; j++) if (l[j][0] === 'alpha') alfa.push(l[j][1][0]);
      return { var: i >= 0, alfa };
    };
    assert.ok(isaret(W + 3, 'ic').var, 'W + 3 isaret yok (az ' + az + ')');
    assert.ok(isaret(W + BON - 0.01, 'sinir').var, 'W + ON isaret yok');
    assert.ok(!isaret(W + BON + 0.5, 'otesi').var, 'W + ON otesinde isaret var');
    assert.ok(!isaret(W - 5, 'ekranda').var, 'bomba ekrandayken isaret var');
    if (az) assert.ok(isaret(W + 3).alfa.every(a => a === 1), 'azaltilmis harekette sabit alfa');
  });
  const g = /function ozIsikCiz[\s\S]*?\n  \}/.exec(KAYNAK)[0];
  assert.ok(/c\.fillStyle = rk\.bombaKenar; c\.strokeStyle = rk\.dolgu; c\.lineWidth = 2 \* Math\.max\(0\.23, pxD\)/.test(g) && /rk\.bombaCekirdek/.test(g), 'isaret bomba renkleri + koyu kontur');
});
dene('bomba on isareti genislige gore: GW 52 -> isaret GW icinde (GW - 1,8), yalniz GW < bomba x <= W + ' + BON + '; GW 56 ve 60 -> isaret yok', () => {
  const kos = (GW, sx) => {
    const o = ortam(); o.el('abAlan').getBoundingClientRect = () => ({ width: GW * 5.6, height: 560, left: 0, top: 0 });   // olcek 5,6 px/birim
    o.yeni(); o.durum.dokunulmaz = 100;
    o.durum.dilimler[0].bomba = { x: o.durum.mesafe + sx, y: 37, alindi: 0 };
    o.log = []; o.kare(1); const l = o.log; o.log = null;
    return l.filter(c => c[0] === 'translate' && Math.abs(c[1][1] - 37) < 1e-9 && Math.abs(c[1][0] - (GW - 1.8)) < 1e-6).length > 0;
  };
  assert.ok(kos(52, 54), 'GW 52, bomba 54: isaret yok');
  assert.ok(kos(52, W + BON - 0.01), 'GW 52, bomba W + ON: isaret yok');
  assert.ok(!kos(52, 51.5), 'GW 52, bomba ekranda: isaret var');
  assert.ok(!kos(52, W + BON + 0.5), 'GW 52, bomba W + ON otesi: isaret var');
  [56, 60].forEach(GW => [53, 55.9, W + BON + 0.5].forEach(sx => assert.ok(!kos(GW, sx), 'GW ' + GW + ', bomba ' + sx + ': isaret var')));
});
dene('kademe yazisi: yeni kosu ve cikis (dur) yaziyi gizler; ses calmaz', () => {
  const o = ortam(); o.yeni(); const b = o.el('abBolge');
  atla(o, 1599.7); const ses0 = o.sesLog.length; o.kare(2);
  assert.ok(b.cl.has('show')); assert.ok(o.sesLog.slice(ses0).every(x => x[0] !== 'seq'), 'kademe gecisinde arpej yok');
  o.O.start(); assert.ok(!b.cl.has('show') && b.textContent === '');
  o.yeni(); atla(o, 2799.7); o.kare(2); assert.ok(b.cl.has('show'));
  o.O.dur(); assert.ok(!b.cl.has('show'));
});
dene('salinan orumcek: ust/alt ve azaltilmis harekette cizim hatasiz; ust yanda tavandan ip, alt yanda ip yok; engel paleti', () => {
  [false, true].forEach(az => ['ust', 'alt'].forEach(yon => {
    const o = ortam(); o.azHareket = az; o.yeni(); const m = o.durum.mesafe;
    const e = { tur: 'salinan', yon: yon, x: m + 24, y: 40, w: 5, h: 6, yc: 40, gen: 3, om: 3, faz: 0 };
    o.durum.dilimler[0].engeller = [e]; o.durum.dokunulmaz = 100;
    o.log = []; o.kare(1); const l = o.log; o.log = null;
    const cx = e.x + e.w / 2, ip = l.some(c => c[0] === 'moveTo' && Math.abs(c[1][0] - cx) < 1e-9 && (c[1][1] === 0 || c[1][1] === H));
    assert.strictEqual(ip, yon === 'ust', yon + ' ip (yalniz ust yandaki orumcek tavandan asili; alt yan ipsiz)');
    assert.ok(l.filter(c => c[0] === 'ellipse').length >= 1, 'karin');
    assert.ok(Math.abs(e.y - (e.yc + e.gen * Math.sin(e.om * o.durum.t + e.faz))) < 1e-9, 'govde cekirdekle salinir');
  }));
  const k = KAYNAK.slice(KAYNAK.indexOf('function orumcekCiz'), KAYNAK.indexOf('function engelCiz'));
  assert.ok(/rk\.kenar/.test(k) && /rk\.dolgu/.test(k) && !/#[0-9A-Fa-f]{6}/.test(k), 'orumcek renkleri engel paletinden');
});

// ---- grafik kalitesi (js/kalite.js sahte): sade yol (cizSade / karanlikSadeCiz), ertelenen yeniden kurulum ----
// tam ekran ara tuval (kc / ac): ana tuvalle ayni boy; sade kurulumda 1x1
const tamTuval = o => o.tuvaller.filter(c => c.width === o.el('abTuval').width && c.height === o.el('abTuval').height && c !== o.el('abTuval'));
const birBir = o => o.tuvaller.filter(c => c.width === 1 && c.height === 1);
const cizimKaydi = (o, n) => { o.log = []; o.kare(n); const l = o.log; o.log = null; return l; };
const araTuvalCizimi = (o, l) => l.filter(c => c[0] === 'drawImage' && c[1][0] && (c[1][0].width === 1 && c[1][0].height === 1 ||
  (c[1][0].width === o.el('abTuval').width && c[1][0].height === o.el('abTuval').height))).length;
dene('dusuk kalite: sade yol tam ekran ara tuval ayirmaz (kc / ac 1x1), DPR 1; kosu, isik sonmesi ve sonuc karti hatasiz', () => {
  const o = ortam({ kalite: 'dusuk' }); o.yeni();
  assert.strictEqual(o.el('abTuval').width, 360, 'DPR 1 degil');
  assert.strictEqual(tamTuval(o).length, 0, 'tam ekran ara tuval ayrildi');
  assert.ok(birBir(o).length >= 2, 'kc / ac 1x1 degil');
  o.durum.dokunulmaz = 100;
  const l = cizimKaydi(o, 30);
  assert.ok(l.filter(c => c[0] === 'fillRect').length >= 60, 'sade karanlik dolgusu yok');
  assert.strictEqual(araTuvalCizimi(o, l), 0, 'sade yol ara tuvali ciziyor');
  o.durum.dokunulmaz = 0; o.olum(800, 5);
  const s = cizimKaydi(o, 80);                         // sonme: R kuculur, sonunda tam karanlik (karanlikSadeCiz iki dal)
  assert.strictEqual(araTuvalCizimi(o, s), 0);
  assert.ok(o.el('abSonuc').cl.has('show'), 'sonuc karti yok');
});
dene('dusuk bellek (deviceMemory 2 / bilinmiyor): tuval DPR 1,5 (ARKA_DPR), katman tuvalleri tuval cozunurlugunde (olceksiz kopya)', () => {
  for (const bellek of [2, null]) {
    const o = ortam({ kalite: 'yuksek', bellek }); o.yeni();
    assert.strictEqual(o.el('abTuval').width, 540, 'bellek ' + bellek + ': tuval 1,5x degil');
    o.durum.dokunulmaz = 100;
    // katman tuvali (yuksekligi tuval yuksekligi): olceksiz yol 9 argumanli alt dikdortgen kopya; olcekli yol 5 argumanli tam katman
    const l = cizimKaydi(o, 3), H = o.el('abTuval').height, katman = c => c[0] === 'drawImage' && c[1][0] && c[1][0].height === H;
    assert.ok(l.filter(c => katman(c) && c[1].length === 9).length > 0, 'bellek ' + bellek + ': olceksiz katman dosemesi yok');
    assert.strictEqual(l.filter(c => katman(c) && c[1].length === 5).length, 0, 'bellek ' + bellek + ': olcekli katman kopyasi');
  }
  const y = ortam({ kalite: 'yuksek', bellek: 8 }); y.yeni();
  assert.strictEqual(y.el('abTuval').width, 720, '8 GB: DPR 2 kalir');
});
dene('kalite dusukten yuksege (duraklatilmisken): hemen yeniden kurulur, tam yol ve tam ekran kc / ac geri gelir', () => {
  const o = ortam({ kalite: 'dusuk' }); o.yeni(); o.kare(5);
  o.el('abDurBtn').click(); assert.ok(o.el('abDuraklat').cl.has('show'), 'duraklamadi');
  o.kaliteDegis('yuksek');
  assert.strictEqual(o.el('abTuval').width, 720);
  assert.strictEqual(tamTuval(o).length, 2, 'kc / ac tam boy kurulmadi');
  o.el('abDevam').click(); o.durum.dokunulmaz = 100;
  assert.ok(araTuvalCizimi(o, cizimKaydi(o, 3)) >= 3, 'tam yol ara tuvali cizmiyor');
});
dene('kosu surerken kalite dususu: yeniden kurulum ertelenir (sade yol hemen), duraklamada uygulanir; bekleme ekraninda hemen', () => {
  const o = ortam({ kalite: 'yuksek' }); o.yeni(); o.kare(5); o.durum.dokunulmaz = 100;
  const n0 = o.tuvaller.length;
  o.kaliteDegis('dusuk');
  assert.strictEqual(o.tuvaller.length, n0, 'kosu ortasinda tuval kuruldu');
  assert.strictEqual(o.el('abTuval').width, 720, 'kosu ortasinda yeniden boyutlandi');
  const l = cizimKaydi(o, 3);
  assert.strictEqual(araTuvalCizimi(o, l), 0, 'sade yol hemen acilmadi');
  assert.ok(l.filter(c => c[0] === 'fillRect').length >= 6);
  o.el('abDurBtn').click();
  assert.strictEqual(o.el('abTuval').width, 360, 'duraklamada uygulanmadi');
  assert.strictEqual(o.tuvaller.slice(n0).filter(c => c.width === 720 && c.height === 1120).length, 0, 'sade kurulum tam ekran tuval ayirdi');
  o.el('abDevam').click(); assert.strictEqual(araTuvalCizimi(o, cizimKaydi(o, 3)), 0);
  const b = ortam({ kalite: 'yuksek' }); b.O.start(); b.kare(3);   // bekleme ekrani: dongu calisiyor ama kosu baslamadi
  b.kaliteDegis('dusuk'); assert.strictEqual(b.el('abTuval').width, 360, 'bekleme ekraninda ertelendi');
});
dene('kosu surerken kalite degisimi kosu sonunda (sonuc karti) ya da yeni kosuda uygulanir; tam yol kaynaklari eksik kalmaz', () => {
  const o = ortam({ kalite: 'yuksek' }); o.yeni(); o.kare(5);
  o.kaliteDegis('orta');
  assert.strictEqual(o.el('abTuval').width, 720, 'kosu ortasinda yeniden boyutlandi');
  o.durum.dokunulmaz = 100; assert.ok(araTuvalCizimi(o, cizimKaydi(o, 2)) >= 2, 'orta: tam yol devam etmeli');
  o.durum.dokunulmaz = 0; o.olum(800, 5);
  assert.strictEqual(o.el('abTuval').width, 720, 'sonme sirasinda yeniden boyutlandi');
  o.zamanlayicilariCalistir();
  assert.ok(o.el('abSonuc').cl.has('show'));
  assert.strictEqual(o.el('abTuval').width, 540, 'kosu sonunda uygulanmadi');
  assert.strictEqual(tamTuval(o).length >= 2, true);
  const y = ortam({ kalite: 'yuksek' }); y.yeni(); y.kare(5);   // yeni kosu basinda: ertelenen degisim
  y.kaliteDegis('dusuk'); y.el('abYeniden').click();
  assert.strictEqual(y.el('abTuval').width, 360, 'yeni kosuda uygulanmadi');
  y.bas(); y.kare(3); y.durum.dokunulmaz = 100; assert.strictEqual(araTuvalCizimi(y, cizimKaydi(y, 3)), 0);
});

// ---------------------------------------------------------------
// 7.1 / 7.2: acilis yazisi ve bolge secimi (kayit 'ait_suzul_bolge', ilerleme kaydina girmez)
// ---------------------------------------------------------------
console.log('7.2: acilis yazisi ve bolge secimi');
const KADEME7 = AB.AYAR.zorluk.KADEME, ANAHTAR7 = 'ait_suzul_bolge';
const kayit7 = o => (ANAHTAR7 in o.depo ? JSON.parse(o.depo[ANAHTAR7]) : undefined);
const dugme7 = (o, i) => o.el('abSecB' + i);
const secimGorunur7 = o => o.el('abSecim').hidden === false;
dene('kayit yok: secim gizli, Bolge 1 (secenek yok, mesafe 0), acilis yazisi Bolge 1; kosuda kayit yazilmaz', () => {
  const o = ortam({ depo: {} }); o.O.start();
  assert.strictEqual(secimGorunur7(o), false); assert.strictEqual(o.secenek, undefined); assert.strictEqual(o.durum.mesafe, 0);
  assert.strictEqual(o.el('abAcBolge').textContent, 'Bölge 1 · Işığı topla, karanlığa dikkat et.');
  o.bas(); o.kare(30); assert.strictEqual(o.depoYazim, 0); assert.strictEqual(kayit7(o), undefined);
});
dene('enYuksekBolge: Bolge 1 kosusunda 500 gecilince 2 yazilir (ayri anahtar); ilerleme kaydina (AppProgress) alan eklenmez', () => {
  const o = ortam({ depo: {} }); o.yeni();
  atla(o, 499.5); o.kare(3);
  assert.deepStrictEqual(kayit7(o), { v: 1, enYuksek: 2, son: 1 });
  atla(o, 1599.8); o.kare(3); assert.strictEqual(kayit7(o).enYuksek, 3);
  const yazim = o.depoYazim; atla(o, 1700); o.kare(5); assert.strictEqual(o.depoYazim, yazim, 'ayni bolgede yeniden yazilmaz');
  o.olum(2600, 30); o.kare(80);
  assert.deepStrictEqual(Object.keys(o.sb.AppProgress.atesBocegi).sort(), ['gun', 'gunJeton', 'kosu', 'rekor']);
  assert.ok(!('enYuksek' in o.sb.AppProgress) && !('suzulBolge' in o.sb.AppProgress));
});
dene('secim katmani (enYuksek 3): Bolge 1-3 acik, 4-5 kilitli (disabled, soluk sinif); son secilen vurgulu; tema cumlesi', () => {
  const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 3, son: 2 }) }, market: 'lav' }); o.O.start();
  assert.strictEqual(secimGorunur7(o), true);
  [1, 2, 3, 4, 5].forEach(i => {
    assert.strictEqual(dugme7(o, i).disabled, i > 3, 'disabled ' + i);
    assert.strictEqual(dugme7(o, i).cl.has('kilitli'), i > 3); assert.strictEqual(dugme7(o, i).cl.has('vurgu'), i === 2);
  });
  assert.strictEqual(o.el('abSecimTema').textContent, 'Lav akarken serin kal.');
  // varsayilan (son secilen) bolgeden kurulu: tuvale dokunmak Bolge 2'den baslatir
  assert.deepStrictEqual(o.secenek, AB.bolgeBaslangic(2)); assert.strictEqual(o.durum.mesafe, KADEME7[1]);
  assert.strictEqual(o.el('abAcBolge').textContent, 'Bölge 2 · Hız ve ışığın tükenişi artar.');
  o.bas(); o.kare(5); assert.ok(o.durum.t > 0 && o.durum.mesafe > KADEME7[1]);
  assert.strictEqual(kayit7(o).son, 2);
});
dene('kilitli dugme secilemez: tiklama kosuyu baslatmaz, durum / kayit degismez; acik dugme hemen o bolgeden baslatir (ek onay yok)', () => {
  const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 3, son: 1 }) } }); o.O.start();
  const d0 = o.durum, yazim = o.depoYazim;
  dugme7(o, 5).click(); dugme7(o, 4).click(); o.kare(5);
  assert.strictEqual(o.durum, d0); assert.strictEqual(o.durum.t, 0); assert.ok(o.el('abIpucu').cl.has('show'));
  assert.strictEqual(o.depoYazim, yazim); assert.strictEqual(o.durum.mesafe, 0);
  dugme7(o, 3).click();
  assert.ok(!o.el('abIpucu').cl.has('show'), 'katman kalkti');
  const d = o.durum, z = AB.zorluk(KADEME7[2]);
  assert.strictEqual(d.mesafe, KADEME7[2]); assert.strictEqual(d.puan, 0); assert.strictEqual(d.zincir, 0); assert.strictEqual(AB.carpan(d.zincir), 1);
  assert.strictEqual(d.isik, 1); assert.strictEqual(d.kademe, 3); assert.strictEqual(d.uretimEk, Math.round(0.75 * KADEME7[2]));
  assert.ok(z.hiz > AB.zorluk(0).hiz && z.sizinti > AB.zorluk(0).sizinti);
  o.kare(10); assert.ok(o.durum.t > 0); assert.deepStrictEqual(kayit7(o), { v: 1, enYuksek: 3, son: 3 });
  // kosu basladiktan sonra dugme etkisiz (gorunmez katmanda odakli kalsa bile)
  const d1 = o.durum; dugme7(o, 1).click(); o.kare(2); assert.strictEqual(o.durum, d1);
});
dene('baslangic bolgesi gecilmis sayilmaz: Bolge 3 baslangicli kosu (enYuksek 3) 3te kalir; 1600 tekrar gecilmez; 2800 gecilince 4', () => {
  const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 3, son: 3 }) } }); o.O.start();
  assert.strictEqual(o.durum.mesafe, KADEME7[2]); o.bas(); o.kare(2);
  atla(o, 2000); o.kare(20); assert.strictEqual(kayit7(o).enYuksek, 3);
  atla(o, 2799.8); o.kare(3); assert.deepStrictEqual(kayit7(o), { v: 1, enYuksek: 4, son: 3 });
  // enYuksek 4 iken Bolge 2'den baslayip 1600 / 2800 gecmek yukseltmez
  const p = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 4, son: 2 }) } }); p.yeni();
  atla(p, 1599.8); p.kare(3); atla(p, 2799.8); p.kare(3); assert.strictEqual(kayit7(p).enYuksek, 4);
  atla(p, 3999.8); p.kare(3); assert.strictEqual(kayit7(p).enYuksek, 5);
});
dene('yuksek bolgeden baslayan kosu: hemen olum = 0 odul, rekor degismez (Bolge 1 hemen olumle ayni); kazanilan puan normal rekor/esik', () => {
  const sonuc = n => {
    const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 5, son: n }) } });
    o.sb.AppProgress.atesBocegi = { rekor: 5000, kosu: 3, gun: '', gunJeton: 0 };
    o.O.start(); const m0 = o.durum.mesafe; o.bas(); o.kare(2);
    o.durum.isik = 1e-6; o.durum.dokunulmaz = 0; o.kare(90);
    return { m0, puan: o.durum.puan, toz: o.durum.toz, gold: o.goldAdd.slice(), ab: Object.assign({}, o.sb.AppProgress.atesBocegi, { gun: '' }) };
  };
  const b1 = sonuc(1);
  [2, 3, 4, 5].forEach(n => {
    const r = sonuc(n);
    assert.strictEqual(r.m0, KADEME7[n - 1]);
    assert.deepStrictEqual([r.puan, r.toz, r.gold, r.ab], [b1.puan, b1.toz, b1.gold, b1.ab], 'Bolge ' + n);
  });
  assert.deepStrictEqual(b1.gold, []); assert.strictEqual(b1.ab.rekor, 5000); assert.strictEqual(b1.ab.kosu, 4);
  // Bolge 5'ten baslayip 6000 puan (kosuda kazanilan) yapan oyuncu: rekor 6000, esik/kosu jetonu yalniz bu puandan (Bolge 1 ile ayni hesap)
  const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 5, son: 5 }) } });
  o.sb.AppProgress.atesBocegi = { rekor: 5000, kosu: 3, gun: '', gunJeton: 0 };
  o.yeni(); o.olum(6000, 40); o.kare(80);
  const bek = AB.esikOdulu(5000, 6000, AB.AYAR).jeton + AB.kosuJetonu(6000, 40, 0, AB.AYAR).jeton;
  assert.deepStrictEqual(o.goldAdd, [bek]); assert.strictEqual(o.sb.AppProgress.atesBocegi.rekor, 6000);
});
dene('kayit bozuk / eksik -> yok sayilir (Bolge 1, secim yok); son gecersizse 1; daha yeni surum (v 2) okunmaz ve ustune yazilmaz', () => {
  const kur = ham => { const o = ortam({ depo: ham === undefined ? {} : { [ANAHTAR7]: ham } }); o.O.start(); return o; };
  ['{bozuk', 'null', '[]', '5', '"x"', '{}', JSON.stringify({ enYuksek: 4 }), JSON.stringify({ v: 1, enYuksek: 7 }), JSON.stringify({ v: 1, enYuksek: 2.5 }),
   JSON.stringify({ v: 1, enYuksek: 0 }), JSON.stringify({ v: 1, enYuksek: '3' }), JSON.stringify({ v: '1', enYuksek: 3 })].forEach(h => {
    const o = kur(h);
    assert.strictEqual(secimGorunur7(o), false, h); assert.strictEqual(o.durum.mesafe, 0, h);
  });
  [[{ v: 1, enYuksek: 3, son: 5 }, 1], [{ v: 1, enYuksek: 3, son: 0 }, 1], [{ v: 1, enYuksek: 3 }, 1], [{ v: 1, enYuksek: 3, son: 3 }, 3]].forEach(([k, son]) => {
    const o = kur(JSON.stringify(k));
    assert.strictEqual(secimGorunur7(o), true); assert.strictEqual(o.durum.mesafe, KADEME7[son - 1], JSON.stringify(k));
  });
  // bozuk kayit ilk ilerlemede gecerli bicimle yazilir
  const b = kur('{bozuk'); b.bas(); atla(b, 499.5); b.kare(3); assert.deepStrictEqual(kayit7(b), { v: 1, enYuksek: 2, son: 1 });
  // daha yeni surum: dokunulmaz
  const ham = JSON.stringify({ v: 2, enYuksek: 5, son: 4, ek: 'x' }), y = kur(ham);
  assert.strictEqual(secimGorunur7(y), false); y.bas(); atla(y, 499.5); y.kare(3); atla(y, 1599.8); y.kare(3);
  assert.strictEqual(y.depo[ANAHTAR7], ham);
});
dene('turetme yok: kayit yokken rekor ne olursa olsun (puan; mesafe saklanmiyor) enYuksek 1', () => {
  const o = ortam({ depo: {} }); o.sb.AppProgress.atesBocegi = { rekor: 999999, kosu: 500, gun: '', gunJeton: 0 }; o.O.start();
  assert.strictEqual(secimGorunur7(o), false); assert.strictEqual(o.durum.mesafe, 0); assert.strictEqual(kayit7(o), undefined);
});
dene('depo yok (AppStore / localStorage yok): oturum bellegi; secim ve enYuksek oturumda calisir, hata yok', () => {
  const o = ortam(); o.yeni(); atla(o, 499.5); o.kare(3); o.olum(100, 1); o.kare(80);
  o.O.start(); assert.strictEqual(secimGorunur7(o), true); assert.strictEqual(dugme7(o, 2).disabled, false); assert.strictEqual(dugme7(o, 3).disabled, true);
});
dene('sifirla: bellekteki bolge kaydi bosalir (anahtari core.js siler: kaynakta Store.del)', () => {
  const o = ortam(); o.yeni(); atla(o, 499.5); o.kare(3); o.O.sifirla(); o.O.start();
  assert.strictEqual(secimGorunur7(o), false);
  const core = fs.readFileSync(path.join(__dirname, '..', 'js', 'core.js'), 'utf8');
  assert.ok(/Store\.del\('ait_progress'\);\s*\n\s*Store\.del\('ait_suzul_bolge'\);/.test(core), 'core.js sifirlamasi bolge anahtarini silmiyor');
});
dene('tema cumleleri: 9 tema + varsayilan, her biri <= 6 kelime; bilinmeyen tema varsayilana duser', () => {
  const ids = ['varsayilan', 'toprak', 'buz', 'kumsal', 'murekkep', 'kiraz', 'sedef', 'cini', 'vitray', 'lav'], gor = {};
  ids.concat(['yok-boyle']).forEach(id => {
    const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 2, son: 1 }) }, market: id }); o.O.start();
    gor[id] = o.el('abSecimTema').textContent;
  });
  ids.forEach(id => { assert.ok(gor[id] && gor[id].split(/\s+/).length <= 6, id + ': ' + gor[id]); });
  assert.strictEqual(new Set(ids.map(id => gor[id])).size, ids.length, 'cumleler farkli');
  assert.strictEqual(gor['yok-boyle'], gor.varsayilan);
  const katalog = fs.readFileSync(path.join(__dirname, '..', 'js', 'marketKatalog.js'), 'utf8');
  const temalar = Array.from(katalog.matchAll(/\bid: '([a-z]+)', ad: '[^']+', nadirlik:/g)).map(m => m[1]);
  assert.deepStrictEqual(temalar.sort(), ids.slice().sort(), 'katalogdaki temalar');
});
dene('acilis yazilari: 5 bolge metni; Bolge 3 metninde "örümcek ve çekirge"; bolge secilince yazi o bolgenin', () => {
  for (let n = 1; n <= 5; n++) {
    const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 5, son: n }) } }); o.O.start();
    const t = o.el('abAcBolge').textContent;
    assert.ok(t.indexOf('Bölge ' + n + ' · ') === 0 && t.length < 60, t);
    if (n === 3) assert.ok(/örümcek ve çekirge/i.test(t), t);
  }
});
dene('dugme secimi katman yazisini / vurguyu gunceller; kosu baslayinca dugmeler odak almaz (tabIndex -1), yeni kosuda geri gelir (0)', () => {
  const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 4, son: 1 }) } }); o.O.start();
  [1, 2, 3, 4, 5].forEach(i => assert.strictEqual(dugme7(o, i).tabIndex, 0));
  dugme7(o, 4).click();
  assert.ok(o.el('abAcBolge').textContent.indexOf('Bölge 4 · ') === 0); assert.ok(dugme7(o, 4).cl.has('vurgu') && !dugme7(o, 1).cl.has('vurgu'));
  [1, 2, 3, 4, 5].forEach(i => assert.strictEqual(dugme7(o, i).tabIndex, -1, 'kosuda ' + i));
  o.O.start(); [1, 2, 3, 4, 5].forEach(i => assert.strictEqual(dugme7(o, i).tabIndex, 0, 'yeni kosu ' + i));
});
dene('Bolge 1 secimi eski kosuyla ayni: oyunOlustur yalniz tohumla (secenek yok); ikinci sans / sonuc akisi degismez', () => {
  const o = ortam({ depo: { [ANAHTAR7]: JSON.stringify({ v: 1, enYuksek: 4, son: 3 }) } }); o.O.start();
  dugme7(o, 1).click(); assert.strictEqual(o.secenek, undefined); assert.strictEqual(o.durum.mesafe, 0); assert.strictEqual(o.durum.uretimEk, undefined);
  o.kare(5); o.olum(500, 12); o.kare(80); assert.ok(o.el('abSonuc').cl.has('show')); assert.strictEqual(o.goldAdd.length, 1);
});

console.log(gecti + ' deneme gecti');
