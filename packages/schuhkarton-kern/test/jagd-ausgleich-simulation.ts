/**
 * Misst den Ausgleich der Fangjagd: Bots gegen Bots, je Besetzung. Aufruf nach dem Bauen:
 * `node dist/test/jagd-ausgleich-simulation.js [Runden] [--menschen 1,2,3] [--staerke mittel] [--alien schwer]
 *  [--faeden 6] [--ab 1] [--setze '{"JAGD.geduld":4,"BAUWERK.leiter.bauzeit":5}']`.
 *
 * Ohne `--staerke` nur mittel, denn im Spiel laufen Bots immer auf mittel. `--staerke leicht,mittel,schwer` rechnet alle drei;
 *   der Ausgleich von leicht und schwer ruht, bis es eine Schwierigkeitswahl gibt.
 * `--setze` ändert Zahlen aus werte.ts und bots/werte.ts nur für diesen Lauf: So lassen sich Varianten nebeneinander messen,
 *   ohne den Quelltext anzufassen. `--ab` ist der erste Startwert; wer mit ihm eingestellt hat, prüft mit einem anderen nach.
 * Kein Test: Die Zahlen gehören zum Ausbalancieren.
 */
import { availableParallelism, constants, setPriority } from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { botAlienMit } from '../src/jagd/bots/alien.js';
import { HINAUS } from '../src/jagd/bots/gemeinsam.js';
import { botMenschMit } from '../src/jagd/bots/mensch.js';
import * as BOTWERTE from '../src/jagd/bots/werte.js';
import type { Runde } from '../src/jagd/runde.js';
import type { BauwerkArt, BotKontext, Endgrund, Ereignis, MenschId, Regelteil } from '../src/jagd/typen.js';
import * as WERTE from '../src/jagd/werte.js';
import { runde } from './jagd-hilfe.js';

type Menschenzahl = 1 | 2 | 3;
type Staerke = BOTWERTE.Staerke;
interface Auftrag { menschen: Menschenzahl; staerke: Staerke; alien: Staerke; startwert: number }
interface Befund {
  auftrag: Auftrag;
  sieg: boolean;
  grund: Endgrund;
  dauer: number;
  /** Prozessorzeit dieser Runde in ms, ohne das Warten auf andere Fäden. */
  rechenzeit: number;
  gebaut: BauwerkArt[];
  /** Mindestens einmal benutzt. */
  benutzt: BauwerkArt[];
  abgerissen: number;
  faenge: number;
  griffe: number;
  /** Ausgeholt und danebengegriffen. Nur daran merkt ein Mensch, ob das Alien etwas tut. */
  versuche: number;
  daneben: number;
  /** Sekunden zwischen zwei Anläufen, ohne die Zeit, in der es weg ist. */
  ruhe: number[];
  entwischt: number;
  /** Je Flucht: womit zuletzt aufgestiegen, und ob das Alien dabei weg war. */
  fluchten: { mit: BauwerkArt | null; weg: boolean }[];
  /** Je Befreiung durch andere: War das Alien weg? */
  befreiungen: boolean[];
  rufe: number;
  /** Sekunden ohne das Alien, je Mal. */
  weg: number[];
}

const { DT } = WERTE;
/** So lange unter einem Pappdach, und es hat gedeckt. Kürzer ist nur vorbeigelaufen. */
const GEDECKT = 1;
/** Kürzer soll eine Runde nicht sein, in Sekunden. */
const KURZ = 60;

