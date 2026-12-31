/**
 * Was in Tropfstadt immer zu hören ist: die Schaufeln des Rads im Glas, das Leck am Abfluss, irgendwo ein Hammer und das Glöckchen einer Ladentür. Alles leise und jedes an
 * seinem Ort, damit man auch mit den Ohren hinfindet: Unter dem Bauch tropft es in Becher und auf Planen, und Pappe klappert. Am Rand klingeln die Läden, und auf dem Email klingt es
 * hell. Gemischt aus Klängen, die es schon gibt; neue lädt das Spiel dafür nicht.
 */
import { ABFLUSS, BAUPLAETZE, enge, LAEDEN, PFLASTER, stadtplan, WASSERRAD, type Ladenart } from '@brauweg/schuhkarton-kern/jagd/stadt';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { wuerfel } from '../../modelle/stil-haus';
import type { Klangmelder } from '../klang';
import { insStadtbild } from '../stadtblick';
import type { Klangname } from './rezepte';

/** Bogenmaß je Sekunde. Das Rad im Bild dreht genauso: Jede Schaufel, die eintaucht, ist auch zu hören. */
export const radtempo = (druck: number): number => 0.35 + druck * 1.7;
export const SCHAUFELN = 12;

interface Stimme { name: Klangname; ort: Punkt3; staerke: number; hoehe: number; /** So viel davon bleibt mitten unter dem Bauch und so viel am Rand. */ unten?: readonly [arm: number, reich: number]; /** Sekunden bis zum nächsten Mal: mindestens, und wie viel dazukommen kann. */ alle: (druck: number) => readonly [number, number] }
const STIMMEN: readonly Stimme[] = [
  { name: 'schritt_wasser', ort: insStadtbild({ x: WASSERRAD.x, y: WASSERRAD.y, z: WASSERRAD.z }), staerke: 0.3, hoehe: 0.72, alle: (d) => [(2 * Math.PI) / SCHAUFELN / radtempo(d), 0] },
  // Am Abfluss ist es undicht, gleichgültig, wie weit der Hahn auf ist; im Osten tropft es vom Bauch auf eine Plane.
  { name: 'schritt_wasser', ort: insStadtbild({ x: ABFLUSS.x, y: PFLASTER, z: ABFLUSS.z }), staerke: 0.15, hoehe: 1.7, unten: [1, 0.45], alle: () => [0.4, 0.9] },
  { name: 'pappe_schlupf', ort: insStadtbild({ x: 8.9, y: 1.4, z: 3.4 }), staerke: 0.08, hoehe: 1.5, unten: [1, 0.2], alle: () => [1.6, 3.2] },
  // Die Zahnräder an der Welle.
  { name: 'murmel_klickt', ort: insStadtbild({ x: WASSERRAD.x + 0.5, y: 2.4, z: 1.2 }), staerke: 0.12, hoehe: 0.55, unten: [0.4, 1], alle: () => [0.42, 2.4] },
];
/** Diese Läden haben ein Glöckchen an der Tür. */
const GLOCKE: ReadonlySet<Ladenart> = new Set(LAEDEN.filter((_, i) => i % 3 === 0));

export class Stadtklang {
  private readonly z = wuerfel(4711);
  private rest = STIMMEN.map((_, i) => 0.3 + i * 0.4);
  private tuer = 2;

  constructor(private readonly klinge: Klangmelder) {}

  /** Je Bild, solange man die Stadt hören kann. `hier`: Da steht man, örtlich. */
  aktualisieren(dt: number, wurf: number, druck: number, hier: { x: number; z: number }): void {
    // Nach einer langen Pause (der Reiter lag im Hintergrund) holt nichts etwas nach.
    const s = Math.min(dt, 0.25), eng = enge(hier.x, hier.z);
    for (const [i, { name, ort, staerke, hoehe, unten: [arm, reich] = [1, 1], alle }] of STIMMEN.entries()) {
      this.rest[i]! -= s;
      if (this.rest[i]! > 0) continue;
      const [fest, dazu] = alle(druck);
      this.rest[i] = Math.max(0.05, this.rest[i]! + fest + this.z() * dazu);
      this.klinge(name, ort, staerke * (reich + (arm - reich) * eng) * (0.8 + this.z() * 0.2), hoehe * (0.96 + this.z() * 0.08));
    }
    if ((this.tuer -= s) > 0) return;
    this.tuer = 5 + this.z() * 7;
    const tueren = stadtplan(wurf).flatMap(({ laden }, i) => (laden && GLOCKE.has(laden) ? [BAUPLAETZE[i]!] : [])), p = tueren[Math.floor(this.z() * tueren.length)];
    if (p) this.klinge('gloeckchen', insStadtbild({ x: p.x, y: p.y0 + 1.2, z: p.z }), 0.14 - 0.06 * eng, 1.25);
  }
}
