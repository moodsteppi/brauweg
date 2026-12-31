/** Die Liane an der Seite der Badewanne: von Blatt zu Blatt hinauf, immer in dem Augenblick, in dem das Blatt umkehrt. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FEST, istFrei } from '../src/jagd/arena.js';
import { WANNE } from '../src/jagd/badezimmer.js';
import { BADTEILE } from '../src/jagd/badmoebel.js';
import { BLAETTER, LIANENZIEL, blattTief, blattdruck, federtempo, umkehr } from '../src/jagd/blattsprung.js';
import { lauffigurVon, menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { knotenBei, netz } from '../src/jagd/bots/gemeinsam.js';
import { istLaut } from '../src/jagd/horchen.js';
import type { Lauffigur, Punkt3 } from '../src/jagd/typen.js';
import { versetze, wirfUm } from '../src/jagd/welt.js';
import { ALIEN, BLATT, DT, KLETTERN, MENSCH, TAKT } from '../src/jagd/werte.js';
import { E, gemeldet, greife, handUeber, rundeMitAlien, runde, spiele, takte } from './jagd-hilfe.js';

const DAVOR: Punkt3 = { x: 23.4, y: 0, z: 60.9 };
/** Drückt so viele Sekunden nach dem Umkehren, einmal je Landung. */
const druck = (f: Lauffigur, daneben: number): boolean => f.blatt?.lage === 'federt' && f.blatt.hin === null && f.blatt.seit + DT >= umkehr(f.blatt) + daneben - 1e-6;
/** Springt aus dem Stand hinein und drückt dann nach diesem Plan: ein Eintrag je Landung, danach nie wieder. */
function klettere(plan: readonly (number | null)[], sekunden = 14, von: Punkt3 | Lauffigur = DAVOR): { f: Lauffigur; verlauf: Lauffigur[]; vorfaelle: Vorfall[] } {
  let nr = -1, war = false;
  return spiele(von, sekunden * TAKT, (t, f) => {
    const steht = f.blatt?.lage === 'federt';
    if (steht && !war) nr++;
    war = steht;
    const p = plan[nr] ?? null;
    return { ...E(0, 0, t === 1), zieht: steht && p !== null && druck(f, p) };
  });
}
const blatt = (v: readonly Vorfall[]): string[] => v.flatMap((e) => (e.art === 'blatt' ? [`${e.was}${e.nr}`] : []));
const GUT = 0.05, FRUEH = -0.2, SPAET = 0.2;

test('sechs Blätter, abwechselnd links und rechts, vom Boden bis knapp unter den Rand: Keines steckt in etwas, und über keinem Kopf hängt gleich das übernächste', () => {
  assert.equal(BLAETTER.length, BLATT.anzahl);
  for (const [i, b] of BLAETTER.entries()) {
    assert.equal(b.seite, i % 2 ? 1 : -1);
    assert.ok(istFrei(b.x, b.y - 0.5, b.z, FEST), `Blatt ${i}`);
    const zwei = BLAETTER[i + 2];
    if (zwei) assert.ok(Math.hypot(zwei.x - b.x, zwei.z - b.z) > BLATT.halb + MENSCH.radius || zwei.y - b.y > MENSCH.hoehe + 0.1, `über Blatt ${i}`);
  }
  const oben = BLAETTER.at(-1)!;
  assert.ok(BLAETTER[0]!.y < MENSCH.sprung && oben.y < WANNE.rand && oben.y > WANNE.rand - MENSCH.sprung);
  assert.ok(istFrei(LIANENZIEL.x, LIANENZIEL.y, LIANENZIEL.z, FEST));
  // Außen klettert dort niemand mehr: Der Stamm ist zu glatt.
  assert.ok(!BADTEILE.some((t) => t.art === 'ranke' && t.griffig && t.x > WANNE.x1));
});

