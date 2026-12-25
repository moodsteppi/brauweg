/**
 * BroLegends: Balance messen, Bot gegen Bot (docs/BROLEGENDS-ELEMENTE.md, „Balance").
 *
 * Jede Runde bekommen die beiden Bots ein Lieblingselement (alle Paarungen reihum, jede auf beiden Seiten),
 * wählen im Draft und kaufen nach ihrer Bauliste. Gezählt wird, wer gewinnt — nach Hauptelement am Ende, nach
 * Fähigkeit und nach Meisterstück in der Tasche. Paarungen, in denen beide dasselbe haben, zählen nicht mit.
 *
 *   npx vite-node werkzeug/brolegends-balance.ts [Runden] [erste Saat]
 *
 * `vite-node` statt `tsx`: Der Kern holt seine Texte aus dem Wörterbuch, und das sammelt seine Dateien mit
 * `import.meta.glob` — das kennt nur Vite.
 *
 * Die Zahl misst auch, wie gut der **Bot** ein Element spielt — gegen Menschen ist nichts gemessen.
 */

import { botSchritt, neuerBot } from '../packages/client/src/minispiele/brolegends/kern/bot';
import { ELEMENT_REIHE, type Element, zaehle, zaehleHeld } from '../packages/client/src/minispiele/brolegends/kern/elemente';
import { GEGENSTAENDE } from '../packages/client/src/minispiele/brolegends/kern/laden';
import { erzeugeWelt, schritt } from '../packages/client/src/minispiele/brolegends/kern/welt';

const RUNDEN = Number(process.argv[2] ?? 400);
const SAAT = Number(process.argv[3] ?? 1000);
const DT = 1 / 30;

const PAARE: [Element, Element][] = ELEMENT_REIHE.flatMap((a) => ELEMENT_REIHE.filter((b) => b !== a).map((b) => [a, b] as [Element, Element]));

type Zaehler = Map<string, { siege: number; runden: number }>;
const zaehl = (m: Zaehler, k: string, sieg: boolean): void => {
  const z = m.get(k) ?? { siege: 0, runden: 0 };
  z.runden += 1;
  if (sieg) z.siege += 1;
  m.set(k, z);
};

const nachElement: Zaehler = new Map();
const nachFaehigkeit: Zaehler = new Map();
const nachStueck: Zaehler = new Map();
/** Seit dem 19.12.2026: der Auto-Angriff (sein Element), nur wenn beide verschiedene hatten. */
const nachAuto: Zaehler = new Map();
const tiefe = new Map<string, number>();
const laengen: number[] = [];
let offen = 0;
/** Siege je Seite: Die Karte ist punktgespiegelt, beide Seiten sollten gleich oft gewinnen. */
const seite = [0, 0];

function haupt(kit: readonly string[]): { e: Element; n: number } {
  const z = zaehle(kit);
  const e = ELEMENT_REIHE.reduce((best, x) => (z[x] > z[best] ? x : best), ELEMENT_REIHE[0]!);
  return { e, n: z[e] };
}
/** Wie viele des Hauptelements der Pinguin am Ende wirklich hatte: mit Auto-Angriff und Meisterstück (bis 6). */
const tiefeMit = new Map<string, number>();

for (let r = 0; r < RUNDEN; r += 1) {
  const saat = SAAT + r;
  const [links, rechts] = PAARE[r % PAARE.length]!;
  const w = erzeugeWelt(saat, [
    { name: 'A', figur: 'basis', bot: true },
    { name: 'B', figur: 'basis', bot: true },
  ]);
  const bots = [neuerBot(w, links), neuerBot(w, rechts)];
  for (let t = 0; t < 25 * 60 && !w.ausgang; t += DT) {
    bots.forEach((b, i) => botSchritt(w, w.helden[i]!, b, DT));
    schritt(w, DT);
  }
  if (!w.ausgang || w.ausgang.sieger === null) {
    offen += 1;
    continue;
  }
  laengen.push(w.zeit / 60);
  const sieger = w.ausgang.sieger;
  seite[sieger] = (seite[sieger] ?? 0) + 1;
  const [a, b] = w.helden as [(typeof w.helden)[0], (typeof w.helden)[0]];
  const ha = haupt(a.kit);
  const hb = haupt(b.kit);
  for (const [h, hh] of [
    [a, ha],
    [b, hb],
  ] as const) {
    tiefe.set(`${hh.e} ${hh.n}`, (tiefe.get(`${hh.e} ${hh.n}`) ?? 0) + 1);
    const mit = `${hh.e} ${zaehleHeld(h)[hh.e]}`;
    tiefeMit.set(mit, (tiefeMit.get(mit) ?? 0) + 1);
  }
  if (ha.e !== hb.e) {
    zaehl(nachElement, ha.e, sieger === a.team);
    zaehl(nachElement, hb.e, sieger === b.team);
  }
  if (a.auto && b.auto && a.auto !== b.auto) {
    zaehl(nachAuto, a.auto, sieger === a.team);
    zaehl(nachAuto, b.auto, sieger === b.team);
  }
  for (const id of a.kit) if (id && !b.kit.includes(id)) zaehl(nachFaehigkeit, id, sieger === a.team);
  for (const id of b.kit) if (id && !a.kit.includes(id)) zaehl(nachFaehigkeit, id, sieger === b.team);
  const stuecke = (t: readonly number[]): Set<string> => new Set(t.flatMap((nr) => (GEGENSTAENDE[nr]?.aus.length ? [GEGENSTAENDE[nr]!.id] : [])));
  const sa = stuecke(a.tasche);
  const sb = stuecke(b.tasche);
  for (const id of sa) if (!sb.has(id)) zaehl(nachStueck, id, sieger === a.team);
  for (const id of sb) if (!sa.has(id)) zaehl(nachStueck, id, sieger === b.team);
}

const tabelle = (titel: string, m: Zaehler): void => {
  console.log(`\n${titel}`);
  for (const [k, z] of [...m].sort((x, y) => y[1].siege / y[1].runden - x[1].siege / x[1].runden)) {
    console.log(`  ${k.padEnd(18)} ${((100 * z.siege) / z.runden).toFixed(1).padStart(5)} %  (${z.runden} Runden)`);
  }
};

laengen.sort((x, y) => x - y);
const q = (p: number): string => (laengen[Math.floor(p * (laengen.length - 1))] ?? 0).toFixed(1);
console.log(`${RUNDEN} Runden ab Saat ${SAAT}, ${offen} ohne Sieger. Länge: Median ${q(0.5)} min, 80 % zwischen ${q(0.1)} und ${q(0.9)} min.`);
console.log(`Siege je Seite: Team 0 (unten) ${seite[0]}, Team 1 (oben) ${seite[1]}.`);
tabelle('Siegquote nach Hauptelement (ohne Spiegelpaarungen)', nachElement);
tabelle('Siegquote nach Auto-Angriff (nur bei verschiedenen)', nachAuto);
tabelle('Siegquote nach Fähigkeit (nur wer sie allein hatte)', nachFaehigkeit);
tabelle('Siegquote nach Meisterstück am Ende (nur wer es allein hatte)', nachStueck);
console.log('\nWie weit das Hauptelement kam (Element Anzahl: Pinguine)');
for (const [k, n] of [...tiefe].sort()) console.log(`  ${k}: ${n}`);
console.log('\nDasselbe mit Auto-Angriff und Meisterstück (bis 6)');
for (const [k, n] of [...tiefeMit].sort()) console.log(`  ${k}: ${n}`);
