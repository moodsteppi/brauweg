import type { Woerterbuch } from '../woerterbuch';

/**
 * Englische Texte, Bereich „golf-neu" — Gegenstück zu `de/golf-neu.ts`: die
 * neue Oberfläche von Golf hinter dem Schalter `?golf=neu`. Vollständig gegen
 * die deutsche Datei, sonst wird `i18n.test.ts` rot.
 *
 * Die Kursnamen bleiben, wie sie heißen (Burghof, Piratenbucht, Eisberg …):
 * Es sind Namen von Orten im Spiel, wie die Bahnnamen (Kopf von
 * `../sprachen.ts`). Der Satz darunter ist übersetzt.
 */
export default {
  // The new courses as modes (ids from game-golf).
  'spielart.golf.burghof.name': 'Burghof',
  'spielart.golf.burghof.text': 'Six holes between walls and gates, gentle ramps to warm up.',
  'spielart.golf.piratenbucht.name': 'Piratenbucht',
  'spielart.golf.piratenbucht.text': 'Sand, water and jetties. Hit too boldly and you go for a swim.',
  'spielart.golf.eisberg.name': 'Eisberg',
  'spielart.golf.eisberg.text': 'Slick ice, jumps and hollows. The tricky course.',
  // The two expert courses (since 06.12.2026).
  'spielart.golf.wolkeninseln.name': 'Wolkeninseln',
  'spielart.golf.wolkeninseln.text': 'Jumps and railless bridges high above the clouds. For pros.',
  'spielart.golf.vulkangipfel.name': 'Vulkangipfel',
  'spielart.golf.vulkangipfel.text': 'Basalt bridges over lava, stone turnstiles and a fire portal. The hardest course.',

  // General
  'golf.neu.schliessen': 'Close',
  'golf.neu.sitz.bot': 'Bot {n}',

  // Entry
  'golf.neu.einstieg.unter': '1-8 players · all at once · five new courses',
  'golf.neu.einstieg.text':
    'Mini golf in 3D, everyone at once on the same hole. Drag sideways to aim and down to wind up, let go and the ball rolls. Crates with abilities lie along the way. Whoever has the fewest strokes after all holes wins.',
  'golf.neu.einstieg.kurse': 'Course',
  'golf.neu.einstieg.keineKurse':
    'The new courses are not on this server yet. Use ?golf=alt to get back to the current golf.',
  'golf.neu.bots.kurs': 'You play the course {kurs}. Pick a different one on the previous page.',

  // Search
  'golf.neu.suche.restzeit.eins': '{n} second left',
  'golf.neu.suche.restzeit.mehr': '{n} seconds left',
  'golf.neu.suche.botsFuellen': 'When the time is up, the round starts. Bots take the open seats.',

  // Waiting room
  'golf.neu.wartesaal.verlassen': 'Leave group',
  'golf.neu.wartesaal.codeLabel': 'Join code {code}, tap to copy',
  'golf.neu.wartesaal.codeAntippen': 'Tap the code to copy it',
  'golf.neu.wartesaal.codeKopiert': 'Code copied',
  'golf.neu.wartesaal.teilen': 'Share link',
  'golf.neu.wartesaal.linkKopiert': 'Link copied',
  'golf.neu.wartesaal.farbeTippen': 'you · change colour',
  'golf.neu.wartesaal.gastgeber': 'starts',
  'golf.neu.wartesaal.kurs': 'Course',
  'golf.neu.wartesaal.gespielt':
    'You play the course {kurs}.',

  // Loading screen
  'golf.neu.laden.balken': 'Loading',
  'golf.neu.laden.bahn': 'Setting up the hole …',
  'golf.neu.laden.tisch': 'Getting the course ready …',
  'golf.neu.laden.buehne': 'Rolling out the hole …',
  'golf.neu.laden.abbrechen': 'Cancel',
  'golf.neu.buehne.fehler':
    'The 3D hole cannot be shown on this device right now. The round keeps running. Reload the page or leave the table with the X.',
  'golf.neu.buehne.draufsicht': '3D is not available on this device right now. You see the hole from above.',

  // Header
  'golf.neu.kopf.loch': 'Hole {loch}/{loecher} · Par {par}',
  'golf.neu.kopf.bahn': '{kurs} · {bahn}',
  'golf.neu.kopf.restzeit': 'Time left {zeit}',
  'golf.neu.kopf.spieler': 'Players and strokes',
  'golf.neu.kopf.du': 'You',
  'golf.neu.kopf.schild': '{name}: {schlaege} on this hole, {gesamt} in total',

  // During the round
  'golf.neu.spiel.zielhilfe': 'Drag sideways: aim · drag down: wind up',
  'golf.neu.spiel.uebersicht': 'Show the whole hole (hold)',
  'golf.neu.effekt.titel': 'Hole effect',

  // Leaving
  'golf.neu.verlassen.knopf': 'Leave round',
  'golf.neu.verlassen.titel': 'Leave the round?',
  'golf.neu.verlassen.text':
    'Your ball is taken out of the round and the others play on without you. You cannot come back to the table.',
  'golf.neu.verlassen.ja': 'Leave',
  'golf.neu.verlassen.nein': 'Keep playing',

  // Abilities to pick up
  'golf.neu.faehigkeit.turbo.name': 'Turbo',
  'golf.neu.faehigkeit.turbo.text': 'Your next stroke has a lot more power.',
  'golf.neu.faehigkeit.magnet.name': 'Magnet',
  'golf.neu.faehigkeit.magnet.text': 'On your next stroke the hole pulls your ball in.',
  'golf.neu.faehigkeit.geist.name': 'Ghost',
  'golf.neu.faehigkeit.geist.text': 'Your next stroke rolls straight through course walls.',
  'golf.neu.faehigkeit.schild.name': 'Shield',
  'golf.neu.faehigkeit.schild.text': 'Blocks the next disruption that would hit you.',
  'golf.neu.faehigkeit.bombe.name': 'Bomb',
  'golf.neu.faehigkeit.bombe.text': 'Aim like a stroke: knocks away every ball around the target spot.',
  'golf.neu.faehigkeit.eisblock.name': 'Ice block',
  'golf.neu.faehigkeit.eisblock.text': 'Freezes the best of the others. Their next stroke counts but does not move the ball.',
  'golf.neu.faehigkeit.klebefeld.name': 'Sticky patch',
  'golf.neu.faehigkeit.klebefeld.text': 'Aim like a stroke: puts a patch of sand on the target spot for a short time.',
  'golf.neu.faehigkeit.tausch.name': 'Swap',
  'golf.neu.faehigkeit.tausch.text': 'Your ball swaps places with the leader’s.',
  'golf.neu.faehigkeit.wirkt': 'active',
  'golf.neu.faehigkeit.zielband': 'Drag to aim the ability, let go to use it.',
  'golf.neu.faehigkeit.hinweis.schlag': 'Tap to arm',
  'golf.neu.faehigkeit.hinweis.scharf': 'works on the next stroke',
  'golf.neu.faehigkeit.hinweis.haelt': 'holds until it blocks something',
  'golf.neu.faehigkeit.hinweis.zielen': 'Tap, then aim like a stroke',
  'golf.neu.faehigkeit.hinweis.zielt': 'Let go to use it, tap to cancel',
  'golf.neu.faehigkeit.hinweis.sofort': 'Tap to use',
  'golf.neu.faehigkeit.hinweis.gesperrt': 'Cannot be used right now',
  'golf.neu.kraft.max': 'MAX',
  'golf.neu.zuschauen.text': "You're watching {name}",
  'golf.neu.zuschauen.vorher': 'Previous player',
  'golf.neu.zuschauen.weiter': 'Next player',
  // Why an ability cannot be used right now (`einsatzsperre` in the core).
  'golf.neu.faehigkeit.sperre.fuehrt': 'You are in the lead. Disruptions are for the chasers.',
  'golf.neu.faehigkeit.sperre.genutzt': 'One disruption per hole. Yours is already out.',
  'golf.neu.faehigkeit.sperre.keinZiel': 'There is nobody it could hit right now.',
  'golf.neu.faehigkeit.sperre.nichtJetzt': 'Cannot be used right now',
  'golf.neu.faehigkeit.sperre.schonScharf': 'Play the armed stroke first',
  'golf.neu.faehigkeit.eingefroren': 'Frozen! Your next stroke only breaks the ice.',

  // Scorecard between holes
  'golf.neu.score.titel': 'Hole {n}',
  'golf.neu.score.bahn': '{bahn} · Par {par}',
  'golf.neu.score.schlaege': 'Strokes',
  'golf.neu.score.naechsterEffekt': 'Next hole: {effekt}',

  // Final screen
  'golf.neu.abschluss.gewonnen': 'You won!',
  'golf.neu.abschluss.platz': 'Place {platz} of {von}',
  'golf.neu.abschluss.trophaeen': '{n} trophies',
  'golf.neu.abschluss.podest': 'Podium',
  'golf.neu.abschluss.tafel': 'All holes',
  'golf.neu.abschluss.spalte.platz': 'Place',
  'golf.neu.abschluss.schlaege.eins': '{n} stroke',
  'golf.neu.abschluss.schlaege.mehr': '{n} strokes',
  'golf.neu.abschluss.nochmal': 'Play again',

  // Rule sheet
  'golf.neu.regeln.titel': 'How to play golf',
  'golf.neu.regeln.reiter.spiel': 'Game',
  'golf.neu.regeln.reiter.faehigkeiten': 'Abilities',
  'golf.neu.regeln.reiter.effekte': 'Hole effects',
  'golf.neu.regeln.laeuftWeiter': 'The round keeps running in the background.',
  'golf.neu.regeln.spiel.ziel':
    'Get your ball into the hole with as few strokes as possible. Whoever has the lowest total after all holes wins.',
  'golf.neu.regeln.spiel.zielen':
    'Drag sideways on the course to turn the direction and down to wind up. Let go to hit. The dots on the ground show where the ball will roll.',
  'golf.neu.regeln.spiel.gleichzeitig':
    'Everyone plays at once. You hit as soon as your ball has stopped and wait for nobody. Balls can bump into each other.',
  'golf.neu.regeln.spiel.limit':
    'Every hole has a stroke limit and a time that runs in the medal at the top. Break the limit or run out of time and a penalty score is written down.',
  'golf.neu.regeln.spiel.wasser':
    'If your ball falls into the water, it is put back where you last hit it, and a penalty stroke is added.',
  'golf.neu.regeln.spiel.uebersicht': 'Hold the map button at the bottom left to see the whole hole from above.',
  'golf.neu.regeln.spiel.wertung':
    'Par is the number of strokes that counts as a good round on a hole. A birdie is one under, a bogey one over. The total number of strokes decides.',
  'golf.neu.regeln.faehigkeiten.einleitung':
    'There are crates on the new courses. When your ball rolls through one, you get an ability. You hold one at most and use it with the button at the bottom right whenever you like. The crate comes back after a short while.',
  'golf.neu.regeln.effekte.einleitung':
    'On the new courses and in fun mode every hole draws an effect that applies to everyone. It is announced when the hole starts and then stays at the top below the names.',
} satisfies Woerterbuch;
