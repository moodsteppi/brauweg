/**
 * Im großen Aquarium, ganz unter Wasser. Anders als in der Badewanne (schwimmen.ts) geht es hier in alle Richtungen, und es gibt dafür nur EINE Haltung: Wohin sich der Leib legt,
 * folgt allein der gemessenen Bewegung (`tempo`, `steigt`, `dreht`). So gibt es zwischen Stehen, Schwimmen, Steigen und Sinken keinen Wechsel, an dem etwas rucken könnte.
 *
 * Gedreht wird um die Hüfte, und die hängt immer etwas über dem Ort der Figur: Dicht über dem Kies liegt man auch waagerecht noch frei.
 */
import { Euler, Quaternion, Vector3 } from 'three';

import { strampeln } from '../strampeln';
import { atem, type Lauf, type Zustandsart } from './grundhaltung';
import { fuesse, fuss, haende, hand, lege, type Pose, type Seite } from './pose';
import { klemme, mische, spur, stufe, welle } from './rechnen';

const SEITEN: readonly (readonly [Seite, 1 | -1])[] = [['L', 1], ['R', -1]];
/** So oft je Sekunde zieht man durch, und so oft schlagen die Beine. */
const ZUG = 0.85, BEINSCHLAG = 2.1;
/** So hoch (m) hängt die Hüfte über dem Ort der Figur, mindestens. */
const HUEFTE = 0.55;

/** Alles treibt ein wenig, auch wer nichts tut, und jeder in seinem eigenen Takt. */
const schaukelt = (l: Lauf, tempo: number, ab = 0): number => welle(l.zeit * tempo + l.nummer * 0.37 + ab);
function schwebt(p: Pose, l: Lauf): void {
  const b = l.bau.bein;
  lege(p, { beckenY: 1, wurzelY: Math.max(0, HUEFTE / b - 1) + (0.035 * schaukelt(l, 0.31)) / b, treibt: 1 });
  p.stauch += atem(l) * 0.01;
}

const dreht = new Quaternion(), winkel = new Euler(), stelle = new Vector3();
/**
 * Eine Hand an einen festen Punkt neben der Figur, in Metern von ihrem Ort aus; `x` zählt nach links. Eine Hand „im Raum“ dreht sich sonst mit dem ganzen Leib, und der liegt hier schräg:
 * Erst rufen, wenn er fertig gekippt ist.
 */
function greiftNach(p: Pose, s: Seite, b: number, x: number, y: number, z: number, mehr: { ell?: number; auf?: number } = {}): void {
  stelle.set(x / b - p.wurzelX, y / b - p.wurzelY - 1, z / b - p.wurzelZ).applyQuaternion(dreht.setFromEuler(winkel.set(p.kipp, p.gier, p.roll)).invert());
  hand(p, s, { raum: 1, rx: stelle.x * (s === 'L' ? 1 : -1), ry: stelle.y + 1, rz: stelle.z, ...mehr });
}

/** Ein Zug der Arme, 0 bis 1: gestreckt gleiten, weit hinausziehen, vor der Brust wieder nach vorn. */
const ZUEGE = {
  x: [[0, 0.16], [0.28, 0.16], [0.52, 0.98], [0.72, 0.5], [0.84, 0.24], [1, 0.16]],
  y: [[0, 0.95], [0.28, 0.95], [0.52, 0.28], [0.72, -0.28], [0.84, 0.2], [1, 0.95]],
  z: [[0, 0.1], [0.28, 0.1], [0.52, 0.2], [0.72, 0.42], [0.84, 0.52], [1, 0.1]],
} as const;

