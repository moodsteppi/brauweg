import type { Woerterbuch } from '../woerterbuch';

/** English texts, area "cup": the New Year’s Cup (Jan 1–7, 2027), see screens/Cup.tsx. */
const cup: Woerterbuch = {
  'cup.titel': 'New Year’s Cup',
  'cup.unterzeile': 'The BroweGGames tournament · January 1–7',
  'cup.laedt': 'Loading the cup …',
  'cup.fehler': 'The cup couldn’t be loaded.',
  'cup.nochmal': 'Try again',
  'cup.probe': 'Test mode: counted as {tag}',

  'cup.phase.vorher': 'Starts in',
  'cup.phase.laeuft': 'Day {tag} of {von}',
  'cup.phase.vorbei': 'Final standings',
  'cup.phase.restTage.eins': '{n} day left',
  'cup.phase.restTage.mehr': '{n} days left',
  'cup.phase.letzterTag': 'last day',
  'cup.countdown': '{t} d · {h} h · {m} min',

  'cup.runden.eins': '{n} round',
  'cup.runden.mehr': '{n} rounds',
  'cup.dein.platz': 'Rank {platz}',
  'cup.dein.heute': '+{n} today',
  'cup.dein.losgehts': 'Play one round and you are on the leaderboard.',
  'cup.dein.vorher': 'From January 1, every finished round earns trophies.',
  'cup.vorbei': 'The cup is over.',
  'cup.du': 'You',

  'cup.ende.pokale': '+{n} cup trophies',
  'cup.ende.plus': '+{n} for today',
  'cup.ende.bleibt': 'Your three best rounds in {spiel} stay',
  'cup.ende.runde': 'This round: {n} trophies',
  'cup.ende.boost': 'Boost ×{f} today',
  'cup.ende.unterzeile': 'New Year’s Cup',

  'cup.stand.aria': '{n} of {von} rounds played',
  'cup.alle.titel': 'All cup games',
  'cup.lobby.boost': 'Cup boost today',
  'cup.verlauf.titel': 'Your rounds',
  'cup.verlauf.leer': 'No cup round yet. Your first one will show up here.',
  'cup.verlauf.fehler': 'Your rounds couldn’t be loaded.',
  'cup.verlauf.boost': 'Boost ×{f}',
  'cup.verlauf.ersetzt': 'no longer counts',
  'cup.verlauf.mehr': 'Show more',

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
  'cup.rangliste.leerVorher': 'The leaderboard fills up from January 1.',
  'cup.rangliste.aria': 'Rank {platz}: {name}, {pokale} trophies',

  'cup.spiele.platz': 'Rank {platz} of {von}',

  'cup.regeln.titel': 'How to earn trophies',
  'cup.regeln.1': 'Per game and day your three best rounds count. Want more? Play other games.',
  'cup.regeln.2': 'A weaker round takes nothing away. Only plus.',
  'cup.regeln.3': 'A better place earns more: 2 for playing, up to 8 more for first place.',
  'cup.regeln.4': 'More opponents earn more. Bots and guests count half, without a human opponent you get half.',
  'cup.regeln.5': 'Long games like Skat count ×1.5, short ones like {filler} ×0.5.',
  'cup.regeln.6': 'Boosted games give ×1.5 or ×2.',
  'cup.regeln.7': 'Scoring runs from January 1, 0:00, to January 7, 23:59 (Berlin time). What counts is when the round ends.',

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
