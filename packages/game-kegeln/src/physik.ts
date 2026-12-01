/**
 * Die Physik eines Wurfs: Kugel, zehn Pinguin-Kegel, Rinnen, Grube.
 *
 * Rapier läuft als WebAssembly. WebAssembly rechnet Gleitkomma auf jedem
 * Gerät bitgleich (Node am Server, Safari am iPhone, Chrome am Fernseher),
 * solange dieselbe Welt in derselben Reihenfolge aufgebaut wird und dieselben
 * Eingaben bekommt. Darauf baut alles: Der Werfende sieht seinen Wurf sofort,
 * der Server rechnet ihn nach und zählt (bei Bots rechnet NUR der Server), und
 * jedes andere Gerät spielt denselben Wurf aus der Eingabe nach.
 *
 * Die Welt wird je Wurf frisch gebaut und danach freigegeben. Das kostet
 * wenig (rund 20 Körper) und schließt aus, dass Reste eines alten Wurfs den
 * nächsten verändern.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import {
  BAHN_HALB, BAHN_LAENGE, BETT_ENDE, DT, KEGEL, KEGEL_MASSE, KEGEL_UMRISS, KUGEL_MASSE, KUGEL_R,
  RINNE_BREITE, RINNE_TIEFE, ROLLBREMSE, aufDerBahn, haken, startwerte, type WurfEingabe,
} from './bahn.js';
import { VOLL } from './wertung.js';

let bereit: Promise<void> | null = null;
let geladen = false;
/** Lädt das WebAssembly einmal. Vor `wurfRechnen` abwarten. */
export function physikLaden(): Promise<void> {
  bereit ??= RAPIER.init().then(() => { geladen = true; });
  return bereit;
}
export function physikGeladen(): boolean { return geladen; }

/** Jeder wievielte Schritt aufgezeichnet wird (120 Hz → 60 Bilder/s). */
export const AUFNAHME_JEDER = 2;
/** Werte je Aufnahmebild: Kugel (x, y, z) und je Kegel (x, y, z, qx, qy, qz, qw). */
export const BILD_LAENGE = 3 + 10 * 7;

export interface Aufnahme {
  /** Bilder hintereinander, je BILD_LAENGE Werte, im Abstand DT × AUFNAHME_JEDER. */
  readonly bilder: Float32Array;
  readonly anzahl: number;
  /** Welche Kegel vor dem Wurf standen. */
  readonly vorher: number;
  /** Welche davon gefallen sind (Teilmenge von vorher). */
  readonly gefallen: number;
  /** Je Kegel das Bild, in dem er zuerst getroffen wurde, sonst −1. */
  readonly getroffen: readonly number[];
  /** Bild, in dem die Kugel in die Rinne fiel, sonst −1. */
  readonly rinne: number;
  /** Bild, in dem die Kugel die Kegel erreicht. */
  readonly ankunft: number;
}

const MAX_SCHRITTE = Math.round(9 / DT);
/** Nach der Ankunft der Kugel so lange weiterrechnen, bis alles liegt (s). */
const NACHLAUF_MIN = 1.6;
const NACHLAUF_MAX = 3.6;
// Abgestimmt in test/physik.test.ts: gerade mitten drauf darf kein sicherer Strike sein.
export const ABSTIMMUNG = { bettReibung: 0.6, kegelReibung: 0.5, kegelSprung: 0.2, wandSprung: 0.25 };
const BETT_REIBUNG = ABSTIMMUNG.bettReibung, KEGEL_REIBUNG = ABSTIMMUNG.kegelReibung, KEGEL_SPRUNG = ABSTIMMUNG.kegelSprung, WAND_SPRUNG = ABSTIMMUNG.wandSprung;

function umrissPunkte(): Float32Array {
  const p: number[] = [];
  const n = 12;
  for (const [y, r] of KEGEL_UMRISS) {
    if (r === 0) { p.push(0, y, 0); continue; }
    for (let k = 0; k < n; k++) {
      // Die zwölf Richtungen als feste Tabelle statt sin/cos: siehe Kopf von bahn.ts.
      const [c, s] = RICHTUNGEN[k]!;
      p.push(c * r, y, s * r);
    }
  }
  return new Float32Array(p);
}
const W = Math.sqrt(3) / 2;
const RICHTUNGEN: readonly [number, number][] = [
  [1, 0], [W, 0.5], [0.5, W], [0, 1], [-0.5, W], [-W, 0.5], [-1, 0], [-W, -0.5], [-0.5, -W], [0, -1], [0.5, -W], [W, -0.5],
];

