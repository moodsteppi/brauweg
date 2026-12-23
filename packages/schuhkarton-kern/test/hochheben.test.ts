import assert from 'node:assert/strict';
import test from 'node:test';
import { stecktFest } from '../src/alien-hand.js';
import type { Runde } from '../src/runde.js';
import { stelleMoebel } from '../src/welt.js';
import { ALIEN, DT, GRIFF, HEBEN, MENSCH, TAKT, ZEITEN } from '../src/werte.js';
import { ALIEN_SITZ, druecken, ereignisse, loslassenBei, nichtsIneinander, sek, stelle, zielen } from './alien-hilfe.js';
import { runde, takte } from './hilfe.js';

/** Figur 0 steht frei, die Hand schließt sich über ihr. */
function gepackt(): Runde {
  const r = runde();
  stelle(r, 0, 3, 2.3); stelle(r, 1, 0.4, 4.6);
  zielen(r, 3, 2.3); druecken(r, 3, 2.3);
  takte(r, sek(GRIFF.anlauf) + 2);
  return r;
}
const dauer = (r: Runde, jeTakt: () => void = () => {}): number => {
  let n = 0;
  while (r.welt.alien.haelt && n < 400) { jeTakt(); r.schritt(); n++; }
  return n * DT;
};

test('Hochheben: Figur hängt an der Hand, nach hebenDauer steht sie wieder', () => {
  const r = gepackt();
  const f = r.welt.menschen[0]!;
  assert.deepEqual([r.welt.alien.haelt?.art, f.zustand], ['mensch', 'gehoben']);
  r.handeln(ALIEN_SITZ, { art: 'hand', x: 4, y: 2.4, z: 2, greift: true });
  takte(r, 20);
  assert.ok(f.y > 1 && Math.abs(f.x - 4) < 0.01, `hängt bei ${f.x}/${f.y}`);
  assert.ok(r.sichtFuer(0).menschen.some((m) => m.id === 0 && !m.unscharf), 'das Alien sieht, wen es hält');
  const t = dauer(r) + 20 * DT;
  assert.ok(Math.abs(t - ALIEN.hebenDauer) < 0.2, `${t} s`);
  assert.deepEqual([f.y, f.zustand], [0, 'steht']);
  nichtsIneinander(r, 'abgesetzt');
  const s = r.sichtFuer(1);
  assert.equal(ereignisse(s, 'gehoben').length, 1);
  assert.deepEqual(ereignisse(s, 'abgesetzt').map((e) => e.art === 'abgesetzt' && e.frei), [false]);
});

test('Zappeln verkürzt es deutlich, wildes Tippen nicht mehr als zügiges', () => {
  const ruhig = dauer(gepackt());
  const r1 = gepackt();
  let i = 0;
  const zuegig = dauer(r1, () => { if (i++ % sek(HEBEN.zappelPause) === 0) r1.handeln(1, { art: 'zappeln' }); });
  const r2 = gepackt();
  const wild = dauer(r2, () => { for (let n = 0; n < 5; n++) r2.handeln(1, { art: 'zappeln' }); });
  assert.ok(zuegig < ruhig * 0.6, `${zuegig} statt ${ruhig}`);
  assert.ok(Math.abs(wild - zuegig) <= 0.1, `wild ${wild}, zügig ${zuegig}`);
  const frei = ereignisse(r1.sichtFuer(1), 'abgesetzt')[0]!;
  assert.equal(frei.art === 'abgesetzt' && frei.frei, true);
});

test('Nur wer hängt, zappelt', () => {
  const r = gepackt();
  assert.equal(r.handeln(2, { art: 'zappeln' }), false);
  assert.equal(r.handeln(1, { art: 'zappeln' }), true);
  assert.equal(r.welt.menschen[0]!.zappeln, MENSCH.zappelSchritt);
});

