/**
 * In den Wänden: ein Netz aus Lüftungsrohren, in dem man wirklich läuft. Hinein geht es durch runde Öffnungen dicht über dem Boden, in jedem Zimmer zwei und in der Garage eine, drei
 * davon in Möbeln: einfach hineinlaufen, einen Knopf braucht es nicht. Wer drin ist, sucht sich an den Abzweigungen aus, wo er wieder herauskommt.
 * Gleich hinter der Öffnung der Garage geht es zusätzlich senkrecht hinauf, auf das Brett mit dem Farbeimer (eimerplatz.ts); das ist ein eigener Durchgang (`FARBWEG` in arena.ts).
 *
 * Anders als die Tunnel, die in der Mitte des Hauses von einem Zimmer ins nächste führen, läuft die Leitung hier durch die Außenwände um das Haus herum und quer durch die
 * lange Mauer. An zwei Stellen ist sie verstopft (`STOPFEN`), so sind es zwei Hälften: Schlafzimmer und Wohnzimmer hier, Flur, Küche, Garage und die Wand neben der Küchentür dort.
 * Von einer Hälfte in die andere muss man durchs Haus, also am Alien vorbei. Dafür ist man darin langsamer, und Blech dröhnt: Horcht das Alien, findet es jeden, der sich darin bewegt; wer
 * stillsteht, den nicht (im Tunnel hilft auch das nichts, horchen.ts). Sehen und greifen kann es drinnen niemanden; vor der Öffnung ist man wieder dran.
 *
 *    +------Schrank-----####---Regal-+     Für die Regeln liegen die Rohre auf einer Ebene für sich tief unter dem Haus, wie die Tunnel: So steht nie jemand
 *    |                               |     zugleich in der Wand und im Zimmer, und was unten gilt (untenDrin), gilt auch hier. Dass man in der Wand ist, zeigt
 *    +-----Wand--####-+---Wand-------+     das Bild; der Grundriss ist genau der von Mauern und Möbeln. Über den Türen führt die Leitung oben hinüber.
 *    |                |          Spüle
 *    |              Wand             |
 *   Wand                             |
 *                     Wand---+-------+
 *                          Garage
 */
import { aufLinie } from './tunnel.js';
import type { Punkt } from './typen.js';
import { ROHRWERTE } from './werte.js';

/** Hier stehen die Füße im Rohr, für die Regeln. */
export const ROHREBENE = -6;
/** In den Rohren? Dort ist man auch `untenDrin`; wer Tunnel und Rohr unterscheiden muss, fragt hier zuerst. */
export const imRohr = (y: number): boolean => y < ROHREBENE + 1 && y > ROHREBENE - 5;

export interface Rohrloch extends Punkt {
  /** Mitte der Öffnung auf Wand oder Möbel; dorthin schaut sie. */
  nx: number;
  nz: number;
  in: 'wand' | 'schrank' | 'schuhregal' | 'spuele';
  /** So weit dahinter läuft die Leitung vorbei. */
  tief: number;
}
const loch = (inWas: Rohrloch['in'], x: number, z: number, nx: number, nz: number, tief = 0.6): Rohrloch => ({ in: inWas, x, z, nx, nz, tief });
/** Ob jedes in seiner Wand oder seinem Möbel sitzt und davor frei ist, prüft jagd-rohre.test.ts. */
export const ROHRLOECHER: readonly Rohrloch[] = [
  // Schlafzimmer: hinten im Labyrinth im Kleiderschrank, sonst wäre dort eine Sackgasse; und in der Mauer beim Nachttisch.
  loch('schrank', 23.6, 1.5, 0, 1, 2.1), loch('wand', 8.4, 22.4, 0, -1),
  // Wohnzimmer: an der Außenwand vor dem Fernseher und schräg gegenüber neben der Tür zur Küche.
  loch('wand', 0, 40.5, 1, 0), loch('wand', 33.4, 28.2, -1, 0),
  // Flur: im untersten Fach vom Schuhregal und neben der Tür zur Küche.
  loch('schuhregal', 58, 3.4, 0, 1, 4), loch('wand', 43.4, 22.4, 0, -1),
  // Küche: im Schrank unter der Spüle und gegenüber in der Südwand.
  loch('spuele', 63.6, 25, -1, 0, 5), loch('wand', 46, 46, 0, -1),
  // Garage: gleich neben dem Raumschiff in derselben Wand, nur auf der anderen Seite.
  loch('wand', 51.6, 47.2, 0, 1),
];
/** So weit vor (oder hinter) der Mitte einer Öffnung. */
const vor = (l: Rohrloch, weit: number): Punkt => ({ x: l.x + l.nx * weit, z: l.z + l.nz * weit });
/** Hier kommt an, wer hineinläuft, und da steht, wer herauskommt. */
export const rohrDrin = (l: Rohrloch): Punkt => vor(l, -ROHRWERTE.hinter);
export const rohrDavor = (l: Rohrloch): Punkt => vor(l, ROHRWERTE.davor);

