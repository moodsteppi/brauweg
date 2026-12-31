/**
 * Hat das Alien einen Eimer Farbe auf die Hand bekommen, klebt sie ihm kurz am Rand des Bildes und läuft herunter. Die Mitte bleibt frei: Es soll sich ärgern, aber weiter
 * sehen, wo die anderen hinlaufen. Wie lange, sagen die Regeln (`FARBEIMER.geblendet`).
 */
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

import { FARBEIMER } from '@brauweg/schuhkarton-kern/jagd/werte';

import { eimerton } from '../modelle/eimerfarben';
import type { Spielquelle } from './lage';
import './farbrand.css';

/** Wie deutlich sie noch zu sehen ist: sofort ganz, die letzten sieben Zehntel verläuft sie. */
export const deckt = (seit: number, dauer: number = FARBEIMER.geblendet): number => (seit < 0 || seit >= dauer ? 0 : Math.min(1, (dauer - seit) / 0.7));
/** Je Ecke ein Fleck mit ein paar Nasen, von Hand gezeichnet; gespiegelt sieht man nicht, dass es derselbe ist. */
const FLECK = 'M0 0H92Q88 14 74 15q-9 1-9 9 0 7-9 6-8-1-8 6 1 12-7 13-8 0-7-10 0-5-6-4-5 1-5 10 1 20-6 21-7 0-6-14 0-8-5-7Q1 44 0 58Z';
const TROPFEN = [[70, 27, 3.4], [55, 41, 2.6], [31, 62, 3.8], [84, 22, 2], [20, 78, 2.4]] as const;

export function Farbrand({ quelle }: { quelle: Spielquelle }): ReactNode {
  const rand = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let bild = 0, zeit = -1, seit = 0;
    const male = (jetzt: number): void => {
      bild = requestAnimationFrame(male);
      const sicht = quelle.sicht(), stil = rand.current?.style;
      if (!stil) return;
      const b = sicht?.alien.eigen?.bekleckst ?? null;
      if (!sicht || !b) { stil.opacity = '0'; return; }
      if (sicht.zeit !== zeit) { zeit = sicht.zeit; seit = jetzt; }
      // Zwischen zwei Takten läuft die Zeit hier weiter, sonst ruckelte sie.
      const t = sicht.zeit + Math.min(0.15, (jetzt - seit) / 1000) - b.seit;
      stil.opacity = deckt(t).toFixed(3);
      stil.setProperty('--farbe', eimerton(b.farbe));
      stil.setProperty('--laeuft', Math.min(1, Math.max(0, t / FARBEIMER.geblendet)).toFixed(3));
    };
    bild = requestAnimationFrame(male);
    return () => cancelAnimationFrame(bild);
  }, [quelle]);
  return (
    <div className="skj-farbrand" aria-hidden="true" ref={rand} style={{ opacity: 0 }}>
      {['', 'scaleX(-1)', 'scaleY(-1)', 'scale(-1)'].map((dreh, i) => (
        <svg key={dreh} viewBox="0 0 100 100" data-ecke={i} style={{ '--dreh': dreh || 'none' } as CSSProperties}>
          <path d={FLECK} />{TROPFEN.map(([x, y, r]) => <circle key={x} cx={x} cy={y} r={r} />)}
        </svg>
      ))}
    </div>
  );
}
