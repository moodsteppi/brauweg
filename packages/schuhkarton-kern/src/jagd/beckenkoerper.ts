/**
 * Was im großen Aquarium fest steht und woran man sich stößt: die beiden Scheiben mit den Wasserhäuten darin, die Höhle im Riff, der Sims darüber und das Wrack. Nur Flächen, gebaut aus
 * den Maßen in aquarium.ts; ihre Reihe in FEST und das Schwimmen dazwischen stehen anderswo (arena.ts, tauchen.ts).
 *
 * Alles ist `spitz`: Im Wasser zieht sich niemand an einer Kante hinauf, man schwimmt darüber.
 */
import { BECKEN, DECKEL, FILTERKASTEN, HOEHLENECKE, RIFFHOEHLE, RIFFSIMS, STEGBRETT, WASSERHAUT, WASSERSPIEGEL, WRACK } from './aquarium.js';
import { KLETTERKABEL, KLETTERSTELLE } from './technik.js';
import type { Flaeche, Punkt3 } from './typen.js';
import { KLETTERN } from './werte.js';

const block = (id: string, x0: number, x1: number, z0: number, z1: number, unten: number, oben: number, mehr: Partial<Flaeche> = {}): Flaeche =>
  ({ id: `aquarium-${id}`, x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0, y: oben, dicke: oben - unten, spitz: true, ...mehr });
const { x0, x1, z0, z1, glas } = BECKEN, hoehe = DECKEL.hoehe - DECKEL.dicke, { unten, oben } = WASSERHAUT, INNEN = z0 + glas;
const { mund, hoch, dach } = RIFFHOEHLE, WAND = 0.4;

export const BECKENKOERPER: readonly Flaeche[] = [
  // Die Nordscheibe, mit einem Loch auf dem Boden und einem auf Höhe der Tische. Unter dem oberen ist das Glas der Boden, auf dem man hindurchgeht.
  block('glas-a', x0, oben.x0, z0, INNEN, 0, hoehe), block('glas-b', oben.x0, oben.x1, z0, INNEN, 0, oben.y0), block('glas-c', oben.x0, oben.x1, z0, INNEN, oben.y1, hoehe),
  block('glas-d', oben.x1, unten.x0, z0, INNEN, 0, hoehe), block('glas-e', unten.x0, unten.x1, z0, INNEN, unten.y1, hoehe), block('glas-f', unten.x1, x1, z0, INNEN, 0, hoehe),
  block('glas-west', x0, x0 + glas, INNEN, z1, 0, hoehe),
  // Die Höhle, dicht an Glas und Südwand: eine Wand nach Norden, die nach Osten mit dem Mund darin, und das Dach.
  block('hoehle-nord', x0 + glas, RIFFHOEHLE.x1, RIFFHOEHLE.z0, RIFFHOEHLE.z0 + WAND, 0, dach), block('hoehle-sued', x0 + glas, RIFFHOEHLE.x1, RIFFHOEHLE.z1, z1, 0, dach),
  block('hoehle-ost-a', RIFFHOEHLE.x1 - WAND, RIFFHOEHLE.x1, RIFFHOEHLE.z0 + WAND, mund.z0, 0, dach), block('hoehle-ost-b', RIFFHOEHLE.x1 - WAND, RIFFHOEHLE.x1, mund.z1, RIFFHOEHLE.z1, 0, dach),
  block('hoehle-sturz', RIFFHOEHLE.x1 - WAND, RIFFHOEHLE.x1, mund.z0, mund.z1, mund.hoch, dach), block('hoehle-dach', x0 + glas, RIFFHOEHLE.x1 - WAND, RIFFHOEHLE.z0 + WAND, RIFFHOEHLE.z1, hoch, dach),
  block('hoehle-ecke', HOEHLENECKE.x0, HOEHLENECKE.x1, HOEHLENECKE.z0, HOEHLENECKE.z1, 0, HOEHLENECKE.hoehe),
  // Darüber das Riff bis zum Sims, auf dem eine Kiste steht.
  block('sims', x0 + glas, RIFFSIMS.x1, RIFFSIMS.z0, z1, dach, RIFFSIMS.hoehe),
  block('filter', FILTERKASTEN.x0, FILTERKASTEN.x1, FILTERKASTEN.z0, z1, FILTERKASTEN.y0, FILTERKASTEN.y1),
  { ...block('wrack', WRACK.x - WRACK.r, WRACK.x + WRACK.r, WRACK.z - WRACK.r, WRACK.z + WRACK.r, 0, WRACK.hoehe), rund: true },
];
/** Außen davor: das Brett vom Tisch zur oberen Wasserhaut. Es stößt an beide, dazwischen ist kein Spalt. */
export const STEG: Flaeche = { ...block('steg', STEGBRETT.x0, STEGBRETT.x1, STEGBRETT.z0, STEGBRETT.z1, STEGBRETT.hoehe - 0.2, STEGBRETT.hoehe), spitz: false };

