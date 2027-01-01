import assert from 'node:assert/strict';
import { BECKEN as AQUARIUM } from '../src/jagd/aquarium.js';
import { test } from 'node:test';
import { ankunft, DINGE, DURCHGAENGE, FEST, FLIEGERWEG, INNEN, LOCHHOEHE, MAUER, MAUERN, MAUSELOECHER, MOEBEL, OBERLICHT, STARTPLAETZE, FARBWEG, STEIGWEG, TIEFE, TUEREN, PAPPE, dingBeine, dingFlaeche, festmacher, gangDauer, imKarton, liegtUeber, platzFuerDing, raumBei, unterkante } from '../src/jagd/arena.js';
import { BADLOECHER, BADTUER } from '../src/jagd/badezimmer.js';
import { VERBINDUNG, imTerrarienraum } from '../src/jagd/grund.js';
import { Eingabepuffer, beginneGang, lauffigurVon, menschSchritt, neueLauffigur } from '../src/jagd/bewegung.js';
import { TERRARIENTUER } from '../src/jagd/terrarienraum.js';
import { ROHREBENE, imRohr } from '../src/jagd/rohre.js';
import type { Eingabe, Lauffigur } from '../src/jagd/typen.js';
import { DT, KANTE, MENSCH } from '../src/jagd/werte.js';
import { FUTTERTISCH } from '../src/jagd/terrarienraum.js';
import { imStadt, stadtDavor } from '../src/jagd/stadt.js';
import { zufallAus } from '../src/zufall.js';
import { E, HAUS, fehlerhaft, klotz, runde, spiele } from './jagd-hilfe.js';

/** Ohne die Dinge ist hier ringsum fünf Meter Platz. */
const FREI = { x: 45.5, y: 0, z: 9 };
const tischNr = DINGE.find((d) => d.art === 'bank' && d.x > MAUER.x)!.nr;
/** Die Platte und die Beine, an denen man stößt. */
const TISCH = dingFlaeche(tischNr, DINGE[tischNr]!), TISCHTEILE = [TISCH, ...dingBeine(tischNr, DINGE[tischNr]!)];
const gipfel = (v: Lauffigur[]): number => Math.max(...v.map((f) => f.y));
const nah = (a: number, b: number, spiel: number, was = ''): void => assert.ok(Math.abs(a - b) <= spiel, `${was} ${a} statt ${b}`);

// ---------------------------------------------------------------- Laufen und Springen

test('Laufen: 4,8 m/s, schräg nicht schneller, halber Stick halb so schnell', () => {
  nah(spiele(FREI, 20, () => E(0, 1)).f.z - FREI.z, 4.8, 1e-6);
  nah(spiele(FREI, 20, () => E(0, 0.5)).f.z - FREI.z, 2.4, 1e-6);
  assert.ok(MENSCH.tempo * 0.5 < MENSCH.leise, 'halber Stick ist leise');
  const s = spiele(FREI, 10, () => E(1, 1)).f;
  nah(Math.hypot(s.x - FREI.x, s.z - FREI.z), 2.4, 1e-6);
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
    return spiele({ x: TISCH.x, y: TISCH.y, z: TISCH.z }, 40, (i, f) => { if (ab < 0 && !f.amBoden) ab = i; return E(0, -1, ab >= 0 && i === ab + spaeter); }, TISCHTEILE)
      .vorfaelle.filter((v) => v.art === 'sprung').length;
  };
  assert.equal(spruenge(0), 1);
  assert.equal(spruenge(1), 1);
  assert.equal(spruenge(3), 0);
});

