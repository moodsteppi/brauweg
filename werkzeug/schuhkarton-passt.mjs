/**
 * Passt „Schuhkarton“ vor der Runde ganz auf den Schirm? Misst Eingang, Raum und Freunde-Fenster in jeder Größe und jedem Zustand, auf Deutsch und Englisch,
 * mit und ohne Kerbe. Bestanden heißt: nichts rollt, nichts ragt hinaus oder wird abgeschnitten, jedes Bedienelement ist ganz zu sehen, mindestens
 * 44 × 44 groß und liegt frei, keine Schrift ist kleiner als 14. Seitlich wischen darf man nur in der Reihe der Figuren.
 *
 *   npx vite                                     # in packages/client, in einem zweiten Fenster
 *   node werkzeug/schuhkarton-passt.mjs [--adresse http://localhost:5173] [--nur <Muster im Namen des Zustands>] [--groesse 320x568,…]
 *                                       [--bilder <Ordner>] (statt zu messen: Bilder in doppelter Auflösung; dazu --rand mit Kerbe, --en auch auf Englisch)
 *                                       [--pc] (Rechner mit Maus: Fenstergrößen vom Laptop bis zum großen Schirm, mit dem PC-Zoom aus public/frueh.js)
 *
 * `playwright` steht nicht im Repo; das Skript findet es auch global (NODE_PATH=$(npm root -g)).
 */
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)('playwright');
const wert = (name, sonst) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? sonst : process.argv[i + 1]; };
const ADRESSE = `${wert('adresse', 'http://localhost:5173')}/src/schuhkarton/jagd/proben/raum.html`, NUR = new RegExp(wert('nur', '.')), BILDER = wert('bilder', null);

/** Breite, Höhe, und was ein Handy dieser Größe höchstens an Rand verlangt: oben, rechts, unten, links. */
const GROESSEN = [
  [320, 568, 24, 0, 24, 0], [360, 640, 32, 0, 24, 0], [375, 667, 47, 0, 34, 0], [390, 664, 47, 0, 34, 0], [390, 844, 47, 0, 34, 0], [430, 932, 59, 0, 34, 0],
  [568, 320, 0, 24, 16, 24], [667, 375, 0, 47, 21, 47], [844, 390, 0, 47, 21, 47], [932, 430, 0, 59, 21, 59], [768, 1024, 24, 0, 20, 0], [1280, 720, 0, 0, 0, 0],
  // Nicht verlangt, aber echt: quer mit offener Browserleiste.
  [640, 288, 0, 32, 0, 32], [844, 340, 0, 47, 21, 47],
];
const PC = process.argv.includes('--pc'), FENSTER = [[1280, 720], [1366, 650], [1920, 1080], [2560, 1440], [1000, 1300]].map((g) => [...g, 0, 0, 0, 0]);
const NIMM = (PC ? FENSTER : GROESSEN).filter(([b, h]) => !wert('groesse', null) || wert('groesse', '').split(',').includes(`${b}x${h}`));

