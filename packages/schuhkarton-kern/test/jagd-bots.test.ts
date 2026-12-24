/**
 * Bots: Sie spielen, was ein Mensch spielen könnte, und wissen nicht mehr als er.
 *
 * Manche Prüfungen brauchen Regelteile, die eigene Aufgaben sind (Bauen, Hand des Aliens). Fehlt einer, sagt die Prüfung das
 *   und wird übersprungen; sobald er da ist, läuft sie von selbst mit.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KLAPPEN, PLATTFORMEN, RAND, STARTPLAETZE, istVerdeckt } from '../src/jagd/arena.js';
import { botAlienMit } from '../src/jagd/bots/alien.js';
import { HINAUS, bauKanten, bauplaetze, netz, sucheWege, wegNach, weit } from '../src/jagd/bots/gemeinsam.js';
import { botMenschMit } from '../src/jagd/bots/mensch.js';
import { MENSCHEN, STAERKEN, type Staerke } from '../src/jagd/bots/werte.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Aktion, BotKontext, Ereignis, MenschId, Punkt, Punkt3, Regelteil, Sicht } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde, takte } from './jagd-hilfe.js';
import { bis, stufe } from './jagd-spiele-hilfe.js';

type Angemeldet = { teil: Regelteil<BotKontext>; k: BotKontext };
const botsVon = (r: Runde): Angemeldet[] => (r as unknown as { bots: Angemeldet[] }).bots;
const ereignisse = (r: Runde): { ereignis: Ereignis }[] => (r as unknown as { gemerkt: { ereignis: Ereignis }[] }).gemerkt;

/** Setzt andere Bots ein. Die Runde selbst kennt keine Stärke, sie nimmt immer die mittlere. */
function mit(r: Runde, alien: Staerke, mensch: Staerke = 'mittel'): Runde {
  for (const b of botsVon(r)) {
    b.teil = (b.teil.name === 'bot-alien' ? botAlienMit(alien) : botMenschMit(mensch))();
    b.teil.start(b.k);
  }
  return r;
}
/** Schreibt mit, was ein Sitz tut. */
function mitschrift(r: Runde, sitz: number): { um: number; aktion: Aktion }[] {
  const zeilen: { um: number; aktion: Aktion }[] = [], echt = r.handeln.bind(r);
  r.handeln = (s, aktion) => {
    if (s === sitz) zeilen.push({ um: r.welt.zeit, aktion: structuredClone(aktion) });
    return echt(s, aktion);
  };
  return zeilen;
}
/** Jedes Ereignis genau einmal. */
function lausche(r: Runde): () => Ereignis[] {
  let nr = 0;
  return () => {
    const neu = ereignisse(r).map((g) => g.ereignis).filter((e) => e.nr > nr);
    nr = Math.max(nr, ...neu.map((e) => e.nr));
    return neu;
  };
}

const UNTER_LINKS: Punkt3 = { x: PLATTFORMEN[0]!.x, y: 0, z: PLATTFORMEN[0]!.z };
const VERSTECKE = netz().knoten.filter((n) => n.y === 0 && istVerdeckt(n.x, n.y, n.z));
const OFFEN = netz().knoten.filter((n) => n.y === 0 && !n.verdeckt);

const kannBauen = (() => {
  const r = runde(1), p = bauplaetze().find((x) => x.art === 'leiter')!;
  versetze(r.welt.menschen[0]!, netz().knoten[p.knoten]!);
  r.schritt();
  return r.handeln(1, { art: 'bauen', bauwerk: 'leiter', ort: p.ort });
})();
const kannGreifen = (() => {
  const r = runde(1), vorher = { ...r.welt.alien.hand };
  r.handeln(0, { art: 'hand', x: 2, z: 2, greift: false });
  takte(r, 10);
  return weit(vorher, r.welt.alien.hand) > 0.5;
})();
const ohneBauen = kannBauen ? false : 'bauen.ts ist noch leer';
const ohneHand = kannGreifen ? false : 'alien-hand.ts ist noch leer';

// ---------------------------------------------------------------- Nur die Sicht

