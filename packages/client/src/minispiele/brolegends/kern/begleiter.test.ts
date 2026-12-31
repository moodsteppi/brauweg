import { describe, expect, it } from 'vitest';

import { ANZAHL, BEGLEITER, BISS_HEILT, BRAND_ANTEIL, RANG_FAKTOR, SCHLUEPFEN, istBegleiter, istBegleiterTyp } from './begleiter';
import { rechneSicht } from './blick';
import { botSchritt, neuerBot } from './bot';
import { elementVon, platzVon, zaehleHeld } from './elemente';
import { FAEHIGKEITEN } from './faehigkeiten';
import { GEGENSTAENDE, gegenstandNr } from './laden';
import { type Held, type Welt, E, erzeugeWelt, nutze, rufeBegleiter, schade, schritt, wirke } from './welt';

const DT = 1 / 30;

/** Zwei Pinguine am Kartenrand, ohne Türme, schon im Kampf (Stufe 9, Auto-Angriff gewählt). */
function feld(abstand = 4): { w: Welt; a: Held; b: Held } {
  const w = erzeugeWelt(7, [
    { name: 'Anna', figur: 'basis', bot: false, auto: 'erde' },
    { name: 'Bert', figur: 'basis', bot: false, auto: 'eis' },
  ]);
  for (const t of w.tuerme) t.tot = true;
  for (const m of w.monster) {
    m.tot = true;
    m.wiederUhr = 9999;
  }
  const [a, b] = w.helden as [Held, Held];
  for (const h of [a, b]) {
    h.stufe = 9;
    h.angriffUhr = 9999;
  }
  a.x = 22;
  a.z = -30;
  b.x = 22;
  b.z = -30 + abstand;
  rechneSicht(w);
  return { w, a, b };
}
function gib(h: Held, platz: number, id: string, rang = 1): void {
  const kit = [...h.kit];
  kit[platz] = id;
  h.kit = kit;
  h.rang[platz] = rang;
}
const laufe = (w: Welt, sekunden: number): void => {
  for (let t = 0; t < sekunden; t += DT) schritt(w, DT);
};
const begleiter = (w: Welt): Welt['vasallen'] => w.vasallen.filter((v) => istBegleiterTyp(v.typ));

