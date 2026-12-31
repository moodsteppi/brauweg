/**
 * Das Papierflugzeug: aus einer großen Heftseite gefaltet, mit allem, was jemand in einer langen Stunde darauf gekritzelt hat. Der Ursprung ist dort, wo der Pilot sitzt, die
 * Nase zeigt nach +z. Es steht auf dem Brett in der Garage (fliegerecke.ts), fliegt (flieger/szene.ts) und liegt nach einem Absturz als Knäuel herum.
 */
import { Matrix4, Vector3 } from 'three';

import { Bastler, FARBE, lage, type Anstrich, type P2 } from '../../modelle/stil-haus';
import { AUSGANGFARBEN, kreis } from './formen';

type P3 = readonly [number, number, number];
/** So tief reicht der Falz unter den Sitz. */
export const FALZ = 0.46;
const NASE: P3 = [0, 0, 1.75], HECK = -1.3, INNEN = 0.15, SPITZE = { x: 1.42, y: 0.2 } as const;
const SEITE: Anstrich = { muster: 'heftseite', linie: 1.7 }, HINTEN: Anstrich = { farbe: '#f1ead8', muster: 'papier', linie: 1.2 }, STIFT = '#3b5bb5', ROT = '#d9483b', LILA = AUSGANGFARBEN[4];

/** Eine Ebene durch drei Punkte, x vom ersten zum zweiten, z nach oben zum Betrachter; und dieselben Punkte darin. */
function ebene(a: P3, b: P3, c: P3): { wo: Matrix4; flach: (p: P3) => P2 } {
  const o = new Vector3(...a), x = new Vector3(...b).sub(o).normalize(), z = new Vector3().crossVectors(x, new Vector3(...c).sub(o)).normalize(), y = new Vector3().crossVectors(z, x);
  return { wo: new Matrix4().makeBasis(x, y, z).setPosition(o), flach: (p) => { const d = new Vector3(...p).sub(o); return [d.dot(x), d.dot(y)]; } };
}
/** Ein Blatt Papier mit zwei Seiten. `male` zeichnet auf die Vorderseite. */
function falte(k: Bastler, ecken: readonly P3[], vorn: Anstrich, hinten: Anstrich, male?: (flach: (p: P3) => P2) => void): void {
  const { wo, flach } = ebene(ecken[0]!, ecken[1]!, ecken[2]!), umriss = ecken.map(flach);
  k.bei(wo, () => { k.blatt(umriss, vorn); k.blatt(umriss, hinten, [], -0.012, true); male?.(flach); });
}

