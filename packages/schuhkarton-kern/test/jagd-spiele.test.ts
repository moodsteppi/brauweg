import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leseAktion } from '../src/jagd/protokoll.js';
import type { Runde } from '../src/jagd/runde.js';
import type { KesselAufgabe, SpielZug } from '../src/jagd/typen.js';
import { DT, SPIEL, WEG } from '../src/jagd/werte.js';
import { SPIELE, bis, eigen, gleich, richtigerZug, rundeMit, spieler, stufe, takte } from './jagd-spiele-hilfe.js';

const sende = (r: Runde, zug: SpielZug, nr = r.welt.alien.pflicht!.nr + 1): boolean => r.handeln(0, { art: 'spiel', nr, zug });
const sekunden = (r: Runde, s: number): void => takte(r, Math.round(s / DT));
const zuege = (r: Runde): (boolean | string)[] => r.sichtFuer(0).ereignisse.flatMap((e): (boolean | string)[] => (e.art === 'spielZug' ? [e.gut] : e.art === 'spielFertig' ? ['fertig'] : []));

for (const art of SPIELE) {
  test(`${art}: nur mit der Sicht lösbar, geübt in 4 bis 9 s, auch mit 200 ms Leitung`, () => {
    for (const leitung of [0, 4]) for (let ab = 1; ab < 60; ab += 12) {
      const r = rundeMit(art, ab), seit = r.welt.zeit, spiele = spieler(r, { leitung });
      spiele();
      bis(r, () => r.welt.alien.pflicht!.fertigUm !== null || stufe(r) !== 'weg', spiele);
      const dauer = r.welt.zeit - seit;
      assert.ok(stufe(r) === 'weg', `Leitung ${leitung}: nicht fertig geworden`);
      assert.ok(dauer >= 3.5 && dauer <= 9, `Leitung ${leitung}: ${dauer} s`);
      assert.ok(!zuege(r).includes(false), `Leitung ${leitung}: ${zuege(r)}`);
      assert.equal(sende(r, { spiel: 'kessel', haelt: true }), false, 'danach nimmt das Spiel nichts mehr an');
    }
  });

  test(`${art}: ein verändertes Gerät ist nicht in einem Takt fertig`, () => {
    const r = rundeMit(art);
    sekunden(r, 2);
    for (let i = 0; i < 500; i++) {
      const a = eigen(r)!.aufgabe!;
      sende(r, a.art === 'kessel' ? { spiel: 'kessel', haelt: i % 2 === 0 } : a.art === 'fliege' ? { spiel: 'fliege', x: a.x, y: a.y }
        : a.art === 'suppe' ? { spiel: 'suppe', winkel: ((i * 0.3) % 1) * 2 * Math.PI - Math.PI } : richtigerZug(a) ?? { spiel: 'kabel', kabel: 0, stecker: 0 });
    }
    assert.equal(r.welt.alien.pflicht!.fertigUm, null);
    assert.ok(zuege(r).filter((z) => z === true).length <= 1, `${zuege(r)}`);
  });
}

test('jede Zugnummer gilt nur einmal, eine Lücke schadet nicht', () => {
  const r = rundeMit('kabel');
  sekunden(r, 1);
  const zug = richtigerZug(eigen(r)!.aufgabe!)!;
  assert.equal(sende(r, zug, 3), true);
  sekunden(r, 1);
  const naechster = richtigerZug(eigen(r)!.aufgabe!)!;
  for (const nr of [1, 2, 3]) assert.equal(sende(r, naechster, nr), false);
  assert.equal(eigen(r)!.nr, 3);
  assert.equal(sende(r, naechster, 9), true);
  assert.deepEqual(zuege(r), [true, true]);
});

test('ein Fehler sperrt 0,8 s, ein Zug für ein anderes Spiel ist keiner', () => {
  const r = rundeMit('socken');
  sekunden(r, 1);
  const a = eigen(r)!.aufgabe!;
  assert.ok(a.art === 'socken');
  assert.equal(sende(r, { spiel: 'fliege', x: 0.5, y: 0.5 }), false);
  assert.equal(eigen(r)!.sperre, 0);
  const b = a.socken.findIndex((s) => !gleich(s, a.socken[0]!, 'farbe'));
  assert.equal(sende(r, { spiel: 'socken', a: 0, b }), true, 'gewertet, als Fehler');
  assert.equal(eigen(r)!.sperre, WEG.sperre);
  sekunden(r, 0.75);
  assert.equal(sende(r, richtigerZug(a)!), false);
  sekunden(r, 0.05);
  assert.equal(eigen(r)!.sperre, 0);
  assert.equal(sende(r, richtigerZug(a)!), true);
  assert.deepEqual(zuege(r), [false, true]);
});

