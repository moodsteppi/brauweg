/**
 * Was ein Mensch bei den fünf Sabotagen tut: am Schlüssel des Aufziehautos kurbeln, den ersten Dominostein anschieben, den Abzug der Laserpistole ziehen, den Fernseher anmachen, am Seil vom Motor reißen, und danach
 * zuschauen, was er angerichtet hat. Das `tempo` ist hier die Zeit seit dem Druck in Sekunden: Daraus rechnet sabotage/ablauf.ts, wo die Maschine gerade ist, und so
 * bleiben die Hände daran, auch wenn jemand erst mittendrin dazukommt.
 */
import { fernsehlage, KURBELN, laserlage, SEILZUG, seilzug, steinspitze, steinwinkel } from '../../jagd/modelle/sabotage/ablauf';
import { HAHNDREH } from '../../jagd/modelle/sabotage/badablauf';
import type { Koerperbau } from './figuren';
import { anstrengung, type Lauf, type Zustandsart } from './grundhaltung';
import { fuss, haende, hand, lege, type Pose, type Seite } from './pose';
import { klemme, mische, spur, stufe, welle } from './rechnen';

/** Hand an einen Punkt vor der Figur, in Metern; `x` zählt nach außen. */
const fasseAn = (p: Pose, s: Seite, bau: Koerperbau, x: number, y: number, z: number, mehr: { ell?: number; auf?: number; raum?: number } = {}): void =>
  hand(p, s, { raum: 1, rx: x / bau.bein, ry: y / bau.bein, rz: z / bau.bein, ...mehr });
/** So weit vor ihr ist, woran sie arbeitet (STREICHE und MASCHINEN im Kern). */
const SCHLUESSEL = { hoch: 0.6, vorn: 0.3, weit: 0.2 }, STEIN = { vorn: 0.32, hoch: 0.86 }, HOLM = { vorn: 0.45, hoch: 0.8, weit: 0.16 }, KNOPF = { vorn: 0.44, hoch: 0.95, tief: 0.11 }, GRIFF = { vorn: 0.56, hoch: 0.75 }, RAD = { hoch: 0.95, vorn: 0.4, weit: 0.27 };

/** Beide Hände an den Ohren des Schlüssels: Der ganze Oberkörper dreht mit, dann fasst sie schnell nach. */
function kurbelt(p: Pose, l: Lauf): void {
  const { bau } = l, t = l.tempo, u = (t - KURBELN.ab) / KURBELN.takt, n = klemme(Math.floor(u), 0, KURBELN.mal - 1), s = klemme(u - n, 0, 1);
  const dreht = stufe(0, 0.72, s), holt = stufe(0.74, 1, s) * (n < KURBELN.mal - 1 ? 1 : 0), w = mische(-1.15, 1.15, dreht - holt), los = stufe(KURBELN.ab + KURBELN.mal * KURBELN.takt - 0.04, KURBELN.ab + KURBELN.mal * KURBELN.takt + 0.08, t);
  lege(p, { beckenY: 0.7 - 0.05 * Math.sin(Math.PI * dreht), beckenZ: -0.24, roll: w * 0.1 });
  p.beuge += 0.5;
  p.brustGier -= w * 0.32;
  p.neige += w * 0.24;
  p.kopfNick -= 0.12;
  p.kopfRoll -= w * 0.2;
  const ab = Math.sin(Math.PI * holt) * 0.1;
  haende(p, { x: 0.8, y: 0.3, z: 0.3, ell: 0.6 });
  for (const [seite, g] of [['L', 1], ['R', -1]] as const) fasseAn(p, seite, bau, SCHLUESSEL.weit * Math.cos(w), SCHLUESSEL.hoch - g * SCHLUESSEL.weit * Math.sin(w), SCHLUESSEL.vorn - ab, { ell: 0.7, auf: 0.3, raum: 1 - los });
  fuss(p, 'L', { x: 1.55, z: 0.12, dreh: 0.4, knie: 0.5 });
  fuss(p, 'R', { x: 1.55, z: -0.5, kipp: 0.35, dreh: 0.4, knie: 0.5 });
  anstrengung(p, l, 0.5 + 0.3 * Math.sin(Math.PI * dreht));
  // Zuletzt reißt sie die Hände weg: Es fährt.
  if (los > 0.3) lege(p, { auge: 1.3, mundAuf: 0.45, mundBogen: 0.6, zorn: -0.3, braue: 0.7 });
}

