import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BAUMASS, FEST, GLAESER, GLEIS, INNEN, KLETTERSTELLEN, RAND, WAGENMASS, flaecheUnter, grundriss, hoeheAuf, istFrei, passt, unterkante } from '../src/jagd/arena.js';
import { abbrechen, pruefeBauplatz, sucheBauplatz, type Bauender, type Baulage } from '../src/jagd/bauen.js';
import { beitragVon, bleibtUebrig, fehlendeTeile, reisseAb, teilliste } from '../src/jagd/bauwerke.js';
import { menschSchritt, neueLauffigur, umfeldFuer } from '../src/jagd/bewegung.js';
import { leseAktion } from '../src/jagd/protokoll.js';
import type { Runde } from '../src/jagd/runde.js';
import type { BauOrt, Baustelle, Bauwerk, BauwerkArt, Kontext, Lauffigur, Mensch, Punkt3, Rechteck, Sicht, TeilArt, Viertel } from '../src/jagd/typen.js';
import { beweglicheFlaechen, loesen, verdecktIn, versetze } from '../src/jagd/welt.js';
import { ALIEN, BAUEN, BAUWERK, BAUWERKE, DT, KLOPFEN, WIRKUNG, istKlein } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, runde, takte } from './jagd-hilfe.js';

const NACH = [0, Math.PI / 2, Math.PI, -Math.PI / 2] as const;
const nah = (a: number, b: number, spiel: number, was = ''): void => assert.ok(Math.abs(a - b) <= spiel, `${was} ${a} statt ${b}`);
const kontext = (r: Runde): Kontext => (r as unknown as { nach: { k: Kontext }[] }).nach[0]!.k;
/** Was an Bauteilen lose herumliegt. Zu Beginn gibt es schon Knöpfe (Geld, kein Teil) und die Ladung der drei Wagen. */
const bauteile = (r: Runde): TeilArt[] => r.welt.teile.filter((t) => t.wagen === null).map((t) => t.art).filter((art) => art !== 'knopf');
const ereignisse = (r: Runde, art: string) => kontext(r).ereignisseSeit(0).filter((e) => e.art === art);
/** Auch das Ereignis zählt: Ein kleines Teil steckte sonst schon wieder in der Tasche dessen, der danebensteht. */
function nichtsZurueck(r: Runde): void {
  assert.deepEqual(bauteile(r), [], 'Verbrauchtes gibt nichts zurück');
  assert.deepEqual(ereignisse(r, 'teilAbgelegt'), []);
}
/** Die Hand steht dort und will auch dort sein; ohne das Ziel flöge sie im nächsten Takt zurück. */
function handBei(r: Runde, ort: Punkt3, greift = false): void {
  r.welt.alien.hand = { ...ort };
  assert.ok(r.handeln(0, { art: 'hand', x: ort.x, z: ort.z, greift }));
}

/** Stellt eine Figur hin, mit Blick in ein Viertel. */
function stelle(r: Runde, nr: number, ort: Punkt3, viertel: Viertel = 0): Mensch {
  const f = r.welt.menschen[nr]!;
  versetze(f, ort);
  f.winkel = NACH[viertel];
  return f;
}
const tun = (r: Runde, f: Mensch, an = true): boolean => r.handeln(f.sitz, { art: 'tun', an });
const lauf = (r: Runde, f: Mensch, x: number, z: number, springen = false): boolean => r.handeln(f.sitz, { art: 'laufen', x, z, springen });
/** Läuft in eine Richtung, bis die Bedingung gilt; true = sie galt. */
function laufeBis(r: Runde, f: Mensch, x: number, z: number, fertig: () => boolean, hoechstens = 200): boolean {
  lauf(r, f, x, z);
  for (let i = 0; i < hoechstens && !fertig(); i++) r.schritt();
  lauf(r, f, 0, 0);
  return fertig();
}
/** Setzt über die Leitung: Suche im Gerät, Aktion als JSON, Prüfung im Server. */
function setze(r: Runde, f: Mensch, art: BauwerkArt): Baustelle {
  const geist = sucheBauplatz(f, art, r.welt);
  assert.equal(geist.grund, null, `${art}: ${geist.grund}`);
  const aktion = leseAktion(JSON.parse(JSON.stringify({ art: 'bauen', bauwerk: art, ort: geist.ort })));
  assert.ok(aktion && r.handeln(f.sitz, aktion), `${art} abgelehnt`);
  return r.welt.baustellen.at(-1)!;
}
/** Bringt alle fehlenden Teile, eins nach dem anderen, wie jemand, der jedes einzeln holt. Der letzte Druck bleibt gehalten. */
function fuelle(r: Runde, f: Mensch, b: Baustelle): void {
  for (const teil of fehlendeTeile(b)) {
    tun(r, f, false);
    if (istKlein(teil)) f.tasche.push(teil); else f.haende = teil as 'brett' | 'ballon';
    assert.ok(tun(r, f), `${teil} nicht eingelegt`);
  }
}
/** Ganzer Weg: suchen, setzen, füllen, halten bis fertig. Die Figur steht dazu neben dem Fuß. */
function baue(r: Runde, f: Mensch, art: BauwerkArt): Bauwerk {
  const b = setze(r, f, art);
  fuelle(r, f, b);
  for (let i = 0; i < 200 && r.welt.baustellen.includes(b); i++) r.schritt();
  tun(r, f, false);
  const fertig = r.welt.bauwerke.find((w) => w.id === b.id);
  assert.ok(fertig, `${art} wurde nicht fertig`);
  return fertig;
}

// ---------------------------------------------------------------- Jedes Bauwerk einmal benutzt

/** Vor der hinteren Wand auf der linken Plattform von E2. */
const AUF_E2 = { x: 2.5, y: 5, z: 1.9 };
/** Hier passt jedes Bauwerk hin; die Rampe braucht ihre Länge quer zur hinteren Wand. */
const blickAufE2 = (art: BauwerkArt): Viertel => (art === 'rampe' ? 3 : 2);

