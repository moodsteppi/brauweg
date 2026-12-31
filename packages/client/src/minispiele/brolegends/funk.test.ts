import { describe, expect, it } from 'vitest';

import { botSchritt, neuerBot } from './kern/bot';
import { angebot } from './kern/elemente';
import { rechneSicht } from './kern/blick';
import { erzeugeWelt as erzeugeWeltEcht, schritt, waehle, waehleAuto, wirkStand, wirke, type Welt } from './kern/welt';

/**
 * Der Stand, mit dem diese Proben geschrieben sind: ohne Startwahl, auf Stufe 1 mit einem Punkt und noch ohne
 * Auto-Angriff (der Pinguin schlägt dann mit seinen Grundwerten). Die Startwahl, Stufe 0 und die Auto-Angriffe
 * haben eigene Proben; die bauen ihre Welt mit `erzeugeWeltEcht`.
 */
function erzeugeWelt(...angaben: Parameters<typeof erzeugeWeltEcht>): Welt {
  const w = erzeugeWeltEcht(...angaben);
  w.startUhr = 0;
  for (const h of w.helden) {
    h.stufe = 1;
    h.punkte = 1;
  }
  return w;
}

import { Gast, Gastgeber, WERTE_MAX, entpackeKit, entpackeWelt, neuerSpiegel, packeKit, packeWelt, spiegelSchritt } from './funk';

function neu(fern = false): Welt {
  return erzeugeWelt(9, [
    { name: 'Anna', figur: 'basis', bot: false },
    { name: 'Bert', figur: 'kuh', bot: false, fern },
  ]);
}

