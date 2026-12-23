import { expect, it } from 'vitest';

import { cupLaeuft } from './HubRahmen';

/* Der Cup-Reiter steht schon vor dem Start und noch nach dem Ende in der
   Leiste; „läuft“ darf nur dazwischen dran stehen. */
it('das Schildchen „läuft“ gilt genau vom 24. bis zum 31.12.2026 (Berlin)', () => {
  expect(cupLaeuft(Date.parse('2026-12-23T23:59:59+01:00'))).toBe(false);
  expect(cupLaeuft(Date.parse('2026-12-24T00:00:00+01:00'))).toBe(true);
  expect(cupLaeuft(Date.parse('2026-12-31T23:59:59+01:00'))).toBe(true);
  expect(cupLaeuft(Date.parse('2027-01-01T00:00:00+01:00'))).toBe(false);
});
