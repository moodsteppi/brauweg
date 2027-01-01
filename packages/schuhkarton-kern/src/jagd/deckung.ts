/**
 * Halbe Deckung: hinter hohen Möbeln, im Kleiderschrank und im Garten hinter einem Baum oder mitten im Grünen.
 *
 * Kein Versteck wie ein Schuh oder ein Mauseloch (istVerdeckt in arena.ts): Wer hier steht, den sieht das Alien nur nicht, solange die Hand auf der falschen
 * Seite ist. Kommt sie dicht heran (DECKUNG.nah) oder von der offenen Seite, sieht sie ihn wie jeden anderen. Packen, umwerfen und hören kann sie
 * ihn immer: Der Fangkreis ist kleiner als DECKUNG.nah, die Schockwelle geht durch Möbel hindurch, und die Schallwelle findet, wer rennt.
 *
 * - Hinter dem Möbel heißt: Es steht zwischen Hand und Figur, ist höher als sie, und sie steht dicht dahinter (DECKUNG.dicht). Mitten im Zimmer deckt nichts,
 *   dort sieht das Alien von oben über alles hinweg. Über Fernsehbank und Kommode schwebt die Hand; von dort schaut sie auf beiden Seiten hinunter.
 * - Unter dem Raumschiff und unter dem großen Terrarium ist man wie unter einem Dach: Dort sieht sie nur, wer dicht neben ihr ist.
 * - In der Höhle im Terrarium sieht sie niemanden, so nah sie auch kommt: Da ist Fels darüber, und hinein langt sie nicht.
 * - Im Kleiderschrank ist es dunkel und hängt voller Mäntel: Dort sieht sie nur, was dicht unter ihr ist, und kommt nur langsam voran (bremst in arena.ts).
 * - Unter dem Bett (bett.ts) ist es genauso, nur stehen dort Bücher und Kisten statt der Mäntel. Wer oben darauf liegt, den deckt nichts.
 * - Unter dem Raumschiff ist es wie im Schrank, nur ohne Mäntel: Die Hand langt zwischen den Beinen hindurch und sieht dort, was dicht bei ihr ist.
 * - Im Bad deckt genauso, was niemand wegheben kann: Heizung, Vorhang, Teppichrand und das Grün im großen Topf (imBadversteck in badmoebel.ts).
 * - In hohem Gras, einem Busch und einem Heckengang (gruen.ts) ist man für die Hand gar nicht da, auch dicht unter ihr nicht. Zupacken kann sie dort trotzdem, auf gut Glück; nur in
 *   den Heckengang kommt sie nicht hinein (greifbar in alien-hand.ts).
 *
 * Gefragt wird allein nach Orten. Was daraus folgt, steht in sicht.ts; die Bots und das Gerät lesen dieselbe Regel.
 */
import { HANDHOCH, INNEN, MAUER, MOEBEL, RAUMSCHIFF, SCHRANK, imIrrgang, trifft, unterRaumschiff, type MoebelArt } from './arena.js';
import { imBadversteck } from './badmoebel.js';
import { inRiffhoehle } from './beckenkoerper.js';
import { inHoehle, unterGlashaus } from './biosphaere.js';
import { HINDERNISSE, drinnen } from './grund.js';
import { gruenBei } from './gruen.js';
import { WILDTEILE } from './wildflaechen.js';
import { imWildgarten } from './wildgarten.js';
import type { Punkt, Rechteck } from './typen.js';
import { DECKUNG, MENSCH } from './werte.js';

