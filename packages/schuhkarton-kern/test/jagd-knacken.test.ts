/** Knacken am Riegel: welches Spiel wann kommt, was es dem Riegel bringt, Fehler, Leitung, allein und zusammen. Gespielt wird über handeln(), wie ein Gerät es täte. Die Spiele selbst: jagd-knackspiele.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, GLAESER, GLASMASS, KAESTEN, KASTENMASS, istFrei } from '../src/jagd/arena.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { istLaut } from '../src/jagd/horchen.js';
import { bedeckt } from '../src/jagd/knack/latten.js';
import { zeigerOrt } from '../src/jagd/knack/schloss.js';
import type { Runde } from '../src/jagd/runde.js';
import type { KnackArt, KnackZug, LattenAufgabe, Mensch, Punkt3, SchlossAufgabe } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, KNACK, KNACKEN, KNACKSPIELE, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { GEUEBT, HAUS, falscherZug, gemeldet, gib, knackSicht, knackeBis, ruesteAus, runde, takte } from './jagd-hilfe.js';

/** Eine freie Stelle vor diesem Kästchen. */
const davor = (nr: number): Punkt3 => {
  const k = KAESTEN[nr]!, orte = [{ x: k.x, y: 0, z: k.z + KASTENMASS.t / 2 + 0.5 }, { x: k.x, y: 0, z: k.z - KASTENMASS.t / 2 - 0.5 }, { x: k.x + KASTENMASS.b / 2 + 0.5, y: 0, z: k.z }];
  return orte.find((o) => istFrei(o.x, 0, o.z, HAUS))!;
};
interface Lage { r: Runde; f: Mensch[]; stand: Runde['welt']['kaesten'][number]; /** Schickt einen Zug mit der nächsten Nummer. */ zug(z: KnackZug, wer?: number): boolean }
/** Vor einem Kästchen mit vielen Riegeln; das Alien ist noch weg und stört nicht. Mit `art` beginnt es bei allen mit diesem Spiel. */
function am(art: KnackArt | null = null, menschen: 1 | 2 | 3 = 1, startwert = 7): Lage {
  const nr = 1, r = runde(menschen, startwert), stand = r.welt.kaesten[nr]!, f = r.welt.menschen;
  Object.assign(stand, { zustand: 'zu', riegel: 9 });
  for (const m of f) { versetze(m, davor(nr)); assert.ok(r.handeln(m.sitz, { art: 'tun' })); }
  r.schritt();
  for (const m of f) { assert.ok(m.knack); if (art) gib(r, m, art); }
  return { r, f, stand, zug: (z, wer = 0) => r.handeln(f[wer]!.sitz, { art: 'knack', nr: f[wer]!.knack!.nr + 1, zug: z }) };
}
const urteile = (r: Runde): boolean[] => gemeldet(r, 'knackZug').map((e) => e.gut);
const loslaufen = (r: Runde): void => { r.handeln(1, { art: 'laufen', x: 0, z: 1, springen: false }); takte(r, 2); r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false }); };

// ---------------------------------------------------------------- Jedes Spiel am Riegel

for (const art of KNACKSPIELE) test(`${art}: fehlerlos gespielt springt genau ein Riegel auf, und danach kommt ein anderes Spiel`, () => {
  const { r, f: [f], stand } = am(art), dauer = knackeBis(r, [1], () => stand.auf === 1);
  assert.ok(urteile(r).every(Boolean) && urteile(r).length >= 1);
  assert.deepEqual(gemeldet(r, 'riegel').map((e) => [e.mensch, e.rest]), [[0, stand.riegel - 1]]);
  assert.equal(stand.fortschritt, 0);
  assert.ok(dauer * DT >= KNACKEN.mindestens - DT && dauer * DT < 6, `${dauer * DT} s`);
  r.schritt();
  assert.ok(f!.knack!.riegel === 1 && f!.knack!.gezaehlt === 0);
});

