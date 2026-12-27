/**
 * Die Pflicht: Etwas im Haus ist kaputt, und das Alien geht es reparieren. Es läuft zu seiner Station (`geht`), steht dort mit dem Rücken zum
 * Zimmer und werkelt (`weg`), dann fährt der Kopf herum und der Körper hinterher (`kommt`). Für die Menschen ist das die Zeit, in der
 * niemand hinschaut; deshalb muss von hinten zu sehen sein, dass es beschäftigt ist und wann es sich umdreht.
 *
 * Hier stehen nur Haltungen als Funktion der Zeit; gelaufen wird in koerperweg.ts, gezeichnet in alien.ts.
 */
import type { Vector3 } from 'three';

import { STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { PflichtStufe, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';

import type { Handform } from './arm';
import { klemme, stufe } from './netz';

export interface PflichtAngaben {
  stufe: PflichtStufe;
  /** Was kaputt ist. */
  spiel: SpielArt;
}

/** Dorthin schaut es beim Werkeln: Kasten und Schrank stehen an der hinteren Wand, die Zeile rechts, die Lampe schräg hinten. */
const SCHAUT: Record<SpielArt, number> = { kabel: Math.PI, socken: Math.PI, kessel: Math.PI / 2, suppe: Math.PI / 2, fliege: 2.27 };
export const station = (spiel: SpielArt): { ort: { x: number; z: number }; winkel: number } => ({ ort: STATIONEN[spiel], winkel: SCHAUT[spiel] });

/** Fliegt vor seiner Nase herum, im Raum des Körpers (Blick nach −z). */
function fliege(aus: Vector3, t: number): Vector3 {
  return aus.set(1.9 * Math.sin(t * 1.7) + 0.5 * Math.sin(t * 5.3), 8 + 1.1 * Math.sin(t * 2.3), -3.8 + 0.7 * Math.cos(t * 1.9));
}

/** Eine Hand bei der Arbeit: Ort und Fingerrichtung im Raum des Körpers. `seite` −1 oder +1. */
export function werkle(spiel: SpielArt, t: number, seite: 1 | -1, ort: Vector3, richtung: Vector3): { griff: number; form: Handform } {
  const fest = (x: number, y: number, z: number): void => { ort.set(seite * x, y, z); };
  richtung.set(-0.15 * seite, -0.45, -1).normalize();
  switch (spiel) {
    case 'kabel': {
      // Beide Hände drehen gegeneinander am Kasten; alle paar Sekunden zwickt es, und sie fahren zurück.
      const zuckt = Math.exp(-((t % 2.6) * 5));
      fest(1.5 + 0.35 * Math.sin(t * 7 + seite) + 1.1 * zuckt, 5.9 + 0.9 * seite * Math.sin(t * 7) + 1.2 * zuckt, -3.2 + 2 * zuckt);
      return { griff: 0.75 - 0.75 * zuckt, form: 'greifen' };
    }
    case 'kessel': {
      if (seite < 0) { fest(1.9, 5.9, -2.8); return { griff: 0.4, form: 'greifen' }; }
      // Die rechte Hand hebt an und gießt, setzt ab, hebt an.
      const giesst = stufe(-0.3, 0.6, Math.sin(t * 1.9));
      fest(1.9 - 0.6 * giesst, 6.1 + 2 * giesst, -3);
      return { griff: 0.9, form: 'greifen' };
    }
    case 'suppe':
      if (seite < 0) { fest(2, 5.9, -2.7); return { griff: 0, form: 'flach' }; }
      fest(1.1 + 1.1 * Math.cos(t * 5), 6.5, -3.1 + 0.75 * Math.sin(t * 5));
      richtung.set(0, -1, -0.25).normalize();
      return { griff: 1, form: 'greifen' };
    case 'socken': {
      // Abwechselnd in den Korb und mit einer Socke vor die Augen.
      const hoch = stufe(-0.5, 0.5, seite * Math.sin(t * 2.4));
      fest(1.2 - 0.4 * hoch, 2 + 4.6 * hoch, -3.1 + 0.4 * hoch);
      return { griff: 0.4 + 0.6 * hoch, form: 'greifen' };
    }
    case 'fliege': {
      if (seite < 0) { fest(2.6, 4.2, -1.6); return { griff: 0, form: 'flach' }; }
      const schnappt = klemme(Math.sin(t * 3.1) * 3 - 1.6, 0, 1);
      fliege(ort, t - 0.18);
      ort.y -= 0.9;
      richtung.set(0.05, 0.75, -0.65).normalize();
      return { griff: schnappt, form: 'greifen' };
    }
  }
}

/** So weit wiegt der Rumpf mit (m): Von hinten verdeckt er die Hände, und an ihm sieht man, dass sie zu tun haben. */
const WIEGT: Record<SpielArt, { weit: number; tempo: number }> = {
  kabel: { weit: 0.16, tempo: 7 }, kessel: { weit: 0.3, tempo: 1.9 }, suppe: { weit: 0.24, tempo: 5 }, socken: { weit: 0.4, tempo: 2.4 }, fliege: { weit: 0.55, tempo: 1.7 },
};
export const wiegt = (spiel: SpielArt, t: number): number => WIEGT[spiel].weit * Math.sin(t * WIEGT[spiel].tempo);

/** Wohin es dabei schaut, im Raum des Körpers. */
export function arbeitsblick(spiel: SpielArt, t: number, aus: Vector3): Vector3 {
  if (spiel === 'fliege') return fliege(aus, t);
  return aus.set(0.5 * Math.sin(t * 1.3), spiel === 'socken' ? 4.4 + 1.2 * Math.sin(t * 2.4) : 5.6, -4.2);
}
