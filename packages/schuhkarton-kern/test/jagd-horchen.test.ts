/** Horchen: Die Welle läuft durchs ganze Haus und verrät, wer sich gerade bewegt. Stillhalten und Verstecke helfen dagegen; unter dem Boden spürt es jeden. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, GLAESER, KAESTEN, TIEFE } from '../src/jagd/arena.js';
import { wellenankunft, wellenweite } from '../src/jagd/horchen.js';
import type { Runde } from '../src/jagd/runde.js';
import { LOECHER } from '../src/jagd/tunnel.js';
import type { EreignisSicht, Mensch, Punkt3, SpielArt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, HORCHEN, KNACKEN, MENSCH, PANNE, TAKT } from '../src/jagd/werte.js';
import { falscherZug, gib, handUeber, raeumeAus, repariere, runde, rundeMitAlien, takte } from './jagd-hilfe.js';
import { bis, stufe } from './jagd-spiele-hilfe.js';

const horche = (r: Runde): boolean => r.handeln(0, { art: 'horchen' });
const laufe = (r: Runde, x: number, z: number, springen = false): void => { r.handeln(1, { art: 'laufen', x, z, springen }); };
const echos = (r: Runde, sitz = 0): Extract<EreignisSicht, { art: 'echo' }>[] => r.sichtFuer(sitz).ereignisse.flatMap((e) => (e.art === 'echo' ? [e] : []));
/** Eine Runde mit Alien und freiem Boden: Der erste Mensch steht hier, die Hand in einem anderen Zimmer. */
function lage(ort: Punkt3, menschen: 1 | 2 | 3 = 1): { r: Runde; f: Mensch } {
  const r = rundeMitAlien(menschen), f = r.welt.menschen[0]!;
  raeumeAus(r);
  versetze(f, ort);
  handUeber(r, { x: 24, z: 40 });
  r.welt.alien.horchPause = 0;
  return { r, f };
}
/** Von hier aus sind es acht Meter geradeaus, ohne die Dinge. */
const BAHN = { x: 45.5, y: 0, z: 4 };
/** Lässt die Welle los und spielt weiter, bis sie überall durch ist. */
function welle(r: Runde, jeTakt: (bis: number) => void = () => {}): void {
  assert.ok(horche(r));
  const w = r.welt.alien.horcht!, f = r.welt.menschen[0]!;
  for (let i = 0; i < 6 * TAKT; i++) { jeTakt(wellenankunft(w, f) - r.welt.zeit); r.schritt(); }
  assert.equal(r.welt.alien.horcht, null);
}

test('Die Welle verrät, wer rennt, springt oder fällt, durch alle Mauern und genau, wo er da war; wer steht oder schleicht, bleibt unentdeckt', () => {
  for (const [was, x, springt, soll] of [['rennt', 1, false, 1], ['steht', 0, false, 0], ['schleicht', MENSCH.leise / MENSCH.tempo - 0.01, false, 0], ['springt auf der Stelle', 0, true, 1]] as const) {
    const { r, f } = lage(BAHN);
    let n = 0;
    // Gesprungen wird erst, wenn die Welle fast da ist: Zwischen zwei Sprüngen steht er ja wieder.
    welle(r, (rest) => { if (++n % 20 === 0 && !springt) versetze(f, BAHN); laufe(r, 0, x, springt && rest < 0.05); });
    const [e, ...mehr] = echos(r);
    assert.deepEqual([e ? 1 : 0, mehr.length], [soll, 0], was);
    if (e) assert.ok(e.mensch === 0 && Math.abs(e.x - BAHN.x) < 0.5 && e.z >= BAHN.z - 0.5 && e.z < BAHN.z + 8, was);
  }
});

test('Sie kommt mit festem Tempo an, und wer erst dann stehen bleibt, wenn er sie über sich sieht, hat es noch geschafft', () => {
  const w = { x: 0, z: 0, seit: 10 };
  assert.deepEqual([wellenweite(w, 9), wellenweite(w, 11)], [0, HORCHEN.tempo]);
  assert.equal(wellenankunft(w, { x: 0, z: HORCHEN.tempo * 2 }), 12);
  /** Rennt bis so kurz vor (positiv) oder nach der Ankunft und bleibt dann stehen. */
  const bleibtStehen = (vorher: number): boolean => {
    const { r, f } = lage(BAHN);
    // Zurück an den Anfang, solange er danach wieder ins Rennen kommt: Weiter hinten steht ein Krachmacher, und den hört es immer.
    welle(r, (rest) => { if (f.z > BAHN.z + 1.4 && rest > 0.25) versetze(f, BAHN); laufe(r, 0, rest > vorher ? 1 : 0); });
    return echos(r).length === 0;
  };
  assert.deepEqual([bleibtStehen(0.3), bleibtStehen(0.05), bleibtStehen(-HORCHEN.nachsicht - 0.3)], [true, true, false]);
});

