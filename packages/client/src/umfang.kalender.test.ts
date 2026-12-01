import { afterEach, expect, it } from 'vitest';

import { imKalender, imUmfang, kalenderAktiv, setzeKalenderFrei, setzeUmfang } from './umfang';

/*
 * Der strenge Dezember-Kalender der App (Tom, 01.12.2026): Solange er gilt,
 * gibt es nur, was hinter offenen Tuerchen steht. Shop, Clan, Profil bleiben.
 */

afterEach(() => {
  setzeKalenderFrei(null);
  setzeUmfang(null);
});

it('ohne Kalender aendert sich nichts', () => {
  expect(kalenderAktiv()).toBe(false);
  expect(imKalender('golf')).toBe(true);
  expect(imUmfang('browort')).toBe(true);
});

it('mit Kalender nur offene Tuerchen — Spiele und Solo-Spiele, nicht der Shop', () => {
  setzeKalenderFrei(['doppelkopf']);
  expect(kalenderAktiv()).toBe(true);
  expect(imKalender('doppelkopf')).toBe(true);
  expect(imKalender('skat')).toBe(false);
  expect(imKalender('ice-clash')).toBe(false);
  expect(imUmfang('browort')).toBe(false);
  expect(imUmfang('shop')).toBe(true);
  expect(imUmfang('lernpfad')).toBe(true);
});
