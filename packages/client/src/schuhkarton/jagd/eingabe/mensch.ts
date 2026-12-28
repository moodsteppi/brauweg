/**
 * Laufen und Umsehen. Handy: Der linke Daumen läuft (der Stick entsteht, wo er aufsetzt), rechts wischen dreht den Blick,
 * beides zugleich. PC: WASD oder Pfeile, Maus ziehen. Alle Knöpfe und die übrigen Tasten gehören der Anzeige
 * (oberflaeche/tasten.ts); hörten beide darauf, spränge die Figur zweimal.
 *
 * Schleichen: den Stick nur halb ziehen, am PC die Umschalttaste halten. Unter diesem Tempo hört das Alien niemanden; solange es
 * reicht, ist der Knauf grün.
 */

import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

/** Weg des Daumens bis zum vollen Tempo, in CSS-Pixeln. */
const AUSSCHLAG = 52;
const TOTPUNKT = 0.14;
/** Bis zu diesem Teil des vollen Tempos ist man leise. */
export const LEISE = MENSCH.leise / MENSCH.tempo;
/** Mit der Taste eine Spur darunter, damit keine Rundung einen verrät. */
const SCHLEICHEN = LEISE * 0.96;

export interface MenschZiele {
  /** Blick drehen, in CSS-Pixeln. */
  drehen(dx: number, dy: number): void;
}
export interface MenschEingabe {
  /** Aus Sicht der Kamera, Länge höchstens 1. */
  richtung(): { rechts: number; vor: number };
  entsorgen(): void;
}

const TASTEN: Record<string, readonly [rechts: number, vor: number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

const UEBERNOMMEN = new WeakSet<Event>();
/** Ein Finger, der woanders aufgesetzt hat, läuft ab jetzt, auch in der rechten Hälfte: Dort liegt quer die Karte zum Knacken. */
export function laufAb(flaeche: HTMLElement, e: { pointerId: number; pointerType: string; isPrimary: boolean }, ab: { x: number; y: number }): void {
  const druck = new PointerEvent('pointerdown', { pointerId: e.pointerId, pointerType: e.pointerType, isPrimary: e.isPrimary, clientX: ab.x, clientY: ab.y });
  UEBERNOMMEN.add(druck);
  flaeche.dispatchEvent(druck);
}

const tipptText = (ziel: EventTarget | null): boolean =>
  ziel instanceof HTMLElement && (ziel.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName));

export function menschEingabe(flaeche: HTMLElement, z: MenschZiele): MenschEingabe {
  const unten = new Set<string>(), ab = new AbortController(), { signal } = ab;
  let lauf: { id: number; x: number; y: number; rechts: number; vor: number } | null = null;
  let blick: { id: number; x: number; y: number } | null = null, schleicht = false;

  const stick = document.createElement('div'), knauf = document.createElement('div');
  stick.className = 'sk-stick';
  knauf.className = 'sk-knauf';
  stick.hidden = true;
  stick.append(knauf);
  flaeche.append(stick);

  const zieheStick = (e: PointerEvent): void => {
    const dx = (e.clientX - lauf!.x) / AUSSCHLAG, dy = (e.clientY - lauf!.y) / AUSSCHLAG;
    const l = Math.hypot(dx, dy), f = l > 1 ? 1 / l : 1;
    knauf.style.transform = `translate(${(dx * f * 50).toFixed(1)}%, ${(dy * f * 50).toFixed(1)}%)`;
    // Hinter dem Totpunkt beginnt es dort, wo der Kern zuhört, und nicht bei null: Was unter `eingabeTot` liegt, verwirft er,
    // und der Daumen müsste erst durch eine zweite Totzone.
    const kraft = l < TOTPUNKT ? 0 : (MENSCH.eingabeTot + ((1 - MENSCH.eingabeTot) * (Math.min(1, l) - TOTPUNKT)) / (1 - TOTPUNKT)) / l;
    lauf!.rechts = dx * kraft;
    lauf!.vor = -dy * kraft;
    stick.toggleAttribute('data-leise', Math.min(1, l) * kraft < LEISE);
  };
  flaeche.addEventListener('pointerdown', (e) => {
    const r = flaeche.getBoundingClientRect(), links = UEBERNOMMEN.has(e) || (e.pointerType !== 'mouse' && e.clientX - r.left < r.width * 0.5);
    if (links ? lauf : blick) return;
    try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    if (!links) { blick = { id: e.pointerId, x: e.clientX, y: e.clientY }; return; }
    lauf = { id: e.pointerId, x: e.clientX, y: e.clientY, rechts: 0, vor: 0 };
    stick.style.left = `${((e.clientX - r.left) / r.width) * 100}%`;
    stick.style.top = `${((e.clientY - r.top) / r.height) * 100}%`;
    knauf.style.transform = '';
    stick.toggleAttribute('data-leise', true);
    stick.hidden = false;
  }, { signal });
  flaeche.addEventListener('pointermove', (e) => {
    if (lauf?.id === e.pointerId) zieheStick(e);
    if (blick?.id !== e.pointerId) return;
    z.drehen(e.clientX - blick.x, e.clientY - blick.y);
    blick.x = e.clientX;
    blick.y = e.clientY;
  }, { signal });
  const hoch = (e: PointerEvent): void => {
    if (lauf?.id === e.pointerId) { lauf = null; stick.hidden = true; }
    if (blick?.id === e.pointerId) blick = null;
  };
  flaeche.addEventListener('pointerup', hoch, { signal });
  flaeche.addEventListener('pointercancel', hoch, { signal });
  flaeche.addEventListener('contextmenu', (e) => e.preventDefault(), { signal });

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || tipptText(e.target)) return;
    if (TASTEN[e.code]) { unten.add(e.code); e.preventDefault(); }
    if (e.key === 'Shift') schleicht = true;
  }, { signal });
  window.addEventListener('keyup', (e) => { unten.delete(e.code); if (e.key === 'Shift') schleicht = false; }, { signal });
  /** Fenster verloren: Das Loslassen käme nie an, die Figur liefe weiter. */
  const allesLos = (): void => {
    unten.clear();
    schleicht = false;
    lauf = blick = null;
    stick.hidden = true;
  };
  window.addEventListener('blur', allesLos, { signal });

  return {
    richtung() {
      let rechts = lauf?.rechts ?? 0, vor = lauf?.vor ?? 0;
      for (const t of unten) { rechts += TASTEN[t]![0]; vor += TASTEN[t]![1]; }
      const l = Math.max(1, Math.hypot(rechts, vor) / (schleicht ? SCHLEICHEN : 1));
      return { rechts: rechts / l, vor: vor / l };
    },
    entsorgen() {
      allesLos();
      ab.abort();
      stick.remove();
    },
  };
}
