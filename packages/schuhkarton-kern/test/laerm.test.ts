import assert from 'node:assert/strict';
import { test } from 'node:test';
import { zimmerMitte } from '../src/haus.js';
import { kommtAn } from '../src/laerm.js';
import type { Runde } from '../src/runde.js';
import type { Ereignis } from '../src/typen.js';
import { stelleMoebel } from '../src/welt.js';
import { ALIEN, DT, LAERM, LAUT, TAKT, WECKWERT, WECKER, ZEITEN } from '../src/werte.js';
import { runde, takte } from './hilfe.js';

/** Nacht nach dem dritten Tag, alle Zimmer offen und leer. */
function nacht(menschen: 1 | 2 | 3 = 1): Runde {
  const r = runde(menschen);
  takte(r, 1);
  r.welt.moebel = [];
  r.welt.zimmer = 3;
  Object.assign(r.welt.uhr, { tag: 3, seit: ZEITEN.tag, dauer: ZEITEN.tag });
  takte(r, 2);
  assert.equal(r.welt.uhr.phase, 'nacht');
  return r;
}
/** Ein Geräusch, wie k.geraeusch es einträgt. */
let nr = 1e6;
const krach = (r: Runde, x: number, z: number, staerke: number, art: 'graben' | 'ziehen' = 'graben'): void => {
  r.welt.laerm.geraeusche.push({ id: nr++, art, x, z, staerke, um: r.welt.zeit, von: null });
};
const geweckt = (r: Runde): Extract<Ereignis, { art: 'geweckt' }>[] =>
  r.sichtFuer(1).ereignisse.filter((e) => e.art === 'geweckt') as never;

test('Lärm sammelt sich nachts und klingt langsam ab', () => {
  const r = nacht();
  krach(r, 9, 4, 0.5);
  r.schritt();
  const oben = r.welt.laerm.pegel;
  assert.ok(oben > 0.4 && oben <= 0.5, `${oben}`);
  takte(r, 20);
  assert.ok(Math.abs(oben - r.welt.laerm.pegel - LAERM.abklingen) < 0.01);
  takte(r, 100);
  assert.equal(r.welt.laerm.pegel, 0);
});

test('Entfernung und Wände zählen: nah laut, hinter zwei Wänden leise', () => {
  const r = nacht();
  const an = (x: number, z: number): number => kommtAn(r.welt, { x, z, staerke: 1 });
  assert.equal(an(9, 4.8), 1);
  assert.ok(an(9, 0.3) < an(9, 4.8));
  assert.ok(an(1, 0.3) < an(7, 0.3) && an(1, 0.3) < 0.6, `${an(1, 0.3)}`);
  assert.ok(Math.abs(an(1, 0.3) - an(17, 0.3)) < 1e-9, 'links wie rechts');
  // Kurz vor und hinter der Zwischenwand: Der Sprung kommt von der Wand.
  assert.ok(Math.abs(an(5.8, 0.3) / an(6.2, 0.3) - WECKWERT.wand) < 0.06);
});

test('An der Schwelle wacht das Alien auf: Taschenlampe, Blick zum lauten Zimmer, fünf Sekunden', () => {
  const r = nacht();
  krach(r, 14.3, 4.1, 0.9);
  krach(r, 14.3, 4.1, 0.9);
  krach(r, 9, 4.1, 0.3);
  r.schritt();
  assert.deepEqual(geweckt(r).map((e) => e.zimmer), [3]);
  const s = r.sichtFuer(0);
  assert.equal(s.alien.lampe, true);
  assert.equal(s.blind, false);
  assert.deepEqual(r.welt.alien.blickZiel, zimmerMitte(3));
  assert.equal(r.welt.laerm.pegel, WECKWERT.nachWecken);
  takte(r, ALIEN.wachDauer * TAKT - 2);
  assert.equal(r.sichtFuer(0).alien.lampe, true);
  // Während es wach ist, sammelt sich nichts an.
  krach(r, 9, 4, 0.9);
  takte(r, 3);
  assert.equal(r.sichtFuer(0).alien.lampe, false);
  assert.ok(r.welt.laerm.pegel <= WECKWERT.nachWecken);
});

