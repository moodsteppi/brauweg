/** Das große Aquarium: hinein und hinaus, Schwimmen, Fische, Quallen, die Hand im Wasser, Kisten und der Ausgang durch den Filter. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BECKEN, DECKEL, FILTERKASTEN, FILTERKLAPPE, FILTERPLATZ, HOEHLENECKE, QUALLENFELD, REITFISCHE, RIFFHOEHLE, RIFFSIMS, STEGBRETT, UNTERWASSERKISTEN, WASSERHAUT, WASSERSPIEGEL } from '../src/jagd/aquarium.js';
import { DURCHGAENGE, FEST, KAESTEN, KASTENMASS, istFrei, kreisGegen, stehtImWeg } from '../src/jagd/arena.js';
import { freierWeg } from '../src/jagd/beckenkoerper.js';
import { WASSER, fischlage, imWasser, quallenlage } from '../src/jagd/beckenleben.js';
import { lauffigurVon, menschSchritt, neueLauffigur, type Vorfall } from '../src/jagd/bewegung.js';
import { gedeckt } from '../src/jagd/deckung.js';
import { KLETTERSTELLE } from '../src/jagd/technik.js';
import type { Runde } from '../src/jagd/runde.js';
import { OBEN } from '../src/jagd/tauchen.js';
import type { Lauffigur, Mensch, MenschZustand, Punkt, Punkt3 } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { ALIEN, DT, MENSCH, TAUCHEN } from '../src/jagd/werte.js';
import { PLAETZE, TOR, amPlatz, schwimmstick } from '../src/jagd/bots/schwimmer.js';
import { E, HAUS, fehlerhaft, gemeldet, greife as tippe, raeumeAus, rundeMitAlien, takte, zeige } from './jagd-hilfe.js';

const FILTER = DURCHGAENGE.find((d) => d.art === 'filter')!;
/** Stellt die Hand dorthin, ohne Weg. */
const hand = (r: Runde, { x, z }: Punkt): void => { zeige(r, { x, z }); Object.assign(r.welt.alien.hand, { x, y: ALIEN.schweben, z }); };
/** Ein Schwimmer, frei im Wasser. */
const schwimmer = (ort: Punkt3): Lauffigur => ({ ...neueLauffigur(ort), amBoden: false, zustand: 'taucht', taucht: { blase: 1, fisch: null, druck: 0, zuckt: 0 } });
function schwimme(f: Lauffigur, x: number, z: number, hoch: boolean, sekunden: number, jeTakt: (f: Lauffigur) => void = () => {}): { f: Lauffigur; vorfaelle: Vorfall[] } {
  const vorfaelle: Vorfall[] = [];
  for (let t = 0; t < sekunden - 1e-9; t += DT) { const s = menschSchritt(f, E(x, z, hoch), DT, HAUS); f = s.figur; vorfaelle.push(...s.vorfaelle); jeTakt(f); }
  return { f, vorfaelle };
}
function imBecken(ort: Punkt3): { r: Runde; f: Mensch } {
  const r = rundeMitAlien(), f = r.welt.menschen[0]!;
  raeumeAus(r);
  versetze(f, ort);
  for (const m of r.welt.menschen.slice(1)) versetze(m, { x: 5, y: 0, z: 27 });
  zeige(r, { x: 20, z: 5 });
  takte(r, 1);
  return { r, f };
}

test('Durch beide Wasserhäute läuft man ohne Knopf hinein und wieder hinaus; drinnen bildet sich die Blase', () => {
  for (const [name, h] of Object.entries(WASSERHAUT)) {
    const x = (h.x0 + h.x1) / 2, rein = schwimme(neueLauffigur({ x, y: h.y0, z: BECKEN.z0 - 0.8 }), 0, 1, false, 1.2);
    assert.ok(rein.f.taucht && imWasser(rein.f), `${name}: nicht im Wasser bei ${rein.f.x} ${rein.f.y} ${rein.f.z}`);
    assert.equal(rein.f.taucht!.blase, 1);
    assert.deepEqual(rein.vorfaelle.filter((v) => v.art === 'wasserhaut'), [{ art: 'wasserhaut', hinein: true }]);
    const raus = schwimme(rein.f, 0, -1, false, 3);
    assert.ok(!raus.f.taucht && raus.f.z < BECKEN.z0, `${name}: kommt nicht hinaus, hängt bei ${raus.f.x} ${raus.f.y} ${raus.f.z}`);
    assert.deepEqual(raus.vorfaelle.filter((v) => v.art === 'wasserhaut'), [{ art: 'wasserhaut', hinein: false }]);
  }
});

test('Überall sonst hält das Glas, von innen wie von außen', () => {
  for (let x = BECKEN.x0 + 0.5; x < BECKEN.x1 - 0.4; x += 0.3) {
    const haut = Object.values(WASSERHAUT).some((h) => x > h.x0 - 0.15 && x < h.x1 + 0.15);
    if (haut) continue;
    for (const y of [1, 4, 8]) if (istFrei(x, y, 58.6, HAUS)) assert.ok(schwimme(schwimmer({ x, y, z: 58.6 }), 0, -1, false, 1.5).f.taucht, `hinaus bei ${x} ${y}`);
    if (istFrei(x, 0, 57.2, HAUS)) assert.ok(!schwimme(neueLauffigur({ x, y: 0, z: 57.2 }), 0, 1, false, 1).f.taucht, `hinein bei ${x}`);
  }
});

