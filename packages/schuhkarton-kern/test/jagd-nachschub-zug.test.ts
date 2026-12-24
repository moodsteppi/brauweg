import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUTOMAT, BAHNHOF, GLEIS_LAENGE, KNOPF_PLAETZE, WAGENMASS, gleisOrt, istFrei, zugFlaechen } from '../src/jagd/arena.js';
import { menschSchritt, umfeldFuer } from '../src/jagd/bewegung.js';
import { automatMit } from '../src/jagd/nachschub/automat.js';
import { zugMit, zugSchritt } from '../src/jagd/nachschub/zug.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Eingabe, Ereignis, Kontext, Lauffigur, Mensch, NachschubWeg, Regelteil, Sicht, Teil, TeilArt } from '../src/jagd/typen.js';
import { beweglicheFlaechen, entferneTeil, legeTeil, versetze } from '../src/jagd/welt.js';
import { AUTOMATWERTE, DT, KLAPPE, MENSCH, RUNDE, TEIL, ZUG, istGross, istKlein } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, runde, takte } from './jagd-hilfe.js';

// ---------------------------------------------------------------- Bühne

/**
 * Stellvertreter für lager.ts: hebt nur auf und führt sonst nichts. So prüft die Datei Zug und Automat für sich, egal was das
 * echte Lager gerade liefert.
 */
const stellvertreter = (): Regelteil => ({
  name: 'lager',
  start: () => {},
  schritt: (k) => {
    for (const f of k.welt.menschen) for (const t of [...k.welt.teile]) {
      if (!inReichweite(f, t, TEIL.reichweite)) continue;
      if (t.art === 'knopf' && f.knoepfe < TEIL.hoechstensKnoepfe) { entferneTeil(k.welt, t.id); f.knoepfe++; }
      else if (istKlein(t.art) && f.tasche.length < TEIL.taschenplaetze) { entferneTeil(k.welt, t.id); f.tasche.push(t.art); }
    }
  },
  handeln: (k, sitz, a) => {
    const f = k.welt.menschen.find((m) => m.sitz === sitz)!;
    const t = k.welt.teile.find((x) => istGross(x.art) && inReichweite(f, x, TEIL.reichweiteTun));
    if (a.art !== 'tun' || !t || f.haende || !istGross(t.art)) return false;
    entferneTeil(k.welt, t.id);
    f.haende = t.art;
    return true;
  },
  sicht: () => null,
});
const inReichweite = (f: Mensch, t: Teil, weit: number): boolean => Math.hypot(f.x - t.x, f.z - t.z) <= weit && Math.abs(f.y - t.y) <= TEIL.reichweiteHoehe;

const REIHE: readonly TeilArt[] = ['brett', 'schnur', 'klammer', 'klebeband'];
type Ziehen = (k: Kontext, weg: NachschubWeg) => TeilArt | null;
const derReihe = (): Ziehen => { let i = 0; return () => REIHE[i++ % REIHE.length]!; };

interface Buehne { r: Runde; k: Kontext; wer: Mensch[] }
/** Eine echte Runde, in der nur das Lager ein anderes ist. Klappen und Tasche schweigen. */
function buehne(menschen: 1 | 2 | 3 = 1, ziehe: Ziehen = derReihe(), startwert = 7): Buehne {
  const r = runde(menschen, startwert);
  const angemeldet = [...(r as unknown as { vor: { teil: Regelteil; k: Kontext }[] }).vor, ...(r as unknown as { nach: { teil: Regelteil; k: Kontext }[] }).nach];
  r.welt.teile = [];
  for (const w of r.welt.nachschub.zug.wagen) w.teil = null;
  r.welt.nachschub.automat = { angebot: [], arbeitet: null };
  const stumm = (name: string): Regelteil => ({ name, start: () => {}, schritt: () => {}, handeln: () => false, sicht: () => null });
  const neu: Record<string, Regelteil> = { lager: stellvertreter(), klappen: stumm('klappen'), tasche: stumm('tasche'), zug: zugMit(ziehe)(), automat: automatMit(ziehe)() };
  for (const a of angemeldet) if (neu[a.teil.name]) { a.teil = neu[a.teil.name]!; a.teil.start(a.k); }
  return { r, k: angemeldet[0]!.k, wer: r.welt.menschen };
}
const bis = (r: Runde, wann: () => boolean, hoechstens = 2000): number => {
  let n = 0;
  while (!wann()) { assert.ok(n++ < hoechstens, 'es geschah nicht'); r.schritt(); }
  return n;
};
const ereignisse = <A extends Ereignis['art']>(k: Kontext, art: A, seit = 0): Extract<Ereignis, { art: A }>[] =>
  k.ereignisseSeit(seit).filter((e): e is Extract<Ereignis, { art: A }> => e.art === art);
