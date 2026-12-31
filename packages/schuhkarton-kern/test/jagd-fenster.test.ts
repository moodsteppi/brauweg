/** Der Fensterplatz: hinauf vor und nach dem Gießen, das Spiel mit der Kanne, das Versteck zwischen den Blättern und was das Alien dagegen tut. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, FEST, HOCHPLATTEN, KAESTEN, KASTENMASS, MOEBEL, dingPasst, flaecheUnter, istFrei, unterkante } from '../src/jagd/arena.js';
import { neueLauffigur } from '../src/jagd/bewegung.js';
import { lagemacher, netz } from '../src/jagd/bots/gemeinsam.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { BLATTWERK, BLUMENFENSTER, FENSTERBANK, FENSTERSACHEN, GIESSEN, GIESSKANNE, GROSSER_TOPF, PFLANZE, RANKE, imBlattwerk, rankeFlaeche, type GiessAufgabe } from '../src/jagd/fensterplatz.js';
import { anteil, knackSchritt, knackZug, neueKnackaufgabe } from '../src/jagd/knack/index.js';
import { KRACHMACHER, aufKrach } from '../src/jagd/krach.js';
import { leseAktion } from '../src/jagd/protokoll.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Mensch, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, KNACKEN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, GEUEBT, fehlerhaft, gemeldet, greife, handUeber, knackSicht, knackeBis, raeumeAus, rundeMitAlien, spiele, takte } from './jagd-hilfe.js';

const { y: OBEN } = FENSTERBANK, GARNROLLE = MOEBEL.find((m) => m.art === 'garnrolle' && m.x < 5)!, STUFE = FENSTERSACHEN.at(-1)!;
const BANK = HOCHPLATTEN.find((p) => p.art === 'fensterbank')!;
/** Vorn an der Kanne; und zwischen den Blättern, vor dem großen Topf. */
const DAVOR = { x: GIESSKANNE.x + GIESSKANNE.b / 2 + 0.5, y: OBEN, z: GIESSKANNE.z }, DRIN = { x: 2.15, y: OBEN, z: GROSSER_TOPF.z };
/** Einer auf der Bank, die Hand weit weg, und nichts steht im Weg. */
function oben(ort: Punkt3 = DAVOR): { r: Runde; f: Mensch } {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  raeumeAus(r);
  handUeber(r, { x: 30, z: 42 });
  versetze(f, ort);
  return { r, f };
}
/** Gegossen und ausgewachsen. */
function gewachsen(ort = DRIN): { r: Runde; f: Mensch } {
  const da = oben(ort);
  Object.assign(da.r.welt.pflanze, { stufe: 'gewachsen', auf: 1 });
  return da;
}

test('das Fenster stört nichts: kein Ausgang, Rohrloch, Kästchen oder Krachmacher in der Ranke, und unter der Bank läuft man hindurch', () => {
  const fuss = rankeFlaeche(), nah = (p: { x: number; z: number }, rand: number): boolean => Math.abs(p.x - fuss.x) < fuss.b / 2 + rand && Math.abs(p.z - fuss.z) < fuss.t / 2 + rand;
  for (const d of DURCHGAENGE) for (const p of [d.a, d.b]) assert.ok(!nah(p, 1), `Ranke vor ${d.art} ${d.nr}`);
  for (const k of KAESTEN) assert.ok(!nah(k, KASTENMASS.b / 2 + 2 * MENSCH.radius), `Ranke vor Kästchen ${k.nr}`);
  for (const k of KRACHMACHER) assert.ok(!aufKrach(k, fuss.x + 0.5, fuss.z, 0.5), `Ranke auf ${k.art}`);
  for (const m of MOEBEL) if (unterkante(m) === 0) assert.ok(Math.max(Math.abs(m.x - fuss.x) - (m.b + fuss.b) / 2, Math.abs(m.z - fuss.z) - ((m.rund ? m.b : m.t) + fuss.t) / 2) >= 2 * MENSCH.radius, `zu eng an ${m.id}`);
  assert.ok(unterkante(BANK) > MENSCH.hoehe + MENSCH.sprung, 'Darunter stößt sich niemand den Kopf.');
  assert.ok(BLUMENFENSTER.unten > OBEN && BLUMENFENSTER.z - BLUMENFENSTER.breite / 2 >= FENSTERBANK.z0 && BLUMENFENSTER.z + BLUMENFENSTER.breite / 2 <= FENSTERBANK.z1, 'Die Bank ist breiter als das Fenster.');
  // Der Fuß der Ranke bleibt frei, auch wenn das Alien umräumt.
  const { dinge } = rundeMitAlien(1).welt;
  for (const d of dinge) assert.ok(!dingPasst(d.nr, { x: RANKE.x + 0.4, z: RANKE.z }, dinge), `Ding ${d.nr}`);
});

