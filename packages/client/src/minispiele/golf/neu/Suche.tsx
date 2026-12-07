/**
 * Die Mitspielersuche von „Golf neu": nur die Restzeit und ein neutraler Satz.
 *
 * Bis zum 06.12.2026 standen hier die Wartenden mit Gesicht, „N Spieler
 * gefunden" und „Freie Plätze übernehmen Bots". Robin: Wer sah, dass er
 * allein sucht und gleich gegen Bots spielt, ist gegangen — die Auffüller
 * tragen aber Namen und sollen wie Mitspieler wirken. Deshalb zeigt keine
 * Suche mehr, wie viele da sind oder dass Bots kommen. Die Felder
 * `wartende` und `suchende` bleiben im Typ, weil die Aufrufer sie liefern.
 *
 * `Gesicht` bleibt exportiert, andere Bildschirme zeigen damit Spieler.
 *
 * Ohne Bild steht ein Anfangsbuchstabe auf einem Farbkreis statt eines
 * `<img>` — ein leerer Kasten sähe nach Fehler aus (CLAUDE.md).
 */

import { useState } from 'react';

import { t } from '../../../i18n';
import { SpielRahmen } from '../../../screens/SpielEinstieg';
import { AKZENT } from './Einstieg';
import stil from './neu.module.css';

export interface Wartender {
  id: string;
  name: string;
  bildUrl: string | null;
}

/** Ein Profilbild, das beim Ausfall auf den Anfangsbuchstaben zurückfällt. */
export function Gesicht({ name, bildUrl }: { name: string; bildUrl: string | null }): React.JSX.Element {
  const [kaputt, setKaputt] = useState<string | null>(null);
  if (bildUrl && bildUrl !== kaputt) {
    return <img className={stil.gesicht} src={bildUrl} alt="" draggable={false} onError={() => setKaputt(bildUrl)} />;
  }
  return (
    <span className={stil.gesicht} data-ersatz="" aria-hidden="true">
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

export function SucheSeite({
  unter,
  onAbbrechen,
}: {
  restMs: number;
  wartende: readonly Wartender[];
  /** Die alte Zahl — gilt, wenn ein Server ohne `wartende` antwortet. */
  suchende: number;
  /** Worin gesucht wird („Golf · Burghof"). */
  unter?: string;
  onAbbrechen: () => void;
}): React.JSX.Element {
  return (
    <SpielRahmen
      gameId="golf"
      titel={t('einstieg.suche.titel')}
      unter={unter}
      akzent={AKZENT}
      onBack={onAbbrechen}
      zurueckText={t('einstieg.suche.abbrechen')}
      fuss={
        <button type="button" className="hb-kn is-blau is-breit" onClick={onAbbrechen}>
          {t('einstieg.suche.abbrechen')}
        </button>
      }
    >
      <div className={stil.suche} data-suche="golf">
        {/* Geschätzt statt heruntergezählt (Robin, 06.12.2026): Die Suche endet nach 10–20 s, gezeigt werden „~30 s“ — eine Schätzung, kein Wecker. */}
        <p className={stil.countdown} aria-label={t('einstieg.suche.schaetzungLang')}>
          {t('einstieg.suche.schaetzung')}
        </p>
        <p className="spe-text" aria-live="polite">
          {t('einstieg.suche.laeuft')}
        </p>
      </div>
    </SpielRahmen>
  );
}