const R = 'figuren=13', klick = (text) => (seite) => seite.locator('button', { hasText: text }).first().click();
/** Name, Adresse, und was man noch tun muss, bis der Zustand da ist. */
const ZUSTAENDE = [
  ['Eingang', 'bild=eingang'],
  ['Eingang, Hinweiszeile', 'bild=eingang&meldung=besetzt'],
  ['Eingang, Hinweis und „Noch einmal“', 'bild=eingang&meldung=unerreichbar&zurueck=1'],
  ['Eingang, alles zugleich', 'bild=eingang&meldung=laeuftSchon&zurueck=1&verbindet=1'],
  ['Eingang, Code aus dem Link', 'bild=eingang&raum=ABC234'],
  ['Eingang, Code aus dem Link, Hinweis', 'bild=eingang&raum=ABC234&meldung=raumFehlt'],
  ['Eingang, Code tippen', 'bild=eingang', klick(/Raum beitreten|Join room/)],
  ['Eingang, Code tippen, Hinweis', 'bild=eingang&meldung=raumFehlt', klick(/Raum beitreten|Join room/)],
  ['Raum, allein', `bild=raum&plaetze=4&leute=1&${R}`],
  ...[2, 3, 5, 6, 7].map((n) => [`Raum, ${n} Plätze`, `bild=raum&plaetze=${n}&leute=2&${R}`]),
  ['Raum, vier Plätze, Alien gewählt', `bild=raum&plaetze=4&leute=3&aliens=1&${R}`],
  ['Raum, acht Leute, lange Namen', `bild=raum&plaetze=8&leute=8&lang=1&${R}`],
  ['Raum, acht Leute, einer weg', `bild=raum&plaetze=8&leute=8&weg=1&${R}&skin=0`],
  ['Raum, acht Plätze, zwei Aliens', `bild=raum&plaetze=8&leute=4&aliens=2&${R}&skin=7`],
  ['Raum, acht Plätze, erst ein Alien', `bild=raum&plaetze=8&leute=4&aliens=1&${R}`],
  ['Raum, sechs Leute, zwei Aliens, lang', `bild=raum&plaetze=6&leute=6&aliens=2&lang=1&${R}`],
  ['Raum, Gast', `bild=raum&plaetze=4&leute=2&gast=1&${R}`],
  ['Raum, Gast, acht Leute, lange Namen', `bild=raum&plaetze=8&leute=8&gast=1&lang=1&aliens=2&${R}`],
  ['Raum, Fehlerzeile', `bild=raum&plaetze=8&leute=8&lang=1&hinweis=zuVieleLeute&${R}`],
  ['Raum, Fehlerzeile, längste', `bild=raum&plaetze=4&leute=2&hinweis=laeuftSchon&${R}`],
  ['Raum, Leitung weg', `bild=raum&plaetze=8&leute=8&getrennt=1&${R}`],
  ['Raum, Kopieren ging nicht', `bild=raum&plaetze=6&leute=3&${R}`, klick(/Link teilen|Share link/)],
  ['Raum, nur acht Figuren', 'bild=raum&plaetze=4&leute=2'],
  ['Raum, 30 Figuren, letzte gewählt', 'bild=raum&plaetze=4&leute=2&figuren=30&skin=29'],
  ['Freunde, keine', 'bild=freunde&freunde=0'],
  ['Freunde, drei', 'bild=freunde&freunde=3'],
  ['Freunde, zwanzig', 'bild=freunde&freunde=20'],
  ['Freunde, zwanzig, Antwort', 'bild=freunde&freunde=20', klick(/^Einladen$|^Invite$/)],
  ['Freunde, Gast', 'bild=freunde&freunde=gast'],
  ['Freunde, Fehler', 'bild=freunde&freunde=fehler'],
  ['Freunde, lädt', 'bild=freunde&freunde=laedt'],
  ['Gruppe, verbindet', 'bild=verbinde'],
  ['Haus wird aufgebaut', 'bild=aufbau'],
].filter(([name]) => NUR.test(name));