const nah = (a: number, b: number, weit = 1e-6): void => assert.ok(Math.abs(a - b) <= weit, `${a} statt ${b}`);
const laufe = (r: Runde, sitz: number, x: number, z: number, springen = false): void => { r.handeln(sitz, { art: 'laufen', x, z, springen }); };
const aufWagen = (r: Runde, f: Mensch, nr: number): void => {
  const w = zugFlaechen(r.welt.nachschub.zug).find((x) => x.id === `wagen-${nr}`)!;
  versetze(f, { x: w.x, y: WAGENMASS.h, z: w.z });
};

// ---------------------------------------------------------------- Zug: fahren

test('Zug: hält alle 40 s für 5 s genau am Bahnhof und fährt dazwischen höchstens 3 m/s', () => {
  const { r } = buehne();
  const { zug } = r.welt.nachschub;
  const an: number[] = [], ab: number[] = [];
  let vorher = zug.zustand, schnellste = 0;
  for (let i = 0; i < 290 / DT; i++) {
    r.schritt();
    const z = r.welt.nachschub.zug, tempo = (z.strecke - z.vorher) / DT;
    schnellste = Math.max(schnellste, tempo);
    assert.ok(tempo >= 0 && tempo <= ZUG.tempo + 1e-6, `${tempo}`);
    if (z.zustand !== vorher) (z.zustand === 'haelt' ? an : ab).push(r.welt.zeit);
    if (z.zustand === 'haelt') { nah(gleisOrt(z.strecke).x, BAHNHOF.x); nah(gleisOrt(z.strecke).z, BAHNHOF.z); }
    vorher = z.zustand;
  }
  nah(schnellste, ZUG.tempo);
  assert.equal(an.length, 7);
  an.slice(1).forEach((t, i) => nah(t - an[i]!, ZUG.haltAlle, DT + 1e-6));
  an.slice(0, -1).forEach((t, i) => nah(ab[i + 1]! - t, ZUG.haltDauer, DT + 1e-6));
});

test('Zug: fährt weich an und bremst weich, damit niemand auf dem Wagen einen Ruck bekommt', () => {
  const { r } = buehne();
  let tempo = 0;
  for (let i = 0; i < 1000; i++) {
    r.schritt();
    const { strecke, vorher } = r.welt.nachschub.zug, neu = (strecke - vorher) / DT;
    assert.ok(Math.abs(neu - tempo) <= 0.16, `bei ${r.welt.zeit}: ${tempo} auf ${neu}`);
    tempo = neu;
  }
});

test('Zug: `bis` nennt schon bei der Abfahrt die richtige Ankunft', () => {
  const { r } = buehne();
  const z = r.welt.nachschub.zug;
  bis(r, () => z.zustand === 'faehrt');
  const angesagt = z.bis;
  bis(r, () => z.zustand === 'haelt');
  nah(r.welt.zeit, angesagt);
});

test('Zug: im Endspurt hält er nach jeder Runde statt nach jeder zweiten', () => {
  const { r } = buehne();
  bis(r, () => r.welt.uhr.phase === 'endspurt', 7000);
  const z = r.welt.nachschub.zug, an: number[] = [];
  let vorher = z.zustand;
  while (!r.vorbei) { r.schritt(); if (z.zustand === 'haelt' && vorher !== 'haelt') an.push(z.strecke); vorher = z.zustand; }
  assert.ok(an.length >= 2, `${an.length}`);
  an.slice(1).forEach((s, i) => nah(s - an[i]!, GLEIS_LAENGE));
});

test('Zug: hebt das Alien einen Wagen, steht er sofort 8 s, auch wenn es ihn gleich wieder absetzt', () => {
  const { r } = buehne();
  const z = r.welt.nachschub.zug;
  takte(r, 300);
  z.wagen[1]!.gehoben = true;
  r.schritt();
  assert.equal(z.zustand, 'gestoppt');
  assert.equal(z.strecke, z.vorher);
  const steht = z.strecke, seit = r.welt.zeit;
  z.wagen[1]!.gehoben = false;
  bis(r, () => z.zustand === 'faehrt');
  nah(r.welt.zeit - seit, ZUG.gestoppt, DT);
  assert.equal(z.strecke, steht);
  bis(r, () => z.zustand === 'haelt');
  nah(gleisOrt(z.strecke).x, BAHNHOF.x);
});

