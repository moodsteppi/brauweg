/**
 * Was es in echt gibt, klingt aus echten Aufnahmen, und was es nur im Spiel gibt, aus selbst gebauten Klängen und einem Orchester. Hier steht
 * je Klang, welche das sind; geschnitten und übereinandergelegt sind sie schon in der Tonspur (aufnahmen.ts, gebaut von
 * scripts/fangjagd-klang-bauen.py). Ist sie nicht geladen, gilt das gerechnete Rezept aus rezepte.ts: Beide sind gleich laut ausgesteuert und auf dasselbe Bild gesetzt, nur die Farbe ist eine andere.
 *
 * Gerechnet bleibt mit Absicht der Anlauf der Hand: Er steigt genau so lange, wie sie zum Greifen braucht. Wie sich ein Klang benimmt
 * (Stufe, Pause, Reichweite), sagt immer rezepte.ts.
 */
import { aufnahme, midiHz, perk, streue, type Filter, type Rezept, type Schicht, type Zufall } from '../../klang/schicht';
import { AUFNAHMEN, type Aufnahme } from './aufnahmen';
import { blaeser, kalimba } from './bausteine';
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
/** Gespielte Töne bleiben, wo sie sind: Ein Prozent hört man nicht als falsch, nur als anders. */
const GESPIELT = 0.006;

/** Klänge aus genau einer Aufnahme ihres Namens, und wie sehr sie streuen. */
const GERADE = {
  schritt_holz: 0.07, schritt_teppich: 0.07, schritt_stein: 0.07, schritt_schnee: 0.08, schritt_wasser: 0.08, schritt_gras: 0.08, schritt_erde: 0.07, schritt_blech: 0.05, schritt_pappe: 0.08, schritt_stoff: 0.08,
  sprung: 0.08, landung: 0.07, aufprall: 0.06, klettern: 0.08, klettern_holz: 0.08, klettern_stoff: 0.08, bekleckst: 0.08, zappeln: 0.05,
  versteck_laub: 0.06, versteck_papier: 0.06, versteck_pappe: IM_TAKT, versteck_stoff: 0.06, versteck_tasse: IM_TAKT, versteck_moebel: 0.06,
  dielen: 0.04, klappe: 0.04, gitter: 0.05, broeckeln: 0.05, seil: 0.03, seil_kracht: 0.03, brett_knarrt: 0.05, haken_trifft: IM_TAKT, haken_daneben: IM_TAKT, rohr_rutscht: 0.04, rolle_rutscht: IM_TAKT, pappe_schlupf: 0.05, zugenagelt: 0.04,
  nesteln: 0.03, knack_gut: 0.03, knack_fehler: 0.05, knopf_klackt: 0.03, riegel: IM_TAKT, behoben: GESPIELT, ausgang_zu: 0.01, scheppern: 0.05,
  ente_quietscht: 0.04, diele_knarrt: 0.07, diele_klappt: 0.06, gloeckchen: 0.015, folie_knallt: 0.12, kruemel_knirschen: 0.1, dose_scheppert: 0.07, dosen_rollen: 0.05, murmel_klickt: 0.12, murmeln_rollen: IM_TAKT, klirren: 0.06,
  moebel_hoch: 0.05, karton_hoch: 0.06, weggeweht: IM_TAKT,
  einschlag: 0.04, holz_bricht: 0.06, pappe_reisst: 0.06, tasse_zerspringt: 0.05, stoff_platzt: 0.06, blech_beult: 0.05, geworfen: 0.06,
  fehlgriff: 0.06, ranken_halten: 0.04, karton_rein: IM_TAKT,
  // Pfeift nach dem Anfang mit derselben Höhe weiter.
  panne_kessel: 0, kessel_pfeift: 0,
  panne_fliege: 0.03, panne_suppe: 0.02, panne_kabel: 0.02, panne_rohr: 0.02, panne_teller: 0.02, panne_katze: 0.04, panne_muell: 0.03, panne_buecher: 0.02, panne_lampe: 0.02, panne_schalter: 0.02,
  panne_motor: 0.02, panne_wanne: 0.02, fernseher_an: 0.02, motor_hustet: 0.03, motor_an: 0.02, motor_laeuft: 0.01, flitzer_faehrt: IM_TAKT, maeher_tuckert: IM_TAKT, schiff_startet: 0.01, tor_reisst: 0.02, spuelung: 0.02, deckel_knarrt: 0.04,
  alien_schritt: 0.06, alien_schritt_selbst: 0.06, alien_da: 0.03, alien_geht: 0.03, alien_kommt: GESPIELT, alien_geist: 0.03, schlag_anlauf: IM_TAKT, horchen: IM_TAKT, echo: GESPIELT, echo_unten: 0.02, laerm: 0.04,
  waffe_schuss: 0.03, ausbruch: 0.01, kreatur_fluegel: 0.06, kreatur_los: GESPIELT, kreatur_gefangen: 0.03,
  // Hier spielt ein Orchester: Es verstimmt sich nicht von Mal zu Mal.
  schluessel: GESPIELT, schluessel_alle: GESPIELT, entkommen: GESPIELT, sieg_mensch: GESPIELT, sieg_alien: GESPIELT, unentschieden: GESPIELT, endspurt: GESPIELT, verlaengerung: GESPIELT,
  tuer_auf: 0.04, tuer_zu: IM_TAKT,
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
  // Der Balken fällt, auf dem Bild wie im Ohr nach einer halben Sekunde; dazu läuft es hinauf: Der Weg ist frei.
  ausgang_offen: (_, nimm) => [nimm('ausgang_auf', { streu: IM_TAKT, laut: 0.9 }), kalimba(72, 0.08, 0.26, 0.4), kalimba(76, 0.17, 0.35, 0.45), kalimba(79, 0.26, 0.4, 0.45), kalimba(84, 0.36, 0.7, 0.5)],
  gegriffen: (_, nimm) => [nimm('packen'), blaeser(70, 0.12, 0.2, 0.35), blaeser(63, 0.32, 0.45, 0.4, 1)],
  entwischt: (_, nimm) => [nimm('entwischt'), kalimba(79, 0.12, 0.2, 0.55), kalimba(84, 0.22, 0.4, 0.6)],
  panne_socken: (_, nimm) => [
    ...PIEPER.map(([ab, d]): Schicht => ({ ...perk('triangle', midiHz(91), midiHz(91), d, 0.35, ab), huelle: [[0, 0], [0.008, 1], [d - 0.03, 1], [d, 0]] })),
    nimm('trommel', { streu: 0.02 }),
  ],
  // Blech, so langsam abgespielt, dass es ein dickes Rohr wird, und vorn ein harter Anschlag dazu.
  heizung_klopft: (_, nimm) => [nimm('glas_klopft', { tempo: 0.55, laut: 0.9 }), nimm('blech_beult', { tempo: 0.62, streu: 0.06 })],
  // Der Dampf kommt aus dem geplatzten Rohr, dahinter klopft es dreimal, jedes Mal in einem anderen.
  panne_heizung: (_, nimm) => [nimm('rohr_platzt', { laut: 0.6, tempo: 1.12, streu: IM_TAKT }), ...([[0.5, 0.62], [0.95, 0.8], [1.5, 0.54]] as const).map(([ab, tempo]) => nimm('blech_beult', { ab, tempo, streu: IM_TAKT }))],
  // Die Trommel ratscht wie ein Aufziehschlüssel, dann läuft das Seil zurück.
  seil_ratscht: (_, nimm) => [nimm('schluessel_ratscht', { tempo: 1.25 }), nimm('seil', { ab: 0.24, laut: 0.3, tempo: 2.6 })],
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
