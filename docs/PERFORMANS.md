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
5. **Kalıtılan değişkeni geniş kapsayıcıya yazma.** Tema değişkeni gibi sık değişen bir CSS özel özelliği `.phone` ya da
   `body`'ye yazılırsa bütün alt ağaç yeniden hesaplanır. Yalnız kullanan öğeye yaz; gerekiyorsa `@property ...
   {inherits:false}` ile kalıtımsız kaydet ve kullanan sözde öğede `--x:inherit` al (`--tema-ton`).
6. **Canvas:** `shadowBlur` yasak. `ctx.filter` ve CSS `filter`/`backdrop-filter` yalnız yüksek kalitede ve küçük
   alanda. `devicePixelRatio` her zaman `Kalite.dprTavan()` ile sınırlanır (yüksek 2, orta 1,5, düşük 1). Statik
   katmanlar (arka plan, sprite) bir kez çizilip önbellekte tutulur; kare başına tam ekran dolgu/blit sayısı en az
   tutulur ve yeni tam ekran geçiş eklenmez. Büyük önbellek tuvali kare başına ölçeksiz (1:1) ve tam cihaz pikseline
   hizalı kopyalanır: ölçekli ya da alt piksel konumlu tam ekran `drawImage` yazılım canvas'ta en pahalı işlemdir
   (Süzül paralaks katmanları: karenin yarısı). Tam ekran radyal gradyan dolgusu da pahalıdır (~%20); tekrarlama.
7. **Kare başına bellek ayırma yok.** Kare döngüsünde nesne/dizi/closure/`createRadialGradient` üretilmez; parçacıklar
   önceden ayrılmış havuzdan (`Float32Array`) gelir; `Array.filter/map` yerine yerinde döngü.
8. **Her efekt Kalite API'sine uyar.** Parçacık/konfeti sayısı `Kalite.parcacikSayisi(taban)` / `Kalite.parcacikTut(i,
   taban)`, sarsma/konfeti/bulanıklık `Kalite.efektAcikMi('titreme'|'konfeti'|'blur')`. Rastgele sayılar her seviyede
   aynı sayıda ve sırada çekilir, yalnız düğüm üretimi atlanır: `Math.random` oyun üreteçleriyle (Tempo parçaları,
   2048 karoları, market kutusu) ortaktır; seviye oyun sırasını değiştirmemeli. Yeni efekt dosyaları (`js/*efekt*.js`)
   `tools/perfTest.js` tarafından buna göre denetlenir.
9. **Tek rAF döngüsü (oyun başına), ekran dışında ve arka planda durur.** Oyun ekranı `offstage` olunca ve
   `visibilitychange` (gizli) olunca döngü durur; `setInterval` yalnız ekran açıkken (market sayacı).
   İstisna: `js/kalite.js` iki kısa rAF döngüsü çalıştırabilir, ikisi de kare başına yalnız zaman damgası yazar (önceden ayrılmış
   halka tampon; bellek ayırmaz, DOM'a dokunmaz) ve sayfa gizlenince hemen biter: (a) taban kare aralığı örneği, açılışta ve sayfa
   yeniden görününce en çok 30 kare / 0,8 sn; (b) oyun içi izleme, yalnız girdi (dokunma / tuş), `Kalite.olc()` ya da koşu
   sürerken Süzül döngüsünün `Kalite.nabiz()` çağrısıyla başlar, son girdiden / nabızdan 4 sn sonra durur (bekleyen oyun ekranı pil
   yakmaz), kare başına tek `postMessage` (önceden kurulmuş tek MessageChannel).
   Seviye en düşükteyse, elle seçimde öneri cevaplanmışsa ya da otomasyon altında hiç çalışmaz. Oyun döngülerine kanca yerine
   bağımsız örnekleyici seçildi: DOM oyunlarının (2048, Tempo, market) sürekli döngüsü yok, iş süresi stil / yerleşim / boyamayı
   da içermeli.
   İstisna: `js/efekt.js` yalnız efekt sürerken (konfeti/patlama 1-2 sn, sayaç) kendi rAF döngüsünü çalıştırır; son parçacık
   bitince döngü durur ve tuval gizlenir, sayfa gizlenince her şey hemen biter. Oyunun hesap döngüsüne bağlı değildir.
10. **Düşük kalitede oyun aynıdır.** Kurallar, skor, üretim, adalet, ödül ve kayıt seviyeye bağlı değildir; yalnız
    çizim değişir. Kalite seçimi `localStorage` içinde ayrı anahtardadır (`ait_kalite`), ilerleme/market kaydına girmez.

## 2. Kalite katmanı (`js/kalite.js`)

| seviye | ne değişir |
|---|---|
| yüksek | mevcut görünüm, birebir (CSS'te `data-kalite="yuksek"` kuralı yok). Canvas DPR tavanı 2. |
| orta | `backdrop-filter` kapalı; çok sayıdaki/sürüklenen öğede `drop-shadow` kapalı (Kaçış gövdeleri, Tempo hayaleti, kutu SVG); market kart parlamaları küçük; kilitli önizlemede filtre yerine saydamlık; Tempo blok gölgesi sade; parçacık %60; canvas DPR 1,5. |
| düşük | ortadakiler + büyük gölgeler kalkar (2048 karo parlaması, kartlar), Tempo blok gradyanı yok, sonsuz dekor animasyonları durur (başlık, yol ışığı, yağmur, yıldızlar, efsanevi parıltı, tema ışığı, nefes), ekran geçişi 0,18 sn, parçacık %30, sallama yerine yalnız his parlaması (tüm oyunlar), Süzül'de dekor sızıntısı yok (ara tuval yok; karanlık: dış bölge düz dolgu, gradyan yalnız ışık halkasında; arka plan yalnız ışık dairesinin satırlarında, zemin dolgusu yok) ve DPR 1. |

- **Seçim:** Ayarlar > Grafik kalitesi: Otomatik / Yüksek / Orta / Düşük. `html[data-kalite]` her zaman yazılıdır
  (betik `<head>` içinde, ilk boyamadan önce).
- **Otomatik** (seçim "Otomatik" iken; elle seçilen seviye her zaman geçerlidir). Sabitler `js/kalite.js` `MIKRO` / `IZ`:
  1. **Taban (ipucu):** `deviceMemory` <= 1 düşük, <= 2 orta; `hardwareConcurrency` <= 2 orta; `prefers-reduced-motion` orta.
  2. **Açılış mikro ölçümü** (yalnız kayıtta `m` yokken: ilk açılış, eski sürümden gelen kayıt, elle seçimden "Otomatik"e
     dönüş): açılıştan ~1 sn sonra (ayarlardan dönüşte panel geçişi bitince, 500 ms) 6 dilim, aralarında 40 ms (ilk dilim
     ısınma, sayılmaz). Dilim: 50 000 adım CPU döngüsü + 120x120 CPU tuvalinde 30 yarı saydam gradyanlı daire, `getImageData`
     ile rasterlanır; geliştirme makinesinde (i5-7200U) dilim 2,8-6,7 ms. Skor = sayılan dilimlerin ortancası. Ölçüm
     muhafazakâr (telefon JS'i masaüstünden yavaş; orta segment telefon makinenin ~1-4 katı, <= ~12 ms, yüksekte kalmalı):

     | skor (ms) | makineye oranı (hızlı / yavaş saat modu) | sonuç |
     |---|---|---|
     | <= 24 | — | yüksek (ipucu daha düşük demiyorsa) |
     | > 24 | ~8 / ~3,6 kat (A53 sınıfı) | orta (skor tek başına en çok orta) |
     | > 45 ve <= 4 çekirdek ya da <= 2 GB | ~16 / ~6,7 kat | düşük (uç skor + zayıf ipucu birlikte) |
     | > 70 | ~25 / ~10 kat | düşük (çok uç) |

     Erken karar (zayıf cihazda uzun görev zinciri yok): ısınma dilimi > 140 ms ise hemen durur ve mikro payı **en çok
     "orta"**; sayılan bir dilim > 105 ms ise bir dilim daha, **ikisi de** aşarsa (küçüğüyle) karar verir, düşük olabilir.
     Sonuç ipucuyla birleşir (en düşüğü). Mikro **mevcut `oto`'yu yükseltmez**, iki istisna: eski sürüm kaydının ilk geçişi
     (`m` alanı hiç yok ve bu sürümün izlemesi yazmamış: eski kare süresi ölçümünün yanlış kalıcı düşüşü bir kez düzelir) ve
     kullanıcının elle seçimden "Otomatik"e dönüşü (taze ölçüm). İzleme ya da öneriye "Evet" `oto` yazarken `m` yoksa işaret
     yazar (`m: 0`): sonraki açılıştaki mikro ölçüm yalnız düşürebilir. Elle seçimden "Otomatik"e dönüşte ölçüm bitene kadar
     önceki seviye korunur (tek `kalitedegisti`, Süzül'de çift kurulum yok); mikro ölçüm çalışamıyorsa (otomasyon, eski
     tarayıcı) eski anlam: ipucu seviyesi. Ölçüm sayfa gizlendiği için yarıda kalırsa sayfa görünür olunca bir kez yeniden
     denenir.
  3. **Oyun içi izleme (iş süresi):** girdi (dokunma / tuş) ya da `Kalite.olc()` (Süzül ilk dokunuş, market açılışı, Tempo
     başlangıcı) ile başlar, 4 sn girdi yoksa ve sayfa gizlenince durur. Kare başına **iş süresi** = rAF zaman damgasından kare
     sonrası göreve (`MessageChannel`) kadar: betik + stil + yerleşim + boyama (yalnız rAF geri çağrısı DOM oyunlarında stil /
     yerleşimi kaçırırdı). Kare süresi değil: 30 Hz'e kilitli cihazda kare aralığı 33 ms ama iş küçüktür. Kayan 5 sn pencere
     (1024 karelik halka tampon), her 1 sn değerlendirilir. Pencere **yavaş**: iş ortancası > 12 ms, ya da uzun görev (> 50 ms,
     `PerformanceObserver('longtask')`, destek yoksa yok sayılır) payı > %25, ya da kare aralığı ortancası >= 24 ms ve bu
     görünürlükte öğrenilen taban aralığın (<= 20 ms: cihaz 60 Hz yapabildiğini gösterdi) 1,6 katı (GPU / raster darboğazı;
     bu yolla görünürlük başına en çok bir düşüş ve bu düşüş **kayda yazılmaz**, yalnız sayfa ömrü boyunca geçerli; düşüşe
     katkı veren ardışık pencerelerin çoğu iş süresine (yavaş / ağır) dayanıyorsa kalıcı yazılır, yoksa bu kural). Seviye
     değişince eski seviyenin örnekleri atılır, pencere baştan dolar. **Ağır**: iş
     ortancası > 32 ms; ayrıca pencerede 20'den az kare varsa (çok yavaş cihaz) iş ortancası > 12 ms ya da uzun görev payı > %25
     ise ağır (hafif ve seyrek karelerde karar yok). **6 ardışık yavaş** (ilk ve son pencere birbirinden ayrık: tek bir sıçrama
     iki pencereyi birden dolduramaz) ya da **3 ardışık ağır** değerlendirme -> **bir seviye düşür**. Oturumun ilk 0,5 sn'si
     (ekran geçişi, ilk kare, kurulum) ve her düşüşten sonraki 1,5 sn sayılmaz, pencere yeniden dolar; 3 sn'ye kadar girdi
     duraklaması pencereyi / sayaçları sıfırlamaz. Süzül koşusu sürerken oyun döngüsü `Kalite.nabiz()` çağırır (kare başına bir
     bayrak, bellek ayırmaz): uzun basılı tutmada izleme durmaz. **Otomatik yükseltme yok** (eski "bir adım yükselme"
     kaldırıldı): kullanıcı ayarlardan elle yükseltir ya da elle seçimden "Otomatik"e döner (cihaz yeniden ölçülür). En düşükte,
     elle Düşük'te ve öneriye Hayır'dan sonra izleme çalışmaz; belge dinleyicileri ve `PerformanceObserver` bırakılır, gerekince
     (seçim değişince) yeniden kurulur.
     Süzül'de koşu sürerken gelen düşüş yalnız ucuz sade çizim yolunu hemen açar, yeniden boyutlama duraklama / koşu sonu /
     yeni koşuda yapılır.
  4. **Öneri** (`#kaliteOneri`, tek seferlik): elle Yüksek / Orta seçilmişken izleme aynı ölçütle sürekli yavaşlık bulursa
     "Oyun akıcı değil mi? Grafik kalitesini düşür" (Evet / Hayır; `role="status"`, `aria-live="polite"`, `.ana-toast`ın
     üstünde: bottom 104 px). Oyunu bölmez: ana ekrana dönünce (ayarlar paneli kapalıyken) gösterilir; açıkken ekran değişir
     ya da ayarlar açılırsa cevap yazılmadan gizlenir (dokunuş alanı da kalkar: `pointer-events:none`). Ekran değişimi
     `js/core.js` `slideForward` / `slideBack` içindeki `window` `appekran` olayıyla gelir (oyun dosyaları ilk kez yüklenip
     geçiş tıklamadan sonra olsa da); tıklama / tuş / geri tuşu da denetler. Gizlenen öneri
     ve ana ekrana dönünce yeniden gösterilir. Açıkken izleme yeniden açılmaz. Evet: "Otomatik"e geçer, bir alt seviyeden başlar (izleme gerekirse daha da düşürür). Hayır: bir daha sorulmaz,
     elle seçimde izleme de çalışmaz. Cevap kayıtta (`oneri`). Otomatik seçimde öneri yok (sistem kendisi düşürür); en düşükte yok.
  - **Kayıt:** `ait_kalite` = `{ v:1, secim, oto, m?, oneri? }`; `m` (mikro skor; `0`: izleme yazdı, mikro henüz yok) ve `oneri` yalnız varsa yazılır: eski kayıt
    (`{v:1, secim, oto}`) aynen okunur ve aynı biçimde yazılır, eski sürüm fazla alanları yok sayar.
  - **Ayarlar:** "Otomatik" düğmesinin altında etkin seviye ("şu an: Orta"), not satırında "Otomatik (şu an: Orta): ...".
  - Otomasyon altında (WebDriver / HeadlessChrome) mikro ölçüm ve izleme yapılmaz (testler belirlenimci); yerel adreste
    `?kaliteOlc=1` açar. Denetim: `tools/perfTest.js` (saf karar fonksiyonları, sahte saatli akış) ve `tools/kaliteTest.js`
    (headless, CPU kısma).
  - **Ölçüm (geliştirme makinesi i5-7200U 2 çekirdek / 4 iş parçacığı):** mikro dilim ortancası (10 koşu) 1x 2,8-6,7 ms,
    4x 7-28 ms, 6x 20-31 ms, 10x 37-59 ms, 20x 61-96 ms. CPU kısma kısa görevlerde doğrusal değildir ve oynaktır (4x ile 6x
    örtüşür); `tools/kaliteTest.js` 1x'in yüksek kaldığını ve kısmalı skorların büyüdüğünü, seviyenin skor + ipucuyla tutarlı
    olduğunu dener (gerçek telefonla birebir değil). İzleme: iş süresi ortancası (ms) ve sonuç:

    | sahne | kısma | iş | kare aralığı | sonuç |
    |---|---|---|---|---|
    | Süzül, yazılım canvas | 4x | 91-93 | 83 | yüksek -> orta (8,4-9,4 sn) -> düşük (17,8-18,4 sn) |
    | Süzül, yazılım canvas | 6x | 143-163 | 133-150 | yüksek -> orta (8,5-8,7 sn) -> düşük (~18 sn) |
    | Süzül, yazılım canvas | 1x | ~22 | 16,7 | yüksek -> orta (~12 sn) -> düşük (~23 sn) (keşif ölçümü) |
    | Süzül, GPU yolu | 4x / 6x | 5,3-6,0 / 8,3-8,4 | 16,7 | düşmez |
    | Tempo | 1x / 6x | 1,2 / 4,2-5,2 | 16,7 | düşmez |
    | Hedef 2048 (hamle / 0,7 sn) | 1x / 6x | 1,4-1,5 / 7,2-7,3 | 16,7 | düşmez |
    | 30 Hz kilitli rAF, Tempo / 2048 | 1x / 4x | 1,1-1,2 / 4,8-5,4 | 33,3 | düşmez |
    | 60 Hz'den 30 Hz'e inen, Tempo | 1x | 1,1-1,2 | 33,3 | bir seviye (~16 sn; yalnız kare aralığıyla) |
- **API:** `Kalite.seviye()`, `secim()`, `sec(s)`, `parcacikSayisi(taban)`, `parcacikTut(i, taban)`,
  `efektAcikMi(ad)`, `dprTavan()`, `dpr()`, `abone(fn)` (dönüş: aboneliği bırak), `olc()` (oyun başladı: izlemeyi aç),
  `nabiz()` (oyun döngüsü kare başına: izleme canlı);
  ayrıca `window` üzerinde `kalitedegisti` olayı (`detail: { seviye, onceki }`). Test kancaları: `_yavasMi`, `_pencere`,
  `_mikroSeviye`, `_birles`, `_oneriUygun`, `_oneriCevap`, `_IZ`, `_MIKRO`, `_iz()` (anlık durum).

### Ortak efektler (`js/efekt.js`, Faz 2)

- Tek tam ekran tuval (`.efekt-tuval`, `.phone` içinde, `pointer-events:none`), yalnız efekt varken görünür. Parçacık havuzu
  `Float32Array` (120 parçacık, bir kez ayrılır); aynı anda canlı parçacık üst sınırı yüksek 120, orta 60, düşük 20
  (istenen adet önce `Kalite.parcacikSayisi`). DPR `Kalite.dprTavan()`. Yalnız önceki karede boyanan alan silinir.
- Kendi rastgele üreteci (xorshift32): `Math.random` hiç çağrılmaz, oyun sırası (Tempo parçaları, 2048 karoları) değişmez.
- Titreme Web Animations ile yalnız `transform` (translate); oyunun dokunma ölçüsü aldığı öğeye verilmez (Tempo: skor
  çubuğu, Süzül: tuval, 2048: tahta kapsayıcısı). Düşük kalite ve azaltılmış harekette titreme yerine tek parlama; azaltılmış
  harekette konfeti az ve kısa, sayaç anında. Denetim: `tools/efektTest.js`.
- **His (sallama + parlama, `Efekt.his(seviye, el, o)`, seviye 0-6):** tablo tek yerde (`js/efekt.js` `HIS`; olay -> seviye
  `HIS_OLAY`). Genlik 390 px genişlik için verilir, ekran genişliğine göre 0,8-1,6 kat ölçeklenir; sönümlü salınım, seviye 6'da
  yön kayması + %1,5 ölçek vuruşu. Sallama Web Animations ile yalnız `transform`, yalnız görsel kapsayıcıya (2048: `.board-wrap`;
  girdi ölçüsü ekran öğesinden alınır, `hedef2048.js measure` ölçek vuruşunu yerleşim birimine çevirir). Parlama `.phone` içinde tek
  tam ekran katman (`.efekt-his`, `pointer-events:none`), yalnız `opacity` (filter yok), yalnız sürerken görünür. İkisi de bileşik
  animasyon: rAF yok, kare başına JS / bellek ayırma yok. Çakışma: tek aktif sallama; aynı görevdeki `his()` çağrıları birikir,
  mikro görevde yalnız en yüksek uygulanır; süren his / `titre` eşit ya da yüksekse yeni yok sayılır, düşükse kesilip devralınır
  (`titre` aynı yuvayı kullanır: Tempo / Süzül çift sallamaz). Seviye 6 için bitişten sonra 600 ms bekleme. Kalite: düşükte yalnız
  parlama, ortada sallama genliği %60, yüksekte tam; azaltılmış harekette parlama %40 ve sallama varsayılan kapalı (oyuncu anahtarı
  elle açtıysa sallar). Ayarlar > "Ekran sallama"
  (`ait_sallama`: 1 / 0, ayrı anahtar, ilerleme kaydına girmez; bozuk değer yok sayılır; varsayılan açık, "Animasyonları azalt"
  açıksa kapalı; kayıt varsa kayıt geçerli); kapalıyken yalnız parlama. Ölçüm: `node tools/perfOlc.js --sahne his-2048,efekt-2048 --kisma 4 --gpu --kalite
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
  çizen yavaş cihazda oyun içi izleme Süzül'de ~9 sn'de bir, ~18 sn'de iki seviye düşürür (bölüm 2).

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
  %30-45 oynar; karşılaştırmada en az 3), `--gpu` (GPU yolu), `--kalite dusuk` (adrese `?kalite=dusuk`),
  `--json cikti.json`. Sütunlar dosyanın başında açıklanmıştır.
- Efekt sahneleri (`efekt-2048`, `efekt-tempo`, `efekt-suzul`): ölçüm yalnız efekt süresince (~2,2 sn). Faz 2 sonucu (GPU yolu, 4x,
  3 koşunun ortancası): üç kalite seviyesinde üç sahne de medyan 16,7 ms, p95 16,8-17,2 ms. 2048 kutlamasındaki tek uzun görev
  (~55-75 ms) mevcut hamle işidir (efekt çağrıları boşaltılınca da var; efekt çağrıları 4x'te toplam ~2-10 ms).
  Yazılım yolunda (bilgi) 2048 ve Tempo yine 16,7 ms; `efekt-suzul` (koşu sürerken tam ekran konfeti, gerçekte olmayan en
  kötü durum) yüksekte medyan 83 → 100 ms, düşükte 16,7 → 33 ms. Süzül'ün gerçek koşu içi rekor anı konfetisizdir (patlama +
  titreme / parlama); sonuç kartı konfetisi oyun döngüsü durduktan sonradır.
- `node tools/perfTest.js` — statik kurallar ve kalite katmanı birim denemeleri; `--butce` ile ek olarak bütçe
  sahnelerini headless ölçer (Chrome yoksa ATLANDI).
- `node tools/kaliteTest.js` — otomatik kalite seçiminin headless denemeleri (CPU kısma 1x / 4x / 6x, 30 Hz kilitli rAF,
  öneri penceresi; ~4-5 dk, Chrome yoksa ATLANDI); sonda iş süresi / seviye geçmişi tablosu yazar (bölüm 2).
- `?fps=1` — uygulama içi canlı FPS / kare süresi göstergesi (sol üst; `js/fpsGosterge.js`). Yalnız yerel adreste
  (file://, localhost, 127.0.0.1, 10.x, 192.168.x, 172.16-31.x): telefondan yerel ağla `http://192.168.x.y:port/?fps=1`.
- `?kalite=dusuk|orta|yuksek` — seviyeyi bu oturum için zorlar (kaydedilmez). `?kaliteOlc=1` otomasyon altında da
  mikro ölçümü ve oyun içi izlemeyi çalıştırır. İkisi de yalnız yerel adreste; yayındaki adreste etkisiz. `?fps=1&kalite=dusuk`
  birlikte kullanılabilir.
