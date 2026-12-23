// marketEkran.js — MARKET'in gorunen yuzu.
// Sadece DOM isi yapar; sahiplik/fiyat/secki/kutu sorularini AppMarket'e sorar.
//
// MAGAZA   : reklamsiz -> gunluk hediye -> reklam satirlari (+200 altin, %20 indirim)
//            -> kutular -> gunun seckisi (4 saatte bir)
//            Reklam satirlari yalnizca Reklam.destekleniyor() iken gorunur (tarayicida gizli).
// ENVANTER : oyun sekmeleri (Hepsi + bes oyun). Oyun sekmesinde her tema o oyunun kendi sahnesiyle bir karodur ve tek
//            dokunusla yalniz o oyuna secilir; "Hepsine uygula" secili temayi bes oyuna tasir. Hepsi sekmesinde kart bes sahneyi
//            birden gosterir, "Kullan" bes oyuna birden uygular.
//
// ONIZLEME : kartlarda elle cizilmis resim YOK. Temanin gercek oyun nesneleri
// (2048 karosu, Kacis yilani, Tempo blogu, Sirala Dur sisesi) oyunlardaki
// AYNI siniflarla kucuk olcekte kurulur ve temanin degiskenleri uzerlerine
// yazilir. Kartta ne goruluyorsa oyunda da o cikar.
//
// Dogrudan satin alinabilen TEK yer gunun seckisidir; geri kalani kutudan cikar.

