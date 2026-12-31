/** Der Faustschlag: wer fliegt, was kaputtgeht, und dass es so bleibt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DINGMASS, DURCHGAENGE, KARTON, MAUER, dingFlaeche, imKarton, istVerdeckt } from '../src/jagd/arena.js';
import { beginneGang } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { LOECHER, TIEFE, TUNNEL, imTunnel } from '../src/jagd/tunnel.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, MENSCH, PANNE, SCHLAG, TAKT } from '../src/jagd/werte.js';
import { fehlerhaft, gemeldet, greife, handUeber, raeumeAus, repariere, ruesteAus, runde, rundeMitAlien, schlage, takte, zeige } from './jagd-hilfe.js';
import { bis, stufe } from './jagd-spiele-hilfe.js';

const EPS = 1e-6;
const FREI: Punkt3 = { x: 43, y: 0, z: 10 };
const in_ = (sekunden: number): number => Math.round(sekunden * TAKT);
function leer(menschen: 1 | 2 | 3 = 2): Runde { const r = rundeMitAlien(menschen); raeumeAus(r); return r; }
function stelle(r: Runde, nr: number, ort: Punkt3): Mensch { const f = r.welt.menschen[nr]!; versetze(f, ort); return f; }
/** Haut dorthin; danach ist die Faust gerade unten. */
function haue(r: Runde, ort: Punkt): void {
  handUeber(r, ort);
  assert.ok(schlage(r));
  while (r.welt.alien.schlag) r.schritt();
}
const abstand = (a: Punkt, b: Punkt): number => Math.hypot(a.x - b.x, a.z - b.z);

test('die Hand holt sichtbar aus und schlägt dort ein, wo sie war, auch wenn der Finger weiterzieht', () => {
  const r = leer();
  handUeber(r, FREI);
  assert.ok(schlage(r));
  const [anlauf] = gemeldet(r, 'schlagAnlauf');
  assert.deepEqual([anlauf!.x, anlauf!.z, anlauf!.dauer], [FREI.x, FREI.z, SCHLAG.anlauf]);
  zeige(r, { x: 60, z: 10 });
  takte(r, in_(SCHLAG.anlauf) - 1);
  assert.equal(gemeldet(r, 'schlag').length, 0);
  assert.equal(r.sichtFuer(1).alien.geste, 'schlagen');
  r.schritt();
  const [schlag] = gemeldet(r, 'schlag');
  assert.deepEqual([schlag!.x, schlag!.y, schlag!.z], [FREI.x, 0, FREI.z]);
  assert.ok(Math.abs(schlag!.um - anlauf!.um - SCHLAG.anlauf) < DT + EPS);
});

test('im Umkreis fliegt jeder weg vom Einschlag, je näher, desto weiter, und liegt dann kurz; dahinter nicht', () => {
  const weite = (weg: number, winkel: number): number => {
    const r = leer(1), f = stelle(r, 0, { x: FREI.x + Math.sin(winkel) * weg, y: 0, z: FREI.z + Math.cos(winkel) * weg }), von = { x: f.x, z: f.z };
    haue(r, FREI);
    const getroffen = gemeldet(r, 'geworfen').length === 1;
    assert.equal(getroffen, weg <= SCHLAG.umkreis, `${weg} m`);
    if (!getroffen) { takte(r, 20); assert.ok(abstand(f, von) < EPS); return 0; }
    // Laufen kann er erst, wenn er wieder steht.
    let hoch = 0;
    for (let i = 0; i < in_(SCHLAG.liegen) - 1; i++) { r.handeln(1, { art: 'laufen', x: -Math.sin(winkel), z: -Math.cos(winkel), springen: true }); r.schritt(); hoch = Math.max(hoch, f.y); assert.equal(f.zustand, 'geworfen'); }
    assert.ok(hoch > 0.4, `nur ${hoch} m hoch`);
    const weit = abstand(f, FREI) - weg;
    r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false });
    takte(r, 3);
    assert.notEqual(f.zustand, 'geworfen');
    return weit;
  };
  // Bei 1.3 läge das Loch zum Tunnel in der Bahn, und daran rutscht man vorbei.
  for (const w of [0, 0.6, 2.9, 4.4]) {
    const [nah, fern] = [weite(1, w), weite(5, w)];
    assert.ok(nah > 2.5 && nah > fern && fern > 1, `${w}: ${nah} ${fern}`);
    assert.equal(weite(SCHLAG.umkreis + 0.2, w), 0);
  }
});

