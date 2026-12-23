// sw.js — All in Together servis calisani (cevrimdisi calisma + onbellek).
//
// YENI SURUM YAYINLARKEN: asagidaki SURUM sayisini bir artir. Bu dosya
// degistigi icin tarayici yeni calisani arka planda kurar; yeni onbellek
// dolar, eskisi silinir. Baska hicbir yerde surum yazmak gerekmez.
// DIKKAT: SURUM artirilmazsa degisiklik (index.html, js, css, gorsel) zaten
// kurulu kullanicilara HIC ulasmaz; uygulama eski onbellekten acilmaya devam
// eder. (Eskiden index.html agdan geldigi icin ulasiyordu; artik ulasmaz.)
// Yeni dosya eklersen ilgili listeye (CEKIRDEK ya da OYUNLAR) de ekle.
// (tools/cevrimdisiTest.js denetler: kodda referansli ya da diskte olup listede
// olmayan dosya, listede olup diskte olmayan dosya testi basarisiz yapar.)
//
// STRATEJI (uygulama kabugu surumlu onbellekten)
//   index.html          : once onbellek; onbellekte varsa aga hic bakilmaz.
//                         Sayfa ve js/css her zaman AYNI onbellek surumunden
//                         gelir. Onbellekte yoksa (olagandisi) agdan getirilir.
//   js / css / gorsel   : once onbellek (cache-first), yoksa ag + onbellege yaz
//   kurulumda (install) : CEKIRDEK + OYUNLAR on yuklenir (ana menu, market ve
//                         butun oyunlar), boylece hic acilmamis oyun da ilk
//                         kurulumdan itibaren cevrimdisi calisir. Kurulum
//                         atomiktir: tek dosya inemezse kurulum basarisiz olur,
//                         tarayici sonra yeniden dener (yarim onbellekle
//                         etkinlesmez; varsa eski calisan ve onbellegi kalir).
//   kurulumdan sonra    : sayfa bosta kalinca 'isit' mesaji yollar; isit()
//                         yalnizca ONARIM yapar: onbellekten bir sey eksilmisse
//                         (tarayici/kullanici silmis) ve sunucudaki sw.js ayni
//                         SURUM'u tasiyorsa eksikleri tamamlar. Onbellek hicbir
//                         yolda toptan silinmez.
//
// GUNCELLEME (zorlamadan): yeni surum kullaniciya YALNIZCA yeni calisan
// uzerinden ulasir. Tarayici sw.js'in degistigini gorunce (gezinmede) yeni
// calisani kurar; o, tam seti 'ait-v<yeni>' icine atomik indirir ve BEKLER.
// Bu sirada acik sayfa eski onbellekle tutarli calismaya devam eder. Yeni
// calisan, arka plana alininca sayfa 'gec' mesaji yollarsa ya da uygulamanin
// butun sekmeleri/pencereleri kapaninca etkinlesir; activate eski onbellegi
// siler. Sonraki acilis tamamen yeni onbellekten olur.
//
// Butun yollar GORELI: site bir alt yolda (ornegin /All-in-Together/)
// yayinlansa da calisir.
'use strict';

var SURUM = '69';
var ONBELLEK = 'ait-v' + SURUM;

var CEKIRDEK = [
  'index.html',
  'gizlilik.html',
  'css/jetonlar.css',
  'style.css',
  'manifest.json',
  'js/kalite.js',
  'js/bocekCiz.js',
  'js/atesBocegiIsik.js',
  'js/intro.js',
  'js/guncelleme.js',
  'js/core.js',
  'js/gunluk.js',
  'js/gecis.js',
  'js/reklamAyar.js',
  'js/siralamaAyar.js',
  'js/siralama.js',
  'js/reklam.js',
  'js/marketKatalog.js',
  'js/market.js',
  'js/yilanCiz.js',
  'js/marketEkran.js',
  'js/fpsGosterge.js',
  'fonts/fredoka-latin.woff2',
  'fonts/fredoka-latin-ext.woff2',
  'img/app-icon.webp',
  'img/jeton.webp',
  'img/hedef2048.webp',
  'img/kacis.webp',
  'img/tempoKup.webp',
  'img/siralaDur.webp',
  'launchericon-192x192.png',
  // manifest.json ikonlari: ana ekrana ekleme / acilis ekrani cevrimdisiyken de bulsun
  'launchericon-48x48.png',
  'launchericon-72x72.png',
  'launchericon-96x96.png',
  'launchericon-144x144.png',
  'launchericon-512x512.png',
  'launchericon-maskable-192x192.png',
  'launchericon-maskable-512x512.png'
];

