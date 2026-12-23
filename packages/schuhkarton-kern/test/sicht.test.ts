import assert from 'node:assert/strict';
import test from 'node:test';
import { zimmerMitte } from '../src/haus.js';
import { baueSicht, EREIGNIS_FUER, type Gemerkt } from '../src/sicht.js';
import { stelleMoebel } from '../src/welt.js';
import { ZEITEN, TAKT } from '../src/werte.js';
import type { EreignisInhalt, Kontext, Sicht } from '../src/typen.js';
import type { Runde } from '../src/runde.js';
import { runde, takte } from './hilfe.js';

const ALIEN = 0;
/** Alles scharf, damit nur das Geheime fehlt und nicht das Unscharfe. */
function hell(menschen: 1 | 2 | 3 = 2): Runde {
  const r = runde(menschen);
  r.schritt();
  r.welt.alien.scharfRadius = 99;
  return r;
}
const sicht = (r: Runde, ereignisse: EreignisInhalt[], blind = false, sitz = ALIEN): Sicht => baueSicht({
  welt: r.welt, zahlen: r.zahlen, sitze: r.sitze, sitz: r.sitze[sitz]!, ack: 0, teile: [],
  ereignisse: ereignisse.map((e, i): Gemerkt => ({ ereignis: { ...e, nr: i + 1, um: 1 }, blind })),
});

test('Versteckte, Verdeckte und wer in der Kiste sitzt fehlen dem Alien ganz', () => {
  for (const verbergen of [
    (r: Runde): void => { r.welt.menschen[0]!.versteckIn = 2; },
    (r: Runde): void => { r.welt.menschen[0]!.verdeckt = true; },
    (r: Runde): void => { r.welt.wege.paket.insasse = 0; },
  ]) {
    const r = hell();
    assert.equal(r.sichtFuer(ALIEN).menschen.length, 2);
    verbergen(r);
    const s = r.sichtFuer(ALIEN);
    assert.deepEqual(s.menschen.map((f) => f.id), [1]);
    assert.ok(!('insasse' in s.wege.paket));
    assert.equal(r.sichtFuer(2).menschen.length, 2, 'die Mitspielerin sieht beide');
  }
});

test('Was eine versteckte Figur trägt, verrät sie nicht', () => {
  const r = hell();
  const ball = stelleMoebel(r.welt, 'ball', 3, 2);
  ball.getragenVon = 0; r.welt.menschen[0]!.traegt = ball.id;
  assert.ok(r.sichtFuer(ALIEN).moebel.some((m) => m.id === ball.id));
  r.welt.menschen[0]!.versteckIn = 1;
  assert.ok(!r.sichtFuer(ALIEN).moebel.some((m) => m.id === ball.id));
});

test('Außerhalb des scharfen Bereichs: auf Meter gerundet, ohne Zustand, auch das Getragene', () => {
  const r = hell();
  const f = r.welt.menschen[0]!;
  const ball = stelleMoebel(r.welt, 'ball', 4.37, 2.21);
  ball.getragenVon = 0;
  Object.assign(f, { x: 4.37, z: 2.21, zustand: 'graebt', winkel: 1.2, traegt: ball.id, zeichen: { art: 'graben', bis: 99 } });
  r.welt.alien.scharfRadius = 0.5;
  const s = r.sichtFuer(ALIEN);
  const g = s.menschen.find((m) => m.id === 0)!;
  assert.deepEqual([g.x, g.z, g.zustand, g.winkel, g.zeichen, g.traegt, g.unscharf], [4, 2, 'steht', 0, null, null, true]);
  const b = s.moebel.find((m) => m.id === ball.id)!;
  assert.deepEqual([b.x, b.z, b.getragenVon], [4, 2, null]);
});

