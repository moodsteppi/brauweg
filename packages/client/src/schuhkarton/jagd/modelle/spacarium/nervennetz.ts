/**
 * Wie sich die Nervenwesen im Spacarium verhalten: Sie treiben, suchen einander und strecken dafür einen langen Faden aus, der sich auf halbem Weg gabelt. Trifft eine Spitze auf einen
 * Kern, hält sie dort eine Weile fest. Feuert einer, läuft ein Impuls durch seine Arme und über den Faden, teilt sich an der Gabel und lässt auch die anderen feuern. Danach ist jeder einen
 * Augenblick erschöpft, deshalb läuft die Welle weiter und nicht zurück. Kommt jemand ans Glas, wenden sie sich hin und feuern schneller.
 *
 * Nur Rechnen: kein three.js, keine Uhr, und der Zufall kommt von außen. Örtlich, von der Mitte des Beckens aus.
 */
import { HALB, IMPULS, PLANET } from './mass';

type Drei = [number, number, number];
export interface Spitze { p: Drei; v: Drei; /** Nach wem sie sich streckt; −1: nach niemandem. */ zu: number; fest: boolean; /** Bis dahin hält sie fest, oder bis dahin ruht sie. */ bis: number; /** 0 bis 1, weich nach `fest`. */ halt: number }
export interface Nerv {
  p: Drei; v: Drei;
  /** Wo der Faden sich teilt. */
  gabel: Drei;
  enden: [Spitze, Spitze];
  /** Drehung um die Hochachse und wie weit es sich vornüber neigt. */
  gier: number; neigung: number;
  /** Wann es zuletzt gefeuert hat und wann davor. */
  feuer: [number, number];
  naechstes: number;
  /** 0 ruhig bis 1 ganz aufgeregt. */
  wach: number;
  eigen: number;
}
/** Wer davorsteht: Kopfhöhe, örtlich. */
export interface Gast { x: number; y: number; z: number }

/** So weit vom Glas bleibt ein Kern: Seine Arme sollen nicht hindurchragen. */
const RAND: Drei = [0.5, 0.42, 0.36];
const ABSTAND = 0.95, NAH = 1.25, SUCHWEIT = 2.5, REISST = 2.9, ERSCHOEPFT = 0.5, HOERT = 3.4;
/** Über so viele Fäden trägt ein Impuls: in Ruhe über zwei oder drei, aufgeregt durchs ganze Netz. */
const traegt = (w: { wach: number }): number => 3 + Math.round(3 * w.wach);
const weit = (a: Readonly<Drei>, b: Readonly<Drei>): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const klemme = (w: number, a: number, b: number): number => Math.max(a, Math.min(b, w));
const HALBE: Drei = [HALB.x, HALB.y, HALB.z], WELT: Drei = [PLANET.x, PLANET.y, PLANET.z];

export class Nervennetz {
  readonly wesen: readonly Nerv[];
  zeit = 0;
  /** Impulse, die noch unterwegs sind. */
  private post: { an: number; um: number; noch: number }[] = [];
  private gaeste: readonly Gast[] = [];

  constructor(zahl: number, private readonly zufall: () => number) {
    const z = zufall, spitze = (p: Drei): Spitze => ({ p: [...p], v: [0, 0, 0], zu: -1, fest: false, bis: z() * 2, halt: 0 });
    this.wesen = Array.from({ length: zahl }, (_, i): Nerv => {
      // Am Anfang gleichmäßig über die Länge verteilt, in der Höhe im Zickzack.
      const p: Drei = [-2.55 + ((i + 0.5) / zahl) * 5.1, (i % 2 ? 0.55 : -0.45) + (z() - 0.5) * 0.3, (z() - 0.5) * 0.7], ende: Drei = [p[0] + (z() - 0.5) * 1.6, p[1] + (z() - 0.5) * 0.8, p[2]];
      return { p, v: [0, 0, 0], gabel: [(p[0] + ende[0]) / 2, (p[1] + ende[1]) / 2, p[2]], enden: [spitze(ende), spitze([ende[0], -ende[1], ende[2]])], gier: z() * 6.28, neigung: 0, feuer: [-9, -99], naechstes: 1 + z() * 4, wach: 0, eigen: z() * 50 };
    });
  }
  besuch(gaeste: readonly Gast[]): void { this.gaeste = gaeste; }
  /** Wie viel gerade los ist, 0 bis 1: so hell fällt der Schein auf den Tisch. */
  get glut(): number { return Math.min(1, this.wesen.reduce((n, w) => n + Math.exp(-Math.max(0, this.zeit - w.feuer[0]) * 1.6), 0) / (this.wesen.length * 0.55)); }
  /** Wie lang der Weg über den Faden bis zu dieser Spitze ist. */
  strecke(w: Nerv, e: Spitze): number { return weit(w.p, w.gabel) + weit(w.gabel, e.p); }

