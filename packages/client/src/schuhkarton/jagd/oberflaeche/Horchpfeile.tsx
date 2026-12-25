/**
 * Was das Alien hört, aber gerade nicht im Bild hat: ein Pfeil am Rand, der dorthin zeigt und wieder vergeht. Liegt die Stelle im
 * Bild, zeigt die Szene dort Wellen am Boden, und hier steht nichts.
 */
import { useEffect, useState, type ReactNode } from 'react';

import { t } from '../../../i18n';
import { Pfeilbild } from './Bilder';
import type { Spielquelle } from './lage';

/** So lange bleibt ein Pfeil stehen (ms). */
export const LAUT_MS = 1600;
/** Zwei Geräusche aus derselben Richtung (Grad) sind ein Pfeil, sonst läge bei jedem Schritt einer auf dem anderen. */
const GLEICH = 25;

export interface Horchpfeil { grad: number; /** 0 frisch bis 1 vorbei. */ alter: number }

/** Das Alien schaut immer nach −z: rechts im Bild ist +x, unten ist +z. */
export function horchpfeile(quelle: Spielquelle, jetzt: number): Horchpfeil[] {
  const hand = quelle.sicht()?.alien.hand, pfeile: Horchpfeil[] = [];
  if (!hand) return pfeile;
  for (const l of [...quelle.laute()].reverse()) {
    const alter = (jetzt - l.um) / LAUT_MS;
    if (alter >= 1 || quelle.imBild(l)) continue;
    const grad = (Math.round((Math.atan2(l.x - hand.x, hand.z - l.z) * 180) / Math.PI) + 360) % 360;
    if (!pfeile.some((p) => Math.abs(((p.grad - grad + 540) % 360) - 180) < GLEICH)) pfeile.push({ grad, alter });
  }
  return pfeile;
}

export function Horchpfeile({ quelle }: { quelle: Spielquelle }): ReactNode {
  const [pfeile, setPfeile] = useState<Horchpfeil[]>([]);
  useEffect(() => {
    const uhr = setInterval(() => setPfeile((alt) => { const neu = horchpfeile(quelle, performance.now()); return neu.length || alt.length ? neu : alt; }), 80);
    return () => clearInterval(uhr);
  }, [quelle]);
  return pfeile.map((p) => {
    const w = (p.grad * Math.PI) / 180;
    return (
      <span key={p.grad} className="skj-horch" role="img" aria-label={t('schuhkarton.jagd.geraeusch')}
        style={{ left: `${50 + Math.sin(w) * 43}%`, top: `${50 - Math.cos(w) * 40}%`, opacity: 1 - p.alter ** 3 }}><Pfeilbild grad={p.grad} /></span>
    );
  });
}