test('danach darf sie gleich wieder greifen und erwischt, wer liegt; der nächste Schlag dauert', () => {
  const r = leer(1), f = stelle(r, 0, { x: FREI.x + 2, y: 0, z: FREI.z });
  haue(r, FREI);
  const um = r.welt.zeit;
  assert.ok(Math.abs(r.welt.alien.griffPause - SCHLAG.griffPause) <= DT + EPS);
  assert.equal(schlage(r), false, 'zweimal hintereinander geht nicht');
  greife(r, f);
  for (let i = 0; i < in_(SCHLAG.liegen + 0.2) && !r.welt.alien.traegt; i++) r.schritt();
  assert.equal(r.welt.alien.traegt?.id, 0);
  assert.ok(r.welt.zeit - um <= SCHLAG.liegen + 0.2, `erst nach ${r.welt.zeit - um} s`);
  assert.equal(schlage(r), false, 'mit voller Hand sowieso nicht');

  const q = leer(1);
  handUeber(q, FREI);
  schlage(q);
  let n = 0;
  while (!schlage(q)) { q.schritt(); n++; }
  assert.ok(Math.abs(n * DT - SCHLAG.pause) <= DT + EPS, `${n * DT}`);
});

test('wer rechtzeitig rennt, ist beim Einschlag schon draußen', () => {
  const r = leer(1), f = stelle(r, 0, { x: FREI.x + 3.9, y: 0, z: FREI.z });
  handUeber(r, FREI);
  schlage(r);
  for (let i = 0; i < 12; i++) { r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }); r.schritt(); }
  assert.equal(gemeldet(r, 'schlag').length, 1);
  assert.deepEqual([gemeldet(r, 'geworfen').length, f.zustand === 'geworfen'], [0, false]);
});

for (const art of Object.keys(DINGMASS) as (keyof typeof DINGMASS)[]) test(`${art}: ein Schlag darauf macht ihn für immer kaputt, und wer darin war, fliegt heraus`, () => {
  const r = rundeMitAlien(1), d = r.welt.dinge.find((e) => DINGE[e.nr]!.art === art)!, f = stelle(r, 0, { x: d.x + 0.2, y: 0, z: d.z });
  // Der Stapel vor der Haustür liegt erst da, wenn Post kam.
  d.lage = 'steht';
  takte(r, in_(MENSCH.untertauchen) + 1);
  assert.ok(f.verdeckt);
  haue(r, d);
  const [schlag] = gemeldet(r, 'schlag');
  assert.ok(schlag!.dinge.includes(d.nr));
  assert.deepEqual([d.lage, f.zustand, f.verdeckt], ['kaputt', 'geworfen', false]);
  assert.ok(r.sichtFuer(0).menschen.length === 1, 'das Alien sieht ihn sofort');
  assert.equal(istVerdeckt(d.x, 0, d.z, r.welt.dinge), false);
  // Er liegt nicht in Trümmern fest: Dort, wo die Platte und die Beine waren, ist jetzt Boden.
  takte(r, in_(SCHLAG.liegen) + 2);
  assert.equal(fehlerhaft(f, [], (r as unknown as { nach: { k: { fest: never } }[] }).nach[0]!.k.fest), null);
  takte(r, 400);
  assert.equal(d.lage, 'kaputt');
  // Aufheben oder wegwehen lässt sich ein Trümmerhaufen nicht mehr.
  greife(r, d);
  takte(r, 60);
  assert.deepEqual([d.lage, r.welt.alien.haelt], ['kaputt', null]);
});