test('oben ist vorn ein Weg von einem Ende zum anderen, an allen Töpfen vorbei', () => {
  let zuletzt = neueLauffigur({ x: 2.2, y: OBEN, z: FENSTERBANK.z1 - 0.4 });
  const { verlauf } = spiele(zuletzt, 2 * TAKT, () => E(0, -1));
  for (const f of verlauf) { assert.equal(fehlerhaft(f), null); if (f.y === OBEN) zuletzt = f; }
  assert.ok(zuletzt.z < FENSTERBANK.z0 + 0.4, `kam nur bis ${zuletzt.z}`);
});

test('vor dem Gießen geht es mühsam hinauf: Garnrolle, umgedrehter Topf, Bank, jedes Mal ein Sprung', () => {
  const auf = (start: { x: number; y: number; z: number }, x: number, z: number, ziel: number): void => {
    const { f, verlauf } = spiele(start, 2 * TAKT, (t, g) => (g.y >= ziel && g.amBoden ? E() : E(x, z, t < 4)));
    assert.equal(f.y, ziel, `von ${start.y} kam er auf ${f.y}`);
    for (const g of verlauf) assert.equal(fehlerhaft(g), null);
  };
  auf({ x: GARNROLLE.x + 0.9, y: 0, z: GARNROLLE.z }, -1, 0, GARNROLLE.y);
  auf({ x: GARNROLLE.x - 0.15, y: GARNROLLE.y, z: GARNROLLE.z }, -1, 0, STUFE.h);
  auf({ x: STUFE.x, y: STUFE.h, z: STUFE.z - 0.3 }, 0, -1, OBEN);
  // Ohne die Stufen nicht: Vom Boden aus ist die Bank zu hoch, und bevor die Ranke hängt, hält man sich an nichts; weiter als auf den Bücherstapel darunter geht es nicht.
  assert.ok(spiele({ x: RANKE.x + 1, y: 0, z: RANKE.z }, 3 * TAKT, (t) => E(-1, 0, t % 14 < 4)).verlauf.every((f) => !f.amBoden || f.y <= 1));
});

test('nach dem Gießen klettert man an der Ranke hinauf und steht zwischen den Blättern', () => {
  for (const dz of [-0.5, 0, 0.5]) {
    const { f, verlauf } = spiele({ x: RANKE.x + 1, y: 0, z: RANKE.z + dz }, 4 * TAKT, (_, g) => (g.y >= OBEN && g.amBoden ? E() : E(-1, 0)), [rankeFlaeche()]);
    assert.ok(f.y === OBEN && verlauf.some((g) => g.zustand === 'klettert'), `${dz}: ${f.x} ${f.y} ${f.z}`);
    assert.ok(imBlattwerk(f, { stufe: 'gewachsen', schwanktSeit: -99 }, 0), `${dz}: steht im Freien bei ${f.x} ${f.z}`);
    for (const g of verlauf) assert.equal(fehlerhaft(g), null);
  }
});

// ---------------------------------------------------------------- Gießen

