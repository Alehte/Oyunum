// atesBocegiOyun.js — Ates Bocegi arayuzu: canvas cizimi, girdi, ses, kayit ve jeton koprusu.
// Oyun kurallari, uretici ve ekonomi hesaplari js/atesBocegi.js icindedir (AYAR orada);
// burasi durumu cizer, girdiyi iletir ve koşu bitince sonucu kayda yazar.
//
// Disariya acilan arayuz: window.AtesBocegiOyun = { start, dur, temaDegisti, sifirla }
// Kayit: AppProgress.atesBocegi = { rekor, kosu, gun, gunJeton, bo? }
//   bo (OPSIYONEL): ikinci sans teklifi / reklami suresince bekleyen odeme { p: puan, t: toz }.
//   Uygulama o an kapanirsa oyun bir sonraki yuklenisinde odenir (bkz. eskiOdemeyiTamamla).
// Bolge secimi (7.2, tasarim 15): AYRI anahtar 'ait_suzul_bolge' = { v:1, enYuksek, son } (ilerleme / market kaydina girmez).
(function () {
  'use strict';

  var AB = window.AtesBocegi;
  if (!AB) { console.error('atesBocegiOyun.js: atesBocegi.js yuklenmemis'); return; }

  var AYAR = AB.AYAR, D = AYAR.dunya, M = AYAR.hareket, AD = AYAR.adalet;
  var W = D.W, H = D.H, XB = D.X_BOCEK, DT = D.DT;
  // Gorunen genislik (boyutla): olcek yukseklige gore (H sabit), GA = tuval genisligi (dunya birimi, >= W; daha dar
  // ekranda genislige sigar, ust/alt bant kalir: BY birim). Oyun dunyasi GW = min(GA, GW_MAX) (20:9); GW..GA ve bantlar
  // yalniz atmosfer (arka plan + karanlik; bantlarda arka plan dikey aynalanir). Bocek solda (XB); ek genislik saga, ileriye
  // acilir. Cekirdegin uretim ufku GW_MAX'in otesinde.
  var GW_MAX = H * D.ORAN_MAX, GW = W, GA = W, BY = 0;
  var BOMBA_ON = AYAR.uretici.BOMBA_ON_ISARET;   // 13: bomba on isareti (birim; cekirdek kacis modeli ayni degeri kullanir)
  var KENAR_SOLMA = 6;                // GW sinirindaki kendi isikli nesne (bomba) bu kadar birimde belirir (yalniz GA > GW_MAX)

  // ---------------------------------------------------------------
  // CIZIM SABITLERI (denge degil; gorunum ve dongu)
  // ---------------------------------------------------------------
  var MAKS_ADIM = 12;                 // kare basina en cok adim (tasarim 3.1); asan birikim atilir
  var MAKS_FARK = 0.1;                // bir karenin birikime en cok katkisi (sn)
  var DEKOR_SIZINTI = 0.11;           // karanlik tam opak; yalniz arka plan dekoru isigin disinda bu oranda (%8-15) sizar. Dunya nesneleri sizmaz
  var ENGEL_DOLGU = '#0B0F14', ENGEL_KENAR = '#E9EDF2', KENAR_PX = 1.25;   // yerlesik engel renkleri; tema pal.engel ile verir (tasarim 12.3)
  // Tehlike taban renkleri (tasarim 11.5, 11.7): tema yalniz tonlar (TEHLIKE_KARISIM / BITKI_KARISIM, 12.3); silüet ve koyu kontur dili sabit.
  // Kontrast: tools/atesBocegiTemaTest.js
  var BOMBA_KENAR = '#FF9566', BOMBA_CEKIRDEK = '#FF9A1F';       // bomba: koyu kure (engel dolgusu) + acik kenar + cekirdek
  var UNLEM_RENK = '#FFB02E';                                      // sarmasik uyarisi (unlem, koyu isaret engel dolgusu)
  var SARMASIK_GOVDE = '#7FBF3F', SARMASIK_YAPRAK = '#B6E26B';     // sarmasik (koyu dis cizgi engel dolgusu)
  var SILUET_CIZGI = [0.8, 0.8], SILUET_YOK = [];                  // sarmasik hayalet silueti kesik cizgi (onceden kurulu, kare basina dizi uretilmez)
  var BOMBA_DIKEN = 8;                                             // diken sayisi (renk korlugunde sekil ayrimi: toz duz daire)
  var KATMAN = { mantarKap: 0.3, mantarHale: 0.16, ay: 0.12, sis: 0.5, sisAlfa: 0.14, uzak: 0.22, huzme: 0.16, sisBant: 0.16, yakin: 0.42 };   // arka plan katman karisimlari (test okur)
  var UZAK_MAVI = '#7F98C0';                                        // yerlesik uzak katman tonu (soluk mavi); tema pal.uzak ile verir
  var BOCEK_KOYU = '#1A1410', BOCEK_KIN = '#2E2219', BOCEK_PLAKA = '#3A2C20', BOCEK_KANAT = '#FFFFFF';   // yerlesik bocek govdesi (tema pal.govde; toz cekirdegi her temada BOCEK_KANAT)
  var BOLGE_TON = ['#24402F', '#2E2A44', '#1F3F4C', '#3A4031'];            // yerlesik bolge tonlari: orman, magara, nehir, bataklik (tema pal.bolgeler)
  var PARALAKS = [0.2, 0.5, 1];       // uc katmanin hiz carpani
  var ISIK_KARISIM = 0.12;            // zemine isik tonu bindirme (tasarim 5)
  var HALO_TEPE = 1.07;               // halo halkasinin en yogun yeri (R'nin kati); halka R ile KARARTMA*R arasinda, cember icine girmez (12.3)
  var IZ_SANIYE = 0.5, IZ_ORNEK = 30, IZ_ALFA = 0.6;
  var PARCACIK_TAVAN = 24, PARCACIK_OMUR = 0.6, PARCACIK_HIZ = 40, PATLAMA_YUVA = 8;   // son PATLAMA_YUVA yuva lav izine verilmez (bomba patlamasi icin ayrilir)
  var BOLGE_GECIS = 1.5;              // arka plan capraz gecis suresi (sn)
  var SONME_SN = 0.85;                // isik sonme suresi (sn); sonra sonuc karti
  var SONME_AZ_SN = 0.3;              // azaltilmis hareket: kisa ve sade
  var SONME_YAVAS = 0.5;              // sonerken dunyanin kalan kayma hizi (ilk andaki hizin orani)
  // Zemin olumu (tasarim 12.1, Mario tarzi): dunya donar; bocek kisa yukari sicrar, ters doner, isigi yavasca
  // sonerken asagi, ekran disina duser; sonra normal sonuc karti. Azaltilmis harekette SONME_AZ_SN sade sonme.
  var ZEMIN_OLUM_SN = 1.3, ZEMIN_SICRAMA = 7, ZEMIN_SICRAMA_SN = 0.3;   // toplam sure, sicrama yuksekligi (birim) ve tepeye varis
  // Sersemlik efekti: bocegin ustunde donen yildiz halkasi (renk temadan: pal.vurgu); azaltilmis harekette donmez.
  var SERSEM_YILDIZ = 3, SERSEM_HALKA_RX = 2.6, SERSEM_HALKA_RY = 0.8, SERSEM_YILDIZ_R = 0.75, SERSEM_DONUS = 6;   // rad/sn

  // Yerlesik palet: varsayilan temanin gorunumu. Tema alanlari (tasarim 12.3) eksikse buradaki degerler kullanilir;
  // engel / bolge / bocek / tehlike sabitleri (yukarida) yalniz yerlesik degerlerdir, cizim temadan cozulen `rk`'yi kullanir.
  var YERLESIK = {
    isik: '#FFE27A', toz: '#FFF3B0', vurgu: '#9BE86B', karanlik: '#05080D',
    iz: { renk: '#FFD24A', sekil: 'cizgi' }, animasyon: '',
    bolgeler: BOLGE_TON,
    engel: { dolgu: ENGEL_DOLGU, kenar: ENGEL_KENAR },
    govde: { koyu: BOCEK_KOYU, kin: BOCEK_KIN, plaka: BOCEK_PLAKA, kanat: BOCEK_KANAT },
    uzak: UZAK_MAVI
  };
  var IZ_SEKILLER = { cizgi: 1, damla: 1, baklava: 1, akkor: 1 };
  var HALO_HALKA_TAVAN = 0.3;          // isik cemberi kenar halkasi en yuksek opaklik (market.js ile ayni)
  // Tehlike tonlama (tasarim 12.3): sabit tehlike rengi temanin tehlike tonuna bu oranda karisir (silüet ve kontur sabit).
  var TEHLIKE_KARISIM = 0.15, BITKI_KARISIM = 0.25;

  function q(id) { return document.getElementById(id); }
  var ekran = q('screen-ates'), alan = q('abAlan'), tuval = q('abTuval');
  if (!ekran || !alan || !tuval || !tuval.getContext) { console.error('atesBocegiOyun.js: ekran ogeleri yok'); return; }
  var ctx = tuval.getContext('2d');
  var puanEl = q('abPuan'), rekorEl = q('abRekor'), carpanEl = q('abCarpan'), isikEl = q('abIsik');
  var ipucuEl = q('abIpucu'), durEl = q('abDuraklat'), sonEl = q('abSonuc');
  var sonBaslik = q('abSonBaslik'), sonAlt = q('abSonAlt');
  var geriSayimEl = q('abGeriSayim');   // ikinci sans geri sayimi (eski onbellekli index.html'de yoksa sayi gosterilmez)
  var bolgeEl = q('abBolge');           // 13: kademe gecisinde "Bolge N" yazisi (eski onbellekli index.html'de yoksa gosterilmez)
  var BOLGE_YAZI_SN = 1.5, bolgeKalan = 0;   // yazi suresi (sn; CSS animasyonuyla ayni), kalan sure

  // ---------------------------------------------------------------
  // ACILIS YAZISI VE BOLGE SECIMI (7.1 / 7.2, tasarim 15)
  // ---------------------------------------------------------------
  // Acilis katmani (#abIpucu): kosu baslamadan saydam karartma + kisa yazi; dokununca baslar. enYuksekBolge >= 2 ise ayni katmanda
  // "Nereden baslamak istersin?" ve Bolge 1..5 dugmeleri (ulasilmamis: disabled, soluk). Dugme kosuyu hemen o bolgeden baslatir;
  // tuvale dokunmak vurgulu (son secilen) bolgeden baslatir. Eski onbellekli index.html'de ogeler yoksa yalniz Bolge 1 (eskisi gibi).
  var BOLGE_METIN = ['', 'Işığı topla, karanlığa dikkat et.', 'Hız ve ışığın tükenişi artar.', 'Örümcek ve çekirge yolunu keser.',
                     'Işıklar dağılır, yolu bulmak zorlaşır.', 'Hepsi bir arada; ilerledikçe zorlaşır.'];
  // Tema ek cumlesi (secim katmaninda; en cok 6 kelime). Anahtar: AppMarket.seciliId('ates'); bilinmeyen tema varsayilana duser.
  var TEMA_CUMLE = {
    varsayilan: 'Gece ormanı seni bekliyor.',
    toprak: 'Islak toprak kokusu, sıcak ışık.',
    buz: 'Donmuş gölün üstünde süzül.',
    kumsal: 'Sığ suyun parıltısıyla ilerle.',
    limon: 'Limon bahçesinde serin bir gece.',
    murekkep: 'Mürekkep dağılmadan yolunu çiz.',
    kiraz: 'Kiraz çiçekleri arasından süzül.',
    sedef: 'İnci ışığı yolunu gösterir.',
    obsidyen: 'Kara camın parıltısında yol al.',
    cini: 'Çini desenleri arasından geç.',
    vitray: 'Renkli camların ardından ışık sızar.',
    tavus: 'Tavus tüylerinin ışıltısını izle.',
    lav: 'Lav akarken serin kal.'
  };
  // Kayit (ayri anahtar): { v:1, enYuksek: 1..5 tamsayi, son: 1..enYuksek }. Yok / bozuk: enYuksek 1, son 1 (ilk ilerlemede yazilir).
  // v > 1 (daha yeni surum): okunmaz, uzerine yazilmaz. Mevcut kayittan turetme yok: ilerleme kaydinda yalniz rekor PUANI var
  // (mesafe saklanmiyor) ve puan mesafeyi gostermez (toz / kivilcim / carpan; yalniz mesafe <= 4 * puan ust siniri).
  var BOLGE_ANAHTAR = 'ait_suzul_bolge', BOLGE_SAYI = AYAR.zorluk.KADEME.length;
  var bolgeKayit = { enYuksek: 1, son: 1, yaz: true }, bolgeBellek = null;   // bolgeBellek: depo yoksa (oturum boyu)
  var kosuBolge = 1, kosuTohum = 0, secimAcik = false;
  var acBolgeEl = q('abAcBolge'), secimEl = q('abSecim'), secimTemaEl = q('abSecimTema'), secimDugme = [null];
  (function () { for (var i = 1; i <= BOLGE_SAYI; i++) secimDugme.push(q('abSecB' + i)); })();
  function tamBolge(n) { return typeof n === 'number' && Math.floor(n) === n && n >= 1 && n <= BOLGE_SAYI; }
  function bolgeKayitCoz(v) {
    var o = { enYuksek: 1, son: 1, yaz: true };
    if (!v || typeof v !== 'object' || Array.isArray(v)) return o;
    if (typeof v.v === 'number' && v.v > 1) { o.yaz = false; return o; }
    if (v.v !== 1 || !tamBolge(v.enYuksek)) return o;
    o.enYuksek = v.enYuksek;
    if (tamBolge(v.son) && v.son <= v.enYuksek) o.son = v.son;
    return o;
  }
  function depoOku() {
    try {
      var S = window.AppStore, L = window.localStorage, v;
      if (S && typeof S.get === 'function') return S.get(BOLGE_ANAHTAR, null);   // core.js: JSON; bozuk metin -> null
      if (L) { v = L.getItem(BOLGE_ANAHTAR); return v === null ? null : JSON.parse(v); }
    } catch (e) { return null; }
    return bolgeBellek;
  }
  function depoYaz(v) {
    try {
      var S = window.AppStore, L = window.localStorage;
      if (S && typeof S.set === 'function') { S.set(BOLGE_ANAHTAR, v); return; }
      if (L) { L.setItem(BOLGE_ANAHTAR, JSON.stringify(v)); return; }
    } catch (e) { /* kota / gizli mod: oturum boyu bellekte */ }
    bolgeBellek = v;
  }
  function bolgeKaydet() { if (bolgeKayit.yaz) depoYaz({ v: 1, enYuksek: bolgeKayit.enYuksek, son: bolgeKayit.son }); }
  // Kosuda gercekten yeni bolgeye gecildi (kademe olayi; baslangic bolgesi olay vermez, sayilmaz)
  function bolgeUlasti(k) {
    if (!tamBolge(k) || k <= bolgeKayit.enYuksek) return;
    bolgeKayit.enYuksek = k; bolgeKaydet();
  }
  function temaCumlesi() {
    var id = '';
    try { if (window.AppMarket && AppMarket.seciliId) id = AppMarket.seciliId('ates'); } catch (e) { id = ''; }
    return Object.prototype.hasOwnProperty.call(TEMA_CUMLE, id) ? TEMA_CUMLE[id] : TEMA_CUMLE.varsayilan;
  }
  // Katman kapaliyken bolge dugmeleri odaklanamaz (tabIndex -1; eski WebView'da da calisir), acilinca geri gelir (acilisYaz).
  function secimOdak(acik) {
    for (var i = 1; i <= BOLGE_SAYI; i++) if (secimDugme[i]) secimDugme[i].tabIndex = acik ? 0 : -1;
  }
  function acilisYaz() {
    var i, b, kilit;
    if (acBolgeEl) acBolgeEl.textContent = 'Bölge ' + kosuBolge + ' · ' + BOLGE_METIN[kosuBolge];
    if (!secimEl) return;
    secimEl.hidden = !secimAcik;
    secimOdak(secimAcik && bekle);
    if (!secimAcik) return;
    if (secimTemaEl) secimTemaEl.textContent = temaCumlesi();
    for (i = 1; i <= BOLGE_SAYI; i++) {
      b = secimDugme[i]; if (!b) continue;
      kilit = i > bolgeKayit.enYuksek;
      b.disabled = kilit;
      b.classList.toggle('kilitli', kilit);
      b.classList.toggle('vurgu', i === kosuBolge);
      b.setAttribute('aria-pressed', i === kosuBolge ? 'true' : 'false');
      b.setAttribute('aria-label', 'Bölge ' + i + (kilit ? ', kilitli' : ''));
    }
  }

  // ---------------------------------------------------------------
  // DURUM
  // ---------------------------------------------------------------
  var durum = null;                   // cekirdek durumu
  var pal = null;                     // etkin palet
  var rk = renkCoz(paletTamamla(YERLESIK));   // paletten cozulen cizim renkleri (gorselKur'da yenilenir)
  var rafId = 0, sonZaman = 0, birikim = 0, zaman = 0, kare = 0;
  var calisiyor = false, duraklatildi = false, bekle = true, bitisIsleniyor = false;
  var kosuNo = 0;                     // her yeni kosu / durdurma ile artar
  var sonme = -1;                     // isik sonme suresi (sn); -1: baslamadi ya da bitti
  var olumTur = '';                   // '' | 'isik' | 'zemin' (cekirdek bitti olayinin sebebi; zeminde dusus animasyonu)
  var basili = false, isaretciler = 0, tusBasili = false;
  var rekor = 0, sonSonuc = null;
  // REKOR ANI (js/efekt.js; yalniz gorsel): kosu basindaki rekorla kurulur, kosu basina bir kez (rekor 0 ise hic). Ikinci sans
  // (canlan) ayni kosudur: izci korunur. Efekt yuklu degilse null. Oyun durumu, carpisma ve cizim koordinatlari etkilenmez.
  var rekorIz = null;
  var hizOnbellek = 24, hizSayac = 0;
  var azHareketOn = false;
  var kanatFaz = 0, adimSayaci = 0;
  // Ikinci sans (reklam): kosu basina bir kez. odemeBekliyor: odeme/kayit teklif sonucuna ertelendi.
  // geriSayim: canlaninca kalan donuk sure (sn). zincirOnce: son adimdan onceki zincir (olumcul hasar zinciri sifirlar).
  var sansKullanildi = false, odemeBekliyor = false, geriSayim = 0, geriSayimSon = 0, zincirOnce = 0;

  // olcu (css px + cihaz px)
  var dpr = 1, cssW = 0, cssH = 0, olcek = 1, ox = 0, oy = 0, S = 1, pxD = 1;   // pxD: 1 cihaz pikseli (dunya birimi)
  var DAL_TAVAN = 24, DAL_PAY = 0.3, dalAnahtar = [], dalTuval = [], dalSira = [], dalSayac = 0;   // dal sprite onbellegi (sinirli LRU)
  // kare basina ayirma olmasin diye hazir nesneler
  var kc = null, kctx = null, karanlikGrad = null, haloGrad = null, ac = null, actx = null;   // ac: arka plan tuvali (kc ile ayni boy; kare basina bir kez cizilir)
  // Dusuk kalite (js/kalite.js): dekor sizintisi (karanligin altindan %11 arka plan) cizilmez; boylece ac / kc ara tuvallerine
  // gerek kalmaz: arka plan dogrudan ana tuvale, karanlik tek radyal gradyan dolgusuyla (ic seffaf -> dis opak karanlik).
  // Oyun alani, isik yaricapi, nesneler ve hale ayni; kare basina tam ekran gecis 9 -> 5 (ve DPR 1).
  // kurSade: gorselKur sade yola gore kurdu (kc / ac 1x1; tam ekran ara tuval ayrilmaz). sade: cizim yolu. Degismez kural:
  // kurSade ise sade de dogru (tam yol kc / ac ister). sade, kurSade olmadan da acik olabilir (kosu ortasinda dusuk kaliteye
  // inis: kc / ac zaten kurulu, yeniden kurulum ertelenir; kaliteDegisti).
  // kaliteBekliyor: kosu surerken gelen kalite degisimi; yeniden boyutlama duraklama / kosu sonu / yeni kosuda (boyutla).
  var sadeGrad = null, sade = false, kurSade = false, kaliteBekliyor = false;
  var katmanlar = [null, null, null, null];   // bolge -> [tuval, tuval, tuval]
  // bolge -> [bant0, bant1, bant2]: katman tuvalinin icerik olan satir araliklari [y0, y1, y0, y1, ...] (kaynak pikseli; bolgeKur
  // sonrasi ayri gorevlerde bir kez bulunur, o zamana kadar [0, th]). Saydam katmanin bos satirlari kare basina kopyalanmaz. dokuUst / dokuAlt: dosemenin dunya y siniri (sade yol:
  // isik dairesinin disi zaten opak karanlik; kare basina cizimden once yazilir, sonra 0 / H'ye doner).
  var katmanBant = [null, null, null, null], dokuUst = 0, dokuAlt = H;
  var sprBocek = null, sprToz = null, sprKivilcim = null, sprBomba = null, sprBombaHale = null;
  var paletAnahtar = '', bocekParlak = '#FFFFFF';
  var gecis = 1, eskiBolge = 0, oncekiBolge = 0;       // arka plan capraz gecisi
  var izM = new Float32Array(IZ_ORNEK + 2), izY = new Float32Array(IZ_ORNEK + 2), izN = 0, izBas = 0;
  var parc = new Float32Array(PARCACIK_TAVAN * 7);   // x, y, vx, vy, yas, omur, bomba(0/1)
  var parcBirikim = 0;
  var sonHud = { puan: -1, rekor: -1, carpan: -1, isik: -1 };

  // ---------------------------------------------------------------
  // YARDIMCILAR
  // ---------------------------------------------------------------
  function fx() { return window.AppFX || null; }
  function ton(a, b, sure, tip, guc) { var f = fx(); if (f) f.tone(a, b, sure, tip, guc); }
  function dizi(notalar, tip) { var f = fx(); if (f) f.seq(notalar, tip); }
  function titret(p) { var f = fx(); if (f) f.vibrate(p); }
  function sesOlay(ad) { var f = fx(); if (f && f.olay) f.olay(ad); }   // ortak ses paleti (core.js SES_OLAY)
  function yaz(n) { return n.toLocaleString('tr-TR'); }
  function azHareket() {
    var p = document.querySelector('.phone');
    if (p) return p.classList.contains('reduced-motion');       // core.js sistem tercihini de icerir
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  function bugun() {                  // market.js bugun() ile ayni bicim
    var d = new Date(), a = d.getMonth() + 1, g = d.getDate();
    return d.getFullYear() + '-' + (a < 10 ? '0' : '') + a + '-' + (g < 10 ? '0' : '') + g;
  }
  function hexMi(s) { return typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s); }
  function hexAyir(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  function hexYap(r, g, b) {
    function t(v) { v = Math.max(0, Math.min(255, Math.round(v))); return (v < 16 ? '0' : '') + v.toString(16); }
    return '#' + t(r) + t(g) + t(b);
  }
  function karistir(a, b, t) {
    var x = hexAyir(a), y = hexAyir(b);
    return hexYap(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
  }
  function rgba(h, a) { var x = hexAyir(h); return 'rgba(' + x[0] + ',' + x[1] + ',' + x[2] + ',' + a + ')'; }
  function tohumUret() { return (Date.now() ^ (Math.random() * 4294967296)) >>> 0; }

  // ---------------------------------------------------------------
  // PALET — tek giris noktasi (C asamasinda AppMarket.isikCoz gelir)
  // ---------------------------------------------------------------
  function paletTamamla(p) {
    var o = { iz: {} }, iz = (p && p.iz) || {}, y = YERLESIK;
    ['isik', 'toz', 'vurgu', 'karanlik'].forEach(function (a) { o[a] = p && hexMi(p[a]) ? p[a] : y[a]; });
    o.iz.renk = hexMi(iz.renk) ? iz.renk : y.iz.renk;
    o.iz.renk2 = hexMi(iz.renk2) ? iz.renk2 : o.iz.renk;
    o.iz.sekil = IZ_SEKILLER[iz.sekil] === 1 ? iz.sekil : 'cizgi';
    o.iz.renkler = [o.iz.renk, o.iz.renk2];
    if (Array.isArray(iz.renkler) && iz.renkler.length > 0 && iz.renkler.every(hexMi)) o.iz.renkler = iz.renkler.slice();
    o.animasyon = p && typeof p.animasyon === 'string' ? p.animasyon : '';
    var bl = p && Array.isArray(p.bolgeler) ? p.bolgeler : [], te = p && p.tehlike && typeof p.tehlike === 'object' ? p.tehlike : {};
    o.bolgeler = y.bolgeler.map(function (d, i) { return hexMi(bl[i]) ? bl[i] : d; });
    o.engel = hexAlanlar(p && p.engel, y.engel);
    o.govde = hexAlanlar(p && p.govde, y.govde);
    o.halo = p && hexMi(p.halo) ? p.halo : o.isik;
    o.haloHalka = p && typeof p.haloHalka === 'number' && p.haloHalka >= 0 && p.haloHalka <= HALO_HALKA_TAVAN ? p.haloHalka : 0;
    o.uzak = p && hexMi(p.uzak) ? p.uzak : y.uzak;
    o.tehlike = { ton: hexMi(te.ton) ? te.ton : '', bitki: hexMi(te.bitki) ? te.bitki : '' };
    return o;
  }
  function hexAlanlar(k, y) {          // y'nin her alani: k'da gecerli hex varsa o, yoksa y'deki (market.js ile ayni)
    var o = {}, a;
    k = k && typeof k === 'object' ? k : {};
    for (a in y) o[a] = hexMi(k[a]) ? k[a] : y[a];
    return o;
  }
  // Temadan cozulen cizim renkleri: palet degisince bir kez (gorselKur); kare basina karisim hesabi yok.
  // Tehlike: taban renk (bomba, unlem, sarmasik sabitleri) temanin tehlike tonuna sabit oranda karisir; ton yoksa aynen.
  function renkCoz(p) {
    var t = p.tehlike.ton, b = p.tehlike.bitki;
    function ton(h, k, x) { return k ? karistir(h, k, x) : h; }
    return {
      dolgu: p.engel.dolgu, kenar: p.engel.kenar,
      bombaKenar: ton(BOMBA_KENAR, t, TEHLIKE_KARISIM), bombaCekirdek: ton(BOMBA_CEKIRDEK, t, TEHLIKE_KARISIM), unlem: ton(UNLEM_RENK, t, TEHLIKE_KARISIM),
      sarGovde: ton(SARMASIK_GOVDE, b, BITKI_KARISIM), sarYaprak: ton(SARMASIK_YAPRAK, b, BITKI_KARISIM),
      koyu: p.govde.koyu, kin: p.govde.kin, plaka: p.govde.plaka, kanat: p.govde.kanat
    };
  }
  function paletOku() {
    var p;
    try {
      p = window.AppMarket && AppMarket.isikCoz ? AppMarket.isikCoz(AppMarket.aktif('ates', 'isik')) : YERLESIK;
    } catch (e) { p = YERLESIK; }
    return paletTamamla(p);
  }

  // ---------------------------------------------------------------
  // ONBELLEKLI GORSELLER (tema ya da boyut degisince yeniden kurulur)
  // ---------------------------------------------------------------
  function yeniTuval(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
    return c;
  }
  function parilti(yaricapDunya, renk) {
    var r = Math.max(2, Math.ceil(yaricapDunya * S)), c = yeniTuval(r * 2, r * 2), x = c.getContext('2d');
    var g = x.createRadialGradient(r, r, 0, r, r, r);
    g.addColorStop(0, rgba(renk, 0.85)); g.addColorStop(0.35, rgba(renk, 0.32)); g.addColorStop(1, rgba(renk, 0));
    x.fillStyle = g; x.fillRect(0, 0, r * 2, r * 2);
    return c;
  }
  function rastgele(tohum) {
    var s = tohum >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var x = s; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  // tum sekiller 3 kopya (x-W, x, x+W): yatay dikissiz dosenir
  function sarmal(c, fn) {
    for (var k = -1; k <= 1; k++) { c.save(); c.translate(k * W, 0); fn(); c.restore(); }
  }
  function elips(c, x, y, rx, ry, renk, a, rot) {
    c.globalAlpha = a; c.fillStyle = renk; c.beginPath(); c.ellipse(x, y, rx, ry, rot || 0, 0, 6.2832); c.fill(); c.globalAlpha = 1;
  }
  function sivri(c, x, gen, boy, yukaridan, renk) {
    c.fillStyle = renk; c.beginPath();
    if (yukaridan) { c.moveTo(x - gen / 2, 0); c.lineTo(x + gen / 2, 0); c.lineTo(x, boy); }
    else { c.moveTo(x - gen / 2, H); c.lineTo(x + gen / 2, H); c.lineTo(x, H - boy); }
    c.fill();
  }

  // Isik huzmesi: tepeden egimli yamuk, alta dogru sonen (gradyan yalniz tuval kurulurken olusur).
  function huzme(c, x, ust, alt, kayma, boy, renk, a) {
    var g = c.createLinearGradient(0, 0, 0, boy);
    g.addColorStop(0, rgba(renk, a)); g.addColorStop(1, rgba(renk, 0));
    c.fillStyle = g; c.beginPath();
    c.moveTo(x - ust / 2, 0); c.lineTo(x + ust / 2, 0); c.lineTo(x + kayma + alt / 2, boy); c.lineTo(x + kayma - alt / 2, boy);
    c.closePath(); c.fill();
  }
  // Yatay sis bandi: tam genislik (dikissiz doser), ortada yogun
  function sisBandi(c, y0, y1, renk, a) {
    var g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, rgba(renk, 0)); g.addColorStop(0.5, rgba(renk, a)); g.addColorStop(1, rgba(renk, 0));
    c.fillStyle = g; c.fillRect(0, y0, W, y1 - y0);
  }
  // Uzak ates bocegi / isiltili nokta: statik, kucuk ve soluk (toz sanilmasin)
  function uzakNokta(c, x, y, r, renk, a) {
    sarmal(c, function () { elips(c, x, y, r * 3, r * 3, renk, a * 0.22, 0); elips(c, x, y, r, r, renk, a, 0); });
  }

  // Bir bolgenin bir paralaks katmani (dunya birimiyle; c olcekli).
  // Derinlik: kat 0 uzak (temanin uzak tonu; yerlesikte soluk mavi), kat 1 orta, kat 2 yakin (koyu siluet). Tum renkler acik'tan (zemin + %15 beyaz) koyu kalir.
  function katmanCiz(c, bolge, kat, zemin) {
    var r = rastgele(bolge * 31 + kat * 7 + 11), i, x, y, n, w;
    var koyu = karistir(zemin, '#000000', kat === 0 ? 0.15 : 0.07), acik = karistir(zemin, '#FFFFFF', 0.15);
    var uzak = karistir(zemin, pal.uzak, KATMAN.uzak), yakin = karistir(zemin, '#000000', KATMAN.yakin), nokta = karistir(zemin, pal.vurgu, KATMAN.mantarKap);
    var renk = kat === 2 ? yakin : (kat === 0 ? uzak : koyu);
    if (kat === 0) { c.fillStyle = zemin; c.fillRect(0, 0, W, H); }
    c.lineCap = 'round';
    if (bolge === 0) {                                   // gece ormani
      if (kat < 2) {
        n = kat === 0 ? 9 : 5;
        for (i = 0; i < n; i++) {
          x = (i + r() * 0.6) * W / n; w = (kat === 0 ? 1.8 : 2.2) + r() * 1.5;
          sarmal(c, function () { c.fillStyle = renk; c.fillRect(x - w / 2, 0, w, H); });
          if (kat === 1) {                               // yan dal
            y = 20 + r() * 40; var dy = (r() - 0.5) * 8, dx = (r() < 0.5 ? -1 : 1) * (4 + r() * 4);
            sarmal(c, function () { c.strokeStyle = renk; c.lineWidth = 0.9; c.beginPath(); c.moveTo(x, y); c.lineTo(x + dx, y + dy - 6); c.stroke(); });
          }
        }
        if (kat === 0) {
          for (i = 0; i < 4; i++) huzme(c, 6 + i * 13 + r() * 5, 1 + r(), 3 + r() * 3, 6 + r() * 6, 80, acik, KATMAN.huzme);
          for (i = 0; i < 7; i++) uzakNokta(c, r() * W, 20 + r() * 60, 0.22, nokta, 0.7);
        } else sisBandi(c, 62, 100, acik, KATMAN.sisBant);
      } else {
        for (i = 0; i < 12; i++) {                       // yaprak kumeleri: ustte asili, altta egrelti
          x = r() * W; y = i % 2 ? 1 + r() * 8 : H - 1 - r() * 6; w = 2 + r() * 2; var ry = 1 + r(), rot = r() * 3;
          sarmal(c, function () { elips(c, x, y, w, ry, renk, 0.95, rot); });
        }
        c.strokeStyle = renk; c.lineWidth = 0.55;
        for (i = 0; i < 9; i++) {                        // egrelti kollari
          x = r() * W; var kol = 3 + r() * 5, e0 = r() - 0.5;
          sarmal(c, function () {
            c.beginPath();
            c.moveTo(x, H); c.quadraticCurveTo(x - 2 + e0 * 4, H - kol, x - 4 + e0 * 6, H - kol - 2);
            c.moveTo(x, H); c.quadraticCurveTo(x + 2 + e0 * 4, H - kol, x + 4 + e0 * 6, H - kol - 2);
            c.moveTo(x, H); c.lineTo(x + e0 * 2, H - kol - 3);
            c.stroke();
          });
        }
      }
    } else if (bolge === 1) {                            // mantar magarasi
      if (kat < 2) {
        n = kat === 0 ? 8 : 10;
        for (i = 0; i < n; i++) {
          x = (i + r() * 0.7) * W / n; w = 4 + r() * 5;
          var bo = (kat === 0 ? 16 : 9) + r() * 14, ust = i % 2 === 0;
          sarmal(c, function () { sivri(c, x, w, bo, ust, renk); });
        }
        if (kat === 0) {
          huzme(c, 14 + r() * 8, 1.4, 6, -3, 70, acik, KATMAN.huzme * 0.8);
          huzme(c, 34 + r() * 8, 1, 5, 4, 60, acik, KATMAN.huzme * 0.7);
          for (i = 0; i < 8; i++) uzakNokta(c, r() * W, 4 + r() * 30, 0.2, nokta, 0.8);       // tavan kurtlari
        } else sisBandi(c, 66, 100, acik, KATMAN.sisBant);
      } else {
        var kap = karistir(zemin, pal.vurgu, KATMAN.mantarKap);
        for (i = 0; i < 4; i++) { x = (i + r() * 0.7) * W / 4; w = 3 + r() * 3; var bo2 = 6 + r() * 7; sarmal(c, function () { sivri(c, x, w, bo2, false, renk); }); }
        for (i = 0; i < 3; i++) { x = (i + r() * 0.7) * W / 3; w = 3 + r() * 2; var bo3 = 4 + r() * 4; sarmal(c, function () { sivri(c, x, w, bo3, true, renk); }); }
        for (i = 0; i < 7; i++) {
          x = r() * W; w = 1.4 + r() * 1.6; y = H - 1;
          sarmal(c, function () {
            c.fillStyle = koyu; c.fillRect(x - 0.3, y - w * 1.6, 0.6, w * 1.6);
            elips(c, x, y - w * 1.6, w * 1.6, w * 0.9, rgba(pal.vurgu, KATMAN.mantarHale), 1, 0);
            c.fillStyle = kap; c.beginPath(); c.ellipse(x, y - w * 1.6, w, w * 0.7, 0, Math.PI, 0); c.fill();
          });
        }
      }
    } else if (bolge === 2) {                            // nehir kiyisi
      if (kat === 0) {
        n = 6;                                           // uzak tepeler (soluk mavi siluet), uc uca dikissiz
        var ys = [];
        for (i = 0; i < n; i++) ys.push(46 + r() * 14);
        c.fillStyle = uzak; c.beginPath(); c.moveTo(0, H);
        for (i = 0; i <= n; i++) c.lineTo(i * W / n, ys[i % n]);
        c.lineTo(W, H); c.closePath(); c.fill();
        elips(c, 33, 16, 12, 12, acik, 0.07, 0);
        elips(c, 33, 16, 6, 6, karistir(zemin, '#FFFFFF', KATMAN.ay), 1, 0);
        huzme(c, 33, 3, 10, -4, 70, acik, KATMAN.huzme * 0.6);
      } else if (kat === 1) {
        c.strokeStyle = acik; c.globalAlpha = 0.5; c.lineWidth = 0.35;
        for (i = 0; i < 16; i++) {
          x = r() * W; y = 52 + r() * 40; w = 5 + r() * 8;
          sarmal(c, function () { c.beginPath(); c.moveTo(x, y); c.lineTo(x + w, y); c.stroke(); });
        }
        c.globalAlpha = 1;
        sisBandi(c, 44, 66, acik, KATMAN.sisBant);
      } else {
        c.strokeStyle = renk; c.lineWidth = 0.5;
        for (i = 0; i < 22; i++) {
          x = r() * W; y = 8 + r() * 14; w = (r() - 0.5) * 3;
          sarmal(c, function () { c.beginPath(); c.moveTo(x, H); c.quadraticCurveTo(x + w * 0.2, H - y * 0.6, x + w, H - y); c.stroke(); });
          if (i % 3 === 0) sarmal(c, function () { elips(c, x + w, H - y, 0.35, 1.1, renk, 1, 0); });   // sazlik basi
        }
      }
    } else {                                             // sisli bataklik
      if (kat === 0) {
        for (i = 0; i < 5; i++) { x = (i + 0.5) * W / 5; y = 8 + r() * 6; sarmal(c, function () { elips(c, x, H, 14, y, renk, 1, 0); }); }
        c.strokeStyle = renk; c.lineWidth = 0.7;
        for (i = 0; i < 6; i++) {                        // uzak olu agaclar
          x = r() * W; y = 30 + r() * 20; w = (r() - 0.5) * 3;
          sarmal(c, function () { c.beginPath(); c.moveTo(x, H - 8); c.lineTo(x + w, y); c.moveTo(x + w * 0.6, y + 8); c.lineTo(x + w + 2.5, y + 3); c.stroke(); });
        }
        huzme(c, 25, 3, 12, 2, 60, acik, KATMAN.huzme * 0.5);
        for (i = 0; i < 5; i++) uzakNokta(c, r() * W, 40 + r() * 40, 0.22, nokta, 0.8);       // bataklik isiklari
      } else if (kat === 1) {
        c.strokeStyle = renk; c.lineWidth = 1.1;
        for (i = 0; i < 7; i++) {
          x = (i + r() * 0.6) * W / 7; y = 24 + r() * 18; w = (r() - 0.5) * 8;
          sarmal(c, function () { c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + w, y * 0.3, x - w, y * 0.7, x + w * 0.5, y); c.stroke(); });
        }
        sisBandi(c, 56, 90, acik, KATMAN.sisBant);
      } else {
        var sis = karistir(zemin, '#FFFFFF', KATMAN.sis);
        for (i = 0; i < 6; i++) {
          x = r() * W; y = 12 + r() * 76; w = 10 + r() * 6; var ry2 = 1.6 + r();
          sarmal(c, function () { elips(c, x, y, w, ry2, sis, KATMAN.sisAlfa, 0); });
        }
        c.strokeStyle = renk; c.lineWidth = 0.9;
        for (i = 0; i < 4; i++) {
          x = r() * W; w = (r() - 0.5) * 6; y = 16 + r() * 6;
          sarmal(c, function () { c.beginPath(); c.moveTo(x, H); c.quadraticCurveTo(x + w, H - 8, x + w * 0.4, H - y); c.stroke(); });
        }
      }
    }
  }

  var ARKA_DPR = 1.5;                 // arka plan cozunurlugu (bellek icin cihaz DPR'inden dusuk)
  // Paralaks katmanlari kare basina 6 kez dosenir. 1,5 cozunurlukten 2'ye olcekli drawImage yazilim canvas'ta karenin en pahali
  // isiydi (olcum, suzul-b5 4x: katmanlar ~88 / 163 ms). Katman tuvali cihaz cozunurlugunde kurulur ve dosemede x tam cihaz
  // pikseline yuvarlanirsa kopya olceksiz (1:1) ve hizli olur (kare 163 -> 90 ms); yalniz ikisi birlikte etkili. Bellek: tek
  // katman ARKA_PIKSEL_TAVAN'i asarsa (genis/tablet), cihaz bellegi < 4 GB ise ya da bilinmiyorsa (navigator.deviceMemory yok:
  // Safari / Firefox) eskisi gibi ARKA_DPR (12 tuval).
  var ARKA_PIKSEL_TAVAN = 1.3e6, katmanTam = false;
  function bolgeKur(b) {              // yalniz ilk gerektiginde; bir kez cizilir
    var zemin = karistir(pal.bolgeler[b], pal.isik, ISIK_KARISIM);       // bolge tonu temadan (12.3); kimlik katman sekilleriyle korunur
    var bel = Number((window.navigator || {}).deviceMemory);      // yoksa NaN: muhafazakar (tam cozunurluk yok)
    var d = (olcek * W * dpr) * (olcek * H * dpr) <= ARKA_PIKSEL_TAVAN && bel >= 4 ? dpr : Math.min(dpr, ARKA_DPR);
    // tam cozunurluk: d cihaz DPR'ine esit (dusuk kalitede DPR 1 <= ARKA_DPR oldugu icin bellek kosulundan bagimsiz). Tuval olcusu
    // yukari yuvarlanir ve dosemede olceksiz (tuval pikseli = cihaz pikseli) kopyalanir: W * S kesirli olunca da 1:1 kalir, dosemeler
    // arasinda bosluk olmaz (en cok 1 piksel ust uste biner; desen W periyotlu).
    katmanTam = d === dpr;
    var tw = katmanTam ? Math.ceil(olcek * W * d - 1e-6) : Math.round(olcek * W * d), th = katmanTam ? Math.ceil(olcek * H * d - 1e-6) : Math.round(olcek * H * d);
    var k, c, x, set = [], bant = [];
    for (k = 0; k < 3; k++) {
      // kat 0 tam opak (zemin dolgusu): alpha:false ile yazilim canvas'ta kopya karistirmasiz (ayni pikseller)
      c = yeniTuval(tw, th); x = k === 0 ? c.getContext('2d', { alpha: false }) : c.getContext('2d');
      x.scale(tw / W, th / H);
      katmanCiz(x, b, k, zemin);
      set.push(c);
      bant.push([0, th]);                                         // once tum katman; saydam katlarin bandi kurulumdan sonra (bantSirala)
    }
    katmanlar[b] = set; katmanBant[b] = bant;
    bantSira.push(b, 1, b, 2); if (!bantZaman) bantZaman = setTimeout(bantSiradaki, 0);
  }
  // Saydam katmanin icerik satirlari: katman en cok BANT_SATIR satirlik (dunya biriminde 0,5) ayri kucuk bir CPU tuvaline yeniden
  // cizilir ve alfasi taranir (kenar yumusatmasi icerige dokunan her satiri isaretler); asil katman tuvali okunmaz (GPU tuvalinden
  // geri okuma yok). Araliklar BANT_PAY satir payli, aradaki bosluk BANT_BIRLES satirdan kisaysa birlesir (az drawImage). Okuma
  // olmazsa tum katman. Kurulum maliyeti katman basina ~20 000 piksel tarama (cozunurlukten bagimsiz).
  var BANT_SATIR = 200, BANT_PAY = 3, BANT_BIRLES = 12, bantTuval = null, bantCtx = null;   // tarama tuvali: tek, ilk gerektiginde
  // Bantlar kurulumun (ekran acilisi) uzun gorevini buyutmesin: her katman ayri bir gorevde bulunur; o zamana kadar tum katman
  // kopyalanir (ayni pikseller). Sira [bolge, kat, ...]; gorselKur yeniden kurarsa eski sira bosaltilir.
  var bantSira = [], bantZaman = 0;
  function bantSiradaki() {
    bantZaman = 0;
    if (!bantSira.length) return;
    var b = bantSira.shift(), k = bantSira.shift(), set = katmanlar[b];
    if (set && katmanBant[b]) katmanBant[b][k] = bantBul(b, k, karistir(pal.bolgeler[b], pal.isik, ISIK_KARISIM), set[k].height);
    if (bantSira.length) bantZaman = setTimeout(bantSiradaki, 0);
  }
  function bantBul(b, kat, zemin, th) {
    var h = Math.max(8, Math.min(th, BANT_SATIR)), w = Math.max(8, Math.round(h * W / H)), k = th / h, x, d, y, i, j, dolu, bas = -1, a = [], s0, s1, n;
    try {
      if (!bantCtx) { bantTuval = yeniTuval(w, h); bantCtx = bantTuval.getContext('2d', { willReadFrequently: true }); }
      if (bantTuval.width !== w || bantTuval.height !== h) { bantTuval.width = w; bantTuval.height = h; }
      x = bantCtx;
      x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.clearRect(0, 0, w, h);
      x.scale(w / W, h / H);
      katmanCiz(x, b, kat, zemin);
      d = x.getImageData(0, 0, w, h).data;
    } catch (e) { return [0, th]; }
    for (y = 0; y <= h; y++) {
      dolu = false;
      if (y < h) for (i = y * w * 4 + 3, j = 0; j < w; j++, i += 4) if (d[i] !== 0) { dolu = true; break; }
      if (dolu) { if (bas < 0) bas = y; continue; }
      if (bas < 0) continue;
      s0 = Math.max(0, Math.floor(bas * k) - BANT_PAY); s1 = Math.min(th, Math.ceil(y * k) + BANT_PAY); n = a.length;
      if (n && s0 - a[n - 1] <= BANT_BIRLES) a[n - 1] = s1; else a.push(s0, s1);
      bas = -1;
    }
    return a;
  }

  // Bomba sprite'i: koyu kure + acik kenar + diken (silüet sabit; renkler temadan cozulen rk, 12.3); toplam yaricap = R_BOMBA (gorsel = carpisma).
  // Sprite yarisi = R_BOMBA, merkez (R, R). Cekirdek her karede ayri cizilir (nabiz).
  function bombaSprite() {
    var R = M.R_BOMBA, r = Math.max(2, Math.ceil(R * S)), c = yeniTuval(r * 2, r * 2), x = c.getContext('2d'), i, a, k = r / R;
    var bant = Math.max(0.22, pxD), dis = 0.26 + 2 * bant, uc = Math.min(R * 0.74, R - dis / 2 - 0.02);   // koyu dis kontur bandi >= 1 cihaz pikseli; uc kenar kalinligi dahil <= R_BOMBA
    x.scale(k, k); x.translate(R, R);
    x.lineJoin = 'round'; x.lineCap = 'round';
    x.fillStyle = rk.dolgu; x.strokeStyle = rk.bombaKenar; x.lineWidth = 0.26;
    x.beginPath();
    for (i = 0; i < BOMBA_DIKEN * 2; i++) {                       // dikenli dis hat: kenar kalinligi dahil en uc <= R_BOMBA
      a = i * Math.PI / BOMBA_DIKEN - Math.PI / 2;
      var rr = i % 2 ? R * 0.55 : uc;
      if (i) x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    x.closePath(); x.fill();
    x.strokeStyle = rk.dolgu; x.lineWidth = dis; x.stroke();                                // koyu dis kontur (>= 1 px): acik kenar her zeminde ayrisir
    x.strokeStyle = rk.bombaKenar; x.lineWidth = 0.26; x.stroke();
    x.lineWidth = 0.14; x.beginPath();                            // catlak cizgileri
    x.moveTo(-R * 0.45, -R * 0.2); x.lineTo(-R * 0.15, -R * 0.05); x.moveTo(R * 0.4, R * 0.25); x.lineTo(R * 0.12, R * 0.12);
    x.stroke();
    x.fillStyle = 'rgba(255,255,255,0.16)'; x.beginPath(); x.arc(-R * 0.3, -R * 0.3, R * 0.2, 0, 6.2832); x.fill();     // parlak leke (kure hissi)
    return c;
  }
  // Bomba tehlike halesi: disli (sivri) halka + yumusak tehlike isigi. Yalniz gorsel; carpisma degildir. Tozun yuvarlak halesinden sekilce farkli.
  function bombaHaleSprite() {
    var R = M.R_BOMBA, ro = R * 2.2, r = Math.max(2, Math.ceil(ro * S)), c = yeniTuval(r * 2, r * 2), x = c.getContext('2d'), i, a, rr, g, k = r / ro;
    x.scale(k, k); x.translate(ro, ro);
    g = x.createRadialGradient(0, 0, R * 0.8, 0, 0, ro);
    g.addColorStop(0, rgba(rk.bombaCekirdek, 0.4)); g.addColorStop(1, rgba(rk.bombaCekirdek, 0));
    x.fillStyle = g; x.fillRect(-ro, -ro, ro * 2, ro * 2);
    x.strokeStyle = rk.bombaKenar; x.lineWidth = 0.16; x.lineJoin = 'round'; x.beginPath();
    for (i = 0; i < 24; i++) {                                    // 12 sivri disli halka (en uc < 2,2 R)
      a = i * Math.PI / 12; rr = i % 2 ? R * 1.5 : R * 2.0;
      if (i) x.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else x.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    x.closePath(); x.stroke();
    return c;
  }

  function gorselKur() {
    var k;
    if (cssW <= 0 || cssH <= 0) return;
    rk = renkCoz(pal);
    katmanlar = [null, null, null, null]; katmanBant = [null, null, null, null]; bantSira.length = 0;
    for (k = 0; k < DAL_TAVAN; k++) { dalAnahtar[k] = -1; dalSira[k] = 0; dalTuval[k] = null; }   // olcek / dpr / tema degisti: dal onbellegi temizlenir
    sprBocek = parilti(M.R_GORSEL * 4, pal.halo);              // bocek halesi: temanin halo rengi (yerlesikte isik)
    sprToz = parilti(M.R_TOZ_GORSEL * 3.2, pal.toz);
    sprKivilcim = parilti(M.R_KIVILCIM_GORSEL * 3, pal.vurgu);
    sprBomba = bombaSprite();
    sprBombaHale = bombaHaleSprite();
    bocekParlak = karistir(pal.isik, rk.kanat, 0.55);
    kurSade = dusukKalite(); sade = kurSade;
    // karanlik tum tuvali (yan atmosfer ve ust/alt bantlar dahil) kaplar. Sade yol kc / ac'ye cizmez: 1x1 (gradyanlar kctx'ten)
    kc = kurSade ? yeniTuval(1, 1) : yeniTuval(GA * S, (H + 2 * BY) * S); kctx = kc.getContext('2d');
    ac = yeniTuval(kc.width, kc.height); actx = ac.getContext('2d');
    karanlikGrad = kctx.createRadialGradient(0, 0, 0, 0, 0, AD.KARARTMA);
    karanlikGrad.addColorStop(0, 'rgba(0,0,0,1)');
    karanlikGrad.addColorStop(1 / AD.KARARTMA, 'rgba(0,0,0,1)');
    karanlikGrad.addColorStop(1, 'rgba(0,0,0,0)');
    sadeGrad = kctx.createRadialGradient(0, 0, 0, 0, 0, AD.KARARTMA);   // dusuk kalite: karanlik = 1 - delik (ayni gecis bandi)
    sadeGrad.addColorStop(0, rgba(pal.karanlik, 0));
    sadeGrad.addColorStop(1 / AD.KARARTMA, rgba(pal.karanlik, 0));
    sadeGrad.addColorStop(1, rgba(pal.karanlik, 1));
    haloGrad = null;                                             // halo halkasi: karanligin gecis bandinda tema halo rengi (yerlesikte yok)
    if (pal.haloHalka > 0) {
      haloGrad = kctx.createRadialGradient(0, 0, 0, 0, 0, AD.KARARTMA);
      haloGrad.addColorStop(0, rgba(pal.halo, 0));
      haloGrad.addColorStop(1 / AD.KARARTMA, rgba(pal.halo, 0));
      haloGrad.addColorStop(HALO_TEPE / AD.KARARTMA, rgba(pal.halo, pal.haloHalka));
      haloGrad.addColorStop(1, rgba(pal.halo, 0));
    }
    for (k = 0; k < katmanlar.length; k++) bolgeKur(k);     // hepsi onceden: bolge gecisinde takilma olmasin
    paletAnahtar = JSON.stringify(pal);
    ekran.style.setProperty('--ab-vurgu', pal.vurgu);
    ekran.style.setProperty('--ab-isik', pal.isik);
    ekran.style.setProperty('--ab-karanlik', pal.karanlik);
  }

  function dusukKalite() { return !!(window.Kalite && window.Kalite.seviye() === 'dusuk'); }
  // Yazılımla çizen yavaş telefon: tuval çözünürlüğü iner (oyun ve düzen aynı, yalnız keskinlik). Ölçüm bekleme ekranında ("Dokun ve başla")
  // yapılır, basamak orada iner; koşu sırasında yeniden kurulum yapılmaz, koşunun ölçüsü bir sonraki bekleme ekranında uygulanır.
  // js/kalite.js koruması (bütün efektleri kapatan son çare) bundan bağımsız sürer. Otomasyonda kapalı (testler belirlenimci), ?suzulUyum=1 açar.
  var UYUM = { dpr: [9, 1.25, 1], yavas: 0.03, isinma: 10, kare: 14, pay: 0.7 };
  var uyumKat = 0, uyumKare = 0, uyumYavas = 0, uyumOn = (function () {
    var n = window.navigator || {};
    if (/[?&]suzulUyum=1/.test((window.location || {}).search || '')) return true;
    return !n.webdriver && !/HeadlessChrome/.test(String(n.userAgent || ''));
  })();
  function uyumSifirla() { uyumKare = uyumYavas = 0; }
  function uyumIn() {
    var agir = uyumYavas >= (uyumKare - UYUM.isinma) * UYUM.pay;
    uyumSifirla();
    if (agir && uyumKat < UYUM.dpr.length - 1) { uyumKat++; boyutla(); }
  }
  function uyumOlc(dt) {
    if (!uyumOn || dt <= 0 || dt > 0.4 || uyumKat >= UYUM.dpr.length - 1) return;
    if (++uyumKare > UYUM.isinma && dt > UYUM.yavas) uyumYavas++;
    if (bekle && uyumKare >= UYUM.isinma + UYUM.kare) uyumIn();
  }

  function boyutla() {
    var r = alan.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    var yeniDpr = Math.min(window.devicePixelRatio || 1, window.Kalite ? window.Kalite.dprTavan() : 2);   // normal 2, "Efektleri azalt" (hafif) 1
    // Dusuk bellekli cihaz (deviceMemory < 4 ya da bilinmiyor): arka plan katmanlari zaten ARKA_DPR'de kurulur (bolgeKur). Tuval DPR'i de
    // ARKA_DPR'e inerse katman kopyasi olceksiz (1:1) kalir ve her tam ekran gecis ~%44 az piksel boyar; onceki yol (2x tuvale 1,5x
    // katmani olcekli kopya) zayif telefonda karenin en pahali isiydi (yazilim yolu 4x: ~163 / 90 ms). Yalniz gorunum, oyun ayni.
    var bel = Number((window.navigator || {}).deviceMemory);
    if (!(bel >= 4)) yeniDpr = Math.min(yeniDpr, ARKA_DPR);
    yeniDpr = Math.min(yeniDpr, UYUM.dpr[uyumKat]);
    kaliteBekliyor = false;                                       // olculen boyut guncel kaliteyle kurulur (ya da zaten kurulu)
    if (cssW && r.width === cssW && r.height === cssH && yeniDpr === dpr && dusukKalite() === kurSade) { sade = kurSade; return true; }   // boyut degismedi: yeniden kurma
    dpr = yeniDpr;
    cssW = r.width; cssH = r.height;
    olcek = cssH / H; GA = cssW / olcek; BY = 0;
    if (GA < W) { olcek = cssW / W; GA = W; BY = (cssH / olcek - H) / 2; }   // cok dar ekran: genislige sigdir; BY: ust/alt bant (birim)
    GW = Math.min(GA, GW_MAX);
    ox = 0; oy = BY * olcek;                                      // genis ekranda tam 0 (bant yok)
    S = olcek * dpr; pxD = 1 / S;
    tuval.width = Math.round(cssW * dpr); tuval.height = Math.round(cssH * dpr);
    gorselKur();
    return true;
  }

  // ---------------------------------------------------------------
  // CIZIM
  // ---------------------------------------------------------------
  // Dal sprite'i: sabit (w, h, yon) icin bir kez cizilir; kare basina yol komutu uretilmez. h 0,5 birime yuvarlanir (cizim e.h'ye gerilir).
  function dalSprite(w, h, tavan, v) {
    var hq = Math.max(1, Math.round(h * 2) / 2), key = ((Math.round(hq * 2) * 64 + Math.round(w * 4)) * 2 + (tavan ? 1 : 0)) * 3 + v, i, yer = 0, en = 1e12, c, x, pw, ph, bw = w + 2 * DAL_PAY, bh = hq + 2 * DAL_PAY;
    dalSayac++;
    for (i = 0; i < DAL_TAVAN; i++) if (dalAnahtar[i] === key) { dalSira[i] = dalSayac; return dalTuval[i]; }
    for (i = 0; i < DAL_TAVAN; i++) if (dalSira[i] < en) { en = dalSira[i]; yer = i; }
    pw = Math.max(1, Math.ceil(bw * S)); ph = Math.max(1, Math.ceil(bh * S));
    c = dalTuval[yer]; if (!c) c = dalTuval[yer] = yeniTuval(pw, ph);
    c.width = pw; c.height = ph;                                  // yeniden boyutlama canvas'i temizler
    x = c.getContext('2d');
    x.scale(pw / bw, ph / bh); x.translate(DAL_PAY, DAL_PAY);
    x.lineWidth = KENAR_PX / olcek; x.lineJoin = 'round'; x.lineCap = 'round'; x.fillStyle = rk.dolgu; x.strokeStyle = rk.kenar;
    dalCiz(x, 0, 0, w, hq, tavan, v * 2 + 1);                      // v: 3 desen varyanti (kabuk / diken ritmi)
    dalAnahtar[yer] = key; dalSira[yer] = dalSayac;
    return c;
  }
  function dalCizSprite(c, e, tavan) { c.drawImage(dalSprite(e.w, e.h, tavan, Math.floor(e.x) % 3), e.x - DAL_PAY, e.y - DAL_PAY, e.w + 2 * DAL_PAY, e.h + 2 * DAL_PAY); }

  // Dikenli dal: kabuk dokulu, hafif egri govde, egri dikenler, budak. tavan: bagli uc ustte, serbest uc altta.
  // Cizim zarfi = carpma zarfi (x..x+w, y..y+h); dikenler yan sinira (x, x+w) kadar uzanir.
  function dalCiz(c, x, y, w, h, tavan, tohum) {
    var cx = x + w / 2, hw0 = w * 0.21, y0 = tavan ? y : y + h, dir = tavan ? 1 : -1, uz = h - 0.8, s, yan, k, n, t, hw, sd = tohum === undefined ? Math.floor(x * 13) % 7 : tohum, ex, tx, lw = c.lineWidth, uzn;
    n = Math.max(2, Math.ceil(uz / 5));
    c.beginPath();
    c.moveTo(cx - hw0, y0);
    for (k = 1; k <= n; k++) {                               // sol kenar: dalgali, uca dogru incelir
      t = k / n; hw = hw0 * (1 - 0.5 * t) + Math.sin(k * 2.1 + sd) * 0.16;
      c.quadraticCurveTo(cx - hw - 0.25, y0 + dir * uz * (t - 0.5 / n), cx - hw, y0 + dir * uz * t);
    }
    for (k = n; k >= 0; k--) {                               // sag kenar geri
      t = k / n; hw = hw0 * (1 - 0.5 * t) + Math.sin(k * 1.7 + sd + 2) * 0.16;
      c.quadraticCurveTo(cx + hw + 0.25, y0 + dir * uz * (t + 0.5 / n), cx + hw, y0 + dir * uz * t);
    }
    c.closePath();
    for (s = 2.2, yan = 0; s < uz - 1; s += 3.4, yan ^= 1) {  // egri dikenler (yanlari sirayla)
      uzn = 1.6 + ((s * 7 + sd) % 3) * 0.2;
      hw = hw0 * (1 - 0.5 * s / uz); ex = yan ? cx + hw : cx - hw; tx = yan ? x + w : x;
      c.moveTo(ex, y0 + dir * s);
      c.quadraticCurveTo(ex + (yan ? 1 : -1) * w * 0.18, y0 + dir * (s + 0.2), tx, y0 + dir * (s + uzn));
      c.quadraticCurveTo(ex + (yan ? 1 : -1) * w * 0.08, y0 + dir * (s + uzn - 0.2), ex, y0 + dir * (s + 2.5));
      c.closePath();
    }
    c.moveTo(cx + w * 0.26, y0 + dir * (h - w * 0.26));
    c.arc(cx, y0 + dir * (h - w * 0.26), w * 0.26, 0, 6.2832);   // uc budagi
    c.fill(); c.stroke();
    c.globalAlpha = 0.5; c.lineWidth = lw * 0.55; c.beginPath();  // kabuk cizgileri
    for (s = 3; s < uz - 2; s += 3.1) {
      hw = hw0 * (1 - 0.5 * s / uz);
      c.moveTo(cx - hw * 0.6, y0 + dir * s); c.lineTo(cx + hw * 0.2, y0 + dir * (s + 1.1));
    }
    c.stroke();
    c.beginPath(); c.ellipse(cx + hw0 * 0.15, y0 + dir * uz * 0.42, 0.5, 0.34, 0.5, 0, 6.2832); c.stroke();   // budak
    c.globalAlpha = 1; c.lineWidth = lw;
  }

  function agT(hw, hh, a) {           // merkezden a yonunde dikdortgen kenarina uzaklik
    var co = Math.cos(a), si = Math.sin(a);
    return Math.min(Math.abs(co) > 1e-6 ? hw / Math.abs(co) : 1e9, Math.abs(si) > 1e-6 ? hh / Math.abs(si) : 1e9);
  }
  // Orumcek agi: dis cerceve (carpma zarfi) normal kalinlikta, ipler ince ve sarkik, cig damlalari isildar.
  function agCiz(c, e) {
    var cx = e.x + e.w / 2, cy = e.y + e.h / 2, hw = e.w / 2, hh = e.h / 2, i, q, a, am, t, tm, f, lw = c.lineWidth;
    c.globalAlpha = 0.3; c.fillStyle = rk.dolgu; c.fillRect(e.x, e.y, e.w, e.h); c.globalAlpha = 1;
    c.beginPath(); c.rect(e.x, e.y, e.w, e.h); c.stroke();
    c.lineWidth = lw * 0.55; c.globalAlpha = 0.9; c.beginPath();
    for (i = 0; i < 8; i++) { a = i * Math.PI / 4; t = agT(hw, hh, a); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * t, cy + Math.sin(a) * t); }
    for (q = 1; q <= 3; q++) {                                    // sarkik halkalar
      f = q / 3.4;
      c.moveTo(cx + hw * f, cy);
      for (i = 1; i <= 8; i++) {
        a = i * Math.PI / 4; am = a - Math.PI / 8; t = agT(hw, hh, a) * f; tm = agT(hw, hh, am) * f * 0.86;
        c.quadraticCurveTo(cx + Math.cos(am) * tm, cy + Math.sin(am) * tm, cx + Math.cos(a) * t, cy + Math.sin(a) * t);
      }
    }
    c.stroke();
    c.fillStyle = rk.kenar; c.globalAlpha = azHareketOn ? 0.75 : 0.55 + 0.35 * Math.sin(zaman * 3 + e.x);
    c.beginPath();
    for (i = 0; i < 8; i += 2) { a = (i + 1) * Math.PI / 4; t = agT(hw, hh, a) * 0.62; c.moveTo(cx + Math.cos(a) * t + 0.3, cy + Math.sin(a) * t); c.arc(cx + Math.cos(a) * t, cy + Math.sin(a) * t, 0.3, 0, 6.2832); }
    c.fill();
    c.fillStyle = rk.dolgu; c.globalAlpha = 1; c.lineWidth = lw;
  }

  // Kus: govde + bas + gaga + kuyruk; iki kanat (yakin ve uzak) yumusak cirpar (zarf: e.x..e.x+w, e.y..e.y+h).
  function kusCiz(c, e) {
    var cx = e.x + e.w / 2, cy = e.y + e.h / 2, ph = azHareketOn ? 0.6 : Math.sin(zaman * 22), uc = cy - ph * (e.h / 2 - 0.1), uc2 = cy + ph * (e.h / 2 - 0.45), lw = c.lineWidth;
    c.beginPath();                                                           // uzak kanat (arkada, ters fazda)
    c.moveTo(cx - 0.4, cy - 0.1); c.quadraticCurveTo(cx, uc2, cx + 1.2, uc2); c.lineTo(cx + 0.7, cy + (uc2 - cy) * 0.5); c.lineTo(cx + 0.5, cy + 0.1);
    c.globalAlpha = 0.7; c.fill(); c.stroke(); c.globalAlpha = 1;
    c.beginPath();
    c.ellipse(cx + 0.2, cy, 1.6, 0.9, 0, 0, 6.2832);                       // govde
    c.moveTo(cx - 1.2, cy - 0.2); c.arc(cx - 1.5, cy - 0.2, 0.65, 0, 6.2832);   // bas (sola bakar)
    c.moveTo(cx - 2.1, cy - 0.35); c.lineTo(e.x, cy); c.lineTo(cx - 2.1, cy + 0.1);   // gaga
    c.moveTo(cx + 1.6, cy - 0.3); c.lineTo(e.x + e.w, cy - 0.7); c.lineTo(cx + 1.6, cy + 0.4);   // kuyruk
    c.moveTo(cx - 0.7, cy - 0.1); c.quadraticCurveTo(cx - 0.3, uc, cx + 1.7, uc);       // yakin kanat: ucu tuylu
    c.lineTo(cx + 1.1, uc + (cy - uc) * 0.35); c.lineTo(cx + 1.4, uc + (cy - uc) * 0.55); c.lineTo(cx + 0.7, cy + 0.1);
    c.closePath();
    c.fill(); c.stroke();
    c.fillStyle = rk.kenar; c.beginPath(); c.arc(cx - 1.65, cy - 0.35, 0.16, 0, 6.2832); c.fill();   // goz
    c.fillStyle = rk.dolgu;
  }

  function yaprakYol(c, x, y, rx, ry, rot) {      // yaprak (elips) alt yolu; onceki noktaya cizgi cekmez
    c.moveTo(x + rx * Math.cos(rot), y + rx * Math.sin(rot)); c.ellipse(x, y, rx, ry, rot, 0, 6.2832);
  }

  // 13: salinan engel = orumcek. Carpma kutusu yalniz govde (e.x..e.x+w, e.y..e.y+h). Ust yandaki tavandan ipe asilidir (ip
  // yalniz gorsel); alt yandaki (zemin tarafi) orumcek degil cekirge cizilir (cekirgeCiz). Renkler engel paletinden
  // (rk.dolgu / rk.kenar: kontrast testi engellerle ayni).
  function orumcekCiz(c, e) {
    var cx = e.x + e.w / 2, cy = e.y + e.h / 2, lw = c.lineWidth, i, sy, k, dx, ph;
    if (e.yon !== 'alt') {
      c.globalAlpha = 0.75; c.strokeStyle = rk.kenar; c.lineWidth = lw * 0.55;                  // ip (tavandan)
      c.beginPath(); c.moveTo(cx, 0); c.lineTo(cx, e.y + e.h * 0.2); c.stroke();
    }
    c.globalAlpha = 1; c.strokeStyle = rk.kenar; c.lineWidth = lw * 0.8;
    ph = azHareketOn ? 0 : Math.sin(zaman * 9 + e.x) * 0.25;
    c.beginPath();                                                                             // 8 bacak (4 + 4), dizden kirik
    for (i = 0; i < 4; i++) {
      sy = cy - e.h * 0.18 + i * e.h * 0.13; k = (i - 1.5) * e.h * 0.12;
      for (dx = -1; dx <= 1; dx += 2) {
        c.moveTo(cx + dx * e.w * 0.12, sy);
        c.lineTo(cx + dx * e.w * 0.36, sy - e.h * 0.16 + k * 0.4 + (i & 1 ? ph : -ph));
        c.lineTo(cx + dx * e.w * 0.5, sy + k + e.h * 0.08);
      }
    }
    c.stroke();
    c.fillStyle = rk.dolgu; c.lineWidth = lw;
    c.beginPath(); c.ellipse(cx, cy + e.h * 0.14, e.w * 0.24, e.h * 0.27, 0, 0, 6.2832);          // karin
    c.moveTo(cx + e.w * 0.15, cy - e.h * 0.2); c.arc(cx, cy - e.h * 0.2, e.w * 0.15, 0, 6.2832);   // bas-gogus
    c.fill(); c.stroke();
    c.fillStyle = rk.kenar; c.beginPath();                                                      // gozler ve sirt deseni
    c.arc(cx - e.w * 0.06, cy - e.h * 0.23, 0.17, 0, 6.2832); c.moveTo(cx + e.w * 0.06 + 0.17, cy - e.h * 0.23); c.arc(cx + e.w * 0.06, cy - e.h * 0.23, 0.17, 0, 6.2832);
    c.fill();
    c.globalAlpha = 0.7; c.lineWidth = lw * 0.6; c.beginPath();
    c.moveTo(cx, cy + e.h * 0.02); c.lineTo(cx, cy + e.h * 0.3); c.moveTo(cx - e.w * 0.1, cy + e.h * 0.14); c.lineTo(cx + e.w * 0.1, cy + e.h * 0.14);
    c.stroke();
    c.globalAlpha = 1; c.lineWidth = lw; c.fillStyle = rk.dolgu; c.strokeStyle = rk.kenar;
  }

  // Zemin tarafindaki (yon 'alt') salinan engel = cekirge (yalniz gorsel: carpma kutusu, hareket, uretim orumcekle ayni).
  // Ipsiz asili orumcek garip duruyordu; cekirge zeminden sicrayan yer canlisi, dikey salinim sicrama gibi okunur. Poz yalniz
  // konumdan: p = (e.y - e.yc) / e.gen (1: en altta). Altta comelir (arka bacak Λ, diz yukarda), yukari ciktikca arka bacak
  // uzar; azaltilmis harekette sabit poz. Cizim zarfi = carpma kutusu (x..x+w, y..y+h; yalniz anten ucu ~0,3 birim tasar),
  // bacaklar kutunun altina (zemine) dogru. Zeminde (y = H, olum bandi Y_ALT..H icinde, en cok 1,1 birim) toprak kabarmasi.
  // Renkler: koyu govde rk.dolgu + acik dis cizgi rk.kenar (engellerle ayni K1 kontrasti), sirt cizgisi ve goz pal.vurgu.
  // Dusukte (sade): tek on bacak, tek anten; govde halkalari, goz halesi ve kabarma catlaklari yok.
  function cekirgeCiz(c, e) {
    var x0 = e.x, y0 = e.y, w = e.w, h = e.h, lw = c.lineWidth, p, k, a, hx, hy, rh, nx, ny, tx, ty, dx, dy, ln, ux, uy, bw, kx, ky, fx, fy, f;
    p = e.gen > 0 ? (e.y - e.yc) / e.gen : 0; p = p < -1 ? -1 : (p > 1 ? 1 : p);
    k = azHareketOn ? 0.5 : (p + 1) / 2;                                                       // 1: comelmis (altta), 0: uzamis (tepede)
    a = x0 + w / 2;                                                                            // toprak kabarmasi (zeminde)
    c.beginPath(); c.ellipse(a, H, w * 0.46, 1.1, 0, Math.PI, 6.2832); c.closePath();
    c.fill(); c.stroke();
    if (!sade) {
      c.globalAlpha = 0.6; c.lineWidth = lw * 0.6; c.beginPath();
      c.moveTo(a - w * 0.22, H - 0.2); c.lineTo(a - w * 0.1, H - 0.7); c.lineTo(a, H - 0.45);
      c.moveTo(a + w * 0.12, H - 0.2); c.lineTo(a + w * 0.22, H - 0.65);
      c.stroke(); c.globalAlpha = 1;
    }
    c.lineWidth = lw * 0.8; c.beginPath();                                                     // ince bacaklar: zemine dogru
    c.moveTo(x0 + w * 0.4, y0 + h * 0.38); c.lineTo(x0 + w * 0.13, y0 + h * (0.5 + 0.08 * k)); c.lineTo(x0 + w * 0.08, y0 + h * (0.84 + 0.12 * k));
    if (!sade) { c.moveTo(x0 + w * 0.5, y0 + h * 0.48); c.lineTo(x0 + w * 0.3, y0 + h * (0.64 + 0.08 * k)); c.lineTo(x0 + w * 0.36, y0 + h * (0.9 + 0.08 * k)); }
    kx = x0 + w * (0.86 + 0.11 * k); ky = y0 + h * (0.74 - 0.5 * k);                           // arka (sicrama) bacagi: diz
    fx = x0 + w * (0.97 - 0.27 * k); fy = y0 + h * 0.98;                                       // ayak
    c.moveTo(kx, ky); c.lineTo(fx, fy); c.lineTo(fx - w * 0.12, fy);                          // kaval + ayak
    c.stroke();
    c.beginPath(); c.moveTo(x0 + w * 0.58, y0 + h * 0.5); c.lineTo(kx, ky);                    // kalin uyluk: acik kenar + koyu ic
    c.lineWidth = 0.7 + 2 * lw; c.stroke();
    c.strokeStyle = rk.dolgu; c.lineWidth = 0.7; c.stroke();
    c.strokeStyle = rk.kenar; c.lineWidth = lw;
    nx = x0 + w * 0.4; ny = y0 + h * 0.3; tx = x0 + w * 0.78; ty = y0 + h * 0.74;              // govde ekseni (boyun -> kuyruk)
    dx = tx - nx; dy = ty - ny; ln = Math.sqrt(dx * dx + dy * dy); ux = dx / ln; uy = dy / ln;
    hx = x0 + w * 0.3; hy = y0 + h * 0.2; rh = Math.min(w * 0.17, h * 0.14); bw = w * 0.18;
    c.beginPath(); c.ellipse((nx + tx) / 2, (ny + ty) / 2, ln / 2 + rh * 0.5, bw, Math.atan2(dy, dx), 0, 6.2832);   // govde
    c.moveTo(hx + rh, hy); c.arc(hx, hy, rh, 0, 6.2832);                                       // bas (sola, oyuncuya bakar)
    c.fill(); c.stroke();
    c.lineWidth = lw * 0.6; c.beginPath();                                                     // anten(ler)
    c.moveTo(hx - rh * 0.4, hy - rh * 0.8); c.quadraticCurveTo(hx - rh * 0.9, y0 - 0.2, x0 - 0.3, y0 + 0.25);
    if (!sade) { c.moveTo(hx, hy - rh); c.quadraticCurveTo(hx - rh * 0.3, y0 - 0.5, x0 + w * 0.08, y0 - 0.3); }
    c.stroke();
    if (!sade) {                                                                               // karin halkalari
      c.globalAlpha = 0.5; c.beginPath();
      for (f = 0.12; f < 0.45; f += 0.14) {
        c.moveTo(tx - ux * ln * f + uy * bw * 0.75, ty - uy * ln * f - ux * bw * 0.75);
        c.lineTo(tx - ux * ln * f - uy * bw * 0.75, ty - uy * ln * f + ux * bw * 0.75);
      }
      c.stroke(); c.globalAlpha = 1;
    }
    c.strokeStyle = pal.vurgu; c.lineWidth = lw * 1.1; c.beginPath();                          // sirt (kanat) cizgisi: tema vurgusu
    c.moveTo(nx + ux * 0.3 + uy * bw * 0.5, ny + uy * 0.3 - ux * bw * 0.5); c.lineTo(tx + ux * rh * 0.4 + uy * bw * 0.3, ty + uy * rh * 0.4 - ux * bw * 0.3);
    c.stroke();
    a = Math.max(0.2, rh * 0.32);                                                              // goz: acik hale + vurgu cekirdek (duz daire)
    if (!sade) { c.globalAlpha = 0.35; c.fillStyle = rk.kenar; c.beginPath(); c.arc(hx - rh * 0.35, hy - rh * 0.1, a * 1.8, 0, 6.2832); c.fill(); c.globalAlpha = 1; }
    c.fillStyle = pal.vurgu; c.beginPath(); c.arc(hx - rh * 0.35, hy - rh * 0.1, a, 0, 6.2832); c.fill();
    c.globalAlpha = 1; c.lineWidth = lw; c.fillStyle = rk.dolgu; c.strokeStyle = rk.kenar;
  }

  function engelCiz(c, e) {
    var a, mx, yy, k, lw;
    if (e.tur === 'dal') dalCizSprite(c, e, e.yon === 'ust');
    else if (e.tur === 'salinan') { if (e.yon === 'alt') cekirgeCiz(c, e); else orumcekCiz(c, e); }
    else if (e.tur === 'ag') agCiz(c, e);
    else if (e.tur === 'kus') kusCiz(c, e);
    else if (e.tur === 'dusen') {
      mx = e.x + e.w / 2; lw = c.lineWidth;                                                      // sarmasik ipi: dalgali, yapraklarla
      c.beginPath(); c.moveTo(mx, 0);
      for (yy = 2.5; yy < e.y; yy += 2.5) c.lineTo(mx + Math.sin(yy * 0.9 + e.x) * 0.3, yy);
      c.lineTo(mx, e.y);
      c.strokeStyle = rk.dolgu; c.lineWidth = lw * 2.6; c.stroke();
      c.strokeStyle = rk.kenar; c.lineWidth = lw * 0.8; c.stroke();
      c.lineWidth = lw * 0.8; c.beginPath();
      for (yy = 3.5, k = 0; yy < e.y - 1; yy += 5, k++) yaprakYol(c, mx + (k & 1 ? 0.7 : -0.7), yy, 0.55, 0.26, (k & 1 ? 1 : -1) * 0.7);
      c.fill(); c.stroke();
      c.lineWidth = lw;
      a = e.faz === 1 && !azHareketOn ? Math.sin(zaman * 60) * 0.052 : 0;                      // +-3 derece
      c.save(); c.translate(e.x + e.w / 2, e.y); c.rotate(a); c.translate(-(e.x + e.w / 2), -e.y);
      dalCizSprite(c, e, true);
      c.restore();
    }
  }

  function yildizCiz(c, x, y, r, rot) {
    var i, a, rr;
    c.beginPath();
    for (i = 0; i < 8; i++) {
      a = rot + i * Math.PI / 4; rr = i % 2 ? r * 0.35 : r;
      if (i) c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else c.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    c.closePath(); c.fill();
  }

  function izNokta(i) { return (izBas + i) % IZ_ORNEK; }
  function izCiz(c) {
    var n = izN, i, j, k, x0, y0, x1, y1, r, iz = pal.iz, mesafe = durum.mesafe;
    if (n < 2) return;
    var px = 1 / olcek;                      // 1 css px = px dunya birimi
    c.lineCap = 'round'; c.lineJoin = 'round';
    if (iz.sekil === 'cizgi' || iz.sekil === 'akkor') {
      var gen = iz.sekil === 'akkor' ? (azHareketOn ? 3 : 3 + Math.sin(zaman * 8)) : 2, tur;
      for (tur = 0; tur < (iz.sekil === 'akkor' ? 2 : 1); tur++) {
        c.strokeStyle = tur === 0 ? iz.renk : iz.renk2;
        c.lineWidth = (tur === 0 ? gen : gen * 0.45) * px;
        for (i = 1; i < n; i++) {
          j = izNokta(i - 1); k = izNokta(i);
          c.globalAlpha = IZ_ALFA * i / n;
          c.beginPath(); c.moveTo(XB - (mesafe - izM[j]), izY[j]); c.lineTo(XB - (mesafe - izM[k]), izY[k]); c.stroke();
        }
      }
      c.globalAlpha = 1;
      return;
    }
    // damga sekilleri: damla 6 px, baklava 7 px arayla
    var arayla = (iz.sekil === 'damla' ? 6 : 7) * px, birikmis = 0, sira = 0, rr = (iz.sekil === 'damla' ? 2.2 : 2.6) * px;
    var renkler = iz.renkler;
    x1 = XB - (mesafe - izM[izNokta(n - 1)]); y1 = izY[izNokta(n - 1)];
    for (i = n - 1; i >= 0; i--) {
      j = izNokta(i);
      x0 = XB - (mesafe - izM[j]); y0 = izY[j];
      birikmis += Math.sqrt((x0 - x1) * (x0 - x1) + (y0 - y1) * (y0 - y1)); x1 = x0; y1 = y0;
      if (birikmis < arayla) continue;
      birikmis -= arayla;
      c.globalAlpha = IZ_ALFA * (i + 1) / n;
      c.fillStyle = renkler[sira % renkler.length]; sira++;
      c.beginPath();
      if (iz.sekil === 'damla') {
        r = rr;
        c.moveTo(x0, y0 - r * 1.8);
        c.bezierCurveTo(x0 + r * 0.6, y0 - r * 0.8, x0 + r, y0 - r * 0.2, x0 + r, y0 + r * 0.5);
        c.arc(x0, y0 + r * 0.5, r, 0, Math.PI, false);
        c.bezierCurveTo(x0 - r, y0 - r * 0.2, x0 - r * 0.6, y0 - r * 0.8, x0, y0 - r * 1.8);
        c.fill();
      } else {
        r = rr;
        c.moveTo(x0, y0 - r * 1.3); c.lineTo(x0 + r, y0); c.lineTo(x0, y0 + r * 1.3); c.lineTo(x0 - r, y0); c.closePath();
        c.fill();
        c.strokeStyle = '#0E1018'; c.lineWidth = 0.6 * px; c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  function parcacikGuncelle(dt, c) {
    var i, o, a, hiz = hizOnbellek, uret = pal.iz.sekil === 'akkor' && !durum.bitti;   // yuvalar lav izi ve bomba patlamasi icin ortak (toplam <= 24)
    if (azHareketOn || dt <= 0) return;
    if (uret) parcBirikim += dt * PARCACIK_HIZ;
    for (i = 0; i < PARCACIK_TAVAN; i++) {
      o = i * 7;
      if (parc[o + 4] >= parc[o + 5]) {                      // bos yuva: gerekiyorsa doldur
        if (uret && parcBirikim >= 1 && i < PARCACIK_TAVAN - PATLAMA_YUVA) {
          parcBirikim -= 1; parc[o + 6] = 0;
          parc[o] = XB - 1; parc[o + 1] = durum.y + (Math.random() - 0.5) * 1.2;
          parc[o + 2] = -(hiz * 0.4 + Math.random() * 10); parc[o + 3] = (Math.random() - 0.5) * 16;
          parc[o + 4] = 0; parc[o + 5] = PARCACIK_OMUR * (0.5 + Math.random() * 0.5);
        } else continue;
      }
      parc[o] += parc[o + 2] * dt; parc[o + 1] += parc[o + 3] * dt; parc[o + 4] += dt;
      if (parc[o + 4] >= parc[o + 5]) continue;
      a = 1 - parc[o + 4] / parc[o + 5];
      if (parc[o + 6] === 2) {                                // yutulan toz: ~0,25 sn alfa sonmesi
        c.globalAlpha = a * 0.8; c.drawImage(sprToz, parc[o] - M.R_TOZ_GORSEL * 3.2, parc[o + 1] - M.R_TOZ_GORSEL * 3.2, M.R_TOZ_GORSEL * 6.4, M.R_TOZ_GORSEL * 6.4);
        continue;
      }
      c.globalAlpha = a * 0.9;
      c.fillStyle = parc[o + 6] ? (i & 1 ? rk.bombaCekirdek : rk.bombaKenar) : (i & 1 ? pal.iz.renk : pal.iz.renk2);
      c.fillRect(parc[o] - 0.3, parc[o + 1] - 0.3, 0.6, 0.6);
    }
    c.globalAlpha = 1;
    if (parcBirikim > 2) parcBirikim = 2;
  }

  // Sarmasik tozu yuttu: toz ~0,25 sn solarak kaybolur (havuzun bos yuvasi; yuva yoksa aninda). Azaltilmis harekette yok.
  function tozSon(x, y) {
    var i, o;
    if (azHareketOn) return;
    for (i = 0; i < PARCACIK_TAVAN - PATLAMA_YUVA; i++) {                   // bomba patlamasina ayrilmis son yuvalar alinmaz
      o = i * 7;
      if (parc[o + 4] < parc[o + 5]) continue;
      parc[o] = x; parc[o + 1] = y; parc[o + 2] = -hizOnbellek; parc[o + 3] = 0; parc[o + 4] = 0; parc[o + 5] = 0.25; parc[o + 6] = 2;
      return;
    }
  }

  // Bomba toplandi: bos yuvalara en cok 8 parcacik (sinir 24; yuva yoksa daha az). Azaltilmis harekette yok.
  function bombaPatlat(x, y) {
    var i, o, n = 0, a;
    if (azHareketOn) return;
    for (i = PARCACIK_TAVAN - 1; i >= 0 && n < PATLAMA_YUVA; i--) {          // ayrilmis yuvalar (sondakiler) once
      o = i * 7;
      if (parc[o + 4] < parc[o + 5]) continue;
      a = n * Math.PI / 4 + Math.random() * 0.5; n++;
      parc[o] = x; parc[o + 1] = y;
      parc[o + 2] = Math.cos(a) * (18 + Math.random() * 14) - hizOnbellek;     // dunyayla birlikte kayar
      parc[o + 3] = Math.sin(a) * (18 + Math.random() * 14);
      parc[o + 4] = 0; parc[o + 5] = PARCACIK_OMUR * (0.5 + Math.random() * 0.4); parc[o + 6] = 1;
    }
  }

  // Sarmasik govdesinin j. dugum x'i: dalga + salinim (toplam <= 0,45); yapraklarla birlikte sutun zarfina (w/2 = 1,5) en cok ~0,05 tasar
  function sarmasikX(cx, j, n, i, sal) {
    var u = j / n;
    return cx + (Math.sin(j * 1.1 + i * 2) * 0.3 + Math.sin(j * 1.7 + i + zaman * 2.4) * sal) * u;
  }

  // Sarmasik: koklerinden `ilerleme` oraninda uzar; kivrik govde, yapraklar, ucu kivrik filiz (cizim zarfi ~ carpma zarfi).
  function sarmasikCiz(c, sa, mesafe) {
    var i, j, u, n, cx, kok, yon, len, sut, sal, y, yan, kx, tx, ty;
    yon = sa.yon === 'ust' ? 1 : -1;
    for (i = 0; i < sa.sutunlar.length; i++) {
      sut = sa.sutunlar[i];
      kx = sut.x - mesafe;
      if (kx > GW + 2 || kx + sut.w < -2) continue;
      cx = kx + sut.w / 2; kok = yon > 0 ? 0 : H;
      len = sut.h * sa.ilerleme; if (len < 0.3) continue;
      n = Math.max(2, Math.ceil(len / 2.2));
      sal = azHareketOn ? 0 : 0.15;
      for (u = 0; u < 2; u++) {                                       // koyu dis cizgi + yesil govde
        c.strokeStyle = u ? rk.sarGovde : rk.dolgu; c.lineWidth = u ? 0.7 : 0.7 + 2 * Math.max(0.3, pxD); c.lineCap = 'round';
        c.beginPath(); c.moveTo(cx, kok);
        for (j = 1; j <= n; j++) c.lineTo(sarmasikX(cx, j, n, i, sal), kok + yon * len * j / n);
        c.stroke();
      }
      c.fillStyle = rk.sarYaprak; c.strokeStyle = rk.dolgu; c.lineWidth = 2 * Math.max(0.06, pxD);
      c.beginPath();
      for (j = 1; j < n; j++) {                                       // yapraklar (tek yol, tek dolgu): yanlari sirayla
        yan = j % 2 ? 1 : -1; y = kok + yon * len * j / n;
        yaprakYol(c, sarmasikX(cx, j, n, i, sal) + yan * 0.62, y, 0.5, 0.26, yan * yon * 0.7);
      }
      c.fill(); c.stroke();
      tx = sarmasikX(cx, n, n, i, sal); ty = kok + yon * len;          // ucun kivrik filizi
      for (u = 0; u < 2; u++) {
        c.strokeStyle = u ? rk.sarGovde : rk.dolgu; c.lineWidth = u ? 0.3 : 0.3 + 2 * Math.max(0.16, pxD);
        c.beginPath(); c.moveTo(tx, ty); c.arc(tx + 0.42, ty + yon * 0.1, 0.42, Math.PI, Math.PI * 2.75); c.stroke();
      }
    }
  }

  // Kendi isigiyla gorunenler: karanlik katmanin USTUNDE cizilir (bomba, sarmasik uyari unlemi).
  // Yontem: karanlik tuvale basildiktan sonra ayni dunya donusumuyle ikinci gecis; kare basina yeni gradyan yok.
  // Dilim onu sinirlamasi yoktur: ufuktaki (ekran disi) sutunun uyarisi, faz 1'e girdigi ilk karede cizilir.
  function ozIsikCiz(c, p) {
    var d = durum, dl = d.dilimler, i, j, s, t, x, y, nabiz, tit, a, mesafe = d.mesafe, sa, e, k, kx, uc, kok, disarda, en, ust, ha, sol;
    if (p >= 1) return;
    for (i = 0; i < dl.length; i++) {
      s = dl[i];
      t = s.bomba;
      if (t && !t.alindi) {
        x = t.x - mesafe;
        if (x > -4 && x < GW + 4) {
          a = azHareketOn ? 1 : 0.55 + 0.45 * (Math.floor(zaman * 7) & 1);                    // ~3,5 Hz; azaltilmis harekette sabit
          sol = GW < GA ? Math.max(0, Math.min(1, (GW - x) / KENAR_SOLMA)) : 1;               // oyun dunyasinin sag siniri (yalniz atmosferli ekran): yumusak belir
          tit = azHareketOn ? 0 : 0.12;
          nabiz = azHareketOn ? 1 : 0.8 + 0.2 * Math.sin(zaman * 22);
          ha = M.R_BOMBA * 2.2;
          c.save(); c.translate(x + (tit ? Math.sin(zaman * 61) * tit : 0), t.y + (tit ? Math.cos(zaman * 53) * tit : 0));
          if (!azHareketOn) c.rotate(zaman * 0.9);
          c.globalAlpha = (0.35 + 0.35 * a) * sol * (1 - p); c.drawImage(sprBombaHale, -ha, -ha, ha * 2, ha * 2);   // disli tehlike halesi (carpisma degil)
          if (!azHareketOn) c.rotate(-zaman * 0.9);
          c.globalAlpha = sol * (1 - p); c.drawImage(sprBomba, -M.R_BOMBA, -M.R_BOMBA, M.R_BOMBA * 2, M.R_BOMBA * 2);
          c.globalAlpha = a * sol * (1 - p); c.fillStyle = rk.bombaCekirdek;
          c.beginPath(); c.arc(0, 0, M.R_BOMBA * 0.36 * nabiz, 0, 6.2832); c.fill();
          c.restore();
        }
        // 13: on isaret. Bomba en dar ekrana (W) girmeden BOMBA_ON_ISARET birim once, oyun dunyasinin sag kenarinda bombanin
        // y'sinde, kendi isigiyla (karanligin ustunde) sola bakan bomba renkli ok + cekirdek. Kacis modeli gorunurlugu buradan
        // sayar. Genis ekranda (GW >= W + ON) bomba zaten gorunur: isaret yok. Azaltilmis harekette sabit (yanip sonmez).
        if (x > GW && x <= W + BOMBA_ON) {
          a = azHareketOn ? 1 : 0.65 + 0.35 * Math.sin(zaman * 18);
          c.save(); c.translate(GW - 1.8, t.y);
          c.globalAlpha = a * (1 - p); c.fillStyle = rk.bombaKenar; c.strokeStyle = rk.dolgu; c.lineWidth = 2 * Math.max(0.23, pxD); c.lineJoin = 'round';
          c.beginPath(); c.moveTo(-1.5, 0); c.lineTo(1.0, -1.45); c.lineTo(1.0, 1.45); c.closePath(); c.fill(); c.stroke();
          c.fillStyle = rk.bombaCekirdek; c.beginPath(); c.arc(0.2, 0, 0.45, 0, 6.2832); c.fill();
          c.restore();
        }
      }
      sa = s.sarmasik;
      if (sa && sa.faz >= 1) {
        ust = sa.yon === 'ust'; en = -1;
        for (j = 0; j < sa.sutunlar.length; j++) {                    // ekran disi sutunlar arasinda en tehlikeli uc (tek unlem icin)
          e = sa.sutunlar[j];
          if (e.x - mesafe > GW && (en < 0 || (ust ? e.y + e.h > sa.sutunlar[en].y + sa.sutunlar[en].h : e.y < sa.sutunlar[en].y))) en = j;
        }
        for (j = 0; j < sa.sutunlar.length; j++) {
          e = sa.sutunlar[j];
          kx = e.x - mesafe; uc = ust ? e.y + e.h : e.y; kok = ust ? 0 : H; disarda = kx > GW;
          a = azHareketOn ? 1 : 0.8 + 0.2 * Math.sin(zaman * 14);
          if (disarda) {                                              // kenar isareti: ufuktaki sutunun uc seviyesi (faz 1 ve 2)
            c.globalAlpha = 0.75 * (1 - p); c.beginPath(); c.moveTo(GW - 2.4, uc); c.lineTo(GW, uc);
            c.strokeStyle = rk.dolgu; c.lineWidth = 0.5 + 2 * Math.max(0.2, pxD); c.stroke();     // koyu alt cizgi
            c.strokeStyle = rk.unlem; c.lineWidth = 0.5; c.stroke();
          } else if (kx + e.w > -2) {                                 // hayalet silüet: tam boy zarf, faz 1-3 boyunca (carpma zarfi = ciz)
            c.globalAlpha = 0.75 * (1 - p); c.setLineDash(SILUET_CIZGI);
            c.beginPath(); c.rect(kx, Math.min(kok, uc), e.w, Math.abs(uc - kok));
            c.strokeStyle = rk.dolgu; c.lineWidth = 0.3 + 2 * Math.max(0.2, pxD); c.stroke();    // koyu alt cizgi
            c.strokeStyle = rk.unlem; c.lineWidth = 0.3; c.stroke(); c.setLineDash(SILUET_YOK);
            c.beginPath(); c.moveTo(kx - 0.6, uc); c.lineTo(kx + e.w + 0.6, uc);                  // uc isareti
            c.strokeStyle = rk.dolgu; c.lineWidth = 0.5 + 2 * Math.max(0.2, pxD); c.stroke();
            c.strokeStyle = rk.unlem; c.lineWidth = 0.5; c.stroke();
          }
          if (sa.faz !== 1) continue;
          if (disarda && j !== en) continue;                          // ekran disi sutunlar tek unlemi paylasir
          x = Math.min(kx + e.w / 2, GW - 3.2);                          // ekran disindaysa (oyun dunyasinin) sag kenarina kistir
          y = disarda ? Math.max(4, Math.min(H - 4, uc + (ust ? 1 : -1) * (M.R_CARPMA + AD.PAY_KACIS))) : (ust ? 7 : H - 7);   // disarda: kacis seviyesi (uc + carpma + pay)
          if (x < -3) continue;
          k = azHareketOn ? 1 : 1 + 0.14 * Math.sin(zaman * 14);
          c.save(); c.translate(x, y); c.scale(k, k);
          c.globalAlpha = a * (1 - p); c.fillStyle = rk.unlem; c.strokeStyle = rk.dolgu; c.lineWidth = 2 * Math.max(0.23, pxD / k); c.lineJoin = 'round';
          c.beginPath(); c.moveTo(0, -2.6); c.lineTo(2.5, 1.7); c.lineTo(-2.5, 1.7); c.closePath(); c.fill(); c.stroke();   // ucgen uyari levhasi
          c.fillStyle = rk.dolgu; c.fillRect(-0.28, -1.1, 0.56, 1.7); c.beginPath(); c.arc(0, 1.0, 0.33, 0, 6.2832); c.fill();   // unlem
          c.restore();
        }
      }
    }
    c.globalAlpha = 1;
  }

  // Bocek: cizim js/bocekCiz.js (uygulamadaki her ates bocegiyle ayni sekil); renkler temadan. Burada yalniz yer, egim, parilti ve nabiz.
  var bocekRenk = { koyu: '', kin: '', plaka: '', kanat: '', isik: '', parlak: '' }, bocekPoz = { faz: 0, nabiz: 1, salinim: 0, g: 1, kapali: 0, sade: 0 };
  function bocekCiz(c, dt, p) {
    var d = durum, blink = d.dokunulmaz > 0 && (Math.floor(d.t * 12) & 1) === 0, egim, g = sonmeCarpan(p), nb, ters = 1, k = M.R_GORSEL / 2.4, R = bocekRenk, P = bocekPoz, F = window.BocekCiz.FENER;
    if (!azHareketOn) kanatFaz += dt * (basili && !(d.sersem > 0) ? 88 : 31);       // azaltilmis harekette kanat cirpmasi donuk; sersemken girdi etkisiz
    if (blink && !d.bitti) return;
    egim = Math.max(-0.5, Math.min(0.5, d.vy * 0.012));
    nb = azHareketOn ? 1 : 0.5 + 0.5 * Math.sin(zaman * 2.6);     // yumusak nabiz: ~2,4 sn'de bir (azaltilmis harekette sabit)
    if (zeminDusus()) {                                          // sicrarken sirt ustu doner (dikey takla), sonra ters duser
      ters = Math.cos(Math.PI * Math.min(1, dususT() / ZEMIN_SICRAMA_SN)); if (Math.abs(ters) < 0.05) ters = ters < 0 ? -0.05 : 0.05;
      egim = 0;
    }
    R.koyu = rk.koyu; R.kin = rk.kin; R.plaka = rk.plaka; R.kanat = rk.kanat; R.isik = pal.isik; R.parlak = bocekParlak;
    P.faz = kanatFaz; P.nabiz = nb; P.salinim = azHareketOn ? 0 : Math.sin(zaman * 3.2) * 0.25; P.g = g; P.sade = sade ? 1 : 0;
    c.save();
    c.translate(XB, bocekY()); c.rotate(egim); if (ters !== 1) c.scale(1, ters);
    c.globalAlpha = (0.7 + 0.25 * nb) * g;                        // parilti fenerin uzerine oturur
    c.drawImage(sprBocek, F.x * k * 0.5 - M.R_GORSEL * 4, F.y * k - M.R_GORSEL * 4, M.R_GORSEL * 8, M.R_GORSEL * 8);
    c.scale(k, k);                                                // cizim 2,4 yaricapina gore; gorsel buyudukce birlikte olceklenir
    window.BocekCiz.ciz(c, R, P);
    c.restore();
  }

  // Bocegin ardinda kalan minik yildizlar (temanin iz ve isik rengi): sabit havuz, kare basina nesne yok, yalniz gorunum.
  // Dunyayla birlikte geri akar, hafifce suzulur, kuculerek soner. Dusuk kalite, hafif kip ve azaltilmis harekette yok.
  var YILDIZ_HAVUZ = 12, YILDIZ_ARA = 0.075, YILDIZ_OMUR = 0.85;
  var yildizlar = new Float32Array(YILDIZ_HAVUZ * 5), yildizBirikim = 0, yildizSira = 0;   // x, y, vy, yas, boy
  function yildizIzi(dt, c) {
    var i, o, a, y0;
    if (azHareketOn || sade || dt <= 0) return;
    yildizBirikim = Math.min(yildizBirikim + dt, YILDIZ_ARA * 2);
    if (yildizBirikim >= YILDIZ_ARA && !durum.bitti) {
      yildizBirikim -= YILDIZ_ARA; o = yildizSira * 5; yildizSira = (yildizSira + 1) % YILDIZ_HAVUZ;
      y0 = Math.sin(zaman * 47.3 + yildizSira * 2.4);             // dagilim belirlenimli: oyunun rastgele dizisine dokunmaz
      yildizlar[o] = XB - M.R_GORSEL * 1.3; yildizlar[o + 1] = durum.y + y0 * 0.9; yildizlar[o + 2] = y0 * 2.2 + 1; yildizlar[o + 3] = 0.001; yildizlar[o + 4] = 0.42 + 0.3 * Math.abs(y0);
    }
    for (i = 0; i < YILDIZ_HAVUZ; i++) {
      o = i * 5;
      if (yildizlar[o + 3] <= 0) continue;
      yildizlar[o + 3] += dt; a = 1 - yildizlar[o + 3] / YILDIZ_OMUR;
      if (a <= 0) { yildizlar[o + 3] = 0; continue; }
      yildizlar[o] -= hizOnbellek * 0.55 * dt; yildizlar[o + 1] += yildizlar[o + 2] * dt;
      c.globalAlpha = a * (0.65 + 0.35 * Math.sin(zaman * 14 + i * 1.9)); c.fillStyle = i & 1 ? pal.isik : bocekParlak;
      yildizCiz(c, yildizlar[o], yildizlar[o + 1], yildizlar[o + 4] * (0.45 + 0.55 * a), i * 0.7 + yildizlar[o + 3] * 2);
    }
    c.globalAlpha = 1;
  }

  // Sersemlik (12.1): bocegin basinin ustunde halka + donen yildizlar (tema vurgu rengi). Azaltilmis harekette
  // yildizlar sabit konumda ve donmeden cizilir.
  function sersemCiz(c) {
    var d = durum, i, a, x, y, yt, taban, on;
    if (!(d.sersem > 0) || d.bitti) return;
    yt = d.y - M.R_GORSEL - 1.2; taban = azHareketOn ? -Math.PI / 2 : zaman * SERSEM_DONUS;
    c.save();
    c.globalAlpha = 0.35; c.strokeStyle = pal.vurgu; c.lineWidth = 0.18;
    c.beginPath(); c.ellipse(XB, yt, SERSEM_HALKA_RX, SERSEM_HALKA_RY, 0, 0, 6.2832); c.stroke();
    c.fillStyle = pal.vurgu;
    for (i = 0; i < SERSEM_YILDIZ; i++) {
      a = taban + i * 6.2832 / SERSEM_YILDIZ; x = XB + Math.cos(a) * SERSEM_HALKA_RX; y = yt + Math.sin(a) * SERSEM_HALKA_RY;
      on = Math.sin(a) >= 0;                                    // halkanin onundeki yildiz parlak, arkadaki soluk
      c.globalAlpha = on ? 0.95 : 0.55;
      yildizCiz(c, x, y, SERSEM_YILDIZ_R * (on ? 1 : 0.8), azHareketOn ? 0 : zaman * 4 + i);
    }
    c.restore();
  }

  // Katman tuvalleri W periyotlu (dikissiz): tuval genisligini (GA, atmosfer dahil) kaplayacak kadar yan yana dosenir.
  // Tam cozunurlukte (katmanTam) olceksiz ve cihaz pikseline hizali kopya (yazilim canvas'ta hizli yol); yalniz icerik satirlari (bant)
  // ve dokuUst..dokuAlt (dunya y) arasi kopyalanir. Olcekli katman (ARKA_DPR) eskisi gibi tam ve tek drawImage (alt dikdortgen
  // olcekli ornekleme pikselleri degistirirdi).
  function katmanDose(c, set, off, bant) {
    var x, i, sy, ey, tw = set.width, k = 1 / S, a, e;
    if (!katmanTam) { for (x = -off; x < GA; x += W) c.drawImage(set, x, 0, W, H); return; }
    a = Math.floor(dokuUst * S); e = Math.ceil(dokuAlt * S);
    for (x = -off; x < GA; x += W) {
      for (i = 0; i < bant.length; i += 2) {
        sy = bant[i] > a ? bant[i] : a; ey = bant[i + 1] < e ? bant[i + 1] : e;
        if (ey > sy) c.drawImage(set, 0, sy, tw, ey - sy, Math.round(x * S) * k, sy * k, tw * k, (ey - sy) * k);
      }
    }
  }
  function arkaPlanCiz(c) {
    var b = durum.gorunenBolge, kat, off;
    if (!katmanlar[b]) bolgeKur(b);
    if (gecis < 1 && !katmanlar[eskiBolge]) bolgeKur(eskiBolge);
    for (kat = 0; kat < 3; kat++) {
      off = (durum.mesafe * PARALAKS[kat]) % W;
      if (gecis < 1) {
        katmanDose(c, katmanlar[eskiBolge][kat], off, katmanBant[eskiBolge][kat]);
        c.globalAlpha = gecis;
      }
      katmanDose(c, katmanlar[b][kat], off, katmanBant[b][kat]);
      c.globalAlpha = 1;
    }
  }

  // Ust/alt bant (dar ekran, BY > 0): arka plan y = 0 ve y = H cizgilerinde dikey aynalanir (dikissiz); yalniz atmosfer,
  // oyun mantigi ve dunya cizimi degismez. BY > H (pratikte yok) ise aynanin otesi tuvalin duz zemin dolgusunda kalir.
  function bantCiz(c) {
    c.save(); c.transform(1, 0, 0, -1, 0, 0); arkaPlanCiz(c); c.restore();          // ust: y -> -y
    c.save(); c.transform(1, 0, 0, -1, 0, 2 * H); arkaPlanCiz(c); c.restore();      // alt: y -> 2H - y
  }

  function dunyaCiz(c, dt, p) {
    var d = durum, dl = d.dilimler, i, j, s, e, t, x, mesafe = d.mesafe, kenar = KENAR_PX / olcek, mx, my, md, rm2 = M.R_MIKNATIS * M.R_MIKNATIS;
    c.lineWidth = kenar; c.lineJoin = 'round'; c.lineCap = 'round';
    c.fillStyle = rk.dolgu; c.strokeStyle = rk.kenar;
    for (i = 0; i < dl.length; i++) {                         // engeller
      s = dl[i];
      for (j = 0; j < s.engeller.length; j++) {
        e = s.engeller[j]; x = e.x - mesafe;
        if (x > GW + 2 || x + e.w < -2) continue;
        c.save(); c.translate(-mesafe, 0);
        engelCiz(c, e);
        c.restore();
      }
    }
    for (i = 0; i < dl.length; i++) {                         // sarmasik (faz 2 buyur, faz 3 tam boy)
      s = dl[i];
      if (s.sarmasik && s.sarmasik.faz >= 2) sarmasikCiz(c, s.sarmasik, mesafe);
    }
    for (i = 0; i < dl.length; i++) {                         // toz ve kivilcim (dilim-onu siniri yok: her tozun kendi x'i denetlenir)
      s = dl[i];
      for (j = 0; j < s.toz.length; j++) {
        t = s.toz[j]; x = t.x - mesafe;
        if (t.alindi || t.yutuldu || x < -3 || x > GW + 3) continue;       // yutulan toz (sarmasik) cizilmez
        c.globalAlpha = 0.8; c.drawImage(sprToz, x - M.R_TOZ_GORSEL * 3.2, t.y - M.R_TOZ_GORSEL * 3.2, M.R_TOZ_GORSEL * 6.4, M.R_TOZ_GORSEL * 6.4);
        c.globalAlpha = 1; c.fillStyle = pal.toz; c.beginPath(); c.arc(x, t.y, M.R_TOZ_GORSEL, 0, 6.2832); c.fill();
        c.globalAlpha = 0.8; c.fillStyle = BOCEK_KANAT; c.beginPath(); c.arc(x, t.y, M.R_TOZ_GORSEL * 0.5, 0, 6.2832); c.fill();      // sicak cekirdek
        mx = x - XB; my = t.y - durum.y; md = mx * mx + my * my;
        if (md < rm2 && md > 1 && !(durum.sersem > 0)) {                                                                                // miknatisla cekiliyor: kisa kuyruk (sersemken miknatis kapali, 12.1)
          md = Math.sqrt(md); c.globalAlpha = 0.4; c.strokeStyle = pal.toz; c.lineWidth = M.R_TOZ_GORSEL;
          c.beginPath(); c.moveTo(x, t.y); c.lineTo(x + mx / md * 2.4, t.y + my / md * 2.4); c.stroke();
        }
      }
      t = s.kivilcim;
      if (t && !t.alindi) {
        x = t.x - mesafe;
        if (x > -4 && x < GW + 4) {
          c.globalAlpha = 0.9; c.drawImage(sprKivilcim, x - M.R_KIVILCIM_GORSEL * 3, t.y - M.R_KIVILCIM_GORSEL * 3, M.R_KIVILCIM_GORSEL * 6, M.R_KIVILCIM_GORSEL * 6);
          c.globalAlpha = 1; c.fillStyle = pal.vurgu; yildizCiz(c, x, t.y, M.R_KIVILCIM_GORSEL, azHareketOn ? 0 : zaman * 3);
        }
      }
    }
    izCiz(c);
    yildizIzi(dt, c);
    parcacikGuncelle(dt, c);
    bocekCiz(c, dt, p);
    sersemCiz(c);
  }

  // Sonme ilerlemesi 0..1: kosu surerken 0; olumden sonra sure dolunca 1 (karanlik tamamen coker)
  function sonmeIlerleme() {
    if (!durum || !durum.bitti) return 0;
    return sonme < 0 ? 1 : Math.min(1, sonme / sonmeSuresi());
  }
  function sonmeSuresi() { return azHareketOn ? SONME_AZ_SN : (olumTur === 'zemin' ? ZEMIN_OLUM_SN : SONME_SN); }
  function zeminDusus() { return olumTur === 'zemin' && !azHareketOn && !!durum && !!durum.bitti; }
  function dususT() { return sonme < 0 ? sonmeSuresi() : sonme; }
  // Bocegin cizim yuksekligi: kosu surerken cekirdegin y'si; zemin olumunde sicrama + dusus egrisi
  // y(t) = y0 - v0 t + g t^2 / 2 (tepe ZEMIN_SICRAMA_SN'de, ZEMIN_SICRAMA yukarida), ekran disina iner.
  function bocekY() {
    if (!zeminDusus()) return durum.y;
    var t = dususT(), v0 = 2 * ZEMIN_SICRAMA / ZEMIN_SICRAMA_SN, g = v0 / ZEMIN_SICRAMA_SN;
    return durum.y - v0 * t + g * t * t / 2;
  }
  // Isik carpani: yumusakca 1 -> 0; titreme yalniz azaltilmis hareket kapaliyken
  function sonmeCarpan(p) {
    if (p <= 0) return 1;
    if (p >= 1) return 0;
    var f = 1 - p * p * (3 - 2 * p);
    if (!azHareketOn) f *= 1 + 0.16 * Math.sin(p * 46) * (1 - p);
    return Math.max(0, f);
  }

  function karanlikCiz(p) {
    var f = sonmeCarpan(p), R = AB.isikYaricapi(durum.isik, hizOnbellek, durum.gorunenBolge) * f, ks = kc.width / GA, by = bocekY() + BY;   // kc ust bandi da kaplar: dunya y'si kc'de y + BY
    kctx.setTransform(1, 0, 0, 1, 0, 0);
    kctx.globalCompositeOperation = 'source-over';
    kctx.globalAlpha = 1;
    kctx.fillStyle = pal.karanlik;                              // her kare sifirdan: tam opak karanlik (onceki kareden birikme yok)
    kctx.fillRect(0, 0, kc.width, kc.height);
    if (R > 0.01) {
      kctx.globalCompositeOperation = 'destination-out';
      kctx.setTransform(R * ks, 0, 0, R * ks, XB * ks, by * ks);
      kctx.fillStyle = karanlikGrad;
      kctx.fillRect(-AD.KARARTMA, -AD.KARARTMA, 2 * AD.KARARTMA, 2 * AD.KARARTMA);
    }
    // Dekor sizintisi: source-atop yalniz kalan karanlik alfasi kadar basar (isik dairesinin gecis bandinda yumusak karisir).
    // Sonerken (p -> 1) sizinti de solar; olumden sonra tam karanlik.
    if (p < 1) {
      kctx.setTransform(1, 0, 0, 1, 0, 0);
      kctx.globalCompositeOperation = 'source-atop';
      kctx.globalAlpha = DEKOR_SIZINTI * (1 - p);
      kctx.drawImage(ac, 0, 0);
      kctx.globalAlpha = 1;
    }
    kctx.globalCompositeOperation = 'source-over';
    if (R > 0.01) {
      kctx.setTransform(R * ks, 0, 0, R * ks, XB * ks, by * ks);
      if (haloGrad) {                                            // ayni donusumle tek dolgu; sonerken isikla birlikte solar
        kctx.globalAlpha = f; kctx.fillStyle = haloGrad;
        kctx.fillRect(-AD.KARARTMA, -AD.KARARTMA, 2 * AD.KARARTMA, 2 * AD.KARARTMA);
        kctx.globalAlpha = 1;
      }
    }
  }

  // Dusuk kalite karanligi dogrudan ana tuvale: sonuc = (1 - a) * dunya + a * karanlik (a: 0 isik icinde, R..1,25R'de 1'e cikar);
  // ust uste karanlik + hale, ara tuvaldeki surumle ayni (sizinti haric).
  // Gradyan yalniz gecis halkasinda (R..KARARTMA*R) degerlendirilir: ic daire gradyanda tam seffaf (dokunulmaz), dis bolge
  // gradyanin son duragiyla ayni opak karanlik oldugu icin duz dolgu (tam ekran gradyan yerine; yazilim canvas'ta en pahali adimdi).
  // Halka kirpmasi ic dairede 2 cihaz pikseli iceri, dista 2 piksel disari tasar: kenar yumusatmasi seffaf / opak bolgede kalir, dikis
  // yok. Hale gradyani da halka disinda seffaf: ayni kirpma.
  function karanlikSadeCiz(p) {
    var f = sonmeCarpan(p), R = AB.isikYaricapi(durum.isik, hizOnbellek, durum.gorunenBolge) * f, ks = S, by = bocekY() + BY;   // kc sade kurulumda 1x1: olcek S
    var x0 = Math.round(ox * dpr), y0 = Math.round((oy - BY * olcek) * dpr), u, e;
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (R > 0.01) {
      ctx.setTransform(R * ks, 0, 0, R * ks, x0 + XB * ks, y0 + by * ks);
      u = (tuval.width + tuval.height) / (R * ks) + 2 * AD.KARARTMA;     // tuvalin tamami
      e = 2 / (R * ks);                                                  // 2 cihaz pikseli (gradyan biriminde)
      ctx.save();                                                        // dis bolge: daire disina kirpilmis duz opak karanlik
      ctx.beginPath(); ctx.rect(-u, -u, 2 * u, 2 * u); ctx.moveTo(AD.KARARTMA, 0); ctx.arc(0, 0, AD.KARARTMA, 0, 6.2832);
      ctx.clip('evenodd');
      ctx.fillStyle = pal.karanlik; ctx.fillRect(-u, -u, 2 * u, 2 * u);
      ctx.restore();
      ctx.save();                                                        // gecis halkasi: gradyan (ve hale) halkaya kirpilir
      ctx.beginPath(); ctx.arc(0, 0, AD.KARARTMA + e, 0, 6.2832); ctx.moveTo(Math.max(0, 1 - e), 0); ctx.arc(0, 0, Math.max(0, 1 - e), 0, 6.2832);
      ctx.clip('evenodd');
      u = AD.KARARTMA + e;
      ctx.fillStyle = sadeGrad; ctx.fillRect(-u, -u, 2 * u, 2 * u);
      if (haloGrad) {
        ctx.globalAlpha = f; ctx.fillStyle = haloGrad;
        ctx.fillRect(-u, -u, 2 * u, 2 * u);
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    } else {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = pal.karanlik; ctx.fillRect(0, 0, tuval.width, tuval.height);
    }
  }

  function ciz(dt) {
    if (sade) { cizSade(dt); return; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    // ac tuvalin tamamini opak kapliyorsa (normalde ayni boy, konum 0,0) alttaki tam ekran dolgu gereksiz: kare basina bir tam ekran gecis
    if (kc.width < tuval.width || kc.height < tuval.height || Math.round(ox * dpr) !== 0 || Math.round((oy - BY * olcek) * dpr) !== 0) {
      ctx.fillStyle = pal.karanlik;
      ctx.fillRect(0, 0, tuval.width, tuval.height);
    }
    // Arka plan ac'ye bir kez cizilir (yan atmosfer ve ust/alt bantlar dahil); ana tuvale tam, kc'ye %DEKOR_SIZINTI basilir.
    actx.setTransform(1, 0, 0, 1, 0, 0);
    actx.fillStyle = pal.karanlik; actx.fillRect(0, 0, ac.width, ac.height);
    actx.setTransform(S, 0, 0, S, 0, BY * S);
    arkaPlanCiz(actx);
    if (BY > 0) bantCiz(actx);
    ctx.drawImage(ac, Math.round(ox * dpr), Math.round((oy - BY * olcek) * dpr));
    ctx.save();
    ctx.setTransform(S, 0, 0, S, ox * dpr, oy * dpr);
    var p = sonmeIlerleme();
    if (GW < GA || BY > 0) { ctx.beginPath(); ctx.rect(0, 0, GW, H); ctx.clip(); }   // oyun dunyasi en cok GW_MAX, y 0..H
    dunyaCiz(ctx, dt, p);
    ctx.restore();
    karanlikCiz(p);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(kc, Math.round(ox * dpr), Math.round((oy - BY * olcek) * dpr));
    ctx.save();                                    // kendi isigiyla gorunenler karanligin ustunde
    ctx.setTransform(S, 0, 0, S, ox * dpr, oy * dpr);
    ctx.beginPath(); ctx.rect(0, 0, GW, H); ctx.clip();
    ozIsikCiz(ctx, p);
    ctx.restore();
    hudYaz();
  }
  function cizSade(dt) {
    var x0 = Math.round(ox * dpr), y0 = Math.round((oy - BY * olcek) * dpr), p = sonmeIlerleme(), r;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
    if (BY > 0) {
      ctx.fillStyle = pal.karanlik;
      ctx.fillRect(0, 0, tuval.width, tuval.height);
    } else {
      // Bant yokken tam ekran zemin dolgusu gerekmez ve arka plan yalniz isik dairesinin (dis yaricap KARARTMA * R) satirlarinda
      // dosenir: daire disindaki her piksel karanlikSadeCiz'de opak karanlikla kapanir, daire satirlarini kat 0 (opak) tam kaplar.
      r = AB.isikYaricapi(durum.isik, hizOnbellek, durum.gorunenBolge) * sonmeCarpan(p);
      if (r > 0.01) { r = r * AD.KARARTMA + 3 * pxD; dokuUst = bocekY() - r; dokuAlt = bocekY() + r; }
      else { dokuUst = 0; dokuAlt = 0; }                         // tam karanlik: arka plan gorunmez
    }
    ctx.setTransform(S, 0, 0, S, x0, y0 + BY * S);              // ac'ye cizilen arka planin aynisi, dogrudan ana tuvale
    arkaPlanCiz(ctx);
    dokuUst = 0; dokuAlt = H;
    if (BY > 0) bantCiz(ctx);
    ctx.save();
    ctx.setTransform(S, 0, 0, S, ox * dpr, oy * dpr);
    if (GW < GA || BY > 0) { ctx.beginPath(); ctx.rect(0, 0, GW, H); ctx.clip(); }
    dunyaCiz(ctx, dt, p);
    ctx.restore();
    karanlikSadeCiz(p);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.save();
    ctx.setTransform(S, 0, 0, S, ox * dpr, oy * dpr);
    ctx.beginPath(); ctx.rect(0, 0, GW, H); ctx.clip();
    ozIsikCiz(ctx, p);
    ctx.restore();
    hudYaz();
  }

  // ---------------------------------------------------------------
  // HUD (DOM; yalniz deger degisince yazilir)
  // ---------------------------------------------------------------
  function hudYaz() {
    var d = durum, p = Math.floor(d.puan), r = Math.max(rekor, p), c = AB.carpan(d.zincir), isik = Math.round(d.isik * 100);
    if (p !== sonHud.puan) { sonHud.puan = p; puanEl.textContent = yaz(p); if (rekorIz && rekorIz.kontrol(p)) rekorAni(); }
    if (r !== sonHud.rekor) { sonHud.rekor = r; rekorEl.textContent = yaz(r); }
    if (c !== sonHud.carpan) {
      sonHud.carpan = c; carpanEl.textContent = '×' + String(c).replace('.', ',');
      carpanEl.parentNode.classList.toggle('aktif', c > 1);
    }
    if (isik !== sonHud.isik) { sonHud.isik = isik; isikEl.style.transform = 'scaleX(' + (isik / 100) + ')'; isikEl.parentNode.setAttribute('aria-valuenow', String(isik)); }
  }
  // Kosu ici rekor ani: Puan kutusunda "Rekor!" vurgusu + kutudan patlama, oyun tuvali hafif titrer (yalniz CSS transform:
  // boyutla() alanin olcusunu okur, tuvalin degil; girdi koordinat kullanmaz). Konfeti yok: oyun alani kapanmasin. Dusukte parlama.
  // Efekt yalniz oyun ekrani sahnedeyken baslar (teklif sonucu ekran disindayken gelebilir); sonuc / odeme ayni.
  function efektEkranda() {
    var A = window.AppEkran;
    return !(A && A.aktif && A.aktif() !== 'ates') && !ekran.classList.contains('offstage');
  }
  function rekorAni() {
    var E = window.Efekt;
    if (!E || !efektEkranda()) return;
    var kutu = puanEl.parentNode, r = kutu.getBoundingClientRect();
    E.vurgu(kutu, kutu.querySelector('.l'), 'Rekor!', 1800);
    E.patlama(r.left + r.width / 2, r.top + r.height / 2, { adet: 24, renkler: pal ? [pal.isik, pal.toz, pal.vurgu] : null });
    if (E.his) E.his(E.HIS_OLAY.suzulRekor, tuval); else E.titre(tuval, 300, 3);
  }
  // HIS (js/efekt.js Efekt.his; seviyeler Efekt.HIS_OLAY suzul*): yalniz gorsel. Sallanan oge oyun tuvalinin GORSELI (#abTuval, CSS
  // transform); tuvalin olcusu alan ogesinden (boyutla: #abAlan) okunur, girdi koordinatsizdir (bas / birak), carpisma / fizik / cizim
  // oyun birimlerinde: hicbiri etkilenmez. Ayni karedeki olaylar (carpma + rekor + olum) birlesir, yalniz en yuksegi uygulanir.
  // Isik / kivilcim toplama gibi sik olaylarda his yok. el null: yalniz parlama (kademe gecisi).
  function hisVer(ad, el) {
    var E = window.Efekt;
    if (!E || !E.his || !E.HIS_OLAY || !efektEkranda()) return;
    E.his(E.HIS_OLAY[ad], el);
  }
  // Sonuc karti, yeni rekorsa (icerik ve odul sonucGoster'de; burasi yalniz gosterir): baslik canlanir, konfeti yagar,
  // puan sayarak artar, sonra toplam jeton satiri ve altin sayaci kisa nabiz atar.
  function sonucEfekt(s) {
    var E = window.Efekt;
    if (!E || !efektEkranda()) return;
    var puanYazi = sonAlt.querySelector('.ab-sonpuan'), toplam = sonAlt.querySelector('.ab-kz-toplam'), altin = q('goldPillAtes');
    E.baslik(sonBaslik);
    E.konfeti({ adet: 110, sure: 1800, renkler: pal ? [pal.isik, pal.toz, pal.vurgu, '#FFFFFF', '#8FF0B4'] : null, oncelik: true });
    E.say(puanYazi, s.puan, { bicim: yaz, sure: 900, sonra: function () { if (toplam) { E.nabiz(toplam); E.nabiz(altin); } } });
  }
  function hudSifirla() {
    sonHud.puan = sonHud.rekor = sonHud.carpan = sonHud.isik = -1;
    puanEl.textContent = '0'; rekorEl.textContent = yaz(rekor); carpanEl.textContent = '×1';
    carpanEl.parentNode.classList.remove('aktif');
    isikEl.style.transform = 'scaleX(1)'; isikEl.parentNode.setAttribute('aria-valuenow', '100');
  }

  // ---------------------------------------------------------------
  // KAYIT — savunmaci okuma
  // ---------------------------------------------------------------
  function AppKayitSurum() { return window.AppKayitGoc && window.AppKayitGoc.surum ? window.AppKayitGoc.surum : 3; }
  function sayi(v) { return typeof v === 'number' && isFinite(v) && v >= 0 ? v : 0; }
  function kayitOku() {
    var P = window.AppProgress, ab;
    if (!P) return { rekor: 0, kosu: 0, gun: '', gunJeton: 0 };
    if (typeof P.surum === 'number' && P.surum > AppKayitSurum()) return null;   // daha yeni kayit: dokunma
    ab = P.atesBocegi;
    if (!ab || typeof ab !== 'object' || Array.isArray(ab)) { ab = { rekor: 0, kosu: 0, gun: '', gunJeton: 0 }; P.atesBocegi = ab; }
    ab.rekor = sayi(ab.rekor); ab.kosu = sayi(ab.kosu); ab.gunJeton = sayi(ab.gunJeton);
    if (typeof ab.gun !== 'string') ab.gun = '';
    return ab;      // AppProgress icindeki AYNI nesne: AppGold.add ile birlikte tek yazimda diske gider
  }

  // ---------------------------------------------------------------
  // KOSU BITISI — tek kez: rekor, esik odulu, kosu jetonu, kayit, sonuc karti
  // ---------------------------------------------------------------
  function kosuBitti() {
    if (bitisIsleniyor) return;
    bitisIsleniyor = true;
    var ab = kayitOku(), puan = Math.floor(durum.puan), toz = durum.toz;
    if (!ab) {                       // desteklenmeyen (daha yeni) kayit surumu: yazma, odeme yok
      sonSonuc = { puan: puan, toz: toz, eskiRekor: 0, yeniRekor: false, esik: { jeton: 0, adet: 0 }, kj: { jeton: 0, ham: 0, aktif: true }, toplam: 0, gunJeton: 0, yazilmadi: true };
      return;
    }
    sonSonuc = odemeUygula(ab, puan, toz);
    if (window.Siralama) window.Siralama.gonder('ates', puan, { sure: durum.t });
  }
  // Rekor, esik odulu, kosu jetonu ve kosu sayaci; bekleyen odeme (bo) AYNI yazimda silinir
  // (ne kaybolur ne iki kez odenir). Donus: sonuc karti verisi.
  function odemeUygula(ab, puan, toz) {
    var bg = bugun();
    var gunJeton = ab.gun === bg ? ab.gunJeton : 0, eskiRekor = ab.rekor, oncekiKosu = ab.kosu;
    var esik = AB.esikOdulu(eskiRekor, puan, AYAR), kj = AB.kosuJetonu(puan, toz, gunJeton, AYAR);
    var toplam = esik.jeton + kj.jeton;
    ab.rekor = Math.max(eskiRekor, puan);
    ab.kosu += 1; ab.gun = bg; ab.gunJeton = gunJeton + kj.ham;
    delete ab.bo;
    // Kayit ve jeton tek yazimda: ab bellekte guncel, AppGold.add tum ilerlemeyi bir kez yazar.
    if (toplam > 0 && window.AppGold) window.AppGold.add(toplam);
    else if (window.AppSaveProgress) window.AppSaveProgress({ atesBocegi: ab });
    rekor = ab.rekor;
    return { puan: puan, toz: toz, eskiRekor: eskiRekor, yeniRekor: puan > eskiRekor && oncekiKosu > 0, esik: esik, kj: kj, toplam: toplam, gunJeton: gunJeton };
  }
  // Ikinci sans teklifi acilmadan (bitti aninda) bekleyen odeme kalici kayda yazilir.
  function bekleyenOdemeYaz() {
    var ab = kayitOku();
    if (!ab || !durum) return;
    ab.bo = { p: Math.floor(durum.puan), t: durum.toz };
    if (window.AppSaveProgress) window.AppSaveProgress({ atesBocegi: ab });
  }
  // Reklam izlendi, kosu suruyor: bekleyen odeme kayittan kalkar (odeme gercek bitiste).
  function bekleyenOdemeSil() {
    var ab = kayitOku();
    if (!ab || ab.bo === undefined) return;
    delete ab.bo;
    if (window.AppSaveProgress) window.AppSaveProgress({ atesBocegi: ab });
  }
  // Oyun yuklenince bir kez: onceki oturumda teklif / reklam sirasinda kapanmis kosu odenir.
  // Bozuk bo odenmeden silinir. Daha yeni kayit surumune (kayitOku null) dokunulmaz.
  function eskiOdemeyiTamamla() {
    var ab = kayitOku(), bo;
    if (!ab || ab.bo === undefined) return;
    bo = ab.bo;
    if (bo && typeof bo === 'object' && !Array.isArray(bo) && sayi(bo.p) === bo.p && sayi(bo.t) === bo.t) {
      odemeUygula(ab, Math.floor(bo.p), Math.floor(bo.t));
      return;
    }
    delete ab.bo;
    if (window.AppSaveProgress) window.AppSaveProgress({ atesBocegi: ab });
  }

  function jetonSatiri(ad, miktar, sinif) {
    return '<div class="' + sinif + '"><span>' + ad + '</span><b>' + window.CoinSVG(true) + '+' + yaz(miktar) + '</b></div>';
  }
  function sonucGoster() {
    var s = sonSonuc, E = AYAR.ekonomi, alt;
    if (!s) return;
    sonBaslik.innerHTML = s.yeniRekor
      ? '<span>Yeni</span> <span>Rekor!</span>'
      : '<span>Işık</span> <span>Söndü</span>';
    alt = '<div class="ab-sonpuan">' + yaz(s.puan) + '</div><div class="ab-sonsatir">Rekor: ' + yaz(Math.max(s.eskiRekor, s.puan)) +
      (s.yeniRekor && s.eskiRekor > 0 ? '  ·  Önceki: ' + yaz(s.eskiRekor) : '') + '  ·  Toz: ' + s.toz + '</div>';
    alt += '<div class="ab-kazanc">';
    if (s.kj.aktif) alt += jetonSatiri('Koşu jetonu', s.kj.jeton, 'ab-kz-satir');
    if (s.esik.jeton > 0) alt += jetonSatiri('Rekor eşiği' + (s.esik.adet > 1 ? ' ×' + s.esik.adet : ''), s.esik.jeton, 'ab-kz-satir');
    if (s.toplam > 0) alt += jetonSatiri('Toplam', s.toplam, 'ab-kz-toplam');
    alt += '</div>';
    if (s.yazilmadi) alt += '<div class="ab-not">Bu kayıt sürümü desteklenmiyor; ödül verilmedi.</div>';
    else if (!s.kj.aktif) alt += '<div class="ab-not">Koşu jetonu için en az ' + E.AKTIF_TOZ + ' toz ve ' + yaz(E.AKTIF_PUAN) + ' puan gerekir.</div>';
    else if (s.kj.ham > s.kj.jeton) alt += '<div class="ab-not">Günlük sınır aşıldı: ' + s.kj.ham + ' jetonun ' + s.kj.jeton + ' kadarı ödendi.</div>';
    sonAlt.innerHTML = alt;
    sonEl.classList.add('show');
    if (s.yeniRekor) sonucEfekt(s);
    sesOlay(s.yeniRekor ? 'kazan' : 'kaybet');
  }

  // ---------------------------------------------------------------
  // OLAYLAR, DONGU
  // ---------------------------------------------------------------
  function olayIsle(olaylar) {
    var i, o, f;
    for (i = 0; i < olaylar.length; i++) {
      o = olaylar[i];
      if (o.tur === 'toz') { f = 660 + Math.min(durum.zincir, 20) * 28; ton(f, f * 1.5, 0.09, 'sine', 0.07); }
      else if (o.tur === 'kivilcim') { dizi([[784, .1, .1, 0], [1175, .16, .1, 70]], 'triangle'); titret(10); }
      else if (o.tur === 'hasar') {
        if (o.engel === 'dal') { ton(150, 50, 0.34, 'sawtooth', 0.13); ton(90, 40, 0.3, 'square', 0.05); titret([60, 30, 60]); }   // yarim bar: agir
        else { ton(220, 90, 0.2, 'sawtooth', 0.1); titret(35); }
        hisVer('suzulCarpma', tuval);
      }
      else if (o.tur === 'bomba') { ton(110, 38, 0.36, 'sine', 0.15); ton(190, 70, 0.14, 'triangle', 0.06); titret([45, 25, 45]); bombaPatlat(o.x - durum.mesafe, o.y); hisVer('suzulCarpma', tuval); }
      else if (o.tur === 'sarmasikUyari') { dizi([[880, .07, .09, 0], [880, .07, .09, 120]], 'square'); }
      else if (o.tur === 'sarmasik') { ton(280, 150, 0.2, 'triangle', 0.1); ton(120, 80, 0.16, 'sine', 0.08); titret([25, 20, 25]); hisVer('suzulCarpma', tuval); }
      else if (o.tur === 'yutuldu') tozSon(o.x - durum.mesafe, o.y);     // sessiz (cok toz ayni anda yutulur); gorsel: alfa sonmesi
      else if (o.tur === 'ag') { ton(300, 200, 0.12, 'sine', 0.07); titret(18); hisVer('suzulCarpma', tuval); }
      else if (o.tur === 'bolge') {
        eskiBolge = oncekiBolge; oncekiBolge = o.bolge;
        gecis = azHareketOn ? 1 : 0;
        dizi([[392, .12, .09, 0], [523, .12, .09, 100], [659, .2, .09, 200]], 'triangle');
      }
      else if (o.tur === 'kademe') { bolgeUlasti(o.kademe); if (!durum.bitti) { bolgeYaz(o.kademe); hisVer('suzulBolge', null); } }              // 13: "Bolge N" (sessiz; ayni adimda olum varsa yazi yok)
      else if (o.tur === 'sersem') { ton(640, 320, 0.12, 'triangle', 0.08); ton(900, 700, 0.18, 'sine', 0.04); titret(20); hisVer('suzulCarpma', tuval); }   // tavana carpma: hafif "tok"
      else if (o.tur === 'uyandi') { ton(500, 760, 0.08, 'sine', 0.05); }
      else if (o.tur === 'zemin') { ton(330, 660, 0.12, 'square', 0.06); }                 // zemine degme: kisa sicrama sesi (olum sesi bitti'de)
      else if (o.tur === 'bitti') {
        titret([30, 40, 60]);
        hisVer('suzulOlum', tuval);
        olumTur = o.sebep === 'zemin' ? 'zemin' : 'isik';
        basili = false; isaretciler = 0; tusBasili = false;   // girdi kilidi (aktifMi zaten bitti'de girdiyi yutar)
        if (sansVar()) { odemeBekliyor = true; bekleyenOdemeYaz(); }   // ikinci sans teklifi sonme bitince: odeme teklif sonucuna kadar bekler (kapanirsa kayitta kalir)
        else kosuBitti();            // odul + kayit tek kez (bitisIsleniyor); sonuc karti sonme bitince dongude gelir
        sonme = 0;
        ton(520, 55, sonmeSuresi() + 0.1, 'sine', 0.09);     // sonme sesi
      }
    }
  }

  // 13: kademe yazisi. Kendiliginden BOLGE_YAZI_SN sonra kaybolur (CSS animasyonu da ayni surede soner); yeni kosu / cikis gizler.
  function bolgeYaz(n) {
    if (!bolgeEl) return;
    bolgeEl.textContent = 'Bölge ' + n;
    bolgeEl.classList.remove('show'); void bolgeEl.offsetWidth; bolgeEl.classList.add('show');   // animasyon her geciste bastan
    bolgeKalan = BOLGE_YAZI_SN;
  }
  function bolgeGizle() { bolgeKalan = 0; if (bolgeEl) { bolgeEl.classList.remove('show'); bolgeEl.textContent = ''; } }

  function rafDurdur() { if (rafId) { cancelAnimationFrame(rafId); rafId = 0; } }

  function dongu(z) {
    var dt, n = 0, olaylar, saniye = z / 1000;
    rafId = requestAnimationFrame(dongu);
    if (ekran.classList.contains('offstage')) { dur(); return; }
    if (!cssW && !boyutla()) return;
    dt = sonZaman ? Math.max(0, saniye - sonZaman) : 0;
    sonZaman = saniye;
    uyumOlc(dt);
    dt = Math.min(dt, MAKS_FARK);
    zaman = saniye;
    if ((kare++ & 31) === 0) azHareketOn = azHareket();
    if (bolgeKalan > 0) { bolgeKalan -= dt; if (bolgeKalan <= 1e-9) bolgeGizle(); }
    if (!bekle && !duraklatildi && !durum.bitti && geriSayim > 0) geriSayimIlerlet(dt);   // ikinci sans: dunya donuk
    else if (!bekle && !duraklatildi && !durum.bitti) {
      if (window.Kalite && window.Kalite.nabiz) window.Kalite.nabiz();   // kosu suruyor: otomatik koruma olcumu girdi duraklamasinda da canli (js/kalite.js)
      birikim += dt;
      while (birikim >= DT && !durum.bitti) {
        zincirOnce = durum.zincirSure > DT ? durum.zincir : 0;   // bu adimda suresi dolmayacak zincir
        olaylar = AB.adim(durum, basili);
        if (olaylar.length) olayIsle(olaylar);
        izKaydet();
        birikim -= DT;
        if (++n >= MAKS_ADIM) { birikim = 0; break; }
      }
      if (gecis < 1) gecis = Math.min(1, gecis + dt / BOLGE_GECIS);
      if ((hizSayac++ & 7) === 0) hizOnbellek = AB.zorluk(durum.mesafe).hiz;
    }
    if (durum.bitti && sonme >= 0) {                 // isik sonuyor: dunya yavaslayip donar (zemin olumunde hemen donar), sonra sonuc karti
      var sure = sonmeSuresi(), oran = Math.min(1, sonme / sure);
      if (!azHareketOn && olumTur !== 'zemin') durum.mesafe += hizOnbellek * dt * SONME_YAVAS * (1 - oran) * (1 - oran);
      sonme += dt;
      if (sonme >= sure) {
        sonme = -1;
        ciz(0);                                      // tam karanlik kare
        if (odemeBekliyor) { rafDurdur(); kaliteBekleyeniUygula(); teklifAc(); return; }   // dongu teklif ve reklam boyunca durur
        sonucGoster(); rafDurdur(); kaliteBekleyeniUygula();
        return;
      }
    }
    ciz(durum.bitti && sonme < 0 ? 0 : dt);        // sonme sirasinda parcacik/kanat gercek dt ile ilerler (olumcul bomba patlamasi gorunur)
  }

  function izKaydet() {
    if ((adimSayaci++ & 1) !== 0) return;      // 60 Hz ornek
    var i = (izBas + izN) % IZ_ORNEK;
    if (izN < IZ_ORNEK) izN++; else izBas = (izBas + 1) % IZ_ORNEK;
    izM[i] = durum.mesafe; izY[i] = durum.y;
  }

  // ---------------------------------------------------------------
  // IKINCI SANS (reklam, docs/gorev-reklam.md 1.4)
  // Reklam desteklenmiyorsa (normal tarayici) hic devreye girmez: odeme bitti olayinda, sonuc karti sonme bitince (eski
  // akis aynen). Destek varsa ve bu kosuda kullanilmadiysa (her olum turu: isik ve zemin) odeme ertelenir; sonme bitince
  // (tam karanlik kare) dongu durur, teklif acilir. Hayir / geri / reklam yarida: odeme + sonuc karti. Reklam sonuna
  // kadar izlendi ve hala ayni kosu: AB.ikinciSans, GERI_SAYIM sn donuk dunya, sonra devam. Ekrandan cikis (dur) bekleyen
  // odemeyi hemen yapar; gec gelen teklif sonucu kosuNo ile ayiklanir.
  // ---------------------------------------------------------------
  function sansVar() {
    var R = window.Reklam;
    if (sansKullanildi || !R || typeof R.ikinciSans !== 'function' || typeof R.destekleniyor !== 'function') return false;
    try { return R.destekleniyor() === true; } catch (e) { return false; }
  }
  function odemeyiTamamla() { if (odemeBekliyor) { odemeBekliyor = false; kosuBitti(); } }
  function teklifAc() {
    var no = kosuNo, p;
    sansKullanildi = true;                     // kosu basina bir kez (reddedilse ya da reklam yarida kalsa da)
    try {
      p = window.Reklam.ikinciSans({ baslik: 'Işık söndü', metin: 'Reklam izlersen ışığın yarıya dolar, kaldığın yerden devam edersin.',
        evet: 'Reklam izle ve devam et', hayir: 'Hayır, bitir' });
    } catch (e) { p = null; }
    Promise.resolve(p).then(function (r) { teklifSonuc(no, r === true); }, function () { teklifSonuc(no, false); });
  }
  function teklifSonuc(no, tamam) {
    if (no !== kosuNo || !calisiyor || !durum || !durum.bitti || !odemeBekliyor) return;   // kosu degisti / ekran kapandi
    if (!tamam || ekran.classList.contains('offstage')) { odemeyiTamamla(); sonucGoster(); return; }
    canlan();
  }
  function canlan() {
    AB.ikinciSans(durum, { zincir: zincirOnce });
    odemeBekliyor = false;                     // kosu simdi surer; odeme gercek bitiste (bitisIsleniyor hic kurulmadi)
    bekleyenOdemeSil();
    olumTur = ''; sonme = -1;
    basili = false; isaretciler = 0; tusBasili = false;
    izN = 0; izBas = 0; parc.fill(0); parcBirikim = 0;   // dusus/sonme izi yeni konuma cizgi cekmesin
    hizOnbellek = AB.zorluk(durum.mesafe).hiz;
    birikim = 0; sonZaman = 0;
    geriSayim = AB.IKINCI_SANS.GERI_SAYIM; geriSayimSon = 0; geriSayimYaz();
    ton(392, 784, 0.25, 'triangle', 0.08);
    if (!rafId) rafId = requestAnimationFrame(dongu);
  }
  function geriSayimIlerlet(dt) {
    geriSayim -= dt;
    if (geriSayim <= 1e-9) { geriSayim = 0; birikim = 0; geriSayimGizle(); ton(660, 990, 0.12, 'sine', 0.07); return; }
    geriSayimYaz();
  }
  function geriSayimYaz() {
    var n = Math.ceil(geriSayim - 1e-9);
    if (n === geriSayimSon) return;
    geriSayimSon = n;
    if (n > 0 && sonZaman) ton(520, 520, 0.08, 'sine', 0.06);   // her saniye kisa tik (ilk karede canlanma sesi caliyor)
    if (!geriSayimEl) return;
    geriSayimEl.textContent = String(n);
    geriSayimEl.classList.add('show');
  }
  function geriSayimGizle() {
    geriSayim = 0; geriSayimSon = 0;
    if (geriSayimEl) { geriSayimEl.classList.remove('show'); geriSayimEl.textContent = ''; }
  }

  // ---------------------------------------------------------------
  // KOSU YASAM DONGUSU
  // ---------------------------------------------------------------
  // Kosu durumu: Bolge 1 eskisi gibi secenek yok (oyunOlustur(tohum)); n >= 2 cekirdegin bolgeBaslangic secenegiyle (7.2).
  function durumKur(n) {
    kosuBolge = tamBolge(n) ? n : 1;
    var s = kosuBolge > 1 && AB.bolgeBaslangic ? AB.bolgeBaslangic(kosuBolge) : null;
    durum = s ? AB.oyunOlustur(kosuTohum, s) : AB.oyunOlustur(kosuTohum);
  }
  // bolgeIste (yalniz sayi; tiklama dinleyicisinden gelen olay nesnesi yok sayilir): gelistirme kancasi bolgeGit.
  function yeniKosu(bolgeIste) {
    rafDurdur();
    odemeyiTamamla();                 // acik teklifin kosusu (normalde dur() zaten odedi)
    kosuNo++;
    bolgeKayit = bolgeKayitCoz(depoOku());                 // her kosuda tazeden (konsoldan yazilan kayit da gecerli)
    secimAcik = !!secimEl && bolgeKayit.enYuksek >= 2;
    kosuTohum = tohumUret();
    durumKur(typeof bolgeIste === 'number' ? bolgeIste : (secimAcik ? bolgeKayit.son : 1));
    var kk = kayitOku(); rekor = Math.max(rekor, kk ? kk.rekor : 0);
    rekorIz = window.Efekt ? window.Efekt.rekorIzci(rekor, 0) : null;
    if (window.Efekt) window.Efekt.vurguKaldir(puanEl.parentNode, puanEl.parentNode.querySelector('.l'));
    pal = paletOku();
    birikim = 0; sonZaman = 0; kare = 0; basili = false; isaretciler = 0; tusBasili = false;
    bekle = true; duraklatildi = false; bitisIsleniyor = false; sonSonuc = null;
    gecis = 1; eskiBolge = oncekiBolge = durum.gorunenBolge; izN = 0; izBas = 0; adimSayaci = 0;
    hizOnbellek = AB.zorluk(durum.mesafe).hiz; hizSayac = 0; parcBirikim = 0;
    parc.fill(0); yildizlar.fill(0); kanatFaz = 0; azHareketOn = azHareket();
    sonme = -1; olumTur = '';
    sansKullanildi = false; geriSayimGizle(); bolgeGizle();
    sonEl.classList.remove('show'); durEl.classList.remove('show');
    acilisYaz();
    ipucuEl.classList.remove('show'); void ipucuEl.offsetWidth; ipucuEl.classList.add('show');     // belirme animasyonu her kosuda yeniden
    hudSifirla();
    if (kaliteBekliyor && cssW) boyutla();     // onceki kosuda ertelenen kalite degisimi (boyutla gorselKur'u guncel paletle yapar)
    if (cssW && JSON.stringify(pal) !== paletAnahtar) gorselKur();
    calisiyor = true;
    rafId = requestAnimationFrame(dongu);
  }

  function duraklat() {
    if (!calisiyor || duraklatildi || !durum) return;
    if (durum.bitti) { basili = false; isaretciler = 0; tusBasili = false; return; }     // sonme / sonuc: akis kesilmez
    rafDurdur();
    basili = false; isaretciler = 0; tusBasili = false;
    if (!durum.bitti && !bekle) {
      duraklatildi = true;
      durEl.classList.add('show');
    }
    kaliteBekleyeniUygula();          // kosu surerken ertelenen kalite degisimi: dongu durdu, yeniden kurulum simdi
  }
  function devam() {
    if (!calisiyor || !duraklatildi) return;
    duraklatildi = false; sonZaman = 0; birikim = 0;
    durEl.classList.remove('show');
    if (!rafId) rafId = requestAnimationFrame(dongu);
  }

  function dur() {
    rafDurdur();
    odemeyiTamamla();                 // sonme ya da teklif sirasinda cikis: bitmis kosu odenir (teklif sonucu artik yok sayilir)
    geriSayimGizle(); bolgeGizle();
    calisiyor = false; duraklatildi = false; basili = false; isaretciler = 0; tusBasili = false;
    kosuNo++; sonme = -1;                       // sonme akisi biter; sonuc karti gelmez
    durEl.classList.remove('show'); sonEl.classList.remove('show');
  }

  // ---------------------------------------------------------------
  // GIRDI
  // ---------------------------------------------------------------
  function basla() {
    if (!bekle) return;
    bekle = false; ipucuEl.classList.remove('show'); sonZaman = 0;
    secimOdak(false);                           // gorunmez katmandaki dugmeler Tab ile odak almaz
    if (window.Kalite) window.Kalite.olc();     // sessiz otomatik koruma: kare suresi olcumu (yalniz acar; js/kalite.js)
    if (!rafId && calisiyor && !duraklatildi) rafId = requestAnimationFrame(dongu);
  }
  function aktifMi() { return calisiyor && !duraklatildi && durum && !durum.bitti && !ekran.classList.contains('offstage'); }
  // Bolge dugmesi (7.2): kosu hemen o bolgeden baslar (ek onay yok). Kilitli (ulasilmamis) bolge secilemez: dugme disabled ve burada da
  // reddedilir. Secim "son" olarak yazilir (bir sonraki acilista vurgulu). Bekleme disinda (kosu basladiysa) etkisiz.
  function bolgeSec(n, el) {
    if (!secimAcik || !bekle || !aktifMi() || !tamBolge(n) || n > bolgeKayit.enYuksek) return false;
    if (n !== kosuBolge) {
      durumKur(n);
      eskiBolge = oncekiBolge = durum.gorunenBolge; izN = 0; izBas = 0; hizOnbellek = AB.zorluk(durum.mesafe).hiz;
      acilisYaz();                              // katman sonerken vurgu ve 'Bolge N' yazisi secilen bolgeyi gostersin
    }
    if (n !== bolgeKayit.son) { bolgeKayit.son = n; bolgeKaydet(); }
    if (el && el.blur) el.blur();               // odak dugmede kalmasin (Bosluk tusu kosuyu yonetir)
    basla();
    return true;
  }
  secimDugme.forEach(function (b, i) { if (b) b.addEventListener('click', function () { bolgeSec(i, b); }); });

  tuval.addEventListener('pointerdown', function (e) {
    if (!aktifMi()) return;
    e.preventDefault();
    try { tuval.setPointerCapture(e.pointerId); } catch (x) { /* eski tarayici */ }
    isaretciler++; basili = true; basla();
  });
  function birak() { if (isaretciler > 0) isaretciler--; basili = isaretciler > 0 || tusBasili; }
  tuval.addEventListener('pointerup', birak);
  tuval.addEventListener('pointercancel', birak);
  tuval.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.addEventListener('keydown', function (e) {
    if (!aktifMi()) return;
    if (bekle && secimEl && e.target && secimEl.contains && secimEl.contains(e.target)) return;   // odakli bolge dugmesi: tus dugmenin (click)
    if (e.code === 'Space' || e.code === 'ArrowUp') {
      e.preventDefault();
      if (!e.repeat) { tusBasili = true; basili = true; basla(); }
    } else if (e.code === 'Escape' || e.code === 'KeyP') { duraklat(); }
  });
  document.addEventListener('keyup', function (e) {
    if (e.code === 'Space' || e.code === 'ArrowUp') { tusBasili = false; basili = isaretciler > 0; }
  });
  window.addEventListener('blur', function () { isaretciler = 0; tusBasili = false; basili = false; duraklat(); });
  document.addEventListener('visibilitychange', function () { if (document.hidden) duraklat(); });

  q('abDurBtn').addEventListener('click', function () { if (aktifMi() && !bekle) duraklat(); });
  q('abDevam').addEventListener('click', devam);
  q('abYeniden').addEventListener('click', yeniKosu);
  q('abTekrar').addEventListener('click', yeniKosu);
  q('abAna').addEventListener('click', function () { var b = q('atesBackBtn'); if (b) b.click(); });

  function olcuDegisti() {
    if (!calisiyor || ekran.classList.contains('offstage')) return;
    if (boyutla() && (!rafId) && (duraklatildi || (durum && durum.bitti) || bekle)) ciz(0);
  }
  if (window.ResizeObserver) new ResizeObserver(olcuDegisti).observe(alan);
  else window.addEventListener('resize', olcuDegisti);
  // "Efektleri azalt" degisince (DPR tavani, sade yol) tuval yeniden boyutlanir; kosu ve oyun durumu aynen surer. Dongu calisirken
  // (kosu ya da sonme; bekleme ekrani haric) senkron yeniden kurulum (boyutla + gorselKur, 100-300 ms) donma yapar: ertelenir,
  // duraklama / kosu sonu / yeni kosuda uygulanir. Yalniz ucuz sade bayragi hemen izler (tam yolun kc / ac'si kuruluyken).
  function kaliteDegisti() {
    if (!calisiyor || ekran.classList.contains('offstage')) return;   // start() olcuyu sifirlar, guncel kaliteyle kurar
    if (rafId && !bekle) {
      kaliteBekliyor = true;
      sade = kurSade || dusukKalite();
      return;
    }
    olcuDegisti();
  }
  function kaliteBekleyeniUygula() { if (kaliteBekliyor) olcuDegisti(); }
  if (window.Kalite) window.Kalite.abone(kaliteDegisti);

  eskiOdemeyiTamamla();

  // ---------------------------------------------------------------
  // GELISTIRME KANCALARI (YALNIZ yerel adreste; js/reklam.js yerelAdres kurali, kopya: kalite.js / fpsGosterge.js gibi)
  //   ?enYuksekBolge=N   (1..5) 'ait_suzul_bolge' kaydina en yuksek bolgeyi yazar (kalici; son secilen N'yi asamaz)
  //   bolgeGit(N)        konsoldan: acik kosu birakilir (Yeniden Basla gibi, odeme yok), Bolge N basindan yeni kosu hemen baslar
  //                      (kilit sayilmaz, son secilen ve en yuksek bolge degismez; sonraki bolgeye gecis normal sayilir)
  // Capacitor yerel uygulamasi (https://localhost kokeni) yerel adres sayilmaz: ilk satir js/reklam.js yerelMi kurali.
  // ---------------------------------------------------------------
  function yerelAdres() {
    try { if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) return false; }
    catch (e) { /* denetlenemedi: reklam.js yerelMi gibi yerel uygulama sayilmaz */ }
    var l = window.location || {};
    if (l.protocol === 'file:') return true;
    var h = String(l.hostname || '').toLowerCase();
    if (/^(localhost|127\.0\.0\.1|\[::1\]|::1)$/.test(h)) return true;
    var m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
    if (!m) return false;
    var a = Number(m[1]), b = Number(m[2]);
    if (Number(m[3]) > 255 || Number(m[4]) > 255) return false;
    return a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31);
  }
  if (yerelAdres()) {
    (function () {
      var m = /[?&]enYuksekBolge=(\d+)(?:&|$)/.exec(String((window.location || {}).search || '')), n = m ? Number(m[1]) : 0, g;
      if (!tamBolge(n)) return;
      g = bolgeKayitCoz(depoOku());
      if (g.yaz) depoYaz({ v: 1, enYuksek: n, son: Math.min(g.son, n) });
    })();
    window.bolgeGit = function (n) {
      n = Math.floor(+n);
      if (!tamBolge(n) || !calisiyor || ekran.classList.contains('offstage')) return false;
      yeniKosu(n); basla();
      return true;
    };
  }

  // ---------------------------------------------------------------
  // DISARI
  // ---------------------------------------------------------------
  window.AtesBocegiOyun = {
    // Ekran her acildiginda: tuvali olc, temayi oku, yeni kosu baslat.
    start: function () {
      dur();
      cssW = 0;                  // ilk karede yeniden olculur (ekran gecisi sirasinda)
      yeniKosu();
      if (boyutla()) ciz(0);
    },
    dur: dur,
    // market.js temayiYay: palet yeniden okunur, onbellekli katmanlar yeniden kurulur
    temaDegisti: function () {
      pal = paletOku();
      // ekran sahne disindaysa katmanlar simdi kurulmaz (market'te her tema seciminde 12 katman tuvali bosuna ciziliyordu):
      // start() olcuyu sifirlar, ilk karede boyutla -> gorselKur yeni paletle kurar
      if (ekran.classList.contains('offstage')) { cssW = 0; return; }
      if (cssW && JSON.stringify(pal) !== paletAnahtar) gorselKur();
      if (calisiyor && durum && !rafId && cssW) ciz(0);
    },
    // AppReset: acik kosuyu at, HUD'u sifirla
    sifirla: function () {
      odemeBekliyor = false;     // sifirlanan kayda eski kosu yazilmaz
      dur();
      durum = null; rekor = 0; sonSonuc = null;
      bolgeKayit = { enYuksek: 1, son: 1, yaz: true }; bolgeBellek = null;   // 'ait_suzul_bolge' anahtarini core.js sifirlamasi siler
      hudSifirla();
    }
  };
})();
