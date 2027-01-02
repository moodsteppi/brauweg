import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DURCHGAENGE, KAESTEN, freieSicht, imKarton } from '../src/jagd/arena.js';
import * as neu from '../src/jagd/protokoll.js';
import { HANDELN, Runde, TAKTFOLGE } from '../src/jagd/runde.js';
import { istSkin, SKINS, verteileSkins } from '../src/jagd/skins.js';
import type { Aktion, KnackZug, Punkt, Sicht } from '../src/jagd/typen.js';
import { entkommen, versetze } from '../src/jagd/welt.js';
import { bisEnde } from '../src/jagd/uhr.js';
import { DT, RUNDE, TAKT, lichtWeite, zahlenFuer } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { knackzug, neueKnackhand } from '../src/jagd/bots/knacker.js';
import { BESETZUNGEN, falscherZug, GEUEBT, knackSicht, repariere, runde, sitze, takte } from './jagd-hilfe.js';
import { GUTE_ZUEGE, SCHLECHTE_ZUEGE } from './jagd-knack-hilfe.js';

test('die Uhr: 300 Sekunden, die letzten 45 sind Endspurt; wer dann noch im Schuhkarton sitzt, bleibt dort, und sind das alle, gewinnt das Alien', () => {
  const ende = RUNDE.dauer * TAKT, spurt = (RUNDE.dauer - RUNDE.endspurt) * TAKT;
  assert.deepEqual([ende, spurt], [6000, 5100]);
  const r = runde();
  assert.deepEqual(r.sichtFuer(0).uhr, { phase: 'spiel', rest: 300, dauer: 300, verlaengerung: 180 });
  takte(r, spurt - 1);
  assert.equal(r.welt.uhr.phase, 'spiel');
  takte(r, 1);
  assert.equal(r.welt.uhr.phase, 'endspurt');
  assert.ok(r.welt.uhr.frisch);
  assert.equal(r.welt.uhr.rest, 45);
  takte(r, ende - spurt - 1);
  assert.ok(!r.vorbei);
  assert.equal(r.welt.uhr.rest, 0.05);
  takte(r, 1);
  assert.ok(r.vorbei);
  assert.deepEqual(r.sichtFuer(1).ergebnis, { sieger: 'alien', grund: 'dreimalGefangen' });
  assert.deepEqual(r.sichtFuer(1, 0).ereignisse.map((e) => [e.art, e.um]).filter(([a]) => ['endspurt', 'verlaengerung', 'behalten', 'imKarton', 'ende'].includes(a as string)), [['endspurt', 255], ['verlaengerung', 300], ['behalten', 300], ['behalten', 300], ['ende', 300]]);
  takte(r, 50);
  assert.equal(r.welt.takt, ende, 'danach steht die Welt');
  assert.equal(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }), false);
});

test('die Verlängerung: noch 180 Sekunden, wenn jemand frei ist, dann erst ist Schluss; beide Seiten sehen dieselbe Uhr', () => {
  const r = runde(), f = r.welt.menschen[0]!, spiel = RUNDE.dauer * TAKT, mehr = RUNDE.verlaengerung * TAKT;
  // Das Alien rührt hier keine Hand.
  takte(r, spiel - 1);
  versetze(f, { x: 40, y: 0, z: 9 });
  takte(r, 1);
  assert.deepEqual([r.vorbei, f.ort, r.welt.uhr.phase, r.welt.uhr.frisch, r.welt.uhr.rest, bisEnde(r.welt)], [false, 'haus', 'verlaengerung', true, 180, 180]);
  takte(r, 1);
  assert.deepEqual([r.welt.uhr.frisch, r.welt.uhr.rest], [false, 179.95]);
  assert.deepEqual(r.sichtFuer(0).uhr, r.sichtFuer(1).uhr);
  takte(r, mehr - 2);
  assert.deepEqual([r.vorbei, r.welt.uhr.phase, r.welt.uhr.rest], [false, 'verlaengerung', 0.05]);
  takte(r, 1);
  assert.deepEqual([r.vorbei, r.welt.takt, r.welt.ergebnis], [true, spiel + mehr, { sieger: 'alien', grund: 'zeitUm' }]);
  assert.equal(r.sichtFuer(1, 0).ereignisse.filter((e) => e.art === 'verlaengerung').length, 1);
});

