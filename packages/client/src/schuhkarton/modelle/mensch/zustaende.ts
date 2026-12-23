/**
 * Was die Figur in jedem Zustand tut. Jede Funktion beschreibt nur die Zielhaltung zu einem Zeitpunkt;
 * das weiche Hinüberkommen macht pose.ts, das Setzen der Füße gang.ts.
 */
import { GANGARTEN, type Gang, type Gangart } from './gang';
import type { Koerperbau } from './figuren';
import { fuesse, fuss, haende, hand, lege, type Pose, type Seite } from './pose';
import { klemme, mische, spur, stufe, welle, wuerfel } from './rechnen';

export interface Lauf {
  /** Sekunden seit Beginn des Zustands. */
  t: number;
  /** Sekunden seit dem Bau der Figur, für Atem und Umherschauen. */
  zeit: number;
  gang: Gang;
  bau: Koerperbau;
  nummer: number;
}

export interface Zustandsart {
  haltung: (p: Pose, l: Lauf) => void;
  gangart?: Gangart;
  /** Laufrichtung, wenn die Figur auf der Stelle läuft und niemand sie bewegt (Vorschau). */
  vorzeichen?: -1 | 1;
  /** Wie hart der Übergang hinein ist; kleiner = langsamer. */
  haerte?: number;
  /** Wie weit die Arme eine Geste mitmachen dürfen, 0 bis 1. */
  geste?: number;
  /** Augen zu: kein Blinzeln, kein Umherschauen. */
  blind?: boolean;
}

const atem = (l: Lauf, tempo = 0.28): number => welle(l.zeit * tempo * l.bau.takt + l.nummer * 0.37);

/** Kleine Blicke zur Seite, alle paar Sekunden ein neuer. Das nimmt dem Stehen das Puppenhafte. */
function umschauen(p: Pose, l: Lauf, stark = 1): void {
  const takt = l.zeit * 0.42 * l.bau.takt + l.nummer * 3.3, n = Math.floor(takt), w = stufe(0, 0.16, takt - n);
  const ziel = (k: number): number => { const r = wuerfel(k + l.nummer * 17); return r < 0.4 ? 0 : (r - 0.7) * 2.4; };
  const g = mische(ziel(n - 1), ziel(n), w) * stark;
  p.kopfGier += g * 0.75;
  p.blickX += g * 0.8;
}

function stehen(p: Pose, l: Lauf): void {
  const a = atem(l), last = welle(l.zeit * 0.09 + l.nummer * 0.31);
  p.stauch += a * 0.014;
  p.beckenX += last * 0.05;
  p.beckenRoll += last * 0.05;
  p.neige -= last * 0.05;
  p.kopfRoll += last * 0.05;
  haende(p, { y: -0.93 + a * 0.012, x: 0.2 + a * 0.015 });
  umschauen(p, l);
}

/** Füße, Becken und Gegenschwung aus dem Gang. `arm` ist die Weite des Armschwungs. */
function gehen(p: Pose, l: Lauf, arm: number, wippen = 1): void {
  const g = l.gang, B = l.bau.bein, H = l.bau.huefte, w = g.anteil;
  g.fuesse.forEach((f, i) => {
    const aussen = i === 0 ? 1 : -1, s: Seite = i === 0 ? 'L' : 'R';
    fuss(p, s, {
      x: mische(1, g.spur, w) + (aussen * f.x * w) / H,
      y: (f.y / B) * w, z: (f.z / B) * w, kipp: f.kipp * w, dreh: 0.08 + aussen * f.dreh * w,
    });
  });
  // 1 = ein Bein steht gerade unter dem Körper. Beim Gehen ist man dort am höchsten, beim Rennen am tiefsten.
  const mitte = Math.cos((g.phase - g.boden / 2) * Math.PI * 4), schritt = Math.cos((g.phase - g.boden / 2 + 0.25) * Math.PI * 2);
  const halb = g.weite / 2 / B;
  p.beckenY = mische(p.beckenY, Math.sqrt(Math.max(0.5, 1.02 - halb * halb)) - 0.02 + mitte * mische(0.025, -0.075, g.flug) * wippen, w);
  p.stauch += w * -mitte * 0.03 * g.flug * l.bau.schwung;
  p.beckenGier += -schritt * 0.2 * w * g.richtungZ;
  p.brustGier += schritt * 0.22 * w * g.richtungZ;
  p.beckenX += Math.cos((g.phase - g.boden / 2) * Math.PI * 2) * 0.06 * w * (1 - g.flug * 0.6);
  p.neige += Math.cos((g.phase - g.boden / 2) * Math.PI * 2) * 0.06 * w * l.bau.schwung;
  if (arm > 0) {
    const weit = arm * w * mische(0.55, 1, g.flug) * g.richtungZ;
    for (const [s, m] of [['L', -1], ['R', 1]] as const) {
      const z = schritt * m * weit;
      hand(p, s, {
        x: mische(0.2, 0.16, w), z: 0.08 + z * 0.75 + g.flug * w * 0.15,
        y: mische(-0.93, mische(-0.84, -0.42, g.flug) + Math.max(0, z) * 0.3, w), ell: 0,
      });
    }
  }
}

