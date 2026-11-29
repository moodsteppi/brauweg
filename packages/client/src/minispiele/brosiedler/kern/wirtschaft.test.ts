// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { WAREN } from './katalog';
import { befehl, neuesSpiel, sichtFuer, takt } from './index';
import { baueMitStrasse } from './testhilfe';
import type { Spielstand } from './typen';

/** Ein Spiel ohne Bots, damit nur der Spieler etwas tut. */
function allein(saat = 21): Spielstand {
  return neuesSpiel({ saat, bots: 0, kampf: false });
}

describe('Ketten', () => {
  it('Holzfäller → Sägewerk liefern über die Straße ins Lager', () => {
    const s = allein();
    const lager = s.inseln[s.spieler[0].heimat].lager;
    lager.bretter = 0;
    const hf = baueMitStrasse(s, 0, 'holzfaeller');
    const sw = baueMitStrasse(s, 0, 'saegewerk');
    const holz = lager.holz;
    takt(s, 5 * 60);
    const sicht = sichtFuer(s, 0);
    expect(sicht.gebaeude.find((g) => g.id === hf)!.angeschlossen).toBe(true);
    expect(sicht.gebaeude.find((g) => g.id === sw)!.angeschlossen).toBe(true);
    // 5 min: Der Holzfäller schafft 15 Holz, das Sägewerk 10 Bretter.
    expect(lager.bretter).toBeGreaterThanOrEqual(8);
    expect(lager.holz).toBeGreaterThan(holz - 15);
  });

  it('ein Betrieb ohne Straße arbeitet nicht', () => {
    const s = allein();
    const lager = s.inseln[s.spieler[0].heimat].lager;
    const id = baueMitStrasse(s, 0, 'weizenfeld');
    const g = s.gebaeude.find((x) => x.id === id)!;
    // Straße rund ums Feld wieder entfernen.
    const k = s.karte;
    const felder: [number, number][] = [];
    for (let y = g.y - 1; y <= g.y + 2; y++) for (let x = g.x - 1; x <= g.x + 2; x++) if (k.strasse[y * k.breite + x]) felder.push([x, y]);
    // Das Feld kann am Ring des Kontors liegen; dann ist es ohne eigene Straße angeschlossen.
    befehl(s, 0, { art: 'strasseEntfernen', felder });
    takt(s, 120);
    const sicht = sichtFuer(s, 0).gebaeude.find((x) => x.id === id)!;
    if (!sicht.angeschlossen) expect(lager.weizen).toBe(0);
    else expect(lager.weizen).toBeGreaterThan(0);
  });

  it('Brauerei braucht beide Rohstoffe', () => {
    const s = allein();
    s.spieler[0].hoechsteStufe = 1;
    const lager = s.inseln[s.spieler[0].heimat].lager;
    lager.ziegel = 10;
    lager.bretter = 20;
    baueMitStrasse(s, 0, 'brauerei');
    lager.weizen = 5;
    takt(s, 120);
    expect(lager.bier).toBe(0);
    expect(lager.weizen).toBe(5);
    lager.hopfen = 3;
    takt(s, 120);
    expect(lager.bier).toBe(3);
    expect(lager.hopfen).toBe(0);
    expect(lager.weizen).toBe(2);
  });
});

