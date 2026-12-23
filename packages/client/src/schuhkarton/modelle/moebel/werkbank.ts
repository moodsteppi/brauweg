/** Was jeder Bauplan in die Hand bekommt, und die Formen, die mehrere Möbel brauchen. */
import { Vector3 } from 'three';

import { Netz, platte, ringe, type Form, type Lage, type Punkt } from './netz';

export interface Haltung {
  dreh?: Punkt;
  schub?: Punkt;
  mass?: Punkt;
}
/** Beweglicher Teil: Tür, Deckel, Schublade. Ruhelage ist die Bauweise, `offen` die Lage am Ende. */
export interface Gelenk {
  ort: Punkt;
  offen?: Haltung;
  gezogen?: Haltung;
  /** Beginnt erst nach diesem Anteil der Bewegung, damit Klappen nacheinander fallen. */
  ab?: number;
  /** Erscheint beim Öffnen aus dem Nichts (Erdhaufen). */
  waechst?: boolean;
  /** Schwingt dauernd leicht um die z-Achse, in Bogenmaß. */
  pendelt?: number;
}

export class Werkbank {
  readonly netz = new Netz();
  readonly gelenke: Gelenk[] = [];
  constructor(readonly fein: boolean) {}
  /** Eckenzahl runder Teile: am Handy gröber, aber nie eckig genug, um aufzufallen. */
  n(hoch: number): number { return this.fein ? hoch : Math.max(6, Math.round(hoch * 0.62)); }
  /** Knochen 0 ist das Möbel selbst, deshalb zählt der erste Teil ab 1. */
  gelenk(g: Gelenk): number { return this.gelenke.push(g); }
  lege(form: Form, ton: Parameters<Netz['lege']>[1], ort: Punkt, rest: Omit<Lage, 'ort'> = {}): this {
    const knapp = this.fein ? undefined : form.knapp?.();
    if (knapp) this.netz.lege(knapp.flaeche, ton, { ort, ...rest }, knapp.huelle);
    else this.netz.lege(form, ton, { ort, ...rest });
    return this;
  }
}

export type Bauplan = (w: Werkbank) => void;

/** Kissen mit ausgezogenen Ecken, Unterkante auf y = 0. */
export function polster(b: number, h: number, t: number, je: number, lagen = 5): Form {
  const n = je * 4;
  const zug = (v: number): number => Math.sign(v) * Math.abs(v) ** 0.42;
  return ringe(
    Array.from({ length: lagen }, (_, k) => {
      const w = ((k + 0.5) / lagen) * Math.PI, r = Math.sin(w) ** 0.55;
      return Array.from({ length: n }, (_, e) => {
        const a = ((e + 0.5) / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        // Die Seiten sind eingezogen, die Ecken stehen vor: daran erkennt man ein Kissen von oben.
        const zipfel = 0.9 + 0.1 * (2 * Math.abs(c * s)) ** 2;
        return new Vector3((zug(c) * b * r * zipfel) / 2, (h * (1 - Math.cos(w))) / 2, (zug(s) * t * r * zipfel) / 2);
      });
    }),
    [new Vector3(0, 0, 0), new Vector3(0, h, 0)],
  );
}

/** Dreht eine liegende Platte in die Senkrechte: Umriss in x-y, Dicke nach +z. */
export const STEHEND: Punkt = [Math.PI / 2, 0, 0];
export const scheibe = (umriss: readonly (readonly [x: number, y: number])[], dicke: number, fase?: number): Form =>
  platte(umriss.map(([x, y]) => [x, -y]), dicke, fase);
