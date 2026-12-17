// odulTest.js — Tempo esik odulu ve Sirala Dur yildiz farki kurallarini dener.
// Calistirma:  node tools/odulTest.js
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const oku = f => fs.readFileSync(path.join(__dirname, '..', 'js', f), 'utf8').replace(/\r\n/g, '\n');   // CRLF calisma kopyasi (core.autocrlf) govde aramasini bozmasin

let gecti = 0;
function dene(ad, fn) {
  try { fn(); gecti++; console.log('  ok  ' + ad); }
  catch (e) { console.log('  HATA ' + ad + '\n       ' + e.message); process.exitCode = 1; }
}

// ---- Tempo: esikOdulu + AYAR esik alanlari tempoKup.js'ten kesilir ----
const tk = oku('tempoKup.js');
const blok = tk.slice(tk.indexOf('// ESIK-BASI'), tk.indexOf('// ESIK-SONU'));
const ayarMetni = ['esikTaban', 'esikOdul', 'esikArtis']
  .map(k => { const m = new RegExp('\\b' + k + ':\\s*([^\\n]*?),\\s*(//.*)?\\n').exec(tk); return k + ':' + m[1]; }).join(',');
const ctx = {};
vm.runInNewContext(blok + '\nthis.f = esikOdulu; this.AYAR = {' + ayarMetni + '};', ctx);
const esik = (eski, skor) => ctx.f(eski, skor, ctx.AYAR).jeton;

console.log('Tempo esik odulu');
dene('onaylanan tablo (8 oyun = 900)', () => {
  const oyunlar = [8000, 25000, 22000, 47000, 90000, 85000, 170000, 400000];
  const bekle = [25, 125, 0, 100, 150, 0, 200, 300];
  let rekor = 0, toplam = 0;
  oyunlar.forEach((s, i) => {
    const j = esik(rekor, s);
    assert.strictEqual(j, bekle[i], 'oyun ' + (i + 1) + ' skor ' + s);
    toplam += j; rekor = Math.max(rekor, s);
  });
  assert.strictEqual(toplam, 900);
});
dene('640k\'ya kadar toplam 1300', () => assert.strictEqual(esik(0, 640000), 1300));
dene('esigin tam ustu sayilir, alti sayilmaz', () => {
  assert.strictEqual(esik(0, 4999), 0);
  assert.strictEqual(esik(0, 5000), 25);
  assert.strictEqual(esik(5000, 9999), 0);
});
dene('rekoru 1 puanla kirmak esik gecmiyorsa 0', () => assert.strictEqual(esik(30000, 30001), 0));
dene('listenin sonrasi +100: 1,28M=500, 2,56M=600, 5,12M=700', () => {
  assert.strictEqual(esik(640000, 1280000), 500);
  assert.strictEqual(esik(1280000, 2560000), 600);
  assert.strictEqual(esik(2560000, 5120000), 700);
});
dene('rekorun altindaki esikler geriye donuk odenmez', () => assert.strictEqual(esik(240000, 250000), 0));
dene('adet dogru', () => assert.strictEqual(ctx.f(0, 25000, ctx.AYAR).adet, 3));

// ---- Sirala Dur: YILDIZ_ODUL tablosu ve fark kurali ----
console.log('Sirala Dur yildiz farki');
[['suSiralaOyun.js', [0, 10, 20, 30]], ['suSiralaOzelOyun.js', [0, 15, 30, 45]]].forEach(([dosya, beklenen]) => {
  const s = oku(dosya);
  const m = /var YILDIZ_ODUL = (\[[^\]]*\]);/.exec(s);
  dene(dosya + ': tablo ' + JSON.stringify(beklenen), () => assert.deepStrictEqual(JSON.parse(m[1]), beklenen));
  dene(dosya + ': fark formulu kodda', () => assert.ok(/var odul = YILDIZ_ODUL\[yildiz\] - YILDIZ_ODUL\[oncekiYildiz\];/.test(s)));
  const T = beklenen;
  const fark = (once, simdi) => Math.max(0, T[simdi] - T[once]);
  dene(dosya + ': ornekler', () => {
    assert.strictEqual(fark(0, 3), T[3]);
    assert.strictEqual(fark(0, 1) + fark(1, 3), T[3]);
    assert.strictEqual(fark(0, 2) + fark(2, 3), T[3]);
    assert.strictEqual(fark(3, 3), 0);
    assert.strictEqual(fark(3, 1), 0);
  });
});