test('Tunnel: unentdeckt unbekannt, Grabende stehen nur da, entdeckt ohne Grabstand', () => {
  const r = hell();
  r.welt.menschen[0]!.zustand = 'graebt';
  r.welt.wege.tunnel.push({ id: 0, x: 1.234, z: 1, gegraben: 17.5, fertig: false, verdecktVon: 1, entdeckt: false, zu: false });
  const s = r.sichtFuer(ALIEN);
  assert.deepEqual(s.wege.tunnel, []);
  assert.equal(s.menschen[0]!.zustand, 'steht');
  assert.ok(!JSON.stringify(s).includes('17.5') && !JSON.stringify(s).includes('1.234'));
  assert.equal(r.sichtFuer(1).wege.tunnel[0]!.gegraben, 17.5);
  assert.equal(r.sichtFuer(1).menschen[0]!.zustand, 'graebt');
  r.welt.wege.tunnel[0]!.entdeckt = true;
  assert.equal(r.sichtFuer(ALIEN).wege.tunnel[0]!.gegraben, 0);
});

test('Wünsche und Material: Das Alien erfährt nur, was gewählt ist', () => {
  const r = hell();
  r.welt.wuensche = { angebot: ['weich', 'warm', 'schoen', 'spielen'], stimmen: { 0: ['weich'] }, gewaehlt: [], erfuellt: [] };
  r.welt.menschen[0]!.material = ['loeffel'];
  stelleMoebel(r.welt, 'sofa', 3, 2);
  const text = JSON.stringify(r.sichtFuer(ALIEN));
  for (const wort of ['weich', 'warm', 'schoen', 'loeffel', 'feder', 'material', 'geheim', 'angebot', 'stimmen', 'kraftBis', 'versteckIn']) assert.ok(!text.includes(wort), wort);
  assert.equal(r.sichtFuer(1).wuensche.geheim!.angebot.length, 4);
  r.welt.wuensche.gewaehlt = ['weich', 'warm'];
  assert.deepEqual(r.sichtFuer(ALIEN).wuensche, { gewaehlt: ['weich', 'warm'], erfuellt: [] });
});

test('Geräusche: Das Alien erfährt Zimmer und Stufe, nie den Ort, und sehr Leises gar nicht', () => {
  const r = hell();
  r.welt.laerm.geraeusche.push(
    { id: 1, art: 'graben', x: 7.321, z: 3.654, staerke: 0.5, um: 1, von: 0 },
    { id: 2, art: 'schritte', x: 1.111, z: 1, staerke: 0.05, um: 1, von: 0 },
  );
  const s = r.sichtFuer(ALIEN);
  assert.deepEqual(s.laerm.grob, [{ zimmer: 2, stufe: 2, um: 1 }]);
  assert.ok(!JSON.stringify(s).includes('7.321'));
  const e: EreignisInhalt = { art: 'geraeusch', geraeusch: 'graben', x: 7.321, z: 3.654, staerke: 0.5 };
  assert.equal(sicht(r, [e]).ereignisse.length, 0);
  assert.equal(sicht(r, [e], false, 1).ereignisse.length, 1);
});

test('Schlafend oder wegschauend bekommt das Alien weder Figuren noch Möbel noch Turm', () => {
  const nachts = runde();
  takte(nachts, ZEITEN.tag * TAKT + 5);
  const weg = hell();
  weg.welt.alien.regal.wegBis = weg.welt.zeit + 4;
  for (const r of [nachts, weg]) {
    const s = r.sichtFuer(ALIEN);
    assert.equal(s.blind, true);
    assert.deepEqual([s.menschen, s.moebel, s.wege.turm], [[], [], null]);
    assert.equal(r.sichtFuer(1).blind, false);
    assert.equal(r.sichtFuer(1).menschen.length, 2);
  }
  nachts.welt.alien.wachBis = nachts.welt.zeit + 5;
  const s = nachts.sichtFuer(ALIEN);
  assert.deepEqual([s.blind, s.alien.wach, s.alien.lampe], [false, true, true]);
});

