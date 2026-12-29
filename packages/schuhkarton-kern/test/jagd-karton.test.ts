/** Der Schuhkarton: Hier fängt jeder an, hier landet, wer gefangen wird, und hinaus führt immer genau ein Weg, zu dem man hinaufspringen muss. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, KARTON, KARTONMITTE, KARTONSACHEN, KARTONWEGE, PAPPE, STARTPLAETZE, bisKarton, gangDauer, imKarton, istFrei, raumBei } from '../src/jagd/arena.js';
import { wirdGefuehrt } from '../src/jagd/bewegung.js';
import { kartonweg } from '../src/jagd/karton.js';
import type { Runde } from '../src/jagd/runde.js';
import { LOECHER, untenDrin } from '../src/jagd/tunnel.js';
import type { Durchgang, Mensch, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { KANTE, MENSCH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, HAUS, IM_KARTON, gemeldet, greife, handUeber, runde, rundeMitAlien, schlage, spiele, takte } from './jagd-hilfe.js';

const alle = (r: Runde): Mensch[] => r.welt.menschen;
/** Dieser Weg gilt, kein anderer. */
function setzeWeg(r: Runde, weg: Durchgang): Runde {
  for (const d of KARTONWEGE) r.welt.durchgaenge[d.nr]!.zustand = d === weg ? 'offen' : 'zu';
  return r;
}
const tun = (r: Runde, f: Mensch): boolean => r.handeln(f.sitz, { art: 'tun' });
const offene = (r: Runde): number[] => KARTONWEGE.filter((d) => r.welt.durchgaenge[d.nr]!.zustand === 'offen').map((d) => d.nr);
/** Auf welcher Sache im Karton steht er? 0 ist der Würfel, -1 der Boden. */
const stufe = (p: Punkt3): number => KARTONSACHEN.findIndex((m) => Math.abs(m.y - p.y) < 1e-6 && Math.abs(p.x - m.x) <= m.b / 2 + MENSCH.radius && Math.abs(p.z - m.z) <= m.t / 2 + MENSCH.radius);

test('alle fangen darin an, auch zu fünft, auf dem Boden, und keiner steht im anderen', () => {
  const r = runde(5);
  for (const [i, f] of alle(r).entries()) {
    assert.ok(imKarton(f) && f.y === 0 && f.x === STARTPLAETZE[i]!.x && istFrei(f.x, 0, f.z, HAUS));
    assert.ok(alle(r).every((g) => g === f || Math.hypot(f.x - g.x, f.z - g.z) >= 2 * MENSCH.radius));
  }
  assert.ok(r.sichtFuer(0).stand.every((s) => s.lage === 'karton'));
});

test('jede Runde wird einer der Wege ausgelost: Loch im Boden, Loch in der Pappe oder Seil; er steht offen, die anderen sind zu', () => {
  const je = new Map<number, number>();
  for (let s = 1; s <= 120; s++) {
    const r = runde(1, s), [nr, ...mehr] = offene(r);
    assert.ok(nr !== undefined && mehr.length === 0 && kartonweg(r.welt.durchgaenge)!.nr === nr);
    assert.ok(KARTONWEGE.every((d) => d.nr === nr || r.welt.durchgaenge[d.nr]!.zustand === 'zu'));
    je.set(nr, (je.get(nr) ?? 0) + 1);
  }
  assert.equal(je.size, KARTONWEGE.length);
  assert.ok([...je.values()].every((n) => n >= 10), JSON.stringify([...je]));
  assert.deepEqual([...new Set(KARTONWEGE.map((d) => d.art))].sort(), ['bodenloch', 'seil', 'wandloch']);
});

// ---------------------------------------------------------------- Der Parcours

test('vom Boden kommt man nur auf den Würfel, und jeder Weg hinaus liegt mindestens vier Sprünge weiter', () => {
  for (const [i, m] of KARTONSACHEN.entries()) {
    assert.equal(m.y <= KANTE.hoehe, i === 0, `${m.art} ${m.y}`);
    if (i > 0) assert.ok(m.y > KARTONSACHEN[i - 1]!.y, 'jede ist höher als die davor');
  }
  for (const d of KARTONWEGE) assert.ok(stufe(d.a) >= 4, `${d.art} ${d.nr} auf Stufe ${stufe(d.a)}`);
  // Mitten im Karton bleibt Platz: Dort lässt die Hand los und dort fängt man an.
  for (const m of KARTONSACHEN) assert.ok(m.x + m.b / 2 < KARTONMITTE.x0 || m.x - m.b / 2 > KARTONMITTE.x1 || m.z + m.t / 2 < KARTONMITTE.z0 || m.z - m.t / 2 > KARTONMITTE.z1, m.art);
});

