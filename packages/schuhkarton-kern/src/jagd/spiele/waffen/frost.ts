/**
 * Der Froststrahler vor dem Fenster im Flur: Wo der Strahl entlangläuft, gefriert die Scheibe. Er läuft dem Finger nur mit einem festen Tempo nach, also führt man ihn
 * ruhig in Bahnen; und was zuerst gefroren ist, taut auch zuerst wieder. Fehler gibt es keine, nur Umwege.
 */
import type { FrostAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { entfernt, type Feldort, type Schuss } from './gemeinsam.js';

const { frost: Z } = SPIEL;
/** So oft gibt es Beifall, bis alles zu ist. */
const VIERTEL = 4;

export const eisfeld = (nr: number): Feldort => ({ x: ((nr % Z.spalten) + 0.5) / Z.spalten, y: (Math.floor(nr / Z.spalten) + 0.5) / Z.zeilen });
export const gefroren = ({ eis }: Pick<FrostAufgabe, 'eis'>): number => eis.reduce<number>((n, e) => n + (e === null ? 0 : 1), 0);
/** Wo der Strahl auftrifft, wenn der Finger zu dieser Zeit dort ist. `neu`: Er war abgesetzt und fängt hier an. */
export function strahlort({ strahl }: Pick<FrostAufgabe, 'strahl'>, finger: Feldort, zeit: number): Feldort & { neu: boolean } {
  if (!strahl || zeit - strahl.um > Z.absetzen) return { x: finger.x, y: finger.y, neu: true };
  const weg = entfernt(strahl, finger), f = weg > 0 ? Math.min(1, (Z.tempo * Math.max(0, zeit - strahl.um)) / weg) : 0;
  return { x: strahl.x + (finger.x - strahl.x) * f, y: strahl.y + (finger.y - strahl.y) * f, neu: false };
}
/** Abstand einer Stelle von der Strecke, die er eben zurücklegte. */
function vonStrecke(p: Feldort, a: Feldort, b: Feldort): number {
  const dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy, t = l > 0 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l)) : 0;
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
}

export const frost: Spiel<FrostAufgabe, Schuss<'frost'>> = {
  neu: () => ({ art: 'frost', eis: Array.from({ length: Z.spalten * Z.zeilen }, () => null), strahl: null }),
  zug(a, finger, zeit) {
    if (frost.fertig(a) || (a.strahl && zeit < a.strahl.um)) return 'nichts';
    const { neu, x, y } = strahlort(a, finger, zeit), von = neu ? { x, y } : a.strahl!, vorher = gefroren(a), alle = a.eis.length;
    a.eis.forEach((_, nr) => { if (vonStrecke(eisfeld(nr), von, { x, y }) <= Z.strahl) a.eis[nr] = zeit; });
    a.strahl = { x, y, um: zeit };
    return Math.floor((gefroren(a) * VIERTEL) / alle) > Math.floor((vorher * VIERTEL) / alle) ? 'gut' : 'weiter';
  },
  schritt(a, zeit) {
    if (!frost.fertig(a)) a.eis.forEach((seit, nr) => { if (seit !== null && zeit - seit > Z.taut) a.eis[nr] = null; });
    return 'nichts';
  },
  fertig: (a) => a.eis.every((seit) => seit !== null),
  // Ein Strahl von unterwegs könnte das Feld eben noch einmal gefroren haben.
  spaet: true,
};
