// admobTest.js — js/reklam.js YEREL saglayicisi (gercek AdMob eklentisi baglantisi) DOM'suz, cihazsiz dener.
// Calistirma:  node tools/admobTest.js
// vm baglaminda js/reklamAyar.js + js/reklam.js gercek dosyalardan yuklenir; Capacitor yerel uygulamasi
// (isNativePlatform true) ve @capacitor-community/admob eklentisi SAHTEDIR (yontemler + addListener/olay yayma).
// Saat ve zamanlayicilar sahtedir: Date.now, setTimeout, clearTimeout ayni sanal saati kullanir (saat.ilerle).
// Sinir: gercek Android SDK davranisi (olay sirasi, WebView gorunurluk olaylari) burada varsayimdir; olay sirasi
// node_modules/@capacitor-community/admob android RewardedAdShowCallback.java'dan alinmistir.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const oku = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8');

const denemeler = [];
function dene(ad, fn) { denemeler.push([ad, fn]); }
const SN = 1000, DK = 60 * SN;
const mikro = () => new Promise(r => setImmediate(r));
const kopya = x => JSON.parse(JSON.stringify(x === undefined ? null : x));

const TEST_ODULLU = 'ca-app-pub-3940256099942544/5224354917';
const TEST_GECIS = 'ca-app-pub-3940256099942544/1033173712';

// ---- sahte saat + zamanlayicilar ----
function saatKur() {
  const s = { t: new Date(2026, 11, 7, 10, 0).getTime(), kuyruk: [], sira: 0 };
  class SahteDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(s.t); }
    static now() { return s.t; }
  }
  s.Date = SahteDate;
  s.setTimeout = (fn, ms) => { const id = ++s.sira; s.kuyruk.push({ id, t: s.t + Math.max(0, Number(ms) || 0), fn }); return id; };
  s.clearTimeout = id => { s.kuyruk = s.kuyruk.filter(k => k.id !== id); };
  // ms kadar ilerle; arada vadesi gelen zamanlayicilar sirayla calisir, her adimda mikro gorevler bosaltilir
  s.ilerle = async ms => {
    const hedef = s.t + ms;
    for (;;) {
      await mikro();
      s.kuyruk.sort((a, b) => a.t - b.t || a.id - b.id);
      const k = s.kuyruk[0];
      if (!k || k.t > hedef) break;
      s.kuyruk.shift();
      s.t = k.t;
      k.fn();
    }
    s.t = hedef;
    await mikro(); await mikro();
  };
  return s;
}

// ---- sahte eklenti ----
// davranis[ad]: function(arg) -> Promise. Tanimsizsa cagri ASILI kalir (e.acik[ad] ile cozulur).
function eklentiYap(o) {
  o = o || {};
  const e = { cagrilar: [], dinle: {}, acik: {} };
  e.riza = Object.assign({ status: 'NOT_REQUIRED', isConsentFormAvailable: false, canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }, o.riza || {});
  e.formSonrasi = Object.assign({ status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }, o.formSonrasi || {});
  e.davranis = Object.assign({
    requestConsentInfo: () => Promise.resolve(Object.assign({}, e.riza)),
    showConsentForm: () => Promise.resolve(Object.assign({}, e.formSonrasi)),
    showPrivacyOptionsForm: () => Promise.resolve(),
    initialize: () => Promise.resolve(),
    prepareRewardVideoAd: a => Promise.resolve({ adUnitId: a.adId }),
    prepareInterstitial: a => Promise.resolve({ adUnitId: a.adId })
    // showRewardVideoAd / showInterstitial: asili (test cozer)
  }, o.davranis || {});
  ['requestConsentInfo', 'showConsentForm', 'showPrivacyOptionsForm', 'initialize', 'prepareRewardVideoAd',
    'prepareInterstitial', 'showRewardVideoAd', 'showInterstitial'].forEach(ad => {
    e[ad] = function (arg) {
      e.cagrilar.push({ ad, arg: kopya(arg) });
      const d = e.davranis[ad];
      if (typeof d === 'function') return d(arg);
      return new Promise((coz, red) => { e.acik[ad] = { coz, red }; });
    };
  });
  e.addListener = (ad, fn) => { (e.dinle[ad] = e.dinle[ad] || []).push(fn); return { remove() {} }; };
  e.yay = (ad, veri) => (e.dinle[ad] || []).forEach(f => f(veri || {}));
  e.say = ad => e.cagrilar.filter(c => c.ad === ad).length;
  e.son = ad => { const l = e.cagrilar.filter(c => c.ad === ad); return l.length ? l[l.length - 1].arg : undefined; };
  return e;
}

// ---- sahte belge / pencere olaylari ----
function olayHedefi(nesne) {
  const dinle = {};
  nesne.addEventListener = (t, f) => { (dinle[t] = dinle[t] || []).push(f); };
  nesne.removeEventListener = (t, f) => { dinle[t] = (dinle[t] || []).filter(x => x !== f); };
  nesne.yay = t => (dinle[t] || []).slice().forEach(f => f({ type: t }));
  return nesne;
}
function belgeYap() {
  const ogeler = {};
  const d = olayHedefi({ visibilityState: 'visible', hidden: false });
  d.getElementById = id => ogeler[id] || null;
  d.querySelector = () => null;
  d.ogeEkle = (id, oz) => { ogeler[id] = olayHedefi(Object.assign({ id }, oz || {})); return ogeler[id]; };
  d.gizle = () => { d.visibilityState = 'hidden'; d.hidden = true; d.yay('visibilitychange'); };
  d.goster = () => { d.visibilityState = 'visible'; d.hidden = false; d.yay('visibilitychange'); };
  // index.html Ayarlar > Hakkinda satiri
  d.ogeEkle('reklamGizlilikSatir', { hidden: true });
  d.ogeEkle('reklamGizlilikBtn', {});
  d.ogeler = ogeler;
  return d;
}