test('Jede Figur nur einmal am Tag, am nächsten Morgen wieder', () => {
  const r = gepackt();
  loslassenBei(r, 3, 2.3); takte(r, 2);
  assert.equal(r.welt.alien.haelt, null);
  const versuch = (): boolean => {
    stelle(r, 0, 3, 2.3); stelle(r, 1, 0.4, 4.6);
    zielen(r, 3, 2.3); druecken(r, 3, 2.3); takte(r, 20);
    const hat = r.welt.alien.haelt?.art === 'mensch';
    loslassenBei(r, 3, 2.3); takte(r, 2);
    return hat;
  };
  assert.equal(versuch(), false, 'zweites Mal am selben Tag');
  takte(r, (ZEITEN.tag + ZEITEN.nacht) * TAKT - r.welt.takt + 5);
  assert.equal(r.welt.uhr.tag, 2);
  assert.equal(versuch(), true, 'neuer Tag');
});

test('Wer im Anlauf ausweicht, entkommt und bleibt an dem Tag greifbar', () => {
  const r = runde();
  stelle(r, 0, 3, 2.3); stelle(r, 1, 0.4, 4.6);
  zielen(r, 3, 2.3); druecken(r, 3, 2.3);
  takte(r, 6);
  assert.equal(r.welt.alien.anlauf?.art, 'mensch');
  r.handeln(1, { art: 'laufen', x: 1, z: 0 });
  takte(r, 20);
  assert.deepEqual([r.welt.alien.haelt, r.welt.alien.anlauf, r.welt.alien.gehobenHeute], [null, null, []]);
});

test('Nie in Wand oder Möbel absetzen, egal wo die Hand loslässt', () => {
  const orte: [number, number][] = [[4.9, 0.4], [0.8, 1.2], [3.2, 3.6], [-6, 5], [6, 1], [25, 14], [0, 0], [2.1, 3.6]];
  for (const zimmer of [1, 2, 3] as const) for (const [x, z] of orte) {
    const r = gepackt();
    r.welt.zimmer = zimmer;
    r.handeln(ALIEN_SITZ, { art: 'hand', x, y: 2.4, z, greift: true });
    takte(r, 60);
    loslassenBei(r, x, z); takte(r, 1);
    assert.equal(r.welt.alien.haelt, null);
    nichtsIneinander(r, `Zimmer ${zimmer}, ${x}/${z}`);
  }
});

test('Auch in einem fast vollen Haus: der letzte freie Fleck', () => {
  const r = gepackt();
  r.welt.moebel = [];
  for (let x = 0; x < 6; x++) for (let z = 0; z < 5; z++) if (x !== 5 || z !== 4) {
    stelleMoebel(r.welt, 'kiste', x + 0.5, z + 0.45);
  }
  stelle(r, 1, 5.5, 4.6);
  r.handeln(ALIEN_SITZ, { art: 'hand', x: 0.5, y: 2.4, z: 0.5, greift: true }); takte(r, 40);
  loslassenBei(r, 0.5, 0.5); takte(r, 1);
  assert.equal(r.welt.alien.haelt, null);
  const f = r.welt.menschen[0]!;
  assert.ok(!stecktFest(r.welt, f), `steckt bei ${f.x}/${f.z}`);
  assert.ok(f.x > 5 && f.z > 3.9, `steht bei ${f.x}/${f.z}`);
});

test('Hochgehoben fällt Getragenes und Gezogenes herunter', () => {
  const r = runde();
  const ball = stelleMoebel(r.welt, 'ball', 3, 2.3), f = r.welt.menschen[0]!;
  ball.getragenVon = 0; f.traegt = ball.id;
  stelle(r, 0, 3, 2.3); stelle(r, 1, 0.4, 4.6);
  zielen(r, 3, 2.3); druecken(r, 3, 2.3); takte(r, 20);
  assert.deepEqual([r.welt.alien.haelt?.art, f.traegt, ball.getragenVon], ['mensch', null, null]);
});