// ---- Karanlikta Suzul (7.2 bolge secimi): oduller yalniz bu kosuda kat edilen mesafe / puandan ----
// Odul formulleri (js/atesBocegi.js EKONOMI): esikOdulu(eskiRekor, puan), kosuJetonu(puan, toz, gunJeton). Mesafe girdisi yok; puanin
// mesafe terimi adim()'da floor(mesafe / MESAFE_BIRIM) farkidir (baslangic mesafesi sayilmaz). Bolge secimi puan 0 ile baslar.
console.log('Karanlikta Suzul: bolge secimi odul somurusu');
const AB = require(path.join(__dirname, '..', 'js', 'atesBocegi.js'));
const AY = AB.AYAR, KAD = AY.zorluk.KADEME;
const odul = (d, eski, gj) => { const p = Math.floor(d.puan); return AB.esikOdulu(eski, p, AY).jeton + AB.kosuJetonu(p, d.toz, gj, AY).jeton; };
function hemenOl(t, n) {                     // Bolge n'den baslar, ilk adimda isik biter (oyuncunun ilk karede olmesi)
  const d = AB.oyunOlustur(t, AB.bolgeBaslangic(n)); d.isik = 1e-6; d.dokunulmaz = 0;
  for (let i = 0; i < 10 && !d.bitti; i++) AB.adim(d, false);
  return d;
}
dene('Bolge 2-5 basindan (500 / 1600 / 2800 / 4000) baslayip hemen olen kosu = Bolge 1 (0) hemen olen kosu: puan, toz, odul ayni (0)', () => {
  for (const t of [1, 7, 4242]) {
    const d1 = hemenOl(t, 1);
    assert.ok(d1.bitti && d1.puan === 0 && d1.toz === 0);
    for (let n = 2; n <= 5; n++) {
      const d = hemenOl(t, n);
      assert.ok(d.bitti && d.mesafe >= KAD[n - 1], 'n ' + n);
      assert.deepStrictEqual([d.puan, d.toz], [d1.puan, d1.toz], 'n ' + n);
      for (const [eski, gj] of [[0, 0], [999, 0], [5000, 150], [0, 250]]) assert.strictEqual(odul(d, eski, gj), odul(d1, eski, gj), 'n ' + n + ' eski ' + eski);
    }
  }
  assert.strictEqual(odul(hemenOl(1, 5), 0, 0), 0);
});
dene('puan = kat edilen mesafe puani (floor(m / 4) - floor(m0 / 4)) + toplanan toz / kivilcim puani; baslangic mesafesi sayilmaz (Bolge 1-5, 30 sn)', () => {
  for (let n = 1; n <= 5; n++) for (const t of [3, 99]) {
    const d = AB.oyunOlustur(t, AB.bolgeBaslangic(n)), m0 = d.mesafe, B = AY.puan.MESAFE_BIRIM; let top = 0;
    for (let i = 0; i < 30 * 120 && !d.bitti; i++) {
      d.isik = 1; d.dokunulmaz = 1; d.zeminKoruma = 1;
      let c = d.y; for (const s of d.dilimler) if (s.x + s.w >= d.mesafe + AY.dunya.X_BOCEK - 2) { c = s.c; break; }
      for (const o of AB.adim(d, d.y > c)) if (o.tur === 'toz' || o.tur === 'kivilcim') top += o.puan;
    }
    assert.ok(top > 0 && d.mesafe - m0 > 500, 'kosu ilerlemedi');
    assert.strictEqual(d.puan, Math.floor(d.mesafe / B) - Math.floor(m0 / B) + top, 'n ' + n + ' t ' + t);
    // ayni toz ve kat edilen mesafeyle Bolge 1 kosusunun odul hesabi ayni girdiyi gorur (formul mesafeye bakmaz)
    const esdeger = { puan: Math.floor((d.mesafe - m0) / B) + top, toz: d.toz };
    if (m0 % B === 0) assert.strictEqual(odul(d, 0, 0), odul(esdeger, 0, 0));
  }
});
dene('arayuz odemesi yalniz durum.puan / durum.toz okur (kosuBitti, bekleyen odeme); odul islevlerinde mesafe yok', () => {
  const ui = oku('atesBocegiOyun.js'), cek = oku('atesBocegi.js');
  const govde = (s, ad) => { const i = s.indexOf('function ' + ad + '('); assert.ok(i >= 0, ad); return s.slice(i, s.indexOf('\n  }\n', i)); };
  ['kosuBitti', 'odemeUygula', 'bekleyenOdemeYaz', 'eskiOdemeyiTamamla'].forEach(f => assert.ok(!/mesafe|uretimEk/.test(govde(ui, f)), f + ' mesafe okuyor'));
  assert.ok(/puan = Math\.floor\(durum\.puan\), toz = durum\.toz/.test(govde(ui, 'kosuBitti')));
  assert.ok(/ab\.bo = \{ p: Math\.floor\(durum\.puan\), t: durum\.toz \}/.test(govde(ui, 'bekleyenOdemeYaz')));
  const eko = cek.slice(cek.indexOf('// EKONOMI-BASI'), cek.indexOf('// EKONOMI-SONU'));
  assert.ok(eko.length > 100 && !/mesafe|uretimEk/.test(eko), 'EKONOMI blogunda mesafe');
  // puanin mesafe terimi: adim() yalniz farki ekler; uretimEk puana hic yazilmaz
  assert.ok(/d\.puan \+= Math\.floor\(d\.mesafe \/ P\.MESAFE_BIRIM\) - eski;/.test(cek));
  assert.ok(!/d\.puan\s*[+]?=\s*[^;]*uretimEk/.test(cek), 'uretimEk puana ekleniyor');
});

console.log(gecti + ' test gecti' + (process.exitCode ? ', HATA VAR' : ''));
