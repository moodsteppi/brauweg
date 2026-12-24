import { describe, expect, it } from 'vitest';

import { BAU, BOT_AUSWEICHEN, botSchritt, neuerBot } from './bot';
import { ANGEBOTE, BONUS, ELEMENT_REIHE, type Element, HOECHSTENS, MISCHUNG, STUFEN, VORRAT, angebot, bonusText, elementVon, taschenElemente, vorratVon, vorschau, zaehle, zaehleHeld } from './elemente';
import { FAEHIGKEITEN, PLATZ_ULT, RANG_MAX, ULT_AB, wirkzeitWort } from './faehigkeiten';
import { AKTIV, GEGENSTAENDE, LOHN, MEISTER_MAX, PASSIV, TASCHE, VERKAUF_ANTEIL, durchlass, gegenstandNr, kaufPlan, meisterPlaetze } from './laden';
import { BUESCHE, HINDERNISSE, LAGER, TUERME, WEG, laneX, wegVon } from './karte';
import { rechneSicht } from './blick';
import { type Held, type Wellentyp, type Welt, BOT_ERTRAG, E, startOrt, EILE_FAKTOR, RUTSCH_DAUER, SCHWACH_FAKTOR, heldId, teamKills, WUND_FAKTOR, PINGUIN, abklingFaktor, abklingFuer, angreifbar, einheit, erzeugeWelt as erzeugeWeltEcht, heldMagieresistenz, heldMaxHp, heldReichweite, heldRuestung, heldSchaden, heldTakt, heldTempo, heldWerte, kaufe, ladenOffen, lerne, nutze, schade, schritt, spuleWirkzeit, verkaufe, waehle, wirkStand, wirke as wirkeEcht, wurfBereit, zustaende, WIRK } from './welt';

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

/** Wer von Hand versetzt wurde, wird erst nach dem nächsten Rechnen gesehen — hier vor jedem Wurf. Der Wurf beginnt nur: Die Wirkzeit läuft noch. */
const hebeAn: typeof wirkeEcht = (w, ...rest) => {
  rechneSicht(w);
  return wirkeEcht(w, ...rest);
};

/**
 * Werfen und die Wirkzeit gleich ablaufen lassen (seit dem 18.12.2026 wirkt nicht mehr alles sofort): für die
 * Proben, die nur messen, was eine Fähigkeit tut. Liefe hier die ganze Welt weiter, rechneten Grundangriffe und
 * Erholung in jede Zahl hinein. Dass die Wirkung wirklich erst nach der Wirkzeit kommt, prüft der Abschnitt
 * „Wirkzeit" unten — dort läuft die Welt Schritt für Schritt.
 */
const wirke: typeof wirkeEcht = (w, h, ...rest) => {
  const ok = hebeAn(w, h, ...rest);
  if (ok) spuleWirkzeit(w, h);
  return ok;
};

/** Die Welt so lange laufen lassen, bis der Pinguin ausgeholt hat (oder der Wurf abgebrochen ist). Gibt die Sekunden zurück. */
function warteAb(w: Welt, h: Held): number {
  const ab = w.zeit;
  for (let n = 0; h.wirkPlatz >= 0 && n < 120; n += 1) schritt(w, 1 / 30);
  return w.zeit - ab;
}

/**
 * Eine beliebige Fähigkeit aus dem Katalog auf einen Platz legen, gleich gelernt — am Draft vorbei. So lassen sich
 * auch die prüfen, die der Draft gerade nicht anbietet (Eiswand, Spiegeleis, Galopp …) — der Kern kann sie weiter.
 */
function gib(h: Held, platz: number, id: string, rang = 1): void {
  const kit = [...h.kit];
  kit[platz] = id;
  h.kit = kit;
  h.rang[platz] = rang;
}

function laufe(w: Welt, sekunden: number, mitBots = false): void {
  const bots = mitBots ? w.helden.map(() => neuerBot(w)) : [];
  const dt = 1 / 30;
  for (let t = 0; t < sekunden && !w.ausgang; t += dt) {
    bots.forEach((b, i) => botSchritt(w, w.helden[i]!, b, dt));
    schritt(w, dt);
  }
}

describe('BroLegends: Karte und Bauten', () => {
  it('hat acht Türme, vier je Team, und ist punktgleich: um die Mitte gedreht, liegt jeder Turm auf einem gegnerischen', () => {
    expect(TUERME).toHaveLength(8);
    // Die Karte ist seit dem 14.12.2026 nicht mehr an der Querachse gespiegelt, sondern um die Mitte gedreht: Lane 0
    // des einen Teams ist Lane 1 des anderen.
    for (const t of TUERME) expect(TUERME.some((u) => u.team !== t.team && u.x === -t.x && u.z === -t.z && u.lane === 1 - t.lane && u.stufe === t.stufe)).toBe(true);
    for (const t of TUERME) expect(Math.abs(t.x - laneX(t.lane, t.z))).toBeLessThan(0.5);
    for (const liste of [HINDERNISSE, BUESCHE]) for (const h of liste) expect(liste.some((g) => g.x === -h.x && g.z === -h.z && g.r === h.r)).toBe(true);
    for (const l of LAGER) expect(LAGER.some((m) => m.typ === l.typ && m.x === -l.x && m.z === -l.z)).toBe(true);
  });

  it('die Lanes laufen schräg, und jeder Weg ist gleich lang: kein Team und keine Lane im Vorteil', () => {
    const laenge = (weg: readonly { x: number; z: number }[]): number => weg.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - weg[i]!.x, p.z - weg[i]!.z), 0);
    const soll = laenge(wegVon(0, 0));
    for (const team of [0, 1] as const) for (const lane of [0, 1]) expect(laenge(wegVon(team, lane))).toBeCloseTo(soll, 6);
    // Keine Gerade: Jede Lane schwingt zwischen den Basen um mehrere Meter zur Seite.
    for (const weg of WEG) {
      const xs = weg.filter((p) => Math.abs(p.z) <= 36).map((p) => p.x);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(6);
    }
    // Und kein Fels ragt in den Belag (3,2 m zu jeder Seite der Lanemitte).
    for (const lane of [0, 1]) {
      for (let z = -40; z <= 40; z += 0.5) {
        const x = laneX(lane, z);
        for (const h of HINDERNISSE) expect(Math.hypot(h.x - x, h.z - z) - h.r).toBeGreaterThan(3);
      }
    }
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
    h.x = laneX(0, -4);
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
  it('vier leere Plätze; der erste Punkt auf einen Platz wählt im Draft, die Ult ab Stufe 5, ihre Ränge ab 7 und 9', () => {
    const w = neuFrei();
    const h = w.helden[0];
    expect(h.kit).toEqual(['', '', '', '']);
    expect(h.punkte).toBe(1);
    // Ein leerer Platz lässt sich nicht lernen, nur wählen — und nur, was im Angebot steht.
    expect(lerne(w, h, 0)).toBe(false);
    const q = angebot(w.saat, h.sitz, 0, h.kit);
    expect(q).toHaveLength(ANGEBOTE);
    expect(waehle(w, h, 0, VORRAT.eis[1][0]!)).toBe(false);
    expect(waehle(w, h, 0, 'gibtsnicht')).toBe(false);
    expect(waehle(w, h, PLATZ_ULT, angebot(w.saat, h.sitz, PLATZ_ULT, h.kit)[0]!)).toBe(false);
    expect(waehle(w, h, 4, q[0]!)).toBe(false);
    expect(waehle(w, h, 0, q[0]!)).toBe(true);
    expect(h.kit).toEqual([q[0], '', '', '']);
    expect(h.rang[0]).toBe(1);
    expect(h.punkte).toBe(0);
    // Gewählt ist gewählt, und ohne Punkt geht nichts.
    h.punkte = 1;
    expect(waehle(w, h, 0, q[1]!)).toBe(false);
    h.punkte = 0;
    expect(waehle(w, h, 1, angebot(w.saat, h.sitz, 1, h.kit)[0]!)).toBe(false);
    h.stufe = ULT_AB[0];
    h.punkte = 3;
    expect(waehle(w, h, PLATZ_ULT, angebot(w.saat, h.sitz, PLATZ_ULT, h.kit)[2]!)).toBe(true);
    // Der zweite Rang der Ult wartet auf Stufe 7.
    expect(lerne(w, h, PLATZ_ULT)).toBe(false);
    h.stufe = ULT_AB[1];
    expect(lerne(w, h, PLATZ_ULT)).toBe(true);
    expect(h.rang[PLATZ_ULT]).toBe(2);
    // Mehr als drei Ränge hat keine Fähigkeit.
    h.punkte = 5;
    expect(lerne(w, h, 0)).toBe(true);
    expect(lerne(w, h, 0)).toBe(true);
    expect(lerne(w, h, 0)).toBe(false);
    expect(h.rang[0]).toBe(RANG_MAX);
  });

  it.each(FAEHIGKEITEN.map((f) => f.id))('%s wirkt und klingt ab', (id) => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.stufe = 9;
    a.x = 22;
    a.z = -30;
    b.x = 22;
    // Nah genug für den Flossenhieb, der nur um den Pinguin herum trifft.
    b.z = -26.5;
    gib(a, 0, id);
    const f = FAEHIGKEITEN.find((x) => x.id === id)!;
    const vorher = b.hp;
    expect(wirke(w, a, 0, { x: b.x, z: b.z, id: b.id })).toBe(true);
    expect(a.abkling[0]).toBeGreaterThan(0);
    if (id === 'bambussnack') expect(a.schild).toBe(f.wert[0]);
    // Direkt danach geht nichts — auch das Eisloch sperrt kurz, bevor der Rücksprung frei ist.
    expect(wirke(w, a, 0, { x: b.x, z: b.z, id: b.id })).toBe(false);
    laufe(w, 1.5);
    // Bei diesen steht im Feld `schaden` eine Heilung oder ein Aufschlag, der erst beim nächsten Angriff fällt.
    const ohneSchaden = ['eisloch', 'spiegeleis', 'steinhaut', 'bambussnack'];
    if (f.schaden[0] > 0 && !ohneSchaden.includes(id)) expect(b.hp).toBeLessThan(vorher);
    if (id === 'spiegeleis' || id === 'steinhaut') expect(a.bann).toBeGreaterThan(0);
    if (id === 'rutscher') expect(a.rutschUhr).toBe(0);
    if (id === 'kaiser' || id === 'riesenpanda') expect(a.schild).toBeGreaterThan(0);
    if (id === 'eiswand') expect(w.mauern).toHaveLength(1);
    if (id === 'eisloch') expect(a.ankerUhr).toBeGreaterThan(0);
    if (id === 'galopp') expect(a.eile).toBeGreaterThan(0);
    if (id === 'treibsand') expect(w.felder.some((x) => x.art === 'strudel')).toBe(true);
    if (id === 'entzuenden') expect(b.brandUhr).toBeGreaterThan(0);
    if (id === 'flammensprung' || id === 'blitzsprung') expect(a.z).toBeGreaterThan(-29);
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
      gib(a, 0, 'zap');
      gib(a, 1, 'blitz');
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

  it('Kombo: Gefrorene nehmen vom Meteor mehr, Brennende vom Grundangriff', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.stufe = 9;
    a.punkte = 3;
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -25;
    gib(a, 1, 'frostschock');
    gib(a, 2, 'meteor');
    gib(a, 0, 'feuerfeld');
    // Genug Leben, um alle drei Fähigkeiten und die Grundangriffe dazwischen zu überstehen.
    b.maxHp = 5000;
    b.hp = 5000;
    wirke(w, a, 1, { x: b.x, z: b.z, id: b.id });
    expect(b.gefroren).toBeGreaterThan(b.betaeubt);
    const vor = b.hp;
    wirke(w, a, 2, { x: b.x, z: b.z, id: -1 });
    laufe(w, 1);
    expect(vor - b.hp).toBeGreaterThanOrEqual(Math.floor(300 * 1.35 * durchlass(PINGUIN.magieresistenz)));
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
      gib(a, 0, 'feuerfeld');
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
    gib(a, 1, 'eiswand');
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
    // Im Draft liegt das Eisloch auf dem dritten Platz (F).
    const platz = 2;
    expect(VORRAT.eis[platz]).toContain('eisloch');
    gib(a, platz, 'eisloch');
    expect(wirke(w, a, platz, { x: 22, z: -27, id: -1 })).toBe(true);
    expect(w.felder.some((f) => f.art === 'anker')).toBe(true);
    a.x = -15;
    a.z = -5;
    laufe(w, 1.2);
    expect(wirke(w, a, platz, { x: 99, z: 99, id: -1 })).toBe(true);
    expect(a.x).toBeCloseTo(22, 0);
    expect(a.z).toBeCloseTo(-27, 0);
    expect(w.felder.some((f) => f.art === 'anker')).toBe(false);
    // Jetzt erst läuft die volle Abklingzeit.
    expect(a.abkling[platz]).toBe(FAEHIGKEITEN.find((f) => f.id === 'eisloch')!.abkling[0]);
  });

  it('eine Fähigkeit auf eine Einheit braucht ein Ziel in Reichweite', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.stufe = 3;
    gib(a, 1, 'frostschock');
    b.x = 20;
    b.z = 40;
    expect(wirke(w, a, 1, { x: b.x, z: b.z, id: b.id })).toBe(false);
    expect(wirke(w, a, 0 + 1, { x: 0, z: 0, id: -1 })).toBe(false);
    expect(einheit(w, 999)).toBe(null);
  });
});

