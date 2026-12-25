import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GLEIS_LAENGE, INNEN, KLETTERSTELLEN, LOKMASS, RAND, STARTPLAETZE, gleisOrt, grundriss, istFrei, passt, richtungVon, zugFlaechen } from '../src/jagd/arena.js';
import { Eingabepuffer, lauffigurVon, menschSchritt, neueLauffigur, umfeldFuer } from '../src/jagd/bewegung.js';
import { zugSchritt } from '../src/jagd/nachschub/zug.js';
import type { Eingabe, Flaeche, Lauffigur, Zug } from '../src/jagd/typen.js';
import { DT, KANTE, KLETTERN, MENSCH, ZUG } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, klotz, runde, spiele, umfeld } from './jagd-hilfe.js';

const FREI = { x: 12, y: 0, z: 10.8 };
const gipfel = (v: Lauffigur[]): number => Math.max(...v.map((f) => f.y));
const nah = (a: number, b: number, spiel: number, was = ''): void => assert.ok(Math.abs(a - b) <= spiel, `${was} ${a} statt ${b}`);

// ---------------------------------------------------------------- Laufen und Springen

test('Laufen: 4,2 m/s, mit großem Teil 3,4, schräg nicht schneller', () => {
  nah(spiele({ x: 9.9, y: 0, z: 11.5 }, 20, () => E(1)).f.x - 9.9, 4.2, 1e-6);
  nah(spiele({ ...neueLauffigur({ x: 9.9, y: 0, z: 11.5 }), haende: 'brett' }, 20, () => E(1)).f.x - 9.9, 3.4, 1e-6);
  const s = spiele({ x: 5.5, y: 0, z: 9.4 }, 10, () => E(1, 1)).f;
  nah(Math.hypot(s.x - 5.5, s.z - 9.4), 2.1, 1e-6);
});

test('Sprunghöhe: 1,1 m, mit Ballon 1,8 m, und mit Ballon sinkt man höchstens mit 3 m/s', () => {
  const s = spiele(FREI, 30, (i) => E(0, 0, i === 0));
  nah(gipfel(s.verlauf), 1.1, 0.03, 'Sprung');
  assert.deepEqual(s.vorfaelle.map((v) => v.art), ['sprung', 'landung']);
  assert.equal(s.f.y, 0);
  const b = spiele({ ...neueLauffigur(FREI), haende: 'ballon' }, 40, (i) => E(0, 0, i === 0));
  nah(gipfel(b.verlauf), 1.8, 0.04, 'Ballon');
  assert.ok(b.verlauf.every((f) => f.vy >= -3 - 1e-9));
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
    return spiele({ x: 13.9, y: 2.5, z: 7 }, 30, (i, f) => { if (ab < 0 && !f.amBoden) ab = i; return E(1, 0, ab >= 0 && i === ab + spaeter); })
      .vorfaelle.filter((v) => v.art === 'sprung').length;
  };
  assert.equal(spruenge(0), 1);
  assert.equal(spruenge(1), 1);
  assert.equal(spruenge(3), 0);
});

test('Fall: von E1 tut nichts weh, von E2 auf den Boden macht 0,8 s benommen, mit Ballon nie', () => {
  const e1 = spiele({ x: 13.9, y: 2.5, z: 7 }, 40, (i) => E(i < 8 ? 1 : 0));
  assert.equal(e1.f.y, 0);
  assert.equal(e1.f.benommen, 0);
  // Quer über den hinteren Steg hinaus geht es nur mit Anlauf; hier zählt allein die Fallhöhe.
  const oben: Lauffigur = { ...neueLauffigur({ x: 10.5, y: 5, z: 10.8 }), amBoden: false, zustand: 'faellt' };
  const e2 = spiele(oben, 60, () => E(1));
  const benommen = e2.verlauf.filter((f) => f.zustand === 'benommen');
  nah(benommen.length * DT, 0.8, DT + 1e-9, 'benommen');
  assert.equal(new Set(benommen.map((f) => f.x)).size, 1, 'benommen läuft man nicht');
  assert.ok(e2.f.x > benommen[0]!.x, 'danach schon');
  assert.ok(spiele({ ...oben, haende: 'ballon' }, 60, () => E()).verlauf.every((f) => f.benommen === 0));
});

// ---------------------------------------------------------------- Kanten

