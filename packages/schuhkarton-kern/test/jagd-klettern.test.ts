/** Klettern: An der hohen Hecke geht es langsam und nur hinauf. Wer hängt, kann bloß noch loslassen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { kanteBei } from '../src/jagd/arena.js';
import { lauffigurVon } from '../src/jagd/bewegung.js';
import { HINDERNISSE } from '../src/jagd/grund.js';
import type { Lauffigur, Punkt } from '../src/jagd/typen.js';
import { versetze, wirfUm } from '../src/jagd/welt.js';
import { zufallAus } from '../src/zufall.js';
import { ALIEN, DT, KANTE, KLETTERN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { E, HAUS, fehlerhaft, gemeldet, greife, handUeber, rundeMitAlien, spiele, takte } from './jagd-hilfe.js';

/** Alle, an denen man hängen kann, mit einer Stelle davor und der Richtung hin. */
const WAENDE = HINDERNISSE.filter((h) => h.griffig).flatMap((h) => {
  const quer = h.b > h.t, tief = (quer ? h.t : h.b) / 2 + 1;
  return [-1, 1].map((s) => ({ h, hin: quer ? { x: 0, z: -s } : { x: -s, z: 0 }, start: quer ? { x: h.x, y: 0, z: h.z + s * tief } : { x: h.x + s * tief, y: 0, z: h.z } }));
});
const EINE = WAENDE.find((w) => w.h.art === 'rankhecke')!;
const lauf = (hin: Punkt, springen = false) => E(hin.x, hin.z, springen);
/** Läuft hin und hängt nach so vielen Sekunden. */
const haengt = (sekunden: number): Lauffigur => {
  const { f } = spiele(EINE.start, Math.round(sekunden * TAKT), () => lauf(EINE.hin));
  assert.equal(f.zustand, 'klettert');
  return f;
};

test('wer dagegenläuft, klettert von allein hinauf und steht oben; an jeder, von beiden Seiten', () => {
  for (const { h, hin, start } of WAENDE) {
    let oben = -1, hing = 0;
    const { f, verlauf } = spiele(start, 6 * TAKT, (t, g) => { if (oben < 0 && g.amBoden && g.y > 1) oben = t; if (g.klettert) hing++; return lauf(oben < 0 ? hin : { x: 0, z: 0 }); });
    assert.ok(oben > 0 && f.y === h.y, `${h.id} ${h.art}: ${f.x} ${f.y} ${f.z} ${f.zustand}`);
    const soll = (h.y - KANTE.arme) / KLETTERN.hinauf;
    assert.ok(Math.abs(hing * DT - soll) < 0.2, `${h.id}: hing ${hing * DT} s statt ${soll}`);
    for (const g of verlauf) assert.equal(fehlerhaft(g), null);
  }
});

test('es dauert und geht nur hinauf: Loslassen des Sticks hält einen dort, wo man ist', () => {
  const f = haengt(1.6);
  for (const g of spiele(f, TAKT, () => E()).verlauf) assert.ok(g.zustand === 'klettert' && g.y === f.y);
  const { verlauf } = spiele(f, 5, () => lauf(EINE.hin));
  assert.ok(Math.abs((verlauf.at(-1)!.y - f.y) / (5 * DT) - KLETTERN.hinauf) < 1e-6);
  const seitlich = spiele(f, 10, () => E(EINE.hin.z, EINE.hin.x)).f;
  assert.ok(Math.abs(Math.hypot(seitlich.x - f.x, seitlich.z - f.z) - 10 * DT * KLETTERN.seite) < 1e-6 && KLETTERN.seite < MENSCH.tempo / 5);
});

