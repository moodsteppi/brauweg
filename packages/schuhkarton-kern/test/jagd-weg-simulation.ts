/**
 * Misst, wie oft und wie lange das Alien weg ist, und was `pflicht` je Takt kostet. Aufruf nach dem Bauen:
 * `node dist/test/jagd-weg-simulation.js [Runden] [gespielt|niemand|kosten]`. Ohne Teil laufen alle nacheinander; die
 * ersten beiden vertragen sich nebeneinander, `kosten` misst Zeit und gehört allein auf den Rechner.
 * Kein Test, die Zahlen gehören zum Ausbalancieren.
 */
import { performance } from 'node:perf_hooks';
import { istWeg } from '../src/jagd/sicht.js';
import type { SpielArt } from '../src/jagd/typen.js';
import { DT } from '../src/jagd/werte.js';
import { repariere, runde } from './jagd-hilfe.js';
import { SPIELE, spieler, stufe } from './jagd-spiele-hilfe.js';

const anzahl = Number(process.argv[2] ?? 200);
const nurTeil = process.argv[3];
const kurz = (l: number[]): string => {
  const s = [...l].sort((a, b) => a - b);
  return s.length ? `Mittel ${(s.reduce((a, b) => a + b, 0) / s.length).toFixed(2)} · kürzeste ${s[0]!.toFixed(2)} · längste ${s.at(-1)!.toFixed(2)}` : 'nie';
};

for (const [teil, name, tempoFuer] of [['gespielt', 'gespielt, Tempo 0,7 bis 1,3', (i: number) => 0.7 + ((i * 7) % 61) / 100], ['niemand', 'niemand spielt', () => null]] as const) {
  if (nurTeil && nurTeil !== teil) continue;
  const oft: number[] = [], imSpiel: number[] = [], blind: number[] = [], summe: number[] = [];
  const je = new Map<SpielArt, number[]>(SPIELE.map((s) => [s, []]));
  for (let i = 0; i < anzahl; i++) {
    // Beim Anpfiff ist es schon weg und bleibt es mindestens WEG.vorsprung lang. Danach geht es zu jeder Panne sofort.
    const r = runde(((i % 3) + 1) as 1 | 2 | 3, 1000 + i), tempo = tempoFuer(i), spiele = tempo === null ? null : spieler(r, { tempo, leitung: 2 });
    let n = 0, blindSeit = 0, wegSeit = 0, blindSumme = 0, vorher = stufe(r), spiel: SpielArt = r.welt.alien.pflicht!.spiel;
    while (!r.vorbei) {
      r.schritt();
      const p = r.welt.alien.pflicht, [panne] = r.welt.alien.pannen;
      // Es ist immer schon dort: Gemessen wird das Spiel, nicht der Weg.
      if (!p && panne) repariere(r, panne.spiel);
      if (p && spiele) spiele();
      const jetzt = stufe(r);
      if (jetzt !== vorher) {
        const { zeit } = r.welt;
        // Wartet schon die nächste Panne, folgt auf „kommt“ im selben Takt wieder „geht“.
        if (vorher === 'kommt') { blind.push(zeit - blindSeit); blindSumme += zeit - blindSeit; }
        if (jetzt === 'geht') { n++; spiel = r.welt.alien.pflicht!.spiel; blindSeit = zeit; }
        if (jetzt === 'weg') wegSeit = zeit;
        if (jetzt === 'kommt') { imSpiel.push(zeit - wegSeit); je.get(spiel)!.push(zeit - wegSeit); }
        vorher = jetzt;
      }
    }
    oft.push(n); summe.push(blindSumme);
  }
  console.log(`\n${anzahl} Runden, ${name}`);
  console.log(`  So oft weg je Runde:        ${kurz(oft)}`);
  console.log(`  Stufe weg (s):              ${kurz(imSpiel)}`);
  console.log(`  ohne Sicht je Mal (s):      ${kurz(blind)}`);
  console.log(`  ohne Sicht je Runde (s):    ${kurz(summe)}`);
  for (const [s, l] of je) console.log(`  weg bei ${s.padEnd(8)} (s):       ${kurz(l)} · ${l.length}-mal`);
}

// Kosten: nur dieser Regelteil, über ganze Runden, und die Sicht des Alien da und weg.
const pflichtTeil = (r: ReturnType<typeof runde>): { teil: { schritt(k: unknown, dt: number): void }; k: unknown } =>
  (r as unknown as { vor: { teil: { name: string; schritt(k: unknown, dt: number): void }; k: unknown }[] }).vor.find((a) => a.teil.name === 'pflicht')!;
let schritt = 0, ganz = 0, n = 0;
const sicht = { da: 0, weg: 0 }, sichten = { da: 0, weg: 0 };
const messen = !nurTeil || nurTeil === 'kosten';
for (let i = 0; messen && i < 20; i++) {
  const r = runde(3, 5000 + i), a = pflichtTeil(r), alt = a.teil.schritt.bind(a.teil);
  a.teil.schritt = (k, dt) => { const t = performance.now(); alt(k, dt); schritt += performance.now() - t; };
  while (!r.vorbei) {
    const t = performance.now(); r.schritt(); ganz += performance.now() - t; n++;
    const wo = istWeg(r.welt) ? 'weg' : 'da', t2 = performance.now();
    r.sichtFuer(0, r.letztesEreignis);
    sicht[wo] += performance.now() - t2; sichten[wo]++;
  }
}
if (messen) console.log(`\nKosten je Takt (${n} Takte): pflicht ${((schritt / n) * 1000).toFixed(2)} µs mit Messaufschlag, ganzer Takt ${((ganz / n) * 1000).toFixed(1)} µs, ` +
  `Sicht des Alien da ${((sicht.da / sichten.da) * 1000).toFixed(1)} µs, weg ${((sicht.weg / sichten.weg) * 1000).toFixed(1)} µs; ein Takt hat ${DT * 1e6} µs`);