describe('BroLegends: Funk', () => {
  // Eigenes Zeitlimit: zehn Minuten Schlacht am Stück, rund 3 s Rechenzeit, unter Last über 5 s. Bei 600 s Spielzeit ist Schluss.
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
  }, 30_000);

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

  // Eigenes Zeitlimit wie oben: sieben Minuten zu viert, rund 3 s Rechenzeit. Bei 420 s Spielzeit ist Schluss.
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
  }, 30_000);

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

  it('Startwahl über Funk: Der Gast wählt per Befehl, sieht Frist und Wahl, und kann das Spiel nicht aufhalten', () => {
    const baue = (): { host: Welt; gastWelt: Welt; gast: Gast; runde: (sekunden: number) => void } => {
      const host = erzeugeWeltEcht(9, [
        { name: 'Anna', figur: 'basis', bot: false },
        { name: 'Bert', figur: 'kuh', bot: false, fern: true },
      ]);
      const gastWelt = erzeugeWeltEcht(9, [
        { name: 'Anna', figur: 'basis', bot: false },
        { name: 'Bert', figur: 'kuh', bot: false },
      ]);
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
      return { host, gastWelt, gast, runde };
    };

    // Beide wählen: Der Gast schickt seine Wahl wie jede andere Eingabe, der Gastgeber setzt sie.
    const a = baue();
    a.runde(1);
    expect(a.host.zeit).toBe(0);
    expect(a.gastWelt.startUhr).toBeGreaterThan(18);
    expect(a.gastWelt.startUhr).toBeLessThan(20);
    waehleAuto(a.host, a.host.helden[0]!, 'feuer');
    a.gast.waehleAuto('tier');
    a.runde(0.5);
    expect(a.host.helden.map((h) => h.auto)).toEqual(['feuer', 'tier']);
    expect(a.gastWelt.helden.map((h) => h.auto)).toEqual(['feuer', 'tier']);
    expect(a.host.startUhr).toBe(0);
    expect(a.gastWelt.startUhr).toBe(0);
    expect(a.host.zeit).toBeGreaterThan(0);
    // Ein zweiter Befehl ändert nichts mehr, und Unsinn auch nicht.
    a.gast.waehleAuto('eis');
    a.runde(0.3);
    expect(a.host.helden[1]!.auto).toBe('tier');

    // Der Gast schweigt: Nach 20 s bekommt er einen zugelost, und es geht los.
    const b = baue();
    waehleAuto(b.host, b.host.helden[0]!, 'erde');
    b.runde(19);
    expect(b.host.zeit).toBe(0);
    expect(b.host.helden[1]!.auto).toBe(null);
    b.runde(1.5);
    expect(b.host.startUhr).toBe(0);
    expect(b.host.helden[1]!.auto).not.toBe(null);
    expect(b.gastWelt.helden[1]!.auto).toBe(b.host.helden[1]!.auto);
    expect(b.host.zeit).toBeGreaterThan(0);
  });

  it('die neuen Geschosse der Auto-Angriffe kommen mit ihrer Art beim Gast an', () => {
    const w = erzeugeWeltEcht(9, [
      { name: 'Anna', figur: 'basis', bot: false, auto: 'erde' },
      { name: 'Bert', figur: 'kuh', bot: false, auto: 'dunkel' },
    ]);
    for (const t of w.tuerme) t.tot = true;
    const [a, b] = w.helden as [Welt['helden'][0], Welt['helden'][0]];
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -26;
    a.eingabe.zielId = b.id;
    b.eingabe.zielId = a.id;
    rechneSicht(w);
    const gast = erzeugeWeltEcht(9, [
      { name: 'Anna', figur: 'basis', bot: false },
      { name: 'Bert', figur: 'kuh', bot: false },
    ]);
    const spiegel = neuerSpiegel();
    const gesehen = new Set<string>();
    for (let i = 0; i < 90; i += 1) {
      schritt(w, 1 / 30);
      expect(entpackeWelt(gast, spiegel, packeWelt(w), 1)).toBe(true);
      expect(gast.geschosse.map((g) => g.art)).toEqual(w.geschosse.map((g) => g.art));
      for (const g of gast.geschosse) gesehen.add(g.art);
    }
    expect([...gesehen].sort()).toEqual(['kiesel', 'schatten']);
    expect(gast.helden.map((h) => h.auto)).toEqual(['erde', 'dunkel']);
    expect(gast.startUhr).toBe(0);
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

  it('Wirkzeit: Der laufende Wurf kommt beim Gast an — Platz, Restzeit, Ort oder Ziel', () => {
    const w = neu();
    const [a, b] = w.helden;
    for (const t of w.tuerme) t.tot = true;
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -26;
    a.stufe = 9;
    a.kit = ['zap', 'frostschock', 'kopfnuss', 'stampfer'];
    a.rang = [1, 1, 1, 1];
    rechneSicht(w);
    const g = neu();
    const s = neuerSpiegel();
    // Niemand holt aus: Beim Gast steht nichts.
    expect(entpackeWelt(g, s, packeWelt(w), 1)).toBe(true);
    expect(g.helden[0].wirkPlatz).toBe(-1);
    // Ein Feld auf einen Punkt.
    expect(wirke(w, a, 0, { x: 21, z: -25.5, id: -1 })).toBe(true);
    schritt(w, 1 / 30);
    expect(entpackeWelt(g, s, packeWelt(w), 1)).toBe(true);
    expect(g.helden[0].wirkPlatz).toBe(0);
    expect(g.helden[0].wirkUhr).toBeCloseTo(a.wirkUhr, 1);
    expect([g.helden[0].wirkX, g.helden[0].wirkZ]).toEqual([21, -25.5]);
    expect(wirkStand(g.helden[0])!.f.id).toBe('zap');
    // Ist der Wurf durch, ist er auch beim Gast weg — und der Schaden da.
    for (let i = 0; i < 20; i += 1) schritt(w, 1 / 30);
    expect(entpackeWelt(g, s, packeWelt(w), 1)).toBe(true);
    expect(g.helden[0].wirkPlatz).toBe(-1);
    expect(g.helden[1].hp).toBeLessThan(g.helden[1].maxHp);
    // Ein Wurf auf eine Einheit: Der Gast bekommt die Kennung und kennt den Ort selbst.
    a.betaeubt = 0;
    b.betaeubt = 0;
    expect(wirke(w, a, 1, { x: b.x, z: b.z, id: b.id })).toBe(true);
    expect(entpackeWelt(g, s, packeWelt(w), 1)).toBe(true);
    expect(g.helden[0].wirkPlatz).toBe(1);
    expect(g.helden[0].wirkZiel).toBe(b.id);
    spiegelSchritt(g, s, 1, 1 / 30);
    expect(g.helden[0].wirkX).toBeCloseTo(g.helden[1].x, 5);
    expect(g.helden[0].wirkZ).toBeCloseTo(g.helden[1].z, 5);
    for (let i = 0; i < 20; i += 1) schritt(w, 1 / 30);
    // Eine Richtung (Länge 1) und ein Wurf um den Pinguin herum.
    a.betaeubt = 0;
    expect(wirke(w, a, 2, { x: a.x + 3, z: a.z + 4, id: -1 })).toBe(true);
    expect(entpackeWelt(g, s, packeWelt(w), 1)).toBe(true);
    expect(g.helden[0].wirkPlatz).toBe(2);
    expect(g.helden[0].wirkX).toBeCloseTo(0.6, 2);
    expect(g.helden[0].wirkZ).toBeCloseTo(0.8, 2);
    for (let i = 0; i < 20; i += 1) schritt(w, 1 / 30);
    a.betaeubt = 0;
    expect(wirke(w, a, 3, { x: a.x, z: a.z, id: -1 })).toBe(true);
    for (let i = 0; i < 10; i += 1) schritt(w, 1 / 30);
    expect(entpackeWelt(g, s, packeWelt(w), 1)).toBe(true);
    expect(g.helden[0].wirkPlatz).toBe(3);
    expect(g.helden[0].wirkUhr).toBeCloseTo(a.wirkUhr, 1);
    // Zwischen zwei Funkrunden zählt der Gast selbst weiter — fertig ist der Wurf aber erst, wenn der Gastgeber es sagt.
    const vorher = g.helden[0].wirkUhr;
    for (let i = 0; i < 60; i += 1) spiegelSchritt(g, s, 1, 1 / 30);
    expect(g.helden[0].wirkUhr).toBeLessThan(vorher);
    expect(g.helden[0].wirkPlatz).toBe(3);
  });

  it('Wirkzeit über Funk: Der Gast holt sofort aus und bleibt stehen, der Gastgeber löst nach der Wirkzeit aus', () => {
    const host = neu(true);
    const gastWelt = neu();
    let anGast: [number[], number[][]][] = [];
    let anHost: [number[], number[][]][] = [];
    const gastgeber = new Gastgeber(1, { funke: (_z, d, e) => void anGast.push([[...d], e.map((x) => [...x])]) });
    const gast = new Gast(1, { funke: (_z, d, e) => void anHost.push([[...d], e.map((x) => [...x])]) });
    const runde = (sekunden: number): void => {
      for (let t = 0; t < sekunden - 1e-9; t += 1 / 30) {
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
    for (const t of host.tuerme) t.tot = true;
    runde(0.5);
    // Der Gast hat den Stampfer (0,9 s Wirkzeit); der Gastgeber stellt sich daneben.
    for (const w of [host, gastWelt]) {
      w.helden[1].stufe = 9;
      w.helden[1].kit = ['', '', '', 'stampfer'];
      w.helden[1].rang = [0, 0, 0, 1];
    }
    host.helden[0].x = gastWelt.helden[1].x + 3;
    host.helden[0].z = gastWelt.helden[1].z;
    host.helden[0].angriffUhr = 99;
    runde(0.3);
    const vorher = host.helden[0].hp;
    const ort = [gastWelt.helden[1].x, gastWelt.helden[1].z];
    gast.wirke(gastWelt, 3, { x: ort[0]!, z: ort[1]!, id: -1 });
    // Ohne eine einzige Funkrunde: Auf dem Gerät des Gasts holt der Pinguin schon aus.
    expect(gastWelt.helden[1].wirkPlatz).toBe(3);
    expect(gastWelt.helden[1].wirkUhr).toBeCloseTo(0.9, 5);
    // Er drückt den Stick — und bleibt trotzdem stehen, bei sich und beim Gastgeber.
    gastWelt.helden[1].eingabe.bx = -1;
    runde(0.5);
    expect([gastWelt.helden[1].x, gastWelt.helden[1].z]).toEqual(ort);
    expect(host.helden[1].wirkPlatz).toBe(3);
    expect(gastWelt.helden[1].wirkPlatz).toBe(3);
    expect(Math.abs(gastWelt.helden[1].wirkUhr - host.helden[1].wirkUhr)).toBeLessThan(0.15);
    // Noch ist nichts passiert (das Leben kann sich in der halben Sekunde nur erholt haben).
    expect(host.helden[0].hp).toBeGreaterThanOrEqual(vorher);
    expect(host.helden[0].betaeubt).toBe(0);
    runde(0.6);
    // Jetzt hat der Gastgeber ausgelöst: Schaden und Betäubung, und beim Gast ist der Wurf vorbei — er läuft wieder.
    expect(host.helden[0].hp).toBeLessThan(vorher);
    expect(host.helden[1].wirkPlatz).toBe(-1);
    expect(gastWelt.helden[1].wirkPlatz).toBe(-1);
    expect(gastWelt.helden[1].x).toBeLessThan(ort[0]!);
    expect(gastWelt.helden[1].abkling[3]).toBeGreaterThan(40);
  });

  it('Wirkzeit über Funk: Lehnt der Gastgeber den Wurf ab, steht der Gast nur einen Augenblick', () => {
    const host = neu(true);
    const gastWelt = neu();
    let anGast: [number[], number[][]][] = [];
    const gastgeber = new Gastgeber(1, { funke: (_z, d, e) => void anGast.push([[...d], e.map((x) => [...x])]) });
    const gast = new Gast(1, { funke: () => undefined });
    const runde = (sekunden: number): void => {
      for (let t = 0; t < sekunden - 1e-9; t += 1 / 30) {
        gastgeber.vorSchritt(host, 1 / 30);
        schritt(host, 1 / 30);
        gastgeber.nachSchritt(host, 1 / 30);
        for (const [d, e] of anGast) gast.empfange(gastWelt, d, e);
        anGast = [];
        gast.takt(gastWelt, 1 / 30);
      }
    };
    runde(0.5);
    // Nur der Gast glaubt, er habe den Stampfer — sein Befehl kommt nie an (die Leitung des Gasts ist stumm).
    gastWelt.helden[1].stufe = 9;
    gastWelt.helden[1].kit = ['', '', '', 'stampfer'];
    gastWelt.helden[1].rang = [0, 0, 0, 1];
    gast.wirke(gastWelt, 3, { x: gastWelt.helden[1].x, z: gastWelt.helden[1].z, id: -1 });
    expect(gastWelt.helden[1].wirkPlatz).toBe(3);
    runde(0.2);
    expect(gastWelt.helden[1].wirkPlatz).toBe(3);
    runde(0.4);
    expect(gastWelt.helden[1].wirkPlatz).toBe(-1);
  });
});
