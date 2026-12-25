import type { Woerterbuch } from '../woerterbuch';

/**
 * Englische Texte, Bereich „dreckbro" — Gegenstück zu `de/dreckbro.ts`.
 */
export default {
  'dreckbro.platz': 'Seat {n}',
  'dreckbro.weg': '{name} (left)',
  'dreckbro.ende.zuggrenze': 'The game ends after {n} turns. Dirt levels decide the open places.',
  'dreckbro.ende.plaetze': 'All places are decided.',
  'dreckbro.ende.unentschieden': 'Draw',
  'dreckbro.ende.du': 'You are the DreckBro!',
  'dreckbro.ende.andere': '{name} is the DreckBro',
  'dreckbro.kopf': '{n} players · Get penguins dirty',
  'dreckbro.regeln': 'DreckBro – Rules',
  'dreckbro.unterbrochen': 'Connection lost - reconnecting…',
  'dreckbro.platzierungen': 'Rankings',
  'dreckbro.platzZeile': 'Place {n} · {name}',
} satisfies Woerterbuch;