test('Kabel und Socken: zu schnell nach dem letzten guten Zug abgewiesen, Verbundenes bleibt verbunden', () => {
  for (const art of ['kabel', 'socken'] as const) {
    const r = rundeMit(art);
    assert.equal(sende(r, richtigerZug(eigen(r)!.aufgabe!)!), false, 'gleich im ersten Takt');
    sekunden(r, SPIEL[art].abstand);
    const erster = richtigerZug(eigen(r)!.aufgabe!)!;
    assert.equal(sende(r, erster), true);
    const zweiter = richtigerZug(eigen(r)!.aufgabe!)!;
    assert.notDeepEqual(zweiter, erster);
    assert.equal(sende(r, zweiter), false);
    sekunden(r, SPIEL[art].abstand);
    assert.equal(sende(r, erster), false, 'schon erledigt, aber kein Fehler');
    assert.equal(sende(r, zweiter), true);
    assert.deepEqual(zuege(r), [true, true]);
  }
});

test('Kabel: Farbe und Form gehören fest zusammen, falscher Stecker ist ein Fehler', () => {
  const r = rundeMit('kabel');
  sekunden(r, 1);
  const a = eigen(r)!.aufgabe!;
  assert.ok(a.art === 'kabel');
  for (const nach of ['farbe', 'form'] as const) assert.deepEqual(a.kabel.map((k): number => a.stecker.findIndex((s) => s[nach] === k[nach])).sort(), [0, 1, 2, 3]);
  for (const k of a.kabel) assert.equal(a.stecker.findIndex((s) => s.farbe === k.farbe), a.stecker.findIndex((s) => s.form === k.form));
  assert.equal(sende(r, { spiel: 'kabel', kabel: 0, stecker: a.stecker.findIndex((s) => s.farbe !== a.kabel[0]!.farbe) }), true);
  assert.deepEqual(zuege(r), [false]);
});

test('Socken: vier Paare und eine übrig', () => {
  const a = eigen(rundeMit('socken'))!.aufgabe!;
  assert.ok(a.art === 'socken');
  const je = new Map<string, number>();
  for (const s of a.socken) je.set(`${s.farbe} ${s.muster}`, (je.get(`${s.farbe} ${s.muster}`) ?? 0) + 1);
  assert.deepEqual([...je.values()].sort(), [1, 2, 2, 2, 2]);
  assert.equal(new Set(a.socken.map((s) => s.muster)).size, 5);
});

test('Kessel: zu früh, zu spät und Überlaufen sind Fehler; bis 200 ms zu spät zählt noch', () => {
  const giesse = (wieLange: (b: { von: number; bis: number; tempo: number }) => number): (boolean | string)[] => {
    const r = rundeMit('kessel');
    assert.equal(sende(r, { spiel: 'kessel', haelt: false }), false, 'losgelassen, ohne gedrückt zu haben');
    assert.equal(sende(r, { spiel: 'kessel', haelt: true }), true);
    assert.equal(sende(r, { spiel: 'kessel', haelt: true }), false, 'zweimal gedrückt');
    takte(r, Math.round(wieLange((r.welt.alien.pflicht!.aufgabe as KesselAufgabe).becher[0]!) / DT));
    sende(r, { spiel: 'kessel', haelt: false });
    return zuege(r);
  };
  assert.deepEqual(giesse((b) => (b.von + b.bis) / 2 / b.tempo), [true]);
  assert.deepEqual(giesse((b) => b.von / b.tempo - 0.15), [false]);
  assert.deepEqual(giesse((b) => b.bis / b.tempo + 0.15), [true]);
  assert.deepEqual(giesse((b) => b.bis / b.tempo + 0.3), [false]);
  assert.deepEqual(giesse(() => 4), [false], 'übergelaufen, und das späte Loslassen ist kein zweiter Fehler');
});

test('Fliege: Wo sie vor 200 ms war, zählt; wo sie lange vorher war oder nie, nicht. Jede Runde ist schneller', () => {
  /** `ab`: In dieser Runde ist sie zwei Sekunden später wirklich woanders; auf mancher Bahn kommt sie gerade dann zurück. */
  const schlag = (vorher: number, ab = 1): (boolean | string)[] => {
    const r = rundeMit('fliege', ab);
    sekunden(r, 1);
    const wege: { x: number; y: number }[] = [];
    for (let i = 0; i < 40; i++) { const a = eigen(r)!.aufgabe!; assert.ok(a.art === 'fliege'); wege.push({ x: a.x, y: a.y }); r.schritt(); }
    const a = eigen(r)!.aufgabe!;
    assert.ok(a.art === 'fliege');
    if (Math.hypot(a.x - wege[0]!.x, a.y - wege[0]!.y) < 0.3) { assert.ok(ab < 50, 'sie fliegt nicht'); return schlag(vorher, ab + 1); }
    sende(r, { spiel: 'fliege', ...wege[40 - Math.round(vorher / DT)]! });
    return zuege(r);
  };
  assert.deepEqual(schlag(0.05), [true]);
  assert.deepEqual(schlag(0.2), [true]);
  assert.deepEqual(schlag(2), [false]);
  const p = rundeMit('fliege').welt.alien.pflicht!.aufgabe!;
  assert.ok(p.art === 'fliege');
  assert.equal(p.fluege.length, 5);
  for (const [i, f] of p.fluege.entries()) for (const t of [f.tempoX, f.tempoY]) {
    const stufeTempo = SPIEL.fliege.schneller ** i;
    assert.ok(Math.abs(t) >= SPIEL.fliege.tempo.von * stufeTempo && Math.abs(t) <= SPIEL.fliege.tempo.bis * stufeTempo);
  }
});