test('die Feder: Das Blatt gibt nach, kehrt einmal um und kommt zur Ruhe, und das Fenster liegt genau um diesen Augenblick', () => {
  for (let folge = 0; folge <= 5; folge++) {
    const b = { wucht: 0.58, schnell: federtempo(folge) }, u = umkehr(b);
    assert.ok(Math.abs(blattTief(b, 0)) < 1e-9);
    for (const d of [0.02, 0.1, 0.2]) assert.ok(blattTief(b, u) > blattTief(b, u - d) && blattTief(b, u) > blattTief(b, u + d), `${folge}: ${d}`);
    assert.ok(blattTief(b, u) > 0.3 && blattTief(b, u) < BLATT.erstes - 0.1, 'tief, aber nicht bis auf den Boden');
    assert.ok(Math.abs(blattTief(b, 6) - BLATT.feder.sack) < 0.01);
    assert.deepEqual([0.05, u * 0.5, u - 0.08, u, u + 0.08, u * 1.3 + 0.1, u * 1.3 + 0.5].map((t) => blattdruck(b, t)), ['zaehltNicht', 'frueh', 'gut', 'genau', 'gut', 'spaet', 'ruht'], `${folge}`);
    // So lang wie das Fenster an der Hecke, nach mehreren Treffern etwas kürzer; nie kürzer als vier Takte.
    const lang = u * (BLATT.fenster.bis - BLATT.fenster.von);
    assert.ok(lang <= KLETTERN.zug.takt.bis - KLETTERN.zug.takt.von + 0.01 && lang >= 0.2, `${folge}: ${lang}`);
  }
});

test('hinein mit dem Sprungknopf; wer nicht drückt, bleibt ruhig auf dem untersten stehen', () => {
  const { f, vorfaelle } = klettere([], 6);
  assert.deepEqual(blatt(vorfaelle), ['landet0']);
  assert.ok(vorfaelle.some((v) => v.art === 'sprung'));
  assert.ok(f.zustand === 'federt' && Math.abs(f.y - (BLAETTER[0]!.y - BLATT.feder.sack)) < 0.01 && f.tempo < 0.01);
  // Aus der Ruhe holt er Schwung; das ist kein Fehler.
  const neu = spiele(f, 2 * TAKT, (t) => ({ ...E(), zieht: t === 0 }));
  assert.deepEqual(blatt(neu.vorfaelle), ['hopst0', 'landet0']);
  assert.equal(neu.f.blatt!.patzer, 0);
  // Mit dem Sprungknopf geht es ebenso, und wer vorbeiläuft, springt wie überall.
  assert.deepEqual(blatt(spiele(f, TAKT, (t) => E(0, 0, t === 0)).vorfaelle), ['hopst0', 'landet0']);
  assert.equal(spiele({ x: 23.6, y: 0, z: 61.4 }, 4, (t) => E(1, 0, t === 1)).f.blatt, null);
});

test('im Takt gedrückt trägt es einen Blatt für Blatt hinauf und vom letzten im Bogen auf den Rand', () => {
  const { f, vorfaelle, verlauf } = klettere(Array(6).fill(GUT));
  assert.deepEqual(blatt(vorfaelle), ['landet0', 'schnellt0', 'landet1', 'schnellt1', 'landet2', 'schnellt2', 'landet3', 'schnellt3', 'landet4', 'schnellt4', 'landet5', 'schnellt5']);
  assert.deepEqual(vorfaelle.flatMap((v) => (v.art === 'blatt' && v.was === 'schnellt' ? [v.folge] : [])), [1, 2, 3, 4, 5, 6]);
  assert.ok(f.amBoden && f.y === WANNE.rand && f.x < WANNE.x1 && f.blatt === null, `${f.x} ${f.y} ${f.zustand}`);
  const auf = verlauf.filter((g) => g.blatt).length * DT;
  assert.ok(auf > 5 && auf < 8, `${auf} s`);
  // Oben kommt er von oben an, nicht durch die Kante.
  const letzte = verlauf.filter((g) => g.blatt?.nr === BLATT.anzahl);
  assert.ok(letzte.some((g) => g.y > WANNE.rand + 0.2) && letzte.every((g) => g.x > WANNE.x1 + MENSCH.radius || g.y >= WANNE.rand - MENSCH.stufeLuft));
});