test('Kante: 1,6 m geht, 1,7 m nicht; mit Ballon 2,3 m und nicht 2,4 m', () => {
  const hinauf = (h: number, haende: Lauffigur['haende'] = null): boolean => {
    const u = umfeld([klotz(13, 10.8, h, 1.6)]);
    // Aus jedem Abstand und zu jeder Zeit gesprungen: „nicht“ heißt nie.
    for (let ab = 0; ab < 14; ab++) {
      const s = spiele({ ...neueLauffigur({ x: 10.4, y: 0, z: 10.8 }), haende }, 60, (i, f) => E(f.y === h ? 0 : 1, 0, i === ab || i === ab + 25), u);
      if (s.verlauf.some((f) => f.amBoden && f.y === h)) return true;
    }
    return false;
  };
  assert.ok(hinauf(1.6));
  // Knapp darüber zählt allein die Regel; ab 1,7 m reichten auch die Arme nicht mehr.
  assert.ok(!hinauf(1.65));
  assert.ok(!hinauf(1.7));
  assert.ok(hinauf(2.3, 'ballon'));
  assert.ok(!hinauf(2.35, 'ballon'));
  assert.ok(!hinauf(2.4, 'ballon'));
  assert.ok(!hinauf(1.7, 'brett'));
});

test('Hochziehen dauert 0,35 s, geht ohne Sprung nicht und bricht ab, wenn die Kante verschwindet', () => {
  const u = umfeld([klotz(13, 10.8, 1.5, 1.6)]);
  const s = spiele({ x: 11.8, y: 0, z: 10.8 }, 40, (i, f) => E(f.y === 1.5 ? 0 : 1, 0, i === 0), u);
  nah(s.verlauf.filter((f) => f.zustand === 'zieht_hoch').length * DT, 0.35, DT + 1e-9);
  assert.equal(s.f.y, 1.5);
  assert.ok(spiele({ x: 11.8, y: 0, z: 10.8 }, 40, () => E(1), u).verlauf.every((f) => f.y === 0));
  let weg = false;
  let f = neueLauffigur({ x: 11.8, y: 0, z: 10.8 });
  for (let i = 0; i < 40; i++) {
    if (f.hochzug) weg = true;
    f = menschSchritt(f, E(1, 0, i === 0), weg ? umfeld() : u, DT).figur;
  }
  assert.ok(weg);
  assert.equal(f.y, 0);
});

test('vom Würfel aus kommt man auf den Steg, vom Boden nicht: Der kurze Weg nach E1 führt über Möbel', () => {
  const s = spiele({ x: 4.6, y: 1.4, z: 4.9 }, 40, (i, f) => E(f.y === 2.5 ? 0 : -1, 0, i === 3));
  assert.equal(s.f.y, 2.5);
});

// ---------------------------------------------------------------- Klettern

test('alle vier Leitern und Netze: hinauf, oben stehen, wieder hinunter', () => {
  assert.deepEqual(KLETTERSTELLEN.map((s) => s.id), ['leiter-links', 'leiter-rechts', 'netz', 'leiter-mitte']);
  for (const s of KLETTERSTELLEN) {
    const zu = richtungVon(s.viertel);
    const auf = spiele({ x: s.x - zu.x * 0.8, y: s.y0, z: s.z - zu.z * 0.8 }, 50, (_i, f) => (f.amBoden && f.y === s.y1 ? E() : E(zu.x, zu.z)));
    assert.equal(auf.f.y, s.y1, `${s.id} hinauf`);
    assert.ok(auf.f.amBoden);
    nah(auf.verlauf.filter((f) => f.klettertAn === s.id).length * DT, 2.5 / 2.8, 0.2, `${s.id} Dauer`);
    let geklettert = false;
    const ab = spiele(auf.f, 60, (_i, f) => { geklettert ||= f.klettertAn === s.id; return f.amBoden && f.y === s.y0 ? E() : E(-zu.x, -zu.z); });
    assert.equal(ab.f.y, s.y0, `${s.id} hinunter`);
    assert.ok(geklettert, `${s.id}: gefallen statt geklettert`);
    assert.equal(ab.f.benommen, 0);
  }
});

test('die Leiter greift auch von hinten, unter dem Steg hervor', () => {
  const s = spiele({ x: 2.2, y: 0, z: 6 }, 60, (_i, f) => (f.y === 2.5 && f.amBoden ? E() : E(1)));
  assert.equal(s.f.y, 2.5);
});

