// @vitest-environment node
import { describe, expect, it } from 'vitest';

import { BODEN, FEST, freieSicht, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { Flaeche, Punkt, Punkt3, SpielArt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Anflug, endlage, FLUG, flug, flugziel, imBlick, waendeOben, type Flugauftrag } from './anflug';
import { bodenhoehe, tiefe } from './ebene';
import { Alienkamera, kurz, richtungAus, type Kameralage } from './kamera';

const SPIELE = Object.keys(STATIONEN) as SpielArt[];
/** Hochkant am Handy, quer am Handy, am großen Bildschirm und beinahe quadratisch. */
const SEITEN = [390 / 844, 844 / 390, 16 / 9, 1.1] as const;
const BILD = 1 / 60;
/** Deren Werkfeld liegt am Boden, in der Erde oder auf dem Topf. */
const LIEGT: ReadonlySet<SpielArt> = new Set(['socken', 'katze', 'suppe', 'nagler', 'schwerkraft', 'harpune']);
/** Vor ihnen schaut sie in die andere Richtung als über dem Haus. */
const HERUM: ReadonlySet<SpielArt> = new Set(['fernseher', 'harz', 'dornen', 'biber']);
const abstand = (a: Punkt3, b: Punkt3): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/** Die Spielkamera, wie sie über dieser Hand zur Ruhe gekommen ist. */
function spielkamera(hand: Punkt, seiten: number, wie: { uebersicht?: boolean; eng?: boolean } = {}): Kameralage {
  const k = new Alienkamera();
  Object.assign(k, wie);
  let l = k.bild(0, hand, seiten);
  for (let i = 0; i < 180; i++) l = k.bild(BILD, hand, seiten);
  return l;
}
/** Von wo man überall losfliegt: genau darüber, wie am Anfang der Runde, vom Rand der Reichweite, mit dem Stick und aus der Übersicht. */
function* anfaenge(spiel: SpielArt, seiten: number): Generator<{ name: string; von: Kameralage }> {
  const s = STATIONEN[spiel];
  yield { name: 'davor', von: spielkamera(s, seiten) };
  yield { name: 'stick', von: spielkamera(s, seiten, { eng: true }) };
  yield { name: 'übersicht', von: spielkamera(s, seiten, { uebersicht: true }) };
  for (let i = 0; i < 6; i++) {
    const hand = { x: s.x + Math.sin(i * 1.05) * WEG.reichweite, z: s.z + Math.cos(i * 1.05) * WEG.reichweite };
    if (freieSicht(hand, s)) yield { name: `rand ${i}`, von: spielkamera(hand, seiten) };
  }
}
const faelle = function* (): Generator<{ was: string; spiel: SpielArt; seiten: number; von: Kameralage; ende: Kameralage }> {
  for (const spiel of SPIELE) for (const seiten of SEITEN) for (const { name, von } of anfaenge(spiel, seiten)) yield { was: `${spiel} ${seiten.toFixed(2)} ${name}`, spiel, seiten, von, ende: endlage(spiel, seiten) };
};
const erwarteGleich = (a: Kameralage, b: Kameralage, was: string): void => {
  expect(abstand(a.ort, b.ort), was).toBeLessThan(1e-6);
  expect(Math.abs(kurz(a.gier - b.gier)), was).toBeLessThan(1e-9);
  expect(a.neigung, was).toBeCloseTo(b.neigung, 9);
  expect(a.oeffnung, was).toBeCloseTo(b.oeffnung, 6);
};
/** Steckt die Kamera in etwas, das fest dasteht? Mit so viel Luft ringsum, dass auch keine Ecke des Bildes hineinragt. Verglichen wird in den Höhen des Kerns: In der Garage liegt das Bild tiefer. */
const LUFT = 0.35;
const stecktIn = (ort: Punkt3): Flaeche | undefined => { const p = { ...ort, y: ort.y + tiefe(ort) }; return FEST.find((f) => f.id !== BODEN.id && Math.abs(p.x - f.x) < f.b / 2 + LUFT && Math.abs(p.z - f.z) < f.t / 2 + LUFT && p.y < f.y + LUFT && p.y > f.y - f.dicke - LUFT); };

describe('Der Flug zum Kaputten', () => {
  it('beginnt genau bei der alten Kamera und endet frontal und nah davor', () => {
    for (const { was, spiel, seiten, von, ende } of faelle()) {
      const ziel = flugziel(spiel, seiten);
      erwarteGleich(flug(von, spiel, seiten, 0), von, was);
      erwarteGleich(flug(von, spiel, seiten, 1), ende, was);
      // Es ist das, was an dieser Station steht, genau in der Bildmitte und näher als vorher.
      const weit = abstand(ende.ort, ziel), r = richtungAus(ende.gier, ende.neigung);
      expect(Math.hypot(ziel.x - STATIONEN[spiel].x, ziel.z - STATIONEN[spiel].z), was).toBeLessThan(6.5);
      expect(abstand({ x: ende.ort.x + r.x * weit, y: ende.ort.y + r.y * weit, z: ende.ort.z + r.z * weit }, ziel), was).toBeLessThan(1e-6);
      expect(weit, was).toBeLessThan(10.5);
      expect(weit, was).toBeLessThan(abstand(von.ort, ziel) / 2);
      // Frontal: Nur was am Boden liegt, sieht man von schräg oben. Die Motorplatte lehnt sich zurück wie eine Haube, und die Kamera schaut hinein.
      if (!LIEGT.has(spiel)) expect(ende.neigung, was).toBeLessThan(spiel === 'motor' ? 0.55 : 0.3);
      expect(ende.oeffnung, `${was} ${seiten}`).toBeLessThanOrEqual(72);
    }
  });

  it('springt zwischen zwei Bildern nie, dreht sich ruhig und fährt weich an und weich ein', () => {
    for (const { was, spiel, seiten, von } of faelle()) {
      const ziel = flugziel(spiel, seiten), n = Math.round(FLUG.zurueck / BILD);
      let alt = von, tempo = 0;
      for (let i = 1; i <= n; i++) {
        const l = flug(von, spiel, seiten, i / n), weg = abstand(l.ort, alt.ort), nah = abstand(alt.ort, ziel);
        // Gemessen an der Entfernung zum Ziel: So weit wandert, was man ansieht.
        expect(weg / nah, `${was} Bild ${i}`).toBeLessThan(0.15);
        // Schaut sie steil hinunter, dreht dieselbe Gier das Bild weniger. Zum Fernseher und im Wildgarten muss sie ganz herum.
        expect(Math.abs(kurz(l.gier - alt.gier)) * Math.cos(l.neigung), `${was} Bild ${i}`).toBeLessThan(HERUM.has(spiel) ? 0.1 : 0.075);
        expect(Math.abs(l.neigung - alt.neigung), `${was} Bild ${i}`).toBeLessThan(0.075);
        expect(l.oeffnung / alt.oeffnung, `${was} Bild ${i}`).toBeLessThan(1.06);
        if (i <= 2 || i > n - 2) expect(weg / nah, `${was} Bild ${i}`).toBeLessThan(0.005);
        // Auch das Tempo springt nicht.
        expect(Math.abs(weg / nah - tempo), `${was} Bild ${i}`).toBeLessThan(0.02);
        tempo = weg / nah; alt = l;
      }
    }
  });

  it('bleibt über dem Boden und fliegt durch keine Mauer und kein Möbel, sondern darüber hinweg', () => {
    const drin: string[] = [];
    for (const { was, spiel, seiten, von } of faelle()) for (let i = 0; i <= 120; i++) {
      const { ort } = flug(von, spiel, seiten, i / 120), f = stecktIn(ort);
      if (f || ort.y < bodenhoehe(ort) + 0.8) drin.push(`${was} ${i}: ${f?.id ?? 'boden'} (${ort.x.toFixed(1)} ${ort.y.toFixed(1)} ${ort.z.toFixed(1)})`);
    }
    expect(drin.slice(0, 40)).toEqual([]);
  });

  it('der Gegenstand wandert im Bild stetig zur Mitte und rutscht unterwegs nie hinaus', () => {
    for (const { was, spiel, seiten, von } of faelle()) {
      let vorher = Infinity;
      for (let i = 0; i <= 60; i++) {
        const l = flug(von, spiel, seiten, i / 60), { quer, hoch, tief } = imBlick(l, flugziel(spiel, seiten)), rand = Math.tan((l.oeffnung * Math.PI) / 360);
        // 0 in der Mitte, 1 am Rand. Mancher Gegenstand liegt beim Losfliegen noch draußen; auf halbem Weg ist jeder drin.
        const weit = Math.max(Math.abs(hoch) / rand, Math.abs(quer) / (rand * seiten));
        expect(tief, `${was} ${i}`).toBeGreaterThan(0);
        // Was fast unter ihr liegt, darf auf dem Bogen einen Hauch zurückweichen (UNTER_IHR in anflug.ts).
        expect(weit, `${was} ${i}`).toBeLessThanOrEqual(vorher + (was.endsWith('übersicht') && HERUM.has(spiel) ? 0.05 : 1e-6));
        if (i >= 30) expect(weit, `${was} ${i}`).toBeLessThan(0.7);
        vorher = weit;
      }
      expect(vorher, was).toBeLessThan(1e-6);
    }
  });
});

describe('Die Kamera, während das Alien repariert', () => {
  const S = 844 / 390, HAND = { x: 41, z: 6 }, SPIELT = spielkamera(HAND, S);
  const auftrag = (stufe: Flugauftrag['stufe'], seit: number, spiel: SpielArt = 'kabel'): Flugauftrag => ({ stufe, spiel, seit });
  /** So viele Bilder lang, bis `fertig` gilt. */
  function bis(a: Anflug, p: (s: number) => Flugauftrag | null, spiel: (i: number) => Kameralage, alt: Kameralage, fertig: () => boolean): { s: number; l: Kameralage; weitester: number } {
    let l = alt, weitester = 0;
    for (let i = 1; i < 400; i++) {
      const neu = a.bild(BILD, p((i - 1) * BILD), spiel(i), l, S);
      weitester = Math.max(weitester, abstand(neu.ort, l.ort));
      l = neu;
      if (fertig()) return { s: i * BILD, l, weitester };
    }
    throw new Error('kommt nie an');
  }

  it('ohne Auftrag ist es immer die Spielkamera', () => {
    const a = new Anflug();
    expect(a.bild(BILD, null, SPIELT, null, S)).toBe(SPIELT);
    expect([a.vor, a.unterwegs, a.da, a.waende]).toEqual([null, false, false, 0]);
  });

  it('fliegt vom letzten Bild aus los, auch wenn die Spielkamera inzwischen woanders stünde, und ist da, bevor das Spiel beginnt', () => {
    const a = new Anflug(), woanders = spielkamera(STATIONEN.kabel, S), erstes = a.bild(BILD, auftrag('geht', 0), woanders, SPIELT, S);
    expect(abstand(erstes.ort, SPIELT.ort)).toBeLessThan(0.01);
    expect([a.vor, a.unterwegs, a.da]).toEqual(['kabel', true, false]);
    const { s, l } = bis(a, (seit) => auftrag('geht', seit), () => woanders, erstes, () => a.da);
    erwarteGleich(l, endlage('kabel', S), 'am Ende');
    expect(s).toBeCloseTo(FLUG.hin, 1);
    expect([a.vor, a.unterwegs, a.waende]).toEqual(['kabel', false, 1]);
    // Und dort bleibt sie, solange es repariert.
    erwarteGleich(a.bild(BILD, auftrag('weg', 5), woanders, l, S), l, 'beim Spielen');
  });

  it('kommt die Meldung spät, fliegt sie schneller, aber sie springt auch dann nicht', () => {
    for (const [p, dauer] of [[auftrag('geht', 0.3), FLUG.hin - 0.3], [auftrag('geht', 1.4), FLUG.eilig], [auftrag('weg', 6), FLUG.eilig]] as const) {
      const a = new Anflug(), { s } = bis(a, () => p, () => SPIELT, SPIELT, () => a.da);
      expect(s).toBeCloseTo(dauer, 1);
    }
  });

  it('bleibt stehen, bis das Ergebnis gelesen und die Leiste zu ist, und kommt genau dort an, wo die Spielkamera inzwischen ist', () => {
    const a = new Anflug(), hin = bis(a, (s) => auftrag('geht', s), () => SPIELT, SPIELT, () => a.da);
    // Die Hand wird schon wieder geführt, während die Kamera noch fliegt.
    const spiel = (i: number): Kameralage => ({ ...SPIELT, ort: { ...SPIELT.ort, x: SPIELT.ort.x + i * 0.02 } });
    let n = 0;
    const her = bis(a, (s) => auftrag('kommt', s), (i) => spiel((n = i)), hin.l, () => a.vor === null);
    erwarteGleich(her.l, spiel(n), 'wieder da');
    expect(her.s).toBeCloseTo(FLUG.zurueckAb + FLUG.zurueck, 1);
    expect(FLUG.zurueck).toBeLessThan(FLUG.hin);
    // Kein Bild springt, weder beim Losfliegen noch beim Ankommen.
    expect(her.weitester).toBeLessThan(abstand(SPIELT.ort, endlage('kabel', S).ort) * 0.12);
  });

  it('bricht das Alien ab oder ist die Runde vorbei, fliegt sie auch ohne Auftrag heim', () => {
    const a = new Anflug(), hin = bis(a, (s) => auftrag('geht', s), () => SPIELT, SPIELT, () => a.da);
    expect(bis(a, () => null, () => SPIELT, hin.l, () => a.vor === null).s).toBeCloseTo(FLUG.zurueck, 1);
  });

  it('auch das Licht wandert mit, statt zu springen, und ist am Ende um das Kaputte', () => {
    const a = new Anflug(), um = { ...HAND, weit: 7 };
    a.bild(BILD, null, SPIELT, null, S);
    let alt = a.licht(um, S), l = SPIELT;
    const mit = (p: Flugauftrag, ort: typeof um): void => { l = a.bild(BILD, p, SPIELT, l, S); const neu = a.licht(ort, S); expect(Math.hypot(neu.x - alt.x, neu.z - alt.z)).toBeLessThan(0.6); expect(Math.abs(neu.weit - alt.weit)).toBeLessThan(0.3); alt = neu; };
    // Mit der Reparatur springt die Hand an ihre Stelle.
    for (let i = 0; i < 80; i++) mit(auftrag('geht', i * BILD), { ...STATIONEN.kabel, weit: 7 });
    expect(Math.hypot(alt.x - flugziel('kabel', S).x, alt.z - flugziel('kabel', S).z)).toBeLessThan(1e-9);
    for (let i = 0; i < 130; i++) mit(auftrag('kommt', i * BILD), { ...STATIONEN.kabel, weit: 7 });
    expect(alt).toEqual({ ...STATIONEN.kabel, weit: 7 });
  });

  it('wer weniger Bewegung will, sieht keinen Flug: ein Schritt, den die Szene überblendet', () => {
    const a = new Anflug(true);
    expect(a.blendet(null)).toBe(false);
    expect(a.blendet(auftrag('geht', 0))).toBe(true);
    let l = a.bild(BILD, auftrag('geht', 0), SPIELT, SPIELT, S);
    erwarteGleich(l, endlage('kabel', S), 'gleich da');
    expect([a.da, a.waende, a.blendet(auftrag('geht', 0.1))]).toEqual([false, 1, false]);
    // Die Leiste wartet, bis die Blende vorbei ist.
    expect(bis(a, (s) => auftrag('geht', s), () => SPIELT, l, () => a.da).s).toBeLessThanOrEqual(FLUG.blende + BILD);
    expect([a.blendet(auftrag('kommt', 0.2)), a.blendet(auftrag('kommt', FLUG.zurueckAb))]).toEqual([false, true]);
    l = a.bild(BILD, auftrag('kommt', FLUG.zurueckAb), SPIELT, l, S);
    expect([l, a.waende]).toEqual([SPIELT, 0]);
  });

  it('Flug und Leiste passen in die Stufen des Servers: Es geht keine Spielzeit verloren', () => {
    // So lange geht die Leiste auf (minispiele.css).
    expect(FLUG.hin + 0.25).toBeLessThanOrEqual(WEG.dauer.geht);
    expect(FLUG.zurueckAb + FLUG.zurueck).toBeLessThanOrEqual(WEG.dauer.kommt);
  });

  it('die Wände wachsen erst, wenn sie über ihnen ist, und ohne Sprung', () => {
    expect([waendeOben(0), waendeOben(0.3), waendeOben(1)]).toEqual([0, 0, 1]);
    for (let i = 1, n = FLUG.zurueck / BILD; i <= n; i++) expect(waendeOben(i / n) - waendeOben((i - 1) / n)).toBeLessThan(0.07);
  });
});