window.MarketEkran = (function () {
  'use strict';

  var M = window.AppMarket;
  if (!M || !M.temalar) { console.error('marketEkran.js: market.js yuklenmemis'); return {}; }

  var mod = 'magaza';                 // 'magaza' | 'envanter'
  var oyun = '';                      // envanter sekmesi: '' (Hepsi) ya da AppMarket.OYUNLAR anahtari
  var OYUN_BILGI = {                  // ad: baslik; kisa: sekme etiketi; ikon: ana ekran simge sinifi
    h2048:    { ad: 'Hedef 2048', kisa: '2048', ikon: 'icon-2048' },
    kacis:    { ad: 'Kaçış?', kisa: 'Kaçış?', ikon: 'icon-kacis' },
    tempo:    { ad: 'Tempo Küp', kisa: 'Tempo', ikon: 'icon-blocks' },
    susirala: { ad: 'Sırala Dur', kisa: 'Sırala', ikon: 'icon-potion' },
    ates:     { ad: 'Karanlıkta Süzül', kisa: 'Süzül', ikon: 'icon-ates' }
  };
  var kuruldu = false;
  var sayacId = null;
  var el = {};

  function q(id) { return document.getElementById(id); }

  // ---------------------------------------------------------------
  // IKONLAR
  // ---------------------------------------------------------------
  var KAMERA_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="M23 7l-7 5 7 5V7Z"/>' +
    '<rect x="1" y="5" width="15" height="14" rx="2"/></svg>';
  var KILIT_SVG =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" ' +
    'stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="10" rx="2"/>' +
    '<path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>';

  var TIK_SVG = '<svg class="mk-tik" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  function koyulastir(hex) {
    var r = parseInt(hex.substr(1, 2), 16),
        g = parseInt(hex.substr(3, 2), 16),
        b = parseInt(hex.substr(5, 2), 16);
    function d(x) { x = Math.round(x * 0.42); return (x < 16 ? '0' : '') + x.toString(16); }
    return '#' + d(r) + d(g) + d(b);
  }

  function sandikSVG(renk, koyu) {
    return '<svg class="mk-sandik-svg" viewBox="0 0 64 54" xmlns="http://www.w3.org/2000/svg">' +
      '<rect x="6" y="24" width="52" height="26" rx="3" fill="' + renk + '"/>' +
      '<path d="M6 24V17a26 26 0 0 1 52 0v7Z" fill="' + renk + '"/>' +
      '<path d="M12 21a20 20 0 0 1 21-14" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" fill="none" opacity=".4"/>' +
      '<rect x="27" y="17" width="10" height="33" fill="' + koyu + '" opacity=".55"/>' +
      '<rect x="6" y="24" width="52" height="26" rx="3" fill="none" stroke="' + koyu + '" stroke-width="2.4"/>' +
      '<path d="M6 24V17a26 26 0 0 1 52 0v7Z" fill="none" stroke="' + koyu + '" stroke-width="2.4" stroke-linejoin="round"/>' +
      '<rect x="24" y="28" width="16" height="13" rx="2.5" fill="' + koyu + '"/>' +
      '<circle cx="32" cy="34" r="2.6" fill="' + renk + '"/>' +
      '</svg>';
  }

  // ---------------------------------------------------------------
  // ONIZLEME — gercek oyun nesneleri, kucuk olcekte
  // Varsayilan temada oyunlarin kendi renkleri gerekir; onlar oyun
  // dosyalarinda durdugu icin (ve oyunlar tembel yuklendigi icin) burada
  // yalnizca onizleme amacli birer kopyasi tutulur.
  // ---------------------------------------------------------------
  var OZ = {
    blokRenk: ['#5CC8FF', '#B58CFF', '#FFCF5C', '#4FE39A', '#FF7F92'],   // tempoKup.js RENKLER
    yilanRenk: ['#E0954B', '#8B6FCB'], hedefRenk: '#3FA65C',             // bolumler.js
    sivi: ['#E30A17', '#3AA8E0', '#F2C14E']                              // suSiralaOyun.js RENKLER
  };

  function kutu(sinif, ana) {
    var d = document.createElement('div');
    if (sinif) d.className = sinif;
    if (ana) ana.appendChild(d);
    return d;
  }

  // --- Hedef 2048: 2x2 mini tahta ---
  function karoSahnesi(ana, tema) {
    var sahne = kutu('mo-sahne', ana);
    var tahta = kutu('board mo-board', sahne);
    [['2', 13], ['16', 12], ['256', 9.5], ['2048', 8]].forEach(function (k) {
      var t = kutu('tile', tahta);
      t.setAttribute('data-v', k[0]);
      t.textContent = k[0];
      t.style.fontSize = k[1] + 'px';
    });
    M.karoYaz(tahta, tema.karo);
  }

  // --- Kacis?: iki govde yilani + kahraman. Cizim oyunla AYNI kaynaktan (js/yilanCiz.js):
  //     ayni govde katmanlari, kafa, gozler, kuyruk ve tema karakteri. Tema basina BIR KEZ cizilir,
  //     SVG metni data URL olarak saklanir: kartta tek <img> (Market / Envanter listesinde ~100 SVG dugumu yerine 1). ---
  var YILAN_ONB = {};
  function yilanOnizlemeUrl(tema) {
    var YC = window.YilanCiz, NS = 'http://www.w3.org/2000/svg';
    if (!YC || typeof XMLSerializer === 'undefined') return null;
    var ADIM = 15, KAL = 12.5;
    var yilanlar = [
      { h: [[0, 0], [0, 1], [0, 2]], hedef: false },
      { h: [[1, 3], [2, 3]], hedef: false },
      { h: [[3, 0], [3, 1], [3, 2]], hedef: true }
    ];
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('xmlns', NS);
    svg.setAttribute('viewBox', '0 0 60 60');
    svg.setAttribute('width', '60'); svg.setAttribute('height', '60');
    var v = (tema.deri && !tema.deri.yerlesik) ? tema.deri : null;
    function merkez(v2) { return v2 * ADIM + 7.5; }
    yilanlar.forEach(function (y, si) {
      var g = document.createElementNS(NS, 'g');
      svg.appendChild(g);
      var stil = YC.stil(v ? tema.id : null, v, y.hedef ? OZ.hedefRenk : OZ.yilanRenk[si % OZ.yilanRenk.length], y.hedef, si);
      YC.kur(g, { k: KAL, stil: stil }).guncelle(y.h.map(function (hc) { return [merkez(hc[1]), merkez(hc[0])]; }));
    });
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(new XMLSerializer().serializeToString(svg));
  }
  function yilanSahnesi(ana, tema) {
    var sahne = kutu('mo-sahne', ana);
    var alan = kutu('mo-yilan', sahne);
    var url = YILAN_ONB[tema.id] || (YILAN_ONB[tema.id] = yilanOnizlemeUrl(tema));
    if (!url) return;
    var img = document.createElement('img');
    img.className = 'mo-yilan-img'; img.alt = ''; img.width = 60; img.height = 60; img.src = url;
    alan.appendChild(img);
  }

  // --- Tempo Kup: 3x3 mini tahta, birkac blok ---
  function blokSahnesi(ana, tema) {
    var sahne = kutu('mo-sahne', ana);
    var izgara = kutu('mo-bloklar', sahne);
    var p = (tema.blok && tema.blok.renkler) ? tema.blok.renkler : OZ.blokRenk;
    //  0 0 1
    //  0 . 1
    //  2 2 .
    var desen = [0, 0, 1, 0, -1, 1, 2, 2, -1];
    desen.forEach(function (d) {
      var h = kutu('tp-cell' + (d >= 0 ? ' tp-blok filled' : ''), izgara);
      if (d >= 0) h.style.backgroundColor = p[d % p.length];
    });
    M.blokYaz(izgara, tema.blok);
  }

  // --- Sirala Dur: bir karisik, bir tamamlanmis (kapakli) sise ---
  function siseSahnesi(ana, tema) {
    var sahne = kutu('mo-sahne', ana);
    var tahta = kutu('ss-tahta mo-siseler', sahne);
    var KAT = 12, v = tema.sise || {};
    tahta.style.setProperty('--ss-kat', KAT + 'px');   // siluetli sivi kirpmasi icin
    [[0, 1, 2], [1, 1, 1]].forEach(function (icerik, i) {
      var yuva = kutu('ss-yuva', tahta);
      yuva.style.height = (3 * KAT + 14) + 'px';
      var tup = kutu('ss-tup' + (i === 1 ? ' ss-tamam' : ''), yuva);
      tup.style.height = (3 * KAT + 6) + 'px';
      icerik.forEach(function (renkSira) {
        var s = kutu('ss-sivi', tup);
        s.style.height = KAT + 'px';
        s.style.setProperty('--ss-renk', OZ.sivi[renkSira]);
      });
      var kapak = kutu('ss-kapak' + (i === 1 ? ' oturdu' : ''), yuva);
      kapak.style.bottom = (3 * KAT + 6) + 'px';
      kapak.innerHTML = v.yerlesik ? '' : M.kapakSvgUret(v.kapak, v.kapakRenk);
    });
    M.siseYaz(tahta, tema.sise);
  }

  // --- Ates Bocegi: 58x58 inline SVG (tasarim 7.6, 12.3). Renkler gercek isikCoz
  // ciktisindan gelir (isik, toz, iz, orman bolge tonu, bocek govdesi, engel).
  var ATES_SAYAC = 0;
  function hexKaristir(a, b, t) {
    var s = '#', i, x, y, v;
    for (i = 1; i < 7; i += 2) {
      x = parseInt(a.substr(i, 2), 16); y = parseInt(b.substr(i, 2), 16);
      v = Math.round(x + (y - x) * t);
      s += (v < 16 ? '0' : '') + v.toString(16);
    }
    return s;
  }
  function atesIzDamgalari(iz) {
    var s = '', i, x, a, r = iz.renkler || [iz.renk, iz.renk2];
    for (i = 0; i < 4; i++) {
      x = 24 - i * 5.5; a = (0.6 - i * 0.12).toFixed(2);
      if (iz.sekil === 'damla') {
        s += '<path d="M' + x + ' 26.2C' + (x + 1.8) + ' 28.4 ' + (x + 1.8) + ' 30.2 ' + x + ' 30.6C' + (x - 1.8) + ' 30.2 ' + (x - 1.8) + ' 28.4 ' + x + ' 26.2Z" fill="' + (iz.renkler ? r[i % r.length] : iz.renk) + '" opacity="' + a + '"/>';
      } else if (iz.sekil === 'baklava') {
        s += '<path d="M' + x + ' 26.6L' + (x + 2.2) + ' 29L' + x + ' 31.4L' + (x - 2.2) + ' 29Z" fill="' + r[i % r.length] + '" stroke="#0E1018" stroke-width=".5" opacity="' + a + '"/>';
      } else if (iz.sekil === 'akkor') {
        s += '<rect x="' + (x - 2.6) + '" y="27.2" width="5.2" height="3.6" rx="1.8" fill="' + iz.renk + '" opacity="' + a + '"/>' +
             '<rect x="' + (x - 2.2) + '" y="28.3" width="4.4" height="1.4" rx=".7" fill="' + iz.renk2 + '" opacity="' + a + '"/>';
      } else {
        s += '<rect x="' + (x - 2.6) + '" y="28.1" width="5.2" height="1.8" rx=".9" fill="' + iz.renk + '" opacity="' + a + '"/>';
      }
    }
    return s;
  }
  function atesSahnesi(ana, tema) {
    var sahne = kutu('mo-sahne mo-ates', ana);
    var p = M.isikCoz(tema.isik), id = 'moAtes' + (++ATES_SAYAC);
    var zemin = hexKaristir(hexKaristir(p.bolgeler[0], '#000000', 0.36), p.isik, 0.06);   // temanin orman tonu (oyunla ayni kaynak, 12.3)
    var ic =
      '<svg viewBox="0 0 58 58" aria-hidden="true" focusable="false">' +
      '<defs><radialGradient id="' + id + 'z"><stop offset=".72" stop-color="' + zemin + '"/><stop offset="1" stop-color="' + zemin + '" stop-opacity="0"/></radialGradient>' +
      '<radialGradient id="' + id + 'p"><stop offset="0" stop-color="' + p.isik + '" stop-opacity=".35"/><stop offset="1" stop-color="' + p.isik + '" stop-opacity="0"/></radialGradient></defs>' +
      '<circle cx="29" cy="29" r="22" fill="url(#' + id + 'z)"/>' +
      '<g class="mo-ates-iz' + (p.animasyon ? ' ' + p.animasyon : '') + '">' + atesIzDamgalari(p.iz) + '</g>' +
      '<circle cx="31" cy="29" r="13" fill="url(#' + id + 'p)"/>' +
      '<circle cx="39.5" cy="21.5" r="1.4" fill="' + p.toz + '"/><circle cx="43" cy="35" r="1.4" fill="' + p.toz + '"/><circle cx="37" cy="41.5" r="1.4" fill="' + p.toz + '"/>' +
      '</svg>';
    sahne.innerHTML = ic;
    // Koyu dolgular (govde, dikenli dal) <canvas>'a cizilir: Chrome otomatik karanlik modu satir ici SVG'deki ve <img> SVG'sindeki
    // koyu dolgulari ters cevirip beyaza yakin yapiyor, canvas piksellerine dokunmuyor. Renkler yine temadan (p).
    var cv = document.createElement('canvas');
    cv.className = 'mo-ates-govde';
    cv.setAttribute('aria-hidden', 'true');
    sahne.appendChild(cv);
    atesGovdeCiz(cv, p);
  }
  // 58x58 birim sahnenin koyu katmani; p = M.isikCoz(...) sonucu. getContext yoksa (testlerdeki sahte DOM) sessizce atlar.
  // Cozunurluk: Kalite yoksa eskisi gibi en az 2, cihaz DPR'inin ust tam sayisi; yuksek kalitede bu deger js/kalite.js DPR
  // tavaniyla (2) sinirli (DPR 3'te 3x cizilmez; docs/PERFORMANS.md); orta/dusukte DPR tavani (1,5 / 1). Fonksiyon kendi basina
  // calisir (tools/atesBocegiTemaTest.js metnini ayri sayfaya koyar).
  function atesGovdeCiz(cv, p) {
    var KL = window.Kalite, yuksek = !KL || !KL.seviye || KL.seviye() === 'yuksek';
    var k = Math.max(2, Math.ceil(window.devicePixelRatio || 1));
    if (KL && KL.dprTavan) k = yuksek ? Math.min(k, KL.dprTavan()) : KL.dpr();
    var g = p.govde, x, i, dikenler = [[6, 8.5, 11], [14, 16.5, 19]];
    if (!cv.getContext) return;
    cv.width = 58 * k; cv.height = 58 * k;
    x = cv.getContext('2d');
    if (!x) return;
    x.scale(k, k);
    // bocek: uygulamadaki tek cizim (js/bocekCiz.js), renkler temadan
    x.save(); x.translate(31, 28.7); x.scale(1.9, 1.9);
    window.BocekCiz.ciz(x, { koyu: g.koyu, kin: g.kin, plaka: g.plaka, kanat: g.kanat, isik: p.isik, parlak: '#FFF4D2' }, { faz: 0.3, nabiz: 1 });
    x.restore();
    // ustten sarkan kisa dikenli dal: sag kenardan 6 birim iceride (kenara yapisik tam boy dal oyun siniri gibi okunuyordu); ucu sivri, 2 diken sola
    x.beginPath(); x.moveTo(48, -2); x.lineTo(52, -2); x.lineTo(52, 21); x.lineTo(50, 25.5); x.lineTo(48, 21); x.closePath();
    for (i = 0; i < 2; i++) { x.moveTo(48, dikenler[i][0]); x.lineTo(43.5, dikenler[i][1]); x.lineTo(48, dikenler[i][2]); x.closePath(); }
    x.fillStyle = p.engel.dolgu; x.fill();
    x.globalAlpha = 0.85; x.strokeStyle = p.engel.kenar; x.lineWidth = 1; x.lineJoin = 'round'; x.stroke(); x.globalAlpha = 1;
  }

  var SAHNE = { h2048: karoSahnesi, kacis: yilanSahnesi, tempo: blokSahnesi, susirala: siseSahnesi, ates: atesSahnesi };
  // tek: yalniz o oyunun sahnesi (envanter karosu); yoksa bes sahne birden
  function onizlemeKur(kap, tema, tek) {
    kap.innerHTML = '';
    M.tonYaz(kap, tema.ton);
    M.OYUNLAR.forEach(function (o) { if (!tek || tek === o) SAHNE[o](kap, tema); });
  }

  // HTML metniyle basilan kartlardaki bos onizleme kutularini doldur
  function onizlemeleriDoldur(kok) {
    var kutular = kok.querySelectorAll('.mk-onizleme[data-tema]'), i, t;
    for (i = 0; i < kutular.length; i++) {
      t = M.bul(kutular[i].getAttribute('data-tema'));
      if (t) onizlemeKur(kutular[i], t);
      kutular[i].removeAttribute('data-tema');
    }
  }

  // ---------------------------------------------------------------
  // KURULUM
  // ---------------------------------------------------------------
  function kur() {
    if (kuruldu) return;

    el.govde     = q('mkGovde');
    el.ustSekme  = q('mkUstSekme');
    el.magaza    = q('mkMagaza');
    el.envanter  = q('mkEnvanter');
    el.noads     = q('mkNoAds');
    el.hediye    = q('mkHediye');
    el.reklam    = q('mkReklam');
    el.sandiklar = q('mkSandiklar');
    el.vitrin    = q('mkVitrin');
    el.sayac     = q('mkVitrinSayac');
    el.koleksiyon = q('mkKoleksiyon');
    el.oyunSekme = q('mkOyunSekme');
    el.secim     = q('mkSecim');
    el.izgara    = q('mkIzgara');
    el.sonuc     = q('mkSonuc');
    el.toast     = q('mkToast');
    if (!el.govde) { console.error('marketEkran: screen-market HTML bloklari eksik'); return; }

    el.ustSekme.addEventListener('click', function (e) {
      var b = e.target.closest('[data-mod]');
      if (b) modDegistir(b.getAttribute('data-mod'));
    });
    oyunSekmeKur();
    el.govde.addEventListener('click', tikla);
    el.govde.addEventListener('scroll', isikKaydir, { passive: true });
    el.sonuc.addEventListener('click', function (e) {
      if (e.target.closest('[data-eylem]')) { tikla(e); return; }
      // acilis animasyonu: zemine YA DA kutunun kendisine dokununca odul hemen gorunur (odul zaten kaydedildi)
      if (acilisSonuc) { if (e.target === el.sonuc || e.target.closest('.mk-acilis')) acilisBitir(); return; }
      if (e.target === el.sonuc) sonucKapat();
    });

    var geri = q('marketBackBtn');
    if (geri) geri.addEventListener('click', kapat);

    var giris = q('marketRow');
    if (giris) {
      giris.addEventListener('click', ac);
      giris.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') ac();
      });
    }
    kuruldu = true;
  }

  function modDegistir(yeni) {
    mod = yeni;
    var b = el.ustSekme.querySelectorAll('[data-mod]'), i;
    for (i = 0; i < b.length; i++) b[i].classList.toggle('aktif', b[i].getAttribute('data-mod') === mod);
    el.magaza.style.display   = (mod === 'magaza') ? '' : 'none';
    el.envanter.style.display = (mod === 'envanter') ? '' : 'none';
    el.govde.scrollTop = 0;
    ciz();
    if (window.AtesBocegiIsik) window.AtesBocegiIsik.hedefYenile();
  }

  // ---------------------------------------------------------------
  // OYUN SEKMELERI (envanter)
  // ---------------------------------------------------------------
  var HEPSI_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="4" y="4" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.8"/>' +
    '<rect x="4" y="13.5" width="6.5" height="6.5" rx="1.8"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.8"/></svg>';
  function oyunSekmeKur() {
    if (!el.oyunSekme) return;
    var h = '<button type="button" role="tab" data-oyun=""><i class="mk-os-ikon">' + HEPSI_SVG + '</i><span>Hepsi</span></button>';
    M.OYUNLAR.forEach(function (o) {
      h += '<button type="button" role="tab" data-oyun="' + o + '" aria-label="' + OYUN_BILGI[o].ad + '"><i class="mk-os-ikon ' + OYUN_BILGI[o].ikon + '"></i><span>' + OYUN_BILGI[o].kisa + '</span></button>';
    });
    el.oyunSekme.innerHTML = h;
    var ates = document.querySelector('#cardAtes .icon-ates svg'), yer = el.oyunSekme.querySelector('.icon-ates');   // simge tek kaynaktan (ana ekran)
    if (ates && yer && ates.cloneNode) yer.appendChild(ates.cloneNode(true));
    el.oyunSekme.addEventListener('click', function (e) {
      var b = e.target.closest('[data-oyun]');
      if (b) oyunSec(b.getAttribute('data-oyun'));
    });
    oyunSekmeYaz();
  }
  function oyunSekmeYaz() {
    var b = el.oyunSekme ? el.oyunSekme.querySelectorAll('[data-oyun]') : [], i, a;
    for (i = 0; i < b.length; i++) {
      a = b[i].getAttribute('data-oyun') === oyun;
      b[i].classList.toggle('aktif', a);
      b[i].setAttribute('aria-selected', a ? 'true' : 'false');
    }
  }
  function oyunSec(o) {
    if (o === oyun) return;
    oyun = o;
    if (window.AppFX) window.AppFX.vibrate(8);
    oyunSekmeYaz();
    el.govde.scrollTop = 0;
    ciz();
  }

  // ---------------------------------------------------------------
  // TIKLAMA
  // ---------------------------------------------------------------
  function ses(a, b, sure, guc) { if (window.AppFX) window.AppFX.tone(a, b, sure, 'triangle', guc); }
  function titre(p) { if (window.AppFX) window.AppFX.vibrate(p); }   // titresim ayari kapaliysa AppFX susar

  // Yeni tema (satin alma ya da kutu) kutlamasi: karttan sacilan konfeti.
  // Yalnizca transform/opacity canlanir; "hareketi azalt" aciksa hic calismaz.
  var KONFETI_RENK = ['#7FE6DC', '#B78BFF', '#FFD166', '#4FE39A', '#FF7F92', '#6FD3FF'];
  function konfeti(nadirlik) {
    if (document.querySelector('.phone.reduced-motion')) return;
    var adet = { siradan: 28, nadir: 36, ender: 46, efsanevi: 60 }[nadirlik] || 28, i, e, aci, uzak, don, gecikme;
    var kat = document.createElement('div'), parca = document.createDocumentFragment();
    kat.className = 'mk-konfeti-kat';
    for (i = 0; i < adet; i++) {
      // rastgele sayilar her kalitede ayni sirayla cekilir (Math.random kutu secimiyle ortak); kalite yalniz dugum sayisini kisar
      aci = Math.random() * Math.PI * 2; uzak = 90 + Math.random() * 190;
      don = Math.round(Math.random() * 720 - 360); gecikme = Math.round(Math.random() * 160);
      if (window.Kalite && !window.Kalite.parcacikTut(i, adet)) continue;
      e = document.createElement('i');
      e.style.backgroundColor = KONFETI_RENK[i % KONFETI_RENK.length];
      e.style.setProperty('--dx', (Math.cos(aci) * uzak).toFixed(0) + 'px');
      e.style.setProperty('--dy', (Math.sin(aci) * uzak + 60).toFixed(0) + 'px');
      e.style.setProperty('--don', don + 'deg');
      e.style.animationDelay = gecikme + 'ms';
      parca.appendChild(e);
    }
    kat.appendChild(parca);
    el.sonuc.appendChild(kat);
    setTimeout(function () { if (kat.parentNode) kat.parentNode.removeChild(kat); }, 1700);
  }

  function tikla(e) {
    var b = e.target.closest('[data-eylem]');
    if (!b || b.disabled) return;
    var eylem = b.getAttribute('data-eylem');
    var id = b.getAttribute('data-id');

    if (eylem === 'sonucKapat') { sonucKapat(); return; }

    if (eylem === 'al') {
      if (M.satinAl(id)) {
        ses(660, 990, .18, .18);
        titre([14, 40, 22]);
        sonucGoster({ tur: 'tema', tema: M.bul(id), satinAlma: true });
        ciz();
      } else {
        if (window.AppFX) window.AppFX.vibrate(28);
        mesaj('Jeton yetmiyor');
      }
      return;
    }

    if (eylem === 'sec') {
      var hedef = b.getAttribute('data-oyun') || '';
      if (hedef && M.seciliId(hedef) === id) return;
      if (M.sec(id, hedef)) {     // oyun verilirse yalniz o oyuna, yoksa bes oyuna; sec() oyunlara kendisi yayar
        ses(520, 780, .14, .14);
        sonucKapat();
        mesaj(M.bul(id).ad + (hedef ? ', ' + OYUN_BILGI[hedef].ad + ' için seçildi' : ' beş oyunda kullanılıyor'));
        ciz();
        if (mod === 'envanter' && !oyun) el.govde.scrollTop = 0;
      }
      return;
    }

    if (eylem === 'seckiyeGit') { titre(8); modDegistir('magaza'); el.vitrin.scrollIntoView({ block: 'end' }); return; }   // bugunun seckisindeki tema: satin alinacagi yere gider
    if (eylem === 'kilitli') { titre(12); mesaj('Kutudan ya da seçkiden çıkar'); return; }

    if (eylem === 'reklamAltin' || eylem === 'reklamIndirim') {
      b.disabled = true;
      b.classList.add('bekliyor');
      var altinMi = eylem === 'reklamAltin';
      (altinMi ? M.altinReklamIzle() : M.indirimReklamIzle()).then(function (r) {
        if (r && r.odul) {
          ses(700, 1050, .2, .18);
          mesaj(altinMi ? '+' + r.altin + ' altın' : '%' + M.INDIRIM_YUZDE + ' indirim hakkın hazır');
        } else {
          mesaj('Reklam tamamlanmadı');
        }
        ciz();
      });
      return;
    }

    if (eylem === 'sandik') {
      var s = M.sandikBul(id);
      if (!s) return;
      if (window.AppGold.get() < M.sandikFiyat(id)) {
        if (window.AppFX) window.AppFX.vibrate(28);
        mesaj('Jeton yetmiyor');
        return;
      }
      var sonuc = M.sandikAc(id);
      if (!sonuc) { mesaj('Kutu açılamadı'); return; }
      if (sonuc.tur === 'kapali') { mesaj(sonuc.durum === 'bos' ? 'Bu kutudan çıkacak tema kalmadı' : 'Koleksiyon tamam'); return; }
      if (window.AppFX) window.AppFX.olay('odul');
      titre([14, 40, 14, 40, 26]);
      acilisGoster(s, sonuc);      // odul zaten kaydedildi; animasyon yalniz gorunum
      ciz();
      return;
    }

    if (eylem === 'hediye') {
      b.disabled = true;
      b.classList.add('bekliyor');
      M.hediyeAl(function (odul) {
        if (odul) {
          ses(700, 1050, .2, .18);
          sonucGoster({ tur: 'jeton', jeton: odul.jeton });
        } else {
          mesaj('Reklam tamamlanmadı');
        }
        ciz();
      });
      return;
    }

    if (eylem === 'noads') {
      // TODO: gercek satin alma akisi. Odeme altyapisi baglaninca burasi degisecek.
      mesaj('Satın alma yakında eklenecek');
      return;
    }
  }

  var toastId = null;
  function mesaj(m) {
    if (!el.toast) return;
    el.toast.textContent = m;
    el.toast.classList.add('gorunur');
    clearTimeout(toastId);
    toastId = setTimeout(function () { el.toast.classList.remove('gorunur'); }, 1800);
  }

  // ---------------------------------------------------------------
  // KUTU / HEDIYE / SATIN ALMA SONUCU
  // ---------------------------------------------------------------
  function sonucGoster(sonuc) {
    var ic, t, n;
    if (sonuc.tur === 'tema') {
      t = sonuc.tema; n = M.nadirlikBilgi(t.nadirlik);
      ic = '<div class="mk-sonuc-kart" data-nadirlik="' + t.nadirlik + '">' +
           '<div class="mk-sonuc-ust">' + (sonuc.satinAlma ? 'Satın alındı' : 'Yeni tema') + ' · ' + n.ad + '</div>' +
           '<div class="mk-onizleme" data-tema="' + t.id + '"></div>' +
           '<div class="mk-sonuc-ad">' + t.ad + '</div>' +
           '<div class="mk-sonuc-kat">Envanterde oyun oyun da seçebilirsin</div>' +
           '<button class="mk-sonuc-btn" data-eylem="sec" data-id="' + t.id + '">Beş oyunda kullan</button>' +
           '<button class="mk-sonuc-btn ikincil" data-eylem="sonucKapat">Sonra</button></div>';
    } else {
      ic = '<div class="mk-sonuc-kart" data-nadirlik="efsanevi">' +
           '<div class="mk-sonuc-ust">Günlük Hediye</div>' +
           '<div class="mk-sonuc-jeton">' + window.CoinSVG(true) + '<span>+' + sonuc.jeton + '</span></div>' +
           '<div class="mk-sonuc-kat">Yarın yine bekleriz</div>' +
           '<button class="mk-sonuc-btn" data-eylem="sonucKapat">Tamam</button></div>';
    }
    el.sonuc.innerHTML = ic;
    onizlemeleriDoldur(el.sonuc);
    el.sonuc.classList.add('gorunur');
    isikYokla();
    if (sonuc.tur === 'tema') konfeti(sonuc.tema.nadirlik);
  }

  // KUTU ACILIS ANIMASYONU (~0,8 sn): kutu sallanir, isik patlar, odul karti belirir. Yalniz transform/opacity
  // (style.css .mk-acilis). Hafif modda (Efektleri azalt) atlanir. Odul M.sandikAc ile ONCEDEN kaydedilir:
  // ekrandan cikilir ya da kapatilirsa hicbir sey kaybolmaz.
  var ACILIS_MS = 1560, acilisId = null, acilisSonuc = null;
  function acilisGoster(s, sonuc) {
    if (document.documentElement.getAttribute('data-hafif') === '1') { sonucGoster(sonuc); return; }
    clearTimeout(acilisId);
    acilisSonuc = sonuc;
    el.sonuc.innerHTML = '<div class="mk-acilis" style="--sandik-renk:' + s.renk + ';"><i class="mk-acilis-huzme"></i><i class="mk-acilis-isik"></i>' +
      sandikSVG(s.renk, koyulastir(s.renk)) + '</div>';
    el.sonuc.classList.add('gorunur');
    isikYokla();                 // sinematik aciliste ates bocegi sahneyi birakir: tek isik huzmedir
    acilisId = setTimeout(acilisBitir, ACILIS_MS);
  }
  function acilisBitir() {
    var s = acilisSonuc;
    clearTimeout(acilisId); acilisId = null; acilisSonuc = null;
    // ekrandan cikildiysa sonuc / konfeti gosterilmez (odul zaten kaydedildi)
    if (s && (!window.AppEkran || window.AppEkran.aktif() === 'market')) sonucGoster(s);
  }
  // ekran degisince (geri tusu, geri dugmesi, baska yol) bekleyen acilis iptal: zamanlayici temizlenir, ortu kapanir
  window.addEventListener('appekran', function (e) {
    if (!(e && e.detail && e.detail.ekran === 'market')) isikBirak();
    if (kuruldu && !(e && e.detail && e.detail.ekran === 'market')) { if (acilisSonuc || sonucAcik()) sonucKapat(); sayaciDurdur(); }   // market disina kart / sayac tasinmaz
  });

  function sonucAcik() { return !!el.sonuc && el.sonuc.classList.contains('gorunur'); }
  if (window.AppGeri) window.AppGeri.push(function () { if (!kuruldu || !sonucAcik()) return false; sonucKapat(); return true; });   // geri tusu once karti kapatir

  function sonucKapat() {
    clearTimeout(acilisId); acilisId = null; acilisSonuc = null;
    el.sonuc.classList.remove('gorunur');
    el.sonuc.innerHTML = '';
    isikYokla();
  }

  // ---------------------------------------------------------------
  // KART
  // ---------------------------------------------------------------
  function kart(tema, satilikMi) {
    var n = M.nadirlikBilgi(tema.nadirlik);
    var sahip = M.sahipMi(tema.id);
    var kullanan = M.kullananlar(tema.id), secili = kullanan.length === M.OYUNLAR.length;

    var s = '<div class="mk-kart' + (sahip || satilikMi ? '' : ' kilitli') + (secili ? ' secili' : '') +
            '" data-nadirlik="' + tema.nadirlik + '">';
    s += '<div class="mk-onizleme" data-tema="' + tema.id + '"></div>';
    s += '<div class="mk-kart-alt"><div class="mk-kart-bilgi"><div class="mk-ad">' + tema.ad + '</div>' +
         '<div class="mk-nadirlik">' + (kullanan.length && !secili ? '<span class="mk-kac">' + kullanan.length + ' oyunda</span>' : tema.varsayilan ? 'Başlangıç' : n.ad) + '</div></div>';
    s += '<div class="mk-kart-eylem">';

    if (sahip && secili) {
      s += '<button class="mk-btn secili" disabled>Kullanılıyor</button>';
    } else if (sahip) {
      s += '<button class="mk-btn kullan" data-eylem="sec" data-id="' + tema.id + '">Kullan</button>';
    } else if (satilikMi) {
      var f = M.fiyat(tema.id), temel = M.temelFiyat(tema.id);
      var indirimli = M.indirimliMi(tema.id);
      var yeter = window.AppGold.get() >= f;
      s += '<button class="mk-btn fiyat' + (yeter ? '' : ' pasif') + '"' +
           (yeter ? ' data-eylem="al" data-id="' + tema.id + '"' : ' disabled') + '>' +
           window.CoinSVG(true) + (indirimli ? '<s>' + temel + '</s>' : '') + '<span>' + f + '</span></button>';
    } else {
      s += '<div class="mk-kilit">' + KILIT_SVG + '<span>Kutudan ya da seçkiden</span></div>';
    }
    s += '</div></div></div>';
    return s;
  }

  // Envanter karosu: tek oyunun sahnesi; karonun tamami dugme (tek dokunusla secilir)
  function karo(tema, o) {
    var sahip = M.sahipMi(tema.id), secili = M.seciliId(o) === tema.id, seckide = !sahip && M.vitrin().indexOf(tema.id) >= 0;
    return '<button type="button" class="mk-karo' + (sahip ? '' : ' kilitli') + (secili ? ' secili' : '') + '" data-nadirlik="' + tema.nadirlik +
      '" data-eylem="' + (sahip ? 'sec' : seckide ? 'seckiyeGit' : 'kilitli') + '" data-id="' + tema.id + '" data-oyun="' + o + '" aria-pressed="' + secili + '"' +
      (seckide ? ' aria-label="' + tema.ad + ', bugünün seçkisinde"' : '') + '>' +
      '<span class="mk-onizleme tek" data-tema="' + tema.id + '"></span>' +
      '<span class="mk-karo-alt"><span class="mk-ad">' + tema.ad + '</span>' + (secili ? TIK_SVG : sahip ? '' : seckide ? window.CoinSVG(true) : KILIT_SVG) + '</span>' +
      '<span class="mk-nadirlik">' + (tema.varsayilan ? 'Başlangıç' : M.nadirlikBilgi(tema.nadirlik).ad) + '</span></button>';
  }

  // ---------------------------------------------------------------
  // YERINDE GUNCELLEME (docs/PERFORMANS.md: liste yeniden kurulmaz)
  // Kart listesi kart() metniyle anahtarlanir: metni degismeyen kartin dugumu aynen kalir; degisen kart (secim, sahiplik,
  // fiyat) yeniden kurulur ama onizlemesi (kartin en pahali parcasi: 5 sahne + canvas) eski karttan tasinir. Sira degisince
  // (kullanilan tema en uste) yalniz yeri degisen dugum tasinir. Onizleme yalniz temaya baglidir (secime/fiyata degil).
  // ---------------------------------------------------------------
  var sablon = null, kartDamga = 0;
  // Onizleme tembel kurulur: listenin ilk ILK_ONIZLEME karti hemen (acilista gorunenler), gerisi kaydirma alanina 400 px
  // yaklasinca (IntersectionObserver). Yer tutucunun yuksekligi CSS'te sabit (100 px): kurulunca yerlesim kaymaz.
  // Envanter acilisi 10 kart x (5 sahne + canvas) yerine 4 kartla baslar; kalanlar kaydirdikca birer birer kurulur.
  var ILK_ONIZLEME = 4, ILK_KARO = 8, gozcu = null;
  function onizlemeBekle(yer, t, tek) {
    if (!gozcu) {
      if (!window.IntersectionObserver) { onizlemeKur(yer, t, tek); yer.removeAttribute('data-tema'); return; }
      gozcu = new IntersectionObserver(function (girdiler) {
        for (var i = 0; i < girdiler.length; i++) {
          var e = girdiler[i].target;
          if (!girdiler[i].isIntersecting || !e._tema) continue;
          gozcu.unobserve(e);
          onizlemeKur(e, e._tema, e._tek); e._tema = null; e.removeAttribute('data-tema');
        }
      }, { root: el.govde || null, rootMargin: '400px 0px' });
    }
    yer._tema = t; yer._tek = tek;
    gozcu.observe(yer);
  }
  // DOM'dan kalkan dugumun altinda kurulmamis (gozcunun izledigi) onizleme varsa izleme birakilir (kopuk dugum tutulmasin)
  function gozcudenCikar(d) {
    if (!gozcu || !d || !d.querySelectorAll) return;
    var b = d.querySelectorAll('.mk-onizleme[data-tema]'), i;
    for (i = 0; i < b.length; i++) if (b[i]._tema) { gozcu.unobserve(b[i]); b[i]._tema = null; }
  }
  function kartlariYerlestir(kap, liste) {           // liste: [{ tema, satilik, oyun }]  (oyun: tek sahneli karo) ya da { baslik }
    var eski = kap._kartlar || {}, yeni = {}, sira = [], i, t, h, k, d, yer, oz, o, ad, damga = ++kartDamga;
    if (!sablon) sablon = document.createElement('div');
    for (i = 0; i < liste.length; i++) {
      if (liste[i].baslik) {                          // bolum basligi: metni ayniysa dugumu kalir
        k = eski.baslik; h = liste[i].baslik;
        if (k && k.html === h) d = k.el; else { d = document.createElement('div'); d.className = 'mk-bolum-basligi'; d.innerHTML = h; }
        yeni.baslik = { el: d, html: h }; d._damga = damga; sira.push(d); continue;
      }
      t = liste[i].tema; o = liste[i].oyun || ''; ad = t.id + '|' + o;     // onizleme oyuna bagli: sekme degisince eski sahne tasinmaz
      h = o ? karo(t, o) : kart(t, liste[i].satilik); k = eski[ad];
      if (k && k.html === h) d = k.el;
      else {
        sablon.innerHTML = h; d = sablon.firstChild; sablon.removeChild(d);
        yer = d.querySelector('.mk-onizleme[data-tema]');
        oz = k ? k.el.querySelector('.mk-onizleme') : null;
        if (yer && oz) yer.parentNode.replaceChild(oz, yer);       // kurulmamis (bekleyen) onizleme de tasinir; gozcu onu izlemeye devam eder
        else if (yer && i < (o ? ILK_KARO : ILK_ONIZLEME)) { onizlemeKur(yer, t, o); yer.removeAttribute('data-tema'); }
        else if (yer) onizlemeBekle(yer, t, o);
      }
      yeni[ad] = { el: d, html: h };
      d._damga = damga;
      sira.push(d);
    }
    // listede artik olmayan her sey (eski kartlar, bos-liste yazisi) kalkar
    // (yeniden kurulan kartin eski dugumu de; tasinan onizleme artik yeni kartta oldugundan izlenmeye devam eder)
    for (i = kap.childNodes.length - 1; i >= 0; i--) if (kap.childNodes[i]._damga !== damga) { gozcudenCikar(kap.childNodes[i]); kap.removeChild(kap.childNodes[i]); }
    for (i = 0; i < sira.length; i++) if (kap.childNodes[i] !== sira[i]) kap.insertBefore(sira[i], kap.childNodes[i] || null);
    kap._kartlar = yeni;
  }
  function kartlariBosalt(kap, html) { gozcudenCikar(kap); kap._kartlar = {}; kap.innerHTML = html; }
  // metni degismeyen kutu yeniden kurulmaz (kutu acinca ve her ciz()'de butun magaza bastan yaziliyordu)
  function htmlYaz(e, h) { if (e._html === h) return; e._html = h; e.innerHTML = h; }

  // ---------------------------------------------------------------
  // MAGAZA
  // ---------------------------------------------------------------
  function noAdsCiz() {
    if (M.reklamsizMi()) {
      el.noads.className = 'mk-noads alindi';
      el.noads.innerHTML = '<div class="mk-noads-metin"><b>Reklamsız</b>' +
        '<span>Reklamlar kaldırıldı, iyi oyunlar.</span></div><div class="mk-noads-tik">✓</div>';
      return;
    }
    el.noads.className = 'mk-noads';
    el.noads.innerHTML =
      '<div class="mk-noads-rozet">REKLAMSIZ</div>' +
      '<div class="mk-noads-metin"><b>Reklamları kaldır</b>' +
      '<span>Kesintisiz oyun deneyimi</span></div>' +
      '<button class="mk-noads-btn" data-eylem="noads">$2.99</button>';
  }

  function hediyeCiz() {
    if (M.hediyeHazirMi()) {
      el.hediye.className = 'mk-hediye hazir';
      el.hediye.innerHTML =
        '<span class="mk-hediye-yazi">Günlük ücretsiz hediye</span>' +
        '<button class="mk-hediye-btn" data-eylem="hediye">Aç</button>';   // hediye her zaman reklamsiz
    } else {
      el.hediye.className = 'mk-hediye alindi';
      el.hediye.innerHTML =
        '<span class="mk-hediye-yazi">Günlük hediye alındı</span>' +
        '<span class="mk-hediye-sayac" id="mkHediyeSayac">--:--:--</span>';
    }
  }

  // Hediyenin altindaki reklam satirlari. Destek yoksa (tarayici) kap tamamen gizli;
  // reklam hazir degilse dugme pasif ve "Reklam hazır değil" yazar.
  var reklamImza = '';
  function reklamDurumImzasi() {
    return [M.reklamDurumu(), M.altinReklamIzlenen(), M.indirimHakkiVar(), M.indirimReklamUygunMu()].join('|');
  }
  function reklamDugme(st, eylem) {
    if (st !== 'hazir') return '<button class="rk-satir-btn pasif" disabled>Reklam hazır değil</button>';
    return '<button class="rk-satir-btn" data-eylem="' + eylem + '">' + KAMERA_SVG + 'İZLE</button>';
  }
  function reklamCiz() {
    if (!el.reklam) return;
    reklamImza = reklamDurumImzasi();
    var st = M.reklamDurumu();
    if (st === 'gizli') { el.reklam.hidden = true; el.reklam.innerHTML = ''; return; }
    var izl = M.altinReklamIzlenen(), top = M.REKLAM_ALTIN_GUNLUK, kalan = M.altinReklamKalan(), h = '';
    h += '<div class="rk-satir' + (kalan ? '' : ' bitti') + '">' +
         '<span class="rk-satir-yazi">Reklam izle +' + M.REKLAM_ALTIN + ' altın (' + izl + '/' + top + ')</span>' +
         (kalan ? reklamDugme(st, 'reklamAltin') : '<span class="rk-satir-not">Yarın yine</span>') + '</div>';
    if (M.indirimHakkiVar()) {
      h += '<div class="rk-satir hak"><span class="rk-satir-yazi">%' + M.INDIRIM_YUZDE + ' indirim hakkın hazır</span>' +
           '<span class="rk-satir-not">İlk tema ya da kutu alışında</span></div>';
    } else {
      var uygun = M.indirimReklamUygunMu();
      h += '<div class="rk-satir' + (uygun ? '' : ' bitti') + '">' +
           '<span class="rk-satir-yazi">Reklam izle, sonraki alışverişte %' + M.INDIRIM_YUZDE + ' indirim</span>' +
           (uygun ? reklamDugme(st, 'reklamIndirim') : '<span class="rk-satir-not">Yarın yine</span>') + '</div>';
    }
    el.reklam.innerHTML = h;
    el.reklam.hidden = false;
  }

  function sandiklarCiz() {
    var liste = M.sandiklar(), i, s = '', k, yeter, durum, f, altin, kilit;
    for (i = 0; i < liste.length; i++) {
      k = liste[i];
      durum = M.sandikDurum(k.id);
      f = M.sandikFiyat(k.id);
      altin = window.AppGold.get();
      yeter = durum === 'aktif' && altin >= f;
      kilit = durum === 'aktif' && !yeter;
      s += '<div class="mk-sandik' + (kilit ? ' kilitli' : '') + '" data-sandik="' + k.id + '" style="--sandik-renk:' + k.renk + ';">' +
           '<div class="mk-sandik-gorsel">' + sandikSVG(k.renk, koyulastir(k.renk)) +
           (kilit ? '<span class="mk-sandik-kilit">' + KILIT_SVG + '</span>' : '') + '</div>' +
           (kilit ? '<div class="mk-sandik-eksik"><div class="mk-sandik-cubuk"><i style="transform:scaleX(' +
               Math.max(0, Math.min(1, altin / f)).toFixed(3) + ');"></i></div>' +
               '<span>' + (f - altin) + ' altın eksik</span></div>' : '') +
           '<button class="mk-sandik-btn' + (yeter ? '' : ' pasif') + '"' +
           (yeter ? ' data-eylem="sandik" data-id="' + k.id + '"' : ' disabled') + '>' +
           '<b>' + k.ad + '</b>' +
           (durum === 'aktif' ? '<span>' + window.CoinSVG(true) +
               (f !== k.fiyat ? '<s>' + k.fiyat + '</s>' : '') + f + '</span>'
             : '<span>' + (durum === 'tamam' ? 'Koleksiyon tamam' : 'Bu kutudan çıkacak tema kalmadı') + '</span>') +
           '</button></div>';
    }
    htmlYaz(el.sandiklar, s);
  }

  function vitrinCiz() {
    // sahip olunan tema seckide gosterilmez (satin alinca / kutudan cikinca duser)
    var v = M.vitrin().filter(function (id) { return !M.sahipMi(id); }), i, liste = [];
    if (!v.length) {
      kartlariBosalt(el.vitrin, '<div class="mk-vitrin-bos">' + (M.kalanVarMi()
        ? 'Bu seçkideki her şey sende. Yeni seçki sayaç bitince gelir; kutuları da deneyebilirsin.'
        : 'Bütün temalar sende. Koleksiyon tamam!') + '</div>');
      return;
    }
    for (i = 0; i < v.length; i++) liste.push({ tema: M.bul(v[i]), satilik: true });
    kartlariYerlestir(el.vitrin, liste);
  }

  // ---------------------------------------------------------------
  // ENVANTER — once sahip olunanlar, sonra (ayri baslikla) henuz olmayanlar; ikisi de nadirlige gore
  // ---------------------------------------------------------------
  function envanterCiz() {
    var hepsi = M.temalar().slice().sort(function (a, b) { return (!!b.varsayilan - !!a.varsayilan) || M.nadirlikBilgi(a.nadirlik).sira - M.nadirlikBilgi(b.nadirlik).sira; }), t = M.toplama(), one = oyun ? '' : M.seciliId();
    var sahipler = hepsi.filter(function (x) { return M.sahipMi(x.id); });
    // Hepsi: bes oyunda kullanilan tema en ustte. Oyun sekmesinde sira sabittir (secince karolar yer degistirmez)
    if (!oyun && M.kullananlar(one).length === M.OYUNLAR.length) sahipler.sort(function (a, b) { return (b.id === one) - (a.id === one); });
    var yok = hepsi.filter(function (x) { return !M.sahipMi(x.id); });
    function oge(x) { return { tema: x, satilik: false, oyun: oyun }; }
    secimCiz();
    htmlYaz(el.koleksiyon, '<span>Sahip olduğun</span><em>' + t.sahip + ' / ' + t.toplam + ' tema</em>');
    el.izgara.classList.toggle('karolar', !!oyun);
    kartlariYerlestir(el.izgara, sahipler.map(oge).concat(yok.length ? [{ baslik: '<span>Henüz sende yok</span><em>' + yok.length + ' tema</em>' }] : [], yok.map(oge)));
  }
  // "Lav 2 · Varsayılan 2 · Çini 1" (cok kullanilandan aza)
  function kullanimOzeti() {
    return M.temalar().map(function (x) { return { ad: x.ad, n: M.kullananlar(x.id).length }; }).filter(function (x) { return x.n; })
      .sort(function (a, b) { return b.n - a.n; }).map(function (x) { return x.ad + ' ' + x.n; }).join(' · ');
  }
  // Secili tema satiri: "Kaçış? / Lav" + Hepsine uygula (bes oyun zaten aynıysa dugme yok)
  function secimCiz() {
    if (!el.secim) return;
    var id = M.seciliId(oyun), t = M.bul(id), n = M.kullananlar(id).length, ayni = n === M.OYUNLAR.length;
    if (!oyun) { htmlYaz(el.secim, '<div class="mk-secim-yazi"><span>Beş oyun</span><b>' + (ayni ? t.ad : kullanimOzeti()) + '</b></div>'); return; }
    htmlYaz(el.secim, '<div class="mk-secim-yazi"><span>' + OYUN_BILGI[oyun].ad + '</span><b>' + t.ad + '</b></div>' +
      (ayni ? '<em>Beş oyunda da bu</em>' : '<button type="button" class="mk-btn" data-eylem="sec" data-id="' + id + '">Hepsine uygula</button>'));
  }

  // ---------------------------------------------------------------
  // CIZ
  // ---------------------------------------------------------------
  function ciz() {
    if (mod === 'magaza') {
      noAdsCiz();
      hediyeCiz();
      reklamCiz();
      sandiklarCiz();
      vitrinCiz();
    } else {
      envanterCiz();
    }
    if (window.AppGold) window.AppGold.render();
  }

  // ---------------------------------------------------------------
  // GERI SAYIMLAR — yalnizca market ekrani acikken calisir
  // ---------------------------------------------------------------
  function sureYaz(ms) {
    var t = Math.max(0, Math.floor(ms / 1000));
    var sa = Math.floor(t / 3600), dk = Math.floor((t % 3600) / 60), sn = t % 60;
    return (sa < 10 ? '0' : '') + sa + ':' + (dk < 10 ? '0' : '') + dk + ':' + (sn < 10 ? '0' : '') + sn;
  }

  var sonDilimMs = Infinity;
  function sayacYaz() {
    if (mod !== 'magaza') return;
    var ms = M.vitrinKalanMs();
    // sayac sifirlanip basa sardiysa yeni secki gelmistir
    if (ms > sonDilimMs + 1500) vitrinCiz();
    sonDilimMs = ms;
    if (el.sayac) el.sayac.textContent = sureYaz(ms);

    var hs = q('mkHediyeSayac');
    if (hs) {
      if (M.hediyeHazirMi()) hediyeCiz();
      else hs.textContent = sureYaz(M.hediyeKalanMs());
    }
    // gun donumu (sayaclar sifirlanir) ya da reklam sonradan yuklendi / dustu
    if (reklamDurumImzasi() !== reklamImza) reklamCiz();
  }

  // ---------------------------------------------------------------
  // ATES BOCEGI (js/atesBocegiIsik.js: tek ortak modul). Ekranda en fazla BIR tane. Konacagi yer, gorunen icerige gore:
  //   bos vitrin mesaji gorunuyorsa mesajin ustu > sandik gorunuyorsa sandigin kapagi > degilse basligin sag ust boslugu.
  // Kaydirinca yeni yere yumusakca gider. Yalniz gorunum: odul / sandik mantigina dokunmaz.
  // ---------------------------------------------------------------
  function isikHost() { return q('screen-market'); }
  function isikYokla() { if (window.AtesBocegiIsik) window.AtesBocegiIsik.yokla(); }
  function isikBirak() { if (window.AtesBocegiIsik) window.AtesBocegiIsik.birak(isikHost()); }
  function isikYuva(host) {
    var A = window.AtesBocegiIsik, b = host.querySelector('.mk-baslik');
    return b ? A.olc(host, b, 0.9, 0.45) : { x: host.clientWidth - 40, y: 80 };
  }
  function isikDinlenme(host) {
    var A = window.AtesBocegiIsik, g = el.govde.getBoundingClientRect();
    function gorunurMu(r) { return r.height > 0 && r.top >= g.top && r.bottom <= g.bottom; }
    var bos = mod === 'magaza' && el.vitrin ? el.vitrin.querySelector('.mk-vitrin-bos') : null;
    if (bos && gorunurMu(bos.getBoundingClientRect())) { var p = A.olc(host, bos, 0.5, 0); return { x: p.x, y: p.y - 14 }; }
    var sv = mod === 'magaza' && el.sandiklar ? el.sandiklar.querySelector('.mk-sandik-svg') : null;
    if (sv && gorunurMu(sv.getBoundingClientRect())) { var c = A.olc(host, sv, 0.8, 0.04); return { x: c.x, y: c.y - 4 }; }
    return isikYuva(host);
  }
  function isikAc() {
    var A = window.AtesBocegiIsik, host = isikHost();
    if (!A || !host || (window.AppEkran && window.AppEkran.aktif() !== 'market')) return;
    var yuva = isikYuva(host), hedef = isikDinlenme(host);
    var yakin = Math.abs(hedef.x - yuva.x) + Math.abs(hedef.y - yuva.y) < 24;
    A.ac(host, {
      giris: true, dolasMs: 4200,
      basla: yakin ? { x: host.clientWidth + 20, y: yuva.y - 24 } : yuva,   // yuvadan (sag ust bosluk) kivrilarak konacagi yere
      gorunur: function () { return (!window.AppEkran || window.AppEkran.aktif() === 'market') && !el.sonuc.classList.contains('gorunur'); },
      dinlenme: function () { return isikDinlenme(host); },
      alan: function () { var r = isikDinlenme(host); return { x: r.x - 30, y: r.y - 20, w: 60, h: 34 }; }
    });
  }
  var isikKaydirmaId = 0;
  function isikKaydir() {
    if (isikKaydirmaId) return;
    isikKaydirmaId = requestAnimationFrame(function () { isikKaydirmaId = 0; if (window.AtesBocegiIsik) window.AtesBocegiIsik.hedefYenile(); });
  }

  // ---------------------------------------------------------------
  // AC / KAPAT
  // ---------------------------------------------------------------
  function ac() {
    kur();
    if (!kuruldu) return;
    if (typeof slideForward === 'function' && slideForward('home', 'market') === false) return;
    if (window.AppEkran && window.AppEkran.sonra) window.AppEkran.sonra('market', vitrin); else vitrin();   // vitrin gecis basladiktan sonra kurulur
  }
  function vitrin() {
    sonDilimMs = Infinity;
    modDegistir('magaza');
    sayacYaz();
    clearInterval(sayacId);
    sayacId = setInterval(sayacYaz, 1000);
    setTimeout(isikAc, 140);   // gecis oturunca: ates bocegi yuvadan kivrilarak gelir
    if (window.Kalite) window.Kalite.olc();   // sessiz otomatik koruma: market acikken kare suresi olcumu (js/kalite.js)
  }

  function sayaciDurdur() { clearInterval(sayacId); sayacId = null; }

  function kapat() {
    sayaciDurdur();
    sonucKapat();
    isikBirak();
    if (typeof slideBack === 'function') slideBack('market', 'home');
  }

  kur();

  return { ac: ac, kapat: kapat, ciz: ciz };
})();