test('Abspringen, Schütteln und Klopfen lösen von der Leiter; volle Leitern greifen nicht', () => {
  const halb = spiele({ x: 4, y: 0, z: 6 }, 14, () => E(-1)).f;
  assert.equal(halb.klettertAn, 'leiter-links');
  assert.ok(halb.y > 0.5);
  const ab = spiele(halb, 30, (i) => E(0, 0, i === 0));
  assert.equal(ab.f.y, 0);
  assert.ok(ab.f.x > halb.x + 0.2, 'springt nach hinten weg');
  assert.ok(gipfel(ab.verlauf) <= halb.y + 1e-9, 'und gewinnt keine Höhe');
  assert.equal(spiele(halb, 1, () => E(-1), umfeld([], [], { schuettelt: true })).f.klettertAn, null);
  assert.equal(spiele({ ...halb, benommen: 0.5 }, 1, () => E(-1)).f.klettertAn, null);
  assert.ok(spiele({ x: 4, y: 0, z: 6 }, 40, () => E(-1), umfeld([], [], { voll: ['leiter-links'] })).verlauf.every((f) => f.klettertAn === null && f.y === 0));
  assert.equal(KLETTERSTELLEN[0]!.platz, 2);
});

test('mit einem Brett klettert man langsamer, am Seil gar nicht', () => {
  const seil = { ...KLETTERSTELLEN[0]!, id: 'seil', art: 'seil' as const, x: 6, z: 11 };
  const zu = (haende: Lauffigur['haende'], x: number, z: number, u = umfeld()): Lauffigur[] => spiele({ ...neueLauffigur({ x, y: 0, z }), haende }, 60, (_i, f) => (f.y >= 2.5 ? E() : E(-1)), u).verlauf;
  const zeit = (v: Lauffigur[]): number => v.filter((f) => f.klettertAn !== null).length * DT;
  nah(zeit(zu('brett', 4, 6)), 2.5 / KLETTERN.tempoGross.leiter, 0.25);
  assert.ok(zeit(zu(null, 6.8, 11, umfeld([], [seil]))) > 0);
  assert.equal(zeit(zu('brett', 6.8, 11, umfeld([], [seil]))), 0);
});

// ---------------------------------------------------------------- Was sich bewegt

const zugBei = (strecke: number, tempo: number): Zug => ({ strecke, vorher: strecke - tempo * DT, zustand: 'faehrt', bis: 0, wagen: [0, 1, 2].map(() => ({ teil: null, gehoben: false })) });

test('auf dem Zug fährt man eine ganze Runde mit, auch um die Ecken', () => {
  const tempo = 3, start = gleisOrt(0);
  let strecke = 0;
  const n = Math.round(51 / (tempo * DT));
  const s = spiele({ x: start.x, y: 0.5, z: start.z }, n, () => E(), () => { strecke += tempo * DT; return umfeld(zugFlaechen(zugBei(strecke, tempo))); });
  assert.ok(s.verlauf.every((f) => f.y === 0.5), 'heruntergefallen');
  nah(s.f.x, start.x, 0.3);
  nah(s.f.z, start.z, 0.3);
});

/** Strecke der Lokmitte an den vier Ecken des Gleises. */
const ECKEN = [10, 15.5, 35.5, 41];
/** Wo man auf der Lok steht, wenn ihre Mitte so weit gefahren ist, in Metern in Fahrtrichtung und quer dazu. */
const aufLok = (strecke: number, laengs: number, quer: number, y: number = LOKMASS.h): { x: number; y: number; z: number } => {
  const g = gleisOrt(strecke), vx = Math.sin(g.winkel), vz = Math.cos(g.winkel);
  return { x: g.x + vx * laengs + vz * quer, y, z: g.z + vz * laengs - vx * quer };
};

