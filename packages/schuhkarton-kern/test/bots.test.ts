/** Die Bots: Was sie sehen dürfen, wie schnell sie drücken, und dass sie in beiden Rollen wirklich spielen. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Aktion, BotKontext, Rolle, Sicht } from '../src/typen.js';
import { Runde } from '../src/runde.js';
import { botAlien } from '../src/bots/alien.js';
import { botMensch } from '../src/bots/mensch.js';
import { ALIEN, TAKT } from '../src/werte.js';
import { auswerten, spieleBots } from './bot-runden.js';
import { runde, sitze, takte } from './hilfe.js';

/** Hört mit, was die Bots einer Runde drücken. Nur von außen, an der Stelle, an der auch der Server hineingeht. */
function mithoeren(r: Runde): { sitz: number; zeit: number; aktion: Aktion }[] {
  const liste: { sitz: number; zeit: number; aktion: Aktion }[] = [], handeln = r.handeln.bind(r);
  r.handeln = (sitz: number, aktion: Aktion): boolean => { liste.push({ sitz, zeit: r.welt.zeit, aktion }); return handeln(sitz, aktion); };
  return liste;
}

/** Der Kontext, den die Runde ihren Bots wirklich gibt. */
const botKontexte = (r: Runde): BotKontext[] => (r as unknown as { bots: { k: BotKontext }[] }).bots.map((b) => b.k);

test('ein Bot bekommt genau die Sicht, die ein Spieler auf seinem Sitz bekäme', () => {
  const r = runde(3, 11, true);
  for (const k of botKontexte(r)) for (const s of r.sitze) k.sichtFuer(s.nr);
  for (let i = 0; i < 90 * TAKT; i++) {
    const seit = r.letztesEreignis;
    // Vorher einmal ablesen, damit beide dieselben Ereignisse „noch nicht“ kennen.
    for (const k of botKontexte(r)) for (const s of r.sitze) k.sichtFuer(s.nr);
    r.schritt();
    if (i % 50 !== 0) continue;
    // Die Bots der Runde haben in diesem Takt vielleicht schon selbst hingesehen; Ereignisse prüft der Test darunter.
    const ohne = ({ ereignisse: _e, ...rest }: Sicht): Omit<Sicht, 'ereignisse'> => rest;
    for (const k of botKontexte(r)) for (const s of r.sitze) assert.deepEqual(ohne(k.sichtFuer(s.nr)), ohne(r.sichtFuer(s.nr, seit)));
  }
});

test('im Kontext eines Bots steht nichts als die eigene Sicht: keine Welt, kein fremder Sitz', () => {
  const r = new Runde({ startwert: 3, sitze: sitze(2).map((s, i) => ({ ...s, bot: i !== 1 })) });
  for (const k of botKontexte(r)) {
    assert.deepEqual(Object.keys(k).sort(), ['botSitze', 'handeln', 'sichtFuer', 'takt', 'zahlen', 'zeit', 'zufall']);
    assert.throws(() => k.sichtFuer(1), /spielt kein Bot/);
    assert.equal(k.handeln(1, { art: 'laufen', x: 1, z: 0 }), false);
  }
});

