import { describe, expect, it } from 'vitest';

import { easypoker } from '@brauweg/game-easypoker';

const SPIELARTEN = easypoker.meta.spielarten ?? [];

import { POKER_EINSAETZE, POKER_MODI_ANZEIGE, pokerArt, zerlegePokerArt } from './pokerModi';

describe('Poker-Modi in der Lobby', () => {
  it('setzt Modus und Einsatz zu genau den Kennungen des Moduls zusammen', () => {
    const spielbar = POKER_MODI_ANZEIGE.filter((m) => m.vorsilbe !== undefined);
    const kennungen = spielbar.flatMap((m) => POKER_EINSAETZE.map((e) => pokerArt(m.id, e)));
    expect(kennungen.sort()).toEqual(SPIELARTEN.map((a) => a.id).sort());
  });

  it('zerlegt hin und zurück, Unbekanntes wird Hold’em/Locker', () => {
    expect(zerlegePokerArt('fuenf-hoch')).toEqual({ modus: 'fuenf', einsatz: 'hoch' });
    expect(zerlegePokerArt('abend')).toEqual({ modus: 'holdem', einsatz: 'abend' });
    expect(zerlegePokerArt(undefined)).toEqual({ modus: 'holdem', einsatz: 'locker' });
  });
});