test('wer still auf der Lok steht, bleibt an jeder Stelle oben, auch um die Ecken, und rückt davor nur sacht zur Mitte', () => {
  for (const ecke of ECKEN) for (const laengs of [-0.6, -0.45, 0, 0.45, 0.6]) for (const quer of [-0.33, 0, 0.33]) {
    let strecke = ecke - 2, f = neueLauffigur(aufLok(strecke, laengs, quer)), auf: { x: number; z: number } | null = null;
    for (let i = 0; i < 30; i++) {
      strecke += ZUG.tempo * DT;
      const u = umfeld(zugFlaechen(zugBei(strecke - LOKMASS.abstand, ZUG.tempo))), lok = u.flaechen.at(-1)!, was = `Ecke ${ecke}, ${laengs} vor und ${quer} neben der Mitte, Takt ${i}`;
      f = menschSchritt(f, E(), u, DT).figur;
      assert.ok(f.amBoden && f.y === LOKMASS.h, `${was}: heruntergefallen`);
      assert.equal(fehlerhaft(f, u.flaechen), null, was);
      // Wer hier abspringt, nimmt nur das Tempo des Zugs mit, nicht das Einrücken.
      nah(f.vx, lok.vx!, 1e-9, was);
      nah(f.vz, lok.vz!, 1e-9, was);
      const jetzt = { x: f.x - lok.x, z: f.z - lok.z };
      if (auf) assert.ok(Math.hypot(jetzt.x - auf.x, jetzt.z - auf.z) <= 0.04, `${was}: ein Satz`);
      auf = jetzt;
    }
  }
});

test('der Bahnhof ist keine Ecke: Vorn auf der Lok bleibt man dort stehen, wo man steht', () => {
  let strecke = GLEIS_LAENGE - 2;
  const start = aufLok(strecke, 0.6, 0.3), n = 30;
  const s = spiele(start, n, () => E(), () => { strecke += ZUG.tempo * DT; return umfeld(zugFlaechen(zugBei(strecke - LOKMASS.abstand, ZUG.tempo))); });
  nah(s.f.x - start.x, n * ZUG.tempo * DT, 1e-6);
  nah(s.f.z, start.z, 1e-6);
});

test('wer sich vor der Ecke auf die Lok zieht, steht danach oben', () => {
  // 0,1 m vorher beginnt es im letzten Takt vor der Ecke, dann liegt die Lok schon im nächsten quer.
  for (const ecke of ECKEN) for (const laengs of [-0.5, 0.5]) for (const davor of [0.5, 0.1]) {
    let strecke = ecke - davor;
    const von = aufLok(strecke, laengs, 0.6, 0.3), nach = aufLok(strecke, laengs, 0.1);
    const f: Lauffigur = { ...neueLauffigur(von), amBoden: false, zustand: 'zieht_hoch', hochzug: { von, nach, rest: KANTE.dauer, dauer: KANTE.dauer, auf: 'lok' } };
    const s = spiele(f, 15, () => E(), () => { strecke += ZUG.tempo * DT; return umfeld(zugFlaechen(zugBei(strecke - LOKMASS.abstand, ZUG.tempo))); });
    assert.ok(s.f.hochzug === null && s.f.amBoden && s.f.y === LOKMASS.h, `${davor} m vor der Ecke ${ecke}, ${laengs}: ${s.f.y} m`);
  }
});

test('wer still auf dem Gleis steht, wird zur Seite geschoben statt vor dem Zug her: höchstens 2,5 m, ohne Schaden, überall', (t) => {
  const wege: number[] = [];
  for (const tempo of [0.8, 3]) for (let s = 0; s < GLEIS_LAENGE; s += 0.35) for (const quer of [-0.55, -0.3, -0.1, 0, 0.1, 0.3, 0.55]) {
    const g = gleisOrt(s), nx = Math.cos(g.winkel), nz = -Math.sin(g.winkel), start = { x: g.x + nx * quer, y: 0, z: g.z + nz * quer };
    if (!istFrei(start.x, 0, start.z)) continue;
    let f = neueLauffigur(start), strecke = s - 2.5;
    for (let i = 0; i < 6.5 / (tempo * DT); i++) {
      strecke += tempo * DT;
      const u = umfeld(zugFlaechen(zugBei(strecke, tempo)));
      f = menschSchritt(f, E(), u, DT).figur;
      assert.equal(fehlerhaft(f, u.flaechen), null, `${s} ${quer} Takt ${i}`);
      assert.ok(f.y === 0 && f.benommen === 0 && f.amBoden, 'ohne Schaden');
    }
    const weg = Math.hypot(f.x - start.x, f.z - start.z);
    assert.ok(weg <= 2.5, `bei ${s} ${quer}: ${weg} m`);
    wege.push(weg);
    // Auf freier Strecke geht es zu der Seite, auf der er schon steht.
    const frei = g.z === 9 && g.x > 5.5 && g.x < 8.5 && gleisOrt(s - 3).z === 9;
    if (frei && quer !== 0) assert.equal(Math.sign((f.x - g.x) * nx + (f.z - g.z) * nz), Math.sign(quer), `bei ${s} ${quer} zur falschen Seite`);
  }
  wege.sort((a, b) => a - b);
  t.diagnostic(`${wege.length} Fälle: Mitte ${wege[wege.length >> 1]!.toFixed(2)} m, weitester Weg ${wege.at(-1)!.toFixed(2)} m`);
  assert.ok(wege.length > 1500 && wege[wege.length >> 1]! < 0.7, `Mitte ${wege[wege.length >> 1]} aus ${wege.length}`);
});