for (const art of ['schloss', 'latten', 'draht', 'merken'] as const) test(`${art}: Ein Fehler zählt nichts, scheppert und sperrt genau ${KNACKEN.sperre} s`, () => {
  const { r, f: [f], stand, zug } = am(art), vorher = (): number => stand.fortschritt;
  if (art === 'merken') takte(r, 1.2 * TAKT);
  let falsch: KnackZug | null = null;
  for (let i = 0; !falsch; i++) { assert.ok(i < 60); r.schritt(); falsch = falscherZug(f!.knack!.aufgabe, r.welt.zeit); }
  const bisher = vorher();
  assert.ok(zug(falsch), 'gewertet, wenn auch als Fehler');
  assert.deepEqual([vorher(), urteile(r)], [bisher, [false]]);
  const ab = r.welt.zeit;
  while (r.welt.zeit - ab < KNACKEN.sperre - 1e-6) { assert.equal(zug({ ...falsch, um: r.welt.zeit }), false, `nach ${r.welt.zeit - ab} s`); r.schritt(); }
  assert.deepEqual([vorher(), urteile(r)], [bisher, [false]], 'Gesperrt gedrückt ist kein zweiter Fehler.');
  knackeBis(r, [1], () => stand.auf === 1, 200);
});

test('Fällt der Schlüssel von der Wippe, ist das ein Fehler, obwohl niemand gedrückt hat', () => {
  const { r, stand } = am('wippe');
  takte(r, 2 * TAKT);
  assert.ok(urteile(r).length >= 1 && urteile(r).every((g) => !g) && stand.fortschritt === 0);
});
test('Nach dem Sturz endet die Sperre in dem Augenblick, in dem der Schlüssel wieder rutscht, auch wenn der Server spät davon erfährt', () => {
  const { r, f: [f] } = am('wippe');
  while (urteile(r).length === 0) r.schritt();
  const a = f!.knack!.aufgabe;
  assert.ok(a.art === 'wippe');
  assert.ok(Math.abs(f!.knack!.gesperrtBis - (a.seit + a.schritt / KNACK.wippe.jeSekunde)) < 1e-6);
  assert.ok(f!.knack!.gesperrtBis < r.welt.zeit + KNACKEN.sperre - KNACKEN.leitung + 2 * DT);
});

// ---------------------------------------------------------------- Welches Spiel kommt

test('Am selben Kästchen bekommt niemand ein Spiel zweimal, und es kommen alle sieben vor, bevor sich eines wiederholt', () => {
  for (let s = 1; s <= 12; s++) {
    const { r, f: [f], stand } = am(null, 1, s), hier: KnackArt[] = [];
    stand.riegel = KNACKSPIELE.length;
    while (f!.knack) { hier.push(f!.knack.aufgabe.art); stand.auf++; r.schritt(); }
    assert.deepEqual([...hier].sort(), [...KNACKSPIELE].sort(), `Startwert ${s}: ${hier}`);
  }
});

test('Auch am nächsten Kästchen kommt erst alles, was noch nie dran war; die Runden unterscheiden sich', () => {
  const anfang = new Set<string>();
  for (let s = 1; s <= 30; s++) {
    const { r, f: [f], stand } = am(null, 1, s), folge: KnackArt[] = [f!.knack!.aufgabe.art];
    for (let i = 0; i < 2; i++) { stand.auf++; r.schritt(); folge.push(f!.knack!.aufgabe.art); }
    loslaufen(r);
    takte(r, 20);
    Object.assign(r.welt.kaesten[2]!, { zustand: 'zu', riegel: 9 });
    versetze(f!, davor(2));
    assert.ok(r.handeln(1, { art: 'tun' }));
    r.schritt();
    for (let i = 0; i < 4; i++) { folge.push(f!.knack!.aufgabe.art); r.welt.kaesten[2]!.auf++; r.schritt(); }
    assert.equal(new Set(folge).size, folge.length, `${folge}`);
    anfang.add(folge.slice(0, 2).join());
  }
  assert.ok(anfang.size >= 10, `nur ${anfang.size} verschiedene Anfänge`);
});

test('Abbrechen: Man steht im selben Augenblick still davor, der Riegel bleibt, wie weit er war, und mit dem großen Knopf geht es weiter', () => {
  const { r, f: [f], stand } = am('latten');
  Object.assign(stand, { auf: 1, fortschritt: 0 });
  r.schritt();
  stand.fortschritt = 0.4;
  const { x, z } = f!, { art } = f!.knack!.aufgabe;
  assert.ok(r.handeln(1, { art: 'lassen' }));
  assert.deepEqual([f!.knack, f!.tutAn, f!.zustand], [null, null, 'steht']);
  assert.ok(!istLaut(f!, r.welt.zeit), 'nichts mehr zu hören');
  assert.equal(r.handeln(1, { art: 'lassen' }), false, 'zweimal geht nicht');
  takte(r, 5);
  assert.deepEqual([f!.x, f!.z, stand.auf, stand.fortschritt, stand.knackt], [x, z, 1, 0.4, []]);
  assert.ok(r.handeln(1, { art: 'tun' }));
  r.schritt();
  assert.equal(f!.knack!.aufgabe.art, art, 'dasselbe Spiel');
  assert.deepEqual([stand.auf, stand.fortschritt], [1, 0.4]);
});

