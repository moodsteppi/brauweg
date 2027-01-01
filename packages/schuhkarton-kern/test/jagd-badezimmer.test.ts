/** Das Bad: hinein und heraus, was fest steht, und wo man sich darin verbirgt. Wanne, Wasser und Klo haben eigene Prüfungen (jagd-wanne, jagd-klo). */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABLAGEN, BOEDEN, DINGE, FEST, KAESTEN, amHohenVorbei, drinnen, flaecheUnter, freieSicht, inMauer, inWand, istFrei, istVerdeckt, kreisGegen, liegtUeber, raumBei, unterkante } from '../src/jagd/arena.js';
import { BAD, BADLOECHER, BADTUER, HEIZRAUM, KACHELLOCH, WANNE } from '../src/jagd/badezimmer.js';
import { BADTEILE, BADVERSTECKE, LADEN, TEPPICH, TRITTE, imBadversteck } from '../src/jagd/badmoebel.js';
import { knotenBei, lagemacher, netz, sucheWege } from '../src/jagd/bots/gemeinsam.js';
import { gedeckt } from '../src/jagd/deckung.js';
import { aufsGelaende, bereichBei, imBad, insHaus } from '../src/jagd/grund.js';
import { imWildgarten } from '../src/jagd/wildgarten.js';
import type { Flaeche, Punkt } from '../src/jagd/typen.js';
import { DECKUNG, KANTE, MENSCH } from '../src/jagd/werte.js';
import { E, HAUS, runde, spiele } from './jagd-hilfe.js';

const mitte = (BADTUER.von + BADTUER.bis) / 2, drin = { x: mitte, z: 52 }, davor = { x: mitte, z: 42 };
const luecke = (a: Flaeche, b: Flaeche): number => Math.max(Math.abs(a.x - b.x) - (a.b + b.b) / 2, Math.abs(a.z - b.z) - (a.t + b.t) / 2);

test('das Bad gehört zum Haus, hineinsehen kann das Alien nur durch seine Tür, und aus Garten und Garage niemand', () => {
  assert.deepEqual([bereichBei(drin), bereichBei({ x: 10, z: 46.6 }), bereichBei({ x: 10, z: 45.9 }), bereichBei({ x: 3, z: 50 }), bereichBei({ x: 34, z: 50 })], ['bad', 'bad', 'haus', 'wildgarten', 'heizraum']);
  assert.ok(raumBei(drin.x, drin.z) === 'badezimmer' && drinnen(drin));
  for (const [a, b] of [[davor, drin], [drin, davor], [{ x: 5, z: 48 }, { x: 31, z: 63 }]] as const) assert.ok(freieSicht(a, b));
  for (const [a, b] of [[{ x: 10, z: 40 }, { x: 10, z: 52 }], [{ x: 60, z: 40 }, drin], [{ x: 20, z: 10 }, drin], [{ x: -4, z: 44 }, { x: 6, z: 50 }], [{ x: 40, z: 52 }, { x: 30, z: 52 }]] as const) assert.ok(!freieSicht(a, b) && !freieSicht(b, a), `${a.x} ${a.z}`);
  assert.deepEqual([aufsGelaende({ x: 3.9, z: 55 }), insHaus({ x: 18, z: 70 }), insHaus({ x: 40, z: 70 })], [{ x: BAD.x0, z: 55 }, { x: 18, z: BAD.z1 }, { x: 40, z: 64 }]);
  // Die Hand hält auch hier nie in einer Wand.
  for (let x = -14; x <= 35; x += 0.7) for (let z = 44; z <= 70; z += 0.7) {
    const p = amHohenVorbei({ x, z });
    assert.ok(!inWand(p) && (imBad(p) || imWildgarten(p) || p.z <= 46.6 || ['terrarien', 'heizraum'].includes(bereichBei(p))), `${x} ${z}: ${p.x} ${p.z}`);
    if (x > BAD.x0 + 1 && x < BAD.x1 - 1 && z > BAD.z0 + 1 && z < BAD.z1 - 1) assert.ok(imBad(p) || (x > 26 && z < 56 && bereichBei(p) === 'heizraum'), `${x} ${z}: ${p.x} ${p.z}`);
  }
});

test('Menschen kommen unten durch beide Türen, ins Bad und in den Heizraum, und dort sieht man sie', () => {
  assert.equal(BADLOECHER.length, 2);
  for (const l of BADLOECHER) {
    const x = (l.von + l.bis) / 2;
    for (const [ab, r] of [[45.2, 1], [48.2, -1]] as const) {
      const s = spiele({ x, y: 0, z: ab }, 40, () => E(0, r));
      assert.ok(r > 0 ? s.f.z > 47.8 : s.f.z < 45.5, `${x} ${r}: ${s.f.z}`);
      assert.ok(s.verlauf.every((f) => f.y < 0.01));
    }
    assert.ok(!inMauer(x, 46.6) && !istVerdeckt(x, 0, 46.6, []) && freieSicht({ x, z: 45 }, { x, z: 46.6 }));
  }
  // Durch die Tür selbst nicht: Die bekommt nur das Alien auf.
  const zu = spiele({ x: 21, y: 0, z: 45.2 }, 40, () => E(0, 1));
  assert.ok(zu.f.z < 46);
});

