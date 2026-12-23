import assert from 'node:assert/strict';
import test from 'node:test';
import { lieferplatz } from '../src/geschenke.js';
import { beruehrt, grundflaeche, innenwaende, ueberlappen, umfeldFuer } from '../src/haus.js';
import type { Runde } from '../src/runde.js';
import type { GeschenkArt, Moebel, WunschArt } from '../src/typen.js';
import { freierPlatz, stelleMoebel } from '../src/welt.js';
import { ALIEN, GESCHENKE, MENSCH, MOEBEL, TAKT, WUENSCHE, WUNSCH, ZEITEN } from '../src/werte.js';
import { ablegen, ALIEN_SITZ, drehbuch, ereignisse, sek, springe } from './ablauf-hilfe.js';
import { runde, takte } from './hilfe.js';

/** Eine Runde, in der genau diese zwei Wünsche gelten. */
function mit(a: WunschArt, b: WunschArt = a === 'warm' ? 'weich' : 'warm', zimmer: 1 | 2 | 3 = 1): Runde {
  const r = runde(2);
  takte(r, sek(WUNSCH.wahlzeit) + 1);
  r.welt.zimmer = zimmer;
  Object.assign(r.welt.wuensche, { gewaehlt: [a, b], erfuellt: [false, false] });
  return r;
}
const regal = (r: Runde, auf = true): boolean => r.handeln(ALIEN_SITZ, { art: 'regal', auf });
const schenke = (r: Runde, wunsch: WunschArt, ding: GeschenkArt): boolean => r.handeln(ALIEN_SITZ, { art: 'schenken', wunsch, ding });
const geschenkte = (r: Runde): Moebel[] => r.welt.moebel.filter((m) => m.geschenktAm !== null);
const WEG = sek(ALIEN.wegschauen);

test('Alle acht Dinge stehen in der Tabelle, und ihr Nutzen deckt sich mit den Möbelwerten', () => {
  assert.deepEqual(Object.keys(GESCHENKE).sort(), ['ball', 'decke', 'fernseher', 'pappfigur', 'sofa', 'suppe', 'teppich', 'wecker']);
  for (const [art, { flucht }] of Object.entries(GESCHENKE) as [GeschenkArt, (typeof GESCHENKE)[GeschenkArt]][]) {
    assert.deepEqual(flucht.filter((n) => n === 'seil' || n === 'feder' || n === 'loeffel'), MOEBEL[art].material, `Material: ${art}`);
    assert.equal(flucht.includes('stufe'), MOEBEL[art].stufe, `Stufe: ${art}`);
    assert.ok(Object.values(WUENSCHE).some((w) => w.dinge.includes(art)), `${art} erfüllt einen Wunsch`);
  }
  assert.deepEqual(GESCHENKE.ball.flucht, [], 'der Ball hilft bei keiner Flucht');
});

test('Griff ins Regal: vier Sekunden weg, und alle sehen das', () => {
  const r = mit('warm');
  assert.equal(regal(r), true);
  takte(r, 1);
  for (const sitz of [0, 1, 2]) {
    assert.equal(r.sichtFuer(sitz).alien.schautWeg, true);
    assert.equal(r.sichtFuer(sitz).ereignisse.filter((e) => e.art === 'regal' && e.auf).length, 1);
  }
  assert.equal(r.sichtFuer(ALIEN_SITZ).blind, true);
  assert.deepEqual(r.sichtFuer(ALIEN_SITZ).alien.eigen!.regal.auswahl.map((f) => f.wunsch), ['warm', 'weich']);
  assert.equal(r.sichtFuer(1).alien.eigen, undefined, 'was im Regal liegt, sehen die Menschen nicht');
  takte(r, WEG - 2);
  assert.equal(r.sichtFuer(ALIEN_SITZ).blind, true);
  takte(r, 2);
  assert.equal(r.sichtFuer(ALIEN_SITZ).blind, false);
});

