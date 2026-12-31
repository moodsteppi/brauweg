import assert from 'node:assert/strict';
import { test } from 'node:test';
import { leseAktion } from '../src/jagd/protokoll.js';
import type { Runde } from '../src/jagd/runde.js';
import { fallhoehe } from '../src/jagd/spiele/buecher.js';
import { neueAufgabe, spielFertig, spielSchritt, spielZug, type Urteil } from '../src/jagd/spiele/index.js';
import { passt } from '../src/jagd/spiele/rohr.js';
import { spielzeit, wackelt } from '../src/jagd/spiele/teller.js';
import type { Buch, KesselAufgabe, SpielArt, Spielaufgabe, SpielZug } from '../src/jagd/typen.js';
import { DT, SPIEL, WEG } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { SPIELE, bis, eigen, gleich, richtigerZug, rundeMit, spieler, stufe, takte } from './jagd-spiele-hilfe.js';

const sende = (r: Runde, zug: SpielZug, nr = r.welt.alien.pflicht!.nr + 1): boolean => r.handeln(0, { art: 'spiel', nr, zug });
const sekunden = (r: Runde, s: number): void => takte(r, Math.round(s / DT));
/** Was es dem Alien zu seinen Zügen sagte. `ab`: nur, was danach kam. Sonst seit dieser Aufgabe: Die erste der Runde ist nach WEG.hoechstens von selbst geschafft und sagt das auch. */
const zuege = (r: Runde, ab = eigen(r)?.seit ?? 0): (boolean | string)[] => r.sichtFuer(0).ereignisse.flatMap((e): (boolean | string)[] => (e.um < ab ? [] : e.art === 'spielZug' ? [e.gut] : e.art === 'spielFertig' ? ['fertig'] : []));

// Am Fernseher gibt es nichts zu knobeln (jagd-fernseher.test.ts).
for (const art of SPIELE.filter((s) => s !== 'fernseher')) {
  test(`${art}: nur mit der Sicht lösbar, geübt in 4 bis 9 s, auch mit 200 ms Leitung`, () => {
    for (const leitung of [0, 4]) for (let ab = 1; ab < 60; ab += 12) {
      const r = rundeMit(art, ab), seit = r.welt.zeit, spiele = spieler(r, { leitung });
      spiele();
      bis(r, () => r.welt.alien.pflicht!.fertigUm !== null || stufe(r) !== 'weg', spiele);
      const dauer = r.welt.zeit - seit;
      assert.ok(stufe(r) === 'weg', `Leitung ${leitung}: nicht fertig geworden`);
      assert.ok(dauer >= 3.5 && dauer <= 9, `Leitung ${leitung}: ${dauer} s`);
      assert.ok(!zuege(r, seit).includes(false), `Leitung ${leitung}: ${zuege(r, seit)}`);
      assert.equal(sende(r, { spiel: 'kessel', haelt: true }), false, 'danach nimmt das Spiel nichts mehr an');
    }
  });

  test(`${art}: ein verändertes Gerät ist nicht vor ${WEG.schnellstens} s fertig`, () => {
    const r = rundeMit(art), seit = r.welt.zeit;
    while (r.welt.alien.pflicht!.fertigUm === null && r.welt.zeit - seit < 9) {
      for (let i = 0; i < 60; i++) {
        const a = eigen(r)!.aufgabe!, um = r.welt.zeit;
        sende(r, a.art === 'kessel' ? { spiel: 'kessel', haelt: i % 2 === 0 } : a.art === 'fliege' ? { spiel: 'fliege', x: a.x, y: a.y }
          : a.art === 'suppe' ? { spiel: 'suppe', winkel: ((i * 0.3) % 1) * 2 * Math.PI - Math.PI } : a.art === 'teller' ? { spiel: 'teller', teller: i % 4, um }
          : a.art === 'buecher' ? { spiel: 'buecher', x: a.plan[a.dran]?.x ?? 0.5, um } : richtigerZug(a, um) ?? { spiel: 'kabel', kabel: 0, stecker: 0 });
      }
      r.schritt();
    }
    const { fertigUm } = r.welt.alien.pflicht!;
    assert.ok(fertigUm === null || fertigUm - seit >= WEG.schnellstens - 1e-6, `${fertigUm} ${seit}`);
  });
}

