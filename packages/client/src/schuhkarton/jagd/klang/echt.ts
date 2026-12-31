/**
 * Was es in echt gibt, klingt aus echten Aufnahmen. Hier steht je Klang, welche das sind; geschnitten und gemischt sind sie schon in der
 * Tonspur (aufnahmen.ts, gebaut von scripts/fangjagd-klang-bauen.py). Ist sie nicht geladen, gilt das gerechnete Rezept aus
 * rezepte.ts: Beide sind gleich laut ausgesteuert und auf dasselbe Bild gesetzt, nur die Farbe ist eine andere.
 *
 * Gerechnet bleibt mit Absicht, was nur das Spiel kennt: Schlüssel geholt, Sieg, Echo, der Anlauf der Hand. Wie sich ein Klang benimmt
 * (Stufe, Pause, Reichweite), sagt immer rezepte.ts.
 */
import { HORCHEN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { aufnahme, midiHz, perk, streue, type Bahn, type Filter, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';
import { AUFNAHMEN, type Aufnahme } from './aufnahmen';
import { blaeser, kalimba, VORSPANN } from './bausteine';
import { FILMKLAENGE } from './filmklaenge';
import { AUFSCHLAG, KLANGNAMEN, KLAENGE, type Klangname } from './rezepte';

export interface Wie {
  ab?: number;
  laut?: number;
  tempo?: number;
  /** Um diesen Anteil wechseln Tempo und Höhe von Mal zu Mal. */
  streu?: number;
  filter?: Filter;
}
/** Greift eine Aufnahme heraus, nie zweimal hintereinander dieselbe Fassung. */
export type Nimm = (was: Aufnahme, wie?: Wie) => Schicht;
type Mischung = (r: Zufall, nimm: Nimm) => Rezept;

export function greifer(r: Zufall): Nimm {
  const zuletzt = new Map<Aufnahme, number>();
  return (was, { ab = 0, laut = 1, tempo = 1, streu = STREU, filter } = {}) => {
    const alle = AUFNAHMEN[was], vor = zuletzt.get(was);
    let i = 0;
    if (alle.length > 1) {
      i = Math.min(alle.length - 1, Math.floor(r() * (vor === undefined ? alle.length : alle.length - 1)));
      if (vor !== undefined && i >= vor) i += 1;
    }
    zuletzt.set(was, i);
    const [von, dauer] = alle[i]!;
    return aufnahme([von, dauer], streue(r, tempo, streu), laut, ab, filter);
  };
}

const STREU = 0.05;
/** Was über längere Zeit zum Bild passen muss, darf kaum schneller oder langsamer laufen. */
const IM_TAKT = 0.015;

/** Klänge aus genau einer Aufnahme ihres Namens, und wie sehr sie streuen. */
const GERADE = {
  schritt_holz: 0.07, schritt_teppich: 0.07, schritt_stein: 0.07, schritt_schnee: 0.08, schritt_wasser: 0.08, schritt_gras: 0.08, schritt_erde: 0.07, schritt_blech: 0.05, schritt_pappe: 0.08, schritt_stoff: 0.08,
  sprung: 0.08, landung: 0.07, aufprall: 0.06, klettern: 0.08, klettern_holz: 0.08, klettern_stoff: 0.08, bekleckst: 0.08, zappeln: 0.1,
  versteck_laub: 0.06, versteck_papier: 0.06, versteck_pappe: IM_TAKT, versteck_stoff: 0.06, versteck_tasse: IM_TAKT, versteck_moebel: 0.06,
  dielen: 0.04, klappe: 0.04, gitter: 0.05, broeckeln: 0.05, seil: 0.03, rohr_rutscht: 0.04, rolle_rutscht: IM_TAKT, pappe_schlupf: 0.05, zugenagelt: 0.04,
  nesteln: 0.03, knack_gut: 0.06, knack_fehler: 0.05, scheppern: 0.05,
  ente_quietscht: 0.04, diele_knarrt: 0.07, diele_klappt: 0.06, gloeckchen: 0.015, folie_knallt: 0.12, kruemel_knirschen: 0.1, dose_scheppert: 0.07, dosen_rollen: 0.05, murmel_klickt: 0.12, murmeln_rollen: IM_TAKT, klirren: 0.06,
  moebel_hoch: 0.05, karton_hoch: 0.06, weggeweht: IM_TAKT,
  einschlag: 0.04, holz_bricht: 0.06, pappe_reisst: 0.06, tasse_zerspringt: 0.05, stoff_platzt: 0.06, blech_beult: 0.05, geworfen: 0.06,
  fehlgriff: 0.06, ranken_halten: 0.04, karton_rein: IM_TAKT,
  // Pfeift nach dem Anfang mit derselben Höhe weiter.
  panne_kessel: 0, kessel_pfeift: 0,
  panne_fliege: 0.03, panne_suppe: 0.02, panne_kabel: 0.02, panne_rohr: 0.02, panne_teller: 0.02, panne_katze: 0.04, panne_muell: 0.03, panne_buecher: 0.02, panne_lampe: 0.02, panne_schalter: 0.02,
  alien_schritt: 0.06, tuer_auf: 0.04, tuer_zu: IM_TAKT,
  abzug_knarzt: IM_TAKT, laser_laedt: IM_TAKT, laser_schuss: 0.03, laser_treffer: 0.03, rohr_platzt: IM_TAKT,
  stein_schabt: 0.05, domino_kippt: 0.03, regal_rumst: 0.04, teller_scherben: 0.03,
  schluessel_ratscht: 0.03, auto_faehrt: IM_TAKT, auto_springt: 0.03, auto_kracht: 0.03, strom_knistert: IM_TAKT,
  glas_rein: 0.03, deckel_schraubt: IM_TAKT, glas_klopft: 0.08,
} as const satisfies Partial<Record<Klangname & Aufnahme, number>>;

const KLEBER = 0.4;
/** Drei kurze Pieper und ein langer: der Trockner. */
const PIEPER = [[0, 0.17], [0.34, 0.17], [0.68, 0.17], [1.02, 0.6]] as const;

/** Klänge aus mehreren Teilen: Aufnahmen, die warten müssen, und solche, zu denen das Spiel etwas sagt. */
const GEMISCHT: Partial<Record<Klangname, Mischung>> = {
  moebel_hin: (_, nimm) => [nimm('versteck_stoff', { laut: 0.12, streu: IM_TAKT }), nimm('moebel_hin', { ab: AUFSCHLAG })],
  karton_hin: (_, nimm) => [nimm('versteck_papier', { laut: 0.12, streu: IM_TAKT }), nimm('karton_hin', { ab: AUFSCHLAG })],
  // Erst plumpst jemand hinein, dann wird zugeklebt.
  klebeband: (_, nimm) => [nimm('klebeband', { ab: KLEBER, streu: IM_TAKT })],
  // Der Riegel ist aus Metall, die Freude darüber zwei Töne.
  riegel: (_, nimm) => [nimm('riegel', { streu: IM_TAKT }), kalimba(76, 0.03, 0.22, 0.45), kalimba(81, 0.12, 0.3, 0.5)],
  // Der Balken fällt, auf dem Bild wie im Ohr nach einer halben Sekunde; dazu läuft es hinauf: Der Weg ist frei.
  ausgang_offen: (_, nimm) => [nimm('ausgang_auf', { streu: IM_TAKT, laut: 0.9 }), kalimba(72, 0.08, 0.26, 0.4), kalimba(76, 0.17, 0.35, 0.45), kalimba(79, 0.26, 0.4, 0.45), kalimba(84, 0.36, 0.7, 0.5)],
  gegriffen: (_, nimm) => [nimm('packen'), blaeser(70, 0.12, 0.2, 0.35), blaeser(63, 0.32, 0.45, 0.4, 1)],
  entwischt: (_, nimm) => [nimm('entwischt'), kalimba(79, 0.12, 0.2, 0.55), kalimba(84, 0.22, 0.4, 0.6)],
  // Die flache Hand auf den Dielen und das Beben sind echt. Der Ton, der tiefer werdend davonläuft, gehört der Welle.
  horchen: (r, nimm) => {
    const h = streue(r, 620, 0.02), ab = HORCHEN.anlauf, lauf: Bahn = [[0, h], [0.25, h * 0.86], [1.9, h * 0.52]];
    return [
      nimm('zugenagelt', { laut: 0.35 }), nimm('fehlgriff', { ab, laut: 0.8, tempo: 0.85 }), nimm('beben', { ab: ab + 0.02, laut: 0.8 }),
      { quelle: 'sine', ab, dauer: 1.9, laut: 0.35, hoehe: lauf, huelle: [[0, 0], [0.012, 1], [0.35, 0.6], [1.9, 0]] },
    ];
  },
  panne_socken: (_, nimm) => [
    ...PIEPER.map(([ab, d]): Schicht => ({ ...perk('triangle', midiHz(91), midiHz(91), d, 0.35, ab), huelle: [[0, 0], [0.008, 1], [d - 0.03, 1], [d, 0]] })),
    nimm('trommel', { streu: 0.02 }),
  ],
  // Ein Druckknopf klackt wie ein Schloss, nur größer und langsamer.
  knopf_klackt: (_, nimm) => [nimm('riegel', { tempo: 0.8, streu: IM_TAKT })],
  // Die Röhre knistert echt, der Film darin ist gespielt.
  fernseher_an: (_, nimm) => [
    nimm('strom_knistert', { laut: 0.5, tempo: 1.9, filter: { art: 'highpass', q: 0.7, bahn: [[0, 900], [0.6, 900]] } }), ...VORSPANN.slice(0, 2).map(([midi, ab, dauer]) => blaeser(midi, 0.42 + ab, dauer, 0.7)),
  ],
  // Die Trommel ratscht wie ein Aufziehschlüssel, dann läuft das Seil zurück.
  seil_ratscht: (_, nimm) => [nimm('schluessel_ratscht', { tempo: 1.25 }), nimm('seil', { ab: 0.24, laut: 0.3, tempo: 2.6 })],
  // Einen Motor haben wir nicht aufgenommen: Den Schlag gegen das Blech gibt es in echt, das Bollern ist gerechnet.
  motor_hustet: (r, nimm) => [nimm('dose_scheppert', { laut: 0.35, tempo: 0.6, filter: { art: 'lowpass', q: 0.7, bahn: [[0, 1200], [0.4, 700]] } }), ...FILMKLAENGE.motor_hustet.baue(r)],
  motor_an: (r, nimm) => [nimm('beben', { laut: 0.6, streu: IM_TAKT }), nimm('blech_beult', { laut: 0.4, tempo: 0.8 }), ...FILMKLAENGE.motor_an.baue(r).slice(0, 2)],
  // Dasselbe Blechspielzeug wie im Film, nur größer: also langsamer und tiefer.
  flitzer_faehrt: (_, nimm) => [nimm('auto_faehrt', { streu: IM_TAKT })],
  // Es stampft auf und reibt sich die Hände.
  alien_da: (_, nimm) => [nimm('alien_schritt'), nimm('versteck_stoff', { ab: 0.24, laut: 0.5, tempo: 0.9 })],
  // Die eigenen Füße: dieselben Tritte, dumpf wie durch den eigenen Körper.
  alien_schritt_selbst: (_, nimm) => [nimm('alien_schritt', { filter: { art: 'lowpass', q: 0.7, bahn: [[0, 900], [0.5, 900]] } })],
};

/** Woraus dieser Klang besteht, wenn die Tonspur da ist; `null`: Er bleibt gerechnet. */
export function echtesRezept(name: Klangname): Mischung | null {
  const gemischt = GEMISCHT[name];
  if (gemischt) return gemischt;
  if (!Object.hasOwn(GERADE, name)) return null;
  const was = name as keyof typeof GERADE;
  return (_, nimm) => [nimm(was, { streu: GERADE[was] })];
}

export type Herkunft = 'aufnahme' | 'mischung' | 'gerechnet';
/** Für die Tafel in docs/SCHUHKARTON.md und die Prüfungen. */
export function herkunft(name: Klangname): Herkunft {
  const rezept = echtesRezept(name);
  if (!rezept) return 'gerechnet';
  return rezept(() => 0.5, greifer(() => 0.5)).every((s) => s.quelle === 'aufnahme') ? 'aufnahme' : 'mischung';
}

/** Alles, was mit der Tonspur anders klingt als ohne. */
export const ECHTE: readonly Klangname[] = KLANGNAMEN.filter((n) => echtesRezept(n) !== null && Object.hasOwn(KLAENGE, n));
