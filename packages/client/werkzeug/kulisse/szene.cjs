// node szene.cjs <karton|golf> <ausgabe.png> [Breite Hoehe DPR] [JSON-Schalter]: zeichnet eine Bühne als Bild mit durchsichtigem Grund.
const { chromium } = require('playwright'); const PORT = process.env.PORT || 5241;
const [name, aus, b = '390', h = '844', dpr = '1', schalter = '{}'] = process.argv.slice(2);
(async () => {
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await br.newPage({ viewport: { width: +b, height: +h }, deviceScaleFactor: +dpr });
  p.on('pageerror', (e) => console.log('FEHLER', e.message.slice(0, 400))); p.on('console', (m) => ['error', 'info'].includes(m.type()) && console.log(m.text().slice(0, 300)));
  await p.goto(`http://localhost:${PORT}/rechtliches/impressum.html`, { timeout: 100000 });
  await p.evaluate(([n, s, ordner]) => { document.head.innerHTML = '<style>*{margin:0}body{background:transparent;overflow:hidden}</style>'; document.body.innerHTML = ''; window.schalter = s; const e = document.createElement('script'); e.type = 'module'; e.src = `/@fs${ordner}/${n}.ts`; document.body.append(e); }, [name, JSON.parse(schalter), __dirname]);
  await p.waitForSelector('body[data-fertig]', { timeout: 45000 });
  await p.screenshot({ path: aus, omitBackground: true }); await br.close();
})().catch((e) => { console.log('ABBRUCH', e.message.slice(0, 300)); process.exit(1); });
