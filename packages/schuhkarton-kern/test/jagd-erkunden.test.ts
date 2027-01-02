import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABLAGEN, AUSGAENGE, DINGE, GRABUNG, STARTPLAETZE, WERKZEUG_FUER, WURMLOCH, dingFlaeche, istFrei, raumBei } from '../src/jagd/arena.js';
import { knotenBei, netz } from '../src/jagd/bots/gemeinsam.js';
import type { Runde } from '../src/jagd/runde.js';
import type { AusgangArt, Punkt } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DURCHGANG, ERKUNDEN, MENSCH } from '../src/jagd/werte.js';
import { HAUS, gemeldet, rundeMitAlien, runde, takte } from './jagd-hilfe.js';

/** So sehen die Menschen die Ausgänge. */
const ausgaenge = (r: Runde, sitz = 1): string[] => AUSGAENGE.map((d) => r.sichtFuer(sitz).durchgaenge[d.nr]!.zustand);
const stelle = (r: Runde, p: Punkt, wer = 0): void => { versetze(r.welt.menschen[wer]!, { x: p.x, y: 0, z: p.z }); r.schritt(); };
/** Niemand kommt aus Versehen irgendwo vorbei. */
const abseits = (r: Runde): void => { for (const f of r.welt.menschen) versetze(f, { x: 45.5, y: 0, z: 16 }); };
const gehen = (r: Runde): number[] => AUSGAENGE.filter((d) => r.welt.durchgaenge[d.nr]!.zustand !== 'zu').map((d) => d.nr);

test('Ablagen: frei, zu Fuß erreichbar, vier in jedem Zimmer und je zwei in Garage, Bad, Wildgarten und bei den Terrarien, und keine liegt vor einem Ausgang oder am Start', () => {
  for (const p of ABLAGEN) {
    assert.ok(istFrei(p.x, p.y, p.z, HAUS), `${p.x} ${p.z} ist belegt`);
    assert.ok(knotenBei(netz(), p, 1) >= 0, `${p.x} ${p.z} ist nicht zu erreichen`);
    for (const d of AUSGAENGE) assert.ok(Math.hypot(d.a.x - p.x, d.a.z - p.z) > 2, `${p.x} ${p.z} liegt vor ${d.art}`);
    for (const s of STARTPLAETZE) assert.ok(Math.hypot(s.x - p.x, s.z - p.z) > ERKUNDEN.greifen, `${p.x} ${p.z} liegt am Start`);
    // Auch die Dinge stehen am Anfang nicht darauf.
    for (const [nr, d] of DINGE.entries()) { const f = dingFlaeche(nr, d); assert.ok(Math.abs(f.x - p.x) > f.b / 2 + MENSCH.radius || Math.abs(f.z - p.z) > f.t / 2 + MENSCH.radius, `${d.art} auf ${p.x} ${p.z}`); }
  }
  const je = new Map<string, number>();
  for (const p of ABLAGEN) je.set(raumBei(p.x, p.z)!, (je.get(raumBei(p.x, p.z)!) ?? 0) + 1);
  assert.deepEqual([...je.values()], [4, 4, 4, 4, 2, 2, 2, 2]);
  assert.deepEqual(ABLAGEN.filter((p) => p.y > 0).map((p) => raumBei(p.x, p.z)), ['wohnzimmer', 'kueche', 'schlafzimmer', 'flur', 'garage', 'badezimmer', 'terrarien'], 'in jedem Raum eine oben');
});

