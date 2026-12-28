/** Das Regal kippt: acht Bücher fallen, der Wäschekorb fängt sie. Ein verpasstes kommt am Ende noch einmal. */
import type { Buch, BuecherAufgabe, SpielZug } from '../typen.js';
import { SPIEL, WEG } from '../werte.js';
import type { Spiel } from './index.js';

const { buecher: Z } = SPIEL;
/** So viele Stellungen des Korbs reichen für die langsamste Leitung. */
const MERKEN = 12;

/** Wo der Korb zu dieser Zeit stand. */
export function korbOrt(a: BuecherAufgabe, zeit: number): number {
  const i = a.korb.findIndex(([um]) => um > zeit), nach = a.korb[i], vor = i < 0 ? a.korb.at(-1) : a.korb[i - 1];
  if (!nach) return vor?.[1] ?? 0.5;
  return vor ? vor[1] + ((nach[1] - vor[1]) * (zeit - vor[0])) / (nach[0] - vor[0]) : nach[1];
}
/** Wie weit ein Buch schon gefallen ist: 0 oben im Regal, 1 unten. Steht alles still, stehen auch die Bücher in der Luft. */
export const fallhoehe = (a: BuecherAufgabe, buch: Buch, zeit: number): number => 1 - Math.min(1, Math.max(0, buch.landet - Math.max(zeit, a.steht)) / Z.faellt);

export const buecher: Spiel<BuecherAufgabe, Extract<SpielZug, { spiel: 'buecher' }>> = {
  neu(zufall, zeit) {
    const plan: Buch[] = [];
    for (let i = 0; i < Z.anzahl; i++) {
      const alt = plan.at(-1)?.x ?? 0.5, von = Math.max(Z.rand, alt - Z.sprung), bis = Math.min(1 - Z.rand, alt + Z.sprung);
      plan.push({ x: von + zufall() * (bis - von), landet: zeit + Z.vorlauf + Z.faellt + i * Z.alle });
    }
    return { art: 'buecher', plan, dran: 0, gefangen: 0, korb: [], steht: 0 };
  },
  zug(a, { x, um }) {
    if (um <= (a.korb.at(-1)?.[0] ?? -Infinity)) return 'nichts';
    a.korb.push([um, x]);
    if (a.korb.length > MERKEN) a.korb.shift();
    return 'weiter';
  },
  schritt(a, zeit) {
    const buch = a.plan[a.dran];
    if (!buch || zeit < buch.landet) return 'nichts';
    a.dran++;
    if (Math.abs(korbOrt(a, buch.landet) - buch.x) <= Z.korb / 2 + Z.nachsicht) { a.gefangen++; return 'gut'; }
    a.steht = buch.landet + WEG.sperre;
    for (const b of a.plan.slice(a.dran)) b.landet += WEG.sperre;
    a.plan.push({ x: buch.x, landet: Math.max(a.plan.at(-1)!.landet + Z.alle, a.steht + Z.faellt) });
    return 'falsch';
  },
  fertig: (a) => a.gefangen >= Z.anzahl,
  spaet: true,
};