test('jeder Bot fragt nur nach seinen eigenen Sitzen, und Geheimes steht in der Sicht des Alien-Bots nicht', () => {
  for (const [fabrik, rolle] of [[botAlien, 'alien'], [botMensch, 'mensch']] as [typeof botAlien, Rolle][]) {
    const r = runde(3, 5, true), echt = botKontexte(r)[0]!, bot = fabrik();
    const gefragt = new Set<number>(), gedrueckt = new Set<number>(), gelesen: Sicht[] = [];
    // Ein Kontext mit Fallen: Jeder Zugriff auf etwas, das nicht zum Vertrag gehört, fiele hier auf.
    const k = new Proxy(echt, {
      get(ziel, name, empf) {
        assert.ok(['takt', 'zeit', 'zahlen', 'zufall', 'botSitze', 'sichtFuer', 'handeln'].includes(String(name)), `Bot greift nach ${String(name)}`);
        if (name === 'sichtFuer') return (sitz: number) => { gefragt.add(sitz); const s = echt.sichtFuer(sitz); gelesen.push(s); return s; };
        if (name === 'handeln') return (sitz: number, a: Aktion) => { gedrueckt.add(sitz); return echt.handeln(sitz, a); };
        return Reflect.get(ziel, name, empf);
      },
    });
    bot.start(k);
    for (let i = 0; i < 100 * TAKT; i++) { r.schritt(); bot.schritt(k, 1 / TAKT); }
    const eigene = r.sitze.filter((s) => s.rolle === rolle).map((s) => s.nr);
    assert.deepEqual([...gefragt].sort(), eigene);
    assert.deepEqual([...gedrueckt].sort(), eigene);
    assert.ok(gelesen.length > 100);
    if (rolle !== 'alien') continue;
    for (const s of gelesen) {
      assert.equal(s.wuensche.geheim, undefined);
      assert.equal(s.wege.paket.insasse, undefined);
      assert.ok(s.menschen.every((f) => f.geheim === undefined && f.zustand !== 'versteckt'));
      assert.ok(s.wege.tunnel.every((t) => t.entdeckt));
      assert.ok(s.ereignisse.every((e) => !['versteckt', 'material', 'kisteBestiegen', 'gegraben', 'geraeusch'].includes(e.art)));
    }
  }
});

test('kein Bot drückt schneller als ein Mensch', () => {
  const r = runde(3, 21, true), liste = mithoeren(r);
  while (!r.vorbei && r.welt.zeit < 240) r.schritt();
  const druecke = new Set(['benutzen', 'schenken', 'pruefen', 'regal', 'schuetteln', 'kippen', 'wunsch']);
  for (const s of r.sitze) {
    const eigene = liste.filter((a) => a.sitz === s.nr);
    assert.ok(eigene.length > 20, `Sitz ${s.nr} tut nichts`);
    // Zwischen zwei Blicken ändert sich nichts: höchstens gut fünf Mal je Sekunde.
    const zeiten = [...new Set(eigene.map((a) => a.zeit))];
    for (let i = 1; i < zeiten.length; i++) assert.ok(zeiten[i]! - zeiten[i - 1]! >= 0.149, `Sitz ${s.nr}: ${zeiten[i]! - zeiten[i - 1]!} s`);
    const tipper = eigene.filter((a) => druecke.has(a.aktion.art) || (a.aktion.art === 'halten' && a.aktion.an));
    for (let i = 1; i < tipper.length; i++) {
      if (tipper[i]!.aktion.art === 'wunsch' || tipper[i - 1]!.aktion.art === 'wunsch') continue;
      assert.ok(tipper[i]!.zeit - tipper[i - 1]!.zeit >= 0.249, `Sitz ${s.nr} drückt nach ${tipper[i]!.zeit - tipper[i - 1]!.zeit} s wieder`);
    }
  }
});

test('gleicher Startwert, gleicher Verlauf', () => {
  const spiel = (): string => { const r = runde(2, 8, true); takte(r, 120 * TAKT); return JSON.stringify(r.welt); };
  assert.equal(spiel(), spiel());
});

test('ein Bot übernimmt mitten in der Runde, auch mit etwas in der Hand, und gibt den Sitz wieder her', () => {
  const r = runde(2, 4), f = r.welt.menschen[0]!;
  takte(r, 20 * TAKT);
  const stuhl = r.welt.moebel.find((m) => m.art === 'stuhl')!;
  Object.assign(f, { x: stuhl.x, z: stuhl.z - 0.7 });
  assert.ok(r.handeln(1, { art: 'benutzen', ziel: stuhl.id }));
  assert.equal(f.traegt, stuhl.id);
  r.setzeBot(1, true);
  const liste = mithoeren(r);
  let weg = 0, vorher = { x: f.x, z: f.z };
  for (let i = 0; i < 40 * TAKT; i++) { r.schritt(); weg += Math.hypot(f.x - vorher.x, f.z - vorher.z); vorher = { x: f.x, z: f.z }; }
  assert.ok(weg > 3, `lief nur ${weg} m`);
  assert.ok(liste.length > 0 && liste.every((a) => a.sitz === 1), 'nur der übernommene Sitz wird gespielt');
  r.setzeBot(1, false);
  liste.length = 0;
  takte(r, 5 * TAKT);
  assert.deepEqual(liste, []);
  assert.equal(f.tempo, 0);
});