// o: { eklenti, capacitor (ozel), release, yerel (varsayilan true), search, konum, navigator }
function kur(o) {
  o = o || {};
  const saat = saatKur();
  const ek = o.eklenti === undefined ? eklentiYap(o.ekAyar) : o.eklenti;
  const doc = belgeYap();
  const win = olayHedefi({
    location: Object.assign({ protocol: 'https:', hostname: 'localhost' }, o.konum || {}, { search: o.search || '' }),
    AppStore: { get: (k, d) => d, set() {} }
  });
  if (o.intro !== undefined) win.AppIntro = { bitti: o.intro };   // js/intro.js: false = acilis animasyonu suruyor
  if (o.capacitor) win.Capacitor = o.capacitor(ek);
  else if (o.yerel !== false) win.Capacitor = { isNativePlatform: () => true, Plugins: ek ? { AdMob: ek } : {} };
  win.document = doc;
  const ctx = { window: win, document: doc, console, Date: saat.Date, setTimeout: saat.setTimeout, clearTimeout: saat.clearTimeout,
    setInterval: () => 0, clearInterval() {}, Promise };
  if (o.navigator) { ctx.navigator = o.navigator; win.navigator = o.navigator; }   // { onLine } (yoksa tanimsiz)
  vm.createContext(ctx);
  let ayar = oku('reklamAyar.js');
  assert.ok(ayar.indexOf('var REKLAM_TEST = false;') >= 0, 'depoda REKLAM_TEST false olmali');
  // depoda REKLAM_TEST = false (uretim); test modu senaryolari bayragi yalniz yuklenen kopyada acar
  if (!o.release) ayar = ayar.replace('var REKLAM_TEST = false;', 'var REKLAM_TEST = true;');
  vm.runInContext(ayar + '\n' + oku('reklam.js'), ctx);
  return { R: win.Reklam, A: win.ReklamAyar, win, doc, saat, ek };
}

// Baslatma bitene kadar (mikro gorevler) bekler
async function bekle(k) { await k.saat.ilerle(0); }

// Gecis kurallarini saglar: 4 bolum + 3 dk
function gecisUygun(k) {
  for (let b = 10; b < 14; b++) k.R.bolumTamamlandi({ oyun: 'kacis', bolum: b });
  k.saat.t += 4 * DK;
}

// =================================================================
denemeler.push(['admob: riza + baslatma']);

dene('riza gerekli: requestConsentInfo -> showConsentForm -> initialize (PG, test bayraklari) -> on yukleme', async () => {
  const k = kur({ ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false } } });
  assert.strictEqual(k.R._saglayici(), 'yerel');
  await bekle(k);
  const sira = k.ek.cagrilar.map(c => c.ad);
  assert.deepStrictEqual(sira.slice(0, 3), ['requestConsentInfo', 'showConsentForm', 'initialize']);
  assert.deepStrictEqual(k.ek.son('requestConsentInfo'), { tagForUnderAgeOfConsent: false });
  assert.deepStrictEqual(k.ek.son('initialize'), { initializeForTesting: true, testingDevices: [], tagForChildDirectedTreatment: false,
    tagForUnderAgeOfConsent: false, maxAdContentRating: 'ParentalGuidance' });
  assert.deepStrictEqual(k.ek.son('prepareRewardVideoAd'), { adId: TEST_ODULLU, isTesting: true });
  assert.deepStrictEqual(k.ek.son('prepareInterstitial'), { adId: TEST_GECIS, isTesting: true });
  assert.strictEqual(k.R._admob().durum, 'tamam');
  assert.strictEqual(k.R.dugmeDurumu('ikinci_sans'), 'hazir');
  assert.strictEqual(k.R.hazirMi('gecis'), true);
});

dene('acilis animasyonu (intro) suruyorken: requestConsentInfo hemen baslar, rizaFormu intro bitince GOSTERILIR', async () => {
  const k = kur({ intro: false, ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false } } });
  await bekle(k);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1, 'UMP baslatmasi intro beklememeli');
  assert.strictEqual(k.ek.say('showConsentForm'), 0, 'form intro surerken gosterildi');
  await k.saat.ilerle(2000);
  assert.strictEqual(k.ek.say('showConsentForm'), 0, 'form intro bitmeden gosterildi (2 sn)');
  k.win.AppIntro.bitti = true; k.win.yay('intro-bitti');
  await bekle(k);
  assert.deepStrictEqual(k.ek.cagrilar.map(c => c.ad).slice(0, 3), ['requestConsentInfo', 'showConsentForm', 'initialize']);
  assert.strictEqual(k.R._admob().durum, 'tamam');
});

dene('intro takilirsa (olay gelmez) 4,5 sn sonra rizaFormu yine de gosterilir: riza akisi kilitlenmez', async () => {
  const k = kur({ intro: false, ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false } } });
  await bekle(k);
  await k.saat.ilerle(4400);
  assert.strictEqual(k.ek.say('showConsentForm'), 0);
  await k.saat.ilerle(200);
  assert.strictEqual(k.ek.say('showConsentForm'), 1);
  assert.strictEqual(k.R._admob().durum, 'tamam');
});

dene('intro yoksa ya da bitmisse rizaFormu beklemeden gosterilir', async () => {
  for (const intro of [undefined, true]) {
    const k = kur({ intro, ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false } } });
    await bekle(k);
    assert.strictEqual(k.ek.say('showConsentForm'), 1, 'intro=' + intro);
  }
});

dene('riza gerekmedi: form yok, initialize var; npa hic gonderilmez', async () => {
  const k = kur();
  await bekle(k);
  assert.strictEqual(k.ek.say('showConsentForm'), 0);
  assert.strictEqual(k.ek.say('initialize'), 1);
  k.ek.cagrilar.forEach(c => assert.ok(!(c.arg && 'npa' in c.arg), c.ad + ' npa gonderdi'));
  assert.strictEqual(k.R.hazirMi('altin_x2'), true);
});

dene('riza REQUIRED ama form yok: form cagrilmaz, canRequestAds false -> yukleme yok', async () => {
  const k = kur({ ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: false, canRequestAds: false } } });
  await bekle(k);
  assert.strictEqual(k.ek.say('showConsentForm'), 0);
  assert.strictEqual(k.ek.say('initialize'), 0);
  assert.strictEqual(k.R._admob().durum, 'izinYok');
});

