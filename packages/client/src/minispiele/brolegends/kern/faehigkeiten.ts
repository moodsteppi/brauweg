/**
 * BroLegends: die Fähigkeiten (Tom, 08.12.2026).
 *
 * Es gibt keine Champions. Jeder Pinguin hat drei Plätze — normal, mittel,
 * Ult — und wählt je Platz eine von drei Fähigkeiten. Einmal gewählt, bleibt
 * sie; weitere Punkte heben ihren Rang (bis 3). Neun Stufen, neun Punkte:
 * Auf Stufe 9 ist alles ausgebaut, die Reihenfolge entscheidet jeder selbst.
 */

/** Wie eine Fähigkeit gezielt wird. */
export type Zielart = 'richtung' | 'einheit' | 'punkt' | 'sofort';

export interface Faehigkeit {
  readonly id: string;
  readonly name: string;
  /** 0 = normal, 1 = mittel, 2 = Ult. */
  readonly platz: 0 | 1 | 2;
  readonly zielart: Zielart;
  /** Reichweite in Metern (bei `sofort` 0). */
  readonly reichweite: number;
  /** Radius des Wirkfelds am Ziel (für die Zielhilfe), 0 = keiner. */
  readonly radius: number;
  /** Abklingzeit je Rang in Sekunden. */
  readonly abkling: readonly [number, number, number];
  /** Schaden je Rang (0, wo die Fähigkeit keinen macht). */
  readonly schaden: readonly [number, number, number];
  /** Zweiter Wert je Rang: Betäubung, Heilung, Dauer oder Schild — je Fähigkeit, siehe `text`. */
  readonly wert: readonly [number, number, number];
  /** Kurzer Text für den Pfad; `{s}` wird der Schaden, `{w}` der zweite Wert. */
  readonly text: string;
  readonly zeichen: string;
  readonly farbe: string;
}

export const FAEHIGKEITEN: readonly Faehigkeit[] = [
  { id: 'eiszapfen', name: 'Eiszapfen', platz: 0, zielart: 'richtung', reichweite: 12, radius: 0, abkling: [5, 4.5, 4], schaden: [85, 125, 165], wert: [1.5, 1.5, 1.5], text: 'Schießt einen Eiszapfen geradeaus: {s} Schaden am ersten Gegner, der dann {w} s langsamer läuft.', zeichen: '❄️', farbe: '#7fd6ff' },
  { id: 'rutscher', name: 'Bauchrutscher', platz: 0, zielart: 'richtung', reichweite: 7.5, radius: 0, abkling: [7, 6.5, 6], schaden: [60, 95, 130], wert: [0, 0, 0], text: 'Rutscht blitzschnell nach vorn und rammt alle Gegner auf dem Weg für {s} Schaden.', zeichen: '💨', farbe: '#b9f2ff' },
  { id: 'fischwurf', name: 'Fischwurf', platz: 0, zielart: 'einheit', reichweite: 8, radius: 0, abkling: [6, 5.5, 5], schaden: [75, 110, 145], wert: [45, 70, 95], text: 'Wirft einen Fisch, der sein Ziel sicher trifft: {s} Schaden, und du heilst dich um {w}.', zeichen: '🐟', farbe: '#ffb86b' },
  { id: 'frostschock', name: 'Frostschock', platz: 1, zielart: 'einheit', reichweite: 7.5, radius: 0, abkling: [13, 12, 11], schaden: [60, 90, 120], wert: [1.0, 1.3, 1.6], text: 'Friert einen Gegner ein: {w} s betäubt und {s} Schaden.', zeichen: '🧊', farbe: '#8fb8ff' },
  { id: 'eismauer', name: 'Eismauer', platz: 1, zielart: 'punkt', reichweite: 9, radius: 4, abkling: [15, 14, 13], schaden: [0, 0, 0], wert: [3, 4, 5], text: 'Zieht eine Mauer aus Eis hoch, die {w} s lang den Weg versperrt und Eiszapfen abfängt.', zeichen: '🧱', farbe: '#c9e9ff' },
  { id: 'schneesturm', name: 'Schneesturm', platz: 1, zielart: 'punkt', reichweite: 9, radius: 4, abkling: [13, 12, 11], schaden: [45, 65, 85], wert: [3.5, 3.5, 3.5], text: 'Ein Sturmfeld für {w} s: {s} Schaden je Sekunde, und alle darin laufen langsamer.', zeichen: '🌨️', farbe: '#e8f6ff' },
  { id: 'brocken', name: 'Riesenbrocken', platz: 2, zielart: 'punkt', reichweite: 12, radius: 4.5, abkling: [50, 45, 40], schaden: [300, 420, 540], wert: [0.6, 0.6, 0.6], text: 'Schleudert einen riesigen Eisbrocken: Nach kurzem Flug {s} Schaden im ganzen Feld und {w} s betäubt.', zeichen: '☄️', farbe: '#ffd166' },
  { id: 'lawine', name: 'Lawine', platz: 2, zielart: 'richtung', reichweite: 16, radius: 0, abkling: [50, 45, 40], schaden: [240, 340, 440], wert: [4, 4, 4], text: 'Eine breite Lawine rollt los: {s} Schaden an allem auf dem Weg, Gegner werden {w} m mitgerissen.', zeichen: '🏔️', farbe: '#ffffff' },
  { id: 'kaiser', name: 'Kaiserpinguin', platz: 2, zielart: 'sofort', reichweite: 0, radius: 0, abkling: [55, 50, 45], schaden: [0, 0, 0], wert: [250, 400, 550], text: 'Du wächst 8 s lang zum Kaiserpinguin: {w} Schild, mehr Schaden und schnellere Würfe.', zeichen: '👑', farbe: '#ffe27a' },
];

/** Die drei Fähigkeiten eines Platzes, in fester Reihenfolge (Option 0–2). */
export function optionen(platz: number): readonly Faehigkeit[] {
  return FAEHIGKEITEN.filter((f) => f.platz === platz);
}

export function faehigkeit(platz: number, option: number): Faehigkeit | null {
  return optionen(platz)[option] ?? null;
}

/** Ab welcher Stufe ein Platz zu haben ist. */
export const PLATZ_AB = [1, 3, 5] as const;
export const PLATZ_NAMEN = ['Normal', 'Mittel', 'Ult'] as const;
export const RANG_MAX = 3;

/** Der Text einer Fähigkeit mit den Zahlen eines Rangs (1–3). */
export function beschreibe(f: Faehigkeit, rang: number): string {
  const i = Math.min(RANG_MAX, Math.max(1, rang)) - 1;
  return f.text.replace('{s}', String(f.schaden[i])).replace('{w}', String(f.wert[i]).replace('.', ','));
}