test('jede Zugnummer gilt nur einmal, eine Lücke schadet nicht', () => {
  const r = rundeMit('kabel');
  sekunden(r, 1);
  const zug = richtigerZug(eigen(r)!.aufgabe!, r.welt.zeit)!;
  assert.equal(sende(r, zug, 3), true);
  sekunden(r, 1);
  const naechster = richtigerZug(eigen(r)!.aufgabe!, r.welt.zeit)!;
  for (const nr of [1, 2, 3]) assert.equal(sende(r, naechster, nr), false);
  assert.equal(eigen(r)!.nr, 3);
  assert.equal(sende(r, naechster, 9), true);
  assert.deepEqual(zuege(r), [true, true]);
});

test('ein Fehler sperrt 0,8 s, ein Zug für ein anderes Spiel ist keiner', () => {
  const r = rundeMit('socken');
  sekunden(r, 1);
  const a = eigen(r)!.aufgabe!;
  assert.ok(a.art === 'socken');
  assert.equal(sende(r, { spiel: 'fliege', x: 0.5, y: 0.5 }), false);
  assert.equal(eigen(r)!.sperre, 0);
  const b = a.socken.findIndex((s) => !gleich(s, a.socken[0]!, 'farbe'));
  assert.equal(sende(r, { spiel: 'socken', a: 0, b }), true, 'gewertet, als Fehler');
  assert.equal(eigen(r)!.sperre, WEG.sperre);
  sekunden(r, 0.75);
  assert.equal(sende(r, richtigerZug(a, r.welt.zeit)!), false);
  sekunden(r, 0.05);
  assert.equal(eigen(r)!.sperre, 0);
  assert.equal(sende(r, richtigerZug(a, r.welt.zeit)!), true);
  assert.deepEqual(zuege(r), [false, true]);
});

test('Fällt ein Teller oder ein Buch, endet die Sperre genau dann, wenn es weitergeht, auch wenn der Server spät davon erfährt', () => {
  for (const art of ['teller', 'buecher'] as const) {
    const r = rundeMit(art, 1), p = r.welt.alien.pflicht!;
    bis(r, () => p.gesperrtBis > 0);
    const a = p.aufgabe!, weiter = a.art === 'teller' ? a.ab : a.art === 'buecher' ? a.steht : NaN;
    assert.ok(Math.abs(p.gesperrtBis - weiter) < 1e-9 && p.gesperrtBis < r.welt.zeit + WEG.sperre - 0.3, `${art}: ${p.gesperrtBis} ${weiter}`);
  }
});

test('Kabel und Socken: zu schnell nach dem letzten guten Zug abgewiesen, Verbundenes bleibt verbunden', () => {
  for (const art of ['kabel', 'socken'] as const) {
    const r = rundeMit(art);
    assert.equal(sende(r, richtigerZug(eigen(r)!.aufgabe!, r.welt.zeit)!), false, 'gleich im ersten Takt');
    sekunden(r, SPIEL[art].abstand);
    const erster = richtigerZug(eigen(r)!.aufgabe!, r.welt.zeit)!;
    assert.equal(sende(r, erster), true);
    const zweiter = richtigerZug(eigen(r)!.aufgabe!, r.welt.zeit)!;
    assert.notDeepEqual(zweiter, erster);
    assert.equal(sende(r, zweiter), false);
    sekunden(r, SPIEL[art].abstand);
    assert.equal(sende(r, erster), false, 'schon erledigt, aber kein Fehler');
    assert.equal(sende(r, zweiter), true);
    assert.deepEqual(zuege(r), [true, true]);
  }
});

