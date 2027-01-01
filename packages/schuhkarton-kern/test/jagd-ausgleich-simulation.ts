/**
 * Misst den Ausgleich der Fangjagd: Bots gegen Bots, je Besetzung. Aufruf nach dem Bauen:
 * `node dist/test/jagd-ausgleich-simulation.js [Runden] [--menschen 1,2,3,4,4+2,5+2,6+2] [--staerke mittel] [--alien schwer]
 *  [--faeden 6] [--ab 1] [--setze '{"JAGD.geduld":4,"JE_ZAHL.1.riegel":4}']`.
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
import { DURCHGAENGE, imKarton, versteckBei } from '../src/jagd/arena.js';
import { botMenschMit } from '../src/jagd/bots/mensch.js';
import * as BOTWERTE from '../src/jagd/bots/werte.js';
import type { BotKontext, Endgrund, Ereignis, Menschenzahl, MenschId, Regelteil } from '../src/jagd/typen.js';
import { siehtMensch } from '../src/jagd/sicht.js';
import * as WERTE from '../src/jagd/werte.js';
import { BESETZUNGEN, runde } from './jagd-hilfe.js';
import { alsAlien } from '../src/jagd/welt.js';


type Staerke = BOTWERTE.Staerke;
interface Auftrag { menschen: Menschenzahl; aliens: number; staerke: Staerke; alien: Staerke; startwert: number }
interface Befund {
  auftrag: Auftrag;
  sieg: boolean;
  /** Die einen entkommen, die anderen behalten. */
  gleich: boolean;
  grund: Endgrund;
  dauer: number;
  /** Prozessorzeit dieser Runde in ms, ohne das Warten auf andere Fäden. */
  rechenzeit: number;
  /** Wie oft jemand durch diesen Durchgang kam, je Nummer. */
  durch: number[];
  /** Wie viele Ausgänge aufgebrochen wurden, wie viele Riegel dafür und wie viele Züge danebengingen. */
  aufgebrochen: number;
  riegel: number;
  verzogen: number;
  /** Wann der Erste aus dem Schuhkarton war, wann der erste Riegel sprang und wann alle Schlüssel da waren. */
  ausStart: number | null;
  ersterRiegel: number | null;
  schluessel: number | null;
  /** Figuren mal Sekunden frei im Haus; wie viele davon das Alien sie sah und wie viele sie in einem Versteck saßen. */
  frei: number;
  gesehen: number;
  versteckt: number;
  /** Wie viele Dinge es hob oder wegwehte, und wie oft dabei jemand zum Vorschein kam. */
  bewegt: number;
  entdeckt: number;
  faenge: number;
  griffe: number;
  /** Ausgeholt und danebengegriffen. Nur daran merkt ein Mensch, ob das Alien etwas tut. */
  versuche: number;
  daneben: number;
  /** Sekunden zwischen zwei Anläufen, ohne die Zeit, in der es weg ist. */
  ruhe: number[];
  entwischt: number;
  /** Die Kreatur: wie oft befreit, wie oft sprang jemand auf, fiel herunter, kam mit ihr hinaus. */
  ritte: { befreit: number; auf: number; wirft: number; hinaus: number };
  /** Je Flucht: durch welchen Ausgang, und ob das Alien dabei weg war. */
  fluchten: { durch: number; weg: boolean }[];
  /** Je Befreiung durch andere: War das Alien weg? */
  /** So lange saß jemand jeweils im Schuhkarton, vom Anpfiff oder vom Fang an. */
  haft: number[];
  pannen: number;
  schlaege: number;
  /** Wie viele die Faust umwarf, wie viele davon binnen drei Sekunden in der Hand hingen, und was sie zerschlug. */
  geworfen: number;
  danachGepackt: number;
  kaputt: number;
  /** Sekunden ohne das Alien, je Mal. */
  weg: number[];
}

const { DT } = WERTE;
/** Kürzer soll eine Runde nicht sein, in Sekunden. */
const KURZ = 60;

