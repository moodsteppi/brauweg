import { useEffect, useRef, useState } from 'react';

import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { LobbyFigur } from './LobbyFigur';
import { Kreuz, Pfeil, Ueberlage, useHoehe } from './StartGruppe';
import { GolfReise } from './GolfReise';
import { Sterne, inselVon, useKurse } from './golfkurse';
import type { Figur, Teil } from './lobby';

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
  onResume,
  oben,
  sucheLaeuft = false,
}: {
  gruppe: readonly {
    id: string;
    name: string;
    figur: Figur;
    teile?: readonly Teil[];
    fuehrt: boolean;
  }[];
  kurs: string;
  onKurs: (id: string) => void;
  onZurueck: () => void;
  onLos: () => void;
  /** Gesetzt, wenn ein Server da ist: Die Golf-Reise öffnet dann ihren Tisch selbst. */
  onResume?: (gameId: string, tableId: string) => void;
  /** Etwas über den Kursen, z. B. der Suchbalken der Gruppe. */
  oben?: React.ReactNode;
  /** Die Gruppe sucht gerade: kein zweiter Start. */
  sucheLaeuft?: boolean;
}): React.JSX.Element {
  const kurse = useKurse();
  const [regeln, setRegeln] = useState(false);
  const [reise, setReise] = useState(false);
  const reihe = useRef<HTMLDivElement | null>(null);
  const wischUhr = useRef<number | undefined>(undefined);
  const erstesMal = useRef(true);
  const gewaehlt = kurse.find((k) => k.id === kurs) ?? kurse[0]!;
  useEffect(() => {
    const el = reihe.current;
    const karte = el?.querySelector<HTMLElement>(`[data-kurs="${kurs}"]`);
    if (!el || !karte) return;
    // Beim ersten Zeichnen ohne Gleiten, sonst stünde der Kurs erst links und rollte dann herein.
    el.scrollTo?.({ left: karte.offsetLeft + karte.offsetWidth / 2 - el.clientWidth / 2, behavior: erstesMal.current ? 'auto' : 'smooth' });
    erstesMal.current = false;
  }, [kurs]);
  const gesamt = kurse.reduce((s, k) => s + k.sterne, 0);
  const allein = gruppe.length === 1;
  // Bis acht Figuren auf der Grünfläche: eine Reihe bis vier, dann zwei.
  const n = gruppe.length;
  const reihen = n <= 4 ? [gruppe] : [gruppe.slice(0, Math.floor(n / 2)), gruppe.slice(Math.floor(n / 2))];
  const hoehe = n === 1 ? 0.46 : n <= 2 ? 0.38 : n <= 4 ? 0.32 : 0.26;
  const [ref, h] = useHoehe<HTMLElement>();

  if (reise) {
    return <GolfReise kurs={kurs} onKurs={onKurs} onZurueck={() => setReise(false)} onSpielen={onLos} onResume={onResume} />;
  }

  return (
    <div className="gg" data-golf-gruppe="">
      <header className="gg-kopf">
        <button type="button" className="gg-rund" onClick={onZurueck} aria-label={t('sg.zurueck')}>
          <Pfeil />
        </button>
        <div className="gg-titel">
          <h1>{t('game.golf')}</h1>
          <small>{allein ? t('sg.golf.spanne') : tf('sg.golf.gruppe', { n })}</small>
        </div>
        <button type="button" className="gg-rund" onClick={() => setRegeln(true)} aria-label={t('sg.golf.regeln')}>
          ?
        </button>
      </header>

      <section ref={ref} className="gg-insel" style={{ ['--insel' as string]: `url(${inselVon(gewaehlt.id)})` }}>
        <div className="gg-plakette">
          <Sterne n={gewaehlt.sterne} />
          <small>{gewaehlt.bestwert !== null ? tf('sg.golf.bestwert', { n: gewaehlt.bestwert }) : t('sg.golf.keinBestwert')}</small>
        </div>
        <div className="gg-gruppe">
          {reihen.map((reihe, r) => (
            <div key={r} className="gg-reihe" data-hinten={reihen.length > 1 && r === 0 ? '' : undefined}>
              {reihe.map((m) => (
                <span key={m.id} className="gg-mitglied">
                  <LobbyFigur figur={m.figur} teile={m.teile} emote="stand" hoehe={`${Math.round((reihen.length > 1 && r === 0 ? hoehe * 0.88 : hoehe) * h)}px`} />
                  <span className="gg-name">
                    {m.fuehrt && <img src="/hub/krone.png" alt={t('sg.figur.fuehrt')} />}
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
      {oben}
      <div
        className="gg-kurse"
        role="radiogroup"
        aria-label={t('sg.kurs')}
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
        {kurse.map((k) => {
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
                  {tf('sg.golf.freischalten', { n: k.ab })}
                  {!allein && <small>{t('sg.golf.gruppeFrei')}</small>}
                </em>
              ) : (
                <Sterne n={k.sterne} />
              )}
              <small className="gg-loecher">{t('sg.golf.loecher')}</small>
            </button>
          );
        })}
      </div>

      <p className="gg-ziele">
        {tf('sg.golf.ziele', { a: gewaehlt.ziele[0], b: gewaehlt.ziele[1], c: gewaehlt.ziele[2] })}
      </p>

      <div className="gg-fuss">
        {allein ? (
          <>
            <button type="button" className="sg-spielen gg-los" onClick={() => setReise(true)}>
              <img src="/hub/start-einstiege/play.webp" alt="" />
              <span>
                <strong>{t('sg.golfReise')}</strong>
                <small>{t('sg.golf.reiseText')}</small>
              </span>
            </button>
            <button type="button" className="sg-holz sg-breit" onClick={onLos}>
              {tf('sg.golf.quickplay', { kurs: gewaehlt.name })}
            </button>
          </>
        ) : (
          <>
            <button type="button" className="sg-spielen gg-los" onClick={onLos} disabled={sucheLaeuft}>
              <img src="/hub/start-einstiege/play.webp" alt="" />
              <span>
                <strong>{sucheLaeuft ? t('sg.golf.suche') : t('sg.golf.los')}</strong>
                <small>{tf('sg.golf.losText', { kurs: gewaehlt.name })}</small>
              </span>
            </button>
            <button type="button" className="sg-holz sg-breit" onClick={() => setReise(true)}>
              {t('sg.golf.alleinReise')}
            </button>
          </>
        )}
      </div>

      {regeln && (
        <Ueberlage>
          <div className="sg-schleier" onClick={() => setRegeln(false)} role="presentation">
            <div className="sg-blatt" role="dialog" aria-label={t('sg.golf.soGehts')} onClick={(e) => e.stopPropagation()}>
              <header className="sg-blatt-kopf">
                <h2>{t('sg.golf.soGehts')}</h2>
                <button type="button" className="sg-zu" onClick={() => setRegeln(false)} aria-label={t('sg.schliessen')}>
                  <Kreuz />
                </button>
              </header>
              <div className="sg-blatt-inhalt">
                <p className="sg-text">
                  {t('sg.golf.erklaerung1')}
                </p>
                <p className="sg-text">
                  {t('sg.golf.erklaerung2')}
                </p>
              </div>
            </div>
          </div>
        </Ueberlage>
      )}
    </div>
  );
}
