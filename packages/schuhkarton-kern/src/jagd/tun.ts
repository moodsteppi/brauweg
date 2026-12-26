/**
 * Was ein Druck auf den großen Knopf bewirkt, für den Kern und für das Gerät.
 *
 * Die Regelteile (glas, durchgang) entscheiden in handeln() mit genau diesen Prüfungen, und wirkungVonTun() fragt sie in der
 * Reihenfolge von HANDELN aus runde.ts ab. Damit beschriftet das Gerät den Knopf. Ob beides zusammenpasst, prüft jagd-tun.test.ts.
 *
 * Alles hier rechnet nur; Welt und Sicht passen beide darauf. Wer gar nicht drücken darf (in der Hand, im Glas, benommen,
 * schon draußen), den weisen runde.ts und die Regelteile vorher ab.
 */
import { DURCHGAENGE, GLASMASS } from './arena.js';
import type { DurchgangZustand, GlasNr, Punkt, Punkt3 } from './typen.js';
import { DURCHGANG, GLASWERTE } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-9;

export interface Stehend extends Punkt3 { amBoden: boolean }

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Auch von oben auf dem Deckel. */
export const reichtAnsGlas = (f: Stehend, g: Punkt): boolean =>
  f.amBoden && f.y <= GLASMASS.hoehe + EPS && weit(f, g) - GLASMASS.radius <= GLASWERTE.reichweite;

/** Wie viel Tippen von innen noch bringt, 1 bis 0. Der Vorteil gilt für das ganze Glas, `getippt` sind alle seine Insassen. */
export function tippenOffen(getippt: readonly number[]): number {
  const offen = 1 - getippt.reduce((summe, n) => summe + n, 0);
  return offen > EPS ? offen : 0;
}

export interface VorDurchgang { nr: number; /** Steht am Ende `b` und ginge nach `a`. */ rueck: boolean }
/** Vor welchem Durchgang steht die Figur? Egal, ob er offen ist. */
export function vorDurchgang(f: Stehend): VorDurchgang | null {
  if (!f.amBoden) return null;
  let bester: VorDurchgang | null = null, wert: number = DURCHGANG.reichweite + EPS;
  for (const d of DURCHGAENGE) for (const rueck of d.hinaus ? [false] : [false, true]) {
    const ende = rueck ? d.b : d.a, w = weit(f, ende);
    if (w > wert || Math.abs(f.y - ende.y) > DURCHGANG.hoehe) continue;
    wert = w;
    bester = { nr: d.nr, rueck };
  }
  return bester;
}

/** Was ringsum ist, aus Welt oder Sicht. */
export interface TunLage {
  figur: Stehend;
  /** `befreibar`: Es sitzt jemand darin, der noch herausdarf. */
  glaeser: readonly (Punkt & { nr: GlasNr; befreibar: boolean })[];
  durchgaenge: readonly { nr: number; zustand: DurchgangZustand }[];
}
export type TunWirkung =
  | { art: 'befreien'; nr: GlasNr }
  | { art: 'aufdruecken'; nr: number }
  | { art: 'hindurch'; nr: number; rueck: boolean };

/** null = der Druck bewirkt nichts. */
export function wirkungVonTun({ figur, glaeser, durchgaenge }: TunLage): TunWirkung | null {
  const glas = glaeser.find((g) => g.befreibar && reichtAnsGlas(figur, g));
  if (glas) return { art: 'befreien', nr: glas.nr };
  const vor = vorDurchgang(figur), zustand = vor && durchgaenge[vor.nr]?.zustand;
  if (!vor || !zustand || zustand === 'zu') return null;
  return zustand === 'klemmt' ? { art: 'aufdruecken', nr: vor.nr } : { art: 'hindurch', ...vor };
}