test('genau getroffen überspringt er jedes Mal ein Blatt', () => {
  const { f, vorfaelle, verlauf } = klettere(Array(6).fill(0));
  assert.deepEqual(blatt(vorfaelle), ['landet0', 'schnellt0', 'landet2', 'schnellt2', 'landet4', 'schnellt4']);
  assert.ok(vorfaelle.every((v) => v.art !== 'blatt' || v.was !== 'schnellt' || v.genau) && f.y === WANNE.rand);
  assert.ok(verlauf.filter((g) => g.blatt).length * DT < 4.5);
});

test('mit jedem Treffer hintereinander geht es höher hinauf, und das Blatt kehrt schneller um', () => {
  const { verlauf } = klettere(Array(6).fill(GUT)), hoch = BLAETTER.slice(1).map((b) => Math.max(...verlauf.filter((g) => g.blatt?.lage === 'fliegt' && g.blatt.nr === b.nr).map((g) => g.y)) - b.y);
  const um = BLAETTER.map((b) => umkehr(verlauf.find((g) => g.blatt?.lage === 'federt' && g.blatt.nr === b.nr)!.blatt!));
  assert.ok(hoch.at(-1)! > hoch[0]! + 0.15, hoch.join(' '));
  assert.ok(um.at(-1)! < um[0]! - 0.04, um.join(' '));
});

test('es ist ein echter Wurf: in der Luft zieht nur die Schwerkraft, und nirgends geht ein Ruck durch die Füße', () => {
  const { verlauf } = klettere([GUT, GUT, FRUEH, GUT, SPAET, GUT, GUT, GUT]);
  for (let i = 2; i < verlauf.length; i++) {
    const [a, b, c] = [verlauf[i - 2]!, verlauf[i - 1]!, verlauf[i]!];
    if (!a.blatt || !b.blatt || !c.blatt) continue;
    assert.ok(Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) / DT < 9, `Takt ${i}`);
    if ([a, b, c].every((g) => g.blatt!.lage === 'fliegt') && a.blatt.nr === c.blatt.nr) {
      assert.ok(Math.abs((c.y - 2 * b.y + a.y) / DT ** 2 + MENSCH.schwerkraft) < 0.6, `Fall ${i}`);
      assert.ok(Math.abs(c.x - 2 * b.x + a.x) < 1e-3 && Math.abs(c.z - 2 * b.z + a.z) < 1e-3, `geradeaus ${i}`);
    }
    // Im Blatt stehen die Füße nie über und nie weit unter seiner Ruhelage.
    if (c.blatt.lage !== 'fliegt' && c.blatt.lage !== 'rutscht') { const t = BLAETTER[c.blatt.nr]!.y - c.y; assert.ok(t > -0.03 && t < BLATT.erstes - 0.05, `${t}`); }
  }
});

test('zu früh oder zu spät: nur ein kleiner Hopser auf demselben Blatt, und das Gerät erfährt, woran es lag', () => {
  for (const [wann, spaet] of [[FRUEH, false], [SPAET, true]] as const) {
    const { vorfaelle, verlauf } = klettere([GUT, wann], 4), b = verlauf.at(-1)!.blatt!;
    assert.deepEqual(blatt(vorfaelle), ['landet0', 'schnellt0', 'landet1', 'daneben1', 'landet1']);
    assert.deepEqual([b.patzer, b.spaet, b.folge, b.daneben], [1, spaet, 0, 1]);
    assert.ok(Math.max(...verlauf.filter((g) => g.blatt?.nr === 1 && g.blatt.folge === 0).map((g) => g.y)) < BLAETTER[1]!.y + 0.2);
  }
  // Danach getroffen zählt der eine Fehler nicht mehr.
  assert.deepEqual(blatt(klettere([GUT, FRUEH, GUT, FRUEH], 6).vorfaelle).filter((v) => v.startsWith('rutscht')), []);
});

