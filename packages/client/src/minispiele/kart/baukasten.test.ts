import { describe, expect, it } from 'vitest';

import { botWahl, fahrwerte, NEUTRAL, STANDARD_WAHL, TEILE, TEILGRUPPEN, teileDer, wahlLaden, wahlMerken, wahlPruefen, wahlWerte } from './baukasten';
import { schritt, startKart } from './physik';
import { neuesRennen, onlineRennen, teileSetzen } from './rennen';
import { baueStrecke } from './strecke';
import { BURGHOF_RING } from './strecken';

describe('Kart-Baukasten', () => {
  it('hat je Gruppe drei Standardteile und gleicht jedes Teil aus (keine Bestwahl, nur Spielstile)', () => {
    for (const g of TEILGRUPPEN) expect(teileDer(g).filter((t) => !t.shop)).toHaveLength(3);
    for (const t of TEILE) {
      const w = t.werte;
      expect(w.tempo + w.beschleunigung + w.gewicht + w.kurven, t.id).toBe(0);
      for (const v of Object.values(w)) expect(Math.abs(v), t.id).toBeLessThanOrEqual(2);
    }
    // Shop: 3–6 Teile, keine doppelten Kennungen je Gruppe.
    const shop = TEILE.filter((t) => t.shop);
    expect(shop.length).toBeGreaterThanOrEqual(3);
    expect(shop.length).toBeLessThanOrEqual(6);
    for (const g of TEILGRUPPEN) expect(new Set(teileDer(g).map((t) => t.id)).size).toBe(teileDer(g).length);
  });

  it('fährt mit der Standardwahl genau wie vorher', () => {
    expect(fahrwerte(STANDARD_WAHL)).toEqual(NEUTRAL);
    expect(wahlWerte(STANDARD_WAHL)).toEqual({ tempo: 0, beschleunigung: 0, gewicht: 0, kurven: 0 });
  });

  it('macht aus Unbekanntem den Standard', () => {
    expect(wahlPruefen({ kart: 'raumschiff', reifen: 'slick', gleiter: 3 })).toEqual({ ...STANDARD_WAHL, reifen: 'slick' });
    expect(wahlPruefen(null)).toEqual(STANDARD_WAHL);
  });

  it('merkt sich die letzte Wahl und lässt nicht Gekauftes fallen', () => {
    wahlMerken({ kart: 'goldfisch', reifen: 'ballon', gleiter: 'moewe' });
    expect(wahlLaden()).toEqual({ kart: 'goldfisch', reifen: 'ballon', gleiter: 'moewe' });
    expect(wahlLaden(new Set())).toEqual({ kart: 'holz', reifen: 'ballon', gleiter: 'moewe' });
    expect(wahlLaden(new Set(['kartteil-goldfisch']))).toEqual({ kart: 'goldfisch', reifen: 'ballon', gleiter: 'moewe' });
  });

  it('Bots tragen nur Standardteile', () => {
    for (let s = 0; s < 16; s += 1) {
      const w = botWahl(s, 1234);
      for (const g of TEILGRUPPEN) expect(TEILE.find((t) => t.gruppe === g && t.id === w[g])?.shop).toBeUndefined();
    }
  });

  it('wirkt in der Physik: schnelles Kart ist in der Spitze schneller, wendiges dreht enger', () => {
    const strecke = baueStrecke(BURGHOF_RING);
    const schnell = startKart(strecke, 0, 1, fahrwerte({ kart: 'goldfisch', reifen: 'slick', gleiter: 'moewe' }));
    const normal = startKart(strecke, 0, 1);
    for (let i = 0; i < 360; i += 1) {
      schritt(schnell, { lenken: 0, drift: false }, strecke, 1 / 60, i / 60);
      schritt(normal, { lenken: 0, drift: false }, strecke, 1 / 60, i / 60);
    }
    expect(schnell.tempo).toBeGreaterThan(normal.tempo);
    const wendig = startKart(strecke, 0, 1, fahrwerte({ kart: 'federflitzer', reifen: 'slick', gleiter: 'regenbogen' }));
    const traege = startKart(strecke, 0, 1, fahrwerte({ kart: 'eisbrecher', reifen: 'ballon', gleiter: 'moewe' }));
    for (const k of [wendig, traege]) k.tempo = 15;
    const r0 = [wendig.rich, traege.rich];
    schritt(wendig, { lenken: 1, drift: false }, strecke, 1 / 60, 0);
    schritt(traege, { lenken: 1, drift: false }, strecke, 1 / 60, 0);
    expect(Math.abs(wendig.rich - r0[0]!)).toBeGreaterThan(Math.abs(traege.rich - r0[1]!));
  });

  it('setzt die Wahl ins Rennen ein, Bots bleiben neutral, nach Los nicht mehr', () => {
    const strecke = baueStrecke(BURGHOF_RING);
    const r = onlineRennen(strecke, [
      { name: 'A', farbe: '#fff', figur: 'basis', bot: false },
      { name: 'B', farbe: '#fff', figur: 'basis', bot: true },
    ], 0);
    const wahl = { kart: 'eisbrecher', reifen: 'slick', gleiter: 'moewe' };
    teileSetzen(r, 0, wahl);
    teileSetzen(r, 1, wahl);
    expect(r.fahrer[0]!.teile).toEqual(wahl);
    expect(r.fahrer[0]!.kart.werte.gewicht).toBeGreaterThan(1);
    expect(r.fahrer[1]!.kart.werte).toEqual(NEUTRAL);
    r.zeit = 0.1;
    teileSetzen(r, 0, STANDARD_WAHL);
    expect(r.fahrer[0]!.teile).toEqual(wahl);
    const allein = neuesRennen(strecke, 'Du', '#fff', false, 'basis', wahl);
    expect(allein.fahrer[allein.ich]!.teile).toEqual(wahl);
  });
});
