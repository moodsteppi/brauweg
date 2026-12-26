/** Was das Alien sieht und hört: ein Raum für die Augen, das halbe Haus für die Ohren. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, MOEBEL, RAUMNAMEN, TIEFE, raumBei } from '../src/jagd/arena.js';
import { raummitte } from '../src/jagd/bots/gemeinsam.js';
import type { Runde } from '../src/jagd/runde.js';
import type { EreignisSicht, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, GERAEUSCH, MENSCH, TAKT } from '../src/jagd/werte.js';
import { runde, takte } from './jagd-hilfe.js';
import { bis, stufe } from './jagd-spiele-hilfe.js';

function handNach(r: Runde, p: Punkt): void {
  r.welt.alien.hand = { x: p.x, y: ALIEN.schweben, z: p.z };
  r.handeln(0, { art: 'hand', x: p.x, z: p.z, greift: false });
}
/** Ein freier Platz in jedem Raum. */
const PLATZ: Record<string, Punkt3> = { start: { x: 9.6, y: 0, z: 13.4 }, kinder: { x: 6, y: 0, z: 3 }, flur: { x: 14.5, y: 0, z: 6 }, kueche: { x: 26.5, y: 0, z: 6 }, wohn: { x: 26.5, y: 0, z: 12 } };
const laufe = (r: Runde, x: number, z: number): void => { r.handeln(1, { art: 'laufen', x, z, springen: false }); };
const gehoert = (r: Runde): Extract<EreignisSicht, { art: 'geraeusch' }>[] => r.sichtFuer(0).ereignisse.flatMap((e) => (e.art === 'geraeusch' ? [e] : []));

// ---------------------------------------------------------------- Sehen

test('das Alien sieht genau den Raum unter seiner Hand, die Menschen alles', () => {
  for (const hand of RAUMNAMEN) for (const wo of RAUMNAMEN) {
    const r = runde(1);
    versetze(r.welt.menschen[0]!, PLATZ[wo]!);
    handNach(r, raummitte(hand));
    r.schritt();
    assert.equal(r.sichtFuer(0).menschen.length, hand === wo ? 1 : 0, `Hand ${hand}, Mensch ${wo}`);
    assert.equal(r.sichtFuer(1).menschen.length, 1);
  }
});

test('über dem Schreibtisch sieht es niemanden; Gefangene sieht es von überall', () => {
  const r = runde(2), [f, g] = r.welt.menschen;
  versetze(f!, PLATZ.flur!);
  handNach(r, { x: -4, z: 5 });
  r.schritt();
  assert.deepEqual(r.sichtFuer(0).menschen, []);
  Object.assign(g!, { imGlas: 0, zustand: 'im_glas' });
  r.welt.glaeser[0]!.insassen.push(g!.id);
  assert.deepEqual(r.sichtFuer(0).menschen.map((m) => m.id), [1]);
});

test('unter Tisch, Bett und Boden fehlt die Figur ganz, und nichts in der Nachricht verrät sie', () => {
  for (const ort of [...MOEBEL.filter((m) => m.deckt).map((m) => ({ x: m.x, y: 0, z: m.z })), { x: 14.5, y: -TIEFE, z: 6 }]) {
    const r = runde(1), f = r.welt.menschen[0]!;
    handNach(r, ort);
    versetze(f, ort);
    if (ort.y < 0) f.gang = { nr: 2, rueck: false, von: DURCHGAENGE[2]!.a, rest: 2.3, dauer: 4.6 };
    r.schritt();
    const s = r.sichtFuer(0);
    assert.deepEqual(s.menschen, []);
    assert.equal(s.ich.figur, null);
    for (const wort of ['geheim', 'verdeckt', 'gang']) assert.ok(!JSON.stringify(s).includes(`"${wort}"`), wort);
    assert.equal(r.sichtFuer(1).menschen[0]!.geheim!.verdeckt, true);
  }
});

test('wie weit ein Ausgang aufgedrückt ist, sieht es nur, wenn es hinsieht; was versperrt ist, wissen alle', () => {
  const r = runde(1), klappe = DURCHGAENGE[3]!;
  Object.assign(r.welt.durchgaenge[3]!, { zustand: 'klemmt', fortschritt: 0.5 });
  Object.assign(r.welt.durchgaenge[4]!, { zustand: 'offen', fortschritt: 1 });
  Object.assign(r.welt.durchgaenge[5]!, { zustand: 'zu', fortschritt: 0 });
  handNach(r, raummitte('start'));
  assert.deepEqual(r.sichtFuer(0).durchgaenge.slice(3), [{ nr: 3, zustand: 'klemmt', fortschritt: 0 }, { nr: 4, zustand: 'klemmt', fortschritt: 0 }, { nr: 5, zustand: 'zu', fortschritt: 0 }]);
  assert.deepEqual(r.sichtFuer(1).durchgaenge.slice(3).map((d) => d.fortschritt), [0.5, 1, 0]);
  handNach(r, klappe.a);
  assert.deepEqual(r.sichtFuer(0).durchgaenge[3], { nr: 3, zustand: 'klemmt', fortschritt: 0.5 });
});