export interface Rohr { a: Punkt; b: Punkt }
/** Mitten in der Mauer zwischen Nord und Süd, zwischen West und Ost, und in den Außenwänden. */
const QUER = 23, LAENGS = 34, W = -0.6, O = 68.6, N = -0.6, S = 46.6;
const linie = (...p: readonly Punkt[]): Rohr[] => p.slice(1).map((b, i) => ({ a: p[i]!, b }));
/** Wo der Stich zu dieser Öffnung abzweigt. */
const ab = (nr: number): Punkt => vor(ROHRLOECHER[nr]!, -ROHRLOECHER[nr]!.tief);
/** Hier kommt niemand durch. Womit es verstopft ist, zeigt das Bild (rohrstopfen.ts). Beide Stellen liegen in der Mauer und nicht über einer Tür, wo die Leitung frei hängt. */
export interface Stopfen extends Punkt { womit: 'technik' | 'haushalt' }
export const STOPFEN: readonly Stopfen[] = [{ womit: 'technik', x: 52.8, z: N }, { womit: 'haushalt', x: 30.8, z: QUER }];
/** Die Leitung bis zum Stopfen (−1: von Westen) und dahinter weiter (1). */
const am = (nr: number, seite: -1 | 1): Punkt => ({ x: STOPFEN[nr]!.x + seite * ROHRWERTE.stopfen, z: STOPFEN[nr]!.z });
export const ROHRE: readonly Rohr[] = [
  ...linie(ab(2), { x: W, z: QUER }, { x: W, z: N }, ab(0), am(0, -1)), ...linie(am(0, 1), ab(4), { x: O, z: N }, { x: O, z: QUER }, ab(6), { x: O, z: S }, ab(8), ab(7)),
  ...linie({ x: W, z: QUER }, ab(1), am(1, -1)), ...linie(am(1, 1), { x: LAENGS, z: QUER }, ab(5), { x: O, z: QUER }), ...linie({ x: LAENGS, z: QUER }, ab(3)),
  ...ROHRLOECHER.map((l, nr) => ({ a: ab(nr), b: vor(l, 0) })),
];

/** Der nächste Punkt auf der Mittellinie, und wie weit die Stelle daneben liegt. */
export function rohrBei(x: number, z: number): { mitte: Punkt; daneben: number } {
  let mitte: Punkt = { x, z }, daneben = Infinity;
  for (const r of ROHRE) { const p = aufLinie(r, x, z), d = Math.hypot(x - p.x, z - p.z); if (d < daneben) { daneben = d; mitte = p; } }
  return { mitte, daneben };
}
/** Passt hier jemand hin? */
export const passtInsRohr = (x: number, z: number): boolean => rohrBei(x, z).daneben <= ROHRWERTE.halb + 1e-6;
/** Hält jemanden zwischen den Blechwänden: die Stelle selbst oder die nächste, an der noch Platz ist. */
export function zwischenBlech(x: number, z: number): Punkt {
  const { mitte, daneben } = rohrBei(x, z);
  if (daneben <= ROHRWERTE.halb) return { x, z };
  const t = ROHRWERTE.halb / daneben;
  return { x: mitte.x + (x - mitte.x) * t, z: mitte.z + (z - mitte.z) * t };
}