dene('canRequestAds false (form sonrasi): initialize ve yukleme yok, yoklama da yukleme baslatmaz, oyun calisir', async () => {
  const k = kur({ ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false },
    formSonrasi: { status: 'REQUIRED', canRequestAds: false } } });
  await bekle(k);
  assert.strictEqual(k.ek.say('initialize'), 0);
  for (let i = 0; i < 5; i++) { assert.strictEqual(k.R.dugmeDurumu('ipucu_joker'), 'pasif'); assert.strictEqual(k.R.hazirMi('gecis'), false); }
  await k.saat.ilerle(10 * DK);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd') + k.ek.say('prepareInterstitial'), 0);
  assert.deepStrictEqual(kopya(await k.R.odulluGoster('ikinci_sans')), { odul: false });
  assert.strictEqual(k.R.acikMi(), false);
});

dene('requestConsentInfo hata: initialize yok, birimler hazir degil, istisna yok; online olayinda yeniden deneme', async () => {
  let basarisiz = true;
  const k = kur({ ekAyar: { davranis: { requestConsentInfo: () => basarisiz ? Promise.reject(new Error('cevrimdisi')) :
    Promise.resolve({ status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }) } } });
  await bekle(k);
  assert.strictEqual(k.R._admob().durum, 'hata');
  assert.strictEqual(k.ek.say('initialize'), 0);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), false);
  assert.strictEqual(k.R.dugmeDurumu('ikinci_sans'), 'pasif');
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 0);
  assert.deepStrictEqual(kopya(await k.R.odulluGoster('ikinci_sans')), { odul: false });
  assert.strictEqual((await k.R.gecisGoster({ oyun: 'kacis', bolum: 9 })).gosterildi, false);
  basarisiz = false;
  k.win.yay('online');
  await bekle(k);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 2);
  assert.strictEqual(k.ek.say('initialize'), 1);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
  k.win.yay('online');   // basarili: yeniden deneme yok
  await bekle(k);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 2);
});

// Haklar (3) bittikten sonra 'online' olayi oturumda yalniz BIR ek deneme verir: toplam 3 + 1.
dene('yeniden deneme sinirli: online + gorunur olunca en cok 3 kez, haklar bitince online ile yalniz 1 ek', async () => {
  const k = kur({ ekAyar: { davranis: { requestConsentInfo: () => Promise.reject(new Error('cevrimdisi')) } } });
  await bekle(k);
  for (let i = 0; i < 2; i++) { k.doc.gizle(); k.doc.goster(); await bekle(k); }
  k.doc.gizle(); k.doc.goster(); await bekle(k);              // 3. hak
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1 + 3);
  k.doc.gizle(); k.doc.goster(); await bekle(k);              // haklar bitti: gorunur ek vermez
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1 + 3);
  for (let i = 0; i < 4; i++) { k.win.yay('online'); await bekle(k); k.doc.gizle(); k.doc.goster(); await bekle(k); }
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1 + 3 + 1);
  assert.strictEqual(k.R._admob().yenidenDeneme, 4);
});

dene('cevrimdisi (navigator.onLine false): gorunur olaylari deneme yapmaz, hak harcamaz; online olunca dener ve baslar', async () => {
  const nav = { onLine: false };
  let basarisiz = true;
  const k = kur({ navigator: nav, ekAyar: { davranis: { requestConsentInfo: () => basarisiz ? Promise.reject(new Error('cevrimdisi')) :
    Promise.resolve({ status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }) } } });
  await bekle(k);
  assert.strictEqual(k.R._admob().durum, 'hata');
  for (let i = 0; i < 6; i++) { k.doc.gizle(); k.doc.goster(); await bekle(k); }
  k.win.yay('online'); await bekle(k);                          // olay geldi ama onLine hala false
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1, 'cevrimdisiyken denendi');
  assert.strictEqual(k.R._admob().yenidenDeneme, 0, 'cevrimdisiyken hak harcandi');
  nav.onLine = true; basarisiz = false;
  k.win.yay('online'); await bekle(k);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 2);
  assert.strictEqual(k.R._admob().yenidenDeneme, 1);
  assert.strictEqual(k.R._admob().durum, 'tamam');
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
});

dene('haklar bitti (cevrimici hatalar), sonra cevrimdisi -> online: online ek deneme yapar ve baslar; sonrasi yeniden deneme yok', async () => {
  const nav = { onLine: true };
  let basarisiz = true;
  const k = kur({ navigator: nav, ekAyar: { davranis: { requestConsentInfo: () => basarisiz ? Promise.reject(new Error('sunucu')) :
    Promise.resolve({ status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED' }) } } });
  await bekle(k);
  for (let i = 0; i < 5; i++) { k.doc.gizle(); k.doc.goster(); await bekle(k); }
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1 + 3);
  nav.onLine = false;
  k.doc.gizle(); k.doc.goster(); await bekle(k);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1 + 3);
  nav.onLine = true; basarisiz = false;
  k.win.yay('online'); await bekle(k);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1 + 3 + 1, 'online haklar bitse de bir kez denemeli');
  assert.strictEqual(k.R._admob().durum, 'tamam');
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
  k.win.yay('online'); k.doc.gizle(); k.doc.goster(); await bekle(k);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 1 + 3 + 1, 'basarili: yeniden deneme yok');
});

dene('requestConsentInfo / initialize hic donmez: 30 sn zaman asimi -> hata, gorunur olunca yeniden', async () => {
  const k = kur({ ekAyar: { davranis: { requestConsentInfo: undefined } } });   // asili
  await bekle(k);
  assert.strictEqual(k.R._admob().durum, 'calisiyor');
  await k.saat.ilerle(29 * SN);
  assert.strictEqual(k.R._admob().durum, 'calisiyor');
  await k.saat.ilerle(1 * SN);
  assert.strictEqual(k.R._admob().durum, 'hata');
  // gec cevap durumu bozmaz
  k.ek.acik.requestConsentInfo.coz({ status: 'NOT_REQUIRED', canRequestAds: true });
  await bekle(k);
  assert.strictEqual(k.ek.say('initialize'), 0);
  // initialize asili
  k.ek.davranis.requestConsentInfo = () => Promise.resolve({ status: 'NOT_REQUIRED', canRequestAds: true });
  k.ek.davranis.initialize = undefined;
  k.doc.gizle(); k.doc.goster();
  await bekle(k);
  assert.strictEqual(k.ek.say('initialize'), 1);
  await k.saat.ilerle(30 * SN);
  assert.strictEqual(k.R._admob().durum, 'hata');
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 0);
});

dene('riza formu hata verirse: reklam yok, yeniden denenebilir (hata)', async () => {
  const k = kur({ ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false },
    davranis: { showConsentForm: () => Promise.reject(new Error('form yuklenemedi')) } } });
  await bekle(k);
  assert.strictEqual(k.R._admob().durum, 'hata');
  assert.strictEqual(k.ek.say('initialize'), 0);
});

