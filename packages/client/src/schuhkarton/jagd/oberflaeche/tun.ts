/**
 * Was der große Knopf gerade tut. Er sagt es immer selbst, und wo nichts zu tun ist, gibt es ihn nicht.
 *
 * Was ein Druck bewirkt, sagt der Kern: wirkungVonTun() rechnet mit denselben Prüfungen, nach denen er danach handelt. Hier wird
 * ihm nur die Sicht zurechtgelegt und aus der Antwort eine Beschriftung. Dazu kommt, wer gerade gar nicht drücken kann.
 * tun.test.ts vergleicht die Beschriftung mit echten Runden.
 */
import { DURCHGAENGE, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { alleSchluessel, hatWerkzeug, streicheAus, vorDurchgang, werkzeugFuer, wirkungVonTun, type TunLage } from '@brauweg/schuhkarton-kern/jagd/tun';
import { untenDrin } from '@brauweg/schuhkarton-kern/jagd/tunnel';
import type { DurchgangArt, MenschSicht, Sicht, SpielArt, WerkzeugArt } from '@brauweg/schuhkarton-kern/jagd/typen';

export type TatArt =
  | 'zappeln'
  /** Ein Kästchen oder ein Ausgang mit Schlössern. */
  | 'knacken'
  /** Hindurch; jeder Durchgang hat sein eigenes Wort und Bild. */
  | DurchgangArt
  /** Unter einem Loch: wieder hinauf. */
  | 'hinauf'
  /** An der Hecke: mit den Armen nachhelfen. */
  | 'ziehen'
  /** Streiche, die das Alien ärgern: Lichtschalter, Tellerregal, Wasserhahn. */
  | 'licht' | 'klirren' | 'hahn'
  /** Hier geht gerade nichts: kein Knopf. */
  | 'unterwegs' | 'nichts';
export interface Tat {
  art: TatArt;
  /** Wie weit es ist, 0 bis 1; null = es dauert nicht. */
  stand: number | null;
  /** Ist schon im Gang: Dann liegt das Knackspiel über dem Knopf. */
  laeuft: boolean;
}

const tat = (art: TatArt, stand: number | null = null, laeuft = false): Tat => ({ art, stand, laeuft });
/** Jetzt zählt nur schnelles Tippen, und der Sprungknopf tippt mit. */
export const istTippen = (art: TatArt): boolean => art === 'zappeln';
const OHNE_KNOPF: ReadonlySet<TatArt> = new Set(['unterwegs', 'nichts']);
export const hatKnopf = (art: TatArt): boolean => !OHNE_KNOPF.has(art);

export const inDerHand = (sicht: Sicht, id: number): boolean => sicht.alien.traegt?.id === id;

const ringsum = (sicht: Sicht, ich: MenschSicht): TunLage => ({
  figur: ich,
  kaesten: sicht.kaesten,
  durchgaenge: sicht.durchgaenge,
  schluessel: sicht.schluessel,
  werkzeuge: sicht.werkzeuge,
  streiche: streicheAus(sicht),
});
const STREICHTAT: Partial<Record<SpielArt, TatArt>> = { schalter: 'licht', teller: 'klirren', rohr: 'hahn' };
/** Wie weit es an diesen Schlössern insgesamt ist. */
const riegelStand = ({ riegel, auf, fortschritt }: { riegel: number; auf: number; fortschritt: number }): number => Math.min(1, (auf + fortschritt) / Math.max(1, riegel));

/**
 * Steht vor einem Ausgang, für den noch etwas fehlt: erst das Werkzeug, denn das muss jemand finden, dann die Schlüssel. Dort gibt es
 * keinen Knopf, und das soll niemand für einen Fehler halten.
 */
export function wasFehlt(sicht: Sicht, ich: MenschSicht): WerkzeugArt | 'schluessel' | null {
  const vor = ich.gang === null ? vorDurchgang(ich) : null;
  if (!vor || sicht.durchgaenge[vor.nr]?.zustand !== 'verriegelt') return null;
  if (!hatWerkzeug(sicht.werkzeuge, vor.nr)) return werkzeugFuer(vor.nr);
  return alleSchluessel(sicht.schluessel) ? null : 'schluessel';
}

export function wasTutTun(sicht: Sicht, ich: MenschSicht): Tat {
  if (inDerHand(sicht, ich.id) || ich.zustand === 'zappelt') return tat('zappeln');
  // Durch die Luft geflogen und noch nicht wieder auf den Beinen, oder mitten im Satz ins Versteck: Das ist auch ein Weg, auf dem kein Knopf etwas bewirkt.
  if (ich.gang !== null || ich.zustand === 'geworfen' || ich.zustand === 'schluepft') return tat('unterwegs');

  if (ich.zustand === 'klettert') return tat('ziehen');
  const wirkung = wirkungVonTun(ringsum(sicht, ich));
  if (!wirkung) return tat('nichts');
  switch (wirkung.art) {
    case 'kasten': return tat('knacken', riegelStand(sicht.kaesten[wirkung.nr]!), ich.zustand === 'knackt');
    case 'knacken': return tat('knacken', riegelStand(sicht.durchgaenge[wirkung.nr]!), ich.zustand === 'knackt');
    case 'streich': return tat(STREICHTAT[STREICHE[wirkung.nr]!.spiel]!);
    case 'hindurch': return tat(untenDrin(ich.y) ? 'hinauf' : DURCHGAENGE[wirkung.nr]!.art);
  }
}
