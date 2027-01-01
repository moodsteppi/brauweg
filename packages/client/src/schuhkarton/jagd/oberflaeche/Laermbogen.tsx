/**
 * Jemand ist auf etwas getreten, das Krach macht: Für einen Augenblick leuchtet der Rand auf der Seite, aus der es kam. Genauer weiß es das
 * Alien nicht, und deshalb steht hier auch kein Pfeil, sondern ein breiter Bogen: „irgendwo dort drüben“.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';

import { richtungsWinkel } from '@brauweg/schuhkarton-kern/jagd/krach';

import { Krachbild } from './Bilder';
import type { Spielquelle } from './lage';

/** So lange leuchtet er (s), und so weit vom Rand steht sein Zeichen (px). */
export const LAERM_S = 2.4;
const RAND_PX = 34;

export interface Laerm { um: number; /** Im Uhrzeigersinn, 0 = nach oben. Das Alien schaut immer nach −z. */ grad: number }
export function laermAus(quelle: Spielquelle): Laerm[] {
  const zeit = quelle.sicht()?.zeit ?? 0;
  return quelle.gehoert().laerm.filter((l) => zeit >= l.um && zeit - l.um < LAERM_S).slice(-3).map(({ um, richtung }) => ({ um, grad: (Math.round(180 - (richtungsWinkel(richtung) * 180) / Math.PI) + 360) % 360 }));
}

/** Von der Hand aus in diese Richtung bis kurz vor den Rand. Alles in Anteilen des Bildes. */
export function laermPlatz(grad: number, von: { x: number; y: number }, { b, h }: { b: number; h: number }): { x: number; y: number } {
  const w = (grad * Math.PI) / 180, dx = Math.sin(w), dy = -Math.cos(w), x = von.x * b, y = von.y * h;
  const bis = (o: number, d: number, lang: number, ab: number): number => (Math.abs(d) < 1e-6 ? Infinity : Math.max(0, ((d > 0 ? lang - ab : ab) - o) / d));
  const s = Math.min(bis(x, dx, b, RAND_PX), bis(y, dy, h, RAND_PX * (dy < 0 ? 2.2 : 1)));
  return { x: (x + dx * s) / b, y: (y + dy * s) / h };
}

const mitte = (n: number): number => Math.min(0.7, Math.max(0.3, n));
export function Laermbogen({ quelle }: { quelle: Spielquelle }): ReactNode {
  const [boegen, setBoegen] = useState<Laerm[]>([]);
  useEffect(() => {
    let zuletzt = '[]';
    const uhr = setInterval(() => { const neu = laermAus(quelle), text = JSON.stringify(neu); if (text !== zuletzt) { zuletzt = text; setBoegen(neu); } }, 60);
    return () => clearInterval(uhr);
  }, [quelle]);
  return <div className="skj-laerm" aria-hidden="true">{boegen.map((l) => <Bogen key={l.um} quelle={quelle} grad={l.grad} />)}</div>;
}
function Bogen({ quelle, grad }: { quelle: Spielquelle; grad: number }): ReactNode {
  // Die Hand läuft weiter, der Krach war aber dort, wo er war: Der Bogen bleibt stehen.
  const [wo] = useState((): CSSProperties => {
    const hand = quelle.sicht()?.alien.hand, p = hand ? quelle.imBild({ x: hand.x, y: 0, z: hand.z }) : null, von = { x: mitte(p?.x ?? 0.5), y: mitte(p?.y ?? 0.5) };
    const z = laermPlatz(grad, von, { b: window.innerWidth, h: window.innerHeight }), prozent = (n: number): string => `${(n * 100).toFixed(1)}%`;
    return { '--x': prozent(von.x), '--y': prozent(von.y), '--grad': `${grad}deg`, '--zx': prozent(z.x), '--zy': prozent(z.y) } as CSSProperties;
  });
  return <div style={wo}><i /><b><Krachbild /></b></div>;
}
