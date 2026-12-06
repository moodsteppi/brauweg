/**
 * Die Spielarten von Eiland — seit dem 06.12.2026 nur noch die offene Karte.
 *
 * Bis dahin gab es daneben den Nebel (Robin, 28.11.2026). Er ist gestrichen
 * (docs/EILAND-UEBERARBEITUNG-2026-12-06.md, E1): Seit die Karte frei
 * gewuerfelt und auf Fairness geprueft wird, soll man sie auch sehen.
 *
 * Die Liste bleibt trotzdem, mit einem Eintrag: Die Plattform fuehrt je
 * Spielart einen Topf in der Suche und zeigt die Spielart am Tisch, und ein
 * Spiel, das seine einzige Spielart nicht mehr nennt, fiele dort in den Topf
 * ohne Spielart — getrennt von jeder App, die noch `klar` schickt.
 */

import { type Spielart, spielartAus } from '@brauweg/game-api';

import { DEFAULT_REGELN } from './regeln.js';

export const SPIELARTEN: readonly Spielart[] = [spielartAus('klar', DEFAULT_REGELN)];
