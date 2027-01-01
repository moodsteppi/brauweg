/** Die Inkursion: der Hebel am kleinen Planeten, was er im Haus anrichtet, und das Spiel, mit dem das Alien die Zeit zurückdreht. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { PLANET, STATIONEN, STREICHE, festmacher, istFrei } from '../src/jagd/arena.js';
import { inkursionU } from '../src/jagd/inkursion.js';
import { leseAktion } from '../src/jagd/protokoll.js';
import type { Runde } from '../src/jagd/runde.js';
import { neueAufgabe, spielFertig, spielSchritt, spielZug } from '../src/jagd/spiele/index.js';
import { streicheAus } from '../src/jagd/tun.js';
import type { PlanetAufgabe } from '../src/jagd/typen.js';
import { versetze } from '../src/jagd/welt.js';
import { DT, SPIEL, STOERT, STREICH, VON_ALLEIN } from '../src/jagd/werte.js';
import { raeumeAus, repariere, rundeMitAlien, takte } from './jagd-hilfe.js';
import { bis, spieler, stufe } from './jagd-spiele-hilfe.js';

const Z = SPIEL.planet, warte = (r: Runde, sekunden: number): void => takte(r, Math.round(sekunden / DT));
const neu = (): PlanetAufgabe => neueAufgabe('planet', () => 0.5, 0) as PlanetAufgabe;
const um = (winkel: number): number => Math.atan2(Math.sin(winkel), Math.cos(winkel));

/** Dreht `sekunden` lang mit `tempo` Umdrehungen je Sekunde, 20 Züge je Sekunde; negativ ist gegen den Uhrzeigersinn. */
function drehe(a: PlanetAufgabe, ab: number, sekunden: number, tempo: number): number {
  let t = ab;
  for (let i = 0; i <= Math.round(sekunden * 20); i++) {
    t = ab + i / 20;
    spielSchritt(a, t);
    spielZug(a, { spiel: 'planet', winkel: um(2 * Math.PI * tempo * (t - ab)) }, t);
  }
  return t;
}

test('Nur gegen den Uhrzeigersinn läuft die Zeit zurück; losgelassen oder falsch herum läuft sie wieder vor', () => {
  const a = neu();
  let t = drehe(a, 0.1, 2, -0.6);
  assert.ok(Math.abs(a.weit - 1.2) < 0.1, `${a.weit}`);
  const vorher = a.weit;
  spielSchritt(a, t + 2);
  assert.ok(a.weit < vorher - 0.3 && a.weit > 0, `losgelassen: ${vorher} → ${a.weit}`);
  const b = neu();
  t = drehe(b, 0.1, 2, -0.6);
  const davor = b.weit;
  drehe(b, t + 0.05, 2, 0.6);
  assert.ok(b.weit < davor, `falsch herum: ${davor} → ${b.weit}`);
  spielSchritt(b, t + 60);
  assert.equal(b.weit, 0);
});

test('Bei ruhigem Tempo in 4 bis 7 Sekunden geschafft, und wer rast, ist trotzdem nicht unter 2 Sekunden fertig', () => {
  for (const [tempo, von, bisZu] of [[0.75, 3.5, 4.5], [0.5, 5.5, 6.5]] as const) {
    const a = neu();
    let t = 0;
    for (let i = 0; i < 400 && !spielFertig(a); i++) {
      t = 0.05 * (i + 1);
      spielZug(a, { spiel: 'planet', winkel: um(-2 * Math.PI * tempo * t) }, t);
    }
    assert.ok(spielFertig(a) && t >= von && t <= bisZu, `${tempo}: ${t} s, ${a.weit}`);
  }
  const c = neu();
  let t = 0;
  while (!spielFertig(c) && t < 12) { t += 0.05; spielZug(c, { spiel: 'planet', winkel: um(-2 * Math.PI * 4 * t) }, t); }
  assert.ok(spielFertig(c) && t >= 2, `${t}`);
});

test('Der Hebel steht auf dem Planetentisch, und vor dem Tisch hat die Hand Platz', () => {
  const ort = STREICHE[PLANET]!, fest = festmacher()(rundeMitAlien(1).welt);
  assert.equal(ort.spiel, 'planet');
  assert.ok(istFrei(ort.x, ort.y, ort.z, fest), 'am Hebel steckt man in etwas');
  assert.ok(STATIONEN.planet.z < ort.z);
  assert.ok(!VON_ALLEIN.includes('planet'), 'von allein geht der Planet nie kaputt');
  assert.equal(STOERT.planet, 'langsam');
  assert.deepEqual(leseAktion({ art: 'spiel', nr: 1, zug: { spiel: 'planet', winkel: 1 } }), { art: 'spiel', nr: 1, zug: { spiel: 'planet', winkel: 1 } });
  assert.equal(leseAktion({ art: 'spiel', nr: 1, zug: { spiel: 'planet', winkel: 9 } }), null);
});

test('Hebel ziehen: u läuft vorwärts bis 1, beim Zurückdrehen rückwärts, danach 0; zweimal je Runde', () => {
  const r = rundeMitAlien(2);
  raeumeAus(r);
  r.welt.alien.hand = { x: 12, y: 3, z: 12 };
  r.welt.alien.handZiel = { x: 12, z: 12 };
  const f = r.welt.menschen[0]!, sicht = () => r.sichtFuer(1);
  const ziehe = (): boolean => { versetze(f, STREICHE[PLANET]!); warte(r, 0.2); return r.handeln(f.sitz, { art: 'tun' }); };
  assert.equal(inkursionU(sicht()), 0);
  bis(r, () => streicheAus(sicht())[PLANET]!.bereit);
  assert.ok(ziehe(), 'der Hebel geht nicht');
  let vorher = 0;
  for (let i = 0; i < (STREICH.ablauf[PLANET]!.ende + 0.5) / DT; i++) {
    r.schritt();
    const u = inkursionU(sicht()), ua = inkursionU(r.sichtFuer(0));
    assert.ok(u >= vorher - 1e-9 && u <= 1, `${vorher} → ${u}`);
    assert.ok(Math.abs(u - ua) < 1e-9, 'Mensch und Alien sehen Verschiedenes');
    vorher = u;
  }
  assert.equal(vorher, 1);
  assert.ok(r.welt.pannen.some((p) => p.spiel === 'planet'));
  repariere(r, 'planet');
  bis(r, () => stufe(r) === 'weg');
  const spiele = spieler(r);
  let kleinste = 1;
  bis(r, () => !r.welt.pannen.some((p) => p.spiel === 'planet'), () => { spiele(); kleinste = Math.min(kleinste, inkursionU(sicht())); });
  assert.ok(kleinste < 0.15, `ging nur bis ${kleinste} zurück`);
  warte(r, 0.1);
  assert.equal(inkursionU(sicht()), 0);
  assert.equal(sicht().streiche.filter((s) => s.nr === PLANET).length, 0);
  assert.ok(r.welt.alien.pflicht === null || r.welt.alien.pflicht.fertigUm !== null);
});
