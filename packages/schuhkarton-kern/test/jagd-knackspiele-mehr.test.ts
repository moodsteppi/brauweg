/** Kippkasten, Echo, Halbieren, Schatten und Käfer für sich: ob jede Aufgabe zu schaffen ist, was ein Fehler kostet, und ob Gerät und Server dasselbe herausbekommen. Was für alle Spiele gilt, steht in jagd-knackspiele.test.ts. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { KAESTEN, KASTENMASS } from '../src/jagd/arena.js';
import type { EchoAufgabe, HalbierAufgabe, KaeferAufgabe, KippAufgabe, SchattenAufgabe } from '../src/jagd/knack/aufgaben.js';
import { ECHOFELDER, SCHRITTE, echoOrt, nachbar, tuerOffen, wegWeiter } from '../src/jagd/knack/echo.js';
import { flaeche, gleichSchwer, halbiere, schiefe } from '../src/jagd/knack/halbieren.js';
import { anteil, fehlerZeit, knackSchritt, knackZug, neueKnackaufgabe, type Knackurteil } from '../src/jagd/knack/index.js';
import { schnarcht } from '../src/jagd/knack/kaefer.js';
import { KIPPRAETSEL, falle, loesung, unten } from '../src/jagd/knack/kippkasten.js';
import { dingOrt, ortFuer, sitzt, wurf } from '../src/jagd/knack/schatten.js';
import type { KnackArt, Knackaufgabe, KnackZug, Stelle } from '../src/jagd/typen.js';
import { DT, KNACK, KNACKEN, KNACKFELD, KNACKSPIELE } from '../src/jagd/werte.js';
import { versetze } from '../src/jagd/welt.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { MENSCHEN } from '../src/jagd/bots/werte.js';
import { zufallAus } from '../src/zufall.js';
import { falscherZug, gemeldet, gib, runde } from './jagd-hilfe.js';
import { gegenDieTuer, inDenSchleim } from './jagd-knack-hilfe.js';

type Von<A extends KnackArt> = Extract<Knackaufgabe, { art: A }>;
const neu = <A extends KnackArt>(art: A, startwert = 1, zeit = 0): Von<A> => neueKnackaufgabe(art, zufallAus(startwert * 31), zeit) as Von<A>;
const NEUE = ['kippkasten', 'echo', 'halbieren', 'schatten', 'kaefer'] as const;

// ---------------------------------------------------------------- Kippkasten

const { kippkasten: K, echo: E, halbieren: H, schatten: W, kaefer: F } = KNACK;
const dreh = (a: KippAufgabe, d: number, um = 0): Knackurteil => knackZug(a, { spiel: 'kippkasten', dreh: d > 0 ? 'rechts' : 'links', um }, um);

test('Kippkasten: Jedes Kästchen ist von überall noch zu öffnen, keine Wand schwebt frei, und neben dem Weg wartet Schleim', () => {
  const N = K.seite;
  for (const k of KIPPRAETSEL) {
    const name = JSON.stringify(k);
    assert.ok(k.anfaenge.length > 0 && k.schleim.length > 0, name);
    // Von jeder Lage, in die man vom Anfang aus kommt, geht es weiter; irgendwo auf dem Weg klebt er.
    const war = new Set<string>(), lauf = [...k.anfaenge];
    let klebt = 0;
    for (const lage of lauf) for (const d of [1, -1]) {
      const l = { fach: lage.fach, dreh: unten(lage.dreh + d) }, { weg, ende } = falle(k, l), da = { fach: weg.at(-1)!, dreh: l.dreh }, n = `${da.fach} ${da.dreh}`;
      if (ende === 'klebt') klebt++;
      if (ende !== 'liegt' || war.has(n)) continue;
      war.add(n);
      assert.ok(loesung(k, da), `${name} von ${n}`);
      lauf.push(da);
    }
    assert.ok(klebt > 0, name);
    // Jede Wand berührt mit einem Ende den Rand oder eine andere.
    const enden = [...k.quer.map((f) => [[f % N, Math.floor(f / N) + 1], [f % N + 1, Math.floor(f / N) + 1]]), ...k.hoch.map((f) => [[f % N + 1, Math.floor(f / N)], [f % N + 1, Math.floor(f / N) + 1]])];
    enden.forEach((e, i) => assert.ok(e.some(([x, y]) => x === 0 || y === 0 || x === N || y === N || enden.some((o, j) => j !== i && o.some((p) => p[0] === x && p[1] === y))), `${name} Wand ${i}`));
  }
});

test('Kippkasten: Jede Aufgabe geht mit drei bis fünf Drehungen auf, nie mit einer, und wer stur in eine Richtung dreht, kommt nicht hinaus', () => {
  const verschieden = new Set<string>();
  for (let s = 0; s < 500; s++) {
    const a = neu('kippkasten', s), folge = loesung(a, a)!;
    verschieden.add(JSON.stringify([a.quer, a.hoch, a.anfang]));
    assert.ok(folge.length >= K.drehungen.von && folge.length <= K.drehungen.bis, `${s}: ${folge}`);
    for (const d of [1, -1]) { const b = structuredClone(a); for (let i = 0; i < 12; i++) { dreh(b, d, i); assert.equal(b.rausUm, null, `${s}: stur ${d}`); } }
    folge.forEach((d, i) => assert.equal(dreh(a, d, i), 'weiter', `${s} ${i}`));
    // Er fällt noch. Weiterdrehen ändert nichts mehr, und offen ist es erst, wenn er unten ist.
    const um = folge.length - 1;
    assert.deepEqual([anteil(a), dreh(a, 1, um + 0.1), knackSchritt(a, um + K.faellt - 0.01), anteil(a)], [0, 'nichts', 'nichts', 0]);
    assert.deepEqual([knackSchritt(a, um + K.faellt), anteil(a)], ['gut', 1]);
  }
  assert.ok(verschieden.size >= 40, `nur ${verschieden.size} verschiedene`);
});

test('Kippkasten: Im Schleim bleibt er kleben, ist ein Fehler, und es geht am Anfang weiter', () => {
  let geklebt = 0;
  for (let s = 0; s < 60; s++) {
    const a = neu('kippkasten', s), zufall = zufallAus(s);
    for (let i = 0; i < 30 && a.rausUm === null; i++) {
      const d = inDenSchleim(a);
      if (!d) { dreh(a, zufall() < 0.5 ? 1 : -1, i); continue; }
      assert.equal(knackZug(a, { spiel: 'kippkasten', dreh: d, um: i }, i), 'falsch');
      assert.ok(a.klebt && a.schleim.includes(a.klebt.fach));
      assert.deepEqual([a.fach, a.dreh, anteil(a)], [a.anfang.fach, a.anfang.dreh, 0]);
      dreh(a, loesung(a, a)![0]!, i);
      assert.equal(a.klebt, null);
      geklebt++;
      break;
    }
  }
  assert.ok(geklebt > 30, `${geklebt}`);
});

// ---------------------------------------------------------------- Echo

const geh = (a: EchoAufgabe, hin: keyof typeof SCHRITTE, um = 0): Knackurteil => knackZug(a, { spiel: 'echo', hin, um }, um);

test('Echo: Jedes Feld geht mit sechs bis acht Schritten auf, erst zur Platte, dann mit dem Echo zusammen zum Schlüssel', () => {
  for (let s = 0; s < 300; s++) {
    const a = neu('echo', s), hin = wegWeiter(a)!;
    hin.forEach((h, i) => assert.equal(geh(a, h, 0), i === hin.length - 1 ? 'gut' : 'weiter'));
    assert.deepEqual([a.ort, echoOrt(a), anteil(a), a.weg.length], [a.anfang, a.anfang, 0.5, hin.length + 1], 'Die Zeit ist zurückgespult.');
    assert.equal(geh(a, wegWeiter(a)![0]!, E.spult - 0.01), 'nichts', 'Solange sie läuft, geht niemand.');
    const zurueck = wegWeiter(a)!;
    zurueck.forEach((h, i) => {
      assert.equal(geh(a, h, 1), i === zurueck.length - 1 ? 'gut' : 'weiter');
      assert.equal(echoOrt(a), a.weg[Math.min(i + 1, hin.length)], 'Das Echo geht den Weg von eben, einen Schritt je eigenem.');
    });
    assert.ok(a.da && anteil(a) === 1 && hin.length + zurueck.length >= 6 && hin.length + zurueck.length <= 8, `${s}: ${hin.length} und ${zurueck.length}`);
  }
});

test('Echo: Hinter die Tür kommt nur, wer das Echo auf der Platte hat; gegen die geschlossene Tür laufen ist ein Fehler und kostet keinen Schritt', () => {
  let davor = 0;
  for (const [nr, f] of ECHOFELDER.entries()) {
    // Die Tür ist der einzige Weg zum Schlüssel.
    const erreicht = new Set([f.anfang]);
    for (const o of erreicht) for (const h of Object.keys(SCHRITTE) as (keyof typeof SCHRITTE)[]) { const n = nachbar(f, o, h); if (n !== null && n !== f.tuer) erreicht.add(n); }
    assert.ok(erreicht.has(f.platte) && !erreicht.has(f.schluessel) && [f.anfang, f.platte, f.tuer, f.schluessel].every((n) => f.boden[n]), `Feld ${nr}`);
  }
  for (let s = 0; s < 200; s++) {
    const a = neu('echo', s), zufall = zufallAus(s), alle = Object.keys(SCHRITTE) as (keyof typeof SCHRITTE)[];
    for (let i = 1; i < 60 && !a.da; i++) {
      const hin = alle[Math.floor(zufall() * 4)]!, zu = gegenDieTuer(a) === hin, vorher = structuredClone(a), offen = tuerOffen(a), u = geh(a, hin, i);
      assert.equal(u === 'falsch', zu, `${s} ${i}`);
      if (zu) { davor++; assert.deepEqual(a, vorher); }
      if (a.ort === a.tuer || a.ort === a.schluessel) assert.ok(offen);
      assert.ok(a.weg.length <= E.merkt + a.boden.filter(Boolean).length, 'Der Weg des Echos wächst nicht endlos.');
    }
  }
  assert.ok(davor > 50);
});

test('Echo: Nach langem Herumlaufen vergisst es die Umwege, geht aber jeden Schritt auf ein Nachbarfeld', () => {
  for (let s = 0; s < 100; s++) {
    const a = neu('echo', s), zufall = zufallAus(s + 9), alle = Object.keys(SCHRITTE) as (keyof typeof SCHRITTE)[];
    for (let i = 0; i < 80 && a.echo === null; i++) { const hin = alle[Math.floor(zufall() * 4)]!; if (gegenDieTuer(a) !== hin) geh(a, hin, i); }
    a.weg.forEach((o, i) => assert.ok(i === 0 ? o === a.anfang : alle.some((h) => nachbar(a, a.weg[i - 1]!, h) === o), `${s}: ${a.weg}`));
    if (a.echo !== null) assert.equal(a.weg.at(-1), a.platte);
  }
});

// ---------------------------------------------------------------- Halbieren

const strich = ([x, y]: Stelle, w: number, weit = 40): [Stelle, Stelle] => [[x - Math.cos(w) * weit, y - Math.sin(w) * weit], [x + Math.cos(w) * weit, y + Math.sin(w) * weit]];
const schneide = (a: HalbierAufgabe, s: [Stelle, Stelle] | null, um = 0): Knackurteil => knackZug(a, { spiel: 'halbieren', strich: s, um }, um);

test('Halbieren: Beide Hälften zusammen sind der ganze Klecks, gleich wie herum man den Strich zieht und wie lang er ist', () => {
  for (let s = 0; s < 60; s++) for (const k of neu('halbieren', s).kleckse) {
    const { gross, mitte } = flaeche(k), zufall = zufallAus(s);
    assert.ok(k.every(([x, y]) => Math.abs(x - H.mitte[0]) <= H.halb[0] + 0.1 && Math.abs(y - H.mitte[1]) <= H.halb[1] + 0.1), 'liegt auf seinem Platz');
    for (let i = 0; i < 12; i++) {
      const [von, nach] = strich([mitte[0] + zufall() * 20 - 10, mitte[1] + zufall() * 20 - 10], zufall() * 7), h = halbiere(k, [von, nach])!;
      const [l, r] = [flaeche(h.links), flaeche(h.rechts)];
      assert.ok(Math.abs(l.gross + r.gross - gross) < 1e-6 * gross && l.mitte[0] <= r.mitte[0]);
      assert.ok(Math.abs(h.prozent - (100 * l.gross) / gross) <= 0.5 + 1e-9);
      assert.equal(halbiere(k, [nach, von])!.prozent, h.prozent);
    }
    assert.equal(halbiere(k, [[0, 0], [360, 0]]), null, 'vorbei');
    assert.equal(halbiere(k, strich(mitte, 1, H.strich / 2 - 1)), null, 'nur getippt');
  }
  // An einem Quadrat nachgerechnet.
  const q: Stelle[] = [[100, 0], [200, 0], [200, 100], [100, 100]];
  assert.deepEqual([halbiere(q, [[130, -20], [130, 200]])!.prozent, halbiere(q, [[90, 90], [210, 90]])!.prozent].map((p) => Math.min(p, 100 - p)), [30, 10]);
  assert.equal(halbiere(q, [[100, 0], [200, 100]])!.prozent, 50);
});

test('Halbieren: Durch den Schwerpunkt passt es fast immer, einfach in der Mitte nur beim ersten Klecks beinahe; der zweite ist krummer', () => {
  let passt = 0, alle = 0, krumm = 0;
  for (let s = 0; s < 300; s++) {
    const { kleckse } = neu('halbieren', s), [eins, zwei] = kleckse.map(schiefe);
    assert.equal(kleckse.length, H.kleckse);
    assert.ok(eins! >= H.krumm[0].schief.von && eins! <= H.krumm[0].schief.bis && zwei! >= H.krumm[1].schief.von && zwei! <= H.krumm[1].schief.bis, `${s}: ${eins} ${zwei}`);
    if (zwei! > eins!) krumm++;
    for (const k of kleckse) for (let i = 0; i < 12; i++) { alle++; if (gleichSchwer(halbiere(k, strich(flaeche(k).mitte, (i * Math.PI) / 12))!.prozent)) passt++; }
  }
  assert.ok(passt / alle > 0.98, `${passt / alle}`);
  assert.ok(krumm > 270, `${krumm}`);
});

test('Halbieren: Schief geteilt ist ein Fehler und der Klecks wieder ganz; nach einem guten Schnitt liegen die Hälften kurz auf der Waage', () => {
  const a = neu('halbieren', 4), [eins, zwei] = a.kleckse as [Stelle[], Stelle[]], falsch = falscherZug(a, 1)!;
  assert.deepEqual([knackZug(a, falsch, 1), a.geteilt, a.schnitt!.gut, anteil(a)], ['falsch', 0, false, 0]);
  assert.deepEqual([schneide(a, null, 1), schneide(a, [[0, 0], [360, 0]], 1), schneide(a, strich(flaeche(eins).mitte, 1, 3), 1)], ['nichts', 'nichts', 'nichts']);
  assert.deepEqual([schneide(a, strich(flaeche(eins).mitte, 1.4), 2), a.geteilt, a.schnitt!.gut, anteil(a)], ['gut', 1, true, 0.5]);
  assert.equal(schneide(a, strich(flaeche(zwei).mitte, 1.4), 2 + H.zeigt - 0.01), 'nichts');
  assert.deepEqual([schneide(a, strich(flaeche(zwei).mitte, 1.4), 2 + H.zeigt), anteil(a)], ['gut', 0.5]);
  const ab = 2 + H.zeigt + H.zuletzt;
  assert.deepEqual([schneide(a, null, ab - 0.01), anteil(a), knackSchritt(a, ab), anteil(a), knackSchritt(a, ab + 1), schneide(a, null, ab + 1)], ['nichts', 0.5, 'weiter', 1, 'nichts', 'nichts']);
});

// ---------------------------------------------------------------- Schatten

const schieb = (a: SchattenAufgabe, nr: number, ort: Stelle, um = 0): Knackurteil => knackZug(a, { spiel: 'schatten', nr, ort, um }, um);

test('Schatten: Näher an der Lampe ist er größer, und von jedem Ort führt die Rechnung wieder zurück', () => {
  assert.ok(wurf([180, 125]).gross > wurf([180, 105]).gross && Math.abs(wurf([180, 110]).x - 180) < 1e-9);
  assert.ok(wurf([100, 125]).x < wurf([100, 105]).x, 'und er rückt weiter nach außen');
  for (const p of [[60, 100], [180, 128], [300, 112.5]] as Stelle[]) { const { x, gross } = wurf(p), z = ortFuer(x, gross); assert.ok(Math.hypot(z[0] - p[0], z[1] - p[1]) < 1e-9); }
  assert.deepEqual(dingOrt([-50, 900]), [W.tisch.x[0], W.tisch.y[1]]);
});

test('Schatten: Genau eines der drei steht schon richtig, jedes Ziel liegt auf dem Tisch und die Hand ganz auf der Wand', () => {
  const haende = new Set<string>();
  for (let s = 0; s < 500; s++) {
    const a = neu('schatten', s);
    assert.equal(a.dinge.filter(sitzt).length, 1, `${s}`);
    haende.add(a.dinge.map((d) => d.ziel.map(Math.round)).join());
    for (const d of a.dinge) {
      for (const o of [d.ort, d.ziel]) assert.deepEqual(dingOrt(o), o);
      const { x, gross } = wurf(d.ziel);
      assert.ok(x > 40 && x < KNACKFELD.b - 40 && gross > 1.1 && gross < 2, `${s} ${d.art}: ${x} ${gross}`);
      // Am Ziel ist Luft nach allen Seiten: Man muss es nicht auf den Punkt treffen.
      for (const [dx, dy] of [[5, 0], [-5, 0], [0, 2.5], [0, -2.5]] as const) assert.ok(sitzt({ ort: [d.ziel[0] + dx, d.ziel[1] + dy], ziel: d.ziel }), `${s} ${d.art}`);
      if (d.ort !== d.ziel && !sitzt(d)) assert.ok(Math.abs(wurf(d.ort).x - x) > W.genau.quer || Math.abs(wurf(d.ort).gross / gross - 1) > W.genau.gross);
    }
  }
  assert.ok(haende.size > 480);
});

test('Schatten: Erst wenn alle drei passen und es so bleibt, geht es auf; ein Fehler ist nicht möglich', () => {
  const a = neu('schatten', 3), zufall = zufallAus(1);
  for (let i = 0; i < 200; i++) assert.notEqual(schieb(structuredClone(a), Math.floor(zufall() * 5), [zufall() * 360, zufall() * 140], i), 'falsch');
  const offen = a.dinge.flatMap((d, i) => (sitzt(d) ? [] : [i]));
  schieb(a, offen[0]!, a.dinge[offen[0]!]!.ziel, 1);
  assert.deepEqual([a.drinSeit, knackSchritt(a, 9), anteil(a)], [null, 'nichts', 0]);
  schieb(a, offen[1]!, a.dinge[offen[1]!]!.ziel, 10);
  assert.deepEqual([a.drinSeit, knackSchritt(a, 10 + W.halten - 0.02), anteil(a)], [10, 'nichts', 0]);
  schieb(a, 0, [a.dinge[0]!.ziel[0] > 180 ? 40 : 320, 100], 10 + W.halten - 0.02);
  assert.equal(a.drinSeit, null, 'wieder weggezogen');
  schieb(a, 0, a.dinge[0]!.ziel, 20);
  assert.deepEqual([knackSchritt(a, 20 + W.halten + 0.01), anteil(a)], ['gut', 1]);
});

// ---------------------------------------------------------------- Käfer

const feil = (a: KaeferAufgabe, feilt: boolean, um: number): Knackurteil => knackZug(a, { spiel: 'kaefer', feilt, um }, um);
/** Wann der wievielte Abschnitt endet, solange ihn niemand weckt. */
const ende = (a: KaeferAufgabe, nr: number): number => a.seit + a.dauern.slice(0, nr + 1).reduce((s, d) => s + d, 0) / F.jeSekunde;

