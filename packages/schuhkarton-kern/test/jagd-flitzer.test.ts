/** Der Flitzer: fahren, hochheben, hinausschlagen, werfen. Regeln: flitzer.ts, das Fahren selbst: bewegung.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, KAESTEN, KARTON, STREICHE, bisKarton, drinnen, festmacher, flitzerKoerper, imKarton, istFrei } from '../src/jagd/arena.js';
import { menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { Runde } from '../src/jagd/runde.js';
import { zappeltakt } from '../src/jagd/tun.js';
import { lochBei } from '../src/jagd/tunnel.js';
import type { Flitzer, Mensch, Menschenzahl, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, FLITZER, MENSCH, TAKT, WURF } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, IM_KARTON, gemeldet, greife, handUeber, raeumeAus, rundeMitAlien, schlage, sitze, takte } from './jagd-hilfe.js';

/** Offener Boden, wenn die Dinge ausgeräumt sind. */
const FELD: Punkt3 = { x: 43, y: 0, z: 9 };
interface Probe { r: Runde; f: Mensch; fl: Flitzer }
/** Das Alien ist da, es steht nichts im Weg, der Flitzer steht auf dem Feld und der erste Mensch daneben. */
function probe(menschen: Menschenzahl = 2, winkel = 0): Probe {
  const r = rundeMitAlien(menschen), { welt } = r;
  raeumeAus(r);
  welt.flitzer = { ...neueLauffigur(FELD, winkel), lage: 'steht', fahrer: null };
  welt.menschen.forEach((f, i) => versetze(f, { x: 24 + i, y: 0, z: 9 }));
  versetze(welt.menschen[0]!, { ...FELD, x: FELD.x - 1 });
  takte(r, 5);
  return { r, f: welt.menschen[0]!, fl: welt.flitzer };
}
const tun = (r: Runde, f: Mensch): boolean => r.handeln(f.sitz, { art: 'tun' });
const laufe = (r: Runde, f: Mensch, x: number, z: number, springen = false): boolean => r.handeln(f.sitz, { art: 'laufen', x, z, springen });
const fahre = (r: Runde, f: Mensch, x: number, z: number, sekunden: number): void => { for (let i = 0; i < sekunden * TAKT; i++) { laufe(r, f, x, z); r.schritt(); } };
/** Sitzt schon darin. */
function faehrt(menschen: Menschenzahl = 2, winkel = 0): Probe { const p = probe(menschen, winkel); assert.ok(tun(p.r, p.f)); p.r.schritt(); return p; }
/** Hochgehoben, mit dem Fahrer darin oder leer. */
function gehoben(voll: boolean): Probe {
  const p = voll ? faehrt() : probe();
  if (!voll) versetze(p.f, { x: 24, y: 0, z: 9 });
  handUeber(p.r, FELD);
  assert.ok(greife(p.r, FELD));
  for (let i = 0; i < 60 && !p.r.welt.alien.flitzer; i++) p.r.schritt();
  assert.ok(p.r.welt.alien.flitzer, 'die Hand bekam ihn nicht');
  return p;
}

// ---------------------------------------------------------------- Wo er steht

test('steht jede Runde woanders, immer auf freiem Boden und nie vor einem Knopf', () => {
  const orte = Array.from({ length: 60 }, (_, i) => {
    const { welt } = new Runde({ startwert: 100 + i, sitze: sitze(2) }), fl = welt.flitzer!;
    assert.ok(drinnen(fl) && fl.y === 0 && fl.lage === 'steht' && fl.fahrer === null);
    assert.ok(istFrei(fl.x, 0, fl.z, flitzerKoerper(festmacher()({ ...welt, flitzer: null }), welt.dinge, null), FLITZER.radius), `${fl.x} ${fl.z}`);
    assert.ok(bisKarton(fl) > FLITZER.start.karton && !lochBei(fl.x, fl.z, 1));
    for (const s of [...KAESTEN, ...STREICHE, ...DURCHGAENGE.map((d) => d.a)]) assert.ok(s.y > MENSCH.hoehe || Math.hypot(s.x - fl.x, s.z - fl.z) > FLITZER.start.knopf);
    return `${Math.floor(fl.x / 12)}:${Math.floor(fl.z / 12)}`;
  });
  assert.ok(new Set(orte).size >= 8, `nur in ${new Set(orte).size} Ecken`);
  const ort = (s: number): Punkt3 => { const { x, y, z } = new Runde({ startwert: s, sitze: sitze(2) }).welt.flitzer!; return { x, y, z }; };
  assert.deepEqual(ort(5), ort(5));
});

