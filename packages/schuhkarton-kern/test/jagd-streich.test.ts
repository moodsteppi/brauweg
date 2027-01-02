import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMINO, DOMINOKNALL, FERNSEHER, HEIZREGLER, LAERMORT, MASCHINEN, STATIONEN, STREICHE, dingPasst, festmacher, istFrei, raumBei, unterkante } from '../src/jagd/arena.js';
import type { Runde } from '../src/jagd/runde.js';
import { schalterLoesung, umgelegt } from '../src/jagd/spiele/schalter.js';
import { richtungsWinkel } from '../src/jagd/krach.js';
import { neueAufgabe, spielFertig, spielZug } from '../src/jagd/spiele/index.js';
import { streicheAus, vorStreich } from '../src/jagd/tun.js';
import type { Mensch, Pannenart, StreichSicht } from '../src/jagd/typen.js';
import { versetze, wirfUm } from '../src/jagd/welt.js';
import { DT, KRACH, PANNE, SPIEL, STOERT, STREICH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { HAUS, gemeldet, handUeber, rundeMitAlien, takte } from './jagd-hilfe.js';

function lage(nr = 0): { r: Runde; f: Mensch; tu: () => boolean; hin: (nr: number) => void; ganz: (nr: number) => void } {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!, hin = (n: number): void => { versetze(f, STREICHE[n]!); };
  handUeber(r, { x: 60, z: 12 });
  hin(nr);
  // Erst die eine Panne von allein, dann die Ruhe danach: Ab hier kommt ihm nur noch ein Streich dazwischen.
  while (r.welt.pannen.length === 0) r.schritt();
  r.welt.pannen = [];
  while (!bereit(r)[nr] || !bereit(r)[0]) r.schritt();
  const tu = (): boolean => r.handeln(1, { art: 'tun' });
  return { r, f, hin, tu, ganz: (n) => { hin(n); assert.equal(tu(), true); bis(r, n, 'trifft'); } };
}
/** Spielt weiter, bis die Maschine so weit ist, und einen Takt mehr. */
const bis = (r: Runde, nr: number, was: 'los' | 'trifft'): void => { const { seit } = r.welt.streiche.at(-1)!; while (r.welt.zeit < seit + STREICH.ablauf[nr]![was] + DT / 2) r.schritt(); };
const laeuft = (r: Runde, sitz = 1): StreichSicht[] => r.sichtFuer(sitz).streiche;
const kaputt = (r: Runde): Pannenart[] => r.welt.pannen.map((p) => p.spiel);
const bereit = (r: Runde, sitz = 1): boolean[] => streicheAus(r.sichtFuer(sitz)).map((s) => s.bereit);

test('Horcht das Alien, während jemand ansetzt, findet es ihn, auch wenn er sich danach nicht mehr rührt', () => {
  const { r, f, tu } = lage(), ab = r.letztesEreignis;
  assert.equal(tu(), true);
  r.welt.alien.horchPause = 0;
  assert.equal(r.handeln(0, { art: 'horchen' }), true);
  takte(r, 5 * TAKT);
  assert.deepEqual(r.sichtFuer(0, ab).ereignisse.flatMap((e) => (e.art === 'echo' ? [e.mensch] : [])), [f.id]);
});

test('acht Stellen in sieben Räumen, jede erreichbar; dunkel, dreimal taub, spurlos, langsam und ein Köder', () => {
  assert.deepEqual([STREICHE.length, new Set(STREICHE.map((s) => raumBei(s.x, s.z))).size], [8, 7]);
  assert.equal(new Set(STREICHE.map((s) => s.spiel && STOERT[s.spiel])).size, 5);
  for (const [i, s] of STREICHE.entries()) {
    assert.equal(s.nr, i);
    assert.ok(istFrei(s.x, s.y, s.z, HAUS), `${s.spiel} steckt in etwas`);
    // In den Heizraum langt es durch die Tür hinein und hockt selbst davor im Wohnzimmer.
    if (s.spiel) assert.ok(raumBei(STATIONEN[s.spiel].x, STATIONEN[s.spiel].z) === (i === HEIZREGLER ? 'wohnzimmer' : raumBei(s.x, s.z)), 'repariert wird im selben Zimmer');
  }
});

test('wo keiner mehr geht, wissen die Menschen es; das Alien nicht', () => {
  const { r, ganz } = lage(), vorbei = (sitz = 1): boolean[] => streicheAus(r.sichtFuer(sitz)).map((s) => s.vorbei);
  assert.deepEqual(vorbei(), [false, false, false, false, false, false, false, false]);
  ganz(0);
  // Solange es kaputt ist, geht nur der Köder, aber nur dieser hier ist für die Runde vorbei.
  assert.deepEqual([bereit(r), vorbei()], [[false, true, false, false, false, false, false, false], [true, false, false, false, false, false, false, false]]);
  assert.deepEqual(vorbei(0), [false, false, false, false, false, false, false, false]);
  r.welt.pannen = [];
  while (!bereit(r)[2]) r.schritt();
  ganz(2);
  ganz(DOMINO);
  assert.deepEqual(vorbei(), [true, false, true, false, false, false, false, false], 'Dominosteine, Fernseher, Motor, Hahn, Heizung und Planet gehen wieder');
});

test('ein Druck: Er wird an die Maschine geführt, lässt los, ist frei, und erst mit dem Einschlag ist es kaputt', () => {
  for (const { nr, spiel, x, y, z, winkel } of STREICHE) {
    const { r, f, tu } = lage(nr), ab = r.letztesEreignis, { los, trifft, ende } = STREICH.ablauf[nr]!;
    assert.ok(STREICH.hin < los && los < trifft && (LAERMORT[nr] !== undefined || trifft < ende));
    versetze(f, { x: x + 0.3, y, z: z + (nr === FERNSEHER ? -0.2 : 0.2) });
    assert.equal(bereit(r)[nr], true);
    assert.equal(tu(), true);
    assert.ok(f.lautBis >= r.welt.zeit + STREICH.laut - 1e-9);
    assert.equal(tu(), false, 'nicht zweimal');
    // Loslaufen hilft nicht mehr: So lange ist er gebunden.
    r.handeln(1, { art: 'laufen', x: 1, z: 1, springen: true });
    takte(r, Math.round((STREICH.hin + DT) / DT));
    assert.ok(Math.hypot(f.x - x, f.z - z) < 1e-6 && Math.abs(Math.atan2(Math.sin(f.winkel - winkel), Math.cos(f.winkel - winkel))) < 1e-6, 'er steht genau dort, wo die Hände hingehören');
    assert.deepEqual([f.zustand, laeuft(r)[0]?.stufe, kaputt(r)], ['sabotiert', 'setztAn', []]);
    bis(r, nr, 'los');
    assert.notEqual(f.zustand, 'sabotiert');
    assert.deepEqual([laeuft(r)[0]?.stufe, kaputt(r)], ['laeuft', []], 'noch ist nichts kaputt');
    r.schritt();
    assert.ok(Math.hypot(f.x - x, f.z - z) > 0.1, 'er läuft schon weg');
    // Liefe er weiter, träte er irgendwo auf einen Krachmacher, und das hörte das Alien auch.
    r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false });
    assert.deepEqual(bereit(r), nr === DOMINO ? [true, false, true, true, true, true, true, true] : [false, true, false, false, false, false, false, false], 'nichts Zweites zum Kaputtmachen, solange eines läuft');
    bis(r, nr, 'trifft');
    const wirkt = spiel ? ['panne'] : [], hoert = spiel ?? 'laerm', arten = (sitz: number): string[] => r.sichtFuer(sitz, ab).ereignisse.map((e) => e.art).filter((a) => a === 'streich' || a === 'panne' || (a === 'laerm' && hoert === 'laerm'));
    assert.deepEqual([laeuft(r)[0]?.stufe, kaputt(r)], ['vorbei', spiel ? [spiel] : []]);
    assert.deepEqual(arten(1), ['streich', ...wirkt]);
    assert.deepEqual(arten(0), spiel ? wirkt : ['laerm'], 'wer es war und wo er stand, erfährt das Alien nicht');
    assert.equal(tu(), false, 'nicht zweimal');
  }
});

