import type { DrahtAufgabe, KnackZug, Stelle } from '../typen.js';
import { KNACK, KNACKFELD } from '../werte.js';
import type { Knackspiel } from './index.js';

const { draht: Z } = KNACK;
const abstand = ([ax, ay]: Stelle, [bx, by]: Stelle): number => Math.hypot(ax - bx, ay - by);
/** So viel Platz hat die Mitte der Spitze zu beiden Seiten. */
const LUFT = Z.schlitz / 2 - Z.spitze;

/** Länge der Bahn bis zu jedem ihrer Punkte. */
function laengen(bahn: readonly Stelle[]): number[] {
  const l = [0];
  for (let i = 1; i < bahn.length; i++) l.push(l[i - 1]! + abstand(bahn[i - 1]!, bahn[i]!));
  return l;
}
/** Die nächste Stelle auf der Bahn: wie weit daneben und wie weit den Weg entlang. */
export function aufBahn(bahn: readonly Stelle[], [x, y]: Stelle): { daneben: number; entlang: number } {
  const l = laengen(bahn);
  let daneben = Infinity, entlang = 0;
  for (let i = 1; i < bahn.length; i++) {
    const [ax, ay] = bahn[i - 1]!, [bx, by] = bahn[i]!, dx = bx - ax, dy = by - ay, k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    const d = Math.hypot(ax + dx * k - x, ay + dy * k - y);
    if (d < daneben) { daneben = d; entlang = l[i - 1]! + k * (l[i]! - l[i - 1]!); }
  }
  return { daneben, entlang };
}

/** Ein Stück weiter. Geprüft wird die ganze Strecke: Ein schneller Finger springt sonst über die Wand. */
function ziehe(a: DrahtAufgabe, nach: Stelle): boolean {
  const von = a.spitze, schritte = Math.max(1, Math.ceil(abstand(von, nach) / Z.schritt)), l = laengen(a.bahn), ganz = l.at(-1)!;
  for (let i = 1; i <= schritte; i++) {
    const hier: Stelle = [von[0] + ((nach[0] - von[0]) * i) / schritte, von[1] + ((nach[1] - von[1]) * i) / schritte];
    const { daneben, entlang } = aufBahn(a.bahn, hier);
    if (daneben > LUFT) { a.spitze = [...a.bahn[a.bogen]!]; return false; }
    a.spitze = hier;
    a.weit = Math.max(a.weit, Math.min(1, entlang / (ganz - Z.ziel)));
    while (a.bogen + 2 < a.bahn.length && entlang >= l[a.bogen + 1]!) a.bogen++;
    if (a.weit >= 1) return true;
  }
  return true;
}

export const draht: Knackspiel<DrahtAufgabe, Extract<KnackZug, { spiel: 'draht' }>> = {
  neu(zufall) {
    const oben = zufall() < 0.5, streut = (v: number): number => v + (zufall() * 2 - 1) * Z.streut, stufe = (Z.start - Z.ende) / (Z.boegen + 1);
    const bahn = Array.from({ length: Z.boegen + 2 }, (_, i): Stelle => {
      const rand = i === 0 || i === Z.boegen + 1, hoch = (i % 2 === 0) === oben;
      return [rand ? Z.start - i * stufe : streut(Z.start - i * stufe), streut(hoch ? KNACKFELD.h / 2 - Z.ausschlag : KNACKFELD.h / 2 + Z.ausschlag)];
    });
    return { art: 'draht', bahn, spitze: [...bahn[0]!], weit: 0, bogen: 0 };
  },
  zug(a, { punkte }) {
    const vorher = a.weit;
    for (let i = 0; i + 1 < punkte.length; i += 2) {
      if (!ziehe(a, [punkte[i]!, punkte[i + 1]!])) return 'falsch';
      if (a.weit >= 1) return 'gut';
    }
    return a.weit > vorher ? 'weiter' : 'nichts';
  },
  anteil: (a) => a.weit,
};
