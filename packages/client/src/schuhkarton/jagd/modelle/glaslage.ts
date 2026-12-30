/**
 * Wer im Einmachglas landet: wo die Gläser stehen und was darin wann geschieht. Nur Rechnen, kein three.js; gebaut werden sie in haustierglas.ts, die Figur bewegt
 * mensch/jagdzustaende.ts (`im_glas`), und die Kamera sieht in sabotagefilm.ts zu. Alle vier halten sich an dieselben Zeiten, gezählt ab dem Augenblick, in dem er raus ist.
 */
import { HOCHPLATTEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { MenschId, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { klemme } from '../../modelle/stil-haus';

export const TISCH = HOCHPLATTEN.find((p) => p.art === 'couchtisch')!;
/** Innen so weit und bis zum Hals so hoch (m): Man kann darin stehen und die Hände an die Scheibe legen. */
export const GLAS = { radius: 0.7, hoch: 2.02, boden: 0.12, /** So weit vor der Mitte steht er: dicht an der Scheibe. */ vorn: 0.3 } as const;
/** Mehr Menschen spielen nie mit. */
export const GLAESER = [0, 1, 2, 3, 4, 5] as const satisfies readonly MenschId[];
/** Hinten auf dem Tisch und auf Lücke, damit sechs in die Breite passen und jeder zwischen zweien hindurch zu sehen ist; davor liegen die Bücher. */
const platz = (i: number): Punkt3 => ({ x: TISCH.x + (i - 2.5) * 1.29, y: TISCH.y + GLAS.boden, z: TISCH.z - TISCH.t / 2 + (i % 2 ? 1.72 : 0.79) });
/** Je Mensch eines, in der Reihenfolge der Nummern: die Mitte des Glases auf der Höhe, auf der er steht. */
export const GLASPLATZ: Readonly<Record<MenschId, Punkt3>> = { 0: platz(0), 1: platz(1), 2: platz(2), 3: platz(3), 4: platz(4), 5: platz(5) };

/** Sekunden: So lange fällt er, dann kommt der Deckel herunter, und bis dann ist er zugedreht. */
export const GLASZEITEN = { faellt: 0.5, deckelAb: 0.62, deckelDrauf: 0.9, zu: 1.75 } as const;
const FALLHOEHE = 3.1;
export interface Glaslage {
  /** So hoch (m) über dem Boden des Glases ist die Figur noch. */
  figur: number;
  /** So hoch über seinem Platz ist der Deckel, und so weit (Bogenmaß) fehlt ihm noch. */
  deckel: number; dreh: number;
  /** So schief steht das Glas, wenn jemand hineinplumpst oder der Deckel aufsetzt. */
  wackelt: number;
}
export function glaslage(t: number): Glaslage {
  const { faellt, deckelAb, deckelDrauf, zu } = GLASZEITEN, ruck = (ab: number, stark: number): number => (t < ab ? 0 : stark * Math.exp(-(t - ab) * 5.5) * Math.sin((t - ab) * 24));
  const f = klemme(t / faellt), s = klemme((t - deckelAb) / (deckelDrauf - deckelAb)), d = klemme((t - deckelDrauf) / (zu - deckelDrauf));
  // Zugedreht wird in drei Griffen, wie mit einer Hand.
  const griffe = (Math.floor(d * 3) + Math.min(1, (d * 3 - Math.floor(d * 3)) / 0.7)) / 3;
  return { figur: FALLHOEHE * (1 - f * f), deckel: 0.12 * (1 - griffe) + 2.4 * (1 - s * s), dreh: -5.2 * (1 - griffe), wackelt: ruck(faellt, 0.075) + ruck(deckelDrauf, 0.045) };
}

/**
 * Drinnen, in Sekunden ab der Landung, immer von vorn alle `runde`: Er schaut hinaus, hämmert von `von` bis `bis` an die Scheibe, `takt` Sekunden je Schlag, und setzt sich bei `sitzt` hin.
 * `versatz`: So viel früher ist jeder dran als der mit der Nummer davor, sonst täten es alle im Gleichschritt.
 */
export const KLOPFEN = { von: 2.6, bis: 4.5, takt: 0.3, sitzt: 5.4, runde: 11, versatz: 0.7 } as const;
/** Wo in seiner Runde er gerade ist. */
export const klopfzeit = (gelandet: number, nummer: number): number => (gelandet + nummer * KLOPFEN.versatz) % KLOPFEN.runde;

export type Glasklang = 'glas_rein' | 'deckel_schraubt' | 'glas_klopft';
/** Was im Glas von `vorher` bis `jetzt` zu hören ist. Wer mitten hinein kommt, holt nichts nach. */
export function glasklaenge(nummer: number, vorher: number, jetzt: number): readonly Glasklang[] {
  if (jetzt <= vorher || jetzt - vorher > 0.5) return [];
  const { faellt, deckelDrauf } = GLASZEITEN, je = (um: number): boolean => um > vorher && um <= jetzt, l: Glasklang[] = [];
  if (je(faellt)) l.push('glas_rein');
  if (je(deckelDrauf)) l.push('deckel_schraubt');
  if (vorher < faellt) return l;
  const von = klopfzeit(vorher - faellt, nummer), bis = klopfzeit(jetzt - faellt, nummer), schlag = Math.floor(bis / KLOPFEN.takt) * KLOPFEN.takt;
  if (von < bis && schlag > von && schlag > KLOPFEN.von + 0.1 && schlag < KLOPFEN.bis - 0.1) l.push('glas_klopft');
  return l;
}
