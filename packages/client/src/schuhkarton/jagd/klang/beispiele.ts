/**
 * Zu jedem Ereignis des Kerns Beispiele in allen Spielarten, die anders klingen können. Nur für die Prüfungen.
 *
 * Die Tafel ist nach dem Typ des Kerns gebaut: Kommt dort ein Ereignis oder ein Feld dazu, fehlt es hier und die
 * Typprüfung bricht. So prüfen die Tests immer die Form, die der Server wirklich schickt.
 */
import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { EreignisInhalt } from '@brauweg/schuhkarton-kern/jagd/typen';

const o = { x: 3, y: 0, z: 4 } as const;
const BEISPIELE: { readonly [A in EreignisInhalt['art']]: readonly Extract<EreignisInhalt, { art: A }>[] } = {
  griffAnlauf: [{ art: 'griffAnlauf', dauer: 0.45, ...o }, { art: 'griffAnlauf', dauer: 0.9, ...o }],
  fehlgriff: [{ art: 'fehlgriff', ...o }],
  gegriffen: [{ art: 'gegriffen', mensch: 0, ...o }],
  entwischt: (['gezappelt', 'losgelassen'] as const).map((grund) => ({ art: 'entwischt', mensch: 0, grund, ...o })),
  imGlas: [{ art: 'imGlas', mensch: 0, glas: 0, faenge: 1 }],
  befreit: [{ art: 'befreit', mensch: 0, glas: 1, von: [1] }],
  geklopft: [{ art: 'geklopft', ...o }],
  sprung: [{ art: 'sprung', mensch: 0, ...o }],
  landung: [{ art: 'landung', mensch: 0, hoehe: 1, ...o }],
  durchgang: DURCHGAENGE.map(({ nr }) => ({ art: 'durchgang', mensch: 0, durchgang: nr, rueck: false, ...o })),
  ausgangOffen: [{ art: 'ausgangOffen', durchgang: 3, ...o }],
  geraeusch: (['schritte', 'knarren', 'poltern', 'ruetteln'] as const).map((quelle) => ({ art: 'geraeusch', quelle, x: 3, z: 4 })),
  entkommen: [{ art: 'entkommen', mensch: 0 }],
  alienRuf: (['kessel', 'fliege', 'suppe', 'kabel', 'socken'] as const).map((spiel) => ({ art: 'alienRuf', spiel })),
  alienGeht: [{ art: 'alienGeht' }],
  alienKommt: [{ art: 'alienKommt' }],
  alienDa: [{ art: 'alienDa' }],
  spielZug: [{ art: 'spielZug', gut: true }, { art: 'spielZug', gut: false }],
  spielFertig: [{ art: 'spielFertig', schnell: true }],
  endspurt: [{ art: 'endspurt' }],
  ende: [
    { art: 'ende', ergebnis: { sieger: 'menschen', grund: 'entkommen' } }, { art: 'ende', ergebnis: { sieger: 'alien', grund: 'zeitUm' } },
    { art: 'ende', ergebnis: { sieger: null, grund: 'abgebrochen' } }, { art: 'ende', ergebnis: null },
  ],
};
export const VORFAELLE: readonly EreignisInhalt[] = Object.values(BEISPIELE).flat();
