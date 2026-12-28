/**
 * Was ein Druck auf den großen Knopf bewirkt, für den Kern und für das Gerät.
 *
 * Die Regelteile (glas, kasten, durchgang) entscheiden in handeln() mit genau diesen Prüfungen, und wirkungVonTun() fragt sie in der
 * Reihenfolge von HANDELN aus runde.ts ab. Damit beschriftet das Gerät den Knopf. Ob beides zusammenpasst, prüft jagd-tun.test.ts.
 *
 * Alles hier rechnet nur; Welt und Sicht passen beide darauf. Wer gar nicht drücken darf (in der Hand, im Glas, schon
 * draußen), den weisen runde.ts und die Regelteile vorher ab.
 */
import { DURCHGAENGE, GLASMASS, KAESTEN, KASTENMASS } from './arena.js';
import { untenDrin } from './tunnel.js';
import type { DurchgangZustand, GlasNr, KastenZustand, Punkt, Punkt3, Schluessel } from './typen.js';
import { DURCHGANG, GLASWERTE, KASTEN, TUNNELWERTE } from './werte.js';

/** Gegen die Rundung aufgelaufener Schritte. */
const EPS = 1e-9;

export interface Stehend extends Punkt3 { amBoden: boolean }

const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** Auch von oben auf dem Deckel. */
export const reichtAnsGlas = (f: Stehend, g: Punkt): boolean =>
  f.amBoden && !untenDrin(f.y) && f.y <= GLASMASS.hoehe + EPS && weit(f, g) - GLASMASS.radius <= GLASWERTE.reichweite;

/** Vor welchem Kästchen steht die Figur? Egal, ob etwas darin ist. */
export function vorKasten(f: Stehend): number | null {
  if (!f.amBoden || untenDrin(f.y) || f.y > KASTENMASS.h + EPS) return null;
  let bester: number | null = null, wert: number = KASTEN.reichweite + EPS;
  for (const k of KAESTEN) {
    const w = Math.hypot(Math.max(0, Math.abs(f.x - k.x) - KASTENMASS.b / 2), Math.max(0, Math.abs(f.z - k.z) - KASTENMASS.t / 2));
    if (w <= wert) { wert = w; bester = k.nr; }
  }
  return bester;
}

/** Wie viel Tippen von innen noch bringt, 1 bis 0. Der Vorteil gilt für das ganze Glas, `getippt` sind alle seine Insassen. */
export function tippenOffen(getippt: readonly number[]): number {
  const offen = 1 - getippt.reduce((summe, n) => summe + n, 0);
  return offen > EPS ? offen : 0;
}

export interface VorDurchgang { nr: number; /** Steht am Ende `b` und ginge nach `a`: unten im Tunnel unter einem Loch. */ rueck: boolean }
/** Vor welchem Durchgang steht die Figur, oder unter welchem Loch? Egal, ob er offen ist. */
export function vorDurchgang(f: Stehend): VorDurchgang | null {
  if (!f.amBoden) return null;
  let bester: VorDurchgang | null = null, wert: number = (untenDrin(f.y) ? TUNNELWERTE.reichweite : DURCHGANG.reichweite) + EPS;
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
  kaesten: readonly { nr: number; zustand: KastenZustand }[];
  durchgaenge: readonly { nr: number; zustand: DurchgangZustand }[];
  schluessel: Schluessel;
}
export const alleSchluessel = ({ da, noetig }: Schluessel): boolean => da >= noetig;
export type TunWirkung =
  | { art: 'befreien'; nr: GlasNr }
  | { art: 'kasten'; nr: number }
  | { art: 'knacken'; nr: number }
  | { art: 'hindurch'; nr: number; rueck: boolean };

/** null = der Druck bewirkt nichts. */
export function wirkungVonTun({ figur, glaeser, kaesten, durchgaenge, schluessel }: TunLage): TunWirkung | null {
  const glas = glaeser.find((g) => g.befreibar && reichtAnsGlas(figur, g));
  if (glas) return { art: 'befreien', nr: glas.nr };
  const kasten = vorKasten(figur);
  if (kasten !== null && kaesten[kasten]?.zustand === 'zu') return { art: 'kasten', nr: kasten };
  const vor = vorDurchgang(figur), zustand = vor && durchgaenge[vor.nr]?.zustand;
  if (!vor || !zustand || zustand === 'zu') return null;
  if (zustand === 'verriegelt') return alleSchluessel(schluessel) ? { art: 'knacken', nr: vor.nr } : null;
  return { art: 'hindurch', ...vor };
}
