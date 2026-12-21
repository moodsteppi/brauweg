/**
 * BroLegends: die Fähigkeiten.
 *
 * Seit dem 14.12.2026 gibt es keine Champions mehr (Tom: Fähigkeiten-Draft mit Elementen, kern/elemente.ts): Jeder
 * Platz (Q, E, F, R = Ult) bietet fünf Fähigkeiten, eine je Element, und wer den Platz zum ersten Mal lernt, wählt
 * aus drei davon. Diese Datei ist der Katalog — jede Fähigkeit einmal, unter ihrer Kennung. Welche Fähigkeit auf
 * welchem Platz und in welchem Element liegt, steht in `VORRAT` (kern/elemente.ts). Was dort nicht steht (Eiswand,
 * Spiegeleis, Kaiserpinguin …), bleibt als Reserve im Katalog: samt Bild, Wirkung und Test, mit einer Zeile wieder
 * in einem Platz.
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
  /**
   * Wirkzeit in Sekunden (Tom, 18.12.2026: „Die dürfen nicht alle instant sein … erst eine Animation, ein Kreis,
   * der sich bildet, und dann kommt der Schaden"). So lange holt der Pinguin aus, bevor die Fähigkeit wirkt; Ziel
   * oder Richtung stehen ab dem ersten Moment fest, der Gegner sieht die Ansage am Boden und kann ausweichen.
   * 0 = sofort (Schilde, Sprünge, Verwandlungen, zweite Tipps). Die Regeln stehen in kern/welt.ts (`WIRK`), die
   * Tabelle mit allen Begründungen in docs/BROLEGENDS.md.
   */
  readonly wirkzeit: number;
  /** Der Pinguin darf während der Wirkzeit weiterlaufen (Rundumschläge, die an ihm hängen). Sonst steht er. */
  readonly imLauf?: boolean;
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
  schutzengel: { wort: 'Engel', farbe: '#fff1b8', text: 'Liegt am Boden und lädt Leben auf (Engel des Lebens). Fällt das Leben jetzt auf null, ist er wirklich tot.' },
  betaeubt: { wort: 'Betäubt', farbe: '#ffe94d', text: 'Kann sich nicht bewegen, nicht angreifen und nichts wirken.' },
  stumm: { wort: 'Stumm', farbe: '#d59bff', text: 'Kann keine Fähigkeiten wirken.' },
  wurzel: { wort: 'Festgehalten', farbe: '#7fe3ff', text: 'Kann nicht laufen, aber angreifen und wirken.' },
  langsam: { wort: 'Langsam', farbe: '#9ad0ff', text: 'Läuft 40 % langsamer.' },
  unterkuehlt: { wort: 'Unterkühlt', farbe: '#b8e6ff', text: 'Läuft zusätzlich langsamer — vom Eis-Bonus oder dem Frostzepter.' },
  schwach: { wort: 'Schwach', farbe: '#c9a27a', text: 'Macht 30 % weniger Schaden.' },
  wund: { wort: 'Verwundbar', farbe: '#ff7a9a', text: 'Nimmt 25 % mehr Schaden.' },
  brennt: { wort: 'Brennt', farbe: '#ff8a3d', text: 'Grundangriffe treffen härter. Mit dem Feuer-Bonus brennt es auch nach.' },
  geladen: { wort: 'Geladen', farbe: '#fff27a', text: 'Der Blitz trifft viel härter.' },
  gefroren: { wort: 'Gefroren', farbe: '#bfe9ff', text: 'Meteor und Lawine treffen härter.' },
  bann: { wort: 'Zauberschild', farbe: '#e8f7ff', text: 'Die nächste gegnerische Fähigkeit prallt ab.' },
  frosthand: { wort: 'Frosthand', farbe: '#9fe3ff', text: 'Die nächste Auto-Attacke friert das Ziel ein (Eis-Bonus).' },
  unsichtbar: { wort: 'Unsichtbar', farbe: '#b99cff', text: 'Gegner sehen ihn nicht — nur ein Wachposten oder wer direkt daneben steht. Ein Angriff oder eine Fähigkeit holt ihn heraus.' },
  steinform: { wort: 'Steinform', farbe: '#d6b48a', text: 'Nimmt 40 % weniger Schaden, und nichts schiebt ihn weg (Felsenpanzer).' },
} as const;
export type Zustand = keyof typeof ZUSTAENDE;
export const ZUSTAND_REIHE = Object.keys(ZUSTAENDE) as readonly Zustand[];

