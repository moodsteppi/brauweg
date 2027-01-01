/**
 * Die Garderobe der Pinguine. Leib, Flossen, Füße, Gang und alle Haltungen sind bei allen dieselben (PINGUIN in figuren.ts, koerper.ts);
 * hier steht nur, was einer anhat, was er auf dem Kopf trägt und wie das mitschwingt.
 *
 * Ein weiterer Pinguin ist ein Name in `Kluft` (figuren.ts), dort eine Zeile mit seinen Farben und hier ein Eintrag in KLUFTEN.
 */
import { Matrix4, Quaternion, Vector3 } from 'three';

import type { Kluft, Koerperbau } from './figuren';
import { baueKuppel, type Kuppel } from './kuppel';
import { farbton, type Flaeche, type Gewicht, type Netzbauer } from './netz';
import type { Seite } from './pose';
import { klemme, mische } from './rechnen';

/** Ab `bis` (0 bis 1) gilt die nächste Farbe. */
export type Farbband = readonly { farbe: string; bis: number }[];
/** Ring um Kopf oder Hals: `mitte(w)` läuft einmal herum oder nur über den `bogen`, der Querschnitt ist `a` breit und `b` dick. `netz` spart, wo er dünn ist. */
export type Wulst = (knochen: number, farbe: string, mitte: (w: number, p: Vector3) => void, hoch: Vector3, a: number, b: number, bogen?: readonly [von: number, bis: number], netz?: readonly [um: number, quer: number]) => void;
/** Eine Kugel im Raum des Kopfes, durch die nichts hindurch soll: Darauf liegt er, und die Hände bleiben draußen. */
export interface Huelle { mitte: Vector3; radius: number }

/** Was koerper.ts zum Bauen und Bewegen herausgibt. Die Lagen gelten für das Bild, das gerade gerechnet wird. */
export interface Werkbank {
  readonly netz: Netzbauer;
  readonly bau: Koerperbau;
  readonly fein: boolean;
  readonly kopf: number;
  /** Vier Knochen vom Becken bis zu den Schultern. Was daran hängt, steht in Maßen des Rumpfs: 0 am Becken, `bau.rumpf` oben. */
  readonly rumpf: readonly number[];
  readonly arme: Record<Seite, readonly number[]>;
  /** Der Unterschnabel: Ihn klappt koerper.ts auf. */
  readonly mundOffen: number;
  readonly rumpforte: readonly Vector3[];
  readonly rumpfdreh: readonly Quaternion[];
  readonly kopfmitte: Vector3;
  readonly kopfdreh: Quaternion;
  readonly brustdreh: Quaternion;
  /** Punkt auf dem Rumpf in seinen Maßen: Anteil der Länge, Winkel (0 = vorn), Abstand von der Haut. */
  readonly rumpfpunkt: (t: number, winkel: number, ab: number) => Vector3;
  readonly rumpfgewicht: (t: number) => Gewicht;
  readonly rumpfradius: (t: number) => number;
  readonly wulst: Wulst;
  /** Stoff, der auf dem Rumpf liegt und sich mit ihm biegt. */
  readonly auflage: (farbe: string, zeilen: readonly (readonly [t: number, winkel: number, halb: number, dick?: number])[], dick?: number, umriss?: number) => void;
  readonly setze: (k: number, ort: Vector3, dreh: Quaternion, x?: number, y?: number, z?: number) => void;
  readonly setzeAmKopf: (k: number, ort: Vector3, dreh: Quaternion, x: number, y: number, z?: number) => void;
  readonly lege: (knochen: readonly number[], a: Vector3, c: Vector3, b: Vector3, laenge: number) => void;
}

/** Wohin es die Spitze gerade zieht (nachschwung.ts), und 1 im Türspalt. */
export interface Schwung { weg: Vector3; eng: number }

export interface Kleidung {
  /** So weit steht links und rechts etwas über den Kopf hinaus. Darauf liegt er, statt im Boden zu stecken. */
  seitlich: number;
  /** Wie lang der Schnabel ist. Darauf liegt ein Pinguin nicht, er dreht ihn weg. */
  schnabel: number;
  /** Etwas Hartes rund um den Kopf. */
  huelle?: Huelle;
  /** Härte, Reibung, Durchhang und Grenze des Nachschwungs, wenn etwas weiter ausschlägt als ein Federschopf. */
  feder?: readonly [number, number, number, number];
  /** Farbe von Leib und Flossen, wenn sie nicht aus einem Stück sind. */
  leib?: (f: Koerperbau['farben']) => Farbband;
  flosse?: (f: Koerperbau['farben']) => Farbband;
  /** Baut alles an und liefert, was je Bild zu stellen ist. */
  baue: (w: Werkbank) => ((s: Schwung) => void) | void;
  /** Etwas Durchsichtiges. Es kann nicht im selben Netz stecken und kostet einen Zeichenaufruf mehr. */
  glas?: (fein: boolean) => Kuppel;
}

const TINTE = '#2d2a32', WEISS = '#fbf7ec', GOLD = '#f5bb35';
const HOCH = new Vector3(0, 1, 0), VORN = new Vector3(0, 0, 1), QUER = new Vector3(1, 0, 0);
/** Der Schnabel im Raum des Kopfes: so hoch setzt er an. */
export const SCHNABELHOEHE = -0.2;
// Ausgeführt ist, womit werkzeug/kulisse/lobbykleider.ts die drei Lobby-Figuren anzieht, die es nur auf der Startseite gibt.
export const SEITEN = [1, -1] as const;

/** So dick ist eine Flosse an der Stelle `t` ihrer Länge. */
export const flossenradius = (bau: Koerperbau, t: number): number => bau.armDicke * (0.72 + 0.4 * Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)));
/** Und so flach. */
export const FLOSSENTIEFE = 0.34;
const GLIEDER = 4;

// Arbeitsspeicher fürs Bewegen. Es rechnet immer nur eine Figur zur Zeit, und je Bild soll kein Müll anfallen.
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3(), v4 = new Vector3(), v5 = new Vector3();
const q1 = new Quaternion(), q2 = new Quaternion();

// ---------------------------------------------------------------- Flächen, auf die man etwas aufträgt

