/**
 * Das Regelblatt von „Golf neu" — im Einstieg und mitten im Spiel aufrufbar,
 * Deutsch und Englisch (docs/GOLF-NEU-PLAN.md, Abschnitt 6).
 *
 * Drei Reiter: wie man spielt, die Fähigkeiten zum Einsammeln, die
 * Loch-Effekte. Die Partie läuft dahinter weiter (Golf wartet auf niemanden);
 * das Blatt sagt das, damit niemand in Ruhe liest, während seine Zeit läuft.
 *
 * **Sätze, keine Zahlen.** Schlaglimit, Zeit und Par stehen an jeder Bahn
 * und oben im Kopfband; wie stark ein Turbo ist, steht im Kern. Eine Zahl
 * hier wäre eine Abschrift, die beim nächsten Abgleich der Werte falsch
 * wird (CLAUDE.md, „Was das Modul weiß, schreibt der Client nicht ab").
 * Welche Fähigkeiten und Effekte es GIBT, ist die Liste dieses Blatts —
 * eine Anleitung, keine Regel: Fehlt hier eine, fehlt ein Absatz, am Spiel
 * ändert sich nichts.
 */

import { useState } from 'react';

import { t } from '../../../i18n';
import { Blatt } from './Blatt';
import { faehigkeitName, faehigkeitText } from './Faehigkeitsknopf';
import stil from './neu.module.css';

type Reiter = 'spiel' | 'faehigkeiten' | 'effekte';
const REITER: readonly Reiter[] = ['spiel', 'faehigkeiten', 'effekte'];

/** Die sechs Fähigkeiten der neuen Kurse, in der Reihenfolge des Plans. */
const FAEHIGKEITEN = ['turbo', 'magnet', 'geist', 'schild', 'bombe', 'eisblock'] as const;
/** Die Loch-Effekte des Fun-Modus (Namen und Sätze: `golf.fun.*`). */
const EFFEKTE = ['wind', 'regen', 'riesenball', 'miniball', 'gummiwaende', 'zeitlupe', 'schwerelos'] as const;
const SPIELREGELN = ['ziel', 'zielen', 'gleichzeitig', 'limit', 'wasser', 'uebersicht', 'wertung'] as const;

export function Regelblatt({
  imSpiel,
  onSchliessen,
}: {
  /** Mitten in der Partie geöffnet — dann der Hinweis, dass sie weiterläuft. */
  imSpiel?: boolean;
  onSchliessen: () => void;
}): React.JSX.Element {
  const [reiter, setReiter] = useState<Reiter>('spiel');
  return (
    <Blatt titel={t('golf.neu.regeln.titel')} onSchliessen={onSchliessen}>
      <div className={stil.reiter} role="tablist" data-golf-regeln="">
        {REITER.map((r) => (
          <button
            key={r}
            type="button"
            role="tab"
            aria-selected={reiter === r}
            className={stil.chip}
            data-an={reiter === r ? '' : undefined}
            onClick={() => setReiter(r)}
          >
            {t(`golf.neu.regeln.reiter.${r}`)}
          </button>
        ))}
      </div>
      {imSpiel && <p className={stil.regelHinweis}>{t('golf.neu.regeln.laeuftWeiter')}</p>}

      {reiter === 'spiel' && (
        <ol className={stil.regelliste}>
          {SPIELREGELN.map((regel) => (
            <li key={regel}>{t(`golf.neu.regeln.spiel.${regel}`)}</li>
          ))}
        </ol>
      )}

      {reiter === 'faehigkeiten' && (
        <>
          <p className={stil.blattText}>{t('golf.neu.regeln.faehigkeiten.einleitung')}</p>
          <ul className={stil.regelkarten}>
            {FAEHIGKEITEN.map((art) => (
              <li key={art}>
                <strong>{faehigkeitName(art)}</strong>
                <span>{faehigkeitText(art)}</span>
              </li>
            ))}
          </ul>
        </>
      )}

      {reiter === 'effekte' && (
        <>
          <p className={stil.blattText}>{t('golf.neu.regeln.effekte.einleitung')}</p>
          <ul className={stil.regelkarten}>
            {EFFEKTE.map((art) => (
              <li key={art}>
                <strong>{t(`golf.fun.${art}`)}</strong>
                <span>{t(`golf.fun.${art}Text`)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Blatt>
  );
}
