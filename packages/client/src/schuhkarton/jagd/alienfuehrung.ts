/**
 * Übersetzt, was der Server vom Alien sagt, in dessen Gesten. Der Server meldet Zustände („trägt Figur 2 seit 14,2 s“), das
 * Modell will Anfänge („jetzt tragen“); hier wird der Wechsel erkannt. Zeichnet nichts und kennt weder Kamera noch Licht.
 */
import type { Object3D } from 'three';

import { DINGE, DINGMASS, inWand, PAPPE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { AlienSicht, DingStand, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

import type { Alien, Jagdgesten } from './modelle/auswahl';
import { HEBEHOEHE } from './modelle/dinge';

/** Was die Hand auf der Bühne anfassen kann. */
export interface Buehne {
  figur(id: number): Object3D | null;
  /** Wo im Schuhkarton die Figur jetzt steht; `null`, wenn sie nicht darin ist. */
  imKarton(id: number): Punkt | null;
  /** Höhe der obersten Fläche an dieser Stelle, ohne Wände. */
  hoeheUnter(p: Punkt): number;
}

/** Vom Loslassen über dem Schuhkarton bis die Figur darin steht. */
const EINWURF = 0.75;
const FEST = /^(greifen|fehlgriff|wehen|werfen|schlagen)/;
/** So schnell gleitet die gezeigte Hand ihrem Ort nach (m/s); etwas flinker als im Kern beim Zupacken, damit sie nie hinterherhinkt. */
const HANDWEG = ALIEN.handTempo * ALIEN.sprint * 1.2;

/** Zum Geist wird sie schon kurz vor der Wand (`vorher`, s): Ihre Finger sind da längst darin. Je Sekunde löst sie sich so schnell auf und wird so schnell wieder fest. */
const GEIST = { vorher: 0.1, auf: 22, fest: 7 } as const;

export class Alienfuehrung {
  private ist = 'frei';
  private stufe: string | null = null;
  /** Bis wann es sich freut oder ärgert; danach jagt es wieder. */
  private launeBis = 0;
  private readonly faellt = new Map<number, number>();
  private uhr = 0;
  private gezappelt = 0;

  constructor(private readonly alien: Alien, private readonly gesten: Jagdgesten, private readonly buehne: Buehne) {}

  /** Hängt die Figur an der Hand oder fällt gerade in den Schuhkarton? Dann stellt die Szene sie nicht hin. */
  haelt(id: number): boolean { return this.ist === `mensch:${id}` || this.faellt.has(id); }
  /** Schwebt die Hand nur über dem Haus? */
  get ruht(): boolean { return this.ist === 'frei'; }

  neu(): void {
    this.geist = 0;
    this.zuletzt = null;
    this.gesten.abbrechen();
    this.alien.neu();
    this.faellt.clear();
    this.ist = 'frei';
    this.ort = null;
  }

  /** `gezappelt`: wie weit sich der, den sie trägt, schon losgezappelt hat. */
  stelle(a: AlienSicht, dinge: readonly DingStand[], zeit: number, hand: Punkt, dt: number, gezappelt = 0): boolean {
    this.uhr += dt;
    this.geistere(hand, dt);
    for (const [id, bis] of this.faellt) if (this.uhr >= bis) this.faellt.delete(id);
    this.stellePflicht(a);
    if (this.uhr >= this.launeBis) this.alien.stimmung('jagt');
    const soll = gesteAus(a), p = { x: hand.x, y: this.buehne.hoeheUnter(hand), z: hand.z };
    if (soll !== this.ist) this.wechsle(a, dinge, soll, zeit, p);
    const riss = gezappelt > this.gezappelt && soll.startsWith('mensch');
    this.gezappelt = gezappelt;
    if (riss) this.gesten.reissen();
    if (soll === 'fort') { this.ort = null; return riss; }
    this.gesten.fuehren(p);
    // Beim Zupacken und Danebengreifen bleibt die Hand, wo sie zugriff, auch wenn der Finger längst weiter ist.
    if (!this.ort) this.ort = { ...p };
    else if (!FEST.test(soll)) {
      const o = this.ort, l = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z), f = l > 0 ? Math.min(1, (HANDWEG * dt) / l) : 1;
      Object.assign(o, { x: o.x + (p.x - o.x) * f, y: o.y + (p.y - o.y) * f, z: o.z + (p.z - o.z) * f });
    }
    this.alien.blick({ x: p.x, y: p.y + 0.8, z: p.z });
    return riss;
  }
  /** Die Stelle unter der Hand, wie man sie gerade sieht; `null`, solange sie fort ist. */
  ort: Punkt3 | null = null;

  /** Wie sehr die Hand gerade ein Geist ist, 0 bis 1: solange sie in einer Wand steckt. */
  geist = 0;
  private zuletzt: Punkt | null = null;
  private geistere(hand: Punkt, dt: number): void {
    const alt = this.zuletzt ?? hand, v = dt > 0 ? GEIST.vorher / dt : 0;
    this.zuletzt = { x: hand.x, z: hand.z };
    const drin = inWand(hand) || inWand({ x: hand.x + (hand.x - alt.x) * v, z: hand.z + (hand.z - alt.z) * v });
    this.geist += ((drin ? 1 : 0) - this.geist) * (1 - Math.exp(-(drin ? GEIST.auf : GEIST.fest) * dt));
  }

  private stellePflicht(a: AlienSicht): void {
    const stufe = a.pflicht?.stufe ?? null;
    if (stufe === this.stufe) return;
    if (stufe !== null) { this.gesten.abbrechen(); this.ist = 'fort'; }
    this.stufe = stufe;
    this.alien.pflicht(a.pflicht && { stufe: a.pflicht.stufe, spiel: a.pflicht.spiel });
  }

  private laune(name: 'triumphiert' | 'veraergert', dauer: number): void { this.launeBis = this.uhr + dauer; this.alien.stimmung(name); }

  private wechsle(a: AlienSicht, dinge: readonly DingStand[], soll: string, zeit: number, p: { x: number; y: number; z: number }): void {
    const { gesten: g, buehne } = this, [war, nr] = this.ist.split(':'), id = Number(nr);
    this.ist = soll;
    // `heben` hält an, bis jemand es ablöst; danach schwebt die Hand wieder von selbst.
    if (war === 'heben') g.abbrechen();
    if (war === 'mensch') {
      const platz = buehne.imKarton(id);
      if (platz && buehne.figur(id)) {
        g.einwerfen({ x: platz.x, y: 0, z: platz.z }, { rand: PAPPE.hoehe });
        this.faellt.set(id, this.uhr + EINWURF);
      } else if (soll !== 'werfen') g.abbrechen();
    }
    switch (soll.split(':')[0]) {
      case 'heben': g.heben(HEBEHOEHE + DINGMASS[DINGE[a.haelt!.nr]!.art].h); break;
      case 'wehen': {
        const d = dinge.filter((e) => e.lage === 'fliegt').sort((e, f) => f.seit - e.seit)[0];
        if (d) g.wehen({ x: d.von.x, y: 0.4, z: d.von.z }, { x: d.x - d.von.x, z: d.z - d.von.z }, { seit: Math.max(0, zeit - d.seit) });
        break;
      }
      case 'mensch': { const f = buehne.figur(a.traegt!.id); if (f) { g.tragen(f); this.laune('triumphiert', 2.4); } else this.ist = 'frei'; break; }
      case 'greifen': g.greifen({ ...a.anlauf! }, { dauer: a.anlauf!.dauer, seit: Math.max(0, zeit - a.anlauf!.seit) }); break;
      case 'werfen': g.werfen(a.wurf ?? { x: 0, z: -1 }); this.laune('triumphiert', 1.4); break;
      case 'fehlgriff': g.fehlgriff(p); this.laune('veraergert', 1.6); break;
      // Nach dem Aufschlag heißt sie nur noch `schlagen`: Die Geste von eben läuft dann weiter.
      case 'schlagen': {
        const s = a.schlag;
        if (!s) break;
        this.ort = { x: s.x, y: s.y, z: s.z };
        g.schlagen(this.ort, { dauer: s.dauer, umkreis: SCHLAG.umkreis, seit: Math.max(0, zeit - s.seit) });
        break;
      }
      default:
    }
  }
}

/** Ein Wort je Tätigkeit; ändert es sich, beginnt eine neue Geste. */
export function gesteAus(a: AlienSicht): string {
  if (a.pflicht) return 'fort';
  if (a.traegt) return `mensch:${a.traegt.id}`;
  if (a.haelt) return `heben:${a.haelt.nr}`;
  if (a.anlauf) return `greifen:${a.anlauf.seit}`;
  if (a.schlag) return `schlagen:${a.schlag.seit}`;
  return a.geste === 'fehlgriff' || a.geste === 'wehen' || a.geste === 'werfen' || a.geste === 'schlagen' ? a.geste : 'frei';
}
