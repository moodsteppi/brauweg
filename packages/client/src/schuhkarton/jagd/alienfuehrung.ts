/**
 * Übersetzt, was der Server vom Alien sagt, in dessen Gesten. Der Server meldet Zustände („trägt Figur 2 seit 14,2 s“), das
 * Modell will Anfänge („jetzt tragen“); hier wird der Wechsel erkannt. Zeichnet nichts und kennt weder Kamera noch Licht.
 */
import type { Object3D } from 'three';

import { DINGE, DINGMASS, inWand, PAPPE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { zappeltakt } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { AlienSicht, DingStand, Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FLITZER, SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Feder, Gleiter } from '../gleiten';
import { bildhoehe, insBild } from './ebene';
import type { Alien, Jagdgesten } from './modelle/auswahl';
import { HEBEHOEHE } from './modelle/dinge';
import { WAFFENHOCH } from './modelle/waffen';

/** Was die Hand auf der Bühne anfassen kann. */
export interface Buehne {
  figur(id: number): Object3D | null;
  /** Wo im Schuhkarton die Figur jetzt steht; `null`, wenn sie nicht darin ist. */
  imKarton(id: number): Punkt | null;
  /** Höhe der obersten Fläche an dieser Stelle, ohne Wände, wie sie im Bild liegt (ebene.ts). */
  hoeheUnter(p: Punkt): number;
}

/** Vom Loslassen über dem Schuhkarton bis die Figur darin steht. */
const EINWURF = 0.75;
/** In diesem Anteil des Anlaufs, höchstens so lange (s), gleitet sie an die Stelle, an der sie ausholt oder zupackt: rechtzeitig, und nicht schneller als nötig. */
const HIN = { anteil: 0.65, hoechstens: 0.2 } as const;
/** So straff (je Sekunde) folgt die Höhe der Fläche unter ihr, wenn sie über eine Kante kommt. */
const STUFE = 34;

/** Zum Geist wird sie schon kurz vor der Wand (`vorher`, s): Ihre Finger sind da längst darin. Je Sekunde löst sie sich so schnell auf und wird so schnell wieder fest. */
const GEIST = { vorher: 0.1, auf: 22, fest: 7 } as const;

/** So viel höher hält sie den Flitzer, wenn jemand darin sitzt: Dessen Kopf muss noch unter ihre Finger passen. */
const KOPFHOCH = 0.45;

/** So hoch reicht die Kreatur den Fingern entgegen. Die Ohren dürfen dazwischen hindurchschauen. */
const PELZHOCH = 0.7;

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
    this.verschwinde();
  }
  private verschwinde(): void { this.ort = null; this.gleiter.neu(); this.hoehe.neu(); }

  /** `gezappelt`: wie weit sich der, den sie trägt, schon losgezappelt hat. `um`: die Zeit, nach der er strampelt (Ablaufbild). */
  stelle(a: AlienSicht, dinge: readonly DingStand[], zeit: number, hand: Punkt, dt: number, gezappelt = 0, um = zeit): boolean {
    this.uhr += dt;
    this.geistere(hand, dt);
    for (const [id, bis] of this.faellt) if (this.uhr >= bis) this.faellt.delete(id);
    this.stellePflicht(a);
    if (this.uhr >= this.launeBis) this.alien.stimmung('jagt');
    const soll = gesteAus(a);
    if (soll === 'fort') this.verschwinde();
    else {
      // Holt sie aus oder packt sie zu, liegt sie im Kern fest. Keinen Augenblick länger: Danach fährt sie dort sofort weiter, und hier gleitet sie hinterher, statt zu warten und dann zu springen.
      const liegt = a.schlag ?? a.anlauf, p = this.gleiter.bild(liegt ?? hand, liegt ? `${liegt.seit}` : '', dt, liegt ? Math.min(HIN.hoechstens, HIN.anteil * liegt.dauer) : undefined);
      this.ort = { x: p.x, y: this.hoehe.bild(liegt ? bildhoehe(liegt) : this.buehne.hoeheUnter(p), dt, STUFE), z: p.z };
      this.gesten.fuehren(this.ort, a.traegt ? taktanteil(a.traegt, um) : 0);
    }
    if (soll !== this.ist) this.wechsle(a, dinge, soll, zeit);
    const riss = gezappelt > this.gezappelt && a.traegt !== null;
    this.gezappelt = gezappelt;
    if (riss) this.gesten.reissen();
    if (this.ort) this.alien.blick({ x: this.ort.x, y: this.ort.y + 0.8, z: this.ort.z });
    return riss;
  }
  private readonly gleiter = new Gleiter();
  private readonly hoehe = new Feder();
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

  private wechsle(a: AlienSicht, dinge: readonly DingStand[], soll: string, zeit: number): void {
    const { gesten: g, buehne } = this, [war, nr] = this.ist.split(':'), id = Number(nr);
    this.ist = soll;
    // `heben` hält an, bis jemand es ablöst; danach schwebt die Hand wieder von selbst.
    if (war === 'heben') g.loslassen();
    if (war === 'mensch') {
      const platz = buehne.imKarton(id);
      if (platz && buehne.figur(id)) {
        g.einwerfen({ x: platz.x, y: 0, z: platz.z }, { rand: PAPPE.hoehe });
        this.faellt.set(id, this.uhr + EINWURF);
      } else if (soll !== 'werfen') g.loslassen();
    }
    switch (soll.split(':')[0]) {
      case 'heben': g.heben(HEBEHOEHE + (a.waffe ? WAFFENHOCH : a.haelt ? DINGMASS[DINGE[a.haelt.nr]!.art].h : a.kreatur ? PELZHOCH : FLITZER.hoehe + KOPFHOCH)); break;
      case 'wehen': {
        const d = dinge.filter((e) => e.lage === 'fliegt').sort((e, f) => f.seit - e.seit)[0];
        if (d) g.wehen(insBild({ x: d.von.x, y: 0.4, z: d.von.z }), { x: d.x - d.von.x, z: d.z - d.von.z }, { seit: Math.max(0, zeit - d.seit) });
        break;
      }
      case 'mensch': { const f = buehne.figur(a.traegt!.id); if (f) { g.tragen(f); this.laune('triumphiert', 2.4); } else this.ist = 'frei'; break; }
      case 'greifen': g.greifen(this.ort!, { dauer: a.anlauf!.dauer, seit: Math.max(0, zeit - a.anlauf!.seit) }); break;
      case 'werfen': g.werfen(a.wurf ?? { x: 0, z: -1 }); this.laune('triumphiert', 1.4); break;
      case 'fehlgriff': g.fehlgriff(this.ort!); this.laune('veraergert', 1.6); break;
      // Nach dem Aufschlag heißt sie nur noch `schlagen`: Die Geste von eben läuft dann weiter.
      case 'schlagen': {
        const s = a.schlag;
        if (!s) break;
        g.schlagen(this.ort!, { dauer: s.dauer, umkreis: SCHLAG.umkreis, seit: Math.max(0, zeit - s.seit) });
        break;
      }
      default:
    }
  }
}

/** So viel des Takts, in dem er in der Hand strampelt, ist um diese Zeit schon vorbei, 0 bis 1. */
export function taktanteil(griff: NonNullable<AlienSicht['traegt']>, um: number): number { const { im, lang } = zappeltakt(griff, um); return im / lang; }

/** Ein Wort je Tätigkeit; ändert es sich, beginnt eine neue Geste. */
export function gesteAus(a: AlienSicht): string {
  if (a.pflicht) return 'fort';
  // Auch mit jemandem darin hält sie das Auto und nicht ihn.
  if (a.flitzer) return 'heben:flitzer';
  if (a.traegt) return `mensch:${a.traegt.id}`;
  if (a.waffe) return 'heben:waffe';
  if (a.haelt) return `heben:${a.haelt.nr}`;
  if (a.kreatur) return 'heben:kreatur';
  if (a.anlauf) return `greifen:${a.anlauf.seit}`;
  if (a.schlag) return `schlagen:${a.schlag.seit}`;
  return a.geste === 'fehlgriff' || a.geste === 'wehen' || a.geste === 'werfen' || a.geste === 'schlagen' ? a.geste : 'frei';
}
