import { FEST, INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { MenschId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { bodenhoehe } from './ebene';
import { Alienkamera, Menschkamera, richtungAus, type Figurenlage, type Kameralage } from './kamera';
import { flugtempo, hinaus, RAUM, UMSCHALTEN, Zuschauerkamera, type Folgeziel, type Lenkung } from './zuschauerkamera';

const DT = 1 / 60, RUHT: Lenkung = { rechts: 0, vor: 0, hoch: 0 };
// Mitten auf dem Teppich: Dort steckt auch die Kamera hinter ihr in keinem Möbel.
const mia: Figurenlage = { x: 12, y: 0, z: 34, winkel: 0, tempo: 0 }, alien: Figurenlage = { x: 40, y: 0, z: 20, winkel: 0, tempo: 0 };
const eigene = (): Kameralage => new Menschkamera().bild(DT, { x: 60, y: 0, z: -8, winkel: 0, tempo: 0 }, 2);
const weit = (a: Kameralage, b: Kameralage): number => Math.hypot(a.ort.x - b.ort.x, a.ort.y - b.ort.y, a.ort.z - b.ort.z);

/** Eine Runde Zuschauen: `lauf` stellt Bilder und gibt das letzte zurück. */
function schau(seiten = 2, ruhig = false): { k: Zuschauerkamera; lauf: (s: number, je?: (l: Kameralage) => void) => Kameralage; lenke: (l: Partial<Lenkung>) => void; orte: Map<Folgeziel, Figurenlage> } {
  const k = new Zuschauerkamera(ruhig), orte = new Map<Folgeziel, Figurenlage>([['alien', alien], [2 as MenschId, mia]]);
  let l: Kameralage | null = eigene(), lenkung = RUHT;
  k.lenkung = () => lenkung;
  return {
    k, orte, lenke: (n) => { lenkung = { ...RUHT, ...n }; },
    lauf: (s, je) => { for (let i = 0; i < Math.max(1, Math.round(s / DT)); i++) { l = k.bild(DT, { zuletzt: l, seiten, wo: (z) => orte.get(z) ?? null }); je?.(l); } return l!; },
  };
}
const uebersicht = (seiten: number): Kameralage => { const a = new Alienkamera(); a.uebersicht = true; return a.bild(1e3, { x: 5, z: 5 }, seiten); };

describe('Ganzes Haus', () => {
  it.each([0.46, 1.6, 2.16])('beginnt bei der eigenen Figur, fliegt ohne Sprung hinauf und endet in der Übersicht des Alien (Seiten %f)', (seiten) => {
    const { k, lauf } = schau(seiten), ab = eigene();
    let vorher = lauf(DT), groesster = 0;
    expect(weit(vorher, ab)).toBeLessThan(0.5);
    const ende = lauf(4, (l) => { groesster = Math.max(groesster, weit(l, vorher)); vorher = l; }), soll = uebersicht(seiten);
    // Auf 130 m in zweieinhalb Sekunden sind im schnellsten Bild ein paar Meter.
    expect(groesster).toBeLessThan(6);
    expect(weit(ende, soll)).toBeLessThan(0.01);
    expect(ende.oeffnung).toBeCloseTo(soll.oeffnung, 5);
    expect([k.art, k.nah]).toEqual(['haus', false]);
  });
  it('wer weniger Bewegung will, steht sofort oben, und die Szene erfährt vorher davon', () => {
    const { k, lauf } = schau(2, true);
    expect(k.blendet).toBe(true);
    expect(weit(lauf(DT), uebersicht(2))).toBeLessThan(0.01);
    expect(k.blendet).toBe(false);
    k.folge('alien'); expect(k.blendet).toBe(true); lauf(DT); expect(k.blendet).toBe(false);
  });
  it('wer den Stick noch vom Laufen hält, bricht den Flug nicht gleich wieder ab', () => {
    const { k, lauf, lenke } = schau();
    lenke({ vor: 1 }); lauf(0.5); expect(k.art).toBe('haus');
    lauf(1.5); expect(k.art).toBe('frei');
  });
});

describe('Fliegen', () => {
  const oben = (seiten = 2): ReturnType<typeof schau> => { const s = schau(seiten); s.lauf(4); return s; };
  it('der Stick löst sie aus der Übersicht, und zu sehen ist erst einmal dasselbe', () => {
    const { k, lauf, lenke } = oben(), vorher = lauf(DT), mitte = (l: Kameralage): { x: number; z: number } => { const r = richtungAus(l.gier, l.neigung), t = -l.ort.y / r.y; return { x: l.ort.x + r.x * t, z: l.ort.z + r.z * t }; };
    lenke({ vor: 1 });
    const l = lauf(DT);
    expect(k.art).toBe('frei');
    expect(Math.hypot(mitte(l).x - mitte(vorher).x, mitte(l).z - mitte(vorher).z)).toBeLessThan(0.6);
  });
  it('vor heißt dorthin, wohin man schaut, auch hinab; seitlich bleibt die Höhe', () => {
    const { lauf, lenke, k } = oben();
    lenke({ vor: 1 }); lauf(1.5); lenke({});
    const a = lauf(1.5);
    lenke({ vor: 1 }); const b = lauf(0.3), r = richtungAus(a.gier, a.neigung), l = weit(a, b);
    for (const k of ['x', 'y', 'z'] as const) expect(Math.abs((b.ort[k] - a.ort[k]) / l - r[k]), k).toBeLessThan(0.02);
    lenke({}); const c = lauf(1.5); lenke({ rechts: 1 }); const d = lauf(0.4);
    expect(d.ort.y).toBeCloseTo(c.ort.y, 1);
    // Es schaut nach −z, rechts ist also +x.
    expect(d.ort.x).toBeGreaterThan(c.ort.x + 1);
    expect(k.art).toBe('frei');
  });
  it('unten langsam, oben schnell, und sie fährt weich an und aus', () => {
    expect([flugtempo(0.5), flugtempo(2), flugtempo(32), flugtempo(60)]).toEqual([8, 8, 30, 30]);
    const { lauf, lenke } = oben();
    lenke({ vor: 1 }); lauf(1); lenke({}); lauf(2);
    lenke({ rechts: 1 });
    let vorher = lauf(DT); const wege: number[] = [];
    lauf(1, (l) => { wege.push(weit(l, vorher)); vorher = l; });
    expect(wege[0]!).toBeLessThan(wege.at(-1)! * 0.4);
    lenke({}); const danach: number[] = [];
    lauf(1.5, (l) => { danach.push(weit(l, vorher)); vorher = l; });
    expect(danach[0]!).toBeGreaterThan(wege.at(-1)! * 0.7);
    expect(danach.at(-1)!).toBeLessThan(0.002);
  });
  it.each([[{ vor: 1 }], [{ vor: -1 }], [{ rechts: 1 }], [{ rechts: -1 }], [{ hoch: 1 }], [{ hoch: -1 }]] as const)('bleibt über dem Boden und in der Nähe des Hauses: %j', (l) => {
    const { lauf, lenke } = oben();
    lenke(l);
    const { ort } = lauf(12);
    expect(ort.y).toBeGreaterThanOrEqual(RAUM.unten); expect(ort.y).toBeLessThanOrEqual(RAUM.oben);
    expect(ort.x).toBeGreaterThanOrEqual(RAUM.x0); expect(ort.x).toBeLessThanOrEqual(RAUM.x1);
    expect(ort.z).toBeGreaterThanOrEqual(RAUM.z0); expect(ort.z).toBeLessThanOrEqual(RAUM.z1);
  });
  it('bleibt nie in einem Möbel stehen', () => {
    const klotz = FEST.filter((f) => f.dicke > 2 && f.b > 2 && f.t > 2 && f.y > 2);
    expect(klotz.length).toBeGreaterThan(3);
    for (const f of klotz) {
      const o = { x: f.x, y: Math.max(0.6, f.y - f.dicke / 2), z: f.z };
      // Neben manchem steht gleich das nächste; nach ein paar Schritten ist sie trotzdem draußen.
      for (let i = 0; i < 400; i++) { const w = hinaus(o); if (!w) break; const l = Math.hypot(w.x, w.y, w.z), s = Math.min(1, 0.12 / l); o.x += w.x * s; o.y += w.y * s; o.z += w.z * s; }
      expect(hinaus(o), f.id).toBeNull();
    }
    expect(hinaus({ x: (INNEN.x0 + INNEN.x1) / 2, y: 30, z: 20 })).toBeNull();
  });
  it('ziehen heißt auch losfliegen; Zoomen geht hinein, und ganz oben wieder zur Übersicht', () => {
    const a = oben(); a.k.drehe(0, 0); expect(a.k.art).toBe('haus'); a.k.drehe(30, 0); expect(a.k.art).toBe('frei');
    const b = oben(); b.k.zoome(-0.3); expect(b.k.art).toBe('haus');
    const vorher = b.lauf(DT); b.k.zoome(0.6); const l = b.lauf(2);
    expect(b.k.art).toBe('frei'); expect(l.ort.y).toBeLessThan(vorher.ort.y - 5);
    for (let i = 0; i < 12; i++) { b.k.zoome(-0.5); b.lauf(0.3); }
    expect(b.k.art).toBe('haus');
  });
  it('der Knopf fliegt gleich ein Stück hinein', () => {
    const { k, lauf } = oben();
    k.fliege();
    const l = lauf(2);
    expect(k.art).toBe('frei'); expect(l.ort.y).toBeLessThan(20);
    k.ganzesHaus(); expect(weit(lauf(3), uebersicht(2))).toBeLessThan(0.01);
  });
});

describe('Folgen', () => {
  it('hängt hinter ihm wie die eigene Kamera, und man sieht sich dabei um', () => {
    const { k, lauf } = schau();
    lauf(4); k.folge(2 as MenschId);
    const l = lauf(2), wie = new Menschkamera(); wie.neu(0); const soll = wie.bild(DT, mia, 2);
    expect(weit(l, soll)).toBeLessThan(0.1);
    k.drehe(100, 0);
    expect(lauf(0.1).gier).toBeCloseTo(-0.58, 2);
    expect([k.art, k.nah]).toEqual(['folgen', true]);
  });
  it('hinter dem Alien steht sie so weit weg, dass man es ganz sieht', () => {
    const { k, lauf } = schau();
    lauf(4); k.folge('alien');
    const l = lauf(2), d = Math.hypot(l.ort.x - alien.x, l.ort.z - alien.z);
    expect(d).toBeGreaterThan(10); expect(d).toBeLessThan(20);
  });
  it('der Stick löst sie an Ort und Stelle', () => {
    const { k, lauf, lenke } = schau();
    lauf(4); k.folge(2 as MenschId); const vorher = lauf(3);
    lenke({ rechts: 0.3 });
    const l = lauf(DT);
    expect(k.art).toBe('frei'); expect(weit(l, vorher)).toBeLessThan(0.05);
  });
  it('der Knopf geht reihum: Alien, dann jeder, der noch da ist', () => {
    const { k, lauf } = schau(), da = [1, 2] as MenschId[], reihe: (Folgeziel | null)[] = [];
    lauf(4);
    for (let i = 0; i < 4; i++) { k.folgeNaechstem(da); reihe.push(k.ziel); }
    expect(reihe).toEqual(['alien', 1, 2, 'alien']);
  });
  it('geht er unter die Dielen, geht sie mit, und die Szene erfährt, mit wem', () => {
    const { k, lauf, orte } = schau();
    lauf(4); k.folge(2 as MenschId);
    // Solange sie erst hinfliegt, bleibt das Haus stehen.
    lauf(DT); expect(k.dahinter).toBeNull();
    lauf(3); expect(k.dahinter).toBe(2);
    const unten = { ...mia, x: 48, y: -2.2, z: 40.5, unten: true };
    orte.set(2 as MenschId, unten);
    const l = lauf(3), wie = new Menschkamera(); wie.neu(0);
    let soll = wie.bild(DT, unten, 2, true);
    for (let i = 0; i < 180; i++) soll = wie.bild(DT, unten, 2, true);
    expect(weit(l, soll)).toBeLessThan(0.1);
    k.folge('alien'); lauf(3); expect(k.dahinter).toBeNull();
  });
  it('wer von dort unten losfliegt, kommt über den Dielen heraus', () => {
    const { k, lauf, orte, lenke } = schau();
    orte.set(2 as MenschId, { ...mia, x: 31, y: 0, z: 53.4 });
    lauf(4); k.folge(2 as MenschId); lauf(3);
    lenke({ vor: 0.3 }); lauf(1); lenke({});
    expect(k.art).toBe('frei'); expect(k.dahinter).toBeNull();
    expect(lauf(1).ort.y).toBeGreaterThanOrEqual(bodenhoehe({ x: 31, z: 53.4 }) + RAUM.unten - 0.01);
  });
  it('ist er weg, geht es von selbst wieder über das Haus', () => {
    const { k, lauf, orte } = schau();
    lauf(4); k.folge(2 as MenschId); lauf(2); orte.delete(2 as MenschId); lauf(DT);
    expect(k.art).toBe('haus');
    expect(weit(lauf(3), uebersicht(2))).toBeLessThan(0.01);
  });
});

describe('Ansicht und Ohr', () => {
  it('auf dem Weg hinab kommen Körper und Wände dazu, und an der Grenze flackert nichts', () => {
    const { k, lauf, lenke } = schau();
    lauf(4); k.fliege(); lauf(2);
    let wechsel = 0, war = k.nah;
    const zaehle = (): void => { if (k.nah !== war) { wechsel++; war = k.nah; } };
    lenke({ hoch: -1 }); lauf(3, zaehle);
    expect([k.nah, wechsel]).toEqual([true, 1]);
    // Zwischen den beiden Höhen hin und her ändert nichts.
    lenke({ hoch: 0.4 });
    for (let i = 0; i < 600 && lauf(DT, zaehle).ort.y < (UMSCHALTEN.nah + UMSCHALTEN.fern) / 2; i++);
    for (let i = 0; i < 6; i++) { lenke({ hoch: i % 2 ? 0.2 : -0.2 }); lauf(0.4, zaehle); }
    expect(wechsel).toBe(1);
  });
  it('auch aus der Übersicht hört man noch zu', () => {
    const { k, lauf } = schau();
    expect(k.ohr()).toBeNull();
    const l = lauf(4), o = k.ohr()!;
    expect(o.y).toBeLessThan(30); expect(l.ort.y).toBeGreaterThan(60);
  });
  it('spielt man wieder selbst, beginnt das nächste Zuschauen von vorn', () => {
    const { k, lauf } = schau();
    lauf(4); k.folge('alien'); lauf(1); k.neu();
    expect([k.art, k.ziel, k.nah, k.blendet]).toEqual(['haus', null, true, false]);
    expect(weit(k.bild(DT, { zuletzt: eigene(), seiten: 2, wo: () => null }), eigene())).toBeLessThan(0.5);
  });
});
