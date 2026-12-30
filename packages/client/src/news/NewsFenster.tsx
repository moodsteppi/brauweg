import { useEffect, useId, useRef, useState } from 'react';

import type { NewsAnzeige } from '../api';
import { aktiveSprache, t } from '../i18n';
import { serverAdresse } from '../laufzeit';
import { Schliessen, useEscape } from '../screens/HbBlatt';
import { RahmenEcken } from '../screens/StartNeu';
import './news.css';

/**
 * Das News-Fenster: Bild, Titel, Text und höchstens ein Knopf, der irgendwohin
 * führt. Derselbe Holzrahmen wie „Zurück an den Tisch?“ (StartAblauf.tsx),
 * damit es zum Start gehört und nicht wie Werbung aussieht.
 *
 * Der Inhalt kommt fertig aus dem brotool und ist reiner Text: Er wird nie als
 * HTML eingesetzt.
 */

/** Spiele ohne Tisch: `soloStarten` statt Spielwahl (SOLO in server/src/news.ts). */
export const NEWS_SOLO: ReadonlySet<string> = new Set(['kartenmanufaktur', 'browort', 'prosubway', 'flyingbro', 'brosiedler']);

export function NewsFenster({
  news,
  reiter,
  onZiel,
  onZu,
}: {
  news: NewsAnzeige;
  /** Die Reiter, die es gerade gibt: Der Cup zum Beispiel kommt und geht. */
  reiter: readonly string[];
  onZiel: (ziel: string) => void;
  onZu: (geklickt: boolean) => void;
}): React.JSX.Element {
  const titelId = useId();
  const [bildWeg, setBildWeg] = useState(false);
  const zu = (): void => onZu(false);
  useEscape(zu);
  // Auf das Fenster, nicht auf den Knopf: Dort zeichnet der Browser beim Öffnen
  // sofort einen Fokusrahmen, und Vorleser überspringen den Text.
  const fenster = useRef<HTMLDivElement>(null);
  useEffect(() => fenster.current?.focus(), [news.id]);

  const uebersetzt = aktiveSprache() !== 'de' && news.en !== null;
  const { titel, text, knopf } = uebersetzt ? { ...news.en!, knopf: news.en!.knopf ?? news.de.knopf } : news.de;
  const ziel = zielHier(news.ziel, reiter);
  const bild = bildWeg ? null : serverAdresse(news.bild);

  return (
    <div
      ref={fenster}
      className="start-weiter-grund news-grund"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titelId}
      lang={uebersetzt ? undefined : 'de'}
      tabIndex={-1}
    >
      <div className="start-weiter-gross start-holzrahmen news-karte">
        {bild && <img className="news-bild" src={bild} alt="" onError={() => setBildWeg(true)} />}
        <span className="news-zu">
          <Schliessen onClick={zu} />
        </span>
        <div className={`start-weiter-gross-text news-text${bild ? '' : ' is-ohne-bild'}`} tabIndex={0}>
          <h2 id={titelId}>{titel}</h2>
          <p>{text}</p>
        </div>
        {knopf && ziel ? (
          <>
            {ziel.startsWith('https://') ? (
              <a className="hb-kn is-gold is-haupt is-breit" href={ziel} target="_blank" rel="noopener noreferrer" onClick={() => onZu(true)}>
                {knopf}
              </a>
            ) : (
              <button
                type="button"
                className="hb-kn is-gold is-haupt is-breit"
                onClick={() => {
                  onZu(true);
                  onZiel(ziel);
                }}
              >
                {knopf}
              </button>
            )}
            <button type="button" className="hb-leise-knopf" onClick={zu}>
              {t('news.spaeter')}
            </button>
          </>
        ) : (
          <button type="button" className="hb-kn is-gold is-haupt is-breit" onClick={zu}>
            {t('news.ok')}
          </button>
        )}
        <RahmenEcken />
      </div>
    </div>
  );
}

/** Ob es das Spiel hier gibt, weiß der Server; welche Reiter gerade da sind, nur der Client. */
function zielHier(ziel: string | null, reiter: readonly string[]): string | null {
  if (!ziel?.startsWith('reiter:')) return ziel;
  const name = ziel.slice(7);
  return name === 'profil' || reiter.includes(name) ? ziel : null;
}
