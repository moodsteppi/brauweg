import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „cambio": der Cambio-Tisch (`screens/CambioTable.tsx`).
 * Vorher fest im Bildschirm, Wortlaut unverändert — bis auf „Du bist am Zug"
 * (stand dort als „Du ist am Zug").
 */
export default {
  'cambio.siegel.peekOwn': 'Eigenblick',
  'cambio.siegel.peekOther': 'Fernblick',
  'cambio.siegel.blindSwap': 'Blindtausch',
  'cambio.siegel.lookAndSwap': 'Spiegeltausch',

  'cambio.merken.start': 'Merke dir deine ersten zwei Karten',
  'cambio.merken.warten': 'Die Spieler merken sich ihre Karten',
  'cambio.merken.blick': 'Kurzer Spähblick',

  'cambio.verbinde': 'Verbinde mit dem Tisch…',
  'cambio.neueRunde': 'Neue Runde…',
  'cambio.zurueck': 'Zurück',
  'cambio.runde': 'Runde {nr} / {von}',

  'cambio.stapel.verdeckt.eins': 'Nachziehstapel, {n} Karte',
  'cambio.stapel.verdeckt.mehr': 'Nachziehstapel, {n} Karten',
  'cambio.stapel.ziehen': 'Ziehen',
  'cambio.stapel.offen': 'Ablagestapel',
  'cambio.gezogen': 'Gezogen',
  'cambio.platz.verdeckt': 'Verdeckter Platz {nr}',

  // Ein Zug bleibt „ein Zug", nicht „1 Zug" — so stand es vorher auch da.
  'cambio.ruf.offen.eins': '{name} hat gerufen - noch ein Zug',
  'cambio.ruf.offen.mehr': '{name} hat gerufen - noch {n} Züge',
  'cambio.tag.fertig': 'fertig',

  'cambio.punkte.eins': '{n} Punkt',
  'cambio.punkte.mehr': '{n} Punkte',

  'cambio.phase.aufgedeckt': 'Aufgedeckt',
  'cambio.phase.duAmZug': 'Du bist am Zug',
  'cambio.phase.andereAmZug': 'Mitspieler ist am Zug',
  'cambio.phase.turn': 'Ziehen, nehmen oder Cambio rufen',
  'cambio.phase.decide': 'Tauschen oder abwerfen',

  'cambio.aktion.peekOwn': 'Eine eigene Karte ansehen',
  'cambio.aktion.peekOther': 'Eine fremde Karte ansehen',
  'cambio.aktion.blindSwap': 'Zwei Karten blind tauschen',
  'cambio.aktion.lookAndSwap.entscheiden': 'Spiegeltausch auf denselben Platz oder verzichten',

  'cambio.wahl.offen': '{karte} vom Ablagestapel nehmen',
  'cambio.wahl.platzVon': '{name} · Platz {nr}',
  'cambio.wahl.nehmen': 'Offene nehmen',
  'cambio.wahl.eintauschen': 'Karte behalten',
  'cambio.wahl.peekOwn': 'Abwerfen & eigene ansehen',
  'cambio.wahl.peekOther': 'Abwerfen & fremde ansehen',
  'cambio.wahl.blindSwap': 'Abwerfen & blind tauschen',
  'cambio.wahl.lookAndSwap': 'Abwerfen & spiegeln',
  'cambio.wahl.kartenwahl': 'Karte wählen',
  'cambio.wahl.ersetzen': 'Welchen Platz ersetzt du?',
  'cambio.wahl.neu': 'Hierhin kommt {karte}.',
  'cambio.wahl.erste': 'Wähle die erste Karte.',
  'cambio.wahl.zweite': '{platz} gewählt. Tippe auf die zweite Karte zum Tauschen.',
  'cambio.wahl.eigene': 'Deine Karten',
  'cambio.wahl.tisch': 'Am Tisch wählen',

  'cambio.knopf.rufen': 'Cambio rufen',
  'cambio.knopf.abwerfen': 'Abwerfen',
  'cambio.knopf.nichtTauschen': 'Nicht tauschen',


  'cambio.zurufe.titel': 'Zurufe',
  'cambio.zurufe.text': 'Weitere Zurufe gibt es im Shop.',
  'cambio.allesKlar': 'Alles klar',

  'cambio.blatt.rufGut': '{name} rief Cambio: und lag vorn: null Punkte.',
  'cambio.blatt.rufSchlecht': '{name} rief Cambio: daneben, plus Strafpunkte.',
  'cambio.blatt.statt': '(statt {n})',
  'cambio.blatt.gesamt': 'Gesamtstand',
  'cambio.blatt.wenigIstGut': 'Wenig ist gut. Es gewinnt, wer am Ende am wenigsten hat.',
  'cambio.weiter': 'Weiter',
} satisfies Woerterbuch;
