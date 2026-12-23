/**
 * Laden und Fehler im Clan.
 *
 * Bis zum 23.12.2026 sahen beide gleich aus: „…" und „Wird geladen…", und
 * zwar für immer — antwortete der Server mit 500, blieb die Seite genau so
 * stehen wie beim Warten, ohne Ausweg. Jetzt stehen beim Laden ruhige
 * Platzhalter, und ein Fehler sagt es und bietet den nächsten Versuch an.
 */

import { useEffect, useState } from 'react';

import { t } from '../i18n';

/**
 * Ab wann aus Warten ein Fehler wird.
 *
 * `api` bricht eine Anfrage nie von selbst ab: Hängt der Server, kommt weder
 * Antwort noch Fehler. Wer dann nur Platzhalter sieht, kann nichts tun.
 */
export const GEDULD_MS = 12_000;

/**
 * Wahr, sobald `laedt` länger als `GEDULD_MS` am Stück gilt.
 *
 * `versuch` zählt die Versuche: Ein Tipp auf „Erneut versuchen" fängt die Zeit
 * von vorn an, auch wenn `laedt` dabei durchgehend wahr bleibt. Kommt die
 * Antwort doch noch, fällt `laedt` und mit ihm der Fehler von selbst.
 */
export function useZuLange(laedt: boolean, versuch: number): boolean {
  const [abgelaufen, setAbgelaufen] = useState(false);
  useEffect(() => {
    setAbgelaufen(false);
    if (!laedt) return;
    const uhr = window.setTimeout(() => setAbgelaufen(true), GEDULD_MS);
    return () => window.clearTimeout(uhr);
  }, [laedt, versuch]);
  return laedt && abgelaufen;
}

/** Ein klarer Satz und der Knopf für den nächsten Versuch. */
export function ClanLadefehler({
  titel,
  text,
  onNochmal,
}: {
  titel: string;
  text?: string;
  onNochmal: () => void;
}): React.JSX.Element {
  return (
    <div className="hb-karte clan-ladefehler" role="alert">
      <strong>{titel}</strong>
      <span className="hb-klein">{text ?? t('clan.fehler.ladenText')}</span>
      <button type="button" className="hb-kn is-zweit" onClick={onNochmal}>
        {t('clan.erneut')}
      </button>
    </div>
  );
}

/** Zeilen in der Höhe echter Listeneinträge, damit beim Eintreffen nichts springt. */
export function PlatzhalterZeilen({ anzahl = 4 }: { anzahl?: number }): React.JSX.Element {
  return (
    <div className="clan-ph-zeilen" role="status" aria-label={t('clan.laden')}>
      {Array.from({ length: anzahl }, (_, i) => (
        <div className="hb-mg" key={i} aria-hidden="true">
          <i className="clan-ph is-bild" />
          <span className="hb-mg-name">
            <i className="clan-ph is-name" />
            <i className="clan-ph is-klein" />
          </span>
        </div>
      ))}
    </div>
  );
}
