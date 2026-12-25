/**
 * Ganze Runden aus lauter echten Teilen: nichts ausgetauscht, nichts versetzt, gehandelt wird nur über handeln().
 *
 * Zwei Arten. Mit Bots wird gespielt, wie man es soll: schleichen, drücken, fangen, befreien, entkommen. In den wilden drückt jeder
 * Sitz abwechselnd Unsinn und lässt den Bot weiterspielen; das kommt an Stellen, an die kein Bot geht. In beiden gilt nach jedem Takt dasselbe (pruefeTakt).
 * Scheitert etwas, nennt die Meldung Startwert und Takt; damit läuft die Runde genauso noch einmal.
 *
 * Nur einzelne Startwerte: FANGJAGD_AB=61 FANGJAGD_RUNDEN=20 (je Besetzung).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DURCHGAENGE, GLASMASS, HANDSTART } from '../src/jagd/arena.js';
import { menschSchritt, wirdGefuehrt } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import { istWeg } from '../src/jagd/sicht.js';
import type { Aktion, DurchgangArt, Ereignis, EreignisInhalt, Mensch, MenschId, Sicht } from '../src/jagd/typen.js';
import { DT, DURCHGANG, GLASWERTE, KLOPFEN, RUNDE } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, runde } from './jagd-hilfe.js';

const AB = Number(process.env.FANGJAGD_AB ?? 1), JE = Number(process.env.FANGJAGD_RUNDEN ?? 20);
/** Ein Teil, das noch 0 bis 1 läuft, darf durch Rundung minimal darüber liegen. */
const EPS = 1e-6;

// ---------------------------------------------------------------- Was nach jedem Takt gilt

/** Nichts davon gehört zu dem, was im Haus geschieht; alles andere wäre ein Leck. */
const DARF_WEG: ReadonlySet<EreignisInhalt['art']> = new Set(['alienRuf', 'alienGeht', 'alienKommt', 'alienDa', 'spielZug', 'spielFertig', 'entkommen', 'endspurt', 'ende']);

function pruefeAbwesend(s: Sicht, wo: string): void {
  assert.deepEqual([s.menschen, s.zusatz], [[], {}], `${wo}: Das Alien ist weg und sieht etwas`);
  assert.ok(s.glaeser.every((g) => g.insassen.length === 0 && g.fortschritt === 0), `${wo}: Gläser`);
  assert.ok(s.durchgaenge.every((d) => d.fortschritt === 0 && (!DURCHGAENGE[d.nr]!.hinaus || d.zustand !== 'offen')), `${wo}: Ausgänge`);
  const { hand, traegt, anlauf, klopft } = s.alien;
  assert.deepEqual([hand, traegt, anlauf, klopft], [{ ...HANDSTART }, null, null, null], `${wo}: Hand`);
  for (const e of s.ereignisse) assert.ok(DARF_WEG.has(e.art), `${wo}: erfährt ${e.art}`);
}

function pruefeZahlen(r: Runde, wo: string): void {
  const { alien, menschen, glaeser, durchgaenge } = r.welt;
  const anteil = (n: number, was: string): void => assert.ok(n >= 0 && n <= 1 + EPS, `${wo}: ${was} ist ${n}`);
  for (const f of menschen) {
    anteil(f.zappeln, 'Zappeln');
    assert.ok(f.benommen >= 0, `${wo}: Restzeit unter null`);
    assert.ok(Number.isInteger(f.faenge) && f.faenge >= 0 && f.faenge <= GLASWERTE.leben, `${wo}: ${f.faenge} Fänge`);
  }
  for (const g of glaeser) {
    anteil(g.fortschritt, 'Glas');
    assert.deepEqual(menschen.filter((f) => f.imGlas === g.nr).map((f) => f.id).sort(), [...g.insassen].sort(), `${wo}: Glas ${g.nr}`);
  }
  for (const d of durchgaenge) {
    anteil(d.fortschritt, `Durchgang ${d.nr}`);
    // Wen die Hand eben gepackt oder ein Schlag eben betäubt hat, der drückte in diesem Takt noch.
    for (const f of menschen) assert.equal(d.drueckt.includes(f.id) && !wirdGefuehrt(f) && f.benommen !== KLOPFEN.benommen, f.tutAn?.art === 'ausgang' && f.tutAn.nr === d.nr, `${wo}: Mensch ${f.id} an Durchgang ${d.nr}`);
    if (d.zustand !== 'klemmt') assert.equal(d.drueckt.length, 0);
  }
  for (const hinaus of [false, true]) assert.equal(durchgaenge.filter((d) => DURCHGAENGE[d.nr]!.hinaus === hinaus && d.zustand !== 'zu').length, hinaus ? DURCHGANG.offenHaus : DURCHGANG.offenStart);
  assert.ok(alien.griffPause >= 0 && alien.klopfPause >= 0 && alien.klopfPause <= KLOPFEN.anfangs, `${wo}: Pausen`);
}

