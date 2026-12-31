/**
 * Was unter den Füßen der Menschen klingt, je Untergrund einmal. Wann ein Fuß aufsetzt, sagt der Gang der Figur (modelle/mensch/gang.ts), worauf,
 * sagt untergrund.ts; hier steht nur, wie es klingt. Die Stärke kommt vom Aufrufer: Rennen ist 1, Schleichen ein Bruchteil davon.
 *
 * Gerechnete Fassungen für den Fall, dass die Aufnahmen fehlen (echt.ts).
 */
import { perk, streue, zisch, type Rezept, type Zufall } from '../../klang/schicht';
import { klack, kruemel, plumps, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const UNTERGRUENDE = ['holz', 'teppich', 'stein', 'schnee', 'wasser', 'gras', 'erde', 'blech', 'pappe', 'stoff'] as const;
export type Untergrund = (typeof UNTERGRUENDE)[number];
export type Schrittname = `schritt_${Untergrund}`;
export const SCHRITTNAMEN = UNTERGRUENDE.map((u) => `schritt_${u}` as const) as unknown as readonly ['schritt_holz', 'schritt_teppich', 'schritt_stein', 'schritt_schnee', 'schritt_wasser', 'schritt_gras', 'schritt_erde', 'schritt_blech', 'schritt_pappe', 'schritt_stoff'];

/** Leise und unwichtig: Bei vollem Pult weicht zuerst der Schritt. Die Pause ist kürzer als ein Bild, damit auch der Nachbar zu hören ist, der im selben Takt läuft. */
const fuss = (baue: (r: Zufall) => Rezept): Klang => ({ stufe: 'leise', wichtig: 1, pause: 0.01, reicht: 26, baue });

export const SCHRITTE: Record<Schrittname, Klang> = {
  // Ferse und Ballen auf einem Brett, das hohl liegt.
  schritt_holz: fuss((r) => { const h = streue(r, 250, 0.12); return [perk('triangle', h * 1.8, h, 0.09, 1), zisch('bandpass', 1500, 800, 0.9, 0.05, 0.7), klack(h * 2.1, 0.035, 0.35, 0.05)]; }),
  schritt_teppich: fuss((r) => [zisch('lowpass', streue(r, 900, 0.12), 380, 0.7, 0.1, 1, 0, 0.006), perk('triangle', 300, 190, 0.07, 0.5)]),
  schritt_stein: fuss((r) => { const h = streue(r, 620, 0.12); return [klack(h, 0, 0.8, 0.05), zisch('bandpass', 2600, 1700, 1, 0.045, 1), zisch('highpass', 3000, 2600, 0.8, 0.03, 0.35, 0.05)]; }),
  // Schnee gibt erst nach und knirscht dann: zwei Stöße, der zweite länger.
  schritt_schnee: fuss((r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.2, laut: 1, huelle: ruckeln(r, 0.2, 5, 0.25), filter: { art: 'bandpass', q: 1.3, bahn: [[0, streue(r, 1500, 0.1)], [0.2, 2500]] } }, perk('triangle', 330, 240, 0.08, 0.35)]),
  schritt_wasser: fuss((r) => { const h = streue(r, 480, 0.15); return [
    zisch('bandpass', 1200, 2600, 0.7, 0.2, 1, 0, 0.006), { quelle: 'sine', ab: 0.05, dauer: 0.07, laut: 0.7, hoehe: [[0, h], [0.07, h * 1.65]], huelle: [[0, 0], [0.008, 1], [0.07, 0]] },
    { quelle: 'sine', ab: 0.15, dauer: 0.05, laut: 0.4, hoehe: [[0, h * 1.8], [0.05, h * 2.8]], huelle: [[0, 0], [0.006, 1], [0.05, 0]] },
  ]; }),
  schritt_gras: fuss((r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.16, laut: 1, huelle: schlaege(kruemel(r, 0.16, 6), 0.03, 0.16), filter: { art: 'bandpass', q: 0.8, bahn: [[0, 3200], [0.16, 2300]] } }, zisch('lowpass', 700, 350, 0.7, 0.08, 0.9, 0, 0.005)]),
  // Unten im Tunnel: dumpf, und die Wände geben den Tritt noch einmal zurück.
  schritt_erde: fuss((r) => { const h = streue(r, 210, 0.1); return [...plumps(h, 0.1, 1), zisch('bandpass', 900, 500, 0.9, 0.12, 0.35, 0.09, 0.01), zisch('bandpass', 800, 450, 0.9, 0.14, 0.18, 0.2, 0.01)]; }),
  schritt_blech: fuss((r) => { const h = streue(r, 185, 0.06); return [
    perk('triangle', h * 2.6, h * 2.5, 0.28, 0.9), perk('sine', h * 4.3, h * 4.2, 0.2, 0.4), zisch('bandpass', 1900, 900, 1, 0.05, 0.8), zisch('bandpass', 700, 420, 2, 0.25, 0.35, 0.06, 0.02),
  ]; }),
  schritt_pappe: fuss((r) => { const h = streue(r, 235, 0.1); return [perk('triangle', h * 1.6, h, 0.11, 1), zisch('bandpass', 1300, 700, 0.8, 0.09, 0.9)]; }),
  schritt_stoff: fuss((r) => [zisch('lowpass', streue(r, 1100, 0.15), 420, 0.7, 0.14, 1, 0, 0.012), perk('sine', 260, 170, 0.1, 0.4)]),
};