test('Wer weggeht und wiederkommt, bekommt dasselbe Spiel neu, der Riegel bleibt, wie weit er war', () => {
  const { r, f: [f], stand } = am();
  Object.assign(stand, { fortschritt: 0.4 });
  const alt = f!.knack!.aufgabe;
  loslaufen(r);
  assert.deepEqual([f!.knack, f!.tutAn, stand.knackt], [null, null, []]);
  takte(r, 20);
  versetze(f!, davor(1));
  assert.ok(r.handeln(1, { art: 'tun' }));
  r.schritt();
  assert.ok(f!.knack!.aufgabe !== alt && f!.knack!.aufgabe.art === alt.art);
  assert.equal(stand.fortschritt, 0.4);
  knackeBis(r, [1], () => stand.auf === 1);
});

test('Am Glas gibt es immer den Hebel, am Ausgang keinen', () => {
  const r = runde(2), [f, g] = r.welt.menschen, glas = GLAESER[0]!;
  Object.assign(f!, { imGlas: 0, zustand: 'im_glas' });
  r.welt.glaeser[0]!.insassen.push(f!.id);
  versetze(g!, { x: glas.x, y: 0, z: glas.z + GLASMASS.radius + 0.5 });
  assert.ok(r.handeln(2, { art: 'tun' }));
  r.schritt();
  assert.equal(g!.knack!.aufgabe.art, 'hebel');
  const s = runde(1), aus = s.welt.durchgaenge.find((d) => DURCHGAENGE[d.nr]!.hinaus && d.zustand === 'verriegelt')!, h = s.welt.menschen[0]!;
  ruesteAus(s);
  versetze(h, DURCHGAENGE[aus.nr]!.a);
  assert.ok(s.handeln(1, { art: 'tun' }));
  s.schritt();
  assert.ok(KNACKSPIELE.includes(h.knack!.aufgabe.art));
});

// ---------------------------------------------------------------- Die Leitung

test('Verbrauchte Nummern, Züge für ein anderes Spiel und Züge ohne Schloss bewirken nichts', () => {
  const { r, f: [f], stand, zug } = am('hebel'), hebel = (seite: 'links' | 'rechts'): KnackZug => ({ spiel: 'hebel', seite, um: r.welt.zeit });
  assert.ok(zug(hebel('links')));
  r.schritt();
  assert.equal(r.handeln(1, { art: 'knack', nr: 1, zug: hebel('rechts') }), false, 'Nummer 1 ist verbraucht');
  assert.equal(zug({ spiel: 'merken', feld: 0, um: r.welt.zeit }), false, 'Nachzügler vom letzten Spiel');
  assert.deepEqual(urteile(r), [true]);
  assert.ok(stand.fortschritt > 0 && stand.fortschritt < 0.1);
  assert.equal(r.handeln(0, { art: 'knack', nr: 9, zug: hebel('rechts') }), false, 'Das Alien knackt nicht.');
  loslaufen(r);
  assert.equal(f!.knack, null);
  assert.equal(r.handeln(1, { art: 'knack', nr: 99, zug: hebel('rechts') }), false);
});

