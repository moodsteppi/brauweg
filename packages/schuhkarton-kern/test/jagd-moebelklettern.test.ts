/** Klettern im Haus: am Tischbein auf den Tisch, über den Stuhl oder die Armlehne, und die Hand des Alien findet einen dort, wo man wirklich ist. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABLAGEN, FEST, HOCHPLATTEN, KAESTEN, KASTENMASS, MOEBEL, flaecheUnter, istFrei, liegtUeber, unterkante, type MoebelArt } from '../src/jagd/arena.js';
import { neueLauffigur } from '../src/jagd/bewegung.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, KANTE, KLETTERN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { E, HAUS, fehlerhaft, greife, handUeber, raeumeAus, rundeMitAlien, spiele, takte, zeige } from './jagd-hilfe.js';

// Ohne die Bretter in der Garage, die Fensterbank das Brett unter dem Fenster im Flur und das vor dem Schlupfloch, und ohne den Tisch vom Planeten auf seinem einen Fuß: Die hängen an der Wand, dort springt man hinauf (jagd-arena.test.ts, jagd-fenster.test.ts).
const TISCHE = HOCHPLATTEN.filter((p) => p.dicke < 1 && p.art !== 'regalbrett' && p.art !== 'rutschbrett' && p.art !== 'fensterbank' && p.art !== 'fensterbrett' && p.art !== 'schlupfbrett' && p.art !== 'planettisch'), ESSTISCH = TISCHE.find((p) => p.art === 'esstisch')!;
const eins = (art: MoebelArt) => MOEBEL.find((m) => m.art === art)!;
/** Unter dem Esstisch, zwischen seinen Beinen; oben ist dort neben der Schale Platz. */
const DARUNTER = { x: ESSTISCH.x + 3, y: 0, z: ESSTISCH.z + 2 }, DARAUF = { ...DARUNTER, y: ESSTISCH.y };

test('an jedem Tisch- und Stuhlbein geht es von außen hinauf bis auf die Platte, und es dauert keine vier Sekunden', () => {
  let gezaehlt = 0, ohne = 0;
  for (const p of TISCHE) for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
    const ecke = { x: p.x + (i * p.b) / 2, z: p.z + (j * p.t) / 2 }, da = { x: ecke.x + i * 1.2, z: ecke.z };
    // Vor einem Bein der Werkbank liegt die unterste Stufe der Garagentreppe.
    const start = { ...da, y: flaecheUnter(da.x, da.z, MENSCH.stufe, FEST)?.y ?? 0 };
    // Die Werkbank steht hinten an der Wand.
    if (p.art === 'werkbank' && j < 0) continue;
    // Die Tische der Terrarien haben hinten an der Wand keine Beine (terrarienraum.ts).
    if (!MOEBEL.some((m) => m.griffig && Math.hypot(m.x - ecke.x, m.z - ecke.z) < 0.1)) { ohne++; continue; }
    if (fehlerhaft(neueLauffigur(start))) continue;
    const { f, verlauf } = spiele(start, 4 * TAKT, (_, g) => (g.y >= p.y && g.amBoden ? E() : E(-i, 0)));
    assert.equal(f.y, p.y, `${p.art} ${i} ${j}: ${f.x} ${f.y} ${f.z}`);
    assert.ok(verlauf.some((g) => g.zustand === 'klettert'));
    for (const g of verlauf) assert.equal(fehlerhaft(g), null);
    gezaehlt++;
  }
  assert.equal(gezaehlt, 4 * TISCHE.length - 2 - ohne);
  assert.ok(ohne <= 5, `${ohne}`);
});

test('im Haus klettert man schneller als an der Hecke, und wer im Takt zieht, noch schneller', () => {
  const m = eins('saeule'), start = { x: m.x - 1.4, y: 0, z: m.z };
  const haengt = (zieht: boolean): number => spiele(start, 5 * TAKT, (_, f) => ({ ...E(f.y >= m.y ? 0 : 1, 0), zieht: zieht && f.klettert !== null && f.klettert.seit + DT >= (KLETTERN.zug.takt.von + KLETTERN.zug.takt.bis) / 2 - DT })).verlauf.filter((f) => f.klettert !== null).length * DT;
  const ohne = haengt(false);
  assert.ok(ohne < ((m.y - KANTE.arme) / KLETTERN.hinauf) * 0.6, `${ohne} s`);
  assert.ok(haengt(true) < ohne * 0.9, `${haengt(true)} statt ${ohne} s`);
});

test('von unten durch die Platte kommt niemand: Man stößt sich den Kopf und bleibt darunter', () => {
  for (const p of TISCHE) for (let w = 0; w < 8; w++) {
    const { verlauf } = spiele({ x: p.x, y: 0, z: p.z }, 2 * TAKT, (t, f) => (Math.hypot(f.x - p.x, f.z - p.z) < Math.min(1.2, p.b / 2 - 0.6) ? E(Math.sin(w), Math.cos(w), t % 12 < 3) : E(0, 0, t % 12 < 3)));
    for (const f of verlauf) assert.ok(f.y + MENSCH.hoehe <= unterkante(p) + 1e-6, `${p.art}: ${f.y}`);
  }
});