function kasten(welt: RAPIER.World, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, reibung: number, sprung = 0.1) {
  welt.createCollider(
    RAPIER.ColliderDesc.cuboid((x1 - x0) / 2, (y1 - y0) / 2, (z1 - z0) / 2)
      .setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
      .setFriction(reibung).setRestitution(sprung),
  );
}

/**
 * Ein Wurf, der sich in Häppchen rechnen lässt: Die Bühne rechnet je Bild
 * ein paar Dutzend Schritte voraus und spielt ab, was schon da ist. So hängt
 * ein Handy beim Loslassen nicht für eine Drittelsekunde.
 *
 * `stehend` ist die Bitmaske der Kegel vor dem Wurf (nach dem ersten Wurf
 * werden die stehen gebliebenen wieder auf ihre Plätze gestellt, siehe
 * docs/KEGELN.md).
 */
export class Wurf {
  private welt: RAPIER.World | null;
  private kegel: (RAPIER.RigidBody | null)[] = [];
  private kugel!: RAPIER.RigidBody;
  private readonly bilder: number[] = [];
  private readonly getroffen = Array<number>(10).fill(-1);
  private schritt = 0;
  private ende = MAX_SCHRITTE;
  private angekommen = -1;
  private rinne = -1;
  private ankunft = -1;
  private ergebnis: Aufnahme | null = null;
  private readonly imp = { x: 0, y: 0, z: 0 };

