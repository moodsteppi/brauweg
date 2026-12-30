/**
 * Der Wegpunkt der Menschen: ein Zeichen, das über der Stelle schwebt, zu der man als Nächstes muss, mit den Metern bis zum Ziel. Er führt
 * von Tür zu Tür und nicht durch die Mauer, im Schuhkarton von einer Sache zur nächsten. Liegt die Stelle nicht im Bild, klebt er am Rand und zeigt dorthin.
 *
 * Bewegt wird er mit jedem Bild an React vorbei; nur Meter und Zeichen kommen von dort.
 */
import { useEffect, useRef, type MutableRefObject, type ReactNode } from 'react';

import { Ausgangbild, Fragebild, Gesicht, Schluesselbild, TatBild, Torbild, Versteckbild, Werkzeugbild } from './Bilder';
import { farbstil } from './farbstil';
import type { Spielquelle, Ziel } from './lage';
import { zielSatz } from './texte';

export interface Rahmen { b: number; h: number }
export interface Platz { x: number; y: number; /** Klebt am Rand. */ rand: boolean; /** Wohin die Spitze zeigt, 0 = nach oben. */ dreh: number }

/** So hoch über dem Boden hängt die Spitze (Meter), unter der Erde an der Leiter, und so weit über ihr liegt die Mitte des Zeichens (px). */
const HOCH = 1.7, AN_DER_LEITER = -0.8, SPITZE = 38;
/** Wechselt der Punkt, gleitet das Zeichen in dieser Zeit hinüber (s): Man soll sehen, wohin es verschwindet. */
const GLEITEN = 0.14;

export interface Raender { links: number; rechts: number; oben: number; unten: number }
/** Oben liegen Zeit, Karte und Hinweis, unten die Knöpfe. */
const raenderFuer = ({ b, h }: Rahmen): Raender => ({ links: 40, rechts: b - 40, oben: h > b ? Math.min(b <= 340 ? 232 : 206, h * 0.4) : Math.min(170, Math.max(130, h * 0.21)), unten: h - Math.min(170, h * 0.3) });
/** Der Platz des Zeichens in Pixeln. `p` ist die Stelle im Bild (0 bis 1), null hinter der Kamera; dann zählt `grad`. `spitze`: So weit schwebt es über ihr. */
export function platzAmSchirm(p: { x: number; y: number } | null, grad: number, rahmen: Rahmen, { links, rechts, oben, unten }: Raender = raenderFuer(rahmen), spitze = SPITZE): Platz {
  const { b, h } = rahmen;
  if (p) {
    const x = p.x * b, y = p.y * h - spitze;
    if (x >= links && x <= rechts && y >= oben && y <= unten) return { x, y, rand: false, dreh: 180 };
  }
  const mx = (links + rechts) / 2, my = (oben + unten) / 2, w = (grad * Math.PI) / 180;
  let dx = p ? p.x * b - mx : Math.sin(w), dy = p ? p.y * h - spitze - my : -Math.cos(w);
  if (Math.hypot(dx, dy) < 1e-6) { dx = 0; dy = -1; }
  const s = Math.min(dx === 0 ? Infinity : (rechts - mx) / Math.abs(dx), dy === 0 ? Infinity : (unten - my) / Math.abs(dy));
  return { x: mx + dx * s, y: my + dy * s, rand: true, dreh: (Math.atan2(dx, -dy) * 180) / Math.PI };
}

/** Was am Ziel wartet; die Wege aus dem Schuhkarton sehen aus wie auf dem Knopf, der oben erscheint. */
function Zielbild({ ziel: { art, werkzeug } }: { ziel: Ziel }): ReactNode {
  switch (art) {
    case 'schluessel': return <Schluesselbild />;
    case 'tor': return <Torbild />;
    case 'suche': return <Fragebild />;
    case 'werkzeug': return werkzeug ? <Werkzeugbild art={werkzeug} /> : null;
    case 'ausgang': return <Ausgangbild />;
    case 'versteck': return <Versteckbild />;
    case 'streich': return <TatBild art="klirren" />;
    case 'mensch': return <Gesicht id={0} />;
    default: return <TatBild art={art} />;
  }
}

const istKartonweg = (art: Ziel['art']): boolean => art === 'bodenloch' || art === 'wandloch' || art === 'seil';

/** `platz`: Hier hinein schreibt er, wo er gerade ist, damit die kleinen Pfeile zu den Ausgängen ihm ausweichen. */
export function Wegpunkt({ quelle, ziel, platz }: { quelle: Spielquelle; ziel: Ziel; platz?: MutableRefObject<{ x: number; y: number } | null> }): ReactNode {
  const zeichen = useRef<HTMLParagraphElement>(null), jetzt = useRef(ziel);
  jetzt.current = ziel;
  useEffect(() => {
    const el = zeichen.current!, halter = el.parentElement!;
    const rahmen: Rahmen = { b: 0, h: 0 }, miss = (): void => { rahmen.b = halter.clientWidth; rahmen.h = halter.clientHeight; };
    let bild = 0, zuletzt = performance.now(), alt: { x: number; y: number; rand: boolean; punkt: string } | null = null;
    const rest = { x: 0, y: 0 };
    const male = (um: number): void => {
      bild = requestAnimationFrame(male);
      const { weg, grad, unten, hoehe } = jetzt.current, ort = weg[0]!, punkt = `${ort.x} ${ort.z}`, dt = Math.min(0.1, Math.max(0, (um - zuletzt) / 1000));
      zuletzt = um;
      const p = platzAmSchirm(quelle.imBild({ x: ort.x, y: unten ? AN_DER_LEITER : HOCH + hoehe, z: ort.z }), grad, rahmen);
      // Beim Sprung bleibt es erst, wo es war, und holt den Abstand dann auf; beim Umsehen klebt es ohne Verzug an seiner Stelle.
      if (alt && (alt.punkt !== punkt || alt.rand !== p.rand)) { rest.x = alt.x - p.x; rest.y = alt.y - p.y; }
      const bleibt = Math.exp(-dt / GLEITEN);
      rest.x *= bleibt; rest.y *= bleibt;
      alt = { x: p.x + rest.x, y: p.y + rest.y, rand: p.rand, punkt };
      if (platz) platz.current = alt;
      el.style.transform = `translate(${alt.x.toFixed(1)}px, ${alt.y.toFixed(1)}px)`;
      el.style.setProperty('--dreh', `${p.dreh.toFixed(0)}deg`);
      el.dataset.rand = p.rand ? '1' : '0';
    };
    miss();
    window.addEventListener('resize', miss);
    male(performance.now());
    return () => { cancelAnimationFrame(bild); window.removeEventListener('resize', miss); if (platz) platz.current = null; };
  }, [quelle, platz]);
  return (
    <p ref={zeichen} className="skj-wegpunkt" data-art={ziel.art} data-schritt={istKartonweg(ziel.art) ? (ziel.weg.length > 1 ? 'weiter' : 'letzter') : undefined} role="img" aria-label={zielSatz(ziel)}>
      <i /><span style={farbstil(ziel.farbe)}><Zielbild ziel={ziel} /><b data-hinauf={ziel.hinauf || undefined}>{ziel.hinauf && '↑'}{ziel.weit} m</b></span>
    </p>
  );
}
