/**
 * Die Schnellsuche: nur die Restzeit und ein neutraler Satz.
 *
 * Bis zum 06.12.2026 liefen hier die Wartenden mit Gesicht ein, dazu „N
 * Spieler da" und „Wer bis zum Ende fehlt, wird durch Bots ersetzt". Robin:
 * Wer sah, dass er allein sucht und gleich gegen Bots spielt, ist gegangen —
 * die Auffueller tragen Namen und sollen wie Mitspieler wirken. Die Felder
 * `wartende` und `suchende` bleiben im Typ, weil die Aufrufer sie liefern.
 * `Gesicht` bleibt exportiert, andere Teile zeigen damit Spieler.
 *
 * Ohne Bild steht ein Anfangsbuchstabe auf einem Farbkreis statt eines
 * `<img>` — ein leerer Kasten saehe nach Fehler aus (CLAUDE.md).
 */

import { useState } from 'react';

import { t } from '../../../i18n';
import { tz } from '../text';
import stil from './neu.module.css';
import { Seite } from './Seite';

export interface Wartender {
  id: string;
  name: string;
  bildUrl: string | null;
}

/** Ein Bild, das beim Ausfall auf den Buchstaben zurueckfaellt. */
export function Gesicht({ name, bildUrl, klasse }: { name: string; bildUrl: string | null; klasse?: string }): React.JSX.Element {
  const [kaputt, setKaputt] = useState<string | null>(null);
  if (bildUrl && bildUrl !== kaputt) {
    return (
      <img className={`${stil.gesicht} ${klasse ?? ''}`.trim()} src={bildUrl} alt="" onError={() => setKaputt(bildUrl)} />
    );
  }
  return (
    <span className={`${stil.gesicht} ${klasse ?? ''}`.trim()} data-ersatz="" aria-hidden="true">
      {(name.trim()[0] ?? '?').toUpperCase()}
    </span>
  );
}

export function SucheSeite({
  onAbbrechen,
}: {
  sekunden: number;
  wartende: readonly Wartender[];
  /** Die alte Zahl — gilt, wenn ein Server ohne `wartende` antwortet. */
  suchende: number;
  onAbbrechen: () => void;
}): React.JSX.Element {
  return (
    <Seite
      titel={tz('neu.suche.titel')}
      zurueckText={tz('suche.abbrechen')}
      onZurueck={onAbbrechen}
      fuss={
        <button type="button" className={stil.zweitknopf} onClick={onAbbrechen}>
          {tz('suche.abbrechen')}
        </button>
      }
    >
      {/* Geschätzt statt heruntergezählt (Robin, 06.12.2026): Die Suche endet nach 10–20 s, gezeigt werden „~30 s“ — eine Schätzung, kein Wecker. */}
      <div className={stil.restzeit} aria-label={t('einstieg.suche.schaetzungLang')}>
        <strong>{t('einstieg.suche.schaetzung')}</strong>
        <span>{t('einstieg.suche.geschaetzt')}</span>
      </div>
      <p className={stil.klein} aria-live="polite">
        {tz('neu.suche.laeuft')}
      </p>
    </Seite>
  );
}
