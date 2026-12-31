/**
 * Die vier Items vom 09.12.2026: Bauchrutscher, Möwen-Klau, Schneegestöber, Sprungfeder.
 */
import { describe, expect, it } from 'vitest';

import { itemAusKode, itemKode, packe, WERTE } from './funk';
import { type Item, ITEMS, treffen, zuenden } from './items';
import { botEingabe, schritt, startKart } from './physik';
import { neuesRennen, type Rennen, rennenSchritt } from './rennen';
import { baueStrecke, lageAuf, ortAufWeg } from './strecke';
import { BURGHOF_RING, STRECKEN } from './strecken';

const strecke = baueStrecke(BURGHOF_RING);
const DT = 1 / 60;
const STILL = { lenken: 0, drift: false };

function aufgestellt(): Rennen {
  const r = neuesRennen(strecke);
  r.zeit = 0.01;
  for (const f of r.fahrer) f.stotter = 999;
  return r;
}

function setze(r: Rennen, i: number, s: number, quer = 0, tempo = 0): void {
  const k = r.fahrer[i]!.kart;
  const o = ortAufWeg(strecke, s, quer);
  const l = lageAuf(strecke, o.x, o.z, -1, o.y);
  const rich = Math.atan2(o.tz, o.tx);
  Object.assign(k, { x: o.x, z: o.z, y: o.y, boden: o.y, rich, fahrt: rich, tempo, index: l.index, sAlt: l.s, sicherS: l.s, weg: l.s, luft: false });
}

function laufe(r: Rennen, sekunden: number, zuenden = false): void {
  for (let t = 0; t < sekunden; t += DT) rennenSchritt(r, STILL, zuenden && t === 0, DT);
}

function geben(r: Rennen, i: number, item: Item): void {
  const f = r.fahrer[i]!;
  f.item = item;
  f.vorrat = 1;
  f.itemDreh = 0;
}

describe('Möwen-Klau', () => {
  it('fliegt zum Vordermann, klaut sein Item und bringt es dem Dieb', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    ich.stotter = 0;
    setze(r, r.ich, 40, 0, 0);
    setze(r, 0, 75, 1);
    setze(r, 1, 120, -1);
    setze(r, 2, 10, 0);
    geben(r, 0, 'qualle');
    geben(r, r.ich, 'moewe');
    laufe(r, DT, true);
    expect(r.geschosse.some((g) => g.art === 'moewe' && g.ziel === 0)).toBe(true);
    laufe(r, 2.5);
    expect(r.fahrer[0]!.item).toBeNull();
    expect(ich.item).toBe('qualle');
    expect(r.geschosse.some((g) => g.art === 'moewe')).toBe(false);
  });

  it('der Eisring wehrt die Möwe ab', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    ich.stotter = 0;
    setze(r, r.ich, 40);
    setze(r, 0, 70);
    geben(r, 0, 'fisch');
    r.fahrer[0]!.schild = 5;
    geben(r, r.ich, 'moewe');
    laufe(r, 2.5, true);
    expect(r.fahrer[0]!.item).toBe('fisch');
    expect(ich.item).toBeNull();
  });

  it('online: Fährt der Dieb woanders, meldet das Gerät des Opfers die Beute (Ereignis), statt sie selbst zu vergeben', () => {
    const r = aufgestellt();
    const gemeldet: [number, Item, number][] = [];
    r.netz = { vorher: () => undefined, nachher: () => undefined, gezuendet: () => undefined, geklaut: (_r, d, it, v) => void gemeldet.push([d, it, v]) };
    const dieb = r.fahrer[1]!;
    dieb.fern = true;
    setze(r, 1, 40);
    setze(r, r.ich, 70);
    geben(r, r.ich, 'schneeball3');
    r.fahrer[r.ich]!.vorrat = 2;
    dieb.item = 'moewe';
    dieb.vorrat = 1;
    // So zündet funk.ts ein nachgereichtes Item eines fernen Karts: zuenden direkt, ohne Knopf.
    zuenden(r, 1, false);
    laufe(r, 2.5);
    expect(r.fahrer[r.ich]!.item).toBeNull();
    expect(gemeldet).toEqual([[1, 'schneeball3', 2]]);
  });
});

describe('Schneegestöber', () => {
  it('vereist alle vor einem, die dahinter nicht', () => {
    const r = aufgestellt();
    setze(r, r.ich, 60);
    setze(r, 0, 90);
    setze(r, 1, 130);
    setze(r, 2, 20);
    r.fahrer[r.ich]!.stotter = 0;
    geben(r, r.ich, 'gestoeber');
    laufe(r, DT, true);
    expect(r.fahrer[0]!.frost).toBeGreaterThan(4);
    expect(r.fahrer[1]!.frost).toBeGreaterThan(4);
    expect(r.fahrer[2]!.frost).toBe(0);
    expect(r.fahrer[r.ich]!.frost).toBe(0);
  });
});

