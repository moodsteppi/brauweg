/**
 * Wertung im Cup (Robin, 07.12.2026, nach Mario Kart: „Leaderboard und eine Punktanzeige … in einem Cup auch
 * zwischendurch, dass es dann so über die Runden hinweg läuft“). Erst steht die Liste nach dem alten Stand,
 * jeder mit seinem „+15“ aus dem gerade gefahrenen Rennen; dann zählen die Punkte hoch, und die Zeilen gleiten
 * an ihren neuen Platz. Dieselbe Liste dient nach dem letzten Rennen als Endwertung.
 *
 * Gerechnet wird hier nichts, was der Server weiß: Punkte, Zuwachs und Endstand kommen aus der Sicht
 * (`cup.punkte`, `cup.zuletzt`, `ausgang`); der alte Stand ist ihr Unterschied.
 */

import { useEffect, useState } from 'react';

import { figurVonSkin } from '../../spind/skin';
import { portraitVon } from '../../startseite/lobby';
import stil from './kart.module.css';
import type { KartCup } from './sicht';

export interface Cupfahrer {
  name: string;
  figur: string;
  farbe: string;
}

/** Höhe einer Zeile samt Abstand in px — die Zeilen stehen absolut, damit sie zu ihrem neuen Platz gleiten können. */
const ZEILE = 36;

export function Cupwertung({
  cup,
  fahrer,
  ich,
  weg,
  folge,
}: {
  cup: KartCup;
  fahrer: readonly Cupfahrer[];
  ich: number;
  /** Ausgestiegene: stehen unten, ohne Zuwachs. */
  weg: readonly number[];
  /** Endstand vom Server (nach dem letzten Rennen); sonst sortiert die Liste nach Punkten. */
  folge?: readonly number[];
}): React.JSX.Element {
  // Zwei Schritte: 0 = alter Stand mit „+X“, 1 = hochgezählt und neu sortiert.
  const [schritt, setSchritt] = useState(0);
  const [zaehler, setZaehler] = useState(0);
  useEffect(() => {
    setSchritt(0);
    setZaehler(0);
    const a = setTimeout(() => setSchritt(1), 1300);
    return () => clearTimeout(a);
  }, [cup.rennen.length]);
  // Hochzählen in kleinen Schritten über 0,8 s.
  useEffect(() => {
    if (schritt !== 1) return;
    const t0 = performance.now();
    let id = 0;
    const lauf = (): void => {
      const p = Math.min(1, (performance.now() - t0) / 800);
      setZaehler(p);
      if (p < 1) id = requestAnimationFrame(lauf);
    };
    id = requestAnimationFrame(lauf);
    return () => cancelAnimationFrame(id);
  }, [schritt]);

  const sitze = fahrer.map((_, i) => i);
  const alt = (s: number): number => (cup.punkte[s] ?? 0) - (cup.zuletzt[s] ?? 0);
  const neu = (s: number): number => cup.punkte[s] ?? 0;
  const ordnen = (wert: (s: number) => number): number[] => {
    const da = sitze.filter((s) => !weg.includes(s)).sort((a, b) => wert(b) - wert(a) || a - b);
    return [...da, ...sitze.filter((s) => weg.includes(s))];
  };
  const vorher = ordnen(alt);
  const nachher = folge && folge.length === sitze.length ? [...folge] : ordnen(neu);
  const reihe = schritt === 0 ? vorher : nachher;
  // Plätze wie in der Wertung: gleiche Punkte, gleicher Platz.
  const platzVon = (s: number): number => {
    const wert = schritt === 0 ? alt : neu;
    return reihe.findIndex((x) => wert(x) === wert(s)) + 1;
  };

  return (
    <ol className={stil.cupliste} style={{ height: sitze.length * ZEILE }}>
      {sitze.map((s) => {
        const f = fahrer[s]!;
        const z = cup.zuletzt[s] ?? 0;
        const stand = schritt === 0 ? alt(s) : Math.round(alt(s) + z * zaehler);
        return (
          <li
            key={s}
            data-ich={s === ich ? '' : undefined}
            data-weg={weg.includes(s) ? '' : undefined}
            data-platz={weg.includes(s) ? undefined : Math.min(platzVon(s), 4)}
            style={{ transform: `translateY(${reihe.indexOf(s) * ZEILE}px)`, '--i': vorher.indexOf(s) } as React.CSSProperties}
          >
            <span>{weg.includes(s) ? '–' : platzVon(s)}</span>
            <img className={stil.gesicht} src={portraitVon(figurVonSkin(`skin-${f.figur}`))} style={{ borderColor: f.farbe }} alt="" draggable={false} />
            <b>{f.name}</b>
            {z > 0 && (
              <i data-weg={schritt === 1 && zaehler >= 1 ? '' : undefined} aria-label={`plus ${z}`}>
                +{z}
              </i>
            )}
            <em>{stand}</em>
          </li>
        );
      })}
    </ol>
  );
}
