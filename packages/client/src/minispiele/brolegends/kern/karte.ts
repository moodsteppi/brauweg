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

/** Felsen und Tannengruppen: Nur Pinguine stoßen daran; Vasallen bleiben auf den Lanes. */
export const HINDERNISSE: readonly Hindernis[] = [
  ...[-1, 1].flatMap((sx) =>
    [-1, 1].flatMap((sz) => [
      { x: sx * 10.5, z: sz * 7, r: 2.4 },
      { x: sx * 10.5, z: sz * 21, r: 2.6 },
      { x: sx * 10.5, z: sz * 33, r: 2.2 },
      { x: sx * 3.5, z: sz * 36, r: 2.0 },
    ]),
  ),
  { x: 0, z: -8.5, r: 2.2 },
  { x: 0, z: 8.5, r: 2.2 },
  { x: -1, z: -21, r: 2.4 },
  { x: 1, z: 21, r: 2.4 },
  { x: -7.5, z: 0, r: 2.0 },
  { x: 7.5, z: 0, r: 2.0 },
];

export const abstand = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);
