/**
 * BroLegends: die Fähigkeiten.
 *
 * Seit dem 12.12.2026 gibt es Champions (Tom: „dass man nicht mehr so frei wählen kann … eine fixe Q, E, … R",
 * `kern/champions.ts`): Jeder Champion hat vier feste Fähigkeiten auf den Plätzen Q, E, F und R (Ult). Diese
 * Datei ist der Katalog — jede Fähigkeit einmal, unter ihrer Kennung. Welche ein Champion hat, steht in seinem
 * `kit`. Fähigkeiten der ersten Fassungen, die gerade kein Champion trägt (Zap, Blitz, Glutfeld …), bleiben als
 * Vorrat stehen: Ein fünfter Champion findet sie fertig vor, samt Bild und Test.
 *
 * Neun Stufen, neun Punkte, vier Fähigkeiten mit je drei Rängen: Alles ausbauen geht nicht — was man stärkt,
 * entscheidet jeder selbst. Die Ult gibt es ab Stufe 5, ihre Ränge 2 und 3 ab Stufe 7 und 9.
 */

/** Wie eine Fähigkeit gezielt wird. */
export type Zielart = 'richtung' | 'einheit' | 'punkt' | 'sofort';

export interface Faehigkeit {
  readonly id: string;
  readonly name: string;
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
  /** Farbe des Zeichens und des Knopfs. Das Zeichen selbst ist eine Zeichnung unter der Kennung (`Zeichen.tsx`) — keine Emojis. */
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
  wurzel: { wort: 'Festgehalten', farbe: '#7fe3ff', text: 'Kann nicht laufen, aber angreifen und wirken.' },
  langsam: { wort: 'Langsam', farbe: '#9ad0ff', text: 'Läuft 40 % langsamer.' },
  schwach: { wort: 'Schwach', farbe: '#c9a27a', text: 'Macht 30 % weniger Schaden.' },
  wund: { wort: 'Verwundbar', farbe: '#ff7a9a', text: 'Nimmt 25 % mehr Schaden.' },
  brennt: { wort: 'Brennt', farbe: '#ff8a3d', text: 'Grundangriffe treffen härter.' },
  geladen: { wort: 'Geladen', farbe: '#fff27a', text: 'Der Blitz trifft viel härter.' },
  gefroren: { wort: 'Gefroren', farbe: '#bfe9ff', text: 'Riesenbrocken und Lawine treffen härter.' },
  bann: { wort: 'Zauberschild', farbe: '#e8f7ff', text: 'Die nächste gegnerische Fähigkeit prallt ab.' },
} as const;
export type Zustand = keyof typeof ZUSTAENDE;
export const ZUSTAND_REIHE = Object.keys(ZUSTAENDE) as readonly Zustand[];

/**
 * Der Vorrat aus den ersten Fassungen (Tom, 08.12.2026): Zap und Blitz, das Glutfeld (Phoenix), die Eiswand
 * zum Kaputtmachen (Sage) und das Eisloch zum Zurückspringen (Chamber). Dafür gingen Eiszapfen, Bauchrutscher,
 * Fischwurf und Schneesturm.
 *
 * **Kombos** sind Marken, die eine Fähigkeit setzt und eine andere ausnutzt (kern/welt.ts, `KOMBO`):
 * Zap lädt auf → der Blitz trifft Aufgeladene härter. Frostschock friert ein → Riesenbrocken und Lawine
 * treffen Gefrorene härter. Das Glutfeld setzt in Brand → Grundangriffe treffen Brennende härter.
 */