function laufen(p: Pose, l: Lauf): void {
  if (l.gang.anteil < 0.98) stehen(p, l);
  gehen(p, l, 0.85);
  const w = l.gang.anteil, f = l.gang.flug;
  p.beuge += w * mische(0.06, 0.2, f) * l.gang.richtungZ;
  p.kopfNick -= w * f * 0.05;
  p.mundAuf += w * f * 0.18;
  p.braue += w * 0.1;
}

function schleichen(p: Pose, l: Lauf): void {
  gehen(p, l, 0, 0.6);
  const s = Math.cos((l.gang.phase - l.gang.boden / 2 + 0.25) * Math.PI * 2) * l.gang.anteil;
  p.beckenY = Math.min(p.beckenY, 0.8) - 0.03;
  p.beckenZ -= 0.12;
  p.beuge += 0.42;
  p.kopfNick -= 0.12;
  // Pfoten vor der Brust, wie auf rohen Eiern.
  hand(p, 'L', { x: 0.12, y: -0.32 + s * 0.12, z: 0.62 + s * 0.1, ell: 0.55 });
  hand(p, 'R', { x: 0.12, y: -0.32 - s * 0.12, z: 0.62 - s * 0.1, ell: 0.55 });
  const schau = welle(l.zeit * 0.3);
  lege(p, { blickX: schau * 0.9, auge: 1.12, zorn: -0.35, braue: 0.35, mundBreit: 0.55, mundBogen: -0.1 });
  p.kopfGier += schau * 0.45;
}

/** Rückwärts, Blick auf das Möbel, das ganze Gewicht hängt nach hinten. */
function ziehen(p: Pose, l: Lauf): void {
  gehen(p, l, 0, 0.5);
  const ruck = Math.cos(l.gang.phase * Math.PI * 4) * l.gang.anteil, zittern = welle(l.zeit * 9) * 0.006;
  // Geht die Figur in Wahrheit vorwärts, stemmt sie sich dagegen; das entscheidet die gemessene Richtung.
  const vor = klemme(l.gang.richtungZ * l.gang.anteil, -1, 1), zurueck = (1 - vor) / 2;
  p.beckenY = Math.min(p.beckenY, 0.84) + zittern;
  p.beckenZ += mische(-0.1, -0.24, zurueck);
  p.beuge += mische(0.4, -0.34 - ruck * 0.07, zurueck);
  p.kopfNick += mische(-0.1, 0.24, zurueck);
  greifeMoebel(p, l, mische(0.3, 0.05, zurueck), 0);
  anstrengung(p, l, 0.6 + ruck * 0.25);
}

/** Hier fassen alle drei beim Ziehen und Schieben an, in Hausmetern vor und über dem Ursprung. */
export const GRIFF = { vor: 0.33, hoch: 0.42 };

/** Beide Hände an dieselbe Stelle im Raum statt relativ zur Schulter: So passt der Griff bei jeder Körpergröße. */
function greifeMoebel(p: Pose, l: Lauf, ell: number, auf: number): void {
  const B = l.bau.bein;
  haende(p, { raum: 1, rx: 0.11 / B, ry: GRIFF.hoch / B, rz: GRIFF.vor / B, ell, auf });
}

function schieben(p: Pose, l: Lauf): void {
  gehen(p, l, 0, 0.5);
  const ruck = Math.cos(l.gang.phase * Math.PI * 4) * l.gang.anteil;
  p.beckenY = Math.min(p.beckenY, 0.8);
  p.beckenZ -= 0.42;
  p.beuge += 0.6 + ruck * 0.05;
  p.kopfNick += 0.02 - ruck * 0.06;
  greifeMoebel(p, l, 0.35, 0.9);
  anstrengung(p, l, 0.75 + ruck * 0.2);
}

