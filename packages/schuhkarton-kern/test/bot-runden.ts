/**
 * Viele Runden nur mit Bots, zum Messen: Wer gewinnt, wie lange dauert es, welcher Weg klappt, bleibt ein Bot hängen?
 *
 * Als Programm: node dist/test/bot-runden.js [wie viele = 200] [Menschen: 1, 2, 3 oder „alle“ = alle] [erster Startwert = 1]
 * Rechnet auf mehreren Kernen; 200 Runden dauern etwa eine Minute. Letzte Zeile: die Zahlen als JSON.
 * Ausgang 1, sobald eine Runde abstürzt oder nicht endet. „alle“ wechselt je Runde zwischen einem, zwei und drei Menschen.
 *
 * Hängengeblieben heißt: Ein Mensch-Bot will laufen (Richtung gegeben, darf laufen), kommt aber HAENGT_NACH Sekunden lang
 * nicht vom Fleck. Gezählt wird je Vorfall und mit seiner Dauer; dafür sieht das Skript, anders als die Bots, die Welt.
 *
 * Verharrt heißt: Einer bleibt VERHARRT_NACH Sekunden im Umkreis von UMKREIS Metern, ohne versteckt zu sein, zu graben, zu
 * klettern oder festgehalten zu werden. Das kann Warten sein (Kiste, Schlendern). Steht dabei viel Ziehen in der Zeile
 * (`imGriff`), packt er immer wieder dasselbe Möbel und kommt nicht weiter: Das ist eine Schleife und ein Fehler.
 */
import { availableParallelism } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { darfLaufen } from '../src/bewegung.js';
import type { Aktion, Ergebnis, Fluchtweg, Menschenzahl } from '../src/typen.js';
import { TAKT } from '../src/werte.js';
import { HOECHSTENS } from './ganze-runde.js';
import { runde } from './hilfe.js';

export const HAENGT_NACH = 5;
const FLECK = 0.15;
export const VERHARRT_NACH = 20;
const UMKREIS = 0.5;
/** Ab so vielen Sekunden Ziehen beim Verharren gilt es als Schleife. */
const IM_GRIFF = 3;
const BESCHAEFTIGT = new Set(['graebt', 'klettert', 'gehoben', 'zappelt', 'gefangen', 'versteckt']);

export interface BotBilanz {
  startwert: number; menschen: Menschenzahl; sekunden: number; ergebnis: Ergebnis | null; fehler: string | null; herzen: number;
  /** Je Weg: wie oft jemand hinauskam, wie oft er danach entkam. */
  hinaus: Record<Fluchtweg['art'], number>;
  entkommen: Record<Fluchtweg['art'], number>;
  haenger: { sitz: number; ab: number; dauer: number; x: number; z: number }[];
  verharrt: { sitz: number; ab: number; dauer: number; imGriff: number; x: number; z: number }[];
  ereignisse: Record<string, number>;
  rechenzeit: number;
}

