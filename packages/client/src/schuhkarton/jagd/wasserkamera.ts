/**
 * Die Kamera im großen Aquarium (aquarium.ts im Kern).
 *
 * Unter Wasser gibt es kein Oben und Unten zum Festhalten: Man dreht sie frei um sich herum, auch steil von unten und von oben. Sie bleibt dabei im Becken. Nach Norden und Süden ist es dort eng, und
 * was ihr zur Scheibe hin fehlt, holt sie sich längs davon, wie im Spinnentunnel (gangkamera.ts). In der Höhle rückt sie dicht hinter ihn, und steigt er, schaut sie ein wenig mit hinauf.
 *
 * Nur Rechnen, wie kamera.ts. Draußen zeigt sie, was die gewohnte zeigt, und an der Wasserhaut gleitet sie hinüber.
 */
import { BECKEN, RIFFHOEHLE, RIFFSIMS, WASSERSPIEGEL, WRACK } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { klemme, type Flaeche } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { hochkant, kurz, richtungAus, type Kameralage } from './kamera';
import { freierArm } from './kameraarm';
import { zwischen } from './wandkamera';

/** `weit`: so viele Meter hinter ihm, quer und hochkant, und mit einem Fisch so viel Mal so weit. `nah`: näher nur, wo gar kein Platz ist. `neigung`: von selbst so weit von oben. `wischen`: so steil von unten und von oben. */
const BLICK = { weit: [3.6, 4.6], ritt: 1.3, hoehle: 1.7, nah: 1.15, neigung: 0.16, wischen: [-1.2, 1.15], offener: 4, mitte: 0.9 } as const;
/** So weit bleibt sie von Scheibe, Fels und Wasserspiegel weg. */
const LUFT = 0.35;
/** So straff (je Sekunde) folgt sie ihm und dem Finger, rückt heran und wieder weg; `sanft`: mit weniger Bewegung. */
const FOLGT = { auge: 14, platz: 11, heran: 16, weg: 3, sanft: 0.6 } as const;
/** Steigt oder sinkt er, neigt sie sich so weit mit: je Meter in der Sekunde, höchstens, und so straff. */
const MIT = { je: 0.09, hoechstens: 0.3, straff: 2.2 } as const;
/** So lange (s) braucht sie durch die Wasserhaut. */
const HIN = 0.45, ZURUECK = 0.5;
/** Erst wenn er so weit in die andere Richtung schaut, wechselt sie die Seite: Genau quer sprange sie sonst hin und her. */
const WECHSELT = 0.2;

