/**
 * Der Wartesaal von „Golf neu": Plätze mit Ballfarbe, Einladen, Link teilen,
 * Kurs, Start (docs/GOLF-NEU-PLAN.md, Abschnitt 6).
 *
 * **Einladen** ist das Blatt der Tischschicht (tisch/EinladenBlatt.tsx,
 * #419) — eingebunden, nicht nachgebaut. Es schickt eine Mitteilung an einen
 * Freund; der Knopf steht nur, solange ein Platz frei ist.
 *
 * **Link teilen** geht über das Teilen-Blatt des Geräts, sonst in die
 * Zwischenablage (`teileLink`). Der Link ist derselbe `/beitritt/<CODE>`
 * wie bei der Einladung des alten Golf (partykiste/einladungslink.ts): Er
 * tritt selbst bei, egal welches Spiel dahintersteht.
 *
 * **Die Farbwahl bleibt**, wie sie war: Nur die eigene Zeile ist ein Knopf,
 * ein Tipp schaltet auf die nächste freie Farbe. Der Server kennt nur den
 * Wunsch; doppelfrei macht ihn `farbtafel` auf jedem Gerät gleich — die
 * fertigen Farben kommen hier schon herein.
 *
 * **Starten** darf laut Server jeder Sitzende. Der Knopf steht trotzdem nur
 * bei Sitz 0, weil sonst zwei gleichzeitig mit verschiedenen Einstellungen
 * starten. Ob gestartet werden KANN, entscheidet der Server.
 */

import { useState } from 'react';

import { t } from '../../../i18n';
import { tf, tn } from '../../../i18n/einsetzen';
import { SpielAbschnitt, SpielRahmen, SpielWahl } from '../../../screens/SpielEinstieg';
import { spielartName } from '../../../spielarten/SpielartKarten';
import { EinladenBlatt } from '../../../tisch/EinladenBlatt';
import { GastHinweis } from '../../../tisch/GastHinweis';
import { einladungsLink } from '../../partykiste/einladungslink';
import { AKZENT } from './Einstieg';
import { type Sitzzeile, teileLink } from './helfer';
import stil from './neu.module.css';

/** Grau für einen freien Platz — keine Spielerfarbe. */
const FREI = '#6b6258';

