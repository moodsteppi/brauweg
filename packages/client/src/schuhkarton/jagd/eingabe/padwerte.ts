/**
 * Was ein Controller gerade meldet, in den Worten des Spiels. Reine Rechnung; abgefragt wird in padquelle.ts.
 *
 * Die Schnittstelle zählt Knöpfe nach ihrer Lage. „Ja“ und „nein“ folgen der Aufschrift, weil jeder sein A sucht: Bei Nintendo sitzt es
 * rechts und nicht unten (`beitrittsKnoepfe` in eingabe/pads.ts, wie auf der ganzen Seite). Alles andere folgt der Lage unter dem Daumen.
 */
import { MENSCH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { padFamilie, type PadFamilie } from '../../../eingabe/pads';

export const PADKNOEPFE = ['ja', 'nein', 'links', 'oben', 'lb', 'rb', 'lt', 'rt', 'wahl', 'start', 'l3', 'r3', 'hoch', 'runter', 'nachLinks', 'nachRechts'] as const;
export type Padknopf = (typeof PADKNOEPFE)[number];
export interface Ausschlag { x: number; y: number }
export interface Padstand {
  familie: PadFamilie;
  /** Mit Totzone und Kurve, Länge höchstens 1. `y` zeigt nach unten, wie bei der Schnittstelle. */
  links: Ausschlag; rechts: Ausschlag;
  /** Wie weit die Trigger gezogen sind, 0 bis 1. */
  lt: number; rt: number;
  unten: ReadonlySet<Padknopf>;
  /** In diesem Bild gedrückt. */
  neu: ReadonlySet<Padknopf>;
  /** In diesem Bild losgelassen. */
  los: ReadonlySet<Padknopf>;
}
export const NULL: Ausschlag = { x: 0, y: 0 };
const LEER: ReadonlySet<Padknopf> = new Set();
export const RUHE: Padstand = { familie: 'xbox', links: NULL, rechts: NULL, lt: 0, rt: 0, unten: LEER, neu: LEER, los: LEER };

/** Bis hierhin gilt ein Stick als Mitte: Alte Controller stehen nie ganz still. Ab `voll` ist er ganz ausgelenkt, denn viele kommen nicht bis 1. */
const TOTZONE = 0.16, VOLL = 0.94;
/** Als Kreis gemessen, nicht je Achse: Sonst rastete ein schräger Stick an den Achsen ein. Liefert Richtung und Weg von 0 bis 1. */
export function ausschlag(x: number, y: number): { x: number; y: number; weit: number } {
  const l = Math.hypot(x, y);
  if (!(l > TOTZONE)) return { x: 0, y: 0, weit: 0 };
  return { x: x / l, y: y / l, weit: Math.min(1, (l - TOTZONE) / (VOLL - TOTZONE)) };
}
/**
 * Der Stick zum Laufen. Er beginnt dort, wo der Kern zuhört (`eingabeTot`), und steigt erst flach: Halb gezogen schleicht man, ohne darauf
 * achten zu müssen, und das obere Drittel rennt.
 */
export function laufkurve(x: number, y: number): Ausschlag {
  const a = ausschlag(x, y);
  if (a.weit === 0) return NULL;
  const kraft = MENSCH.eingabeTot + (1 - MENSCH.eingabeTot) * a.weit ** 1.35;
  return { x: a.x * kraft, y: a.y * kraft };
}
/** Der Stick zum Umsehen: fein in der Mitte, damit man genau zielt, und am Rand schnell. */
export function blickkurve(x: number, y: number): Ausschlag {
  const a = ausschlag(x, y), kraft = a.weit ** 1.8;
  return { x: a.x * kraft, y: a.y * kraft };
}

export interface Rohpad { id: string; axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] }
/** Welcher Knopf der Schnittstelle zu welchem Wort gehört. */
export function knopfNummer(k: Padknopf, f: PadFamilie): number {
  const n = PADKNOEPFE.indexOf(k);
  return f === 'nintendo' && n < 2 ? 1 - n : n;
}
/** `stumm`: Knöpfe, die noch von eben unten sind. Sie bedeuten nichts, bis sie einmal losgelassen wurden; dann fallen sie hier heraus. */
export function liesPad(p: Rohpad, vorher: ReadonlySet<Padknopf>, stumm: Set<Padknopf> = new Set()): Padstand {
  const familie = padFamilie(p.id), unten = new Set<Padknopf>(), wert = (n: number): number => { const b = p.buttons[n]; return b ? Math.max(b.value || 0, b.pressed ? 1 : 0) : 0; };
  for (const k of PADKNOEPFE) {
    const da = wert(knopfNummer(k, familie)) > 0.5;
    if (!da) stumm.delete(k); else if (!stumm.has(k)) unten.add(k);
  }
  const a = (n: number): number => { const v = p.axes[n]; return Number.isFinite(v) ? v! : 0; };
  return {
    familie, unten, links: laufkurve(a(0), a(1)), rechts: blickkurve(a(2), a(3)),
    lt: stumm.has('lt') ? 0 : wert(knopfNummer('lt', familie)), rt: stumm.has('rt') ? 0 : wert(knopfNummer('rt', familie)),
    neu: new Set([...unten].filter((k) => !vorher.has(k))), los: new Set([...vorher].filter((k) => !unten.has(k))),
  };
}
/** Tut hier jemand etwas mit Absicht? Ein Stick zählt erst weit draußen. */
export const ruehrtSich = (p: Rohpad): boolean => p.buttons.some((b) => b.pressed || b.value > 0.5) || Math.hypot(p.axes[0] ?? 0, p.axes[1] ?? 0) > 0.45 || Math.hypot(p.axes[2] ?? 0, p.axes[3] ?? 0) > 0.45;

/** Eine Richtung wie beim Steuerkreuz, aus Kreuz oder linkem Stick; null in der Mitte. Der Stick muss weit genug hinaus, damit er beim Loslassen nicht noch einmal zählt. */
export type Kreuz = 'hoch' | 'runter' | 'links' | 'rechts';
export function kreuzVon(p: Padstand, ab = 0.5): Kreuz | null {
  if (p.unten.has('hoch')) return 'hoch';
  if (p.unten.has('runter')) return 'runter';
  if (p.unten.has('nachLinks')) return 'links';
  if (p.unten.has('nachRechts')) return 'rechts';
  const { x, y } = p.links;
  if (Math.max(Math.abs(x), Math.abs(y)) < ab) return null;
  return Math.abs(x) > Math.abs(y) ? (x > 0 ? 'rechts' : 'links') : y > 0 ? 'runter' : 'hoch';
}