test('Bots kommen an nichts als die Sicht: kein Import der Welt, der Runde oder eines Regelteils', () => {
  const erlaubt = /^(\.\/(gemeinsam|werte)|\.\.\/(typen|werte|arena|bewegung))\.js$/;
  for (const datei of ['mensch', 'alien', 'gemeinsam', 'werte']) {
    const text = readFileSync(new URL(`../../src/jagd/bots/${datei}.ts`, import.meta.url), 'utf8');
    for (const [, woher] of text.matchAll(/from '([^']+)'/g)) assert.match(woher!, erlaubt, `${datei}.ts`);
  }
});

test('der Alien-Bot weiß nicht, wo Versteckte sind: Zwei Runden mit anderem Versteck, dieselben Handgriffe', () => {
  assert.ok(VERSTECKE.length > 20);
  for (const startwert of [3, 11, 29]) {
    const tat = [VERSTECKE[0]!, VERSTECKE[VERSTECKE.length >> 1]!, VERSTECKE.at(-1)!].map((ort) => {
      const r = runde(1, startwert);
      r.setzeBot(0, true);
      const zeilen = mitschrift(r, 0);
      // Der Klopfer darf ihn treffen; stehen soll er trotzdem, wo er steht. Aufheben würde er sonst etwas anderes.
      for (let i = 0; i < 30 / DT; i++) { versetze(r.welt.menschen[0]!, ort); r.welt.teile.length = 0; r.schritt(); }
      return zeilen;
    });
    assert.ok(tat[0]!.length > 100);
    assert.deepEqual(tat[1], tat[0]);
    assert.deepEqual(tat[2], tat[0]);
  }
});

test('nach der Rückkehr kennt es nur, was es vorher sah: Es sucht dort und nicht, wo der Mensch jetzt steckt', () => {
  const lauf = (startwert: number, jetzt: Punkt3): { zeilen: { um: number; aktion: Aktion }[]; naechste: number } => {
    const r = runde(1, startwert), f = r.welt.menschen[0]!;
    r.setzeBot(0, true);
    const halte = (ort: Punkt3) => (): void => { versetze(f, ort); r.welt.teile.length = 0; };
    const zuletzt = OFFEN[(startwert * 37) % OFFEN.length]!;
    bis(r, () => stufe(r) === 'ruf', halte(UNTER_LINKS));
    let imRuf = 0;
    bis(r, () => stufe(r) !== 'ruf', () => halte(++imRuf > 72 ? zuletzt : UNTER_LINKS)());
    const zeilen = mitschrift(r, 0);
    bis(r, () => stufe(r) === null, halte(jetzt));
    const da = r.welt.zeit;
    for (let i = 0; i < 6 / DT; i++) { halte(jetzt)(); r.schritt(); }
    const naechste = Math.min(...zeilen.filter((z) => z.um >= da).map(({ aktion: a }) => (a.art === 'hand' ? weit(a as Punkt, zuletzt) : Infinity)));
    return { zeilen, naechste };
  };
  let dort = 0;
  for (let s = 1; s <= 12; s++) {
    const a = lauf(s, VERSTECKE[0]!);
    assert.deepEqual(lauf(s, VERSTECKE.at(-1)!), a);
    if (a.naechste < 1.5) dort++;
  }
  // Nicht jedes Mal zuerst, es streift auch woanders umher; durch Zufall käme es auf eins oder zwei.
  assert.ok(dort >= 6, `nur ${dort} von 12 Mal an der alten Stelle`);
});