/**
 * Der Katalog. Herkunft: Zap und Blitz, das Glutfeld (Phoenix), die Eiswand zum Kaputtmachen (Sage) und das Eisloch
 * zum Zurückspringen (Chamber) aus der zweiten Fassung (08.12.2026), Schneeball bis Eiswirbel aus der dritten,
 * Bauchrutscher, Kopfnuss und Stampfer von Tom, der Rest aus der Zeit der Champions (12.12.2026). Seit den Elementen
 * (14.12.2026) neu: Feuerball, Flammensprung, Blitzsprung (Toms Idee: „ein Zap, bei dem man sich dorthin
 * teleportiert"); umgebaut: Felsspalt (war Bambushieb), Wurzelgriff (Zange), Steinhaut (Krabbenpanzer), Treibsand
 * (Mahlstrom), Meteor (Riesenbrocken), Donnerspeer (Eisharpune).
 *
 * **Kombos** sind Marken, die eine Fähigkeit setzt und eine andere ausnutzt (kern/welt.ts, `KOMBO`):
 * Zap lädt auf → der Blitz trifft Aufgeladene härter. Frostschock friert ein → Meteor und Lawine
 * treffen Gefrorene härter. Das Glutfeld setzt in Brand → Grundangriffe treffen Brennende härter.
 */
