# Görsel dil: "Gece"

Oyunun görsel kimliği lehtestudios sitesinin "gece" diline taşınıyor (5 aşama, A–E). Bu belge: kaynak çıkarımı, jeton eşlemesi,
ekran envanteri (şimdi → hedef) ve aşama durumu. Jetonların TEK kaynağı: `css/jetonlar.css`.

Kaynak (yalnız okundu): `lehtestudios-site-yeni` → `css/site.css`, `js/site.js`, `index.html`.

## 1. Sitenin diline dair çıkarımlar

**Renk (kontrast #060A14 üstünde):** gece `#060A14`, yüzey `#0D1526`, çizgi `rgba(255,255,255,.08)`, metin `#ECEFF6` (17.2:1),
soluk `#98A4BC` (7.9:1), en soluk `#5A6682` (3.4:1, yalnız büyük başlık), ışık `#FFD36B` (ateş böceği), sıcak ışık `#FFF4D2`,
ışık üstü yazı `#1A1204`, ızgara `#5EE08F`. Oyun renkleri: 2048 `#C4A5FF`, Kaçış `#5EE08F`, Tempo `#FFA45C`, Sırala `#8FB8FF`, Ateş `#FFD36B`.

**Boşluk / köşe / yazı:** 4 px tabanlı (4, 8, 12, 16, 24, 32, 48, 64, 96, 144); köşe 18 px; Fredoka 300–700; ölçek 15 / 17 / 20 px gövde,
`clamp()` başlıklar (xl, 2xl, game, hero). Başlıklar `line-height:.88–1.1`, negatif harf aralığı (`-.01em … -.035em`), `text-wrap:balance`.

**Dev iki satırlık başlık:** `h1.title` = "All in / Together"; `font-size: clamp(3.6rem, .5rem + 19vw, 10.5rem)`, `line-height:.88`,
`letter-spacing:-.035em`; ilk anda `--yazi-soluk` rengi, ışık geçtikçe açılır; ışığın değdiği kısım ikinci bir "lit" katmanında (`mask: radial-gradient`).

**Zemin:** `.hero-night::before` — 56 px'lik yeşil neon ızgara, `opacity:.045`, statik (yalnız ilk açılışta 3.6 sn belirir). Oyuna alınan hali: `--zemin-izgara`.

**Ateş böceği:** 10 px sıcak nokta + 3 katmanlı `box-shadow` parıltı + 1100 px radial-gradient hâle + 4 noktalık iz; konum yalnız `transform`
(`js/site.js`, rAF, `IntersectionObserver` ile görünmezken durur, `prefers-reduced-motion`'da sabit); "orb"lar karanlıkta saklı ışıklar.
Işık spot'u: maske + zıt yönde kayan iç katman (yalnız transform). **Oyuna alınacak olan:** ekran başına en fazla bir ateş böceği (aşama B–E);
`data-hafif` ve reduced-motion'da sabit ya da gizli.

**Oyunlar sahnesi:** o anki oyunun rengi `--active` (`@property <color>`) ile sahne ışığına geçer: `radial-gradient(color-mix(--game 38%))`.
Oyuna alınacak olan: seçim / sonuç / kutlama ekranlarının oyunun renginde `--vurgu` alması (aşama C–D).

## 2. Jeton eşlemesi (site → oyun, `css/jetonlar.css`)

| Site | Oyun | Not |
|---|---|---|
| `--night` | `--gece` | `.phone` zemini |
| `--ink` | `--yuzey` | kart / panel |
| `--line` | `--cizgi` | |
| `--text` / `--muted` / `--dim` | `--yazi-1` (+`--yazi-2`) / `--yazi-3` / `--yazi-soluk` | 7:1 altı yalnız `--yazi-soluk`, büyük başlıkta |
| `--light`, `--light-hot`, `--on-light` | `--isik`, `--isik-sicak`, `--isik-yazi` | ateş böceği ışığı |
| `--grid` | `--izgara` | |
| `--game-2048/kacis/tempo/sirala/ates` | `--oyun-2048/kacis/tempo/sirala/ates` | sabit |
| `--s1…s10` | `--s-1…s-8` | 4 px taban (96 / 144 oyunda gerekmedi) |
| `--radius` | `--radius` (= `--r-lg`, 18 px) | |
| `--font-display` | `--font` | Fredoka |
| `--fs-hero`, `--fs-2xl` | `--fs-hero`, `--fs-ekran` | telefon ölçeğine uyarlı `clamp()` |

Çakışma: oyunda `#screen-home` kendi `--ink` / `--line` / `--card` / `--navy*` adlarını eski stil için yerel tanımlıyor (market de). Bu yerel adlar site adlarıyla
**aynı değil** (ör. oyunda `--ink` = metin); karışmasın diye site adları oyuna alınmadı, eşleme yukarıdaki tabloyla yapılır. Yerel adlar aşama B–C'de
yeniden yazılan ekranlarla birlikte `--yazi-*` / `--yuzey`'e taşınır.

## 3. Ekran envanteri: şimdi → hedef

Yalnız oynanış dışı ekranlar yeniden yazılır. **Oyun alanının kendi çizimi (tahta, tuval, parçalar) ve oyun mantığı değişmez.** Aşama: A temel, B ana/ayarlar/market,
C seçim ekranları, D oyun içi çerçeve (HUD / duraklat / sonuç / kutlama), E sandık / ödül / boş durumlar + temizlik.

| # | Ekran / parça | Şimdi | Hedef | Aşama |
|---|---|---|---|---|
| 1 | **Ana ekran** (`#screen-home`) | Logo + 4 kelimelik tek satır başlık, kart karuseli, Oyna + Market/Ayarlar. Zemin: (A'dan önce) süzülen şekil görseli | Gece ızgarası (A'da yapıldı); iki satırlık dev başlık "All in / Together!" (`--fs-hero`), tek ışık = marka turkuazı ya da seçili oyunun rengi; ateş böceği imza öğe (1 adet) | A zemin ✔ / B |
| 2 | **Ayarlar** (`.sheet`, `#settingsRow`) | Cam kartlı sayfa, `--cam-*` jetonları | `--yuzey` üstünde sakin yüzey, ≥14 px, 44 px dokunma; ışık yok (tek vurgu) | B |
| 3 | **Market** (`#screen-market`) | Altın vurgu, cam sekmeler, envanter kartları (geometri pikseli sabit, `atesBocegiTemaTest`) | Aynı altın tek vurgu; zemin gece (A'da yapıldı, görsel kalktı); sekme çubuğu opak (A'da, blur kalktı) | A zemin ✔ / B |
| 4 | **Envanter** (market içi) | Nadirlik renkli kartlar | Nadirlik yalnız kenar/etiket; yüzey `--yuzey` | B |
| 5 | **Oyun / bölüm seçimi** (`screen-2048-boards`, `kacis-mode/ozel/levels`, `susirala-mode/harita/ozelharita`, tempo/ateş girişi) | Her oyunun kendi eski tema zemini ve rengi | Oyunun sabit rengi `--vurgu` olarak ışık alır; ortak başlık düzeni (iki satır, `--fs-ekran`); geri düğmesi ortak | C |
| 6 | **Oyun içi HUD** (skor, can, joker çubukları) | Oyun başına ayrı stil | Ortak tipografi / jeton; **oyun alanı dokunulmaz** | D |
| 7 | **Duraklat / sonuç / kutlama** (`#overlay`, `tpOver`, `abSonuc`, `kcOverlay`, `kcFailOverlay`, `ssSonuc`, `ssoSonuc`) | Blur'lu koyu perde (Sırala Dur), oyuna özel kartlar | Opak perde (oyun sırasında blur yok), oyunun renginde tek ışık, iki satır başlık | D |
| 8 | **Açılır pencereler** (`#mkSonuc`, `.sheet`, UMP'ye dokunulmaz) | Karışık | Ortak `--yuzey` paneli, 18 px köşe, `--golge-3` | B–D |
| 9 | **Geri düğmeleri** (`.back-btn`) | Ortak sınıf (önceki turda birleştirildi), bazı oyunlarda yerel renk | Tek bileşen, 44 px, görünür odak halkası | C |
| 10 | **Yükleme / geçiş** (`#yukleOrtu`, `.app-screen` kayması, açılış perdesi `js/intro.js`) | Yükleme döneri + kayma geçişi; intro koyu degrade | Gece rengi + ızgara; geçiş yalnız transform/opacity (zaten) | B / E |
| 11 | **Sandık açılışı** (`#mkSandiklar`, market sandık kartları) | Sandık SVG + açılış animasyonu | Sandık renginde tek ışık (radial-gradient + opacity), blur yok | E |
| 12 | **Ödül / reklam öncesi** (`#mkReklam`, ödüllü reklam onayı, `anaToast`, `mkToast`) | Cam kart + düğme | Ortak panel + tek birincil eylem; reklam akışına dokunulmaz | E |
| 13 | **Boş durumlar** (envanter boş, bölüm kilitli, çevrimdışı) | Düz metin | Tek satırlık sakin mesaj + tek eylem, `--yazi-3` | E |
| 14 | **"Güncelleme hazır" kartı** (`#guncellemeKart`; eskiden "Yeni sürüm var") | Cam kart (kaplama) | `--yuzey` kart, tek dolu düğme "Yeniden başlat" | B |
| 15 | **Açılış perdesi** (`#intro`) | Koyu mavi degrade + stüdyo adı | `--gece` + ızgara; ışık tek | E |
| 16 | **Gizlilik** (`gizlilik.html`) | Ayrı basit stil | Jetonlar + Fredoka | E |

## 4. Kararlar (aşama A)

- **Tek kaynak:** jetonlar `css/jetonlar.css`'e taşındı; `style.css` yalnız kullanır. Bu dosya `sw.js` CEKIRDEK'te, `www/` için `wwwHazirla` `css/` klasörünü kopyalıyor.
- **Metin tonları:** `--yazi-1/2/3` hepsi ≥7:1 (gece ve yüzey üstünde). Eski `--yazi-3` (`#7F8CA6`, 5.6:1) yükseltildi; `--yazi-soluk` yalnız büyük başlık için ayrı.
- **Zemin:** süzülen şekil görseli (`img/home-bg.webp`) kaldırıldı; yerine `.phone`'da statik ızgara + hafif vinyet. Tüm ekranlar (kendi zemini olmayan) bunu alır. Hafif kipte ızgara yok, düz gece rengi.
- **Dosya silme yetkisi yok:** `img/home-bg.webp` diskte duruyor; `sw.js` listesinden çıkarıldı, `cevrimdisiTest` HARIC tablosuna gerekçeyle eklendi. Silme komutu aşama E'de ayrıca istenecek.
- **Blur:** oyun sırasında / kayan listede olmaması kuralı gereği market sekme çubuğundaki `backdrop-filter` kalktı (opak yüzey). Sırala Dur oyun içi 4 blur'lu katman (aşama D'de, oyun alanı dışı olanlar).
- **Gövde ≥14 px:** `--fs-govde` 14 px; stil dosyasında hâlâ 14 px altı ~65 yazı boyutu var (oyun içi etiketler dahil). Ekranlar yeniden yazılırken (B–D) jetonlara bağlanacak; A'da yerleşime dokunulmadı.

## 5. Aşama C durumu (oyun kabuğu, seçim, sonuç, pencereler)

Yapıldı (satır 5–9 ve 13): 2048 mor, Kaçış? yeşil, Tempo Küp turuncu, Sırala Dur mavi, Karanlıkta Süzül sarı; oyun rengi ekranda tek `--vurgu` (`--oyun-isik` radial-gradient + opacity, başka parıltı yok).
- **Geri düğmesi** tek ortak bileşen: 44 px, `--yuzey`, çizgi; oyun içi duraklat/yeniden/ipucu düğmeleri ≥44 px + `--odak-halka`.
- **Seçim ekranları** (7): iki satırlık `--fs-ekran` başlık (`ekran-baslik-sec`), `--yuzey` kartlar, 18 px köşe; yol animasyonu ve dekor katmanları (yağmur, orman, yıldız) kapalı.
- **Sonuç / kutlama / duraklat / devam sorusu:** `--perde` örtü, `--yuzey` kart, tek birincil düğme (oyun rengi), ikincil `--yuzey`+çizgi; net skor `--fs-hero`; kutlama karanlıktan ışığa (`geceIsik`, yalnız opacity); konfeti kapalı.
- **Blur:** `style.css`'te `backdrop-filter` kalmadı (Sırala Dur'daki 4 tanesi kaldırıldı).
- **Pasif:** `opacity`/`filter` yerine `--yazi-pasif` / `--yuzey-pasif`.
- **Yeni jeton:** `--altin` (ödül/altın metni, ≥7:1).
- Hafif kip, `.phone.reduced-motion` ve `prefers-reduced-motion` yeni ışığı kapatır.
- **Ertelenen:** ateş böceği (aşama D); 14 px altı eski yazı boyutlarının kalanı; `img/susirala-bg.webp` hâlâ eski kuralda bağlı (görünmez), kaldırma aşama E.

## 6. Aşama D durumu (ateş böceği ve geçişler)

- **Tek ortak modül:** `js/atesBocegiIsik.js` (`window.AtesBocegiIsik`). Sayfada tek öğe (`.ates-isik`: nokta + hale, iki radial-gradient); konum yalnız `transform`, belirme yalnız `opacity`. box-shadow / filter / blur yok. (`.ab-isik` oyunun ışık çubuğu olduğu için ad `ates-isik`.)
- **Hareket (site.js'ten):** kıvrılarak gelme (Catmull-Rom), dokunulan yere gitme, boşta dolaşma; dolaşma bitince konar ve döngü durur (boşta rAF yok).
- **Yerler:** yükleme (spinner kalktı, sekiz çizerek dolaşır), Market (boş vitrin mesajı > sandık kapağı > başlık sağ üstü; kaydırınca yeni yere gider), Ayarlar (aktif satırın solu; satıra dokununca oraya gider), ana ekran (intro sonrası tek geçiş, 4,6 sn).
- **Kurallar:** hafif kip / `prefers-reduced-motion` = sabit (geçici kullanımlar hiç gösterilmez); gizli sekme, ekran dışı, kapalı panel, örtü = döngü durur; otomasyon altında gizli (`?isik=1` zorlar).
- **Geçişler:** ekran geçişi karanlıktan ışığa (gelen 0→1, 28 px, .07 s bekleme; hafif kipte anlık). Sandık açılışı: karanlık → tek ışık hüzmesi → sandık → ışık → ödül (1,56 sn; ödül/sandık mantığı aynı).
- **Pencereler:** birincil düğme açık `.birincil` sınıfıyla (`:first-of-type` kalktı).
- **Boş durumlar (E'de tamamlandı):** Market vitrini (D) ve kilitli Özel Bölümler kartı (Kaçış? / Sırala Dur seçim ekranları, E) ateş böceği alır. **Ertelenen:** çevrimdışı toast'ı.

## 7. Aşama E durumu (cila ve tutarlılık) — dönüşümün sonu

- **Yazı:** 14 px altındaki tüm arayüz yazıları `--fs-govde` (14 px) jetonuna bağlandı (58 `font-size` + 7 `font:` kısaltması). Kalanlar bilerek: market önizleme karosundaki "2" (tema önizleme çizimi, oyun alanı), SVG diyagram metni (SVG birimi), geliştirici FPS göstergesi.
- **Renk:** en sık tekrarlanan sabit renkler jetona bağlandı (`#EAF0FB`→`--yazi-1`, `#FFD166` ve `#FBE7AE`→`--altin`, `#A9B6D8` / `#B9C6E8` / `#9FB4E8`→`--yazi-2`, `#93A3C4`→`--yazi-3`; 86 yer). Oyun alanının kendi paletleri (tema renkleri, karo, yılan, şişe) jeton dışı kalır.
- **Ölü CSS:** `yukleDon`, `kcCrawl`, `ssYolAk`, `ssoHazir` animasyonları ve `ssYeniNode` içindeki box-shadow kaldırıldı; `img/susirala-bg.webp` kuralı kalktı (sw.js ve `cevrimdisiTest` listelerinden çıktı; `img/home-bg.webp` ile birlikte DOSYA elle silinecek).
- **Intro:** `--gece` + ızgara zemin, ışık `--isik` (ateş böceği sıcaklığı), neon yazı/çizgi parıltısı kalktı.
- **Gizlilik sayfası:** `css/jetonlar.css` jetonları (renk, boşluk, kose, yazı); bağlantılar `--isik`, 44 px geri bağlantısı, odak halkası.
- **Ateş böceği boş durumu:** Kaçış? ve Sırala Dur seçim ekranlarında Özel kart kilitliyse kilidin üstüne 5 sn konar (ekran başına tek).
- **Küçük ekran:** 360x640 ve 390x844'te ana ekran, ayarlar, market, envanter, tahta seçimi, mod seçimleri, Tempo Küp ve Karanlıkta Süzül ekranlarında yatay taşma, kesik yazı, 14 px altı yazı yok (ana ekran oyun kartı şeridi bilerek kayar).
- **Kalan:** 4 px tabanı dışı eski boşluk değerleri ve oyun alanı renkleri (test geometrisi sabit olduğu için dokunulmadı).

## 8. Görsel ince ayar (style.css `@@BLOK:F`)

- İpucu düğmeleri (Geri Al, Perde Aç, Şişe Ekle, ss/sso alt düğmeleri, kc bastan, hint) kutusuz: zemin/kenar/gölge yok; dokunma alanı ≥ 44 px, odak halkası korunur.
- Bölüm haritaları: geçilen yol oyun renginde soluk ışık (Kaçış yeşil, Sırala Dur mavi); sıradaki düğüm radial ışık + ateş böceği (`AtesBocegiIsik.haritaIsik`, sıradaki bölüm kilitli Özel kart ışığından önceliklidir); sabit dekor (hafif modda gizli); kesikli yol çok yavaş akar (`kcYolAk` 7 s, `ssYolAk` 8 s; stroke-dashoffset, perfTest'te yalnız bu ikisi için gerekçeli istisna; hafif/reduced-motion'da durur).
- Oyun içi: `--oyun-isik` alfa .26; Sırala Dur şişe rafı ışığı (`.ss-tahta::after`). Diğer oyunlarda uygun zemin bulunmadığından zorlanmadı.

## 9. Oyun ışığı (tek kaynak, rötuş turu)

- Her oyun ekranı yalnız `--oyun-renk` verir (rgb üçlüsü): 2048 mor, Kaçış yeşil, Tempo turuncu, Sırala mavi, Süzül sarı. `--oyun-isik` (tepeden yumuşak ışık) ve `--zemin-izgara-oyun` bu değerden türer (`css/jetonlar.css`, `.app-screen` üstünde çözülür). Yeni oyun ekranı: C1 `:is(#screen-…)` kuralına `--oyun-renk` ekle, başka ışık yazma.
- 2048 karoları mor rampa (2 → 2048 koyudan açığa; 256 ve sonrası açık zemin koyu yazı). Her karo yazısı ≥ 7:1. Tema seçiliyse karo ışığı `--tema-glow`, yoksa mor.
- Seçili / etkin durum oyunun ışığını alır (ör. Süzül bölge düğmesi sarı); temanın ikincil rengi seçim için kullanılmaz.

## 10. Giriş kartı (ilk açılış)

- Her oyun ilk girişte bir kez: ikon, oyun adı, iki cümle gerçek kural, tek düğme. Anahtar `ait_giris` (yeni; ilerleme sıfırlaması silmez). Yeniden: üst çubuktaki "?" (2048, Kaçış, Tempo, Sırala) ya da Süzül duraklat menüsünde "Nasıl oynanır".
- Ekran oturduktan 480 ms sonra açılır (hafif kipte 60 ms); bu sürede oyun başladıysa (Süzül) açılmaz. Açıkken dokunuş ve tuşlar oyuna geçmez, Tab kartta kalır, Esc / Enter / boşluk / kart dışı kapatır. Otomasyonda kendiliğinden açılmaz (`?giris=1` zorlar).
- Metin kuralı: kısa, Türkçe, klişe yok ("Hazır mısın?" gibi), hedef + temel kural + bitiş koşulu.

## 11. Başlangıç ve sonuç ekranları

- Süzül başlangıç: karartma alttan yukarı, sahne görünür kalır. Sıra: büyük çağrı ("Dokun ve başla", sıcak ışık) > denetim hapı > bölge satırı > not. Çağrının arkasında tek hale, yalnız opacity ile nefes alır.
- Sonuç başlıkları iki kelime iki satır: ilk kelime metin rengi, ikincisi oyunun rengi. Satır içi renk yazılmaz.
- Sonuç ekranında eylem düğmeleri başlıktan sonra gelir (`geceEylemGir`, .3 s, transform / opacity); duraklat menüsü anında açılır.
- Cümle düzeni: büyük harfli etiket ve "!" ile başlayan metin yok ("Yeşil yılanı kurtar").

## 12. Market

- Altın yalnız eylemde: Aç, fiyat, Kullan. Sekme, sayaç, geri sayım nötr / sessiz.
- Kutu, hediye, fiyat hapı kenarsız; kenar kalınlığı saydam olarak korunur (kart boyu ve önizleme konumları ölçüm testlerine bağlı, değiştirme).
- Etiketler cümle düzeninde; nadirlik küçük harf, rengi yeter.
- Tema oyun başına seçilir. Kayıt: `AppProgress.market.o = { oyun: temaId }`; `a` en çok kullanılan temadır (eşitlikte `varsayilan`). Ana ekran ve market parıltısı yalnız `a`'dan gelir: tek başına önde olan tema yoksa özgün ekran kalır.
- Oyun okuması `AppMarket.seciliId(oyun)` / `AppMarket.aktif(oyun, parca)`; oyunlar temayı başka yerden öğrenmez.
- Karo rakamı zeminine en az 6:1 (orta tonlu 512 / 1024 karolarında siyah ya da beyazın verdiği en yüksek oran). Desen, rakamın arkasında ve %22'yi aşmaz. 2048'den büyük karolar temanın 2048 rengini alır.
- Envanter: önce sahip olunanlar, sonra "Henüz sende yok" bölümü; ikisi de nadirliğe göre dizili (`varsayilan` en başta). Bölüm başlığı tek satır yazıdır, kutu değildir. Kart kenarı yalnız seçili temada görünür.
- Oyun sekmeleri yapışkandır; kaydırırken seçili oyun hep görünür. Oyun sekmesinde karo tek dokunuşla seçer. Hepsi sekmesinde kart, temanın kaç oyunda kullanıldığını yazar.
- Bugünün seçkisinde satılan kilitli karo kilit yerine altın simgesi taşır ve dokununca Mağaza'daki yerine götürür.
- Açılış maliyeti ortak geçişteki zorunlu yerleşimde (`slideForward` `void to.offsetWidth`); düzeltme bütün geçişleri etkiler, ayrı işte cihazda ölçerek.

## 13. Yılan ve görünümler (`js/yilanCiz.js`, tek kaynak)

- Oyun, Market önizlemesi ve Envanter aynı çizimi kullanır: `YilanCiz.stil(tema, deri, renk, kahraman, sira)` renk ve karakteri, `YilanCiz.kur(kap, {k, stil})` SVG'yi verir. Başka yerde yılan çizilmez.
- Yapı (alttan üste): sabit zemin gölgesi, kontur, kuyruk, yan ton (kenar), sırt tonu (orta), desen, sırt çizgisi, kafa, gözler. Gövde genişliği hücrenin 0,8'i; kafa ayrı biçim (yuvarlak / sivri) ve gövdeden en çok %10 geniş (yarı genişlik 0,43; gövde 0,40), kuyruk tam hücre boyunca incelir. Dönüşler yuvarlak birleşim.
- Gözler (yarıçap 0,104 hücre, kafanın dörtte biri; kumsal 1,12 katı): göz akı, iris (varsa), göz bebeği (yuvarlak ya da yarık), parıltı. Göz akı / kafa ≥ 3:1, kenar tonu / kontur ≥ 1,6:1, koyu gövdede siluet / tahta ≥ 1,6:1 (`tools/yilanGozTest.js`).
- Çizim bir kez kurulur. Kayma sırasında yalnız çizgi noktaları ve kafa / kuyruk `transform` özniteliği değişir; doku, gölge, desen yeniden hesaplanmaz.
- Mikro canlılık: seyrek göz kırpma ve kahramanın dil çıkarması (2–4,4 sn'de bir, tek yılan), yalnız transform. Ekran dışı, sekme gizli, kayma sürerken, hafif kip ve azaltılmış harekette yok.
- Kurtarılacak yılanın gövdesi her temada yeşildir, yalnız şeridi değil; aynı temada yeşile çalan başka yılan olabilir (Çini, Kumsal).
- Görünüm karakteri (desen adından gelir; nadir olan daha zengin): toprak benek + yarık göz; buz kırağı halkaları, sivri kafa; kumsal dalga bantları, iri göz; mürekkep mürekkep lekeleri, damla işareti; kiraz bant + parlaklık, kahramanda yaprak; sedef pembe / mavi hare; çini krem kontur, kobalt halka, lale; vitray komşu renkten cam bölmeler, kurşun çizgi; lav koyu kabuk plakaları arasından akkor, kor gözler. Kahraman her görünümde yeşil kalır.
- Market / Envanter önizlemesi tema başına bir kez çizilir, SVG metni data URL olarak `<img>` ile gösterilir (liste DOM'u küçülür).
- Kafa, gözler, kuyruk ucu ve dil paylaşılan `<defs>` tanımlarından `<use>` ile çoğaltılır. Renkler tanımda değil, yılanın kabındaki CSS değişkenlerinde (`--yk` kontur, `--yy` yan, `--ya` ana, ...): her yılanın rengi farklı olsa da biçim başına tek tanım. Görünüm aynı kalır, yalnız öğe sayısı düşer.
- **Ayrıntı seviyesi** (`YilanCiz.kur(kap, {ayrinti})`): çizim aynı, büyük bölümlerde yalnız katman eksilir.
  - `tam`: bütün desen katmanları, tam göz (ak, iris, bebek, parıltı), lav koru. Market, Envanter ve küçük bölümler her zaman tam.
  - `orta`: yalnız ana desen (ilk katman; görünümün kimliği kalır). Hafif kipte en az orta.
  - `sade` (yalın): kahraman dışındaki yılan 7 öğe: kontur, kafa (ana renk + kontur tek path), ana gövde, **görünümün ana desen çizgisi** (sırt şeridinin yerine: varsayılanda pul halkaları, vitrayda cam bölmeleri, lavda kabuk plakaları; görünüm kimliği sade bölümde de okunur), biraz iri göz akı ve tek bebek (görünümün iris rengi varsa onunla). İkincil desenler, gölge, yan ton, kafa süsü, burun, kuyruk inceltmesi ve göz kırpma yok; uçlar yuvarlak. Renk, kafa biçimi ve göz rengi görünümden gelir. Kahraman her seviyede tam kafa, yeşil vurgu ve dil (göz sade).
  - Seviyeyi `kacis.js kcAyrintiSec` bölüm başına bir kez seçer. İki bütçe de tutmalı: yılan katmanının DOM öğesi ≤ 1200 ve çizilen öğe (`<use>` gölge ağaçları dahil) ≤ 1400 (docs/PERFORMANS.md kural 4). Aşılırsa önce desen (`orta`), sonra göz ayrıntısı (`sade`) düşer.
  - Sonuç (ölçümle ayarlandı, hedef 6x yavaşlatmada eski çizimin en fazla 2 katı ve en fazla 250 ms): ilk ~50 bölüm (60 yılana kadar) tam ya da orta, daha büyükler sade. Varsayılan görünümde 250 bölümden tam 57, orta 6, sade 187. Tam ayrıntı yılan başına ~23 çizilen öğe (eski çizim ~4).
  - Sayım `YilanCiz.ogeSayisi`; `tools/yilanButceTest.js` her bölüm ve görünüm için hesabı, büyük bölümlerde gerçek DOM'u doğrular.

## 14. Kaçış tahtası ve gece ormanı

- Tahta: derin gece zemini `--kc-zemin` (#14211A), tepeden oyunun yeşili %10, tek katman çok ince statik nokta dokusu, 3 px soluk kenar (çerçeve boyu hesabı 3 px kenara bağlı) + iç gölge. Hücreler silik yuvarlak kare; ızgara yılanların altında kalır.
- Orman (`#kcOrman`, `buildOrman`): ekranın en arka katmanı (z-index −1), `pointer-events:none`, ışık yaymaz, renkleri zeminin koyu yeşilleri. Statik: köşe dalları, eğrelti, ot şeridi. Hareketli en çok 8 öğe: 2 dal salınımı (±1,3°, 11–13 sn), 4 süzülen yaprak, 2 polen; yalnız transform / opacity.
- Durma: ekran dışı (core.js `ekranUyut`), sonuç / kayıp perdesi (MutationObserver, WAAPI duraklatma; `:has()` stil hesabını büyüttüğü için kullanılmadı), hafif kip ve azaltılmış hareket (animasyon yok, statik süs kalır).

## 15. Günün görevi (`js/gunluk.js`, style.css `@@BLOK:N`)

- Ana ekranda yalnız küçük bir takvim simgesi vardır (sol üst, 44 px dokunma alanı, 28 px çizgi, altın sayacıyla aynı hizada). Kutusu ve ışığı yoktur; oyun kartlarını ve alttaki eylemleri itmez. Takvimdeki iki nokta günün iki bölümüdür: biten bölüm `--isik`, ikisi bitince onay işareti.
- Kilitliyken simge `--yazi-soluk` tonunda ve kilitlidir. Dokununca altında küçük bir kutu iki koşulu yazar; geçilen koşul işaretlidir. Kutu dışarı dokununca, Escape ile ya da ekran değişince kapanır.
- Görev ekranının vurgusu ateş böceği ışığıdır (`--isik`): seri sayısı `--fs-hero`, 7 günlük yol (dolu / yarım / boş nokta; 7. gün altın renkli bonus), iki bölüm TEK kartta ince çizgiyle ayrılır. Biten satırda ok yerine onay işareti vardır.

## 17. Ateş böceği çizimi (`js/bocekCiz.js`, tek kaynak)

- Yandan görünüş: baş ve göz, iki kıvrık anten, göğüs kalkanı, açık kın kanatları, iki yarı saydam uçuş kanadı, bacaklar, ışık veren üç boğum. Süzül tuvali, gezen ışık, market önizlemesi ve ana ekran simgesi aynı şekilleri kullanır; renkler temadan gelir. Simge üreticiden yazılır: `node tools/bocekCizTest.js --simge`.
- Uçarken kanat çırpar, gidiş yönüne döner, dikey hızla eğilir, ardında minik yıldızlar bırakır (sabit havuz: gezen ışıkta 8, Süzül'de 12). Konunca kanatlarını kapatır; feneri yaklaşık 20 sn yumuşak nabız atar, sonra sabit kalır.
- Hafif kip ve azaltılmış harekette yıldız ve nabız yoktur, kanat durur.

## 16. Kutlama, kaybetme ve geçişler (`js/gecis.js`, style.css `@@BLOK:K`)

- Kutlama kartsızdır: karanlık, oyunun tek ışığı, sırayla oturan 3 kalp / yıldız, "Bölüm 12 / tamamlandı", altın ve sıradaki bölüme yürüyen ışık. Çizgi `BOLUM_GECIS_MS` içinde dolar; 350 ms'den sonraki dokunuş beklemeden geçirir. Konfeti ve övgü sözü yok.
- Kaybetme: sonuç başlığı, tek cümle bilgi, dolu "Tekrar dene", çerçevesiz ikinci yol. İkinci şans penceresi aynı dilde ve o anki oyunun rengindedir; iki düğme aynı boydadır.
- Haritaya dönüş: son 2,4 düğümlük yol 460 ms'de kayar, son oynanan (yeni geçildiyse sıradaki) düğüm iki kez parlar. Dokunuş kaymayı anında bitirir.
- Ekran geçişi yön taşır: ana ekrandan girerken 28 px aşağıdan yukarı, içerideki adımlarda yandan; geri dönüş tersi.
- Ses: olay adı → ses `js/core.js` `SES_OLAY` (dokun, hamle, tamam, hata, kazan, kaybet, odul, seri); re majör pentatonik, tek alçak geçiren süzgeç. Oyuna özgü sesler (döküm, bomba, tava…) aynı süzgeçten geçer.
- Hafif kip ve azaltılmış harekette bütün hareketler kalkar, son hâl hemen görünür; harita doğrudan yerinde açılır.