/** Kommt die Figur aus eigener Kraft weg? Gefragt mit derselben Bewegung wie im Spiel. */
const kommtWeg = (f: Mensch): boolean => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => {
  const w = (i * Math.PI) / 4;
  let g = { ...f, benommen: 0 };
  for (let t = 0; t < 40; t++) {
    g = { ...g, ...menschSchritt(g, E(Math.sin(w), Math.cos(w), t % 10 === 5), DT).figur };
    if (Math.hypot(g.x - f.x, g.z - f.z) > 0.5 || Math.abs(g.y - f.y) > 0.5) return true;
  }
  return false;
});

function pruefeMenschen(r: Runde, wo: string): void {
  for (const f of r.welt.menschen) {
    if (f.ort === 'frei') continue;
    if (wirdGefuehrt(f)) {
      if (f.imGlas !== null) assert.ok(Math.hypot(f.x - r.welt.glaeser[f.imGlas]!.x, f.z - r.welt.glaeser[f.imGlas]!.z) < GLASMASS.radius, `${wo}: Mensch ${f.id} nicht in seinem Glas`);
      continue;
    }
    // Hinaus aus dem Haus geht es nur durch einen Durchgang, in eine Wand oder unter den Boden nie.
    const fehler = fehlerhaft(f);
    assert.equal(fehler, null, `${wo}: Mensch ${f.id} ${fehler}`);
    if (r.welt.takt % 60 === f.id * 20 && !f.gang && !f.hochzug) assert.ok(kommtWeg(f), `${wo}: Mensch ${f.id} sitzt fest bei ${f.x} ${f.y} ${f.z}`);
  }
}

// ---------------------------------------------------------------- Eine Runde

interface Befund { menschen: number; startwert: number; sieger: string; grund: string; dauer: number; /** Je Flucht der Ausgang, je Mensch der erste Weg aus dem Startraum. */ fluchten: DurchgangArt[]; hinaus: DurchgangArt[]; weg: number }

function spiele(menschen: 1 | 2 | 3, startwert: number, bots: boolean): Befund {
  const r = runde(menschen, startwert, true), { welt } = r, wild = bots ? null : wilde(r, startwert);
  const ereignisse = r as unknown as { gemerkt: { ereignis: Ereignis }[] };
  const b: Befund = { menschen, startwert, sieger: '', grund: '', dauer: 0, fluchten: [], hinaus: [], weg: 0 };
  const zuletzt = new Map<MenschId, DurchgangArt>(), raus = new Set<MenschId>();
  let nr = 0, alienNr = 0;
  while (!r.vorbei) {
    // Wer gerade durch einen Ausgang klettert, während die Zeit abläuft, darf noch fertig werden.
    assert.ok(welt.takt < (RUNDE.dauer + DURCHGANG.dauer.luke + 1) / DT, `${menschen} Menschen, Startwert ${startwert}: Die Runde endet nicht`);
    wild?.();
    r.schritt();
    const wo = `${menschen} Menschen, Startwert ${startwert}${bots ? '' : ' (wild)'}, Takt ${welt.takt}`;
    pruefeZahlen(r, wo);
    pruefeMenschen(r, wo);
    if (istWeg(welt) && !r.vorbei) { pruefeAbwesend(r.sichtFuer(welt.alien.sitz, alienNr), wo); b.weg++; }
    alienNr = r.letztesEreignis;
    for (const { ereignis: e } of ereignisse.gemerkt) {
      if (e.nr <= nr) continue;
      nr = e.nr;
      if (e.art === 'durchgang') {
        const { art, hinaus } = DURCHGAENGE[e.durchgang]!;
        zuletzt.set(e.mensch, art);
        if (!hinaus && !raus.has(e.mensch)) { raus.add(e.mensch); b.hinaus.push(art); }
      } else if (e.art === 'entkommen') b.fluchten.push(zuletzt.get(e.mensch)!);
    }
  }
  assert.ok(welt.ergebnis, `Startwert ${startwert}: ohne Ergebnis`);
  assert.equal(welt.ergebnis.sieger === 'menschen', welt.menschen.every((f) => f.ort === 'frei'), 'Die Menschen gewinnen genau dann, wenn alle draußen sind');
  return { ...b, sieger: welt.ergebnis.sieger!, grund: welt.ergebnis.grund, dauer: welt.zeit };
}