test('jeder Ausgang, der geht, hat genau ein Werkzeug, in einem anderen Zimmer, und jede Ablage kommt vor', () => {
  const benutzt = new Set<string>();
  for (let s = 1; s <= 300; s++) {
    const r = runde(2, s), { werkzeuge } = r.welt, offen = gehen(r);
    assert.deepEqual(werkzeuge.map((w) => w.art), offen.map((nr) => WERKZEUG_FUER[AUSGAENGE.find((d) => d.nr === nr)!.art as AusgangArt]));
    assert.equal(new Set(werkzeuge.map((w) => `${w.x} ${w.z}`)).size, DURCHGANG.offenHaus + 2);
    for (const [i, w] of werkzeuge.entries()) {
      const { a } = AUSGAENGE.find((d) => d.nr === offen[i])!;
      assert.notEqual(raumBei(w.x, w.z), raumBei(a.x, a.z));
      if (w.art === 'sternring') assert.ok(Math.hypot(w.x - a.x, w.z - a.z) >= ERKUNDEN.ringWeit, 'am anderen Ende der Karte');
      assert.equal(w.farbe, r.welt.durchgaenge[offen[i]!]!.farbe, 'dieselbe Farbe wie sein Ausgang');
      assert.deepEqual([w.gesehen, w.da], [false, false]);
      benutzt.add(`${w.x} ${w.z}`);
    }
  }
  assert.equal(benutzt.size, ABLAGEN.length);
  assert.equal(new Set(Object.values(WERKZEUG_FUER)).size, AUSGAENGE.length, 'jedes Werkzeug passt zu genau einem Ausgang');
});

test('am Anfang weiß kein Mensch, wo es hinausgeht; wer nah genug steht, sieht es, und dann wissen es alle', () => {
  const r = runde(2);
  abseits(r);
  assert.deepEqual(ausgaenge(r), AUSGAENGE.map(() => 'unbekannt'));
  const [klappe] = AUSGAENGE;
  stelle(r, { x: klappe!.a.x, z: klappe!.a.z + ERKUNDEN.ausgang + 0.3 });
  assert.equal(ausgaenge(r)[0], 'unbekannt');
  stelle(r, { x: klappe!.a.x, z: klappe!.a.z + ERKUNDEN.ausgang - 0.3 });
  const ist = r.welt.durchgaenge[klappe!.nr]!.zustand;
  assert.deepEqual([ausgaenge(r, 1)[0], ausgaenge(r, 2)[0]], [ist, ist]);
  assert.deepEqual(gemeldet(r, 'entdeckt').map((e) => [e.mensch, e.durchgang, e.moeglich]), [[0, klappe!.nr, ist !== 'zu']]);
  takte(r, 20);
  assert.equal(gemeldet(r, 'entdeckt').length, 1, 'nur einmal');
});

test('die Grabung bemerkt nur, wer unten im Tunnel ist; wer darüber steht, ahnt nichts', () => {
  const r = runde(2), i = AUSGAENGE.indexOf(GRABUNG), da = { x: GRABUNG.a.x - 3, z: GRABUNG.a.z + 3 };
  // Auch die Schaufel verriete ihn.
  r.welt.werkzeuge = [];
  abseits(r);
  stelle(r, da);
  assert.equal(ausgaenge(r)[i], 'unbekannt');
  versetze(r.welt.menschen[0]!, { ...da, y: GRABUNG.a.y });
  r.schritt();
  assert.equal(ausgaenge(r, 2)[i], 'verriegelt');
});

test('es zählt allein der Umkreis: Auch durch eine Mauer hindurch und aus dem Schuhkarton heraus wird entdeckt', () => {
  const r = runde(1), gitter = AUSGAENGE.find((d) => d.art === 'gitter')!;
  // Im Schlafzimmer, gleich hinter der Mauer zum Wohnzimmer.
  stelle(r, { x: 3, z: 21 });
  assert.notEqual(ausgaenge(r)[AUSGAENGE.indexOf(gitter)], 'unbekannt');
  const n = runde(1), [w] = n.welt.werkzeuge;
  Object.assign(w!, { x: STARTPLAETZE[0]!.x, y: 0, z: STARTPLAETZE[0]!.z + 9 });
  n.schritt();
  assert.deepEqual([w!.gesehen, w!.da], [true, false]);
});

