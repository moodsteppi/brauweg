/**
 * Was der große Knopf gerade tut. Er sagt es immer selbst, und wo nichts zu tun ist, gibt es ihn nicht.
 *
 * Was ein Druck bewirkt, sagt der Kern: wirkungVonTun() rechnet mit denselben Prüfungen, nach denen er danach handelt. Hier wird
 * ihm nur die Sicht zurechtgelegt und aus der Antwort eine Beschriftung. Dazu kommt, wer gerade gar nicht drücken kann.
 * tun.test.ts vergleicht die Beschriftung mit echten Runden.
 */
import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { tippenOffen, wirkungVonTun, type TunLage } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { DurchgangArt, GlasSicht, MenschSicht, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

export type TatArt =
  | 'zappeln' | 'helfen' | 'befreien'
  /** Ein Ausgang klemmt und muss aufgedrückt werden. */
  | 'druecken'
  /** Hindurch; jeder Durchgang hat sein eigenes Wort und Bild. */
  | DurchgangArt
  /** Hier geht gerade nichts: kein Knopf. */
  | 'benommen' | 'warten' | 'unterwegs' | 'nichts';
export interface Tat {
  art: TatArt;
  /** Wie weit es ist, 0 bis 1; null = es dauert nicht. */
  stand: number | null;
  /** Ist schon im Gang. Ein Druck genügt, danach muss man nur stehen bleiben. */
  laeuft: boolean;
}

const tat = (art: TatArt, stand: number | null = null, laeuft = false): Tat => ({ art, stand, laeuft });
/** Jetzt zählt nur schnelles Tippen, und der Sprungknopf tippt mit. */
export const istTippen = (art: TatArt): boolean => art === 'zappeln' || art === 'helfen';
const OHNE_KNOPF: ReadonlySet<TatArt> = new Set(['benommen', 'warten', 'unterwegs', 'nichts']);
export const hatKnopf = (art: TatArt): boolean => !OHNE_KNOPF.has(art);

export const inDerHand = (sicht: Sicht, id: number): boolean => sicht.alien.traegt?.id === id;

/** Tippen von innen zählt nur, solange draußen jemand das Glas anhebt und der Vorteil nicht verbraucht ist. */
const tippenZaehlt = (sicht: Sicht, glas: GlasSicht): boolean =>
  glas.fortschritt > 0 && tippenOffen(glas.insassen.map((id) => sicht.menschen.find((m) => m.id === id)?.zappeln ?? 0)) > 0;

const ringsum = (sicht: Sicht, ich: MenschSicht): TunLage => ({
  figur: ich,
  glaeser: sicht.glaeser.map((g) => ({ nr: g.nr, x: g.x, z: g.z, befreibar: g.insassen.length > 0 })),
  durchgaenge: sicht.durchgaenge,
});

export function wasTutTun(sicht: Sicht, ich: MenschSicht): Tat {
  if (inDerHand(sicht, ich.id) || ich.zustand === 'zappelt') return tat('zappeln');
  if (ich.imGlas !== null) {
    const glas = sicht.glaeser.find((g) => g.nr === ich.imGlas);
    return glas && tippenZaehlt(sicht, glas) ? tat('helfen', glas.fortschritt) : tat('warten');
  }
  if (ich.gang !== null) return tat('unterwegs');
  if (ich.zustand === 'benommen') return tat('benommen');

  const wirkung = wirkungVonTun(ringsum(sicht, ich));
  if (!wirkung) return tat('nichts');
  switch (wirkung.art) {
    case 'befreien': return tat('befreien', sicht.glaeser.find((g) => g.nr === wirkung.nr)?.fortschritt ?? 0, ich.zustand === 'befreit');
    case 'aufdruecken': return tat('druecken', sicht.durchgaenge[wirkung.nr]?.fortschritt ?? 0, ich.zustand === 'drueckt');
    case 'hindurch': return tat(DURCHGAENGE[wirkung.nr]!.art);
  }
}