/** Die Kopfkugel um eine Richtung herum, `ab` Kopfradien weit. Die Wege darauf sind Bogenmaß. */
export function amKopf(w: Werkbank, x: number, y: number, z: number, ab: number): Flaeche {
  const d = new Vector3(x, y, z).normalize(), t1 = new Vector3().crossVectors(HOCH, d).normalize(), t2 = new Vector3().crossVectors(d, t1), r = new Vector3(...w.bau.kopf);
  return {
    ort: (a, b) => { const weit = Math.hypot(a, b), s = weit < 1e-6 ? 1 : Math.sin(weit) / weit; return new Vector3().addScaledVector(d, Math.cos(weit)).addScaledVector(t1, a * s).addScaledVector(t2, b * s).multiply(r).multiplyScalar(ab); },
    gewicht: () => [[w.kopf, 1]],
  };
}
/** Der Rumpf um eine Stelle herum. Die Wege darauf sind Meter. */
export const amRumpf = (w: Werkbank, t0: number, winkel: number, ab: number): Flaeche => ({
  ort: (a, b) => { const t = t0 + b / w.bau.rumpf; return w.rumpfpunkt(t, winkel + a / w.rumpfradius(t), ab); },
  gewicht: (_a, b) => w.rumpfgewicht(t0 + b / w.bau.rumpf),
});
/** Eine Flosse: `a` läuft im Bogenmaß um sie herum, `b` ihre Länge entlang; über 1 hinaus um die runde Spitze. */
export const anFlosse = (w: Werkbank, s: Seite, ab = 0.003): Flaeche => ({
  ort: (a, b) => {
    const t = Math.min(1, b), kappe = Math.max(0, b - 1) * 4, r = flossenradius(w.bau, t);
    return new Vector3(Math.cos(a) * (r * Math.cos(kappe) + ab), t * w.bau.arm + Math.sin(kappe) * r * 1.3, Math.sin(a) * (r * FLOSSENTIEFE * Math.cos(kappe) + ab));
  },
  gewicht: (_a, b) => { const g = klemme(b, 0, 1) * GLIEDER, i = Math.min(GLIEDER - 1, Math.floor(g)); return [[w.arme[s][i]!, 1 - (g - i)], [w.arme[s][i + 1]!, g - i]]; },
});

/** Runder Fleck; `rand` sagt je Richtung, wie weit er reicht. */
export const fleck = (w: Werkbank, f: Flaeche, farbe: string, rand: (winkel: number) => number, netz: readonly [number, number] = [1, 10]): void =>
  w.netz.auftrag(f, netz, (u, v) => { const a = v * Math.PI * 2, r = u * rand(a); return [Math.cos(a) * r, Math.sin(a) * r]; }, () => farbe);
/** Rechteck um die Mitte der Fläche. */
export const tafel = (w: Werkbank, f: Flaeche, breit: number, hoch: number, farbe: string | ((zeile: number, spalte: number) => string | null), netz: readonly [number, number] = [1, 1]): void =>
  w.netz.auftrag(f, netz, (u, v) => [(v - 0.5) * breit, (u - 0.5) * hoch], typeof farbe === 'string' ? () => farbe : farbe);
/** Beidseitig gleiche Form: je Zeile Höhe und halbe Breite. */
const wappen = (w: Werkbank, f: Flaeche, farbe: string, zeilen: readonly (readonly [hoch: number, halb: number])[], mal = 1, spalten = 2): void =>
  w.netz.auftrag(f, [zeilen.length - 1, spalten], (u, v) => { const [b, halb] = zeilen[Math.round(u * (zeilen.length - 1))]!; return [(v * 2 - 1) * halb * mal, b * mal]; }, () => farbe);

// ---------------------------------------------------------------- Teile, die mehrere tragen

/** Dunkle Haube mit herzförmigem Gesicht. `keil`: wie tief und wie breit sie über der Stirn spitz zuläuft. */
export function haube(w: Werkbank, farbe: string, keil: readonly [tief: number, breit: number] = [0.36, 0.3], netz: readonly [number, number] = w.fein ? [6, 24] : [5, 18], dick = 0.05): void {
  // Vom Hinterkopf aus nach vorn gezogen. Über der Stirn (a = 0) läuft sie spitz zu, unter dem Kinn geht das Weiß in den Bauch über.
  w.netz.schale(w.kopf, farbe, w.bau.kopf, new Vector3(0, 0.25, -1), (a) => 2.1 - 0.12 * Math.cos(a) + 0.14 * Math.cos(2 * a) + keil[0] * Math.exp(-((Math.atan2(Math.sin(a), Math.cos(a)) / keil[1]) ** 2)), netz, dick);
}

/** Oben fest am Kopf, unten beweglich: Der Unterschnabel ist der Mund. */
export function schnabel(w: Werkbank, lang: number, unten = '#d9701a'): void {
  const { netz: n, bau } = w, [, ky, kz] = bau.kopf, y = SCHNABELHOEHE * ky, z = Math.sqrt(1 - SCHNABELHOEHE ** 2) * kz, l = lang / 2, netz = w.fein ? ([6, 9] as const) : ([5, 8] as const);
  const spitz = (hoch: number) => (p: Vector3): void => { const t = (p.z + l) / (2 * l); p.x *= 1.1 - 0.75 * t * t; p.y = p.y * (1.05 - 0.6 * t) + hoch * t * t; };
  n.kugel(w.kopf, bau.farben.hautDunkel, [0, y + 0.008, z + l * 0.55], [0.056, 0.03, l], netz, { form: spitz(-0.014) });
  n.kugel(w.mundOffen, unten, [0, -0.01, l * 0.5], [0.046, 0.018, l * 0.86], netz, { form: spitz(0.004) });
}

export const BAUCH = [[-0.21, 0, 0.05], [-0.14, 0, 0.11], [0, 0, 0.155], [0.2, 0, 0.17], [0.42, 0, 0.16], [0.62, 0, 0.13], [0.8, 0, 0.095], [0.95, 0, 0.075]] as const;

/** Federn auf dem Scheitel, die bei jedem Schritt wippen. */
function schopf(w: Werkbank, farbe: string): (s: Schwung) => void {
  const k = w.netz.neuerKnochen(), [, ky, kz] = w.bau.kopf;
  for (const [x, z, h] of [[0, 0, 0.07], [0.026, -0.03, 0.052], [-0.026, -0.03, 0.052]] as const) w.netz.kugel(k, farbe, [x, h * 0.5, z], [0.02, h, 0.018], w.fein ? [5, 6] : [4, 5]);
  return ({ weg }) => { w.setzeAmKopf(k, v1.set(0, ky * 0.99, -kz * 0.3), q1.setFromUnitVectors(HOCH, v2.set(weg.x, 0.13 + weg.y, weg.z - 0.05).normalize()), 1, 1); };
}

