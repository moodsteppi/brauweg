import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AUTOMAT, GLAESER, KLAPPEN, KNOPF_PLAETZE, RAND, flaecheUnter, richtungVon } from '../src/jagd/arena.js';
import { ablegen, aufheben, chancen, naechstesTeil, wirfAb, ziehe } from '../src/jagd/nachschub/lager.js';
import type { Runde } from '../src/jagd/runde.js';
import type { Ereignis, EreignisInhalt, Kontext, Mensch, NachschubWeg, Punkt3, Regelteil, TeilArt } from '../src/jagd/typen.js';
import { legeTeil, nachschubKam, teilVon, versetze } from '../src/jagd/welt.js';
import { DT, KLAPPE, LAGER, RUNDE, TASCHE, TEIL, istGross } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { runde, takte } from './jagd-hilfe.js';

// ---------------------------------------------------------------- Bühne

interface Angemeldet { teil: Regelteil; k: Kontext }
const innen = (r: Runde): { vor: Angemeldet[]; nach: Angemeldet[] } => r as unknown as { vor: Angemeldet[]; nach: Angemeldet[] };
const kontext = (r: Runde, name: string): Kontext => { const { vor, nach } = innen(r); return [...vor, ...nach].find((a) => a.teil.name === name)!.k; };

/** Zug und Automat bleiben stehen: Hier geht es nur um Lager, Klappen und Tasche, auch wenn die beiden einmal liefern. */
function nurKlappen(r: Runde): Runde {
  for (const a of innen(r).vor) if (a.teil.name === 'zug' || a.teil.name === 'automat') a.teil = { ...a.teil, schritt: () => {}, handeln: () => false };
  r.welt.teile = [];
  for (const w of r.welt.nachschub.zug.wagen) w.teil = null;
  r.welt.nachschub.lager = { zuletzt: {}, gekommenUm: {} };
  r.welt.nachschub.automat = { angebot: [], arbeitet: null };
  return r;
}
/** Dazu ohne Klappen: Dann liegt nur, was der Test hinlegt. */
function still(menschen: 1 | 2 | 3 = 2, startwert = 7): Runde {
  const r = nurKlappen(runde(menschen, startwert));
  r.welt.nachschub.klappeUm = Infinity;
  for (const a of innen(r).vor) if (a.teil.name === 'klappen') a.teil = { ...a.teil, schritt: () => {} };
  return r;
}
const melde = (r: Runde, e: EreignisInhalt): void => kontext(r, 'lager').melde(e);
const sekunden = (r: Runde, s: number): void => takte(r, Math.round(s / DT));
const ereignisse = <A extends Ereignis['art']>(r: Runde, art: A): Extract<Ereignis, { art: A }>[] =>
  kontext(r, 'lager').ereignisseSeit(0).filter((e): e is Extract<Ereignis, { art: A }> => e.art === art);
const lieferungen = (r: Runde, weg: NachschubWeg): Extract<Ereignis, { art: 'nachschubDa' }>[] => ereignisse(r, 'nachschubDa').filter((e) => e.weg === weg);
const arten = (r: Runde): TeilArt[] => r.welt.teile.map((t) => t.art).sort();
const zaehle = (liste: readonly TeilArt[], art: TeilArt): number => liste.filter((a) => a === art).length;
const FREI: Punkt3 = { x: 12, y: 0, z: 10 };

// ---------------------------------------------------------------- Was kommt

// Aus LAGER gelesen statt abgeschrieben: Der Ausgleich verschiebt die Stufen, und die Regel dahinter bleibt dieselbe.
test('Stufen: jede Art kommt genau ab ihrer Sekunde dazu, am Ende gibt es alle acht', () => {
  const r = still(), auswahl = (zeit: number): TeilArt[] => { r.welt.zeit = zeit; return [...chancen(r.welt).keys()].sort(); };
  assert.equal(LAGER.stufen[0]!.ab, 0, 'von Anfang an liegt etwas da');
  let bisher: TeilArt[] = [];
  for (const { ab, teile } of LAGER.stufen) {
    if (ab > 0) assert.deepEqual(auswahl(ab - DT), [...bisher].sort(), `kurz vor ${ab} s`);
    bisher = [...bisher, ...teile];
    assert.deepEqual(auswahl(ab), [...bisher].sort(), `ab ${ab} s`);
  }
  // Und gezogen wird auch alles davon.
  const k = kontext(r, 'lager'), gezogen = new Set<TeilArt>();
  for (let i = 0; i < 400; i++) { const art = naechstesTeil(k, 'automat'); assert.ok(art); gezogen.add(art); }
  assert.equal(gezogen.size, 8);
});

