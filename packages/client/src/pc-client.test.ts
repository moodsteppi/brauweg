import { describe, expect, it } from 'vitest';

import LADELISTE from './minispiele/kart/ladeliste.json';
import { pcDownloadAdresse, vorratsliste } from './pc-client';

describe('vorratsliste', () => {
  it('nimmt jede HD-Datei aller Strecken genau einmal, nur eigene Pfade', () => {
    const liste = vorratsliste({
      a: { hd: ['/kart/x_hd.glb', '/kart/fahrer.glb'] },
      b: { hd: ['/kart/fahrer.glb', '//fremd.example/y.glb', 'https://fremd.example/z.glb'] },
      c: {},
    });
    expect(liste).toEqual(['/kart/x_hd.glb', '/kart/fahrer.glb']);
  });

  it('deckt alle Strecken der echten Ladeliste ab', () => {
    const liste = vorratsliste(LADELISTE as Record<string, { hd?: string[] }>);
    expect(liste.length).toBeGreaterThan(300);
    expect(liste.some((u) => u.includes('/goettingen/'))).toBe(true);
  });
});

describe('pcDownloadAdresse', () => {
  it('gibt auf staging die Staging-Fassung, sonst die echte', () => {
    // Die Produktion kann die PC-Anmeldung erst ab dem nächsten Update-Tag.
    expect(pcDownloadAdresse('staging.brauweg-spielen.de')).toContain('/pc-staging/BroweGGames-Staging-Setup.exe');
    expect(pcDownloadAdresse('dev.brauweg-spielen.de')).toContain('/pc-staging/');
    expect(pcDownloadAdresse('dev.beispiel.de')).toContain('/pc-aktuell/');
    expect(pcDownloadAdresse('www.brauweg-spielen.de')).toContain('/pc-aktuell/BroweGGames-Setup.exe');
    expect(pcDownloadAdresse('brauweg-spielen.de')).toContain('/pc-aktuell/');
  });
});
