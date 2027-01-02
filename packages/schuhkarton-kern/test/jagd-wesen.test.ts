/**
 * Das Wesen der Bots: Jeder ist anders, und das merkt man. Gerechnet wird ohne Alien-Bot, sonst mischt sich hinein, wen es gerade erwischt.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, LEITER, imKarton } from '../src/jagd/arena.js';
import { neuerWaffenplan } from '../src/jagd/bots/waffen.js';
import { ALIENS, MENSCHEN, WAFFENBOT, WESEN } from '../src/jagd/bots/werte.js';
import { eigeneFolge, geschickt, geuebt, springtHinaus, zieheAlien, zieheMensch, type MenschWesen } from '../src/jagd/bots/wesen.js';
import { neuerWeg } from '../src/jagd/karton.js';
import type { Runde } from '../src/jagd/runde.js';
import { alleSchluessel } from '../src/jagd/tun.js';
import { ALIEN } from '../src/jagd/werte.js';
import { versetze } from '../src/jagd/welt.js';
import { zufallAus } from '../src/zufall.js';
import { lausche, mit } from './jagd-bots-hilfe.js';
import { IM_KARTON, runde, takte } from './jagd-hilfe.js';

const GEWOEHNLICH: MenschWesen = { geschick: 0, mut: 0, neugier: 0, teamgeist: 0 };
/** Drei Bots allein im Haus. */
function allein(startwert: number, wesen?: (nr: number) => Partial<MenschWesen>): Runde {
  const r = runde(3, startwert);
  for (const sitz of [1, 2, 3]) r.setzeBot(sitz, true);
  return mit(r, 'mittel', 'mittel', wesen);
}
/** Wie viele Schlüssel und Riegel jeder beiträgt, bis alle Schlüssel da sind. */
function sammeln(r: Runde): { schluessel: number[]; riegel: number[] } {
  const neu = lausche(r), schluessel = [0, 0, 0], riegel = [0, 0, 0];
  while (!alleSchluessel(r.welt.schluessel) && !r.vorbei) {
    // Neben dem Haus: Vor dem Licht einer Hand, die sich nie rührt, versteckten sie sich die ganze Zeit.
    if (r.welt.alien.pflicht === null) r.welt.alien.hand = { x: -30, y: ALIEN.schweben, z: 60 };
    r.schritt();
    for (const e of neu()) if (e.art === 'schluessel') schluessel[e.mensch]!++; else if (e.art === 'riegel') riegel[e.mensch]!++;
  }
  return { schluessel, riegel };
}
const mittel = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0) / l.length;
const streuung = (l: readonly number[]): number => Math.sqrt(mittel(l.map((x) => (x - mittel(l)) ** 2)));
const summe = (l: readonly number[]): number => l.reduce((a, b) => a + b, 0);

test('das Wesen kommt aus dem Zufall der Runde: gleiche Zahl, gleiches Wesen, und jeder Bot hat ein anderes', () => {
  const zufall = zufallAus(5), wesen = Array.from({ length: 200 }, () => zieheMensch(eigeneFolge(zufall())));
  assert.deepEqual(zieheMensch(eigeneFolge(0.25)), zieheMensch(eigeneFolge(0.25)));
  for (const art of ['geschick', 'mut', 'neugier', 'teamgeist'] as const) {
    const werte = wesen.map((w) => w[art]);
    assert.ok(Math.min(...werte) >= -1 && Math.max(...werte) <= 1, art);
    assert.ok(Math.min(...werte) < -0.9 && Math.max(...werte) > 0.9 && Math.abs(mittel(werte)) < 0.2, `${art}: ${mittel(werte)}`);
  }
});

test('ein gewöhnliches Wesen ist genau die Stärkestufe, und die Stufen verschieben weiter alles', () => {
  assert.deepEqual(geschickt(MENSCHEN.mittel, GEWOEHNLICH), MENSCHEN.mittel);
  assert.deepEqual(geuebt(ALIENS.mittel, { ohr: 0, zaeh: 0, griff: 0, riegelt: 0 }), ALIENS.mittel);
  for (const geschick of [-1, -0.4, 0.4, 1]) {
    const [leicht, schwer] = [geschickt(MENSCHEN.leicht, { ...GEWOEHNLICH, geschick }), geschickt(MENSCHEN.schwer, { ...GEWOEHNLICH, geschick })];
    assert.ok(schwer.wischt > leicht.wischt && schwer.verzieht < leicht.verzieht && schwer.zug[1] < leicht.zug[1]);
    assert.ok(leicht.verzieht <= WESEN.verziehtBis);
  }
});

test('Aliens unterscheiden sich weniger als Menschen', () => {
  const zufall = zufallAus(9);
  for (let i = 0; i < 100; i++) {
    const st = geuebt(ALIENS.mittel, zieheAlien(zufall));
    for (const [a, b] of [[st.daneben, ALIENS.mittel.daneben], [st.reaktion[1], ALIENS.mittel.reaktion[1]], [st.horcht[1], ALIENS.mittel.horcht[1]]] as const) assert.ok(a / b < WESEN.geschick && b / a < WESEN.geschick);
    // Ihre Minispiele gehören nicht dazu.
    assert.deepEqual([st.minispiel, st.patzer], [ALIENS.mittel.minispiel, ALIENS.mittel.patzer]);
  }
});