test('zweimal hintereinander daneben: Er rutscht ab, ein Blatt tiefer; vom untersten sanft auf den Boden', () => {
  const eins = klettere([GUT, GUT, FRUEH, SPAET], 8);
  assert.deepEqual(blatt(eins.vorfaelle).slice(-4), ['daneben2', 'landet2', 'rutscht2', 'landet1']);
  assert.ok(eins.f.blatt?.nr === 1 && eins.verlauf.some((g) => g.zustand === 'faellt'));
  const unten = klettere([FRUEH, FRUEH], 4);
  assert.deepEqual(blatt(unten.vorfaelle), ['landet0', 'daneben0', 'landet0', 'rutscht0']);
  assert.ok(unten.f.y === 0 && unten.f.amBoden && unten.f.liegt === 0 && unten.f.blatt === null && unten.f.x > BLAETTER[0]!.x);
  // Wer hämmert, kommt nie hinauf.
  const wild = spiele(DAVOR, 8 * TAKT, (t) => ({ ...E(0, 0, t === 1), zieht: t % 3 === 0 }));
  assert.ok(Math.max(...wild.verlauf.map((g) => g.y)) < BLAETTER[2]!.y);
});

test('den Stick von der Liane weg: Er springt ab und steht unten; dazwischen fängt ihn kein Blatt', () => {
  const da = klettere([GUT, GUT], 4).f;
  assert.equal(da.blatt!.nr, 2);
  const { f, verlauf } = spiele(da, 2 * TAKT, (t) => E(t < 4 ? 1 : 0, 0));
  assert.ok(f.amBoden && f.y === 0 && f.x > da.x + 0.2 && verlauf.slice(1).every((g) => g.blatt === null));
  for (const [x, z] of [[-1, 0], [0, 1], [0, -1]] as const) assert.ok(spiele(da, 10, () => E(x, z)).f.blatt, `${x} ${z}`);
});

test('wer vom Rand fällt, landet weich im obersten Blatt', () => {
  const { x, y, z } = BLAETTER[5]!;
  const { vorfaelle, f } = spiele({ ...neueLauffigur({ x: x + 0.2, y: y + 1, z }), amBoden: false, vy: 0 }, TAKT, () => E());
  assert.deepEqual(blatt(vorfaelle), ['landet5']);
  assert.ok(f.blatt?.nr === 5 && Math.abs(f.x - x) < 0.01 && !vorfaelle.some((v) => v.art === 'landung'));
});

/** Setzt ihn auf dieses Blatt, ruhig stehend. */
const setzeAuf = (r: ReturnType<typeof runde>, wer: number, nr: number): void => {
  const f = r.welt.menschen[wer]!, da = klettere(Array(nr).fill(GUT), 9).f;
  assert.equal(da.blatt?.nr, nr);
  versetze(f, da);
  Object.assign(f, lauffigurVon(da));
};

test('zwei zugleich: Jeder schwingt für sich, und beide kommen oben an', () => {
  const r = runde(2), [a, b] = r.welt.menschen as [typeof r.welt.menschen[0], typeof r.welt.menschen[0]];
  versetze(a!, DAVOR); versetze(b!, { ...DAVOR, z: 60.2 });
  let oben = 0;
  for (let t = 0; t < 12 * TAKT && oben < 2; t++) {
    for (const [i, f] of [a!, b!].entries()) r.handeln(f.sitz, { art: 'laufen', x: 0, z: 0, springen: t === 2 + 4 * i, zieht: druck(f, i ? GUT : 0) });
    r.schritt();
    oben = [a!, b!].filter((f) => f.amBoden && f.y === WANNE.rand).length;
  }
  assert.equal(oben, 2);
  assert.ok(gemeldet(r, 'blatt').some((e) => e.mensch === a!.id && e.genau) && gemeldet(r, 'blatt').some((e) => e.mensch === b!.id && e.was === 'schnellt' && !e.genau));
});