function anstrengung(p: Pose, l: Lauf, kraft: number): void {
  lege(p, { auge: mische(0.8, 0.12, klemme(kraft, 0, 1)), lid: 0.35, zorn: 0.9, braue: -0.25, mundBreit: 1.05 + welle(l.zeit * 7) * 0.04, mundBogen: -0.55, mundAuf: 0 });
}

function tragen(p: Pose, l: Lauf): void {
  if (l.gang.anteil < 0.98) { const a = atem(l); p.stauch += a * 0.012; umschauen(p, l, 0.5); }
  gehen(p, l, 0);
  p.beuge -= 0.13;
  p.beckenZ += 0.03;
  haende(p, { x: 0.05, y: -0.5, z: 0.72, ell: 0.1 });
  lege(p, { mundBreit: 0.8, mundBogen: 0.2, zorn: 0.25 });
}

function klettern(p: Pose, l: Lauf): void {
  // Der Kern meldet beim Klettern kein Lauftempo, deshalb klettert sie auch bei 0 stetig weiter.
  const ph = l.t * 1.05, a = Math.sin(ph * Math.PI * 2), hoch = (x: number): number => stufe(-0.75, 0.75, x);
  lege(p, { beckenY: 0.98 + Math.abs(a) * 0.08, beckenZ: -0.1, beckenRoll: a * 0.16, neige: a * 0.12, beuge: 0.1, kopfNick: -0.42 });
  p.beckenX += a * 0.08;
  p.kopfGier += a * 0.2;
  hand(p, 'L', { x: 0.12, y: mische(0.15, 0.92, hoch(a)), z: 0.52, ell: 0.6 });
  hand(p, 'R', { x: 0.12, y: mische(0.15, 0.92, hoch(-a)), z: 0.52, ell: 0.6 });
  fuss(p, 'L', { x: 1.25, y: mische(0.08, 0.52, hoch(-a)), z: 0.4, kipp: -0.1, dreh: 0.5, knie: 0.7 });
  fuss(p, 'R', { x: 1.25, y: mische(0.08, 0.52, hoch(a)), z: 0.4, kipp: -0.1, dreh: 0.5, knie: 0.7 });
  lege(p, { blickY: 0.8, auge: 1.05, zorn: 0.35, mundBreit: 0.6, mundBogen: 0.1, mundAuf: 0.12 });
}

function graben(p: Pose, l: Lauf): void {
  // Ein Stich: ausholen, einstechen, Erde zwischen den Beinen nach hinten werfen.
  const u = (l.t * GRABTAKT) % 1, stich = spur(u, [0, 0], [0.3, 1], [0.48, 1], [0.8, 0], [1, 0]), wurf = spur(u, [0.4, 0], [0.62, 1], [1, 0]);
  knien(p);
  p.beuge += 0.62 + stich * 0.3 - wurf * 0.12;
  p.kopfNick += 0.12 + stich * 0.1;
  p.brustGier += 0.22 * stich - 0.3 * wurf;
  hand(p, 'R', { raum: 1, rx: mische(0.45, 0.1, stich), ry: mische(0.95, 0.26, stich) + wurf * 0.25, rz: mische(1.35, 1.5, stich) - wurf * 0.5 });
  hand(p, 'L', { raum: 1, rx: mische(0.7, 0.45, stich), ry: 0.2 + wurf * 0.3, rz: 1.4 - wurf * 0.25 });
  lege(p, { loeffel: 1, kruemel: 1, auge: 0.8, blickY: -0.9, zorn: 0.75, mundBreit: 0.6, mundBogen: -0.05 });
}

function knien(p: Pose): void {
  lege(p, { beckenY: 0.5, beckenZ: -0.25 });
  fuesse(p, { x: 1.2, y: 0.04, z: -0.85, kipp: 1.1, dreh: 0.1, knie: 0 });
}