export function WartesaalSeite({
  tischId,
  sitze,
  plaetze,
  farben,
  meineKennung,
  verbunden,
  code,
  kurse,
  kurs,
  onKurs,
  loecher,
  onFarbe,
  onStart,
  onVerlassen,
  bereit = true,
}: {
  tischId: string;
  sitze: readonly Sitzzeile[];
  plaetze: number;
  /** Ballfarbe je Sitz, schon doppelfrei. */
  farben: readonly string[];
  meineKennung: string | null;
  verbunden: boolean;
  /** Beitrittscode des Tisches, `null` solange er nicht bekannt ist. */
  code: string | null;
  /** Die Kurse, zwischen denen der Gastgeber wählen kann (Kennungen). */
  kurse: readonly string[];
  /** Der Kurs im Regelsatz des Tisches, `null` wenn keiner der neuen. */
  kurs: string | null;
  onKurs: (kurs: string) => void;
  /** Bahnzahl des Kurses, falls bekannt. */
  loecher: number | null;
  /** Weiterschalten auf die nächste freie Farbe — nur für den eigenen Sitz. */
  onFarbe: (sitz: number) => void;
  onStart: () => void;
  onVerlassen: () => void;
  /**
   * Steht fest, dass dieser Tisch hierher gehört (Regelsatz geholt)? Bis
   * dahin sind Kurswahl und Start gesperrt: Ein Tipp schickte sonst einen
   * neuen Regelsatz an einen Tisch, der gleich ins alte Golf wechselt, oder
   * startete ihn aus der falschen Ansicht (screens/GolfNeu.tsx).
   */
  bereit?: boolean;
}): React.JSX.Element {
  const [einladenOffen, setEinladenOffen] = useState(false);
  const [geteilt, setGeteilt] = useState<'geteilt' | 'kopiert' | 'nichts' | null>(null);
  const [codeKopiert, setCodeKopiert] = useState(false);

  const anwesend = sitze.filter((s) => s.accountId !== null || s.isBot).length;
  const freierPlatz = sitze.some((s) => s.accountId === null && !s.isBot);
  const host = sitze.find((s) => s.seat === 0) ?? null;
  const binHost = host !== null && meineKennung !== null && host.accountId === meineKennung;
  const kursName = kurs !== null ? spielartName('golf', kurs) : null;

  return (
    <SpielRahmen
      gameId="golf"
      titel={t('golf.lobby.titel')}
      unter={tf('golf.lobby.anwesend', { n: anwesend, max: plaetze })}
      akzent={AKZENT}
      onBack={onVerlassen}
      zurueckText={t('golf.neu.wartesaal.verlassen')}
      fuss={
        binHost ? (
          <button
            className="hb-kn is-gold is-haupt is-breit"
            type="button"
            data-golf-start=""
            onClick={onStart}
            disabled={!verbunden || !bereit}
          >
            {t('golf.lobby.starten')}
          </button>
        ) : (
          <p className={stil.warten} aria-live="polite">
            {tf('golf.lobby.warten', { name: host?.displayName ?? t('golf.lobby.derErste') })}
          </p>
        )
      }
    >
      {!verbunden && <p className="hb-fehler">{t('golf.lobby.keineVerbindung')}</p>}

      <div className={stil.codekarte} data-golf-einladung="">
        {code && (
          <>
            <button
              type="button"
              className={stil.code}
              aria-label={tf('golf.neu.wartesaal.codeLabel', { code })}
              onClick={() => {
                void navigator.clipboard
                  ?.writeText(code)
                  .then(() => setCodeKopiert(true))
                  .catch(() => {});
              }}
            >
              {code}
            </button>
            <p className={stil.einstiegKlein}>
              {t(codeKopiert ? 'golf.neu.wartesaal.codeKopiert' : 'golf.neu.wartesaal.codeAntippen')}
            </p>
          </>
        )}
        <div className="hb-knopfreihe">
          {code && (
            <button
              type="button"
              className="hb-kn is-blau"
              data-golf-teilen=""
              onClick={() => {
                void teileLink(einladungsLink(code), t('game.golf')).then(setGeteilt);
              }}
            >
              {t(geteilt === 'kopiert' ? 'golf.neu.wartesaal.linkKopiert' : 'golf.neu.wartesaal.teilen')}
            </button>
          )}
          {/* Das Einladen braucht nur den Tisch, keinen Code. */}
          {freierPlatz && (
            <button type="button" className="hb-kn is-blau" data-golf-einladen="" onClick={() => setEinladenOffen(true)}>
              {t('tisch.einladen.knopf')}
            </button>
          )}
        </div>
      </div>

      <SpielAbschnitt titel={t('golf.lobby.spielerTitel')} zusatz={`${anwesend}/${plaetze}`}>
        <ul className={stil.plaetze}>
          {sitze.map((platz) => {
            const eigen = meineKennung !== null && platz.accountId === meineKennung;
            const leer = platz.accountId === null && !platz.isBot;
            const name = leer
              ? t('golf.lobby.frei')
              : (platz.displayName ?? t(platz.isBot ? 'golf.lobby.bot' : 'golf.lobby.spieler'));
            const ball = (
              <i
                className={stil.platzBall}
                style={{ background: leer ? FREI : (farben[platz.seat] ?? FREI) }}
                aria-hidden="true"
              />
            );
            return (
              <li
                key={platz.seat}
                className={stil.platz}
                data-golf-sitz={platz.seat}
                data-leer={leer ? '' : undefined}
                data-eigen={eigen ? '' : undefined}
              >
                {/* Nur die eigene Zeile ist ein Knopf — ein <button>, kein
                    onClick auf dem <li>: Sonst erreicht die Farbwahl niemanden,
                    der mit Tastatur oder Vorleser spielt. */}
                {eigen && !leer ? (
                  <button
                    type="button"
                    className={stil.farbwahl}
                    data-golf-farbe={platz.seat}
                    onClick={() => onFarbe(platz.seat)}
                    disabled={!verbunden}
                    title={t('golf.lobby.farbe')}
                  >
                    {ball}
                    <span className={stil.platzName}>{name}</span>
                    <em>{t('golf.neu.wartesaal.farbeTippen')}</em>
                  </button>
                ) : (
                  <>
                    {ball}
                    <span className={stil.platzName}>{name}</span>
                    {platz.seat === 0 && !leer && <em>{t('golf.neu.wartesaal.gastgeber')}</em>}
                  </>
                )}
              </li>
            );
          })}
        </ul>
      </SpielAbschnitt>
      <GastHinweis sitze={sitze} className={stil.einstiegKlein} />

      {/* Den Kurs stellt der Gastgeber um; alle anderen lesen, was gespielt wird.
          Klassisch/Fun gibt es hier nicht: Die neuen Kurse spielen immer mit Kisten. */}
      {binHost && bereit && kurse.length > 0 ? (
        <SpielAbschnitt
          titel={t('golf.neu.wartesaal.kurs')}
          zusatz={loecher !== null ? tn('golf.anzahl.loecher', loecher, { n: loecher }) : undefined}
        >
          <SpielWahl
            name={t('golf.neu.wartesaal.kurs')}
            werte={kurse.map((id) => ({ wert: id, text: spielartName('golf', id) }))}
            wert={kurs ?? ''}
            onWahl={onKurs}
          />
        </SpielAbschnitt>
      ) : (
        kursName !== null && (
          <p className={stil.einstiegKlein} data-golf-tischwahl="">
            {tf('golf.neu.wartesaal.gespielt', { kurs: kursName })}
          </p>
        )
      )}

      {einladenOffen && (
        <EinladenBlatt
          tableId={tischId}
          sitzende={sitze.map((s) => s.accountId).filter((id): id is string => !!id)}
          onClose={() => setEinladenOffen(false)}
        />
      )}
    </SpielRahmen>
  );
}
