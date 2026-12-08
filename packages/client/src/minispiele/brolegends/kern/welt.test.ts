import { describe, expect, it } from 'vitest';

import { botSchritt, neuerBot } from './bot';
import { FAEHIGKEITEN, optionen, PLATZ_AB } from './faehigkeiten';
import { LOHN, WARE, WAREN, WAREN_STUFEN, warenPreis } from './laden';
import { TUERME } from './karte';
import { rechneSicht } from './blick';
import { type Held, type Welt, BOT_ERTRAG, RUTSCH_DAUER, SCHWACH_FAKTOR, heldId, teamKills, WUND_FAKTOR, angreifbar, einheit, erzeugeWelt, heldMaxHp, heldSchaden, heldTempo, kaufe, ladenOffen, lerne, schade, schritt, wirke as wirkeEcht, wurfBereit, zustaende } from './welt';

// Als Menschen angelegt: Bots bekommen weniger Erfahrung und Münzen (`BOT_ERTRAG`), das hat seinen eigenen Test.
const SPIELER = [
  { name: 'Anna', figur: 'basis', bot: false },
  { name: 'Bert', figur: 'basis', bot: false },
] as const;

function neu(saat = 7): Welt {
  return erzeugeWelt(saat, [{ ...SPIELER[0] }, { ...SPIELER[1] }]);
}

/**
 * Für Tests, die zwei Pinguine von Hand hinstellen: am Kartenrand (x = 22), wo weder Fels noch Busch steht,
 * und ohne Türme — die würden sonst mitschießen.
 */
function neuFrei(): Welt {
  const w = neu();
  for (const t of w.tuerme) t.tot = true;
  return w;
}

/** Wer von Hand versetzt wurde, wird erst nach dem nächsten Rechnen gesehen — hier vor jedem Wurf. */
const wirke: typeof wirkeEcht = (w, ...rest) => {
  rechneSicht(w);
  return wirkeEcht(w, ...rest);
};

function laufe(w: Welt, sekunden: number, mitBots = false): void {
  const bots = mitBots ? w.helden.map(() => neuerBot(w)) : [];
  const dt = 1 / 30;
  for (let t = 0; t < sekunden && !w.ausgang; t += dt) {
    bots.forEach((b, i) => botSchritt(w, w.helden[i]!, b, dt));
    schritt(w, dt);
  }
}

describe('BroLegends: Karte und Bauten', () => {
  it('hat acht Türme, vier je Team, und ist spiegelgleich', () => {
    expect(TUERME).toHaveLength(8);
    for (const t of TUERME) expect(TUERME.some((u) => u.team !== t.team && u.x === t.x && u.z === -t.z && u.stufe === t.stufe)).toBe(true);
  });

  it('der innere Turm fällt erst nach dem äußeren, der Nexus erst nach einem inneren', () => {
    const w = neu();
    const aussen = w.tuerme.find((t) => t.team === 1 && t.lane === 0 && t.stufe === 0)!;
    const innen = w.tuerme.find((t) => t.team === 1 && t.lane === 0 && t.stufe === 1)!;
    const nexus = w.nexus[1];
    expect(angreifbar(w, innen)).toBe(false);
    schade(w, innen, 500, 1);
    expect(innen.hp).toBe(innen.maxHp);
    schade(w, aussen, 99999, 1);
    expect(angreifbar(w, innen)).toBe(true);
    expect(angreifbar(w, nexus)).toBe(false);
    schade(w, innen, 99999, 1);
    schade(w, nexus, 99999, 1);
    expect(w.ausgang).toEqual({ sieger: 0, grund: 'nexus' });
  });
});

describe('BroLegends: Pinguine', () => {
  it('Vasallen kommen in Wellen, treffen sich und geben Erfahrung', () => {
    const w = neu();
    laufe(w, 6);
    expect(w.vasallen.length).toBe(16);
    const h = w.helden[0];
    h.x = -17;
    h.z = -4;
    laufe(w, 40);
    expect(h.stufe).toBeGreaterThan(1);
  });

  it('sieben Kills beenden das Duell', () => {
    const w = neu();
    const [a, b] = w.helden;
    for (let i = 0; i < 7; i += 1) {
      b.tot = false;
      b.hp = 10;
      schade(w, b, 50, a.id);
    }
    expect(a.kills).toBe(7);
    expect(w.ausgang).toEqual({ sieger: 0, grund: 'kills' });
  });

  it('wer vom Turm erlegt wird, ohne dass der Gegner beteiligt war, ist kein Kill', () => {
    const w = neu();
    const b = w.helden[1];
    b.hp = 10;
    schade(w, b, 50, 10);
    expect(b.tot).toBe(true);
    expect(w.helden[0].kills).toBe(0);
  });

  it('steht nach dem Tod am Brunnen wieder auf', () => {
    const w = neu();
    const b = w.helden[1];
    schade(w, b, 99999, 1);
    laufe(w, 8);
    expect(b.tot).toBe(false);
    expect(b.hp).toBe(b.maxHp);
  });
});

