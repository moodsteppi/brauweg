/**
 * BroLegends: die Karte (Tom, 08.12.2026).
 *
 * Hochkant gedacht: `z` ist die lange Achse. Team 0 (blau) sitzt unten bei
 * z = −50, Team 1 (rot) oben bei z = +50. Zwei Lanes links und rechts
 * (x = ∓17), dazwischen der Dschungel; je Lane und Team zwei Türme
 * hintereinander, dahinter der Nexus. Die Karte ist in beiden Achsen
 * spiegelgleich — kein Team hat einen kürzeren Weg.
 */

export type Team = 0 | 1;

/** Halbe Ausdehnung des begehbaren Felds. */
export const HALB_X = 25;
export const HALB_Z = 58;

export const LANE_X = 17;

export interface Punkt {
  readonly x: number;
  readonly z: number;
}

/** Nexus je Team. */
export const NEXUS: readonly [Punkt, Punkt] = [
  { x: 0, z: -50 },
  { x: 0, z: 50 },
];

/** Brunnen je Team: Hier steht man auf, hier heilt man. */
export const BRUNNEN: readonly [Punkt, Punkt] = [
  { x: 0, z: -56 },
  { x: 0, z: 56 },
];
export const BRUNNEN_RADIUS = 6;

/** Weg der Vasallen von Team 0 je Lane (0 = links, 1 = rechts); Team 1 läuft ihn rückwärts. */
export const WEG: readonly [readonly Punkt[], readonly Punkt[]] = [
  [
    { x: -4, z: -45 },
    { x: -LANE_X, z: -36 },
    { x: -LANE_X, z: 36 },
    { x: -4, z: 45 },
    { x: 0, z: 49 },
  ],
  [
    { x: 4, z: -45 },
    { x: LANE_X, z: -36 },
    { x: LANE_X, z: 36 },
    { x: 4, z: 45 },
    { x: 0, z: 49 },
  ],
];

/** Der Weg eines Teams: Team 1 nimmt denselben Weg von oben nach unten. */
export function wegVon(team: Team, lane: number): readonly Punkt[] {
  const w = WEG[lane as 0 | 1];
  return team === 0 ? w : w.map((p) => ({ x: p.x, z: -p.z }));
}

export interface TurmOrt extends Punkt {
  readonly team: Team;
  readonly lane: number;
  /** 0 = außen (fällt zuerst), 1 = innen. */
  readonly stufe: number;
}

/** Acht Türme: Team, Lane, außen/innen. Die Reihenfolge ist zugleich die Kennung (10 + Index). */
export const TUERME: readonly TurmOrt[] = ([0, 1] as const).flatMap((team) =>
  [0, 1].flatMap((lane) =>
    [0, 1].map((stufe) => ({
      team,
      lane,
      stufe,
      x: lane === 0 ? -LANE_X : LANE_X,
      z: (team === 0 ? -1 : 1) * (stufe === 0 ? 12 : 32),
    })),
  ),
);

export type MonsterTyp = 'robbe' | 'yeti' | 'drache';

export interface Lager extends Punkt {
  readonly typ: MonsterTyp;
}

/** Dschungel: je Seite eine Robbe und ein Yeti, in der Mitte die Drachengrube. */
export const LAGER: readonly Lager[] = [
  { typ: 'yeti', x: -6, z: -15 },
  { typ: 'robbe', x: 6, z: -27 },
  { typ: 'yeti', x: 6, z: 15 },
  { typ: 'robbe', x: -6, z: 27 },
  { typ: 'drache', x: 0, z: 0 },
];

export interface Hindernis extends Punkt {
  readonly r: number;
}

/**
 * Der Dschungel (dritte Fassung, Tom 08.12.2026: „dichter, mit richtigen Gassen und teilweise richtig eng"):
 * Felsreihen trennen ihn von den Lanes und teilen ihn in Kammern. Eine Reihe ist eine Kette von Kreisen im
 * Abstand von 2,5 m; wo ein Kreis fehlt, ist eine enge Gasse (2 m frei), wo zwei fehlen, ein breiter Eingang
 * (4,5 m). Beschrieben wird nur die Hälfte von Team 0 (z < 0) — die andere entsteht durch Punktspiegelung,
 * wie die Lager auch.
 *
 * Nur Pinguine stoßen daran; Vasallen bleiben auf den Lanes. Der Bot findet seinen Weg mit `kern/pfad.ts`.
 */