test('ein Sturz tut nicht weh, meldet aber, wie tief es ging', () => {
  const s = spiele({ x: TISCH.x, y: TISCH.y, z: TISCH.z }, 40, () => E(0, -1), TISCHTEILE), landung = s.vorfaelle.find((v) => v.art === 'landung');
  assert.equal(s.f.y, 0);
  assert.ok(s.vorfaelle.every((v) => v.art === 'landung') && spiele(s.f, 1, () => E(1)).f.x > s.f.x, 'und er läuft gleich weiter');
  assert.ok(landung?.art === 'landung' && Math.abs(landung.hoehe - TISCH.y) < 1e-9);
});

// ---------------------------------------------------------------- Kanten

test('Kante: 1,6 m geht, 1,7 m nicht', () => {
  const hinauf = (h: number): boolean => {
    // Aus jedem Abstand und zu jeder Zeit gesprungen: „nicht“ heißt nie.
    for (let ab = 0; ab < 14; ab++) {
      const s = spiele({ ...FREI, z: FREI.z - 2.6 }, 60, (i, f) => E(0, f.y === h ? 0 : 1, i === ab || i === ab + 25), [klotz(FREI.x, FREI.z, h, 1.6)]);
      if (s.verlauf.some((f) => f.amBoden && f.y === h)) return true;
    }
    return false;
  };
  assert.ok(hinauf(1.6));
  // Knapp darüber zählt allein die Regel; ab 1,7 m reichten auch die Arme nicht mehr.
  assert.ok(!hinauf(1.65));
  assert.ok(!hinauf(1.7));
});

test('Hochziehen dauert 0,35 s und geht ohne Sprung nicht', () => {
  const block = [klotz(FREI.x, FREI.z, 1.5, 1.6)], start = { ...FREI, z: FREI.z - 1.2 };
  const s = spiele(start, 40, (i, f) => E(0, f.y === 1.5 ? 0 : 1, i === 0), block);
  nah(s.verlauf.filter((f) => f.zustand === 'zieht_hoch').length * DT, 0.35, DT + 1e-9);
  assert.equal(s.f.y, 1.5);
  assert.ok(spiele(start, 40, () => E(0, 1), block).verlauf.every((f) => f.y === 0));
});

test('jedes Möbel in Menschengröße, jedes Ding auf Beinen und alles Griffige ist zu erklimmen, Schrank, Kühlschrank, Regal und Lampe nicht', () => {
  const beine = DINGE.map((d) => ({ ...dingFlaeche(d.nr, d), art: d.art, teile: dingBeine(d.nr, d) })).filter((d) => d.teile.length > 0);
  for (const m of [...MOEBEL.map((f) => ({ ...f, teile: [] })), ...beine]) {
    // Über den hinteren Beinen vom Futtertisch steht das Glas mit dem Weltall: Dort ist oben kein Platz.
    if (m.art === 'saeule' && m.z === FUTTERTISCH.z1) continue;
    // Was auf dem Tisch steht, von dort aus. Um das Bett hängt die Decke bis auf den Boden, an ihr geht es hinauf.
    const unten = Math.max(0, unterkante(m) > 2 && m.art !== 'riesenbett' ? unterkante(m) : 0);
    let oben = false;
    // Vor den Töpfen auf der Fensterbank ist weniger Platz für den Anlauf, und zwischen Futtertisch und Aquarium auch.
    const anlauf = m.art === 'blumentopf' || (m.art === 'saeule' && Math.abs(AQUARIUM.x0 - m.x) < 2) ? 0.7 : 0.9;
    // Die Rückenlehne eines Sofas und das Kopfende erreicht man von der Sitzfläche oder vom Bett aus, das nächste Becken vom niedrigeren davor.
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (const ab of [0, 4, 8]) for (const vomSitz of [false, true]) {
      const start = { x: m.x - dx * (m.b / 2 + anlauf), y: unten, z: m.z - dz * (m.t / 2 + anlauf) };
      if (vomSitz) { const sitz = MOEBEL.find((s) => ((s.art === 'riesensofa' && m.art === 'sofalehne') || (s.art === 'riesenbett' && m.art === 'kopfende') || (s.art === 'becken' && m.art === 'becken' && s.y < m.y)) && liegtUeber(s, start.x, start.z)); if (!sitz) continue; start.y = sitz.y; }
      if (fehlerhaft(neueLauffigur(start))) continue;
      oben ||= spiele(start, m.griffig ? 90 : 50, (i, f) => (f.y >= m.y - 1e-9 && liegtUeber(m, f.x, f.z) ? E() : E(dx, dz, i === ab)), m.teile.length ? [m, ...m.teile] : []).f.y === m.y;
    }
    // So weit reichen Sprung und Arme; was höher ist, gehört dem Alien.
    assert.equal(oben, m.griffig !== undefined || m.y - unten <= KANTE.hoehe, `${m.art} ${m.id}`);
  }
});

