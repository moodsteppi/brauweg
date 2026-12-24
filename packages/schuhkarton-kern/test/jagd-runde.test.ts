import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { PLATTFORMEN } from '../src/jagd/arena.js';
import * as neu from '../src/jagd/protokoll.js';
import { HANDELN, Runde, TAKTFOLGE } from '../src/jagd/runde.js';
import { EREIGNIS_FUER } from '../src/jagd/sicht.js';
import type { Aktion, Sicht } from '../src/jagd/typen.js';
import { betaeuben, entkommen, legeTeil, verliertAlles, versetze } from '../src/jagd/welt.js';
import { DT, RUNDE, TAKT, zahlenFuer } from '../src/jagd/werte.js';
import * as alt from '../src/protokoll.js';
import { zufallAus } from '../src/zufall.js';
import { runde, sitze, takte } from './jagd-hilfe.js';

test('die Uhr: 360 Sekunden, die letzten 60 sind Endspurt, dann gewinnt das Alien', () => {
  assert.equal(RUNDE.dauer * TAKT, 7200);
  const r = runde();
  assert.deepEqual(r.sichtFuer(0).uhr, { phase: 'spiel', rest: 360, dauer: 360 });
  takte(r, 5999);
  assert.equal(r.welt.uhr.phase, 'spiel');
  takte(r, 1);
  assert.equal(r.welt.uhr.phase, 'endspurt');
  assert.ok(r.welt.uhr.frisch);
  assert.equal(r.welt.uhr.rest, 60);
  takte(r, 1199);
  assert.ok(!r.vorbei);
  assert.equal(r.welt.uhr.rest, 0.05);
  takte(r, 1);
  assert.ok(r.vorbei);
  assert.deepEqual(r.sichtFuer(1).ergebnis, { sieger: 'alien', grund: 'zeitUm' });
  assert.deepEqual(r.sichtFuer(1, 0).ereignisse.map((e) => [e.art, e.um]).filter(([a]) => a === 'endspurt' || a === 'ende'), [['endspurt', 300], ['ende', 360]]);
  takte(r, 50);
  assert.equal(r.welt.takt, 7200, 'danach steht die Welt');
  assert.equal(r.handeln(1, { art: 'zeichen', zeichen: 'ja' }), false);
});

test('Besetzung: ein Alien, ein bis drei Menschen; wie viele entkommen müssen', () => {
  assert.throws(() => new Runde({ startwert: 1, sitze: sitze(2).slice(1) }));
  assert.throws(() => new Runde({ startwert: 1, sitze: sitze(1).slice(0, 1) }));
  assert.throws(() => new Runde({ startwert: 1, sitze: [...sitze(3), ...sitze(1).slice(1)] }));
  assert.deepEqual([1, 2, 3].map((n) => zahlenFuer(n as 1).muessenEntkommen), [1, 1, 2]);
  assert.deepEqual(runde(3).sitze.map((s) => s.mensch), [null, 0, 1, 2]);
});

test('jede Kennung in HANDELN gibt es, und kein Regelteil fehlt darin', () => {
  const teile = TAKTFOLGE.filter((n) => n !== 'bewegung' && !n.startsWith('bot-'));
  assert.deepEqual([...HANDELN].sort(), [...teile].sort());
  assert.equal(new Set(TAKTFOLGE).size, TAKTFOLGE.length);
  assert.ok(TAKTFOLGE.indexOf('zug') < TAKTFOLGE.indexOf('bewegung') && TAKTFOLGE.at(-1) === 'wertung');
});

