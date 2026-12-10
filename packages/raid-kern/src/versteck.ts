// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/gemeinsam/versteck.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// Versteck-Ausbau: was man ins Versteck bauen kann. Bretter kommen aus der Hand, Teile aus dem Lager
// (die fehlen dann in der Wertung: bauen oder retten, das ist die Abwägung).
import type { Art } from './kampf.js';

export interface Ausbau { id: AusbauId; name: string; text: string; bretter: number; teile: Partial<Record<Art, number>> }
export type AusbauId = 'tuer' | 'werkbank' | 'funk' | 'bett';

export const AUSBAU: Ausbau[] = [
  { id: 'tuer', name: 'Verstärkte Tür', text: 'Barrikade hält doppelt so viel aus', bretter: 4, teile: {} },
  { id: 'werkbank', name: 'Werkbank', text: '+3 Rucksackplätze fürs ganze Team', bretter: 4, teile: { elektronik: 1 } },
  { id: 'funk', name: 'Funkgerät', text: 'Zeigt fremde Verstecke und den Koffer auf der Karte', bretter: 0, teile: { elektronik: 2 } },
  { id: 'bett', name: 'Feldbett', text: 'Im Versteck heilt das Team langsam', bretter: 2, teile: { medizin: 1 } },
];
export const AUSBAU_BIT = (id: AusbauId) => 1 << AUSBAU.findIndex((a) => a.id === id);
export const WERKBANK_PLAETZE = 3;

export function kostenText(a: Ausbau) {
  const t: string[] = [];
  if (a.bretter) t.push(`${a.bretter} Bretter`);
  for (const [k, n] of Object.entries(a.teile)) t.push(`${n}× ${k === 'elektronik' ? 'Elektronik' : k === 'medizin' ? 'Medizin' : k}`);
  return t.join(' + ') || 'gratis';
}