test('Käfer: Schnarcher und Pausen sind jedes Mal anders lang, aber immer lang genug, um ihm zuzusehen', () => {
  const laengen = new Set<number>();
  for (let s = 0; s < 200; s++) neu('kaefer', s).dauern.forEach((d, i) => {
    const { von, bis } = i === 0 ? F.erster : i % 2 === 0 ? F.schnarcht : F.pause, dauer = d / F.jeSekunde;
    assert.ok(dauer >= von - 0.013 && dauer <= bis + 0.013);
    if (i % 2 === 0) { laengen.add(d); assert.ok(dauer - F.warnt > 0.25, 'Vor der Warnung bleibt Zeit zum Feilen.'); }
  });
  assert.ok(laengen.size > 15);
});

test('Käfer: Wer nur feilt, solange er schnarcht, weckt ihn nie; wer nie loslässt, kommt nicht hinein', () => {
  for (let s = 0; s < 60; s++) {
    const a = neu('kaefer', s, 5), stur = structuredClone(a);
    feil(a, true, 5);
    let zeit = 5;
    // Er lässt erst mit dem letzten Schnarcher los, spürt also die Nachsicht; auch das weckt ihn nicht.
    for (let nr = 0; anteil(a) < 1; nr += 2) {
      assert.ok(nr < 8);
      zeit = ende(a, nr) + F.nachsicht * 0.8;
      if (feil(a, false, zeit) === 'gut') break;
      zeit = ende(a, nr + 1);
      assert.notEqual(feil(a, true, zeit), 'falsch', `${s} ${nr}`);
    }
    assert.ok(anteil(a) === 1 && zeit - 5 < 5, `${s}: ${zeit - 5}`);
    let geweckt = 0, um = 5;
    for (; um < 65; um += DT) { if (!stur.feilt) feil(stur, true, um); if (knackSchritt(stur, um) === 'falsch') geweckt++; assert.equal(anteil(stur), 0, `${s} nach ${um}`); }
    assert.ok(geweckt > 20);
  }
});

