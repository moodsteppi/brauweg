/**
 * Das Raumschiff, wenn es sich bewegt: beim Fehlstart, und danach, wenn es schief und verbeult wieder auf seinem Platz liegt und raucht. Gebaut wird es in raumschiff.ts; wo es
 * wann ist, rechnet flieger/schiffslage.ts aus der Zeit. Hier kommt dazu, was es vorher nicht gibt: die Flamme darunter, Beulen, Risse im Glas und der Rauch.
 *
 * Was in und an ihm hängt und eigene Gelenke hat, nimmt es mit: Motor, Motorplatte und die beiden Klappen der Luke. Sein Boden liegt am Ende wieder gerade, auch wenn der
 * Rumpf schief hängt: Dort steht man, und für die Regeln hat sich nichts geändert.
 */
import { Matrix4, Vector3, type Bone } from 'three';

import { RAUMSCHIFF_MASS as RAUMSCHIFF } from '@brauweg/schuhkarton-kern/jagd/arena';

import { FARBE, FLECK, klemme, lage, type Anstrich, type Bastler, type P2, type Saeule } from '../../modelle/stil-haus';
import { HEIL, KIPPT_UM, KNICKBEIN, schiffslage, type Schiffslage } from '../flieger/schiffslage';
import { kreis, type Haus } from './formen';
import { an, schiffsgelenke, type Schiffsgelenke } from './raumschiff';

const S = RAUMSCHIFF, R = Math.PI / 2, RAUCH = 5, papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie });
/** In dieser Richtung liegt das Tor: Hier hat es den Schlag abbekommen (Bogenmaß um seine Mitte). Links davon sitzt die Motorplatte. */
const VORN = -0.06;
/** Bis dorthin kommt etwas davon beim Fehlstart. */
const SAEULE: Saeule = { x: S.x + 5.5, z: S.z - 2.5, weit: 13, oben: 15 };
/** Teile des Motors, die im Schiff stehen; die übrigen sitzen am Rumpf (sabotage/motor.ts). */
const IM_SCHIFF = /^sabotage-motor-/, AM_RUMPF = /^motor(platte|-)/;

export class Schiffsflug {
  /** Um so viel sind Rumpf und Boden gerade verschoben und gekippt. */
  readonly rumpf = new Matrix4();
  readonly boden = new Matrix4();
  /** Hat sich das seit dem letzten Bild geändert? */
  bewegt = false;
  private readonly g: Schiffsgelenke;
  private readonly flamme: Bone;
  private readonly beulen: Bone;
  private readonly risse: Bone;
  private readonly rauch: readonly Bone[];
  private readonly motor: { rumpf: readonly Bone[]; boden: readonly Bone[] };
  private seit: number | null = null;
  private l: Schiffslage = HEIL;
  private uhr = 0;
  private hoch = 1;
  private war = '';

  /** Erst rufen, wenn die Sabotagen gebaut sind: Der Motor fliegt mit. */
  constructor(h: Haus, private readonly sanft = false) {
    const { k } = h.garage;
    this.g = schiffsgelenke(h);
    this.motor = { rumpf: k.gelenke.filter((b) => AM_RUMPF.test(b.name)), boden: k.gelenke.filter((b) => IM_SCHIFF.test(b.name)) };
    this.flamme = k.gelenk('schiff-flamme');
    this.beulen = k.gelenk('schiff-beulen');
    this.risse = k.gelenk('schiff-risse');
    this.rauch = Array.from({ length: RAUCH }, (_, i) => k.gelenk(`schiff-rauch-${i}`));
    k.an(this.flamme, () => baueFlamme(k));
    k.bei(lage(S.x, 0, S.z), () => { k.an(this.beulen, () => k.stueck(() => baueBeulen(k))); k.an(this.risse, () => baueRisse(k)); });
    for (const [i, w] of this.rauch.entries()) k.an(w, () => { const a: Anstrich = { farbe: ['#5f5868', '#7a7286', '#6b6476'][i % 3]!, muster: 'papier', linie: 1.2 }; for (const [x, y, z, r] of [[0, 0, 0, 0.5], [0.4, -0.12, 0.1, 0.34], [-0.36, 0.1, 0.12, 0.38]] as const) k.bei(lage(x, y, z), () => k.kugel(r, 8, a, r * 0.86)); });
    this.stelle();
  }
  *bereiche(): Generator<readonly [Bone, Saeule]> {
    for (const b of [this.g.rumpf, this.g.boden, this.g.haube, ...this.g.beine, this.flamme, this.beulen, this.risse, ...this.rauch]) yield [b, SAEULE];
  }
  /** Von der Kuppel sieht das Alien nichts. Beulen und Rauch gibt es erst, wenn es gekracht hat. */
  *verborgen(tief: number): Generator<Bone> {
    if (tief >= 0.9) yield this.g.haube;
    if (tief >= 0.9 || !this.l.hin) yield this.risse;
    if (!this.l.hin) { yield this.beulen; yield* this.rauch; }
    if (this.l.schub <= 0) yield this.flamme;
  }
  neu(): void { this.seit = null; }
  /** `start`: seit wann es verrücktspielt (Sicht.flieger), `zeit`: jetzt. */
  setze(start: number | null, zeit: number): void { this.seit = start === null ? null : zeit - start; }
  /** `hoch`: wie weit das aufgeklappt ist, was nur Menschen sehen. Liefert, ob etwas dazukam oder wegfiel. Nach den Sabotagen rufen, die den Motor hinstellen. */
  aktualisieren(dt: number, hoch: number): boolean {
    this.uhr += dt;
    this.hoch = hoch;
    this.stelle();
    const jetzt = `${this.l.hin} ${this.l.schub > 0} ${hoch > 0}`, neu = jetzt !== this.war;
    this.war = jetzt;
    return neu;
  }