function verstecken(p: Pose, l: Lauf): void {
  // Ganz klein, Hände über den Augen; ab und zu blinzelt sie durch die Finger.
  const u = (l.t + 0.4) % 4.2, lugt = spur(u, [2.1, 0], [2.4, 1], [3.3, 1], [3.6, 0]), zittern = welle(l.zeit * 11) * 0.008 * (1 - lugt);
  hocken(p);
  p.beckenX += zittern * 4;
  p.beuge += mische(0.66, 0.42, lugt);
  p.stauch -= 0.1;
  p.kopfNick += mische(0.34, -0.12, lugt);
  p.kopfGier += lugt * welle((u - 2.1) * 0.6) * 0.6;
  haende(p, { kopf: 1, kx: mische(0.42, 0.72, lugt), ky: mische(0.12, -0.32, lugt), kz: mische(1.02, 0.95, lugt), ell: 0.35 });
  lege(p, { auge: lugt * 1.15, lid: -0.2, blickX: lugt * welle((u - 2.1) * 0.6), zorn: -1, braue: 0.3, mundBreit: 0.6, mundBogen: -0.5 });
}

function hocken(p: Pose): void {
  lege(p, { beckenY: 0.42, beckenZ: -0.2 });
  fuesse(p, { x: 1.15, y: 0, z: 0.1, dreh: 0.3, knie: 0.5 });
}

/** Rücklings am Boden oder auf dem Bett. Die Figur liegt mittig über ihrem Ursprung, der Kopf bei −z. */
function schlafen(p: Pose, l: Lauf): void {
  const a = welle(l.zeit * 0.2 * l.bau.takt), dicke = l.bau.profil[2]![1] * l.bau.tiefe, B = l.bau.bein;
  const mitte = (l.bau.rumpf + l.bau.hals + l.bau.kopf[1] * 2 - B) / 2;
  lege(p, { kipp: -Math.PI / 2, wurzelY: (dicke + 0.012 - B) / B, wurzelZ: mitte / B, beckenY: 1 });
  p.stauch += 0.02 + a * 0.02;
  // Der Kopf ist dicker als der Rumpf; er wird so weit angehoben, dass er aufliegt statt einzusinken.
  p.kopfNick += 0.2;
  p.kopfRoll += 0.16;
  p.kopfGier += 0.28;
  hand(p, 'L', { x: 0.62, y: 0.42, z: 0.02, ell: 1 });
  hand(p, 'R', { x: -0.42, y: -0.62, z: 0.42 + a * 0.03, ell: 0.5 });
  fuss(p, 'L', { x: 1.6, y: 0.02, z: 0.05, dreh: 0.75, kipp: 0.35 });
  fuss(p, 'R', { x: 1.3, y: 0.2, z: 0.34, dreh: 0.5, kipp: 0.3, knie: 0.6 });
  lege(p, { auge: 0, lid: -1, mundBreit: 0.45, mundBogen: 0.1, mundAuf: 0.16 + a * 0.13, braue: 0.15, zorn: -0.2 });
}

function essen(p: Pose, l: Lauf): void {
  // Ein Löffel: schöpfen, zum Mund, kauen.
  const u = (l.t * 0.55) % 1, zuMund = spur(u, [0.08, 0], [0.34, 1], [0.5, 1], [0.74, 0]), kaut = stufe(0.5, 0.58, u) * (1 - stufe(0.94, 1, u));
  schneidersitz(p, l);
  p.beuge += 0.16 - zuMund * 0.08;
  p.kopfNick += 0.16 - zuMund * 0.12;
  p.kopfRoll += kaut * welle(l.t * 1.1) * 0.05;
  hand(p, 'L', { x: -0.05, y: -0.52, z: 0.62, ell: 0.2 });
  hand(p, 'R', { x: mische(-0.02, 0.1, zuMund), y: -0.36, z: 0.66, ell: 0.5, kopf: zuMund, kx: 0.42, ky: -0.5, kz: 1.3 });
  const biss = spur(u, [0.26, 0], [0.36, 1], [0.46, 0]), kau = kaut * (0.5 + 0.5 * welle(l.t * 3));
  lege(p, { loeffel: 1, schale: 1, auge: mische(1, 0.05, kaut), lid: 0.9, blickY: -0.7 * (1 - zuMund), mundAuf: biss * 0.55, mundBreit: 0.75 + kau * 0.25, mundBogen: 0.35 + kau * 0.3 });
}

function schneidersitz(p: Pose, l: Lauf): void {
  // Sitzhöhe ist die Dicke des Rumpfbodens, nicht ein Anteil der Beinlänge: sonst schwebt die Lange.
  lege(p, { beckenY: (l.bau.boden + 0.01) / l.bau.bein, beckenZ: -0.2 });
  fuss(p, 'L', { x: 0.35, y: 0.02, z: 0.72, dreh: -0.8, knie: 1.5 });
  fuss(p, 'R', { x: 0.35, y: 0.02, z: 0.5, dreh: -0.8, knie: 1.5 });
}