test('Knopf gehalten geht es hinauf bis unter den Spiegel, losgelassen sinkt man langsam bis auf den Kies und geht dort', () => {
  const start = schwimmer({ x: 54, y: 2, z: 59.5 }), oben = schwimme(start, 0, 0, true, 6).f;
  assert.ok(Math.abs(oben.y - OBEN) < 1e-6 && oben.y + MENSCH.hoehe <= WASSERSPIEGEL + 1e-6, `${oben.y}`);
  const eins = schwimme(start, 0, 0, true, 1).f.y - 2, runter = 2 - schwimme(start, 0, 0, false, 1).f.y;
  assert.ok(eins > 2 * runter && runter > 0.3, `hinauf ${eins}, hinab ${runter}`);
  const unten = schwimme(start, 0, 0, false, 5).f;
  assert.ok(unten.amBoden && unten.y === 0 && unten.zustand === 'steht');
  const weg = (f: Lauffigur): number => schwimme(f, 1, 0, false, 1).f.x - f.x;
  assert.ok(weg(unten) < weg(start) && weg(start) < MENSCH.tempo, 'Auf dem Kies geht es langsamer als im Schwimmen, und das langsamer als an Land');
});

test('Man schwimmt überallhin, steckt nirgends, und niemand fällt aus dem Becken', () => {
  let keim = 7;
  const zufall = (): number => (keim = (keim * 48271) % 2147483647) / 2147483647;
  for (let n = 0; n < 40; n++) {
    let f = schwimmer({ x: 54 + 6 * zufall(), y: 2 + 6 * zufall(), z: 58.5 + zufall() }), x = 0, z = 0, hoch = false;
    for (let t = 0; t < 400; t++) {
      if (t % 20 === 0) { const w = zufall() * 2 * Math.PI; x = Math.sin(w); z = Math.cos(w); hoch = zufall() < 0.5; }
      f = menschSchritt(f, E(x, z, hoch), DT, HAUS).figur;
      if (!f.taucht) break;
      assert.ok(imWasser(f) && f.y <= OBEN + 1e-6, `${f.x} ${f.y} ${f.z}`);
      const in_ = FEST.find((k) => stehtImWeg(k, f.y, MENSCH.stufe) && kreisGegen(f.x, f.z, MENSCH.radius - 0.02, k));
      assert.equal(in_?.id, undefined, `steckt in ${in_?.id} bei ${f.x} ${f.y} ${f.z}`);
    }
  }
});

test('Wer am Rand von Wrack, Sims oder Höhle hinabsinkt, rutscht daneben und steckt nie darin', () => {
  for (const [x, y, z] of [[54.72, 2.2, 61.2], [56.4, 2.2, 60.4], [50.75, 7, 62.5], [49, 7, 61.25], [49, 3.5, 59.85]] as const) for (const [lx, lz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]] as const)
    schwimme(schwimmer({ x, y, z }), lx, lz, false, 4, (f) => assert.equal(fehlerhaft(f, [], HAUS), null));
});

test('Neben keiner Kiste ist ein Spalt, in dem man beim Hinabsinken klemmt', () => {
  const [hoehle] = UNTERWASSERKISTEN;
  assert.deepEqual([HOEHLENECKE.x1, HOEHLENECKE.z0, HOEHLENECKE.hoehe], [hoehle!.x + KASTENMASS.b / 2, hoehle!.z - KASTENMASS.t / 2, KASTENMASS.h], 'der Stein hinter der Kiste ist so groß wie sie');
  for (const k of UNTERWASSERKISTEN) for (let dx = -1; dx <= 1; dx += 0.1) for (let dz = -1; dz <= 1; dz += 0.1) {
    const p = { x: k.x + dx, y: k.y + 0.75, z: k.z + dz };
    if (!istFrei(p.x, p.y, p.z, HAUS) || !imWasser(p)) continue;
    schwimme(schwimmer(p), 0, 0, false, 1.5, (f) => assert.equal(fehlerhaft(f, [], HAUS), null, `${p.x} ${p.z}`));
  }
});

test('Zu jeder Kiste ist Platz, und die Höhle hat einen Mund, durch den man schwimmt', () => {
  for (const k of UNTERWASSERKISTEN) assert.ok(KAESTEN.some((e) => e.x === k.x && e.y === k.y && e.z === k.z), 'Kiste fehlt');
  const { mund } = RIFFHOEHLE, drin = schwimme(schwimmer({ x: 53.2, y: 0.3, z: (mund.z0 + mund.z1) / 2 }), -1, 0, false, 2).f;
  assert.ok(drin.x < RIFFHOEHLE.x1 - 0.6, `${drin.x}`);
  const sims = schwimme(schwimmer({ x: 49.6, y: RIFFSIMS.hoehe + 1, z: 62.4 }), 0, 0, false, 3).f;
  assert.ok(sims.amBoden && Math.abs(sims.y - RIFFSIMS.hoehe) < 1e-6);
});

