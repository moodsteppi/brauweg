/** Das Becken selbst: der Rahmen um die beiden Scheiben bis unter den Deckel, die Bilder an den beiden Wänden dahinter und die Rahmen um die Wasserhäute. Glas und Wasser malt luft.ts. */
import type { Bone } from 'three';

import { BECKEN, DECKEL, STEGBRETT, WASSERHAUT } from '@brauweg/schuhkarton-kern/jagd/aquarium';

import { lage, type Anstrich, type Bastler, type P2 } from '../../../modelle/stil-haus';
import { SCHNITT } from '../formen';
import { GLIMMT, LEUCHTET, nachNorden, nachWesten, papp, type P3 } from '../terrarien/bauteile';
import { R, WASSER } from './mass';
import { silber, silberkasten } from './silber';

/** So hoch reichen Scheiben, Pfosten und Ferne: bis unter den Deckel (deckel.ts). */
const B = BECKEN, G = B.glas, HOCH = DECKEL.hoehe - DECKEL.dicke;
const MESSING: Anstrich = papp('#dba84a', 1.3);
/** Pfosten an den Scheiben: an den Ecken und dort, wo zwei Scheiben aneinanderstoßen. Neben jeder Wasserhaut steht einer. */
const NORDPFOSTEN = [B.x0 + 0.14, 54.4, B.x1 - 0.14] as const, WESTPFOSTEN = [60.8, B.z1 - 0.14] as const;

/** `unten` steht immer, `oben` klappt mit den Wänden weg. */
export function baueRahmen(k: Bastler, unten: Bone, oben: Bone, fein: boolean): void {
  // Jedes Teil steht für sich (`stueck`): Ist es vor der Figur im Weg, weicht es wie jeder andere Gegenstand (freiblick.ts).
  const je = (x: number, z: number): void => { k.an(unten, () => k.stueck(() => k.bei(lage(x, 0, z), () => silberkasten(k, 0.28, SCHNITT, 0.28, 1.4, fein)))); k.an(oben, () => k.stueck(() => k.bei(lage(x, SCHNITT, z), () => silberkasten(k, 0.28, HOCH - SCHNITT, 0.28, 1.4, fein)))); };
  for (const x of NORDPFOSTEN) je(x, B.z0 + 0.14);
  for (const z of WESTPFOSTEN) je(B.x0 + 0.14, z);
  const nord = (x0: number, x1: number, y: number, h: number): void => k.stueck(() => k.bei(lage((x0 + x1) / 2, y, B.z0 + G / 2), () => silberkasten(k, x1 - x0, h, G - 0.02, 1.4, fein))), west = (y: number, h: number): void => k.stueck(() => k.bei(lage(B.x0 + G / 2, y, (B.z0 + B.z1) / 2), () => k.quader(G - 0.02, h, B.z1 - B.z0 - 0.3, silber())));
  const u = WASSERHAUT.unten, o = WASSERHAUT.oben;
  // Der Sockel lässt die untere Wasserhaut frei: Dort tritt man ebenerdig hinein.
  k.an(unten, () => { nord(B.x0 + 0.28, 54.26, 0, 0.3); nord(54.54, u.x0 - 0.16, 0, 0.3); nord(u.x1 + 0.16, B.x1 - 0.28, 0, 0.3); west(0, 0.3); });
  k.an(oben, () => { for (const y of [6.3]) { nord(B.x0 + 0.28, 54.26, y, 0.2); nord(54.54, B.x1 - 0.28, y, 0.2); west(y, 0.2); } });
  // Ein Wulst aus Messing um jede Wasserhaut, mit Lämpchen: Hier geht es hinein. Die obere bleibt auch für das Alien stehen, es muss wissen, wo jemand herauskommt.
  for (const h of [u, o]) k.an(unten, () => k.stueck(() => {
    const mx = (h.x0 + h.x1) / 2, bx = (h.x1 - h.x0) / 2 + 0.07, n = fein ? 10 : 6, schulter = h.y1 - 0.55, ring: P3[] = [[mx - bx, h.y0 + 0.01, 0], [mx - bx, schulter, 0], ...Array.from({ length: n + 1 }, (_, i): P3 => { const a = Math.PI * (1 - i / n); return [mx + Math.cos(a) * bx, schulter + Math.sin(a) * 0.63, 0]; }), [mx + bx, h.y0 + 0.01, 0]].map(([x, y]): P3 => [x!, y!, B.z0 + G / 2]);
    k.schlauch(ring, 0.12, fein ? 8 : 6, MESSING);
    for (const s of [-1, 1]) for (const t of [0.35, 0.95]) k.bei(lage(mx + s * bx, h.y0 + t, B.z0 - 0.01), () => k.kugel(0.055, fein ? 6 : 4, papp('#9ffcf0', 0, LEUCHTET)));
  }));
  // Das Brett von Momos Tisch herüber.
  const s = STEGBRETT;
  k.an(oben, () => k.bei(lage((s.x0 + s.x1) / 2, s.hoehe - 0.12, (s.z0 + s.z1) / 2 + 0.02), () => k.quader(s.x1 - s.x0, 0.12, s.z1 - s.z0 + 0.04, { farbe: '#c48f5e', muster: 'dielen', linie: 1.4 })));
}

/** Ferne in Schichten, wie aus Papier gerissen: oben hell, darunter immer dunklere Riffe. Sie hängt dicht vor den Wänden vom Zimmer. */
export function baueFerne(k: Bastler, unten: Bone, oben: Bone, fein: boolean): void {
  const W = WASSER, n = fein ? 30 : 16, SCHICHT: readonly (readonly [hoch: number, farbe: string, a: number, f: number])[] = [[1, '#4fb9c4', 0, 1], [0.8, '#3a9db4', 0.5, 0.62], [0.58, '#2c7fa0', 0.7, 0.83], [0.37, '#24638a', 0.55, 1.15], [0.2, '#2b4a78', 0.35, 1.7]];
  for (const [m, lang, versatz] of [[nachNorden(W.x1, 0, W.z1 - 0.02), W.x1 - W.x0 + 0.2, 0], [nachWesten(W.x1 - 0.02, 0, W.z0 - 0.2), W.z1 - W.z0 + 0.2, 4]] as const) {
    k.an(unten, () => k.bei(m, () => k.blatt([[0, 0], [lang, 0], [lang, SCHNITT], [0, SCHNITT]], { farbe: '#2b4a78', muster: 'papier', gross: 3 })));
    k.an(oben, () => k.bei(m, () => SCHICHT.forEach(([anteil, farbe, a, f], i) => {
      const oberkante = Array.from({ length: n + 1 }, (_, j): P2 => { const u = (1 - j / n) * lang; return [u, i === 0 ? HOCH - 0.02 : W.y1 * anteil + a * Math.sin(u * f + versatz + i * 2) + a * 0.55 * Math.sin(u * f * 2.3 + i) + (j % 2 ? a * 0.16 : 0)]; });
      k.blatt([[0, SCHNITT], [lang, SCHNITT], ...oberkante], { farbe, muster: 'papier', gross: 3, licht: GLIMMT }, [], 0.012 * i);
    })));
  }
}
export { R };