test('Zug: solange ein Wagen in der Hand hängt, fährt er nicht ohne ihn los', () => {
  const { r } = buehne();
  const z = r.welt.nachschub.zug;
  takte(r, 300);
  z.wagen[0]!.gehoben = true;
  takte(r, 12 / DT);
  assert.equal(z.zustand, 'gestoppt');
  z.wagen[0]!.gehoben = false;
  takte(r, 2);
  assert.equal(z.zustand, 'faehrt');
});

test('Zug: wer unter dem abgesetzten Wagen steht, steht danach frei daneben, statt zwischen zwei Wagen zu klemmen', () => {
  for (let halt = 110; halt < 790; halt += 17) for (const nr of [0, 1, 2]) for (const laengs of [-0.3, 0, 0.3]) for (const quer of [-0.2, 0.2]) {
    const { r, wer: [f] } = buehne(1, () => null);
    // Den Zug an diese Stelle setzen, statt hinzufahren: Es sind über 700 Fälle.
    const z = r.welt.nachschub.zug;
    Object.assign(z, { strecke: halt / 7.5, vorher: halt / 7.5, zustand: 'gestoppt', bis: 5 });
    z.wagen[nr]!.gehoben = true;
    r.schritt();
    const g = gleisOrt(z.strecke - nr * WAGENMASS.abstand), vor = { x: Math.sin(g.winkel), z: Math.cos(g.winkel) };
    versetze(f!, { x: g.x + vor.x * laengs + vor.z * quer, y: 0, z: g.z + vor.z * laengs - vor.x * quer });
    z.wagen[nr]!.gehoben = false;
    takte(r, 2);
    assert.equal(fehlerhaft(f!, beweglicheFlaechen(r.welt)), null, `${halt} ${nr} ${laengs} ${quer}`);
    assert.ok(Math.hypot(f!.x - g.x, f!.z - g.z) < 2, 'gleich daneben, nicht irgendwo');
  }
});

// ---------------------------------------------------------------- Zug: Ladung

test('Zug: steht beladen da, die Teile fahren oben auf ihrem Wagen mit', () => {
  const { r } = buehne();
  r.schritt();
  assert.equal(r.welt.teile.filter((t) => t.wagen !== null).length, ZUG.wagen);
  for (let i = 0; i < 700; i++) {
    r.schritt();
    for (const w of zugFlaechen(r.welt.nachschub.zug).filter((f) => f.id !== 'lok')) {
      const nr = Number(w.id.slice(-1)), t = r.welt.teile.find((x) => x.id === r.welt.nachschub.zug.wagen[nr]!.teil)!;
      assert.deepEqual([t.x, t.y, t.z, t.wagen], [w.x, w.y, w.z, nr]);
    }
  }
});

test('Zug: pfeift vor der Ankunft einmal, lädt am Bahnhof nur leere Wagen und meldet es beiden Seiten', () => {
  const { r, k } = buehne();
  r.schritt();
  const z = r.welt.nachschub.zug, bleibt = z.wagen[2]!.teil, seit = k.letztesEreignis;
  entferneTeil(r.welt, z.wagen[0]!.teil!);
  entferneTeil(r.welt, z.wagen[1]!.teil!);
  bis(r, () => z.zustand === 'faehrt');
  assert.deepEqual(z.wagen.map((w) => w.teil), [null, null, bleibt], 'beladen wird nur bei der Ankunft');
  bis(r, () => z.zustand === 'haelt');
  assert.ok(z.wagen.every((w) => w.teil !== null) && z.wagen[2]!.teil === bleibt);
  const pfiff = ereignisse(k, 'nachschubAngekuendigt', seit), da = ereignisse(k, 'nachschubDa', seit);
  assert.deepEqual([pfiff.length, da.length], [1, 2]);
  assert.ok(pfiff[0]!.weg === 'zug' && pfiff[0]!.x === BAHNHOF.x && pfiff[0]!.z === BAHNHOF.z);
  nah(r.welt.zeit - pfiff[0]!.um, KLAPPE.ankuendigung, DT);
  for (const sitz of [0, 1]) assert.equal(r.sichtFuer(sitz, seit).ereignisse.filter((e) => e.art === 'nachschubDa').length, 2);
  assert.ok(r.welt.nachschub.lager.zuletzt.zug, 'das Lager weiß, was kam');
});