test('ein Druck auf den großen Knopf, fehlerlos gegossen, und sie wächst; vorher hält nichts, danach die Ranke, bis zum Ende der Runde', () => {
  const { r, f } = oben(), { pflanze } = r.welt, ab = r.welt.zeit;
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  r.schritt();
  const { aufgabe } = f.knack!;
  assert.ok(aufgabe.art === 'giessen' && !r.sichtFuer(1).pflanze.giesst, 'Wer nur davorsteht, kippt die Kanne noch nicht.');
  aufgabe.giesst = true;
  assert.ok(r.sichtFuer(1).pflanze.giesst && !r.sichtFuer(0).pflanze.giesst, 'Im Dunkeln sieht das Alien nicht, dass jemand gießt.');
  assert.equal(r.sichtFuer(1).ich.knack!.ziel.art, 'pflanze');
  knackeBis(r, [f.sitz], () => pflanze.stufe !== 'trocken', 400);
  const gedauert = r.welt.zeit - ab;
  assert.ok(gedauert > GIESSEN.halten && gedauert < 7, `${gedauert} s`);
  assert.deepEqual([pflanze.stufe, f.tutAn, f.zustand], ['waechst', null, 'steht']);
  assert.deepEqual(gemeldet(r, 'gegossen').map((e) => e.mensch), [f.id]);
  takte(r, PFLANZE.waechst * TAKT - 2);
  assert.equal(pflanze.stufe, 'waechst');
  takte(r, 3);
  assert.equal(pflanze.stufe, 'gewachsen');
  assert.ok(!r.handeln(f.sitz, { art: 'tun' }), 'Mehr Wasser will sie nicht.');
  versetze(f, { x: 30, y: 0, z: 42 });
  takte(r, 20 * TAKT);
  assert.equal(r.sichtFuer(0).pflanze.stufe, 'gewachsen', 'Das sieht auch das Alien.');
});

test('steht jemand dort, wo die Ranke herunterkommt, hält sie erst, wenn er weg ist', () => {
  const { r, f } = oben({ x: RANKE.x + 0.1, y: 0, z: RANKE.z }), { pflanze } = r.welt;
  Object.assign(pflanze, { stufe: 'waechst', auf: 1, seit: r.welt.zeit });
  takte(r, (PFLANZE.waechst + 1) * TAKT);
  assert.equal(pflanze.stufe, 'waechst');
  versetze(f, { x: RANKE.x + 1.5, y: 0, z: RANKE.z });
  r.schritt();
  assert.equal(pflanze.stufe, 'gewachsen');
});

test('wer weggeht, fängt beim Gießen von vorn an, und wer läuft, hört auf', () => {
  const { r, f } = oben();
  r.handeln(f.sitz, { art: 'tun' });
  r.schritt();
  const hand = neueKnackhand(), zufall = zufallAus(3);
  for (let n = 0; n < 2 * TAKT; n++) { const zug = knackzug(hand, knackSicht(f)!, r.welt.zeit, GEUEBT, zufall); if (zug) r.handeln(f.sitz, { art: 'knack', nr: f.knack!.nr + 1, zug }); r.schritt(); }
  assert.ok((f.knack!.aufgabe as GiessAufgabe).gehalten > 0.2);
  r.handeln(f.sitz, { art: 'laufen', x: 0, z: 1, springen: false });
  takte(r, 2);
  assert.deepEqual([f.tutAn, f.knack, r.welt.pflanze.fortschritt, r.welt.pflanze.stufe], [null, null, 0, 'trocken']);
});