test('Käfer: Gerät und Server rechnen in denselben Schritten, egal wie oft sie nachsehen; das Wecken steht zur selben Zeit in der Aufgabe', () => {
  for (let s = 0; s < 40; s++) {
    const einer = neu('kaefer', s, 3), oft = structuredClone(einer), wach = ende(einer, 0) + F.nachsicht;
    feil(einer, true, 3.1); feil(oft, true, 3.1);
    let um = 3.1, u: Knackurteil = 'nichts';
    while (u === 'nichts') u = knackSchritt(oft, um += 0.007);
    assert.equal(u, 'falsch');
    assert.equal(knackSchritt(einer, um + 0.2), 'falsch', 'Er sieht erst später nach');
    assert.deepEqual(einer, oft);
    assert.ok(Math.abs(fehlerZeit(oft, 99) - wach) <= 1 / F.jeSekunde + 1e-9, `${fehlerZeit(oft, 99)} statt ${wach}`);
    // Nach dem Schreck schläft er wieder ein: Es fängt ein neuer Schnarcher an, und die Feile ruht.
    assert.ok(schnarcht(oft) && !oft.feilt && oft.gefeilt === 0);
  }
});

test('Käfer: Aufwecken kostet, was in diesem Schnarcher gefeilt ist, und ein Stück dazu; was davor war, bleibt', () => {
  for (let s = 0; s < 40; s++) {
    const a = neu('kaefer', s);
    feil(a, true, 0); feil(a, false, ende(a, 0) - 0.05);
    const erster = a.gefeilt;
    assert.ok(erster > 0.6);
    feil(a, true, ende(a, 1));
    assert.equal(knackSchritt(a, ende(a, 2) + F.nachsicht + 0.05), erster + a.dauern[2]! / F.jeSekunde >= F.feilen - 1e-6 ? 'gut' : 'falsch');
    if (anteil(a) < 1) assert.ok(Math.abs(a.gefeilt - (erster - F.verliert)) < 1e-6 && a.davor === a.gefeilt, `${erster} ${a.gefeilt}`);
  }
});