test('wer sich zwischen Zug und Stütze drängt, wird trotzdem beiseitegeschoben, in jede Richtung gedrückt', () => {
  for (const x of [9.4, 9.6, 9.8, 10, 10.2]) for (const z of [8.35, 8.55, 8.7]) for (let w = 0; w < 16; w++) {
    if (!istFrei(x, 0, z)) continue;
    let f = neueLauffigur({ x, y: 0, z }), strecke = gleisStrecke(x) - 2.5, steckt = 0;
    for (let i = 0; i < 40; i++) {
      strecke += 3 * DT;
      const u = umfeld(zugFlaechen(zugBei(strecke, 3)));
      f = menschSchritt(f, E(Math.sin((w * Math.PI) / 8), Math.cos((w * Math.PI) / 8)), u, DT).figur;
      steckt = fehlerhaft(f, u.flaechen) ? steckt + 1 : 0;
      assert.ok(steckt <= 4, `${x} ${z}, Richtung ${w}: seit ${steckt} Takten bei ${f.x} ${f.z}`);
    }
  }
});

test('steht die nähere Seite zu, geht es zur anderen; ist beides zu, bleibt der Schritt trotzdem heil', () => {
  const wand = (z: number): Flaeche => ({ id: `wand-${z}`, x: 7, z, b: 5, t: 0.4, y: 2, dicke: 2, deckt: false });
  const lauf = (zusatz: Flaeche[]): Lauffigur => {
    let f = neueLauffigur({ x: 7, y: 0, z: 9.1 }), strecke = gleisStrecke(7) - 2.5;
    for (let i = 0; i < 45; i++) { strecke += 3 * DT; f = menschSchritt(f, E(), umfeld([...zugFlaechen(zugBei(strecke, 3)), ...zusatz]), DT).figur; assert.equal(fehlerhaft(f), null); }
    return f;
  };
  assert.ok(lauf([]).z > 9.6);
  assert.ok(lauf([wand(9.8)]).z < 8.4, 'nicht zur anderen Seite');
  lauf([wand(9.8), wand(8.2)]);
});
/** So weit ist es auf dem Gleis bis zur Stelle x der vorderen Geraden, links vom Bahnhof. */
const gleisStrecke = (x: number): number => GLEIS_LAENGE - (gleisOrt(0).x - x);

test('steht man auf dem Gleis, schiebt der Zug einen heraus, ohne durch die Wand oder den Boden zu drücken', () => {
  for (let x = 2; x <= 22; x += 0.7) for (const z of [3.5, 9]) for (const versatz of [0, 0.1, -0.2]) {
    let strecke = 0;
    const s = spiele({ x, y: 0, z: z + versatz }, 380, () => E(), () => { strecke += 3 * DT; return umfeld(zugFlaechen(zugBei(strecke, 3))); });
    for (const f of s.verlauf) assert.equal(fehlerhaft(f), null);
  }
});

