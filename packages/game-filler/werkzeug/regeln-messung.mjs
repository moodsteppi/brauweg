/**
 * Filler: Bot gegen Bot mit den Regeln vom 06.12.2026 (Build mit sechs
 * Mauern, neun freien Zuegen und Startstern, gelockerte Mauerregel, Ende sobald der
 * Sieg feststeht) — oder zum Vergleich mit der Vorgabe von vorher.
 *
 *     npm run build      (im Wurzelverzeichnis)
 *     node packages/game-filler/werkzeug/regeln-messung.mjs --variante build
 *     node packages/game-filler/werkzeug/regeln-messung.mjs --variante extreme --vorgabe alt
 *
 * Schalter:
 *     --variante build|extreme   (Pflicht)
 *     --vorgabe neu|alt  neu (Vorgabe): DEFAULT_REGELN. alt: dieselbe ohne die
 *                        Felder vom 06.12.2026 — wie test/vorher.ts, hier
 *                        abgeschrieben, weil das Skript nur `dist/src` laedt.
 *     --mauern k         Mauerzuschlag fuer Sitz 1 statt der Vorgabe.
 *     --punkte k         Punktzuschlag fuer Sitz 1 (`punkteZuschlagSitz1`).
 *     --barrieren k --frei k --streng --ohne-ende
 *                        Fuer die Zerlegung, welche Aenderung was bewirkt:
 *                        Mauervorrat bzw. mauerfreie Zuege im Aufbau der
 *                        Spielart, strenge statt gelockerter Mauerregel,
 *                        Ende erst wie vorher. Nur mit --vorgabe neu.
 *     --n 1000 --start 1000   Partie i spielt auf saatHex(i).
 *     --faeden 11        Arbeitsfaeden (Vorgabe: Kerne - 1).
 *     --json             Rohe Zahlen statt Tabelle.
 *
 * Was gemessen wird, je Partie:
 *   - Sieger nach der Wertung des Moduls und die Zugzahl (`zug`, Farbzuege
 *     ueber beide Sitze),
 *   - gesetzte Mauern je Sitz,
 *   - ob die Partie durch die neue Regel endete ("entschieden": nach dem
 *     Ende liegen noch Felder, die jemand erreicht — also umkaempfte, die
 *     neutral blieben),
 *   - ob sie durch fruehes Abschneiden entschieden wurde: Der Verlierer
 *     erreichte ab einem Zug kein freies Feld mehr, waehrend noch mindestens
 *     ABGESCHNITTEN_AB freie Felder fuer den Gewinner offen waren. Mit der
 *     gelockerten Regel darf das nicht mehr durch eine fremde Mauer allein
 *     geschehen (Regel 2b), wohl aber durch eigene Mauern oder fremde
 *     Koerper — genau das soll die Zahl zeigen.
 *
 * Die Saatfolge ist dieselbe wie in simulation.mjs und ausgleich-messung.mjs
 * (`saatHex`, hier abgeschrieben, weil simulation.mjs beim Import seine
 * eigene Messung startet).
 */

import { existsSync } from 'node:fs';
import os from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const hier = dirname(fileURLToPath(import.meta.url));
const dist = resolve(hier, '..', 'dist', 'src');
if (!existsSync(resolve(dist, 'partie.js'))) {
  console.error('dist fehlt. Erst im Wurzelverzeichnis bauen: npm run build');
  process.exit(2);
}
const laden = (datei) => import(pathToFileURL(resolve(dist, datei)).href);

/** Ab so vielen offenen Feldern fuer den Gewinner zaehlt ein Einschluss als "frueh". */
const ABGESCHNITTEN_AB = 10;

/** Feste 128-Bit-Hexkette je Index — wortgleich mit simulation.mjs. */
function saatHex(i) {
  let a = (0x9e3779b9 ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0;
  const wort = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0).toString(16).padStart(8, '0');
  };
  return wort() + wort() + wort() + wort();
}

