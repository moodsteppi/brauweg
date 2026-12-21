import type { Woerterbuch } from '../woerterbuch';

/** English texts, area "cup": the BroweGGames Cup (Christmas 2026), see screens/Cup.tsx. */
const cup: Woerterbuch = {
  'cup.titel': 'BroweGGames Cup',
  'cup.unterzeile': 'The Christmas tournament · Dec 24–31',
  'cup.laedt': 'Loading the cup …',
  'cup.fehler': 'The cup can’t be loaded right now. Try again in a moment.',
  'cup.nochmal': 'Reload',
  'cup.probe': 'Test mode: counted as {tag}',

  'cup.phase.vorher': 'Starts in',
  'cup.phase.laeuft': 'Day {tag} of 8',
  'cup.phase.vorbei': 'Final standings',
  'cup.phase.restTage.eins': '{n} day left',
  'cup.phase.restTage.mehr': '{n} days left',
  'cup.phase.letzterTag': 'last day',
  'cup.countdown': '{t} d · {h} h · {m} min',

  'cup.pokale': 'Trophies',
  'cup.pokaleKurz.eins': '{n} trophy',
  'cup.pokaleKurz.mehr': '{n} trophies',
  'cup.runden.eins': '{n} round',
  'cup.runden.mehr': '{n} rounds',
  'cup.dein.titel': 'Your cup',
  'cup.dein.platz': 'Rank {platz}',
  'cup.dein.ohnePlatz': 'Not ranked yet',
  'cup.dein.heute': '+{n} today',
  'cup.dein.losgehts': 'Play one round and you are on the leaderboard.',
  'cup.dein.vorher': 'From Dec 24, every finished round earns trophies.',
  'cup.du': 'You',

  'cup.ende.pokale': '+{n} cup trophies',
  'cup.ende.boost': 'Boost ×{f} today',
  'cup.ende.unterzeile': 'BroweGGames Cup',

  'cup.gast.titel': 'Guests are not on the leaderboard',
  'cup.gast.text': 'Your trophies count once you have an account. Create it now and you are in right away, with everything you collected.',
  'cup.gast.gesammelt': 'Collected so far:',
  'cup.gast.knopf': 'Create account',

  'cup.boost.heute': 'Boosted today',
  'cup.boost.start': 'Boosted at the start',
  'cup.boost.spielen': 'Play now',
  'cup.boost.faktor': '×{f}',
  'cup.boost.plan': 'Boost plan',
  'cup.boost.morgen': 'Tomorrow',
  'cup.boost.heuteMarke': 'Today',
  'cup.boost.vorbei': 'Over',

  'cup.rangliste.titel': 'Leaderboard',
  'cup.rangliste.teilnehmer.eins': '{n} player',
  'cup.rangliste.teilnehmer.mehr': '{n} players',
  'cup.rangliste.leer': 'No trophies yet. The first round takes rank 1.',
  'cup.rangliste.leerVorher': 'The leaderboard fills up from Dec 24.',
  'cup.rangliste.aria': 'Rank {platz}: {name}, {pokale} trophies',

  'cup.spiele.titel': 'Your games in the cup',
  'cup.spiele.platz': 'Rank {platz} of {von}',
  'cup.spiele.leer': 'Finish a round and you will see your rank per game here.',

  'cup.regeln.titel': 'How to earn trophies',
  'cup.regeln.1': 'Every finished round of a game earns trophies, at least 1. Only plus, never minus.',
  'cup.regeln.2': 'A better place earns more: 2 for playing, up to 8 more for first place.',
  'cup.regeln.3': 'More opponents earn more. Bots and guests count half as much as a human, and a table without any human opponent earns half.',
  'cup.regeln.4': 'Long games like Doppelkopf, Skat and Wizard count ×1.5, short ones like Filler ×0.5.',
  'cup.regeln.5': 'Boosted games give ×1.5 or ×2.',
  'cup.regeln.6': 'Per game and day the first 10 rounds count fully, the next 10 half, then a quarter.',
  'cup.regeln.7': 'Scoring runs from Dec 24, 0:00, to Dec 31, 23:59 (Berlin time).',

  'cup.tag.0': 'Sun',
  'cup.tag.1': 'Mon',
  'cup.tag.2': 'Tue',
  'cup.tag.3': 'Wed',
  'cup.tag.4': 'Thu',
  'cup.tag.5': 'Fri',
  'cup.tag.6': 'Sat',
  'cup.datum': '{wt} {m}/{d}',
};

export default cup;