function spiele(a: Auftrag): Befund {
  const beginn = process.threadCpuUsage();
  const r = runde(a.menschen, a.startwert, true), { welt } = r;
  const innen = r as unknown as { bots: { teil: Regelteil<BotKontext>; k: BotKontext }[]; gemerkt: { ereignis: Ereignis }[] };
  // Die Runde selbst kennt keine Stärke, sie nimmt immer die mittlere.
  for (const b of innen.bots) {
    b.teil = (b.teil.name === 'bot-alien' ? botAlienMit(a.alien) : botMenschMit(a.staerke))();
    b.teil.start(b.k);
  }
  const arten = new Map<number, BauwerkArt>(), benutzt = new Set<BauwerkArt>(), zuletzt = new Map<MenschId, BauwerkArt>(), unterDach = new Map<MenschId, number>();
  const b: Befund = { auftrag: a, sieg: false, grund: 'zeitUm', dauer: 0, rechenzeit: 0, gebaut: [], benutzt: [], abgerissen: 0, faenge: 0, griffe: 0, versuche: 0, daneben: 0, ruhe: [], entwischt: 0, fluchten: [], befreiungen: [], rufe: 0, weg: [] };
  let nr = 0, da = 0, wegSeit: number | null = null;
  const nutze = (id: number | undefined, mensch: MenschId): void => {
    const art = id === undefined ? undefined : arten.get(id);
    if (!art) return;
    benutzt.add(art);
    if ((HINAUS as readonly string[]).includes(art)) zuletzt.set(mensch, art);
  };
  while (!r.vorbei) {
    r.schritt();
    for (const x of welt.bauwerke) arten.set(x.id, x.art);
    const weg = welt.alien.pflicht !== null && welt.alien.pflicht.stufe !== 'ruf';
    if (!weg) da += DT;
    if (weg) wegSeit ??= welt.zeit;
    else if (wegSeit !== null) { b.weg.push(welt.zeit - wegSeit); wegSeit = null; }
    // Leiter, Seil, Rampe und Dach melden nichts, wenn jemand sie benutzt.
    for (const f of welt.menschen) {
      if (f.klettertAn?.startsWith('bauwerk-')) nutze(Number(f.klettertAn.slice(8)), f.id);
      if (f.ort !== 'arena') continue;
      for (const x of welt.bauwerke) {
        const quer = Math.hypot(x.ort.x - f.x, x.ort.z - f.z);
        if (x.art === 'rampe' && f.amBoden && f.y > x.ort.y + 0.5 && f.y < x.ort.y + x.ort.hoehe - 0.1 && quer < 3.5 && schraegUnter(r, f, x.id)) nutze(x.id, f.id);
        if (x.art === 'pappdach' && f.verdeckt && quer < 1 && Math.abs(f.y - x.ort.y) < 0.5) {
          const t = (unterDach.get(f.id) ?? 0) + DT;
          unterDach.set(f.id, t);
          if (t >= GEDECKT) nutze(x.id, f.id);
        }
      }
    }
    for (const { ereignis: e } of innen.gemerkt) {
      if (e.nr <= nr) continue;
      nr = e.nr;
      switch (e.art) {
        case 'bauwerkFertig': b.gebaut.push(e.bauwerk); break;
        case 'bauwerkBenutzt': nutze(e.id, e.mensch); break;
        // Verbraucht meldet das Dach nichts, abgerissen heißt bei ihm: Es hat einen Griff oder Schlag abgehalten.
        case 'bauwerkAbgerissen': b.abgerissen++; if (e.bauwerk === 'pappdach') benutzt.add('pappdach'); break;
        case 'griffAnlauf': b.versuche++; b.ruhe.push(da); da = 0; break;
        case 'fehlgriff': b.daneben++; break;
        case 'gegriffen': b.griffe++; break;
        case 'entwischt': b.entwischt++; break;
        case 'imGlas': b.faenge++; zuletzt.delete(e.mensch); break;
        case 'befreit': if (e.von.length > 0) b.befreiungen.push(weg); break;
        case 'entkommen': b.fluchten.push({ mit: zuletzt.get(e.mensch) ?? null, weg }); break;
        case 'alienRuf': b.rufe++; break;
      }
    }
  }
  if (wegSeit !== null) b.weg.push(welt.zeit - wegSeit);
  b.benutzt = [...benutzt];
  b.sieg = welt.ergebnis!.sieger === 'menschen';
  b.grund = welt.ergebnis!.grund;
  b.dauer = welt.zeit;
  const verbraucht = process.threadCpuUsage(beginn);
  b.rechenzeit = (verbraucht.user + verbraucht.system) / 1000;
  return b;
}

