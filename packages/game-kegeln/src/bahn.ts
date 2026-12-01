/**
 * Maße der Kegelbahn und die Wurfeingabe.
 *
 * Alles in Metern und Sekunden, nach den echten Bowlingmaßen: Foullinie bei
 * z = 0, die Kugel rollt in Richtung −z, Kegel 1 steht 18,29 m entfernt.
 * Die Eingabe besteht absichtlich aus GANZEN Zahlen: Sie reist über die
 * Leitung (Online-Tisch, BroRemote) und muss auf jedem Gerät bitgleich
 * dieselbe Simulation starten. Ein Winkel wäre schlechter, weil sin/cos auf
 * verschiedenen JS-Maschinen nicht bitgleich rechnen müssen; die Richtung ist
 * deshalb eine Steigung (seitlich je Meter), die nur mit + − × ÷ und √ weiterrechnet.
 */

export const BAHN_LAENGE = 18.29;
/** Halbe Bahnbreite (41,5 Zoll). */
export const BAHN_HALB = 0.527;
export const RINNE_BREITE = 0.235;
export const RINNE_TIEFE = 0.065;
/** Wo das Kegelbett endet und die Grube beginnt. */
export const BETT_ENDE = -(BAHN_LAENGE + 0.87);
export const KUGEL_R = 0.108;
export const KUGEL_MASSE = 6.4;
export const KEGEL_HOEHE = 0.381;
export const KEGEL_MASSE = 1.53;
export const KEGEL_ABSTAND = 0.3048;
/** Simulationsschritt. Fest, weil davon das Ergebnis abhängt. */
export const DT = 1 / 120;

const reihe = KEGEL_ABSTAND * Math.sqrt(3) / 2;
/** Kegel 1–10 (Index 0–9): 1 vorn, 7 hinten links, 10 hinten rechts. */
export const KEGEL: readonly { x: number; z: number }[] = [
  [0, 0], [-0.5, 1], [0.5, 1], [-1, 2], [0, 2], [1, 2], [-1.5, 3], [-0.5, 3], [0.5, 3], [1.5, 3],
].map(([s, r]) => ({ x: s! * KEGEL_ABSTAND, z: -BAHN_LAENGE - r! * reihe }));

/**
 * Umriss eines Kegels als Drehkörper: Paare aus Höhe und Halbmesser (m).
 * Gemessen am Umriss des Pinguin-Kegels (art/kegeln/kegel_textur.py) und so
 * gestaucht, dass die dickste Stelle die eines echten Bowlingkegels hat
 * (12,1 cm). Bild und Physik benutzen denselben Umriss.
 */
export const KEGEL_UMRISS: readonly (readonly [number, number])[] = [
  [0.0, 0.0246], [0.0119, 0.0391], [0.0238, 0.041], [0.0357, 0.0456], [0.0476, 0.0497], [0.0595, 0.0534], [0.0714, 0.0564], [0.0834, 0.0585], [0.0953, 0.0601], [0.1071, 0.0605], [0.1191, 0.0603], [0.131, 0.059], [0.1429, 0.057], [0.1548, 0.0542], [0.1667, 0.0506], [0.1786, 0.0462], [0.1905, 0.041], [0.2024, 0.0354], [0.2143, 0.0304], [0.2262, 0.0265], [0.2381, 0.0237], [0.25, 0.0228], [0.2619, 0.0237], [0.2739, 0.0265], [0.2858, 0.0317], [0.2976, 0.036], [0.3096, 0.0384], [0.3215, 0.0391], [0.3334, 0.038], [0.3453, 0.0352], [0.3572, 0.0306], [0.3691, 0.0231], [0.381, 0.0],
];

export interface WurfEingabe {
  /** Seitliche Startposition an der Foullinie, Millimeter. */
  readonly x: number;
  /** Seitliche Abweichung je Meter, in Zehntausendsteln (Steigung). */
  readonly richtung: number;
  /** 0 bis 1000: langsam bis sehr schnell. */
  readonly kraft: number;
  /** −1000 bis 1000: Kurve nach links bis rechts. */
  readonly drall: number;
}