test('kein Weg zweimal hintereinander dasselbe, auch nicht im selben Päckchen; ziehen allein zählt nicht als gekommen', () => {
  const r = still(), k = kontext(r, 'lager');
  r.welt.zeit = 1;
  const folge: TeilArt[] = [];
  for (let i = 0; i < 500; i++) {
    const teile = ziehe(k, 'klappe', 2);
    assert.equal(teile.length, 2);
    folge.push(...teile);
    nachschubKam(k, 'klappe', teile, FREI);
  }
  assert.ok(folge.every((art, i) => art !== folge[i - 1]));
  const vorher = structuredClone(r.welt);
  ziehe(k, 'zug', 3);
  assert.deepEqual(r.welt, vorher);
});

test('Brett und Schnur bleiben nie länger als 45 s aus, sobald Klappen liefern', () => {
  let laengste = 0;
  for (let startwert = 1; startwert <= 60; startwert++) {
    const r = nurKlappen(runde(1, startwert)), kam: Record<string, number> = { brett: 0, schnur: 0 };
    while (!r.vorbei) {
      takte(r, 1);
      for (const art of LAGER.dringend) {
        const um = r.welt.nachschub.lager.gekommenUm[art] ?? 0;
        laengste = Math.max(laengste, r.welt.zeit - kam[art]!);
        kam[art] = um;
      }
    }
  }
  assert.ok(laengste <= LAGER.hoechstensWarten + DT + 1e-6, `${laengste} s`);
  assert.ok(laengste > 30, `sonst prüft das hier nichts: ${laengste} s`);
});

test('Vorausschau: fehlt genau ein Teil, wird es wahrscheinlicher, aber nie sicher', () => {
  const r = still(), { welt } = r, f = welt.menschen[0]!;
  const chance = (art: TeilArt, vorher?: TeilArt): number => chancen(welt, vorher).get(art) ?? 0;
  assert.equal(chance('schnur'), 1 / 4);
  // Leiter: 2 Bretter, 1 Schnur.
  welt.baustellen.push({ id: 900, art: 'leiter', ort: { x: 12, y: 0, z: 10, viertel: 0 }, drin: { brett: 1 }, fortschritt: 0, bauende: [] } as never);
  assert.equal(chance('schnur'), 1 / 4, 'zwei Teile fehlen');
  f.haende = 'brett';
  const mehr = LAGER.vorausschau / (LAGER.vorausschau + 3);
  assert.equal(chance('schnur'), mehr, 'das getragene Brett zählt mit');
  assert.ok(mehr > 1 / 4 && mehr < 1);
  assert.ok(chance('schnur', 'brett') < 1, 'auch wenn das Brett eben kam');
  assert.equal(chance('schnur', 'schnur'), 0, 'zweimal dasselbe bleibt trotzdem verboten');
  f.tasche = ['schnur'];
  assert.equal(chance('schnur'), 1 / 4, 'es ist schon da');
  // Was die Stufe noch nicht hergibt, zieht auch die Vorausschau nicht vor.
  f.tasche = ['schnur', 'schnur']; f.haende = null;
  welt.baustellen = [{ id: 901, art: 'hakenseil', ort: { x: 12, y: 0, z: 10, viertel: 0 }, drin: {}, fortschritt: 0, bauende: [] } as never];
  assert.equal(chance('haken'), 0);
  const ab = LAGER.stufen.find((stufe) => stufe.teile.includes('haken'))!.ab;
  const andere = LAGER.stufen.filter((stufe) => stufe.ab <= ab).flatMap((stufe) => stufe.teile).length - 1;
  welt.zeit = ab;
  assert.equal(chance('haken'), LAGER.vorausschau / (LAGER.vorausschau + andere));
});

test('höchstens 24 lose Teile: volle Arena, nichts kommt; Knöpfe zählen nicht; Überfälliges kommt trotzdem und das Älteste weicht', () => {
  const r = still(), k = kontext(r, 'lager'), { welt } = r;
  for (let i = 0; i < TEIL.hoechstensLose - 1; i++) legeTeil(welt, 'klammer', { x: 9 + i * 0.25, y: 0, z: 10 });
  for (let i = 0; i < 5; i++) legeTeil(welt, 'knopf', { x: 9 + i, y: 0, z: 11 });
  welt.menschen.forEach((f) => versetze(f, { x: 1, y: 0, z: 2 }));
  assert.equal(ziehe(k, 'klappe', 2).length, 1, 'eins passt noch');
  welt.nachschub.klappen[0]!.teile = ['schnur'];
  assert.deepEqual(ziehe(k, 'klappe', 2), [], 'ein volles Päckchen ist schon vergeben');
  assert.equal(naechstesTeil(k, 'zug'), null);
  assert.equal(ziehe(k, 'tasche', 1).length, 1, 'die Tasche des Alien liegt nicht herum');
  welt.zeit = 40;
  welt.nachschub.lager.gekommenUm = { brett: 40, schnur: 0 };
  assert.deepEqual(ziehe(k, 'klappe', 2), ['schnur']);
  assert.deepEqual(ziehe(k, 'automat', 2), [], 'das Angebot am Automaten ist noch kein Teil');
  const aeltestes = welt.teile[0]!.id;
  wirfAb(welt, 'schnur', FREI); wirfAb(welt, 'schnur', FREI);
  assert.equal(welt.teile.filter((t) => t.art !== 'knopf').length, TEIL.hoechstensLose);
  assert.equal(teilVon(welt, aeltestes), undefined);
  assert.equal(zaehle(arten(r), 'knopf'), 5);
});

