/** Die Heizung: das Ventil am Kessel, was es im Haus anrichtet, und das Spiel mit den vier Steigrohren, mit dem das Alien wieder Ruhe bekommt. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { HEIZREGLER, LAERMORT, STATIONEN, STREICHE, festmacher, istFrei } from '../src/jagd/arena.js';
import { HEIZTUER } from '../src/jagd/badezimmer.js';
import { bereichBei } from '../src/jagd/grund.js';
import { leseAktion } from '../src/jagd/protokoll.js';
import type { Runde } from '../src/jagd/runde.js';
import { drehungenBis, hilft } from '../src/jagd/spiele/heizung.js';
import { neueAufgabe, spielFertig, spielZug } from '../src/jagd/spiele/index.js';
import { streicheAus } from '../src/jagd/tun.js';
import type { HeizungAufgabe } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, SPIEL, STOERT, STREICH, VON_ALLEIN } from '../src/jagd/werte.js';
import { raeumeAus, repariere, rundeMitAlien, takte } from './jagd-hilfe.js';
import { bis, richtigerZug, stufe } from './jagd-spiele-hilfe.js';

const Z = SPIEL.heizung, warte = (r: Runde, sekunden: number): void => takte(r, Math.round(sekunden / DT));
const wuerfel = (n: number): (() => number) => () => ((n = (n * 16807) % 2147483647) / 2147483647);
/** So viele Drehungen braucht es wirklich, gesucht statt gerechnet. */
function suche(start: readonly number[]): number {
  let rand = [[...start]], n = 0;
  for (const gesehen = new Set([start.join()]); ; n++) {
    if (rand.some((r) => r.every((h) => h === Z.soll))) return n;
    rand = rand.flatMap((r) => Array.from({ length: Z.rohre - 1 }, (_, ventil) => { const a: HeizungAufgabe = { art: 'heizung', rohre: [...r] }; spielZug(a, { spiel: 'heizung', ventil }, 0); return a.rohre; }))
      .filter((r) => !gesehen.has(r.join()) && gesehen.add(r.join()));
    assert.ok(rand.length > 0, `${start.join()}: Sackgasse`);
  }
}

test('Jede Aufgabe ist lösbar, nie schon halb fertig, und so lang, wie sie sein soll', () => {
  const arten = new Set<string>();
  for (let i = 1; i <= 400; i++) {
    const { rohre } = neueAufgabe('heizung', wuerfel(i * 7919), 0) as HeizungAufgabe, n = drehungenBis(rohre);
    arten.add(rohre.join());
    assert.equal(rohre.length, Z.rohre);
    assert.equal(rohre.reduce((a, b) => a + b, 0), Z.rohre * Z.soll);
    assert.ok(rohre.every((h) => h >= 0 && h <= Z.voll) && n >= Z.drehungen.von && n <= Z.drehungen.bis, `${rohre.join()}: ${n}`);
  }
  assert.ok(arten.size > 20, `${arten.size}`);
  for (const art of arten) { const rohre = art.split(',').map(Number); assert.equal(suche(rohre), drehungenBis(rohre), art); }
});

test('Es fließt immer vom vollen ins leere Rohr. Richtig zählt, was näher heranführt; das andere kostet nur Zeit', () => {
  const a: HeizungAufgabe = { art: 'heizung', rohre: [6, 2, 2, 2] };
  assert.deepEqual(hilft(a.rohre), [0]);
  assert.equal(spielZug(a, { spiel: 'heizung', ventil: 1 }, 0), 'nichts', 'gleich hoch: Da fließt nichts');
  assert.equal(spielZug(a, { spiel: 'heizung', ventil: 0 }, 1), 'gut'); assert.deepEqual(a.rohre, [5, 3, 2, 2]);
  assert.equal(spielZug(a, { spiel: 'heizung', ventil: 1 }, 2), 'gut'); assert.deepEqual(a.rohre, [5, 2, 3, 2]);
  assert.equal(spielZug(a, { spiel: 'heizung', ventil: 1 }, 3), 'weiter', 'zurück geht es auch, das führt nur weg'); assert.deepEqual(a.rohre, [5, 3, 2, 2]);
  assert.ok(!spielFertig(a));
  for (let n = drehungenBis(a.rohre); n > 0; n--) { const zug = richtigerZug(a, 0)!; assert.equal(spielZug(a, zug as never, 4), 'gut'); assert.equal(drehungenBis(a.rohre), n - 1); }
  assert.ok(spielFertig(a) && hilft(a.rohre).length === 0 && richtigerZug(a, 0) === null);
});