test('Unter dem Boden spürt es jeden, auch wer sich nicht rührt', () => {
  for (const [i, loch] of LOECHER.entries()) for (const rennt of [false, true]) {
    const { r, f } = lage({ x: loch.x, y: -TIEFE, z: loch.z }, 2);
    welle(r, () => laufe(r, rennt ? Math.sin(i) : 0, rennt ? Math.cos(i) : 0));
    assert.deepEqual(echos(r).map((e) => [e.mensch, e.unten, e.y]), [[0, true, -TIEFE]], `Loch ${i}`);
    assert.ok(f.verdeckt && r.sichtFuer(0).menschen.every((m) => m.id !== 0), 'zu sehen ist er trotzdem nicht');
  }
});

test('Im Versteck, in der Hand und im Glas meldet sie niemanden', () => {
  const tisch = DINGE.find((d) => d.art === 'tisch') ?? DINGE[0]!;
  const faelle: [string, (f: Mensch, r: Runde) => void][] = [
    ['unter einem Ding', (f, r) => { r.welt.dinge.forEach((d, i) => { d.lage = 'steht'; d.x = DINGE[i]!.x; d.z = DINGE[i]!.z; }); versetze(f, { x: tisch.x, y: 0, z: tisch.z }); }],
    ['im Glas', (f, r) => { Object.assign(f, { imGlas: 0, zustand: 'im_glas' }); r.welt.glaeser[0]!.insassen.push(f.id); }],
  ];
  for (const [was, setze] of faelle) {
    const { r, f } = lage(BAHN, 2);
    setze(f, r);
    takte(r, Math.ceil(MENSCH.untertauchen * TAKT) + 1);
    f.lautBis = Infinity;
    r.welt.alien.horchPause = 0;
    welle(r);
    assert.equal(echos(r).filter((e) => e.mensch === 0).length, 0, was);
  }
});

test('Wer an einem Riegel sitzt, den hört es, auch wenn er den Daumen ruhen lässt; abbrechen oder ein leiser Schritt davon weg genügt, auch gleich nach einem Fehler', () => {
  const k = KAESTEN[1]!;
  /** Einer knackt; `tu` läuft in jedem Takt mit der Zeit, bis die Welle da ist. */
  const horcheAmKasten = (tu: (r: Runde, rest: number) => void): number => {
    const { r } = lage({ x: k.x, y: 0, z: k.z - 0.8 });
    r.welt.kaesten[k.nr]!.zustand = 'zu';
    handUeber(r, { x: 58, z: 21 });
    assert.ok(r.handeln(1, { art: 'tun' }));
    r.schritt();
    gib(r, r.welt.menschen[0]!, 'latten');
    welle(r, (rest) => tu(r, rest));
    return echos(r).length;
  };
  const fehler = (r: Runde): void => { const { knack } = r.welt.menschen[0]!; r.handeln(1, { art: 'knack', nr: knack!.nr + 1, zug: falscherZug(knack!.aufgabe, r.welt.zeit)! }); };
  /** Ein Takt mit halbem Stick, dann nichts mehr. */
  const einmal = (vorher: number, tu: (r: Runde) => void): ((r: Runde, rest: number) => void) => { let schon = false; return (r, rest) => { if (!schon && rest < vorher) { schon = true; tu(r); } }; };
  const weg = (r: Runde): void => { r.handeln(1, { art: 'laufen', x: 0, z: -0.4, springen: false }); r.schritt(); r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false }); };
  assert.equal(horcheAmKasten(() => {}), 1, 'sitzt nur davor und wartet ab');
  const lassen = (r: Runde): void => { assert.ok(r.handeln(1, { art: 'lassen' })); };
  assert.equal(horcheAmKasten(einmal(0.4, weg)), 0, 'rechtzeitig weggegangen');
  assert.equal(horcheAmKasten(einmal(0.1, lassen)), 0, 'im letzten Augenblick abgebrochen');
  assert.equal(horcheAmKasten(einmal(0.4, (r) => { fehler(r); lassen(r); })), 0, 'Fehler, dann abgebrochen');
  assert.equal(horcheAmKasten(einmal(0.4, (r) => { lassen(r); assert.ok(r.handeln(1, { art: 'tun' })); })), 1, 'abgebrochen und zu früh weitergemacht');
});

test('Auch wer gerade jemanden aus dem Glas holt, ist zu hören', () => {
  const g = GLAESER[0]!, { r, f } = lage({ x: g.x + 1.6, y: 0, z: g.z }, 2), anderer = r.welt.menschen[1]!;
  handUeber(r, { x: 58, z: 6 });
  Object.assign(anderer, { imGlas: 0, zustand: 'im_glas', x: g.x, z: g.z });
  r.welt.glaeser[0]!.insassen.push(anderer.id);
  assert.ok(r.handeln(1, { art: 'tun' }));
  r.schritt();
  assert.equal(f.zustand, 'befreit');
  welle(r);
  assert.deepEqual(echos(r).map((e) => e.mensch), [f.id]);
});