// ---------------------------------------------------------------- Am Riegel, und wie oft sie kommen

/** Vor einem Kästchen mit vielen Riegeln, an diesem Spiel. */
function am(art: KnackArt, startwert = 7, aufgabe = 5) {
  const k = KAESTEN[1]!, r = runde(1, startwert), f = r.welt.menschen[0]!, stand = r.welt.kaesten[1]!;
  Object.assign(stand, { zustand: 'zu', riegel: 9 });
  versetze(f, { x: k.x, y: 0, z: k.z + KASTENMASS.t / 2 + 0.5 });
  r.handeln(1, { art: 'tun' });
  r.schritt();
  gib(r, f, art, zufallAus(aufgabe));
  return { r, f, stand, zug: (z: KnackZug): boolean => r.handeln(1, { art: 'knack', nr: f.knack!.nr + 1, zug: z }) };
}

test('Käfer am Riegel: Wer weiterfeilt, macht einen Fehler ohne neuen Zug, und die Sperre endet mit dem nächsten Schnarcher', () => {
  const { r, f, stand, zug } = am('kaefer');
  zug({ spiel: 'kaefer', feilt: true, um: r.welt.zeit });
  for (let i = 0; gemeldet(r, 'knackZug').length === 0; i++) { assert.ok(i < 60); r.schritt(); }
  const a = f.knack!.aufgabe as KaeferAufgabe;
  assert.ok(gemeldet(r, 'knackZug').every((e) => !e.gut) && stand.fortschritt === 0);
  assert.ok(Math.abs(f.knack!.gesperrtBis - (a.seit + a.schritt / F.jeSekunde)) < 1e-6 && f.knack!.gesperrtBis < r.welt.zeit + KNACKEN.sperre - KNACKEN.leitung + 2 * DT);
});

