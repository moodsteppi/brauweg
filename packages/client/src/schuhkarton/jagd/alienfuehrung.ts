/**
 * Übersetzt, was der Server vom Alien sagt, in dessen Gesten. Der Server meldet Zustände („trägt Figur 2 seit 14,2 s“), das
 * Modell will Anfänge („jetzt tragen“); hier wird der Wechsel erkannt. Zeichnet nichts und kennt weder Kamera noch Licht.
 */
import type { Object3D } from 'three';

import { hoeheAuf, obersteFlaeche } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { AlienSicht, Flaeche, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, KLOPFEN, SCHUETTELN, WIRKUNG } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Alien, Jagdgesten } from './modelle/auswahl';
import { GLASINNEN } from './modelle/glas';

/** Was die Hand auf der Bühne anfassen kann. */
export interface Buehne {
  figur(id: number): Object3D | null;
  wagen(nr: number): Object3D;
  /** In welchem Glas die Figur jetzt sitzt. */
  glasVon(id: number): Punkt | null;
  bauwerk(id: number): { x: number; y: number; z: number } | null;
  /** Die Kiste wackelt um so viele Meter zur Seite. */
  wackle(x: number): void;
}

/** Vom Loslassen über dem Glas bis die Figur darin steht. */
const EINWURF = 1;
const FEST = /^(greifen|fehlgriff|klopfen)/;
/** So schnell gleitet die gezeigte Hand ihrem Ort nach (m/s); etwas flinker als im Kern, damit sie nie hinterherhinkt. */
const HANDWEG = ALIEN.handTempo * 1.2;

/**
 * Wer knapp neben ein Bauwerk zeigt, dem setzt der Kern die Hand genau auf dessen Kante. Im Bild gleitet sie dorthin und kommt
 * ein Haar daneben an; ohne diesen Rand (m) fiele sie dort auf den Boden und die Finger steckten unter Dach oder Rampe.
 */
const KANTE = 0.03;

export function hoeheUnter(p: Punkt, gebaut: readonly Flaeche[] = []): number {
  const breiter = gebaut.map((g) => ({ ...g, b: g.b + 2 * KANTE, t: g.t + 2 * KANTE })), f = obersteFlaeche(p.x, p.z, breiter);
  return f ? hoeheAuf(f, p.x, p.z) : 0;
}

export class Alienfuehrung {
  private ist = 'frei';
  private stufe: string | null = null;
  private stufeSeit = 0;
  private readonly faellt = new Map<number, number>();
  private uhr = 0;

  constructor(private readonly alien: Alien, private readonly gesten: Jagdgesten, private readonly buehne: Buehne) {}

  /** Hängt die Figur an der Hand oder fällt gerade ins Glas? Dann stellt die Szene sie nicht hin. */
  haelt(id: number): boolean { return this.ist === `mensch:${id}` || this.faellt.has(id); }
  /** Tut die Hand gerade nichts, als über der Arena zu schweben? */
  get ruht(): boolean { return this.ist === 'frei'; }
  haeltWagen(nr: number): boolean { return this.ist === `wagen:${nr}`; }
  /** Stufe der Pflicht und Sekunden darin, für das Beben beim Aufstehen. */
  get pflicht(): { stufe: string; t: number } | null { return this.stufe === null ? null : { stufe: this.stufe, t: this.uhr - this.stufeSeit }; }

  neu(): void {
    this.gesten.abbrechen();
    this.faellt.clear();
    this.ist = 'frei';
    this.ort = null;
  }

