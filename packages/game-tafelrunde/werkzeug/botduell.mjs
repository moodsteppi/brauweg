/**
 * Bot gegen Bot: Ein Sitz spielt die neue Fassung, der Rest die alte.
 *
 *     npm run build --workspace @brauweg/game-tafelrunde
 *     cp -r packages/game-tafelrunde/dist packages/game-tafelrunde/tmp-alt
 *     # bot.ts aendern, neu bauen, dann:
 *     node packages/game-tafelrunde/werkzeug/botduell.mjs --alt packages/game-tafelrunde/tmp-alt
 *
 * (`tmp-*` steht in .gitignore. Die Kopie danach loeschen.)
 *
 * WOZU ES DA IST. Ob eine geaenderte Fassung des Bots staerker spielt, zeigt
 * nur ein Duell am selben Tisch. `gangarten.mjs` vergleicht allein die
 * Schrauben einer Gangart, `aufstellungsduell.mjs` allein die Aufstellung; fuer
 * feste Werte in bot.ts (`ANMARSCH_SEKUNDEN`) und fuer geaenderten Code gab es
 * bis zum 02.01.2027 nur Wegwerf-Skripte.
 *
 * Schalter:
 *
 *     --alt <ordner>       Gebaute alte Fassung (ein `dist`-Ordner). Pflicht.
 *     --neu <ordner>       Gebaute neue Fassung. Vorgabe: der eigene dist-Ordner.
 *     --partien 1200       Partien JE Saatbasis, ein Vielfaches der Sitzzahl.
 *     --saat botduell-v1   Saatbasis, mehrfach erlaubt. Andere Basis =
 *                          unabhaengige Stichprobe.
 *     --besetzung normal   Gangart aller Sitze: sanft, normal, hart, gemischt.
 *     --sitze 4            Sitze am Tisch, 2 bis 8.
 *     --json               Maschinenlesbar statt als Tabelle.
 *
 * WIE MAN DIE ZAHL LIEST. "Siege" sind die eindeutigen ersten Plaetze der neuen
 * Fassung, "erwartet" ist ihr Anteil bei gleicher Staerke (jede entschiedene
 * Partie durch die Zahl der Sitze). Erst ein Abstand ab zwei Standardfehlern
 * ("SF") sagt etwas, und auch dann gehoert eine zweite Saatbasis dazu. Der SF
 * kommt aus der Streuung zwischen den Sitzrunden; "SF unabh." ist die
 * Binomialformel, mit der die aelteren Duelle in bot.ts angegeben sind.
 *
 * JEDE SAAT WIRD EINMAL JE SITZ GESPIELT, und die neue Fassung sitzt jedes Mal
 * woanders. Gleiche Fassungen ergeben deshalb GENAU die Erwartung. Die Saat
 * haengt nicht an den Fassungen: Zwei Laeufe mit denselben Schaltern und einer
 * anderen neuen Fassung sehen dieselben Laeden.
 *
 * WAS ES NICHT SAGT. Regeln, Werte und Kampf kommen an JEDEM Sitz aus der ALTEN
 * Fassung, aus der neuen kommt nur die Entscheidung des Bots. Das Werkzeug
 * misst also NUR Aenderungen am Bot, keine an Regeln, Werten oder Karten —
 * dafuer ist `ausgewogenheit.mjs` da. Weichen die Werte ab, steht das als
 * Warnung in der Ausgabe (der neue Bot rechnet dann mit Zahlen, die am Tisch
 * nicht gelten); haben Zustand, Sicht oder Aktionen eine andere Form, bricht
 * das Werkzeug ab. Verglichen wird die Form an EINER Probepartie. Lehnt die
 * neue Fassung darin etwas ab, bricht es ebenfalls ab, ausser Partie oder Sicht
 * wichen schon vorher im Wert ab: Dann endet nur der Formvergleich an der Stelle.
 * Und wie stark der Bot gegen Menschen ist, sagt es auch nicht.
 *
 * WARUM ES GEBAUT SEIN MUSS: Der Kern steht in `dist/test/botduell.js`, und
 * die Proben benutzen denselben (test/botduell.test.ts).
 */

import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';

const HIER = dirname(fileURLToPath(import.meta.url));
const EIGENER_BAU = resolve(HIER, '../dist');
const DUELLSTAND = resolve(EIGENER_BAU, 'test/botduell.js');

function abbruch(...zeilen) {
  for (const zeile of zeilen) console.error(zeile);
  process.exit(1);
}

if (!existsSync(DUELLSTAND)) {
  abbruch(
    'Der Duellstand fehlt: ' + DUELLSTAND,
    'Erst uebersetzen:  npm run build --workspace @brauweg/game-tafelrunde',
  );
}

// Ueber `pathToFileURL`: Unter Windows haelt der ESM-Lader das "C:" eines
// absoluten Pfades sonst fuer ein Protokoll (ERR_UNSUPPORTED_ESM_URL_SCHEME).
const laden = (pfad) => import(pathToFileURL(pfad).href);

const { botduell, lesehilfe } = await laden(DUELLSTAND);