test('wer anspringt, spart sich das erste Stück; zu spät gedrückt zählt auch', () => {
  const bis = (springt: (t: number, f: Lauffigur) => boolean): number => spiele(EINE.start, 6 * TAKT, (t, f) => lauf(EINE.hin, springt(t, f))).verlauf.findIndex((f) => f.amBoden && f.y > 1);
  const ohne = bis(() => false), mit = bis((t) => t >= 3 && t < 6);
  let hing = 0;
  const spaet = bis((_t, f) => { if (f.klettert) hing++; return hing >= 3 && hing < 6; });
  assert.ok(mit < ohne - 0.5 * TAKT, `${mit} gegen ${ohne}`);
  assert.ok(spaet < ohne - 0.4 * TAKT, `${spaet} gegen ${ohne}`);
});

/** Sekunden an der Wand, wenn man so oft drückt; `alle` 0 = nie. */
const oben = (drueckt: (seit: number, t: number) => boolean): number => {
  let hing = 0;
  spiele(EINE.start, 6 * TAKT, (t, f) => { if (f.klettert) hing++; return { ...lauf(f.y > 2.4 && f.amBoden ? { x: 0, z: 0 } : EINE.hin), zieht: f.klettert !== null && drueckt(f.klettert.seit + DT, t) }; });
  return hing * DT;
};

test('Ziehen bringt einen schneller hinauf: im Takt am meisten, Hämmern etwas, und wer nichts drückt, verliert nichts', () => {
  const { von, bis } = KLETTERN.zug.takt, ohne = oben(() => false), takt = oben((seit) => seit >= (von + bis) / 2 - DT), gehaemmert = oben((_, t) => t % 3 === 0), jederTakt = oben(() => true), zuSpaet = oben((seit) => seit >= bis + KLETTERN.zug.nach - DT);
  assert.ok(Math.abs(ohne - (EINE.h.y - KANTE.arme) / KLETTERN.hinauf) < 0.2);
  assert.ok(takt < ohne * 0.68 && takt > ohne * 0.5, `im Takt ${takt} statt ${ohne}`);
  assert.ok(gehaemmert < ohne * 0.85 && gehaemmert > takt * 1.15, `gehämmert ${gehaemmert}, im Takt ${takt}`);
  // Auch ein Gerät, das in jedem Takt drückt, ist nicht schneller als jemand, der den Takt trifft.
  assert.ok(jederTakt > takt * 1.1, `${jederTakt}`);
  assert.ok(zuSpaet > takt * 1.2 && zuSpaet < ohne, `${zuSpaet}`);
});

test('auch ohne Stick zieht einen ein Zug hinauf, und er endet nie über der Kante; am Boden bewirkt er nichts', () => {
  const f = haengt(1.6), { verlauf } = spiele(f, 8, (t) => ({ ...E(), zieht: t === 0 }));
  const hoch = verlauf.at(-1)!.y - f.y;
  assert.ok(Math.abs(hoch - KLETTERN.zug.gut) < 1e-6 || Math.abs(hoch - KLETTERN.zug.sonst) < 1e-6, `${hoch}`);
  const zufall = zufallAus(3);
  for (const { start, hin } of WAENDE) for (const g of spiele(start, 6 * TAKT, () => ({ ...lauf(hin, zufall() < 0.02), zieht: zufall() < 0.3 })).verlauf) assert.equal(fehlerhaft(g), null);
  const boden = { x: 5, y: 0, z: -4 }, nie = spiele(boden, 20, () => E()).f;
  assert.deepEqual(spiele(boden, 20, () => ({ ...E(), zieht: true })).f, nie);
});

test('Springen lässt los: Sie fällt bis auf den Boden und greift dabei nicht wieder zu', () => {
  const f = haengt(2), { verlauf } = spiele(f, 1.2 * TAKT, (t) => lauf(EINE.hin, t < 2)), unten = verlauf.findIndex((g) => g.y === 0);
  assert.ok(f.y > 1 && unten > 3, `${f.y} ${unten}`);
  assert.ok(verlauf.slice(1, unten).every((g) => g.klettert === null && g.hochzug === null));
});