// ---------------------------------------------------------------- Was herumliegt

test('vergessene Teile blinken und verschwinden nach 60 s; was auf dem Wagen oder als Knopf auf seinem Platz liegt, bleibt', () => {
  const r = still(1), { welt } = r;
  versetze(welt.menschen[0]!, { x: 1, y: 0, z: 2 });
  legeTeil(welt, 'klammer', FREI);
  const verloren = legeTeil(welt, 'knopf', { ...FREI, x: 13 }), platz = legeTeil(welt, 'knopf', KNOPF_PLAETZE[2]!), faehrt = legeTeil(welt, 'brett', FREI, 1);
  const blinkt = (id: number): boolean => r.sichtFuer(0).teile.find((t) => t.id === id)!.blinkt;
  sekunden(r, TEIL.verschwindetNach - TEIL.blinken - 0.5);
  assert.equal(blinkt(verloren.id), false);
  sekunden(r, 1);
  assert.equal(blinkt(verloren.id), true);
  assert.equal(blinkt(platz.id), false);
  sekunden(r, TEIL.blinken - 1);
  assert.equal(arten(r).length, 4);
  sekunden(r, 0.5);
  assert.deepEqual(welt.teile.map((t) => t.id), [platz.id, faehrt.id]);
});

test('Fallen: auf die Ebene darunter, der Ballon langsam, und wieder, wenn der Boden verschwindet', () => {
  const r = still(1), { welt } = r;
  versetze(welt.menschen[0]!, { x: 1, y: 0, z: 2 });
  const oben = wirfAb(welt, 'brett', { x: 12, y: 5, z: 7 }), unten = wirfAb(welt, 'brett', { x: 12, y: 2, z: 7 });
  const schnell = wirfAb(welt, 'klammer', { x: 10, y: 3, z: 10 }), ballon = wirfAb(welt, 'ballon', { x: 11, y: 3, z: 10 });
  sekunden(r, 0.7);
  assert.ok(schnell.liegt && !ballon.liegt);
  sekunden(r, 0.5);
  assert.deepEqual([oben.y, unten.y, schnell.y, ballon.y], [2.5, 0, 0, 0]);
  assert.ok([oben, unten, ballon].every((t) => t.liegt));
  // Als läge es auf einem Dach, das gerade abgerissen wurde.
  schnell.y = 2;
  takte(r, 1);
  assert.ok(!schnell.liegt);
  sekunden(r, 1);
  assert.ok(schnell.liegt && schnell.y === 0);
});

test('wirfAb: nie auf Sims, Glas, Automat oder Schreibtisch, immer erreichbar', () => {
  const r = still(1), { welt } = r, zufall = zufallAus(3);
  versetze(welt.menschen[0]!, { x: 1, y: 0, z: 2 });
  const ziele: Punkt3[] = [
    ...GLAESER.map((g) => ({ x: g.x, y: 3, z: g.z })), { x: AUTOMAT.x, y: 6, z: AUTOMAT.z }, { x: 0.1, y: 9, z: 6 }, { x: 30, y: 9, z: -4 },
    ...Array.from({ length: 400 }, () => ({ x: zufall() * 30 - 3, y: zufall() * 9, z: zufall() * 18 - 3 })),
  ];
  for (const ziel of ziele) {
    welt.teile = [];
    const teil = wirfAb(welt, 'klammer', ziel);
    for (let i = 0; i < 40 && !teil.liegt; i++) takte(r, 1);
    const f = flaecheUnter(teil.x, teil.z, teil.y)!;
    assert.ok(teil.liegt && !f.id.startsWith('glas') && f.id !== 'automat' && teil.y < RAND.y, `${JSON.stringify(ziel)} → ${f.id} ${teil.y}`);
  }
});

// ---------------------------------------------------------------- Taschen und Hände

const drueckeTun = (r: Runde, f: Mensch): boolean => { r.handeln(f.sitz, { art: 'tun', an: false }); return r.handeln(f.sitz, { art: 'tun', an: true }); };

