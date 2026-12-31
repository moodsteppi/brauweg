/**
 * Tastenbelegung für Tastatur und Controller (Robin, 07.12.2026: „Xbox-
 * Controller per Bluetooth, und in den Einstellungen eine Tastenbelegung je
 * Spiel, für Controller und für Maus & Tastatur").
 *
 * Ein Spiel liest keine Tasten mehr selbst, sondern fragt hier nach seiner
 * Aktion („lenken links", „Item"). Was der Spieler umgestellt hat, liegt im
 * Gerät (localStorage) — Tastenbelegung ist eine Sache des Geräts, nicht des
 * Kontos: Der Rechner hat eine Tastatur, das Tablet einen Controller.
 *
 * Controller kommen über die Gamepad-Schnittstelle des Browsers. Gezählt wird
 * nach dem „standard"-Layout, das Chrome, Safari und Firefox für Xbox- und
 * PlayStation-Controller liefern: Knopf 0 = A/✕, 1 = B/○, 2 = X/□, 3 = Y/△,
 * 4/5 = LB/RB, 6/7 = LT/RT, 8 = Back, 9 = Start, 12–15 = Steuerkreuz
 * hoch/runter/links/rechts; Achse 0/1 = linker Stick, 2/3 = rechter Stick.
 *
 * Nur Spiele, die schon Tasten hatten (Robin: „für die weiteren Spiele eh
 * erstmal unnötig"). Neue kommen in `SPIELE_MIT_TASTEN`.
 */

import { t } from '../i18n';
import { tf } from '../i18n/einsetzen';
import { imUmfang } from '../umfang';
import type { PadFamilie } from './pads';

/** Ein Knopf oder eine Stick-Richtung am Controller. */
export type PadTaste = { knopf: number } | { achse: number; richtung: 1 | -1 };

export interface AktionTasten {
  /** `KeyboardEvent.key` in Kleinbuchstaben (`' '` ist die Leertaste). */
  tasten: string[];
  pad: PadTaste[];
}

export interface AktionDef extends AktionTasten {
  id: string;
  name: string;
}

export interface SpielTasten {
  spiel: string;
  name: string;
  aktionen: readonly AktionDef[];
}

/** Namen als Getter: Die Liste entsteht einmal beim Laden, die Sprache kann danach wechseln. */
export const SPIELE_MIT_TASTEN: readonly SpielTasten[] = [
  {
    spiel: 'kart',
    get name() { return t('game.kart'); },
    aktionen: [
      { id: 'links', get name() { return t('tasten.kart.links'); }, tasten: ['arrowleft', 'a'], pad: [{ achse: 0, richtung: -1 }, { knopf: 14 }] },
      { id: 'rechts', get name() { return t('tasten.kart.rechts'); }, tasten: ['arrowright', 'd'], pad: [{ achse: 0, richtung: 1 }, { knopf: 15 }] },
      { id: 'drift', get name() { return t('tasten.kart.drift'); }, tasten: [' ', 'shift'], pad: [{ knopf: 5 }, { knopf: 7 }] },
      { id: 'bremse', get name() { return t('tasten.kart.bremse'); }, tasten: ['arrowdown', 's'], pad: [{ knopf: 6 }, { knopf: 1 }] },
      { id: 'item', get name() { return t('tasten.kart.item'); }, tasten: ['e', 'enter'], pad: [{ knopf: 0 }, { knopf: 4 }] },
      // Y/Dreieck und X/Viereck sind am Controller noch frei; gehalten schaut man nach hinten und wirft nach hinten.
      { id: 'zurueck', get name() { return t('tasten.kart.zurueck'); }, tasten: ['r', 'c'], pad: [{ knopf: 3 }, { knopf: 2 }] },
      // Hupe (09.12.2026): H ist im Kart sonst frei, am Controller der gedrückte linke Stick (L3) — den braucht nichts.
      { id: 'hupe', get name() { return t('tasten.kart.hupe'); }, tasten: ['h'], pad: [{ knopf: 10 }] },
    ],
  },
];

const SCHLUESSEL = 'brauweg.tastenbelegung.v1';
type Gespeichert = Record<string, Record<string, Partial<AktionTasten>>>;

let speicher: Gespeichert | null = null;
const hoerer = new Set<() => void>();

function lesen(): Gespeichert {
  if (speicher) return speicher;
  try {
    const roh = JSON.parse(localStorage.getItem(SCHLUESSEL) ?? '{}') as unknown;
    speicher = roh && typeof roh === 'object' ? (roh as Gespeichert) : {};
  } catch {
    speicher = {};
  }
  return speicher;
}

function schreiben(neu: Gespeichert): void {
  speicher = neu;
  try {
    localStorage.setItem(SCHLUESSEL, JSON.stringify(neu));
  } catch {
    /* Privatmodus: gilt dann nur bis zum Neuladen. */
  }
  for (const h of hoerer) h();
}