test('Zug: was niemand will, räumt er nach 60 s bei der nächsten Ankunft ab', () => {
  const { r } = buehne();
  r.schritt();
  const z = r.welt.nachschub.zug, alt = z.wagen.map((w) => w.teil);
  bis(r, () => r.welt.zeit > 60);
  assert.deepEqual(z.wagen.map((w) => w.teil), alt);
  bis(r, () => z.zustand === 'haelt');
  assert.ok(z.wagen.every((w, i) => w.teil !== null && w.teil !== alt[i]));
  assert.equal(r.welt.teile.filter((t) => t.wagen !== null).length, ZUG.wagen, 'die alten sind weg');
});

test('Zug: hat das Lager nichts, kommt er leer', () => {
  const { r, k } = buehne(1, () => null), seit = k.letztesEreignis;
  takte(r, 900);
  assert.ok(r.welt.nachschub.zug.wagen.every((w) => w.teil === null));
  assert.equal(ereignisse(k, 'nachschubDa', seit).filter((e) => e.weg === 'zug').length, 0);
});

test('Zug: das Teil auf dem gehobenen Wagen hängt mit in der Hand', () => {
  const { r } = buehne();
  takte(r, 300);
  const z = r.welt.nachschub.zug, a = r.welt.alien;
  a.traegt = { art: 'wagen', nr: 1, seit: r.welt.zeit };
  a.hand = { x: 9, y: 4, z: 10 };
  z.wagen[1]!.gehoben = true;
  r.schritt();
  const t = r.welt.teile.find((x) => x.id === z.wagen[1]!.teil)!;
  assert.deepEqual([t.x, t.y, t.z], [a.hand.x, a.hand.y, a.hand.z]);
});

// ---------------------------------------------------------------- Zug: mitfahren

test('Mitfahren: das Gerät sagt eine halbe Sekunde voraus exakt voraus, auch beim Anfahren, Bremsen, in Ecken und im Sprung', () => {
  const { r, wer: [f] } = buehne();
  r.schritt();
  aufWagen(r, f!, 1);
  const voraus = 10, eingaben: Eingabe[] = [], erwartet = new Map<number, Lauffigur>();
  const eingabe = (takt: number): Eingabe => (eingaben[takt] ??= takt % 97 === 40 ? E(0, 0, true) : takt % 53 < 3 ? E(0.3, 0) : takt % 53 < 6 ? E(-0.3, 0) : E());
  let unterwegs = 0;
  for (let i = 0; i < 1000; i++) {
    const s = JSON.parse(JSON.stringify(r.sichtFuer(1))) as Sicht;
    let figur = s.ich.figur!, { zug } = s.nachschub, { zeit } = s;
    for (let n = 1; n <= voraus; n++) {
      zeit = Math.round((zeit + DT) * 1000) / 1000;
      zug = zugSchritt(zug, zeit, DT, s.uhr.phase === 'endspurt');
      figur = menschSchritt(figur, eingabe(s.takt + n), umfeldFuer({ ...s, zeit, nachschub: { zug } }, 0), DT).figur;
    }
    erwartet.set(s.takt + voraus, figur);
    const e = eingabe(r.welt.takt + 1);
    laufe(r, 1, e.x, e.z, e.springen);
    r.schritt();
    const vorhergesagt = erwartet.get(r.welt.takt);
    if (vorhergesagt) for (const n of ['x', 'y', 'z', 'vx', 'vz', 'vy'] as const) nah(vorhergesagt[n], f![n], 1e-9);
    if (f!.y >= WAGENMASS.h) unterwegs++;
  }
  assert.ok(unterwegs > 900, `nur ${unterwegs} Takte auf dem Zug`);
  assert.ok(r.welt.nachschub.zug.strecke > 2 * GLEIS_LAENGE, 'und der Zug fuhr');
});

