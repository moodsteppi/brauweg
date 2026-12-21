import { describe, expect, it } from 'vitest';

import { hatZeichen } from '../Zeichen';
import { AUTO, AUTOANGRIFFE, autoNr, autoPer } from './autoangriff';
import { BOT_AUTO_TREU, botSchritt, neuerBot } from './bot';
import { BONUS, ELEMENT_REIHE, type Element, VORRAT, zaehleHeld } from './elemente';
import { durchlass } from './laden';
import { rechneSicht } from './blick';
import { type Held, type Welt, E, KOMBO, PINGUIN, START_WAHL, STUFE_MAX, XP_ERSTE, anzahl, erzeugeWelt, heldMaxHp, heldReichweite, heldRuestung, heldSchaden, heldTakt, heldWerte, lerne, schritt, waehle, waehleAuto, xpBis } from './welt';

const DT = 1 / 30;
const zwei = (a?: Element, b?: Element): Welt =>
  erzeugeWelt(7, [
    { name: 'Anna', figur: 'basis', bot: false, ...(a ? { auto: a } : {}) },
    { name: 'Bert', figur: 'basis', bot: false, ...(b ? { auto: b } : {}) },
  ]);

/** Zwei Pinguine am Kartenrand, ohne Türme: Anna greift an, Bert hält still. */
function kampf(auto: Element, abstand = 3): { w: Welt; a: Held; b: Held } {
  const w = zwei(auto, 'eis');
  for (const t of w.tuerme) t.tot = true;
  const [a, b] = w.helden as [Held, Held];
  a.x = 22;
  a.z = -30;
  b.x = 22;
  b.z = -30 + abstand;
  b.angriffUhr = 9999;
  a.eingabe.zielId = b.id;
  rechneSicht(w);
  return { w, a, b };
}

/** Laufen lassen, bis Anna so oft getroffen hat. */
function bisTreffer(w: Welt, a: Held, n: number): void {
  for (let i = 0; i < 900 && a.autoTreffer < n; i += 1) schritt(w, DT);
  expect(a.autoTreffer).toBe(n);
}