test('Rampe hinauf und hinunter, Sprungfeder wirft hoch und lässt die hohe Kante greifen', () => {
  const rampe: Flaeche = { id: 'rampe', x: 7.7, z: 6.6, b: 3.6, t: 1.1, y: 0, dicke: 0.1, deckt: false, schraege: { achse: 'x', y1: 2.5 } };
  const auf = spiele({ x: 5.6, y: 0, z: 6.6 }, 40, (_i, f) => E(f.x < 10 ? 1 : 0), umfeld([rampe]));
  assert.equal(auf.f.y, 2.5);
  assert.ok(auf.vorfaelle.length === 0, 'ohne abzuheben');
  assert.equal(spiele(auf.f, 60, (_i, f) => E(f.x > 5.6 ? -1 : 0), umfeld([rampe])).f.y, 0);
  const feder: Flaeche = { id: 'feder', x: 12, z: 10.8, b: 0.9, t: 0.9, y: 0.2, dicke: 0.2, deckt: false, feder: 3.2, bauwerk: 5 };
  const s = spiele({ x: 12, y: 1, z: 10.8 }, 25, () => E(), umfeld([feder]));
  nah(gipfel(s.verlauf), 3.4, 0.06);
  assert.ok(s.vorfaelle.some((v) => v.art === 'benutzt' && v.bauwerk === 5));
  // 3,4 m hoch ist weit mehr als 1,6 m; geworfen wird man bis dahin.
  const hoch = spiele({ x: 12, y: 0.2, z: 10.8 }, 60, (_i, f) => E(f.amBoden && f.y === 3.3 ? 0 : 1), umfeld([feder, klotz(13.4, 10.8, 3.3, 1.4)]));
  assert.equal(hoch.f.y, 3.3);
});

// ---------------------------------------------------------------- Wohin man NICHT kommt

/** Zufällige, aber zielstrebige Eingaben: eine Richtung länger halten, oft springen, auch gegen Wände. */
function zufallsweg(startwert: number, start: Lauffigur, n: number, jedes: (f: Lauffigur) => boolean): void {
  const zufall = zufallAus(startwert);
  let e: Eingabe = E(), rest = 0, f = start;
  const u = umfeld();
  for (let i = 0; i < n; i++) {
    if (rest-- <= 0) {
      const w = Math.floor(zufall() * 16) * (Math.PI / 8);
      e = E(Math.sin(w), Math.cos(w));
      rest = 2 + Math.floor(zufall() * 25);
    }
    f = menschSchritt(f, { ...e, springen: zufall() < 0.5 }, u, DT).figur;
    assert.equal(fehlerhaft(f), null, `Startwert ${startwert}, Takt ${i}`);
    if (!jedes(f)) f = start;
  }
}

test('von E0 ohne Möbel und Leiter nie auf E1: 10.000 zufällige Eingaben', () => {
  let hoechste = 0;
  zufallsweg(1, neueLauffigur(FREI), 10_000, (f) => {
    // Wer an eine Leiter gerät oder auf einem Möbel steht, fängt von vorn an; das sind die erlaubten Wege.
    // absprungY statt amBoden: Ein Möbel lässt sich auch streifen und im selben Takt wieder verlassen.
    if (f.klettertAn !== null || f.absprungY > 0) { assert.ok(f.y < 2.5, 'ohne Umweg auf E1'); return false; }
    if (f.hochzug) { assert.ok(f.hochzug.nach.y < 2.5, 'greift vom Boden aus die Kante von E1'); return true; }
    hoechste = Math.max(hoechste, f.y);
    return true;
  });
  assert.ok(hoechste <= 1.15, `${hoechste}`);
});

test('gezielt gegen jede Kante von E1 gesprungen: vom Boden aus reicht es nie', () => {
  for (let w = 0; w < 16; w++) for (const [x, z] of [[8.6, 6.6], [15.4, 6.6], [12, 9.6], [6, 3.3], [18, 3.3], [3.6, 7.6], [20.4, 7.6]] as const) {
    const s = spiele({ x, y: 0, z }, 60, (i) => E(Math.sin((w * Math.PI) / 8), Math.cos((w * Math.PI) / 8), i % 4 === 0));
    for (const f of s.verlauf) {
      // Ab hier hilft ein Möbel oder eine Leiter, und das ist erlaubt.
      if (f.klettertAn !== null || (f.amBoden && f.y > 0)) break;
      assert.ok((f.hochzug?.nach.y ?? f.y) < 2.5, `${x} ${z} Richtung ${w}: ${f.y}`);
    }
  }
});

test('von E2 ohne Bauwerk nie auf den Rand: 10.000 zufällige Eingaben von jeder Insel', () => {
  for (const [nr, start] of [{ x: 12, y: 5, z: 1.1 }, { x: 2.5, y: 5, z: 1.5 }, { x: 21.5, y: 5, z: 1.5 }].entries()) {
    zufallsweg(20 + nr, neueLauffigur(start), 10_000, (f) => { assert.ok(f.y < RAND.y - 0.5, `auf ${f.y} m`); return f.y >= 5; });
  }
});

