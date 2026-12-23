/**
 * Lupe über dem Finger: Er verdeckt am Handy genau das, was die Hand greifen soll, und im Bild verdeckt es die Hand
 * des Alien. Die Szene zeichnet dafür einen kleinen Ausschnitt ohne das Alien, aber nur, solange die Lupe steht.
 */
import type { MenschId } from '@brauweg/schuhkarton-kern/typen';

import type { Fingerlage } from '../../eingabe/alien';
import { MENSCHFARBE } from '../../farben';
import type { Lupenblick } from '../../szene';

/** Durchmesser in CSS-Pixeln und wie stark sie vergrößert. */
const GROESSE = 116, FACH = 2;
/** Abstand der Lupenmitte über dem Punkt, auf den die Hand zeigt. */
const ABSTAND = 86;

/** Mitte der Lupe: über dem Ziel, am oberen Rand daneben. Nie über dem Ziel selbst. */
export function lupenplatz(f: { zielX: number; zielY: number }, breite: number): { x: number; y: number } {
  const halb = GROESSE / 2 + 4;
  const y = f.zielY - ABSTAND;
  if (y >= halb) return { x: Math.min(breite - halb, Math.max(halb, f.zielX)), y };
  const links = f.zielX > breite / 2;
  return { x: f.zielX + (links ? -1 : 1) * (ABSTAND + 12), y: Math.max(halb, f.zielY - 20) };
}

export class Lupe {
  private readonly dom = document.createElement('div');
  private readonly bild = document.createElement('canvas');
  private readonly stift: CanvasRenderingContext2D | null;
  /** Figürchen am Rand der Lupe: Die Hand des Alien verdeckt im Bild, wen sie gleich greift. */
  private readonly figur = document.createElement('b');
  private finger: Fingerlage | null = null;

  constructor(private readonly flaeche: HTMLElement) {
    this.dom.className = 'sks-lupe';
    this.dom.hidden = true;
    this.dom.setAttribute('aria-hidden', 'true');
    const px = Math.round(GROESSE * Math.min(2, globalThis.devicePixelRatio || 1));
    this.bild.width = this.bild.height = px;
    this.figur.hidden = true;
    this.dom.append(this.bild, document.createElement('i'), this.figur);
    this.stift = this.bild.getContext('2d', { alpha: false });
    flaeche.append(this.dom);
  }

  zeige(f: Fingerlage | null): void {
    this.finger = f;
    this.dom.hidden = !f || !this.stift;
    if (!f) return;
    const r = this.flaeche.getBoundingClientRect(), p = lupenplatz({ zielX: f.zielX - r.left, zielY: f.zielY - r.top }, r.width);
    this.dom.style.left = `${((p.x / r.width) * 100).toFixed(2)}%`;
    this.dom.style.top = `${((p.y / r.height) * 100).toFixed(2)}%`;
    this.dom.dataset.greift = f.greift ? 'ja' : 'nein';
  }

  /** Wer unter der Hand steht. */
  unter(wer: MenschId | null): void {
    this.figur.hidden = wer === null;
    if (wer !== null) this.figur.style.color = MENSCHFARBE[wer];
  }

  /** Welchen Ausschnitt die Szene zeichnen soll; null, solange kein Finger führt. */
  blick(): Lupenblick | null {
    const f = this.finger;
    return f && this.stift ? { x: f.zielX, y: f.zielY, weite: GROESSE / FACH, pixel: this.bild.width } : null;
  }

  /** Übernimmt den Ausschnitt; er liegt unten links auf der Leinwand, bis die Szene darüberzeichnet. */
  zeichne(leinwand: HTMLCanvasElement, pixel: number): void {
    const px = this.bild.width;
    this.stift?.drawImage(leinwand, 0, leinwand.height - pixel, pixel, pixel, 0, 0, px, px);
  }

  entsorgen(): void { this.dom.remove(); }
}