/** Jeder Sitz drückt eine Weile irgendetwas, dann übernimmt wieder der Bot: Allein mit Unsinn käme nie jemand hinaus. */
function wilde(r: Runde, startwert: number): () => void {
  const zufall = zufallAus(startwert * 7919), zahl = (): number => zufall() * 2 - 1, { welt } = r;
  return () => {
    for (const s of r.sitze) {
      if (zufall() < 0.005) r.setzeBot(s.nr, !s.bot);
      if (s.bot || zufall() < 0.85) continue;
      const w = zufall();
      let a: Aktion;
      if (s.rolle === 'alien') {
        // Meist dorthin, wo jemand ist, und dann eine Weile gehalten: Ins Leere gegriffen wird auch so genug.
        const ziel = welt.menschen[Math.floor(zufall() * welt.menschen.length)]!, glas = welt.glaeser[Math.floor(zufall() * 2)]!, hin = welt.alien.traegt ? glas : ziel;
        a = w < 0.05 ? { art: 'klopfen' } : w < 0.7 ? { art: 'hand', x: hin.x, z: hin.z, greift: zufall() < 0.8 } : { art: 'hand', x: zufall() * 40 - 5, z: zufall() * 28 - 5, greift: zufall() < 0.5 };
      } else {
        a = w < 0.25 ? { art: 'tun' } : w < 0.35 ? { art: 'zappeln' } : { art: 'laufen', x: zahl(), z: zahl(), springen: zufall() < 0.4 };
      }
      r.handeln(s.nr, a);
    }
  };
}

const zeile = (b: Befund): string => `${b.startwert}: ${b.sieger} (${b.grund}, ${b.dauer.toFixed(0)} s)`;

const zaehle = (l: DurchgangArt[], hinaus: boolean): Record<string, number> => Object.fromEntries(DURCHGAENGE.filter((d) => d.hinaus === hinaus).map((d) => [d.art, l.filter((a) => a === d.art).length]));

for (const menschen of [1, 2, 3] as const) {
  test(`${JE} Runden mit Bots, ${menschen} gegen das Alien: Jede endet, niemand steckt fest, beide Seiten gewinnen`, (t) => {
    const alle = Array.from({ length: JE }, (_, i) => spiele(menschen, AB + i, true));
    const wege = zaehle(alle.flatMap((b) => b.hinaus), false), fluchten = zaehle(alle.flatMap((b) => b.fluchten), true);
    t.diagnostic(`Menschen gewinnen ${alle.filter((b) => b.sieger === 'menschen').length} von ${JE}; aus dem Startraum ${JSON.stringify(wege)}, aus dem Haus ${JSON.stringify(fluchten)}`);
    for (let i = 0; i < alle.length; i += 5) t.diagnostic(alle.slice(i, i + 5).map(zeile).join(' · '));
    assert.ok(alle.some((b) => b.weg > 0), 'das Alien war nie weg');
    if (JE < 20) return;
    assert.ok(alle.some((b) => b.sieger === 'alien') && alle.some((b) => b.sieger === 'menschen'), 'immer gewinnt dieselbe Seite');
    // Der Kriechgang ist der längste Weg; ihn nimmt nicht in jeder Besetzung jemand.
    assert.ok(wege.spalt! > 0 && wege.loch! > 0, `alle gehen denselben Weg aus dem Startraum: ${JSON.stringify(wege)}`);
    assert.ok(Object.values(fluchten).filter((n) => n > 0).length >= 2, `alle fliehen durch denselben Ausgang: ${JSON.stringify(fluchten)}`);
  });
}

test(`${JE} wilde Runden mit einem, zwei und drei Menschen: Auch wer Unsinn drückt, macht nichts kaputt`, (t) => {
  const alle = Array.from({ length: JE }, (_, i) => spiele(((i % 3) + 1) as 1 | 2 | 3, AB + i, false));
  t.diagnostic(`entkommen ${alle.reduce((n, b) => n + b.fluchten.length, 0)}`);
  for (let i = 0; i < alle.length; i += 5) t.diagnostic(alle.slice(i, i + 5).map(zeile).join(' · '));
});