/** Mit beiden Händen und dem ganzen Gewicht gegen den Stein: zweimal gibt er nur nach, beim dritten Mal kippt er. */
function schiebt(p: Pose, l: Lauf): void {
  const { bau } = l, t = l.tempo, w = steinwinkel(t)[0]!, spitze = steinspitze(0, w), fuss0 = steinspitze(0, 0);
  // So weit ist die Stelle, an der sie drückt, schon weg.
  const weg = (fuss0.z - spitze.z) * (STEIN.hoch / fuss0.y), druck = spur(t, [0, 0], [0.24, 0.35], [0.36, 1], [0.44, 0.4], [0.6, 1.1], [0.68, 0.5], [0.8, 1.3], [1, 1.1]), los = stufe(0.36, 0.7, w);
  lege(p, { beckenY: mische(0.9, 0.74, druck * 0.8), beckenZ: -0.3 * druck + weg * 0.5, kipp: 0.24 * druck });
  p.beuge += 0.12 + 0.2 * druck;
  p.kopfNick += 0.3 * druck * (1 - los) - 0.2 * los;
  p.stauch -= 0.03 * druck;
  haende(p, { x: 0.55, y: 0.35, z: 0.5, ell: 0.5, auf: 0.8 });
  for (const s of ['L', 'R'] as const) fasseAn(p, s, bau, 0.17, STEIN.hoch - 0.04 * druck, STEIN.vorn + weg, { ell: 0.45, auf: 0.95, raum: 1 - los });
  fuss(p, 'L', { x: 1.15, z: 0.3 + weg * 0.7, dreh: 0.1, knie: 0.3 });
  fuss(p, 'R', { x: 1.25, z: -0.72 - 0.12 * druck, kipp: 0.75, dreh: 0.25 });
  anstrengung(p, l, 0.35 + 0.5 * druck);
  if (los > 0.3) lege(p, { auge: 1.25, mundAuf: 0.4, mundBogen: 0.6, zorn: -0.2, braue: 0.7 });
}

/** Der Abzug ist so groß wie sie: beide Hände an den Holm, die Fersen in den Boden, und dann hängt sie sich mit dem ganzen Gewicht daran. */
function zieht(p: Pose, l: Lauf): void {
  const { bau } = l, t = l.tempo, { abzug } = laserlage(t), haengt = stufe(0.1, 0.7, t), ruck = stufe(0.42, 0.9, t), zittert = welle(l.t * 9) * 0.012 * haengt * (1 - ruck);
  lege(p, { beckenY: mische(0.94, 0.72, haengt) - ruck * 0.06, beckenZ: -0.14 - 0.12 * haengt - 0.1 * ruck, kipp: -0.2 * haengt - 0.3 * ruck });
  p.beuge += 0.18 * haengt - 0.12 * ruck;
  p.kopfNick += 0.3 * ruck - 0.1 * haengt;
  p.kopfGier += zittert * 6;
  for (const s of ['L', 'R'] as const) fasseAn(p, s, bau, HOLM.weit + zittert, HOLM.hoch + 0.05 * abzug, HOLM.vorn - 0.32 * abzug, { ell: 0.4 + 0.5 * ruck, auf: 0.25 });
  // Ein Fuß stemmt sich vorn gegen den Boden, der andere rutscht nach.
  fuss(p, 'L', { x: 1.25, z: 0.42 + 0.1 * haengt, kipp: -0.35 * haengt, dreh: 0.15, knie: 0.2 });
  fuss(p, 'R', { x: 1.3, z: mische(-0.1, 0.24, haengt), kipp: -0.2 * haengt, dreh: 0.3, knie: 0.3 });
  anstrengung(p, l, 0.45 + 0.5 * ruck);
}