/** Läuft im Browser: alles, was an diesem Bild nicht stimmt, dazu ein paar Maße für die Tabelle. */
function miss([oben, rechts, unten, links]) {
  const B = innerWidth, H = innerHeight, falsch = [], wurzel = document.querySelector('[role=dialog]') ?? document.querySelector('.sk');
  const nenne = (e) => (e.getAttribute('aria-label') || e.textContent || e.className?.baseVal || e.className || e.tagName).toString().trim().slice(0, 28);
  const stil = (e) => getComputedStyle(e), da = (e) => { const r = e.getBoundingClientRect(), s = stil(e); return r.width > 1.5 && r.height > 1.5 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const f = (x) => Math.round(x * 10) / 10, eck = (r) => `${f(r.left)},${f(r.top)} bis ${f(r.right)},${f(r.bottom)}`;
  const d = document.documentElement;
  if (d.scrollHeight > H) falsch.push(`Seite rollt: ${d.scrollHeight} > ${H}`);
  if (d.scrollWidth > B) falsch.push(`Seite rollt quer: ${d.scrollWidth} > ${B}`);
  for (const e of document.querySelectorAll('.sk, .sk *')) {
    if (e instanceof SVGElement || !da(e) || e.matches('.sk-wort, h2')) continue;
    const s = stil(e), hoch = e.scrollHeight - e.clientHeight, breit = e.scrollWidth - e.clientWidth, name = e.className || e.tagName;
    if (/auto|scroll/.test(s.overflowY) && hoch > 1) falsch.push(`${name} rollt: ${hoch} zu viel`);
    if (/auto|scroll/.test(s.overflowX) && breit > 1 && !e.matches('.sk-figurenreihe')) falsch.push(`${name} rollt quer: ${breit} zu viel`);
    if (/hidden|clip/.test(s.overflowY) && hoch > 1 && !e.matches('.sk-figurenreihe > button')) falsch.push(`${name} schneidet ab: ${hoch} hoch`);
    if (/hidden|clip/.test(s.overflowX) && breit > 1 && s.textOverflow !== 'ellipsis' && !e.matches('.sk-figurenreihe > button')) falsch.push(`${name} schneidet ab: ${breit} breit`);
  }
  const reihe = document.querySelector('.sk-figurenreihe');
  const elemente = [...wurzel.querySelectorAll('button, a[href], input')].filter((e) => da(e) && !e.matches('.sk-figurenpfeil'));
  const drin = (e) => reihe?.contains(e) ?? false, kaesten = elemente.filter((e) => !drin(e)).map((e) => ({ e, r: e.getBoundingClientRect() }));
  let klein = Infinity;
  for (const e of elemente) {
    const r = e.getBoundingClientRect();
    klein = Math.min(klein, r.width, r.height);
    if (r.width < 43.9 || r.height < 43.9) falsch.push(`zu klein: ${nenne(e)} ${f(r.width)} × ${f(r.height)}`);
    if (r.top < oben - 0.5 || r.bottom > H - unten + 0.5 || (!drin(e) && (r.left < links - 0.5 || r.right > B - rechts + 0.5))) falsch.push(`nicht ganz im Bild: ${nenne(e)} ${eck(r)}`);
  }
  // Ein Fenster ist kleiner als der Schirm: Was darin steht, bleibt auch darin.
  const fenster = wurzel.matches('[role=dialog]') ? wurzel.getBoundingClientRect() : null, imFenster = (r) => !fenster || (r.left > fenster.left + 3 && r.right < fenster.right - 3 && r.top > fenster.top - 0.5 && r.bottom < fenster.bottom + 0.5);
  for (const { e, r } of kaesten) if (!imFenster(r)) falsch.push(`ragt aus dem Fenster: ${nenne(e)} ${eck(r)}`);
  const trifft = (a, b, luft = 0.75) => a.left < b.right - luft && b.left < a.right - luft && a.top < b.bottom - luft && b.top < a.bottom - luft;
  kaesten.forEach((a, i) => { for (const b of kaesten.slice(i + 1)) if (!a.e.contains(b.e) && !b.e.contains(a.e) && trifft(a.r, b.r)) falsch.push(`liegen übereinander: ${nenne(a.e)} / ${nenne(b.e)}`); });
  // Jedes Stück Text: groß genug, im Bild, in seinem Knopf und nicht unter einem anderen.
  let schrift = Infinity;
  const texte = [], lauf = document.createTreeWalker(wurzel, NodeFilter.SHOW_TEXT);
  while (lauf.nextNode()) {
    const k = lauf.currentNode, e = k.parentElement;
    if (!k.data.trim() || e.closest('svg') || !da(e) || e.closest('.sk-wort') && !da(e.closest('.sk-wort'))) continue;
    // Der PC-Zoom steckt in den Kästen, aber nicht in der Schriftgröße.
    const lupe = e.currentCSSZoom ?? 1, gross = parseFloat(stil(e).fontSize) * lupe;
    schrift = Math.min(schrift, gross);
    if (gross < 13.95) falsch.push(`Schrift ${stil(e).fontSize}: ${k.data.trim().slice(0, 24)}`);
    const bereich = document.createRange(); bereich.selectNodeContents(k);
    let { left, top, right, bottom } = bereich.getBoundingClientRect();
    // Eine Zeile ist höher als ihre Buchstaben; gezählt wird, was man sieht. Ein gekürzter Text hat zwei Kästen in derselben Zeile.
    const zeilen = new Set([...bereich.getClientRects()].map((r) => Math.round(r.top))).size, zuviel = Math.max(0, (bottom - top) - zeilen * gross) / 2; top += Math.min(4 * lupe, zuviel); bottom -= Math.min(4 * lupe, zuviel);
    for (let v = e; v && v !== wurzel; v = v.parentElement) if (stil(v).overflowX !== 'visible') { const r = v.getBoundingClientRect(); left = Math.max(left, r.left); right = Math.min(right, r.right); }
    if (right <= left) continue;
    texte.push({ e, was: k.data.trim().slice(0, 24), r: { left, top, right, bottom } });
  }
  for (const { e, was, r } of texte) {
    if (r.top < oben - 1 || r.bottom > H - unten + 1 || (!drin(e) && (r.left < links - 1 || r.right > B - rechts + 1))) falsch.push(`Text nicht im Bild: ${was} ${eck(r)}`);
    if (!imFenster(r)) falsch.push(`Text ragt aus dem Fenster: ${was} ${eck(r)}`);
    const knopf = e.closest('button, .sk-platz, .sk-hinweis, li');
    if (knopf) { const k = knopf.getBoundingClientRect(); if (r.left < k.left - 0.5 || r.right > k.right + 0.5 || r.top < k.top - 0.5 || r.bottom > k.bottom + 0.5) falsch.push(`Text ragt aus seinem Feld: ${was} ${eck(r)} aus ${eck(k)}`); }
    if (!drin(e)) for (const { e: b, r: q } of kaesten) if (!b.contains(e) && trifft(r, q)) falsch.push(`Text unter Knopf: ${was} / ${nenne(b)}`);
  }
  texte.forEach((a, i) => { for (const b of texte.slice(i + 1)) if (!drin(a.e) && !drin(b.e) && trifft(a.r, b.r, 1.5)) falsch.push(`Texte übereinander: ${a.was} / ${b.was}`); });
  const m = { klein: f(klein), schrift: f(schrift) };
  if (reihe && da(reihe) && !document.querySelector('[role=dialog]')) {
    const an = reihe.querySelector('[aria-checked=true]').getBoundingClientRect(), r = reihe.getBoundingClientRect(), alle = reihe.querySelectorAll('button');
    if (an.left < Math.max(r.left, links) - 1 || an.right > Math.min(r.right, B - rechts) + 1) falsch.push(`gewählte Figur nicht im Bild: ${eck(an)}`);
    if (reihe.scrollWidth > reihe.clientWidth + 4) {
      const w = reihe.parentElement.dataset, mussLinks = reihe.scrollLeft > 4, mussRechts = reihe.scrollWidth - reihe.clientWidth - reihe.scrollLeft > 4;
      if (mussLinks !== ('links' in w) || mussRechts !== ('rechts' in w)) falsch.push('Rand der Figurenreihe zeigt das Falsche');
    }
    if (new Set([...alle].map((x) => Math.round(x.getBoundingClientRect().top))).size !== 1) falsch.push('Figuren in mehr als einer Reihe');
    m.reihe = f(r.height);
    m.figur = f(Math.min(...[...document.querySelectorAll('.sk-platz > svg')].map((x) => x.getBoundingClientRect().height)));
  }
  const bild = document.querySelector('.sk-eingang-bild');
  if (bild) m.bild = f(bild.getBoundingClientRect().height);
  return { falsch: [...new Set(falsch)], m };
}

const browser = await chromium.launch();
const kontext = await browser.newContext({ reducedMotion: 'reduce', deviceScaleFactor: BILDER ? 2 : 1, hasTouch: !PC });
let seite;
const ruhe = () => seite.evaluate(async () => { await document.fonts.ready; for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame); });
const setzeRand = (g, mit) => seite.evaluate(([oben, rechts, unten, links]) => {
  const s = document.querySelector('.sk').style;
  s.setProperty('--oben', `${Math.max(8, oben)}px`); s.setProperty('--rechts', `${Math.max(12, rechts)}px`); s.setProperty('--unten', `${Math.max(12, unten)}px`); s.setProperty('--links', `${Math.max(12, links)}px`);
}, mit ? g.slice(2) : [0, 0, 0, 0]);