test('Leiter: von E0 auf E1, von E1 auf E2 und von E2 auf den Rand, beliebig oft', () => {
  // Auf E2 geht es von E1 aus an der Seite der mittleren Plattform.
  for (const [start, viertel, ziel] of [[{ x: 15.6, y: 0, z: 6.7 }, 3, 2.5], [{ x: 8.6, y: 2.5, z: 1.2 }, 1, 5], [AUF_E2, 2, RAND.y]] as const) {
    const r = runde(1), f = stelle(r, 0, start, viertel), w = baue(r, f, 'leiter'), zu = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }][w.ort.viertel]!;
    for (let mal = 0; mal < 2; mal++) {
      stelle(r, 0, { x: w.ort.x - zu.x * 0.4, y: w.ort.y, z: w.ort.z - zu.z * 0.4 });
      assert.ok(laufeBis(r, f, zu.x, zu.z, () => f.amBoden && f.y === ziel), `Leiter bis ${ziel}, steht auf ${f.y}`);
    }
  }
});

test('Hakenseil: zwei Ebenen auf einmal, eine Person zugleich, nicht mit Brett', () => {
  // Am linken Rand von E1 geht es an E2 vorbei bis zum Sims.
  const r = runde(2), f = stelle(r, 0, { x: 1.6, y: 2.5, z: 6 }, 3), w = baue(r, f, 'hakenseil');
  assert.equal(w.ort.hoehe, 5);
  stelle(r, 0, { x: 1.1, y: 2.5, z: w.ort.z }, 3);
  const g = stelle(r, 1, { x: 1.7, y: 2.5, z: w.ort.z }, 3);
  lauf(r, f, -1, 0);
  takte(r, 10);
  lauf(r, g, -1, 0);
  takte(r, 15);
  assert.equal(f.zustand, 'klettert');
  assert.equal(g.klettertAn, null, 'zwei am Seil');
  assert.ok(laufeBis(r, f, -1, 0, () => f.amBoden && f.y === RAND.y));
  // Das Seil ist wieder frei, aber mit einem Brett im Arm geht es nicht.
  stelle(r, 1, { x: 1.1, y: 2.5, z: w.ort.z }, 3).haende = 'brett';
  assert.equal(laufeBis(r, g, -1, 0, () => g.klettertAn !== null, 20), false);
  stelle(r, 1, { x: 1.1, y: 2.5, z: w.ort.z }, 3).haende = null;
  assert.equal(laufeBis(r, g, -1, 0, () => g.klettertAn !== null, 20), true);
});

test('Rampe: von E0 auf E1 und von E2 auf den Rand, im Laufen und mit Brett', () => {
  for (const [start, viertel, ziel] of [[{ x: 16.6, y: 0, z: 6.7 }, 3, 2.5], [{ x: 2.4, y: 5, z: 1.9 }, 3, RAND.y]] as const) {
    const r = runde(1), f = stelle(r, 0, start, viertel), w = baue(r, f, 'rampe');
    stelle(r, 0, { x: w.ort.x + 3.7, y: w.ort.y, z: w.ort.z }, 3).haende = 'brett';
    let geklettert = false;
    assert.ok(laufeBis(r, f, -1, 0, () => { geklettert ||= f.klettertAn !== null || f.hochzug !== null; return f.y === ziel && f.x < w.ort.x - 0.1; }), `Rampe bis ${ziel}, steht auf ${f.y}`);
    assert.equal(geklettert, false);
    assert.equal(f.haende, 'brett');
  }
});

test('Rampe: auch wer schleicht, fällt oben nicht in den Spalt vor dem Sims', () => {
  const r = runde(1), f = stelle(r, 0, { x: 2.4, y: 5, z: 1.9 }, 3), w = baue(r, f, 'rampe');
  stelle(r, 0, { x: w.ort.x + 0.5, y: 5 + 2.5 * (1 - 0.5 / 3.6), z: w.ort.z }, 3);
  assert.ok(laufeBis(r, f, -0.16, 0, () => f.x < 0.5, 200));
  assert.equal(f.y, RAND.y);
});

test('Sprungfeder: schleudert 3,4 m hoch, von E2 auf den Rand, und macht danach 1,5 s Pause', () => {
  const r = runde(1), f = stelle(r, 0, { x: 2.5, y: 5, z: 2.6 }, 2), w = baue(r, f, 'sprungfeder');
  // Losgelassen neben der Feder, dann darauf und weiter zur Wand.
  stelle(r, 0, { x: w.ort.x, y: 5, z: w.ort.z + 0.75 }, 2);
  let hoechstens = 0;
  assert.ok(laufeBis(r, f, 0, -1, () => { hoechstens = Math.max(hoechstens, f.y); return f.amBoden && f.y === RAND.y; }), `steht auf ${f.y}, war auf ${hoechstens}`);
  assert.equal(ereignisse(r, 'bauwerkBenutzt').length, 1);

  // Senkrecht: Fußhöhe der Feder plus 3,4 m; danach trägt sie nur noch, bis die Pause um ist.
  const q = runde(1), g = stelle(q, 0, { x: 12, y: 0, z: 11.2 }, 2), u = baue(q, g, 'sprungfeder');
  stelle(q, 0, { x: u.ort.x, y: 0.2, z: u.ort.z });
  let oben = 0, benutzt = 0, wieder = 0;
  for (let i = 0; i < 100; i++) {
    q.schritt();
    oben = Math.max(oben, g.y);
    const n = ereignisse(q, 'bauwerkBenutzt').length;
    if (n > benutzt) { if (benutzt === 1) wieder = q.welt.zeit; benutzt = n; }
  }
  nah(oben, 0.2 + WIRKUNG.sprungfeder.hoehe, 0.1, 'Gipfel');
  const [erstes, zweites] = ereignisse(q, 'bauwerkBenutzt');
  assert.ok(zweites && wieder, 'schleudert nach der Pause nicht wieder');
  nah(zweites.um - erstes!.um, WIRKUNG.sprungfeder.pause, 0.1, 'Pause');
});

