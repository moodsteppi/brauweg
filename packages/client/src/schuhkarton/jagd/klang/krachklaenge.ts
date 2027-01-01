/**
 * Die Krachmacher und das Geschirr, jeder Klang nur EIN Aufschlag: ein Glöckchen, eine Blase, eine Dose. Wann sie fallen, sagt die Bewegung
 * (`AUFPRALL` in modelle/krachbewegung.ts), und krachklang.ts setzt sie darauf. So klappert es genau dann, wenn auf dem Bild etwas aufschlägt.
 *
 * Hier stehen die gerechneten Fassungen; ist die Tonspur geladen, klingen stattdessen die Aufnahmen aus echt.ts.
 */
import { bogen, midiHz, perk, streue, zisch, type Schicht } from '../../klang/schicht';
import { blech, klack, plumps, ruckeln, schlaege } from './bausteine';
import type { Klang } from './rezepte';

export const KRACHNAMEN = [
  'ente_quietscht', 'diele_knarrt', 'diele_klappt', 'gloeckchen', 'folie_knallt', 'kruemel_knirschen', 'dose_scheppert', 'dosen_rollen', 'klavier_taste', 'murmel_klickt', 'murmeln_rollen', 'klirren',
] as const;
export type Krachname = (typeof KRACHNAMEN)[number];

/** Keine Pause: krachklang.ts lichtet selbst aus, und die Uhr des Tons rückt auf manchem Gerät nur alle 20 ms und mehr weiter. */
const REIHUM = 0;