test('ein Alien macht offene Ausgänge lieber wieder zu als das andere, aber keines immer oder nie', () => {
  const plan = (riegelt: number) => neuerWaffenplan({ riegelt });
  assert.deepEqual(plan(0), neuerWaffenplan(), 'ein gewöhnliches ist genau die Stärkestufe');
  assert.ok(plan(-1).weit < plan(0).weit && plan(0).weit < plan(1).weit);
  for (const nutzt of Object.values(WAFFENBOT.nutzt)) {
    const oft = [-1, 0, 1].map((r) => nutzt ** (1 / plan(r).gern));
    assert.ok(oft[0]! > 0.2 && oft[0]! < oft[1]! && oft[1]! < oft[2]! && oft[2]! < 1, oft.join(' '));
  }
});

test('aus dem Schuhkarton nehmen sie mal die Leiter und mal den Sprungweg, jeden mindestens in einem Viertel der Fälle', () => {
  const nahm = { leiter: 0, sprung: 0 };
  for (let s = 1; s <= 14; s++) {
    const r = allein(s), neu = lausche(r), schon = new Set<number>();
    // Wie nach einem Fang: Das Loch vom Anfang ist zu, und einer der Sprungwege ist offen.
    neuerWeg({ welt: r.welt, zufall: zufallAus(s) });
    // Wer zweimal vom Sprungweg fällt, braucht gut vierzig Sekunden. Um die Zeit geht es hier nicht, nur um den Weg.
    while (schon.size < 3 && r.welt.zeit < 50) {
      r.schritt();
      for (const e of neu()) if (e.art === 'durchgang' && DURCHGAENGE[e.durchgang]!.karton && !schon.has(e.mensch)) { schon.add(e.mensch); nahm[DURCHGAENGE[e.durchgang]!.art === 'leiter' ? 'leiter' : 'sprung']++; }
    }
    assert.equal(schon.size, 3, `Samen ${s}: noch jemand drin`);
  }
  const alle = nahm.leiter + nahm.sprung;
  assert.ok(nahm.leiter / alle >= 0.25 && nahm.sprung / alle >= 0.25, JSON.stringify(nahm));
});

test('wer geschickt und mutig ist, springt öfter, wer beides nicht ist, nimmt öfter die Leiter, aber keiner immer dasselbe', () => {
  const oft = (geschick: number, mut: number): number => mittel(Array.from({ length: 200 }, (_, i) => Number(springtHinaus({ ...GEWOEHNLICH, geschick, mut }, (i + 0.5) / 200))));
  assert.ok(oft(1, 1) > 0.8 && oft(1, 1) < 1 && oft(-1, -1) < 0.2 && oft(-1, -1) > 0, `${oft(1, 1)} ${oft(-1, -1)}`);
  assert.ok(Math.abs(oft(0, 0) - 0.5) < 0.02);
});

test('fällt er beim Springen immer wieder hinunter, nimmt er nach einer Weile doch die Leiter', () => {
  const r = allein(3, () => ({ geschick: 1, mut: 1 })), f = r.welt.menschen[0]!;
  let leiter = Infinity;
  neuerWeg({ welt: r.welt, zufall: zufallAus(3) });
  while (r.welt.zeit < WESEN.springtBis + 25 && imKarton(f)) {
    r.schritt();
    if (f.gang?.nr === LEITER.nr) leiter = Math.min(leiter, r.welt.zeit); else if (f.y > 2) versetze(f, IM_KARTON);
  }
  assert.ok(leiter >= WESEN.springtBis && leiter < Infinity && !imKarton(f), `auf der Leiter nach ${leiter} s, noch drin: ${imKarton(f)}`);
});

test('beim Schlüsselsammeln ist der eine deutlich stärker, der andere deutlich schwächer', () => {
  const je = { stark: [] as number[], schwach: [] as number[] }, riegel = { gemischt: [] as number[], gleich: [] as number[] };
  // Über 18 Startwerte sind es drei zu eins; sechs allein streuen zu sehr.
  for (let s = 1; s <= 12; s++) {
    // Reihum auf jedem Platz einmal der Geschickte, der Gewöhnliche und der Ungeschickte.
    const geschick = (nr: number): number => ((nr + s) % 3) - 1, gemischt = sammeln(allein(s, (nr) => ({ ...GEWOEHNLICH, geschick: geschick(nr) })));
    gemischt.schluessel.forEach((n, nr) => { if (geschick(nr) === 1) je.stark.push(n); else if (geschick(nr) === -1) je.schwach.push(n); });
    // Für die Schlüssel braucht es zwölf Startwerte: Bei sechs kamen je nach Wegenetz Verhältnisse zwischen 1,5 und 3 heraus. Die Riegel streuen weniger.
    if (s > 6) continue;
    riegel.gemischt.push(...gemischt.riegel);
    riegel.gleich.push(...sammeln(allein(s, () => GEWOEHNLICH)).riegel);
  }
  assert.ok(summe(je.stark) >= summe(je.schwach) * 1.7, `Schlüssel: ${summe(je.stark)} gegen ${summe(je.schwach)}`);
  assert.ok(streuung(riegel.gemischt) > streuung(riegel.gleich) * 1.3, `Riegel: ± ${streuung(riegel.gemischt)}, sonst ± ${streuung(riegel.gleich)}`);
});

test('gleicher Samen, gleiche Runde, auch mit eigenem Wesen', () => {
  const lauf = (): unknown => { const r = runde(3, 11, true); takte(r, 900); return [r.welt.menschen.map(({ x, y, z, zustand }) => ({ x, y, z, zustand })), r.welt.aliens.map((a) => a.hand), r.welt.schluessel]; };
  assert.deepEqual(lauf(), lauf());
});