/** Höhe der Sitzfläche über dem Ursprung der Figur, passend zum Sofa (0,85 hoch). */
export const SITZHOEHE = 0.42;

function sofa(p: Pose, l: Lauf): void {
  const a = atem(l, 0.2), B = l.bau.bein, wippt = welle(l.zeit * 0.55 + l.nummer * 0.3);
  lege(p, { beckenY: (SITZHOEHE + l.bau.boden) / B, beckenZ: -0.1 });
  p.beuge -= 0.34;
  p.stauch += a * 0.02 - 0.02;
  p.kopfNick += 0.02;
  p.kopfRoll += 0.08 * welle(l.zeit * 0.12);
  // Hände hinter dem Kopf, Beine ausgestreckt; so passt es auf jede Sitztiefe.
  haende(p, { kopf: 1, kx: 0.78, ky: 0.05, kz: -0.72, ell: 1 });
  const sitz = SITZHOEHE / B;
  fuss(p, 'L', { x: 1.2, y: sitz + 0.06 + Math.max(0, wippt) * 0.16, z: 0.78, kipp: -1.05 - wippt * 0.18, dreh: 0.3, knie: 0.2 });
  fuss(p, 'R', { x: 1.2, y: sitz + 0.06 + Math.max(0, -wippt) * 0.16, z: 0.78, kipp: -1.05 + wippt * 0.18, dreh: 0.3, knie: 0.2 });
  lege(p, { auge: 0, lid: 1, mundBreit: 1.15, mundBogen: 0.85, braue: 0.25 });
}

/** Am Kragen in der Luft: Arme und Beine hängen, die Figur pendelt. */
function gehoben(p: Pose, l: Lauf): void {
  const s = welle(l.t * 0.42), s2 = welle(l.t * 0.42 - 0.12);
  lege(p, { roll: s * 0.12, kipp: 0.1 + welle(l.t * 0.31) * 0.05, wurzelX: s * -0.12 });
  p.stauch += 0.06;
  p.beuge += 0.2;
  p.kopfNick += 0.02;
  p.kopfRoll -= s * 0.1;
  hand(p, 'L', { x: 0.5 + s2 * 0.1, y: -0.76, z: 0.24, ell: 0.6 });
  hand(p, 'R', { x: 0.5 - s2 * 0.1, y: -0.76, z: 0.24, ell: 0.6 });
  fuss(p, 'L', { x: 1.05, y: 0.02, z: -0.12 + s2 * 0.16, kipp: 0.75, dreh: 0.1 });
  fuss(p, 'R', { x: 1.05, y: 0.08, z: 0.1 - s2 * 0.12, kipp: 0.75, dreh: 0.1 });
  const schau = welle(l.zeit * 0.35);
  lege(p, { auge: 1.3, braue: 0.8, zorn: -0.9, blickX: schau * 0.8, blickY: 0.5, mundBreit: 0.5, mundBogen: -0.5, mundAuf: 0.22 });
}

function zappeln(p: Pose, l: Lauf): void {
  const w = l.t * 3.1, a = welle(w), b = welle(w + 0.25);
  lege(p, { roll: a * 0.2, kipp: 0.12 + b * 0.12, gier: a * 0.3 });
  p.beuge += 0.12 + b * 0.16;
  p.brustGier += b * 0.4;
  p.beckenGier -= b * 0.35;
  p.kopfRoll -= a * 0.22;
  hand(p, 'L', { x: 0.78, y: 0.1 + a * 0.62, z: 0.35 + b * 0.4, ell: 0.8 });
  hand(p, 'R', { x: 0.78, y: 0.1 - a * 0.62, z: 0.35 - b * 0.4, ell: 0.8 });
  fuss(p, 'L', { x: 1.2, y: 0.24 + b * 0.16, z: a * 0.7, kipp: 0.4, knie: 0.2 });
  fuss(p, 'R', { x: 1.2, y: 0.24 - b * 0.16, z: -a * 0.7, kipp: 0.4, knie: 0.2 });
  lege(p, { auge: 0.08, lid: 0.7, braue: 0.1, zorn: 0.9, mundBreit: 0.9, mundBogen: -0.4, mundAuf: 0.75 + b * 0.2 });
}

