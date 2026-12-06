/**
 * Misst die Fairness der Eiland-Karten ueber viele Saaten.
 *
 * Aufruf (nach `npm run build` im Wurzelverzeichnis):
 *
 *   node packages/game-eiland/werkzeug/fairness-messen.mjs [anzahl]
 *
 * Gibt zweierlei aus:
 *   1. die UNGEPRUEFTE Verteilung der Kandidaten (`wuerfleKarte`) — daraus
 *      sind die Schwellen in src/fairness.ts gewaehlt;
 *   2. was nach der Pruefung gespielt wird (`erstellePartie`): wie viele
 *      Versuche es brauchte, wie fair die gespielte Karte ist, wie die
 *      ersten Haeuser liegen, und wie Bot-gegen-Bot-Partien ausgehen.
 *
 * Wer die Schwellen oder die Kartenerzeugung aendert, laesst das hier laufen
 * und traegt die neuen Zahlen in den Kommentar ueber den Schwellen ein.
 */

import {
  DEFAULT_REGELN,
  baueFaireKarte,
  baueZufall,
  botZug,
  erstellePartie,
  fuehreAus,
  gebietsKosten,
  hausDifferenz,
  istBereit,
  istFair,
  kartenKennzahlen,
  sichtFuer,
  wuerfleKarte,
} from '../dist/src/index.js';

const anzahl = Number(process.argv[2] ?? 2000);
const regeln = DEFAULT_REGELN;

const quantil = (werte, q) => {
  const s = [...werte].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const zeile = (name, werte) =>
  console.log(
    `  ${name.padEnd(11)} Median ${quantil(werte, 0.5).toFixed(3)}  75 % ${quantil(werte, 0.75).toFixed(3)}  90 % ${quantil(werte, 0.9).toFixed(3)}  max ${Math.max(...werte).toFixed(3)}`,
  );

// 1. Ungepruefte Kandidaten.
const roh = { erreichbar: [], voronoi: [], nah: [], mitte: [], hausplaetze: [] };
let bestanden = 0;
for (let s = 0; s < anzahl; s++) {
  const karte = wuerfleKarte(regeln, baueZufall(s * 7919 + 13));
  const k = kartenKennzahlen(karte.gelaende, regeln);
  for (const feld of Object.keys(roh)) roh[feld].push(k[feld]);
  if (istFair(k, regeln.ornamente)) bestanden++;
}
console.log(`Kandidaten (ungeprueft), ${anzahl} Saaten:`);
for (const [name, werte] of Object.entries(roh)) zeile(name, werte);
console.log(`  bestehen alle Schwellen: ${((bestanden / anzahl) * 100).toFixed(1)} %`);

// 2. Gespielte Karten.
const versuche = [];
const gespielt = { voronoi: [], nah: [], mitte: [], hausplaetze: [] };
let unfair = 0;
let schieflageMax = 0;
let hausMax = 0;
for (let s = 0; s < anzahl; s++) {
  const karte = baueFaireKarte(regeln, baueZufall(s));
  versuche.push(karte.versuch + 1);
  if (!istFair(karte.kennzahlen, regeln.ornamente)) unfair++;
  for (const feld of Object.keys(gespielt)) gespielt[feld].push(karte.kennzahlen[feld]);
  const partie = erstellePartie(regeln, [0, 1], s);
  const kosten = gebietsKosten(partie.gelaende, partie.besitzer, [0, 1], regeln);
  let summe = 0;
  partie.ornament.forEach((o, platz) => {
    if (o === null) return;
    const d = hausDifferenz(kosten, platz);
    hausMax = Math.max(hausMax, Math.abs(d));
    summe += d;
  });
  schieflageMax = Math.max(schieflageMax, Math.abs(summe));
}
console.log(`\nGespielte Karten, ${anzahl} Saaten:`);
console.log(
  `  Versuche   Median ${quantil(versuche, 0.5)}  90 % ${quantil(versuche, 0.9)}  max ${Math.max(...versuche)}`,
);
console.log(`  ohne bestandenen Versuch (bester Kandidat gespielt): ${unfair}`);
for (const [name, werte] of Object.entries(gespielt)) zeile(name, werte);
console.log(`  erste Haeuser: groesste Abweichung ${hausMax}, groesste Schieflage ${schieflageMax}`);

// 3. Bot gegen Bot: Wer gewinnt? Auf einer fairen Karte sollte keine Ecke vorne liegen.
const partien = Math.min(anzahl, 400);
const siege = { 0: 0, 1: 0, gleich: 0 };
let nachgerueckt = 0;
let nachgeruecktFair = 0;
for (let s = 0; s < partien; s++) {
  let stand = erstellePartie(regeln, [0, 1], s);
  for (let r = 0; r < 200 && !stand.fertig; r++) {
    const vorher = stand.ornament;
    for (const sitz of [0, 1]) {
      if (stand.fertig || istBereit(stand, sitz)) continue;
      stand = fuehreAus(stand, sitz, botZug(sichtFuer(stand, sitz)));
    }
    const kosten = gebietsKosten(stand.gelaende, stand.besitzer, [0, 1], regeln);
    stand.ornament.forEach((o, platz) => {
      if (o === null || vorher[platz] !== null) return;
      nachgerueckt++;
      if (Math.abs(hausDifferenz(kosten, platz)) <= 1) nachgeruecktFair++;
    });
  }
  const a = stand.punkte[0];
  const b = stand.punkte[1];
  if (a > b) siege[0]++;
  else if (b > a) siege[1]++;
  else siege.gleich++;
}
console.log(`\nBot gegen Bot, ${partien} Partien: Sitz 0 ${siege[0]}, Sitz 1 ${siege[1]}, gleich ${siege.gleich}`);
console.log(
  `  nachgerueckte Haeuser: ${nachgerueckt}, davon mit ±1: ${((nachgeruecktFair / Math.max(1, nachgerueckt)) * 100).toFixed(1)} %`,
);
