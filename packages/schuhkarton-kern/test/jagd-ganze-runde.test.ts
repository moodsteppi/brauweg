/**
 * Ganze Runden aus lauter echten Teilen: nichts ausgetauscht, nichts versetzt, gehandelt wird nur über handeln().
 *
 * Zwei Arten. Mit Bots wird gespielt, wie man es soll: sammeln, bauen, fangen, befreien, hinausklettern. In den wilden drückt jeder
 * Sitz abwechselnd Unsinn und lässt den Bot weiterspielen; das kommt an Stellen, an die kein Bot geht. In beiden gilt nach jedem Takt dasselbe (pruefeTakt).
 * Scheitert etwas, nennt die Meldung Startwert und Takt; damit läuft die Runde genauso noch einmal.
 *
 * Nur einzelne Startwerte: FANGJAGD_AB=61 FANGJAGD_RUNDEN=20 (je Besetzung).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GLASMASS, hoeheAuf, liegtUeber } from '../src/jagd/arena.js';
import { sucheBauplatz } from '../src/jagd/bauen.js';
import { menschSchritt, umfeldFuer, wirdGefuehrt } from '../src/jagd/bewegung.js';
import type { Runde } from '../src/jagd/runde.js';
import { istWeg } from '../src/jagd/sicht.js';
import type { Aktion, BauwerkArt, Ereignis, EreignisInhalt, Flaeche, Mensch, MenschId, Sicht } from '../src/jagd/typen.js';
import { BAUEN, BAUWERK, BAUWERKE, DT, RUNDE, SCHUETTELN, TASCHE, TEIL, istKlein } from '../src/jagd/werte.js';
import { zufallAus } from '../src/zufall.js';
import { E, fehlerhaft, runde } from './jagd-hilfe.js';

const AB = Number(process.env.FANGJAGD_AB ?? 1), JE = Number(process.env.FANGJAGD_RUNDEN ?? 20);
/** Ein Teil, das noch 0 bis 1 läuft, darf durch Rundung minimal darüber liegen. */
const EPS = 1e-6;

// ---------------------------------------------------------------- Was nach jedem Takt gilt

/** Nichts davon gehört zu dem, was in der Arena geschieht; alles andere wäre ein Leck. */
const DARF_WEG: ReadonlySet<EreignisInhalt['art']> = new Set(['alienRuf', 'alienGeht', 'alienKommt', 'alienDa', 'spielZug', 'spielFertig', 'entkommen', 'endspurt', 'ende']);

function pruefeAbwesend(s: Sicht, wo: string): void {
  assert.deepEqual([s.menschen, s.teile, s.baustellen, s.bauwerke, s.zusatz], [[], [], [], [], {}], `${wo}: Das Alien ist weg und sieht etwas`);
  assert.ok(s.glaeser.every((g) => g.insassen.length === 0 && g.fortschritt === 0), `${wo}: Gläser`);
  assert.ok(s.nachschub.klappen.every((k) => k.zustand === 'zu') && s.nachschub.zug.strecke === 0 && s.nachschub.zug.wagen.every((w) => w.teil === null) && !s.nachschub.automat.arbeitet, `${wo}: Nachschub`);
  const { hand, tascheZahl, eigen, traegt, reisst, anlauf } = s.alien;
  assert.deepEqual([hand, tascheZahl, eigen!.tasche, traegt, reisst, anlauf], [{ x: 12, y: 9, z: 14 }, 0, [], null, null, null], `${wo}: Hand und Tasche`);
  for (const e of s.ereignisse) assert.ok(DARF_WEG.has(e.art), `${wo}: erfährt ${e.art}`);
}

