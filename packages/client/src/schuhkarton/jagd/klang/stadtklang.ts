/**
 * Was in Tropfstadt immer zu hören ist: die Schaufeln des Rads im Kanal, Tropfen im Brunnen, irgendwo ein Hammer und das Glöckchen einer Ladentür. Alles leise und jedes an
 * seinem Ort, damit man auch mit den Ohren hinfindet. Gemischt aus Klängen, die es schon gibt; neue lädt das Spiel dafür nicht.
 */
import { BAUPLAETZE, BRUNNEN, LAEDEN, stadtplan, WASSERRAD, type Ladenart } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { wuerfel } from '../../modelle/stil-haus';
import type { Klangmelder } from '../klang';
import { insStadtbild } from '../stadtblick';
import type { Klangname } from './rezepte';

/** Bogenmaß je Sekunde. Das Rad im Bild dreht genauso: Jede Schaufel, die eintaucht, ist auch zu hören. */
export const radtempo = (druck: number): number => 0.35 + druck * 1.7;
export const SCHAUFELN = 12;

interface Stimme { name: Klangname; ort: Punkt3; staerke: number; hoehe: number; /** Sekunden bis zum nächsten Mal: mindestens, und wie viel dazukommen kann. */ alle: (druck: number) => readonly [number, number] }
const STIMMEN: readonly Stimme[] = [
  { name: 'schritt_wasser', ort: insStadtbild({ x: WASSERRAD.x, y: 0.2, z: WASSERRAD.z }), staerke: 0.3, hoehe: 0.72, alle: (d) => [(2 * Math.PI) / SCHAUFELN / radtempo(d), 0] },
  { name: 'schritt_wasser', ort: insStadtbild({ x: BRUNNEN.x, y: BRUNNEN.y, z: BRUNNEN.z }), staerke: 0.13, hoehe: 1.7, alle: (d) => [0.5 - d * 0.25, 1.1] },
  { name: 'murmel_klickt', ort: insStadtbild({ x: WASSERRAD.x + 2.4, y: 1, z: WASSERRAD.z }), staerke: 0.12, hoehe: 0.55, alle: () => [0.42, 2.4] },
];
/** Diese Läden haben ein Glöckchen an der Tür. */
const GLOCKE: ReadonlySet<Ladenart> = new Set(LAEDEN.filter((_, i) => i % 3 === 0));

export class Stadtklang {
  private readonly z = wuerfel(4711);
  private rest = STIMMEN.map((_, i) => 0.3 + i * 0.4);
  private tuer = 2;

  constructor(private readonly klinge: Klangmelder) {}

  /** Je Bild, solange man unten ist. */
  aktualisieren(dt: number, wurf: number, druck: number): void {
    // Nach einer langen Pause (der Reiter lag im Hintergrund) holt nichts etwas nach.
    const s = Math.min(dt, 0.25);
    for (const [i, { name, ort, staerke, hoehe, alle }] of STIMMEN.entries()) {
      this.rest[i]! -= s;
      if (this.rest[i]! > 0) continue;
      const [fest, dazu] = alle(druck);
      this.rest[i] = Math.max(0.05, this.rest[i]! + fest + this.z() * dazu);
      this.klinge(name, ort, staerke * (0.8 + this.z() * 0.2), hoehe * (0.96 + this.z() * 0.08));
    }
    if ((this.tuer -= s) > 0) return;
    this.tuer = 5 + this.z() * 7;
    const tueren = stadtplan(wurf).flatMap(({ laden }, i) => (laden && GLOCKE.has(laden) ? [BAUPLAETZE[i]!] : [])), p = tueren[Math.floor(this.z() * tueren.length)];
    if (p) this.klinge('gloeckchen', insStadtbild({ x: p.x, y: p.y0 + 1.2, z: p.z }), 0.14, 1.25);
  }
}
