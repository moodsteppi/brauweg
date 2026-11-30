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

  it('gibt es mit Weiche nur für die neuen Fassungen', async () => {
    const lobby = await ladeLobby(true);
    expect(lobby.buehnenBlattVon('basis', 'stand')).toBe('/start/gruppe/buehne/basis-neu/stand.webp');
    expect(lobby.buehnenBlattVon('eisvogel', 'tanzen')).toBe('/start/gruppe/buehne/eisvogel-neu/tanzen.webp');
    // Für die übrigen Skins liegt keine Datei bereit — kein Bild ins Leere.
    expect(lobby.buehnenBlattVon('tom', 'stand')).toBeNull();
    expect(lobby.blattVon('eisvogel')).toBe('/start/gruppe/figuren/eisvogel-neu.webp');
    expect(lobby.portraitVon('eisvogel')).toBe('/start/gruppe/portraits/eisvogel-neu.webp');
    expect(lobby.blattVon('tom')).toBe('/start/gruppe/figuren/tom.webp');
  });
});
