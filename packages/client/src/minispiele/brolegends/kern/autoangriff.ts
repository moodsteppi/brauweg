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

import { t } from '../../../i18n';
import { tf } from '../../../i18n/einsetzen';
import { ELEMENT_REIHE, type Element } from './elemente';
import { type Zahlen, mitTextenJe, prozent, ziffern } from './texte';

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

type Autodaten = Omit<Autoangriff, 'name' | 'kurz' | 'text'> & { readonly zahlen: Zahlen };

/** Name und Texte stehen im Wörterbuch (`brolegends-kern`), `zahlen` füllt die Lücken darin. */
const DATEN: Readonly<Record<Element, Autodaten>> = {
  eis: {
    element: 'eis',
    id: 'auto-eis',
    schaden: 62,
    schadenJeStufe: 8,
    reichweite: 7,
    takt: 0.72,
    nah: false,
    geschoss: 'splitter',
    tempo: 22,
    zahlen: { jeder: AUTO.eis.jeder, prozent: AUTO.eis.kalt, dauer: AUTO.eis.dauer },
  },
  feuer: {
    element: 'feuer',
    id: 'auto-feuer',
    schaden: 52,
    schadenJeStufe: 7,
    reichweite: 7,
    takt: 0.74,
    nah: false,
    geschoss: 'glut',
    tempo: 19,
    zahlen: { dauer: AUTO.feuer.brandDauer, prozent: prozent(AUTO.feuer.brandAnteil) },
  },
  blitz: {
    element: 'blitz',
    id: 'auto-blitz',
    schaden: 48,
    schadenJeStufe: 6,
    reichweite: 6,
    takt: 0.6,
    nah: false,
    geschoss: 'funke',
    tempo: 30,
    zahlen: { jeder: AUTO.blitz.jeder, prozent: prozent(AUTO.blitz.sprungAnteil) },
  },
  tier: {
    element: 'tier',
    id: 'auto-tier',
    schaden: 82,
    schadenJeStufe: 10,
    reichweite: 2.6,
    takt: 0.76,
    nah: true,
    geschoss: null,
    tempo: 0,
    zahlen: { prozent: AUTO.tier.lebensraub },
  },
  erde: {
    element: 'erde',
    id: 'auto-erde',
    schaden: 88,
    schadenJeStufe: 10,
    reichweite: 5.5,
    takt: 0.92,
    nah: false,
    geschoss: 'kiesel',
    tempo: 17,
    zahlen: { prozent: prozent(AUTO.erde.bauten - 1) },
  },
  dunkel: {
    element: 'dunkel',
    id: 'auto-dunkel',
    schaden: 60,
    schadenJeStufe: 8,
    reichweite: 6.5,
    takt: 0.72,
    nah: false,
    geschoss: 'schatten',
    tempo: 21,
    zahlen: { prozent: prozent(AUTO.dunkel.heilung) },
  },
};

export const AUTOANGRIFFE: Readonly<Record<Element, Autoangriff>> = mitTextenJe<Element, Autodaten, 'name' | 'kurz' | 'text'>(DATEN, 'auto', ['name', 'kurz', 'text']);

/** Der Auto-Angriff eines Pinguins, `null`, solange er keinen gewählt hat. */
export const autoVon = (h: { readonly auto: Element | null }): Autoangriff | null => (h.auto ? AUTOANGRIFFE[h.auto] : null);

/** Die Geschosse aller Auto-Angriffe: Kommt eines an, ist das ein Grundangriff (welt.ts, `grundTreffer`). */
export const AUTO_GESCHOSSE: readonly string[] = ['ball', ...ELEMENT_REIHE.map((e) => AUTOANGRIFFE[e].geschoss).filter((g) => g !== null)];

/** Das Element als Zahl für den Funk (−1 = keins) und zurück. */
export const autoNr = (e: Element | null): number => (e ? ELEMENT_REIHE.indexOf(e) : -1);
export const autoPer = (nr: number): Element | null => ELEMENT_REIHE[nr] ?? null;

/** Takt als Wort für die Karte: „0,72 s". */
export const taktWort = (a: Autoangriff): string => tf('brolegends.kern.sekunden', { n: ziffern(a.takt) });
/** Reichweite als Wort: „7 m", im Nahkampf „Nahkampf". */
export const weiteWort = (a: Autoangriff): string => (a.nah ? t('brolegends.kern.nahkampf') : tf('brolegends.kern.meter', { n: ziffern(a.reichweite) }));