  constructor(private readonly e: WurfEingabe, private readonly stehend: number = VOLL, private readonly aufzeichnen = true) {
    if (!geladen) throw new Error('Physik nicht geladen');
    const welt = this.welt = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    try { this.aufbauen(welt); } catch (f) { welt.free(); this.welt = null; throw f; }
    const st = startwerte(e);
    this.kugel = welt.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic().setTranslation(st.x, KUGEL_R, 0).setLinvel(st.vx, 0, st.vz)
        .lockRotations().setCcdEnabled(true).setCanSleep(false),
    );
    // Reibung 0 mit Regel „Minimum“: Auf der Bahn bewegen die Kugel nur Drall
    // und Rollbremse (dieselben Formeln wie ballBahn), sonst liefe die
    // Vorschau beim Zielen daneben.
    welt.createCollider(
      RAPIER.ColliderDesc.ball(KUGEL_R).setMass(KUGEL_MASSE).setFriction(0).setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min).setRestitution(0.1),
      this.kugel,
    );
  }

  private aufbauen(welt: RAPIER.World): void {
    welt.timestep = DT;
    welt.numSolverIterations = 8;
    const aussen = BAHN_HALB + RINNE_BREITE;
    // Anlauf, Bahn und Kegelbett: ein Stück, oben bei y = 0.
    kasten(welt, -BAHN_HALB, BAHN_HALB, -0.1, 0, BETT_ENDE, 5, BETT_REIBUNG, 0.05);
    for (const s of [-1, 1]) {
      // Rinnen links und rechts, bis in die Grube.
      const [a, b] = s < 0 ? [-aussen, -BAHN_HALB] : [BAHN_HALB, aussen];
      kasten(welt, a, b, -0.2, -RINNE_TIEFE, BETT_ENDE - 1.6, 5, 0.25, 0.05);
      // Außenkante der Rinne, am Kegelbett hoch als Seitenwand („Kickback“).
      const [c, d] = s < 0 ? [-aussen - 0.06, -aussen] : [aussen, aussen + 0.06];
      kasten(welt, c, d, -0.2, 0.04, -BAHN_LAENGE + 1.2, 5, 0.2, 0.2);
      kasten(welt, c, d, -0.4, 0.75, BETT_ENDE - 1.6, -BAHN_LAENGE + 1.2, 0.2, WAND_SPRUNG);
    }
    // Grube und Polster an der Rückwand.
    kasten(welt, -aussen - 0.06, aussen + 0.06, -0.5, -0.32, BETT_ENDE - 1.6, BETT_ENDE, 0.6, 0.05);
    kasten(welt, -aussen - 0.06, aussen + 0.06, -0.5, 0.75, BETT_ENDE - 1.7, BETT_ENDE - 1.5, 0.5, 0.05);

    const huelle = umrissPunkte();
    const stehend = this.stehend;
    this.kegel = KEGEL.map((k, i) => {
      if (!(stehend & (1 << i))) return null;
      const k1 = welt.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(k.x, 0, k.z).setCcdEnabled(true).setCanSleep(true));
      welt.createCollider(RAPIER.ColliderDesc.convexHull(huelle)!.setMass(KEGEL_MASSE).setFriction(KEGEL_REIBUNG).setRestitution(KEGEL_SPRUNG), k1);
      return k1;
    });
  }

  /** Wie viele Aufnahmebilder schon gerechnet sind. */
  get bereit(): number { return this.bilder.length / BILD_LAENGE; }
  get fertig(): boolean { return this.ergebnis !== null; }
  /** Die bisher gerechneten Bilder (nicht kopiert; nur lesen). */
  get roh(): readonly number[] { return this.bilder; }

  /** Rechnet höchstens `schritte` Schritte weiter. true, wenn der Wurf fertig ist. */
  rechne(schritte = Infinity): boolean {
    const welt = this.welt;
    if (!welt) return true;
    const { kugel, kegel, imp, e } = this;
    for (let n = 0; n < schritte && this.schritt < this.ende; n++, this.schritt++) {
      const schritt = this.schritt;
      const p = kugel.translation();
      if (aufDerBahn(p.x, p.y, p.z)) {
        const v = kugel.linvel();
        imp.x = KUGEL_MASSE * haken(p.z, e.drall) * DT;
        imp.z = v.z < 0 ? KUGEL_MASSE * ROLLBREMSE * DT : 0;
        kugel.applyImpulse(imp, true);
      }
      welt.step();
      const bildNr = Math.floor(schritt / AUFNAHME_JEDER);
      const q = kugel.translation();
      if (this.rinne < 0 && q.y < KUGEL_R - 0.03 && q.z > -BAHN_LAENGE) this.rinne = bildNr;
      if (this.angekommen < 0 && q.z < -BAHN_LAENGE + 0.4) { this.angekommen = schritt; this.ankunft = bildNr; }
      for (let i = 0; i < 10; i++) {
        const k = kegel[i];
        if (!k || this.getroffen[i]! >= 0) continue;
        const v = k.linvel();
        if (v.x * v.x + v.y * v.y + v.z * v.z > 0.04) this.getroffen[i] = bildNr;
      }
      if (this.aufzeichnen && schritt % AUFNAHME_JEDER === 0) {
        this.bilder.push(q.x, q.y, q.z);
        for (let i = 0; i < 10; i++) {
          const k = kegel[i];
          if (!k) { this.bilder.push(0, -9, 0, 0, 0, 0, 1); continue; }
          const t = k.translation(), r = k.rotation();
          this.bilder.push(t.x, t.y, t.z, r.x, r.y, r.z, r.w);
        }
      }
      // Ende: Die Kugel ist durch und alles liegt still.
      if (this.angekommen >= 0 && this.ende === MAX_SCHRITTE) {
        const seit = (schritt - this.angekommen) * DT;
        if (seit > NACHLAUF_MAX || (seit > NACHLAUF_MIN && kegel.every(k => !k || k.isSleeping() || ruhig(k)))) this.ende = schritt + 1;
      }
    }
    if (this.schritt < this.ende) return false;
    let gefallen = 0;
    kegel.forEach((k, i) => {
      if (!k) return;
      const t = k.translation(), r = k.rotation();
      // y-Anteil der Kegelachse nach der Drehung: 1 − 2(qx² + qz²).
      const oben = 1 - 2 * (r.x * r.x + r.z * r.z);
      const vomBett = t.y < -0.02 || t.z < BETT_ENDE || t.x < -BAHN_HALB || t.x > BAHN_HALB;
      if (oben < 0.86 || vomBett) gefallen |= 1 << i;
    });
    const f = new Float32Array(this.bilder);
    this.ergebnis = { bilder: f, anzahl: f.length / BILD_LAENGE, vorher: this.stehend & VOLL, gefallen, getroffen: this.getroffen.slice(), rinne: this.rinne, ankunft: Math.max(0, this.ankunft) };
    welt.free();
    this.welt = null;
    return true;
  }

  aufnahme(): Aufnahme {
    if (!this.ergebnis) throw new Error('Wurf noch nicht fertig');
    return this.ergebnis;
  }

  /** Bricht ab und gibt das WebAssembly frei (Bühne verlassen). */
  verwerfen(): void { this.welt?.free(); this.welt = null; }
}

/** Rechnet einen Wurf in einem Zug durch (Server, Bots, Tests). */
export function wurfRechnen(e: WurfEingabe, stehend: number = VOLL, aufzeichnen = true): Aufnahme {
  const w = new Wurf(e, stehend, aufzeichnen);
  try { w.rechne(); } catch (f) { w.verwerfen(); throw f; }
  return w.aufnahme();
}

function ruhig(k: RAPIER.RigidBody): boolean {
  const v = k.linvel(), w = k.angvel();
  return v.x * v.x + v.y * v.y + v.z * v.z < 0.0009 && w.x * w.x + w.y * w.y + w.z * w.z < 0.04;
}
