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

export interface PokerModusAnzeige {
  readonly id: string;
  readonly name: string;
  readonly text: string;
  /** Vorsilbe der Spielart-Kennung; leer bei Hold'em. Ohne Wert: noch nicht spielbar. */
  readonly vorsilbe?: string;
}

export const POKER_MODI_ANZEIGE: readonly PokerModusAnzeige[] = [
  {
    id: 'holdem',
    name: "Texas Hold'em",
    text: 'Zwei eigene Karten, fünf offene in der Mitte. Die beste Fünferhand gewinnt.',
    vorsilbe: '',
  },
  {
    id: 'fuenf',
    name: '5 Karten',
    text: 'Fünf eigene Karten, einmal bis zu drei tauschen. Kein Brett, nur deine Hand.',
    vorsilbe: 'fuenf-',
  },
  {
    id: 'ghost',
    // In der App „Geisterbro“ (Tom, 05.12.2026); die Kennung bleibt `ghost`.
    name: 'Geisterbro',
    text: "Hold'em mit einem Geist. Wer die Hand gewinnt, muss noch den Geist schlagen — sonst bleibt der Pot für die nächste Hand liegen.",
    vorsilbe: 'ghost-',
  },
  {
    id: 'blackjack',
    name: 'Blackjack-Poker',
    text: "Hold'em, und deine zwei Karten zählen auf 21. Nach dem Flop ziehen alle verdeckt nach. Halber Topf für die beste Pokerhand, halber für den besten Blackjack.",
    vorsilbe: 'blackjack-',
  },
  {
    // Früher als „EX-Poker“ angekündigt (Tom, 05.12.2026: jetzt Shuffle-Poker).
    id: 'shuffle',
    name: 'Shuffle-Poker',
    text: "Sieh dir deine zwei Karten an — dann werden alle Handkarten gemischt und neu verteilt. Erst danach wird gesetzt, ab da ist es Hold'em.",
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
