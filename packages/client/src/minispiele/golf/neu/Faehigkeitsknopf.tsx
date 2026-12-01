/**
 * Der Fähigkeitsknopf: zeigt, was der eigene Ball hält, und setzt es ein
 * (docs/GOLF-NEU-UMSETZUNG.md, Paket C).
 *
 * Ein Tipp tut je nach Fähigkeit etwas anderes — was, sagt `einsatz` im
 * Stand (faehigkeit-anbindung.ts):
 *  - gezielt (Bombe): schaltet aufs Zielen; das nächste Ziehen auf der
 *    Bühne zielt, Loslassen setzt ein, ein zweiter Tipp bricht ab;
 *  - sofort (Eisblock, Tausch): setzt ein;
 *  - mit dem nächsten Schlag (Turbo, Magnet, Geist): schaltet scharf. Was
 *    scharf ist, steht als kleines Schild über dem Knopf — die Hand ist dann
 *    wieder frei für die nächste Kiste. (An alten Bahnen wirken die drei von
 *    selbst; dort leuchtet der Knopf nur.)
 *  - Schild: nichts zu drücken, er wartet auf eine Störung.
 *
 * Der Knopf entscheidet nichts: Ob er an ist, steht in `stand.frei` und
 * kommt aus dem Kern. Was der Tipp auslöst, macht der Aufrufer (`onTippen`).
 *
 * Die Zeichen sind Bilder, keine Kennungen — dieselben wie im alten HUD
 * (`PU_ZEICHEN`), ergänzt um den Eisblock.
 */

import { t } from '../../../i18n';
import type { Faehigkeitsstand } from './faehigkeit-anbindung';
import stil from './neu.module.css';

const ZEICHEN: Readonly<Record<string, string>> = {
  turbo: '⚡',
  magnet: '🧲',
  geist: '👻',
  schild: '🛡️',
  bombe: '💣',
  eisblock: '🧊',
  klebefeld: '🟫',
  tausch: '🔁',
};

/** Text zu einem Schlüssel — oder `null`, wenn das Wörterbuch ihn nicht kennt. */
function text(schluessel: string): string | null {
  const wert = t(schluessel);
  return wert === schluessel ? null : wert;
}

/** Name einer Fähigkeit; eine unbekannte heißt, wie der Kern sie nennt. */
export function faehigkeitName(art: string): string {
  return text(`golf.neu.faehigkeit.${art}.name`) ?? art;
}

/** Ein Satz zur Wirkung, oder `null` für eine unbekannte Art. */
export function faehigkeitText(art: string): string | null {
  return text(`golf.neu.faehigkeit.${art}.text`);
}

function hinweis(stand: Faehigkeitsstand, zielt: boolean): string {
  if (stand.grund !== null) {
    return text(`golf.neu.faehigkeit.sperre.${stand.grund}`) ?? t('golf.neu.faehigkeit.hinweis.gesperrt');
  }
  if (stand.einsatz === 'haelt') return t('golf.neu.faehigkeit.hinweis.haelt');
  if (stand.einsatz === 'schlag') {
    return t(stand.scharf ? 'golf.neu.faehigkeit.hinweis.scharf' : 'golf.neu.faehigkeit.hinweis.schlag');
  }
  if (stand.einsatz === 'zielen') {
    return t(zielt ? 'golf.neu.faehigkeit.hinweis.zielt' : 'golf.neu.faehigkeit.hinweis.zielen');
  }
  return t(stand.frei ? 'golf.neu.faehigkeit.hinweis.sofort' : 'golf.neu.faehigkeit.hinweis.gesperrt');
}

export function Faehigkeitsknopf({
  stand,
  wirkung,
  scharf = '',
  zielt,
  onTippen,
}: {
  /** Was der eigene Ball hält; `null` ohne. */
  stand: Faehigkeitsstand | null;
  /** Was im laufenden Schlag wirkt (Kennung), '' ohne. */
  wirkung: string;
  /** Was für den nächsten Schlag scharf geschaltet ist, neben dem Gehaltenen (Kennung), '' ohne. */
  scharf?: string;
  /** Das nächste Ziehen zielt die Fähigkeit statt eines Schlags. */
  zielt: boolean;
  onTippen: () => void;
}): React.JSX.Element | null {
  if (stand === null && wirkung === '' && scharf === '') return null;
  return (
    <div className={stil.faehigkeit} data-golf-faehigkeit={stand?.art ?? ''} aria-live="polite">
      {wirkung !== '' && (
        <p className={stil.wirkt} data-golf-wirkt={wirkung} key={`w-${wirkung}`}>
          <span aria-hidden="true">{ZEICHEN[wirkung] ?? '✦'}</span>
          {faehigkeitName(wirkung)} <em>{t('golf.neu.faehigkeit.wirkt')}</em>
        </p>
      )}
      {scharf !== '' && (
        <p className={stil.wirkt} data-golf-scharf={scharf} key={`s-${scharf}`}>
          <span aria-hidden="true">{ZEICHEN[scharf] ?? '✦'}</span>
          {faehigkeitName(scharf)} <em>{t('golf.neu.faehigkeit.hinweis.scharf')}</em>
        </p>
      )}
      {stand !== null && (
        /* `key` an der Art: Wechselt das Gehaltene, baut React den Knopf neu,
           und das Aufploppen läuft einmal (wie die PowerupAnzeige im alten HUD). */
        <div className={stil.faehigkeitZeile} key={`h-${stand.art}`}>
          <p className={stil.faehigkeitText}>
            <strong>{faehigkeitName(stand.art)}</strong>
            <span>{hinweis(stand, zielt)}</span>
          </p>
          <button
            type="button"
            className={stil.faehigkeitKnopf}
            data-golf-faehigkeit-knopf=""
            data-zielt={zielt ? '' : undefined}
            data-scharf={stand.scharf ? '' : undefined}
            disabled={!stand.frei}
            aria-pressed={stand.einsatz === 'zielen' ? zielt : undefined}
            aria-label={`${faehigkeitName(stand.art)}: ${hinweis(stand, zielt)}`}
            title={faehigkeitText(stand.art) ?? undefined}
            onClick={onTippen}
          >
            <span aria-hidden="true">{ZEICHEN[stand.art] ?? '✦'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