test('klein durch Drüberlaufen, vier Plätze; groß nur mit Tun; ablegen vor die Füße', () => {
  const r = still(1), { welt } = r, f = welt.menschen[0]!;
  versetze(f, FREI);
  for (const art of ['klammer', 'schnur', 'haken', 'klebeband', 'batterie', 'knopf', 'brett'] as const) legeTeil(welt, art, FREI);
  takte(r, 2);
  assert.deepEqual(f.tasche, ['klammer', 'schnur', 'haken', 'klebeband']);
  assert.equal(f.knoepfe, 1);
  assert.equal(f.haende, null);
  assert.deepEqual(arten(r), ['batterie', 'brett'], 'die fünfte Kleinigkeit bleibt liegen');
  assert.ok(drueckeTun(r, f));
  assert.equal(f.haende, 'brett');
  assert.equal(ereignisse(r, 'teilGenommen').length, 6);
  f.winkel = 0;
  assert.ok(drueckeTun(r, f));
  assert.equal(f.haende, null);
  const brett = welt.teile.find((t) => t.art === 'brett')!;
  assert.deepEqual([brett.x, brett.y, brett.z], [12, 0, 10.5]);
  assert.equal(ereignisse(r, 'teilAbgelegt').length, 1);
  takte(r, 1);
  assert.ok(drueckeTun(r, f), 'und wieder aufheben');
  // An der Kante der Insel fiele es hinunter, also genau hier.
  versetze(f, { x: 12, y: 2.5, z: 8.4 });
  assert.ok(ablegen(kontext(r, 'lager'), f));
  assert.deepEqual(welt.teile.filter((t) => t.art === 'brett').map((t) => [t.y, t.z]), [[2.5, 8.4]]);
});

test('nicht durch die Decke, nicht zu weit weg, nicht benommen, nicht gefangen; bei zweien bekommt es, wer näher ist', () => {
  const r = still(2), { welt } = r, [a, b] = welt.menschen as [Mensch, Mensch], k = kontext(r, 'lager');
  versetze(a, { x: 12, y: 2.5, z: 7 }); versetze(b, { x: 2, y: 0, z: 10.5 });
  legeTeil(welt, 'schnur', { x: 12, y: 0, z: 7 }); legeTeil(welt, 'brett', { x: 12, y: 0, z: 7 });
  takte(r, 1);
  assert.ok(!drueckeTun(r, a) && a.tasche.length === 0);
  versetze(a, { x: 12, y: 0, z: 7 + TEIL.reichweite + 0.05 });
  takte(r, 1);
  assert.equal(a.tasche.length, 0);
  versetze(a, { x: 12, y: 0, z: 7 }); a.benommen = 0.5;
  takte(r, 1);
  assert.equal(a.tasche.length, 0);
  assert.ok(!drueckeTun(r, a));
  a.benommen = 0; a.zustand = 'zappelt';
  takte(r, 1);
  assert.equal(a.tasche.length, 0);
  versetze(a, { x: 11.6, y: 0, z: 7 }); versetze(b, { x: 12.2, y: 0, z: 7 });
  takte(r, 1);
  assert.deepEqual([a.tasche, b.tasche], [[], ['schnur']]);
  b.haende = 'ballon';
  assert.equal(aufheben(k, b, welt.teile.find((t) => t.art === 'brett')!), false, 'Hände voll');
  assert.equal(welt.teile.length, 1);
});

test('gefangen: alles fällt hin, bleibt liegen, und die anderen können es holen', () => {
  const r = still(2), { welt } = r, [a, b] = welt.menschen as [Mensch, Mensch];
  versetze(a, FREI); versetze(b, { x: 2, y: 0, z: 10.5 });
  a.tasche = ['schnur', 'klammer', 'haken', 'schnur']; a.haende = 'brett';
  a.zustand = 'zappelt';
  welt.alien.hand = { x: a.x, y: 2, z: a.z };
  r.handeln(0, { art: 'hand', x: a.x, z: a.z, greift: true });
  welt.alien.traegt = { art: 'mensch', id: a.id, seit: welt.zeit };
  takte(r, 5);
  assert.deepEqual(arten(r), ['brett', 'haken', 'klammer', 'schnur', 'schnur']);
  versetze(b, FREI);
  takte(r, 1);
  assert.equal(b.tasche.length, 4);
  assert.deepEqual(arten(r), ['brett']);
});

// ---------------------------------------------------------------- Klappen

