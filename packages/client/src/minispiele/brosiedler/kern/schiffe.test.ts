// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { SCHIFFE, kaufpreis, verkaufpreis } from './katalog';
import { befehl, neuesSpiel, sichtFuer, takt } from './index';
import { neuesSchiff } from './schiffe';
import { baueMitStrasse, kontorplatzAufFreierInsel } from './testhilfe';

describe('Handelsrouten', () => {
  it('eine Route bringt Waren von der Heimat zur Kolonie, Schiffe melden Position und Kurs', () => {
    const s = neuesSpiel({ saat: 31, bots: 0, kampf: false });
    const heimat = s.spieler[0].heimat;
    const ziel = kontorplatzAufFreierInsel(s, 0);
    expect(befehl(s, 0, { art: 'bauen', gebaeude: 'kontor', x: ziel.x, y: ziel.y }).ok).toBe(true);
    s.inseln[heimat].lager.fisch = 30;
    const schiff = s.schiffe.find((x) => x.besitzer === 0)!;
    const r = befehl(s, 0, {
      art: 'route',
      schiff: schiff.id,
      route: {
        halte: [
          { insel: heimat, laden: [{ ware: 'fisch', menge: 20 }], entladen: [] },
          { insel: ziel.insel, laden: [], entladen: ['fisch'] },
        ],
      },
    });
    expect(r).toEqual({ ok: true });
    const start = { x: schiff.x, y: schiff.y };
    takt(s, 20);
    const sicht = sichtFuer(s, 0).schiffe.find((x) => x.id === schiff.id)!;
    expect(sicht.ladung).toEqual({ fisch: 20 });
    takt(s, 30);
    const unterwegs = sichtFuer(s, 0).schiffe.find((x) => x.id === schiff.id)!;
    expect(unterwegs.zustand).toBe('faehrt');
    expect(Math.hypot(unterwegs.x - start.x, unterwegs.y - start.y)).toBeGreaterThan(5);
    expect(unterwegs.kurs).toBeGreaterThanOrEqual(0);
    expect(unterwegs.kurs).toBeLessThan(360);
    // Fremde sehen das Schiff, aber nicht seine Ladung.
    takt(s, 10 * 60);
    expect(s.inseln[ziel.insel].lager.fisch).toBeGreaterThanOrEqual(20);
    expect(sichtFuer(s, 0).ziele.find((z) => z.id === 'erste_route')!.erreicht).not.toBeNull();
    expect(sichtFuer(s, 0).ziele.find((z) => z.id === 'zweite_insel')!.erreicht).not.toBeNull();
  });

  it('Routen nur zwischen eigenen Kontoren', () => {
    const s = neuesSpiel({ saat: 31, bots: 1, kampf: false });
    const schiff = s.schiffe.find((x) => x.besitzer === 0)!;
    const fremd = s.spieler[1].heimat;
    const r = befehl(s, 0, {
      art: 'route',
      schiff: schiff.id,
      route: { halte: [{ insel: s.spieler[0].heimat, laden: [], entladen: [] }, { insel: fremd, laden: [], entladen: [] }] },
    });
    expect(r).toEqual({ ok: false, grund: 'kein_kontor' });
  });

  it('Werft baut ein Handelsschiff', () => {
    const s = neuesSpiel({ saat: 31, bots: 0, kampf: false });
    const werft = baueMitStrasse(s, 0, 'werft');
    const lager = s.inseln[s.spieler[0].heimat].lager;
    lager.bretter = 20;
    const vorher = s.schiffe.filter((x) => x.besitzer === 0).length;
    expect(befehl(s, 0, { art: 'schiffBauen', werft, schiff: 'handelsschiff' })).toEqual({ ok: true });
    expect(befehl(s, 0, { art: 'schiffBauen', werft, schiff: 'handelsschiff' })).toEqual({ ok: false, grund: 'werft_belegt' });
    takt(s, SCHIFFE.handelsschiff.bauzeit);
    expect(s.schiffe.filter((x) => x.besitzer === 0).length).toBe(vorher + 1);
    expect(befehl(s, 0, { art: 'schiffBauen', werft, schiff: 'kriegsschiff' })).toEqual({ ok: false, grund: 'kampf_aus' });
  });
});

describe('Fahrender Händler', () => {
  it('kauft und verkauft zu festen Preisen, mit begrenztem Vorrat', () => {
    const s = neuesSpiel({ saat: 31, bots: 0, kampf: false });
    const insel = s.spieler[0].heimat;
    const lager = s.inseln[insel].lager;
    const taler = s.spieler[0].taler;
    expect(befehl(s, 0, { art: 'handel', insel, ware: 'werkzeug', menge: 5 })).toEqual({ ok: true, id: 5 });
    expect(s.spieler[0].taler).toBe(taler - 5 * kaufpreis('werkzeug'));
    expect(lager.werkzeug).toBe(5);
    expect(befehl(s, 0, { art: 'handel', insel, ware: 'holz', menge: -10 })).toEqual({ ok: true, id: 10 });
    expect(s.spieler[0].taler).toBe(taler - 5 * kaufpreis('werkzeug') + 10 * verkaufpreis('holz'));
    expect(befehl(s, 0, { art: 'handel', insel, ware: 'wein', menge: -1 })).toEqual({ ok: false, grund: 'lager_leer' });
    // Mehr als der Vorrat geht nicht.
    s.spieler[0].taler = 1e6;
    befehl(s, 0, { art: 'handel', insel, ware: 'glas', menge: 30 });
    expect(befehl(s, 0, { art: 'handel', insel, ware: 'glas', menge: 1 })).toEqual({ ok: false, grund: 'haendler_leer' });
    const fremd = neuesSpiel({ saat: 31, bots: 1, kampf: false });
    expect(befehl(fremd, 0, { art: 'handel', insel: fremd.spieler[1].heimat, ware: 'holz', menge: 1 })).toEqual({ ok: false, grund: 'kein_kontor' });
  });
});