test('was fest steht, steckt in nichts anderem, und daneben ist entweder kein Spalt oder Platz für einen Menschen', () => {
  const sonst = FEST.filter((f) => !BOEDEN.has(f) && !BADTEILE.some((b) => b.id === f.id) && !f.id.startsWith('kasten'));
  for (const a of BADTEILE) {
    const raum = a.art === 'kessel' ? HEIZRAUM : BAD;
    assert.ok(a.x - a.b / 2 >= raum.x0 - 1e-9 && a.x + a.b / 2 <= raum.x1 + 1e-9 && a.z - a.t / 2 >= raum.z0 && a.z + a.t / 2 <= raum.z1 + 1e-9, `${a.id} ${a.art}`);
    for (const f of sonst) assert.ok(luecke(a, f) > -1e-9, `${a.art} und ${f.id}`);
    // Am Boden: Wer dort hineinläuft, bleibt nirgends stecken. Woran man klettert, liegt mit Absicht an.
    if (unterkante(a) > 0.5 || a.griffig) continue;
    for (const b of BADTEILE) if (a !== b && unterkante(b) < MENSCH.hoehe && !b.griffig && b.art !== 'heizrohr') { const l = luecke(a, b); assert.ok(l < 0.35 || l >= 2 * MENSCH.radius, `${a.art} ${a.id} und ${b.art} ${b.id}: ${l}`); }
  }
  assert.ok(KACHELLOCH.x - KACHELLOCH.b / 2 > WANNE.x0 && BADTEILE.every((t) => t.art === 'wanne' || Math.abs(t.z - KACHELLOCH.z) > 0.6 + t.t / 2 || Math.abs(t.x - KACHELLOCH.x) >= (t.b + KACHELLOCH.b) / 2), 'Vor dem Loch in der Front hängt nichts.');
  assert.ok(!istFrei(KACHELLOCH.x, 0, KACHELLOCH.z + 0.3, HAUS), 'Hinein kommt noch niemand.');
});

test('über die offenen Schubladen geht es auf den Waschtisch, über den Tritthocker auf das Klo', () => {
  for (const [stufen, oben] of [[[...LADEN.map((l) => l.y), 4], 'waschtisch'], [[...TRITTE.map((t) => t.y), 3.4], 'klo']] as const) {
    let y = 0;
    for (const s of stufen) { assert.ok(s - y <= KANTE.hoehe && s > y, `${oben}: von ${y} auf ${s}`); y = s; }
  }
});

test('das Wegenetz kennt das ganze Bad: jede freie Stelle am Boden, den Waschtisch, das Klo, die Heizung und den Wannenrand, hin und zurück', () => {
  const n = netz(), lage = lagemacher()(runde().welt), such = { zu: new Set<number>(), gesperrt: new Set<string>(), haende: [], lage };
  const da = sucheWege(n, { ...such, start: knotenBei(n, { x: 16, y: 0, z: 41 }) });
  for (const k of n.knoten) if (k.y === 0 && k.z > BAD.z0 && imBad(k)) assert.ok(Number.isFinite(da.dauer[k.nr]!), `${k.x} ${k.z}`);
  for (const p of [{ x: 7, y: 4, z: 49.6 }, { x: 27.6, y: 3.4, z: 60.6 }, { x: 25.7, y: 5, z: 52 }, { x: 15, y: 4.2, z: 58 }, { x: 6, y: 4.2, z: 61 }]) {
    const k = knotenBei(n, p, 1);
    assert.ok(k >= 0 && Number.isFinite(da.dauer[k]!), `hinauf: ${p.x} ${p.y} ${p.z}`);
    assert.ok(Number.isFinite(sucheWege(n, { ...such, start: k }).dauer[knotenBei(n, { x: 16, y: 0, z: 41 })]!), `zurück: ${p.x} ${p.y} ${p.z}`);
  }
});

test('Verstecke im Bad: Das Alien sieht dort nur, wer dicht vor der Hand ist, und hineinzukommen ist überall Platz', () => {
  assert.ok(BADVERSTECKE.length >= 5);
  for (const p of BADVERSTECKE) {
    assert.ok(imBadversteck(p) && istFrei(p.x, p.y, p.z, HAUS), `${p.x} ${p.y} ${p.z}`);
    assert.equal(flaecheUnter(p.x, p.z, p.y, HAUS)?.y, p.y);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      assert.ok(gedeckt({ x: p.x + dx * (DECKUNG.nah + 0.5), z: p.z + dz * (DECKUNG.nah + 0.5) }, p));
      assert.ok(!gedeckt({ x: p.x + dx * 0.5, z: p.z + dz * 0.5 }, p));
    }
  }
  const frei: Punkt[] = [{ x: 16, z: 50 }, { x: 24, z: 52 }, { x: TEPPICH.x + 1, z: TEPPICH.z }];
  for (const p of frei) assert.ok(!imBadversteck(p));
});

test('im Bad gibt es zwei Kästchen, Ablagen für Werkzeug und genug zum Verstecken', () => {
  assert.equal(KAESTEN.filter((k) => raumBei(k.x, k.z) === 'badezimmer').length, 2);
  const ablagen = ABLAGEN.filter((a) => raumBei(a.x, a.z) === 'badezimmer');
  assert.equal(ablagen.length, 2);
  for (const a of ablagen) assert.ok(istFrei(a.x, a.y, a.z, HAUS) && HAUS.some((f) => Math.abs(f.y - a.y) < 1e-6 && liegtUeber(f, a.x, a.z)), `${a.x} ${a.z}`);
  assert.ok(DINGE.filter((d) => raumBei(d.x, d.z) === 'badezimmer').length >= 4);
  assert.ok(BADTEILE.every((t) => kreisGegen(drin.x, drin.z, 1.5, t) === null), 'Hinter der Tür ist Platz.');
});
