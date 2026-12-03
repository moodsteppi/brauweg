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
 * KOMPAKTES BLATT: Die untere Haelfte, darueber bleibt das Feld sichtbar —
 * man soll sehen, wovon die Karte spricht.
 *
 * GEMERKT IM GERAET (localStorage), nicht am Konto: Es geht um die eine
 * Erklaerung beim ersten Hinsehen, und ein neues Handy ist ein guter Anlass,
 * sie noch einmal zu zeigen. Jeder Zugriff in try/catch — im privaten Modus
 * von Safari wirft schon das Lesen; dann kommt die Einweisung eben jedes Mal,
 * das Spiel laeuft trotzdem.
 */

import { useState } from 'react';

import { tz } from '../text';
import { Blatt } from './Blatt';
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
  onFertig,
}: {
  verschmelzZahl: number;
  onFertig: () => void;
}): React.JSX.Element {
  const [schritt, setSchritt] = useState(0);
  const name = SCHRITTE[schritt]!;
  const letzter = schritt === SCHRITTE.length - 1;
  const schliessen = (): void => {
    merkeGesehen();
    onFertig();
  };
  return (
    <Blatt
      titel={tz(`neu.einweisung.${name}.titel`)}
      kompakt
      onSchliessen={schliessen}
      fuss={
        <>
          {!letzter && (
            <button type="button" className={stil.zweitknopf} onClick={schliessen}>
              {tz('neu.einweisung.ueberspringen')}
            </button>
          )}
          <button
            type="button"
            className={stil.hauptknopf}
            onClick={letzter ? schliessen : () => setSchritt(schritt + 1)}
          >
            {tz(letzter ? 'neu.einweisung.los' : 'neu.einweisung.weiter')}
          </button>
        </>
      }
    >
      <p>{tz(`neu.einweisung.${name}.text`, { n: verschmelzZahl })}</p>
      <p className={stil.einweisungPunkte} aria-label={tz('neu.einweisung.schritt', { n: schritt + 1, von: SCHRITTE.length })}>
        {SCHRITTE.map((s, i) => (
          <i key={s} data-an={i === schritt ? '' : undefined} />
        ))}
      </p>
    </Blatt>
  );
}