test('auch mit Ballon nicht vom Boden auf E1 und nicht von E2 auf den Rand', () => {
  zufallsweg(31, { ...neueLauffigur({ x: 12, y: 5, z: 1.1 }), haende: 'ballon' }, 10_000, (f) => { assert.ok(f.y < RAND.y, `auf ${f.y} m`); return f.y >= 5; });
  zufallsweg(32, { ...neueLauffigur(FREI), haende: 'ballon' }, 10_000, (f) => {
    if (f.klettertAn !== null || (f.amBoden && f.y > 0)) { assert.ok(f.y < 2.5); return false; }
    return true;
  });
});

test('quer durch die ganze Arena: 40.000 Eingaben, nie unter dem Boden, nie in einer Wand', () => {
  const ebenen = new Set<number>();
  for (let s = 0; s < 4; s++) zufallsweg(100 + s, neueLauffigur(STARTPLAETZE[s % 3]!), 10_000, (f) => { if (f.amBoden) ebenen.add(f.y); return true; });
  assert.ok(ebenen.has(0) && ebenen.has(2.5), 'der Zufall kam nicht herum');
});

test('nicht durch Boden und Wand, bei jedem Tempo bis zur Sprungfeder und darüber', () => {
  for (const tempo of [1, 4, 8, 12, 16, 25]) for (let w = 0; w < 12; w++) for (const [x, y, z] of [[12, 3, 7], [12, 5.2, 1], [1, 2.6, 5], [4, 6, 10.8], [22, 0, 11], [23, 5, 4]] as const) {
    for (const hoch of [-tempo, 0, tempo]) {
      const r = (w * Math.PI) / 6;
      const start: Lauffigur = { ...neueLauffigur({ x, y, z }), amBoden: false, zustand: 'faellt', vx: Math.sin(r) * tempo, vz: Math.cos(r) * tempo, vy: hoch };
      const { verlauf, f } = spiele(start, 60, () => E());
      for (const v of verlauf) {
        assert.ok(v.y >= 0 && v.x >= INNEN.x0 + MENSCH.radius - 1e-6 && v.x <= INNEN.x1 - MENSCH.radius + 1e-6 && v.z >= 0.25 - 1e-6 && v.z <= 11.75 + 1e-6, `${tempo} m/s: ${v.x} ${v.y} ${v.z}`);
      }
      assert.ok(f.amBoden, `${tempo} m/s, ${x} ${y} ${z}: noch in der Luft`);
      assert.equal(fehlerhaft(f), null);
    }
  }
  // Senkrecht auf die dünne Pappe, schneller, als irgendetwas im Spiel wirft.
  for (const vy of [-5, -15, -30, -60]) assert.equal(spiele({ ...neueLauffigur({ x: 12, y: 6, z: 7 }), amBoden: false, vy }, 40, () => E()).f.y, 2.5);
  for (const vy of [5, 15, 30, 60]) assert.ok(gipfel(spiele({ ...neueLauffigur({ x: 12, y: 0, z: 7 }), amBoden: false, vy }, 40, () => E()).verlauf) <= 2.35 - 1.1 + 1e-9);
});

// ---------------------------------------------------------------- Vorhersage

test('der Schritt ist rein: verändert nichts Übergebenes und liefert zweimal dasselbe', () => {
  const f = Object.freeze(neueLauffigur(FREI)), e = Object.freeze(E(1, 0, true)), u = umfeld([klotz(13, 10.8, 1, 1)]);
  const vorher = JSON.stringify(u);
  assert.deepEqual(menschSchritt(f, e, u, DT), menschSchritt(f, e, u, DT));
  assert.equal(JSON.stringify(u), vorher);
});