const selbe = (a: Punkt, b: Punkt): boolean => Math.hypot(a.x - b.x, a.z - b.z) < 1e-6;
/** Alle Ecken und Abzweigungen, und je Öffnung von jeder aus: wie weit noch, und welche ist die nächste. */
const ECKEN: readonly Punkt[] = ROHRE.flatMap((r) => [r.a, r.b]).filter((p, i, alle) => alle.findIndex((q) => selbe(p, q)) === i);
const ENDEN = ROHRE.map((r) => ({ a: ECKEN.findIndex((p) => selbe(p, r.a)), b: ECKEN.findIndex((p) => selbe(p, r.b)), lang: Math.hypot(r.b.x - r.a.x, r.b.z - r.a.z) }));
const NACH = ROHRLOECHER.map((l) => {
  const rest = ECKEN.map((p) => (selbe(p, l) ? 0 : Infinity)), danach: (number | null)[] = ECKEN.map(() => null);
  for (let mal = 0; mal < ECKEN.length; mal++) for (const { a, b, lang } of ENDEN) for (const [von, ueber] of [[a, b], [b, a]] as const) if (rest[ueber]! + lang < rest[von]!) { rest[von] = rest[ueber]! + lang; danach[von] = ueber; }
  return { rest, danach };
});
/** Der kürzeste Weg im Rohr von hier zu dieser Öffnung: um welche Ecken, zuletzt sie selbst, und wie weit. Liegt sie hinter einem Stopfen, ist die Länge unendlich und der Weg sagt nichts. */
export function rohrweg(p: Punkt, nr: number): { weg: Punkt[]; laenge: number } {
  const { rest, danach } = NACH[nr]!, weit = (e: number): number => Math.hypot(ECKEN[e]!.x - p.x, ECKEN[e]!.z - p.z) + rest[e]!;
  const hier = ENDEN[ROHRE.reduce((n, r, i) => { const d = (o: Rohr): number => { const m = aufLinie(o, p.x, p.z); return Math.hypot(m.x - p.x, m.z - p.z); }; return d(r) < d(ROHRE[n]!) - 1e-9 ? i : n; }, 0)]!;
  const erste = weit(hier.a) < weit(hier.b) ? hier.a : hier.b, weg: Punkt[] = [];
  for (let e: number | null = erste; e !== null; e = danach[e]!) weg.push(ECKEN[e]!);
  return { weg, laenge: weit(erste) };
}

/**
 * In welche Öffnung läuft jemand gerade, von draußen hinein oder von drinnen heraus? Es zählt, dass er wirklich darauf zuläuft: Wer nur an ihr vorbei will, soll nicht
 * plötzlich in der Wand stecken, und wer eben herauskam und weiterläuft, nicht gleich wieder verschwinden. Welche Höhe er hat, prüft, wer fragt.
 */
export function rohrVoraus(p: Punkt, lenkung: Punkt, drinnen: boolean): number | null {
  const l = Math.hypot(lenkung.x, lenkung.z);
  if (l < ROHRWERTE.will) return null;
  const seite = drinnen ? 1 : -1, nr = ROHRLOECHER.findIndex((o) => {
    const vorn = (p.x - o.x) * o.nx + (p.z - o.z) * o.nz, quer = Math.abs((p.x - o.x) * o.nz - (p.z - o.z) * o.nx), hin = ((lenkung.x * o.nx + lenkung.z * o.nz) * seite) / l;
    return quer <= ROHRWERTE.daneben && hin >= ROHRWERTE.geradezu && (drinnen ? vorn >= -ROHRWERTE.heran && vorn < 1 : vorn >= 0 && vorn <= ROHRWERTE.heran);
  });
  return nr < 0 ? null : nr;
}