test('An jeder Kiste und am Filter lässt sich arbeiten, auch schwebend; ein Druck auf den Stick, und man treibt weiter', () => {
  for (const k of UNTERWASSERKISTEN) {
    const nr = KAESTEN.find((e) => e.x === k.x && e.z === k.z)!.nr, ort = [[0.9, 0], [0, -0.85], [-0.9, 0], [0, 0.85]].map(([dx, dz]) => ({ x: k.x + dx!, y: k.y, z: k.z + dz! })).find((p) => istFrei(p.x, p.y + 0.01, p.z, HAUS) && imWasser(p))!;
    const { r, f } = imBecken(ort);
    Object.assign(r.welt.kaesten[nr]!, { zustand: 'zu', riegel: 2, auf: 0 });
    assert.ok(r.handeln(f.sitz, { art: 'tun' }), `Kiste ${nr}`);
    takte(r, 5);
    assert.deepEqual([f.zustand, f.tutAn], ['knackt', { art: 'kasten', nr }]);
  }
  const { r, f } = imBecken(FILTER.a), s = r.welt.durchgaenge[FILTER.nr]!;
  Object.assign(s, { zustand: 'verriegelt', drin: true, auf: 0, riegel: 2, entdeckt: true });
  Object.assign(f, FILTER.a);
  r.welt.schluessel.da = r.welt.schluessel.noetig;
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  const y = f.y;
  takte(r, 20);
  assert.ok(f.zustand === 'knackt' && Math.abs(f.y - y) < 1e-6, `${f.zustand} ${f.y}`);
  r.handeln(f.sitz, { art: 'laufen', x: -1, z: 0, springen: false });
  takte(r, 5);
  assert.deepEqual([f.zustand as MenschZustand, f.tutAn], ['taucht', null]);
});

test('Durch den offenen Filter ist man frei, ohne Gartentor', () => {
  const { r, f } = imBecken({ x: FILTERKLAPPE.x, y: FILTER.a.y, z: 62.6 });
  Object.assign(r.welt.durchgaenge[FILTER.nr]!, { zustand: 'offen', drin: true });
  Object.assign(f, { x: FILTERKLAPPE.x, y: FILTER.a.y, z: 62.9 });
  r.handeln(f.sitz, { art: 'laufen', x: 0, z: 1, springen: false });
  for (let i = 0; i < 120 && f.ort === 'haus'; i++) r.schritt();
  assert.equal(f.ort, 'frei');
  assert.ok(gemeldet(r, 'ausbruch').some((e) => e.durchgang === FILTER.nr) && gemeldet(r, 'entkommen').length === 1);
});

test('Die Fische ziehen feste Runden durch freies Wasser und kommen einander nie in die Quere', () => {
  for (let zeit = 0; zeit < 140; zeit += 0.1) {
    const alle = Array.from({ length: REITFISCHE }, (_, nr) => fischlage(nr, zeit));
    for (const [nr, p] of alle.entries()) {
      assert.ok(p.x > WASSER.x0 + 0.6 && p.x < WASSER.x1 - 0.6 && p.z > WASSER.z0 + 0.5 && p.z < WASSER.z1 - 0.5 && p.y > 0.7 && p.y < WASSERSPIEGEL - 0.7, `Fisch ${nr} bei ${p.x} ${p.y} ${p.z}`);
      assert.ok(istFrei(p.x, p.y - 0.5, p.z, HAUS, 0.5), `Fisch ${nr} steckt bei ${p.x.toFixed(2)} ${p.y.toFixed(2)} ${p.z.toFixed(2)}`);
      for (const q of alle.slice(nr + 1)) assert.ok(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > 1.2, `${nr} zu nah bei ${zeit}`);
    }
  }
});

test('Reiten: festhalten, gut doppelt so schnell, kurz getippt loslassen, und der Fisch schwimmt zu seiner Runde zurück', () => {
  const { r, f } = imBecken({ x: 55, y: 3, z: 59.5 }), p = fischlage(1, r.welt.zeit);
  Object.assign(f, { x: p.x, y: p.y - TAUCHEN.mitte, z: p.z });
  assert.ok(r.handeln(f.sitz, { art: 'tun' }));
  assert.equal(r.welt.fische[1]!.reiter, f.id);
  Object.assign(f, { x: 52.8, y: 4, z: 59.4, vx: 0, vy: 0, vz: 0 });
  r.handeln(f.sitz, { art: 'laufen', x: 1, z: 0, springen: true });
  takte(r, 20);
  const von = { ...f };
  assert.ok(f.y > 5 && f.zustand === 'haengt_am_fisch');
  r.handeln(f.sitz, { art: 'laufen', x: 1, z: 0, springen: false });
  takte(r, 10);
  assert.ok((f.x - von.x) / (10 * DT) > 2 * TAUCHEN.tempo && f.taucht!.fisch === 1, 'Loslassen nach langem Halten wirft nicht ab');
  r.handeln(f.sitz, { art: 'laufen', x: 0, z: 0, springen: true }); takte(r, 2);
  r.handeln(f.sitz, { art: 'laufen', x: 0, z: 0, springen: false }); takte(r, 2);
  assert.ok(f.taucht!.fisch === null && r.welt.fische[1]!.reiter === null && r.welt.fische[1]!.los !== null);
  assert.deepEqual(gemeldet(r, 'fisch').map((e) => e.was), ['auf', 'ab']);
  takte(r, Math.ceil((TAUCHEN.fisch.dauer.bis + 0.5) / DT));
  assert.equal(r.welt.fische[1]!.los, null);
});

