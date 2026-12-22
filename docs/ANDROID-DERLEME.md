# Android uygulaması: kurulum, AAB üretme ve imzalama (Windows + Android Studio)

Bu rehber, projeyi **başka bir Windows bilgisayarda `git clone` ile** açıp Google Play'e
yüklenecek imzalı AAB dosyasını üretmek içindir. Adımları sırayla izle.

Proje bilgileri:

| Alan | Değer |
|---|---|
| Paket adı (appId) | `com.alehte.allintogether` |
| Uygulama adı | `AllTogether` |
| versionCode / versionName | `2` / `1.0.1` (`android/app/build.gradle`) |
| minSdk / targetSdk / compileSdk | 26 / 37 / 37 (`android/variables.gradle`) |
| Capacitor | 9.1.0, AdMob eklentisi `@capacitor-community/admob` 9.0.0 |
| Gradle / Android Gradle Plugin | 9.8.2 / 9.4.1 (JDK 21 ister) |

---

## 1. Gerekli programları kur (bir kez)

1. **Git for Windows**: https://git-scm.com/download/win. Varsayılan ayarlarla kur.
2. **Node.js 24 LTS ya da daha yeni**: https://nodejs.org. "LTS" sürümünü indir, kur.
   Capacitor 9 en az Node 24 ister. Kurduktan sonra yeni bir PowerShell aç ve denetle:
   ```powershell
   node -v    # v24.x.x ya da üstü olmalı
   npm -v
   ```
3. **Android Studio** (güncel kararlı sürüm): https://developer.android.com/studio.
   Kurulum sihirbazında "Standard" seç. Android SDK ve gömülü JDK 21 (JetBrains Runtime) birlikte gelir.
   Ayrıca JDK kurman gerekmez.
4. Android Studio açılınca **More Actions > SDK Manager**:
   - *SDK Platforms* sekmesinde **Android API 37** işaretli olsun.
   - *SDK Tools* sekmesinde **Android SDK Build-Tools** ve **Android SDK Platform-Tools** işaretli olsun.
   - **Apply** ile indir.

## 2. Projeyi indir ve hazırla

PowerShell'de:

```powershell
cd C:\Users\<kullanici>\Desktop
git clone <depo-adresi> Proje
cd Proje
npm install
npm run sync
```

