/**
 * Wie das Lasernetz im Spinnentunnel gesponnen ist: je Ebene eine Lücke, um sie herum Speichen bis an die Ziegel und dazwischen die Fangfäden. Jede Lücke ist anders, damit man schon aus
 * der Ferne sieht, was gleich kommt. Das Netz im Bild (modelle/lasernetz.ts) und die Messung, ob jemand einen Faden berührt (netzprobe.test.ts), rechnen mit denselben Punkten.
 *
 * Alles hier liegt in der Ebene: `q` quer zum Gang ab seiner Mitte (wie z im Haus), `y` ab dem Boden darunter. Nur Rechnen, kein three.js.
 */
import { VERBINDUNG } from '@brauweg/schuhkarton-kern/jagd/grund';

import { klemme, mische, stufe } from '../modelle/mensch/rechnen';

export interface Lueckenform {
  q: number; y: number;
  /** Halbe Breite und Höhe, wenn sie ganz offen ist, und wie schief sie steht (Bogenmaß). */
  breit: number; hoch: number; schief: number;
}
/** In der Reihenfolge der Ebenen, vom Bad aus: oben, unten, seitlich, oben und schmal, unten und sehr tief. */
export const LUECKEN: readonly Lueckenform[] = [
  { q: 0, y: 1.2, breit: 0.58, hoch: 0.6, schief: 0 },
  { q: 0, y: 0.25, breit: 0.54, hoch: 0.72, schief: 0 },
  { q: 0.45, y: 0.6, breit: 0.46, hoch: 0.9, schief: 0 },
  { q: 0, y: 1.24, breit: 0.44, hoch: 0.59, schief: 0 },
  { q: 0, y: 0.06, breit: 0.68, hoch: 0.73, schief: 0 },
];
/** Zu dieser Seite (1: +z) liegt die Lücke der dritten Ebene. */
export const LUECKENSEITE = 1;
const HALB = (VERBINDUNG.z1 - VERBINDUNG.z0) / 2;
/** So hoch fängt das Gewölbe an, rund zu werden (KAEMPFER in modelle/gangbogen.ts, den hier niemand lädt: Dort hängt three.js daran). */
const KAEMPFER = 0.9;

/** Von hier in diese Richtung: Wie weit ist es bis an Wand, Gewölbe oder Boden? */
export function bisWand(q: number, y: number, dq: number, dy: number): number {
  let t = Infinity;
  if (dy < -1e-6) t = Math.min(t, -y / dy);
  if (Math.abs(dq) > 1e-6) { const s = (Math.sign(dq) * HALB - q) / dq; if (y + dy * s <= KAEMPFER) t = Math.min(t, s); }
  // Der Halbkreis, gestaucht auf die Höhe des Gewölbes.
  const r = VERBINDUNG.hoch - KAEMPFER, a = (dq / HALB) ** 2 + (dy / r) ** 2, b = (q * dq) / HALB ** 2 + ((y - KAEMPFER) * dy) / r ** 2, c = (q / HALB) ** 2 + ((y - KAEMPFER) / r) ** 2 - 1, d = b * b - a * c;
  if (d >= 0) { const s = (-b + Math.sqrt(d)) / a; if (s > 0 && y + dy * s >= KAEMPFER - 1e-6) t = Math.min(t, s); }
  return t;
}

export const SPEICHEN = 15;
/** So viele Fangfäden laufen um die Lücke, und wo: 0 ist ihr Rand, 1 die Wand. Der erste ist ihr Rand selbst. */
export const RINGE = [0, 0.27, 0.53, 0.78] as const;
/** Ganz zu ist sie nur noch so groß wie dieser Anteil. */
export const ZU = 0.5;
/** Zwischen zwei Speichen hängt jeder Fangfaden ein wenig zur Lücke hin durch, sie selbst aber nie hinein. */
const HAENGT = 0.1;
/**
 * Wer hindurchfliegt, schiebt die Luft vor sich her: Die Ebenen davor und dahinter bauschen sich dabei zur Wand hin auf, und die, durch die er eben kam, weicht hinter ihm aus und schwingt
 * zurück. `u`: so viel seiner Zeit ist um, auch noch ein wenig nach 1. `wo`: 0 ist seine eigene Ebene, 1 die nächste, -1 die davor. Liefert `weicht` für `netzpunkt`.
 */
export const bauscht = (wo: number, u: number): number => (wo === 0 ? 0.97 * stufe(0.53, 0.7, u) * (1 - stufe(1.15, 1.45, u)) : Math.abs(wo) === 1 ? 0.97 * stufe(0, 0.09, u) * (1 - stufe(0.94, 1.16, u)) : 0);