function spiele(a: Auftrag): Befund {
  const beginn = process.threadCpuUsage();
  const r = runde(a.menschen, a.startwert, true, a.aliens), { welt } = r;
  const innen = r as unknown as { bots: { teil: Regelteil<BotKontext>; k: BotKontext }[]; gemerkt: { ereignis: Ereignis }[] };
  // Die Runde selbst kennt keine Stärke, sie nimmt immer die mittlere.
  for (const b of innen.bots) {
    b.teil = (b.teil.name === 'bot-alien' ? botAlienMit(a.alien) : botMenschMit(a.staerke))();
    b.teil.start(b.k);
  }
  const zuletzt = new Map<MenschId, number>(), drin = new Map<MenschId, number>();
  const b: Befund = { auftrag: a, sieg: false, gleich: false, grund: 'zeitUm', dauer: 0, rechenzeit: 0, durch: DURCHGAENGE.map(() => 0), aufgebrochen: 0, riegel: 0, verzogen: 0, ausStart: null, ersterRiegel: null, schluessel: null, frei: 0, gesehen: 0, versteckt: 0, bewegt: 0, entdeckt: 0, faenge: 0, griffe: 0, versuche: 0, daneben: 0, ruhe: [], entwischt: 0, ritte: { befreit: 0, auf: 0, wirft: 0, hinaus: 0 }, fluchten: [], haft: [], pannen: 0, schlaege: 0, geworfen: 0, danachGepackt: 0, kaputt: 0, weg: [] };
  const umgeworfen = new Map<MenschId, number>();
  let nr = 0, da = 0, wegSeit: number | null = null;
  while (!r.vorbei) {
    const unter = welt.menschen.map((f) => (f.ort === 'haus' && !imKarton(f) ? versteckBei(f.x, f.y, f.z, welt.dinge)?.nr ?? null : null));
    r.schritt();
    // Zu zweit: nur, wenn gerade beide weg sind.
    const weg = welt.aliens.every((x) => x.pflicht !== null);
    if (!weg) da += DT;
    if (weg) wegSeit ??= welt.zeit;
    else if (wegSeit !== null) { b.weg.push(welt.zeit - wegSeit); wegSeit = null; }
    for (const f of welt.menschen) if (f.ort === 'haus' && !imKarton(f)) { b.frei += DT; if (welt.aliens.some((x) => alsAlien(welt, x, () => siehtMensch(welt, f)))) b.gesehen += DT; if (f.verdeckt) b.versteckt += DT; if (f.gang === null) b.ausStart ??= welt.zeit; }
    for (const { ereignis: e } of innen.gemerkt) {
      if (e.nr <= nr) continue;
      nr = e.nr;
      switch (e.art) {
        case 'durchgang': b.durch[e.durchgang]!++; zuletzt.set(e.mensch, e.durchgang); if (DURCHGAENGE[e.durchgang]!.karton) b.haft.push(e.um - (drin.get(e.mensch) ?? 0)); break;
        case 'ausgangOffen': b.aufgebrochen++; break;
        case 'schluessel': if (e.fehlen === 0) b.schluessel ??= e.um; break;
        case 'riegel': b.riegel++; b.ersterRiegel ??= e.um; break;
        case 'knackZug': if (!e.gut) b.verzogen++; break;
        case 'dingHoch': case 'dingWeg': b.bewegt++; if (unter.includes(e.ding)) b.entdeckt++; break;
        case 'griffAnlauf': b.versuche++; b.ruhe.push(da); da = 0; break;
        case 'fehlgriff': b.daneben++; break;
        case 'gegriffen': b.griffe++; if (e.um - (umgeworfen.get(e.mensch) ?? -9) < 3) b.danachGepackt++; break;
        case 'entwischt': b.entwischt++; break;
        case 'imKarton': b.faenge++; drin.set(e.mensch, e.um); break;
        case 'entkommen': b.fluchten.push({ durch: e.tor < -1 ? -1 : zuletzt.get(e.mensch)!, weg }); if (e.tor < -1) b.ritte.hinaus++; break;
        case 'befreit': b.ritte.befreit++; break;
        case 'ritt': if (e.was === 'auf') b.ritte.auf++; else if (e.was === 'wirft') b.ritte.wirft++; break;
        case 'panne': b.pannen++; break;
        case 'schlag': b.schlaege++; b.kaputt += e.dinge.length; break;
        case 'geworfen': b.geworfen++; umgeworfen.set(e.mensch, e.um); break;
      }
    }
  }
  if (wegSeit !== null) b.weg.push(welt.zeit - wegSeit);
  b.sieg = welt.ergebnis!.sieger === 'menschen';
  b.gleich = welt.ergebnis!.sieger === 'unentschieden';
  b.grund = welt.ergebnis!.grund;
  b.dauer = welt.zeit;
  const verbraucht = process.threadCpuUsage(beginn);
  b.rechenzeit = (verbraucht.user + verbraucht.system) / 1000;
  return b;
}

