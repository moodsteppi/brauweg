/**
 * Die Pömpelharpune vor dem Klo: Der Strudel wirft den Deckel hoch, und er fällt wieder zu. Der Saugnapf ist eine Weile unterwegs und haftet nur, wenn der Deckel bei seiner
 * Ankunft unten liegt. Also schießt man nicht, wenn er zu ist, sondern sobald er fällt. Mitzählen hilft nicht: Je höher er fliegt, desto länger ist er in der Luft.
 */
import type { HarpuneAufgabe } from '../../typen.js';
import { SPIEL } from '../../werte.js';
import type { Spiel } from '../index.js';
import { entfernt, zwischen, type Feldort, type Schuss } from './gemeinsam.js';

const { harpune: Z } = SPIEL, EPS = 1e-6;
type Deckel = Pick<HarpuneAufgabe, 'ab' | 'takte' | 'fest'>;

/** Der wievielte Wurf gerade läuft und wie weit er ist: von 0 bis 1 in der Luft, danach liegt er. */
export function wurf({ ab, takte }: Pick<Deckel, 'ab' | 'takte'>, zeit: number): { luft: number; k: number } {
  const runde = takte.reduce((s, t) => s + t + Z.liegt, 0);
  let rest = (((zeit - ab) % runde) + runde) % runde;
  for (const luft of takte) {
    if (rest < luft) return { luft, k: rest / luft };
    rest -= luft + Z.liegt;
    if (rest < 0) return { luft, k: 1 };
  }
  return { luft: takte[0]!, k: 0 };
}
/** Wie weit er offen steht, 0 ist zu. Er fliegt und fällt wie ein Ball, und jeder Saugnapf, der schon klebt, hält ihn ein Stück zurück. */
export function klafft(a: Deckel, zeit: number): number {
  const { luft, k } = wurf(a, zeit);
  return 4 * k * (1 - k) * (luft / Z.luft.bis) ** 2 * (1 - Z.haelt * a.fest);
}
/** Wer jetzt schießt, findet ihn unten vor. Das letzte Stück drückt ihn der Saugnapf selbst zu. */
export const kommtRecht = (a: Deckel, zeit: number): boolean => klafft(a, zeit + Z.flug) <= Z.drueckt;

/** So viele Stellen auf dem Deckel, jede ein gutes Stück neben der davor. */
function stellen(zufall: () => number): Feldort[] {
  const da: Feldort[] = [], wo = (): Feldort => ({ x: zwischen(zufall, Z.breit), y: zwischen(zufall, Z.tief) }), weg = (p: Feldort): number => Math.min(...da.map((q) => entfernt(p, q)));
  while (da.length < Z.naepfe) {
    let beste = wo();
    for (let i = 0; i < 24 && weg(beste) < Z.weg; i++) { const p = wo(); if (weg(p) > weg(beste)) beste = p; }
    da.push(beste);
  }
  return da;
}

export const harpune: Spiel<HarpuneAufgabe, Schuss<'harpune'>> = {
  neu: (zufall, zeit) => ({ art: 'harpune', ab: zeit, takte: Array.from({ length: Z.wuerfe }, () => zwischen(zufall, Z.luft)), stellen: stellen(zufall), fest: 0, landet: null }),
  zug(a, schuss, zeit) {
    const stelle = a.stellen[a.fest];
    if (!stelle) return 'nichts';
    if (entfernt(schuss, stelle) > Z.trifft || !kommtRecht(a, zeit)) return 'falsch';
    a.fest++;
    a.landet = zeit + Z.flug;
    return 'gut';
  },
  // Zu ist er erst, wenn auch der letzte angekommen ist: Sonst schlüge der Ausgang zu, während der Saugnapf noch fliegt.
  schritt(a, zeit) { if (a.landet !== null && zeit >= a.landet - EPS) a.landet = null; return 'nichts'; },
  fertig: (a) => a.fest >= a.stellen.length && a.landet === null,
};
