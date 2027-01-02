import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „filler": Menü, Suche, Brett und Anleitung von
 * Farbduell (`screens/Filler.tsx`). Wortlaut unverändert aus dem Bildschirm.
 *
 * Der Bereich heißt nach der Kennung `filler` und nicht nach dem Spielnamen:
 * Der Name ist je nach Herkunft ein anderer („Filler" im Netz, „Farbduell" in
 * der App, siehe `APP_NAMEN` in `../index.ts`). Deshalb steht er in keinem
 * Text fest, sondern kommt als `{spiel}` aus `t('game.filler')`.
 *
 * `<b>…</b>` ist Fettschrift, die `mitFett` aus `screens/ClanTeile.ts`
 * zeichnet — so bleibt ein Absatz der Anleitung EIN Schlüssel, auch wenn sein
 * erstes Wort fett steht.
 */
export default {
  // Die vier Spielarten: Name auf der Kachel, Satz darunter.
  'filler.spielart.nebel': 'Nebel',
  'filler.spielart.nebel.text': 'Du siehst nur dein Gebiet und dessen Rand. Ideal zum Einstieg.',
  'filler.spielart.klar': 'Normal',
  'filler.spielart.klar.text': 'Das ganze Brett liegt offen. Der Standard: Reagiere auf deinen Gegner.',
  'filler.spielart.build': 'Build',
  'filler.spielart.build.text': 'Offenes Brett mit Mauern. Herausfordernd: Blockiere deinen Gegner.',
  'filler.spielart.extreme': 'Extreme',
  'filler.spielart.extreme.text': 'Großes Brett, sieben Farben, Sterne und viele Mauern. Der schwerste Modus.',
  'filler.spielart.wischen': '← wischen zum Wechseln →',

  // Menü und Suche
  'filler.fehler.suche': 'Die Suche ist fehlgeschlagen. Noch einmal versuchen?',
  'filler.fehler.sucheBeendet': 'Die Suche wurde beendet. Noch einmal versuchen?',
  'filler.fehler.tisch': 'Der Tisch ließ sich nicht aufmachen. Noch einmal versuchen?',
  'filler.spielerGerade.eins': '{n} Spieler gerade in {spiel}',
  'filler.spielerGerade.mehr': '{n} Spieler gerade in {spiel}',
  'filler.suche.titel': 'Gegner suchen',
  'filler.suche.abbrechen': 'Suche abbrechen',
  'filler.abbrechen': 'Abbrechen',
  'filler.menue.unter': '2 Spieler · {spielart}',
  'filler.menue.unterVier': '4 Spieler · {spielart}',
  'filler.menue.besetzung': 'Besetzung',
  'filler.besetzung.zwei': '1v1',
  'filler.besetzung.zwei.unter': 'zu zweit',
  'filler.besetzung.vier': '1v1v1v1',
  'filler.besetzung.vier.unter': 'jeder gegen jeden',
  'filler.menue.freunde': 'Freunde einladen',
  'filler.menue.bots': 'Gegen 3 Bots spielen',
  'filler.menue.vierSuche': 'Die Suche sammelt 30 Sekunden lang Mitspieler für einen Vierertisch.',
  'filler.zurueckZurSpielseite': 'Zurück zu allen Spielen',
  'filler.menue.suchen': 'Online Match suchen…',
  'filler.menue.bot': 'Gegen Bot spielen',
  'filler.menue.text': 'Färbe dein Gebiet um und schlucke, was daran grenzt.',
  'filler.menue.spielart': 'Spielart',
  'filler.menue.anleitung': 'Anleitung',
  'filler.menue.soSpieltMan': 'So spielt man {spiel}',
  'filler.menue.anleitungUnter': 'Regeln und die vier Spielarten',
  'filler.aufbau.titel': 'Tisch wird aufgebaut',
  'filler.aufbau.besetzt': '{besetzt} von {sitze} Plätzen besetzt',
  'filler.aufbau.verbindung': 'Verbindung wird aufgebaut…',
  'filler.vierer.titel': 'Vierertisch',
  'filler.vierer.plaetze': 'Plätze',
  'filler.vierer.start': 'Los geht es, sobald alle vier Plätze besetzt sind.',
  'filler.vierer.frei': 'Frei',
  'filler.vierer.bot': 'Bot',
  'filler.vierer.du': 'Du',
  'filler.vierer.botSetzen': 'Bot hinzufügen',
  'filler.vierer.botEntfernen': 'Entfernen',
  'filler.vierer.auffuellen': 'Freie Plätze mit Bots füllen',

  // Brett
  'filler.zurueck': 'Zurück',
  'filler.aufgeben': 'Aufgeben',
  'filler.aufgeben.frage': 'Aufgeben?',
  'filler.aufgeben.text': 'Die Partie ist dann verloren.',
  'filler.aufgeben.textVier': 'Du scheidest aus, die anderen spielen weiter. Zusehen kannst du trotzdem.',
  'filler.ausgeschieden': 'Ausgeschieden',
  'filler.mauer': 'Mauer',
  'filler.mauer.pause': 'Pause',
  'filler.mauer.zwischen': 'Mauer zwischen Feld {a} und {b}',
  'filler.mauer.gesperrt.eins': 'Mauern noch {n} Zug gesperrt',
  'filler.mauer.gesperrt.mehr': 'Mauern noch {n} Züge gesperrt',
  'filler.mauer.pauseVorlesen': 'Mauerpause nach der Doppelmauer, noch {rest} Mauern',
  'filler.mauer.bauenDoppel': 'Mauer bauen, noch {rest}, in diesem Zug noch {zug}',
  'filler.mauer.bauen': 'Mauer bauen, noch {rest}',
  'filler.farbe': 'Farbe {n}',
  'filler.hinweis.pause': 'Nach der Doppelmauer: nur Farbe',
  'filler.hinweis.zweiteMauer': 'Zweite Mauer oder Farbe wählen',
  'filler.hinweis.nochEineMauer': 'Noch eine Mauer oder Farbe',
  'filler.hinweis.kante': 'Kante antippen',
  'filler.hinweis.farbe': 'Farbe wählen',
  'filler.hinweis.autoEnde': 'Das Ergebnis steht fest – die Reviere werden verteilt',
  'filler.warten.bot': 'Bot ist am Zug',
  'filler.warten.mensch': 'Auf anderen Spieler warten',
  'filler.warten.vorlesen': ', bitte warten',
  'filler.spieler.du': 'Du',
  'filler.spieler.ki': 'KI',
  'filler.spieler.gegner': 'Gegner',

  // Abschluss
  'filler.ende.unentschieden': 'Unentschieden',
  'filler.ende.gewonnen': 'Gewonnen!',
  'filler.ende.verloren': 'Verloren',
  'filler.ende.selbstAufgegeben': 'Aufgegeben · ',
  'filler.ende.gegnerAufgegeben': 'Gegner hat aufgegeben · ',
  'filler.ende.felder': '{meine} zu {seine} Feldern',
  'filler.ende.punkte': '{meine} zu {seine} Punkten',
  'filler.ende.zuschlagIch':
    'Mit Zuschlag {meine} zu {seine}: Du hast {n} Punkte dazubekommen, weil dein Gegner angefangen hat.',
  'filler.ende.zuschlagGegner':
    'Mit Zuschlag {meine} zu {seine}: Dein Gegner hat {n} Punkte dazubekommen, weil du angefangen hast.',
  'filler.ende.vier': 'Du {meine} · Bestwert {beste} Punkte',
  'filler.ende.andererAufgegeben': '{name} hat aufgegeben · ',
  'filler.ende.gewinnt': '{name} gewinnt',
  'filler.ende.aufgegeben': '{name} hat aufgegeben.',

  // Anleitung
  'filler.regel.titel': 'Regeln',
  'filler.regel.eckfeld': 'Jeder Spieler bekommt zu Beginn ein Eckfeld.',
  'filler.regel.faerben':
    'Abwechselnd färbt man sein Gebiet in eine von sechs Farben (in Extreme sieben, zu viert neun) und nimmt dabei alle angrenzenden Felder dieser Farbe mit.',
  'filler.regel.gegnerfarbe': 'Die Farbe des Gegners darf man nicht wählen.',
  'filler.regel.ende': 
    'Die Partie endet, sobald der Sieg feststeht, spätestens wenn kein Feld mehr umkämpft ist. Felder, die dann nur noch ein Spieler erreicht, bekommt er; umkämpfte zählen für niemanden. Gewinnt drei Runden lang niemand ein Feld, ist ebenfalls Schluss; dann zählt der Punktestand.',
  'filler.regel.spielarten': 'Die vier Spielarten',
  'filler.regel.klar': 
    '<b>Normal</b> ist das Original: Das ganze Brett liegt offen. Anfangen ist hier ein Vorteil, deshalb bekommt der andere am Ende zwei Punkte dazu.',
  'filler.regel.nebel':
    '<b>Nebel</b> zeigt dir nur dein eigenes Gebiet und die Felder, die direkt daran grenzen. Alles andere liegt grau - auch für den Gegner. Wo ein aufgedecktes Feld an sein Gebiet stößt, steht eine weiße Kante.',
  'filler.regel.build':
    '<b>Build</b> spielt auf offenem Brett, gibt aber jedem sechs Mauern. Eine Mauer steht zwischen zwei Feldern und hält beide Seiten auf - auch dich. Du darfst pro Zug eine setzen und danach ganz normal färben; erst das Färben gibt ab. Die ersten neun Züge der Partie sind mauerfrei - das Schloss auf dem Knopf zählt sie herunter; ab dem fünften Zug des zweiten Spielers darf gebaut werden. Zum Ausgleich fürs Anfangen startet der zweite Spieler auf einem Stern: Das Feld zählt zwei Punkte und bringt ihm eine siebte Mauer. Und du darfst kein Feld einmauern: Eine Kante, nach der ein freies Feld für niemanden mehr erreichbar wäre, lässt sich nicht bebauen - jedes Feld bleibt bis zum Ende zu holen. Auch den Gegner kannst du nicht einsperren.',
  'filler.regel.extreme':
    '<b>Extreme</b> ist Build auf einem großen Brett (12 × 11) mit sieben Farben, acht Sternfeldern und zwanzig Mauern. Ein Stern ist ein normales Feld mit einem weißen Stern darauf: Wer es schluckt, bekommt dafür zwei Punkte statt einem und eine Mauer dazu. Du darfst bis zu zwei Mauern in einem Zug setzen - wer zwei setzt, darf im nächsten eigenen Zug keine bauen, nur färben. Mauerfrei sind hier die ersten drei Züge jedes Spielers. Ein Feld trägt höchstens zwei Mauern, der Brettrand zählt mit. Zu zweit hat der zweite Spieler statt des Startsterns zwei Mauern mehr.',
  'filler.regel.ziel': 'Ziel',
  'filler.regel.zielText': 
    'Wer am Ende die meisten Punkte hat, gewinnt. Jedes Feld zählt einen Punkt, ein Stern zwei.',
} satisfies Woerterbuch;
