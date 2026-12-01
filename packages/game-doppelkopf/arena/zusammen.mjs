// Zaehlt Arena-Ausgaben (eine JSON-Zeile je Lauf) zusammen.
//   node arena/zusammen.mjs datei1.json datei2.json …
import { readFileSync } from 'node:fs';

const zeilen = process.argv
  .slice(2)
  .flatMap((d) => readFileSync(d, 'utf8').split('\n'))
  .filter((z) => z.trim().startsWith('{'))
  .map((z) => JSON.parse(z));

const dup = zeilen.filter((z) => z.modus === 'dup');
if (dup.length > 0) {
  const n = dup.reduce((s, z) => s + z.paare, 0);
  const summe = dup.reduce((s, z) => s + z.summe, 0);
  const quadrat = dup.reduce((s, z) => s + z.quadrat, 0);
  const mittel = summe / n;
  const fehler = Math.sqrt((quadrat / n - mittel * mittel) / n);
  const zuege = dup.reduce((s, z) => s + z.zuege, 0);
  const ms = dup.reduce((s, z) => s + z.msMittel * z.zuege, 0) / zuege;
  const max = Math.max(...dup.map((z) => z.msMax));
  const ms95 = Math.max(...dup.map((z) => z.ms95));
  console.log(
    `dup: ${dup.reduce((s, z) => s + z.runden, 0)} Austeilungen, ${n} Vergleiche — ` +
      `neu minus alt: ${mittel.toFixed(3)} ± ${fehler.toFixed(3)} Punkte je Runde ` +
      `(neu ${(dup.reduce((s, z) => s + z.neuGesamt, 0) / n).toFixed(3)}, ` +
      `alt ${(dup.reduce((s, z) => s + z.altGesamt, 0) / n).toFixed(3)}) · ` +
      `${zuege} Zuege, Mittel ${ms.toFixed(0)} ms, 95 % ${ms95.toFixed(0)} ms, max ${max.toFixed(0)} ms`,
  );
}
const duo = zeilen.filter((z) => z.modus === 'duo');
if (duo.length > 0) {
  const n = duo.reduce((s, z) => s + z.n, 0);
  console.log(
    `duo: ${n} Runden — starkes Paar je Runde: neu ${(duo.reduce((s, z) => s + z.neu, 0) / n).toFixed(3)}, ` +
      `alt ${(duo.reduce((s, z) => s + z.alt, 0) / n).toFixed(3)} (Standard-Paar jeweils das Negative)`,
  );
}