/** Hochgeschobene Brille: zwei Gläser über der Stirn und ein Band um den Hinterkopf. `ab`: so viele Kopfradien weit draußen sitzt sie. */
function brille(w: Werkbank, { rahmen, glas, band, ab, gross = 1 }: { rahmen: string; glas: string; band: string; ab: number; gross?: number }): Flaeche {
  const { netz: n, fein } = w, r = new Vector3(...w.bau.kopf), achse = new Vector3(0, 0.8, -0.6);
  for (const s of SEITEN) {
    const d = new Vector3(s * 0.4, 0.7, 0.62).normalize(), dreh = new Quaternion().setFromUnitVectors(VORN, d), ort = d.clone().multiply(r).multiplyScalar(ab);
    const an = (weit: number): [number, number, number] => { const p = ort.clone().addScaledVector(d, weit); return [p.x, p.y, p.z]; }, form = (p: Vector3): void => { p.applyQuaternion(dreh); };
    n.kugel(w.kopf, rahmen, an(0.012), [0.066 * gross, 0.06 * gross, 0.024], fein ? [6, 12] : [5, 9], { form });
    n.kugel(w.kopf, glas, an(0.024), [0.046 * gross, 0.041 * gross, 0.018], fein ? [4, 10] : [4, 8], { umriss: 0, form });
    // Ein Lichtfleck, sonst sähen die Gläser wie Knöpfe aus.
    fleck(w, { ort: (a, b) => new Vector3(a - 0.012, b + 0.015, 0.043).applyQuaternion(dreh).add(ort), gewicht: () => [[w.kopf, 1]] }, WEISS, () => 0.011, [1, 6]);
  }
  const x = QUER, z = new Vector3().crossVectors(x, achse), hoehe = 0.21, weit = Math.sqrt(1 - hoehe ** 2);
  const lauf = (winkel: number, p: Vector3, mal: number): Vector3 => p.copy(achse).multiplyScalar(hoehe).addScaledVector(x, Math.sin(winkel) * weit).addScaledVector(z, Math.cos(winkel) * weit).multiply(r).multiplyScalar(mal);
  w.wulst(w.kopf, band, (winkel, p) => { lauf(winkel, p, ab * 1.005); }, achse, 0.021, 0.008, [0.62, Math.PI * 2 - 0.62], fein ? [16, 4] : [12, 4]);
  /** Das Band als Fläche: `a` im Bogenmaß herum (0 = vorn), `b` in Metern quer dazu. */
  return { ort: (a, b) => lauf(a, new Vector3(), ab * 1.005 + 0.062).addScaledVector(achse, b), gewicht: () => [[w.kopf, 1]] };
}

// ---------------------------------------------------------------- Frack

/** Um diese Achse im Raum des Beckens heben sich die Frackschöße, und dort enden sie. */
const SCHOESSE = { y: 0.06, z: -0.2, tief: -0.112, hinten: -0.232 } as const;

/** Ohrenschützer, weißer Bauch, Fliege, Knöpfe und hinten zwei Frackschöße. */
function frack(w: Werkbank): (s: Schwung) => void {
  const { netz: n, bau, fein } = w, f = bau.farben, [kx, ky] = bau.kopf;
  haube(w, f.haar);
  schnabel(w, KLUFTEN.frack.schnabel);
  w.wulst(w.kopf, f.akzent, (a, p) => { p.set(Math.sin(a) * kx, Math.cos(a) * ky, -0.01).multiplyScalar(1.1); }, VORN, 0.022, 0.016, [-1.5, 1.5]);
  for (const s of SEITEN) {
    n.kugel(w.kopf, f.akzent, [s * (kx + 0.012), -0.01, -0.01], [0.044, 0.074, 0.07], fein ? [6, 10] : [5, 8]);
    n.kugel(w.kopf, f.saum, [s * (kx + 0.04), -0.01, -0.01], [0.022, 0.036, 0.034], fein ? [4, 8] : [3, 6], { umriss: 0 });
  }
  w.auflage(f.saum, BAUCH, 0.013, 0);
  const vorn = (t: number): number => w.rumpfradius(t) * bau.tiefe;
  for (const t of [0.36, 0.56]) n.kugel(w.rumpf[t < 0.5 ? 1 : 2]!, f.haar, [0, t * bau.rumpf, vorn(t) + 0.009], [0.016, 0.016, 0.008], [4, 8], { umriss: 0 });
  // Fliege
  const y = bau.rumpf * 0.86, z = vorn(0.86) + 0.026, brust = w.rumpf[3]!;
  for (const s of SEITEN) n.kugel(brust, f.akzent, [s * 0.043, y, z - 0.006], [0.044, 0.036, 0.016], fein ? [5, 8] : [4, 7], { form: (p) => { p.y *= 0.55 + 0.75 * Math.max(0, (p.x * s) / 0.044 + 0.35); } });
  n.kugel(brust, f.akzent, [0, y, z + 0.004], [0.018, 0.02, 0.016], [5, 7]);
  // Frackschöße
  const c = farbton(f.oben), r0 = w.rumpfradius(0), schoesse = n.neuerKnochen();
  const zeilen = [[0.34, w.rumpfradius(0.34) + 0.004, 0.052], [0.18, w.rumpfradius(0.18) + 0.013, 0.062], [0, r0 + 0.034, 0.06], [-0.16, r0 + 0.046, 0.044], [-0.27, r0 + 0.056, 0.02]] as const;
  for (const s of SEITEN) {
    const punkt = (t: number, r: number, halb: number, q: number, ab: number): Vector3 => { const a = Math.PI - s * 0.33 + (q * halb) / r; return new Vector3(Math.sin(a) * (r + ab), t * bau.rumpf, Math.cos(a) * (r + ab) * bau.tiefe); };
    n.ringe(zeilen.map(([t, r, halb]) => [[-1, 0], [0, 0.006], [1, 0], [1, -0.018], [-1, -0.018]].map(([q, ab]) => punkt(t, r, halb, q!, ab!))), {
      farbe: () => c, umriss: 0.8, gewicht: (ring) => (ring === 0 ? [[w.rumpf[1]!, 1]] : ring === 1 ? [[w.rumpf[0]!, 0.5], [w.rumpf[1]!, 0.5]] : [[schoesse, 1]]),
    }, punkt(0.36, zeilen[0][1] - 0.012, 0, 0, 0), punkt(-0.34, r0 + 0.058, 0, 0, -0.006));
    n.kugel(w.rumpf[1]!, f.akzent, [Math.sin(Math.PI - s * 0.33) * (zeilen[0][1] + 0.01), 0.35 * bau.rumpf, Math.cos(Math.PI - s * 0.33) * (zeilen[0][1] + 0.01) * bau.tiefe], [0.017, 0.017, 0.012], [3, 7], { umriss: 0.5 });
  }
  const wippe = schopf(w, f.haar);
  return (s) => {
    wippe(s);
    // Die Frackschöße wippen mit und legen sich nach hinten hoch, wo sie sonst im Boden steckten.
    const fuss = w.rumpforte[0]!, dreh = w.rumpfdreh[0]!, tief = SCHOESSE.tief - SCHOESSE.y, hinten = SCHOESSE.hinten - SCHOESSE.z;
    v2.copy(HOCH).applyQuaternion(q2.copy(dreh).invert());
    const ueber = (a: number): boolean => fuss.y + v2.y * (SCHOESSE.y + tief * Math.cos(a) - hinten * Math.sin(a)) + v2.z * (SCHOESSE.z + tief * Math.sin(a) + hinten * Math.cos(a)) > 0.015;
    let a = klemme(-s.weg.y * 6 - s.weg.z * 4, -0.1, 0.5);
    for (let i = 1; i <= 20 && !ueber(a); i++) a += 0.12;
    q1.setFromAxisAngle(QUER, a);
    v3.set(0, SCHOESSE.y, SCHOESSE.z);
    v1.copy(v3).sub(v4.copy(v3).applyQuaternion(q1)).applyQuaternion(dreh).add(fuss);
    w.setze(schoesse, v1, q1.premultiply(dreh));
  };
}