/** Einen Pinguin mit einer Fähigkeit auf Rang 1 ausstatten, den Gegner in Wurfweite davor. */
/** Zwei Pinguine am Kartenrand, drei Schritte auseinander; der erste hat diese Fähigkeit auf diesem Platz. */
function mit(id: string, platz = 0): { w: Welt; a: Held; b: Held; platz: number } {
  const w = neuFrei();
  const [a, b] = w.helden;
  a.stufe = 9;
  a.x = 22;
  a.z = -30;
  b.x = 22;
  b.z = -27;
  gib(a, platz, id);
  return { w, a, b, platz };
}

/** Die ersten `n` Fähigkeiten eines Elements auf die Plätze 0 bis n − 1, gelernt; das Leben folgt dem Tier-Bonus. */
function mitKit(h: Held, e: Element, n: number): void {
  for (let p = 0; p < n; p += 1) gib(h, p, VORRAT[e][p]![0]!);
  h.maxHp = heldMaxHp(h);
  h.hp = h.maxHp;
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
    gib(b, 0, 'schneeball');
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
    // Der Pinguin bringt 10 Rüstung mit: Von 100 kommen 100/110 an.
    const vorher = a.hp;
    schade(w, a, 100, b.id);
    expect(vorher - a.hp).toBeCloseTo(100 * durchlass(PINGUIN.ruestung), 5);
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(zustaende(b)).toContain('schwach');
    const dann = a.hp;
    schade(w, a, 100, b.id);
    expect(dann - a.hp).toBeCloseTo(100 * SCHWACH_FAKTOR * durchlass(PINGUIN.ruestung), 5);
  });

  it('der Donnerspeer lähmt und macht verwundbar; Vasallen überfliegt er', () => {
    const { w, a, b, platz } = mit('donnerspeer');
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
    expect(vorher - b.hp).toBeCloseTo(100 * WUND_FAKTOR * durchlass(PINGUIN.ruestung), 5);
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
    const spiegel = FAEHIGKEITEN.find((x) => x.id === 'spiegeleis')!;
    gib(b, 1, 'spiegeleis');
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
    expect(b.hp).toBeCloseTo(dann - 50 * durchlass(PINGUIN.ruestung), 5);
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

describe('BroLegends: Bauchrutscher', () => {
  it('schlittert schneller als er läuft, höchstens vier Sekunden, und steht auf Knopfdruck auf', () => {
    const { w, a, b, platz } = mit('rutscher');
    b.x = 20;
    b.z = 40;
    // Auf der Lane: Dort liegt kein Fels im Weg.
    a.x = laneX(1, a.z);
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
    a.x = laneX(1, -2);
    a.z = -2;
    b.x = laneX(1, 3);
    b.z = 3;
    const vorher = b.hp;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    // Bis zum Aufprall — danach schießen Turm und Pinguin weiter, das soll hier nicht mitzählen.
    for (let i = 0; i < 60 && a.rutschUhr > 0; i += 1) schritt(w, 1 / 30);
    expect(vorher - b.hp).toBeCloseTo(FAEHIGKEITEN.find((f) => f.id === 'rutscher')!.schaden[0] * durchlass(PINGUIN.magieresistenz), 0);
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
    gib(a, 0, 'zap');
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

  // Eigenes Zeitlimit: ganze Partie mit vier Bots, 2 bis 3 s Rechenzeit, unter Last über 5 s. Bei 25 min Spielzeit ist Schluss.
  it.each([3, 11])('vier Bots, Saat %i: endet mit einem Siegerteam, schneller als das Duell', (saat) => {
    const w = erzeugeWelt(saat, ['Anna', 'Bert', 'Cleo', 'Dirk'].map((name) => ({ name, figur: 'basis', bot: true })));
    laufe(w, 25 * 60, true);
    expect(w.ausgang).not.toBe(null);
    expect(w.zeit).toBeLessThan(20 * 60);
  }, 30_000);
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
    // Die Münzen von selbst kommen in Bruchteilen: Der Kontostand ist keine glatte Zahl.
    expect(a.muenzen - vorher).toBeCloseTo(LOHN[v.typ as Wellentyp], 5);
    const robbe = w.monster.find((m) => m.typ === 'robbe')!;
    schade(w, robbe, 99999, a.id);
    expect(a.muenzen - vorher).toBeCloseTo(LOHN[v.typ as Wellentyp] + LOHN.robbe, 5);
    schade(w, b, 99999, a.id);
    expect(a.muenzen - vorher).toBeCloseTo(LOHN[v.typ as Wellentyp] + LOHN.robbe + LOHN.kill, 5);
  });

  it('zählt für die Übersicht: Vasallen, leer geräumte Lager, Drachen und verdiente Münzen ohne den Sold', () => {
    const w = neuFrei();
    const [a] = w.helden;
    laufe(w, 10);
    // Der Sold je Sekunde zählt nicht als verdient.
    expect(a.verdient).toBe(0);
    const v = w.vasallen.find((x) => x.team === 1)!;
    a.x = v.x;
    a.z = v.z - 2;
    schade(w, v, 99999, a.id);
    expect(a.vasallen).toBe(1);
    expect(a.verdient).toBeCloseTo(LOHN[v.typ as Wellentyp], 5);
    // Ein Lager zählt erst, wenn alle seine Monster liegen.
    const robbe = w.monster.find((m) => m.typ === 'robbe')!;
    const lager = w.monster.filter((m) => m.lager === robbe.lager);
    for (const m of lager.slice(0, -1)) schade(w, m, 99999, a.id);
    expect(a.lager).toBe(0);
    schade(w, lager[lager.length - 1]!, 99999, a.id);
    expect(a.lager).toBe(1);
    // Der Drache kommt erst später: hier gleich wecken.
    const drache = w.monster.find((m) => m.typ === 'drache')!;
    drache.tot = false;
    drache.hp = drache.maxHp;
    schade(w, drache, 99999, a.id);
    expect(a.drachen).toBe(1);
    expect(a.lager).toBe(1);
  });

  it('gekauft wird nur am Stützpunkt (oder liegend), nur mit genug Münzen, und die Tasche fasst sechs', () => {
    const w = neuFrei();
    const a = w.helden[0];
    const buch = gegenstandNr('zauberbuch');
    const preis = GEGENSTAENDE[buch]!.preis;
    a.muenzen = preis - 1;
    expect(kaufe(w, a, buch)).toBe(false);
    a.muenzen = 5000;
    a.x = 17;
    a.z = 0;
    expect(ladenOffen(a)).toBe(false);
    expect(kaufe(w, a, buch)).toBe(false);
    a.tot = true;
    expect(kaufe(w, a, buch)).toBe(true);
    a.tot = false;
    a.x = 0;
    a.z = -52;
    for (let i = 1; i < TASCHE; i += 1) expect(kaufe(w, a, buch)).toBe(true);
    expect(kaufe(w, a, buch)).toBe(false);
    expect(kaufe(w, a, 999)).toBe(false);
    expect(a.muenzen).toBe(5000 - TASCHE * preis);
    // Auch mit voller Tasche lässt sich bauen: Drei Zauberbücher machen Platz für den Glutfolianten.
    const folio = gegenstandNr('glutfoliant');
    expect(kaufe(w, a, folio)).toBe(true);
    expect(a.muenzen).toBe(5000 - TASCHE * preis - (GEGENSTAENDE[folio]!.preis - 3 * preis));
    expect(a.tasche.filter((nr) => nr === buch)).toHaveLength(TASCHE - 3);
    expect(a.tasche).toContain(folio);
  });

  it('gebaut wird aus Grundteilen: Was schon in der Tasche liegt, zählt zum Preis und geht im Gegenstand auf', () => {
    const w = neuFrei();
    const a = w.helden[0];
    a.muenzen = 2000;
    const panzer = gegenstandNr('engel');
    const herz = gegenstandNr('lebenskristall');
    const wams = gegenstandNr('runenmantel');
    const voll = GEGENSTAENDE[panzer]!.preis;
    expect(GEGENSTAENDE[panzer]!.aus).toEqual(['lebenskristall', 'runenmantel']);
    expect(kaufPlan(a.tasche, panzer)!.preis).toBe(voll);
    expect(kaufe(w, a, herz)).toBe(true);
    expect(kaufPlan(a.tasche, panzer)!.preis).toBe(voll - GEGENSTAENDE[herz]!.preis);
    expect(kaufe(w, a, wams)).toBe(true);
    const rest = voll - GEGENSTAENDE[herz]!.preis - GEGENSTAENDE[wams]!.preis;
    expect(kaufPlan(a.tasche, panzer)).toMatchObject({ preis: rest, platz: true });
    // Zu wenig für den Rest: Die Teile bleiben liegen.
    a.muenzen = rest - 1;
    expect(kaufe(w, a, panzer)).toBe(false);
    expect(a.tasche.filter((nr) => nr >= 0)).toHaveLength(2);
    a.muenzen = rest;
    expect(kaufe(w, a, panzer)).toBe(true);
    expect(a.muenzen).toBe(0);
    expect(a.tasche.filter((nr) => nr >= 0)).toEqual([panzer]);
    expect(heldWerte(a)).toMatchObject({ leben: 300, magieresistenz: 35 });
    // Verkaufen bringt 60 % zurück und nimmt die Werte wieder weg.
    expect(verkaufe(w, a, a.tasche.indexOf(panzer))).toBe(true);
    expect(a.muenzen).toBe(Math.floor(voll * VERKAUF_ANTEIL));
    expect(heldWerte(a)).toMatchObject({ leben: 0, magieresistenz: 0 });
    expect(verkaufe(w, a, 0)).toBe(false);
  });

  it('jeder fertige Gegenstand kostet mehr als seine Teile, und alle Teile gibt es einzeln', () => {
    for (const g of GEGENSTAENDE) {
      const teile = g.aus.map((id) => GEGENSTAENDE[gegenstandNr(id)]);
      expect(teile.every(Boolean)).toBe(true);
      if (teile.length > 0) expect(g.preis).toBeGreaterThan(teile.reduce((s, t) => s + t!.preis, 0));
    }
    // Jedes Element hat für die Bots eine Kaufreihenfolge aus Meisterstücken.
    for (const e of ELEMENT_REIHE) for (const id of BAU[e]) expect(GEGENSTAENDE[gegenstandNr(id)]?.aus.length, id).toBeGreaterThan(0);
    // Toms zwei (14.12.2026): Riesenmorgenstern aus drei Schwertern und einem Morgenstern, Engel aus Leben und Magieresistenz.
    expect(GEGENSTAENDE[gegenstandNr('riesenmorgenstern')]!.aus).toEqual(['schwert', 'schwert', 'schwert', 'morgenstern']);
    expect(GEGENSTAENDE[gegenstandNr('engel')]!.werte).toEqual({ leben: expect.any(Number), magieresistenz: expect.any(Number) });
    // Jede Wirkung gehört zu genau einem Meisterstück.
    const passive = GEGENSTAENDE.flatMap((g) => (g.passiv ? [g.passiv.art] : []));
    expect(new Set(passive).size).toBe(passive.length);
    expect([...passive].sort()).toEqual(Object.keys(PASSIV).sort());
  });

  it('jeder Wert wirkt: Leben, Angriff, Rüstung, Magieresistenz, Zauberstärke, Tempo, Fähigkeits- und Angriffstempo', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.muenzen = 99999;
    const leben = heldMaxHp(a);
    const angriff = heldSchaden(a);
    const tempo = heldTempo(a);
    const takt = heldTakt(a);
    for (const id of ['lebenskristall', 'schwert', 'kettenhemd', 'runenmantel', 'zauberbuch', 'windstiefel']) expect(kaufe(w, a, gegenstandNr(id))).toBe(true);
    expect(heldMaxHp(a)).toBe(leben + 150);
    expect(a.hp).toBe(a.maxHp);
    expect(heldSchaden(a)).toBe(angriff + 12);
    expect(heldTempo(a)).toBeCloseTo(tempo * 1.05, 5);
    // Rüstung dämpft Angriffe, Magieresistenz Fähigkeiten — der Pinguin bringt von beidem schon 10 mit.
    expect(heldRuestung(a)).toBe(PINGUIN.ruestung + 15);
    expect(heldMagieresistenz(a)).toBe(PINGUIN.magieresistenz + 15);
    let vorher = a.hp;
    schade(w, a, 100, -1, 'angriff');
    expect(vorher - a.hp).toBeCloseTo(100 * durchlass(25), 5);
    vorher = a.hp;
    schade(w, a, 100, -1, 'zauber');
    expect(vorher - a.hp).toBeCloseTo(100 * durchlass(25), 5);
    expect(durchlass(100)).toBe(0.5);
    // Die Tasche ist voll: zwei Teile verkaufen, dann Sanduhr und Kampfhandschuh.
    expect(verkaufe(w, a, 0)).toBe(true);
    expect(verkaufe(w, a, 1)).toBe(true);
    expect(kaufe(w, a, gegenstandNr('sanduhr'))).toBe(true);
    expect(kaufe(w, a, gegenstandNr('kampfhandschuh'))).toBe(true);
    expect(heldTakt(a)).toBeCloseTo(takt / 1.15, 5);
    expect(abklingFaktor(a)).toBeCloseTo(100 / 110, 5);
    // Das Zauberbuch verstärkt die eigenen Fähigkeiten (1 % je Punkt), die Sanduhr kürzt ihre Abklingzeit.
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -27;
    gib(a, 0, 'zap');
    const zap = FAEHIGKEITEN.find((f) => f.id === 'zap')!;
    vorher = b.hp;
    wirke(w, a, 0, { x: b.x, z: b.z, id: -1 });
    const buch = GEGENSTAENDE[gegenstandNr('zauberbuch')]!.werte.zauberstaerke!;
    expect(vorher - b.hp).toBeCloseTo(zap.schaden[0] * (1 + buch / 100) * durchlass(PINGUIN.magieresistenz), 5);
    expect(a.abkling[0]).toBeCloseTo((zap.abkling[0] * 100) / 110, 5);
  });

  it('Lebensraub heilt beim Grundangriff', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.muenzen = 5000;
    expect(kaufe(w, a, gegenstandNr('wildherz'))).toBe(true);
    a.x = 22;
    a.z = -30;
    b.x = 22;
    b.z = -27;
    b.maxHp = 5000;
    b.hp = 5000;
    // Betäubt, damit er nicht zurückschießt.
    b.betaeubt = 10;
    a.hp = 200;
    a.eingabe.angriff = true;
    a.eingabe.zielId = b.id;
    const ohne = neuFrei();
    ohne.helden[0].x = 22;
    ohne.helden[0].z = -30;
    ohne.helden[0].hp = 200;
    // Bis der erste Schneeball getroffen hat. Die zweite Welt läuft mit: So fällt die Erholung von selbst heraus.
    for (let i = 0; i < 90 && b.hp === 5000; i += 1) {
      schritt(w, 1 / 30);
      schritt(ohne, 1 / 30);
    }
    expect(b.hp).toBeLessThan(5000);
    expect(a.hp - ohne.helden[0].hp).toBeCloseTo((5000 - b.hp) * 0.1, 0);
  });
});