// ---------------------------------------------------------------- Fahren

test('einsteigen, fahren, aussteigen', () => {
  const { r, f, fl } = probe();
  assert.ok(tun(r, f));
  assert.deepEqual([f.x, f.z, f.zustand, fl.lage, fl.fahrer], [FELD.x, FELD.z, 'faehrt', 'faehrt', f.id]);
  assert.equal(gemeldet(r, 'einsteigen').length, 1);
  fahre(r, f, 0, 1, 1);
  assert.ok(Math.abs(f.tempo - FLITZER.tempo) < 0.01 && f.tempo > 1.5 * MENSCH.tempo, `${f.tempo}`);
  assert.deepEqual([fl.x, fl.y, fl.z, fl.winkel], [f.x, f.y, f.z, f.winkel]);
  assert.ok(tun(r, f));
  assert.deepEqual([f.fahrt, fl.fahrer, fl.lage], [null, null, 'rollt']);
  const ab = fl.z;
  laufe(r, f, 0, 0);
  takte(r, 5 * TAKT);
  assert.ok(fl.z > ab + 1 && (fl.lage as string) === 'steht', 'rollt ohne ihn weiter und bleibt dann stehen');
  assert.equal(f.liegt, 0, 'und reißt den nicht um, der eben ausstieg');
});

test('lenkt im Bogen, bremst dafür, und lässt sich im Stand wenden', () => {
  const { r, f } = faehrt();
  fahre(r, f, 0, 1, 1);
  let langsam = Infinity;
  for (let i = 0; i < TAKT * 1.5; i++) { laufe(r, f, 0, -1); r.schritt(); langsam = Math.min(langsam, f.tempo); }
  assert.ok(langsam < 0.6 * FLITZER.tempo, `${langsam}`);
  assert.ok(Math.abs(Math.abs(f.winkel) - Math.PI) < 0.01 && f.tempo > 0.9 * FLITZER.tempo);
});

test('fährt gegen eine Wand: meldet es, steht davor und kommt wieder weg', () => {
  const { r, f } = faehrt(2, Math.PI);
  fahre(r, f, 0, -1, 3);
  const [krach] = gemeldet(r, 'rumms');
  assert.ok(krach && krach.mensch === f.id && krach.wucht > 0.8 * FLITZER.tempo);
  assert.ok(f.tempo < 0.01);
  const { z } = f;
  fahre(r, f, 0, 1, 2);
  assert.ok(f.z > z + 3);
});

test('darin springt, klettert und knackt niemand', () => {
  const { r, f } = faehrt();
  for (let i = 0; i < TAKT; i++) { laufe(r, f, 0, 0, true); r.schritt(); assert.ok(f.amBoden && f.y === 0); }
  const k = KAESTEN.find((x) => x.y === 0)!;
  Object.assign(f, { x: k.x, z: k.z + 1.5 });
  assert.ok(tun(r, f), 'der Knopf heißt hier aussteigen');
  assert.deepEqual([f.fahrt, f.tutAn], [null, null]);
});

