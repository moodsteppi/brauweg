// @vitest-environment node
/**
 * Probe des Adapters Kern-Sicht → Bühne: Gelände aus dem Kernboden, ebene
 * Bauplätze, Version nur bei echter Änderung, Gerüst für neue Gebäude und
 * weiches Gleiten der Schiffe zwischen zwei Takten.
 */
import { describe, expect, it } from 'vitest';

import { BAUZEIT_ANZEIGE, EBENE, STILL_NACH, Weltadapter, bauhoehe, baumart, feldhoehe, kuestenabstand, type AdapterSicht } from './adapter';
import { BAUM, BODEN, STRASSE } from './buehne/welt';
import { befehl, neuesSpiel, sichtFuer, takt } from './kern';

const B = 8;

/** Eine 8×8-Welt: Wasser rundum, in der Mitte 4×4 Wiese (Insel 0). */
function kleineSicht(teil: Partial<AdapterSicht> = {}): AdapterSicht {
  const n = B * B;
  const boden = new Uint8Array(n);
  const insel = new Int16Array(n).fill(-1);
  for (let y = 2; y < 6; y++) {
    for (let x = 2; x < 6; x++) {
      boden[y * B + x] = BODEN.wiese;
      insel[y * B + x] = 0;
    }
  }
  return {
    takt: 0,
    karte: { breite: B, hoehe: B, boden, stufe: new Uint8Array(n), insel, baum: new Uint8Array(n), strasse: new Uint8Array(n), belegt: new Int32Array(n) },
    kartenVersion: 0,
    gebaeudeVersion: 0,
    inseln: [{ klima: 'mitte' }],
    gebaeude: [],
    schiffe: [],
    ...teil,
  } as unknown as AdapterSicht;
}

function schiff(x: number, y: number, kurs: number, zustand: 'faehrt' | 'liegt' = 'faehrt') {
  return { id: 1, art: 'handelsschiff', besitzer: 0, name: 'A', x, y, kurs, zustand, lebenspunkte: 60, lebenspunkteMax: 60, angriff: -1, ladung: {}, route: null, laderaum: 40 };
}

