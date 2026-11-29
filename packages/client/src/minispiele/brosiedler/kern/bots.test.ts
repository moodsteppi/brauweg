// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { WAREN } from './katalog';
import { neuesSpiel, sichtFuer, takt } from './index';
import botQuelle from './bots.ts?raw';

describe('Bot-Siedler', () => {
  it('baut in 30 Spielminuten eine Siedlung mit Bürgern', () => {
    const s = neuesSpiel({ saat: 7, bots: 1, staerke: 'mittel', kampf: false });
    takt(s, 30 * 60);
    const sicht = sichtFuer(s, 1);
    expect(sicht.eigen.bewohner.buerger).toBeGreaterThan(0);
    expect(sicht.eigen.bewohnerGesamt).toBeGreaterThanOrEqual(30);
    const arten = new Set(s.gebaeude.filter((g) => g.besitzer === 1).map((g) => g.art));
    for (const a of ['marktplatz', 'kapelle', 'fischer', 'mosterei', 'holzfaeller', 'saegewerk']) expect(arten.has(a as never)).toBe(true);
    // Alles, was er baut, hängt am Netz.
    for (const g of sicht.gebaeude.filter((x) => x.besitzer === 1 && !x.haus)) expect(g.angeschlossen).toBe(true);
  });

  it('alle drei Stärken und drei Bots gleichzeitig: jeder wächst, kein Lager wird negativ', () => {
    for (const staerke of ['leicht', 'mittel', 'schwer'] as const) {
      const s = neuesSpiel({ saat: 13, bots: 3, staerke, kampf: true });
      for (let m = 0; m < 25; m++) {
        takt(s, 60);
        for (const insel of s.inseln) for (const w of WAREN) expect(insel.lager[w]).toBeGreaterThanOrEqual(0);
      }
      for (let p = 1; p <= 3; p++) expect(sichtFuer(s, p).eigen.bewohnerGesamt).toBeGreaterThan(10);
    }
  });

  it('spielt nur über `befehl`', () => {
    // Keine Sonderrechte (Plan, Abschnitt 5): Der Bot ruft keine der inneren
    // Funktionen, die ohne Prüfung bauen, zahlen oder Taler buchen.
    expect(botQuelle).toContain("from './befehle'");
    expect(botQuelle).not.toMatch(/neuesGebaeude|bezahle\(|\.taler\s*[-+]?=[^=]|\.lager\[[^\]]+\]\s*[-+]?=[^=]|\.besitzer\s*=[^=]/);
  });
});