test('Weggeschoben: das Gerät sagt auch das eine halbe Sekunde vorher bitgleich voraus, gegen Lok, Wagen und Stützen', () => {
  const { r, wer: [f] } = buehne(), zufall = zufallAus(3), voraus = 10;
  let geschoben = 0;
  for (let mal = 0; mal < 120; mal++) {
    const { zug } = r.welt.nachschub, g = gleisOrt(zug.strecke + 2 + zufall() * 1.5);
    versetze(f!, { x: g.x + zufall() * 0.8 - 0.4, y: 0, z: g.z + zufall() * 0.8 - 0.4 });
    if (!istFrei(f!.x, 0, f!.z, beweglicheFlaechen(r.welt))) { r.schritt(); continue; }
    const e = zufall() < 0.6 ? E() : E(zufall() * 2 - 1, zufall() * 2 - 1);
    laufe(r, 1, e.x, e.z);
    for (let n = 0; n < 4; n++) {
      const s = JSON.parse(JSON.stringify(r.sichtFuer(1))) as Sicht, vorher = { x: f!.x, z: f!.z };
      let figur = s.ich.figur!, { zug: z } = s.nachschub, { zeit } = s;
      for (let i = 0; i < voraus; i++) {
        zeit = Math.round((zeit + DT) * 1000) / 1000;
        z = zugSchritt(z, zeit, DT, s.uhr.phase === 'endspurt');
        figur = menschSchritt(figur, e, umfeldFuer({ ...s, zeit, nachschub: { zug: z } }, 0), DT).figur;
      }
      takte(r, voraus);
      for (const feld of ['x', 'y', 'z', 'vx', 'vz', 'vy'] as const) assert.equal(figur[feld], f![feld], `${feld} beim ${mal}. Mal`);
      if (e.x === 0 && e.z === 0 && Math.hypot(f!.x - vorher.x, f!.z - vorher.z) > 0.1) geschoben++;
    }
  }
  assert.ok(geschoben > 25, `nur ${geschoben}-mal geschoben, der Test prüft nichts`);
});

test('Mitfahren: wer still steht, bleibt bei jedem Takt am selben Fleck des Wagens, außer an den Ecken', () => {
  const { r, wer: [f] } = buehne();
  r.schritt();
  aufWagen(r, f!, 0);
  let lage: [number, number] | null = null, winkel = NaN;
  for (let i = 0; i < 820; i++) {
    r.schritt();
    const { zug } = r.welt.nachschub, w = zugFlaechen(zug)[0]!, da = gleisOrt(zug.strecke).winkel;
    assert.ok(f!.amBoden && f!.y === WAGENMASS.h, `heruntergefallen bei ${r.welt.zeit}`);
    if (lage && da === winkel) { nah(f!.x - w.x, lage[0], 1e-6); nah(f!.z - w.z, lage[1], 1e-6); }
    lage = [f!.x - w.x, f!.z - w.z];
    winkel = da;
  }
  assert.ok(r.welt.nachschub.zug.strecke >= 2 * GLEIS_LAENGE, 'und der Zug fuhr');
});

test('Aufspringen aus vollem Lauf, im Fahren ein Brett nehmen und wieder abspringen', () => {
  const { r, wer: [f] } = buehne();
  const z = r.welt.nachschub.zug;
  // Auf der vorderen Geraden nach rechts, die Figur läuft von innen schräg auf den Zug zu.
  bis(r, () => z.zustand === 'faehrt' && gleisOrt(z.strecke).z === BAHNHOF.z && gleisOrt(z.strecke).x > 12.5);
  versetze(f!, { x: gleisOrt(z.strecke).x - 1.2, y: 0, z: 10.6 });
  let gesprungen = false;
  bis(r, () => {
    const w = zugFlaechen(z)[0]!, dx = w.x - f!.x, dz = w.z - f!.z, l = Math.hypot(dx, dz);
    gesprungen ||= l < 1.6 && f!.amBoden;
    laufe(r, 1, dx / l, dz / l, gesprungen);
    return f!.amBoden && f!.y === WAGENMASS.h;
  }, 60);
  laufe(r, 1, 0, 0);
  const nr = z.wagen.findIndex((w) => r.welt.teile.find((t) => t.id === w.teil)?.art === 'brett');
  takte(r, 10);
  assert.ok(f!.amBoden && f!.y === WAGENMASS.h, 'oben geblieben');
  assert.ok((z.strecke - z.vorher) / DT > 2.9, 'und der Zug fährt dabei voll');
  aufWagen(r, f!, nr);
  assert.ok(r.handeln(1, { art: 'tun', an: true }));
  assert.equal(f!.haende, 'brett');
  assert.equal(z.wagen[nr]!.teil, null);
  r.schritt();
  laufe(r, 1, 0, 1, true);
  r.schritt();
  laufe(r, 1, 0, 1);
  bis(r, () => f!.amBoden, 40);
  assert.deepEqual([f!.y, f!.benommen, f!.haende], [0, 0, 'brett']);
});