test('daneben klatscht das Blatt: Das Alien hört die grobe Richtung, ein Treffer verrät nichts', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!;
  setzeAuf(r, 0, 1);
  const laerm = (): number => gemeldet(r, 'laerm').length, vorher = laerm();
  r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false, zieht: true });
  takte(r, 2 * TAKT);
  assert.equal(laerm(), vorher, 'Schwung holen ist leise');
  versetze(f, { x: 25, y: 0, z: 52 });
  setzeAuf(r, 0, 1);
  r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false, zieht: true });
  for (let t = 0; t < 3 * TAKT; t++) { r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false, zieht: t > 5 && druck(f, FRUEH) }); r.schritt(); }
  assert.ok(gemeldet(r, 'blatt').some((e) => e.was === 'daneben' && e.mensch === f.id));
  assert.ok(laerm() > vorher);
  assert.ok(istLaut(f, r.welt.zeit), 'eine Schallwelle fände ihn');
});

test('das Alien pflückt einen vom Blatt, und eine Schockwelle wirft einen herunter', () => {
  const r = rundeMitAlien(1), f = r.welt.menschen[0]!, a = r.welt.alien;
  setzeAuf(r, 0, 3);
  handUeber(r, { x: f.x + 2.5, z: f.z - 1 });
  greife(r, f);
  takte(r, Math.round((ALIEN.anlauf + 1) * TAKT));
  assert.equal(a.traegt?.id, f.id);
  assert.ok(f.blatt === null && f.zustand === 'zappelt');
  const s = rundeMitAlien(1), g = s.welt.menschen[0]!;
  setzeAuf(s, 0, 3);
  wirfUm(g, { x: g.x - 1, z: g.z }, 1);
  assert.ok(g.blatt === null && g.zustand === 'geworfen');
  takte(s, 2 * TAKT);
  assert.ok(g.y < 1.5, 'es fängt ihn auch kein anderes auf');
});

test('das Gerät bekommt alles, was es zum Vorausrechnen braucht, die anderen nur, was man sieht', () => {
  const r = runde(2), f = r.welt.menschen[0]!;
  setzeAuf(r, 0, 2);
  const eigen = r.sichtFuer(1).ich.figur!;
  assert.deepEqual(eigen, lauffigurVon(f));
  assert.ok(eigen.blatt !== f.blatt && eigen.blatt!.von !== f.blatt!.von, 'eine Kopie');
  const m = r.sichtFuer(2).menschen.find((e) => e.id === f.id)!;
  assert.deepEqual([m.zustand, m.blatt], ['federt', { nr: 2, lage: 'federt', dauer: 0 }]);
  assert.ok(!('blatt' in r.sichtFuer(1).menschen.find((e) => e.id !== f.id)!));
  // Derselbe Schritt, zweimal gerechnet, gibt dasselbe, und die alte Figur bleibt, wie sie war.
  const vorher = JSON.stringify(eigen);
  assert.deepEqual(menschSchritt(eigen, { ...E(), zieht: true }, DT, FEST), menschSchritt(eigen, { ...E(), zieht: true }, DT, FEST));
  assert.equal(JSON.stringify(eigen), vorher);
});

test('die Bots kennen den Weg über die Blätter: Im Wegenetz führt er vom Boden auf den Rand', () => {
  const n = netz(), hinauf = n.knoten.filter((k) => k.y === 0 && Math.hypot(k.x - BLAETTER[0]!.x, k.z - BLAETTER[0]!.z) < 2).flatMap((k) => k.kanten.filter((e) => e.art === 'springen' && n.knoten[e.nach]!.y === WANNE.rand));
  assert.ok(hinauf.length > 0);
  for (const e of hinauf) assert.ok(e.kosten > 4 && e.kosten < 10, `${e.kosten}`);
  assert.ok(knotenBei(n, LIANENZIEL, 1) >= 0);
});