test('Am Fisch hat er keine Hand frei, auch nicht neben einer Kiste', () => {
  const k = UNTERWASSERKISTEN[1]!, nr = KAESTEN.find((e) => e.x === k.x && e.z === k.z)!.nr, { r, f } = imBecken({ x: k.x, y: 0, z: k.z - 0.85 });
  Object.assign(r.welt.kaesten[nr]!, { zustand: 'zu', riegel: 2, auf: 0 });
  f.taucht!.fisch = 0;
  Object.assign(r.welt.fische[0]!, { reiter: f.id });
  assert.equal(r.handeln(f.sitz, { art: 'tun' }), false);
  assert.equal(f.tutAn, null);
});

test('Eine Qualle zu berühren tut weh: Er zuckt, verliert Fisch und Schloss, und das Alien hört es', () => {
  const { r, f } = imBecken({ x: 58, y: 7, z: 61 });
  f.taucht!.fisch = 2; r.welt.fische[2]!.reiter = f.id;
  const q = quallenlage(3, r.welt.zeit + DT);
  Object.assign(f, { x: q.x, y: q.y - TAUCHEN.mitte + 0.2, z: q.z });
  takte(r, 1);
  assert.ok(f.zustand === 'elektrisiert' && f.taucht!.fisch === null && r.welt.fische[2]!.reiter === null);
  assert.ok(gemeldet(r, 'stromschlag').length === 1 && gemeldet(r, 'laerm').length >= 1);
  takte(r, Math.ceil(TAUCHEN.qualle.zuckt / DT) + 1);
  assert.notEqual(f.zustand, 'elektrisiert');
});

test('Zwischen den Quallen ist immer wieder eine Lücke zum Filter', () => {
  const frei = (t: number): boolean => Array.from({ length: 12 }, (_, i) => ({ x: FILTERKLAPPE.x, y: FILTERKLAPPE.y, z: QUALLENFELD.z0 - 0.8 + i * 0.3 })).every((p, i) => Array.from({ length: QUALLENFELD.anzahl }, (_, nr) => quallenlage(nr, t + (i * 0.3) / TAUCHEN.tempo)).every((q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z) > TAUCHEN.qualle.radius));
  let zu = 0, laengste = 0, offen = 0;
  for (let t = 0; t < 300; t += 0.1) { if (frei(t)) { offen++; zu = 0; } else laengste = Math.max(laengste, zu += 0.1); }
  assert.ok(laengste < 10 && offen / 3000 > 0.15 && offen / 3000 < 0.85, `längste Wartezeit ${laengste.toFixed(1)} s, offen ${(offen / 30).toFixed(0)} %`);
});

test('Die Hand ist im Wasser halb so schnell, und sie packt in jeder Höhe, aber nicht durch die Scheibe', () => {
  for (const y of [0, 4, 9]) {
    const { r, f } = imBecken({ x: 55, y, z: 59.5 });
    hand(r, { x: 59, z: 59.5 });
    for (let i = 0; i < 200 && f.zustand !== 'zappelt'; i++) { Object.assign(f, { x: 55, y, z: 59.5, vx: 0, vy: 0, vz: 0 }); if (i % 30 === 0) tippe(r, f); r.schritt(); }
    assert.equal(f.zustand, 'zappelt', `Höhe ${y}`);
  }
  const { r, f } = imBecken({ x: 55, y: 1, z: 58.3 });
  hand(r, { x: 55, z: 57.2 });
  for (let i = 0; i < 20; i++) { Object.assign(f, { x: 55, y: 1, z: 58.3 }); r.handeln(r.welt.alien.sitz, { art: 'greifen', x: 55, z: 57.2 }); r.schritt(); }
  assert.notEqual(f.zustand, 'zappelt');
  const weg = (von: Punkt3, z: number): number => { const { r } = imBecken({ x: 55, y: 1, z: 63 }); hand(r, von); zeige(r, { x: von.x - 7, z }); takte(r, 16); return von.x - r.welt.alien.hand.x; };
  const nass = weg({ x: 62, y: ALIEN.schweben, z: 59.5 }, 59.5), trocken = weg({ x: 50, y: ALIEN.schweben, z: 30 }, 30);
  assert.ok(nass < 0.65 * trocken && nass > 0.3 * trocken, `${nass} gegen ${trocken}`);
});

