import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  AUTOMAT, BAHNHOF, EBENE, FEST, GLAESER, GLEIS, GLEIS_LAENGE, KLAPPEN, KLETTERSTELLEN, KNOPF_PLAETZE, LOKMASS, MOEBEL_FEST, PLATTFORMEN, RAND, STARTPLAETZE, STUETZEN, WAGENMASS,
  flaecheUnter, gleisOrt, griffHoehen, istFrei, istVerdeckt, kanteBei, kreisGegen, liegtUeber, obersteFlaeche, passt, richtungVon, unterkante, zugFlaechen,
} from '../src/jagd/arena.js';
import type { BauOrt, BauwerkArt, Flaeche } from '../src/jagd/typen.js';
import { BAUWERKE, KANTE } from '../src/jagd/werte.js';

const ort = (x: number, y: number, z: number, viertel: 0 | 1 | 2 | 3, hoehe = 0): BauOrt => ({ x, y, z, viertel, hoehe });

test('Höhen: was unter und was über einem liegt', () => {
  assert.equal(flaecheUnter(12, 7, 0)?.id, 'e0');
  assert.equal(flaecheUnter(12, 7, 3)?.id, 'e1-insel');
  assert.equal(flaecheUnter(12, 1, 5)?.id, 'e2-mitte');
  assert.equal(obersteFlaeche(12, 1)?.y, 5);
  assert.equal(obersteFlaeche(12, 0.3)?.y, RAND.y);
  assert.equal(obersteFlaeche(-3, 5), null, 'über dem Schreibtisch');
  assert.equal(flaecheUnter(12, 7, 9, [{ id: 'dach', x: 12, z: 7, b: 2, t: 2, y: 4, dicke: 0.1, deckt: true }])?.id, 'dach');
});

test('unter jeder Plattform ist man verdeckt, auf ihr und unter dem Sims nicht', () => {
  for (const p of PLATTFORMEN) assert.ok(istVerdeckt(p.x, p.y - 2.5, p.z), p.id);
  assert.ok(!istVerdeckt(12, 2.5, 7), 'auf der Insel');
  assert.ok(!istVerdeckt(12, 0, 11.7), 'an der vorderen Wand, nur der Sims darüber');
  assert.ok(!istVerdeckt(6, 0, 11), 'freies Feld');
  assert.ok(istVerdeckt(6, 0, 11, [{ id: 'dach', x: 6, z: 11, b: 2.4, t: 2.4, y: 1.7, dicke: 0.1, deckt: true }]), 'Pappdach');
});

test('die Hand kommt am Sims vorbei, an einer Plattform nicht', () => {
  assert.deepEqual(griffHoehen(12, 11.7), [7.5, 0]);
  assert.deepEqual(griffHoehen(12, 7), [2.5]);
  assert.deepEqual(griffHoehen(1, 0.3), [7.5, 5]);
  assert.deepEqual(griffHoehen(-5, 0), [0]);
});

test('zehn Möbel, keins im Weg: nicht ineinander, nicht auf dem Gleis, nicht vor Leitern und Klappen', () => {
  assert.equal(MOEBEL_FEST.length, 10);
  const boden = FEST.filter((f) => f.id.startsWith('moebel') || f.id.startsWith('glas'));
  for (const a of boden) for (const b of boden) {
    if (a !== b) assert.ok(Math.abs(a.x - b.x) >= (a.b + b.b) / 2 + 0.5 || Math.abs(a.z - b.z) >= (a.t + b.t) / 2 + 0.5, `${a.id} und ${b.id} lassen keinen Durchgang`);
  }
  // Zwischen Wagen und Möbel passt eine Figur, sonst klemmt der Zug sie ein.
  const platz = WAGENMASS.b / 2 + 0.5 - 1e-6;
  for (let s = 0; s < GLEIS_LAENGE; s += 0.05) {
    const g = gleisOrt(s);
    for (const f of boden) assert.equal(kreisGegen(g.x, g.z, platz, f), null, `${f.id} zu nah am Gleis bei ${g.x} ${g.z}`);
  }
  for (const s of KLETTERSTELLEN) {
    const zu = richtungVon(s.viertel);
    assert.ok(istFrei(s.x - zu.x * 0.4, s.y0, s.z - zu.z * 0.4), `vor ${s.id}`);
  }
  for (const k of KLAPPEN) assert.ok(istFrei(Math.min(23, Math.max(1, k.x)), k.y, Math.max(1, k.z)), `Klappe ${k.nr}`);
  for (const p of [...KNOPF_PLAETZE, ...STARTPLAETZE]) assert.ok(istFrei(p.x, p.y, p.z) && flaecheUnter(p.x, p.z, p.y)?.y === p.y, `${p.x} ${p.y} ${p.z}`);
  assert.ok(STARTPLAETZE.every((p) => istVerdeckt(p.x, p.y, p.z)));
});

