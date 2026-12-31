// Belebt die Stadt: Gebüsch, Tiere, Spuren der Apokalypse. Ein Haken für client/haupt.ts und br/haupt.ts, damit in den Dateien aus der
// Werkstatt nur wenige Zeilen stehen. Zum Vergleichen und Messen: ?ohneumwelt, ?ohnegebuesch, ?ohnetiere, ?ohneapokalypse,
// ?ohneschaeden (beschädigte Häuser).
import * as THREE from 'three';
import type { UmweltBild, UmweltKontext, UmweltTeil } from './typen.ts';
import { Gebuesch } from '../gebuesch/index.ts';
import { Tiere } from '../tiere/index.ts';
import { Apokalypse } from '../apokalypse/index.ts';
import { Schaeden } from '../schaeden/index.ts';

const TEILE: [string, new (k: UmweltKontext) => UmweltTeil][] = [['gebuesch', Gebuesch], ['tiere', Tiere], ['apokalypse', Apokalypse], ['schaeden', Schaeden]];

export class Umwelt {
  readonly gruppe = new THREE.Group();
  /** ersetzt das Gebüsch die alten Sträucher und Hecken aus rasen.ts? */
  readonly mitGebuesch: boolean;
  private teile: { name: string; teil: UmweltTeil }[] = [];
  private knalle: UmweltBild['knalle'] = [];

  constructor(k: UmweltKontext, params: URLSearchParams) {
    for (const [name, Bauplan] of params.has('ohneumwelt') ? [] : TEILE) {
      if (params.has('ohne' + name)) continue;
      this.sicher(name, () => { const teil = new Bauplan(k); this.teile.push({ name, teil }); this.gruppe.add(teil.gruppe); });
    }
    this.mitGebuesch = this.teile.some((t) => t.name === 'gebuesch');
  }

  /** Schuss (1) oder Explosion (3) am Ort – scheucht Tiere auf */
  knall(x: number, y: number, staerke = 1) { if (this.knalle.length < 24) this.knalle.push({ x, y, staerke }); }

  aktualisieren(b: Omit<UmweltBild, 'knalle' | 'kx' | 'ky' | 'kh'>) {
    const p = b.kamera.position, bild: UmweltBild = { ...b, kx: p.x, ky: -p.z, kh: p.y, knalle: this.knalle };
    for (const { name, teil } of [...this.teile]) this.sicher(name, () => teil.aktualisieren(bild));
    this.knalle = [];
  }

  /** Schmuck darf das Spiel nicht anhalten: ein Teil, der einen Fehler wirft, meldet ihn einmal und verschwindet */
  private sicher(name: string, tun: () => void) {
    try { tun(); } catch (e) {
      console.error(`Umwelt: ${name} abgeschaltet`, e);
      const i = this.teile.findIndex((t) => t.name === name);
      if (i >= 0) this.gruppe.remove(this.teile.splice(i, 1)[0].teil.gruppe);
    }
  }
}
