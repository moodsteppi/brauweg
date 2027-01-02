/**
 * Die Zustände der Fangjagd: springen, fallen, hochziehen, klettern, in ein Versteck schlüpfen und heraus, sich durch einen Spalt
 * quetschen, kriechen, ein Schloss knacken, am Damm kurbeln und im Einmachglas an die Scheibe klopfen. Die Regeln dazu stehen im Kern; hier steht nur, wie es aussieht.
 *
 * Wer die Figur dabei bewegt, ist immer die Szene. Was hier von Hand gehalten wird (die Kante), richtet sich nach der
 * gemessenen Bewegung (`hoch`, `vor`) und bleibt deshalb im Raum stehen.
 */
import { FLITZER, SCHLUPF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { LENKRAD } from '../../jagd/modelle/flitzer';
import { KLOPFEN, klopfzeit } from '../../jagd/modelle/glaslage';
import { BOCK, GRIFFWEITE, KURBELKREIS } from '../../jagd/modelle/wildgarten/kurbelmass';
import { strampeln } from '../strampeln';
import { BLATTHALTUNGEN } from './blatthaltungen';
import { NETZHALTUNGEN } from './netzhaltungen';
import type { Koerperbau } from './figuren';
import { FLUCHTHALTUNGEN } from './fluchthaltungen';
import { GANGARTEN } from './gang';
import { anstrengung, atem, laufen, type Lauf, type Zustandsart } from './grundhaltung';
import { fuesse, fuss, haende, hand, lege, type Pose, type Seite } from './pose';
import { klemme, mische, spur, stufe, welle } from './rechnen';
import { RITTHALTUNGEN } from './ritthaltungen';
import { SABOTAGEHALTUNGEN } from './sabotagehaltungen';
import { schwimmt } from './schwimmen';
import { WANDHALTUNGEN } from './wandhaltungen';
import { WASSERHALTUNGEN } from './wasserhaltungen';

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

/** Vom Faustschlag weggeworfen: rücklings, Arme und Beine rudern um die Wette. */
function fliegt(p: Pose, l: Lauf): void {
  const kippt = stufe(0, 0.34, l.t), w = l.t * 2.6, a = welle(w), b = welle(w + 0.25);
  lege(p, { beckenY: 1, kipp: -0.35 - kippt * 0.75, roll: a * 0.22, wurzelY: 0.12 });
  p.beuge += 0.3 + b * 0.12;
  p.brustGier += a * 0.35;
  p.kopfNick += 0.3;
  for (const [s, g] of [['L', 1], ['R', -1]] as const) {
    hand(p, s, { x: 0.7, y: 0.2 + g * a * 0.65, z: 0.15 + g * b * 0.6, ell: 0.8 });
    fuss(p, s, { x: 1.5, dreh: 0.25, knie: 0.2, kipp: 0.35 - g * b * 0.4, y: 0.24 - g * a * 0.2, z: 0.34 + g * b * 0.42 });
  }
  lege(p, { auge: 1.4, braue: 1, zorn: -0.9, mundBreit: 0.85, mundBogen: -0.2, mundAuf: 0.85 });
}

/** So lange vor dem Ende setzt sie sich auf und kommt auf die Beine. */
const AUFRAPPELN = 0.42;
/** So weit auf dem Weg vom Liegen (0) zum Stehen (1) kommt sie, wenn sie sich hochstemmt, solange es noch nicht so weit ist: knapp bis zum Sitzen. */
const STEMMT = 0.52;
/** Erst nach so vielen Sekunden drehen sich die Augen: Im Augenblick des Aufpralls kneift sie sie zu. */
const KNEIFT = 0.2;
/** So hoch und so lange springt sie nach dem Aufprall noch einmal vom Boden ab, und danach ein zweites Mal ein wenig. */
const ABPRALL = { hoch: 0.95, dauer: 0.32, zweiter: 0.2 } as const;
/**
 * Alle viere von sich gestreckt, über dem Kopf kreisen Sterne; am Ende rappelt sie sich auf. Wie lange sie noch liegt, sagt das `tempo`
 * in Sekunden: Mit dem letzten Bild muss sie stehen, denn ab da darf sie laufen. Je weniger davon übrig ist, desto weniger Sterne sind es noch.
 * Drückt sich einer hoch (`muehe`), stemmt er sich zitternd ein Stück auf die Hände.
 */
function liegt(p: Pose, l: Lauf): void {
  const B = l.bau.bein, kommt = 1 - stufe(0, AUFRAPPELN, l.tempo), auf = Math.max(kommt, STEMMT * l.muehe), a = welle(l.t * 0.9), b = welle(l.t * 0.9 + 0.25);
  // Erst sitzt sie, dann schiebt sie sich über die Hocke hoch.
  const sitzt = stufe(0, 0.45, auf), steht = stufe(0.4, 1, kommt), ruecken = l.bau.profil[1]![1] * l.bau.tiefe;
  // Beim Aufprall prallt sie ab, je härter, desto höher, und Arme und Beine fliegen ihr hinterher.
  const { dauer, zweiter } = ABPRALL, bogen = (von: number, lang: number): number => { const u = (l.t - von) / lang; return u > 0 && u < 1 ? 4 * u * (1 - u) : 0; };
  const prall = (0.16 + ABPRALL.hoch * l.wucht) * (bogen(0, dauer) + 0.24 * bogen(dauer, zweiter)), schlenkert = Math.min(1, prall * 1.6), rest = l.tempo / Math.max(0.05, l.anfang);
  lege(p, { beckenY: mische(0.97, 0.9, sitzt * (1 - steht)), kipp: mische(-1.5, 0, stufe(0.05, 0.75, auf)), wurzelY: mische(ruecken / B - 0.97 + prall * 0.28 / B, 0, steht), roll: a * 0.05 * (1 - auf) });
  p.beuge += sitzt * (1 - steht) * 0.7 + schlenkert * 0.5;
  p.kopfRoll += a * 0.42 * (1 - steht);
  p.kopfNick += 0.12 + b * 0.18 + schlenkert * 0.35;
  // Stemmt sie sich nur auf, bleiben die Hände auf dem Boden, statt darin zu stecken.
  const stuetzt = mische(-0.55, -0.75, stufe(0, 0.3, kommt));
  hand(p, 'L', { x: mische(0.92, 0.45, sitzt), y: mische(0.12 + a * 0.05, stuetzt, sitzt), z: mische(-0.12, -0.35 * (1 - steht), sitzt) + schlenkert * 0.75, ell: 0.4, auf: 0.4 * (1 - steht) });
  hand(p, 'R', { x: mische(0.86, 0.45, sitzt), y: mische(-0.32 - a * 0.05, stuetzt, sitzt), z: mische(-0.12, -0.35 * (1 - steht), sitzt) + schlenkert * 0.6, ell: 0.4, auf: 0.4 * (1 - steht) });
  fuss(p, 'L', { x: mische(2.3, 1.2, sitzt), z: mische(-0.05, 0.35 * (1 - steht), sitzt) + schlenkert * 0.5, y: mische(0, 0.3 * (1 - steht), sitzt), dreh: 0.45, knie: 0.3 });
  fuss(p, 'R', { x: mische(1.9, 1.2, sitzt), z: mische(0.12, 0.1 * (1 - steht), sitzt) + schlenkert * 0.35, y: mische(0.16, 0.3 * (1 - steht), sitzt), dreh: 0.45, knie: 0.3 });
  const zittert = Math.sin(l.zeit * 46) * l.muehe * (1 - steht);
  p.roll += zittert * 0.035;
  p.kopfRoll += zittert * 0.09;
  p.kopfNick += l.muehe * 0.3 * (1 - steht);
  const kneift = 1 - stufe(KNEIFT * 0.6, KNEIFT, l.t);
  lege(p, { sterne: klemme((rest - 0.05) / 0.8, 0, 1), schwindel: 1 - kneift, flau: 1 - kneift, auge: 0.05 + 0.75 * (1 - kneift), lid: 0.4, zorn: mische(-0.7, 0.9, Math.max(kneift, l.muehe)), braue: 0.6 * (1 - kneift), mundBreit: mische(1.15, 0.9, kneift), mundBogen: -0.25, mundAuf: 0.7 * kneift });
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

/** So weit kommt sie mit einem Griff links und einem rechts (Meter), so weit vor ihr ist die Wand, und so viel der Runde hängt eine Hand fest. */
export const GRIFFWEG = 0.62;
const RANKEN = 0.3, FESTHALTEN = 0.66;
/**
 * An Hecke, Efeu oder Holzstoß hinauf: Hand über Hand, die Füße treten nach. Wie weit, sagt die gemessene Höhe; so bleibt jeder Griff in den
 * Ranken, wo er ist. Kommt sie nicht voran, hängt sie nur und schaut sich um.
 */
function klettert(p: Pose, l: Lauf): void {
  const { bau } = l, runde = l.hoch / GRIFFWEG, zieht = Math.sin(runde * 2 * Math.PI), bang = welle(l.t * 0.35);
  lege(p, { beckenY: 0.96, beckenZ: -0.12, kipp: 0.1, roll: zieht * 0.09 });
  p.beuge += 0.12;
  p.brustGier += zieht * 0.16;
  p.kopfNick -= 0.32;
  // Kein Blick nach oben allein: Von irgendwo kommt die Hand.
  p.kopfGier += bang * 0.4;
  for (const [s, ab] of [['L', 0], ['R', 0.5]] as const) {
    const n = (((runde + ab) % 1) + 1) % 1, los = klemme((n - FESTHALTEN) / (1 - FESTHALTEN), 0, 1), greift = stufe(0, 1, los);
    // Was fest ist, bleibt im Raum stehen und sinkt deshalb am Körper; dann greift die Hand im Bogen darüber.
    const tief = mische(Math.min(n, FESTHALTEN) * GRIFFWEG, 0, greift), ab_ = Math.sin(Math.PI * los) * 0.12;
    fasseAn(p, s, bau, Math.max(0.15, bau.schulter), bau.bein * 2.35 - tief, RANKEN - ab_, { ell: 0.75, auf: 0.25 + 0.4 * Math.sin(Math.PI * los), raum: 1 });
    // Der Fuß derselben Seite tritt nach, wenn die Hand festhält.
    const m = (n + 0.5) % 1, tritt = stufe(0, 1, klemme((m - FESTHALTEN) / (1 - FESTHALTEN), 0, 1)), sinkt = Math.min(m, FESTHALTEN) * GRIFFWEG;
    fuss(p, s, { x: 1.35, y: 0.12 + mische((FESTHALTEN * GRIFFWEG - sinkt) / bau.bein, (FESTHALTEN * GRIFFWEG) / bau.bein, tritt) * 0.7, z: 0.22, kipp: 0.75, dreh: 0.4, knie: 0.7 });
  }
  anstrengung(p, l, 0.6);
  lege(p, { blickY: 0.5, blickX: bang * 0.5, mundAuf: 0.16 });
}

// ---------------------------------------------------------------- In ein Versteck und heraus

/** Wie weit der Satz ist, 0 bis 1. Er dauert keine zwölf Bilder: Jede Haltung hier muss für sich allein zu lesen sein. */
const satz = (l: Lauf): number => klemme(l.t / SCHLUPF.dauer, 0, 1);

/** Kopfüber in Busch oder Papier: Arme voraus, Augen zu. */
function springtHinein(p: Pose, l: Lauf): void {
  const u = satz(l), kippt = stufe(0, 0.55, u);
  lege(p, { beckenY: 1.02, kipp: 0.3 + kippt * 1.05 });
  p.stauch += 0.08;
  p.beuge -= 0.05;
  p.kopfNick -= 0.25;
  haende(p, { x: 0.24, y: 0.82, z: mische(0.55, 0.25, kippt), ell: 0.3, auf: 0.7 });
  fuss(p, 'L', { x: 1.15, y: 0.16 * kippt, z: -0.3 - kippt * 0.12, kipp: 1.1, dreh: 0.15 });
  fuss(p, 'R', { x: 1.15, y: 0.34 * kippt, z: -0.05 - kippt * 0.5, kipp: 1.1, dreh: 0.15, knie: 0.1 });
  lege(p, { auge: 0.1, lid: -0.9, braue: -0.1, zorn: 0.7, mundBreit: 0.8, mundBogen: 0.3, mundAuf: 0.2 });
}

/** Wie ein Korken heraus: alle viere von sich, die Augen weit auf. */
function springtHeraus(p: Pose, l: Lauf): void {
  const u = satz(l), auf = stufe(0, 0.35, u), sinkt = stufe(0.55, 1, u);
  lege(p, { beckenY: mische(0.85, 1.05, auf), kipp: 0.22 - sinkt * 0.16 });
  p.stauch += auf * 0.09 - sinkt * 0.05;
  p.beuge -= auf * 0.08;
  p.kopfNick -= 0.12;
  haende(p, { x: mische(0.3, 0.72, auf), y: mische(-0.2, 0.74, auf) - sinkt * 0.3, z: 0.16, ell: 0.5, auf: 0.8 });
  fuss(p, 'L', { x: 1.75, y: 0.3 * auf * (1 - sinkt), z: 0.42 * auf, kipp: -0.25, dreh: 0.3, knie: 0.3 });
  fuss(p, 'R', { x: 1.75, y: 0.24 * auf * (1 - sinkt), z: -0.5 * auf, kipp: 0.9 * (1 - sinkt), dreh: 0.3, knie: 0.3 });
  lege(p, { auge: 1.3, blickY: -0.3, braue: 0.9, mundBreit: 0.9, mundBogen: 0.6, mundAuf: 0.5 });
}

/** Der Rand des Schuhs, über den sie klettert: so hoch, und so weit vor ihr beim Ansetzen. */
const SCHUHRAND = 1.12, RANDVORN = 0.3;
/**
 * Über den Rand des Schuhs: Die Hände liegen darauf und bleiben liegen, während der Körper steigt; ein Bein schwingt hinüber, einen Augenblick lang sitzt
 * sie rittlings oben, dann rutscht sie hinunter. Heraus geht es genauso.
 */
function klettertUeber(p: Pose, l: Lauf, raus: boolean): void {
  const { bau } = l, u = satz(l), oben = spur(u, [0, 0], [0.4, 1], [0.6, 1], [1, 0]), schwung = stufe(0.12, 0.45, u), nach = stufe(0.5, 0.85, u), los = stufe(0.72, 1, u);
  lege(p, { beckenY: mische(0.98, 0.72, oben), kipp: 0.12 + oben * 0.42, roll: oben * 0.34 });
  p.beuge += 0.12 + oben * 0.42;
  p.kopfNick -= 0.3 + oben * 0.25;
  p.kopfRoll -= oben * 0.22;
  for (const s of ['L', 'R'] as const) {
    hand(p, s, { x: 0.45, y: mische(-0.2, 0.55, los), z: 0.35, ell: 0.6 });
    fasseAn(p, s, bau, 0.16, Math.max(0.1, SCHUHRAND - l.hoch), RANDVORN - l.vor * 0.8, { ell: 0.75, auf: 0.35, raum: 1 - los });
  }
  // Das rechte Bein geht zuerst hinüber, gestreckt und hoch; das linke hängt noch draußen.
  fuss(p, 'R', { x: 1.3 + schwung * (1 - nach) * 1.1, y: schwung * (1 - nach) * 0.62, z: mische(-0.1, 0.45, schwung) * (1 - nach), kipp: 0.35, dreh: 0.5, knie: 0.8 });
  fuss(p, 'L', { x: 1.15, y: Math.sin(Math.PI * nach) * 0.45, z: mische(-0.12, -0.42, oben), kipp: 0.9 * (1 - los), dreh: 0.15 });
  anstrengung(p, l, 0.5);
  lege(p, { auge: raus ? 1.15 : 0.7, blickX: raus ? 0.5 : 0, blickY: 0.2, mundAuf: 0.14 });
}

/** Geduckt unter dem Rand hindurch, den sie mit beiden Händen hochstemmt. */
function hebtAn(p: Pose, l: Lauf, raus: boolean): void {
  const u = satz(l), a = welle(u * 0.5 + (raus ? 0.25 : 0)), stemmt = raus ? 1 - stufe(0.75, 1, u) * 0.7 : 1 - stufe(0.6, 1, u) * 0.8;
  lege(p, { beckenY: 0.56, beckenZ: -0.12, kipp: 0.12 });
  p.beuge += 0.62;
  p.stauch -= 0.06;
  p.kopfNick -= 0.45;
  for (const [s, g] of [['L', 1], ['R', -1]] as const) {
    hand(p, s, { x: 0.52, y: mische(-0.3, 0.62, stemmt), z: mische(0.3, raus ? 0.1 : 0.62, stemmt), ell: 0.85, auf: 0.9 });
    // Ein langer, tiefer Schritt.
    fuss(p, s, { x: 1.55, y: 0.05, z: g * a * 0.62, kipp: g * a < 0 ? 0.7 : 0, dreh: 0.35, knie: 0.6 });
  }
  anstrengung(p, l, 0.45);
  lege(p, { blickX: raus ? 0.7 : 0, auge: raus ? 1.2 : 0.8 });
}

/** Mit den Füßen voran unter das Möbel gerutscht, eine Hand am Boden. */
function rutschtHinein(p: Pose, l: Lauf): void {
  const { bau } = l, u = satz(l), tief = stufe(0, 0.35, u), auf = stufe(0.85, 1, u) * 0.4;
  lege(p, { beckenY: mische(0.8, 0.34, tief) + auf * 0.3, beckenZ: -0.2, kipp: -0.62 * tief + auf * 0.4 });
  p.beuge += 0.5 * tief;
  p.kopfNick += 0.28 * tief;
  fuss(p, 'L', { x: 1.1, y: 0.05, z: mische(0.4, 1.02, tief), kipp: -0.7 * tief, dreh: 0.1 });
  fuss(p, 'R', { x: 1.35, y: 0.03, z: 0.34, kipp: 0.2, dreh: 0.5, knie: 0.9 });
  fasseAn(p, 'R', bau, bau.schulter * 1.7, 0.05, -0.4, { ell: 0.3, auf: 0.8, raum: tief });
  hand(p, 'L', { x: 0.6, y: 0.5, z: -0.1, ell: 0.5, auf: 0.5 });
  lege(p, { auge: 1.1, blickY: 0.5, braue: 0.5, zorn: 0.3, mundBreit: 0.8, mundBogen: 0.5, mundAuf: 0.26 });
}

/** Unter dem Möbel hervor wie ein Läufer aus dem Startblock: flach, eine Hand noch am Boden, dann hoch. */
function rutschtHeraus(p: Pose, l: Lauf): void {
  const { bau } = l, u = satz(l), hoch = stufe(0.35, 1, u), stoss = stufe(0, 0.5, u);
  lege(p, { beckenY: mische(0.5, 0.9, hoch), beckenZ: -0.25 * (1 - hoch), kipp: mische(0.55, 0.22, hoch) });
  p.beuge += mische(0.75, 0.2, hoch);
  p.kopfNick -= mische(0.85, 0.2, hoch);
  // Der ganze Körper kippt vor, und die Füße kippen mit: Der vordere käme sonst unter den Dielen heraus.
  const vorn = mische(0.1, 0.6, stoss);
  fuss(p, 'R', { x: 1.15, y: 0.02 + vorn * Math.tan(p.kipp), z: vorn, kipp: -p.kipp, dreh: 0.15, knie: 0.4 });
  fuss(p, 'L', { x: 1.15, y: 0.04, z: mische(-0.5, -0.95, stoss) * (1 - hoch * 0.4), kipp: 1.05, dreh: 0.1 });
  hand(p, 'L', { x: 0.4, y: -0.35, z: 0.55, ell: 0.6 });
  hand(p, 'R', { x: 0.42, y: -0.4, z: -0.6 * stoss, ell: 0.6 });
  fasseAn(p, 'L', bau, bau.schulter, 0.05, 0.46, { ell: 0.3, auf: 0.7, raum: 1 - stufe(0.25, 0.6, u) });
  anstrengung(p, l, 0.35);
  lege(p, { auge: 1.15, blickX: 0.4 });
}

/** Runden je Sekunde. */
export const QUETSCHTAKT = 2.2, KRIECHTAKT = 1.9;
/** Seitlich durch den Türspalt: Bauch einziehen, Arme an die Wand, kleine Schritte zur Seite. */
function quetscht(p: Pose, l: Lauf): void {
  const w = l.t * QUETSCHTAKT, a = welle(w), schieb = 0.5 + 0.5 * a;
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
  const { bau } = l, w = l.t * KRIECHTAKT, s = welle(w), h = welle(w + 0.25);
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

/** Die Rutsche in die Garage hinunter: auf dem Hosenboden, zurückgelehnt, die Beine voraus und die Arme in der Luft. */
function rutscht(p: Pose, l: Lauf): void {
  const w = l.t * 2.6 + l.nummer * 0.3, a = welle(w), b = welle(w + 0.25), auf = stufe(0, 0.25, l.t);
  lege(p, { beckenY: mische(0.74, 0.46, auf), beckenZ: -0.3 * auf, kipp: -0.42 * auf });
  p.beuge += 0.12 + b * 0.06;
  p.brustGier += a * 0.14;
  p.kopfNick += 0.2 - b * 0.06;
  p.kopfRoll += a * 0.1;
  fuss(p, 'L', { x: 1.15 + a * 0.12, y: 0.24 + Math.max(0, a) * 0.14, z: 1.05, kipp: -0.75, dreh: 0.12, knie: 0.15 });
  fuss(p, 'R', { x: 1.15 - a * 0.12, y: 0.24 + Math.max(0, -a) * 0.14, z: 1.02, kipp: -0.75, dreh: 0.12, knie: 0.15 });
  hand(p, 'L', { x: 0.62 + b * 0.1, y: 0.72 + a * 0.12, z: 0.1 + b * 0.15, ell: 0.5, auf: 1 });
  hand(p, 'R', { x: 0.62 - b * 0.1, y: 0.72 - a * 0.12, z: 0.1 - b * 0.15, ell: 0.5, auf: 1 });
  lege(p, { auge: 1.25, blickY: 0.05, braue: 0.8, zorn: -0.2, mundBreit: 1.15, mundBogen: 0.9, mundAuf: 0.55 + b * 0.1 });
}

/** Schloss, Stange oder Schraube: halb in der Hocke davor, die Hände arbeiten gegeneinander, dazwischen ein Blick über die Schulter. */
function knackt(p: Pose, l: Lauf): void {
  const { bau } = l, w = welle(l.t * 2.4), v = welle(l.t * 2.4 + 0.25), umsehen = spur((l.t + l.nummer * 0.7) % 3.4, [0, 0], [2.3, 0], [2.5, 1], [3, 1], [3.2, 0]);
  lege(p, { beckenY: 0.72 + w * 0.012, beckenZ: -0.16 });
  p.beuge += 0.42 + v * 0.03;
  p.brustGier += w * 0.1;
  p.kopfNick += 0.16 * (1 - umsehen) - 0.1;
  p.kopfGier += umsehen * 1.1;
  const hoch = bau.bein * 0.7 + bau.rumpf * 0.45;
  fasseAn(p, 'L', bau, 0.09, hoch + w * 0.045, 0.4 + v * 0.03, { ell: 0.6, auf: 0.2 });
  fasseAn(p, 'R', bau, 0.09, hoch + 0.05 - w * 0.045, 0.4 - v * 0.03, { ell: 0.6, auf: 0.2 });
  fuss(p, 'L', { x: 1.3, z: 0.2, dreh: 0.25, knie: 0.4 });
  fuss(p, 'R', { x: 1.3, z: -0.42, kipp: 0.5, dreh: 0.25, knie: 0.4 });
  anstrengung(p, l, 0.35 + 0.2 * Math.abs(w));
}

/** Auf dieser Höhe (m) sollen beim Kurbeln die Schultern sein, und so viel gehen sie mit dem Griff auf und ab. */
const KURBELSCHULTER = { hoch: BOCK.welle - 0.045, hub: 0.018 } as const;
/**
 * An der Kurbel vom Damm. `tempo`: So steht sie im Bild, in Umdrehungen, im Uhrzeigersinn ab oben. Alles hier folgt nur daraus: Beide Hände liegen nebeneinander auf dem Griff, steht sie,
 * halten sie still, und anders herum geht es genauso. Oben schiebt sich das Becken unter den Griff, unten drückt sie ihn mit gebeugtem Rücken durch, und zur Seite geht das Gewicht mit.
 */
function drehtKurbel(p: Pose, l: Lauf): void {
  const { bau } = l, w = l.tempo * 2 * Math.PI, seit = -Math.sin(w), hoch = Math.cos(w), { r } = KURBELKREIS;
  const beuge = 0.13 - 0.155 * hoch, bein = (KURBELSCHULTER.hoch + KURBELSCHULTER.hub * hoch - bau.rumpf * 0.87 * Math.cos(beuge)) / bau.bein, steht = klemme(bein, 0.55, 1.03);
  // Wer zu klein ist, kommt auf die Zehen; wer zu groß ist und nicht tiefer in die Knie kann, beugt sich.
  lege(p, { beckenY: steht, beckenZ: 0.15 + 0.15 * hoch, beckenX: 0.2 * seit, wurzelY: Math.max(0, bein - steht), reich: 0.35 });
  p.beuge += beuge + klemme(((steht - bein) * bau.bein) / bau.rumpf, 0, 0.6);
  p.neige -= 0.22 * seit;
  p.brustGier += 0.2 * seit;
  // Der Kopf folgt dem Griff und weicht ihm oben nach hinten aus.
  p.kopfNick -= 0.2 + 0.22 * hoch;
  p.kopfGier += 0.3 * seit;
  for (const [s, m] of [['L', 1], ['R', -1]] as const) fasseAn(p, s, bau, m * r * seit, BOCK.welle + r * hoch, GRIFFWEITE + m * 0.035, { ell: 0.6, auf: 0.2 });
  const zehen = klemme((bein - 0.97) * 4, 0, 0.5);
  fuss(p, 'L', { x: 1.35, z: 0.25, dreh: 0.25, knie: 0.3, kipp: zehen });
  fuss(p, 'R', { x: 1.35, z: -0.45, dreh: 0.3, knie: 0.3, kipp: 0.3 + zehen * 0.5 });
  anstrengung(p, l, 0.4 - 0.25 * hoch);
  lege(p, { blickX: 0.4 * seit, blickY: 0.3 * hoch - 0.3 });
}

/** Im Einmachglas: Erst steht sie an der Scheibe und schaut hinaus, dann hämmert sie dagegen, und weil niemand kommt, setzt sie sich hin. */
function imGlas(p: Pose, l: Lauf): void {
  const { bau } = l, t = klopfzeit(l.t, l.nummer), haemmert = stufe(KLOPFEN.von, KLOPFEN.von + 0.2, t) * stufe(KLOPFEN.bis, KLOPFEN.bis - 0.2, t), schaut = welle(l.t * 0.23) * (1 - haemmert);
  if (l.t > 1.2 && t > KLOPFEN.sitzt) { sitzt(p, l); return; }
  // Die ersten Augenblicke schaut sie nach oben: Da kommt der Deckel.
  const deckel = stufe(1.5, 0.9, l.t), schulter = bau.bein + bau.rumpf, r = welle(t / (2 * KLOPFEN.takt));
  lege(p, { beckenY: 0.96, beckenZ: 0.1, kipp: 0.1 + 0.05 * haemmert });
  p.beuge += 0.1 * (1 - deckel);
  p.stauch += atem(l) * 0.012;
  p.kopfNick += -0.62 * deckel + 0.06 * haemmert * Math.abs(r);
  p.kopfGier += schaut * 0.5 * (1 - deckel);
  haende(p, { x: 0.5, y: 0.3, z: 0.5, ell: 0.5, auf: 0.9 });
  // Der eine Handteller liegt an, der andere schlägt; beide auf der Innenseite der Scheibe.
  for (const [s, v] of [['L', 1], ['R', -1]] as const) fasseAn(p, s, bau, 0.27, schulter + 0.26 + 0.05 * v * schaut + 0.1 * haemmert * Math.max(0, v * r), 0.36 - 0.24 * haemmert * Math.max(0, v * r), { ell: 0.6, auf: 0.95 - 0.7 * haemmert });
  fuss(p, 'L', { x: 1.2, z: 0.12, dreh: 0.2, knie: 0.2 });
  fuss(p, 'R', { x: 1.2, z: -0.16, dreh: 0.2, knie: 0.2 });
  lege(p, { auge: 1.18 + 0.12 * deckel, braue: 0.8, zorn: mische(-0.7, 0.5, haemmert), blickX: schaut * 0.7, blickY: -0.7 * deckel, mundBreit: 0.6 + 0.3 * haemmert, mundBogen: -0.5, mundAuf: Math.max(0.5 * deckel, haemmert * (0.35 + 0.4 * Math.abs(r))) });
}

/** Danach: Sie sitzt mit angezogenen Knien da, stützt den Kopf in die Hände und seufzt ab und zu. */
function sitzt(p: Pose, l: Lauf): void {
  const t = l.t + l.nummer * 1.3, seufzt = spur((t % 5.2) / 5.2, [0, 0], [0.62, 0], [0.74, 1], [0.86, 0.6], [1, 0]), schaut = welle(t * 0.11);
  lege(p, { beckenY: 0.3, beckenZ: -0.3 });
  p.beuge += 0.34 - seufzt * 0.16;
  p.stauch += atem(l) * 0.012 + seufzt * 0.03;
  p.kopfNick += 0.1 + seufzt * 0.14;
  p.kopfGier += schaut * 0.35;
  p.kopfRoll += 0.12 * welle(t * 0.07);
  for (const s of ['L', 'R'] as const) hand(p, s, { kopf: 1, kx: 0.66, ky: -0.62, kz: 0.72, ell: 0.15, auf: 0.5 });
  fuesse(p, { x: 1.3, z: 0.62, dreh: 0.3, knie: 0.35 });
  lege(p, { auge: 0.85 - seufzt * 0.6, lid: -0.8, blickX: schaut * 0.6, blickY: -0.35, zorn: -1, braue: 0.5, mundBreit: 0.6, mundBogen: -0.75, mundAuf: seufzt * 0.3 });
}

/** Auf dem Polster, die Füße auf den Pedalen. Alles, was im Flitzer geschieht, beginnt so. */
function imSitz(p: Pose, l: Lauf): void {
  lege(p, { beckenY: 0.32, beckenZ: -0.12, kipp: -0.05 });
  p.stauch += atem(l) * 0.008;
  fuesse(p, { x: 1.05, y: 0.1, z: 0.9, kipp: -0.45, dreh: 0.12, knie: 0.25 });
}
/** Am Steuer: vorgebeugt, je schneller, desto mehr, und es rüttelt an ihr. */
function faehrt(p: Pose, l: Lauf): void {
  const flott = klemme(l.tempo / FLITZER.tempo, 0, 1), rumpelt = Math.sin(l.zeit * 47) * flott, schaut = welle(l.t * 0.21) * (1 - flott);
  imSitz(p, l);
  p.beuge += 0.1 + flott * 0.2;
  p.stauch += rumpelt * 0.012;
  p.kopfNick += -0.06 - flott * 0.12 + rumpelt * 0.02;
  p.kopfGier += schaut * 0.5;
  for (const [s, g] of [['L', 1], ['R', -1]] as const) fasseAn(p, s, l.bau, LENKRAD.r * 0.95, LENKRAD.y + 0.02 + g * 0.01 * rumpelt, LENKRAD.z, { ell: 0.55, auf: 0.15 });
  lege(p, { auge: 1.05 + flott * 0.15, blickX: schaut * 0.6, braue: 0.25 + flott * 0.35, zorn: flott * 0.5, mundBreit: 0.9 + flott * 0.25, mundBogen: 0.75, mundAuf: 0.08 + flott * 0.34 });
}
/** Das ganze Auto hängt in der Hand, und sie sitzt noch darin: Sie duckt sich und wirft dann die Arme hoch, im selben Takt wie ohne Auto (`tempo` wie bei `zappeln`). */
function haengtImAuto(p: Pose, l: Lauf): void {
  const { holtAus: h, ruck: r } = strampeln(l.tempo), wild = 1 - 0.7 * h, w = l.t * 3.1, a = welle(w) * wild, b = welle(w + 0.25) * wild;
  imSitz(p, l);
  p.beuge += 0.1 + b * 0.12 + h * 0.3 - r * 0.2;
  p.brustGier += b * 0.32;
  p.kopfRoll -= a * 0.18;
  p.kopfNick -= 0.2 + r * 0.2 - h * 0.35;
  const arme = { x: 0.7 - h * 0.2, y: 0.45 - h * 0.35 + r * 0.4, z: 0.3, ell: 0.8, auf: 0.5 };
  hand(p, 'L', { ...arme, y: arme.y + a * 0.4, z: arme.z + b * 0.35 });
  hand(p, 'R', { ...arme, y: arme.y - a * 0.4, z: arme.z - b * 0.35 });
  lege(p, { auge: 1.35, blickY: 0.7, braue: 1, zorn: -0.9, mundBreit: 0.9, mundBogen: -0.3, mundAuf: 0.6 + b * 0.15 });
}

/** Schlüssel sind die Namen, die auch der Kern der Fangjagd verwendet. */
export const JAGDZUSTAENDE = {
  springt: { haltung: springt, haerte: 26, luft: true },
  faellt: { haltung: faellt, haerte: 15, luft: true },
  // `haengt`: Beim Aufprall federt sie nicht in den Knien, sie liegt ja.
  fliegt: { haltung: fliegt, haerte: 24, luft: true },
  liegt: { haltung: liegt, haerte: 22, haengt: true },
  zieht_hoch: { haltung: ziehtHoch, haerte: 30, haengt: true },
  klettert: { haltung: klettert, haerte: 22, haengt: true },
  schwimmt: { haltung: schwimmt, haerte: 14, haengt: true },
  // Die Namen setzt jagd/schlupf.ts zusammen. Hart, denn nach zwei Zehnteln ist alles vorbei; wer oben war, federt danach nach.
  springt_hinein: { haltung: springtHinein, haerte: 36, luft: true },
  springt_heraus: { haltung: springtHeraus, haerte: 36, luft: true },
  klettert_hinein: { haltung: (p: Pose, l: Lauf): void => klettertUeber(p, l, false), haerte: 36, luft: true },
  klettert_heraus: { haltung: (p: Pose, l: Lauf): void => klettertUeber(p, l, true), haerte: 36, luft: true },
  hebt_hinein: { haltung: (p: Pose, l: Lauf): void => hebtAn(p, l, false), haerte: 36, haengt: true },
  hebt_heraus: { haltung: (p: Pose, l: Lauf): void => hebtAn(p, l, true), haerte: 36, haengt: true },
  rutscht_hinein: { haltung: rutschtHinein, haerte: 36, haengt: true },
  rutscht_heraus: { haltung: rutschtHeraus, haerte: 36, haengt: true },
  quetscht: { haltung: quetscht, haerte: 18, haengt: true },
  kriecht: { haltung: kriecht, haerte: 18, haengt: true },
  rutscht: { haltung: rutscht, haerte: 18, haengt: true },
  knackt: { haltung: knackt, haerte: 17 },
  dreht_kurbel: { haltung: drehtKurbel, haerte: 17 },
  // Was mit dem Auto geschieht, spielt das Auto; sie federt darin nicht noch einmal für sich.
  faehrt: { haltung: faehrt, haerte: 18, haengt: true },
  haengt_im_auto: { haltung: haengtImAuto, haerte: 18, haengt: true },
  ...SABOTAGEHALTUNGEN,
  ...FLUCHTHALTUNGEN,
  ...RITTHALTUNGEN,
  // Nur im Bild: Für den Kern ist, wer im Glas sitzt, nicht mehr da.
  im_glas: { haltung: imGlas, haerte: 14, haengt: true },
  unangreifbar: { haltung: laufen, gangart: GANGARTEN.laufen, blinkt: true },
  ...BLATTHALTUNGEN,
  ...NETZHALTUNGEN,
  ...WANDHALTUNGEN,
  ...WASSERHALTUNGEN,
} as const satisfies Record<string, Zustandsart>;