const DECKEND: ReadonlySet<MoebelArt> = new Set(['fernsehbank', 'fernseher', 'kuehlschrank', 'riesenregal', 'kommode', 'vorratsschrank', 'gewitterglas', 'roboter', 'becken']);
interface Kasten { x0: number; x1: number; z0: number; z1: number; y: number }
/** Alles, wohinter man sich stellen kann. Der Kleiderschrank zählt als ein Klotz, seine Wände einzeln hätten am Spalt eine Lücke. */
export const DECKMOEBEL: readonly Kasten[] = [
  ...MOEBEL.filter((m) => DECKEND.has(m.art)).map((m) => ({ x0: m.x - m.b / 2, x1: m.x + m.b / 2, z0: m.z - m.t / 2, z1: m.z + m.t / 2, y: m.y })),
  { x0: SCHRANK.x0, x1: SCHRANK.x1, z0: SCHRANK.z0, z1: SCHRANK.z1, y: SCHRANK.hoehe },
  // Das Raumschiff: Wer darin hinter dem Rand steht, den sieht die Hand erst von oben.
  { x0: RAUMSCHIFF.x - RAUMSCHIFF.radius, x1: RAUMSCHIFF.x + RAUMSCHIFF.radius, z0: RAUMSCHIFF.z - RAUMSCHIFF.radius, z1: RAUMSCHIFF.z + RAUMSCHIFF.radius, y: RAUMSCHIFF.rand.hoehe },
];
/** Die Stämme, auch der vom Riesenbaum im Wildgarten. Sie zählen als Viereck, das ist für den Schatten dahinter genau genug. */
export const STAEMME: readonly Kasten[] = [...HINDERNISSE, ...WILDTEILE].filter((h) => h.art === 'baum' || h.art === 'stamm').map((h) => ({ x0: h.x - h.b / 2, x1: h.x + h.b / 2, z0: h.z - h.t / 2, z1: h.z + h.t / 2, y: h.y }));
/** Wohin ein Möbel seine Rückseite kehrt. */
const RUECKEN: readonly (readonly [MoebelArt, 'x' | 'z', -1 | 1])[] = [['fernsehbank', 'z', 1], ['kuehlschrank', 'z', -1], ['riesenregal', 'z', -1], ['kommode', 'x', 1], ['vorratsschrank', 'x', 1]];
/** Die Gänge zwischen einem hohen Möbel und der Wand dahinter. An beiden Enden sind sie offen, nur hinter dem Vorratsschrank an einem: Dort schaut und langt die Hand hinein. */
export const GAENGE: readonly Rechteck[] = [
  ...RUECKEN.map(([art, achse, seite]): Rechteck => {
    const m = MOEBEL.find((x) => x.art === art)!, wand = achse === 'z' ? (m.z > MAUER.z ? (seite > 0 ? INNEN.z1 : MAUER.z + MAUER.dicke / 2) : INNEN.z0) : INNEN.x1, kante = achse === 'z' ? m.z + (seite * m.t) / 2 : m.x + (seite * m.b) / 2;
    return achse === 'z' ? { x: m.x, z: (kante + wand) / 2, b: m.b, t: Math.abs(wand - kante) } : { x: (kante + wand) / 2, z: m.z, b: Math.abs(wand - kante), t: m.t };
  }),
  { x: (SCHRANK.x0 + SCHRANK.x1) / 2, z: (INNEN.z0 + SCHRANK.z0) / 2, b: SCHRANK.x1 - SCHRANK.x0, t: SCHRANK.z0 - INNEN.z0 },
];
/** Steht hier jemand hinter einem Möbel? */
export const imGang = (p: Punkt): boolean => GAENGE.some((g) => Math.abs(p.x - g.x) <= g.b / 2 && Math.abs(p.z - g.z) <= g.t / 2);
const bisRand = (k: Kasten, p: Punkt): number => Math.hypot(Math.max(0, k.x0 - p.x, p.x - k.x1), Math.max(0, k.z0 - p.z, p.z - k.z1));
const darin = (k: Kasten, p: Punkt): boolean => p.x > k.x0 && p.x < k.x1 && p.z > k.z0 && p.z < k.z1;

/** Verbirgt ein Möbel, der Kleiderschrank oder draußen ein Baum oder etwas Grünes diese Stelle gerade vor der Hand? `y`: so hoch steht die Figur, ohne Angabe auf dem Boden. Mauern prüft freieSicht(). */
export function gedeckt(hand: Punkt, p: Punkt & { y?: number }): boolean {
  const y = p.y ?? 0;
  if (gruenBei(p)) return true;
  if (inHoehle(p)) return true;
  // In der Höhle im Aquarium ist es dunkel, aber hinein langt sie: Dicht davor sieht sie ihn.
  if (inRiffhoehle({ ...p, y })) return Math.hypot(p.x - hand.x, p.z - hand.z) > DECKUNG.nah;
  if (y < 0 || Math.hypot(p.x - hand.x, p.z - hand.z) <= DECKUNG.nah) return false;
  // Durch die Hauswand deckt nichts: Wer draußen an ihr entlangläuft, stünde sonst hinter dem Regal im Zimmer.
  return imIrrgang(p) || unterRaumschiff(p) || unterGlashaus(p) || imBadversteck(p) || (drinnen(p) && !imWildgarten(p) ? DECKMOEBEL : STAEMME).some((k) => k.y >= y + MENSCH.hoehe && bisRand(k, p) <= DECKUNG.dicht && !(k.y <= HANDHOCH && darin(k, hand)) && trifft(hand, p, k));
}