export function spieleBots(startwert: number, menschen: Menschenzahl): BotBilanz {
  const r = runde(menschen, startwert, true), { welt } = r, von = performance.now();
  const b: BotBilanz = {
    startwert, menschen, sekunden: 0, ergebnis: null, fehler: null, herzen: 0, hinaus: { turm: 0, tunnel: 0, paket: 0 },
    entkommen: { turm: 0, tunnel: 0, paket: 0 }, haenger: [], verharrt: [], ereignisse: {}, rechenzeit: 0,
  };
  // Mithören, was die Bots drücken: Nur daran ist zu sehen, ob einer laufen WILL.
  const will = new Map<number, boolean>(), steht = welt.menschen.map((f) => ({ x: f.x, z: f.z, seit: 0, eintrag: null as BotBilanz['haenger'][number] | null }));
  const bleibt = welt.menschen.map((f) => ({ x: f.x, z: f.z, seit: 0, imGriff: 0 }));
  const handeln = r.handeln.bind(r);
  r.handeln = (sitz: number, a: Aktion): boolean => { if (a.art === 'laufen') will.set(sitz, Math.hypot(a.x, a.z) > 0.1); return handeln(sitz, a); };
  const weg = new Map<number, Fluchtweg['art']>();
  let gelesen = 0;
  try {
    while (!r.vorbei) {
      if (welt.zeit > HOECHSTENS) { b.fehler = `läuft nach ${HOECHSTENS} s noch`; break; }
      r.schritt();
      welt.menschen.forEach((f, i) => {
        const s = steht[i]!;
        if (!will.get(f.sitz) || !darfLaufen(f) || Math.hypot(f.x - s.x, f.z - s.z) > FLECK) { Object.assign(s, { x: f.x, z: f.z, seit: welt.zeit, eintrag: null }); return; }
        const dauer = welt.zeit - s.seit;
        if (dauer < HAENGT_NACH) return;
        if (!s.eintrag) b.haenger.push((s.eintrag = { sitz: f.sitz, ab: Math.round(s.seit), dauer, x: f.x, z: f.z }));
        s.eintrag.dauer = dauer;
      });
      welt.menschen.forEach((f, i) => {
        const s = bleibt[i]!, beschaeftigt = f.ort !== 'haus' || BESCHAEFTIGT.has(f.zustand);
        if (!beschaeftigt && !r.vorbei && Math.hypot(f.x - s.x, f.z - s.z) <= UMKREIS) { if (f.zieht !== null) s.imGriff += 1 / TAKT; return; }
        const dauer = welt.zeit - s.seit;
        if (dauer >= VERHARRT_NACH) b.verharrt.push({ sitz: f.sitz, ab: Math.round(s.seit), dauer, imGriff: s.imGriff, x: s.x, z: s.z });
        bleibt[i] = { x: f.x, z: f.z, seit: welt.zeit, imGriff: 0 };
      });
      if (welt.takt % 10 === 0 || r.vorbei) {
        for (const e of r.sichtFuer(1, gelesen).ereignisse) {
          b.ereignisse[e.art] = (b.ereignisse[e.art] ?? 0) + 1;
          if (e.art === 'draussen') { b.hinaus[e.weg]++; weg.set(e.mensch, e.weg); }
          if (e.art === 'entkommen') b.entkommen[weg.get(e.mensch)!]++;
          if (e.art === 'geprueft' && e.gefunden) b.ereignisse.gefunden = (b.ereignisse.gefunden ?? 0) + 1;
        }
        gelesen = r.letztesEreignis;
      }
    }
  } catch (e) { b.fehler = `Takt ${welt.takt}: Absturz ${(e as Error).stack}`; }
  if (!b.fehler && !welt.ergebnis) b.fehler = 'endet ohne Ergebnis';
  return { ...b, sekunden: welt.zeit, ergebnis: welt.ergebnis, herzen: welt.herzen, rechenzeit: performance.now() - von };
}

