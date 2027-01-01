/**
 * Woraus jeder Klang besteht: Schichten als reine Zahlen, ohne WebAudio.
 *
 * Warum Daten statt fertiger Knoten: So steht vor dem Abspielen fest, wie viele Quellen wann laufen. Das
 * Pult (pult.ts) kann die Grenze von 16 Stimmen damit VOR dem Klang einhalten, und die Prüfungen können
 * jedes Rezept ohne Browser nachrechnen (jsdom kennt kein WebAudio).
 */

/** Stützpunkte [Zeit ab Beginn der Schicht in s, Wert], zeitlich aufsteigend. */
export type Bahn = readonly (readonly [number, number])[];

/** `aufnahme`: ein Stück aus der Tonspur, die das Spiel mitbringt; alles andere rechnet der Browser. */
export type Quelle = 'sine' | 'triangle' | 'square' | 'sawtooth' | 'rauschen' | 'aufnahme';

export interface Filter {
  art: BiquadFilterType;
  bahn: Bahn;
  q: number;
}

/** Eine Schicht ist genau EINE Klangquelle, also eine Stimme. */
export interface Schicht {
  quelle: Quelle;
  /** Beginn und Länge in Sekunden, gerechnet ab dem Beginn des Klangs. */
  ab: number;
  dauer: number;
  laut: number;
  /** Tonhöhe in Hz; bei Rauschen ohne Bedeutung. */
  hoehe?: Bahn;
  /** Verlauf der Lautstärke, 0 bis 1. Endet immer bei 0, sonst knackt es. */
  huelle: Bahn;
  filter?: Filter;
  /** Nur bei `aufnahme`: Beginn und Länge in der Tonspur (s), und wie schnell sie läuft. Schneller heißt auch höher, wie bei einem Tonband. */
  stueck?: readonly [ab: number, dauer: number];
  /** Nur bei `aufnahme`: Sie läuft ab `stueck` im Kreis über so viele Sekunden, bis sie jemand beendet. `dauer` ist dann `Infinity`. */
  schleife?: number;
  tempo?: number;
}

export type Rezept = readonly Schicht[];
/** Zufall von 0 bis 1; kommt von außen, damit eine Aufnahme wiederholbar ist. */
export type Zufall = () => number;

/** Kleiner Zufall mit Startwert (mulberry32). Für Klangfarben, nicht für Regeln. */
export function zufallAus(start: number): Zufall {
  let a = start >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Wert um höchstens `anteil` nach oben oder unten verschoben: Kein Schritt klingt wie der vorige. */
export const streue = (r: Zufall, wert: number, anteil: number): number => wert * (1 + (r() * 2 - 1) * anteil);

export const midiHz = (midi: number): number => 440 * 2 ** ((midi - 69) / 12);
export const dbFaktor = (db: number): number => 10 ** (db / 20);

// ---------------------------------------------------------------- Hüllen

/** Angeschlagen und verklungen. */
export const schlag = (dauer: number, an = 0.003): Bahn => [[0, 0], [an, 1], [dauer, 0]];
/** Anschwellen, halten, weich weg. */
export const bogen = (dauer: number, an: number, aus: number): Bahn => [[0, 0], [an, 1], [Math.max(an, dauer - aus), 1], [dauer, 0]];

// ---------------------------------------------------------------- Bausteine

/** Eine Aufnahme aus der Tonspur. Sie ist schon geschnitten und ausgeblendet, deshalb lässt die Hülle sie, wie sie ist. */
export function aufnahme([von, lang]: readonly [ab: number, dauer: number], tempo = 1, laut = 1, ab = 0, filter?: Filter): Schicht {
  const dauer = lang / tempo;
  return { quelle: 'aufnahme', ab, dauer, laut, huelle: [[0, 1], [dauer, 1]], stueck: [von, lang], tempo, filter };
}

/** Ein angeschlagener Ton, der von `von` nach `bis` gleitet. */
export function perk(quelle: Quelle, von: number, bis: number, dauer: number, laut: number, ab = 0, filter?: Filter): Schicht {
  return { quelle, ab, dauer, laut, hoehe: [[0, von], [dauer, bis]], huelle: schlag(dauer), filter };
}

/** Gefiltertes Rauschen, angeschlagen. */
export function zisch(art: BiquadFilterType, von: number, bis: number, q: number, dauer: number, laut: number, ab = 0, an = 0.003): Schicht {
  return { quelle: 'rauschen', ab, dauer, laut, huelle: schlag(dauer, an), filter: { art, q, bahn: [[0, von], [dauer, bis]] } };
}

/** Tonhöhe mit Beben: alle 20 ms ein Stützpunkt. Ein eigener Schwinger dafür wäre eine Stimme mehr. */
export function beben(bahn: Bahn, tempo: number, tiefe: number): Bahn {
  const ende = bahn[bahn.length - 1]![0];
  const punkte: [number, number][] = [];
  for (let t = 0; t < ende; t += 0.02) punkte.push([t, wertBei(bahn, t) * (1 + tiefe * Math.sin(2 * Math.PI * tempo * t))]);
  punkte.push([ende, wertBei(bahn, ende)]);
  return punkte;
}

export function wertBei(bahn: Bahn, t: number): number {
  let vor = bahn[0]!;
  for (const p of bahn) {
    if (p[0] >= t) {
      const weg = p[0] - vor[0];
      return weg <= 0 ? p[1] : vor[1] + ((p[1] - vor[1]) * (t - vor[0])) / weg;
    }
    vor = p;
  }
  return vor[1];
}

/** Dasselbe `um`-mal so hoch. Eine Aufnahme läuft dafür schneller und ist entsprechend kürzer. */
export const versetzt = (r: Rezept, um: number): Rezept => (um === 1 ? r : r.map((s) => (s.quelle === 'aufnahme'
  ? { ...s, dauer: s.dauer / um, tempo: (s.tempo ?? 1) * um, huelle: s.huelle.map(([t, w]) => [t / um, w] as const) }
  : { ...s, hoehe: s.hoehe?.map(([t, h]) => [t, h * um] as const), filter: s.filter && { ...s.filter, bahn: s.filter.bahn.map(([t, h]) => [t, h * um] as const) } })));

export const laenge = (r: Rezept): number => r.reduce((m, s) => Math.max(m, s.ab + s.dauer), 0);

/** Größte Zahl gleichzeitig laufender Strecken. Das Höchste liegt immer am Beginn einer Strecke. */
export function gleichzeitig(strecken: readonly { von: number; bis: number }[]): number {
  let hoechst = 0;
  for (const a of strecken) {
    let n = 0;
    for (const b of strecken) if (b.von <= a.von && b.bis > a.von) n += 1;
    hoechst = Math.max(hoechst, n);
  }
  return hoechst;
}