function pruefeZahlen(r: Runde, wo: string): void {
  const { welt } = r, { alien, nachschub } = welt;
  const lose = welt.teile.filter((t) => t.art !== 'knopf').length;
  assert.ok(lose <= TEIL.hoechstensLose, `${wo}: ${lose} lose Teile`);
  assert.ok(welt.bauwerke.length + welt.baustellen.length <= BAUEN.hoechstens, `${wo}: ${welt.bauwerke.length} Bauwerke, ${welt.baustellen.length} Baustellen`);
  const anteil = (n: number, was: string): void => assert.ok(n >= 0 && n <= 1 + EPS, `${wo}: ${was} ist ${n}`);
  const menge = (n: number, hoechstens: number, was: string): void => assert.ok(Number.isInteger(n) && n >= 0 && n <= hoechstens, `${wo}: ${was} ist ${n}`);
  for (const f of welt.menschen) {
    menge(f.knoepfe, TEIL.hoechstensKnoepfe, 'Knöpfe');
    menge(f.tasche.length, TEIL.taschenplaetze, 'Tasche');
    assert.ok(f.tasche.every(istKlein), `${wo}: ${f.tasche}`);
    anteil(f.zappeln, 'Zappeln'); anteil(f.fortschritt, 'Aussteigen');
    assert.ok(f.benommen >= 0 && f.kletterPause >= 0, `${wo}: Restzeit unter null`);
  }
  for (const b of welt.baustellen) {
    for (const [teil, n] of Object.entries(b.drin)) menge(n, BAUWERK[b.art].teile[teil as keyof typeof b.drin] ?? 0, `${teil} in ${b.art}`);
    anteil(b.fortschritt, 'Bauen');
  }
  for (const b of welt.bauwerke) { anteil(b.wackelt, 'Wackeln'); assert.ok(b.hub >= 0 && b.hub <= b.ort.hoehe, `${wo}: Hub ${b.hub}`); }
  for (const g of welt.glaeser) anteil(g.fortschritt, 'Glas');
  for (const k of nachschub.klappen) anteil(k.fortschritt, 'Klappe');
  menge(alien.tasche.length, TASCHE.nachfuellen.hoechstens, 'Tasche des Alien');
  assert.ok(alien.griffPause >= 0 && alien.klopfPause >= 0 && alien.schuettelPause >= 0 && alien.schuettelPause <= SCHUETTELN.pause, `${wo}: Pausen`);
  assert.equal(new Set(welt.teile.map((t) => t.id)).size, welt.teile.length, `${wo}: ein Teil doppelt`);
  for (const t of welt.teile) assert.ok(t.y >= -EPS && Number.isFinite(t.x + t.y + t.z), `${wo}: ${t.art} bei ${t.x} ${t.y} ${t.z}`);
}

/** Kommt die Figur aus eigener Kraft weg? Gefragt mit derselben Bewegung wie im Spiel, der Zug steht dabei still. */
function kommtWeg(r: Runde, f: Mensch): boolean {
  const u = umfeldFuer(r.welt, f.id), still = { ...u, schuettelt: false, flaechen: u.flaechen.map((k) => ({ ...k, vx: 0, vz: 0 })) };
  return [0, 1, 2, 3, 4, 5, 6, 7].some((i) => {
    const w = (i * Math.PI) / 4;
    let g = { ...f, benommen: 0, haende: null };
    for (let t = 0; t < 40; t++) {
      g = { ...g, ...menschSchritt(g, E(Math.sin(w), Math.cos(w), t % 10 === 5), still, DT).figur, haende: null };
      if (Math.hypot(g.x - f.x, g.z - f.z) > 0.5 || Math.abs(g.y - f.y) > 0.5) return true;
    }
    return false;
  });
}

