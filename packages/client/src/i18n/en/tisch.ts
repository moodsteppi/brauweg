import type { Woerterbuch } from '../woerterbuch';

/**
 * Englische Texte, Bereich „tisch" — Gegenstück zu `de/tisch.ts`.
 *
 * Die Spielarten des Doppelkopfs behalten ihren deutschen Namen (Hochzeit,
 * Armut, Kreuz-Solo, Damensolo …) und bekommen eine kurze englische
 * Erklärung in Klammern. Grund: Wer mit Deutschen spielt oder deutsche
 * Regeln liest, begegnet genau diesen Wörtern; eine Eigenübersetzung
 * („Marriage", „Poverty") wäre am Tisch ein zweiter Name für dieselbe Sache.
 */
export default {
  'phase.vorbehalt': 'Reservations',
  'phase.armutExchange': 'Armut',
  'phase.playing': 'Tricks',
  'phase.finished': 'Scored',
  'phase.redeal': 'Redeal',
  // Zauberer
  'phase.trump': 'Choosing trump',
  'phase.bidding': 'Bidding',

  'spielart.normal': 'Normal game',
  'spielart.hochzeit': 'Hochzeit (marriage)',
  'spielart.armut': 'Armut (poverty)',
  'spielart.solo.suitC': 'Kreuz-Solo (clubs are trump)',
  'spielart.solo.suitS': 'Pik-Solo (spades are trump)',
  'spielart.solo.suitH': 'Herz-Solo (hearts are trump)',
  'spielart.solo.suitD': 'Karo-Solo (diamonds are trump)',
  'spielart.solo.queens': 'Damensolo (only queens are trump)',
  'spielart.solo.jacks': 'Bubensolo (only jacks are trump)',
  'spielart.solo.fleshless': 'Fleischlos (no trumps)',

  'tisch.verbindung.stellt': 'Reconnecting…',
  'tisch.verbindung.keine': 'No connection',
  'tisch.verbindung.verbinde': 'Connecting…',
  'tisch.verbindung.neu': 'Reconnect',
  'tisch.verbindung.aufbau': 'Setting up the table',
  'tisch.pause.pausierenFehler': 'Pausing failed. Please try again.',
  'tisch.pause.fortsetzenFehler': 'Resuming failed. Please try again.',
  'tisch.laedt': 'Loading table…',
  'tisch.zurueck': 'Back',
  'tisch.schliessen': 'Close',
  'tisch.regelnAnsehen': 'View table rules',
  'tisch.bot': 'Bot',
  'tisch.botNummer': 'Bot {nummer}',
  'tisch.frei': 'open',
  'tisch.ausgestiegen': 'left',
  'tisch.stichzahl': '{anzahl} tricks won',
  /** Punktestand am Namensschild des neuen Kartentischs (kartentisch/). */
  'tisch.punkteKurz': '{punkte} pts',
  'tisch.amZug': 'to play',
  'tisch.vorgemerkt': 'Queued',
  'tisch.sticht': 'Trump',
  'tisch.gast': 'A guest is playing - this game does not count for the leaderboard.',

  'tisch.letzterStich': 'Last trick',
  'tisch.letzterStich.an': 'Won by {name}.',

  'tisch.regeln.knopf': 'Rules',
  'tisch.regeln.verstanden': 'Got it',
  'tisch.regeln.titel': 'Rules at this table',
  'tisch.regeln.fehler': 'The rules could not be loaded.',
  'tisch.regeln.keine': 'No special rules. The basic game applies.',
  'tisch.regeln.an': '{an} of {gesamt} rules on.',

  'tisch.botStaerke': 'Bot strength',
  'tisch.botStaerke.hinweis': 'Applies to all bots at this table.',
  'tisch.botStufe.anfaenger': 'Beginner',
  'tisch.botStufe.standard': 'Standard',
  'tisch.botStufe.experte': 'Expert',
  'tisch.botStufe.genie': 'Genius',
  'tisch.botStufe.standard.text':
    'Solid club player: plays aces early, holds on to trumps, feeds points to the partner. Never announces.',
  'tisch.botStufe.experte.text':
    'Keeps track of what has been played, draws trumps with a strong hand and calls Re or Kontra when the hand is good enough.',
  'tisch.botStufe.genie.text':
    'Simulates many possible card distributions before every move and plays the card with the best result. Announces and plays solos when the numbers say so. Very strong.',
  'tisch.botStufe.skat.standard.text':
    'Thinks briefly: draws a few possible card distributions and plays the best card for them. Bids, discards and plays Grand and Null, too.',
  'tisch.botStufe.skat.experte.text':
    'Thinks more thoroughly, with more card distributions. Says Kontra and Re when the numbers back it.',
  'tisch.botStufe.skat.genie.text':
    'Simulates many possible card distributions before every move, and every game type including hand games when bidding. Very strong.',
  'tisch.botStufe.wizard.standard.text':
    'Plays the round through a few times with possible card distributions before bidding and playing.',
  'tisch.botStufe.wizard.experte.text':
    'Plays the round through more often before every bid and every card.',
  'tisch.botStufe.wizard.genie.text':
    'Plays the round through many times before every bid and card and picks what scores best on average. Very strong.',
  'tisch.botStufe.cambio.standard.text':
    'Remembers the discard pile and estimates hidden cards from it. Calls Cambio by feel.',
  'tisch.botStufe.cambio.experte.text':
    'Remembers everything and does a quick check whether calling pays off.',
  'tisch.botStufe.cambio.genie.text':
    'Remembers everything and only calls when the call succeeds in almost every simulated case.',

  'tisch.warten.titel': 'Waiting for players',
  'tisch.warten.voll': 'All seats taken, starting shortly…',
  'tisch.warten.nochEiner': 'One more player · {runden} rounds',
  'tisch.warten.nochMehr': '{anzahl} more players · {runden} rounds',
  'tisch.warten.botSetzen': '+ Bot',
  'tisch.warten.botSetztSich': 'Bot is sitting down…',
  'tisch.warten.botEntfernen': 'remove',
  'tisch.warten.botStehtAuf': 'Bot is leaving…',
  'tisch.warten.hinweisOeffentlich':
    'Others will find the table in the lobby - or fill open seats with bots. The game starts as soon as every seat is taken.',
  'tisch.warten.hinweisPrivat':
    'The host lets in whoever wants to join - open seats can also be filled with bots. The game starts as soon as every seat is taken.',

  'tisch.ende.titel': 'Game over',
  'tisch.ende.runden': '{runden} rounds played.',
  'tisch.ende.eineRunde': 'One round played.',
  'tisch.ende.ausgestiegen': 'A player has left, so the game ends here.',
  'tisch.ende.selbstAusgestiegen': 'You count as having left, so the game ends here.',
  'tisch.ende.vorzeitig': 'The game was ended early.',
  'tisch.vorbei.partie': 'This game is over',
  'tisch.vorbei.tisch': 'This table is closed',
  'tisch.ende.platz': 'Place {platz}',
  'tisch.ende.trophaeen': 'Trophies',
  'tisch.ende.gewertet': 'Trophies have been credited. Your total is in your profile.',
  'tisch.ende.ungewertet': 'No trophies: this game does not count for the leaderboard.',
  'tisch.ende.zurLobby': 'Back to the lobby',

  'tisch.zuruf': 'Shout',
  'tisch.zuruf.gesperrt': 'Locked shouts are available in the shop.',
  // Wie auf dem Bildschirm: `spind.titel` und `kisten.spind.zurufe`.
  'tisch.zuruf.spind': 'Get more shouts for coins in your profile: open the “Locker” and tap “Table emotes”.',
  'tisch.zuruf.zu': 'More shouts are not unlocked yet.',

  'tisch.anfragen': 'Join requests',
  'tisch.anfragen.titel': 'Want to join',
  'tisch.anfragen.zusagen': 'Accept',
  'tisch.anfragen.ablehnen': 'Decline',
  'tisch.anfragen.fehler': 'That did not work.',
  'tisch.anfrage.gesendet': 'Request sent',
  'tisch.anfrage.leiderNicht': 'Not this time',
  'tisch.anfrage.privat': '{spiel} · private table',
  'tisch.anfrage.zurueckziehen': 'Withdraw request',
  'tisch.anfrage.warte': 'Waiting for approval',
  'tisch.anfrage.abgelehnt': 'Declined',
  'tisch.anfrage.gastgeber': 'The host',
  'tisch.anfrage.abgelehntText': '{wer} declined - or the table has filled up in the meantime.',
  'tisch.anfrage.warteText': '{wer} has to let you in. As soon as they accept, you go to the table.',
  'tisch.einladen.knopf': 'Invite a friend',
  'tisch.einladen.titel': 'Invite a friend',
  'tisch.einladen.hinweis': 'Your friend gets a notification on their phone and can take a seat right away.',
  'tisch.einladen.leer': 'No friends yet. Add players from their profile.',
  'tisch.einladen.einladen': 'Invite',
  'tisch.einladen.laeuft': 'Inviting…',
  'tisch.einladen.benachrichtigt': 'has been notified',
  'tisch.einladen.nichtErreichbar': 'not reachable (no app)',
  'tisch.einladen.fehler': 'That did not work',
  'tisch.einladen.schliessen': 'Done',
  'tisch.vertreten.knopf': 'Bot takes over',
  'tisch.vertreten.an': 'Bot is playing for you',

  // Austeilen (DealCeremony.tsx)
  'tisch.geben.mischen.eins': 'Collecting · Shuffling · {n} card',
  'tisch.geben.mischen.mehr': 'Collecting · Shuffling · {n} cards',
  'tisch.geben.austeilen': 'Dealing…',

  // Mehrere Spiele mit eigenem Tisch (Schwimmen, DreckBro, Bro Bluff, Kegeln, Würfelglanz, Kart, BroLegends)
  'tisch.online.du': 'You',
  'tisch.online.spieler': 'Player {n}',
  'tisch.online.tischcode': 'Table code',
  'tisch.online.beitreten': 'Join',
  'tisch.online.spielerzahl': 'Number of players',
  'tisch.online.fehlerOeffnen': 'Could not open the table. Please try again.',
  'tisch.online.verbinde': 'Connecting to the table…',
  'tisch.online.zurSpielauswahl': 'Back to all games',
  'tisch.online.sammelt': 'Players are gathering',
  'tisch.online.freierPlatz': 'Empty seat',
  'tisch.online.entfernen': 'Remove',
  'tisch.online.mitBot': 'Add bot',
  'tisch.online.botRein': 'Add bot',
  'tisch.online.da': 'here',
  'tisch.online.starten': 'Start with who’s here',
  'tisch.online.verlassen': 'Leave table',
  'tisch.online.nichtDabei': 'You don’t have a seat at this table.',
  'tisch.online.tischFuer': 'Open table for {n}',
} satisfies Woerterbuch;
