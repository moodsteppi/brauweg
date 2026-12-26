import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, FEST, INNEN, MOEBEL, STARTPLAETZE, TIEFE, WAND, liegtUeber } from '../src/jagd/arena.js';
import { Eingabepuffer, beginneGang, lauffigurVon, menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import type { Eingabe, Lauffigur } from '../src/jagd/typen.js';
import { DT, DURCHGANG, MENSCH } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, klotz, runde, spiele } from './jagd-hilfe.js';

/** Mitten im Flur, ringsum Platz. */
const FREI = { x: 14.5, y: 0, z: 6 };
const TISCH = MOEBEL.find((m) => m.art === 'tisch')!;
const gipfel = (v: Lauffigur[]): number => Math.max(...v.map((f) => f.y));
const nah = (a: number, b: number, spiel: number, was = ''): void => assert.ok(Math.abs(a - b) <= spiel, `${was} ${a} statt ${b}`);

// ---------------------------------------------------------------- Laufen und Springen

test('Laufen: 4,2 m/s, schräg nicht schneller, halber Stick halb so schnell', () => {
  nah(spiele(FREI, 20, () => E(0, 1)).f.z - FREI.z, 4.2, 1e-6);
  nah(spiele(FREI, 20, () => E(0, 0.5)).f.z - FREI.z, 2.1, 1e-6);
  assert.ok(MENSCH.tempo * 0.5 < MENSCH.leise, 'halber Stick ist leise');
  const s = spiele({ x: 13, y: 0, z: 6 }, 10, () => E(1, 1)).f;
  nah(Math.hypot(s.x - 13, s.z - 6), 2.1, 1e-6);
});

test('Sprunghöhe: 1,1 m', () => {
  const s = spiele(FREI, 30, (i) => E(0, 0, i === 0));
  nah(gipfel(s.verlauf), 1.1, 0.03, 'Sprung');
  assert.deepEqual(s.vorfaelle.map((v) => v.art), ['sprung', 'landung']);
  assert.equal(s.f.y, 0);
});

test('Sprungknopf: gehalten springt man einmal, kurz vor der Landung zählt er, zu früh nicht', () => {
  assert.equal(spiele(FREI, 60, () => E(0, 0, true)).vorfaelle.filter((v) => v.art === 'sprung').length, 1);
  const landung = spiele(FREI, 40, (i) => E(0, 0, i === 0)).verlauf.findIndex((f, i) => i > 1 && f.amBoden);
  const spruenge = (vor: number): number => spiele(FREI, 40, (i) => E(0, 0, i === 0 || i === landung - vor)).vorfaelle.filter((v) => v.art === 'sprung').length;
  // Der erste Takt nach der Landung liegt bei `landung`; 0,12 s davor sind zwei Takte.
  assert.equal(spruenge(1), 2);
  assert.equal(spruenge(2), 2);
  assert.equal(spruenge(5), 1);
});

test('Nachsicht: kurz nach der Kante springt man noch, später nicht mehr', () => {
  const spruenge = (spaeter: number): number => {
    let ab = -1;
    return spiele({ x: TISCH.x, y: TISCH.y, z: TISCH.z }, 40, (i, f) => { if (ab < 0 && !f.amBoden) ab = i; return E(0, -1, ab >= 0 && i === ab + spaeter); })
      .vorfaelle.filter((v) => v.art === 'sprung').length;
  };
  assert.equal(spruenge(0), 1);
  assert.equal(spruenge(1), 1);
  assert.equal(spruenge(3), 0);
});

test('ein Sturz tut nicht weh, meldet aber, wie tief es ging', () => {
  const s = spiele({ x: TISCH.x, y: TISCH.y, z: TISCH.z }, 40, () => E(0, -1)), landung = s.vorfaelle.find((v) => v.art === 'landung');
  assert.equal(s.f.y, 0);
  assert.ok(s.verlauf.every((f) => f.benommen === 0));
  assert.ok(landung?.art === 'landung' && Math.abs(landung.hoehe - TISCH.y) < 1e-9);
});

