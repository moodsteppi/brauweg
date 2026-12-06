import { afterEach, expect, it } from 'vitest';
import { setzeKalenderFrei, setzeUmfang } from '../umfang';
import { broSpieleFrei } from './spiele';

/*
 * Toms Reihenfolge vom 06.12.2026 hat kein Türchen `broremote` mehr. Hing das
 * Regal weiter daran, blieb der BroRemote-Reiter der App den Dezember über leer.
 */
afterEach(() => {
  setzeKalenderFrei(null);
  setzeUmfang(null);
});

const ids = () => broSpieleFrei().map((g) => g.id);

it('BroRemote: ohne Kalender alle Spiele', () => {
  expect(ids()).toEqual(['building', 'brotanks', 'kegeln', 'kart']);
});

it('BroRemote: mit Kalender je Spiel ab seinem Türchen', () => {
  setzeKalenderFrei(['doppelkopf']);
  expect(ids()).toEqual([]);
  setzeKalenderFrei(['doppelkopf', 'kegeln']);
  expect(ids()).toEqual(['kegeln']);
  setzeKalenderFrei(['doppelkopf', 'kegeln', 'building']);
  expect(ids()).toEqual(['building', 'brotanks', 'kegeln']);
});

it('BroRemote: ein altes Türchen broremote öffnet weiter Building und Tanks', () => {
  setzeKalenderFrei(['broremote']);
  expect(ids()).toEqual(['building', 'brotanks']);
});
