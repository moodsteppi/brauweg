/**
 * Die Inkursion: Eine zweite Erde bricht in den Kasten ein, beide beschießen sich und stoßen zusammen. Alles hängt an EINER Zahl `u` von 0 bis 1 und ist eine reine
 * Funktion davon: Auslösen läuft sie vorwärts, Reparieren (die Zeit zurückdrehen) rückwärts und zeigt genau dasselbe. Hier wird nur gerechnet, gezeichnet in shader.ts.
 *
 * Alle Orte stehen im Rahmen des Betrachters: x nach rechts, y nach oben, z auf das Auge zu, der Ursprung in der Mitte zwischen beiden Welten. So sind aus jeder
 * Richtung, auch von oben, beide Erden ganz zu sehen.
 */
import { HALBMESSER } from './shader';

const R = HALBMESSER;
export type Ort = readonly [number, number, number];

/** Von der ersten Erde zur zweiten: schräg nach rechts oben, das passt hochkant aufs Handy. */
export const ACHSE: Ort = [0.5, 0.866, 0];
export const RAKETEN = 14;
export const BROCKEN = 24;
/** Ab hier zeigen beide Welten schon zum Betrachter; der Wechsel liegt unter dem Blitz, mit dem der Raum aufreißt. */
export const WECHSEL = 0.02;

export interface Rakete { kopf: Ort; schweif: Ort; hell: number }
/** `ort`: Richtung vom Mittelpunkt der getroffenen Erde; `alter`: wie viel `u` seit dem Treffer vergangen ist, vorher negativ. */
export interface Einschlag { erde: 0 | 1; ort: Ort; alter: number }
export interface Inkursionsbild {
  erde: readonly [Ort, Ort];
  /** Wie weit die zweite Erde schon da ist: Größe 0 bis 1. */
  zweite: number;
  /** Der glutrote Riss im Raum. */
  riss: number;
  /** Wie weit sie ineinanderstecken und die Naht brennt. */
  naht: number;
  /** So rot und hell leuchtet es in den Raum hinaus. */
  licht: number;
  raketen: readonly Rakete[];
  einschlaege: readonly Einschlag[];
  /** Mit Größe null ist ein Brocken noch nicht unterwegs. */
  brocken: readonly { ort: Ort; gross: number }[];
}

const klemme = (x: number): number => Math.min(1, Math.max(0, x));
/** 0 bis `a`, 1 ab `b`, dazwischen weich. */
const weich = (a: number, b: number, u: number): number => { const t = klemme((u - a) / (b - a)); return t * t * (3 - 2 * t); };
const mal = (a: Ort, s: number): Ort => [a[0] * s, a[1] * s, a[2] * s];
const plus = (a: Ort, b: Ort): Ort => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const norm = (a: Ort): Ort => mal(a, 1 / Math.hypot(...a));
/** Fester Zufall je Nummer, ohne Gedächtnis. */
const los = (i: number, was: number): number => { const s = Math.sin(i * 127.1 + was * 311.7) * 43758.5453; return s - Math.floor(s); };
/** Quer zur Achse, in der Bildebene. */
const QUER: Ort = [-ACHSE[1], ACHSE[0], 0];

/** Abstand jedes Mittelpunkts von der Mitte: erst weit auseinander, langsam näher, dann der Stoß. Bei 5 berühren sie sich. */
export function halberAbstand(u: number): number {
  return 6.4 - 1.3 * weich(0.15, 0.72, u) - 1.15 * klemme((u - 0.72) / 0.13) ** 2 - 0.1 * weich(0.85, 1, u);
}

/** Wo eine Rakete auf der Erde `erde` startet oder trifft: auf der Seite zur anderen und zum Auge hin, sonst sähe man davon nichts. */
function stelle(i: number, erde: 0 | 1, was: number): Ort {
  const hin = erde === 0 ? 1 : -1;
  return norm(plus(plus(mal(ACHSE, hin * (0.25 + 0.5 * los(i, was))), mal(QUER, (los(i, was + 1) - 0.5) * 1.5)), [0, 0, 0.45 + 0.5 * los(i, was + 2)]));
}

export function inkursion(u: number): Inkursionsbild {
  u = klemme(u);
  const h = halberAbstand(u), auf = weich(0, 0.12, u), zweite = weich(0.03, 0.15, u);
  // Die erste rückt zur Seite, die zweite schiebt sich von hinten aus dem Riss.
  const erde: [Ort, Ort] = [mal(ACHSE, -h * auf), plus(mal(ACHSE, h), [0, 0, -9 * (1 - zweite)])];
  const raketen: Rakete[] = [], einschlaege: Einschlag[] = [];
  for (let i = 0; i < RAKETEN; i++) {
    const von = (i % 2) as 0 | 1, nach = (1 - von) as 0 | 1, ab = 0.17 + i * 0.033, an = ab + 0.085;
    const ziel = stelle(i, nach, 4), a = plus(erde[von], mal(stelle(i, von, 1), R)), b = plus(erde[nach], mal(ziel, R));
    const bauch = plus(mal(plus(a, b), 0.5), plus(mal(QUER, (los(i, 7) - 0.5) * 9), [0, 0, 3 + 4 * los(i, 8)]));
    const bei = (t: number): Ort => plus(plus(mal(a, (1 - t) * (1 - t)), mal(bauch, 2 * t * (1 - t))), mal(b, t * t));
    const f = (u - ab) / (an - ab);
    raketen.push({ kopf: bei(klemme(f)), schweif: bei(klemme(f - 0.55)), hell: f <= 0 || f >= 1.55 ? 0 : 1 });
    einschlaege.push({ erde: nach, ort: ziel, alter: u - an });
  }
  const flug = klemme((u - 0.72) / 0.28);
  const brocken = Array.from({ length: BROCKEN }, (_, i) => {
    const w = los(i, 11) * 2 * Math.PI, rand = Math.sqrt(Math.max(0, R * R - h * h));
    const raus = norm(plus(plus(mal(QUER, Math.cos(w)), [0, 0, Math.sin(w)]), mal(ACHSE, (los(i, 12) - 0.5) * 1.1)));
    const t = klemme(flug * (1.3 + los(i, 13)) - 0.3 * los(i, 14));
    return { ort: mal(raus, rand + t * (1.5 + 6 * los(i, 15))), gross: t > 0 ? (0.1 + 0.34 * los(i, 16) ** 2) * Math.min(1, t * 6) : 0 };
  });
  return {
    erde, zweite, brocken, raketen, einschlaege,
    riss: weich(0, 0.05, u) * (1 - weich(0.14, 0.32, u)),
    naht: weich(0.695, 0.8, u),
    licht: u <= 0.15 ? 0 : weich(0.15, 0.22, u) * (0.45 + 0.55 * weich(0.7, 0.8, u)),
  };
}