describe('Weltadapter', () => {
  it('baut Gelände: Wasser unter null, Wiese auf der Bauebene, Version 1', () => {
    const a = new Weltadapter(B, B);
    a.aktualisiere(kleineSicht());
    const w = a.welt;
    expect(w.version).toBe(1);
    expect(w.hoehen.length).toBe((B + 1) * (B + 1));
    expect(w.hoehen[0]).toBeLessThan(0);
    // Ecke (4,4) liegt mitten in der Wiese: alle vier Nachbarfelder auf der Ebene.
    expect(w.hoehen[4 * (B + 1) + 4]).toBeCloseTo(EBENE, 5);
    expect(w.boden[3 * B + 3]).toBe(BODEN.wiese);
  });

  it('zählt die Version nicht hoch, wenn sich nichts geändert hat', () => {
    const a = new Weltadapter(B, B);
    const s = kleineSicht();
    a.aktualisiere(s);
    a.aktualisiere({ ...s, kartenVersion: 5, takt: 3 });
    expect(a.welt.version).toBe(1);
  });

  it('Straßen und Bäume: Feldweg, Pflaster an der Stadt, Waldboden unter Bäumen', () => {
    const s = kleineSicht();
    s.karte.strasse[2 * B + 2] = 1;
    s.karte.strasse[5 * B + 5] = 1;
    s.karte.baum[3 * B + 4] = 1;
    const marktplatz = { id: 9, art: 'kontor', x: 3, y: 3, groesse: 1, drehung: 0, besitzer: 0, insel: 0, stillgelegt: false, angeschlossen: true, weglaenge: 0, tempo: 1, arbeitet: false, fortschritt: 0, beschuss: 0, bau: null, haus: null };
    const a = new Weltadapter(B, B);
    a.aktualisiere({ ...s, gebaeude: [marktplatz] } as unknown as AdapterSicht);
    expect(a.welt.strasse[2 * B + 2]).toBe(STRASSE.pflaster);
    expect(a.welt.strasse[5 * B + 5]).toBe(STRASSE.feldweg);
    expect(a.welt.baum[3 * B + 4]).not.toBe(BAUM.keiner);
    expect(a.welt.boden[3 * B + 4]).toBe(BODEN.waldboden);
  });

  it('ebnet die Grundfläche jedes Gebäudes', () => {
    const s = kleineSicht();
    // Ein 2×2-Gebäude am Rand der Wiese: Ohne Ebnen zöge das Wasser zwei Ecken herunter.
    const g = { id: 3, art: 'weizenfeld', x: 2, y: 2, groesse: 2, drehung: 0, besitzer: 0, insel: 0, stillgelegt: false, angeschlossen: true, weglaenge: 1, tempo: 1, arbeitet: true, fortschritt: 0, beschuss: 0, bau: null, haus: null };
    const a = new Weltadapter(B, B);
    a.aktualisiere({ ...s, gebaeude: [g] } as unknown as AdapterSicht);
    const h = (x: number, y: number) => a.welt.hoehen[y * (B + 1) + x];
    for (let y = 2; y <= 4; y++) for (let x = 2; x <= 4; x++) expect(h(x, y)).toBeCloseTo(EBENE, 5);
    expect(a.welt.boden[2 * B + 2]).toBe(BODEN.feld);
    expect(a.welt.gebaeude[0].aktiv).toBe(true);
    // Beim ersten Bild steht alles fertig da.
    expect(a.welt.gebaeude[0].bau).toBe(1);
  });

  it('ein Gebäude auf Bergboden gräbt keine Senke: das Plateau liegt auf Berghöhe, wie die Bauvorschau', () => {
    const s = kleineSicht();
    for (let y = 2; y < 6; y++) {
      for (let x = 2; x < 6; x++) {
        s.karte.boden[y * B + x] = BODEN.berg;
        s.karte.stufe[y * B + x] = 2;
      }
    }
    const g = { id: 5, art: 'erzmine', x: 3, y: 3, groesse: 2, drehung: 0, besitzer: 0, insel: 0, stillgelegt: false, angeschlossen: true, weglaenge: 1, tempo: 1, arbeitet: false, fortschritt: 0, beschuss: 0, bau: null, haus: null };
    const ohne = new Weltadapter(B, B);
    ohne.aktualisiere(s);
    const a = new Weltadapter(B, B);
    a.aktualisiere({ ...s, gebaeude: [g] } as unknown as AdapterSicht);
    // Die Mitte der Grundfläche: rundum Berg, ohne Gebäude dieselbe Höhe wie mit.
    const mitte = 4 * (B + 1) + 4;
    expect(a.welt.hoehen[mitte]).toBeCloseTo(ohne.welt.hoehen[mitte], 5);
    expect(a.welt.hoehen[mitte]).toBeCloseTo(feldhoehe(BODEN.berg, 2), 5);
    expect(bauhoehe(BODEN.berg, 2)).toBe(feldhoehe(BODEN.berg, 2));
  });

  it('eine unveränderte Hügelecke gilt beim Teil-Update nicht als geändert (Float32)', () => {
    const s = kleineSicht();
    for (let y = 2; y < 6; y++) for (let x = 2; x < 6; x++) s.karte.boden[y * B + x] = BODEN.huegel;
    const g = { id: 6, art: 'erzmine', x: 3, y: 3, groesse: 2, drehung: 0, besitzer: 0, insel: 0, stillgelegt: false, angeschlossen: true, weglaenge: 1, tempo: 1, arbeitet: false, fortschritt: 0, beschuss: 0, bau: null, haus: null };
    const a = new Weltadapter(B, B);
    const mit = { ...s, gebaeude: [g] } as unknown as AdapterSicht;
    a.aktualisiere(mit);
    const version = a.welt.version;
    // Ein Feld der Grundfläche wird gemeldet (etwa ein Baum daneben), geändert hat sich nichts.
    a.aktualisiere({ ...mit, kartenVersion: 1, kartenAenderungen: [3 * B + 3, 4 * B + 4] } as unknown as AdapterSicht);
    expect(a.welt.version).toBe(version);
  });

  it('ein neu gebautes Gebäude steht erst im Gerüst', () => {
    const s = kleineSicht();
    const a = new Weltadapter(B, B);
    a.aktualisiere(s);
    const g = { id: 4, art: 'huette', x: 4, y: 4, groesse: 1, drehung: 0, besitzer: 0, insel: 0, stillgelegt: false, angeschlossen: true, weglaenge: 1, tempo: 1, arbeitet: false, fortschritt: 0, beschuss: 0, bau: null, haus: null };
    a.aktualisiere({ ...s, takt: 10, gebaeudeVersion: 1, gebaeude: [g] } as unknown as AdapterSicht);
    expect(a.welt.gebaeude[0].bau).toBe(0);
    a.bewege(0.5);
    expect(a.welt.gebaeude[0].bau).toBeCloseTo(0.5 / BAUZEIT_ANZEIGE, 5);
    a.aktualisiere({ ...s, takt: 10 + BAUZEIT_ANZEIGE, gebaeudeVersion: 1, gebaeude: [g] } as unknown as AdapterSicht);
    expect(a.welt.gebaeude[0].bau).toBe(1);
  });

  it('Werkstätten tragen ihre Ware als Schild; rot erst nach einer Weile ohne Arbeit, und nur eigene', () => {
    const s = kleineSicht();
    const muehle = { id: 5, art: 'muehle', x: 2, y: 2, groesse: 2, drehung: 0, besitzer: 0, insel: 0, stillgelegt: false, angeschlossen: true, weglaenge: 1, tempo: 1, arbeitet: true, fortschritt: 0, beschuss: 0, bau: null, haus: null };
    const fremd = { ...muehle, id: 6, x: 4, besitzer: 1, arbeitet: false };
    const feld = { ...muehle, id: 7, art: 'weizenfeld', y: 4 };
    const a = new Weltadapter(B, B);
    const sicht = (takt: number, arbeitet: boolean) => ({ ...s, ich: 0, takt, gebaeude: [{ ...muehle, arbeitet }, fremd, feld] }) as unknown as AdapterSicht;
    a.aktualisiere(sicht(0, true));
    const [m, f, w] = a.welt.gebaeude;
    expect(m.ware).toBe('mehl');
    expect(w.ware).toBeUndefined(); // Rohstoffbetriebe zeigen ihre Felder selbst
    expect(m.still).toBe(false);
    // Ein Takt Pause zwischen zwei Einheiten ist kein Stillstand …
    a.aktualisiere(sicht(1, false));
    expect(m.still).toBe(false);
    // … drei Takte ohne Arbeit schon.
    a.aktualisiere(sicht(1 + STILL_NACH, false));
    expect(m.still).toBe(true);
    a.aktualisiere(sicht(10, true));
    expect(m.still).toBe(false);
    // Die fremde Mühle ruht, aber das ist nicht unser Stillstand.
    expect(f.still).toBe(false);
  });

  it('Schiffe gleiten zwischen zwei Takten und drehen den kurzen Weg', () => {
    const a = new Weltadapter(B, B);
    a.aktualisiere(kleineSicht({ takt: 0, schiffe: [schiff(1, 1, 350)] } as Partial<AdapterSicht>));
    a.aktualisiere(kleineSicht({ takt: 1, schiffe: [schiff(2, 1, 10)] } as Partial<AdapterSicht>));
    const s = a.welt.schiffe[0];
    expect(s.x).toBeCloseTo(1, 5);
    a.bewege(0.5);
    expect(s.x).toBeCloseTo(1.5, 5);
    expect(s.kurs).toBeCloseTo(0, 5);
    expect(s.tempo).toBeGreaterThan(0);
    a.bewege(1);
    expect(s.x).toBeCloseTo(2, 5);
  });

  it('ein Sprung über drei Felder gleitet nicht, sondern setzt um', () => {
    const a = new Weltadapter(B, B);
    a.aktualisiere(kleineSicht({ takt: 0, schiffe: [schiff(0, 0, 0)] } as Partial<AdapterSicht>));
    a.aktualisiere(kleineSicht({ takt: 1, schiffe: [schiff(6, 6, 0, 'liegt')] } as Partial<AdapterSicht>));
    a.bewege(0.2);
    expect(a.welt.schiffe[0].x).toBe(6);
    expect(a.welt.schiffe[0].tempo).toBe(0);
  });

  it('Baumart folgt dem Klima und bleibt je Feld gleich', () => {
    expect(baumart('sued', BODEN.strand, 5)).toBe(BAUM.palme);
    expect(baumart('nord', BODEN.strand, 5)).toBe(BAUM.busch);
    expect([BAUM.nadel, BAUM.birke]).toContain(baumart('nord', BODEN.wiese, 77));
    expect(baumart('mitte', BODEN.wiese, 123)).toBe(baumart('mitte', BODEN.wiese, 123));
  });

  it('Küstenabstand wächst nach außen', () => {
    const s = kleineSicht();
    const d = kuestenabstand(s.karte.boden, B, B);
    expect(d[3 * B + 3]).toBe(0);
    expect(d[3 * B + 1]).toBe(1);
    expect(d[0]).toBeGreaterThan(d[1 * B + 1]);
  });
});

