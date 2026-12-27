/** Was das Alien sieht und hört: ein Lichtkreis für die Augen, das halbe Haus für die Ohren. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DURCHGAENGE, KAESTEN, MAUER, STARTPLAETZE, TIEFE, freieSicht, gangDauer, raumBei } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import type { EreignisSicht, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, GERAEUSCH, MENSCH, TAKT } from '../src/jagd/werte.js';
import { falscherZug, handUeber, knackeBis, raeumeAus, runde, rundeMitAlien, takte } from './jagd-hilfe.js';
import { bis, stufe } from './jagd-spiele-hilfe.js';

const handNach = handUeber;
const laufe = (r: Runde, x: number, z: number): void => { r.handeln(1, { art: 'laufen', x, z, springen: false }); };
const gehoert = (r: Runde): Extract<EreignisSicht, { art: 'geraeusch' }>[] => r.sichtFuer(0).ereignisse.flatMap((e) => (e.art === 'geraeusch' ? [e] : []));
/** Eine Runde mit Alien und freiem Boden, in der ein Mensch hier steht. */
function allein(ort: Punkt3): Runde {
  const r = rundeMitAlien(1);
  raeumeAus(r);
  versetze(r.welt.menschen[0]!, ort);
  return r;
}
/** Von hier aus sind es acht Meter geradeaus, ohne die Dinge. */
const BAHN = { x: 45.5, y: 0, z: 4 };

// ---------------------------------------------------------------- Sehen

test('das Alien sieht genau, was im Licht um seine Hand ist, auch im kleinen Haus, aber nicht durch Mauern; die Menschen sehen alles', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  const orte: Punkt3[] = [STARTPLAETZE[0]!, { x: 25, y: 0, z: 40 }, { x: 24, y: 0, z: 12 }, { x: 45.5, y: 0, z: 12 }, { x: 41, y: 0, z: 27 }, { x: 58, y: 0, z: 21 }, { x: MAUER.x + 1.2, y: 0, z: 19 }];
  let gesehen = 0;
  for (const wo of orte) for (const hand of [...orte, { x: wo.x + ALIEN.licht - 0.1, z: wo.z }, { x: wo.x + ALIEN.licht + 0.1, z: wo.z }]) {
    versetze(f, wo);
    handNach(r, hand);
    r.schritt();
    const soll = Math.hypot(wo.x - hand.x, wo.z - hand.z) <= ALIEN.licht && freieSicht(hand, wo);
    if (soll) gesehen++;
    assert.equal(r.sichtFuer(0).menschen.length, soll ? 1 : 0, `Hand ${hand.x} ${hand.z}, Mensch ${wo.x} ${wo.z}`);
    assert.equal(r.sichtFuer(1).menschen.length, 1);
  }
  assert.ok(gesehen >= 2 * orte.length - 2 && gesehen < 5 * orte.length, 'Das meiste liegt im Dunkeln.');
  // Drei Meter weit weg, aber im Nebenzimmer; durch die Tür dagegen schon.
  for (const [z, soll] of [[27, 0], [35, 1]] as const) {
    versetze(f, { x: MAUER.x + 1.5, y: 0, z });
    handNach(r, { x: MAUER.x - 1.5, z });
    r.schritt();
    assert.equal(r.sichtFuer(0).menschen.length, soll, `bei z ${z}`);
  }
});

test('Gefangene sieht es von überall, sonst niemanden im Dunkeln', () => {
  const r = rundeMitAlien(2), [f, g] = r.welt.menschen;
  versetze(f!, { x: 24, y: 0, z: 12 });
  handNach(r, { x: 58, z: 21 });
  r.schritt();
  assert.deepEqual(r.sichtFuer(0).menschen, []);
  Object.assign(g!, { imGlas: 0, zustand: 'im_glas' });
  r.welt.glaeser[0]!.insassen.push(g!.id);
  assert.deepEqual(r.sichtFuer(0).menschen.map((m) => m.id), [1]);
});