test('Besetzung: zwei bis acht Sitze, ab sechs davon zwei Aliens; je mehr Menschen es sind, desto mehr ist zu knacken', () => {
  assert.throws(() => new Runde({ startwert: 1, sitze: sitze(2).slice(1) }), 'ohne Alien');
  assert.throws(() => new Runde({ startwert: 1, sitze: sitze(1).slice(0, 1) }), 'ohne Menschen');
  assert.throws(() => runde(3, 1, false, 2), 'zu fünft zwei Aliens');
  assert.throws(() => runde(5, 1, false, 1), 'zu sechst nur eines');
  assert.throws(() => new Runde({ startwert: 1, sitze: [...sitze(6), ...sitze(1).slice(1)] }), 'neun');
  assert.deepEqual(BESETZUNGEN.map(([m, a]) => runde(m, 1, false, a).welt.aliens.map((x) => [x.nr, x.sitz])), BESETZUNGEN.map(([, a]) => (a === 2 ? [[0, 0], [1, 1]] : [[0, 0]])));
  // Alle Riegel bis hinaus, wenn sich niemand vergeblich abmüht.
  const alle = (aliens: number): number[] => BESETZUNGEN.filter(([, a]) => a === aliens).map(([m]) => { const z = zahlenFuer(m, aliens); return z.schluessel * z.kastenRiegel + z.riegel; });
  for (const l of [alle(1), alle(2)]) assert.ok(l.every((n, i) => i === 0 || n > l[i - 1]!), `${l}`);
  for (const [i, n] of alle(1).entries()) assert.ok(n / (i + 1) < alle(1)[0]! * 1.25, `${i + 1}: je Kopf nicht viel mehr als allein`);
  assert.ok(alle(2)[0]! < alle(1)[3]!, 'zu viert gegen zwei ist weniger zu knacken als gegen eines');
  assert.deepEqual(runde(5).sitze.map((s) => s.mensch), [null, null, 0, 1, 2, 3, 4]);
});

test('Skins: jede Figur einmal, Wünsche zuerst, und der Sitz bleibt davon unberührt', () => {
  assert.deepEqual(verteileSkins([null, null, null]), [0, 1, 2]);
  assert.deepEqual(verteileSkins([5, null, 0, 5, null, null]), [5, 1, 0, 2, 3, 4], 'der erste gewinnt, auch gegen jemanden ohne Wunsch davor');
  assert.deepEqual([0, SKINS.length - 1, SKINS.length, -1, 0.5, '1', null, undefined].map(istSkin), [true, true, ...Array<boolean>(6).fill(false)]);
  assert.deepEqual(verteileSkins([12, null, 8, null]), [12, 0, 8, 1]);
  assert.ok(SKINS.length > Math.max(...neu.PLAETZE), 'auch in einem vollen Raum bleibt eine Wahl');
  const vorgabe = sitze(4), r = new Runde({ startwert: 1, sitze: vorgabe.map((s, i) => ({ ...s, skin: ([3, 5, 5, 0] as const)[i] })) });
  // Das Alien hat eine ausgesucht und trägt sie nicht; deshalb darf sie auch jemand anders haben.
  assert.deepEqual(r.sitze.map((s) => [s.mensch, s.skin]), [[null, null], [0, 5], [1, 1], [2, 0], [3, 2]]);
  assert.deepEqual(r.sichtFuer(0).sitze, r.sitze);
  assert.deepEqual(r.welt, new Runde({ startwert: 1, sitze: vorgabe }).welt, 'reine Ansicht');
});

test('jede Kennung in HANDELN gibt es, und kein Regelteil fehlt darin', () => {
  // Diese nehmen keine Aktion entgegen: Was die Hand mit den Dingen tut, folgt aus ihrem Griff, der Schuhkarton geht wie jeder Durchgang auf, und die anderen sehen und zählen nur.
  const teile = TAKTFOLGE.filter((n) => n !== 'bewegung' && !n.startsWith('bot-') && !['dinge', 'erkunden', 'karton', 'krach', 'post', 'rascheln', 'spuren', 'fehlstart', 'stadt', 'bad', 'damm', 'waffen', 'wertung'].includes(n));
  assert.deepEqual([...HANDELN].sort(), [...teile].sort());
  assert.equal(new Set(TAKTFOLGE).size, TAKTFOLGE.length);
  assert.ok(TAKTFOLGE.indexOf('pflicht') < TAKTFOLGE.indexOf('bewegung') && TAKTFOLGE.at(-1) === 'wertung');
});

