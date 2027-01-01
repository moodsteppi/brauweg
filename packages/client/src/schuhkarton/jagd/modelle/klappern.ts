/**
 * Was im Haus lose steht oder hängt und mitzittert, wenn es daneben kracht: Töpfe, Vase, Lampenschirme, Bilder, Teller, Mäntel. Schlägt die
 * Faust auf, läuft das Beben durchs Zimmer: Das Nächste rührt sich zuerst und am stärksten, dann pendelt es aus.
 *
 * Wer etwas baut, das klappern soll, baut es mit `lose` statt mit `k.an`. Mehr als wackeln darf es nicht: Auf dem Topf steht vielleicht
 * jemand, und für den Kern steht er fest.
 */
import { Matrix4, type Bone } from 'three';

import { ortIn, richtungImPlan } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import type { Punkt, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';

import { lage, type Bastler, type Saeule } from '../../modelle/stil-haus';
import type { Haus } from './formen';

/** `steht`: kippelt auf seiner Kante. `haengt`: pendelt vor der Wand, unten schlägt es dagegen. `schirm`: eiert auf seiner Spitze. `lehnt`: klappert gegen die Wand. */
export type Loseart = 'steht' | 'haengt' | 'schirm' | 'lehnt';
/** `ort`: worum es kippt oder pendelt. `dreh`: wohin die Vorderseite zeigt. `weit`: halbe Breite, `hoch`: wie weit es von `ort` aus reicht; Hängendes nach unten, und negativ, wenn es
 * wie ein Teller auf dem Brett darüber steht. */
export interface Los { art: Loseart; ort: Punkt3; dreh?: number; weit: number; hoch: number; /** Steht es und ist eckig: halbe Tiefe. Ohne ist es rund. */ tief?: number; /** So weit ragt es höchstens zur Seite, wenn das mehr ist als `weit`. */ ragt?: number;
  /** Glas, Blech oder Porzellan: Wackelt es, hört man das. */ klirrt?: boolean }
/** Was bei einem Beben am lautesten klirrt: wo, wie stark (1 wie die Faust daneben), und nach so vielen Sekunden ist das Beben dort. */
export interface Geklirr { ort: Punkt3; kraft: number; nach: number }

const LOSE = new WeakMap<Bone, Los & { traeger: Bone }>();
/** Baut, was klappern kann. Es macht alles mit, was `traeger` tut: Der staucht es für das Alien oder nimmt es ganz weg. */
export function lose(k: Bastler, traeger: Bone, los: Los, bau: () => void): void {
  // Der Name fängt an wie der des Trägers: Es gehört weiter zu ihm.
  const b = k.gelenk(`${traeger.name}-lose-${k.gelenke.length}`);
  LOSE.set(b, { ...los, traeger });
  k.an(b, bau);
}
/** Worum das Lose an diesem Gelenk kippt. Das Gelenk selbst liegt in Ruhe im Ursprung, an ihm ist der Ort nicht zu sehen. */
export const losOrt = (b: Bone): Punkt3 | undefined => LOSE.get(b)?.ort;

/** So lange rührt es sich nach einem Stoß, in Sekunden. */
export const KLAPPERT: Readonly<Record<Loseart, number>> = { steht: 1.5, haengt: 2.8, schirm: 2, lehnt: 0.8 };
/** So schnell läuft das Beben, in Metern je Sekunde; ebenso schnell wie die Welle, die Möbel hüpfen lässt (dinge.ts). */
export const BEBENTEMPO = 24;
/** Mehr Stöße auf einmal spürt nichts. Der nächste Schritt des Alien kommt, bevor der vorige verklungen ist. */
const STOESSE = 5;

/** Neigung nach +x und +z (hängt es: seitlich und von der Wand weg) und wie hoch es hüpft. */
export type Ausschlag = readonly [x: number, z: number, hub: number];
/** `t` Sekunden nach dem Stoß; `w` zeigt vom Stoß weg, 0 nach +z. Stöße lassen sich zusammenzählen. */
export function ausschlag({ art, dreh = 0, weit, tief = weit, hoch }: Los, t: number, kraft: number, w: number): Ausschlag {
  const ganz = KLAPPERT[art];
  if (t <= 0 || t >= ganz) return [0, 0, 0];
  const klingt = (matt: number): number => kraft * Math.exp(-matt * t) * (1 - (t / ganz) ** 2), sx = Math.sin(w), sz = Math.cos(w), u = Math.min(1, t / 0.26), hopst = kraft * 4 * u * (1 - u);
  if (art === 'steht') {
    // Schmales kippelt weiter als Breites, und zuerst wirft es der Stoß in die Höhe.
    const a = klingt(2.6) * Math.sin(14 * t), ueber = (halb: number): number => a * Math.min(0.21, Math.max(0.07, (0.08 * hoch) / halb));
    return [ueber(weit) * sx, ueber(tief) * sz, 0.2 * hopst];
  }
  if (art === 'haengt') { const quer = Math.sin(w - dreh), a = 0.23 * klingt(1.3) * Math.sin(7 * t); return [a * (quer < 0 ? -0.5 : 0.5) + 0.5 * a * quer, 0.1 * klingt(2.6) * Math.abs(Math.sin(10 * t)), hoch < 0 ? 0.12 * hopst : 0]; }
  if (art === 'schirm') { const a = 0.17 * klingt(1.7) * Math.sin(9 * t), b = 0.1 * klingt(1.9) * Math.sin(6.3 * t); return [a * sx + b * sz, a * sz - b * sx, 0]; }
  return [0, 0.045 * klingt(3.6) * Math.abs(Math.sin(17 * t)), 0];
}
/** Die Lage dazu. Was steht, kippt um die Kante, zu der es sich neigt: So taucht nichts in die Fläche, auf der es steht. */
export function haltung({ art, ort: { x, y, z }, dreh = 0, weit, tief, hoch }: Los, [nx, nz, hub]: Ausschlag): Matrix4 {
  if (art === 'haengt' || art === 'lehnt') return lage(x, y + hub, z, dreh, art === 'lehnt' || hoch < 0 ? nz : -nz, nx).multiply(lage(0, 0, 0, -dreh)).multiply(lage(-x, -y, -z));
  const n = Math.hypot(nx, nz);
  if (n < 1e-9) return lage(0, hub, 0);
  const r = art !== 'steht' ? 0 : tief === undefined ? weit : (Math.abs(nx) * weit + Math.abs(nz) * tief) / n, w = Math.atan2(nx, nz), kx = x + (nx / n) * r, kz = z + (nz / n) * r;
  return lage(kx, y + hub, kz, w, n).multiply(lage(0, 0, 0, -w)).multiply(lage(-kx, -y, -kz));
}

/** So lange schwingt eine Tür oder ein Deckel nach, in Sekunden. */
export const NACHFEDERN = 0.55;
/** Wie weit, −1 bis 1, `t` Sekunden nach dem Anschlag. Davor und danach nichts. */
export const nachfedern = (t: number): number => (t > 0 && t < NACHFEDERN ? Math.exp(-4.5 * t) * Math.sin(20 * t) * (1 - (t / NACHFEDERN) ** 2) * 1.35 : 0);

/** So lange kippelt ein Möbel, das die Hand eben abgestellt hat, in Sekunden. */
export const KIPPELT = 0.55;
/** `seit` Sekunden, nachdem es unten ist; `b` und `t` sind seine Maße. Es wackelt über die kurze Seite und taucht dabei nirgends in den Boden. */
export function kippeln(seit: number, { b, t }: { b: number; t: number }): { hoch: number; vor: number; quer: number } | null {
  if (seit < 0 || seit >= KIPPELT) return null;
  const a = 0.11 * Math.exp(-4 * seit) * Math.sin(19 * seit) * (1 - (seit / KIPPELT) ** 2), kurz = Math.min(b, t);
  return { hoch: Math.abs(Math.sin(a)) * (kurz / 2), vor: t <= b ? a : 0, quer: t <= b ? 0 : a };
}
/** Im Gerät ist „weniger Bewegung“ eingestellt. */
export const wenigerBewegung = (): boolean => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

interface Stueck extends Los { /** Wo es im Haus ist. Nur in der Garage ist das woanders als `ort`: Gebaut ist sie in ihrem Plan. */ dort: Punkt3; gedreht: boolean; bone: Bone; traeger: Bone; stoesse: { t: number; kraft: number; w: number }[] }
export class Klapperzeug {
  private readonly liste: Stueck[];

  /** `sanft`: Im Gerät ist „weniger Bewegung“ eingestellt. Dann zittert es nur. */
  constructor(h: Haus, private readonly sanft = false) {
    this.liste = Object.entries(h).flatMap(([o, { k }]) => k.gelenke.flatMap((bone) => { const los = LOSE.get(bone), gedreht = o === 'garage'; return los ? [{ ...los, dort: gedreht ? ortIn(los.ort) : los.ort, gedreht, bone, stoesse: [] }] : []; }));
  }
  /** Bei `ort` kracht es, und bis `weit` Meter ringsum spürt man es. Liefert, was davon am lautesten klirrt. */
  bebe(ort: Punkt, weit: number, kraft: number): Geklirr | null {
    let lautestes: Geklirr | null = null;
    for (const s of this.liste) {
      const dx = s.dort.x - ort.x, dz = s.dort.z - ort.z, d = Math.hypot(dx, dz), stark = kraft * (1 - (d / weit) ** 2), nah = stark * (this.sanft ? 0.3 : 1);
      if (s.klirrt && stark > (lautestes?.kraft ?? 0)) lautestes = { ort: s.dort, kraft: stark, nach: d / BEBENTEMPO };
      if (d < weit && nah > 0.03 && s.stoesse.length < STOESSE) { const weg = s.gedreht ? richtungImPlan({ x: dx, z: dz }) : { x: dx, z: dz }; s.stoesse.push({ t: -d / BEBENTEMPO, kraft: nah, w: Math.atan2(weg.x, weg.z) }); }
    }
    return lautestes;
  }
  neu(): void { for (const s of this.liste) s.stoesse = []; this.folge(); }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { bone, art, ort: { x, y, z }, weit, hoch, ragt = weit } of this.liste) yield [bone, { x, z, weit: ragt + 0.2 * Math.abs(hoch) + 0.3, oben: y + 0.8 + (art === 'haengt' ? Math.max(0, -hoch) : hoch) }]; }
  /** Was an diesen Trägern hängt. */
  *von(traeger: ReadonlySet<Bone>): Generator<Bone> { for (const s of this.liste) if (traeger.has(s.traeger)) yield s.bone; }
  /** Die Träger haben sich bewegt. */
  folge(): void { for (const s of this.liste) this.stelle(s); }
  aktualisieren(dt: number): void {
    for (const s of this.liste) {
      if (s.stoesse.length === 0) continue;
      for (const e of s.stoesse) e.t += dt;
      s.stoesse = s.stoesse.filter((e) => e.t < KLAPPERT[s.art]);
      this.stelle(s);
    }
  }
  private stelle(s: Stueck): void {
    s.bone.matrix.copy(s.traeger.matrix);
    if (s.stoesse.length === 0) return;
    let x = 0, z = 0, hub = 0;
    for (const e of s.stoesse) { const a = ausschlag(s, e.t, e.kraft, e.w); x += a[0]; z += a[1]; hub += a[2]; }
    s.bone.matrix.multiply(haltung(s, [x, z, hub]));
  }
}
