// gunluk.js — GÜNÜN GÖREVİ: durum (ortak seri, günlük ödül) + ana ekran girişi + görev ekranı.
// Her takvim gününde Kaçış? ve Sırala Dur için birer bölüm (js/gunlukBolum.js: gün -> bölüm, sunucu yok).
//
// KAYIT: yalnız YENİ anahtar 'ait_gunluk'. ait_progress'e (bölüm ilerlemesi, yıldız, kalp rekoru) hiç dokunulmaz; altın AppGold ile eklenir.
//   { surum: 1, sonGun, seri, enIyi, odulGun, gecmis: { "<gün no>": bit } }     bit: 1 Kaçış, 2 Sırala Dur
//   sonGun : görev bitirilen en son gün;  odulGun : ödülün verildiği en son gün (yoksa -1)
//
// KURALLAR (saf çekirdek: Gunluk.cekirdek, tools/gunlukTest.js)
//   - Gün, cihazın yerel takvim günüdür. İki görevden İLKİ bitince gün sayılır: seri 1 artar ve günün altını (ODUL) bir kez verilir.
//     İkincisi günü "tam" yapar; ek altın yoktur. Bir gün atlanırsa seri 1'den başlar.
//   - Gece yarısı: bölüm hangi gün başladıysa o güne sayılır (23:59'da başlayıp 00:01'de biten görev kaybolmaz).
//   - Saat geri alınırsa: ödül verilmiş güne eşit ya da daha eski gün yeniden ödenmez, seri artmaz. Saat 1 günden çok geri alındıysa
//     (yanlış kurulmuş saat düzeltildi) ileri tarihli kayıt bugüne çekilir: seri korunur, bugün ödül yok, yarından itibaren normal.
(function (global) {
  'use strict';

  var ANAHTAR = 'ait_gunluk', ODUL = 40, SAKLA_GUN = 35;
  var BIT = { kacis: 1, sirala: 2 }, TAM = 3;

  // ---- saf çekirdek ----
  function gunNo(t) { return Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400000); }
  function gunTarihi(no) { var t = new Date(no * 86400000); return { yil: t.getUTCFullYear(), ay: t.getUTCMonth(), gun: t.getUTCDate(), hafta: t.getUTCDay() }; }
  function tamsayi(v, yedek) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v ? v : yedek; }
  function bosDurum() { return { surum: 1, sonGun: -1, seri: 0, enIyi: 0, odulGun: -1, gecmis: {} }; }
  // Bozuk / eksik kayıt onarılır; geçerli alanlar korunur.
  function onar(k) {
    var d = bosDurum();
    if (!k || typeof k !== 'object' || Array.isArray(k)) return d;
    d.sonGun = tamsayi(k.sonGun, -1); d.odulGun = tamsayi(k.odulGun, -1);
    d.seri = Math.max(0, tamsayi(k.seri, 0)); d.enIyi = Math.max(d.seri, tamsayi(k.enIyi, 0));
    if (k.gecmis && typeof k.gecmis === 'object') Object.keys(k.gecmis).forEach(function (g) {
      var b = tamsayi(k.gecmis[g], 0) & TAM; if (b && /^\d+$/.test(g)) d.gecmis[g] = b;
    });
    return d;
  }
  // Saat düzeltmesi: kayıt bugünden 1 günden çok ileride kalmışsa bugüne çekilir. Dönen: değişti mi
  function saatUyarla(d, bugun) {
    if (d.sonGun <= bugun + 1 && d.odulGun <= bugun + 1) return false;
    d.sonGun = Math.min(d.sonGun, bugun); d.odulGun = Math.min(d.odulGun, bugun);
    Object.keys(d.gecmis).forEach(function (g) { if (Number(g) > bugun) delete d.gecmis[g]; });
    return true;
  }
  function seriOku(d, bugun) { return d.sonGun >= bugun - 1 ? d.seri : 0; }
  // Görev bitti. gun: bölümün başladığı gün, bugun: şimdiki gün. Dönen: { yeni, odul, seri, tam } (yeni: bu görev o gün ilk kez bitti)
  function bitir(d, oyun, gun, bugun) {
    var b = BIT[oyun], once = d.gecmis[gun] || 0, s = { yeni: false, odul: 0, seri: seriOku(d, bugun), tam: once === TAM };
    if (!b || gun > bugun + 1 || (once & b)) return s;      // tekrar oynama, ya da saat bölüm sırasında geri alındı: sayılmaz
    d.gecmis[gun] = once | b;
    s.yeni = true; s.tam = d.gecmis[gun] === TAM;
    if (gun > d.sonGun) {
      d.seri = d.sonGun >= 0 && gun === d.sonGun + 1 ? d.seri + 1 : 1;
      d.sonGun = gun;
      if (d.seri > d.enIyi) d.enIyi = d.seri;
    }
    if (gun > d.odulGun) { d.odulGun = gun; s.odul = ODUL; }
    Object.keys(d.gecmis).forEach(function (g) { if (Number(g) < bugun - SAKLA_GUN) delete d.gecmis[g]; });
    s.seri = seriOku(d, bugun);
    return s;
  }
  function kalanMs(t) { return new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).getTime() - t.getTime(); }
  var cekirdek = { ODUL: ODUL, BIT: BIT, TAM: TAM, gunNo: gunNo, gunTarihi: gunTarihi, bosDurum: bosDurum, onar: onar,
    saatUyarla: saatUyarla, seriOku: seriOku, bitir: bitir, kalanMs: kalanMs };
  if (typeof module !== 'undefined' && module.exports) { module.exports = cekirdek; return; }
  if (typeof document === 'undefined') { global.Gunluk = { cekirdek: cekirdek }; return; }

  // ---- kayıt ----
  var durum = null;
  function oku() {
    if (!durum) durum = onar(global.AppStore ? global.AppStore.get(ANAHTAR, null) : null);
    if (saatUyarla(durum, bugun())) yaz();
    return durum;
  }
  function yaz() { if (global.AppStore) global.AppStore.set(ANAHTAR, durum); }
  function bugun() { return gunNo(new Date()); }

  // ---- görünüm ----
  var AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var GUN = ['Pz', 'Pt', 'Sa', 'Ça', 'Pe', 'Cu', 'Ct'];
  var OYUN = { kacis: { ad: 'Kaçış?', is: 'Yeşil yılanı kurtar' }, sirala: { ad: 'Sırala Dur', is: 'Her rengi tek şişede topla' } };
  var TIK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  function $(id) { return document.getElementById(id); }
  function metin(id, m) { var e = $(id); if (e && e.textContent !== m) e.textContent = m; }
  function sureYazi(ms) {
    var dk = Math.max(1, Math.ceil(ms / 60000)), sa = Math.floor(dk / 60); dk %= 60;
    return sa ? sa + ' sa' + (dk ? ' ' + dk + ' dk' : '') : dk + ' dk';
  }

  function girisCiz() {                                   // ana ekrandaki kart
    var k = $('gunlukKart'); if (!k) return;
    var d = oku(), g = bugun(), b = d.gecmis[g] || 0, seri = seriOku(d, g), n = (b & 1) + (b >> 1);
    k.dataset.durum = b === TAM ? 'tam' : b ? 'yarim' : 'yeni';
    metin('gunlukKartAlt', b === TAM ? 'İkisi de tamam. Yarın yenisi var' : b ? 'Bir görev kaldı' : seri ? 'Serini sürdür: +' + ODUL + ' altın' : 'İki bölüm, +' + ODUL + ' altın');
    metin('gunlukKartSeri', String(seri));
    var kutu = $('gunlukKartSeriKutu'); if (kutu) kutu.classList.toggle('sonuk', !b);
    k.setAttribute('aria-label', 'Günün görevi, ' + n + ' / 2 tamam, seri ' + seri + ' gün');
  }
  function ekranCiz() {
    var d = oku(), g = bugun(), t = gunTarihi(g), b = d.gecmis[g] || 0, seri = seriOku(d, g);
    metin('gunlukTarih', t.gun + ' ' + AY[t.ay]);
    metin('gunlukSeri', String(seri));
    metin('gunlukSeriAlt', seri ? (b ? 'Bugün sayıldı' : 'Bugün bir görev bitir, seri sürsün') : 'Bir görev bitir, seri başlasın');
    metin('gunlukEnIyi', d.enIyi ? 'En iyi ' + d.enIyi : '');
    var h = $('gunlukHafta');
    if (h) {
      var m = '';
      for (var i = 6; i >= 0; i--) {
        var gg = g - i, bb = d.gecmis[gg] || 0;
        m += '<span class="gn-gun' + (bb === TAM ? ' tam' : bb ? ' yarim' : '') + (i === 0 ? ' bugun' : '') + '"><i></i><b>' + GUN[gunTarihi(gg).hafta] + '</b></span>';
      }
      if (h.innerHTML !== m) h.innerHTML = m;
    }
    ['kacis', 'sirala'].forEach(function (o) {
      var k = $('gunluk-' + o); if (!k) return;
      var bitti = !!(b & BIT[o]);
      k.classList.toggle('bitti', bitti);
      k.querySelector('.gn-gorev-durum').innerHTML = bitti ? TIK : '';
      k.querySelector('.gn-gorev-alt').textContent = bitti ? 'Tamamlandı, yeniden oynayabilirsin' : OYUN[o].is;
      k.setAttribute('aria-label', OYUN[o].ad + ' günlük görevi' + (bitti ? ', tamamlandı' : ''));
    });
    metin('gunlukOdul', d.odulGun >= g ? 'Bugünün altını alındı' : 'İlk görevde +' + ODUL + ' altın');
    metin('gunlukKalan', 'Yeni görevler ' + sureYazi(kalanMs(new Date())) + ' sonra');
  }
  function yenile() { girisCiz(); if (ekrandaMi('gunluk')) ekranCiz(); gunKur(); }
  function ekrandaMi(ad) { return !!global.AppEkran && global.AppEkran.aktif() === ad; }

  // Gece yarısı ve geri sayım: yalnız ana ekran / görev ekranı görünürken, dakikada bir kez (gece yarısına az kaldıysa tam o anda).
  var gunZ = 0;
  function gunKur() {
    clearTimeout(gunZ); gunZ = 0;
    if (document.hidden || !(ekrandaMi('home') || ekrandaMi('gunluk'))) return;
    gunZ = setTimeout(yenile, Math.min(60000, kalanMs(new Date()) + 50));
  }

  // ---- akış ----
  // Bölüm hangi gün için açıldıysa oyun o günü taşır (veri.gun); bitince bitti(oyun, gun) çağırır.
  function oyna(oyun) {
    var gun = bugun();
    global.AppOyunAc(oyun === 'kacis' ? 'kacis' : 'susirala', function () {
      if (!ekrandaMi('gunluk')) return;                   // yükleme sürerken geri çıkıldı
      if (oyun === 'kacis') global.Kacis.gunlukBaslat(gun); else global.SuSiralaOyun.gunlukBaslat(gun);
    });
  }
  function bitti(oyun, gun) {
    var d = oku(), s = bitir(d, oyun, gun, bugun());
    if (s.yeni) {
      yaz();
      if (s.odul && global.AppGold) global.AppGold.add(s.odul);
      yenile();
    }
    return s;
  }
  // Sonuç ekranındaki kısa satır
  function sonucMetni(s) {
    if (!s.yeni) return 'Bu görev zaten tamamdı';
    return s.tam ? 'Bugünün iki görevi de tamam. Seri ' + s.seri : 'Günün görevi tamam. Seri ' + s.seri;
  }

  global.Gunluk = { cekirdek: cekirdek, ANAHTAR: ANAHTAR, bugun: bugun, oyna: oyna, bitti: bitti, sonucMetni: sonucMetni, yenile: yenile, ekranCiz: ekranCiz,
    durum: function () { return JSON.parse(JSON.stringify(oku())); } };

  var kart = $('gunlukKart');
  if (kart) kart.addEventListener('click', function () { ekranCiz(); global.slideForward('home', 'gunluk'); });
  ['kacis', 'sirala'].forEach(function (o) { var k = $('gunluk-' + o); if (k) k.addEventListener('click', function () { oyna(o); }); });
  var geri = $('gunlukBackBtn');
  if (geri) geri.addEventListener('click', function () { global.slideBack('gunluk', 'home'); });
  global.addEventListener('appekran', function () { setTimeout(yenile, 0); });
  document.addEventListener('visibilitychange', yenile);
  if (global.AppReset) global.AppReset.push(function () {
    durum = bosDurum(); if (global.AppStore) global.AppStore.del(ANAHTAR); yenile();
  });
  yenile();
})(typeof window !== 'undefined' ? window : this);
