# Sıralama (Google Play Games)

Hedef 2048 (5x5 tahta), Tempo Küp ve Karanlıkta Süzül için sıralama tabloları. Kod hazır, kimlikler boş. Kimlikler girilene kadar sıralama kapalıdır: SDK başlatılmaz, düğmeler görünmez, oyun aynen çalışır.

## Nasıl çalışır

- Tek tablo günlük, haftalık ve tüm zamanlar sıralamasını birlikte tutar. Play ekranında üst menüden seçilir. Ayrı tablo açılmaz. Günlük tablo UTC-7 gece yarısı (Türkiye 10.00) sıfırlanır.
- Giriş zorunlu değildir ve kendiliğinden istenmez. Oyuncu Ayarlar > Sıralama > **Google Play Games ile bağlan** düğmesiyle bağlanır. Play Games'i zaten kullanan oyuncu açılışta sessizce bağlı gelebilir.
- **Sıralama** düğmesi koşu sonu ekranındadır. Yalnız giriş yapılmış ve çevrimiçiyken görünür.
- Puan yalnız koşu bitince gönderilir. Gönderilemeyen puan aynı sıralama günü içinde yeniden denenir, ertesi gün atılır.
- 2048'de yalnız 5x5 tahta sayılır. O tahta herkeste baştan açıktır, büyük tahtalar daha çok puan verir ve sıralamayı bozar.
- Bariz imkânsız puanlar gönderilmez (`js/siralama.js`, `makulMu`). Kesin koruma değildir. Asıl sınır Play Console'daki puan sınırı ve kurcalama korumasıdır.

| Dosya | Görevi |
|---|---|
| `js/siralamaAyar.js` | Uygulama ve tablo kimlikleri. **Tek ayar dosyası.** |
| `js/siralama.js` | Giriş, gönderim, düğmeler |
| `android/.../SiralamaEklenti.java` | Yerel köprü (`play-services-games-v2` 22.1.0) |
| `android/.../OyunUygulama.java` | Kimlik varsa SDK'yı başlatır |
| `android/.../values/siralama.xml` | `npm run sync` üretir, elle düzenlenmez |

Hazır Capacitor eklentisi kullanılmadı. Bakılan eklentilerin çoğu Capacitor 5'te kalmış, Capacitor 9 ile uyumu doğrulanan ve bakımı süren bir seçenek bulunamadı.

## Senin yapacakların

### 1. SHA-1 parmak izlerini al

İki parmak izi gerekir:

1. **Play uygulama imzalama anahtarı.** Play Console > Test edin ve yayınlayın > Kurulum > Uygulama imzalama > *Uygulama imzalama anahtarı sertifikası* > SHA-1. Play'den inen sürüm bununla imzalıdır, asıl gerekli olan budur.
2. **Yükleme anahtarı.** Aynı sayfada *Yükleme anahtarı sertifikası* > SHA-1. Bilgisayardan telefona elle kurduğun imzalı sürüm için.

