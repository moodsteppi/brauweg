import { useState } from 'react';

import { LobbyFigur } from './LobbyFigur';
import { Ueberlage, useHoehe } from './StartGruppe';
import type { Figur } from './lobby';

/**
 * Golf in der Gruppe — KLICK-PROBE des neuen Golf-Einstiegs (Robin,
 * 29.11.2026, Entwurf „3D-Bühne mit Sternekarten“).
 *
 * Oben die Insel des gewählten Kurses, darauf die ganze Gruppe; darunter die
 * drei Kurse als Karten mit Sternen. Sterne holt man allein gegen starke Bots
 * („Allein: Sterne holen“) — sie liegen später im Konto. Mit der Gruppe ist
 * jeder Kurs spielbar, auch einer, den man allein noch freischalten müsste.
 *
 * In der Probe sind Sterne und Bestwerte Beispiele, und beide Knöpfe führen
 * in den heutigen Golf-Einstieg.
 */

interface Kurs {
  readonly id: string;
  readonly name: string;
  readonly sterne: number;
  readonly bestwert: number | null;
  /** Sternziele in Schlägen für ★, ★★, ★★★. */
  readonly ziele: readonly [number, number, number];
  /** Sterne, die man allein zum Freischalten braucht (0 = frei). */
  readonly ab: number;
}

const KURSE: readonly Kurs[] = [
  {
    id: 'burghof',
    name: 'Burghof',
    sterne: 2,
    bestwert: 15,
    ziele: [20, 16, 13],
    ab: 0,
  },
  {
    id: 'piratenbucht',
    name: 'Piratenbucht',
    sterne: 1,
    bestwert: 22,
    ziele: [24, 19, 16],
    ab: 0,
  },
  {
    id: 'eisberg',
    name: 'Eisberg',
    sterne: 0,
    bestwert: null,
    ziele: [27, 22, 18],
    ab: 5,
  },
];

function inselVon(id: string): string {
  return `/start/gruppe/insel-${id}.webp`;
}

function Sterne({ n }: { n: number }): React.JSX.Element {
  return (
    <span className="gg-sterne" aria-label={`${n} von 3 Sternen`}>
      {[0, 1, 2].map((i) => (
        <i key={i} data-an={i < n || undefined}>
          ★
        </i>
      ))}
    </span>
  );
}