/** Steht die Figur auf dieser Rampe? Gefragt wird die Höhe: Auf der Schräge ist sie zwischen Fuß und Kante. */
function schraegUnter(r: Runde, f: { x: number; y: number; z: number }, id: number): boolean {
  const x = r.welt.bauwerke.find((e) => e.id === id)!, laengs = x.ort.viertel % 2 ? Math.abs(f.x - x.ort.x) : Math.abs(f.z - x.ort.z), quer = x.ort.viertel % 2 ? Math.abs(f.z - x.ort.z) : Math.abs(f.x - x.ort.x);
  return quer < 1 && laengs < 3.2;
}

// ---------------------------------------------------------------- Auswerten

const prozent = (n: number, von: number): string => (von ? `${((100 * n) / von).toFixed(0)}%` : '–').padStart(5);
/** Zwei Standardfehler: So weit kann ein Anteil aus so wenigen Runden danebenliegen. */
const unsicher = (n: number, von: number): string => (von ? `±${(200 * Math.sqrt(((n / von) * (1 - n / von)) / von)).toFixed(0)}` : '');
const mittel = (l: number[]): number => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);

function zeile(name: string, l: Befund[]): void {
  const n = l.length, fluchten = l.flatMap((b) => b.fluchten), frei = l.flatMap((b) => b.befreiungen), weg = l.flatMap((b) => b.weg);
  const summe = (f: (b: Befund) => number): number => l.reduce((s, b) => s + f(b), 0), jeRunde = (f: (b: Befund) => number): string => (summe(f) / n).toFixed(2);
  const gruende = (['entkommen', 'zeitUm', 'alleImGlas', 'zuWenigUebrig'] as const).map((g) => `${g} ${prozent(l.filter((b) => b.grund === g).length, n).trim()}`).join(' · ');
  const wegAnteil = weg.reduce((a, b) => a + b, 0) / summe((b) => b.dauer);
  console.log(`\n${name} (${n} Runden)`);
  console.log(`  Menschen gewinnen ${prozent(l.filter((b) => b.sieg).length, n)} ${unsicher(l.filter((b) => b.sieg).length, n)} · Dauer ${mittel(l.map((b) => b.dauer)).toFixed(0)} s · ${gruende}`);
  const kurz = l.filter((b) => b.dauer < KURZ), kuerzeste = l.reduce((a, b) => (b.dauer < a.dauer ? b : a));
  const kurzNach = [...new Set(kurz.map((b) => b.grund))].map((g) => `, ${g} ${kurz.filter((b) => b.grund === g).length}`).join('');
  console.log(`  unter ${KURZ} s ${prozent(kurz.length, n)} ${unsicher(kurz.length, n)} (${kurz.length} Runden${kurzNach}) · kürzeste ${kuerzeste.dauer.toFixed(0)} s (${kuerzeste.grund}, ${kuerzeste.auftrag.menschen} Menschen, Startwert ${kuerzeste.auftrag.startwert}) · Rechenzeit ${mittel(l.map((b) => b.rechenzeit)).toFixed(0)} ms je Runde`);
  console.log(`  je Runde: Griffe ${jeRunde((b) => b.griffe)} · entwischt ${jeRunde((b) => b.entwischt)} · Fänge ${jeRunde((b) => b.faenge)} · Befreiungen ${jeRunde((b) => b.befreiungen.length)} · gebaut ${jeRunde((b) => b.gebaut.length)} · abgerissen ${jeRunde((b) => b.abgerissen)}`);
  console.log(`  Alien: ${jeRunde((b) => b.versuche)} Anläufe je Runde, ${jeRunde((b) => b.daneben)} daneben, einer alle ${mittel(l.flatMap((b) => b.ruhe)).toFixed(1)} s`);
  console.log(`  weg: ${jeRunde((b) => b.rufe)} Rufe, je Mal ${mittel(weg).toFixed(1)} s, ${prozent(wegAnteil, 1).trim()} der Zeit · Fluchten dabei ${prozent(fluchten.filter((f) => f.weg).length, fluchten.length).trim()} ${unsicher(fluchten.filter((f) => f.weg).length, fluchten.length)} von ${fluchten.length} · Befreiungen dabei ${prozent(frei.filter(Boolean).length, frei.length).trim()} von ${frei.length}`);
  console.log(`  ${'Bauwerk'.padEnd(14)}${WERTE.BAUWERKE.map((a) => a.padStart(12)).join('')}`);
  console.log(`  ${'gebaut in'.padEnd(14)}${WERTE.BAUWERKE.map((a) => prozent(l.filter((b) => b.gebaut.includes(a)).length, n).padStart(12)).join('')}`);
  console.log(`  ${'benutzt in'.padEnd(14)}${WERTE.BAUWERKE.map((a) => prozent(l.filter((b) => b.benutzt.includes(a)).length, n).padStart(12)).join('')}`);
  console.log(`  ${'Fluchten mit'.padEnd(14)}${WERTE.BAUWERKE.map((a) => `${prozent(fluchten.filter((f) => f.mit === a).length, fluchten.length)} ${unsicher(fluchten.filter((f) => f.mit === a).length, fluchten.length)}`.padStart(12)).join('')}`);
}

