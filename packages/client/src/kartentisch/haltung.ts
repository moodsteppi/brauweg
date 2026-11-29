import { useEffect, useRef, useState } from 'react';

import type { Haltung } from './pinguine';

/** Was an einem Sitz gerade passiert — alles aus der Sicht abgelesen. */
export interface SitzSignal {
  /** Wie oft dieser Sitz schon etwas angesagt hat (Vorbehalt, Re, Absage …). */
  readonly ansagen: number;
  /** Gewonnene Stiche in dieser Runde. */
  readonly stiche: number;
  /** Laufender Zuruf oder null. */
  readonly zuruf: string | null;
  /** Hat diese Runde gewonnen (Rundenende). */
  readonly sieger: boolean;
}

export interface SitzHaltung {
  readonly haltung: Haltung;
  /** Wechselt bei jedem neuen Anlass, damit dieselbe Haltung neu startet. */
  readonly anlass: number;
}

const STAND: SitzHaltung = { haltung: 'stand', anlass: 0 };

/**
 * Haltung je Sitz aus der Veränderung der Signale.
 *
 * Reagiert wird nur auf ZUWACHS: Wer mitten in der Runde beitritt, sieht
 * keine vier Pinguine gleichzeitig für alte Ansagen den Daumen heben — der
 * erste Blick merkt sich nur den Stand (wie die Zurufe in `Table.tsx`).
 *
 * Vorrang: Sieg vor Ansage vor Zuruf vor Stich. Ein Sieger jubelt, bis das
 * Signal fällt (neue Runde); alles andere läuft einmal und endet im Stand.
 */
export function useSitzHaltungen(signale: ReadonlyMap<number, SitzSignal>): ReadonlyMap<number, SitzHaltung> {
  const vorher = useRef<Map<number, SitzSignal> | null>(null);
  const [haltungen, setHaltungen] = useState<Map<number, SitzHaltung>>(new Map());
  const zaehler = useRef(0);

  // Am Schlüssel hängen, nicht am Objekt (CLAUDE.md: React-Effekte an einen
  // Schlüssel hängen) — die Map entsteht bei jedem Neuzeichnen neu.
  const schluessel = [...signale.entries()]
    .map(([sitz, s]) => `${sitz}:${s.ansagen}:${s.stiche}:${s.zuruf ?? ''}:${s.sieger ? 1 : 0}`)
    .join('|');

  useEffect(() => {
    const alt = vorher.current;
    vorher.current = new Map(signale);
    if (alt === null) return;
    const neu = new Map<number, SitzHaltung>();
    let geaendert = false;
    for (const [sitz, s] of signale) {
      const a = alt.get(sitz);
      let haltung: Haltung | null = null;
      if (s.sieger && !a?.sieger) haltung = 'jubeln';
      else if (a && s.ansagen > a.ansagen) haltung = 'daumen';
      else if (s.zuruf && s.zuruf !== a?.zuruf) haltung = 'winken';
      else if (a && s.stiche > a.stiche) haltung = 'lachen';
      else if (!s.sieger && a?.sieger) haltung = 'stand';
      if (haltung) {
        zaehler.current += 1;
        neu.set(sitz, { haltung, anlass: zaehler.current });
        geaendert = true;
      }
    }
    if (geaendert) setHaltungen((h) => new Map([...h, ...neu]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schluessel]);

  return haltungen;
}

export function haltungVon(haltungen: ReadonlyMap<number, SitzHaltung>, sitz: number): SitzHaltung {
  return haltungen.get(sitz) ?? STAND;
}
