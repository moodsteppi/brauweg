/**
 * Zu jedem Ereignis des Kerns Beispiele in allen Spielarten, die anders klingen können. Nur für die Prüfungen.
 *
 * Die Tafel ist nach dem Typ des Kerns gebaut: Kommt dort ein Ereignis oder ein Feld dazu, fehlt es hier und die
 * Typprüfung bricht. So prüfen die Tests immer die Form, die der Server wirklich schickt.
 */
import { DINGE, DINGMASS, DURCHGAENGE, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';
import type { EreignisInhalt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SCHLAG, SPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';

/** Nah der Hausmitte: Von dort hören die Prüfungen zu, und manches reicht nicht weit. */
const o = { x: 21, y: 0, z: 13 } as const;
/** Von jeder Art ein Ding, getrennt danach, was die Hand damit macht. */
const dinge = (weise: 'heben' | 'wehen') => DINGE.filter((d, i) => DINGMASS[d.art].weise === weise && DINGE.findIndex((x) => x.art === d.art) === i);
const BEISPIELE: { readonly [A in EreignisInhalt['art']]: readonly Extract<EreignisInhalt, { art: A }>[] } = {
  griffAnlauf: [{ art: 'griffAnlauf', dauer: 0.45, ...o }, { art: 'griffAnlauf', dauer: 0.9, ...o }],
  fehlgriff: [{ art: 'fehlgriff', ranken: false, ...o }, { art: 'fehlgriff', ranken: true, ...o }],
  gegriffen: [{ art: 'gegriffen', mensch: 0, ...o }],
  entwischt: (['gezappelt', 'losgelassen'] as const).map((grund) => ({ art: 'entwischt', mensch: 0, grund, ...o })),
  imGlas: [{ art: 'imGlas', mensch: 0, glas: 0, faenge: 1 }],
  behalten: [{ art: 'behalten', mensch: 0 }],
  befreit: [{ art: 'befreit', mensch: 0, glas: 1, von: [1] }],
  dingHoch: dinge('heben').map(({ nr }) => ({ art: 'dingHoch', ding: nr, ...o })),
  dingHin: dinge('heben').map(({ nr }) => ({ art: 'dingHin', ding: nr, ...o })),
  dingWeg: dinge('wehen').map(({ nr }) => ({ art: 'dingWeg', ding: nr, ...o })),
  sprung: [{ art: 'sprung', mensch: 0, ...o }],
  landung: [{ art: 'landung', mensch: 0, hoehe: 1, ...o }],
  schlupf: DINGE.filter((d, i) => DINGE.findIndex((e) => e.art === d.art) === i).map((d) => ({ art: 'schlupf', mensch: 0, ding: d.nr, raus: false, ...o })),
  durchgang: DURCHGAENGE.map(({ nr }) => ({ art: 'durchgang', mensch: 0, durchgang: nr, rueck: false, ...o })),
  knackZug: [{ art: 'knackZug', mensch: 0, gut: true, ...o }, { art: 'knackZug', mensch: 0, gut: false, ...o }],
  riegel: [{ art: 'riegel', mensch: 0, rest: 1, ...o }, { art: 'riegel', mensch: 0, rest: 0, ...o }],
  schluessel: [{ art: 'schluessel', mensch: 0, kasten: 2, fehlen: 2, ...o }, { art: 'schluessel', mensch: 0, kasten: 2, fehlen: 0, ...o }],
  ausgangOffen: [{ art: 'ausgangOffen', durchgang: 3, ...o }],
  entdeckt: [{ art: 'entdeckt', mensch: 0, durchgang: 3, moeglich: true, ...o }, { art: 'entdeckt', mensch: 0, durchgang: 3, moeglich: false, ...o }],
  werkzeugGesehen: [{ art: 'werkzeugGesehen', mensch: 0, werkzeug: 'saege', ...o }],
  werkzeug: [{ art: 'werkzeug', mensch: 0, werkzeug: 'saege', ...o }],
  bekleckst: [{ art: 'bekleckst', mensch: 0, farbe: 1, ...o }],
  horchen: [{ art: 'horchen', ...o }],
  echo: [{ art: 'echo', mensch: 0, unten: false, ...o }, { art: 'echo', mensch: 0, unten: true, ...o }],
  scheppern: [{ art: 'scheppern' }],
  krach: KRACHMACHER.filter((k, i) => KRACHMACHER.findIndex((x) => x.art === k.art) === i).map(({ nr }) => ({ art: 'krach', stelle: nr, mensch: 0, ...o })),
  laerm: [{ art: 'laerm', richtung: 3 }],
  streich: STREICHE.map(({ nr }) => ({ art: 'streich', stelle: nr, mensch: 0, ...o })),
  riss: [{ art: 'riss', mensch: 0, glas: 0, gut: true }, { art: 'riss', mensch: 0, glas: 0, gut: false }],
  ausbruch: [{ art: 'ausbruch', mensch: 0, durchgang: 13, ...o }],
  entkommen: [{ art: 'entkommen', mensch: 0, tor: 1 }],
  schlagAnlauf: [{ art: 'schlagAnlauf', dauer: SCHLAG.anlauf, ...o }],
  schlag: [
    { art: 'schlag', dinge: [], waende: [], ...o }, { art: 'schlag', dinge: [], waende: [3, 4], ...o },
    ...(['heben', 'wehen'] as const).flatMap(dinge).map(({ nr }) => ({ art: 'schlag' as const, dinge: [nr], waende: [], ...o })),
  ],
  geworfen: [{ art: 'geworfen', mensch: 0, ...o }],
  panne: SPIELE.map((spiel) => ({ art: 'panne', spiel })),
  behoben: SPIELE.map((spiel) => ({ art: 'behoben', spiel })),
  alienGeht: [{ art: 'alienGeht' }],
  alienKommt: [{ art: 'alienKommt' }],
  alienDa: [{ art: 'alienDa' }],
  spielZug: [{ art: 'spielZug', gut: true }, { art: 'spielZug', gut: false }],
  spielFertig: [{ art: 'spielFertig', schnell: true }],
  endspurt: [{ art: 'endspurt' }],
  ende: [
    { art: 'ende', ergebnis: { sieger: 'menschen', grund: 'entkommen' } }, { art: 'ende', ergebnis: { sieger: 'alien', grund: 'zeitUm' } }, { art: 'ende', ergebnis: { sieger: 'unentschieden', grund: 'geteilt' } },
    { art: 'ende', ergebnis: { sieger: null, grund: 'abgebrochen' } }, { art: 'ende', ergebnis: null },
  ],
};
export const VORFAELLE: readonly EreignisInhalt[] = Object.values(BEISPIELE).flat();
