import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { api } from '../api';
import { setzeSprachwahl, sprachwahl, type Sprachwahl } from './index';
import { speichereSprache, uebernimmKontoSprache } from './konto-sprache';

beforeEach(() => {
  localStorage.clear();
  setzeSprachwahl('auto');
});
afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  setzeSprachwahl('auto');
});

/** Wie im Einstellungsblatt: erst am Gerät umstellen, dann ans Konto geben. */
async function stelleUm(wahl: Sprachwahl): Promise<void> {
  setzeSprachwahl(wahl);
  await speichereSprache(wahl);
}

it('am Konto steht, was gilt — ohne Eintrag „Automatisch"', () => {
  uebernimmKontoSprache('anna', 'en');
  expect(sprachwahl()).toBe('en');
  uebernimmKontoSprache('anna', null);
  expect(sprachwahl()).toBe('auto');
});

it('ein Server ohne das Feld ändert nichts', () => {
  setzeSprachwahl('en');
  uebernimmKontoSprache('anna', undefined);
  expect(sprachwahl()).toBe('en');
});

it('nimmt der Server die Wahl nicht an, gilt sie auch nach dem Neustart', async () => {
  const speichern = vi.spyOn(api, 'setSprache').mockRejectedValue(new Error('nichtImUmfang'));
  uebernimmKontoSprache('anna', null);
  await expect(stelleUm('en')).rejects.toThrow();

  // Neustart: Das Konto meldet weiter „Automatisch".
  uebernimmKontoSprache('anna', null);
  expect(sprachwahl()).toBe('en');
  await vi.waitFor(() => expect(speichern).toHaveBeenCalledTimes(2));

  // Nach dem Update nimmt der Server sie an; danach gilt wieder das Konto.
  speichern.mockResolvedValue({ ok: true });
  uebernimmKontoSprache('anna', null);
  await vi.waitFor(() => expect(localStorage.getItem('brauweg.sprache.offen')).toBeNull());
  expect(speichern).toHaveBeenLastCalledWith('en');
  uebernimmKontoSprache('anna', 'de');
  expect(sprachwahl()).toBe('de');
});

it('die offene Wahl eines Kontos gilt nicht für das nächste am selben Gerät', async () => {
  const speichern = vi.spyOn(api, 'setSprache').mockRejectedValue(new Error('nichtImUmfang'));
  uebernimmKontoSprache('anna', null);
  await expect(stelleUm('en')).rejects.toThrow();

  uebernimmKontoSprache('ben', null);
  expect(sprachwahl()).toBe('auto');
  expect(speichern).toHaveBeenCalledTimes(1);
});

it('wurde seither an einem anderen Gerät gewählt, gilt diese neuere Wahl', async () => {
  const speichern = vi.spyOn(api, 'setSprache').mockRejectedValue(new Error('nichtImUmfang'));
  uebernimmKontoSprache('anna', null);
  await expect(stelleUm('en')).rejects.toThrow();

  uebernimmKontoSprache('anna', 'de');
  expect(sprachwahl()).toBe('de');
  expect(speichern).toHaveBeenCalledTimes(1);
  expect(localStorage.getItem('brauweg.sprache.offen')).toBeNull();
});

it('zweimal umgestellt, nur die erste Wahl kam an: Die zweite gilt weiter', async () => {
  const speichern = vi
    .spyOn(api, 'setSprache')
    .mockResolvedValueOnce({ ok: true })
    .mockRejectedValueOnce(new Error('offline'))
    .mockResolvedValue({ ok: true });
  uebernimmKontoSprache('anna', null);
  await Promise.allSettled([stelleUm('en'), stelleUm('de')]);

  uebernimmKontoSprache('anna', 'en');
  expect(sprachwahl()).toBe('de');
  expect(speichern).toHaveBeenLastCalledWith('de');
});

it('eine angenommene Wahl bleibt nicht offen', async () => {
  vi.spyOn(api, 'setSprache').mockResolvedValue({ ok: true });
  uebernimmKontoSprache('anna', null);
  await stelleUm('en');
  expect(localStorage.getItem('brauweg.sprache.offen')).toBeNull();
});
