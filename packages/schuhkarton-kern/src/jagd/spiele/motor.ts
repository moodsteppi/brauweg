/**
 * Jemand hat den Motor vom Raumschiff angeworfen, und er lässt sich nicht einfach abstellen: Seine Stecker müssen heraus. Jeder sprüht in seinem eigenen Takt Funken,
 * und wer dann zugreift, bekommt eine gewischt. Also hinsehen, welcher gerade Ruhe gibt, und den ziehen.
 */
import type { MotorAufgabe, SpielZug } from '../typen.js';
import { SPIEL } from '../werte.js';
import type { Spiel } from './index.js';

const { motor: Z } = SPIEL;

/** Wie weit er in seinem Takt ist, 0 bis 1. Zuerst funkt er, danach gibt er Ruhe. */
export const steckerlauf = ({ ab, stecker }: Pick<MotorAufgabe, 'ab' | 'stecker'>, nr: number, zeit: number): number => {
  const { takt, start } = stecker[nr]!, t = (start + (zeit - ab) / takt) % 1;
  return t < 0 ? t + 1 : t;
};
/** Sprüht dieser Stecker gerade Funken? */
export const funkt = (a: Pick<MotorAufgabe, 'ab' | 'stecker'>, nr: number, zeit: number): boolean => steckerlauf(a, nr, zeit) < Z.funkt;

export const motor: Spiel<MotorAufgabe, Extract<SpielZug, { spiel: 'motor' }>> = {
  neu(zufall, zeit) {
    // Über den Takt verteilt, sonst funkten manchmal alle zugleich, und man wartete nur.
    const versatz = zufall(), stecker = Array.from({ length: Z.stecker }, (_, i) => ({ takt: Z.takt.von + zufall() * (Z.takt.bis - Z.takt.von), start: (versatz + (i * 2) / Z.stecker) % 1 }));
    return { art: 'motor', ab: zeit, stecker, raus: stecker.map(() => false) };
  },
  zug(a, { stecker }, zeit) {
    if (a.raus[stecker] !== false) return 'nichts';
    if (funkt(a, stecker, zeit)) return 'falsch';
    a.raus[stecker] = true;
    return 'gut';
  },
  schritt: () => 'nichts',
  fertig: (a) => a.raus.every(Boolean),
};
