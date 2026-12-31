/**
 * Die Kaugummikanone vor dem Loch im Rolltor: Das Blech ist an drei Stellen aufgerissen, jede anders groß. Drücken bläst eine Blase auf, loslassen schießt sie ab. Sie hält nur, wenn
 * sie so groß ist wie das Loch, auf das man zielt: Eine zu kleine fällt hindurch, eine zu große platzt dem Alien ins Gesicht, und wer gar nicht loslässt, dem platzt sie auch.
 */
import type { KaugummiAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { MITTE, entfernt, zwischen, type Feldort, type Schuss } from './gemeinsam.js';

const { kaugummi: Z } = SPIEL, EPS = 1e-6;

/** So lange bläst man, bis sie so groß ist. */
export const blasdauer = (r: number): number => (r - Z.beginnt) / Z.waechst;
/** So groß ist sie jetzt; 0, wenn gerade niemand bläst. */
export const blase = ({ seit }: Pick<KaugummiAufgabe, 'seit'>, zeit: number): number => (seit === null ? 0 : Math.min(Z.platzt, Z.beginnt + Z.waechst * Math.max(0, zeit - seit)));
/** Auf welches offene Loch hier gezielt ist; -1: auf keines. */
export function lochBei(a: Pick<KaugummiAufgabe, 'loecher' | 'voll'>, ort: Feldort): number {
  const wer = a.loecher.map((l, nr) => ({ nr, weit: entfernt(l, ort) })).filter(({ nr, weit }) => !a.voll[nr] && weit <= Z.trifft).sort((p, q) => p.weit - q.weit)[0];
  return wer?.nr ?? -1;
}
/** Zu lange gehalten. Sie platzt genau dann, wenn sie so groß ist, gleich wann der Server nachsieht. */
function platztVonAllein(a: KaugummiAufgabe, zeit: number): boolean {
  if (a.seit === null || zeit - a.seit < blasdauer(Z.platzt) - EPS) return false;
  a.letzte = { ...MITTE, r: Z.platzt, um: a.seit + blasdauer(Z.platzt), wie: 'platzt' };
  a.seit = null;
  a.geplatzt++;
  return true;
}

export const kaugummi: Spiel<KaugummiAufgabe, Schuss<'kaugummi'>> = {
  neu(zufall) {
    const gross = [...Z.gross], orte = Z.orte.map(({ x, y }) => ({ x: x + zwischen(zufall, { von: -Z.rueckt, bis: Z.rueckt }), y: y + zwischen(zufall, { von: -Z.rueckt, bis: Z.rueckt }) }));
    return { art: 'kaugummi', loecher: orte.map((p) => ({ ...p, r: zwischen(zufall, gross.splice(Math.floor(zufall() * gross.length), 1)[0]!) })), voll: orte.map(() => false), seit: null, geplatzt: 0, letzte: null };
  },
  zug(a, { x, y }, zeit) {
    if (kaugummi.fertig(a)) return 'nichts';
    // Wohin sie soll, zählt erst beim Loslassen: So darf man schon blasen, während man noch zielt.
    if (a.seit === null) { a.seit = zeit; return 'weiter'; }
    if (platztVonAllein(a, zeit)) return 'falsch';
    const r = blase(a, zeit), nr = lochBei(a, { x, y }), loch = a.loecher[nr], wie = !loch ? 'daneben' : r < loch.r - Z.passt - EPS ? 'durch' : r > loch.r + Z.passt + EPS ? 'platzt' : 'sitzt';
    a.letzte = { x: loch?.x ?? x, y: loch?.y ?? y, r, um: zeit, wie };
    a.seit = null;
    if (wie !== 'sitzt') return 'falsch';
    a.voll[nr] = true;
    return 'gut';
  },
  schritt: (a, zeit) => (platztVonAllein(a, zeit) ? 'falsch' : 'nichts'),
  fertig: (a) => a.voll.every(Boolean),
  spaet: true,
};