- `npm install`: Capacitor ve AdMob eklentisini `node_modules/` içine kurar (`package-lock.json`'daki sürümlerle).
- `npm run sync`: önce `tools/wwwHazirla.js` çalışır. Oyun dosyalarını `www/` içine toplar, eksik dosya
  varsa hata verir. AdMob uygulama kimliğini `js/reklamAyar.js`'teki `REKLAM_TEST` bayrağına göre
  `android/app/src/main/res/values/admob.xml` dosyasına yazar. Sonra `npx cap sync android` çalışır.
  `www/` içeriğini Android projesine kopyalar, eklentileri bağlar.
- Temiz klonda bu iki komut **zorunludur**. `www/`, `node_modules/`, Android `assets/public` ve
  `capacitor-cordova-android-plugins/` depoda yoktur, bu komutlarla oluşur.
- Oyun dosyalarında (`js/`, `index.html`, `style.css`...) her değişiklikten sonra `npm run sync` komutunu yeniden çalıştır.

## 3. Android Studio'da aç

```powershell
npm run ac
```

(ya da Android Studio > **Open** > `Proje\android` klasörü).

1. İlk açılışta Gradle eşitlemesi (sync) birkaç dakika sürer, internet gerekir.
2. Hata olursa **File > Settings > Build, Execution, Deployment > Build Tools > Gradle >
   Gradle JDK** değerini Android Studio'nun gömülü JDK'sı (`jbr-21`) yap ve yeniden eşitle.
3. "local.properties" dosyasını Android Studio kendisi oluşturur. Bu dosya commit'lenmez.

## 4. Telefonda / emülatörde dene (test reklamları)

Bu sürüm **kapalı test** içindir: `js/reklamAyar.js` içinde `REKLAM_TEST = true`. Google'ın test
reklam kimlikleri kullanılır, reklamlarda "Test Ad" yazar. Gerçek kimlikler kodda durur ama kullanılmaz.

1. Telefonda Geliştirici seçenekleri > USB hata ayıklama açık olsun, USB ile bağla
   (ya da Android Studio > Device Manager ile bir emülatör oluştur).
2. Üst çubukta cihazı seç, yeşil **Run** düğmesine bas.

Denetim listesi:

- [ ] Uygulama açılıyor, simge ve uygulama adı doğru ("AllTogether"), açılış ekranı koyu lacivert.
- [ ] Market > "Reklam izle +200 altın": test ödüllü reklamı açılıyor. **Sonuna kadar izleyip kapatınca**
      altın ekleniyor, sayaç (x/3) artıyor.
- [ ] Aynı reklamı **ödül gelmeden kapat**: altın eklenmiyor.
- [ ] Kaçış? ipucu (reklam seçeneği), Sırala Dur jokerleri, ikinci şans pencereleri: ödül yalnız izleme bitince.
- [ ] Kaçış? / Sırala Dur'da 3. bölümden sonra, kurallara uyan anda test geçiş reklamı çıkıyor, kapanınca oyun devam ediyor.
- [ ] **Uçak modunda** uygulamayı kapatıp yeniden aç: oyunlar çalışıyor. Reklam düğmeleri "Reklam hazır değil"
      olarak pasif görünüyor, hiçbir ekran takılmıyor.
- [ ] Reklam açılmışken ana ekran tuşuyla çık, uygulamayı kapat (son uygulamalardan kaydır), yeniden aç:
      ödül verilmemiş olmalı, oyun normal açılmalı.
- [ ] İlerleme korunuyor: biraz oyna, uygulamayı tamamen kapat, yeniden aç. Altın, bölümler ve rekorlar yerinde olmalı.
      Aynı versionCode ile yeniden "Run" (üzerine kurulum) yap, ilerleme yine yerinde olmalı.
- [ ] Telefonun geri tuşu: açık pencereyi kapatıyor, ana ekranda uygulamadan çıkıyor.
- [ ] Ayarlar > Hakkında: Türkiye'de "Reklam gizlilik seçenekleri" satırı görünmez. Bu satır yalnız AB gibi
      rızanın zorunlu olduğu bölgelerde görünür ve rıza formunu yeniden açar.
- [ ] Reklam yüklenemezse düğmeler "Reklam hazır değil" olarak kalır. İki durum var:
      - Uygulama uçak modunda açıldıysa rıza/başlatma adımı başarısız olur. Ağ geri gelince ya da uygulama
        ön plana dönünce bu adım yeniden denenir (oturumda en çok 3 kez).
      - Başlatma tamam ama reklam yüklenemediyse yükleme 30 sn'den 5 dk'ya kadar artan aralıklarla yeniden denenir.

Not: Rıza (UMP) formu Türkiye'den açılmaz, çünkü form yalnız AB/EEA ve benzeri bölgelerde gösterilir.
AB'de test için AdMob konsolunda **Privacy & messaging** altında GDPR mesajı yayınlanmış olmalı. Ayrıca bir
AB VPN'i ya da UMP hata ayıklama coğrafyası gerekir. Bu sürümde kod hata ayıklama coğrafyası açmaz.

## 5. İmzalı AAB üret (Play'e yüklenecek dosya)

**Bu adımda PWABuilder'ın verdiği anahtar gerekir.** Uygulama Play'e daha önce PWABuilder ile
`com.alehte.allintogether` paket adıyla yüklendi. Play bu yüzden yeni AAB'nin de **aynı yükleme
anahtarıyla** (upload key) imzalanmasını ister. Gerekenler, PWABuilder'ın indirdiği zip'te:

- `signing.keystore` (anahtar deposu dosyası)
- `signing-key-info.txt`. İçinde **Key store password**, **Key alias** ve **Key password** yazar.
  PWABuilder'ın varsayılan alias'ı genelde `my-key-alias`'tır, ama dosyadaki değeri kullan.

Anahtar dosyasını **proje klasörünün dışında** tut (örnek: `C:\Anahtarlar\signing.keystore`).
`.gitignore` `*.keystore`, `*.jks` ve `signing-key-info.txt` dosyalarını dışlar, yine de proje klasörüne koyma.
Anahtarı kaybedersen Play Console'dan yükleme anahtarı sıfırlama istemen gerekir.

### 5.1 (Önerilir) Doğru anahtar mı, denetle

PowerShell'de, Android Studio'nun gömülü JDK'sındaki `keytool` ile:

```powershell
& "C:\Program Files\Android\Android Studio\jbr\bin\keytool.exe" -list -v -keystore C:\Anahtarlar\signing.keystore -alias <signing-key-info.txt-teki-alias>
```

`<signing-key-info.txt-teki-alias>` yerine dosyadaki Key alias değerini yaz (örnek: `my-key-alias`).

Çıkan **SHA-1** ya da **SHA-256** parmak izini Play Console > uygulama > **Test edin ve yayınlayın > Uygulama bütünlüğü >
Uygulama imzalama** sayfasındaki **Yükleme anahtarı sertifikası** ile karşılaştır. Aynı olmalı.

### 5.2 AAB'yi üret

1. Android Studio > **Build > Generate Signed App Bundle or APK...**
2. **Android App Bundle** seç > Next.
3. **Key store path**: `C:\Anahtarlar\signing.keystore`
   **Key store password**: signing-key-info.txt'teki değer
   **Key alias**: signing-key-info.txt'teki alias
   **Key password**: signing-key-info.txt'teki değer
   "Remember passwords" işaretleme (ortak bilgisayarsa). "Export encrypted key" gerekmez.
   Uygulama zaten Play App Signing'de.
4. Next > Build variant **release** > **Create**.
5. Bittiğinde çıkan bildirimdeki **locate** bağlantısı dosyayı gösterir:
   `android\app\release\app-release.aab`. Bu klasör commit'lenmez.

## 6. Play Console'a yükle

0. Yüklemeden önce Play Console > **App bundle gezgini** sayfasında şimdiye kadar yüklenmiş en yüksek
   versionCode'a bak. 1 değilse `android/app/build.gradle` içindeki `versionCode`'u ondan büyük yap.
1. Play Console > uygulama > **Test edin ve yayınlayın > Kapalı test** > ilgili kanal > **Yeni sürüm oluştur**.
2. `app-release.aab` dosyasını yükle. versionCode 2 olduğu için önceki (1) sürümün üstüne kabul edilir.
3. Sürüm notunu yaz, incelemeye gönder.
4. Yeni sürüm Play'de **YAYINLANDIKTAN sonra** repo kökündeki `surum.json` (`versionCode` / `versionName`, build.gradle ile aynı)
   güncellenip push edilir; 1.0.6 ve öncesindeki "Yeni sürüm var" kartı bunu okur (sonraki sürümler Play içi güncelleme kullanır).
   Yayın öncesi güncellenirse o sürümdeki oyuncular henüz inemeyen bir sürüm için uyarılır. Dosya GitHub Pages ile yayınlanır: https://alehte.github.io/Oyunum/surum.json

Her yeni yüklemede `android/app/build.gradle` içindeki `versionCode` değerini **bir artır**
(3, 4, ...). `versionName` görünen sürümdür, istediğin gibi değiştirebilirsin.

### 6.1 Play içi esnek güncelleme

Eklenti: `@capawesome/capacitor-app-update` 9.0.0 (Capacitor 9 için; Google Play Core `app-update` 2.1.0). Kod: `js/guncelleme.js`.
Açılışta yeni sürüm varsa Google'ın esnek güncelleme penceresi çıkar, indirme arkada sürer, bitince ana ekranda "Yeniden başlat"
düğmesi görünür. Reddedilirse uygulama yeniden açılana kadar sorulmaz. Web'de ve Play dışı kurulumda hiçbir şey olmaz.

Yalnız Play'den kurulan uygulamada çalışır (Android Studio'dan kurulan APK'da pencere çıkmaz). Deneme:

1. Bu kodu içeren bir AAB'yi (ör. versionCode 8) **Dahili test** ya da **Dahili uygulama paylaşımı** ile yükle, telefona Play bağlantısından kur.
2. Yalnız versionCode'u artırılmış ikinci bir AAB'yi (9) aynı yolla yükle. Dahili paylaşımda yeni bağlantıyı aç ama **Güncelle'ye basma**, geri dön.
3. Uygulamayı kapatıp yeniden aç. Pencere gelmezse Play Store > profil > **Uygulamaları ve cihazı yönet** sayfasını bir kez aç: Play
   güncellemeyi o zaman fark eder.
4. "Güncelle" de, oyun oynamayı sürdür. İndirme bitince ana ekrandaki "Yeniden başlat"a bas; uygulama yeni sürümle açılmalı, ilerleme durmalı.
5. Aynı denemeyi "Hayır, teşekkürler" ile yap: aynı oturumda bir daha sorulmamalı, uygulama yeniden açılınca sorulmalı.

## 7. Gerçek reklamlara geçiş (kapalı test bittikten sonra, ŞİMDİ DEĞİL)

1. `js/reklamAyar.js` içinde `var REKLAM_TEST = true;` satırını `false` yap. Tek anahtar budur:
   birim kimlikleri, `isTesting` ve Android'deki AdMob uygulama kimliği bu bayrağa bağlı.
2. `npm run sync` çalıştır. Komut `admob.xml`'e gerçek uygulama kimliğini yazar.
3. versionCode'u artır, 5. adımla AAB üret.
4. **Kendi reklamına asla tıklama.** Gerçek kimlikle cihazında deneme yapacaksan cihazını AdMob konsolunda
   test cihazı olarak ekle.

## 8. Bilmen gerekenler

- **Eski kapalı test ilerlemesi taşınmaz.** PWABuilder (TWA) sürümü oyunu Chrome içinde
  `alehte.github.io` adresinden çalıştırıyordu. İlerleme Chrome'un sitesi için tutuluyordu. Capacitor
  sürümü oyunu uygulamanın kendi WebView'ında `https://localhost` adresinden açar. Bu ayrı bir depolama
  alanıdır, bu yüzden testçiler versionCode 2'ye güncelleyince altın ve ilerlemeleri sıfırdan başlar.
  Kapalı testçilere bunu söyle.
- **`capacitor.config.json` içine `server.hostname` ya da `androidScheme` EKLEME, değiştirme.** Köken
  değişirse bu sürümden sonraki tüm oyuncuların ilerlemesi kaybolur.
- Uygulamada servis çalışanı (service worker) kayıt edilmez, dosyalar paketin içindedir. Web/PWA sürümü aynı kalır.
- Uygulamada geliştirme kancaları kapalıdır: `?reklamTest`, `?kalite`, `?enYuksekBolge`, `bolgeGit`,
  `Game2048._test`, `?fps`, `?gelistirme`.
- `MainActivity` dikey ekrana kilitlidir (`android:screenOrientation="portrait"`, `manifest.json` ile aynı).
- `AndroidManifest.xml` şunları içerir: `INTERNET` izni,
  `com.google.android.gms.permission.AD_ID` izni ve `com.google.android.gms.ads.APPLICATION_ID`
  meta-data (`@string/admob_app_id`). Play Console'da **Reklam kimliği** beyanını "Evet, reklam için kullanılıyor" yap.

## 9. Senin yapacakların (kod dışında)

- `app-ads.txt`: Alehte.github.io kök alanına (AdMob > Apps > app-ads.txt satırı).
- Gizlilik politikası: reklam, AdMob, reklam kimliği ve UMP rızası bilgisiyle güncelle (`gizlilik.html` + `gizlilik-politikasi.md`).
- Play Console: **Uygulama içeriği > Reklamlar** beyanı ("Uygulamam reklam içeriyor").
- **Veri güvenliği** formu: cihaz kimliği / reklam kimliği toplanıyor ve reklam amacıyla Google ile paylaşılıyor.
- AdMob > **Privacy & messaging**: GDPR rıza mesajını oluşturup yayınla (UMP formu buradan gelir).
- Mağaza ve site metinleri, satıcı (trader) durumu.
