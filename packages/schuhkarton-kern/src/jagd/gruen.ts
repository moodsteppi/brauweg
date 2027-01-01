/**
 * Das Grüne im Garten, in dem man verschwindet: hohes Gras, Büsche und der Gang durch eine dicke Hecke.
 *
 * Wer darin steckt, den sieht das Alien gar nicht, auch nicht aus der Nähe: Seine Figur fehlt, und nichts, was er dort tut, kommt bei ihm an (gedeckt() in deckung.ts, die
 * EINE Stelle dafür). Das wirkt sofort, denn hier läuft man hindurch; in einen Strauch (DINGE in arena.ts) duckt man sich, und das dauert einen Augenblick.
 *
 * - Gras und Busch verbergen nur: Eine Hand, die genau dort zupackt, fängt trotzdem. Im Gras läuft man langsamer, und wer darin hüpft, schaut heraus.
 * - In den Heckengang kommt keine Hand hinein. Er ist niedrig, man kommt darin nur geduckt voran.
 * - Ewig sitzt darin niemand: Die Schallwelle findet wie überall, wer rennt (horchen.ts), und wer zu lange in derselben Deckung bleibt, den verrät ein Rascheln (rascheln.ts).
 *
 * Im Wildgarten wächst dasselbe in mehr Arten: Schilf gilt wie Gras, Farn und Laub wie ein Busch (`wild` sagt, wie es aussieht). Und der hohle Baum dort ist wie ein Heckengang:
 * Keine Hand kommt hinein, aber auch darin raschelt, wer zu lange bleibt, und haut die Faust gegen den Stamm, fliegt man heraus (schlag.ts).
 *
 * Es stößt niemand daran; woran man stößt, die Hecke selbst, steht in grund.ts.
 */
import { LOCHRICHTUNG, RIESENBAUM, WILDGRUEN, imWildgarten } from './wildgarten.js';
import { DICKHECKEN, GRUND, HECKENGANG, UMRISS } from './grund.js';
import type { Punkt, Rechteck } from './typen.js';
import { GARTENWERTE } from './werte.js';

export type GruenArt = 'gras' | 'busch' | 'heckengang' | 'baumloch';
/** `wild`: im Wildgarten, und so sieht es aus. */
export interface Gruen extends Rechteck { nr: number; art: GruenArt; rund?: true; wild?: (typeof WILDGRUEN)[number]['art'] | 'baum' }

/** So hoch wachsen Halme und Büsche. */
export const GRUENHOCH: Readonly<Record<GruenArt, number>> = { gras: 1.35, busch: 2.3, heckengang: HECKENGANG.hoch, baumloch: RIESENBAUM.decke };
/** Höher darf keiner mit den Füßen kommen, sonst schaut er oben heraus. */
const FUSSHOCH: Readonly<Record<GruenArt, number>> = { gras: 0.25, busch: 1.1, heckengang: HECKENGANG.hoch, baumloch: RIESENBAUM.decke };

const von = (x0: number, x1: number, z0: number, z1: number): Rechteck => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, b: x1 - x0, t: z1 - z0 });
/** Wo der Weg hindurchführt, reicht das Gras von einer Seite bis zur anderen: Außen herum geht es nicht. */
const GRAS: readonly Rechteck[] = [
  // Links vor der Kletterhecke, neben dem Rohr der Toilette: Wer aus Gitter oder Rohr kommt, ist erst einmal zu sehen. Oben zwischen Haustür und Bach und vor dem Tor.
  von(-10.4, -8.4, 27.6, 31.9), von(43.8, 46.2, GRUND.z0, UMRISS.z0), von(24.3, 28.2, -9.6, -4.4),
  // Rechts: zwischen Haus und Zaun, im Hof vor dem Tor und wo der Gang durch die Hecke endet.
  von(UMRISS.x1, 75.6, -4, 3.4), von(75.9, 78, -3.6, 0.8), von(76.2, 79.4, 6.3, 8.6),
  // Hier kommt nur vorbei, wer außen herumwill.
  von(-13.6, -5.6, 2.4, 7.6),
];
/** Mitte und Durchmesser. Jeder steht mitten auf dem kürzesten Weg. */
const BUESCHE: readonly (readonly [x: number, z: number, d: number])[] = [[-2.5, 39.6, 3.8], [15.3, -6.6, 3], [56.4, -6.7, 3.4], [78.6, -8.6, 3.4]];

