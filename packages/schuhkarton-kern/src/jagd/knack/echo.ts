/**
 * Mit sich selbst zusammenarbeiten: Wer auf die Platte tritt, steht wieder am Anfang, und das eigene Echo geht den Weg von eben noch einmal, einen Schritt je eigenem Schritt.
 * Erst wenn es auf der Platte steht, ist die Tür offen. Rundenweise, also ohne Uhr nachzurechnen.
 */
import { KNACK } from '../werte.js';
import type { EchoAufgabe, KnackZugMehr, Schritt } from './aufgaben.js';
import type { Knackspiel } from './index.js';

const { echo: Z } = KNACK;
const B = Z.spalten, H = Z.zeilen;
export const SCHRITTE: Readonly<Record<Schritt, readonly [x: number, y: number]>> = { links: [-1, 0], rechts: [1, 0], hoch: [0, -1], runter: [0, 1] };

/** Das Feld in dieser Richtung, oder null, wo man nicht stehen kann. */
export function nachbar({ boden }: Pick<EchoAufgabe, 'boden'>, von: number, hin: Schritt): number | null {
  const [dx, dy] = SCHRITTE[hin], x = von % B + dx, y = Math.floor(von / B) + dy, nach = y * B + x;
  return x >= 0 && y >= 0 && x < B && y < H && boden[nach]! ? nach : null;
}
/** Hält das Echo die Tür schon auf? */
export const tuerOffen = (a: Pick<EchoAufgabe, 'echo' | 'weg'>): boolean => a.echo !== null && a.echo >= a.weg.length - 1;
/** Wo das Echo gerade steht. */
export const echoOrt = (a: Pick<EchoAufgabe, 'echo' | 'weg'>): number | null => (a.echo === null ? null : a.weg[Math.min(a.echo, a.weg.length - 1)]!);

/**
 * Der kürzeste Weg zum Schlüssel oder, solange es kein Echo gibt, zur Platte, ohne je gegen die geschlossene Tür zu laufen. Kommt man zu früh an, gehört ein Umweg dazu:
 * Gesucht wird deshalb über Ort und Schrittzahl zugleich.
 */
export function wegWeiter(a: Omit<EchoAufgabe, 'art' | 'spultBis' | 'da'>): Schritt[] | null {
  const fehlt = a.echo === null ? Infinity : a.weg.length - 1 - a.echo, ziel = a.echo === null ? a.platte : a.schluessel, war = new Set<number>(), lauf: { ort: number; folge: Schritt[] }[] = [{ ort: a.ort, folge: [] }];
  for (const { ort, folge } of lauf) for (const hin of Object.keys(SCHRITTE) as Schritt[]) {
    const nach = nachbar(a, ort, hin), n = folge.length;
    if (nach === null || (nach === a.tuer && n < fehlt)) continue;
    if (nach === ziel) return [...folge, hin];
    // Ist die Tür offen, zählt die Schrittzahl nicht mehr.
    const name = nach + B * H * Math.min(n + 1, fehlt === Infinity ? 0 : fehlt);
    if (war.has(name)) continue;
    war.add(name);
    lauf.push({ ort: nach, folge: [...folge, hin] });
  }
  return null;
}

/** S Anfang, P Platte, T Tür, K Schlüssel, Punkt Boden. Bei manchen steht man auf dem kurzen Weg zu früh vor der Tür. */
const VORLAGEN = [
  '.P.  ##|S...TK#|...    ',
  '  P..  | S...  |   .TK ',
  '  .P.  |KT...S |  ...  ',
  ' S..P  | . .   | ..TK  ',
  '  ..P  |KT.S.  |  ...  ',
  'P..S   |.. .T  |... K  ',
  '  ..P  |  S.TK |  ...  ',
  '   K   | .PT.  | ...S  ',
  '  S.P  |  . .  | KT..  ',
  ' .P..  | S .TK | ....  ',
  'KT..P  |  .S.  |  ...  ',
] as const;
type Feld = Pick<EchoAufgabe, 'boden' | 'anfang' | 'platte' | 'tuer' | 'schluessel'>;
export const ECHOFELDER: readonly Feld[] = VORLAGEN.map((v) => {
  const alle = [...v.replaceAll('|', '').replaceAll('#', ' ')], wo = (c: string): number => alle.indexOf(c);
  return { boden: alle.map((c) => c !== ' '), anfang: wo('S'), platte: wo('P'), tuer: wo('T'), schluessel: wo('K') };
});

export const echo: Knackspiel<EchoAufgabe, Extract<KnackZugMehr, { spiel: 'echo' }>> = {
  neu(zufall) {
    const f = ECHOFELDER[Math.floor(zufall() * ECHOFELDER.length)]!, quer = zufall() < 0.5, hoch = zufall() < 0.5;
    const um = (n: number): number => { const x = n % B, y = Math.floor(n / B); return (hoch ? H - 1 - y : y) * B + (quer ? B - 1 - x : x); }, anfang = um(f.anfang);
    return { art: 'echo', boden: f.boden.map((_, n) => f.boden[um(n)]!), anfang, platte: um(f.platte), tuer: um(f.tuer), schluessel: um(f.schluessel), ort: anfang, weg: [anfang], echo: null, spultBis: 0, da: false };
  },
  zug(a, { hin }, um) {
    const nach = nachbar(a, a.ort, hin);
    // Während die Zeit zurückläuft, geht niemand.
    if (um < a.spultBis || nach === null) return 'nichts';
    if (nach === a.tuer && !tuerOffen(a)) return 'falsch';
    a.ort = nach;
    if (a.echo !== null) {
      a.echo = Math.min(a.echo + 1, a.weg.length - 1);
      if (nach !== a.schluessel) return 'weiter';
      a.da = true;
      return 'gut';
    }
    const schon = a.weg.length > Z.merkt ? a.weg.indexOf(nach) : -1;
    if (schon >= 0) a.weg.length = schon;
    a.weg.push(nach);
    if (nach !== a.platte) return 'weiter';
    Object.assign(a, { echo: 0, ort: a.anfang, spultBis: um + Z.spult });
    return 'gut';
  },
  anteil: (a) => (a.da ? 1 : a.echo === null ? 0 : 0.5),
};
