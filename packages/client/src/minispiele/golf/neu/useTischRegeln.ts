/**
 * Der Regelsatz eines wartenden Tisches von „Golf neu": lesen, was gilt, und
 * als Gastgeber Kurs und Spielart umstellen.
 *
 * Wahrheit ist der Regelsatz des Tisches. Er wird neu geholt, sobald sich
 * der `regelstand` der Tischnachricht ändert — so sehen alle im Wartesaal,
 * was Sitz 0 eingestellt hat (dieselbe Mechanik wie `useTischBahnwahl` des
 * alten Golf).
 *
 * **Warum nicht `useTischBahnwahl`.** Das baut den Regelsatz aus einer
 * Bahnwahl zusammen und trägt als `variante` den NAMEN des Kurses ein, wie
 * ihn die alte Tischliste zeigte. Die neuen Kurse sind Spielarten: Ihr
 * Regelsatz kommt fertig aus dem Modul (`Spielart.config`), mit der KENNUNG
 * als `variante`. Der Gastgeber schickt hier deshalb den Regelsatz der
 * gewählten Spielart, unverändert bis auf die Spielart klassisch/Fun — der
 * Client baut keinen Regelsatz selbst zusammen.
 *
 * Ein Tipp wirkt sofort am eigenen Bild (`regelnRef`), nicht erst nach der
 * Runde über den Server: Sonst nähme ein zweiter Tipp kurz danach den alten
 * Stand als Grundlage und machte den ersten rückgängig.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../../../api';
import { type Golfmodus, modusAus } from '../modifikator';

/**
 * Der Regelsatz einer Spielart mit der gewählten Spielart klassisch/Fun.
 * Klassisch heißt: Feld weg, wie ein Regelsatz von vor dem Fun-Modus.
 */
export function regelnMitSpielart(config: Record<string, unknown>, modus: Golfmodus): Record<string, unknown> {
  const { modus: _alt, ...rest } = config;
  return modus === 'fun' ? { ...rest, modus: 'fun' } : rest;
}

export interface Tischregeln {
  /** Der Regelsatz des Tisches; `null`, solange er nicht geholt ist. */
  regeln: Record<string, unknown> | null;
  /** Der Kurs im Regelsatz, `null` ohne. */
  kurs: string | null;
  modus: Golfmodus;
  /** Sitz 0 stellt um: der fertige Regelsatz einer Spielart samt Spielart klassisch/Fun. */
  setze: (config: Record<string, unknown>) => void;
  setzeModus: (modus: Golfmodus) => void;
}

export function useTischRegeln({
  tischId,
  regelstand,
  setRules,
}: {
  tischId: string | null;
  regelstand: string | undefined;
  setRules: ((config: Record<string, unknown>) => void) | undefined;
}): Tischregeln {
  const [regeln, setRegeln] = useState<Record<string, unknown> | null>(null);
  const regelnRef = useRef(regeln);
  const setRulesRef = useRef(setRules);
  setRulesRef.current = setRules;

  useEffect(() => {
    regelnRef.current = null;
    setRegeln(null);
  }, [tischId]);

  useEffect(() => {
    if (tischId === null) return;
    let lebt = true;
    void Promise.resolve()
      .then(() => api.tableRules(tischId))
      .then((antwort) => {
        if (!lebt) return;
        const config = antwort?.config ?? {};
        regelnRef.current = config;
        setRegeln(config);
      })
      .catch(() => {
        /* Älterer Server oder kurz weg: Es bleibt, was angezeigt ist. */
      });
    return () => {
      lebt = false;
    };
  }, [tischId, regelstand]);

  const setze = useCallback((config: Record<string, unknown>): void => {
    regelnRef.current = config;
    setRegeln(config);
    setRulesRef.current?.(config);
  }, []);

  const setzeModus = useCallback(
    (modus: Golfmodus): void => {
      const bisher = regelnRef.current;
      // Ohne geholten Regelsatz nichts schicken: Ein leerer überstimmte den Kurs des Tisches.
      if (bisher === null || modusAus(bisher.modus) === modus) return;
      setze(regelnMitSpielart(bisher, modus));
    },
    [setze],
  );

  const kurs = typeof regeln?.kurs === 'string' ? regeln.kurs : null;
  return { regeln, kurs, modus: modusAus(regeln?.modus), setze, setzeModus };
}
