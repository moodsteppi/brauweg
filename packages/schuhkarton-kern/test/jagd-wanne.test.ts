/** Die Badewanne: Boote, Schwimmen im Takt, Schaum, Überlaufen, nasse Füße, und der Streich am Hahn. */
import assert from 'node:assert/strict';
import test from 'node:test';

import { FEST, STREICHE, WASSERHAHN, festmacher, istFrei, istVerdeckt } from '../src/jagd/arena.js';
import { BECKEN, HAHN, PEGEL, RANKEN, SCHIFF, STAEBCHEN } from '../src/jagd/badmoebel.js';
import { WANNE } from '../src/jagd/badezimmer.js';
import { menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { spurDauer } from '../src/jagd/spuren.js';
import { neueAufgabe, spielFertig, spielSchritt, spielZug } from '../src/jagd/spiele/index.js';
import { streicheAus } from '../src/jagd/tun.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Eingabe, Lauffigur, Punkt, WanneAufgabe } from '../src/jagd/typen.js';
import { badlage, bootflaechen, BOOTE, BOOTHOCH, imSchaum, inPfuetze, LACHE, pegelBei, SCHAUM } from '../src/jagd/wanne.js';
import { DT, KLETTERN, MENSCH, SCHWIMMEN, SPIEL, SPUR, STREICH, UEBERLAUF } from '../src/jagd/werte.js';
import { versetze } from '../src/jagd/welt.js';
import { gemeldet, raeumeAus, rundeMitAlien, takte } from './jagd-hilfe.js';

/** Eine Runde ohne Dinge im Weg, in der nichts von allein kaputtgeht. */
const leer = (): Runde => { const r = rundeMitAlien(1); raeumeAus(r); r.welt.alien.hand = { x: 50, y: 3, z: 12 }; r.welt.alien.handZiel = { x: 50, z: 12 }; return r; };
const warte = (r: Runde, sekunden: number): void => takte(r, Math.round(sekunden / DT));
/** Wartet, bis dieser Streich geht. Was von allein kaputtging, ist schon wieder heil. */
function bereit(r: Runde, nr: number): void { for (let n = 0; !streicheAus(r.sichtFuer(1))[nr]!.bereit; n++) { assert.ok(n < 2000, 'nie bereit'); r.welt.pannen = []; r.schritt(); } }
/** Läuft geradeaus bis zu diesem Punkt. */
function laufeBis(r: Runde, zu: Punkt): void {
  const f = r.welt.menschen[0]!;
  for (let n = 0; Math.hypot(f.x - zu.x, f.z - zu.z) > 0.3; n++) { assert.ok(n < 200, `hängt fest bei ${f.x} ${f.z}`); const l = Math.hypot(zu.x - f.x, zu.z - f.z); r.handeln(1, { art: 'laufen', x: (zu.x - f.x) / l, z: (zu.z - f.z) / l, springen: false }); r.schritt(); }
  r.handeln(1, { art: 'laufen', x: 0, z: 0, springen: false }); r.schritt();
}

const HOCH = PEGEL.ruhe - PEGEL.tief, STILL: Eingabe = { x: 0, z: 0, springen: false };
const nah = (a: number, b: number, genau = 1e-6): boolean => Math.abs(a - b) <= genau;
/** Läuft los und sammelt, was geschah. */
function geh(f: Lauffigur, sekunden: number, eingabe: (t: number, f: Lauffigur) => Eingabe, ueber = 0, boote = true): { f: Lauffigur; v: Vorfall[] } {
  const v: Vorfall[] = [], n = Math.round(sekunden / DT);
  for (let i = 0; i < n; i++) {
    const bad = badlage({ ueber }, i * DT, [f]), r = menschSchritt(f, eingabe(i * DT, f), DT, FEST, [], boote ? bad : { ...bad, boote: [] });
    f = r.figur; v.push(...r.vorfaelle);
  }
  return { f, v };
}
const schwimmer = (x: number, z: number): Lauffigur => geh({ ...neueLauffigur({ x, y: HOCH, z }), amBoden: false }, DT, () => STILL, 0, false).f;
/** Zieht genau im Takt. */
const imTakt = (richtung: { x: number; z: number }) => (_t: number, f: Lauffigur): Eingabe => ({ ...richtung, springen: false, zieht: (f.schwimmt?.seit ?? 0) + DT >= (KLETTERN.zug.takt.von + KLETTERN.zug.takt.bis) / 2 - 1e-6 });

test('Boote: Keines treibt in ein anderes, in das Schiff, an den Rand oder unter die Armatur', () => {
  for (let t = 0; t < 400; t += 0.5) {
    const b = bootflaechen(PEGEL.ruhe, t, []);
    b.forEach((e, i) => {
      const x0 = e.x - e.b / 2, x1 = e.x + e.b / 2, z0 = e.z - e.t / 2, z1 = e.z + e.t / 2, was = `${BOOTE[i]!.art} nach ${t} s`;
      assert.ok(x0 > BECKEN.x0 && x1 < BECKEN.x1 && z0 > BECKEN.z0 && z1 < BECKEN.z1, `${was}: am Rand ${x0.toFixed(2)} ${x1.toFixed(2)} ${z0.toFixed(2)} ${z1.toFixed(2)}`);
      const frei = (r: { x: number; z: number; b: number; t: number }): boolean => x1 < r.x - r.b / 2 || x0 > r.x + r.b / 2 || z1 < r.z - r.t / 2 || z0 > r.z + r.t / 2;
      assert.ok(frei(SCHIFF), `${was}: im Schiff`);
      for (const o of b.slice(i + 1)) assert.ok(frei(o), `${was}: in ${o.id}`);
      for (const r of [...RANKEN.map((k) => k.innen), STAEBCHEN]) assert.ok(frei(r), `${was}: vor einem Ausstieg`);
      assert.ok(Math.hypot(e.treibt.x, e.treibt.z) < 0.35, `${was}: zu schnell`);
    });
  }
});

test('Boote: Wer darauf steht, drückt es ein Stück hinunter und treibt mit', () => {
  const b0 = bootflaechen(PEGEL.ruhe, 0, [])[0]!;
  const { f } = geh(neueLauffigur({ x: b0.x, y: b0.y, z: b0.z }), 9, () => STILL);
  const b = bootflaechen(PEGEL.ruhe, 9, [f])[0]!;
  assert.ok(b.voll, 'steht noch darauf');
  assert.ok(nah(f.y, PEGEL.ruhe + BOOTHOCH.leer - BOOTHOCH.sinkt), `${f.y}`);
  assert.ok(Math.hypot(f.x - b0.x, f.z - b0.z) > 0.2, 'ist mitgetrieben');
  assert.ok(Math.hypot(f.x - b.x, f.z - b.z) < 0.1, 'steht noch an derselben Stelle auf dem Boot');
});

test('Boote: Von einem zum nächsten und auf das Schiff kommt man mit einem Sprung', () => {
  // Vom vorderen Rand auf die Seifenschale, von dort auf das Schiff.
  const auf = (von: { x: number; y: number; z: number }, r: { x: number; z: number }, y: number): boolean => {
    const l = Math.hypot(r.x, r.z), e = { x: r.x / l, z: r.z / l }, { f } = geh(neueLauffigur(von), 0.75, (t) => ({ ...(t < 0.6 ? e : { x: 0, z: 0 }), springen: t < 0.2 }));
    return f.y > y - 0.3 && f.schwimmt === null;
  };
  assert.ok(auf({ x: 14.4, y: WANNE.rand, z: 58.25 }, { x: 0, z: 1 }, SCHIFF.deck), 'vom Rand auf das Schiff');
  const b = bootflaechen(PEGEL.ruhe, 0, []), k = b[0]!;
  assert.ok(auf({ x: k.x + 0.6, y: k.y, z: k.z }, { x: 1, z: 0 }, SCHIFF.deck), 'vom Segelboot auf das Schiff');
});

test('Schwimmen: Wen ein Boot gegen die Wanne klemmt, der taucht darunter weg und steckt nicht darin', () => {
  // Gefunden in einer wilden Runde: vom Boot gefallen, und der Schwamm treibt ihn zwischen Wand, Badetuch und Stäbchen. Im Umkreis von einem Meter ist dort nichts frei.
  const zeit = 2373 * DT, boote = bootflaechen(PEGEL.ruhe, zeit, []), fest = [...FEST, ...boote], klemme = { x: 17.696, y: HOCH, z: 58.967 };
  assert.ok(!istFrei(klemme.x, klemme.y, klemme.z, fest), 'die Stelle ist gar nicht mehr zugestellt, der Test prüft nichts');
  const schwimmt = { ...schwimmer(15, 60.8), ...klemme };
  const { figur } = menschSchritt(schwimmt, STILL, DT, FEST, [], { pegel: PEGEL.ruhe, boote });
  assert.ok(istFrei(figur.x, figur.y, figur.z, fest), `steckt bei ${figur.x} ${figur.y} ${figur.z}`);
});

test('Wasser: Wer hineinfällt, schwimmt, und es klatscht nur, wenn er von weit oben kommt', () => {
  const { f, v } = geh(neueLauffigur({ x: 17, y: WANNE.rand, z: 58.25 }), 1.6, (t) => ({ x: 0, z: t < 0.35 ? 1 : 0, springen: false }), 0, false);
  assert.equal(f.zustand, 'schwimmt');
  assert.ok(nah(f.y, HOCH), `${f.y}`);
  assert.deepEqual(v.filter((e) => e.art === 'platsch').map((e) => e.art === 'platsch' && [e.laut, e.hinein]), [[false, true]]);
  assert.ok(!v.some((e) => e.art === 'landung'), 'das Wasser fängt ihn auf');
  const tief = geh({ ...neueLauffigur({ x: 19.4, y: 8, z: 60.9 }), amBoden: false }, 1.5, () => STILL, 0, false);
  assert.ok(tief.v.some((e) => e.art === 'platsch' && e.laut), 'aus großer Höhe hört man es');
});

test('Schwimmen: Paddeln ist langsam, im Takt gleitet er schnell und lautlos, daneben platscht es', () => {
  const start = schwimmer(9.5, 62.6), ost = { x: 1, z: 0 }, weg = (e: (t: number, f: Lauffigur) => Eingabe): { weit: number; v: Vorfall[] } => { const r = geh(start, 2.4, e, 0, false); return { weit: r.f.x - start.x, v: r.v }; };
  // Hinten am Rand entlang, dort ist die Bahn am Schiff vorbei frei.
  const leer = weg(() => ({ ...ost, springen: false })), gut = weg(imTakt(ost)), hektisch = weg((t) => ({ ...ost, springen: false, zieht: Math.round(t / DT) % 5 === 0 }));
  assert.ok(nah(leer.weit, SCHWIMMEN.tempo * 2.4, 0.35), `gepaddelt ${leer.weit}`);
  assert.ok(gut.weit > 1.6 * leer.weit, `im Takt ${gut.weit}`);
  assert.equal(gut.v.length, 0, 'im Takt kein Laut');
  assert.ok(hektisch.v.filter((e) => e.art === 'platsch' && e.laut && !e.hinein).length > 3, 'daneben platscht es');
  assert.ok(hektisch.weit < gut.weit, 'und bringt weniger');
});

test('Wasser: Heraus geht es an den Ranken und an den Wattestäbchen, auf ein Boot zieht man sich hoch, am blanken Rand nicht', () => {
  const heraus = (x: number, z: number, r: { x: number; z: number }, sekunden = 5): Lauffigur => geh(schwimmer(x, z), sekunden, (_t, f) => (f.y >= WANNE.rand - 0.05 ? STILL : { ...r, springen: false }), 0, false).f;
  for (const [was, x, z, r] of [
    ['linke Ranke', 9.8, 59.3, { x: 0, z: -1 }], ['rechte Ranke', 20.2, 60.3, { x: 1, z: 0 }], ['Wattestäbchen', 19.1, 59.3, { x: 0, z: -1 }], ['Badetuch', 16.7, 59.2, { x: 0, z: -1 }],
  ] as const) { const f = heraus(x, z, r); assert.ok(nah(f.y, WANNE.rand, 0.01), `${was}: ${f.y} ${f.zustand}`); }
  assert.equal(heraus(12, 59.2, { x: 0, z: -1 }).zustand, 'schwimmt', 'der Rand ist zu hoch');
  // Läuft die Wanne über, reicht es bis zum Rand.
  assert.ok(nah(geh(schwimmer(12, 59.2), 5, (_t, f) => (f.y >= WANNE.rand - 0.05 ? STILL : { x: 0, z: -1, springen: false }), 1, false).f.y, WANNE.rand, 0.01), 'bei Hochwasser geht es');
  const b = bootflaechen(PEGEL.ruhe, 0, [])[3]!, f = geh(schwimmer(b.x - 1.35, b.z), 1.2, (_t, e) => ({ x: e.y > HOCH ? 0 : 1, z: 0, springen: false })).f;
  assert.ok(f.y > PEGEL.ruhe, `auf dem Schwamm: ${f.y}`);
});

test('Außen hinauf: An der Ranke vorn klettert man vom Boden bis auf den Rand (rechts springt man von Blatt zu Blatt, jagd-blattsprung)', () => {
  for (const [x, z, r] of [[8.8, 56.6, { x: 0, z: 1 }]] as const) {
    const { f } = geh(neueLauffigur({ x, y: 0, z }), 5, (_t, e) => (e.y >= WANNE.rand - 0.05 ? STILL : { ...r, springen: false }));
    assert.ok(nah(f.y, WANNE.rand, 0.01), `${x}: ${f.y} ${f.zustand}`);
  }
});

test('Schaum: Wer darin schwimmt, den sieht das Alien nicht; wer daneben auf dem Rand steht, schon', () => {
  for (const s of SCHAUM) { assert.ok(imSchaum({ x: s.x, y: HOCH, z: s.z })); assert.ok(istVerdeckt(s.x, HOCH, s.z, [])); assert.ok(!istVerdeckt(s.x, WANNE.rand, s.z, [])); }
  assert.ok(!imSchaum({ x: 17.4, y: HOCH, z: 60.8 }));
  const r = leer(), f = r.welt.menschen[0]!, s = SCHAUM[2]!;
  versetze(f, { x: s.x, y: HOCH, z: s.z });
  warte(r, MENSCH.untertauchen + 0.3);
  assert.equal(f.zustand, 'schwimmt'); assert.equal(f.verdeckt, true);
});

test('Überlaufen: Erst steigt das Wasser bis an den Rand, dann breitet sich die Pfütze aus; der Teppich bleibt trocken', () => {
  assert.equal(pegelBei(0), PEGEL.ruhe); assert.equal(pegelBei(UEBERLAUF.rand), PEGEL.voll); assert.equal(pegelBei(1), PEGEL.voll);
  const p = { x: 21, y: 0, z: 55 };
  assert.ok(!inPfuetze(p, 0) && !inPfuetze(p, UEBERLAUF.rand) && inPfuetze(p, 1));
  assert.ok(!inPfuetze({ x: 15, y: 0, z: 55 }, 1), 'auf dem Teppich');
  assert.ok(!inPfuetze({ ...p, y: 1 }, 1), 'darüber');
  for (const l of LACHE) assert.ok(l.ab >= UEBERLAUF.rand);
});

test('Nasse Füße: Nach der Pfütze ein paar Tritte, die schnell trocknen, und auf dem Teppich keine mehr', () => {
  const r = leer(), f = r.welt.menschen[0]!, nasse = (): number => r.welt.spuren.filter((s) => s?.nass).length;
  versetze(f, { x: 21, y: 0, z: 55.2 });
  r.welt.wanne.ueber = 1; r.welt.pannen.push({ spiel: 'wanne', seit: 0 });
  laufeBis(r, { x: 24.6, z: 49.6 });
  assert.ok(f.nass <= SPUR.nass && nasse() > 0 && nasse() <= SPUR.nass, `${nasse()} nasse Tritte`);
  laufeBis(r, { x: 24, z: 53 }); laufeBis(r, { x: 22.6, z: 49 });
  assert.ok(spurDauer({ satt: false, nass: true }) < spurDauer({ satt: false }));
  versetze(f, { x: 20.4, y: 0, z: 54 }); f.nass = SPUR.nass;
  const vorher = nasse();
  laufeBis(r, { x: 15.6, z: 54 });
  assert.equal(f.nass, 0, 'trocken'); assert.ok(nasse() - vorher <= 3);
});

test('Der Hahn: aufgedreht läuft die Wanne über, das Alien dreht ihn zu, und es trocknet', () => {
  const r = leer(), f = r.welt.menschen[0]!, s = STREICHE[WASSERHAHN]!;
  assert.ok(istFrei(s.x, s.y, s.z, festmacher()(r.welt)), 'dort ist Platz');
  assert.ok(Math.hypot(s.x - HAHN.griff.x, s.z - HAHN.griff.z) < 0.7, 'vor dem Griff');
  bereit(r, WASSERHAHN);
  versetze(f, s);
  assert.equal(r.handeln(1, { art: 'tun' }), true);
  warte(r, STREICH.ablauf[WASSERHAHN]!.trifft + 0.2);
  assert.ok(r.welt.pannen.some((p) => p.spiel === 'wanne'));
  warte(r, UEBERLAUF.dauer + 1);
  assert.equal(r.welt.wanne.ueber, 1); assert.equal(r.sichtFuer(1).wanne.ueber, 1);
  r.welt.pannen = [];
  warte(r, UEBERLAUF.trocknet + 1);
  assert.equal(r.welt.wanne.ueber, 0);
});

test('Das Zudrehen: Der richtige Griff zählt, der falsche spritzt, und nach zwölf Sekunden ist sie von allein zu', () => {
  let n = 0;
  const wuerfel = (): number => ((n = (n * 7 + 3) % 11) / 11), a = neueAufgabe('wanne', wuerfel, 10) as WanneAufgabe;
  assert.equal(a.plan.length, SPIEL.wanne.drehungen);
  assert.equal(spielZug(a, { spiel: 'wanne', griff: 1 - a.plan[0]! }, 11), 'falsch'); assert.equal(a.dran, 0);
  for (const griff of a.plan) assert.equal(spielZug(a, { spiel: 'wanne', griff }, 11), 'gut');
  assert.ok(spielFertig(a));
  const b = neueAufgabe('wanne', wuerfel, 10) as WanneAufgabe;
  assert.equal(spielSchritt(b, 10 + SPIEL.wanne.laengstens - 0.1), 'nichts');
  assert.equal(spielSchritt(b, 10 + SPIEL.wanne.laengstens), 'gut'); assert.ok(spielFertig(b));
});

test('Bots: Wer in die Wanne fällt, ist nach wenigen Sekunden wieder draußen, von überall her', () => {
  const orte: Punkt[] = [{ x: 15, z: 62.6 }, { x: 13.6, z: 62.6 }, { x: 16.6, z: 62.6 }, { x: 9.5, z: 62.7 }, { x: 20.6, z: 62.7 }, { x: 15, z: 59.1 }, { x: 19.78, z: 62.85 }, { x: 11, z: 60.8 }, { x: 18.9, z: 60.7 }];
  for (const ort of orte) {
    const r = leer(), f = r.welt.menschen[0]!;
    r.setzeBot(f.sitz, true);
    r.schritt();
    versetze(f, { ...ort, y: HOCH });
    f.amBoden = false;
    let n = 0;
    for (; f.y < WANNE.rand - 0.05 && f.z > WANNE.z0; n++) { r.welt.pannen = []; r.schritt(); assert.ok(n < 16 / DT, `von ${ort.x} ${ort.z} hängt er fest bei ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}, ${f.zustand}`); }
  }
});