test('von zweien gleich weit weg jagt es den mit dem weiteren Bau', () => {
  for (const weiter of [0, 1] as const) for (let s = 1; s <= 5; s++) {
    const r = runde(2, s), { hand } = r.welt.alien, orte = [-3, 3].map((dx) => ({ x: hand.x + dx, y: 0, z: 9.7 }));
    r.setzeBot(0, true);
    orte.forEach((o, i) => r.welt.baustellen.push({ id: 900 + i, art: 'leiter', ort: { ...o, z: o.z + 0.8, viertel: 0, hoehe: 2.5 }, von: r.welt.menschen[i]!.id, drin: i === weiter ? { brett: 2, schnur: 1 } : {}, baut: [], fortschritt: i === weiter ? 0.5 : 0, seit: 0 }));
    const zeilen = mitschrift(r, 0);
    for (let i = 0; i < 20; i++) { orte.forEach((o, j) => versetze(r.welt.menschen[j]!, o)); r.schritt(); }
    const ziele = zeilen.flatMap(({ aktion: a }) => (a.art === 'hand' ? [weit(a, orte[weiter]!) < weit(a, orte[1 - weiter]!)] : []));
    assert.ok(ziele.length > 5 && ziele.every(Boolean), `Startwert ${s}, Bau bei ${weiter}: ${ziele}`);
  }
});

test('während es weg ist, führt der Alien-Bot keine Hand', () => {
  const r = runde(1, 4);
  r.setzeBot(0, true);
  bis(r, () => stufe(r) === 'weg');
  const zeilen = mitschrift(r, 0);
  bis(r, () => stufe(r) !== 'weg');
  assert.ok(zeilen.length > 2);
  assert.deepEqual([...new Set(zeilen.map((z) => z.aktion.art))], ['spiel']);
});

// ---------------------------------------------------------------- Minispiele

test('Minispiele: jede Stärke braucht 7 bis 13 s, stärkere weniger, und manchmal geht etwas daneben', () => {
  const mittel: number[] = [];
  for (const staerke of STAERKEN) {
    const dauern: number[] = [], arten = new Set<string>();
    let fehler = 0, fertig = 0, begonnen = 0;
    for (let s = 1; s <= 24; s++) {
      const r = runde(1, s);
      mit(r, staerke);
      let gewertet = false, gesperrt = false, vorher = stufe(r);
      while (!r.vorbei) {
        // Es geht nur um die Spiele; dazwischen ruht der Bot.
        r.setzeBot(0, stufe(r) === 'geht' || stufe(r) === 'weg');
        r.schritt();
        if (stufe(r) !== 'weg') { gewertet = false; gesperrt = false; if (stufe(r) === 'kommt' && vorher === 'weg') begonnen++; vorher = stufe(r); continue; }
        vorher = 'weg';
        const e = r.sichtFuer(0, r.letztesEreignis).alien.pflicht!.eigen!;
        if (gewertet) continue;
        if (e.sperre > 0 && !gesperrt) fehler++;
        gesperrt = e.sperre > 0;
        if (!e.fertig) continue;
        gewertet = true;
        arten.add(r.welt.alien.pflicht!.spiel);
        dauern.push(r.welt.zeit - e.seit);
        fertig++;
      }
    }
    assert.equal(fertig, begonnen, `${staerke}: nicht jedes Spiel geschafft`);
    assert.equal(arten.size, 5, `${staerke}: nur ${[...arten]}`);
    assert.ok(Math.min(...dauern) >= 7 && Math.max(...dauern) <= 13, `${staerke}: ${Math.min(...dauern)} bis ${Math.max(...dauern)} s`);
    assert.ok(fehler > 0 && fehler < dauern.length, `${staerke}: ${fehler} Fehler in ${dauern.length} Spielen`);
    mittel.push(dauern.reduce((a, b) => a + b, 0) / dauern.length);
  }
  assert.ok(mittel[0]! > mittel[1]! && mittel[1]! > mittel[2]!, `Mittel ${mittel}`);
});

// ---------------------------------------------------------------- Wege

