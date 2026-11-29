// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { GEBAEUDE, GRUENDE, STUFEN, WAREN, ZIELE } from './katalog';
import { befehl, neuesSpiel, sichtFuer, takt } from './index';

describe('sichtFuer', () => {
  it('teilt die Karte, statt sie zu kopieren, und liefert Änderungen als Liste', () => {
    const s = neuesSpiel({ saat: 4, bots: 1 });
    const a = sichtFuer(s, 0);
    expect(a.karte.boden).toBe(s.karte.boden);
    expect(a.karte.strasse).toBe(s.karte.strasse);
    expect(a.kartenAenderungen).toBeNull();
    const version = a.kartenVersion;
    takt(s, 120);
    const b = sichtFuer(s, 0, version);
    expect(b.kartenVersion).toBeGreaterThan(version);
    // Der Bot hat inzwischen Straßen gelegt oder Bäume gerodet.
    expect(b.kartenAenderungen!.length).toBeGreaterThan(0);
    for (const f of b.kartenAenderungen!) expect(f).toBeLessThan(256 * 256);
    expect(sichtFuer(s, 0, b.kartenVersion).kartenAenderungen).toEqual([]);
  });

  it('zeigt fremde Gebäude und Schiffe, aber nicht fremde Lager, Ladung oder Häuser im Detail', () => {
    const s = neuesSpiel({ saat: 4, bots: 1 });
    takt(s, 5 * 60);
    const v = sichtFuer(s, 0);
    const fremdeInsel = v.inseln[s.spieler[1].heimat];
    expect(fremdeInsel.besitzer).toBe(1);
    expect(fremdeInsel.lager).toBeNull();
    expect(v.inseln[s.spieler[0].heimat].lager).not.toBeNull();
    const fremdeHaeuser = v.gebaeude.filter((g) => g.besitzer === 1 && GEBAEUDE[g.art].haus);
    expect(fremdeHaeuser.length).toBeGreaterThan(0);
    for (const h of fremdeHaeuser) expect(h.haus).toBeNull();
    const fremdesSchiff = v.schiffe.find((x) => x.besitzer === 1)!;
    expect(fremdesSchiff.ladung).toBeNull();
    expect(v.schiffe.find((x) => x.besitzer === 0)!.ladung).toEqual({});
    expect(v.schiffe.some((x) => x.art === 'haendlerschiff')).toBe(true);
  });

  it('enthält alles für die Leisten und Tafeln', () => {
    const s = neuesSpiel({ saat: 4, bots: 0 });
    const v = sichtFuer(s, 0);
    expect(v.eigen.taler).toBe(1000);
    expect(v.eigen.freigeschaltet).toContain('huette');
    expect(v.eigen.freigeschaltet).not.toContain('brauerei');
    expect(Object.keys(v.eigen.aufstiegSperre)).toEqual([...STUFEN]);
    expect(v.ziele.map((z) => z.id)).toEqual(ZIELE.map((z) => z.id));
    expect(v.haendler.map((h) => h.ware)).toEqual([...WAREN]);
    expect(v.einfluss).not.toBeNull();
    expect(v.eigen.knappsteWaren.length).toBeLessThanOrEqual(3);
    // Jeder Grund eines abgelehnten Befehls hat einen Text.
    const r = befehl(s, 0, { art: 'bauen', gebaeude: 'huette', x: 0, y: 0 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(GRUENDE[r.grund]).toBeTruthy();
  });
});
