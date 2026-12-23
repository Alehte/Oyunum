// gunluk.js — GÜNÜN GÖREVİ: durum (tek görev, seri, ödül, kilit) + ana ekran simgesi + görev ekranı.
// Her takvim gününde TEK görev: o günün Kaçış? VE Sırala Dur bölümü birlikte (js/gunlukBolum.js: gün -> bölüm, sunucu yok).
//
// KAYIT: 'ait_gunluk'. ait_progress'e hiç yazılmaz (kilit eşiği için yalnız okunur); altın AppGold ile eklenir.
//   { surum: 2, sonGun, seri, enIyi, odulGun, gecmis: { "<gün no>": bit } }     bit: 1 Kaçış, 2 Sırala Dur
//   sonGun : görevin TAMAMLANDIĞI en son gün;  odulGun : ödülün verildiği en son gün (yoksa -1)
//   Sürüm 1'de iki bölümden ilki günü sayıyordu (yariGoc): kazanılmış seri aynen kalır.
//
// KURALLAR (saf çekirdek: Gunluk.cekirdek, tools/gunlukTest.js)
//   - Gün, cihazın yerel takvim günüdür. İki bölüm de bitince görev tamamlanır: seri 1 artar, günün altını (ODUL) bir kez verilir.
//     Biten tek bölüm gün içinde saklanır; ödül ve seri getirmez. Bir gün tamamlanmazsa seri 1'den başlar.
//   - Seri 7'nin katına ulaştığı gün ödüle SERI_ODUL eklenir.
//   - Kilit: günlük bölümlerdeki her mekanik normal oyunda görülmüş olmalı (ESIK). İki eşik de geçilene kadar görev kapalı.
//   - Gece yarısı: bölüm hangi gün başladıysa o güne sayılır (23:59'da başlayıp 00:01'de biten bölüm kaybolmaz).
//   - Saat geri alınırsa: ödül verilmiş güne eşit ya da daha eski gün yeniden ödenmez, seri artmaz. Saat 1 günden çok geri alındıysa
//     (yanlış kurulmuş saat düzeltildi) ileri tarihli kayıt bugüne çekilir: seri korunur, bugün ödül yok, yarından itibaren normal.
(function (global) {
  'use strict';

  // Ödül hesabı: bir bölüm en çok 30 altın; 200 = yaklaşık 7 tam bölüm. Kusursuz hafta 7 x 200 + 400 = 1800 = bir Nadir tema.
  var ANAHTAR = 'ait_gunluk', ODUL = 200, SERI_GUN = 7, SERI_ODUL = 400, SAKLA_GUN = 35;
  var BIT = { kacis: 1, sirala: 2 }, TAM = 3;
  // Kaçış: günlükteki en uzun yılan (7 hücre) ilk kez 19'da, 10'luk zincir 17'de, yoğun tuzak 16'da -> 20.
  // Sırala Dur: perde 5'te, 3'lük şişe 12'de, 5'lik şişe 22'de tanıtılır -> 22.
  var ESIK = { kacis: 20, sirala: 22 };

  // ---- saf çekirdek ----
  function gunNo(t) { return Math.round(Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / 86400000); }
  function gunTarihi(no) { var t = new Date(no * 86400000); return { yil: t.getUTCFullYear(), ay: t.getUTCMonth(), gun: t.getUTCDate(), hafta: t.getUTCDay() }; }
  function tamsayi(v, yedek) { return typeof v === 'number' && isFinite(v) && Math.floor(v) === v ? v : yedek; }
  function bosDurum() { return { surum: 2, sonGun: -1, seri: 0, enIyi: 0, odulGun: -1, gecmis: {} }; }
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
  // Sürüm 1 -> 2: bugün yarımken ödül alınmışsa (eski kural) görev tamamlanınca yeni ödül yine verilir; seri değişmez.
  function yariGoc(d, bugun) { if (d.odulGun === bugun && (d.gecmis[bugun] || 0) !== TAM) d.odulGun = bugun - 1; }
  // Bölüm bitti. gun: bölümün başladığı gün, bugun: şimdiki gün.
  // Dönen: { yeni, odul (seri bonusu dahil), bonus, seri, tam }  (yeni: bu bölüm o gün ilk kez bitti; tam: o günün görevi tamam)
  function bitir(d, oyun, gun, bugun) {
    var b = BIT[oyun], once = d.gecmis[gun] || 0, s = { yeni: false, odul: 0, bonus: 0, seri: seriOku(d, bugun), tam: once === TAM };
    if (!b || gun > bugun + 1 || (once & b)) return s;      // tekrar oynama, ya da saat bölüm sırasında geri alındı: sayılmaz
    d.gecmis[gun] = once | b;
    s.yeni = true; s.tam = d.gecmis[gun] === TAM;
    if (s.tam) {
      if (gun > d.sonGun) {
        d.seri = d.sonGun >= 0 && gun === d.sonGun + 1 ? d.seri + 1 : 1;
        d.sonGun = gun;
        if (d.seri > d.enIyi) d.enIyi = d.seri;
      }
      if (gun > d.odulGun) {
        d.odulGun = gun;
        s.bonus = d.seri % SERI_GUN === 0 ? SERI_ODUL : 0;
        s.odul = ODUL + s.bonus;
      }
    }
    Object.keys(d.gecmis).forEach(function (g) { if (Number(g) < bugun - SAKLA_GUN) delete d.gecmis[g]; });
    s.seri = seriOku(d, bugun);
    return s;
  }
  // Kilit: p = ilerleme kaydı (yalnız okunur). Dönen: { kacis, sirala, acik }
  function kilit(p) {
    p = p || {};
    function gecti(acik, kayit, n) { return (typeof acik === 'number' && acik > n) || !!(kayit && kayit[n] > 0); }
    var k = gecti(p.unlocked, p.kacisHearts, ESIK.kacis), s = gecti(p.ssAcik, p.ssYildiz, ESIK.sirala);
    return { kacis: k, sirala: s, acik: k && s };
  }
  // 7 günlük yol: dolu nokta sayısı ve bugünün yeri (0..6)
  function yol(seri, tamBugun) { var n = tamBugun ? (seri - 1) % SERI_GUN + 1 : seri % SERI_GUN; return { dolu: n, bugun: tamBugun ? n - 1 : n }; }
  function kalanMs(t) { return new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1).getTime() - t.getTime(); }
  var cekirdek = { ODUL: ODUL, SERI_GUN: SERI_GUN, SERI_ODUL: SERI_ODUL, ESIK: ESIK, BIT: BIT, TAM: TAM, kilit: kilit, yol: yol, yariGoc: yariGoc, gunNo: gunNo, gunTarihi: gunTarihi, bosDurum: bosDurum, onar: onar,
    saatUyarla: saatUyarla, seriOku: seriOku, bitir: bitir, kalanMs: kalanMs };
  if (typeof module !== 'undefined' && module.exports) { module.exports = cekirdek; return; }
  if (typeof document === 'undefined') { global.Gunluk = { cekirdek: cekirdek }; return; }

  // ---- kayıt ----
  var durum = null;
  function oku() {
    if (!durum) {
      var ham = global.AppStore ? global.AppStore.get(ANAHTAR, null) : null;
      durum = onar(ham);
      if (ham && ham.surum === 1) { yariGoc(durum, bugun()); yaz(); }
    }
    if (saatUyarla(durum, bugun())) yaz();
    return durum;
  }
  function yaz() { if (global.AppStore) global.AppStore.set(ANAHTAR, durum); }
  function bugun() { return gunNo(new Date()); }
  function kilitDurum() { return kilit(global.AppProgress); }

  // ---- görünüm ----
  var AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  var OYUN = { kacis: { ad: 'Kaçış?', is: 'Yeşil yılanı kurtar' }, sirala: { ad: 'Sırala Dur', is: 'Her rengi tek şişede topla' } };
  var TIK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5"/></svg>';
  function $(id) { return document.getElementById(id); }
  function metin(id, m) { var e = $(id); if (e && e.textContent !== m) e.textContent = m; }
  function sureYazi(ms) {
    var dk = Math.max(1, Math.ceil(ms / 60000)), sa = Math.floor(dk / 60); dk %= 60;
    return sa ? sa + ' sa' + (dk ? ' ' + dk + ' dk' : '') : dk + ' dk';
  }

  function girisCiz() {                                   // ana ekrandaki simge
    var k = $('gunlukDugme'); if (!k) return;
    var d = oku(), g = bugun(), b = d.gecmis[g] || 0, acik = kilitDurum().acik, n = (b & 1) + (b >> 1), seri = seriOku(d, g);
    k.dataset.durum = !acik ? 'kilitli' : b === TAM ? 'tam' : b ? 'yarim' : 'yeni';
    k.setAttribute('aria-label', !acik ? 'Günün görevi, kilitli' : 'Günün görevi, ' + (b === TAM ? 'tamamlandı' : n + ' / 2 bölüm bitti') + ', seri ' + seri + ' gün');
    if (acik) kilitKapat();
  }
  // Kilitliyken simgeye dokununca açılan küçük kutu: iki koşul, geçilen işaretli.
  function kilitCiz() {
    var e = $('gunlukKilit'), k = kilitDurum(); if (!e) return;
    e.innerHTML = '<b>Günün görevi kilitli</b>' + [['kacis', 'Kaçış\u2019ta ' + ESIK.kacis + '. bölümü geç'], ['sirala', 'Sırala Dur\u2019da ' + ESIK.sirala + '. bölümü geç']].map(function (x) {
      return '<span class="gn-kosul' + (k[x[0]] ? ' tamam' : '') + '"><i aria-hidden="true">' + (k[x[0]] ? TIK : '') + '</i>' + x[1] + (k[x[0]] ? '<span class="gizli-yazi">, tamam</span>' : '') + '</span>';
    }).join('');
  }
  function kilitAcikMi() { var e = $('gunlukKilit'); return !!e && !e.hidden; }
  function kilitKapat() { if (!kilitAcikMi()) return; $('gunlukKilit').hidden = true; $('gunlukDugme').setAttribute('aria-expanded', 'false'); }
  function kilitGoster() { kilitCiz(); $('gunlukKilit').hidden = false; $('gunlukDugme').setAttribute('aria-expanded', 'true'); if (global.AppFX) global.AppFX.vibrate(12); }
  function ekranCiz() {
    var d = oku(), g = bugun(), t = gunTarihi(g), b = d.gecmis[g] || 0, seri = seriOku(d, g), tam = b === TAM, y = yol(seri, tam);
    metin('gunlukTarih', t.gun + ' ' + AY[t.ay]);
    metin('gunlukSeri', String(seri));
    metin('gunlukSeriAlt', tam ? 'Bugün tamam' : b ? 'Bir bölüm kaldı' : seri ? 'Bugün de bitir, seri sürsün' : 'İki bölümü bitir, seri başlasın');
    metin('gunlukEnIyi', d.enIyi ? 'En iyi ' + d.enIyi : '');
    var h = $('gunlukHafta');
    if (h) {
      var m = '';
      for (var i = 0; i < SERI_GUN; i++) {
        m += '<span class="gn-gun' + (i < y.dolu ? ' tam' : i === y.bugun && b ? ' yarim' : '') + (i === y.bugun ? ' bugun' : '') + (i === SERI_GUN - 1 ? ' bonus' : '') +
          '"><i></i><b>' + (i === SERI_GUN - 1 ? '+' + SERI_ODUL : i + 1) + '</b></span>';
      }
      if (h.innerHTML !== m) h.innerHTML = m;
    }
    ['kacis', 'sirala'].forEach(function (o) {
      var k = $('gunluk-' + o); if (!k) return;
      var bitti = !!(b & BIT[o]);
      k.classList.toggle('bitti', bitti);
      k.querySelector('.gn-gorev-durum').innerHTML = bitti ? TIK : '';
      k.querySelector('.gn-gorev-alt').textContent = bitti ? 'Tamamlandı' : OYUN[o].is;
      k.setAttribute('aria-label', OYUN[o].ad + ' bölümü' + (bitti ? ', tamamlandı' : ''));
    });
    var bonus = !tam && (seri + 1) % SERI_GUN === 0 ? SERI_ODUL : 0;
    metin('gunlukOdul', d.odulGun >= g ? 'Bugünün altını alındı' : 'İkisi bitince +' + (ODUL + bonus) + ' altın');
    metin('gunlukKalan', 'Yeni görev ' + sureYazi(kalanMs(new Date())) + ' sonra');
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
    if (!kilitDurum().acik) return;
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
    if (!s.yeni) return 'Bu bölüm zaten tamamdı';
    if (!s.tam) return 'Yarısı tamam, bir bölüm kaldı';
    return s.bonus ? s.seri + ' günlük seri: +' + s.bonus + ' bonus' : 'Görev tamam. Seri ' + s.seri;
  }

  global.Gunluk = { cekirdek: cekirdek, ANAHTAR: ANAHTAR, bugun: bugun, oyna: oyna, bitti: bitti, sonucMetni: sonucMetni, yenile: yenile, ekranCiz: ekranCiz, kilit: kilitDurum,
    durum: function () { return JSON.parse(JSON.stringify(oku())); } };

  var dugme = $('gunlukDugme');
  if (dugme) dugme.addEventListener('click', function (e) {
    if (kilitDurum().acik) { ekranCiz(); global.slideForward('home', 'gunluk'); return; }
    e.stopPropagation();
    if (kilitAcikMi()) kilitKapat(); else kilitGoster();
  });
  document.addEventListener('click', function (e) { if (kilitAcikMi() && !$('gunlukKilit').contains(e.target)) kilitKapat(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') kilitKapat(); });
  ['kacis', 'sirala'].forEach(function (o) { var k = $('gunluk-' + o); if (k) k.addEventListener('click', function () { oyna(o); }); });
  var geri = $('gunlukBackBtn');
  if (geri) geri.addEventListener('click', function () { global.slideBack('gunluk', 'home'); });
  global.addEventListener('appekran', function () { kilitKapat(); setTimeout(yenile, 0); });
  document.addEventListener('visibilitychange', yenile);
  if (global.AppReset) global.AppReset.push(function () {
    durum = bosDurum(); if (global.AppStore) global.AppStore.del(ANAHTAR); yenile();
  });
  yenile();
})(typeof window !== 'undefined' ? window : this);
