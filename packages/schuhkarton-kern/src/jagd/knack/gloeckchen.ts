import type { GloeckchenAufgabe, KnackZug, Stelle } from '../typen.js';
import { KNACK } from '../werte.js';
import type { Knackspiel } from './index.js';
import { greift, NIE, rechne } from './laufend.js';

const { gloeckchen: Z } = KNACK;
const DT = 1 / Z.jeSekunde, EPS = 1e-6;
/** Nach so vielen Schritten kommen dieselben Stupser wieder. */
const PERIODE = Math.round((Z.stoesse * Z.stossAlle) / DT);
const geschafft = (a: GloeckchenAufgabe): boolean => a.gehalten >= Z.halten - EPS;
/** Die Kugel liegt wieder fast in der Mitte, auf der anderen Seite als eben. Ein Teil von dem, was sie schon gehalten war, zählt noch. */
function vorn(a: GloeckchenAufgabe): void { a.ort = [a.ort[0] < 0 ? Z.anfang : -Z.anfang, a.ort[1] < 0 ? Z.anfang / 2 : -Z.anfang / 2]; a.schwung = [0, 0]; a.neigung = [0, 0]; a.gehalten *= Z.bleibt; }

/** Der Deckel ist ein wenig gewölbt: Von allein bleibt die Kugel nirgends liegen, und je weiter außen, desto schneller rollt sie. */
function schritt(a: GloeckchenAufgabe): boolean {
  const stupser = a.stoesse.find((s) => s.schritt === a.schritt % PERIODE)?.stoss;
  for (const i of [0, 1] as const) {
    a.schwung[i] = (a.schwung[i] + (Z.rollt * a.ort[i] + Z.kraft * a.neigung[i]) * DT + (stupser?.[i] ?? 0)) * (1 - Z.bremst * DT);
    a.ort[i] += a.schwung[i] * DT;
  }
  a.gehalten += DT;
  return Math.hypot(a.ort[0], a.ort[1]) < 1;
}
const bis = (a: GloeckchenAufgabe, zeit: number): ReturnType<typeof rechne> => rechne(a, zeit, DT, geschafft, schritt, vorn);

export const gloeckchen: Knackspiel<GloeckchenAufgabe, Extract<KnackZug, { spiel: 'gloeckchen' }>> = {
  neu(zufall) {
    const seite = (): number => (zufall() < 0.5 ? -1 : 1);
    return {
      art: 'gloeckchen', ab: null, schritt: 0, patzerUm: NIE, ort: [seite() * Z.anfang, (seite() * Z.anfang) / 2], schwung: [0, 0], neigung: [0, 0], gehalten: 0,
      stoesse: Array.from({ length: Z.stoesse }, (_, i) => {
        const w = zufall() * 2 * Math.PI, k = Z.stoss.von + zufall() * (Z.stoss.bis - Z.stoss.von), rund = (v: number): number => Math.round(v * 1000) / 1000;
        return { schritt: Math.round(((i + 0.3 + zufall() * 0.6) * Z.stossAlle) / DT), stoss: [rund(Math.cos(w) * k), rund(Math.sin(w) * k)] as Stelle };
      }),
    };
  },
  zug(a, { neigung }, um) {
    const urteil = bis(a, um);
    if (urteil !== 'nichts') return urteil;
    if (a.ab === null) { if (!greift(a, um)) return 'nichts'; a.ab = um; }
    const lang = Math.max(1, Math.hypot(neigung[0], neigung[1])), n: Stelle = [neigung[0] / lang, neigung[1] / lang], anders = a.neigung[0] !== n[0] || a.neigung[1] !== n[1];
    a.neigung = n;
    return anders ? 'weiter' : 'nichts';
  },
  schritt: bis,
  anteil: (a) => (geschafft(a) ? 1 : a.gehalten / Z.halten),
};
