/**
 * Zu jedem Ereignis des Kerns Beispiele in allen Spielarten, die anders klingen können. Nur für die Prüfungen.
 *
 * Die Tafel ist nach dem Typ des Kerns gebaut: Kommt dort ein Ereignis oder ein Feld dazu, fehlt es hier und die
 * Typprüfung bricht. So prüfen die Tests immer die Form, die der Server wirklich schickt.
 */
import { AUSGAENGE, DINGE, DINGMASS, DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { EreignisInhalt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, SCHLAG, SPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';

/** Nah der Hausmitte: Von dort hören die Prüfungen zu, und manches reicht nicht weit. */
const o = { x: 21, y: 0, z: 13 } as const;
/** Von jeder Art ein Ding, getrennt danach, was die Hand damit macht. */
const dinge = (weise: 'heben' | 'wehen') => DINGE.filter((d, i) => DINGMASS[d.art].weise === weise && DINGE.findIndex((x) => x.art === d.art) === i);
const BEISPIELE: { readonly [A in EreignisInhalt['art']]: readonly Extract<EreignisInhalt, { art: A }>[] } = {
  griffAnlauf: [ALIEN.anlauf, ALIEN.anlaufKlettern].map((dauer) => ({ art: 'griffAnlauf', dauer, ...o })),
  fehlgriff: [{ art: 'fehlgriff', ranken: false, ...o }, { art: 'fehlgriff', ranken: true, ...o }],
  gegriffen: [{ art: 'gegriffen', mensch: 0, ...o }],
  entwischt: (['gezappelt', 'losgelassen'] as const).map((grund) => ({ art: 'entwischt', mensch: 0, grund, ...o })),
  imKarton: [true, false].map((zugeklebt) => ({ art: 'imKarton', mensch: 0, faenge: 1, zugeklebt })),
  behalten: [{ art: 'behalten', mensch: 0 }],
  dingHoch: dinge('heben').map(({ nr }) => ({ art: 'dingHoch', ding: nr, ...o })),
  dingHin: dinge('heben').map(({ nr }) => ({ art: 'dingHin', ding: nr, ...o })),
  dingWeg: dinge('wehen').map(({ nr }) => ({ art: 'dingWeg', ding: nr, ...o })),
  sprung: [{ art: 'sprung', mensch: 0, ...o }],
  platsch: [{ art: 'platsch', mensch: 0, laut: true, hinein: true, ...o }, { art: 'platsch', mensch: 0, laut: false, hinein: false, ...o }],
  landung: [{ art: 'landung', mensch: 0, hoehe: 1, ...o }],
  schlupf: DINGE.filter((d, i) => DINGE.findIndex((e) => e.art === d.art) === i).map((d) => ({ art: 'schlupf', mensch: 0, ding: d.nr, raus: false, ...o })),
  durchgang: DURCHGAENGE.map(({ nr }) => ({ art: 'durchgang', mensch: 0, durchgang: nr, rueck: false, ...o })),
  knackZug: [{ art: 'knackZug', mensch: 0, gut: true, ...o }, { art: 'knackZug', mensch: 0, gut: false, ...o }],
  riegel: [{ art: 'riegel', mensch: 0, rest: 1, ...o }, { art: 'riegel', mensch: 0, rest: 0, ...o }],
  schluessel: [{ art: 'schluessel', mensch: 0, kasten: 2, fehlen: 2, ...o }, { art: 'schluessel', mensch: 0, kasten: 2, fehlen: 0, ...o }],
  angesetzt: [{ art: 'angesetzt', mensch: 0, durchgang: 3, ...o }],
  ausgangOffen: [{ art: 'ausgangOffen', durchgang: 3, ...o }, { art: 'ausgangOffen', durchgang: DURCHGAENGE.findIndex((d) => d.art === 'toilette'), ...o }],
  waffeDa: [{ art: 'waffeDa', waffe: 'magnet', ...o }],
  waffeHoch: [{ art: 'waffeHoch', waffe: 'magnet', ...o }],
  waffeHin: [{ art: 'waffeHin', waffe: 'magnet', ...o }],
  zumachen: [{ art: 'zumachen', durchgang: AUSGAENGE[0]!.nr, ...o }],
  ausgangZu: [{ art: 'ausgangZu', durchgang: AUSGAENGE[0]!.nr, ...o }],
  entdeckt: [{ art: 'entdeckt', mensch: 0, durchgang: 3, moeglich: true, ...o }, { art: 'entdeckt', mensch: 0, durchgang: 3, moeglich: false, ...o }],
  werkzeugGesehen: [{ art: 'werkzeugGesehen', mensch: 0, werkzeug: 'saege', ...o }],
  werkzeug: [{ art: 'werkzeug', mensch: 0, werkzeug: 'saege', ...o }],
  bekleckst: [{ art: 'bekleckst', mensch: 0, farbe: 1, ...o }],
  horchen: [{ art: 'horchen', ...o }],
  aufgestemmt: [{ art: 'aufgestemmt', mensch: 0, durchgang: 1, ...o }],
  echo: [{ art: 'echo', mensch: 0, unten: false, ...o }, { art: 'echo', mensch: 0, unten: true, ...o }],
  scheppern: [{ art: 'scheppern' }],
  krach: [{ art: 'krach', stelle: 0, mensch: 0, ...o }],
  laerm: [{ art: 'laerm', richtung: 3 }],
  streich: [{ art: 'streich', stelle: 0, mensch: 0, ...o }],
  dach: ([null, 0] as const).flatMap((mensch) => [true, false].map((auf) => ({ art: 'dach' as const, auf, mensch, ...o }))),
  stadt: (['warnt', 'laeutet', 'gefunden', 'getauscht'] as const).map((was) => ({ art: 'stadt', was, mensch: 0, ...o })),
  gegossen: [{ art: 'gegossen', mensch: 0, ...o }],
  blaetter: [{ art: 'blaetter', ...o }],
  post: [{ art: 'post', lieferung: 1, ...o }],
  postfund: [{ art: 'postfund', werkzeug: 'saege', ...o }],
  ausbruch: [{ art: 'ausbruch', mensch: 0, durchgang: AUSGAENGE[0]!.nr, ...o }],
  raschelt: [{ art: 'raschelt', mensch: 0, ...o }],
  entkommen: [{ art: 'entkommen', mensch: 0, tor: 1 }],
  haken: [true, false].map((trifft) => ({ art: 'haken', mensch: 0, trifft, ...o })),
  seilkrach: [{ art: 'seilkrach', mensch: 0, ...o }],
  abflug: [{ art: 'abflug', mensch: 0, ...o }],
  absturz: [{ art: 'absturz', mensch: 0, wucht: 6, wand: { x: 1, z: 0 }, ...o }],
  gelandet: [{ art: 'gelandet', mensch: 0, ...o }],
  fehlstart: [{ art: 'fehlstart', ...o }],
  loch: [{ art: 'loch', ...o }],
  knarrt: [{ art: 'knarrt', brett: 0, ...o }],
  kippt: [{ art: 'kippt', brett: 0, ...o }],
  schlagAnlauf: [{ art: 'schlagAnlauf', dauer: SCHLAG.anlauf, ...o }],
  schlag: [
    { art: 'schlag', dinge: [], ...o },
    ...(['heben', 'wehen'] as const).flatMap(dinge).map(({ nr }) => ({ art: 'schlag' as const, dinge: [nr], ...o })),
  ],
  einsteigen: [{ art: 'einsteigen', mensch: 0, ...o }],
  aussteigen: [{ art: 'aussteigen', mensch: 0, ...o }],
  rumms: [3, 9].map((wucht) => ({ art: 'rumms', mensch: 0, wucht, ...o })),
  flitzerHoch: ([null, 0] as const).map((mensch) => ({ art: 'flitzerHoch', mensch, ...o })),
  flitzerWurf: ([null, 0] as const).map((mensch) => ({ art: 'flitzerWurf', mensch, ...o })),
  flitzerKracht: ([null, 0] as const).map((mensch) => ({ art: 'flitzerKracht', mensch, wucht: 9, ...o })),
  geworfen: [{ art: 'geworfen', mensch: 0, ...o }],
  geschleudert: [{ art: 'geschleudert', mensch: 0, ...o }],
  panne: SPIELE.map((spiel) => ({ art: 'panne', spiel })),
  behoben: SPIELE.map((spiel) => ({ art: 'behoben', spiel })),
  alienGeht: [{ art: 'alienGeht' }],
  alienKommt: [{ art: 'alienKommt' }],
  alienDa: [{ art: 'alienDa' }],
  spielZug: [{ art: 'spielZug', gut: true }, { art: 'spielZug', gut: false }, { art: 'spielZug', gut: true, waffe: true }, { art: 'spielZug', gut: false, waffe: true }],
  spielFertig: [{ art: 'spielFertig', schnell: true }],
  endspurt: [{ art: 'endspurt' }],
  verlaengerung: [{ art: 'verlaengerung' }],
  ende: [
    { art: 'ende', ergebnis: { sieger: 'menschen', grund: 'entkommen' } }, { art: 'ende', ergebnis: { sieger: 'alien', grund: 'zeitUm' } }, { art: 'ende', ergebnis: { sieger: 'unentschieden', grund: 'geteilt' } },
    { art: 'ende', ergebnis: { sieger: null, grund: 'abgebrochen' } }, { art: 'ende', ergebnis: null },
  ],
};
export const VORFAELLE: readonly EreignisInhalt[] = Object.values(BEISPIELE).flat();