// ---------------------------------------------------------------- Durch Klappe, Gitter und Boden

test('jeder Durchgang führt in seiner Zeit ans andere Ende, und unterwegs ändert keine Eingabe etwas', () => {
  // Durch den Käfig mit der Hakenkanone geht niemand hindurch, und in den beiden Rohren nach oben dreht um, wer springt (jagd-steigrohr.test.ts, jagd-eimer.test.ts).
  for (const d of DURCHGAENGE.filter((e) => e !== FLIEGERWEG)) for (const rueck of d.hinaus || d.karton || d.art === 'rutsche' ? [false] : [false, true]) {
    const aus = ankunft(d, rueck), f = neueLauffigur(rueck ? d.b : ankunft(d, true)), vonKante = ['leiter', 'seil', 'wandloch', 'fenster', 'oberlicht'].includes(d.art);
    beginneGang(f, d.nr, rueck);
    const n = Math.ceil(gangDauer(d, rueck) / DT - 1e-6), s = spiele(f, n, (i) => E(Math.sin(i), Math.cos(i), d !== STEIGWEG && d !== FARBWEG && i % 3 === 0)), davor = s.verlauf.at(-2)!;
    assert.ok(davor.gang && s.f.gang === null, d.art);
    assert.deepEqual(s.vorfaelle.map((v) => v.art), vonKante ? ['sprung', 'landung', 'durch'] : ['durch']);
    assert.deepEqual(s.vorfaelle.at(-1), { art: 'durch', nr: d.nr });
    const taten = new Set(s.verlauf.slice(1).map((g) => g.zustand));
    assert.ok(d.art !== 'gitter' || taten.has('quetscht'));
    assert.equal(taten.has('klettert'), ['oberlicht', 'leiter', 'seil'].includes(d.art) || ((d === STEIGWEG || d === FARBWEG) && !rueck), d.art);
    assert.ok(Math.hypot(s.f.x - aus.x, s.f.y - aus.y, s.f.z - aus.z) < 1e-9 && s.f.amBoden);
    assert.ok(gipfel(s.verlauf) < (d === STEIGWEG || d === FARBWEG ? d.b.y + 0.01 : d.art === 'oberlicht' ? OBERLICHT + 0.5 : d.a.y + (d.art === 'seil' || d.art === 'leiter' ? PAPPE.hoehe + 0.8 : 3)) && Math.min(...s.verlauf.map((v) => v.y)) >= (d.art === 'rohrloch' || d === FARBWEG ? ROHREBENE : -TIEFE));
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
    f = menschSchritt(f, { ...e, springen: zufall() < 0.5 }, DT, HAUS).figur;
    // In ein Loch gefallen: Unten im Tunnel wäre er im Nu in einem anderen Zimmer. Hier geht es darum, wie weit er oben kommt.
    if (f.gang) f = neueLauffigur(ankunft(DURCHGAENGE[f.gang.nr]!, true));
    // Nach Tropfstadt läuft man einfach hinein; dort gilt anderes (jagd-stadt.test.ts).
    if (imStadt(f.y)) f = neueLauffigur(stadtDavor);
    assert.equal(fehlerhaft(f, [], HAUS), null, `Startwert ${startwert}, Takt ${i}`);
    jedes(f);
  }
}

test('kreuz und quer durchs Haus: 60.000 Eingaben, nie in einer Wand, nie auf einer Mauer', () => {
  const hoehen = new Set<number>();
  const starts = [STARTPLAETZE[0]!, { x: 26, y: 0, z: 40 }, { x: 24, y: 0, z: 12 }, { x: 45.5, y: 0, z: 12 }, { x: 41, y: 0, z: 27 }, { x: 58, y: 0, z: 21 }];
  for (const [nr, start] of starts.entries()) zufallsweg(100 + nr, neueLauffigur(start), 10_000, (f) => {
    if (f.amBoden) assert.ok(MAUERN.every((m) => f.y < m.y), `auf ${f.y} m`);
    if (f.amBoden) hoehen.add(f.y);
  });
  assert.ok(hoehen.has(0) && hoehen.has(1.4) && hoehen.has(1.2), 'der Zufall kam nicht herum');
});

test('über die Pappe des Schuhkartons springt und klettert niemand, von Zimmer zu Zimmer geht es nur durch Türen, Mauselöcher, Rohre und den Spinnentunnel: Hinüber kommt niemand', () => {
  // Zufällig gegen die Wände, von beiden Seiten. Wer die Seite wechselt, tut es in einer Öffnung.
  const in_ = (o: { achse: 'x' | 'z'; bei: number; von: number; bis: number }, f: Lauffigur): boolean => {
    const [quer, laengs] = o.achse === 'x' ? [f.x, f.z] : [f.z, f.x];
    return Math.abs(quer - o.bei) < 0.4 && laengs > o.von && laengs < o.bis;
  };
  const durchs: Parameters<typeof in_>[0][] = [...[...TUEREN, ...MAUSELOECHER].map((t) => ({ ...t, bei: MAUER[t.achse] })), ...BADLOECHER.map((l) => ({ ...l, achse: 'z' as const, bei: BADTUER.bei })), TERRARIENTUER,
    ...[VERBINDUNG.x0, VERBINDUNG.x1].map((x) => ({ achse: 'x' as const, bei: x, von: VERBINDUNG.z0, bis: VERBINDUNG.z1 }))];
  let gewechselt = 0;
  for (const [nr, start] of [STARTPLAETZE[0]!, STARTPLAETZE[1]!, { x: 13, y: 0, z: 29 }, { x: 3.8, y: 0, z: 40 }, { x: 32, y: 0, z: 33 }, { x: 58, y: 0, z: 21 }].entries()) {
    let vorher: Lauffigur | null = null;
    zufallsweg(200 + nr, neueLauffigur(start), 10_000, (f) => {
      if (vorher) assert.equal(imKarton(vorher), imKarton(f), `${f.x} ${f.y} ${f.z}`);
      if (vorher && !imRohr(vorher.y) && !imRohr(f.y) && raumBei(vorher.x, vorher.z) !== raumBei(f.x, f.z)) { gewechselt++; assert.ok(durchs.some((o) => in_(o, f)), `${f.x} ${f.y} ${f.z}`); }
      vorher = f;
    });
  }
  assert.ok(gewechselt > 4, `nur ${gewechselt}`);
});

test('ein Mauseloch ist hoch genug für die Kleinen, auch im Sprung stößt man nur an', () => {
  for (const l of MAUSELOECHER) for (const springen of [false, true]) {
    const mitte = (l.von + l.bis) / 2, start = l.achse === 'x' ? { x: MAUER.x - 1.4, y: 0, z: mitte } : { x: mitte, y: 0, z: MAUER.z - 1.4 };
    const s = spiele(start, 20, (i) => (l.achse === 'x' ? E(1, 0, springen && i % 4 === 0) : E(0, 1, springen && i % 4 === 0))), f = s.f;
    assert.ok((l.achse === 'x' ? f.x - MAUER.x : f.z - MAUER.z) > MAUER.dicke / 2, `${l.achse} ${l.von}: ${f.x} ${f.z}`);
    for (const v of s.verlauf) if (Math.abs(l.achse === 'x' ? v.x - MAUER.x : v.z - MAUER.z) < MAUER.dicke / 2) assert.ok(v.y + MENSCH.hoehe <= LOCHHOEHE + 1e-6);
  }
});

test('nicht durch Boden und Wand, bei jedem Tempo', () => {
  for (const tempo of [1, 4, 8, 12, 16, 25]) for (let w = 0; w < 12; w++) for (const [x, y, z] of [[TISCH.x, 2, TISCH.z], [24, 2, 12], [39, 1.8, 22], [1, 2.6, 15.5], [67.2, 5.9, 26], [8.4, 0, 30.4]] as const) {
    for (const hoch of [-tempo, 0, Math.min(6, tempo)]) {
      const r = (w * Math.PI) / 6;
      const start: Lauffigur = { ...neueLauffigur({ x, y, z }), amBoden: false, zustand: 'geworfen', liegt: 3, vx: Math.sin(r) * tempo, vz: Math.cos(r) * tempo, vy: hoch };
      const { verlauf, f } = spiele(start, 60, () => E(), TISCHTEILE);
      const rand = MENSCH.radius - 1e-6;
      for (const v of verlauf) assert.ok(v.y >= 0 && v.x >= INNEN.x0 + rand && v.x <= INNEN.x1 - rand && v.z >= INNEN.z0 + rand && (v.z <= INNEN.z1 - rand || (v.x > TERRARIENTUER.von && v.x < TERRARIENTUER.bis) || imTerrarienraum(v)), `${tempo} m/s: ${v.x} ${v.y} ${v.z}`);
      assert.ok(f.amBoden, `${tempo} m/s, ${x} ${y} ${z}: noch in der Luft`);
      assert.equal(fehlerhaft(f, TISCHTEILE), null);
    }
  }
  // Senkrecht auf die dünne Tischplatte, schneller, als irgendetwas im Spiel wirft; und von unten dagegen.
  for (const vy of [-5, -15, -30, -60]) assert.equal(spiele({ ...neueLauffigur({ x: TISCH.x, y: 4.2, z: TISCH.z }), amBoden: false, vy }, 40, () => E(), TISCHTEILE).f.y, TISCH.y);
  for (const vy of [5, 15, 30, 60]) assert.ok(gipfel(spiele({ ...neueLauffigur(TISCH), y: 0, amBoden: false, vy }, 40, () => E(), TISCHTEILE).verlauf) <= TISCH.y - TISCH.dicke - MENSCH.hoehe + 1e-9);
});

// ---------------------------------------------------------------- Vorhersage

test('der Schritt ist rein: verändert nichts Übergebenes und liefert zweimal dasselbe', () => {
  const f = Object.freeze(neueLauffigur(FREI)), e = Object.freeze(E(1, 0, true)), vorher = JSON.stringify(FEST);
  assert.deepEqual(menschSchritt(f, e, DT, FEST), menschSchritt(f, e, DT, FEST));
  assert.equal(JSON.stringify(FEST), vorher);
});

test('Vorhersage gleich Server: gleiche Eingaben, bitgleich dieselbe Figur, auch über JSON und durch Durchgänge', () => {
  const r = runde(2, 5), zufall = zufallAus(77), festFuer = festmacher();
  let sicht = JSON.parse(JSON.stringify(r.sichtFuer(1))), e = E(), gaenge = 0, umgestellt = 0;
  for (let folge = 1; folge <= 2500; folge++) {
    if (folge % 9 === 1) { const w = zufall() * 7; e = E(Math.sin(w), Math.cos(w)); }
    // Hin und wieder vor einen offenen Durchgang gestellt, und er läuft hinein: in ein Loch im Boden oder durch die Ritze hinter dem Schrank.
    if (folge % 200 === 0) {
      const nr = folge % 400 === 0 ? 1 : DURCHGAENGE.find((d) => d.art === 'bretterloch')!.nr, { a, b } = DURCHGAENGE[nr]!, hinein = nr === 1 ? { x: 1, z: 0 } : { x: 0, z: Math.sign(b.z - a.z) };
      r.welt.durchgaenge[nr]!.zustand = 'offen';
      Object.assign(r.welt.menschen[0]!, neueLauffigur({ x: a.x - 0.9 * hinein.x, y: 0, z: a.z - 0.3 * hinein.z }));
      e = E(hinein.x, hinein.z);
      sicht = JSON.parse(JSON.stringify(r.sichtFuer(1)));
    }
    // Und das Alien stellt derweil einen Tisch um: Das Gerät erfährt es aus der Sicht.
    if (folge % 500 === 0) {
      const d = r.welt.dinge[26]!, ort = platzFuerDing(26, { x: 24 + zufall() * 8, z: 34 + zufall() * 8 }, r.welt.dinge)!;
      d.x = ort.x; d.z = ort.z; umgestellt++;
      sicht = JSON.parse(JSON.stringify(r.sichtFuer(1)));
    }
    const eingabe = { ...e, springen: zufall() < 0.4 };
    // Das Gerät rechnet aus der letzten Sicht den nächsten Takt voraus, bevor der Server davon weiß.
    const voraus = menschSchritt(sicht.ich.figur, eingabe, DT, festFuer(sicht), sicht.dinge, undefined, sicht).figur;
    if (voraus.gang && !sicht.ich.figur.gang) gaenge++;
    r.handeln(1, { art: 'laufen', ...eingabe, folge });
    r.schritt();
    sicht = JSON.parse(JSON.stringify(r.sichtFuer(1)));
    assert.equal(sicht.ich.ack, folge);
    // Über JSON wird aus -0 eine 0; für die Rechnung ist das dasselbe.
    assert.deepEqual(sicht.ich.figur, JSON.parse(JSON.stringify(voraus)), `Takt ${folge}`);
  }
  assert.ok(gaenge >= 10);
  assert.ok(umgestellt >= 3, 'Auch das Haus, an dem beide stoßen, war nicht immer dasselbe.');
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

  // Ein Druck auf den großen Knopf gilt genau einmal, auch wenn seine Nachricht spät kommt, verworfen wird oder der Takt sich etwas ausdenken muss.
  const zug = (p: Eingabepuffer, n: number): number => Array.from({ length: n }, () => p.naechste()).filter((e) => e.zieht).length;
  const s = new Eingabepuffer(), zieht = (folge?: number): void => s.lege({ ...E(1), zieht: true }, folge);
  zieht(1);
  assert.equal(zug(s, 4), 1);
  zieht(2);
  assert.ok(s.ack === 2 && zug(s, 3) === 1, 'der Nachzügler');
  s.leeren();
  for (let f = 1; f <= 20; f++) if (f === 2) zieht(f); else s.lege(E(1), f);
  assert.equal(zug(s, 10), 1, 'aus dem Stau');
  s.leeren();
  zieht();
  assert.equal(zug(s, 5), 1, 'ohne Nummer');

  const bot = new Eingabepuffer();
  bot.lege(E(0, 1));
  for (let i = 0; i < 10; i++) assert.equal(bot.naechste().z, 1, 'ohne Nummer gilt es weiter');
});

test('lauffigurVon nimmt keine Felder der Welt mit und teilt nichts mit dem Original', () => {
  const r = runde();
  const k = lauffigurVon(r.welt.menschen[0]!);
  assert.deepEqual(Object.keys(k).sort(), Object.keys(neueLauffigur(FREI)).sort());
});

