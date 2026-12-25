/**
 * Bots: Sie spielen, was ein Mensch spielen könnte, und wissen nicht mehr als er.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DURCHGAENGE, GLAESER, MOEBEL, STARTPLAETZE, istVerdeckt, raumBei } from '../src/jagd/arena.js';
import { botAlienMit } from '../src/jagd/bots/alien.js';
import { netz, raummitte, sucheWege, wegNach, weit } from '../src/jagd/bots/gemeinsam.js';
import { botMenschMit } from '../src/jagd/bots/mensch.js';
import { JAGD, MENSCHEN, STAERKEN, type Staerke } from '../src/jagd/bots/werte.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Aktion, BotKontext, Ereignis, MenschId, Punkt3, Regelteil, Sicht } from '../src/jagd/typen.js';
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

const verstecke = (raum: string): Punkt3[] => netz().knoten.filter((n) => n.raum === raum && n.y === 0 && istVerdeckt(n.x, n.y, n.z));
const VERSTECKE = verstecke('start'), OFFEN = netz().knoten.filter((n) => n.raum === 'start' && n.y === 0 && !n.verdeckt);

// ---------------------------------------------------------------- Nur die Sicht

test('Bots kommen an nichts als die Sicht: kein Import der Welt, der Runde oder eines Regelteils', () => {
  const erlaubt = /^(\.\/(gemeinsam|werte)|\.\.\/(typen|werte|arena|bewegung))\.js$/;
  for (const datei of ['mensch', 'alien', 'gemeinsam', 'werte']) {
    const text = readFileSync(new URL(`../../src/jagd/bots/${datei}.ts`, import.meta.url), 'utf8');
    for (const [, woher] of text.matchAll(/from '([^']+)'/g)) assert.match(woher!, erlaubt, `${datei}.ts`);
  }
});

test('der Alien-Bot weiß nicht, wo Versteckte sind: Zwei Runden mit anderem Versteck, dieselben Handgriffe', () => {
  assert.ok(VERSTECKE.length > 5);
  for (const startwert of [3, 11, 29]) {
    const tat = [VERSTECKE[0]!, VERSTECKE[VERSTECKE.length >> 1]!, VERSTECKE.at(-1)!].map((ort) => {
      const r = runde(1, startwert);
      r.setzeBot(0, true);
      const zeilen = mitschrift(r, 0);
      // Geklopft wird höchstens irgendwohin, und danach sähe es ihn. Darum gilt der Vergleich, bis es zum ersten Mal klopft.
      for (let i = 0; i < 30 / DT; i++) { versetze(r.welt.menschen[0]!, ort); r.welt.menschen[0]!.aufgescheuchtBis = 0; r.schritt(); }
      return zeilen;
    });
    assert.ok(tat[0]!.length > 100);
    assert.deepEqual(tat[1], tat[0]);
    assert.deepEqual(tat[2], tat[0]);
  }
});

test('nach der Rückkehr fängt es von vorn an: im Startraum, und wo die Menschen jetzt stecken, weiß es nicht', () => {
  const lauf = (startwert: number, jetzt: Punkt3): { zeilen: { um: number; aktion: Aktion }[]; zuerst: string | null } => {
    const r = runde(1, startwert), f = r.welt.menschen[0]!;
    r.setzeBot(0, true);
    const halte = (ort: Punkt3) => (): void => { versetze(f, ort); f.aufgescheuchtBis = 0; };
    bis(r, () => stufe(r) === 'geht', halte(VERSTECKE[0]!));
    const zeilen = mitschrift(r, 0);
    bis(r, () => stufe(r) === null, halte(jetzt));
    const { hand } = r.welt.alien, zuerst = raumBei(hand.x, hand.z);
    for (let i = 0; i < 6 / DT; i++) { halte(jetzt)(); r.schritt(); }
    return { zeilen, zuerst };
  };
  for (let s = 1; s <= 8; s++) {
    const a = lauf(s, verstecke('kinder')[0]!);
    assert.equal(a.zuerst, 'start');
    assert.ok(a.zeilen.length > 50);
    assert.deepEqual(lauf(s, verstecke('kueche')[0]!), a);
    assert.deepEqual(lauf(s, verstecke('wohn')[0]!), a);
  }
});

test('es sucht das Haus ab: Sieht und hört es niemanden, war es nach einer Minute in jedem Zimmer', () => {
  for (let s = 1; s <= 5; s++) {
    const r = runde(1, s), f = r.welt.menschen[0]!, war = new Set<string>(), ort = { x: 14.5, y: -1.3, z: 8 };
    r.setzeBot(0, true);
    // Unter dem Boden, damit ihn auch das Klopfen nicht aufscheucht.
    const halte = (): void => { versetze(f, ort); f.gang = { nr: 2, rueck: false, von: ort, rest: 2.3, dauer: 4.6 }; };
    bis(r, () => stufe(r) === 'kommt', halte);
    for (let i = 0; i < 60 / DT; i++) { halte(); r.schritt(); if (stufe(r) === null) war.add(raumBei(r.welt.alien.hand.x, r.welt.alien.hand.z) ?? 'tisch'); }
    for (const raum of ['kinder', 'flur', 'kueche', 'wohn']) assert.ok(war.has(raum), `Startwert ${s}: nie in ${raum}`);
  }
});

test('es geht einem Geräusch nach, bevor es weitersucht', () => {
  let dort = 0;
  for (let s = 1; s <= 10; s++) {
    const r = runde(1, s), f = r.welt.menschen[0]!, laut = raummitte(s % 2 ? 'kinder' : 'kueche');
    r.setzeBot(0, true);
    versetze(f, VERSTECKE[0]!);
    const k = (r as unknown as { nach: { k: { melde(e: object): void } }[] }).nach[0]!.k;
    bis(r, () => r.welt.zeit > 6, () => { versetze(f, VERSTECKE[0]!); f.aufgescheuchtBis = 0; });
    k.melde({ art: 'geraeusch', quelle: 'poltern', x: laut.x, z: laut.z });
    let nah = Infinity;
    for (let i = 0; i < 4 / DT; i++) { versetze(f, VERSTECKE[0]!); f.aufgescheuchtBis = 0; r.schritt(); nah = Math.min(nah, weit(r.welt.alien.hand, laut)); }
    if (nah < 1) dort++;
  }
  assert.ok(dort >= 9, `nur ${dort} von 10`);
});

test('von zweien gleich weit weg jagt es den, der gerade an etwas arbeitet', () => {
  for (const wer of [0, 1] as const) for (let s = 1; s <= 5; s++) {
    const r = runde(2, s), { hand } = r.welt.alien, orte = [-2.5, 2.5].map((dx) => ({ x: hand.x + dx, y: 0, z: hand.z }));
    r.setzeBot(0, true);
    const zeilen = mitschrift(r, 0);
    for (let i = 0; i < 20; i++) { orte.forEach((o, j) => { const f = r.welt.menschen[j]!; versetze(f, o); if (j === wer) f.zustand = 'drueckt'; }); r.schritt(); }
    const ziele = zeilen.flatMap(({ aktion: a }) => (a.art === 'hand' ? [weit(a, orte[wer]!) < weit(a, orte[1 - wer]!)] : []));
    assert.ok(ziele.length > 5 && ziele.every(Boolean), `Startwert ${s}, ${wer} arbeitet: ${ziele}`);
  }
});

test('es bewacht kein volles Glas: höchstens ein paar Sekunden am Stück ist es in der Nähe', () => {
  for (let s = 1; s <= 5; s++) {
    const r = runde(2, s), [f, g] = r.welt.menschen;
    r.setzeBot(0, true);
    let nah = 0, laengste = 0;
    while (r.welt.zeit < 60) {
      Object.assign(f!, { imGlas: 0, zustand: 'im_glas', imGlasSeit: r.welt.zeit, x: GLAESER[0]!.x, z: GLAESER[0]!.z });
      r.welt.glaeser[0]!.insassen = [0];
      versetze(g!, verstecke('wohn')[0]!); g!.aufgescheuchtBis = 0;
      r.schritt();
      nah = stufe(r) === null && weit(r.welt.alien.hand, GLAESER[0]!) < JAGD.glasnah ? nah + DT : 0;
      laengste = Math.max(laengste, nah);
    }
    assert.ok(laengste < JAGD.bewachen + 2, `Startwert ${s}: ${laengste} s`);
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

const suche = (start: number, zu: number[] = []): ReturnType<typeof sucheWege> => sucheWege(netz(), { start, zu: new Set(zu), gesperrt: new Set(), hand: null });

test('das Wegenetz: Vom Start kommt man in jedes Zimmer und zu jedem Ausgang, solange einer der drei Wege offen ist', () => {
  const n = netz(), start = n.knoten.findIndex((k) => k.y === 0 && weit(k, STARTPLAETZE[0]!) < 0.6);
  for (const zu of [[0], [1], [2], [0, 1], [0, 2], [1, 2]]) {
    const karte = suche(start, zu), unten = n.knoten.filter((k) => k.y === 0);
    const da = unten.filter((k) => Number.isFinite(karte.dauer[k.nr]!)).length / unten.length;
    assert.ok(da > 0.97, `${zu} versperrt: nur ${da}`);
    for (const d of DURCHGAENGE.filter((x) => x.hinaus)) {
      const vor = n.knoten.filter((k) => Math.abs(k.y - d.a.y) < 0.3 && weit(k, d.a) < 0.6);
      assert.ok(vor.some((k) => Number.isFinite(karte.dauer[k.nr]!)), `${zu} versperrt: ${d.art} nicht erreichbar`);
    }
  }
  const eingesperrt = suche(start, [0, 1, 2]);
  assert.ok(n.knoten.every((k) => k.raum === 'start' || !Number.isFinite(eingesperrt.dauer[k.nr]!)), 'an allen drei Wegen vorbei aus dem Startraum');
});

test('das Wegenetz kennt auch die Möbel: Auf jedes, das eine Fläche hat, führt ein Sprung', () => {
  const n = netz(), start = n.knoten.findIndex((k) => k.y === 0 && weit(k, STARTPLAETZE[0]!) < 0.6), karte = suche(start);
  const fenster = DURCHGAENGE.find((d) => d.art === 'fenster')!;
  const oben = n.knoten.find((k) => Math.abs(k.y - fenster.a.y) < 0.01 && weit(k, fenster.a) < 0.6)!;
  assert.ok(wegNach(karte, oben.nr).some((w) => w.kante.art === 'springen'), 'ans Fenster geht es nur über einen Sprung');
  for (const m of MOEBEL.filter((x) => x.y <= 1.6 && x.b > 1.2 && x.t > 1.2)) {
    assert.ok(n.knoten.some((k) => k.y === m.y && weit(k, m) < 1.5 && Number.isFinite(karte.dauer[k.nr]!)), `${m.art} bei ${m.x} ${m.z}`);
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
    // Die Hand ist woanders, sonst säße er bei AB schon im Versteck.
    r.welt.alien.hand = { x: 26, y: 4.5, z: 14 };
    r.handeln(0, { art: 'hand', x: 26, z: 14, greift: false });
    versetze(f, OFFEN[(s * 53) % OFFEN.length]!);
    // Eingesperrt, sonst wäre er oft schon hindurch: Ohne Schatten steht er dann nur da.
    for (const d of r.welt.durchgaenge.slice(0, 3)) d.zustand = 'zu';
    while (r.welt.zeit < AB + 1.2) {
      jetzt = [];
      wurf = 0;
      r.schritt();
      if (r.welt.zeit >= AB && (f.verdeckt || !f.amBoden || f.gang)) offen = false;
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
    // Solange die Hand über dem Startraum hängt, geht niemand dorthin.
    r.handeln(0, { art: 'hand', x: 26, z: 14, greift: false });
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

test('ohne Alien finden sie allein hinaus: aus dem Startraum, durchs Haus, durch einen Ausgang, in jeder Runde', () => {
  const benutzt = new Set<string>();
  for (const staerke of STAERKEN) for (const menschen of [1, 2, 3] as const) for (let s = 1; s <= 4; s++) {
    const r = runde(menschen, s, true), neu = lausche(r);
    r.setzeBot(0, false);
    mit(r, 'mittel', staerke);
    while (!r.vorbei) { r.schritt(); for (const e of neu()) if (e.art === 'durchgang') benutzt.add(DURCHGAENGE[e.durchgang]!.art); }
    assert.equal(r.welt.ergebnis!.sieger, 'menschen', `${staerke}, ${menschen} Menschen, Startwert ${s}`);
    assert.ok(r.welt.zeit < 120, `${staerke}, ${menschen} Menschen, Startwert ${s}: ${r.welt.zeit} s`);
  }
  // Durch den Kriechgang geht nur, wer es muss oder sich nicht zeigen will: Er ist der längste Weg.
  for (const art of ['spalt', 'loch', 'klappe', 'fenster', 'luke']) assert.ok(benutzt.has(art), `nur ${[...benutzt]}`);
});

test('oben auf einem Glas bleibt er nicht stehen: Dort kennt das Wegenetz keine Stelle', () => {
  for (let s = 1; s <= 5; s++) {
    const r = runde(1, s), f = r.welt.menschen[0]!, g = GLAESER[s % 2]!;
    r.setzeBot(1, true);
    versetze(f, { x: g.x + 0.3, y: 1.8, z: g.z });
    r.schritt();
    assert.ok(f.y > 1.5, 'steht nicht auf dem Glas');
    takte(r, 60);
    assert.ok(f.y < 1.6, `Startwert ${s}: steht noch bei ${f.x} ${f.y} ${f.z}`);
  }
});

test('kommt die Hand herein, verschwinden sie: in ein Versteck oder aus dem Zimmer', () => {
  let weg = 0, n = 0;
  for (const raum of ['kinder', 'flur', 'kueche', 'wohn'] as const) for (let s = 1; s <= 6; s++) {
    const r = runde(1, s), f = r.welt.menschen[0]!, plaetze = netz().knoten.filter((k) => k.raum === raum && k.y === 0 && !k.verdeckt), hand = raummitte(raum);
    versetze(f, plaetze[(s * 41) % plaetze.length]!);
    r.setzeBot(1, true);
    r.handeln(0, { art: 'hand', x: hand.x, z: hand.z, greift: false });
    for (let i = 0; i < 4 / DT; i++) r.schritt();
    n++;
    if (f.verdeckt || raumBei(f.x, f.z) !== raum || f.gang) weg++;
  }
  assert.ok(weg / n > 0.85, `nur ${weg} von ${n}`);
});

// ---------------------------------------------------------------- Ganze Runden

for (const menschen of [1, 2, 3] as const) test(`${menschen} gegen das Alien, ganze Runden: Niemand steht grundlos länger als 6 s, und kein Takt dauert zu lange`, () => {
  let kosten = Infinity, faenge = 0;
  for (let s = 1; s <= 4; s++) {
    const r = runde(menschen, s, true), neu = lausche(r), steht = r.welt.menschen.map((f) => ({ x: f.x, y: f.y, z: f.z, ohne: 0, hand: 0 }));
    let ms = 0;
    for (const { teil } of botsVon(r)) {
      const echt = teil.schritt.bind(teil);
      teil.schritt = (k, dt) => { const t = process.cpuUsage(); echt(k, dt); const { user, system } = process.cpuUsage(t); ms += (user + system) / 1000; };
    }
    while (!r.vorbei) {
      r.schritt();
      faenge += neu().filter((e) => e.art === 'imGlas').length;
      r.welt.menschen.forEach((f, i) => {
        const a = steht[i]!; const { hand } = r.welt.alien;
        if (Math.hypot(f.x - a.x, f.y - a.y, f.z - a.z) > 0.3 || f.ort === 'frei' || f.imGlas !== null || f.zustand === 'zappelt') { steht[i] = { x: f.x, y: f.y, z: f.z, ohne: 0, hand: a.hand }; return; }
        // Grund ist: Er arbeitet, ist benommen, oder die Hand ist im Zimmer (oder war es eben) und er hält sich versteckt.
        if (stufe(r) === null && raumBei(hand.x, hand.z) === raumBei(f.x, f.z)) a.hand = r.welt.zeit;
        if (!f.tutAn && !(f.benommen > 0) && r.welt.zeit - a.hand > 2) a.ohne += DT;
        assert.ok(a.ohne <= 6, `Startwert ${s}, ${f.id} steht bei ${f.x} ${f.y} ${f.z}, Zeit ${r.welt.zeit}`);
      });
    }
    kosten = Math.min(kosten, ms / r.welt.takt / (menschen + 1));
  }
  // Rechenzeit statt Uhr und davon die beste Runde: Auf einem vollen Rechner wartet der Prozess, und mit der Uhr wurden so aus
  // 0,03 ms einmal 0,86.
  assert.ok(kosten <= 0.5, `${kosten} ms je Takt und Bot`);
  assert.ok(faenge > 0, 'kein einziger Fang');
});

test('das Alien fängt, wer im Offenen steht, und greift anfangs nicht', () => {
  for (const staerke of STAERKEN) {
    const r = runde(1, 9), f = r.welt.menschen[0]!, neu = lausche(r);
    r.setzeBot(0, true);
    mit(r, staerke);
    versetze(f, OFFEN[OFFEN.length >> 1]!);
    while (f.imGlas === null && r.welt.zeit < 60) r.schritt();
    assert.ok(f.imGlas !== null && r.welt.zeit > JAGD.anfang, `${staerke}: ${r.welt.zeit}`);
    assert.ok(neu().some((e) => e.art === 'imGlas'));
  }
});

test('gleicher Startwert, gleiche Stärke: dieselbe Runde; anderer Startwert: eine andere', () => {
  const lauf = (s: number, staerke: Staerke): string => { const r = mit(runde(3, s, true), staerke, staerke); takte(r, 1200); return JSON.stringify(r.welt); };
  for (const staerke of STAERKEN) assert.equal(lauf(5, staerke), lauf(5, staerke));
  assert.notEqual(lauf(5, 'mittel'), lauf(6, 'mittel'));
  assert.notEqual(lauf(5, 'leicht'), lauf(5, 'schwer'));
});

test('ein Bot übernimmt mitten in der Runde und gibt wieder ab, ohne dass die Figur weiterläuft', () => {
  const r = runde(2, 12);
  takte(r, 400);
  for (let i = 0; i < 6; i++) {
    for (const sitz of [0, 1, 2]) r.setzeBot(sitz, i % 2 === 0);
    takte(r, 100);
    if (i % 2 === 0) continue;
    const vorher = r.welt.menschen.map((f) => [f.x, f.z]);
    takte(r, 40);
    assert.deepEqual(r.welt.menschen.map((f) => [f.x, f.z]), vorher);
  }
});
