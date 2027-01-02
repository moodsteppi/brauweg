/** Die Post in der Haustür: Wann sie kommt, dass das Alien sie hört, der Stapel als Versteck und das Werkzeug im Umschlag. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DINGE, DINGMASS, DURCHGAENGE, HOCHPLATTEN, MOEBEL, dingFlaeche, dingPasst, raumBei, unterkante } from '../src/jagd/arena.js';
import { BRIEFSCHLITZ, FUNDPLATZ, FUSSMATTE, POST, POSTDAUER, POSTPLAETZE } from '../src/jagd/briefschlitz.js';
import { neueLauffigur } from '../src/jagd/bewegung.js';
import { GARTENTUEREN } from '../src/jagd/grund.js';
import { KRACHMACHER, aufKrach, grobeRichtung } from '../src/jagd/krach.js';
import { postding } from '../src/jagd/post.js';
import type { Runde } from '../src/jagd/runde.js';
import { ausgangZu } from '../src/jagd/tun.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, FLITZER, KRACH, MENSCH, RUNDE, TAKT } from '../src/jagd/werte.js';
import { gemeldet, greife, handUeber, runde, rundeMitAlien, takte } from './jagd-hilfe.js';

/** Alles steht still, und gleich klappert es. */
function gleich(fund = 0, mal = 1, startwert = 7): Runde {
  const r = rundeMitAlien(1, startwert);
  Object.assign(r.welt.post, { wann: Array.from({ length: mal }, (_, i) => r.welt.zeit + DT + i * (POSTDAUER + 1)), fund });
  Object.assign(r.welt.alien, { griffPause: 99, schlagPause: 99, horchPause: 99 });
  handUeber(r, { x: 20, z: 28 });
  return r;
}
const bisSieLiegt = (r: Runde): void => takte(r, Math.ceil(POSTDAUER * TAKT) + 2);

test('Schlitz, Matte und Stapel passen in den Flur: im Türflügel neben der Klappe, nicht auf der Glocke, nicht vor dem Ausgang', () => {
  const tuer = GARTENTUEREN[0]!, klappe = DURCHGAENGE.find((d) => d.art === 'klappe')!;
  assert.ok(BRIEFSCHLITZ.x - BRIEFSCHLITZ.b / 2 > (tuer.von + tuer.bis) / 2 + 0.3 && BRIEFSCHLITZ.x + BRIEFSCHLITZ.b / 2 < tuer.bis - 0.3);
  for (const [i, p] of POSTPLAETZE.entries()) {
    const f = dingFlaeche(postding(i + 1), p);
    assert.deepEqual([DINGE[postding(i + 1)]!.art, raumBei(p.x, p.z)], ['poststapel', 'flur']);
    assert.ok(f.x - f.b / 2 >= FUSSMATTE.x0 && f.x + f.b / 2 <= FUSSMATTE.x1 && f.z - f.t / 2 >= FUSSMATTE.z0 && f.z + f.t / 2 <= FUSSMATTE.z1, `Stapel ${i} liegt neben der Matte`);
  }
  assert.ok(Math.hypot(FUNDPLATZ.x - klappe.a.x, FUNDPLATZ.z - klappe.a.z) > 2 && KRACHMACHER.every((k) => !aufKrach(k, FUNDPLATZ.x, FUNDPLATZ.z, 0.5)));
  for (const m of [...MOEBEL, ...HOCHPLATTEN]) if (unterkante(m) < 2) assert.ok(Math.abs(m.x - FUNDPLATZ.x) > m.b / 2 + 1 || Math.abs(m.z - FUNDPLATZ.z) > m.t / 2 + 1, m.id);
  assert.ok(DINGMASS.poststapel.h > MENSCH.hoehe, 'Darin steht man aufrecht.');
});

test('ein- bis zweimal je Runde, nie gleich am Anfang und früh genug vor dem Ende; der Startwert bestimmt alles', () => {
  const alle = Array.from({ length: 200 }, (_, s) => runde(2, s + 1).welt.post);
  for (const { wann, fund } of alle) {
    assert.ok(wann.length === 1 || wann.length === 2);
    assert.ok(wann[0]! >= POST.erste.von && wann.at(-1)! < RUNDE.dauer - 50, wann.join());
    if (wann.length === 2) assert.ok(wann[1]! - wann[0]! > POSTDAUER);
    assert.ok(fund >= 0 && fund <= wann.length);
  }
  const zweimal = alle.filter((p) => p.wann.length === 2).length, funde = alle.filter((p) => p.fund > 0).length;
  assert.ok(zweimal > 70 && zweimal < 130 && funde > 95 && funde < 145, `${zweimal} ${funde}`);
  assert.deepEqual(runde(2, 5).welt.post, alle[4]);
});

test('es klappert, das Alien hört es grob aus dieser Richtung, und erst wenn der letzte Brief liegt, ist da ein Versteck', () => {
  const r = gleich(), d = r.welt.dinge[postding(1)]!;
  assert.equal(d.lage, 'fehlt');
  takte(r, 2);
  assert.deepEqual(gemeldet(r, 'post').map((e) => e.lieferung), [1]);
  const [laerm] = gemeldet(r, 'laerm'), soll = grobeRichtung(r.welt.alien.hand, POSTPLAETZE[0]!, 0);
  assert.ok(laerm && [0, 1, 7].includes((laerm.richtung - soll + 8) % 8) && KRACH.wackelt > 0, JSON.stringify(laerm));
  assert.ok(r.sichtFuer(0).ereignisse.every((e) => e.art !== 'post'), 'Wo genau, erfährt es nur, wenn es hinsieht.');
  assert.deepEqual(r.sichtFuer(0).post, { lieferung: 1, seit: r.sichtFuer(1).post.seit, faellt: true });
  takte(r, Math.floor((POSTDAUER - 0.2) * TAKT));
  assert.equal(d.lage, 'fehlt', 'Der letzte fällt noch.');
  takte(r, 0.3 * TAKT);
  assert.deepEqual([d.lage, d.x, d.z], ['steht', POSTPLAETZE[0]!.x, POSTPLAETZE[0]!.z]);
  const f = r.welt.menschen[0]!;
  versetze(f, { x: d.x, y: 0, z: d.z });
  takte(r, MENSCH.untertauchen * TAKT + 1);
  assert.ok(f.verdeckt);
});

