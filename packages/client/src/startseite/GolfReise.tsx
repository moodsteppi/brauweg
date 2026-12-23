import { useEffect, useRef, useState } from 'react';

import { api, spielartenApi } from '../api';
import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';

import { Sterne, useKurse } from './golfkurse';
import { LobbyFigur } from './LobbyFigur';
import { Pfeil } from './StartGruppe';

/**
 * Die Golf-Reise — der Story-Modus allein (Robin, 29.11.2026: „ein Golf
 * Story Offline Mode im C-Stil ist geil“, Entwurf „Kurs-Landkarte“).
 *
 * Eine gemalte Seekarte mit den drei Kursinseln und einem goldenen Pfad. An
 * jeder Insel ein Schild mit Sternen; man spielt gegen starke Bots, je
 * weniger Schläge, desto mehr Sterne, und Sterne schalten die nächste Insel
 * frei. Der eigene Pinguin steht an der gewählten Insel.
 *
 * Sterne und Bestwerte kommen aus dem Konto (golfkurse.tsx, `useKurse`).
 * „Spielen“ öffnet direkt einen Tisch gegen drei starke Bots (Stufe
 * Experte) auf dem gewählten Kurs; die Partie meldet am Ende `kurs:<id>`,
 * und der nächste Besuch zeigt die neuen Sterne.
 */

/**
 * Wo auf der Karte (`/start/gruppe/golf-reise.webp`, 2:3, seit dem 06.12.2026
 * mit fünf Inseln) was steht, als
 * Anteile von Breite und Höhe — am Bild abgelesen: die Insel (Tippfläche),
 * ihr Schild darunter und der Platz des Pinguins auf dem Grün.
 */
const ORTE: Readonly<Record<string, { x: number; y: number; schild: number; figur: { x: number; y: number } }>> = {
  burghof: { x: 0.56, y: 0.78, schild: 0.9, figur: { x: 0.45, y: 0.82 } },
  piratenbucht: { x: 0.27, y: 0.55, schild: 0.66, figur: { x: 0.24, y: 0.62 } },
  eisberg: { x: 0.72, y: 0.41, schild: 0.52, figur: { x: 0.66, y: 0.45 } },
  wolkeninseln: { x: 0.27, y: 0.25, schild: 0.37, figur: { x: 0.25, y: 0.3 } },
  vulkangipfel: { x: 0.74, y: 0.15, schild: 0.26, figur: { x: 0.67, y: 0.19 } },
};

