/**
 * Pfeile und Feldmarkierungen auf dem Brett — zum Denken, nicht zum Spielen.
 *
 * Wie bei chess.com (Tom, 12.12.2026): Rechtsklick faerbt ein Feld,
 * Rechtsklick-Ziehen malt einen Pfeil, dieselbe Geste noch einmal nimmt
 * beides wieder weg, und ein Linksklick aufs Brett raeumt alles ab. Shift,
 * Strg und Alt waehlen die Farbe.
 *
 * Hier steht KEINE Schachregel, und nichts davon geht an den Server: Die
 * Zeichnung gehoert dem eigenen Bildschirm und sagt weder dem Gegner noch dem
 * Modul etwas. Ein Pfeil darf deshalb auch von einem leeren Feld ausgehen oder
 * einen Zug zeigen, den es nicht gibt — er ist eine Notiz, kein Zug.
 *
 * Getrennt vom Bildschirm, damit Umschalten und Pfeilform ohne React geprueft
 * werden koennen (wie auswahl.ts).
 */

import { anzeigePosition } from './auswahl';
import type { Farbe } from './sicht';

export type Zeichenfarbe = 'rot' | 'gruen' | 'orange' | 'blau';

export interface Pfeil {
  readonly von: string;
  readonly nach: string;
  readonly farbe: Zeichenfarbe;
}

export interface Zeichnung {
  /** Feldname → Farbe der Markierung. */
  readonly felder: Readonly<Record<string, Zeichenfarbe>>;
  /** In Malreihenfolge: Der juengste Pfeil liegt oben. */
  readonly pfeile: readonly Pfeil[];
}

export const LEERE_ZEICHNUNG: Zeichnung = { felder: {}, pfeile: [] };

export function istLeer(zeichnung: Zeichnung): boolean {
  return zeichnung.pfeile.length === 0 && Object.keys(zeichnung.felder).length === 0;
}

/** Die Umschalttasten beim Druck; Strg und die Befehlstaste (Mac) zaehlen gleich. */
export interface Tasten {
  readonly shift: boolean;
  readonly strg: boolean;
  readonly alt: boolean;
}

/**
 * Farbe aus den gehaltenen Tasten — dieselbe Belegung wie bei chess.com, auch
 * dort, wo sie zwischen Feld und Pfeil nicht gleich ist: Ohne Taste ist ein
 * Feld rot und ein Pfeil orange, mit Strg umgekehrt. Shift ist beide Male
 * gruen, Alt beide Male blau. Wer die Griffe von dort kennt, soll hier nicht
 * umlernen.
 */
export function farbeAus(tasten: Tasten, art: 'feld' | 'pfeil'): Zeichenfarbe {
  if (tasten.shift) return 'gruen';
  if (tasten.alt) return 'blau';
  if (tasten.strg) return art === 'feld' ? 'orange' : 'rot';
  return art === 'feld' ? 'rot' : 'orange';
}

/** Feld markieren; dieselbe Farbe noch einmal nimmt die Markierung weg, eine andere faerbt um. */
export function schalteFeld(zeichnung: Zeichnung, feld: string, farbe: Zeichenfarbe): Zeichnung {
  const felder = { ...zeichnung.felder };
  if (felder[feld] === farbe) delete felder[feld];
  else felder[feld] = farbe;
  return { ...zeichnung, felder };
}

/**
 * Pfeil malen; derselbe Pfeil in derselben Farbe noch einmal nimmt ihn weg,
 * in einer anderen Farbe faerbt er um und kommt nach oben. `von === nach`
 * ist kein Pfeil — das ist der Klick aufs Feld (`schalteFeld`).
 */
export function schaltePfeil(zeichnung: Zeichnung, von: string, nach: string, farbe: Zeichenfarbe): Zeichnung {
  if (von === nach) return zeichnung;
  const alt = zeichnung.pfeile.find((p) => p.von === von && p.nach === nach);
  const rest = zeichnung.pfeile.filter((p) => p !== alt);
  return { ...zeichnung, pfeile: alt?.farbe === farbe ? rest : [...rest, { von, nach, farbe }] };
}

