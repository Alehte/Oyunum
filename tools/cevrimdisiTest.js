// cevrimdisiTest.js — cevrimdisi acilis denetimi (PWA / servis calisani, sw.js). docs/gorev-guncelleme-3.md IS 2.
// Calistirma:  node tools/cevrimdisiTest.js            (statik denetim + headless Chrome senaryolari; Chrome yoksa ATLANDI)
//              node tools/cevrimdisiTest.js --statik   (yalniz statik denetim; Chrome gerekmez)
//              node tools/cevrimdisiTest.js --eski-sw DOSYA
//                   (ilk kurulum DOSYA'daki sw.js ile yapilir, ornegin `git show HEAD:sw.js > eski.js`; guncelleme calisma
//                    kopyasindaki sw.js'e SURUM+1 ile gecer: yayindaki eski kurulumdan yeni listeye gecisi dener. Ilk kurulum
//                    GitHub Pages basligiyla (max-age=600): eski sw.js govdeyi hemen okumadigi icin no-store sunucuda takilir)
//              CEVRIMDISI_SW_IZLEME=0 ortam degiskeni: servis calisani oturumlarina baglanmaz (yalniz sayfa olaylari; karsilastirma)
//              Sure ~1,5 dk (--tur 10 ile ~1,7 dk).
//
// (a) STATIK (Chrome gerekmez): kodda referans verilen her dosya sw.js CEKIRDEK + OYUNLAR listesinde olmali, listedeki her dosya
//     referansli olmali ve diskte TAM bu adla (buyuk/kucuk harf) bulunmali. Taranan referanslar:
//       index.html / gizlilik.html : src / href / srcset (yorumlar haric; <a href> gezinme sayilir), satir ici <style> ve style="..."
//                                    icindeki url(...), satir ici <script> icindeki yol dizgileri
//       style.css                  : url(...) ve @import (yorumlar haric; data: ve #id atlanir)
//       manifest.json              : icons / screenshots / shortcuts ikonlari, start_url
//       js/*.js                    : tirnakli yol dizgileri ('js/x.js', 'img/x.webp', ...): core.js'in tembel yukledigi oyun
//                                    dosyalari (OYUN_DOSYALARI), JS'in kurdugu gorseller
//     Ayrica diskteki her varlik (kokteki html/css/js/json/gorsel/ikon, js/ img/ fonts/ ... altindaki her dosya) listede olmali
//     ya da HARIC tablosunda gerekcesiyle yazili olmali: yeni dosya eklenip listeye yazilmazsa test BASARISIZ olur. Dinamik
//     kurulan yol ('img/' + ad) denetlenemedigi icin BASARISIZ sayilir (tam yolu bir tabloya yaz). Calisma zamaninda dis
//     kaynak (http(s)://, //cdn ...) isteyen script / link / img / css url'si BASARISIZ (yerel kopyaya alin); <a href> dis
//     baglantilar kaynak degildir, yalniz raporlanir.
// (b) HEADLESS (gercek Chrome, CDP; Chrome yoksa ATLANDI): kendi yerel http sunucusu (127.0.0.1, rastgele port; servis calisani
//     GERCEKTEN sunulur). CDP portu --remote-debugging-port=0 + DevToolsActivePort (cakisma yok). Sunucu sw.js'i bellekten
//     verir (SURUM degisimi dosyaya yazilmaz) ve index.html'e bellekte <meta name="cevrimdisi-surum"> ekler: hangi onbellek
//     surumunun sayfayi verdigi boylece okunur. "Cevrimdisi" = Network.emulateNetworkConditions offline (sayfa + servis
//     calisani oturumlari) VE sunucu her baglantiyi aninda keser (gercek ag hatasi).
//       1) cevrimici ilk acilis: calisan etkin + sayfayi denetliyor, 'ait-v<N>' tam liste
//       2) cevrimdisi yeniden yukleme: ana ekran, Hedef 2048, Tempo Kup, Sirala Dur, Kacis?, Karanlikta Suzul (gercek dokunuslarla
//          kosu + isik sonmesi + sonuc), Market, gizlilik.html. Her satirda: basarisiz ag istegi (Network.loadingFailed), konsol
//          hatasi (Runtime.exceptionThrown, console.error, Log.entryAdded error; sayfa ve servis calisani), bos ekran (ekran
//          sahnede + orta nokta o ekranda + oyunun icerigi cizildi + gorseller / yazi tipi yuklendi)
//       3) guncelleme yarida: sunucu SURUM N+1 sunar, kurulum bir dosyada asili kalirken ag kesilir -> kurulum duser, 'ait-v<N+1>'
//          yazilmaz, 'ait-v<N>' tam kalir, cevrimdisi yeniden yukleme eski surumle acilir, oyunlar calisir
//       4) tam guncelleme: yeni calisan bekler (iki onbellek yan yana, eski dokunulmamis); ag gidince ACIK sayfa (gezinmeden)
//          eski surumle calisir, oyun dosyalari ilk kez eski onbellekten yuklenir; cevrimdisiyken uygulama arka plana alinir
//          (index.html 'gec' akisi) -> etkinlesir, eski onbellek silinir, sayfa kendiliginden yeniden yuklenir ve YENI surumle
//          cevrimdisi acilir
//       5) cevrimdisi ?reklamTest=1 (sahte reklam saglayicisi): butun oyunlar + Suzul ikinci sans reklami izlenir, kosu surer
//       6) yeni surum BEKLERKEN cevrimdisi yeniden yukleme ve gizlilik.html gecisi tam acilir (--tur N, varsayilan 3; her turda
//          yeni bekleyen surum). Eskiden sayfa kapanirken gelen visibilitychange(hidden) 'gec'i hemen yolluyordu: bekleyen
//          surum gezinmenin ortasinda etkinlesiyor, eski calisan durup istekler aga dusuyordu. Calisan oturumlarina bagli
//          OLMADAN olculur (DevTools'un bagli oldugu calisani Chrome durdurmaz, yaris gizlenir)
//       7) index.html yukleme bekcisi: core.js calismazsa bir kez yenilenip acilir; betik inmezse bir kez yenilenir, dongu yok
//     --yalniz-bekleyen: gelistirme icin 1. adimdan sonra dogrudan 6-7
//     Bekleme hep kosul beklemedir (Runtime.evaluate yoklamasi); sabit sure yalniz Suzul'de dokunus araligi.
'use strict';
const cp = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http'),
      vm = require('vm'), assert = require('assert');
const KOK = path.join(__dirname, '..');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ARG = process.argv.slice(2);
const YALNIZ_STATIK = ARG.indexOf('--statik') >= 0;
const ESKI_SW = ARG.indexOf('--eski-sw') >= 0 ? ARG[ARG.indexOf('--eski-sw') + 1] : null;
const TUR_SAYISI = ARG.indexOf('--tur') >= 0 ? Math.max(1, Number(ARG[ARG.indexOf('--tur') + 1]) | 0) : 3;
const YALNIZ_BEKLEYEN = ARG.indexOf('--yalniz-bekleyen') >= 0;   // gelistirme: 1. adimdan sonra dogrudan 6. adim

let gecti = 0, atlandi = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.message || e).split('\n').join('\n       ')); process.exitCode = 1; }
}
async function deneA(ad, fn) {
  try { await fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + (e && e.stack || e).split('\n').join('\n       ')); process.exitCode = 1; }
}

// =====================================================================================================================
// (a) STATIK DENETIM
// =====================================================================================================================

