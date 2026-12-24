/**
 * Zu jedem Ereignis des Kerns Beispiele in allen Spielarten, die anders klingen können. Nur für die Prüfungen.
 *
 * Die Tafel ist nach dem Typ des Kerns gebaut: Kommt dort ein Ereignis oder ein Feld dazu, fehlt es hier und die
 * Typprüfung bricht. So prüfen die Tests immer die Form, die der Server wirklich schickt.
 */
import type { EreignisInhalt } from '@brauweg/schuhkarton-kern/jagd/typen';

const o = { x: 3, y: 0, z: 4 } as const;
const BEISPIELE: { readonly [A in EreignisInhalt['art']]: readonly Extract<EreignisInhalt, { art: A }>[] } = {
  nachschubAngekuendigt: (['klappe', 'zug', 'automat', 'tasche'] as const).map((weg) => ({ art: 'nachschubAngekuendigt', weg, ...o })),
  nachschubDa: (['klappe', 'zug', 'automat', 'tasche'] as const).map((weg) => ({ art: 'nachschubDa', weg, ...o })),
  teilGenommen: (['knopf', 'brett'] as const).map((teil) => ({ art: 'teilGenommen', mensch: 0, teil, ...o })),
  teilAbgelegt: [{ art: 'teilAbgelegt', teil: 'brett', ...o }],
  baustelle: [{ art: 'baustelle', id: 7, bauwerk: 'leiter', ...o }],
  teilEingelegt: [{ art: 'teilEingelegt', id: 7, mensch: 0, teil: 'brett', ...o }],
  bauwerkFertig: [{ art: 'bauwerkFertig', id: 7, bauwerk: 'leiter', ...o }],
  bauwerkBenutzt: [{ art: 'bauwerkBenutzt', id: 7, mensch: 0, ...o }],
  bauwerkWackelt: [{ art: 'bauwerkWackelt', id: 7, ...o }],
  bauwerkAbgerissen: [{ art: 'bauwerkAbgerissen', id: 7, bauwerk: 'leiter', ...o }],
  griffAnlauf: [{ art: 'griffAnlauf', dauer: 0.45, ...o }, { art: 'griffAnlauf', dauer: 0.9, ...o }],
  fehlgriff: [{ art: 'fehlgriff', ...o }],
  gegriffen: [{ art: 'gegriffen', mensch: 0, ...o }],
  entwischt: (['gezappelt', 'geblendet', 'losgelassen'] as const).map((grund) => ({ art: 'entwischt', mensch: 0, grund, ...o })),
  imGlas: [{ art: 'imGlas', mensch: 0, glas: 0, faenge: 1 }],
  befreit: [{ art: 'befreit', mensch: 0, glas: 1, von: [1] }],
  endgueltig: [{ art: 'endgueltig', mensch: 0 }],
  geklopft: [{ art: 'geklopft', ...o }],
  schuettelnAngekuendigt: [{ art: 'schuettelnAngekuendigt' }],
  geschuettelt: [{ art: 'geschuettelt' }],
  geblendet: [{ art: 'geblendet', ...o }],
  sprung: [{ art: 'sprung', mensch: 0, ...o }],
  landung: [{ art: 'landung', mensch: 0, hoehe: 1, ...o }],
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
export const BAUWERKE = ['leiter', 'hakenseil', 'sprungfeder', 'rampe', 'ballonkorb', 'blinklampe', 'pappdach'] as const;