describe('BroLegends: Draft', () => {
  it('fünf Elemente, je Platz eine oder mehr Fähigkeiten — keine doppelt, die Ult auf R', () => {
    const alle = ELEMENT_REIHE.flatMap(vorratVon);
    expect(alle.length).toBeGreaterThanOrEqual(30);
    expect(new Set(alle).size).toBe(alle.length);
    for (const e of ELEMENT_REIHE) {
      expect(VORRAT[e]).toHaveLength(4);
      for (const liste of VORRAT[e]) expect(liste.length).toBeGreaterThan(0);
      for (const id of vorratVon(e)) {
        expect(FAEHIGKEITEN.some((f) => f.id === id), id).toBe(true);
        expect(elementVon(id)).toBe(e);
      }
    }
    // Tom, 14.12.2026: Blitz bekommt den Teleport-Zap; später Haken, Strudel und etwas wie Ignite.
    expect(VORRAT.blitz[2]).toContain('blitzsprung');
    expect(VORRAT.feuer[1]).toContain('entzuenden');
    expect(VORRAT.erde[0]).toContain('haken');
    expect(VORRAT.blitz[PLATZ_ULT]).toContain('wirbelsturm');
    // Die Ults klingen lange ab, die kleinen Fähigkeiten nicht.
    for (const e of ELEMENT_REIHE) {
      for (const id of VORRAT[e][PLATZ_ULT]!) expect(FAEHIGKEITEN.find((f) => f.id === id)!.abkling[0], id).toBeGreaterThanOrEqual(40);
      for (const p of [0, 1, 2]) for (const id of VORRAT[e][p]!) expect(FAEHIGKEITEN.find((f) => f.id === id)!.abkling[0], id).toBeLessThan(25);
    }
  });

  it('das Angebot: drei Fähigkeiten aus drei Elementen, für den Platz, auf jedem Gerät gleich', () => {
    const leer = ['', '', '', ''];
    const gesehen = new Set<string>();
    const ids = new Set<string>();
    for (let saat = 1; saat < 300; saat += 1) {
      for (const platz of [0, 1, 2, 3]) {
        const q = angebot(saat, saat % 4, platz, leer);
        expect(angebot(saat, saat % 4, platz, leer)).toEqual(q);
        expect(new Set(q.map(elementVon)).size).toBe(ANGEBOTE);
        for (const id of q) {
          expect(VORRAT[elementVon(id)!][platz]).toContain(id);
          ids.add(id);
        }
        if (platz === 0) gesehen.add(q.map(elementVon).sort().join());
      }
    }
    // Es kommt nicht immer dasselbe: Aus sechs Elementen gibt es zwanzig Dreier, und jede Fähigkeit kommt dran.
    expect(gesehen.size).toBe(20);
    expect(ids.size).toBe(ELEMENT_REIHE.flatMap(vorratVon).length);
  });

  it('das eigene Element kommt oft, aber nicht immer — und manchmal gibt es nur Neues', () => {
    const runden = 600;
    let feuer = 0;
    let nurNeu = 0;
    let neuBeiDrei = 0;
    for (let saat = 1; saat <= runden; saat += 1) {
      const q = angebot(saat, 1, 2, ['feuerball', 'feuerfeld', '', '']).map(elementVon);
      if (q.includes('feuer')) feuer += 1;
      else nurNeu += 1;
      // Hat er schon drei Elemente, sind im „nur Neues"-Fall beide übrigen dabei.
      const d = angebot(saat, 0, 3, ['zap', 'flossenhieb', 'felsspalt', '']).map(elementVon);
      if (d.includes('eis') && d.includes('feuer')) neuBeiDrei += 1;
    }
    // Erwartet: sicher dabei (50 %) plus zufällig dabei (25 % × 3/5) = 65 %.
    const erwartet = MISCHUNG.eigenes + (1 - MISCHUNG.eigenes - MISCHUNG.nurNeu) * 0.6;
    expect(feuer / runden).toBeGreaterThan(erwartet - 0.08);
    expect(feuer / runden).toBeLessThan(erwartet + 0.08);
    expect(nurNeu / runden).toBeGreaterThan(0.2);
    expect(neuBeiDrei).toBeGreaterThan(runden * 0.2);
  });
});

describe('BroLegends: Elemente', () => {
  it('Eis ab 2 unterkühlt: Fähigkeitstreffer machen langsamer — mit 1 Eis noch nicht', () => {
    for (const [n, kalt] of [
      [1, 0],
      [2, BONUS.eis.kalt[2]],
      [4, BONUS.eis.kalt[4]],
    ] as const) {
      const { w, a, b } = mit('frostschock', 1);
      if (n > 1) mitKit(a, 'eis', n);
      expect(wirke(w, a, 1, { x: b.x, z: b.z, id: b.id })).toBe(true);
      expect(b.kalt).toBe(kalt);
    }
  });

  it('Eis ab 3: Frosthand — nach einer Fähigkeit friert die nächste Auto-Attacke ein', () => {
    for (const n of [2, 3]) {
      const { w, a, b } = mit('schneeball');
      mitKit(a, 'eis', n);
      expect(wirke(w, a, 0, { x: b.x, z: b.z, id: -1 })).toBe(true);
      expect(a.frostUhr > 0).toBe(n >= 3);
      if (n < 3) continue;
      // Der Schneeball verlangsamt nur; das Einfrieren kommt vom ersten Schlag danach.
      a.eingabe.angriff = true;
      a.eingabe.zielId = b.id;
      for (let i = 0; i < 120 && a.frostUhr > 0; i += 1) schritt(w, 1 / 30);
      expect(a.frostUhr).toBe(0);
      expect(b.betaeubt).toBeGreaterThan(0);
      expect(b.gefroren).toBeGreaterThan(0);
    }
  });

  it('Feuer ab 2: mehr Fähigkeitsschaden und Magieresistenz; ab 3 brennt jeder Treffer 5 s nach', () => {
    const treffer = (n: number): { schaden: number; b: Held; w: Welt; a: Held } => {
      const { w, a, b } = mit('feuerball');
      mitKit(a, 'feuer', n);
      b.betaeubt = 10;
      expect(wirke(w, a, 0, { x: b.x, z: b.z, id: -1 })).toBe(true);
      for (let i = 0; i < 60 && b.hp === b.maxHp; i += 1) schritt(w, 1 / 30);
      return { schaden: b.maxHp - b.hp, b, w, a };
    };
    const eins = treffer(1);
    const zwei = treffer(2);
    expect(eins.schaden).toBeGreaterThan(0);
    expect(zwei.schaden / eins.schaden).toBeCloseTo(1 + BONUS.feuer.schaden[2] / 100, 2);
    expect(heldMagieresistenz(zwei.a)).toBe(PINGUIN.magieresistenz + BONUS.feuer.magieresistenz[2]);
    expect(zwei.b.brandUhr).toBe(0);
    const drei = treffer(3);
    expect(drei.b.brandUhr).toBeGreaterThan(BONUS.feuer.brandDauer - 0.5);
    expect(drei.b.brand).toBeGreaterThan(0);
    expect(zustaende(drei.b)).toContain('brennt');
    laufe(drei.w, BONUS.feuer.brandDauer + 0.5);
    expect(drei.b.brandUhr).toBe(0);
  });

  it('Blitz ab 2: schneller; bei 4 zappt jede Auto-Attacke und betäubt kurz', () => {
    const { w, a, b } = mit('zap');
    mitKit(a, 'blitz', 2);
    expect(heldTempo(a) / heldTempo(b)).toBeCloseTo(1 + BONUS.blitz.tempo[2] / 100, 5);
    mitKit(a, 'blitz', 4);
    expect(heldTempo(a) / heldTempo(b)).toBeCloseTo(1 + BONUS.blitz.tempo[4] / 100, 5);
    a.eingabe.angriff = true;
    a.eingabe.zielId = b.id;
    for (let i = 0; i < 90 && b.hp === b.maxHp; i += 1) schritt(w, 1 / 30);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(b.betaeubt).toBeGreaterThan(0);
  });

  it('Tier ab 2: mehr Leben; ab 3 Lebensraub; bei 4 gibt der Urinstinkt unter 35 % Leben einen Schild', () => {
    const { w, a } = mit('kopfnuss');
    mitKit(a, 'tier', 2);
    expect(a.maxHp).toBe(Math.round(heldMaxHp({ ...a, kit: ['', '', '', ''] }) * (1 + BONUS.tier.leben[2] / 100)));
    mitKit(a, 'tier', 3);
    expect(heldWerte(a).lebensraub).toBe(BONUS.tier.lebensraub[3]);
    mitKit(a, 'tier', 4);
    expect(a.schild).toBe(0);
    schade(w, a, a.maxHp * 0.8, -1, 'magie');
    expect(a.hp).toBeLessThan(a.maxHp * BONUS.tier.schwelle);
    expect(a.schild).toBeCloseTo(a.maxHp * BONUS.tier.schild, 5);
    // Nicht gleich noch einmal.
    a.schild = 0;
    schade(w, a, 10, -1, 'magie');
    expect(a.schild).toBe(0);
  });

  it('Erde ab 2: Rüstung und Magieresistenz; ab 3 gibt jede gewirkte Fähigkeit Felshaut', () => {
    const { w, a } = mit('felsspalt');
    mitKit(a, 'erde', 2);
    expect(heldRuestung(a)).toBe(PINGUIN.ruestung + BONUS.erde.ruestung[2]);
    expect(heldMagieresistenz(a)).toBe(PINGUIN.magieresistenz + BONUS.erde.magieresistenz[2]);
    mitKit(a, 'erde', 3);
    expect(wirke(w, a, 2, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(a.schild).toBeCloseTo((a.maxHp * BONUS.erde.felshaut[3]) / 100, 5);
  });
});

describe('BroLegends: Meisterstücke', () => {
  it('Riesenmorgenstern: Jede Auto-Attacke trifft auch, wer neben dem Ziel steht', () => {
    const lauf = (mitStern: boolean): { b: number; d: number } => {
      const w = erzeugeWelt(7, ['Anna', 'Bert', 'Cleo', 'Dirk'].map((name) => ({ name, figur: 'basis', bot: false })));
      for (const t of w.tuerme) t.tot = true;
      const [a, b, , d] = w.helden as [Held, Held, Held, Held];
      if (mitStern) a.tasche = [gegenstandNr('riesenmorgenstern'), -1, -1, -1, -1, -1];
      a.x = 22;
      a.z = -30;
      b.x = 22;
      b.z = -26;
      d.x = 23.5;
      d.z = -25;
      b.betaeubt = d.betaeubt = 10;
      a.eingabe.angriff = true;
      a.eingabe.zielId = b.id;
      for (let i = 0; i < 90 && b.hp === b.maxHp; i += 1) schritt(w, 1 / 30);
      return { b: b.maxHp - b.hp, d: d.maxHp - d.hp };
    };
    expect(lauf(false).d).toBe(0);
    const mit = lauf(true);
    expect(mit.b).toBeGreaterThan(0);
    expect(mit.d / mit.b).toBeCloseTo(PASSIV.flaechenschlag.anteil, 2);
  });

  it('Engel des Lebens: Wer fällt, hat 3 s, um ihn zu rufen — dann steht er mit 40 % auf, danach 180 s Pause', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.tasche = [gegenstandNr('engel'), -1, -1, -1, -1, -1];
    gib(a, 0, 'zap');
    schade(w, a, 99999, b.id, 'zauber');
    expect(a.tot).toBe(false);
    expect(a.engelUhr).toBe(PASSIV.zweitesLeben.dauer);
    expect(PASSIV.zweitesLeben.dauer).toBe(3);
    expect(b.kills).toBe(0);
    // Im Liegen geht nichts, und niemand kann ihm etwas tun.
    expect(wurfBereit(a, 0)).toBe(false);
    schade(w, a, 99999, b.id, 'angriff');
    expect(a.tot).toBe(false);
    laufe(w, 1);
    expect(nutze(w, a, 0)).toBe(true);
    expect(a.engelUhr).toBe(0);
    expect(a.hp).toBeCloseTo(a.maxHp * PASSIV.zweitesLeben.leben, 0);
    expect(a.engelAbkling).toBe(PASSIV.zweitesLeben.abkling);
    expect(wurfBereit(a, 0)).toBe(true);
    // Solange er abklingt, rettet er nicht.
    schade(w, a, 99999, b.id, 'zauber');
    expect(a.tot).toBe(true);
    expect(b.kills).toBe(1);
  });

  it('Engel des Lebens: Wer das Fenster verpasst, stirbt — der Kill zählt für den, der ihn gefällt hat, der Engel bleibt geladen', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.tasche = [gegenstandNr('engel'), -1, -1, -1, -1, -1];
    // Ohne tödlichen Treffer lässt er sich nicht rufen.
    expect(nutze(w, a, 0)).toBe(false);
    schade(w, a, 99999, b.id, 'angriff');
    expect(a.engelUhr).toBeGreaterThan(0);
    laufe(w, PASSIV.zweitesLeben.dauer + 0.2);
    expect(a.tot).toBe(true);
    expect(a.engelUhr).toBe(0);
    expect(b.kills).toBe(1);
    expect(a.engelAbkling).toBe(0);
  });

  it('Felsenpanzer gibt Grundangriffe zurück, Sternenmantel kürzt die Ult', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    b.tasche = [gegenstandNr('felsenpanzer'), -1, -1, -1, -1, -1];
    schade(w, b, 100, a.id, 'zauber');
    expect(a.hp).toBe(a.maxHp);
    schade(w, b, 100, a.id, 'angriff');
    expect(a.hp).toBeLessThan(a.maxHp);
    a.tasche = [gegenstandNr('sternenmantel'), -1, -1, -1, -1, -1];
    const faktor = 100 / (100 + heldWerte(a).faehigkeitstempo);
    expect(abklingFuer(a, 0, 10)).toBeCloseTo(10 * faktor, 5);
    expect(abklingFuer(a, PLATZ_ULT, 50)).toBeCloseTo(50 * faktor * PASSIV.ultTempo.faktor, 5);
  });
});