test('außer Reichweite, vom Tisch aus und als Alien geht es nicht', () => {
  const { r, f, tu } = lage(0), { x, z } = STREICHE[0]!;
  versetze(f, { x, y: 0, z: z + STREICH.reichweite + 0.05 });
  assert.equal(tu(), false);
  versetze(f, { x, y: 1.5, z });
  assert.equal(vorStreich(f), null);
  assert.equal(r.handeln(0, { art: 'tun' }), false);
  assert.deepEqual(kaputt(r), []);
});

test('was etwas kaputt macht, geht einmal je Runde, und dazwischen hat das Alien lange Ruhe', () => {
  const { r, hin, tu, ganz } = lage(0), { alien } = r.welt;
  ganz(0);
  hin(2);
  assert.equal(tu(), false, 'es ist noch etwas kaputt');
  r.schritt();
  r.welt.pannen = [];
  takte(r, Math.round((PANNE.ruhe - 1) / DT));
  assert.deepEqual([tu(), bereit(r)], [false, [false, true, false, false, false, false, false, false]], 'heil, aber noch Ruhe');
  for (let i = 0; i < 2 / DT; i++) { r.welt.pannen = []; r.schritt(); }
  assert.deepEqual(bereit(r), [false, true, true, true, true, true, true, true]);
  ganz(2);
  for (let i = 0; i < (PANNE.ruhe + 1) / DT; i++) { r.welt.pannen = []; r.schritt(); }
  assert.deepEqual(bereit(r), [false, true, false, true, true, true, true, true], 'die anderen Stellen waren noch nicht dran');
});

