/** Den Schlüssel aus dem Kästchen kullern lassen: Gedreht wird das ganze Kästchen, er fällt, bis ihn eine Wand aufhält. Grüner Schleim hält ihn fest, dann geht es am Anfang weiter. */
import { KNACK } from '../werte.js';
import type { KippAufgabe, Kipplage, KnackZugMehr } from './aufgaben.js';
import type { Knackspiel } from './index.js';

const { kippkasten: Z } = KNACK;
const N = Z.seite, EPS = 1e-6;
/** Wohin er nach so vielen Drehungen rechtsherum fällt, im Kästchen gesehen: Dreht man es rechtsherum, liegt seine rechte Seite unten. */
export const FAELLT = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
/** Nach so vielen Drehungen ist dieselbe Seite unten wie nach dieser, 0 bis 3. */
export const unten = (dreh: number): number => ((dreh % 4) + 4) % 4;

type Bau = Pick<KippAufgabe, 'quer' | 'hoch' | 'schleim' | 'loch'>;
/** Alle Fächer, durch die er bei dieser Lage fällt, mit dem, in dem er liegt; und was am Ende ist. */
export function falle(k: Bau, { fach, dreh }: Kipplage): { weg: number[]; ende: 'liegt' | 'klebt' | 'raus' } {
  const nach = unten(dreh), [dx, dy] = FAELLT[nach]!, weg = [fach];
  for (let f = fach; ;) {
    if (f === k.loch.fach && nach === k.loch.nach) return { weg, ende: 'raus' };
    const x = f % N + dx, y = Math.floor(f / N) + dy, naechstes = y * N + x;
    const wand = dy !== 0 ? k.quer.includes(Math.min(f, naechstes)) : k.hoch.includes(Math.min(f, naechstes));
    if (x < 0 || y < 0 || x >= N || y >= N || wand) return { weg, ende: 'liegt' };
    weg.push(f = naechstes);
    if (k.schleim.includes(f)) return { weg, ende: 'klebt' };
  }
}
/** Die kürzeste Folge von Drehungen hinaus (1 rechtsherum, -1 links), oder null. Danach stellt das Kästchen seine Aufgaben, und so spielt es ein Bot. */
export function loesung(k: Bau, von: Kipplage): number[] | null {
  const war = new Set<number>(), lauf: { lage: Kipplage; folge: number[] }[] = [{ lage: von, folge: [] }];
  for (const { lage, folge } of lauf) for (const d of [1, -1]) {
    const dreh = lage.dreh + d, { weg, ende } = falle(k, { fach: lage.fach, dreh }), fach = weg.at(-1)!, name = fach * 4 + unten(dreh);
    if (ende === 'raus') return [...folge, d];
    if (ende === 'klebt' || war.has(name)) continue;
    war.add(name);
    lauf.push({ lage: { fach, dreh }, folge: [...folge, d] });
  }
  return null;
}

