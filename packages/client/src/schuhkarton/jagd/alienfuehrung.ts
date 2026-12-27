/**
 * Übersetzt, was der Server vom Alien sagt, in dessen Gesten. Der Server meldet Zustände („trägt Figur 2 seit 14,2 s“), das
 * Modell will Anfänge („jetzt tragen“); hier wird der Wechsel erkannt. Zeichnet nichts und kennt weder Kamera noch Licht.
 */
import type { Object3D } from 'three';

import { DINGE, DINGMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { AlienSicht, DingStand, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Alien, Jagdgesten } from './modelle/auswahl';
import { HEBEHOEHE } from './modelle/dinge';
import { GLASINNEN } from './modelle/glas';

/** Was die Hand auf der Bühne anfassen kann. */
export interface Buehne {
  figur(id: number): Object3D | null;
  /** In welchem Glas die Figur jetzt sitzt. */
  glasVon(id: number): Punkt | null;
  /** Höhe der obersten Fläche an dieser Stelle, ohne Wände. */
  hoeheUnter(p: Punkt): number;
}

/** Vom Loslassen über dem Glas bis die Figur darin steht. */
const EINWURF = 1;
const FEST = /^(greifen|fehlgriff|wehen)/;
/** So schnell gleitet die gezeigte Hand ihrem Ort nach (m/s); etwas flinker als im Kern, damit sie nie hinterherhinkt. */
const HANDWEG = ALIEN.handTempo * 1.2;

export class Alienfuehrung {
  private ist = 'frei';
  private stufe: string | null = null;
  private stufeSeit = 0;
  private readonly faellt = new Map<number, number>();
  private uhr = 0;

  constructor(private readonly alien: Alien, private readonly gesten: Jagdgesten, private readonly buehne: Buehne) {}

  /** Hängt die Figur an der Hand oder fällt gerade ins Glas? Dann stellt die Szene sie nicht hin. */
  haelt(id: number): boolean { return this.ist === `mensch:${id}` || this.faellt.has(id); }
  /** Schwebt die Hand nur über dem Haus? */
  get ruht(): boolean { return this.ist === 'frei'; }
  /** Stufe der Pflicht und Sekunden darin, für das Beben beim Aufstehen. */
  get pflicht(): { stufe: string; t: number } | null { return this.stufe === null ? null : { stufe: this.stufe, t: this.uhr - this.stufeSeit }; }

  neu(): void {
    this.gesten.abbrechen();
    this.faellt.clear();
    this.ist = 'frei';
    this.ort = null;
  }

  stelle(a: AlienSicht, dinge: readonly DingStand[], zeit: number, hand: Punkt, dt: number): void {
    this.uhr += dt;
    for (const [id, bis] of this.faellt) if (this.uhr >= bis) this.faellt.delete(id);
    this.stellePflicht(a);
    const soll = gesteAus(a), p = { x: hand.x, y: this.buehne.hoeheUnter(hand), z: hand.z };
    if (soll !== this.ist) this.wechsle(a, dinge, soll, zeit, p);
    if (soll === 'fort') { this.ort = null; return; }
    this.gesten.fuehren(p);
    // Beim Zupacken und Danebengreifen bleibt die Hand, wo sie zugriff, auch wenn der Finger längst weiter ist.
    if (!this.ort) this.ort = { ...p };
    else if (!FEST.test(soll)) {
      const o = this.ort, l = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z), f = l > 0 ? Math.min(1, (HANDWEG * dt) / l) : 1;
      Object.assign(o, { x: o.x + (p.x - o.x) * f, y: o.y + (p.y - o.y) * f, z: o.z + (p.z - o.z) * f });
    }
    this.alien.blick({ x: p.x, y: p.y + 0.8, z: p.z });
  }
  /** Die Stelle unter der Hand, wie man sie gerade sieht; `null`, solange sie fort ist. */
  ort: Punkt3 | null = null;

  private stellePflicht(a: AlienSicht): void {
    const stufe = a.pflicht?.stufe ?? null;
    if (stufe === this.stufe) return;
    // Wer erst dazukommt, während der Platz leer ist, soll das Alien nicht noch hinausgehen sehen.
    const mitten = this.stufe === null && (stufe === 'weg' || stufe === 'kommt');
    if (stufe !== null && stufe !== 'ruf') { this.gesten.abbrechen(); this.ist = 'fort'; }
    this.stufe = stufe;
    this.stufeSeit = this.uhr;
    this.alien.pflicht(a.pflicht && { stufe: a.pflicht.stufe, spiel: a.pflicht.spiel, seit: mitten && stufe === 'weg' ? 5 : 0 });
  }

  private wechsle(a: AlienSicht, dinge: readonly DingStand[], soll: string, zeit: number, p: { x: number; y: number; z: number }): void {
    const { gesten: g, buehne } = this, [war, nr] = this.ist.split(':'), id = Number(nr);
    this.ist = soll;
    // `heben` hält an, bis jemand es ablöst; danach schwebt die Hand wieder von selbst.
    if (war === 'heben') g.abbrechen();
    if (war === 'mensch') {
      const glas = buehne.glasVon(id);
      if (glas && buehne.figur(id)) {
        g.einwerfen({ x: glas.x, y: GLASINNEN.boden, z: glas.z });
        this.faellt.set(id, this.uhr + EINWURF);
      } else g.abbrechen();
    }
    switch (soll.split(':')[0]) {
      case 'heben': g.heben(HEBEHOEHE + DINGMASS[DINGE[a.haelt!.nr]!.art].h); break;
      case 'wehen': {
        const d = dinge.filter((e) => e.lage === 'fliegt').sort((e, f) => f.seit - e.seit)[0];
        if (d) g.wehen({ x: d.von.x, y: 0.4, z: d.von.z }, { x: d.x - d.von.x, z: d.z - d.von.z }, { seit: Math.max(0, zeit - d.seit) });
        break;
      }
      case 'mensch': { const f = buehne.figur(a.traegt!.id); if (f) g.tragen(f); else this.ist = 'frei'; break; }
      case 'greifen': g.greifen({ ...a.anlauf! }, { dauer: a.anlauf!.dauer, seit: Math.max(0, zeit - a.anlauf!.seit) }); break;
      case 'fehlgriff': g.fehlgriff(p); break;
      default:
    }
  }
}

/** Ein Wort je Tätigkeit; ändert es sich, beginnt eine neue Geste. */
export function gesteAus(a: AlienSicht): string {
  if (a.pflicht && a.pflicht.stufe !== 'ruf') return 'fort';
  if (a.traegt) return `mensch:${a.traegt.id}`;
  if (a.haelt) return `heben:${a.haelt.nr}`;
  if (a.anlauf) return `greifen:${a.anlauf.seit}`;
  return a.geste === 'fehlgriff' || a.geste === 'wehen' ? a.geste : 'frei';
}