/**
 * Alle Sitze drücken wild drauflos; ergibt eine Spur der ganzen Runde. Das Alien zielt oft dahin, wo jemand ist, haut dazwischen und
 * repariert mal etwas; die Menschen stehen immer wieder vor etwas, das sich knacken lässt.
 */
function wild(r: Runde, startwert: number, n: number, jedes: (r: Runde, i: number) => void = () => {}): string[] {
  const zufall = zufallAus(startwert), spur: string[] = [], zahl = (): number => zufall() * 2 - 1;
  const haende = r.sitze.map(() => neueKnackhand());
  /** Meist richtig, sonst käme kein Riegel je ein Stück weit; ab und zu daneben oder für ein anderes Spiel. */
  const knack = (sitz: number): KnackZug => {
    // Ist sein Riegel eben aufgegangen, liegt die alte Aufgabe noch einen Takt lang da, ohne dass er daran arbeitet: Dann gilt sie nicht mehr.
    const a = knackSicht(r.welt.menschen.find((f) => f.sitz === sitz)!)?.aufgabe, { zeit } = r.welt;
    if (!a || zufall() < 0.1) return zufall() < 0.5 ? { spiel: 'schloss', um: zeit } : { spiel: 'merken', feld: 1, um: zeit };
    const f = r.welt.menschen.find((x) => x.sitz === sitz)!;
    return (zufall() < 0.95 ? knackzug(haende[sitz]!, knackSicht(f)!, zeit, GEUEBT, zufall) : falscherZug(a, zeit)) ?? { spiel: 'merken', feld: 0, um: zeit };
  };
  let ziel: Punkt = { x: 34, z: 35 };
  for (let i = 0; i < n; i++) {
    if (i % 25 === 0) { const f = r.welt.menschen[Math.floor(zufall() * r.welt.menschen.length)]!; ziel = zufall() < 0.6 ? { x: f.x, z: f.z } : { x: zufall() * 68, z: zufall() * 46 }; }
    // Dicht vor ein Kästchen, immer auf die Seite, die im Haus liegt: Das unter dem Bett steht an der Außenwand.
    if (i % 160 === 80) for (const f of r.welt.menschen) if (f.ort === 'haus' && f.zustand !== 'zappelt') { const k = KAESTEN[Math.floor(zufall() * KAESTEN.length)]!; versetze(f, { x: k.x, y: 0, z: k.z + (k.z < 1 ? 0.7 : -0.7) }); r.ruhen(f.sitz); }
    for (const s of r.sitze) {
      if (s.rolle === 'alien') {
        const [panne] = r.welt.pannen;
        r.handeln(s.nr, i % 25 === 3 ? { art: 'greifen', ...ziel } : i % 100 === 60 ? { art: 'schlag' } : { art: 'hand', ...ziel });
        if (i % 900 === 899 && panne) repariere(r, panne.spiel);
        continue;
      }
      if (zufall() < 0.6) continue;
      const w = Math.floor(zufall() * 8), a: Aktion = w < 2 ? { art: 'tun' } : w === 2 ? { art: 'zappeln', um: zahl() } : w < 6 ? { art: 'knack', nr: i + 1, zug: knack(s.nr) } : { art: 'laufen', x: zahl(), z: zahl(), springen: zufall() < 0.5 };
      // Wer gerade knackt, läuft selten weg, sonst käme niemand je einen Riegel weit.
      if (a.art === 'laufen' && i % 160 > 80 && i % 160 < 130) continue;
      r.handeln(s.nr, a);
    }
    r.schritt();
    jedes(r, i);
    if (i % 50 === 0) spur.push(JSON.stringify(r.sitze.map((s) => r.sichtFuer(s.nr))));
  }
  return spur;
}

test('gleicher Startwert und gleiche Aktionen: dieselbe Runde', () => {
  assert.deepEqual(wild(runde(3, 11), 3, 1500), wild(runde(3, 11), 3, 1500));
});

test('Bots halten eine ganze Runde durch, auch mit gewechseltem Sitz', () => {
  const r = runde(3, 4, true);
  takte(r, 200);
  r.setzeBot(1, false);
  assert.ok(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false, folge: 1 }));
  r.setzeBot(1, true);
  takte(r, 300);
  assert.equal(r.welt.takt, 500);
});

