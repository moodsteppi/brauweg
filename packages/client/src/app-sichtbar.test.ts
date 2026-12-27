import { afterEach, expect, it, vi } from 'vitest';

/*
 * Die App ist jugendfrei (Tom, 27.12.2026): Was der Server als `nichtHier`
 * meldet (Poker), taucht nirgends auf — auch nicht hinter einem offenen
 * Türchen. Die Partykiste ist in der App zu sehen.
 */
afterEach(() => {
  vi.resetModules();
});

it('was der Server hier ausschließt, ist weg; der Rest bleibt', async () => {
  const umfang = await import('./umfang');
  const { inAppSichtbar } = await import('./app-sichtbar');
  umfang.setzeKalenderFrei(['easypoker', 'partykiste', 'skat']);
  expect(inAppSichtbar('easypoker')).toBe(true);
  umfang.setzeNichtHier(['easypoker']);
  expect(inAppSichtbar('easypoker')).toBe(false);
  expect(umfang.imKalender('easypoker')).toBe(false);
  expect(umfang.imUmfang('easypoker')).toBe(false);
  expect(inAppSichtbar('partykiste')).toBe(true);
  // Ein älterer Server schickt das Feld nicht.
  umfang.setzeNichtHier(undefined);
  expect(inAppSichtbar('easypoker')).toBe(true);
});
