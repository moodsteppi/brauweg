/**
 * Filler: Suchbot (suchbot.ts) gegen Grundbot (bot.ts), je Spielart auf
 * denselben Saaten.
 *
 *     npm run build --workspace @brauweg/game-filler
 *     node packages/game-filler/werkzeug/suchbot-duell.mjs [--nebel 100] [--klar 100] [--build 100] [--extreme 100] [--viert 100] [--start 0] [--faeden 15] [--knoten 6000] [--art gierig]
 *
 * Zu zweit spielt jede Saat zweimal, der Suchbot einmal auf Sitz 0 und
 * einmal auf Sitz 1 — so hebt sich der Anzugsvorteil heraus, und 50 % hiesse
 * "gleich stark". Zu viert (`--viert`, Extreme mit neun Farben) sitzt EIN
 * Suchbot gegen drei Grundbots, reihum auf jedem der vier Sitze: Gleich
 * stark hiesse 25 % Siege.
 *
 * Gespielt wird ueber den ADAPTER (createParty, viewFor, act) — wie am
 * Tisch. Nur der Zug kommt je Sitz vom einen oder vom anderen Bot. Die
 * Rechenzeit je Suchbot-Aufruf wird mitgemessen (Schnitt, 95 %, Hoechstwert —
 * der Hoechstwert enthaelt das Aufwaermen der JIT im ersten Zug je Faden);
 * sie ist am Rechner gemessen, ein Handy braucht grob das Drei- bis
 * Fuenffache.
 *
 * `--art` legt alle Suchbots auf eine Persoenlichkeit fest; ohne zieht sie
 * jede Partie aus der Saat, wie am Tisch, und die Tabelle unten schluesselt
 * die Siege danach auf.
 *
 * Der p-Wert ist der exakte zweiseitige Vorzeichentest (zu zweit, Siege neu
 * gegen alt, Remis fallen heraus) bzw. der Binomialtest gegen 25 % (zu viert).
 */

import { dirname, resolve } from 'node:path';
import os from 'node:os';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

const hier = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const schalter = (name, vorgabe) => {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return vorgabe;
  return typeof vorgabe === 'number' ? Number(argv[i + 1]) : argv[i + 1];
};

/** Dieselbe Saatfolge wie simulation.mjs und bot-duell.mjs. */
function saatHex(i) {
  let a = (0x9e3779b9 ^ Math.imul(i + 1, 0x85ebca6b)) >>> 0;
  const wort = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0).toString(16).padStart(8, '0');
  };
  return wort() + wort() + wort() + wort();
}

/** Exakter Binomialtest, zweiseitig: k Erfolge aus n bei Wahrscheinlichkeit q. */
function binomP(k, n, q) {
  if (n === 0) return 1;
  const logC = [0];
  for (let i = 1; i <= n; i++) logC[i] = logC[i - 1] + Math.log(n - i + 1) - Math.log(i);
  const pr = (i) => Math.exp(logC[i] + i * Math.log(q) + (n - i) * Math.log(1 - q));
  const beob = pr(k);
  let summe = 0;
  for (let i = 0; i <= n; i++) if (pr(i) <= beob * (1 + 1e-9)) summe += pr(i);
  return Math.min(1, summe);
}