test('knapp daneben gehauen geht es auch kaputt, weiter weg bleibt es ganz', () => {
  const tisch = DINGE.find((d) => d.art === 'bank' && d.x > MAUER.x)!, p = dingFlaeche(tisch.nr, tisch);
  for (const [weg, kaputt] of [[SCHLAG.bruch - 0.1, true], [SCHLAG.bruch + 0.2, false]] as const) {
    const r = rundeMitAlien(1);
    haue(r, { x: tisch.x, z: tisch.z + p.t / 2 + weg });
    assert.equal(r.welt.dinge[tisch.nr]!.lage === 'kaputt', kaputt, `${weg}`);
  }
});

test('die Pappe des Schuhkartons hält auch die Faust aus: Hinein und hinaus führt nur sein Weg', () => {
  const r = leer(1), f = stelle(r, 0, { x: 25, y: 0, z: KARTON.z0 - 1 });
  versetze(f, { x: 43, y: 0, z: 10 });
  for (let n = 0; n < 3; n++) { while (r.welt.alien.schlagPause > 0) r.schritt(); haue(r, { x: 25, z: KARTON.z0 - 0.2 }); }
  for (const [z, hin] of [[KARTON.z0 - 1, 1], [KARTON.z0 + 0.8, -1]] as const) {
    versetze(f, { x: 25, y: 0, z });
    const drin = imKarton(f);
    for (let i = 0; i < 20; i++) { r.handeln(1, { art: 'laufen', x: 0, z: hin, springen: i % 6 === 0 }); r.schritt(); }
    assert.equal(imKarton(f), drin);
  }
});

test('nicht getroffen wird, wer abseits der Löcher unter dem Boden kriecht, hinter der Mauer ist, im Schuhkarton sitzt oder eben erst herauskam', () => {
  const geworfen = (vorbereiten: (r: Runde, f: Mensch) => void, ort: Punkt = FREI): number => { const r = leer(1); vorbereiten(r, r.welt.menschen[0]!); haue(r, ort); return gemeldet(r, 'geworfen').length; };
  assert.equal(geworfen((_, f) => versetze(f, { x: FREI.x + 1, y: 0, z: FREI.z })), 1, 'Gegenprobe');
  assert.equal(geworfen((_, f) => versetze(f, { x: MAUER.x - 1, y: 0, z: 27 }), { x: MAUER.x + 1.8, z: 21 }), 0, 'hinter der Mauer');
  assert.equal(geworfen((r, f) => { versetze(f, { x: FREI.x + 1, y: 0, z: FREI.z }); f.unangreifbarBis = r.welt.zeit + 5; }), 0, 'eben erst heraus');
  assert.equal(geworfen((_, f) => versetze(f, { x: 25, y: 0, z: KARTON.z0 + 0.6 }), { x: 25, z: KARTON.z0 - 0.8 }), 0, 'im Schuhkarton');
  const brett = DURCHGAENGE[2]!;
  // Auf das Loch selbst zu hauen ist etwas anderes: Dazu gibt es unten einen eigenen Test.
  assert.equal(geworfen((_, f) => { versetze(f, brett.a); beginneGang(f, brett.nr, false); }, { x: brett.a.x + SCHLAG.loch.trifft + 0.2, z: brett.a.z }), 0, 'unter dem Boden');
});

test('wer an einem Riegel sitzt, wird weggerissen und fängt dort neu an, wo er war', () => {
  const r = leer(2), f = r.welt.menschen[0]!, klappe = DURCHGAENGE.find((d) => d.art === 'klappe')!, d = r.welt.durchgaenge[klappe.nr]!;
  Object.assign(d, { zustand: 'verriegelt', fortschritt: 0.3 });
  ruesteAus(r);
  versetze(f, klappe.a);
  assert.ok(r.handeln(1, { art: 'tun' }));
  haue(r, { x: klappe.a.x, z: klappe.a.z + 2 });
  assert.deepEqual([f.zustand, f.tutAn, f.knack], ['geworfen', null, null]);
  assert.ok(d.fortschritt >= 0.3, 'was geschafft ist, bleibt');
});