test('das Wegenetz: Vom Start kommt man auf jede Ebene, oben aber nicht überallhin und auf den Rand nur über ein Bauwerk', () => {
  const n = netz(), start = n.knoten.findIndex((k) => k.y === 0 && weit(k, STARTPLAETZE[0]!) < 0.6);
  const karte = sucheWege(n, { start, traegt: false, bau: bauKanten(n, [], 0), voll: [], gesperrt: new Set(), hand: null });
  const da = (y: number): number => n.knoten.filter((k) => k.y === y && Number.isFinite(karte.dauer[k.nr]!)).length / n.knoten.filter((k) => k.y === y).length;
  for (const y of [0, 2.5]) assert.ok(da(y) > 0.95, `Ebene ${y}: nur ${da(y)}`);
  // Nach ganz oben führt nur eine feste Leiter, und nur auf das Stück in der Mitte.
  assert.ok(da(5) > 0.1 && da(5) < 1, `Ebene 5: ${da(5)}`);
  assert.equal(da(RAND.y), 0);
  const oben = n.knoten.find((k) => k.y === 5 && Number.isFinite(karte.dauer[k.nr]!))!;
  assert.ok(wegNach(karte, oben.nr).some((w) => w.kante.art === 'klettern'));
});

test('für jedes Bauwerk, das hinausführt, kennen die Bots Plätze', () => {
  for (const art of HINAUS) assert.ok(bauplaetze().some((p) => p.art === art), art);
});

test('jeden Platz, den die Bots kennen, nimmt bauen.ts auch an', { skip: ohneBauen }, () => {
  for (const p of bauplaetze()) {
    const r = runde(1);
    r.schritt();
    versetze(r.welt.menschen[0]!, netz().knoten[p.knoten]!);
    assert.ok(r.handeln(1, { art: 'bauen', bauwerk: p.art, ort: p.ort }), `${p.art} bei ${p.ort.x} ${p.ort.y} ${p.ort.z}`);
  }
});

// ---------------------------------------------------------------- Menschen

test('gilt ihm der Schatten, rennt er nach 0,25 bis 0,5 s los; übersieht er ihn, höchstens doppelt so spät', () => {
  const AB = 1;
  /** Was er tut; mit Schatten holt das Alien ab AB über ihm aus. Nur seine Augen sehen das, die Welt bleibt, wie sie ist. */
  const lauf = (staerke: Staerke, s: number, schatten: boolean): { aktionen: string[]; offen: boolean } => {
    const r = runde(1, s, true), f = r.welt.menschen[0]!, aktionen: string[] = [];
    mit(r, 'mittel', staerke);
    r.setzeBot(0, false);
    const b = botsVon(r).find((x) => x.teil.name === 'bot-mensch')!, { k } = b;
    let offen = true, jetzt: string[] = [], wurf = 0;
    b.k = {
      get takt() { return k.takt; }, get zeit() { return k.zeit; }, zahlen: k.zahlen, botSitze: k.botSitze,
      // Jeder Takt würfelt für sich: Sonst verschöbe die gezogene Reaktionszeit alle späteren Würfe, und beide liefen deshalb auseinander.
      zufall: () => zufallAus(s * 100_003 + k.takt * 31 + wurf++)(),
      sichtFuer: (sitz) => {
        const sicht = k.sichtFuer(sitz);
        if (!schatten || sicht.zeit < AB) return sicht;
        return { ...sicht, alien: { ...sicht.alien, anlauf: { x: f.x + 0.3, y: f.y, z: f.z, seit: AB, dauer: 9 } } } as Sicht;
      },
      handeln: (sitz, a) => { jetzt.push(JSON.stringify(a)); return k.handeln(sitz, a); },
    };
    versetze(f, OFFEN[(s * 53) % OFFEN.length]!);
    while (r.welt.zeit < AB + 1.2) {
      jetzt = [];
      wurf = 0;
      r.schritt();
      if (r.welt.zeit >= AB && (f.verdeckt || !f.amBoden)) offen = false;
      aktionen.push(jetzt.join());
    }
    return { aktionen, offen };
  };
  for (const staerke of STAERKEN) {
    const { reaktion, uebersieht } = MENSCHEN[staerke];
    let spaet = 0, n = 0;
    for (let s = 1; s <= 100; s++) {
      const mitSchatten = lauf(staerke, s, true), ohne = lauf(staerke, s, false);
      if (!ohne.offen) continue;
      const anders = mitSchatten.aktionen.findIndex((a, i) => a !== ohne.aktionen[i]), nach = (anders + 1) * DT - AB;
      n++;
      assert.ok(anders >= 0 && nach >= 0.25 - 1e-6 && nach <= 2 * reaktion[1] + 2 * DT, `${staerke}, Startwert ${s}: ${nach} s`);
      if (nach > reaktion[1] + 2 * DT) spaet++;
    }
    assert.ok(n >= 20, `${staerke}: nur ${n} im Offenen`);
    assert.ok(spaet / n <= uebersieht + 0.2, `${staerke}: ${spaet} von ${n} zu spät`);
  }
});

