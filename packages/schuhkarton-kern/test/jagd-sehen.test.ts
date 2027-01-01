/** Was das Alien sieht: ein Lichtkreis um seine Hand. Was es hört, prüft jagd-horchen.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUSGAENGE, DINGE, DURCHGAENGE, MAUER, freieSicht } from '../src/jagd/arena.js';
import { gedeckt } from '../src/jagd/deckung.js';
import type { Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { IM_KARTON, handUeber as handNach, rundeMitAlien, takte } from './jagd-hilfe.js';

test('das Alien sieht genau, was im Licht um seine Hand ist, aber nicht durch Mauern; die Menschen sehen alles', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  const orte: Punkt3[] = [{ x: 18.8, y: 0, z: 31 }, { x: 25, y: 0, z: 40 }, { x: 24, y: 0, z: 12 }, { x: 45.5, y: 0, z: 12 }, { x: 43.4, y: 0, z: 27 }, { x: 57, y: 0, z: 21 }, { x: MAUER.x + 1.2, y: 0, z: 19 }];
  let gesehen = 0;
  for (const wo of orte) for (const hand of [...orte, { x: wo.x + ALIEN.licht - 0.1, z: wo.z }, { x: wo.x + ALIEN.licht + 0.1, z: wo.z }]) {
    versetze(f, wo);
    handNach(r, hand);
    r.schritt();
    const soll = Math.hypot(wo.x - hand.x, wo.z - hand.z) <= ALIEN.licht && freieSicht(hand, wo) && !gedeckt(hand, wo);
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

test('Wer im Schuhkarton sitzt, den sieht es von überall, sonst niemanden im Dunkeln', () => {
  const r = rundeMitAlien(2), [f, g] = r.welt.menschen;
  versetze(f!, { x: 24, y: 0, z: 12 });
  versetze(g!, { x: 24, y: 0, z: 14 });
  handNach(r, { x: 58, z: 21 });
  r.schritt();
  assert.deepEqual(r.sichtFuer(0).menschen, []);
  versetze(g!, IM_KARTON);
  r.schritt();
  assert.deepEqual(r.sichtFuer(0).menschen.map((m) => m.id), [1]);
});

test('unter jeder Art Ding und unter dem Boden fehlt die Figur ganz, und nichts in der Nachricht verrät sie', () => {
  const arten = [...new Map(DINGE.map((d) => [d.art, { x: d.x, y: 0, z: d.z }])).values()];
  for (const ort of [...arten, DURCHGAENGE[1]!.b]) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
    // Die Post ist hier schon gekommen.
    for (const d of r.welt.dinge) if (d.lage === 'fehlt') d.lage = 'steht';
    handNach(r, ort);
    versetze(f, ort);
    r.schritt();
    if (ort.y === 0) {
      // Untertauchen dauert einen Augenblick: So lange raschelt es noch, und das Alien kann ihn packen.
      assert.equal(r.sichtFuer(0).menschen.length, 1);
      takte(r, MENSCH.untertauchen * TAKT);
    }
    const s = r.sichtFuer(0);
    assert.deepEqual(s.menschen, []);
    assert.equal(s.ich.figur, null);
    for (const wort of ['geheim', 'verdeckt', 'gang', 'deckungSeit', 'draussenSeit']) assert.ok(!JSON.stringify(s).includes(`"${wort}"`), wort);
    assert.equal(r.sichtFuer(1).menschen[0]!.geheim!.verdeckt, true);
    // Wer herauskommt, ist sofort wieder zu sehen.
    r.welt.dinge.forEach((d) => { d.lage = 'gehoben'; });
    versetze(f, { x: ort.x, y: 0, z: ort.z });
    r.schritt();
    assert.equal(r.sichtFuer(0).menschen.length, 1);
  }
});

test('wie weit ein Ausgang geknackt ist, sieht es nur, wenn es hinsieht; was vernagelt ist, weiß es immer, die Menschen erst, wenn einer dort war', () => {
  const r = rundeMitAlien(1), [A, B, C] = AUSGAENGE.map((d) => d.nr) as [number, number, number], { durchgaenge } = r.welt, zu = { auf: 0, fortschritt: 0 }, { riegel } = durchgaenge[A]!;
  Object.assign(durchgaenge[A]!, { zustand: 'verriegelt', auf: 1, fortschritt: 0.5, farbe: 0, drin: true });
  Object.assign(durchgaenge[B]!, { zustand: 'offen', auf: riegel, fortschritt: 1, farbe: 1, drin: true });
  Object.assign(durchgaenge[C]!, { zustand: 'zu', ...zu, farbe: null, drin: false });
  for (const nr of [A, B, C]) durchgaenge[nr]!.entdeckt = true;
  handNach(r, { x: 25, z: 40 });
  const s = (sitz: number): object[] => r.sichtFuer(sitz).durchgaenge.slice(A, C + 1);
  assert.deepEqual(s(0), [{ nr: A, zustand: 'verriegelt', riegel, ...zu, farbe: 0, drin: false }, { nr: B, zustand: 'verriegelt', riegel, ...zu, farbe: 1, drin: false }, { nr: C, zustand: 'zu', riegel, ...zu, farbe: null, drin: false }]);
  assert.deepEqual(s(1), [{ nr: A, zustand: 'verriegelt', riegel, auf: 1, fortschritt: 0.5, farbe: 0, drin: true }, { nr: B, zustand: 'offen', riegel, auf: riegel, fortschritt: 1, farbe: 1, drin: true }, { nr: C, zustand: 'zu', riegel, ...zu, farbe: null, drin: false }]);
  handNach(r, DURCHGAENGE[A]!.a);
  assert.deepEqual(s(0)[0], { nr: A, zustand: 'verriegelt', riegel, auf: 1, fortschritt: 0.5, farbe: 0, drin: true });
});
