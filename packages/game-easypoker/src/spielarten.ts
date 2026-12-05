/**
 * Die Spielarten von Easy Poker — drei Einsaetze (Robin, 28.11.2026;
 * `GameMeta.spielarten` in game-api). Die erste ist die Vorgabe.
 *
 * Bis zum 28.11.2026 standen dieselben drei Zahlenreihen als
 * `EINSATZ_VORGABEN` im Bildschirm (EasyPoker.tsx). Jetzt kommen sie von
 * hier: Ein Einsatz ist ein Regelsatz, und der gehoert dem Modul. Der
 * Bildschirm darf weiter einen eigenen Einsatz zusammenstellen (Einsatzblatt);
 * das ist dann eine Wahl des Spielers, keine Abschrift.
 *
 * Eine Spielart kostet BroJetons: Die Plattform zieht `startJetons` beim
 * Partiestart ein (`chipStackField` in der Meta). Darauf weist die Karte hin.
 */

import { type Spielart, spielartAus } from '@brauweg/game-api';

import { DEFAULT_REGELN } from './regeln.js';

const EINSAETZE = [
  ['locker', { startJetons: 200, kleinerBlind: 2, grosserBlind: 4 }],
  ['abend', { startJetons: 500, kleinerBlind: 5, grosserBlind: 10 }],
  ['hoch', { startJetons: 2_000, kleinerBlind: 20, grosserBlind: 40 }],
] as const;

/*
 * Modus mal Einsatz (Tom, 04.12.2026). Die Hold'em-Kennungen bleiben, wie sie
 * waren (`locker`, `abend`, `hoch`): Gespeicherte Quick-Play-Wahlen und
 * Bildnamen haengen an ihnen. Five Card Draw bekommt eine Vorsilbe. Je
 * Kombination eine eigene Spielart, weil die Mitspielersuche nach Spielart
 * topft — sonst saesse ein Hold'em-Spieler an einem Tisch mit fuenf Karten.
 * Die Lobby zeigt Modus und Einsatz als zwei Reihen und setzt die Kennung
 * daraus zusammen (`pokerArt` im Client).
 */
export const SPIELARTEN: readonly Spielart[] = [
  ...EINSAETZE.map(([id, e]) => spielartAus(id, DEFAULT_REGELN, { ...e, modus: 'holdem' as const })),
  ...EINSAETZE.map(([id, e]) => spielartAus(`fuenf-${id}`, DEFAULT_REGELN, { ...e, modus: 'fuenf' as const })),
  ...EINSAETZE.map(([id, e]) => spielartAus(`blackjack-${id}`, DEFAULT_REGELN, { ...e, modus: 'blackjack' as const })),
  ...EINSAETZE.map(([id, e]) => spielartAus(`ghost-${id}`, DEFAULT_REGELN, { ...e, modus: 'ghost' as const })),
  ...EINSAETZE.map(([id, e]) => spielartAus(`shuffle-${id}`, DEFAULT_REGELN, { ...e, modus: 'shuffle' as const })),
];