dene('riza formu hic donmez: zaman asimi yok, oyun etkilenmez (birimler pasif)', async () => {
  const k = kur({ ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false },
    davranis: { showConsentForm: undefined } } });
  await bekle(k);
  await k.saat.ilerle(10 * DK);
  assert.strictEqual(k.R._admob().durum, 'calisiyor');
  assert.strictEqual(k.R.dugmeDurumu('ikinci_sans'), 'pasif');
  k.ek.acik.showConsentForm.coz({ status: 'OBTAINED', canRequestAds: true });
  await bekle(k);
  assert.strictEqual(k.ek.say('initialize'), 1);
  assert.strictEqual(k.R.dugmeDurumu('ikinci_sans'), 'hazir');
});

dene('REKLAM_TEST=false: gercek birim kimlikleri, isTesting false, initializeForTesting false', async () => {
  const k = kur({ release: true });
  await bekle(k);
  assert.strictEqual(k.ek.son('initialize').initializeForTesting, false);
  assert.strictEqual(k.ek.son('initialize').maxAdContentRating, 'ParentalGuidance');
  assert.deepStrictEqual(k.ek.son('prepareRewardVideoAd'), { adId: 'ca-app-pub-2250901316269310/3715164437', isTesting: false });
  assert.deepStrictEqual(k.ek.son('prepareInterstitial'), { adId: 'ca-app-pub-2250901316269310/5223687222', isTesting: false });
  // gosterilince yuva o kimlikle yeniden yuklenir; bos yuvayi isteyen birim kendi kimligiyle yukler
  const p = k.R.odulluGoster('ikinci_sans');
  await bekle(k);
  assert.deepStrictEqual(k.ek.son('showRewardVideoAd'), { adId: 'ca-app-pub-2250901316269310/3715164437' });
  k.ek.yay('onRewardedVideoAdShowed'); k.ek.yay('onRewardedVideoAdDismissed');
  assert.deepStrictEqual(kopya(await p), { odul: false });
  k.ek.davranis.prepareRewardVideoAd = undefined;   // yeniden yukleme asili kalsin
  await k.saat.ilerle(2 * SN);
  assert.strictEqual(k.ek.son('prepareRewardVideoAd').adId, 'ca-app-pub-2250901316269310/3715164437');
});

dene('REKLAM_TEST=false: bos yuvayi ilk isteyen birim kendi gercek kimligiyle yukler', async () => {
  const k = kur({ release: true, ekAyar: { davranis: { prepareRewardVideoAd: () => Promise.reject(new Error('dolgu yok')) } } });
  await bekle(k);
  k.ek.davranis.prepareRewardVideoAd = a => Promise.resolve({ adUnitId: a.adId });
  await k.saat.ilerle(30 * SN);   // geri cekilme bitince son istenen kimlikle (ipucu_joker)
  assert.strictEqual(k.ek.son('prepareRewardVideoAd').adId, 'ca-app-pub-2250901316269310/3715164437');
});

dene('eklenti yok / registerPlugin istisna / Plugins okunamaz: cokme yok, destek var, birimler pasif', async () => {
  const durumlar = [
    () => ({ isNativePlatform: () => true }),
    () => ({ isNativePlatform: () => true, Plugins: {}, registerPlugin() { throw new Error('yok'); } }),
    () => { const c = { isNativePlatform: () => true }; Object.defineProperty(c, 'Plugins', { get() { throw new Error('x'); } }); return c; },
    () => ({ isNativePlatform: () => true, Plugins: { AdMob: {} }, registerPlugin: () => null }),
    () => ({ isNativePlatform: () => true, Plugins: { AdMob: { requestConsentInfo() { throw new Error('senkron'); } } } })
  ];
  for (const cap of durumlar) {
    const k = kur({ eklenti: null, capacitor: cap });
    await bekle(k);
    assert.strictEqual(k.R._saglayici(), 'yerel');
    assert.strictEqual(k.R.destekleniyor(), true);
    assert.strictEqual(k.R.dugmeDurumu('ikinci_sans'), 'pasif');
    assert.deepStrictEqual(kopya(await k.R.odulluGoster('ikinci_sans')), { odul: false });
    assert.strictEqual((await k.R.gecisGoster({ oyun: 'kacis', bolum: 9 })).gosterildi, false);
    assert.strictEqual(k.R.acikMi(), false);
    assert.strictEqual(k.R.gizlilikSecenekleriGerekli(), false);
    assert.strictEqual(k.doc.ogeler.reklamGizlilikSatir.hidden, true);
  }
});

dene('registerPlugin yolu: Plugins.AdMob yoksa registerPlugin(\'AdMob\') kullanilir', async () => {
  let istenen = null;
  const k = kur({ capacitor: ek => ({ isNativePlatform: () => true, Plugins: {}, registerPlugin: ad => { istenen = ad; return ek; } }) });
  await bekle(k);
  assert.strictEqual(istenen, 'AdMob');
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
});

// =================================================================
denemeler.push(['admob: odullu']);

async function hazirKur(o) { const k = kur(o); await bekle(k); assert.strictEqual(k.R.hazirMi('ikinci_sans'), true); return k; }