test('nur wer darf: fremde Rolle, unbekannter Sitz, in der Hand; und Ruhen lässt alle Tasten los', () => {
  const r = runde();
  const f = r.welt.menschen[0]!;
  assert.equal(r.handeln(0, { art: 'laufen', x: 1, z: 0, springen: false }), false);
  assert.equal(r.handeln(1, { art: 'hand', x: 3, z: 3 }), false);
  assert.equal(r.handeln(1, { art: 'greifen', x: 3, z: 3 }), false);
  assert.equal(r.handeln(1, { art: 'schlag' }), false);
  assert.equal(r.handeln(0, { art: 'knack', nr: 1, zug: { spiel: 'schloss', um: 0 } }), false);
  assert.equal(r.handeln(9, { art: 'zappeln', um: 0 }), false);
  assert.equal(r.handeln(1, { art: 'tun' }), false, 'mitten im Raum gibt es nichts zu tun');
  f.zustand = 'zappelt';
  const kasten = { x: KAESTEN[1]!.x, y: 0, z: KAESTEN[1]!.z - 0.8 };
  r.welt.kaesten[1]!.zustand = 'zu';
  versetze(r.welt.menschen[1]!, kasten);
  Object.assign(f, kasten);
  assert.deepEqual([r.handeln(1, { art: 'tun' }), r.handeln(2, { art: 'tun' })], [false, true], 'In der Hand geht nur Zappeln.');
  f.zustand = 'steht';
  versetze(f, { x: 24, y: 0, z: 40 });
  const x = f.x;
  r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false });
  takte(r, 5);
  assert.ok(f.x > x, 'Gehalten läuft es weiter.');
  r.ruhen(1);
  const steht = f.x;
  takte(r, 5);
  assert.equal(f.x, steht);
});

test('Handgriffe der Welt: versetzen, entkommen', () => {
  const r = runde(), f = r.welt.menschen[0]!;
  const k = (r as unknown as { nach: { k: Parameters<typeof entkommen>[0] }[] }).nach[0]!.k;
  versetze(f, { x: 24, y: 0, z: 12 });
  assert.deepEqual([f.x, f.z, f.id, f.zustand], [24, 12, 0, 'steht']);
  entkommen(k, f, 0);
  entkommen(k, f, 0);
  assert.equal(r.sichtFuer(1).ereignisse.filter((e) => e.art === 'entkommen').length, 1);
  assert.deepEqual(r.sichtFuer(0).stand[0], { id: 0, lage: 'frei', faenge: 0 });
  assert.equal(r.sichtFuer(1).ich.figur, null);
  assert.ok(r.sichtFuer(2).menschen.every((m) => m.id !== 0));
  assert.equal(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }), false);
});

// ---------------------------------------------------------------- Sicht

test('nichts Verborgenes rutscht durch: eine ganze wilde Runde, jede Sicht und jedes Ereignis des Aliens geprüft', () => {
  const r = runde(3, 21), { welt } = r, wo = { kasten: 0, ausgang: 0, spur: 0, ereignis: 0 };
  let nr = 0, verborgen = 0, gesehen = 0;
  wild(r, 10, RUNDE.dauer * TAKT, () => {
    const s: Sicht = r.sichtFuer(0, nr), { hand } = welt.alien, weg = welt.alien.pflicht !== null, licht = lichtWeite(welt.pannen);
    const imLicht = (p: Punkt): boolean => !weg && Math.hypot(p.x - hand.x, p.z - hand.z) <= licht + 1e-3 && freieSicht(hand, p);
    nr = r.letztesEreignis;
    for (const m of s.menschen) {
      assert.ok(!weg);
      assert.equal(m.geheim, undefined);
      if (imKarton(m) || m.zustand === 'zappelt') continue;
      gesehen++;
      assert.ok(imLicht(m), `Mensch ${m.id} im Dunkeln`);
      assert.ok(!welt.menschen[m.id]!.verdeckt, `Mensch ${m.id} im Versteck`);
    }
    verborgen += 3 - s.menschen.length;
    for (const k of s.kaesten) if (k.auf > 0 || k.fortschritt > 0) { wo.kasten++; assert.ok(imLicht(KAESTEN[k.nr]!), `Kästchen ${k.nr}`); }
    for (const d of s.durchgaenge) if (d.auf > 0) { wo.ausgang++; assert.ok(imLicht(DURCHGAENGE[d.nr]!.a), `Ausgang ${d.nr}`); }
    for (const p of s.spuren) if (p) { wo.spur++; assert.ok(!weg && Math.hypot(p.x - hand.x, p.z - hand.z) < licht + 0.02, 'Spur'); }
    // Wer etwas getan hat, steht nur in dem, was es gesehen hat.
    for (const e of s.ereignisse) if (['knackZug', 'riegel', 'schluessel', 'bekleckst', 'durchgang', 'sprung', 'landung'].includes(e.art) && 'x' in e) { wo.ereignis++; assert.ok(Math.hypot(e.x - hand.x, e.z - hand.z) <= licht + 2.2, e.art); }
  });
  assert.ok(verborgen > 1000 && gesehen > 300 && wo.kasten > 50 && wo.spur > 100 && wo.ereignis > 15, `der Test prüft nichts: ${verborgen} ${gesehen} ${JSON.stringify(wo)}`);
});

