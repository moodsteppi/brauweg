/**
 * Probe der drei Spielstände und der Einstellungen im Gerät: lesen, schreiben,
 * kaputte und halbe Einträge, voller oder fehlender Speicher.
 */
import { describe, expect, it } from 'vitest';

import {
  EINSTELLUNGEN_VORGABE,
  freierPlatz,
  ladeEinstellungen,
  ladeText,
  letzterPlatz,
  loesche,
  plaetze,
  speichere,
  speichereEinstellungen,
  type Ablage,
  type Kopfzeile,
} from './speicher';

function ablage(): Ablage & { daten: Map<string, string> } {
  const daten = new Map<string, string>();
  return {
    daten,
    getItem: (k) => daten.get(k) ?? null,
    setItem: (k, v) => void daten.set(k, v),
    removeItem: (k) => void daten.delete(k),
  };
}

const kopf = (gespeichert: number): Kopfzeile => ({ name: 'Robin', takt: 600, gespeichert, bewohner: 24, stufe: 1, saat: 7 });

describe('Spielstände', () => {
  it('leer, belegt, gelesen und gelöscht', () => {
    const a = ablage();
    expect(plaetze(a).map((p) => p.art)).toEqual(['leer', 'leer', 'leer']);
    expect(speichere(1, 'STAND', kopf(1000), a)).toBe(true);
    const liste = plaetze(a);
    expect(liste.map((p) => p.art)).toEqual(['leer', 'belegt', 'leer']);
    expect(liste[1]).toEqual({ art: 'belegt', kopf: kopf(1000) });
    expect(ladeText(1, a)).toBe('STAND');
    expect(freierPlatz(liste)).toBe(0);
    loesche(1, a);
    expect(plaetze(a).every((p) => p.art === 'leer')).toBe(true);
  });

  it('„Fortsetzen“ nimmt den zuletzt gespeicherten Platz', () => {
    const a = ablage();
    speichere(0, 'A', kopf(500), a);
    speichere(2, 'C', kopf(900), a);
    speichere(1, 'B', kopf(700), a);
    expect(letzterPlatz(plaetze(a))).toBe(2);
    expect(letzterPlatz(plaetze(ablage()))).toBe(-1);
  });

  it('eine unlesbare oder halbe Kopfzeile heißt „kaputt“, nicht „leer“', () => {
    const a = ablage();
    a.daten.set('brosiedler.platz.0', 'STAND');
    a.daten.set('brosiedler.platz.0.kopf', '{kaputt');
    a.daten.set('brosiedler.platz.1.kopf', JSON.stringify(kopf(1)));
    a.daten.set('brosiedler.platz.2', 'STAND');
    a.daten.set('brosiedler.platz.2.kopf', JSON.stringify({ name: 'x' }));
    expect(plaetze(a).map((p) => p.art)).toEqual(['kaputt', 'kaputt', 'kaputt']);
    // Ein kaputter Platz ist nicht frei: Man soll ihn bewusst löschen, nicht versehentlich überschreiben.
    expect(freierPlatz(plaetze(a))).toBe(-1);
  });

  it('voller Speicher: speichere meldet false statt zu werfen', () => {
    const a = ablage();
    a.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    expect(speichere(0, 'STAND', kopf(1), a)).toBe(false);
  });

  it('ohne Speicher (gesperrt): alles leer, nichts wirft', () => {
    expect(plaetze(null).map((p) => p.art)).toEqual(['leer', 'leer', 'leer']);
    expect(speichere(0, 'x', kopf(1), null)).toBe(false);
    expect(ladeText(0, null)).toBeNull();
    expect(() => loesche(0, null)).not.toThrow();
    const wirft: Ablage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => undefined,
      removeItem: () => undefined,
    };
    expect(plaetze(wirft).map((p) => p.art)).toEqual(['leer', 'leer', 'leer']);
  });

  it('nur drei Plätze', () => {
    expect(speichere(3, 'x', kopf(1), ablage())).toBe(false);
  });
});

describe('Einstellungen', () => {
  it('Vorgabe, Speichern und Laden', () => {
    const a = ablage();
    expect(ladeEinstellungen(a)).toEqual(EINSTELLUNGEN_VORGABE);
    speichereEinstellungen({ qualitaet: 'niedrig', hinweiseGesehen: ['willkommen'], hinweiseAus: false }, a);
    expect(ladeEinstellungen(a)).toEqual({ qualitaet: 'niedrig', hinweiseGesehen: ['willkommen'], hinweiseAus: false });
  });

  it('fremde Werte fallen auf die Vorgabe zurück', () => {
    const a = ablage();
    a.daten.set('brosiedler.einstellungen', JSON.stringify({ qualitaet: 'ultra', hinweiseGesehen: [1, 'markt'], hinweiseAus: 'ja' }));
    expect(ladeEinstellungen(a)).toEqual({ qualitaet: 'auto', hinweiseGesehen: ['markt'], hinweiseAus: false });
    a.daten.set('brosiedler.einstellungen', 'kein json');
    expect(ladeEinstellungen(a)).toEqual(EINSTELLUNGEN_VORGABE);
  });
});