test('Kabel: Farbe und Form gehören fest zusammen, falscher Stecker ist ein Fehler', () => {
  const r = rundeMit('kabel');
  sekunden(r, 1);
  const a = eigen(r)!.aufgabe!;
  assert.ok(a.art === 'kabel');
  for (const nach of ['farbe', 'form'] as const) assert.deepEqual(a.kabel.map((k): number => a.stecker.findIndex((s) => s[nach] === k[nach])).sort(), [0, 1, 2, 3]);
  for (const k of a.kabel) assert.equal(a.stecker.findIndex((s) => s.farbe === k.farbe), a.stecker.findIndex((s) => s.form === k.form));
  assert.equal(sende(r, { spiel: 'kabel', kabel: 0, stecker: a.stecker.findIndex((s) => s.farbe !== a.kabel[0]!.farbe) }), true);
  assert.deepEqual(zuege(r), [false]);
});

test('Socken: vier Paare und eine übrig', () => {
  const a = eigen(rundeMit('socken'))!.aufgabe!;
  assert.ok(a.art === 'socken');
  const je = new Map<string, number>();
  for (const s of a.socken) je.set(`${s.farbe} ${s.muster}`, (je.get(`${s.farbe} ${s.muster}`) ?? 0) + 1);
  assert.deepEqual([...je.values()].sort(), [1, 2, 2, 2, 2]);
  assert.equal(new Set(a.socken.map((s) => s.muster)).size, 5);
});

test('Kessel: zu früh, zu spät und Überlaufen sind Fehler; bis 200 ms zu spät zählt noch', () => {
  const giesse = (wieLange: (b: { von: number; bis: number; tempo: number }) => number): (boolean | string)[] => {
    const r = rundeMit('kessel');
    assert.equal(sende(r, { spiel: 'kessel', haelt: false }), false, 'losgelassen, ohne gedrückt zu haben');
    assert.equal(sende(r, { spiel: 'kessel', haelt: true }), true);
    assert.equal(sende(r, { spiel: 'kessel', haelt: true }), false, 'zweimal gedrückt');
    takte(r, Math.round(wieLange((r.welt.alien.pflicht!.aufgabe as KesselAufgabe).becher[0]!) / DT));
    sende(r, { spiel: 'kessel', haelt: false });
    return zuege(r);
  };
  assert.deepEqual(giesse((b) => (b.von + b.bis) / 2 / b.tempo), [true]);
  assert.deepEqual(giesse((b) => b.von / b.tempo - 0.15), [false]);
  assert.deepEqual(giesse((b) => b.bis / b.tempo + 0.15), [true]);
  assert.deepEqual(giesse((b) => b.bis / b.tempo + 0.3), [false]);
  assert.deepEqual(giesse(() => 4), [false], 'übergelaufen, und das späte Loslassen ist kein zweiter Fehler');
});

test('Fliege: Wo sie vor 200 ms war, zählt; wo sie lange vorher war oder nie, nicht. Jede Runde ist schneller', () => {
  /** `ab`: In dieser Runde ist sie zwei Sekunden später wirklich woanders; auf mancher Bahn kommt sie gerade dann zurück. */
  const schlag = (vorher: number, ab = 1): (boolean | string)[] => {
    const r = rundeMit('fliege', ab);
    sekunden(r, 1);
    const wege: { x: number; y: number }[] = [];
    for (let i = 0; i < 40; i++) { const a = eigen(r)!.aufgabe!; assert.ok(a.art === 'fliege'); wege.push({ x: a.x, y: a.y }); r.schritt(); }
    const a = eigen(r)!.aufgabe!;
    assert.ok(a.art === 'fliege');
    if (Math.hypot(a.x - wege[0]!.x, a.y - wege[0]!.y) < 0.3) { assert.ok(ab < 50, 'sie fliegt nicht'); return schlag(vorher, ab + 1); }
    sende(r, { spiel: 'fliege', ...wege[40 - Math.round(vorher / DT)]! });
    return zuege(r);
  };
  assert.deepEqual(schlag(0.05), [true]);
  assert.deepEqual(schlag(0.2), [true]);
  assert.deepEqual(schlag(2), [false]);
  const p = rundeMit('fliege').welt.alien.pflicht!.aufgabe!;
  assert.ok(p.art === 'fliege');
  assert.equal(p.fluege.length, 5);
  for (const [i, f] of p.fluege.entries()) for (const t of [f.tempoX, f.tempoY]) {
    const stufeTempo = SPIEL.fliege.schneller ** i;
    assert.ok(Math.abs(t) >= SPIEL.fliege.tempo.von * stufeTempo && Math.abs(t) <= SPIEL.fliege.tempo.bis * stufeTempo);
  }
});