test('die Menschen erfahren, um welche Zeit es wieder geht, und genau dann geht es; das Alien erfährt nichts', () => {
  const { r, ganz } = lage(0), wieder = (sitz = 1): (number | null)[] => streicheAus(r.sichtFuer(sitz)).map((s) => s.wieder);
  assert.deepEqual(wieder(), [null, null, null, null, null, null, null, null], 'es geht ja alles');
  ganz(2);
  assert.deepEqual(wieder(), [null, null, null, null, null, null, null, null], 'solange es kaputt ist, weiß es niemand');
  while (r.welt.zeit < 2 * PANNE.ruhe + 60 && wieder()[0] === null) { r.welt.pannen = []; r.schritt(); }
  const um = wieder();
  assert.deepEqual(um, [um[0], null, null, um[0], um[0], um[0], um[0], um[0]], 'der Laser ging nur einmal, die Dominosteine gehen');
  assert.ok(Math.abs(um[0]! - r.welt.zeit - PANNE.ruhe) < 0.1);
  assert.deepEqual(wieder(0), [null, null, null, null, null, null, null, null]);
  while (!bereit(r)[0]) { r.welt.pannen = []; r.schritt(); }
  assert.ok(Math.abs(r.welt.zeit - um[0]!) < 2 * DT);
  ganz(DOMINO);
  const steine = wieder()[DOMINO]!;
  assert.ok(steine > r.welt.zeit + 10);
  while (!bereit(r)[DOMINO]) { r.welt.pannen = []; r.schritt(); }
  assert.ok(Math.abs(r.welt.zeit - steine) < 2 * DT);
});