test('Klappen: alle 16 s eine andere, 4 s Ankündigung, zwei Teile, gemeldet, wenn sie darin liegen', () => {
  for (let startwert = 1; startwert <= 20; startwert++) {
    const r = nurKlappen(runde(1, startwert));
    sekunden(r, RUNDE.dauer - RUNDE.endspurt - 1);
    const an = ereignisse(r, 'nachschubAngekuendigt').filter((e) => e.weg === 'klappe'), da = lieferungen(r, 'klappe');
    assert.deepEqual(an.map((e) => e.um), Array.from({ length: an.length }, (_, i) => 12 + i * KLAPPE.alle));
    assert.equal(an.length, 18);
    assert.deepEqual(da.map((e) => e.um), an.map((e) => e.um + KLAPPE.ankuendigung).filter((um) => um <= 299));
    assert.ok(an.every((e, i) => i === 0 || e.x !== an[i - 1]!.x || e.z !== an[i - 1]!.z), 'nie zweimal dieselbe');
    for (const x of r.welt.nachschub.klappen) assert.equal(x.teile.length, x.zustand === 'voll' ? KLAPPE.teile : 0);
  }
});

test('Endspurt: doppelt so oft, auch mitten im Warten', () => {
  const r = nurKlappen(runde(1, 5));
  takte(r, RUNDE.dauer / DT - 1);
  const um = ereignisse(r, 'nachschubAngekuendigt').filter((e) => e.weg === 'klappe').map((e) => e.um).filter((u) => u >= 300);
  assert.ok(um[0]! <= 308.01);
  assert.ok(um.slice(1).every((u, i) => Math.abs(u - um[i]! - KLAPPE.alle / RUNDE.endspurtFaktor) < 1e-6), um.join(' '));
  assert.ok(um.length >= 7);
});

test('Öffnen: 0,8 s halten, loslassen und weggehen fangen von vorn an, der Inhalt liegt davor in Reichweite', () => {
  for (const { nr, viertel, ...ort } of KLAPPEN) {
    const r = still(1), { welt } = r, f = welt.menschen[0]!, klappe = welt.nachschub.klappen[nr]!, vor = richtungVon(viertel);
    innen(r).vor.find((a) => a.teil.name === 'klappen')!.teil.schritt = nurKlappenSchritt(r);
    Object.assign(klappe, { zustand: 'voll', teile: ['brett', 'schnur'] });
    const davor = { x: ort.x + vor.x * 0.8, y: ort.y, z: ort.z + vor.z * 0.8 };
    versetze(f, { x: ort.x + vor.x * 1.2, y: ort.y, z: ort.z + vor.z * 1.2 });
    assert.ok(!drueckeTun(r, f), 'zu weit weg');
    versetze(f, davor);
    assert.ok(drueckeTun(r, f));
    takte(r, 15);
    assert.ok(klappe.zustand === 'voll' && klappe.fortschritt > 0.9);
    r.handeln(f.sitz, { art: 'tun', an: false });
    takte(r, 1);
    assert.equal(klappe.fortschritt, 0, 'losgelassen');
    assert.ok(drueckeTun(r, f));
    takte(r, 10);
    versetze(f, { ...davor, x: davor.x + 2 * vor.x, z: davor.z + 2 * vor.z }); f.tutAn = { art: 'klappe', nr };
    takte(r, 1);
    assert.ok(klappe.fortschritt === 0 && f.tutAn === null, 'weggegangen');
    versetze(f, davor);
    assert.ok(drueckeTun(r, f));
    takte(r, 16);
    assert.deepEqual([klappe.zustand, klappe.teile, klappe.fortschritt, f.tutAn], ['zu', [], 0, null]);
    assert.equal(lieferungen(r, 'klappe').length, 0, 'gekommen ist es schon vorher');
    takte(r, 10);
    assert.deepEqual(f.tasche, ['schnur'], `Klappe ${nr}`);
    const brett = welt.teile.find((t) => t.art === 'brett')!;
    assert.ok(brett.liegt && brett.y === ort.y);
    assert.ok(drueckeTun(r, f) && f.haende === 'brett');
  }
});
/** Der echte Takt der Klappen, ohne neue Ankündigungen. */
function nurKlappenSchritt(r: Runde): Regelteil['schritt'] {
  const { schritt } = innen(nurKlappen(runde(1, 1))).vor.find((a) => a.teil.name === 'klappen')!.teil;
  r.welt.nachschub.klappeUm = Infinity;
  return (k, dt) => { schritt(k, dt); k.welt.nachschub.klappeUm = Infinity; };
}

test('Klappen: volle Arena klappert weiter; ein vergessenes Päckchen wird ersetzt, aber keins, das gerade jemand öffnet', () => {
  const r = nurKlappen(runde(1, 9)), { welt } = r, { klappen } = welt.nachschub, f = welt.menschen[0]!;
  for (let i = 0; i < TEIL.hoechstensLose; i++) legeTeil(welt, 'klammer', { x: 9 + i * 0.25, y: 0, z: 11 });
  sekunden(r, 20);
  assert.deepEqual(klappen.map((x) => x.zustand).sort(), ['angekuendigt', 'zu', 'zu', 'zu']);
  welt.teile = [];
  takte(r, 1);
  assert.equal(klappen.filter((x) => x.zustand === 'voll').length, 1);
  sekunden(r, 60);
  assert.ok(klappen.every((x) => x.zustand === 'voll'));
  versetze(f, { x: 1, y: 0, z: 6 });
  welt.nachschub.klappeUm = welt.zeit;
  const juengste = Math.max(...klappen.map((x) => x.seit));
  for (const x of klappen) if (x.nr !== 2 && x.seit !== juengste) x.seit = 50;
  klappen[2]!.seit = klappen[2]!.seit === juengste ? juengste : 1;
  assert.ok(drueckeTun(r, f));
  takte(r, 1);
  const neu = klappen.find((x) => x.zustand === 'angekuendigt')!;
  assert.ok(neu && neu.nr !== 2 && neu.teile.length === 0);
});