test('unter jeder Art Ding und unter dem Boden fehlt die Figur ganz, und nichts in der Nachricht verrät sie', () => {
  const arten = [...new Map(DINGE.map((d) => [d.art, { x: d.x, y: 0, z: d.z }])).values()];
  for (const ort of [...arten, { x: 30, y: -TIEFE, z: 43 }]) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, brett = DURCHGAENGE[1]!, dauer = gangDauer(brett);
    handNach(r, ort);
    versetze(f, ort);
    if (ort.y < 0) f.gang = { nr: 1, rueck: false, von: brett.a, rest: dauer / 2, dauer };
    r.schritt();
    if (ort.y === 0) {
      // Untertauchen dauert einen Augenblick: So lange raschelt es noch, und das Alien kann ihn packen.
      assert.equal(r.sichtFuer(0).menschen.length, 1);
      takte(r, MENSCH.untertauchen * TAKT);
    }
    const s = r.sichtFuer(0);
    assert.deepEqual(s.menschen, []);
    assert.equal(s.ich.figur, null);
    for (const wort of ['geheim', 'verdeckt', 'gang', 'deckungSeit']) assert.ok(!JSON.stringify(s).includes(`"${wort}"`), wort);
    assert.equal(r.sichtFuer(1).menschen[0]!.geheim!.verdeckt, true);
    // Wer herauskommt, ist sofort wieder zu sehen.
    r.welt.dinge.forEach((d) => { d.lage = 'gehoben'; });
    f.gang = null;
    versetze(f, { x: ort.x, y: 0, z: ort.z });
    r.schritt();
    assert.equal(r.sichtFuer(0).menschen.length, 1);
  }
});

test('wie weit ein Ausgang geknackt ist, sieht es nur, wenn es hinsieht; was vernagelt ist, wissen alle', () => {
  const r = rundeMitAlien(1), klappe = DURCHGAENGE[5]!, zu = { auf: 0, fortschritt: 0 }, riegel = r.welt.durchgaenge[5]!.riegel;
  Object.assign(r.welt.durchgaenge[5]!, { zustand: 'verriegelt', auf: 1, fortschritt: 0.5 });
  Object.assign(r.welt.durchgaenge[6]!, { zustand: 'offen', auf: riegel, fortschritt: 1 });
  Object.assign(r.welt.durchgaenge[7]!, { zustand: 'zu', ...zu });
  handNach(r, { x: 25, z: 40 });
  const s = (sitz: number): object[] => r.sichtFuer(sitz).durchgaenge.slice(5, 8);
  assert.deepEqual(s(0), [{ nr: 5, zustand: 'verriegelt', riegel, ...zu }, { nr: 6, zustand: 'verriegelt', riegel, ...zu }, { nr: 7, zustand: 'zu', riegel, ...zu }]);
  assert.deepEqual(s(1), [{ nr: 5, zustand: 'verriegelt', riegel, auf: 1, fortschritt: 0.5 }, { nr: 6, zustand: 'offen', riegel, auf: riegel, fortschritt: 1 }, { nr: 7, zustand: 'zu', riegel, ...zu }]);
  handNach(r, klappe.a);
  assert.deepEqual(s(0)[0], { nr: 5, zustand: 'verriegelt', riegel, auf: 1, fortschritt: 0.5 });
});

// ---------------------------------------------------------------- Hören

test('Rennen im Dunkeln ist zu hören, Schleichen nicht, und wen es sieht, den hört es nicht', () => {
  for (const [tempo, weit, soll] of [[1, 10, true], [0.5, 10, false], [MENSCH.leise / MENSCH.tempo - 0.01, 10, false], [1, 4, false]] as const) {
    const r = allein(BAHN);
    handNach(r, { x: BAHN.x + weit, z: 7 });
    laufe(r, 0, tempo);
    takte(r, 30);
    assert.equal(gehoert(r).length > 0, soll, `Tempo ${tempo}, Hand ${weit} m weg`);
  }
});

test('Schritte hört es nur in der Nähe, höchstens alle 1,3 s und nur ungefähr; der Ort bleibt im Haus', () => {
  const r = allein(BAHN), f = r.welt.menschen[0]!, orte = new Map<number, Punkt>(), ab = r.welt.takt;
  handNach(r, { x: BAHN.x + 10, z: 5 });
  for (let i = 0; i < 10 * TAKT; i++) { if (i % 20 === 0) versetze(f, BAHN); laufe(r, 0, 1); r.schritt(); orte.set(r.welt.takt, { x: f.x, z: f.z }); }
  const alle = gehoert(r);
  assert.ok(alle.length >= 7 && alle.length <= 8, `${alle.length} in zehn Sekunden`);
  alle.slice(1).forEach((e, i) => assert.ok(e.um - alle[i]!.um >= GERAEUSCH.schritte.alle - 1e-6));
  let daneben = 0;
  for (const e of alle) {
    const da = orte.get(Math.round(e.um * TAKT))!, weit = Math.hypot(e.x - da.x, e.z - da.z);
    assert.ok(e.um * TAKT > ab && weit <= GERAEUSCH.streuung + 1e-9 && raumBei(e.x, e.z), `${weit}`);
    if (weit > 0.3) daneben++;
    assert.ok(!('mensch' in e), 'wer es war, hört es nicht');
  }
  assert.ok(daneben > 0);

  const fern = allein(BAHN);
  handNach(fern, { x: BAHN.x + GERAEUSCH.schritte.weite + 1, z: 7 });
  laufe(fern, 0, 1);
  takte(fern, 30);
  assert.deepEqual(gehoert(fern), []);
});