export const GRUEN: readonly Gruen[] = [
  ...GRAS.map((r) => ({ ...r, art: 'gras' as const })),
  ...BUESCHE.map(([x, z, d]) => ({ x, z, b: d, t: d, art: 'busch' as const, rund: true as const })),
  ...DICKHECKEN.map((h) => ({ ...(h.achse === 'x' ? { x: h.x, z: h.gang, b: h.b, t: HECKENGANG.breit } : { x: h.gang, z: h.z, b: HECKENGANG.breit, t: h.t }), art: 'heckengang' as const })),
  // Immer hinten: Die Nummern der anderen bleiben.
  ...WILDGRUEN.map(({ art, ...r }) => ({ ...r, art: art === 'gras' || art === 'schilf' ? 'gras' as const : 'busch' as const, wild: art })),
  { x: RIESENBAUM.x, z: RIESENBAUM.z, b: 2 * RIESENBAUM.r - 0.2, t: 2 * RIESENBAUM.r - 0.2, art: 'baumloch' as const, rund: true as const, wild: 'baum' as const },
].map((g, nr) => ({ nr, ...g }));

const darin = (g: Gruen, { x, z }: Punkt): boolean => (g.rund ? Math.hypot(x - g.x, z - g.z) < g.b / 2 : Math.abs(x - g.x) < g.b / 2 && Math.abs(z - g.z) < g.t / 2);
/** Worin er gerade verschwindet; `y`: so hoch sind seine Füße, ohne Angabe am Boden. */
export function gruenBei(p: Punkt & { y?: number }): Gruen | null {
  const y = p.y ?? 0;
  // Das Haus ist groß, und gefragt wird sehr oft.
  if (y < 0 || (p.x > UMRISS.x0 && p.x < UMRISS.x1 && p.z > UMRISS.z0 && !imWildgarten(p))) return null;
  return GRUEN.find((g) => y < FUSSHOCH[g.art] && darin(g, p)) ?? null;
}
/** So weit ist es von hier bis zum nächsten Rand; in einem Gang nur längs, quer ist da ohnehin Laub. Außerhalb negativ. */
export function gruenRand(g: Gruen, { x, z }: Punkt): number {
  if (g.rund) return g.b / 2 - Math.hypot(x - g.x, z - g.z);
  const nachX = g.b / 2 - Math.abs(x - g.x), nachZ = g.t / 2 - Math.abs(z - g.z);
  return g.art !== 'heckengang' ? Math.min(nachX, nachZ) : g.b > g.t ? nachX : nachZ;
}
/** Aus dem Baum führt nur ein Weg: So weit (m) vor dem Stamm, mitten vor seinem Loch. */
const vorDemLoch = (weit: number): Punkt => ({ x: RIESENBAUM.x + LOCHRICHTUNG.x * (RIESENBAUM.r + weit), z: RIESENBAUM.z + LOCHRICHTUNG.z * (RIESENBAUM.r + weit) });
/** Die beiden Enden eines Heckengangs; beim Baum zweimal vor dem Loch. */
export const gangenden = (g: Rechteck & { art?: GruenArt }): [Punkt, Punkt] => (g.art === 'baumloch' ? [vorDemLoch(0.7), vorDemLoch(1.6)] : g.b > g.t ? [{ x: g.x - g.b / 2, z: g.z }, { x: g.x + g.b / 2, z: g.z }] : [{ x: g.x, z: g.z - g.t / 2 }, { x: g.x, z: g.z + g.t / 2 }]);
/** Hier langt keine Hand hinein: im Gang unter einer dicken Hecke und im hohlen Baum. */
export const unerreicht = (p: Punkt & { y?: number }): boolean => { const art = gruenBei(p)?.art; return art === 'heckengang' || art === 'baumloch'; };
export const imHeckengang = (p: Punkt & { y?: number }): boolean => gruenBei(p)?.art === 'heckengang';
/** So viel vom Tempo bleibt ihm hier, 1 ist alles. */
export const gruenTempo = (p: Punkt & { y?: number }): number => { const g = gruenBei(p); return g?.art === 'gras' ? GARTENWERTE.gras : g?.art === 'heckengang' ? GARTENWERTE.heckengang : 1; };
