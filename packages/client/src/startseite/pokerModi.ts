/**
 * Poker-Modi in der Lobby (Tom, 04.12.2026).
 *
 * Das Modul fuehrt je Modus und Einsatz eine eigene Spielart
 * (packages/game-easypoker/src/spielarten.ts): `locker`, `abend`, `hoch` sind
 * Hold'em, `fuenf-…` ist Five Card Draw. Die Lobby zeigt das als zwei Reihen —
 * Modus und Einsatz — und setzt die Kennung hier wieder zusammen. Eine Regel
 * steht hier nicht: Welche Kennungen es gibt, sagt die Liste vom Server; was
 * dort fehlt, ist auch hier nicht waehlbar.
 *
 * `bald` sind Modi, die Tom angekuendigt hat und die noch kein Modul haben
 * Seit dem 05.12.2026 sind alle angekuendigten spielbar: Blackjack-Poker,
 * Geisterbro (Ghost Hold'em) und Shuffle-Poker (vorher „EX-Poker“). Sie stehen sichtbar, aber
 * gesperrt da, damit die Auswahl schon so aussieht, wie sie werden soll.
 */

import { t } from '../i18n';

export interface PokerModusAnzeige {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  /** Vorsilbe der Spielart-Kennung; leer bei Hold'em. Ohne Wert: noch nicht spielbar. */
  readonly vorsilbe?: string;
}

/** Name und Text als Getter: Beim Laden gelesen, bliebe die Sprache vom App-Start stehen. */
export const POKER_MODI_ANZEIGE: readonly PokerModusAnzeige[] = [
  {
    id: 'holdem',
    get name() { return t('sg.poker.holdem.name'); },
    get text() { return t('sg.poker.holdem.text'); },
    vorsilbe: '',
  },
  {
    id: 'fuenf',
    get name() { return t('sg.poker.fuenf.name'); },
    get text() { return t('sg.poker.fuenf.text'); },
    vorsilbe: 'fuenf-',
  },
  {
    id: 'ghost',
    // In der App „Geisterbro“ (Tom, 05.12.2026); die Kennung bleibt `ghost`.
    get name() { return t('sg.poker.ghost.name'); },
    get text() { return t('sg.poker.ghost.text'); },
    vorsilbe: 'ghost-',
  },
  {
    id: 'blackjack',
    get name() { return t('sg.poker.blackjack.name'); },
    get text() { return t('sg.poker.blackjack.text'); },
    vorsilbe: 'blackjack-',
  },
  {
    // Früher als „EX-Poker“ angekündigt (Tom, 05.12.2026: jetzt Shuffle-Poker).
    id: 'shuffle',
    get name() { return t('sg.poker.shuffle.name'); },
    get text() { return t('sg.poker.shuffle.text'); },
    vorsilbe: 'shuffle-',
  },
];

export const POKER_EINSAETZE = ['locker', 'abend', 'hoch'] as const;
export type PokerEinsatz = (typeof POKER_EINSAETZE)[number];

/** Modus und Einsatz aus einer Spielart-Kennung. Unbekanntes faellt auf Hold'em/Locker. */
export function zerlegePokerArt(id: string | undefined): { modus: string; einsatz: PokerEinsatz } {
  const modus = POKER_MODI_ANZEIGE.find((m) => m.vorsilbe && id?.startsWith(m.vorsilbe))?.id ?? 'holdem';
  const vorsilbe = POKER_MODI_ANZEIGE.find((m) => m.id === modus)?.vorsilbe ?? '';
  const rest = id?.slice(vorsilbe.length);
  const einsatz = POKER_EINSAETZE.find((e) => e === rest) ?? 'locker';
  return { modus, einsatz };
}

export function pokerArt(modus: string, einsatz: PokerEinsatz): string {
  return `${POKER_MODI_ANZEIGE.find((m) => m.id === modus)?.vorsilbe ?? ''}${einsatz}`;
}
