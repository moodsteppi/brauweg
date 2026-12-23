/**
 * Steuerung der Menschen. Handy: linker Daumen läuft (der Stick entsteht, wo der Daumen aufsetzt), die
 * Knöpfe rechts bringt die Oberfläche und ruft druecken, loslassen und zeichen auf. PC: WASD oder
 * Pfeile, E und Q. Beide Wege laufen durch dieselben Funktionen, damit sie dasselbe tun.
 */
import type { MenschAktion } from '@brauweg/schuhkarton-kern/typen';

/** Bis dahin ist es ein Tippen (benutzen), danach ein Halten (ziehen, graben, klettern). */
export const HALTEN_MS = 220;
/** Weg des Daumens bis zum vollen Tempo, in CSS-Pixeln. */
const AUSSCHLAG = 52;
const TOTPUNKT = 0.14;

export interface MenschEingabe {
  /** Aus Sicht der Kamera, Länge höchstens 1. */
  richtung(): { rechts: number; vor: number };
  druecken(): void;
  loslassen(): void;
  zeichen(): void;
  entsorgen(): void;
}
/** Was die Oberfläche zusätzlich wissen oder selbst übernehmen will. */
export interface MenschHoerer {
  /** Q. Ohne diese Angabe geht sofort `hierher` hinaus; die Oberfläche öffnet damit ihre Zeichenwahl. */
  zeichen?(): void;
  /** Der eine Knopf ging runter oder hoch, gleich ob Finger oder E. Kommt vor jeder Aktion. */
  druck?(an: boolean): void;
}

const TASTEN: Record<string, readonly [rechts: number, vor: number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};
export const tipptText = (ziel: EventTarget | null): boolean =>
  ziel instanceof HTMLElement && (ziel.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName));

export function menschEingabe(flaeche: HTMLElement, tu: (a: MenschAktion) => void, festgehalten: () => boolean, hoerer: MenschHoerer = {}): MenschEingabe {
  const unten = new Set<string>();
  let finger: { id: number; x: number; y: number; rechts: number; vor: number } | null = null;
  let halteUhr: ReturnType<typeof setTimeout> | undefined;
  let gedrueckt = false, haelt = false;

  const stick = document.createElement('div'), knauf = document.createElement('div');
  stick.className = 'sk-stick';
  knauf.className = 'sk-knauf';
  stick.hidden = true;
  stick.append(knauf);
  flaeche.append(stick);

  const druecken = (): void => {
    if (gedrueckt) return;
    gedrueckt = true;
    hoerer.druck?.(true);
    // In der Hand des Alien gibt es nichts zu benutzen; dort heißt jeder Druck: freizappeln.
    if (festgehalten()) { tu({ art: 'zappeln' }); return; }
    halteUhr = setTimeout(() => { haelt = true; tu({ art: 'halten', an: true }); }, HALTEN_MS);
  };
  const loslassen = (): void => {
    if (!gedrueckt) return;
    gedrueckt = false;
    hoerer.druck?.(false);
    const tippen = halteUhr !== undefined && !haelt;
    clearTimeout(halteUhr);
    halteUhr = undefined;
    if (haelt) { haelt = false; tu({ art: 'halten', an: false }); } else if (tippen) tu({ art: 'benutzen' });
  };
  const zeichen = (): void => { if (hoerer.zeichen) hoerer.zeichen(); else tu({ art: 'zeichen', zeichen: 'hierher' }); };

  const zieheStick = (e: PointerEvent): void => {
    if (!finger) return;
    const dx = (e.clientX - finger.x) / AUSSCHLAG, dy = (e.clientY - finger.y) / AUSSCHLAG;
    const l = Math.hypot(dx, dy), f = l > 1 ? 1 / l : 1;
    knauf.style.transform = `translate(${(dx * f * 50).toFixed(1)}%, ${(dy * f * 50).toFixed(1)}%)`;
    // Hinter dem Totpunkt von null an, sonst springt die Figur mit dem ersten Ausschlag los.
    const kraft = l < TOTPUNKT ? 0 : (Math.min(1, l) - TOTPUNKT) / (1 - TOTPUNKT) / l;
    finger.rechts = dx * kraft;
    finger.vor = -dy * kraft;
  };
  const runter = (e: PointerEvent): void => {
    const r = flaeche.getBoundingClientRect();
    if (e.pointerType === 'mouse' || finger || e.clientX - r.left > r.width * 0.5) return;
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY, rechts: 0, vor: 0 };
    try { flaeche.setPointerCapture(e.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    stick.style.left = `${((e.clientX - r.left) / r.width) * 100}%`;
    stick.style.top = `${((e.clientY - r.top) / r.height) * 100}%`;
    knauf.style.transform = '';
    stick.hidden = false;
  };
  const bewegt = (e: PointerEvent): void => { if (finger?.id === e.pointerId) zieheStick(e); };
  const hoch = (e: PointerEvent): void => {
    if (finger?.id !== e.pointerId) return;
    finger = null;
    stick.hidden = true;
  };
  const taste = (e: KeyboardEvent): void => {
    if (e.ctrlKey || e.metaKey || e.altKey || tipptText(e.target)) return;
    if (TASTEN[e.code]) { unten.add(e.code); e.preventDefault(); }
    else if (e.repeat) return;
    else if (e.code === 'KeyE') druecken();
    else if (e.code === 'KeyQ') zeichen();
  };
  const tasteHoch = (e: KeyboardEvent): void => {
    unten.delete(e.code);
    if (e.code === 'KeyE') loslassen();
  };
  /** Fenster verloren: Das Loslassen käme nie an, die Figur liefe weiter. */
  const allesLos = (): void => { unten.clear(); finger = null; stick.hidden = true; loslassen(); };

  flaeche.addEventListener('pointerdown', runter);
  flaeche.addEventListener('pointermove', bewegt);
  flaeche.addEventListener('pointerup', hoch);
  flaeche.addEventListener('pointercancel', hoch);
  window.addEventListener('keydown', taste);
  window.addEventListener('keyup', tasteHoch);
  window.addEventListener('blur', allesLos);

  return {
    richtung() {
      let rechts = finger?.rechts ?? 0, vor = finger?.vor ?? 0;
      for (const t of unten) { rechts += TASTEN[t]![0]; vor += TASTEN[t]![1]; }
      const l = Math.max(1, Math.hypot(rechts, vor));
      return { rechts: rechts / l, vor: vor / l };
    },
    druecken, loslassen, zeichen,
    entsorgen() {
      allesLos();
      flaeche.removeEventListener('pointerdown', runter);
      flaeche.removeEventListener('pointermove', bewegt);
      flaeche.removeEventListener('pointerup', hoch);
      flaeche.removeEventListener('pointercancel', hoch);
      window.removeEventListener('keydown', taste);
      window.removeEventListener('keyup', tasteHoch);
      window.removeEventListener('blur', allesLos);
      stick.remove();
    },
  };
}
