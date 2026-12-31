/**
 * Wie es aussieht, wenn jemand in ein Versteck schlüpft oder heraus: In Busch und Papierhaufen springt man, in Schuh, Tasche und Korb klettert man, Karton,
 * Tasse und Mütze hebt man an, unter Möbel, Buch und Zeitung und in die Socke rutscht man. Wann, wo und wie lange, sagt der Kern (`SCHLUPF`); hier steht nur, was Figur und Ding dabei tun.
 */
import { Matrix4, Vector3 } from 'three';

import { DINGE, DINGMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DingArt, Punkt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SCHLUPF } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { MenschZustandsname } from '../modelle/mensch';

export type Schlupfweise = 'springt' | 'klettert' | 'hebt' | 'rutscht';
export const WEISE: Record<DingArt, Schlupfweise> = {
  busch: 'springt', strauch: 'springt', papier: 'springt', schuh: 'klettert', stiefel: 'klettert', pantoffel: 'klettert', tasche: 'klettert', korb: 'klettert', klorolle: 'klettert',
  karton: 'hebt', schachtel: 'hebt', tasse: 'hebt', topf: 'hebt', kissen: 'hebt', muetze: 'hebt',
  bank: 'rutscht', hocker: 'rutscht', tablett: 'rutscht', zeitung: 'rutscht', buch: 'rutscht', socke: 'rutscht', poststapel: 'rutscht',
};
export const weiseVon = (ding: number): Schlupfweise => WEISE[DINGE[ding]?.art ?? 'busch'];

/** Die Haltung der Figur dazu. */
export const schlupfhaltung = (ding: number, raus: boolean): MenschZustandsname => `${weiseVon(ding)}_${raus ? 'heraus' : 'hinein'}`;

const weich = (von: number, bis: number, t: number): number => { const k = Math.min(1, Math.max(0, (t - von) / (bis - von))); return k * k * (3 - 2 * k); };

/** So hoch kommen die Füße dabei. In den Schuh muss sie über den Rand, in den Busch mit Anlauf hinein. */
export const SPRUNGHOCH = 0.75, RANDHOCH = 1.05;
/** Wie hoch die Figur gerade über dem Boden ist. Die Regeln wissen davon nichts: Dort bleibt sie unten. */
export function hub(weise: Schlupfweise, seit: number): number {
  const u = seit / SCHLUPF.dauer;
  if (u <= 0 || u >= 1) return 0;
  if (weise === 'springt') return 4 * u * (1 - u) * SPRUNGHOCH;
  // Erst hinauf, dann eine Weile über dem Rand, dann hinunter.
  return weise === 'klettert' ? RANDHOCH * Math.min(weich(0, 0.42, u), 1 - weich(0.6, 1, u)) : 0;
}

/** Was das Ding dabei tut. `seite`: zeigt von der Mitte dorthin, wo es über den Rand geht. */
export interface Regung { weise: Schlupfweise; art: DingArt; raus: boolean; seite: Punkt; ab: number }
/** Danach steht alles wieder wie vorher. */
export const REGDAUER = 0.62;

/** Über welche Seite geht es? Rundes hat keine Seiten, da zählt die Richtung. */
export function seiteVon(art: DingArt, dx: number, dz: number): Punkt {
  const { b, t, rund } = DINGMASS[art], l = Math.hypot(dx, dz) || 1;
  if (rund) return { x: dx / l, z: dz / l };
  return Math.abs(dx) / b >= Math.abs(dz) / t ? { x: Math.sign(dx) || 1, z: 0 } : { x: 0, z: Math.sign(dz) || 1 };
}

/** So hoch hebt sie den Rand: Darunter passt sie geduckt durch. */
const SPALT = 0.95;
/** Nachschwingen: 0 am Anfang, dann hin und her und immer weniger. */
const schwingt = (t: number, je: number, fall: number): number => (t <= 0 ? 0 : Math.sin(t * Math.PI * 2 * je) * Math.exp(-fall * t));

const m = new Matrix4(), hin = new Matrix4(), achse = new Vector3();
/** Kippt `ziel` um die Kante bei (x, z) auf der Höhe `y` und staucht es. Winkel über null heben die Seite, auf die `seite` zeigt. */
function kippe(ziel: Matrix4, x: number, y: number, z: number, seite: Punkt, winkel: number, breit: number, hoch: number): void {
  hin.makeTranslation(x, y, z).multiply(m.makeRotationAxis(achse.set(-seite.z, 0, seite.x), winkel)).multiply(m.makeScale(breit, hoch, breit)).multiply(m.makeTranslation(-x, -y, -z));
  ziel.premultiply(hin);
}

/** Bewegt das Ding, das in `ziel` an (x, z) auf einem Boden der Höhe `y` steht, zur Zeit `t` nach dem Beginn. */
export function rege(ziel: Matrix4, r: Regung, x: number, z: number, t: number, y = 0): void {
  const { b, t: tief } = DINGMASS[r.art], quer = Math.abs(r.seite.x) * b + Math.abs(r.seite.z) * tief, halb = quer / 2;
  switch (r.weise) {
    case 'springt': {
      // Hinein: Es platscht zusammen und federt. Heraus: Erst drückt es sich, dann schnellt es hoch.
      const s = schwingt(t - (r.raus ? 0 : 0.05), 3.4, 6.5) * (r.raus ? -1 : 1);
      kippe(ziel, x, y, z, r.seite, -0.2 * s, 1 + 0.17 * s, 1 - 0.3 * s);
      return;
    }
    case 'klettert': {
      // Er kippelt zu dem hin, der sich an den Rand hängt, und stößt beim Zurückfallen noch einmal an.
      const zieht = weich(0, 0.08, t) * (1 - weich(0.14, 0.26, t)), nach = schwingt(t - 0.24, 4.2, 9), w = 0.13 * zieht + 0.05 * Math.abs(nach);
      kippe(ziel, x + r.seite.x * halb, y, z + r.seite.z * halb, r.seite, -w, 1 + 0.03 * nach, 1 - 0.09 * nach);
      return;
    }
    case 'hebt': {
      const auf = weich(0, 0.07, t) * (1 - weich(0.16, 0.28, t)), prellt = t > 0.28 ? Math.abs(schwingt(t - 0.28, 3.2, 10)) : 0;
      kippe(ziel, x - r.seite.x * halb, y, z - r.seite.z * halb, r.seite, Math.asin(Math.min(0.9, SPALT / quer)) * auf + 0.09 * prellt, 1, 1 - 0.05 * prellt);
      return;
    }
    case 'rutscht': {
      // Möbel stehen fest und zittern nur; Zeitung und Socke bauschen sich.
      const luft = r.art === 'zeitung' || r.art === 'socke' ? 1 : r.art === 'buch' ? 0.4 : 0.16, s = schwingt(t - 0.03, 4, 7) * luft;
      kippe(ziel, x, y, z, r.seite, 0.12 * s, 1 + 0.08 * s, 1 - 0.1 * s);
    }
  }
}
