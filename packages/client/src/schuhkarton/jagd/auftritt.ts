/**
 * Ein Alien auf der Bühne: sein Körper, dessen Gesten, der Weg seiner Hand, was davon durchscheinend ist, und die Zeichen, die ihm vorausgehen.
 * Ab sechs Plätzen spielen zwei; dann steht jedes für sich hier, und die Szene stellt sie nacheinander.
 */
import type { Object3D, PerspectiveCamera, WebGLRenderer } from 'three';

import { aliensIn } from '@brauweg/schuhkarton-kern/jagd/tun';
import type { AlienSicht, Punkt, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { mische } from '../abgleich';
import { Feder, Gleiter } from '../gleiten';
import { ALIENFARBEN } from '../modelle/alien/farben';
import { SCHWEBEN } from '../modelle/alien/jagdgesten';
import { Alienfuehrung, type Buehne } from './alienfuehrung';
import { bildhoehe } from './ebene';
import { Freiblick } from './freiblick';
import { geisterwellen } from './geisterwellen';
import { JAGDMODELLE, type Alien, type Jagdgesten } from './modelle/auswahl';
import { baueWelle } from './modelle/welle';
import type { Ringe } from './modelle/wirkung';

/** So schnell zieht sich der Arm zurück und wieder vor (je Sekunde). Vor muss er da sein, ehe die Hand zupackt. */
const ARM_WEG = 4, ARM_DA = 14;
/** So lange (s) braucht der Fangkreis für die Menschen bis an die Stelle, an der die Hand zupackt; so straff (je Sekunde) geht seine Höhe mit. */
const WARNHIN = 0.1, STUFE = 34;

/** Was die Sicht von dem mit dieser Nummer sagt. */
export const alienVon = (s: Pick<Sicht, 'alien' | 'weitere'>, nr: number): AlienSicht => aliensIn(s).find((a) => a.nr === nr) ?? s.alien;

export class Auftritt {
  readonly fuehrung: Alienfuehrung;
  readonly gesten: Jagdgesten;
  /** Für Hand und Arm. Hält die Hand jemanden, verdeckt ihn der vordere Finger sonst ganz; wer entkommen ist, sieht damit den Arm gekürzt. */
  readonly frei: Freiblick;
  readonly welle = baueWelle();
  /** Zu welcher Welle schon geklopft wurde, und ob die große schon unter einem durch ist. */
  klopfte: { seit: number; nr: number; da: boolean } | null = null;
  /** Wie sehr es gerade durch eine Wand geistert, mit der Hand oder dem Körper, den man sieht. */
  geist = 0;
  armRuhe = 0;

  /** `nr`: das wievielte es ist; danach richtet sich seine Farbe. `fuerMenschen`: Wer es von unten sieht, sieht die Hand höher schweben. */
  constructor(readonly nr: number, readonly modell: Alien, flaeche: WebGLRenderer, buehne: Buehne, fuerMenschen: boolean) {
    this.frei = new Freiblick(flaeche);
    this.frei.anwenden(modell.gruppe);
    this.gesten = JAGDMODELLE.gesten(modell, fuerMenschen ? SCHWEBEN.fuerMenschen : SCHWEBEN.fuerSich);
    this.fuehrung = new Alienfuehrung(modell, this.gesten, buehne);
  }

  /** Woran man es auf der Karte und im Bild erkennt. */
  get farbe(): string { return ALIENFARBEN[this.nr % ALIENFARBEN.length]!; }
  get ort(): Punkt3 | null { return this.fuehrung.ort; }
  get netze(): Object3D[] { return [this.modell.gruppe, this.welle.netz]; }

  neu(): void { this.fuehrung.neu(); this.warnweg.takt = -9; }
  /** Was in keiner Sicht steht, wenn eine neue Szene die alte ablöst. */
  uebernimm(alt: Auftritt): void { Object.assign(this, { klopfte: alt.klopfte, armRuhe: alt.armRuhe }); }
  entsorgen(): void { this.welle.entsorgen(); }

  /** Kürzt den Arm, der von hinten über die Kamera reicht. `wehen`: Dann geschieht mehr als an dieser Hand. */
  kuerze(kamera: PerspectiveCamera, sonst: Punkt3, wehen: boolean, dt: number): void {
    const ruht = this.fuehrung.ruht ? 1 : 0;
    this.armRuhe += (ruht - this.armRuhe) * (1 - Math.exp(-(ruht ? ARM_WEG : ARM_DA) * dt));
    this.frei.naehe(kamera, this.ort ?? sonst, wehen, this.armRuhe);
  }

  /** Wo eine Wand nachgibt, laufen Ringe; am Körper nur, wenn man den sieht. */
  geisterringe(ringe: Ringe, koerper: boolean, uhr: number): void {
    const { modell, ort: hand } = this;
    if (hand) for (const r of geisterwellen({ x: hand.x, y: hand.y + 2.6, z: hand.z }, 1, 2.6, this.fuehrung.geist, uhr)) ringe.ring(r);
    if (koerper) for (const r of geisterwellen({ x: modell.ort.x, y: modell.ort.boden + 5.4, z: modell.ort.z }, 1.8, 5, modell.geist, uhr)) ringe.ring(r);
  }

  // ------------------------------------------------------------ Der Fangkreis, wie ihn die Menschen sehen

  /** Von welcher Meldung zu welcher die Hand gerade unterwegs ist. */
  private readonly warnweg = { von: { x: 0, z: 0 }, bis: { x: 0, z: 0 }, takt: -9, t: 1 };
  private readonly warnort = new Gleiter();
  private readonly warnhoehe = new Feder();
  /**
   * Wo er liegt; `null`, solange die Hand nach niemandem greift. Erst schießt er mit ihr heran, dann liegt er fest. Er richtet sich nach der neuesten
   * Meldung und nicht nach dem Bild, das ein wenig später dran ist, und er blendet nicht ein: Zwei Zehntel sind ohnehin knapp genug.
   */
  warnung({ greift, anlauf, hand }: AlienSicht, takt: number, dt: number, hoeheUnter: (p: Punkt) => number): Punkt3 | null {
    // Meldungen kommen zwanzigmal je Sekunde. Er läuft von einer zur nächsten, statt mit jeder einen Satz zu machen, und kennt den Weg der Hand schon, wenn er erscheint.
    const w = this.warnweg, auf = (): Punkt => ({ x: mische(w.von.x, w.bis.x, w.t), z: mische(w.von.z, w.bis.z, w.t) });
    if (w.takt !== takt) Object.assign(w, { von: Math.abs(takt - w.takt) > 4 ? hand : auf(), bis: hand, takt, t: 0 });
    w.t = Math.min(1, w.t + dt / DT);
    // Gilt der Griff einem Ding, dann zittert das; einen Kreis gibt es dafür nicht.
    if (!greift || (anlauf && anlauf.ding !== null)) { this.warnort.neu(); this.warnhoehe.neu(); return null; }
    const p = this.warnort.bild(anlauf ?? auf(), anlauf ? `${anlauf.seit}` : '', dt, WARNHIN);
    return { ...p, y: this.warnhoehe.bild(anlauf ? bildhoehe(anlauf) : hoeheUnter(p), dt, STUFE) };
  }
}
