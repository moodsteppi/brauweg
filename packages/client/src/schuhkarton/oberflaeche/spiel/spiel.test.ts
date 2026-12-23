import { zimmerMitte } from '@brauweg/schuhkarton-kern/haus';
import { Runde } from '@brauweg/schuhkarton-kern/runde';
import type { Json, Sicht } from '@brauweg/schuhkarton-kern/typen';
import { ALIEN, LAERM, MOEBEL, WUNSCH } from '@brauweg/schuhkarton-kern/werte';
import { PerspectiveCamera, Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { alienKamera, menschKamera, type Kameralage } from '../../kamera';
import { lageAus, laermstufe, vorauswahl } from './anzeigelage';
import { fuehle, setzeVibration, vergissVibration, vibrationAn } from './fuehlbar';
import { knopfAus } from './knopf';
import { lupenplatz } from './lupe';
import { aufBild, Kamerafolge, menschUnter, moebelUnter } from './ziel';

const sicht = (rolle: 'mensch' | 'alien', schritte = 5): Sicht => {
  const r = new Runde({ startwert: 3, sitze: [
    { rolle: 'alien', name: 'A', bot: rolle !== 'alien' }, { rolle: 'mensch', name: 'M', bot: rolle === 'alien' }, { rolle: 'mensch', name: 'N', bot: true },
  ] });
  for (let i = 0; i < schritte; i++) r.schritt();
  return structuredClone(r.sichtFuer(rolle === 'alien' ? 0 : 1));
};
const ich = (s: Sicht): Sicht['menschen'][number] => s.menschen.find((m) => m.id === s.ich.mensch)!;

describe('knopfAus', () => {
  const mit = (knopf: Json): Sicht => { const s = sicht('mensch'); s.teile['handeln-mensch'] = { knopf: { [String(s.ich.mensch)]: knopf } }; return s; };

  it('nimmt, was der Kern sagt, und klemmt den Fortschritt', () => {
    expect(knopfAus(mit({ tippen: 'feder', halten: 'ziehen', stand: 1.7 }))).toEqual({ tippen: 'feder', halten: 'ziehen', stand: 1, nichts: false });
    expect(knopfAus(mit({ tippen: null, halten: null, stand: null })).nichts).toBe(true);
  });
  it('versteht, was der echte Kern liefert: am Bett tippen zum Verstecken, halten zum Ziehen', () => {
    const r = new Runde({ startwert: 3, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }, { rolle: 'mensch', name: 'N', bot: false }] });
    const bett = r.welt.moebel.find((m) => m.art === 'bett')!, figur = r.welt.menschen[0]!;
    Object.assign(figur, { x: bett.x, z: bett.z + MOEBEL.bett.t / 2 + 0.35, winkel: Math.PI });
    r.schritt();
    const s = r.sichtFuer(figur.sitz);
    expect(s.teile['handeln-mensch']?.knopf).toHaveProperty(String(figur.id));
    expect(knopfAus(s)).toEqual({ tippen: 'verstecken', halten: 'ziehen', stand: null, nichts: false });
  });
  it('kommt mit einer unbekannten Tat und mit Unsinn zurecht', () => {
    expect(knopfAus(mit({ tippen: 'zaubern', halten: null }))).toMatchObject({ tippen: 'benutzen', nichts: false });
    for (const quatsch of [7, 'x', [], null] as Json[]) expect(knopfAus(mit(quatsch)).tippen).toBe('benutzen');
  });
  it('liest nie die Auskunft einer anderen Figur', () => {
    const s = sicht('mensch');
    s.teile['handeln-mensch'] = { knopf: { [String(1 - s.ich.mensch!)]: { tippen: 'seil', halten: null } } };
    expect(knopfAus(s).tippen).toBe('benutzen');
  });
  it('in der Hand des Alien geht Zappeln allem vor', () => {
    const s = mit({ tippen: 'feder', halten: 'ziehen' });
    Object.assign(ich(s), { zustand: 'gehoben', zappeln: 0.4 });
    expect(knopfAus(s)).toEqual({ tippen: 'zappeln', halten: null, stand: 0.4, nichts: false });
  });
  it('sagt ohne Auskunft nur, was am Zustand der Figur feststeht', () => {
    const s = sicht('mensch');
    // Der Kern liefert die Auskunft inzwischen immer. Hier geht es um den Fall, dass sie fehlt.
    delete s.teile['handeln-mensch'];
    ich(s).zustand = 'versteckt';
    expect(knopfAus(s).tippen).toBe('herauskommen');
  });
});