test('benommen läuft und springt man nicht', () => {
  const s = spiele({ ...neueLauffigur(FREI), benommen: 0.5 }, 9, () => E(1, 0, true));
  assert.deepEqual([s.f.x, s.f.y, s.f.zustand], [FREI.x, 0, 'benommen']);
  assert.ok(spiele(s.f, 5, () => E(1)).f.x > FREI.x);
});

// ---------------------------------------------------------------- Kanten

test('Kante: 1,6 m geht, 1,7 m nicht', () => {
  const hinauf = (h: number): boolean => {
    // Aus jedem Abstand und zu jeder Zeit gesprungen: „nicht“ heißt nie.
    for (let ab = 0; ab < 14; ab++) {
      const s = spiele({ x: 14.5, y: 0, z: 4 }, 60, (i, f) => E(0, f.y === h ? 0 : 1, i === ab || i === ab + 25), [klotz(14.5, 6.6, h, 1.6)]);
      if (s.verlauf.some((f) => f.amBoden && f.y === h)) return true;
    }
    return false;
  };
  assert.ok(hinauf(1.6));
  // Knapp darüber zählt allein die Regel; ab 1,7 m reichten auch die Arme nicht mehr.
  assert.ok(!hinauf(1.65));
  assert.ok(!hinauf(1.7));
});

test('Hochziehen dauert 0,35 s, geht ohne Sprung nicht und bricht benommen ab', () => {
  const block = [klotz(14.5, 6.6, 1.5, 1.6)], start = { x: 14.5, y: 0, z: 5.4 };
  const s = spiele(start, 40, (i, f) => E(0, f.y === 1.5 ? 0 : 1, i === 0), block);
  nah(s.verlauf.filter((f) => f.zustand === 'zieht_hoch').length * DT, 0.35, DT + 1e-9);
  assert.equal(s.f.y, 1.5);
  assert.ok(spiele(start, 40, () => E(0, 1), block).verlauf.every((f) => f.y === 0));
  const zieht = s.verlauf.find((f) => f.hochzug)!;
  assert.equal(spiele({ ...zieht, benommen: 0.7 }, 20, () => E(0, 1), block).f.y, 0);
});

test('jedes Möbel ist vom Boden aus zu erklimmen, das Fensterbrett über die Kommode', () => {
  for (const m of MOEBEL) {
    let oben = false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const ab of [0, 4, 8]) {
      const start = { x: m.x - dx * (m.b / 2 + 0.9), y: 0, z: m.z - dz * (m.t / 2 + 0.9) };
      if (start.x < 0.3 || start.x > 29.7 || start.z < 0.3 || start.z > 17.7 || fehlerhaft(neueLauffigur(start))) continue;
      oben ||= spiele(start, 50, (i, f) => (f.y >= m.y - 1e-9 && liegtUeber(m, f.x, f.z) ? E() : E(dx, dz, i === ab))).f.y === m.y;
    }
    assert.ok(oben, `${m.art} ${m.id}`);
  }
});

// ---------------------------------------------------------------- Durch Spalt, Loch und Boden

test('jeder Durchgang führt in seiner Zeit ans andere Ende, und unterwegs ändert keine Eingabe etwas', () => {
  for (const d of DURCHGAENGE) for (const rueck of d.hinaus ? [false] : [false, true]) {
    const [ein, aus] = rueck ? [d.b, d.a] : [d.a, d.b], f = neueLauffigur(ein);
    beginneGang(f, d.nr, rueck);
    assert.equal(f.zustand, d.art === 'spalt' ? 'quetscht' : 'kriecht');
    const n = Math.round(DURCHGANG.dauer[d.art] / DT), s = spiele(f, n, (i) => E(Math.sin(i), Math.cos(i), i % 3 === 0)), davor = s.verlauf.at(-2)!;
    assert.ok(davor.gang && s.f.gang === null, d.art);
    assert.deepEqual(s.vorfaelle, [{ art: 'durch', nr: d.nr }]);
    assert.ok(Math.hypot(s.f.x - aus.x, s.f.y - aus.y, s.f.z - aus.z) < 1e-9 && s.f.amBoden);
    assert.ok(gipfel(s.verlauf) < WAND.hoehe && Math.min(...s.verlauf.map((v) => v.y)) >= -TIEFE);
  }
});

// ---------------------------------------------------------------- Wohin man NICHT kommt