test('ein Gefangener bleibt nicht allein: Der andere holt ihn heraus', () => {
  let geholt = 0;
  for (let s = 1; s <= 6; s++) {
    const r = runde(2, s), f = r.welt.menschen[0]!, g = r.welt.glaeser[s % 2]!, neu = lausche(r);
    r.setzeBot(2, true);
    r.schritt();
    versetze(f, { x: g.x, y: 0, z: g.z });
    f.imGlas = g.nr; f.zustand = 'im_glas'; f.imGlasSeit = r.welt.zeit; f.faenge = 1;
    g.insassen.push(f.id);
    while (r.welt.zeit < 25 && !geholtVon(neu(), r.welt.menschen[1]!.id)) r.schritt();
    if (f.imGlas === null && r.welt.zeit < 25) geholt++;
  }
  assert.equal(geholt, 6);
});
const geholtVon = (e: Ereignis[], wer: MenschId): boolean => e.some((x) => x.art === 'befreit' && x.von.includes(wer));

test('ohne Alien finden sie allein hinaus: sammeln, bauen, klettern, aussteigen', { skip: ohneBauen }, () => {
  const gebaut = new Set<string>();
  for (const staerke of STAERKEN) for (const [menschen, s] of [[1, 3], [1, 8], [2, 5], [3, 6]] as const) {
    const r = runde(menschen, s, true), neu = lausche(r);
    r.setzeBot(0, false);
    mit(r, 'mittel', staerke);
    while (!r.vorbei) { r.schritt(); for (const e of neu()) if (e.art === 'bauwerkFertig') gebaut.add(e.bauwerk); }
    assert.equal(r.welt.ergebnis!.sieger, 'menschen', `${staerke}, ${menschen} Menschen, Startwert ${s}`);
  }
  assert.ok(gebaut.size >= 2, `nur ${[...gebaut]}`);
});

test('auf einem Pappdach unter der Plattform bleibt er nicht stehen: Dort kennt das Wegenetz keine Stelle', () => {
  for (let s = 1; s <= 5; s++) {
    const r = runde(1, s), f = r.welt.menschen[0]!;
    r.welt.bauwerke.push({ id: 900, art: 'pappdach', ort: { x: 4.75, y: 0, z: 1.75, viertel: 2, hoehe: 0 }, seit: 0, wackelt: 0, pauseBis: 0, hub: 0 });
    r.setzeBot(1, true);
    versetze(f, { x: 4.4, y: 1.7, z: 2.85 });
    r.schritt();
    assert.ok(f.y > 1.5, 'steht nicht auf dem Dach');
    takte(r, 60);
    assert.ok(f.y < 1 || f.y > 2, `Startwert ${s}: steht noch bei ${f.x} ${f.y} ${f.z}`);
  }
});

/** Ein Seil von E1 bis zum Rand und einer, der davorsteht. */
function amSeil(menschen: 1 | 2, startwert: number): Runde {
  const r = runde(menschen, startwert);
  r.welt.bauwerke.push({ id: 900, art: 'hakenseil', ort: { x: 9.25, y: 2.5, z: 0.8, viertel: 2, hoehe: 5 }, seit: 0, wackelt: 0, pauseBis: 0, hub: 0 });
  versetze(r.welt.menschen[0]!, { x: 9.25, y: 2.5, z: 2 });
  r.setzeBot(1, true);
  return r;
}
/** Wie lange er höchstens am Stück an einer Stelle steht. */
function stehtHoechstens(r: Runde, sekunden: number): number {
  const f = r.welt.menschen[0]!;
  let ort = { x: f.x, y: f.y, z: f.z }, seit = r.welt.zeit, laengste = 0;
  for (const bis = r.welt.zeit + sekunden; r.welt.zeit < bis;) {
    r.schritt();
    if (Math.hypot(f.x - ort.x, f.y - ort.y, f.z - ort.z) > 0.3) { ort = { x: f.x, y: f.y, z: f.z }; seit = r.welt.zeit; }
    laengste = Math.max(laengste, r.welt.zeit - seit);
  }
  return laengste;
}

