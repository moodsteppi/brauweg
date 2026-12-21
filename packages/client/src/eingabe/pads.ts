/**
 * Controller lesen (Gamepad-Schnittstelle des Browsers, siehe belegung.ts).
 *
 * Die Schnittstelle meldet nichts von selbst, man fragt sie je Bild ab. Ein
 * Controller taucht außerdem erst auf, nachdem einmal ein Knopf gedrückt
 * wurde — das ist Absicht des Browsers (sonst ließe sich ein Gerät daran
 * wiedererkennen), deshalb heißt es überall „drück einen Knopf".
 */

import { useEffect, useRef, useState } from 'react';

import { belegung, controllerFrei, type PadTaste } from './belegung';

/** Unter diesem Ausschlag zählt ein Stick als Mitte — alte Controller zittern. */
const TOTZONE = 0.18;

export function padsJetzt(): Gamepad[] {
  try {
    return [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p && p.connected);
  } catch {
    return [];
  }
}

export function padNachIndex(index: number): Gamepad | null {
  return padsJetzt().find((p) => p.index === index) ?? null;
}

/** Wie weit ist eine Belegung gedrückt, 0 bis 1 (Sticks stufenlos, Knöpfe 0 oder 1, Trigger dazwischen). */
export function staerke(pad: Gamepad, t: PadTaste): number {
  if ('knopf' in t) {
    const k = pad.buttons[t.knopf];
    // Trigger melden ihren Weg in `value`; ein Knopf ohne Wert (manche Controller) zählt über `pressed`.
    return k ? (k.value > 0 ? k.value : k.pressed ? 1 : 0) : 0;
  }
  const wert = (pad.axes[t.achse] ?? 0) * t.richtung;
  return wert <= TOTZONE ? 0 : Math.min(1, (wert - TOTZONE) / (1 - TOTZONE));
}

export function gedrueckt(pad: Gamepad, liste: readonly PadTaste[]): boolean {
  return liste.some((t) => staerke(pad, t) > 0.5);
}

/** Irgendeine Eingabe am Controller — fürs Neu-Belegen in den Einstellungen. */
export function ersteEingabe(pad: Gamepad): PadTaste | null {
  for (let k = 0; k < pad.buttons.length; k++) if (pad.buttons[k]!.pressed) return { knopf: k };
  for (let a = 0; a < pad.axes.length; a++) {
    const v = pad.axes[a] ?? 0;
    if (Math.abs(v) > 0.7) return { achse: a, richtung: v < 0 ? -1 : 1 };
  }
  return null;
}

/**
 * Welcher Hersteller — nur für Namen und für Beitreten/Verlassen. Die Kennung
 * liefert jeder Browser anders: Chrome „Xbox Wireless Controller (STANDARD
 * GAMEPAD Vendor: 045e …)“, Firefox „045e-0b13-Xbox Wireless Controller“,
 * deshalb zählen Herstellernummer UND Name.
 */
export type PadFamilie = 'xbox' | 'playstation' | 'nintendo' | 'andere';

export function padFamilie(id: string): PadFamilie {
  const k = id.toLowerCase();
  if (/057e|nintendo|pro controller|joy-?con|switch/.test(k)) return 'nintendo';
  if (/054c|dualsense|dualshock|playstation|sony|ps[345]/.test(k)) return 'playstation';
  if (/045e|xbox|xinput|microsoft/.test(k)) return 'xbox';
  return 'andere';
}

export const FAMILIEN_NAME: Record<PadFamilie, string> = {
  xbox: 'Xbox',
  playstation: 'PlayStation',
  nintendo: 'Switch',
  andere: 'Controller',
};

/**
 * Mitfahren und Aussteigen in der Lobby. Die Schnittstelle zählt Knöpfe nach
 * ihrer Lage (0 = unten, 1 = rechts), Nintendo beschriftet sie aber andersherum:
 * Dort ist rechts „A“ und unten „B“. Damit „Drück A“ auf jedem Controller
 * stimmt, tauschen die beiden bei Nintendo. Start/Menü (9) tritt überall bei.
 */
export function beitrittsKnoepfe(f: PadFamilie): { rein: number[]; raus: number[]; reinName: string; rausName: string } {
  if (f === 'nintendo') return { rein: [1, 9], raus: [0], reinName: 'A', rausName: 'B' };
  if (f === 'playstation') return { rein: [0, 9], raus: [1], reinName: '✕', rausName: '○' };
  return { rein: [0, 9], raus: [1], reinName: 'A', rausName: 'B' };
}

export interface KartPad {
  /** −1 bis 1, stufenlos am Stick. */
  lenken: number;
  drift: boolean;
  bremse: boolean;
  item: boolean;
  zurueck: boolean;
  /** Gedrückt? Gehupt wird an der Flanke (Rennbild.tsx). */
  hupe?: boolean;
}

/** Was ein Controller gerade fürs Kartrennen meldet, nach der eingestellten Belegung. */
export function kartVomPad(pad: Gamepad): KartPad {
  const b = belegung('kart');
  const links = Math.max(0, ...b.links!.pad.map((t) => staerke(pad, t)));
  const rechts = Math.max(0, ...b.rechts!.pad.map((t) => staerke(pad, t)));
  return {
    lenken: Math.max(-1, Math.min(1, rechts - links)),
    drift: gedrueckt(pad, b.drift!.pad),
    bremse: gedrueckt(pad, b.bremse!.pad),
    item: gedrueckt(pad, b.item!.pad),
    // Fehlt die Aktion in einer alten gespeicherten Belegung, füllt `belegung` sie aus der Vorgabe.
    zurueck: gedrueckt(pad, b.zurueck?.pad ?? []),
    hupe: gedrueckt(pad, b.hupe?.pad ?? []),
  };
}

/**
 * Einmal je Bild die Controller abfragen, solange `an`. Der Rückruf steht in
 * einem Ref: Ein neuer Rückruf je Rendern startete sonst die Schleife neu.
 */
export function usePadSchleife(an: boolean, jeBild: (pads: Gamepad[]) => void): void {
  const rueckruf = useRef(jeBild);
  rueckruf.current = jeBild;
  useEffect(() => {
    if (!an || typeof navigator === 'undefined' || !navigator.getGamepads) return;
    let bild = 0;
    const lauf = (): void => {
      rueckruf.current(padsJetzt());
      bild = requestAnimationFrame(lauf);
    };
    bild = requestAnimationFrame(lauf);
    return () => cancelAnimationFrame(bild);
  }, [an]);
}


/**
 * Welcher Controller steckt gerade? Die Familie des ersten verbundenen, sonst `null` — fürs Startblatt und die
 * Einstellungen, damit dort die Knöpfe so heißen wie auf dem Gerät in der Hand. Hinter dem Schalter `controller`:
 * In Prod bleibt es immer `null`. Neu gezeichnet wird nur beim Wechsel, nicht je Bild.
 */
export function usePadFamilie(): PadFamilie | null {
  const an = controllerFrei();
  const [familie, setFamilie] = useState<PadFamilie | null>(() => {
    const erstes = an ? padsJetzt()[0] : undefined;
    return erstes ? padFamilie(erstes.id) : null;
  });
  usePadSchleife(an, (pads) => {
    const neu = pads[0] ? padFamilie(pads[0].id) : null;
    setFamilie((alt) => (alt === neu ? alt : neu));
  });
  return an ? familie : null;
}