/** Zufällige, aber zielstrebige Eingaben: eine Richtung länger halten, oft springen, auch gegen Wände. */
function zufallsweg(startwert: number, start: Lauffigur, n: number, jedes: (f: Lauffigur) => void): void {
  const zufall = zufallAus(startwert);
  let e: Eingabe = E(), rest = 0, f = start;
  for (let i = 0; i < n; i++) {
    if (rest-- <= 0) {
      const w = Math.floor(zufall() * 16) * (Math.PI / 8);
      e = E(Math.sin(w), Math.cos(w));
      rest = 2 + Math.floor(zufall() * 25);
    }
    f = menschSchritt(f, { ...e, springen: zufall() < 0.5 }, DT).figur;
    assert.equal(fehlerhaft(f), null, `Startwert ${startwert}, Takt ${i}`);
    jedes(f);
  }
}

test('kreuz und quer durchs Haus: 60.000 Eingaben, nie in einer Wand, nie auf einer Wand', () => {
  const hoehen = new Set<number>();
  // In jedem Raum einmal: Aus dem Startraum führt kein Weg ohne Durchgang.
  const starts = [STARTPLAETZE[0]!, { x: 6, y: 0, z: 3 }, FREI, { x: 25, y: 0, z: 7.4 }, { x: 26.5, y: 0, z: 12 }, { x: 19, y: 0, z: 14 }];
  for (const [nr, start] of starts.entries()) zufallsweg(100 + nr, neueLauffigur(start), 10_000, (f) => {
    assert.ok(f.y < WAND.hoehe - 0.3, `auf ${f.y} m`);
    if (f.amBoden) hoehen.add(f.y);
  });
  assert.ok(hoehen.has(0) && hoehen.has(1.4) && hoehen.has(1.5), 'der Zufall kam nicht herum');
});

test('aus dem Startraum kommt man nur durch einen Durchgang: 20.000 Eingaben gegen Wände und Möbel', () => {
  for (const nr of [0, 1]) zufallsweg(200 + nr, neueLauffigur(STARTPLAETZE[nr]!), 10_000, (f) => assert.ok(f.x < 12 && f.z > 9, `${f.x} ${f.z}`));
});

test('nicht durch Boden und Wand, bei jedem Tempo', () => {
  for (const tempo of [1, 4, 8, 12, 16, 25]) for (let w = 0; w < 12; w++) for (const [x, y, z] of [[TISCH.x, 2, TISCH.z], [14.5, 2, 6], [25, 1.8, 7.4], [1, 2.6, 5], [29, 1.6, 13.8], [19, 0, 12]] as const) {
    for (const hoch of [-tempo, 0, Math.min(6, tempo)]) {
      const r = (w * Math.PI) / 6;
      const start: Lauffigur = { ...neueLauffigur({ x, y, z }), amBoden: false, zustand: 'faellt', vx: Math.sin(r) * tempo, vz: Math.cos(r) * tempo, vy: hoch };
      const { verlauf, f } = spiele(start, 60, () => E());
      const rand = MENSCH.radius - 1e-6;
      for (const v of verlauf) assert.ok(v.y >= 0 && v.x >= INNEN.x0 + rand && v.x <= INNEN.x1 - rand && v.z >= INNEN.z0 + rand && v.z <= INNEN.z1 - rand, `${tempo} m/s: ${v.x} ${v.y} ${v.z}`);
      assert.ok(f.amBoden, `${tempo} m/s, ${x} ${y} ${z}: noch in der Luft`);
      assert.equal(fehlerhaft(f), null);
    }
  }
  // Senkrecht auf die dünne Tischplatte, schneller, als irgendetwas im Spiel wirft; und von unten dagegen.
  for (const vy of [-5, -15, -30, -60]) assert.equal(spiele({ ...neueLauffigur({ x: TISCH.x, y: 6, z: TISCH.z }), amBoden: false, vy }, 40, () => E()).f.y, TISCH.y);
  for (const vy of [5, 15, 30, 60]) assert.ok(gipfel(spiele({ ...neueLauffigur(TISCH), y: 0, amBoden: false, vy }, 40, () => E()).verlauf) <= TISCH.y - TISCH.dicke - MENSCH.hoehe + 1e-9);
});