  private stelle(): void {
    const { g, rumpf, boden } = this, l = schiffslage(this.seit, this.sanft), vorher = this.l;
    this.l = l;
    this.bewegt = l !== HEIL || vorher !== HEIL;
    kippe(rumpf, l, 1);
    kippe(boden, l, l.boden);
    g.rumpf.matrix.copy(rumpf);
    g.boden.matrix.copy(boden);
    g.haube.matrix.makeScale(1, klemme(this.hoch), 1).premultiply(rumpf);
    this.beulen.matrix.copy(rumpf);
    this.risse.matrix.copy(g.haube.matrix);
    if (this.bewegt) { for (const b of this.motor.rumpf) b.matrix.premultiply(rumpf); for (const b of this.motor.boden) b.matrix.premultiply(boden); }
    // In der Luft hängen die Beine am Rumpf. Am Boden stehen sie: zwei strecken sich, eines ist eingeknickt.
    const fliegt = l.y > 0.5 || !l.hin;
    for (const [i, b] of g.beine.entries()) {
      if (fliegt) { b.matrix.copy(rumpf); continue; }
      const w = S.beine.winkel[i]!, x = S.x + Math.cos(w) * S.beine.weit, z = S.z + Math.sin(w) * S.beine.weit, knick = i === KNICKBEIN;
      // Geschert statt gedreht: Der Fuß bleibt flach auf dem Beton.
      b.matrix.set(1, knick ? -Math.sin(w) * 0.55 : 0, 0, 0, 0, knick ? 0.76 : 1.13, 0, l.y, 0, knick ? Math.cos(w) * 0.55 : 0, 1, 0, 0, 0, 0, 1);
      b.matrix.premultiply(lage(x, 0, z)).multiply(lage(-x, 0, -z));
    }
    const f = l.schub * (this.sanft ? 1 : 0.86 + 0.14 * Math.sin(this.uhr * 53));
    this.flamme.matrix.copy(rumpf).multiply(lage(S.x, S.unten - 0.02, S.z)).multiply(new Matrix4().makeScale(0.5 + 0.5 * f, f, 0.5 + 0.5 * f));
    for (const [i, b] of this.rauch.entries()) {
      const v = ((this.uhr * (this.sanft ? 0.1 : 0.24)) + i / RAUCH) % 1, gross = l.hin ? Math.min(1, v * 5) * (0.34 + 0.95 * v) * (1 - v ** 4) : 0;
      ORT.set(S.x + Math.cos(VORN) * 4.9, 3.1, S.z + Math.sin(VORN) * 4.9).applyMatrix4(rumpf);
      b.matrix.copy(lage(ORT.x + Math.sin(i * 2.4) * 0.3 * v + 0.5 * v, ORT.y + 4.6 * v, ORT.z + 0.3 * Math.sin(v * 6 + i), v * 2 + i)).multiply(new Matrix4().makeScale(gross, gross, gross));
    }
  }
}
const ORT = new Vector3(), ACHSE = new Vector3();
/** Verschoben und um KIPPT_UM gekippt. */
function kippe(m: Matrix4, { x, y, z, neigt, dreht }: Schiffslage, anteil: number): void {
  const w = Math.hypot(neigt.x, neigt.z) * anteil;
  // Kippt es nach +x, dreht es sich um −z: Die Achse liegt quer zur Richtung.
  if (w > 1e-6) m.makeRotationAxis(ACHSE.set(neigt.z, 0, -neigt.x).normalize(), w); else m.identity();
  m.multiply(lage(0, 0, 0, dreht)).multiply(lage(-S.x, -KIPPT_UM, -S.z)).premultiply(lage(S.x + x, KIPPT_UM + y, S.z + z));
}