// ---------------------------------------------------------------- Astronaut

/** Die Glaskuppel im Raum des Kopfes, und der Halsring darunter: Halbmesser und Höhe unter der Kopfmitte. */
const HELM = { radius: 0.252, ring: 0.238, oben: -0.086, unten: -0.18 } as const;

/** Halsring mit Lampe, Ventil und Antenne; Schalttafel auf der Brust, hinten die Lüftung. */
function astronaut(w: Werkbank): (s: Schwung) => void {
  const { netz: n, bau, fein } = w, f = bau.farben, { ring: R, oben, unten } = HELM, mitte = (oben + unten) / 2;
  haube(w, '#30376b');
  schnabel(w, KLUFTEN.astronaut.schnabel);
  // Der Ring dreht sich nur halb mit dem Kopf: So passt er zu ihm und zu den Schultern.
  const halsring = n.neuerKnochen(), um = fein ? 22 : 16, weiss = farbton(f.oben), streif = farbton(f.akzent), zeilen: readonly (readonly [r: number, y: number, bunt: boolean])[] = [
    [R - 0.045, oben - 0.01, true], [R - 0.012, oben + 0.004, true], [R - 0.002, oben - 0.014, true], [R - 0.002, oben - 0.014, false], [R + 0.008, oben - 0.032, false],
    [R + 0.008, unten + 0.032, false], [R - 0.004, unten + 0.014, false], [R - 0.004, unten + 0.014, true], [R - 0.012, unten - 0.004, true], [R - 0.08, unten, true],
  ];
  n.ringe(zeilen.map(([r, y]) => Array.from({ length: um }, (_, j) => { const a = (j / um) * Math.PI * 2; return new Vector3(Math.sin(a) * r, y, Math.cos(a) * r); })), { farbe: (i) => (zeilen[i]![2] ? streif : weiss), gewicht: () => [[halsring, 1]], umriss: 1 });
  const amRing = (a0: number, ab: number): Flaeche => ({ ort: (a, b) => new Vector3(Math.sin(a0 + a / R) * (R + ab), mitte + b, Math.cos(a0 + a / R) * (R + ab)), gewicht: () => [[halsring, 1]] });
  fleck(w, amRing(0.12, 0.011), f.saum, () => 0.017, [1, 8]);
  fleck(w, amRing(0.12, 0.0125), TINTE, () => 0.008, [1, 6]);
  // Die Lampe sitzt an seiner rechten Schläfe.
  const l = -1.02, kasten = (x: number, y: number, z: number): [number, number, number] => [Math.sin(l) * (R + z) + Math.cos(l) * x, mitte + 0.012 + y, Math.cos(l) * (R + z) - Math.sin(l) * x];
  n.kugel(halsring, f.saum, kasten(0, 0, 0.02), [0.032, 0.036, 0.034], [4, 6]);
  n.kugel(halsring, '#ffe9a0', kasten(0.012, 0, 0.044), [0.022, 0.026, 0.018], [4, 6], { umriss: 0 });

  // Weiß vorn und hinten, an den Seiten grau.
  for (const s of SEITEN) n.auftrag(amRumpf(w, 0, 0, 0.009), [6, 3], (u, v) => { const t = mische(-0.1, 0.86, u), a = mische(0.98 - 0.26 * Math.sin(u * Math.PI), 2.12, v) * s; return [a * w.rumpfradius(t), t * bau.rumpf]; }, () => f.saum);
  // Schalttafel
  tafel(w, amRumpf(w, 0.36, 0, 0.007), 0.176, 0.112, '#c3c8d1', [2, 3]);
  for (const [i, bunt] of ['#e23b3b', '#ffc928', '#3a7ee0'].entries()) { const p = w.rumpfpunkt(0.44, (i - 1) * 0.24, 0.008); n.kugel(w.rumpf[1]!, bunt, [p.x, p.y, p.z], [0.018, 0.018, 0.012], [4, 8], { umriss: 0 }); }
  for (const t of [0.31, 0.24]) tafel(w, amRumpf(w, t, 0, 0.0095), 0.09, 0.013, '#5b6070', [1, 2]);
  // Ein kleiner Pinguin als Abzeichen
  const zeichen = [amRumpf(w, 0.68, 0.62, 0.007), amRumpf(w, 0.665, 0.62, 0.0085)] as const;
  fleck(w, zeichen[0], '#30376b', () => 0.026, [1, 9]);
  fleck(w, zeichen[1], WEISS, () => 0.016, [1, 8]);
  // Hinten Lüftung und Reißverschluss
  tafel(w, amRumpf(w, 0.34, Math.PI, 0.007), 0.13, 0.1, '#c3c8d1', [2, 2]);
  tafel(w, amRumpf(w, 0.34, Math.PI, 0.0095), 0.08, 0.075, (i) => (i % 2 ? null : '#5b6070'), [5, 1]);
  tafel(w, amRumpf(w, 0.68, Math.PI, 0.007), 0.016, 0.14, '#8b929f', [3, 1]);

  // Antenne mit Kugel, hinten am Ring
  const antenne = n.neuerKnochen();
  n.kugel(antenne, f.saum, [0, 0.07, 0], [0.009, 0.075, 0.009], [4, 5]);
  n.kugel(antenne, f.akzent, [0, 0.155, 0], [0.028, 0.028, 0.028], fein ? [6, 8] : [5, 7]);
  return ({ weg, eng }) => {
    q1.slerpQuaternions(w.brustdreh, w.kopfdreh, 0.55);
    w.setze(halsring, w.kopfmitte, q1, 1 - 0.12 * eng, 1, 1);
    v1.set(-0.075, unten + 0.05, -R + 0.004).applyQuaternion(q1).add(w.kopfmitte);
    q2.setFromUnitVectors(HOCH, v2.set(weg.x * 2 - 0.02, 0.13 + weg.y, weg.z * 2 - 0.045).normalize()).premultiply(q1);
    // Wo es eng ist, schiebt er sie zusammen; liegt er auf dem Rücken, tut es der Boden.
    const steigt = v2.copy(HOCH).applyQuaternion(q2).y * 0.183;
    w.setze(antenne, v1, q2, 1, Math.min(1 - 0.75 * eng, steigt < 0 ? klemme((v1.y - 0.03) / -steigt, 0.05, 1) : 1), 1);
  };
}

// ---------------------------------------------------------------- Rennfahrer

const KARO = (i: number, j: number): string | null => ((i + j) % 2 ? TINTE : null);