/** Ausgesucht unter vielen Tausend: Jede Wand hängt am Rand oder an einer anderen, von überall geht es noch hinaus, und neben dem richtigen Weg wartet Schleim. Das prüft der Test. */
const KAESTCHEN: readonly Bau[] = [
  { quer: [1, 3, 6, 10], hoch: [1, 10], schleim: [12, 1], loch: { fach: 0, nach: 3 } },
  { quer: [1, 2, 6, 11], hoch: [6, 12], schleim: [0, 6], loch: { fach: 12, nach: 3 } },
  { quer: [0, 9, 10, 11], hoch: [2, 6], schleim: [4, 13], loch: { fach: 12, nach: 3 } },
  { quer: [6, 8], hoch: [0, 4, 9], schleim: [15], loch: { fach: 12, nach: 0 } },
  { quer: [3], hoch: [2, 4, 8, 12], schleim: [7, 13], loch: { fach: 15, nach: 0 } },
  { quer: [7], hoch: [4, 6, 8, 14], schleim: [0], loch: { fach: 3, nach: 2 } },
  { quer: [1, 2, 4, 9], hoch: [8, 14], schleim: [3], loch: { fach: 15, nach: 1 } },
  { quer: [4, 5], hoch: [6, 10, 13], schleim: [3], loch: { fach: 0, nach: 2 } },
  { quer: [2, 3], hoch: [0, 4], schleim: [14, 0], loch: { fach: 12, nach: 0 } },
  { quer: [0, 2, 5, 6], hoch: [1, 2], schleim: [11], loch: { fach: 3, nach: 1 } },
];
const wechsel = (folge: readonly number[]): number => folge.filter((d, i) => i > 0 && d !== folge[i - 1]).length;
/** Jedes Kästchen mit allen Lagen, in denen es anfangen darf. */
export const KIPPRAETSEL: readonly (Bau & { anfaenge: readonly Kipplage[] })[] = KAESTCHEN.map((k) => ({
  ...k,
  anfaenge: Array.from({ length: N * N * 4 }, (_, i): Kipplage => ({ fach: Math.floor(i / 4), dreh: i % 4 })).filter((lage) => {
    if (k.schleim.includes(lage.fach) || falle(k, lage).weg.length > 1 || falle(k, lage).ende !== 'liegt') return false;
    const folge = loesung(k, lage);
    return folge !== null && folge.length >= Z.drehungen.von && folge.length <= Z.drehungen.bis && wechsel(folge) >= Z.wechsel;
  }),
}));
/** Dasselbe Kästchen im Spiegel: links und rechts vertauscht. */
function gespiegelt(k: Bau & { anfang: Kipplage }): Bau & { anfang: Kipplage } {
  const um = (f: number): number => Math.floor(f / N) * N + N - 1 - (f % N);
  // Die Wand rechts von einem Fach steht im Spiegel links davon, also rechts vom Nachbarn.
  return { quer: k.quer.map(um), hoch: k.hoch.map((f) => um(f) - 1), schleim: k.schleim.map(um), loch: { fach: um(k.loch.fach), nach: unten(-k.loch.nach) }, anfang: { fach: um(k.anfang.fach), dreh: unten(-k.anfang.dreh) } };
}

export const kippkasten: Knackspiel<KippAufgabe, Extract<KnackZugMehr, { spiel: 'kippkasten' }>> = {
  neu(zufall) {
    const { anfaenge, ...bau } = KIPPRAETSEL[Math.floor(zufall() * KIPPRAETSEL.length)]!, gewaehlt = { ...bau, anfang: anfaenge[Math.floor(zufall() * anfaenge.length)]! };
    const { quer, hoch, schleim, loch, anfang } = zufall() < 0.5 ? gespiegelt(gewaehlt) : gewaehlt;
    return { art: 'kippkasten', quer: [...quer], hoch: [...hoch], schleim: [...schleim], loch: { ...loch }, anfang: { ...anfang }, ...anfang, klebt: null, rausUm: null, raus: false };
  },
  zug(a, { dreh }, um) {
    if (a.rausUm !== null) return kippkasten.schritt!(a, um);
    if (dreh === null) return 'nichts';
    const nach = a.dreh + (dreh === 'rechts' ? 1 : -1), { weg, ende } = falle(a, { fach: a.fach, dreh: nach }), fach = weg.at(-1)!;
    if (ende === 'klebt') { a.klebt = { fach, dreh: nach }; Object.assign(a, a.anfang); return 'falsch'; }
    Object.assign(a, { fach, dreh: nach, klebt: null });
    if (ende === 'raus') a.rausUm = um + Z.faellt;
    return 'weiter';
  },
  schritt(a, zeit) {
    if (a.rausUm === null || zeit < a.rausUm - EPS) return 'nichts';
    a.raus = true;
    return 'gut';
  },
  // Ein halb gedrehtes Kästchen ist nicht halb offen.
  anteil: (a) => (a.raus ? 1 : 0),
};