describe('BroLegends: Fähigkeiten', () => {
  it('drei Plätze mit je fünf Optionen (mittel sechs); Mittel ab Stufe 3, Ult ab Stufe 5', () => {
    expect([0, 1, 2].map((p) => optionen(p).length)).toEqual([5, 6, 5]);
    const w = neuFrei();
    const h = w.helden[0];
    expect(lerne(w, h, 1, 0)).toBe(false);
    expect(lerne(w, h, 0, 2)).toBe(true);
    expect(h.punkte).toBe(0);
    h.stufe = PLATZ_AB[2];
    h.punkte = 2;
    expect(lerne(w, h, 2, 0)).toBe(true);
    // Einmal gewählt bleibt gewählt: Der zweite Punkt hebt den Rang, die Option ändert er nicht.
    expect(lerne(w, h, 2, 1)).toBe(true);
    expect(h.wahl[2]).toBe(0);
    expect(h.rang[2]).toBe(2);
  });

  it.each([0, 1, 2].flatMap((p) => optionen(p).map((_, o) => [p, o] as const)))('Platz %i Option %i wirkt und klingt ab', (platz, option) => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.stufe = 9;
    a.punkte = 1;
    a.x = 22;
    a.z = -30;
    b.x = 22;
    // Nah genug für den Flossenhieb, der nur um den Pinguin herum trifft.
    b.z = -26.5;
    expect(lerne(w, a, platz, option)).toBe(true);
    const vorher = b.hp;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: b.id })).toBe(true);
    expect(a.abkling[platz]).toBeGreaterThan(0);
    // Direkt danach geht nichts — auch das Eisloch sperrt kurz, bevor der Rücksprung frei ist.
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: b.id })).toBe(false);
    laufe(w, 1.5);
    const f = optionen(platz)[option]!;
    if (f.schaden[0] > 0 && f.id !== 'eisloch' && f.id !== 'spiegeleis') expect(b.hp).toBeLessThan(vorher);
    if (f.id === 'spiegeleis') expect(a.bann).toBeGreaterThan(0);
    if (f.id === 'rutscher') expect(a.rutschUhr).toBe(0);
    if (f.id === 'kaiser') expect(a.schild).toBeGreaterThan(0);
    if (f.id === 'eiswand') expect(w.mauern).toHaveLength(1);
    if (f.id === 'eisloch') expect(a.ankerUhr).toBeGreaterThan(0);
  });

  it('Kombo: Der Blitz trifft härter, wenn der Zap vorher aufgeladen hat — und verbraucht die Ladung', () => {
    const ohne = neuFrei();
    const mit = neuFrei();
    for (const w of [ohne, mit]) {
      const [a, b] = w.helden;
      a.stufe = 9;
      a.punkte = 2;
      a.x = 22;
      a.z = -30;
      b.x = 22;
      b.z = -25;
      lerne(w, a, 0, 0);
      lerne(w, a, 1, 0);
    }
    wirke(mit, mit.helden[0], 0, { x: 22, z: -25, id: -1 });
    expect(mit.helden[1].geladen).toBeGreaterThan(0);
    const nachZap = mit.helden[1].hp;
    wirke(mit, mit.helden[0], 1, { x: 22, z: -25, id: -1 });
    wirke(ohne, ohne.helden[0], 1, { x: 22, z: -25, id: -1 });
    const blitzMit = nachZap - mit.helden[1].hp;
    const blitzOhne = ohne.helden[1].maxHp - ohne.helden[1].hp;
    expect(blitzMit).toBeCloseTo(blitzOhne * 1.6, 0);
    expect(mit.helden[1].geladen).toBe(0);
  });

  it('Kombo: Gefrorene nehmen vom Riesenbrocken mehr, Brennende vom Grundangriff', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.stufe = 9;
    a.punkte = 3;
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -25;
    lerne(w, a, 1, 2);
    lerne(w, a, 2, 0);
    lerne(w, a, 0, 1);
    // Genug Leben, um alle drei Fähigkeiten und die Grundangriffe dazwischen zu überstehen.
    b.maxHp = 5000;
    b.hp = 5000;
    wirke(w, a, 1, { x: b.x, z: b.z, id: b.id });
    expect(b.gefroren).toBeGreaterThan(b.betaeubt);
    const vor = b.hp;
    wirke(w, a, 2, { x: b.x, z: b.z, id: -1 });
    laufe(w, 1);
    expect(vor - b.hp).toBeGreaterThanOrEqual(Math.floor(300 * 1.35));
    wirke(w, a, 0, { x: b.x, z: b.z, id: -1 });
    laufe(w, 0.3);
    expect(b.brennt).toBeGreaterThan(0);
  });

  it('das Glutfeld heilt den, der es geworfen hat', () => {
    // Zwei gleiche Welten, einmal mit Feld: Der Unterschied ist die Heilung des Felds, unabhängig von der Erholung von selbst.
    const hp = (mitFeld: boolean): number => {
      const w = neuFrei();
      const a = w.helden[0];
      a.x = 22;
      a.z = -30;
      lerne(w, a, 0, 1);
      a.hp = 300;
      if (mitFeld) wirke(w, a, 0, { x: 22, z: -29, id: -1 });
      laufe(w, 2);
      return a.hp;
    };
    // Die Heilung je Sekunde auf Rang 1, zwei Sekunden lang.
    const jeSekunde = FAEHIGKEITEN.find((f) => f.id === 'feuerfeld')!.wert[0];
    expect(hp(true) - hp(false)).toBeGreaterThan(jeSekunde * 2 * 0.85);
    expect(hp(true) - hp(false)).toBeLessThan(jeSekunde * 2 * 1.15);
  });

  it('die Eiswand steht 30 s, versperrt den Weg und lässt sich kaputt schlagen', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.stufe = 3;
    a.punkte = 1;
    a.x = 22;
    a.z = -30;
    lerne(w, a, 1, 1);
    wirke(w, a, 1, { x: 22, z: -25, id: -1 });
    const wand = w.mauern[0]!;
    expect(wand.hp).toBe(400);
    // Der Gegner läuft dagegen und kommt nicht durch.
    b.x = 22;
    b.z = -22;
    b.eingabe.bz = -1;
    laufe(w, 2);
    expect(b.z).toBeGreaterThan(-25);
    laufe(w, 20);
    expect(w.mauern).toHaveLength(1);
    // Er schlägt sie kaputt: Grundangriffe treffen die Wand.
    b.eingabe.bz = 0;
    b.eingabe.angriff = true;
    b.eingabe.zielId = wand.id;
    laufe(w, 10);
    expect(w.mauern).toHaveLength(0);
    // Ohne Angriff verschwindet sie nach 30 s von selbst.
    a.abkling[1] = 0;
    wirke(w, a, 1, { x: 22, z: -35, id: -1 });
    b.eingabe.angriff = false;
    b.x = 20;
    b.z = 40;
    laufe(w, 29);
    expect(w.mauern).toHaveLength(1);
    laufe(w, 2);
    expect(w.mauern).toHaveLength(0);
  });

  it('das Eisloch: erst setzen, dann mit demselben Knopf zurückspringen', () => {
    const w = neuFrei();
    const a = w.helden[0];
    a.x = 22;
    a.z = -30;
    lerne(w, a, 0, 2);
    expect(wirke(w, a, 0, { x: 22, z: -27, id: -1 })).toBe(true);
    expect(w.felder.some((f) => f.art === 'anker')).toBe(true);
    a.x = -15;
    a.z = -5;
    laufe(w, 1.2);
    expect(wirke(w, a, 0, { x: 99, z: 99, id: -1 })).toBe(true);
    expect(a.x).toBeCloseTo(22, 0);
    expect(a.z).toBeCloseTo(-27, 0);
    expect(w.felder.some((f) => f.art === 'anker')).toBe(false);
    // Jetzt erst läuft die volle Abklingzeit.
    expect(a.abkling[0]).toBe(FAEHIGKEITEN.find((f) => f.id === 'eisloch')!.abkling[0]);
  });

  it('eine Fähigkeit auf eine Einheit braucht ein Ziel in Reichweite', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.stufe = 3;
    lerne(w, a, 1, 2);
    b.x = 20;
    b.z = 40;
    expect(wirke(w, a, 1, { x: b.x, z: b.z, id: b.id })).toBe(false);
    expect(wirke(w, a, 0 + 1, { x: 0, z: 0, id: -1 })).toBe(false);
    expect(einheit(w, 999)).toBe(null);
  });
});