/** Roter Anzug mit weißen Streifen, Stern auf der Brust, Rennbrille auf der Haube, karierte Flossenspitzen. */
function rennfahrer(w: Werkbank): (s: Schwung) => void {
  const { netz: n, bau } = w, f = bau.farben, brust = 0.66;
  haube(w, f.oben);
  schnabel(w, KLUFTEN.rennfahrer.schnabel);
  const band = brille(w, { rahmen: '#b3121f', glas: '#58b7ee', band: '#b3121f', ab: 1.1 });
  for (const s of SEITEN) n.auftrag(band, [2, 5], (u, v) => [s * mische(0.78, 1.5, v), (u - 0.5) * 0.034], (i, j) => KARO(i, j) ?? WEISS);
  // Der Streifen läuft von der Stirn über den Scheitel bis in den Nacken.
  n.auftrag(amKopf(w, 0, 1, 0.001, 1.07), [10, 1], (u, v) => [(v - 0.5) * 0.3, mische(-0.5, 1.92, u)], () => f.saum);
  // Bauch
  fleck(w, amRumpf(w, 0.14, 0, 0.007), f.saum, (a) => 1 / (Math.abs(Math.cos(a) / 0.148) ** 2.4 + Math.abs(Math.sin(a) / 0.112) ** 2.4) ** (1 / 2.4), [3, 18]);
  // Weiße Scheibe mit Stern
  fleck(w, amRumpf(w, brust, 0, 0.007), WEISS, () => 0.05, [1, 14]);
  fleck(w, amRumpf(w, brust, 0, 0.0095), f.akzent, (a) => (Math.round(((a - Math.PI / 2) / Math.PI) * 5) % 2 ? 0.017 : 0.04), [1, 10]);
  // Zwei Streifen an jeder Seite, hinten noch einmal zwei
  for (const s of SEITEN) for (const [a, breit] of [[1.02, 0.026], [1.27, 0.014], [2.2, 0.026], [2.48, 0.014]] as const) n.auftrag(amRumpf(w, 0, s * a, 0.007), [6, 1], (u, v) => [(v - 0.5) * breit, mische(-0.14, 0.95, u) * bau.rumpf], () => f.saum);
  n.auftrag(amRumpf(w, 0, Math.PI, 0.007), [9, 3], (u, v) => [(v - 0.5) * 0.066, mische(0.28, 0.94, u) * bau.rumpf], (i, j) => KARO(i, j) ?? WEISS);
  for (const s of ['L', 'R'] as const) n.auftrag(anFlosse(w, s), [4, 8], (u, v) => [v * Math.PI * 2, mische(0.72, 1.2, u)], KARO);
  return () => undefined;
}

// ---------------------------------------------------------------- Pilot

/** Lederkappe mit Ohrenklappen, Fliegerbrille darauf, weißer Schal mit Knoten und zwei Enden, die im Fahrtwind wehen. */
function pilot(w: Werkbank): (s: Schwung) => void {
  const { netz: n, bau, fein } = w, f = bau.farben, [kx, ky] = bau.kopf, naht = '#6b3517', achse = new Vector3(0, 1, -0.3).normalize();
  haube(w, f.haar, [0.86, 0.4], fein ? [6, 24] : [5, 18], 0.075);
  schnabel(w, KLUFTEN.pilot.schnabel);
  w.auflage(f.saum, BAUCH, 0.013, 0);
  // Vorn über den Augen, an den Ohren tiefer, hinten bis in den Nacken
  const rand = (a: number): number => 1.6 - 0.36 * Math.cos(a) - 0.05 * Math.cos(2 * a);
  n.schale(w.kopf, f.akzent, bau.kopf, achse, rand, fein ? [6, 18] : [4, 14], 0.12);
  const x = QUER, z = new Vector3().crossVectors(x, achse), r = new Vector3(...bau.kopf);
  const saum: Flaeche = { ort: (a, b) => { const weit = rand(a) + b; return new Vector3().addScaledVector(achse, Math.cos(weit)).addScaledVector(x, Math.sin(weit) * Math.sin(a)).addScaledVector(z, Math.sin(weit) * Math.cos(a)).multiply(r).multiplyScalar(1.13); }, gewicht: () => [[w.kopf, 1]] };
  n.auftrag(saum, [1, 12], (u, v) => [mische(-1.5, 1.5, v), mische(-0.13, -0.03, u)], () => naht);
  n.auftrag(amKopf(w, 0, 1, 0.001, 1.128), [7, 1], (u, v) => [(v - 0.5) * 0.09, mische(-0.4, 1.6, u)], () => naht);
  brille(w, { rahmen: '#c79a45', glas: '#7d95ad', band: naht, ab: 1.15 });
  for (const s of SEITEN) {
    n.kugel(w.kopf, f.akzent, [s * (kx + 0.018), -ky * 0.42, 0], [0.024, 0.088, 0.062], fein ? [6, 9] : [5, 8], { form: (p) => { p.x += s * (0.012 - p.y * 0.12); p.z *= 1 - p.y * 2.2; } });
    n.kugel(w.kopf, GOLD, [s * (kx + 0.052), -ky * 0.72, 0.006], [0.009, 0.014, 0.014], [3, 6], { umriss: 0 });
  }
  // Schal
  const brust = w.rumpf[3]!, y = bau.rumpf * 0.95, hals = w.rumpfradius(0.93), ton = '#e6ddca', enden = n.neuerKnochen(), vorn = hals * bau.tiefe + 0.048;
  w.wulst(brust, ton, (a, p) => { p.set(Math.sin(a) * (hals + 0.012), y - Math.cos(a) * 0.022, Math.cos(a) * (hals * bau.tiefe + 0.014)); }, HOCH, 0.036, 0.032, undefined, fein ? [18, 6] : [14, 5]);
  n.kugel(brust, ton, [0.012, y - 0.036, vorn], [0.034, 0.031, 0.026], fein ? [6, 9] : [5, 7]);
  // Die Enden sind am Knoten befestigt und stehen in seinen Maßen.
  for (const s of SEITEN) n.kugel(enden, ton, [s * 0.036, -0.058, 0], [0.032, 0.066, 0.014], fein ? [6, 8] : [5, 6], { form: (p) => { p.x = p.x * (0.8 - p.y * 7) - s * p.y * 0.4; if (p.y < -0.05) p.y = -0.06; } });
  return ({ weg }) => {
    const oben = w.rumpforte[3]!;
    v1.set(0.012, y - bau.rumpf - 0.044, vorn + 0.006).applyQuaternion(w.rumpfdreh[3]!).add(oben);
    // Sie liegen auf dem Bauch und schwingen von dort nur nach vorn und zur Seite.
    q1.setFromAxisAngle(QUER, -klemme(0.36 + weg.z * 6 - weg.y * 5, 0.32, 1.1)).premultiply(q2.setFromAxisAngle(VORN, klemme(weg.x * 7, -0.45, 0.45))).premultiply(w.rumpfdreh[3]!);
    w.setze(enden, v1, q1);
  };
}

// ---------------------------------------------------------------- Kuh

