// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { FIGUREN_NEU_VORHANDEN, kartenBildFokus } from './grafik-neu';

describe('Ausschnitt der Ladenkarte (kartenBildFokus)', () => {
  it('kennt fuer jedes Splash-Bild die Lage des Gesichts', () => {
    // Fehlt ein Eintrag, zeigt die Karte den oberen Bildrand, und das Gesicht
    // kann hinter dem Namensband verschwinden (Robin, 05.12.2026).
    for (const kennung of FIGUREN_NEU_VORHANDEN) {
      expect(kartenBildFokus(kennung), kennung).toMatch(/^center \d{1,3}%$/);
    }
  });

  it('schiebt tief sitzende Gesichter weiter hoch als hoch sitzende', () => {
    const prozent = (k: string) => Number(kartenBildFokus(k)!.slice(7, -1));
    expect(prozent('irrlicht')).toBe(100);
    expect(prozent('klingentaenzerin')).toBeLessThan(prozent('dorfwache'));
    expect(kartenBildFokus('gibtsnicht')).toBeUndefined();
  });
});
