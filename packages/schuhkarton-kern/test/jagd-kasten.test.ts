/** Kästchen und Schlüssel: was ausgelost wird, wann sich ein Ausgang knacken lässt und was das Alien davon erfährt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, KAESTEN, KASTENMASS, freieSicht, istFrei, raumBei } from '../src/jagd/arena.js';
import { gedeckt } from '../src/jagd/deckung.js';
import type { Runde } from '../src/jagd/runde.js';
import { alleSchluessel } from '../src/jagd/tun.js';
import type { Menschenzahl, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, zahlenFuer } from '../src/jagd/werte.js';
import { HAUS, gemeldet, handUeber, knackeBis, ruesteAus, runde, rundeMitAlien, takte } from './jagd-hilfe.js';

const davor = (nr: number): Punkt3 => {
  const k = KAESTEN[nr]!, tief = KASTENMASS.t / 2 + 0.5;
  return [{ x: k.x, y: k.y, z: k.z + tief }, { x: k.x, y: k.y, z: k.z - tief }].find((o) => istFrei(o.x, o.y, o.z, HAUS))!;
};
/** Knackt dieses Kästchen mit allen Genannten bis zum Ende. */
function oeffne(r: Runde, nr: number, wer: readonly number[]): void {
  for (const sitz of wer) { versetze(r.welt.menschen[sitz - 1]!, davor(nr)); assert.ok(r.handeln(sitz, { art: 'tun' })); }
  knackeBis(r, wer, () => r.welt.kaesten[nr]!.zustand === 'offen');
}

test('ausgelost: So viele Kästchen, wie die Leute brauchen, sind zu, und jedes kommt gleich oft dran', () => {
  for (const menschen of [1, 2, 3, 4, 5] as const) {
    const zahlen = zahlenFuer(menschen), zu = new Map<number, number>(), n = 300;
    assert.ok(zahlen.schluessel < zahlen.kaesten && zahlen.kaesten <= KAESTEN.length, 'Mindestens eines darf man auslassen.');
    for (let s = 1; s <= n; s++) {
      const { kaesten, schluessel } = runde(menschen, s).welt;
      assert.deepEqual(schluessel, { da: 0, noetig: zahlen.schluessel });
      assert.equal(kaesten.filter((k) => k.zustand === 'zu').length, zahlen.kaesten);
      assert.ok(kaesten.every((k) => (k.zustand === 'zu' || k.zustand === 'leer') && k.riegel === zahlen.kastenRiegel && k.auf === 0));
      for (const k of kaesten) if (k.zustand === 'zu') zu.set(k.nr, (zu.get(k.nr) ?? 0) + 1);
    }
    const soll = (n * zahlen.kaesten) / KAESTEN.length;
    for (const { nr } of KAESTEN) assert.ok(Math.abs((zu.get(nr) ?? 0) - soll) <= Math.max(45, soll * 0.1), `${menschen} Menschen, Kästchen ${nr}: ${zu.get(nr)} statt ${soll}`);
  }
});

test('die Schlüssel zählen für alle, und erst mit dem letzten lässt sich ein Ausgang knacken', () => {
  const r = runde(2), { kaesten, schluessel, durchgaenge } = r.welt, klappe = DURCHGAENGE.find((d) => d.art === 'klappe')!;
  durchgaenge[klappe.nr]!.zustand = 'verriegelt';
  ruesteAus(r);
  schluessel.da = 0;
  const amAusgang = (): boolean => { versetze(r.welt.menschen[0]!, klappe.a); return r.handeln(1, { art: 'tun' }); };
  const zu = kaesten.filter((k) => k.zustand === 'zu').map((k) => k.nr);
  for (let i = 0; i < schluessel.noetig; i++) {
    assert.ok(!alleSchluessel(schluessel) && !amAusgang(), `${i} von ${schluessel.noetig}`);
    // Abwechselnd allein und zu zweit; es gibt trotzdem nur einen Schlüssel je Kästchen.
    oeffne(r, zu[i]!, i % 2 ? [1, 2] : [2]);
    assert.equal(schluessel.da, i + 1);
    assert.ok(r.welt.menschen.every((f) => f.tutAn === null || f.tutAn.art !== 'kasten'));
    r.schritt();
    assert.ok(r.welt.menschen.every((f) => f.knack === null && f.zustand === 'steht'));
  }
  assert.deepEqual(gemeldet(r, 'schluessel').map((e) => e.fehlen), Array.from({ length: schluessel.noetig }, (_, i) => schluessel.noetig - 1 - i));
  assert.ok(alleSchluessel(schluessel) && amAusgang());
  // Einer mehr schadet nicht. Er meldet sich mit -1: Gefeiert wird nur einmal, beim letzten nötigen.
  oeffne(r, zu[schluessel.noetig]!, [2]);
  const fehlen = gemeldet(r, 'schluessel').map((e) => e.fehlen);
  assert.ok(alleSchluessel(schluessel) && fehlen.at(-1) === -1);
  assert.equal(fehlen.filter((n) => n === 0).length, 1);
});

