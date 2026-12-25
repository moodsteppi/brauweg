import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „kart": Einstieg, Warteraum und Wertung (screens/Kartrennen.tsx).
 * Strecken und Cups stehen in spielarten.ts (`spielart.kart.…`).
 */
export default {
  'kart.laden': 'Die Strecke wird gestreut …',
  'kart.eckdaten': 'Burghof-Ring oder Wolkeninsel · 3 Runden · 1–8 Fahrer',
  'kart.allein': 'Allein gegen Bots',
  'kart.allein.text': 'Pokale mit Sternen oder ein Rennen auf jeder Strecke',
  'kart.zeitfahren': 'Zeitfahren',
  'kart.zeitfahren.text': 'Allein gegen die Uhr — deine Bestzeit fährt als Geist mit',
  'kart.tisch.text': 'Freunde kommen mit dem Tischcode dazu, freie Plätze füllen Bots',
  'kart.fahrerzahl': 'Fahrerzahl',
  'kart.fahrer': 'Fahrer {n}',
  'kart.deinTisch': 'Dein Kart-Tisch',
  'kart.aufstellung': 'Startaufstellung',
  'kart.wirklich': 'Wirklich verlassen?',
  'kart.kopf.cup': '{cup} · Rennen {n} von {von}',
  'kart.kopf.online': 'Online · {n} Runden',
  'kart.warte.eins': 'Warte auf {n} Fahrer …',
  'kart.warte.mehr': 'Warte auf {n} Fahrer …',
  'kart.gleichLos': 'Gleich geht’s los …',
  'kart.verlassen': 'Verlassen',
  'kart.endwertung': 'Endwertung',
  'kart.nachRennen': 'Nach Rennen {n} von {von}',
  'kart.cupGewonnen': '{cup} gewonnen!',
  'kart.zwischenwertung': 'Zwischenwertung',
  'kart.naechstes': 'Nächstes Rennen: {strecke}',
  'kart.gleichWeiter': 'Gleich geht’s weiter …',
  'kart.weiter': 'Weiter',
  'kart.cupVerlassen': 'Cup verlassen',
  'kart.endstand': 'Endstand',
  'kart.imZiel': 'Ziel! Die anderen fahren noch …',
  'kart.gewonnen': 'Gewonnen!',

  // Spielstile der Kartteile (minispiele/kart/baukasten.ts), im Shop und in der Wahl vor dem Rennen
  'kart.stil.ausgewogen': 'Ausgewogen',
  'kart.stil.eisbrecher': 'Schwer und schnell, träge in Kurven',
  'kart.stil.federflitzer': 'Leicht und wendig',
  'kart.stil.goldfisch': 'Für lange Geraden',
  'kart.stil.schlitten': 'Zieht kräftig an',
  'kart.stil.ballon': 'Griffig im Anzug, wiegt mehr',
  'kart.stil.slick': 'Schnell und kurvenfest, zäh beim Anfahren',
  'kart.stil.goldfelge': 'Flink, aber rutschig',
  'kart.stil.moewe': 'Mehr Tempo, weniger Kurve',
  'kart.stil.drachen': 'Leicht und spritzig',
  'kart.stil.regenbogen': 'Kurvenstark',
} satisfies Woerterbuch;