/** Der Knopf ist so groß wie sein Kopf und sitzt auf Augenhöhe: beide Hände flach darauf, auf die Zehen, und mit dem ganzen Gewicht hinein. */
function drueckt(p: Pose, l: Lauf): void {
  const { bau } = l, t = l.tempo, { knopf } = fernsehlage(t, false, 9), da = stufe(0, 0.12, t), los = stufe(0.6, 0.78, t), druck = knopf * (1 - los);
  lege(p, { beckenY: mische(0.94, 0.86, druck), beckenZ: -0.16 * da + 0.1 * druck, kipp: 0.16 * druck, wurzelY: 0.05 * druck });
  p.beuge += 0.06 + 0.16 * druck;
  p.kopfNick -= 0.16 - 0.3 * druck;
  p.stauch -= 0.03 * druck;
  haende(p, { x: 0.6, y: 0.5, z: 0.4, ell: 0.6, auf: 0.9 });
  for (const s of ['L', 'R'] as const) fasseAn(p, s, bau, 0.13, KNOPF.hoch, KNOPF.vorn + KNOPF.tief * knopf, { ell: 0.5 - 0.25 * druck, auf: 1, raum: da * (1 - los) });
  fuss(p, 'L', { x: 1.15, z: 0.22, kipp: 0.35 * druck, dreh: 0.1, knie: 0.3 });
  fuss(p, 'R', { x: 1.2, z: -0.42 - 0.08 * druck, kipp: 0.7 * da, dreh: 0.2 });
  anstrengung(p, l, 0.3 + 0.5 * druck);
  if (los > 0.3) lege(p, { auge: 1.25, mundAuf: 0.4, mundBogen: 0.6, zorn: -0.2, braue: 0.7 });
}

/** Eine Hand stemmt sich gegen das Gehäuse, die andere reißt am Seil: Der ganze Körper wirft sich herum, und beim dritten Mal fliegt der Arm hoch. */
function reisst(p: Pose, l: Lauf): void {
  const { bau } = l, t = l.tempo, zug = seilzug(t), [erster, , dritter] = SEILZUG.ab, los = stufe(dritter + SEILZUG.reisst, dritter + SEILZUG.reisst + 0.12, t);
  // Vor jedem Zug beugt sie sich weit vor.
  const holt = (1 - zug) * Math.max(...SEILZUG.ab.map((ab) => stufe(ab - 0.2, ab - 0.04, t) * (1 - stufe(ab, ab + 0.12, t))));
  lege(p, { beckenY: mische(0.92, 0.78, holt) - 0.05 * zug, beckenZ: 0.06 * holt - 0.24 * zug, kipp: 0.3 * holt - 0.26 * zug, wurzelY: 0.06 * zug });
  p.beuge += 0.2 + 0.24 * holt - 0.16 * zug;
  p.brustGier -= 0.6 * zug - 0.25 * holt;
  p.kopfGier += 0.35 * zug;
  p.kopfNick += 0.14 * holt - 0.18 * zug;
  p.stauch -= 0.03 * holt;
  haende(p, { x: 0.6, y: 0.35, z: 0.3, ell: 0.6 });
  fasseAn(p, 'L', bau, 0.24, 0.72, 0.4, { ell: 0.5, auf: 0.8, raum: stufe(0, erster, t) * (1 - los) });
  fasseAn(p, 'R', bau, 0.04 + 0.1 * zug, GRIFF.hoch + 0.12 * zug, GRIFF.vorn - SEILZUG.weit * zug, { ell: 0.45 + 0.6 * zug, auf: 0.1, raum: stufe(0, erster - 0.04, t) * (1 - los) });
  fuss(p, 'L', { x: 1.25, z: 0.34, kipp: -0.2 * zug, dreh: 0.15, knie: 0.3 });
  fuss(p, 'R', { x: 1.35, z: -0.4 - 0.1 * zug, kipp: 0.3 * holt, dreh: 0.5, knie: 0.3 });
  anstrengung(p, l, 0.35 + 0.6 * zug);
  if (los > 0.3) lege(p, { auge: 1.3, mundAuf: 0.5, mundBogen: 0.6, zorn: -0.3, braue: 0.8 });
}