export function bauePapierflieger(k: Bastler): void {
  k.stueck(() => {
    for (const s of [-1, 1] as const) {
      const innen: P3 = [s * INNEN, 0, HECK], aussen: P3 = [s * SPITZE.x, SPITZE.y, HECK], knick: P3 = [s * 0.86, 0.12, 0.05], nase: P3 = [s * 0.02, 0, NASE[2]];
      // Von oben gesehen gegen den Uhrzeiger, damit die Heftseite nach oben zeigt.
      const fluegel = s > 0 ? [innen, aussen, knick, nase] : [nase, knick, aussen, innen];
      falte(k, fluegel, SEITE, HINTEN, (flach) => (s > 0 ? kritzelRechts : kritzelLinks)(k, flach));
      // Der Falz darunter, außen mit einem Haifischmaul.
      const unten: P3 = [0, -FALZ, HECK], rumpf = s > 0 ? [unten, innen, nase] : [nase, innen, unten];
      falte(k, rumpf, { ...HINTEN, farbe: '#faf5e8' }, HINTEN, (flach) => {
        const p = (z: number, y: number): P2 => { const t = (z - HECK) / (NASE[2] - HECK); return flach([s * INNEN * (1 - t) * ((y + FALZ * (1 - t)) / (FALZ * (1 - t))), y, z]); };
        k.zug([p(1.25, -0.04), p(1.1, -0.1), p(0.95, -0.05), p(0.8, -0.13), p(0.62, -0.06), p(0.45, -0.15), p(0.3, -0.08)], ROT, 4.5, 0.012);
        k.bei(lage(...p(0.85, -0.02), 0.012), () => { k.blatt(kreis(0.075, 10), { farbe: FARBE.weiss, linie: 1.2 }); k.blatt(kreis(0.035, 8), { farbe: FARBE.tinte }, [], 0.004); });
      });
    }
    // Am Heck ist es hochgeklappt, und eine Ecke hat ein Eselsohr.
    k.bei(lage(SPITZE.x - 0.16, SPITZE.y + 0.02, HECK + 0.12, 0, -1.1), () => { k.blatt([[-0.2, -0.12], [0.16, -0.12], [0.02, 0.16]], { ...HINTEN, linie: 1.1 }); });
    k.bei(lage(0.55, 0.13, HECK - 0.005, Math.PI, 0.5), () => { k.blatt([[-0.3, 0], [0.3, 0], [0.26, 0.2], [-0.26, 0.2]], { farbe: LILA, linie: 1.2 }); k.blatt([[-0.3, 0], [0.3, 0], [0.26, 0.2], [-0.26, 0.2]], { farbe: LILA }, [], -0.01, true); });
    k.bei(lage(-0.55, 0.13, HECK - 0.005, Math.PI, 0.5), () => { k.blatt([[-0.3, 0], [0.3, 0], [0.26, 0.2], [-0.26, 0.2]], { farbe: LILA, linie: 1.2 }); k.blatt([[-0.3, 0], [0.3, 0], [0.26, 0.2], [-0.26, 0.2]], { farbe: LILA }, [], -0.01, true); });
    // Büroklammer an der Nase, damit sie vorn schwer genug ist.
    k.bei(lage(0, -0.05, 1.42, Math.PI / 2), () => k.schlauch([[-0.16, 0, 0.03], [0.14, 0, 0.03], [0.18, 0.06, 0], [0.14, 0.1, -0.03], [-0.12, 0.1, -0.03], [-0.15, 0.05, -0.03], [0.06, 0.04, -0.03]], 0.014, 4, { farbe: '#8d999c', linie: 0.8 }));
  });
}
const stern = (x: number, y: number, r: number): P2[] => Array.from({ length: 6 }, (_, i): P2 => { const w = (i * 2 * 2 * Math.PI) / 5 + 0.3; return [x + Math.cos(w) * r, y + Math.sin(w) * r]; });
/** Mitte eines Flügels, dahinter und daneben: hier wird gemalt. */
const auf = (flach: (p: P3) => P2, x: number, z: number): P2 => flach([x, 0.07, z]);
function kritzelRechts(k: Bastler, flach: (p: P3) => P2): void {
  const [ax, ay] = auf(flach, 0.92, -0.85), [bx, by] = auf(flach, 0.5, -0.25), [cx, cy] = auf(flach, 0.45, -0.95);
  k.zug(stern(ax, ay, 0.22), STIFT, 4, 0.014);
  // Eine Untertasse mit Augen.
  k.bogen(cx, cy, 0.1, ROT, 3.4, 0, Math.PI, 8); k.zug([[cx - 0.22, cy], [cx + 0.22, cy], [cx + 0.12, cy - 0.08], [cx - 0.12, cy - 0.08], [cx - 0.22, cy]], ROT, 3.4, 0.014);
  // Eine Schnecke, weil die Stunde lang war.
  k.zug(Array.from({ length: 22 }, (_, i): P2 => { const w = i * 0.7, r = 0.02 + i * 0.008; return [bx + Math.cos(w) * r, by + Math.sin(w) * r]; }), LILA, 3.6, 0.014);
}
function kritzelLinks(k: Bastler, flach: (p: P3) => P2): void {
  const [ax, ay] = auf(flach, -0.5, -0.9), [bx, by] = auf(flach, -0.95, -0.95), [cx, cy] = auf(flach, -0.45, -0.1);
  // Drei gewinnt.
  for (const d of [-0.075, 0.075]) { k.zug([[ax + d, ay - 0.22], [ax + d, ay + 0.22]], STIFT, 3.2, 0.014); k.zug([[ax - 0.22, ay + d], [ax + 0.22, ay + d]], STIFT, 3.2, 0.014); }
  for (const [x, y] of [[-0.15, 0.15], [0, 0], [0.15, -0.15]] as const) { k.zug([[ax + x - 0.045, ay + y - 0.045], [ax + x + 0.045, ay + y + 0.045]], ROT, 3.4, 0.014); k.zug([[ax + x - 0.045, ay + y + 0.045], [ax + x + 0.045, ay + y - 0.045]], ROT, 3.4, 0.014); }
  for (const [x, y] of [[0.15, 0.15], [-0.15, -0.15]] as const) k.bogen(ax + x, ay + y, 0.045, LILA, 3.2, 0, 7, 8);
  k.bogen(bx, by, 0.17, ROT, 3.6, 0, 7, 14); k.bogen(bx, by - 0.01, 0.1, ROT, 3.4, 3.5, 5.9, 6); for (const s of [-1, 1]) k.bogen(bx + s * 0.06, by + 0.05, 0.014, ROT, 4, 0, 7, 5);
  k.zug(stern(cx, cy, 0.14), LILA, 3.6, 0.014);
}
/** Was nach einem Absturz übrig ist. */
export function baueKnaeuel(k: Bastler): void {
  const z = (i: number): number => Math.sin(i * 12.9898) * 0.5 + 0.5;
  k.stueck(() => {
    for (let i = 0; i < 13; i++) { const w = i * 2.4, h = z(i) * 2 - 1; k.bei(lage(Math.cos(w) * 0.26, 0.34 + h * 0.2, Math.sin(w) * 0.26, w, h * 1.2, z(i + 40) * 3), () => { const u: P2[] = [[-0.34, -0.2], [0.1, -0.32], [0.36, -0.06], [0.2, 0.28], [-0.22, 0.26]]; k.blatt(u, i % 3 ? SEITE : HINTEN); k.blatt(u, HINTEN, [], -0.012, true); }); }
    k.kugel(0.3, 7, { ...HINTEN, linie: 0 }, 0.26);
    k.bei(lage(0, 0.5, 0.3, 0, -0.6), () => k.zug(stern(0, 0, 0.14), STIFT, 4, 0.02));
  });
}
