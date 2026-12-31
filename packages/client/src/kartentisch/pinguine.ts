/**
 * Wer am Kartentisch als welcher Pinguin sitzt — und in welcher Haltung.
 *
 * Bewusst ohne React, damit die Zuordnung ohne DOM prüfbar bleibt
 * (`pinguine.test.ts`).
 *
 * **Die Figuren sind die Skins der Lobby** (`spind/skin.ts`). Gezeichnet
 * werden sie aber aus eigenen, kleinen Blättern unter
 * `public/kartentisch/pinguine/` — warum, steht in `tischpinguine.mjs`.
 */

import { FIGUREN, type Figur } from '../startseite/lobby';
import { figurVonSkin } from '../spind/skin';

/** Die Bewegungen, die ein Tisch-Pinguin kann. */
export type Haltung = 'stand' | 'jubeln' | 'daumen' | 'winken' | 'lachen';

export interface TischRaster {
  readonly name: Haltung;
  readonly bilder: number;
  /** Zellbreite als Vielfaches der Zellhöhe. */
  readonly weite: number;
  readonly sekunden: number;
  readonly zeile: number;
}

/**
 * Muss zu `TISCH` in `tischpinguine.mjs` passen (Reihenfolge = Zeile im
 * Blatt). Die Sekunden sind die der Lobby (`startseite/lobby.ts`).
 */
export const TISCH_RASTER: readonly TischRaster[] = [
  { name: 'stand', bilder: 6, weite: 1, sekunden: 1.6, zeile: 0 },
  { name: 'jubeln', bilder: 8, weite: 1.2, sekunden: 1.0, zeile: 1 },
  { name: 'daumen', bilder: 6, weite: 1, sekunden: 1.0, zeile: 2 },
  { name: 'winken', bilder: 8, weite: 1, sekunden: 1.2, zeile: 3 },
  { name: 'lachen', bilder: 8, weite: 1, sekunden: 1.2, zeile: 4 },
];

export const TISCH_SPALTEN = Math.max(...TISCH_RASTER.map((r) => r.bilder * r.weite));
export const TISCH_ZEILEN = TISCH_RASTER.length;

export function tischRaster(haltung: Haltung): TischRaster {
  return TISCH_RASTER.find((r) => r.name === haltung) ?? TISCH_RASTER[0]!;
}

/**
 * Dieselben Dateinamen wie `blattVon` in `startseite/lobby.ts`: Die drei Skins
 * (Tripo-Bros, 07.12.2026) heißen `bro`, `lebkuchen`, `astronaut`; die alten
 * Figuren tragen nur noch Bots, mit ihren bisherigen Blättern.
 */
export function tischBlatt(figur: Figur): string {
  return `/kartentisch/pinguine/${figur === 'basis' ? 'bro' : figur}.webp`;
}

/**
 * Die Figuren, die Bots tragen: die Kauf-Skins. `basis` fehlt
 * absichtlich: Das ist der Pinguin, mit dem jeder Mensch anfängt — trüge ein
 * Bot ihn auch, sähe man nicht, wer am Tisch echt ist.
 *
 * Bis zum 07.12.2026 standen hier die sechs alten Figuren (Fiete, Anne, …).
 * Seit es nur noch die drei Tripo-Bros gibt, säßen sie als einzige im alten
 * Stil am Tisch (Robin: „lös das mit den Bots“). Seit den drei weiteren Skins
 * (Rennfahrer, Kuh, Weihnachten) sind es fünf, und bis fünf Bots trägt jeder
 * einen anderen.
 */
const BOT_FIGUREN: readonly Figur[] = ['lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'];

export interface SitzFigurEingabe {
  readonly seat: number;
  readonly isBot: boolean;
  /** Der getragene Skin (`skin-<figur>`), wenn der Server ihn schickt. */
  readonly skin?: string | null;
}

/**
 * Figur je Sitz.
 *
 * Menschen tragen ihren Skin; schickt ein älterer Server keinen, sitzt dort
 * der Start-Pinguin. Bots bekommen reihum eine Figur aus `BOT_FIGUREN`, und
 * zwar eine, die am Tisch noch niemand trägt — sonst säßen zwei gleiche
 * Pinguine nebeneinander und man verwechselte sie beim Ausspielen. Die
 * Reihenfolge hängt nur an der Sitznummer, so sieht jedes Gerät dieselben
 * Bots.
 */
export function figurenAmTisch(sitze: readonly SitzFigurEingabe[]): Map<number, Figur> {
  const ergebnis = new Map<number, Figur>();
  const vergeben = new Set<Figur>();
  for (const sitz of sitze) {
    if (sitz.isBot) continue;
    const figur = figurVonSkin(sitz.skin ?? null);
    ergebnis.set(sitz.seat, figur);
    vergeben.add(figur);
  }
  const bots = sitze.filter((s) => s.isBot).sort((a, b) => a.seat - b.seat);
  const frei = BOT_FIGUREN.filter((f) => !vergeben.has(f));
  bots.forEach((sitz, i) => {
    const vorrat = frei.length > 0 ? frei : BOT_FIGUREN;
    ergebnis.set(sitz.seat, vorrat[i % vorrat.length]!);
  });
  return ergebnis;
}

/** Ist das eine Figur, die es als Tischblatt gibt? */
export function istTischFigur(figur: string): figur is Figur {
  return (FIGUREN as readonly string[]).includes(figur);
}