// ---------------------------------------------------------------- Vorhersage

test('der Schritt ist rein: verändert nichts Übergebenes und liefert zweimal dasselbe', () => {
  const f = Object.freeze(neueLauffigur(FREI)), e = Object.freeze(E(1, 0, true)), vorher = JSON.stringify(FEST);
  assert.deepEqual(menschSchritt(f, e, DT), menschSchritt(f, e, DT));
  assert.equal(JSON.stringify(FEST), vorher);
});

test('Vorhersage gleich Server: gleiche Eingaben, bitgleich dieselbe Figur, auch über JSON und durch Durchgänge', () => {
  const r = runde(2, 5), zufall = zufallAus(77);
  let sicht = JSON.parse(JSON.stringify(r.sichtFuer(1))), e = E(), gaenge = 0;
  for (let folge = 1; folge <= 2500; folge++) {
    if (folge % 9 === 1) { const w = zufall() * 7; e = E(Math.sin(w), Math.cos(w)); }
    // Hin und wieder vor einen offenen Durchgang gestellt und hinein.
    if (folge % 200 === 0) {
      const offen = DURCHGAENGE.find((d) => !d.hinaus && r.welt.durchgaenge[d.nr]!.zustand === 'offen')!;
      Object.assign(r.welt.menschen[0]!, neueLauffigur(offen.a));
      gaenge += r.handeln(1, { art: 'tun' }) ? 1 : 0;
      sicht = JSON.parse(JSON.stringify(r.sichtFuer(1)));
    }
    const eingabe = { ...e, springen: zufall() < 0.4 };
    // Das Gerät rechnet aus der letzten Sicht den nächsten Takt voraus, bevor der Server davon weiß.
    const voraus = menschSchritt(sicht.ich.figur, eingabe, DT).figur;
    r.handeln(1, { art: 'laufen', ...eingabe, folge });
    r.schritt();
    sicht = JSON.parse(JSON.stringify(r.sichtFuer(1)));
    assert.equal(sicht.ich.ack, folge);
    assert.deepEqual(sicht.ich.figur, voraus, `Takt ${folge}`);
  }
  assert.ok(gaenge >= 10);
});

test('Eingabepuffer: Aussetzer laufen kurz weiter und werden verrechnet, schneller senden bringt nichts', () => {
  const p = new Eingabepuffer();
  p.lege(E(1), 1);
  assert.equal(p.naechste().x, 1);
  assert.deepEqual([p.naechste().x, p.naechste().x, p.naechste().x, p.naechste().x], [1, 1, 1, 0], 'höchstens drei Takte auf Verdacht');
  for (const f of [2, 3, 4]) p.lege(E(1), f);
  assert.equal(p.ack, 4, 'die drei Nachzügler sind schon gelaufen');
  p.lege(E(0, 1), 5);
  assert.deepEqual(p.naechste(), E(0, 1));
  assert.equal(p.ack, 5);
  p.lege(E(1), 5);
  assert.equal(p.naechste().x, 0, 'doppelte Nummer zählt nicht');

  const q = new Eingabepuffer();
  for (let f = 1; f <= 40; f++) q.lege(E(1, 0, f === 3), f);
  let gelaufen = 0, sprung = 0;
  for (let i = 0; i < 20; i++) { const e = q.naechste(); gelaufen += e.x; sprung += e.springen ? 1 : 0; }
  assert.ok(gelaufen <= 9, `${gelaufen} Schritte aus dem Stau`);
  assert.equal(sprung, 1, 'der Sprung aus der verworfenen Nachricht kommt nach');
  q.leeren();
  assert.equal(q.ack, 0);
  q.lege(E(1), 1);
  assert.equal(q.naechste().x, 1);

  const bot = new Eingabepuffer();
  bot.lege(E(0, 1));
  for (let i = 0; i < 10; i++) assert.equal(bot.naechste().z, 1, 'ohne Nummer gilt es weiter');
});

test('lauffigurVon nimmt keine Felder der Welt mit und teilt nichts mit dem Original', () => {
  const r = runde();
  const k = lauffigurVon(r.welt.menschen[0]!);
  assert.deepEqual(Object.keys(k).sort(), Object.keys(neueLauffigur(FREI)).sort());
});

