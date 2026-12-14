/**
 * BroLegends: die Karte (Tom, 08.12.2026; neue Karte mit schrägen Lanes 14.12.2026).
 *
 * Hochkant gedacht: `z` ist die lange Achse. Team 0 (blau) sitzt unten bei
 * z = −50, Team 1 (rot) oben bei z = +50. Zwei Lanes, dazwischen der
 * Dschungel; je Lane und Team zwei Türme hintereinander, dahinter der Nexus.
 *
 * Seit dem 14.12.2026 (Tom: „nicht 2 Geraden, sondern so ein bisschen schräg")
 * schwingen die Lanes: Sie verlassen die Basis schräg, die eine weit nach
 * außen, die andere eng am Dschungel, und gehen schräg über den Fluss. Die
 * Karte ist darum nicht mehr in beiden Achsen spiegelgleich, sondern
 * punktgespiegelt (um 180° gedreht gleich, wie der Dschungel schon vorher):
 * Jedes Team sieht von seiner Kamera aus genau dieselbe Karte, jede Lane ist
 * für beide gleich lang.
 */

export type Team = 0 | 1;

/** Halbe Ausdehnung des begehbaren Felds. */
export const HALB_X = 25;
export const HALB_Z = 58;

/** Halber Abstand der Lanes im geraden Grundriss — die Lanes schwingen um diese Linie (`biege`). */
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

// ---------------------------------------------------------------------------
// Der Schwung der Lanes
// ---------------------------------------------------------------------------

/** Bis hierhin (|z|) schwingen die Lanes; dahinter laufen sie schräg in die Basis. */
const BOGEN_Z = 36;
/** So weit schwingt die Mitte zwischen den Lanes zur Seite (m): eine ganze Welle von Basis zu Basis. */
const SCHWUNG = 4.5;
/** Am Fluss liegen die Lanes je Seite so viel weiter auseinander als an den Basen — sie laufen nicht parallel. */
const BAUCH = 1;

const winkel = (z: number): number => (Math.PI * Math.max(-BOGEN_Z, Math.min(BOGEN_Z, z))) / BOGEN_Z;

/**
 * Auf zwei Stellen gerundet, für beide Vorzeichen gleich (`Math.round` rundet −2,5 anders als 2,5): Die Punkte
 * einer Kartenhälfte und ihre Spiegelbilder sollen auf den Millimeter gleich weit von der Mitte liegen.
 */
const rund = (v: number): number => (Math.sign(v) * Math.round(Math.abs(v) * 100)) / 100;

/** Wo bei z die Mitte zwischen den Lanes liegt. Ungerade in z — darum bleibt die Karte punktgespiegelt. */
export const mitteBei = (z: number): number => SCHWUNG * Math.sin(winkel(z));

/** Halber Abstand der Lanes bei z: am Fluss 18 m, an den Basen 16 m. Gerade in z. */
export const halbBreiteBei = (z: number): number => LANE_X + BAUCH * Math.cos(winkel(z));

/**
 * Vom geraden Grundriss in die geschwungene Karte. Der Dschungel ist für zwei gerade Lanes bei x = ±17 entworfen
 * (Felsreihen, Gassen, Kammern, Lager); `biege` nimmt ihn mit den Lanes mit, ohne dass sich an Gassen und Abständen
 * etwas ändert, was man merkt. Die Lanes selbst sind `biege(∓LANE_X, z)`.
 */
export function biege(x: number, z: number): Punkt {
  return { x: rund(mitteBei(z) + (x * halbBreiteBei(z)) / LANE_X), z };
}

/** Rückwärts: Wo im geraden Grundriss ein Punkt der Karte läge (für Kartenbild und Kulisse). */
export const grundX = (x: number, z: number): number => ((x - mitteBei(z)) * LANE_X) / halbBreiteBei(z);

/** Der Weg einer Lane von unten nach oben: schräg aus der Basis, in Schritten von 4 m durch den Schwung, schräg hinein. */
/** So weit von der Mitte (in z) stehen der äußere und der innere Turm, beide mitten auf ihrer Lane. */
const TURM_Z = [12, 32] as const;