test('der Zug schiebt nur: niemand landet in Wand oder Möbeln, wird benommen oder verliert etwas', () => {
  const { r, wer } = buehne(3);
  const zufall = zufallAus(5);
  wer.forEach((f) => { f.knoepfe = 2; });
  let geschoben = 0;
  for (let i = 0; i < 5400; i++) {
    // Immer wieder irgendwo aufs Gleis vor den Zug, mal still, mal gegen ihn anlaufend, mal springend.
    if (i % 60 === 0) for (const f of wer) {
      const g = gleisOrt(r.welt.nachschub.zug.strecke + 1 + zufall() * 6);
      versetze(f, { x: g.x + zufall() * 0.6 - 0.3, y: 0, z: g.z + zufall() * 0.6 - 0.3 });
      const w = zufall() * 2 * Math.PI, still = zufall() < 0.4;
      laufe(r, f.sitz, still ? 0 : Math.sin(w), still ? 0 : Math.cos(w), !still && zufall() < 0.5);
    }
    const vorher = wer.map((f) => ({ x: f.x, z: f.z, tempo: f.tempo }));
    r.schritt();
    const flaechen = beweglicheFlaechen(r.welt);
    wer.forEach((f, n) => {
      assert.equal(fehlerhaft(f, flaechen), null, `Takt ${i}`);
      assert.ok(f.benommen === 0 && f.ort === 'arena');
      const weg = Math.hypot(f.x - vorher[n]!.x, f.z - vorher[n]!.z);
      if (weg > 0.05 && f.tempo === 0) geschoben++;
      // Ruckweise durch einen Körper hindurch wäre mehr als Lauf und Zug zusammen.
      assert.ok(weg <= WAGENMASS.b / 2 + MENSCH.radius + (ZUG.tempo + MENSCH.tempo) * DT, `Sprung um ${weg}`);
    });
  }
  assert.ok(geschoben > 50, `nur ${geschoben}-mal geschoben, der Test prüft nichts`);
  assert.ok(wer.every((f) => f.knoepfe >= 2));
});

// ---------------------------------------------------------------- Knöpfe

const knoepfe = (r: Runde): Teil[] => r.welt.teile.filter((t) => t.art === 'knopf');
const platzVon = (t: Teil): number => KNOPF_PLAETZE.findIndex((p) => p.x === t.x && p.y === t.y && p.z === t.z);

test('Knöpfe: acht, auf allen drei Ebenen, jeder auf seinem eigenen Platz, je Startwert anders', () => {
  const bilder = new Set<string>();
  for (let s = 1; s <= 20; s++) {
    const { r } = buehne(1, derReihe(), s), da = knoepfe(r).map(platzVon);
    assert.equal(da.length, AUTOMATWERTE.knoepfe);
    assert.ok(!da.includes(-1) && new Set(da).size === da.length);
    assert.equal(new Set(knoepfe(r).map((t) => t.y)).size, 3);
    bilder.add([...da].sort().join());
  }
  assert.ok(bilder.size > 5);
});

test('Knöpfe: alle 12 s wächst einer nach, nie am eben geleerten Platz, nie zwei auf einem, nie mehr als acht', () => {
  const { r, wer: [f] } = buehne();
  versetze(f!, { x: 12, y: 0, z: 6.4 });
  const [a, b] = knoepfe(r), weg = [platzVon(a!), platzVon(b!)];
  entferneTeil(r.welt, a!.id);
  entferneTeil(r.welt, b!.id);
  r.schritt();
  takte(r, AUTOMATWERTE.knopfNach / DT - 1);
  assert.equal(knoepfe(r).length, 6);
  takte(r, 1);
  assert.equal(knoepfe(r).length, 7);
  assert.ok(!weg.includes(platzVon(knoepfe(r).at(-1)!)));
  takte(r, AUTOMATWERTE.knopfNach / DT);
  assert.equal(knoepfe(r).length, 8);
  takte(r, 1000);
  assert.equal(knoepfe(r).length, 8);
  assert.equal(new Set(knoepfe(r).map(platzVon)).size, 8);
});

test('Knöpfe: auch wo ein fallen gelassener liegt, wächst keiner dazu', () => {
  const { r } = buehne();
  // Alle Plätze bis auf einen belegt ein Knopf, der dort nur hingefallen ist.
  r.welt.teile = [];
  KNOPF_PLAETZE.slice(0, 7).forEach((p) => legeTeil(r.welt, 'knopf', { x: p.x + 0.2, y: p.y, z: p.z }));
  r.welt.menschen[0]!.knoepfe = TEIL.hoechstensKnoepfe;
  takte(r, AUTOMATWERTE.knopfNach / DT + 2);
  const neu = knoepfe(r).filter((t) => platzVon(t) >= 0);
  assert.equal(neu.length, 1);
  assert.ok(platzVon(neu[0]!) >= 7);
});