/** Obenauf: das Gitter rings um die Luke. Darüber die Zimmerdecke, auch ein Stück über die Kanten hinaus, sonst spränge man durch sie hindurch. */
const L = DECKEL.luke, gitter = (id: string, a: number, b: number, c: number, d: number): Flaeche => ({ ...block(`deckel-${id}`, a, b, c, d, hoehe, DECKEL.hoehe), spitz: false });
/** Das dicke Kabel an der Nordscheibe. Etwas breiter zu fassen, als es ist, und langsamer als ein Tischbein: Es geht fast elf Meter hinauf. */
const KABEL: Flaeche = { id: 'aquarium-kabel', x: KLETTERSTELLE.x, z: KLETTERSTELLE.z, b: 0.5, t: 2 * KLETTERKABEL.radius, y: DECKEL.hoehe, dicke: DECKEL.hoehe, griffig: KLETTERN.spalier };
export const DECKELWEG: readonly Flaeche[] = [
  gitter('nord', x0, x1, z0, L.z0), gitter('sued', x0, x1, L.z1, z1), gitter('west', x0, L.x0, L.z0, L.z1), gitter('ost', L.x1, x1, L.z0, L.z1),
  block('decke', x0 - 3, x1, z0 - 3, z1, 12, 12.3), KABEL,
];
/** Hoch oben am Aquarium, am Kabel oder auf dem Deckel: Dorthin langt die Hand, obwohl sie sonst nicht so hoch greift. */
export const amDeckelweg = (p: Punkt3): boolean => p.x > x0 && p.x < x1 && p.z > z0 - 1 && p.z < z1 && p.y > 0 && (p.z < z0 || p.y > DECKEL.hoehe - 0.05);

/** In der Höhle. Dort sieht das Alien niemanden, solange die Hand nicht dicht davor ist; hineingreifen kann sie. */
export const inRiffhoehle = (p: Punkt3): boolean => p.x > RIFFHOEHLE.x0 && p.x < RIFFHOEHLE.x1 && p.z > RIFFHOEHLE.z0 && p.z < RIFFHOEHLE.z1 && p.y > -0.5 && p.y < hoch;

/** Von innen: Scheiben, Zimmerwände, Kies und Wasserspiegel. Die Wasserhäute zählen dabei als zu. */
const INNENRAUM = { x0: x0 + glas, x1, y0: 0, y1: WASSERSPIEGEL, z0: INNEN, z1 } as const;
/** In welchem Abschnitt der Strecke (0 bis 1) die Achse zwischen `u` und `o` liegt. */
function abschnitt(a: number, d: number, u: number, o: number): [number, number] {
  if (Math.abs(d) < 1e-9) return a > u && a < o ? [-Infinity, Infinity] : [Infinity, -Infinity];
  const s = (u - a) / d, t = (o - a) / d;
  return s < t ? [s, t] : [t, s];
}
/**
 * Wie weit (m) es im Becken von `a` in Richtung `b` frei ist, höchstens bis `b`: bis Glas, Wand, Kies, Wasserspiegel, Höhlenfels, Riff oder Wrack kommt. `rand`: So weit soll man davon
 * wegbleiben, etwa mit der Kamera. Liegt `a` selbst schon näher an etwas, zählt das nicht: Sonst käme man von dort nie weg. Reine Rechnung, für die Kamera wie für die Bots.
 */
export function freierWeg(a: Punkt3, b: Punkt3, rand = 0): number {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, lang = Math.hypot(dx, dy, dz), R = INNENRAUM;
  let bis = Math.max(0, Math.min(1, abschnitt(a.x, dx, R.x0 + rand, R.x1 - rand)[1], abschnitt(a.y, dy, R.y0 + rand, R.y1 - rand)[1], abschnitt(a.z, dz, R.z0 + rand, R.z1 - rand)[1]));
  for (const k of BECKENKOERPER) {
    // Die Scheiben stecken schon im Innenraum.
    if (k.id.startsWith('aquarium-glas')) continue;
    const [y0, y1] = abschnitt(a.y, dy, k.y - k.dicke - rand, k.y + rand);
    let ab: number, ende: number;
    if (k.rund) {
      const r = k.b / 2 + rand, ax = a.x - k.x, az = a.z - k.z, q = dx * dx + dz * dz, p = ax * dx + az * dz, c = ax * ax + az * az - r * r, w = p * p - q * c;
      if (q < 1e-12) { if (c >= 0) continue; ab = -Infinity; ende = Infinity; } else { if (w <= 0) continue; ab = (-p - Math.sqrt(w)) / q; ende = (-p + Math.sqrt(w)) / q; }
    } else {
      const [s0, s1] = abschnitt(a.x, dx, k.x - k.b / 2 - rand, k.x + k.b / 2 + rand), [t0, t1] = abschnitt(a.z, dz, k.z - k.t / 2 - rand, k.z + k.t / 2 + rand);
      ab = Math.max(s0, t0); ende = Math.min(s1, t1);
    }
    ab = Math.max(ab, y0); ende = Math.min(ende, y1);
    if (ab < ende && ab >= 0 && ab < bis) bis = ab;
  }
  return bis * lang;
}
