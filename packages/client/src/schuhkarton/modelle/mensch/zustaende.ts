/**
 * Was die Figur in jedem Zustand tut. Jede Funktion beschreibt nur die Zielhaltung zu einem Zeitpunkt;
 * das weiche Hinüberkommen macht pose.ts, das Setzen der Füße gang.ts.
 */
import { GANGARTEN } from './gang';
import { laufen, stehen, type Lauf, type Zustandsart } from './grundhaltung';
import { JAGDZUSTAENDE } from './jagdzustaende';
import { fuss, haende, hand, lege, type Pose } from './pose';
import { mische, spur, welle } from './rechnen';

export type { Lauf, Zustandsart };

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

export const ZUSTAENDE = {
  stehen: { haltung: stehen },
  laufen: { haltung: laufen, gangart: GANGARTEN.laufen },
  gehoben: { haltung: gehoben, haerte: 12, haengt: true },
  zappeln: { haltung: zappeln, geste: 0.6, haerte: 16, haengt: true },
  jubeln: { haltung: jubeln, haerte: 15 },
  ...JAGDZUSTAENDE,
} as const satisfies Record<string, Zustandsart>;
export type Zustandsname = keyof typeof ZUSTAENDE;

/**
 * Die Namen aus dem Regelkern (`MenschZustand` in schuhkarton-kern), soweit sie hier anders heißen. Wer `traegt`, hat
 * ein Brett oder einen Ballon, und dafür gibt es eigene Haltungen; ohne Last in der Hand läuft er einfach.
 */
export const KERNZUSTAENDE = {
  steht: 'stehen', laeuft: 'laufen', traegt: 'laufen', zappelt: 'zappeln', jubelt: 'jubeln',
} as const satisfies Record<string, Zustandsname>;
export type MenschZustandsname = Zustandsname | keyof typeof KERNZUSTAENDE;

export const alsZustand = (name: MenschZustandsname): Zustandsname =>
  name in ZUSTAENDE ? (name as Zustandsname) : KERNZUSTAENDE[name as keyof typeof KERNZUSTAENDE];