test('Suppe: zügig ist gut, hastig spritzt, hin und her zählt nicht, gebündelte Züge schaden nicht', () => {
  /** Rührt `s` Sekunden; `buendel` Züge kommen je auf einmal an. */
  const ruehre = (rundenJeSekunde: (t: number) => number, s: number, buendel = 1): Runde => {
    const r = rundeMit('suppe');
    let winkel = 0, wartend: number[] = [];
    for (let i = 0; i < s / DT; i++) {
      winkel += rundenJeSekunde(i * DT) * DT;
      wartend.push((winkel - Math.round(winkel)) * 2 * Math.PI);
      if (wartend.length === buendel) { for (const w of wartend) sende(r, { spiel: 'suppe', winkel: w }); wartend = []; }
      r.schritt();
    }
    return r;
  };
  assert.deepEqual(zuege(ruehre(() => 1.2, 5.3)), [true, true, true, true, true, true, 'fertig']);
  assert.deepEqual(zuege(ruehre(() => -1.2, 5.3)), [true, true, true, true, true, true, 'fertig'], 'andersherum auch');
  assert.deepEqual(zuege(ruehre(() => 1.2, 4, 4)), [true, true, true, true], '200 ms gestockt');
  assert.ok(zuege(ruehre(() => 2.2, 2)).includes(false));
  assert.deepEqual(zuege(ruehre((t) => (t % 1 < 0.5 ? 1 : -1), 6)), []);
});

// ---------------------------------------------------------------- Die sechs neuen, für sich

const neu = <A extends SpielArt>(art: A, startwert: number, zeit = 0): Extract<Spielaufgabe, { art: A }> => neueAufgabe(art, zufallAus(startwert * 31), zeit) as Extract<Spielaufgabe, { art: A }>;

test('Rohr: ein zusammenhängender Weg, kein Stück liegt am Anfang richtig, acht bis zehn Drehungen; Wasser füllt nur, was der Reihe nach passt', () => {
  const wege = new Set<string>();
  for (let s = 0; s < 300; s++) {
    const a = neu('rohr', s);
    wege.add(a.teile.map((t) => `${t.spalte}${t.zeile}`).join());
    assert.equal(new Set(a.teile.map((t) => `${t.spalte} ${t.zeile}`)).size, 6);
    a.teile.forEach((t, i) => {
      assert.ok(t.spalte >= 0 && t.spalte < 3 && t.zeile >= 0 && t.zeile < 3 && !passt(t));
      const n = a.teile[i + 1], [dx, dy] = [[0, -1], [1, 0], [0, 1], [-1, 0]][t.aus]!;
      if (n) assert.ok(n.spalte === t.spalte + dx! && n.zeile === t.zeile + dy! && n.ein === (t.aus + 2) % 4, 'Ende an Anfang');
      else assert.deepEqual([t.spalte, t.aus], [2, 1], 'rechts hinaus');
    });
    assert.deepEqual([a.teile[0]!.spalte, a.teile[0]!.ein], [0, 3], 'links hinein');
    let drehungen = 0;
    // Von hinten nach vorn: Erst mit dem ersten Stück läuft das Wasser, dann aber gleich bis zum Ende.
    for (let i = 5; i >= 0; i--) while (!passt(a.teile[i]!)) { drehungen++; assert.equal(spielZug(a, { spiel: 'rohr', teil: i }, 0), i === 0 && passt(a.teile[0]!) ? 'gut' : 'weiter'); }
    assert.ok(drehungen >= SPIEL.rohr.drehungen.von && drehungen <= SPIEL.rohr.drehungen.bis, `${drehungen}`);
    assert.ok(a.voll === 6 && spielFertig(a));
    assert.equal(spielZug(a, { spiel: 'rohr', teil: 2 }, 0), 'nichts', 'Volles dreht sich nicht mehr');
  }
  assert.equal(wege.size, 6);
});

