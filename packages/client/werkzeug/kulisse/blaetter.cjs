// node blaetter.cjs <Zielordner> <Kante> <Figuren,…> <Posen,…> [Güte]: Bildfolgen der Lobby im Look des Spiels, je Figur und Bewegung ein webp.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'); const PORT = process.env.PORT || 5241;
const [ziel, kante, figuren, posen, guete = '86'] = process.argv.slice(2);
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const figur of figuren.split(',')) {
    const p = await br.newPage({ viewport: { width: 1200, height: 1600 } }); p.on('pageerror', (e) => console.log('FEHLER', e.message.slice(0, 400))); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
    await p.goto(`http://localhost:${PORT}/rechtliches/impressum.html`, { timeout: 60000 });
    await p.evaluate(([s, ordner]) => { document.head.innerHTML = ''; document.body.innerHTML = ''; window.schalter = s; const e = document.createElement('script'); e.type = 'module'; e.src = `/@fs${ordner}/figuren.ts`; document.body.append(e); }, [{ figuren: [figur], posen: posen.split(','), kante: +kante }, __dirname]);
    await p.waitForSelector('body[data-fertig]', { timeout: 60000 });
    for (const [n, d] of await p.evaluate((g) => [...document.querySelectorAll('canvas[data-name]')].map((c) => [c.dataset.name, c.toDataURL('image/webp', g)]), +guete / 100)) { const [f, e] = n.split('-'), q = path.join(ziel, f, `${e}.webp`); fs.mkdirSync(path.dirname(q), { recursive: true }); fs.writeFileSync(q, Buffer.from(d.split(',')[1], 'base64')); }
    await p.close();
  }
  await br.close();
})().catch((e) => { console.log('ABBRUCH', e.message.slice(0, 300)); process.exit(1); });
