import type { Phase, Tag, WunschArt } from '@brauweg/schuhkarton-kern/typen';

import { aktiveSprache } from '../i18n';
import type { Grund } from './netz';

/** Alle Texte des Spiels gehen hier durch, damit keine Sprache vergessen wird. */
export const wort = (de: string, en: string): string => (aktiveSprache() === 'de' ? de : en);

export function phasenName(phase: Phase, tag: Tag): string {
  switch (phase) {
    case 'tag': return wort(`Tag ${tag}`, `Day ${tag}`);
    case 'nacht': return wort(`Nacht ${tag}`, `Night ${tag}`);
    case 'tischflucht': return wort('Tischflucht', 'Table escape');
    case 'ende': return wort('Ende', 'The end');
  }
}

const WUNSCH: Record<WunschArt, [string, string]> = {
  weich: ['Etwas Weiches', 'Something soft'],
  spielen: ['Etwas zum Spielen', 'Something to play with'],
  warm: ['Etwas Warmes', 'Something warm'],
  geraeusch: ['Etwas, das Geräusche macht', 'Something noisy'],
  sitzen: ['Etwas zum Sitzen', 'Something to sit on'],
  staerkung: ['Etwas zur Stärkung', 'Something nourishing'],
  schoen: ['Etwas Schönes', 'Something pretty'],
};
export const wunschName = (w: WunschArt): string => wort(...WUNSCH[w]);

export function grundText(g: Grund): string {
  switch (g) {
    case 'version': return wort('Es gibt eine neue Fassung. Bitte lade die Seite neu.', 'There is a new version. Please reload the page.');
    case 'raumFehlt': return wort('Diesen Raum gibt es nicht. Stimmt der Code?', 'This room does not exist. Is the code right?');
    case 'voll': return wort('Der Raum ist schon voll.', 'The room is already full.');
    case 'laeuftSchon': return wort('Dort läuft gerade eine Runde. Versuch es danach noch einmal.', 'A round is in progress. Try again afterwards.');
    case 'platzWeg': return wort('Dein Platz ist nicht mehr da.', 'Your seat is gone.');
    case 'besetzt': return wort('Gerade sind alle Räume belegt. Versuch es gleich noch einmal.', 'All rooms are taken right now. Try again in a moment.');
    case 'ungueltig': return wort('Das hat nicht geklappt.', 'That did not work.');
    case 'geschlossen': return wort('Der Raum wurde geschlossen.', 'The room was closed.');
    case 'nurGastgeber': return wort('Das kann nur, wer den Raum aufgemacht hat.', 'Only the host can do that.');
    case 'zuVieleLeute': return wort('Dafür sind schon zu viele im Raum.', 'There are already too many people in the room.');
    case 'unerreichbar': return wort('Schuhkarton ist hier gerade nicht erreichbar.', 'Shoebox cannot be reached here right now.');
    case 'ersetzt': return wort('Du spielst in einem anderen Fenster weiter.', 'You are playing on in another window.');
  }
}
