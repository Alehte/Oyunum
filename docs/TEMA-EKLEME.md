# Tema ekleme

Yeni tema her seferinde aynı adımlarla eklenir. Bir tema beş oyunun tamamını, ana ekran parıltısını ve market önizlemesini kapsar. Eksik kalan parça hata vermez, oyunda sessizce varsayılana düşer. Bu yüzden 6. adımdaki testler atlanmaz.

## 1. Kademe ve kimlik

| Kademe (`nadirlik`) | Fiyat | Beklenen zenginlik |
|---|---|---|
| `siradan` | 800 | Düz renkler. Desen ve şişe silueti yok. Kapak `mantar` ya da `duz`. |
| `nadir` | 1800 | Kendine ait şişe silueti, parlama. Tek ve silik bir desen olabilir. |
| `ender` | 4000 | Siluet, karoda ve blokta desen, çok renkli iz (`damla` ya da `baklava`), yılanda motif. |
| `efsanevi` | 8000 | Ender kademesinin tamamı ve hareket. Hareketin CSS'i ayrı yazılır, başka kademede hareket olmaz. |

- `id` küçük harf, Türkçe karaktersiz. Kayıtlara yazıldığı için sonradan değiştirilmez.
- Renk ailesi katalogdakilerden ayrı olmalı. Bugünkü aileler: kahverengi, buz mavisi, kum ve turkuaz, sarı, indigo, kiraz, pembe sedef, kara ve gümüş, krem ve kobalt, çok renkli cam, zümrüt ve altın, turuncu lav.
- Yeşil gövdeli yılan teması yapılmaz. Kaçış'ta yeşil, kurtarılacak yılanın rengidir.

## 2. Katalog: `js/marketKatalog.js`

Tema, kendi kademesinin sonuna eklenir. Alanlar:

| Alan | Nerede görünür | Kural |
|---|---|---|
| `ton.css` | Ana ekran ve market parıltısı | Yarı saydam üç duraklı `linear-gradient`. |
| `karo` | Hedef 2048 | `zemin`, 11 sayı, `wild`, `kilit`, `duvar`. Rakam zeminine en az 4,5:1, hedef 6:1. 2048'den büyük karolar 2048 rengini alır. |
| `deri.govde` | Kaçış | 4 renk ve kontur. |
| `deri.hedef` | Kaçış, kahraman | `vurgu` yeşil olmalı. Değilse `market.js` temayı devre dışı bırakır. Gövde rengi de yeşil olmalı (ton 85–160) ve öteki yılanların tonundan ayrılmalı; `temaTamlikTest.js` denetler. |
| `blok` | Tempo Küp | 7 ayrı renk, `kenar`, `koseYaricap`, `parlama`. Renkler boş hücreden ayrılmalı. |
| `sise` | Sırala Dur | `cam`, `kenar`, `kapak`, `kapakRenk`, nadir ve üstünde `siluet`. Sıvı renkleri değişmez. |
| `isik` | Karanlıkta Süzül | `isik`, `toz`, `vurgu`, `karanlik`, `iz`, 4 `bolgeler` tonu, `engel`, `uzak`, `govde`, `halo`, `haloHalka`, `tehlike`. |

## 3. Kod tarafı

1. `js/yilanCiz.js`, `KARAKTER.<id>`: yılanın deseni, göz ve kafa işareti. En çok 4 desen katmanı.
2. `js/atesBocegiOyun.js`, `TEMA_CUMLE.<id>`: en çok 6 kelimelik bölge seçim cümlesi.
3. Yeni siluet gerekiyorsa `js/market.js`, `SILUETLER`: 100x100 kutuda kapalı yol. Ağız üstte, sıvı okunacak kadar geniş bir bel.
4. Yeni desen gerekiyorsa `style.css`, `[data-motif="<ad>"]`: 24x24 SVG maskesi.
5. `sw.js` içindeki `SURUM` artırılır.

## 4. Önce bütün oyunlarda

Tema önce "Hepsi" sekmesinden beş oyuna birden uygulanır ve her oyunda bakılır. Sorun kalmadıysa oyun başına seçime geçilir. Bunun için ek kod gerekmez: envanter sekmeleri, "Hepsine uygula" ve ana ekran parıltısı listeyi katalogdan okur.

## 5. Kutu ve seçki

Kutu olasılıkları kademeye bağlıdır, temaya değil. Kademeye tema eklemek toplamı değiştirmez, yalnız kademe içindeki payı böler. `SANDIKLAR` değerlerine dokunulmaz. Günün Seçkisi yeni temayı kendiliğinden kapsar.

## 6. Testler

```
node tools/temaTamlikTest.js            eksik parça, siluet, desen, kademe kuralları (Chrome gerekmez)
node tools/kontrastDenetim.js           karo rakamları
node tools/yilanGozTest.js              göz ve kontur okunurluğu
node tools/atesBocegiTemaTest.js        Süzül kontrastları, temalar arası fark, market önizlemesi
node tools/oyunTemaTest.js              oyun başına seçim ve kayıt göçü
node tools/marketAkisTest.js            satın alma, Kullan, sekmeler
node tools/sandikTest.js                kutu dağılımı
```

Renk ayarı yaparken `CHROME_YOK=1` ortam değişkeni `atesBocegiTemaTest.js`'in tarayıcı denemelerini atlar ve sonuç bir saniyede gelir. Son koşu değişkensiz yapılır.

Sık düşülen yerler:

- Süzül bölge tonu fazla açıksa bomba kenarı 3:1'in altına iner. Tonu koyulaştır.
- Dört bölge tonu birbirinden en az CIEDE2000 5, tema diğer temalardan ortalama en az 6 ayrılmalı.
- Koyu gövdede koyu göz akı kaybolur. Gözü açık renkte tut.
- Desen rakamın arkasındadır ve %22 opaklığı geçmez.

## 7. Gözle denetim

Beş oyun ve envanter, 320x568 ve 390x844'te açılır. Bakılacaklar: rakamlar, kahraman yılanın ayrılması, blokların boş hücreden ayrılması, dolu ve boş şişe, toz ile bomba farkı, önizleme karosu.
