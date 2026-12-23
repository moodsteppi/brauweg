import type { Woerterbuch } from '../woerterbuch';

/** English texts, area "runner" — counterpart of `de/runner.ts`. */
export default {
  'runner.meter': '{n} m',
  'runner.magnet': 'Magnet {n}s',
  'runner.doppel': '×2 {n}s',
  'runner.schild': 'Shield',
  'runner.pause': 'Pause',
  'runner.los': 'GO!',

  'runner.tagesliste': 'Daily ranking',
  'runner.tagesliste.unter': "Today's best runs",
  'runner.tagesliste.laedt': 'Loading…',
  'runner.tagesliste.leer': 'Nobody has run today yet. Be the first.',
  'runner.tagesliste.du.eins': 'You: rank {rang} · {punkte} point',
  'runner.tagesliste.du.mehr': 'You: rank {rang} · {punkte} points',
  'runner.zurueck': 'Back',

  'runner.rekord': 'Best: {punkte}',
  'runner.satz.hub': 'Run as far as you can. The coins you collect go to your hub account.',
  'runner.satz.frei': 'Run as far as you can. Obstacles: over, under or around.',
  'runner.rest.eins': '{n} more hub coin available today (max. {max} a day).',
  'runner.rest.mehr': '{n} more hub coins available today (max. {max} a day).',
  'runner.taste.spur': 'lane',
  'runner.taste.springen': 'jump',
  'runner.taste.rutschen': 'slide',
  'runner.handy': 'On your phone: swipe.',
  'runner.start': "Let's go!",
  'runner.zurAuswahl': 'Back to game selection',

  'runner.pause.stand.eins': '{meter} m · {muenzen} coin',
  'runner.pause.stand.mehr': '{meter} m · {muenzen} coins',
  'runner.weiter': 'Resume',
  'runner.neuStarten': 'Restart',

  'runner.ende.titel': 'Wiped out!',
  'runner.ende.neuerRekord': 'New best!',
  'runner.ende.strecke': 'Distance',
  'runner.ende.muenzen': 'Coins',
  'runner.ende.punkte': 'Points',
  'runner.ende.bucht': 'Adding your coins…',
  'runner.ende.gutschrift.eins': '+{n} coin in your hub account',
  'runner.ende.gutschrift.mehr': '+{n} coins in your hub account',
  'runner.ende.tageslimit': 'Daily limit reached, back tomorrow',
  'runner.ende.keine': 'No hub coins this time',
  'runner.ende.platz': "Rank {rang} in today's ranking",
  'runner.nochmal': 'Play again',
} satisfies Woerterbuch;