/** Schwimmt, steigt, sinkt und treibt. */
function taucht(p: Pose, l: Lauf): void {
  const { bau, steigt } = l, vogel = bau.schmuck === 'pinguin', teig = bau.schmuck === 'churro';
  const flott = stufe(0.25, 1.5, Math.hypot(l.tempo, Math.max(0, steigt))), sinkt = stufe(0.2, 1, -steigt) * (1 - stufe(0.3, 1.3, l.tempo));
  // Der Leib zeigt dorthin, wohin es geht. Beim Sinken schaut er nur wenig hinab: Kopfüber sähe man sein Gesicht nie.
  const hin = klemme(Math.atan2(Math.max(0.001, l.tempo), Math.max(steigt, -0.3 * l.tempo)), 0, 1.72);
  const liegt = stufe(0.5, 1.4, hin) * flott, w = l.zeit * ZUG + l.nummer * 0.21, u = w - Math.floor(w), zieht = spur(u, [0.24, 0], [0.5, 1], [0.8, 0]) * flott, kurve = klemme(l.dreht * 0.2, -0.55, 0.55) * flott;
  schwebt(p, l);
  p.kipp += mische(0.14 + 0.05 * schaukelt(l, 0.23), hin * 0.98, flott) - 0.16 * sinkt + (teig ? 0.16 * welle(w * 2) * flott : 0);
  p.roll += -kurve + 0.06 * schaukelt(l, 0.19, 0.3) * (1 - flott);
  p.beckenGier += 0.1 * welle(l.zeit * BEINSCHLAG) * flott;
  p.beuge += mische(0.1, -0.16, liegt) + zieht * 0.14;
  p.kopfNick -= liegt * 0.86 + zieht * 0.08 - 0.1 * sinkt;
  p.kopfGier += kurve * 0.5;
  p.kopfRoll += kurve * 0.3;
  for (const [s, m] of SEITEN) {
    const treibt = { x: 0.74 + 0.08 * schaukelt(l, 0.37, m * 0.12), y: -0.34 + 0.16 * schaukelt(l, 0.43, m * 0.2), z: 0.3 + 0.12 * schaukelt(l, 0.29, m * 0.1) };
    const f = vogel
      // Pinguine fliegen unter Wasser: Beide Flossen schlagen zugleich.
      ? { x: 0.95 - 0.16 * Math.abs(welle(w * 2)), y: 0.18 - 0.34 * liegt, z: 0.62 * welle(w * 2) }
      : { x: spur(u, ...ZUEGE.x), y: spur(u, ...ZUEGE.y), z: spur(u, ...ZUEGE.z) };
    hand(p, s, { x: mische(treibt.x, f.x, flott), y: mische(treibt.y, f.y, flott) + 0.75 * sinkt, z: mische(treibt.z, f.z, flott), ell: 0.45, auf: 0.35 * (1 - flott) });
    const schlag = welle(l.zeit * (flott > 0 ? BEINSCHLAG : 1) + (m > 0 ? 0 : 0.5)), ruht = schaukelt(l, 0.5, m * 0.25);
    fuss(p, s, { x: 1.25, y: mische(0.1 + 0.07 * ruht, 0.04 + 0.05 * Math.abs(schlag), flott) + 0.1 * sinkt, z: mische(0.06 + 0.2 * ruht, (teig ? 0.3 * welle(w * 2 - 0.2) : 0.34 * schlag), flott), kipp: mische(0.55, 1.2, flott), dreh: 0.16, knie: 0.15 });
  }
  lege(p, { auge: 1.16, blickY: mische(0.05, 0.25, liegt) - 0.35 * sinkt, braue: 0.45, mundBreit: mische(0.8, 0.95, flott), mundBogen: 0.75, mundAuf: 0.1 + 0.1 * zieht });
}

/** Auf dem Kies: große, langsame Sätze, zwischen zwei Schritten schwebt er. Die Arme rudern mit. */
function laeuftAmGrund(p: Pose, l: Lauf): void {
  const flott = stufe(0.1, 0.8, l.tempo), w = l.zeit * 0.95, satz = Math.abs(welle(w * 0.5)), m = welle(w * 0.5);
  lege(p, { treibt: 1, beckenY: 0.95, wurzelY: (0.1 * satz * flott + 0.02 * (1 + schaukelt(l, 0.3)) * (1 - flott)) / l.bau.bein });
  p.stauch += 0.02 * satz * flott + atem(l) * 0.01;
  p.kipp += 0.2 * flott;
  p.beuge += 0.06 + 0.1 * flott;
  p.roll += 0.05 * m * flott - klemme(l.dreht * 0.1, -0.2, 0.2);
  p.brustGier -= 0.24 * m * flott;
  p.kopfNick -= 0.2 * flott;
  for (const [s, g] of SEITEN) {
    const vor = g * m * flott;
    fuss(p, s, { x: 1.1, y: 0.26 * Math.max(0, vor) * satz + 0.05 * satz * flott, z: 0.5 * vor, kipp: 0.5 * Math.max(0, -vor), knie: 0.15 });
    hand(p, s, { x: 0.72 + 0.1 * schaukelt(l, 0.3, g * 0.2), y: -0.3 + 0.14 * schaukelt(l, 0.4, g * 0.1), z: 0.2 - 0.5 * vor, ell: 0.5, auf: 0.2 });
  }
  lege(p, { auge: 1.12, braue: 0.4, mundBreit: 0.8, mundBogen: 0.7, mundAuf: 0.08 });
}