test('Solange es nicht stimmt, führt immer ein Ventil näher heran, von jeder Stellung aus', () => {
  const alle = (i: number, rest: number): number[][] => (i === Z.rohre - 1 ? (rest <= Z.voll ? [[rest]] : []) : Array.from({ length: Math.min(Z.voll, rest) + 1 }, (_, h) => alle(i + 1, rest - h).map((r) => [h, ...r])).flat());
  const stellungen = alle(0, Z.rohre * Z.soll);
  assert.ok(stellungen.length > 200);
  for (const r of stellungen) assert.equal(hilft(r).length > 0, drehungenBis(r) > 0, r.join());
});

test('Am Kessel zu weit gedreht klopft es im ganzen Haus: Das Alien hört nichts mehr, bis es davorhockt und fertig ist. Zweimal geht das', () => {
  const r = rundeMitAlien(1); raeumeAus(r);
  r.welt.alien.hand = { x: 50, y: 3, z: 12 }; r.welt.alien.handZiel = { x: 50, z: 12 };
  const f = r.welt.menschen[0]!, s = STREICHE[HEIZREGLER]!;
  assert.ok(s.spiel === 'heizung' && LAERMORT[HEIZREGLER] === undefined && STOERT.heizung === 'taub' && !VON_ALLEIN.includes('heizung'));
  assert.ok(istFrei(s.x, s.y, s.z, festmacher()(r.welt)), 'dort ist Platz');
  for (let mal = 0; mal < STREICH.heizung; mal++) {
    for (let n = 0; !streicheAus(r.sichtFuer(1))[HEIZREGLER]!.bereit; n++) { assert.ok(n < 4000, 'nie bereit'); r.welt.pannen = []; r.schritt(); }
    versetze(f, s);
    assert.equal(r.handeln(1, { art: 'tun' }), true);
    warte(r, STREICH.ablauf[HEIZREGLER]!.trifft + 0.2);
    assert.deepEqual(r.welt.pannen.map((p) => p.spiel), ['heizung']);
    versetze(f, { x: 10, y: 0, z: 10 });
    warte(r, STREICH.ablauf[HEIZREGLER]!.ende);
    repariere(r, 'heizung');
    bis(r, () => stufe(r) === 'weg');
    bis(r, () => stufe(r) === null);
    assert.deepEqual(r.welt.pannen.filter((p) => p.spiel === 'heizung'), []);
  }
  assert.equal(streicheAus(r.sichtFuer(1))[HEIZREGLER]!.vorbei, true);
});

test('Es hockt dabei im Wohnzimmer vor der offenen Tür zum Heizraum', () => {
  const s = STATIONEN.heizung;
  assert.ok(bereichBei(s) === 'haus' && s.x > HEIZTUER.von && s.x < HEIZTUER.bis && HEIZTUER.bei - s.z < 2);
});

test('Vom Gerät kommt nur ein Ventil, das es gibt', () => {
  const zug = (ventil: unknown): unknown => { const a = leseAktion({ art: 'spiel', nr: 1, zug: { spiel: 'heizung', ventil } }); return a?.art === 'spiel' ? a.zug : null; };
  for (const v of [0, 1, 2]) assert.deepEqual(zug(v), { spiel: 'heizung', ventil: v });
  for (const v of [-1, 3, 0.5, '1', null, undefined]) assert.equal(zug(v), null);
});
