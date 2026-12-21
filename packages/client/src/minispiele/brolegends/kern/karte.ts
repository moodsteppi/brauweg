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
 *
 * Seit dem 19.12.2026 (Tom: „der Dschungel links und rechts der Lanes soll
 * tiefer gehen, die Map soll größer werden") ist das Feld 84 m breit statt 50:
 * Außerhalb jeder Lane liegt ein Außendschungel (siehe `OST_AUSSEN`). Lanes,
 * Türme, Basen und der innere Dschungel stehen, wo sie standen.
 */

export type Team = 0 | 1;

/** Halbe Ausdehnung des begehbaren Felds. */
export const HALB_X = 42;
export const HALB_Z = 58;
/**
 * So breit (halb) war das Feld bis zum 18.12.2026 — und so breit sind die Stützpunkte geblieben: Daneben füllt
 * ein Felsmassiv die Ecke der Scholle. Jenseits davon liegt der Außendschungel.
 */
export const BASIS_X = 25;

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

/**
 * Die Lager im Außendschungel, auf der Seite von Lane 1 (x > 0): unten, im tiefen Teil, ein Yeti in seiner
 * Kammer, oben im schmalen Teil eine Robbe. Die andere Seite ist das Spiegelbild — jedes Team hat damit in der
 * eigenen Hälfte außen einen Yeti (neben der Lane, deren innerer Nachbar die Robbe ist) und eine Robbe.
 */
const OST_LAGER: readonly Lager[] = [
  { typ: 'yeti', x: 31.75, z: -19.5 },
  { typ: 'robbe', x: 35.5, z: 20.5 },
];

/**
 * Dschungel: je Seite eine Robbe und ein Yeti, in der Mitte die Drachengrube (im Grundriss gesetzt, dann gebogen).
 * Dahinter die vier Lager des Außendschungels. Die Reihenfolge ist die Kennung im Funk (20 + Index): Neue Lager
 * kommen hinten an, höchstens zehn (`istMonster` in `kern/welt.ts`).
 */
export const LAGER: readonly Lager[] = [
  { typ: 'yeti', ...biege(-6, -15) },
  { typ: 'robbe', ...biege(6, -27) },
  { typ: 'yeti', ...biege(6, 15) },
  { typ: 'robbe', ...biege(-6, 27) },
  { typ: 'drache', x: 0, z: 0 },
  ...OST_LAGER,
  ...OST_LAGER.map((l) => ({ typ: l.typ, x: -l.x, z: -l.z })),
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
 * Die Bucht außen an der Lane, die in der eigenen Hälfte eng am Dschungel läuft: Ein Busch liegt gleich neben der
 * Lane, zwei Felsen rahmen ihn ein — wer darin lauert, kommt von der Seite. Hinter Busch und Felsen bleibt ein
 * freier Streifen (x um 22), das Vorfeld; bis zum 18.12.2026 lag dahinter das Ufer, seitdem die Wand des
 * Außendschungels. Schon in Kartenmetern, nicht im Grundriss.
 */
const HALBE_BUCHT: readonly Hindernis[] = [
  { x: 19.4, z: -26.6, r: 1.4 },
  { x: 19.6, z: -16.4, r: 1.3 },
];

const HALBE_KARTE: readonly Hindernis[] = [...HALBER_DSCHUNGEL, ...HALBE_BUCHT];

// ---------------------------------------------------------------------------
// Der Außendschungel (Tom, 19.12.2026)
// ---------------------------------------------------------------------------

/** Die Felswand zwischen dem Vorfeld der Lane und dem tiefen Außendschungel, und die Felsreihe vor dem Schleichweg am Rand. */
const AUSSEN_WAND_X = 26.5;
const AUSSEN_SAUM_X = 37;
/** Im schmalen Teil steht die Wand gleich neben der Lane: so weit von ihrer Mitte (das Pflaster endet bei 3,4 m). */
const LANEWAND = 6;

const reihe = (x: number, zs: readonly number[]): Hindernis[] => zs.map((z) => ({ x, z, r: FELS }));
const quer = (z: number, xs: readonly number[]): Hindernis[] => xs.map((x) => ({ x, z, r: FELS }));
const anLane = (zs: readonly number[]): Hindernis[] => zs.map((z) => ({ x: rund(biege(LANE_X, z).x + LANEWAND), z, r: FELS }));

/**
 * Das Felsmassiv neben einem Stützpunkt: Es füllt die Ecke der Scholle jenseits von `BASIS_X`, damit der
 * Außendschungel keinen Weg um die Türme in die Basis öffnet. Große Brocken, dicht an dicht — dazwischen bleibt
 * kein Fleck frei (`kern/pfad.test.ts`). Beschrieben ist die Ecke bei x > 0, z < 0.
 */
const MASSIV: readonly Hindernis[] = [
  { x: 30.3, z: -44.6, r: 5 },
  { x: 38.8, z: -44.2, r: 5.2 },
  { x: 31, z: -52.3, r: 5.3 },
  { x: 39.2, z: -52, r: 5 },
  { x: 30.5, z: -59.5, r: 4.5 },
  { x: 38.5, z: -59.8, r: 4.6 },
];

/**
 * Der Außendschungel auf der Seite von Lane 1 (x > 0), von Basis zu Basis und in Kartenmetern; die andere Seite
 * entsteht durch Punktspiegelung. Gebaut wie der innere: Felsreihen aus Kreisen im Abstand von 2,5 m, ein
 * fehlender Kreis ist eine enge Gasse (2 m), zwei sind ein breiter Eingang (4,5 m). Lane 1 läuft unten (z < 0)
 * eng am inneren Dschungel und oben weit außen — der Außendschungel ist darum unten tief und oben schmal:
 *
 * - **Unten, tief (bis 26 m):** Neben der Lane bleibt das Vorfeld mit der alten Bucht, wie es war. Dahinter steht
 *   bei x = 26,5 die Wand: ein breiter Eingang gegenüber dem Busch der Bucht (z ≈ −21), eine enge Gasse bei
 *   z = −29,5. Hinter der Wand liegen drei Kammern hintereinander — die hintere mit Busch, die mittlere mit dem
 *   Yeti, die vordere offen zum Fluss —, durch enge Gassen verbunden. Ganz außen führt zwischen einer Felsreihe
 *   (x = 37) und dem Rand der Schleichweg an der Yetikammer vorbei, von der hinteren Kammer zur vorderen.
 * - **Oben, schmal (17 m):** Die Wand steht gleich neben der Lane. Dahinter die Kammer der Robbe — breiter
 *   Eingang von der Lane zwischen den Türmen (z ≈ 21), am Fluss eine Felsnase, die am Rand einen breiten
 *   Durchgang lässt — und eine hintere Kammer mit Busch, zur Lane hin nur eine enge Gasse (z = 29,5). Der
 *   Schleichweg ist hier die Gasse, die die Querwand am Rand frei lässt.
 * - **Zu den Basen hin ist er zu:** Die Wände schließen an die Massive an. Die letzte Öffnung zur Lane liegt bei
 *   |z| = 29,5: vor dem inneren Turm (|z| = 32), nicht dahinter.
 *
 * Der Fluss bleibt frei. Er ist der breite Weg von der Lane hinaus an den Rand, wo sich die Schleichwege treffen.
 */
const OST_AUSSEN: readonly Hindernis[] = [
  // Unten. Die Wand hinter dem Vorfeld, von der Ecke am Massiv bis ans Flussufer.
  ...reihe(AUSSEN_WAND_X, [-39.5, -37, -34.5, -32, -27, -24.5, -17, -14.5, -12, -9.5, -7, -4.5, -2]),
  // Die Felsreihe vor dem Schleichweg, so lang wie die Yetikammer.
  ...reihe(AUSSEN_SAUM_X, [-27, -24.5, -22, -19.5, -17, -14.5, -12]),
  // Querwand zwischen hinterer Kammer und Yeti: enge Gasse in der Mitte.
  ...quer(-27, [29, 34]),
  // Querwand zwischen Yeti und der Kammer am Fluss: enge Gasse an der Felsreihe.
  ...quer(-12, [29, 31.5]),
  // Oben. Die Wand an der Lane, vom Flussufer bis hinter den inneren Turm; dann schräg hinüber zum Massiv.
  ...anLane([9.5, 12, 14.5, 17, 24.5, 27, 32, 34.5]),
  { x: 23.9, z: 36.7, r: FELS },
  { x: 25.3, z: 38.9, r: FELS },
  { x: 26.5, z: 41, r: FELS },
  // Die Felsnase am Nordufer des Flusses: Sie schirmt die Robbe zur Lane hin ab, am Rand bleibt es offen.
  { x: 30, z: 12.4, r: FELS },
  { x: 32.5, z: 13, r: FELS },
  { x: 35, z: 13.6, r: FELS },
  // Querwand zwischen Robbe und hinterer Kammer: Am Rand bleibt die Gasse des Schleichwegs.
  ...quer(27, [28, 30.5, 33, 35.5, 38]),
  // Die Massive neben beiden Stützpunkten.
  ...MASSIV,
  ...MASSIV.map((h) => ({ x: h.x, z: -h.z, r: h.r })),
];

/** Alle Felsen: erst der innere Dschungel und die Bucht (wie bisher, in derselben Reihenfolge), dann der Außendschungel. */
export const HINDERNISSE: readonly Hindernis[] = [
  ...HALBE_KARTE,
  ...HALBE_KARTE.map((h) => ({ x: -h.x, z: -h.z, r: h.r })),
  ...OST_AUSSEN,
  ...OST_AUSSEN.map((h) => ({ x: -h.x, z: -h.z, r: h.r })),
];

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
/**
 * Die Büsche des Außendschungels auf der Seite von Lane 1: in der hinteren Kammer, in der Kammer am Fluss und
 * mitten im Schleichweg (unten); neben dem Durchgang vom Fluss zur Robbe und in der hinteren Kammer (oben).
 */
const OST_BUESCHE: readonly Hindernis[] = [
  { x: 34, z: -34.5, r: 2.4 },
  { x: 33, z: -5.5, r: 2.4 },
  { x: 40.3, z: -19.5, r: 1.5 },
  { x: 39.8, z: 17, r: 2 },
  { x: 33, z: 34, r: 2.5 },
];
/** Erst die bisherigen (die Stelle in der Liste ist die Kennung des Buschs), dann die des Außendschungels. */
export const BUESCHE: readonly Hindernis[] = [
  ...HALBE_BUESCHE,
  ...HALBE_BUESCHE.map((b) => ({ x: -b.x, z: -b.z, r: b.r })),
  ...OST_BUESCHE,
  ...OST_BUESCHE.map((b) => ({ x: -b.x, z: -b.z, r: b.r })),
];

/** In welchem Busch ein Punkt liegt, −1 = in keinem. */
export function buschBei(x: number, z: number): number {
  for (let i = 0; i < BUESCHE.length; i += 1) {
    const b = BUESCHE[i]!;
    if ((x - b.x) * (x - b.x) + (z - b.z) * (z - b.z) <= b.r * b.r) return i;
  }
  return -1;
}

export const abstand = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);
