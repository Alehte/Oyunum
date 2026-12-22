// core.js — ekran gecisleri, ayarlar, ortak altin cuzdani, kalici kayit
// ============ NAVIGATION ============
  const screens = {
    home: document.getElementById('screen-home'),
    game2048: document.getElementById('screen-game-2048'),
    kacisMode: document.getElementById('screen-kacis-mode'),
    kacisOzel: document.getElementById('screen-kacis-ozel'),
    kacisLevels: document.getElementById('screen-kacis-levels'),
    kacisLevel1: document.getElementById('screen-kacis-level1'),
    boards2048: document.getElementById('screen-2048-boards'),
    tempo: document.getElementById('screen-tempo'),
    ssMod: document.getElementById('screen-susirala-mode'),
    ssHarita: document.getElementById('screen-susirala-harita'),
    ssOyun: document.getElementById('screen-susirala-oyun'),
    ssoHarita: document.getElementById('screen-susirala-ozelharita'),
    ssoOyun: document.getElementById('screen-susirala-ozeloyun'),
    market: document.getElementById('screen-market'),
    gunluk: document.getElementById('screen-gunluk'),
  };
  // Ates Bocegi ekrani: index.html'de yoksa (henuz eklenmediyse) atlanir.
  const atesEkran = document.getElementById('screen-ates');
  if(atesEkran) screens.ates = atesEkran;
  let navBusy = false, pendingPop = null, settleTimer = null, settleDone = null;
  let aktifEkran = 'home';   // sahnedeki (ya da su an sahneye giren) ekranin anahtari
  // baslangicta home disindaki her ekran sahne disi: DevTools'ta Elements
  // panelinden herhangi bir ekranin ".offstage" class'i var mi diye bakip
  // gorunur/tiklanabilir mi anlayabilirsin.
  Object.keys(screens).forEach(function(k){ if(k !== 'home') screens[k].classList.add('offstage'); });
  // Sahne disi ekranda sonsuz animasyon durur: .offstage content-visibility:hidden alt agacin stil hesabini atlar, bu yuzden CSS ile
  // (ornegin animation-play-state) durdurulamaz; Kacis / Sirala haritasinin yol akisi, siradaki dugum nabzi gibi sonsuz animasyonlar
  // ekrandan cikildiktan sonra da surup uygulama acik oldukca her ekranda kare urettiriyordu. Ekran sahne disina cikinca alt
  // agacindaki suren sonsuz animasyonlar Web Animations API ile duraklatilir, ekran geri gelince kaldigi yerden surer (gorunum ayni).
  // getAnimations({subtree}) yoksa (eski WebView) eskisi gibi.
  const ekranUyuyan = new WeakMap();
  function ekranUyut(ekran){
    if(!ekran.getAnimations) return;
    let L;
    try{ L = ekran.getAnimations({ subtree:true }).filter(a => a.playState === 'running' && a.effect && a.effect.getComputedTiming().iterations === Infinity); }catch(e){ return; }
    L.forEach(a => { try{ a.pause(); }catch(e){} });
    if(L.length) ekranUyuyan.set(ekran, L);
  }
  function ekranUyandir(ekran){
    const L = ekranUyuyan.get(ekran);
    if(!L) return;
    ekranUyuyan.delete(ekran);
    L.forEach(a => { try{ if(a.playState === 'paused') a.play(); }catch(e){} });
  }
  function armScreenSettle(from, to){
    navBusy = true;
    from.style.willChange = 'transform'; to.style.willChange = 'transform';
    if(settleTimer) clearTimeout(settleTimer);
    const done = () => {
      if(settleDone !== done) return;          // bu gecis zaten bitirildi
      settleDone = null;
      from.removeEventListener('transitionend', done);
      clearTimeout(settleTimer);
      from.classList.add('offstage'); ekranUyut(from);
      from.style.opacity = ''; to.style.transitionDelay = '';
      from.style.willChange = ''; to.style.willChange = '';
      navBusy = false;
      if(pendingPop){ const p = pendingPop; pendingPop = null; p(); }
    };
    settleDone = done;
    from.addEventListener('transitionend', done, { once:true });
    settleTimer = setTimeout(done, hafifMi() ? 20 : 380);
  }
  // Bir ekrana GERI donulurken o ekranin icerigi tazelenir (acilan bolum,
  // sayaclar, kilitler). Ekrandaki geri dugmesi de telefonun geri tusu da
  // buradan gecer.
  const EKRAN_YENILE = {
    boards2048:  () => { if(window.Boards2048) window.Boards2048.open(); },
    kacisMode:   () => { if(window.KacisMod) window.KacisMod.yenile(); },
    kacisLevels: () => { if(window.Kacis && window.Kacis.haritaYenile) window.Kacis.haritaYenile(); },
    kacisOzel:   () => { if(window.Kacis && window.Kacis.haritaYenile) window.Kacis.haritaYenile(); },
    ssMod:       () => { if(window.SuSiralaOyun) window.SuSiralaOyun.modYenile(); },
    ssHarita:    () => { if(window.SuSiralaOyun) window.SuSiralaOyun.haritaCiz(); },
    ssoHarita:   () => { if(window.SuSiralaOzelOyun) window.SuSiralaOzelOyun.haritaCiz(); },
    // günün görevi: yarım kalan döküm kazanılmış olabilir; önce o işlenir, sonra ekran çizilir
    gunluk:      () => { if(window.SuSiralaOyun) window.SuSiralaOyun.gunlukCikis(); if(window.Gunluk) window.Gunluk.ekranCiz(); }
  };
  // Ekran degisince ortak efekt tuvali (js/efekt.js, .phone icinde) temizlenir: efekt yeni ekranda surmez.
  // Oyunlar gecikmeli efekti AppEkran.aktif() ile denetler (ekran disindayken efekt baslatmaz; sonuc / odeme ayni).
  function efektDur(){ if(window.Efekt){ try{ window.Efekt.dur(); }catch(e){ console.error(e); } } }
  // Agir hazirlik (buyuk tahta, tuval, market vitrini) dokunusu bekletmesin: once gecis baslar ve ilk kareleri cizilir, fn sonra calisir.
  // O arada ekranin ust cubugu ve basligi disindaki icerigi gorunmez ve dokunulmaz (.bekle, style.css); ekrandan cikildiysa fn calismaz.
  // rAF gizli sekmede durur: en gec 160 ms'de calisir.
  function ekranSonra(anahtar, fn){
    const el = screens[anahtar]; let bitti = false;
    if(!el){ fn(); return; }
    el.classList.add('bekle');
    const calis = () => {
      if(bitti) return;
      bitti = true; clearTimeout(z); el.classList.remove('bekle');
      if(aktifEkran === anahtar) fn();
    };
    const z = setTimeout(calis, 160);
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(calis, 0)));
  }
  window.AppEkran = { aktif: function(){ return aktifEkran; }, sonra: ekranSonra };
  // Bolum sonu bekleme suresi (ms): kutlama / his / odul gorunsun, sonra sonraki bolum kendiliginden acilir.
  // Kacis (normal + ozel) ve Sirala Dur (normal + ozel) ayni sabiti okur.
  window.BOLUM_GECIS_MS = 1800;
  // Ekran degisti haberi (window 'appekran', detail.ekran): ornegin js/kalite.js acik oneri penceresini gizler.
  function ekranHaber(){ try{ window.dispatchEvent(new CustomEvent('appekran', { detail: { ekran: aktifEkran } })); }catch(e){ console.error(e); } }
  // gecis dili (docs/GORSEL-DIL.md, asama D): giden ekran hizla solar, gelen ekran kisa bir karanliktan sonra isiga cikar.
  // Yalniz transform / opacity; hafif modda style.css transition:none (settle 20 ms).
  const GECIS_PX = 28, GECIS_BEKLE = '0s, .07s';
  // Yon anlam tasir: ana ekrandan bir ekrana girerken asagidan yukselir (Y), icerideki adimlarda yandan gelir (X); geri donus tersi.
  const gecisKay = (a, b, px) => (a === 'home' || b === 'home' ? 'translateY(' : 'translateX(') + px + 'px)';
  function slideForward(fromKey, toKey){
    const from = screens[fromKey], to = screens[toKey];
    aktifEkran = toKey;
    efektDur(); ekranHaber();
    to.classList.remove('offstage'); ekranUyandir(to);
    // kayma + solma (yalniz transform / opacity). Hafif modda gecis yok: style.css html[data-hafif="1"] .app-screen
    // (ve ayni bayraktan turen .phone.reduced-motion) transition:none; settleTimer 20 ms.
    to.style.transition = 'none'; to.style.transform = gecisKay(fromKey, toKey, GECIS_PX); to.style.opacity = '0'; void to.offsetWidth; to.style.transition = ''; to.style.transitionDelay = GECIS_BEKLE;
    requestAnimationFrame(() => { from.style.transform = gecisKay(fromKey, toKey, -GECIS_PX); from.style.opacity = '0'; to.style.transform = 'translate(0)'; to.style.opacity = ''; });
    armScreenSettle(from, to);
  }
  function slideBack(fromKey, toKey){
    const from = screens[fromKey], to = screens[toKey];
    aktifEkran = toKey;
    efektDur(); ekranHaber();
    if(EKRAN_YENILE[toKey]){ try{ EKRAN_YENILE[toKey](); }catch(e){ console.error(e); } }
    to.classList.remove('offstage'); ekranUyandir(to);
    to.style.transition = 'none'; to.style.transform = gecisKay(fromKey, toKey, -GECIS_PX); to.style.opacity = '0'; void to.offsetWidth; to.style.transition = ''; to.style.transitionDelay = GECIS_BEKLE;
    requestAnimationFrame(() => { from.style.transform = gecisKay(fromKey, toKey, GECIS_PX); from.style.opacity = '0'; to.style.transform = 'translate(0)'; to.style.opacity = ''; });
    armScreenSettle(from, to);
  }
  // ============ OYUN DOSYALARINI TEMBEL YUKLEME ============
  // Acilista yalnizca core + market yuklenir. Her oyunun JS dosyalari (ve
  // bolum verileri) o oyuna ILK girildiginde indirilir:
  //   - dosyalar PARALEL indirilir, asagidaki dizinin SIRASIYLA calistirilir
  //     (sira = bagimlilik sirasi),
  //   - hepsi inmeden hicbiri calistirilmaz: yarim yuklenmis oyun olmaz,
  //   - ayni dosya iki kez indirilmez / calistirilmaz; inemeyen dosya bir
  //     sonraki denemede yeniden istenir.
  const OYUN_DOSYALARI = {
    // js/efekt.js: ortak gorsel efektler (konfeti, titreme, rekor, his sallama / parlama); her oyunda ilk, bir kez calisir
    h2048:    ['js/efekt.js', 'js/hedef2048.js'],
    kacis:    ['js/efekt.js', 'js/bolumler.js', 'js/ozel_bolumler.js', 'js/kacisKur.js', 'js/gunlukBolum.js', 'js/kacis.js'],
    susirala: ['js/efekt.js', 'js/suSirala.js', 'js/suSiralaBolumler.js', 'js/gunlukBolum.js', 'js/suSiralaOzel.js', 'js/suSiralaJoker.js',
               'js/suSiralaOyun.js', 'js/suSiralaOzelOyun.js'],
    tempo:    ['js/efekt.js', 'js/tempoCekirdek.js', 'js/tempoKup.js'],
    ates:     ['js/efekt.js', 'js/atesBocegi.js', 'js/atesBocegiOyun.js']
  };
  const metinSozu = {};     // src -> Promise<kaynak metni>
  const calisti = {};       // src -> true
  const etiketSozu = {};    // src -> Promise (yalnizca file:// yedek yolu)
  const oyunSozu = {};      // oyun -> suren yukleme
  const oyunHazir = {};     // oyun -> true (tum dosyalari calisti)
  const KOK = location.href.replace(/[?#].*$/, '').replace(/[^/]*$/, '');

  function metinGetir(src){
    if(!metinSozu[src]){
      metinSozu[src] = fetch(src).then(r => {
        if(!r.ok) throw new Error(src + ' -> ' + r.status);
        return r.text();
      }).catch(e => { delete metinSozu[src]; throw e; });
    }
    return metinSozu[src];
  }
  function calistir(src, kod){
    if(calisti[src]) return;
    calisti[src] = true;
    const el = document.createElement('script');
    // sourceURL: hata ayiklayicida ve hata izlerinde gercek dosya adi gorunsun
    el.textContent = kod + '\n//# sourceURL=' + KOK + src;
    document.body.appendChild(el);          // eklenir eklenmez, eszamanli calisir
  }
  // Sayfa dosya olarak (file://) acildiginda fetch calismaz: <script src> ile sirayla yukle.
  function etiketleYukle(src){
    if(!etiketSozu[src]){
      etiketSozu[src] = new Promise((tamam, hata) => {
        const el = document.createElement('script');
        el.src = src;
        el.onload = () => { calisti[src] = true; tamam(); };
        el.onerror = () => { delete etiketSozu[src]; el.remove(); hata(new Error('yuklenemedi: ' + src)); };
        document.body.appendChild(el);
      });
    }
    return etiketSozu[src];
  }
  function oyunYukle(ad){
    if(oyunHazir[ad]) return Promise.resolve();
    if(oyunSozu[ad]) return oyunSozu[ad];
    const dosyalar = OYUN_DOSYALARI[ad];
    let soz;
    if(location.protocol === 'file:' || !window.fetch){
      soz = dosyalar.reduce((zincir, d) => zincir.then(() => etiketleYukle(d)), Promise.resolve());
    } else {
      // her dosya ayri gorevde calisir: zayif telefonda tek uzun gorev (bolum verisi + oyun) yukleme isigini dondurmasin
      const nefes = () => new Promise(r => setTimeout(r, 0));
      soz = Promise.all(dosyalar.map(metinGetir)).then(metinler =>
        dosyalar.reduce((zincir, d, i) => zincir.then(() => { calistir(d, metinler[i]); return nefes(); }), Promise.resolve()));
    }
    oyunSozu[ad] = soz.then(() => { oyunHazir[ad] = true; delete oyunSozu[ad]; },
                            e => { delete oyunSozu[ad]; throw e; });
    return oyunSozu[ad];
  }
  const yukleOrtu = document.getElementById('yukleOrtu');
  const anaToast = document.getElementById('anaToast');
  let yukleniyor = false, anaToastId = null;
  // yukleme ekrani: ates bocegi (js/atesBocegiIsik.js) kucuk bir sekiz cizerek dolasir; gorunur olmayinca durur
  function yukleIsik(ac){
    const A = window.AtesBocegiIsik; if(!A) return;
    if(!ac){ A.birak(yukleOrtu); return; }
    const merkez = () => ({ x: yukleOrtu.clientWidth / 2, y: yukleOrtu.clientHeight / 2 - 34 });
    A.ac(yukleOrtu, { gecici: true, sureklikle: true, hiz: 2.4, dokunma: false, gorunur: () => yukleOrtu.classList.contains('show'),
      dinlenme: merkez, alan: () => { const m = merkez(); return { x: m.x - 44, y: m.y - 16, w: 88, h: 32 }; } });
  }
  function anaMesaj(metin){
    anaToast.textContent = metin;
    anaToast.classList.add('gorunur');
    clearTimeout(anaToastId);
    anaToastId = setTimeout(() => anaToast.classList.remove('gorunur'), 3200);
  }
  // Oyunu (gerekirse yukleyip) ac. `devam` yalnizca dosyalar hazir olunca calisir.
  function oyunAc(ad, devam){
    if(oyunHazir[ad]){ devam(); return; }
    if(yukleniyor) return;
    yukleniyor = true;
    // hizli baglantida gosterge hic gorunmesin diye kisa bir gecikmeyle acilir
    const gosterge = setTimeout(() => { yukleOrtu.classList.add('show'); yukleIsik(true); }, 160);
    oyunYukle(ad).then(devam, () => {
      anaMesaj('Oyun yüklenemedi. Bağlantını kontrol edip tekrar dene.');
    }).then(() => {
      clearTimeout(gosterge);
      yukleOrtu.classList.remove('show'); yukleIsik(false);
      yukleniyor = false;
    });
  }
  window.AppOyunAc = oyunAc;      // js/gunluk.js
  window.AppYukle = { oyun: oyunYukle, dosyalar: OYUN_DOSYALARI };

  document.getElementById('cardHedef2048').addEventListener('click', () => oyunAc('h2048', () => { slideForward('home','boards2048'); window.Boards2048.open(); }));
  document.getElementById('boardsBackBtn').addEventListener('click', () => slideBack('boards2048','home'));
  document.getElementById('backBtn2048').addEventListener('click', () => slideBack('game2048','boards2048'));
  document.getElementById('cardTempo').addEventListener('click', () => oyunAc('tempo', () => { slideForward('home','tempo'); window.TempoKup.start(); if(window.AppGold) window.AppGold.render(); }));
  document.getElementById('tempoBackBtn').addEventListener('click', () => slideBack('tempo','home'));
  document.getElementById('cardKacis').addEventListener('click', () => oyunAc('kacis', () => { window.KacisMod.yenile(); slideForward('home','kacisMode'); }));
  document.getElementById('kacisModeBackBtn').addEventListener('click', () => slideBack('kacisMode','home'));
  document.getElementById('kacisLevelsBackBtn').addEventListener('click', () => slideBack('kacisLevels','kacisMode'));
  document.getElementById('kc1BackBtn').addEventListener('click', () => slideBack('kacisLevel1', window.Kacis ? window.Kacis.haritaAnahtari() : 'kacisLevels'));
  document.getElementById('kacisOzelBackBtn').addEventListener('click', () => slideBack('kacisOzel','kacisMode'));
  document.getElementById('cardSuSirala').addEventListener('click', () => oyunAc('susirala', () => {
    window.SuSiralaOyun.modYenile();
    slideForward('home','ssMod');
  }));
  document.getElementById('ssModeBackBtn').addEventListener('click', () => slideBack('ssMod','home'));
  // ekran tazeleme EKRAN_YENILE tablosunda: geri donuste slideBack kendisi cagirir
  document.getElementById('ssHaritaBackBtn').addEventListener('click', () => slideBack('ssHarita','ssMod'));
  document.getElementById('ssOyunBackBtn').addEventListener('click', () => slideBack('ssOyun', window.SuSiralaOyun ? window.SuSiralaOyun.haritaAnahtari() : 'ssHarita'));
  document.getElementById('ssoHaritaBackBtn').addEventListener('click', () => slideBack('ssoHarita','ssMod'));
  document.getElementById('ssoOyunBackBtn').addEventListener('click', () => slideBack('ssoOyun','ssoHarita'));
  // Ates Bocegi: eleman yoksa baglanmaz (index.html'e sonra eklenir)
  const cardAtes = document.getElementById('cardAtes'), atesBackBtn = document.getElementById('atesBackBtn');
  // start() yalniz gecis kabul edildiyse; odak kartta kalirsa Bosluk tusu koşuyu sifirlamasin
  if(cardAtes) cardAtes.addEventListener('click', () => {
    cardAtes.blur();
    oyunAc('ates', () => { if(slideForward('home','ates')) ekranSonra('ates', () => window.AtesBocegiOyun.start()); });
  });
  if(atesBackBtn) atesBackBtn.addEventListener('click', () => {
    if(window.AtesBocegiOyun) window.AtesBocegiOyun.dur();
    slideBack('ates','home');
  });
  // --- telefonun kendi geri tusu ile senkron ---
  // Her ileri gecis tarayici gecmisine bir kayit ekler. Ekrandaki geri dugmesi
  // de bu kaydi geri sarar (history.go); boylece gecmiste olu kayit birikmez
  // ve telefonun geri tusu her basista bir ekran geri gider.
  let navStack = [];
  let gecmisSariliyor = false;   // kendi history.go cagrimizin dogurdugu popstate yok sayilir
  const _fwd = slideForward, _back = slideBack;
  // Gecis istegi gecerli mi? Kaynak ekran sahnedeki ekran degilse (cift dokunma,
  // eski istek) yok sayilir. Onceki gecis hala suruyorsa hemen bitirilir; boylece
  // cagiranin hazirladigi oyun durumu ile ekran birbirinden kopmaz.
  function gecisHazirla(fromKey){
    if(fromKey !== aktifEkran) return false;
    if(navBusy && settleDone) settleDone();
    return fromKey === aktifEkran && !navBusy;
  }
  slideForward = function(from, to){
    if(!gecisHazirla(from)) return false;
    navStack.push([from, to]); _fwd(from, to); history.pushState({s:to}, '');
    return true;
  };
  slideBack = function(from, to){
    if(!gecisHazirla(from)) return false;
    let i = navStack.length - 1;
    while(i >= 0 && navStack[i][1] !== from) i--;
    if(i >= 0){
      const adim = navStack.length - i;
      navStack.length = i;
      gecmisSariliyor = true;
      history.go(-adim);
    }
    _back(from, to);
    return true;
  };
  window.AppGeri = [];       // acik penceresini kapatirsa true donen islevler (js/marketEkran.js)
  history.replaceState({s:'home'}, '');
  function handlePopstate(){
    // once ekran ici bir secim aciksa onu kapat
    if(window.Boards2048 && aktifEkran === 'boards2048' && window.Boards2048.handleBack()){
      history.pushState({s:'boards2048'}, '');
      return;
    }
    const last = navStack.pop();
    if(last){
      if(last[1] === 'ates' && window.AtesBocegiOyun) window.AtesBocegiOyun.dur();
      _back(last[1], last[0]);
    }
  }
  window.addEventListener('popstate', () => {
    if(gecmisSariliyor){ gecmisSariliyor = false; return; }
    // reklam penceresi aciksa geri tusu YALNIZCA onu kapatir; reklam oynarken yok
    // sayilir. Ekran degismez, geri sarilan kayit yeniden itilir (navStack ayni kalir).
    if(window.Reklam && window.Reklam.geriTusu && window.Reklam.geriTusu()){
      history.pushState({s:aktifEkran}, '');
      return;
    }
    if(ayarAcik){ ayarKapat(); return; }
    // ekran ici acik pencere (market sonuc karti): once o kapanir, ekran degismez
    if(window.AppGeri.some(fn => { try{ return fn(); }catch(e){ console.error(e); return false; } })){ history.pushState({s:aktifEkran}, ''); return; }
    // suren gecis beklenmez, hemen bitirilir: yoksa ekran hala oyunken ikinci hizli geri uygulamadan cikariyordu
    if(navBusy && settleDone) settleDone();
    if(navBusy){ pendingPop = handlePopstate; return; }
    handlePopstate();
  });

  // ============ HOME SCREEN LOGIC ============
  const settingsRow = document.getElementById('settingsRow');
  const sheet = document.getElementById('sheet');
  const sheetBackdrop = document.getElementById('sheetBackdrop');
  const sheetClose = document.getElementById('sheetClose');
  const gamesScroll = document.getElementById('gamesScroll');
  const gameCards = Array.from(document.querySelectorAll('.game-card'));
  function updateActiveCard(){
    const scrollRect = gamesScroll.getBoundingClientRect();
    const center = scrollRect.left + scrollRect.width / 2;
    let closest = null, closestDist = Infinity;
    gameCards.forEach(card => {
      const r = card.getBoundingClientRect();
      const cardCenter = r.left + r.width / 2;
      const dist = Math.abs(cardCenter - center);
      if(dist < closestDist){ closestDist = dist; closest = card; }
    });
    gameCards.forEach(card => card.classList.toggle('active', card === closest));
    if(closest !== oynaKart){
      oynaKart = closest;
      const ad = closest && closest.querySelector('.game-label');
      if(oynaAd) oynaAd.textContent = ad ? ad.textContent : '';
    }
  }
  // birincil eylem "Oyna": secili (ortadaki) oyun kartini acar; kartlarin kendi tiklama akisi aynen calisir
  const oynaBtn = document.getElementById('oynaBtn'), oynaAd = document.getElementById('oynaAd');
  let oynaKart = null;
  if(oynaBtn) oynaBtn.addEventListener('click', () => { if(oynaKart) oynaKart.click(); });
  // role="button" kartlar klavyeyle de acilsin (Enter / Bosluk)
  gameCards.forEach(card => card.addEventListener('keydown', (e) => {
    if(e.key === 'Enter' || e.key === ' '){ e.preventDefault(); card.click(); }
  }));
  // kaydirma olayi karede birden cok gelebilir: kare basina tek olcum (birikmis rAF yok)
  let kartRaf = 0;
  gamesScroll.addEventListener('scroll', () => { if(!kartRaf) kartRaf = window.requestAnimationFrame(() => { kartRaf = 0; updateActiveCard(); }); }, {passive:true});
  updateActiveCard();
  // panel acilip kapanirken kare olcumu (js/kalite.js otomatik koruma) bekler
  function panelGecisi(){ if(window.Kalite && window.Kalite.bekle) window.Kalite.bekle(); }
  // Acik panel telefonun geri tusuyla kapanir: acilista gecmise bir kayit eklenir (yoksa ana ekranda geri tusu uygulamayi kapatiyordu),
  // dugmeyle kapaninca kayit geri sarilir.
  let ayarAcik = false;
  function openSheet(){ if(ayarAcik) return; ayarAcik = true; history.pushState({s:'ayarlar'}, ''); panelGecisi(); sheet.classList.add('show'); sheetBackdrop.classList.add('show'); ayarIsik(true); }
  function closeSheet(){ if(!ayarAcik) return; gecmisSariliyor = true; history.go(-1); ayarKapat(); }
  function ayarKapat(){ ayarAcik = false; panelGecisi(); sheet.classList.remove('show'); sheetBackdrop.classList.remove('show'); ayarIsik(false); }
  // Ayarlar: ates bocegi AKTIF ogenin (son dokunulan satir, yoksa ilk acik anahtar) soluna konar; satira dokununca oraya gider
  let ayarSatir = null;
  function ayarIsik(ac){
    const A = window.AtesBocegiIsik; if(!A) return;
    if(!ac){ A.birak(sheet); return; }
    A.ac(sheet, { giris: true, basla: { x: sheet.clientWidth + 16, y: 28 }, gorunur: () => sheet.classList.contains('show'),
      dinlenme: () => {
        const acik = sheet.querySelector('.switch[aria-checked="true"]');
        const satir = ayarSatir || (acik && acik.closest('.set-item')) || sheet.querySelector('.set-item');
        const p = satir ? A.olc(sheet, satir, 0, 0.5) : { x: 18, y: 60 };
        return { x: p.x - 9, y: p.y };
      } });
  }
  sheet.addEventListener('click', (e) => {
    const s = e.target.closest('.set-item, .volume-row');
    if(s){ ayarSatir = s; if(window.AtesBocegiIsik) window.AtesBocegiIsik.hedefYenile(); }
  });
  // Kilitli bolum (bos durum): Ozel Bolumler karti kilitliyken ates bocegi kilidin ustune bir sure konar (ekran basina tek; gecici)
  const KILIT_ISIK = { kacisMode: ['screen-kacis-mode', 'kcModeOzel'], ssMod: ['screen-susirala-mode', 'ssModeOzel'] };
  let kilitIsikId = 0;     // 260 ms bekleme kimligi: ekran degisince iptal (eski ekranin gec kalan istegi yeni ekranda ates bocegi acmasin)
  window.addEventListener('appekran', (e) => {
    clearTimeout(kilitIsikId); kilitIsikId = 0;
    const A = window.AtesBocegiIsik, k = e && e.detail && KILIT_ISIK[e.detail.ekran];
    if(!A || !k) return;
    const host = document.getElementById(k[0]), kart = document.getElementById(k[1]), anahtar = e.detail.ekran;
    if(!host || !kart || !kart.classList.contains('locked')){ A.birak(host); return; }
    kilitIsikId = setTimeout(() => {
      kilitIsikId = 0;
      if(aktifEkran !== anahtar) return;
      A.ac(host, { gecici: true, giris: true, dokunma: false, omur: 5200, gorunur: () => aktifEkran === anahtar,
        basla: { x: host.clientWidth + 20, y: 90 },
        dinlenme: () => { const p = A.olc(host, kart, 0.93, 0); return { x: p.x, y: p.y - 10 }; } });
    }, 260);
  });
  // intro bitince: ates bocegi logodan kivrilarak gecer, bir sure konar, solar (ana ekranda kalici degil; cok degil)
  window.addEventListener('intro-bitti', () => {
    const A = window.AtesBocegiIsik, home = document.getElementById('screen-home'), logo = home && home.querySelector('.icon-main');
    if(!A || !logo) return;
    A.ac(home, { gecici: true, giris: true, dokunma: false, omur: 4600, basla: { x: -24, y: logo.getBoundingClientRect().top - home.getBoundingClientRect().top + 40 },
      gorunur: () => aktifEkran === 'home' && !sheet.classList.contains('show'),
      dinlenme: () => { const p = A.olc(home, logo, 0.9, 0.12); return { x: p.x, y: p.y }; } });
  });
  settingsRow.addEventListener('click', openSheet);
  settingsRow.addEventListener('keydown', (e) => { if(e.key === 'Enter' || e.key === ' ') openSheet(); });
  sheetClose.addEventListener('click', closeSheet);
  sheetBackdrop.addEventListener('click', closeSheet);
  // ---- kalici depo: dosya olarak acildiginda saklar, saklanamiyorsa oturum boyu bellekte tutar ----
  const Store = (function(){
    let mem = {}, ok = true;
    try { localStorage.setItem('__t','1'); localStorage.removeItem('__t'); } catch(e){ ok = false; }
    // Yazma hata verirse (or. kota doldu) deger bellekte tutulur ve OKUMA da
    // once bellege bakar; yoksa diskteki eski deger geri donerdi.
    return {
      persistent: ok,
      get(k, d){ if(k in mem) return mem[k];
                 try{ if(ok){ const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } }catch(e){}
                 return d; },
      set(k, v){ try{ if(ok){ localStorage.setItem(k, JSON.stringify(v)); delete mem[k]; return; } }catch(e){}
                 mem[k] = v; },
      del(k){ delete mem[k];
              try{ if(ok) localStorage.removeItem(k); }catch(e){} }
    };
  })();
  window.AppStore = Store;   // market.js NO ADS kaydini burada tutar

  // GELISTIRME AYARI: varsayilan KAPALI. Su an hicbir modul buna bagli degil (eski
  // taslak reklam kaldirildi; reklam testi icin js/reklam.js ?reklamTest=1 / =2 kullanilir).
  // Acmak:  adrese ?gelistirme=1 ekle  (kalici kaydedilir)
  // Kapatmak:                            adrese ?gelistirme=0 ekle
  // YALNIZCA yerelde calisir (localhost / 127.0.0.1 / file://). Yayindaki
  // adreste bayrak ve eski kayitli deger yok sayilir.
  // Capacitor yerel uygulamasi (https://localhost kokeni) yerel sayilmaz: js/reklam.js yerelMi
  // kurali (reklam.js yerelAdres ilk satiri ile ayni; kayitli deger orada da yok sayilir).
  (function(){
    let uygulama = false;
    try { uygulama = !!(window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()); }
    catch (e) { /* denetlenemedi: reklam.js yerelMi gibi yerel uygulama sayilmaz */ }
    const yerel = !uygulama && (location.protocol === 'file:' ||
                  /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname));
    if(!yerel){ window.AppGelistirme = false; return; }
    const m = /[?&]gelistirme=([01])\b/.exec(location.search);
    if(m){ if(m[1] === '1') Store.set('ait_gelistirme', true); else Store.del('ait_gelistirme'); }
    window.AppGelistirme = Store.get('ait_gelistirme', false) === true;
  })();

  // Tarayici yer acmak icin site verisini silmesin (TWA'da ilerleme burada).
  // Izin verilmezse oyun yine calisir; yalnizca koruma olmaz.
  try {
    if(Store.persistent && navigator.storage && navigator.storage.persist){
      navigator.storage.persisted().then(function(zaten){
        if(!zaten) return navigator.storage.persist();
      }).catch(function(){});
    }
  } catch(e){}

  // ait_settings: ses / muzik / titresim / dil. Eski surumun reducedMotion / rmElle alanlari kayitta kalir (yazilip korunur)
  // ama okunmaz: "Efektleri azalt" js/kalite.js'te ('ait_efekt'; eski deger oraya bir kez tasinir).
  const DEFAULTS = { sfx:70, music:45, haptics:true, lang:'tr' };
  let settings = Object.assign({}, DEFAULTS, Store.get('ait_settings', {}));
  function saveSettings(){ Store.set('ait_settings', settings); }
  // "Efektleri azalt" (hafif mod) TEK kaynak: js/kalite.js (html[data-hafif]). Kalite yoksa (eski sayfa) sistem tercihi.
  function hafifMi(){
    if(window.Kalite && window.Kalite.hafif) return !!window.Kalite.hafif();
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  // Oyun scriptlerinin kullandigi ortak yardimcilar
  window.AppFX = {
    vol(){ return settings.sfx / 100; },
    vibrate(pattern){
      if(!settings.haptics) return;
      if(navigator.vibrate){ try{ navigator.vibrate(pattern); }catch(e){} }
    },
    // ortak ton uretici — efekt seviyesine bagli. Yumusak: keskin dalgalar ucgene cevrilir, alcak geciren suzgec tizi kirpar,
    // ses ~18 ms'de acilir (tiklama duyulmaz). Butun oyunlar buradan gecer: tek ses karakteri.
    tone(f0, f1, dur, type, peak){
      const v = settings.sfx / 100;
      if(v <= 0) return;
      const ctx = ensureUiAudio();
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      sonTon = Date.now();
      osc.type = type === 'sine' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f0, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 1), ctx.currentTime + dur);
      gain.gain.setValueAtTime(0, ctx.currentTime);
      gain.gain.linearRampToValueAtTime(peak * v, ctx.currentTime + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + Math.max(dur, 0.06));
      osc.connect(gain).connect(sesCikis(ctx));
      osc.start(); osc.stop(ctx.currentTime + Math.max(dur, 0.06) + 0.03);
    },
    // ortak ses baglami (tek AudioContext; 2048 de bunu kullanir)
    ses(){ return ensureUiAudio(); },
    seq(notes, type){   // [[freq, dur, peak, delayMs], ...]
      notes.forEach(n => setTimeout(() => window.AppFX.tone(n[0], n[0], n[1], type, n[2]), n[3]));
    },
    // Olay sesleri: butun oyunlarda ayni olay ayni ses (re major pentatonik) ve ayni kisa titresim (SES_OLAY)
    olay(ad){
      const o = SES_OLAY[ad];
      if(!o) return;
      if(settings.sfx > 0) o.nota.forEach(n => {
        if(n[4]) setTimeout(() => window.AppFX.tone(n[0], n[1], n[2], 'sine', n[3]), n[4]);
        else window.AppFX.tone(n[0], n[1], n[2], 'sine', n[3]);
      });
      if(o.titre) window.AppFX.vibrate(o.titre);
    }
  };
  // nota: [baslangic Hz, bitis Hz, sure sn, guc, gecikme ms]; titre: navigator.vibrate deseni (ms)
  const SES_OLAY = {
    dokun:  { nota: [[880, 830, .06, .05, 0]] },
    hamle:  { nota: [[440, 587, .14, .11, 0]] },
    tamam:  { nota: [[740, 740, .16, .13, 0], [880, 880, .22, .12, 80]], titre: 10 },
    hata:   { nota: [[247, 196, .16, .14, 0]], titre: 24 },
    kazan:  { nota: [[587, 587, .18, .14, 0], [740, 740, .18, .14, 90], [880, 880, .2, .14, 180], [1175, 1175, .42, .14, 280]], titre: [14, 40, 14] },
    kaybet: { nota: [[440, 440, .18, .13, 0], [370, 370, .2, .13, 160], [294, 277, .5, .14, 330]], titre: 34 },
    odul:   { nota: [[880, 880, .14, .13, 0], [1175, 1175, .28, .13, 100]], titre: 12 },
    seri:   { nota: [[587, 587, .16, .13, 0], [880, 880, .18, .13, 100], [1175, 1175, .2, .13, 200], [1480, 1480, .46, .12, 310]], titre: [12, 40, 12, 40, 18] }
  };
  let sonTon = 0, sesSuzgec = null;
  function sesCikis(ctx){                       // tek suzgec dugumu; butun tonlar ona baglanir
    if(!ctx.createBiquadFilter) return ctx.destination;
    if(!sesSuzgec || sesSuzgec.context !== ctx){
      sesSuzgec = ctx.createBiquadFilter(); sesSuzgec.type = 'lowpass'; sesSuzgec.frequency.value = 2600; sesSuzgec.Q.value = 0.3;
      sesSuzgec.connect(ctx.destination);
    }
    return sesSuzgec;
  }
  // Dugme dokunusu: tiklama kendi sesini calmadiysa kisa 'dokun' sesi. Ses baglami henuz kurulmadiysa calmaz (ilk dokunusta
  // AudioContext kurmak uzun gorevdir; asagidaki sesIsit onu bosta kurar).
  document.addEventListener('click', (e) => {
    if(!uiAudioCtx || settings.sfx <= 0 || !e.isTrusted || !e.target.closest) return;
    const b = e.target.closest('button, [role="button"], .game-card');
    if(!b || b.disabled) return;
    setTimeout(() => { if(Date.now() - sonTon > 80) window.AppFX.olay('dokun'); }, 0);
  });
  window.AppReset = [];   // her oyun kendi sifirlama islevini buraya ekler
  // Ates Bocegi: acik kosuyu atar, HUD'u sifirlar (modul yuklenmediyse bir sey yapmaz)
  window.AppReset.push(function(){ if(window.AtesBocegiOyun && window.AtesBocegiOyun.sifirla) window.AtesBocegiOyun.sifirla(); });

  // .phone.reduced-motion: oyun kodlarinin ve CSS'in okudugu eski sinif, artik hafif bayragindan turer (ayri ayar yok)
  const phoneEl = document.querySelector('.phone');
  function applyMotion(){ phoneEl.classList.toggle('reduced-motion', hafifMi()); }

  let uiAudioCtx = null;
  function ensureUiAudio(){ if(!uiAudioCtx){ uiAudioCtx = new (window.AudioContext||window.webkitAudioContext)(); } if(uiAudioCtx.state === 'suspended'){ uiAudioCtx.resume(); } return uiAudioCtx; }
  // Ses baglamini onceden kur: AudioContext olusturmak pahali (ses aygiti acilir; perfOlc suzul-b5 4x: ~150 ms tek uzun gorev) ve ilk
  // ses cogu zaman oyunun ortasinda (Suzul'de ilk toz) caliyordu: tek seferlik takilma. Ilk kullanici dokunusundan sonra (otomatik
  // oynatma izni o andan gecerli) sayfa GERCEKTEN bostayken kurulur: bos zaman dilimi >= 30 ms (kare uretilmiyor; kaydirma / animasyon /
  // oyun dongusu surerken dilimler kisa, beklenir; zorlanmaz). O an gelmeden ses calarsa eskisi gibi ilk seste kurulur. Ses kapaliysa
  // (sfx 0) hic kurulmaz. Sesler ve ayarlar ayni.
  const SES_BOS_MS = 30;
  function sesIsit(d){
    if(uiAudioCtx || settings.sfx <= 0) return;
    if(document.hidden || d.timeRemaining() < SES_BOS_MS){ window.requestIdleCallback(sesIsit); return; }   // gizliyken de beklenir
    try{ ensureUiAudio(); }catch(e){ /* ses yok: ilk seste yeniden denenir */ }
  }
  function ilkDokunus(){
    window.removeEventListener('pointerdown', ilkDokunus, true); window.removeEventListener('keydown', ilkDokunus, true);
    if(window.requestIdleCallback) window.requestIdleCallback(sesIsit);   // yoksa (Safari) on isitma yok: eskisi gibi ilk seste
  }
  window.addEventListener('pointerdown', ilkDokunus, true); window.addEventListener('keydown', ilkDokunus, true);
  function playPreviewTone(volumePercent){
    if(volumePercent <= 0) return;
    const ctx = ensureUiAudio();
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.type = 'triangle'; osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    const peak = (volumePercent / 100) * 0.22;
    gain.gain.setValueAtTime(0, ctx.currentTime);
    gain.gain.linearRampToValueAtTime(peak, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
    osc.connect(gain).connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.24);
  }

  // --- ses ---
  const sfxSlider = document.getElementById('sfxSlider'), sfxVal = document.getElementById('sfxVal');
  const musicSlider = document.getElementById('musicSlider'), musicVal = document.getElementById('musicVal');
  // --dolu: neon izin dolu kismi (style.css); yalniz kaydiricinin kendisine yazilir
  const doluYaz = (el, v) => el.style.setProperty('--dolu', v);
  sfxSlider.value = settings.sfx; sfxVal.textContent = settings.sfx + '%'; doluYaz(sfxSlider, settings.sfx);
  musicSlider.value = settings.music; musicVal.textContent = settings.music + '%'; doluYaz(musicSlider, settings.music);
  sfxSlider.addEventListener('input', () => { settings.sfx = Number(sfxSlider.value); sfxVal.textContent = settings.sfx + '%'; doluYaz(sfxSlider, settings.sfx); });
  sfxSlider.addEventListener('change', () => { saveSettings(); playPreviewTone(settings.sfx); });
  musicSlider.addEventListener('input', () => { settings.music = Number(musicSlider.value); musicVal.textContent = settings.music + '%'; doluYaz(musicSlider, settings.music); });
  musicSlider.addEventListener('change', saveSettings);

  // --- anahtarlar ---
  function bindSwitch(el, key, onChange){
    el.setAttribute('aria-checked', settings[key] ? 'true' : 'false');
    el.addEventListener('click', () => {
      settings[key] = !settings[key];
      el.setAttribute('aria-checked', settings[key] ? 'true' : 'false');
      saveSettings();
      if(onChange) onChange();
    });
  }
  bindSwitch(document.getElementById('hapticsSwitch'), 'haptics', () => window.AppFX.vibrate(28));
  // --- "Efektleri azalt" (js/kalite.js): anahtar bayragi gosterir; otomatik koruma ya da sistem tercihi acarsa anahtar da acik gorunur.
  // Ekran sallama ayri ayar degil: bayrak aciksa sallama yok (js/efekt.js Kalite.efektAcikMi('titreme')).
  const efektEl = document.getElementById('efektSwitch');
  function efektGoster(){ if(efektEl) efektEl.setAttribute('aria-checked', hafifMi() ? 'true' : 'false'); }
  if(efektEl) efektEl.addEventListener('click', () => {
    if(window.Kalite && window.Kalite.ayarla) window.Kalite.ayarla(!hafifMi());
    efektGoster(); applyMotion();
  });
  if(window.Kalite && window.Kalite.abone) window.Kalite.abone(() => { efektGoster(); applyMotion(); });
  efektGoster();
  applyMotion();

  // --- "i" bilgi dugmeleri (Ayarlar): aciklama metni dugmeye basinca acilir / kapanir ---
  sheet.addEventListener('click', (e) => {
    const b = e.target.closest('.bilgi-btn');
    if(!b) return;
    const m = document.getElementById(b.getAttribute('aria-controls'));
    if(!m) return;
    const acik = b.getAttribute('aria-expanded') !== 'true';
    b.setAttribute('aria-expanded', acik ? 'true' : 'false');
    m.hidden = !acik;
  });

  // --- ilerlemeyi sifirla (iki adimli onay) ---
  const resetBtn = document.getElementById('resetBtn');
  let resetArmed = false, resetTimer = null;
  resetBtn.addEventListener('click', () => {
    if(!resetArmed){
      resetArmed = performance.now();
      resetBtn.classList.add('confirm');
      resetBtn.textContent = 'Emin misin? Dokun ve sıfırla';
      resetTimer = setTimeout(() => {
        resetArmed = false; resetBtn.classList.remove('confirm'); resetBtn.textContent = 'İlerlemeyi Sıfırla';
      }, 4000);
      return;
    }
    if(performance.now() - resetArmed < 700) return;     // cift dokunus onay sayilmaz: ikinci dokunus yaziyi okuduktan sonra
    clearTimeout(resetTimer);
    resetArmed = false;
    Store.del('ait_progress');
    Store.del('ait_suzul_bolge');   // Suzul bolge secimi (en yuksek / son bolge; ayri anahtar, js/atesBocegiOyun.js) ilerlemeyle sifirlanir
    window.AppProgress = varsayilanIlerleme();
    if(window.AppGold) window.AppGold.render();
    window.AppReset.forEach(fn => { try{ fn(); }catch(e){} });
    resetBtn.classList.remove('confirm');
    resetBtn.textContent = 'Sıfırlandı ✓';
    setTimeout(() => { resetBtn.textContent = 'İlerlemeyi Sıfırla'; }, 1600);
  });

  // --- ilerleme kaydi (oyun scriptleri bunu okur) ---
  // Acilista ve "Ilerlemeyi Sifirla"da AYNI baslangic nesnesi kullanilir.
  // KAYIT SURUMU: ait_progress.surum. Kaydin bicimi degisirse KAYIT_SURUM bir
  // artirilir ve gocEt() icine "s < N ise ..." adimi eklenir. Adimlar sirayla
  // calisir; eski kayit hicbir zaman silinmez, yalnizca tamamlanir/cevrilir.
  const KAYIT_SURUM = 3;
  function varsayilanIlerleme(){
    return { surum: KAYIT_SURUM, unlocked: 1, best: 0, gold: 0, kacisHearts: {}, ssAcik: 1, ssYildiz: {}, ssJoker: null, ssoAcik: 1, ssoYildiz: {},
             hediye: { kacis: {}, ss: {} }, atesBocegi: { rekor: 0, kosu: 0, gun: '', gunJeton: 0 } };
  }
  // Donen: { p: kayit, degisti: diske yeniden yazilmali mi }
  function gocEt(p){
    if(!p || typeof p !== 'object' || Array.isArray(p)) return { p: varsayilanIlerleme(), degisti: true };
    const s = (typeof p.surum === 'number' && p.surum >= 0) ? p.surum : 0;
    // Daha yeni bir surumun kaydi (eski uygulamaya geri donulduyse): dokunma.
    if(s > KAYIT_SURUM) return { p: p, degisti: false };
    let degisti = false;
    // 0 -> 1: surum alani yoktu. Eksik ya da bozuk alanlar varsayilanla
    // tamamlanir; mevcut gecerli degerlere dokunulmaz.
    if(s < 1){
      const v = varsayilanIlerleme();
      Object.keys(v).forEach(function(k){ if(p[k] === undefined) p[k] = v[k]; });
      if(typeof p.gold !== 'number' || !isFinite(p.gold)) p.gold = 0;
      if(!p.kacisHearts || typeof p.kacisHearts !== 'object') p.kacisHearts = {};
      if(!p.ssYildiz || typeof p.ssYildiz !== 'object') p.ssYildiz = {};
      if(!p.ssoYildiz || typeof p.ssoYildiz !== 'object') p.ssoYildiz = {};
      p.surum = 1;
      degisti = true;
    }
    // 1 -> 2: harita hediye kutulari (hediye.kacis / hediye.ss: { bolumNo: 1 }).
    // Eksik ya da bozuk alan tamamlanir, gecerli isaretler korunur. Ayrica eski
    // surumde Kacis 100 bolumdu ve unlocked 100'de tavan yapiyordu: 100. bolumu
    // gecmis oyuncuda yeni 101. bolum acilir.
    if(s < 2){
      const nesneMi = function(o){ return !!o && typeof o === 'object' && !Array.isArray(o); };
      if(!nesneMi(p.hediye)) p.hediye = {};
      if(!nesneMi(p.hediye.kacis)) p.hediye.kacis = {};
      if(!nesneMi(p.hediye.ss)) p.hediye.ss = {};
      // surum 1'de nesne olmayan (null / sayi / dizi) ilerleme alanlari da onarilir
      ['kacisHearts', 'ssYildiz', 'ssoYildiz'].forEach(function(a){ if(!nesneMi(p[a])) p[a] = {}; });
      if(p.unlocked === 100 && p.kacisHearts && p.kacisHearts[100] > 0) p.unlocked = 101;
      p.surum = 2;
      degisti = true;
    }
    // 2 -> 3: Ates Bocegi (rekor, bitirilen kosu, gun 'YYYY-AA-GG', o gun
    // odenen ham kosu jetonu). Nesne degilse varsayilan; nesneyse bozuk alt
    // alanlar tek tek onarilir, gecerli degerler ve taninmayan alanlar korunur.
    if(s < 3){
      const ab = p.atesBocegi;
      if(!ab || typeof ab !== 'object' || Array.isArray(ab)){
        p.atesBocegi = { rekor: 0, kosu: 0, gun: '', gunJeton: 0 };
      } else {
        ['rekor', 'kosu', 'gunJeton'].forEach(function(a){
          if(typeof ab[a] !== 'number' || !isFinite(ab[a]) || ab[a] < 0) ab[a] = 0;
        });
        if(typeof ab.gun !== 'string') ab.gun = '';
      }
      p.surum = 3;
      degisti = true;
    }
    return { p: p, degisti: degisti };
  }
  window.AppKayitGoc = { gocEt: gocEt, varsayilan: varsayilanIlerleme, surum: KAYIT_SURUM };
  (function(){
    const g = gocEt(Store.get('ait_progress', null));
    window.AppProgress = g.p;
    if(g.degisti) Store.set('ait_progress', window.AppProgress);
  })();

  // --- ortak altin cuzdani (tum oyunlar ayni keseyi kullanir) ---
  window.CoinSVG = function(filled){
    return '<img src="img/jeton.webp" alt="" class="app-coin" style="opacity:' + (filled ? 1 : .28) + '">';
};
  // Jeton kutulari. Miktar degisince sayi akarak guncellenir ve GORUNEN ekranin
  // kutusunun altinda yuzen bir +N / -N yazisi cikar (yalnizca transform/opacity).
  const GOLD_PILLS = ['goldPillHome','goldPillMap','goldPillMode','goldPillOzel','goldPillBoards','goldPill2048','goldPillTempo',
    'goldPillLevel','goldPillSsMode','goldPillSsHarita','goldPillSsOyun','goldPillSsoHarita','goldPillSsoOyun','goldPillMarket','goldPillAtes','goldPillGunluk'];
  let goldGorunen = null, goldRaf = 0, goldHedef = 0;
  function goldYaz(deger){
    GOLD_PILLS.forEach(id => {
      const el = document.getElementById(id);
      if(!el) return;
      let sp = el.querySelector('span');
      if(!sp){ el.innerHTML = window.CoinSVG(true) + '<span></span>'; sp = el.querySelector('span'); }
      sp.textContent = deger;
    });
  }
  function goldUcan(fark){
    if(hafifMi() || !fark) return;
    // sahnedeki (gorunen) ekranin jeton kutusu
    const kutu = GOLD_PILLS.map(id => document.getElementById(id)).find(el => {
      const ekran = el && el.closest('.app-screen');
      return ekran && !ekran.classList.contains('offstage') && ekran.style.transform !== 'translateX(100%)' && ekran.style.transform !== 'translateX(-100%)';
    });
    if(!kutu) return;
    const ekran = kutu.closest('.app-screen');
    const k = kutu.getBoundingClientRect(), e = ekran.getBoundingClientRect();
    const y = document.createElement('div');
    y.className = 'jeton-ucan ' + (fark > 0 ? 'arti' : 'eksi');
    y.textContent = (fark > 0 ? '+' : '−') + Math.abs(fark);
    y.style.right = Math.max(8, e.right - k.right + 6) + 'px';
    y.style.top = (k.bottom - e.top + 2) + 'px';
    ekran.appendChild(y);
    setTimeout(() => y.remove(), 1100);
    kutu.classList.remove('zipla'); void kutu.offsetWidth; kutu.classList.add('zipla');
  }
  window.AppGold = {
    get(){ return window.AppProgress.gold || 0; },
    add(n){
      window.AppProgress.gold = (window.AppProgress.gold || 0) + n;
      window.AppSaveProgress({ gold: window.AppProgress.gold });
      window.AppGold.render();
      return window.AppProgress.gold;
    },
    harca(n){
      if(n < 0) return false;
      if((window.AppProgress.gold || 0) < n) return false;
      window.AppProgress.gold -= n;
      window.AppSaveProgress({ gold: window.AppProgress.gold });
      window.AppGold.render();
      return true;
    },
    render(){
      const hedef = window.AppGold.get();
      if(goldGorunen === null || hafifMi()){ goldGorunen = hedef; goldYaz(hedef); return; }
      if(hedef === goldGorunen && !goldRaf){ goldYaz(hedef); return; }
      const bas = goldGorunen, fark = hedef - (goldRaf ? goldHedef : goldGorunen);
      goldHedef = hedef;
      goldUcan(fark);
      cancelAnimationFrame(goldRaf);
      const t0 = performance.now(), sure = Math.min(700, 260 + Math.abs(hedef - bas) * 0.6);
      (function adim(simdi){
        const t = Math.min(1, (simdi - t0) / sure);
        goldGorunen = Math.round(bas + (hedef - bas) * (1 - Math.pow(1 - t, 3)));
        goldYaz(goldGorunen);
        goldRaf = t < 1 ? requestAnimationFrame(adim) : 0;
      })(t0);
    }
  };
  window.AppSaveProgress = function(patch){
    Object.assign(window.AppProgress, patch);
    Store.set('ait_progress', window.AppProgress);
  };
  setTimeout(function(){ if(window.AppGold) window.AppGold.render(); }, 0);

  // --- harita hediye kutulari (Kacis + Su Sirala NORMAL modlari) ---
  // Saf kurallar; tools/hediyeTest.js bu blogu keserek dener (DOM/global yok).
  // HEDIYE-BASI
  // Odul takvimi (oyun basina, TEK yer): bolum no -> jeton. Toplam 5200.
  const HEDIYE_TAKVIM = { 20: 300, 40: 300, 60: 300, 80: 300, 100: 1000, 150: 1000, 200: 1000, 250: 1000 };
  // "Gecilmis": Kacis -> kacisHearts[n] > 0 ('o' onekli ozel anahtarlar ayri)
  // YA DA unlocked > n (bolum 0 kalple bitebilir: unlocked artar, kalp yazilmaz),
  // Su Sirala -> ssYildiz[n] > 0. Boylece eski kayitlarda geriye donuk acilir.
  function hediyeDurum(p, oyun, bolum){
    if(oyun !== 'kacis' && oyun !== 'ss') return 'yok';
    if(!Object.prototype.hasOwnProperty.call(HEDIYE_TAKVIM, bolum)) return 'yok';
    const h = p && p.hediye && p.hediye[oyun];
    if(!h || typeof h !== 'object' || Array.isArray(h)) return 'yok';   // taninmayan (daha yeni) bicim: dokunma
    if(h[bolum]) return 'alindi';
    const kayit = oyun === 'kacis' ? p.kacisHearts : p.ssYildiz;
    if(kayit && kayit[bolum] > 0) return 'al';
    if(oyun === 'kacis' && typeof p.unlocked === 'number' && isFinite(p.unlocked) && p.unlocked > Number(bolum)) return 'al';
    return 'kilitli';
  }
  // Isareti p'ye koyar ve verilecek miktari dondurur (0 = verilmedi).
  // Jetonu cagiran ekler; ikinci cagri 'alindi' gordugu icin 0 doner.
  function hediyeAl(p, oyun, bolum){
    if(hediyeDurum(p, oyun, bolum) !== 'al') return 0;
    p.hediye[oyun][bolum] = 1;
    return HEDIYE_TAKVIM[bolum];
  }
  // HEDIYE-SONU
  // Yazim sirasi: isaret once bellekteki AppProgress'e konur, sonra AppGold.add
  // altini ekleyip AppSaveProgress ile AYNI nesneyi tek Store.set'te yazar.
  // Isaret ile jeton ayni yazimda diske gider: "jeton verildi, isaret yok"
  // (cift odul) ya da tersi bir ara durum olusmaz.
  window.AppHediye = {
    takvim: HEDIYE_TAKVIM,
    durum(oyun, bolum){ return hediyeDurum(window.AppProgress, oyun, bolum); },
    al(oyun, bolum){
      const miktar = hediyeAl(window.AppProgress, oyun, bolum);
      if(miktar > 0) window.AppGold.add(miktar);
      return miktar;
    },
    // Harita icin hazir kutu elemani (iki oyun ayni gorunumu kullanir).
    // Takvim disi bolumde null. Konumu (style.left/top) cagiran verir.
    kutu(oyun, bolum){
      const ilk = hediyeDurum(window.AppProgress, oyun, bolum);
      if(ilk === 'yok') return null;
      const k = document.createElement('div');
      k.setAttribute('role', 'button');
      k.tabIndex = 0;
      k.innerHTML = '<span class="hediye-ikon" aria-hidden="true"><span class="hediye-kapak"><span class="hediye-fiyonk"></span></span><span class="hediye-govde"></span></span>';
      const miktar = HEDIYE_TAKVIM[bolum];
      function yaz(d){
        k.className = 'hediye-kutu hediye-' + d;
        const ek = d === 'al' ? 'al' : d === 'alindi' ? 'alındı' : bolum + '. bölümü geçince açılır';
        k.setAttribute('aria-label', bolum + '. bölüm hediyesi: ' + miktar + ' jeton — ' + ek);
        if(d === 'al') k.removeAttribute('aria-disabled'); else k.setAttribute('aria-disabled', 'true');
      }
      function dokun(e){
        e.preventDefault();
        e.stopPropagation();   // alttaki dugum/harita tiklamasi bolum baslatmasin
        const d = hediyeDurum(window.AppProgress, oyun, bolum);
        if(d === 'al'){
          if(window.AppHediye.al(oyun, bolum) > 0){
            yaz('alindi');
            k.classList.add('hediye-acildi');
            window.AppFX.olay('odul');
          }
        } else if(d === 'kilitli'){
          k.classList.remove('hediye-salla'); void k.offsetWidth; k.classList.add('hediye-salla');
          window.AppFX.vibrate(12);
        }
      }
      k.addEventListener('click', dokun);
      k.addEventListener('keydown', function(e){ if(e.key === 'Enter' || e.key === ' ') dokun(e); });
      yaz(ilk);
      return k;
    }
  };