test('Kippkasten und Halbieren am Riegel: Auch ohne weiteren Zug geht es auf, sobald man das Ergebnis gesehen hat', () => {
  for (const art of ['kippkasten', 'halbieren'] as const) {
    const { r, f, stand, zug } = am(art);
    for (let i = 0; i < 200; i++) {
      const a = f.knack!.aufgabe;
      if (a.art === 'kippkasten' && a.rausUm === null) zug({ spiel: 'kippkasten', dreh: loesung(a, a)![0]! > 0 ? 'rechts' : 'links', um: r.welt.zeit });
      if (a.art === 'halbieren' && a.geteilt < H.kleckse) zug({ spiel: 'halbieren', strich: strich(flaeche(a.kleckse[a.geteilt]!).mitte, 1.4), um: r.welt.zeit });
      r.schritt();
      if (stand.auf > 0) break;
    }
    assert.equal(stand.auf, 1, art);
    assert.ok(gemeldet(r, 'knackZug').every((e) => e.gut), art);
  }
});

test('Ein Fehler kostet auch bei den neuen Spielen die Sperre und sonst höchstens den Anfang des Spiels', () => {
  for (const art of ['kippkasten', 'echo'] as const) for (let s = 1, gemacht = false; !gemacht; s++) {
    assert.ok(s < 20, `${art}: nirgends ein Fehler möglich`);
    const { r, f, stand, zug } = am(art, 7, s);
    for (let i = 0; i < 80 && !gemacht; i++) {
      const a = f.knack!.aufgabe, falsch = falscherZug(a, r.welt.zeit);
      if (falsch) { assert.ok(zug(falsch)); gemacht = true; break; }
      if (a.art === 'kippkasten') zug({ spiel: 'kippkasten', dreh: loesung(a, a)![0]! > 0 ? 'rechts' : 'links', um: r.welt.zeit });
      if (a.art === 'echo') zug({ spiel: 'echo', hin: wegWeiter(a)![0]!, um: r.welt.zeit });
      r.schritt();
    }
    if (!gemacht) continue;
    assert.deepEqual(gemeldet(r, 'knackZug').map((e) => e.gut).filter((g) => !g), [false], art);
    assert.ok(Math.abs(f.knack!.gesperrtBis - r.welt.zeit - KNACKEN.sperre) < 1e-6 && stand.auf === 0, art);
  }
});