test('auf E0 ist die nächste Deckung nie weiter als 3 m, also höchstens 6 m freies Feld dazwischen', () => {
  const deckungen: Flaeche[] = [...PLATTFORMEN.filter((p) => p.y === 2.5), ...FEST.filter((f) => f.id.startsWith('moebel') || f.id.startsWith('glas'))];
  let schlimmste = { weit: 0, x: 0, z: 0 };
  for (let x = 0.25; x < 24; x += 0.25) for (let z = 0.25; z < 12; z += 0.25) {
    if (deckungen.some((f) => liegtUeber(f, x, z))) continue;
    const weit = Math.min(...deckungen.map((f) => Math.hypot(Math.max(0, Math.abs(x - f.x) - f.b / 2), Math.max(0, Math.abs(z - f.z) - f.t / 2))));
    if (weit > schlimmste.weit) schlimmste = { weit, x, z };
  }
  assert.ok(schlimmste.weit <= 3, `${schlimmste.weit.toFixed(2)} m bei ${schlimmste.x} ${schlimmste.z}`);
});

test('das Gleis ist ein geschlossenes Rechteck, der Bahnhof liegt darauf', () => {
  assert.equal(GLEIS_LAENGE, 51);
  assert.deepEqual({ x: gleisOrt(0).x, z: gleisOrt(0).z }, BAHNHOF);
  for (let s = -5; s < 60; s += 0.1) {
    const a = gleisOrt(s), b = gleisOrt(s + 0.1);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) <= 0.1 + 1e-9);
    assert.ok([GLEIS.x0, GLEIS.x1].some((x) => Math.abs(a.x - x) < 1e-9) || [GLEIS.z0, GLEIS.z1].some((z) => Math.abs(a.z - z) < 1e-9));
  }
  const zug = { strecke: 3.15, vorher: 3, zustand: 'faehrt' as const, bis: 0, wagen: [{ teil: null, gehoben: false }, { teil: null, gehoben: true }, { teil: null, gehoben: false }] };
  const w = zugFlaechen(zug);
  assert.deepEqual(w.map((f) => f.id), ['wagen-0', 'wagen-2', 'lok'], 'der gehobene Wagen trägt niemanden');
  assert.ok(Math.abs(w[0]!.vx! - 3) < 1e-9 && w[0]!.vz === 0);
});

