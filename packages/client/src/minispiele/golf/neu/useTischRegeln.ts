/**
 * Der Regelsatz eines wartenden Tisches von „Golf neu": lesen, welcher Kurs
 * gilt, und als Gastgeber einen anderen einstellen.
 *
 * Wahrheit ist der Regelsatz des Tisches. Er wird neu geholt, sobald sich
 * der `regelstand` der Tischnachricht ändert — so sehen alle im Wartesaal,
 * was Sitz 0 eingestellt hat (dieselbe Mechanik wie `useTischBahnwahl` des
 * alten Golf).
 *
 * **Warum nicht `useTischBahnwahl`.** Das baut den Regelsatz aus einer
 * Bahnwahl zusammen und trägt als `variante` den NAMEN des Kurses ein, wie
 * ihn die alte Tischliste zeigte. Die neuen Kurse sind Spielarten: Ihr
 * Regelsatz kommt fertig aus dem Modul (`Spielart.config` — Kurs, Bahnsatz,
 * Fun-Modus, Kennung als `variante`). Der Gastgeber schickt hier deshalb den
 * Regelsatz der gewählten Spielart UNVERÄNDERT; der Client baut keinen
 * Regelsatz selbst zusammen (CLAUDE.md, „Der Regelsatz").
 *
 * Ein Tipp wirkt sofort am eigenen Bild, nicht erst nach der Runde über den
 * Server — sonst sähe der Gastgeber kurz den alten Kurs wieder aufleuchten.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { api } from '../../../api';

export interface Tischregeln {
  /** Der Regelsatz des Tisches; `null`, solange er nicht geholt ist. */
  regeln: Record<string, unknown> | null;
  /** Der Kurs im Regelsatz, `null` ohne. */
  kurs: string | null;
  /** Sitz 0 stellt um: der fertige Regelsatz einer Spielart. */
  setze: (config: Record<string, unknown>) => void;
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
  const setRulesRef = useRef(setRules);
  setRulesRef.current = setRules;

  useEffect(() => {
    setRegeln(null);
  }, [tischId]);

  // Am Schlüssel aus Tisch und Regelstand, nicht an der Tischnachricht (CLAUDE.md).
  useEffect(() => {
    if (tischId === null) return;
    let lebt = true;
    void Promise.resolve()
      .then(() => api.tableRules(tischId))
      .then((antwort) => {
        if (lebt) setRegeln(antwort?.config ?? {});
      })
      .catch(() => {
        /* Älterer Server oder kurz weg: Es bleibt, was angezeigt ist. */
      });
    return () => {
      lebt = false;
    };
  }, [tischId, regelstand]);

  const setze = useCallback((config: Record<string, unknown>): void => {
    setRegeln(config);
    setRulesRef.current?.(config);
  }, []);

  const kurs = typeof regeln?.kurs === 'string' ? regeln.kurs : null;
  return { regeln, kurs, setze };
}