test('Dellen und Trümmer sehen alle, auch wer später dazukommt, und das Alien nach dem Reparieren', () => {
  const r = rundeMitAlien(2), d = r.welt.dinge.find((e) => DINGE[e.nr]!.art === 'bank')!;
  haue(r, d);
  haueNach(r, FREI);
  for (const sitz of [0, 1, 2]) {
    const s = r.sichtFuer(sitz);
    assert.deepEqual(s.krater.map((k) => [k.x, k.z]), [[d.x, d.z], [FREI.x, FREI.z]].map(([x, z]) => [Math.round(x! * 1000) / 1000, Math.round(z! * 1000) / 1000]));
    assert.equal(s.dinge.find((e) => e.nr === d.nr)!.lage, 'kaputt');
  }
  function haueNach(q: Runde, ort: Punkt): void { while (q.welt.alien.schlagPause > 0) q.schritt(); haue(q, ort); }
});

test('eine neue Runde ist wieder heil', () => {
  const r = rundeMitAlien(1);
  haue(r, r.welt.dinge[0]!);
  const neu = runde(1);
  assert.ok(neu.welt.dinge.every((d) => d.lage === (DINGE[d.nr]!.art === 'poststapel' ? 'fehlt' : 'steht')) && neu.welt.krater.length === 0);
});

test('die Fliege verlängert auch diese Pause, und beim Reparieren läuft sie nicht weiter', () => {
  const r = leer(1), a = r.welt.alien;
  r.welt.pannen.push({ spiel: 'fliege', seit: r.welt.zeit });
  handUeber(r, FREI);
  schlage(r);
  assert.ok(Math.abs(a.schlagPause - SCHLAG.pause * PANNE.zaeh) < EPS);
  takte(r, 20);
  const vorher = a.schlagPause;
  repariere(r, 'fliege');
  bis(r, () => stufe(r) === 'kommt');
  assert.ok(Math.abs(a.schlagPause - vorher) < EPS, `${a.schlagPause} statt ${vorher}`);
});

test('während sie ausholt, zählt kein Griff, und mit voller Hand schlägt sie nicht', () => {
  const r = leer(1);
  stelle(r, 0, FREI);
  handUeber(r, FREI);
  schlage(r);
  assert.equal(greife(r, FREI), false);
  const q = leer(1);
  stelle(q, 0, FREI);
  handUeber(q, FREI);
  greife(q, FREI);
  takte(q, 2);
  assert.ok(q.welt.alien.anlauf);
  assert.equal(schlage(q), false, 'im Anlauf eines Griffs auch nicht');
  takte(q, in_(ALIEN.anlauf));
  assert.ok(q.welt.alien.traegt);
  assert.equal(schlage(q), false);
});

/** Unter dem Boden, so weit neben diesem Loch, längs seines Tunnels; und die Hand schlägt genau auf das Loch. */
function unterLoch(nr: number, weg: number, quer = 0): { r: Runde; f: Mensch; loch: Punkt } {
  const r = leer(1), loch = LOECHER[nr]!, t = TUNNEL.find((x) => abstand(x.a, loch) < EPS || abstand(x.b, loch) < EPS)!, ende = abstand(t.a, loch) < EPS ? t.b : t.a, l = abstand(loch, ende);
  const ex = (ende.x - loch.x) / l, ez = (ende.z - loch.z) / l;
  return { r, f: stelle(r, 0, { x: loch.x + ex * weg - ez * quer, y: -TIEFE, z: loch.z + ez * weg + ex * quer }), loch };
}

/** Über manchem Loch steht ein Möbel, das die Faust abfängt. */
const erreichbar = (r: Runde, loch: Punkt): boolean => { const e = gemeldet(r, 'schlag').at(-1)!; return e.y < 0.5 && abstand(e, loch) < SCHLAG.loch.trifft; };