test('was in der Klappe liegt, sieht niemand', () => {
  const r = nurKlappen(runde(1, 3));
  r.welt.alien.tasche = [];
  sekunden(r, 17);
  assert.equal(r.welt.nachschub.klappen.filter((x) => x.zustand === 'voll').length, 1);
  for (const sitz of [0, 1]) for (const art of ['brett', 'schnur', 'klammer', 'klebeband']) assert.ok(!JSON.stringify(r.sichtFuer(sitz)).includes(art), art);
});

// ---------------------------------------------------------------- Die Tasche des Alien

test('Tasche: drei Teile, je Fehlgriff und je Befreiung fällt genau eins, und zwar dort', () => {
  const r = still(2), { welt } = r;
  welt.menschen.forEach((f) => versetze(f, { x: 1, y: 0, z: 2 }));
  assert.equal(welt.alien.tasche.length, TASCHE.fuellung);
  const [erstes, zweites, drittes] = welt.alien.tasche;
  melde(r, { art: 'fehlgriff', x: 9, y: 0, z: 10 });
  sekunden(r, 2);
  assert.deepEqual(welt.teile.map((t) => [t.art, t.x, t.y, t.z]), [[erstes, 9, 0, 10]]);
  assert.deepEqual(welt.alien.tasche, [zweites, drittes]);
  melde(r, { art: 'befreit', mensch: 0, glas: 1, von: [1] });
  sekunden(r, 2);
  const frei = welt.teile[1]!;
  assert.equal(frei.art, zweites);
  assert.ok(frei.liegt && frei.y === 0 && Math.hypot(frei.x - GLAESER[1]!.x, frei.z - GLAESER[1]!.z) < 1.5);
  assert.equal(lieferungen(r, 'tasche').length, 2);
});

test('Tasche: ein Teil je Befreiung durch andere, auch wenn zwei zugleich freikommen; keins, wenn das Glas von selbst aufgeht', () => {
  for (const [von, drin, soll] of [[[2], 1, 1], [[2], 2, 1], [[], 1, 0], [[], 2, 0]] as const) {
    const r = still(3), { welt } = r, k = kontext(r, 'glas');
    welt.alien.pflicht = null;
    for (let id = 0; id < drin; id++) {
      const f = welt.menschen[id]!;
      versetze(f, { x: GLAESER[0]!.x, y: 0, z: GLAESER[0]!.z });
      Object.assign(f, { zustand: 'im_glas', imGlas: 0, imGlasSeit: welt.zeit });
      welt.glaeser[0]!.insassen.push(f.id);
    }
    for (const id of von) { versetze(welt.menschen[id]!, { x: GLAESER[0]!.x + 1.4, y: 0, z: GLAESER[0]!.z }); assert.ok(drueckeTun(r, welt.menschen[id]!)); }
    for (let i = 0; i < 26 / DT && welt.glaeser[0]!.insassen.length > 0; i++) takte(r, 1);
    const frei = k.ereignisseSeit(0).filter((e) => e.art === 'befreit');
    assert.equal(frei.length, drin);
    assert.ok(frei.every((e) => e.art === 'befreit' && e.von.length === von.length));
    takte(r, 2);
    assert.equal(lieferungen(r, 'tasche').length, soll, `${drin} im Glas, befreit von ${von.length}`);
  }
});

test('Tasche: füllt sich alle 20 s um eins bis höchstens vier; wildes Greifen liefert nicht mehr als das', () => {
  const r = still(1), { welt } = r;
  versetze(welt.menschen[0]!, { x: 1, y: 0, z: 2 });
  sekunden(r, TASCHE.nachfuellen.alle - 0.5);
  assert.equal(welt.alien.tasche.length, 3);
  sekunden(r, 1);
  assert.equal(welt.alien.tasche.length, 4);
  sekunden(r, 60);
  assert.equal(welt.alien.tasche.length, TASCHE.nachfuellen.hoechstens);
  assert.ok(welt.alien.tasche.every((art, i, alle) => art !== alle[i - 1]));
  // Zwei Minuten lang jede Sekunde daneben: vier waren drin, sechs kommen nach.
  let gefallen = 0;
  for (let i = 0; i < 120; i++) { melde(r, { art: 'fehlgriff', x: 12, y: 0, z: 10 }); sekunden(r, 1); gefallen = lieferungen(r, 'tasche').length; }
  const nach = 120 / TASCHE.nachfuellen.alle;
  assert.ok(gefallen >= 4 + nach - 1 && gefallen <= 4 + nach, `${gefallen}`);
});