/** Kein weiterer Kopf: Es ist ein Pinguin im Kuhfell, mit Flecken, Hörnern, Ohren, Schnauze und einer Glocke, die mitschwingt. */
function kuh(w: Werkbank): (s: Schwung) => void {
  const { netz: n, bau, fein } = w, f = bau.farben, [kx, ky, kz] = bau.kopf, rosa = f.hautDunkel;
  /** Ein Umriss, wie ihn kein Zirkel zieht. */
  const wolkig = (gross: number, breit: number, p1: number, p2: number) => (a: number): number => gross * Math.hypot(Math.cos(a) * breit, Math.sin(a)) * (1 + 0.16 * Math.sin(2 * a + p1) + 0.12 * Math.sin(3 * a + p2));
  // Einer um das linke Auge, zwei oben, zwei hinten
  for (const [x, y, z, gross, breit, p1, p2] of [[0.52, 0.12, 0.84, 0.5, 1.02, 0.4, 2.2], [-0.5, 0.82, 0.3, 0.36, 1.1, 1.2, 0.2], [-0.62, 0.02, -0.8, 0.5, 0.9, 2, 1], [0.42, 0.72, -0.62, 0.34, 1.2, 0, 1.8], [0.35, -0.55, -0.72, 0.26, 1.2, 1, 0]] as const) fleck(w, amKopf(w, x, y, z, 1.012), f.haar, wolkig(gross, breit, p1, p2), fein ? [3, 14] : [3, 12]);

  // Schnauze: oben fest, die Unterlippe klappt auf.
  const y = -0.34 * ky, z = 0.92 * kz;
  n.kugel(w.kopf, rosa, [0, y + 0.012, z + 0.008], [0.082, 0.05, 0.052], fein ? [7, 12] : [5, 9]);
  for (const s of SEITEN) n.kugel(w.kopf, '#a8566b', [s * 0.03, y + 0.022, z + 0.05], [0.011, 0.014, 0.01], [3, 6], { umriss: 0 });
  n.kugel(w.mundOffen, '#dd8497', [0, -0.052, -0.006], [0.056, 0.026, 0.042], fein ? [5, 9] : [4, 8]);

  // Hörner, nach innen gebogen
  const horn = farbton(f.akzent), spitze = farbton('#fff0bd');
  for (const s of SEITEN) {
    const fuss = new Vector3(s * 0.56 * kx, 0.8 * ky, 0.06 * kz);
    const reihen = [[0, 0.036], [0.042, 0.034], [0.082, 0.026], [0.108, 0.014]] as const;
    const punkt = (h: number, r: number, a: number): Vector3 => new Vector3(fuss.x + s * (h * 0.62 - h * h * 5.2) + Math.cos(a) * r, fuss.y + h, fuss.z + h * 0.12 + Math.sin(a) * r);
    n.ringe(reihen.map(([h, r]) => Array.from({ length: fein ? 8 : 6 }, (_, j) => punkt(h, r, (j / (fein ? 8 : 6)) * Math.PI * 2))), { farbe: (i) => (i < 2 ? horn : spitze), gewicht: () => [[w.kopf, 1]], umriss: 1 }, undefined, punkt(0.116, 0, 0));
  }
  // Ohren: je ein Knochen an der Wurzel, das Ohr liegt darin entlang +x (links) und -x (rechts).
  const ohren = SEITEN.map((s) => {
    const k = n.neuerKnochen(), blatt = (p: Vector3): void => { p.y *= 1 + 0.35 * (p.x * s) / 0.085; };
    n.kugel(k, f.haut, [s * 0.078, 0, 0], [0.09, 0.05, 0.02], fein ? [6, 9] : [5, 8], { form: blatt });
    n.kugel(k, rosa, [s * 0.082, -0.006, 0.012], [0.062, 0.032, 0.013], fein ? [5, 8] : [4, 7], { umriss: 0, form: blatt });
    n.kugel(k, f.haar, [s * 0.132, 0.028, 0.006], [0.036, 0.032, 0.02], [4, 7], { umriss: 0 });
    return k;
  });

  // Fell
  w.auflage(f.saum, [[-0.2, 0, 0.05], [-0.13, 0, 0.1], [0, 0, 0.135], [0.2, 0, 0.145], [0.42, 0, 0.135], [0.62, 0, 0.105], [0.78, 0, 0.06]], 0.01, 0);
  for (const [t, a, gross, breit, p1, p2] of [[0.62, Math.PI + 0.35, 0.085, 0.9, 0.5, 1], [0.16, Math.PI - 0.62, 0.1, 1.15, 1.6, 0], [0.12, Math.PI + 1.15, 0.075, 1, 0, 2], [0.42, 1.35, 0.07, 0.8, 2.4, 1], [0.02, 1.2, 0.045, 1.2, 0.4, 0], [0.5, -1.25, 0.06, 0.8, 1, 2]] as const) fleck(w, amRumpf(w, t, a, 0.007), f.haar, wolkig(gross, breit, p1, p2), [2, 11]);
  // Auf jeder Seite der Flosse einer
  for (const s of ['L', 'R'] as const) for (const [a, t] of [[Math.PI / 2, 0.62], [-Math.PI / 2, 0.42]] as const) { const f0 = anFlosse(w, s, 0.0035); fleck(w, { ort: (u, v) => f0.ort(a + u, t + v * 0.2), gewicht: (u, v) => f0.gewicht(a + u, t + v * 0.2) }, f.haar, wolkig(0.95, 1, a, t), [2, 9]); }

  // Halsband mit Glocke
  const hals = w.rumpfradius(0.9), hoch = bau.rumpf * 0.9, vorn = hals * bau.tiefe, glocke = n.neuerKnochen(), gold = farbton(GOLD);
  w.wulst(w.rumpf[3]!, '#a34a35', (a, p) => { p.set(Math.sin(a) * (hals + 0.006), hoch - Math.cos(a) * 0.012, Math.cos(a) * (vorn + 0.008)); }, HOCH, 0.017, 0.014, undefined, fein ? [18, 5] : [14, 4]);
  const um = fein ? 10 : 8;
  n.ringe([[0.014, 0.004], [0.026, -0.008], [0.031, -0.038], [0.043, -0.058], [0.04, -0.066]].map(([r, h]) => Array.from({ length: um }, (_, j) => new Vector3(Math.sin((j / um) * Math.PI * 2) * r!, h!, Math.cos((j / um) * Math.PI * 2) * r!))), { farbe: () => gold, gewicht: () => [[glocke, 1]], umriss: 1 }, new Vector3(0, 0.008, 0), new Vector3(0, -0.05, 0));
  n.kugel(glocke, '#8a5a1e', [0, -0.068, 0], [0.013, 0.013, 0.013], [4, 6], { umriss: 0 });

  return ({ weg, eng }) => {
    ohren.forEach((k, i) => {
      const s = SEITEN[i]!, frei = (a: number): boolean => { v2.set(s * (0.9 * kx + Math.cos(a) * 0.17), 0.3 * ky + Math.sin(a) * 0.17, -0.1 * kz).applyQuaternion(w.kopfdreh); return v2.y + w.kopfmitte.y > 0.05; };
      // Sie hängen etwas, wippen gegen die Bewegung, legen sich im Türspalt an und weichen dem Boden aus.
      let a = klemme(-0.12 - weg.y * 9, -0.6, 0.5) - 1.1 * eng;
      for (let j = 1; j <= 10 && !frei(a); j++) if (frei(a + j * 0.14)) a += j * 0.14; else if (frei(a - j * 0.14)) a -= j * 0.14;
      q1.setFromAxisAngle(VORN, s * a).multiply(q2.setFromAxisAngle(HOCH, s * klemme(0.25 - weg.z * 6, -0.1, 0.7)));
      w.setzeAmKopf(k, v1.set(s * 0.9 * kx, 0.3 * ky, -0.1 * kz), q1, 1, 1);
    });
    v1.set(0, hoch - bau.rumpf - 0.022, vorn + 0.036).applyQuaternion(w.rumpfdreh[3]!).add(w.rumpforte[3]!);
    q1.setFromAxisAngle(QUER, -klemme(weg.z * 9 - weg.y * 6, -0.12, 0.8)).premultiply(q2.setFromAxisAngle(VORN, klemme(weg.x * 11, -0.6, 0.6))).premultiply(w.rumpfdreh[3]!);
    w.setze(glocke, v1, q1);
  };
}