interface Kasten { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
const innen = (k: Kasten): Kasten => ({ x0: k.x0 + LUFT, x1: k.x1 - LUFT, y0: k.y0 + LUFT, y1: k.y1 - LUFT, z0: k.z0 + LUFT, z1: k.z1 - LUFT });
const BECKENRAUM = innen({ x0: BECKEN.x0 + BECKEN.glas, x1: BECKEN.x1, y0: 0, y1: WASSERSPIEGEL, z0: BECKEN.z0 + BECKEN.glas, z1: BECKEN.z1 });
const HOEHLE = innen({ ...RIFFHOEHLE, y0: 0, y1: RIFFHOEHLE.hoch });
const inHoehle = (p: Punkt3): boolean => p.x < RIFFHOEHLE.x1 && p.x > RIFFHOEHLE.x0 && p.z > RIFFHOEHLE.z0 && p.z < RIFFHOEHLE.z1 && p.y < RIFFHOEHLE.hoch;

const klotz = (id: string, x0: number, x1: number, z0: number, z1: number, y0: number, y1: number): Flaeche => ({ id, x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0, y: y1, dicke: y1 - y0 });
/** Was sie im Becken aufhält: die Schale der Höhle mit ihrem Mund, das Riff darüber und das Wrack. */
export const IM_BECKEN: readonly Flaeche[] = (({ x0, x1, z0, z1, hoch, dach, mund }) => [
  klotz('hoehlendach', x0, x1 + 0.3, z0 - 0.3, z1, hoch, dach), klotz('hoehle-nord', x0, x1 + 0.3, z0 - 0.3, z0, 0, dach),
  klotz('hoehle-ost-1', x1, x1 + 0.3, z0, mund.z0, 0, dach), klotz('hoehle-ost-2', x1, x1 + 0.3, mund.z1, z1, 0, dach), klotz('hoehle-sturz', x1, x1 + 0.3, mund.z0, mund.z1, mund.hoch, dach),
  klotz('riff', RIFFSIMS.x0, RIFFSIMS.x1, RIFFSIMS.z0, RIFFSIMS.z1, dach, RIFFSIMS.hoehe), klotz('wrack', WRACK.x - WRACK.r * 0.8, WRACK.x + WRACK.r * 0.8, WRACK.z - WRACK.r * 0.8, WRACK.z + WRACK.r * 0.8, 0, WRACK.hoehe),
])(RIFFHOEHLE);

/** Steht er dicht vor Fels, endet der Platz für sie schon davor: auf der Seite, auf der er davorsteht. */
function vorFels(auge: Punkt3, k: Kasten): Kasten {
  const r = { ...k };
  for (const f of IM_BECKEN) {
    const x = auge.x - f.x, y = auge.y - (f.y - f.dicke / 2), z = auge.z - f.z, dx = Math.abs(x) - f.b / 2, dy = Math.abs(y) - f.dicke / 2, dz = Math.abs(z) - f.t / 2, weit = Math.max(dx, dy, dz);
    if (weit <= 0 || weit > BLICK.nah + LUFT) continue;
    const luft = Math.min(LUFT, weit * 0.9);
    if (weit === dx) { if (x > 0) r.x0 = Math.max(r.x0, f.x + f.b / 2 + luft); else r.x1 = Math.min(r.x1, f.x - f.b / 2 - luft); }
    else if (weit === dz) { if (z > 0) r.z0 = Math.max(r.z0, f.z + f.t / 2 + luft); else r.z1 = Math.min(r.z1, f.z - f.t / 2 - luft); }
    else if (y > 0) r.y0 = Math.max(r.y0, f.y + luft); else r.y1 = Math.min(r.y1, f.y - f.dicke - luft);
  }
  return r;
}

const naehere = (von: number, nach: number, rate: number, dt: number): number => von + (nach - von) * (1 - Math.exp(-rate * dt));
const weich = (u: number): number => u * u * (3 - 2 * u);

/**
 * Wo sie um ihn herum Platz hat, gemessen von seinen Augen: dort, wo der Finger sie haben will, und wo ein Kasten das nicht zulässt, weicht sie längs der Scheibe aus.
 * `seiten`: auf welcher Seite sie dabei zuletzt war, je Achse.
 */
export function beckenplatz(auge: Punkt3, gier: number, neigung: number, weit: number, k: Kasten, seiten: { x: number; z: number }): Punkt3 {
  const r = richtungAus(gier, neigung), nach = { x: klemme(auge.x - r.x * weit, k.x0, k.x1) - auge.x, y: klemme(auge.y - r.y * weit, k.y0, k.y1) - auge.y, z: klemme(auge.z - r.z * weit, k.z0, k.z1) - auge.z };
  for (const a of ['x', 'z'] as const) if (seiten[a] === 0 || Math.abs(r[a]) > WECHSELT) seiten[a] = r[a] > 0 ? -1 : 1;
  const fehlt = BLICK.nah ** 2 - nach.x ** 2 - nach.y ** 2 - nach.z ** 2;
  if (fehlt <= 0) return nach;
  // Die Achse, zu der ohnehin Platz ist, und darauf die Seite, auf der sie schon ist, solange sie dort hinpasst.
  const platz = (a: 'x' | 'z', s: number): number => (s < 0 ? auge[a] - k[`${a}0`] : k[`${a}1`] - auge[a]), a = Math.max(platz('x', -1), platz('x', 1)) * Math.abs(r.z) >= Math.max(platz('z', -1), platz('z', 1)) * Math.abs(r.x) ? 'x' : 'z';
  const braucht = Math.sqrt(nach[a] ** 2 + fehlt), s = platz(a, seiten[a]) >= braucht ? seiten[a] : -seiten[a];
  seiten[a] = s;
  return { ...nach, [a]: s * Math.min(braucht, Math.max(0, platz(a, s))) };
}

export class Wasserkamera {
  /** 0: die gewohnte Kamera, 1: ihr eigener Blick. */
  private da = 0;
  private auge: Punkt3 | null = null;
  private platz: Punkt3 | null = null;
  private arm = 1;
  private gewischt = 0;
  private mit = 0;
  private war: Punkt3 | null = null;
  private seiten = { x: 0, z: 0 };
  private zuletzt: Kameralage | null = null;
  /** `sanft`: weniger Bewegung. */
  constructor(private readonly sanft = false) {}