test('solange sie fehlen, sind die Briefe nichts: kein Versteck, die Hand greift ins Leere, und auf ihren Platz stellt das Alien nichts', () => {
  const r = gleich(), { welt } = r, f = welt.menschen[0]!, d = welt.dinge[postding(1)]!;
  welt.post.wann = [];
  versetze(f, { x: d.x, y: 0, z: d.z });
  takte(r, 2 * TAKT);
  assert.ok(!f.verdeckt);
  versetze(f, { x: 24, y: 0, z: 12 });
  handUeber(r, d);
  welt.alien.griffPause = 0;
  greife(r, d);
  takte(r, TAKT);
  assert.deepEqual([d.lage, gemeldet(r, 'dingWeg').length, gemeldet(r, 'fehlgriff').length], ['fehlt', 0, 1]);
  const kiste = DINGE.find((x) => x.art === 'karton')!;
  assert.ok(!dingPasst(kiste.nr, d, welt.dinge));
});

test('den Stapel weht das Alien weg wie jeden anderen, und die zweite Lieferung legt sich davor', () => {
  const r = gleich(0, 2), { welt } = r, d = welt.dinge[postding(1)]!;
  bisSieLiegt(r);
  handUeber(r, d);
  welt.alien.griffPause = 0;
  greife(r, d);
  takte(r, 2 * TAKT);
  assert.ok(gemeldet(r, 'dingWeg').some((e) => e.ding === d.nr) && Math.hypot(d.x - POSTPLAETZE[0]!.x, d.z - POSTPLAETZE[0]!.z) > 2);
  bisSieLiegt(r);
  const zwei = welt.dinge[postding(2)]!;
  assert.deepEqual([zwei.lage, zwei.x, zwei.z, welt.post.lieferung, welt.post.wann], ['steht', POSTPLAETZE[1]!.x, POSTPLAETZE[1]!.z, 2, []]);
});

test('das Werkzeug im Umschlag ist keines dazu: Eines, das noch niemand entdeckt hat, zieht um, und alle Menschen wissen es gleich', () => {
  for (let s = 1; s <= 40; s++) {
    const r = gleich(1, 1, s), { werkzeuge } = r.welt, arten = werkzeuge.map((w) => w.art).sort();
    werkzeuge[0]!.gesehen = true;
    werkzeuge[1]!.gesehen = werkzeuge[1]!.da = true;
    const [hier, da] = werkzeuge.map((w) => ({ ...w }));
    bisSieLiegt(r);
    assert.deepEqual([werkzeuge.map((w) => w.art).sort(), werkzeuge[0], werkzeuge[1]], [arten, hier, da], 'Keines fehlt, keines ist doppelt, und was sie kennen, bleibt liegen.');
    const um = werkzeuge.filter((w) => w.x === FUNDPLATZ.x && w.z === FUNDPLATZ.z);
    assert.ok(um.length === 1 && um[0]!.gesehen && !um[0]!.da && um[0]!.y === 0);
    assert.deepEqual(gemeldet(r, 'postfund').map((e) => e.werkzeug), [um[0]!.art]);
    assert.ok(r.welt.durchgaenge[ausgangZu(um[0]!.art)]!.entdeckt);
    assert.ok(r.sichtFuer(1).werkzeuge.some((w) => w.art === um[0]!.art) && r.sichtFuer(0).werkzeuge.every((w) => w.art !== um[0]!.art), 'Das Alien weiß davon nichts.');
    // Wer hinläuft, hat es.
    versetze(r.welt.menschen[0]!, { ...FUNDPLATZ, y: 0 });
    r.schritt();
    assert.ok(um[0]!.da);
  }
});
test('kennen die Menschen schon jedes Werkzeug, sind es nur Briefe', () => {
  const r = gleich(1);
  for (const w of r.welt.werkzeuge) w.gesehen = true;
  const vorher = structuredClone(r.welt.werkzeuge);
  bisSieLiegt(r);
  assert.deepEqual([r.welt.werkzeuge, gemeldet(r, 'postfund').length, r.welt.dinge[postding(1)]!.lage], [vorher, 0, 'steht']);
});

test('parkt auf der Matte der Flitzer, legt sich der Stapel daneben und nicht darauf', () => {
  const r = rundeMitAlien(1), nr = postding(1);
  const fl = r.welt.flitzer = { ...neueLauffigur({ ...POSTPLAETZE[0]!, y: 0 }), lage: 'steht', fahrer: null };
  r.welt.post.wann = [r.welt.zeit + 0.1];
  for (let i = 0; i < 400 && r.welt.dinge[nr]!.lage !== 'steht'; i++) r.schritt();
  const d = r.welt.dinge[nr]!, f = dingFlaeche(nr, d);
  assert.equal(d.lage, 'steht');
  assert.ok(Math.max(Math.abs(fl.x - f.x) - f.b / 2, Math.abs(fl.z - f.z) - f.t / 2) >= FLITZER.radius - 0.05, `${d.x} ${d.z}`);
});
