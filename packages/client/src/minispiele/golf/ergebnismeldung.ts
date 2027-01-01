/**
 * Das Ergebnis der Partie melden — und nachmelden, bis es angekommen ist.
 *
 * Bis zum 01.01.2027 ging die Meldung genau einmal hinaus. War die Leitung in
 * dem Moment weg, hob `useTable` sie nur sechs Sekunden auf, während der
 * Abstand zweier Verbindungsversuche bis auf fünfzehn wächst; auf einer toten
 * Leitung, die noch als offen gilt, verschwand sie ganz ohne Fehler. Meldete
 * so kein einziges Gerät (ein Mensch gegen Bots genügt), schloss der Server
 * die Partie nach sechs Minuten ohne Ergebnis, und niemand gewann.
 *
 * Ob die Meldung angekommen ist, sagt allein die Sicht (`meldungen`). Doppelt
 * senden schadet nicht: Das Modul nimmt je Sitz die erste.
 *
 * Eine Stelle für beide Bildschirme (screens/Golf.tsx, screens/GolfNeu.tsx).
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import type { TableConnection } from '../../useTable';
import { type Abschlussdaten, abschlussdaten } from './abschluss';
import type { Karte } from './karte';
import { type Partiezustand, pruefsumme } from './physik';
import type { GolfSicht } from './sicht';

/** Mindestabstand zwischen zwei Meldungen desselben Ergebnisses. */
export const NACHMELDE_MS = 3_000;

/** Steht für diesen Sitz die Meldung noch aus — und nähme der Server sie an? */
export function meldungFehlt(sicht: GolfSicht, sitz: number | null): boolean {
  if (sitz === null || sitz < 0 || sicht.ausgang !== null) return false;
  if (sicht.meldungen[sitz] !== undefined) return false;
  // Wer als ausgestiegen gilt, dessen Meldung weist das Modul ab; jede
  // Abweisung baut die Verbindung neu auf (`Golfnetz.abgewiesen`) und brächte
  // die nächste Sicht — das liefe im Kreis.
  return !sicht.ausstiege.some((a) => a.sitz === sitz);
}

export function useErgebnismeldung({
  tischId,
  tisch,
  partieKarten,
}: {
  tischId: string | null;
  tisch: Pick<TableConnection<GolfSicht>, 'view' | 'status' | 'send'>;
  /** Die Bahnen DER PARTIE (`Golfnetz.karten`), nicht der Katalog — siehe abschluss.ts. */
  partieKarten: () => readonly Karte[];
}): (zustand: Partiezustand) => Abschlussdaten {
  /**
   * Die fertige Aktion mit dem Tisch, zu dem sie gehört. Aufgehoben statt neu
   * gerechnet: Der Kern lebt weiter und wird nach einer Abweisung neu gebaut.
   */
  const [meldung, setMeldung] = useState<{ tisch: string; aktion: unknown } | null>(null);
  const zuletztRef = useRef(-Infinity);
  const gesehenRef = useRef<unknown>(null);
  const sendRef = useRef(tisch.send);
  sendRef.current = tisch.send;
  const kartenRef = useRef(partieKarten);
  kartenRef.current = partieKarten;

  const sende = useCallback((aktion: unknown): void => {
    zuletztRef.current = Date.now();
    sendRef.current(aktion);
  }, []);

  const { view, status } = tisch;
  const aktion = meldung !== null && meldung.tisch === tischId ? meldung.aktion : null;
  /*
   * Nur auf offener Leitung: Ohne Verbindung riefe jedes `send` sofort einen
   * neuen Verbindungsversuch hervor und hebelte dessen wachsende Wartezeit
   * aus. Steht sie wieder, schickt der Server ohnehin eine frische Sicht.
   */
  const aktiv =
    aktion !== null && status === 'open' && view !== null && meldungFehlt(view.view, view.seat);

  /*
   * Hängt mit Absicht an der Sicht-NACHRICHT: Nach dem Wiederverbinden kann
   * sie dieselbe Revision tragen wie die letzte. Dass jede Nachricht den
   * Timer neu stellt, schadet nicht — ist der Abstand um, sendet sie selbst.
   */
  useEffect(() => {
    if (!aktiv) return;
    if (gesehenRef.current !== view) {
      gesehenRef.current = view;
      if (Date.now() - zuletztRef.current >= NACHMELDE_MS) sende(aktion);
    }
    const uhr = window.setInterval(() => sende(aktion), NACHMELDE_MS);
    return () => window.clearInterval(uhr);
  }, [aktiv, aktion, view, sende]);

  return useCallback(
    (zustand: Partiezustand): Abschlussdaten => {
      const daten = abschlussdaten(zustand, kartenRef.current());
      const neu = {
        art: 'ergebnis',
        schlaege: daten.gesamt,
        pruef: pruefsumme(zustand.ergebnis),
        // Die Tafel selbst, für die Bestleistung je Bahn. Das Modul nimmt sie
        // nur, wenn sie zu `pruef` und zum Ausgang passt
        // (packages/game-golf/src/bestleistung.ts).
        jeLoch: daten.ergebnis,
        // Ob der Ball gefallen ist: Ein nicht eingelochtes Loch steht in der
        // Tafel als Schlaglimit + 1 und darf nie Bestleistung werden.
        eingelocht: (zustand.eingelochtJeLoch ?? []).map((reihe) => [...(reihe ?? [])]),
      };
      sende(neu);
      if (tischId !== null) setMeldung({ tisch: tischId, aktion: neu });
      return daten;
    },
    [tischId, sende],
  );
}
