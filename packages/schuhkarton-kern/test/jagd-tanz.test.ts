import assert from 'node:assert/strict';
import test from 'node:test';

import { istLaut } from '../src/jagd/horchen.js';
import { leseAktion, rolleVon } from '../src/jagd/protokoll.js';
import type { Runde } from '../src/jagd/runde.js';
import { TANZWEITE } from '../src/jagd/tanz.js';
import { DT } from '../src/jagd/werte.js';
import { raeumeAus, runde, takte } from './jagd-hilfe.js';

const buehne = (): { r: Runde; sitz: number } => {
  const r = runde(2), f = r.welt.menschen[0]!;
  raeumeAus(r);
  Object.assign(f, { x: 25, y: 0, z: 34 });
  takte(r, 5);
  return { r, sitz: r.sitze.find((s) => s.mensch === f.id)!.nr };
};
const tanze = (r: Runde, sitz: number): void => { r.handeln(sitz, { art: 'tanzen', winkel: 1 }); r.schritt(); };

test('Tanzen: Alle sehen es, er schaut dabei, wohin er soll, und ein zweiter Druck hört auf', () => {
  const { r, sitz } = buehne(), f = r.welt.menschen[0]!, ab = r.welt.zeit;
  tanze(r, sitz);
  assert.ok(f.tanzt !== null && f.tanzt >= ab - DT, 'Er tanzt nicht.');
  assert.equal(f.winkel, 1);
  for (const s of r.sitze) {
    const m = r.sichtFuer(s.nr, 0).menschen.find((x) => x.id === f.id);
    // Das Alien ist vielleicht noch nicht da oder schaut woandershin; wer die Figur sieht, sieht sie tanzen.
    if (m) assert.ok(m.tanzt !== undefined, `Sitz ${s.nr} sieht ihn stehen.`);
  }
  takte(r, Math.round(20 / DT));
  assert.ok(f.tanzt !== null, 'Er hört von allein auf.');
  tanze(r, sitz);
  assert.equal(f.tanzt, null);
  assert.ok(!('tanzt' in r.sichtFuer(sitz, 0).menschen.find((x) => x.id === f.id)!));
});

test('Tanzen hört auf, sobald er läuft oder springt, und im Laufen fängt es gar nicht erst an', () => {
  for (const was of ['laufen', 'springen'] as const) {
    const { r, sitz } = buehne(), f = r.welt.menschen[0]!;
    tanze(r, sitz);
    let folge = 1;
    const druecke = (x: number, springt: boolean): void => { r.handeln(sitz, { art: 'laufen', folge: folge++, x, z: 0, springen: springt }); r.schritt(); };
    for (let i = 0; i < 12; i++) druecke(was === 'laufen' ? 1 : 0, was === 'springen');
    assert.equal(f.tanzt, null, was);
    if (was === 'laufen') { r.handeln(sitz, { art: 'tanzen', winkel: 1 }); druecke(1, false); assert.equal(f.tanzt, null, 'mitten im Lauf'); }
  }
});

test('In einem Versteck ist kein Platz zum Tanzen, und wer tanzt, den hört das Alien', () => {
  const { r, sitz } = buehne(), f = r.welt.menschen[0]!;
  f.verdeckt = true;
  assert.equal(r.handeln(sitz, { art: 'tanzen', winkel: 0 }), false);
  f.verdeckt = false;
  assert.equal(istLaut(f, r.welt.zeit), false);
  tanze(r, sitz);
  assert.equal(istLaut(f, r.welt.zeit), true);
});

test('Über die Leitung kommt nur ein Tanz mit einer echten Richtung, und nur ein Mensch darf ihn', () => {
  assert.deepEqual(leseAktion({ art: 'tanzen', winkel: 1.5 }), { art: 'tanzen', winkel: 1.5 });
  assert.ok(Math.abs((leseAktion({ art: 'tanzen', winkel: 7 }) as { winkel: number }).winkel - (7 - 2 * Math.PI)) < 1e-9);
  for (const winkel of [undefined, 'links', NaN, Infinity]) assert.equal(leseAktion({ art: 'tanzen', winkel }), null);
  assert.equal(rolleVon({ art: 'tanzen', winkel: 0 }), 'mensch');
});

test('Wer neben einem Tanzenden anfängt, steigt in dessen Tanz ein; außer Hörweite beginnt er seinen eigenen', () => {
  for (const [weit, mit] of [[3, true], [TANZWEITE + 5, false]] as const) {
    const r = runde(3), [a, b] = [r.welt.menschen[0]!, r.welt.menschen[1]!], sitz = (f: typeof a): number => r.sitze.find((s) => s.mensch === f.id)!.nr;
    raeumeAus(r);
    Object.assign(a, { x: 20, y: 0, z: 34 });
    Object.assign(b, { x: 20 + weit, y: 0, z: 34 });
    takte(r, 5);
    tanze(r, sitz(a));
    takte(r, 40);
    const seit = r.welt.zeit;
    tanze(r, sitz(b));
    assert.ok(a.tanzt !== null && b.tanzt !== null, 'Einer von beiden tanzt nicht.');
    if (mit) assert.equal(b.tanzt, a.tanzt); else assert.ok(b.tanzt! >= seit - DT, 'Er tanzt zu einem Lied, das er nicht hört.');
  }
});