test('Ballonkorb: trägt zwei mit 1,4 m/s bis zum Rand, einen Dritten nicht, und fliegt danach davon', () => {
  const r = runde(3), f = stelle(r, 0, { x: 2.5, y: 5, z: 2.6 }, 2), w = baue(r, f, 'ballonkorb');
  stelle(r, 0, { x: w.ort.x - 0.3, y: 5, z: w.ort.z });
  const g = stelle(r, 1, { x: w.ort.x + 0.3, y: 5, z: w.ort.z }), h = stelle(r, 2, { x: w.ort.x, y: 5, z: w.ort.z + 0.3 });
  takte(r, 10);
  assert.equal(w.hub, 0, 'zu dritt hebt er ab');
  stelle(r, 2, { x: 4.6, y: 5, z: 2.6 });
  takte(r, 20);
  nah(w.hub, WIRKUNG.ballonkorb.tempo, 1e-6, 'Tempo');
  nah(f.y, 5 + w.hub, 1e-6);
  nah(g.y, 5 + w.hub, 1e-6);
  takte(r, 20);
  assert.equal(f.y, RAND.y);
  for (const p of [f, g]) assert.ok(laufeBis(r, p, 0, -1, () => p.z < 0.5 && p.y === RAND.y), `${p.y} ${p.z}`);
  takte(r, 2);
  assert.equal(r.welt.bauwerke.length, 0, 'Der Korb ist einmalig');
  nichtsZurueck(r);
  assert.equal(h.y, 5);
});

test('Ballonkorb: von E0 in einem Zug bis zum Rand', () => {
  const r = runde(1), f = stelle(r, 0, { x: 12, y: 0, z: 9.9 }, 0), w = baue(r, f, 'ballonkorb');
  assert.equal(w.ort.hoehe, 7.5);
  stelle(r, 0, { x: w.ort.x, y: 0, z: w.ort.z });
  takte(r, 110);
  assert.equal(f.y, RAND.y);
  assert.ok(laufeBis(r, f, 0, 1, () => f.z > 11.5 && f.y === RAND.y));
});

test('Blinklampe: blendet 2,5 s, sobald die Hand näher als 3 m kommt, genau einmal', () => {
  const r = runde(1), f = stelle(r, 0, { x: 12, y: 0, z: 10.8 }, 2), w = baue(r, f, 'blinklampe'), { alien } = r.welt;
  handBei(r, { x: w.ort.x + 3.05, y: 0.9, z: w.ort.z });
  takte(r, 5);
  assert.equal(alien.geblendetBis, 0);
  handBei(r, { x: w.ort.x + 2.9, y: 0.9, z: w.ort.z });
  r.schritt();
  nah(alien.geblendetBis, r.welt.zeit + 2.5, 1e-9);
  assert.equal(ereignisse(r, 'geblendet').length, 1);
  assert.equal(r.welt.bauwerke.length, 0);
  nichtsZurueck(r);
});

test('Pappdach: deckt, hält ein Klopfen aus und ist dann kaputt', () => {
  const r = runde(1), f = stelle(r, 0, { x: 12, y: 0, z: 11.3 }, 2), w = baue(r, f, 'pappdach'), { x, z } = w.ort;
  const darunter = { x, y: 0, z };
  assert.equal(verdecktIn(r.welt, darunter), true);
  assert.equal(istFrei(x, 0, z, beweglicheFlaechen(r.welt)), true, 'darunter ist kein Platz');
  stelle(r, 0, darunter);
  handBei(r, { x, y: 1.7 + ALIEN.schweben, z });
  assert.ok(r.handeln(0, { art: 'klopfen' }));
  takte(r, Math.round(KLOPFEN.anlauf / DT));
  assert.equal(ereignisse(r, 'geklopft').length, 1);
  assert.equal(f.benommen, 0, 'das Dach hielt den Schlag nicht ab');
  assert.equal(r.welt.bauwerke.length, 0);
  assert.equal(verdecktIn(r.welt, darunter), false);
});

test('Rampe: Das Alien sieht sie, im Bau und fertig, obwohl ihr Fuß genau unter der Kante liegt', () => {
  const r = runde(1), f = stelle(r, 0, { x: 15.6, y: 0, z: 6.25 }, 3), { alien } = r.welt;
  Object.assign(alien.hand, { x: 22, z: 2 });
  const b = setze(r, f, 'rampe');
  assert.equal(verdecktIn(r.welt, b.ort), true, 'der Fuß liegt frei, der Test prüft nichts');
  r.schritt();
  assert.deepEqual(r.sichtFuer(0).baustellen.map((s) => s.art), ['rampe']);
  fuelle(r, f, b);
  for (let i = 0; i < 200 && r.welt.baustellen.includes(b); i++) r.schritt();
  r.schritt();
  assert.deepEqual(r.sichtFuer(0).bauwerke.map((s) => s.id), [b.id]);
});

// ---------------------------------------------------------------- Einrasten

