import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „cup": der Neujahrscup (1.–7.1.2027),
 * Reiter „Cup" mit Rangliste, Boost-Plan und Regeln (screens/Cup.tsx).
 */
const cup: Woerterbuch = {
  'cup.titel': 'Neujahrscup',
  'cup.unterzeile': 'Das BroweGGames-Turnier · 1.–7. Januar',
  'cup.laedt': 'Der Cup wird geladen …',
  'cup.fehler': 'Der Cup ließ sich nicht laden.',
  'cup.nochmal': 'Erneut versuchen',
  'cup.probe': 'Probebetrieb: gewertet als {tag}',

  'cup.phase.vorher': 'Startet in',
  'cup.phase.laeuft': 'Tag {tag} von {von}',
  'cup.phase.vorbei': 'Endstand',
  'cup.phase.restTage.eins': 'noch {n} Tag',
  'cup.phase.restTage.mehr': 'noch {n} Tage',
  'cup.phase.letzterTag': 'letzter Tag',
  'cup.countdown': '{t} T · {h} Std · {m} Min',

  'cup.runden.eins': '{n} Runde',
  'cup.runden.mehr': '{n} Runden',
  'cup.dein.platz': 'Platz {platz}',
  'cup.dein.heute': '+{n} heute',
  'cup.dein.losgehts': 'Spiel eine Runde, und du stehst in der Rangliste.',
  'cup.dein.vorher': 'Ab dem 1. Januar bringt jede beendete Runde Pokale.',
  'cup.vorbei': 'Der Cup ist vorbei.',
  'cup.du': 'Du',

  'cup.ende.pokale': '+{n} Cup-Pokale',
  'cup.ende.plus': '+{n} für heute',
  'cup.ende.bleibt': 'Deine drei besten Runden in {spiel} bleiben',
  'cup.ende.runde': 'Diese Runde: {n} Pokale',
  'cup.ende.boost': 'Boost ×{f} heute',
  'cup.ende.unterzeile': 'Neujahrscup',

  'cup.stand.aria': '{n} von {von} Runden gespielt',
  'cup.alle.titel': 'Alle Cup-Spiele',
  'cup.lobby.boost': 'Heute Cup-Boost',
  'cup.verlauf.titel': 'Dein Verlauf',
  'cup.verlauf.leer': 'Noch keine Cup-Runde. Nach deiner ersten steht sie hier.',
  'cup.verlauf.fehler': 'Dein Verlauf ließ sich nicht laden.',
  'cup.verlauf.boost': 'Boost ×{f}',
  'cup.verlauf.ersetzt': 'zählt nicht mehr',
  'cup.verlauf.mehr': 'Mehr anzeigen',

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
  'cup.rangliste.leerVorher': 'Die Rangliste füllt sich ab dem 1. Januar.',
  'cup.rangliste.aria': 'Platz {platz}: {name}, {pokale} Pokale',

  'cup.spiele.platz': 'Platz {platz} von {von}',

  'cup.regeln.titel': 'So gibt es Pokale',
  'cup.regeln.1': 'Je Spiel und Tag zählen deine drei besten Runden. Wer mehr will, spielt andere Spiele.',
  'cup.regeln.2': 'Eine schwächere Runde nimmt nichts weg. Es gibt nur Plus.',
  'cup.regeln.3': 'Ein besserer Platz gibt mehr: 2 Pokale fürs Mitspielen, bis zu 8 dazu für Platz 1.',
  'cup.regeln.4': 'Mehr Gegner geben mehr. Bots und Gäste zählen halb, ohne menschliche Gegner gibt es die Hälfte.',
  'cup.regeln.5': 'Lange Spiele wie Skat zählen ×1,5, kurze wie {filler} ×0,5.',
  'cup.regeln.6': 'Geboostete Spiele geben ×1,5 oder ×2.',
  'cup.regeln.7': 'Gewertet wird vom 1. Januar, 0 Uhr, bis zum 7. Januar, 23:59 Uhr. Es zählt, wann die Runde endet.',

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