// ---------------------------------------------------------------- Verteilen

/** Ändert Zahlen für diesen Lauf. Ein Tippfehler soll scheitern und nicht still die alten Zahlen messen. */
function setze(zahlen: Record<string, unknown>): void {
  for (const [pfad, wert] of Object.entries(zahlen)) {
    const teile = pfad.split('.'), letzter = teile.pop()!;
    let ort: unknown = { ...WERTE, ...BOTWERTE };
    for (const t of teile) ort = (ort as Record<string, unknown> | undefined)?.[t];
    if (typeof ort !== 'object' || ort === null || !(letzter in ort)) throw new Error(`${pfad} gibt es nicht.`);
    (ort as Record<string, unknown>)[letzter] = wert;
  }
}

if (!isMainThread) {
  setze((workerData as { zahlen: Record<string, unknown> }).zahlen);
  parentPort!.on('message', (a: Auftrag) => parentPort!.postMessage(spiele(a)));
} else {
  // Hinter allem anderen auf dem Rechner: Die Messung dauert Minuten und zählt Takte, keine Zeit.
  setPriority(constants.priority.PRIORITY_BELOW_NORMAL);
  const wahl = (name: string, sonst: string): string => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? sonst : process.argv[i + 1]!; };
  const anzahl = Number(process.argv[2] ?? 100), ab = Number(wahl('ab', '1')), zahlen = JSON.parse(wahl('setze', '{}')) as Record<string, unknown>;
  const besetzungen = wahl('menschen', '1,2,3').split(',').map((s) => Number(s) as Menschenzahl), staerken = wahl('staerke', 'mittel').split(',') as Staerke[];
  setze(zahlen);
  const auftraege: Auftrag[] = [];
  for (let i = 0; i < anzahl; i++) for (const staerke of staerken) for (const menschen of besetzungen) auftraege.push({ menschen, staerke, alien: wahl('alien', staerke) as Staerke, startwert: ab + i });
  const befunde: Befund[] = [], offen = auftraege.reverse();
  await Promise.all(Array.from({ length: Number(wahl('faeden', String(Math.max(1, availableParallelism() >> 1)))) }, () => new Promise<void>((fertig, fehler) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { zahlen } });
    const naechster = (): void => { const a = offen.pop(); if (a) w.postMessage(a); else void w.terminate().then(() => fertig()); };
    w.on('message', (b: Befund) => { befunde.push(b); naechster(); });
    w.on('error', fehler);
    naechster();
  })));
  if (Object.keys(zahlen).length > 0) console.log(`Mit ${JSON.stringify(zahlen)}`);
  for (const staerke of staerken) for (const menschen of besetzungen) {
    zeile(`${menschen} ${menschen === 1 ? 'Mensch' : 'Menschen'}, ${staerke} gegen ${wahl('alien', staerke)}`, befunde.filter((b) => b.auftrag.staerke === staerke && b.auftrag.menschen === menschen));
  }
  zeile('Alles zusammen', befunde);
}
