/**
 * Die Scorekarte zwischen zwei Löchern: eine Holztafel statt der HTML-
 * Tabelle des alten Zwischenstands (docs/GOLF-NEU-PLAN.md, Abschnitt 6).
 *
 * Je Sitz eine Zeile: Ball in Spielerfarbe, Name, Schläge in diesem Loch,
 * der Name des Ergebnisses (Birdie, Bogey …) und die Summe. Darunter der
 * Bahnrekord, was als Nächstes kommt, und der Knopf fürs Replay.
 *
 * **Nichts wird hier gerechnet.** Die Zahlen stehen in `Anzeige`, der Name
 * eines Lochs kommt aus `ParName` (par.ts — Hole-in-one und „nicht
 * eingelocht" gehen dort vor der Differenz), der Bahnrekord aus dem
 * vorhandenen Bauteil. Die Zeilen stehen in SITZFOLGE, nicht nach Stand:
 * Wer führt, sagt erst die Endtafel aus `platzierungen` — eine Rangfolge
 * hier wäre eine zweite Rechnung derselben Regel.
 *
 * `rekord` kommt als fertiges Element herein, damit dieses Bauteil ohne
 * Server zu zeigen und zu prüfen ist.
 */

import type { ReactNode } from 'react';

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { ParName } from '../ParAnzeige';
import type { Anzeige } from './anzeige';
import stil from './neu.module.css';

export function Scorekarte({
  anzeige,
  namen,
  farben,
  eigenerSitz,
  rekord,
  onReplay,
}: {
  anzeige: Anzeige;
  namen: readonly string[];
  farben: readonly string[];
  eigenerSitz: number;
  /** Die Bahnrekord-Zeile (Bahnrekord.tsx), oder nichts. */
  rekord?: ReactNode;
  /** Replay dieses Lochs öffnen; fehlt, wenn es nichts nachzurechnen gibt. */
  onReplay?: () => void;
}): React.JSX.Element {
  const letztes = anzeige.loch + 1 >= anzeige.loecher;
  return (
    <section
      className={stil.scorekarte}
      data-golf-scorekarte={anzeige.loch}
      aria-label={tf('golf.neu.score.titel', { n: anzeige.loch + 1 })}
    >
      <header className={stil.scoreKopf}>
        <h2>{tf('golf.neu.score.titel', { n: anzeige.loch + 1 })}</h2>
        <p>{tf('golf.neu.score.bahn', { bahn: anzeige.bahn, par: anzeige.par })}</p>
      </header>

      <div className={stil.scoreSpalten} aria-hidden="true">
        <span />
        <span>{t('golf.neu.score.schlaege')}</span>
        <span />
        <span>{t('golf.spiel.gesamt')}</span>
      </div>
      <ol className={stil.scoreZeilen}>
        {anzeige.schlaege.map((schlaege, sitz) => (
          <li
            key={sitz}
            className={stil.scoreZeile}
            data-golf-scorezeile={sitz}
            data-ich={sitz === eigenerSitz ? '' : undefined}
            data-weg={anzeige.dabei[sitz] ? undefined : ''}
          >
            <span className={stil.scoreName}>
              <i className={stil.ball} style={{ background: farben[sitz] ?? '#ffffff' }} aria-hidden="true" />
              <span>{namen[sitz] ?? ''}</span>
            </span>
            <b>{schlaege}</b>
            <span className={stil.scorePar}>
              <ParName
                schlaege={schlaege}
                par={anzeige.par}
                eingelocht={anzeige.eingelocht[sitz] ?? false}
                fertig={anzeige.fertig[sitz] ?? false}
              />
            </span>
            <strong>{anzeige.gesamt[sitz] ?? 0}</strong>
          </li>
        ))}
      </ol>

      {rekord && <div className={stil.scoreRekord}>{rekord}</div>}

      <footer className={stil.scoreFuss}>
        {anzeige.naechsterEffekt !== '' && (
          <p className={stil.scoreNaechster} data-golf-naechster-effekt={anzeige.naechsterEffekt}>
            {tf('golf.neu.score.naechsterEffekt', { effekt: t(`golf.fun.${anzeige.naechsterEffekt}`) })}
          </p>
        )}
        <p className={stil.scoreWeiter} aria-live="polite">
          {letztes
            ? t('golf.spiel.gleichErgebnis')
            : tf('golf.spiel.naechstesLoch', { n: anzeige.loch + 2, rest: anzeige.pauseRest })}
        </p>
        {onReplay && (
          <button type="button" className={stil.zweitknopf} data-golf-replay="" onClick={onReplay}>
            {t('golf.replay.knopf')}
          </button>
        )}
      </footer>
    </section>
  );
}