/** Hier hat die Hand die Flosse, vom Ort der Figur aus, in Metern: Wer den Fisch zeichnet, legt die Figur so hin, dass seine Flosse dort ist. */
export const FLOSSENGRIFF = { x: 0, y: 0.38, z: 0.5 } as const;
/** Eine Hand an der Flosse, der Leib weht hinterher. In der Kurve schwingen die Beine nach außen. */
function amFisch(p: Pose, l: Lauf): void {
  const { bau } = l, flott = klemme(l.tempo / 5, 0, 1), kurve = klemme(l.dreht * 0.3, -0.7, 0.7), hebt = klemme(l.steigt * 0.16, -0.3, 0.35), weht = 0.07 * welle(l.zeit * 1.7 + l.nummer * 0.2), neigt = mische(0.95, 1.34, flott) - hebt;
  // Kurze und lange Leiber hängen verschieden weit hinter der Flosse: Gerechnet wird von der Hand zurück bis zur Hüfte. Die Schulter ist über der Flosse, sonst läge die Hand in der Luftblase vor dem Gesicht.
  const zurueck = bau.rumpf * 0.9 * Math.sin(neigt) + bau.arm * 0.8, hinab = bau.rumpf * 0.9 * Math.cos(neigt) - bau.arm * 0.62;
  lege(p, { treibt: 1, beckenY: 1, reich: 0.35, wurzelY: (FLOSSENGRIFF.y - hinab) / bau.bein - 1, wurzelZ: (FLOSSENGRIFF.z - zurueck) / bau.bein, wurzelX: (bau.schulter * 0.75 + kurve * 0.05) / bau.bein });
  p.kipp += neigt + weht;
  p.roll += -kurve * 0.5 + 0.16;
  p.gier += kurve * 0.24;
  p.beuge -= 0.1 + weht;
  p.beckenGier += kurve * 0.3;
  p.kopfNick -= neigt * 0.68;
  p.kopfGier -= kurve * 0.3;
  greiftNach(p, 'R', bau.bein, FLOSSENGRIFF.x, FLOSSENGRIFF.y, FLOSSENGRIFF.z, { ell: 0.3, auf: 0.1 });
  // Der freie Arm steuert mit wie ein Flügel.
  hand(p, 'L', { x: 0.9, y: -0.3 - 0.3 * flott + 0.1 * weht, z: 0.16 + 0.22 * welle(l.zeit * 1.1) + kurve * 0.4, ell: 0.5, auf: 0.5 });
  for (const [s, m] of SEITEN) fuss(p, s, { x: 1.2 + kurve * 0.9 * m, y: 0.05, z: 0.3 * welle(l.zeit * 2.9 + (m > 0 ? 0 : 0.5)) * mische(0.5, 1, flott), kipp: 1.25, dreh: 0.12, knie: 0.15 });
  lege(p, { auge: 1.25, braue: 0.8, mundBreit: 1.2, mundBogen: 1, mundAuf: 0.25 + 0.3 * flott + 0.05 * welle(l.zeit * 1.9) });
}

