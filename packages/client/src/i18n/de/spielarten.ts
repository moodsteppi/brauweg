import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „spielarten": Name und Satz jeder Spielart
 * (`spielart.<spiel>.<kennung>.name/.text`, die Kennungen kommen aus
 * `GameMeta.spielarten` im Modul) und die Knöpfe des Spieleinstiegs
 * (`einstieg.*`, screens/Lobby.tsx und minispiele/spielarten/).
 *
 * `<spiel>` ist die Spielkennung des Servers (wizard, easypoker), nicht der
 * Name in der Oberfläche — der Schlüssel entsteht aus dem, was der Server
 * liefert. Weil er zusammengesetzt ist, sieht ihn die Schlüsselprobe nicht;
 * dafür prüft der Server je Modul, dass jede Spielart hier steht
 * (server/test/spielarten.test.ts).
 */
export default {
  // Knöpfe und Kopf des Einstiegs
  'einstieg.spielart': 'Spielart',
  'einstieg.quickplay': 'Quick-Play',
  'einstieg.quickplay.unter': 'Mitspieler suchen · {spielart}',
  'einstieg.bots': 'Gegen Bots',
  'einstieg.freunde': 'Mit Freunden',
  'einstieg.eigeneRegeln': 'Eigene Regeln',
  'einstieg.anleitung': 'So spielt man',
  'einstieg.anleitung.unter': 'Regeln in Kürze',
  'einstieg.unter': '{spanne} Spieler · {spielart}',
  'einstieg.unterOhne': '{spanne} Spieler',
  'einstieg.gesperrt': 'Im Markt freischalten',
  'einstieg.kostet': 'Kostet {n} BroJetons',
  'einstieg.kurz.brobluff': 'Lege verdeckte Karten und behaupte, sie passen zum Tischmotiv. Wer zweifelt, ruft „Bluff!“.',
  'einstieg.kurz.maumau': 'Leg Karte auf Karte nach Farbe oder Wert. Sieben: zwei ziehen, Acht: aussetzen, Bube: Farbe wünschen. Wer zuerst blank ist, gewinnt.',
  'einstieg.kurz.bauernskat': 'Skat zu zweit ohne Reizen: Alle Karten liegen vor euch, die Hälfte offen. Wer ansagt, braucht 61 Augen.',
  'einstieg.kurz.dreckbro': 'Bring deine drei Pinguine in den Schlamm und schütze sie vor den Karten der anderen.',
  'einstieg.text.ohneSpielart': 'Tipp auf Quick-Play: Wir suchen dir Mitspieler.',
  'einstieg.freunde.titel': 'Mit Freunden spielen',
  'einstieg.freunde.unter': '{spiel} · {spielart}',
  'einstieg.freunde.los': 'Tisch aufmachen',
  'einstieg.freunde.fuss': 'Im Wartesaal steht der Einladungscode. Wer damit kommt, lässt du herein; freie Plätze füllst du mit Bots.',
  'einstieg.regeln.spielart': 'Wie {spielart}',
  'einstieg.suche.titel': 'Mitspieler suchen',
  'einstieg.suche.laeuft': 'Geschätzte Wartezeit – wir stellen den Tisch zusammen …',
  'einstieg.suche.schaetzung': '~30 s',
  'einstieg.suche.schaetzungLang': 'Geschätzte Wartezeit: etwa 30 Sekunden',
  'einstieg.suche.geschaetzt': 'geschätzt',
  'einstieg.suche.abbrechen': 'Suche abbrechen',
  'einstieg.suche.fehler': 'Die Suche ging nicht los. Noch einmal versuchen?',
  'einstieg.suche.beendet': 'Die Suche ist beendet. Noch einmal versuchen?',

  // Doppelkopf
  'spielart.doppelkopf.standard.name': 'Standard',
  'spielart.doppelkopf.standard.text': 'Scharf ohne Neunen, Pflichtsolo, Bock, Schweinchen, Sonderpunkte.',
  'spielart.doppelkopf.anfaenger.name': 'Anfänger',
  'spielart.doppelkopf.anfaenger.text': 'Ohne Ansagen und Sonderpunkte, die Augen werden mitgezählt.',
  'spielart.doppelkopf.normal.name': 'Normal',
  'spielart.doppelkopf.normal.text': 'Mit Neunen, Ansagen und Absagen – ohne Sonderpunkte.',
  'spielart.doppelkopf.hart.name': 'Hart',
  'spielart.doppelkopf.hart.text': 'Standard plus Bock bei allem, Schmeißen mit Bock, Feigling und Pflichtansage im Solo.',

  // Skat
  'spielart.skat.normal.name': 'Normal',
  'spielart.skat.normal.text': 'Kontra und Re, wenn alle passen: Ramsch.',
  'spielart.skat.klassisch.name': 'Klassisch',
  'spielart.skat.klassisch.text': 'Ohne Ramsch – passen alle, wird neu gegeben.',
  'spielart.skat.hart.name': 'Hart',
  'spielart.skat.hart.text': 'Bockrunden, Schieberamsch und Jungfrauen.',

  // Zauberer
  'spielart.wizard.normal.name': 'Normal',
  'spielart.wizard.normal.text': 'Die Regeln aus der Schachtel, keine Hausregeln.',
  'spielart.wizard.profi.name': 'Profi',
  'spielart.wizard.profi.text': 'Die Gebote dürfen nicht aufgehen – einer liegt immer daneben.',
  'spielart.wizard.chaos.name': 'Chaos',
  'spielart.wizard.chaos.text': 'Letzte Sonderkarte gewinnt, Narr bestimmt Trumpf, erste Runde blind.',

  // Cambio
  'spielart.cambio.normal.name': 'Normal',
  'spielart.cambio.normal.text': 'Zwei Karten zu Beginn ansehen, ein falscher Ruf kostet 5.',
  'spielart.cambio.hart.name': 'Hart',
  'spielart.cambio.hart.text': 'Kein Blick zu Beginn, ein falscher Ruf kostet 10.',

  // Poker
  'spielart.easypoker.locker.name': 'Locker',
  'spielart.easypoker.locker.text': '200 BroJetons Startgeld. Kleiner und großer Pflichteinsatz: 2/4.',
  'spielart.easypoker.abend.name': 'Abend',
  'spielart.easypoker.abend.text': '500 BroJetons Startgeld. Kleiner und großer Pflichteinsatz: 5/10.',
  'spielart.easypoker.hoch.name': 'Hoch',
  'spielart.easypoker.hoch.text': '2.000 BroJetons Startgeld. Kleiner und großer Pflichteinsatz: 20/40.',
  'spielart.easypoker.shuffle-locker.name': 'Shuffle-Poker · Locker',
  'spielart.easypoker.shuffle-locker.text': 'Shuffle-Poker. 200 BroJetons Startgeld, Pflichteinsatz 2/4.',
  'spielart.easypoker.shuffle-abend.name': 'Shuffle-Poker · Abend',
  'spielart.easypoker.shuffle-abend.text': 'Shuffle-Poker. 500 BroJetons Startgeld, Pflichteinsatz 5/10.',
  'spielart.easypoker.shuffle-hoch.name': 'Shuffle-Poker · Hoch',
  'spielart.easypoker.shuffle-hoch.text': 'Shuffle-Poker. 2.000 BroJetons Startgeld, Pflichteinsatz 20/40.',
  'spielart.easypoker.ghost-locker.name': "Geisterbro · Locker",
  'spielart.easypoker.ghost-locker.text': "Geisterbro. 200 BroJetons Startgeld, Pflichteinsatz 2/4.",
  'spielart.easypoker.ghost-abend.name': "Geisterbro · Abend",
  'spielart.easypoker.ghost-abend.text': "Geisterbro. 500 BroJetons Startgeld, Pflichteinsatz 5/10.",
  'spielart.easypoker.ghost-hoch.name': "Geisterbro · Hoch",
  'spielart.easypoker.ghost-hoch.text': "Geisterbro. 2.000 BroJetons Startgeld, Pflichteinsatz 20/40.",
  'spielart.easypoker.blackjack-locker.name': 'Blackjack-Poker · Locker',
  'spielart.easypoker.blackjack-locker.text': 'Blackjack-Poker. 200 BroJetons Startgeld, Pflichteinsatz 2/4.',
  'spielart.easypoker.blackjack-abend.name': 'Blackjack-Poker · Abend',
  'spielart.easypoker.blackjack-abend.text': 'Blackjack-Poker. 500 BroJetons Startgeld, Pflichteinsatz 5/10.',
  'spielart.easypoker.blackjack-hoch.name': 'Blackjack-Poker · Hoch',
  'spielart.easypoker.blackjack-hoch.text': 'Blackjack-Poker. 2.000 BroJetons Startgeld, Pflichteinsatz 20/40.',
  'spielart.easypoker.fuenf-locker.name': '5 Karten · Locker',
  'spielart.easypoker.fuenf-locker.text': 'Five Card Draw. 200 BroJetons Startgeld, Pflichteinsatz 2/4.',
  'spielart.easypoker.fuenf-abend.name': '5 Karten · Abend',
  'spielart.easypoker.fuenf-abend.text': 'Five Card Draw. 500 BroJetons Startgeld, Pflichteinsatz 5/10.',
  'spielart.easypoker.fuenf-hoch.name': '5 Karten · Hoch',
  'spielart.easypoker.fuenf-hoch.text': 'Five Card Draw. 2.000 BroJetons Startgeld, Pflichteinsatz 20/40.',

  // Farbduell
  'spielart.filler.nebel.name': 'Nebel',
  'spielart.filler.nebel.text': 'Du siehst nur dein Gebiet und dessen Rand. Ideal zum Einstieg.',
  'spielart.filler.klar.name': 'Normal',
  'spielart.filler.klar.text': 'Das ganze Brett liegt offen. Der Standard: Reagiere auf deinen Gegner.',
  'spielart.filler.build.name': 'Build',
  'spielart.filler.build.text': 'Offenes Brett mit Mauern. Herausfordernd: Blockiere deinen Gegner.',
  'spielart.filler.extreme.name': 'Extreme',
  'spielart.filler.extreme.text': 'Großes Brett, sieben Farben, Sterne und viele Mauern. Der schwerste Modus.',
  'spielart.filler.vier.name': 'Zu viert',
  'spielart.filler.vier.text': 'Extreme gegen drei Gegner, mit neun Farben. Die Königsklasse.',

  // Eiland
  'spielart.eiland.klar.name': 'Klar',
  'spielart.eiland.klar.text': 'Die ganze Insel liegt offen vor dir.',
  'spielart.eiland.nebel.name': 'Nebel',
  'spielart.eiland.nebel.text': 'Du siehst nur, was deine Felder überblicken.',

  // Golf — die Kurse aus game-golf/src/kurse.ts
  'spielart.golf.anfaengerrunde.name': 'Anfängerrunde',
  'spielart.golf.anfaengerrunde.text': 'Sechs kurze Bahnen, jede zeigt eine Zone zum ersten Mal.',
  'spielart.golf.wuestentour.name': 'Wüstentour',
  'spielart.golf.wuestentour.text': 'Sand, Sprünge und Bumper unter der Mittagssonne.',
  'spielart.golf.eiszeit.name': 'Eiszeit',
  'spielart.golf.eiszeit.text': 'Wenig Reibung, lange Wege – wer zu fest schlägt, rutscht vorbei.',
  'spielart.golf.wasserspiele.name': 'Wasserspiele',
  'spielart.golf.wasserspiele.text': 'Teiche, Inseln und Ufer: jeder Fehlschlag kostet einen Strafschlag.',
  'spielart.golf.flipperhalle.name': 'Flipperhalle',
  'spielart.golf.flipperhalle.text': 'Bumper, Strudel und Drehkreuze – hier spielt die Bahn mit.',
  'spielart.golf.nachtkurs.name': 'Nachtkurs',
  'spielart.golf.nachtkurs.text': 'Neun Bahnen im Dunkeln, vom Kickstart bis zum Meisterzirkel.',
  'spielart.golf.profi.name': 'Profi',
  'spielart.golf.profi.text': 'Die schwersten neun. Kein Einstieg, keine Gnade.',

  // Schach
  'spielart.brochess.schnell.name': 'Schnell',
  'spielart.brochess.schnell.text': '10 Minuten je Spieler.',
  'spielart.brochess.fuenf.name': '5 Minuten',
  'spielart.brochess.fuenf.text': '5 Minuten je Spieler, ohne Zuschlag.',
  'spielart.brochess.blitz.name': 'Blitz',
  'spielart.brochess.blitz.text': '3 Minuten, 2 Sekunden Zuschlag je Zug.',
  'spielart.brochess.bullet.name': 'Bullet',
  'spielart.brochess.bullet.text': '1 Minute für die ganze Partie.',
  'spielart.brochess.spezial.name': 'Spezial',
  'spielart.brochess.nebel.name': 'Nebel-Schach',
  'spielart.brochess.nebel.text': '10 Minuten pro Person. Du siehst nur deine Figuren und die Felder, die sie erreichen. Kein Schach – wer den König schlägt, gewinnt.',
  'spielart.brochess.secretdame.name': 'Secret Dame',
  'spielart.brochess.secretdame.text': '10 Minuten pro Person. Vor dem ersten Zug wählst du heimlich eine Figur, die zusätzlich wie eine Dame ziehen darf. Erst ein Damenzug verrät sie.',
  'spielart.brochess.spezial.text': '10 Minuten pro Person. Der Zufall wählt eine Schachvariante, etwa Chess960, Drei-Schach oder Nebelschach.',

  // Partykiste
  'spielart.partykiste.turnier.name': 'Turnier',
  'spielart.partykiste.turnier.text': 'Alle Minispiele gemischt, wer verliert, trinkt.',
  'spielart.partykiste.eskalation.name': 'Eskalation',
  'spielart.partykiste.eskalation.text': 'Die Fragen werden mit jeder Runde schärfer.',
  'spielart.partykiste.themenabend.name': 'Themenabend',
  'spielart.partykiste.themenabend.text': 'Ein Themenpaket bestimmt Fragen und Spiele.',
  'spielart.partykiste.team.name': 'Team',
  'spielart.partykiste.team.text': 'Zwei Lager, die Punkte zählen fürs Lager.',
  // Pinguin-Kartrennen: die Strecken als Spielarten (06.12.2026).
  'spielart.kart.zufall.name': 'Zufall',
  'spielart.kart.zufall.text': 'Der Zufall wählt die Strecke: Burghof-Ring, Wolkeninsel, Piratenbucht oder Bergwerk.',
  'spielart.kart.burghof.name': 'Burghof-Ring',
  'spielart.kart.burghof.text': 'Durchs Burgtor, über den Wehrgang und quer über die Kuhweide.',
  'spielart.kart.wolkeninsel.name': 'Wolkeninsel',
  'spielart.kart.wolkeninsel.text': 'Himmelsstadt, Regenbogenbrücke und eine Kanone, die dich zur Wolkenburg schießt.',
  'spielart.kart.piratenbucht.name': 'Piratenbucht',
  'spielart.kart.piratenbucht.text': 'Hafengassen, Gleitflug hinab in die Bucht, Tauchgang über den Meeresgrund, Strand mit Leuchtturm und mitten durch den Totenkopffelsen.',
  'spielart.kart.burgnacht.name': 'Burghof bei Nacht',
  'spielart.kart.burgnacht.text': 'Der Burghof-Ring in der blauen Stunde: Laternen, leuchtende Fenster und Scheinwerfer.',
  'spielart.kart.cup-bro.name': 'Bro-Cup',
  'spielart.kart.cup-bro.text': 'Vier Rennen hintereinander: Burghof-Ring, Wolkeninsel, Piratenbucht und Bergwerk. Punkte für jeden Platz, nach jedem Rennen die Zwischenwertung.',
  'spielart.kart.cup-stern.name': 'Stern-Cup',
  'spielart.kart.cup-stern.text': 'Drei Rennen hintereinander: Sofies Bauernhof, der Weihnachtsmarkt und Göttingen. Punkte für jeden Platz, nach jedem Rennen die Zwischenwertung – mit jeder neuen Strecke wird er länger.',
  'spielart.kart.bergwerk.name': 'Bergwerk',
  'spielart.kart.bergwerk.text': 'Die lange Strecke: Bergdorf, Holzbrücke über die Schlucht, Steilkurve in der Kaverne und eine Passstraße mit zwei Kehren.',
  'spielart.kart.sofie.name': 'Sofies Bauernhof',
  'spielart.kart.sofie.text': 'Spätsommer auf dem Hof: hoch auf den Heuboden, durch die Luke in den Kuhstall, über die Weiden und im Gleitflug auf den Fußballplatz.',
  'spielart.kart.weihnachtsmarkt.name': 'Weihnachtsmarkt',
  'spielart.kart.weihnachtsmarkt.text': 'Verschneite Altstadt am Abend: mitten durch die riesige Weihnachtspyramide, durchs Lebkuchenhaus, übers Eis des Marktplatzes – oder über die Dächer.',
  'spielart.kart.goettingen.name': 'Göttingen',
  'spielart.kart.goettingen.text': 'Sommertag in der Unistadt: vom Brauweg an der Zentrale vorbei durchs Freibad, über den Kiessee, oben auf dem Wall durch die Lindenallee und mit einem Sprung hinunter zum Gänseliesel – oder quer durchs Palmenhaus.',
} satisfies Woerterbuch;