const kanne = (startwert: number): GiessAufgabe => neueKnackaufgabe('giessen', zufallAus(startwert * 31), 0) as GiessAufgabe;
/** Hält nach Uhr statt nach Augenmaß; liefert, wann sie satt ist, oder null. */
function blind(startwert: number, haelt: (zeit: number) => boolean, bis = 12): number | null {
  const a = kanne(startwert);
  for (let zeit = 0; zeit < bis; zeit += 1 / 40) { knackZug(a, { spiel: 'giessen', giesst: haelt(zeit), um: zeit }, zeit); if (anteil(a) >= 1) return zeit; }
  return null;
}
test('Gießen: Wer nichts tut oder einfach festhält, kommt nicht hin; festgehalten läuft der Topf über und kostet, was schon gut war', () => {
  for (let s = 1; s <= 100; s++) assert.deepEqual([blind(s, () => false), blind(s, () => true)], [null, null], `Startwert ${s}`);
  const a = kanne(3);
  let zeit = 0, falsch = 0;
  knackZug(a, { spiel: 'giessen', giesst: true, um: 0 }, 0);
  while (knackSchritt(a, zeit) !== 'falsch') { zeit += DT; assert.ok(zeit < 5); }
  falsch = zeit;
  assert.deepEqual([a.giesst, a.strahl, a.pegel, a.gehalten], [false, 0, GIESSEN.rest, 0]);
  knackSchritt(a, falsch + KNACKEN.sperre - 2 * DT);
  assert.equal(a.pegel, GIESSEN.rest, 'Solange gesperrt ist, steht alles still.');
});
test('Gießen: Wer hinsieht, ist in vier bis fünf Sekunden fertig, und Gerät und Server rechnen dasselbe, egal wie oft sie nachsehen', () => {
  const dauern = Array.from({ length: 60 }, (_, s) => {
    const a = kanne(s + 1);
    // Mit einer Viertelsekunde Verzug, wie ein Mensch.
    const war: number[] = [];
    for (let zeit = 0; zeit < 20; zeit += 1 / 40) {
      war.push(a.pegel);
      const sieht = war[Math.max(0, war.length - 9)]!;
      knackZug(a, { spiel: 'giessen', giesst: sieht < (GIESSEN.streifen.von + GIESSEN.streifen.bis) / 2, um: zeit }, zeit);
      if (anteil(a) >= 1) return zeit;
    }
    return Infinity;
  }).sort((x, y) => x - y);
  assert.ok(dauern[30]! > 3 && dauern[30]! < 5, `Mitte ${dauern[30]}`);
  assert.ok(dauern.at(-1)! < 8, `längstens ${dauern.at(-1)}`);
  const a = kanne(4), b = structuredClone(a);
  for (const x of [a, b]) knackZug(x, { spiel: 'giessen', giesst: true, um: 0 }, 0);
  for (let zeit = 0; zeit < 0.9; zeit += 0.013) knackSchritt(a, zeit);
  for (const x of [a, b]) knackSchritt(x, 0.9);
  assert.deepEqual(a, b);
});
test('Gießen: Nur ein sauberer Zug kommt durch die Leitung', () => {
  assert.deepEqual(leseAktion({ art: 'knack', nr: 1, zug: { spiel: 'giessen', giesst: true, um: 2, mehr: 1 } }), { art: 'knack', nr: 1, zug: { spiel: 'giessen', giesst: true, um: 2 } });
  assert.equal(leseAktion({ art: 'knack', nr: 1, zug: { spiel: 'giessen', giesst: 1, um: 2 } }), null);
});

// ---------------------------------------------------------------- Verstecken

test('zwischen den Blättern sieht einen das Alien nicht, auch mit der Hand darüber; auf dem Rest der Bank und solange sie trocken ist, schon', () => {
  const { r, f } = gewachsen();
  Object.assign(r.welt.alien, { griffPause: 99, schlagPause: 99 });
  handUeber(r, { x: 4, z: DRIN.z });
  takte(r, MENSCH.untertauchen * TAKT + 1);
  assert.ok(f.verdeckt && r.sichtFuer(0).menschen.length === 0 && r.sichtFuer(1).menschen[0]!.geheim!.verdeckt);
  versetze(f, { x: 1.6, y: OBEN, z: FENSTERBANK.z1 - 0.4 });
  takte(r, MENSCH.untertauchen * TAKT + 1);
  assert.ok(!f.verdeckt && r.sichtFuer(0).menschen.length === 1);
  versetze(f, { ...DRIN, y: 0, x: 1.3, z: GROSSER_TOPF.z + 0.9 });
  takte(r, MENSCH.untertauchen * TAKT + 1);
  assert.ok(!f.verdeckt, 'Unter der Bank verbirgt einen nichts.');
  r.welt.pflanze.stufe = 'trocken';
  versetze(f, DRIN);
  takte(r, MENSCH.untertauchen * TAKT + 1);
  assert.ok(!f.verdeckt);
});

