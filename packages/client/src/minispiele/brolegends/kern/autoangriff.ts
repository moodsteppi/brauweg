/**
 * BroLegends: die Auto-Angriffe (Tom, 19.12.2026: „Es soll verschiedene Auto-Attacks geben. Also du startest auf
 * Level 0 und kannst keine Fähigkeit auswählen, sondern nur eine Auto-Attack. Und die hat auch schon ein Element.").
 *
 * Je Element einer, mit eigenen Zahlen und einer kleinen eigenen Wirkung. Gewählt wird vor dem Kampf aus allen
 * sechs (`Startwahl.tsx`, `waehleAuto` in welt.ts). Der Auto-Angriff gehört zu seinem Element und zählt für dessen
 * Boni mit wie eine Fähigkeit (`zaehleHeld` in elemente.ts).
 *
 * Alle Zahlen stehen hier, damit Tom sie an einer Stelle ändern kann. Wer noch keinen gewählt hat, schlägt mit den
 * Grundwerten des Pinguins (`PINGUIN` in welt.ts) — das gibt es nur in der Startwahl und in Proben.
 */

import { ELEMENT_REIHE, type Element } from './elemente';

/** Die Geschosse der Auto-Angriffe (welt.ts, `GeschossArt`); Tier schlägt zu, ohne etwas zu werfen. */
export type AutoGeschoss = 'splitter' | 'glut' | 'funke' | 'kiesel' | 'schatten';

export interface Autoangriff {
  readonly element: Element;
  /** Kennung für Bild und Zeichen: `auto-eis` … (`bilder/faehigkeiten/auto-<element>.webp`, sonst `Zeichen.tsx`). */
  readonly id: string;
  readonly name: string;
  /** Schaden je Treffer auf Stufe 0 und 1, und wie viel je weiterer Stufe dazukommt. */
  readonly schaden: number;
  readonly schadenJeStufe: number;
  /** Reichweite in Metern, vom Rand des Ziels gemessen. */
  readonly reichweite: number;
  /** Sekunden zwischen zwei Angriffen. */
  readonly takt: number;
  /** Nahkampf: Der Treffer sitzt sofort, es fliegt nichts. */
  readonly nah: boolean;
  readonly geschoss: AutoGeschoss | null;
  /** Wie schnell das Geschoss fliegt (m/s). */
  readonly tempo: number;
  /** Eine Zeile für die Karte in der Startwahl. */
  readonly kurz: string;
  /** Die Wirkung in einem Satz — für den Hinweis am Knopf. */
  readonly text: string;
}

/**
 * Die besonderen Wirkungen, je Element eine:
 * - Eis: Jeder dritte Treffer unterkühlt (langsamer).
 * - Feuer: Jeder Treffer brennt nach — ein Brand, der nicht stapelt. Wer brennt, nimmt von Grundangriffen mehr
 *   (`KOMBO.angriffAufBrennend`), deshalb ist der Grundschaden niedriger.
 * - Blitz: Jeder vierte Treffer springt als Funke auf einen zweiten Gegner.
 * - Tier: Nahkampf mit Lebensraub.
 * - Erde: schwerer Wurf, der Bauten härter trifft.
 * - Dunkel: Jeder Treffer heilt um einen Teil des Schadens.
 */
export const AUTO = {
  eis: { jeder: 3, kalt: 25, dauer: 1.5 },
  feuer: { brandAnteil: 0.3, brandDauer: 3 },
  blitz: { jeder: 4, sprungWeit: 4.5, sprungAnteil: 0.6 },
  tier: { lebensraub: 8 },
  erde: { bauten: 1.3 },
  dunkel: { heilung: 0.12 },
} as const;

const pz = (x: number): string => String(Math.round(x * 100));

