/**
 * Der Wegpunkt der Menschen: ein Zeichen, das über der Stelle schwebt, zu der man als Nächstes muss, mit den Metern bis zum Ziel. Er führt
 * von Tür zu Tür und nicht durch die Mauer. Liegt die Stelle nicht im Bild, klebt er am Rand und zeigt dorthin.
 *
 * Bewegt wird er mit jedem Bild an React vorbei; nur Meter und Zeichen kommen von dort.
 */
import { useEffect, useRef, type ReactNode } from 'react';

import { Ausgangbild, Schluesselbild } from './Bilder';
import type { Spielquelle, Ziel } from './lage';
import { zielSatz } from './texte';

export interface Rahmen { b: number; h: number }
export interface Platz { x: number; y: number; /** Klebt am Rand. */ rand: boolean; /** Wohin die Spitze zeigt, 0 = nach oben. */ dreh: number }

/** So hoch über dem Boden hängt die Spitze (Meter), und so weit über ihr liegt die Mitte des Zeichens (px). */
const HOCH = 1.7, SPITZE = 38;
/** Wechselt der Punkt, gleitet das Zeichen in dieser Zeit hinüber (s): Man soll sehen, wohin es verschwindet. */
const GLEITEN = 0.14;

/** Der Platz des Zeichens in Pixeln. `p` ist die Stelle im Bild (0 bis 1), null hinter der Kamera; dann zählt `grad`. */
export function platzAmSchirm(p: { x: number; y: number } | null, grad: number, { b, h }: Rahmen): Platz {
  // Oben liegen Zeit, Karte und Hinweis, unten die Knöpfe.
  const links = 40, rechts = b - 40, oben = h > b ? Math.min(b <= 340 ? 214 : 188, h * 0.4) : Math.min(170, h * 0.21), unten = h - Math.min(170, h * 0.3);
  if (p) {
    const x = p.x * b, y = p.y * h - SPITZE;
    if (x >= links && x <= rechts && y >= oben && y <= unten) return { x, y, rand: false, dreh: 180 };
  }
  const mx = b / 2, my = (oben + unten) / 2, w = (grad * Math.PI) / 180;
  let dx = p ? p.x * b - mx : Math.sin(w), dy = p ? p.y * h - SPITZE - my : -Math.cos(w);
  if (Math.hypot(dx, dy) < 1e-6) { dx = 0; dy = -1; }
  const s = Math.min(dx === 0 ? Infinity : (rechts - mx) / Math.abs(dx), dy === 0 ? Infinity : (unten - my) / Math.abs(dy));
  return { x: mx + dx * s, y: my + dy * s, rand: true, dreh: (Math.atan2(dx, -dy) * 180) / Math.PI };
}

export function Wegpunkt({ quelle, ziel }: { quelle: Spielquelle; ziel: Ziel }): ReactNode {
  const zeichen = useRef<HTMLParagraphElement>(null), jetzt = useRef(ziel);
  jetzt.current = ziel;
  useEffect(() => {
    const el = zeichen.current!, halter = el.parentElement!;
    const rahmen: Rahmen = { b: 0, h: 0 }, miss = (): void => { rahmen.b = halter.clientWidth; rahmen.h = halter.clientHeight; };
    let bild = 0, zuletzt = performance.now(), alt: { x: number; y: number; rand: boolean; punkt: string } | null = null;
    const rest = { x: 0, y: 0 };
    const male = (um: number): void => {
      bild = requestAnimationFrame(male);
      const { weg, grad } = jetzt.current, ort = weg[0]!, punkt = `${ort.x} ${ort.z}`, dt = Math.min(0.1, Math.max(0, (um - zuletzt) / 1000));
      zuletzt = um;
      const p = platzAmSchirm(quelle.imBild({ x: ort.x, y: HOCH, z: ort.z }), grad, rahmen);
      // Beim Sprung bleibt es erst, wo es war, und holt den Abstand dann auf; beim Umsehen klebt es ohne Verzug an seiner Stelle.
      if (alt && (alt.punkt !== punkt || alt.rand !== p.rand)) { rest.x = alt.x - p.x; rest.y = alt.y - p.y; }
      const bleibt = Math.exp(-dt / GLEITEN);
      rest.x *= bleibt; rest.y *= bleibt;
      alt = { x: p.x + rest.x, y: p.y + rest.y, rand: p.rand, punkt };
      el.style.transform = `translate(${alt.x.toFixed(1)}px, ${alt.y.toFixed(1)}px)`;
      el.style.setProperty('--dreh', `${p.dreh.toFixed(0)}deg`);
      el.dataset.rand = p.rand ? '1' : '0';
    };
    miss();
    window.addEventListener('resize', miss);
    male(performance.now());
    return () => { cancelAnimationFrame(bild); window.removeEventListener('resize', miss); };
  }, [quelle]);
  return (
    <p ref={zeichen} className="skj-wegpunkt" data-art={ziel.art} role="img" aria-label={zielSatz(ziel)}>
      <i /><span>{ziel.art === 'schluessel' ? <Schluesselbild /> : <Ausgangbild />}<b>{ziel.weit} m</b></span>
    </p>
  );
}
