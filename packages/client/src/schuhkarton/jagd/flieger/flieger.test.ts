// @vitest-environment node
/** Alles am Weg durch die Luft, was das Gerät nur rechnet: Lenken, Schräglage, Kamera, die Bahn des Raumschiffs und die Form des Lochs. */
import { describe, expect, it } from 'vitest';

import { FEST, STEIGWEG } from '@brauweg/schuhkarton-kern/jagd/arena';
import { DECKENRING, FLUGBRETT, FLUGZEUGPLATZ, LOCH, LOCH_MASS, ROLLTOR, ROLLTOR_MASS, imLoch } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import { ortImPlan, ortIn } from '@brauweg/schuhkarton-kern/jagd/garagenplan';
import { GARAGE, GARAGENTIEFE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { fliege, neuerFlug, neuesSeil, neuesZielen, ziele } from '@brauweg/schuhkarton-kern/jagd/luftweg';
import type { Lauffigur, Luftweg, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, FEHLSTART, FLUG, SEIL } from '@brauweg/schuhkarton-kern/jagd/werte';

import { insBild } from '../ebene';
import { Menschkamera, type Kameralage } from '../kamera';
import { fingerAlsStick, lenktImBild, seilzug, stickAmGeraet } from './bedienung';
import { brettziel, Luftkamera } from './kamera';
import { LOCHOBEN, lochrand, lochumriss, LOCHUNTEN } from './lochform';
import { HEIL, schiffslage, SCHLAEGT_AUF, WRACK } from './schiffslage';
import { neueSchwebelage, schwebe } from './schweben';

type Von<A extends Luftweg['art']> = Extract<Luftweg, { art: A }>;
const flug = (mehr: Partial<Von<'flug'>> = {}): Von<'flug'> => ({ ...neuerFlug(true), ...mehr });

describe('Lenken', () => {
  it('an der Kanone schiebt der Stick nach rechts das Fadenkreuz im Bild nach rechts, nach oben nach oben', () => {
    const k = new Luftkamera(true), sonst: Kameralage = { ort: { x: 0, y: 0, z: 0 }, gier: 0, neigung: 0, oeffnung: 50 };
    /** Wo etwas an der Decke im Bild steht: rechts und oben sind positiv. */
    const imBild = (p: Punkt3, l: Kameralage): { x: number; y: number } => {
      const d = { x: p.x - l.ort.x, y: p.y - l.ort.y, z: p.z - l.ort.z }, cg = Math.cos(l.gier), sg = Math.sin(l.gier), cn = Math.cos(l.neigung), sn = Math.sin(l.neigung);
      const vor = d.x * sg + d.z * cg, rechts = -d.x * cg + d.z * sg, tief = vor * cn - d.y * sn, hoch = d.y * cn + vor * sn;
      return { x: rechts / tief, y: hoch / tief };
    };
    for (const [rechts, vor] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const weg: Von<'zielt'> = { ...neuesZielen(3), x: 0, z: 0 }, s = stickAmGeraet({ luftweg: weg }, rechts, vor), ring = insBild(DECKENRING);
      const l = k.bild(1, weg, { ...ortIn({ x: 39.6, y: 0, z: 59.1 }), winkel: 0 }, sonst, null, 1.8), a = imBild(ring, l), b = imBild({ x: ring.x + s.x, y: ring.y, z: ring.z + s.z }, l);
      expect(Math.sign(Math.round((b.x - a.x) * 50)) + 0).toBe(rechts);
      expect(Math.sign(Math.round((b.y - a.y) * 50)) + 0).toBe(vor);
      expect(Math.abs(a.x) + Math.abs(a.y), 'der Ring steht in der Mitte').toBeLessThan(0.1);
    }
  });
  it('im Flugzeug heißt nach rechts nach rechts und nach oben Nase hoch, auch mit dem Finger', () => {
    const f = { luftweg: flug() };
    expect(lenktImBild(f)).toBe(true);
    expect(stickAmGeraet(f, 1, 0)).toEqual({ x: 1, z: 0 });
    expect(stickAmGeraet(f, 0, 1)).toEqual({ x: 0, z: -1 });
    expect(fingerAlsStick({ x: 200, y: 400 }, 400, 800)).toEqual({ rechts: 0, vor: 0 });
    expect(fingerAlsStick({ x: 390, y: 400 }, 400, 800).rechts).toBeCloseTo(1, 5);
    expect(fingerAlsStick({ x: 200, y: 200 }, 400, 800).vor).toBeCloseTo(1, 5);
  });
  it('am Seil läuft man wie sonst, und der Knopf zeigt denselben Takt wie beim Zappeln', () => {
    const s = neuesSeil(4);
    expect(lenktImBild({ luftweg: s })).toBe(false);
    expect(seilzug({ ...s, im: 0.1 }, 0)).toMatchObject({ seit: 0.1, lang: s.lang, sitzt: false, schon: null, patzer: 0 });
    expect(seilzug({ ...s, im: s.lang * (1 - SEIL.fenster / 2) }, 0).sitzt).toBe(true);
    expect(seilzug({ ...s, druck: 'daneben', patzer: 2 }, 0)).toMatchObject({ schon: 'daneben', patzer: 2 });
  });
  it('ziele() und das Gerät meinen dieselbe Richtung: Zieht man immer zur Mitte, trifft man', () => {
    const weg = neuesZielen(11), gemeldet: { art: string; trifft?: boolean }[] = [];
    for (let i = 0; i < 200 && !gemeldet.length; i++) ziele(weg, { x: Math.sign(-weg.x) * Math.min(1, Math.abs(weg.x) * 3), z: Math.sign(-weg.z) * Math.min(1, Math.abs(weg.z) * 3) }, Math.hypot(weg.x, weg.z) < 0.4, false, DT, gemeldet);
    expect(gemeldet[0]).toMatchObject({ art: 'schuss', trifft: true });
  });
});

describe('Kamera im Flugzeug', () => {
  const fliegend = (x: number, y: number, z: number, winkel: number): Lauffigur => ({ x, y, z, winkel, vy: 0, tempo: 0 }) as unknown as Lauffigur;
  it('hängt dicht dahinter, legt sich in die Kurve und bleibt in der Garage, solange man selbst darin ist', () => {
    const k = new Luftkamera(), f = fliegend(75, 10.5, 40.3, Math.PI), g = flug({ loch: false });
    let l: Kameralage = { ort: { x: 82, y: 9, z: 46 }, gier: 1 + Math.PI / 2, neigung: 0.1, oeffnung: 55 };
    const da = { ...l };
    for (let i = 0; i < 240; i++) {
      if (fliege(f, g, { x: 1, z: 0 }, DT, FEST, []) !== null) break;
      l = k.bild(DT, g, f, da, l, 0.46);
      const { ort } = l, weit = Math.hypot(ort.x - f.x, ort.z - f.z);
      if (i < 20) continue;
      expect(weit).toBeLessThan(5.4);
      expect(ort.x > GARAGE.x0 && ort.x < GARAGE.x1 && ort.z > GARAGE.z0 && ort.z < GARAGE.z1, JSON.stringify(ort)).toBe(true);
      expect(l.kippen!, 'in der Rechtskurve kippt sie nach rechts').toBeLessThan(-0.1);
    }
  });
  it('geht mit durch das Loch: kein Sprung, und in der Mauer ist sie immer in der Öffnung', () => {
    const k = new Luftkamera(true), f = fliegend(LOCH.x, 9.6, LOCH.z + 14, Math.PI), g = flug();
    let l: Kameralage = { ort: { x: LOCH.x, y: 9, z: LOCH.z + 18 }, gier: Math.PI, neigung: 0.1, oeffnung: 55 }, war = l;
    const sonst = l;
    for (let i = 0; i < 90; i++) {
      if (fliege(f, g, { x: 0, z: 0 }, DT, [], []) !== null) break;
      l = k.bild(DT, g, f, sonst, l, 1.8);
      if (i > 12) expect(Math.hypot(l.ort.x - war.ort.x, l.ort.y - war.ort.y, l.ort.z - war.ort.z), `bei z ${f.z.toFixed(1)}`).toBeLessThan(FLUG.schnell * DT * 1.6);
      const quer = ortImPlan(l.ort).z;
      if (Math.abs(l.ort.z - LOCH.z) < 0.3) expect(l.ort.y + 1.5 > LOCHUNTEN && l.ort.y < LOCHOBEN && quer > lochrand(LOCH.y, -1) && quer < lochrand(LOCH.y, 1), JSON.stringify(l.ort)).toBe(true);
      war = l;
    }
    expect(f.z).toBeLessThan(LOCH.z - 8);
  });
  it('auf dem kleinen Brett steht sie im Zimmer und hat das Papierflugzeug im Bild, quer wie hochkant; dreht man sich um, dreht sie mit', () => {
    const f = { x: STEIGWEG.b.x, y: STEIGWEG.b.y, z: STEIGWEG.b.z, winkel: 0 }, da = insBild({ ...FLUGZEUGPLATZ, y: FLUGZEUGPLATZ.y + 0.7 });
    expect(brettziel({ ...f, y: 0 })).toBeNull();
    for (const seiten of [1.8, 0.46]) {
      const k = new Luftkamera(), m = new Menschkamera(); let l: Kameralage | null = null;
      const bild = (): Kameralage => (l = k.bild(1 / 30, null, f, m.bild(1 / 30, { ...insBild(f), winkel: 0, tempo: 0 }, seiten, false, null, brettziel(f)), l, seiten));
      for (let i = 0; i < 90; i++) bild();
      const { ort, gier, neigung, oeffnung } = l!, x = da.x - ort.x, y = da.y - ort.y, z = da.z - ort.z, halb = (oeffnung * Math.PI) / 360;
      const quer = Math.atan2(Math.sin(Math.atan2(x, z) - gier), Math.cos(Math.atan2(x, z) - gier)), hoch = Math.atan2(y, Math.hypot(x, z)) + neigung;
      expect(Math.abs(quer) / Math.atan(Math.tan(halb) * seiten), `${seiten}: quer`).toBeLessThan(0.7);
      // Ganz oben stehen Uhr und Hinweis.
      expect(hoch / halb, `${seiten}: hoch`).toBeLessThan(0.6); expect(hoch / halb).toBeGreaterThan(-0.2);
      expect(ort.x < GARAGE.x1 && ort.z < GARAGE.z1).toBe(true);
      const war = gier; m.drehe(300, 0); for (let i = 0; i < 5; i++) bild();
      expect(Math.abs(l!.gier - war)).toBeGreaterThan(1);
    }
  });
  it('auf dem großen Brett bleibt sie unter dem Dach und im Zimmer, wohin er auch schaut; am Seil daneben gilt die gewohnte', () => {
    const f = { ...FLUGBRETT.steig, winkel: 0 };
    for (const seiten of [1.8, 0.46]) for (let gier = 0; gier < 6; gier += 0.7) {
      const k = new Luftkamera(), sonst: Kameralage = { ort: { x: 86, y: 15, z: 44 }, gier, neigung: 0.45, oeffnung: 55 }; let l: Kameralage = sonst;
      for (let i = 0; i < 60; i++) l = k.bild(1 / 30, null, f, sonst, l, seiten);
      expect(l.ort.y + GARAGENTIEFE).toBeLessThan(DECKENRING.y); expect(l.ort.x > GARAGE.x0 && l.ort.x < GARAGE.x1 && l.ort.z > GARAGE.z0 && l.ort.z < GARAGE.z1).toBe(true);
      expect(l.gier).toBeCloseTo(gier);
    }
    const sonst: Kameralage = { ort: { x: 86, y: 15, z: 44 }, gier: 0, neigung: 0.45, oeffnung: 55 };
    expect(new Luftkamera().bild(1 / 30, { art: 'seil' } as Luftweg, f, sonst, null, 1.8)).toBe(sonst);
  });
  it('gleitet hinein und wieder heraus und gibt danach die gewohnte Kamera unverändert weiter', () => {
    const k = new Luftkamera(), sonst: Kameralage = { ort: { x: 82, y: 2, z: 44 }, gier: 0.3, neigung: 0.2, oeffnung: 55 }, f = { x: 82, y: 10, z: 44, winkel: 1 };
    expect(k.bild(0.016, null, f, sonst, null, 1.8)).toBe(sonst);
    const a = k.bild(0.016, flug(), f, sonst, sonst, 1.8);
    expect(Math.hypot(a.ort.x - sonst.ort.x, a.ort.y - sonst.ort.y, a.ort.z - sonst.ort.z)).toBeLessThan(0.1);
    let l = a;
    for (let i = 0; i < 60; i++) l = k.bild(0.016, flug(), f, sonst, l, 1.8);
    for (let i = 0; i < 60; i++) l = k.bild(0.016, null, f, sonst, l, 1.8);
    expect(l).toBe(sonst);
    expect(k.an).toBe(false);
  });
});

it('Das Papierflugzeug legt sich in die Kurve, senkt die Nase im Sturz und richtet sich danach wieder auf', () => {
  const l = neueSchwebelage(0, 5, 0, 0);
  for (let i = 0, w = 0, x = 0, z = 0; i < 60; i++) { w -= FLUG.kurve / 60; x += Math.sin(w) * 0.1; z += Math.cos(w) * 0.1; schwebe(l, x, 5 - i * 0.05, z, w, 1 / 60); }
  expect(l.rollt).toBeGreaterThan(0.6);
  expect(l.neigt).toBeLessThan(-0.35);
  for (let i = 0; i < 90; i++) schwebe(l, l.x + Math.sin(l.winkel) * 0.1, l.y, l.z + Math.cos(l.winkel) * 0.1, l.winkel, 1 / 60);
  expect(Math.abs(l.rollt)).toBeLessThan(0.01);
  expect(Math.abs(l.neigt)).toBeLessThan(0.02);
});

describe('Der Fehlstart im Bild', () => {
  it('vorher steht das Raumschiff heil da, am Ende liegt es schief auf seinem Platz, auch für den, der erst danach dazukommt', () => {
    expect(schiffslage(null)).toEqual(HEIL);
    expect(schiffslage(-1)).toEqual(HEIL);
    const wrack = schiffslage(3600);
    expect(wrack).toMatchObject({ x: 0, y: 0, z: 0, hin: true, boden: 0, neigt: WRACK });
    expect(schiffslage(FEHLSTART.liegt + 0.7)).toEqual(wrack);
  });
  it('es fliegt ohne Sprung hinauf ins Tor und zurück, und die Kante ragt beim Aufprall durch das Tor', () => {
    let war = schiffslage(0, true), weiteste = 0;
    for (let t = 1 / 120; t < FEHLSTART.liegt + 1; t += 1 / 120) {
      const l = schiffslage(t, true);
      expect(Math.hypot(l.x - war.x, l.y - war.y, l.z - war.z), `bei ${t.toFixed(2)}`).toBeLessThan(0.5);
      expect(Math.hypot(l.neigt.x - war.neigt.x, l.neigt.z - war.neigt.z), `Kippen bei ${t.toFixed(2)}`).toBeLessThan(0.12);
      expect(l.y).toBeGreaterThan(-0.05);
      if (l.x > weiteste) weiteste = l.x;
      war = l;
    }
    expect(weiteste).toBeGreaterThan(8);
    expect(schiffslage(FEHLSTART.kracht, true).x).toBeCloseTo(weiteste, 1);
    expect(schiffslage(FEHLSTART.kracht - 0.01).hin).toBe(false);
    expect(schiffslage(FEHLSTART.kracht + 0.01).hin).toBe(true);
    expect(SCHLAEGT_AUF).toBeGreaterThan(FEHLSTART.kracht);
    expect(SCHLAEGT_AUF).toBeLessThan(FEHLSTART.liegt);
  });
});

it('Das Loch im Bild schließt das Loch der Regeln ein und passt ins Rolltor', () => {
  for (let w = 0; w < 2 * Math.PI; w += 0.05) {
    const y = LOCH.y + Math.sin(w) * LOCH.hoch * 0.995, z = LOCH_MASS.z + Math.cos(w) * LOCH.breit * 0.995;
    expect(imLoch(y, ortIn({ x: LOCH_MASS.x, z }).x, 0)).toBe(true);
    expect(z > lochrand(y, -1) && z < lochrand(y, 1), `bei ${w.toFixed(2)}`).toBe(true);
  }
  for (const [z, y] of lochumriss()) { expect(z > ROLLTOR_MASS.z0 && z < ROLLTOR_MASS.z1).toBe(true); expect(y > ROLLTOR.unten && y < ROLLTOR.oben).toBe(true); }
});