export const FAEHIGKEITEN: readonly Faehigkeit[] = [
  { id: 'zap', name: 'Zap', zielart: 'punkt', reichweite: 6.5, radius: 2.6, abkling: [8, 7.5, 7], schaden: [40, 58, 76], wert: [5, 5, 5], text: 'Ein kurzer Stromschlag im kleinen Umkreis: {s} Schaden, 0,5 s betäubt, und Getroffene sind {w} s geladen. Kombo: Der Blitz trifft Aufgeladene viel härter.', farbe: '#ffe94d', setzt: ['betaeubt', 'geladen'] },
  { id: 'feuerfeld', name: 'Glutfeld', zielart: 'punkt', reichweite: 7, radius: 3.2, abkling: [14, 13, 12], schaden: [20, 28, 36], wert: [8, 12, 16], text: 'Wirft ein Feuerfeld für 4 s: Gegner darin nehmen {s} Schaden je Sekunde und brennen, du heilst darin {w} je Sekunde. Kombo: Deine Angriffe treffen Brennende härter.', farbe: '#ff8a3d', setzt: ['brennt'] },
  { id: 'eisloch', name: 'Eisloch', zielart: 'punkt', reichweite: 8, radius: 0, abkling: [10, 9, 8], schaden: [110, 160, 210], wert: [25, 30, 35], text: 'Schlägt ein Loch ins Eis, das {w} s offen bleibt. Tippst du die Fähigkeit noch einmal, tauchst du sofort dorthin zurück und heilst dich um {s}.', farbe: '#6fd0ff', setzt: [] },
  { id: 'schneeball', name: 'Schneeball', zielart: 'richtung', reichweite: 14, radius: 0, abkling: [6, 5.5, 5], schaden: [85, 120, 155], wert: [2, 2.5, 3], text: 'Ein harter Schneeball, der weit fliegt und den Ersten trifft: {s} Schaden und {w} s langsam.', farbe: '#dff3ff', setzt: ['langsam'] },
  { id: 'flossenhieb', name: 'Flossenhieb', zielart: 'sofort', reichweite: 0, radius: 4.5, abkling: [7, 6.5, 6], schaden: [90, 130, 170], wert: [3, 3.5, 4], text: 'Ein Rundumschlag um dich herum, nur aus der Nähe: {s} Schaden, und Getroffene sind {w} s schwach.', farbe: '#c9a27a', setzt: ['schwach'] },
  { id: 'blitz', name: 'Blitz', zielart: 'richtung', reichweite: 13, radius: 0, abkling: [9, 8.5, 8], schaden: [100, 145, 190], wert: [60, 60, 60], text: 'Schießt einen Blitz geradeaus durch alle Gegner: {s} Schaden. Kombo: Wer vom Zap aufgeladen ist, nimmt {w} % mehr.', farbe: '#fff27a', setzt: [] },
  { id: 'eiswand', name: 'Eiswand', zielart: 'punkt', reichweite: 8, radius: 3, abkling: [20, 18, 16], schaden: [0, 0, 0], wert: [400, 550, 700], text: 'Zieht eine Wand aus Eis hoch, die 30 s steht und {w} Leben hat. Niemand kommt durch — der Gegner muss sie kaputt schlagen. Breit genug für einen Gang im Dschungel.', farbe: '#c9e9ff', setzt: [] },
  { id: 'frostschock', name: 'Frostschock', zielart: 'einheit', reichweite: 7, radius: 0, abkling: [13, 12, 11], schaden: [60, 90, 120], wert: [1.0, 1.3, 1.6], text: 'Friert einen Gegner ein: {w} s betäubt und {s} Schaden. Kombo: Riesenbrocken und Lawine treffen Gefrorene härter.', farbe: '#8fb8ff', setzt: ['betaeubt', 'gefroren'] },
  { id: 'maulsperre', name: 'Maulsperre', zielart: 'punkt', reichweite: 9.5, radius: 3, abkling: [15, 14, 13], schaden: [50, 75, 100], wert: [1.8, 2.2, 2.6], text: 'Ein Schrei, der die Schnäbel zufrieren lässt: {s} Schaden im Feld, und Getroffene sind {w} s stumm — keine Fähigkeiten.', farbe: '#d59bff', setzt: ['stumm'] },
  { id: 'spiegeleis', name: 'Spiegeleis', zielart: 'sofort', reichweite: 0, radius: 0, abkling: [18, 16, 14], schaden: [60, 90, 120], wert: [3, 3.5, 4], text: 'Ein Panzer aus Spiegeleis für {w} s: Die nächste gegnerische Fähigkeit prallt ab, und du heilst dich dabei um {s}.', farbe: '#e8f7ff', setzt: ['bann'] },
  { id: 'rutscher', name: 'Bauchrutscher', zielart: 'richtung', reichweite: 10, radius: 0, abkling: [16, 15, 14], schaden: [90, 130, 170], wert: [0.6, 0.8, 1], text: 'Wirf dich auf den Bauch und schlittere bis zu 4 s, schneller als du läufst; mit dem Stick lenkst du. Krachst du in einen Gegner: {s} Rammschaden und {w} s betäubt. Noch einmal tippen: aufstehen.', farbe: '#9ad0ff', setzt: ['betaeubt'] },
  { id: 'brocken', name: 'Riesenbrocken', zielart: 'punkt', reichweite: 12, radius: 4.5, abkling: [50, 45, 40], schaden: [300, 420, 540], wert: [0.6, 0.6, 0.6], text: 'Schleudert einen riesigen Eisbrocken: Nach kurzem Flug {s} Schaden im ganzen Feld und {w} s betäubt. Gefrorene nehmen 35 % mehr.', farbe: '#ffd166', setzt: ['betaeubt'] },
  { id: 'lawine', name: 'Lawine', zielart: 'richtung', reichweite: 16, radius: 0, abkling: [50, 45, 40], schaden: [240, 340, 440], wert: [4, 4, 4], text: 'Eine breite Lawine rollt los: {s} Schaden an allem auf dem Weg, Gegner werden {w} m mitgerissen. Gefrorene nehmen 35 % mehr.', farbe: '#ffffff', setzt: [] },
  { id: 'kaiser', name: 'Kaiserpinguin', zielart: 'sofort', reichweite: 0, radius: 0, abkling: [55, 50, 45], schaden: [0, 0, 0], wert: [250, 400, 550], text: 'Du wächst 8 s lang zum Kaiserpinguin: {w} Schild, mehr Schaden und schnellere Würfe.', farbe: '#ffe27a', setzt: [] },
  { id: 'harpune', name: 'Eisharpune', zielart: 'richtung', reichweite: 22, radius: 0, abkling: [50, 45, 40], schaden: [220, 310, 400], wert: [1.5, 1.8, 2.1], text: 'Eine Harpune über die halbe Karte, trifft den ersten Pinguin oder das erste Monster: {s} Schaden, {w} s festgefroren und 5 s verwundbar.', farbe: '#7fe3ff', setzt: ['wurzel', 'wund'] },
  { id: 'wirbel', name: 'Eiswirbel', zielart: 'sofort', reichweite: 0, radius: 5.5, abkling: [55, 50, 45], schaden: [110, 155, 200], wert: [5, 5, 5], text: 'Ein Wirbel aus Eis dreht sich {w} s um dich: {s} Schaden je Sekunde an allem in der Nähe, und Getroffene sind langsam.', farbe: '#a9e4ff', setzt: ['langsam'] },
  // ---- Giraffe (Tom, 12.12.2026: „die lange Halsattacke … so eine Kopfnuss" und „ein Stampfer, wo alle in einem
  //      riesen Umkreis kurz hochgeworfen und gestunt werden"); Halsschwung und Galopp sind dazuerfunden. ----
  { id: 'kopfnuss', name: 'Kopfnuss', zielart: 'richtung', reichweite: 11, radius: 0, abkling: [9, 8.5, 8], schaden: [80, 115, 150], wert: [0.7, 0.9, 1.1], text: 'Der lange Hals schnellt vor und trifft den Ersten auf der Linie mit dem Kopf: {s} Schaden und {w} s betäubt.', farbe: '#f2c14e', setzt: ['betaeubt'] },
  { id: 'halsschwung', name: 'Halsschwung', zielart: 'richtung', reichweite: 6, radius: 0, abkling: [10, 9, 8], schaden: [70, 100, 130], wert: [3, 3.5, 4], text: 'Der Hals fegt in einem weiten Bogen nach vorn: {s} Schaden, alle Getroffenen fliegen {w} m zurück und sind 1,5 s langsam.', farbe: '#e0a03a', setzt: ['langsam'] },
  { id: 'galopp', name: 'Galopp', zielart: 'sofort', reichweite: 0, radius: 0, abkling: [14, 13, 12], schaden: [40, 60, 80], wert: [3, 3.5, 4], text: 'Du galoppierst {w} s lang 40 % schneller. Dein nächster Angriff in dieser Zeit ist ein Huftritt: {s} Schaden obendrauf, und das Ziel ist 1,5 s langsam.', farbe: '#ffd98a', setzt: ['langsam'] },
  { id: 'stampfer', name: 'Stampfer', zielart: 'sofort', reichweite: 0, radius: 8, abkling: [55, 50, 45], schaden: [200, 280, 360], wert: [1, 1.25, 1.5], text: 'Du stampfst auf, dass die Erde bebt: Alle Gegner im riesigen Umkreis fliegen hoch, nehmen {s} Schaden und sind {w} s betäubt.', farbe: '#ffb14a', setzt: ['betaeubt'] },
  // ---- Panda (dazuerfunden — Tom hatte nur den Namen genannt) ----
  { id: 'bambushieb', name: 'Bambushieb', zielart: 'richtung', reichweite: 7, radius: 0, abkling: [6, 5.5, 5], schaden: [75, 110, 145], wert: [1.5, 1.75, 2], text: 'Ein Stoß mit dem Bambusstab geradeaus durch alle Gegner: {s} Schaden und {w} s langsam.', farbe: '#8fd16a', setzt: ['langsam'] },
  { id: 'bambussprung', name: 'Bambussprung', zielart: 'punkt', reichweite: 8, radius: 3, abkling: [13, 12, 11], schaden: [70, 100, 130], wert: [1.5, 2, 2.5], text: 'Mit dem Stab im hohen Bogen an den gewählten Ort, auch über Felsen: Die Landung macht {s} Schaden im Umkreis und {w} s langsam.', farbe: '#b8e986', setzt: ['langsam'] },
  { id: 'bambussnack', name: 'Bambussnack', zielart: 'sofort', reichweite: 0, radius: 0, abkling: [16, 15, 14], schaden: [70, 100, 130], wert: [60, 90, 120], text: 'Ein Bissen Bambus: heilt dich sofort um {s} und gibt dir 4 s lang {w} Schild.', farbe: '#6fbf73', setzt: [] },
  { id: 'riesenpanda', name: 'Riesenpanda', zielart: 'sofort', reichweite: 0, radius: 5, abkling: [55, 50, 45], schaden: [90, 130, 170], wert: [200, 320, 440], text: 'Du wächst 8 s lang zum Riesenpanda: {w} Schild, mehr Schaden und schnellere Schläge. Dein Brüllen beim Wachsen macht {s} Schaden um dich herum und 2 s langsam.', farbe: '#ffe27a', setzt: ['langsam'] },
  // ---- Krabbe (Tom, 12.12.2026: „die Krabbe hat zum Beispiel einen Haken"); der Rest ist dazuerfunden. ----
  { id: 'haken', name: 'Scherenhaken', zielart: 'richtung', reichweite: 12, radius: 0, abkling: [11, 10, 9], schaden: [70, 100, 130], wert: [0.4, 0.5, 0.6], text: 'Die Schere schießt an einer Kette los und packt den Ersten, den sie trifft: {s} Schaden, {w} s betäubt — und er wird zu dir herangezogen.', farbe: '#ff7a5c', setzt: ['betaeubt'] },
  { id: 'zange', name: 'Zange', zielart: 'einheit', reichweite: 5, radius: 0, abkling: [10, 9, 8], schaden: [80, 115, 150], wert: [1, 1.3, 1.6], text: 'Du packst einen Gegner mit der Schere: {s} Schaden, {w} s festgehalten und 3 s schwach.', farbe: '#ff9a7a', setzt: ['wurzel', 'schwach'] },
  { id: 'panzerung', name: 'Krabbenpanzer', zielart: 'sofort', reichweite: 0, radius: 0, abkling: [18, 16, 14], schaden: [60, 90, 120], wert: [3, 3.5, 4], text: 'Du ziehst dich {w} s in den Panzer zurück: Die nächste gegnerische Fähigkeit prallt ab, und du heilst dich dabei um {s}.', farbe: '#ffc9a8', setzt: ['bann'] },
  { id: 'mahlstrom', name: 'Mahlstrom', zielart: 'punkt', reichweite: 9, radius: 5, abkling: [55, 50, 45], schaden: [55, 80, 105], wert: [4, 4, 4], text: 'Ein Strudel bricht durchs Eis und dreht sich {w} s: {s} Schaden je Sekunde, Gegner darin sind langsam und werden zur Mitte gezogen.', farbe: '#4fb8ff', setzt: ['langsam'] },
];

