/**
 * Zoomen und Verschieben der Arena im Kampf (Robin, 28.11.2026:
 * „Reinzoomen und rauszoomen soll gehen, kannst die Karte ja etwas
 * vergroessern, aber nur begrenzt, rauszoomen eben wie die Karte ist").
 *
 * Zwei Finger zoomen, ein Finger verschiebt (nur wenn hineingezoomt ist),
 * doppelt tippen springt zwischen ganz und doppelt. Am Rechner das Mausrad.
 *
 * DIE GRENZEN SIND DIE ANSAGE: nie kleiner als die ganze Arena (`ZOOM_MIN`
 * = 1) und nie so verschoben, dass ihr Rand ins Bild rutscht. Wer weiter
 * herauszoomt oder an den Rand zieht, bleibt einfach stehen. Hinein geht es
 * bis `ZOOM_MAX` — weiter waere eine Figur groesser als der Bildschirm.
 *
 * Eine reine Rechnung (`begrenze`) und ein Haken drumherum, damit die Grenzen
 * ohne Finger pruefbar sind.
 */

import { useCallback, useRef, useState } from 'react';
import { pcZoom } from '../../../pc-gross';

export const ZOOM_MIN = 1;
export const ZOOM_MAX = 2.2;
/** Doppeltippen springt auf diese Stufe (und wieder zurueck). */
export const ZOOM_DOPPELTIPP = 2;
const DOPPELTIPP_MS = 300;

export interface Zoomstand {
  readonly skala: number;
  /** Verschiebung in Pixeln, von der Mitte aus. */
  readonly x: number;
  readonly y: number;
}

export const GANZ: Zoomstand = { skala: 1, x: 0, y: 0 };

/**
 * Skala und Verschiebung in die Grenzen bringen. `breite` und `hoehe` sind
 * die der Arena ungezoomt: Um die Mitte gezoomt ragt sie auf jeder Seite um
 * `(skala - 1) / 2` ihrer Groesse ueber — genau so weit darf man schieben,
 * ohne dass ihr Rand hereinkommt.
 */
export function begrenze(stand: Zoomstand, breite: number, hoehe: number): Zoomstand {
  const skala = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, stand.skala));
  const randX = ((skala - 1) * breite) / 2;
  const randY = ((skala - 1) * hoehe) / 2;
  return {
    skala,
    // `+ 0` macht aus einer -0 eine 0 — sonst stuende im Stil `-0px`, und
    // zwei gleiche Staende waeren fuer einen Vergleich verschieden.
    x: Math.min(randX, Math.max(-randX, stand.x)) + 0,
    y: Math.min(randY, Math.max(-randY, stand.y)) + 0,
  };
}

interface Finger {
  x: number;
  y: number;
}

export interface Zoom {
  readonly stand: Zoomstand;
  /** Fuer die Arena selbst: die Verschiebung und Skala. */
  readonly stil: React.CSSProperties;
  /** Fuer die Flaeche, die die Finger faengt (der Rahmen um die Arena). */
  readonly rufe: React.HTMLAttributes<HTMLElement>;
  /** Die Arena, an deren Groesse die Grenzen haengen. */
  readonly arena: React.RefObject<HTMLDivElement | null>;
  readonly zuruecksetzen: () => void;
}

export function useZoom(): Zoom {
  const [stand, setStand] = useState<Zoomstand>(GANZ);
  const arena = useRef<HTMLDivElement | null>(null);
  const finger = useRef(new Map<number, Finger>());
  /** Stand und Fingerabstand beim Beginn einer Zwei-Finger-Geste. */
  const zange = useRef<{ abstand: number; mitte: Finger; stand: Zoomstand } | null>(null);
  const letzterTipp = useRef(0);
  const bewegt = useRef(false);

  const groesse = (): { breite: number; hoehe: number } => ({
    breite: arena.current?.offsetWidth ?? 0,
    hoehe: arena.current?.offsetHeight ?? 0,
  });
  const setze = useCallback((neu: Zoomstand): void => {
    const { breite, hoehe } = groesse();
    setStand(begrenze(neu, breite, hoehe));
  }, []);

  const abstandUndMitte = (): { abstand: number; mitte: Finger } | null => {
    const [a, b] = [...finger.current.values()];
    if (!a || !b) return null;
    return {
      abstand: Math.hypot(a.x - b.x, a.y - b.y),
      mitte: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };

  const rufe: React.HTMLAttributes<HTMLElement> = {
    onPointerDown: (e) => {
      finger.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      bewegt.current = false;
      try {
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
      } catch {
        // Manche Browser werfen bei einem Zeiger, der schon weg ist — egal.
      }
      if (finger.current.size === 2) {
        const am = abstandUndMitte();
        if (am) zange.current = { ...am, stand };
      }
    },
    onPointerMove: (e) => {
      const vorher = finger.current.get(e.pointerId);
      if (!vorher) return;
      const jetzt = { x: e.clientX, y: e.clientY };
      finger.current.set(e.pointerId, jetzt);
      if (Math.hypot(jetzt.x - vorher.x, jetzt.y - vorher.y) > 2) bewegt.current = true;
      if (finger.current.size >= 2 && zange.current) {
        const am = abstandUndMitte();
        if (!am || zange.current.abstand === 0) return;
        const z = zange.current;
        setze({
          skala: z.stand.skala * (am.abstand / z.abstand),
          // Zeiger in Bildschirmpixeln, Verschiebung im (am PC gezoomten) Baum.
          x: z.stand.x + (am.mitte.x - z.mitte.x) / pcZoom(),
          y: z.stand.y + (am.mitte.y - z.mitte.y) / pcZoom(),
        });
        return;
      }
      if (finger.current.size === 1 && stand.skala > 1) {
        setze({ ...stand, x: stand.x + (jetzt.x - vorher.x) / pcZoom(), y: stand.y + (jetzt.y - vorher.y) / pcZoom() });
      }
    },
    onPointerUp: (e) => {
      finger.current.delete(e.pointerId);
      if (finger.current.size < 2) zange.current = null;
      if (bewegt.current || finger.current.size > 0) return;
      // Doppelt tippen: ganz <-> doppelt.
      const jetzt = Date.now();
      if (jetzt - letzterTipp.current < DOPPELTIPP_MS) {
        letzterTipp.current = 0;
        setze(stand.skala > 1 ? GANZ : { skala: ZOOM_DOPPELTIPP, x: 0, y: 0 });
      } else {
        letzterTipp.current = jetzt;
      }
    },
    onPointerCancel: (e) => {
      finger.current.delete(e.pointerId);
      if (finger.current.size < 2) zange.current = null;
    },
    onWheel: (e) => {
      if (e.deltaY === 0) return;
      setze({ ...stand, skala: stand.skala * Math.exp(-e.deltaY * 0.0015) });
    },
  };

  return {
    stand,
    stil: {
      transform: `translate(${stand.x}px, ${stand.y}px) scale(${stand.skala})`,
    },
    rufe,
    arena,
    zuruecksetzen: () => setStand(GANZ),
  };
}