describe('BroLegends: Stufe 0 und Startwahl (Tom, 19.12.2026)', () => {
  it('der Pinguin beginnt auf Stufe 0: keine Fähigkeit, kein Punkt, noch kein Auto-Angriff — mit den Werten von Stufe 1', () => {
    const w = zwei();
    const h = w.helden[0]!;
    expect([h.stufe, h.punkte, h.auto]).toEqual([0, 0, null]);
    expect(h.kit).toEqual(['', '', '', '']);
    expect(h.maxHp).toBe(PINGUIN.hp);
    expect(heldSchaden(h)).toBe(PINGUIN.schaden);
    // Ohne Punkt geht weder Draft noch Lernen.
    expect(waehle(w, h, 0, VORRAT.eis[0]![0]!)).toBe(false);
    expect(lerne(w, h, 0)).toBe(false);
  });

  it('solange gewählt wird, steht die Welt; haben alle gewählt, läuft sie sofort', () => {
    const w = zwei();
    const [a, b] = w.helden as [Held, Held];
    expect(w.startUhr).toBe(START_WAHL);
    for (let i = 0; i < 90; i += 1) schritt(w, DT);
    expect(w.zeit).toBe(0);
    expect(w.vasallen.length).toBe(0);
    expect(w.startUhr).toBeCloseTo(START_WAHL - 3, 1);
    expect(waehleAuto(w, a, 'feuer')).toBe(true);
    // Nur einmal, und nur einen der sechs.
    expect(waehleAuto(w, a, 'eis')).toBe(false);
    expect(a.auto).toBe('feuer');
    expect(waehleAuto(w, b, 'wasser' as Element)).toBe(false);
    schritt(w, DT);
    expect(w.zeit).toBe(0);
    expect(waehleAuto(w, b, 'tier')).toBe(true);
    schritt(w, DT);
    expect(w.startUhr).toBe(0);
    expect(w.zeit).toBeGreaterThan(0);
    // Danach ist die Wahl zu.
    expect(waehleAuto(w, b, 'eis')).toBe(false);
    expect(w.ereignisse.filter((e) => e.art === E.autoWahl).map((e) => [e.a, e.b])).toEqual([
      [0, autoNr('feuer')],
      [1, autoNr('tier')],
    ]);
  });

  it('niemand hält das Spiel auf: Nach 20 s bekommt jeder, der fehlt, einen zugelost', () => {
    const w = zwei();
    const [a, b] = w.helden as [Held, Held];
    expect(waehleAuto(w, a, 'erde')).toBe(true);
    for (let t = 0; t < START_WAHL - 0.5; t += DT) schritt(w, DT);
    expect(w.zeit).toBe(0);
    expect(b.auto).toBe(null);
    for (let t = 0; t < 1; t += DT) schritt(w, DT);
    expect(w.startUhr).toBe(0);
    expect(a.auto).toBe('erde');
    expect(ELEMENT_REIHE).toContain(b.auto);
    expect(w.zeit).toBeGreaterThan(0);
    expect(w.zeit).toBeLessThan(1);
  });

  it('Bots wählen sofort — meist den Auto-Angriff ihres Elements — und es geht ohne Warten los', () => {
    let treu = 0;
    const runden = 200;
    for (let saat = 1; saat <= runden; saat += 1) {
      const w = erzeugeWelt(saat, [
        { name: 'A', figur: 'basis', bot: true },
        { name: 'B', figur: 'basis', bot: true },
      ]);
      const bots = w.helden.map(() => neuerBot(w, 'dunkel'));
      bots.forEach((k, i) => botSchritt(w, w.helden[i]!, k, DT));
      for (const h of w.helden) {
        expect(h.auto).not.toBe(null);
        if (h.auto === 'dunkel') treu += 1;
      }
      schritt(w, DT);
      expect(w.startUhr).toBe(0);
      expect(w.zeit).toBeGreaterThan(0);
    }
    // 75 % nehmen ihr Element, vom Rest trifft es ein Sechstel zufällig.
    const erwartet = BOT_AUTO_TREU + (1 - BOT_AUTO_TREU) / 6;
    expect(treu / (2 * runden)).toBeGreaterThan(erwartet - 0.07);
    expect(treu / (2 * runden)).toBeLessThan(erwartet + 0.07);
  });

  it('Stufe 1 kostet eine halbe Welle; Stufe 2 und alles danach kommt, wann es immer kam', () => {
    expect(xpBis(0)).toBe(XP_ERSTE);
    expect(xpBis(0) + xpBis(1)).toBe(110);
    expect([2, 3, 4, 5, 6, 7, 8].map(xpBis)).toEqual([170, 230, 290, 350, 410, 470, 530]);
    expect(STUFE_MAX).toBe(9);
    // Auf der Lane (ohne Lager im Dschungel): Die erste Fähigkeit kommt kurz nach dem ersten Kontakt der Vasallen —
    // nach etwa einer halben Welle —, nie davor. Gemessen: 5 bis 14 s danach, Stufe 2 wie früher nach 13 bis 28 s.
    const w = erzeugeWelt(3, [
      { name: 'Anna', figur: 'basis', bot: false, auto: 'eis' },
      { name: 'Bert', figur: 'basis', bot: true, auto: 'eis' },
    ]);
    for (const m of w.monster) {
      m.tot = true;
      m.wiederUhr = 9999;
    }
    const bots = w.helden.map(() => neuerBot(w));
    const a = w.helden[0]!;
    let kontakt = -1;
    let gelesen = 0;
    let stufe1 = -1;
    for (let t = 0; t < 150 && stufe1 < 0; t += DT) {
      bots.forEach((k, i) => botSchritt(w, w.helden[i]!, k, DT));
      schritt(w, DT);
      for (const e of w.ereignisse) {
        if (e.nr <= gelesen) continue;
        gelesen = e.nr;
        if (kontakt < 0 && e.art === E.treffer && e.a >= 100) kontakt = w.zeit;
      }
      if (a.stufe >= 1) stufe1 = w.zeit;
    }
    expect(kontakt).toBeGreaterThan(0);
    expect(a.punkte).toBe(1);
    expect(stufe1 - kontakt).toBeGreaterThan(2);
    expect(stufe1 - kontakt).toBeLessThan(20);
  });
});

