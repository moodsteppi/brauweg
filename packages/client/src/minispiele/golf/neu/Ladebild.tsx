/**
 * Das Ladebild von „Golf neu" — solange der Tisch sich aufbaut, die Bahnen
 * noch nicht da sind oder die 3D-Bühne mit ihren Kacheln und Modellen lädt.
 *
 * Der Balken läuft als Schimmer, ohne Zahl: Wie viele Dateien die Bühne
 * holt, weiß nur die Bühne, und eine erfundene Prozentzahl wäre schlimmer
 * als keine (dieselbe Entscheidung wie beim Ladebild von Tafelrunde neu).
 *
 * `ueberBuehne` legt es halb durchsichtig ÜBER die schon laufende Bühne —
 * als Rückfall des `<Suspense>` um den Bühnenrahmen. Dann fängt es keine
 * Zeiger ab und hat keinen Abbrechen-Knopf: Das Kopfband darunter hat das X.
 *
 * Das Titelbild erscheint nur, wenn es die Datei gibt (bilder.tsx).
 */

import { t } from '../../../i18n';
import { GemaltesBild, TITELBILD } from './bilder';
import stil from './neu.module.css';

export function Ladebild({
  zeile,
  ueberBuehne,
  onAbbrechen,
}: {
  /** Was gerade geschieht; ohne Angabe „Die Bahn wird aufgebaut …". */
  zeile?: string;
  ueberBuehne?: boolean;
  onAbbrechen?: () => void;
}): React.JSX.Element {
  return (
    <div
      className={stil.ladebild}
      data-golf-ladebild=""
      data-ueber={ueberBuehne ? '' : undefined}
      role="status"
      aria-busy="true"
    >
      {!ueberBuehne && <GemaltesBild pfad={TITELBILD} klasse={stil.ladeTitelbild} />}
      <div className={stil.ladeKarte}>
        <h1>{t('game.golf')}</h1>
        <div className={stil.ladeBalken} role="progressbar" aria-label={t('golf.neu.laden.balken')}>
          <i />
        </div>
        <p>{zeile ?? t('golf.neu.laden.bahn')}</p>
        {onAbbrechen && !ueberBuehne && (
          <button type="button" className={stil.zweitknopf} onClick={onAbbrechen}>
            {t('golf.neu.laden.abbrechen')}
          </button>
        )}
      </div>
    </div>
  );
}
