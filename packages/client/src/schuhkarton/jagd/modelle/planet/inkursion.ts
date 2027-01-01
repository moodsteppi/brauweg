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
export const BROCKEN = 24;
/** Ab hier zeigen beide Welten schon zum Betrachter; der Wechsel liegt unter dem Blitz, mit dem der Raum aufreißt. */
export const WECHSEL = 0.02;

export type Taktart = 'riss' | 'zweiteErde' | 'start' | 'einschlag' | 'blitz' | 'beruehrung' | 'brocken' | 'kern' | 'heil';
/** Ein Ereignis der Inkursion. `erde`: wo es geschieht (beim Start die, von der er abhebt); `seite`: −1 links bis 1 rechts vom Betrachter; `nr` gehört Start und Einschlag derselben Rakete. */
export interface Takt { u: number; art: Taktart; erde: 0 | 1; seite: number; staerke: number; nr?: number }

export const RAKETEN = 16;
/** Ab hier stecken die beiden ineinander. */
export const BERUEHRUNG = 0.72;
/** Hier bricht aus der Naht der weiße Kern. */
export const KERN = 0.9;

/**
 * Alles, was geschieht, in der Reihenfolge. Bild und Ton lesen dieselbe Liste; rückwärts läuft man sie von hinten ab. Die Raketen folgen zum Stoß hin immer dichter.
 * Nie mehr als drei helle Blitze je Sekunde (bei 0,1 `u` je Sekunde).
 */
export const TAKTE: readonly Takt[] = (() => {
  const t: Takt[] = [
    { u: 0, art: 'heil', erde: 0, seite: 0, staerke: 0 },
    { u: 0.01, art: 'riss', erde: 1, seite: 0.6, staerke: 1 },
    { u: 0.05, art: 'zweiteErde', erde: 1, seite: 0.5, staerke: 0.8 },
    { u: BERUEHRUNG, art: 'beruehrung', erde: 0, seite: 0, staerke: 1 },
    { u: KERN, art: 'kern', erde: 1, seite: 0.2, staerke: 1 },
  ];
  for (let i = 0; i < RAKETEN; i++) {
    const x = i / (RAKETEN - 1), von = (i % 2) as 0 | 1, ab = 0.16 + 0.47 * (1 - (1 - x) ** 1.35), an = ab + 0.085 - 0.04 * x;
    const runde = (v: number): number => Math.round(v * 1e4) / 1e4, staerke = runde(0.45 + 0.55 * x);
    t.push({ u: runde(ab), art: 'start', erde: von, seite: von === 0 ? -0.35 : 0.35, staerke, nr: i }, { u: runde(an), art: 'einschlag', erde: (1 - von) as 0 | 1, seite: von === 0 ? 0.4 : -0.4, staerke, nr: i });
  }
  // Gewitter in den Wolken beider Erden, leise gegen die Einschläge.
  for (let i = 0; i < 12; i++) t.push({ u: Math.round((0.19 + i * 0.043) * 1e4) / 1e4, art: 'blitz', erde: ((i + 1) % 2) as 0 | 1, seite: i % 2 === 0 ? 0.55 : -0.55, staerke: 0.3 });
  for (const [u, seite] of [[0.745, -0.5], [0.775, 0.5], [0.81, -0.2], [0.855, 0.7], [0.935, -0.7]] as const) t.push({ u, art: 'brocken', erde: seite < 0 ? 0 : 1, seite, staerke: 0.7 });
  return t.sort((a, b) => a.u - b.u);
})();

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
  return 6.4 - 1.4 * weich(0.15, BERUEHRUNG, u) - 1.6 * klemme((u - BERUEHRUNG) / (1 - BERUEHRUNG)) ** 0.8;
}

/** Wo eine Rakete auf der Erde `erde` startet oder trifft: auf der Seite zur anderen und zum Auge hin, sonst sähe man davon nichts. */
function stelle(i: number, erde: 0 | 1, was: number): Ort {
  const hin = erde === 0 ? 1 : -1;
  return norm(plus(plus(mal(ACHSE, hin * (0.25 + 0.5 * los(i, was))), mal(QUER, (los(i, was + 1) - 0.5) * 1.5)), [0, 0, 0.45 + 0.5 * los(i, was + 2)]));
}

const zeiten = (art: Taktart): number[] => TAKTE.filter((t) => t.art === art).sort((a, b) => a.nr! - b.nr!).map((t) => t.u);
const STARTS = zeiten('start'), TREFFER = zeiten('einschlag');

export function inkursion(u: number): Inkursionsbild {
  u = klemme(u);
  const h = halberAbstand(u), auf = weich(0, 0.12, u), zweite = weich(0.03, 0.15, u);
  // Die erste rückt zur Seite, die zweite schiebt sich von hinten aus dem Riss.
  const erde: [Ort, Ort] = [mal(ACHSE, -h * auf), plus(mal(ACHSE, h), [0, 0, -9 * (1 - zweite)])];
  const raketen: Rakete[] = [], einschlaege: Einschlag[] = [];
  for (let i = 0; i < RAKETEN; i++) {
    const von = (i % 2) as 0 | 1, nach = (1 - von) as 0 | 1, ab = STARTS[i]!, an = TREFFER[i]!;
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