// ---------------------------------------------------------------------------
// Schalter
// ---------------------------------------------------------------------------

/**
 * Streng gelesen: Ein vertippter Schalter bricht ab, statt dass der Lauf
 * minutenlang die Vorgabe misst und niemand es merkt.
 */
function leseSchalter() {
  try {
    return parseArgs({
      options: {
        alt: { type: 'string' },
        neu: { type: 'string', default: EIGENER_BAU },
        partien: { type: 'string', default: '1200' },
        saat: { type: 'string', multiple: true, default: ['botduell-v1'] },
        besetzung: { type: 'string', default: 'normal' },
        sitze: { type: 'string', default: '4' },
        json: { type: 'boolean', default: false },
      },
    }).values;
  } catch (fehler) {
    return abbruch('Schalter: ' + fehler.message);
  }
}

const SCHALTER = leseSchalter();
if (SCHALTER.alt === undefined) {
  abbruch('--alt fehlt: der dist-Ordner der alten Fassung (siehe Kopf dieser Datei)');
}
const BESETZUNGEN = ['sanft', 'normal', 'hart', 'gemischt'];
if (!BESETZUNGEN.includes(SCHALTER.besetzung)) {
  abbruch(`--besetzung kennt nur ${BESETZUNGEN.join(', ')}`);
}

async function ladeFassung(name, angabe) {
  const ordner = resolve(angabe);
  const index = resolve(ordner, 'src/index.js');
  const bot = resolve(ordner, 'src/bot.js');
  for (const datei of [index, bot]) {
    if (!existsSync(datei)) {
      abbruch(`--${name}: Hier liegt keine gebaute Fassung, es fehlt ${datei}`);
    }
  }
  const regelwerk = await laden(index);
  const { botZug } = await laden(bot);
  if (typeof botZug !== 'function') abbruch(`--${name}: ${bot} hat kein botZug`);
  return { ordner, fassung: { regelwerk, bot: botZug } };
}

const ALT = await ladeFassung('alt', SCHALTER.alt);
const NEU = await ladeFassung('neu', SCHALTER.neu);

// ---------------------------------------------------------------------------
// Der Lauf
// ---------------------------------------------------------------------------

const beginn = Date.now();
let befund;
try {
  befund = botduell({
    alt: ALT.fassung,
    neu: NEU.fassung,
    partien: Number(SCHALTER.partien),
    saatBasen: SCHALTER.saat,
    sitzzahl: Number(SCHALTER.sitze),
    besetzung: SCHALTER.besetzung,
  });
} catch (fehler) {
  abbruch('ABGEBROCHEN, es gibt keine Zahlen.', fehler.message);
}
// Auf stderr: Die Laufzeit ist das Einzige, was zwischen zwei gleichen Laeufen
// schwankt, und die Tabelle auf stdout soll dieselbe sein.
console.error(`Laufzeit ${((Date.now() - beginn) / 1000).toFixed(1)} s`);

const urteil = lesehilfe(befund);

if (SCHALTER.json) {
  console.log(
    JSON.stringify(
      { alt: ALT.ordner, neu: NEU.ordner, besetzung: SCHALTER.besetzung, ...befund, urteil },
      null,
      2,
    ),
  );
  process.exit(0);
}

const kopf = ['Saatbasis', 'Partien', 'entschieden', 'Siege neu', 'erwartet', 'Abstand', 'SF', 'SF unabh.'];
const alsZeile = (name, z) => [
  name,
  String(z.partien),
  String(z.entschieden),
  String(z.siege),
  z.erwartet.toFixed(1),
  (z.siege - z.erwartet).toFixed(1),
  z.standardfehler === null ? '-' : z.standardfehler.toFixed(1),
  z.standardfehlerUnabhaengig.toFixed(1),
];
const zeilen = [
  ...befund.jeSaatbasis.map((z) => alsZeile(z.saatBasis, z)),
  alsZeile('GESAMT', befund.gesamt),
];
const breiten = kopf.map((_, i) => Math.max(...[kopf, ...zeilen].map((z) => z[i].length)));
const drucke = (z) =>
  console.log(
    '  ' + z.map((w, i) => (i === 0 ? w.padEnd(breiten[i]) : w.padStart(breiten[i]))).join('  '),
  );

console.log('');
console.log('Tafelrunde — Sitzduell: ein Sitz neu, die uebrigen alt');
console.log(`  alt: ${ALT.ordner}`);
console.log(`  neu: ${NEU.ordner}`);
console.log(`  ${befund.sitzzahl} Sitze, Besetzung ${SCHALTER.besetzung}, Regeln und Kampf aus der alten Fassung`);
if (befund.regelabweichung !== null) {
  console.log('');
  console.log(`  WARNUNG: Auch die Regeln oder Werte weichen ab, zuerst bei ${befund.regelabweichung}.`);
  console.log('  Gespielt wird nach den alten; der neue Bot rechnet zum Teil mit den neuen.');
}
console.log('');
drucke(kopf);
drucke(breiten.map((b) => '-'.repeat(b)));
for (const z of zeilen) drucke(z);
console.log('');
console.log('  ' + urteil);
console.log('');
