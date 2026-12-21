import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Bühnenblatt (scharfe Figur auf der Bühne). Die drei Tripo-Bros (07.12.2026)
 * haben es immer; die alten Figuren, die nur noch als Bots in anderen Spielen
 * stehen, hängen weiter an der Probe-Weiche `?pinguin=neu`, die beim Laden
 * einmal gelesen wird — darum je Fall ein frisches Modul.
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
  it('die Bros haben es mit und ohne Weiche', async () => {
    for (const neu of [false, true]) {
      const lobby = await ladeLobby(neu);
      expect(lobby.buehnenBlattVon('basis', 'stand')).toBe('/start/gruppe/buehne/bro/stand.webp');
      expect(lobby.buehnenBlattVon('astronaut', 'tanzen')).toBe('/start/gruppe/buehne/astronaut/tanzen.webp');
      expect(lobby.blattVon('basis')).toBe('/start/gruppe/figuren/bro.webp');
      expect(lobby.portraitVon('lebkuchen')).toBe('/start/gruppe/portraits/lebkuchen.webp');
    }
  });

  it('alte Figuren bleiben an der Weiche', async () => {
    expect((await ladeLobby(false)).buehnenBlattVon('eisvogel', 'winken')).toBeNull();
    const lobby = await ladeLobby(true);
    expect(lobby.buehnenBlattVon('eisvogel', 'tanzen')).toBe('/start/gruppe/buehne/eisvogel-neu/tanzen.webp');
    expect(lobby.portraitVon('eisvogel')).toBe('/start/gruppe/portraits/eisvogel-neu.webp');
  });

  it('die Bros stehen in 3D, nicht als gemalte 2D-Pose', async () => {
    const lobby = await ladeLobby(false);
    for (const figur of lobby.FIGUREN) expect(lobby.pose2D(figur, 'tanzen')).toBeNull();
  });

  it('zeigt nie auf eine Datei, die es nicht gibt', async () => {
    const { existsSync } = await import('node:fs');
    const { join } = await import('node:path');
    const lobby = await ladeLobby(false);
    const oeffentlich = join(__dirname, '..', '..', 'public');
    for (const figur of lobby.FIGUREN) {
      for (const pfad of [lobby.blattVon(figur), lobby.portraitVon(figur)]) expect(existsSync(join(oeffentlich, pfad)), pfad).toBe(true);
      for (const { name } of lobby.RASTER) {
        const pfad = lobby.buehnenBlattVon(figur, name)!;
        expect(existsSync(join(oeffentlich, pfad)), pfad).toBe(true);
      }
    }
  });

  it('Teile (Kappe, Brille, Münze) passen auf keinen Bro mehr', async () => {
    const lobby = await ladeLobby(true);
    for (const figur of lobby.FIGUREN) expect(lobby.hatTeile(figur)).toBe(false);
  });
});