test('ein Mensch-Bot mit Werkzeug gräbt sich in zwei Nächten allein hinaus', () => {
  // Das Alien rührt sich nicht: keine Geschenke, also auch keine Kiste. Es bleibt nur der Tunnel unter dem Bett.
  for (const startwert of [7, 12, 15]) {
    const r = new Runde({ startwert, sitze: sitze(1).map((s) => ({ ...s, bot: s.rolle === 'mensch' })) });
    r.welt.menschen[0]!.material.push('loeffel');
    const wege: string[] = [];
    while (!r.vorbei) { r.schritt(); if (r.welt.wege.tunnel.some((t) => t.fertig)) wege.push('fertig'); }
    assert.ok(wege.length > 0, `Startwert ${startwert}: ${JSON.stringify(r.welt.wege.tunnel)}`);
    assert.equal(r.welt.ergebnis?.sieger, 'menschen', `Startwert ${startwert}`);
  }
});

test('ein Mensch-Bot schiebt ein Möbel für den Turm wirklich an die Wand, statt es immer wieder loszulassen', () => {
  // Das Alien rührt sich nicht. Tisch 3 steht anfangs mitten im Zimmer, zu weit weg von der Wand für einen Turm.
  let geschoben = 0;
  for (const startwert of [1, 2, 3, 4]) {
    const r = new Runde({ startwert, sitze: sitze(1).map((s) => ({ ...s, bot: s.rolle === 'mensch' })) });
    const vorher = new Map(r.welt.moebel.map((m) => [m.id, { x: m.x, z: m.z }]));
    const griffe = mithoeren(r);
    while (!r.vorbei && r.welt.zeit < 240) r.schritt();
    if (r.welt.moebel.some((m) => { const v = vorher.get(m.id); return v && m.art === 'tisch' && Math.hypot(m.x - v.x, m.z - v.z) > 0.3; })) geschoben++;
    assert.ok(griffe.filter((a) => a.aktion.art === 'halten' && a.aktion.an).length < 60, `Startwert ${startwert} greift ohne Ende`);
  }
  assert.ok(geschoben >= 2, `nur in ${geschoben} von 4 Runden wurde der Tisch bewegt`);
});

test('kein Mensch-Bot steht lange tatenlos herum, wenn er einen Ort zum Schlendern nicht erreicht', () => {
  // In diesen Runden standen Bots 62 und 43 s da, als ein unerreichbarer Ort das Schlendern noch sperrte.
  for (const startwert of [38, 32]) {
    const b = spieleBots(startwert, 2);
    assert.equal(b.fehler, null);
    for (const v of b.verharrt) assert.ok(v.dauer < 35, `Startwert ${startwert}: Sitz ${v.sitz} verharrt ${v.dauer} s ab ${v.ab} s`);
  }
});

test('wo es nichts mehr zu graben gibt, zieht der Mensch-Bot nicht immer wieder am Teppich', () => {
  const b = spieleBots(84, 3);
  assert.equal(b.fehler, null);
  for (const v of b.verharrt) assert.ok(v.imGriff < 3, `Sitz ${v.sitz} zieht ab ${v.ab} s auf der Stelle`);
});