test('Müll: vier und vier, nie mehr als drei gleiche hintereinander; mittendrin tauschen die Tonnen, und so lange zählt kein Wurf', () => {
  for (let s = 0; s < 300; s++) {
    const { stuecke } = neu('muell', s), glas = stuecke.filter((x) => x.sorte === 'glas').length;
    assert.ok(stuecke.length === SPIEL.muell.stuecke && glas >= 3 && glas <= 5, `${glas}`);
    stuecke.forEach((_, i) => assert.ok(i < 3 || new Set(stuecke.slice(i - 3, i + 1).map((x) => x.sorte)).size === 2));
  }
  const a = neu('muell', 3), links = a.glasLinks, wirf = (um: number, richtig = true): Urteil => spielZug(a, { spiel: 'muell', seite: ((a.stuecke[a.getan]!.sorte === 'glas') === a.glasLinks) === richtig ? 'links' : 'rechts', um }, um);
  assert.deepEqual([wirf(1), wirf(2), wirf(3, false), a.getan, wirf(4), wirf(5)], ['gut', 'gut', 'falsch', 2, 'gut', 'gut']);
  assert.equal(a.glasLinks, !links);
  assert.deepEqual([wirf(5.4), wirf(5.4, false), wirf(5.5)], ['nichts', 'nichts', 'gut']);
});

test('Katze: Der Napf steht nach jedem Treffer woanders, ein Schuss daneben ist ein Fehler und lässt ihn stehen', () => {
  for (let s = 0; s < 300; s++) {
    const a = neu('katze', s);
    a.naepfe.forEach((n, i) => assert.ok(Math.abs(n.winkel) <= SPIEL.katze.streut + 1e-9 && (i === 0 || Math.abs(n.winkel - a.naepfe[i - 1]!.winkel) >= SPIEL.katze.weg - 1e-9 && SPIEL.katze.weg > SPIEL.katze.trifft)));
  }
  const a = neu('katze', 1), [erster] = a.naepfe, schiesse = (winkel: number): Urteil => spielZug(a, { spiel: 'katze', winkel }, 0);
  assert.deepEqual([schiesse(erster!.winkel + SPIEL.katze.trifft + 0.01), a.treffer, schiesse(erster!.winkel - SPIEL.katze.trifft + 0.01), a.treffer, schiesse(erster!.winkel)], ['falsch', 0, 'gut', 1, 'falsch']);
});

test('Teller: Nur wer wackelt, darf angestoßen werden; bei jedem Fehler steht alles still, und fällt einer, dauert es länger', () => {
  for (let s = 0; s < 100; s++) assert.deepEqual([...neu('teller', s).faellt].sort((x, y) => x - y), [0, 1, 2, 3].map((i) => SPIEL.teller.erster + SPIEL.teller.wackelt + i * SPIEL.teller.danach));
  const a = neu('teller', 2, 10), stoss = (teller: number, um: number): Urteil => spielZug(a, { spiel: 'teller', teller, um }, um), erster = a.faellt.indexOf(Math.min(...a.faellt)), ruhig = a.faellt.indexOf(Math.max(...a.faellt));
  assert.equal(stoss(ruhig, 11), 'falsch');
  assert.ok(Math.abs(spielzeit(a, 11.7) - 1) < 1e-9 && Math.abs(spielzeit(a, 11.9) - 1.1) < 1e-9, 'steht 0,8 s');
  assert.equal(stoss(erster, 11.5), 'nichts', 'solange zählt auch kein Stoß');
  assert.equal(stoss(erster, 12), 'gut');
  assert.equal(wackelt(a, erster, 12), 0);
  // Niemand rührt mehr etwas an: Der nächste fällt, steht wieder auf dem Stab, und das Ziel rückt weg.
  assert.deepEqual([spielSchritt(a, 14), a.ziel], ['falsch', SPIEL.teller.halten + SPIEL.teller.dazu]);
  assert.equal(spielFertig(a), false);
});