/** Der Regelsatz des Laufs. */
function regelnFuer(R, variante, vorgabe, mauern, zerlegung = {}, punkte = null) {
  let regeln = { ...R.DEFAULT_REGELN, variante };
  if (vorgabe === 'alt') {
    const { lockereMauerregel: _l, ...extremeAlt } = R.AUFBAU_JE_SPIELART.extreme;
    const { farbenZuViert: _f, entschiedenesEnde: _e, ...rest } = regeln;
    regeln = {
      ...rest,
      aufbauJeSpielart: { extreme: extremeAlt },
      ausgleichJeSpielart: { ...rest.ausgleichJeSpielart, build: { barrierenZuschlagSitz1: 1 } },
    };
  }
  const { barrieren, frei, streng, ohneEnde } = zerlegung;
  if (vorgabe === 'neu' && (barrieren != null || frei != null || streng)) {
    const eintrag = { ...regeln.aufbauJeSpielart[variante] };
    if (barrieren != null) eintrag.barrieren = barrieren;
    if (frei != null) eintrag.mauerfreieZuege = frei;
    if (streng) delete eintrag.lockereMauerregel;
    regeln = { ...regeln, aufbauJeSpielart: { ...regeln.aufbauJeSpielart, [variante]: eintrag } };
  }
  if (ohneEnde) {
    const { entschiedenesEnde: _e, ...rest } = regeln;
    regeln = rest;
  }
  if (punkte !== null) {
    regeln = {
      ...regeln,
      ausgleichJeSpielart: {
        ...regeln.ausgleichJeSpielart,
        [variante]: { ...(regeln.ausgleichJeSpielart?.[variante] ?? {}), punkteZuschlagSitz1: punkte },
      },
    };
  }
  if (mauern !== null) {
    regeln = {
      ...regeln,
      ausgleichJeSpielart: {
        ...regeln.ausgleichJeSpielart,
        [variante]: { ...(regeln.ausgleichJeSpielart?.[variante] ?? {}), barrierenZuschlagSitz1: mauern },
      },
    };
  }
  return regeln;
}

