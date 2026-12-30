import { useCallback, useEffect, useRef, useState } from 'react';

import { api, type NewsAnzeige } from '../api';

/**
 * Welche News jetzt auf dem Start liegt (30.12.2026).
 *
 * Gefragt wird beim Öffnen des Hubs — also nach dem Anmelden, beim Laden der
 * Seite und beim Zurückkommen aus einem Spiel — und wenn die App nach einer
 * Weile wieder nach vorn kommt: Auf dem Handy läuft sie tagelang weiter, ohne
 * je neu zu laden.
 */

const FRISCH_MS = 10 * 60 * 1000;

/**
 * Was in diesem Seitenaufruf schon geschlossen wurde. Der Server merkt es sich
 * je Konto; hier steht es noch einmal, damit ein verlorener Aufruf (Funkloch)
 * nicht dasselbe Fenster zurückbringt, sobald der Start neu gebaut wird.
 */
const geschlossen = new Set<string>();

/** Nur für die Tests: ein neuer Seitenaufruf. */
export function newsVergessen(): void {
  geschlossen.clear();
}

export function useNews({
  aufStart,
  belegt,
}: {
  aufStart: boolean;
  /** Etwas anderes ist offen oder wird gleich gefragt — News warten immer. */
  belegt: boolean;
}): { offen: NewsAnzeige | null; schliessen: (geklickt: boolean) => void } {
  const [liste, setListe] = useState<NewsAnzeige[]>([]);
  const geholt = useRef(0);

  const holen = useCallback((): void => {
    geholt.current = Date.now();
    // Ohne Netz oder an einem Server von vor dem Update gibt es keine News, und
    // das ist kein Fehler, von dem jemand wissen müsste.
    void api
      .news()
      .then(({ news }) => setListe(news.filter((n) => !geschlossen.has(n.id))))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    holen();
    const sichtbar = (): void => {
      if (document.visibilityState === 'visible' && Date.now() - geholt.current > FRISCH_MS) holen();
    };
    document.addEventListener('visibilitychange', sichtbar);
    return () => document.removeEventListener('visibilitychange', sichtbar);
  }, [holen]);

  const offen = aufStart && !belegt ? (liste[0] ?? null) : null;

  const schliessen = (geklickt: boolean): void => {
    if (!offen) return;
    geschlossen.add(offen.id);
    setListe((alt) => alt.filter((n) => n.id !== offen.id));
    void api.newsGesehen(offen.id, geklickt).catch(() => undefined);
  };

  return { offen, schliessen };
}