dene('tam izleme (Showed, Reward, show resolve, Dismissed) -> {odul:true}; mesgul temiz; 2 sn sonra yeniden on yukleme', async () => {
  const k = await hazirKur();
  const p = k.R.odulluGoster('ikinci_sans');
  await bekle(k);
  assert.strictEqual(k.R.acikMi(), true);
  assert.deepStrictEqual(k.ek.son('showRewardVideoAd'), { adId: TEST_ODULLU });
  k.ek.yay('onRewardedVideoAdShowed');
  k.ek.yay('onRewardedVideoAdReward', { type: 'coin', amount: 1 });
  k.ek.acik.showRewardVideoAd.coz({ type: 'coin', amount: 1 });
  await bekle(k);
  assert.strictEqual(k.R.acikMi(), true, 'Dismissed gelmeden sonuc yok');
  k.ek.yay('onRewardedVideoAdDismissed');
  assert.deepStrictEqual(kopya(await p), { odul: true });
  assert.strictEqual(k.R.acikMi(), false);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), false, 'yuva bosaldi');
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 1, 'gosterimden sonraki 2 sn gecikmede hazirMi yukleme baslatmaz');
  await k.saat.ilerle(2 * SN);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 2);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
  // gec olaylar yok sayilir
  k.ek.yay('onRewardedVideoAdDismissed'); k.ek.yay('onRewardedVideoAdReward');
  assert.strictEqual(k.R.acikMi(), false);
});

dene('yalniz show promise resolve (Reward olayi yok) + Dismissed -> {odul:true}', async () => {
  const k = await hazirKur();
  const p = k.R.odulluGoster('ipucu_joker');
  await bekle(k);
  k.ek.yay('onRewardedVideoAdShowed');
  k.ek.acik.showRewardVideoAd.coz({});
  await bekle(k);
  k.ek.yay('onRewardedVideoAdDismissed');
  assert.deepStrictEqual(kopya(await p), { odul: true });
});

dene('erken kapatma (Showed, reject REWARDED_AD_CANCELLED, Dismissed) -> {odul:false}', async () => {
  const k = await hazirKur();
  const p = k.R.odulluGoster('altin_x2');
  await bekle(k);
  k.ek.yay('onRewardedVideoAdShowed');
  const e = new Error('Rewarded ad dismissed before earning a reward.'); e.code = 'REWARDED_AD_CANCELLED';
  k.ek.acik.showRewardVideoAd.red(e);
  await bekle(k);
  assert.strictEqual(k.R.acikMi(), true, 'Showed sonrasi red sonucu Dismissed bekler');
  k.ek.yay('onRewardedVideoAdDismissed');
  assert.deepStrictEqual(kopya(await p), { odul: false });
  assert.strictEqual(k.R.acikMi(), false);
});

dene('show promise ve olaylar hic gelmez -> 10 sn sonra {odul:false}, mesgul temiz, gec olaylar yok sayilir', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await k.saat.ilerle(9.9 * SN);
  assert.strictEqual(sonuc, 'bekliyor');
  assert.strictEqual(k.R.acikMi(), true);
  await k.saat.ilerle(0.1 * SN);
  assert.deepStrictEqual(kopya(sonuc), { odul: false });
  assert.strictEqual(k.R.acikMi(), false);
  k.ek.yay('onRewardedVideoAdShowed'); k.ek.yay('onRewardedVideoAdReward'); k.ek.yay('onRewardedVideoAdDismissed');
  k.ek.acik.showRewardVideoAd.coz({});
  await bekle(k);
  assert.strictEqual(k.R.acikMi(), false);
  await k.saat.ilerle(2 * SN);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true, 'yeniden yuklendi');
});

dene('Showed sonrasi 2 dk sessizlik: kesilmez; sonra Dismissed -> sonuc (odul durumuyla)', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await bekle(k);
  k.ek.yay('onRewardedVideoAdShowed');
  await k.saat.ilerle(2 * DK);
  assert.strictEqual(sonuc, 'bekliyor');
  assert.strictEqual(k.R.acikMi(), true);
  k.ek.yay('onRewardedVideoAdReward');
  k.ek.yay('onRewardedVideoAdDismissed');
  await bekle(k);
  assert.deepStrictEqual(kopya(sonuc), { odul: true });
  assert.strictEqual(k.R.acikMi(), false);
});

dene('Showed sonrasi Dismissed hic gelmez: 5 dk ust sinir o ana kadarki odul durumuyla sonuclar', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await bekle(k);
  k.ek.yay('onRewardedVideoAdShowed');
  k.ek.acik.showRewardVideoAd.coz({});
  await k.saat.ilerle(5 * DK - 1);
  assert.strictEqual(sonuc, 'bekliyor');
  await k.saat.ilerle(1);
  assert.deepStrictEqual(kopya(sonuc), { odul: true });
  assert.strictEqual(k.R.acikMi(), false);
});

// Kullanici reklamin ortasinda Home'a basip 5 dk'dan uzun disarida kaldi: ust sinir belge gizliyken sonuc
// VERMEZ (reklam etkinligi hala ustte olabilir). Donuste gelen Reward + Dismissed gecerli.
dene('Showed + gizli + 6 dk + gorunur + Reward + Dismissed -> {odul:true}; ust sinir gizliyken kesmez', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await bekle(k);
  k.ek.yay('onRewardedVideoAdShowed');
  await k.saat.ilerle(30 * SN);
  k.doc.gizle();                       // Home: uygulama (ve reklam) arka planda
  await k.saat.ilerle(6 * DK);
  assert.strictEqual(sonuc, 'bekliyor', 'ust sinir gizliyken sonuc verdi');
  assert.strictEqual(k.R.acikMi(), true, 'mesgul erken temizlendi');
  k.doc.goster();                      // geri dondu, reklam kaldigi yerden
  await k.saat.ilerle(2 * SN);
  assert.strictEqual(sonuc, 'bekliyor');
  k.ek.yay('onRewardedVideoAdReward');
  k.ek.yay('onRewardedVideoAdDismissed');
  await bekle(k);
  assert.deepStrictEqual(kopya(sonuc), { odul: true });
  assert.strictEqual(k.R.acikMi(), false);
});