/** Ein Zustand in allen Größen. Er wird einmal geladen und dann umgezogen, wie ein Handy, das man dreht. */
async function gehDurch([name, adresse, tu], en) {
  await seite?.close().catch(() => undefined);
  seite = await kontext.newPage();
  // Auf einem beschäftigten Rechner lädt der Entwicklungsserver lange.
  seite.setDefaultTimeout(120_000);
  await seite.setViewportSize({ width: 390, height: 844 });
  await seite.goto(`${ADRESSE}?${adresse}${en ? '&en=1' : ''}`);
  await seite.waitForSelector('.sk-eingang, .sk-warteraum, .sk-aufbau', { timeout: 60_000 });
  if (PC) await seite.addScriptTag({ url: '/frueh.js' });
  await seite.waitForTimeout(350);
  if (tu) { await tu(seite); await seite.waitForTimeout(350); }
  const werte = [];
  for (const g of NIMM) for (const rand of g.slice(2).some(Boolean) ? [false, true] : [false]) {
    if (BILDER && rand !== process.argv.includes('--rand')) continue;
    await seite.setViewportSize({ width: g[0], height: g[1] });
    await setzeRand(g, rand);
    await ruhe();
    if (BILDER) await seite.screenshot({ path: join(BILDER, `${g[0]}x${g[1]}${rand ? '-rand' : ''}${en ? '-en' : ''}-${name.replace(/[^\p{L}\d]+/gu, '-').replace(/-$/, '')}.png`) });
    else werte.push({ g: `${g[0]}×${g[1]}`, rand, ...await seite.evaluate(miss, rand ? g.slice(2) : [0, 0, 0, 0]) });
  }
  return werte;
}

