import type { Woerterbuch } from '../woerterbuch';

/** Englische Texte, Bereich „eiland" — Gegenstück zu `de/eiland.ts`. */
export default {
  // Menü und Suche
  'eiland.fehler.suche': 'The search failed. Try again?',
  'eiland.fehler.sucheBeendet': 'The search has ended. Try again?',
  'eiland.fehler.tisch': 'The table could not be opened. Try again?',
  'eiland.spielerGerade.eins': '{n} player in Eiland right now',
  'eiland.spielerGerade.mehr': '{n} players in Eiland right now',
  'eiland.suche.titel': 'Finding an opponent',
  'eiland.suche.unter': 'Eiland · Online match',
  'eiland.suche.abbrechen': 'Cancel search',
  'eiland.abbrechen': 'Cancel',
  'eiland.menue.unter': '2 players · you move at the same time',
  'eiland.zurueckZurSpielseite': 'Back to all games',
  'eiland.menue.text':
    'Claim land, collect ornaments and beat the other player to it. You both move at the same time – and whoever wants the same field has to outbid the other.',
  'eiland.anleitung': 'How to play',
  'eiland.anleitung.titel': 'How to play Eiland',
  'eiland.anleitung.unter': 'Rules and ornaments',

  // Tisch wird aufgebaut
  'eiland.aufbau.titel': 'Setting up the table',
  'eiland.aufbau.besetzt': '{besetzt} of {plaetze} seats taken',
  'eiland.aufbau.verbindung': 'Connecting…',

  // Karte
  'eiland.zurueck': 'Back',
  'eiland.runde.aria': 'Round {n}',
  'eiland.zugSteht': 'Your move is in.',
  'eiland.gesetzt.eins': 'One tile placed',
  'eiland.gesetzt.mehr': '{n} tiles placed',
  'eiland.wartetAufGegner': 'Waiting for your opponent…',
  'eiland.offen.eins': 'One tile left',
  'eiland.offen.mehr': '{n} tiles left',
  'eiland.wirdGesendet': 'Sending…',
  'eiland.passen': 'Pass',
  'eiland.abgeben': 'Submit',
  'eiland.zuruecksetzen': 'Reset',

  // Felder für Vorlesegeräte
  'eiland.feld.wasser': 'Water',
  'eiland.feld.berg': 'Mountain',
  'eiland.feld.wiese': 'Meadow',
  'eiland.feld.fluss': 'River',
  'eiland.feld.frei': 'free',
  'eiland.feld.eigen': 'your territory',
  'eiland.feld.fremd': "opponent's territory",
  'eiland.feld.umkaempft': 'contested',
  'eiland.feld.befestigt': 'fortified',
  'eiland.feld.bruecke': 'with bridge',
  'eiland.feld.halbeBruecke': 'bridge half built',
  'eiland.feld.kacheln.eins': 'one tile placed',
  'eiland.feld.kacheln.mehr': '{n} tiles placed',
  'eiland.feld.stadt': 'town',
  'eiland.feld.brunnen': 'well',
  'eiland.feld.bauStadt': 'with collected town',
  'eiland.feld.bauBrunnen': 'with collected well',

  // Spielerstand und Abschluss
  'eiland.du': 'You',
  'eiland.ki': 'AI',
  'eiland.gegner': 'Opponent',
  'eiland.jeRunde': '{n} fields per round',
  'eiland.haeuser.eins': '{n} house',
  'eiland.haeuser.mehr': '{n} houses',
  'eiland.hatAbgegeben': 'has submitted',
  'eiland.unentschieden': 'Draw',
  'eiland.gewonnen': 'You won!',
  'eiland.verloren': 'You lost',
  'eiland.ergebnis': '{meine} to {seine} fields',

  // Regelblatt
  'eiland.regel.titel': 'Rules',
  'eiland.regel.start': 'Each player starts in their corner of the island. The corner is fortified and stays theirs for good.',
  'eiland.regel.runde':
    "Each round you get tiles: two, plus one for every ornament on your land, six at most. Place them on fields at your border and on your own land - several on the same field if you like. Tiles you don't place are lost.",
  'eiland.regel.grenze':
    'Water and mountains belong to no one. A free field costs one tile, a river field two - a bridge goes up there. If only a single tile counts on a river and it is yours, it stays there as half a bridge: as long as the field borders your land, one more tile is enough later on. If the other player already has half a bridge there, your single tile is lost.',
  'eiland.regel.kette':
    'You may also take a free field right behind your border if you place on the field in front of it in the same round. It only counts if you get the one in front. If two such tiles would take the field in front away from each other, neither counts. A move reaches no further than that.',
  'eiland.regel.gleichzeitig':
    "You place <b>at the same time</b>, without seeing the other's tiles. Whoever puts more on a free field takes it. On a tie it becomes <b>contested</b> - half and half, until one of you puts more than the other.",
  'eiland.regel.erobern':
    'Enemy land defends itself with one tile plus everything its owner placed on it this round. Whoever puts <b>more</b> conquers it - ornament included. A bridge has no defence of its own.',
  'eiland.regel.verstaerken':
    "Two tiles on one of your fields <b>fortify</b> it, as long as it isn't attacked this round. A free field is fortified at once if you put two on it and none of the other player's tiles count there. No one can conquer fortified land. Bridges can't be fortified.",
  'eiland.regel.ende':
    "Once neither of you can reach anything of the other's, the rest is shared out: each gets what only they can reach. The game also ends as soon as the win is certain.",
  'eiland.regel.ornamente.titel': 'Ornaments',
  'eiland.regel.ornamente':
    'Towns and wells are scattered across the island. Whoever takes the field one stands on gets one more tile per round from then on - until it is conquered. For every one taken, a new one appears.',
  'eiland.regel.ziel.titel': 'Goal',
  'eiland.regel.ziel': 'Whoever holds the most fields at the end wins.',
} satisfies Woerterbuch;