dene('Showed + gizli + 6 dk + gorunur, Dismissed hic gelmez -> emniyet agi 5 sn sonra o ana kadarki odul durumuyla', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await bekle(k);
  k.ek.yay('onRewardedVideoAdShowed');
  k.doc.gizle();
  await k.saat.ilerle(6 * DK);
  assert.strictEqual(sonuc, 'bekliyor');
  k.doc.goster();
  await k.saat.ilerle(4.9 * SN);
  assert.strictEqual(sonuc, 'bekliyor');
  await k.saat.ilerle(0.1 * SN);
  assert.deepStrictEqual(kopya(sonuc), { odul: false }, 'odul gelmedi');
  assert.strictEqual(k.R.acikMi(), false);
});

dene('Showed + gorunur kalir + 5 dk -> ust sinir sonuclar (mevcut davranis; odul gelmediyse false)', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await bekle(k);
  k.ek.yay('onRewardedVideoAdShowed');
  await k.saat.ilerle(5 * DK - 1);
  assert.strictEqual(sonuc, 'bekliyor');
  assert.strictEqual(k.R.acikMi(), true);
  await k.saat.ilerle(1);
  assert.deepStrictEqual(kopya(sonuc), { odul: false });
  assert.strictEqual(k.R.acikMi(), false);
  k.ek.yay('onRewardedVideoAdReward'); k.ek.yay('onRewardedVideoAdDismissed');   // gec olaylar yok sayilir
  await bekle(k);
  assert.deepStrictEqual(kopya(sonuc), { odul: false });
});

dene('emniyet agi: arka plan -> on plan (visibilitychange) + 5 sn -> odul durumuyla sonuc', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await bekle(k);
  k.doc.gizle();                       // reklam etkinligi uygulamayi ortuyor
  k.ek.yay('onRewardedVideoAdShowed');
  k.ek.yay('onRewardedVideoAdReward');
  await k.saat.ilerle(30 * SN);
  k.doc.goster();                      // Dismissed gelmeden on plana donuldu
  await k.saat.ilerle(4.9 * SN);
  assert.strictEqual(sonuc, 'bekliyor');
  await k.saat.ilerle(0.1 * SN);
  assert.deepStrictEqual(kopya(sonuc), { odul: true });
  assert.strictEqual(k.R.acikMi(), false);
});

dene('emniyet agi: arka plan gorulmeden gelen focus / visible sonucu kesmez; tekrar gizlenince sayac iptal', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await bekle(k);
  k.ek.yay('onRewardedVideoAdShowed');
  k.win.yay('focus'); k.doc.goster();  // arka plan yok
  await k.saat.ilerle(60 * SN);
  assert.strictEqual(sonuc, 'bekliyor');
  k.win.yay('blur');
  k.win.yay('focus');                  // on plan: 5 sn sayaci basladi
  await k.saat.ilerle(3 * SN);
  k.doc.gizle();                       // yeniden gizlendi: sayac iptal
  await k.saat.ilerle(10 * SN);
  assert.strictEqual(sonuc, 'bekliyor');
  k.doc.goster();
  await k.saat.ilerle(5 * SN);
  assert.deepStrictEqual(kopya(sonuc), { odul: false }, 'odul gelmedi');
});

dene('Dismissed emniyet aginda once gelirse sonuc bir kez (Dismissed) verilir', async () => {
  const k = await hazirKur();
  const sonuclar = [];
  k.R.odulluGoster('ikinci_sans').then(r => sonuclar.push(r));
  await bekle(k);
  k.doc.gizle();
  k.ek.yay('onRewardedVideoAdShowed');
  k.ek.yay('onRewardedVideoAdReward');
  k.doc.goster();
  await k.saat.ilerle(1 * SN);
  k.ek.yay('onRewardedVideoAdDismissed');
  await k.saat.ilerle(10 * SN);
  assert.deepStrictEqual(kopya(sonuclar), [{ odul: true }]);
});

dene('Showed zaman asimi belge gizliyken ertelenir; on plana donuste Showed yoksa 5 sn sonra false', async () => {
  const k = await hazirKur();
  let sonuc = 'bekliyor';
  k.R.odulluGoster('ikinci_sans').then(r => { sonuc = r; });
  await bekle(k);
  k.doc.gizle();
  await k.saat.ilerle(20 * SN);
  assert.strictEqual(sonuc, 'bekliyor');
  k.doc.goster();
  await k.saat.ilerle(5 * SN);
  assert.deepStrictEqual(kopya(sonuc), { odul: false });
  assert.strictEqual(k.R.acikMi(), false);
});

dene('FailedToShow / Showed oncesi red -> {odul:false}; yuklu degilse eklenti cagrilmaz', async () => {
  const k = await hazirKur();
  let p = k.R.odulluGoster('ikinci_sans');
  await bekle(k);
  k.ek.yay('onRewardedVideoAdFailedToShow', { code: 1, message: 'x' });
  k.ek.acik.showRewardVideoAd.red(new Error('x'));
  assert.deepStrictEqual(kopya(await p), { odul: false });
  await k.saat.ilerle(2 * SN);
  p = k.R.odulluGoster('ikinci_sans');
  await bekle(k);
  k.ek.acik.showRewardVideoAd.red(new Error('No Reward Video Ad can be shown.'));
  assert.deepStrictEqual(kopya(await p), { odul: false });
  assert.strictEqual(k.R.acikMi(), false);
  // yuklenmemisken: hemen false, show cagrilmaz
  k.ek.davranis.prepareRewardVideoAd = undefined;
  await k.saat.ilerle(2 * SN);
  const n = k.ek.say('showRewardVideoAd');
  assert.deepStrictEqual(kopya(await k.R.odulluGoster('ikinci_sans')), { odul: false });
  assert.strictEqual(k.ek.say('showRewardVideoAd'), n);
});

dene('show istisna atarsa (senkron) -> {odul:false}, mesgul temiz', async () => {
  const k = await hazirKur();
  k.ek.showRewardVideoAd = () => { throw new Error('kopru'); };
  assert.deepStrictEqual(kopya(await k.R.odulluGoster('ikinci_sans')), { odul: false });
  assert.strictEqual(k.R.acikMi(), false);
});