describe('Häuser', () => {
  function dorf(s: Spielstand, huetten: number): number[] {
    baueMitStrasse(s, 0, 'marktplatz');
    const ids: number[] = [];
    for (let i = 0; i < huetten; i++) ids.push(baueMitStrasse(s, 0, 'huette'));
    return ids;
  }

  it('steigen bei voller Versorgung auf und zahlen dann mehr Steuer', () => {
    const s = allein();
    dorf(s, 3);
    baueMitStrasse(s, 0, 'fischer');
    baueMitStrasse(s, 0, 'obstgarten');
    baueMitStrasse(s, 0, 'mosterei');
    takt(s, 60);
    const steuerVorher = s.spieler[0].steuer;
    takt(s, 12 * 60);
    const sicht = sichtFuer(s, 0);
    expect(sicht.eigen.bewohner.buerger).toBeGreaterThan(0);
    expect(sicht.eigen.hoechsteStufe).toBe('buerger');
    expect(sicht.gebaeude.some((g) => g.art === 'fachwerkhaus')).toBe(true);
    expect(sicht.ereignisse.some((e) => e.art === 'haus_aufgestiegen')).toBe(true);
    expect(sicht.ereignisse.some((e) => e.art === 'stufe_erreicht')).toBe(true);
    expect(sicht.ziele.find((z) => z.id === 'erste_buerger')!.erreicht).not.toBeNull();
    expect(s.spieler[0].steuer).toBeGreaterThan(steuerVorher);
  });

  it('gesperrter Aufstieg lässt nur die Vorhut von zwei Häusern durch', () => {
    const s = allein();
    dorf(s, 4);
    baueMitStrasse(s, 0, 'fischer');
    baueMitStrasse(s, 0, 'obstgarten');
    baueMitStrasse(s, 0, 'mosterei');
    expect(befehl(s, 0, { art: 'aufstiegSperre', stufe: 'buerger', gesperrt: true })).toEqual({ ok: true });
    const lager = s.inseln[s.spieler[0].heimat].lager;
    takt(s, 15 * 60);
    lager.holz = 40;
    lager.bretter = 40;
    takt(s, 5 * 60);
    expect(sichtFuer(s, 0).eigen.bewohner.buerger).toBe(12);
  });

  it('Mangel: Zufriedenheit sinkt, aber niemand zieht weg, nichts wird abgerissen, Sockel 40 %', () => {
    const s = allein();
    const ids = dorf(s, 4);
    const lager = s.inseln[s.spieler[0].heimat].lager;
    lager.fisch = 0;
    lager.most = 0;
    const vorher = sichtFuer(s, 0);
    for (let m = 0; m < 30; m++) {
      takt(s, 60);
      for (const w of WAREN) expect(lager[w]).toBeGreaterThanOrEqual(0);
    }
    const nachher = sichtFuer(s, 0);
    expect(nachher.eigen.bewohnerGesamt).toBe(vorher.eigen.bewohnerGesamt);
    for (const id of ids) {
      const h = nachher.gebaeude.find((g) => g.id === id)!;
      expect(h.art).toBe('huette');
      expect(h.haus!.zufriedenheit).toBeLessThan(0.6);
      expect(h.haus!.zufriedenheit).toBeGreaterThanOrEqual(0);
      expect(h.haus!.bedarf.find((b) => b.id === 'fisch')!.erfuellt).toBe(false);
      expect(h.haus!.bedarf.find((b) => b.id === 'marktplatz')!.erfuellt).toBe(true);
    }
    // Sockel: 4 Hütten × 2 Bewohner × 3 Taler × 40 %.
    expect(s.spieler[0].steuer).toBeGreaterThanOrEqual(4 * 2 * 3 * 0.4 - 1e-9);
    expect(nachher.ereignisse.some((e) => e.art === 'mangel')).toBe(true);
    // Kommt die Ware zurück, erholt sich das Haus wieder.
    baueMitStrasse(s, 0, 'fischer');
    baueMitStrasse(s, 0, 'obstgarten');
    baueMitStrasse(s, 0, 'mosterei');
    const tief = s.gebaeude.find((g) => g.id === ids[0])!.haus!.zufriedenheit;
    takt(s, 10 * 60);
    expect(s.gebaeude.find((g) => g.id === ids[0])!.haus!.zufriedenheit).toBeGreaterThan(tief);
  });

  it('ohne Marktplatz kommen keine Waren an', () => {
    const s = allein();
    const id = baueMitStrasse(s, 0, 'huette');
    takt(s, 30);
    const h = sichtFuer(s, 0).gebaeude.find((g) => g.id === id)!;
    expect(h.haus!.bedarf.every((b) => !b.erfuellt)).toBe(true);
    expect(s.inseln[s.spieler[0].heimat].lager.fisch).toBe(6);
  });
});
