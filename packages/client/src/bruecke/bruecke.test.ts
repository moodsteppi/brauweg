import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BrueckenFehler, VERTRAG, hat, nativerAdapter, rufe, setzeAdapter, type Adapter, type BefehlName } from './index';

/*
 * Der Brückenvertrag (05.12.2026, Paket 3 des Android-Auftrags).
 * Die Hüllen prüfen dieselbe vertrag.json in ihren eigenen Tests.
 */

type Fenster = Window & { BroRemoteNativ?: (d: unknown) => void };

afterEach(() => {
  delete window.BRAUWEG_APP;
  delete window.BrauwegNativ;
  delete (window as Fenster).BroRemoteNativ;
  setzeAdapter(nativerAdapter);
});

describe('der Vertrag', () => {
  it('nennt jeden Befehl, den der Client kennt, genau einmal', () => {
    const namen = VERTRAG.map((b) => b.name);
    const bekannt: BefehlName[] = [
      'teilen',
      'wachHalten',
      'summen',
      'pushErlauben',
      'appleAnmelden',
      'broremote',
      'pflichtUpdate',
    ];
    expect([...namen].sort()).toEqual([...bekannt].sort());
  });

  it('Pflicht heißt: auf jeder Hülle', () => {
    for (const b of VERTRAG.filter((x) => x.pflicht)) expect(b.plattformen).toBeUndefined();
  });

  it('jede Antwort ist ein brauweg:-Ereignis', () => {
    for (const b of VERTRAG) if (b.antwort) expect(b.antwort).toMatch(/^brauweg:[a-z-]+$/);
  });
});

describe('hat()', () => {
  it('im Browser nichts, auch wenn ein Weg zufällig da ist', () => {
    window.BrauwegNativ = { teilen: () => {} };
    expect(hat('teilen')).toBe(false);
  });

  it('eine ältere Hülle ohne Ansage: der Weg entscheidet', () => {
    window.BRAUWEG_APP = { apiBase: 'https://x.de', plattform: 'ios' };
    window.BrauwegNativ = { teilen: () => {}, wachHalten: () => {} };
    expect(hat('teilen')).toBe(true);
    expect(hat('pushErlauben')).toBe(false);
    expect(hat('pflichtUpdate')).toBe(false);
  });

  it('mit Ansage zählt die Liste — und der Weg muss trotzdem da sein', () => {
    window.BRAUWEG_APP = { apiBase: 'https://x.de', plattform: 'android', faehigkeiten: ['teilen', 'pushErlauben', 'pflichtUpdate'] };
    window.BrauwegNativ = { teilen: () => {}, wachHalten: () => {} };
    expect(hat('teilen')).toBe(true);
    expect(hat('wachHalten')).toBe(false); // nicht angesagt
    expect(hat('pushErlauben')).toBe(false); // angesagt, aber kein Weg
    expect(hat('pflichtUpdate')).toBe(true);
  });
});

describe('rufe()', () => {
  beforeEach(() => {
    window.BRAUWEG_APP = { apiBase: 'https://x.de', plattform: 'android' };
  });

  it('reicht teilen als JSON-Text weiter', async () => {
    const teilen = vi.fn();
    window.BrauwegNativ = { teilen };
    await rufe('teilen', { title: 'T', url: 'https://x.de/beitritt/AB12' });
    expect(teilen).toHaveBeenCalledWith('{"title":"T","url":"https://x.de/beitritt/AB12"}');
  });

  it('scheitert mit nicht_unterstuetzt, statt stumm nichts zu tun', async () => {
    await expect(rufe('appleAnmelden', 'nonce')).rejects.toMatchObject({ code: 'nicht_unterstuetzt', befehl: 'appleAnmelden' });
  });

  it('ein Fehler der Hülle wird fehlgeschlagen', async () => {
    window.BrauwegNativ = {
      wachHalten: () => {
        throw new Error('weg');
      },
    };
    const f = await rufe('wachHalten', true).catch((e: unknown) => e);
    expect(f).toBeInstanceOf(BrueckenFehler);
    expect((f as BrueckenFehler).code).toBe('fehlgeschlagen');
  });

  it('der Adapter ist austauschbar', async () => {
    const gesendet: [string, unknown][] = [];
    const ersatz: Adapter = { hat: () => true, sende: (n, d) => void gesendet.push([n, d]) };
    setzeAdapter(ersatz);
    await rufe('broremote', { art: 'hallo' });
    expect(gesendet).toEqual([['broremote', { art: 'hallo' }]]);
  });

  it('BroRemote geht über BroRemoteNativ', async () => {
    const nativ = vi.fn();
    (window as Fenster).BroRemoteNativ = nativ;
    await rufe('broremote', { art: 'x' });
    expect(nativ).toHaveBeenCalledWith({ art: 'x' });
  });
});