test('die Lok fährt frei vor dem ersten Wagen, liegt in Fahrtrichtung, stößt nirgends an und ist keine Treppe nach E1', () => {
  const wagen = [0, 1, 2].map(() => ({ teil: null, gehoben: false }));
  for (let s = 0; s < GLEIS_LAENGE; s += 0.05) {
    const flaechen = zugFlaechen({ strecke: s, vorher: s, zustand: 'faehrt', bis: 0, wagen }), lok = flaechen.at(-1)!, da = gleisOrt(s + LOKMASS.abstand);
    assert.deepEqual([lok.id, lok.x, lok.z, lok.y, lok.deckt], ['lok', da.x, da.z, LOKMASS.h, false]);
    const entlangX = Math.abs(Math.sin(da.winkel)) > 0.5;
    assert.deepEqual([lok.b, lok.t], entlangX ? [LOKMASS.laengs, LOKMASS.quer] : [LOKMASS.quer, LOKMASS.laengs]);
    // Auf der Geraden bleibt eine Lücke zum Wagen; in der Ecke schneiden sich auch die Wagen untereinander.
    if (gleisOrt(s).winkel === da.winkel) assert.ok(Math.hypot(lok.x - flaechen[0]!.x, lok.z - flaechen[0]!.z) >= (LOKMASS.laengs + WAGENMASS.b) / 2 + 0.05);
    for (const f of FEST) if (f.id !== 'e0') assert.ok(!(unterkante(f) < lok.y && Math.abs(f.x - lok.x) < (f.b + lok.b) / 2 && Math.abs(f.z - lok.z) < (f.t + lok.t) / 2), `${f.id} im Gleis bei ${s}`);
  }
  assert.ok(LOKMASS.h + KANTE.hoehe < EBENE.e1);
});

test('die vier Stützen der Insel stehen im Kern, wo man sie sieht, und lassen Gleis, Startplätze und Laufwege frei', () => {
  assert.deepEqual(STUETZEN.map((s) => [s.x, s.z]), [[9.8, 5.3], [14.2, 5.3], [9.8, 8.2], [14.2, 8.2]]);
  for (const s of STUETZEN) {
    assert.ok(FEST.includes(s) && s.rund && unterkante(s) === 0 && s.y === 2.35);
    assert.equal(istFrei(s.x + 0.3, 0, s.z), false, 'man stößt daran');
    // Ringsum kommt eine Figur vorbei; zum Gleis hin ist es eng, dort steht aber nur, wer dem Zug ausweichen muss.
    for (let w = 0; w < 16; w++) assert.ok(istFrei(s.x + Math.sin((w * Math.PI) / 8) * 0.4, 0, s.z + Math.cos((w * Math.PI) / 8) * 0.4), `${s.id}, Richtung ${w}`);
    for (const m of MOEBEL_FEST) assert.ok(Math.abs(s.x - m.x) - m.b / 2 >= 0.13 + 0.5 || Math.abs(s.z - m.z) - m.t / 2 >= 0.13 + 0.5, `${s.id} und ${m.id}`);
    for (let g = 0; g < GLEIS_LAENGE; g += 0.05) assert.equal(kreisGegen(gleisOrt(g).x, gleisOrt(g).z, WAGENMASS.b / 2, s), null, `${s.id} im Gleis`);
    // Aufs Netz und unter die Insel geht es zwischen ihnen hindurch.
    for (const k of KLETTERSTELLEN) assert.ok(Math.hypot(k.x - s.x, k.z - s.z) > k.breite / 2 + 0.6, `${s.id} vor ${k.id}`);
  }
});

test('Kanten: nur vor der Figur, nur in Reichweite, nur mit Platz oben', () => {
  const klotz: Flaeche = { id: 'klotz', x: 12, z: 11, b: 1, t: 1, y: 1.5, dicke: 1.5, deckt: false };
  const vor = { x: 11.2, z: 11 };
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.6, [klotz])?.y, 1.5);
  assert.equal(kanteBei(vor, { x: -1, z: 0 }, 1, 1.6, [klotz]), null, 'schaut weg');
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.4, [klotz]), null, 'zu hoch');
  assert.equal(kanteBei({ x: 10.8, z: 11 }, { x: 1, z: 0 }, 1, 1.6, [klotz]), null, 'zu weit weg');
  assert.equal(kanteBei(vor, { x: 1, z: 0 }, 1, 1.6, [klotz, { ...klotz, id: 'deckel', y: 2.2, dicke: 0.2, b: 2 }]), null, 'kein Platz für den Kopf');
});

