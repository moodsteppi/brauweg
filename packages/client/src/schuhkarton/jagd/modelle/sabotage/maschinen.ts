/**
 * Die Maschinen, mit denen die Menschen etwas kaputt machen oder das Alien weglocken, und was über ihnen schwebt: ein Pfeil, solange sie bereit sind. Das wissen nur die Menschen, also
 * sieht ihn auch nur, wer einer ist. Wo gerade jedes Teil ist, rechnet ablauf.ts aus der Zeit seit dem Druck; hier wird es nur hingestellt.
 */
import { Group, type Bone } from 'three';

import { MASCHINEN, MOTOR_MASS, STATIONEN, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Pannenart } from '@brauweg/schuhkarton-kern/jagd/typen';

import { amBoden, FARBE, lage, type Anstrich, type P2, type Saeule } from '../../../modelle/stil-haus';
import { kasten, kreis, platzFuer, type Haus } from '../formen';
import { schiffsgelenke } from '../raumschiff';
import { RAUM } from '../zimmer';
import { AUTO, DOMINO, FERNSEHER, HEIZREGLER, LASER, MOTOR, PLANET, WASSERHAHN, zeiten } from './ablauf';
import { PLANETARIUM } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import { baueAuto } from './auto';
import { baueKesselventil, baueWannenhahn } from './badmaschinen';
import { baueDomino } from './domino';
import { baueFernseher } from './fernseher';
import { baueLaser } from './laser';
import { baueMotor } from './motor';

export interface Maschine {
  bones: readonly Bone[];
  saeulen: readonly (readonly [Bone, Saeule])[];
  /** Was leuchtet, in eigenen Netzen. */
  netz?: Group;
  /**
   * `t`: Sekunden seit dem Druck, 0 solange niemand etwas tat. `kaputt`: Ist gerade kaputt, was diese Maschine kaputt macht? `hoch`: So weit sind die Wände oben, 0 bis 1.
   * Was daran hängt, klappt für das Alien mit ihnen weg wie alles andere an `oben`.
   */
  stelle: (t: number, uhr: number, kaputt: boolean, hoch: number) => void;
  /** Welche Teile jetzt gar nicht da sind. */
  weg?: (t: number, kaputt: boolean) => readonly Bone[];
  /** Welche Teile bei `hoch` = 0 ganz flach auf dem Boden lägen: Für das Alien fallen sie dann weg. */
  flach?: (t: number) => readonly Bone[];
  entsorgen?: () => void;
}
/** Je Sabotage: ob sie bereit ist, und wie lange sie schon läuft (`null`: noch gar nicht). */
export interface Sabotagelage { nr: number; bereit: boolean; t: number | null }

const papp = (farbe: string, linie = 1.3): Anstrich => ({ farbe, muster: 'stift', linie }), PINK = '#c65fa6';
const PFEIL: readonly P2[] = [[0, -0.4], [0.36, 0.04], [0.14, 0.04], [0.14, 0.42], [-0.14, 0.42], [-0.14, 0.04], [-0.36, 0.04]];
/** Darüber schwebt der Pfeil. */
const PFEILORT = { [AUTO]: { x: MASCHINEN.auto.x, y: 1.95, z: MASCHINEN.auto.z + 0.5 }, [DOMINO]: { x: MASCHINEN.domino.x, y: 2.3, z: 29.65 }, [LASER]: { x: MASCHINEN.laser.abzug.x, y: 1.55, z: 36.62 }, [FERNSEHER]: { x: MASCHINEN.fernseher.knopf.x, y: MASCHINEN.fernseher.y + 2.3, z: 42.8 }, [MOTOR]: { x: MOTOR_MASS.x, y: MOTOR_MASS.oben + 0.9, z: MOTOR_MASS.seil.z }, [WASSERHAHN]: { x: 7.35, y: 6.3, z: 60.8 }, [HEIZREGLER]: { x: 32.75, y: 2.35, z: 49.9 }, [PLANET]: { x: PLANETARIUM.hebel.x, y: PLANETARIUM.hebel.y + 1.35, z: PLANETARIUM.hebel.z } } as Readonly<Record<number, { x: number; y: number; z: number }>>;
/** Lässt er vorher los oder wird er gepackt, geht alles so schnell wieder zurück. */
const ZURUECK = 3;

/** Woran das Alien danach repariert: für es liegt vor dem Lichtschalter ein Kasten mit vier Schaltern am Boden, wie im Minispiel. */
function schaltkasten(h: Haus): void {
  const { k, boden, fest } = h.schlafzimmer, { x, z } = STATIONEN.schalter, wand = RAUM.schlafzimmer.z0;
  k.an(fest, () => k.bei(lage(x - 1.2, 0, wand + 0.1), () => k.brett(0.34, 0.86, 0.2, papp(FARBE.creme, 1.2))));
  k.an(boden, () => {
    k.schlauch([[x - 1.2, 0.5, wand + 0.24], [x - 1.2, 0.08, wand + 0.5], [x - 1.5, 0.07, wand + 1.2], [x - 0.9, 0.07, z - 1.9]], 0.06, 5, papp(FARBE.tinte, 0.8));
    k.bei(amBoden(x, 0.13, z - 1.1), () => {
      k.platte(kasten(3.2, 1.5), 0.12, papp(FARBE.creme, 1.6), papp(FARBE.creme), { farbe: '#d9c79c', linie: 0 });
      for (let i = 0; i < 4; i++) {
        const mitte = (i - 1.5) * 0.76, an = i % 2 === 0;
        k.blatt(kasten(0.5, 1.02).map(([a, b]): P2 => [a + mitte, b]), papp('#e9dcc0', 1.3), [], 0.01);
        k.blatt(kasten(0.38, 0.44).map(([a, b]): P2 => [a + mitte, b + (an ? 0.24 : -0.24)]), papp(an ? '#7dbd63' : FARBE.terrakotta, 1.2), [], 0.02);
      }
    });
  });
}

