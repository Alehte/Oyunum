// wwwHazirlaTest.js — Capacitor paketleme denetimi: tools/wwwHazirla.js (www/ kurulumu + AdMob kimligi) ve android/ ayarlari.
// Calistirma:  node tools/wwwHazirlaTest.js        (Chrome / Android SDK gerekmez; Gradle derlemesi YAPILMAZ)
// Denenenler:
//   - betik gercekten calistirilir (cikis kodu 0); www/ beyaz listedeki dosyalari icerir, docs/tools/node_modules/android/... yok
//   - denetim eksik dosyayi yakalar (gecici kopyada bir dosya silinir; depo degismez)
//   - admob.xml: reklamAyar.js'deki REKLAM_TEST degerine gore kimlik; REKLAM_TEST=false kaynagi diske yazilmadan (vm'ye
//     degistirilmis metin verilerek) gercek kimligi uretir, cikti gecici dosyaya yazilir
//   - AndroidManifest.xml meta-data / AD_ID / INTERNET; build.gradle surum; SDK seviyeleri; simge / acilis kaynaklari
//   - MainActivity.java geri tusu isleyicisi (metin denetimi; Java derlenmez)
//   - capacitor.config.json; .gitignore hassas dosyalari dislar
// Kalici degisiklik birakmaz: admob.xml test sonunda ayni icerikte kalir (denetlenir); www/ zaten uretilen ve git'te yok.
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert'), cp = require('child_process');
const KOK = path.join(__dirname, '..');
const H = require('./wwwHazirla.js');
const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
const WWW = path.join(KOK, 'www');
const RES = 'android/app/src/main/res';

const TEST_UYGULAMA = 'ca-app-pub-3940256099942544~3347511713';
const GERCEK_UYGULAMA = 'ca-app-pub-2250901316269310~9912780818';

