/**
 * Was mehrere Zustände gemeinsam haben: Atmen, Umherschauen, Stehen, Gehen, Knien. Steht in einer eigenen
 * Datei, damit zustaende.ts und jagdzustaende.ts beide darauf zugreifen, ohne sich gegenseitig zu laden.
 */
import type { Koerperbau } from './figuren';
import type { Gang, Gangart } from './gang';
import type { Trageart } from './last';
import { fuesse, fuss, haende, hand, lege, type Pose, type Seite } from './pose';
import { klemme, mische, stufe, welle, wuerfel } from './rechnen';

export interface Lauf {
  /** Sekunden seit Beginn des Zustands. */
  t: number;
  /** Sekunden seit dem Bau der Figur, für Atem und Umherschauen. */
  zeit: number;
  gang: Gang;
  bau: Koerperbau;
  nummer: number;
  /** Was die Szene als Tempo mitgibt, in m/s. */
  tempo: number;
  /** Weg der Figur seit Beginn des Zustands, in Metern: nach oben und nach vorn. */
  hoch: number;
  vor: number;
  /** Gekletterte Höhe in Metern; folgt der echten Höhe der Figur (klettern.ts). */
  hoehe: number;
  /** Was sie gerade in den Händen hat. */
  last: Trageart | null;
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
  /** Ohne Boden unter den Füßen. Wer daraus auf den Boden wechselt, federt nach (landung.ts). */
  luft?: boolean;
  /** Hängt an etwas (Kante, Leiter, Alienhand): Wer aus der Luft hier hinein wechselt, landet nicht. */
  haengt?: boolean;
  /** Wie die Last in diesem Zustand gehalten wird; gilt, bis sie losgelassen wird. */
  traegt?: Trageart;
  /** Leuchtet pulsierend: Diese Figur kann gerade nicht gegriffen werden. */
  blinkt?: boolean;
}

export const atem = (l: Lauf, tempo = 0.28): number => welle(l.zeit * tempo * l.bau.takt + l.nummer * 0.37);

/** Kleine Blicke zur Seite, alle paar Sekunden ein neuer. Das nimmt dem Stehen das Puppenhafte. */
export function umschauen(p: Pose, l: Lauf, stark = 1): void {
  const takt = l.zeit * 0.42 * l.bau.takt + l.nummer * 3.3, n = Math.floor(takt), w = stufe(0, 0.16, takt - n);
  const ziel = (k: number): number => { const r = wuerfel(k + l.nummer * 17); return r < 0.4 ? 0 : (r - 0.7) * 2.4; };
  const g = mische(ziel(n - 1), ziel(n), w) * stark;
  p.kopfGier += g * 0.75;
  p.blickX += g * 0.8;
}

export function stehen(p: Pose, l: Lauf): void {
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
export function gehen(p: Pose, l: Lauf, arm: number, wippen = 1): void {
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
  // Im Sprint sind zwischen zwei Schritten beide Füße in der Luft; dann steigt der ganze Körper.
  if (g.sprint > 0) {
    const u = (((g.phase * 2) % 1) / 2 - g.boden) / (0.5 - g.boden);
    if (u > 0) p.wurzelY += Math.sin(Math.PI * u) * 0.16 * g.sprint * w;
  }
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

export function laufen(p: Pose, l: Lauf): void {
  if (l.gang.anteil < 0.98) stehen(p, l);
  gehen(p, l, 0.85);
  const w = l.gang.anteil, f = l.gang.flug;
  p.beuge += w * l.gang.sprint * 0.12;
  p.beuge += w * mische(0.06, 0.2, f) * l.gang.richtungZ;
  p.kopfNick -= w * f * 0.05;
  p.mundAuf += w * f * 0.18;
  p.braue += w * 0.1;
}

export function anstrengung(p: Pose, l: Lauf, kraft: number): void {
  lege(p, { auge: mische(0.8, 0.12, klemme(kraft, 0, 1)), lid: 0.35, zorn: 0.9, braue: -0.25, mundBreit: 1.05 + welle(l.zeit * 7) * 0.04, mundBogen: -0.55, mundAuf: 0 });
}

export function knien(p: Pose): void {
  lege(p, { beckenY: 0.5, beckenZ: -0.25 });
  fuesse(p, { x: 1.2, y: 0.04, z: -0.85, kipp: 1.1, dreh: 0.1, knie: 0 });
}