test('Bauen: an jeder Kante, aber nicht auf Gleis, Möbeln, Gläsern oder im Leeren', () => {
  const ja: [BauwerkArt, BauOrt][] = [
    ['leiter', ort(9.2, 0, 6, 1, 2.5)], ['leiter', ort(6, 0, 2.6, 2, 2.5)], ['leiter', ort(2, 2.5, 3.3, 2, 2.5)],
    // Von E2 auf den Rand: der Weg, den es nur gebaut gibt.
    ['leiter', ort(12, 5, 0.9, 2, 2.5)], ['leiter', ort(0.9, 5, 1.8, 3, 2.5)],
    ['hakenseil', ort(7, 2.5, 0.9, 2, 5)], ['sprungfeder', ort(12, 5, 1.2, 0)], ['blinklampe', ort(12, 2.5, 7, 0)],
    ['pappdach', ort(12, 0, 10.7, 0)],
  ];
  for (const [art, o] of ja) assert.ok(passt(art, o), `${art} bei ${o.x} ${o.y} ${o.z}`);
  const nein: [BauwerkArt, BauOrt, string][] = [
    ['leiter', ort(9.2, 0, 6, 3, 2.5), 'keine Kante in dieser Richtung'], ['leiter', ort(9.2, 0, 6, 1, 2), 'falsche Höhe'],
    ['leiter', ort(6, 0, 2.6, 2, 5), 'zu hoch für eine Leiter'], ['sprungfeder', ort(12, 0, 9, 0), 'auf dem Gleis'],
    ['sprungfeder', ort(4, 1.8, 10.8, 0), 'auf dem Glas'], ['blinklampe', ort(6, 1, 11, 0), 'in der Luft'],
    ['sprungfeder', ort(0.1, 0, 11, 0), 'in der Wand'],
    ['sprungfeder', ort(4, 0, 9.9, 0), 'im Glas'], ['pappdach', ort(5, 0, 5.5, 0), 'im Möbel'],
  ];
  for (const [art, o, grund] of nein) assert.ok(!passt(art, o), `${art}: ${grund}`);
  const lampe = { art: 'blinklampe' as const, ort: ort(12, 2.5, 7, 0) };
  assert.ok(!passt('sprungfeder', ort(12.3, 2.5, 7, 0), [lampe]), 'besetzt');
  assert.ok(passt('sprungfeder', ort(13.3, 2.5, 7, 0), [lampe]));
});

test('jedes Bauwerk findet in der Arena reichlich Plätze, auf den Rand kommt man mit vieren davon (Leiter, Seil, Rampe, Korb)', () => {
  const zahl = {} as Record<BauwerkArt, number>, rand = {} as Record<string, number>;
  for (const art of BAUWERKE) {
    zahl[art] = 0;
    for (const y of [0, 2.5, 5]) for (let x = 0.4; x < 24; x += 0.4) for (let z = 0.3; z < 12; z += 0.4) for (const v of [0, 1, 2, 3] as const) {
      for (const h of art === 'sprungfeder' || art === 'blinklampe' || art === 'pappdach' ? [0] : [2.5, 5, 7.5]) {
        if (!passt(art, ort(x, y, z, v, h))) continue;
        zahl[art]++;
        if (y + h === RAND.y) rand[art] = (rand[art] ?? 0) + 1;
      }
    }
  }
  for (const art of BAUWERKE) assert.ok(zahl[art] >= 20, `${art}: ${zahl[art]} Plätze`);
  for (const art of ['leiter', 'hakenseil', 'rampe', 'ballonkorb']) assert.ok((rand[art] ?? 0) >= 5, `${art} auf den Rand: ${rand[art] ?? 0}`);
});

test('der Automat ist zu hoch zum Greifen, sonst wäre er eine Treppe nach E2', () => {
  assert.ok(AUTOMAT.h > 1.7);
  assert.equal(GLAESER.length, 2);
});