test('endet die Runde, bevor die Pause um ist, zählt niemand mehr auf etwas herunter, das nicht kommt', () => {
  const { r } = lage(0), { uhr } = r.welt, alle = (): [boolean, number | null][] => streicheAus(r.sichtFuer(1)).map((s) => [s.vorbei, s.wieder]);
  r.welt.pannen = [{ spiel: 'kessel', seit: r.welt.zeit }]; r.schritt(); r.welt.pannen = [];
  assert.deepEqual(alle().map(([v, w]) => [v, w !== null]), [[false, true], [false, false], [false, true], [false, true], [false, true], [false, true], [false, true], [false, true]]);
  uhr.verlaengerung = 0; uhr.dauer = r.welt.zeit + PANNE.ruhe + PANNE.keineVorEnde - 1;
  assert.deepEqual(alle(), [[true, null], [false, null], [true, null], [true, null], [true, null], [true, null], [true, null], [true, null]]);
});

test('ist etwas kaputt, repariert das Alien gerade oder ist die Runde fast um, geht nur noch der Köder', () => {
  const { r } = lage(0), { alien, uhr } = r.welt, nein = [false, true, false, false, false, false, false, false];
  assert.deepEqual(bereit(r), [true, true, true, true, true, true, true, true]);
  r.welt.pannen = [{ spiel: 'kessel', seit: 0 }];
  assert.deepEqual(bereit(r), nein);
  r.welt.pannen = [];
  assert.deepEqual(bereit(r), [true, true, true, true, true, true, true, true]);
  uhr.dauer = r.welt.zeit + PANNE.keineVorEnde - 1;
  assert.deepEqual(bereit(r), [true, true, true, true, true, true, true, true], 'es kommt ja noch die Verlängerung');
  uhr.verlaengerung = 0;
  assert.deepEqual(bereit(r), nein);
});

test('das Alien erfährt nicht, welche Stelle gerade bereit ist', () => {
  const { r } = lage(0);
  assert.equal(r.sichtFuer(0).zusatz.streich, undefined);
  assert.ok(r.sichtFuer(1).zusatz.streich);
});

test('wen das Alien packt oder umwirft, bevor es losgeht, der hat nichts angestellt, und die Stelle ist wieder bereit', () => {
  for (const was of ['packen', 'werfen'] as const) {
    const { r, f, tu } = lage(2);
    assert.equal(tu(), true);
    takte(r, 6);
    if (was === 'werfen') wirfUm(f, { x: f.x + 1, z: f.z }, 1);
    else { handUeber(r, f); for (let i = 0; i < 12 && f.zustand === 'sabotiert'; i++) { r.handeln(0, { art: 'greifen', x: f.x, z: f.z }); r.schritt(); } assert.equal(f.zustand, 'zappelt', 'er ist leichte Beute'); }
    r.schritt();
    assert.deepEqual([r.welt.streiche, kaputt(r)], [[], []]);
    assert.equal(streicheAus(r.sichtFuer(1))[2]!.vorbei, false);
  }
});

test('was von selbst läuft, hält niemand mehr auf, auch wenn das Alien ihn dann packt', () => {
  const { r, f, tu } = lage(2);
  assert.equal(tu(), true);
  bis(r, 2, 'los');
  wirfUm(f, { x: f.x + 1, z: f.z }, 1);
  bis(r, 2, 'trifft');
  assert.deepEqual(kaputt(r), ['rohr']);
});

test('das Alien erfährt vom Ansetzen nur, wenn es hinsieht; die laufende Maschine sieht jeder, aber nicht, wer es war', () => {
  const { r, f, tu } = lage(1);
  assert.equal(tu(), true);
  r.schritt();
  assert.deepEqual([laeuft(r, 0), laeuft(r).map((s) => s.mensch)], [[], [f.id]]);
  handUeber(r, f);
  assert.deepEqual(laeuft(r, 0).map((s) => [s.stufe, s.mensch]), [['setztAn', f.id]]);
  handUeber(r, { x: 60, z: 12 });
  bis(r, 1, 'los');
  assert.deepEqual(laeuft(r, 0).map((s) => [s.stufe, s.mensch]), [['laeuft', null]]);
});