test('ein geübter Raser steckt nie fest, in nichts drin und fällt in kein Loch', () => {
  for (let s = 0; s < 6; s++) {
    const r = new Runde({ startwert: 300 + s, sitze: sitze(2) }), { welt } = r, fest = festmacher()({ ...welt, flitzer: null }), zufall = zufallAus(s), fl = welt.flitzer!;
    let f = { ...neueLauffigur(fl, fl.winkel), fahrt: { tempo: 0 } }, w = 0, strecke = 0;
    for (let i = 0; i < 90 * TAKT; i++) {
      if (i % 12 === 0) w = zufall() * 2 * Math.PI;
      const { x, z } = f;
      f = menschSchritt(f, E(Math.sin(w), Math.cos(w), zufall() < 0.2), DT, fest, welt.dinge).figur as typeof f;
      strecke += Math.hypot(f.x - x, f.z - z);
      assert.ok(!f.gang && !f.schlupf && f.fahrt && drinnen(f) && f.y >= 0, `Startwert ${s}, Takt ${i}`);
      // Über eine niedrige Stufe rollt er hinweg.
      assert.ok(istFrei(f.x, f.y, f.z, flitzerKoerper(fest, welt.dinge, null).filter((k) => k.y > f.y + MENSCH.stufe), FLITZER.radius - 0.02), `Startwert ${s}, Takt ${i}: steckt bei ${f.x} ${f.y} ${f.z}`);
      assert.ok(!imKarton(f));
    }
    assert.ok(strecke > 90, `Startwert ${s}: kam nur ${strecke} weit`);
  }
});

test('wer zu Fuß ist, stößt daran, solange er steht, und kann hinaufspringen', () => {
  const { r, f } = probe();
  for (let i = 0; i < TAKT; i++) { laufe(r, f, 1, 0); r.schritt(); }
  assert.ok(Math.hypot(f.x - FELD.x, f.z - FELD.z) >= FLITZER.radius + MENSCH.radius - 0.02);
  versetze(f, { x: FELD.x - 1, y: 0, z: FELD.z });
  let oben = false;
  for (let i = 0; i < TAKT; i++) { laufe(r, f, f.x < FELD.x ? 1 : 0, 0, i === 2); r.schritt(); oben ||= f.amBoden && Math.abs(f.y - FLITZER.hoehe) < 0.01; }
  assert.ok(oben);
});

test('nur einer passt hinein, und wer weiter weg steht, steigt nicht ein', () => {
  const { r, f } = probe(), g = r.welt.menschen[1]!;
  versetze(g, { ...FELD, x: FELD.x + 1 });
  assert.ok(tun(r, f));
  assert.equal(tun(r, g), false);
  const zweite = probe();
  versetze(zweite.f, { ...FELD, x: FELD.x - 2 });
  assert.equal(tun(zweite.r, zweite.f), false);
});

// ---------------------------------------------------------------- Das Alien

test('hochgehoben hängt der Fahrer mit in der Hand und zappelt', () => {
  const { r, f, fl } = gehoben(true), a = r.welt.alien;
  assert.deepEqual([a.traegt?.id, f.zustand, fl.lage, fl.fahrer], [f.id, 'zappelt', 'hand', f.id]);
  assert.deepEqual(gemeldet(r, 'flitzerHoch').map((e) => e.mensch), [f.id]);
  assert.equal(tun(r, f), false, 'aussteigen geht nicht mehr');
  for (let i = 0; i < 400 && a.traegt; i++) { if (zappeltakt(r.welt.zeit - a.traegt.seit).druck === 'sitzt') r.handeln(f.sitz, { art: 'zappeln', um: r.welt.zeit }); r.schritt(); }
  assert.deepEqual([a.traegt, f.fahrt, fl.fahrer], [null, null, null], 'losgezappelt');
  assert.ok(a.flitzer && fl.lage === 'hand', 'das Auto hält sie noch');
  assert.ok(greife(r, a.hand));
  takte(r, 3 * TAKT);
  assert.deepEqual([a.flitzer, fl.lage, fl.y], [null, 'steht', 0]);
});

test('über dem Schuhkarton fällt nur der Fahrer hinein', () => {
  const { r, f, fl } = gehoben(true);
  handUeber(r, IM_KARTON);
  takte(r, 5);
  assert.ok(imKarton(f) && f.fahrt === null && f.faenge === 1);
  assert.deepEqual([fl.lage, fl.fahrer], ['hand', null]);
  assert.ok(greife(r, r.welt.alien.hand));
  takte(r, 4 * TAKT);
  assert.ok(fl.lage === 'steht' && !(fl.x > KARTON.x0 && fl.x < KARTON.x1 && fl.z > KARTON.z0 && fl.z < KARTON.z1), 'das Auto landet daneben');
});