test('Scheppert es am Riegel, erfährt es das Alien ohne Ort, und nur, wenn es ihn nicht ohnehin sieht', () => {
  for (const [hand, soll] of [[{ x: 58, z: 21 }, 1], [{ x: KAESTEN[1]!.x, z: KAESTEN[1]!.z - 2 }, 0]] as const) {
    const k = KAESTEN[1]!, { r, f } = lage({ x: k.x, y: 0, z: k.z - 0.8 });
    r.welt.kaesten[k.nr]!.zustand = 'zu';
    handUeber(r, hand);
    assert.ok(r.handeln(1, { art: 'tun' }));
    r.schritt();
    gib(r, f, 'latten');
    assert.ok(r.handeln(1, { art: 'knack', nr: f.knack!.nr + 1, zug: falscherZug(f.knack!.aufgabe, r.welt.zeit)! }));
    r.schritt();
    const e = r.sichtFuer(0).ereignisse.filter((x) => x.art === 'scheppern');
    assert.equal(e.length, soll);
    if (e[0]) assert.deepEqual(Object.keys(e[0]).sort(), ['art', 'um'], 'kein Ort dabei');
  }
});

test('Alle sehen die Welle und die Echos: Wen es gehört hat, der weiß es und kann weg', () => {
  const { r, f } = lage(BAHN, 2);
  let n = 0;
  assert.ok(horche(r));
  r.schritt();
  for (const sitz of [0, 1, 2]) {
    const { alien, ereignisse } = r.sichtFuer(sitz);
    assert.deepEqual(alien.horcht, r.sichtFuer(0).alien.horcht);
    assert.ok(alien.horcht && ereignisse.some((e) => e.art === 'horchen'), `Sitz ${sitz}`);
    assert.equal(alien.eigen?.horchPause !== undefined, sitz === 0, 'die Pause kennt nur das Alien');
  }
  for (let i = 0; i < 4 * TAKT; i++) { if (++n % 20 === 0) versetze(f, BAHN); laufe(r, 0, 1); r.schritt(); }
  assert.deepEqual([0, 1, 2].map((sitz) => echos(r, sitz).map((e) => e.mensch)), [[0], [0], [0]]);
});

test('Danach braucht es ' + HORCHEN.pause + ' s; mit voller Hand geht es, bei pfeifendem Kessel nicht', () => {
  const { r } = lage(BAHN);
  const stoere = (...arten: SpielArt[]): void => { r.welt.alien.pannen = arten.map((spiel) => ({ spiel, seit: r.welt.zeit })); };
  assert.ok(horche(r) && !horche(r));
  let n = 0;
  while (r.welt.alien.horchPause > 0) { r.schritt(); n++; assert.ok(n <= HORCHEN.pause * TAKT + 1); }
  assert.ok(Math.abs(n * DT - HORCHEN.pause) <= DT + 1e-9);
  stoere('kessel');
  assert.equal(horche(r), false);
  // Klebt etwas an der Hand, dauert auch diese Pause länger.
  stoere('fliege');
  assert.ok(horche(r));
  assert.ok(Math.abs(r.welt.alien.horchPause - HORCHEN.pause * PANNE.zaeh) < 1e-9);
  r.welt.alien.horchPause = 0;
  stoere();
  Object.assign(r.welt.alien, { traegt: 0 });
  assert.ok(horche(r));
});

test('Geht es weg, ist die Welle vorbei und die Pause steht; war es schnell, darf es danach sofort wieder', () => {
  const { r, f } = lage(BAHN);
  assert.ok(horche(r));
  r.welt.alien.pannen = [{ spiel: 'kabel', seit: r.welt.zeit }];
  assert.ok(repariere(r, 'kabel'));
  bis(r, () => stufe(r) !== null, () => laufe(r, 0, 1));
  takte(r, 2);
  const { horchPause } = r.welt.alien;
  assert.ok(r.welt.alien.horcht === null && horchPause > 5);
  bis(r, () => stufe(r) === 'weg', () => { versetze(f, BAHN); });
  takte(r, 20);
  assert.equal(r.welt.alien.horchPause, horchPause);
  assert.equal(horche(r), false);
  assert.deepEqual(echos(r), []);

  // Beim Anpfiff ist es weg; so endet es einmal schnell und einmal nicht.
  for (const schnell of [true, false]) {
    const s = runde(1), a = s.welt.alien;
    a.horchPause = 7;
    const { k } = (s as unknown as { nach: { k: { melde(e: object): void } }[] }).nach[0]!;
    bis(s, () => stufe(s) === 'weg');
    bis(s, () => stufe(s) === null, () => { if (stufe(s) === 'kommt' && !(s as { _?: boolean })._) { (s as { _?: boolean })._ = true; k.melde({ art: 'spielFertig', spiel: a.pflicht!.spiel, schnell }); } });
    takte(s, 2);
    assert.equal(a.horchPause === 0, schnell, `schnell: ${schnell}, Pause ${a.horchPause}`);
  }
});