test('die Sicht anzusehen verändert nichts, und sie teilt nichts mit der Welt', () => {
  const r = runde(3);
  takte(r, 20);
  const vorher = JSON.stringify(r.welt);
  const s = r.sichtFuer(1);
  s.ich.figur!.x = 99;
  s.menschen[0]!.geheim!.verdeckt = false;
  s.durchgaenge[0]!.zustand = 'zu';
  s.kaesten[0]!.zustand = 'offen';
  s.schluessel.da = 9;
  s.dinge[0]!.von.x = 99;
  assert.equal(JSON.stringify(r.welt), vorher);
});

// ---------------------------------------------------------------- Protokoll

test('Protokoll: Fassung 1 war das Spiel mit Tag und Nacht, 2 das Bauen im Schuhkarton, 3 das Haus mit fünf Zimmern, 4 das eine offene Haus, 5 das Riesenhaus mit Pfeilen am Schloss, 6 das ohne Garten, 7 das mit der Karte statt des Wegs zur Reparatur, 10 das mit höchstens drei Menschen, 25 das mit immer nur einem Alien, 26 das ohne Flitzer, 27 das mit Dominosteinen, die das Geschirr zerschlagen, 28 das ohne Garage, 29 das mit acht Figuren, 30 das mit zehn Spielen zum Knacken, 31 das ohne Bad, 32 das mit dem Garten ohne Deckung, 33 das ohne Fensterbank und Post, 34 das ohne Labyrinth unter dem Bett und mit festem Takt in der Hand, 35 das ohne Papierflugzeug (36 gab es nie), 37 das ohne die Waffen des Aliens und ohne Terrarium, 38 das mit der weiten Tropfstadt hinter einem Durchgang, 39 das mit der Spledermaus, die von selbst heimfliegt, 40 das ohne Autostrecke, Farbeimer, Gang vom Bad in die Garage und Wildgarten, 42 das mit dem Knopf an jedem offenen Durchgang, 43 das mit dem weiten Gang zwischen Bad und Garage, 44 das ohne Lasernetz im Spinnentunnel, 45 und 46 das mit den Terrarien am Boden, 47 das ohne Terrarien auf Tischen, 48 das ohne Wurmloch und Inkursion am kleinen Planeten; ein Gerät von damals wird abgewiesen', () => {
  assert.equal(neu.PROTOKOLL, 49);
  assert.ok(neu.PLAETZE.at(-1) === 8 && neu.PLAETZE_VORGABE === 4 && neu.PLAETZE.includes(neu.PLAETZE_VORGABE));
  assert.equal(neu.PFAD, '/ws/schuhkarton');
});

