/**
 * Was auf der Karte vor dem Spiel steht (Kartenschau.tsx) und sich antippen lässt: jedes Zeichen mit seinem Ort, seinem Namen und zwei Sätzen, was es damit auf sich hat.
 * Nur Dinge, die in jeder Runde am selben Ort sind.
 */
import { AUSGAENGE, DACHPULT, KAESTEN, KARTON, STREICHE, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARTENTORE, tormitte } from '@brauweg/schuhkarton-kern/jagd/grund';
import { ROHRLOECHER } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { LOECHER } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { AusgangArt, Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';

import { t } from '../../../i18n';

export type Zeichen = 'karton' | 'kasten' | 'streich' | 'dach' | 'ausgang' | 'tunnel' | 'rohr' | 'tor';
/** `art`: Gibt es von einer Sorte Verschiedenes, hat jedes seinen eigenen Namen. */
export interface Kartending extends Punkt { id: string; sorte: Zeichen; art?: string }

/** Das Haus mit einem Streifen Garten; die Zäune mit den Toren liegen weiter draußen. */
export const PLAN = { x: -6, z: -7.5, b: 80, t: 76.5 } as const;
/** Ein Tor steht am Rand in seiner Richtung. */
const amRand = (von: number, n: number, bis: number): number => Math.min(Math.max(n, von + 3.8), bis - 3.8);
/** Nummern wie in STREICHE und in TUNNELNETZE. */
const SABOTAGEN = ['auto', 'domino', 'laser', 'fernseher', 'motor'] as const, NETZE = ['schacht', 'stollen', 'loch', 'kanal'] as const;

const DINGE: readonly Kartending[] = [
  { id: 'karton', sorte: 'karton', x: (KARTON.x0 + KARTON.x1) / 2, z: (KARTON.z0 + KARTON.z1) / 2 },
  ...AUSGAENGE.map((d): Kartending => ({ id: `ausgang-${d.nr}`, sorte: 'ausgang', art: d.art, x: d.a.x, z: d.a.z })),
  ...KAESTEN.map((k): Kartending => ({ id: `kasten-${k.nr}`, sorte: 'kasten', x: k.x, z: k.z - 1 })),
  ...STREICHE.map((s): Kartending => ({ id: `streich-${s.nr}`, sorte: 'streich', art: SABOTAGEN[s.nr]!, x: s.x, z: s.z })),
  { id: 'dach', sorte: 'dach', x: DACHPULT.x, z: DACHPULT.z - 1 },
  ...GARTENTORE.map((tor): Kartending => { const { x, z } = tormitte(tor); return { id: `tor-${tor.nr}`, sorte: 'tor', x: amRand(PLAN.x, x, PLAN.x + PLAN.b), z: amRand(PLAN.z, z, PLAN.z + PLAN.t) }; }),
  ...LOECHER.map((l, i): Kartending => ({ id: `tunnel-${i}`, sorte: 'tunnel', art: NETZE[l.netz]!, x: l.x, z: l.z })),
  ...ROHRLOECHER.map((l, i): Kartending => ({ id: `rohr-${i}`, sorte: 'rohr', x: l.x + l.nx * 0.5, z: l.z + l.nz * 0.5 })),
];
/** Alle zugleich, dann aber ohne die Löcher und Öffnungen: Mit denen läge alles übereinander. */
export const kartendinge = (nur: Zeichen | null): readonly Kartending[] => DINGE.filter((d) => (nur === null ? d.sorte !== 'tunnel' && d.sorte !== 'rohr' : d.sorte === nur));
export const kartending = (id: string | null): Kartending | null => DINGE.find((d) => d.id === id) ?? null;

export const dingtitel = ({ sorte, art }: Kartending): string => t(art ? `schuhkarton.karte.${sorte}.${art}` : `schuhkarton.karte.sorte.${sorte}`);
/** Zu den Sabotagen gehört je ein eigener Satz, zu den Ausgängen das Werkzeug. Der gegrabene geht als Einziger immer. */
export function dingtext({ sorte, art }: Kartending): string {
  if (sorte === 'streich') return t(`schuhkarton.karte.streich.${art}.text`);
  if (sorte === 'ausgang') return t(art === 'grabung' ? 'schuhkarton.karte.ausgang.grabung.text' : 'schuhkarton.karte.ausgang.text').replace('{werkzeug}', t(`schuhkarton.jagd.werkzeug.${WERKZEUG_FUER[art as AusgangArt]}`));
  return t(`schuhkarton.karte.${sorte}`);
}

/** So nah (Meter im Haus) muss der Finger an ein Zeichen: Auf einem Handy sind das gut zwanzig Punkte ringsum. */
export const TIPPNAH = 5;
/** So nah aneinander liegen zwei Zeichen halb übereinander. */
const VERDECKT = 3.4;
/**
 * Welches Zeichen ist gemeint? Das nächste. Ist es schon gewählt, kommt das dran, das halb darunter liegt, und sonst nichts mehr: So erreicht man jedes, auch wo sich
 * zwei verdecken, und derselbe Tipp noch einmal hebt die Wahl wieder auf.
 */
export function angetippt(dinge: readonly Kartending[], { x, z }: Punkt, gewaehlt: string | null): string | null {
  const weit = (d: Punkt): number => Math.hypot(d.x - x, d.z - z), nah = dinge.filter((d) => weit(d) <= TIPPNAH).sort((a, b) => weit(a) - weit(b)), erstes = nah[0];
  if (!erstes) return null;
  const stapel = nah.filter((d) => Math.hypot(d.x - erstes.x, d.z - erstes.z) <= VERDECKT), i = stapel.findIndex((d) => d.id === gewaehlt);
  return i < 0 ? erstes.id : stapel[i + 1]?.id ?? (stapel.length > 1 ? erstes.id : null);
}
