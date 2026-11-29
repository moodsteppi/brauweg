// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { WAREN } from './katalog';
import { befehl, laden, nachrechnen, neuesSpiel, sichtFuer, speichern, takt } from './index';
import { lagerMaxVon } from './abgeleitet';

describe('Determinismus', () => {
  it('gleiche Saat und gleiche Befehle ergeben bitgleich denselben Stand', () => {
    const a = neuesSpiel({ saat: 77, bots: 2, staerke: 'schwer', kampf: true });
    const b = neuesSpiel({ saat: 77, bots: 2, staerke: 'schwer', kampf: true });
    for (const s of [a, b]) {
      takt(s, 300);
      befehl(s, 0, { art: 'handel', insel: s.spieler[0].heimat, ware: 'ziegel', menge: 5 });
      takt(s, 25 * 60);
    }
    expect(speichern(a)).toBe(speichern(b));
    const c = neuesSpiel({ saat: 78, bots: 2, staerke: 'schwer', kampf: true });
    takt(c, 300);
    expect(speichern(c)).not.toBe(speichern(a));
  });
});

describe('Speichern und Laden', () => {
  it('sind verlustfrei: Der geladene Stand läuft bitgleich weiter', () => {
    const s = neuesSpiel({ saat: 5, bots: 2, staerke: 'mittel', kampf: true });
    takt(s, 20 * 60);
    const text = speichern(s);
    const geladen = laden(text);
    expect(speichern(geladen)).toBe(text);
    expect(sichtFuer(geladen, 0).eigen).toEqual(sichtFuer(s, 0).eigen);
    expect(Array.from(geladen.karte.belegt)).toEqual(Array.from(s.karte.belegt));
    expect(Array.from(geladen.abgeleitet.einfluss[1])).toEqual(Array.from(s.abgeleitet.einfluss[1]));
    takt(s, 10 * 60);
    takt(geladen, 10 * 60);
    expect(speichern(geladen)).toBe(speichern(s));
  });

  it('lehnt eine fremde Version ab', () => {
    const text = speichern(neuesSpiel({ saat: 5, bots: 0 }));
    const d = JSON.parse(text);
    d.version = 999;
    expect(() => laden(JSON.stringify(d))).toThrow(/Version/);
  });

  it('bleibt klein: ein Stand nach 30 Minuten mit drei Bots unter 300 kB', () => {
    const s = neuesSpiel({ saat: 5, bots: 3 });
    takt(s, 30 * 60);
    const t0 = performance.now();
    const text = speichern(s);
    const t1 = performance.now();
    laden(text);
    const t2 = performance.now();
    expect(text.length).toBeLessThan(300 * 1024);
    expect(t1 - t0).toBeLessThan(200);
    expect(t2 - t1).toBeLessThan(500);
  });
});

describe('Nachrechnen', () => {
  it('rechnet 8 Stunden in deutlich unter einer Sekunde, ohne Strafe und mit Lagergrenze', () => {
    const s = neuesSpiel({ saat: 9, bots: 3, staerke: 'schwer', kampf: true });
    takt(s, 60 * 60);
    const talerVorher = s.spieler.map((p) => p.taler);
    const bewohnerVorher = s.spieler.map((p) => sichtFuer(s, p.id).eigen.bewohnerGesamt);
    const zufriedenVorher = s.gebaeude.filter((g) => g.haus).map((g) => g.haus!.zufriedenheit);
    const taktVorher = s.takt;
    const lagerVorher = s.inseln.map((i) => ({ ...i.lager }));
    const t0 = performance.now();
    const r = nachrechnen(s, 10 * 3600);
    const dauer = performance.now() - t0;
    // Ziel am iPhone: unter 1 s. Hier großzügig, falls die Prüfmaschine trödelt.
    expect(dauer).toBeLessThan(1000);
    expect(r.sekunden).toBe(8 * 3600);
    expect(s.takt).toBe(taktVorher + 8 * 3600);
    s.spieler.forEach((p, i) => {
      expect(p.taler).toBeGreaterThanOrEqual(talerVorher[i]);
      expect(sichtFuer(s, p.id).eigen.bewohnerGesamt).toBe(bewohnerVorher[i]);
    });
    s.gebaeude
      .filter((g) => g.haus)
      .forEach((g, i) => expect(g.haus!.zufriedenheit).toBeGreaterThanOrEqual(zufriedenVorher[i] - 1e-12));
    for (const insel of s.inseln) {
      const max = lagerMaxVon(s, insel.id);
      for (const w of WAREN) {
        expect(insel.lager[w]).toBeGreaterThanOrEqual(0);
        // Über der Grenze nur, was schon vorher darüber lag.
        expect(insel.lager[w]).toBeLessThanOrEqual(Math.max(max, lagerVorher[insel.id][w]) + 1e-6);
      }
    }
    // Das Spiel läuft danach normal weiter.
    takt(s, 60);
    console.info(`nachrechnen 8 h: ${dauer.toFixed(1)} ms`);
  });

  it('füllt die Lager bis zur Grenze und nicht weiter', () => {
    const s = neuesSpiel({ saat: 9, bots: 1, kampf: false });
    takt(s, 30 * 60);
    nachrechnen(s, 8 * 3600);
    const heimat = s.inseln[s.spieler[1].heimat];
    const max = lagerMaxVon(s, heimat.id);
    expect(max).toBeGreaterThan(0);
    for (const w of WAREN) expect(heimat.lager[w]).toBeLessThanOrEqual(max + 1);
    // Holz läuft beim Bot immer über: Es steht danach an der Grenze.
    expect(heimat.lager.holz).toBeGreaterThan(max - 2);
  });
});