const summe = (zahlen: readonly number[]): number => zahlen.reduce((a, b) => a + b, 0);
const rund = (v: number, stellen = 1): number => Math.round(v * 10 ** stellen) / 10 ** stellen;
export function auswerten(alle: readonly BotBilanz[]): Record<string, unknown> {
  const siege = (l: readonly BotBilanz[]) => ({ runden: l.length, alien: l.filter((b) => b.ergebnis?.sieger === 'alien').length, menschen: l.filter((b) => b.ergebnis?.sieger === 'menschen').length });
  const wege = (feld: 'hinaus' | 'entkommen') => Object.fromEntries((['turm', 'tunnel', 'paket'] as const).map((w) => [w, summe(alle.map((b) => b[feld][w]))]));
  const zaehle = (schluessel: (b: BotBilanz) => string) => alle.reduce<Record<string, number>>((z, b) => ({ ...z, [schluessel(b)]: (z[schluessel(b)] ?? 0) + 1 }), {});
  const ereignisse: Record<string, number> = {};
  for (const b of alle) for (const [art, n] of Object.entries(b.ereignisse)) ereignisse[art] = (ereignisse[art] ?? 0) + n;
  const zeiten = alle.map((b) => b.sekunden), haenger = alle.flatMap((b) => b.haenger), verharrt = alle.flatMap((b) => b.verharrt);
  return {
    ...siege(alle), fehler: alle.filter((b) => b.fehler).length,
    jeMenschenzahl: Object.fromEntries(([1, 2, 3] as const).map((n) => [n, siege(alle.filter((b) => b.menschen === n))]).filter(([, s]) => (s as { runden: number }).runden)),
    gruende: zaehle((b) => b.fehler ? 'FEHLER' : b.ergebnis!.grund),
    dauer: { mittel: rund(summe(zeiten) / alle.length), kuerzeste: rund(Math.min(...zeiten)), laengste: rund(Math.max(...zeiten)) },
    herzenMittel: rund(summe(alle.map((b) => b.herzen)) / alle.length, 2),
    hinaus: wege('hinaus'), entkommen: wege('entkommen'),
    haenger: { vorfaelle: haenger.length, runden: alle.filter((b) => b.haenger.length).length, laengster: rund(Math.max(0, ...haenger.map((h) => h.dauer))) },
    verharrt: { vorfaelle: verharrt.length, laengster: rund(Math.max(0, ...verharrt.map((h) => h.dauer))), schleifen: verharrt.filter((h) => h.imGriff > IM_GRIFF).length },
    ereignisse, msJeTakt: rund(summe(alle.map((b) => b.rechenzeit)) / (summe(zeiten) * TAKT), 3),
  };
}

type Auftrag = { startwert: number; menschen: Menschenzahl };
if (!isMainThread && workerData?.botRunden) {
  for (const { startwert, menschen } of workerData.botRunden as Auftrag[]) parentPort!.postMessage(spieleBots(startwert, menschen));
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const zahl = Number(process.argv[2] ?? 200), wer = process.argv[3] ?? 'alle', erster = Number(process.argv[4] ?? 1), von = performance.now();
  const auftraege = Array.from({ length: zahl }, (_, i): Auftrag => ({ startwert: erster + i, menschen: (wer === 'alle' ? 1 + (i % 3) : Number(wer)) as Menschenzahl }));
  // Einen Kern frei lassen: Der Rechner tut meist noch etwas anderes.
  const kerne = Math.max(1, Math.min(6, availableParallelism() - 1)), alle: BotBilanz[] = [];
  await Promise.all(Array.from({ length: kerne }, (_, i) => new Promise<void>((fertig, fehler) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { botRunden: auftraege.filter((_, j) => j % kerne === i) } });
    w.on('message', (b: BotBilanz) => alle.push(b));
    w.on('error', fehler);
    w.on('exit', () => fertig());
  })));
  alle.sort((a, b) => a.startwert - b.startwert);
  for (const b of alle) {
    if (b.fehler) console.log(`Startwert ${b.startwert} (${b.menschen} Menschen): ${b.fehler}`);
    for (const h of b.haenger) console.log(`Startwert ${b.startwert} (${b.menschen} Menschen): Sitz ${h.sitz} hing ab ${h.ab} s für ${rund(h.dauer)} s bei (${rund(h.x, 2)}, ${rund(h.z, 2)})`);
  }
  for (const b of alle) for (const h of b.verharrt) {
    if (h.imGriff > IM_GRIFF) console.log(`Startwert ${b.startwert} (${b.menschen} Menschen): Sitz ${h.sitz} zog ab ${h.ab} s ${rund(h.dauer)} s lang auf der Stelle (${rund(h.imGriff)} s im Griff) bei (${rund(h.x, 2)}, ${rund(h.z, 2)})`);
  }
  const zahlen = auswerten(alle);
  if (zahlen.fehler || alle.length < zahl) process.exitCode = 1;
  console.log(JSON.stringify({ ...zahlen, rechenzeit: Math.round((performance.now() - von) / 1000) }));
}
