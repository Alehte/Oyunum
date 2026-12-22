# Performans kuralları ve bütçeler

Oyun yüksek grafikli değil; düşük seviye telefonda akıcılığı bozan şey neredeyse her zaman gereksiz çizim, stil ve
yerleşim (layout) maliyetidir. Bu dosya yeni kodun uyması gereken kalıcı kuralları, ölçülmüş bütçeleri ve ölçüm
araçlarını anlatır. Kurallar `tools/perfTest.js` ile denetlenir; her sürümde diğer testlerle birlikte çalıştırılır.

Kural dışı kalan eski kod `tools/perfTest.js` içinde adıyla ve gerekçesiyle "bilinen istisna" olarak listelidir.
Liste büyütülmez; yeni kod istisna eklemez.

## 1. Kurallar

1. **Animasyon yalnız `transform` ve `opacity` ile.** `@keyframes` içinde `top/left/right/bottom/width/height/margin/
   padding/inset/font-size` yok. Yerleşim özelliğine `transition` yok (bilinen istisnalar: ayarlar paneli `.sheet`,
   Sırala Dur dökme şeridi `.ss-akis`). Sonsuz (`infinite`) animasyon yalnız transform/opacity; parlama artışı gibi
   `box-shadow`/`filter` değişimi gerekiyorsa sabit gölgeli bir sözde öğenin `opacity`'si canlandırılır
   (örnek: `.bd-tile.center::before`, `bdBreatheHale`).
2. **Okuma ve yazma karışmaz (layout thrash yok).** Döngüde `offsetLeft/Width`, `getBoundingClientRect`,
   `clientWidth` okuyup hemen DOM'a yazma yok: geometri işin başında tek geçişte okunur (örnek: `tempoKup.js hucreGeo`).
   Animasyonu baştan başlatmak için `void el.offsetWidth` yerine Web Animations (`el.animate(...)`) ya da sınıfı iki kare
   sonra yeniden ekleme.
3. **`will-change` yalnız gerçekten canlanan, kısa ömürlü öğede.** Kalıcı ve çok sayıdaki öğede (`.tp-cell`,
   `.kc-snake`, `.mk-kart`, `.app-screen`, `.bd-tile`) yok. Tarayıcı transform geçişi süresince katmanı kendisi açar.
   Ölçülmüş tek istisna 2048 `.tile` (`will-change:translate`): her hamlede tahtadaki karoların çoğu kayar; kalıcı
   katman kaldırılınca her hamlede katman açılıp kapanıyor, raster süresi ~3 katına çıkıyordu (h2048-10, 4x yazılım:
   ~258 → ~849 ms). Kural "önce ölç": bir öğeyi katmandan çıkarmak da ölçümle doğrulanır.
