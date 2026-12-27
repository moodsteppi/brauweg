/** Der Faustschlag: wer fliegt, was kaputtgeht, und dass es so bleibt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DINGMASS, DURCHGAENGE, GLAESER, MAUER, WAENDE, dingFlaeche, istVerdeckt } from '../src/jagd/arena.js';
import { beginneGang } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Mensch, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, MENSCH, PANNE, SCHLAG, TAKT } from '../src/jagd/werte.js';
import { fehlerhaft, gemeldet, greife, handUeber, raeumeAus, runde, rundeMitAlien, schlage, takte, zeige } from './jagd-hilfe.js';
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
  for (const w of [0, 1.3, 2.9, 4.4]) {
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
  const tisch = DINGE.find((d) => d.art === 'tisch' && d.x > MAUER.x)!, p = dingFlaeche(tisch.nr, tisch);
  for (const [weg, kaputt] of [[SCHLAG.bruch - 0.1, true], [SCHLAG.bruch + 0.2, false]] as const) {
    const r = rundeMitAlien(1);
    haue(r, { x: tisch.x, z: tisch.z + p.t / 2 + weg });
    assert.equal(r.welt.dinge[tisch.nr]!.lage === 'kaputt', kaputt, `${weg}`);
  }
});

test('auch die Wände des kleinen Hauses gehen Stück für Stück kaputt: Dort kommt man dann hindurch', () => {
  // Ein Stück, hinter und vor dem beim Ausräumen nichts mehr steht.
  const w = WAENDE.findIndex((f, i) => f.t < 1 && f.b > 1 && Math.abs(f.z - 31) < 0.5 && i >= 0), stueck = WAENDE[w]!;
  const quer = (kaputt: boolean): number => {
    const r = leer(1), f = stelle(r, 0, { x: stueck.x, y: 0, z: stueck.z - 1 });
    if (kaputt) {
      versetze(f, { x: 40, y: 0, z: 10 });
      haue(r, stueck);
      assert.ok(r.welt.waende[w]! > 0 && gemeldet(r, 'schlag')[0]!.waende.includes(w));
      versetze(f, { x: stueck.x, y: 0, z: stueck.z - 1 });
    }
    for (let i = 0; i < 12; i++) { r.handeln(1, { art: 'laufen', x: 0, z: 1, springen: false }); r.schritt(); }
    if (kaputt) assert.deepEqual(r.sichtFuer(1).waende[w], r.sichtFuer(0).waende[w]);
    return f.z - stueck.z;
  };
  assert.ok(quer(false) < 0, 'die heile Wand hält');
  assert.ok(quer(true) > 0.5, 'durch die Lücke geht es hinein');
});

test('nicht getroffen wird, wer unter dem Boden kriecht, hinter der Mauer ist, im Glas sitzt oder gerade befreit wurde', () => {
  const geworfen = (vorbereiten: (r: Runde, f: Mensch) => void, ort: Punkt = FREI): number => { const r = leer(1); vorbereiten(r, r.welt.menschen[0]!); haue(r, ort); return gemeldet(r, 'geworfen').length; };
  assert.equal(geworfen((_, f) => versetze(f, { x: FREI.x + 1, y: 0, z: FREI.z })), 1, 'Gegenprobe');
  assert.equal(geworfen((_, f) => versetze(f, { x: MAUER.x - 1, y: 0, z: 27 }), { x: MAUER.x + 1.8, z: 21 }), 0, 'hinter der Mauer');
  assert.equal(geworfen((r, f) => { versetze(f, { x: FREI.x + 1, y: 0, z: FREI.z }); f.unangreifbarBis = r.welt.zeit + 5; }), 0, 'gerade befreit');
  assert.equal(geworfen((r, f) => { const g = r.welt.glaeser[3]!; versetze(f, { x: g.x, y: 0, z: g.z }); Object.assign(f, { zustand: 'im_glas', imGlas: 3, imGlasSeit: r.welt.zeit }); g.insassen.push(0); }, { x: GLAESER[3]!.x + 1.5, z: GLAESER[3]!.z }), 0, 'im Glas');
  const brett = DURCHGAENGE[2]!;
  assert.equal(geworfen((_, f) => { versetze(f, brett.a); beginneGang(f, brett.nr, false); }, { x: brett.a.x + 0.5, z: brett.a.z + 0.5 }), 0, 'unter dem Boden');
});

test('wer an einem Riegel sitzt oder ein Glas aufhebelt, wird weggerissen und fängt dort neu an, wo er war', () => {
  const r = leer(2), f = r.welt.menschen[0]!, klappe = DURCHGAENGE.find((d) => d.art === 'klappe')!, d = r.welt.durchgaenge[klappe.nr]!;
  Object.assign(d, { zustand: 'verriegelt', fortschritt: 0.3 });
  r.welt.schluessel.da = r.welt.schluessel.noetig;
  versetze(f, klappe.a);
  assert.ok(r.handeln(1, { art: 'tun' }));
  haue(r, { x: klappe.a.x, z: klappe.a.z + 2 });
  assert.deepEqual([f.zustand, f.tutAn, f.knack], ['geworfen', null, null]);
  assert.ok(d.fortschritt >= 0.3, 'was geschafft ist, bleibt');
});

test('Dellen und Trümmer sehen alle, auch wer später dazukommt, und das Alien nach dem Reparieren', () => {
  const r = rundeMitAlien(2), d = r.welt.dinge.find((e) => DINGE[e.nr]!.art === 'tisch')!;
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
  assert.ok(neu.welt.dinge.every((d) => d.lage === 'steht') && neu.welt.waende.every((w) => !w) && neu.welt.krater.length === 0);
});

test('die Fliege verlängert auch diese Pause, und beim Reparieren läuft sie nicht weiter', () => {
  const r = leer(1), a = r.welt.alien;
  a.pannen.push({ spiel: 'fliege', seit: r.welt.zeit });
  handUeber(r, FREI);
  schlage(r);
  assert.ok(Math.abs(a.schlagPause - SCHLAG.pause * PANNE.kitzeln) < EPS);
  takte(r, 20);
  const vorher = a.schlagPause;
  r.handeln(0, { art: 'reparieren', spiel: 'fliege' });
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