var OYUNLAR = [
  'js/efekt.js',
  'js/hedef2048.js',
  'js/bolumler.js',
  'js/ozel_bolumler.js',
  'js/kacisKur.js',
  'js/gunlukBolum.js',
  'js/kacis.js',
  'js/suSirala.js',
  'js/suSiralaBolumler.js',
  'js/suSiralaOzel.js',
  'js/suSiralaJoker.js',
  'js/suSiralaOyun.js',
  'js/suSiralaOzelOyun.js',
  'js/tempoCekirdek.js',
  'js/tempoKup.js',
  'js/atesBocegi.js',
  'js/atesBocegiOyun.js',
  'img/joker-bastan-basla.webp',
  'img/joker-gerial.webp',
  'img/joker-perde.webp',
  'img/joker-sise.webp'
];

// HTTP onbellegini atlayarak iste: yeni surumun onbellegine bayat dosya girmesin
function taze(yol) { return new Request(yol, { cache: 'reload' }); }

// cache:'reload' yalnizca tarayicinin HTTP onbellegini atlar; GitHub Pages'in
// CDN'i (max-age=600) yayindan hemen sonra eski dosyayi verebilir. Surum
// sorgusu (?v=SURUM) CDN'de yeni bir anahtar oldugu icin dosya kaynaktan gelir.
// Onbellege ise TEMIZ anahtarla (yol) yazilir: sayfa sorgusuz ister.
function surumlu(yol) { return taze(yol + '?v=' + SURUM); }

// Yonlendirilmis (redirected) yanit gezinmeye verilirse Chrome reddeder;
// onbellek oncelikli modelde bu kalici hata demek. Govde + durum + basliklarla
// temiz bir Response olarak yeniden kurulur.
// Govde HER yanitta hemen okunur (yalniz yonlendirilmiste degil): kurulum butun
// dosyalari once getirip sonra yazar. Okunmayan govde, HTTP/1.1 + no-store
// veren bir sunucuda (yerel test sunucusu; tools/cevrimdisiTest.js) baglantiyi
// dolu tutar: ayni sunucuya acik baglanti siniri (6) dolunca kalan istekler hic
// gitmez, kurulum asili kalirdi. Yayinda (GitHub Pages: HTTP/2 + max-age=600)
// bu gorulmez; govdeyi hemen okumak kurulumu sunucu basliklarindan bagimsiz
// kilar. Ayrica govde yarida koparsa hicbir sey yazilmadan reddedilir.
function temizYanit(yanit) {
  return yanit.blob().then(function (govde) {
    return new Response(govde, { status: yanit.status, statusText: yanit.statusText, headers: yanit.headers });
  });
}

// Dosyayi surum sorgusuyla getir; ok degilse reddet.
function surumluGetir(yol) {
  return fetch(surumlu(yol)).then(function (yanit) {
    if (!yanit || !yanit.ok) throw new Error(yol + ': ' + (yanit ? yanit.status : 'yanit yok'));
    return temizYanit(yanit);
  });
}

// Atomik kurulum (addAll yerine elle, cunku istek adresi ile onbellek anahtari
// farkli): ONCE butun dosyalar getirilir; biri ok degilse ya da ag koparsa
// hicbir sey yazilmadan reddedilir. Hepsi geldiyse yazilir. Yazma sirasinda
// hata olursa (kota vb.) yarim set kalabilir, ama waitUntil reddedildigi icin
// bu calisan hic etkinlesmez; bir sonraki deneme ayni anahtarlarin hepsini
// yeniden yazar. Onbellek bu yuzden silinmez: ayni SURUM'la kurulmus etkin
// bir calisan varsa onun onbellegi de budur.
self.addEventListener('install', function (olay) {
  var liste = CEKIRDEK.concat(OYUNLAR);
  olay.waitUntil(
    Promise.all(liste.map(surumluGetir)).then(function (yanitlar) {
      return caches.open(ONBELLEK).then(function (kasa) {
        return Promise.all(yanitlar.map(function (yanit, i) { return kasa.put(liste[i], yanit); }));
      });
    })
  );
  // skipWaiting YOK: acik sayfa eski surumle tutarli kalsin
});