test('In der Höhle sieht die Hand ihn erst dicht davor', () => {
  const p = { x: 49, y: 0, z: 62 };
  assert.ok(gedeckt({ x: 56, z: 62 }, p) && !gedeckt({ x: 50.5, z: 62 }, p));
});

test('Haut die Faust an die Scheibe, treibt eine Druckwelle alle darin davon; draußen wie sonst', () => {
  const { r, f } = imBecken({ x: 55, y: 1.5, z: 59 });
  hand(r, { x: 55, z: 56.6 });
  Object.assign(f, { x: 55, y: 1.5, z: 59 });
  assert.ok(r.handeln(r.welt.alien.sitz, { art: 'schlag' }));
  for (let i = 0; i < 60 && gemeldet(r, 'druckwelle').length === 0; i++) { Object.assign(f, { x: 55, y: 1.5, z: 59 }); r.schritt(); }
  assert.ok(f.zustand === 'geworfen' && f.taucht);
  takte(r, 10);
  assert.ok(f.z > 59.8 && f.taucht, `${f.z}`);
  takte(r, 20);
  assert.equal(f.liegt, 0);
});

test('Geworfen im Wasser und durch eine Wasserhaut hinein: Er schwimmt danach weiter und steckt nirgends', () => {
  const werfen = (von: Punkt3, ziel: Punkt): Mensch => {
    const { r, f } = imBecken(von);
    hand(r, { x: von.x, z: von.z + (imWasser(von) ? 0.2 : -0.2) });
    for (let i = 0; i < 200 && f.zustand !== 'zappelt'; i++) { Object.assign(f, von, { vx: 0, vy: 0, vz: 0 }); if (i % 30 === 0) tippe(r, f); r.schritt(); }
    assert.equal(f.zustand, 'zappelt');
    takte(r, 20);
    zeige(r, ziel);
    assert.ok(r.handeln(r.welt.alien.sitz, { art: 'werfen' }));
    zeige(r, { x: 20, z: 5 });
    takte(r, 90);
    assert.ok(istFrei(f.x, f.y + 0.01, f.z, HAUS), `${f.x} ${f.y} ${f.z}`);
    return f;
  };
  const drin = werfen({ x: 55, y: 4, z: 59 }, { x: 62, z: 59 });
  assert.ok(drin.taucht && drin.zustand === 'taucht' && drin.x > 55.5, `${drin.zustand} ${drin.x}`);
  const hinein = werfen({ x: 57.8, y: 0, z: 56.4 }, { x: 57.8, z: 60 });
  assert.ok(hinein.taucht && imWasser(hinein), `${hinein.x} ${hinein.y} ${hinein.z}`);
});

test('Wer hinauskommt, hinterlässt nasse Spuren', () => {
  const { r, f } = imBecken({ x: 57.8, y: 0, z: 58.6 });
  r.handeln(f.sitz, { art: 'laufen', x: 0, z: -1, springen: false });
  takte(r, 40);
  assert.ok(!f.taucht && r.welt.spuren.filter((s) => s?.nass && s.z < BECKEN.z0).length >= 3);
});

test('Was die Figur unter Wasser trägt, geht ganz ans Gerät, und gleiche Eingaben rechnen dort dasselbe', () => {
  const a = schwimmer({ x: 55, y: 4, z: 59.5 }), b = JSON.parse(JSON.stringify(lauffigurVon(a))) as Lauffigur;
  assert.deepEqual(schwimme(a, 0.6, 0.5, true, 2).f, schwimme(b, 0.6, 0.5, true, 2).f);
});

test('Das Brett führt vom Tisch ohne Lücke bis an die obere Wasserhaut', () => {
  const x = (STEGBRETT.x0 + STEGBRETT.x1) / 2, { f } = schwimme(neueLauffigur({ x, y: STEGBRETT.hoehe, z: STEGBRETT.z0 + 0.3 }), 0, 1, false, 0.9);
  assert.ok(f.taucht && f.y > STEGBRETT.hoehe - 0.5);
});

test('Der freie Weg im Becken endet an Glas, Kies, Spiegel, Riff und Wrack, und durch den Mund geht er in die Höhle', () => {
  const nah = (ist: number, soll: number): void => assert.ok(Math.abs(ist - soll) < 1e-6, `${ist} statt ${soll}`), m = { x: 55, y: 4, z: 59.5 };
  nah(freierWeg(m, { x: 55, y: 4, z: 50 }), 59.5 - WASSER.z0);
  nah(freierWeg(m, { x: 55, y: -4, z: 59.5 }, 0.3), 3.7);
  nah(freierWeg(m, { x: 55, y: 20, z: 59.5 }), WASSERSPIEGEL - 4);
  nah(freierWeg(m, { x: 57, y: 4, z: 59.5 }), 2);
  nah(freierWeg({ x: 55, y: 4, z: 62.5 }, { x: 40, y: 4, z: 62.5 }), 55 - RIFFSIMS.x1);
  nah(freierWeg({ x: 60, y: 1, z: 62.2 }, { x: 50, y: 1, z: 62.2 }), 60 - 58);
  nah(freierWeg({ x: 54, y: 1, z: 62 }, { x: 49, y: 1, z: 62 }), 5);
  nah(freierWeg({ x: 54, y: 1, z: 60.6 }, { x: 49, y: 1, z: 60.6 }), 54 - RIFFHOEHLE.x1);
  nah(freierWeg({ x: 49, y: 1, z: 62 }, { x: 49, y: 6, z: 62 }, 0.2), RIFFHOEHLE.hoch - 1.2);
});

