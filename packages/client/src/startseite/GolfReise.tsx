import { useState } from 'react';

import { KURSE, Sterne } from './golfkurse';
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
 * KLICK-PROBE: Sterne und Bestwerte sind Beispiele (golfkurse.tsx), und
 * „Spielen“ führt in den heutigen Golf-Einstieg.
 */

/**
 * Wo auf der Karte (`/start/gruppe/golf-reise.webp`, 2:3) was steht, als
 * Anteile von Breite und Höhe — am Bild abgelesen: die Insel (Tippfläche),
 * ihr Schild darunter und der Platz des Pinguins auf dem Grün.
 */
const ORTE: Readonly<Record<string, { x: number; y: number; schild: number; figur: { x: number; y: number } }>> = {
  burghof: { x: 0.56, y: 0.77, schild: 0.9, figur: { x: 0.44, y: 0.81 } },
  piratenbucht: { x: 0.29, y: 0.45, schild: 0.57, figur: { x: 0.33, y: 0.5 } },
  eisberg: { x: 0.69, y: 0.2, schild: 0.33, figur: { x: 0.6, y: 0.26 } },
};

export function GolfReise({
  kurs,
  onKurs,
  onZurueck,
  onSpielen,
}: {
  kurs: string;
  onKurs: (id: string) => void;
  onZurueck: () => void;
  onSpielen: () => void;
}): React.JSX.Element {
  const gesamt = KURSE.reduce((s, k) => s + k.sterne, 0);
  const [gewaehlt, setGewaehlt] = useState(() => KURSE.find((k) => k.id === kurs && k.ab <= gesamt)?.id ?? KURSE[0]!.id);
  const k = KURSE.find((x) => x.id === gewaehlt) ?? KURSE[0]!;
  const zu = k.ab > gesamt;
  const naechster = k.ziele[Math.min(2, k.sterne)];
  const ort = ORTE[k.id]!;

  return (
    <div className="gg gr" data-golf-reise="">
      <header className="gg-kopf">
        <button type="button" className="gg-rund" onClick={onZurueck} aria-label="Zurück">
          <Pfeil />
        </button>
        <div className="gg-titel">
          <h1>Golf-Reise</h1>
          <small>
            Allein gegen starke Bots · <b className="gr-gesamt">★ {gesamt}</b> von {KURSE.length * 3}
          </small>
        </div>
        <span className="gr-luft" />
      </header>

      <section className="gr-karte" aria-label="Karte der Kurse">
        {KURSE.map((x) => {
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
                setGewaehlt(x.id);
                if (!gesperrt) onKurs(x.id);
              }}
              aria-label={`${x.name}${gesperrt ? ' — gesperrt' : ''}`}
            >
              <span className="gr-ring" aria-hidden="true" />
            </button>
          );
        })}
        {KURSE.map((x) => {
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
            <span>Noch {k.ab - gesamt} ★ bis zum Freischalten — hol sie auf den Inseln davor.</span>
          ) : (
            <span>
              {k.bestwert !== null ? `Bestwert ${k.bestwert} · ` : ''}
              {k.sterne < 3 ? `nächster Stern ab ${naechster} Schlägen` : 'alle Sterne geholt'}
            </span>
          )}
        </div>
        <button type="button" className="sg-spielen gg-los" onClick={onSpielen} disabled={zu}>
          <img src="/hub/start-einstiege/play.webp" alt="" />
          <span>
            <strong>{zu ? 'Gesperrt' : 'Spielen'}</strong>
            <small>{zu ? `${k.ab} ★ nötig` : `${k.name} · 6 Löcher gegen starke Bots`}</small>
          </span>
        </button>
      </div>
    </div>
  );
}