test('Einrasten: nennt den Grund, warum es nicht geht', () => {
  const r = runde(1), f = stelle(r, 0, { x: 15.6, y: 0, z: 6.7 }, 3);
  assert.equal(sucheBauplatz(f, 'leiter', r.welt).grund, null);
  // Vor dem Bauch nur freier Boden und die Vorderwand, deren Sims viel zu hoch hängt.
  assert.deepEqual(sucheBauplatz({ x: 12, y: 0, z: 10.5, winkel: 0 }, 'leiter', r.welt), { ort: null, grund: 'keineKante' });
  // Am Glas, mitten im Gleis, in der Wandecke.
  assert.equal(sucheBauplatz({ x: 0.4, y: 0, z: 11.6, winkel: -Math.PI / 4 }, 'pappdach', r.welt).grund, 'versperrt');
  // Die Leiter steht schon: Daneben ist die Insel breit genug für eine zweite, für eine dritte im Blick nicht mehr überall.
  baue(r, f, 'leiter');
  assert.equal(sucheBauplatz(f, 'leiter', r.welt).grund, null);
  const eng: Baulage = { zeit: 0, bauwerke: [], baustellen: [4, 5, 6, 7, 8].map((z, id) => ({ id, art: 'pappdach' as const, ort: { x: 15.8, y: 0, z, viertel: 0 as const, hoehe: 0 } })) };
  const zuNah = sucheBauplatz(f, 'leiter', eng);
  assert.equal(zuNah.grund, 'zuNah');
  assert.ok(zuNah.ort);
  const voll: Baulage = { ...eng, baustellen: [...eng.baustellen, { id: 9, art: 'blinklampe', ort: { x: 1, y: 0, z: 1, viertel: 0, hoehe: 0 } }] };
  assert.equal(voll.baustellen.length, BAUEN.hoechstens);
  assert.equal(sucheBauplatz(f, 'leiter', voll).grund, 'zuViele');
});

test('Einrasten: höchstens 2,5 m entfernt und vor der Figur, der Fuß auf ihrer Höhe', () => {
  const zufall = zufallAus(5), leer: Baulage = { zeit: 0, bauwerke: [], baustellen: [] };
  let gefunden = 0;
  for (let i = 0; i < 400; i++) {
    const f = irgendwo(zufall), art = BAUWERKE[Math.floor(zufall() * 7)]!, { ort, grund } = sucheBauplatz(f, art, leer);
    if (grund !== null) continue;
    gefunden++;
    assert.ok(Math.hypot(ort.x - f.x, ort.z - f.z) <= 2.5 + 2e-3);
    assert.ok(Math.abs(ort.y - f.y) <= 0.8);
    assert.ok((ort.x - f.x) * Math.sin(f.winkel) + (ort.z - f.z) * Math.cos(f.winkel) > -0.51, 'hinter dem Rücken');
  }
  assert.ok(gefunden > 100, `nur ${gefunden}`);
});

/** Eine Figur auf einer beliebigen Ebene, an einer freien Stelle, mit beliebigem Blick. */
function irgendwo(zufall: () => number): Bauender {
  for (;;) {
    const x = zufall() * INNEN.x1, z = zufall() * INNEN.z1, boden = flaecheUnter(x, z, [0, 2.5, 5][Math.floor(zufall() * 3)]!)!;
    if (istFrei(x, boden.y, z)) return { x, y: boden.y, z, winkel: (zufall() * 2 - 1) * Math.PI };
  }
}
const ueberlappt = (a: Rechteck, b: Rechteck): boolean => Math.abs(a.x - b.x) < (a.b + b.b) / 2 - 2e-3 && Math.abs(a.z - b.z) < (a.t + b.t) / 2 - 2e-3;

test('Keine Baustelle in Wand, Möbel, Gleis oder Glas: weder schlägt die Suche sie vor, noch nimmt der Server sie an', () => {
  const halb = WAGENMASS.b / 2, { x0, x1, z0, z1 } = GLEIS;
  const strecke: Rechteck[] = [
    ...[z0, z1].map((z) => ({ x: (x0 + x1) / 2, z, b: x1 - x0 + 2 * halb, t: 2 * halb })), ...[x0, x1].map((x) => ({ x, z: (z0 + z1) / 2, b: 2 * halb, t: z1 - z0 })),
  ];
  const zufall = zufallAus(11), r = runde(1), f = r.welt.menschen[0]!;
  const zaehler = { gesucht: 0, geraten: 0 };
  const pruefe = (art: BauwerkArt, ort: BauOrt): void => {
    const g = grundriss(art, ort);
    assert.ok(g.x - g.b / 2 > -2e-3 && g.x + g.b / 2 < 24.002 && g.z - g.t / 2 > -2e-3 && g.z + g.t / 2 < 12.002, `${art} in der Wand`);
    if (ort.y === 0) assert.ok(!strecke.some((s) => ueberlappt(s, g)), `${art} im Gleis`);
    if (ort.y < 1.8) for (const s of GLAESER) assert.ok(!ueberlappt({ x: s.x, z: s.z, b: 1.2, t: 1.2 }, g), `${art} im Glas`);
    // Kein fester Körper ragt in das Bauwerk.
    for (const k of FEST) assert.ok(!(ueberlappt(k, g) && k.y > ort.y + 0.05 && unterkante(k) < ort.y + ort.hoehe + BAUMASS[art].h - 2e-3), `${art} in ${k.id}`);
  };
  for (let i = 0; i < 3000; i++) {
    const wer = irgendwo(zufall), art = BAUWERKE[i % 7]!;
    const geist = i < 1500 ? sucheBauplatz(wer, art, r.welt) : null;
    if (geist?.grund === null) { zaehler.gesucht++; pruefe(art, geist.ort); }
    // Geraten: Ein geändertes Gerät schickt irgendeinen Ort in Reichweite.
    const hoch = BAUMASS[art].hoch, ort: BauOrt = {
      x: wer.x + zufall() * 3 - 1.5, y: wer.y, z: wer.z + zufall() * 3 - 1.5, viertel: Math.floor(zufall() * 4) as Viertel, hoehe: hoch ? [2.5, 5, 7.5][Math.floor(zufall() * 3)]! : 0,
    };
    const aktion = leseAktion({ art: 'bauen', bauwerk: art, ort });
    stelle(r, 0, wer);
    assert.ok(aktion?.art === 'bauen');
    if (r.handeln(f.sitz, aktion)) { zaehler.geraten++; pruefe(art, aktion.ort); r.welt.baustellen = []; }
  }
  assert.ok(zaehler.gesucht > 400 && zaehler.geraten > 300, JSON.stringify(zaehler));
});