test('kennen sie alle drei, die gehen, oder alle vier, die nicht gehen, ist der Rest klar', () => {
  for (const moeglich of [true, false]) {
    const r = runde(2, 5);
    abseits(r);
    // Ein Werkzeug in der Nähe verriete seinen Ausgang; darum geht es hier nicht.
    r.welt.werkzeuge = [];
    r.welt.durchgaenge[GRABUNG.nr]!.entdeckt = r.welt.durchgaenge[WURMLOCH.nr]!.entdeckt = true;
    const ab = AUSGAENGE.filter((d) => d !== GRABUNG && d !== WURMLOCH && (r.welt.durchgaenge[d.nr]!.zustand !== 'zu') === moeglich);
    for (const [i, d] of ab.entries()) {
      assert.ok(ausgaenge(r).includes('unbekannt'), `nach ${i}`);
      r.welt.durchgaenge[d.nr]!.entdeckt = true;
      r.schritt();
    }
    assert.ok(!ausgaenge(r).includes('unbekannt'));
  }
});

test('Werkzeug: von weitem entdeckt, samt dem Ausgang, zu dem es gehört, im Vorbeigehen mitgenommen, und dann haben es alle', () => {
  const r = runde(2, 3), [w] = r.welt.werkzeuge, sicht = (sitz: number): object[] => r.sichtFuer(sitz).werkzeuge;
  abseits(r);
  // Nur dieses eine liegt da.
  r.welt.werkzeuge = [w!];
  Object.assign(w!, { x: 24, y: 0, z: 36 });
  r.welt.dinge.forEach((d) => { d.lage = 'fliegt'; d.seit = Infinity; });
  assert.deepEqual(sicht(1), []);
  stelle(r, { x: 24, z: 36 - ERKUNDEN.werkzeug - 0.5 });
  assert.deepEqual(sicht(1), []);
  const dazu = AUSGAENGE.findIndex((d) => WERKZEUG_FUER[d.art as AusgangArt] === w!.art);
  assert.equal(ausgaenge(r, 2)[dazu], 'unbekannt');
  stelle(r, { x: 24, z: 36 - ERKUNDEN.werkzeug + 0.5 });
  // Die Farbe sagt, wozu es gehört, also muss auch der Ausgang dazu auf der Karte stehen.
  assert.equal(ausgaenge(r, 2)[dazu], 'verriegelt');
  const da = (ja: boolean): object => ({ art: w!.art, farbe: w!.farbe, x: 24, y: 0, z: 36, da: ja });
  assert.deepEqual([sicht(1), sicht(2)], [[da(false)], [da(false)]]);
  assert.equal(gemeldet(r, 'werkzeugGesehen').length, 1);
  stelle(r, { x: 24.5, z: 36 });
  assert.deepEqual([sicht(1), sicht(2)], [[da(true)], [da(true)]]);
  assert.deepEqual(gemeldet(r, 'werkzeug').map((e) => [e.mensch, e.werkzeug]), [[0, w!.art]]);
});

test('das Alien kennt sein Haus: Es weiß, was vernagelt ist, sieht ein liegendes Werkzeug nur im Licht und ein mitgenommenes immer', () => {
  const r = rundeMitAlien(2, 3), [w] = r.welt.werkzeuge, sicht = (): object[] => r.sichtFuer(0).werkzeuge;
  r.welt.werkzeuge = [w!];
  Object.assign(w!, { gesehen: true });
  assert.deepEqual(ausgaenge(r, 0).sort(), [...Array<string>(5).fill('verriegelt'), ...Array<string>(9).fill('zu')]);
  Object.assign(r.welt.alien.hand, { x: w!.x, z: w!.z });
  assert.equal(sicht().length, 1);
  Object.assign(r.welt.alien.hand, { x: w!.x > 34 ? 5 : 60, z: 24 });
  assert.equal(sicht().length, 0);
  w!.da = true;
  assert.equal(sicht().length, 1);
});

test('wer in der Hand hängt, nimmt nichts mit', () => {
  const r = runde(2, 3), [w] = r.welt.werkzeuge, f = r.welt.menschen[0]!;
  abseits(r);
  r.schritt();
  versetze(f, { x: w!.x, y: 0, z: w!.z });
  // Die Hand trägt ihn darüber hinweg.
  f.zustand = 'zappelt';
  r.welt.alien.hand = { x: w!.x, y: 3, z: w!.z };
  r.welt.alien.traegt = { id: f.id, seit: r.welt.zeit };
  r.schritt();
  assert.equal(w!.da, false);
});