Debug sürümünde de denemek istersen debug anahtarının SHA-1'i:

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore "$env:USERPROFILE\.android\debug.keystore" -alias androiddebugkey -storepass android
```

Yanlış ya da eksik SHA-1 en sık görülen hatadır. Belirtisi: bağlan düğmesi çalışır ama giriş hep başarısız olur.

### 2. Play Games projesini oluştur

1. Play Console > uygulama > **Kullanıcı sayısını artırın > Play Games Hizmetleri > Kurulum ve yönetim > Yapılandırma**. (Menü adı İngilizcede *Grow users > Play Games Services > Setup and management > Configuration*.)
2. "Oyunum Google API'lerini kullanmıyor" seçeneğiyle yeni proje oluştur.
3. Yönlendirilen Google Cloud projesinde **Play Games Services API**'yi etkinleştir.
4. **OAuth izin ekranı**nı doldur, `games` ve `games_lite` kapsamlarını ekle ve **yayınla**. Test durumunda kalırsa yalnız eklediğin hesaplar girebilir.

### 3. Kimlik bilgilerini (OAuth) ekle

Yapılandırma sayfasında **Kimlik bilgisi ekle > Android**. Her SHA-1 için ayrı bir tane:

1. **OAuth istemcisi oluştur** > Android.
2. Paket adı: `com.alehte.allintogether`
3. SHA-1: 1. adımdaki parmak izi.
4. Play Console'a dönüp istemciyi seç, kaydet.

### 4. Üç sıralama tablosunu oluştur

Play Games Hizmetleri > Kurulum ve yönetim > **Sıralama tabloları > Oluştur**. Üçünde de biçim *Sayısal*, ondalık 0, sıralama *Büyük olan iyi*, kurcalama koruması açık. Sıralama yönü yayından sonra değiştirilemez.

| Ad | Üst sınır | `siralamaAyar.js` alanı |
|---|---|---|
| Hedef 2048 | 20000000 | `h2048` |
| Tempo Küp | 5000000 | `tempo` |
| Karanlıkta Süzül | 2000000 | `ates` |

Alt sınır: 1. Simge: 512x512 PNG, yazısız.

### 5. Kimlikleri gir

`js/siralamaAyar.js` içinde:

- `UYGULAMA_ID`: Yapılandırma sayfasında oyun adının altındaki **Proje kimliği** (yalnız rakam).
- `TABLOLAR`: sıralama tablolarının kimlikleri (`CgkI...`).

Sonra:

```powershell
npm run sync
```

Çıktıda `siralama.xml: proje <numara>` yazmalı. `KAPALI` yazıyorsa kimlik biçimi hatalıdır.

### 6. Test et

1. Play Games Hizmetleri > Kurulum ve yönetim > **Test kullanıcıları**: kendi hesabını ekle. Yayınlanmamış yapılandırma yalnız bu hesaplarda çalışır. Erişim birkaç saat sürebilir.
2. Kapalı test kanalından kur, Ayarlar > Sıralama'dan bağlan, bir koşu bitir, **Sıralama**'ya dokun.

### 7. Yayınla

1. Play Games Hizmetleri > Kurulum ve yönetim > **Yayınlama**: önce buradan yayınla. Tablolar birlikte yayına girer.
2. Uygulama sürümünü en az 2 saat sonra yayınla.
3. Uygulamayı yayınlamadan önce aşağıdaki formu ve gizlilik politikasını güncelle.

## Veri güvenliği formu

Play Console > Uygulama içeriği > Veri güvenliği. Mevcut AdMob beyanı aynen kalır. Sıralamalı sürüm için şunlar eklenir:

| Veri türü | Toplanıyor | Paylaşılıyor | Zorunlu mu | Amaç |
|---|---|---|---|---|
| Kişisel bilgiler > **Kullanıcı kimlikleri** (Play Games oyuncu kimliği, oyuncu adı ve avatar) | Evet | Hayır | İsteğe bağlı | Uygulama işlevi, hesap yönetimi |
| Uygulama etkinliği > **Uygulama etkileşimleri / diğer işlemler** (oyun puanı) | Evet | Hayır | İsteğe bağlı | Uygulama işlevi |
| Uygulama bilgileri ve performans > **Kilitlenme günlükleri, teşhis** (SDK'nın kendi teşhisi) | Evet | Hayır | Zorunlu | Analiz |

- Aktarımda şifreleme: **Evet** (HTTPS).
- Silme isteği: oyuncu verisini Play Games profilinden ya da Google hesabından siler. Oyunun kendi sunucusu yoktur.
- "Paylaşılıyor: Hayır" yanıtı, Google'ın burada hizmet sağlayıcı sayılmasına dayanır. Google'ın veri toplama sayfası hangi türün nasıl işaretleneceğini tek tek söylemez ve yanıtın sorumluluğunu geliştiriciye bırakır. Formu göndermeden önce [sayfayı](https://developer.android.com/games/pgs/data-collection) bir kez okumalısın.

`gizlilik.html` ve `gizlilik-politikasi.md` bu bilgilerle güncellendi.

## Kaynaklar

- https://developer.android.com/games/pgs/console/setup
- https://developer.android.com/games/pgs/android/android-signin
- https://developer.android.com/games/pgs/leaderboards
- https://developer.android.com/games/pgs/console/publish
- https://developer.android.com/games/pgs/data-collection