function laneWeg(lane: 0 | 1): Punkt[] {
  const seite = lane === 0 ? -1 : 1;
  const bogen: Punkt[] = [];
  // Alle 4 m ein Wegpunkt — nur nicht dort, wo ein Turm steht: Ein Wegpunkt im Turm wäre unerreichbar, die Vasallen
  // drückten sich davor fest, statt um ihn herumzulaufen. Die Lücke ist auf beiden Lanes gleich, die Wege bleiben gleich lang.
  for (let z = -BOGEN_Z; z <= BOGEN_Z; z += 4) if (!(TURM_Z as readonly number[]).includes(Math.abs(z))) bogen.push(biege(seite * LANE_X, z));
  return [{ x: seite * 4, z: -45 }, ...bogen, { x: seite * 4, z: 45 }, { x: 0, z: 49 }];
}

/**
 * Weg der Vasallen von Team 0 je Lane (0 = die Lane bei x < 0, 1 = bei x > 0), von unten nach oben. Lane 0 schwingt
 * in der unteren Hälfte weit nach außen und in der oberen eng an den Dschungel; Lane 1 ist ihr Spiegelbild.
 */
export const WEG: readonly [readonly Punkt[], readonly Punkt[]] = [laneWeg(0), laneWeg(1)];

/**
 * Der Weg eines Teams. Team 1 läuft dieselbe Lane von oben nach unten — wegen der Punktspiegelung ist das der
 * gespiegelte Weg der anderen Lane von Team 0.
 */
export function wegVon(team: Team, lane: number): readonly Punkt[] {
  if (team === 0) return WEG[lane as 0 | 1];
  return WEG[(1 - lane) as 0 | 1].map((p) => ({ x: -p.x, z: -p.z }));
}

/** Wo die Mitte einer Lane bei z liegt (entlang ihres Wegs; hinter der Basis die Basis). */
export function laneX(lane: number, z: number): number {
  const w = WEG[lane as 0 | 1];
  if (z <= w[0]!.z) return w[0]!.x;
  for (let i = 1; i < w.length; i += 1) {
    const a = w[i - 1]!;
    const b = w[i]!;
    if (z <= b.z) return a.x + ((b.x - a.x) * (z - a.z)) / (b.z - a.z);
  }
  return w[w.length - 1]!.x;
}

/** Die Lane, die einem Punkt am nächsten liegt, und wie weit er quer von ihrer Mitte steht. */
export function naechsteLane(x: number, z: number): { lane: number; quer: number } {
  const a = Math.abs(x - laneX(0, z));
  const b = Math.abs(x - laneX(1, z));
  return a <= b ? { lane: 0, quer: a } : { lane: 1, quer: b };
}

// ---------------------------------------------------------------------------
// Türme und Lager
// ---------------------------------------------------------------------------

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
      ...biege(lane === 0 ? -LANE_X : LANE_X, (team === 0 ? -1 : 1) * TURM_Z[stufe as 0 | 1]),
    })),
  ),
);

export type MonsterTyp = 'robbe' | 'yeti' | 'drache';

export interface Lager extends Punkt {
  readonly typ: MonsterTyp;
}

/** Dschungel: je Seite eine Robbe und ein Yeti, in der Mitte die Drachengrube (im Grundriss gesetzt, dann gebogen). */
export const LAGER: readonly Lager[] = [
  { typ: 'yeti', ...biege(-6, -15) },
  { typ: 'robbe', ...biege(6, -27) },
  { typ: 'yeti', ...biege(6, 15) },
  { typ: 'robbe', ...biege(-6, 27) },
  { typ: 'drache', x: 0, z: 0 },
];

export interface Hindernis extends Punkt {
  readonly r: number;
}

/**
 * Der Dschungel (dritte Fassung, Tom 08.12.2026: „dichter, mit richtigen Gassen und teilweise richtig eng"):
 * Felsreihen trennen ihn von den Lanes und teilen ihn in Kammern. Eine Reihe ist eine Kette von Kreisen im
 * Abstand von 2,5 m; wo ein Kreis fehlt, ist eine enge Gasse (2 m frei), wo zwei fehlen, ein breiter Eingang
 * (4,5 m). Beschrieben wird nur die Hälfte von Team 0 (z < 0) im geraden Grundriss — `biege` legt sie an die
 * geschwungenen Lanes, die andere Hälfte entsteht durch Punktspiegelung, wie die Lager auch. Im Schwung werden
 * die Reihen um höchstens 8 % länger: Sie bleiben zu, und die Gassen bleiben eng.
 *
 * Nur Pinguine stoßen daran; Vasallen bleiben auf den Lanes. Der Bot findet seinen Weg mit `kern/pfad.ts`.
 */
