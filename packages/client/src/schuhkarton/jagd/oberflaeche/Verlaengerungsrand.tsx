/**
 * Der rote Rand in der Verlängerung: Er pulsiert, erst ruhig wie ein Herzschlag, dann immer schneller, und rückt dabei weiter ins Bild. Auf jedem Gerät schlägt er im
 * selben Takt, denn gerechnet wird er allein aus der Restzeit.
 */
import { useEffect, useRef, type ReactNode } from 'react';

import type { Spielquelle } from './lage';

/** Schläge je Sekunde am Anfang und am Ende. Schneller als dreimal in der Sekunde soll nichts Großes blinken, das kann Anfälle auslösen. */
export const SCHLAEGE = { anfang: 0.5, ende: 2.4 } as const;
/** So viel von einem Schlag geht er an, danach klingt er ab. */
const ANSTIEG = 0.22;
/** Dazwischen ist er nie ganz weg, und jeder Schlag geht so hoch: am Anfang und am Ende. */
const TIEF = [0.22, 0.4] as const, HOCH = [0.62, 1] as const;

const misch = (a: number, b: number, w: number): number => a + (b - a) * w;
const weich = (w: number): number => w * w * (3 - 2 * w);
/** Wie weit die Verlängerung ist, 0 bis 1. */
const anteil = (rest: number, dauer: number): number => Math.min(1, Math.max(0, 1 - rest / dauer));
/** Der wievielte Schlag gerade läuft, mit Bruchteil. Das Tempo wächst mit dem Quadrat der Zeit: Lange bleibt es ruhig, erst zum Schluss wird es hektisch. */
export function schlag(rest: number, dauer: number): number {
  const w = anteil(rest, dauer);
  return dauer * (SCHLAEGE.anfang * w + ((SCHLAEGE.ende - SCHLAEGE.anfang) * w ** 3) / 3);
}
/** Wie kräftig er gerade leuchtet, 0 bis 1. Wer weniger Bewegung will, bei dem wird er nur langsam stärker. */
export function leuchten(rest: number, dauer: number, ruhig = false): number {
  const w = anteil(rest, dauer), tief = misch(...TIEF, w), hoch = misch(...HOCH, w), t = schlag(rest, dauer) % 1;
  return ruhig ? (tief + hoch) / 2 : misch(tief, hoch, t < ANSTIEG ? weich(t / ANSTIEG) : 1 - weich((t - ANSTIEG) / (1 - ANSTIEG)));
}

export function Verlaengerungsrand({ quelle }: { quelle: Spielquelle }): ReactNode {
  const rand = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ruhig = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let bild = 0, zuletzt = -1, seit = 0;
    const male = (jetzt: number): void => {
      bild = requestAnimationFrame(male);
      const uhr = quelle.sicht()?.uhr, stil = rand.current?.style;
      if (!uhr || !stil) return;
      if (uhr.rest !== zuletzt) { zuletzt = uhr.rest; seit = jetzt; }
      // Zwischen zwei Takten läuft die Zeit hier weiter, sonst ruckelte er.
      const rest = Math.max(0, uhr.rest - Math.min(0.15, (jetzt - seit) / 1000));
      stil.opacity = leuchten(rest, uhr.verlaengerung, ruhig).toFixed(3);
      stil.transform = `scale(${misch(1.22, 1, anteil(rest, uhr.verlaengerung)).toFixed(4)})`;
    };
    bild = requestAnimationFrame(male);
    return () => cancelAnimationFrame(bild);
  }, [quelle]);
  return <div className="skj-rotrand" aria-hidden="true"><div ref={rand} /></div>;
}
