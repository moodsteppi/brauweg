import { describe, expect, it } from 'vitest';

import type { Spielart } from '../../../api';
import type { Spielartwahl } from '../../../spielarten/useSpielarten';
import type { Lobbydaten } from '../bahnwahl';
import type { Karte } from '../karte';
import {
  istNeueBahn,
  istNeueSpielart,
  istNeuerKurs,
  nurNeueSpielarten,
  ohneNeueBahnen,
  ohneNeueKurse,
  ohneNeueSpielarten,
} from './filter';

/*
 * Der Filter zwischen altem und neuem Golf (docs/GOLF-NEU-UMSETZUNG.md,
 * Abschnitt 3): Ohne Schalter darf das alte Menü keinen neuen Kurs zeigen,
 * wählen oder suchen — auch dann nicht, wenn die gemerkte Wahl aus einer
 * Sitzung MIT Schalter stammt.
 */

const ALT_1: Spielart = { id: 'anfaengerrunde', config: { kurs: 'anfaengerrunde', variante: 'anfaengerrunde' }, runden: 6 };
const ALT_2: Spielart = { id: 'eiszeit', config: { kurs: 'eiszeit', variante: 'eiszeit' }, runden: 8 };
const NEU_1: Spielart = { id: 'burghof', config: { kurs: 'burghof', variante: 'burghof', bahnsatz: 'neu' }, runden: 6 };
const NEU_2: Spielart = { id: 'eisberg', config: { kurs: 'eisberg', variante: 'eisberg', bahnsatz: 'neu' }, runden: 6 };

function wahl(spielarten: readonly Spielart[] | null, gewaehlt: Spielart | null): Spielartwahl {
  return { spielarten, gewaehlt, waehle: () => {}, fehler: false };
}

describe('istNeueSpielart', () => {
  it('erkennt das Kennzeichen des Moduls im Regelsatz (`config.bahnsatz`)', () => {
    expect(istNeueSpielart({ id: 'sonstwie', config: { bahnsatz: 'neu' } })).toBe(true);
    expect(istNeueSpielart({ id: 'sonstwie', config: { bahnsatz: 'alt' } })).toBe(false);
  });

  it('erkennt ein Feld `neu` an der Spielart, falls der Server es durchreicht', () => {
    expect(istNeueSpielart({ id: 'sonstwie', config: {}, neu: true })).toBe(true);
  });

  it('erkennt die drei neuen Kurse auch ohne Kennzeichen an der Kennung', () => {
    for (const id of ['burghof', 'piratenbucht', 'eisberg']) {
      expect(istNeueSpielart({ id, config: {} })).toBe(true);
    }
    expect(istNeueSpielart({ id: 'x', config: { kurs: 'eisberg' } })).toBe(true);
  });

  it('lässt die alten Kurse alt — auch „Eiszeit" ist nicht „Eisberg"', () => {
    for (const art of [ALT_1, ALT_2]) expect(istNeueSpielart(art)).toBe(false);
    expect(istNeueSpielart({ id: 'profi' })).toBe(false);
    expect(istNeueSpielart({ id: 'profi', config: null })).toBe(false);
  });
});

describe('Kurse und Bahnen', () => {
  it('kennt die neuen Kurse und die Vorsilbe der neuen Bahnen', () => {
    expect(istNeuerKurs('piratenbucht')).toBe(true);
    expect(istNeuerKurs('wasserspiele')).toBe(false);
    expect(istNeuerKurs(null)).toBe(false);
    expect(istNeueBahn('neu-burghof-1-burgtor')).toBe(true);
    expect(istNeueBahn('k01-der-erste-schlag')).toBe(false);
    expect(istNeueBahn(undefined)).toBe(false);
  });
});