test('vor der Hand versteckt sich der Mensch-Bot oder läuft weg, und in der Hand zappelt er', () => {
  let versteckt = 0, gezappelt = 0, gehoben = 0;
  for (const startwert of [1, 2, 3, 4, 5, 6]) {
    const r = new Runde({ startwert, sitze: sitze(1).map((s) => ({ ...s, bot: s.rolle === 'mensch' })) }), f = r.welt.menschen[0]!;
    const liste = mithoeren(r);
    let seit: number | null = null;
    // Eine hartnäckige Hand: Sie bleibt über der Figur, drückt immer wieder zu und hält fest, was sie hat.
    for (let i = 0; i < 60 * TAKT; i++) {
      if (i > 5 * TAKT && i % 5 === 0 && f.zustand !== 'gehoben' && f.zustand !== 'zappelt') {
        r.handeln(0, { art: 'blick', x: f.x, z: f.z });
        if (!r.welt.alien.anlauf) r.handeln(0, { art: 'hand', x: f.x, y: 1.5, z: f.z, greift: i % 10 === 0 });
      }
      r.schritt();
      if (f.versteckIn !== null) { versteckt++; break; }
      if (f.zustand === 'gehoben' && seit === null) { seit = r.welt.zeit; gehoben++; }
      if (seit !== null && r.welt.zeit - seit > 3) break;
    }
    const tipper = liste.filter((a) => a.aktion.art === 'zappeln');
    if (tipper.length) {
      gezappelt++;
      assert.ok(tipper[0]!.zeit - seit! >= 0.2, 'erst nach einer Schrecksekunde');
      for (let i = 1; i < tipper.length; i++) assert.ok(tipper[i]!.zeit - tipper[i - 1]!.zeit >= 0.249);
    }
  }
  assert.ok(versteckt > 0, 'niemand versteckte sich');
  assert.equal(gezappelt, gehoben, 'wer in der Hand hängt, zappelt');
  assert.ok(gehoben > 0, 'niemand wurde erwischt');
});

/** Nur das Alien ist ein Bot, und es ist Nacht. Der Mensch steht vor dem Haus auf dem Tisch, neben der ruhenden Hand, die ihn sonst verdeckt; `licht`: Dorthin fällt der Lampenkegel. */
function nachtsMitAlienBot(startwert: number, wach: boolean, licht: { x: number; z: number }) {
  const r = new Runde({ startwert, sitze: sitze(1).map((s) => ({ ...s, bot: s.rolle === 'alien' })) }), { alien, menschen } = r.welt;
  while (r.welt.uhr.phase !== 'nacht') r.schritt();
  takte(r, 5 * TAKT);
  Object.assign(menschen[0]!, { ort: 'tisch', x: 5, z: 7, y: 0 });
  alien.blick = { ...licht };
  alien.blickZiel = { ...licht };
  if (wach) alien.wachBis = r.welt.zeit + ALIEN.wachDauer;
  const liste = mithoeren(r), seit = r.letztesEreignis;
  takte(r, ALIEN.wachDauer * TAKT);
  return { arten: new Set(liste.map((a) => a.aktion.art)), gefangen: r.sichtFuer(1, seit).ereignisse.some((e) => e.art === 'gefangen') };
}

test('nachts geweckt nimmt der Alien-Bot den Becher, sobald er im Licht jemanden auf dem Tisch sieht, sonst leuchtet er', () => {
  let gefangen = 0;
  for (const startwert of [1, 2, 3, 4, 5]) {
    const gesehen = nachtsMitAlienBot(startwert, true, { x: 5, z: 7 });
    assert.ok(gesehen.arten.has('becher'), `Startwert ${startwert}: kein Becher`);
    if (gesehen.gefangen) gefangen++;
    // Im Dunkeln und im Schlaf sieht es niemanden. Käme hier ein Becher, wüsste der Bot mehr als ein Spieler.
    const dunkel = nachtsMitAlienBot(startwert, true, { x: 3, z: 1 });
    assert.ok(dunkel.arten.has('blick') && !dunkel.arten.has('becher'), `Startwert ${startwert}: ${[...dunkel.arten]}`);
    assert.equal(nachtsMitAlienBot(startwert, false, { x: 5, z: 7 }).arten.size, 0, `Startwert ${startwert}: handelt im Schlaf`);
  }
  assert.ok(gefangen >= 3, `wer stehen bleibt, wird meist gefangen, hier nur ${gefangen} von 5`);
});

test('der Alien-Bot erfüllt Wünsche, die Mensch-Bots wählen sie und holen sich Material', () => {
  const alle = [31, 32, 33, 34].map((s) => spieleBots(s, 3)), z = auswerten(alle) as { fehler: number; ereignisse: Record<string, number> };
  assert.equal(z.fehler, 0, alle.map((b) => b.fehler).join('\n'));
  for (const art of ['wunschGewaehlt', 'wunschErfuellt', 'material', 'geprueft', 'kisteBestiegen']) assert.ok(z.ereignisse[art]! > 0, `${art} kam nie vor: ${JSON.stringify(z.ereignisse)}`);
});
