/**
 * Das Zielen von „Golf neu" als eigenes Bauteil: die Fläche über der Bühne,
 * auf der man zieht (docs/GOLF-NEU-PLAN.md, „Kamera und Zielen").
 *
 * Seitlich ziehen dreht die Richtung, nach unten ziehen holt aus, Loslassen
 * schlägt. Die Rechnung dazu steht in `kamera3d.ts` (`zielAus`, `istSchlag`)
 * — hier steht nur, WANN sie läuft. Herausgelöst aus der Stilprobe
 * (proben/golf-neu/ProbeGolfNeu.tsx), damit Probe und Partie dasselbe
 * Zielen haben; so, wie es dort nach dem Review vom 28.11.2026 gebaut ist:
 *
 *  - **Pointer Capture.** Der Finger gehört ab dem Aufsetzen der Fläche,
 *    auch wenn er über einen Knopf oder aus dem Bild zieht.
 *  - **`onLostPointerCapture`.** Geht der Zeiger verloren, ohne dass ein
 *    `pointerup` kommt (Anruf, Systemgeste), bliebe der Zug sonst hängen und
 *    sperrte jeden weiteren. Das zählt als Abbruch, nie als Schlag.
 *  - **Ein Finger.** Ein zweiter Finger, der während des Ziehens aufsetzt,
 *    wird übergangen — er darf den Zug weder übernehmen noch beenden.
 *
 * Die Fläche schreibt in `ziel` (ein Ref, kein Zustand: Die Bühne liest es
 * in jedem Bild) und meldet Kraft und Schlag nach außen. Was ein Loslassen
 * BEDEUTET — Schlag oder gezielte Fähigkeit —, entscheidet der Aufrufer in
 * `onLos`; die Fläche weiß davon nichts.
 */

import { type ReactNode, useCallback, useRef } from 'react';

import type { Zielwissen } from './Buehne';
import { istSchlag, zielAus } from './kamera3d';

interface Zug {
  x: number;
  y: number;
  winkel: number;
  zeiger: number;
}

export function Zielflaeche({
  ziel,
  darf,
  onLos,
  onStand,
  klasse,
  children,
}: {
  ziel: React.MutableRefObject<Zielwissen>;
  /** Darf JETZT gezielt werden? Gefragt beim Aufsetzen — die Antwort gibt der Kern. */
  darf: () => boolean;
  /**
   * Losgelassen mit genug Kraft. Gibt `true` zurück, wenn daraus ein SCHLAG
   * wurde — dann holt der Golfer aus (`schlagUm`).
   */
  onLos: (winkel: number, kraft: number) => boolean;
  /** Kraft und ob gezogen wird — für Kraftanzeige und Hinweise. */
  onStand: (kraft: number, zieht: boolean) => void;
  klasse?: string;
  /** Die Bühne. */
  children: ReactNode;
}): React.JSX.Element {
  const zug = useRef<Zug | null>(null);
  // Als Refs: Die Händler sollen nicht neu entstehen, nur weil der Aufrufer
  // bei jedem Zeichnen neue Pfeilfunktionen übergibt.
  const darfRef = useRef(darf);
  darfRef.current = darf;
  const losRef = useRef(onLos);
  losRef.current = onLos;
  const standRef = useRef(onStand);
  standRef.current = onStand;

  const unten = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): void => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (zug.current !== null || !darfRef.current()) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* Manche Browser verweigern das Fangen; das Ziehen geht trotzdem. */
      }
      zug.current = { x: e.clientX, y: e.clientY, winkel: ziel.current.winkel, zeiger: e.pointerId };
      ziel.current.zieht = true;
      ziel.current.kraft = 0;
      standRef.current(0, true);
    },
    [ziel],
  );

  const bewegt = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): void => {
      const z = zug.current;
      if (z === null || z.zeiger !== e.pointerId) return;
      const stand = zielAus(z.winkel, e.clientX - z.x, e.clientY - z.y);
      ziel.current.winkel = stand.winkel;
      ziel.current.kraft = stand.kraft;
      standRef.current(stand.kraft, true);
    },
    [ziel],
  );

  const los = useCallback(
    (e: React.PointerEvent<HTMLDivElement>, abbruch: boolean): void => {
      const z = zug.current;
      if (z === null || z.zeiger !== e.pointerId) return;
      zug.current = null;
      const wissen = ziel.current;
      // Unter der Mindestkraft ist es ein Abbruch und kein Schlag — genau
      // dafür ist die Schwelle da (dieselbe wie in der Physik).
      if (!abbruch && istSchlag(wissen.kraft)) {
        if (losRef.current(wissen.winkel, wissen.kraft)) wissen.schlagUm = performance.now();
      }
      wissen.zieht = false;
      wissen.kraft = 0;
      standRef.current(0, false);
    },
    [ziel],
  );

  return (
    <div
      className={klasse}
      data-golf-zielflaeche=""
      onPointerDown={unten}
      onPointerMove={bewegt}
      onPointerUp={(e) => los(e, false)}
      onPointerCancel={(e) => los(e, true)}
      onLostPointerCapture={(e) => los(e, true)}
    >
      {children}
    </div>
  );
}

/**
 * Die Übersicht (ganze Bahn von oben), solange der Knopf gehalten wird.
 *
 * Sie gehört dem Finger, der sie aufgemacht hat: Ein zweiter Finger, der
 * kommt und geht, darf sie nicht schließen. Die vier Händler gehören an den
 * Knopf.
 */
export function useUebersichtHalten(ziel: React.MutableRefObject<Zielwissen>): {
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => void;
} {
  const zeiger = useRef<number | null>(null);
  const an = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>): void => {
      if (zeiger.current !== null) return;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        /* Ohne Fangen endet die Übersicht beim Verlassen des Knopfs — auch gut. */
      }
      zeiger.current = e.pointerId;
      ziel.current.uebersicht = true;
    },
    [ziel],
  );
  const aus = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>): void => {
      if (zeiger.current !== e.pointerId) return;
      zeiger.current = null;
      ziel.current.uebersicht = false;
    },
    [ziel],
  );
  return { onPointerDown: an, onPointerUp: aus, onPointerCancel: aus, onLostPointerCapture: aus };
}