export const KRACHKLAENGE: Record<Krachname, Klang> = {
  ente_quietscht: {
    stufe: 'mittel', wichtig: 4, pause: REIHUM,
    // Einmal gedrückt, einmal gequietscht.
    baue: (r) => { const h = streue(r, 1150, 0.06), dauer = 0.17; return [
      { quelle: 'sawtooth', ab: 0, dauer, laut: 0.9, hoehe: [[0, h], [0.06, h * 1.7], [dauer, h * 1.25]], huelle: bogen(dauer, 0.006, 0.05), filter: { art: 'bandpass', q: 1.4, bahn: [[0, 1500], [0.06, 2700], [dauer, 1800]] } },
      zisch('bandpass', 2400, 1800, 1, dauer, 0.35),
    ]; },
  },
  diele_knarrt: {
    stufe: 'mittel', wichtig: 4, pause: 0.2,
    // Das Holz gibt unter dem Fuß nach und zieht sich lang.
    baue: (r) => { const h = streue(r, 210, 0.08); return [
      { quelle: 'sawtooth', ab: 0, dauer: 0.36, laut: 1, hoehe: [[0, h], [0.2, h * 1.35], [0.36, h * 1.15]], huelle: ruckeln(r, 0.36, 8, 0.12), filter: { art: 'bandpass', q: 4, bahn: [[0, 950], [0.2, 1500], [0.36, 1050]] } }, klack(streue(r, 420, 0.06), 0, 0.6),
    ]; },
  },
  diele_klappt: {
    stufe: 'mittel', wichtig: 3, pause: REIHUM,
    baue: (r) => { const h = streue(r, 330, 0.06); return [klack(h * 1.6, 0, 1, 0.08), ...plumps(h, 0.12, 0.8)]; },
  },
  gloeckchen: {
    stufe: 'mittel', wichtig: 4, pause: REIHUM,
    baue: (r) => { const h = streue(r, 2150, 0.03); return [perk('sine', h, h * 0.998, 0.34, 1), perk('sine', h * 2.76, h * 2.75, 0.12, 0.35)]; },
  },
  folie_knallt: {
    stufe: 'mittel', wichtig: 3, pause: REIHUM,
    baue: (r) => { const h = streue(r, 760, 0.15); return [perk('triangle', h * 1.6, h * 0.7, 0.04, 1), zisch('bandpass', 2000, 1500, 0.9, 0.03, 1)]; },
  },
  kruemel_knirschen: {
    stufe: 'mittel', wichtig: 3, pause: REIHUM,
    // Cornflakes unter der Sohle.
    baue: (r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.17, laut: 1, huelle: ruckeln(r, 0.17, 4, 0.08), filter: { art: 'bandpass', q: 1, bahn: [[0, 2100], [0.17, 3100]] } }, perk('triangle', 700, 520, 0.05, 0.4)],
  },
  dose_scheppert: {
    stufe: 'laut', wichtig: 4, pause: REIHUM,
    baue: (r) => blech(streue(r, 610, 0.06), [[0, 0.8], [0.05, 0.7], [0.115, 0.75], [0.19, 0.6], [0.27, 0.4]], 0.15, 0.44, 2700),
  },
  dosen_rollen: {
    stufe: 'mittel', wichtig: 2, pause: 0.3,
    baue: (r) => [{ quelle: 'rauschen', ab: 0, dauer: 0.7, laut: 1, huelle: ruckeln(r, 0.7, 7, 0.35).map(([t, w]) => [t, w * (1 - t / 0.75)] as const), filter: { art: 'bandpass', q: 2, bahn: [[0, 1500], [0.7, 950]] } }],
  },
  klavier_taste: {
    stufe: 'mittel', wichtig: 4, pause: REIHUM,
    // Die Klaviermatte aus dem Kinderzimmer piept; das eingestrichene C ist ihre erste Taste, die anderen rechnet krachklang.ts dazu.
    baue: () => {
      const dauer = 0.24, hoehe = [[0, midiHz(72)], [dauer, midiHz(72)]] as const, huelle = [[0, 0], [0.008, 1], [0.08, 0.6], [dauer, 0]] as const;
      return [
        { quelle: 'square', ab: 0, dauer, laut: 0.4, hoehe, huelle, filter: { art: 'lowpass', q: 0.9, bahn: [[0, 3200], [dauer, 1500]] } },
        { quelle: 'triangle', ab: 0, dauer, laut: 0.7, hoehe, huelle },
      ];
    },
  },
  murmel_klickt: {
    stufe: 'mittel', wichtig: 3, pause: REIHUM,
    baue: (r) => { const h = streue(r, 2300, 0.12); return [perk('sine', h, h, 0.06, 1), perk('sine', h * 1.7, h * 1.7, 0.03, 0.5), zisch('bandpass', 3200, 2600, 1, 0.012, 0.5)]; },
  },
  murmeln_rollen: {
    stufe: 'leise', wichtig: 2, pause: 0.5,
    // Erst schnell und dicht, dann immer träger, bis sie wieder liegen.
    baue: (r) => {
      const dauer = 1.5, fugen: [number, number][] = [];
      for (let t = 0; t < dauer - 0.08; t += 0.03 + 0.05 * (t / dauer)) fugen.push([t, (0.6 + r() * 0.4) * (1 - 0.8 * (t / dauer))]);
      return [
        { quelle: 'rauschen', ab: 0, dauer, laut: 0.9, huelle: ruckeln(r, dauer, 22, 0.5).map(([t, w]) => [t, w * (1 - t / (dauer + 0.1))] as const), filter: { art: 'bandpass', q: 2.2, bahn: [[0, 1250], [dauer, 700]] } },
        { quelle: 'triangle', ab: 0, dauer, laut: 0.5, hoehe: [[0, 700], [dauer, 480]], huelle: schlaege(fugen, 0.025, dauer) },
      ];
    },
  },
  klirren: {
    stufe: 'leise', wichtig: 1, pause: 0.12, reicht: 24,
    // Teller und Gläser, die auf ihrer Kante kippeln: So oft, wie sie es im Bild tun (klappern.ts), stoßen sie an.
    baue: (r) => {
      const folge = [0, 0.05, 0.23, 0.29, 0.45, 0.67].map((t, i) => [t + (i ? r() * 0.02 : 0), [1, 0.5, 0.7, 0.35, 0.4, 0.2][i]!] as const), dauer = 0.87;
      const toene = (hz: number): Schicht['hoehe'] => folge.flatMap(([t]) => { const f = streue(r, hz, 0.14); return [[t, f], [t + 0.04, f]] as const; });
      return [
        { quelle: 'sine', ab: 0, dauer, laut: 1, hoehe: toene(2300), huelle: schlaege(folge, 0.16, dauer) },
        { quelle: 'triangle', ab: 0, dauer, laut: 0.5, hoehe: toene(3700), huelle: schlaege(folge, 0.08, dauer) },
      ];
    },
  },
};