/** Alle Sitze drücken wild drauflos; ergibt eine Spur der ganzen Runde. */
function wild(r: Runde, startwert: number, n: number, jedes: (r: Runde, i: number) => void = () => {}): string[] {
  const zufall = zufallAus(startwert), spur: string[] = [];
  const zahl = (): number => zufall() * 2 - 1;
  for (let i = 0; i < n; i++) {
    for (const s of r.sitze) {
      if (zufall() < 0.6) continue;
      const w = Math.floor(zufall() * 5);
      const a: Aktion = s.rolle === 'alien'
        ? w === 0 ? { art: 'klopfen' } : w === 1 ? { art: 'schuetteln' } : { art: 'hand', x: zufall() * 24, z: zufall() * 12, greift: w === 2 }
        : w === 0 ? { art: 'tun', an: zufall() < 0.5 } : w === 1 ? { art: 'zappeln' } : w === 2 ? { art: 'zeichen', zeichen: 'hilfe' } : { art: 'laufen', x: zahl(), z: zahl(), springen: zufall() < 0.5 };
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

test('nur wer darf: fremde Rolle, unbekannter Sitz, benommen, entkommen', () => {
  const r = runde();
  const f = r.welt.menschen[0]!;
  assert.equal(r.handeln(0, { art: 'laufen', x: 1, z: 0, springen: false }), false);
  assert.equal(r.handeln(1, { art: 'klopfen' }), false);
  assert.equal(r.handeln(9, { art: 'zappeln' }), false);
  r.handeln(1, { art: 'tun', an: true });
  assert.ok(f.tut);
  assert.equal(r.handeln(1, { art: 'tun', an: false }), true);
  assert.ok(!f.tut);
  r.handeln(1, { art: 'zeichen', zeichen: 'hilfe' });
  assert.equal(r.sichtFuer(2).menschen.find((m) => m.id === 0)?.zeichen, 'hilfe');
  betaeuben(f, 0.5);
  const x = f.x;
  r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false });
  takte(r, 9);
  assert.equal(f.x, x);
  takte(r, 5);
  assert.ok(f.x > x, 'gehalten läuft es danach weiter');
  r.ruhen(1);
  const steht = f.x;
  takte(r, 5);
  assert.equal(f.x, steht);
});

test('Handgriffe der Welt: versetzen, alles verlieren, entkommen', () => {
  const r = runde(), f = r.welt.menschen[0]!;
  const k = (r as unknown as { nach: { k: Parameters<typeof entkommen>[0] }[] }).nach[0]!.k;
  r.welt.teile = [];
  f.tasche = ['klebeband', 'schnur']; f.haende = 'brett'; f.knoepfe = 2;
  verliertAlles(k, f);
  assert.deepEqual(r.welt.teile.map((t) => t.art).sort(), ['brett', 'klebeband', 'knopf', 'knopf', 'schnur']);
  assert.ok(f.tasche.length === 0 && f.haende === null && f.knoepfe === 0);
  versetze(f, { x: 6, y: 0, z: 10.8 });
  assert.deepEqual([f.x, f.z, f.id, f.zustand], [6, 10.8, 0, 'steht']);
  entkommen(k, f);
  entkommen(k, f);
  assert.equal(r.sichtFuer(0).entkommen, 1);
  assert.equal(r.sichtFuer(1).ich.figur, null);
  assert.ok(r.sichtFuer(2).menschen.every((m) => m.id !== 0));
  assert.equal(r.handeln(1, { art: 'laufen', x: 1, z: 0, springen: false }), false);
});

// ---------------------------------------------------------------- Sicht

const schluessel = (v: unknown, wege: Set<string> = new Set()): Set<string> => {
  if (Array.isArray(v)) v.forEach((e) => schluessel(e, wege));
  else if (v && typeof v === 'object') for (const [n, w] of Object.entries(v)) { wege.add(n); schluessel(w, wege); }
  return wege;
};

test('das Alien sieht keine Taschen und keine Verdeckten', () => {
  const r = runde(3), [a, b, c] = r.welt.menschen as [never, never, never] as unknown as typeof r.welt.menschen;
  // Was es selbst dabei hat und was schon auf den Wagen liegt, darf es kennen; hier geht es um die Taschen der anderen.
  r.welt.alien.tasche = []; r.welt.teile = [];
  a!.tasche = ['klebeband']; a!.knoepfe = 3;
  versetze(b!, { x: 6, y: 0, z: 10.8 });
  b!.tasche = ['schnur'];
  versetze(c!, { x: 12, y: 2.5, z: 7 });
  legeTeil(r.welt, 'brett', { x: 12, y: 0, z: 7 });
  legeTeil(r.welt, 'ballon', { x: 6, y: 0, z: 11 });
  takte(r, 1);
  const alien = r.sichtFuer(0), text = JSON.stringify(alien);
  assert.deepEqual(alien.menschen.map((m) => m.id), [1, 2], 'a steht unter der Insel');
  assert.deepEqual(alien.teile.filter((t) => t.art !== 'knopf').map((t) => t.art), ['ballon']);
  assert.ok(!text.includes('klebeband') && !text.includes('schnur'));
  for (const verboten of ['geheim', 'knoepfe', 'verdeckt', 'angebot', 'baut']) assert.ok(!schluessel(alien).has(verboten), verboten);
  assert.equal(alien.ich.figur, null);
  const mensch = r.sichtFuer(1);
  assert.equal(mensch.menschen.length, 3);
  assert.deepEqual(mensch.menschen[0]!.geheim, { tasche: ['klebeband'], knoepfe: 3, verdeckt: true });
  assert.equal(mensch.alien.eigen, undefined, 'und die Menschen nicht seine Tasche');
  assert.ok(alien.alien.eigen);
  // Gefangen in der Hand sieht das Alien jeden, geblendet niemanden.
  a!.zustand = 'zappelt';
  assert.equal(r.sichtFuer(0).menschen.length, 3);
  r.welt.alien.geblendetBis = r.welt.zeit + 1;
  assert.equal(r.sichtFuer(0).menschen.length, 0);
});

test('nichts Verdecktes rutscht durch: 1.500 wilde Takte, jede Sicht und jedes Ereignis des Aliens geprüft', () => {
  const r = runde(3, 21);
  let nr = 0, verdeckt = 0;
  wild(r, 9, 1500, () => {
    const s: Sicht = r.sichtFuer(0, nr);
    nr = r.letztesEreignis;
    for (const m of s.menschen) assert.ok(!PLATTFORMEN.some((p) => p.y > m.y + 0.5 && Math.abs(m.x - p.x) < p.b / 2 - 0.01 && Math.abs(m.z - p.z) < p.t / 2 - 0.01), `Mensch ${m.id} unter einer Plattform`);
    verdeckt += 3 - s.menschen.length;
    for (const e of s.ereignisse) assert.notEqual(EREIGNIS_FUER[e.art], 'menschen');
  });
  assert.ok(verdeckt > 100, 'nie jemand verdeckt gewesen, der Test prüft nichts');
});

test('die Sicht anzusehen verändert nichts, und sie teilt nichts mit der Welt', () => {
  const r = runde(3);
  takte(r, 20);
  const vorher = JSON.stringify(r.welt);
  const s = r.sichtFuer(1);
  s.ich.figur!.x = 99;
  s.menschen[0]!.geheim!.tasche.push('haken');
  s.nachschub.klappen[0]!.zustand = 'voll';
  s.nachschub.zug.wagen[0]!.gehoben = true;
  s.glaeser[0]!.insassen.push(1);
  assert.equal(JSON.stringify(r.welt), vorher);
});

// ---------------------------------------------------------------- Protokoll

test('Protokoll: eins weiter als das alte Spiel, sonst dieselbe Leitung', () => {
  assert.equal(neu.PROTOKOLL, alt.PROTOKOLL + 1);
  for (const n of ['PFAD', 'CODE_ZEICHEN', 'CODE_LAENGE', 'NAME_LAENGE', 'ERSETZT'] as const) assert.equal(neu[n], alt[n], n);
  assert.equal(String(neu.CODE_MUSTER), String(alt.CODE_MUSTER));
  assert.equal(String(neu.SCHLUESSEL_MUSTER), String(alt.SCHLUESSEL_MUSTER));
});

test('leseAktion lässt nur Sauberes durch', () => {
  const ort = { x: 1.23456, y: 2.5, z: 3, viertel: 1, hoehe: 2.5 };
  assert.deepEqual(neu.leseAktion({ art: 'laufen', x: 3, z: 4, springen: true, folge: 2, boese: 1 }), { art: 'laufen', x: 0.6, z: 0.8, springen: true, folge: 2 });
  assert.deepEqual(neu.leseAktion({ art: 'bauen', bauwerk: 'leiter', ort }), { art: 'bauen', bauwerk: 'leiter', ort: { ...ort, x: 1.235 } });
  assert.deepEqual(neu.leseAktion({ art: 'hand', x: 1e9, z: 0, greift: true })?.art, 'hand');
  assert.ok(Object.is((neu.leseAktion({ art: 'laufen', x: -0, z: 1, springen: false }) as { x: number }).x, 0));
  for (const a of [{ art: 'tun', an: true }, { art: 'kaufen', teil: 'brett' }, { art: 'zappeln' }, { art: 'zeichen', zeichen: 'danke' }, { art: 'klopfen' }, { art: 'schuetteln' }]) assert.deepEqual(neu.leseAktion(a), a);
  for (const a of [
    null, 1, 'laufen', [], {}, { art: 'fliegen' }, { art: 'laufen', x: NaN, z: 0, springen: false }, { art: 'laufen', x: 0, z: 0 },
    { art: 'laufen', x: 0, z: 0, springen: false, folge: 0 }, { art: 'laufen', x: 0, z: 0, springen: false, folge: 1.5 }, { art: 'tun' },
    { art: 'bauen', bauwerk: 'turm', ort }, { art: 'bauen', bauwerk: 'leiter', ort: { ...ort, viertel: 4 } }, { art: 'bauen', bauwerk: 'leiter', ort: { ...ort, x: '1' } },
    { art: 'bauen', bauwerk: 'leiter' }, { art: 'kaufen', teil: 'haus' }, { art: 'zeichen', zeichen: 'x' }, { art: 'hand', x: 1, z: Infinity, greift: true },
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

test('jagd/ hängt am alten Spiel nur über den Zufall und hält keinen Zustand auf der Modulebene', () => {
  const wurzel = new URL('../../src/jagd/', import.meta.url);
  const dateien = readdirSync(wurzel, { recursive: true }).map(String).filter((d) => d.endsWith('.ts'));
  assert.ok(dateien.length >= 24, `${dateien.length}`);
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
