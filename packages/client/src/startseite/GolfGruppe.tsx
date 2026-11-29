import { useEffect, useRef, useState } from 'react';

import { LobbyFigur } from './LobbyFigur';
import { Kreuz, Pfeil, Ueberlage, useHoehe } from './StartGruppe';
import { GolfReise } from './GolfReise';
import { KURSE, Sterne, inselVon } from './golfkurse';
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
  const [reise, setReise] = useState(false);
  const reihe = useRef<HTMLDivElement | null>(null);
  const wischUhr = useRef<number | undefined>(undefined);
  const erstesMal = useRef(true);
  /** Freie Plätze am Gruppentisch: erst online auffüllen (Robin: „mit mehreren soll er online zuerst vorschlagen“), sonst Bots. */
  const [auffuellen, setAuffuellen] = useState<'online' | 'bots'>('online');
  const gewaehlt = KURSE.find((k) => k.id === kurs) ?? KURSE[0]!;
  useEffect(() => {
    const el = reihe.current;
    const karte = el?.querySelector<HTMLElement>(`[data-kurs="${kurs}"]`);
    if (!el || !karte) return;
    // Beim ersten Zeichnen ohne Gleiten, sonst stünde der Kurs erst links und rollte dann herein.
    el.scrollTo?.({ left: karte.offsetLeft + karte.offsetWidth / 2 - el.clientWidth / 2, behavior: erstesMal.current ? 'auto' : 'smooth' });
    erstesMal.current = false;
  }, [kurs]);
  const gesamt = KURSE.reduce((s, k) => s + k.sterne, 0);
  const allein = gruppe.length === 1;
  // Bis acht Figuren auf der Grünfläche: eine Reihe bis vier, dann zwei.
  const n = gruppe.length;
  const reihen = n <= 4 ? [gruppe] : [gruppe.slice(0, Math.floor(n / 2)), gruppe.slice(Math.floor(n / 2))];
  const hoehe = n === 1 ? 0.46 : n <= 2 ? 0.38 : n <= 4 ? 0.32 : 0.26;
  const [ref, h] = useHoehe<HTMLElement>();

  if (reise) {
    return <GolfReise kurs={kurs} onKurs={onKurs} onZurueck={() => setReise(false)} onSpielen={onLos} />;
  }

  return (
    <div className="gg" data-golf-gruppe="">
      <header className="gg-kopf">
        <button type="button" className="gg-rund" onClick={onZurueck} aria-label="Zurück">
          <Pfeil />
        </button>
        <div className="gg-titel">
          <h1>Golf</h1>
          <small>{allein ? '1–8 Spieler · alle gleichzeitig' : `Gruppe ${n}/8 · alle gleichzeitig`}</small>
        </div>
        <button type="button" className="gg-rund" onClick={() => setRegeln(true)} aria-label="Regeln">
          ?
        </button>
      </header>

      <section ref={ref} className="gg-insel" style={{ ['--insel' as string]: `url(${inselVon(gewaehlt.id)})` }}>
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

      {/* Ein Wisch-Karussell statt dreier fester Karten (Robin: „es werden
          wahrscheinlich mehr als 3“): Der gewählte Kurs steht groß in der Mitte,
          die Nachbarn klein daneben; wer wischt, wählt den Kurs, der in der Mitte
          stehen bleibt. */}
      <div
        className="gg-kurse"
        role="radiogroup"
        aria-label="Kurs"
        ref={reihe}
        onScroll={() => {
          window.clearTimeout(wischUhr.current);
          wischUhr.current = window.setTimeout(() => {
            const el = reihe.current;
            if (!el) return;
            const mitte = el.scrollLeft + el.clientWidth / 2;
            let beste: HTMLElement | null = null;
            for (const k of Array.from(el.children) as HTMLElement[]) {
              if (!beste || Math.abs(k.offsetLeft + k.offsetWidth / 2 - mitte) < Math.abs(beste.offsetLeft + beste.offsetWidth / 2 - mitte)) beste = k;
            }
            const id = beste?.dataset.kurs;
            if (id && id !== kurs) onKurs(id);
          }, 140);
        }}
      >
        {KURSE.map((k) => {
          const zu = k.ab > gesamt;
          return (
            <button
              key={k.id}
              type="button"
              role="radio"
              aria-checked={k.id === gewaehlt.id}
              className="gg-kurs"
              data-kurs={k.id}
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
            <button type="button" className="sg-spielen gg-los" onClick={() => setReise(true)}>
              <img src="/hub/start-einstiege/play.webp" alt="" />
              <span>
                <strong>Golf-Reise</strong>
                <small>Allein gegen starke Bots · Sterne sammeln</small>
              </span>
            </button>
            <button type="button" className="sg-holz sg-breit" onClick={onLos}>
              Quick-Play online · {gewaehlt.name}
            </button>
          </>
        ) : (
          <>
            {n < 8 && (
              <div className="gg-auffuellen" role="radiogroup" aria-label="Freie Plätze">
                <span>Freie Plätze ({8 - n})</span>
                <button
                  type="button"
                  role="radio"
                  aria-checked={auffuellen === 'online'}
                  data-an={auffuellen === 'online' || undefined}
                  onClick={() => setAuffuellen('online')}
                >
                  Online-Spieler
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={auffuellen === 'bots'}
                  data-an={auffuellen === 'bots' || undefined}
                  onClick={() => setAuffuellen('bots')}
                >
                  Bots
                </button>
              </div>
            )}
            <button type="button" className="sg-spielen gg-los" onClick={onLos}>
              <img src="/hub/start-einstiege/play.webp" alt="" />
              <span>
                <strong>Los geht’s</strong>
                <small>
                  {auffuellen === 'online' ? 'Online' : 'Mit Bots'} · Gruppe · {gewaehlt.name}
                </small>
              </span>
            </button>
            <button type="button" className="sg-holz sg-breit" onClick={() => setReise(true)}>
              Allein: Golf-Reise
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
                  <Kreuz />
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