const NACH_ID = new Map(FAEHIGKEITEN.map((f, i) => [f.id, i] as const));

/** Die Fähigkeit unter einer Kennung. */
export function faehigkeitPer(id: string | undefined): Faehigkeit | null {
  return FAEHIGKEITEN[NACH_ID.get(id ?? '') ?? -1] ?? null;
}

/** Nummer einer Fähigkeit im Katalog — so reist sie durch Ereignisse und Funk. */
export const faehigkeitNr = (id: string): number => NACH_ID.get(id) ?? -1;

/** Die Fähigkeit auf einem Platz (0–3) — für alles, was ein `kit` trägt (kern/champions.ts). */
export function faehigkeit(h: { readonly kit: readonly string[] }, platz: number): Faehigkeit | null {
  return faehigkeitPer(h.kit[platz]);
}

/** Vier Plätze: Q, E, F und die Ult auf R. */
export const PLAETZE = 4;
export const PLATZ_ULT = 3;
/** Ab welcher Stufe ein Platz zu haben ist. */
export const PLATZ_AB = [1, 1, 1, 5] as const;
/** Die Ult: Rang 1, 2 und 3 gibt es ab diesen Stufen. */
export const ULT_AB = [5, 7, 9] as const;
/** Die Tasten am Rechner. W gehört zum Laufen (WASD), darum F statt W; R ist die Ult wie beim Vorbild. */
export const PLATZ_TASTE = ['Q', 'E', 'F', 'R'] as const;
export const PLATZ_NAMEN = ['Erste', 'Zweite', 'Dritte', 'Ult'] as const;
export const RANG_MAX = 3;

/** Ab welcher Stufe der nächste Rang eines Platzes zu haben ist (der Rang, den man schon hat, zählt mit). */
export function rangAb(platz: number, rang: number): number {
  return platz === PLATZ_ULT ? (ULT_AB[rang] ?? 99) : PLATZ_AB[platz] ?? 99;
}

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