export function GolfGruppe({
  gruppe,
  kurs,
  onKurs,
  onZurueck,
  onLos,
}: {
  gruppe: readonly {
    id: string;
    name: string;
    figur: Figur;
    fuehrt: boolean;
  }[];
  kurs: string;
  onKurs: (id: string) => void;
  onZurueck: () => void;
  onLos: () => void;
}): React.JSX.Element {
  const [regeln, setRegeln] = useState(false);
  const gewaehlt = KURSE.find((k) => k.id === kurs) ?? KURSE[0]!;
  const gesamt = KURSE.reduce((s, k) => s + k.sterne, 0);
  const allein = gruppe.length === 1;
  const alleinGesperrt = gewaehlt.ab > gesamt;
  // Bis acht Figuren auf der Grünfläche: eine Reihe bis vier, dann zwei.
  const n = gruppe.length;
  const reihen = n <= 4 ? [gruppe] : [gruppe.slice(0, Math.floor(n / 2)), gruppe.slice(Math.floor(n / 2))];
  const hoehe = n === 1 ? 0.46 : n <= 2 ? 0.38 : n <= 4 ? 0.32 : 0.26;
  const [ref, h] = useHoehe<HTMLElement>();

  return (
    <div className="gg" data-golf-gruppe="">
      <header className="gg-kopf">
        <button type="button" className="gg-rund" onClick={onZurueck} aria-label="Zurück">
          ‹
        </button>
        <div className="gg-titel">
          <h1>Golf</h1>
          <small>{allein ? '1–8 Spieler · alle gleichzeitig' : `Gruppe ${n}/8 · alle gleichzeitig`}</small>
        </div>
        <button type="button" className="gg-rund" onClick={() => setRegeln(true)} aria-label="Regeln">
          ?
        </button>
      </header>

      <section ref={ref} className="gg-insel" style={{ backgroundImage: `url(${inselVon(gewaehlt.id)})` }}>
        <div className="gg-plakette">
          <Sterne n={gewaehlt.sterne} />
          <small>{gewaehlt.bestwert !== null ? `Bestwert ${gewaehlt.bestwert}` : 'Noch kein Bestwert'}</small>
        </div>
        <div className="gg-gruppe">
          {reihen.map((reihe, r) => (
            <div key={r} className="gg-reihe" data-hinten={reihen.length > 1 && r === 0 ? '' : undefined}>
              {reihe.map((m) => (
                <span key={m.id} className="gg-mitglied">
                  <LobbyFigur figur={m.figur} emote="stand" hoehe={`${Math.round((reihen.length > 1 && r === 0 ? hoehe * 0.88 : hoehe) * h)}px`} />
                  <span className="gg-name">
                    {m.fuehrt && <img src="/hub/krone.png" alt="führt" />}
                    {m.name}
                  </span>
                </span>
              ))}
            </div>
          ))}
        </div>
      </section>

      <div className="gg-kurse" role="radiogroup" aria-label="Kurs">
        {KURSE.map((k) => {
          const zu = k.ab > gesamt;
          return (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={k.id === gewaehlt.id}
              className="gg-kurs"
              data-an={k.id === gewaehlt.id || undefined}
              data-zu={zu || undefined}
              onClick={() => onKurs(k.id)}
            >
              <strong>{k.name}</strong>
              <img src={`/golf/neu/kurs-${k.id}.webp`} alt="" />
              {zu ? (
                <em className="gg-schloss">
                  🔒 {k.ab} ★ zum Freischalten
                  {!allein && <small>Gruppe: frei spielbar</small>}
                </em>
              ) : (
                <Sterne n={k.sterne} />
              )}
              <small className="gg-loecher">6 Löcher</small>
            </button>
          );
        })}
      </div>

      <p className="gg-ziele">
        ★ {gewaehlt.ziele[0]} · ★★ {gewaehlt.ziele[1]} · ★★★ {gewaehlt.ziele[2]} Schläge
      </p>

      <div className="gg-fuss">
        {allein ? (
          <>
            <button type="button" className="sg-spielen gg-los" onClick={onLos} disabled={alleinGesperrt}>
              <img src="/hub/start-einstiege/play.webp" alt="" />
              <span>
                <strong>Sterne holen</strong>
                <small>{alleinGesperrt ? `Erst ${gewaehlt.ab} ★ sammeln` : `Allein gegen starke Bots · ${gewaehlt.name}`}</small>
              </span>
            </button>
            <button type="button" className="sg-holz sg-breit" onClick={onLos}>
              Quick-Play online · {gewaehlt.name}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="sg-spielen gg-los" onClick={onLos}>
              <img src="/hub/start-einstiege/play.webp" alt="" />
              <span>
                <strong>Los geht’s</strong>
                <small>Gruppe · {gewaehlt.name} · 6 Löcher</small>
              </span>
            </button>
            <button type="button" className="sg-holz sg-breit" onClick={onLos} disabled={alleinGesperrt}>
              Allein: Sterne holen
            </button>
          </>
        )}
      </div>

      {regeln && (
        <Ueberlage>
          <div className="sg-schleier" onClick={() => setRegeln(false)} role="presentation">
            <div className="sg-blatt" role="dialog" aria-label="So geht Golf" onClick={(e) => e.stopPropagation()}>
              <header className="sg-blatt-kopf">
                <h2>So geht Golf</h2>
                <button type="button" className="sg-zu" onClick={() => setRegeln(false)} aria-label="Schließen">
                  ×
                </button>
              </header>
              <div className="sg-blatt-inhalt">
                <p className="sg-text">
                  Zieh seitlich zum Zielen und nach unten zum Ausholen, lass los und der Ball rollt. Kisten auf der Bahn bringen Fähigkeiten.
                </p>
                <p className="sg-text">
                  Allein holst du gegen starke Bots Sterne: je weniger Schläge, desto mehr. Sterne schalten neue Kurse frei. In der Gruppe ist jeder Kurs offen.
                </p>
              </div>
            </div>
          </div>
        </Ueberlage>
      )}
    </div>
  );
}
