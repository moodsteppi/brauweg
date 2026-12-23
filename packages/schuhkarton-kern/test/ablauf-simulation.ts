/**
 * Kurze Simulation des Ablaufs: `node dist/test/ablauf-simulation.js [Runden]`, je Vorliebe des Alien so viele
 * Runden mit 1, 2 und 3 Menschen im Wechsel. Kein Test: Sie prüft nichts, sie zählt.
 *
 * Gezählt wird nur, was dieser Teil der Regeln bestimmt. Fluchten gibt es hier nicht, die Menschen stimmen ab und
 * laufen umher; ein Sieg der Menschen heißt also immer: zu wenig Herzen.
 */
import type { GeschenkArt } from '../src/typen.js';
import { GESCHENKE, MOEBEL, TAKT } from '../src/werte.js';
import { drehbuch, type Vorliebe } from './ablauf-hilfe.js';
import { runde } from './hilfe.js';

const RUNDEN = Number(process.argv[2] ?? 60);
const FAELLE: { name: string; vorliebe: Vorliebe; pause: number }[] = [
  { name: 'immer brav, flink', vorliebe: 0, pause: 3 },
  { name: 'gemischt, flink', vorliebe: 'zufall', pause: 3 },
  { name: 'immer gefährlich, flink', vorliebe: 2, pause: 3 },
  { name: 'gemischt, träge (25 s Pause)', vorliebe: 'zufall', pause: 25 },
  { name: 'gemischt, sehr träge (60 s Pause)', vorliebe: 'zufall', pause: 60 },
];
const beginn = process.hrtime.bigint();
let takteGesamt = 0;
for (const { name, vorliebe, pause } of FAELLE) {
  let herzen = 0, siegeAlien = 0, blind = 0, kisten = 0, material = 0, fluchtdinge = 0, dauer = 0, laengste = 0, ohneWerkzeug = 0, moebel = 0;
  const dinge: Partial<Record<GeschenkArt, number>> = {};
  for (let i = 0; i < RUNDEN; i++) {
    const r = runde(((i % 3) + 1) as 1 | 2 | 3, 1000 + i), tu = drehbuch(r, { startwert: 5000 + i, vorliebe, pause });
    while (!r.vorbei) { tu(); r.schritt(); if (r.welt.zeit < r.welt.alien.regal.wegBis) blind++; }
    takteGesamt += r.welt.takt;
    herzen += r.welt.herzen;
    dauer += r.welt.zeit; laengste = Math.max(laengste, r.welt.zeit);
    if (r.welt.ergebnis?.sieger === 'alien') siegeAlien++;
    const neu = r.welt.moebel.filter((m) => m.geschenktAm !== null);
    moebel += r.welt.moebel.length;
    kisten += neu.filter((m) => m.art === 'kiste').length;
    let hier = 0;
    for (const m of neu) {
      if (m.art === 'kiste') continue;
      const art = m.art as GeschenkArt;
      dinge[art] = (dinge[art] ?? 0) + 1;
      hier += MOEBEL[art].material.length;
      if (GESCHENKE[art].flucht.length) fluchtdinge++;
    }
    material += hier;
    if (hier === 0) ohneWerkzeug++;
  }
  const je = (n: number): string => (n / RUNDEN).toFixed(1);
  console.log(`${name}: Herzen ${je(herzen)}, Alien siegt ${Math.round((100 * siegeAlien) / RUNDEN)} %, Dauer ${je(dauer)} s (längste ${laengste.toFixed(1)}), `
    + `wegschauen ${je(blind / TAKT)} s, Kisten ${je(kisten)}, Material ${je(material)}, Runden ganz ohne Material ${Math.round((100 * ohneWerkzeug) / RUNDEN)} %, `
    + `Dinge mit Fluchtnutzen ${je(fluchtdinge)}, Möbel am Ende ${je(moebel)}`);
  console.log(`   ${Object.entries(dinge).sort((a, b) => b[1] - a[1]).map(([a, n]) => `${a} ${je(n)}`).join(', ')}`);
}
const s = Number(process.hrtime.bigint() - beginn) / 1e9;
console.log(`${takteGesamt} Takte in ${s.toFixed(1)} s, ${((s * 1e6) / takteGesamt).toFixed(0)} µs je Takt samt Drehbuch`);
