import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Bühnenblatt und neue Fassungen hängen an der Probe-Weiche `?pinguin=neu`,
 * die beim Laden einmal gelesen wird — darum je Fall ein frisches Modul.
 */
async function ladeLobby(neu: boolean) {
  vi.resetModules();
  vi.doMock('./pinguin-schalter', () => ({ pinguinNeu: neu, liesPinguinSchalter: () => neu }));
  return import('./lobby');
}

afterEach(() => {
  vi.doUnmock('./pinguin-schalter');
});

describe('Bühnenblatt (scharfe Figur auf der Bühne)', () => {
  it('gibt es ohne Weiche nicht — dann bleibt alles beim alten Blatt', async () => {
    const lobby = await ladeLobby(false);
    expect(lobby.buehnenBlattVon('basis', 'stand')).toBeNull();
    expect(lobby.buehnenBlattVon('eisvogel', 'winken')).toBeNull();
    expect(lobby.blattVon('eisvogel')).toBe('/start/gruppe/figuren/eisvogel.webp');
  });

  it('gibt es mit Weiche für die neuen Fassungen', async () => {
    const lobby = await ladeLobby(true);
    expect(lobby.buehnenBlattVon('basis', 'stand')).toBe('/start/gruppe/buehne/basis-neu/stand.webp');
    expect(lobby.buehnenBlattVon('eisvogel', 'tanzen')).toBe('/start/gruppe/buehne/eisvogel-neu/tanzen.webp');
    expect(lobby.blattVon('eisvogel')).toBe('/start/gruppe/figuren/eisvogel-neu.webp');
    expect(lobby.portraitVon('eisvogel')).toBe('/start/gruppe/portraits/eisvogel-neu.webp');
  });

  it('zeigt nie auf eine Datei, die es nicht gibt', async () => {
    const { existsSync } = await import('node:fs');
    const { join } = await import('node:path');
    const lobby = await ladeLobby(true);
    const oeffentlich = join(__dirname, '..', '..', 'public');
    for (const figur of lobby.FIGUREN) {
      for (const pfad of [lobby.blattVon(figur), lobby.portraitVon(figur)]) expect(existsSync(join(oeffentlich, pfad)), pfad).toBe(true);
      for (const { name } of lobby.RASTER) {
        const pfad = lobby.buehnenBlattVon(figur, name)!;
        expect(existsSync(join(oeffentlich, pfad)), pfad).toBe(true);
      }
    }    for (const teil of lobby.TEILE) {
      for (const pfad of [lobby.teilBlattVon(teil), lobby.teilBildVon(teil), ...lobby.RASTER.map((r) => lobby.teilBuehnenBlattVon(teil, r.name))]) {
        expect(existsSync(join(oeffentlich, pfad)), pfad).toBe(true);
      }
    }
  });

  it('Teile (Kappe, Brille, Münze) gibt es nur beim neuen Grundpinguin', async () => {
    expect((await ladeLobby(false)).hatTeile('basis')).toBe(false);
    const lobby = await ladeLobby(true);
    expect(lobby.hatTeile('basis')).toBe(true);
    expect(lobby.hatTeile('eisvogel')).toBe(false);
    const { teileVon, teileAus, istTeil } = await import('../spind/skin');
    expect(teileVon({ hut: 'hut-bg-kappe', brille: 'brille-keine', oberteil: 'oberteil-bg-muenze' })).toEqual(['kappe', 'muenze']);
    expect(teileVon({})).toEqual([]);
    expect(istTeil('brille-bg-rund')).toBe(true);
    expect(teileAus(['oberteil-bg-muenze', 'hut-zylinder', 'brille-bg-rund'])).toEqual(['brille', 'muenze']);
    expect(teileAus(undefined)).toEqual([]);
    expect(istTeil('hut-zylinder')).toBe(false);
  });
});