describe('Weltadapter mit dem echten Kern', () => {
  it('übersetzt ein neues Spiel und zieht einen Bau nach', () => {
    const stand = neuesSpiel({ saat: 7, bots: 1 });
    const a = new Weltadapter(stand.karte.breite, stand.karte.hoehe);
    a.aktualisiere(sichtFuer(stand, 0));
    expect(a.welt.gebaeude.length).toBe(stand.gebaeude.length);
    expect(a.welt.schiffe.length).toBe(stand.schiffe.length);
    const kontor = stand.gebaeude.find((g) => g.besitzer === 0 && g.art === 'kontor')!;
    // Ein Kontor ist 3×3: Die Ecken seiner Grundfläche liegen alle auf einer Höhe.
    const h0 = a.welt.hoehen[kontor.y * (a.welt.breite + 1) + kontor.x];
    for (let y = kontor.y; y <= kontor.y + 3; y++) for (let x = kontor.x; x <= kontor.x + 3; x++) expect(a.welt.hoehen[y * (a.welt.breite + 1) + x]).toBe(h0);
    const v = a.welt.version;
    // Eine Hütte irgendwo nahe dem Kontor, wo der Kern es erlaubt.
    let gebaut = false;
    for (let r = 2; r < 10 && !gebaut; r++) {
      for (let dy = -r; dy <= r && !gebaut; dy++) {
        for (let dx = -r; dx <= r && !gebaut; dx++) {
          gebaut = befehl(stand, 0, { art: 'bauen', gebaeude: 'huette', x: kontor.x + dx, y: kontor.y + dy }).ok;
        }
      }
    }
    expect(gebaut).toBe(true);
    takt(stand, 1);
    a.aktualisiere(sichtFuer(stand, 0));
    expect(a.welt.version).toBeGreaterThan(v);
    expect(a.welt.gebaeude.some((g) => g.art === 'huette' && g.bau < 1)).toBe(true);
  });

  it('Teil-Updates: nur geänderte Felder, und am Ende genau wie ein voller Aufbau', () => {
    const stand = neuesSpiel({ saat: 11, bots: 1 });
    const a = new Weltadapter(stand.karte.breite, stand.karte.hoehe);
    a.aktualisiere(sichtFuer(stand, 0, a.kartenStand));
    expect(a.welt.aenderungen).toEqual([]);
    const kontor = stand.gebaeude.find((g) => g.besitzer === 0 && g.art === 'kontor')!;
    // Ein paar Bauten, eine Straße und Zeit, in der Holzfäller fällen und Wald nachwächst.
    let gebaut = 0;
    for (let r = 3; r < 14 && gebaut < 4; r++) {
      for (let dy = -r; dy <= r && gebaut < 4; dy += 2) {
        for (let dx = -r; dx <= r && gebaut < 4; dx += 3) {
          const art = gebaut % 2 ? 'huette' : 'holzfaeller';
          if (befehl(stand, 0, { art: 'bauen', gebaeude: art, x: kontor.x + dx, y: kontor.y + dy }).ok) gebaut++;
        }
      }
    }
    expect(gebaut).toBe(4);
    const v = a.welt.version;
    a.aktualisiere(sichtFuer(stand, 0, a.kartenStand));
    expect(a.welt.version).toBe(v + 1);
    // Die Bühne holt die Liste ab; ein Teil-Update nennt Felder, nie „alles“.
    expect(Array.isArray(a.welt.aenderungen)).toBe(true);
    expect(a.welt.aenderungen!.length).toBeGreaterThan(0);
    expect(a.welt.aenderungen!.length).toBeLessThan(400);
    for (let i = 0; i < 300; i++) {
      takt(stand, 1);
      a.aktualisiere(sichtFuer(stand, 0, a.kartenStand));
      a.welt.aenderungen = [];
    }
    const voll = new Weltadapter(stand.karte.breite, stand.karte.hoehe);
    voll.aktualisiere(sichtFuer(stand, 0));
    expect(Array.from(a.welt.boden)).toEqual(Array.from(voll.welt.boden));
    expect(Array.from(a.welt.baum)).toEqual(Array.from(voll.welt.baum));
    expect(Array.from(a.welt.strasse)).toEqual(Array.from(voll.welt.strasse));
    expect(Array.from(a.welt.hoehen)).toEqual(Array.from(voll.welt.hoehen));
  });

  it('Abriss ebnet das Plateau wieder ein und nennt die Felder', () => {
    const stand = neuesSpiel({ saat: 5, bots: 0 });
    const a = new Weltadapter(stand.karte.breite, stand.karte.hoehe);
    const kontor = stand.gebaeude.find((g) => g.besitzer === 0 && g.art === 'kontor')!;
    let id = -1;
    for (let r = 3; r < 12 && id < 0; r++) {
      for (let dx = -r; dx <= r && id < 0; dx++) {
        const e = befehl(stand, 0, { art: 'bauen', gebaeude: 'weizenfeld', x: kontor.x + dx, y: kontor.y - r });
        if (e.ok) id = e.id!;
      }
    }
    expect(id).toBeGreaterThan(0);
    a.aktualisiere(sichtFuer(stand, 0, a.kartenStand));
    const g = stand.gebaeude.find((x) => x.id === id)!;
    expect(a.welt.boden[g.y * a.welt.breite + g.x]).toBe(BODEN.feld);
    a.welt.aenderungen = [];
    expect(befehl(stand, 0, { art: 'abreissen', id }).ok).toBe(true);
    a.aktualisiere(sichtFuer(stand, 0, a.kartenStand));
    expect(a.welt.aenderungen).toContain(g.y * a.welt.breite + g.x);
    expect(a.welt.boden[g.y * a.welt.breite + g.x]).not.toBe(BODEN.feld);
    const voll = new Weltadapter(stand.karte.breite, stand.karte.hoehe);
    voll.aktualisiere(sichtFuer(stand, 0));
    expect(Array.from(a.welt.hoehen)).toEqual(Array.from(voll.welt.hoehen));
    expect(Array.from(a.welt.boden)).toEqual(Array.from(voll.welt.boden));
  });
});
