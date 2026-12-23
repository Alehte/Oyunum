// siralamaAyar.js — Google Play Games sıralama kimlikleri TEK yerde. Kurulum adımları: docs/SIRALAMA.md
//
// UYGULAMA_ID : Play Console > Play Games Services > Yapılandırma'daki "Proje kimliği" (yalnız rakam).
//               tools/wwwHazirla.js bunu android/…/values/siralama.xml dosyasına yazar (npm run sync).
// TABLOLAR    : her sıralama tablosunun kimliği ("CgkI…"). Tek tablo günlük, haftalık ve tüm zamanları kapsar.
//
// Yer tutucu ('YAPISTIR_ID') kaldıkça sıralama KAPALIDIR: SDK başlatılmaz, düğmeler gizli kalır, oyun aynen çalışır.
window.SiralamaAyar = (function () {
  'use strict';
  var UYGULAMA_ID = 'YAPISTIR_ID';
  var TABLOLAR = {
    h2048: 'YAPISTIR_ID',      // Hedef 2048 (yalnız 5x5 tahta: herkeste baştan açık, büyük tahtalar daha çok puan verir)
    tempo: 'YAPISTIR_ID',      // Tempo Küp
    ates:  'YAPISTIR_ID'       // Karanlıkta Süzül
  };
  function uygulamaId() { return /^\d{6,20}$/.test(UYGULAMA_ID) ? UYGULAMA_ID : ''; }
  function tablo(oyun) { var t = TABLOLAR[oyun]; return typeof t === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(t) && t !== 'YAPISTIR_ID' ? t : ''; }
  return { uygulamaId: uygulamaId, tablo: tablo, OYUNLAR: Object.keys(TABLOLAR) };
})();