const tafel = new Map(NIMM.map((g) => [`${g[0]}×${g[1]}`, { faelle: 0, gut: 0, klein: Infinity, schrift: Infinity, bild: Infinity, figur: Infinity, reihe: Infinity }]));
let schlecht = 0;
if (BILDER) mkdirSync(BILDER, { recursive: true });
for (const zustand of ZUSTAENDE) for (const en of BILDER && !process.argv.includes('--en') ? [false] : [false, true]) {
  let werte = null;
  // Packt der Entwicklungsserver mittendrin seine Pakete neu oder geht der Speicher aus, geht eine Seite kaputt; die nächste ist wieder heil.
  for (let mal = 1; werte === null; mal++) try { werte = await gehDurch(zustand, en); } catch (f) { if (mal === 4) throw f; }
  for (const { g, rand, falsch, m } of werte) {
    const z = tafel.get(g);
    z.faelle++;
    if (falsch.length) {
      schlecht++;
      console.log(`\n✗ ${g}${rand ? ' Rand' : ''} ${en ? 'en' : 'de'} ${zustand[0]}\n   ${falsch.slice(0, 6).join('\n   ')}${falsch.length > 6 ? `\n   … ${falsch.length - 6} weitere` : ''}`);
    } else z.gut++;
    for (const k of Object.keys(m)) z[k] = Math.min(z[k], m[k]);
  }
  console.error(`${en ? 'en' : 'de'} ${zustand[0]}`);
}
await browser.close();
if (!BILDER) {
  const zahl = (x) => (Number.isFinite(x) ? String(x) : '–');
  console.log('\n| Größe | bestanden | kleinste Tippfläche | kleinste Schrift | Titelbild ab | Figur auf der Bühne ab | Figurenreihe ab |\n|---|---|---|---|---|---|---|');
  for (const [g, z] of tafel) console.log(`| ${g} | ${z.gut} von ${z.faelle} | ${zahl(z.klein)} | ${zahl(z.schrift)} | ${zahl(z.bild)} | ${zahl(z.figur)} | ${zahl(z.reihe)} |`);
  process.exitCode = schlecht ? 1 : 0;
}