// ---------------------------------------------------------------- Computergegner

test('Computergegner: Von überall im Becken findet er zu jedem Platz und zurück zur Wasserhaut, auch durch die Quallen', () => {
  for (const von of [...PLAETZE, TOR, { x: 48.5, y: 9, z: 58.5 }, { x: 63, y: 1, z: 63 }, { x: 51, y: 4, z: 59 }, { x: 62, y: 9.5, z: 62 }]) for (const ziel of [...PLAETZE, TOR]) {
    let f = schwimmer(von), t = 0;
    for (; t < 40 && !amPlatz(f, ziel); t += DT) { const s = schwimmstick(f, ziel, t); f = menschSchritt(f, E(s.x, s.z, s.springen), DT, HAUS).figur; }
    assert.ok(amPlatz(f, ziel), `von ${von.x} ${von.y} ${von.z} nach ${ziel.x} ${ziel.y} ${ziel.z}: hängt bei ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`);
  }
});

/** Ein Bot allein im Haus; die Hand liegt still im Schlafzimmer. */
function botrunde(saat: number): { r: Runde; f: Mensch } {
  const r = rundeMitAlien(1, saat), f = r.welt.menschen[0]!;
  versetze(f, { x: 56, y: 0, z: 50 });
  r.setzeBot(f.sitz, true);
  return { r, f };
}
function bisZu(r: Runde, sekunden: number, fertig: () => boolean): boolean {
  for (let t = 0; t < sekunden && !r.vorbei; t += DT) { if (r.welt.takt % 20 === 0) zeige(r, { x: 20, z: 5 }); r.welt.pannen.length = 0; r.schritt(); if (fertig()) return true; }
  return false;
}
test('Computergegner holen die Schlüssel aus den Kisten unter Wasser und kommen wieder heraus', () => {
  for (const [i, k] of UNTERWASSERKISTEN.entries()) {
    const { r, f } = botrunde(11 + i), nr = KAESTEN.find((e) => e.x === k.x && e.z === k.z)!.nr;
    for (const s of r.welt.kaesten) Object.assign(s, s.nr === nr ? { zustand: 'zu', auf: 0, riegel: 2 } : { zustand: 'leer' });
    r.welt.schluessel.noetig = 5;
    assert.ok(bisZu(r, 120, () => r.welt.kaesten[nr]!.zustand === 'offen'), `Kiste ${nr}: ${f.zustand} bei ${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.z.toFixed(1)}`);
    // Jetzt steht das nächste in der Küche.
    Object.assign(r.welt.kaesten[3]!, { zustand: 'zu', auf: 0, riegel: 2 });
    assert.ok(bisZu(r, 60, () => !f.taucht), `kommt nicht heraus, hängt bei ${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.z.toFixed(1)}`);
  }
});

test('Computergegner fliehen durch den Filter', () => {
  const { r, f } = botrunde(21);
  for (const s of r.welt.durchgaenge) if (DURCHGAENGE[s.nr]!.hinaus) s.zustand = s.nr === FILTER.nr ? 'verriegelt' : 'zu';
  for (const s of r.welt.durchgaenge) s.entdeckt = true;
  r.welt.werkzeuge = [{ art: 'kiesel', farbe: 0, x: 0, y: 0, z: 0, gesehen: true, da: true }];
  r.welt.schluessel.da = r.welt.schluessel.noetig;
  assert.ok(bisZu(r, 150, () => f.ort === 'frei'), `${f.zustand} bei ${f.x.toFixed(1)} ${f.y.toFixed(1)} ${f.z.toFixed(1)}`);
});

test('Das Alien als Computergegner greift ins Wasser und holt einen heraus', () => {
  let gefangen = 0;
  for (let saat = 1; saat <= 5; saat++) {
    const r = rundeMitAlien(1, saat), f = r.welt.menschen[0]!;
    versetze(f, { x: 55, y: 3, z: 60 });
    Object.assign(r.welt.alien.hand, { x: 56, z: 53 });
    zeige(r, { x: 56, z: 53 });
    r.setzeBot(0, true);
    for (let i = 0; i < 30 / DT && f.zustand !== 'zappelt'; i++) { r.welt.pannen.length = 0; r.schritt(); }
    if (f.zustand === 'zappelt') gefangen++;
  }
  assert.ok(gefangen >= 4, `${gefangen} von 5`);
});

// ---------------------------------------------------------------- Obenauf