/** Danach: erst weggeduckt mit den Händen an den Ohren, dann schaut sie mit offenem Mund hin. `tempo`: Sekunden, bis es kracht; danach negativ. */
function staunt(p: Pose, l: Lauf): void {
  const bis = l.tempo, duckt = stufe(1.5, 1, bis) * stufe(-0.55, -0.1, bis), bebt = Math.exp(-4 * Math.abs(Math.min(0, bis))) * (bis < 0 ? 1 : 0), freut = stufe(-0.5, -0.8, bis), huepft = freut * Math.max(0, welle(l.t * 1.9));
  lege(p, { beckenY: mische(0.96, 0.66, duckt), kipp: -0.06 + 0.12 * duckt - 0.14 * bebt, wurzelY: huepft * 0.22 });
  p.beuge += 0.34 * duckt;
  p.stauch += 0.02 - 0.05 * duckt + 0.04 * huepft;
  p.kopfNick += 0.12 * duckt - 0.1 * freut;
  haende(p, { x: 0.42, y: mische(-0.3, 0.9, freut), z: 0.35, ell: 0.6 + freut * 0.4 });
  if (freut < 0.5) for (const s of ['L', 'R'] as const) hand(p, s, { kopf: 1 - freut, kx: 0.98, ky: mische(-0.42, 0.02, duckt), kz: mische(0.6, 0.1, duckt), ell: 0.6, auf: 0.6 });
  fuss(p, 'L', { x: 1.3, z: 0.14, dreh: 0.25, knie: 0.3 });
  fuss(p, 'R', { x: 1.3, z: -0.2, dreh: 0.25, knie: 0.3 });
  lege(p, { auge: mische(1.35, 0.25, duckt * 0.8), braue: 0.9, zorn: mische(-0.6, 0.4, duckt), blickY: 0.2, mundBreit: mische(0.7, 1.15, freut), mundBogen: mische(0.1, 1, freut), mundAuf: mische(0.55, 0.65, freut) });
}

/** An einem Rad in Brusthöhe: Beide Hände gehen mit dem Kranz, dann fassen sie nach. Nach dem dritten Mal lässt sie los und weicht zurück, denn jetzt zittert der Zeiger. */
function drehtRad(p: Pose, l: Lauf): void {
  const { ab, dreht, weit } = HAHNDREH, t = l.tempo, n = Math.max(0, ab.filter((a) => a <= t).length - 1), zieht = stufe(ab[n]!, ab[n]! + dreht, t), naechster = ab[n + 1];
  const holt = naechster === undefined ? 0 : stufe(ab[n]! + dreht, naechster, t), w = weit * (zieht - holt - 0.5), fertig = ab.at(-1)! + dreht, los = stufe(fertig, fertig + 0.16, t), kraft = Math.sin(Math.PI * zieht);
  lege(p, { beckenY: 0.86 - 0.06 * kraft, beckenZ: -0.16 - 0.1 * los, roll: -w * 0.07 * (1 - los) });
  p.beuge += 0.14 - 0.2 * los;
  p.brustGier += w * 0.16 * (1 - los);
  p.neige -= w * 0.16 * (1 - los);
  p.kopfNick -= 0.16 + 0.2 * los;
  haende(p, { x: 0.7, y: 0.45, z: 0.35, ell: 0.5, auf: 0.5 });
  // Von ihr aus dreht es rechts herum: Die linke Hand geht hinauf, die rechte hinunter.
  for (const [seite, g] of [['L', 1], ['R', -1]] as const) fasseAn(p, seite, l.bau, RAD.weit * Math.cos(w), RAD.hoch + g * RAD.weit * Math.sin(w), RAD.vorn - 0.09 * Math.sin(Math.PI * holt), { ell: 0.6, auf: 0.2, raum: 1 - los });
  fuss(p, 'L', { x: 1.5, z: 0.14, dreh: 0.35, knie: 0.4 });
  fuss(p, 'R', { x: 1.5, z: -0.42, kipp: 0.25, dreh: 0.35, knie: 0.4 });
  anstrengung(p, l, 0.45 + 0.4 * kraft);
  if (los > 0.3) lege(p, { auge: 1.35, blickY: -0.4, mundAuf: 0.4, mundBogen: 0.3, zorn: -0.4, braue: 0.9 });
}

export const SABOTAGEHALTUNGEN = {
  kurbelt: { haltung: kurbelt, haerte: 30 },
  dreht_rad: { haltung: drehtRad, haerte: 30 },
  schiebt: { haltung: schiebt, haerte: 26 },
  zieht_ab: { haltung: zieht, haerte: 26 },
  drueckt: { haltung: drueckt, haerte: 28 },
  reisst: { haltung: reisst, haerte: 32 },
  staunt: { haltung: staunt, haerte: 18 },
} as const satisfies Record<string, Zustandsart>;