/** Einen Pinguin mit einer Fähigkeit auf Rang 1 ausstatten, den Gegner in Wurfweite davor. */
function mit(id: string): { w: Welt; a: Held; b: Held; platz: number } {
  const f = FAEHIGKEITEN.find((x) => x.id === id)!;
  const w = neuFrei();
  const [a, b] = w.helden;
  a.stufe = 9;
  a.punkte = 1;
  a.x = 22;
  a.z = -30;
  b.x = 22;
  b.z = -27;
  expect(lerne(w, a, f.platz, optionen(f.platz).indexOf(f))).toBe(true);
  return { w, a, b, platz: f.platz };
}

describe('BroLegends: Zustände', () => {
  it('der Zap betäubt eine halbe Sekunde, und das Wort steht am Pinguin', () => {
    const { w, a, b, platz } = mit('zap');
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(b.betaeubt).toBeCloseTo(0.5, 5);
    expect(zustaende(b)).toEqual(['betaeubt', 'geladen']);
    laufe(w, 0.6);
    expect(zustaende(b)).toEqual(['geladen']);
  });

  it('die Maulsperre macht stumm: keine Fähigkeit, aber laufen und angreifen geht', () => {
    const { w, a, b, platz } = mit('maulsperre');
    b.stufe = 9;
    b.punkte = 1;
    lerne(w, b, 0, 0);
    expect(wurfBereit(b, 0)).toBe(true);
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(zustaende(b)).toContain('stumm');
    expect(wurfBereit(b, 0)).toBe(false);
    expect(wirke(w, b, 0, { x: a.x, z: a.z, id: -1 })).toBe(false);
    laufe(w, 2);
    expect(wurfBereit(b, 0)).toBe(true);
  });

  it('der Flossenhieb macht schwach: 30 % weniger Schaden', () => {
    const { w, a, b, platz } = mit('flossenhieb');
    const vorher = a.hp;
    schade(w, a, 100, b.id);
    expect(vorher - a.hp).toBeCloseTo(100, 5);
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(zustaende(b)).toContain('schwach');
    const dann = a.hp;
    schade(w, a, 100, b.id);
    expect(dann - a.hp).toBeCloseTo(100 * SCHWACH_FAKTOR, 5);
  });

  it('die Eisharpune friert fest und macht verwundbar; Vasallen überfliegt sie', () => {
    const { w, a, b, platz } = mit('harpune');
    b.z = -12;
    laufe(w, 6);
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -12;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    laufe(w, 0.8);
    expect(zustaende(b)).toEqual(expect.arrayContaining(['wurzel', 'wund']));
    const vorher = b.hp;
    schade(w, b, 100, -1);
    expect(vorher - b.hp).toBeCloseTo(100 * WUND_FAKTOR, 5);
    // Festgefroren: Der Stick bewegt ihn nicht.
    const z = b.z;
    b.eingabe.bz = 1;
    laufe(w, 0.5);
    expect(b.z).toBe(z);
  });

  it('der Schneeball fliegt weit und macht langsam', () => {
    const { w, a, b, platz } = mit('schneeball');
    b.z = -18;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    laufe(w, 0.7);
    expect(zustaende(b)).toContain('langsam');
  });

  it('Spiegeleis lässt die nächste Fähigkeit abprallen — Schaden und Zustand — und heilt', () => {
    const { w, a, b, platz } = mit('frostschock');
    b.stufe = 9;
    b.punkte = 1;
    const spiegel = FAEHIGKEITEN.find((x) => x.id === 'spiegeleis')!;
    lerne(w, b, 1, optionen(1).indexOf(spiegel));
    b.hp = 300;
    expect(wirke(w, b, 1, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(zustaende(b)).toContain('bann');
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: b.id })).toBe(true);
    expect(b.hp).toBe(300 + spiegel.schaden[0]);
    expect(b.betaeubt).toBe(0);
    expect(b.bann).toBe(0);
    // Grundangriffe prallen nicht ab.
    const dann = b.hp;
    schade(w, b, 50, a.id);
    expect(b.hp).toBe(dann - 50);
  });

  it('der Eiswirbel dreht sich mit dem Pinguin und trifft, was nah ist', () => {
    const { w, a, b, platz } = mit('wirbel');
    const vorher = b.hp;
    expect(wirke(w, a, platz, { x: a.x, z: a.z, id: -1 })).toBe(true);
    laufe(w, 1);
    expect(b.hp).toBeLessThan(vorher);
    expect(w.felder[0]).toMatchObject({ art: 'wirbel', x: a.x, z: a.z });
  });

  it('jede Fähigkeit hat eine eigene Reichweite — von nah bis über die halbe Karte', () => {
    const weiten = new Set(FAEHIGKEITEN.filter((f) => f.zielart !== 'sofort').map((f) => f.reichweite));
    expect(weiten.size).toBeGreaterThanOrEqual(7);
    expect(Math.max(...weiten) / Math.min(...weiten)).toBeGreaterThan(3);
  });
});

