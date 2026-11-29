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
 *  - **Ohne Capture hilft das Fenster.** Verweigert der Browser das Fangen
 *    (`setPointerCapture` wirft), kommt ein Loslassen außerhalb der Fläche
 *    nie bei ihr an — der Zug bliebe hängen und sperrte jeden weiteren.
 *    Dann horchen für die Dauer des Zugs Händler am `window` mit.
 *  - **`onLostPointerCapture`.** Geht der Zeiger verloren, ohne dass ein
 *    `pointerup` kommt (Anruf, Systemgeste), bliebe der Zug sonst hängen und
 *    sperrte jeden weiteren. Das zählt als Abbruch, nie als Schlag.
 *  - **Zwei Finger drehen die Kamera** (Robin, 29.11.2026), am Rechner die
 *    rechte Maustaste. Setzt der zweite Finger während des Zielens auf,
 *    bricht das Zielen ab — nie ein Schlag — und beide Finger drehen den
 *    Blick um den Ball (`blickDreh`). Wer danach mit einem Finger zielt,
 *    zielt dorthin, wohin er gerade schaut: Die Drehung geht beim Aufsetzen
 *    in den Winkel über. Bis dahin wurde ein zweiter Finger übergangen.
 *  - **Ein Zug gehört zu seinem Loch** (`loch`). Wer vor dem Lochende
 *    aufsetzt und erst nach der Scorepause loslässt, schlüge sonst auf der
 *    NÄCHSTEN Bahn — aus einer Richtung, die für die alte gedacht war. Beim
 *    Lochwechsel bricht der Zug ab, samt Kraftanzeige.
 *
 * Die Fläche schreibt in `ziel` (ein Ref, kein Zustand: Die Bühne liest es
 * in jedem Bild) und meldet Kraft und Schlag nach außen. Was ein Loslassen
 * BEDEUTET — Schlag oder gezielte Fähigkeit —, entscheidet der Aufrufer in
 * `onLos`; die Fläche weiß davon nichts.
 */

import { type ReactNode, useCallback, useEffect, useRef } from 'react';

import type { Zielwissen } from './Buehne';
import { istSchlag, zielAus } from './kamera3d';

/** Wie weit die Kamera je Pixel dreht, den die Finger seitlich wandern. */
export const KAMERA_DREH_JE_PIXEL = 0.01;

interface Zug {
  x: number;
  y: number;
  /** Wo der Finger zuletzt war — falls ein zweiter dazukommt und die Drehung beginnt. */
  letztX: number;
  winkel: number;
  zeiger: number;
  /** Das Loch beim Aufsetzen — losgelassen auf einem anderen ist es kein Schlag. */
  loch: number | undefined;
}

/** Eine Kameradrehung: die beteiligten Zeiger (Kennung → letztes x) und der Anker. */
interface Dreh {
  zeiger: Map<number, number>;
  startMitte: number;
  startDreh: number;
}

function mitte(zeiger: Map<number, number>): number {
  let summe = 0;
  for (const x of zeiger.values()) summe += x;
  return zeiger.size > 0 ? summe / zeiger.size : 0;
}

/** Was die Händler von einem Zeigerereignis brauchen — von React wie vom `window`. */
interface Zeiger {
  pointerId: number;
  clientX: number;
  clientY: number;
}

/** Händler am Fenster, solange ein Zug ohne Capture läuft. Gibt das Abmelden zurück. */
function horcheAmFenster(
  bewegt: (e: Zeiger) => void,
  los: (e: Zeiger, abbruch: boolean) => void,
): () => void {
  const hoch = (e: PointerEvent): void => los(e, false);
  const weg = (e: PointerEvent): void => los(e, true);
  window.addEventListener('pointermove', bewegt);
  window.addEventListener('pointerup', hoch);
  window.addEventListener('pointercancel', weg);
  return () => {
    window.removeEventListener('pointermove', bewegt);
    window.removeEventListener('pointerup', hoch);
    window.removeEventListener('pointercancel', weg);
  };
}