test('Bücher: Jedes ist mit dem Korb zu erreichen, ein verpasstes kommt am Ende noch einmal, und alles hängt so lange still', () => {
  for (let s = 0; s < 300; s++) {
    const { plan } = neu('buecher', s, 5);
    assert.ok(plan[0]!.landet >= 6 && plan.length === SPIEL.buecher.anzahl);
    plan.forEach((b, i) => assert.ok(b.x >= SPIEL.buecher.rand && b.x <= 1 - SPIEL.buecher.rand && (i === 0 || Math.abs(b.x - plan[i - 1]!.x) <= SPIEL.buecher.sprung + 1e-9)));
  }
  const a = neu('buecher', 1), [b0, b1] = a.plan as [Buch, Buch], zweites = b1.landet, letztes = a.plan.at(-1)!.landet;
  // Kommt der Zug von vor dem Aufprall erst danach an, zählt er trotzdem: Der Korb stand schon dort.
  assert.equal(spielZug(a, { spiel: 'buecher', x: 0, um: b0.landet - 0.3 }, b0.landet - 0.3), 'weiter');
  assert.equal(spielZug(a, { spiel: 'buecher', x: b0.x, um: b0.landet }, b0.landet), 'weiter');
  assert.equal(spielZug(a, { spiel: 'buecher', x: 1, um: b0.landet - 0.1 }, b0.landet - 0.1), 'nichts', 'überholt');
  assert.equal(spielSchritt(a, b0.landet), 'gut');
  const weg = b1.x > 0.5 ? 0 : 1;
  spielZug(a, { spiel: 'buecher', x: weg, um: zweites - 0.2 }, zweites - 0.2);
  assert.equal(spielSchritt(a, zweites), 'falsch');
  assert.deepEqual([a.plan.length, a.plan.at(-1)!.x, a.gefangen], [9, b1.x, 1]);
  assert.ok(a.plan.at(-1)!.landet > letztes + WEG.sperre && Math.abs(a.plan[7]!.landet - letztes - WEG.sperre) < 1e-9);
  assert.equal(fallhoehe(a, a.plan[2]!, zweites + 0.1), fallhoehe(a, a.plan[2]!, zweites + WEG.sperre), 'in der Luft angehalten');
});

test('Lampe: In jedem Drittel liegt eine Sicherung, keine gleich im Licht und keine am unteren Rand; gedrückt zählt sie nur, wenn der Kegel auf ihr lag', () => {
  const { licht, drittel, mitteFrei } = SPIEL.lampe;
  for (let s = 0; s < 300; s++) for (const [i, f] of neu('lampe', s).sicherungen.entries()) {
    assert.ok(f.lang >= drittel[i]!.von && f.lang <= drittel[i]!.bis && f.kurz >= 0.15 && f.kurz <= 0.85);
    // Beide Bildschirmseiten in Punkten: hochkant 400 breit und 580 hoch, quer 720 breit und 360 hoch.
    for (const [l, k] of [[580, 400], [720, 360]] as const) assert.ok(Math.hypot((f.lang - 0.5) * l, (f.kurz - 0.5) * k) > licht * k || Math.abs(f.kurz - 0.5) >= mitteFrei - 1e-9, 'im Anfangslicht');
  }
  const a = neu('lampe', 1), [f] = a.sicherungen;
  assert.equal(spielZug(a, { spiel: 'lampe', nr: 0, lang: f!.lang + 0.4, kurz: f!.kurz }, 0), 'nichts', 'im Dunkeln');
  assert.deepEqual([spielZug(a, { spiel: 'lampe', nr: 0, lang: f!.lang + 0.1, kurz: f!.kurz }, 0), spielZug(a, { spiel: 'lampe', nr: 0, lang: f!.lang, kurz: f!.kurz }, 0), a.drin], ['gut', 'nichts', [true, false, false]]);
});

