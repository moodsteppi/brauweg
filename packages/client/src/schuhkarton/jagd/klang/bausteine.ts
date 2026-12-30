/**
 * Bausteine, aus denen die gerechneten Klänge der Fangjagd bestehen: Schläge, Blech, Glas, Splitter, Töne. Jeder liefert Schichten aus
 * schicht.ts; was daraus wird, steht in rezepte.ts, schritte.ts und filmklaenge.ts.
 */
import { beben, bogen, midiHz, perk, streue, zisch, type Bahn, type Schicht, type Zufall } from '../../klang/schicht';

export const kalimba = (midi: number, ab: number, dauer = 0.5, laut = 1): Schicht =>
  perk('triangle', midiHz(midi), midiHz(midi), dauer, laut, ab, { art: 'lowpass', q: 0.7, bahn: [[0, 3600], [dauer, 900]] });

export const blaeser = (midi: number, ab: number, dauer: number, laut: number, fall = 0): Schicht => ({
  quelle: 'sawtooth', ab, dauer, laut, hoehe: beben([[0, midiHz(midi)], [dauer, midiHz(midi - fall)]], 5.5, 0.006), huelle: bogen(dauer, 0.03, Math.min(0.2, dauer * 0.5)),
  filter: { art: 'lowpass', q: 1, bahn: [[0, midiHz(midi) * 1.5], [0.08, midiHz(midi) * 4], [dauer, midiHz(midi) * 2]] },
});

/** So fängt der Film im Fernseher an: [Ton, wann, wie lange]. */
export const VORSPANN = [[67, 0, 0.17], [72, 0.18, 0.3], [70, 0.52, 0.17], [75, 0.7, 0.55]] as const;

/** Dumpfer Schlag: tiefer Ton und Pappe darüber. */
export const plumps = (hz: number, dauer: number, laut: number, ab = 0): Schicht[] => [
  perk('triangle', hz * 2.2, hz, dauer, laut, ab), zisch('lowpass', 1600, 300, 0.8, dauer * 0.7, laut * 0.8, ab),
];
/** Trockener Holzschlag. */
export const klack = (hz: number, ab: number, laut: number, dauer = 0.07): Schicht => perk('triangle', hz * 1.3, hz, dauer, laut, ab);
/** Glas klingt aus zwei Tönen, die nicht zueinander passen. */
export const glas = (hz: number, ab: number, dauer: number, laut: number): Schicht[] => [
  perk('sine', hz, hz * 0.995, dauer, laut, ab), perk('sine', hz * 1.63, hz * 1.62, dauer * 0.6, laut * 0.55, ab),
];
/** Dünnes Blech: zwei schiefe Töne und ein Rasseln im selben Schlagmuster. `hell` öffnet das Rasseln oder dämpft es. */
export function blech(hz: number, folge: readonly (readonly [number, number])[], kurz: number, dauer: number, hell: number, ab = 0): Schicht[] {
  const huelle = schlaege(folge, kurz, dauer);
  return [
    { quelle: 'square', ab, dauer, laut: 0.5, hoehe: [[0, hz], [dauer, hz * 0.97]], huelle, filter: { art: 'lowpass', q: 0.8, bahn: [[0, hell], [dauer, hell * 0.8]] } },
    { quelle: 'triangle', ab, dauer, laut: 0.7, hoehe: [[0, hz * 1.58], [dauer, hz * 1.55]], huelle },
    { quelle: 'rauschen', ab, dauer, laut: 0.7, huelle: schlaege(folge, kurz * 0.6, dauer), filter: { art: 'bandpass', q: 1.4, bahn: [[0, hell], [dauer, hell * 0.85]] } },
  ];
}
/** Unregelmäßige Zacken: Gleichmäßiges Schaben klingt nach Wind statt nach Pappe. */
export function ruckeln(r: Zufall, dauer: number, zacken: number, tief = 0.2): Bahn {
  const punkte: [number, number][] = [[0, 0], [0.02, 0.8]];
  const breite = (dauer - 0.08) / zacken;
  for (let i = 0; i < zacken; i += 1) punkte.push([0.03 + (i + 0.45) * breite, tief * (0.8 + r() * 0.4)], [0.03 + (i + 0.8) * breite, 0.7 + r() * 0.3]);
  punkte.push([dauer, 0]);
  return punkte;
}
/** Eine Reihe kurzer Schläge in EINER Schicht: [Zeit, Stärke]. Jeder verklingt über `kurz` Sekunden, spätestens mit dem nächsten. */
export function schlaege(folge: readonly (readonly [number, number])[], kurz: number, dauer: number): Bahn {
  const punkte: [number, number][] = [[0, 0]];
  folge.forEach(([t, laut], i) => punkte.push([t + 0.002, 0.004], [t + 0.005, laut], [Math.min(t + kurz, folge[i + 1]?.[0] ?? Infinity), 0.004]));
  punkte.push([dauer, 0]);
  return punkte;
}

/** Ein großer Fuß auf Dielen: tief und weich, darüber ein Ächzen des Bodens. `hell` öffnet oder dämpft ihn. */
export const stapf = (r: Zufall, hell: number, laut = 1, ab = 0): Schicht[] => {
  const h = streue(r, 175, 0.07);
  return [perk('triangle', h * 2.3, h * 0.8, 0.34, laut, ab), zisch('lowpass', hell, hell * 0.35, 0.8, 0.2, laut * 1.1, ab), perk('sine', h * 0.55, h * 0.36, 0.4, laut * 0.45, ab)];
};
/** Splitter und Krümel, die nachfallen: unregelmäßig, immer leiser. */
export function kruemel(r: Zufall, dauer: number, n: number): [number, number][] {
  const folge: [number, number][] = [];
  for (let i = 0; i < n; i += 1) folge.push([((i + r() * 0.6) / n) * (dauer - 0.05), (1 - i / n) ** 1.4 * (0.5 + r() * 0.5)]);
  return folge;
}

/** Ein Bund Schlüssel, dreimal geschüttelt: viele kleine helle Metalltöne, die nicht zueinander passen. */
export function schluesselbund(r: Zufall, ab: number): Schicht[] {
  const folge = [[0, 0.8], [0.045, 0.5], [0.085, 0.65], [0.15, 1], [0.195, 0.6], [0.235, 0.7], [0.31, 0.9], [0.35, 0.5]] as const, dauer = 0.55;
  const toene = (hz: number): Bahn => folge.flatMap(([t]) => { const f = streue(r, hz, 0.16); return [[t, f], [t + 0.03, f]] as const; });
  return [
    { quelle: 'triangle', ab, dauer, laut: 1, hoehe: toene(2500), huelle: schlaege(folge, 0.09, dauer) },
    { quelle: 'sine', ab, dauer, laut: 0.8, hoehe: toene(3900), huelle: schlaege(folge, 0.07, dauer) },
    { quelle: 'rauschen', ab, dauer, laut: 0.4, huelle: schlaege(folge, 0.02, dauer), filter: { art: 'highpass', q: 0.8, bahn: [[0, 4200], [dauer, 4600]] } },
  ];
}