test('am Zaun kommt niemand hinauf, auch nicht von der Hecke daneben', () => {
  for (const z of HINDERNISSE.filter((h) => h.art === 'zaun')) {
    assert.ok(HINDERNISSE.filter((h) => h.griffig).every((h) => h.y + MENSCH.sprung < z.y - 1e-6));
    assert.equal(kanteBei({ x: z.x, z: z.z + z.t / 2 + 0.2 }, { x: 0, z: -1 }, z.y - 0.5, z.y + 0.1, HAUS), null);
  }
});

test('Zurücklaufen lässt auch los, denn der eine Knopf zieht hier; schräg oder zur Seite bleibt sie hängen', () => {
  const f = haengt(1.6), weg = (grad: number, dauer: number): readonly Lauffigur[] => {
    const w = (grad * Math.PI) / 180, { x, z } = EINE.hin;
    return spiele(f, dauer, () => lauf({ x: -(x * Math.cos(w) - z * Math.sin(w)), z: -(x * Math.sin(w) + z * Math.cos(w)) })).verlauf;
  };
  // Das erste Bild ist noch die Stelle, an der sie hängt.
  const fall = weg(0, TAKT).slice(1), unten = fall.findIndex((g) => g.amBoden);
  assert.ok(unten > 0 && fall[unten]!.y === 0 && fall.slice(0, unten).every((g) => !g.klettert));
  assert.ok((fall[0]!.vx - f.vx) * EINE.hin.x + (fall[0]!.vz - f.vz) * EINE.hin.z < 0, 'von der Wand weg');
  for (const grad of [60, 90, -90]) assert.ok(weg(grad, 5).every((g) => g.klettert && g.y === f.y), `${grad} Grad`);
});

test('eine Schockwelle reißt einen herunter, und das Gerät bekommt alles, was es zum Vorausrechnen braucht', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, g = haengt(2);
  Object.assign(f, g);
  assert.deepEqual(r.sichtFuer(1).ich.figur, lauffigurVon(f));
  assert.notEqual(r.sichtFuer(1).ich.figur!.klettert, f.klettert, 'eine Kopie');
  wirfUm(f, { x: f.x + EINE.hin.x, z: f.z + EINE.hin.z }, 1);
  assert.ok(f.klettert === null && f.liegt > 0 && f.zustand === 'geworfen');
});

test('wer an der Hecke hängt und rechtzeitig loslässt, lässt die Hand in die Ranken greifen: Dort hängt sie fest. Wer hängen bleibt, wird gepflückt', () => {
  for (const laesstLos of [true, false]) {
    const r = rundeMitAlien(1), f = r.welt.menschen[0]!, a = r.welt.alien;
    Object.assign(f, haengt(2.6));
    assert.ok(f.y > ALIEN.griffHoehe + 0.4);
    handUeber(r, { x: f.x - EINE.hin.x * 3, z: f.z - EINE.hin.z * 3 });
    greife(r, f);
    for (let n = 0; n < TAKT && !a.anlauf; n++) r.schritt();
    assert.equal(a.anlauf!.dauer, ALIEN.anlaufKlettern);
    if (laesstLos) r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: true });
    takte(r, Math.round(ALIEN.anlaufKlettern * TAKT) + 1);
    if (!laesstLos) { assert.equal(a.traegt?.id, 0); continue; }
    assert.equal(a.traegt, null);
    assert.deepEqual(gemeldet(r, 'fehlgriff').map((e) => e.ranken), [true]);
    assert.ok(a.griffPause > ALIEN.rankenPause - 0.2);
  }
});

test('auf dem Rasen hilft ein Sprung nicht, und daneben greift sie nur kurz ins Leere', () => {
  assert.ok(MENSCH.sprung < ALIEN.griffHoehe);
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, ort = { x: 5, y: 0, z: -4 };
  versetze(f, ort);
  handUeber(r, { x: 5, z: -8 });
  greife(r, f);
  for (let n = 0; n < TAKT && !r.welt.alien.anlauf; n++) r.schritt();
  versetze(f, { ...ort, x: 0 });
  takte(r, Math.round(ALIEN.anlauf * TAKT) + 1);
  assert.deepEqual(gemeldet(r, 'fehlgriff').map((e) => e.ranken), [false]);
});