describe('ohneNeueSpielarten (altes Golf)', () => {
  it('blendet die neuen Spielarten aus', () => {
    const gefiltert = ohneNeueSpielarten(wahl([ALT_1, NEU_1, ALT_2, NEU_2], ALT_2));
    expect(gefiltert.spielarten).toEqual([ALT_1, ALT_2]);
    expect(gefiltert.gewaehlt).toBe(ALT_2);
  });

  it('fällt auf die erste alte zurück, wenn die gemerkte Wahl eine neue ist', () => {
    // Die Wahl stammt aus einer Sitzung mit Schalter: Quick-Play suchte sonst im Topf des neuen Kurses.
    const gefiltert = ohneNeueSpielarten(wahl([ALT_1, NEU_1, ALT_2], NEU_1));
    expect(gefiltert.gewaehlt).toBe(ALT_1);
  });

  it('gibt DASSELBE Objekt zurück, solange es nichts auszublenden gibt', () => {
    // Heute der Normalfall — und der Grund, warum das alte Golf sich nicht anders verhält.
    const original = wahl([ALT_1, ALT_2], ALT_1);
    expect(ohneNeueSpielarten(original)).toBe(original);
    const ladend = wahl(null, null);
    expect(ohneNeueSpielarten(ladend)).toBe(ladend);
  });

  it('bleibt ohne alte Spielarten leer statt eine neue zu wählen', () => {
    const gefiltert = ohneNeueSpielarten(wahl([NEU_1, NEU_2], NEU_1));
    expect(gefiltert.spielarten).toEqual([]);
    expect(gefiltert.gewaehlt).toBeNull();
  });

  it('reicht `waehle` und `fehler` unverändert durch', () => {
    const waehle = (): void => {};
    const gefiltert = ohneNeueSpielarten({ spielarten: [ALT_1, NEU_1], gewaehlt: ALT_1, waehle, fehler: true });
    expect(gefiltert.waehle).toBe(waehle);
    expect(gefiltert.fehler).toBe(true);
  });
});

describe('nurNeueSpielarten (Golf neu)', () => {
  it('zeigt nur die neuen und wählt die erste, wenn die gemerkte Wahl alt ist', () => {
    const gefiltert = nurNeueSpielarten(wahl([ALT_1, NEU_1, ALT_2, NEU_2], ALT_2));
    expect(gefiltert.spielarten).toEqual([NEU_1, NEU_2]);
    expect(gefiltert.gewaehlt).toBe(NEU_1);
  });

  it('behält eine neue Wahl', () => {
    expect(nurNeueSpielarten(wahl([ALT_1, NEU_1, NEU_2], NEU_2)).gewaehlt).toBe(NEU_2);
  });

  it('ist leer, solange der Server die neuen Kurse nicht kennt', () => {
    const gefiltert = nurNeueSpielarten(wahl([ALT_1, ALT_2], ALT_1));
    expect(gefiltert.spielarten).toEqual([]);
    expect(gefiltert.gewaehlt).toBeNull();
  });
});

describe('ohneNeueKurse und ohneNeueBahnen (Bahnauswahl des alten Golf)', () => {
  const daten: Lobbydaten = {
    kurse: [
      { kennung: 'anfaengerrunde', name: 'Anfängerrunde', beschreibung: '', bahnen: ['k01-a'] },
      { kennung: 'burghof', name: 'Burghof', beschreibung: '', bahnen: ['neu-burghof-1-burgtor'] },
    ],
    themen: [{ kennung: 'sand', name: 'Sand' }],
    bahnThemen: {},
    eigeneAuswahl: 'Eigene Bahnwahl',
  };

  it('nimmt die neuen Kurse aus den Lobbydaten und lässt den Rest stehen', () => {
    const lobby = { daten, vorgabe: { loecher: 9 } };
    const gefiltert = ohneNeueKurse(lobby);
    expect(gefiltert.daten?.kurse.map((k) => k.kennung)).toEqual(['anfaengerrunde']);
    expect(gefiltert.daten?.themen).toBe(daten.themen);
    expect(gefiltert.vorgabe).toBe(lobby.vorgabe);
    // Das Original bleibt unberührt — die Daten liegen in einem Zwischenspeicher.
    expect(daten.kurse).toHaveLength(2);
  });

  it('gibt dasselbe Objekt zurück, wenn nichts zu filtern ist oder die Daten noch fehlen', () => {
    const ohne = { daten: { ...daten, kurse: [daten.kurse[0]!] }, vorgabe: {} };
    expect(ohneNeueKurse(ohne)).toBe(ohne);
    const leer = { daten: null, vorgabe: {} };
    expect(ohneNeueKurse(leer)).toBe(leer);
  });

  it('nimmt die neuen Bahnen aus dem Katalog — an der Kennung oder am Kurs erkannt', () => {
    const bahn = (id: string, kurs?: string): Karte =>
      ({ id, name: id, schwierigkeit: 1, breite: 10, hoehe: 10, par: 2, schlagLimit: 6, zeitLimitS: 60, abschlaege: [[1, 1], [2, 1]], loch: [5, 5], waende: [], zonen: [], kurs }) as Karte;
    const katalog = [bahn('k01-a'), bahn('neu-burghof-1-burgtor', 'burghof'), bahn('sonderbar', 'eisberg'), bahn('k02-b')];
    expect(ohneNeueBahnen(katalog).map((k) => k.id)).toEqual(['k01-a', 'k02-b']);
    const alt = [bahn('k01-a'), bahn('k02-b')];
    expect(ohneNeueBahnen(alt)).toBe(alt);
  });
});
