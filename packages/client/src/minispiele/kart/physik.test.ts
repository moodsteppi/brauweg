import { describe, expect, it } from 'vitest';

import { type Eingabe, KART_HALB, MAX, botEingabe, reihenfolge, rundeVon, schritt, startKart, stufe, type Kart } from './physik';
import { PROBE_RING as BURGHOF, baueStrecke, lageAuf, ortAufWeg, ortVon, randVon } from './strecke';
import { BURGHOF_RING } from './strecken';

const strecke = baueStrecke(BURGHOF);
const DT = 1 / 60;

function fahre(k: Kart, sekunden: number, eingabe: Eingabe = { lenken: 0, drift: false }): void {
  for (let t = 0; t < sekunden; t += DT) schritt(k, eingabe, strecke, DT, t);
}

/** Drift antippen und halten, bis der Hüpfer gelandet ist und der Drift greift. */
function driftAn(k: Kart, seite: 1 | -1): void {
  // Die Seite gilt ab dem Antippen; in der Luft geradeaus, damit das Kart nicht schon vor dem Drift abbiegt.
  schritt(k, { lenken: seite, drift: true }, strecke, DT);
  for (let i = 0; i < 60 && k.drift === 0; i += 1) schritt(k, { lenken: 0, drift: true }, strecke, DT);
}

describe('Strecke', () => {
  it('ist geschlossen und gut 500 Einheiten lang', () => {
    expect(strecke.laenge).toBeGreaterThan(450);
    expect(strecke.laenge).toBeLessThan(700);
    const a = strecke.proben[0]!;
    const z = strecke.proben[strecke.proben.length - 1]!;
    expect(Math.hypot(a.x - z.x, a.z - z.z)).toBeLessThan(1);
  });

  it('findet jeden Ort wieder: ortVon und lageAuf passen zusammen', () => {
    for (const anteil of [0.05, 0.3, 0.55, 0.9]) {
      const o = ortVon(strecke, anteil, 3);
      const l = lageAuf(strecke, o.x, o.z);
      expect(l.s).toBeCloseTo(anteil * strecke.laenge, 0);
      expect(l.quer).toBeCloseTo(3, 0);
    }
  });

  it('schneidet sich nirgends: Stellen, die weit auseinander liegen, sind auch im Raum weit weg', () => {
    const p = strecke.proben;
    for (let i = 0; i < p.length; i += 40) {
      for (let j = 0; j < p.length; j += 40) {
        let d = Math.abs(p[i]!.s - p[j]!.s);
        d = Math.min(d, strecke.laenge - d);
        if (d < 60) continue;
        // Zwei Fahrbahnen samt Wand dürfen sich nicht berühren.
        expect(Math.hypot(p[i]!.x - p[j]!.x, p[i]!.z - p[j]!.z)).toBeGreaterThan(strecke.plan.breite + 6);
      }
    }
  });
});

