import type { Woerterbuch } from '../woerterbuch';

/**
 * Deutsche Texte, Bereich „runner" — der Bildschirm von Pro-Subway
 * (screens/Runner.tsx). Der Name des Modus steht als `modus.prosubway` in
 * `spiele.ts`, die Boost-Karte „Startschild" in `kisten.ts`.
 *
 * Zahlen kommen schon formatiert in die Lücken (`zahl()`), Meter mit „m".
 */
export default {
  'runner.meter': '{n} m',
  'runner.magnet': 'Magnet {n}s',
  'runner.doppel': '×2 {n}s',
  'runner.schild': 'Schild',
  'runner.pause': 'Pause',
  'runner.los': 'LOS!',

  'runner.tagesliste': 'Tagesliste',
  'runner.tagesliste.unter': 'Beste Läufe heute',
  'runner.tagesliste.laedt': 'Wird geladen…',
  'runner.tagesliste.leer': 'Heute ist noch niemand gelaufen. Sei du es.',
  'runner.tagesliste.du.eins': 'Du: Platz {rang} · {punkte} Punkt',
  'runner.tagesliste.du.mehr': 'Du: Platz {rang} · {punkte} Punkte',
  'runner.zurueck': 'Zurück',

  'runner.rekord': 'Rekord: {punkte}',
  'runner.satz.hub': 'Renn, so weit du kommst. Gesammelte Münzen landen in deinem Hub-Konto.',
  'runner.satz.frei': 'Renn, so weit du kommst. Hindernisse: drüber, drunter oder daneben.',
  'runner.rest.eins': 'Heute noch {n} Hub-Münze möglich (max. {max} am Tag).',
  'runner.rest.mehr': 'Heute noch {n} Hub-Münzen möglich (max. {max} am Tag).',
  'runner.taste.spur': 'Spur',
  'runner.taste.springen': 'springen',
  'runner.taste.rutschen': 'rutschen',
  'runner.handy': 'Am Handy: wischen.',
  'runner.start': "Los geht's!",
  'runner.zurAuswahl': 'Zurück zur Auswahl',

  'runner.pause.stand.eins': '{meter} m · {muenzen} Münze',
  'runner.pause.stand.mehr': '{meter} m · {muenzen} Münzen',
  'runner.weiter': 'Weiter',
  'runner.neuStarten': 'Neu starten',

  'runner.ende.titel': 'Umgerannt!',
  'runner.ende.neuerRekord': 'Neuer Rekord!',
  'runner.ende.strecke': 'Strecke',
  'runner.ende.muenzen': 'Münzen',
  'runner.ende.punkte': 'Punkte',
  'runner.ende.bucht': 'Münzen werden gutgeschrieben…',
  'runner.ende.gutschrift.eins': '+{n} Münze im Hub-Konto',
  'runner.ende.gutschrift.mehr': '+{n} Münzen im Hub-Konto',
  'runner.ende.tageslimit': 'Tageslimit erreicht, morgen wieder',
  'runner.ende.keine': 'Keine Hub-Münzen diesmal',
  'runner.ende.platz': 'Platz {rang} in der heutigen Tagesliste',
  'runner.nochmal': 'Nochmal',
} satisfies Woerterbuch;