export interface Ecke { q: number; y: number }
/** Ein Punkt auf Speiche `i` (auch dazwischen), `r` wie bei RINGE. `offen`: wie weit die Lücke offen steht, 0 bis 1. `weicht`: So weit sind alle Fäden zur Wand hin zusammengezogen, damit jemand Großes hindurchkann. */
export function netzpunkt(nr: number, i: number, r: number, offen: number, weicht = 0): Ecke {
  const s = speiche(nr, i), l = mische(s.innen * mische(ZU, 1, offen), s.aussen, mische(r, 1, weicht));
  return { q: LUECKEN[nr]!.q + s.dq * l, y: LUECKEN[nr]!.y + s.dy * l };
}
/** Richtung von der Mitte der Lücke aus, und wie weit es dorthin bis zu ihrem Rand ist und bis zur Wand. */
export interface Speiche { dq: number; dy: number; innen: number; aussen: number }
export function speiche(nr: number, i: number): Speiche {
  const f = LUECKEN[nr]!;
  // Nicht ganz gleichmäßig: Eine Spinne misst nicht nach.
  const w = ((i + 0.5 + 0.22 * Math.sin(i * ((2 * Math.PI * 6) / SPEICHEN) + nr * 1.7)) / SPEICHEN) * 2 * Math.PI, dq = Math.cos(w), dy = Math.sin(w), c = Math.cos(f.schief), s = Math.sin(f.schief);
  const rund = (Math.abs((dq * c + dy * s) / f.breit) ** 2.4 + Math.abs((dy * c - dq * s) / f.hoch) ** 2.4) ** (-1 / 2.4), aussen = bisWand(f.q, f.y, dq, dy);
  return { dq, dy, innen: Math.min(rund, aussen), aussen };
}
/** Reicht die Lücke an dieser Stelle bis an die Wand, ist dort kein Faden. */
const frei = (nr: number, i: number): boolean => { const s = speiche(nr, i); return s.aussen - s.innen > 0.012; };
export interface Faden { a: readonly [i: number, r: number]; b: readonly [i: number, r: number]; /** In der Mitte zwischen a und b, zur Lücke hin. */ haengt: number; rand: boolean }
/** Alle Fäden einer Ebene, als Paare von Speiche und Abstand. */
export function faeden(nr: number): Faden[] {
  const aus: Faden[] = [];
  for (let i = 0; i < SPEICHEN; i++) {
    const [hier, dort] = [frei(nr, i), frei(nr, i + 1)];
    if (hier) aus.push({ a: [i, 0], b: [i, 1], haengt: 0, rand: false });
    if (!hier && !dort) continue;
    // Wo der Rand der Lücke auf die Wand trifft, hören auch die Fangfäden auf.
    let [von, bis] = [i, i + 1];
    if (hier !== dort) { let [a, b] = hier ? [i, i + 1] : [i + 1, i]; for (let n = 0; n < 12; n++) { const m = (a + b) / 2; if (frei(nr, m)) a = m; else b = m; } if (hier) bis = a; else von = a; }
    if (bis - von > 0.06) for (const [j, r] of RINGE.entries()) aus.push({ a: [von, r], b: [bis, r], haengt: j === 0 ? 0 : HAENGT * (bis - von), rand: j === 0 });
  }
  return aus;
}
/** Die Linie eines Fadens in so vielen Stücken. */
export function fadenlinie(nr: number, f: Faden, offen: number, weicht = 0, teile = 4): Ecke[] {
  const a = netzpunkt(nr, f.a[0], f.a[1], offen, weicht), b = netzpunkt(nr, f.b[0], f.b[1], offen, weicht), m = LUECKEN[nr]!;
  return Array.from({ length: teile + 1 }, (_, i) => {
    const t = i / teile, q = mische(a.q, b.q, t), y = mische(a.y, b.y, t), h = f.haengt * 4 * t * (1 - t) * (1 - weicht);
    return { q: mische(q, m.q, h), y: mische(y, m.y, h) };
  });
}
/** So weit (m) ist es von hier bis zum nächsten Faden dieser Ebene. */
export function fadenabstand(linien: readonly (readonly Ecke[])[], q: number, y: number): number {
  let d = Infinity;
  for (const l of linien) for (let i = 0; i + 1 < l.length; i++) {
    const a = l[i]!, b = l[i + 1]!, dq = b.q - a.q, dy = b.y - a.y, t = klemme(((q - a.q) * dq + (y - a.y) * dy) / Math.max(1e-9, dq * dq + dy * dy), 0, 1);
    d = Math.min(d, Math.hypot(q - a.q - dq * t, y - a.y - dy * t));
  }
  return d;
}
