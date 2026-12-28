/** Was das Alien sieht: ein Lichtkreis um seine Hand. Was es hört, prüft jagd-horchen.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DURCHGAENGE, MAUER, STARTPLAETZE, TIEFE, freieSicht, gangDauer } from '../src/jagd/arena.js';
import type { Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { handUeber as handNach, rundeMitAlien, takte } from './jagd-hilfe.js';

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
