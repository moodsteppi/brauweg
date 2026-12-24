/** Was die Oberfläche des ersten Schuhkarton von einer Sicht braucht. Die Fangjagd hat ihre eigene Lage (jagd/oberflaeche/lage.ts). */
import type { Ergebnis, MenschId, Phase, Rolle, Sicht, Tag, WunschArt, Zimmer } from '@brauweg/schuhkarton-kern/typen';

import { eigeneFigur, festgehalten } from '../../vorhersage';

export interface Kopf {
  phase: Phase;
  tag: Tag;
  /** Ganze Sekunden bis zum Ende der Phase. */
  rest: number;
  rolle: Rolle;
  mensch: MenschId | null;
  zimmer: Zimmer;
  herzen: number;
  brauchtHerzen: number;
  gewaehlt: WunschArt[];
  erfuellt: boolean[];
  /** Nur beim Alien: Regal offen, übrige Prüfungen. */
  regalOffen: boolean;
  pruefungenRest: number;
  blind: boolean;
  /** Das Alien hält die eigene Figur fest. */
  fest: boolean;
  entkommen: number;
  muessenEntkommen: number;
  ergebnis: Ergebnis | null;
}

export function kopfAus(s: Sicht): Kopf {
  return {
    phase: s.uhr.phase, tag: s.uhr.tag, rest: Math.max(0, Math.ceil(s.uhr.rest - 1e-6)),
    rolle: s.ich.rolle, mensch: s.ich.mensch, zimmer: s.zimmer, herzen: s.herzen, brauchtHerzen: s.brauchtHerzen,
    gewaehlt: s.wuensche.gewaehlt, erfuellt: s.wuensche.erfuellt,
    regalOffen: s.alien.eigen?.regal.offen ?? false, pruefungenRest: s.alien.eigen?.pruefungenRest ?? 0,
    blind: s.blind, fest: festgehalten(eigeneFigur(s)),
    entkommen: s.entkommen, muessenEntkommen: s.muessenEntkommen, ergebnis: s.ergebnis,
  };
}