test('ein leeres und ein geplündertes Kästchen rührt niemand mehr an', () => {
  const r = runde(1), leer = r.welt.kaesten.find((k) => k.zustand === 'leer')!, zu = r.welt.kaesten.find((k) => k.zustand === 'zu')!;
  versetze(r.welt.menschen[0]!, davor(leer.nr));
  assert.equal(r.handeln(1, { art: 'tun' }), false);
  oeffne(r, zu.nr, [1]);
  r.schritt();
  assert.equal(r.handeln(1, { art: 'tun' }), false);
  takte(r, 5);
  assert.equal(r.welt.schluessel.da, 1);
});

/** So weit weg, und nichts ist dazwischen. Im Schrank, unter dem Bett und im Raumschiff findet es keine solche Stelle. */
const vonDort = (nr: number, weit: number): Punkt | undefined => {
  const k = KAESTEN[nr]!;
  return [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => ({ x: k.x + weit * dx!, z: k.z + weit * dz! })).find((p) => raumBei(p.x, p.z) && freieSicht(p, k) && !gedeckt(p, k));
};

test('das Alien weiß, wie viele Schlüssel da sind, aber nicht, wo gearbeitet wurde, bis es hinsieht', () => {
  for (const menschen of [1, 2, 3, 4, 5] as Menschenzahl[]) {
    const r = rundeMitAlien(menschen), { kaesten, schluessel } = r.welt, [a, b, c] = kaesten.filter((k) => k.zustand === 'zu' && [-0.2, 0.2].every((um) => vonDort(k.nr, ALIEN.licht + um))), riegel = a!.riegel, mensch = r.welt.menschen[0]!.sitz;
    Object.assign(a!, { zustand: 'offen', auf: riegel, fortschritt: 1 });
    Object.assign(b!, { auf: 1, fortschritt: 0.5 });
    schluessel.da = 1;
    const sicht = (sitz: number): Map<number, object> => new Map(r.sichtFuer(sitz).kaesten.map((k) => [k.nr, k]));
    for (const k of [a!, b!, c!]) for (const weit of [ALIEN.licht - 0.2, ALIEN.licht + 0.2]) {
      const seite = vonDort(k.nr, weit)!;
      r.welt.alien.hand = { ...seite, y: ALIEN.schweben };
      const offen = { nr: k.nr, zustand: k.zustand, riegel, auf: k.auf, fortschritt: k.fortschritt };
      assert.deepEqual(sicht(0).get(k.nr), weit < ALIEN.licht ? offen : { nr: k.nr, zustand: 'zu', riegel, auf: 0, fortschritt: 0 }, `Kästchen ${k.nr} aus ${weit} m`);
      assert.deepEqual(sicht(mensch).get(k.nr), offen);
    }
    assert.deepEqual(r.sichtFuer(0).schluessel, { da: 1, noetig: schluessel.noetig });
    // Welche von Anfang an leer dastehen, sieht jeder.
    for (const k of kaesten.filter((x) => x.zustand === 'leer')) assert.deepEqual(sicht(0).get(k.nr), sicht(mensch).get(k.nr));
  }
});

test('von Riegel und Schlüssel im Dunkeln erfährt es nur, was es hört', () => {
  for (const hell of [true, false]) {
    const r = rundeMitAlien(1), nr = r.welt.kaesten.find((k) => k.zustand === 'zu')!.nr, k = KAESTEN[nr]!;
    handUeber(r, hell ? { x: k.x, z: k.z + (k.z > 40 ? -3 : 3) } : { x: k.x < 34 ? 60 : 24, z: k.z < 23 ? 40 : 12 });
    const ab = r.letztesEreignis;
    oeffne(r, nr, [1]);
    const arten = new Set(r.sichtFuer(0, ab).ereignisse.map((e) => e.art));
    for (const art of ['riegel', 'knackZug', 'schluessel'] as const) {
      assert.equal(arten.has(art), hell, `${art} im ${hell ? 'Licht' : 'Dunkeln'}`);
      assert.ok(r.sichtFuer(1, ab).ereignisse.some((e) => e.art === art));
    }
  }
});
