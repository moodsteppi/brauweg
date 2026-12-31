/**
 * Tanzen: nur zum Spaß, aber alle sehen es, auch das Alien. Wer losläuft, springt, gepackt wird oder etwas anfasst, hört damit auf.
 *
 * Wer tanzt, bewegt sich: Eine Schallwelle findet ihn (horchen.ts). Welche Figur es kann, ist reine Ansicht wie der ganze Skin: Den Knopf dafür
 * zeigt das Gerät nur dem Churro, und hier fragt niemand danach.
 *
 * Zum Tanz gehört ein Lied, und das spielt jedes Gerät selbst; hier steht nur, seit wann getanzt wird. Wer neben einem anderen anfängt, steigt in
 * dessen Tanz ein: So tanzen alle, die einander hören, zum selben Takt.
 *
 * Aktionen: { art: 'tanzen' }, wenn er frei auf seinen Beinen steht; noch einmal hört auf. Schreibt: Mensch.tanzt. Meldet: nichts, es steht in der Sicht.
 */
import type { Aktion, Kontext, Mensch, RegelteilFabrik, Welt } from './typen.js';
import { untenDrin } from './tunnel.js';
import { menschAnSitz } from './welt.js';

/** So weit (m) hört man das Lied eines Tanzenden: nebenan noch, am anderen Ende des Hauses nicht mehr. */
export const TANZWEITE = 30;

/** Seit wann er tanzt, wenn er jetzt anfängt: Der nächste in Hörweite gibt den Takt vor. */
function einsatz(welt: Welt, f: Mensch): number {
  let ab = welt.zeit, weit: number = TANZWEITE;
  for (const m of welt.menschen) {
    const d = m === f || m.tanzt === null ? Infinity : Math.hypot(m.x - f.x, m.y - f.y, m.z - f.z);
    if (d < weit) { weit = d; ab = m.tanzt!; }
  }
  return ab;
}

/** Kann er jetzt tanzen, oder tanzt er weiter? In einem Versteck ist kein Platz dafür, in den Gängen unter dem Boden schon. Das Gerät fragt dasselbe, bevor es den Knopf zeigt. */
export const kannTanzen = (f: Pick<Mensch, 'zustand' | 'amBoden' | 'tempo' | 'y'>, verdeckt: boolean): boolean => f.zustand === 'steht' && f.amBoden && f.tempo < 0.1 && (!verdeckt || untenDrin(f.y));

export const tanz: RegelteilFabrik = () => ({
  name: 'tanz',
  start(_k: Kontext): void {},
  schritt({ welt }: Kontext, _dt: number): void {
    for (const f of welt.menschen) if (f.tanzt !== null && (f.ort !== 'haus' || f.liegt > 0 || f.gang || f.schlupf || !kannTanzen(f, f.verdeckt))) f.tanzt = null;
  },
  handeln({ welt }: Kontext, sitz: number, aktion: Aktion): boolean {
    if (aktion.art !== 'tanzen') return false;
    const f = menschAnSitz(welt, sitz);
    if (!f || !kannTanzen(f, f.verdeckt)) return false;
    if (f.tanzt === null) f.winkel = aktion.winkel;
    f.tanzt = f.tanzt === null ? einsatz(welt, f) : null;
    return true;
  },
  sicht: () => null,
});