test('Die fünf neuen liegen im selben Topf: Unter den ersten vier Spielen ist meistens eines davon, unter den ersten acht so gut wie immer', () => {
  let vier = 0, acht = 0;
  const zahl = new Map<KnackArt, number>(), RUNDEN = 200;
  for (let s = 1; s <= RUNDEN; s++) {
    const { r, f, stand } = am('schloss', s), hier: KnackArt[] = [];
    // Das erste hat `am` gesetzt; gezählt wird, was danach gelost wird.
    for (let i = 0; i < 8; i++) { stand.auf++; r.schritt(); if (!f.knack) break; hier.push(f.knack.aufgabe.art); zahl.set(hier.at(-1)!, (zahl.get(hier.at(-1)!) ?? 0) + 1); }
    if (hier.slice(0, 4).some((a) => (NEUE as readonly KnackArt[]).includes(a))) vier++;
    if (hier.some((a) => (NEUE as readonly KnackArt[]).includes(a))) acht++;
  }
  assert.ok(KNACKSPIELE.length === 15 && NEUE.every((a) => KNACKSPIELE.includes(a)));
  assert.ok(vier / RUNDEN > 0.7 && acht / RUNDEN > 0.97, `${vier} und ${acht} von ${RUNDEN}`);
  for (const a of NEUE) assert.ok((zahl.get(a) ?? 0) > 0.3 * RUNDEN, `${a}: ${zahl.get(a)}`);
});