test('die Lösung geht nur so weit an das Gerät wie nötig', () => {
  const felder = (r: Runde): string[] => Object.keys(eigen(r)!.aufgabe!).sort();
  assert.deepEqual(felder(rundeMit('kessel')), ['anzahl', 'art', 'becher', 'haeltSeit', 'voll']);
  const k = eigen(rundeMit('kessel'))!.aufgabe!;
  assert.ok(k.art === 'kessel' && k.becher && !Array.isArray(k.becher), 'nur der Becher, der dran ist');
  assert.deepEqual(felder(rundeMit('fliege')), ['anzahl', 'art', 'runde', 'umkreis', 'x', 'y'], 'keine Flugbahn');
  assert.deepEqual(felder(rundeMit('suppe')), ['anzahl', 'art', 'hast', 'runden']);
  assert.deepEqual(felder(rundeMit('kabel')), ['art', 'kabel', 'stecker', 'verbunden']);
  assert.deepEqual(felder(rundeMit('socken')), ['art', 'socken']);
});

test('leseAktion lässt nur saubere Züge durch', () => {
  const gut: SpielZug[] = [
    { spiel: 'kessel', haelt: true }, { spiel: 'fliege', x: 0, y: 1 }, { spiel: 'suppe', winkel: -Math.PI }, { spiel: 'kabel', kabel: 3, stecker: 0 }, { spiel: 'socken', a: 0, b: 8 },
    { spiel: 'rohr', teil: 5 }, { spiel: 'muell', seite: 'links', um: 3 }, { spiel: 'katze', winkel: -0.4 }, { spiel: 'teller', teller: 3, um: 1.5 }, { spiel: 'buecher', x: 1, um: 0 }, { spiel: 'lampe', nr: 2, lang: 0, kurz: 1 },
  ];
  for (const zug of gut) assert.deepEqual(leseAktion({ art: 'spiel', nr: 1, zug: { ...zug, boese: 1 }, mehr: 2 }), { art: 'spiel', nr: 1, zug });
  for (const zug of [
    null, [], 'kessel', {}, { spiel: 'tee' }, { spiel: 'kessel' }, { spiel: 'kessel', haelt: 1 }, { spiel: 'fliege', x: 1.01, y: 0 }, { spiel: 'fliege', x: NaN, y: 0 },
    { spiel: 'suppe', winkel: 3.2 }, { spiel: 'suppe', winkel: Infinity }, { spiel: 'kabel', kabel: 4, stecker: 0 }, { spiel: 'kabel', kabel: 0.5, stecker: 0 },
    { spiel: 'kabel', kabel: '0', stecker: 0 }, { spiel: 'socken', a: 1, b: 1 }, { spiel: 'socken', a: -1, b: 1 }, { spiel: 'socken', a: 0, b: 9 },
    { spiel: 'rohr', teil: 6 }, { spiel: 'muell', seite: 'oben', um: 3 }, { spiel: 'muell', seite: 'links' }, { spiel: 'katze', winkel: 4 }, { spiel: 'teller', teller: 4, um: 1 }, { spiel: 'teller', teller: 0, um: NaN },
    { spiel: 'buecher', x: 1.1, um: 0 }, { spiel: 'lampe', nr: 3, lang: 0, kurz: 0 }, { spiel: 'lampe', nr: 0, lang: -0.1, kurz: 0 },
  ]) assert.equal(leseAktion({ art: 'spiel', nr: 1, zug }), null, JSON.stringify(zug));
  for (const nr of [undefined, 0, -1, 1.5, '1', NaN, 2 ** 60]) assert.equal(leseAktion({ art: 'spiel', nr, zug: gut[0] }), null, `nr ${nr}`);
});
