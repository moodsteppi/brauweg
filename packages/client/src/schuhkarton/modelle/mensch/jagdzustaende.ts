/**
 * Die Zustände der Fangjagd: springen, fallen, hochziehen, sich durch einen Spalt quetschen, kriechen, einen Ausgang
 * aufdrücken, im Glas sitzen und andere daraus befreien. Die Regeln dazu stehen im Kern; hier steht nur, wie es aussieht.
 *
 * Wer die Figur dabei bewegt, ist immer die Szene. Was hier von Hand gehalten wird (die Kante), richtet sich nach der
 * gemessenen Bewegung (`hoch`, `vor`) und bleibt deshalb im Raum stehen.
 */
import type { Koerperbau } from './figuren';
import { GANGARTEN } from './gang';
import { anstrengung, atem, laufen, type Lauf, type Zustandsart } from './grundhaltung';
import { fuesse, fuss, haende, hand, lege, type Pose, type Seite } from './pose';
import { klemme, mische, spur, stufe, welle } from './rechnen';

/** Hand an einen Punkt vor der Figur, in Metern; `x` zählt nach außen. */
const fasseAn = (p: Pose, s: Seite, bau: Koerperbau, x: number, y: number, z: number, mehr: { ell?: number; auf?: number; raum?: number } = {}): void =>
  hand(p, s, { raum: 1, rx: x / bau.bein, ry: y / bau.bein, rz: z / bau.bein, ...mehr });

/** Absprung und Steigen: erst lang gestreckt, dann werden die Knie angezogen. */
function springt(p: Pose, l: Lauf): void {
  const auf = stufe(0, 0.1, l.t), hocke = stufe(0.09, 0.27, l.t), aus = stufe(0.3, 0.6, l.t);
  lege(p, { beckenY: mische(0.9, 1.06, auf) - hocke * 0.06, kipp: 0.12 * auf - aus * 0.06 });
  p.stauch += auf * 0.1 - hocke * 0.07;
  p.beuge += mische(0.3, -0.05, auf) + hocke * 0.16;
  p.brustGier += hocke * 0.2;
  p.kopfNick -= 0.22 * auf;
  // Beide Arme reißen hoch; danach bleibt einer oben, der andere geht zur Seite. So liest man den Sprung auch von oben.
  hand(p, 'L', { x: mische(0.35, 0.3, auf), y: mische(-0.55, 0.86, auf), z: mische(-0.5, 0.3, auf), ell: 0.5 });
  hand(p, 'R', { x: mische(0.35, 0.3 + hocke * 0.4, auf), y: mische(-0.55, 0.82 - hocke * 0.35, auf), z: mische(-0.5, 0.25, auf), ell: 0.6 });
  fuss(p, 'L', { x: 1.05, y: hocke * 0.42, z: hocke * 0.36, kipp: mische(0.9, 0.15, hocke) * auf, dreh: 0.1, knie: 0.1 });
  fuss(p, 'R', { x: 1.05, y: hocke * 0.22, z: -hocke * 0.42 - 0.08 * auf, kipp: mische(0.9, 1.1, hocke) * auf, dreh: 0.1, knie: 0.1 });
  lege(p, { auge: 1.15, blickY: 0.5, braue: 0.7, zorn: 0.2, mundBreit: 0.8, mundBogen: 0.5, mundAuf: 0.42 });
}

/** Fallen: Die Arme rudern, je länger, desto wilder. */
function faellt(p: Pose, l: Lauf): void {
  const panik = stufe(0.1, 0.45, l.t), w = l.t * mische(1.5, 1.9, panik), a = welle(w), b = welle(w + 0.25);
  lege(p, { beckenY: 1, kipp: 0.16 + panik * 0.06, roll: a * 0.1 * panik });
  p.beuge += 0.1 + b * 0.08 * panik;
  p.brustGier += a * 0.24 * panik;
  p.kopfNick += 0.02;
  for (const [s, g] of [['L', 1], ['R', -1]] as const) {
    hand(p, s, { x: mische(0.75, 0.62, panik), y: mische(0.3, 0.3 + g * a * 0.55, panik), z: mische(0.1, g * b * 0.62, panik), ell: 0.8 });
    fuss(p, s, { x: 1.35, dreh: 0.2, knie: 0.2, kipp: mische(0.35, 0.3 - g * b * 0.4, panik), y: 0.2 - g * a * 0.16 * panik, z: g * mische(0.2, 0.46 * b, panik) });
  }
  lege(p, { auge: 1.35, blickY: -0.7, braue: 1, zorn: -0.8, mundBreit: 0.75, mundBogen: -0.1, mundAuf: 0.3 + panik * 0.5 });
}