interface Stelle { nr: number; spiel: Pannenart | null; maschine: Maschine; pfeil: Bone; bereit: boolean; t: number }

export class Sabotagen {
  readonly gruppe = new Group();
  private readonly liste: Stelle[];
  private kaputt: ReadonlySet<Pannenart> = new Set();
  private uhr = 0;
  private hoch = 1;
  private war = '';

  constructor(h: Haus) {
    this.gruppe.name = 'sabotagen';
    schaltkasten(h);
    const bau = { [AUTO]: baueAuto, [DOMINO]: baueDomino, [LASER]: baueLaser, [FERNSEHER]: baueFernseher, [MOTOR]: baueMotor, [WASSERHAHN]: baueWannenhahn, [HEIZREGLER]: baueKesselventil,
      // Hebel und Planet gehören zum Haus (modelle/planet/): Dort stellt sie die Szene aus der Zahl u.
      [PLANET]: (): Maschine => ({ bones: [], saeulen: [], stelle: () => {} }) } as const;
    this.liste = STREICHE.map(({ nr, spiel, ...wo }) => {
      // Der Motor steht in der Garage, und die wird in ihrem Plan gebaut (garagenlage.ts).
      const a = platzFuer(h, wo), { k, boden, fest, da: { x, y, z } } = a, pfeil = k.gelenk(`streich-pfeil-${nr}`), rosa: Anstrich = { ...papp(PINK, 1.6), licht: [0.4, 0.6] };
      // Oben auf der Bank und im Raumschiff liegt der Kreis dort, wo man steht; im Schiff fliegt er mit.
      k.an(nr === MOTOR ? schiffsgelenke(h).boden : y > 0 ? fest : boden, () => k.bei(amBoden(x, y + 0.034, z), () => { k.blatt(kreis(0.62, 16), { farbe: '#efd3e6', muster: 'papier', linie: 1.4, linienfarbe: FARBE.pflaume }); k.bogen(0, 0, 0.48, PINK, 5); }));
      k.an(pfeil, () => k.platte(PFEIL, 0.1, rosa, rosa, papp(FARBE.pflaume, 1)));
      const maschine = bau[nr]!(a, h);
      if (maschine.netz) this.gruppe.add(maschine.netz);
      return { nr, spiel, maschine, pfeil, bereit: false, t: 0 };
    });
    for (const s of this.liste) this.stelle(s);
  }

  /** Je Bild. Das Alien bekommt hier nie eine bereite; was läuft und was kaputt ist, sieht jeder. */
  setze(alle: readonly Sabotagelage[], kaputt: ReadonlySet<Pannenart>, dt: number): void {
    this.kaputt = kaputt;
    for (const s of this.liste) {
      const l = alle.find((a) => a.nr === s.nr), t = l?.t ?? null;
      s.bereit = l?.bereit ?? false;
      s.t = t ?? (s.t < zeiten(s.nr).los ? Math.max(0, s.t - ZURUECK * dt) : 0);
    }
  }
  neu(): void { for (const s of this.liste) { s.t = 0; s.bereit = false; } this.kaputt = new Set(); }
  *bereiche(): Generator<readonly [Bone, Saeule]> { for (const { nr, maschine, pfeil } of this.liste) { yield* maschine.saeulen; yield [pfeil, { ...PFEILORT[nr]!, weit: 1, oben: PFEILORT[nr]!.y + 1.2 }]; } }
  /** Von oben verdeckte der Pfeil nur: Das Alien repariert an der Station. Und was mit den Wänden flach geworden ist, läge sonst genau in den Dielen und flimmerte mit ihnen. */
  *verborgen(tief: number): Generator<Bone> { for (const s of this.liste) { if (!s.bereit || tief >= 1) yield s.pfeil; if (tief >= 1) yield* s.maschine.flach?.(s.t) ?? []; yield* s.maschine.weg?.(s.t, this.istKaputt(s)) ?? []; } }
  private istKaputt({ spiel }: Pick<Stelle, 'spiel'>): boolean { return spiel !== null && this.kaputt.has(spiel); }
  /** Liefert, ob etwas dazukam oder wegfiel. */
  aktualisieren(dt: number, hoch = 1): boolean {
    this.uhr += dt;
    this.hoch = hoch;
    for (const s of this.liste) this.stelle(s);
    const jetzt = [0, 1].map((tief) => [...this.verborgen(tief)].map((b) => b.name).join()).join('|');
    if (jetzt === this.war) return false;
    this.war = jetzt;
    return true;
  }
  private stelle({ nr, spiel, maschine, pfeil, bereit, t }: Stelle): void {
    maschine.stelle(t, this.uhr, this.istKaputt({ spiel }), this.hoch);
    const p = PFEILORT[nr]!;
    if (bereit) pfeil.matrix.copy(lage(p.x, p.y + 0.1 * Math.sin(this.uhr * 4), p.z, 0.5 * Math.sin(this.uhr * 1.7))); else pfeil.matrix.makeScale(0, 0, 0);
  }
  entsorgen(): void { for (const { maschine } of this.liste) maschine.entsorgen?.(); }
}