// ---------------------------------------------------------------- Auswerten

const prozent = (n: number, von: number): string => (von ? `${((100 * n) / von).toFixed(0)}%` : '–').padStart(5);
/** Zwei Standardfehler: So weit kann ein Anteil aus so wenigen Runden danebenliegen. */
const unsicher = (n: number, von: number): string => (von ? `±${(200 * Math.sqrt(((n / von) * (1 - n / von)) / von)).toFixed(0)}` : '');
const mittel = (l: number[]): number => l.reduce((a, b) => a + b, 0) / Math.max(1, l.length);

function zeile(name: string, l: Befund[]): void {
  const n = l.length, fluchten = l.flatMap((b) => b.fluchten), haft = l.flatMap((b) => b.haft).sort((a, b) => a - b), weg = l.flatMap((b) => b.weg);
  const summe = (f: (b: Befund) => number): number => l.reduce((s, b) => s + f(b), 0), jeRunde = (f: (b: Befund) => number): string => (summe(f) / n).toFixed(2);
  const gruende = (['entkommen', 'zeitUm', 'geteilt', 'dreimalGefangen'] as const).map((g) => `${g} ${prozent(l.filter((b) => b.grund === g).length, n).trim()}`).join(' · ');
  const wegAnteil = weg.reduce((a, b) => a + b, 0) / summe((b) => b.dauer);
  console.log(`\n${name} (${n} Runden)`);
  console.log(`  Menschen gewinnen ${prozent(l.filter((b) => b.sieg).length, n)} ${unsicher(l.filter((b) => b.sieg).length, n)} · unentschieden ${prozent(l.filter((b) => b.gleich).length, n).trim()} · Dauer ${mittel(l.map((b) => b.dauer)).toFixed(0)} s · ${gruende}`);
  const kurz = l.filter((b) => b.dauer < KURZ), kuerzeste = l.reduce((a, b) => (b.dauer < a.dauer ? b : a));
  const kurzNach = [...new Set(kurz.map((b) => b.grund))].map((g) => `, ${g} ${kurz.filter((b) => b.grund === g).length}`).join('');
  console.log(`  unter ${KURZ} s ${prozent(kurz.length, n)} ${unsicher(kurz.length, n)} (${kurz.length} Runden${kurzNach}) · kürzeste ${kuerzeste.dauer.toFixed(0)} s (${kuerzeste.grund}, ${kuerzeste.auftrag.menschen} Menschen, Startwert ${kuerzeste.auftrag.startwert}) · Rechenzeit ${mittel(l.map((b) => b.rechenzeit)).toFixed(0)} ms je Runde`);
  console.log(`  je Runde: Griffe ${jeRunde((b) => b.griffe)} · entwischt ${jeRunde((b) => b.entwischt)} · Fänge ${jeRunde((b) => b.faenge)} · im Schuhkarton ${mittel(haft).toFixed(1)} s (längste ${(haft.at(-1) ?? 0).toFixed(0)} s) · Riegel ${jeRunde((b) => b.riegel)} · Ausgänge aufgebrochen ${jeRunde((b) => b.aufgebrochen)} · Züge daneben ${jeRunde((b) => b.verzogen)}`);
  console.log(`  Alien: ${jeRunde((b) => b.versuche)} Anläufe je Runde, ${jeRunde((b) => b.daneben)} daneben, einer alle ${mittel(l.flatMap((b) => b.ruhe)).toFixed(1)} s, ${jeRunde((b) => b.bewegt)} Dinge bewegt, darunter jemand ${jeRunde((b) => b.entdeckt)}; sieht freie Menschen ${prozent(summe((b) => b.gesehen), summe((b) => b.frei)).trim()} der Zeit, versteckt sind sie ${prozent(summe((b) => b.versteckt), summe((b) => b.frei)).trim()}`);
  console.log(`  Kreatur: ${jeRunde((b) => b.ritte.befreit)} mal befreit, ${jeRunde((b) => b.ritte.auf)} mal geritten, ${jeRunde((b) => b.ritte.wirft)} mal abgeworfen, ${jeRunde((b) => b.ritte.hinaus)} mal hinaus`);
  console.log(`  Faust: ${jeRunde((b) => b.schlaege)} Schläge, ${jeRunde((b) => b.geworfen)} umgeworfen, ${jeRunde((b) => b.danachGepackt)} davon gepackt, ${jeRunde((b) => b.kaputt)} Dinge und Wände kaputt`);
  console.log(`  weg: ${jeRunde((b) => b.pannen)} Pannen, je Mal ${mittel(weg).toFixed(1)} s, ${prozent(wegAnteil, 1).trim()} der Zeit · Fluchten dabei ${prozent(fluchten.filter((f) => f.weg).length, fluchten.length).trim()} ${unsicher(fluchten.filter((f) => f.weg).length, fluchten.length)} von ${fluchten.length}`);
  const erste = l.flatMap((b) => (b.ausStart === null ? [] : [b.ausStart])), breit = (t: string): string => t.padStart(10);
  console.log(`  aus dem Schuhkarton nach ${mittel(erste).toFixed(1)} s, erster Riegel nach ${mittel(l.flatMap((b) => (b.ersterRiegel === null ? [] : [b.ersterRiegel]))).toFixed(0)} s, alle Schlüssel nach ${mittel(l.flatMap((b) => (b.schluessel === null ? [] : [b.schluessel]))).toFixed(0)} s (${prozent(l.filter((b) => b.schluessel !== null).length, n).trim()} der Runden)`);
  console.log(`  ${'Durchgang'.padEnd(14)}${DURCHGAENGE.map((d) => breit(d.art)).join('')}`);
  console.log(`  ${'je Runde'.padEnd(14)}${DURCHGAENGE.map((d) => breit((summe((b) => b.durch[d.nr]!) / n).toFixed(2))).join('')}`);
  console.log(`  ${'Fluchten'.padEnd(14)}${DURCHGAENGE.map((d) => breit(d.hinaus ? prozent(fluchten.filter((f) => f.durch === d.nr).length, fluchten.length).trim() : '')).join('')}`);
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
  const besetzungen = wahl('menschen', BESETZUNGEN.map((b) => b.join('+')).join(',')).split(',').map((s) => s.split('+').map(Number) as [Menschenzahl, number?]).map(([m, a = m > 4 ? 2 : 1]) => [m, a] as const), staerken = wahl('staerke', 'mittel').split(',') as Staerke[];
  setze(zahlen);
  const auftraege: Auftrag[] = [];
  for (let i = 0; i < anzahl; i++) for (const staerke of staerken) for (const [menschen, aliens] of besetzungen) auftraege.push({ menschen, aliens, staerke, alien: wahl('alien', staerke) as Staerke, startwert: ab + i });
  const befunde: Befund[] = [], offen = auftraege.reverse();
  await Promise.all(Array.from({ length: Number(wahl('faeden', String(Math.max(1, availableParallelism() >> 1)))) }, () => new Promise<void>((fertig, fehler) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { zahlen } });
    const naechster = (): void => { const a = offen.pop(); if (a) w.postMessage(a); else void w.terminate().then(() => fertig()); };
    w.on('message', (b: Befund) => { befunde.push(b); naechster(); });
    w.on('error', fehler);
    naechster();
  })));
  if (Object.keys(zahlen).length > 0) console.log(`Mit ${JSON.stringify(zahlen)}`);
  for (const staerke of staerken) for (const [menschen, aliens] of besetzungen) {
    zeile(`${menschen} ${menschen === 1 ? 'Mensch' : 'Menschen'}, ${aliens === 1 ? 'ein Alien' : 'zwei Aliens'}, ${staerke} gegen ${wahl('alien', staerke)}`, befunde.filter((b) => b.auftrag.staerke === staerke && b.auftrag.menschen === menschen && b.auftrag.aliens === aliens));
  }
  zeile('Alles zusammen', befunde);
}