test('Geistbild im Client und Prüfung im Server liefern dasselbe Ergebnis', () => {
  const r = runde(2, 3), zufall = zufallAus(23), f = r.welt.menschen[0]!;
  const gruende = new Map<string, number>();
  for (let i = 0; i < 600; i++) {
    // Oft bleibt sie, wo eben gebaut wurde, sonst käme sich selten etwas in die Quere.
    if (i % 3 === 0) stelle(r, 0, irgendwo(zufall));
    f.winkel = i % 3 === 2 ? f.winkel : (zufall() * 2 - 1) * Math.PI;
    // Was das Gerät hat: seine Sicht, einmal durch die Leitung.
    const sicht = JSON.parse(JSON.stringify(r.sichtFuer(f.sitz))) as Sicht, art = BAUWERKE[Math.floor(zufall() * 7)]!;
    const imGeraet = sucheBauplatz(sicht.ich.figur!, art, sicht);
    assert.deepEqual(imGeraet, sucheBauplatz(f, art, r.welt), 'gleiche Suche, anderes Ergebnis');
    gruende.set(imGeraet.grund ?? 'geht', (gruende.get(imGeraet.grund ?? 'geht') ?? 0) + 1);
    if (imGeraet.ort) {
      const aktion = leseAktion(JSON.parse(JSON.stringify({ art: 'bauen', bauwerk: art, ort: imGeraet.ort })));
      assert.ok(aktion?.art === 'bauen');
      assert.deepEqual(aktion.ort, imGeraet.ort, 'Die Leitung rundet den Ort');
      assert.equal(pruefeBauplatz(sicht.ich.figur!, art, aktion.ort, sicht), imGeraet.grund);
      assert.equal(r.handeln(f.sitz, aktion), imGeraet.grund === null, `${art} ${imGeraet.grund}`);
    }
    r.schritt();
    // Mal wird daraus ein Bauwerk, mal bleibt es Baustelle; ab und zu wird abgeräumt.
    const b = r.welt.baustellen.at(-1);
    if (b && zufall() < 0.5) {
      r.welt.baustellen.pop();
      r.welt.bauwerke.push({ id: b.id, art: b.art, ort: b.ort, seit: 0, wackelt: 0, pauseBis: 0, hub: 0 });
    }
    if (r.welt.baustellen.length + r.welt.bauwerke.length >= 6 && zufall() < 0.2) { r.welt.baustellen = []; r.welt.bauwerke = []; }
  }
  for (const grund of ['geht', 'zuNah', 'keineKante', 'versperrt', 'zuViele']) assert.ok((gruende.get(grund) ?? 0) > 5, `${grund} kam kaum vor: ${JSON.stringify([...gruende])}`);
});

test('Der Server lehnt ab, was zu weit weg ist, und duldet einen Schritt Vorsprung des Geräts', () => {
  const r = runde(1), f = stelle(r, 0, { x: 15.6, y: 0, z: 6.7 }, 3), ort = sucheBauplatz(f, 'leiter', r.welt).ort!;
  assert.equal(pruefeBauplatz({ x: ort.x + 3.2, y: 0, z: ort.z }, 'leiter', ort, r.welt), null);
  assert.equal(pruefeBauplatz({ x: ort.x + 3.8, y: 0, z: ort.z }, 'leiter', ort, r.welt), 'zuWeit');
  assert.equal(pruefeBauplatz({ x: ort.x, y: 2.5, z: ort.z }, 'leiter', ort, r.welt), null, 'im Sprung zählt der Boden darunter');
  assert.equal(pruefeBauplatz({ x: 12, y: 2.5, z: ort.z }, 'leiter', ort, r.welt), 'zuWeit', 'eine Ebene höher');
});

// ---------------------------------------------------------------- Teile und Bauzeit

test('Teile kommen nacheinander und von verschiedenen Leuten, die eigene Tasche zuerst', () => {
  const r = runde(2), f = stelle(r, 0, { x: 15.6, y: 0, z: 6.7 }, 3), b = setze(r, f, 'leiter'), g = stelle(r, 1, { x: 15.4, y: 0, z: 6.4 }, 3);
  assert.equal(tun(r, f), false, 'ohne passendes Teil bleibt der Druck für andere übrig');
  tun(r, f, false);
  f.tasche = ['klammer', 'schnur'];
  f.haende = 'brett';
  assert.equal(tun(r, f), true);
  assert.deepEqual(ereignisse(r, 'teilEingelegt').map((e) => 'teil' in e && e.teil).sort(), ['brett', 'schnur']);
  assert.deepEqual(f.tasche, ['klammer']);
  assert.equal(f.haende, null);
  assert.deepEqual(fehlendeTeile(b), ['brett']);
  takte(r, 20);
  assert.equal(b.fortschritt, 0, 'gebaut ohne alle Teile');
  g.haende = 'brett';
  assert.equal(tun(r, g), true);
  assert.deepEqual(fehlendeTeile(b), []);
  assert.equal(g.zustand, 'baut');
  // Ein überzähliges Teil nimmt sie nicht.
  g.haende = 'brett';
  r.schritt();
  assert.equal(g.haende, 'brett');
});

test('Bauzeit nach Tabelle, jede weitere Person 60 % dazu', () => {
  for (const art of BAUWERKE) for (const leute of [1, 2, 3] as const) {
    const r = runde(leute), f = stelle(r, 0, { x: 2.5, y: 5, z: 2.2 }, blickAufE2(art)), b = setze(r, f, art), dort = { x: f.x, y: 5, z: f.z };
    fuelle(r, f, b);
    for (let i = 1; i < leute; i++) assert.ok(tun(r, stelle(r, i, dort)));
    let n = 0;
    while (r.welt.baustellen.length && n < 300) { r.schritt(); n++; }
    nah(n * DT, BAUWERK[art].bauzeit / (1 + 0.6 * (leute - 1)), DT, `${art} zu ${leute}`);
  }
});