function pruefeMenschen(r: Runde, steckt: number[], wo: string): void {
  const flaechen = umfeldFuer(r.welt).flaechen;
  for (const f of r.welt.menschen) {
    if (f.ort === 'frei') continue;
    if (wirdGefuehrt(f)) {
      steckt[f.id] = 0;
      if (f.imGlas !== null) assert.ok(Math.hypot(f.x - r.welt.glaeser[f.imGlas]!.x, f.z - r.welt.glaeser[f.imGlas]!.z) < GLASMASS.radius, `${wo}: Mensch ${f.id} nicht in seinem Glas`);
      continue;
    }
    // Hinaus aus dem Karton oder durch den Boden darf es nie gehen, in etwas hinein nur, bis der nächste Schritt es richtet: Fertig
    // wird ein Bauwerk nach der Bewegung, und der Zug schiebt erst im Takt darauf.
    const fehler = fehlerhaft(f, flaechen);
    if (fehler && !fehler.startsWith('steckt') && !fehler.startsWith('steht auf nichts')) assert.fail(`${wo}: Mensch ${f.id} ${fehler}`);
    steckt[f.id] = fehler ? steckt[f.id]! + 1 : 0;
    assert.ok(steckt[f.id]! <= 4, `${wo}: Mensch ${f.id} seit ${steckt[f.id]} Takten: ${fehler}`);
    if (r.welt.takt % 60 === f.id * 20 && f.klettertAn === null && !f.hochzug) assert.ok(kommtWeg(r, f), `${wo}: Mensch ${f.id} sitzt fest bei ${f.x} ${f.y} ${f.z}`);
  }
}

// ---------------------------------------------------------------- Eine Runde

interface Befund { menschen: number; startwert: number; sieger: string; grund: string; dauer: number; gebaut: BauwerkArt[]; /** Je Flucht: womit er zuletzt aufstieg. */ fluchten: (BauwerkArt | null)[]; weg: number }

function spiele(menschen: 1 | 2 | 3, startwert: number, bots: boolean): Befund {
  const r = runde(menschen, startwert, true), { welt } = r, wild = bots ? null : wilde(r, startwert), steckt = [0, 0, 0];
  const ereignisse = r as unknown as { gemerkt: { ereignis: Ereignis }[] };
  const b: Befund = { menschen, startwert, sieger: '', grund: '', dauer: 0, gebaut: [], fluchten: [], weg: 0 };
  const arten = new Map<number, BauwerkArt>(), zuletzt = new Map<MenschId, BauwerkArt>();
  let nr = 0, alienNr = 0;
  while (!r.vorbei) {
    assert.ok(welt.takt < RUNDE.dauer / DT, `${menschen} Menschen, Startwert ${startwert}: Die Runde endet nicht`);
    wild?.();
    r.schritt();
    const wo = `${menschen} Menschen, Startwert ${startwert}${bots ? '' : ' (wild)'}, Takt ${welt.takt}`;
    pruefeZahlen(r, wo);
    pruefeMenschen(r, steckt, wo);
    if (istWeg(welt) && !r.vorbei) { pruefeAbwesend(r.sichtFuer(welt.alien.sitz, alienNr), wo); b.weg++; }
    alienNr = r.letztesEreignis;
    for (const w of welt.bauwerke) arten.set(w.id, w.art);
    for (const f of welt.menschen) {
      if (f.klettertAn?.startsWith('bauwerk-')) zuletzt.set(f.id, arten.get(Number(f.klettertAn.slice(8)))!);
      // Worauf er steht. Gemeldet wird beim Korb nur, wer ihn losfahren lässt, nicht wer zusteigt.
      const auf = f.ort === 'arena' && f.amBoden && flaeche(f, umfeldFuer(welt).flaechen);
      if (auf && (arten.get(auf) === 'rampe' || arten.get(auf) === 'ballonkorb')) zuletzt.set(f.id, arten.get(auf)!);
    }
    for (const { ereignis: e } of ereignisse.gemerkt) {
      if (e.nr <= nr) continue;
      nr = e.nr;
      if (e.art === 'bauwerkFertig') b.gebaut.push(e.bauwerk);
      else if (e.art === 'bauwerkBenutzt' && arten.get(e.id) !== 'blinklampe') zuletzt.set(e.mensch, arten.get(e.id)!);
      else if (e.art === 'imGlas') zuletzt.delete(e.mensch);
      else if (e.art === 'entkommen') b.fluchten.push(zuletzt.get(e.mensch) ?? null);
    }
  }
  assert.ok(welt.ergebnis, `Startwert ${startwert}: ohne Ergebnis`);
  return { ...b, sieger: welt.ergebnis.sieger!, grund: welt.ergebnis.grund, dauer: welt.zeit };
}

