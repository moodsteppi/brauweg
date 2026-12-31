import { useCallback, useEffect, useMemo, useState } from 'react';

import { api } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { zahl } from '../i18n/format';
import { useZeitgeber } from '../zeitgeber';
import { spiele } from '../klang';
import type { ManufakturAntwort } from './sicht';
import { type Leitung, NACHFRAGEN_MS, Steuerung } from './steuerung';

/**
 * Die Steuerung fuer einen Bildschirm: eine je geoeffneter Manufaktur, mit
 * Nachfragen alle 30 s und beim Zurueckkommen in die App. Meldungen (Muenzen,
 * Fehler, Offline, Umzug) landen als React-Zustand beim Bildschirm.
 */
export function useManufaktur(
  onGeaendert: () => void,
  /** Nur fuer Proben (proben/manufaktur): ein nachgestellter Server statt der echten API. */
  leitung?: Leitung,
): {
  steuerung: Steuerung;
  bereit: boolean;
  /** Es gibt keinen Stand, weil die Leitung fehlt. Den Satz dazu schreibt der Bildschirm. */
  ladefehler: boolean;
  nochmal: () => void;
  meldung: string | null;
  melde: (text: () => string) => void;
  offline: ManufakturAntwort['offline'];
  schliesseOffline: () => void;
  umgezogen: number | null;
  schliesseUmzug: () => void;
  /** Gerade renoviert: die neue Stufe (ab 5 im Palast ein Jubilaeum). */
  gefeiert: number | null;
  schliesseFeier: () => void;
} {
  // Gemerkt wird, WIE der Satz entsteht, nicht der fertige Satz: So steht eine
  // offene Meldung nach einem Sprachwechsel sofort in der neuen Sprache da.
  const [meldung, setMeldung] = useState<{ text: () => string } | null>(null);
  const [offline, setOffline] = useState<ManufakturAntwort['offline']>(null);
  const [umgezogen, setUmgezogen] = useState<number | null>(null);
  const [gefeiert, setGefeiert] = useState<number | null>(null);
  const [bereit, setBereit] = useState(false);
  const [ladefehler, setLadefehler] = useState(false);

  const { starte } = useZeitgeber();
  const melde = useCallback(
    (text: () => string) => {
      setMeldung({ text });
      starte('meldung', 2200, () => setMeldung(null));
    },
    [starte],
  );

  const steuerung = useMemo(
    () =>
      new Steuerung(
        leitung ?? { laden: () => api.manufaktur(), senden: (aktion, bei) => api.manufakturAktion(aktion, bei) },
        {
          muenzen: (anzahl) => {
            spiele('kauf');
            melde(() => tf('manufaktur.meilenstein', { n: zahl(anzahl) }));
            onGeaendert();
          },
          offline: setOffline,
          umzug: setUmgezogen,
          renoviert: setGefeiert,
          fehler: (schluessel) => {
            spiele('fehler');
            melde(() => t(schluessel ?? 'manufaktur.keineVerbindung'));
          },
        },
      ),
    // Eine Steuerung je Bildschirm; onGeaendert darf sich aendern, ohne den Stand zu verlieren.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const [versuch, setVersuch] = useState(0);

  useEffect(() => {
    let aus = false;
    const erst = (): void => {
      setLadefehler(false);
      // Fehler meldet die Steuerung selbst; hier zaehlt nur, ob ein Stand da ist.
      void steuerung.laden().then(() => {
        if (aus) return;
        if (steuerung.bereit()) setBereit(true);
        else setLadefehler(true);
      });
    };
    erst();
    const nachfragen = window.setInterval(() => void steuerung.laden(), NACHFRAGEN_MS);
    // Zurueck in der App: Der Stand ist alt, die Uhr lief weiter.
    const sichtbar = (): void => {
      if (document.visibilityState === 'visible') void steuerung.laden();
    };
    document.addEventListener('visibilitychange', sichtbar);
    return () => {
      aus = true;
      window.clearInterval(nachfragen);
      document.removeEventListener('visibilitychange', sichtbar);
    };
  }, [steuerung, versuch]);

  return {
    steuerung,
    bereit,
    ladefehler,
    nochmal: () => setVersuch((v) => v + 1),
    meldung: meldung?.text() ?? null,
    melde,
    offline,
    schliesseOffline: () => setOffline(null),
    umgezogen,
    schliesseUmzug: () => setUmgezogen(null),
    gefeiert,
    schliesseFeier: () => setGefeiert(null),
  };
}