describe('aufBild', () => {
  /** So stellt szene.ts die Kamera ein. */
  const wieThree = (k: Kameralage, p: { x: number; y: number; z: number }, seiten: number): { x: number; y: number } => {
    const c = new PerspectiveCamera(k.oeffnung, seiten, k.nah, 200);
    c.position.set(k.ort.x, k.ort.y, k.ort.z);
    c.lookAt(k.ort.x + Math.sin(k.gier) * Math.cos(k.neigung), k.ort.y + Math.sin(k.neigung), k.ort.z + Math.cos(k.gier) * Math.cos(k.neigung));
    c.setViewOffset(1000 * seiten, 1000, 0, -k.hebung * 1000, 1000 * seiten, 1000);
    c.updateMatrixWorld();
    const v = new Vector3(p.x, p.y, p.z).project(c);
    return { x: (v.x + 1) / 2, y: (1 - v.y) / 2 };
  };
  it.each([
    ['Mensch im Haus', menschKamera({ x: 3, y: 0, z: 2, ort: 'haus' }, 1, 0), { x: 3.4, y: 0.2, z: 2.3 }],
    ['Mensch auf dem Tisch', menschKamera({ x: 9, y: 0, z: 9, ort: 'tisch' }, 2, 0.8), { x: 9.5, y: 0, z: 9.7 }],
    ['Alien', alienKamera(2, 0.3, 844 / 390), { x: 5, y: 0.1, z: 3 }],
  ])('rechnet wie three.js: %s', (_, k, p) => {
    const soll = wieThree(k, p, 844 / 390), ist = aufBild(k, p, 844 / 390)!;
    expect(ist.x).toBeCloseTo(soll.x, 4);
    expect(ist.y).toBeCloseTo(soll.y, 4);
  });
  it('hinter der Kamera gibt es keinen Bildpunkt', () => {
    expect(aufBild(menschKamera({ x: 3, y: 0, z: 3, ort: 'haus' }, 1, 0), { x: 3, y: 0, z: -9 }, 2)).toBeNull();
  });
  it('die Kamerafolge läuft weich nach und springt bei einem Schnitt', () => {
    const f = new Kamerafolge(), bei = (z: number): Kameralage => menschKamera({ x: 3, y: 0, z, ort: 'haus' }, 1, 0);
    const start = f.folge(bei(2), 0).ort.z, mitte = f.folge(bei(3), 0.05).ort.z;
    expect(mitte).toBeGreaterThan(start);
    expect(mitte).toBeLessThan(bei(3).ort.z);
    expect(f.folge(bei(30), 0.016).ort.z).toBe(bei(30).ort.z);
  });
});

describe('unter der Hand', () => {
  it('findet das Möbel darunter, das kleinere vor dem größeren, und nichts im Leeren', () => {
    const { moebel } = sicht('alien'), [a] = moebel;
    expect(moebelUnter(moebel, a!)?.id).toBe(a!.id);
    expect(moebelUnter(moebel, { x: -20, z: -20 })).toBeNull();
    const teppich = { ...a!, id: 98, art: 'teppich' as const }, hocker = { ...a!, id: 99, art: 'hocker' as const };
    expect(moebelUnter([teppich, hocker], a!)?.id).toBe(99);
    expect(moebelUnter([{ ...a!, inDerHand: true }], a!)).toBeNull();
  });
  it('findet den nächsten Menschen, aber keinen, der schon frei ist', () => {
    const { menschen } = sicht('alien'), [a, b] = menschen.map((m) => ({ ...m, ort: 'haus' as Sicht['menschen'][number]['ort'] }));
    Object.assign(a!, { x: 2, z: 2 }); Object.assign(b!, { x: 2.5, z: 2 });
    expect(menschUnter([a!, b!], { x: 2.4, z: 2 })).toBe(b!.id);
    expect(menschUnter([a!, b!], { x: 6, z: 2 })).toBeNull();
    b!.ort = 'frei';
    expect(menschUnter([b!], b!)).toBeNull();
  });
});