test('Gewertet wird, was auf dem Bildschirm stand, aber höchstens eine Leitung zurück und nie im Voraus', () => {
  /** Der Zeiger läuft in einer Sekunde hinüber und ist von 0,2 bis 0,4 s nach `seit` im Grünen. */
  const tippe = (jetzt: number, um: number): boolean => {
    const { r, f: [f], zug } = am('schloss');
    takte(r, 20 - r.welt.takt);
    const seit = r.welt.zeit;
    Object.assign(f!.knack!.aufgabe, { seit, tempo: 1, felder: [0.2, 0.7, 0.2] });
    takte(r, Math.round(jetzt * TAKT));
    assert.ok(zug({ spiel: 'schloss', um: seit + um }));
    return urteile(r)[0]!;
  };
  assert.equal(tippe(0.3, 0.3), true);
  assert.equal(tippe(0.6, 0.3), true, 'kam mit 0,3 s Verspätung an');
  assert.equal(tippe(0.6, 0.6), false);
  assert.equal(tippe(0.3 + KNACKEN.leitung + 0.25, 0.3), false, 'so alt ist kein Bild');
  assert.equal(tippe(0.05, 0.3), false, 'aus der Zukunft');
  assert.equal(tippe(0.45, 0.45), true, 'Der Server rundet auf seinen Takt; einer zählt noch.');
  assert.equal(tippe(0.5, 0.5), false);
});

test(`Ein verändertes Gerät, das alles auf einmal schickt, braucht trotzdem ${KNACKEN.mindestens} s je Riegel`, () => {
  const { r, f: [f], stand, zug } = am('latten'), ab = r.welt.zeit, k = f!.knack!;
  for (let i = k.aufgabe.art === 'latten' ? k.aufgabe.bretter.length - 1 : 0; i >= 0; i--) zug({ spiel: 'latten', nr: i, um: r.welt.zeit });
  assert.ok(stand.auf === 0 && stand.fortschritt < 0.1);
  while (stand.auf === 0) r.schritt();
  assert.ok(Math.abs(r.welt.zeit - ab - KNACKEN.mindestens) < 2 * DT, `${r.welt.zeit - ab} s`);
});

// ---------------------------------------------------------------- Allein und zusammen

test('Zu mehreren hat jeder seine eigene Aufgabe, und was jeder schafft, zählt zusammen', () => {
  const allein = am('wischen'), einer = knackeBis(allein.r, [1], () => allein.stand.auf === 1);
  const { r, f, stand } = am('wischen', 3), drei = knackeBis(r, [1, 2, 3], () => stand.auf === 1);
  assert.ok(drei <= einer * 0.6, `${drei} statt ${einer} Takte`);
  // Springt der Riegel auf, bekommen alle den nächsten, auch wer gerade nichts getan hat. Die Nummern zählen weiter.
  const nummern = f.map((m) => m.knack!.nr);
  r.schritt();
  for (const [i, m] of f.entries()) assert.ok(m.knack!.riegel === 1 && m.knack!.nr === nummern[i] && nummern[i]! > 0);
  const orte = am('schloss', 3).f.map((m) => (m.knack!.aufgabe as SchlossAufgabe).tempo);
  assert.equal(orte.length, 3);
});

test('Was jemand am alten Riegel noch fertig macht, zählt nicht für den nächsten', () => {
  const { r, f, stand, zug } = am('latten', 2), hand = neueKnackhand(), zufall = zufallAus(1);
  for (let n = 0; stand.auf === 0; n++) { assert.ok(n < 200); r.schritt(); const z = knackzug(hand, knackSicht(f[0]!)!, r.welt.zeit, GEUEBT, zufall); if (z) zug(z); }
  // Der zweite hat noch bis zum nächsten Takt die Aufgabe für den ersten Riegel vor sich.
  const a = f[1]!.knack!.aufgabe as LattenAufgabe;
  assert.equal(f[1]!.knack!.riegel, 0);
  assert.ok(zug({ spiel: 'latten', nr: a.bretter.findIndex((_, i) => !a.weg[i] && !bedeckt(a, i)), um: r.welt.zeit }, 1));
  assert.equal(stand.fortschritt, 0);
  r.schritt();
  assert.deepEqual([f[1]!.knack!.riegel, stand.fortschritt], [1, 0]);
});

test('Das Gerät bekommt die ganze Aufgabe gerundet, und nur seine eigene', () => {
  const { r, f } = am('schloss', 2), s = r.sichtFuer(1).ich.knack!, voll = knackSicht(f[0]!)!;
  assert.deepEqual([s.ziel, s.nr, s.aufgabe.art], [voll.ziel, voll.nr, 'schloss']);
  const a = s.aufgabe as SchlossAufgabe, b = voll.aufgabe as SchlossAufgabe;
  assert.ok(a !== b && Math.abs(zeigerOrt(a, r.welt.zeit + 3) - zeigerOrt(b, r.welt.zeit + 3)) < 0.01);
  assert.equal(r.sichtFuer(0).ich.knack ?? null, null);
});
