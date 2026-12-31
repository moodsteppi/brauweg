/** Aus dem Grundriss wird das Gitter, auf dem der Schwarm läuft. */
import { AUFZUG, FEST, FUTTERSTELLEN, grabung, HOEHLE, KAMMERN, kammer, LUECKE, NESTER, ROEHREN, STATUE, BRUECKEN, imStrom } from './ameisengrund';
import { Schwarm, SCHRITT, type Schwarmwelt, type Ziel } from './schwarm';

export const ZELLE = 0.1, SEITE = 112, AB = -5.6;
/** Die Mündung vom Rohr im Reaktor. Und wo der Turm wächst, an dem gebaut wird. */
export const ROHRMUND: Ziel = { x: 2.82, z: -0.42, r: 0.12 }, BAUSTELLE: Ziel = { x: -0.84, z: -0.72, r: 0.22 };

export function ameisenwelt(): Schwarmwelt {
  const frei = new Uint8Array(SEITE * SEITE);
  for (let k = 1; k < SEITE - 1; k++) for (let i = 1; i < SEITE - 1; i++) {
    const x = AB + (i + 0.5) * ZELLE, z = AB + (k + 0.5) * ZELLE, c = k * SEITE + i;
    if (Math.hypot(x, z) > HOEHLE.r - 0.1) continue;
    const steg = BRUECKEN.some((b) => Math.abs(x - b.x) < b.b / 2 - 0.02 && Math.abs(z - b.z) < b.l / 2 + 0.05), luecke = Math.abs(x - LUECKE.x) < LUECKE.b / 2 && z > LUECKE.z0 && z < LUECKE.z1;
    if (luecke) frei[c] = 2;
    else if (steg || (grabung(x, z) < -0.07 && imStrom(x, z) > 0.04)) frei[c] = 1;
    if (FEST.some((f) => Math.hypot(x - f.x, z - f.z) < f.r + 0.04)) frei[c] = 0;
  }
  // Zellen, die am Rand übrig bleiben und zu denen kein Weg führt, gehören niemandem.
  const da = new Uint8Array(SEITE * SEITE), offen = [Math.floor((-0.9 - AB) / ZELLE) * SEITE + Math.floor(-AB / ZELLE)]; da[offen[0]!] = 1;
  while (offen.length) { const c = offen.pop()!; for (const o of [1, -1, SEITE, -SEITE]) if (frei[c + o] === 1 && !da[c + o]) { da[c + o] = 1; offen.push(c + o); } }
  for (let c = 0; c < frei.length; c++) if (frei[c] === 1 && !da[c]) frei[c] = 0;
  const ziele: Record<string, Ziel> = Object.fromEntries(KAMMERN.map(({ name, x, z, r }) => [name, { x, z, r }]));
  // Vor der Königin, nicht unter ihr.
  ziele.thron = { x: 0, z: -3.95, r: 0.56 }; ziele.bau = BAUSTELLE; ziele.platz = { x: 0, z: -1.2, r: 1.05 };
  return {
    n: SEITE, zelle: ZELLE, ab: AB, frei, ziele, nest: 'reaktor', luecke: LUECKE, futterstellen: FUTTERSTELLEN, kundschaft: ['wiese', 'west', 'ost', 'wiese', 'muell'],
    berufe: { sammeln: 150, brut: 42, pilz: 46, muell: 26, bau: 30, wache: 24, zofe: 34 },
    aufzug: AUFZUG, rohr: { zu: ROHRMUND, dauer: ROEHREN[0]!.dauer }, statue: STATUE, brutplatz: kammer('brut'), schutz: { x: 0, z: -3.95, r: 0.55 }, larven: NESTER.flatMap((n) => [0, 1, 2, 3, 4, 5].map((i): readonly [number, number] => { const w = i * 1.257, r = i === 5 ? 0 : n.r * 0.55; return [n.x + Math.sin(w) * r, n.z + Math.cos(w) * r]; })),
  };
}
export const KOPFZAHL = 352;

/** Höchstens so viele Schritte holt sie in einem Bild nach: einer, der eben erst herkommt, sieht sie einen Augenblick lang schneller laufen, aber das Spiel ruckt nicht. */
const NACHHOLEN = 40;
/** Lässt den Schwarm der Spielzeit folgen. Er beginnt mit der Runde: So steht auf jedem Gerät zur selben Zeit dasselbe, gleich, wann wer herkommt. */
export class Schwarmuhr {
  readonly schwarm: Schwarm;
  /** Wie weit zwischen dem vorletzten und dem letzten Schritt das Bild gerade ist. */
  zwischen = 0;
  constructor(startwert: number, zahl = KOPFZAHL) { this.schwarm = new Schwarm(ameisenwelt(), startwert, zahl); }
  /** Bis zur Zeit `zeit` (Sekunden der Runde). `millis`: So lange darf es höchstens dauern. Liefert, ob er aufgeholt hat. */
  bis(zeit: number, millis = 4, jetzt: () => number = () => performance.now()): boolean {
    const soll = Math.floor(zeit / SCHRITT), s = this.schwarm, ab = jetzt();
    let n = 0;
    while (s.takt < soll && (n < NACHHOLEN || millis > 50) && (n % 8 || jetzt() - ab < millis)) { s.tick(); n++; }
    this.zwischen = s.takt < soll ? 1 : zeit / SCHRITT - soll;
    return s.takt >= soll;
  }
}
