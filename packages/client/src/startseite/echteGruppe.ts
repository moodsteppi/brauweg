import { useCallback, useEffect, useRef, useState } from 'react';

import { gruppeApi, type GruppenAbruf } from '../api';
import { apiBase, inApp } from '../laufzeit';

/**
 * Die echte Gruppe vom Server (src/gruppe/dienst.ts) — im Takt abgefragt.
 *
 * `art` sagt, woran die Startseite ist:
 *   - `pruefe`: die erste Antwort steht noch aus,
 *   - `echt`:   der Server kennt die Gruppe — alles mit Freunden ist echt,
 *   - `probe`:  der Server kennt sie nicht (Hub-Probe ohne Server, älterer
 *               Server, Umfang ohne `startseite-gruppe`) — dann bleibt die
 *               Startseite bei ihren Beispiel-Freunden (lobby.ts).
 *
 * Das Nachfragen ist zugleich das Lebenszeichen, aus dem beim Server
 * „online“ entsteht; deshalb fragt die Seite auch, wenn sich nichts tut.
 */
export const TAKT_MS = 2000;

export interface EchteGruppe {
  readonly art: 'pruefe' | 'echt' | 'probe';
  readonly abruf: GruppenAbruf | null;
  /** Sofort neu fragen, z. B. nach einer eigenen Handlung. */
  readonly neu: () => void;
  /** Eine Antwort, die eine Handlung schon mitbringt, gleich übernehmen. */
  readonly setze: (abruf: GruppenAbruf) => void;
}

export function useEchteGruppe(aktiv: boolean): EchteGruppe {
  const [art, setArt] = useState<EchteGruppe['art']>(aktiv ? 'pruefe' : 'probe');
  const [abruf, setAbruf] = useState<GruppenAbruf | null>(null);
  const lebt = useRef(true);
  const zaehler = useRef(0);

  const frage = useCallback(async () => {
    const nr = ++zaehler.current;
    try {
      const antwort = await gruppeApi.abruf();
      // Eine überholte Antwort (eigene Handlung dazwischen) darf eine neuere nicht überschreiben.
      if (!lebt.current || nr !== zaehler.current) return;
      setAbruf(antwort);
      setArt('echt');
    } catch {
      if (!lebt.current || nr !== zaehler.current) return;
      // Nur der allererste Fehler entscheidet über die Probe; später ist es ein Netzaussetzer.
      setArt((alt) => (alt === 'pruefe' ? 'probe' : alt));
    }
  }, []);

  /*
   * Höchstens EINE Abfrage zur Zeit: Die nächste wird erst geplant, wenn die
   * vorige fertig ist (codex 29.11.2026, Befund 9). Mit festem Intervall
   * überholten sich bei langsamem Netz die Anfragen gegenseitig, und der
   * Zähler warf jede Antwort weg.
   */
  useEffect(() => {
    lebt.current = true;
    if (!aktiv) return;
    let uhr: number | undefined;
    const runde = async (): Promise<void> => {
      await frage();
      if (lebt.current) uhr = window.setTimeout(() => void runde(), TAKT_MS);
    };
    void runde();
    return () => {
      lebt.current = false;
      window.clearTimeout(uhr);
    };
  }, [aktiv, frage]);

  const setze = useCallback((a: GruppenAbruf) => {
    zaehler.current += 1;
    setAbruf(a);
    setArt('echt');
  }, []);

  return { art, abruf, neu: () => void frage(), setze };
}

/** Den Code aus einem Einladungslink (`?gruppe=K7P2Q`) einmal lesen und aus der Adresse nehmen. */
export function codeAusLink(): string | null {
  try {
    const url = new URL(window.location.href);
    const code = url.searchParams.get('gruppe');
    if (!code) return null;
    url.searchParams.delete('gruppe');
    window.history.replaceState(null, '', url.toString());
    return code;
  } catch {
    return null;
  }
}

/**
 * Der Link, mit dem jemand ohne Freundschaft in die Gruppe kommt.
 *
 * In den Apps ist `location.origin` keine oeffentliche Adresse (iOS
 * `brauweg://app`, Android `https://appassets.androidplatform.net`). Dort steht
 * der Server unter `apiBase`, und der liefert auch den Web-Client aus
 * (dasselbe wie `einladungsLink` der Partykiste und `beitrittsLink` der
 * Tafelrunde).
 */
export function linkFuer(code: string): string {
  const basis = inApp && apiBase ? apiBase : window.location.origin;
  return `${basis}/?gruppe=${encodeURIComponent(code)}`;
}