/** So lange dauert das Hochziehen an einer Kante. */
export const ZIEHDAUER = 0.35;
/** Wie weit vor dem Ursprung die Kante beim Greifen liegt. */
export const KANTENABSTAND = 0.26;
/** Höhe der Kante über den Füßen, wenn die Szene kein Tempo mitgibt. */
const KANTENHOEHE = 0.7;

/**
 * Hochziehen. Die Hände bleiben auf der Kante liegen, während der Körper an ihnen vorbei nach oben kommt. Wie
 * hoch die Kante liegt, sagt das Tempo: Höhe geteilt durch `ZIEHDAUER`.
 */
function ziehtHoch(p: Pose, l: Lauf): void {
  const { bau } = l, B = bau.bein, u = klemme(l.t / ZIEHDAUER, 0, 1);
  const kante = Math.max(0, (l.tempo > 0 ? l.tempo * ZIEHDAUER : KANTENHOEHE) - l.hoch), vorn = KANTENABSTAND - l.vor;
  const drueber = spur(u, [0.15, 0], [0.55, 1], [1, 0.15]), knie = stufe(0.3, 0.62, u), los = stufe(0.78, 1, u);
  lege(p, { beckenY: mische(0.98, 0.8, stufe(0.4, 0.85, u)), beckenZ: -0.05 + drueber * 0.1 });
  p.beuge += drueber * 0.75;
  p.stauch += (1 - stufe(0, 0.4, u)) * 0.07;
  p.brustGier += knie * (1 - los) * 0.16;
  p.kopfNick += -0.45 * (1 - drueber) - drueber * 0.3;
  haende(p, { x: 0.3, y: mische(-0.3, -0.6, los), z: 0.35 });
  for (const s of ['L', 'R'] as const) fasseAn(p, s, bau, Math.max(0.13, bau.schulter * 0.95), kante + 0.03, vorn + 0.05, { ell: 0.55 + drueber * 0.4, auf: 0.35 * (1 - los), raum: 1 - los });
  // Das rechte Knie schwingt zuerst auf die Kante, das linke Bein kommt nach.
  const tritt = Math.min(kante / B, 0.85);
  fuss(p, 'R', { x: 1.3, y: knie * tritt + Math.sin(Math.PI * knie) * 0.12, z: mische(0.1, klemme(vorn / B, -0.1, 0.5), knie), kipp: 0.5 * (1 - knie), dreh: 0.35, knie: 0.9 * (1 - los) });
  const nach = stufe(0.55, 1, u);
  fuss(p, 'L', { x: 1.05, y: Math.sin(Math.PI * nach) * 0.3, z: -0.1 - Math.sin(Math.PI * nach) * 0.45, kipp: mische(0.9, 0, stufe(0.8, 1, u)), dreh: 0.1 });
  anstrengung(p, l, 0.55);
  lege(p, { auge: mische(1, 0.5, drueber), blickY: 0.6 * (1 - drueber), mundAuf: 0.1 });
}

/** Seitlich durch den Türspalt: Bauch einziehen, Arme an die Wand, kleine Schritte zur Seite. */
function quetscht(p: Pose, l: Lauf): void {
  const w = l.t * 2.2, a = welle(w), schieb = 0.5 + 0.5 * a;
  // Die Schulter geht voran; der Kopf schaut dorthin, wo es hingeht.
  lege(p, { gier: 1.32, beckenY: 0.98 });
  p.stauch += 0.09 + a * 0.015;
  p.neige += 0.06 * a;
  p.kopfGier -= 0.95;
  p.kopfNick -= 0.06;
  hand(p, 'R', { x: 0.72 + schieb * 0.18, y: 0.12 + a * 0.06, z: 0.16, ell: 0.1, auf: 0.6 });
  hand(p, 'L', { x: 0.62 - schieb * 0.16, y: -0.4 - a * 0.05, z: 0.12, ell: 0.1, auf: 0.4 });
  fuss(p, 'R', { x: 0.7 + schieb * 1.1, y: Math.max(0, welle(w + 0.25)) * 0.08, z: 0, dreh: 0.05 });
  fuss(p, 'L', { x: 1.5 - schieb * 1.1, y: Math.max(0, -welle(w + 0.25)) * 0.08, z: 0, dreh: 0.05 });
  anstrengung(p, l, 0.6);
}

