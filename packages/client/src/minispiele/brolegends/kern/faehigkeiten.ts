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

/**
 * Die neun Fähigkeiten (zweite Fassung, Tom 08.12.2026): Zap und Blitz, das Glutfeld (Phoenix), die Eiswand
 * zum Kaputtmachen (Sage) und das Eisloch zum Zurückspringen (Chamber). Dafür gingen Eiszapfen, Bauchrutscher,
 * Fischwurf und Schneesturm.
 *
 * **Kombos** sind Marken, die eine Fähigkeit setzt und eine andere ausnutzt (kern/welt.ts, `KOMBO`):
 * Zap lädt auf → der Blitz trifft Aufgeladene härter. Frostschock friert ein → Riesenbrocken und Lawine
 * treffen Gefrorene härter. Das Glutfeld setzt in Brand → Grundangriffe treffen Brennende härter.
 */
export const FAEHIGKEITEN: readonly Faehigkeit[] = [
  { id: 'zap', name: 'Zap', platz: 0, zielart: 'punkt', reichweite: 7.5, radius: 2.6, abkling: [6, 5.5, 5], schaden: [55, 80, 105], wert: [5, 5, 5], text: 'Ein kurzer Stromschlag im kleinen Umkreis: {s} Schaden, und Getroffene sind {w} s aufgeladen. Kombo: Der Blitz trifft Aufgeladene viel härter.', zeichen: '⚡', farbe: '#ffe94d' },
  { id: 'feuerfeld', name: 'Glutfeld', platz: 0, zielart: 'punkt', reichweite: 7, radius: 3.5, abkling: [12, 11, 10], schaden: [30, 42, 54], wert: [12, 17, 22], text: 'Wirft ein Feuerfeld für 4 s: Gegner darin nehmen {s} Schaden je Sekunde und brennen, du heilst darin {w} je Sekunde. Kombo: Deine Angriffe treffen Brennende härter.', zeichen: '🔥', farbe: '#ff8a3d' },
  { id: 'eisloch', name: 'Eisloch', platz: 0, zielart: 'punkt', reichweite: 7, radius: 0, abkling: [12, 10.5, 9], schaden: [70, 105, 140], wert: [25, 30, 35], text: 'Schlägt ein Loch ins Eis, das {w} s offen bleibt. Tippst du die Fähigkeit noch einmal, tauchst du sofort dorthin zurück und heilst dich um {s}.', zeichen: '🕳️', farbe: '#6fd0ff' },
  { id: 'blitz', name: 'Blitz', platz: 1, zielart: 'richtung', reichweite: 13, radius: 0, abkling: [9, 8.5, 8], schaden: [100, 145, 190], wert: [60, 60, 60], text: 'Schießt einen Blitz geradeaus durch alle Gegner: {s} Schaden. Kombo: Wer vom Zap aufgeladen ist, nimmt {w} % mehr.', zeichen: '🌩️', farbe: '#fff27a' },
  { id: 'eiswand', name: 'Eiswand', platz: 1, zielart: 'punkt', reichweite: 8, radius: 3, abkling: [24, 22, 20], schaden: [0, 0, 0], wert: [400, 550, 700], text: 'Zieht eine Wand aus Eis hoch, die 30 s steht und {w} Leben hat. Niemand kommt durch — der Gegner muss sie kaputt schlagen. Breit genug für einen Gang im Dschungel.', zeichen: '🧱', farbe: '#c9e9ff' },
  { id: 'frostschock', name: 'Frostschock', platz: 1, zielart: 'einheit', reichweite: 7.5, radius: 0, abkling: [13, 12, 11], schaden: [60, 90, 120], wert: [1.0, 1.3, 1.6], text: 'Friert einen Gegner ein: {w} s betäubt und {s} Schaden. Kombo: Riesenbrocken und Lawine treffen Gefrorene härter.', zeichen: '🧊', farbe: '#8fb8ff' },
  { id: 'brocken', name: 'Riesenbrocken', platz: 2, zielart: 'punkt', reichweite: 12, radius: 4.5, abkling: [50, 45, 40], schaden: [300, 420, 540], wert: [0.6, 0.6, 0.6], text: 'Schleudert einen riesigen Eisbrocken: Nach kurzem Flug {s} Schaden im ganzen Feld und {w} s betäubt. Gefrorene nehmen 35 % mehr.', zeichen: '☄️', farbe: '#ffd166' },
  { id: 'lawine', name: 'Lawine', platz: 2, zielart: 'richtung', reichweite: 16, radius: 0, abkling: [50, 45, 40], schaden: [240, 340, 440], wert: [4, 4, 4], text: 'Eine breite Lawine rollt los: {s} Schaden an allem auf dem Weg, Gegner werden {w} m mitgerissen. Gefrorene nehmen 35 % mehr.', zeichen: '🏔️', farbe: '#ffffff' },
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