// ---------------------------------------------------------------- Gemessen

/** Was man für ein Bauwerk gleichzeitig braucht. */
const VORHABEN = { Leiter: { brett: 2, schnur: 1 }, Hakenseil: { haken: 1, schnur: 2 }, Ballonkorb: { ballon: 2, schnur: 1 } } as const;
type Vorhaben = keyof typeof VORHABEN;
const VORHABEN_NAMEN = Object.keys(VORHABEN) as Vorhaben[];
const reicht = (liste: readonly TeilArt[], v: Vorhaben): boolean => Object.entries(VORHABEN[v]).every(([art, n]) => zaehle(liste, art as TeilArt) >= n);
const getragen = (r: Runde): TeilArt[] => r.welt.menschen.flatMap((f): TeilArt[] => [...f.tasche, ...(f.haende ? [f.haende] : [])]);

/**
 * Eine Figur, die ziellos sammelt: irgendein Ziel aus dem, was sie sieht, dort hin, über die festen Leitern, wenn es oben ist.
 * Sie spielt über handeln() wie ein Gerät und weiß nicht, was sie braucht.
 */
function sammler(r: Runde, f: Mensch, zufall: () => number): () => void {
  let ziel: Punkt3 & { klappe?: number; teil?: number } = { x: f.x, y: 0, z: f.z }, bis = 0, seitwaerts = 0, zuletzt = { x: f.x, z: f.z }, seite = 1;
  const { welt } = r;
  const waehle = (): void => {
    const wahl: typeof ziel[] = [
      ...welt.nachschub.klappen.filter((x) => x.zustand === 'voll').map((x) => {
        const o = KLAPPEN[x.nr]!, v = richtungVon(o.viertel);
        return { x: o.x + v.x * 0.7, y: o.y, z: o.z + v.z * 0.7, klappe: x.nr };
      }),
      ...welt.teile.filter((t) => t.liegt && t.y < 3 && t.art !== 'knopf' && (istGross(t.art) ? !f.haende : f.tasche.length < TEIL.taschenplaetze)).map((t) => ({ x: t.x, y: t.y, z: t.z, teil: t.id })),
      { x: 1 + zufall() * 22, y: 0, z: 3 + zufall() * 8 },
    ];
    ziel = wahl[Math.floor(zufall() * wahl.length)]!;
    bis = welt.zeit + 14;
  };
  return () => {
    const hinfaellig = (ziel.klappe !== undefined && welt.nachschub.klappen[ziel.klappe]!.zustand !== 'voll') || (ziel.teil !== undefined && !teilVon(welt, ziel.teil));
    if (welt.zeit >= bis || hinfaellig) waehle();
    let nach: { x: number; z: number } = ziel;
    if (ziel.y > f.y + 0.5) {
      // Hinauf über die nähere der beiden Leitern, zuerst vor ihren Fuß, dann dagegen.
      const links = f.x < 12, fuss = links ? 3.7 : 20.3, vorFuss = Math.abs(f.z - 6) < 0.2 && (links ? f.x < 4.1 : f.x > 19.9);
      nach = f.klettertAn !== null || vorFuss ? { x: links ? 0 : 24, z: 6 } : { x: fuss, z: 6 };
    } else if (ziel.y > 2 && ziel.z < 2.6 && f.z > 2.2) nach = { x: f.x < 12 ? 1.5 : 22, z: 1.4 };
    const dx = nach.x - f.x, dz = nach.z - f.z, weit = Math.hypot(dx, dz);
    if (nach === ziel && weit < 0.35) {
      const da = ziel.klappe !== undefined || (ziel.teil !== undefined && istGross(teilVon(welt, ziel.teil)?.art ?? 'knopf') && !f.haende);
      r.handeln(f.sitz, { art: 'laufen', x: 0, z: 0, springen: false });
      if (!da) bis = 0;
      else if (!f.tut) r.handeln(f.sitz, { art: 'tun', an: true });
      else if (!f.tutAn) r.handeln(f.sitz, { art: 'tun', an: false });
      return;
    }
    if (f.tut) r.handeln(f.sitz, { art: 'tun', an: false });
    // Hängt sie irgendwo fest, geht sie ein Stück quer und springt.
    if (welt.takt % 10 === 0) {
      if (f.klettertAn === null && Math.hypot(f.x - zuletzt.x, f.z - zuletzt.z) < 0.4) { seitwaerts = 10; seite = zufall() < 0.5 ? 1 : -1; }
      zuletzt = { x: f.x, z: f.z };
    }
    const quer = seitwaerts-- > 0 ? seite : 0, l = weit || 1;
    r.handeln(f.sitz, { art: 'laufen', x: quer ? -dz / l * quer : dx / l, z: quer ? dx / l * quer : dz / l, springen: quer !== 0 && seitwaerts === 5 });
  };
}