// --- GEÇİCİ: masaüstü kaydırma yardımcısı ---
(() => {
  const kaydir = document.querySelector('.games-scroll');
  if (!kaydir) { console.warn('.games-scroll bulunamadi'); return; }

  // Bir kart + aradaki boşluk kadar kaydır
  const adim = () => {
    const kart = kaydir.firstElementChild;
    if (!kart) return 200;
    const bosluk = parseFloat(getComputedStyle(kaydir).gap) || 0;
    return kart.getBoundingClientRect().width + bosluk;
  };

  // Fare tekerleği -> yatay kaydırma
  kaydir.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
      e.preventDefault();
      kaydir.scrollBy({ left: Math.sign(e.deltaY) * adim(), behavior: 'smooth' });
    }
  }, { passive: false });

  // Sağ / sol ok tuşları — yalnızca ana ekran sahnedeyken ve ayarlar kapalıyken
  document.addEventListener('keydown', (e) => {
    if (aktifEkran !== 'home' || sheet.classList.contains('show')) return;
    if (e.key === 'ArrowRight') kaydir.scrollBy({ left:  adim(), behavior: 'smooth' });
    if (e.key === 'ArrowLeft')  kaydir.scrollBy({ left: -adim(), behavior: 'smooth' });
  });
})();

// --- GİRİŞ KARTI: her oyun ilk açıldığında amaç + temel kural (docs/GORSEL-DIL.md bölüm 10) ---
// Oyunun giriş ekranına (tahta / mod seçimi, Tempo, Süzül) İLK girişte bir kez kendiliğinden açılır; "Başla", kartın dışına dokunuş,
// Esc / Enter / boşluk kapatır. Tekrar: üst çubuktaki "?" düğmesi (Süzül'de ayrıca duraklat menüsündeki "Nasıl oynanır").
// Görülen kartlar YENİ anahtar 'ait_giris' ({ "2048": 1, ... }); mevcut kayıtlara dokunmaz. Kart oyunun ekranına eklenir: rengi
// ekranın --vurgu'su. Yalnız transform / opacity; hafif kip ve azaltılmış harekette anında. Otomasyon altında (webdriver /
// HeadlessChrome) kendiliğinden açılmaz (testler belirlenimci); ?giris=1 zorlar. Oyun yüklemesini / geçişi beklemez, onlarla yarışmaz:
// ekran yerine oturduktan sonra (geçiş süresi kadar) ve hâlâ o ekrandaysa açılır.
(() => {
  const ANAHTAR = 'ait_giris';
  const IKON = {
    '2048': '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2" fill="currentColor" fill-opacity=".35"/>',
    kacis: '<path d="M4 20v-6a4 4 0 0 1 4-4h8a4 4 0 0 0 4-4V3"/><circle cx="20" cy="3" r=".6" fill="currentColor"/>',
    tempo: '<rect x="3" y="13" width="6" height="6" rx="1.4"/><rect x="9" y="13" width="6" height="6" rx="1.4"/><rect x="9" y="7" width="6" height="6" rx="1.4"/><rect x="15" y="13" width="6" height="6" rx="1.4" fill="currentColor" fill-opacity=".35"/>',
    sirala: '<path d="M9 3h6"/><path d="M10 3v4.5L7.5 11v8.5A1.5 1.5 0 0 0 9 21h6a1.5 1.5 0 0 0 1.5-1.5V11L14 7.5V3"/><path d="M7.5 15h9" /><path d="M7.5 15h9v4.5A1.5 1.5 0 0 1 15 21H9a1.5 1.5 0 0 1-1.5-1.5z" fill="currentColor" fill-opacity=".35" stroke="none"/>',
    ates: '<circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6 18 18M6 18l1.4-1.4M16.6 7.4 18 6" stroke-opacity=".55"/>'
  };
  // Metinler oyunların gerçek kuralından (kaynak satırları docs/GORSEL-DIL.md bölüm 10'da).
  const KART = {
    '2048':  { ekran: 'boards2048', ad: 'Hedef 2048', metin: 'Kaydır, aynı sayılar birleşsin. Tahtanın hedef karosuna ulaşınca sıradaki tahta açılır; hamle kalmayınca oyun biter.' },
    kacis:   { ekran: 'kacisMode', ad: 'Kaçış?', metin: 'Bir yılana dokun, baktığı yöne kayar. Yeşil yılanı tahtadan çıkar; önü kapalı yılana dokunmak kalp götürür.' },
    tempo:   { ekran: 'tempo', ad: 'Tempo Küp', metin: 'Parçaları tahtaya sürükle; dolan satır ve sütunlar silinir. Üst üste sildikçe çarpan büyür, parça sığmayınca oyun biter.' },
    sirala:  { ekran: 'ssMod', ad: 'Sırala Dur', metin: 'Bir şişeye, sonra dökeceğin şişeye dokun. Renk yalnız aynı renge ya da boş şişeye akar; her rengi tek şişede topla.' },
    ates:    { ekran: 'ates', ad: 'Karanlıkta Süzül', metin: 'Basılı tut, yüksel; bırak, süzül. Yoldaki ışıkları topla; ışığın biterse ya da yere değersen koşu biter.' }
  };
  const EKRAN_ID = { boards2048: 'screen-2048-boards', kacisMode: 'screen-kacis-mode', tempo: 'screen-tempo', ssMod: 'screen-susirala-mode', ates: 'screen-ates' };
  const ekranOyun = {}; Object.keys(KART).forEach(k => { ekranOyun[KART[k].ekran] = k; });
  const nav = navigator;
  const otomasyon = !!nav.webdriver || /HeadlessChrome/.test(String(nav.userAgent || ''));
  const zorla = /[?&]giris=1(&|$)/.test(String(location.search || ''));
  function gorulen(){ try{ return JSON.parse(localStorage.getItem(ANAHTAR)) || {}; }catch(e){ return {}; } }
  function gorulduYap(oyun){ try{ const g = gorulen(); g[oyun] = 1; localStorage.setItem(ANAHTAR, JSON.stringify(g)); }catch(e){ /* depolama kapali: her girişte açılmaz, oturumda bir */ } }
  const oturumdaGoruldu = {};
  let acik = null;   // { ortu, oyun, onceOdak }

  function kapat(){
    if(!acik) return;
    const a = acik; acik = null;
    window.removeEventListener('keydown', tus, true);
    a.ortu.classList.remove('acik');
    const kaldir = () => { if(a.ortu.parentNode) a.ortu.parentNode.removeChild(a.ortu); };
    if(hareketsiz()) kaldir(); else setTimeout(kaldir, 220);
    if(a.onceOdak && a.onceOdak.focus && document.contains(a.onceOdak)) try{ a.onceOdak.focus({ preventScroll:true }); }catch(e){}
  }
  function hareketsiz(){
    return document.documentElement.getAttribute('data-hafif') === '1' || !!document.querySelector('.phone.reduced-motion') ||
      !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }
  // Kart açıkken tuşlar oyuna geçmez (Süzül boşlukla koşuya başlar, 2048 oklarla kayar). Tab kartın tek düğmesinde kalır (odak tuzağı).
  function tus(e){
    if(!acik) return;
    e.stopPropagation();
    if(e.key === 'Tab'){ e.preventDefault(); const d = acik.ortu.querySelector('.giris-basla'); if(d) try{ d.focus({ preventScroll:true }); }catch(x){} return; }
    if(e.key === 'Escape' || e.key === 'Enter' || e.key === ' ' || e.code === 'Space'){ e.preventDefault(); kapat(); }
  }
  function goster(oyun){
    const k = KART[oyun], ekran = k && document.getElementById(EKRAN_ID[k.ekran]);
    if(!ekran) return false;
    kapat();
    const ortu = document.createElement('div');
    ortu.className = 'giris-ortu';
    ortu.setAttribute('role', 'dialog'); ortu.setAttribute('aria-modal', 'true'); ortu.setAttribute('aria-labelledby', 'girisBaslik');
    ortu.innerHTML = '<div class="giris-kart">' +
      '<div class="giris-ikon" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + IKON[oyun] + '</svg></div>' +
      '<div class="giris-ust">Nasıl oynanır</div>' +
      '<h3 class="giris-baslik" id="girisBaslik"></h3>' +
      '<p class="giris-metin"></p>' +
      '<button type="button" class="giris-basla birincil">Başla</button></div>';
    ortu.querySelector('.giris-baslik').textContent = k.ad;
    ortu.querySelector('.giris-metin').textContent = k.metin;
    // dokunuş kartın altına (oyun alanına) geçmez; kartın dışına dokunmak da kapatır
    ortu.addEventListener('pointerdown', e => { e.stopPropagation(); });
    ortu.addEventListener('click', e => { e.stopPropagation(); if(e.target === ortu || e.target.closest('.giris-basla')) kapat(); });
    ekran.appendChild(ortu);
    acik = { ortu, oyun, onceOdak: document.activeElement };
    window.addEventListener('keydown', tus, true);
    gorulduYap(oyun); oturumdaGoruldu[oyun] = 1;
    void ortu.offsetWidth;   // açılış geçişi (opacity / transform) ilk karede başlasın
    ortu.classList.add('acik');
    try{ ortu.querySelector('.giris-basla').focus({ preventScroll:true }); }catch(e){}
    return true;
  }
  // "?" düğmesi: giriş ekranının üst çubuğunda, geri düğmesinin yanında (44 px, ortak geri düğmesi bileşeni). Süzül'de yok:
  // ortadaki uzun başlıkla 360 px'te çakışır; orada duraklat menüsündeki "Nasıl oynanır" kullanılır.
  Object.keys(KART).filter(oyun => oyun !== 'ates').forEach(oyun => {
    const ekran = document.getElementById(EKRAN_ID[KART[oyun].ekran]), bar = ekran && ekran.querySelector('.kc-topbar');
    if(!bar) return;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'back-btn giris-yardim'; b.setAttribute('aria-label', 'Nasıl oynanır');
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.2 9a2.9 2.9 0 0 1 5.6 1c0 2-2.8 2.4-2.8 4"/><circle cx="12" cy="18" r=".7" fill="currentColor"/></svg>';
    b.addEventListener('click', () => goster(oyun));
    bar.appendChild(b);
  });
  // Süzül duraklat menüsü: "Nasıl oynanır" (kart menünün üstünde açılır; kapanınca oyun duraklatılmış kalır)
  const nasil = document.getElementById('abNasil');
  if(nasil) nasil.addEventListener('click', () => goster('ates'));
  let bekleId = 0;
  window.addEventListener('appekran', (e) => {
    clearTimeout(bekleId); bekleId = 0;
    const ekranAdi = e && e.detail && e.detail.ekran;
    if(acik && KART[acik.oyun].ekran !== ekranAdi) kapat();   // geri tuşu / başka ekran: kart onunla gider
    const oyun = ekranOyun[ekranAdi];
    if(!oyun || (otomasyon && !zorla) || oturumdaGoruldu[oyun] || gorulen()[oyun]) return;
    bekleId = setTimeout(() => {
      bekleId = 0;
      if(!window.AppEkran || window.AppEkran.aktif() !== ekranAdi || document.hidden) return;
      // Süzül: oyuncu 480 ms içinde dokunup koşuyu başlattıysa kart koşunun üstüne açılmaz (başlangıç katmanı artık yok); sonraki girişte gelir
      if(oyun === 'ates'){ const ip = document.getElementById('abIpucu'); if(ip && !ip.classList.contains('show')) return; }
      goster(oyun);
    }, hareketsiz() ? 60 : 480);
  });
  window.AppGiris = { goster, kapat, acikMi: () => !!acik, KART };
})();