const KLETTERER: Lauffigur = { ...neueLauffigur({ x: KLETTERSTELLE.x, y: 0, z: 56.9 }) };
function hinauf(zieht = false): { f: Lauffigur; dauer: number } {
  let f = KLETTERER, t = 0;
  while (t < 20 && !(f.amBoden && f.y > 5)) { f = menschSchritt(f, { x: 0, z: 1, springen: false, ...(zieht && f.klettert && f.klettert.seit >= 0.5 ? { zieht: true } : {}) }, DT, HAUS).figur; t += DT; assert.equal(fehlerhaft(f, [], HAUS), null); }
  return { f, dauer: t };
}
test('Am dicken Kabel klettert man auf den Deckel; im Takt geht es schneller, und oben steht man frei', () => {
  const ohne = hinauf(), mit = hinauf(true);
  assert.ok(ohne.f.amBoden && Math.abs(ohne.f.y - DECKEL.hoehe) < 1e-6 && ohne.f.z > BECKEN.z0 - 0.05, `${ohne.f.y} ${ohne.f.z}`);
  assert.ok(ohne.dauer > 6 && ohne.dauer < 11 && mit.dauer < 0.8 * ohne.dauer, `${ohne.dauer} ${mit.dauer}`);
  // Auf dem Gitter kommt man überallhin, und mit einem Sprung nicht durch die Zimmerdecke.
  for (let w = 0; w < 2 * Math.PI; w += 0.4) { let f = ohne.f; for (let i = 0; i < 60; i++) { f = menschSchritt(f, E(Math.sin(w), Math.cos(w), i % 20 < 3), DT, HAUS).figur; assert.equal(fehlerhaft(f, [], HAUS), null); assert.ok(f.y + MENSCH.hoehe <= 12 + 1e-6, `${f.y}`); } }
});

test('Durch die Luke fällt man bis zum Wasserspiegel und schwimmt dann, hinter den Quallen und nah am Filter', () => {
  const { x0, x1, z0, z1 } = DECKEL.luke, oben: Lauffigur = { ...neueLauffigur({ x: x0 - 0.8, y: DECKEL.hoehe, z: (z0 + z1) / 2 }) };
  let f = oben, zuletzt = f.y;
  for (let i = 0; i < 40 && !f.taucht; i++) { f = menschSchritt(f, E(f.x < (x0 + x1) / 2 ? 1 : 0, 0), DT, HAUS).figur; assert.equal(fehlerhaft(f, [], HAUS), null); assert.ok(zuletzt - f.y < 1, 'kein Satz nach unten'); zuletzt = f.y; }
  assert.ok(f.taucht && f.liegt === 0 && imWasser(f) && f.z > QUALLENFELD.z1 - 0.2, `${f.y} ${f.z}`);
  assert.ok(Math.hypot(f.x - FILTERKLAPPE.x, f.z - FILTERKLAPPE.z) < 2);
  // Zurück hinauf geht es hier nicht: Der Spiegel liegt tiefer als das Gitter.
  f = schwimme(f, 0, 0, true, 3).f;
  assert.ok(f.taucht && Math.abs(f.y - OBEN) < 0.01);
});

test('Wie man auch durch die Luke springt: Nie steckt jemand im Filterkasten, höchstens steht er kurz darauf und schwimmt von dort weiter', () => {
  const { x0, x1, z0, z1 } = DECKEL.luke, k = FILTERKASTEN, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, r = MENSCH.radius - 0.01;
  // Am Rand darf ein Fuß so tief hängen wie überall sonst, die kleine Stufe in der Luft. Mit der Mitte ist er nie darin.
  const drin = (f: Punkt3): boolean => f.y < k.y1 - 1e-6 && f.y + MENSCH.hoehe > k.y0 + 1e-6 && ((f.x > k.x0 && f.x < k.x1 && f.z > k.z0) || f.y < k.y1 - MENSCH.stufeLuft) && Math.hypot(f.x - Math.max(k.x0, Math.min(k.x1, f.x)), f.z - Math.max(k.z0, Math.min(BECKEN.z1, f.z))) < r;
  let darauf = 0, davor = 0;
  for (const [ex, ez] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1], [mx, z0], [x0, mz], [x1, mz]] as const) for (let w = 0; w < 16; w++) for (const springt of [false, true]) {
    // Anlauf auf dem Gitter über diese Ecke, dann mit dem Stick in der Richtung weiter, erst sinkend, dann mit gedrücktem Knopf.
    const a = (w * Math.PI) / 8, dx = Math.sin(a), dz = Math.cos(a), start = { x: Math.max(BECKEN.x0 + 0.3, Math.min(BECKEN.x1 - 0.3, ex - dx * 1.2)), y: DECKEL.hoehe, z: Math.min(BECKEN.z1 - 0.3, ez - dz * 1.2) };
    let f: Lauffigur = { ...neueLauffigur(start) }, oben = false, nass = false; const was = `${ex} ${ez} ${w} ${springt}`;
    for (let i = 0; i < 7 / DT; i++) {
      const zurMitte = !f.taucht && i > 0.7 / DT, l = Math.hypot(mx - f.x, mz - f.z) || 1;
      f = menschSchritt(f, zurMitte ? E((mx - f.x) / l, (mz - f.z) / l) : E(dx, dz, springt && (f.taucht ? i % 60 < 20 : f.z > ez - 1)), DT, HAUS).figur;
      assert.equal(fehlerhaft(f, [], HAUS), null, was); assert.ok(!drin(f), `${was}: ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`);
      // Wer weiter nach Norden schwimmt, ist irgendwann durch eine Wasserhaut wieder draußen.
      if (nass && !f.taucht) break;
      nass ||= Boolean(f.taucht); oben ||= nass && f.amBoden && Math.abs(f.y - k.y1) < 1e-6;
    }
    assert.ok(nass, was);
    // Nach vorn kommt er immer herunter und ins Freie.
    if (f.taucht) f = schwimme(f, 0, -1, false, 1).f;
    assert.ok(f.z < k.z0 - MENSCH.radius + 0.01, was);
    if (oben) darauf++; else davor++;
  }
  assert.ok(darauf > 20 && davor > 20, `${darauf} auf dem Kasten, ${davor} davor`);
});