describe('BroLegends: die sechs Auto-Angriffe (Tom, 19.12.2026)', () => {
  it('jeder hat eigene Zahlen, ein eigenes Bild und gehört zu seinem Element', () => {
    const namen = new Set<string>();
    for (const e of ELEMENT_REIHE) {
      const a = AUTOANGRIFFE[e];
      expect(a.element).toBe(e);
      expect(a.id).toBe(`auto-${e}`);
      // Das gemalte Bild heißt wie die Kennung (bilder/faehigkeiten/auto-<element>.webp); bis es da ist, gilt die Zeichnung.
      expect(hatZeichen(a.id), a.id).toBe(true);
      namen.add(a.name);
      expect(a.nah).toBe(a.geschoss === null);
      expect(autoPer(autoNr(e))).toBe(e);
      const { a: h } = kampf(e);
      expect(heldSchaden(h)).toBe(a.schaden);
      expect(heldTakt(h)).toBeCloseTo(a.takt, 5);
      expect(heldReichweite(h)).toBe(a.reichweite);
      h.stufe = 5;
      expect(heldSchaden(h)).toBe(a.schaden + 4 * a.schadenJeStufe);
    }
    expect(namen.size).toBe(6);
    expect(autoPer(-1)).toBe(null);
    // Nur einer ist Nahkampf, und keiner ist in allem der Beste: Wer am härtesten trifft, reicht nicht am weitesten.
    expect(ELEMENT_REIHE.filter((e) => AUTOANGRIFFE[e].nah)).toEqual(['tier']);
    const dps = ELEMENT_REIHE.map((e) => AUTOANGRIFFE[e].schaden / AUTOANGRIFFE[e].takt);
    expect(Math.max(...dps.filter((_, i) => !AUTOANGRIFFE[ELEMENT_REIHE[i]!].nah)) / Math.min(...dps)).toBeLessThan(1.4);
  });

  it('der Auto-Angriff zählt für sein Element: mit einer Fähigkeit dazu gilt schon der Bonus ab 2', () => {
    const { a } = kampf('erde');
    expect(anzahl(a, 'erde')).toBe(1);
    expect(heldRuestung(a)).toBe(PINGUIN.ruestung);
    a.kit = [VORRAT.erde[0]![0]!, '', '', ''];
    expect(zaehleHeld(a).erde).toBe(2);
    expect(heldRuestung(a)).toBe(PINGUIN.ruestung + BONUS.erde.ruestung[2]);
  });

  it('Eissplitter: Jeder dritte Treffer unterkühlt', () => {
    const { w, a, b } = kampf('eis');
    bisTreffer(w, a, 2);
    expect(b.kalt).toBe(0);
    bisTreffer(w, a, 3);
    expect(b.kalt).toBe(AUTO.eis.kalt);
    expect(b.kaltUhr).toBeGreaterThan(0);
    expect(w.ereignisse.some((e) => e.art === E.auto && e.b === autoNr('eis'))).toBe(true);
  });

  it('Glutwurf: Der Treffer brennt nach, stapelt nicht und lässt einen stärkeren Brand in Ruhe; wer brennt, nimmt mehr', () => {
    const { w, a, b } = kampf('feuer');
    bisTreffer(w, a, 1);
    const dps = (AUTOANGRIFFE.feuer.schaden * AUTO.feuer.brandAnteil) / AUTO.feuer.brandDauer;
    expect(b.brand).toBeCloseTo(dps, 5);
    expect(b.brennt).toBeGreaterThan(0);
    const vorher = b.hp;
    bisTreffer(w, a, 2);
    // Der zweite Wurf trifft einen Brennenden: mehr Schaden, aber der Brand ist derselbe geblieben oder neu gesetzt — nie doppelt.
    expect(vorher - b.hp).toBeGreaterThan(AUTOANGRIFFE.feuer.schaden * KOMBO.angriffAufBrennend * durchlass(heldRuestung(b)) - 1);
    expect(b.brand).toBeCloseTo(dps * KOMBO.angriffAufBrennend, 5);
    // Ein stärkerer Brand (etwa Entzünden) wird nicht verlängert.
    b.brand = 60;
    b.brandUhr = 0.3;
    bisTreffer(w, a, 3);
    expect(b.brand === 60 || b.brandUhr <= AUTO.feuer.brandDauer).toBe(true);
    expect(b.brand === 60 ? b.brandUhr <= 0.3 : true).toBe(true);
  });

  it('Funkenschlag: Jeder vierte Treffer springt auf einen zweiten Gegner über', () => {
    const { w, a, b } = kampf('blitz');
    const m = w.monster[0]!;
    m.x = b.x + 2.5;
    m.z = b.z;
    m.heimX = m.x;
    m.heimZ = m.z;
    bisTreffer(w, a, 3);
    expect(m.hp).toBe(m.maxHp);
    bisTreffer(w, a, 4);
    for (let i = 0; i < 15; i += 1) schritt(w, DT);
    expect(m.maxHp - m.hp).toBeCloseTo(AUTOANGRIFFE.blitz.schaden * AUTO.blitz.sprungAnteil, 0);
    // Der übergesprungene Funke ist kein eigener Angriff: Er zählt nicht mit und springt nicht weiter.
    expect(a.autoTreffer).toBeLessThanOrEqual(5);
  });

  it('Flossenklatscher: Nahkampf — der Schlag sitzt sofort, heilt, und aus der Ferne trifft er nicht', () => {
    const { w, a, b } = kampf('tier');
    a.hp = a.maxHp - 300;
    const vorher = a.hp;
    for (let i = 0; i < 30 && a.autoTreffer < 1; i += 1) schritt(w, DT);
    expect(a.autoTreffer).toBe(1);
    expect(w.geschosse.length).toBe(0);
    const genommen = b.maxHp - b.hp;
    // Bis auf die Erholung eines Bildes.
    expect(genommen).toBeCloseTo(AUTOANGRIFFE.tier.schaden * durchlass(heldRuestung(b)), 0);
    expect(heldWerte(a).lebensraub).toBe(AUTO.tier.lebensraub);
    expect(a.hp - vorher).toBeGreaterThan((genommen * AUTO.tier.lebensraub) / 100);
    // Auf sieben Meter Abstand: Ohne gehaltenen Knopf bleibt er stehen und trifft nicht.
    const fern = kampf('tier', 7);
    for (let i = 0; i < 60; i += 1) schritt(fern.w, DT);
    expect(fern.a.autoTreffer).toBe(0);
    expect(fern.b.hp).toBe(fern.b.maxHp);
  });

  it('Kieselwurf: Türme nehmen mehr als von jedem anderen Wurf', () => {
    const turmSchaden = (auto: Element): number => {
      const w = zwei(auto, 'eis');
      const a = w.helden[0]!;
      const t = w.tuerme.find((x) => x.team === 1 && x.stufe === 0)!;
      a.x = t.x;
      a.z = t.z - 5;
      a.eingabe.zielId = t.id;
      a.eingabe.angriff = true;
      for (let i = 0; i < 120 && t.hp === t.maxHp; i += 1) schritt(w, DT);
      return (t.maxHp - t.hp) / heldSchaden(a);
    };
    expect(turmSchaden('eis')).toBeCloseTo(0.6, 5);
    expect(turmSchaden('erde')).toBeCloseTo(0.6 * AUTO.erde.bauten, 5);
  });

  it('Schattenbiss: Jeder Treffer heilt um einen Teil des Schadens', () => {
    const { w, a, b } = kampf('dunkel');
    a.hp = a.maxHp - 300;
    bisTreffer(w, a, 1);
    const genommen = b.maxHp - b.hp;
    // Dazu kommt nur die langsame Erholung (höchstens 14 Leben je Sekunde).
    expect(a.hp - (a.maxHp - 300)).toBeGreaterThan(genommen * AUTO.dunkel.heilung);
    expect(a.hp - (a.maxHp - 300)).toBeLessThan(genommen * AUTO.dunkel.heilung + 20);
    expect(heldMaxHp(a)).toBe(PINGUIN.hp);
  });

  it('die ersten vier Minuten von Stufe 0 an: Bots wählen, greifen mit ihrem Auto-Angriff an, steigen auf und draften', () => {
    const w = erzeugeWelt(11, [
      { name: 'A', figur: 'basis', bot: true },
      { name: 'B', figur: 'basis', bot: true },
    ]);
    const bots = [neuerBot(w, 'tier'), neuerBot(w, 'eis')];
    for (let t = 0; t < 4 * 60 && !w.ausgang; t += DT) {
      bots.forEach((k, i) => botSchritt(w, w.helden[i]!, k, DT));
      schritt(w, DT);
    }
    for (const h of w.helden) {
      expect(h.auto).not.toBe(null);
      expect(h.stufe).toBeGreaterThanOrEqual(2);
      expect(h.kit[0]).not.toBe('');
      expect(h.autoTreffer).toBeGreaterThan(10);
    }
  }, 20000);
});
