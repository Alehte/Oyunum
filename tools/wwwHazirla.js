// wwwHazirla.js — Capacitor icin www/ klasorunu kurar ve AdMob uygulama kimligini Android kaynagina yazar.
// Calistirma:  node tools/wwwHazirla.js        (ya da: npm run hazirla; npm run sync bunu cap sync'ten once cagirir)
//
// 1) www/ silinir ve yeniden kurulur. YALNIZ beyaz listedeki dosyalar kopyalanir (asagida BEYAZ_LISTE):
//    index.html, gizlilik.html, style.css, manifest.json, sw.js, launchericon-*.png, js/, css/, fonts/, img/.
//    node_modules, docs, tools, .git, .claude, .github, .well-known, android, *.md kopyalanmaz (beyaz listede yoklar).
//    sw.js: yerel uygulamada kaydedilmez (index.html'deki kayit betigi Capacitor'da calismaz) ama index.html'de adi geciyor
//    ve GitHub Pages yayiniyla ayni dosya seti korunsun diye kopyalanir; 14 KB, calisma zamaninda istenmez, zararsiz.
// 2) Denetim (eksik varsa cikis kodu 1): index.html / gizlilik.html'in yerel src / href referanslari (<a href> gezinme
//    haric), style.css url(...), manifest.json ikonlari, core.js OYUN_DOSYALARI ve sw.js CEKIRDEK + OYUNLAR listelerindeki
//    her dosya www/ icinde TAM bu adla (buyuk/kucuk harf) bulunmali.
// 3) AdMob uygulama kimligi TEK YERDEN: js/reklamAyar.js vm ile calistirilir, ReklamAyar.uygulamaId() okunur
//    (REKLAM_TEST true -> Google test kimligi, false -> gercek kimlik) ve
//    android/app/src/main/res/values/admob.xml dosyasina <string name="admob_app_id"> olarak yazilir.
//    AndroidManifest.xml meta-data com.google.android.gms.ads.APPLICATION_ID bu kaynagi (@string/admob_app_id) kullanir.
//    Test / gercek gecisi YALNIZ reklamAyar.js'deki REKLAM_TEST bayragiyla yapilir; sonra npm run sync.
//    android/ yoksa (npx cap add android oncesi) bu adim atlanir, uyari verilir.
// 4) Play Games proje kimligi: js/siralamaAyar.js SiralamaAyar.uygulamaId() -> values/siralama.xml game_services_project_id
//    (yer tutucuysa "0": SDK baslatilmaz). Ayrinti: docs/SIRALAMA.md
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const KOK = path.join(__dirname, '..');
const WWW = 'www';
// Kopyalanacaklar: kokteki dosyalar (tam ad ya da desen) ve dizinler (tamami)
const BEYAZ_LISTE = {
  dosyalar: ['index.html', 'gizlilik.html', 'style.css', 'manifest.json', 'sw.js'],
  desenler: [/^launchericon-.*\.png$/],
  dizinler: ['js', 'css', 'fonts', 'img']
};
const ADMOB_XML = path.join('android', 'app', 'src', 'main', 'res', 'values', 'admob.xml');
// AdMob uygulama kimligi bicimi: ca-app-pub-<16 hane>~<10 hane>. XML'e yazilmadan once denetlenir.
const UYGULAMA_ID = /^ca-app-pub-\d{16}~\d{10}$/;

// ---------------------------------------------------------------------------------------------------------------------
// AdMob kimligi
// ---------------------------------------------------------------------------------------------------------------------