describe('Kampf', () => {
  it('ein Kriegsschiff übernimmt nach Dauerbeschuss das Kontor samt Insel', () => {
    const s = neuesSpiel({ saat: 31, bots: 1, staerke: 'leicht', kampf: true });
    s.spieler[0].hoechsteStufe = 2;
    const kontor = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 0)!;
    const krieger = neuesSchiff(s, 0, 'kriegsschiff', kontor.hafen);
    const ziel = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 1)!;
    const insel = ziel.insel;
    expect(befehl(s, 0, { art: 'angriff', schiff: krieger.id, ziel: kontor.id })).toEqual({ ok: false, grund: 'kein_ziel' });
    expect(befehl(s, 0, { art: 'angriff', schiff: krieger.id, ziel: ziel.id })).toEqual({ ok: true });
    let erobert = -1;
    for (let t = 0; t < 30 * 60 && erobert < 0; t += 10) {
      takt(s, 10);
      if (s.inseln[insel].besitzer === 0) erobert = s.takt;
    }
    expect(erobert).toBeGreaterThan(0);
    expect(s.gebaeude.filter((g) => g.insel === insel).every((g) => g.besitzer === 0)).toBe(true);
    expect(s.spieler[1].heimat).not.toBe(insel);
    const sicht0 = sichtFuer(s, 0);
    expect(sicht0.ereignisse.some((e) => e.art === 'insel_erobert')).toBe(true);
    expect(sicht0.ziele.find((z) => z.id === 'erste_eroberung')!.erreicht).not.toBeNull();
    expect(sichtFuer(s, 1).ereignisse.some((e) => e.art === 'insel_verloren')).toBe(true);
    // Das Lager der Insel gehört jetzt dem Sieger.
    expect(sicht0.inseln[insel].lager).not.toBeNull();
  });

  it('ein Wachturm wehrt einen einzelnen Angreifer ab', () => {
    const s = neuesSpiel({ saat: 31, bots: 1, staerke: 'leicht', kampf: true });
    s.spieler[1].bot = null;
    s.spieler[1].hoechsteStufe = 2;
    const lager1 = s.inseln[s.spieler[1].heimat].lager;
    lager1.ziegel = 20;
    lager1.werkzeug = 10;
    lager1.bretter = 20;
    const ziel = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 1)!;
    // Den Turm direkt an den Straßenring des Kontors.
    let best: [number, number] | null = null;
    for (let y = ziel.y - 2; y <= ziel.y + 4 && !best; y++) {
      for (let x = ziel.x - 2; x <= ziel.x + 4 && !best; x++) {
        if (befehl(s, 1, { art: 'bauen', gebaeude: 'wachturm', x, y }).ok) best = [x, y];
      }
    }
    expect(best).not.toBeNull();
    s.spieler[0].hoechsteStufe = 2;
    const kontor0 = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 0)!;
    const krieger = neuesSchiff(s, 0, 'kriegsschiff', kontor0.hafen);
    befehl(s, 0, { art: 'angriff', schiff: krieger.id, ziel: ziel.id });
    takt(s, 20 * 60);
    expect(s.inseln[ziel.insel].besitzer).toBe(1);
    expect(s.schiffe.some((x) => x.id === krieger.id)).toBe(false);
  });

  it('ohne Kampf gibt es keinen Angriff und keine Piraten', () => {
    const s = neuesSpiel({ saat: 31, bots: 1, kampf: false });
    const kontor = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 0)!;
    const krieger = neuesSchiff(s, 0, 'kriegsschiff', kontor.hafen);
    const ziel = s.gebaeude.find((g) => g.art === 'kontor' && g.besitzer === 1)!;
    expect(befehl(s, 0, { art: 'angriff', schiff: krieger.id, ziel: ziel.id })).toEqual({ ok: false, grund: 'kampf_aus' });
    takt(s, 40 * 60);
    expect(s.schiffe.some((x) => x.art === 'piratenschiff')).toBe(false);
  });

  it('Piraten tauchen auf und rauben beladene Handelsschiffe', () => {
    const s = neuesSpiel({ saat: 31, bots: 0, kampf: true });
    const heimat = s.spieler[0].heimat;
    const ziel = kontorplatzAufFreierInsel(s, 0);
    befehl(s, 0, { art: 'bauen', gebaeude: 'kontor', x: ziel.x, y: ziel.y });
    const schiff = s.schiffe.find((x) => x.besitzer === 0)!;
    befehl(s, 0, {
      art: 'route',
      schiff: schiff.id,
      route: {
        halte: [
          { insel: heimat, laden: [{ ware: 'holz', menge: 5 }], entladen: [] },
          { insel: ziel.insel, laden: [], entladen: [] },
        ],
      },
    });
    let gesichtet = false;
    let ueberfall = false;
    for (let m = 0; m < 90 && !ueberfall; m++) {
      takt(s, 60);
      s.inseln[heimat].lager.holz = 40;
      const e = sichtFuer(s, 0).ereignisse;
      gesichtet ||= e.some((x) => x.art === 'piraten_gesichtet');
      ueberfall ||= e.some((x) => x.art === 'piraten_ueberfall');
    }
    expect(gesichtet).toBe(true);
    expect(ueberfall).toBe(true);
  });
});