export const GRENZE = { x: 440, richtung: 700, kraft: 1000, drall: 1000 } as const;

function ganz(n: unknown, max: number, min = -max): n is number {
  return typeof n === 'number' && Number.isSafeInteger(n) && n >= min && n <= max;
}
export function eingabeLesen(e: unknown): WurfEingabe | null {
  if (!e || typeof e !== 'object') return null;
  const o = e as Record<string, unknown>;
  if (!ganz(o.x, GRENZE.x) || !ganz(o.richtung, GRENZE.richtung) || !ganz(o.kraft, GRENZE.kraft, 0) || !ganz(o.drall, GRENZE.drall)) return null;
  return { x: o.x + 0, richtung: o.richtung + 0, kraft: o.kraft + 0, drall: o.drall + 0 };
}

/** Geschwindigkeit der Kugel in m/s: 6 (langsam, viel Kurve) bis 10,5. */
export function tempo(kraft: number): number { return 6 + 4.5 * kraft / 1000; }

/** Startwerte der Kugel. Nur + − × ÷ und √: bitgleich auf jedem Gerät. */
export function startwerte(e: WurfEingabe) {
  const s = e.richtung / 10000;
  const v = tempo(e.kraft);
  const n = Math.sqrt(1 + s * s);
  return { x: e.x / 1000, vx: v * s / n, vz: -v / n };
}

/** Wo die Bahn trocken wird: vorn rutscht die Kugel geölt, hinten greift der Drall. */
const OEL_ENDE = -6;
const TROCKEN = -13;
/** Größte seitliche Beschleunigung bei vollem Drall, m/s². */
export const HAKEN = 0.85;
/** Bremsen durch Rollwiderstand, m/s². */
export const ROLLBREMSE = 0.12;

/** Seitliche Beschleunigung durch Drall an der Stelle z. */
export function haken(z: number, drall: number): number {
  if (z > OEL_ENDE) return 0;
  const t = z < TROCKEN ? 1 : (OEL_ENDE - z) / (OEL_ENDE - TROCKEN);
  return HAKEN * (drall / 1000) * t * t * (3 - 2 * t);
}

/** Ist die Kugel noch auf der geölten bzw. trockenen Bahn (nicht in der Rinne, nicht im Kegelbett)? */
export function aufDerBahn(x: number, y: number, z: number): boolean {
  return y > KUGEL_R * 0.6 && x > -BAHN_HALB && x < BAHN_HALB && z > BETT_ENDE && z < 0.5;
}

/**
 * Die Bahn der Kugel ohne Kegel: dieselben Kräfte wie in der Physik, im
 * selben Takt. Für die Vorschau beim Zielen und für die Bots. Endet an den
 * Kegeln oder dort, wo die Kugel in die Rinne fällt.
 */
export function ballBahn(e: WurfEingabe, jeder = 6): { x: number; z: number; rinne: boolean }[] {
  const st = startwerte(e);
  let x = st.x, z = 0, vx = st.vx, vz = st.vz;
  const aus: { x: number; z: number; rinne: boolean }[] = [{ x, z, rinne: false }];
  for (let i = 1; i < 2000; i++) {
    vx += haken(z, e.drall) * DT;
    vz += ROLLBREMSE * DT;
    x += vx * DT; z += vz * DT;
    const rinne = x <= -BAHN_HALB || x >= BAHN_HALB;
    if (i % jeder === 0 || rinne || z <= -BAHN_LAENGE) aus.push({ x, z, rinne });
    if (rinne || z <= -BAHN_LAENGE) break;
  }
  return aus;
}

/** Wo die Kugel ohne Kegel die Linie von Kegel 1 kreuzen würde (null = Rinne). */
export function ankunft(e: WurfEingabe): number | null {
  const b = ballBahn(e, 1000);
  const l = b[b.length - 1]!;
  return l.rinne ? null : l.x;
}