// ---------------------------------------------------------------- Hören

test('Rennen im Raum nebenan ist zu hören, Schleichen nicht, und wen es sieht, den hört es nicht', () => {
  for (const [tempo, hand, soll] of [[1, 'kueche', true], [0.5, 'kueche', false], [MENSCH.leise / MENSCH.tempo - 0.01, 'kueche', false], [1, 'flur', false]] as const) {
    const r = runde(1);
    versetze(r.welt.menschen[0]!, { x: 14.5, y: 0, z: 3 });
    handNach(r, hand === 'flur' ? { x: 14.5, z: 5 } : { x: 18, z: 5 });
    laufe(r, 0, tempo);
    takte(r, 30);
    assert.equal(gehoert(r).length > 0, soll, `Tempo ${tempo}, Hand ${hand}`);
  }
});

test('Schritte hört es nur in der Nähe, höchstens alle 1,3 s und nur ungefähr; der Ort bleibt im Haus', () => {
  const r = runde(1), f = r.welt.menschen[0]!, orte: Punkt[] = [];
  handNach(r, { x: 18, z: 6 });
  for (let i = 0; i < 10 * TAKT; i++) { if (i % 20 === 0) versetze(f, { x: 14.5, y: 0, z: 3 }); laufe(r, 0, 1); r.schritt(); orte.push({ x: f.x, z: f.z }); }
  const alle = gehoert(r);
  assert.ok(alle.length >= 7 && alle.length <= 8, `${alle.length}`);
  alle.slice(1).forEach((e, i) => assert.ok(e.um - alle[i]!.um >= GERAEUSCH.schritte.alle - 1e-6));
  let daneben = 0;
  for (const e of alle) {
    const da = orte[Math.round(e.um * TAKT) - 1]!, weit = Math.hypot(e.x - da.x, e.z - da.z);
    assert.ok(weit <= GERAEUSCH.streuung + 1e-9 && raumBei(e.x, e.z), `${weit}`);
    if (weit > 0.3) daneben++;
    assert.ok(!('mensch' in e), 'wer es war, hört es nicht');
  }
  assert.ok(daneben > 0);

  const fern = runde(1);
  versetze(fern.welt.menschen[0]!, { x: 14.5, y: 0, z: 3 });
  handNach(fern, { x: 26, z: 14 });
  laufe(fern, 0, 1);
  takte(fern, 30);
  assert.deepEqual(gehoert(fern), []);
});

test('der Türspalt knarrt durchs ganze Haus, Loch und Bodenbrett nicht; die Menschen erfahren nicht, dass es sie gehört hat', () => {
  for (const nr of [0, 1, 2]) {
    const r = runde(1), d = DURCHGAENGE[nr]!;
    r.welt.durchgaenge[nr]!.zustand = 'offen';
    versetze(r.welt.menschen[0]!, d.a);
    handNach(r, { x: 29, z: 1 });
    r.schritt();
    assert.ok(r.handeln(1, { art: 'tun' }));
    takte(r, 5);
    assert.deepEqual(gehoert(r).map((e) => e.quelle), nr === 0 ? ['knarren'] : [], d.art);
    assert.ok(r.sichtFuer(1).ereignisse.every((e) => e.art !== 'geraeusch'));
  }
});

test('Rütteln am Ausgang und ein Sprung vom Tisch sind zu hören', () => {
  const r = runde(1), klappe = DURCHGAENGE[3]!;
  r.welt.durchgaenge[3]!.zustand = 'klemmt';
  versetze(r.welt.menschen[0]!, klappe.a);
  handNach(r, { x: 20, z: 3 });
  r.handeln(1, { art: 'tun' });
  takte(r, Math.round(6 * TAKT));
  assert.deepEqual(gehoert(r).map((e) => e.quelle), ['ruetteln', 'ruetteln', 'ruetteln']);

  const s = runde(1), bank = MOEBEL.find((m) => m.art === 'bank')!;
  versetze(s.welt.menschen[0]!, { x: bank.x, y: bank.y, z: bank.z });
  handNach(s, { x: 20, z: 3 });
  // Geschlichen von der Kante: Nur der Aufprall ist laut.
  s.handeln(1, { art: 'laufen', x: 0, z: 0.5, springen: false });
  takte(s, 40);
  assert.deepEqual(gehoert(s).map((e) => e.quelle), ['poltern']);
});

test('solange es weg ist, hört es nichts, und danach kommt nichts nach', () => {
  const r = bis(runde(1), (x) => stufe(x) === 'geht'), f = r.welt.menschen[0]!, vorher = gehoert(r).length;
  assert.equal(vorher, 0);
  bis(r, (x) => stufe(x) === null, () => { if (r.welt.takt % 20 === 0) versetze(f, { x: 14.5, y: 0, z: 3 }); laufe(r, 0, 1); });
  laufe(r, 0, 0);
  versetze(f, PLATZ.kinder!);
  takte(r, 2);
  assert.deepEqual(gehoert(r), []);
});