/** Läuft mit vollem Stick auf eine Stelle zu und springt an der Kante ab. So spielt es jemand, der es zum ersten Mal sieht. */
function hinueber(von: Punkt3, ziel: { x: number; z: number }): Punkt3 {
  const l = Math.hypot(ziel.x - von.x, ziel.z - von.z), dx = (ziel.x - von.x) / l, dz = (ziel.z - von.z) / l;
  let los = false;
  const { f } = spiele(von, 40, (_, g) => {
    const weiter = { x: g.x + dx * MENSCH.tempo / TAKT, z: g.z + dz * MENSCH.tempo / TAKT }, kante = g.amBoden && Math.abs(g.y - von.y) < 1e-6 && !KARTONSACHEN.some((m) => m.y === g.y && Math.abs(weiter.x - m.x) < m.b / 2 && Math.abs(weiter.z - m.z) < m.t / 2);
    if (kante) los = true;
    // Drüben lässt man den Stick los.
    return los && g.amBoden && !kante ? E() : E(dx, dz, kante);
  });
  return f;
}
test('jeder Sprung von einer Sache zur nächsten gelingt mit vollem Stick', () => {
  for (let i = 1; i < KARTONSACHEN.length; i++) {
    const a = KARTONSACHEN[i - 1]!, b = KARTONSACHEN[i]!, nah = (von: number, m: number, halb: number): number => Math.max(m - halb + 0.45, Math.min(m + halb - 0.45, von));
    // Von der Seite, die der nächsten am nächsten ist, geradeaus hinüber.
    const x = a.b > b.b ? nah(b.x, a.x, a.b / 2) : a.x, start = { x, y: a.y, z: a.z }, ziel = { x: b.b > a.b ? nah(a.x, b.x, b.b / 2) : b.x, z: b.z };
    const f = hinueber(start, ziel);
    assert.equal(stufe(f), i, `${a.art} → ${b.art}: endet bei ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`);
  }
});

test('wer vom Würfel aus gut zielt, spart eine Sache, mehr nicht: Um den halben Parcours kommt niemand herum', () => {
  const [w] = KARTONSACHEN as [(typeof KARTONSACHEN)[number]];
  for (let i = 0; i < 48; i++) {
    const wi = (i / 48) * 2 * Math.PI, f = hinueber({ x: w.x, y: w.y, z: w.z }, { x: w.x + Math.sin(wi), z: w.z + Math.cos(wi) });
    assert.ok(stufe(f) <= 2, `Richtung ${i}: Stufe ${stufe(f)}`);
  }
});

test('aus dem Karton kommt, wer oben am Weg steht und drückt; danach ist er draußen oder im Tunnel und kurz nicht zu greifen', () => {
  for (const d of KARTONWEGE) {
    const r = setzeWeg(runde(2), d), [f, g] = alle(r) as [Mensch, Mensch];
    // Am Boden darunter geht nichts, man muss hinauf.
    versetze(g, { ...IM_KARTON });
    assert.equal(tun(r, g), false);
    versetze(f, d.a);
    assert.ok(istFrei(d.a.x, d.a.y, d.a.z, HAUS));
    assert.ok(tun(r, f));
    takte(r, Math.ceil(gangDauer(d) * TAKT) + 1);
    assert.ok(!imKarton(f) && f.gang === null && !wirdGefuehrt(f), `${d.art} ${d.nr}`);
    assert.equal(untenDrin(f.y), d.art === 'bodenloch');
    if (!untenDrin(f.y)) assert.ok(istFrei(f.x, f.y, f.z, HAUS) && bisKarton(f) > MENSCH.radius);
    assert.ok(f.unangreifbarBis > r.welt.zeit + MENSCH.unangreifbar - 0.2 && f.unangreifbarBis < r.welt.zeit + MENSCH.unangreifbar + 0.2);
    assert.ok(imKarton(g), 'der andere sitzt noch darin');
    // An einem Weg, der diese Runde nicht gilt, ist nur Pappe.
    const zu = KARTONWEGE.find((x) => x !== d)!;
    versetze(g, zu.a);
    assert.equal(tun(r, g), false, `${zu.art} ${zu.nr}`);
  }
});

test('hinein geht es nie: weder durch das offene Loch noch am Seil hinauf noch aus dem Tunnel', () => {
  for (const d of KARTONWEGE) {
    const r = setzeWeg(runde(1), d), f = alle(r)[0]!;
    versetze(f, d.b);
    assert.equal(tun(r, f), false, d.art);
    for (let i = 0; i < 40; i++) { r.handeln(1, { art: 'laufen', x: Math.sign(d.a.x - d.b.x), z: Math.sign(d.a.z - d.b.z), springen: i % 5 === 0 }); r.schritt(); }
    assert.ok(!imKarton(f), d.art);
  }
});

