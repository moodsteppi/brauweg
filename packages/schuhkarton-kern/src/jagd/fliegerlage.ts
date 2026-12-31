/**
 * Der Weg durch die Luft: was gerade geht, für Kern, Gerät und Bots. Gehandelt wird in flieger.ts.
 */
import { istWildweg, umkehrbar } from './arena.js';
import { imWildgarten } from './wildgarten.js';
import { DECKENRING, FLUGZEUGPLATZ, KANONENPLATZ } from './fliegerplatz.js';
import type { DurchgangSicht, Fliegerstand, Lauffigur, Punkt, Punkt3 } from './typen.js';
import { DURCHGANG, FLIEGER, FLUG, SEIL } from './werte.js';

const EPS = 1e-9;
const weit = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

/** An dieser Stelle in `entkommen.tor`: nicht durch ein Tor, sondern im Papierflugzeug darüber hinweg oder auf einem der drei Wege aus dem Wildgarten. */
export const DARUEBER = -1;

/** Steht oben ein Papierflugzeug bereit? */
/** Kommt man durch das Rolltor? Erst muss das Loch darin sein, und dann darf es nicht mit Kaugummi verstopft sein. */
export const lochFrei = ({ loch, gummi }: Pick<Fliegerstand, 'loch' | 'gummi'>): boolean => loch !== null && gummi === null;
export const flugzeugDa = ({ flugzeug }: Pick<Fliegerstand, 'flugzeug'>, zeit: number): boolean => zeit >= flugzeug - EPS;

/** Was ein Druck auf den großen Knopf hier bewirkt: an die Kanone, ans Seil, ins Flugzeug. `da`: Es steht eines bereit. `gummi`: Gezielt wird auf das verstopfte Loch. */
export type Fliegerwirkung = { art: 'zielen'; gummi?: true } | { art: 'hangeln' } | { art: 'abheben' };
export interface Fliegerlage extends Pick<Fliegerstand, 'seil' | 'gummi' | 'loch'> { da: boolean }
export function wirkungAmFlieger(f: Punkt3 & { amBoden: boolean }, { seil, gummi, da }: Fliegerlage, kaefig: DurchgangSicht['zustand'] | undefined): Fliegerwirkung | null {
  if (!f.amBoden) return null;
  const anDerKanone = kaefig === 'offen' && Math.abs(f.y) < 0.3 && weit(f, KANONENPLATZ) <= DURCHGANG.reichweite + EPS;
  if (seil === null) return anDerKanone ? { art: 'zielen' } : null;
  // Hängt das Seil schon, ist die Kanone nur noch für den Kaugummi da. Beides liegt dicht beisammen: Es zählt, was näher ist.
  if (gummi !== null && anDerKanone && weit(f, KANONENPLATZ) <= weit(f, DECKENRING)) return { art: 'zielen', gummi: true };
  if (Math.abs(f.y) < 0.3) return weit(f, DECKENRING) <= FLIEGER.reichweite + EPS ? { art: 'hangeln' } : null;
  return da && Math.abs(f.y - FLUGZEUGPLATZ.y) < 0.3 && weit(f, FLUGZEUGPLATZ) <= FLIEGER.reichweite + 0.4 + EPS ? { art: 'abheben' } : null;
}
export const lageVon = (s: Fliegerstand, zeit: number): Fliegerlage => ({ seil: s.seil, gummi: s.gummi, loch: s.loch, da: flugzeugDa(s, zeit) });

/** Zu hoch für Griff, Faust und Wurf: oben am Seil, auf den Brettern unter dem Dach, im Flug, solange er hoch ist. Im Steigrohr kommt sie auch unten nicht an ihn heran, und wer schon auf Eichhörnchen, Mäher oder Boot sitzt, ist ihr entwischt. Im Wildgarten reicht sie bis hinauf auf den Ast: Sonst säße dort jemand bis zum Schluss. */
export function ausserReichweite(f: Pick<Lauffigur, 'x' | 'y' | 'z' | 'luftweg' | 'gang' | 'ritt'>): boolean {
  // Die Kreatur ist sein Haustier: Nach der langt es bis unter die Decke, und nach dem, der darauf sitzt, auch.
  if (f.ritt) return false;
  if (f.gang && (umkehrbar(f.gang.nr) || istWildweg(f.gang.nr))) return true;
  if (imWildgarten(f)) return false;
  const { luftweg } = f;
  return f.y > (luftweg?.art === 'flug' ? FLUG.greifbar : luftweg?.art === 'seil' ? SEIL.greifbar : FLIEGER.hoch);
}
