/** Gießen: Halten kippt die Kanne, und das Wasser soll im grünen Streifen stehen, bis die Pflanze genug hat. Kein Riegel, darum kommt es nur auf der Fensterbank vor. */
import { GIESSEN as Z, type GiessAufgabe } from '../fensterplatz.js';
import type { KnackZug } from '../typen.js';
import { KNACKEN } from '../werte.js';
import type { Knackspiel, Knackurteil } from './index.js';

const DT = 1 / Z.jeSekunde;
const EPS = 1e-6;
const JE_SCHLUCK = Math.round(Z.schluck / DT);

const satt = (a: GiessAufgabe): boolean => a.gehalten >= Z.halten - EPS;
export const imStreifen = ({ pegel }: Pick<GiessAufgabe, 'pegel'>): boolean => pegel >= Z.streifen.von && pegel <= Z.streifen.bis;

/** Rechnet bis zu dieser Zeit, immer in denselben festen Schritten. */
function rechne(a: GiessAufgabe, zeit: number): Knackurteil {
  const bis = Math.floor((zeit - a.seit) / DT + EPS);
  while (a.schritt < bis && !satt(a)) {
    a.schritt++;
    a.strahl += ((a.giesst ? 1 : 0) - a.strahl) * Z.folgt * DT;
    a.pegel = Math.max(0, a.pegel + (a.strahl * Z.fliesst - a.durst[Math.floor(a.schritt / JE_SCHLUCK) % a.durst.length]!) * DT);
    if (imStreifen(a)) a.gehalten += DT;
    if (a.pegel < 1) continue;
    // Übergelaufen: Die Kanne steht wieder, und das meiste ist versickert.
    Object.assign(a, { pegel: Z.rest, strahl: 0, giesst: false, gehalten: Math.max(0, a.gehalten - Z.verliert) });
    a.schritt += Math.round(KNACKEN.sperre / DT);
    return 'falsch';
  }
  return satt(a) ? 'gut' : 'nichts';
}

export const giessen: Knackspiel<GiessAufgabe, Extract<KnackZug, { spiel: 'giessen' }>> = {
  neu: (zufall, zeit) => ({
    art: 'giessen', seit: zeit, schritt: 0, pegel: Z.anfang, strahl: 0, giesst: false, gehalten: 0,
    // Kleine und große Schlucke wechseln sich ab: Wer die Kanne einfach ruhig hält, trifft den Streifen nicht lange.
    durst: Array.from({ length: Z.schlucke }, (_, i) => { const { von, bis } = i % 2 === 0 ? Z.klein : Z.gross; return Math.round((von + zufall() * (bis - von)) * 1000) / 1000; }),
  }),
  zug(a, { giesst }, um) {
    const urteil = rechne(a, um);
    if (urteil !== 'nichts') return urteil;
    const anders = a.giesst !== giesst;
    a.giesst = giesst;
    return anders ? 'weiter' : 'nichts';
  },
  schritt: rechne,
  // Halb gegossen ist nicht halb gewachsen: Wer weggeht, fängt von vorn an.
  anteil: (a) => (satt(a) ? 1 : 0),
};
