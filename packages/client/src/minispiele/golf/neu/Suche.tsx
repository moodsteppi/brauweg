/**
 * Die Mitspielersuche von „Golf neu": Restzeit und die Wartenden, wie sie
 * einlaufen (docs/GOLF-NEU-PLAN.md, Abschnitt 6).
 *
 * Die Wartenden kommen mit Name und Bild aus dem Suchstand (`wartende`, seit
 * #429 — Reihenfolge des Eintreffens, man selbst inklusive). Jeder bekommt
 * seine Kachel mit einer Einlauf-Bewegung; sie hängt am SCHLÜSSEL (der
 * Kennung), läuft also für jeden genau einmal, auch wenn der Stand jede
 * Sekunde neu kommt. Ein Server aus der Zeit davor schickt das Feld nicht —
 * dann zählt `suchende` weiter allein.
 *
 * Ohne Bild steht ein Anfangsbuchstabe auf einem Farbkreis statt eines
 * `<img>` — ein leerer Kasten sähe nach Fehler aus (CLAUDE.md).
 */

import { useState } from 'react';

import { t } from '../../../i18n';
import { tn } from '../../../i18n/einsetzen';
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
  restMs,
  wartende,
  suchende,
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
  const sekunden = Math.max(0, Math.ceil(restMs / 1000));
  const anzahl = Math.max(wartende.length, suchende);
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
        <p className={stil.countdown} role="timer" aria-label={tn('golf.neu.suche.restzeit', sekunden)}>
          {sekunden}
        </p>
        <p className="spe-text" aria-live="polite">
          {anzahl <= 1 ? t('einstieg.suche.allein') : tn('einstieg.suche.gefunden', anzahl)}
        </p>
        <ul className={stil.wartende} data-golf-wartende={wartende.length}>
          {wartende.map((w) => (
            <li key={w.id} className={stil.wartender}>
              <Gesicht name={w.name} bildUrl={w.bildUrl} />
              <span>{w.name}</span>
            </li>
          ))}
        </ul>
        <p className={stil.einstiegKlein}>{t('golf.neu.suche.botsFuellen')}</p>
      </div>
    </SpielRahmen>
  );
}