/** Im Becher: abwechselnd gegen die Wand drücken und klopfen. */
function gefangen(p: Pose, l: Lauf): void {
  const u = (l.t / 3.4) % 1, klopft = stufe(0.42, 0.48, u) * (1 - stufe(0.92, 1, u)), k = welle(l.t * 3.2) * klopft;
  p.beckenZ += 0.1;
  p.beuge += 0.16;
  p.kopfNick -= mische(0.3, 0.05, klopft);
  p.kopfGier += (1 - klopft) * welle(u * 1.2) * 0.4;
  hand(p, 'L', { x: 0.12, y: 0.2, z: 0.86, ell: 0.35, auf: 1 });
  hand(p, 'R', { x: 0.12, y: 0.2 + klopft * 0.2, z: 0.86 - Math.max(0, k) * 0.22, ell: 0.6, auf: 1 - klopft });
  fuss(p, 'L', { x: 1.1, z: 0.12 });
  fuss(p, 'R', { x: 1.1, z: -0.25, kipp: 0.25, y: 0.03 });
  lege(p, { auge: 1.15, blickY: 0.7 * (1 - klopft), zorn: -1, braue: 0.6, mundBreit: 0.7, mundBogen: -0.75, mundAuf: klopft * (0.3 + 0.25 * Math.abs(k)) });
}

/** Das Haus kippt: breitbeinig, rückwärts gelehnt, Arme rudern. */
function rutschen(p: Pose, l: Lauf): void {
  const w = l.t * 1.7, a = welle(w), b = welle(w + 0.25);
  lege(p, { beckenY: 0.72 + a * 0.03, beckenZ: -0.3 });
  p.neige += a * 0.24;
  p.beuge += -0.16 + b * 0.12;
  p.kopfRoll -= a * 0.2;
  p.kopfNick += 0.12;
  hand(p, 'L', { x: 0.82, y: 0.34 + a * 0.42, z: 0.2 + b * 0.42, ell: 0.6 });
  hand(p, 'R', { x: 0.82, y: 0.34 - a * 0.42, z: 0.2 - b * 0.42, ell: 0.6 });
  fuss(p, 'L', { x: 1.7, z: 0.52 + b * 0.05, kipp: -0.28, dreh: 0.35, y: 0.03 });
  fuss(p, 'R', { x: 1.7, z: 0.22 - b * 0.05, kipp: -0.28, dreh: 0.35, y: 0.03 });
  lege(p, { auge: 1.35, braue: 1, zorn: -0.6, blickY: -0.3, mundBreit: 0.62, mundBogen: 0, mundAuf: 0.72 });
}

function jubeln(p: Pose, l: Lauf): void {
  // Ein Sprung je Durchlauf: ducken, hoch, landen.
  const u = (l.t * 1.45 * l.bau.takt + 0.9) % 1, flug = u < 0.55 ? Math.sin((u / 0.55) * Math.PI) : 0;
  const duck = spur(u, [0, 0.3], [0.08, 0], [0.55, 0], [0.7, 1], [0.86, 0.5], [1, 0.3]);
  p.wurzelY = flug * 0.24 / l.bau.bein;
  p.beckenY = 0.97 - duck * 0.26;
  p.stauch += flug * 0.07 - duck * 0.1;
  p.kopfNick -= 0.16;
  p.kopfRoll += welle(l.t * 0.72) * 0.12;
  haende(p, { x: 0.34 + duck * 0.2, y: mische(0.92, 0.45, duck), z: 0.12, ell: 1 });
  fuss(p, 'L', { x: 1.3 + flug * 0.4, y: 0, z: flug * -0.3, kipp: flug * 0.7, dreh: 0.35 });
  fuss(p, 'R', { x: 1.3 + flug * 0.4, y: flug * 0.12, z: flug * -0.12, kipp: flug * 0.7, dreh: 0.35 });
  lege(p, { auge: 0, lid: 1, braue: 0.8, mundBreit: 1.2, mundBogen: 1, mundAuf: 0.7 });
}

function traurig(p: Pose, l: Lauf): void {
  // Alle paar Sekunden ein Seufzer, dazwischen scharrt ein Fuß.
  const u = (l.t % 4) / 4, seufz = spur(u, [0.5, 0], [0.62, 1], [0.8, -0.6], [1, 0]), scharr = u < 0.45 ? welle(l.t * 0.75) : 0;
  p.beuge += 0.34 - seufz * 0.1;
  p.stauch += -0.05 + seufz * 0.05;
  p.kopfNick += 0.42 - seufz * 0.1;
  p.kopfRoll += 0.08;
  p.beckenY = 0.93;
  haende(p, { x: 0.08, y: -0.93 + Math.max(0, seufz) * 0.06, z: 0.3, ell: 0 });
  fuss(p, 'R', { x: 0.9, z: 0.16 + scharr * 0.16, dreh: -0.3 });
  lege(p, { auge: 0.7, blickY: -1, zorn: -1, braue: 0.35, mundBreit: 0.7, mundBogen: -0.9, mundAuf: Math.max(0, -seufz) * 0.2 });
}