test('Wer aufhört, verliert den Fortschritt nicht; loslaufen und loslassen beenden das Bauen', () => {
  const r = runde(1), f = stelle(r, 0, { x: 15.6, y: 0, z: 6.7 }, 3), b = setze(r, f, 'leiter');
  fuelle(r, f, b);
  takte(r, 20);
  nah(b.fortschritt, 0.25, 1e-6);
  tun(r, f, false);
  takte(r, 20);
  nah(b.fortschritt, 0.25, 1e-6, 'losgelassen');
  assert.equal(f.zustand, 'steht');
  assert.equal(tun(r, f), true);
  takte(r, 20);
  nah(b.fortschritt, 0.5, 1e-6);
  lauf(r, f, 0, 1);
  takte(r, 2);
  assert.equal(f.tutAn, null);
  lauf(r, f, 0, 0);
  takte(r, 20);
  nah(b.fortschritt, 0.5, 1e-6, 'weggelaufen');
  assert.deepEqual(b.baut, []);
});

test('Zwei bauen, einer wird gefangen: Der andere baut allein weiter', () => {
  const r = runde(2), f = stelle(r, 0, { x: 15.6, y: 0, z: 6.7 }, 3), b = setze(r, f, 'leiter');
  fuelle(r, f, b);
  const g = stelle(r, 1, { x: 15.5, y: 0, z: 6.4 }, 3);
  assert.ok(tun(r, g));
  takte(r, 20);
  nah(b.fortschritt, 1.6 / 4, 1e-6);
  assert.deepEqual(b.baut, [0, 1]);
  // Wie die Hand es tut: hinfahren, lösen, tragen. Ab da führt fangen.ts die Figur.
  const { alien } = r.welt;
  alien.hand = { x: g.x, y: ALIEN.schweben, z: g.z };
  assert.ok(r.handeln(alien.sitz, { art: 'hand', x: g.x, z: g.z, greift: true }));
  loesen(g);
  g.zustand = 'zappelt';
  alien.traegt = { art: 'mensch', id: g.id, seit: r.welt.zeit };
  takte(r, 20);
  assert.equal(g.zustand, 'zappelt');
  assert.deepEqual(b.baut, [0]);
  nah(b.fortschritt, 2.6 / 4, 1e-6);
  takte(r, 30);
  assert.equal(r.welt.bauwerke.length, 1);
  assert.equal(f.zustand, 'steht');
});

test('Abbrechen gibt alle eingelegten Teile zurück, ein doppelter Druck bricht nichts ab', () => {
  const r = runde(1), f = stelle(r, 0, { x: 16.6, y: 0, z: 6.7 }, 3), b = setze(r, f, 'rampe');
  const nochmal = { art: 'bauen', bauwerk: 'rampe', ort: { ...b.ort } } as const;
  assert.equal(r.handeln(f.sitz, nochmal), false);
  f.tasche = ['klammer', 'klammer'];
  f.haende = 'brett';
  tun(r, f);
  takte(r, 25);
  assert.equal(r.handeln(f.sitz, nochmal), true);
  assert.equal(r.welt.baustellen.length, 0);
  assert.deepEqual(bauteile(r).sort(), ['brett', 'klammer', 'klammer']);
  assert.equal(abbrechen(kontext(r), b.id), false);
});

test('Höchstens 6 Bauwerke und Baustellen zugleich', () => {
  const r = runde(1), zufall = zufallAus(2), f = r.welt.menschen[0]!;
  for (let i = 0; i < 300; i++) {
    Object.assign(f, neueLauffigur(irgendwo(zufall)));
    const { ort } = sucheBauplatz(f, 'blinklampe', r.welt);
    if (ort) r.handeln(f.sitz, { art: 'bauen', bauwerk: 'blinklampe', ort });
  }
  assert.equal(r.welt.baustellen.length, 6);
});

// ---------------------------------------------------------------- Abreißen

/** Was von jedem übrig bleibt. Ausgeschrieben statt gerechnet: Hier soll auffallen, wenn sich die Regel ändert. */
const UEBRIG: Record<BauwerkArt, TeilArt[]> = {
  leiter: ['brett', 'schnur'], hakenseil: ['haken', 'schnur'], sprungfeder: ['feder'], rampe: ['brett', 'brett', 'klammer'],
  ballonkorb: ['ballon', 'schnur'], blinklampe: ['batterie'], pappdach: ['brett'],
};

for (const art of BAUWERKE) {
  test(`Abreißen durch die Hand, ${art}: genau in seiner Zeit, die Hälfte der Teile, aufgerundet, bleibt liegen`, () => {
    const r = runde(1), f = stelle(r, 0, { x: 2.5, y: 5, z: 2.2 }, blickAufE2(art)), w = baue(r, f, art), g = grundriss(art, w.ort);
    // Weg von dort, sonst griffe die Hand nach dem Menschen, und er höbe auf, was gezählt werden soll.
    stelle(r, 0, { x: 12, y: 0, z: 6.4 });
    if (art === 'blinklampe') {
      // An sie kommt keine Hand heran: Sie blendet vorher und ist damit verbraucht. Für den Fall der Fälle steht der Rest fest.
      assert.deepEqual(bleibtUebrig(art), UEBRIG[art]);
      handBei(r, { x: g.x, y: RAND.y + ALIEN.schweben, z: g.z }, true);
      takte(r, 20);
      assert.equal(ereignisse(r, 'geblendet').length, 1);
      assert.equal(ereignisse(r, 'bauwerkAbgerissen').length, 0);
      nichtsZurueck(r);
      return;
    }
    handBei(r, { x: g.x, y: RAND.y + ALIEN.schweben, z: g.z }, true);
    for (let i = 0; i < 40 && !r.welt.alien.reisst; i++) r.schritt();
    assert.equal(r.welt.alien.reisst?.bauwerk, w.id);
    takte(r, Math.round(BAUWERK[art].abreissen / DT) - 1);
    assert.equal(r.welt.bauwerke.length, 1, 'zu früh weg');
    r.schritt();
    assert.equal(r.welt.bauwerke.length, 0, 'zu spät weg');
    assert.deepEqual(bauteile(r).sort(), UEBRIG[art]);
    assert.deepEqual(['bauwerkWackelt', 'bauwerkAbgerissen'].map((e) => ereignisse(r, e).length), [1, 1]);
    takte(r, 20);
    assert.deepEqual(bauteile(r).sort(), UEBRIG[art], 'und bleibt liegen');
    assert.ok(r.welt.teile.filter((t) => t.wagen === null && t.art !== 'knopf').every((t) => t.liegt && t.y === 5));
  });
}