let gecti = 0, kaldi = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { kaldi++; console.log('  HATA ' + ad + '\n       ' + String(e && e.message || e).split('\n').join('\n       ')); }
}
function pngBoyut(dosya) {
  const b = fs.readFileSync(dosya);
  assert.strictEqual(b.toString('latin1', 1, 4), 'PNG', dosya + ' PNG degil');
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
function ayarKaynagi(test) {
  const src = oku('js/reklamAyar.js');
  assert.ok(/var REKLAM_TEST = (true|false);/.test(src), 'reklamAyar.js: REKLAM_TEST satiri bulunamadi');
  return src.replace(/var REKLAM_TEST = (true|false);/, 'var REKLAM_TEST = ' + test + ';');
}

console.log('wwwHazirla: www kurulumu, AdMob kimligi, android ayarlari');
const admobYol = path.join(KOK, H.ADMOB_XML);
const admobOnce = fs.existsSync(admobYol) ? fs.readFileSync(admobYol, 'utf8') : null;

let calisma;
dene('betik calisir (node tools/wwwHazirla.js), cikis kodu 0', () => {
  calisma = cp.spawnSync(process.execPath, [path.join(KOK, 'tools', 'wwwHazirla.js')], { cwd: KOK, encoding: 'utf8' });
  assert.strictEqual(calisma.status, 0, 'cikis ' + calisma.status + '\n' + calisma.stdout + calisma.stderr);
  assert.ok(/www: \d+ dosya kopyalandi/.test(calisma.stdout), calisma.stdout);
});

dene('www: beklenen dosyalar var (index/gizlilik/style/manifest/sw, ikonlar, js/fonts/img, oyun dosyalari)', () => {
  ['index.html', 'gizlilik.html', 'style.css', 'manifest.json', 'sw.js',
    'launchericon-48x48.png', 'launchericon-192x192.png', 'launchericon-maskable-512x512.png',
    'js/core.js', 'js/reklamAyar.js', 'js/reklam.js', 'fonts/fredoka-latin.woff2', 'css/jetonlar.css']
    .forEach(f => assert.ok(fs.existsSync(path.join(WWW, f)), 'www/' + f + ' yok'));
  H.oyunDosyalari(oku('js/core.js')).forEach(f => assert.ok(fs.existsSync(path.join(WWW, f)), 'www/' + f + ' (OYUN_DOSYALARI) yok'));
  // kaynak dizinlerin tamami ayni icerikle
  ['js', 'img', 'fonts'].forEach(d => fs.readdirSync(path.join(KOK, d)).forEach(a => {
    assert.ok(fs.readFileSync(path.join(KOK, d, a)).equals(fs.readFileSync(path.join(WWW, d, a))), 'www/' + d + '/' + a + ' farkli');
  }));
  const d = H.denetle(WWW);
  assert.deepStrictEqual(d.eksik, []);
  assert.ok(d.beklenen.size >= 50, 'denetlenen referans az: ' + d.beklenen.size);
});

dene('www: depo / gelistirme dosyalari yok (docs, tools, node_modules, android, .git, .claude, .github, .well-known, *.md, package*.json)', () => {
  const ust = fs.readdirSync(WWW);
  ['docs', 'tools', 'node_modules', 'android', '.git', '.claude', '.github', '.well-known', 'www',
    'package.json', 'package-lock.json', 'capacitor.config.json', '.gitignore']
    .forEach(a => assert.ok(ust.indexOf(a) < 0, 'www/' + a + ' olmamali'));
  const gez = d => fs.readdirSync(d).forEach(a => {
    const t = path.join(d, a);
    if (fs.statSync(t).isDirectory()) gez(t);
    else assert.ok(!/\.md$/i.test(a), 'www icinde .md: ' + path.relative(WWW, t));
  });
  gez(WWW);
  assert.deepStrictEqual(ust.filter(a => fs.statSync(path.join(WWW, a)).isDirectory()).sort(), ['css', 'fonts', 'img', 'js']);
});

dene('denetim: www kopyasinda eksik dosya yakalanir (index.html referansi, OYUN_DOSYALARI, sw.js listesi)', () => {
  const gecici = fs.mkdtempSync(path.join(os.tmpdir(), 'wwwHazirlaTest-'));
  try {
    fs.cpSync(WWW, gecici, { recursive: true });
    fs.rmSync(path.join(gecici, 'js', 'kacis.js'));          // OYUN_DOSYALARI + sw.js OYUNLAR
    fs.rmSync(path.join(gecici, 'js', 'market.js'));         // index.html <script src>
    fs.rmSync(path.join(gecici, 'img', 'joker-sise.webp'));  // yalniz sw.js OYUNLAR
    // harf farki: Android varlik okuyucusu buyuk/kucuk harf duyarli
    fs.renameSync(path.join(gecici, 'img', 'jeton.webp'), path.join(gecici, 'img', 'Jeton.webp'));
    const e = H.denetle(gecici).eksik.map(s => s.split(' ')[0]);
    assert.deepStrictEqual(e, ['img/jeton.webp', 'img/joker-sise.webp', 'js/kacis.js', 'js/market.js']);
  } finally { fs.rmSync(gecici, { recursive: true, force: true }); }
});

dene('admob.xml: depodaki REKLAM_TEST degerine gore kimlik (true -> Google test uygulama kimligi)', () => {
  const simdiki = H.admobIdOku();
  const xml = fs.readFileSync(admobYol, 'utf8');
  assert.strictEqual(simdiki.id, simdiki.test ? TEST_UYGULAMA : GERCEK_UYGULAMA);
  assert.ok(xml.indexOf('<string name="admob_app_id" translatable="false">' + simdiki.id + '</string>') >= 0, xml);
  if (simdiki.test) assert.ok(xml.indexOf(GERCEK_UYGULAMA) < 0, 'test modunda gercek kimlik admob.xml icinde');
  assert.ok(calisma.stdout.indexOf((simdiki.test ? 'TEST' : 'GERCEK') + ' uygulama kimligi ' + simdiki.id) >= 0, calisma.stdout);
});

dene('admob kimligi: REKLAM_TEST=true / false kaynagi (diske yazmadan) test / gercek kimligi uretir; cikti gecici dosyada', () => {
  const t = H.admobIdOku(ayarKaynagi(true));
  assert.deepStrictEqual(t, { id: TEST_UYGULAMA, test: true });
  const g = H.admobIdOku(ayarKaynagi(false));
  assert.deepStrictEqual(g, { id: GERCEK_UYGULAMA, test: false });
  const gecici = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wwwHazirlaTest-')), 'admob.xml');
  try {
    const r = H.admobYaz({ ayarKaynagi: ayarKaynagi(false), hedef: gecici });
    assert.strictEqual(r.id, GERCEK_UYGULAMA);
    const xml = fs.readFileSync(gecici, 'utf8');
    assert.ok(xml.indexOf('>' + GERCEK_UYGULAMA + '</string>') >= 0, xml);
    assert.ok(xml.indexOf(TEST_UYGULAMA) < 0);
    assert.ok(/GERCEK/.test(xml));
  } finally { fs.rmSync(path.dirname(gecici), { recursive: true, force: true }); }
});

dene('admob kimligi: gecersiz / XML kiran deger reddedilir', () => {
  const src = ayarKaynagi(false).replace(GERCEK_UYGULAMA, 'ca-app-pub-1</string><x>~1');
  assert.throws(() => H.admobIdOku(src), /gecersiz AdMob uygulama kimligi/);
  assert.throws(() => H.admobXml('YAPISTIR_ID', false), /gecersiz/);
  assert.throws(() => H.admobIdOku('window.Baska = 1;'), /uygulamaId bulunamadi/);
});

dene('admob.xml: test kalici degisiklik birakmadi (betik oncesiyle ayni icerik)', () => {
  assert.ok(admobOnce !== null, 'test oncesi admob.xml yoktu (once npx cap add android + npm run hazirla)');
  assert.strictEqual(fs.readFileSync(admobYol, 'utf8'), admobOnce);
});

dene('AndroidManifest.xml: AdMob meta-data @string/admob_app_id, AD_ID ve INTERNET izinleri, etiket @string/app_name', () => {
  const m = oku('android/app/src/main/AndroidManifest.xml');
  assert.ok(/<meta-data\s+android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"\s+android:value="@string\/admob_app_id"\s*\/>/.test(m), 'meta-data yok');
  const uygulama = /<application[\s\S]*<\/application>/.exec(m)[0];
  assert.ok(uygulama.indexOf('com.google.android.gms.ads.APPLICATION_ID') >= 0, 'meta-data <application> disinda');
  assert.ok(/<uses-permission android:name="com\.google\.android\.gms\.permission\.AD_ID"\s*\/>/.test(m), 'AD_ID izni yok');
  assert.ok(/<uses-permission android:name="android\.permission\.INTERNET"\s*\/>/.test(m), 'INTERNET izni yok');
  assert.ok(/<uses-permission android:name="android\.permission\.VIBRATE"\s*\/>/.test(m), 'VIBRATE izni yok');
  assert.ok(/<application[^>]*android:label="@string\/app_name"/.test(m), 'application label');
  assert.ok(/<string name="app_name">AllTogether<\/string>/.test(oku(RES + '/values/strings.xml')), 'app_name AllTogether degil');
  // ham kimlik manifest'e yazilmamali (tek kaynak: admob.xml)
  assert.ok(m.indexOf('ca-app-pub-') < 0, 'manifest icinde ham AdMob kimligi');
});

dene('Ayarlar alt bilgisindeki surum build.gradle versionName ile ayni; gizlilik baglantisi yayindaki sayfa', () => {
  const v = (/^\s*versionName "([^"]+)"\s*$/m.exec(oku('android/app/build.gradle')) || [])[1];
  const h = oku('index.html');
  const g = (/id="surumYazi">([^<]+)</.exec(h) || [])[1];
  assert.ok(v && g === v, 'ayarlar surumu ' + g + ', versionName ' + v);
  assert.ok(h.indexOf('id="privacyBtn" href="https://alehte.github.io/Oyunum/gizlilik.html" target="_blank" rel="noopener"') >= 0, 'gizlilik baglantisi');
  // yerel uygulamada dis adres sistem tarayicisinda acilsin: WebView'i o adrese izin veren ayar olmamali
  const cfg = JSON.parse(oku('capacitor.config.json'));
  assert.ok(!(cfg.server && (cfg.server.allowNavigation || cfg.server.url)), 'capacitor.config server.allowNavigation / url: gizlilik sayfasi WebView icinde acilir');
});

dene('build.gradle: applicationId, versionCode 7, versionName "1.0.6"; SDK: minSdk >= 26, targetSdk >= 35 (acikca bagli), compileSdk >= targetSdk', () => {
  const b = oku('android/app/build.gradle');
  assert.ok(/applicationId "com\.alehte\.allintogether"/.test(b), 'applicationId');
  assert.ok(/^\s*versionCode 7\s*$/m.test(b), 'versionCode 7 degil');
  assert.ok(/^\s*versionName "1\.0\.6"\s*$/m.test(b), 'versionName 1.0.6 degil');
  assert.ok(/^\s*targetSdkVersion rootProject\.ext\.targetSdkVersion\s*$/m.test(b), 'targetSdkVersion build.gradle defaultConfig icinde yok');
  const v = oku('android/variables.gradle');
  const sayi = ad => Number((new RegExp(ad + '\\s*=\\s*(\\d+)').exec(v) || [])[1]);
  const min = sayi('minSdkVersion'), hedef = sayi('targetSdkVersion'), derle = sayi('compileSdkVersion');
  assert.ok(min >= 26, 'minSdk ' + min);
  assert.ok(hedef >= 35, 'targetSdk ' + hedef);
  assert.ok(derle >= hedef, 'compileSdk ' + derle + ' < targetSdk ' + hedef);
});

dene('simge ve acilis: mipmap ikonlari dogru boyutta, uyarlanabilir simge inset 16.7%, Capacitor splash.png yok', () => {
  const yog = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };
  Object.keys(yog).forEach(y => {
    const d = path.join(KOK, RES, 'mipmap-' + y);
    const [eski, on] = yog[y];
    const kaynak = fs.readFileSync(path.join(KOK, 'launchericon-' + eski + 'x' + eski + '.png'));
    ['ic_launcher.png', 'ic_launcher_round.png'].forEach(a => assert.ok(fs.readFileSync(path.join(d, a)).equals(kaynak), y + '/' + a + ' launchericon kopyasi degil'));
    assert.deepStrictEqual(pngBoyut(path.join(d, 'ic_launcher_foreground.png')), [on, on], y + ' on plan boyutu');
  });
  ['ic_launcher.xml', 'ic_launcher_round.xml'].forEach(a => {
    const x = oku(RES + '/mipmap-anydpi-v26/' + a);
    assert.ok(/<inset[^>]*android:drawable="@mipmap\/ic_launcher_foreground"[^>]*android:inset="16\.7%"/.test(x), a + ' inset');
    assert.ok(/<background android:drawable="@color\/ic_launcher_background"\/>/.test(x), a + ' arka plan');
  });
  assert.ok(/<color name="ic_launcher_background">#122142<\/color>/.test(oku(RES + '/values/ic_launcher_background.xml')));
  const gez = d => fs.readdirSync(d).forEach(a => {
    const t = path.join(d, a);
    if (fs.statSync(t).isDirectory()) gez(t); else assert.ok(!/^splash\./.test(a), 'sablon splash kaldi: ' + path.relative(KOK, t));
  });
  gez(path.join(KOK, RES));
  const stil = oku(RES + '/values/styles.xml');
  assert.ok(stil.indexOf('@drawable/splash') < 0 && stil.indexOf('@drawable/acilis_arkaplan') >= 0, 'acilis temasi');
  assert.ok(/<color name="acilis_arkaplan">#0B1220<\/color>/.test(oku(RES + '/values/acilis.xml')));
  assert.ok(/<meta name="theme-color" content="#0B1220">/.test(oku('index.html')), 'index.html theme-color degismis');
});

dene('siralama.xml: kimlik js/siralamaAyar.js\'den; yer tutucu / bozuk deger 0; manifest ve gradle baglantisi', () => {
  const k = oku('js/siralamaAyar.js'), yaz = id => k.replace(/UYGULAMA_ID = '[^']*'/, "UYGULAMA_ID = '" + id + "'");
  assert.strictEqual(H.siralamaIdOku(yaz('YAPISTIR_ID')), '0');
  assert.strictEqual(H.siralamaIdOku(yaz('123456789012')), '123456789012');
  assert.strictEqual(H.siralamaIdOku(yaz('12</string>')), '0');
  assert.ok(oku('android/app/src/main/res/values/siralama.xml').indexOf('name="game_services_project_id" translatable="false">' + H.siralamaIdOku() + '<') > 0, 'siralama.xml guncel degil (npm run hazirla)');
  const m = oku('android/app/src/main/AndroidManifest.xml');
  assert.ok(/com\.google\.android\.gms\.games\.APP_ID"\s+android:value="@string\/game_services_project_id"/.test(m), 'APP_ID');
  assert.ok(/PlayGamesInitProvider"[^>]*tools:node="remove"/.test(m), 'SDK kimlik bosken de kendiliginden baslar');
  assert.ok(/android:name="\.OyunUygulama"/.test(m), 'OyunUygulama');
  assert.ok(/SUPPRESS_GAME_PROFILE_CREATION"\s+android:value="true"/.test(m), 'acilista profil ekrani');
  assert.ok(/registerPlugin\(SiralamaEklenti\.class\);[\s\S]*super\.onCreate/.test(oku('android/app/src/main/java/com/alehte/allintogether/MainActivity.java')), 'eklenti kaydi super.onCreate oncesinde olmali');
  assert.ok(/play-services-games-v2:\d+\.\d+\.\d+"/.test(oku('android/app/build.gradle')), 'surum sabit olmali');
});

dene('MainActivity.java: geri tusu WebView gecmisine bagli (canGoBack -> goBack, yoksa varsayilan cikis); yalniz metin denetimi, derleme YOK', () => {
  const m = oku('android/app/src/main/java/com/alehte/allintogether/MainActivity.java');
  ['android.os.Bundle', 'android.webkit.WebView', 'androidx.activity.OnBackPressedCallback', 'com.getcapacitor.BridgeActivity']
    .forEach(i => assert.ok(new RegExp('^import ' + i.replace(/\./g, '\\.') + ';\\s*$', 'm').test(m), 'import ' + i + ' yok'));
  assert.ok(/class MainActivity extends BridgeActivity\b/.test(m), 'MainActivity BridgeActivity\'den turemiyor');
  const govde = (/void onCreate\(Bundle savedInstanceState\)\s*\{([\s\S]*)\n\s*\}\s*\n\}\s*$/.exec(m) || [])[1] || '';
  assert.ok(govde.indexOf('super.onCreate(savedInstanceState);') >= 0, 'onCreate super cagrisi yok');
  assert.ok(/getOnBackPressedDispatcher\(\)\.addCallback\(this,\s*new OnBackPressedCallback\(true\)/.test(govde), 'onCreate icinde geri tusu isleyicisi yok');
  assert.ok(govde.indexOf('super.onCreate') < govde.indexOf('addCallback'), 'isleyici super.onCreate oncesinde');
  assert.ok(/public void handleOnBackPressed\(\)/.test(govde), 'handleOnBackPressed yok');
  assert.ok(/getBridge\(\)\s*!=\s*null\s*\?\s*getBridge\(\)\.getWebView\(\)\s*:\s*null/.test(govde), 'kopru / WebView null denetimi yok');
  assert.ok(/webView\s*!=\s*null\s*&&\s*webView\.canGoBack\(\)/.test(govde), 'canGoBack denetimi yok');
  assert.ok(/webView\.goBack\(\);/.test(govde), 'goBack yok');
  // gecmis yoksa: isleyici gecici kapatilir, varsayilan (cikis) calisir, sonra yeniden acilir
  assert.ok(/setEnabled\(false\);\s*getOnBackPressedDispatcher\(\)\.onBackPressed\(\);\s*setEnabled\(true\);/.test(govde), 'varsayilan geri davranisina dusus yok');
});

dene('capacitor.config.json: appId / appName / webDir; server (androidScheme / hostname) YOK', () => {
  const c = JSON.parse(oku('capacitor.config.json'));
  assert.strictEqual(c.appId, 'com.alehte.allintogether');
  assert.strictEqual(c.appName, 'AllTogether');
  assert.strictEqual(c.webDir, 'www');
  assert.ok(!('server' in c), 'server ayari kokeni (localStorage) degistirir');
  const p = JSON.parse(oku('package.json'));
  assert.strictEqual(p.private, true);
  ['@capacitor/core', '@capacitor/android', '@capacitor-community/admob'].forEach(a => assert.ok(p.dependencies[a], a));
  assert.ok(p.devDependencies['@capacitor/cli'], '@capacitor/cli');
});

dene('.gitignore: hassas / uretilen dosyalar disarida, kaynaklar iceride (git check-ignore)', () => {
  const dene_ = yol => cp.spawnSync('git', ['check-ignore', '-q', '--no-index', yol], { cwd: KOK }).status;
  if (dene_('www/index.html') === null) { console.log('       (git yok, atlandi)'); return; }
  ['www/index.html', 'node_modules/x/index.js', 'yukle.jks', 'android/app/yukle.keystore', 'a.p12', 'a.pem',
    'key.properties', 'android/keystore.properties', 'signing-key-info.txt', 'app-release.aab', 'android/app/a.apk',
    'a.apk.idsig', 'android/local.properties', 'android/app/build/outputs/x', 'android/build/x', 'android/.gradle/x',
    'android/app/release/output-metadata.json', '.idea/workspace.xml', 'android/app/src/main/assets/public/index.html',
    'android/app/src/main/assets/capacitor.config.json']
    .forEach(y => assert.strictEqual(dene_(y), 0, 'dislanmali: ' + y));
  ['android/app/src/main/res/values/admob.xml', 'android/app/build.gradle', 'android/app/src/main/AndroidManifest.xml',
    'android/variables.gradle', 'package-lock.json', 'tools/wwwHazirla.js', 'android/gradle/wrapper/gradle-wrapper.jar']
    .forEach(y => assert.strictEqual(dene_(y), 1, 'dislanmamali: ' + y));
});

dene('surum: www/index.html build.gradle surumunu sabit olarak tasir; surum.json build.gradle surumunu gecmez (Play yayinindan sonra guncellenir)', () => {
  const g = oku('android/app/build.gradle');
  const kod = Number(/versionCode\s+(\d+)/.exec(g)[1]), ad = /versionName\s+"([^"]+)"/.exec(g)[1];
  assert.deepStrictEqual(JSON.parse(JSON.stringify(H.surumOku(KOK))), { versionCode: kod, versionName: ad });
  const w = fs.readFileSync(path.join(WWW, 'index.html'), 'utf8');
  assert.ok(w.indexOf('window.AppSurum=' + JSON.stringify({ versionCode: kod, versionName: ad })) >= 0, 'www/index.html AppSurum yok');
  assert.ok(w.indexOf('<!--SURUM_BILGI-->') < 0, 'isaret kalmis');
  assert.ok(oku('index.html').indexOf('<!--SURUM_BILGI-->') >= 0, 'kaynakta isaret yok');
  const sj = JSON.parse(oku('surum.json'));
  assert.ok(Number.isInteger(sj.versionCode) && sj.versionCode <= kod && typeof sj.versionName === 'string', 'surum.json build.gradle surumunu geciyor ya da bozuk');
});

console.log(gecti + '/' + (gecti + kaldi) + ' deneme gecti');
if (kaldi) process.exitCode = 1;