/** Tischflucht: alles nach vorn, die Arme flattern hinterher, ab und zu ein Blick über die Schulter. */
function rennen(p: Pose, l: Lauf): void {
  gehen(p, l, 0.6, 1.25);
  const w = l.gang.anteil, takt = Math.cos((l.gang.phase + 0.1) * Math.PI * 4), u = (l.t + 1.2) % 3.2, umdrehen = spur(u, [1.9, 0], [2.15, 1], [2.6, 1], [2.85, 0]);
  p.beuge += w * 0.42;
  p.kopfNick -= w * 0.16;
  p.kopfGier += umdrehen * 1.15;
  p.brustGier += umdrehen * 0.25;
  const hinten = w * 0.75;
  for (const s of ['L', 'R'] as const) {
    const g = s === 'L' ? 1 : -1;
    hand(p, s, { x: mische(0.2, 0.62 + takt * 0.08 * g, hinten), y: mische(-0.7, -0.05 + takt * 0.16 * g, hinten), z: mische(0.2, -0.62, hinten), ell: 0.8 * hinten });
  }
  lege(p, { auge: 1.3, braue: 0.9, zorn: -0.5, blickX: umdrehen, mundBreit: 0.95, mundBogen: -0.1, mundAuf: 0.62 + takt * 0.1 });
}

/** So lange dauert das Stolpern; danach steht die Figur wieder und schüttelt den Kopf. */
export const STOLPERDAUER = 1.5;

function stolpern(p: Pose, l: Lauf): void {
  const t = l.t, liegt = spur(t, [0.1, 0], [0.42, 1], [0.72, 1], [1.15, 0]), hoch = stufe(0.85, STOLPERDAUER, t), rudern = spur(t, [0, 0], [0.12, 1], [0.4, 0]);
  const B = l.bau.bein, bauch = l.bau.profil[2]![1] * l.bau.tiefe;
  // Fällt auf die Hände, das Becken bleibt über den Knien: So kommt sie ohne Sprung wieder hoch.
  lege(p, { beckenY: mische(0.95, Math.max(0.42, (bauch + 0.05) / B), liegt), beckenZ: liegt * -0.35 });
  p.beuge += liegt * 1.22 + rudern * 0.3;
  p.kopfNick += -liegt * 0.5 + (1 - liegt) * hoch * 0.1;
  p.stauch -= liegt * 0.05;
  const auf = 1 - stufe(0.9, 1.25, t);
  haende(p, {
    x: mische(0.2, 0.7, rudern), y: mische(-0.93, 0.5, rudern), z: mische(0.08, 0.6, rudern), ell: 0.6 * Math.max(liegt, rudern),
    raum: liegt * auf, rx: 1.5, ry: 0.13, rz: l.bau.rumpf / B + 0.75,
  });
  fuss(p, 'L', { x: 1.1, y: liegt * 0.06, z: -liegt * 0.95, kipp: liegt * 1.15, dreh: 0.1 });
  fuss(p, 'R', { x: 1.1, y: liegt * 0.05 + rudern * 0.35, z: -liegt * 1.05 - rudern * 0.5, kipp: liegt * 1.15 + rudern * 0.6, dreh: 0.1 });
  const benommen = stufe(1.2, 1.45, t) * (1 - stufe(2.3, 2.7, t));
  p.kopfGier += benommen * welle(t * 2.1) * 0.4;
  p.kopfRoll += benommen * welle(t * 2.1 + 0.25) * 0.14;
  lege(p, { auge: mische(1.3, 0.06, liegt), lid: 0.5, braue: 0.7 * (1 - liegt), zorn: mische(-0.6, 0.6, liegt), mundBreit: 0.75, mundBogen: -0.4, mundAuf: rudern * 0.7 + liegt * 0.2 });
}

/** Stiche je Sekunde; koerper.ts wirft im selben Takt die Krümel. */
export const GRABTAKT = 1.35;

