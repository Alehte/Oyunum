// kaosTest.js — dayanıklılık: gerçek sayfada tohumlu rastgele dokunuş, çift dokunuş, geri tuşu, arka plan, boyut değişimi ve yenileme.
// Denetlenen: konsol hatası yok, sahnede tek ekran var ve AppEkran ile aynı, kayıt okunur ve ilerleme geri gitmez, geri tuşuyla her yerden
// ana ekrana dönülür, ana ekranda hiçbir örtü takılı kalmaz.   node tools/kaosTest.js [--tohum 1,2,3] [--adim 220] [--iz]
'use strict';
const assert = require('assert');
const arg = (ad, v) => { const i = process.argv.indexOf(ad); return i > 0 ? process.argv[i + 1] : v; };
const TOHUM = arg('--tohum', '1,2,3').split(',').map(Number), ADIM = Number(arg('--adim', 220)), IZ = process.argv.includes('--iz');
const BOYUT = [[390, 844], [320, 568], [412, 915], [768, 1024], [360, 640]];
const rasgele = t => () => { t |= 0; t = t + 0x6D2B79F5 | 0; let x = Math.imul(t ^ t >>> 15, 1 | t); x = x + Math.imul(x ^ x >>> 7, 61 | x) ^ x; return ((x ^ x >>> 14) >>> 0) / 4294967296; };
// dokunulabilir adaylar: ortasındaki öğe kendisi (ya da çocuğu) olan görünür düğmeler + oyun alanlarından rastgele noktalar
const ADAY = `(function(){ var L = [], q = document.querySelectorAll('button,[role=button],.switch,.kc-node,.ss-dugum,.ss-tup,.game-card,.size-card,[tabindex="0"],.kt,.kt-kayip,.tp-piece'), W = innerWidth, H = innerHeight;
  for (var i = 0; i < q.length; i++) { var e = q[i]; if (e.id === 'privacyBtn' || e.id === 'resetBtn' || e.closest('a')) continue; var r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue;
    var x = Math.max(1, Math.min(W - 2, r.left + r.width / 2)), y = Math.max(1, Math.min(H - 2, r.top + r.height / 2)), u = document.elementFromPoint(x, y); if (!u || !(e === u || e.contains(u) || u.contains(e))) continue;
    L.push([Math.round(x), Math.round(y), e.id || String(e.className.baseVal || e.className).slice(0, 24)]); }
  return { e: AppEkran.aktif(), L: L }; })()`;
const DURUM = `(function(){ var g = [].filter.call(document.querySelectorAll('.app-screen'), function(e){ return !e.classList.contains('offstage'); }).map(function(e){ return e.id; }), p = JSON.parse(localStorage.getItem('ait_progress') || 'null') || {};
  return { aktif: AppEkran.aktif(), sahne: g, kacis: p.unlocked, sirala: p.ssAcik, altin: p.gold, kalp: Object.keys(p.kacisHearts || {}).length, yildiz: Object.keys(p.ssYildiz || {}).length }; })()`;
(async () => {
  const T = await require('./tarayici.js').ac({ port: 9494 });
  if (!T) { console.log('ATLANDI (Chrome yok)'); return; }
  try {
    for (const tohum of TOHUM) {
      const R = rasgele(tohum * 7919), iz = [], sec = L => L[Math.floor(R() * L.length)];
      let once = null, gizli = false;
      try {
        await T.boyut(390, 844); await T.git();
        await T.js('localStorage.clear(); sessionStorage.clear(); localStorage.setItem("ait_progress", JSON.stringify(Object.assign(AppKayitGoc.varsayilan(), { unlocked: 40, gold: 3000, kacisHearts: { 1: 3, 2: 2 }, ssAcik: 30, ssYildiz: { 1: 3 } }))); 1');
        await T.yenile(); T.hatalar.length = 0; once = await T.js(DURUM);
        for (let i = 0; i < ADIM; i++) {
          const z = R();
          if (z < 0.74) {
            const a = await T.js(ADAY); if (!a.L.length) { iz.push('bos@' + a.e); await T.uyu(150); continue; }
            const h = sec(a.L); iz.push(a.e + ':' + h[2]); await T.dokun(h[0], h[1]);
            if (R() < 0.18) { iz.push('cift'); await T.dokun(h[0], h[1]); }
          } else if (z < 0.86) { iz.push('geri'); await T.js('AppEkran.aktif() !== "home" || document.getElementById("sheet").classList.contains("show") ? (history.back(), 1) : 0'); if (R() < 0.3) { iz.push('geri'); await T.uyu(40); await T.js('AppEkran.aktif() !== "home" ? (history.back(), 1) : 0'); } }
          else if (z < 0.93) { const x = 40 + R() * 240, y = 160 + R() * 330, d = R() * 160 - 80; iz.push('surukle'); for (const [t, k] of [['mousePressed', 0], ['mouseMoved', 0.5], ['mouseMoved', 1], ['mouseReleased', 1]]) await T.gonder('Input.dispatchMouseEvent', { type: t, x: x + d * k, y: y + d * k, button: 'left', buttons: 1, clickCount: 1 }); }
          else if (z < 0.97) { gizli = !gizli; iz.push(gizli ? 'arka' : 'on'); await T.js(gizli ? 'Object.defineProperty(document, "hidden", { configurable: true, get: function(){ return true; } }); document.dispatchEvent(new Event("visibilitychange")); 1' : 'delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); 1'); }
          else if (z < 0.99) { const b = sec(BOYUT); iz.push('boyut ' + b[0]); await T.boyut(b[0], b[1]); }
          else { iz.push('yenile'); await T.yenile(); gizli = false; }
          await T.uyu(R() < 0.6 ? 25 : 260);
          if (T.hatalar.length) throw new Error('konsol: ' + T.hatalar.slice(0, 2).join(' | '));
          if (i % 20 === 19) {
            await T.uyu(480); const d = await T.js(DURUM); assert.strictEqual(d.sahne.length, 1, 'sahnede tek ekran: ' + d.sahne + ' aktif ' + d.aktif);
            for (const k of ['kacis', 'sirala', 'kalp', 'yildiz']) assert.ok(d[k] >= once[k], k + ' geri gitti: ' + once[k] + ' -> ' + d[k]);
            assert.ok(d.altin >= 0 && Number.isFinite(d.altin), 'altin ' + d.altin); once = d;
          }
        }
        if (gizli) await T.js('delete document.hidden; document.dispatchEvent(new Event("visibilitychange")); 1');
        await T.boyut(390, 844);
        for (let i = 0; i < 9 && await T.js('AppEkran.aktif() !== "home" || document.getElementById("sheet").classList.contains("show")'); i++) { await T.js('history.back(), 1'); await T.uyu(480); }
        assert.strictEqual(await T.js('AppEkran.aktif()'), 'home', 'geri tuşuyla ana ekrana dönülmedi');
        await T.uyu(600);
        assert.ok(await T.js('(function(){ var b = document.getElementById("oynaBtn"), r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)); })()'), 'ana ekranda takılı örtü var');
        assert.deepStrictEqual(T.hatalar, []);
        console.log('  ok  tohum ' + tohum + ': ' + ADIM + ' adım, son ' + JSON.stringify(once));
      } catch (e) { process.exitCode = 1; console.log('  HATA tohum ' + tohum + ': ' + e.message.slice(0, 600) + '\n       son adımlar: ' + iz.slice(-14).join(' > ')); }
      if (IZ) console.log(iz.join(' > '));
    }
  } finally { await T.kapat(); }
})().catch(e => { console.log('HATA ' + e.stack); process.exitCode = 1; });