// ---------------------------------------------------------------- Ritter

/** Der Umhang: Ab `hoch` (Anteil des Rumpfs) hängt er frei, `luft` weit vom Rücken weg, und dort endet er. */
const UMHANG = { hoch: 0.62, tief: -0.12, luft: 0.036 } as const;

/** Silberne Rüstung mit Wappen, Schulterstücke, Helm mit hochgeklapptem Visier, blauer Federbusch und ein kurzer Umhang. */
function ritter(w: Werkbank): (s: Schwung) => void {
  const { netz: n, bau, fein } = w, f = bau.farben, [kx, ky, kz] = bau.kopf, silber = f.saum, hell = '#cfdaed', dunkel = '#8f97a8', r = new Vector3(kx, ky, kz);
  haube(w, f.haar, [0.8, 0.4], fein ? [5, 22] : [4, 18], 0.08);
  schnabel(w, KLUFTEN.ritter.schnabel);
  // Helm: Er lässt vom Schwarz rund ums Gesicht einen Rand stehen.
  n.schale(w.kopf, hell, bau.kopf, new Vector3(0, 0.35, -1), (a) => 1.78 + 0.1 * Math.cos(a) + 0.12 * Math.cos(2 * a), fein ? [6, 20] : [4, 15], 0.13);
  // Das Visier steht wie ein Schirm über der Stirn, in der Mitte läuft es spitz zu.
  const visier = (a: number, h: number, aus: number): Vector3 => {
    const weit = 1 - Math.abs(a) / 1.32, hoch = mische(0.4 - 0.13 * Math.max(0, 1 - Math.abs(a) * 1.6) - 0.1 * (1 - weit), 1 - 0.22 * (1 - weit), h), ab = mische(1.2, 1.3 + 0.05 * Math.max(0, weit), h) + aus;
    return new Vector3(Math.sin(a) * Math.cos(hoch), Math.sin(hoch), Math.cos(a) * Math.cos(hoch)).multiply(r).multiplyScalar(ab);
  };
  const teile = fein ? 12 : 8, c = farbton(hell);
  n.ringe(Array.from({ length: teile + 1 }, (_, i) => { const a = mische(-1.32, 1.32, i / teile); return [visier(a, 0, -0.07), visier(a, 0, 0), visier(a, 1, 0), visier(a, 1, -0.07)]; }), { farbe: () => c, gewicht: () => [[w.kopf, 1]], umriss: 1 }, visier(-1.36, 0.5, -0.1), visier(1.36, 0.5, -0.1));
  for (const a of [-0.86, -0.54, -0.22, 0.22, 0.54, 0.86]) n.auftrag({ ort: (x, y) => visier(x, y, 0.012), gewicht: () => [[w.kopf, 1]] }, [1, 1], (u, v) => [a + (v - 0.5) * 0.17, mische(0.32, 0.82, u)], () => TINTE);
  for (const s of SEITEN) {
    n.kugel(w.kopf, hell, [s * kx * 1.12, ky * 0.12, kz * 0.12], [0.02, 0.05, 0.05], fein ? [5, 9] : [4, 8]);
    n.kugel(w.kopf, dunkel, [s * (kx * 1.12 + 0.014), ky * 0.12, kz * 0.12], [0.012, 0.024, 0.024], [3, 7], { umriss: 0 });
  }
  // Federbusch in einer Tülle
  n.kugel(w.kopf, GOLD, [0, ky * 1.16, -0.02], [0.036, 0.024, 0.036], [4, 8]);
  const busch = n.schlauch({ gelenke: GLIEDER + 1, laenge: 0.34, ringe: fein ? 7 : 6, spalten: fein ? 9 : 7, radius: (t) => mische(0.03, 0.074, Math.sin(Math.min(1, t * 1.9) * (Math.PI / 2))) * (t > 0.55 ? 1 - 0.72 * ((t - 0.55) / 0.45) ** 1.4 : 1), farben: [{ farbe: f.akzent, bis: 1 }] });

  // Brustpanzer: Kante in der Mitte, Wappen, unten ein Kranz aus Platten
  const schild = amRumpf(w, 0.6, 0, 0.012), form = [[-0.078, 0.004], [-0.05, 0.036], [-0.015, 0.056], [0.03, 0.062], [0.058, 0.056], [0.066, 0.004]] as const;
  wappen(w, schild, GOLD, form, 1.12);
  wappen(w, amRumpf(w, 0.6, 0, 0.0145), f.akzent, form, 0.88);
  wappen(w, amRumpf(w, 0.6, 0, 0.017), GOLD, [[0.044, 0.001], [0.026, 0.013], [0.004, 0.03], [-0.012, 0.031], [-0.022, 0.02], [-0.024, 0.005], [-0.036, 0.006], [-0.044, 0.018]], 0.98);
  for (const a of [0, 0.86, -0.86, 1.72, -1.72, 2.58, -2.58]) w.auflage(hell, [[0.33, a, 0.078, 0.014], [0.2, a, 0.082, 0.022], [0.06, a, 0.07, 0.034]], 0.02, 0.8);
  for (const a of [0.43, -0.43, 1.29, -1.29]) { const p = w.rumpfpunkt(0.27, a, 0.02); n.kugel(w.rumpf[1]!, GOLD, [p.x, p.y, p.z], [0.013, 0.013, 0.011], [3, 6], { umriss: 0 }); }
  // Schulterstücke: Sie hängen am Arm und gehen mit, wenn er greift.
  for (const s of ['L', 'R'] as const) {
    const k = w.arme[s][0]!, m = s === 'L' ? 1 : -1;
    n.kugel(k, hell, [0, 0.026, 0], [0.08, 0.068, 0.06], fein ? [7, 11] : [5, 8]);
    const p = w.rumpfpunkt(0.84, m * 0.72, 0.022);
    n.kugel(w.rumpf[3]!, GOLD, [p.x, p.y, p.z], [0.024, 0.024, 0.018], fein ? [5, 8] : [4, 7]);
  }

  // Umhang: oben fest am Rücken, unten an einem Scharnier
  const umhang = n.neuerKnochen(new Matrix4().makeTranslation(0, (-2 / 3) * bau.rumpf, 0)), blau = farbton(f.akzent), aussen = fein ? 11 : 9, innen = 5;
  n.knochen[umhang]!.name = 'umhang';
  const reihen: readonly (readonly [t: number, ab: number, halb: number, falten: number])[] = [[0.98, 0.016, 1.3, 0], [0.84, 0.026, 1.3, 0], [UMHANG.hoch, UMHANG.luft, 1.22, 0.2], [0.4, UMHANG.luft + 0.008, 1.2, 0.6], [0.16, UMHANG.luft + 0.014, 1.2, 1], [UMHANG.tief, UMHANG.luft + 0.026, 1.24, 1.3]];
  const stoff = ([t, ab, halb, falten]: readonly [number, number, number, number], q: number, dick: number): Vector3 => {
    // Unter dem Becken wird der Leib wieder schmaler, der Umhang nicht.
    const p = w.rumpfpunkt(Math.max(0.12, t), Math.PI + q * halb, ab + dick + falten * 0.007 * Math.cos(q * Math.PI * 3));
    p.y = t * bau.rumpf + (t === UMHANG.tief ? 0.014 * Math.cos(q * Math.PI * 3) : 0);
    return p;
  };
  const quer = [...Array.from({ length: aussen }, (_, j) => [mische(-1, 1, j / (aussen - 1)), 0] as const), ...Array.from({ length: innen }, (_, j) => [mische(0.98, -0.98, j / (innen - 1)), -0.012] as const)];
  n.ringe([...reihen.map((z) => quer.map(([q, dick]) => stoff(z, q, dick))), quer.map(([q]) => stoff(reihen.at(-1)!, q, -0.004))], {
    farbe: () => blau, umriss: 0.9, gewicht: (ring) => { const [t] = reihen[Math.min(ring, reihen.length - 1)]!; return t > UMHANG.hoch ? w.rumpfgewicht(t) : t === UMHANG.hoch ? [[w.rumpf[2]!, 0.5], [umhang, 0.5]] : [[umhang, 1]]; },
  });

  const achse = new Vector3(0, (UMHANG.hoch - 2 / 3) * bau.rumpf, -(w.rumpfradius(UMHANG.hoch) * bau.tiefe + UMHANG.luft)), punkte = [2, 4, 5].flatMap((i) => [-1, 0, 1].map((q) => { const p = stoff(reihen[i]!, q, 0); p.y -= (2 / 3) * bau.rumpf; return p.sub(achse); }));
  return ({ weg, eng }) => {
    // Der Busch steht auf dem Helm und fällt nach hinten.
    const raus = (v: Vector3): Vector3 => v.applyQuaternion(w.kopfdreh).add(w.kopfmitte);
    raus(v3.set(0, ky * 1.14, -0.02));
    raus(v4.set(weg.x * 0.4, ky * 1.14 + 0.24 + weg.y * 0.3, -0.05 + weg.z * 0.4));
    raus(v5.set(weg.x, ky * 1.14 + 0.02 + weg.y, -0.25 + weg.z));
    v4.y = Math.max(v4.y, 0.09);
    v5.y = Math.max(v5.y, 0.05);
    w.lege(busch, v3, v4, v5, 0.34);

    // Der Umhang schwingt nur nach außen. Biegt sich der Rücken durch, muss er mindestens so weit mit; beugt er sich vor, liegt er auf.
    const dreh = w.rumpfdreh[2]!, ort = w.rumpforte[2]!;
    q1.copy(dreh).invert().multiply(w.rumpfdreh[0]!);
    const buckel = 2 * Math.atan2(q1.x, q1.w), ruhe = buckel > 0 ? buckel * 1.1 : buckel * 0.55;
    v2.copy(HOCH).applyQuaternion(q2.copy(dreh).invert());
    /** Wie hoch der tiefste Punkt über dem Boden ist, wenn er um `a` ausschwingt. */
    const tief = (a: number): number => {
      let y = Infinity;
      for (const p of punkte) { v1.copy(p).applyAxisAngle(QUER, a).add(achse); y = Math.min(y, ort.y + v1.dot(v2)); }
      return y;
    };
    let a = ruhe + klemme(-weg.y * 4 - weg.z * 3 + 0.06, 0, 0.75) * (1 - eng);
    if (tief(a) < 0.02) for (let i = 1; i <= 12; i++) if (tief(a + i * 0.12) > 0.02) { a += i * 0.12; break; }
    // Liegt er darauf, drückt der Boden ihn an den Rücken.
    const hebt = Math.max(0, 0.016 - tief(a));
    q1.setFromAxisAngle(QUER, a);
    v1.copy(achse).sub(v4.copy(achse).applyQuaternion(q1)).applyQuaternion(dreh).add(ort);
    v1.y += hebt;
    w.setze(umhang, v1, q1.premultiply(dreh));
  };
}