/** So lange (s) zappelt man, ehe es nachlässt. Der Kern löst danach selbst. */
const ZAPPELT = 0.72;
/** An die Qualle gekommen: Alle viere stehen ab und zittern, dann sackt er zusammen und blinzelt. */
function elektrisiert(p: Pose, l: Lauf): void {
  const strom = stufe(0, 0.16, l.t) * (1 - stufe(ZAPPELT, ZAPPELT + 0.2, l.t)), z = Math.sin(l.t * 92), y = Math.sin(l.t * 69 + 1), matt = 1 - strom;
  schwebt(p, l);
  p.strom = strom;
  p.kipp += mische(0.3, -0.16, strom) + 0.05 * y * strom;
  p.roll += (0.06 * z + 0.18 * welle(l.t * 1.6)) * strom;
  p.gier += 0.12 * y * strom;
  p.beuge += 0.34 * matt;
  p.stauch += 0.07 * strom;
  p.kopfNick += 0.24 * matt - 0.2 * strom;
  p.kopfRoll += 0.16 * y * strom + 0.25 * welle(l.t * 1.4) * matt;
  for (const [s, g] of SEITEN) {
    hand(p, s, { x: mische(0.55, 0.9, strom), y: mische(-0.5, 0.36 + 0.14 * z * g, strom), z: 0.2 + 0.12 * y * strom, ell: 0.5, auf: 0.5, finger: strom });
    fuss(p, s, { x: 1.2 + 0.9 * strom, y: 0.1 + 0.14 * strom * Math.max(0, g * y), z: 0.14 * g * z * strom, kipp: mische(0.7, 0.1, strom), dreh: 0.3, knie: 0.4 * strom });
  }
  lege(p, { auge: mische(0.7, 1.5, strom), lid: -1, braue: mische(0.2, 1, strom), zorn: -0.8, mundBreit: mische(0.7, 1.3, strom), mundBogen: -0.4, mundAuf: mische(0.15, 0.75 + 0.1 * z, strom), flau: 0.5 * matt });
}

/** Die Druckwelle der Faust erwischt ihn: Er überschlägt sich einmal rückwärts, immer langsamer, und rudert sich wieder gerade. */
function wirbelt(p: Pose, l: Lauf): void {
  const u = klemme(l.t / 1.15, 0, 1), um = (1 - (1 - u) ** 2 + stufe(0, 1, u)) / 2, klein = spur(u, [0, 0], [0.2, 1], [0.65, 0.6], [1, 0]), r = welle(l.t * 2.3) * (1 - u * 0.5);
  schwebt(p, l);
  p.kipp -= 2 * Math.PI * um - 0.14;
  p.wurzelY += (0.32 * klein) / l.bau.bein;
  p.roll += 0.3 * r * (1 - u);
  p.beuge += 0.45 * klein;
  p.kopfNick += 0.25 * klein;
  for (const [s, g] of SEITEN) {
    hand(p, s, { x: 0.9, y: 0.25 + 0.5 * g * r, z: 0.1 + 0.4 * r, ell: 0.6, auf: 0.5, finger: 1 });
    fuss(p, s, { x: 1.35, y: 0.1 + 0.35 * klein, z: 0.3 * klein - 0.3 * g * r, kipp: 0.5, knie: 0.3 });
  }
  lege(p, { auge: 1.4, lid: -1, braue: 1, zorn: -0.7, mundBreit: 0.8, mundBogen: -0.5, mundAuf: 0.55 * (1 - u) + 0.1 });
}

/** In der Hand, im selben Takt wie an der Luft (`tempo` wie bei `zappeln`), nur zäher: Arme und Beine ziehen ihren Weg durchs Wasser. */
function zappeltNass(p: Pose, l: Lauf): void {
  const { holtAus: h, ruck: r } = strampeln(l.tempo), wild = 1 - 0.6 * h, w = l.t * 1.5, a = welle(w) * wild, b = welle(w + 0.25) * wild;
  lege(p, { treibt: 1, roll: a * 0.22, kipp: 0.14 + b * 0.16 + h * 0.34 - r * 0.55, gier: a * 0.26 });
  p.beuge += 0.14 + h * 0.46 - r * 0.42;
  p.stauch += r * 0.08 - h * 0.08;
  p.brustGier += b * 0.36;
  p.beckenGier -= b * 0.36;
  p.kopfNick += h * 0.28 - r * 0.4;
  p.kopfRoll -= a * 0.2;
  for (const [s, g] of SEITEN) {
    hand(p, s, { x: 0.9 - h * 0.4, y: 0.05 - h * 0.3 + r * 0.6 + g * a * 0.55, z: 0.3 + h * 0.2 + g * b * 0.45, ell: 0.7, auf: 0.3 });
    fuss(p, s, { x: 1.3 - h * 0.2 + r * 0.3, y: 0.16 + h * 0.32 - r * 0.12 + g * b * 0.1, z: h * 0.3 - r * 0.2 + g * a * 0.6, kipp: 0.7 + r * 0.4, knie: 0.2 + h * 0.2 });
  }
  lege(p, { auge: mische(1.25, 0.1, h), lid: 0.7, braue: 0.5 - h * 0.8, zorn: mische(-0.6, 0.9, h), mundBreit: 0.9, mundBogen: -0.4, mundAuf: 0.6 - h * 0.45 + b * 0.12 });
}