/** So hoch über dem Boden liegt beim Kriechen die Hüfte, in Beinlängen. */
const KRIECHHOEHE = 0.52;
/** Auf allen vieren: Hand und Knie über Kreuz, der Kopf bleibt unter dem Rand. */
function kriecht(p: Pose, l: Lauf): void {
  const { bau } = l, w = l.t * 1.9, s = welle(w), h = welle(w + 0.25);
  lege(p, { beckenY: KRIECHHOEHE, beckenZ: -0.5, beckenGier: s * 0.12 });
  p.beuge += 1.22;
  p.brustGier -= s * 0.1;
  p.neige += s * 0.05;
  p.kopfNick -= 0.88;
  const weit = bau.rumpf * 0.95 + bau.bein * 0.05;
  for (const [seite, g] of [['L', 1], ['R', -1]] as const) {
    fasseAn(p, seite, bau, bau.schulter * 0.95, 0.045 + Math.max(0, g * h) * 0.07, weit + g * s * 0.11, { ell: 0.35, auf: 0.7 });
    fuss(p, seite, { x: 1.25, y: 0.05 + Math.max(0, -g * h) * 0.06, z: -1.12 - g * s * 0.16, kipp: 1.15, dreh: 0.1, knie: 0.1 });
  }
  lege(p, { auge: 0.95, blickY: 0.3, zorn: 0.5, braue: 0.1, mundBreit: 0.6, mundBogen: 0.05 });
}

/** Ein Stemmen, dann kurz nachfassen. */
const DRUECKTAKT = 1.1;
/** Gegen Klappe, Fenster oder Luke: Schulter voran, die Füße rutschen fast weg. */
function drueckt(p: Pose, l: Lauf): void {
  const { bau } = l, u = (l.t % DRUECKTAKT) / DRUECKTAKT, kraft = spur(u, [0, 0], [0.18, 1], [0.72, 1], [0.86, 0], [1, 0]), beben = welle(l.t * 9) * 0.012 * kraft;
  lege(p, { beckenY: 0.86 - kraft * 0.05, beckenZ: -0.14 + kraft * 0.08 });
  p.beuge += 0.34 + kraft * 0.24;
  p.brustGier += beben * 2;
  p.kopfNick += kraft * 0.12 - 0.1;
  const hoch = bau.bein * 0.8 + bau.rumpf * 0.5, vorn = 0.4 + kraft * 0.04;
  for (const s of ['L', 'R'] as const) fasseAn(p, s, bau, 0.15, hoch + beben, vorn, { ell: 0.5 + (1 - kraft) * 0.2, auf: 0.9 });
  fuss(p, 'L', { x: 1.15, z: 0.16, dreh: 0.15 });
  fuss(p, 'R', { x: 1.2, z: -0.62 - kraft * 0.08, kipp: 0.42 + kraft * 0.16, dreh: 0.25 });
  anstrengung(p, l, kraft);
}

/** Weiche Knie, der Kopf kreist, Sterne ziehen ihre Runde. */
function benommen(p: Pose, l: Lauf): void {
  const a = welle(l.t * 0.95), b = welle(l.t * 0.95 + 0.25), knick = Math.max(0, welle(l.t * 1.9 + 0.1));
  lege(p, { beckenY: 0.86 - knick * 0.05, sterne: 1 });
  p.beckenX += a * 0.2;
  p.neige -= a * 0.17;
  p.beuge += 0.12 + b * 0.12;
  p.kopfRoll += -a * 0.28;
  p.kopfNick += 0.1 + b * 0.18;
  hand(p, 'L', { x: 0.52 + a * 0.12, y: -0.62 + a * 0.1, z: 0.24 + b * 0.12, ell: 0.5 });
  hand(p, 'R', { x: 0.52 - a * 0.12, y: -0.62 - a * 0.1, z: 0.24 - b * 0.12, ell: 0.5 });
  fuss(p, 'L', { x: 1.5, z: 0.12, dreh: 0.3 });
  fuss(p, 'R', { x: 1.5, z: -0.12, dreh: 0.3 });
  lege(p, { auge: 0.5, blickX: a * 0.9, blickY: b * 0.7, zorn: -0.7, braue: 0.6, mundBreit: 0.6, mundBogen: -0.35, mundAuf: 0.24 });
}

/** So weit vor dem Ursprung steht die Scheibe, wenn die Figur dagegen klopft. */
export const SCHEIBENABSTAND = 0.36;
/** Ein Durchlauf im Glas: klopfen, dann umsehen. */
export const GLASTAKT = 4.6;

