/**
 * Was ein Bild der Fangjagd kostet, an festen Stellen im Haus: Zeichenaufrufe, Dreiecke, und wie oft jeder Bildpunkt gerechnet wird, im Ganzen und je teurem Programm.
 *
 *   cd packages/client && npx vite --port 5235 --host 127.0.0.1
 *   NODE_PATH=$(npm root -g) node scripts/fangjagd-kosten-messen.mjs <ausgabe.json> [stelle,stelle] [niedrig|hoch]
 *
 * Die Millisekunden kommen von dem Rechner, auf dem es läuft, und dort malt der Prozessor: Sie taugen nur zum Vergleichen, nie als Zahl für ein Handy. Die Überdeckung ist dagegen genau.
 * Gezählt wird sie so: Jedes Programm läuft ganz normal, samt `discard` und Tiefe, schreibt am Ende aber statt seiner Farbe eine Eins, und alles wird zusammengezählt.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [ausgabe = 'kosten.json', nur, nurGuete] = process.argv.slice(2);
const STELLEN = {
  aquarium: 'lage=ort&x=57.5&y=2&z=59.5&winkel=0.6&ax=20&az=30', planet: 'lage=ort&x=55.95&y=2.4&z=52.4&winkel=1.57&ax=20&az=30', kuechentuer: 'lage=ort&x=57.4&y=0&z=45.4&winkel=0&ax=20&az=30', momo: 'lage=ort&x=52&y=2.4&z=50&winkel=-1.57&ax=20&az=30',
  futtertisch: 'lage=ort&x=42&y=3&z=59.85&winkel=0&ax=20&az=30', wohnzimmer: 'lage=wohn', bad: 'lage=ort&x=14&y=0&z=56&winkel=0.5&ax=20&az=30',
};
/** Woran man ein Programm erkennt: an etwas, das nur in seinem Quelltext steht. */
const KLASSEN = { planet: 'uSchiffe', fenster: 'uniform sampler2D tBild', truemmer: 'uNahtweite', staub: 'vDampf', raketen: 'vHinten|vSonnig|vEck', wasser: 'float netz\\(|float kaustik|vArt', spacarium: 'vFeld.y, vFeld.x|uNerv' };