if (!isMainThread) {
  const P = await laden('partie.js');
  const R = await laden('regeln.js');
  const { sichtFuer } = await laden('sicht.js');
  const { botZug } = await laden('bot.js');
  const { variante, vorgabe, mauern, zerlegung, punkte, von, bis } = workerData;
  const regeln = regelnFuer(R, variante, vorgabe, mauern, zerlegung, punkte);
  const raus = [];
  for (let i = von; i < bis; i++) {
    let p = P.erstellePartie(regeln, [0, 1], saatHex(i));
    const gebaut = { 0: 0, 1: 0 };
    let n = 0;
    /** Erster Zug, ab dem ein Sitz nichts mehr erreichte, und was der andere da noch hatte. */
    const eingeschlossen = { 0: null, 1: null };
    while (!p.fertig && n++ < 800) {
      const aktion = botZug(sichtFuer(p, p.dran));
      if (aktion.typ === 'barriere') gebaut[p.dran]++;
      p = P.fuehreAus(p, p.dran, aktion);
      if (p.fertig) break;
      const sperren = new Set(p.barrieren);
      for (const s of [0, 1]) {
        if (eingeschlossen[s] !== null) continue;
        if (P.erreichbareFreie(p, s, sperren) === 0) {
          eingeschlossen[s] = { zug: p.zug, anderer: P.erreichbareFreie(p, 1 - s, sperren) };
        }
      }
    }
    if (!p.fertig) throw new Error(`Partie ${i} nach ${n} Zuegen nicht fertig`);
    const sieger = P.sieger(p);
    const verlierer = sieger === null ? null : 1 - sieger;
    const einschluss = verlierer === null ? null : eingeschlossen[verlierer];
    raus.push({
      i,
      sieger,
      zuege: p.zug,
      mauern0: gebaut[0],
      mauern1: gebaut[1],
      entschieden: p.autoEndeNeutral !== undefined && P.vonIrgendwemErreichbareFreie(p, new Set(p.barrieren)) > 0,
      neutral: p.autoEndeNeutral?.length ?? 0,
      abgeschnitten: einschluss !== null && einschluss.anderer >= ABGESCHNITTEN_AB,
      abgeschnittenZug: einschluss?.zug ?? null,
      mauernSitz1: p.regeln.barrierenZuschlagSitz1 ?? 0,
      punkteSitz1: p.regeln.punkteZuschlagSitz1 ?? 0,
      barrieren: p.regeln.barrieren,
    });
  }
  parentPort.postMessage(raus);
} else {
  const argv = process.argv.slice(2);
  const schalter = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i < 0 ? null : argv[i + 1];
  };
  const zahl = (name, vorgabe) => (schalter(name) === null ? vorgabe : Number(schalter(name)));
  const variante = schalter('variante');
  if (!['build', 'extreme'].includes(variante)) {
    console.error('--variante build|extreme fehlt');
    process.exit(2);
  }
  const vorgabe = schalter('vorgabe') ?? 'neu';
  const mauern = zahl('mauern', null);
  const punkte = zahl('punkte', null);
  const zerlegung = {
    barrieren: zahl('barrieren', null),
    frei: zahl('frei', null),
    streng: argv.includes('--streng'),
    ohneEnde: argv.includes('--ohne-ende'),
  };
  const N = zahl('n', 1000);
  const START = zahl('start', 1000);
  const FAEDEN = Math.max(1, zahl('faeden', os.cpus().length - 1));

  const teile = [];
  const stueck = Math.max(5, Math.ceil(N / (FAEDEN * 4)));
  for (let von = START; von < START + N; von += stueck) teile.push({ von, bis: Math.min(START + N, von + stueck) });
  const t0 = Date.now();
  let naechster = 0;
  let fertig = 0;
  const ergebnisse = [];
  await Promise.all(
    Array.from({ length: FAEDEN }, async () => {
      while (naechster < teile.length) {
        const t = teile[naechster++];
        const r = await new Promise((ok, fehler) => {
          const w = new Worker(fileURLToPath(import.meta.url), {
            workerData: { variante, vorgabe, mauern, zerlegung, punkte, ...t },
          });
          w.once('message', ok);
          w.once('error', fehler);
        });
        ergebnisse.push(...r);
        fertig++;
        process.stderr.write(`\r${fertig}/${teile.length} Teile, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      }
    }),
  );
  process.stderr.write('\n');
  ergebnisse.sort((a, b) => a.i - b.i);

  const n = ergebnisse.length;
  const anteil = (k) => ({ wert: (100 * k) / n, se: 100 * Math.sqrt(((k / n) * (1 - k / n)) / n) });
  const zahlVon = (f) => ergebnisse.filter(f).length;
  const mittel = (f, menge = ergebnisse) => menge.reduce((s, e) => s + f(e), 0) / Math.max(1, menge.length);
  const abgeschnitten = ergebnisse.filter((e) => e.abgeschnitten);
  const bericht = {
    variante,
    vorgabe,
    zerlegung,
    n,
    start: START,
    barrieren: ergebnisse[0].barrieren,
    mauernZuschlagSitz1: ergebnisse[0].mauernSitz1,
    punkteZuschlagSitz1: ergebnisse[0].punkteSitz1,
    sitz0: anteil(zahlVon((e) => e.sieger === 0)),
    sitz1: anteil(zahlVon((e) => e.sieger === 1)),
    remis: anteil(zahlVon((e) => e.sieger === null)),
    zuege: mittel((e) => e.zuege),
    mauern: { sitz0: mittel((e) => e.mauern0), sitz1: mittel((e) => e.mauern1) },
    entschieden: anteil(zahlVon((e) => e.entschieden)),
    neutral: mittel((e) => e.neutral, ergebnisse.filter((e) => e.entschieden)),
    abgeschnitten: anteil(abgeschnitten.length),
    abgeschnittenZug: mittel((e) => e.abgeschnittenZug, abgeschnitten),
    sekunden: Math.round((Date.now() - t0) / 1000),
  };
  if (argv.includes('--json')) {
    console.log(JSON.stringify(bericht, null, 2));
  } else {
    const f = (x) => `${x.wert.toFixed(1).replace('.', ',')} ± ${x.se.toFixed(1).replace('.', ',')}`;
    const k = (x) => x.toFixed(1).replace('.', ',');
    console.log(
      `# Filler ${variante}, Vorgabe ${vorgabe}, Saaten ${START}..${START + n - 1} (n = ${n}), ` +
        `${bericht.barrieren} Mauern, Sitz 1 +${bericht.mauernZuschlagSitz1} Mauern +${bericht.punkteZuschlagSitz1} Punkte`,
    );
    console.log(`Sitz 0 ${f(bericht.sitz0)} | Sitz 1 ${f(bericht.sitz1)} | remis ${f(bericht.remis)}`);
    console.log(
      `Zuege ${k(bericht.zuege)} | gebaute Mauern Sitz 0 ${k(bericht.mauern.sitz0)}, Sitz 1 ${k(bericht.mauern.sitz1)}`,
    );
    console.log(
      `entschieden vor Schluss ${f(bericht.entschieden)} (dabei neutral ${k(bericht.neutral)} Felder) | ` +
        `frueh abgeschnitten ${f(bericht.abgeschnitten)} (ab Zug ${k(bericht.abgeschnittenZug)})`,
    );
    console.log(`${bericht.sekunden} s`);
  }
}
