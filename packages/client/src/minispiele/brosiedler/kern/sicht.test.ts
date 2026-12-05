// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { GEBAEUDE, GRUENDE, STUFEN, WAREN, ZIELE } from './katalog';
import { befehl, neuesSpiel, sichtFuer, takt } from './index';
import { baueMitStrasse } from './testhilfe';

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
    expect(v.eigen.taler).toBe(1500);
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

  it('nennt je offenem Bedürfnis den Grund, den Engpass des Hauses und der Stadt', () => {
    const s = neuesSpiel({ saat: 4, bots: 0 });
    const heimat = s.spieler[0].heimat;
    const huette = baueMitStrasse(s, 0, 'huette');
    s.inseln[heimat].lager.fisch = 0;
    takt(s, 1);
    let h = sichtFuer(s, 0).gebaeude.find((g) => g.id === huette)!.haus!;
    // Ohne Markt kommt keine Ware an, und einen Marktplatz gibt es noch nicht.
    expect(h.bedarf.find((b) => b.id === 'fisch')).toMatchObject({ erfuellt: false, grund: 'kein_markt' });
    expect(h.bedarf.find((b) => b.id === 'marktplatz')).toMatchObject({ erfuellt: false, grund: 'nicht_gebaut' });
    for (const b of h.bedarf) expect(b.erfuellt ? b.grund === null : b.grund !== null).toBe(true);
    expect(h.engpass).toBeGreaterThanOrEqual(0);
    expect(h.bedarf[h.engpass].erfuellt).toBe(false);
    expect(h.zufriedenheitSteigt).toBe(false);
    expect(h.steueranteil).toBeGreaterThanOrEqual(0.4);
    const v = sichtFuer(s, 0);
    expect(v.eigen.engpass).toMatchObject({ haeuser: 1, insel: heimat });

    const markt = baueMitStrasse(s, 0, 'marktplatz');
    s.inseln[heimat].lager.fisch = 0;
    takt(s, 1);
    h = sichtFuer(s, 0).gebaeude.find((g) => g.id === huette)!.haus!;
    const marktBedarf = h.bedarf.find((b) => b.id === 'marktplatz')!;
    if (marktBedarf.erfuellt) {
      // Markt in Reichweite: Fisch fehlt jetzt, weil ihn niemand fängt — nicht mehr wegen des Markts.
      expect(h.bedarf.find((b) => b.id === 'fisch')).toMatchObject({ erfuellt: false, grund: 'nicht_hergestellt' });
    } else {
      expect(marktBedarf.grund).toBe('ausser_reichweite');
    }
    // Stillgelegt dient der Markt niemandem mehr, und das steht dann auch da.
    expect(befehl(s, 0, { art: 'stilllegen', id: markt, still: true }).ok).toBe(true);
    takt(s, 1);
    h = sichtFuer(s, 0).gebaeude.find((g) => g.id === huette)!.haus!;
    expect(h.bedarf.find((b) => b.id === 'marktplatz')).toMatchObject({ erfuellt: false, grund: 'stillgelegt' });
  });

  it('meldet keinen Engpass, solange niemand wohnt', () => {
    const s = neuesSpiel({ saat: 4, bots: 0 });
    expect(sichtFuer(s, 0).eigen.engpass).toBeNull();
  });
});