dene('FailedToLoad: hazir degil; saniyelik yoklama ikinci yukleme baslatmaz; geri cekilme 30 sn, 60 sn, sonra basari', async () => {
  const k = kur({ ekAyar: { davranis: { prepareRewardVideoAd: () => Promise.reject(Object.assign(new Error('No fill'), { code: '3' })) } } });
  await bekle(k);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 1);
  const yokla = async sn => { for (let i = 0; i < sn; i++) { k.R.dugmeDurumu('ikinci_sans'); k.R.hazirMi('altin_x2'); await k.saat.ilerle(SN); } };
  await yokla(29);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 1, 'geri cekilme suresince yukleme yok');
  assert.strictEqual(k.R.dugmeDurumu('ikinci_sans'), 'pasif');
  await yokla(1);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 2, '30 sn sonra yeniden');
  await yokla(59);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 2);
  k.ek.davranis.prepareRewardVideoAd = a => Promise.resolve({ adUnitId: a.adId });
  await yokla(1);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 3, '60 sn sonra yeniden');
  assert.strictEqual(k.R.dugmeDurumu('ikinci_sans'), 'hazir');
  await yokla(5);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 3, 'hazirken yeni yukleme yok');
});

dene('geri cekilme en cok 5 dk', async () => {
  const k = kur({ ekAyar: { davranis: { prepareInterstitial: () => Promise.reject(new Error('no fill')) } } });
  await bekle(k);
  const anlar = [];
  let n = k.ek.say('prepareInterstitial');
  for (let i = 0; i < 40 * 60; i++) {
    await k.saat.ilerle(SN);
    if (k.ek.say('prepareInterstitial') !== n) { n = k.ek.say('prepareInterstitial'); anlar.push(k.saat.t); }
  }
  const aralik = anlar.slice(1).map((t, i) => Math.round((t - anlar[i]) / SN));
  assert.deepStrictEqual(aralik.slice(0, 5), [60, 120, 240, 300, 300]);
});

dene('yukleme hic donmez: 30 sn zaman asimi; surerken yoklama ikinci yukleme baslatmaz', async () => {
  const k = kur({ ekAyar: { davranis: { prepareRewardVideoAd: undefined } } });
  await bekle(k);
  for (let i = 0; i < 29; i++) { k.R.hazirMi('ikinci_sans'); await k.saat.ilerle(SN); }
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), 1);
  await k.saat.ilerle(SN);
  assert.strictEqual(k.R._admob().odullu, 'bos');
  k.ek.acik.prepareRewardVideoAd.coz({ adUnitId: TEST_ODULLU });   // gec cevap yok sayilir
  await bekle(k);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), false);
});

dene('yuklu reklam 50 dk sonra bayat: atilir ve yeniden yuklenir', async () => {
  const k = await hazirKur();
  await k.saat.ilerle(50 * DK + 1);
  const n = k.ek.say('prepareRewardVideoAd');
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), false);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), n + 1);
  await bekle(k);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
});

dene('reklam oynarken ikinci reklam acilmaz (Reklam katmani)', async () => {
  const k = await hazirKur();
  const p = k.R.odulluGoster('ikinci_sans');
  await bekle(k);
  assert.deepStrictEqual(kopya(await k.R.odulluGoster('ipucu_joker')), { odul: false });
  assert.strictEqual(k.ek.say('showRewardVideoAd'), 1);
  k.ek.yay('onRewardedVideoAdShowed'); k.ek.yay('onRewardedVideoAdDismissed');
  assert.deepStrictEqual(kopya(await p), { odul: false });
});

// =================================================================
denemeler.push(['admob: gecis']);

dene('gecis akisi: showInterstitial resolve + Showed + Dismissed -> {gosterildi:true}; sayac sifir; yeniden yukleme', async () => {
  const k = await hazirKur();
  gecisUygun(k);
  const p = k.R.gecisGoster({ oyun: 'kacis', bolum: 13 });
  await bekle(k);
  assert.deepStrictEqual(k.ek.son('showInterstitial'), { adId: TEST_GECIS });
  k.ek.acik.showInterstitial.coz();
  await bekle(k);
  assert.strictEqual(k.R.acikMi(), true, 'show resolve sonuc degil');
  k.ek.yay('interstitialAdShowed');
  await k.saat.ilerle(60 * SN);
  assert.strictEqual(k.R.acikMi(), true);
  k.ek.yay('interstitialAdDismissed');
  assert.deepStrictEqual(kopya(await p), { gosterildi: true, neden: '' });
  assert.strictEqual(k.R._durum().sayac, 0);
  assert.strictEqual(k.R.acikMi(), false);
  await k.saat.ilerle(2 * SN);
  assert.strictEqual(k.ek.say('prepareInterstitial'), 2);
});

dene('gecis: Showed 10 sn icinde gelmez -> {gosterildi:false, neden:hata}, sayac korunur, mesgul temiz', async () => {
  const k = await hazirKur();
  gecisUygun(k);
  const p = k.R.gecisGoster({ oyun: 'ss', bolum: 13 });
  await bekle(k);
  k.ek.acik.showInterstitial.coz();
  await k.saat.ilerle(10 * SN);
  assert.deepStrictEqual(kopya(await p), { gosterildi: false, neden: 'hata' });
  assert.strictEqual(k.R._durum().sayac, 4);
  assert.strictEqual(k.R.acikMi(), false);
});

dene('gecis: suresi dolmus reklam (AD_EXPIRED red + FailedToShow) -> false; emniyet agi -> true', async () => {
  const k = await hazirKur();
  gecisUygun(k);
  let p = k.R.gecisGoster({ oyun: 'kacis', bolum: 13 });
  await bekle(k);
  k.ek.acik.showInterstitial.red(Object.assign(new Error('Interstitial ad expired.'), { code: 'AD_EXPIRED' }));
  k.ek.yay('interstitialAdFailedToShow');
  assert.strictEqual((await p).gosterildi, false);
  await k.saat.ilerle(2 * SN);
  p = k.R.gecisGoster({ oyun: 'kacis', bolum: 13 });
  await bekle(k);
  k.ek.acik.showInterstitial.coz();
  k.win.yay('blur');
  k.ek.yay('interstitialAdShowed');
  k.win.yay('focus');
  await k.saat.ilerle(5 * SN);
  assert.deepStrictEqual(kopya(await p), { gosterildi: true, neden: '' });
});