test('Abreißen: vom Seil, von der Rampe und aus dem Korb fällt man auf den Boden darunter', () => {
  const r = runde(1), f = stelle(r, 0, { x: 1.6, y: 2.5, z: 6 }, 3), w = baue(r, f, 'hakenseil');
  stelle(r, 0, { x: 1.1, y: 2.5, z: w.ort.z }, 3);
  assert.ok(laufeBis(r, f, -1, 0, () => f.y > 4.5));
  reisseAb(kontext(r), w);
  assert.equal(f.klettertAn, null);
  assert.equal(f.zustand, 'faellt');
  takte(r, 20);
  assert.equal(f.y, 2.5);
  for (const art of ['rampe', 'ballonkorb'] as const) {
    const q = runde(1), g = stelle(q, 0, art === 'rampe' ? { x: 2.4, y: 5, z: 1.9 } : { x: 2.5, y: 5, z: 2.6 }, art === 'rampe' ? 3 : 2), u = baue(q, g, art), boden = grundriss(art, u.ort);
    stelle(q, 0, { x: boden.x, y: hoeheAuf(beitragVon(u, 0).flaechen[0]!, boden.x, boden.z), z: boden.z });
    takte(q, 15);
    assert.ok(g.y > 5.5, art);
    reisseAb(kontext(q), u);
    takte(q, 20);
    assert.equal(g.y, 5, art);
    assert.equal(fehlerhaft(g), null);
  }
});

test('Abreißen durch die Hand selbst: Wer währenddessen ans Seil geht, fällt; zwei der drei Teile bleiben liegen', () => {
  const r = runde(1), f = stelle(r, 0, { x: 1.6, y: 2.5, z: 6 }, 3), w = baue(r, f, 'hakenseil'), alle = teilliste(BAUWERK.hakenseil.teile);
  stelle(r, 0, { x: 4, y: 2.5, z: w.ort.z }, 3);
  handBei(r, { x: w.ort.x, y: RAND.y + ALIEN.schweben, z: w.ort.z }, true);
  for (let i = 0; i < 40 && !r.welt.alien.reisst; i++) r.schritt();
  assert.equal(r.welt.alien.reisst?.bauwerk, w.id);
  stelle(r, 0, { x: 1.1, y: 2.5, z: w.ort.z }, 3);
  assert.ok(laufeBis(r, f, -1, 0, () => f.klettertAn !== null, 10), 'kam nicht ans Seil');
  lauf(r, f, -1, 0);
  for (let i = 0; i < 20 && r.welt.bauwerke.length > 0; i++) r.schritt();
  assert.equal(r.welt.bauwerke.length, 0);
  const zurueck = bauteile(r);
  assert.equal(zurueck.length, 2);
  for (const teil of zurueck) assert.ok(alle.includes(teil), teil);
  lauf(r, f, 0, 0);
  takte(r, 20);
  assert.equal(f.klettertAn, null);
  assert.equal(f.y, 2.5);
});

// ---------------------------------------------------------------- Niemand klemmt fest

test('500 zufällige Bauplätze: Weder wer baut noch wer herumspringt oder hineinfällt, klemmt fest', () => {
  const zufall = zufallAus(77), r = runde(1), f = r.welt.menschen[0]!, gebaut = new Map<BauwerkArt, number>();
  /** Kommt die Figur in irgendeine Richtung einen halben Meter weit? Auch springend und kletternd. */
  const kommtWeg = (von: Lauffigur, u: ReturnType<typeof umfeldFuer>): boolean => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => {
    const w = (i * Math.PI) / 4;
    let g = von;
    for (let t = 0; t < 40; t++) {
      g = menschSchritt(g, E(Math.sin(w), Math.cos(w), t % 10 === 5), u, DT).figur;
      if (Math.hypot(g.x - von.x, g.z - von.z) > 0.5) return true;
    }
    return false;
  });
  for (let n = 0; n < 500;) {
    // Reihum, sonst käme die Rampe kaum vor: Sie braucht am meisten Platz.
    const wer = irgendwo(zufall), art = BAUWERKE[n % 7]!;
    if (r.welt.bauwerke.length >= 6) r.welt.bauwerke.shift();
    r.welt.bauwerke = r.welt.bauwerke.map((b) => ({ ...b, hub: 0 }));
    if (!istFrei(wer.x, wer.y, wer.z, beweglicheFlaechen(r.welt))) continue;
    const { ort, grund } = sucheBauplatz(wer, art, r.welt);
    if (grund !== null) continue;
    // Die Figur steht irgendwo im oder dicht am Grundriss, wenn es fertig wird, notfalls mittendrin.
    const g = grundriss(art, ort), x = g.x + (zufall() - 0.5) * (g.b + 0.6), z = g.z + (zufall() - 0.5) * (g.t + 0.6);
    const drin = istFrei(x, ort.y, z, beweglicheFlaechen(r.welt)) && flaecheUnter(x, z, ort.y)?.y === ort.y;
    versetze(f, wer);
    assert.ok(r.handeln(f.sitz, { art: 'bauen', bauwerk: art, ort }), `${art} abgelehnt`);
    versetze(f, drin ? { x, y: ort.y, z } : wer);
    const b = r.welt.baustellen[0]!;
    b.drin = { ...BAUWERK[art].teile };
    b.fortschritt = 0.9999;
    f.tut = false;
    // Steht sie dafür zu weit weg oder zu tief, zählt der Platz nicht mit.
    if (!tun(r, f)) { r.welt.baustellen = []; continue; }
    n++;
    gebaut.set(art, (gebaut.get(art) ?? 0) + 1);
    r.welt.nachschub.zug.wagen.forEach((w) => { w.gehoben = true; });
    r.welt.zeit = 0;
    r.schritt();
    assert.equal(r.welt.baustellen.length, 0, `${art} nicht fertig`);
    const u = umfeldFuer(r.welt), wo = `Platz ${n}, ${art} ${JSON.stringify(ort)}`;
    assert.equal(fehlerhaft(f, u.flaechen), null, `${wo}, beim Fertigwerden`);
    assert.ok(kommtWeg(f, u), `${wo}: Der Bauende klemmt fest auf ${f.x} ${f.y} ${f.z}`);
    for (let versuch = 0; versuch < 6; versuch++) {
      // Aus der Luft dicht daneben oder darauf, dann drei Sekunden wild herum.
      const sx = g.x + (zufall() - 0.5) * (g.b + 1.2), sz = g.z + (zufall() - 0.5) * (g.t + 1.2), sy = ort.y + zufall() * 3;
      if (!istFrei(sx, sy, sz, u.flaechen)) continue;
      let h: Lauffigur = { ...neueLauffigur({ x: sx, y: sy, z: sz }), amBoden: false, zustand: 'faellt' }, richtung = 0;
      for (let t = 0; t < 60; t++) {
        if (t % 12 === 0) richtung = zufall() * 2 * Math.PI;
        h = menschSchritt(h, t < 12 ? E() : E(Math.sin(richtung), Math.cos(richtung), zufall() < 0.2), u, DT).figur;
        if (t === 11 || t === 59) assert.ok(kommtWeg(h, u), `${wo}: klemmt fest auf ${h.x} ${h.y} ${h.z}, gestartet ${sx} ${sy} ${sz}`);
      }
    }
  }
  for (const art of BAUWERKE) assert.ok((gebaut.get(art) ?? 0) >= 70, `${art} nur ${gebaut.get(art) ?? 0}-mal: ${JSON.stringify([...gebaut])}`);
});

