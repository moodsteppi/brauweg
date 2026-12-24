/**
 * Ein runder Knopf auf der Spielfläche. Jeder fängt seinen Finger selbst: So laufen Stick, Wischen und Knopf nebeneinander,
 * und ein Daumen, der beim Halten vom Knopf rutscht, lässt ihn trotzdem erst beim Abheben los.
 */
import './eingabe.css';

export type Knopfname = 'springen' | 'tun' | 'baurad' | 'zeichen' | 'klopfen' | 'schuetteln';

/** Gezeichnet statt geschrieben: Ein Wort passt auf 56 px in keiner der beiden Sprachen. */
const BILD: Record<Knopfname, string> = {
  springen: 'M5 13l7-8 7 8M12 5v11M6 21h12',
  tun: 'M8 12V5.5a1.5 1.5 0 013 0V11V4a1.5 1.5 0 013 0v7V6a1.5 1.5 0 013 0v8.5c0 4-2.4 6.5-5.7 6.5-2.6 0-4-1.2-5.2-3.4L4 13.6c-.6-1.4 1.2-2.4 2.2-1.2z',
  baurad: 'M4 20l8.5-8.5M10 5l4-2 7 7-2.5 2.5-3-1-3 3-2.5-2.5 3-3z',
  zeichen: 'M4 5h16v11h-8l-5 4v-4H4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01',
  klopfen: 'M7 4h8a3 3 0 013 3v3a4 4 0 01-4 4H9a3 3 0 01-3-3V5M10 4v5M14 4v5M4 18l2 2M12 18v3M20 18l-2 2',
  schuetteln: 'M8 6h8v12H8zM4.5 8L3 10l1.5 2L3 14l1.5 2M19.5 8l1.5 2-1.5 2 1.5 2-1.5 2',
};

export interface Knopf {
  element: HTMLButtonElement;
  loslassen(): void;
  entsorgen(): void;
}

/** `druck` kommt je Wechsel genau einmal, auch wenn der Finger dem Browser verloren geht. */
export function baueKnopf(wohin: HTMLElement, name: Knopfname, wort: string, druck: (an: boolean) => void): Knopf {
  const e = document.createElement('button');
  e.type = 'button';
  e.tabIndex = -1;
  e.className = 'skj-knopf';
  e.dataset.knopf = name;
  e.setAttribute('aria-label', wort);
  e.title = wort;
  e.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${BILD[name]}"/></svg>`;
  let finger: number | null = null;

  const loslassen = (): void => {
    if (finger === null) return;
    finger = null;
    delete e.dataset.an;
    druck(false);
  };
  e.addEventListener('pointerdown', (p) => {
    // Sonst nähme die Fläche darunter denselben Finger auch noch als Wischen.
    p.stopPropagation();
    p.preventDefault();
    if (finger !== null || (p.pointerType === 'mouse' && p.button !== 0)) return;
    finger = p.pointerId;
    try { e.setPointerCapture(p.pointerId); } catch { /* Der Finger ist schon wieder weg. */ }
    e.dataset.an = '';
    druck(true);
  });
  for (const art of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
    e.addEventListener(art, (p) => { p.stopPropagation(); if (p.pointerId === finger) loslassen(); });
  }
  e.addEventListener('contextmenu', (p) => p.preventDefault());
  wohin.append(e);
  return { element: e, loslassen, entsorgen: () => { loslassen(); e.remove(); } };
}

export function knopfleiste(flaeche: HTMLElement): HTMLElement {
  const l = document.createElement('div');
  l.className = 'skj-knoepfe';
  flaeche.append(l);
  return l;
}

export const tipptText = (ziel: EventTarget | null): boolean =>
  ziel instanceof HTMLElement && (ziel.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(ziel.tagName));

/** Mit der Maus sind die Knöpfe nur im Weg, dort gibt es Tasten. */
export const mitFingern = (): boolean => globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