self.addEventListener('activate', function (olay) {
  olay.waitUntil(
    caches.keys().then(function (adlar) {
      return Promise.all(adlar.map(function (ad) {
        if (ad.indexOf('ait-') === 0 && ad !== ONBELLEK) return caches.delete(ad);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

// ONARIM: onbellekten eksilen cekirdek + oyun dosyalarini arka planda tamamla
// (zaten olanlara dokunmaz). Kurulum tam seti yazdigi icin normalde eksik yoktur;
// eksik ancak tarayici ya da kullanici onbellegi kismen sildiyse olur.
// Surum karismasin diye: eksik varsa once sunucudaki sw.js okunur; SURUM'u
// bizimkiyle ayni degilse sunucuda baska bir yayin var demektir, onun
// dosyalari bu onbellege YAZILMAZ (o yayini yeni calisan kendi onbellegine
// tam set olarak getirecek).
// sw.js'e bizim SURUM'umuz degil, her seferinde degisen bir sorgu eklenir:
// amac CDN'deki bayat kopyayi degil sunucudaki GUNCEL sw.js'i gormek.
// Eksik dosyalar install gibi surumlu (?v=SURUM) istenir, temiz anahtarla yazilir.
function sunucuSurumu() {
  return fetch(taze('sw.js?t=' + Date.now())).then(function (yanit) {
    if (!yanit || !yanit.ok) return null;
    return yanit.text().then(function (metin) {
      var m = /var SURUM = '([^']*)'/.exec(metin);
      return m ? m[1] : null;
    });
  }).catch(function () { return null; });
}

function isit() {
  // Bu surumun onbellegi silinmisse (yeni surum etkinlesti) onarilacak bir sey yok: caches.open onu bos yaratirdi
  return caches.has(ONBELLEK).then(function (var_) {
    if (var_) return isitKasa();
  });
}
function isitKasa() {
  return caches.open(ONBELLEK).then(function (kasa) {
    var eksik = [];
    return CEKIRDEK.concat(OYUNLAR).reduce(function (zincir, yol) {
      return zincir.then(function () {
        return kasa.match(yol).then(function (var_) { if (!var_) eksik.push(yol); });
      });
    }, Promise.resolve()).then(function () {
      if (!eksik.length) return;
      return sunucuSurumu().then(function (surum) {
        if (surum !== SURUM) return;   // cevrimdisi ya da baska yayin: dokunma
        return eksik.reduce(function (zincir, yol) {
          return zincir.then(function () {
            return surumluGetir(yol).then(function (yanit) {
              return kasa.put(yol, yanit);
            }).catch(function () { /* cevrimdisi ya da hata: sonraki acilista yeniden denenir */ });
          });
        }, Promise.resolve());
      });
    });
  });
}

self.addEventListener('message', function (olay) {
  var tur = olay.data && olay.data.tur;
  if (tur === 'gec') self.skipWaiting();
  else if (tur === 'isit') olay.waitUntil(isit());
});

// --- index.html: once onbellek ---
// Onbellekteki sayfa, ayni onbellekteki js/css ile ayni yayindandir; aga hic
// bakilmaz (yeni yayin yeni calisanla gelir). Anahtar sabit 'index.html':
// kapsam koku, 'index.html' ve sorgu dizgili (?utm_source=...) gezinmeler
// hep ayni sayfayi bulur.
// Onbellekte sayfa yoksa (olagandisi: tarayici onbellegi silmis) agdan
// getirilir ama onbellege YAZILMAZ: agdaki sayfa onbellekte kalmis js/css ile
// ayni yayindan olmayabilir. Eksikleri, surum denetimiyle, isit() tamamlar
// (sayfa acilinca 'isit' yollar). Ag da yoksa baska surumun onbellegindeki
// sayfa (o surumun js/css'i de statik() son caresiyle bulunur), o da yoksa kisa
// bir cevrimdisi sayfasi doner.
function cevrimdisiSayfa() {
  return new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">' +
    '<title>All in Together</title><p style="font-family:sans-serif;text-align:center;margin-top:40vh">' +
    'Ba&#287;lant&#305; yok. &#304;nternete ba&#287;lan&#305;p yeniden dene.</p>',
    { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
}

// --- onbellek okuma / yazma ---
// Okuma caches.match(..., { cacheName }) ile: caches.open silinmis onbellegi BOS
// olarak yeniden yaratirdi. Yeni surum etkinlesip bizim onbellegimizi sildikten
// sonra da bu calisan bir sure istek isleyebilir (Chrome gezinme sirasinda eski
// calisani durdurup yeniden baslatabiliyor); o zaman kendi onbellegi yoktur.
function kendinde(istek, ayar) {
  var a = { cacheName: ONBELLEK };
  if (ayar && ayar.ignoreSearch) a.ignoreSearch = true;
  return caches.match(istek, a);
}
// Son care (ag da yoksa): baska surumun onbellegi. Sira hep: kendi onbellegi,
// ag, diger surumler. Bulunamazsa ilk hata (ag hatasi) gecer.
function digerSurumde(istek, ayar, hata) {
  return caches.match(istek, ayar).then(function (b) { if (b) return b; throw hata; });
}
// Yazma yalniz bu surumun onbellegi hala varsa: silinmis onbellek yeniden yaratilmaz.
// Hata (kota vb.) yanitin kendisini etkilemez.
function yaz(istek, yanit) {
  return caches.has(ONBELLEK).then(function (var_) {
    if (var_) return caches.open(ONBELLEK).then(function (kasa) { return kasa.put(istek, yanit); });
  }).catch(function () {});
}

function gezinme(olay) {
  var agdan = function () {
    return fetch(olay.request).catch(function () {
      return caches.match('index.html').then(function (b) { return b || cevrimdisiSayfa(); });
    });
  };
  return kendinde('index.html').then(function (bulunan) {
    return bulunan || agdan();
  }, agdan);
}

// --- uygulama disi sayfalar (gizlilik.html): once ag, yoksa onbellek ---
// index.html'in yolundan (gezinme) GECMEZ: o yol her gezinmeye onbellekteki
// 'index.html'i dondurur, gizlilik sayfasi hic acilmazdi.
// Agdan gelen yanit da temizYanit'ten gecer (yonlendirilmis yanit gezinmeye verilmez).
function digerSayfa(istek) {
  return fetch(istek).then(function (yanit) {
    if (!yanit || !yanit.ok || yanit.type !== 'basic') return yanit;
    return temizYanit(yanit).then(function (temiz) {
      yaz(istek, temiz.clone());
      return temiz;
    });
  }).catch(function () {
    var ara = { ignoreSearch: true };
    return kendinde(istek, ara).then(function (b) {
      return b || caches.match(istek, ara);
    }).then(function (b) {
      return b || kendinde('index.html');
    }).then(function (b) {
      return b || caches.match('index.html');
    });
  });
}

// Gezinme uygulamanin kendisine mi (kapsam koku ya da index.html)?
function uygulamaMi(url) {
  var kok = new URL(self.registration.scope).pathname;
  if (url.pathname.indexOf(kok) !== 0) return false;
  var goreli = url.pathname.slice(kok.length);
  return goreli === '' || goreli === 'index.html';
}

// --- statik dosyalar: once onbellek ---
function statik(istek) {
  return kendinde(istek).then(function (bulunan) {
    if (bulunan) return bulunan;
    return fetch(istek).then(function (yanit) {
      if (yanit && yanit.ok && yanit.type === 'basic') yaz(istek, yanit.clone());
      return yanit;
    }, function (hata) {
      return digerSurumde(istek, undefined, hata);
    });
  });
}

self.addEventListener('fetch', function (olay) {
  var istek = olay.request;
  if (istek.method !== 'GET') return;
  var url = new URL(istek.url);
  if (url.origin !== self.location.origin) return;                 // baska kaynaklara karisma
  if (url.pathname.indexOf('/.well-known/') >= 0) return;          // assetlinks hep agdan
  // surum.json (1.0.6 ve oncesindeki "Yeni surum var" karti okur; yeni surumler js/guncelleme.js kullanir): NETWORK-ONLY. Onbellege hic yazilmaz / okunmaz, her zaman agdan (cache:'no-store');
  // ag yoksa istek hata verir (uyari sessizce atlanir). Onbellek listelerinde de yoktur.
  if (url.pathname.slice(-11) === '/surum.json') { olay.respondWith(fetch(istek, { cache: 'no-store' })); return; }
  if (istek.mode === 'navigate') {
    olay.respondWith(uygulamaMi(url) ? gezinme(olay) : digerSayfa(istek));
    return;
  }
  olay.respondWith(statik(istek));
});