  /** `gebaut`: die Flächen der Bauwerke, damit die Hand auf dem Dach liegt und nicht darin steckt. */
  stelle(a: AlienSicht, zeit: number, hand: Punkt, dt: number, gebaut: readonly Flaeche[] = []): void {
    this.uhr += dt;
    for (const [id, bis] of this.faellt) if (this.uhr >= bis) this.faellt.delete(id);
    this.stellePflicht(a);
    const soll = gesteAus(a), p = { x: hand.x, y: hoeheUnter(hand, gebaut), z: hand.z };
    if (soll !== this.ist) this.wechsle(a, soll, zeit, p, gebaut);
    if (soll === 'fort') { this.ort = null; return; }
    this.gesten.fuehren(p);
    // Beim Zupacken und Danebengreifen bleibt die Hand, wo sie zugriff, auch wenn der Finger längst weiter ist.
    if (!this.ort) this.ort = { ...p };
    else if (!FEST.test(soll)) {
      const o = this.ort, l = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z), f = l > 0 ? Math.min(1, (HANDWEG * dt) / l) : 1;
      Object.assign(o, { x: o.x + (p.x - o.x) * f, y: o.y + (p.y - o.y) * f, z: o.z + (p.z - o.z) * f });
    }
    if (a.reisst) this.gesten.fortschritt(this.reissAnteil);
    this.alien.blick({ x: p.x, y: p.y + 0.8, z: p.z });
  }
  /** Die Stelle unter der Hand, wie man sie gerade sieht; `null`, solange sie fort ist. */
  ort: Punkt3 | null = null;
  /** Wie weit der Abriss ist; steht am Bauwerk, nicht beim Alien. */
  reissAnteil = 0;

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

  private wechsle(a: AlienSicht, soll: string, zeit: number, p: Punkt3, gebaut: readonly Flaeche[]): void {
    const { gesten: g, buehne } = this, [war, nr] = this.ist.split(':'), id = Number(nr);
    this.ist = soll;
    if (war === 'abreissen') { if (buehne.bauwerk(id)) g.loslassen(); else g.fortschritt(1); }
    if (war === 'wagen') g.abbrechen();
    if (war === 'mensch') {
      const glas = buehne.glasVon(id);
      if (glas && buehne.figur(id) && soll !== 'geblendet') {
        g.einwerfen({ x: glas.x, y: GLASINNEN.boden, z: glas.z });
        this.faellt.set(id, this.uhr + EINWURF);
      } else g.abbrechen();
    }
    switch (soll.split(':')[0]) {
      case 'geblendet': g.geblendet({ dauer: WIRKUNG.blinklampe.dauer }); break;
      case 'schuetteln': {
        const s = a.schuettelt!, laeuft = s.stufe === 'laeuft' ? SCHUETTELN.ankuendigung : 0;
        g.schuetteln({ dauer: SCHUETTELN.ankuendigung, wackeln: SCHUETTELN.dauer, seit: laeuft + Math.max(0, zeit - s.seit), beiVersatz: (x) => buehne.wackle(x) });
        break;
      }
      case 'klopfen': g.klopfen({ ...a.klopft! }, { dauer: KLOPFEN.anlauf, radius: KLOPFEN.umkreis, seit: Math.max(0, zeit - a.klopft!.seit) }); break;
      case 'abreissen': {
        const nr = a.reisst!.bauwerk, b = buehne.bauwerk(nr) ?? p;
        // Einen Meter über dem Fuß sind bei Leiter und Korb Sprossen und Rand. Dach und Rampe liegen höher: Die packt sie von oben, wo man hinzeigt.
        const vonOben = gebaut.some((f) => f.bauwerk === nr && (f.deckt || f.schraege));
        g.abreissen(vonOben ? { x: p.x, y: p.y + 0.1, z: p.z } : { x: b.x, y: b.y + 1, z: b.z }, { boden: vonOben ? p.y : b.y });
        break;
      }
      case 'mensch': { const f = buehne.figur(a.traegt!.art === 'mensch' ? a.traegt!.id : -1); if (f) g.tragen(f); else this.ist = 'frei'; break; }
      case 'wagen': g.tragen(buehne.wagen(a.traegt!.art === 'wagen' ? a.traegt!.nr : 0), 0.4); break;
      case 'greifen': g.greifen({ ...a.anlauf! }, { dauer: a.anlauf!.dauer, seit: Math.max(0, zeit - a.anlauf!.seit) }); break;
      case 'fehlgriff': g.fehlgriff(p); break;
      default:
    }
  }
}

/** Ein Wort je Tätigkeit; ändert es sich, beginnt eine neue Geste. */
export function gesteAus(a: AlienSicht): string {
  if (a.pflicht && a.pflicht.stufe !== 'ruf') return 'fort';
  if (a.geblendet) return 'geblendet';
  if (a.schuettelt) return 'schuetteln';
  if (a.klopft) return `klopfen:${a.klopft.seit}`;
  if (a.reisst) return `abreissen:${a.reisst.bauwerk}`;
  if (a.traegt) return a.traegt.art === 'mensch' ? `mensch:${a.traegt.id}` : `wagen:${a.traegt.nr}`;
  if (a.anlauf) return `greifen:${a.anlauf.seit}`;
  return a.geste === 'fehlgriff' ? 'fehlgriff' : 'frei';
}