describe('BroLegends: Pinguin-Rutscher', () => {
  it('schlittert schneller als er läuft, höchstens vier Sekunden, und steht auf Knopfdruck auf', () => {
    const { w, a, b, platz } = mit('rutscher');
    b.x = 20;
    b.z = 40;
    // Auf der Lane: Dort liegt kein Fels im Weg.
    a.x = 17;
    expect(wirke(w, a, platz, { x: a.x, z: a.z + 5, id: -1 })).toBe(true);
    laufe(w, 1);
    // Ein Läufer schafft in einer Sekunde 6 m.
    expect(a.z - -30).toBeGreaterThan(9);
    expect(a.rutschUhr).toBeGreaterThan(0);
    expect(wirke(w, a, platz, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(a.rutschUhr).toBe(0);
    // Ohne zweiten Tipp endet er von selbst.
    a.abkling[platz] = 0;
    a.x = -20;
    a.z = -40;
    expect(wirke(w, a, platz, { x: a.x, z: a.z + 5, id: -1 })).toBe(true);
    laufe(w, RUTSCH_DAUER + 0.2);
    expect(a.rutschUhr).toBe(0);
  });

  it('kracht in den Gegner: Rammschaden, betäubt, und der Rutscher ist zu Ende', () => {
    const { w, a, b, platz } = mit('rutscher');
    // Mitten auf der Lane, außer Reichweite aller Türme.
    a.x = 17;
    a.z = -2;
    b.x = 17;
    b.z = 3;
    const vorher = b.hp;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    // Bis zum Aufprall — danach schießen Turm und Pinguin weiter, das soll hier nicht mitzählen.
    for (let i = 0; i < 60 && a.rutschUhr > 0; i += 1) schritt(w, 1 / 30);
    expect(vorher - b.hp).toBeCloseTo(FAEHIGKEITEN.find((f) => f.id === 'rutscher')!.schaden[0], 0);
    expect(zustaende(b)).toContain('betaeubt');
    expect(a.rutschUhr).toBe(0);
    expect(a.z).toBeLessThan(b.z);
  });

  it('der Stick lenkt beim Rutschen', () => {
    const { w, a, b, platz } = mit('rutscher');
    b.x = 20;
    b.z = 40;
    a.x = -17;
    wirke(w, a, platz, { x: a.x, z: a.z + 5, id: -1 });
    a.eingabe.bx = 1;
    laufe(w, 1);
    expect(a.x).toBeGreaterThan(-14);
  });
});

describe('BroLegends: 2 gegen 2', () => {
  const vier = (): Welt => erzeugeWelt(5, ['Anna', 'Bert', 'Cleo', 'Dirk'].map((name) => ({ name, figur: 'basis', bot: true })));

  it('Sitze 0 und 2 gegen 1 und 3, jeder an seinem Brunnen und mit eigener Kennung', () => {
    const w = vier();
    expect(w.helden.map((h) => h.team)).toEqual([0, 1, 0, 1]);
    expect(w.helden.map((h) => h.id)).toEqual([1, 2, 5, 6]);
    for (const h of w.helden) {
      expect(einheit(w, h.id)).toBe(h);
      expect(einheit(w, heldId(h.sitz))).toBe(h);
      expect(Math.sign(h.z)).toBe(h.team === 0 ? -1 : 1);
    }
    expect(w.helden[0]!.x).not.toBe(w.helden[2]!.x);
  });

  it('Kills zählen je Team, und Partner tun sich nichts', () => {
    const w = vier();
    const [a, b, c, d] = w.helden as [Held, Held, Held, Held];
    w.killZiel = 3;
    schade(w, b, 99999, a.id);
    schade(w, d, 99999, c.id);
    expect(teamKills(w, 0)).toBe(2);
    expect(w.ausgang).toBe(null);
    // Ein Zap des Partners trifft den eigenen Mann nicht.
    a.stufe = 9;
    a.punkte = 1;
    lerne(w, a, 0, 0);
    c.x = a.x;
    c.z = a.z + 2;
    const vorher = c.hp;
    wirke(w, a, 0, { x: c.x, z: c.z, id: -1 });
    expect(c.hp).toBe(vorher);
    b.tot = false;
    b.hp = 1;
    schade(w, b, 99999, c.id);
    expect(w.ausgang).toEqual({ sieger: 0, grund: 'kills' });
  });

  it('der Kill geht an den, der zuletzt getroffen hat — der Partner daneben bekommt die Hälfte', () => {
    const w = vier();
    const [a, b, c] = w.helden as [Held, Held, Held, Held];
    a.x = 0;
    a.z = 0;
    b.x = 0;
    b.z = 3;
    c.x = 2;
    c.z = 0;
    const muenzen = c.muenzen;
    schade(w, b, 10, c.id);
    // Den letzten Schlag macht ein Vasall-Treffer ohne Pinguin: Der Kill geht trotzdem an C.
    schade(w, b, 99999, -1);
    expect(c.kills).toBe(1);
    expect(a.kills).toBe(0);
    expect(c.muenzen).toBeGreaterThan(muenzen);
    expect(a.muenzen).toBeGreaterThan(LOHN.start);
  });

  it.each([3, 11])('vier Bots, Saat %i: endet mit einem Siegerteam, schneller als das Duell', (saat) => {
    const w = erzeugeWelt(saat, ['Anna', 'Bert', 'Cleo', 'Dirk'].map((name) => ({ name, figur: 'basis', bot: true })));
    laufe(w, 25 * 60, true);
    expect(w.ausgang).not.toBe(null);
    expect(w.zeit).toBeLessThan(20 * 60);
  });
});

describe('BroLegends: Bot-Abschlag', () => {
  it('ein Bot bekommt für dasselbe weniger Erfahrung und Münzen als ein Mensch', () => {
    const w = erzeugeWelt(7, [
      { name: 'Mensch', figur: 'basis', bot: false },
      { name: 'Bot', figur: 'basis', bot: true },
    ]);
    const [mensch, bot] = w.helden as [Held, Held];
    laufe(w, 6);
    const lauf = (h: Held): { xp: number; muenzen: number } => {
      const v = w.vasallen.find((x) => x.team !== h.team && !x.tot)!;
      h.x = v.x;
      h.z = v.z;
      const vorher = { xp: h.xp, muenzen: h.muenzen };
      schade(w, v, 99999, h.id);
      return { xp: h.xp - vorher.xp, muenzen: h.muenzen - vorher.muenzen };
    };
    const m = lauf(mensch);
    const b = lauf(bot);
    expect(m.xp).toBeGreaterThan(0);
    expect(b.xp / m.xp).toBeCloseTo(BOT_ERTRAG, 1);
    expect(b.muenzen / m.muenzen).toBeCloseTo(BOT_ERTRAG, 1);
  });
});

describe('BroLegends: Angriffsknopf', () => {
  it('ohne Knopf greift der Pinguin nur an, was in Reichweite steht; mit gehaltenem Knopf läuft er hin', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -20;
    laufe(w, 1);
    expect(a.z).toBe(-30);
    expect(b.hp).toBe(b.maxHp);
    a.eingabe.angriff = true;
    laufe(w, 2);
    expect(a.z).toBeGreaterThan(-29);
    expect(b.hp).toBeLessThan(b.maxHp);
  });
});

describe('BroLegends: Laden', () => {
  it('Münzen gibt es von selbst, für Vasallen, Monster und Kills', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    expect(a.muenzen).toBe(LOHN.start);
    laufe(w, 10);
    expect(a.muenzen).toBeCloseTo(LOHN.start + 10 * LOHN.jeSekunde, 0);
    const v = w.vasallen.find((x) => x.team === 1)!;
    a.x = v.x;
    a.z = v.z - 2;
    const vorher = a.muenzen;
    schade(w, v, 99999, a.id);
    expect(a.muenzen - vorher).toBe(LOHN[v.typ]);
    const robbe = w.monster.find((m) => m.typ === 'robbe')!;
    schade(w, robbe, 99999, a.id);
    expect(a.muenzen - vorher).toBe(LOHN[v.typ] + LOHN.robbe);
    schade(w, b, 99999, a.id);
    expect(a.muenzen - vorher).toBe(LOHN[v.typ] + LOHN.robbe + LOHN.kill);
  });

  it('gekauft wird nur am Stützpunkt (oder liegend), nur mit genug Münzen, höchstens vier Stufen', () => {
    const w = neuFrei();
    const a = w.helden[0];
    a.muenzen = 100;
    expect(kaufe(w, a, WARE.klinge)).toBe(false);
    a.muenzen = 5000;
    a.x = 17;
    a.z = 0;
    expect(ladenOffen(a)).toBe(false);
    expect(kaufe(w, a, WARE.klinge)).toBe(false);
    a.tot = true;
    expect(kaufe(w, a, WARE.klinge)).toBe(true);
    a.tot = false;
    a.x = 0;
    a.z = -52;
    for (let i = 1; i < WAREN_STUFEN; i += 1) expect(kaufe(w, a, WARE.klinge)).toBe(true);
    expect(kaufe(w, a, WARE.klinge)).toBe(false);
    expect(a.muenzen).toBe(5000 - [0, 1, 2, 3].reduce((s, i) => s + warenPreis(i), 0));
  });

  it('jede Ware wirkt: Leben, Angriff, Panzer, Mantel, Tempo, Stab', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.muenzen = 99999;
    const leben = heldMaxHp(a);
    const angriff = heldSchaden(a);
    const tempo = heldTempo(a);
    for (let i = 0; i < WAREN.length; i += 1) expect(kaufe(w, a, i)).toBe(true);
    expect(heldMaxHp(a)).toBe(leben + WAREN[WARE.herz]!.jeStufe);
    expect(a.hp).toBe(a.maxHp);
    expect(heldSchaden(a)).toBe(angriff + WAREN[WARE.klinge]!.jeStufe);
    expect(heldTempo(a)).toBeCloseTo(tempo * 1.06, 5);
    let vorher = a.hp;
    schade(w, a, 100, -1, 'angriff');
    expect(vorher - a.hp).toBeCloseTo(100 - WAREN[WARE.panzer]!.jeStufe, 5);
    vorher = a.hp;
    schade(w, a, 100, -1, 'zauber');
    expect(vorher - a.hp).toBeCloseTo(100 - WAREN[WARE.mantel]!.jeStufe, 5);
    // Der Stab verstärkt die eigenen Fähigkeiten.
    a.stufe = 9;
    a.punkte = 1;
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -27;
    lerne(w, a, 0, 0);
    vorher = b.hp;
    wirke(w, a, 0, { x: b.x, z: b.z, id: -1 });
    expect(vorher - b.hp).toBeCloseTo(FAEHIGKEITEN.find((f) => f.id === 'zap')!.schaden[0] * 1.1, 5);
  });
});

describe('BroLegends: Bot gegen Bot', () => {
  it.each([3, 11, 42])('Saat %i endet mit einem Sieger, und beide steigen auf', (saat) => {
    const w = neu(saat);
    laufe(w, 25 * 60, true);
    expect(w.ausgang).not.toBe(null);
    expect(w.helden[0].stufe + w.helden[1].stufe).toBeGreaterThan(8);
    // Beide Bots kaufen ein.
    for (const h of w.helden) expect(h.waren.reduce((x, y) => x + y, 0)).toBeGreaterThan(2);
    // Die Runde soll kurz sein (Tom: 5–8 Minuten); zwei Bots dürfen etwas länger brauchen.
    expect(w.zeit).toBeLessThan(20 * 60);
  });
});
