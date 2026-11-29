/**
 * Das Kopfband über der Bühne: Verlassen, Plakette mit Loch, Par und Bahn,
 * Timer-Medaille, Regeln — und darunter die Spielerschilder mit Farbe, Name,
 * Schlägen in diesem Loch und Summe (docs/GOLF-NEU-PLAN.md, Abschnitt 6).
 *
 * **Bis acht Spieler ohne Überlauf bei 375 px.** Die Schilder stehen in
 * einem Raster mit höchstens vier Spalten; fünf bis acht Spieler ergeben
 * zwei Zeilen. Jede Spalte darf schrumpfen (`minmax(0, 1fr)`), der Name
 * wird gekürzt, die Zahlen nie — die Zahl ist der Grund, warum man hinsieht.
 *
 * **Gemalte Teile** (Plakette, Timer-Medaille, runder Knopf, Spielerschild)
 * sind die von Tafelrunde neu unter `/tafelrunde/neu/ui/` — mitbenutzt,
 * nicht neu bestellt. Sie liegen als CSS-Hintergrund an; es gibt kein
 * `<img>` auf eine Datei, die fehlen könnte.
 *
 * Das Band rechnet nichts: Alles kommt fertig aus `Anzeige` (anzeige.ts).
 * Es fängt keine Zeiger ab außer an seinen Knöpfen — darunter wird gezielt.
 */

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { type Anzeige, zeitText } from './anzeige';
import stil from './neu.module.css';

/** Unter so vielen Sekunden wird die Medaille rot. */
export const KNAPP_S = 10;

export function Kopfband({
  anzeige,
  namen,
  farben,
  eigenerSitz,
  kursName,
  onVerlassen,
  onRegeln,
}: {
  anzeige: Anzeige;
  /** Name je Sitz (`sitzNamen`). */
  namen: readonly string[];
  /** Ballfarbe je Sitz, schon doppelfrei. */
  farben: readonly string[];
  eigenerSitz: number;
  /** Name des Kurses, falls die Bahn zu einem neuen Kurs gehört. */
  kursName?: string | null;
  onVerlassen: () => void;
  onRegeln: () => void;
}): React.JSX.Element {
  const knapp = anzeige.restS <= KNAPP_S && !anzeige.pause;
  const anzahl = anzeige.schlaege.length;
  const spalten = Math.max(1, Math.min(4, anzahl));
  return (
    <header className={stil.kopfband} data-golf-kopfband="">
      <div className={stil.kopfZeile}>
        <button
          type="button"
          className={stil.verlassen}
          data-golf-verlassen=""
          onClick={onVerlassen}
          aria-label={t('golf.neu.verlassen.knopf')}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className={stil.plakette} data-golf-plakette="">
          <strong>
            {tf('golf.neu.kopf.loch', {
              loch: anzeige.loch + 1,
              loecher: anzeige.loecher,
              par: anzeige.par,
            })}
          </strong>
          <small>{kursName ? tf('golf.neu.kopf.bahn', { kurs: kursName, bahn: anzeige.bahn }) : anzeige.bahn}</small>
        </div>
        <span
          className={stil.uhr}
          role="timer"
          data-golf-uhr=""
          data-knapp={knapp ? '' : undefined}
          aria-label={tf('golf.neu.kopf.restzeit', { zeit: zeitText(anzeige.restS) })}
        >
          {zeitText(anzeige.restS)}
        </span>
        <button type="button" className={stil.kopfKnopf} onClick={onRegeln} aria-label={t('golf.neu.regeln.titel')}>
          ?
        </button>
      </div>

      <ol
        className={stil.schilder}
        style={{ '--gn-spalten': spalten } as React.CSSProperties}
        data-golf-schilder={anzahl}
        aria-label={t('golf.neu.kopf.spieler')}
      >
        {anzeige.schlaege.map((schlaege, sitz) => {
          const name = sitz === eigenerSitz ? t('golf.neu.kopf.du') : (namen[sitz] ?? '');
          const eingelocht = anzeige.eingelocht[sitz] ?? false;
          const fertig = anzeige.fertig[sitz] ?? false;
          return (
            <li
              key={sitz}
              className={stil.schild}
              data-golf-schild={sitz}
              data-ich={sitz === eigenerSitz ? '' : undefined}
              data-weg={anzeige.dabei[sitz] ? undefined : ''}
              data-fertig={fertig ? '' : undefined}
              aria-label={tf('golf.neu.kopf.schild', {
                name: namen[sitz] ?? name,
                schlaege,
                gesamt: anzeige.gesamt[sitz] ?? 0,
              })}
            >
              <i className={stil.ball} style={{ background: farben[sitz] ?? '#ffffff' }} aria-hidden="true" />
              <span className={stil.schildName} aria-hidden="true">
                {name}
              </span>
              <b aria-hidden="true">
                {eingelocht ? '✓' : ''}
                {schlaege}
              </b>
              <em aria-hidden="true">{anzeige.gesamt[sitz] ?? 0}</em>
            </li>
          );
        })}
      </ol>
    </header>
  );
}
