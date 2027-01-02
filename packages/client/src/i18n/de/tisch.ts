import type { Woerterbuch } from '../woerterbuch';

/** Deutsche Texte, Bereich „tisch". Umgezogen aus dem alten i18n.ts, Wortlaut unverändert. */
export default {
  'phase.vorbehalt': 'Vorbehalte',
  'phase.armutExchange': 'Armut',
  'phase.playing': 'Stiche',
  'phase.finished': 'Abgerechnet',
  'phase.redeal': 'Neu geben',
  // Zauberer
  'phase.trump': 'Trumpf wird bestimmt',
  'phase.bidding': 'Ansagen',

  'spielart.normal': 'Normalspiel',
  'spielart.hochzeit': 'Hochzeit',
  'spielart.armut': 'Armut',
  'spielart.solo.suitC': 'Kreuz-Solo',
  'spielart.solo.suitS': 'Pik-Solo',
  'spielart.solo.suitH': 'Herz-Solo',
  'spielart.solo.suitD': 'Karo-Solo',
  'spielart.solo.queens': 'Damensolo',
  'spielart.solo.jacks': 'Bubensolo',
  'spielart.solo.fleshless': 'Fleischlos',

  /*
   * Die gemeinsamen Bausteine des Spieltisches (`tisch/`): Wartebereich,
   * Letzter Stich, Regelblatt, Partie-Ende, Beitrittsanfragen. Sie gelten für
   * JEDES Kartenspiel; standen bis zur englischen Fassung fest im Bildschirm.
   * Platzhalter in geschweiften Klammern füllt `tf()` (`../einsetzen.ts`).
   */
  'tisch.verbindung.stellt': 'Verbindung wird wiederhergestellt…',
  'tisch.verbindung.keine': 'Keine Verbindung',
  'tisch.verbindung.verbinde': 'Verbinde…',
  'tisch.verbindung.neu': 'Neu verbinden',
  'tisch.verbindung.aufbau': 'Tisch wird aufgebaut',
  'tisch.pause.pausierenFehler': 'Das Pausieren hat nicht geklappt. Bitte versuch es noch einmal.',
  'tisch.pause.fortsetzenFehler': 'Das Fortsetzen hat nicht geklappt. Bitte versuch es noch einmal.',
  'tisch.laedt': 'Tisch wird geladen…',
  'tisch.zurueck': 'Zurück',
  'tisch.schliessen': 'Schließen',
  'tisch.regelnAnsehen': 'Tischregeln ansehen',
  'tisch.bot': 'Bot',
  'tisch.botNummer': 'Bot {nummer}',
  'tisch.frei': 'frei',
  'tisch.ausgestiegen': 'ausgestiegen',
  'tisch.stichzahl': '{anzahl} Stiche gewonnen',
  /** Punktestand am Namensschild des neuen Kartentischs (kartentisch/). */
  'tisch.punkteKurz': '{punkte} Pkt.',
  'tisch.amZug': 'am Zug',
  'tisch.vorgemerkt': 'Vorgemerkt',
  'tisch.sticht': 'Sticht',
  'tisch.gast': 'Ein Gast spielt mit - diese Runde zählt nicht für die Rangliste.',

  'tisch.letzterStich': 'Letzter Stich',
  'tisch.letzterStich.an': 'Ging an {name}.',

  // Regelknopf und Regelblatt am Online-Tisch (tisch-regeln/TischRegeln.tsx)
  'tisch.regeln.knopf': 'Regeln',
  'tisch.regeln.verstanden': 'Verstanden',
  'tisch.regeln.titel': 'Regeln an diesem Tisch',
  'tisch.regeln.fehler': 'Die Regeln ließen sich nicht laden.',
  'tisch.regeln.keine': 'Keine Sonderregeln. Es gilt das Grundspiel.',
  'tisch.regeln.an': '{an} von {gesamt} Regeln an.',

  'tisch.botStaerke': 'Bot-Stärke',
  'tisch.botStaerke.hinweis': 'Gilt für alle Bots an diesem Tisch.',
  'tisch.botStufe.anfaenger': 'Anfänger',
  'tisch.botStufe.standard': 'Standard',
  'tisch.botStufe.experte': 'Experte',
  'tisch.botStufe.genie': 'Genie',
  'tisch.botStufe.standard.text':
    'Solider Vereinsspieler: spielt Ässe früh, hält Trümpfe, schmiert dem Partner. Sagt nichts an.',
  'tisch.botStufe.experte.text':
    'Zählt mit, was schon gespielt wurde, zieht bei starkem Blatt die Trümpfe und sagt Re oder Kontra an, wenn die Hand es trägt.',
  'tisch.botStufe.genie.text':
    'Rechnet vor jedem Zug viele mögliche Kartenverteilungen durch und legt die Karte mit dem besten Ergebnis. Sagt an und spielt Soli, wenn die Rechnung es trägt. Sehr stark.',
  'tisch.botStufe.skat.standard.text':
    'Rechnet kurz: zieht ein paar mögliche Kartenverteilungen und spielt darauf die beste Karte. Reizt, drückt und spielt auch Grand und Null.',
  'tisch.botStufe.skat.experte.text':
    'Rechnet gründlicher, mit mehr Kartenverteilungen. Sagt Kontra und Re, wenn die Rechnung es trägt.',
  'tisch.botStufe.skat.genie.text':
    'Rechnet vor jedem Zug viele mögliche Kartenverteilungen durch, beim Reizen jede Spielart samt Hand. Sehr stark.',
  'tisch.botStufe.wizard.standard.text':
    'Spielt die Runde vor Ansage und Karte ein paarmal mit möglichen Kartenverteilungen durch.',
  'tisch.botStufe.wizard.experte.text':
    'Spielt die Runde vor jeder Ansage und jeder Karte öfter durch.',
  'tisch.botStufe.wizard.genie.text':
    'Spielt die Runde vor jeder Ansage und Karte viele Male durch und wählt, was im Mittel am meisten bringt. Sehr stark.',
  'tisch.botStufe.cambio.standard.text':
    'Merkt sich den Ablagestapel und schätzt verdeckte Karten danach. Ruft Cambio nach Gefühl.',
  'tisch.botStufe.cambio.experte.text':
    'Merkt sich alles und rechnet kurz nach, ob sich der Ruf lohnt.',
  'tisch.botStufe.cambio.genie.text':
    'Merkt sich alles und ruft erst, wenn der Ruf in fast allen durchgerechneten Fällen gelingt.',

  'tisch.warten.titel': 'Wartet auf Mitspieler',
  'tisch.warten.voll': 'Alle Plätze belegt, es geht gleich los…',
  'tisch.warten.nochEiner': 'Noch ein Spieler · {runden} Runden',
  'tisch.warten.nochMehr': 'Noch {anzahl} Spieler · {runden} Runden',
  'tisch.warten.botSetzen': '+ Bot',
  'tisch.warten.botSetztSich': 'Bot setzt sich…',
  'tisch.warten.botEntfernen': 'entfernen',
  'tisch.warten.botStehtAuf': 'Bot steht auf…',
  'tisch.warten.hinweisOeffentlich':
    'Andere finden den Tisch in der Lobby - oder fülle freie Plätze mit Bots. Sobald alle Plätze belegt sind, geht es los.',
  'tisch.warten.hinweisPrivat':
    'Wer beitreten will, lässt der Gastgeber herein - freie Plätze lassen sich auch mit Bots füllen. Sobald alle Plätze belegt sind, geht es los.',

  'tisch.ende.titel': 'Partie beendet',
  'tisch.ende.runden': '{runden} Runden gespielt.',
  'tisch.ende.eineRunde': 'Eine Runde gespielt.',
  'tisch.ende.ausgestiegen': 'Ein Mitspieler ist gegangen, deshalb endet die Partie hier.',
  'tisch.ende.selbstAusgestiegen': 'Du giltst als ausgestiegen, deshalb endet die Partie hier.',
  'tisch.ende.vorzeitig': 'Die Partie wurde vorzeitig beendet.',
  'tisch.vorbei.partie': 'Diese Partie ist vorbei',
  'tisch.vorbei.tisch': 'Dieser Tisch ist geschlossen',
  'tisch.ende.platz': 'Platz {platz}',
  'tisch.ende.trophaeen': 'Trophäen',
  'tisch.ende.gewertet': 'Trophäen sind gutgeschrieben. Dein Stand steht im Profil.',
  'tisch.ende.ungewertet': 'Keine Trophäen: Diese Partie zählt nicht für die Rangliste.',
  'tisch.ende.zurLobby': 'Zurück zur Lobby',

  'tisch.zuruf': 'Zuruf',
  'tisch.zuruf.gesperrt': 'Gesperrte Zurufe gibt es im Shop.',
  // Nur in der App (tisch/zuruf-weg.ts): dort verkauft der Shop keine Zurufe.
  'tisch.zuruf.spind': 'Weitere Zurufe gibt es gegen Münzen in deinem Profil: im Spind unter „Zurufe“.',
  'tisch.zuruf.zu': 'Weitere Zurufe sind noch nicht freigeschaltet.',

  'tisch.anfragen': 'Beitrittsanfragen',
  'tisch.anfragen.titel': 'Möchten mitspielen',
  'tisch.anfragen.zusagen': 'Zusagen',
  'tisch.anfragen.ablehnen': 'Ablehnen',
  'tisch.anfragen.fehler': 'Das hat nicht geklappt.',
  'tisch.anfrage.gesendet': 'Anfrage gesendet',
  'tisch.anfrage.leiderNicht': 'Leider nicht',
  'tisch.anfrage.privat': '{spiel} · privater Tisch',
  'tisch.anfrage.zurueckziehen': 'Anfrage zurückziehen',
  'tisch.anfrage.warte': 'Warte auf Zusage',
  'tisch.anfrage.abgelehnt': 'Abgelehnt',
  'tisch.anfrage.gastgeber': 'Der Gastgeber',
  'tisch.anfrage.abgelehntText': '{wer} hat abgelehnt - oder der Tisch ist inzwischen voll.',
  'tisch.anfrage.warteText': '{wer} muss dich hereinlassen. Sobald die Zusage kommt, geht es an den Tisch.',
  'tisch.einladen.knopf': 'Freund einladen',
  'tisch.einladen.titel': 'Freund einladen',
  'tisch.einladen.hinweis': 'Dein Freund bekommt eine Mitteilung aufs Handy und kann sich direkt an den Tisch setzen.',
  'tisch.einladen.leer': 'Noch keine Freunde. Füge Mitspieler über ihr Profil hinzu.',
  'tisch.einladen.einladen': 'Einladen',
  'tisch.einladen.laeuft': 'Lädt ein…',
  'tisch.einladen.benachrichtigt': 'wurde benachrichtigt',
  'tisch.einladen.nichtErreichbar': 'nicht erreichbar (keine App)',
  'tisch.einladen.fehler': 'Hat nicht geklappt',
  'tisch.einladen.schliessen': 'Fertig',
  'tisch.vertreten.knopf': 'Bot übernimmt',
  'tisch.vertreten.an': 'Bot spielt für dich',

  // Austeilen (DealCeremony.tsx)
  'tisch.geben.mischen.eins': 'Sammeln · Mischen · {n} Karte',
  'tisch.geben.mischen.mehr': 'Sammeln · Mischen · {n} Karten',
  'tisch.geben.austeilen': 'Austeilen…',

  // Mehrere Spiele mit eigenem Tisch (Schwimmen, DreckBro, Bro Bluff, Kegeln, Würfelglanz, Kart, BroLegends)
  'tisch.online.du': 'Du',
  'tisch.online.spieler': 'Spieler {n}',
  'tisch.online.tischcode': 'Tischcode',
  'tisch.online.beitreten': 'Beitreten',
  'tisch.online.spielerzahl': 'Spielerzahl',
  'tisch.online.fehlerOeffnen': 'Der Tisch ließ sich nicht öffnen. Bitte versuche es erneut.',
  'tisch.online.verbinde': 'Verbinde mit dem Tisch…',
  'tisch.online.zurSpielauswahl': 'Zur Spielauswahl',
  'tisch.online.sammelt': 'Die Runde sammelt sich',
  'tisch.online.freierPlatz': 'Freier Platz',
  'tisch.online.entfernen': 'Entfernen',
  'tisch.online.mitBot': 'Mit Bot füllen',
  'tisch.online.botRein': 'Bot rein',
  'tisch.online.da': 'da',
  'tisch.online.starten': 'Mit den Anwesenden starten',
  'tisch.online.verlassen': 'Tisch verlassen',
  'tisch.online.nichtDabei': 'Du sitzt an diesem Tisch nicht mit.',
  'tisch.online.tischFuer': 'Tisch für {n} öffnen',
} satisfies Woerterbuch;