// Diskte olup onbellege girmeyecek dosyalar (gerekceli). Burada olmayan her varlik listede olmak zorunda.
const HARIC = {
  'sw.js': 'servis calisaninin kendisi; tarayici her guncelleme denetiminde agdan ister, onbellege konmaz',
  'fonts/LICENSE-Fredoka.txt': 'yazi tipi lisans metni; calisma zamaninda istenmez (style.css yorumunda anilir)',
  // Capacitor / npm proje dosyalari: Android paketleme icin (tools/wwwHazirla.js), web uygulamasi istemez, yayina girmez.
  // android/, www/, node_modules/ VARLIK_DIZIN'de olmadigi icin zaten taranmaz.
  'package.json': 'npm proje tanimi (Capacitor bagimliliklari, npm run hazirla / sync); calisma zamaninda istenmez',
  'package-lock.json': 'npm kilit dosyasi; calisma zamaninda istenmez',
  'img/home-bg.webp': 'ana ekran / market zemin gorseli ARTIK KULLANILMIYOR (gece izgarasi css/jetonlar.css); silme yetkisi yok, gorsel donusum son asamasinda silinecek',
  'img/susirala-bg.webp': 'Sirala Dur ekran zemin gorseli ARTIK KULLANILMIYOR (gece izgarasi + oyun rengi isigi); sw.js listesinden ve CSS kuralindan cikti, dosya elle silinecek',
  'surum.json': 'yeni surum uyarisi verisi; NETWORK-ONLY (sw.js onbellege almaz), yalniz yerel uygulama okur, cevrimdisiyken sessizce atlanir',
  'capacitor.config.json': 'Capacitor yapilandirmasi (appId, webDir); cap sync android/ icine kopyalar, sayfa istemez'
};
// Kokte varlik sayilan uzantilar (alt dizinlerde her dosya varlik sayilir)
const KOK_UZANTI = /\.(html?|css|m?js|json|webmanifest|png|webp|jpe?g|gif|svg|ico|avif|woff2?|ttf|otf|mp3|ogg|wav|m4a)$/i;
// Taranan varlik dizinleri (varsa)
const VARLIK_DIZIN = ['js', 'img', 'fonts', 'css', 'ses', 'snd', 'audio', 'icons', 'ikon'];
// JS icindeki tirnakli yol dizgisi
const JS_YOL = /(['"`])((?:\.\/)?(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.(?:js|css|html|json|webmanifest|webp|png|jpe?g|gif|svg|ico|avif|woff2?|ttf|otf|mp3|ogg|wav|m4a))\1/g;
// Dinamik yol: 'img/' + ad  ya da  `img/${ad}`
const JS_DINAMIK = new RegExp("(['\"])(?:\\./)?(?:" + VARLIK_DIZIN.join('|') + ")/[^'\"\\n]*\\1\\s*\\+|`(?:\\./)?(?:" + VARLIK_DIZIN.join('|') + ")/[^`]*\\$\\{", 'g');
const JS_HARICI = /(['"`])((?:https?:)?\/\/[^'"`\s]+)\1/g;
const ATLA = /^(#|data:|blob:|mailto:|tel:|javascript:|about:)/i;
// XML ad alani tanimlayicilari (createElementNS): adres gibi gorunur ama hic istenmez
// Ayrica js/surumUyari.js'in iki sabit adresi: surum.json (NETWORK-ONLY, onbellege girmez; yalniz yerel uygulamada) ve Play baglantisi.
const AD_ALANI = /^(https?:\/\/www\.w3\.org\/(2000\/svg|1999\/xlink|1999\/xhtml|XML\/1998\/namespace)|https:\/\/alehte\.github\.io\/Oyunum\/surum\.json|https:\/\/play\.google\.com\/store\/apps\/details\?id=com\.alehte\.allintogether)$/;

// Dosya diskte TAM bu adla (buyuk/kucuk harf dahil) var mi? Windows'ta existsSync harf duyarsiz; GitHub Pages duyarli.
function tamAdlaVar(kok, goreli) {
  let dizin = kok;
  return goreli.split('/').every(parca => {
    if (!fs.existsSync(dizin) || !fs.statSync(dizin).isDirectory()) return false;
    if (fs.readdirSync(dizin).indexOf(parca) < 0) return false;
    dizin = path.join(dizin, parca);
    return true;
  });
}

function swListeleri(metin) {
  const ctx = { self: { addEventListener() {} } };
  vm.runInNewContext(metin + '\nthis.__l = { SURUM: SURUM, CEKIRDEK: CEKIRDEK.slice(), OYUNLAR: OYUNLAR.slice() };', ctx);
  return { SURUM: ctx.__l.SURUM, CEKIRDEK: Array.from(ctx.__l.CEKIRDEK), OYUNLAR: Array.from(ctx.__l.OYUNLAR) };
}

// Referans adresini kok-goreli yola cevir. Dis kaynaksa { harici: adres }. Atlanacaksa null.
const SAHTE_KOK = 'http://yerel.test/';
function cozumle(adres, tabanDizin) {
  adres = String(adres).trim();
  if (!adres || ATLA.test(adres)) return null;
  let u;
  try { u = new URL(adres, SAHTE_KOK + (tabanDizin ? tabanDizin + '/' : '')); } catch (e) { return { harici: adres }; }
  if (u.origin !== new URL(SAHTE_KOK).origin) return { harici: adres };
  const yol = decodeURIComponent(u.pathname.slice(1));
  return { yol: yol === '' ? 'index.html' : yol };
}

function cssReferans(css, kaynak, taban, ekle) {
  css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  let m;
  const urlRe = /url\(\s*(['"]?)([^'")]+?)\1\s*\)/g;
  while ((m = urlRe.exec(css))) ekle(m[2], kaynak, taban, 'kaynak');
  const impRe = /@import\s+(['"])([^'"]+)\1/g;
  while ((m = impRe.exec(css))) ekle(m[2], kaynak, taban, 'kaynak');
}
// JS yorumlarini cikar (basit ve guvenli: emin olunamayan yerde metin KORUNUR, yani en kotu durumda fazladan referans
// sayilir, hic eksik sayilmaz). Satir bazli: satir basinda // ya da /* ... */ (cok satirli dahil) atilir; satir sonu
// yorumu yalniz //'dan once bosluk / ; ) } , varsa VE onceki kisimda ' " ` sayilari ciftse kesilir ('http://x' gibi
// dize icindeki // bozulmaz). Satir ortasinda baslayan /* */ ve sablon dizgisi icindeki satirlar oldugu gibi kalir.
function jsYorumsuz(js) {
  let blok = false;
  const ciftMi = s => ["'", '"', '`'].every(q => (s.replace(/\\./g, '').split(q).length - 1) % 2 === 0);
  return js.split('\n').map(satir => {
    let s = satir;
    if (blok) { const i = s.indexOf('*/'); if (i < 0) return ''; s = s.slice(i + 2); blok = false; }
    const t = s.trim();
    if (t.indexOf('//') === 0) return '';
    if (t.indexOf('/*') === 0) {
      const bas = s.indexOf('/*'), son = s.indexOf('*/', bas + 2);
      if (son < 0) { blok = true; return ''; }
      s = s.slice(0, bas) + s.slice(son + 2);
    }
    const re = /[\s;)},]\/\//g;
    let m;
    while ((m = re.exec(s))) { if (ciftMi(s.slice(0, m.index + 1))) return s.slice(0, m.index + 1); }
    return s;
  }).join('\n');
}
function jsReferans(js, kaynak, ekle, rapor) {
  let m;
  js = jsYorumsuz(js);
  JS_YOL.lastIndex = 0;
  while ((m = JS_YOL.exec(js))) ekle(m[2], kaynak, '', 'kaynak');        // JS'teki yol belgeye (koke) gore cozulur
  JS_DINAMIK.lastIndex = 0;
  while ((m = JS_DINAMIK.exec(js))) rapor.dinamik.push(kaynak + ': ' + m[0].slice(0, 60));
  JS_HARICI.lastIndex = 0;
  while ((m = JS_HARICI.exec(js))) if (!AD_ALANI.test(m[2])) rapor.harici.push({ kaynak, adres: m[2], tur: 'js dizgisi' });
}
function htmlReferans(html, kaynak, ekle, rapor) {
  html = html.replace(/<!--[\s\S]*?-->/g, '');
  let m;
  const etiketRe = /<([a-zA-Z][a-zA-Z0-9-]*)\b([^>]*)>/g;
  while ((m = etiketRe.exec(html))) {
    const etiket = m[1].toLowerCase(), ozellik = m[2];
    let a;
    // ozellik adi bosluktan sonra baslar: data-src / data-href (yalniz veri) eslesmez
    const ozRe = /(?:^|\s)(src|href|srcset|poster|data)\s*=\s*(["'])([^"']*)\2/gi;
    while ((a = ozRe.exec(ozellik))) {
      const ad = a[1].toLowerCase();
      const degerler = ad === 'srcset' ? a[3].split(',').map(s => s.trim().split(/\s+/)[0]) : [a[3]];
      degerler.forEach(d => ekle(d, kaynak, '', etiket === 'a' ? 'baglanti' : 'kaynak'));
    }
    const stil = /\bstyle\s*=\s*(["'])([^"']*)\1/i.exec(ozellik);
    if (stil) cssReferans(stil[2], kaynak, '', ekle);
  }
  const stilRe = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
  while ((m = stilRe.exec(html))) cssReferans(m[1], kaynak, '', ekle);
  const betikRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  while ((m = betikRe.exec(html))) if (m[1].trim()) jsReferans(m[1], kaynak + ' <script>', ekle, rapor);
}
function manifestReferans(metin, kaynak, ekle) {
  const j = JSON.parse(metin);
  const ikonlar = [].concat(j.icons || [], j.screenshots || []);
  (j.shortcuts || []).forEach(s => (s.icons || []).forEach(i => ikonlar.push(i)));
  ikonlar.forEach(i => i && i.src && ekle(i.src, kaynak, '', 'kaynak'));
  if (j.start_url) ekle(j.start_url, kaynak, '', 'baglanti');
}

// girdi: { dosyalar: { goreliYol: metin } (html / css / manifest / js), disk: [goreli yol...], liste: [...], varMi(yol) }
// Donen rapor: eksik (referansli ama listede yok), fazla (listede ama referanssiz), diskteYok (listede / referansli ama
// diskte tam adla yok), kayitsiz (diskte ama listede de HARIC'te de yok), harici (dis kaynak), dinamik, baglanti (bilgi)
const GIRIS = ['gizlilik.html'];
function denetle(girdi) {
  const rapor = { referans: new Map(), eksik: [], fazla: [], diskteYok: [], kayitsiz: [], harici: [], dinamik: [], baglanti: [], tekrar: [] };
  const ekle = (adres, kaynak, taban, tur) => {
    const c = cozumle(adres, taban);
    if (!c) return;
    if (c.harici) { (tur === 'baglanti' ? rapor.baglanti : rapor.harici).push({ kaynak, adres: c.harici, tur }); return; }
    if (!rapor.referans.has(c.yol)) rapor.referans.set(c.yol, new Set());
    rapor.referans.get(c.yol).add(kaynak);
  };
  Object.keys(girdi.dosyalar).sort().forEach(ad => {
    const metin = girdi.dosyalar[ad], taban = path.posix.dirname(ad) === '.' ? '' : path.posix.dirname(ad);
    if (/\.html?$/.test(ad)) htmlReferans(metin, ad, ekle, rapor);
    else if (/\.css$/.test(ad)) cssReferans(metin, ad, taban, ekle);
    else if (/manifest\.json$|\.webmanifest$/.test(ad)) manifestReferans(metin, ad, ekle);
    else if (/\.js$/.test(ad)) jsReferans(metin, ad, ekle, rapor);
  });
  // giris sayfalari: baska bir dosyadan baglanti almasa da listede durur. gizlilik.html'e ayarlardaki ve Play
  // kaydindaki tam adres (https://alehte.github.io/Oyunum/gizlilik.html) gider; ayni kokende cevrimdisi da acilmali.
  GIRIS.forEach(y => { if (girdi.varMi(y) && !rapor.referans.has(y)) rapor.referans.set(y, new Set(['giris sayfasi'])); });
  const liste = new Set(girdi.liste);
  if (liste.size !== girdi.liste.length) rapor.tekrar = girdi.liste.filter((y, i) => girdi.liste.indexOf(y) !== i);
  rapor.referans.forEach((kaynaklar, yol) => {
    if (HARIC[yol]) return;
    if (!liste.has(yol)) rapor.eksik.push(yol + '  (' + Array.from(kaynaklar).join(', ') + ')');
    if (!girdi.varMi(yol)) rapor.diskteYok.push(yol + '  (referans: ' + Array.from(kaynaklar).join(', ') + ')');
  });
  girdi.liste.forEach(yol => {
    if (!rapor.referans.has(yol) || HARIC[yol]) rapor.fazla.push(yol + (HARIC[yol] ? '  (HARIC: ' + HARIC[yol] + ')' : ''));
    if (!girdi.varMi(yol) && !rapor.referans.has(yol)) rapor.diskteYok.push(yol + '  (listede)');
  });
  girdi.disk.forEach(yol => { if (!liste.has(yol) && !HARIC[yol]) rapor.kayitsiz.push(yol); });
  return rapor;
}

function diskTara(kok) {
  const sonuc = [];
  fs.readdirSync(kok).forEach(ad => {
    const tam = path.join(kok, ad);
    if (fs.statSync(tam).isFile() && KOK_UZANTI.test(ad)) sonuc.push(ad);
  });
  const gez = (goreli) => {
    fs.readdirSync(path.join(kok, goreli)).forEach(ad => {
      const g = goreli + '/' + ad;
      if (fs.statSync(path.join(kok, g)).isDirectory()) gez(g); else sonuc.push(g);
    });
  };
  VARLIK_DIZIN.forEach(d => { if (fs.existsSync(path.join(kok, d)) && fs.statSync(path.join(kok, d)).isDirectory()) gez(d); });
  return sonuc.sort();
}
function gercekGirdi() {
  const oku = f => fs.readFileSync(path.join(KOK, f), 'utf8');
  const dosyalar = {};
  fs.readdirSync(KOK).filter(a => /\.html?$/.test(a)).forEach(a => { dosyalar[a] = oku(a); });
  fs.readdirSync(KOK).filter(a => /\.css$/.test(a)).forEach(a => { dosyalar[a] = oku(a); });
  ['manifest.json', 'manifest.webmanifest'].forEach(a => { if (fs.existsSync(path.join(KOK, a))) dosyalar[a] = oku(a); });
  fs.readdirSync(path.join(KOK, 'js')).filter(a => a.endsWith('.js')).forEach(a => { dosyalar['js/' + a] = oku('js/' + a); });
  if (fs.existsSync(path.join(KOK, 'css'))) fs.readdirSync(path.join(KOK, 'css')).filter(a => a.endsWith('.css')).forEach(a => { dosyalar['css/' + a] = oku('css/' + a); });
  const l = swListeleri(oku('sw.js'));
  return { dosyalar, disk: diskTara(KOK), liste: l.CEKIRDEK.concat(l.OYUNLAR), varMi: y => tamAdlaVar(KOK, y), sw: l };
}
const kopyala = g => ({ dosyalar: Object.assign({}, g.dosyalar), disk: g.disk.slice(), liste: g.liste.slice(), varMi: g.varMi });

function statikDenetim() {
  console.log('cevrimdisi: statik denetim (referanslar <-> sw.js listeleri <-> disk)');
  const g = gercekGirdi();
  const r = denetle(g);
  dene('gercek depo: referanslanan her dosya listede, listedeki her dosya referansli ve diskte tam adla, diskteki her varlik listede ya da HARIC', () => {
    const satirlar = [];
    if (r.eksik.length) satirlar.push('listede EKSIK (referansli): ' + r.eksik.join('; '));
    if (r.fazla.length) satirlar.push('listede FAZLA (referanssiz): ' + r.fazla.join('; '));
    if (r.diskteYok.length) satirlar.push('diskte tam adla YOK: ' + r.diskteYok.join('; '));
    if (r.kayitsiz.length) satirlar.push('diskte var, listede de HARIC tablosunda da yok: ' + r.kayitsiz.join(', '));
    if (r.tekrar.length) satirlar.push('listede tekrar: ' + r.tekrar.join(', '));
    assert.ok(!satirlar.length, satirlar.join('\n'));
    assert.ok(g.liste.length >= 40, 'liste beklenenden kisa: ' + g.liste.length);
  });
  dene('gercek depo: calisma zamaninda dis kaynak yok (script / link / img / css / js dizgisi), dinamik varlik yolu yok', () => {
    assert.deepStrictEqual(r.harici.map(h => h.kaynak + ': ' + h.adres), [], 'dis kaynak');
    assert.deepStrictEqual(r.dinamik, [], 'dinamik yol');
  });
  dene('gercek depo: oyun dosyalari (core.js OYUN_DOSYALARI), manifest ikonlari, yazi tipleri ve gorseller referans olarak bulundu', () => {
    ['js/atesBocegiOyun.js', 'js/efekt.js', 'js/kalite.js', 'js/reklam.js', 'js/reklamAyar.js', 'launchericon-512x512.png',
     'launchericon-maskable-512x512.png', 'fonts/fredoka-latin-ext.woff2', 'img/joker-sise.webp', 'img/jeton.webp']
      .forEach(y => assert.ok(r.referans.has(y), y + ' referans olarak bulunmadi (tarayici bozuk)'));
  });
  // Denetimin kendisi: bozuk girdiler yakalaniyor mu (ileride eklenen dosya listeye yazilmazsa test basarisiz olmali)
  dene('denetim: yeni dosya diske eklenip listeye yazilmazsa (referanssiz bile olsa) yakalanir', () => {
    const k = kopyala(g); k.disk.push('img/yeni-gorsel.webp');
    assert.deepStrictEqual(denetle(k).kayitsiz.filter(y => r.kayitsiz.indexOf(y) < 0), ['img/yeni-gorsel.webp']);
  });
  dene('denetim: koda yeni referans (js dizgisi, css url, html img) eklenip listeye yazilmazsa yakalanir', () => {
    const k = kopyala(g);
    k.dosyalar['js/yeniOyun.js'] = "var r = 'img/yeni-a.webp'; var s = \"js/yeniYardimci.js\";";
    k.dosyalar['style.css'] += '\n.x{background:url(img/yeni-b.webp)} /* url(img/yorumda.webp) */';
    k.dosyalar['index.html'] = k.dosyalar['index.html'].replace('</body>', '<img src="img/yeni-c.png"><!-- <img src="img/yorumda2.png"> --></body>');
    const taban = r.eksik.map(s => s.split('  ')[0]);
    const eksik = denetle(k).eksik.map(s => s.split('  ')[0]).filter(y => taban.indexOf(y) < 0).sort();
    assert.deepStrictEqual(eksik, ['img/yeni-a.webp', 'img/yeni-b.webp', 'img/yeni-c.png', 'js/yeniYardimci.js']);
  });
  dene('denetim: JS yorumlarindaki yollar ve data-src / data-href sayilmaz; dize icindeki // ve gercek dizgiler korunur', () => {
    const k = kopyala(g);
    k.dosyalar['js/yeniOyun.js'] = [
      "// 'img/yorum-a.webp'",
      "  /* 'img/yorum-b.webp'",
      "     'img/yorum-c.webp' */ var g1 = 'img/gercek-1.webp';",
      "var g2 = 'img/gercek-2.webp'; // 'img/yorum-d.webp'",
      "var u = 'http://yerel.test//img/x'; var g3 = 'img/gercek-3.webp';",
      "var g4 = \"a//b\" + 'img/gercek-4.webp'; // 'img/yorum-e.webp'",
      "var g5 = 'it\\'s' + 'img/gercek-5.webp';"
    ].join('\n');
    k.dosyalar['index.html'] = k.dosyalar['index.html'].replace('</body>', '<div data-src="img/veri-a.webp" data-href="img/veri-b.png"></div><img data-x="1" src="img/gercek-6.png"></body>');
    const taban = r.eksik.map(s => s.split('  ')[0]);
    const eksik = denetle(k).eksik.map(s => s.split('  ')[0]).filter(y => taban.indexOf(y) < 0).sort();
    assert.deepStrictEqual(eksik, ['img/gercek-1.webp', 'img/gercek-2.webp', 'img/gercek-3.webp', 'img/gercek-4.webp', 'img/gercek-5.webp', 'img/gercek-6.png']);
  });
  dene('denetim: listede olup diskte olmayan (ya da harfi farkli) dosya ve referanssiz liste girdisi yakalanir', () => {
    const k = kopyala(g); k.liste.push('js/yokDosya.js', 'img/Jeton.webp');
    const d = denetle(k);
    assert.ok(d.diskteYok.some(s => s.indexOf('js/yokDosya.js') === 0) && d.diskteYok.some(s => s.indexOf('img/Jeton.webp') === 0), d.diskteYok.join('; '));
    assert.ok(d.fazla.some(s => s.indexOf('js/yokDosya.js') === 0), d.fazla.join('; '));
  });
  dene('denetim: sw.js listeye girerse, dis yazi tipi / CDN ve dinamik yol yakalanir; <a href> dis baglanti kaynak sayilmaz', () => {
    const k = kopyala(g); k.liste.push('sw.js');
    k.dosyalar['style.css'] += "\n@import url(https://fonts.googleapis.com/css2?family=Fredoka);";
    k.dosyalar['index.html'] = k.dosyalar['index.html'].replace('</head>', '<script src="https://cdn.example.com/x.js"></script></head>');
    k.dosyalar['js/yeniOyun.js'] = "el.src = 'img/' + ad + '.webp'; var u = 'https://cdn.example.com/y.js';";
    const d = denetle(k);
    assert.ok(d.fazla.some(s => s.indexOf('sw.js') === 0), 'sw.js fazla sayilmadi');
    assert.deepStrictEqual(d.harici.map(h => h.adres).filter(a => !r.harici.some(h => h.adres === a)).sort(), ['https://cdn.example.com/x.js', 'https://cdn.example.com/y.js', 'https://fonts.googleapis.com/css2?family=Fredoka']);
    assert.strictEqual(d.dinamik.length, 1);
    assert.ok(r.baglanti.some(b => /docs\.github\.com/.test(b.adres)), 'gizlilik.html dis baglantisi bilgi olarak raporlanmadi');
  });
  console.log('       referans: ' + r.referans.size + ' yol, liste: ' + g.liste.length + ' (SURUM ' + g.sw.SURUM + '), disk varlik: ' + g.disk.length +
    ', HARIC: ' + Object.keys(HARIC).join(', ') + '; dis baglanti (kaynak degil): ' + r.baglanti.map(b => b.kaynak + ' ' + b.adres).join(', '));
  return g;
}

// =====================================================================================================================
// (b) HEADLESS
// =====================================================================================================================
function chromeBul() {
  return [process.env.CHROME_YOL, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome']
    .filter(Boolean).find(a => fs.existsSync(a)) || null;
}
const TUR = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp',
              '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.ico': 'image/x-icon', '.txt': 'text/plain' };
const surumYaz = (metin, s) => metin.replace(/var SURUM = '[^']*'/, "var SURUM = '" + s + "'");

// Yerel sunucu: hep dinler; `kapali` iken her istegi kaydedip (kapaliIstek) baglantiyi keser (ag yok). sw.js bellekten (swMetni), index.html'e bellekte
// surum etiketi eklenir. `tut` (RegExp) eslesen istegi yanitsiz bekletir (yarim kalan indirme), kesilince ag hatasi olur.
function sunucuKur() {
  // kapaliIstek: ag "yokken" sunucuya ulasan istekler (once kaydedilir, sonra baglanti kesilir): cevrimdisi iddialari bununla
  const s = { swMetni: null, surum: '', kapali: false, tut: null, tutulan: 0, onbellekBaslik: 'no-store', istekler: [], kapaliIstek: [],
              soketler: new Set(), srv: null, port: 0 };
  s.srv = http.createServer((istek, yanit) => {
    s.istekler.push(istek.url);
    if (s.kapali) { s.kapaliIstek.push(istek.url); istek.socket.destroy(); return; }
    let yol = decodeURIComponent(istek.url.split('?')[0]); if (yol === '/') yol = '/index.html';
    if (s.tut && s.tut.test(yol)) { s.tutulan++; return; }               // yanit yok: baglanti kesilene kadar asili
    const dosya = path.join(KOK, path.normalize(yol).replace(/^([\\/])+/, ''));
    const tip = { 'Cache-Control': s.onbellekBaslik };
    if (yol === '/sw.js') { tip['Content-Type'] = TUR['.js']; yanit.writeHead(200, tip); yanit.end(s.swMetni); return; }
    if (!dosya.startsWith(KOK) || !fs.existsSync(dosya) || fs.statSync(dosya).isDirectory()) { yanit.writeHead(404, tip); yanit.end(); return; }
    let govde = fs.readFileSync(dosya);
    if (yol === '/js/reklamAyar.js') govde = Buffer.from(govde.toString('utf8').replace('var REKLAM_TEST = false;', 'var REKLAM_TEST = true;'));  // sahte reklam modu yalniz test sunucusunda
    if (yol === '/index.html') govde = Buffer.from(govde.toString('utf8').replace('<meta charset="UTF-8">', '<meta charset="UTF-8">\n<meta name="cevrimdisi-surum" content="' + s.surum + '">'));
    tip['Content-Type'] = TUR[path.extname(dosya)] || 'application/octet-stream';
    yanit.writeHead(200, tip); yanit.end(govde);
  });
  // kapaliyken de baglanti kabul edilir (istek okunup kaydedilsin), yanit yerine kesilir
  s.srv.on('connection', so => { s.soketler.add(so); so.on('close', () => s.soketler.delete(so)); });
  s.kes = () => { s.kapali = true; s.soketler.forEach(so => so.destroy()); s.soketler.clear(); };
  s.ac = () => { s.kapali = false; };
  return s;
}

async function kosulBekle(fn, ms, aciklama) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (await fn()) return; await sleep(50); }
  throw new Error('beklenen olmadi (' + ms + ' ms): ' + aciklama);
}

// Chrome'u ac, tarayici duzeyinde CDP (flatten oturumlar). Sayfa + servis calisani oturumlarinin olaylari kaydedilir.
async function tarayiciAc(chrome, koken) {
  const dizin = fs.mkdtempSync(path.join(os.tmpdir(), 'cevrimdisi-test-')), profil = path.join(dizin, 'profil');
  const c = cp.spawn(chrome, ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profil,
    '--force-color-profile=srgb', '--no-first-run', '--no-default-browser-check', '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=Translate,OptimizationHints,MediaRouter',
    '--window-size=390,844', 'about:blank'], { stdio: 'ignore' });
  let wsAdres = null;
  await kosulBekle(() => {
    try {
      const t = fs.readFileSync(path.join(profil, 'DevToolsActivePort'), 'utf8').split(/\r?\n/);
      if (Number(t[0]) > 0 && t[1]) wsAdres = 'ws://127.0.0.1:' + Number(t[0]) + t[1];
    } catch (e) { /* henuz yazilmadi */ }
    return !!wsAdres;
  }, 20000, 'Chrome DevToolsActivePort');
  const ws = new WebSocket(wsAdres);
  await new Promise((r, h) => { ws.onopen = r; ws.onerror = () => h(new Error('CDP baglanamadi')); });
  let n = 0;
  const bek = new Map(), dinleyiciler = [];
  ws.onmessage = m => {
    const d = JSON.parse(m.data);
    if (d.id && bek.has(d.id)) { const f = bek.get(d.id); bek.delete(d.id); f(d); return; }
    if (d.method) dinleyiciler.forEach(f => { try { f(d.method, d.params || {}, d.sessionId || null); } catch (e) { console.log('       dinleyici hatasi: ' + e.message); } });
  };
  let zamanAsimi = 30000;                              // CDP komutu yanit suresi siniri (6. adimda kisaltilir)
  const gonder = (method, params, oturum) => new Promise((r, h) => {
    const id = ++n, ms = zamanAsimi, zaman = setTimeout(() => { bek.delete(id); h(new Error(method + ': yanit yok (' + ms + ' ms)')); }, ms);
    bek.set(id, d => { clearTimeout(zaman); d.error ? h(new Error(method + ': ' + JSON.stringify(d.error))) : r(d.result); });
    const msg = { id, method, params: params || {} }; if (oturum) msg.sessionId = oturum;
    ws.send(JSON.stringify(msg));
  });
  const b = { gonder, koken, olaylar: [], etiket: 'acilis', cevrimdisi: false, swOturum: new Map(), beklenenAg: [], swGunluk: [], gezinme: 0, swIzleme: true, t0: Date.now(), sayfa: null, istekAdres: new Map(), agYontemi: '' };
  const kaydet = (oturum, tur, ayrinti) => b.olaylar.push({ etiket: b.etiket, oturum: oturum === b.sayfa ? 'sayfa' : 'sw', tur, ayrinti });
  const sn = () => ((Date.now() - b.t0) / 1000).toFixed(1) + 's ';
  // Calisan oturumu: olaylar kaydedilir, cevrimdisiyse ag kapatilir; "hata ayiklayici bekliyor" durumunda kalmasin diye surdurulur
  const swOturumKur = async (hedefId, oturumId) => {
    b.swOturum.set(hedefId, oturumId);
    await Promise.all(['Runtime.enable', 'Log.enable', 'Network.enable'].map(y => gonder(y, {}, oturumId).catch(() => {})));
    if (b.cevrimdisi) await agKos(b, oturumId, true).catch(() => {});
    await gonder('Runtime.runIfWaitingForDebugger', {}, oturumId).catch(() => {});
  };
  dinleyiciler.push((yontem, p, oturum) => {
    if (yontem === 'Target.targetCreated' || yontem === 'Target.targetInfoChanged') {
      const t = p.targetInfo;
      if (t.type !== 'service_worker' || t.url.indexOf(koken) !== 0) return;
      if (yontem === 'Target.targetCreated') b.swGunluk.push(sn() + 'olustu ' + t.targetId.slice(0, 6));
      if (process.env.CEVRIMDISI_SW_IZLEME === '0' || !b.swIzleme || t.attached || b.swOturum.has(t.targetId)) return;
      b.swOturum.set(t.targetId, null);
      gonder('Target.attachToTarget', { targetId: t.targetId, flatten: true })
        .then(r => swOturumKur(t.targetId, r.sessionId)).catch(() => b.swOturum.delete(t.targetId));
      return;
    }
    if (yontem === 'Target.attachedToTarget') {            // kendiliginden baglanan (ya da baglantisi yenilenen) calisan
      const t = p.targetInfo;
      if (t.type === 'service_worker' && !b.swIzleme) { gonder('Target.detachFromTarget', { sessionId: p.sessionId }).catch(() => {}); return; }
      if (t.type === 'service_worker') {
        b.swGunluk.push(sn() + 'baglandi ' + t.targetId.slice(0, 6) + (p.waitingForDebugger ? ' (bekliyordu)' : ''));
        if (b.swOturum.get(t.targetId) !== p.sessionId) swOturumKur(t.targetId, p.sessionId).catch(() => {});
      }
      return;
    }
    if (yontem === 'Target.targetDestroyed') { if (b.swOturum.has(p.targetId)) b.swGunluk.push(((Date.now() - b.t0) / 1000).toFixed(1) + 's bitti ' + p.targetId.slice(0, 6)); return; }
    if (yontem === 'Target.detachedFromTarget') { b.swOturum.forEach((o, k) => { if (o === p.sessionId) b.swOturum.delete(k); }); return; }
    if (!oturum) return;
    if (yontem === 'Page.frameNavigated' && oturum === b.sayfa && !p.frame.parentId) b.gezinme++;
    if (yontem === 'Fetch.requestPaused' && oturum === b.sayfa) { if (b.fetchDurdu) b.fetchDurdu(p); else gonder('Fetch.continueRequest', { requestId: p.requestId }, oturum).catch(() => {}); return; }
    if (yontem === 'Page.javascriptDialogOpening') { kaydet(oturum, 'konsol', 'pencere: ' + p.type + ' ' + p.message); return; }
    if (yontem === 'Network.requestWillBeSent') b.istekAdres.set(oturum + ':' + p.requestId, p.request.url);
    else if (yontem === 'Network.loadingFailed') {
      if (p.canceled || /ERR_ABORTED/.test(p.errorText || '')) return;     // gezinmede iptal edilen istek hata degil
      const adres = b.istekAdres.get(oturum + ':' + p.requestId) || '?';
      // sw.js digerSayfa: gizlilik.html once ag, yoksa onbellek (tasarim geregi). Calisanin kendi ag denemesi cevrimdisiyken
      // duser, sayfa onbellekten gelir: kullaniciya yansiyan hata degil (sayfa oturumunda ayni adres duserse sayilir).
      if (oturum !== b.sayfa && b.cevrimdisi && /\/gizlilik\.html(\?|$)/.test(adres)) { b.beklenenAg.push(adres); return; }
      kaydet(oturum, 'istek', adres + ' ' + p.errorText);
    } else if (yontem === 'Runtime.exceptionThrown') {
      const e = p.exceptionDetails || {};
      kaydet(oturum, 'konsol', 'istisna: ' + ((e.exception && e.exception.description) || e.text || '').slice(0, 300));
    } else if (yontem === 'Runtime.consoleAPICalled' && (p.type === 'error' || p.type === 'assert')) {
      kaydet(oturum, 'konsol', 'console.' + p.type + ': ' + (p.args || []).map(a => a.value !== undefined ? a.value : a.description).join(' ').slice(0, 300));
    } else if (yontem === 'Log.entryAdded' && p.entry && p.entry.level === 'error') {
      kaydet(oturum, 'konsol', 'log: ' + p.entry.text + (p.entry.url ? ' ' + p.entry.url : ''));
    }
  });
  await gonder('Target.setDiscoverTargets', { discover: true });
  const hedef = (await gonder('Target.getTargets')).targetInfos.find(t => t.type === 'page');
  b.sayfa = (await gonder('Target.attachToTarget', { targetId: hedef.targetId, flatten: true })).sessionId;
  const S = (y, p) => gonder(y, p, b.sayfa);
  for (const y of ['Page.enable', 'Runtime.enable', 'Log.enable', 'Network.enable']) await S(y);
  await S('Page.addScriptToEvaluateOnNewDocument', { source: ENJEKTE });
  await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  b.S = S;
  b.deger = async ifade => {
    const r = await S('Runtime.evaluate', { expression: ifade, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(ifade.slice(0, 100) + ' -> ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
    return r.result.value;
  };
  // kosul bekle: ifade sayfada (await kullanabilir) dogru olana kadar; gezinme sirasindaki baglam hatalari "henuz degil" sayilir
  b.bekle = async (ifade, ms, aciklama) => {
    let son = '';
    try {
      await kosulBekle(async () => {
        try { return !!(await b.deger('(async function(){ return !!(' + ifade + '); })()')); } catch (e) { son = e.message; return false; }
      }, ms || 15000, aciklama || ifade);
    } catch (e) { throw new Error(e.message + (son ? '\n       son hata: ' + son : '')); }
  };
  b.git = async adres => {
    await b.deger('window.__eski = 1, 1').catch(() => {});
    await S('Page.navigate', { url: adres });
    await b.bekle('!window.__eski && document.readyState === "complete"', 20000, 'yeni belge yuklendi: ' + adres);
  };
  b.kapat = async () => {
    try { ws.close(); } catch (e) { /* kapali */ }
    try { c.kill(); } catch (e) { /* kapali */ }
    await sleep(400);
    try { fs.rmSync(dizin, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) { /* gecici */ }
  };
  b.zamanAsimiAyarla = ms => { zamanAsimi = ms; };
  // Calisan oturumlarini ac / kapat. DevTools'un bagli oldugu calisani Chrome durdurmaz: gezinme yarisi bagliyken olusmaz,
  // 6. adim bu yuzden bagsiz olcer (ag kesintisi yine gercek: sunucu baglantiyi keser).
  b.swIzlemeAyarla = async acik => {
    b.swIzleme = acik;
    if (acik) return;
    for (const [k, o] of Array.from(b.swOturum.entries())) { b.swOturum.delete(k); if (o) await gonder('Target.detachFromTarget', { sessionId: o }).catch(() => {}); }
  };
  b.surum = (await gonder('Browser.getVersion')).product;
  return b;
}

// Ag kesme / acma (bir oturumda). emulateNetworkConditions yoksa daha yeni adlar denenir.
async function agKos(b, oturum, cevrimdisi) {
  const p = { offline: cevrimdisi, latency: 0, downloadThroughput: -1, uploadThroughput: -1 };
  try { await b.gonder('Network.emulateNetworkConditions', p, oturum); b.agYontemi = 'Network.emulateNetworkConditions'; return; } catch (e) { /* yeni Chrome */ }
  await b.gonder('Network.emulateNetworkConditionsByRule', { offline: cevrimdisi, matchedNetworkConditions: [{ urlPattern: '', latency: 0, downloadThroughput: -1, uploadThroughput: -1 }] }, oturum);
  b.agYontemi = 'Network.emulateNetworkConditionsByRule';
}
async function ag(b, srv, acik) {
  b.cevrimdisi = !acik;
  if (acik) srv.ac(); else srv.kes();
  await agKos(b, b.sayfa, !acik);
  for (const o of b.swOturum.values()) if (o) await agKos(b, o, !acik).catch(() => {});
}

// Sayfa betiklerinden once: Suzul cekirdeginin durumu window.__durum'da (oyunOlustur sarilir, argumanlar aynen gecer)
const ENJEKTE = `(function(){ var ab; Object.defineProperty(window, 'AtesBocegi', { configurable: true, get: function(){ return ab; }, set: function(v){
  ab = v; var o = v && v.oyunOlustur; if (typeof o === 'function') v.oyunOlustur = function(){ window.__durum = o.apply(this, arguments); return window.__durum; }; } });
  // 7. adim: sessionStorage.__bekciBoz '1' = yalniz bekci yenilemesinden ONCEKI belgede, '2' = her belgede core.js'in
  // window.AppEkran atamasi etkisiz (core.js calismamis gibi). Ayar yoksa hicbir sey yapmaz.
  try { var bz = sessionStorage.getItem('__bekciBoz');
    if (bz === '2' || (bz === '1' && sessionStorage.getItem('ait_yukle_yeniden') !== '1'))
      Object.defineProperty(window, 'AppEkran', { configurable: true, get: function(){ return undefined; }, set: function(){} });
  } catch (e) { /* sessionStorage yok */ }
})();`;

const ONBELLEK = `(async function(){
  var adlar = (await caches.keys()).sort(), ic = {};
  for (var i = 0; i < adlar.length; i++) { var k = await (await caches.open(adlar[i])).keys(); ic[adlar[i]] = k.map(function(r){ return r.url.slice(location.origin.length + 1); }).sort(); }
  var reg = await navigator.serviceWorker.getRegistration();
  return { adlar: adlar, ic: ic, denetleyici: !!navigator.serviceWorker.controller, aktif: !!(reg && reg.active), bekleyen: !!(reg && reg.waiting),
           kurulan: !!(reg && reg.installing), meta: (document.querySelector('meta[name=cevrimdisi-surum]') || {}).content || null };
})()`;

// Ekran sahnede mi: offstage degil, yerinde (translateX 0), orta nokta bu ekranin icinde (bos / ortulu degil)
const ekranHazir = id => `(function(){ var e = document.getElementById(${JSON.stringify(id)}); if (!e || e.classList.contains('offstage')) return false;
  var r = e.getBoundingClientRect(); if (Math.abs(r.left) > 1 || r.width < 200 || r.height < 300) return false;
  var p = document.elementFromPoint(innerWidth / 2, innerHeight / 2); return !!(p && p.closest && p.closest('.app-screen') === e); })()`;
// Bos ekran teshisi: aktif ekran, orta noktadaki eleman, sahnedeki ekranlar, acik ortuler
const TESHIS = `(function(){ var p = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  var ad = function(e){ return e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(' ').join('.') : '') : null; };
  return { aktif: window.AppEkran ? AppEkran.aktif() : null, orta: ad(p), ortaEkran: p && p.closest ? ad(p.closest('.app-screen')) : null,
    sahnede: [].slice.call(document.querySelectorAll('.app-screen:not(.offstage)')).map(function(e){ return e.id + ' ' + Math.round(e.getBoundingClientRect().left); }),
    ortu: [].slice.call(document.querySelectorAll('.yukle-ortu.show, .rk-ortu, .ana-toast.gorunur')).map(ad),
    durum: document.readyState, betik: [].slice.call(document.scripts).filter(function(s){ return s.src; }).length,
    kaynak: performance.getEntriesByType('resource').filter(function(e){ return /\\/js\\/(core|kalite)\\.js/.test(e.name); })
      .map(function(e){ return e.name.split('/').pop() + ' ' + e.responseStatus + ' ' + Math.round(e.duration) + 'ms ' + e.deliveryType; }) }; })()`;
const aktif = (ad, id) => `window.AppEkran && AppEkran.aktif() === ${JSON.stringify(ad)} && ${ekranHazir(id)}`;
const tikla = id => `(function(){ var e = document.getElementById(${JSON.stringify(id)}); if (!e) throw new Error('yok: ${id}'); e.click(); return 1; })()`;
// Butun <img> yuklendi mi (bozuk olanlarin adresleri) + Fredoka yazi tipleri (hata yok, en az biri yuklu)
const GORSEL = `(async function(){
  var imgs = [].slice.call(document.images).filter(function(i){ return i.getAttribute('src'); });
  var t0 = Date.now(); while (imgs.some(function(i){ return !i.complete; }) && Date.now() - t0 < 5000) await new Promise(function(r){ setTimeout(r, 50); });
  var hazir = await Promise.race([document.fonts.ready.then(function(){ return 1; }), new Promise(function(r){ setTimeout(r, 5000, 0); })]);
  var yt = Array.from(document.fonts).filter(function(f){ return /Fredoka/.test(f.family); }).map(function(f){ return f.status; });
  if (!hazir) yt.push('zaman-asimi');
  return { bozuk: imgs.filter(function(i){ return !i.complete || !i.naturalWidth; }).map(function(i){ return i.getAttribute('src') + (i.complete ? '' : ' (inmedi)'); }), yaziTipi: yt };
})()`;
async function gorselDenetle(b) {
  const g = await b.deger(GORSEL);
  assert.deepStrictEqual(g.bozuk, [], 'yuklenmeyen gorsel: ' + g.bozuk.join(', '));
  assert.ok(g.yaziTipi.indexOf('error') < 0 && g.yaziTipi.indexOf('zaman-asimi') < 0 && g.yaziTipi.indexOf('loaded') >= 0, 'Fredoka yazi tipi yuklenmedi: ' + g.yaziTipi.join(','));
}

// Bir cevrimdisi tur: satirlar { ad, istek, konsol, bos }
async function oyunlariGez(b, o) {
  const satirlar = [];
  const sorgu = o.sorgu || '';
  const adim = async (ad, fn) => {
    b.etiket = o.tur + ' / ' + ad;
    let bos = '';
    try { await fn(); } catch (e) {
      bos = (e && e.message || String(e)).split('\n')[0].slice(0, 160);
      bos += ' | ' + JSON.stringify(await b.deger(TESHIS).catch(x => x.message)).slice(0, 500);
    }
    await sleep(0);
    const ol = b.olaylar.filter(x => x.etiket === b.etiket);
    satirlar.push({ ad, istek: ol.filter(x => x.tur === 'istek'), konsol: ol.filter(x => x.tur === 'konsol'), bos });
    if (bos) {        // sonraki satirlar etkilenmesin: ana ekrandan yeniden basla
      b.etiket = o.tur + ' / (kurtarma)';
      await b.git(b.koken + '/index.html' + sorgu).catch(() => {});
      await b.bekle(aktif('home', 'screen-home'), 15000).catch(() => {});
    }
  };
  const anaya = async () => b.bekle(aktif('home', 'screen-home'), 15000, 'ana ekrana donuldu');

  await adim('Ana ekran', async () => {
    await b.bekle(aktif('home', 'screen-home') + ' && document.querySelectorAll("#gamesScroll .game-card").length === 5', 15000, 'ana ekran');
    if (o.surum) assert.strictEqual(await b.deger('(document.querySelector("meta[name=cevrimdisi-surum]") || {}).content'), o.surum, 'sayfa beklenen onbellek surumunden gelmedi');
    await gorselDenetle(b);
    // gercek bir dokunus (baslik yazisina): sayfa kullanici etkinlesmesi alir, sonraki JS tiklamalari oyuncununki gibi sayilir
    // (yoksa navigator.vibrate "user hasn't tapped" diye engellenip hata gunlugu yazar: test yapintisi)
    const t = await b.deger('(function(){ var r = document.querySelector(".app-title").getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()');
    await b.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: t.x, y: t.y, id: 1 }] });
    await b.S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await b.bekle('navigator.userActivation.hasBeenActive', 5000, 'kullanici etkinlesmesi');
  });
  await adim('Hedef 2048', async () => {
    await b.deger(tikla('cardHedef2048'));
    // acik ilk tahta: ilk dokunus ortaya getirir (yeniden cizilir), ikinci dokunus oyunu baslatir
    await b.bekle(aktif('boards2048', 'screen-2048-boards') + ' && !!document.querySelector("#bdStage .bd-tile:not(.locked)")', 15000, '2048 tahta secimi');
    await b.deger('document.querySelector("#bdStage .bd-tile:not(.locked)").click(), 1');
    await b.bekle('!!document.querySelector("#bdStage .bd-tile.center:not(.locked)")', 5000, '2048 tahta ortada');
    await b.deger('document.querySelector("#bdStage .bd-tile.center").click(), 1');
    await b.bekle(aktif('game2048', 'screen-game-2048'), 15000, '2048 oyun ekrani');
    await b.deger('(document.getElementById("resumeAsk").classList.contains("show") && document.getElementById("raNo").click()), 1');
    await b.bekle('document.querySelectorAll("#tileLayer .tile").length >= 2', 10000, '2048 karolari');
    await b.deger('["left","down","right","up"].forEach(function(y){ Game2048._test.hamle(y); }), 1');
    await gorselDenetle(b);
    await b.deger(tikla('backBtn2048'));
    await b.bekle(aktif('boards2048', 'screen-2048-boards'), 15000, '2048 tahta secimine donus');
    await b.deger(tikla('boardsBackBtn'));
    await anaya();
  });
  await adim('Tempo Küp', async () => {
    await b.deger(tikla('cardTempo'));
    await b.bekle(aktif('tempo', 'screen-tempo') + ' && document.querySelectorAll("#tpBoard .tp-cell").length >= 36 && document.querySelectorAll("#tpTray .tp-piece").length > 0', 15000, 'Tempo tahta + tepsi');
    await gorselDenetle(b);
    await b.deger(tikla('tempoBackBtn'));
    await anaya();
  });
  await adim('Sırala Dur', async () => {
    await b.deger(tikla('cardSuSirala'));
    await b.bekle(aktif('ssMod', 'screen-susirala-mode'), 15000, 'Sirala Dur mod secimi');
    await b.deger(tikla('ssModeNormal'));
    await b.bekle(aktif('ssHarita', 'screen-susirala-harita') + ' && !!document.querySelector("#ssPathInner .ss-node-acik")', 15000, 'Sirala Dur harita');
    await b.deger('document.querySelector("#ssPathInner .ss-node-acik").click(), 1');
    await b.bekle(aktif('ssOyun', 'screen-susirala-oyun') + ' && document.querySelectorAll("#ssTahta .ss-tup").length >= 3 && document.querySelectorAll("#ssJokerBar img").length > 0', 15000, 'Sirala Dur siseler + jokerler');
    await gorselDenetle(b);
    await b.deger(tikla('ssOyunBackBtn'));
    await b.bekle(aktif('ssHarita', 'screen-susirala-harita'), 15000, 'haritaya donus');
    await b.deger(tikla('ssHaritaBackBtn'));
    await b.bekle(aktif('ssMod', 'screen-susirala-mode'), 15000, 'mod secimine donus');
    await b.deger(tikla('ssModeBackBtn'));
    await anaya();
  });
  await adim('Kaçış?', async () => {
    await b.deger(tikla('cardKacis'));
    await b.bekle(aktif('kacisMode', 'screen-kacis-mode'), 15000, 'Kacis mod secimi');
    await b.deger(tikla('kcModeNormal'));
    await b.bekle(aktif('kacisLevels', 'screen-kacis-levels') + ' && !!document.querySelector("#kcPathInner .kc-node-active")', 15000, 'Kacis harita');
    await b.deger('document.querySelector("#kcPathInner .kc-node-active").click(), 1');
    await b.bekle(aktif('kacisLevel1', 'screen-kacis-level1') + ' && document.querySelectorAll("#kcSnakeLayer svg.kc-govde").length > 0', 15000, 'Kacis yilanlar');
    await gorselDenetle(b);
    await b.deger(tikla('kc1BackBtn'));
    await b.bekle(aktif('kacisLevels', 'screen-kacis-levels'), 15000, 'haritaya donus');
    await b.deger(tikla('kacisLevelsBackBtn'));
    await b.bekle(aktif('kacisMode', 'screen-kacis-mode'), 15000, 'mod secimine donus');
    await b.deger(tikla('kacisModeBackBtn'));
    await anaya();
  });
  await adim('Karanlıkta Süzül', async () => {
    await b.deger(tikla('cardAtes'));
    await b.bekle(aktif('ates', 'screen-ates') + ' && !!window.__durum && document.getElementById("abIpucu").classList.contains("show")', 15000, 'Suzul hazir');
    const r = await b.deger('(function(){ var r = document.getElementById("abTuval").getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.6, w: r.width, h: r.height }; })()');
    assert.ok(r.w > 100 && r.h > 100, 'tuval olcusu: ' + JSON.stringify(r));
    // gercek dokunuslar (Input.dispatchTouchEvent): bas 160 ms, birak 200 ms
    const nokta = [{ x: Math.round(r.x), y: Math.round(r.y), id: 1, radiusX: 4, radiusY: 4, force: 1 }];
    const t0 = Date.now(); let dokunus = 0;
    while (Date.now() - t0 < o.suzulMs) {
      if (await b.deger('!!(window.__durum && window.__durum.bitti)')) break;
      await b.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: nokta }); await sleep(160);
      await b.S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(200);
      dokunus++;
    }
    const d = await b.deger('({ t: __durum.t, mesafe: __durum.mesafe, ipucu: document.getElementById("abIpucu").classList.contains("show") })');
    assert.ok(dokunus > 0 && !d.ipucu && d.t > 0.3 && d.mesafe > 0, 'kosu baslamadi / ilerlemedi: ' + JSON.stringify(d) + ' dokunus ' + dokunus);
    // tuval bos degil: 12x12 ornek noktada en az 4 farkli renk
    const renk = await b.deger('(function(){ var c = document.getElementById("abTuval"), x = c.getContext("2d"), s = {}; for (var i = 1; i < 12; i++) for (var j = 1; j < 12; j++) { var p = x.getImageData(Math.floor(c.width * i / 12), Math.floor(c.height * j / 12), 1, 1).data; s[p[0] + "," + p[1] + "," + p[2]] = 1; } return Object.keys(s).length; })()');
    assert.ok(renk >= 4, 'Suzul tuvali bos gorunuyor (renk sayisi ' + renk + ')');
    if (o.olum) {
      // isik sondurulur: ikinci sans teklifi (reklam destegi varsa) ya da sonuc karti
      const SON = 'document.getElementById("abSonuc").classList.contains("show")';
      await b.bekle('(window.__durum.bitti || (window.__durum.isik = 0), ' + SON + ' || !!document.querySelector(".rk-ortu"))', 20000, 'Suzul kosu sonu');
      const teklif = await b.deger('!!document.querySelector(".rk-ortu .rk-reklam")');
      if (o.reklam) {
        assert.ok(teklif, 'sahte reklamla ikinci sans teklifi cikmadi');
        await b.deger('document.querySelector(".rk-ortu .rk-reklam").click(), 1');
        await b.bekle('!!document.querySelector(".rk-test")', 5000, 'sahte reklam katmani');
        await b.bekle('!document.querySelector(".rk-test") && !document.querySelector(".rk-ortu") && !window.__durum.bitti', 15000, 'reklam bitti, kosu devam');
        await b.bekle('((window.__durum.isik = 0), ' + SON + ')', 30000, 'ikinci olumde sonuc karti');
        assert.ok(!(await b.deger('!!document.querySelector(".rk-ortu")')), 'ikinci kez teklif cikti');
      } else {
        assert.ok(!teklif, 'reklam destegi yokken teklif cikti');
        await b.bekle(SON, 15000, 'sonuc karti');
      }
    }
    await b.deger(tikla('atesBackBtn'));
    await anaya();
  });
  await adim('Market', async () => {
    await b.deger(tikla('marketRow'));
    await b.bekle(aktif('market', 'screen-market') + ' && document.querySelectorAll("#mkSandiklar > *").length > 0', 15000, 'Market');
    await gorselDenetle(b);
    await b.deger(tikla('marketBackBtn'));
    await anaya();
  });
  if (o.gizlilik !== false) await adim('gizlilik.html', async () => {
    await b.git(b.koken + '/gizlilik.html');
    await b.bekle('!!document.querySelector("h1") && /Gizlilik/.test(document.title) && document.body.innerText.length > 500', 10000, 'gizlilik sayfasi');
    await gorselDenetle(b);
    await b.git(b.koken + '/index.html' + sorgu);
    await anaya();
  });
  return satirlar;
}

const TABLOLAR = [];
function tabloYaz(baslik, satirlar) {
  const s = ['       ' + baslik, '       ' + 'oyun'.padEnd(18) + 'istek hatasi  konsol hatasi  bos ekran'];
  satirlar.forEach(x => s.push('       ' + x.ad.padEnd(18) + String(x.istek.length).padEnd(14) + String(x.konsol.length).padEnd(15) + (x.bos ? 'EVET: ' + x.bos : 'yok')));
  satirlar.forEach(x => x.istek.concat(x.konsol).forEach(e => s.push('         ' + x.ad + ' [' + e.oturum + '] ' + e.ayrinti)));
  TABLOLAR.push(s.join('\n'));
  console.log(s.join('\n'));
}
// Cevrimdisiyken sunucuya ulasan istek: yalniz tarayicinin kendi guncelleme denetimi (sorgusuz /sw.js; sayfa / calisan
// oturumu disinda, ag oykunmesi onu kapsamaz) beklenir. Sayfa ya da calisan kaynaklari (isit'in sw.js?t=... dahil) ulasirsa hata.
function kapaliIstekDenetle(srv, once) {
  const yeni = srv.kapaliIstek.slice(once);
  const kaynak = yeni.filter(u => u !== '/sw.js');
  assert.deepStrictEqual(kaynak, [], 'cevrimdisiyken sunucuya kaynak istegi ulasti');
  if (yeni.length) console.log('       (bilgi) cevrimdisiyken tarayicinin guncelleme denetimi: ' + yeni.length + ' kez /sw.js (baglanti kesildi)');
}
function temizMi(satirlar) {
  const kotu = satirlar.filter(x => x.istek.length || x.konsol.length || x.bos);
  assert.strictEqual(kotu.length, 0, 'sorunlu satir: ' + kotu.map(x => x.ad).join(', '));
}

async function headless(g) {
  console.log('cevrimdisi: headless senaryolar (gercek servis calisani, CDP)');
  const chrome = chromeBul();
  if (!chrome) { console.log('  ATLANDI headless (Chrome yok: CHROME_YOL ile chrome.exe yolunu verin)'); atlandi++; return; }
  const yeniMetin = fs.readFileSync(path.join(KOK, 'sw.js'), 'utf8');
  const ilkMetin = ESKI_SW ? fs.readFileSync(path.resolve(ESKI_SW), 'utf8') : yeniMetin;
  const ilk = swListeleri(ilkMetin), N = ilk.SURUM, N1 = String(Number(N) + 1);
  assert.ok(/^\d+$/.test(N), 'SURUM sayisal olmali: ' + N);
  const yeni = swListeleri(surumYaz(yeniMetin, N1));
  const ilkListe = ilk.CEKIRDEK.concat(ilk.OYUNLAR).slice().sort(), yeniListe = yeni.CEKIRDEK.concat(yeni.OYUNLAR).slice().sort();
  const srv = sunucuKur();
  srv.swMetni = ilkMetin; srv.surum = N;
  // --eski-sw: yayindaki eski calisan GitHub Pages basligiyla (max-age=600) kurulmustu; sonraki adimlar yine no-store (en kati)
  if (ESKI_SW) srv.onbellekBaslik = 'max-age=600';
  await new Promise(r => srv.srv.listen(0, '127.0.0.1', r));
  const koken = 'http://127.0.0.1:' + srv.srv.address().port;
  const b = await tarayiciAc(chrome, koken);
  console.log('       ' + b.surum + ', ' + koken + ', ilk SURUM ' + N + (ESKI_SW ? ' (' + ESKI_SW + ')' : '') + ', guncelleme SURUM ' + N1);
  let kuruldu = false;
  // Guncellemeden onceki eski onbellek: tam liste + tarayicinin calisma aninda istedigi (statik() onbellege yazar; eski listede
  // olmayan manifest ikonu gibi). Guncelleme bu anliga dokunmamali.
  const eskiAnlik = async () => {
    const a = (await b.deger(ONBELLEK)).ic['ait-v' + N] || [];
    const yok = ilkListe.filter(y => a.indexOf(y) < 0);
    assert.deepStrictEqual(yok, [], 'eski onbellekte eksik');
    if (a.length > ilkListe.length) console.log('       (bilgi) eski onbellege calisma aninda eklenen: ' + a.filter(y => ilkListe.indexOf(y) < 0).join(', '));
    return a;
  };
  try {
    await deneA('1) cevrimici ilk acilis: calisan etkin ve sayfayi denetliyor, ait-v' + N + ' tam liste (' + ilkListe.length + ' dosya), hata yok', async () => {
      b.etiket = '1 kurulum';
      await b.git(koken + '/index.html');
      await b.bekle('(function(r){ return !!(r && r.active && r.active.state === "activated"); })(await navigator.serviceWorker.getRegistration()) && !!navigator.serviceWorker.controller && (await caches.keys()).indexOf("ait-v' + N + '") >= 0 && (await (await caches.open("ait-v' + N + '")).keys()).length >= ' + ilkListe.length, 30000, 'kurulum + onbellek dolu')
        .catch(async e => { throw new Error(e.message + '\n       durum: ' + JSON.stringify(await b.deger(ONBELLEK).catch(x => x.message)) +
          '\n       sunucu: ' + srv.istekler.length + ' istek, ilkleri: ' + srv.istekler.join(' ') +
          '\n       olaylar: ' + b.olaylar.map(x => x.ayrinti).join(' | ').slice(0, 600)); });
      const d = await b.deger(ONBELLEK);
      assert.deepStrictEqual(d.adlar, ['ait-v' + N]);
      // tam liste (eksik yok). Fazlasi = tarayicinin calisma aninda istedigi, listede olmayan dosya: --eski-sw'de beklenir
      // (eski liste), guncel listede olmamali (onceden indirilmeyen bir kaynak demek)
      const a = await eskiAnlik();
      if (!ESKI_SW) assert.deepStrictEqual(a, ilkListe, 'listede olmayan kaynak calisma aninda istendi');
      const ol = b.olaylar.filter(x => x.etiket === '1 kurulum');
      assert.deepStrictEqual(ol.map(x => x.ayrinti), [], 'kurulumda hata');
      kuruldu = true;
      srv.onbellekBaslik = 'no-store';
    });
    if (!kuruldu) { console.log('  ATLANDI 2-5 (ilk kurulum olmadi)'); return; }

    if (!YALNIZ_BEKLEYEN) await deneA('2) cevrimdisi yeniden yukleme: bes oyun + market + gizlilik; istek hatasi / konsol hatasi / bos ekran yok', async () => {
      await ag(b, srv, false);
      const once = srv.kapaliIstek.length;
      await b.git(koken + '/index.html');
      const satirlar = await oyunlariGez(b, { tur: '2 cevrimdisi', suzulMs: 4500, olum: true, surum: N });
      tabloYaz('cevrimdisi (SURUM ' + N + ', ag: ' + b.agYontemi + ' + sunucu baglantiyi keser)', satirlar);
      kapaliIstekDenetle(srv, once);
      temizMi(satirlar);
    });

    if (!YALNIZ_BEKLEYEN) await deneA('3) guncelleme yarida kesilir: kurulum duser, ait-v' + N1 + ' yazilmaz, ait-v' + N + ' tam kalir, cevrimdisi eski surumle acilir', async () => {
      b.etiket = '3 kesinti';
      const once3 = await eskiAnlik();
      srv.swMetni = surumYaz(yeniMetin, N1); srv.surum = N1; srv.tut = /^\/js\/tempoKup\.js$/; srv.tutulan = 0;
      await ag(b, srv, true);
      await b.deger('navigator.serviceWorker.getRegistration().then(function(r){ r.update().catch(function(){}); return 1; })');
      await kosulBekle(() => srv.tutulan > 0, 20000, 'yeni calisanin kurulumu tutulan dosyaya ulasti');
      await b.bekle('!!(await navigator.serviceWorker.getRegistration()).installing', 5000, 'yeni calisan kuruluyor');
      await ag(b, srv, false);                                              // indirme yarida: ag gider
      await b.bekle('(function(r){ return !r.installing && !r.waiting; })(await navigator.serviceWorker.getRegistration())', 20000, 'kurulum dustu');
      srv.tut = null;
      let d = await b.deger(ONBELLEK);
      assert.deepStrictEqual(d.adlar, ['ait-v' + N], 'yarim kurulum onbellek birakti: ' + d.adlar.join(','));
      assert.deepStrictEqual(d.ic['ait-v' + N], once3, 'eski onbellek degisti');
      assert.ok(d.aktif && d.denetleyici);
      await b.git(koken + '/index.html');
      const satirlar = await oyunlariGez(b, { tur: '3 kesinti sonrasi', suzulMs: 1500, olum: false, surum: N });
      tabloYaz('guncelleme yarida kesildikten sonra cevrimdisi (beklenen sayfa surumu ' + N + ')', satirlar);
      temizMi(satirlar);
      d = await b.deger(ONBELLEK);
      assert.deepStrictEqual(d.adlar, ['ait-v' + N]);
      const swHata = b.olaylar.filter(x => x.etiket === '3 kesinti');
      if (swHata.length) console.log('       (beklenen) kesinti aninda: ' + swHata.map(x => '[' + x.oturum + '] ' + x.ayrinti.slice(0, 120)).join(' | '));
      assert.ok(swHata.every(x => x.oturum === 'sw'), 'sayfada hata: ' + swHata.filter(x => x.oturum !== 'sw').map(x => x.ayrinti).join(' | '));
    });

    if (!YALNIZ_BEKLEYEN) await deneA('4) tam guncelleme: yeni calisan bekler (eski onbellek dokunulmaz); ag gidince acik sayfa eski surumle calisir (oyun dosyalari ilk kez eski onbellekten); cevrimdisi arka plana alininca etkinlesir, ait-v' + N + ' silinir, yeni surumle acilir', async () => {
      b.etiket = '4 guncelleme';
      const once4 = await eskiAnlik();
      await ag(b, srv, true);
      // taze sayfa (oyun dosyalari henuz yuklenmemis); gezinme yeni surumu de bulur (tarayicinin guncelleme denetimi)
      await b.git(koken + '/index.html');
      await b.deger('navigator.serviceWorker.getRegistration().then(function(r){ r.update().catch(function(){}); return 1; })');
      await b.bekle('(function(r){ return !!r.waiting && !r.installing; })(await navigator.serviceWorker.getRegistration()) && (await caches.keys()).indexOf("ait-v' + N1 + '") >= 0', 30000, 'yeni calisan bekliyor');
      let d = await b.deger(ONBELLEK);
      assert.deepStrictEqual(d.adlar, ['ait-v' + N, 'ait-v' + N1].sort());
      assert.deepStrictEqual(d.ic['ait-v' + N], once4, 'eski onbellek degisti');
      assert.deepStrictEqual(d.ic['ait-v' + N1], yeniListe, 'yeni onbellek eksik');
      assert.strictEqual(d.meta, N, 'acik sayfa eski surumde kalmadi');
      assert.strictEqual(await b.deger('Object.keys(AppYukle.dosyalar).length > 0 && !window.Game2048 && !window.TempoKup && !window.AtesBocegiOyun'), true, 'oyun dosyalari onceden yuklu');
      // yeni calisan beklerken ag gider: acik sayfa (gezinmeden) eski surumle calisir, oyunlar eski onbellekten yuklenir.
      // Gezinme / yeniden yukleme YOK: bekleyen surum varken cevrimdisi gezinme Chrome'da bilinen yaris (6. adim, bilgi)
      await ag(b, srv, false);
      const satirlar = await oyunlariGez(b, { tur: '4 bekleyen', suzulMs: 1500, olum: false, surum: N, gizlilik: false });
      tabloYaz('yeni surum beklerken cevrimdisi, acik sayfa (beklenen sayfa surumu ' + N + ')', satirlar);
      if (satirlar.some(x => x.bos || x.istek.length || x.konsol.length)) {
        console.log('       teshis: onbellek ' + JSON.stringify(await b.deger(ONBELLEK).catch(e => e.message)).slice(0, 300));
        console.log('       calisan gunlugu: ' + b.swGunluk.join(' | '));
      }
      temizMi(satirlar);
      d = await b.deger(ONBELLEK);
      assert.ok(d.bekleyen, 'bekleyen calisan kayboldu');
      // cevrimdisiyken uygulama arka plana alinir: index.html'deki gercek akis ('gec' -> etkinlesme -> controllerchange -> yeniden yukleme)
      b.etiket = '4 gecis';
      await b.deger('window.__eski = 1, 1');
      await kosulBekle(async () => {
        try {
          return await b.deger('(function(){ if (!window.__eski) return document.readyState === "complete"; ' +
            'Object.defineProperty(document, "hidden", { configurable: true, get: function(){ return true; } }); ' +
            'document.dispatchEvent(new Event("visibilitychange")); return false; })()');
        } catch (e) { return false; }
      }, 20000, 'arka plana alininca yeni surume gecip kendiliginden yeniden yuklendi');
      await b.bekle('!!navigator.serviceWorker.controller && (await caches.keys()).length === 1', 15000, 'eski onbellek silindi');
      d = await b.deger(ONBELLEK);
      assert.deepStrictEqual(d.adlar, ['ait-v' + N1], 'eski onbellek silinmedi');
      assert.deepStrictEqual(d.ic['ait-v' + N1], yeniListe);
      assert.strictEqual(d.meta, N1, 'sayfa yeni surumden gelmedi');
      assert.ok(!d.bekleyen && d.aktif);
      const ol = b.olaylar.filter(x => x.etiket === '4 guncelleme' || x.etiket === '4 gecis');
      assert.deepStrictEqual(ol.map(x => '[' + x.oturum + '] ' + x.ayrinti), [], 'guncelleme / gecis sirasinda hata');
    });

    if (!YALNIZ_BEKLEYEN) await deneA('5) yeni surumle cevrimdisi ?reklamTest=1: bes oyun + Suzul ikinci sans (sahte reklam) + market + gizlilik; hata yok', async () => {
      await ag(b, srv, false);
      const once = srv.kapaliIstek.length;
      await b.git(koken + '/index.html?reklamTest=1');
      const satirlar = await oyunlariGez(b, { tur: '5 reklamTest', sorgu: '?reklamTest=1', suzulMs: 3000, olum: true, reklam: true, surum: N1 });
      tabloYaz('yeni surum (SURUM ' + N1 + ') cevrimdisi, ?reklamTest=1', satirlar);
      kapaliIstekDenetle(srv, once);
      temizMi(satirlar);
      const d = await b.deger(ONBELLEK);
      assert.deepStrictEqual(d.adlar, ['ait-v' + N1]);
    });

    // Yeni surum indirilip BEKLERKEN uygulamanin tek sayfasi cevrimdisi yeniden yuklenirse / gizlilik.html'e gecilirse Chrome
    // eski calisani durdurabiliyor (gezinme aninda etkin surumun istemcisi 0'a duser, bekleyen surum vardir); islenen alt
    // kaynak istekleri iptal olup aga duser. Onlem: index.html yukleme bekcisi (inmeyen betik / stil ya da core.js
    // calismadiysa BIR KEZ yeniden yukleme), 'gec' ertelemesi, sw.js'in silinmis onbellegi yaratmamasi + diger surum son caresi.
    // Yaris aralikli: TUR_SAYISI kez (her turda yeni bekleyen surum) yeniden yukleme ve gizlilik gecisi denenir, sonuc sayilir.
    await deneA('6) bekleyen surum varken cevrimdisi yeniden yukleme ve gizlilik.html gecisi sonunda tam acilir (gerekirse bekcinin bir yenilemesiyle; yaris BILGI): ' + TUR_SAYISI + ' tur', async () => {
      let surum = Number(N1);
      const sonuc = [];
      b.zamanAsimiAyarla(8000);         // asili sayfada her yoklama 30 sn beklemesin
      await b.swIzlemeAyarla(false);
      console.log('       tur  islem             sonuc   belge  istek/konsol hatasi (ara belge)  sure    onbellek');
      const satirYaz = (x, i) => console.log('       ' + String(i + 1).padEnd(5) + x.tur.padEnd(18) + (x.tamam ? 'acildi' : 'ACILMADI').padEnd(8) +
        String(x.gezinme).padEnd(7) + (x.istek + '/' + x.konsol).padEnd(33) + (x.sure + 'ms').padEnd(8) + JSON.stringify(x.adlar) + (x.tamam ? '' : '  ' + x.neden));
      const tamAcik = 'window.AppEkran && ' + aktif('home', 'screen-home') + ' && [].slice.call(document.styleSheets).some(function(s){ try { return /style\\.css/.test(s.href) && s.cssRules.length > 50; } catch (e) { return false; } })';
      for (let i = 0; i < TUR_SAYISI; i++) {
        for (const tur of ['yeniden yukleme', 'gizlilik gecisi']) {
          surum++;
          b.etiket = '6 hazirlik';
          srv.swMetni = surumYaz(yeniMetin, String(surum)); srv.surum = String(surum);
          await ag(b, srv, true);
          await b.git(koken + '/index.html');
          await b.bekle(tamAcik, 15000, 'cevrimici acilis');
          await b.deger('navigator.serviceWorker.getRegistration().then(function(r){ r.update().catch(function(){}); return 1; })');
          await b.bekle('(function(r){ return !!r.waiting && !r.installing; })(await navigator.serviceWorker.getRegistration()) && (await caches.keys()).indexOf("ait-v' + surum + '") >= 0', 30000, 'SURUM ' + surum + ' bekliyor');
          await ag(b, srv, false);
          b.etiket = '6 ' + tur + ' ' + i;
          const gezinme0 = b.gezinme, t0 = Date.now();
          let tamam = true, neden = '';
          try {
            // gezinme bu yarista tamamlanmayabilir: Page.* yaniti beklenmez, sonuc kosulla izlenir
            await b.deger('window.__eski = 1, 1');
            if (tur === 'yeniden yukleme') {
              b.S('Page.reload', {}).catch(() => {});
              await b.bekle('!window.__eski && document.readyState === "complete" && ' + tamAcik, 20000, 'ana ekran tam acildi');
            } else {
              b.S('Page.navigate', { url: koken + '/gizlilik.html' }).catch(() => {});
              await b.bekle('!window.__eski && document.readyState === "complete" && !!document.querySelector("h1") && document.body.innerText.length > 500', 20000, 'gizlilik sayfasi');
            }
            await gorselDenetle(b);
          } catch (e) { tamam = false; neden = e.message.split('\n')[0].slice(0, 90); }
          const ol = b.olaylar.filter(x => x.etiket === b.etiket);
          const d = await Promise.race([b.deger(ONBELLEK).catch(() => ({})), sleep(3000).then(() => ({}))]);
          sonuc.push({ tur, tamam, neden, sure: Date.now() - t0, gezinme: b.gezinme - gezinme0, istek: ol.filter(x => x.tur === 'istek').length,
                       konsol: ol.filter(x => x.tur === 'konsol').length, adlar: d.adlar, ornek: ol.slice(0, 2).map(x => x.ayrinti.slice(0, 100)) });
          satirYaz(sonuc[sonuc.length - 1], i);
        }
      }
      b.zamanAsimiAyarla(30000);
      await b.swIzlemeAyarla(true);
      ['yeniden yukleme', 'gizlilik gecisi'].forEach(t => {
        const s = sonuc.filter(x => x.tur === t);
        console.log('       ' + t + ': ' + s.filter(x => x.tamam).length + '/' + s.length + ' sonunda tam acildi (iddia); BILGI yaris: ' + s.filter(x => x.gezinme > 1).length +
          ' kez bekci yeniledi, ' + s.filter(x => x.istek || x.konsol).length + ' turda ara belgede hata');
        s.filter(x => x.ornek.length).slice(0, 2).forEach(x => console.log('         ornek: ' + x.ornek.join(' | ')));
      });
      // Katı iddia yalniz sonuc: sayfa sonunda tam acildi (gerekirse bekcinin bir yenilemesiyle). Yarisin kendisi (bekci
      // yenilemesi, ara belgedeki hata) Chrome zamanlamasina bagli; yalniz BILGI olarak yazilir.
      assert.ok(sonuc.every(x => x.tamam), 'bekleyen surumde cevrimdisi gezinme acilmadi: ' + sonuc.filter(x => !x.tamam).length + '/' + sonuc.length);
    });

    // index.html yukleme bekcisi. (CDP Fetch servis calisaninin verdigi istegi yakalamadigi icin bozulma iki yoldan kurulur.)
    await deneA('7) yukleme bekcisi (cevrimdisi): core.js calismazsa BIR KEZ kendiliginden yenilenip acilir; betik inmezse bir kez yenilenir, dongu yok; duzelince bayrak silinir', async () => {
      b.etiket = '7 bekci';
      const BAYRAK = 'sessionStorage.getItem("ait_yukle_yeniden")';
      const acik = 'window.AppEkran && ' + aktif('home', 'screen-home') + ' && ' + BAYRAK + ' === null';
      await ag(b, srv, false);
      try {
        // a) yalniz ilk belgede core.js etkisiz: bekci yeniler, ikinci belge tam acilir, bayrak silinir
        await b.deger('sessionStorage.setItem("__bekciBoz", "1"), sessionStorage.removeItem("ait_yukle_yeniden"), 1');
        let g0 = b.gezinme;
        await b.git(koken + '/index.html');
        await b.bekle(acik, 20000, 'yenilenip acildi');
        assert.strictEqual(b.gezinme - g0, 2, 'beklenen: ilk acilis + bir kendiliginden yenileme (gezinme ' + (b.gezinme - g0) + ')');
        // b) core.js hicbir onbellekte yok, ag yok: betik inmez -> bir kez yenilenir, sonra durur (bayrak kalir)
        await b.deger('(async function(){ sessionStorage.removeItem("__bekciBoz"); var a = await caches.keys(); for (var i = 0; i < a.length; i++) await (await caches.open(a[i])).delete("js/core.js"); return 1; })()');
        await b.S('Network.clearBrowserCache');                            // HTTP onbellegi de (--eski-sw: max-age ile dolmustu)
        g0 = b.gezinme;
        await b.git(koken + '/index.html');
        await b.bekle('document.readyState === "complete" && ' + BAYRAK + ' === "1" && performance.getEntriesByType("navigation")[0].type === "reload"', 20000, 'bir kez yenilendi');
        await sleep(2500);                                                   // olumsuz kosul: bu surede yeni gezinme olmamali
        assert.strictEqual(b.gezinme - g0, 2, 'dongu ya da yenileme yok: gezinme ' + (b.gezinme - g0));
        assert.ok(!(await b.deger('!!window.AppEkran')), 'core.js indi (onbellekten silinmedi mi?)');
        // c) ag gelince: core.js agdan (calisanin kendi onbellegine yazilir), acilis basarili, bayrak silinir
        await ag(b, srv, true);
        await b.git(koken + '/index.html');
        await b.bekle(acik, 15000, 'duzelince acildi, bayrak silindi');
        await b.bekle('(async function(){ return !!(await caches.match("js/core.js")); })()', 5000, 'core.js yeniden onbellekte');
      } finally {
        await b.deger('sessionStorage.removeItem("__bekciBoz"), 1').catch(() => {});
      }
    });
  } finally {
    srv.kes();
    await b.kapat();
    await new Promise(r => srv.srv.close(r));
  }
}

(async () => {
  const g = statikDenetim();
  if (!YALNIZ_STATIK) await headless(g);
  else { console.log('  ATLANDI headless (--statik)'); atlandi++; }
  console.log(gecti + ' test gecti' + (atlandi ? ', ' + atlandi + ' atlandi' : ''));
})().catch(e => { console.log('  HATA ' + (e && e.stack || e)); process.exitCode = 1; });
