import type { Woerterbuch } from '../woerterbuch';

/** Englische Texte, Bereich „cambio": der Cambio-Tisch. Gegenstück zu `de/cambio.ts`. */
export default {
  'cambio.siegel.peekOwn': 'Near sight',
  'cambio.siegel.peekOther': 'Far sight',
  'cambio.siegel.blindSwap': 'Blind trade',
  'cambio.siegel.lookAndSwap': 'Mirror trade',

  'cambio.merken.start': 'Memorize your first two cards',
  'cambio.merken.warten': 'Players are memorizing their cards',
  'cambio.merken.blick': 'Private peek',

  'cambio.verbinde': 'Connecting to the table…',
  'cambio.neueRunde': 'New round…',
  'cambio.zurueck': 'Back',
  'cambio.runde': 'Round {nr} / {von}',

  'cambio.stapel.verdeckt.eins': 'Draw pile, {n} card',
  'cambio.stapel.verdeckt.mehr': 'Draw pile, {n} cards',
  'cambio.stapel.ziehen': 'Draw',
  'cambio.stapel.offen': 'Discard pile',
  'cambio.gezogen': 'Drawn',
  'cambio.platz.verdeckt': 'Face-down slot {nr}',

  'cambio.ruf.offen.eins': '{name} called - one turn left',
  'cambio.ruf.offen.mehr': '{name} called - {n} turns left',
  'cambio.tag.fertig': 'done',

  'cambio.punkte.eins': '{n} point',
  'cambio.punkte.mehr': '{n} points',

  'cambio.phase.aufgedeckt': 'Revealed',
  'cambio.phase.duAmZug': 'Your turn',
  'cambio.phase.andereAmZug': "Another player's turn",
  'cambio.phase.turn': 'Draw, take or call Cambio',
  'cambio.phase.decide': 'Swap or discard',

  'cambio.aktion.peekOwn': 'Look at one of your cards',
  'cambio.aktion.peekOther': "Look at another player's card",
  'cambio.aktion.blindSwap': 'Swap two cards blind',
  'cambio.aktion.lookAndSwap.entscheiden': 'Mirror swap into the matching slot or pass',

  'cambio.wahl.offen': 'Take {karte} from the discard pile',
  'cambio.wahl.platzVon': '{name} · slot {nr}',
  'cambio.wahl.nehmen': 'Take face-up',
  'cambio.wahl.eintauschen': 'Keep card',
  'cambio.wahl.peekOwn': 'Discard & peek',
  'cambio.wahl.peekOther': 'Discard & spy',
  'cambio.wahl.blindSwap': 'Discard & trade blind',
  'cambio.wahl.lookAndSwap': 'Discard & mirror',
  'cambio.wahl.kartenwahl': 'Choose card',
  'cambio.wahl.ersetzen': 'Which slot will you replace?',
  'cambio.wahl.neu': 'Put {karte} in the slot you choose.',
  'cambio.wahl.erste': 'Choose the first card.',
  'cambio.wahl.zweite': 'Selected {platz}. Tap the second card to trade.',
  'cambio.wahl.eigene': 'Your cards',
  'cambio.wahl.tisch': 'Choose on table',

  'cambio.knopf.rufen': 'Call Cambio',
  'cambio.knopf.abwerfen': 'Discard',
  'cambio.knopf.nichtTauschen': "Don't swap",


  'cambio.zurufe.titel': 'Emotes',
  'cambio.zurufe.text': 'More emotes are in the shop.',
  'cambio.allesKlar': 'Got it',

  'cambio.blatt.rufGut': '{name} called Cambio and was ahead: zero points.',
  'cambio.blatt.rufSchlecht': '{name} called Cambio and missed: penalty points.',
  'cambio.blatt.statt': '(instead of {n})',
  'cambio.blatt.gesamt': 'Overall',
  'cambio.blatt.wenigIstGut': 'Low is good. Whoever has the fewest points at the end wins.',
  'cambio.weiter': 'Continue',
} satisfies Woerterbuch;
