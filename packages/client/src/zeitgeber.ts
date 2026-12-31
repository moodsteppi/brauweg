import { useLayoutEffect, useMemo, useRef } from 'react';

export interface Zeitgeber {
  /** Startet den Zeitgeber dieses Zwecks; ein noch laufender desselben Zwecks wird vorher gelöscht. */
  readonly starte: (zweck: string, ms: number, tun: () => void) => void;
  /** Löscht den Zeitgeber dieses Zwecks, falls einer läuft. */
  readonly halte: (zweck: string) => void;
}

/**
 * Zeitgeber, die mit ihrem Bildschirm enden — je Zweck höchstens einer.
 *
 * Ein nacktes `window.setTimeout` in einem Klick oder Rückruf feuert auch dann
 * noch, wenn der Bildschirm längst zu ist: Der Ton kommt nach dem Schließen,
 * und in der CI endete ein Lauf mit „window is not defined", weil React nach
 * dem Abbau der Testumgebung noch einen Zustand setzen sollte. Und bei zwei
 * schnellen Aktionen beendete die Uhr der ersten die Anzeige der zweiten.
 *
 * Nach dem Aushängen startet nichts mehr: Eine späte Serverantwort legte sonst
 * einen neuen Zeitgeber an, den niemand mehr abräumt.
 *
 * NICHT für etwas, das auch nach dem Verlassen geschehen muss — eine gespielte
 * Karte geht nach 170 ms an den Server, ob der Tisch noch steht oder nicht.
 *
 * `useLayoutEffect` und nicht `useEffect`: StrictMode hängt alles einmal aus
 * und wieder ein, und dabei laufen die Effekte der Kinder vor denen der Eltern.
 * Meldet ein Kind dort etwas nach oben (Kart: „Bühne geladen"), wäre `weg` mit
 * einem gewöhnlichen Effekt noch gesetzt und der Zeitgeber bliebe aus.
 */
export function useZeitgeber(): Zeitgeber {
  const offene = useRef(new Map<string, number>());
  const weg = useRef(false);

  useLayoutEffect(() => {
    const uhren = offene.current;
    weg.current = false;
    return () => {
      weg.current = true;
      for (const uhr of uhren.values()) window.clearTimeout(uhr);
      uhren.clear();
    };
  }, []);

  // Stabil, damit die beiden in Abhängigkeitslisten nichts neu auslösen.
  return useMemo(() => {
    const halte = (zweck: string): void => {
      window.clearTimeout(offene.current.get(zweck));
      offene.current.delete(zweck);
    };
    const starte = (zweck: string, ms: number, tun: () => void): void => {
      if (weg.current) return;
      halte(zweck);
      const uhr = window.setTimeout(() => {
        offene.current.delete(zweck);
        tun();
      }, ms);
      offene.current.set(zweck, uhr);
    };
    return { starte, halte };
  }, []);
}