  neu(): void { this.da = 0; this.auge = this.platz = this.war = this.zuletzt = null; this.gewischt = this.mit = 0; this.arm = 1; this.seiten = { x: 0, z: 0 }; }
  get an(): boolean { return this.da > 0.5; }

  /**
   * `f`: wo er ist. `drin`: Er ist im Wasser. `fisch`: Er reitet einen. `gier`: wohin der Spieler schaut. `gehoben`: um so viel hat ein Finger sie seit dem letzten Bild steiler gestellt.
   * `dreht`: um so viel schaut das Bild an dem vorbei, was der Spieler gedreht hat; danach richtet sich der Stick.
   */
  bild(dt: number, f: Punkt3, drin: boolean, fisch: boolean, gier: number, sonst: Kameralage, seiten: number, gehoben = 0): { lage: Kameralage; dreht: number } {
    if (!drin && this.da === 0) return { lage: sonst, dreht: 0 };
    this.da = this.sanft ? (drin ? 1 : 0) : klemme(this.da + (drin ? dt / HIN : -dt / ZURUECK), 0, 1);
    if (this.da === 0) { this.neu(); return { lage: sonst, dreht: 0 }; }
    if (drin) this.zuletzt = this.blick(dt, f, fisch, gier, sonst, seiten, gehoben);
    if (!this.zuletzt) return { lage: sonst, dreht: 0 };
    const h = weich(this.da), lage = zwischen(sonst, this.zuletzt, h);
    return { lage, dreht: kurz(this.zuletzt.gier - gier) * h };
  }

  private blick(dt: number, f: Punkt3, fisch: boolean, gier: number, sonst: Kameralage, seiten: number, gehoben: number): Kameralage {
    const hoch = hochkant(seiten), rate = this.sanft ? FOLGT.sanft : 1, soll = { x: f.x, y: f.y + BLICK.mitte, z: f.z }, frisch = this.auge === null, a = this.auge ??= { ...soll };
    a.x = naehere(a.x, soll.x, FOLGT.auge, dt); a.y = naehere(a.y, soll.y, FOLGT.auge, dt); a.z = naehere(a.z, soll.z, FOLGT.auge, dt);
    // Steigt er, schaut sie mit hinauf: Dorthin will er ja.
    const steigt = this.war && dt > 0 ? (f.y - this.war.y) / dt : 0;
    this.war = { ...f };
    this.mit = naehere(this.mit, klemme(-steigt * MIT.je, -MIT.hoechstens, MIT.hoechstens) * rate, MIT.straff, dt);
    this.gewischt = klemme(this.gewischt + gehoben, BLICK.wischen[0] - BLICK.neigung, BLICK.wischen[1] - BLICK.neigung);
    const hoehle = inHoehle(a), weit = hoehle ? BLICK.hoehle : (BLICK.weit[0] + (BLICK.weit[1] - BLICK.weit[0]) * hoch) * (fisch ? BLICK.ritt : 1);
    const neigung = klemme(BLICK.neigung + this.gewischt + this.mit, BLICK.wischen[0], BLICK.wischen[1]), raum = hoehle ? HOEHLE : BECKENRAUM, gerade = beckenplatz(a, gier, neigung, weit, raum, this.seiten);
    const ziel = freierArm(a, { x: a.x + gerade.x, y: a.y + gerade.y, z: a.z + gerade.z }, IM_BECKEN) * Math.hypot(gerade.x, gerade.y, gerade.z) < BLICK.nah ? beckenplatz(a, gier, neigung, weit, vorFels(a, raum), this.seiten) : gerade, p = this.platz ??= { ...ziel };
    p.x = naehere(p.x, ziel.x, FOLGT.platz * rate, dt); p.y = naehere(p.y, ziel.y, FOLGT.platz * rate, dt); p.z = naehere(p.z, ziel.z, FOLGT.platz * rate, dt);
    const frei = freierArm(a, { x: a.x + p.x, y: a.y + p.y, z: a.z + p.z }, IM_BECKEN);
    this.arm = frisch ? frei : naehere(this.arm, frei, frei < this.arm ? FOLGT.heran : FOLGT.weg, dt);
    const l = Math.hypot(p.x, p.y, p.z), s = Math.max(Math.min(1, 0.55 / Math.max(l, 0.01)), this.arm), ort = { x: a.x + p.x * s, y: a.y + p.y * s, z: a.z + p.z * s };
    return { ort, gier: Math.atan2(-p.x, -p.z), neigung: Math.atan2(p.y, Math.hypot(p.x, p.z)), oeffnung: sonst.oeffnung + BLICK.offener };
  }
}
