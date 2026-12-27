/**
 * Übersetzt die Vorfälle der Fangjagd in Klänge.
 *
 * Die Typen kommen aus dem Regelkern und stehen hier absichtlich NICHT noch einmal. Bis zum 23.12.2026 gab es eine
 * Abschrift; sie las `sieger`, wo der Kern `ergebnis` schickt. Der Klang blieb stumm, und keine Prüfung merkte es. Jetzt
 * bricht ein falscher Feldname die Typprüfung, ein Ereignis ohne Eintrag ebenso.
 *
 * Still bleiben darf ein Vorfall nur mit Grund: `{ stumm: '…' }`.
 */
import { DINGE, DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { DurchgangArt, EreignisInhalt, Geraeusch, Rolle, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import type { Stimmung } from '../../klang/stimme';
import type { Klangname } from './rezepte';

export type { Rolle, SpielArt };
export type JagdEreignis = EreignisInhalt;
export type Ereignisart = EreignisInhalt['art'];

/** Was zum Klang gehört, aber nicht im Ereignis steht. */
export interface Umstand { rolle: Rolle }
export interface Stumm { stumm: string }
export type Antwort = Klangname | readonly Klangname[] | Stumm;
type Zuordnung = { readonly [A in Ereignisart]: Antwort | ((e: Extract<EreignisInhalt, { art: A }>, u: Umstand) => Antwort) };

const DURCHGANG: Record<DurchgangArt, Klangname> = { brett: 'dielen', klappe: 'klappe', fenster: 'klappe', luke: 'dielen', gitter: 'gitter' };
/** Was das Alien von außerhalb seines Lichts hört. Dumpfer als daneben, aber deutlich: Es ist seine einzige Spur. */
const GEHOERT: Record<Geraeusch, Klangname> = {
  schritte: 'horch_schritte', poltern: 'horch_poltern', ruetteln: 'horch_ruetteln', scheppern: 'horch_scheppern', knacken: 'horch_knacken', fluestern: 'horch_fluestern',
};
/** Der Karton ist aus Pappe, alles andere zum Heben aus Holz. */
const istKarton = (ding: number): boolean => DINGE[ding]?.art === 'karton';
const RUF: Record<SpielArt, Klangname> = {
  kessel: 'ruf_kessel', fliege: 'ruf_fliege', suppe: 'ruf_suppe', kabel: 'ruf_kabel', socken: 'ruf_socken',
};

export const ZUORDNUNG: Zuordnung = {
  griffAnlauf: 'griff_anlauf',
  fehlgriff: 'fehlgriff',
  gegriffen: 'gegriffen',
  entwischt: 'entwischt',
  imGlas: 'glas_zu',
  befreit: 'befreit',
  dingHoch: (e) => (istKarton(e.ding) ? 'karton_hoch' : 'moebel_hoch'),
  dingHin: (e) => (istKarton(e.ding) ? 'karton_hin' : 'moebel_hin'),
  dingWeg: 'weggeweht',
  sprung: 'sprung',
  landung: 'landung',
  durchgang: (e) => DURCHGANG[DURCHGAENGE[e.durchgang]?.art as DurchgangArt],
  knackZug: (e) => (e.gut ? 'knack_gut' : 'knack_fehler'),
  riegel: 'riegel',
  schluessel: (e) => (e.fehlen === 0 ? 'schluessel_alle' : 'schluessel'),
  ausgangOffen: 'ausgang_offen',
  bekleckst: 'bekleckst',
  geraeusch: (e) => GEHOERT[e.quelle],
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
  // Leer bei einem Geräusch oder Spiel, das erst ein neuerer Server kennt.
  const a = antwortAuf(e, u) as Antwort | undefined;
  return !a ? [] : typeof a === 'string' ? [a] : 'stumm' in a ? [] : a;
}

/** Das Alien kommentiert, was seiner Hand widerfährt. Beim Anlauf schweigt es (siehe klang.ts). */
export const STIMME_ZU: Partial<Record<Ereignisart, Stimmung>> = {
  fehlgriff: 'beleidigt', gegriffen: 'froh', entwischt: 'neugierig',
};