test('Suppe: zügig ist gut, hastig spritzt, hin und her zählt nicht, gebündelte Züge schaden nicht', () => {
  /** Rührt `s` Sekunden; `buendel` Züge kommen je auf einmal an. */
  const ruehre = (rundenJeSekunde: (t: number) => number, s: number, buendel = 1): Runde => {
    const r = rundeMit('suppe');
    let winkel = 0, wartend: number[] = [];
    for (let i = 0; i < s / DT; i++) {
      winkel += rundenJeSekunde(i * DT) * DT;
      wartend.push((winkel - Math.round(winkel)) * 2 * Math.PI);
      if (wartend.length === buendel) { for (const w of wartend) sende(r, { spiel: 'suppe', winkel: w }); wartend = []; }
      r.schritt();
    }
    return r;
  };
  assert.deepEqual(zuege(ruehre(() => 1.2, 5.3)), [true, true, true, true, true, true, 'fertig']);
  assert.deepEqual(zuege(ruehre(() => -1.2, 5.3)), [true, true, true, true, true, true, 'fertig'], 'andersherum auch');
  assert.deepEqual(zuege(ruehre(() => 1.2, 4, 4)), [true, true, true, true], '200 ms gestockt');
  assert.ok(zuege(ruehre(() => 2.2, 2)).includes(false));
  assert.deepEqual(zuege(ruehre((t) => (t % 1 < 0.5 ? 1 : -1), 6)), []);
});

test('die Lösung geht nur so weit an das Gerät wie nötig', () => {
  const felder = (r: Runde): string[] => Object.keys(eigen(r)!.aufgabe!).sort();
  assert.deepEqual(felder(rundeMit('kessel')), ['anzahl', 'art', 'becher', 'haeltSeit', 'voll']);
  const k = eigen(rundeMit('kessel'))!.aufgabe!;
  assert.ok(k.art === 'kessel' && k.becher && !Array.isArray(k.becher), 'nur der Becher, der dran ist');
  assert.deepEqual(felder(rundeMit('fliege')), ['anzahl', 'art', 'runde', 'umkreis', 'x', 'y'], 'keine Flugbahn');
  assert.deepEqual(felder(rundeMit('suppe')), ['anzahl', 'art', 'hast', 'runden']);
  assert.deepEqual(felder(rundeMit('kabel')), ['art', 'kabel', 'stecker', 'verbunden']);
  assert.deepEqual(felder(rundeMit('socken')), ['art', 'socken']);
});

test('leseAktion lässt nur saubere Züge durch', () => {
  const gut: SpielZug[] = [
    { spiel: 'kessel', haelt: true }, { spiel: 'fliege', x: 0, y: 1 }, { spiel: 'suppe', winkel: -Math.PI }, { spiel: 'kabel', kabel: 3, stecker: 0 }, { spiel: 'socken', a: 0, b: 8 },
  ];
  for (const zug of gut) assert.deepEqual(leseAktion({ art: 'spiel', nr: 1, zug: { ...zug, boese: 1 }, mehr: 2 }), { art: 'spiel', nr: 1, zug });
  for (const zug of [
    null, [], 'kessel', {}, { spiel: 'tee' }, { spiel: 'kessel' }, { spiel: 'kessel', haelt: 1 }, { spiel: 'fliege', x: 1.01, y: 0 }, { spiel: 'fliege', x: NaN, y: 0 },
    { spiel: 'suppe', winkel: 3.2 }, { spiel: 'suppe', winkel: Infinity }, { spiel: 'kabel', kabel: 4, stecker: 0 }, { spiel: 'kabel', kabel: 0.5, stecker: 0 },
    { spiel: 'kabel', kabel: '0', stecker: 0 }, { spiel: 'socken', a: 1, b: 1 }, { spiel: 'socken', a: -1, b: 1 }, { spiel: 'socken', a: 0, b: 9 },
  ]) assert.equal(leseAktion({ art: 'spiel', nr: 1, zug }), null, JSON.stringify(zug));
  for (const nr of [undefined, 0, -1, 1.5, '1', NaN, 2 ** 60]) assert.equal(leseAktion({ art: 'spiel', nr, zug: gut[0] }), null, `nr ${nr}`);
});