test('Knöpfe: im Endspurt wachsen sie doppelt so schnell', () => {
  const { r } = buehne();
  bis(r, () => r.welt.uhr.phase === 'endspurt', 7000);
  for (const t of knoepfe(r).slice(0, 3)) entferneTeil(r.welt, t.id);
  const n = knoepfe(r).length;
  takte(r, AUTOMATWERTE.knopfNach / RUNDE.endspurtFaktor / DT + 1);
  assert.equal(knoepfe(r).length, n + 1);
});

test('Knöpfe: Drüberlaufen zählt jeden genau einmal', () => {
  const { r, wer: [f] } = buehne();
  const t = knoepfe(r)[0]!;
  versetze(f!, t);
  takte(r, 20);
  assert.equal(f!.knoepfe, 1);
  assert.equal(knoepfe(r).length, 7);
});

// ---------------------------------------------------------------- Automat

const davor = (z: number = AUTOMAT.z): { x: number; y: number; z: number } => ({ x: AUTOMAT.x - 1, y: AUTOMAT.y, z });

test('Automat: drei verschiedene Angebote bleiben 30 s stehen, dann kommen neue', () => {
  const { r } = buehne();
  r.schritt();
  const erstes = [...r.welt.nachschub.automat.angebot];
  assert.equal(new Set(erstes).size, AUTOMATWERTE.auswahl);
  takte(r, AUTOMATWERTE.angebotSteht / DT - 2);
  assert.deepEqual(r.welt.nachschub.automat.angebot, erstes);
  takte(r, 3);
  assert.notDeepEqual(r.welt.nachschub.automat.angebot, erstes);
});

test('Automat: hat das Lager nichts, bleibt das alte Angebot; ist nur eine Art dringend, gibt es sie eben dreimal', () => {
  let leer = false;
  const reihe = derReihe(), { r } = buehne(1, (k, w) => (leer ? null : reihe(k, w)));
  r.schritt();
  const erstes = [...r.welt.nachschub.automat.angebot];
  leer = true;
  takte(r, 2 * AUTOMATWERTE.angebotSteht / DT);
  assert.deepEqual(r.welt.nachschub.automat.angebot, erstes);
  const { r: q } = buehne(1, () => 'brett');
  q.schritt();
  assert.deepEqual(q.welt.nachschub.automat.angebot, ['brett', 'brett', 'brett']);
});

test('Automat: Kauf kostet drei Knöpfe, rattert 2 s für beide Seiten hörbar und legt das Teil davor', () => {
  const { r, k, wer: [f] } = buehne();
  r.schritt();
  versetze(f!, davor());
  f!.knoepfe = 5;
  const teil = r.welt.nachschub.automat.angebot[1]!, seit = k.letztesEreignis;
  assert.ok(r.handeln(1, { art: 'kaufen', teil }));
  assert.equal(f!.knoepfe, 2);
  assert.deepEqual(r.welt.nachschub.automat.arbeitet, { mensch: 0, teil, seit: r.welt.zeit });
  for (const sitz of [0, 1]) {
    const s = r.sichtFuer(sitz, seit);
    assert.ok(s.nachschub.automat.arbeitet);
    assert.ok(s.ereignisse.some((e) => e.art === 'nachschubAngekuendigt' && e.weg === 'automat' && e.x === AUTOMAT.x && e.z === AUTOMAT.z));
  }
  versetze(f!, { x: 12, y: 0, z: 6.4 });
  takte(r, AUTOMATWERTE.dauer / DT - 1);
  assert.equal(ereignisse(k, 'nachschubDa', seit).length, 0);
  r.schritt();
  const da = ereignisse(k, 'nachschubDa', seit)[0]!, t = r.welt.teile.find((x) => x.art === teil && x.wagen === null)!;
  assert.ok(da.weg === 'automat' && t.y === AUTOMAT.y);
  assert.ok(Math.hypot(t.x - AUTOMAT.x, t.z - AUTOMAT.z) < AUTOMATWERTE.reichweite && Math.abs(t.x - AUTOMAT.x) > AUTOMAT.b / 2);
  assert.equal(r.welt.nachschub.automat.arbeitet, null);
  assert.equal(r.welt.nachschub.automat.angebot.length, AUTOMATWERTE.auswahl, 'danach steht ein neues Angebot');
});

