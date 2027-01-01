// node teile.cjs <golf|schuh> <ordner> <teil[:phase],…> [hoch|quer]: zeichnet die leere Bühne und jedes bewegliche Teil einzeln, in EINEM Lauf, damit alles aufeinanderpasst.
const { chromium } = require('playwright'); const fs = require('fs'); const PORT = process.env.PORT || 5241;
const [name, aus, liste, form = 'hoch'] = process.argv.slice(2), QUER = form === 'quer', [b, h, dpr] = QUER ? [1248, 819, 2.2] : [450, 936, 3];
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await br.newPage({ viewport: { width: b, height: h }, deviceScaleFactor: dpr });
  p.on('pageerror', (e) => console.log('FEHLER', e.message.slice(0, 400))); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
  await p.goto(`http://localhost:${PORT}/rechtliches/impressum.html`, { timeout: 100000 });
  await p.evaluate(([n, ordner, breit]) => { document.head.innerHTML = '<style>*{margin:0}body{background:transparent;overflow:hidden}</style>'; document.body.innerHTML = ''; window.schalter = { teile: true, breit }; const e = document.createElement('script'); e.type = 'module'; e.src = `/@fs${ordner}/${n}.ts`; document.body.append(e); }, [name, __dirname, QUER]);
  await p.waitForSelector('body[data-fertig]', { timeout: 60000 });
  fs.mkdirSync(aus, { recursive: true }); const masse = {};
  for (const t of liste.split(',')) {
    const [teil, phase = '0'] = t.split(':'), w = await p.evaluate(([x, f]) => window.teil(x, f), [teil, isNaN(+phase) ? phase : +phase]);
    if (w) masse[teil] = w;
    await p.screenshot({ path: `${aus}/${t.replace(':', '_')}${QUER ? '-quer' : ''}.png`, omitBackground: true });
  }
  if (!QUER) fs.writeFileSync(`${aus}/masse.json`, JSON.stringify(masse)); await br.close();
})().catch((e) => { console.log('ABBRUCH', e.message.slice(0, 300)); process.exit(1); });
