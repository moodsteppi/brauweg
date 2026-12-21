import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „cup": der BroweGGames-Cup (Weihnachten 2026),
 * Reiter „Cup" mit Rangliste, Boost-Plan und Regeln (screens/Cup.tsx).
 */
const cup: Woerterbuch = {
  'cup.titel': 'BroweGGames-Cup',
  'cup.unterzeile': 'Das Weihnachtsturnier · 24.–31.12.',
  'cup.laedt': 'Der Cup wird geladen …',
  'cup.fehler': 'Der Cup lässt sich gerade nicht laden. Zieh gleich noch einmal.',
  'cup.nochmal': 'Neu laden',
  'cup.probe': 'Probebetrieb: gewertet als {tag}',

  'cup.phase.vorher': 'Startet in',
  'cup.phase.laeuft': 'Tag {tag} von 8',
  'cup.phase.vorbei': 'Endstand',
  'cup.phase.restTage.eins': 'noch {n} Tag',
  'cup.phase.restTage.mehr': 'noch {n} Tage',
  'cup.phase.letzterTag': 'letzter Tag',
  'cup.countdown': '{t} T · {h} Std · {m} Min',

  'cup.pokale': 'Pokale',
  'cup.pokaleKurz.eins': '{n} Pokal',
  'cup.pokaleKurz.mehr': '{n} Pokale',
  'cup.runden.eins': '{n} Runde',
  'cup.runden.mehr': '{n} Runden',
  'cup.dein.titel': 'Dein Cup',
  'cup.dein.platz': 'Platz {platz}',
  'cup.dein.ohnePlatz': 'Noch kein Platz',
  'cup.dein.heute': '+{n} heute',
  'cup.dein.losgehts': 'Spiel eine Runde, und du stehst in der Rangliste.',
  'cup.dein.vorher': 'Ab dem 24.12. bringt jede beendete Runde Pokale.',
  'cup.du': 'Du',

  'cup.ende.pokale': '+{n} Cup-Pokale',
  'cup.ende.boost': 'Boost ×{f} heute',
  'cup.ende.unterzeile': 'BroweGGames-Cup',

  'cup.gast.titel': 'Als Gast nicht in der Rangliste',
  'cup.gast.text': 'Deine Pokale zählen erst mit eigenem Konto. Leg es jetzt an, dann stehst du sofort mit allen gesammelten Pokalen drin.',
  'cup.gast.gesammelt': 'Schon gesammelt:',
  'cup.gast.knopf': 'Konto anlegen',

  'cup.boost.heute': 'Heute geboostet',
  'cup.boost.start': 'Zum Start geboostet',
  'cup.boost.spielen': 'Jetzt spielen',
  'cup.boost.faktor': '×{f}',
  'cup.boost.plan': 'Boost-Plan',
  'cup.boost.morgen': 'Morgen',
  'cup.boost.heuteMarke': 'Heute',
  'cup.boost.vorbei': 'Vorbei',

  'cup.rangliste.titel': 'Rangliste',
  'cup.rangliste.teilnehmer.eins': '{n} Teilnehmer',
  'cup.rangliste.teilnehmer.mehr': '{n} Teilnehmer',
  'cup.rangliste.leer': 'Noch hat niemand Pokale. Die erste Runde holt Platz 1.',
  'cup.rangliste.leerVorher': 'Die Rangliste füllt sich ab dem 24.12.',
  'cup.rangliste.aria': 'Platz {platz}: {name}, {pokale} Pokale',

  'cup.spiele.titel': 'Deine Spiele im Cup',
  'cup.spiele.platz': 'Platz {platz} von {von}',
  'cup.spiele.leer': 'Sobald du eine Runde beendest, siehst du hier deinen Platz je Spiel.',

  'cup.regeln.titel': 'So gibt es Pokale',
  'cup.regeln.1': 'Jede beendete Runde in einem Spiel gibt Pokale, mindestens 1. Es gibt nur Plus, nie Minus.',
  'cup.regeln.2': 'Ein besserer Platz gibt mehr: 2 Pokale fürs Mitspielen, bis zu 8 dazu für Platz 1.',
  'cup.regeln.3': 'Mehr Gegner geben mehr. Bots und Gäste zählen halb so viel wie ein Mensch, ein Tisch ganz ohne menschliche Gegner gibt die Hälfte.',
  'cup.regeln.4': 'Lange Spiele wie Doppelkopf, Skat und Zauberer zählen ×1,5, kurze wie Filler ×0,5.',
  'cup.regeln.5': 'Geboostete Spiele geben ×1,5 oder ×2.',
  'cup.regeln.6': 'Je Spiel und Tag zählen die ersten 10 Runden voll, die nächsten 10 halb, danach ein Viertel.',
  'cup.regeln.7': 'Gewertet wird vom 24.12., 0 Uhr, bis zum 31.12., 23:59 Uhr.',

  'cup.tag.0': 'So',
  'cup.tag.1': 'Mo',
  'cup.tag.2': 'Di',
  'cup.tag.3': 'Mi',
  'cup.tag.4': 'Do',
  'cup.tag.5': 'Fr',
  'cup.tag.6': 'Sa',
  'cup.datum': '{wt} {d}.{m}.',
};

export default cup;
