// gecis.js — bölüm sonu kutlaması, sonraki bölüme ve haritaya geçişin ortak parçaları (Kaçış?, Sırala Dur, Sırala Dur özel).
// Yalnız görünüm: kazanım, kayıt, reklam ve otomatik geçiş süresi (BOLUM_GECIS_MS, js/core.js) oyun dosyalarındadır.
//   Gecis.yol(el, no, sonra)        kutlamanın altındaki kısa yol: biten bölümden sıradakine ışık yürür (sonra yoksa gizlenir)
//   Gecis.puan(el, tur, dolu)       3 kalp / yıldız, sırayla yerine oturur
//   Gecis.kivilcim(el)              sabit 12 öğelik ışık saçılması (Math.random yok, öğeler bir kez kurulur)
//   Gecis.atla(el, fn)              örtüye dokununca fn bir kez çağrılır (ilk 350 ms yanlış dokunuş sayılmaz); dönen: bırakma işlevi
//   Gecis.tahta(el)                 yeni bölümün tahtası karanlıktan yerine oturur (260 ms)
//   Gecis.dilimler(noktalar, W, H, cur, periyot, S)  harita yolu 10 düğümlük dilimlere bölünür: ekran dışı dilim çizilmez, canlandırılmaz (aşağıda)
//   Gecis.harita(sarma, hedef, dugum, kayma)  harita kısa bir kaymayla son bölümü gösterir, düğüm bir kez parlar; dokunuş anında bitirir
// Animasyonlar yalnız transform / opacity; hafif kipte (html[data-hafif="1"]) ve azaltılmış harekette son hâl hemen görünür.
(function (global) {
  'use strict';
  var ATLA_MS = 350, KAY_MS = 460, KIVILCIM = 12;
  var KALP = '<svg viewBox="0 0 24 24"><path d="M12 21s-7.6-4.9-10-9.6C.5 8.1 2.2 4.6 5.6 4.1c2.2-.3 4.3.8 6.4 3.4 2.1-2.6 4.2-3.7 6.4-3.4 3.4.5 5.1 4 3.6 7.3C19.6 16.1 12 21 12 21Z"/></svg>';
  var YILDIZ = '<svg viewBox="0 0 24 24"><path d="M12 2.6l2.9 5.9 6.5.9-4.7 4.6 1.1 6.4L12 17.4l-5.8 3 1.1-6.4L2.6 9.4l6.5-.9z"/></svg>';

  function sakin() {
    try {
      if (document.documentElement.dataset.hafif === '1' || document.querySelector('.phone.reduced-motion')) return true;
      return global.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) { return true; }
  }

  function yol(el, no, sonra) {
    if (!el) return;
    el.hidden = !sonra;
    if (!sonra) { el.innerHTML = ''; return; }
    el.style.setProperty('--kt-ms', Math.max(600, (global.BOLUM_GECIS_MS || 1800) - 500) + 'ms');
    el.innerHTML = '<b class="kt-dugum bitti">' + no + '</b><i class="kt-cizgi"><i></i></i><b class="kt-dugum yeni">' + sonra + '</b>';
  }

  function puan(el, tur, dolu) {
    if (!el) return;
    var h = '';
    for (var i = 0; i < 3; i++) h += '<i class="' + (i < dolu ? 'dolu' : '') + '">' + (tur === 'kalp' ? KALP : YILDIZ) + '</i>';
    el.innerHTML = h;
    el.classList.toggle('kalp', tur === 'kalp');
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', dolu + (tur === 'kalp' ? ' kalp' : ' yıldız'));
  }

  function kivilcim(el) {
    if (!el) return;
    if (!el.firstChild) {
      var h = '<i class="kt-halka"></i>';
      for (var i = 0; i < KIVILCIM; i++) {
        var a = i / KIVILCIM * Math.PI * 2 + (i % 2 ? .26 : 0), r = i % 3 === 0 ? 150 : i % 3 === 1 ? 118 : 92;
        h += '<i class="kt-kiv" style="--x:' + Math.round(Math.cos(a) * r) + 'px; --y:' + Math.round(Math.sin(a) * r) + 'px; animation-delay:' + (i % 4) * 30 + 'ms;"></i>';
      }
      el.innerHTML = h;
    }
  }

  function atla(el, fn) {
    if (!el || !el.addEventListener) return function () {};
    var bas = Date.now();
    function birak() { el.removeEventListener('click', bak); }
    function bak(e) {
      if (Date.now() - bas < ATLA_MS || (e.target.closest && e.target.closest('button'))) return;
      birak(); fn();
    }
    el.addEventListener('click', bak);
    return birak;
  }

  function tahta(el) {
    if (!el || !el.animate || sakin()) return;
    el.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  var kayan = null;
  // Harita yolu tek parça SVG iken (250 bölüm, ~24.000 px) kesikli çizginin her adımı bütün yolu yeniden boyatıyordu; geçilen kısmın boyu
  // da getTotalLength ile ölçülüyordu. Şimdi yol ve düğümler DILIM düğümlük kutularda (.kt-dilim, content-visibility:auto): görünmeyen kutu
  // stil, yerleşim, boyama ve animasyondan çıkar. Her kutunun SVG'si komşu düğümlere kadar uzanır ve kutuda kesilir: ek yeri görünmez;
  // kesikli çizginin evresi (--faz) yolun başından ölçülür. noktalar: [x, y], y aşağıdan yukarı azalır. cur: geçilen yolun bittiği düğüm (1'den).
  // S: { svg, alt:[sınıf], gecilen, ust:[sınıf] }. Dönen: [{ bas, son, ust, ac, kapa }]: düğüm sırası [bas, son), kutunun üst kenarı (px),
  // açılış HTML'i (yol dahil) ve kapanışı; aradaki öğeler top = y - ust ile konur.
  var DILIM = 10;
  function egri(a, b) { var m = ((a[1] + b[1]) / 2).toFixed(1); return ' C' + a[0].toFixed(1) + ',' + m + ' ' + b[0].toFixed(1) + ',' + m + ' ' + b[0].toFixed(1) + ',' + b[1].toFixed(1); }
  function egriBoyu(a, b) {      // kübik Bezier (denetim noktaları yarı yükseklikte) boyu, 5 noktalı Gauss-Legendre
    var dx = b[0] - a[0], dy = b[1] - a[1], G = [[.5, .284444], [.230765, .239314], [.769235, .239314], [.04691, .118463], [.95309, .118463]], t = 0;
    G.forEach(function (g) { var u = g[0], v = 1 - u; t += g[1] * Math.hypot(6 * u * v * dx, 1.5 * (v * v + u * u) * dy); });
    return t;
  }
  function dilimler(noktalar, W, H, cur, periyot, S) {
    var n = noktalar.length, L = [], boy = [0], i;
    for (i = 1; i < n; i++) boy.push(boy[i - 1] + egriBoyu(noktalar[i - 1], noktalar[i]));
    for (var bas = 0; bas < n; bas += DILIM) {
      var son = Math.min(n, bas + DILIM), ilk = Math.max(0, bas - 1), uc = Math.min(n - 1, son);
      var alt = bas ? Math.round((noktalar[bas - 1][1] + noktalar[bas][1]) / 2) : H, ust = son < n ? Math.round((noktalar[son - 1][1] + noktalar[son][1]) / 2) : 0;
      var d = 'M' + noktalar[ilk][0].toFixed(1) + ',' + noktalar[ilk][1].toFixed(1), g = '', gUc = Math.min(uc, cur - 1);
      for (i = ilk + 1; i <= uc; i++) { d += egri(noktalar[i - 1], noktalar[i]); if (i === gUc) g = d; }
      var yol = function (s) { return '<path class="' + s + '" d="' + d + '" style="--faz:' + (boy[ilk] % periyot).toFixed(1) + 'px"/>'; };
      L.push({ bas: bas, son: son, ust: ust, kapa: '</div>',
        ac: '<div class="kt-dilim" style="top:' + ust + 'px; height:' + (alt - ust) + 'px;"><svg class="' + S.svg + '" width="' + W + '" height="' + (alt - ust) + '" viewBox="0 ' + ust + ' ' + W + ' ' + (alt - ust) + '">' +
          S.alt.map(yol).join('') + (g ? '<path class="' + S.gecilen + '" d="' + g + '"/>' : '') + S.ust.map(yol).join('') + '</svg>' });
    }
    return L;
  }

  function harita(sarma, hedef, dugum, kayma) {
    if (!sarma) return;
    if (kayan) kayan();
    var son = Math.max(0, Math.min(hedef, sarma.scrollHeight - sarma.clientHeight));
    function vurgula() {
      if (!dugum) return;
      sarma.querySelectorAll('.kt-vurgu').forEach(function (e) { e.classList.remove('kt-vurgu'); });   // harita artık her dönüşte yeniden kurulmuyor
      void dugum.offsetWidth; dugum.classList.add('kt-vurgu');
    }
    if (sakin()) { sarma.scrollTop = son; return; }
    // Uzaktan geliniyorsa yolun tamamı değil son parçası kayar: süre hep aynı ve kısa
    var bas = Math.max(0, Math.min(son + kayma, sarma.scrollHeight - sarma.clientHeight)), t0 = 0, id = 0;
    if (Math.abs(bas - son) < 2) { sarma.scrollTop = son; vurgula(); return; }
    sarma.scrollTop = bas;
    function bitir() {
      if (!kayan) return;
      kayan = null; cancelAnimationFrame(id);
      ['pointerdown', 'wheel', 'touchstart'].forEach(function (o) { sarma.removeEventListener(o, dokunus); });
    }
    function dokunus() { bitir(); sarma.scrollTop = son; vurgula(); }
    function kare(t) {
      if (!t0) t0 = t;
      var k = Math.min(1, (t - t0) / KAY_MS), e = 1 - Math.pow(1 - k, 3);
      sarma.scrollTop = bas + (son - bas) * e;
      if (k < 1) { id = requestAnimationFrame(kare); return; }
      bitir(); vurgula();
    }
    kayan = bitir;
    ['pointerdown', 'wheel', 'touchstart'].forEach(function (o) { sarma.addEventListener(o, dokunus, { passive: true }); });
    id = requestAnimationFrame(kare);
  }

  global.Gecis = { yol: yol, puan: puan, kivilcim: kivilcim, atla: atla, tahta: tahta, harita: harita, dilimler: dilimler, sakin: sakin };
})(window);
