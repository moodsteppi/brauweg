/**
 * Übersetzt die Vorfälle der Fangjagd in Klänge.
 *
 * Die Typen kommen aus dem Regelkern und stehen hier absichtlich NICHT noch einmal. Bis zum 23.12.2026 gab es eine
 * Abschrift; sie las `bauwerk` und `sieger`, wo der Kern `id` und `ergebnis` schickt. Beide Klänge blieben stumm, und
 * keine Prüfung merkte es. Jetzt bricht ein falscher Feldname die Typprüfung, ein Ereignis ohne Eintrag ebenso.
 *
 * Still bleiben darf ein Vorfall nur mit Grund: `{ stumm: '…' }`.
 */
import type { BauwerkArt, EreignisInhalt, NachschubWeg, Rolle, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Stimmung } from '../../klang/stimme';
import type { Klangname } from './rezepte';

export type { BauwerkArt, NachschubWeg, Rolle, SpielArt };
export type JagdEreignis = EreignisInhalt;
export type Ereignisart = EreignisInhalt['art'];

/** Was zum Klang gehört, aber nicht im Ereignis steht. */
export interface Umstand {
  rolle: Rolle;
  /** Bei bauwerkBenutzt: welche Art zu der Nummer gehört. Leer, wenn dieses Gerät das Bauwerk nie gesehen hat. */
  bauwerk?: BauwerkArt;
}
export interface Stumm { stumm: string }
export type Antwort = Klangname | readonly Klangname[] | Stumm;
type Zuordnung = { readonly [A in Ereignisart]: Antwort | ((e: Extract<EreignisInhalt, { art: A }>, u: Umstand) => Antwort) };

const ANGEKUENDIGT: Record<NachschubWeg, Antwort> = {
  klappe: 'klappe_klappert', zug: 'zug_pfeift', automat: 'automat',
  tasche: { stumm: 'Was dem Alien aus der Tasche fällt, kündigt sich nicht an: Der Fehlgriff davor ist die Ankündigung.' },
};
const BENUTZT: Record<BauwerkArt, Antwort> = {
  leiter: 'leiter', hakenseil: 'seil', sprungfeder: 'feder', ballonkorb: 'ballon', blinklampe: 'blinklampe', pappdach: 'dach_haelt',
  rampe: { stumm: 'Über die Rampe läuft man; ein eigener Klang je Betreten wäre bei drei Leuten ein Dauergeräusch.' },
};
const RUF: Record<SpielArt, Klangname> = {
  kessel: 'ruf_kessel', fliege: 'ruf_fliege', suppe: 'ruf_suppe', kabel: 'ruf_kabel', socken: 'ruf_socken',
};

export const ZUORDNUNG: Zuordnung = {
  nachschubAngekuendigt: (e) => ANGEKUENDIGT[e.weg],
  nachschubDa: (e) => (e.weg === 'klappe' ? 'paeckchen_faellt' : 'teil_faellt'),
  // Ein Knopf klimpert, alles andere raschelt.
  teilGenommen: (e) => (e.teil === 'knopf' ? 'knopf' : 'teil_nehmen'),
  teilAbgelegt: 'teil_ablegen',
  baustelle: 'baustelle',
  teilEingelegt: 'teil_einlegen',
  bauwerkFertig: 'bauwerk_fertig',
  bauwerkBenutzt: (_e, u) => (u.bauwerk ? BENUTZT[u.bauwerk] : { stumm: 'Dieses Bauwerk hat das Gerät nie gesehen; ein geratener Klang wäre falsch.' }),
  bauwerkWackelt: 'wackeln',
  bauwerkAbgerissen: 'abriss',
  griffAnlauf: 'griff_anlauf',
  fehlgriff: 'fehlgriff',
  gegriffen: 'gegriffen',
  entwischt: 'entwischt',
  imGlas: 'glas_zu',
  befreit: 'befreit',
  endgueltig: 'endgueltig',
  geklopft: 'klopfen',
  schuettelnAngekuendigt: 'schuetteln_warnung',
  geschuettelt: 'schuetteln',
  geblendet: 'blinklampe',
  sprung: 'sprung',
  landung: 'landung',
  entkommen: 'entkommen',
  alienRuf: (e) => RUF[e.spiel],
  alienGeht: ['aufstehen', 'schritte_weg'],
  alienKommt: 'schritte_zurueck',
  alienDa: 'hinsetzen',
  spielZug: (e) => (e.gut ? 'spiel_gut' : 'spiel_fehler'),
  spielFertig: 'spiel_geschafft',
  endspurt: 'endspurt',
  ende: (e, u) => {
    const sieger = e.ergebnis?.sieger;
    if (!sieger) return { stumm: 'Abgebrochen: Niemand hat gewonnen oder verloren.' };
    return `${(sieger === 'alien') === (u.rolle === 'alien') ? 'sieg' : 'niederlage'}_${u.rolle}`;
  },
};

export const EREIGNISARTEN = Object.keys(ZUORDNUNG) as readonly Ereignisart[];

export function antwortAuf(e: JagdEreignis, u: Umstand): Antwort {
  // Ein neuerer Server darf Vorfälle melden, die dieses Gerät nicht kennt.
  if (!Object.hasOwn(ZUORDNUNG, e.art)) return { stumm: 'unbekannt' };
  // Dass Eintrag und Ereignis zusammengehören, sieht der Übersetzer in der Tafel oben, hier nicht mehr.
  const z = ZUORDNUNG[e.art] as Antwort | ((e: JagdEreignis, u: Umstand) => Antwort);
  return typeof z === 'function' ? z(e, u) : z;
}

export function klaengeZu(e: JagdEreignis, u: Umstand): readonly Klangname[] {
  // Leer bei einem Weg, Spiel oder Bauwerk, das erst ein neuerer Server kennt.
  const a = antwortAuf(e, u) as Antwort | undefined;
  return !a ? [] : typeof a === 'string' ? [a] : 'stumm' in a ? [] : a;
}

/** Das Alien kommentiert, was seiner Hand widerfährt. Beim Anlauf schweigt es (siehe klang.ts). */
export const STIMME_ZU: Partial<Record<Ereignisart, Stimmung>> = {
  fehlgriff: 'beleidigt', gegriffen: 'froh', entwischt: 'neugierig', geblendet: 'erschrocken',
};