test('Automat: kein Verkauf ohne Geld, von weitem, von der Ebene darunter oder von etwas, das nicht angeboten ist', () => {
  const { r, wer: [f] } = buehne();
  r.schritt();
  const teil = r.welt.nachschub.automat.angebot[0]!, fehlt = REIHE.find((a) => !r.welt.nachschub.automat.angebot.includes(a))!;
  const nichts = (was: TeilArt): void => {
    const vorher = f!.knoepfe;
    assert.equal(r.handeln(1, { art: 'kaufen', teil: was }), false);
    assert.ok(f!.knoepfe === vorher && r.welt.nachschub.automat.arbeitet === null);
  };
  versetze(f!, davor());
  f!.knoepfe = 2; nichts(teil);
  f!.knoepfe = 9; nichts(fehlt);
  versetze(f!, { ...davor(), x: AUTOMAT.x - 1.8 }); nichts(teil);
  versetze(f!, { ...davor(), y: 0 }); nichts(teil);
});

test('Automat: zwei zugleich: nur einer zahlt, der andere kauft danach', () => {
  const { r, k, wer: [a, b] } = buehne(2);
  r.schritt();
  versetze(a!, davor(3.8));
  versetze(b!, davor(4.4));
  a!.knoepfe = b!.knoepfe = 4;
  const [t0, t1] = r.welt.nachschub.automat.angebot, seit = k.letztesEreignis;
  assert.ok(r.handeln(1, { art: 'kaufen', teil: t0! }));
  assert.equal(r.handeln(2, { art: 'kaufen', teil: t1! }), false);
  assert.deepEqual([a!.knoepfe, b!.knoepfe], [1, 4]);
  bis(r, () => r.welt.nachschub.automat.arbeitet === null, 60);
  assert.ok(r.handeln(2, { art: 'kaufen', teil: r.welt.nachschub.automat.angebot[0]! }));
  bis(r, () => r.welt.nachschub.automat.arbeitet === null, 60);
  assert.deepEqual([a!.knoepfe, b!.knoepfe], [1, 1]);
  assert.equal(ereignisse(k, 'nachschubDa', seit).filter((e) => e.weg === 'automat').length, 2);
});

const offen = (r: Runde, sitz: number): unknown => r.sichtFuer(sitz).zusatz.automat?.offen;
test('Automat: Tun öffnet und schließt die Auswahl, je Mensch für sich; Weggehen schließt, das Alien erfährt nichts', () => {
  const { r, wer: [a, b] } = buehne(2);
  r.schritt();
  versetze(a!, davor(3.8));
  versetze(b!, davor(4.4));
  const tun = (sitz: number): boolean => { const w = r.handeln(sitz, { art: 'tun', an: true }); r.handeln(sitz, { art: 'tun', an: false }); return w; };
  assert.ok(tun(1) && tun(2));
  assert.deepEqual(offen(r, 1), [0, 1]);
  assert.equal(offen(r, 0), undefined);
  assert.ok(tun(1));
  assert.deepEqual(offen(r, 1), [1]);
  versetze(b!, { x: 12, y: 0, z: 6.4 });
  r.schritt();
  assert.deepEqual(offen(r, 1), []);
  assert.equal(tun(2), false, 'von weitem geht der Knopf an die anderen Regelteile weiter');
});

test('Automat: liegt ein Brett davor, hebt Tun es auf, statt die Auswahl zu öffnen', () => {
  const { r, wer: [f] } = buehne(1, () => 'brett');
  r.schritt();
  versetze(f!, davor());
  f!.knoepfe = 3;
  r.handeln(1, { art: 'kaufen', teil: 'brett' });
  takte(r, AUTOMATWERTE.dauer / DT + 1);
  assert.ok(r.handeln(1, { art: 'tun', an: true }));
  assert.equal(f!.haende, 'brett');
  assert.deepEqual(offen(r, 1), []);
});

// ---------------------------------------------------------------- Gefangen

test('Gefangen, während der Automat rattert: bezahlt ist bezahlt, das Teil kommt trotzdem', () => {
  const { r, k, wer: [f] } = buehne(2);
  r.schritt();
  versetze(f!, davor());
  f!.knoepfe = 5;
  const seit = k.letztesEreignis;
  r.handeln(1, { art: 'tun', an: true });
  r.handeln(1, { art: 'kaufen', teil: r.welt.nachschub.automat.angebot[0]! });
  f!.zustand = 'gehoben';
  takte(r, AUTOMATWERTE.dauer / DT + 1);
  assert.equal(ereignisse(k, 'nachschubDa', seit).filter((e) => e.weg === 'automat').length, 1);
  assert.equal(f!.knoepfe, 2);
  assert.deepEqual(offen(r, 1), [], 'die Auswahl ist zu');
});
