/**
 * Der Stick unter dem Daumen und die Lauftasten. Menschen laufen damit, und wer es so einstellt, führt damit auch die Hand des Alien
 * (steuerung.ts). Der Stick entsteht dort, wo der Daumen aufsetzt.
 *
 * Halb gezogen, oder am PC mit der Umschalttaste, geht es langsam. Beim Menschen heißt das schleichen: Unter diesem Tempo hört ihn
 * das Alien nicht, und solange es reicht, ist der Knauf grün.
 */
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

/** Weg des Daumens bis zum vollen Tempo, in CSS-Pixeln. */
const AUSSCHLAG = 52;
const TOTPUNKT = 0.14;
/** Bis zu diesem Teil des vollen Tempos ist man leise. */
export const LEISE = MENSCH.leise / MENSCH.tempo;
/** Mit der Taste eine Spur darunter, damit keine Rundung einen verrät. */
export const SCHLEICHEN = LEISE * 0.96;

/** Aus Sicht der Kamera, Länge höchstens 1. */
export interface Richtung { rechts: number; vor: number }

const TASTEN: Record<string, readonly [rechts: number, vor: number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
const tipptText = (ziel: EventTarget | null): boolean =>
  ziel instanceof HTMLElement && (ziel.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName));

/** Nur die Tasten. Sie laufen auch, wenn sonst der Finger oder die Maus führt. */
export interface Lauftasten { richtung(): Richtung; /** Umschalt ist unten. */ langsam(): boolean; loslassen(): void }
export function lauftasten(signal: AbortSignal): Lauftasten {
  const unten = new Set<string>();
  let langsam = false;
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || tipptText(e.target)) return;
    if (TASTEN[e.code]) { unten.add(e.code); e.preventDefault(); }
    if (e.key === 'Shift') langsam = true;
  }, { signal });
  window.addEventListener('keyup', (e) => { unten.delete(e.code); if (e.key === 'Shift') langsam = false; }, { signal });
  return {
    richtung() {
      let rechts = 0, vor = 0;
      for (const t of unten) { rechts += TASTEN[t]![0]; vor += TASTEN[t]![1]; }
      const l = Math.max(1, Math.hypot(rechts, vor) / (langsam ? SCHLEICHEN : 1));
      return { rechts: rechts / l, vor: vor / l };
    },
    langsam: () => langsam,
    loslassen() { unten.clear(); langsam = false; },
  };
}

export interface Stick {
  /** Liegt ein Daumen darauf? */
  readonly liegt: boolean;
  beginne(e: PointerEvent): void;
  /** `false`: Das ist nicht der Daumen, der darauf liegt. */
  ziehe(e: PointerEvent): boolean;
  hoch(e: PointerEvent): boolean;
  /** Stick und Tasten zusammen. */
  richtung(): Richtung;
  /** Nur der Daumen ist weg, die Tasten gelten weiter. */
  abheben(): void;
  loslassen(): void;
  entsorgen(): void;
}
/** `leise`: Der Knauf wird grün, solange einen niemand hört. */
export function baueStick(flaeche: HTMLElement, signal: AbortSignal, leise: boolean): Stick {
  const tasten = lauftasten(signal), stick = document.createElement('div'), knauf = document.createElement('div');
  let lauf: { id: number; x: number; y: number; rechts: number; vor: number } | null = null;
  stick.className = 'sk-stick';
  knauf.className = 'sk-knauf';
  stick.hidden = true;
  stick.append(knauf);
  flaeche.append(stick);
  const lass = (): void => { lauf = null; stick.hidden = true; };
  return {
    get liegt() { return lauf !== null; },
    beginne(e) {
      const r = flaeche.getBoundingClientRect();
      lauf = { id: e.pointerId, x: e.clientX, y: e.clientY, rechts: 0, vor: 0 };
      stick.style.left = `${((e.clientX - r.left) / r.width) * 100}%`;
      stick.style.top = `${((e.clientY - r.top) / r.height) * 100}%`;
      knauf.style.transform = '';
      stick.toggleAttribute('data-leise', leise);
      stick.hidden = false;
    },
    ziehe(e) {
      if (lauf?.id !== e.pointerId) return false;
      const dx = (e.clientX - lauf.x) / AUSSCHLAG, dy = (e.clientY - lauf.y) / AUSSCHLAG;
      const l = Math.hypot(dx, dy), f = l > 1 ? 1 / l : 1;
      knauf.style.transform = `translate(${(dx * f * 50).toFixed(1)}%, ${(dy * f * 50).toFixed(1)}%)`;
      // Hinter dem Totpunkt beginnt es dort, wo der Kern zuhört, und nicht bei null: Was unter `eingabeTot` liegt, verwirft er,
      // und der Daumen müsste erst durch eine zweite Totzone.
      const kraft = l < TOTPUNKT ? 0 : (MENSCH.eingabeTot + ((1 - MENSCH.eingabeTot) * (Math.min(1, l) - TOTPUNKT)) / (1 - TOTPUNKT)) / l;
      lauf.rechts = dx * kraft;
      lauf.vor = -dy * kraft;
      stick.toggleAttribute('data-leise', leise && Math.min(1, l) * kraft < LEISE);
      return true;
    },
    hoch(e) {
      if (lauf?.id !== e.pointerId) return false;
      lass();
      return true;
    },
    richtung() {
      const t = tasten.richtung(), rechts = (lauf?.rechts ?? 0) + t.rechts, vor = (lauf?.vor ?? 0) + t.vor, l = Math.max(1, Math.hypot(rechts, vor));
      return { rechts: rechts / l, vor: vor / l };
    },
    abheben: lass,
    loslassen() { tasten.loslassen(); lass(); },
    entsorgen() { tasten.loslassen(); lass(); stick.remove(); },
  };
}