export const FAEHIGKEITEN: readonly Faehigkeit[] = [
  { id: 'zap', name: 'Zap', zielart: 'punkt', reichweite: 6.5, radius: 2.6, wirkzeit: 0.4, abkling: [9, 8.5, 8], schaden: [40, 58, 76], wert: [5, 5, 5], text: 'Ein kurzer Stromschlag im kleinen Umkreis: {s} Schaden, 0,5 s betäubt, und Getroffene sind {w} s geladen. Kombo: Der Blitz trifft Aufgeladene viel härter.', farbe: '#ffe94d', setzt: ['betaeubt', 'geladen'] },
  { id: 'feuerfeld', name: 'Glutfeld', zielart: 'punkt', reichweite: 7, radius: 3.2, wirkzeit: 0.5, abkling: [14, 13, 12], schaden: [20, 28, 36], wert: [8, 12, 16], text: 'Wirft ein Feuerfeld für 4 s: Gegner darin nehmen {s} Schaden je Sekunde und brennen, du heilst darin {w} je Sekunde. Kombo: Deine Angriffe treffen Brennende härter.', farbe: '#ff8a3d', setzt: ['brennt'] },
  { id: 'eisloch', name: 'Eisloch', zielart: 'punkt', reichweite: 8, radius: 0, wirkzeit: 0, abkling: [10, 9, 8], schaden: [150, 210, 270], wert: [25, 30, 35], text: 'Schlägt ein Loch ins Eis, das {w} s offen bleibt. Tippst du die Fähigkeit noch einmal, tauchst du sofort dorthin zurück und heilst dich um {s}.', farbe: '#6fd0ff', setzt: [] },
  { id: 'feuerball', name: 'Feuerball', zielart: 'richtung', reichweite: 12, radius: 0, wirkzeit: 0.25, abkling: [6, 5.5, 5], schaden: [105, 150, 195], wert: [3, 3, 3], text: 'Ein Feuerball, der den Ersten trifft: {s} Schaden, und er brennt {w} s. Kombo: Deine Angriffe treffen Brennende härter.', farbe: '#ff7a3d', setzt: ['brennt'] },
  { id: 'blitzsprung', name: 'Blitzsprung', zielart: 'punkt', reichweite: 9.5, radius: 2.4, wirkzeit: 0, abkling: [16, 15, 14], schaden: [50, 75, 100], wert: [5, 5, 5], text: 'Du fährst als Blitz an den gewählten Ort — sofort, auch über Felsen. Bei der Ankunft zappt es: {s} Schaden im Umkreis, ganz kurz betäubt und {w} s geladen.', farbe: '#ffe94d', setzt: ['betaeubt', 'geladen'] },
  { id: 'schneeball', name: 'Schneeball', zielart: 'richtung', reichweite: 14, radius: 0, wirkzeit: 0.25, abkling: [5.5, 5, 4.5], schaden: [120, 165, 210], wert: [2, 2.5, 3], text: 'Ein harter Schneeball, der weit fliegt und den Ersten trifft: {s} Schaden und {w} s langsam.', farbe: '#dff3ff', setzt: ['langsam'] },
  { id: 'flossenhieb', name: 'Flossenhieb', zielart: 'sofort', reichweite: 0, radius: 4.5, wirkzeit: 0.25, imLauf: true, abkling: [7, 6.5, 6], schaden: [90, 130, 170], wert: [3, 3.5, 4], text: 'Ein Rundumschlag um dich herum, nur aus der Nähe: {s} Schaden, und Getroffene sind {w} s schwach.', farbe: '#c9a27a', setzt: ['schwach'] },
  { id: 'blitz', name: 'Blitz', zielart: 'richtung', reichweite: 13, radius: 0, wirkzeit: 0.4, abkling: [9, 8.5, 8], schaden: [90, 130, 170], wert: [60, 60, 60], text: 'Schießt einen Blitz geradeaus durch alle Gegner: {s} Schaden. Kombo: Wer vom Zap aufgeladen ist, nimmt {w} % mehr.', farbe: '#fff27a', setzt: [] },
  { id: 'eiswand', name: 'Eiswand', zielart: 'punkt', reichweite: 8, radius: 3, wirkzeit: 0.5, abkling: [18, 16, 14], schaden: [0, 0, 0], wert: [400, 550, 700], text: 'Zieht eine Wand aus Eis hoch, die 30 s steht und {w} Leben hat. Niemand kommt durch — der Gegner muss sie kaputt schlagen. Breit genug für einen Gang im Dschungel.', farbe: '#c9e9ff', setzt: [] },
  { id: 'frostschock', name: 'Frostschock', zielart: 'einheit', reichweite: 7, radius: 0, wirkzeit: 0.4, abkling: [12, 11, 10], schaden: [115, 160, 205], wert: [1.0, 1.3, 1.6], text: 'Friert einen Gegner ein: {w} s betäubt und {s} Schaden. Kombo: Meteor und Lawine treffen Gefrorene härter.', farbe: '#8fb8ff', setzt: ['betaeubt', 'gefroren'] },
  { id: 'maulsperre', name: 'Maulsperre', zielart: 'punkt', reichweite: 9.5, radius: 3, wirkzeit: 0.5, abkling: [15, 14, 13], schaden: [50, 75, 100], wert: [1.8, 2.2, 2.6], text: 'Ein Schrei, der die Schnäbel zufrieren lässt: {s} Schaden im Feld, und Getroffene sind {w} s stumm — keine Fähigkeiten.', farbe: '#d59bff', setzt: ['stumm'] },
  { id: 'spiegeleis', name: 'Spiegeleis', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [18, 16, 14], schaden: [60, 90, 120], wert: [3, 3.5, 4], text: 'Ein Panzer aus Spiegeleis für {w} s: Die nächste gegnerische Fähigkeit prallt ab, und du heilst dich dabei um {s}.', farbe: '#e8f7ff', setzt: ['bann'] },
  { id: 'rutscher', name: 'Bauchrutscher', zielart: 'richtung', reichweite: 10, radius: 0, wirkzeit: 0, abkling: [16, 15, 14], schaden: [90, 130, 170], wert: [0.6, 0.8, 1], text: 'Wirf dich auf den Bauch und schlittere bis zu 4 s, schneller als du läufst; mit dem Stick lenkst du. Krachst du in einen Gegner: {s} Rammschaden und {w} s betäubt. Noch einmal tippen: aufstehen.', farbe: '#9ad0ff', setzt: ['betaeubt'] },
  { id: 'meteor', name: 'Meteor', zielart: 'punkt', reichweite: 12, radius: 4.5, wirkzeit: 0.5, abkling: [50, 45, 40], schaden: [300, 420, 540], wert: [0.6, 0.6, 0.6], text: 'Ein Meteor stürzt vom Himmel: Nach knapp einer Sekunde Flug {s} Schaden im ganzen Feld, {w} s betäubt, und alles brennt 3 s. Gefrorene nehmen 35 % mehr.', farbe: '#ff6a3d', setzt: ['betaeubt', 'brennt'] },
  { id: 'lawine', name: 'Lawine', zielart: 'richtung', reichweite: 16, radius: 0, wirkzeit: 0.6, abkling: [50, 45, 40], schaden: [300, 420, 540], wert: [4, 4, 4], text: 'Eine breite Lawine rollt los: {s} Schaden an allem auf dem Weg, Gegner werden {w} m mitgerissen. Gefrorene nehmen 35 % mehr.', farbe: '#ffffff', setzt: [] },
  { id: 'kaiser', name: 'Kaiserpinguin', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [60, 55, 50], schaden: [0, 0, 0], wert: [250, 400, 550], text: 'Du wächst 8 s lang zum Kaiserpinguin: {w} Schild, mehr Schaden und schnellere Würfe.', farbe: '#ffe27a', setzt: [] },
  { id: 'donnerspeer', name: 'Donnerspeer', zielart: 'richtung', reichweite: 22, radius: 0, wirkzeit: 0.6, abkling: [50, 45, 40], schaden: [200, 280, 360], wert: [1.5, 1.8, 2.1], text: 'Ein Speer aus Blitz über die halbe Karte, trifft den ersten Pinguin oder das erste Monster: {s} Schaden, {w} s gelähmt (festgehalten) und 5 s verwundbar.', farbe: '#fff27a', setzt: ['wurzel', 'wund'] },
  { id: 'wirbel', name: 'Eiswirbel', zielart: 'sofort', reichweite: 0, radius: 5.5, wirkzeit: 0.5, imLauf: true, abkling: [50, 45, 40], schaden: [125, 175, 225], wert: [5, 5, 5], text: 'Ein Wirbel aus Eis dreht sich {w} s um dich: {s} Schaden je Sekunde an allem in der Nähe, und Getroffene sind langsam.', farbe: '#a9e4ff', setzt: ['langsam'] },
  // ---- Aus der Zeit der Champions (12.12.2026). Kopfnuss und Stampfer hat Tom für die Giraffe genannt, den Haken für
  //      die Krabbe; seit den Elementen gehören Kopfnuss und Stampfer zum Element Tier. ----
  { id: 'kopfnuss', name: 'Kopfnuss', zielart: 'richtung', reichweite: 11, radius: 0, wirkzeit: 0.3, abkling: [9, 8.5, 8], schaden: [80, 115, 150], wert: [0.7, 0.9, 1.1], text: 'Du schnellst mit dem Kopf voran und triffst den Ersten auf der Linie: {s} Schaden und {w} s betäubt.', farbe: '#f2c14e', setzt: ['betaeubt'] },
  { id: 'halsschwung', name: 'Halsschwung', zielart: 'richtung', reichweite: 6, radius: 0, wirkzeit: 0.3, abkling: [10, 9, 8], schaden: [80, 115, 150], wert: [3, 3.5, 4], text: 'Der Hals fegt in einem weiten Bogen nach vorn: {s} Schaden, alle Getroffenen fliegen {w} m zurück und sind 1,5 s langsam.', farbe: '#e0a03a', setzt: ['langsam'] },
  { id: 'galopp', name: 'Galopp', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [14, 13, 12], schaden: [40, 60, 80], wert: [3, 3.5, 4], text: 'Du galoppierst {w} s lang 40 % schneller. Dein nächster Angriff in dieser Zeit ist ein Huftritt: {s} Schaden obendrauf, und das Ziel ist 1,5 s langsam.', farbe: '#ffd98a', setzt: ['langsam'] },
  { id: 'stampfer', name: 'Stampfer', zielart: 'sofort', reichweite: 0, radius: 8, wirkzeit: 0.9, abkling: [55, 50, 45], schaden: [200, 280, 360], wert: [1, 1.25, 1.5], text: 'Du stampfst auf, dass die Erde bebt: Alle Gegner im riesigen Umkreis fliegen hoch, nehmen {s} Schaden und sind {w} s betäubt.', farbe: '#ffb14a', setzt: ['betaeubt'] },
  { id: 'felsspalt', name: 'Felsspalt', zielart: 'richtung', reichweite: 9, radius: 0, wirkzeit: 0.35, abkling: [7, 6.5, 6], schaden: [75, 110, 145], wert: [1.5, 1.75, 2], text: 'Ein Riss läuft geradeaus durch den Boden und trifft alle auf der Linie: {s} Schaden und {w} s langsam.', farbe: '#c49a6c', setzt: ['langsam'] },
  { id: 'flammensprung', name: 'Flammensprung', zielart: 'punkt', reichweite: 8, radius: 3, wirkzeit: 0, abkling: [13, 12, 11], schaden: [70, 100, 130], wert: [3, 3, 3], text: 'Ein Sprung im hohen Bogen an den gewählten Ort, auch über Felsen. Die Landung explodiert: {s} Schaden im Umkreis, und Getroffene brennen {w} s.', farbe: '#ff9a4a', setzt: ['brennt'] },
  { id: 'bambussnack', name: 'Bambussnack', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [16, 15, 14], schaden: [70, 100, 130], wert: [60, 90, 120], text: 'Ein Bissen Bambus: heilt dich sofort um {s} und gibt dir 4 s lang {w} Schild.', farbe: '#6fbf73', setzt: [] },
  { id: 'riesenpanda', name: 'Riesenpanda', zielart: 'sofort', reichweite: 0, radius: 5, wirkzeit: 0.4, abkling: [55, 50, 45], schaden: [90, 130, 170], wert: [200, 320, 440], text: 'Du wächst 8 s lang zum Riesenpanda: {w} Schild, mehr Schaden und schnellere Schläge. Dein Brüllen beim Wachsen macht {s} Schaden um dich herum und 2 s langsam.', farbe: '#ffe27a', setzt: ['langsam'] },
  { id: 'haken', name: 'Felshaken', zielart: 'richtung', reichweite: 12, radius: 0, wirkzeit: 0.35, abkling: [10, 9, 8], schaden: [80, 115, 150], wert: [0.4, 0.5, 0.6], text: 'Ein Haken an der Kette fliegt los. Packt er einen Gegner: {s} Schaden, {w} s betäubt, und er wird zu dir gezogen. Schlägt er vorher in Fels oder eine Eiswand ein, zieht er dich selbst dorthin.', farbe: '#d6a46a', setzt: ['betaeubt'] },
  { id: 'wurzelgriff', name: 'Wurzelgriff', zielart: 'einheit', reichweite: 6, radius: 0, wirkzeit: 0.4, abkling: [11, 10, 9], schaden: [70, 105, 140], wert: [1, 1.3, 1.6], text: 'Wurzeln brechen unter einem Gegner hervor: {s} Schaden, {w} s festgehalten und 3 s schwach.', farbe: '#8fbf5a', setzt: ['wurzel', 'schwach'] },
  // ---- Seit Toms Wunsch nach mehr Abwechslung (14.12.2026): Entzünden („etwas in Richtung Ignite") und der
  //      Wirbelsturm (sein Strudel, der alles auf einen Fleck zieht). ----
  { id: 'entzuenden', name: 'Entzünden', zielart: 'einheit', reichweite: 6.5, radius: 0, wirkzeit: 0.25, abkling: [12, 11, 10], schaden: [150, 210, 270], wert: [5, 5, 5], text: 'Setzt einen Gegner in Brand: {s} Schaden über {w} s. Solange er brennt, treffen ihn Grundangriffe härter. Gut für den letzten Rest Leben.', farbe: '#ff5a1f', setzt: ['brennt'] },
  { id: 'wirbelsturm', name: 'Wirbelsturm', zielart: 'punkt', reichweite: 10, radius: 5.5, wirkzeit: 0.8, abkling: [55, 50, 45], schaden: [150, 220, 290], wert: [1, 1.25, 1.5], text: 'Ein Wirbelsturm am Zielort reißt 1,2 s lang alles im großen Umkreis zu seiner Mitte. Dann schleudert er die Gefangenen hoch: {s} Schaden und {w} s betäubt. Kombo: gleich danach Meteor, Lawine oder Stampfer.', farbe: '#d9e36a', setzt: ['betaeubt'] },
  { id: 'steinhaut', name: 'Steinhaut', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [18, 16, 14], schaden: [80, 120, 160], wert: [3, 3.5, 4], text: 'Deine Haut wird für {w} s zu Stein: Die nächste gegnerische Fähigkeit prallt ab, und du heilst dich dabei um {s}.', farbe: '#d8b98a', setzt: ['bann'] },
  { id: 'treibsand', name: 'Treibsand', zielart: 'punkt', reichweite: 9, radius: 5, wirkzeit: 0.7, abkling: [55, 50, 45], schaden: [65, 95, 125], wert: [4, 4, 4], text: 'Der Boden wird zu Treibsand und dreht sich {w} s: {s} Schaden je Sekunde, Gegner darin sind langsam und werden zur Mitte gezogen.', farbe: '#d9b26a', setzt: ['langsam'] },
  // ---- Dunkel, das sechste Element (Toms neunte Runde, 14.12.2026: „dunkle Magie … Leben ziehen. So ein Strahl,
  //      den man Point-and-Click auf den Gegner machen kann … wie so ein Dementor"). ----
  { id: 'seelenstrahl', name: 'Seelenstrahl', zielart: 'einheit', reichweite: 8, radius: 0, wirkzeit: 0.25, abkling: [7, 6.5, 6], schaden: [155, 220, 285], wert: [2, 2, 2], text: 'Ein schwarzer Strahl hängt {w} s an einem Gegner und saugt ihm {s} Leben ab. Die Hälfte davon heilt dich. Kommt das Ziel weiter als 11 m weg, reißt er ab.', farbe: '#a77bff', setzt: [] },
  { id: 'fluch', name: 'Fluch', zielart: 'einheit', reichweite: 8, radius: 0, wirkzeit: 0.3, abkling: [11, 10, 9], schaden: [105, 150, 195], wert: [2.5, 3, 3.5], text: 'Ein Fluch trifft einen Gegner: {s} Schaden, und {w} s lang ist er verwundbar und schwach.', farbe: '#8a5cff', setzt: ['wund', 'schwach'] },
  { id: 'schattenschritt', name: 'Schattenschritt', zielart: 'sofort', reichweite: 0, radius: 0, wirkzeit: 0, abkling: [14, 13, 12], schaden: [0, 0, 0], wert: [1.5, 2, 2.5], text: 'Du verschwindest {w} s im Schatten: unsichtbar und schneller. Dein nächster Angriff oder deine nächste Fähigkeit holt dich heraus.', farbe: '#7d6bb0', setzt: ['unsichtbar'] },
  { id: 'seelenernte', name: 'Seelenernte', zielart: 'einheit', reichweite: 7, radius: 0, wirkzeit: 0.5, abkling: [50, 45, 40], schaden: [320, 450, 580], wert: [1.5, 1.5, 1.5], text: 'Du packst die Seele eines Gegners: {w} s festgehalten, {s} Schaden, die Hälfte heilt dich. Stirbt er dabei, ist die Ult zur Hälfte wieder bereit.', farbe: '#c49bff', setzt: ['wurzel'] },
  // ---- Begleiter (Tom, 19.12.2026: „verrücktere Sachen … kleine Minions … Dinge mit Tieren, dass man Dinge spawnen
  //      kann"). Die Zahlen der Begleiter selbst stehen in kern/begleiter.ts. ----
  { id: 'wurzelbrut', name: 'Wurzelbrut', zielart: 'punkt', reichweite: 8, radius: 3, wirkzeit: 0.6, abkling: [18, 17, 16], schaden: [45, 70, 95], wert: [1, 1.2, 1.4], text: 'Wurzeln brechen im Kreis aus dem Boden: {s} Schaden, {w} s festgehalten. Dann krabbeln drei Holzkrabben heraus und kämpfen 9 s lang für dich.', farbe: '#8fbf5a', setzt: ['wurzel'] },
  { id: 'moewen', name: 'Möwenschwarm', zielart: 'sofort', reichweite: 0, radius: 6, wirkzeit: 0.3, imLauf: true, abkling: [18, 17, 16], schaden: [22, 31, 40], wert: [10, 10, 10], text: 'Drei Möwen kreisen {w} s lang um dich und stürzen sich auf Gegner, die dir nahe kommen: {s} Schaden je Sturzflug.', farbe: '#c9a27a', setzt: [] },
  { id: 'schneemann', name: 'Schneemann', zielart: 'punkt', reichweite: 6, radius: 0, wirkzeit: 0.5, abkling: [20, 19, 18], schaden: [24, 34, 44], wert: [14, 14, 14], text: 'Du baust einen Schneemann. Er bleibt {w} s lang stehen und wirft Schneebälle: {s} Schaden je Wurf, und wer getroffen wird, läuft langsamer.', farbe: '#6fd0ff', setzt: ['langsam'] },
  { id: 'irrlichter', name: 'Irrlichter', zielart: 'sofort', reichweite: 0, radius: 4.5, wirkzeit: 0.3, imLauf: true, abkling: [16, 15, 14], schaden: [55, 80, 105], wert: [8, 8, 8], text: 'Drei Irrlichter kreisen {w} s lang um dich. Kommt ein Gegner nahe, fliegt eins hin und platzt: {s} Schaden im kleinen Umkreis, und es brennt 3 s nach.', farbe: '#ff8a3d', setzt: ['brennt'] },
  { id: 'fledermaeuse', name: 'Fledermausschwarm', zielart: 'richtung', reichweite: 9, radius: 0, wirkzeit: 0.3, abkling: [9, 8.5, 8], schaden: [70, 100, 130], wert: [50, 50, 50], text: 'Ein Schwarm Fledermäuse fliegt geradeaus und kommt zu dir zurück. Auf dem Hin- und auf dem Rückweg beißt er jeden Gegner: {s} Schaden. Kommt er heim, heilt er dich um {w} % des Schadens.', farbe: '#a77bff', setzt: [] },
];