test('Ereignisse: Geheimes nur an Menschen, der Turm nur an ein sehendes Alien, ohne Nummer', () => {
  const r = hell();
  const geheim: EreignisInhalt[] = [
    { art: 'material', mensch: 0, material: 'feder' }, { art: 'versteckt', mensch: 0, moebel: 1 },
    { art: 'gegraben', tunnel: 0, fertig: true }, { art: 'kisteBestiegen', mensch: 0 },
    { art: 'draussen', mensch: 0, weg: 'tunnel' }, { art: 'teil', teil: 'x', name: 'y', offen: false },
  ];
  assert.deepEqual(sicht(r, geheim).ereignisse, []);
  assert.equal(sicht(r, geheim, false, 1).ereignisse.length, geheim.length);
  const turm: EreignisInhalt[] = [{ art: 'turmStufe', stufen: 2 }];
  assert.equal(sicht(r, turm, true).ereignisse.length, 0);
  assert.equal(sicht(r, turm, false).ereignisse.length, 1);
  // Lücken in der Zählung verrieten, dass etwas Geheimes geschah.
  assert.ok(!('nr' in sicht(r, turm).ereignisse[0]!));
  assert.equal(EREIGNIS_FUER.geraeusch, 'menschen');
});

test('Geschlossene Zimmer kennt niemand, und Eigenes des Alien bleibt bei ihm', () => {
  const r = hell();
  for (const sitz of [0, 1]) assert.ok(r.sichtFuer(sitz).moebel.every((m) => m.x <= 6));
  assert.ok(r.sichtFuer(ALIEN).alien.eigen);
  assert.ok(!('eigen' in r.sichtFuer(1).alien));
});

test('Zusätze der Regelteile landen nur beim richtigen Empfänger', () => {
  const r = hell();
  const mit = (sitz: number): Sicht['teile'] => baueSicht({
    welt: r.welt, zahlen: r.zahlen, sitze: r.sitze, sitz: r.sitze[sitz]!, ack: 0, ereignisse: [],
    teile: [{ name: 'a', sicht: { alle: { x: 1 }, nurMenschen: { m: 1 }, nurAlien: { al: 1 } } }, { name: 'b', sicht: { nurMenschen: { nur: 1 } } }, { name: 'c', sicht: null }],
  }).teile;
  assert.deepEqual(mit(0), { a: { x: 1, al: 1 } });
  assert.deepEqual(mit(1), { a: { x: 1, m: 1 }, b: { nur: 1 } });
});

test('Neue Felder in der Welt gehen nicht von selbst hinaus', () => {
  const r = hell();
  const w = r.welt as unknown as Record<string, unknown>;
  w.neuesGeheimnis = 'GEHEIM';
  for (const o of [r.welt.menschen[0], r.welt.moebel[0], r.welt.alien, r.welt.wuensche, r.welt.wege, r.welt.wege.turm, r.welt.wege.paket, r.welt.laerm, r.welt.uhr]) {
    (o as unknown as Record<string, unknown>).neuesGeheimnis = 'GEHEIM';
  }
  for (const s of [0, 1]) assert.ok(!JSON.stringify(r.sichtFuer(s)).includes('GEHEIM'), `Sitz ${s}`);
});

test('sichtFuer verändert die Welt nicht und gibt keine Stücke von ihr heraus', () => {
  const r = hell();
  const vorher = JSON.stringify(r.welt);
  for (const sitz of [0, 1, 2]) {
    const s = r.sichtFuer(sitz);
    s.wuensche.gewaehlt.push('warm');
    s.alien.waende.vorn = 1;
    s.alien.blick.x = 77;
    if (s.moebel[0]?.material) s.moebel[0].material.push('seil');
  }
  assert.equal(JSON.stringify(r.welt), vorher);
  assert.deepEqual(r.welt.alien.blick, zimmerMitte(1));
});

// Der Kontext ist Teil des Vertrags; ein Regelteil soll damit ohne Umwege auskommen.
const _vertrag = (k: Kontext): void => k.geraeusch('graben', 1, 1, 0.5, 0);
void _vertrag;