describe('Fahrphysik', () => {
  it('gibt von selbst Gas bis zur Höchstfahrt', () => {
    const k = startKart(strecke, 0);
    expect(k.tempo).toBe(0);
    fahre(k, 2.5);
    expect(k.tempo).toBeGreaterThan(MAX * 0.9);
  });

  it('wird neben der Fahrbahn langsam', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2);
    // Quer zur Strecke ins Gras.
    k.rich += Math.PI / 2;
    fahre(k, 0.8);
    expect(Math.abs(k.abstand)).toBeGreaterThan(strecke.halb);
    expect(k.tempo).toBeLessThan(MAX * 0.7);
  });

  it('bleibt an der Strohballenwand hängen statt durchzufahren', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2);
    k.rich += Math.PI / 2;
    fahre(k, 3);
    expect(Math.abs(k.abstand)).toBeLessThanOrEqual(strecke.halb + 4.6);
  });

  it('schleift bei flachem Winkel an der Hauswand entlang, statt kleben zu bleiben', () => {
    // In der Gasse steht die Wand direkt an der Fahrbahn (neben der Strohballenwand liegt Gras, das ohnehin bremst).
    const ring = baueStrecke(BURGHOF_RING);
    // Ein gerades Stück der Gasse: Richtung 15 voraus fast gleich, und dort noch Gasse.
    const gerade = (sv: number) => {
      const a = ortAufWeg(ring, sv, 0);
      const b = ortAufWeg(ring, sv + 15, 0);
      return Math.abs(Math.atan2(a.tz, a.tx) - Math.atan2(b.tz, b.tx)) < 0.03;
    };
    const q = ring.proben.find((p) => p.art === 'gasse' && ring.proben.some((r) => r.art === 'gasse' && r.s > p.s + 15) && gerade(p.s))!;
    const grenze = q.halb + randVon('gasse').wand - KART_HALB;
    const o = ortAufWeg(ring, q.s, grenze - 0.4);
    const k = startKart(ring, 0);
    Object.assign(k, { x: o.x, z: o.z, y: o.y, boden: o.y, index: -1, tempo: MAX * 0.9 });
    // Gut 11° zur Wand hin (rechts).
    k.rich = Math.atan2(o.tz, o.tx) + 0.2;
    k.fahrt = k.rich;
    const vorher = k.tempo;
    let beruehrt = 0;
    let geschliffen = 0;
    for (let t = 0; t < 0.6; t += DT) {
      schritt(k, { lenken: 0, drift: false }, ring, DT, t);
      if (Math.abs(k.abstand) >= grenze - 0.01) beruehrt += 1;
      if (k.wand === 1) geschliffen += 1;
    }
    expect(beruehrt).toBeGreaterThan(5);
    // Der Klang hört das Schleifen über `wand` (klang.ts).
    expect(geschliffen).toBeGreaterThanOrEqual(3);
    expect(k.tempo).toBeGreaterThan(vorher * 0.8);
  });

  it('kracht frontal in die Wand und steht fast, kommt aber wieder weg', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2);
    k.rich += Math.PI / 2;
    k.fahrt = k.rich;
    let tiefst = Infinity;
    let gekracht = 0;
    for (let t = 0; t < 4; t += DT) {
      schritt(k, { lenken: 0, drift: false }, strecke, DT, t);
      if (Math.abs(k.abstand) > strecke.halb + 2) tiefst = Math.min(tiefst, k.tempo);
      if (k.wand === 2) gekracht += 1;
    }
    expect(tiefst).toBeLessThan(4);
    // Einmal gekracht (für den Klang), danach nicht in jedem Bild neu.
    expect(gekracht).toBeGreaterThanOrEqual(1);
    expect(gekracht).toBeLessThan(10);
    // Nach dem Krachen dreht die Nase zur Wand: Mit Gas fährt das Kart danach wieder an.
    expect(k.tempo).toBeGreaterThan(5);
  });

  it('lädt beim Driften die Stufen und gibt beim Loslassen Schub', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2.5);
    // Einlenken beim Hüpfer setzt die Driftseite, Gegenlenken hält den Drift weit (sonst ginge es an die Wand).
    driftAn(k, 1);
    fahre(k, 2.6, { lenken: -1, drift: true });
    expect(k.drift).toBe(1);
    expect(stufe(k.ladung)).toBe(2);
    schritt(k, { lenken: 0, drift: false }, strecke, DT);
    expect(k.drift).toBe(0);
    expect(k.boost).toBeGreaterThan(0.9);
    expect(k.schub).toBe(2);
  });

  it('Gegenlenken hält den Drift lange und fast gerade, Mitlenken dreht eng und lädt schneller', () => {
    // Robin zur Probe: „lange gegensteuern und lange driften" statt eines Drifts, der sofort scharf einreißt.
    const gegen = startKart(strecke, 0);
    const mit = startKart(strecke, 0);
    for (const k of [gegen, mit]) {
      fahre(k, 2.5);
      driftAn(k, 1);
    }
    const r0 = gegen.rich;
    const m0 = mit.rich;
    for (let t = 0; t < 0.8; t += DT) {
      schritt(gegen, { lenken: -1, drift: true }, strecke, DT);
      schritt(mit, { lenken: 1, drift: true }, strecke, DT);
    }
    expect(gegen.drift).toBe(1);
    expect(Math.abs(gegen.rich - r0)).toBeLessThan(0.45);
    expect(Math.abs(mit.rich - m0)).toBeGreaterThan(1.1);
    expect(mit.ladung).toBeGreaterThan(gegen.ladung * 1.3);
  });

  it('setzt weich ein: in den ersten Takten dreht der Drift kaum mehr als normales Lenken', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2.5);
    driftAn(k, 1);
    const r0 = k.rich;
    for (let i = 0; i < 4; i += 1) schritt(k, { lenken: 0.5, drift: true }, strecke, DT);
    const frueh = Math.abs(k.rich - r0) / (4 * DT);
    const r1 = k.rich;
    for (let i = 0; i < 30; i += 1) schritt(k, { lenken: 0.5, drift: true }, strecke, DT);
    const r2 = k.rich;
    for (let i = 0; i < 4; i += 1) schritt(k, { lenken: 0.5, drift: true }, strecke, DT);
    const spaet = Math.abs(k.rich - r2) / (4 * DT);
    expect(r1).not.toBe(r0);
    expect(frueh).toBeLessThan(spaet);
  });

  it('rutscht: im Drift zeigt die Nase weiter in die Kurve, als das Kart fährt', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2.5);
    driftAn(k, 1);
    fahre(k, 0.5, { lenken: 0.6, drift: true });
    expect(k.drift).toBe(1);
    expect(k.rich - k.fahrt).toBeGreaterThan(0.15);
  });

  it('hüpft beim Antippen wirklich ab, aber ein flacher Hüpfer gibt keinen Schub', () => {
    // Robin, 06.12.: Antippen ist ein kleiner Sprung — sonst wäre Dauertippen schneller als Fahren.
    const k = startKart(strecke, 0);
    fahre(k, 2.5);
    const boden = k.y;
    schritt(k, { lenken: 0, drift: true }, strecke, DT);
    schritt(k, { lenken: 0, drift: false }, strecke, DT);
    expect(k.luft).toBe(true);
    expect(k.huepfer).toBe(true);
    let hoch = 0;
    let dauer = 0;
    while (k.luft && dauer < 2) {
      schritt(k, { lenken: 0, drift: false }, strecke, DT);
      hoch = Math.max(hoch, k.y - boden);
      dauer += DT;
    }
    expect(hoch).toBeGreaterThan(0.3);
    expect(dauer).toBeGreaterThan(0.25);
    expect(dauer).toBeLessThan(0.45);
    expect(k.boost).toBe(0);
    // Dauertippen: kein Schub, und schneller als normales Fahren ist man damit auch nicht.
    for (let i = 0; i < 6; i += 1) {
      schritt(k, { lenken: 0, drift: true }, strecke, DT);
      fahre(k, 0.4);
    }
    expect(k.boost).toBe(0);
  });

  it('die Driftseite steht beim Hüpfer fest, auch wenn man danach anders lenkt', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2.5);
    schritt(k, { lenken: -1, drift: true }, strecke, DT);
    fahre(k, 0.6, { lenken: 0.4, drift: true });
    expect(k.drift).toBe(-1);
  });

  it('ein Trick in der Luft gibt bei der Landung mehr Schub', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2.5);
    // Absprung wie von einer Schanze, dann in der Luft antippen.
    k.y = 1;
    k.vy = 6;
    schritt(k, { lenken: 0, drift: false }, strecke, DT);
    schritt(k, { lenken: 0, drift: true }, strecke, DT);
    expect(k.trickBonus).toBe(true);
    fahre(k, 1);
    expect(k.y).toBe(0);
    expect(k.trickBonus).toBe(false);
    expect(k.schub).toBe(2);
  });

  it('bremst und fährt im Stand rückwärts', () => {
    const k = startKart(strecke, 0);
    fahre(k, 2.5);
    fahre(k, 1.5, { lenken: 0, drift: false, bremse: true });
    expect(k.tempo).toBeLessThan(-3);
    const x = k.x;
    const z = k.z;
    fahre(k, 0.5, { lenken: 0, drift: false, bremse: true });
    // Rückwärts heißt: gegen die Blickrichtung.
    const zurueck = (k.x - x) * Math.cos(k.rich) + (k.z - z) * Math.sin(k.rich);
    expect(zurueck).toBeLessThan(-1);
  });

  it('driftet nicht aus dem Stand', () => {
    const k = startKart(strecke, 0);
    schritt(k, { lenken: 1, drift: true }, strecke, DT);
    expect(k.drift).toBe(0);
  });
});

