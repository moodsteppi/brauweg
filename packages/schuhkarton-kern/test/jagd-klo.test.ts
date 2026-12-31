/** Der Ausgang durch das Klo: hinein, dreimal herum, unter der Erde fort und im Garten aus dem Rohr. Schlüssel und Werkzeug prüft jagd-durchgang für alle Ausgänge zugleich. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUSGAENGE, DURCHGAENGE, drinnen, gangDauer, gangHaltung, gangOrt, istFrei, raumBei, untenDrin, WERKZEUG_FUER } from '../src/jagd/arena.js';
import { AUSLASS, KLO, KLOSTAND, SCHUESSEL, TRITTE } from '../src/jagd/badmoebel.js';
import { versetze } from '../src/jagd/welt.js';
import { TAKT } from '../src/jagd/werte.js';
import { HAUS, knackeBis, ruesteAus, runde, takte } from './jagd-hilfe.js';

const KLOWEG = DURCHGAENGE.find((d) => d.art === 'toilette')!;
const wege = Array.from({ length: 301 }, (_, i) => {
  const dauer = gangDauer(KLOWEG), gang = { nr: KLOWEG.nr, rueck: false, von: { ...KLOSTAND, z: KLOSTAND.z - 0.3 }, dauer, rest: dauer * (1 - i / 300), zug: null };
  return { t: i / 300, ...gangOrt(gang), tut: gangHaltung(gang) };
});

test('das Klo ist ein Ausgang wie jeder andere und steht am Ende der Liste', () => {
  assert.equal(KLOWEG.nr, 44);
  assert.equal(AUSGAENGE.at(-1), KLOWEG);
  assert.equal(WERKZEUG_FUER.toilette, 'klobuerste');
  assert.equal(raumBei(KLOWEG.a.x, KLOWEG.a.z), 'badezimmer');
  assert.ok(TRITTE.some((t) => t.y === KLOSTAND.y && Math.abs(KLOSTAND.x - t.x) < t.b / 2 && Math.abs(KLOSTAND.z - t.z) < t.t / 2), 'Man steht auf der oberen Stufe.');
  assert.ok(istFrei(KLOWEG.a.x, KLOWEG.a.y, KLOWEG.a.z, HAUS) && istFrei(AUSLASS.davor.x, 0, AUSLASS.davor.z, HAUS) && !drinnen(AUSLASS.davor));
});

test('hinein springt man über die Brille, nie durch sie hindurch, dann dreht der Strudel einen dreimal', () => {
  const vorn = wege.findIndex((p) => p.z > KLO.z0 + 0.05), dort = wege.slice(vorn, wege.findIndex((p) => p.z > KLO.z0 + 0.4));
  assert.ok(dort.length > 0 && dort.every((p) => p.y > KLO.brille), 'über der Kante');
  const strudel = wege.filter((p) => p.tut === 'schwimmt');
  assert.ok(strudel.length > 60);
  for (const p of strudel) assert.ok(Math.hypot(p.x - SCHUESSEL.x, p.z - SCHUESSEL.z) < SCHUESSEL.rand - 0.3 && p.y < SCHUESSEL.wasser, `${p.t}`);
  let um = 0;
  for (let i = 1; i < strudel.length; i++) { const [a, b] = [strudel[i - 1]!, strudel[i]!], w = b.winkel! - a.winkel!; um += w - 2 * Math.PI * Math.round(w / (2 * Math.PI)); }
  assert.ok(Math.abs(um) > 5 * Math.PI && Math.abs(um) < 6.5 * Math.PI, `${um}`);
  const weite = (p: (typeof wege)[number]): number => Math.hypot(p.x - SCHUESSEL.x, p.z - SCHUESSEL.z);
  assert.ok(weite(strudel.at(-1)!) < weite(strudel[0]!) / 2, 'Er wird enger.');
});

test('fort geht es unter der Erde, und heraus kommt man durch die Mündung vom Rohr', () => {
  const unten = wege.filter((p) => untenDrin(p.y));
  assert.ok(unten.length > 5);
  // Zu sehen ist man nur über der Schüssel und am Rohr: Dazwischen läuft niemand durch Wände.
  for (const p of wege) if (p.y > -0.5 && !untenDrin(p.y)) assert.ok(raumBei(p.x, p.z) === 'badezimmer' && drinnen(p) || Math.abs(p.x - AUSLASS.x) < AUSLASS.b / 2, `${p.t}: ${p.x} ${p.y} ${p.z}`);
  // Ganz hinten, wo es dunkel ist, taucht er auf.
  const imRohr = wege.filter((p) => !drinnen(p) && p.y > 0 && p.z > AUSLASS.z0 && p.z < AUSLASS.z1 - 0.21);
  assert.ok(imRohr.length > 10 && imRohr.every((p) => p.x === AUSLASS.x && p.y >= AUSLASS.innen - 1e-9 && p.y + 1.1 < AUSLASS.hoch));
  const ende = wege.at(-1)!;
  assert.ok(Math.hypot(ende.x - AUSLASS.davor.x, ende.y, ende.z - AUSLASS.davor.z) < 1e-6);
  assert.ok(Math.abs(Math.cos(ende.winkel!) + 1) < 1e-6, 'Man schaut vom Rohr weg.');
});

test('mit Schlüsseln und Klobürste geht der Deckel auf, und drei Sekunden später steht man im Garten', () => {
  const r = runde(2), f = r.welt.menschen[0]!, stand = r.welt.durchgaenge[KLOWEG.nr]!;
  ruesteAus(r);
  Object.assign(stand, { zustand: 'verriegelt', drin: false });
  if (!r.welt.werkzeuge.some((w) => w.art === 'klobuerste')) r.welt.werkzeuge.push({ art: 'klobuerste', farbe: 0, x: 0, y: 0, z: 0, gesehen: true, da: true });
  versetze(f, KLOWEG.a);
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  takte(r, 3);
  assert.equal(stand.drin, true);
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  knackeBis(r, [f.sitz], () => stand.zustand === 'offen');
  assert.equal(f.gang?.nr, KLOWEG.nr);
  takte(r, Math.ceil(gangDauer(KLOWEG) * TAKT) + 3);
  assert.equal(f.gang, null);
  assert.ok(!drinnen(f) && Math.hypot(f.x - AUSLASS.davor.x, f.z - AUSLASS.davor.z) < 0.6, `${f.x} ${f.z}`);
});
