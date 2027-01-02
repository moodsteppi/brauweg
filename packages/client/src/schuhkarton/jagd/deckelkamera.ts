/**
 * Die Kamera am dicken Kabel und oben auf dem Deckel vom großen Aquarium (aquarium.ts im Kern).
 *
 * Die gewohnte stünde dort höher als die Wände: Man sähe über sie hinweg in den Wald und in die Nachbarzimmer. Hier bleibt sie im Zimmer, unter der Decke, und rückt dafür näher heran. Auf dem
 * Deckel sind das nur gut siebzig Zentimeter Höhe; was ihr zur Wand hin fehlt, holt sie sich längs davon, wie im Becken (wasserkamera.ts).
 *
 * Nur Rechnen, wie kamera.ts. Anderswo zeigt sie, was die gewohnte zeigt, und dazwischen gleitet sie hinüber.
 */
import { BECKEN, DECKEL } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { klemme, MAUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { amDeckelweg } from '@brauweg/schuhkarton-kern/jagd/beckenkoerper';
import { TERRARIENRAUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { hochkant, kurz, type Kameralage } from './kamera';
import { zwischen } from './wandkamera';
import { beckenplatz } from './wasserkamera';

/** So weit bleibt sie von Wänden, Decke, Scheibe und Gitter weg. */
const LUFT = 0.36;
/** Ab dieser Höhe am Kabel übernimmt sie, und erst so viel tiefer gibt sie wieder ab: Sonst schwankte sie an der Grenze. */
const AB = 6, ZURUECK_UM = 0.6;
/** `weit`: so viele Meter hinter ihm, quer und hochkant, am Kabel und auf dem Deckel. `augen`: so hoch über den Füßen schaut sie hin. */
const BLICK = { kabel: [3.6, 4.6], deckel: [2.5, 3], augen: 0.62, neigung: 0.2, wischen: [-0.7, 1], offener: 6 } as const;
const FOLGT = { auge: 14, platz: 9, kante: 3, sanft: 0.6 } as const;
/** So lange (s) gleitet sie hinüber und zurück. */
const HIN = 0.7;

const T = TERRARIENRAUM, DECKE = MAUER.hoehe - LUFT;
/** Am Kabel: das Zimmer vor der Scheibe. */
const VOR_DER_SCHEIBE = { x0: T.x0 + LUFT, x1: T.x1 - LUFT, y0: 0.5, y1: DECKE, z0: T.z0 + LUFT, z1: BECKEN.z0 - LUFT };
/** Oben: über dem Gitter, und nach Norden und Westen ein Stück über die Kante hinaus. */
const UEBERM_DECKEL = { x0: BECKEN.x0 - 2.5, x1: BECKEN.x1 - LUFT, y0: DECKEL.hoehe + LUFT, y1: DECKE, z0: BECKEN.z0 - 2.5, z1: BECKEN.z1 - LUFT };

const naehere = (von: number, nach: number, rate: number, dt: number): number => von + (nach - von) * (1 - Math.exp(-rate * dt));
/**
 * Springt er durch die Luke, bleibt sie oben stehen, bis die Kamera im Wasser ganz übernommen hat. Gäbe sie schon am Rand der Luke ab, führte bis dahin die gewohnte: Die steht über den Wänden,
 * und mitten im Sprung sähe man kurz in den Wald.
 */
const imSchacht = (p: Punkt3): boolean => p.x > BECKEN.x0 && p.x < BECKEN.x1 && p.z > BECKEN.z0 && p.z < BECKEN.z1 && p.y <= DECKEL.hoehe;
type Raum = typeof VOR_DER_SCHEIBE;
const misch = (a: Raum, b: Raum, u: number): Raum => ({ x0: a.x0 + (b.x0 - a.x0) * u, x1: a.x1 + (b.x1 - a.x1) * u, y0: a.y0 + (b.y0 - a.y0) * u, y1: a.y1 + (b.y1 - a.y1) * u, z0: a.z0 + (b.z0 - a.z0) * u, z1: a.z1 + (b.z1 - a.z1) * u });

export class Deckelkamera {
  /** 0: die gewohnte Kamera, 1: ihr eigener Blick. */
  private da = 0;
  private drin = false;
  private auge: Punkt3 | null = null;
  private platz: Punkt3 | null = null;
  private gewischt = 0;
  private seiten = { x: 0, z: 0 };
  /** 0: am Kabel, 1: auf dem Deckel. Wer über die Kante steigt, für den wächst der eine Raum in den anderen. */
  private oben = 0;
  private zuletzt: Kameralage | null = null;
  /** `sanft`: weniger Bewegung. */
  constructor(private readonly sanft = false) {}

  neu(): void { this.da = 0; this.drin = false; this.auge = this.platz = this.zuletzt = null; this.gewischt = 0; this.seiten = { x: 0, z: 0 }; }
  get an(): boolean { return this.da > 0.5; }

  /** `f`: seine Füße, auch im Wasser; `null`: Er ist anderswie unterwegs. Das Übrige wie in `Wasserkamera.bild`. */
  bild(dt: number, f: Punkt3 | null, gier: number, sonst: Kameralage, seiten: number, gehoben = 0): { lage: Kameralage; dreht: number } {
    this.drin = f !== null && (amDeckelweg(f) || imSchacht(f)) && f.y > (this.drin ? AB - ZURUECK_UM : AB);
    if (!this.drin && this.da === 0) return { lage: sonst, dreht: 0 };
    const frisch = this.da === 0;
    this.da = this.sanft ? (this.drin ? 1 : 0) : klemme(this.da + (this.drin ? dt : -dt) / HIN, 0, 1);
    if (this.da === 0) { this.neu(); return { lage: sonst, dreht: 0 }; }
    if (this.drin && f) this.zuletzt = this.blick(frisch ? 0 : dt, f, gier, sonst, seiten, gehoben);
    if (!this.zuletzt) return { lage: sonst, dreht: 0 };
    const h = this.da * this.da * (3 - 2 * this.da);
    return { lage: zwischen(sonst, this.zuletzt, h), dreht: kurz(this.zuletzt.gier - gier) * h };
  }

  private blick(dt: number, f: Punkt3, gier: number, sonst: Kameralage, seiten: number, gehoben: number): Kameralage {
    const ziehtZu = f.y > DECKEL.hoehe - 0.05 || imSchacht(f) ? 1 : 0, hoch = hochkant(seiten), rate = this.sanft ? FOLGT.sanft : 1;
    this.oben = this.auge ? naehere(this.oben, ziehtZu, FOLGT.kante, dt) : ziehtZu;
    const u = this.oben, raum = misch(VOR_DER_SCHEIBE, UEBERM_DECKEL, u), quer = BLICK.kabel[0] + (BLICK.deckel[0] - BLICK.kabel[0]) * u, lang = BLICK.kabel[1] + (BLICK.deckel[1] - BLICK.kabel[1]) * u;
    // Springt er, stößt sein Kopf an die Decke: Sie schaut trotzdem nie höher als sie selbst stehen kann.
    // Und fällt er durch die Luke, bleibt ihr Ziel über dem Gitter: Hinterher geht erst die Kamera im Wasser.
    const soll = { x: f.x, y: Math.min((imSchacht(f) ? DECKEL.hoehe : f.y) + BLICK.augen, DECKE - 0.1), z: f.z }, a = this.auge ??= { ...soll };
    a.x = naehere(a.x, soll.x, FOLGT.auge, dt); a.y = naehere(a.y, soll.y, FOLGT.auge, dt); a.z = naehere(a.z, soll.z, FOLGT.auge, dt);
    this.gewischt = klemme(this.gewischt + gehoben, BLICK.wischen[0] - BLICK.neigung, BLICK.wischen[1] - BLICK.neigung);
    const ziel = beckenplatz(a, gier, BLICK.neigung + this.gewischt, quer + (lang - quer) * hoch, raum, this.seiten), p = this.platz ??= { ...ziel };
    p.x = naehere(p.x, ziel.x, FOLGT.platz * rate, dt); p.y = naehere(p.y, ziel.y, FOLGT.platz * rate, dt); p.z = naehere(p.z, ziel.z, FOLGT.platz * rate, dt);
    const ort = { x: a.x + p.x, y: Math.min(a.y + p.y, DECKE), z: a.z + p.z };
    return { ort, gier: Math.atan2(-p.x, -p.z), neigung: Math.atan2(ort.y - a.y, Math.hypot(p.x, p.z)), oeffnung: sonst.oeffnung + BLICK.offener };
  }
}