test('Neben einer Rampe bleibt kein Spalt, in dem man stecken bliebe', () => {
  const leer: Baulage = { zeit: 0, bauwerke: [], baustellen: [] };
  // 35 cm bis zur Wand: Die Mitte einer Figur passt gerade hinein, ihr Umfang nicht. Dicht an der Wand und mit Platz geht es.
  const rampe = (z: number): BauOrt => ({ x: 5.4, y: 2.5, z, viertel: 3, hoehe: 2.5 });
  for (const [z, erlaubt] of [[0.55, true], [0.8, true], [0.9, false], [1, false], [1.05, true], [1.3, true]] as const) {
    assert.equal(passt('rampe', rampe(z)), true, 'der Platz taugt nicht für diese Prüfung');
    assert.equal(pruefeBauplatz({ x: 6, y: 2.5, z: 1.4 }, 'rampe', rampe(z), leer), erlaubt ? null : 'versperrt', `z ${z}`);
  }
});

test('Vor den festen Leitern und dort, wo man oben aussteigt, bleibt frei', () => {
  const leer: Baulage = { zeit: 0, bauwerke: [], baustellen: [] };
  for (const s of KLETTERSTELLEN) {
    const zu = [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: 0, z: -1 }, { x: -1, z: 0 }][s.viertel]!;
    for (const [weit, y] of [[-0.3, s.y0], [0.55, s.y1]] as const) {
      const ort: BauOrt = { x: s.x + zu.x * weit, y, z: s.z + zu.z * weit, viertel: 0, hoehe: 0 };
      if (passt('blinklampe', ort)) assert.equal(pruefeBauplatz(ort, 'blinklampe', ort, leer), 'versperrt', `${s.id} ${weit}`);
    }
  }
  const oben: BauOrt = { x: 12, y: 2.5, z: 8.05, viertel: 0, hoehe: 0 };
  assert.equal(passt('blinklampe', oben), true);
  assert.equal(pruefeBauplatz(oben, 'blinklampe', oben, leer), 'versperrt', 'Ausstieg am Netz');
});

test('Die Suche ist schnell genug für jedes Bild', () => {
  const zufall = zufallAus(9), r = runde(1), orte = Array.from({ length: 300 }, () => irgendwo(zufall));
  for (const art of ['leiter', 'rampe', 'pappdach', 'hakenseil', 'ballonkorb', 'blinklampe'] as const) {
    const geist = sucheBauplatz(irgendwo(zufall), art, r.welt);
    if (geist.grund === null) r.welt.bauwerke.push({ id: r.welt.naechsteId++, art, ort: geist.ort, seit: 0, wackelt: 0, pauseBis: 0, hub: 0 });
  }
  const start = performance.now();
  for (const [i, f] of orte.entries()) sucheBauplatz(f, BAUWERKE[i % 7]!, r.welt);
  const jeSuche = (performance.now() - start) / orte.length;
  assert.ok(jeSuche < 4, `${jeSuche.toFixed(2)} ms je Suche`);
});

test('Auf einem Pappdach steht nichts: Es hinge in der Luft, sobald das Dach weg ist', () => {
  const lage: Baulage = { zeit: 0, bauwerke: [{ id: 1, art: 'pappdach', ort: { x: 12, y: 0, z: 10.5, viertel: 0, hoehe: 0 }, pauseBis: 0, hub: 0 }], baustellen: [] };
  const oben: BauOrt = { x: 12, y: 1.7, z: 10.5, viertel: 0, hoehe: 0 };
  assert.equal(passt('blinklampe', oben, lage.bauwerke, beitragVon(lage.bauwerke[0]!, 0).flaechen), true, 'der Platz taugt nicht für diese Prüfung');
  assert.notEqual(pruefeBauplatz(oben, 'blinklampe', oben, lage), null);
});