export function Zielflaeche({
  ziel,
  darf,
  onLos,
  onStand,
  loch,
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
  /** Das laufende Loch. Wechselt es, bricht ein laufender Zug ab. */
  loch?: number;
  klasse?: string;
  /** Die Bühne. */
  children: ReactNode;
}): React.JSX.Element {
  const zug = useRef<Zug | null>(null);
  const dreh = useRef<Dreh | null>(null);
  /** Finger, die liegen, ohne zu zielen (Kennung → letztes x) — der erste von zwei Drehfingern. */
  const wartend = useRef(new Map<number, number>());
  /** Abmelden der Fensterhändler, solange welche hängen. */
  const fensterAus = useRef<(() => void) | null>(null);
  /** Abmelden der Fensterhändler der Drehung — sie hängen, solange gedreht wird. */
  const drehAus = useRef<(() => void) | null>(null);
  // Als Refs: Die Händler sollen nicht neu entstehen, nur weil der Aufrufer
  // bei jedem Zeichnen neue Pfeilfunktionen übergibt.
  const darfRef = useRef(darf);
  darfRef.current = darf;
  const losRef = useRef(onLos);
  losRef.current = onLos;
  const standRef = useRef(onStand);
  standRef.current = onStand;
  const lochRef = useRef(loch);
  lochRef.current = loch;

  /** Den Zug beenden, ohne zu schlagen — Kraft weg, Anzeige aus. */
  const raeumeAuf = useCallback((): void => {
    zug.current = null;
    fensterAus.current?.();
    fensterAus.current = null;
    ziel.current.zieht = false;
    ziel.current.kraft = 0;
    standRef.current(0, false);
  }, [ziel]);

  const bewegt = useCallback(
    (e: Zeiger): void => {
      const d = dreh.current;
      if (d !== null && d.zeiger.has(e.pointerId)) {
        d.zeiger.set(e.pointerId, e.clientX);
        ziel.current.blickDreh = d.startDreh - (mitte(d.zeiger) - d.startMitte) * KAMERA_DREH_JE_PIXEL;
        return;
      }
      if (wartend.current.has(e.pointerId)) {
        wartend.current.set(e.pointerId, e.clientX);
        return;
      }
      const z = zug.current;
      if (z === null || z.zeiger !== e.pointerId) return;
      z.letztX = e.clientX;
      const stand = zielAus(z.winkel, e.clientX - z.x, e.clientY - z.y);
      ziel.current.winkel = stand.winkel;
      ziel.current.kraft = stand.kraft;
      standRef.current(stand.kraft, true);
    },
    [ziel],
  );

  const los = useCallback(
    (e: Zeiger, abbruch: boolean): void => {
      const d = dreh.current;
      if (d !== null && d.zeiger.has(e.pointerId)) {
        d.zeiger.delete(e.pointerId);
        if (d.zeiger.size === 0) {
          dreh.current = null;
          drehAus.current?.();
          drehAus.current = null;
        } else {
          // Der verbliebene Finger dreht weiter, ab hier — ohne Sprung.
          d.startMitte = mitte(d.zeiger);
          d.startDreh = ziel.current.blickDreh ?? 0;
        }
        return;
      }
      if (wartend.current.delete(e.pointerId)) return;
      const z = zug.current;
      if (z === null || z.zeiger !== e.pointerId) return;
      const wissen = ziel.current;
      // Unter der Mindestkraft ist es ein Abbruch und kein Schlag — genau
      // dafür ist die Schwelle da (dieselbe wie in der Physik). Auf einem
      // anderen Loch als beim Aufsetzen auch.
      if (!abbruch && z.loch === lochRef.current && istSchlag(wissen.kraft)) {
        zug.current = null;
        if (losRef.current(wissen.winkel, wissen.kraft)) wissen.schlagUm = performance.now();
      }
      raeumeAuf();
    },
    [ziel, raeumeAuf],
  );

  /**
   * Eine Drehung beginnen oder um einen Zeiger erweitern. Die Händler am
   * Fenster hängen IMMER mit: Mit Fangen kommt ein Ereignis doppelt an, und
   * beides ist gleichgültig (x setzen, Zeiger streichen); ohne Fangen käme
   * ein Loslassen neben der Fläche sonst nie an, und die Drehung hinge.
   */
  const drehe = useCallback(
    (neu: [number, number][]): void => {
      const d = dreh.current ?? { zeiger: new Map<number, number>(), startMitte: 0, startDreh: 0 };
      for (const [id, x] of neu) d.zeiger.set(id, x);
      d.startMitte = mitte(d.zeiger);
      d.startDreh = ziel.current.blickDreh ?? 0;
      dreh.current = d;
      if (drehAus.current === null) drehAus.current = horcheAmFenster(bewegt, los);
    },
    [ziel, bewegt, los],
  );

  const unten = useCallback(
    (e: React.PointerEvent<HTMLDivElement>): void => {
      const fange = (): void => {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // Die Fensterhändler der Drehung fangen das Loslassen auf.
        }
      };
      // Rechte Maustaste: drehen, nie zielen.
      if (e.pointerType === 'mouse' && e.button === 2) {
        fange();
        drehe([[e.pointerId, e.clientX]]);
        return;
      }
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      // Dreht schon jemand, dreht dieser Finger mit.
      if (dreh.current !== null) {
        fange();
        drehe([[e.pointerId, e.clientX]]);
        return;
      }
      // Ein zweiter Finger beim Zielen: Zielen ab (kein Schlag), beide drehen.
      const z = zug.current;
      if (z !== null) {
        if (z.zeiger === e.pointerId) return;
        const erster: [number, number] = [z.zeiger, z.letztX];
        raeumeAuf();
        fange();
        drehe([erster, [e.pointerId, e.clientX]]);
        return;
      }
      if (!darfRef.current()) {
        // Gerade kein Zielen (der Ball rollt): Den Finger trotzdem merken —
        // kommt ein zweiter dazu, drehen beide die Kamera.
        fange();
        wartend.current.set(e.pointerId, e.clientX);
        if (wartend.current.size >= 2) {
          drehe([...wartend.current]);
          wartend.current.clear();
        }
        return;
      }
      // Wohin man gerade schaut, dorthin zielt man.
      const wissen = ziel.current;
      if (wissen.blickDreh) {
        wissen.winkel += wissen.blickDreh;
        wissen.blickDreh = 0;
      }
      let gefangen = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        gefangen = false;
      }
      zug.current = {
        x: e.clientX,
        y: e.clientY,
        letztX: e.clientX,
        winkel: wissen.winkel,
        zeiger: e.pointerId,
        loch: lochRef.current,
      };
      if (!gefangen) fensterAus.current = horcheAmFenster(bewegt, los);
      wissen.zieht = true;
      wissen.kraft = 0;
      standRef.current(0, true);
    },
    [ziel, bewegt, los, drehe, raeumeAuf],
  );

  /* Lochwechsel: ein laufender Zug ist vorbei. Am Schlüssel, dem Loch. */
  useEffect(() => {
    if (zug.current !== null && zug.current.loch !== loch) raeumeAuf();
    // Auf der neuen Bahn steht der Blick wieder hinter dem Ball.
    ziel.current.blickDreh = 0;
  }, [loch, raeumeAuf, ziel]);

  /* Beim Abbau keine Fensterhändler zurücklassen. */
  useEffect(
    () => () => {
      fensterAus.current?.();
      fensterAus.current = null;
      drehAus.current?.();
      drehAus.current = null;
    },
    [],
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
      // Die rechte Maustaste dreht die Kamera; ein Kontextmenü stünde nur im Weg.
      onContextMenu={(e) => e.preventDefault()}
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
 * Knopf. Verweigert der Browser das Fangen, endet sie über einen Händler am
 * Fenster — sonst bliebe sie offen, wenn der Finger neben dem Knopf hochgeht.
 */
export function useUebersichtHalten(ziel: React.MutableRefObject<Zielwissen>): {
  onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => void;
  onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => void;
} {
  const zeiger = useRef<number | null>(null);
  const fensterAus = useRef<(() => void) | null>(null);
  const aus = useCallback(
    (e: { pointerId: number }): void => {
      if (zeiger.current !== e.pointerId) return;
      zeiger.current = null;
      fensterAus.current?.();
      fensterAus.current = null;
      ziel.current.uebersicht = false;
    },
    [ziel],
  );
  const an = useCallback(
    (e: React.PointerEvent<HTMLButtonElement>): void => {
      if (zeiger.current !== null) return;
      let gefangen = true;
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        gefangen = false;
      }
      zeiger.current = e.pointerId;
      ziel.current.uebersicht = true;
      if (!gefangen) {
        window.addEventListener('pointerup', aus);
        window.addEventListener('pointercancel', aus);
        fensterAus.current = () => {
          window.removeEventListener('pointerup', aus);
          window.removeEventListener('pointercancel', aus);
        };
      }
    },
    [ziel, aus],
  );
  useEffect(
    () => () => {
      fensterAus.current?.();
      fensterAus.current = null;
    },
    [],
  );
  return { onPointerDown: an, onPointerUp: aus, onPointerCancel: aus, onLostPointerCapture: aus };
}