test('greift das Alien ins Laub, schwankt es auseinander: Wer darin steckt, ist zu sehen, hat aber noch Zeit zum Springen', () => {
  const { r, f } = gewachsen();
  handUeber(r, { x: 3, z: DRIN.z });
  takte(r, MENSCH.untertauchen * TAKT + 1);
  Object.assign(r.welt.alien, { griffPause: 0, schlagPause: 99 });
  greife(r, { x: BLATTWERK.x1 - 1, z: GROSSER_TOPF.z });
  while (gemeldet(r, 'blaetter').length === 0) { r.schritt(); assert.ok(r.welt.zeit < 60); }
  const ab = r.welt.zeit;
  r.schritt();
  assert.ok(!f.verdeckt && r.sichtFuer(0).menschen.length === 1);
  assert.equal(gemeldet(r, 'fehlgriff').length, 0);
  // Tippt es sofort nach, hat er sie bis dahin fast eine Sekunde kommen sehen.
  for (let n = 0; !r.welt.alien.traegt; n++) { greife(r, f); r.schritt(); assert.ok(n < 80); }
  assert.ok(r.welt.zeit - ab >= PFLANZE.griffPause, `${r.welt.zeit - ab} s`);
});
test('niemand hat gegriffen: Nach einer Weile verstecken die Blätter wieder, und ein zweiter Griff in schwankende ist ein Fehlgriff', () => {
  const { r, f } = gewachsen();
  Object.assign(r.welt.pflanze, { schwanktSeit: r.welt.zeit });
  Object.assign(r.welt.alien, { griffPause: 99, schlagPause: 99 });
  takte(r, (PFLANZE.schwankt + MENSCH.untertauchen) * TAKT - 3);
  assert.ok(!f.verdeckt);
  takte(r, 6);
  assert.ok(f.verdeckt);
  versetze(f, { x: 30, y: 0, z: 30 });
  Object.assign(r.welt.alien, { griffPause: 0 });
  handUeber(r, { x: 2, z: GROSSER_TOPF.z });
  for (const [art, n] of [['blaetter', 1], ['fehlgriff', 1]] as const) {
    r.welt.alien.griffPause = 0;
    greife(r, { x: 1.4, z: GROSSER_TOPF.z });
    takte(r, 0.6 * TAKT);
    assert.equal(gemeldet(r, art).length, n, art);
  }
});

test('die Bots laufen an der Ranke vorbei und nicht hinein, und auf die Bank finden sie auch', () => {
  const { knoten } = netz(), lage = lagemacher(), { welt } = oben().r, vorher = lage(welt).zu.reduce((a, b) => a + b, 0);
  welt.pflanze.stufe = 'gewachsen';
  const nachher = lage(welt);
  assert.ok(nachher.zu.reduce((a, b) => a + b, 0) > vorher && nachher.fest.some((f) => f.id === 'ranke'));
  for (const k of knoten) if (k.y === 0 && Math.hypot(k.x - RANKE.x, k.z - RANKE.z) < 3 && !nachher.zu[k.nr]) assert.ok(istFrei(k.x, k.y, k.z, nachher.fest), `${k.x} ${k.z}`);
  const da = knoten.filter((k) => k.y === OBEN && flaecheUnter(k.x, k.z, k.y, FEST)?.id === 'fensterbank'), hinauf = knoten.flatMap((k) => k.kanten.filter((e) => k.y < OBEN && da.some((d) => d.nr === e.nach)));
  assert.ok(da.length > 5 && hinauf.length > 0, `${da.length} Stellen, ${hinauf.length} Wege hinauf`);
});