test('Zwei zugleich kommen durch den offenen Filter, einer davon eben erst vom Kasten herunter', () => {
  const { r, f } = imBecken({ ...FILTERPLATZ, z: 62.3 }), g = r.welt.menschen[1]!;
  Object.assign(r.welt.durchgaenge[FILTER.nr]!, { zustand: 'offen', drin: true });
  versetze(g, { x: 61.3, y: FILTERKASTEN.y1, z: 63.5 }); takte(r, 2);
  for (let i = 0; i < 300 && (f.ort === 'haus' || g.ort === 'haus'); i++) {
    for (const m of [f, g]) { const ab = m.y > FILTER.a.y + 0.4; r.handeln(m.sitz, { art: 'laufen', x: 0, z: ab ? (m.z > 62.6 ? -1 : 0) : 1, springen: m.y < FILTER.a.y - 0.1 }); }
    for (const m of [f, g]) if (m.taucht) m.taucht.zuckt = 0;
    r.schritt();
  }
  assert.deepEqual([f.ort, g.ort], ['frei', 'frei']);
});

test('Ein Bot, der durch die Luke auf dem Filter landet, kommt von dort zu jedem Platz', () => {
  for (const ziel of [TOR, ...PLAETZE]) {
    let f = schwimme({ ...neueLauffigur({ x: 61.2, y: FILTERKASTEN.y1, z: 63.5 }) }, 0, 0, false, 0.1).f, t = 0;
    while (t < 40 && !amPlatz(f, ziel)) { const s = schwimmstick(f, ziel, t); f = menschSchritt(f, E(s.x, s.z, s.springen), DT, HAUS).figur; t += DT; }
    assert.ok(amPlatz(f, ziel), `${ziel.x} ${ziel.y} ${ziel.z}: ${f.x.toFixed(2)} ${f.y.toFixed(2)} ${f.z.toFixed(2)}`);
  }
});

test('Wer über den Rand läuft, fällt vor das Becken und steckt nirgends', () => {
  let f: Lauffigur = { ...neueLauffigur({ x: 53, y: DECKEL.hoehe, z: 58.2 }) };
  for (let i = 0; i < 80; i++) { f = menschSchritt(f, E(0, i < 20 ? -1 : 0), DT, HAUS).figur; assert.equal(fehlerhaft(f, [], HAUS), null); }
  assert.ok(f.amBoden && f.y < 3 && !f.taucht, `${f.y}`);
});

test('Das Alien greift ihn am Kabel und oben auf dem Deckel, und darunter den Schwimmer genauso', () => {
  for (const [wo, ort, von] of [['oben', { x: 56, y: DECKEL.hoehe, z: 61 }, { x: 56, z: 50 }], ['oben, von drinnen', { x: 52, y: DECKEL.hoehe, z: 60 }, { x: 57, z: 61 }], ['am Kabel', { x: KLETTERSTELLE.x, y: 6, z: KLETTERSTELLE.z - 0.45 }, { x: 55, z: 50 }], ['im Wasser', { x: 56, y: OBEN, z: 60 }, { x: 59, z: 60 }]] as const) {
    const { r, f } = imBecken(ort);
    hand(r, von);
    for (let i = 0; i < 240 && f.zustand !== 'zappelt'; i++) { Object.assign(f, ort, { vx: 0, vy: 0, vz: 0, amBoden: wo.startsWith('oben') }); if (i % 30 === 0) tippe(r, f); r.schritt(); }
    assert.equal(f.zustand, 'zappelt', wo);
  }
});

test('Ein Computergegner, der oben auf dem Deckel einspringt, kommt wieder herunter', () => {
  const { r, f } = imBecken({ x: 54, y: DECKEL.hoehe, z: 61 });
  r.setzeBot(f.sitz, true);
  for (let i = 0; i < 400 && f.y > 5; i++) r.schritt();
  assert.ok(f.y < 5 || f.taucht, `${f.x} ${f.y} ${f.z}`);
});