test('Zumachen und schnelles Wählen holen den Blick nicht früher zurück', () => {
  const zu = mit('warm');
  regal(zu); takte(zu, 5);
  assert.equal(regal(zu, false), true);
  assert.equal(regal(zu), false, 'wer wegschaut, macht es nicht gleich wieder auf');
  takte(zu, 5);
  assert.equal(zu.sichtFuer(1).alien.schautWeg, true);
  const flink = mit('warm');
  regal(flink);
  assert.equal(schenke(flink, 'warm', 'suppe'), true);
  takte(flink, WEG - 1);
  assert.equal(flink.sichtFuer(1).alien.schautWeg, true);
  assert.deepEqual(flink.sichtFuer(1).alien.haelt, { art: 'geschenk', ding: 'suppe', wunsch: 'warm' });
});

test('Kein Regal: vor der Wahl, nachts, ohne offenen Wunsch, mit voller Hand', () => {
  const frueh = runde(); takte(frueh, 5);
  assert.equal(regal(frueh), false);
  const nachts = mit('warm'); springe(nachts, 'nacht', 1);
  assert.equal(regal(nachts), false);
  const fertig = mit('warm'); fertig.welt.wuensche.erfuellt = [true, true];
  assert.equal(regal(fertig), false);
  const voll = mit('warm'); voll.welt.alien.haelt = { art: 'mensch', id: 0, seit: 0 };
  assert.equal(regal(voll), false);
  for (const r of [frueh, nachts, fertig, voll]) assert.equal(r.sichtFuer(1).alien.schautWeg, false, 'umsonst schaut es nicht weg');
});

test('Geschenkt wird nur aus dem offenen Regal und nur, was zum Wunsch gehört', () => {
  const r = mit('warm', 'sitzen');
  assert.equal(schenke(r, 'warm', 'suppe'), false, 'Regal ist zu');
  regal(r);
  assert.equal(schenke(r, 'warm', 'ball'), false, 'ein Ball wärmt nicht');
  assert.equal(schenke(r, 'spielen', 'ball'), false, 'nicht gewünscht');
  assert.equal(schenke(r, 'warm', 'suppe'), true);
  assert.equal(schenke(r, 'sitzen', 'ball'), false, 'immer nur eines');
});

test('Losgelassen über dem Haus: Das Ding steht da, der Wunsch ist erfüllt, ein Herz', () => {
  const r = mit('warm');
  regal(r); schenke(r, 'warm', 'suppe'); takte(r, WEG + 1);
  assert.deepEqual([r.welt.herzen, geschenkte(r).length], [0, 0], 'Nehmen allein zählt nicht');
  ablegen(r, 3.2, 2);
  const [suppe] = geschenkte(r);
  assert.deepEqual([suppe!.art, suppe!.geschenktAm, suppe!.material], ['suppe', 1, ['loeffel']]);
  assert.ok(Math.hypot(suppe!.x - 3.2, suppe!.z - 2) < 0.05);
  assert.deepEqual([r.welt.herzen, r.welt.wuensche.erfuellt, r.welt.alien.haelt], [1, [true, false], null]);
  for (const art of ['geschenk', 'wunschErfuellt', 'herz'] as const) for (const sitz of [0, 1]) assert.equal(ereignisse(r, art, sitz).length, 1, art);
  regal(r); takte(r, 1);
  assert.deepEqual(r.sichtFuer(ALIEN_SITZ).alien.eigen!.regal.auswahl.map((f) => f.wunsch), ['weich'], 'nur noch der offene');
});

const faecher = (r: Runde): Record<string, GeschenkArt[]> => Object.fromEntries(r.welt.alien.regal.auswahl.map((f) => [f.wunsch, f.dinge]));

