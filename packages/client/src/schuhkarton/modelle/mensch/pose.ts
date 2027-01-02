/**
 * Eine Haltung ist eine flache Reihe von Zahlen. Dadurch lassen sich alle Zustände mit derselben Rechnung
 * ineinander überblenden, auch mitten in einer Bewegung.
 *
 * Einheiten: Becken und Füße in Beinlängen, Hände in Armlängen ab der Schulter, Punkte am Kopf in
 * Kopfradien, Winkel in Bogenmaß. So passt eine Haltung auf alle drei Körper. +z ist vorn, +x der linke
 * Arm; `ell` hebt den Ellbogen (unter null hängt er durch), `auf` klappt die Hand hoch; bei Händen und Füßen zählt x nach außen, damit rechts und links dieselben Zahlen haben.
 */
const HAND = { x: 0.2, y: -0.93, z: 0.08, ell: 0, kopf: 0, kx: 0.3, ky: -0.3, kz: 1.15, raum: 0, rx: 0.5, ry: 1, rz: 0.8, finger: 0, daumen: 0, auf: 0 };
const FUSS = { x: 1, y: 0, z: 0, kipp: 0, dreh: 0.16, knie: 0 };

export const RUHE = {
  /** Ganze Figur, gedreht um die Hüfte. */
  wurzelX: 0, wurzelY: 0, wurzelZ: 0, kipp: 0, gier: 0, roll: 0,
  beckenX: 0, beckenY: 0.97, beckenZ: 0, beckenKipp: 0, beckenGier: 0, beckenRoll: 0,
  beuge: 0, brustGier: 0, neige: 0, stauch: 1,
  kopfNick: 0, kopfGier: 0, kopfRoll: 0,
  handLx: HAND.x, handLy: HAND.y, handLz: HAND.z, handLell: HAND.ell, handLkopf: HAND.kopf, handLkx: HAND.kx, handLky: HAND.ky, handLkz: HAND.kz,
  handLraum: HAND.raum, handLrx: HAND.rx, handLry: HAND.ry, handLrz: HAND.rz, handLfinger: HAND.finger, handLdaumen: HAND.daumen, handLauf: HAND.auf,
  handRx: HAND.x, handRy: HAND.y, handRz: HAND.z, handRell: HAND.ell, handRkopf: HAND.kopf, handRkx: HAND.kx, handRky: HAND.ky, handRkz: HAND.kz,
  handRraum: HAND.raum, handRrx: HAND.rx, handRry: HAND.ry, handRrz: HAND.rz, handRfinger: HAND.finger, handRdaumen: HAND.daumen, handRauf: HAND.auf,
  /** So viel länger als sonst darf ein Arm werden, als Anteil: Wer etwas festhält, das sich bewegt, ließe sonst mit den kürzesten Armen los. */
  reich: 0,
  fussLx: FUSS.x, fussLy: FUSS.y, fussLz: FUSS.z, fussLkipp: FUSS.kipp, fussLdreh: FUSS.dreh, fussLknie: FUSS.knie,
  fussRx: FUSS.x, fussRy: FUSS.y, fussRz: FUSS.z, fussRkipp: FUSS.kipp, fussRdreh: FUSS.dreh, fussRknie: FUSS.knie,
  /** Gesicht. auge 0 = zu; lid formt das geschlossene Auge: 1 = fröhlicher Bogen, −1 = schlafend. */
  auge: 1, lid: -0.5, blickX: 0, blickY: 0,
  /** braue: Höhe; zorn: 1 = innen unten (angestrengt), −1 = innen oben (besorgt). */
  braue: 0, zorn: 0,
  mundBreit: 1, mundBogen: 0.45, mundAuf: 0,
  /** Benommen (benommen.ts). sterne: 1 = alle fünf kreisen um den Kopf, darunter werden es weniger; schwindel: Spiralen statt Augen; flau: grüne Wangen, schiefer Mund. */
  sterne: 0, schwindel: 0, flau: 0,
  /** Unter Strom (netzhaltungen.ts): Haare und Fell stehen ab, und sie leuchtet lila. */
  strom: 0,
  /** Unter Wasser: Haare, Zipfel und Schwänze treiben nach oben und schwingen langsam nach, statt zu hängen. */
  treibt: 0,
};
export type Pose = typeof RUHE;
export type Feld = keyof Pose;
export type Seite = 'L' | 'R';