dene('gecis yuklenemediyse: hazirDegil, show cagrilmaz', async () => {
  const k = kur({ ekAyar: { davranis: { prepareInterstitial: () => Promise.reject(new Error('no fill')) } } });
  await bekle(k);
  gecisUygun(k);
  assert.strictEqual((await k.R.gecisGoster({ oyun: 'kacis', bolum: 13 })).neden, 'hazirDegil');
  assert.strictEqual(k.ek.say('showInterstitial'), 0);
  assert.strictEqual(k.ek.say('prepareInterstitial'), 1, 'gecisGoster ikinci yukleme baslatmadi');
});

// =================================================================
denemeler.push(['admob: gizlilik secenekleri']);

dene('gizlilik satiri yalniz privacyOptionsRequirementStatus REQUIRED iken gorunur', async () => {
  for (const [st, gorunur] of [['REQUIRED', true], ['NOT_REQUIRED', false], ['UNKNOWN', false]]) {
    const k = kur({ ekAyar: { riza: { privacyOptionsRequirementStatus: st } } });
    await bekle(k);
    assert.strictEqual(k.R.gizlilikSecenekleriGerekli(), gorunur, st);
    assert.strictEqual(k.doc.ogeler.reklamGizlilikSatir.hidden, !gorunur, st);
  }
  // form sonrasi bilgi esas: riza formu REQUIRED dondurdu
  const k = kur({ ekAyar: { riza: { status: 'REQUIRED', isConsentFormAvailable: true, canRequestAds: false, privacyOptionsRequirementStatus: 'UNKNOWN' },
    formSonrasi: { privacyOptionsRequirementStatus: 'REQUIRED' } } });
  await bekle(k);
  assert.strictEqual(k.doc.ogeler.reklamGizlilikSatir.hidden, false);
});

dene('tarayici ve ?reklamTest: satira dokunulmaz (hidden), eklenti cagrilmaz', async () => {
  for (const o of [{ yerel: false }, { yerel: false, search: '?reklamTest=1', konum: { protocol: 'file:', hostname: '' } }]) {
    const k = kur(Object.assign({ ekAyar: { riza: { privacyOptionsRequirementStatus: 'REQUIRED' } } }, o));
    await bekle(k);
    assert.notStrictEqual(k.R._saglayici(), 'yerel');
    assert.strictEqual(k.doc.ogeler.reklamGizlilikSatir.hidden, true);
    assert.strictEqual(k.R.gizlilikSecenekleriGerekli(), false);
    assert.strictEqual(await k.R.gizlilikSecenekleriAc(), false);
    assert.strictEqual(k.ek.cagrilar.length, 0);
  }
});

dene('gizlilik dugmesi: showPrivacyOptionsForm -> riza yeniden okunur; izin kalkarsa reklam yuklenmez, geri gelirse yuklenir', async () => {
  const k = kur({ ekAyar: { riza: { privacyOptionsRequirementStatus: 'REQUIRED' } } });
  await bekle(k);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
  // kullanici rizayi geri cekti
  k.ek.riza = { status: 'REQUIRED', canRequestAds: false, privacyOptionsRequirementStatus: 'REQUIRED' };
  k.doc.ogeler.reklamGizlilikBtn.yay('click');
  k.doc.ogeler.reklamGizlilikBtn.yay('click');   // cift tik: tek form
  await bekle(k);
  assert.strictEqual(k.ek.say('showPrivacyOptionsForm'), 1);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 2);
  assert.strictEqual(k.R._admob().durum, 'izinYok');
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), false);
  assert.strictEqual(k.R.hazirMi('gecis'), false);
  const n = k.ek.say('prepareRewardVideoAd');
  await k.saat.ilerle(5 * DK);
  assert.strictEqual(k.ek.say('prepareRewardVideoAd'), n);
  // yeniden izin verdi
  k.ek.riza = { status: 'OBTAINED', canRequestAds: true, privacyOptionsRequirementStatus: 'REQUIRED' };
  assert.strictEqual(await k.R.gizlilikSecenekleriAc(), true);
  await bekle(k);
  assert.strictEqual(k.ek.say('initialize'), 1, 'SDK bir kez baslatilir');
  assert.strictEqual(k.R._admob().durum, 'tamam');
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
});

dene('gizlilik formu hata verse de riza yeniden okunur, istisna yok', async () => {
  const k = kur({ ekAyar: { riza: { privacyOptionsRequirementStatus: 'REQUIRED' },
    davranis: { showPrivacyOptionsForm: () => Promise.reject(new Error('form')) } } });
  await bekle(k);
  assert.strictEqual(await k.R.gizlilikSecenekleriAc(), false);
  assert.strictEqual(k.ek.say('requestConsentInfo'), 2);
  assert.strictEqual(k.R.hazirMi('ikinci_sans'), true);
});

// ---- calistir ----
// Bir deneme hic sonuclanmazsa (Promise asili kalir) olay dongusu bosalir ve node sessizce cikar:
// bunu HATA say.
let bitti = false, suanki = '';
process.on('exit', () => {
  if (bitti) return;
  console.log('  HATA ' + suanki + '\n       sonuclanmadi (asili Promise)');
  console.log('test kosusu yarida kaldi, HATA VAR');
  process.exitCode = 1;
});
(async () => {
  let gecti = 0;
  for (const [ad, fn] of denemeler) {
    if (!fn) { console.log(ad); continue; }
    suanki = ad;
    try { await fn(); gecti++; console.log('  ok  ' + ad); }
    catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.message)); process.exitCode = 1; }
  }
  bitti = true;
  console.log(gecti + '/' + denemeler.filter(d => d[1]).length + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
})();