interface Messung { zum: Record<Vorhaben, number | null>; geholt: Record<Vorhaben, number | null>; aufgehoben: number }
/** Wann ist zum ersten Mal alles zugleich in der Arena (lose, auf Wagen, in vollen Klappen, in Taschen) bzw. in Menschenhand? */
function messe(startwert: number, mitFiguren: boolean, alleWege: boolean): Messung {
  const r = alleWege ? runde(3, startwert) : nurKlappen(runde(3, startwert)), { welt } = r;
  const zum: Messung['zum'] = { Leiter: null, Hakenseil: null, Ballonkorb: null }, geholt: Messung['geholt'] = { ...zum };
  // Ohne Spieler stehen die Figuren die ganze Runde benommen da, sonst höben sie auf, was vor ihre Füße fällt.
  if (!mitFiguren) for (const f of welt.menschen) f.benommen = Infinity;
  const figuren = mitFiguren ? welt.menschen.map((f) => sammler(r, f, zufallAus(startwert * 31 + f.id))) : [];
  while (!r.vorbei) {
    for (const spiele of figuren) spiele();
    takte(r, 1);
    const hat = getragen(r), da: TeilArt[] = [...hat, ...welt.teile.map((t) => t.art), ...welt.nachschub.klappen.flatMap((x) => x.teile)];
    for (const v of VORHABEN_NAMEN) {
      if (zum[v] === null && reicht(da, v)) zum[v] = welt.zeit;
      if (geholt[v] === null && reicht(hat, v)) geholt[v] = welt.zeit;
    }
    if (VORHABEN_NAMEN.every((v) => zum[v] !== null && (geholt[v] !== null || !mitFiguren))) break;
    assert.ok(welt.teile.filter((t) => t.art !== 'knopf').length <= TEIL.hoechstensLose);
  }
  return { zum, geholt, aufgehoben: ereignisse(r, 'teilGenommen').length };
}
interface Zeile { mittel: number; langsamste: number; nie: number }
const fasse = (werte: readonly (number | null)[]): Zeile => {
  const da = werte.filter((w): w is number => w !== null);
  return { mittel: da.reduce((a, b) => a + b, 0) / da.length, langsamste: Math.max(...da), nie: werte.length - da.length };
};
const zeile = (name: string, w: Zeile): string => !Number.isFinite(w.mittel) ? `${name}: nie` : `${name}: Mittel ${w.mittel.toFixed(1)} s, langsamste ${w.langsamste.toFixed(1)} s${w.nie ? `, nie in ${w.nie}` : ''}`;

/**
 * Im Prüfstand 20 Runden, das genügt gegen Verschlimmbessern. Die volle Messung: FANGJAGD_RUNDEN=200, und mit
 * FANGJAGD_ALLE_WEGE=1 liefern auch Zug und Automat, soweit sie gebaut sind.
 */
const RUNDEN = Number(process.env.FANGJAGD_RUNDEN ?? 20), ALLE_WEGE = process.env.FANGJAGD_ALLE_WEGE === '1';
for (const mitFiguren of [false, true]) {
  test(`Messung ${mitFiguren ? 'mit drei Figuren, die zufällig sammeln' : 'ohne Spieler'}: Eine Leiter ist nach 30 bis 50 s da`, (t) => {
    const alle = Array.from({ length: RUNDEN }, (_, i) => messe(i + 1, mitFiguren, ALLE_WEGE));
    const da = Object.fromEntries(VORHABEN_NAMEN.map((v) => [v, fasse(alle.map((m) => m.zum[v]))])) as Record<Vorhaben, Zeile>;
    t.diagnostic(`${RUNDEN} Runden, ${ALLE_WEGE ? 'alle gebauten Wege' : 'nur Klappen'}`);
    for (const v of VORHABEN_NAMEN) {
      t.diagnostic(zeile(`${v} da`, da[v]));
      if (mitFiguren) t.diagnostic(zeile(`${v} in Menschenhand`, fasse(alle.map((m) => m.geholt[v]))));
    }
    assert.equal(da.Leiter.nie, 0);
    assert.ok(da.Leiter.mittel >= 30 && da.Leiter.mittel <= 50, `${da.Leiter.mittel} s`);
    assert.ok(da.Leiter.langsamste <= 80, `${da.Leiter.langsamste} s`);
  });
}