test('Bots jeder Stärke schaffen die neuen in vernünftiger Zeit, und die meisten machen dabei ab und zu einen Fehler', () => {
  for (const [name, st] of Object.entries(MENSCHEN)) for (const art of NEUE) {
    let fehler = 0;
    const dauern: number[] = [];
    for (let s = 1; s <= 60; s++) {
      const a = neu(art, s), hand = neueKnackhand(), zufall = zufallAus(s);
      let zeit = 0, gesperrtBis = 0;
      const merke = (u: Knackurteil): void => { if (u === 'falsch') { fehler++; gesperrtBis = fehlerZeit(a, zeit) + KNACKEN.sperre; } };
      for (; anteil(a) < 1; zeit += DT) {
        assert.ok(zeit < 30, `${name} ${art} ${s}`);
        const zug = knackzug(hand, { ziel: { art: 'kasten', nr: 0 }, aufgabe: a, nr: 0, gesperrtBis }, zeit, st, zufall);
        if (zug && zeit >= gesperrtBis - 1e-9) merke(knackZug(a, zug, zeit));
        merke(knackSchritt(a, zeit - KNACKEN.leitung));
      }
      dauern.push(zeit);
    }
    const mitte = dauern.sort((x, y) => x - y)[30]!;
    assert.ok(mitte > 1.2 && mitte < 6.5, `${name} ${art}: ${mitte} s`);
    if (art !== 'schatten' && name === 'leicht') assert.ok(fehler > 0 && fehler < 60, `${art}: ${fehler}`);
  }
});