test('Tags weckt nichts, und die Nacht beginnt bei null', () => {
  const r = runde(1);
  takte(r, 1);
  for (let i = 0; i < 5; i++) krach(r, 3, 3, 1);
  r.schritt();
  assert.equal(r.welt.laerm.pegel, 0);
  assert.equal(geweckt(r).length, 0);
});

test('Der Fernseher übertönt sein Zimmer, auch in der groben Anzeige, aber nicht das Nachbarzimmer', () => {
  const stufe = (tv: boolean, x: number): number[] => {
    const r = nacht();
    if (tv) stelleMoebel(r.welt, 'fernseher', 9, 1).an = true;
    krach(r, x, 3, 0.7);
    r.schritt();
    const zimmer = Math.ceil(x / 6);
    return r.sichtFuer(0).laerm.grob.filter((g) => g.zimmer === zimmer).map((g) => g.stufe);
  };
  assert.deepEqual(stufe(false, 8), [3]);
  assert.ok(!stufe(true, 8).includes(3));
  assert.deepEqual(stufe(true, 3), [3]);
});

test('Ein Fernseher allein weckt nie, ein Wecker schon', () => {
  const r = nacht();
  stelleMoebel(r.welt, 'fernseher', 9, 4).an = true;
  let hoechster = 0;
  for (let t = 0; t < 30 * TAKT; t++) { r.schritt(); hoechster = Math.max(hoechster, r.welt.laerm.pegel); }
  assert.equal(geweckt(r).length, 0);
  assert.ok(hoechster < 0.3, `${hoechster}`);
  const w = nacht(), wecker = stelleMoebel(w.welt, 'wecker', 2, 2);
  wecker.klingeltUm = w.welt.zeit + 1;
  takte(w, (1 + WECKER.dauer) * TAKT);
  assert.deepEqual(geweckt(w).map((e) => e.zimmer), [1], 'am falschen Ort geweckt');
});

test('Schritte: Rennen ist zu hören, Schleichen und Teppich nicht', () => {
  const pegel = (tempo: number, teppich: boolean): number => {
    const r = nacht(), f = r.welt.menschen[0]!;
    if (teppich) for (const x of [7.2, 9, 10.8]) stelleMoebel(r.welt, 'teppich', x, 2.5);
    Object.assign(f, { x: 6.5, z: 2.5 });
    r.handeln(1, { art: 'laufen', x: tempo, z: 0 });
    takte(r, 40);
    return r.welt.laerm.geraeusche.filter((g) => g.art === 'schritte').reduce((s, g) => s + g.staerke, 0);
  };
  assert.ok(pegel(1, false) >= 4 * LAUT.schritt);
  assert.equal(pegel(0.5, false), 0);
  assert.ok(pegel(1, true) < pegel(1, false) / 2);
});

test('Das Alien erfährt aus Lärm nur Zimmer und Stufe, nie den Ort', () => {
  const r = nacht();
  const x = 14.327, z = 3.913;
  krach(r, x, z, 1);
  krach(r, x, z, 1);
  r.schritt();
  const s = r.sichtFuer(0);
  assert.equal(s.alien.lampe, true);
  assert.deepEqual([...new Set(s.laerm.grob.map((g) => Object.keys(g).sort().join()))], ['stufe,um,zimmer']);
  const text = JSON.stringify(s);
  assert.ok(!text.includes('14.3') && !text.includes('3.91'), 'der Ort steht in der Sicht');
  // Auch der Lampenkegel zeigt aufs Zimmer, nicht auf die Stelle.
  assert.equal(s.ereignisse.filter((e) => e.art === 'geraeusch').length, 0);
  assert.ok(DT > 0);
});
