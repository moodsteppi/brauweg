/**
 * Einweisung beim ersten Spiel (Robin, 03.12.2026: „Hinweise für Neue").
 *
 * Vier kurze Karten — kaufen, aufstellen, verschmelzen, bereit — einmal, in
 * der ersten Ruestphase, die jemand auf diesem Geraet erlebt. Das Regelblatt
 * hinter dem Fragezeichen bleibt die ausfuehrliche Fassung; hier steht nur,
 * was man fuer die erste Runde wissen muss. Wer Tafelrunde zum ersten Mal in
 * der App oeffnet, sieht sonst einen Laden, eine Bank und ein leeres Feld und
 * keinen Hinweis, dass man zieht.
 *
 * SCHWEBENDE KARTE OBEN, KEIN BLATT: Zuerst war es ein kompaktes Blatt von
 * unten — das lag genau ueber Laden und Bank, von denen die Karten sprechen.
 * Jetzt steht sie unter dem Kopfband ueber dem Feld, ohne Hintergrund, der
 * Klicks schluckt: Man kann waehrend der Einweisung schon kaufen und ziehen.
 *
 * GEMERKT IM GERAET (localStorage), nicht am Konto: Es geht um die eine
 * Erklaerung beim ersten Hinsehen, und ein neues Handy ist ein guter Anlass,
 * sie noch einmal zu zeigen. Jeder Zugriff in try/catch — im privaten Modus
 * von Safari wirft schon das Lesen; dann kommt die Einweisung eben jedes Mal,
 * das Spiel laeuft trotzdem.
 */

import { useState } from 'react';

import { tz } from '../text';
import stil from './neu.module.css';

export const EINWEISUNG_SCHLUESSEL = 'tafelrunde.einweisung';

export function einweisungGesehen(): boolean {
  try {
    return localStorage.getItem(EINWEISUNG_SCHLUESSEL) === '1';
  } catch {
    return false;
  }
}

function merkeGesehen(): void {
  try {
    localStorage.setItem(EINWEISUNG_SCHLUESSEL, '1');
  } catch {
    // Ohne Speicher eben beim naechsten Mal wieder — siehe Kopf.
  }
}

const SCHRITTE = ['kaufen', 'aufstellen', 'verschmelzen', 'bereit'] as const;

export function Einweisung({
  verschmelzZahl,
  versteckt = false,
  onFertig,
}: {
  verschmelzZahl: number;
  /** Im Kampf und unter dem Regelblatt: nicht zeigen, aber den Schritt behalten. */
  versteckt?: boolean;
  onFertig: () => void;
}): React.JSX.Element | null {
  const [schritt, setSchritt] = useState(0);
  const name = SCHRITTE[schritt]!;
  const letzter = schritt === SCHRITTE.length - 1;
  const schliessen = (): void => {
    merkeGesehen();
    onFertig();
  };
  if (versteckt) return null;
  return (
    <section className={stil.einweisung} role="dialog" aria-label={tz(`neu.einweisung.${name}.titel`)}>
      <h2>{tz(`neu.einweisung.${name}.titel`)}</h2>
      <p>{tz(`neu.einweisung.${name}.text`, { n: verschmelzZahl })}</p>
      <div className={stil.einweisungFuss}>
        <span className={stil.einweisungPunkte} aria-label={tz('neu.einweisung.schritt', { n: schritt + 1, von: SCHRITTE.length })}>
          {SCHRITTE.map((s, i) => (
            <i key={s} data-an={i === schritt ? '' : undefined} />
          ))}
        </span>
        {!letzter && (
          <button type="button" className={stil.zweitknopf} onClick={schliessen}>
            {tz('neu.einweisung.ueberspringen')}
          </button>
        )}
        <button type="button" className={stil.hauptknopf} onClick={letzter ? schliessen : () => setSchritt(schritt + 1)}>
          {tz(letzter ? 'neu.einweisung.los' : 'neu.einweisung.weiter')}
        </button>
      </div>
    </section>
  );
}
