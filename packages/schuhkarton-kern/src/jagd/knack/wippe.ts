import type { KnackZug, WippeAufgabe } from '../typen.js';
import { KNACK, KNACKEN } from '../werte.js';
import type { Knackspiel, Knackurteil } from './index.js';

const { wippe: Z } = KNACK;
const DT = 1 / Z.jeSekunde;
const EPS = 1e-6;
/** Nach so vielen Schritten kommen dieselben Stöße wieder. */
const PERIODE = Math.round((Z.stossAb + Z.stoesse * Z.stossAlle) / DT);

const geschafft = (a: WippeAufgabe): boolean => a.gehalten >= Z.halten - EPS;
/** Der Schlüssel liegt wieder in der Mitte und rutscht zur anderen Seite los als eben. */
function vorn(a: WippeAufgabe): void { a.hin = -a.hin; a.lage = a.hin * Z.anfang.lage; a.schwung = a.hin * Z.anfang.schwung; a.druck = null; }

/** Rechnet bis zu dieser Zeit, immer in denselben festen Schritten. */
function rechne(a: WippeAufgabe, zeit: number): Knackurteil {
  const bis = Math.floor((zeit - a.seit) / DT + EPS);
  while (a.schritt < bis && !geschafft(a)) {
    a.schritt++;
    const stoss = (a.stoesse.find((s) => s.schritt === a.schritt % PERIODE)?.kraft ?? 0) * (a.lage < 0 ? -1 : 1), druck = a.druck === null ? 0 : a.druck === 'links' ? -Z.kraft : Z.kraft;
    a.schwung = (a.schwung + (Z.kippt * a.lage + druck) * DT + stoss) * (1 - Z.bremst * DT);
    a.lage += a.schwung * DT;
    if (Math.abs(a.lage) <= Z.mitte) a.gehalten += DT;
    if (Math.abs(a.lage) < 1) continue;
    vorn(a);
    a.gehalten = Math.max(0, a.gehalten - Z.verliert);
    // So lange liegt er still: Das Spiel ist dann ohnehin gesperrt.
    a.schritt += Math.round(KNACKEN.sperre / DT);
    return 'falsch';
  }
  return geschafft(a) ? 'gut' : 'nichts';
}

export const wippe: Knackspiel<WippeAufgabe, Extract<KnackZug, { spiel: 'wippe' }>> = {
  neu(zufall, zeit) {
    const a: WippeAufgabe = {
      art: 'wippe', seit: zeit, schritt: 0, lage: 0, schwung: 0, druck: null, gehalten: 0, hin: zufall() < 0.5 ? -1 : 1,
      // Die Stöße hören nie auf, sind verschieden stark und gehen immer nach außen: Hälfen sie auch einmal zurück, ginge der Riegel dem auf, der blind hin und her drückt.
      stoesse: Array.from({ length: Z.stoesse }, (_, i) => ({ schritt: Math.round((Z.stossAb + (i + zufall() * 0.8) * Z.stossAlle) / DT), kraft: Z.stoss.von + zufall() * (Z.stoss.bis - Z.stoss.von) })),
    };
    vorn(a);
    return a;
  },
  zug(a, { druck }, um) {
    const urteil = rechne(a, um);
    if (urteil !== 'nichts') return urteil;
    const anders = a.druck !== druck;
    a.druck = druck;
    return anders ? 'weiter' : 'nichts';
  },
  schritt: rechne,
  // Halb gehalten ist nicht halb offen: Sonst käme man durch, indem man immer wieder weggeht und neu anfängt.
  anteil: (a) => (geschafft(a) ? 1 : 0),
};
