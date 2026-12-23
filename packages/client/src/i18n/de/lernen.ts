import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „lernen" — Lernclub, Lernpfad, Lektion, Tutorial,
 * Feier und die Tipps am Übungstisch (Ordner `lernen/`).
 *
 * Die Startkarte steht als `startkarte.lernen.*` in `hub-start.ts`. Die
 * Lektionen selbst (Titel, Aufgabe, Hinweis, Merksatz) sind Inhalt: Sie
 * kommen fertig vom Server und stehen nicht hier.
 *
 * `<b>…</b>` zeichnet `mitFett()` fett. Was in den Tipps in Anführungszeichen
 * steht, ist die Aufschrift eines Knopfes am Tisch (`doko.aktion.gesund`,
 * `skat.reiz.weg`) und muss in jeder Sprache so heißen wie dort.
 */
export default {
  // Allgemein
  'lernen.schliessen': 'Schließen',
  'lernen.weiter': 'Weiter',
  'lernen.spaeter': 'Später',
  'lernen.anziehen': 'Gleich anziehen',
  'lernen.tage.eins': '{n} Tag',
  'lernen.tage.mehr': '{n} Tage',
  'lernen.titel': '{spiel} lernen',
  'lernen.meister': 'Lern-Meister',
  'lernen.meister.ausruf': 'Lern-Meister!',
  'lernen.meister.pinguin': 'Pinguin als Lern-Meister',
  'lernen.fehler.tisch': 'Der Tisch ließ sich nicht öffnen.',

  // Spiele: kurzer Name, Thema im Lernclub, Text vor der Übung
  'lernen.spiel.doppelkopf': 'Doppelkopf',
  'lernen.spiel.doppelkopf.thema': 'Trumpf, Stiche und geheime Partner',
  'lernen.spiel.doppelkopf.uebung':
    'Eine Runde, drei Bots, und unten stehen Tipps. Wenn die Runde abgerechnet ist, zählt sie für deine Serie.',
  'lernen.spiel.skat': 'Skat',
  'lernen.spiel.skat.thema': 'Reizen und allein gegen zwei spielen',
  'lernen.spiel.skat.uebung':
    'Ein Spiel gegen zwei leichte Bots, ohne Kontra. Wenn es abgerechnet ist, zählt es für deine Serie.',
  'lernen.spiel.bauernskat': 'Bauernskat',
  'lernen.spiel.bauernskat.thema': 'Die offene Auslage zu zweit',
  'lernen.spiel.bauernskat.uebung': 'Spiele den letzten Stich noch einmal.',
  'lernen.spiel.easypoker': 'Poker',
  'lernen.spiel.easypoker.thema': 'Das Board lesen und Hände vergleichen',
  'lernen.spiel.easypoker.uebung': 'Erkenne die stärkste Pokerhand.',
  'lernen.spiel.tafelrunde': 'Tafelrunde',
  'lernen.spiel.tafelrunde.thema': 'Rüsten, Marken sammeln und kämpfen lassen',
  'lernen.spiel.tafelrunde.uebung':
    'Eine Partie gegen drei leichte Bots, mit mehr Zeit zum Rüsten. Wenn sie vorbei ist, zählt sie für deine Serie.',
  'lernen.spiel.wizard': 'Zauberer',
  'lernen.spiel.wizard.thema': 'Stiche ansagen und genau treffen',
  'lernen.spiel.wizard.uebung': 'Sag deine Stiche richtig an.',
  'lernen.spiel.cambio': 'Cambio',
  'lernen.spiel.cambio.thema': 'Karten merken, tauschen und Cambio rufen',
  'lernen.spiel.cambio.uebung': 'Ruf Cambio im richtigen Moment.',
  'lernen.spiel.maumau': 'Mau-Mau',
  'lernen.spiel.maumau.thema': 'Farbe oder Wert legen, Sonderkarten nutzen',
  'lernen.spiel.maumau.uebung': 'Werde deine letzte Karte los.',
  'lernen.spiel.schwimmen': 'Schwimmen',
  'lernen.spiel.schwimmen.thema': 'Auf 31 tauschen und nicht untergehen',
  'lernen.spiel.schwimmen.uebung': 'Bleib über Wasser.',
  'lernen.spiel.golf': 'Golf',
  'lernen.spiel.golf.thema': 'Zielen, Kraft dosieren und einlochen',
  'lernen.spiel.golf.uebung': 'Bring den Ball ins Loch.',
  'lernen.spiel.kegeln': 'Kegeln',
  'lernen.spiel.kegeln.thema': 'Wischen, Strike und Spare',
  'lernen.spiel.kegeln.uebung': 'Räum alle zehn ab.',

  // Übung am Ende des Pfads: Doppelkopf und Skat eine Runde, Tafelrunde eine Partie, sonst ein Quiz
  'lernen.uebung.runde.spielen': 'Übungsrunde spielen',
  'lernen.uebung.runde.keinTisch': 'Die Übungsrunde am Tisch gibt es hier nicht.',
  'lernen.uebung.runde.starten': 'Runde starten',
  'lernen.uebung.partie.spielen': 'Übungspartie spielen',
  'lernen.uebung.partie.keinTisch': 'Die Übungspartie am Tisch gibt es hier nicht.',
  'lernen.uebung.partie.starten': 'Partie starten',
  'lernen.uebung.quiz.spielen': 'Abschlussquiz spielen',
  'lernen.uebung.quiz.keinTisch': 'Das Abschlussquiz am Tisch gibt es hier nicht.',
  'lernen.uebung.quiz.starten': 'Runde starten',

  // Lernclub
  'lernen.club.titel': 'Lernclub',
  'lernen.club.frage': 'Welches Spiel möchtest du lernen?',

  // Lernpfad
  'lernen.pfad.fehler': 'Der Lernpfad lädt gerade nicht.',
  'lernen.pfad.laedt': 'Lernpfad wird geladen…',
  'lernen.pfad.unter': 'Eine Lektion am Tag hält die Flamme am Brennen',
  'lernen.pfad.wahl': 'Spiel zum Lernen wählen',
  'lernen.pfad.start': 'Start',
  'lernen.pfad.geschafft': 'Alle Lektionen geschafft!',
  'lernen.pfad.station': 'Lektion {nr}: {titel}',
  'lernen.pfad.station.geschafft': 'Lektion {nr}: {titel}, geschafft',
  'lernen.pfad.station.gesperrt': 'Lektion {nr}: {titel}, noch gesperrt',
  'lernen.serie.label': 'Deine Serie',
  'lernen.serie.pille.eins': 'Serie: {n} Tag',
  'lernen.serie.pille.mehr': 'Serie: {n} Tage',
  'lernen.serie.punkte': '{n} von {ziel} Tagen',
  'lernen.serie.heute': 'Deine Serie zählt heute schon. Du kannst direkt weiterlernen.',
  'lernen.serie.verpasst': 'Gestern verpasst. Spiel heute, dann rettet dich der Wochenschutz.',
  'lernen.serie.offen': 'Heute noch eine Lektion, sonst erlischt die Flamme.',
  'lernen.serie.neu': 'Mach heute deine erste Lektion und starte deine Serie.',
  'lernen.schutz.frei': 'Wochenschutz bereit: Ein verpasster Tag wird überbrückt.',
  'lernen.schutz.verbraucht': 'Wochenschutz diese Woche schon verbraucht.',
  'lernen.belohnung.label': 'Belohnung',
  'lernen.belohnung.frei': 'Freigeschaltet',
  'lernen.belohnung.nach.eins': 'Nach {n} Tag am Stück',
  'lernen.belohnung.nach.mehr': 'Nach {n} Tagen am Stück',
  'lernen.belohnung.schrank': 'Doktorhut und Meisterrobe liegen in deinem Kleiderschrank.',
  'lernen.belohnung.nurSerie': 'Doktorhut und Meisterrobe für deinen Pinguin - gibt es nur über die Serie.',

  // Lektion
  'lernen.lektion': 'Lektion',
  'lernen.lektion.fehler': 'Die Lektion lädt gerade nicht.',
  'lernen.lektion.meldefehler': 'Das hat nicht geklappt. Versuch es gleich nochmal.',
  'lernen.lektion.schliessen': 'Lektion schließen',
  'lernen.lektion.fortschritt': 'Fortschritt der Lektion',
  'lernen.lektion.nr': 'Lektion {nr} von {von}',
  'lernen.lektion.laedt': 'Lektion wird geladen…',
  'lernen.lektion.bereit': 'Bereit für den Tisch?',
  'lernen.lektion.ende': 'Ende der Lektion',
  'lernen.lektion.geschafft': 'Lektion geschafft!',
  'lernen.lektion.wirdEingetragen': 'Wird eingetragen…',
  'lernen.lektion.richtig': 'Richtig!',
  'lernen.lektion.falsch': 'Nicht ganz',
  'lernen.lektion.fast': 'Fast! Eine erlaubte Karte fehlt noch.',
  'lernen.lektion.antippen': 'Karten antippen',
  'lernen.lektion.pruefen': 'Prüfen',
  'lernen.lektion.nochmal': 'Nochmal',
  'lernen.lektion.tischWirdGedeckt': 'Tisch wird gedeckt…',
  'lernen.lektion.naechste': 'Nächste Lektion',
  'lernen.lektion.fertig': 'Fertig',
  'lernen.lektion.deineKarten': 'Deine Karten',
  'lernen.lektion.du': 'Du',
  'lernen.lektion.fehlerfrei': 'Ohne einen Fehler!',
  'lernen.lektion.fehlversuche.eins': '{n} Fehlversuch',
  'lernen.lektion.fehlversuche.mehr': '{n} Fehlversuche',

  // Ergebnis nach der Lektion
  'lernen.ergebnis.meister':
    'Sieben Tage am Stück - dein Pinguin hat sich Doktorhut und Meisterrobe verdient. Beides liegt jetzt in deinem Kleiderschrank.',
  'lernen.ergebnis.beginnt': 'Deine Serie beginnt. Komm morgen wieder, dann brennt die Flamme weiter.',
  'lernen.ergebnis.serie.eins': '{n} Tag am Stück - weiter so!',
  'lernen.ergebnis.serie.mehr': '{n} Tage am Stück - weiter so!',
  'lernen.ergebnis.schonGespielt': 'Heute hast du schon gespielt, die Flamme brennt.',
  'lernen.ergebnis.geschuetzt': 'Dein Wochenschutz hat den verpassten Tag überbrückt.',
  'lernen.ergebnis.noch.eins': 'Noch {n} Tag bis zum Lern-Meister-Outfit.',
  'lernen.ergebnis.noch.mehr': 'Noch {n} Tage bis zum Lern-Meister-Outfit.',

  // Tutorial
  'lernen.tutorial.fehler': 'Das Tutorial lädt gerade nicht.',
  'lernen.tutorial.laedt': 'Tutorial wird geladen…',
  'lernen.tutorial.schliessen': 'Tutorial schließen',
  'lernen.tutorial.leer': 'Für dieses Spiel gibt es noch keine Lektion.',
  'lernen.tutorial.geschafft': 'Tutorial geschafft!',
  'lernen.tutorial.durch.eins': '{n} Lektion durch. Jetzt ab an den Tisch!',
  'lernen.tutorial.durch.mehr': 'Alle {n} Lektionen durch. Jetzt ab an den Tisch!',

  // Feier
  'lernen.feier.satz':
    'Sieben Tage am Stück Doppelkopf gelernt. Dein Pinguin hat sich Doktorhut und Meisterrobe verdient - beides liegt jetzt in deinem Kleiderschrank.',

  // Lerntisch (Poker-Board, Bauernskat-Auslage)
  'lernen.tisch.gemeinschaft': 'Gemeinschaftskarten',
  'lernen.tisch.hand': 'Deine Hand',
  'lernen.tisch.gegenueber': 'Gegenüber',
  'lernen.tisch.auslage': 'Deine Auslage',
  'lernen.tisch.verdeckt': 'Noch verdeckt',
  'lernen.tisch.stapel': 'Stapel {nr} ausspielen',
  'lernen.tisch.stich': 'Dieser Stich',
  'lernen.tisch.offen': 'Jetzt liegen beide unteren Karten offen. Ab dem nächsten Stich dürft ihr sie spielen.',
  'lernen.tisch.gespielt': 'Beide haben gespielt. Jetzt deckt ihr nur die beiden frei gewordenen Karten auf.',
  'lernen.tisch.andererStapel': 'Anderen Stapel ausprobieren',
  'lernen.tisch.aufdecken': 'Freie Karten aufdecken',

  // Tipps am Doppelkopf-Übungstisch
  'lernen.tipp.doko.gesund': 'Hast du eine normale Hand? Dann sag einfach <b>„gesund"</b>.',
  'lernen.tipp.doko.re': 'Du hast eine Kreuz-Dame: Du spielst Re.',
  'lernen.tipp.doko.kontra': 'Keine Kreuz-Dame: Du spielst Kontra.',
  'lernen.tipp.doko.warten': 'Die anderen sind dran. Schau, wer welche Karte legt.',
  'lernen.tipp.doko.ausspielen': '<b>Du spielst aus.</b> Ein Fehl-Ass holt oft den Stich.',
  'lernen.tipp.doko.bedienen': '<b>Bedienen!</b> Nur die hellen Karten sind erlaubt.',
  'lernen.tipp.doko.alleErlaubt': 'Alle Karten sind erlaubt. Fehlt dir die Farbe, darfst du <b>mit Trumpf stechen</b>.',

  // Tipps am Skat-Übungstisch
  'lernen.tipp.skat.andereReizen': 'Die anderen reizen. Wer am höchsten bietet, spielt allein.',
  'lernen.tipp.skat.reizen':
    'Dein höchstes Farbspiel ist <b>{wert}</b> wert — für ein Farbspiel reiz nicht höher. Hast du kaum Buben und Trümpfe, sag lieber <b>„Weg"</b>.',
  'lernen.tipp.skat.skat': 'Du spielst allein! <b>Nimm den Skat auf</b> — zwei Karten mehr zum Aussuchen.',
  'lernen.tipp.skat.druecken':
    'Tippe <b>zwei Karten</b> an, die du nicht brauchst. Was du drückst, zählt am Ende für dich.',
  'lernen.tipp.skat.ansage':
    'Sag die Farbe an, von der du die <b>meisten Karten</b> hast — mit deinen Buben sind das deine Trümpfe.',
  'lernen.tipp.skat.ramsch':
    '<b>Ramsch:</b> Jeder spielt für sich, wer die meisten Augen hat, verliert. Wirf Asse und Zehnen ab, wenn du nicht bedienen musst.',
  'lernen.tipp.skat.wartenAllein': 'Du spielst allein gegen beide. Schau, welche Trümpfe noch fallen.',
  'lernen.tipp.skat.wartenPartner': 'Ihr seid zu zweit gegen den Alleinspieler. Schau, was dein Partner legt.',
  'lernen.tipp.skat.ausspielenAllein': '<b>Du spielst aus.</b> Spiel Trumpf, damit die Gegner ihre Trümpfe abgeben müssen.',
  'lernen.tipp.skat.ausspielenPartner': '<b>Du spielst aus.</b> Ein Ass in einer Fehlfarbe holt oft den Stich.',
  'lernen.tipp.skat.bedienen': '<b>Bedienen:</b> Nur die hellen Karten sind erlaubt.',
  'lernen.tipp.skat.freiAllein': 'Du darfst jede Karte legen. Musst du nicht bedienen, sticht jeder Trumpf.',
  'lernen.tipp.skat.freiPartner': 'Du darfst jede Karte legen. Gewinnt dein Partner gerade, leg ihm Augen dazu.',
} satisfies Woerterbuch;