const FELS = 1.5;
const RAND_X = 11.6;
/** z-Reihe von −33 bis −5,5 im Abstand 2,5. */
const REIHE_Z = [-33, -30.5, -28, -25.5, -23, -20.5, -18, -15.5, -13, -10.5, -8, -5.5];

const HALBE_KARTE: readonly Hindernis[] = [
  // Westrand zur linken Lane: breiter Eingang bei z ≈ −27, enge Gasse bei z = −10,5 (zum Yeti).
  ...REIHE_Z.filter((z) => z !== -28 && z !== -25.5 && z !== -10.5).map((z) => ({ x: -RAND_X, z, r: FELS })),
  // Ostrand zur rechten Lane: breiter Eingang bei z ≈ −19 (Gabelung), enge Gasse bei z = −30,5 (zur Robbe).
  ...REIHE_Z.filter((z) => z !== -20.5 && z !== -18 && z !== -30.5).map((z) => ({ x: RAND_X, z, r: FELS })),
  // Der Grat in der Mitte, von der Basis bis vor den Fluss; enge Gasse bei z = −25,5.
  ...REIHE_Z.filter((z) => z <= -13 && z !== -25.5).map((z) => ({ x: 0, z, r: FELS })),
  // Querriegel West unter dem Yeti, mit enger Gasse.
  { x: -9.1, z: -20.5, r: FELS },
  { x: -4.1, z: -20.5, r: FELS },
  // Querriegel Ost über der Robbe; zum Ostrand hin offen (die Gabelung).
  { x: 2.5, z: -18, r: FELS },
  { x: 5, z: -18, r: FELS },
  { x: 7.5, z: -18, r: FELS },
  // Abschluss zur Basis: im Osten zu, im Westen ein breiter Durchgang.
  { x: 2.5, z: -33, r: FELS },
  { x: 5, z: -33, r: FELS },
  { x: 7.5, z: -33, r: FELS },
  { x: -2.5, z: -33, r: FELS },
  { x: -5, z: -33, r: FELS },
  // Einzelne Brocken: vor der Basis, am Fluss.
  { x: -3.5, z: -37.5, r: 2.0 },
  { x: 3.5, z: -37.5, r: 2.0 },
  { x: 0, z: -8.2, r: 2.0 },
  { x: -7.5, z: 0, r: 2.0 },
];

export const HINDERNISSE: readonly Hindernis[] = [...HALBE_KARTE, ...HALBE_KARTE.map((h) => ({ x: -h.x, z: -h.z, r: h.r }))];

/**
 * Büsche (Tom, 08.12.2026: „Büsche, in denen man sich verstecken kann"): Wer darin steht, ist für Gegner
 * unsichtbar — außer ein Gegner oder ein Wachposten steht im selben Busch (kern/blick.ts).
 */
const HALBE_BUESCHE: readonly Hindernis[] = [
  // In der Südwestkammer und der Nordostkammer des Dschungels.
  { x: -6, z: -28, r: 2.6 },
  { x: 6, z: -10.5, r: 2.4 },
  // Außen an den Lanes.
  { x: -22.2, z: -21, r: 2.3 },
  { x: 22.2, z: -7, r: 2.3 },
  // Am Fluss, neben der Drachengrube.
  { x: 4.5, z: -5.2, r: 2.2 },
];
export const BUESCHE: readonly Hindernis[] = [...HALBE_BUESCHE, ...HALBE_BUESCHE.map((b) => ({ x: -b.x, z: -b.z, r: b.r }))];

/** In welchem Busch ein Punkt liegt, −1 = in keinem. */
export function buschBei(x: number, z: number): number {
  for (let i = 0; i < BUESCHE.length; i += 1) {
    const b = BUESCHE[i]!;
    if ((x - b.x) * (x - b.x) + (z - b.z) * (z - b.z) <= b.r * b.r) return i;
  }
  return -1;
}

export const abstand = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);