describe('Bots und Runden', () => {
  it('ein Bot fährt alle drei Runden ins Ziel, ohne an der Wand zu kleben', () => {
    const k = startKart(strecke, 0);
    let wand = 0;
    let t = 0;
    while (k.ziel === null && t < 240) {
      schritt(k, botEingabe(k, strecke, 0), strecke, DT, t);
      if (Math.abs(k.abstand) > strecke.halb + 4) wand += 1;
      t += DT;
    }
    expect(k.ziel).not.toBeNull();
    // Drei Runden à gut 500 Einheiten bei 24/s: rund 70 s, mit Drift-Schüben eher weniger.
    expect(k.ziel!).toBeLessThan(110);
    expect(wand).toBeLessThan(30);
    expect(rundeVon(k, strecke)).toBe(3);
  });

  it('ordnet nach Zielzeit, dann nach Weg', () => {
    const a = startKart(strecke, 0);
    const b = startKart(strecke, 1);
    const c = startKart(strecke, 2);
    a.weg = 100;
    b.weg = 300;
    c.ziel = 80;
    expect(reihenfolge([a, b, c])).toEqual([2, 1, 0]);
  });
});

describe('Hüpfer an Schanze und Kante', () => {
  const mitSchanze = baueStrecke(BURGHOF_RING);
  // Die Kuppe auf dem Feldweg: Die erste Schanze ist die Gleitrampe, dort hebt man ohnehin an der Kante ab.
  const schanze = mitSchanze.schanzen[1]!;

  /** Fährt mit Höchstfahrt auf die Schanze zu; `tippen` = so viele Meter davor antippen (null = gar nicht). */
  function anlauf(tippen: number | null): { hoch: number; boost: number; schub: number } {
    const o = ortAufWeg(mitSchanze, schanze.s - 14, schanze.quer);
    const k = startKart(mitSchanze, 0);
    const l = lageAuf(mitSchanze, o.x, o.z, -1, o.y);
    Object.assign(k, { x: o.x, z: o.z, y: o.y, boden: o.y, index: l.index, sAlt: l.s, sicherS: l.s, weg: l.s, rich: Math.atan2(o.tz, o.tx), fahrt: Math.atan2(o.tz, o.tx), tempo: MAX });
    let getippt = false;
    let hoch = 0;
    let warLuft = false;
    for (let t = 0; t < 4; t += DT) {
      const d = schanze.s - lageAuf(mitSchanze, k.x, k.z, k.index, k.y).s;
      const tipp = tippen !== null && !getippt && d < tippen;
      if (tipp) getippt = true;
      // Lenken auf der Linie halten; nach dem Sprung zählt nur, was bei der Landung herauskommt.
      schritt(k, { lenken: 0, drift: tipp }, mitSchanze, DT);
      hoch = Math.max(hoch, k.y - o.y);
      if (k.luft && !k.huepfer) warLuft = true;
      if (warLuft && !k.luft) return { hoch, boost: k.boost, schub: k.schub };
    }
    return { hoch, boost: k.boost, schub: k.schub };
  }

  it('wer auf der Schanze hüpft, fliegt höher und bekommt bei der Landung den Trick-Schub', () => {
    const ohne = anlauf(null);
    const mit = anlauf(2.5);
    expect(mit.hoch).toBeGreaterThan(ohne.hoch);
    expect(ohne.boost).toBeLessThan(0.5);
    expect(mit.boost).toBeGreaterThan(0.8);
    expect(mit.schub).toBe(2);
  });
});