test('solange eine Sabotage läuft, geht von allein nichts kaputt', () => {
  const r = rundeMitAlien(2);
  r.welt.streiche = [{ nr: 2, stufe: 'laeuft', seit: 1e6, mensch: 0 }];
  takte(r, (PANNE.erste.bis + 5) / DT);
  assert.deepEqual(kaputt(r), []);
  r.welt.streiche = [];
  r.schritt();
  assert.equal(kaputt(r).length, 1);
});

test('die Dominosteine gehen vom Anpfiff an, sieben Sekunden später hört das Alien, aus welcher Richtung es kracht, und danach geht es wieder', () => {
  const r = rundeMitAlien(2), f = r.welt.menschen[0]!, tu = (): boolean => r.handeln(1, { art: 'tun' }), ort = STREICHE[DOMINO]!, { los, trifft } = STREICH.ablauf[DOMINO]!;
  const laerm = (ab: number): number[] => r.sichtFuer(0, ab).ereignisse.flatMap((e) => (e.art === 'laerm' ? [e.richtung] : []));
  const hand = { x: 60, z: 12 };
  handUeber(r, hand);
  versetze(f, ort);
  assert.deepEqual(bereit(r), [false, true, false, false, false, false, false, false]);
  const ab = r.letztesEreignis, um = r.welt.zeit;
  assert.equal(tu(), true);
  bis(r, DOMINO, 'los');
  assert.equal(f.zustand, 'steht', 'er kann sofort weglaufen');
  assert.ok(trifft - los >= 5 && trifft - los <= 10);
  while (r.welt.zeit < um + trifft - DT * 1.5) r.schritt();
  assert.deepEqual(laerm(ab), [], 'die kleinen hört es nicht');
  bis(r, DOMINO, 'trifft');
  const [richtung, ...mehr] = laerm(ab), wohin = Math.atan2(DOMINOKNALL.x - hand.x, DOMINOKNALL.z - hand.z) - richtungsWinkel(richtung!);
  assert.deepEqual([mehr, kaputt(r), r.welt.alien.pflicht], [[], [], null], 'kaputt ist nichts');
  assert.ok(Math.abs(Math.atan2(Math.sin(wohin), Math.cos(wohin))) <= Math.PI / 8 + KRACH.wackelt + 1e-6);
  assert.equal(laerm(0).length > 0 && r.sichtFuer(1, ab).ereignisse.some((e) => e.art === 'laerm'), false, 'das Zeichen bekommt nur das Alien');
  // Solange sie liegen und aufstehen, geht nichts. Dann alles von vorn.
  const { liegt, stehtAuf } = STREICH.domino;
  while (r.welt.zeit < um + trifft + liegt + stehtAuf - 2 * DT) { assert.equal(bereit(r)[DOMINO], false); r.welt.pannen = []; r.schritt(); }
  takte(r, 4);
  assert.deepEqual([r.welt.streiche, bereit(r)[DOMINO]], [[], true]);
  versetze(f, ort);
  assert.equal(tu(), true);
});

test('ein Alien, das weg ist oder dem der Fernseher in den Ohren dröhnt, hört auch die Dominosteine nicht', () => {
  for (const was of ['heim', 'fernseher', 'nichts'] as const) {
    const r = rundeMitAlien(2), { alien } = r.welt;
    handUeber(r, { x: 60, z: 12 });
    versetze(r.welt.menschen[0]!, STREICHE[DOMINO]!);
    assert.equal(r.handeln(1, { art: 'tun' }), true);
    if (was !== 'nichts') r.welt.pannen = [{ spiel: was === 'heim' ? 'kessel' : was, seit: r.welt.zeit }];
    if (was === 'heim') { handUeber(r, STATIONEN.kessel); assert.equal(r.handeln(0, { art: 'reparieren', spiel: 'kessel' }), true); }
    while (r.welt.zeit < r.welt.streiche[0]!.seit + STREICH.ablauf[DOMINO]!.trifft - 2 * DT) r.schritt();
    assert.equal(alien.pflicht?.stufe, was === 'heim' ? 'weg' : undefined);
    const ab = r.letztesEreignis;
    while (r.welt.streiche[0]!.stufe !== 'vorbei') r.schritt();
    assert.equal(r.sichtFuer(0, ab).ereignisse.some((e) => e.art === 'laerm'), was === 'nichts', was);
  }
});