test('auf ein Loch im Boden: Wer direkt darunter steht, fliegt heraus, liegt oben und lässt sich greifen; wer gerade hindurchklettert, auch', () => {
  let geht = 0;
  for (const [nr] of LOECHER.entries()) for (const weg of [0, 1.2]) {
    const { r, f, loch } = unterLoch(nr, weg);
    haue(r, loch);
    if (!erreichbar(r, loch)) { assert.equal(f.zustand === 'geworfen', false, `Loch ${nr}`); continue; }
    geht++;
    assert.equal(gemeldet(r, 'geworfen').length, 1, `Loch ${nr}, ${weg} m`);
    assert.equal(f.zustand, 'geworfen');
    let hoch = 0;
    for (let i = 0; i < in_(SCHLAG.loch.liegen) - 2; i++) { r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: true }); r.schritt(); hoch = Math.max(hoch, f.y); assert.equal(f.zustand, 'geworfen'); }
    // Unter einem Tisch stößt er sich vorher den Kopf.
    assert.ok(hoch > 0.8, `Loch ${nr}: ${hoch} m`);
    assert.ok(f.y >= 0 && f.amBoden, `Loch ${nr}: ${f.x} ${f.y} ${f.z}`);
    assert.equal(fehlerhaft(f, [], (r as unknown as { nach: { k: { fest: never } }[] }).nach[0]!.k.fest), null, `Loch ${nr}`);
    takte(r, 4);
    assert.notEqual(f.zustand, 'geworfen');
  }
  assert.ok(geht >= LOECHER.length, `nur ${geht} von ${2 * LOECHER.length}`);
  const { r, f, loch } = unterLoch(1, 0);
  beginneGang(f, 1, true);
  haue(r, loch);
  assert.ok(f.gang === null && f.zustand === 'geworfen' && f.y >= 0);
  const g = unterLoch(1, 0);
  haue(g.r, g.loch);
  takte(g.r, in_(1));
  handUeber(g.r, g.f);
  assert.ok(greife(g.r, g.f));
  takte(g.r, in_(0.8));
  assert.equal(g.r.welt.alien.traegt?.id, g.f.id);
});

test('wer nah am Loch ist, prallt gegen die Erdwand, bleibt kurz benommen liegen und läuft dann weiter; weiter weg, daneben gehauen oder in einem anderen Netz geschieht nichts', () => {
  for (const [nr] of LOECHER.entries()) for (const quer of [-0.3, 0.3]) {
    const { r, f, loch } = unterLoch(nr, 2.4, quer), vorher = abstand(f, loch);
    haue(r, loch);
    if (!erreichbar(r, loch)) continue;
    assert.equal(f.zustand, 'geworfen', `Loch ${nr}`);
    for (let i = 0; i < in_(SCHLAG.loch.sterne) - 2; i++) { r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }); r.schritt(); assert.ok(f.zustand === 'geworfen' && f.y === -TIEFE && imTunnel(f.x, f.z)); }
    const geprallt = gemeldet(r, 'landung').filter((e) => e.wucht !== undefined).length;
    assert.ok(geprallt >= 1, `Loch ${nr}: kein Aufprall`);
    assert.ok(abstand(f, loch) > vorher - 0.5, 'nicht zum Loch hin');
    // Das Alien erfährt davon nichts: Unten sieht es niemanden.
    assert.ok(!r.sichtFuer(0).ereignisse.some((e) => e.art === 'geworfen' || (e.art === 'landung' && e.wucht !== undefined)));
    takte(r, 4);
    assert.notEqual(f.zustand, 'geworfen');
  }
  for (const [weg, neben] of [[SCHLAG.loch.nah + 0.3, 0], [0, SCHLAG.loch.trifft + 0.3]] as const) {
    const { r, f, loch } = unterLoch(1, weg);
    haue(r, { x: loch.x + neben, z: loch.z });
    assert.notEqual(f.zustand, 'geworfen', `${weg} ${neben}`);
  }
});