/** Hier ist ihr Schloss, vom Ort der Figur aus (m). */
const SCHLOSS = { y: 0.46, z: 0.42 } as const;
/** An einer Kiste: Die Hände am Schloss, die Beine treiben nach hinten weg und paddeln, damit er davor bleibt. */
function knacktNass(p: Pose, l: Lauf): void {
  const { bau } = l, ruettelt = welle(l.t * 0.9), paddelt = (m: number): number => welle(l.zeit * 0.8 + (m > 0 ? 0 : 0.5)), neigt = 0.62 + 0.06 * schaukelt(l, 0.27);
  lege(p, { treibt: 1, beckenY: 1, reich: 0.3, wurzelY: Math.max(0.28, SCHLOSS.y + bau.arm * 0.3 - bau.rumpf * 0.9 * Math.cos(neigt)) / bau.bein - 1, wurzelZ: (SCHLOSS.z - bau.arm * 0.85 - bau.rumpf * 0.9 * Math.sin(neigt)) / bau.bein, kipp: neigt, roll: 0.05 * schaukelt(l, 0.21) });
  p.beuge += 0.04;
  p.kopfNick -= neigt * 0.55 - 0.04 * ruettelt;
  p.kopfRoll += 0.16 + 0.05 * ruettelt;
  for (const [s, m] of SEITEN) {
    greiftNach(p, s, bau.bein, m * 0.07, SCHLOSS.y + 0.03 * m * ruettelt, SCHLOSS.z, { ell: 0.3, auf: 0.2 });
    fuss(p, s, { x: 1.3, y: 0.08, z: -0.1 + 0.24 * paddelt(m), kipp: 1, dreh: 0.2, knie: 0.2 });
  }
  lege(p, { auge: 1, blickY: -0.35, blickX: 0.12 * ruettelt, zorn: 0.35, braue: 0.1, mundBreit: 0.55, mundBogen: 0.15, mundAuf: 0.06 });
}

/** Wieder an der Luft: Er schüttelt sich wie ein Hund, vom Kopf abwärts. Danach tropft er nur noch (jagd/modelle/luftblase.ts). */
function schuettelt(p: Pose, l: Lauf): void {
  const u = klemme(l.t / 0.7, 0, 1), kraft = stufe(0, 0.12, u) * (1 - stufe(0.6, 1, u)), z = Math.sin(l.t * 42);
  p.beuge += 0.22 * kraft;
  p.beckenY -= 0.08 * kraft;
  p.kopfGier += 0.5 * z * kraft;
  p.brustGier += 0.26 * Math.sin(l.t * 42 - 0.8) * kraft;
  p.beckenGier += 0.14 * Math.sin(l.t * 42 - 1.6) * kraft;
  fuesse(p, { x: 1.2, knie: 0.15 });
  haende(p, { x: 0.2 + 0.5 * kraft, y: -0.93 + 0.35 * kraft, ell: 0.4, auf: 0.3 * kraft });
  lege(p, { auge: 1 - 0.95 * kraft, lid: 0.8, mundBreit: 0.9, mundBogen: 0.5 });
}

export const WASSERHALTUNGEN = {
  taucht: { haltung: taucht, haerte: 7, haengt: true },
  laeuft_am_grund: { haltung: laeuftAmGrund, haerte: 7, haengt: true },
  haengt_am_fisch: { haltung: amFisch, haerte: 11, haengt: true },
  elektrisiert: { haltung: elektrisiert, haerte: 17, haengt: true },
  wirbelt: { haltung: wirbelt, haerte: 16, haengt: true },
  zappelt_nass: { haltung: zappeltNass, haerte: 10, haengt: true },
  knackt_nass: { haltung: knacktNass, haerte: 9, haengt: true },
  schuettelt: { haltung: schuettelt, haerte: 18 },
} as const satisfies Record<string, Zustandsart>;