// reklamAyar.js kaynagini (metin) vm'de calistirir; { id, test } doner. Kaynak disaridan verilebilir (test icin).
function admobIdOku(kaynak) {
  if (kaynak === undefined) kaynak = fs.readFileSync(path.join(KOK, 'js', 'reklamAyar.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(kaynak, ctx, { filename: 'js/reklamAyar.js' });
  const ayar = ctx.window.ReklamAyar;
  if (!ayar || typeof ayar.uygulamaId !== 'function') throw new Error('reklamAyar.js: window.ReklamAyar.uygulamaId bulunamadi');
  const id = ayar.uygulamaId();
  if (typeof id !== 'string' || !UYGULAMA_ID.test(id)) throw new Error('reklamAyar.js: gecersiz AdMob uygulama kimligi: ' + id);
  return { id, test: ayar.REKLAM_TEST === true };
}

function admobXml(id, test) {
  if (!UYGULAMA_ID.test(id)) throw new Error('gecersiz AdMob uygulama kimligi: ' + id);
  return '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<!-- tools/wwwHazirla.js uretir (npm run hazirla / npm run sync); ELLE DUZENLEME.\n' +
    '     Kaynak: js/reklamAyar.js ReklamAyar.uygulamaId(). Test / gercek gecisi yalniz REKLAM_TEST bayragiyla.\n' +
    '     Su anki deger: ' + (test ? 'TEST (Google test uygulama kimligi)' : 'GERCEK (release)') + ' -->\n' +
    '<resources>\n' +
    '    <string name="admob_app_id" translatable="false">' + id + '</string>\n' +
    '</resources>\n';
}

// Kimligi okuyup admob.xml'e yazar. secenek: { kok, ayarKaynagi, hedef (mutlak yol; verilirse android/ denetimi yok) }
// Doner: { id, test, dosya, yazildi, atlandi }
function admobYaz(secenek) {
  secenek = secenek || {};
  const kok = secenek.kok || KOK;
  const { id, test } = admobIdOku(secenek.ayarKaynagi);
  let hedef = secenek.hedef;
  if (!hedef) {
    if (!fs.existsSync(path.join(kok, 'android'))) return { id, test, dosya: null, yazildi: false, atlandi: true };
    hedef = path.join(kok, ADMOB_XML);
  }
  const icerik = admobXml(id, test);
  const eski = fs.existsSync(hedef) ? fs.readFileSync(hedef, 'utf8') : null;
  if (eski !== icerik) {
    fs.mkdirSync(path.dirname(hedef), { recursive: true });
    fs.writeFileSync(hedef, icerik);
  }
  return { id, test, dosya: hedef, yazildi: eski !== icerik, atlandi: false };
}

// Play Games proje kimligi -> siralama.xml. Yer tutucu / gecersiz: "0" (OyunUygulama.java SDK'yi baslatmaz).
const SIRALAMA_XML = path.join('android', 'app', 'src', 'main', 'res', 'values', 'siralama.xml');
function siralamaIdOku(kaynak) {
  if (kaynak === undefined) kaynak = fs.readFileSync(path.join(KOK, 'js', 'siralamaAyar.js'), 'utf8');
  const ctx = { window: {} };
  vm.runInNewContext(kaynak, ctx, { filename: 'js/siralamaAyar.js' });
  const id = ctx.window.SiralamaAyar.uygulamaId();
  return /^\d{6,20}$/.test(id) ? id : '0';
}
function siralamaYaz(secenek) {
  secenek = secenek || {};
  const kok = secenek.kok || KOK, id = siralamaIdOku(secenek.siralamaKaynagi);
  if (!secenek.hedef && !fs.existsSync(path.join(kok, 'android'))) return { id, yazildi: false, atlandi: true };
  const hedef = secenek.hedef || path.join(kok, SIRALAMA_XML);
  const icerik = '<?xml version="1.0" encoding="utf-8"?>\n' +
    '<!-- tools/wwwHazirla.js uretir; ELLE DUZENLEME. Kaynak: js/siralamaAyar.js. 0 = siralama kapali -->\n' +
    '<resources>\n    <string name="game_services_project_id" translatable="false">' + id + '</string>\n</resources>\n';
  const eski = fs.existsSync(hedef) ? fs.readFileSync(hedef, 'utf8') : null;
  if (eski !== icerik) fs.writeFileSync(hedef, icerik);
  return { id, yazildi: eski !== icerik, atlandi: false };
}

// ---------------------------------------------------------------------------------------------------------------------
// www kopyalama
// ---------------------------------------------------------------------------------------------------------------------

function wwwKur(kok, hedefDizin) {
  const hedef = path.resolve(kok, hedefDizin);
  // Guvenlik: yalniz kokun dogrudan altindaki www silinir
  if (path.dirname(hedef) !== path.resolve(kok) || path.basename(hedef) !== WWW) throw new Error('beklenmeyen hedef: ' + hedef);
  fs.rmSync(hedef, { recursive: true, force: true });
  fs.mkdirSync(hedef);
  const kopyalanan = [];
  const kokDosyalar = fs.readdirSync(kok).filter(ad => fs.statSync(path.join(kok, ad)).isFile());
  BEYAZ_LISTE.dosyalar.forEach(ad => {
    if (kokDosyalar.indexOf(ad) < 0) throw new Error('beyaz listedeki dosya kokte yok: ' + ad);
  });
  kokDosyalar.filter(ad => BEYAZ_LISTE.dosyalar.indexOf(ad) >= 0 || BEYAZ_LISTE.desenler.some(d => d.test(ad))).forEach(ad => {
    fs.copyFileSync(path.join(kok, ad), path.join(hedef, ad));
    kopyalanan.push(ad);
  });
  BEYAZ_LISTE.dizinler.forEach(d => {
    const gez = goreli => {
      fs.mkdirSync(path.join(hedef, goreli), { recursive: true });
      fs.readdirSync(path.join(kok, goreli)).forEach(ad => {
        const g = goreli + '/' + ad;
        if (fs.statSync(path.join(kok, g)).isDirectory()) gez(g);
        else { fs.copyFileSync(path.join(kok, g), path.join(hedef, g)); kopyalanan.push(g); }
      });
    };
    if (!fs.existsSync(path.join(kok, d))) throw new Error('beyaz listedeki dizin kokte yok: ' + d);
    gez(d);
  });
  return kopyalanan.sort();
}

// ---------------------------------------------------------------------------------------------------------------------
// Denetim: beklenen her dosya www'de tam adla var mi
// ---------------------------------------------------------------------------------------------------------------------

// Buyuk/kucuk harf duyarli varlik denetimi (Windows dosya sistemi duyarsiz; Android WebView varlik okuyucusu duyarli)
function tamAdlaVar(kok, yol) {
  let dizin = kok;
  for (const parca of yol.split('/')) {
    if (!fs.existsSync(dizin) || !fs.statSync(dizin).isDirectory()) return false;
    if (fs.readdirSync(dizin).indexOf(parca) < 0) return false;
    dizin = path.join(dizin, parca);
  }
  return fs.statSync(dizin).isFile();
}

// Yerel referansi kok-goreli yola cevir; dis kaynak / data: / #id / bos ise null
const SAHTE_KOK = 'http://yerel.test/';
function yerelYol(adres, taban) {
  adres = String(adres).trim();
  if (!adres || /^(#|data:|blob:|mailto:|tel:|javascript:|about:)/i.test(adres)) return null;
  let u;
  try { u = new URL(adres, SAHTE_KOK + (taban ? taban + '/' : '')); } catch (e) { return null; }
  if (u.origin !== new URL(SAHTE_KOK).origin) return null;
  const yol = decodeURIComponent(u.pathname.slice(1));
  return yol === '' ? 'index.html' : yol;
}

function htmlReferanslari(html) {
  const temiz = html.replace(/<!--[\s\S]*?-->/g, '');
  const sonuc = [];
  const ETIKET = /<([a-zA-Z][\w-]*)\b([^>]*)>/g;
  const OZ = /\s(src|href)\s*=\s*(["'])(.*?)\2/gi;
  let m, o;
  while ((m = ETIKET.exec(temiz))) {
    const ad = m[1].toLowerCase();
    if (ad === 'a') continue;                     // gezinme baglantisi, kaynak degil
    OZ.lastIndex = 0;
    while ((o = OZ.exec(m[2]))) { const y = yerelYol(o[3]); if (y) sonuc.push(y); }
  }
  return sonuc;
}

function cssReferanslari(css) {
  const temiz = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const sonuc = [];
  const URL_ = /url\(\s*(["']?)([^"')]+)\1\s*\)/g;
  let m;
  while ((m = URL_.exec(temiz))) { const y = yerelYol(m[2]); if (y) sonuc.push(y); }
  return sonuc;
}

function oyunDosyalari(coreJs) {
  const m = /const\s+OYUN_DOSYALARI\s*=\s*\{([\s\S]*?)\n\s*\};/.exec(coreJs);
  if (!m) throw new Error('core.js: OYUN_DOSYALARI tablosu bulunamadi');
  const govde = m[1].replace(/\/\/[^\n]*/g, '');
  const sonuc = [];
  const DIZGI = /'([^']+\.js)'/g;
  let d;
  while ((d = DIZGI.exec(govde))) sonuc.push(d[1]);
  if (!sonuc.length) throw new Error('core.js: OYUN_DOSYALARI bos');
  return sonuc;
}

function swListeleri(metin) {
  const ctx = { self: { addEventListener() {} } };
  vm.runInNewContext(metin + '\nthis.__l = { CEKIRDEK: CEKIRDEK.slice(), OYUNLAR: OYUNLAR.slice() };', ctx);
  return Array.from(ctx.__l.CEKIRDEK).concat(Array.from(ctx.__l.OYUNLAR));
}

// www icinde beklenen dosyalari toplar ve denetler. Doner: { beklenen: Map(yol -> kaynaklar), eksik: [...] }
function denetle(www) {
  const oku = f => fs.readFileSync(path.join(www, f), 'utf8');
  const beklenen = new Map();
  const ekle = (yol, kaynak) => {
    if (!beklenen.has(yol)) beklenen.set(yol, []);
    beklenen.get(yol).push(kaynak);
  };
  ['index.html', 'gizlilik.html', 'style.css', 'manifest.json', 'sw.js', 'js/core.js'].forEach(f => ekle(f, 'temel'));
  ['index.html', 'gizlilik.html'].filter(f => tamAdlaVar(www, f)).forEach(f => htmlReferanslari(oku(f)).forEach(y => ekle(y, f)));
  if (tamAdlaVar(www, 'style.css')) cssReferanslari(oku('style.css')).forEach(y => ekle(y, 'style.css'));
  if (tamAdlaVar(www, 'manifest.json')) {
    const man = JSON.parse(oku('manifest.json'));
    (man.icons || []).forEach(i => { const y = yerelYol(i.src); if (y) ekle(y, 'manifest.json'); });
    if (man.start_url) { const y = yerelYol(man.start_url); if (y) ekle(y, 'manifest.json'); }
  }
  if (tamAdlaVar(www, 'js/core.js')) oyunDosyalari(oku('js/core.js')).forEach(y => ekle(y, 'core.js OYUN_DOSYALARI'));
  if (tamAdlaVar(www, 'sw.js')) swListeleri(oku('sw.js')).forEach(y => ekle(y, 'sw.js listeleri'));
  const eksik = [];
  beklenen.forEach((kaynaklar, yol) => {
    if (!tamAdlaVar(www, yol)) eksik.push(yol + '  (' + Array.from(new Set(kaynaklar)).join(', ') + ')');
  });
  return { beklenen, eksik: eksik.sort() };
}

// ---------------------------------------------------------------------------------------------------------------------

// build.gradle'daki versionCode / versionName'i okur (yoksa null). Yuklu surum bilgisi icin: @capacitor/app kurulu degil.
function surumOku(kok) {
  const g = path.join(kok, 'android', 'app', 'build.gradle');
  if (!fs.existsSync(g)) return null;
  const s = fs.readFileSync(g, 'utf8');
  const c = /versionCode\s+(\d+)/.exec(s), n = /versionName\s+"([^"]+)"/.exec(s);
  return c && n ? { versionCode: Number(c[1]), versionName: n[1] } : null;
}

// www/index.html'deki <!--SURUM_BILGI--> isaretini sabit bir betikle degistirir (yalniz www; kaynak index.html degismez).
function surumYaz(kok, wwwDizin) {
  const bilgi = surumOku(kok);
  if (!bilgi) return { atlandi: true };
  const dosya = path.join(wwwDizin, 'index.html');
  const h = fs.readFileSync(dosya, 'utf8');
  if (h.indexOf('<!--SURUM_BILGI-->') < 0) return { atlandi: true };
  fs.writeFileSync(dosya, h.replace('<!--SURUM_BILGI-->', '<script>window.AppSurum=' + JSON.stringify(bilgi) + ';</script>'));
  return Object.assign({ atlandi: false }, bilgi);
}

// Tum adimlar. Doner: { kopyalanan, beklenenSayi, eksik, admob }. Eksik varsa hata atmaz; cagiran karar verir.
function hazirla(secenek) {
  secenek = secenek || {};
  const kok = secenek.kok || KOK;
  const kopyalanan = wwwKur(kok, WWW);
  const surum = surumYaz(kok, path.join(kok, WWW));
  const d = denetle(path.join(kok, WWW));
  const admob = admobYaz({ kok, ayarKaynagi: secenek.ayarKaynagi });
  const siralama = siralamaYaz({ kok });
  return { kopyalanan, beklenenSayi: d.beklenen.size, eksik: d.eksik, admob, siralama, surum };
}

module.exports = { hazirla, surumOku, surumYaz, admobIdOku, admobXml, admobYaz, siralamaIdOku, siralamaYaz, SIRALAMA_XML, denetle, htmlReferanslari, oyunDosyalari, BEYAZ_LISTE, ADMOB_XML, UYGULAMA_ID };

if (require.main === module) {
  try {
    const r = hazirla();
    console.log('www: ' + r.kopyalanan.length + ' dosya kopyalandi; denetlenen referans: ' + r.beklenenSayi);
    if (r.admob.atlandi) {
      console.warn('UYARI: android/ yok; admob.xml yazilmadi (once: npx cap add android, sonra npm run hazirla).');
    } else {
      console.log('admob.xml: ' + (r.admob.test ? 'TEST' : 'GERCEK') + ' uygulama kimligi ' + r.admob.id +
        (r.admob.yazildi ? ' (yazildi)' : ' (degismedi)'));
    }
    if (!r.siralama.atlandi) console.log('siralama.xml: ' + (r.siralama.id === '0' ? 'KAPALI (kimlik girilmemis)' : 'proje ' + r.siralama.id));
    if (r.eksik.length) {
      console.error('HATA: www icinde eksik dosya (' + r.eksik.length + '):\n  ' + r.eksik.join('\n  '));
      process.exitCode = 1;
    }
  } catch (e) {
    console.error('HATA: ' + (e && e.stack || e));
    process.exitCode = 1;
  }
}