export function GolfReise({
  kurs,
  onKurs,
  onZurueck,
  onSpielen,
  onResume,
}: {
  kurs: string;
  onKurs: (id: string) => void;
  onZurueck: () => void;
  /** Rückfall ohne Server (Probe): in den Golf-Einstieg. */
  onSpielen: () => void;
  onResume?: (gameId: string, tableId: string) => void;
}): React.JSX.Element {
  const kurse = useKurse();
  const [startet, setStartet] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const lebt = useRef(true);
  useEffect(
    () => () => {
      lebt.current = false;
    },
    [],
  );
  /** Hat man selbst schon eine Insel angetippt? Dann überschreibt das Nachladen der Sterne die Wahl nicht. */
  const selbstGewaehlt = useRef(false);
  const gesamt = kurse.reduce((s, k) => s + k.sterne, 0);
  const [gewaehlt, setGewaehlt] = useState(() => kurse.find((k) => k.id === kurs && k.ab <= gesamt)?.id ?? kurse[0]!.id);
  // Die Sterne kommen nach dem ersten Zeichnen: dann den gewünschten Kurs wählen, wenn er inzwischen frei ist.
  useEffect(() => {
    if (selbstGewaehlt.current) return;
    const ziel = kurse.find((x) => x.id === kurs && x.ab <= gesamt);
    if (ziel) setGewaehlt(ziel.id);
  }, [kurse, kurs, gesamt]);
  const k = kurse.find((x) => x.id === gewaehlt) ?? kurse[0]!;
  const zu = k.ab > gesamt;
  const naechster = k.ziele[Math.min(2, k.sterne)];
  const ort = ORTE[k.id]!;

  /** Ein Tisch gegen drei starke Bots auf diesem Kurs — dann gleich hin. */
  const spielen = async (): Promise<void> => {
    if (!onResume) {
      onSpielen();
      return;
    }
    setStartet(true);
    setFehler(null);
    try {
      const { spielarten } = await spielartenApi.liste('golf');
      const art = spielarten.find((a) => a.id === k.id);
      if (!art) throw new Error('kursFehlt');
      const { id } = await api.createTable({
        gameId: 'golf',
        seats: 4,
        rounds: art.runden ?? 6,
        visibility: 'on_request',
        fillWithBots: true,
        botLevel: 'experte',
        config: art.config,
      });
      // Ist man inzwischen zurückgegangen, gehört der Tisch niemandem: wieder verlassen statt hinspringen.
      if (!lebt.current) {
        void api.leaveTable(id).catch(() => undefined);
        return;
      }
      onResume('golf', id);
    } catch {
      setFehler(t('sg.reise.tischFehler'));
    } finally {
      if (lebt.current) setStartet(false);
    }
  };

  return (
    <div className="gg gr" data-golf-reise="">
      <header className="gg-kopf">
        <button type="button" className="gg-rund" onClick={onZurueck} aria-label={t('sg.zurueck')}>
          <Pfeil />
        </button>
        <div className="gg-titel">
          <h1>{t('sg.golfReise')}</h1>
          <small>
            {t('sg.reise.gegenBots')} · <b className="gr-gesamt">★ {gesamt}</b> {tf('sg.reise.vonMax', { max: kurse.length * 3 })}
          </small>
        </div>
        <span className="gr-luft" />
      </header>

      <section className="gr-karte" aria-label={t('sg.reise.karte')}>
        {kurse.map((x) => {
          const o = ORTE[x.id]!;
          const gesperrt = x.ab > gesamt;
          return (
            <button
              key={x.id}
              type="button"
              className="gr-insel"
              data-an={x.id === k.id || undefined}
              data-zu={gesperrt || undefined}
              style={{ left: `${o.x * 100}%`, top: `${o.y * 100}%` }}
              onClick={() => {
                selbstGewaehlt.current = true;
                setGewaehlt(x.id);
                if (!gesperrt) onKurs(x.id);
              }}
              aria-label={gesperrt ? tf('sg.reise.gesperrtAria', { kurs: x.name }) : x.name}
            >
              <span className="gr-ring" aria-hidden="true" />
            </button>
          );
        })}
        {kurse.map((x) => {
          const o = ORTE[x.id]!;
          const gesperrt = x.ab > gesamt;
          return (
            <span
              key={`schild-${x.id}`}
              className="gr-schild"
              data-an={x.id === k.id || undefined}
              data-zu={gesperrt || undefined}
              style={{ left: `${o.x * 100}%`, top: `${o.schild * 100}%` }}
              aria-hidden="true"
            >
              <strong>{x.name}</strong>
              {gesperrt ? <em>🔒 {x.ab} ★</em> : <Sterne n={x.sterne} />}
            </span>
          );
        })}
        <span className="gr-figur" style={{ left: `${ort.figur.x * 100}%`, top: `${ort.figur.y * 100}%` }} aria-hidden="true">
          <LobbyFigur figur="basis" emote="winken" hoehe="clamp(64px, 12vh, 110px)" />
        </span>
      </section>

      <div className="gr-unten">
        <div className="gr-info">
          <strong>{k.name}</strong>
          {zu ? (
            <span>{tf('sg.reise.nochSterne', { n: k.ab - gesamt })}</span>
          ) : (
            <span>
              {k.bestwert !== null ? `${tf('sg.golf.bestwert', { n: k.bestwert })} · ` : ''}
              {k.sterne < 3 ? tf('sg.reise.naechsterStern', { n: naechster ?? '' }) : t('sg.reise.alleSterne')}
            </span>
          )}
        </div>
        {fehler && <p className="sg-leise sg-hinweis">{fehler}</p>}
        <button type="button" className="sg-spielen gg-los" onClick={() => void spielen()} disabled={zu || startet}>
          <img src="/hub/start-einstiege/play.webp" alt="" />
          <span>
            <strong>{zu ? t('sg.reise.gesperrt') : t('sg.spielen')}</strong>
            <small>{zu ? tf('sg.reise.noetig', { n: k.ab }) : tf('sg.reise.spielenText', { kurs: k.name })}</small>
          </span>
        </button>
      </div>
    </div>
  );
}