test('oben läuft und springt man wie am Boden; über den Rand fällt man, landet und läuft weiter', () => {
  const { verlauf } = spiele({ x: 58.6, y: ESSTISCH.y, z: 33.5 }, 3 * TAKT, () => E(0, -1)), unten = verlauf.findIndex((f) => f.y === 0);
  assert.ok(unten > 0, 'kam nicht unten an');
  assert.ok(verlauf.slice(0, 5).every((f) => f.y === ESSTISCH.y && f.amBoden));
  assert.ok(verlauf.at(-1)!.z < verlauf[unten]!.z - 1, 'läuft nach der Landung weiter');
  for (const f of verlauf) assert.equal(fehlerhaft(f), null);
});

test('Umwege gibt es auch: vom Stuhl auf den Esstisch und von der Armlehne auf das Sofa', () => {
  const stuhl = TISCHE.find((p) => p.art === 'stuhl')!, lehne = eins('armlehne'), sofa = eins('riesensofa');
  assert.equal(spiele({ x: stuhl.x, y: stuhl.y, z: stuhl.z }, 3 * TAKT, (_, f) => (f.y >= ESSTISCH.y ? E() : E(0, -1))).f.y, ESSTISCH.y);
  assert.equal(spiele({ x: lehne.x, y: lehne.y, z: lehne.z + 1 }, 2 * TAKT, (_, f) => (f.y <= sofa.y ? E() : E(1, 0))).f.y, sofa.y);
});

test('Kästchen und Werkzeuge stehen auch oben: Jedes hat freien Platz davor, und wer darunter steht, kommt nicht heran', () => {
  const kaesten = KAESTEN.filter((k) => k.y > 0), ablagen = ABLAGEN.filter((p) => p.y > 0);
  assert.ok(kaesten.length + ablagen.length >= 8);
  // Auf dem schmalen Wandbrett steht man daneben statt davor.
  for (const k of kaesten) assert.ok([[0, 1], [1, 0], [-1, 0]].some(([i, j]) => { const p = { x: k.x + i! * (KASTENMASS.b / 2 + 0.5), z: k.z + j! * (KASTENMASS.t / 2 + 0.5) }; return istFrei(p.x, k.y, p.z, HAUS) && flaecheUnter(p.x, p.z, k.y, HAUS)?.y === k.y; }), `${k.x} ${k.y} ${k.z}`);
  for (const p of ablagen) assert.ok(istFrei(p.x, p.y, p.z, HAUS), `${p.x} ${p.y} ${p.z}`);
  const k = KAESTEN.find((e) => liegtUeber(ESSTISCH, e.x, e.z))!, r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  raeumeAus(r);
  r.welt.kaesten[k.nr]!.zustand = 'zu';
  for (const [y, geht] of [[0, false], [k.y, true]] as const) {
    versetze(f, { x: k.x, y, z: k.z + KASTENMASS.t / 2 + 0.5 });
    r.handeln(f.sitz, { art: 'tun' });
    r.schritt();
    assert.equal(f.tutAn !== null, geht, `auf ${y} m`);
  }
});

/** Ein Mensch dort, die Hand daneben; greift genau dorthin. */
const greiftNach = (ort: { x: number; y: number; z: number }): { gefasst: boolean; tiefste: number } => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  raeumeAus(r);
  versetze(f, ort);
  handUeber(r, { x: ort.x + 1.5, z: ort.z });
  r.welt.alien.hand.y = ort.y + ALIEN.schweben;
  Object.assign(r.welt.alien, { griffPause: 0, schlagPause: 99, horchPause: 99 });
  takte(r, 3);
  greife(r, ort);
  let tiefste = Infinity;
  for (let t = 0; t < 3 * TAKT && !r.welt.alien.traegt; t++) { r.schritt(); tiefste = Math.min(tiefste, r.welt.alien.hand.y); }
  return { gefasst: r.welt.alien.traegt?.id === f.id, tiefste };
};

test('die Hand holt einen vom Tisch und auch darunter hervor', () => {
  const oben = greiftNach(DARAUF), unten = greiftNach(DARUNTER);
  assert.ok(oben.gefasst && oben.tiefste > ESSTISCH.y - 0.5, `oben ${JSON.stringify(oben)}`);
  assert.ok(unten.gefasst && unten.tiefste < ESSTISCH.y, `unten ${JSON.stringify(unten)}`);
});

test('steht jemand auf dem Tisch, schwebt die Hand darüber; ist niemand oben, sucht sie darunter', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, hand = (): number => { zeige(r, { x: DARAUF.x + 1, z: DARAUF.z }); takte(r, 2 * TAKT); return r.welt.alien.hand.y; };
  raeumeAus(r);
  Object.assign(r.welt.alien, { griffPause: 99, schlagPause: 99, horchPause: 99 });
  versetze(f, DARAUF);
  handUeber(r, DARAUF);
  assert.ok(Math.abs(hand() - ESSTISCH.y - ALIEN.schweben) < 0.3, 'über dem Tisch');
  versetze(f, { x: 30, y: 0, z: 40 });
  assert.ok(Math.abs(hand() - ALIEN.schweben) < 0.3, 'darunter');
});