const zaehler = () => {
  const G = WebGL2RenderingContext.prototype, alt = {}; window.zaehlt = { an: false, klasse: null };
  for (const n of ['shaderSource', 'attachShader', 'useProgram', 'clearColor', 'enable', 'disable', 'blendFunc', 'blendFuncSeparate', 'blendEquation', 'blendEquationSeparate', 'drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) alt[n] = G[n];
  const weg = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (art, w) { return weg.call(this, art, art.startsWith('webgl') ? { ...w, antialias: false, preserveDrawingBuffer: true } : w); };
  G.shaderSource = function (s, t) {
    s.quelle = t;
    const aus = /layout\(location = 0\) out highp vec4 (\w+)/.exec(t)?.[1];
    return alt.shaderSource.call(this, s, aus ? `${t.replace(/void\s+main\s*\(\s*(void)?\s*\)/, 'void haupt_()')}\nuniform float uZaehlt; uniform float uKlasse; void main() { haupt_(); if (uZaehlt > 0.5) ${aus} = vec4(1.0 / 255.0, uKlasse / 255.0, 0.0, 1.0); }` : t);
  };
  G.attachShader = function (p, s) { if (/out highp vec4/.test(s.quelle)) p.quelle = s.quelle; return alt.attachShader.call(this, p, s); };
  G.useProgram = function (p) { this.jetzt = p; return alt.useProgram.call(this, p); };
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) G[n] = function (...a) {
    const p = this.jetzt, z = window.zaehlt;
    p.orte ??= [this.getUniformLocation(p, 'uZaehlt'), this.getUniformLocation(p, 'uKlasse')];
    this.uniform1f(p.orte[0], z.an ? 1 : 0); this.uniform1f(p.orte[1], z.klasse?.test(p.quelle) ? 1 : 0);
    if (!z.an) return alt[n].apply(this, a);
    const mischt = this.isEnabled(this.BLEND), f = [this.BLEND_SRC_RGB, this.BLEND_DST_RGB, this.BLEND_SRC_ALPHA, this.BLEND_DST_ALPHA].map((x) => this.getParameter(x)), e = [this.BLEND_EQUATION_RGB, this.BLEND_EQUATION_ALPHA].map((x) => this.getParameter(x));
    alt.enable.call(this, this.BLEND); alt.blendFunc.call(this, this.ONE, this.ONE); alt.blendEquation.call(this, this.FUNC_ADD);
    alt[n].apply(this, a);
    if (!mischt) alt.disable.call(this, this.BLEND); alt.blendFuncSeparate.call(this, ...f); alt.blendEquationSeparate.call(this, ...e);
  };
  G.clearColor = function (...a) { this.grund = a; return alt.clearColor.apply(this, window.zaehlt.an ? [0, 0, 0, 0] : a); };
  const leere = G.clear; G.clear = function (m) { alt.clearColor.apply(this, window.zaehlt.an ? [0, 0, 0, 0] : this.grund ?? [0, 0, 0, 1]); return leere.call(this, m); };
};
const messe = ({ u, klassen }) => {
  const s = window.probe.szene, haus = s.vorrat.haus, maler = s.renderer, gl = maler.getContext(), b = gl.drawingBufferWidth, h = gl.drawingBufferHeight, alles = new Uint8Array(4 * b * h), eins = new Uint8Array(4);
  cancelAnimationFrame(s.laeuft); haus.inkursion(u, u ? 1 : 0, 1.3); maler.info.autoReset = false;
  const male = () => { s.zeichneHaus(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, eins); };
  male(); male(); maler.info.reset(); male();
  const { calls: aufrufe, triangles: dreiecke, points: punkte } = maler.info.render, zeiten = Array.from({ length: 9 }, () => { const t = performance.now(); male(); return performance.now() - t; }).sort((x, y) => x - y);
  window.zaehlt.an = true;
  const zaehle = (k) => { window.zaehlt.klasse = k && new RegExp(k); s.zeichneHaus(); gl.readPixels(0, 0, b, h, gl.RGBA, gl.UNSIGNED_BYTE, alles); let n = 0; for (let i = k ? 1 : 0; i < alles.length; i += 4) n += alles[i]; return Math.round((100 * n) / (b * h)) / 100; };
  const deckung = zaehle(null), je = Object.fromEntries(Object.entries(klassen).map(([n, k]) => [n, zaehle(k)]).filter(([, w]) => w > 0));
  window.zaehlt.an = false; s.laeuft = requestAnimationFrame(s.zeichne);
  return { aufrufe, dreiecke, punkte, ms: Math.round(zeiten[2]), deckung, je };
};

const browser = await chromium.launch(), ergebnis = [];
for (const guete of nurGuete ? [nurGuete] : ['niedrig', 'hoch']) for (const [stelle, wo] of Object.entries(STELLEN)) {
  if (nur && !nur.split(',').includes(stelle)) continue;
  const seite = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: guete === 'hoch' ? 2 : 1.5 }); seite.setDefaultTimeout(180_000);
  seite.on('pageerror', (e) => console.log('FEHLER', stelle, e.message.slice(0, 200)));
  await seite.addInitScript(zaehler);
  await seite.goto(`http://127.0.0.1:5235/src/schuhkarton/jagd/proben/runde.html?nurbild=1&guete=${guete}&${wo}`, { waitUntil: 'domcontentloaded' });
  await seite.waitForFunction(() => window.probe?.szene?.messung?.aufrufe > 20); await seite.waitForTimeout(4000);
  for (const u of stelle === 'wohnzimmer' || stelle === 'bad' ? [0, 0.7] : [0, 0.3, 0.5, 0.7, 0.92]) { const z = { guete, stelle, u, ...(await seite.evaluate(messe, { u, klassen: KLASSEN })) }; ergebnis.push(z); console.log(JSON.stringify(z)); writeFileSync(ausgabe, JSON.stringify(ergebnis)); }
  await seite.screenshot({ path: ausgabe.replace(/\.json$/, `-${guete}-${stelle}.png`) }); await seite.close();
}
await browser.close();