/** Bei jeder Änderung der Belegung (Einstellungsseite) — zum Neuzeichnen. */
export function beiAenderung(h: () => void): () => void {
  hoerer.add(h);
  return () => hoerer.delete(h);
}

export function spielTasten(spiel: string): SpielTasten | undefined {
  return SPIELE_MIT_TASTEN.find((s) => s.spiel === spiel);
}

/** Die gültige Belegung eines Spiels: Vorgabe, überschrieben mit dem Gespeicherten. */
export function belegung(spiel: string): Record<string, AktionTasten> {
  const def = spielTasten(spiel);
  const eigen = lesen()[spiel] ?? {};
  const aus: Record<string, AktionTasten> = {};
  for (const a of def?.aktionen ?? []) {
    const e = eigen[a.id];
    aus[a.id] = { tasten: e?.tasten ?? a.tasten, pad: e?.pad ?? a.pad };
  }
  return aus;
}

/** Eine Aktion neu belegen: Tastatur oder Controller, die neue Taste ersetzt die alten. */
export function belegen(spiel: string, aktion: string, art: 'tasten', wert: string): void;
export function belegen(spiel: string, aktion: string, art: 'pad', wert: PadTaste): void;
export function belegen(spiel: string, aktion: string, art: 'tasten' | 'pad', wert: string | PadTaste): void {
  const alt = lesen();
  const fuerSpiel = { ...(alt[spiel] ?? {}) };
  fuerSpiel[aktion] = { ...(fuerSpiel[aktion] ?? {}), [art]: [wert] };
  schreiben({ ...alt, [spiel]: fuerSpiel });
}

export function zuruecksetzen(spiel: string): void {
  const alt = { ...lesen() };
  delete alt[spiel];
  schreiben(alt);
}

/** Welche Aktion löst diese Taste aus? `null`, wenn keine. */
export function aktionZuTaste(spiel: string, key: string): string | null {
  const k = key.toLowerCase();
  for (const [id, b] of Object.entries(belegung(spiel))) if (b.tasten.includes(k)) return id;
  return null;
}

/** Controller sind ein eigener Schalter im Umfang: Beim Release bleiben sie aus (Robin, 07.12.2026). */
export function controllerFrei(): boolean {
  return imUmfang('controller');
}

/** Lesbarer Name einer Taste für die Einstellungsseite. */
export function tastenName(key: string): string {
  const namen: Record<string, string> = {
    ' ': t('tasten.name.leertaste'), arrowleft: '←', arrowright: '→', arrowup: '↑', arrowdown: '↓',
    shift: t('tasten.name.umschalt'), enter: 'Enter', control: t('tasten.name.strg'), alt: 'Alt', tab: 'Tab', backspace: t('tasten.name.ruecktaste'),
  };
  return namen[key] ?? (key.length === 1 ? key.toUpperCase() : key);
}

/** Steuerkreuz: In der Tabelle steht nur der Pfeil, das Wort davor setzt `padName` in der aktiven Sprache. */
const KREUZ = ['↑', '↓', '←', '→'];

/**
 * Knopfnamen je Gerät. Die Schnittstelle zählt nach der Lage (0 = unten, 1 = rechts, 2 = links, 3 = oben), die
 * Aufschrift ist je Hersteller eine andere: Xbox A/B/X/Y, PlayStation ✕/○/□/△, und Nintendo hat A und B, X und Y
 * genau vertauscht (unten B, rechts A, links Y, oben X). Ein unbekanntes Pad heißt wie Xbox — so beschriften die
 * meisten Fremd-Controller (8BitDo, Logitech) ihre Knöpfe.
 */
const KNOPF_NAMEN: Record<PadFamilie, readonly string[]> = {
  xbox: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L-Stick', 'R-Stick', ...KREUZ, 'Home'],
  andere: ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'Back', 'Start', 'L-Stick', 'R-Stick', ...KREUZ, 'Home'],
  playstation: ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', ...KREUZ, 'PS'],
  nintendo: ['B', 'A', 'Y', 'X', 'L', 'R', 'ZL', 'ZR', '−', '+', 'L-Stick', 'R-Stick', ...KREUZ, 'Home'],
};

/** Name eines Knopfs oder einer Stick-Richtung, beschriftet wie auf dem Gerät (ohne Gerät: Xbox). */
export function padName(p: PadTaste, familie: PadFamilie = 'xbox'): string {
  if ('knopf' in p) {
    const name = KNOPF_NAMEN[familie][p.knopf];
    if (name === undefined) return tf('tasten.name.knopf', { n: p.knopf });
    return KREUZ.includes(name) ? tf('tasten.name.kreuz', { pfeil: name }) : name;
  }
  const stick = p.achse < 2 ? 'L-Stick' : 'R-Stick';
  const waagrecht = p.achse % 2 === 0;
  return `${stick} ${waagrecht ? (p.richtung < 0 ? '←' : '→') : p.richtung < 0 ? '↑' : '↓'}`;
}