const FELS = 1.5;
const RAND_X = 11.6;
/** z-Reihe von −33 bis −5,5 im Abstand 2,5. */
const REIHE_Z = [-33, -30.5, -28, -25.5, -23, -20.5, -18, -15.5, -13, -10.5, -8, -5.5];

const HALBER_DSCHUNGEL: readonly Hindernis[] = [
  // Rand zur Lane 0: breiter Eingang bei z ≈ −27, enge Gasse bei z = −10,5 (zum Yeti).
  ...REIHE_Z.filter((z) => z !== -28 && z !== -25.5 && z !== -10.5).map((z) => ({ x: -RAND_X, z, r: FELS })),
  // Rand zur Lane 1: breiter Eingang bei z ≈ −19 (Gabelung), enge Gasse bei z = −30,5 (zur Robbe).
  ...REIHE_Z.filter((z) => z !== -20.5 && z !== -18 && z !== -30.5).map((z) => ({ x: RAND_X, z, r: FELS })),
  // Der Grat in der Mitte, von der Basis bis vor den Fluss; enge Gasse bei z = −25,5.
  ...REIHE_Z.filter((z) => z <= -13 && z !== -25.5).map((z) => ({ x: 0, z, r: FELS })),
  // Querriegel unter dem Yeti, mit enger Gasse.
  { x: -9.1, z: -20.5, r: FELS },
  { x: -4.1, z: -20.5, r: FELS },
  // Querriegel über der Robbe; zum Rand hin offen (die Gabelung).
  { x: 2.5, z: -18, r: FELS },
  { x: 5, z: -18, r: FELS },
  { x: 7.5, z: -18, r: FELS },
  // Abschluss zur Basis: auf der Robbenseite zu, auf der Yetiseite ein breiter Durchgang.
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
].map((h) => ({ ...biege(h.x, h.z), r: h.r }));

/**
 * Die Bucht außen an der Lane, die in der eigenen Hälfte eng am Dschungel läuft: Dort ist zwischen Lane und Meer
 * bis zu 9 m Platz. Ein Busch liegt gleich neben der Lane, zwei Felsen rahmen ihn ein — wer darin lauert, kommt
 * von der Seite. Hinter Busch und Felsen bleibt am Ufer ein freier Streifen (x um 22), ein Schleichweg am Rand
 * entlang. Schon in Kartenmetern, nicht im Grundriss.
 */
const HALBE_BUCHT: readonly Hindernis[] = [
  { x: 19.4, z: -26.6, r: 1.4 },
  { x: 19.6, z: -16.4, r: 1.3 },
];

const HALBE_KARTE: readonly Hindernis[] = [...HALBER_DSCHUNGEL, ...HALBE_BUCHT];

export const HINDERNISSE: readonly Hindernis[] = [...HALBE_KARTE, ...HALBE_KARTE.map((h) => ({ x: -h.x, z: -h.z, r: h.r }))];

/**
 * Büsche (Tom, 08.12.2026: „Büsche, in denen man sich verstecken kann"): Wer darin steht, ist für Gegner
 * unsichtbar — außer ein Gegner oder ein Wachposten steht im selben Busch (kern/blick.ts).
 */
const HALBE_BUESCHE: readonly Hindernis[] = [
  // In der Kammer hinter dem Yeti und in der Kammer zwischen Robbe und Fluss (Grundriss, gebogen).
  { ...biege(-6, -28), r: 2.6 },
  { ...biege(6, -10.5), r: 2.4 },
  // Am Fluss, neben der Drachengrube.
  { ...biege(4.5, -5.2), r: 2.2 },
  // In der Bucht außen an Lane 1: zwischen ihren Felsen, und am Fluss.
  { x: 18.6, z: -21.5, r: 2 },
  { x: 22.4, z: -6.5, r: 2.1 },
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
