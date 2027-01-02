import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „eiland": Menü, Suche und Karte von Eiland
 * (`screens/Eiland.tsx`). Wortlaut unverändert aus dem Bildschirm.
 *
 * `<b>…</b>` ist Fettschrift, die `mitFett` aus `ClanTeile.ts` zeichnet — so
 * bleibt ein Regelsatz EIN Schlüssel, auch wenn ein Wort darin fett steht.
 * Der Spielname „Eiland" ist ein Eigenname und steht in jeder Sprache so da.
 */
export default {
  // Menü und Suche
  'eiland.fehler.suche': 'Die Suche ist fehlgeschlagen. Noch einmal versuchen?',
  'eiland.fehler.sucheBeendet': 'Die Suche wurde beendet. Noch einmal versuchen?',
  'eiland.fehler.tisch': 'Der Tisch ließ sich nicht aufmachen. Noch einmal versuchen?',
  'eiland.spielerGerade.eins': '{n} Spieler gerade in Eiland',
  'eiland.spielerGerade.mehr': '{n} Spieler gerade in Eiland',
  'eiland.suche.titel': 'Gegner suchen',
  'eiland.suche.unter': 'Eiland · Online Match',
  'eiland.suche.abbrechen': 'Suche abbrechen',
  'eiland.abbrechen': 'Abbrechen',
  'eiland.menue.unter': '2 Spieler · ihr zieht gleichzeitig',
  'eiland.zurueckZurSpielseite': 'Zurück zu allen Spielen',
  'eiland.menue.text':
    'Nimm Land, sammle Ornamente und komm dem anderen zuvor. Ihr setzt gleichzeitig - und wer dasselbe Feld will, muss mehr bieten.',
  'eiland.anleitung': 'Anleitung',
  'eiland.anleitung.titel': 'So spielt man Eiland',
  'eiland.anleitung.unter': 'Regeln und Ornamente',

  // Tisch wird aufgebaut
  'eiland.aufbau.titel': 'Tisch wird aufgebaut',
  'eiland.aufbau.besetzt': '{besetzt} von {plaetze} Plätzen besetzt',
  'eiland.aufbau.verbindung': 'Verbindung wird aufgebaut…',

  // Karte
  'eiland.zurueck': 'Zurück',
  // Am Tisch steht nur die Zahl; das hier liest das Vorlesegerät.
  'eiland.runde.aria': 'Runde {n}',
  'eiland.zugSteht': 'Dein Zug steht.',
  'eiland.gesetzt.eins': 'Eine Kachel gesetzt',
  'eiland.gesetzt.mehr': '{n} Kacheln gesetzt',
  'eiland.wartetAufGegner': 'Warten auf den Gegner…',
  'eiland.offen.eins': 'Noch eine Kachel',
  'eiland.offen.mehr': 'Noch {n} Kacheln',
  'eiland.wirdGesendet': 'Wird gesendet…',
  'eiland.passen': 'Passen',
  'eiland.abgeben': 'Abgeben',
  'eiland.zuruecksetzen': 'Zurücksetzen',

  // Felder für Vorlesegeräte; die Teile stehen durch Komma getrennt hintereinander.
  'eiland.feld.wasser': 'Wasser',
  'eiland.feld.berg': 'Berg',
  'eiland.feld.wiese': 'Wiese',
  'eiland.feld.fluss': 'Fluss',
  'eiland.feld.frei': 'frei',
  'eiland.feld.eigen': 'dein Gebiet',
  'eiland.feld.fremd': 'gegnerisches Gebiet',
  'eiland.feld.umkaempft': 'umkämpft',
  'eiland.feld.befestigt': 'befestigt',
  'eiland.feld.bruecke': 'mit Brücke',
  'eiland.feld.halbeBruecke': 'Brücke halb gebaut',
  'eiland.feld.kacheln.eins': 'eine Kachel gelegt',
  'eiland.feld.kacheln.mehr': '{n} Kacheln gelegt',
  'eiland.feld.stadt': 'Stadt',
  'eiland.feld.brunnen': 'Brunnen',
  'eiland.feld.bauStadt': 'mit eingesammelter Stadt',
  'eiland.feld.bauBrunnen': 'mit eingesammeltem Brunnen',

  // Spielerstand und Abschluss
  'eiland.du': 'Du',
  'eiland.ki': 'KI',
  'eiland.gegner': 'Gegner',
  'eiland.jeRunde': '{n} Felder je Runde',
  'eiland.haeuser.eins': '{n} Haus',
  'eiland.haeuser.mehr': '{n} Häuser',
  'eiland.hatAbgegeben': 'hat abgegeben',
  'eiland.unentschieden': 'Unentschieden',
  'eiland.gewonnen': 'Gewonnen!',
  'eiland.verloren': 'Verloren',
  'eiland.ergebnis': '{meine} zu {seine} Feldern',

  // Regelblatt
  'eiland.regel.titel': 'Regeln',
  'eiland.regel.start': 'Jeder startet in seiner Ecke der Insel. Die Ecke ist befestigt und gehört ihm für immer.',
  'eiland.regel.runde':
    'Jede Runde bekommst du Kacheln: zwei, und eine mehr für jedes Ornament auf deinem Land, höchstens sechs. Du verteilst sie auf Felder an deinem Rand und auf dein eigenes Land - auch mehrere auf dasselbe Feld. Was du nicht setzt, verfällt.',
  'eiland.regel.grenze':
    'Wasser und Berge gehören niemandem. Ein freies Feld kostet eine Kachel, ein Flussfeld zwei - dort entsteht eine Brücke. Zählt auf einem Fluss nur eine einzige Kachel, und es ist deine, bleibt sie als halbe Brücke liegen: Solange das Feld an dein Land grenzt, reicht dir später eine weitere. Steht dort schon die halbe Brücke des anderen, verfällt deine einzelne Kachel.',
  'eiland.regel.kette':
    'Ein freies Feld direkt hinter deinem Rand darfst du mitnehmen, wenn du in derselben Runde auch auf das Feld davor setzt. Es zählt nur, wenn du das vordere bekommst. Nehmen sich zwei solche Kacheln gegenseitig das vordere Feld weg, zählt keine von beiden. Weiter reicht ein Zug nicht.',
  'eiland.regel.gleichzeitig':
    'Ihr setzt <b>gleichzeitig</b>, ohne die Kacheln des anderen zu sehen. Wer auf ein freies Feld mehr setzt, nimmt es. Bei Gleichstand wird es <b>umkämpft</b> - halb und halb, bis einer mehr setzt als der andere.',
  'eiland.regel.erobern':
    'Gegnerisches Land wehrt sich mit einer Kachel und mit allem, was sein Besitzer in dieser Runde draufgelegt hat. Wer <b>mehr</b> setzt, erobert es - samt Ornament. Eine Brücke wehrt sich nicht von selbst.',
  'eiland.regel.verstaerken':
    'Zwei Kacheln auf ein eigenes Feld <b>befestigen</b> es, wenn es in dieser Runde nicht angegriffen wird. Ein freies Feld ist sofort befestigt, wenn du zwei darauf setzt und dort keine Kachel des anderen zählt. Befestigtes Land kann niemand mehr erobern. Brücken lassen sich nicht befestigen.',
  'eiland.regel.ende':
    'Erreicht keiner mehr etwas vom anderen, wird der Rest verteilt: Jeder bekommt, was nur er erreicht. Die Partie endet auch, sobald der Sieg feststeht.',
  'eiland.regel.ornamente.titel': 'Ornamente',
  'eiland.regel.ornamente':
    'Städte und Brunnen liegen verstreut auf der Insel. Wer das Feld nimmt, auf dem eines steht, bekommt von da an eine Kachel mehr je Runde - bis es erobert wird. Für jedes eingenommene rückt ein neues nach.',
  'eiland.regel.ziel.titel': 'Ziel',
  'eiland.regel.ziel': 'Wer am Ende die meisten Felder hält, gewinnt.',
} satisfies Woerterbuch;
