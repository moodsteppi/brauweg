/**
 * Eiland: Bot gegen Bot ueber viele Saaten.
 *
 * Misst, was das Gebote-Modell (06.12.2026) an Gleichgewicht verspricht:
 * Gewinnquote je Sitz (soll bei gleich starken Bots nahe 50/50 liegen —
 * eine deutliche Schieflage hiesse, dass Karte oder Regeln einen Sitz
 * bevorzugen), Partielaenge und wie die Partien enden.
 *
 * Aufruf nach `npm run build` im Wurzelverzeichnis:
 *   node werkzeug/eiland-simulation.mjs [partien=500]
 */
import {
  DEFAULT_REGELN,
  LEERRUNDEN_MAX,
  RUNDEN_MAX,
  botZug,
  erstellePartie,
  fuehreAus,
  istBereit,
  sichtFuer,
  sieger,
} from '../packages/game-eiland/dist/src/index.js';

const partien = Number(process.argv[2] ?? 500);
const siege = { 0: 0, 1: 0, remis: 0 };
const laengen = [];
const enden = { auto: 0, vorzeitig: 0, leerrunden: 0, deckel: 0 };
const ergebnisse = {};
let differenz = 0;

for (let s = 0; s < partien; s++) {
  const saat = (BigInt(s + 1) * 0x9e3779b97f4a7c15n).toString(16).padStart(32, '0').slice(-32);
  let stand = erstellePartie(DEFAULT_REGELN, [0, 1], saat);
  let runden = 0;
  while (!stand.fertig && runden < 500) {
    for (const sitz of [0, 1]) {
      if (stand.fertig || istBereit(stand, sitz)) continue;
      stand = fuehreAus(stand, sitz, botZug(sichtFuer(stand, sitz)));
    }
    for (const f of stand.letzte?.felder ?? []) ergebnisse[f.ergebnis] = (ergebnisse[f.ergebnis] ?? 0) + 1;
    runden++;
  }
  if (!stand.fertig) enden.deckel++;
  else if (stand.leerrunden >= LEERRUNDEN_MAX || stand.runde > RUNDEN_MAX) enden.leerrunden++;
  else if (stand.autoEnde) {
    if ((stand.autoEndeNeutral ?? []).length > 0) enden.vorzeitig++;
    else enden.auto++;
  } else enden.leerrunden++;
  const w = sieger(stand);
  if (w === null) siege.remis++;
  else siege[w]++;
  laengen.push(runden);
  differenz += Math.abs((stand.punkte[0] ?? 0) - (stand.punkte[1] ?? 0));
}

laengen.sort((a, b) => a - b);
const mittel = laengen.reduce((a, b) => a + b, 0) / laengen.length;
const pz = (n) => ((100 * n) / partien).toFixed(1) + ' %';
console.log(`Partien: ${partien}`);
console.log(`Siege Sitz 0: ${siege[0]} (${pz(siege[0])}), Sitz 1: ${siege[1]} (${pz(siege[1])}), Remis: ${siege.remis} (${pz(siege.remis)})`);
console.log(`Runden: Mittel ${mittel.toFixed(1)}, Median ${laengen[Math.floor(laengen.length / 2)]}, Min ${laengen[0]}, Max ${laengen[laengen.length - 1]}`);
console.log(`Ende: automatisch ${enden.auto}, mit neutralen Restfeldern (meist: Sieg stand fest) ${enden.vorzeitig}, Notbremse ${enden.leerrunden}, ohne Ende ${enden.deckel}`);
console.log(`Mittlerer Abstand: ${(differenz / partien).toFixed(1)} Felder`);
console.log(`Feldergebnisse: ${JSON.stringify(ergebnisse)}`);