test('reißt das Alien ihm das Seil weg, drückt er nicht weiter gegen die Wand', { skip: ohneBauen }, () => {
  for (let s = 1; s <= 5; s++) {
    const r = amSeil(1, s), f = r.welt.menschen[0]!;
    for (let i = 0; i < 100 && f.klettertAn === null; i++) r.schritt();
    assert.equal(f.klettertAn, 'bauwerk-900', `Startwert ${s}: will nicht hinauf`);
    r.welt.bauwerke.length = 0;
    // Wieder unten sein und sich etwas Neues vornehmen dauert keine zwei Sekunden; vorher waren es fast fünf.
    const steht = stehtHoechstens(r, 5);
    assert.ok(steht < 2.5, `Startwert ${s}: ${steht} s`);
  }
});

test('ist das Seil besetzt, läuft er nicht dahinter, und wird es frei, kommt er hinauf', { skip: ohneBauen }, () => {
  for (let s = 1; s <= 5; s++) {
    const r = amSeil(2, s), [f, anderer] = [r.welt.menschen[0]!, r.welt.menschen[1]!];
    // Der andere greift das Seil erst, wenn er schon darauf zuläuft: Ist es von Anfang an voll, sucht er ohnehin einen anderen Weg.
    let besetzt = false, dahinter = 0;
    for (let i = 0; i < 120; i++) {
      besetzt ||= f.z < 1.6;
      if (besetzt) { versetze(anderer, { x: 9.25, y: 4.5, z: 0.95 }); anderer.klettertAn = 'bauwerk-900'; }
      r.welt.teile.length = 0;
      r.schritt();
      if (f.z < 0.6 && Math.abs(f.x - 9.25) < 0.6) dahinter += DT;
    }
    assert.ok(besetzt, `Startwert ${s}: will nicht hinauf`);
    assert.ok(dahinter < 1.5, `Startwert ${s}: steht ${dahinter} s hinter dem Seil`);
    versetze(anderer, { x: 20, y: 0, z: 5 });
    // Auf „klettert irgendwo“ zu warten genügt nicht: Auf dem Rückweg nimmt er auch das Netz.
    for (let i = 0; i < 20 / DT && f.klettertAn !== 'bauwerk-900' && f.ort !== 'frei'; i++) { r.welt.teile.length = 0; r.schritt(); }
    assert.equal(f.klettertAn, 'bauwerk-900', `Startwert ${s}: kommt nicht hinauf`);
  }
});

test('kommt es zurück, stehen mehr in Deckung als sonst', () => {
  const anteil = { sonst: [0, 0], kommt: [0, 0] };
  for (let s = 1; s <= 6; s++) {
    const r = runde(3, s, true);
    r.setzeBot(0, false);
    let vorher: string | null = null;
    const zaehle = (a: number[]): void => { for (const f of r.welt.menschen) if (f.ort === 'arena' && f.imGlas === null) { a[1]!++; if (f.verdeckt) a[0]!++; } };
    while (!r.vorbei) {
      r.schritt();
      const jetzt = stufe(r);
      if (jetzt === 'weg' && vorher === 'weg' && r.welt.takt % 20 === 0) zaehle(anteil.sonst);
      if (jetzt === null && vorher === 'kommt') zaehle(anteil.kommt);
      vorher = jetzt;
    }
  }
  const [sonst, kommt] = [anteil.sonst, anteil.kommt].map((a) => a[0]! / a[1]!) as [number, number];
  assert.ok(anteil.kommt[1]! >= 20 && kommt > 0.6 && kommt > sonst + 0.15, `sonst ${sonst}, bei der Rückkehr ${kommt} (${anteil.kommt[1]})`);
});

// ---------------------------------------------------------------- Ganze Runden