const NACH_ID = new Map(FAEHIGKEITEN.map((f, i) => [f.id, i] as const));

/** Die Fähigkeit unter einer Kennung. */
export function faehigkeitPer(id: string | undefined): Faehigkeit | null {
  return FAEHIGKEITEN[NACH_ID.get(id ?? '') ?? -1] ?? null;
}

/** Nummer einer Fähigkeit im Katalog — so reist sie durch Ereignisse und Funk. */
export const faehigkeitNr = (id: string): number => NACH_ID.get(id) ?? -1;

/** Die Fähigkeit auf einem Platz (0–3) — `kit` hält je Platz die Kennung, `''` = noch nicht gewählt. */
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

/** Die Wirkzeit in Worten — für die Karten neben Reichweite und Abklingzeit: „sofort" oder „0,4 s Wirkzeit". */
export function wirkzeitWort(f: Faehigkeit): string {
  return f.wirkzeit <= 0 ? 'sofort' : `${String(f.wirkzeit).replace('.', ',')} s Wirkzeit`;
}

/** Der Text einer Fähigkeit mit den Zahlen eines Rangs (1–3). */
export function beschreibe(f: Faehigkeit, rang: number): string {
  const i = Math.min(RANG_MAX, Math.max(1, rang)) - 1;
  return f.text.replace('{s}', String(f.schaden[i])).replace('{w}', String(f.wert[i]).replace('.', ','));
}