// ---------------------------------------------------------------------------
// Pfeilform
// ---------------------------------------------------------------------------

/*
 * Alles in Feldern: Das Brett ist 8 × 8 Einheiten, (0, 0) links oben in der
 * Anzeige — die Zeichenebene legt genau diese Einheiten ueber das Brett
 * (`viewBox="0 0 8 8"`), und der Pfeil waechst mit ihm.
 */

/** Der Schaft beginnt nicht in der Feldmitte, sondern am Rand der Figur — sonst verdeckt er sie. */
const START_ABSTAND = 0.32;
/** Breite des Schafts. */
export const SCHAFT_BREITE = 0.17;
const SPITZE_LAENGE = 0.4;
const SPITZE_BREITE = 0.46;

interface Punkt {
  readonly x: number;
  readonly y: number;
}

/** Drei Nachkommastellen: genug fuer jeden Bildschirm, und die Zeichenketten bleiben pruefbar. */
const rund = (n: number): number => Math.round(n * 1000) / 1000;
const text = (p: Punkt): string => `${rund(p.x)},${rund(p.y)}`;

function mitte(feld: string, unten: Farbe | null): Punkt {
  const { zeile, spalte } = anzeigePosition(feld, unten);
  return { x: spalte + 0.5, y: zeile + 0.5 };
}

/**
 * Schaft und Spitze eines Pfeils als SVG-Angaben (`d` eines Pfads und
 * `points` eines Vielecks).
 *
 * Ein Springersprung (zwei Felder in die eine, eins in die andere Richtung)
 * knickt wie bei chess.com: erst die lange Strecke, dann die kurze. Ein
 * gerader Strich quer durch drei Felder saehe aus wie ein Laeuferzug, der
 * keiner ist.
 */
export function pfeilForm(von: string, nach: string, unten: Farbe | null): { schaft: string; spitze: string } {
  const a = mitte(von, unten);
  const b = mitte(nach, unten);
  const dx = Math.abs(b.x - a.x);
  const dy = Math.abs(b.y - a.y);
  const springer = (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
  const ecke: Punkt | null = springer ? (dy === 2 ? { x: a.x, y: b.y } : { x: b.x, y: a.y }) : null;

  // Start ein Stueck in Richtung des naechsten Punkts versetzt.
  const erster = ecke ?? b;
  const l1 = Math.hypot(erster.x - a.x, erster.y - a.y) || 1;
  const start: Punkt = {
    x: a.x + ((erster.x - a.x) / l1) * START_ABSTAND,
    y: a.y + ((erster.y - a.y) / l1) * START_ABSTAND,
  };

  // Die Spitze zeigt in Richtung der letzten Strecke und endet in der Feldmitte.
  const vorletzter = ecke ?? a;
  const l2 = Math.hypot(b.x - vorletzter.x, b.y - vorletzter.y) || 1;
  const rx = (b.x - vorletzter.x) / l2;
  const ry = (b.y - vorletzter.y) / l2;
  const fuss: Punkt = { x: b.x - rx * SPITZE_LAENGE, y: b.y - ry * SPITZE_LAENGE };
  const links: Punkt = { x: fuss.x - ry * (SPITZE_BREITE / 2), y: fuss.y + rx * (SPITZE_BREITE / 2) };
  const rechts: Punkt = { x: fuss.x + ry * (SPITZE_BREITE / 2), y: fuss.y - rx * (SPITZE_BREITE / 2) };

  const weg = [start, ...(ecke ? [ecke] : []), fuss];
  return {
    schaft: weg.map((p, i) => `${i === 0 ? 'M' : 'L'}${text(p)}`).join(' '),
    spitze: [b, links, rechts].map(text).join(' '),
  };
}