/** Im Marmeladenglas: mit den Fäusten an die Scheibe, dann die Hand über die Augen und Ausschau nach den anderen. */
function imGlas(p: Pose, l: Lauf): void {
  const { bau } = l, u = ((l.t + l.nummer * 0.55) % GLASTAKT) / GLASTAKT, schaut = spur(u, [0, 1], [0.05, 0], [0.5, 0], [0.57, 1], [1, 1]), klopft = 1 - schaut;
  const h = welle(l.t * 2.6), faust = (g: number): number => Math.max(0, g * h) * klopft, seite = spur(u, [0.55, 0], [0.65, 1], [0.76, 1], [0.86, -1], [0.97, -1], [1, 0]) * schaut;
  p.stauch += atem(l) * 0.012;
  p.beckenZ += klopft * 0.16;
  p.beuge += klopft * (0.16 + Math.abs(h) * 0.05);
  p.kopfNick -= 0.14 * klopft;
  p.kopfGier += seite * 0.95;
  p.brustGier += seite * 0.3;
  const hoch = bau.bein + bau.rumpf * 0.95, y = hoch + klopft * 0.05;
  fasseAn(p, 'L', bau, 0.12, y, SCHEIBENABSTAND - 0.06 - faust(-1) * 0.12, { ell: 0.5, auf: 0.75 * schaut });
  // Die Rechte klopft mit und geht dann als Sonnenschirm an die Stirn.
  fasseAn(p, 'R', bau, 0.12, y, SCHEIBENABSTAND - 0.06 - faust(1) * 0.12, { ell: mische(0.5, 0.9, schaut), auf: 0, raum: klopft });
  hand(p, 'R', { kopf: schaut, kx: 0.42, ky: 0.5, kz: 1.12 });
  fuss(p, 'L', { x: 1.1, z: 0.16 * klopft });
  fuss(p, 'R', { x: 1.1, z: -0.3 * klopft, kipp: 0.3 * klopft });
  lege(p, { auge: 1.2, blickX: seite * 0.8, blickY: klopft * 0.4, zorn: -0.9, braue: 0.6, mundBreit: 0.7, mundBogen: mische(-0.7, -0.2, schaut), mundAuf: klopft * (0.35 + Math.abs(h) * 0.25) });
}

/** Ein Griff am Deckel: drehen, nachfassen. */
export const DREHTAKT = 0.9;

function befreit(p: Pose, l: Lauf): void {
  const u = (l.t % DREHTAKT) / DREHTAKT, dreh = spur(u, [0, -1], [0.66, 1], [1, -1]), fasst = spur(u, [0.66, 0], [0.83, 1], [1, 0]), kraft = 1 - fasst;
  lege(p, { beckenY: 1.03 });
  p.stauch += 0.05;
  p.gier += dreh * 0.12;
  p.brustGier += dreh * 0.34;
  p.neige -= dreh * 0.1;
  p.kopfNick -= 0.28;
  // Beide Hände wandern in dieselbe Richtung, also zählt x links nach außen und rechts nach innen.
  for (const [s, g] of [['L', 1], ['R', -1]] as const) hand(p, s, { x: 0.3 + g * dreh * 0.3, y: 0.66 + fasst * 0.2, z: 0.66 - g * dreh * 0.12, ell: 0.7, auf: 0.3 });
  fuesse(p, { x: 1.35, kipp: 0.42, dreh: 0.25 });
  fuss(p, 'L', { z: 0.14 });
  fuss(p, 'R', { z: -0.22 });
  anstrengung(p, l, kraft * 0.85);
}

/** Schlüssel sind die Namen, die auch der Kern der Fangjagd verwendet. */
export const JAGDZUSTAENDE = {
  springt: { haltung: springt, haerte: 26, luft: true },
  faellt: { haltung: faellt, haerte: 15, luft: true },
  zieht_hoch: { haltung: ziehtHoch, haerte: 30, haengt: true },
  quetscht: { haltung: quetscht, haerte: 18, haengt: true },
  kriecht: { haltung: kriecht, haerte: 18, haengt: true },
  benommen: { haltung: benommen, haerte: 18 },
  im_glas: { haltung: imGlas, haerte: 13 },
  drueckt: { haltung: drueckt, haerte: 15 },
  befreit: { haltung: befreit, haerte: 15 },
  unangreifbar: { haltung: laufen, gangart: GANGARTEN.laufen, blinkt: true },
} as const satisfies Record<string, Zustandsart>;