export const AUTOANGRIFFE: Record<Element, Autoangriff> = {
  eis: {
    element: 'eis',
    id: 'auto-eis',
    name: 'Eissplitter',
    schaden: 62,
    schadenJeStufe: 8,
    reichweite: 7,
    takt: 0.72,
    nah: false,
    geschoss: 'splitter',
    tempo: 22,
    kurz: 'Jeder dritte Treffer macht langsam.',
    text: `Ein Splitter aus Eis. Jeder ${AUTO.eis.jeder}. Treffer unterkühlt das Ziel: ${AUTO.eis.kalt} % langsamer für ${String(AUTO.eis.dauer).replace('.', ',')} s.`,
  },
  feuer: {
    element: 'feuer',
    id: 'auto-feuer',
    name: 'Glutwurf',
    schaden: 52,
    schadenJeStufe: 7,
    reichweite: 7,
    takt: 0.74,
    nah: false,
    geschoss: 'glut',
    tempo: 19,
    kurz: 'Treffer brennen nach.',
    text: `Ein Brocken Glut. Jeder Treffer brennt ${AUTO.feuer.brandDauer} s nach (${pz(AUTO.feuer.brandAnteil)} % des Treffers, stapelt nicht) — und wer brennt, nimmt von Angriffen mehr.`,
  },
  blitz: {
    element: 'blitz',
    id: 'auto-blitz',
    name: 'Funkenschlag',
    schaden: 48,
    schadenJeStufe: 6,
    reichweite: 6,
    takt: 0.6,
    nah: false,
    geschoss: 'funke',
    tempo: 30,
    kurz: 'Schnell. Jeder vierte Treffer springt über.',
    text: `Schnelle Funken, etwas kürzer. Jeder ${AUTO.blitz.jeder}. Treffer springt auf einen zweiten Gegner in der Nähe (${pz(AUTO.blitz.sprungAnteil)} % Schaden).`,
  },
  tier: {
    element: 'tier',
    id: 'auto-tier',
    name: 'Flossenklatscher',
    schaden: 82,
    schadenJeStufe: 10,
    reichweite: 2.6,
    takt: 0.76,
    nah: true,
    geschoss: null,
    tempo: 0,
    kurz: 'Nahkampf: harter Schlag, heilt etwas.',
    text: `Nahkampf: ein Schlag mit der Flosse, deutlich härter als jeder Wurf. ${AUTO.tier.lebensraub} % Lebensraub.`,
  },
  erde: {
    element: 'erde',
    id: 'auto-erde',
    name: 'Kieselwurf',
    schaden: 88,
    schadenJeStufe: 10,
    reichweite: 5.5,
    takt: 0.92,
    nah: false,
    geschoss: 'kiesel',
    tempo: 17,
    kurz: 'Schwer und langsam. Stark gegen Türme.',
    text: `Ein schwerer Stein: kurze Reichweite, langsamer Takt, harter Treffer. Türme und Nexus nehmen ${pz(AUTO.erde.bauten - 1)} % mehr.`,
  },
  dunkel: {
    element: 'dunkel',
    id: 'auto-dunkel',
    name: 'Schattenbiss',
    schaden: 60,
    schadenJeStufe: 8,
    reichweite: 6.5,
    takt: 0.72,
    nah: false,
    geschoss: 'schatten',
    tempo: 21,
    kurz: 'Jeder Treffer heilt dich ein wenig.',
    text: `Ein Schatten, der zubeißt. Jeder Treffer heilt dich um ${pz(AUTO.dunkel.heilung)} % des Schadens.`,
  },
};

/** Der Auto-Angriff eines Pinguins, `null`, solange er keinen gewählt hat. */
export const autoVon = (h: { readonly auto: Element | null }): Autoangriff | null => (h.auto ? AUTOANGRIFFE[h.auto] : null);

/** Die Geschosse aller Auto-Angriffe: Kommt eines an, ist das ein Grundangriff (welt.ts, `grundTreffer`). */
export const AUTO_GESCHOSSE: readonly string[] = ['ball', ...ELEMENT_REIHE.map((e) => AUTOANGRIFFE[e].geschoss).filter((g) => g !== null)];

/** Das Element als Zahl für den Funk (−1 = keins) und zurück. */
export const autoNr = (e: Element | null): number => (e ? ELEMENT_REIHE.indexOf(e) : -1);
export const autoPer = (nr: number): Element | null => ELEMENT_REIHE[nr] ?? null;

/** Takt als Wort für die Karte: „0,72 s". */
export const taktWort = (a: Autoangriff): string => `${String(a.takt).replace('.', ',')} s`;
/** Reichweite als Wort: „7 m", im Nahkampf „Nahkampf". */
export const weiteWort = (a: Autoangriff): string => (a.nah ? 'Nahkampf' : `${String(a.reichweite).replace('.', ',')} m`);
