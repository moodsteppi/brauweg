// @vitest-environment node
/**
 * Probe der kleinen Logik hinter dem Spielbildschirm: Zeitabrechnung beim
 * Verstecken der Seite, Tastenkürzel neben Knöpfen und der Routenentwurf mit
 * festen Schlüsseln.
 */
import { describe, expect, it } from 'vitest';

import { entferneHalt, entwurfAus, halteFuerKern, schluesselgeber } from './routenentwurf';
import { spielkuerzel } from './tasten';
import { Zeitkonto } from './zeitkonto';

describe('Zeitkonto', () => {
  it('im Vordergrund ist alles bis jetzt abgerechnet', () => {
    const z = new Zeitkonto();
    expect(z.abgerechnetBis(5000)).toBe(5000);
    expect(z.zeige(6000)).toBe(0);
  });

  it('versteckt bei laufendem Spiel: Hintergrund-Sicherungen behalten den Zeitpunkt des Versteckens', () => {
    const z = new Zeitkonto();
    z.verstecke(10_000, true);
    // Die Sicherung alle 30 s und `pagehide` kommen später — die Zeit seit dem Verstecken fehlt dem Stand weiter.
    expect(z.abgerechnetBis(40_000)).toBe(10_000);
    z.verstecke(70_000, true);
    expect(z.abgerechnetBis(70_000)).toBe(10_000);
    // Zurück: genau die Zeit seit dem Verstecken, danach ist wieder alles abgerechnet.
    expect(z.zeige(130_000)).toBe(120);
    expect(z.abgerechnetBis(131_000)).toBe(131_000);
    expect(z.zeige(140_000)).toBe(0);
  });

  it('versteckt in der Pause oder im Menü: nichts nachzurechnen', () => {
    const z = new Zeitkonto();
    z.verstecke(10_000, false);
    expect(z.abgerechnetBis(50_000)).toBe(50_000);
    expect(z.zeige(600_000)).toBe(0);
  });
});

describe('Tastenkürzel', () => {
  const knopf = { tagName: 'BUTTON' };
  const feld = { tagName: 'INPUT' };
  const karte = { tagName: 'CANVAS' };

  it('auf der Karte: Leertaste hält an, R dreht, Esc bricht ab, Ziffern setzen das Tempo', () => {
    expect(spielkuerzel(' ', karte)).toBe('pause');
    expect(spielkuerzel('R', karte)).toBe('drehen');
    expect(spielkuerzel('Escape', null)).toBe('abbrechen');
    expect(spielkuerzel('2', karte)).toBe(2);
    expect(spielkuerzel('x', karte)).toBeNull();
  });

  it('ein fokussierter Knopf behält Leertaste und Enter, die übrigen Kürzel gelten weiter', () => {
    expect(spielkuerzel(' ', knopf)).toBeNull();
    expect(spielkuerzel('Enter', knopf)).toBeNull();
    expect(spielkuerzel(' ', { tagName: 'DIV', getAttribute: (n: string) => (n === 'role' ? 'tab' : null) })).toBeNull();
    expect(spielkuerzel('r', knopf)).toBe('drehen');
  });

  it('in Text- und Auswahlfeldern gilt kein Kürzel', () => {
    expect(spielkuerzel('r', feld)).toBeNull();
    expect(spielkuerzel('1', { tagName: 'SELECT' })).toBeNull();
    expect(spielkuerzel(' ', { tagName: 'DIV', isContentEditable: true })).toBeNull();
  });
});

describe('Routenentwurf', () => {
  const route = {
    halte: [
      { insel: 1, laden: [{ ware: 'holz' as const, menge: 20 }], entladen: [] },
      { insel: 2, laden: [], entladen: ['holz' as const] },
      { insel: 3, laden: [], entladen: [] },
    ],
  };

  it('Halte bekommen eindeutige Schlüssel; zum Kern gehen sie ohne', () => {
    const neu = schluesselgeber();
    const e = entwurfAus(route, neu);
    expect(new Set(e.map((h) => h.schluessel)).size).toBe(3);
    expect(halteFuerKern(e)).toEqual(route.halte);
    // Tiefe Kopie: Der Entwurf ändert die Route des Schiffs nicht.
    e[0].laden[0].menge = 5;
    expect(route.halte[0].laden[0].menge).toBe(20);
  });

  it('Löschen eines Halts davor lässt die offene Warenauswahl am selben Halt', () => {
    const e = entwurfAus(route, schluesselgeber());
    const auswahl = { halt: e[2].schluessel, art: 'laden' as const };
    const r = entferneHalt(e, e[0].schluessel, auswahl);
    expect(r.auswahl).toBe(auswahl);
    expect(r.halte.find((h) => h.schluessel === r.auswahl!.halt)?.insel).toBe(3);
  });

  it('Löschen des Halts mit offener Warenauswahl schließt sie', () => {
    const e = entwurfAus(route, schluesselgeber());
    const r = entferneHalt(e, e[1].schluessel, { halt: e[1].schluessel, art: 'entladen' as const });
    expect(r.auswahl).toBeNull();
    expect(r.halte.map((h) => h.insel)).toEqual([1, 3]);
  });
});