test('Höchstens ein braves Ding je Tag: Beim zweiten Wunsch fehlt es, am nächsten Tag ist es wieder da', () => {
  const r = mit('warm', 'weich');
  regal(r);
  assert.deepEqual(faecher(r), { warm: ['teppich', 'suppe', 'decke'], weich: ['teppich', 'decke', 'sofa'] });
  schenke(r, 'warm', 'teppich'); takte(r, WEG + 1);
  // Nur genommen, noch nicht verschenkt: Wer umtauscht, hat noch die volle Wahl.
  regal(r);
  assert.equal(faecher(r).warm!.length, 3);
  schenke(r, 'warm', 'teppich'); takte(r, WEG + 1); ablegen(r, 3.2, 2);
  assert.deepEqual(r.welt.wuensche.erfuellt, [true, false]);
  regal(r);
  assert.deepEqual(faecher(r), { weich: ['decke', 'sofa'] });
  assert.equal(schenke(r, 'weich', 'teppich'), false, 'das brave ist heute vergeben');
  assert.equal(schenke(r, 'weich', 'decke'), true);
  takte(r, WEG + 1); ablegen(r, 2.6, 2.6);
  assert.deepEqual(r.welt.wuensche.erfuellt, [true, true], 'erfüllbar bleibt der Wunsch');

  springe(r, 'tag', 2);
  takte(r, sek(WUNSCH.wahlzeit) + 1);
  Object.assign(r.welt.wuensche, { gewaehlt: ['warm', 'weich'], erfuellt: [false, false] });
  regal(r);
  assert.deepEqual(faecher(r).warm, ['teppich', 'suppe', 'decke'], 'neuer Tag, volle Wahl');
});

test('Brav ist ein Ding nur für seinen Wunsch: Der Ball zum Spielen sperrt nichts, zur Stärkung schon', () => {
  for (const [wunsch, dinge] of [['spielen', 3], ['staerkung', 2]] as const) {
    const r = mit(wunsch, 'geraeusch');
    regal(r); schenke(r, wunsch, 'ball'); takte(r, WEG + 1); ablegen(r, 3.2, 2);
    regal(r);
    assert.equal(faecher(r).geraeusch!.length, dinge, wunsch);
  }
});

test('Neben dem Haus oder über einem geschlossenen Zimmer bleibt es in der Hand', () => {
  const r = mit('warm');
  regal(r); schenke(r, 'warm', 'suppe'); takte(r, WEG + 1);
  for (const [x, z] of [[9, 2], [-2, 2], [3, 7]] as const) {
    ablegen(r, x, z);
    assert.equal(r.welt.alien.haelt?.art, 'geschenk', `${x}, ${z}`);
  }
  r.welt.zimmer = 2;
  ablegen(r, 9, 2);
  assert.equal(r.welt.alien.haelt, null);
});

test('Wegschauen öffnet die Hand der Welt, gilt aber nicht als Loslassen; Umtauschen kostet neu', () => {
  const r = mit('warm');
  regal(r); schenke(r, 'warm', 'suppe'); takte(r, WEG + 1);
  r.handeln(ALIEN_SITZ, { art: 'hand', x: 3, y: 2, z: 2, greift: true });
  takte(r, 40);
  assert.equal(regal(r), true, 'zurücklegen und neu wählen');
  assert.equal(r.welt.alien.haelt, null);
  schenke(r, 'warm', 'decke');
  takte(r, 5);
  assert.equal(r.sichtFuer(1).alien.schautWeg, true);
  takte(r, WEG);
  assert.deepEqual([r.welt.alien.haelt, geschenkte(r).length], [{ art: 'geschenk', ding: 'decke', wunsch: 'warm' }, 0]);
});

test('Beim Gong geht ein Geschenk in der Hand nicht verloren, auch nicht am letzten Tag', () => {
  for (const tag of [1, 4] as const) {
    const r = mit('warm');
    if (tag === 4) { springe(r, 'tag', 4); Object.assign(r.welt.wuensche, { gewaehlt: ['warm', 'weich'], erfuellt: [false, false] }); }
    regal(r); schenke(r, 'warm', 'suppe');
    r.welt.uhr.seit = ZEITEN.tag - 0.5;
    takte(r, 20);
    assert.equal(r.welt.uhr.phase, tag === 4 ? 'ende' : 'nacht');
    assert.deepEqual([r.welt.herzen, r.welt.alien.haelt, r.welt.alien.regal.offen], [1, null, false]);
    assert.equal(geschenkte(r)[0]!.geschenktAm, tag);
  }
});

test('Große Geschenke lassen genau eine leere Kiste stehen, kleine keine', () => {
  for (const art of Object.keys(GESCHENKE) as GeschenkArt[]) {
    const wunsch = (Object.keys(WUENSCHE) as WunschArt[]).find((w) => WUENSCHE[w].dinge.includes(art))!;
    const r = mit(wunsch, undefined, 3);
    regal(r); schenke(r, wunsch, art); takte(r, WEG + 1); ablegen(r, 9, 2.5);
    const kisten = r.welt.moebel.filter((m) => m.art === 'kiste');
    assert.equal(kisten.length, MOEBEL[art].gewicht === 'klein' ? 0 : 1, art);
    if (kisten[0]) assert.deepEqual([kisten[0].geschenktAm, r.welt.wege.paket.insasse], [1, null]);
  }
});