/** Von der Mitte der Unterseite nach unten. */
function baueFlamme(k: Bastler): void {
  k.drehkoerper([[0, -4.2], [0.7, -2.9], [1.25, -1.5], [1.5, -0.5], [1.2, 0]], 14, { farbe: '#ff8a3c', linie: 1.4, linienfarbe: '#c8452f', licht: [0.9, 1] });
  k.drehkoerper([[0, -4.24], [0.4, -2.95], [0.76, -1.55], [1.52, -0.52], [1.3, 0]], 14, { farbe: '#ffd98a', linie: 0, licht: [1, 1] });
  for (const d of [0, R]) k.bei(lage(0, -1.6, 0, d), () => k.fleck(FLECK.schein, 3.6, 3.4, '#ffb454', 0.55, 0.8));
}
/** Aufgerissener Rand, Ruß, und eine Latte vom Rolltor, die noch darin steckt. */
function baueBeulen(k: Bastler): void {
  const blech = papp('#b0a7c2', 1.5), innen = papp('#4b4458', 1.2), rand = papp('#6d6780', 1);
  for (const [w, r, y, dreh, g] of [[-0.24, 5.72, 2.72, 0.7, 1], [0.02, 5.86, 2.3, -0.5, 1.15], [0.28, 5.74, 2.66, 0.3, 0.9], [0.5, 5.8, 2.24, -0.9, 0.7]] as const) k.bei(an(VORN + w, r, y, false, -0.5), () => k.bei(lage(0, 0, 0, 0, 0, dreh), () => k.bei(lage(0, 0, 0, 0.5, -0.5), () => k.platte([[-0.62 * g, -0.3 * g], [-0.1, -0.42 * g], [0.56 * g, -0.22 * g], [0.36 * g, 0.12], [0.6 * g, 0.44 * g], [0.06, 0.24 * g], [-0.34 * g, 0.5 * g], [-0.3 * g, 0.06]], 0.05, blech, innen, rand))));
  // Ein Loch im Rand, dahinter ist es dunkel; ringsum ist es verrußt.
  k.bei(an(VORN + 0.06, 5.9, 2.46), () => { k.blatt([[-1.1, -0.12], [-0.7, -0.3], [-0.2, -0.16], [0.3, -0.34], [0.9, -0.14], [1.16, 0.06], [0.7, 0.14], [0.36, 0.3], [-0.1, 0.12], [-0.6, 0.28]], { farbe: '#2f2a3c', linie: 1.6 }, [], 0.03); });
  k.bei(an(VORN, 5.12, 2.98, false, -1.0), () => { k.fleck(FLECK.rund, 2.3, 1.0, '#2a2438', 0.55, 0.55); k.zug([[-1.6, 0.2], [-1.0, -0.1], [-0.6, 0.16], [-0.1, -0.2], [0.3, 0.1], [0.9, -0.12], [1.5, 0.2]], '#4b4458', 5, 0.03); k.zug([[-0.1, -0.2], [0.06, 0.34], [-0.1, 0.56]], '#4b4458', 4, 0.03); });
  k.bei(an(VORN - 0.05, 5.6, 2.62, false, -0.4), () => k.bei(lage(0, 0, 0.2, 0.3, 0.2, 0.5), () => k.quader(0.62, 2.7, 0.1, papp('#6f8fc4', 1.5))));
  // Das Pflaster klebt das Alien immer zuerst darauf.
  k.bei(an(VORN + 0.62, 5.1, 3.0, false, -1.0), () => { k.streifen(0, 0, 1.3, 0.34, 0.8, 0.03, '#f2c9a0'); k.streifen(0, 0, 1.3, 0.34, -0.75, 0.04, '#f2c9a0'); });
}
/** Sprünge im Glas, vom Tor her. Dieselbe Kugelhaut wie die Haube in raumschiff.ts. */
function baueRisse(k: Bastler): void {
  const p = (w: number, a: number): readonly [number, number, number] => { const r = Math.cos(a) * 4.09; return [Math.cos(w) * r, 3.4 + Math.sin(a) * 3.14, Math.sin(w) * r]; };
  for (const strahl of [[[-0.02, 0.5], [0.1, 0.72], [0.02, 0.9], [0.24, 1.14]], [[-0.02, 0.5], [-0.2, 0.64], [-0.22, 0.86], [-0.5, 1.0]], [[-0.02, 0.5], [0.2, 0.44], [0.34, 0.6], [0.6, 0.56]], [[-0.02, 0.5], [-0.12, 0.3], [-0.04, 0.12]], [[-0.02, 0.5], [-0.3, 0.42], [-0.44, 0.24]], [[0.1, 0.72], [0.28, 0.78], [0.4, 0.94]]] as const) for (let i = 0; i + 1 < strahl.length; i++) k.linie(p(VORN + strahl[i]![0], strahl[i]![1]), p(VORN + strahl[i + 1]![0], strahl[i + 1]![1]), 4 - i * 0.8, '#ffffff');
  const [x, y, z] = p(VORN - 0.02, 0.5);
  k.bei(lage(x, y, z, R - VORN, -0.4), () => { k.blatt(kreis(0.3, 7).map(([a, b], i): P2 => [a * (i % 2 ? 1 : 0.55), b * (i % 2 ? 1 : 0.55)]), { farbe: FARBE.weiss, linie: 1.2 }, [], 0.02); });
}
