// node foto.cjs <szenen.cjs> <name,…>: ein Browser, je Szene Bilder zu den Zeiten `z`; Ergebnis bild/<name>-<i>.png, dazu bogen.jpg über ffmpeg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const [datei, namen] = process.argv.slice(2), alle = require(path.resolve(datei)), dpr = +(process.env.DPR || 1), PORT = process.env.PORT || 5181;
// Läuft im Bild, vor allem anderen: eine Uhr, die nur weitergeht, wenn wir es sagen.
const uhrwerk = () => {
  let jetzt = 1000, nr = 1; const raf = new Map(), wecker = new Map(); const start = Date.now();
  const F = window.__film = { an: false, jetzt: () => jetzt };
  const echtRaf = window.requestAnimationFrame.bind(window), echtPerf = performance.now.bind(performance), echtTo = window.setTimeout.bind(window), echtIv = window.setInterval.bind(window), echtCt = window.clearTimeout.bind(window), echtCi = window.clearInterval.bind(window);
  performance.now = () => jetzt; Date.now = () => start + jetzt;
  window.requestAnimationFrame = (f) => { const n = nr++; raf.set(n, f); return n; }; window.cancelAnimationFrame = (n) => raf.delete(n);
  window.setTimeout = (f, ms = 0, ...a) => { const n = nr++ + 1e6; wecker.set(n, { um: jetzt + Math.max(0, ms || 0), f: () => typeof f === 'function' && f(...a) }); return n; };
  window.setInterval = (f, ms = 0, ...a) => { const n = nr++ + 1e6; wecker.set(n, { um: jetzt + Math.max(4, ms || 0), je: Math.max(4, ms || 0), f: () => f(...a) }); return n; };
  window.clearTimeout = window.clearInterval = (n) => { wecker.delete(n); };
  F.weiter = (ms) => {
    const bis = jetzt + ms;
    for (let i = 0; i < 5000; i++) { let best = null; for (const [n, e] of wecker) if (e.um <= bis && (!best || e.um < best[1].um)) best = [n, e]; if (!best) break; const [n, e] = best; jetzt = Math.max(jetzt, e.um); if (e.je) e.um += e.je; else wecker.delete(n); try { e.f(); } catch (x) { console.error(x); } }
    jetzt = bis;
    for (const a of document.getAnimations()) { try { a.pause(); a.currentTime = (Number(a.currentTime) || 0) + ms; const e = a.effect?.getComputedTiming?.().endTime; if (e !== undefined && Number(a.currentTime) >= Number(e)) a.finish(); } catch { /* endlos */ } }
    const jetztDran = [...raf.values()]; raf.clear(); for (const f of jetztDran) { try { f(jetzt); } catch (x) { console.error(x); } }
  };
  // Vor dem Anfang läuft sie von allein, in echter Zeit.
  let zuletzt = echtPerf(); const lauf = () => { if (F.an) return; const n = echtPerf(); F.weiter(Math.min(50, n - zuletzt)); zuletzt = n; echtRaf(lauf); }; echtRaf(lauf);
  window.__echtTo = echtTo;
};
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-vsync'] });
  fs.mkdirSync('bild', { recursive: true });
  for (const name of namen.split(',')) { try {
    const s = alle[name]; if (!s) { console.log('unbekannt', name); continue; }
    const [w, h] = (s.m || '640x360').split('x').map(Number), p = await (await br.newContext({ locale: s.en ? 'en-US' : 'de-DE', viewport: { width: w, height: h }, deviceScaleFactor: s.dpr || dpr, hasTouch: true, isMobile: true })).newPage();
    p.on('console', (m) => { if (m.type() === 'error' || m.text().startsWith('sag')) console.log(name, m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log(name, 'FEHLER', e.message.slice(0, 300)));
    await p.addInitScript(uhrwerk);
    if (s.en) await p.addInitScript(() => { try { localStorage.setItem('brauweg.sprache', 'en'); } catch { /* egal */ } });
    await p.goto(`http://localhost:${PORT}/src/schuhkarton/jagd/proben/runde.html?${s.q}`, { timeout: 120000 });
    await p.waitForFunction(() => window.probe && window.probe.szene, null, { timeout: 120000, polling: 200 });
    await p.evaluate(() => { window.__film.an = true; });
    await p.evaluate((js) => {
      const F = window.__film, sz = window.probe.szene, orig = sz.renderer.render.bind(sz.renderer), I = Math.min;
      const L = F.L = (a, b, t) => a + (b - a) * t; F.weich = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
      F.fahrt = (a, b, t, d) => { const w = F.weich(t / d), l = {}; for (const n of Object.keys(b)) l[n] = L(a[n], b[n], w); return l; }; F.zeige = (o) => { for (const e of document.querySelectorAll('.skj-anzeige, .sk-stick')) e.style.opacity = o; };
      F.zieht = () => { const k = document.querySelector('.skj-tun[data-sitzt]'); if (k && F.t - (F.zog ?? -9) > 0.25) { F.zog = F.t; F.ablauf.ziehe(); } };
      F.t = 0; F.welt = window.probe.runde.welt; F.runde = window.probe.runde; F.ablauf = window.probe.ablauf; F.sz = sz;
      // kam(t) → { x,y,z, zx,zy,zz, f } oder null für die Kamera des Spiels
      Object.assign(F, new Function('F', `return (${js || '{}'})`)(F));
      sz.renderer.render = (szene, k) => {
        let l = null;
        if (szene === sz.szene && F.kam) { const e = k.matrixWorld.elements; k.updateMatrixWorld(); const g = { x: k.position.x, y: k.position.y, z: k.position.z, zx: k.position.x - e[8] * 8, zy: k.position.y - e[9] * 8, zz: k.position.z - e[10] * 8, f: k.fov }; l = F.kam(F.t, g); if (F.spielfov === undefined) F.spielfov = g.f; }
        if (l) { k.position.set(l.x, l.y, l.z); k.up.set(Math.sin(l.kipp || 0), Math.cos(l.kipp || 0), 0); k.lookAt(l.zx, l.zy, l.zz); k.up.set(0, 1, 0); if (l.f) { k.fov = l.f; k.updateProjectionMatrix(); } k.updateMatrixWorld(); if (F.vorbild) F.vorbild(F.t, k); }
        orig(szene, k);
      };
      if (F.kam && !F.sichthilfe) {
        const gf = sz.gibFrei.bind(sz); sz.gibFrei = () => gf(null, null, 0);
        sz.stelleHaende = (auge, fuss, b, h) => { for (const { frei, geist } of sz.dabei) { frei.stelle(sz.kamera, null, b, h, true); frei.durchsicht(0); frei.geistere(geist, sz.uhr); } };
      }
      F.anfang?.();
    }, s.js || '');
    const fps = s.fps || 30, z = s.z || [0.5], bis = Math.max(...z), vor = Math.round((s.vor ?? 0.6) * fps); let k = 0;
    for (let i = -vor; i <= Math.round(bis * fps); i++) {
      const nimmt = z.some((t) => Math.round(t * fps) === i);
      await p.evaluate(({ t, ms }) => { const F = window.__film; F.t = t; F.takt?.(t); F.weiter(ms); }, { t: i / fps, ms: 1000 / fps });
      const c = await p.evaluate(() => { const F = window.__film, m = F.finger?.(F.t); return m ? { x: m.x * innerWidth, y: m.y * innerHeight } : null; });
      if (c) await p.touchscreen.tap(c.x, c.y);
      if (nimmt) { await p.screenshot({ path: `bild/${name}-${k++}.png`, animations: 'allow', caret: 'initial' }); }
    }
    if (s.sag) console.log(name, await p.evaluate(s.sag));
    else console.log(name, k, await p.evaluate(() => { const f = window.probe.runde.welt.menschen[0], l = window.probe.ablauf.vorhersage.stand ?? f; return `${l.x.toFixed(1)},${l.y.toFixed(1)},${l.z.toFixed(1)} ${l.zustand} | ` + (document.querySelector('.skj-knoepfe button')?.getAttribute('aria-label') ?? '-') + ' | ' + (document.querySelector('.skj-hinweis')?.innerText ?? '-').replace(/\n/g, ' '); }));
    await p.context().close(); } catch (e) { console.log(name, 'ABBRUCH', e.message.slice(0, 300)); }
  }
  await br.close();
})();