test('Nichts steht in Wand, Tür, Möbel oder Figur, egal wo die Hand loslässt', () => {
  const zufall = (i: number): [number, number] => [(i * 7.31) % 18, (i * 3.17) % 5];
  for (let i = 0; i < 60; i++) {
    const zimmer = ((i % 3) + 1) as 1 | 2 | 3, [x, z] = zufall(i), ding = (['sofa', 'fernseher', 'teppich', 'wecker'] as const)[i % 4]!;
    const wunsch = (Object.keys(WUENSCHE) as WunschArt[]).find((w) => WUENSCHE[w].dinge.includes(ding))!;
    const r = mit(wunsch, undefined, zimmer);
    const ort = { x: x % (zimmer * 6), z };
    regal(r); schenke(r, wunsch, ding); takte(r, WEG + 1);
    // Genau darunter, sofern da überhaupt jemand stehen kann.
    Object.assign(r.welt.menschen[0]!, freierPlatz(r.welt, 'haus', ort));
    ablegen(r, ort.x, ort.z);
    const neu = geschenkte(r);
    assert.ok(neu.length >= 1, `Fall ${i}: ${ding} fand keinen Platz`);
    for (const m of neu) {
      const f = grundflaeche(m);
      assert.ok(f.x - f.b / 2 >= -1e-6 && f.x + f.b / 2 <= zimmer * 6 + 1e-6 && f.z - f.t / 2 >= -1e-6 && f.z + f.t / 2 <= 5 + 1e-6, 'im offenen Haus');
      assert.ok(!innenwaende(3).some((w) => ueberlappen(f, w)), 'nicht in einer Wand');
      if (!MOEBEL[m.art].fest) continue;
      for (const tuer of [6, 12]) assert.ok(!ueberlappen(f, { x: tuer, z: 2.5, b: 1, t: 1.2 }), 'Tür bleibt frei');
      for (const n of r.welt.moebel) if (n !== m && MOEBEL[n.art].fest) assert.ok(!ueberlappen(f, grundflaeche(n)), `${m.art} steht in ${n.art}`);
    }
    const { hindernisse } = umfeldFuer('haus', zimmer, r.welt.moebel);
    for (const f of r.welt.menschen) assert.ok(!hindernisse.some((k) => beruehrt(f.x, f.z, MENSCH.radius, k) || ueberlappen({ x: f.x, z: f.z, b: 0.2, t: 0.2 }, k)), `Fall ${i}: Figur ${f.id} steckt fest`);
  }
});

test('Volles Haus: Das Geschenk bleibt in der Hand, statt in etwas zu stehen', () => {
  const r = mit('sitzen');
  for (let x = 0.5; x < 6; x += 1) for (let z = 0.45; z < 5; z += 0.9) stelleMoebel(r.welt, 'kiste', x, z);
  assert.equal(lieferplatz(r.welt, 'sofa', { x: 3, z: 2 }), null);
  regal(r); schenke(r, 'sitzen', 'sofa'); takte(r, WEG + 1); ablegen(r, 3, 2);
  assert.deepEqual([r.welt.alien.haelt?.art, r.welt.herzen], ['geschenk', 0]);
  assert.equal(regal(r), true, 'dann nimmt es eben etwas Kleineres');
});

test('Ein fleißiges Alien erfüllt in einer Runde höchstens acht Wünsche, je Tag zwei', () => {
  const r = runde(3, 5), tu = drehbuch(r, { startwert: 5, pause: 2 });
  while (!r.vorbei) { tu(); r.schritt(); }
  assert.ok(r.welt.zeit <= 600 && r.welt.takt <= 600 * TAKT);
  const jeTag = [1, 2, 3, 4].map((t) => geschenkte(r).filter((m) => m.geschenktAm === t && m.art !== 'kiste').length);
  assert.deepEqual(jeTag, [2, 2, 2, 2]);
  assert.equal(r.welt.herzen, 8);
});