if (isMainThread) {
  const anzahl = {
    nebel: schalter('nebel', 100),
    klar: schalter('klar', 100),
    build: schalter('build', 100),
    extreme: schalter('extreme', 100),
    viert: schalter('viert', 50),
  };
  const start = schalter('start', 0);
  const faeden = schalter('faeden', Math.max(1, os.cpus().length - 1));
  const knoten = schalter('knoten', 0);
  const art = schalter('art', '');
  const auftraege = [];
  for (const [modus, n] of Object.entries(anzahl)) {
    for (let i = start; i < start + n; i++) auftraege.push({ modus, i });
  }
  const ergebnisse = [];
  let naechster = 0;
  const dist = resolve(hier, '..', 'dist', 'src');
  await Promise.all(
    Array.from({ length: faeden }, () =>
      new Promise((fertig, fehler) => {
        const w = new Worker(fileURLToPath(import.meta.url), { workerData: { dist, knoten, art } });
        const gib = () => {
          if (naechster >= auftraege.length) return void w.postMessage(null);
          w.postMessage(auftraege[naechster++]);
        };
        w.on('message', (m) => {
          if (m !== 'bereit') ergebnisse.push(m);
          gib();
        });
        w.on('error', fehler);
        w.on('exit', fertig);
      }),
    ),
  );

  console.log(`Saaten ${start} bis ${start + Math.max(...Object.values(anzahl)) - 1}${knoten ? `, Knoten ${knoten}` : ''}${art ? `, nur ${art}` : ''}\n`);
  console.log('| Spielart | Partien | Siege Suchbot | Siege Grundbot | remis | p | Punkte Such/Grund | Mauern je Partie Such/Grund | ms je Zug (Schnitt / 95 % / max) |');
  console.log('|---|---|---|---|---|---|---|---|---|');
  const prozent = (x, n) => `${((100 * x) / n).toFixed(1)} %`;
  for (const modus of Object.keys(anzahl)) {
    const ps = ergebnisse.filter((r) => r.modus === modus).flatMap((r) => r.partien);
    if (ps.length === 0) continue;
    const n = ps.length;
    const neu = ps.filter((p) => p.ergebnis === 'neu').length;
    const alt = ps.filter((p) => p.ergebnis === 'alt').length;
    const remis = n - neu - alt;
    const viert = modus === 'viert';
    const p = viert ? binomP(neu, n, 0.25) : binomP(neu, neu + alt, 0.5);
    const schnitt = (f) => (ps.reduce((a, x) => a + f(x), 0) / n).toFixed(1);
    const zeiten = ps.flatMap((x) => x.zeiten).sort((a, b) => a - b);
    const ms = zeiten.reduce((a, x) => a + x, 0) / Math.max(1, zeiten.length);
    const p95 = zeiten[Math.floor(zeiten.length * 0.95)] ?? 0;
    const msMax = zeiten[zeiten.length - 1] ?? 0;
    const name = viert ? 'extreme zu viert (1 gegen 3)' : modus;
    console.log(
      `| ${name} | ${n} | ${prozent(neu, n)} | ${viert ? `${prozent(alt, n)} (alle drei)` : prozent(alt, n)} | ${prozent(remis, n)} | ${p < 0.001 ? '< 0,001' : p.toFixed(3)} | ${schnitt((x) => x.punkteNeu)} / ${schnitt((x) => x.punkteAlt)} | ${schnitt((x) => x.mauernNeu)} / ${schnitt((x) => x.mauernAlt)} | ${ms.toFixed(1)} / ${p95.toFixed(0)} / ${msMax.toFixed(0)} |`,
    );
  }

  console.log('\nSiege des Suchbots je Persoenlichkeit (alle Spielarten zu zweit; zu viert getrennt):\n');
  console.log('| Persoenlichkeit | Partien zu zweit | Siege | Partien zu viert | Siege |');
  console.log('|---|---|---|---|---|');
  const alle = ergebnisse.flatMap((r) => r.partien.map((p) => ({ ...p, modus: r.modus })));
  for (const pers of [...new Set(alle.map((p) => p.art))].sort()) {
    const zwei = alle.filter((p) => p.art === pers && p.modus !== 'viert');
    const vier = alle.filter((p) => p.art === pers && p.modus === 'viert');
    const q = (xs) => (xs.length === 0 ? '–' : prozent(xs.filter((p) => p.ergebnis === 'neu').length, xs.length));
    console.log(`| ${pers} | ${zwei.length} | ${q(zwei)} | ${vier.length} | ${q(vier)} |`);
  }
} else {
  const laden = (datei) => import(pathToFileURL(resolve(workerData.dist, datei)).href);
  const { filler } = await laden('adapter.js');
  const { DEFAULT_REGELN } = await laden('regeln.js');
  const { botZug } = await laden('bot.js');
  const { suchZug, persoenlichkeitVon } = await laden('suchbot.js');
  const optionen = {
    ...(workerData.knoten ? { knoten: workerData.knoten } : {}),
    ...(workerData.art ? { persoenlichkeit: workerData.art } : {}),
  };

  const spiele = (modus, i, neuSitz) => {
    const viert = modus === 'viert';
    const variante = viert ? 'extreme' : modus;
    const sitze = viert ? 4 : 2;
    let p = filler.createParty({
      config: { ...DEFAULT_REGELN, variante },
      seats: sitze,
      rounds: 1,
      seed: i,
      seedHex: saatHex(i),
    });
    const mauern = Array(sitze).fill(0);
    const zeiten = [];
    let art = null;
    let schritte = 0;
    while (!filler.isFinished(p)) {
      if (++schritte > 1500) throw new Error(`${modus}:${i} endet nicht`);
      const s = filler.currentActor(p);
      const sicht = filler.viewFor(p, s);
      let zug;
      if (s === neuSitz) {
        art ??= optionen.persoenlichkeit ?? persoenlichkeitVon(sicht);
        const t0 = performance.now();
        zug = suchZug(sicht, optionen);
        zeiten.push(performance.now() - t0);
      } else {
        zug = botZug(sicht);
      }
      if (zug.typ === 'barriere') mauern[s]++;
      p = filler.act(p, s, zug);
    }
    const stand = filler.standings(p);
    const erste = stand.filter((e) => e.place === 1).map((e) => e.seat);
    const ergebnis = erste.length > 1 ? 'remis' : erste[0] === neuSitz ? 'neu' : 'alt';
    const xp = filler.xpBasis(p);
    const andere = Object.keys(xp).map(Number).filter((s) => s !== neuSitz);
    const schnittAndere = (f) => andere.reduce((a, s) => a + f(s), 0) / andere.length;
    return {
      ergebnis,
      art,
      punkteNeu: xp[neuSitz],
      punkteAlt: schnittAndere((s) => xp[s]),
      mauernNeu: mauern[neuSitz],
      mauernAlt: schnittAndere((s) => mauern[s]),
      zeiten,
    };
  };
  parentPort.on('message', (a) => {
    if (a === null) return void process.exit(0);
    const sitze = a.modus === 'viert' ? [0, 1, 2, 3] : [0, 1];
    parentPort.postMessage({ modus: a.modus, partien: sitze.map((s) => spiele(a.modus, a.i, s)) });
  });
  parentPort.postMessage('bereit');
}
