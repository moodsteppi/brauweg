/** Was jeder Bauplan in die Hand bekommt: ein Netz und die passende Feinheit. */
import { Netz, type Form, type Lage, type Punkt } from './netz';

export class Werkbank {
  readonly netz = new Netz();
  constructor(readonly fein: boolean) {}
  /** Eckenzahl runder Teile: am Handy gröber, aber nie eckig genug, um aufzufallen. */
  n(hoch: number): number { return this.fein ? hoch : Math.max(6, Math.round(hoch * 0.62)); }
  lege(form: Form, ton: Parameters<Netz['lege']>[1], ort: Punkt, rest: Omit<Lage, 'ort'> = {}): this {
    const knapp = this.fein ? undefined : form.knapp?.();
    if (knapp) this.netz.lege(knapp.flaeche, ton, { ort, ...rest }, knapp.huelle);
    else this.netz.lege(form, ton, { ort, ...rest });
    return this;
  }
}