/** Kurzer Griff nach vorn: Schalter, Vorhang, Sofaritze. */
function benutzen(p: Pose, l: Lauf): void {
  const u = (l.t * 0.9) % 1, r = spur(u, [0, 0.5], [0.3, 1], [0.7, 1], [1, 0.5]);
  p.beuge += 0.26 * r;
  p.kopfNick += 0.12;
  hand(p, 'R', { x: 0.02, y: -0.24 + welle(l.t * 2.4) * 0.05 * r, z: 0.82 * r, ell: 0.3 });
  hand(p, 'L', { x: 0.1, y: -0.5, z: 0.55, ell: 0.3 });
  lege(p, { blickY: -0.5, mundBreit: 0.6, zorn: 0.3, mundBogen: 0.2 });
}

function beleidigt(p: Pose, l: Lauf): void {
  const tipp = Math.max(0, welle(l.t * 1.6));
  p.stauch += 0.03 + atem(l) * 0.01;
  p.beuge -= 0.08;
  p.kopfGier += 0.75;
  p.kopfNick -= 0.16;
  hand(p, 'L', { x: -0.42, y: -0.42, z: 0.46, ell: 0.5 });
  hand(p, 'R', { x: -0.42, y: -0.3, z: 0.52, ell: 0.5 });
  fuss(p, 'R', { x: 1.3, z: 0.25, kipp: -tipp * 0.45, dreh: 0.5 });
  lege(p, { auge: 0, lid: -0.35, zorn: 0.95, braue: -0.1, mundBreit: 0.6, mundBogen: -0.75 });
}

/** Alle Zustände des Auftrags, dazu `benutzen` und `beleidigt`, die der Regelkern außerdem kennt. */
export const ZUSTAENDE = {
  stehen: { haltung: stehen },
  laufen: { haltung: laufen, gangart: GANGARTEN.laufen },
  schleichen: { haltung: schleichen, gangart: GANGARTEN.schleichen, haerte: 11 },
  ziehen: { haltung: ziehen, gangart: GANGARTEN.ziehen, vorzeichen: -1, geste: 0 },
  schieben: { haltung: schieben, gangart: GANGARTEN.ziehen, geste: 0 },
  tragen: { haltung: tragen, gangart: GANGARTEN.tragen, geste: 0 },
  klettern: { haltung: klettern, geste: 0.3 },
  graben: { haltung: graben, geste: 0.6, haerte: 11 },
  verstecken: { haltung: verstecken, geste: 0.7, haerte: 13 },
  schlafen: { haltung: schlafen, geste: 0, haerte: 7, blind: true },
  essen: { haltung: essen, geste: 0.7, haerte: 10 },
  sofa: { haltung: sofa, haerte: 9 },
  gehoben: { haltung: gehoben, haerte: 12 },
  zappeln: { haltung: zappeln, geste: 0.6, haerte: 16 },
  gefangen: { haltung: gefangen, haerte: 13 },
  rutschen: { haltung: rutschen, geste: 0.5, haerte: 13 },
  jubeln: { haltung: jubeln, haerte: 15 },
  traurig: { haltung: traurig, haerte: 8 },
  rennen: { haltung: rennen, gangart: GANGARTEN.rennen },
  stolpern: { haltung: stolpern, geste: 0.2, haerte: 20 },
  benutzen: { haltung: benutzen },
  beleidigt: { haltung: beleidigt, haerte: 11 },
} as const satisfies Record<string, Zustandsart>;
export type Zustandsname = keyof typeof ZUSTAENDE;

/**
 * Die Namen aus dem Regelkern (`MenschZustand` in schuhkarton-kern). Beide Reihen gelten, damit die Figur
 * ohne Übersetzung in der Szene an die Stelle des Platzhalters treten kann.
 */
export const KERNZUSTAENDE = {
  steht: 'stehen', laeuft: 'laufen', zieht: 'ziehen', traegt: 'tragen', benutzt: 'benutzen', graebt: 'graben',
  klettert: 'klettern', versteckt: 'verstecken', zappelt: 'zappeln', ruht: 'sofa', jubelt: 'jubeln',
} as const satisfies Record<string, Zustandsname>;
export type MenschZustandsname = Zustandsname | keyof typeof KERNZUSTAENDE;

export const alsZustand = (name: MenschZustandsname): Zustandsname =>
  name in ZUSTAENDE ? (name as Zustandsname) : KERNZUSTAENDE[name as keyof typeof KERNZUSTAENDE];