4. **DOM bütçesi ve yerinde güncelleme.** Görünen ekranın alt ağacı en çok **2000 öğe**, belgenin tamamı en çok
   **8000 öğe** (ölçüm: bölüm 3; bilinen istisna: Kaçış özel bölüm ızgarası). Liste/ızgara her eylemde `innerHTML` ile baştan kurulmaz; yalnız değişen düğüm
   güncellenir ya da taşınır (örnek: `marketEkran.js kartlariYerlestir`, `hedef2048.js render`); ekranda
   görünmeyen pahalı parçalar görünmeye yaklaşınca kurulur (market önizlemeleri: `IntersectionObserver`). Uzun listelerde
   `content-visibility:auto` + `contain-intrinsic-size` (`.mk-izgara .mk-kart`). Sahne dışındaki ekranlar
   `content-visibility:hidden` ile stil/yerleşim ağacından çıkar (`.app-screen.offstage`); büyük ve nadir açılan
   yapılar ancak gerektiğinde kurulur (Kaçış özel bölüm ızgarası).
   **Kaçış yılan bütçesi: yılan katmanı en çok 1200 DOM öğesi** (`kacis.js KC_YILAN_BUTCE`) **ve en çok 1400 çizilen öğe**
   (`KC_CIZIM_BUTCE`, `<use>` gölge ağaçları dahil). İkisinden biri aşılırsa ayrıntı seviyesi bölüm başına otomatik düşer:
   önce desen (`orta`), sonra göz ayrıntısı (`sade`, yalın çizim); hafif kipte en az `orta`. Kafa / göz / kuyruk
   paylaşılan `<defs>` + `<use>` (docs/GORSEL-DIL.md bölüm 13).
   Ölçüm (bölüm girişi, 6x): süre DOM öğesiyle değil **çizilen öğeyle** orantılı. `<use>` DOM'u yarıya indirir ama her örnek
   gölge ağacında kopyalandığı için giriş süresini kısaltmaz (satır içi çizimle aynı ya da biraz hızlı). Bölüm 40 tam ayrıntı
   (1244 çizilen öğe) ~190 ms, eski çizim ~100 ms; sade (393) ~140 ms.
   **Giriş hedefi (6x):** eski çizimin en fazla 2 katı **ve** en fazla 250 ms. Izgara tek desene inince (aşağıda) yeniden
   ölçüldü, tam ayrıntıda: bölüm 40 (1244 öğe) 228 ms / eski 122; bölüm 48 (1382) 207 ms / eski 133, en kötü tekrar 245;
   bölüm 56 (1612) 253 ms (tutmuyor). Çizim bütçesi 1400: tutan en yüksek ölçülen değerin üstü, tutmayanın altı. Seviye
   sırası tam > orta > sade; orta tam'a göre yalnız ikincil desenleri düşürür (çizim öğesi ~%4 az), asıl kazanç sade'de.
   Dağılım (varsayılan görünüm, normal kip, 250 bölüm): tam 57, orta 6, sade 187; ilk sade bölüm 52 (68 yılan).
   Doğrulama: `node tools/yilanButceTest.js` (her bölüm x görünüm x hafif kip hesabı + en büyük bölümlerde gerçek DOM).
   **Kaçış tahtası:** ızgara tek SVG deseni (`.kc-izgara`, `kcIzgaraCiz`), dokunma tek dinleyici + hücre hesabı
   (`kcDokunulan`; eski hücre div'leriyle aynı alan, `tools/kacisDokunmaTest.js`). Hücre ölçüsü `kcAdim`ten okunur, zorunlu
   yerleşim yok. Eskiden bölüm 246'da 1050 `.kc-cell-bg` + 432 `.kc-snake` (~1500 öğe) vardı; görünen ekran 2525 → 1033.
5. **Kalıtılan değişkeni geniş kapsayıcıya yazma.** Tema değişkeni gibi sık değişen bir CSS özel özelliği `.phone` ya da
   `body`'ye yazılırsa bütün alt ağaç yeniden hesaplanır. Yalnız kullanan öğeye yaz; gerekiyorsa `@property ...
   {inherits:false}` ile kalıtımsız kaydet ve kullanan sözde öğede `--x:inherit` al (`--tema-ton`).
6. **Canvas:** `shadowBlur` yasak. `ctx.filter` ve CSS `filter`/`backdrop-filter` yalnız küçük, durağan alanda ve hafif
   modda hiç. `devicePixelRatio` her zaman `Kalite.dprTavan()` ile sınırlanır (normal 2, hafif 1). Statik
   katmanlar (arka plan, sprite) bir kez çizilip önbellekte tutulur; kare başına tam ekran dolgu/blit sayısı en az
   tutulur ve yeni tam ekran geçiş eklenmez. Büyük önbellek tuvali kare başına ölçeksiz (1:1) ve tam cihaz pikseline
   hizalı kopyalanır: ölçekli ya da alt piksel konumlu tam ekran `drawImage` yazılım canvas'ta en pahalı işlemdir
   (Süzül paralaks katmanları: karenin yarısı). Tam ekran radyal gradyan dolgusu da pahalıdır (~%20); tekrarlama.
7. **Kare başına bellek ayırma yok.** Kare döngüsünde nesne/dizi/closure/`createRadialGradient` üretilmez; parçacıklar
   önceden ayrılmış havuzdan (`Float32Array`) gelir; `Array.filter/map` yerine yerinde döngü.
8. **Her efekt Kalite API'sine uyar.** Parçacık/konfeti sayısı `Kalite.parcacikSayisi(taban)` / `Kalite.parcacikTut(i,
   taban)`, sarsma/konfeti/bulanıklık `Kalite.efektAcikMi('titreme'|'konfeti'|'blur')`. Rastgele sayılar her modda
   aynı sayıda ve sırada çekilir, yalnız düğüm üretimi atlanır: `Math.random` oyun üreteçleriyle (Tempo parçaları,
   2048 karoları, market kutusu) ortaktır; hafif mod oyun sırasını değiştirmemeli. Yeni efekt dosyaları (`js/*efekt*.js`)
   `tools/perfTest.js` tarafından buna göre denetlenir.
9. **Tek rAF döngüsü (oyun başına), ekran dışında ve arka planda durur.** Oyun ekranı `offstage` olunca ve
   `visibilitychange` (gizli) olunca döngü durur; `setInterval` yalnız ekran açıkken (market sayacı).
   Sahne dışı ekranın sonsuz CSS animasyonları `js/core.js` `ekranUyut` ile duraklatılır (content-visibility:hidden altında CSS
   `animation-play-state` işlenmez), ekran geri gelince sürer. İstisna: gizli FPS göstergesi (`js/fpsGosterge.js`) yalnız açıkken
   kendi rAF döngüsünü çalıştırır.
   İstisna: `js/kalite.js` sessiz otomatik koruma için tek kısa rAF döngüsü çalıştırabilir (bölüm 2): yalnız oyuncu etkinken
   (dokunma / tuş, `Kalite.olc()`, Süzül'ün `Kalite.nabiz()`'i) başlar, 4 sn etkinlik yoksa ve sayfa gizlenince durur; kare başına
   yalnız birkaç sayı günceller (bellek ayırmaz, DOM'a dokunmaz). Bayrak açıksa, kullanıcı anahtarı bu oturumda kapattıysa ya da
   otomasyon altında hiç çalışmaz.
   İstisna: `js/efekt.js` yalnız efekt sürerken (konfeti/patlama 1-2 sn, sayaç) kendi rAF döngüsünü çalıştırır; son parçacık
   bitince döngü durur ve tuval gizlenir, sayfa gizlenince her şey hemen biter. Oyunun hesap döngüsüne bağlı değildir.
10. **Hafif modda oyun aynıdır.** Kurallar, skor, üretim, adalet, ödül ve kayıt bayrağa bağlı değildir; yalnız
    çizim değişir. Seçim `localStorage` içinde ayrı anahtardadır (`ait_efekt`), ilerleme/market kaydına girmez.

11. **Önce geçiş, sonra ağır iş.** Ekran açan dokunuşta tahta / tuval / vitrin kurulumu `slideForward`'dan ÖNCE yapılmaz:
    `AppEkran.sonra(ekran, fn)` geçişin ilk karelerinden sonra çalıştırır (Kaçış? bölümü, Süzül, Market). O arada içerik gizli ve
    dokunulmazdır (`.bekle`); ekrandan çıkıldıysa `fn` çalışmaz. Ölçüm: `perfOlc --sahne gecis-sure` (dokunuştan ilk kareye).
12. **Uzun haritalar dilimlidir.** Yol ve düğümler `Gecis.dilimler` ile onar düğümlük `.kt-dilim` kutularında
    (`content-visibility:auto`); görünmeyen dilim çizilmez ve canlanmaz. Görünümü belirleyen durum (imza) aynıysa harita yeniden kurulmaz.

## 2. "Efektleri azalt" (hafif mod, `js/kalite.js`)

Eski üç seviyeli (Yüksek / Orta / Düşük / Otomatik) kalite menüsü, ayrı "Animasyonları azalt" ve "Ekran sallama" anahtarları
kaldırıldı (SURUM 43). Yerine **tek merkezi bayrak**: `html[data-hafif="1"]`.

| Bayrak | Ne değişir |
|---|---|
| kapalı | normal görünüm; bu modun hiçbir CSS kuralı uygulanmaz. Canvas DPR tavanı 2, parçacık tam. |
| açık | `backdrop-filter` / blur ve ağır `filter` kalkar (düz yarı saydam zemin), büyük gölgeler sadeleşir, sonsuz dekor animasyonları durur, yağmur / süzülme / parçacık efektleri ve ekran sallama kapanır (titreme yerine tek parlama), geçişler kısalır. Parçacık %30, canvas DPR tavanı 1. |

- **Kaynaklar** (öncelik sırasıyla): (1) Ayarlar > "Efektleri azalt" anahtarı (`Kalite.ayarla`), (2) sessiz otomatik koruma
  bir kez açtıysa, (3) `prefers-reduced-motion` açıksa baştan açık. Eski `.phone.reduced-motion` sınıfı aynı bayraktan türer
  (`js/core.js applyMotion`); oyun kodlarının ve CSS'in bu sınıfa bakan kuralları bu modun parçasıdır, ayrı ayar yoktur.
  `Kalite.seviye()` bayrağın efekt tablolarındaki adını verir (`'yuksek'` / `'dusuk'`).
- **Kayıt:** `ait_efekt` = `{ v:1, elle: true|false|null, oto: bool }` (ayrı anahtar, ilerleme / market kaydına girmez; bozuk
  değer yok sayılır). Eski kayıtlar yeni anahtar yokken bir kez taşınır, eski anahtarlar silinmez: `ait_kalite` elle Düşük /
  Orta ve `ait_settings.reducedMotion` → elle açık; eski otomatik seçimin düşürdüğü cihaz (`oto: orta|dusuk`) → `oto`.
  `ait_sallama` artık okunmaz.
- **Sessiz otomatik koruma** (sabitler `js/kalite.js` `KORU`): kare süresi `requestAnimationFrame` ile ölçülür, yalnız oyuncu
  etkinken (dokunma / tuş, `Kalite.olc()`, Süzül döngüsünün `Kalite.nabiz()`'i); 4 sn etkinlik yoksa ölçüm durur. Sayfa gizliyken,
  reklam açıkken (`Reklam.acikMi()`) ve ekran / panel geçişinden sonraki 700 ms ölçülmez (`appekran` olayı, `Kalite.bekle()`);
  250 ms'den uzun kopukluk seriyi sıfırlar. 1 sn'lik dilimde karelerin en az %75'i **24 ms**'yi aşıyorsa (ya da dilimde 8'den
  az kare varsa) dilim yavaş; **5 ardışık yavaş dilim** → bayrak açılır, kaydedilir (`oto:true`), ölçüm biter. Arayüzde
  gösterilmez, bildirim yok; oturum içinde geri kapanmaz (salınım yok). Kare başına bellek ayrılmaz.
  Kullanıcı anahtarı kendisi **kapatırsa** (`elle:false`) otomatik koruma o oturumda devreye girmez; sonraki oturumda yeniden
  ölçer, açarsa `elle:null, oto:true` yazar. Otomasyon altında (WebDriver / HeadlessChrome) ölçüm yapılmaz.
  Bilinen sınır: 30 Hz'e kilitli ekran (pil tasarrufu) kareleri 33 ms olduğu için oyun sırasında bayrağı açabilir; bu
  durumda yalnız efektler sadeleşir, oyun aynıdır.
- **Doğrulama:** `tools/perfTest.js` (sahte saatli akış: eşik, seri, kopukluk, reklam, geçiş, elle kapatma, kayıt göçü) ve
  `tools/kaliteTest.js` (headless Chrome, `Emulation.setCPUThrottlingRate`, yazılım canvas Süzül). Ölçüm (geliştirme makinesi,
  i5-7200U): 1x kare ortancası 16,7 ms, %2-5'i eşik üstü, açılmaz; 4x 50 ms → ~6 sn'de açılır; 6x 100-170 ms → ~6 sn'de
  açılır; açıldıktan sonra 6x ve 1x'te geri kapanmaz; elle kapatınca aynı oturumda 6x'te açılmaz; yeni oturumda yeniden açılır.
- **API:** `Kalite.hafif()`, `ayarla(bool)`, `elle()`, `seviye()`, `parcacikSayisi(taban)`, `parcacikTut(i, taban)`,
  `efektAcikMi(ad)`, `dprTavan()`, `dpr()`, `abone(fn)` (dönüş: aboneliği bırak), `olc()`, `nabiz()`, `bekle(ms)`; ayrıca
  `window` üzerinde `kalitedegisti` olayı (`detail: { hafif, seviye, onceki }`). Test kancaları: `_KORU`, `_durum()`.

### Ortak efektler (`js/efekt.js`, Faz 2)

- Tek tam ekran tuval (`.efekt-tuval`, `.phone` içinde, `pointer-events:none`), yalnız efekt varken görünür. Parçacık havuzu
  `Float32Array` (120 parçacık, bir kez ayrılır); aynı anda canlı parçacık üst sınırı normal 120, hafif 20
  (istenen adet önce `Kalite.parcacikSayisi`). DPR `Kalite.dprTavan()`. Yalnız önceki karede boyanan alan silinir.
- Kendi rastgele üreteci (xorshift32): `Math.random` hiç çağrılmaz, oyun sırası (Tempo parçaları, 2048 karoları) değişmez.
- Titreme Web Animations ile yalnız `transform` (translate); oyunun dokunma ölçüsü aldığı öğeye verilmez (Tempo: skor
  çubuğu, Süzül: tuval, 2048: tahta kapsayıcısı). Hafif modda titreme yerine tek parlama, konfeti az ve kısa,
  sayaç anında. Denetim: `tools/efektTest.js`.
- **His (sallama + parlama, `Efekt.his(seviye, el, o)`, seviye 0-6):** tablo tek yerde (`js/efekt.js` `HIS`; olay -> seviye
  `HIS_OLAY`). Genlik 390 px genişlik için verilir, ekran genişliğine göre 0,8-1,6 kat ölçeklenir; sönümlü salınım, seviye 6'da
  yön kayması + %1,5 ölçek vuruşu. Sallama Web Animations ile yalnız `transform`, yalnız görsel kapsayıcıya (2048: `.board-wrap`;
  girdi ölçüsü ekran öğesinden alınır, `hedef2048.js measure` ölçek vuruşunu yerleşim birimine çevirir). Parlama `.phone` içinde tek
  tam ekran katman (`.efekt-his`, `pointer-events:none`), yalnız `opacity` (filter yok), yalnız sürerken görünür. İkisi de bileşik
  animasyon: rAF yok, kare başına JS / bellek ayırma yok. Çakışma: tek aktif sallama; aynı görevdeki `his()` çağrıları birikir,
  mikro görevde yalnız en yüksek uygulanır; süren his / `titre` eşit ya da yüksekse yeni yok sayılır, düşükse kesilip devralınır
  (`titre` aynı yuvayı kullanır: Tempo / Süzül çift sallamaz). Seviye 6 için bitişten sonra 600 ms bekleme. Hafif modda (Ayarlar > "Efektleri azalt",
  otomatik koruma ya da sistemin hareketi azalt tercihi) yalnız parlama (%40), sallama yok; normal modda tam. Ölçüm: `node tools/perfOlc.js --sahne his-2048,efekt-2048 --kisma 4 --gpu --kalite
  yuksek --tekrar 3` (GPU yolu, 4x, 3 koşunun ortancası; önce = his yokken aynı adımlar): `his-2048` (maks his sırasında
  kaydırma) medyan 16,7 / p95 16,8 ms (önce 16,7 / 16,8), > 50 ms kare 0 → 1-2, boyama ~78 → ~90 ms toplam; `efekt-2048` (hedef
  kutlaması) 16,7 / 16,9 ms (önce aynı). Bütçe içinde.
  Oyunlar (olay -> seviye tek tabloda, `Efekt.HIS_OLAY`): 2048 `.board-wrap`, Tempo `#tpBoardWrap` (eski CSS `.tp-sars` kaldırıldı;
  sürükleme ölçüsü `tempoKup.js olcu` sallanmayan konuma çevrilir, hayalet `body`'de), Kaçış `.kc-board-wrap`, Sırala Dur
  `.ss-board-wrap` / `#ssoSahne`, Süzül `#abTuval` görseli (ölçü `#abAlan`'dan, girdi koordinatsız; bölge geçişi yalnız parlama).
  Sık olaylarda (ışık / kıvılcım toplama, tek parça yerleştirme) his yok.

## 3. Bütçeler (ölçülmüş)

Ölçüm: `tools/perfOlc.js`, 390x844, DPR 3 (canvas 2'ye sınırlı), sabit tohum, her sahne 3 koşunun ortancası.

- **Kare süresi (4x CPU kısma, GPU yolu, yüksek kalite): medyan <= 20 ms, p95 <= 34 ms** Market (liste, önizleme,
  kutu), Tempo Küp (sürükleme, temizleme), Karanlıkta Süzül, Hedef 2048 10x10 için. p95 sınırı 33 ms yerine 34 ms:
  60 Hz'de iki kare 33,3 ms'dir, rAF zaman damgası 33,4 verebilir; "en çok iki kare" demektir.
- **Uzun görev:** tek dokunuşun işi 4x kısmada 50 ms'yi geçmemeli (hedef); ölçümde sahne başına uzun görev sayısı
  ve toplamı izlenir (`uzunG`, `uzunMs`).
- **Yazılım canvas yolu (`--disable-gpu`):** Süzül bu yolda bütçeyi karşılamaz: tam ekran ~780x1430 piksel her kare
  ana iş parçacığında rasterlanır. 4x kısmada kare medyanı yüksek kalitede 167-183 → 83 ms (Faz 1). Kalite işi 1 (düşük
  kalite yolu; suzul-b5 / bomba / örümcek, 3 koşunun ortancası): düşük medyan 33,3 → 16,7 ms, p95 50 → 33,4 ms, 7 sn'de kare
  252-275 → 316-371; orta medyan 67-83 → 50 ms, p95 117 → 83 ms; yüksek 83-100 → 83 ms (değişim ölçüm oynaması içinde).
  Kazanımlar (yalnız çizim; düşükte kare başına 4x: zemin dolgusu 0,8, arka plan 6,1, dünya 3,1, karanlık gradyanı 8,1 ms idi):
  tam ekran radyal gradyan yerine dış bölge düz dolgu + gradyan yalnız ışık halkasında (ikisi de kırpılmış `fillRect`);
  paralaks katmanları gerçekten 1:1 (tuval yukarı yuvarlanır, `W * S` kesirliyken de ölçeksiz kopya; önceden kesirli genişlik ölçekli/filtreli kopyaya düşüyordu),
  saydam katmanların boş satırları kopyalanmaz (içerik satırları kurulumdan sonra ayrı kısa görevlerde, en çok 200 satırlık ayrı
  CPU tuvalinde bulunur; ekran açılışı uzamaz: `gorselKur` 4x önce / sonra aynı aralıkta), kat 0
  `alpha:false`; düşükte arka plan yalnız ışık dairesinin satırlarında ve zemin dolgusu yok (daire dışı zaten opak karanlık).
  Yeni / eski çizim piksel karşılaştırması (aynı durum, `dt = 0`): bant + kırpma + halka yolu ile tam 1:1 yol arasında en çok
  1-2 / 255 fark (gradyan titreşimi; bölge geçişi + hale temasında bir ölçümde 24 piksel 15 / 255); 1:1 kopyaya geçiş
  `W * S` kesirliyken alt piksel kayma verir (gözle görülmez).
  Parçacık sayısı ve nesne havuzu da değerlendirildi: parçacıklar zaten `Float32Array` havuzunda ve <= 24, dünya çizimi karenin
  ~%17'si; ölçülebilir kazanç yok, değiştirilmedi. Gerçek telefonlar canvas'ı çoğunlukla GPU ile çizer (GPU yolunda 16,7 ms);
  bütçe GPU yolunda denetlenir, yazılım yolu önce/sonra karşılaştırması ve kalite seviyelerinin etkisi için ölçülür. Yazılım
  çizen yavaş cihazda iki ayrı önlem var: (1) `js/atesBocegiOyun.js` `UYUM`: bekleme ekranında karelerin %70'i 30 ms'yi aşıyorsa tuval
  çözünürlüğü 1,25'e, yetmezse 1'e iner (koşu sırasında asla; oyun aynı, yalnız keskinlik); 4x'te 12 → 33 kare/sn (`suzul-uyum`).
  (2) yine yavaşsa `js/kalite.js` koruması efektleri azaltır (bölüm 2).

  Süzül yazılım yolu önce / sonra (`node tools/perfOlc.js --sahne suzul-b5,suzul-bomba,suzul-orumcek --kisma 4 --kalite <seviye>
  --tekrar 3`; medyan / p95 ms, kare = 7 sn'de çizilen kare):

  | kalite | sahne | önce medyan / p95 / kare | sonra medyan / p95 / kare |
  |---|---|---|---|
  | düşük | suzul-b5 | 33,2 / 50,0 / 275 | 16,7 / 33,4 / 371 |
  | düşük | suzul-bomba | 33,3 / 50,0 / 252 | 16,7 / 33,4 / 317 |
  | düşük | suzul-orumcek | 33,3 / 50,0 / 258 | 16,7 / 33,4 / 317 |
  | orta | suzul-b5 | 66,7 / 116,6 / 104 | 50,0 / 83,3 / 136 |
  | orta | suzul-bomba | 83,3 / 116,6 / 96 | 50,0 / 83,3 / 136 |
  | orta | suzul-orumcek | 83,3 / 116,6 / 96 | 50,0 / 83,3 / 127 |
  | yüksek | suzul-b5 | 83,4 / 116,7 / 80 | 83,3 / 116,7 / 86 |
  | yüksek | suzul-bomba | 100,0 / 116,7 / 77 | 83,4 / 116,8 / 82 |
  | yüksek | suzul-orumcek | 100,0 / 133,3 / 75 | 83,4 / 133,3 / 79 |
- **GPU yolu, 4x, yüksek kalite (Faz 1 sonrası):** bütçe sahnelerinin tamamında medyan 16,7 ms, p95 16,8 ms
  (Market kutu açma önce 33,3 ms). Kalan uzun görevler tek seferlik kurulumlardır: market açılışı / envanter sekmesi
  (~300 ms toplam, 3 görev), kutu açma (~70 ms / kutu).
- **DOM (görünen ekranın alt ağacı / belge):** ölçüm (Faz 1 sonrası): ana ekran 159, Tempo 115, 2048 5x5 65, Kaçış bölüm
  236, market envanteri (10 tema) 1372, Kaçış haritası 1857; Kaçış özel ızgarası 3357 (20 küçük resim, her biri yüzlerce
  `<rect>`; artık yalnız açılınca kurulur). Belge taze açılışta ~620, Kaçış haritası + bölüm + özel ızgara açılmış oturumda
  ~6000. Bütçe: **görünen ekran <= 2000, belge <= 8000**; özel ızgara bilinen istisnadır (küçük resimleri tek `<path>`'e
  birleştirmek ya da `<canvas>`'a çizmek sonraki iş). Sahne dışı ekranlar `content-visibility:hidden` olduğu için belge
  toplamı stil hesabına değil yalnız belleğe yük olur.

## 4. Ölçüm araçları

- `node tools/perfOlc.js` — sahne bazlı ölçüm (headless Chrome + CDP, CPU kısma 4x/6x). Sık kullanılanlar:
  `--liste` (sahneler), `--sahne market-liste,tempo-temizle`, `--kisma 4`, `--tekrar 3` (süreler koşudan koşuya
  %30-45 oynar; karşılaştırmada en az 3), `--gpu` (GPU yolu), `--kalite dusuk` (adrese `?kalite=dusuk`, hafif mod),
  `--json cikti.json`, `--profil 15` (eylem süresince CPU profili; öz süresi en yüksek 15 fonksiyon), `--bellek 2`
  (`navigator.deviceMemory` sabitlenir: zayıf telefon yolu). Sütunlar dosyanın başında açıklanmıştır; `fps` = 1000 / ortalama kare.
  Ekran sahneleri: `intro` (açılış), `gecis` (ana ekran ↔ oyun ekranı), `harita-sirala`, `harita-kacis` (60 bölüm açık harita +
  ateş böceği), `suzul-giris` (Süzül "Dokun ve başla" bekleyişi).
- Efekt sahneleri (`efekt-2048`, `efekt-tempo`, `efekt-suzul`): ölçüm yalnız efekt süresince (~2,2 sn). Faz 2 sonucu (GPU yolu, 4x,
  3 koşunun ortancası): eski üç kalite seviyesinde üç sahne de medyan 16,7 ms, p95 16,8-17,2 ms. 2048 kutlamasındaki tek uzun görev
  (~55-75 ms) mevcut hamle işidir (efekt çağrıları boşaltılınca da var; efekt çağrıları 4x'te toplam ~2-10 ms).
  Yazılım yolunda (bilgi) 2048 ve Tempo yine 16,7 ms; `efekt-suzul` (koşu sürerken tam ekran konfeti, gerçekte olmayan en
  kötü durum) normalde medyan 83 → 100 ms, hafifte 16,7 → 33 ms. Süzül'ün gerçek koşu içi rekor anı konfetisizdir (patlama +
  titreme / parlama); sonuç kartı konfetisi oyun döngüsü durduktan sonradır.
- `node tools/perfTest.js` — statik kurallar ve hafif mod / otomatik koruma birim denemeleri; `--butce` ile ek olarak bütçe
  sahnelerini headless ölçer (Chrome yoksa ATLANDI).
- `node tools/kaliteTest.js` — sessiz otomatik korumanın headless denemeleri (CPU kısma 1x / 4x / 6x, salınım yok, elle
  kapatınca oturumda açılmaz, yeni oturumda yeniden açılır; ~2 dk, Chrome yoksa ATLANDI); sonda kare süresi tablosu yazar (bölüm 2).
- Gizli FPS göstergesi (`js/fpsGosterge.js`, sol üst): **Ayarlar → en alttaki sürüm yazısına 700 ms aralıkla 7 hızlı dokunuş**
  açar / kapatır; yerel uygulamada (Capacitor) da çalışır. Kapalı başlar, hiçbir şey kaydetmez (yeniden açılışta kapalı).
  Gösterir: anlık FPS, son 3 sn ortalaması, p95 kare süresi, 50 ms'yi aşan kare sayısı, hafif mod açık / kapalı.
- `?fps=1` — aynı göstergeyi adresle açar; yalnız yerel adreste
  (file://, localhost, 127.0.0.1, 10.x, 192.168.x, 172.16-31.x): telefondan yerel ağla `http://192.168.x.y:port/?fps=1`.
- `?kalite=dusuk|yuksek` — hafif modu bu oturum için açar / kapatır (kaydedilmez). `?kaliteOlc=1` otomasyon altında da
  otomatik koruma ölçümünü çalıştırır. İkisi de yalnız yerel adreste; yayındaki adreste etkisiz. `?fps=1&kalite=dusuk`
  birlikte kullanılabilir.