describe('lageAus', () => {
  it('Lärm hat vier Stufen an den Grenzen des Kerns', () => {
    expect([0, LAERM.hoerbar, LAERM.stufen[0], LAERM.stufen[1]].map(laermstufe)).toEqual([0, 1, 2, 3]);
  });
  it('unterscheidet die vier Blicke des Alien', () => {
    const s = sicht('mensch'), blick = (x: Partial<Sicht['alien']>, phase: Sicht['uhr']['phase']): string => {
      Object.assign(s.alien, { schautWeg: false, wach: true }, x); s.uhr.phase = phase;
      return lageAus(s, null).blick;
    };
    expect(blick({}, 'tag')).toBe('schaut');
    expect(blick({ schautWeg: true }, 'tag')).toBe('weg');
    expect(blick({ wach: false }, 'nacht')).toBe('schlaeft');
    expect(blick({ wach: true }, 'nacht')).toBe('wach');
  });
  it('trennt eigene und fremde Stimmen und zählt die Wahlzeit herunter', () => {
    const s = sicht('mensch'), eigene = s.ich.mensch!, andere = eigene === 0 ? 1 : 0;
    s.wuensche = { gewaehlt: [], erfuellt: [], geheim: { angebot: ['weich', 'warm', 'spielen', 'schoen'], stimmen: { [eigene]: ['warm'], [andere]: ['warm', 'weich'] } } };
    s.uhr = { ...s.uhr, phase: 'tag', rest: s.uhr.dauer - WUNSCH.wahlzeit / 2 };
    expect(lageAus(s, null).wahl).toMatchObject({ meine: ['warm'], andere: { warm: [andere], weich: [andere] }, rest: 0.5 });
    s.wuensche.gewaehlt = ['warm', 'weich'];
    expect(lageAus(s, null).wahl).toBeNull();
  });
  it('das blinde Alien hat kein Ziel, hört aber Zimmer und Stärke', () => {
    const s = sicht('alien'), hand = { ...s.moebel[0]! };
    expect(lageAus(s, hand).ziel).toEqual({ id: hand.id, art: hand.art });
    s.blind = true; s.alien.schautWeg = true; s.alien.eigen!.regal.wegBis = s.zeit + ALIEN.wegschauen / 2;
    s.laerm.grob = [{ zimmer: 1, stufe: 2, um: s.zeit - 0.5 }, { zimmer: 1, stufe: 3, um: s.zeit - 9 }];
    expect(lageAus(s, hand)).toMatchObject({ ziel: null, wegRest: 0.5, geraeusche: [{ zimmer: 1, stufe: 2 }] });
  });
  it('die Vorauswahl zeigt nur offene Wünsche mit je drei Dingen', () => {
    const v = vorauswahl(['weich', 'spielen'], [true, false]);
    expect(v.map((r) => r.wunsch)).toEqual(['spielen']);
    expect(v[0]!.dinge).toHaveLength(3);
  });
});

describe('lupenplatz', () => {
  it('liegt nie über dem Ziel und ragt nie aus dem Bild', () => {
    for (const breite of [667, 844]) for (let zielX = 0; zielX <= breite; zielX += 29) for (let zielY = 0; zielY <= 375; zielY += 25) {
      const p = lupenplatz({ zielX, zielY }, breite);
      expect(Math.hypot(p.x - zielX, p.y - zielY)).toBeGreaterThan(62);
      expect(Math.min(p.x, breite - p.x, p.y)).toBeGreaterThanOrEqual(62);
    }
  });
});

describe('Vibration', () => {
  const vibrate = vi.fn(() => true);
  beforeEach(() => { localStorage.clear(); vergissVibration(); vibrate.mockClear(); Object.defineProperty(navigator, 'vibrate', { value: vibrate, configurable: true }); });
  afterEach(() => { Reflect.deleteProperty(navigator, 'vibrate'); vergissVibration(); });
  it('lässt sich abschalten und merkt sich das', () => {
    fuehle('druck');
    expect(vibrate).toHaveBeenCalledTimes(1);
    setzeVibration(false); vibrate.mockClear(); vergissVibration();
    fuehle('druck');
    expect(vibrationAn()).toBe(false);
    expect(vibrate).not.toHaveBeenCalled();
  });
});

it('zimmerMitte liegt im Bild des Alien, dort sitzen die Geräusche', () => {
  for (const z of [1, 2, 3] as const) {
    const p = aufBild(alienKamera(3, 0, 844 / 390), { ...zimmerMitte(z), y: 0 }, 844 / 390)!;
    expect(p.x > 0.05 && p.x < 0.95 && p.y > 0.2 && p.y < 0.95).toBe(true);
  }
});
