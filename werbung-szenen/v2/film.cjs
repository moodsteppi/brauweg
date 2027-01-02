// node film.cjs <szenen.json> <name,name…> [bilder je s] [masse] [nur=jedes n-te]: dreht Szenen Bild für Bild mit gestellter Uhr → roh/<name>/%04d.jpg
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const [datei, namen, fpsA = '30', masse = '540x960', jedes = '1'] = process.argv.slice(2);
const alle = JSON.parse(fs.readFileSync(datei, 'utf8')), fps = +fpsA, [w, h] = masse.split('x').map(Number), dpr = +(process.env.DPR || 2), basis = process.env.ZIEL || 'roh';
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
  for (const name of namen.split(',')) try {
    const s = alle[name]; if (!s) throw new Error('unbekannt: ' + name);
    const aus = path.join(basis, name); fs.rmSync(aus, { recursive: true, force: true }); fs.mkdirSync(aus, { recursive: true });
    const p = await (await br.newContext({ locale: 'en-US', viewport: { width: s.b || w, height: s.h || h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true })).newPage();
    let fehl = 0; p.on('console', (m) => { if (m.text().startsWith('kam') || (m.type() === 'error' && fehl++ < 3)) console.log(name, m.text().slice(0, 500)); }); p.on('pageerror', (e) => console.log(name, 'FEHLER', e.message.slice(0, 300)));
    await p.addInitScript(uhrwerk);
    // Lauter Gleiche: Jeder bekommt die erste Figur.
    if (s.klone) await p.addInitScript(() => { globalThis.__klone = true; });
    await p.addInitScript(() => { try { localStorage.setItem('brauweg.sprache', 'en'); } catch { /* egal */ } });
    await p.goto(`http://localhost:${process.env.PORT || 5241}/src/schuhkarton/jagd/proben/${s.seite || 'runde'}.html?${s.q}`, { timeout: 90000 });
    await p.waitForFunction(() => window.probe && window.probe.szene, null, { timeout: 60000, polling: 200 });
    await p.evaluate(() => { window.__film.an = true; });
    await p.waitForFunction(() => window.THREE && window.SPIEL, null, { timeout: 20000, polling: 100 });
    await p.evaluate(async (b) => { const f = new FontFace('Marker', `url(data:font/woff2;base64,${b})`); await f.load(); document.fonts.add(f); }, fs.readFileSync(path.join(__dirname, 'schrift/fontsource-permanent-marker-6.0.0/package/files/permanent-marker-latin-400-normal.woff2')).toString('base64'));
    await p.evaluate(fs.readFileSync(path.join(__dirname, 'helfer.js'), 'utf8'));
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
        if (l) { k.position.set(l.x, l.y, l.z); k.up.set(Math.sin(l.kipp || 0), Math.cos(l.kipp || 0), 0); k.lookAt(l.zx, l.zy, l.zz); k.up.set(0, 1, 0); if (l.f) { k.fov = l.f; k.updateProjectionMatrix(); } k.updateMatrixWorld(); if (F.vorbild) F.vorbild(F.t, k); if (szene === sz.szene) { F.beleuchte(k); F.nachher(F.t, 1 / 30); } }
        if (F.spar) { szene.updateMatrixWorld(); return; }
        orig(szene, k);
      };
      if (F.kam && !F.sichthilfe) {
        const gf = sz.gibFrei.bind(sz); sz.gibFrei = () => { gf(null, null, 0); if (!F.loest) { sz.frei.ganz(); sz.autofrei.ganz(); sz.tierfrei.ganz(); } };
        sz.stelleHaende = (auge, fuss, b, h) => { for (const { frei, geist } of sz.dabei) { frei.stelle(sz.kamera, null, b, h, true); frei.durchsicht(0); frei.geistere(geist, sz.uhr); } };
      }
      F.anfang?.();
    }, s.js || '');
    const vor = Math.round((s.vor ?? 0.5) * fps), n = Math.round(s.dauer * fps), t0 = Date.now(); let k = 0, unten = false;
    for (let i = -vor; i < n; i++) {
      const nimmt = process.env.AN ? process.env.AN.split(',').some((q) => Math.round(+q * (n - 1)) === i) : i >= 0 && i % +jedes === 0;
      await p.evaluate(({ t, ms, spar }) => { const F = window.__film; F.t = t; F.spar = spar; F.takt?.(t); F.weiter(ms); }, { t: i / fps, ms: (s.tempo || 1) * 1000 / fps, spar: !nimmt && i !== -vor });
      const m = await p.evaluate(() => { const F = window.__film, m = F.maus?.(F.t); return m ? { x: m.x * innerWidth, y: m.y * innerHeight, an: !!m.an } : null; });
      if (m && s.finger) { const c = (p.cdp ??= await p.context().newCDPSession(p)), hier = [{ x: m.x, y: m.y }]; if (m.an) await c.send('Input.dispatchTouchEvent', { type: unten ? 'touchMove' : 'touchStart', touchPoints: hier }); else if (unten) await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); unten = m.an; }
      else if (m) { await p.mouse.move(m.x, m.y); if (m.an !== unten) { unten = m.an; await (unten ? p.mouse.down() : p.mouse.up()); } }
      if (nimmt) await p.screenshot({ path: path.join(aus, String(k++).padStart(4, '0') + '.jpg'), type: 'jpeg', quality: 93, animations: 'allow', caret: 'initial' });
    }
    if (process.env.MP4) { require('child_process').execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(fps), '-i', path.join(aus, '%04d.jpg'), ...(s.glut ? ['-filter_complex', `[0:v]format=gbrp,split[a][b];[b]curves=all='0/0 .45/0 1/1',scale=270:-1,gblur=sigma=9,scale=1080:1920:flags=bicubic[c];[a][c]blend=all_mode=screen:all_opacity=${s.glut},format=yuv420p`] : ['-pix_fmt', 'yuv420p']), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-r', String(fps), aus + '.mp4']); fs.rmSync(aus, { recursive: true, force: true }); }
    console.log(name, k, 'Bilder in', ((Date.now() - t0) / 1000).toFixed(0), 's'); await p.context().close();
  } catch (e) { console.log(name, 'GESCHEITERT', e.message.slice(0, 200)); }
  await br.close();
})().catch((e) => { console.log('ABBRUCH', e.message.slice(0, 400)); process.exit(1); });