/** Das Bauwerk, auf dem jemand steht. */
const flaeche = (f: Mensch, flaechen: readonly Flaeche[]): number | undefined => flaechen.find((k) => k.bauwerk !== undefined && liegtUeber(k, f.x, f.z) && Math.abs(hoeheAuf(k, f.x, f.z) - f.y) < 0.05)?.bauwerk;

/** Jeder Sitz drückt eine Weile irgendetwas, dann übernimmt wieder der Bot: Allein mit Unsinn käme nie ein Bauwerk zustande. */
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
        a = w < 0.05 ? { art: 'klopfen' } : w < 0.08 ? { art: 'schuetteln' } : w < 0.7 ? { art: 'hand', x: hin.x, z: hin.z, greift: zufall() < 0.8 } : { art: 'hand', x: zufall() * 30 - 3, z: zufall() * 18 - 3, greift: zufall() < 0.5 };
      } else {
        const f = welt.menschen.find((m) => m.sitz === s.nr)!;
        if (w < 0.25) a = { art: 'tun', an: zufall() < 0.7 };
        else if (w < 0.35) a = { art: 'zappeln' };
        else if (w < 0.37) a = { art: 'zeichen', zeichen: 'hilfe' };
        else if (w < 0.39 && welt.nachschub.automat.angebot.length > 0) a = { art: 'kaufen', teil: welt.nachschub.automat.angebot[0]! };
        else if (w < 0.42 && f.ort === 'arena') {
          const bauwerk = BAUWERKE[Math.floor(zufall() * BAUWERKE.length)]!, { ort } = sucheBauplatz(f, bauwerk, welt);
          if (!ort) continue;
          a = { art: 'bauen', bauwerk, ort };
        } else a = { art: 'laufen', x: zahl(), z: zahl(), springen: zufall() < 0.4 };
      }
      r.handeln(s.nr, a);
    }
  };
}

const zeile = (b: Befund): string => `${b.startwert}: ${b.sieger} (${b.grund}, ${b.dauer.toFixed(0)} s)`;

for (const menschen of [1, 2, 3] as const) {
  test(`${JE} Runden mit Bots, ${menschen} gegen das Alien: Jede endet, niemand steckt fest, ein Bauwerk führt hinaus`, (t) => {
    const alle = Array.from({ length: JE }, (_, i) => spiele(menschen, AB + i, true));
    const fluchten = alle.flatMap((b) => b.fluchten);
    t.diagnostic(`Menschen gewinnen ${alle.filter((b) => b.sieger === 'menschen').length} von ${JE}; Fluchten über ${JSON.stringify(Object.fromEntries(BAUWERKE.map((a) => [a, fluchten.filter((f) => f === a).length])))}`);
    for (let i = 0; i < alle.length; i += 5) t.diagnostic(alle.slice(i, i + 5).map(zeile).join(' · '));
    assert.ok(alle.some((b) => b.weg > 0), 'das Alien war nie weg');
    if (JE < 20) return;
    assert.ok(alle.some((b) => b.sieger === 'alien') && alle.some((b) => b.sieger === 'menschen'), 'immer gewinnt dieselbe Seite');
    assert.ok(fluchten.some((f) => f !== null), 'kein Bauwerk führte hinaus');
    // Auf den Sims kommt man ohne Bauwerk nicht.
    assert.ok(fluchten.every((f) => f !== null), 'jemand kam ohne Bauwerk hinaus');
  });
}

test(`${JE} wilde Runden mit einem, zwei und drei Menschen: Auch wer Unsinn drückt, macht nichts kaputt`, (t) => {
  const alle = Array.from({ length: JE }, (_, i) => spiele(((i % 3) + 1) as 1 | 2 | 3, AB + i, false));
  t.diagnostic(`gebaut ${alle.reduce((n, b) => n + b.gebaut.length, 0)}`);
  for (let i = 0; i < alle.length; i += 5) t.diagnostic(alle.slice(i, i + 5).map(zeile).join(' · '));
});
