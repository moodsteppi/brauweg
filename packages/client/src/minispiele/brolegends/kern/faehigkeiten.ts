/**
 * BroLegends: die Fähigkeiten (Tom, 08.12.2026).
 *
 * Es gibt keine Champions. Jeder Pinguin hat drei Plätze — normal, mittel,
 * Ult — und wählt je Platz eine von fünf Fähigkeiten (mittel: sechs). Einmal gewählt, bleibt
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
  /** Welche Zustände die Fähigkeit auslöst (Kennungen aus `ZUSTAENDE`) — für Pfad und Infokarte. */
  readonly setzt: readonly Zustand[];
}

/**
 * Zustände (Tom, 08.12.2026: „wenn ich zappe, muss da stehen stunned"). Jeder steht als Wort über dem Pinguin,
 * solange er wirkt. Die Reihenfolge ist die der Anzeige: das Schlimmste zuerst.
 */
export const ZUSTAENDE = {
  betaeubt: { wort: 'Betäubt', farbe: '#ffe94d', text: 'Kann sich nicht bewegen, nicht angreifen und nichts wirken.' },
  stumm: { wort: 'Stumm', farbe: '#d59bff', text: 'Kann keine Fähigkeiten wirken.' },
  wurzel: { wort: 'Festgefroren', farbe: '#7fe3ff', text: 'Kann nicht laufen, aber angreifen und wirken.' },
  langsam: { wort: 'Langsam', farbe: '#9ad0ff', text: 'Läuft 40 % langsamer.' },
  schwach: { wort: 'Schwach', farbe: '#c9a27a', text: 'Macht 30 % weniger Schaden.' },
  wund: { wort: 'Verwundbar', farbe: '#ff7a9a', text: 'Nimmt 25 % mehr Schaden.' },
  brennt: { wort: 'Brennt', farbe: '#ff8a3d', text: 'Grundangriffe treffen härter.' },
  geladen: { wort: 'Geladen', farbe: '#fff27a', text: 'Der Blitz trifft viel härter.' },
  gefroren: { wort: 'Gefroren', farbe: '#bfe9ff', text: 'Riesenbrocken und Lawine treffen härter.' },
  bann: { wort: 'Spiegeleis', farbe: '#e8f7ff', text: 'Die nächste gegnerische Fähigkeit prallt ab.' },
} as const;
export type Zustand = keyof typeof ZUSTAENDE;
export const ZUSTAND_REIHE = Object.keys(ZUSTAENDE) as readonly Zustand[];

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
  { id: 'zap', name: 'Zap', platz: 0, zielart: 'punkt', reichweite: 6.5, radius: 2.6, abkling: [8, 7.5, 7], schaden: [40, 58, 76], wert: [5, 5, 5], text: 'Ein kurzer Stromschlag im kleinen Umkreis: {s} Schaden, 0,5 s betäubt, und Getroffene sind {w} s geladen. Kombo: Der Blitz trifft Aufgeladene viel härter.', zeichen: '⚡', farbe: '#ffe94d', setzt: ['betaeubt', 'geladen'] },
  { id: 'feuerfeld', name: 'Glutfeld', platz: 0, zielart: 'punkt', reichweite: 7, radius: 3.2, abkling: [14, 13, 12], schaden: [20, 28, 36], wert: [8, 12, 16], text: 'Wirft ein Feuerfeld für 4 s: Gegner darin nehmen {s} Schaden je Sekunde und brennen, du heilst darin {w} je Sekunde. Kombo: Deine Angriffe treffen Brennende härter.', zeichen: '🔥', farbe: '#ff8a3d', setzt: ['brennt'] },
  { id: 'eisloch', name: 'Eisloch', platz: 0, zielart: 'punkt', reichweite: 8, radius: 0, abkling: [10, 9, 8], schaden: [110, 160, 210], wert: [25, 30, 35], text: 'Schlägt ein Loch ins Eis, das {w} s offen bleibt. Tippst du die Fähigkeit noch einmal, tauchst du sofort dorthin zurück und heilst dich um {s}.', zeichen: '🕳️', farbe: '#6fd0ff', setzt: [] },
  { id: 'schneeball', name: 'Schneeball', platz: 0, zielart: 'richtung', reichweite: 14, radius: 0, abkling: [7, 6.5, 6], schaden: [70, 100, 130], wert: [2, 2.5, 3], text: 'Ein harter Schneeball, der weit fliegt und den Ersten trifft: {s} Schaden und {w} s langsam.', zeichen: '❄️', farbe: '#dff3ff', setzt: ['langsam'] },
  { id: 'flossenhieb', name: 'Flossenhieb', platz: 0, zielart: 'sofort', reichweite: 0, radius: 4.5, abkling: [7, 6.5, 6], schaden: [90, 130, 170], wert: [3, 3.5, 4], text: 'Ein Rundumschlag um dich herum, nur aus der Nähe: {s} Schaden, und Getroffene sind {w} s schwach.', zeichen: '🌀', farbe: '#c9a27a', setzt: ['schwach'] },
  { id: 'blitz', name: 'Blitz', platz: 1, zielart: 'richtung', reichweite: 13, radius: 0, abkling: [9, 8.5, 8], schaden: [100, 145, 190], wert: [60, 60, 60], text: 'Schießt einen Blitz geradeaus durch alle Gegner: {s} Schaden. Kombo: Wer vom Zap aufgeladen ist, nimmt {w} % mehr.', zeichen: '🌩️', farbe: '#fff27a', setzt: [] },
  { id: 'eiswand', name: 'Eiswand', platz: 1, zielart: 'punkt', reichweite: 8, radius: 3, abkling: [20, 18, 16], schaden: [0, 0, 0], wert: [400, 550, 700], text: 'Zieht eine Wand aus Eis hoch, die 30 s steht und {w} Leben hat. Niemand kommt durch — der Gegner muss sie kaputt schlagen. Breit genug für einen Gang im Dschungel.', zeichen: '🧱', farbe: '#c9e9ff', setzt: [] },
  { id: 'frostschock', name: 'Frostschock', platz: 1, zielart: 'einheit', reichweite: 7, radius: 0, abkling: [13, 12, 11], schaden: [60, 90, 120], wert: [1.0, 1.3, 1.6], text: 'Friert einen Gegner ein: {w} s betäubt und {s} Schaden. Kombo: Riesenbrocken und Lawine treffen Gefrorene härter.', zeichen: '🧊', farbe: '#8fb8ff', setzt: ['betaeubt', 'gefroren'] },
  { id: 'maulsperre', name: 'Maulsperre', platz: 1, zielart: 'punkt', reichweite: 9.5, radius: 3, abkling: [15, 14, 13], schaden: [50, 75, 100], wert: [1.8, 2.2, 2.6], text: 'Ein Schrei, der die Schnäbel zufrieren lässt: {s} Schaden im Feld, und Getroffene sind {w} s stumm — keine Fähigkeiten.', zeichen: '🤐', farbe: '#d59bff', setzt: ['stumm'] },
  { id: 'spiegeleis', name: 'Spiegeleis', platz: 1, zielart: 'sofort', reichweite: 0, radius: 0, abkling: [18, 16, 14], schaden: [60, 90, 120], wert: [3, 3.5, 4], text: 'Ein Panzer aus Spiegeleis für {w} s: Die nächste gegnerische Fähigkeit prallt ab, und du heilst dich dabei um {s}.', zeichen: '🪞', farbe: '#e8f7ff', setzt: ['bann'] },
  { id: 'rutscher', name: 'Pinguin-Rutscher', platz: 1, zielart: 'richtung', reichweite: 10, radius: 0, abkling: [16, 15, 14], schaden: [90, 130, 170], wert: [0.6, 0.8, 1], text: 'Wirf dich auf den Bauch und schlittere bis zu 4 s, schneller als du läufst; mit dem Stick lenkst du. Krachst du in einen Gegner: {s} Rammschaden und {w} s betäubt. Noch einmal tippen: aufstehen.', zeichen: '🐧', farbe: '#9ad0ff', setzt: ['betaeubt'] },
  { id: 'brocken', name: 'Riesenbrocken', platz: 2, zielart: 'punkt', reichweite: 12, radius: 4.5, abkling: [50, 45, 40], schaden: [300, 420, 540], wert: [0.6, 0.6, 0.6], text: 'Schleudert einen riesigen Eisbrocken: Nach kurzem Flug {s} Schaden im ganzen Feld und {w} s betäubt. Gefrorene nehmen 35 % mehr.', zeichen: '☄️', farbe: '#ffd166', setzt: ['betaeubt'] },
  { id: 'lawine', name: 'Lawine', platz: 2, zielart: 'richtung', reichweite: 16, radius: 0, abkling: [50, 45, 40], schaden: [240, 340, 440], wert: [4, 4, 4], text: 'Eine breite Lawine rollt los: {s} Schaden an allem auf dem Weg, Gegner werden {w} m mitgerissen. Gefrorene nehmen 35 % mehr.', zeichen: '🏔️', farbe: '#ffffff', setzt: [] },
  { id: 'kaiser', name: 'Kaiserpinguin', platz: 2, zielart: 'sofort', reichweite: 0, radius: 0, abkling: [55, 50, 45], schaden: [0, 0, 0], wert: [250, 400, 550], text: 'Du wächst 8 s lang zum Kaiserpinguin: {w} Schild, mehr Schaden und schnellere Würfe.', zeichen: '👑', farbe: '#ffe27a', setzt: [] },
  { id: 'harpune', name: 'Eisharpune', platz: 2, zielart: 'richtung', reichweite: 22, radius: 0, abkling: [50, 45, 40], schaden: [220, 310, 400], wert: [1.5, 1.8, 2.1], text: 'Eine Harpune über die halbe Karte, trifft den ersten Pinguin oder das erste Monster: {s} Schaden, {w} s festgefroren und 5 s verwundbar.', zeichen: '🎯', farbe: '#7fe3ff', setzt: ['wurzel', 'wund'] },
  { id: 'wirbel', name: 'Eiswirbel', platz: 2, zielart: 'sofort', reichweite: 0, radius: 5.5, abkling: [55, 50, 45], schaden: [110, 155, 200], wert: [5, 5, 5], text: 'Ein Wirbel aus Eis dreht sich {w} s um dich: {s} Schaden je Sekunde an allem in der Nähe, und Getroffene sind langsam.', zeichen: '🌪️', farbe: '#a9e4ff', setzt: ['langsam'] },
];

/** Die fünf Fähigkeiten eines Platzes, in fester Reihenfolge (Option 0–4). */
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

/** Reichweite in Worten — Tom, 08.12.2026: „manche weiter, manche nur kürzer". */
export function reichweiteWort(f: Faehigkeit): string {
  const r = f.zielart === 'sofort' ? f.radius : f.reichweite;
  if (r <= 0) return 'auf dich selbst';
  const wort = r < 6 ? 'nah' : r < 9 ? 'kurz' : r < 13.5 ? 'mittel' : r < 18 ? 'weit' : 'sehr weit';
  return `${wort} · ${String(r).replace('.', ',')} m`;
}

/** Der Text einer Fähigkeit mit den Zahlen eines Rangs (1–3). */
export function beschreibe(f: Faehigkeit, rang: number): string {
  const i = Math.min(RANG_MAX, Math.max(1, rang)) - 1;
  return f.text.replace('{s}', String(f.schaden[i])).replace('{w}', String(f.wert[i]).replace('.', ','));
}
