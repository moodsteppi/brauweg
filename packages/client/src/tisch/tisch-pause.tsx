import { useState } from 'react';

import { ApiError, api } from '../api';
import { t } from '../i18n';

/**
 * Pausieren und Fortsetzen am Clantisch, gemeinsam für Doppelkopf, Skat und
 * Zauberer.
 *
 * Bis zum 24.12.2026 stand das dreimal in den Tischen und verschluckte jeden
 * Fehler: Der Knopf wurde kurz grau und wieder normal. Wer das Handy danach
 * weglegte, spielte weiter, und die Zugzeit lief.
 */
export function useTischPause(
  tableId: string,
  table: { readonly paused: boolean } | null,
): {
  /** Eine Anfrage ist unterwegs. */
  readonly laeuft: boolean;
  /** Schlüssel für `t()`, kein fertiger Text. */
  readonly fehler: string | null;
  readonly umschalten: () => void;
} {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<{ stand: string; schluessel: string } | null>(null);

  // Der Fehler gehört zu dem Pausenstand, in dem getippt wurde. Damit fällt
  // auch die späte Absage weg, die erst nach dem Wechsel eintrifft (Antwort
  // verloren, der Server hat aber längst pausiert). Verworfen statt nur
  // ausgeblendet: Sonst stünde der Text beim nächsten Wechsel wieder da.
  const stand = `${tableId}|${table?.paused ?? ''}`;
  if (fehler !== null && fehler.stand !== stand) setFehler(null);

  const umschalten = (): void => {
    if (!table || laeuft) return;
    setLaeuft(true);
    setFehler(null);
    const pausiert = table.paused;
    void (pausiert ? api.resumeTable(tableId) : api.pauseTable(tableId))
      .catch((err: unknown) =>
        setFehler({
          stand,
          // Der Satz bleibt stehen, auch wenn die Leitung längst wieder da ist: Er sagt, was nicht
          // geklappt hat, und nicht „Keine Verbindung“.
          schluessel: err instanceof ApiError ? err.messageKey : pausiert ? 'tisch.pause.fortsetzenFehler' : 'tisch.pause.pausierenFehler',
        }),
      )
      .finally(() => setLaeuft(false));
  };

  return { laeuft, fehler: fehler?.stand === stand ? fehler.schluessel : null, umschalten };
}

/**
 * Die Fehlerzeile am Tisch: Absage der Pause und abgelehnter Zug.
 *
 * Beide nebeneinander, denn eine stehende Pausen-Absage darf einen danach
 * abgelehnten Zug nicht verdecken.
 */
export function TischFehlerzeile({ schluessel }: { schluessel: readonly (string | null)[] }): React.JSX.Element | null {
  const texte = schluessel.flatMap((s) => (s ? [t(s)] : []));
  return texte.length > 0 ? <p className="doko-error doko-error--tisch">{texte.join(' ')}</p> : null;
}