test('Vorhersage gleich Server: gleiche Eingaben, bitgleich dieselbe Figur, auch über JSON', () => {
  const r = runde(2, 5), zufall = zufallAus(77);
  let sicht = JSON.parse(JSON.stringify(r.sichtFuer(1)));
  let e = E();
  for (let folge = 1; folge <= 2500; folge++) {
    if (folge % 9 === 1) { const w = zufall() * 7; e = E(Math.sin(w), Math.cos(w)); }
    const eingabe = { ...e, springen: zufall() < 0.4 };
    // Das Gerät rechnet aus der letzten Sicht den nächsten Takt voraus, bevor der Server davon weiß.
    // Der Zug fährt vor der Bewegung, also fährt ihn auch das Gerät zuerst weiter.
    const zug = zugSchritt(sicht.nachschub.zug, sicht.zeit + DT, DT, false);
    const voraus = menschSchritt(sicht.ich.figur, eingabe, umfeldFuer({ ...sicht, nachschub: { zug } }, 0), DT).figur;
    r.handeln(1, { art: 'laufen', ...eingabe, folge });
    r.schritt();
    sicht = JSON.parse(JSON.stringify(r.sichtFuer(1)));
    assert.equal(sicht.ich.ack, folge);
    assert.deepEqual(sicht.ich.figur, voraus, `Takt ${folge}`);
  }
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

// ---------------------------------------------------------------- Zusammenspiel mit dem Bauen

test('wo passt() eine Leiter, ein Seil oder eine Rampe erlaubt, kommt man damit auch oben an', () => {
  const oben = {} as Record<string, number>;
  for (const art of ['leiter', 'hakenseil', 'rampe'] as const) for (const y of [0, 2.5, 5]) for (const hoehe of art === 'hakenseil' ? [2.5, 5] : [2.5]) {
    for (let x = 0.4; x < 24; x += 0.4) for (let z = 0.3; z < 12; z += art === 'rampe' ? 0.2 : 0.4) for (const viertel of [0, 1, 2, 3] as const) {
      const ort = { x, y, z, viertel, hoehe };
      if (!passt(art, ort)) continue;
      const zu = richtungVon(viertel), ziel = y + hoehe, r = grundriss(art, ort);
      const steigt = zu.x + zu.z > 0;
      const u = art === 'rampe'
        ? umfeld([{ id: 'rampe', ...r, y: steigt ? y : ziel, dicke: 0.1, deckt: false, schraege: { achse: zu.x ? 'x' : 'z', y1: steigt ? ziel : y } }])
        : umfeld([], [{ id: 'gebaut', art: art === 'leiter' ? 'leiter' : 'seil', x, z, viertel, breite: 0.5, y0: y, y1: ziel, platz: 1 }]);
      const weit = art === 'rampe' ? 3.4 : 0.3;
      const s = spiele({ x: x - zu.x * weit, y, z: z - zu.z * weit }, 70, (_i, f) => (f.amBoden && Math.abs(f.y - ziel) < 1e-6 ? E() : E(zu.x, zu.z)), u);
      assert.ok(s.f.amBoden && Math.abs(s.f.y - ziel) < 1e-6, `${art} bei ${x.toFixed(1)} ${y} ${z.toFixed(1)} Richtung ${viertel}: steht auf ${s.f.y.toFixed(2)} statt ${ziel}`);
      oben[`${art}-${ziel}`] = (oben[`${art}-${ziel}`] ?? 0) + 1;
    }
  }
  for (const weg of ['leiter-2.5', 'leiter-5', 'leiter-7.5', 'hakenseil-5', 'hakenseil-7.5', 'rampe-2.5', 'rampe-7.5']) assert.ok(oben[weg]! > 0, `${weg} nie gebaut`);
});

test('der ganze Weg: vom Startplatz über die festen Leitern bis E2, dort ist ohne Bauwerk Schluss', () => {
  const r = runde(1, 1), f = r.welt.menschen[0]!;
  const wege: [number, number][] = [[9, 6.4], [4.4, 6.4], [4.4, 6], [1.8, 6], [1.8, 1.8], [6, 1.8], [12, 1.8], [12, 3.5]];
  let takt = 0;
  for (const [x, z] of wege) {
    // Der letzte Punkt liegt vor der Leiter: Man läuft unter dem Mittelsteg hervor dagegen und ist oben, sobald man auf E2 steht.
    for (; takt < 1200 && Math.hypot(x - f.x, z - f.z) > 0.1 && !(f.amBoden && f.y === 5); takt++) {
      const d = Math.hypot(x - f.x, z - f.z);
      r.handeln(1, { art: 'laufen', x: (x - f.x) / d, z: (z - f.z) / d, springen: false });
      r.schritt();
    }
  }
  assert.equal(f.y, 5, `steht auf ${f.y} bei ${f.x} ${f.z}`);
  assert.ok(takt * DT < 15, `${takt * DT} s`);
});