  schritt(dt: number): void {
    this.zeit += dt;
    const { wesen: alle, zeit: t, zufall: z } = this;
    for (const [i, w] of alle.entries()) {
      const kraft: Drei = [0.1 * Math.sin(t * 0.23 + w.eigen) + 0.06 * Math.sin(t * 0.61 + w.eigen * 2), 0.08 * Math.sin(t * 0.31 + w.eigen * 1.7), 0.07 * Math.sin(t * 0.27 + w.eigen * 2.3)];
      const zieh = (nach: Readonly<Drei>, wie: number): void => { const d = weit(w.p, nach) || 1; for (let e = 0; e < 3; e++) kraft[e]! += ((nach[e]! - w.p[e]!) / d) * wie; };
      for (let e = 0; e < 3; e++) { const g = HALBE[e]! - RAND[e]!; kraft[e]! -= 3 * Math.max(0, w.p[e]! - g) + 3 * Math.min(0, w.p[e]! + g); }
      const zumPlaneten = weit(w.p, WELT); if (zumPlaneten < PLANET.ring + 0.4) zieh(WELT, -1.2 * (PLANET.ring + 0.4 - zumPlaneten));
      for (const [j, a] of alle.entries()) if (j !== i) { const d = weit(w.p, a.p); if (d < ABSTAND) zieh(a.p, -1.4 * (ABSTAND - d)); }
      // Verbundene halten einander auf Abstand und lassen sich nicht davontreiben.
      for (const e of w.enden) if (e.zu >= 0) { const a = alle[e.zu]!, d = weit(w.p, a.p); zieh(a.p, klemme((d - NAH) * 0.16, -0.05, 0.14)); if (e.fest) { const dort = a.p, s = klemme((d - NAH) * 0.1, 0, 0.1) * dt; for (let q = 0; q < 3; q++) a.v[q]! += ((w.p[q]! - dort[q]!) / (d || 1)) * s; } }
      let nah = 0, gast: Gast | null = null;
      for (const g of this.gaeste) { const d = Math.hypot(Math.max(0, Math.abs(g.x) - HALB.x), Math.max(0, Math.abs(g.z) - HALB.z), 0.7 * Math.max(0, Math.abs(g.y) - HALB.y)), hier = (1 - d / HOERT) * klemme(1.5 - Math.abs(g.x - w.p[0]) / 2.6, 0.15, 1); if (hier > nah) { nah = hier; gast = g; } }
      w.wach += (nah - w.wach) * Math.min(1, dt * 1.8);
      if (gast && w.wach > 0.05) {
        // Ans Glas, genau vor ihn, aber nebeneinander und nicht alle auf denselben Fleck.
        const reihe = (i - (alle.length - 1) / 2) * 0.72;
        zieh([klemme(gast.x + reihe, -2.7, 2.7), klemme(klemme(gast.y, -0.45, 0.6) + 0.6 * Math.sin(i * 2.1 + 0.6), -1, 1), klemme(gast.z, -0.56, 0.56)], 0.5 * w.wach);
      }
      const bremse = Math.exp(-dt * 0.75), hoechstens = 0.3 + 0.4 * w.wach;
      for (let e = 0; e < 3; e++) w.v[e] = (w.v[e]! + kraft[e]! * dt) * bremse;
      const tempo = Math.hypot(...w.v), f = tempo > hoechstens ? hoechstens / tempo : 1;
      for (let e = 0; e < 3; e++) { w.v[e]! *= f; w.p[e] = klemme(w.p[e]! + w.v[e]! * dt, -HALBE[e]! + 0.12, HALBE[e]! - 0.12); }
      // Es dreht sich langsam um sich selbst; vor jemandem wendet es ihm seine Arme zu.
      const ziel = gast && w.wach > 0.15 ? Math.atan2(gast.x - w.p[0], gast.z - w.p[2]) : w.gier + 0.14, dreh = Math.atan2(Math.sin(ziel - w.gier), Math.cos(ziel - w.gier));
      w.gier += dreh * Math.min(1, dt * (gast ? 1.6 : 1)); w.neigung += (klemme(w.v[0] * 0.8, -0.35, 0.35) + 0.5 * w.wach - w.neigung) * Math.min(1, dt);
      this.streckt(i, w, gast, dt);
      if (t >= w.naechstes) { if (t - w.feuer[0] > ERSCHOEPFT) this.feuert(i, traegt(w)); w.naechstes = t + (0.5 + z()) * (14 - 13.1 * w.wach); }
    }
    const jetzt = this.post.filter((b) => b.um <= t);
    if (jetzt.length) {
      this.post = this.post.filter((b) => b.um > t);
      for (const { an, noch } of jetzt) if (noch > 0 && t - alle[an]!.feuer[0] > ERSCHOEPFT) this.feuert(an, noch);
    }
  }
  private feuert(i: number, noch: number): void {
    const w = this.wesen[i]!;
    w.feuer = [this.zeit, w.feuer[0]];
    for (const e of w.enden) if (e.fest) this.post.push({ an: e.zu, um: this.zeit + this.strecke(w, e) / IMPULS, noch: noch - 1 });
  }
  /** Der Faden: Die Gabel treibt zwischen Kern und Spitzen mit, jede Spitze sucht für sich. */
  private streckt(i: number, w: Nerv, gast: Gast | null, dt: number): void {
    const { wesen: alle, zeit: t, zufall: z } = this;
    for (const [n, e] of w.enden.entries()) {
      if (e.zu < 0 && t >= e.bis) {
        // Der Nächste, mit dem noch kein Faden in irgendeiner Richtung besteht.
        let am = SUCHWEIT; for (const [j, a] of alle.entries()) { const d = weit(w.p, a.p); if (j !== i && d < am && !w.enden.some((o) => o.zu === j) && !a.enden.some((o) => o.zu === i)) { am = d; e.zu = j; } }
        e.bis = t + (e.zu < 0 ? 1 + z() * 2 : 6);
      }
      const a = e.zu >= 0 ? alle[e.zu]! : null;
      if (a && (weit(w.p, a.p) > REISST || t >= e.bis)) { e.zu = -1; e.fest = false; e.bis = t + 2.5 + z() * 4; for (let q = 0; q < 3; q++) e.v[q] = (w.p[q]! - e.p[q]!) * 0.5; }
      if (a && e.zu >= 0) {
        const d = weit(e.p, a.p) || 1, vor = 0.1;
        if (e.fest) for (let q = 0; q < 3; q++) { const am = a.p[q]! + ((w.gabel[q]! - a.p[q]!) / (weit(w.gabel, a.p) || 1)) * vor; e.p[q]! += (am - e.p[q]!) * Math.min(1, dt * 14); e.v[q] = a.v[q]!; }
        else {
          // Tastend, nicht schnurgerade: je näher, desto sicherer.
          for (let q = 0; q < 3; q++) { const soll = ((a.p[q]! - e.p[q]!) / d) * 0.75 + 0.3 * Math.min(1, d) * Math.sin(t * 2.1 + w.eigen + q * 2 + n * 3); e.v[q]! += (soll - e.v[q]!) * Math.min(1, dt * 3.5); e.p[q]! += e.v[q]! * dt; }
          if (d < vor + 0.06) { e.fest = true; e.bis = t + 8 + z() * 8; if (t - w.feuer[0] > ERSCHOEPFT) this.feuert(i, traegt(w)); }
        }
      } else {
        // Frei hängt er weich herum, neugierig dorthin, wo jemand steht.
        const s = n ? -1 : 1, lang = 0.95, q0 = w.p[0] + lang * Math.cos(w.eigen + t * 0.13 + s * 0.5), q1 = w.p[1] - 0.25 + 0.3 * s * Math.sin(t * 0.37 + w.eigen), q2 = w.p[2] + 0.35 * Math.sin(w.eigen + t * 0.21 + s);
        const hin: Drei = gast ? [q0 + (gast.x - q0) * 0.5 * w.wach, q1 + (gast.y - q1) * 0.5 * w.wach, q2 + (gast.z - q2) * 0.7 * w.wach] : [q0, q1, q2];
        for (let q = 0; q < 3; q++) { e.v[q]! += ((klemme(hin[q]!, -HALBE[q]! + 0.1, HALBE[q]! - 0.1) - e.p[q]!) * 0.9 - e.v[q]! * 1.5) * dt; e.p[q]! += e.v[q]! * dt; }
      }
      for (let q = 0; q < 3; q++) e.p[q] = klemme(e.p[q]!, -HALBE[q]! + 0.05, HALBE[q]! - 0.05);
      e.halt += ((e.fest ? 1 : 0) - e.halt) * Math.min(1, dt * 4);
    }
    const [a, b] = w.enden;
    for (let q = 0; q < 3; q++) { const soll = w.p[q]! * 0.48 + (a.p[q]! + b.p[q]!) * 0.26 + 0.07 * Math.sin(t * 0.8 + w.eigen + q * 2.1); w.gabel[q] = klemme(w.gabel[q]! + (soll - w.gabel[q]!) * Math.min(1, dt * 2.4), -HALBE[q]! + 0.06, HALBE[q]! - 0.06); }
  }
}