for (const menschen of [1, 2, 3] as const) test(`${menschen} gegen das Alien, ganze Runden: Niemand steht grundlos länger als 6 s, und kein Takt dauert zu lange`, () => {
  let kosten = Infinity, faenge = 0;
  for (let s = 1; s <= 4; s++) {
    const r = runde(menschen, s, true), neu = lausche(r), steht = r.welt.menschen.map((f) => ({ x: f.x, y: f.y, z: f.z, ohne: 0 }));
    let ms = 0;
    for (const { teil } of botsVon(r)) {
      const echt = teil.schritt.bind(teil);
      teil.schritt = (k, dt) => { const t = process.cpuUsage(); echt(k, dt); const { user, system } = process.cpuUsage(t); ms += (user + system) / 1000; };
    }
    while (!r.vorbei) {
      r.schritt();
      faenge += neu().filter((e) => e.art === 'imGlas').length;
      r.welt.menschen.forEach((f, i) => {
        const a = steht[i]!;
        if (Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) > 0.3 || f.ort === 'frei' || f.imGlas !== null || f.zustand === 'gehoben' || f.zustand === 'zappelt') { steht[i] = { x: f.x, y: f.y, z: f.z, ohne: 0 }; return; }
        // Grund ist: Er arbeitet, ist benommen oder wartet vor einer Klappe, in der sich etwas rührt.
        const klappe = r.welt.nachschub.klappen.some((x) => x.zustand !== 'zu' && weit(KLAPPEN[x.nr]!, f) < 1.2);
        if (!f.tutAn && !(f.benommen > 0) && !klappe) a.ohne += DT;
        assert.ok(a.ohne <= 6, `Startwert ${s}, ${f.id} steht bei ${f.x} ${f.y} ${f.z}, Zeit ${r.welt.zeit}`);
      });
    }
    kosten = Math.min(kosten, ms / r.welt.takt / (menschen + 1));
  }
  // Rechenzeit statt Uhr und davon die beste Runde: Auf einem vollen Rechner wartet der Prozess, und mit der Uhr wurden so aus
  // 0,03 ms einmal 0,86.
  assert.ok(kosten <= 0.5, `${kosten} ms je Takt und Bot`);
  if (kannGreifen) assert.ok(faenge > 0, 'kein einziger Fang');
});

test('das Alien fängt, wer im Offenen steht, und greift anfangs nicht', { skip: ohneHand }, () => {
  for (const staerke of STAERKEN) {
    const r = runde(1, 9), f = r.welt.menschen[0]!, neu = lausche(r);
    r.setzeBot(0, true);
    mit(r, staerke);
    versetze(f, OFFEN[OFFEN.length >> 1]!);
    while (f.imGlas === null && r.welt.zeit < 40) r.schritt();
    assert.ok(f.imGlas !== null && r.welt.zeit > 8, `${staerke}: ${r.welt.zeit}`);
    assert.ok(neu().some((e) => e.art === 'imGlas'));
  }
});

test('gleicher Startwert, gleiche Stärke: dieselbe Runde; anderer Startwert: eine andere', () => {
  const lauf = (s: number, staerke: Staerke): string => { const r = mit(runde(3, s, true), staerke, staerke); takte(r, 1200); return JSON.stringify(r.welt); };
  for (const staerke of STAERKEN) assert.equal(lauf(5, staerke), lauf(5, staerke));
  assert.notEqual(lauf(5, 'mittel'), lauf(6, 'mittel'));
  assert.notEqual(lauf(5, 'leicht'), lauf(5, 'schwer'));
});

test('ein Bot übernimmt mitten in der Runde und gibt wieder ab, ohne etwas gedrückt zu lassen', () => {
  const r = runde(2, 12);
  takte(r, 400);
  for (let i = 0; i < 6; i++) {
    for (const sitz of [0, 1, 2]) r.setzeBot(sitz, i % 2 === 0);
    if (i % 2 === 1) assert.ok(r.welt.menschen.every((f) => !f.tut), 'der Knopf ist noch unten');
    takte(r, 200);
  }
});