export const KLUFTEN: Record<Kluft, Kleidung> = {
  frack: { seitlich: 0.05, schnabel: 0.13, baue: frack },
  astronaut: {
    // Kürzer als bei den anderen, sonst stieße er ans Glas.
    seitlich: 0.05, schnabel: 0.086, huelle: { mitte: new Vector3(), radius: HELM.radius + 0.006 }, baue: astronaut,
    flosse: (f) => [{ farbe: f.oben, bis: 0.3 }, { farbe: f.akzent, bis: 0.42 }, { farbe: f.oben, bis: 1 }],
    glas: (fein) => baueKuppel(HELM.radius, (HELM.oben - 0.02) / HELM.radius, fein),
  },
  rennfahrer: {
    seitlich: 0.02, schnabel: 0.13, baue: rennfahrer,
    flosse: (f) => [{ farbe: f.oben, bis: 0.18 }, { farbe: f.saum, bis: 0.27 }, { farbe: f.oben, bis: 0.34 }, { farbe: f.saum, bis: 0.4 }, { farbe: f.oben, bis: 0.72 }, { farbe: f.saum, bis: 1 }],
  },
  pilot: { seitlich: 0.05, schnabel: 0.12, baue: pilot },
  kuh: { seitlich: 0.02, schnabel: 0.07, baue: kuh },
  ritter: {
    seitlich: 0.045, schnabel: 0.12, feder: [150, 7, 0.05, 0.13], baue: ritter,
    leib: (f) => [{ farbe: f.oben, bis: 0.26 }, { farbe: f.saum, bis: 1 }],
    flosse: (f) => [{ farbe: f.oben, bis: 0.36 }, { farbe: f.saum, bis: 0.62 }, { farbe: GOLD, bis: 0.7 }, { farbe: f.oben, bis: 1 }],
  },
};
