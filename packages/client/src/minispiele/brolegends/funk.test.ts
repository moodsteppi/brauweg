import { describe, expect, it } from 'vitest';

import { botSchritt, neuerBot } from './kern/bot';
import { angebot } from './kern/elemente';
import { erzeugeWelt, schritt, waehle, type Welt } from './kern/welt';
import { Gast, Gastgeber, WERTE_MAX, entpackeKit, entpackeWelt, neuerSpiegel, packeKit, packeWelt } from './funk';

function neu(fern = false): Welt {
  return erzeugeWelt(9, [
    { name: 'Anna', figur: 'basis', bot: false },
    { name: 'Bert', figur: 'kuh', bot: false, fern },
  ]);
}

describe('BroLegends: Funk', () => {
  it('die gepackte Welt passt auch in einer großen Schlacht durchs Gateway', () => {
    const w = neu();
    const bots = w.helden.map(() => neuerBot(w));
    let laengste = 0;
    for (let t = 0; t < 600 && !w.ausgang; t += 1 / 30) {
      bots.forEach((b, i) => botSchritt(w, w.helden[i]!, b, 1 / 30));
      schritt(w, 1 / 30);
      if (Math.round(t * 30) % 15 === 0) laengste = Math.max(laengste, packeWelt(w).length);
    }
    expect(laengste).toBeGreaterThan(200);
    expect(laengste).toBeLessThanOrEqual(WERTE_MAX);
  });

  it('das Kit passt gepackt in eine Zahl und kommt unverändert zurück', () => {
    for (const kit of [['', '', '', ''], ['schneeball', '', '', ''], ['kopfnuss', 'frostschock', 'blitzsprung', 'meteor'], ['', '', 'treibsand', 'donnerspeer']]) {
      const n = packeKit(kit);
      expect(Number.isInteger(n)).toBe(true);
      expect(entpackeKit(n)).toEqual(kit);
    }
  });

  it('der Gast sieht nach dem Entpacken dieselbe Welt', () => {
    const w = neu();
    const id = angebot(w.saat, 0, 0, w.helden[0].kit)[1]!;
    expect(waehle(w, w.helden[0], 0, id)).toBe(true);
    for (let t = 0; t < 40; t += 1 / 30) schritt(w, 1 / 30);
    const g = neu();
    expect(entpackeWelt(g, neuerSpiegel(), packeWelt(w), 1)).toBe(true);
    expect(g.vasallen.map((v) => [v.id, v.typ, v.team, v.lane])).toEqual(w.vasallen.map((v) => [v.id, v.typ, v.team, v.lane]));
    // Das Kit aus dem Draft: Der Gast übernimmt, was der Gastgeber funkt.
    expect(g.helden[0].kit).toEqual([id, '', '', '']);
    expect(g.helden[0].maxHp).toBe(w.helden[0].maxHp);
    expect(g.helden[0].rang).toEqual([1, 0, 0, 0]);
    expect(g.helden[0].stufe).toBe(w.helden[0].stufe);
    expect(g.tuerme.map((t) => t.hp)).toEqual(w.tuerme.map((t) => Math.round(t.hp)));
    expect(g.zeit).toBeCloseTo(w.zeit, 1);
  });

  it('Münzen, Ausrüstung und Zustände kommen beim Gast an', () => {
    const w = neu();
    const h = w.helden[0];
    h.muenzen = 987.6;
    h.tasche = [1, 12, -1, 3, 18, -1];
    h.stumm = 1.2;
    h.schwach = 2.3;
    h.wurzel = 0.4;
    h.wund = 4.5;
    h.bann = 3.1;
    h.kalt = 20;
    h.kaltUhr = 0.4;
    h.engelAbkling = 123.4;
    h.frostUhr = 1.5;
    const g = neu();
    expect(entpackeWelt(g, neuerSpiegel(), packeWelt(w), 1)).toBe(true);
    expect(g.helden[0]).toMatchObject({ muenzen: 987, tasche: [1, 12, -1, 3, 18, -1], stumm: 1.2, schwach: 2.3, wurzel: 0.4, wund: 4.5, bann: 3.1, kalt: 20, engelUhr: 0, engelAbkling: 123.4, frostUhr: 1.5 });
    // Vom Engel aufgefangen: Die Liegezeit geht negativ durch den Funk.
    h.engelUhr = 3.2;
    expect(entpackeWelt(g, neuerSpiegel(), packeWelt(w), 1)).toBe(true);
    expect(g.helden[0]).toMatchObject({ engelUhr: 3.2, engelAbkling: 0 });
  });

  it('die Zähler für die Übersicht auf Tab kommen beim Gast an', () => {
    const w = neu();
    Object.assign(w.helden[1], { vasallen: 57, lager: 4, drachen: 2, verdient: 4321.7 });
    const g = neu();
    expect(entpackeWelt(g, neuerSpiegel(), packeWelt(w), 0)).toBe(true);
    expect(g.helden[1]).toMatchObject({ vasallen: 57, lager: 4, drachen: 2, verdient: 4321 });
  });

  it('2 gegen 2: vier Pinguine passen durchs Gateway und kommen beim Gast an', () => {
    const spieler = ['Anna', 'Bert', 'Cleo', 'Dirk'].map((name) => ({ name, figur: 'basis', bot: false }));
    const w = erzeugeWelt(9, spieler);
    const bots = w.helden.map(() => neuerBot(w));
    let laengste = 0;
    for (let t = 0; t < 420 && !w.ausgang; t += 1 / 30) {
      bots.forEach((b, i) => botSchritt(w, w.helden[i]!, b, 1 / 30));
      schritt(w, 1 / 30);
      if (Math.round(t * 30) % 15 === 0) laengste = Math.max(laengste, packeWelt(w).length);
    }
    expect(laengste).toBeLessThanOrEqual(WERTE_MAX);
    const g = erzeugeWelt(9, spieler);
    expect(entpackeWelt(g, neuerSpiegel(), packeWelt(w), 3)).toBe(true);
    expect(g.helden.map((h) => [h.stufe, h.kills, Math.round(h.hp)])).toEqual(w.helden.map((h) => [h.stufe, h.kills, Math.round(h.hp)]));
    // Ein Funk aus einem Duell passt nicht auf eine Welt zu viert.
    expect(entpackeWelt(g, neuerSpiegel(), packeWelt(neu()), 3)).toBe(false);
  });

  it('2 gegen 2: der Gastgeber nimmt mehrere Gäste an, jeden nur für seinen Pinguin', () => {
    const w = erzeugeWelt(9, ['Anna', 'Bert', 'Cleo', 'Dirk'].map((name, i) => ({ name, figur: 'basis', bot: false, fern: i > 0 && i < 3 })));
    const gastgeber = new Gastgeber([1, 2], { funke: () => undefined });
    gastgeber.empfange(w, 1, [3, 40, 0, 0, 0, 0, -1, 0], []);
    gastgeber.empfange(w, 2, [-3, -40, 0, 0, 0, 0, -1, 0], []);
    // Sitz 3 ist kein Gast (ein Bot): Sein Funk zählt nicht.
    const d = { x: w.helden[3]!.x, z: w.helden[3]!.z };
    gastgeber.empfange(w, 3, [0, 0, 0, 0, 0, 0, -1, 0], []);
    for (let i = 0; i < 30; i += 1) gastgeber.vorSchritt(w, 1 / 30);
    expect(w.helden[1]!.z).toBeCloseTo(40, 0);
    expect(w.helden[2]!.z).toBeCloseTo(-40, 0);
    expect({ x: w.helden[3]!.x, z: w.helden[3]!.z }).toEqual(d);
  });

  it('Wachposten gehen durch den Funk, und der Gast stellt per Befehl', () => {
    const w = neu(true);
    const h = w.helden[1]!;
    h.posten = 2;
    const funk: number[][][] = [];
    const gastgeber = new Gastgeber(1, { funke: () => undefined });
    const gast = new Gast(1, { funke: (_z, _d, e) => void funk.push(e.map((x) => [...x])) });
    const g = neu();
    gast.stellePosten(h.x, h.z - 4);
    gast.takt(g, 0.2);
    gastgeber.empfange(w, 1, [h.x, h.z, 0, 0, 0, 0, -1, 0], funk.flat());
    expect(w.posten).toHaveLength(1);
    expect(h.posten).toBe(1);
    expect(entpackeWelt(g, neuerSpiegel(), packeWelt(w), 1)).toBe(true);
    expect(g.posten.map((p) => [p.id, p.team, p.von])).toEqual([[60, 1, h.id]]);
    expect(g.helden[1]!.posten).toBe(1);
  });

  it('der Gast kauft per Befehl, und der Gastgeber prüft Ort und Münzen', () => {
    const w = neu(true);
    const funk: number[][][] = [];
    const gastgeber = new Gastgeber(1, { funke: () => undefined });
    const gast = new Gast(1, { funke: (_z, _d, e) => void funk.push(e.map((x) => [...x])) });
    const g = neu();
    g.helden[1].muenzen = 5000;
    w.helden[1].muenzen = 5000;
    gast.kaufe(1);
    gast.takt(g, 0.2);
    const befehle = funk.flat();
    expect(befehle).toEqual([[3, 1]]);
    const h = w.helden[1];
    gastgeber.empfange(w, 1, [h.x, h.z, 0, 0, 0, 0, -1, 0], befehle);
    expect(h.tasche).toEqual([1, -1, -1, -1, -1, -1]);
    // Verkaufen geht genauso über den Gastgeber.
    gastgeber.empfange(w, 1, [h.x, h.z, 0, 0, 0, 0, -1, 0], [[6, 0]]);
    expect(h.tasche[0]).toBe(-1);
    // Mitten auf der Karte hat der Laden zu.
    gastgeber.empfange(w, 1, [17, 0, 0, 0, 0, 0, -1, 0], []);
    gastgeber.vorSchritt(w, 1);
    h.x = 17;
    h.z = 0;
    gastgeber.empfange(w, 1, [17, 0, 0, 0, 0, 0, -1, 0], [[3, 2]]);
    expect(h.tasche.every((nr) => nr === -1)).toBe(true);
  });

  it('verwirft einen Funk mit falscher Länge', () => {
    const d = packeWelt(neu());
    expect(entpackeWelt(neu(), neuerSpiegel(), d.slice(0, -1), 1)).toBe(false);
  });

  it('Gast und Gastgeber: Der Gast läuft selbst, wirft über den Gastgeber und sieht den Schaden', () => {
    const host = neu(true);
    const gastWelt = neu();
    let anGast: [number[], number[][]][] = [];
    let anHost: [number[], number[][]][] = [];
    const gastgeber = new Gastgeber(1, { funke: (_z, d, e) => void anGast.push([[...d], e.map((x) => [...x])]) });
    const gast = new Gast(1, { funke: (_z, d, e) => void anHost.push([[...d], e.map((x) => [...x])]) });
    const runde = (sekunden: number): void => {
      for (let t = 0; t < sekunden; t += 1 / 30) {
        for (const [d, e] of anHost) gastgeber.empfange(host, 1, d, e);
        anHost = [];
        gastgeber.vorSchritt(host, 1 / 30);
        schritt(host, 1 / 30);
        gastgeber.nachSchritt(host, 1 / 30);
        for (const [d, e] of anGast) gast.empfange(gastWelt, d, e);
        anGast = [];
        gast.takt(gastWelt, 1 / 30);
      }
    };
    runde(0.5);
    // Der Gast wählt im Draft einen Wurf, der ohne Ziel-Einheit trifft, und läuft drei Sekunden nach unten (auf den Gegner zu).
    const wurf = angebot(host.saat, 1, 0, host.helden[1].kit).find((id) => ['feuerball', 'schneeball', 'zap'].includes(id));
    expect(wurf).toBeDefined();
    gast.waehle(0, wurf!);
    gastWelt.helden[1].eingabe.bz = -1;
    runde(3);
    expect(host.helden[1].rang[0]).toBe(1);
    expect(gastWelt.helden[1].rang[0]).toBe(1);
    expect(gastWelt.helden[1].kit[0]).toBe(wurf);
    // Vor der Basis liegt ein Felsbrocken: Weiter als bis dorthin kommt er geradeaus nicht.
    expect(gastWelt.helden[1].z).toBeLessThan(45);
    expect(Math.abs(host.helden[1].z - gastWelt.helden[1].z)).toBeLessThan(1.5);
    // Der Gastgeber stellt sich davor; der Gast wirft, und beide sehen das Leben sinken.
    gastWelt.helden[1].eingabe.bz = 0;
    host.helden[0].x = gastWelt.helden[1].x;
    host.helden[0].z = gastWelt.helden[1].z - 5;
    runde(0.3);
    const vorher = host.helden[0].hp;
    gast.wirke(gastWelt, 0, { x: host.helden[0].x, z: host.helden[0].z, id: -1 });
    runde(1);
    expect(host.helden[0].hp).toBeLessThan(vorher);
    // Der Gast sieht das Leben vom letzten Funk; seither kann es sich um ein Pünktchen erholt haben.
    expect(Math.abs(gastWelt.helden[0].hp - host.helden[0].hp)).toBeLessThan(2);
    expect(gastWelt.helden[1].abkling[0]).toBeGreaterThan(1);
  });
});
