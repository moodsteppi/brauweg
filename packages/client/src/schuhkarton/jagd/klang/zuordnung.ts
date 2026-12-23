/**
 * Übersetzt die Vorfälle der Fangjagd (Regelwerk, Abschnitt 11) in Klänge.
 *
 * Die Typen stehen hier noch einmal, weil es `schuhkarton-kern/src/jagd/typen.ts` beim Schreiben noch nicht
 * gab. Sie beschreiben nur, was der Klang wirklich liest; ein Ereignis des Kerns mit mehr Feldern passt.
 */
import type { Stimmung } from '../../klang';
import type { Klangname } from './rezepte';

export const EREIGNISARTEN = [
  'nachschubAngekuendigt', 'nachschubDa', 'teilGenommen', 'teilAbgelegt', 'baustelle', 'teilEingelegt', 'bauwerkFertig',
  'bauwerkBenutzt', 'bauwerkWackelt', 'bauwerkAbgerissen', 'griffAnlauf', 'fehlgriff', 'gegriffen', 'entwischt', 'imGlas',
  'befreit', 'endgueltig', 'geklopft', 'schuettelnAngekuendigt', 'geschuettelt', 'geblendet', 'sprung', 'landung',
  'entkommen', 'endspurt', 'ende',
] as const;
export type Ereignisart = (typeof EREIGNISARTEN)[number];
export type NachschubWeg = 'klappe' | 'zug' | 'automat' | 'tasche';
export type BauwerkArt = 'leiter' | 'hakenseil' | 'sprungfeder' | 'rampe' | 'ballonkorb' | 'blinklampe' | 'pappdach';
export type Rolle = 'mensch' | 'alien';

export interface JagdEreignis {
  art: Ereignisart;
  /** Bei nachschubAngekuendigt und nachschubDa. */
  weg?: NachschubWeg;
  /** Bei bauwerkBenutzt: die ART des Bauwerks, nicht seine Nummer. */
  bauwerk?: BauwerkArt;
  /** Bei teilGenommen: Ein Knopf klimpert, alles andere raschelt. */
  teil?: string;
  /** Bei griffAnlauf: Länge in s. Am besetzten Glas 0,9 statt 0,45. */
  dauer?: number;
  /** Bei ende. */
  sieger?: Rolle | null;
}

const ANGEKUENDIGT: Record<NachschubWeg, Klangname | null> = {
  klappe: 'klappe_klappert', zug: 'zug_pfeift', automat: 'automat',
  // Was dem Alien aus der Tasche fällt, kündigt sich nicht an: Der Fehlgriff davor ist die Ankündigung.
  tasche: null,
};
const BENUTZT: Record<BauwerkArt, Klangname | null> = {
  leiter: 'leiter', hakenseil: 'seil', sprungfeder: 'feder', ballonkorb: 'ballon', blinklampe: 'blinklampe', pappdach: 'dach_haelt',
  // Über die Rampe läuft man; ein eigener Klang je Betreten wäre bei drei Leuten ein Dauergeräusch.
  rampe: null,
};
const EINFACH: Partial<Record<Ereignisart, Klangname>> = {
  teilAbgelegt: 'teil_ablegen', baustelle: 'baustelle', teilEingelegt: 'teil_einlegen', bauwerkFertig: 'bauwerk_fertig',
  bauwerkWackelt: 'wackeln', bauwerkAbgerissen: 'abriss', griffAnlauf: 'griff_anlauf', fehlgriff: 'fehlgriff',
  gegriffen: 'gegriffen', entwischt: 'entwischt', imGlas: 'glas_zu', befreit: 'befreit', endgueltig: 'endgueltig',
  geklopft: 'klopfen', schuettelnAngekuendigt: 'schuetteln_warnung', geschuettelt: 'schuetteln', geblendet: 'blinklampe',
  sprung: 'sprung', landung: 'landung', entkommen: 'entkommen', endspurt: 'endspurt',
};

/** `null`, wenn der Vorfall still bleibt. `rolle` entscheidet am Ende, ob man gewonnen oder verloren hat. */
export function klangZu(e: JagdEreignis, rolle: Rolle): Klangname | null {
  switch (e.art) {
    case 'nachschubAngekuendigt': return e.weg ? ANGEKUENDIGT[e.weg] ?? null : null;
    case 'nachschubDa': return e.weg === 'klappe' ? 'paeckchen_faellt' : 'teil_faellt';
    case 'teilGenommen': return e.teil === 'knopf' ? 'knopf' : 'teil_nehmen';
    case 'bauwerkBenutzt': return e.bauwerk ? BENUTZT[e.bauwerk] ?? null : null;
    case 'ende': return e.sieger ? `${e.sieger === rolle ? 'sieg' : 'niederlage'}_${rolle}` : null;
    default: return EINFACH[e.art] ?? null;
  }
}

/** Das Alien kommentiert, was seiner Hand widerfährt. Beim Anlauf schweigt es (siehe klang.ts). */
export const STIMME_ZU: Partial<Record<Ereignisart, Stimmung>> = {
  fehlgriff: 'beleidigt', gegriffen: 'froh', entwischt: 'neugierig', geblendet: 'erschrocken',
};