test('mit Fahrer geworfen: Beim Aufprall fliegt er hinaus, das Auto rollt weiter', () => {
  const { r, f, fl } = gehoben(true);
  takte(r, Math.ceil(WURF.fruehestens * TAKT) + 1);
  assert.ok(r.handeln(r.welt.alien.sitz, { art: 'werfen' }));
  assert.deepEqual(gemeldet(r, 'flitzerWurf').map((e) => e.mensch), [f.id]);
  assert.deepEqual([r.welt.alien.flitzer, r.welt.alien.traegt], [null, null]);
  let geflogen = 0;
  while (fl.fahrer !== null) { r.schritt(); geflogen++; assert.ok(geflogen < 3 * TAKT); if (fl.fahrer !== null) assert.deepEqual([fl.x, fl.y, fl.z], [f.x, f.y, f.z]); }
  assert.ok(geflogen > 5);
  const [krach] = gemeldet(r, 'flitzerKracht');
  assert.ok(krach?.mensch === f.id && f.vy > 0 && f.liegt > 0 && f.fahrt === null);
  takte(r, 3 * TAKT);
  assert.equal(fl.lage, 'steht');
  assert.ok(f.liegt > 0 && Math.hypot(f.x - fl.x, f.z - fl.z) > 0.5);
  takte(r, WURF.liegen * TAKT);
  assert.deepEqual([f.liegt, f.zustand], [0, 'steht'], 'der zweite Flug verlängert das Liegen nicht');
});

test('leer geworfen reißt er den um, der im Weg steht', () => {
  const { r, f, fl } = gehoben(false), { hand } = r.welt.alien;
  versetze(f, { x: hand.x, y: 0, z: hand.z + 6 });
  takte(r, Math.ceil(WURF.fruehestens * TAKT) + 1);
  assert.ok(r.handeln(r.welt.alien.sitz, { art: 'werfen' }));
  assert.equal(fl.lage, 'rollt');
  for (let i = 0; i < 3 * TAKT && f.liegt === 0; i++) r.schritt();
  assert.ok(f.liegt > 0);
});

test('der Faustschlag wirft den Fahrer hinaus und schiebt das Auto weg', () => {
  const { r, f, fl } = faehrt();
  handUeber(r, { x: FELD.x - 2, z: FELD.z });
  assert.ok(schlage(r));
  for (let i = 0; i < 3 * TAKT && f.fahrt; i++) r.schritt();
  assert.deepEqual([f.fahrt, fl.fahrer, fl.lage], [null, null, 'rollt']);
  assert.ok(f.liegt > 0);
  takte(r, 5 * TAKT);
  assert.ok(fl.lage as string === 'steht' && fl.x > FELD.x + 1);
});

test('steht einer neben dem leeren Auto, gilt der Griff ihm', () => {
  const { r, f } = probe(), a = r.welt.alien;
  handUeber(r, f);
  greife(r, f);
  for (let i = 0; i < TAKT && !a.traegt; i++) r.schritt();
  assert.deepEqual([a.traegt?.id, a.flitzer], [f.id, null]);
});

// ---------------------------------------------------------------- Wer was sieht

test('Menschen sehen ihn immer, das Alien nur im Licht oder in der Hand', () => {
  const { r, f } = probe(), alien = r.welt.alien.sitz;
  handUeber(r, { x: 8, z: 40 });
  r.schritt();
  assert.equal(r.sichtFuer(alien).flitzer, null);
  assert.equal(r.sichtFuer(f.sitz).flitzer?.lage, 'steht');
  handUeber(r, FELD);
  r.schritt();
  assert.equal(r.sichtFuer(alien).flitzer?.lage, 'steht');
});