test('durch den Boden kriecht man lautlos, und die Menschen erfahren nie, was es gehört hat', () => {
  const r = allein(DURCHGAENGE[1]!.a);
  handNach(r, { x: 26, z: 43 });
  r.schritt();
  assert.ok(r.handeln(1, { art: 'tun' }));
  takte(r, 20);
  assert.deepEqual(gehoert(r), []);
  // Dahinter rennt er wieder.
  const s = allein(BAHN);
  handNach(s, { x: BAHN.x + 10, z: 7 });
  laufe(s, 0, 1);
  takte(s, 30);
  assert.ok(gehoert(s).length > 0 && s.sichtFuer(1).ereignisse.every((e) => e.art !== 'geraeusch'));
});

/** Einer steht am Kästchen 1 (Ecke im Wohnzimmer) und knackt; die Hand hängt so weit weg. */
function amKasten(weit: number): Runde {
  const k = KAESTEN[1]!, r = allein({ x: k.x, y: 0, z: k.z - 0.8 });
  r.welt.kaesten[k.nr]!.zustand = 'zu';
  handNach(r, { x: k.x + weit * 0.98, z: k.z - weit * 0.2 });
  assert.ok(r.handeln(1, { art: 'tun' }));
  r.schritt();
  return r;
}
test('am Schloss rüttelt es leise, ein Fehler scheppert weit, und auch ein aufspringender Riegel ist zu hören', () => {
  const nah = amKasten(10);
  takte(nah, 6 * TAKT);
  assert.deepEqual(gehoert(nah).map((e) => e.quelle), ['ruetteln', 'ruetteln', 'ruetteln']);

  for (const weit of [GERAEUSCH.ruetteln.weite + 1, 27]) {
    const r = amKasten(weit), { knack } = r.welt.menschen[0]!;
    // Pfeile: Der falsche ist sofort falsch.
    assert.equal(knack!.aufgabe.art, 'pfeile');
    r.handeln(1, { art: 'knack', nr: 1, zug: falscherZug(knack!.aufgabe, r.welt.zeit) });
    r.schritt();
    assert.deepEqual(gehoert(r).map((e) => e.quelle), weit < GERAEUSCH.scheppern.weite ? ['scheppern'] : [], `${weit} m`);
  }

  const auf = amKasten(18), stand = auf.welt.kaesten[1]!;
  knackeBis(auf, [1], () => stand.auf === 1);
  auf.schritt();
  assert.deepEqual(gehoert(auf).map((e) => e.quelle), ['knacken'], 'Gute Züge allein hört es nicht.');
});

test('ein Sprung vom Möbel poltert', () => {
  const r = rundeMitAlien(1), bank = DINGE.find((d) => d.art === 'bank')!;
  versetze(r.welt.menschen[0]!, { x: bank.x, y: 1.4, z: bank.z });
  handNach(r, { x: bank.x + 10, z: bank.z });
  // Geschlichen von der Kante: Nur der Aufprall ist laut.
  laufe(r, 0, 0.5);
  takte(r, 25);
  assert.deepEqual(gehoert(r).map((e) => e.quelle), ['poltern']);
});

test('solange es weg ist, hört es nichts, und danach kommt nichts nach', () => {
  const r = runde(1), f = r.welt.menschen[0]!;
  raeumeAus(r);
  assert.equal(stufe(r), 'weg');
  bis(r, (x) => stufe(x) === null, () => { if (r.welt.takt % 20 === 0) versetze(f, BAHN); laufe(r, 0, stufe(r) === 'weg' ? 1 : 0); });
  versetze(f, { x: 25, y: 0, z: 40 });
  takte(r, 2);
  assert.deepEqual(gehoert(r), []);
});