test('leseAktion lässt nur Sauberes durch', () => {
  assert.equal(neu.leseAktion({ art: 'glasschlag', stelle: 3, um: 1.5 }), null, 'Gläser gibt es nicht mehr');
  assert.deepEqual(neu.leseAktion({ art: 'laufen', x: 3, z: 4, springen: true, folge: 2, boese: 1 }), { art: 'laufen', x: 0.6, z: 0.8, springen: true, folge: 2 });
  assert.deepEqual(neu.leseAktion({ art: 'laufen', x: 0, z: 1, springen: false, zieht: true, folge: 3 }), { art: 'laufen', x: 0, z: 1, springen: false, zieht: true, folge: 3 });
  assert.equal(neu.leseAktion({ art: 'laufen', x: 0, z: 1, springen: false, zieht: 1 }), null);
  assert.deepEqual(neu.leseAktion({ art: 'hand', x: 1e9, z: 0, greift: true })?.art, 'hand');
  assert.deepEqual(neu.leseAktion({ art: 'greifen', x: 3, z: 4, boese: 1 }), { art: 'greifen', x: 3, z: 4 });
  assert.ok(Object.is((neu.leseAktion({ art: 'laufen', x: -0, z: 1, springen: false }) as { x: number }).x, 0));
  for (const a of [
    { art: 'tun' }, { art: 'lassen' }, { art: 'zappeln', um: 3 }, { art: 'schlag' }, { art: 'reparieren', spiel: 'kabel' }, { art: 'aufhoeren' }, { art: 'spiel', nr: 1, zug: { spiel: 'schalter', nr: 3 } }, { art: 'horchen' }, { art: 'knack', nr: 1, zug: { spiel: 'schloss', um: 12.3 } }, 
    { art: 'knack', nr: 3, zug: { spiel: 'wischen', punkte: [0, 0, 360, 140], neu: true, um: 2 } }, { art: 'knack', nr: 4, zug: { spiel: 'latten', nr: 0, um: 0 } }, { art: 'knack', nr: 5, zug: { spiel: 'draht', punkte: [250.5, 70], um: 2 } },
    { art: 'knack', nr: 6, zug: { spiel: 'merken', feld: 3, um: 2 } }, { art: 'knack', nr: 7, zug: { spiel: 'wippe', druck: null, um: 2 } }, { art: 'knack', nr: 8, zug: { spiel: 'wippe', druck: 'rechts', um: 2 } },
    { art: 'knack', nr: 9, zug: { spiel: 'trennen', gewichte: [-1, 0.25, 1], um: 2 } }, { art: 'knack', nr: 9, zug: { spiel: 'knoten', nr: 5, ort: [20, 120], um: 2 } }, { art: 'knack', nr: 9, zug: { spiel: 'welle', wellen: 1.5, hoehe: 52, um: 2 } },
    ...GUTE_ZUEGE.map((zug) => ({ art: 'knack', nr: 10, zug })),
  ]) assert.deepEqual(neu.leseAktion(a), a);
  for (const a of [
    null, 1, 'laufen', [], {}, { art: 'fliegen' }, { art: 'laufen', x: NaN, z: 0, springen: false }, { art: 'laufen', x: 0, z: 0 },
    { art: 'laufen', x: 0, z: 0, springen: false, folge: 0 }, { art: 'laufen', x: 0, z: 0, springen: false, folge: 1.5 },
    { art: 'knack', zug: { spiel: 'schloss', um: 1 } }, { art: 'knack', nr: 0, zug: { spiel: 'schloss', um: 1 } }, { art: 'knack', nr: 1, zug: { spiel: 'schloss' } },
    { art: 'knack', nr: 1, zug: { spiel: 'schloss', um: NaN } }, { art: 'knack', nr: 1, zug: { spiel: 'wischen', punkte: [1, 2, 3], neu: true, um: 1 } }, { art: 'knack', nr: 1, zug: { spiel: 'wischen', punkte: [1, 2], um: 1 } }, { art: 'knack', nr: 1, zug: { spiel: 'draht', punkte: [], um: 1 } }, { art: 'knack', nr: 1, zug: { spiel: 'draht', punkte: Array(50).fill(1), um: 1 } },
    { art: 'knack', nr: 1, zug: { spiel: 'draht', punkte: [1, NaN], um: 1 } }, { art: 'knack', nr: 1, zug: { spiel: 'merken', feld: 1.5, um: 1 } }, { art: 'knack', nr: 1, zug: { spiel: 'wippe', druck: 'mitte', um: 1 } }, { art: 'knack', nr: 1, zug: { spiel: 'latten', nr: -1, um: 1 } },
    ...[[0, 0], [0, 0, 0, 0], [0, 0, 1.01], [0, NaN, 0], [0, '0', 0], [0, Infinity, 0], undefined, 0, { 0: 0, 1: 0, 2: 0, length: 3 }].map((gewichte) => ({ art: 'knack', nr: 1, zug: { spiel: 'trennen', gewichte, um: 1 } })),
    ...[[6, [50, 50]], [-1, [50, 50]], [0.5, [50, 50]], [0, [50]], [0, [50, 50, 50]], [0, [NaN, 50]], [0, [50, Infinity]], [0, null], [undefined, [50, 50]]].map(([nr, ort]) => ({ art: 'knack', nr: 1, zug: { spiel: 'knoten', nr, ort, um: 1 } })),
    ...[[1.4, 20], [4.1, 20], [2, 13], [2, 53], [NaN, 20], [2, NaN], ['2', 20], [2, undefined]].map(([wellen, hoehe]) => ({ art: 'knack', nr: 1, zug: { spiel: 'welle', wellen, hoehe, um: 1 } })),
    { art: 'knack', nr: 1, zug: { spiel: 'trennen', gewichte: [0, 0, 0] } }, { art: 'knack', nr: 1, zug: { spiel: 'knoten', nr: 0, ort: [50, 50], um: NaN } }, { art: 'knack', nr: 1, zug: { spiel: 'welle', wellen: 2, hoehe: 20, um: '1' } },
    { art: 'knack', nr: 1 }, { art: 'knack', nr: 1, zug: { spiel: 'suppe', winkel: 1 } }, { art: 'spiel', nr: 1, zug: { spiel: 'schloss', um: 1 } },
    // Die Pfeile und die Schraube von Fassung 5.
    { art: 'knack', nr: 1, zug: { spiel: 'pfeile', richtung: 'hoch' } }, { art: 'knack', nr: 1, zug: { spiel: 'schraube', haelt: true, um: 2 } },
    { art: 'greifen' }, { art: 'greifen', x: 1, z: NaN }, { art: 'reparieren' }, { art: 'spiel', nr: 1, zug: { spiel: 'schalter', nr: 4 } }, { art: 'spiel', nr: 1, zug: { spiel: 'schalter', nr: 0.5 } }, { art: 'reparieren', spiel: 'tee' }, { art: 'reparieren', spiel: 'toString' },
    ...SCHLECHTE_ZUEGE.map((zug) => ({ art: 'knack', nr: 1, zug })),
    // Das gab es in Fassung 2 und 3.
    { art: 'klopfen' }, { art: 'bauen', bauwerk: 'leiter' }, { art: 'kaufen', teil: 'brett' }, { art: 'schuetteln' }, { art: 'hand', x: 1, z: Infinity },
  ]) assert.equal(neu.leseAktion(a), null, JSON.stringify(a));
});

