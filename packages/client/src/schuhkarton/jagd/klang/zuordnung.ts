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
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';
import type { DingArt, DurchgangArt, EreignisInhalt, KrachArt, Rolle, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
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

const DURCHGANG: Record<DurchgangArt, Klangname> = { brett: 'dielen', klappe: 'klappe', fenster: 'klappe', luke: 'dielen', gitter: 'gitter', mauerloch: 'broeckeln', oberlicht: 'seil', abfluss: 'rohr_rutscht' };
/** Der Karton ist aus Pappe, alles andere zum Heben aus Holz. */
const istKarton = (ding: number): boolean => DINGE[ding]?.art === 'karton';
const PANNE: Record<SpielArt, Klangname> = {
  kessel: 'panne_kessel', fliege: 'panne_fliege', suppe: 'panne_suppe', kabel: 'panne_kabel', socken: 'panne_socken',
  rohr: 'panne_rohr', teller: 'panne_teller', katze: 'panne_katze', muell: 'panne_muell', buecher: 'panne_buecher', lampe: 'panne_lampe', schalter: 'panne_schalter',
};
const KRACH: Record<KrachArt, Klangname> = {
  ente: 'ente_quietscht', diele: 'diele_knarrt', glocke: 'gloeckchen', folie: 'folie_knallt', kruemel: 'kruemel_knirschen', dosen: 'dosen_fallen', klavier: 'klavier_klimpert', murmeln: 'murmeln_rollen',
};
/** Wie es klingt, wenn die Faust es trifft. */
const BRUCH: Record<DingArt, Klangname> = {
  tisch: 'holz_bricht', bett: 'holz_bricht', bank: 'holz_bricht', hocker: 'holz_bricht', karton: 'pappe_reisst', papier: 'pappe_reisst', zeitung: 'pappe_reisst',
  busch: 'pappe_reisst', schuh: 'stoff_platzt', kissen: 'stoff_platzt', tasse: 'tasse_zerspringt',
};
/** Wie es klingt, wenn jemand hineinschlüpft oder heraus. */
const VERSTECK: Record<DingArt, Klangname> = {
  busch: 'versteck_laub', papier: 'versteck_papier', zeitung: 'versteck_papier', karton: 'versteck_pappe', schuh: 'versteck_stoff', kissen: 'versteck_stoff',
  tasse: 'versteck_tasse', tisch: 'versteck_moebel', bett: 'versteck_moebel', bank: 'versteck_moebel', hocker: 'versteck_moebel',
};
/** Trifft sie vieles auf einmal, klingen davon höchstens so viele Arten: Mehr wäre nur noch Rauschen. */
const BRUECHE = 2;

export const ZUORDNUNG: Zuordnung = {
  griffAnlauf: 'griff_anlauf',
  fehlgriff: (e) => (e.ranken ? 'ranken_halten' : 'fehlgriff'),
  gegriffen: 'gegriffen',
  entwischt: 'entwischt',
  imGlas: 'glas_zu',
  behalten: 'haustier',
  befreit: 'befreit',
  dingHoch: (e) => (istKarton(e.ding) ? 'karton_hoch' : 'moebel_hoch'),
  dingHin: (e) => (istKarton(e.ding) ? 'karton_hin' : 'moebel_hin'),
  dingWeg: 'weggeweht',
  sprung: 'sprung',
  landung: 'landung',
  schlupf: (e) => VERSTECK[DINGE[e.ding]?.art as DingArt],
  durchgang: (e) => DURCHGANG[DURCHGAENGE[e.durchgang]?.art as DurchgangArt],
  knackZug: (e) => (e.gut ? 'knack_gut' : 'knack_fehler'),
  riegel: 'riegel',
  schluessel: (e) => (e.fehlen === 0 ? 'schluessel_alle' : 'schluessel'),
  ausgangOffen: 'ausgang_offen',
  entdeckt: (e) => (e.moeglich ? 'ausgang_entdeckt' : 'zugenagelt'),
  werkzeugGesehen: 'werkzeug_blinkt',
  werkzeug: 'werkzeug_geholt',
  bekleckst: 'bekleckst',
  horchen: 'horchen',
  // Durch die Erde kommt keine Antwort zurück, sie grollt.
  echo: (e) => (e.unten ? 'echo_unten' : 'echo'),
  scheppern: 'scheppern',
  krach: (e) => KRACH[KRACHMACHER[e.stelle]?.art as KrachArt],
  laerm: 'laerm',
  streich: 'streich',
  riss: (e) => (e.gut ? 'glas_riss' : 'glas_daneben'),
  ausbruch: 'ausbruch',
  entkommen: 'entkommen',
  schlagAnlauf: 'schlag_anlauf',
  // Die Wände des kleinen Hauses sind aus Pappe.
  schlag: ({ dinge, waende }) => ['einschlag', ...[...new Set<Klangname>([...waende.map((): Klangname => 'pappe_reisst'), ...dinge.flatMap((nr) => (DINGE[nr] ? [BRUCH[DINGE[nr].art]] : []))])].slice(0, BRUECHE)],
  geworfen: 'geworfen',
  panne: (e) => PANNE[e.spiel],
  behoben: (e, u) => (u.rolle === 'alien' ? { stumm: 'Sein Minispiel hat im selben Augenblick schon gejubelt.' } : 'behoben'),
  alienGeht: 'alien_geht',
  alienKommt: 'alien_kommt',
  alienDa: 'alien_da',
  spielZug: (e) => (e.gut ? 'spiel_gut' : 'spiel_fehler'),
  spielFertig: 'spiel_geschafft',
  endspurt: 'endspurt',
  ende: (e, u) => {
    const sieger = e.ergebnis?.sieger;
    if (!sieger) return { stumm: 'Abgebrochen: Niemand hat gewonnen oder verloren.' };
    if (sieger === 'unentschieden') return 'unentschieden';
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
  // Leer bei einem Durchgang oder Spiel, das erst ein neuerer Server kennt.
  const a = antwortAuf(e, u) as Antwort | undefined;
  return !a ? [] : typeof a === 'string' ? [a] : 'stumm' in a ? [] : a;
}

/** Das Alien kommentiert, was seiner Hand widerfährt. Beim Anlauf schweigt es (siehe klang.ts). */
export const STIMME_ZU: Partial<Record<Ereignisart, Stimmung>> = {
  fehlgriff: 'beleidigt', gegriffen: 'froh', entwischt: 'neugierig',
};