test('niemand springt oder klettert über den Rand, auch nicht von ganz oben, gleich was er drückt', () => {
  const hoechste = Math.max(...KARTONSACHEN.map((m) => m.y));
  assert.ok(PAPPE.hoehe > hoechste + MENSCH.sprung);
  for (let s = 0; s < 4; s++) {
    const r = setzeWeg(runde(5, s + 1), KARTONWEGE[s]!), zufall = zufallAus(s);
    for (let i = 0; i < 40 * TAKT; i++) {
      // Immer wieder hinauf, sonst springen alle nur unten herum.
      if (i % 60 === 0) for (const f of alle(r)) { const m = KARTONSACHEN[Math.floor(zufall() * KARTONSACHEN.length)]!; versetze(f, { x: m.x, y: m.y, z: m.z }); }
      for (const f of alle(r)) if (i % 6 === f.id) r.handeln(f.sitz, { art: 'laufen', x: zufall() * 2 - 1, z: zufall() * 2 - 1, springen: zufall() < 0.6 });
      r.schritt();
      for (const f of alle(r)) assert.ok(imKarton(f), `${f.x} ${f.y} ${f.z}`);
    }
  }
});

test('gleich draußen vor jedem Weg liegt ein Loch im Boden, und durch die Tunnel kommt man von dort in ein anderes Zimmer', () => {
  const imZimmer = raumBei(IM_KARTON.x, IM_KARTON.z), ringsum = LOECHER.filter((l) => bisKarton(l) < 2.6);
  // Auf jeder Seite eins: Das Alien kann sich nicht vor das eine stellen.
  const seiten = ringsum.map((l) => (l.x < KARTON.x0 ? 'links' : l.x > KARTON.x1 ? 'rechts' : l.z < KARTON.z0 ? 'hinten' : 'vorn'));
  assert.deepEqual([...new Set(seiten)].sort(), ['hinten', 'links', 'rechts', 'vorn']);
  assert.ok(ringsum.every((l) => raumBei(l.x, l.z) === imZimmer));
  for (const l of ringsum) assert.ok(LOECHER.some((m) => m.netz === l.netz && raumBei(m.x, m.z) !== imZimmer), `${l.x} ${l.z} führt in kein anderes Zimmer`);
  const erreichbar = new Set(ringsum.flatMap((l) => LOECHER.filter((m) => m.netz === l.netz).map((m) => raumBei(m.x, m.z))));
  assert.equal(erreichbar.size, 4, 'zusammen kommt man in jedes Zimmer');
  for (const d of KARTONWEGE) if (!untenDrin(d.b.y)) assert.ok(ringsum.some((l) => Math.hypot(l.x - d.b.x, l.z - d.b.z) < 2.6), `${d.art} ${d.nr}: kein Loch in der Nähe`);
});

// ---------------------------------------------------------------- Das Alien und der Karton

test('im Schuhkarton sieht das Alien jeden, aber die Hand greift dort niemanden, und die Faust trifft keinen', () => {
  const r = rundeMitAlien(3), f = alle(r)[0]!;
  handUeber(r, { x: 58, z: 8 });
  r.schritt();
  assert.equal(r.sichtFuer(0).menschen.length, 3, 'auch aus der Ferne');
  versetze(f, IM_KARTON);
  handUeber(r, f);
  greife(r, f);
  takte(r, 2 * TAKT);
  assert.equal(r.welt.alien.traegt, null);
  handUeber(r, { x: KARTON.x0 - 0.5, z: IM_KARTON.z });
  schlage(r);
  takte(r, 2 * TAKT);
  assert.equal(gemeldet(r, 'geworfen').length, 0);
});

/** Aus der Hand hinein, wie es fangen.ts tut. */
function hinein(r: Runde, f: Mensch): void {
  versetze(f, { ...IM_KARTON, y: 4 });
  f.zustand = 'zappelt';
  r.welt.alien.hand = { ...IM_KARTON, y: 5 };
  r.welt.alien.traegt = { id: f.id, seit: r.welt.zeit };
  r.schritt();
}
test('steckt es jemanden in den leeren Karton, gilt danach ein anderer Weg; sitzt noch jemand darin, bleibt er', () => {
  for (let s = 1; s <= 20; s++) {
    const r = rundeMitAlien(2, s), [f, g] = alle(r) as [Mensch, Mensch], [vorher] = offene(r);
    versetze(g, { x: 43, y: 0, z: 9 });
    hinein(r, f);
    const [jetzt, ...mehr] = offene(r);
    assert.ok(jetzt !== vorher && mehr.length === 0, `Startwert ${s}`);
    // Unten in der Mitte: Den ganzen Weg hinauf hat er noch vor sich.
    assert.ok(f.y === 0 && f.x >= KARTONMITTE.x0 && f.x <= KARTONMITTE.x1 && f.z >= KARTONMITTE.z0 && f.z <= KARTONMITTE.z1 && f.faenge === 1);
    hinein(r, g);
    assert.deepEqual(offene(r), [jetzt]);
    assert.deepEqual(gemeldet(r, 'imKarton').map((e) => e.zugeklebt), [true, false]);
  }
});
