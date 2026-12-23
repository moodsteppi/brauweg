import type { Woerterbuch } from '../woerterbuch';

/**
 * English texts, area "lernen" — counterpart of `de/lernen.ts`.
 *
 * Quoted words in the tips are button labels at the table: "Healthy"
 * (`doko.aktion.gesund`) and "Pass" (`skat.reiz.weg`).
 */
export default {
  // General
  'lernen.schliessen': 'Close',
  'lernen.weiter': 'Continue',
  'lernen.spaeter': 'Later',
  'lernen.anziehen': 'Put it on now',
  'lernen.tage.eins': '{n} day',
  'lernen.tage.mehr': '{n} days',
  'lernen.titel': 'Learn {spiel}',
  'lernen.meister': 'Learning master',
  'lernen.meister.ausruf': 'Learning master!',
  'lernen.meister.pinguin': 'Penguin as learning master',
  'lernen.fehler.tisch': 'The table could not be opened.',

  // Games: short name, topic in the learning club, text before the practice
  'lernen.spiel.doppelkopf': 'Doppelkopf',
  'lernen.spiel.doppelkopf.thema': 'Trumps, tricks and secret partners',
  'lernen.spiel.doppelkopf.uebung':
    'One round, three bots, and tips at the bottom. Once the round is scored, it counts towards your streak.',
  'lernen.spiel.skat': 'Skat',
  'lernen.spiel.skat.thema': 'Bidding and playing alone against two',
  'lernen.spiel.skat.uebung':
    'One game against two easy bots, without Kontra. Once it is scored, it counts towards your streak.',
  'lernen.spiel.bauernskat': 'Bauernskat',
  'lernen.spiel.bauernskat.thema': 'The open layout for two',
  'lernen.spiel.bauernskat.uebung': 'Play the last trick once more.',
  'lernen.spiel.easypoker': 'Poker',
  'lernen.spiel.easypoker.thema': 'Reading the board and comparing hands',
  'lernen.spiel.easypoker.uebung': 'Spot the strongest poker hand.',
  'lernen.spiel.tafelrunde': 'Tafelrunde',
  'lernen.spiel.tafelrunde.thema': 'Prepare, collect traits and let them fight',
  'lernen.spiel.tafelrunde.uebung':
    'One match against three easy bots, with more time to prepare. Once it is over, it counts towards your streak.',
  'lernen.spiel.wizard': 'Zauberer',
  'lernen.spiel.wizard.thema': 'Bid your tricks and hit them exactly',
  'lernen.spiel.wizard.uebung': 'Bid your tricks correctly.',
  'lernen.spiel.cambio': 'Cambio',
  'lernen.spiel.cambio.thema': 'Memorise cards, swap and call Cambio',
  'lernen.spiel.cambio.uebung': 'Call Cambio at the right moment.',
  'lernen.spiel.maumau': 'Mau-Mau',
  'lernen.spiel.maumau.thema': 'Match suit or rank, use the special cards',
  'lernen.spiel.maumau.uebung': 'Get rid of your last card.',
  'lernen.spiel.schwimmen': 'Schwimmen',
  'lernen.spiel.schwimmen.thema': 'Swap your way to 31 and stay afloat',
  'lernen.spiel.schwimmen.uebung': 'Keep your head above water.',
  'lernen.spiel.golf': 'Golf',
  'lernen.spiel.golf.thema': 'Aim, judge the power and sink the ball',
  'lernen.spiel.golf.uebung': 'Get the ball in the hole.',
  'lernen.spiel.kegeln': 'Bowling',
  'lernen.spiel.kegeln.thema': 'Swipe, strike and spare',
  'lernen.spiel.kegeln.uebung': 'Knock down all ten.',

  // Practice at the end of the path
  'lernen.uebung.runde.spielen': 'Play practice round',
  'lernen.uebung.runde.keinTisch': 'The practice round at the table is not available here.',
  'lernen.uebung.runde.starten': 'Start round',
  'lernen.uebung.partie.spielen': 'Play practice match',
  'lernen.uebung.partie.keinTisch': 'The practice match at the table is not available here.',
  'lernen.uebung.partie.starten': 'Start match',
  'lernen.uebung.quiz.spielen': 'Play final quiz',
  'lernen.uebung.quiz.keinTisch': 'The final quiz at the table is not available here.',
  'lernen.uebung.quiz.starten': 'Start round',

  // Learning club
  'lernen.club.titel': 'Learning club',
  'lernen.club.frage': 'Which game would you like to learn?',

  // Learning path
  'lernen.pfad.fehler': 'The learning path is not loading right now.',
  'lernen.pfad.laedt': 'Loading learning path…',
  'lernen.pfad.unter': 'One lesson a day keeps the flame burning',
  'lernen.pfad.wahl': 'Choose a game to learn',
  'lernen.pfad.start': 'Start',
  'lernen.pfad.geschafft': 'All lessons completed!',
  'lernen.pfad.station': 'Lesson {nr}: {titel}',
  'lernen.pfad.station.geschafft': 'Lesson {nr}: {titel}, completed',
  'lernen.pfad.station.gesperrt': 'Lesson {nr}: {titel}, still locked',
  'lernen.serie.label': 'Your streak',
  'lernen.serie.pille.eins': 'Streak: {n} day',
  'lernen.serie.pille.mehr': 'Streak: {n} days',
  'lernen.serie.punkte': '{n} of {ziel} days',
  'lernen.serie.heute': 'Your streak already counts for today. Feel free to keep learning.',
  'lernen.serie.verpasst': 'You missed yesterday. Play today and your weekly shield will save you.',
  'lernen.serie.offen': 'One more lesson today, or your flame goes out.',
  'lernen.serie.neu': 'Do your first lesson today and start your streak.',
  'lernen.schutz.frei': 'Weekly shield ready: one missed day will be covered.',
  'lernen.schutz.verbraucht': 'Weekly shield already used this week.',
  'lernen.belohnung.label': 'Reward',
  'lernen.belohnung.frei': 'Unlocked',
  'lernen.belohnung.nach.eins': 'After {n} day in a row',
  'lernen.belohnung.nach.mehr': 'After {n} days in a row',
  'lernen.belohnung.schrank': "The Mortarboard and Master's Robe are in your wardrobe.",
  'lernen.belohnung.nurSerie': "Mortarboard and Master's Robe for your penguin - only available through the streak.",

  // Lesson
  'lernen.lektion': 'Lesson',
  'lernen.lektion.fehler': 'The lesson is not loading right now.',
  'lernen.lektion.meldefehler': 'That did not work. Try again in a moment.',
  'lernen.lektion.schliessen': 'Close lesson',
  'lernen.lektion.fortschritt': 'Lesson progress',
  'lernen.lektion.nr': 'Lesson {nr} of {von}',
  'lernen.lektion.laedt': 'Loading lesson…',
  'lernen.lektion.bereit': 'Ready for the table?',
  'lernen.lektion.ende': 'End of the lesson',
  'lernen.lektion.geschafft': 'Lesson completed!',
  'lernen.lektion.wirdEingetragen': 'Saving…',
  'lernen.lektion.richtig': 'Correct!',
  'lernen.lektion.falsch': 'Not quite',
  'lernen.lektion.fast': 'Almost! One allowed card is still missing.',
  'lernen.lektion.antippen': 'Tap the cards',
  'lernen.lektion.pruefen': 'Check',
  'lernen.lektion.nochmal': 'Try again',
  'lernen.lektion.tischWirdGedeckt': 'Setting the table…',
  'lernen.lektion.naechste': 'Next lesson',
  'lernen.lektion.fertig': 'Done',
  'lernen.lektion.deineKarten': 'Your cards',
  'lernen.lektion.du': 'You',
  'lernen.lektion.fehlerfrei': 'Without a single mistake!',
  'lernen.lektion.fehlversuche.eins': '{n} wrong attempt',
  'lernen.lektion.fehlversuche.mehr': '{n} wrong attempts',

  // Result after the lesson
  'lernen.ergebnis.meister':
    "Seven days in a row - your penguin has earned the Mortarboard and Master's Robe. Both are now in your wardrobe.",
  'lernen.ergebnis.beginnt': 'Your streak begins. Come back tomorrow to keep the flame burning.',
  'lernen.ergebnis.serie.eins': '{n} day in a row - keep it up!',
  'lernen.ergebnis.serie.mehr': '{n} days in a row - keep it up!',
  'lernen.ergebnis.schonGespielt': 'You have already played today, the flame is burning.',
  'lernen.ergebnis.geschuetzt': 'Your weekly shield covered the missed day.',
  'lernen.ergebnis.noch.eins': '{n} more day until the learning master outfit.',
  'lernen.ergebnis.noch.mehr': '{n} more days until the learning master outfit.',

  // Tutorial
  'lernen.tutorial.fehler': 'The tutorial is not loading right now.',
  'lernen.tutorial.laedt': 'Loading tutorial…',
  'lernen.tutorial.schliessen': 'Close tutorial',
  'lernen.tutorial.leer': 'There is no lesson for this game yet.',
  'lernen.tutorial.geschafft': 'Tutorial completed!',
  'lernen.tutorial.durch.eins': '{n} lesson done. Now off to the table!',
  'lernen.tutorial.durch.mehr': 'All {n} lessons done. Now off to the table!',

  // Celebration
  'lernen.feier.satz':
    "Seven days in a row of learning Doppelkopf. Your penguin has earned the Mortarboard and Master's Robe - both are now in your wardrobe.",

  // Learning table (poker board, Bauernskat layout)
  'lernen.tisch.gemeinschaft': 'Community cards',
  'lernen.tisch.hand': 'Your hand',
  'lernen.tisch.gegenueber': 'Opponent',
  'lernen.tisch.auslage': 'Your layout',
  'lernen.tisch.verdeckt': 'Still face down',
  'lernen.tisch.stapel': 'Play pile {nr}',
  'lernen.tisch.stich': 'This trick',
  'lernen.tisch.offen': 'Both lower cards are now face up. You may both play them from the next trick on.',
  'lernen.tisch.gespielt': 'You have both played. Now only the two uncovered cards are turned over.',
  'lernen.tisch.andererStapel': 'Try another pile',
  'lernen.tisch.aufdecken': 'Turn over the free cards',

  // Tips at the Doppelkopf practice table
  'lernen.tipp.doko.gesund': 'Do you have a normal hand? Then just say <b>“Healthy”</b>.',
  'lernen.tipp.doko.re': 'You hold a queen of clubs: you play Re.',
  'lernen.tipp.doko.kontra': 'No queen of clubs: you play Kontra.',
  'lernen.tipp.doko.warten': 'The others are playing. Watch who plays which card.',
  'lernen.tipp.doko.ausspielen': '<b>You lead.</b> A non-trump ace often wins the trick.',
  'lernen.tipp.doko.bedienen': '<b>Follow suit!</b> Only the bright cards are allowed.',
  'lernen.tipp.doko.alleErlaubt': 'All cards are allowed. If you are out of the suit, you may <b>play a trump</b>.',

  // Tips at the Skat practice table
  'lernen.tipp.skat.andereReizen': 'The others are bidding. The highest bidder plays alone.',
  'lernen.tipp.skat.reizen':
    'Your best suit game is worth <b>{wert}</b> — do not bid higher for a suit game. If you have hardly any jacks and trumps, choose <b>“Pass”</b> instead.',
  'lernen.tipp.skat.skat': 'You play alone! <b>Pick up the skat</b> — two more cards to choose from.',
  'lernen.tipp.skat.druecken':
    'Tap <b>two cards</b> you do not need. The cards you discard count for you at the end.',
  'lernen.tipp.skat.ansage':
    'Announce the suit you hold the <b>most cards</b> of — together with your jacks, they are your trumps.',
  'lernen.tipp.skat.ramsch':
    '<b>Ramsch:</b> everyone plays for themselves, and whoever has the most card points loses. Throw away aces and tens when you do not have to follow suit.',
  'lernen.tipp.skat.wartenAllein': 'You play alone against both of them. Watch which trumps are still played.',
  'lernen.tipp.skat.wartenPartner': 'The two of you play against the declarer. Watch what your partner plays.',
  'lernen.tipp.skat.ausspielenAllein': '<b>You lead.</b> Play a trump so your opponents have to give up theirs.',
  'lernen.tipp.skat.ausspielenPartner': '<b>You lead.</b> An ace in a non-trump suit often wins the trick.',
  'lernen.tipp.skat.bedienen': '<b>Follow suit:</b> only the bright cards are allowed.',
  'lernen.tipp.skat.freiAllein': 'You may play any card. If you do not have to follow suit, any trump beats the suit led.',
  'lernen.tipp.skat.freiPartner': 'You may play any card. If your partner is winning the trick, add card points to it.',
} satisfies Woerterbuch;