test('von allein geht trotzdem etwas kaputt, auch wenn gerade Steine fallen', () => {
  const r = rundeMitAlien(2);
  r.welt.streiche = [{ nr: DOMINO, stufe: 'laeuft', seit: 1e6, mensch: 0 }];
  takte(r, (PANNE.erste.bis + 5) / DT);
  assert.equal(kaputt(r).length, 1);
});

test('das Aufziehauto ist im Weg, solange es steht, unterwegs nicht, und danach liegt es an der Wand', () => {
  const { auto } = MASCHINEN, fest = festmacher(), { dinge } = lage(0).r.welt, frei = (stufe: 'setztAn' | 'laeuft' | 'vorbei' | null, p: { x: number; z: number }): boolean => istFrei(p.x, 0, p.z, fest({ dinge, streiche: stufe ? [{ nr: 0, stufe }] : [] }));
  assert.deepEqual([null, 'setztAn' as const, 'laeuft' as const, 'vorbei' as const].map((s) => [frei(s, auto), frei(s, auto.wrack)]), [[false, true], [false, true], [true, true], [true, false]]);
});

test('Laser und Dominosteine passen dorthin, wo sie stehen', () => {
  const { laser: l, domino: d } = MASCHINEN;
  // Der Strahl geht über alles hinweg, was am Boden liegt, und unter der Tischplatte hindurch.
  for (let x = l.muendung.x + 0.1; x < l.ziel.x - 0.3; x += 0.1) assert.ok(HAUS.every((k) => Math.abs(k.x - x) > k.b / 2 || Math.abs(k.z - l.z) > k.t / 2 || k.y < l.muendung.y - 0.3 || unterkante(k) > l.muendung.y + 0.3), `bei ${x} ist etwas im Weg`);
  for (const [i, s] of d.steine.entries()) {
    const naechster = d.steine[i + 1];
    // Jeder ist hoch genug für den nächsten, und in die Lücke passt niemand.
    if (naechster) { const luecke = s.z - (naechster.z + naechster.t); assert.ok(luecke > 0.3 && luecke < 0.5 && s.h > 2 * luecke, `Lücke ${i}: ${luecke}`); }
    else assert.ok(Math.hypot(s.z - d.brett.z, d.brett.y) < s.h, 'der letzte reicht bis ans Regal');
  }
  assert.ok(!dingPasst(0, { x: MASCHINEN.auto.x, z: 3 }, []), 'auf die Strecke des Autos stellt das Alien nichts');
});

test('Schalter: jeder legt seine Nachbarn mit um, am Anfang ist nie alles an, und zwei oder drei Züge genügen immer', () => {
  assert.deepEqual(umgelegt([true, true, true, true], 0), [false, false, true, true]);
  assert.deepEqual(umgelegt([true, true, true, true], 2), [true, false, false, false]);
  const lagen = new Set<string>();
  for (let s = 1; s <= 200; s++) {
    const a = neueAufgabe('schalter', zufallAus(s), 0);
    assert.ok(a.art === 'schalter' && a.an.length === SPIEL.schalter.anzahl && !spielFertig(a));
    lagen.add(a.an.join());
    let n = 0;
    for (let [nr] = schalterLoesung(a.an); nr !== undefined; [nr] = schalterLoesung(a.an)) { assert.notEqual(spielZug(a, { spiel: 'schalter', nr }, 0), 'falsch'); n++; }
    assert.ok(spielFertig(a) && (n === 2 || n === 3), `${n} Züge`);
    assert.equal(spielZug(a, { spiel: 'schalter', nr: 0 }, 0), 'nichts', 'fertig ist fertig');
  }
  assert.equal(lagen.size, 10, 'sechs mit zwei Zügen, vier mit dreien');
});
