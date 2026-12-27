import { expect, it } from 'vitest';

import { cupLaeuft } from './HubRahmen';

/* Der Cup-Reiter steht schon vor dem Start und noch nach dem Ende in der
   Leiste; „läuft“ darf nur dazwischen dran stehen. */
it('das Schildchen „läuft“ gilt genau vom 1. bis zum 7.1.2027 (Berlin)', () => {
  expect(cupLaeuft(Date.parse('2026-12-31T23:59:59+01:00'))).toBe(false);
  expect(cupLaeuft(Date.parse('2027-01-01T00:00:00+01:00'))).toBe(true);
  expect(cupLaeuft(Date.parse('2027-01-07T23:59:59+01:00'))).toBe(true);
  expect(cupLaeuft(Date.parse('2027-01-08T00:00:00+01:00'))).toBe(false);
});