describe('BroLegends: Begleiter (Tom, 19.12.2026)', () => {
  it('die drei Fähigkeiten liegen im richtigen Element und Platz', () => {
    expect([elementVon('wurzelbrut'), platzVon('wurzelbrut')]).toEqual(['erde', 1]);
    expect([elementVon('moewen'), platzVon('moewen')]).toEqual(['tier', 1]);
    expect([elementVon('schneemann'), platzVon('schneemann')]).toEqual(['eis', 2]);
    // Hinten angehängt: Die Nummern der alten Fähigkeiten (so reist das Kit durch den Funk) bleiben.
    expect(FAEHIGKEITEN.slice(-5).map((f) => f.id)).toEqual(['wurzelbrut', 'moewen', 'schneemann', 'irrlichter', 'fledermaeuse']);
    expect([elementVon('fledermaeuse'), platzVon('fledermaeuse')]).toEqual(['dunkel', 0]);
    expect([elementVon('irrlichter'), platzVon('irrlichter')]).toEqual(['feuer', 1]);
  });

  it('ein Begleiter ist eine echte Einheit: Er hat Leben, lässt sich erschlagen und gibt nur wenig', () => {
    const { w, a, b } = feld();
    const k = rufeBegleiter(w, a, 'krabbe', 22, -28, 1);
    expect(istBegleiter(k)).toBe(true);
    expect([k.team, k.herr, k.hp, k.rest]).toEqual([a.team, a.id, BEGLEITER.krabbe.hp, BEGLEITER.krabbe.dauer]);
    const muenzen = b.muenzen;
    const kills = b.vasallen;
    schade(w, k, 9999, b.id);
    expect(k.tot).toBe(true);
    expect(b.muenzen - muenzen).toBeCloseTo(BEGLEITER.krabbe.lohn, 5);
    // Kein Vasall der Welle: Er zählt nicht als erlegter Vasall.
    expect(b.vasallen).toBe(kills);
    schritt(w, DT);
    expect(begleiter(w)).toHaveLength(0);
  });

  it('er verschwindet, wenn seine Zeit um ist — und Krabben und Möwen gehen mit ihrem Pinguin', () => {
    const { w, a, b } = feld(30);
    rufeBegleiter(w, a, 'krabbe', 22, -28, 1);
    rufeBegleiter(w, a, 'schneemann', 24, -28, 1);
    laufe(w, BEGLEITER.krabbe.dauer - 0.5);
    expect(begleiter(w).map((v) => v.typ)).toEqual(['krabbe', 'schneemann']);
    laufe(w, 1);
    expect(begleiter(w).map((v) => v.typ)).toEqual(['schneemann']);
    laufe(w, BEGLEITER.schneemann.dauer - BEGLEITER.krabbe.dauer);
    expect(begleiter(w)).toHaveLength(0);
    // Stirbt der Pinguin, sind seine Möwen weg; niemand bekommt etwas dafür.
    rufeBegleiter(w, a, 'moewe', a.x, a.z, 1);
    const muenzen = b.muenzen;
    a.engelUhr = 0;
    schade(w, a, 99999, -1);
    expect(a.tot).toBe(true);
    laufe(w, 0.2);
    expect(begleiter(w)).toHaveLength(0);
    expect(b.muenzen - muenzen).toBeLessThan(BEGLEITER.moewe.lohn + 1);
  });

  it('Türme schießen auf Begleiter wie auf Vasallen', () => {
    const w = erzeugeWelt(7, [
      { name: 'Anna', figur: 'basis', bot: false, auto: 'erde' },
      { name: 'Bert', figur: 'basis', bot: false, auto: 'eis' },
    ]);
    const a = w.helden[0]!;
    const t = w.tuerme.find((x) => x.team === 1 && x.stufe === 0)!;
    a.x = t.x;
    a.z = t.z - 20;
    const k = rufeBegleiter(w, a, 'schneemann', t.x, t.z - 5, 1);
    laufe(w, 2.5);
    expect(k.hp).toBeLessThan(k.maxHp);
  });

  it('Wurzelbrut: Wurzeln halten fest und schaden, dann kommen drei Holzkrabben und kämpfen', () => {
    const { w, a, b } = feld();
    gib(a, 1, 'wurzelbrut');
    const f = FAEHIGKEITEN.find((x) => x.id === 'wurzelbrut')!;
    expect(wirke(w, a, 1, { x: b.x, z: b.z, id: -1 })).toBe(true);
    // Erst die Wirkzeit: Noch ist nichts da.
    laufe(w, f.wirkzeit - 0.1);
    expect(begleiter(w)).toHaveLength(0);
    expect(b.wurzel).toBe(0);
    laufe(w, 0.2);
    expect(b.wurzel).toBeGreaterThan(0);
    expect(b.hp).toBeLessThan(b.maxHp);
    const krabben = begleiter(w);
    expect(krabben).toHaveLength(ANZAHL.wurzelbrut);
    expect(krabben.every((k) => k.typ === 'krabbe' && k.herr === a.id && k.team === a.team)).toBe(true);
    // Solange sie schlüpfen, tun sie nichts; danach beißen sie zu.
    const nachWurzeln = b.hp;
    laufe(w, SCHLUEPFEN - 0.2);
    expect(b.hp).toBeGreaterThanOrEqual(nachWurzeln - 1);
    laufe(w, 3);
    expect(nachWurzeln - b.hp).toBeGreaterThan(BEGLEITER.krabbe.schaden * 3);
    // Rang 3: zähere, stärkere Krabben.
    const hoch = rufeBegleiter(w, a, 'krabbe', 22, -28, 3);
    expect(hoch.hp).toBe(Math.round(BEGLEITER.krabbe.hp * RANG_FAKTOR[2]));
    expect(hoch.kraft).toBeCloseTo(BEGLEITER.krabbe.schaden * RANG_FAKTOR[2], 5);
  });

  it('Krabben laufen ihrem Pinguin nach und bleiben an der Leine', () => {
    const { w, a, b } = feld(40);
    const k = rufeBegleiter(w, a, 'krabbe', a.x, a.z + 1, 1);
    a.eingabe.bx = 0;
    a.eingabe.bz = 1;
    const start = a.z;
    laufe(w, 3);
    expect(a.z - start).toBeGreaterThan(10);
    expect(Math.hypot(k.x - a.x, k.z - a.z)).toBeLessThan(4);
    expect(Math.hypot(k.x - b.x, k.z - b.z)).toBeGreaterThan(BEGLEITER.krabbe.leine);
    expect(b.hp).toBe(b.maxHp);
  });

  it('Was eine Krabbe erschlägt, hat ihr Pinguin erschlagen', () => {
    const { w, a, b } = feld(3);
    rufeBegleiter(w, a, 'krabbe', b.x + 0.5, b.z - 1, 1).phase = 0;
    b.hp = 5;
    b.engelUhr = 0;
    laufe(w, 2);
    expect(b.tot).toBe(true);
    expect(a.kills).toBe(1);
  });

  it('Möwenschwarm: Drei Möwen kreisen und stürzen sich nur auf Gegner, die nahe kommen', () => {
    const fern = feld(14);
    gib(fern.a, 1, 'moewen');
    expect(wirke(fern.w, fern.a, 1, { x: fern.a.x, z: fern.a.z, id: -1 })).toBe(true);
    laufe(fern.w, 3);
    const moewen = begleiter(fern.w);
    expect(moewen).toHaveLength(ANZAHL.moewen);
    expect(fern.b.hp).toBe(fern.b.maxHp);
    // Sie bleiben auf ihrer Bahn um den Pinguin.
    for (const m of moewen) expect(Math.hypot(m.x - fern.a.x, m.z - fern.a.z)).toBeLessThan(BEGLEITER.moewe.leine + 1);

    const nah = feld(4);
    gib(nah.a, 1, 'moewen');
    wirke(nah.w, nah.a, 1, { x: nah.a.x, z: nah.a.z, id: -1 });
    laufe(nah.w, 4);
    const f = FAEHIGKEITEN.find((x) => x.id === 'moewen')!;
    expect(nah.b.maxHp - nah.b.hp).toBeGreaterThan(f.schaden[0] * 2);
    expect(nah.w.ereignisse.some((e) => e.art === E.treffer)).toBe(true);
  });

  it('Irrlichter: Drei kreisen; kommt ein Gegner nahe, fliegt eins hin, platzt und brennt nach — jedes nur einmal', () => {
    const fern = feld(14);
    gib(fern.a, 1, 'irrlichter');
    expect(wirke(fern.w, fern.a, 1, { x: fern.a.x, z: fern.a.z, id: -1 })).toBe(true);
    laufe(fern.w, 3);
    expect(begleiter(fern.w).map((v) => v.typ)).toEqual(['irrlicht', 'irrlicht', 'irrlicht']);
    expect(fern.b.hp).toBe(fern.b.maxHp);
    // Nach ihrer Zeit sind sie weg, auch ohne Gegner.
    laufe(fern.w, BEGLEITER.irrlicht.dauer);
    expect(begleiter(fern.w)).toHaveLength(0);

    const nah = feld(3.5);
    gib(nah.a, 1, 'irrlichter');
    wirke(nah.w, nah.a, 1, { x: nah.a.x, z: nah.a.z, id: -1 });
    laufe(nah.w, 1.2);
    // Das erste ist geplatzt: Schaden, Brand, und es ist nicht mehr da.
    expect(nah.b.hp).toBeLessThan(nah.b.maxHp);
    expect(nah.b.brandUhr).toBeGreaterThan(0);
    expect(begleiter(nah.w).length).toBeLessThan(ANZAHL.irrlichter);
    laufe(nah.w, 4);
    expect(begleiter(nah.w)).toHaveLength(0);
    const f = FAEHIGKEITEN.find((x) => x.id === 'irrlichter')!;
    // Drei Treffer, jeder von der Rüstung gedämpft, dazu das Nachbrennen: mehr als zwei volle Treffer, nie mehr als drei mit vollem Brand.
    const weg = nah.b.maxHp - nah.b.hp;
    expect(weg).toBeGreaterThan(f.schaden[0] * 2);
    expect(weg).toBeLessThan(f.schaden[0] * 3 * (1 + BRAND_ANTEIL) + 1);
  });

  it('Fledermausschwarm: fliegt hinaus und zurück, beißt hin und her je einmal und heilt bei der Heimkehr', () => {
    const { w, a, b } = feld(5);
    gib(a, 0, 'fledermaeuse');
    a.hp = a.maxHp - 400;
    const f = FAEHIGKEITEN.find((x) => x.id === 'fledermaeuse')!;
    expect(wirke(w, a, 0, { x: b.x, z: b.z, id: -1 })).toBe(true);
    laufe(w, f.wirkzeit + 0.6);
    // Auf dem Hinweg ein Biss — nicht mehrere, obwohl der Schwarm durch den Gegner hindurchfliegt.
    const einBiss = b.maxHp - b.hp;
    expect(einBiss).toBeGreaterThan(f.schaden[0] * 0.8);
    expect(einBiss).toBeLessThan(f.schaden[0] + 1);
    expect(begleiter(w).map((v) => v.typ)).toEqual(['fledermaus']);
    const vorHeimkehr = a.hp;
    laufe(w, 2.5);
    // Zurück: der zweite Biss, der Schwarm ist weg, und der Pinguin ist um die Hälfte des Schadens geheilt.
    const beide = b.maxHp - b.hp;
    expect(beide).toBeGreaterThan(einBiss * 1.8);
    expect(beide).toBeLessThan(einBiss * 2 + 30);
    expect(begleiter(w)).toHaveLength(0);
    expect(a.hp - vorHeimkehr).toBeGreaterThan(einBiss * 2 * BISS_HEILT - 1);

    // Wer den Schwarm abschießt, nimmt dem Pinguin die Heilung.
    const zwei = feld(5);
    gib(zwei.a, 0, 'fledermaeuse');
    zwei.a.hp = zwei.a.maxHp - 400;
    wirke(zwei.w, zwei.a, 0, { x: zwei.b.x, z: zwei.b.z, id: -1 });
    laufe(zwei.w, f.wirkzeit + 0.6);
    const [schwarm] = begleiter(zwei.w);
    const vorher = zwei.a.hp;
    schade(zwei.w, schwarm!, 9999, zwei.b.id);
    laufe(zwei.w, 2.5);
    expect(zwei.a.hp - vorher).toBeLessThan(40);
  });

  it('Schneemann: Er steht, wirft Schneebälle und macht langsam', () => {
    const { w, a, b } = feld(9);
    gib(a, 2, 'schneemann');
    expect(wirke(w, a, 2, { x: a.x, z: a.z + 4, id: -1 })).toBe(true);
    laufe(w, 1);
    const [s] = begleiter(w);
    expect(s?.typ).toBe('schneemann');
    const ort = { x: s!.x, z: s!.z };
    laufe(w, 2.5);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(b.langsam).toBeGreaterThan(0);
    expect({ x: s!.x, z: s!.z }).toEqual(ort);
    expect(w.ereignisse.length).toBeGreaterThan(0);
  });

  it('wen ein Begleiter nicht sieht, den greift er nicht an (Busch und Nebel gelten)', () => {
    const { w, a, b } = feld(5);
    rufeBegleiter(w, a, 'schneemann', a.x, a.z + 1, 1);
    // Der Gegner ist für Annas Team unsichtbar: aus der Sicht nehmen, bevor gerechnet wird.
    b.unsichtbar = 99;
    laufe(w, 3);
    expect(b.hp).toBe(b.maxHp);
  });

  it('Krabbennest: ein Erde-Meisterstück, dessen Auslösen zwei Holzkrabben ruft', () => {
    const { w, a, b } = feld(4);
    const nr = gegenstandNr('krabbennest');
    expect(GEGENSTAENDE[nr]!.element).toBe('erde');
    // Hinten angehängt: Die Nummern der anderen Gegenstände bleiben.
    expect(nr).toBe(GEGENSTAENDE.length - 1);
    a.tasche = [nr, ...a.tasche.slice(1)];
    // Es zählt für Erde mit: Auto-Angriff Erde und das Nest sind schon Erde 2.
    expect(zaehleHeld(a).erde).toBe(2);
    expect(nutze(w, a, 0)).toBe(true);
    const krabben = begleiter(w);
    expect(krabben.map((k) => k.typ)).toEqual(Array.from({ length: ANZAHL.krabbennest }, () => 'krabbe'));
    expect(krabben[0]!.hp).toBe(Math.round(BEGLEITER.krabbe.hp * RANG_FAKTOR[2]));
    // Gleich noch einmal geht nicht: Es klingt ab.
    expect(nutze(w, a, 0)).toBe(false);
    laufe(w, 4);
    expect(b.hp).toBeLessThan(b.maxHp);
    expect(w.ereignisse.some((e) => e.art === E.nutze)).toBe(true);
  });

  it('Bots wirken die Begleiter-Fähigkeiten im Kampf', () => {
    for (const [id, platz] of [['wurzelbrut', 1], ['moewen', 1], ['schneemann', 2], ['irrlichter', 1], ['fledermaeuse', 0]] as const) {
      const { w, a, b } = feld(5);
      a.bot = true;
      a.angriffUhr = 0;
      gib(a, platz, id);
      const bot = neuerBot(w);
      for (let t = 0; t < 6 && begleiter(w).length === 0; t += DT) {
        botSchritt(w, a, bot, DT);
        schritt(w, DT);
        b.x = a.x;
        b.z = a.z + 5;
      }
      expect(begleiter(w).length, id).toBeGreaterThan(0);
    }
  });
});