test('Sichtsender: erst alles, dann nur Geändertes; das Gerät hat danach dieselbe Sicht', () => {
  const r = runde(), sender = new neu.Sichtsender();
  let da: Sicht | null = null, nr = 0, groesste = 0;
  for (let i = 0; i < 100; i++) {
    r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: i % 20 === 0 });
    r.schritt();
    const s = r.sichtFuer(1, nr);
    nr = r.letztesEreignis;
    const n = JSON.parse(sender.nachricht(s));
    if (i > 0) groesste = Math.max(groesste, JSON.stringify(n).length);
    da = neu.sichtErgaenzen(da, n);
    assert.deepEqual(da, JSON.parse(JSON.stringify(s)));
  }
  assert.ok(groesste < 2500, `${groesste} Zeichen je Takt`);
});

test('jagd/ holt von außen nur den Zufall und hält keinen Zustand auf der Modulebene', () => {
  const wurzel = new URL('../../src/jagd/', import.meta.url);
  const dateien = readdirSync(wurzel, { recursive: true }).map(String).filter((d) => d.endsWith('.ts'));
  assert.ok(dateien.length >= 20, `${dateien.length}`);
  for (const d of dateien) {
    const text = readFileSync(new URL(d.replaceAll('\\', '/'), wurzel), 'utf8');
    const tief = d.split(/[\\/]/).length;
    for (const [, von] of text.matchAll(/from '(\.[^']+)'/g)) {
      const hinaus = von!.split('../').length - 1;
      if (hinaus >= tief) assert.ok(von!.endsWith('/zufall.js'), `${d}: ${von}`);
    }
    assert.ok(!/Math\.random|Date\.now|performance\.now/.test(text), `${d} fragt Uhr oder Würfel`);
    assert.ok(!/^let |^var |^export let /m.test(text), `${d} hält Zustand auf der Modulebene`);
  }
  assert.equal(DT * TAKT, 1);
});