describe('BroLegends: Meisterstücke mit Element (Tom, 14.12.2026)', () => {
  const nr = (id: string): number => gegenstandNr(id);

  it('ein Meisterstück mit Element zählt wie eine Fähigkeit — je Element eins', () => {
    const kit = ['schneeball', 'frostschock', '', ''];
    expect(zaehle(kit).eis).toBe(2);
    expect(zaehle(kit, [nr('frostzepter'), -1, -1, -1, -1, -1]).eis).toBe(3);
    // Zwei Frostzepter sind nicht zwei Eis.
    expect(zaehle(kit, [nr('frostzepter'), nr('frostzepter'), -1, -1, -1, -1]).eis).toBe(3);
    // Grundteile und Meisterstücke ohne Element zählen nicht.
    expect(zaehle(kit, [nr('zauberbuch'), nr('engel'), -1, -1, -1, -1]).eis).toBe(2);
    // Vier Fähigkeiten und das Meisterstück sind fünf (seit dem 19.12.2026 ist bei vier nicht mehr Schluss).
    expect(zaehle(['schneeball', 'frostschock', 'eisloch', 'lawine'], [nr('frostzepter')]).eis).toBe(5);
    // Ein zweites Element nebenbei.
    const z = zaehle(['felsspalt', '', '', ''], [nr('felsenpanzer'), nr('wildherz')]);
    expect([z.erde, z.tier]).toEqual([2, 1]);
    expect(taschenElemente([nr('wildherz'), nr('frostzepter'), nr('wildherz')])).toEqual(['tier', 'eis']);
  });

  it('die Draft-Vorschau zählt das Meisterstück mit', () => {
    const v = vorschau(['schneeball', '', '', ''], 1, 'frostschock', [nr('frostzepter')]);
    expect(v).toMatchObject({ element: 'eis', vorher: 2, nachher: 3 });
  });

  it('mit dem Frostzepter wird aus 2 Eis die Frosthand — verkauft ist sie wieder weg', () => {
    const { w, a, b } = mit('schneeball');
    mitKit(a, 'eis', 2);
    expect(wirke(w, a, 0, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(a.frostUhr).toBe(0);
    a.abkling[0] = 0;
    a.tasche[0] = nr('frostzepter');
    expect(wirke(w, a, 0, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(a.frostUhr).toBeGreaterThan(0);
    // Verkaufen geht nur am Stützpunkt.
    const start = startOrt(a.sitz);
    a.x = start.x;
    a.z = start.z;
    expect(verkaufe(w, a, 0)).toBe(true);
    expect(zaehle(a.kit, a.tasche).eis).toBe(2);
  });

  it('der Felsenpanzer hebt mit einer Erde-Fähigkeit auf Erde 2: mehr Rüstung als seine eigene', () => {
    const { a } = mit('felsspalt');
    const ohne = heldRuestung(a);
    a.tasche[0] = nr('felsenpanzer');
    const panzer = GEGENSTAENDE[nr('felsenpanzer')]!.werte.ruestung!;
    expect(heldRuestung(a)).toBe(ohne + panzer + BONUS.erde.ruestung[2]!);
  });
});

describe('BroLegends: mehr als vier eines Elements (Tom, 19.12.2026)', () => {
  const nr = (id: string): number => gegenstandNr(id);
  /** Das Meisterstück jedes Elements. */
  const STUECK: Record<Element, string> = { eis: 'frostzepter', feuer: 'glutfoliant', blitz: 'donnerklinge', tier: 'wildherz', erde: 'felsenpanzer', dunkel: 'ring' };

  /** Vier Fähigkeiten und der Auto-Angriff eines Elements sind fünf, mit dem Meisterstück sechs. */
  function mitElement(h: Held, e: Element, n: 5 | 6): void {
    mitKit(h, e, 4);
    h.auto = e;
    h.tasche[0] = n === 6 ? nr(STUECK[e]) : -1;
    h.maxHp = heldMaxHp(h);
    h.hp = h.maxHp;
  }

  it('gezählt wird bis sechs: vier Fähigkeiten, der Auto-Angriff und ein Meisterstück', () => {
    expect(HOECHSTENS).toBe(6);
    expect([...STUFEN]).toEqual([2, 3, 4, 5, 6]);
    const kit = ['schneeball', 'frostschock', 'eisloch', 'lawine'];
    expect(zaehle(kit).eis).toBe(4);
    expect(zaehle(kit, [], 'eis').eis).toBe(5);
    expect(zaehle(kit, [nr('frostzepter')], 'eis').eis).toBe(6);
    // Mehr als sechs gibt es nicht — auch nicht mit zwei Zeptern.
    expect(zaehle(kit, [nr('frostzepter'), nr('frostzepter')], 'eis').eis).toBe(6);
    // Der Auto-Angriff eines anderen Elements zählt dort.
    const z = zaehle(kit, [], 'erde');
    expect([z.eis, z.erde]).toEqual([4, 1]);
  });

  it('jeder Pinguin kommt wirklich auf fünf und sechs — für jedes Element, an einer Stelle gezählt', () => {
    for (const e of ELEMENT_REIHE) {
      const { a } = mit(VORRAT[e][0]![0]!);
      mitElement(a, e, 5);
      expect(zaehleHeld(a)[e], e).toBe(5);
      mitElement(a, e, 6);
      expect(zaehleHeld(a)[e], e).toBe(6);
      // Und der Kern rechnet mit derselben Zahl: Die Draft-Vorschau und die Werte folgen ihr.
      expect(vorschau(['', ...a.kit.slice(1)], 0, a.kit[0]!, a.tasche, a.auto), e).toMatchObject({ element: e, vorher: 5, nachher: 6 });
    }
  });

  it('jede Stufe steht in den Zahlen und im Text: Die Tabellen reichen bis sechs und fallen nie', () => {
    for (const e of ELEMENT_REIHE) {
      for (const [name, reihe] of Object.entries(BONUS[e])) {
        if (!Array.isArray(reihe)) continue;
        expect(reihe.length, `${e}.${name}`).toBe(HOECHSTENS + 1);
        for (let i = 1; i < reihe.length; i += 1) expect(reihe[i]!, `${e}.${name}[${i}]`).toBeGreaterThanOrEqual(reihe[i - 1]!);
      }
      const texte = STUFEN.map((n) => bonusText(e, n));
      for (const t of texte) expect(t, e).not.toBe('');
      // Jede Stufe sagt etwas anderes als die davor, und mehr als sechs gibt es nicht.
      expect(new Set(texte).size, e).toBe(STUFEN.length);
      expect(bonusText(e, 9), e).toBe(bonusText(e, HOECHSTENS));
    }
  });

  it('Stufe 5 ist ein Schritt in den Zahlen: Erde 5 und 6 geben mehr Rüstung als Erde 4', () => {
    const { a } = mit('felsspalt');
    mitKit(a, 'erde', 4);
    expect(heldRuestung(a)).toBe(PINGUIN.ruestung + BONUS.erde.ruestung[4]);
    mitElement(a, 'erde', 5);
    expect(heldRuestung(a)).toBe(PINGUIN.ruestung + BONUS.erde.ruestung[5]);
    expect(heldMagieresistenz(a)).toBe(PINGUIN.magieresistenz + BONUS.erde.magieresistenz[5]);
    mitElement(a, 'erde', 6);
    expect(heldRuestung(a)).toBe(PINGUIN.ruestung + BONUS.erde.ruestung[6] + GEGENSTAENDE[nr('felsenpanzer')]!.werte.ruestung!);
    expect(BONUS.erde.ruestung[5]).toBeGreaterThan(BONUS.erde.ruestung[4]);
  });

  it('Eis 6, Eiszeit: Wen die Frosthand einfriert, der ist verwundbar — bei fünf noch nicht', () => {
    for (const n of [5, 6] as const) {
      const { w, a, b } = mit('schneeball');
      mitElement(a, 'eis', n);
      expect(wirke(w, a, 0, { x: b.x, z: b.z, id: -1 })).toBe(true);
      a.eingabe.angriff = true;
      a.eingabe.zielId = b.id;
      for (let i = 0; i < 120 && a.frostUhr > 0; i += 1) schritt(w, 1 / 30);
      expect(b.gefroren).toBeGreaterThan(0);
      expect(b.wund > 0).toBe(n === 6);
    }
  });

  it('Feuer 6, Feuersbrunst: Das Nachbrennen ist stärker als bei fünf', () => {
    const anteil = (n: 5 | 6): number => {
      const { w, a, b } = mit('feuerball');
      mitElement(a, 'feuer', n);
      const vorher = b.hp;
      expect(wirke(w, a, 0, { x: b.x, z: b.z, id: b.id })).toBe(true);
      for (let i = 0; i < 60 && b.brand <= 0; i += 1) schritt(w, 1 / 30);
      expect(b.brand).toBeGreaterThan(0);
      // Der Brand macht über seine Dauer diesen Anteil des Treffers.
      return (b.brand * BONUS.feuer.brandDauer) / (vorher - b.hp);
    };
    expect(anteil(5)).toBeCloseTo(BONUS.feuer.brandAnteil, 1);
    expect(anteil(6)).toBeCloseTo(BONUS.feuer.brunstAnteil, 1);
  });

  it('Blitz 6, Kettenblitz: Die Entladung springt auf den Nachbarn über — bei fünf bleibt er heil', () => {
    for (const n of [5, 6] as const) {
      const { w, a, b } = mit('zap');
      mitElement(a, 'blitz', n);
      const m = w.monster[0]!;
      m.x = b.x + 2.5;
      m.z = b.z;
      m.heimX = m.x;
      m.heimZ = m.z;
      a.eingabe.angriff = true;
      a.eingabe.zielId = b.id;
      for (let i = 0; i < 90 && b.hp === b.maxHp; i += 1) schritt(w, 1 / 30);
      expect(b.hp).toBeLessThan(b.maxHp);
      expect(m.hp < m.maxHp).toBe(n === 6);
      expect(m.geladen > 0).toBe(n === 6);
      // Betäubt wird nur das Ziel selbst.
      expect(m.betaeubt).toBe(0);
    }
  });

  it('Tier 6, Rudelinstinkt: Der Urinstinkt heilt dazu und ist doppelt so schnell wieder da', () => {
    for (const n of [5, 6] as const) {
      const { w, a } = mit('kopfnuss');
      mitElement(a, 'tier', n);
      a.hp = a.maxHp * 0.5;
      schade(w, a, a.maxHp * 0.3, -1, 'magie');
      const ohne = a.maxHp * 0.5 - a.maxHp * 0.3 * durchlass(heldMagieresistenz(a));
      expect(a.schild).toBeCloseTo(a.maxHp * BONUS.tier.schild, 5);
      expect(a.hp).toBeCloseTo(ohne + (n === 6 ? a.maxHp * BONUS.tier.rudelHeil : 0), 3);
      expect(a.urinstinktUhr).toBe(n === 6 ? BONUS.tier.rudelAbkling : BONUS.tier.abkling);
    }
  });

  it('Erde 6, Urgestein: Solange ein Schild hält, kommt weniger durch', () => {
    for (const n of [5, 6] as const) {
      const { w, a } = mit('felsspalt');
      mitElement(a, 'erde', n);
      a.schild = 500;
      a.schildUhr = 3;
      schade(w, a, 100, -1, 'magie');
      expect(500 - a.schild).toBeCloseTo(100 * durchlass(heldMagieresistenz(a)) * (n === 6 ? BONUS.erde.urgestein : 1), 5);
      // Ohne Schild gilt es nicht.
      a.schild = 0;
      const vorher = a.hp;
      schade(w, a, 100, -1, 'magie');
      expect(vorher - a.hp).toBeCloseTo(100 * durchlass(heldMagieresistenz(a)), 5);
    }
  });

  it('Dunkel 6, Unersättlich: Der Seelenhunger gilt schon unter der halben Lebensleiste', () => {
    for (const n of [5, 6] as const) {
      const { w, a, b } = mit('seelenstrahl');
      mitElement(a, 'dunkel', n);
      // Zwischen der alten und der neuen Schwelle.
      b.hp = b.maxHp * 0.45;
      const vorher = b.hp;
      schade(w, b, 100, a.id, 'zauber');
      expect(vorher - b.hp).toBeCloseTo(100 * durchlass(heldMagieresistenz(b)) * (n === 6 ? 1 + BONUS.dunkel.hunger[6] / 100 : 1), 5);
      // Unter der alten Schwelle gilt er bei beiden.
      b.hp = b.maxHp * 0.2;
      const tief = b.hp;
      schade(w, b, 100, a.id, 'zauber');
      expect(tief - b.hp).toBeCloseTo(100 * durchlass(heldMagieresistenz(b)) * (1 + BONUS.dunkel.hunger[n] / 100), 5);
    }
  });
});

describe('BroLegends: Entzünden, Wirbelsturm, Felshaken (Tom, 14.12.2026)', () => {
  it('Entzünden: Das Ziel brennt 5 s und verliert dabei den ganzen Schaden', () => {
    const { w, a, b, platz } = mit('entzuenden', 1);
    b.x = a.x;
    b.z = a.z + 4;
    b.betaeubt = 99;
    const f = FAEHIGKEITEN.find((x) => x.id === 'entzuenden')!;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: b.id })).toBe(true);
    // Der Werfer soll nicht nebenher zuschlagen: Wer still steht, greift an, was in Reichweite ist.
    a.betaeubt = 99;
    expect(b.brennt).toBeGreaterThan(4);
    laufe(w, f.wert[0] + 0.3);
    expect(b.brandUhr).toBe(0);
    // Der ganze Brand nach Magieresistenz — abzüglich dessen, was der Pinguin in den 5 s nachheilt.
    const brand = f.schaden[0] * durchlass(PINGUIN.magieresistenz);
    expect(b.maxHp - b.hp).toBeGreaterThan(brand * 0.8);
    expect(b.maxHp - b.hp).toBeLessThanOrEqual(brand + 0.01);
  });

  it('Wirbelsturm: zieht alles im Umkreis zur Mitte und schleudert es dann hoch', () => {
    const { w, a, b, platz } = mit('wirbelsturm', 3);
    const ort = { x: a.x, z: a.z + 7 };
    b.x = ort.x + 4.5;
    b.z = ort.z;
    expect(wirke(w, a, platz, { ...ort, id: -1 })).toBe(true);
    expect(w.felder.some((f) => f.art === 'sturm')).toBe(true);
    for (let i = 0; i < 60 && b.betaeubt <= 0; i += 1) schritt(w, 1 / 30);
    expect(Math.hypot(b.x - ort.x, b.z - ort.z)).toBeLessThan(2.5);
    expect(b.betaeubt).toBeGreaterThan(0);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(w.felder.some((f) => f.art === 'sturm')).toBe(false);
  });

  it('Felshaken: schlägt er in Fels ein, zieht er den Werfer hin', () => {
    const { w, a, b, platz } = mit('haken');
    b.x = 40;
    b.z = 40;
    // Ein Fels, vor dem 8 m frei sind: dort hinstellen und auf ihn zielen.
    const fels = HINDERNISSE.find((h) => {
      const p = { x: h.x, z: h.z - h.r - 8, r: a.r };
      return Math.abs(p.x) < 28 && Math.abs(p.z) < 50 && HINDERNISSE.every((o) => Math.hypot(p.x - o.x, p.z - o.z) > o.r + a.r + 1);
    })!;
    expect(fels).toBeDefined();
    a.x = fels.x;
    a.z = fels.z - fels.r - 8;
    const vorher = { x: a.x, z: a.z };
    expect(wirke(w, a, platz, { x: fels.x, z: fels.z, id: -1 })).toBe(true);
    for (let i = 0; i < 30 && Math.hypot(a.x - vorher.x, a.z - vorher.z) < 1; i += 1) schritt(w, 1 / 30);
    expect(Math.hypot(a.x - vorher.x, a.z - vorher.z)).toBeGreaterThan(4);
    const amFels = Math.min(...HINDERNISSE.map((h) => Math.hypot(a.x - h.x, a.z - h.z) - h.r));
    expect(amFels).toBeLessThan(a.r + 1);
    expect(w.ereignisse.some((e) => e.art === E.zug)).toBe(true);
  });
});

describe('BroLegends: Fähigkeiten im Einzelnen', () => {
  it('Kopfnuss: trifft den Ersten auf der Linie von weit weg und betäubt', () => {
    const { w, a, b, platz } = mit('kopfnuss');
    const f = FAEHIGKEITEN.find((x) => x.id === 'kopfnuss')!;
    b.z = -20;
    expect(heldReichweite(a)).toBeLessThan(10);
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(b.maxHp - b.hp).toBeCloseTo(f.schaden[0] * durchlass(PINGUIN.magieresistenz), 5);
    expect(b.betaeubt).toBeCloseTo(f.wert[0], 5);
    // Daneben gezielt trifft sie nicht.
    a.abkling[platz] = 0;
    const vorher = b.hp;
    expect(wirke(w, a, platz, { x: a.x + 10, z: a.z, id: -1 })).toBe(true);
    expect(b.hp).toBe(vorher);
  });

  it('Stampfer: betäubt alle im großen Umkreis — wer weiter weg steht, bleibt verschont', () => {
    const { w, a, b } = mit('stampfer', PLATZ_ULT);
    const f = FAEHIGKEITEN.find((x) => x.id === 'stampfer')!;
    b.z = a.z + f.radius + b.r + 0.5;
    expect(wirke(w, a, PLATZ_ULT, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(b.betaeubt).toBe(0);
    a.abkling[PLATZ_ULT] = 0;
    b.z = a.z + f.radius - 1;
    expect(wirke(w, a, PLATZ_ULT, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(b.maxHp - b.hp).toBeCloseTo(f.schaden[0] * durchlass(PINGUIN.magieresistenz), 5);
    expect(b.betaeubt).toBeCloseTo(f.wert[0], 5);
  });

  it('Galopp: schneller, und der nächste Angriff tritt zu', () => {
    const { w, a, b, platz } = mit('galopp');
    const tempo = heldTempo(a);
    b.x = 20;
    b.z = 40;
    expect(wirke(w, a, platz, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(heldTempo(a)).toBeCloseTo(tempo * EILE_FAKTOR, 5);
    expect(a.tritt).toBeGreaterThan(0);
    laufe(w, FAEHIGKEITEN.find((x) => x.id === 'galopp')!.wert[0] + 0.2);
    expect(heldTempo(a)).toBeCloseTo(tempo, 5);
    expect(a.tritt).toBe(0);
  });

  it('Flammensprung: landet beim Ziel, trifft und setzt in Brand', () => {
    const { w, a, b, platz } = mit('flammensprung');
    b.z = -23;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(3);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(zustaende(b)).toContain('brennt');
    // Wer festgehalten wird, springt nicht.
    a.abkling[platz] = 0;
    a.wurzel = 1;
    expect(wirke(w, a, platz, { x: a.x, z: a.z - 5, id: -1 })).toBe(false);
  });

  it('Blitzsprung: sofort am Ort, zappt, wer dort steht, und lädt ihn auf', () => {
    const { w, a, b, platz } = mit('blitzsprung');
    b.z = -22;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(3);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(b.betaeubt).toBeGreaterThan(0);
  });

  it('Bambussnack heilt und schützt, der Riesenpanda wächst und schlägt härter', () => {
    const { w, a, platz } = mit('bambussnack');
    const snack = FAEHIGKEITEN.find((x) => x.id === 'bambussnack')!;
    a.hp = 300;
    expect(wirke(w, a, platz, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(a.hp).toBe(300 + snack.schaden[0]);
    expect(a.schild).toBe(snack.wert[0]);
    const schlag = heldSchaden(a);
    gib(a, PLATZ_ULT, 'riesenpanda');
    expect(wirke(w, a, PLATZ_ULT, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(a.kaiserUhr).toBeGreaterThan(0);
    expect(heldSchaden(a)).toBeGreaterThan(schlag);
    expect(a.schild).toBe(FAEHIGKEITEN.find((x) => x.id === 'riesenpanda')!.wert[0]);
  });

  it('Scherenhaken: zieht den Getroffenen heran und betäubt ihn kurz', () => {
    const { w, a, b, platz } = mit('haken');
    b.z = -20;
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    for (let i = 0; i < 40 && b.betaeubt <= 0; i += 1) schritt(w, 1 / 30);
    expect(b.betaeubt).toBeGreaterThan(0);
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(3);
    expect(b.hp).toBeLessThan(b.maxHp);
  });

  it('Wurzelgriff hält fest und schwächt; Steinhaut lässt die nächste Fähigkeit abprallen', () => {
    const { w, a, b, platz } = mit('wurzelgriff');
    expect(wirke(w, a, platz, { x: b.x, z: b.z, id: b.id })).toBe(true);
    expect(zustaende(b)).toEqual(expect.arrayContaining(['wurzel', 'schwach']));
    const haut = FAEHIGKEITEN.find((x) => x.id === 'steinhaut')!;
    gib(a, 2, 'steinhaut');
    a.hp = 300;
    expect(wirke(w, a, 2, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(zustaende(a)).toContain('bann');
    gib(b, 0, 'frostschock');
    expect(wirke(w, b, 0, { x: a.x, z: a.z, id: a.id })).toBe(true);
    expect(a.hp).toBe(300 + haut.schaden[0]);
    expect(a.betaeubt).toBe(0);
    expect(a.bann).toBe(0);
  });

  it('Treibsand: zieht zur Mitte und macht Schaden, solange er sich dreht', () => {
    const { w, a, b } = mit('treibsand', PLATZ_ULT);
    const f = FAEHIGKEITEN.find((x) => x.id === 'treibsand')!;
    const mitte = { x: 22, z: -22 };
    b.z = -25.5;
    expect(wirke(w, a, PLATZ_ULT, { ...mitte, id: -1 })).toBe(true);
    expect(w.felder[0]).toMatchObject({ art: 'strudel', x: mitte.x, z: mitte.z, r: f.radius });
    laufe(w, 1.5);
    expect(Math.hypot(b.x - mitte.x, b.z - mitte.z)).toBeLessThan(3.5);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(zustaende(b)).toContain('langsam');
    laufe(w, f.wert[0]);
    expect(w.felder).toHaveLength(0);
  });
});

describe('BroLegends: Bot gegen Bot', () => {
  // Jedes Element einmal auf jeder Seite — so spielt jeder Bot jedes Element einmal durch.
  // Eigenes Zeitlimit: ganze Partie, je nach Saat 1 bis 3 s Rechenzeit, unter Last über 5 s. Bei 25 min Spielzeit ist Schluss.
  it.each([
    [3, 'eis', 'feuer'],
    [11, 'blitz', 'tier'],
    [42, 'erde', 'eis'],
    [5, 'feuer', 'blitz'],
    [8, 'tier', 'erde'],
  ] as const)('Saat %i (%s gegen %s) endet mit einem Sieger, und beide steigen auf', (saat, links, rechts) => {
    const w = neu(saat);
    const bots = [neuerBot(w, links), neuerBot(w, rechts)];
    for (let t = 0; t < 25 * 60 && !w.ausgang; t += 1 / 30) {
      bots.forEach((b, i) => botSchritt(w, w.helden[i]!, b, 1 / 30));
      schritt(w, 1 / 30);
    }
    expect(w.ausgang).not.toBe(null);
    expect(w.helden[0]!.stufe + w.helden[1]!.stufe).toBeGreaterThan(8);
    for (const h of w.helden) {
      // Beide Bots wählen im Draft, bleiben bei einem Element (Meisterstücke mit Element zählen mit) und setzen ihre Punkte …
      expect(h.kit.filter((id) => id !== '').length).toBeGreaterThanOrEqual(3);
      expect(Math.max(...Object.values(zaehle(h.kit, h.tasche)))).toBeGreaterThanOrEqual(2);
      expect(h.rang.reduce((x, y) => x + y, 0)).toBeGreaterThan(2);
      // … und kaufen ein.
      expect(h.tasche.some((nr) => nr >= 0)).toBe(true);
    }
    // Ein Meisterstück hat am Ende mindestens einer fertig — wer nach fünf Minuten untergeht, schafft es nicht immer.
    expect(w.helden.some((h) => h.tasche.some((nr) => (GEGENSTAENDE[nr]?.aus.length ?? 0) > 0))).toBe(true);
    // Die Runde soll kurz sein (Tom: 5–8 Minuten); zwei Bots dürfen etwas länger brauchen.
    expect(w.zeit).toBeLessThan(20 * 60);
  }, 30_000);
});

describe('BroLegends: neunte Runde — Meisterstücke zum Auslösen, Ring der Macht, Dunkel', () => {
  it('Höchstens vier Meisterstücke; sie liegen in der Reihenfolge der Tasche auf 1 bis 4', () => {
    const w = neuFrei();
    const a = w.helden[0]!;
    a.muenzen = 99999;
    a.x = startOrt(0).x;
    a.z = startOrt(0).z;
    const vier = ['engel', 'wildherz', 'ring', 'frostzepter'].map(gegenstandNr);
    for (const nr of vier) expect(kaufe(w, a, nr)).toBe(true);
    expect(meisterPlaetze(a.tasche).map((p) => a.tasche[p])).toEqual(vier);
    const plan = kaufPlan(a.tasche, gegenstandNr('felsenpanzer'))!;
    expect(plan.meister).toBe(false);
    expect(plan.platz).toBe(false);
    expect(kaufe(w, a, gegenstandNr('felsenpanzer'))).toBe(false);
    // Ein Grundteil passt noch in die Tasche.
    expect(kaufe(w, a, GEGENSTAENDE.findIndex((g) => g.aus.length === 0))).toBe(true);
    expect(MEISTER_MAX).toBe(4);
  });

  it('Jedes teure Stück mit Auslöser hat eine lange Abklingzeit, der Ring gehört zu Dunkel', () => {
    for (const g of GEGENSTAENDE) {
      if (g.aktiv) expect(g.aktiv.abkling, g.id).toBeGreaterThanOrEqual(90);
      if (g.aktiv) expect(g.aus.length, g.id).toBeGreaterThan(0);
    }
    const ring = GEGENSTAENDE[gegenstandNr('ring')]!;
    expect(ring.element).toBe('dunkel');
    expect(ring.aktiv?.art).toBe('unsichtbar');
    expect(ring.passiv?.art).toBe('last');
    // Hinten angehängt: Die Nummern der anderen bleiben, damit der Funk sie gleich versteht. Seit dem 19.12.2026
    // steht dahinter nur noch das Krabbennest, ebenfalls angehängt.
    expect(gegenstandNr('ring')).toBe(GEGENSTAENDE.length - 2);
    expect(gegenstandNr('krabbennest')).toBe(GEGENSTAENDE.length - 1);
  });

  it('Wildherz heilt 30 % der fehlenden Leben und macht schneller; danach wartet es', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.tasche = [gegenstandNr('wildherz'), -1, -1, -1, -1, -1];
    a.hp = a.maxHp * 0.2;
    const fehlt = a.maxHp - a.hp;
    const vorher = a.hp;
    expect(nutze(w, a, 0)).toBe(true);
    expect(a.hp).toBeCloseTo(vorher + fehlt * AKTIV.heilung.anteil, 3);
    expect(a.eile).toBeGreaterThan(0);
    expect(a.aktivAbkling[0]).toBe(GEGENSTAENDE[gegenstandNr('wildherz')]!.aktiv!.abkling);
    expect(nutze(w, a, 0)).toBe(false);
    void b;
  });

  it('Ring der Macht: zehrt 1 Leben je Sekunde, aber nie unter 1; macht unsichtbar, bis man angreift', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.tasche = [gegenstandNr('ring'), -1, -1, -1, -1, -1];
    a.x = 0;
    a.z = 0;
    b.x = 0;
    b.z = -8;
    // Neben einem ohne Ring: Er erholt sich langsamer.
    const ohne = neuFrei();
    Object.assign(ohne.helden[0]!, { x: a.x, z: a.z, hp: 300 });
    Object.assign(ohne.helden[1]!, { x: b.x, z: b.z });
    a.hp = 300;
    laufe(w, 2);
    laufe(ohne, 2);
    expect(a.hp).toBeCloseTo(ohne.helden[0]!.hp - 2 * PASSIV.last.jeSekunde, 0);
    a.hp = 1.2;
    laufe(w, 2);
    expect(a.hp).toBeGreaterThanOrEqual(1);
    expect(a.tot).toBe(false);
    a.hp = a.maxHp;
    rechneSicht(w);
    expect(w.gesehen[1].has(a.id)).toBe(true);
    expect(nutze(w, a, 0)).toBe(true);
    expect(a.unsichtbar).toBe(AKTIV.unsichtbar.dauer);
    rechneSicht(w);
    expect(w.gesehen[1].has(a.id)).toBe(false);
    // Wer ihm auf den Füßen steht, sieht ihn doch.
    b.z = -1.5;
    rechneSicht(w);
    expect(w.gesehen[1].has(a.id)).toBe(true);
    b.z = -8;
    // Ein Angriff holt ihn heraus.
    a.eingabe.angriff = true;
    a.eingabe.zielId = b.id;
    a.angriffUhr = 0;
    laufe(w, 0.2);
    expect(a.unsichtbar).toBe(0);
  });

  it('Riesenmorgenstern stößt alle im Umkreis zurück, Frostzepter friert ein, Steinform hält stand, Sternenmantel springt', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.x = 0;
    a.z = 0;
    b.x = 0;
    b.z = -3;
    a.tasche = [gegenstandNr('riesenmorgenstern'), gegenstandNr('frostzepter'), gegenstandNr('felsenpanzer'), gegenstandNr('sternenmantel'), -1, -1];
    const hp = b.hp;
    expect(nutze(w, a, 0)).toBe(true);
    expect(b.hp).toBeLessThan(hp);
    expect(b.betaeubt).toBeGreaterThan(0);
    expect(Math.abs(b.z)).toBeGreaterThan(3);
    b.betaeubt = 0;
    b.z = -3;
    expect(nutze(w, a, 1)).toBe(true);
    expect(b.betaeubt).toBeCloseTo(AKTIV.frost.dauer, 3);
    expect(b.gefroren).toBeGreaterThan(0);
    expect(nutze(w, a, 2)).toBe(true);
    const ahp = a.hp;
    schade(w, a, 100, b.id, 'zauber');
    const mit = ahp - a.hp;
    a.steinform = 0;
    const ahp2 = a.hp;
    schade(w, a, 100, b.id, 'zauber');
    expect(mit).toBeCloseTo((ahp2 - a.hp) * AKTIV.fels.durchlass, 1);
    a.rich = Math.PI / 2;
    const x0 = a.x;
    expect(nutze(w, a, 3)).toBe(true);
    expect(a.x - x0).toBeGreaterThan(AKTIV.sprung.weite - 1.5);
  });

  it('Seelenstrahl saugt Leben ab und heilt den Werfer; zu weit weg reißt er', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.x = 0;
    a.z = 0;
    b.x = 0;
    b.z = -6;
    a.hp = a.maxHp * 0.5;
    b.betaeubt = 99;
    gib(a, 0, 'seelenstrahl');
    const ahp = a.hp;
    const bhp = b.hp;
    expect(wirke(w, a, 0, { x: b.x, z: b.z, id: b.id })).toBe(true);
    expect(a.saugZiel).toBe(b.id);
    laufe(w, 2.2);
    expect(b.hp).toBeLessThan(bhp - 60);
    expect(a.hp).toBeGreaterThan(ahp + 20);
    expect(a.saugUhr).toBe(0);
    // Neu wirken und das Ziel weit wegtragen: Der Strahl reißt.
    a.abkling[0] = 0;
    expect(wirke(w, a, 0, { x: b.x, z: b.z, id: b.id })).toBe(true);
    b.z = -20;
    laufe(w, 0.3);
    expect(a.saugUhr).toBe(0);
  });

  it('Dunkel: Fähigkeiten heilen ab zwei, Angeschlagene nehmen ab drei mehr, bei vier heilt ein Kill', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.kit = ['seelenstrahl', 'fluch', '', ''];
    a.hp = a.maxHp * 0.5;
    const vor = a.hp;
    schade(w, b, 200, a.id, 'zauber');
    expect(a.hp).toBeGreaterThan(vor);
    expect(zaehle(a.kit).dunkel).toBe(2);
    a.kit = ['seelenstrahl', 'fluch', 'schattenschritt', 'seelenernte'];
    b.hp = b.maxHp;
    const voll = b.hp;
    schade(w, b, 100, a.id, 'zauber');
    const normal = voll - b.hp;
    b.hp = b.maxHp * 0.2;
    const tief = b.hp;
    schade(w, b, 100, a.id, 'zauber');
    expect(tief - b.hp).toBeGreaterThan(normal * 1.15);
    a.hp = a.maxHp * 0.3;
    const vorKill = a.hp;
    schade(w, b, 99999, a.id, 'zauber');
    expect(b.tot).toBe(true);
    expect(a.hp).toBeGreaterThan(vorKill + a.maxHp * BONUS.dunkel.killHeil * 0.9);
  });

  it('Schattenschritt macht unsichtbar und schneller; der Fluch macht wund und schwach', () => {
    const w = neuFrei();
    const [a, b] = w.helden;
    a.x = 0;
    a.z = 0;
    b.x = 0;
    b.z = -6;
    gib(a, 1, 'fluch');
    gib(a, 2, 'schattenschritt');
    expect(wirke(w, a, 1, { x: b.x, z: b.z, id: b.id })).toBe(true);
    expect(b.wund).toBeGreaterThan(0);
    expect(b.schwach).toBeGreaterThan(0);
    expect(wirke(w, a, 2, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(a.unsichtbar).toBeGreaterThan(0);
    expect(a.eile).toBeGreaterThan(0);
    expect(w.gesehen[1].has(a.id)).toBe(false);
  });
});

describe('BroLegends: Wirkzeit (Tom, 18.12.2026)', () => {
  const F = (id: string) => FAEHIGKEITEN.find((x) => x.id === id)!;
  const nr = (id: string) => FAEHIGKEITEN.findIndex((x) => x.id === id);
  const dt = 1 / 30;
  const abstand = (ax: number, az: number, bx: number, bz: number): number => Math.hypot(ax - bx, az - bz);

  it('jede Fähigkeit hat eine Wirkzeit: Schilde, Sprünge und Verwandlungen sofort, Würfe kurz, Felder länger, Ults am längsten', () => {
    for (const f of FAEHIGKEITEN) {
      expect(typeof f.wirkzeit, f.id).toBe('number');
      expect(f.wirkzeit, f.id).toBeGreaterThanOrEqual(0);
      expect(f.wirkzeit, f.id).toBeLessThanOrEqual(1.5);
    }
    // Sofort bleibt nur, was den Pinguin selbst betrifft: Schild, Sprung, Tempo, Verwandlung.
    const sofort = FAEHIGKEITEN.filter((f) => f.wirkzeit === 0).map((f) => f.id).sort();
    expect(sofort).toEqual(['bambussnack', 'blitzsprung', 'eisloch', 'flammensprung', 'galopp', 'kaiser', 'rutscher', 'schattenschritt', 'spiegeleis', 'steinhaut']);
    // Schnelle Würfe und Stiche: höchstens 0,4 s.
    for (const id of ['schneeball', 'feuerball', 'kopfnuss', 'halsschwung', 'felsspalt', 'haken', 'seelenstrahl', 'entzuenden', 'fluch', 'flossenhieb']) {
      expect(F(id).wirkzeit, id).toBeGreaterThanOrEqual(0.2);
      expect(F(id).wirkzeit, id).toBeLessThanOrEqual(0.4);
    }
    // Felder und Kontrolle: spürbar länger als ein Wurf.
    for (const id of ['zap', 'blitz', 'frostschock', 'wurzelgriff', 'feuerfeld', 'eiswand', 'maulsperre']) {
      expect(F(id).wirkzeit, id).toBeGreaterThanOrEqual(0.4);
      expect(F(id).wirkzeit, id).toBeLessThanOrEqual(0.8);
    }
    // Ults mit Schaden: mindestens eine halbe Sekunde Ansage. Der Meteor fällt danach noch 0,9 s.
    for (const id of ['meteor', 'lawine', 'donnerspeer', 'wirbel', 'wirbelsturm', 'treibsand', 'stampfer', 'seelenernte']) {
      expect(F(id).wirkzeit, id).toBeGreaterThanOrEqual(0.5);
    }
    // Die Karte nennt die Wirkzeit in Worten.
    expect(wirkzeitWort(F('steinhaut'))).toBe('sofort');
    expect(wirkzeitWort(F('zap'))).toBe('0,4 s Wirkzeit');
  });

  it('vor Ablauf der Wirkzeit passiert nichts: kein Schaden, kein Zustand — danach beides', () => {
    const { w, a, b, platz } = mit('zap');
    const vorher = b.hp;
    expect(hebeAn(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    // Die Ansage steht sofort: Der Pinguin holt aus, der Ort ist fest, und die Bühne erfährt es.
    expect(a.wirkPlatz).toBe(platz);
    expect(a.wirkUhr).toBeCloseTo(F('zap').wirkzeit, 5);
    expect([a.wirkX, a.wirkZ]).toEqual([b.x, b.z]);
    expect(w.ereignisse.some((e) => e.art === E.wirkt && e.a === a.sitz && e.b === nr('zap'))).toBe(true);
    expect(w.ereignisse.some((e) => e.art === E.wurf)).toBe(false);
    expect(wirkStand(a)!.anteil).toBe(0);
    // Bis kurz vor dem Ende: nichts.
    let zeit = 0;
    while (zeit + dt < F('zap').wirkzeit - 1e-6) {
      schritt(w, dt);
      zeit += dt;
      expect(b.hp).toBe(vorher);
      expect(b.betaeubt).toBe(0);
      expect(a.wirkPlatz).toBe(platz);
    }
    expect(wirkStand(a)!.anteil).toBeGreaterThan(0.8);
    schritt(w, dt);
    schritt(w, dt);
    expect(b.hp).toBeLessThan(vorher);
    expect(b.betaeubt).toBeGreaterThan(0);
    expect(a.wirkPlatz).toBe(-1);
    expect(wirkStand(a)).toBeNull();
    expect(w.ereignisse.some((e) => e.art === E.wurf && e.a === a.sitz && e.b === nr('zap'))).toBe(true);
  });

  it('wer aus dem Feld läuft, wird nicht getroffen — der Ort steht ab dem Ausholen fest', () => {
    const { w, a, b, platz } = mit('zap');
    const f = F('zap');
    // Der Zap zielt knapp neben den Gegner: Er steht noch im Feld, aber nah am Rand.
    const ort = { x: b.x - (f.radius + b.r - 1.2), z: b.z, id: -1 };
    const vorher = b.hp;
    expect(hebeAn(w, a, platz, ort)).toBe(true);
    expect(abstand(ort.x, ort.z, b.x, b.z)).toBeLessThan(f.radius + b.r);
    // Er sieht den Kreis und läuft hinaus.
    b.eingabe.bx = 1;
    warteAb(w, a);
    expect(abstand(ort.x, ort.z, b.x, b.z)).toBeGreaterThan(f.radius + b.r);
    expect(b.hp).toBe(vorher);
    expect(b.betaeubt).toBe(0);
    // Gegenprobe: Wer stehen bleibt, bekommt ihn ab.
    const zwei = mit('zap');
    expect(hebeAn(zwei.w, zwei.a, 0, { x: zwei.b.x - (f.radius + zwei.b.r - 1.2), z: zwei.b.z, id: -1 })).toBe(true);
    zwei.b.betaeubt = 0;
    warteAb(zwei.w, zwei.a);
    expect(zwei.b.hp).toBeLessThan(vorher);
  });

  it('auch die Richtung steht fest: Wer zur Seite tritt, den verfehlt die Kopfnuss', () => {
    const { w, a, b, platz } = mit('kopfnuss');
    b.z = -22;
    const vorher = b.hp;
    expect(hebeAn(w, a, platz, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect([a.wirkX, a.wirkZ]).toEqual([0, 1]);
    b.x -= 4;
    warteAb(w, a);
    expect(b.hp).toBe(vorher);
    expect(b.betaeubt).toBe(0);
  });

  it('der Pinguin steht beim Ausholen und greift nicht an; nur Fähigkeiten im Lauf lassen ihn weiterlaufen', () => {
    const { w, a, b } = mit('stampfer', PLATZ_ULT);
    b.betaeubt = 99;
    expect(hebeAn(w, a, PLATZ_ULT, { x: a.x, z: a.z, id: -1 })).toBe(true);
    const ort = [a.x, a.z];
    a.eingabe.bx = -1;
    a.angriffUhr = 0;
    for (let i = 0; i < 20; i += 1) schritt(w, dt);
    expect(a.wirkPlatz).toBe(PLATZ_ULT);
    expect([a.x, a.z]).toEqual(ort);
    expect(a.bewegt).toBe(false);
    // Kein Grundangriff, obwohl der Gegner in Reichweite steht und die Uhr frei ist.
    a.eingabe.bx = 0;
    for (let i = 0; i < 4; i += 1) schritt(w, dt);
    expect(w.geschosse.filter((g) => g.quelle === a.id)).toHaveLength(0);
    expect(b.hp).toBe(b.maxHp);
    // Der Flossenhieb hängt am Pinguin: Er läuft dabei weiter.
    const lauf = mit('flossenhieb');
    lauf.b.z = lauf.a.z + 30;
    expect(F('flossenhieb').imLauf).toBe(true);
    expect(hebeAn(lauf.w, lauf.a, 0, { x: lauf.a.x, z: lauf.a.z, id: -1 })).toBe(true);
    lauf.a.eingabe.bx = -1;
    for (let i = 0; i < 4; i += 1) schritt(lauf.w, dt);
    expect(lauf.a.wirkPlatz).toBe(0);
    expect(lauf.a.x).toBeLessThan(22 - 0.5);
  });

  it('die Abklingzeit beginnt mit dem Wurf, und solange er ausholt, geht keine zweite Fähigkeit', () => {
    const { w, a, b } = mit('stampfer', PLATZ_ULT);
    gib(a, 0, 'schneeball');
    gib(a, 2, 'steinhaut');
    expect(hebeAn(w, a, PLATZ_ULT, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(a.abkling[PLATZ_ULT]).toBeCloseTo(F('stampfer').abkling[0], 5);
    expect(wurfBereit(a, 0)).toBe(false);
    expect(hebeAn(w, a, 0, { x: b.x, z: b.z, id: -1 })).toBe(false);
    expect(hebeAn(w, a, 2, { x: a.x, z: a.z, id: -1 })).toBe(false);
    expect(a.wirkPlatz).toBe(PLATZ_ULT);
    const dauer = warteAb(w, a);
    expect(dauer).toBeGreaterThan(F('stampfer').wirkzeit - 0.01);
    expect(dauer).toBeLessThan(F('stampfer').wirkzeit + 0.07);
    expect(wurfBereit(a, 0)).toBe(true);
    // Die Uhr ist seit dem Ausholen gelaufen und nicht beim Auslösen neu gestartet.
    expect(a.abkling[PLATZ_ULT]).toBeLessThan(F('stampfer').abkling[0] - F('stampfer').wirkzeit + 0.05);
  });

  it('Betäubung bricht den Wurf ab: keine Wirkung, und die Fähigkeit ist nach einem Viertel der Abklingzeit wieder da', () => {
    const { w, a, b } = mit('stampfer', PLATZ_ULT);
    const f = F('stampfer');
    b.stufe = 9;
    gib(b, 0, 'kopfnuss');
    expect(hebeAn(w, a, PLATZ_ULT, { x: a.x, z: a.z, id: -1 })).toBe(true);
    // Die Kopfnuss (0,3 s) ist schneller als der Stampfer (0,9 s).
    expect(hebeAn(w, b, 0, { x: a.x, z: a.z, id: -1 })).toBe(true);
    warteAb(w, b);
    expect(a.betaeubt).toBeGreaterThan(0);
    expect(a.wirkPlatz).toBe(-1);
    expect(w.ereignisse.some((e) => e.art === E.abbruch && e.a === a.sitz && e.b === nr('stampfer'))).toBe(true);
    const viertel = f.abkling[0] * WIRK.abbruchAnteil;
    expect(a.abkling[PLATZ_ULT]).toBeLessThanOrEqual(viertel);
    expect(a.abkling[PLATZ_ULT]).toBeGreaterThan(viertel - 0.1);
    // Auch später kommt nichts nach.
    b.angriffUhr = 99;
    a.angriffUhr = 99;
    for (let i = 0; i < 60; i += 1) schritt(w, dt);
    expect(b.betaeubt).toBe(0);
    expect(b.hp).toBe(b.maxHp);
    expect(w.ereignisse.some((e) => e.art === E.wurf && e.a === a.sitz && e.b === nr('stampfer'))).toBe(false);
    // Kurze Abklingzeiten fallen nicht unter anderthalb Sekunden.
    const kurz = mit('schneeball');
    kurz.b.stufe = 9;
    gib(kurz.b, 0, 'zap');
    kurz.b.wirkPlatz = -1;
    expect(hebeAn(kurz.w, kurz.a, 0, { x: kurz.b.x, z: kurz.b.z, id: -1 })).toBe(true);
    // Der Zap des Gegners ist schon fast fertig.
    expect(hebeAn(kurz.w, kurz.b, 0, { x: kurz.a.x, z: kurz.a.z, id: -1 })).toBe(true);
    kurz.b.wirkUhr = 0.05;
    for (let i = 0; i < 3; i += 1) schritt(kurz.w, dt);
    expect(kurz.a.wirkPlatz).toBe(-1);
    expect(kurz.a.betaeubt).toBeGreaterThan(0);
    expect(kurz.a.abkling[0]).toBeGreaterThan(WIRK.abbruchMindestens - 0.11);
    expect(kurz.a.abkling[0]).toBeLessThanOrEqual(WIRK.abbruchMindestens);
    expect(kurz.w.geschosse.filter((g) => g.quelle === kurz.a.id)).toHaveLength(0);
  });

  it('Stummheit und Tod brechen ebenfalls ab', () => {
    const stumm = mit('stampfer', PLATZ_ULT);
    stumm.b.stufe = 9;
    gib(stumm.b, 0, 'maulsperre');
    expect(hebeAn(stumm.w, stumm.a, PLATZ_ULT, { x: stumm.a.x, z: stumm.a.z, id: -1 })).toBe(true);
    expect(hebeAn(stumm.w, stumm.b, 0, { x: stumm.a.x, z: stumm.a.z, id: -1 })).toBe(true);
    warteAb(stumm.w, stumm.b);
    expect(stumm.a.stumm).toBeGreaterThan(0);
    expect(stumm.a.wirkPlatz).toBe(-1);
    expect(stumm.w.ereignisse.some((e) => e.art === E.abbruch && e.a === stumm.a.sitz)).toBe(true);
    for (let i = 0; i < 40; i += 1) schritt(stumm.w, dt);
    expect(stumm.b.betaeubt).toBe(0);

    const tot = mit('stampfer', PLATZ_ULT);
    expect(hebeAn(tot.w, tot.a, PLATZ_ULT, { x: tot.a.x, z: tot.a.z, id: -1 })).toBe(true);
    schritt(tot.w, dt);
    schade(tot.w, tot.a, 99999, tot.b.id);
    expect(tot.a.tot).toBe(true);
    expect(tot.a.wirkPlatz).toBe(-1);
    tot.b.angriffUhr = 99;
    for (let i = 0; i < 40; i += 1) schritt(tot.w, dt);
    expect(tot.b.betaeubt).toBe(0);
    expect(tot.b.hp).toBe(tot.b.maxHp);
  });

  it('die kurze Entladung des Blitz-Bonus hält die Wirkzeit nur an, sie bricht nicht ab', () => {
    const { w, a, b } = mit('stampfer', PLATZ_ULT);
    // Der Gegner hat vier Blitz-Fähigkeiten: Jeder Grundangriff betäubt für einen Wimpernschlag.
    b.stufe = 9;
    mitKit(b, 'blitz', 4);
    expect(BONUS.blitz.entladungBetaeubt).toBeLessThan(WIRK.unterbrichtAb);
    b.angriffUhr = 0;
    expect(hebeAn(w, a, PLATZ_ULT, { x: a.x, z: a.z, id: -1 })).toBe(true);
    let gestockt = false;
    let zeit = 0;
    for (; a.wirkPlatz >= 0 && zeit < 3; zeit += dt) {
      schritt(w, dt);
      if (a.betaeubt > 0) gestockt = true;
    }
    expect(gestockt).toBe(true);
    // Der Stampfer kam trotzdem — nur später, um die Zeit der Betäubung.
    expect(zeit).toBeGreaterThan(F('stampfer').wirkzeit + 0.05);
    expect(w.ereignisse.some((e) => e.art === E.abbruch)).toBe(false);
    expect(w.ereignisse.some((e) => e.art === E.wurf && e.a === a.sitz && e.b === nr('stampfer'))).toBe(true);
    expect(b.betaeubt).toBeGreaterThan(0);
  });

  it('ein anvisiertes Ziel wird verfolgt; stirbt es, verschwindet es oder springt es weit weg, verpufft der Wurf', () => {
    const f = F('frostschock');
    // Weglaufen reicht nicht: Der Frostschock folgt dem Ziel.
    const lauf = mit('frostschock');
    expect(hebeAn(lauf.w, lauf.a, 0, { x: lauf.b.x, z: lauf.b.z, id: lauf.b.id })).toBe(true);
    expect(lauf.a.wirkZiel).toBe(lauf.b.id);
    lauf.b.eingabe.bz = 1;
    warteAb(lauf.w, lauf.a);
    expect(lauf.b.z).toBeGreaterThan(-26);
    expect(lauf.b.betaeubt).toBeGreaterThan(0);
    expect(lauf.b.hp).toBeLessThan(lauf.b.maxHp);

    // Das Ziel stirbt in der Wirkzeit.
    const tot = mit('frostschock');
    expect(hebeAn(tot.w, tot.a, 0, { x: tot.b.x, z: tot.b.z, id: tot.b.id })).toBe(true);
    schritt(tot.w, dt);
    schade(tot.w, tot.b, 99999, -1);
    expect(tot.b.tot).toBe(true);
    schritt(tot.w, dt);
    expect(tot.a.wirkPlatz).toBe(-1);
    expect(tot.w.ereignisse.some((e) => e.art === E.abbruch && e.a === tot.a.sitz && e.b === nr('frostschock'))).toBe(true);
    expect(tot.w.ereignisse.some((e) => e.art === E.wurf)).toBe(false);
    expect(tot.a.abkling[0]).toBeLessThanOrEqual(f.abkling[0] * WIRK.abbruchAnteil);
    expect(tot.a.abkling[0]).toBeGreaterThan(f.abkling[0] * WIRK.abbruchAnteil - 0.1);

    // Das Ziel springt weit weg (ein Sprung, kein Schritt).
    const weg = mit('frostschock');
    expect(hebeAn(weg.w, weg.a, 0, { x: weg.b.x, z: weg.b.z, id: weg.b.id })).toBe(true);
    schritt(weg.w, dt);
    weg.b.z = weg.a.z + f.reichweite + weg.b.r + WIRK.leine + 1;
    warteAb(weg.w, weg.a);
    expect(weg.b.betaeubt).toBe(0);
    expect(weg.b.hp).toBe(weg.b.maxHp);
    expect(weg.w.ereignisse.some((e) => e.art === E.abbruch)).toBe(true);

    // Das Ziel wird unsichtbar (Schattenschritt).
    const fort = mit('frostschock');
    fort.b.z = fort.a.z + 6;
    expect(hebeAn(fort.w, fort.a, 0, { x: fort.b.x, z: fort.b.z, id: fort.b.id })).toBe(true);
    fort.b.unsichtbar = 3;
    warteAb(fort.w, fort.a);
    expect(fort.b.betaeubt).toBe(0);
    expect(fort.b.hp).toBe(fort.b.maxHp);
    expect(fort.w.ereignisse.some((e) => e.art === E.abbruch)).toBe(true);
  });

  it('wer die Ansage sieht, kann antworten: Die Steinhaut, in der Wirkzeit gezündet, lässt den Frostschock abprallen', () => {
    const { w, a, b } = mit('frostschock');
    b.stufe = 9;
    gib(b, 2, 'steinhaut');
    b.hp = 300;
    expect(hebeAn(w, a, 0, { x: b.x, z: b.z, id: b.id })).toBe(true);
    schritt(w, dt);
    // Die Steinhaut wirkt sofort.
    expect(hebeAn(w, b, 2, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(b.wirkPlatz).toBe(-1);
    expect(b.bann).toBeGreaterThan(0);
    const mitHaut = b.hp;
    b.angriffUhr = 99;
    warteAb(w, a);
    expect(b.betaeubt).toBe(0);
    expect(b.bann).toBe(0);
    expect(b.hp).toBeGreaterThanOrEqual(mitHaut);
  });

  it('wer unsichtbar ausholt, ist sofort zu sehen; Gegenstände lassen sich dabei weiter auslösen', () => {
    const { w, a, b } = mit('stampfer', PLATZ_ULT);
    a.unsichtbar = 5;
    expect(hebeAn(w, a, PLATZ_ULT, { x: a.x, z: a.z, id: -1 })).toBe(true);
    expect(a.unsichtbar).toBe(0);
    // Der Felsenpanzer (Steinform) geht auch mitten im Ausholen los, und der Stampfer kommt trotzdem.
    a.tasche = [gegenstandNr('felsenpanzer'), -1, -1, -1, -1, -1];
    expect(nutze(w, a, 0)).toBe(true);
    expect(a.steinform).toBeGreaterThan(0);
    expect(a.wirkPlatz).toBe(PLATZ_ULT);
    warteAb(w, a);
    expect(b.betaeubt).toBeGreaterThan(0);
  });

  it('der Bot sieht die Ansage: Manchmal läuft er aus dem Kreis, manchmal trifft es ihn', () => {
    const f = F('maulsperre');
    let entkommen = 0;
    let getroffen = 0;
    const runden = 60;
    for (let saat = 1; saat <= runden; saat += 1) {
      const w = erzeugeWelt(saat, [{ ...SPIELER[0] }, { ...SPIELER[1] }]);
      for (const t of w.tuerme) t.tot = true;
      const [a, b] = w.helden;
      a.stufe = 9;
      a.x = 22;
      a.z = -30;
      b.x = 22;
      b.z = -25;
      gib(a, 0, 'maulsperre');
      const kopf = neuerBot(w);
      // Der Kreis liegt seitlich versetzt: Der Bot steht darin, aber zum Rand ist es nur gut ein Meter — das
      // schafft er in der halben Sekunde, wenn er die Ansage bemerkt.
      const ort = { x: b.x + 2.7, z: b.z, id: -1 };
      expect(hebeAn(w, a, 0, ort)).toBe(true);
      for (let n = 0; a.wirkPlatz >= 0 && n < 60; n += 1) {
        botSchritt(w, b, kopf, dt);
        schritt(w, dt);
      }
      if (b.stumm > 0) getroffen += 1;
      else {
        entkommen += 1;
        expect(Math.hypot(b.x - ort.x, b.z - ort.z)).toBeGreaterThan(f.radius + b.r);
      }
    }
    // Rund vier von zehn Ansagen weicht er aus (`BOT_AUSWEICHEN`) — nie allen, nie keiner.
    expect(BOT_AUSWEICHEN).toBeGreaterThan(0.2);
    expect(BOT_AUSWEICHEN).toBeLessThan(0.6);
    expect(entkommen).toBeGreaterThan(runden * 0.2);
    expect(getroffen).toBeGreaterThan(runden * 0.4);
  });

  it('der Bot hält vor: Auf einen laufenden Gegner zielt er dorthin, wo der nach der Wirkzeit ist', () => {
    let vorn = 0;
    const runden = 40;
    for (let saat = 1; saat <= runden; saat += 1) {
      const w = erzeugeWelt(saat, [{ ...SPIELER[0] }, { ...SPIELER[1] }]);
      for (const t of w.tuerme) t.tot = true;
      const [a, b] = w.helden;
      a.stufe = 9;
      a.x = 22;
      a.z = -30;
      b.x = 22;
      b.z = -27;
      gib(a, 0, 'zap');
      // Der Gegner läuft weg (nach +z).
      b.eingabe.bz = 1;
      const kopf = neuerBot(w);
      kopf.denkUhr = 0;
      for (let n = 0; a.wirkPlatz < 0 && n < 30; n += 1) {
        schritt(w, dt);
        botSchritt(w, a, kopf, dt);
      }
      expect(a.wirkPlatz).toBe(0);
      // Der Zielpunkt liegt in Laufrichtung vor dem Gegner: 0,4 s Wirkzeit sind knapp zwei Meter, die Streuung
      // längs höchstens ±0,75 m.
      if (a.wirkZ > b.z + 0.5) vorn += 1;
    }
    expect(vorn).toBe(runden);
  });

  it('der Meteor: erst ausholen, dann fällt er — fast anderthalb Sekunden, um aus dem Feld zu laufen', () => {
    const { w, a, b } = mit('meteor', PLATZ_ULT);
    const f = F('meteor');
    b.z = a.z + 8;
    const vorher = b.hp;
    expect(hebeAn(w, a, PLATZ_ULT, { x: b.x, z: b.z, id: -1 })).toBe(true);
    expect(w.felder.some((x) => x.art === 'brocken')).toBe(false);
    warteAb(w, a);
    expect(w.felder.some((x) => x.art === 'brocken')).toBe(true);
    expect(b.hp).toBe(vorher);
    // Er läuft aus dem Feld, bevor der Brocken einschlägt.
    b.eingabe.bz = 1;
    for (let i = 0; i < 32; i += 1) schritt(w, dt);
    expect(w.felder.some((x) => x.art === 'brocken')).toBe(false);
    expect(abstand(22, a.z + 8, b.x, b.z)).toBeGreaterThan(f.radius + b.r);
    expect(b.hp).toBe(vorher);
  });
});