export const FELDER = Object.keys(RUHE) as Feld[];
export const neuePose = (): Pose => ({ ...RUHE });

type Handwerte = Partial<typeof HAND>;
type Fusswerte = Partial<typeof FUSS>;
const setze = (p: Pose, vor: string, w: Record<string, number | undefined>): void => {
  for (const k in w) if (w[k] !== undefined) (p as Record<string, number>)[vor + k] = w[k];
};
export const hand = (p: Pose, s: Seite, w: Handwerte): void => setze(p, `hand${s}`, w);
export const haende = (p: Pose, w: Handwerte): void => { hand(p, 'L', w); hand(p, 'R', w); };
export const fuss = (p: Pose, s: Seite, w: Fusswerte): void => setze(p, `fuss${s}`, w);
export const fuesse = (p: Pose, w: Fusswerte): void => { fuss(p, 'L', w); fuss(p, 'R', w); };
export const lege = (p: Pose, w: Partial<Pose>): void => { Object.assign(p, w); };

/**
 * Weicher Wechsel zwischen Zuständen: Beim Umschalten wird der Abstand zur neuen Haltung samt Schwung
 * gemerkt und klingt ab. Anders als beim Überblenden zweier Bewegungen bleibt so auch die Geschwindigkeit
 * stetig, und ein zweiter Wechsel mitten im ersten macht keinen Ruck.
 */
export class Uebergang {
  private readonly rest = {} as Record<Feld, number>;
  private readonly schwung = {} as Record<Feld, number>;
  private readonly tempo = {} as Record<Feld, number>;
  private readonly aus = neuePose();
  private haerte = 14;
  private wechselt = false;
  private erstes = true;

  constructor() { for (const f of FELDER) this.rest[f] = this.schwung[f] = this.tempo[f] = 0; }

  /** Ab dem nächsten Bild gilt eine neue Zielhaltung. */
  wechsle(haerte: number): void { this.haerte = haerte; this.wechselt = true; }

  rechne(ziel: Pose, dt: number): Pose {
    const { rest, schwung, tempo, aus, haerte: h } = this;
    const fall = Math.exp(-h * dt);
    for (const f of FELDER) {
      if (this.erstes) { aus[f] = ziel[f]; continue; }
      if (this.wechselt) {
        rest[f] = aus[f] - ziel[f];
        // Nach einer ganzen Rolle oder Drehung steht sie wieder wie vorher, sie muss sich nicht zurückdrehen.
        if ((f === 'kipp' || f === 'gier') && Math.abs(rest[f]) > Math.PI) { const ganze = 2 * Math.PI * Math.round(rest[f] / (2 * Math.PI)); rest[f] -= ganze; aus[f] -= ganze; }
        // Gedeckelt: Ein schneller Schlenker darf nicht über das Ziel hinausschießen.
        const grenze = Math.abs(rest[f]) * h + 0.4;
        schwung[f] = Math.max(-grenze, Math.min(grenze, tempo[f]));
      }
      const v = schwung[f] + h * rest[f];
      rest[f] = (rest[f] + v * dt) * fall;
      schwung[f] = v * fall - h * rest[f];
      const neu = ziel[f] + rest[f];
      if (dt > 0) tempo[f] = (neu - aus[f]) / dt;
      aus[f] = neu;
    }
    this.erstes = false;
    this.wechselt = false;
    return aus;
  }
}