describe('Bauchrutscher', () => {
  it('fährt 3 s von selbst mit Schub, ist unverwundbar und mäht um, wen er berührt', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    ich.stotter = 0;
    setze(r, r.ich, 40, 0, 20);
    setze(r, 0, 47, 0.3);
    geben(r, r.ich, 'rutscher');
    laufe(r, 0.6, true);
    expect(ich.rutsch).toBeGreaterThan(2);
    expect(ich.kart.boost).toBeGreaterThan(0);
    expect(r.fahrer[0]!.kart.dreher > 0 || r.fahrer[0]!.trefferPause > 0).toBe(true);
    expect(treffen(ich, 'schneeball', () => undefined)).toBe(false);
    const weg0 = ich.kart.weg;
    // Ohne jede Eingabe weiter: Der Autopilot hält das Kart auf der Strecke.
    laufe(r, 2.6);
    expect(ich.kart.rettung).toBeLessThanOrEqual(0);
    expect(ich.kart.weg - weg0).toBeGreaterThan(60);
  });
});

describe('Sprungfeder', () => {
  it('springt hoch und landet mit Trick-Schub', () => {
    const r = aufgestellt();
    const ich = r.fahrer[r.ich]!;
    ich.stotter = 0;
    setze(r, r.ich, 40, 0, 18);
    geben(r, r.ich, 'feder');
    let hoch = 0;
    let schubNachLandung = false;
    for (let t = 0; t < 1.5; t += DT) {
      rennenSchritt(r, STILL, t === 0, DT);
      hoch = Math.max(hoch, ich.kart.y - ich.kart.boden);
      if (t > 0.3 && !ich.kart.luft && ich.kart.boost > 0) schubNachLandung = true;
    }
    expect(hoch).toBeGreaterThan(2);
    expect(schubNachLandung).toBe(true);
  });

  it('auf keiner Strecke wirft sie ein Bot-Kart von der Bahn (Sprung alle 25 m)', () => {
    for (const [name, plan] of Object.entries(STRECKEN)) {
      const st = baueStrecke(plan);
      let rettungen = 0;
      let spruenge = 0;
      for (let s0 = 20; s0 < st.laenge - 20; s0 += 25) {
        const k = startKart(st, 0);
        const o = ortAufWeg(st, s0, 0);
        const l = lageAuf(st, o.x, o.z, -1, o.y);
        const rich = Math.atan2(o.tz, o.tx);
        Object.assign(k, { x: o.x, z: o.z, y: o.y, boden: o.y, rich, fahrt: rich, tempo: 20, index: l.index, sAlt: l.s, sicherS: l.s, weg: l.s });
        // Erst kurz einfahren, dann springen wie zuenden('feder') und 1,5 s weiterfahren.
        for (let t = 0; t < 0.5; t += DT) schritt(k, botEingabe(k, st, 0), st, DT, t);
        if (k.luft || k.rettung > 0) continue;
        spruenge += 1;
        Object.assign(k, { luft: true, huepfer: false, luftZeit: 0, vy: 12, trick: 0.45, trickBonus: true });
        k.y += 0.05;
        for (let t = 0; t < 1.5; t += DT) {
          schritt(k, botEingabe(k, st, 0), st, DT, t);
          if (k.rettung > 0) {
            rettungen += 1;
            break;
          }
        }
      }
      expect({ name, rettungen }).toEqual({ name, rettungen: 0 });
      expect(spruenge).toBeGreaterThan(st.laenge / 25 / 2);
    }
  });
});

describe('Funk der neuen Items', () => {
  it('Kodes: alte Items behalten ihren Platz, neue liegen ab 20 und kommen heil zurück', () => {
    expect(itemKode('sturm')).toBe(8);
    for (const i of ITEMS) expect(itemAusKode(itemKode(i))).toBe(i);
    for (const i of ['rutscher', 'moewe', 'gestoeber', 'feder'] as Item[]) expect(itemKode(i)).toBeGreaterThanOrEqual(20);
  });

  it('der Bauchrutscher geht im Sturm-Feld mit eigenem Merker über den Funk', () => {
    const r = aufgestellt();
    r.fahrer[0]!.rutsch = 2.5;
    const d: number[] = [];
    packe(r, 0, d);
    expect(d).toHaveLength(WERTE);
    expect(d[20]).toBe(2.5);
    expect(d[11]! & 16).toBe(16);
  });
});
