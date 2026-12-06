import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „golf-neu": die neue Oberfläche von Golf hinter
 * dem Schalter `?golf=neu` (screens/GolfNeu.tsx, minispiele/golf/neu/).
 *
 * Was das alte Golf schon sagt (Par-Namen, Loch-Effekte, Bahnrekord, Replay,
 * Wartesaal-Zeilen), steht weiter in `golf.ts` und wird von dort benutzt —
 * ein Schlüssel steht in genau einem Bereich. Hier steht nur, was neu ist.
 *
 * Keine Zahlen aus den Regeln (Schlaglimit, Stärke eines Turbos, Trophäen
 * fürs Verlassen): Die stehen im Modul und an der Bahn. Ein Satz hier, der
 * sie nennt, wäre nach dem nächsten Abgleich der Werte falsch.
 */
export default {
  // Die neuen Kurse als Spielarten (Kennungen aus game-golf).
  'spielart.golf.burghof.name': 'Burghof',
  'spielart.golf.burghof.text': 'Sechs Bahnen zwischen Mauern und Toren, sanfte Rampen zum Einspielen.',
  'spielart.golf.piratenbucht.name': 'Piratenbucht',
  'spielart.golf.piratenbucht.text': 'Sand, Wasser und Stege. Wer zu mutig schlägt, geht baden.',
  'spielart.golf.eisberg.name': 'Eisberg',
  'spielart.golf.eisberg.text': 'Glattes Eis, Schanzen und Mulden. Der knifflige Kurs.',
  // Die beiden Expertenkurse (seit dem 06.12.2026).
  'spielart.golf.wolkeninseln.name': 'Wolkeninseln',
  'spielart.golf.wolkeninseln.text': 'Schanzen und Stege ohne Geländer hoch über den Wolken. Für Profis.',
  'spielart.golf.vulkangipfel.name': 'Vulkangipfel',
  'spielart.golf.vulkangipfel.text': 'Basaltstege über der Lava, Steinkreuze und ein Glutportal. Der schwerste Kurs.',

  // Allgemein
  'golf.neu.schliessen': 'Schließen',
  'golf.neu.sitz.bot': 'Bot {n}',

  // Einstieg
  'golf.neu.einstieg.unter': '1-8 Spieler · alle gleichzeitig · fünf neue Kurse',
  'golf.neu.einstieg.text':
    'Minigolf in 3D, alle gleichzeitig auf derselben Bahn. Zieh seitlich zum Zielen und nach unten zum Ausholen, lass los und der Ball rollt. Unterwegs liegen Kisten mit Fähigkeiten. Wer nach allen Löchern die wenigsten Schläge hat, gewinnt.',
  'golf.neu.einstieg.kurse': 'Kurs',
  'golf.neu.einstieg.keineKurse':
    'Die neuen Kurse sind auf diesem Server noch nicht da. Mit ?golf=alt kommst du zurück zum bisherigen Golf.',
  'golf.neu.bots.kurs': 'Gespielt wird der Kurs {kurs}. Einen anderen wählst du eine Seite zurück.',

  // Suche
  'golf.neu.suche.restzeit.eins': 'Noch {n} Sekunde',
  'golf.neu.suche.restzeit.mehr': 'Noch {n} Sekunden',
  'golf.neu.suche.botsFuellen': 'Läuft die Zeit ab, geht es los. Freie Plätze übernehmen Bots.',

  // Wartesaal
  'golf.neu.wartesaal.verlassen': 'Gruppe verlassen',
  'golf.neu.wartesaal.codeLabel': 'Beitrittscode {code}, antippen zum Kopieren',
  'golf.neu.wartesaal.codeAntippen': 'Code antippen zum Kopieren',
  'golf.neu.wartesaal.codeKopiert': 'Code kopiert',
  'golf.neu.wartesaal.teilen': 'Link teilen',
  'golf.neu.wartesaal.linkKopiert': 'Link kopiert',
  'golf.neu.wartesaal.farbeTippen': 'du · Farbe wechseln',
  'golf.neu.wartesaal.gastgeber': 'startet',
  'golf.neu.wartesaal.kurs': 'Kurs',
  'golf.neu.wartesaal.gespielt':
    'Gespielt wird der Kurs {kurs}.',

  // Ladebild
  'golf.neu.laden.balken': 'Lädt',
  'golf.neu.laden.bahn': 'Die Bahn wird aufgebaut …',
  'golf.neu.laden.tisch': 'Der Platz wird hergerichtet …',
  'golf.neu.laden.buehne': 'Die Bahn wird ausgerollt …',
  'golf.neu.laden.abbrechen': 'Abbrechen',
  'golf.neu.buehne.fehler':
    'Die 3D-Bahn lässt sich auf diesem Gerät gerade nicht zeigen. Die Partie läuft weiter. Lade die Seite neu oder verlasse den Tisch über das X.',
  'golf.neu.buehne.draufsicht': '3D geht auf diesem Gerät gerade nicht. Du siehst die Bahn von oben.',

  // Kopfband
  'golf.neu.kopf.loch': 'Loch {loch}/{loecher} · Par {par}',
  'golf.neu.kopf.bahn': '{kurs} · {bahn}',
  'golf.neu.kopf.restzeit': 'Restzeit {zeit}',
  'golf.neu.kopf.spieler': 'Spieler und Schläge',
  'golf.neu.kopf.du': 'Du',
  'golf.neu.kopf.schild': '{name}: {schlaege} in diesem Loch, {gesamt} insgesamt',

  // In der Partie
  'golf.neu.spiel.zielhilfe': 'Seitlich ziehen: zielen · nach unten ziehen: ausholen',
  'golf.neu.spiel.uebersicht': 'Ganze Bahn zeigen (halten)',
  'golf.neu.effekt.titel': 'Loch-Effekt',

  // Verlassen
  'golf.neu.verlassen.knopf': 'Partie verlassen',
  'golf.neu.verlassen.titel': 'Partie verlassen?',
  'golf.neu.verlassen.text':
    'Dein Ball wird aus der Partie genommen, die anderen spielen ohne dich weiter. Zurück an den Tisch kommst du nicht.',
  'golf.neu.verlassen.ja': 'Verlassen',
  'golf.neu.verlassen.nein': 'Weiterspielen',

  // Fähigkeiten zum Einsammeln
  'golf.neu.faehigkeit.turbo.name': 'Turbo',
  'golf.neu.faehigkeit.turbo.text': 'Dein nächster Schlag hat deutlich mehr Kraft.',
  'golf.neu.faehigkeit.magnet.name': 'Magnet',
  'golf.neu.faehigkeit.magnet.text': 'Beim nächsten Schlag zieht das Loch deinen Ball an.',
  'golf.neu.faehigkeit.geist.name': 'Geist',
  'golf.neu.faehigkeit.geist.text': 'Dein nächster Schlag rollt durch Bahnmauern hindurch.',
  'golf.neu.faehigkeit.schild.name': 'Schild',
  'golf.neu.faehigkeit.schild.text': 'Wehrt die nächste Störung ab, die dich treffen würde.',
  'golf.neu.faehigkeit.bombe.name': 'Bombe',
  'golf.neu.faehigkeit.bombe.text': 'Zielen wie beim Schlag: Stößt alle Bälle um die Zielstelle weg.',
  'golf.neu.faehigkeit.eisblock.name': 'Eisblock',
  'golf.neu.faehigkeit.eisblock.text': 'Friert den Besten unter den anderen ein. Sein nächster Schlag zählt, bewegt den Ball aber nicht.',
  'golf.neu.faehigkeit.klebefeld.name': 'Klebefeld',
  'golf.neu.faehigkeit.klebefeld.text': 'Zielen wie beim Schlag: Legt für kurze Zeit einen Sandfleck an die Zielstelle.',
  'golf.neu.faehigkeit.tausch.name': 'Tausch',
  'golf.neu.faehigkeit.tausch.text': 'Dein Ball tauscht den Platz mit dem des Führenden.',
  'golf.neu.faehigkeit.wirkt': 'wirkt',
  'golf.neu.faehigkeit.zielband': 'Ziehen zielt die Fähigkeit, Loslassen setzt sie ein.',
  'golf.neu.faehigkeit.hinweis.schlag': 'Tippen schaltet scharf',
  'golf.neu.faehigkeit.hinweis.scharf': 'wirkt mit dem nächsten Schlag',
  'golf.neu.faehigkeit.hinweis.haelt': 'hält, bis er etwas abwehrt',
  'golf.neu.faehigkeit.hinweis.zielen': 'Tippen, dann zielen wie beim Schlag',
  'golf.neu.faehigkeit.hinweis.zielt': 'Loslassen setzt ein, Tippen bricht ab',
  'golf.neu.faehigkeit.hinweis.sofort': 'Tippen setzt ein',
  'golf.neu.faehigkeit.hinweis.gesperrt': 'Gerade nicht einsetzbar',
  'golf.neu.kraft.max': 'MAX',
  'golf.neu.zuschauen.text': "Du schaust {name} zu",
  'golf.neu.zuschauen.vorher': 'Vorheriger Spieler',
  'golf.neu.zuschauen.weiter': 'Nächster Spieler',
  // Warum sich eine Fähigkeit gerade nicht einsetzen lässt (`einsatzsperre` im Kern).
  'golf.neu.faehigkeit.sperre.fuehrt': 'Du führst. Störungen sind für die Verfolger.',
  'golf.neu.faehigkeit.sperre.genutzt': 'Eine Störung je Loch. Deine ist schon raus.',
  'golf.neu.faehigkeit.sperre.keinZiel': 'Gerade ist niemand da, den es treffen kann.',
  'golf.neu.faehigkeit.sperre.nichtJetzt': 'Gerade nicht einsetzbar',
  'golf.neu.faehigkeit.sperre.schonScharf': 'Erst den scharfen Schlag spielen',
  'golf.neu.faehigkeit.eingefroren': 'Eingefroren! Dein nächster Schlag bricht nur das Eis.',

  // Scorekarte zwischen den Löchern
  'golf.neu.score.titel': 'Loch {n}',
  'golf.neu.score.bahn': '{bahn} · Par {par}',
  'golf.neu.score.schlaege': 'Schläge',
  'golf.neu.score.naechsterEffekt': 'Nächstes Loch: {effekt}',

  // Abschluss
  'golf.neu.abschluss.gewonnen': 'Gewonnen!',
  'golf.neu.abschluss.platz': 'Platz {platz} von {von}',
  'golf.neu.abschluss.trophaeen': '{n} Trophäen',
  'golf.neu.abschluss.podest': 'Siegerpodest',
  'golf.neu.abschluss.tafel': 'Alle Löcher',
  'golf.neu.abschluss.spalte.platz': 'Platz',
  'golf.neu.abschluss.schlaege.eins': '{n} Schlag',
  'golf.neu.abschluss.schlaege.mehr': '{n} Schläge',
  'golf.neu.abschluss.nochmal': 'Noch einmal',

  // Regelblatt
  'golf.neu.regeln.titel': 'So spielt man Golf',
  'golf.neu.regeln.reiter.spiel': 'Spiel',
  'golf.neu.regeln.reiter.faehigkeiten': 'Fähigkeiten',
  'golf.neu.regeln.reiter.effekte': 'Loch-Effekte',
  'golf.neu.regeln.laeuftWeiter': 'Die Partie läuft im Hintergrund weiter.',
  'golf.neu.regeln.spiel.ziel':
    'Bring deinen Ball mit möglichst wenigen Schlägen ins Loch. Wer nach allen Löchern die kleinste Summe hat, gewinnt.',
  'golf.neu.regeln.spiel.zielen':
    'Zieh auf der Bahn seitlich, um die Richtung zu drehen, und nach unten, um auszuholen. Loslassen schlägt. Die Punkte auf dem Boden zeigen, wohin der Ball rollt.',
  'golf.neu.regeln.spiel.gleichzeitig':
    'Alle spielen gleichzeitig. Du schlägst, sobald dein Ball liegt, und wartest auf niemanden. Bälle können sich gegenseitig anstoßen.',
  'golf.neu.regeln.spiel.limit':
    'Jede Bahn hat ein Schlaglimit und eine Zeit, die oben in der Medaille läuft. Wer das Limit reißt oder nicht fertig wird, bekommt einen Strafwert angeschrieben.',
  'golf.neu.regeln.spiel.wasser':
    'Fällt dein Ball ins Wasser, liegt er wieder dort, wo du zuletzt geschlagen hast, und es kommt ein Strafschlag dazu.',
  'golf.neu.regeln.spiel.uebersicht':
    'Halte den Kartenknopf unten links, um die ganze Bahn von oben zu sehen.',
  'golf.neu.regeln.spiel.wertung':
    'Par ist die Schlagzahl, mit der eine Bahn als gut gespielt gilt. Birdie heißt einer darunter, Bogey einer darüber. Gewertet wird die Summe der Schläge.',
  'golf.neu.regeln.faehigkeiten.einleitung':
    'Auf den neuen Kursen liegen Kisten. Rollt dein Ball durch eine, bekommst du eine Fähigkeit. Du hältst höchstens eine und setzt sie über den Knopf unten rechts ein, wann du willst. Die Kiste kommt nach kurzer Zeit wieder.',
  'golf.neu.regeln.effekte.einleitung':
    'Auf den neuen Kursen und im Fun-Modus zieht jedes Loch einen Effekt, der für alle gilt. Er wird am Lochbeginn angesagt und steht danach oben unter den Namen.',
} satisfies Woerterbuch;
