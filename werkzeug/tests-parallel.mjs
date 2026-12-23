#!/usr/bin/env node
/*
 * Fuehrt die Tests aller Pakete aus, OHNE sie vorher ein zweites Mal zu bauen,
 * und mehrere Pakete gleichzeitig. Gedacht fuer die CI, direkt nach
 * `npm run build`:
 *
 *   npm run build && npm run test:ci
 *
 * WARUM (23.12.2026, Wunsch Niklas: „optimiere den Bau Prozess immer weiter").
 * `npm test` im Wurzelverzeichnis ruft je Paket `npm run build && node --test`
 * und geht die Pakete nacheinander ab. In der CI lief davor schon der
 * Schritt „Bauen" — das zweite Bauen kostete 58 s (Lauf vom 22.12.2026), und
 * waehrend der Server seine 20 Minuten testete, stand der Client daneben und
 * wartete, obwohl beide nichts voneinander wissen.
 *
 * Getestet wird dabei GENAU dasselbe wie mit `npm test`: Der Befehl kommt aus
 * dem `test`-Skript des Pakets, nur das vorangestellte `npm run build && `
 * faellt weg. Steht dort etwas anderes (Client: `vitest run`), laeuft es
 * unveraendert. Ein neues Paket wird also ohne Eintrag hier mitgenommen.
 *
 * Die Ausgabe eines Pakets erscheint am Stueck, sobald es fertig ist, mit
 * derselben Ueberschrift wie bei npm („> @brauweg/<paket>@<version> test").
 * Daran haengt `werkzeug/pruefstand.mjs` seine Zaehlung je Paket — ohne diese
 * Ueberschrift zaehlte es alles beim falschen Paket.
 *
 * NUR NACH EINEM FRISCHEN BUILD: Ohne Bauen laufen die Tests aus dem `dist/`,
 * das gerade da ist. Oertlich nach einem Zweigwechsel ist das ein alter Stand;
 * dort weiter `npm test` (baut selbst). Fehlt `dist/` ganz, meldet `node
 * --test` 0 Tests, und der Pruefstand faerbt das rot.
 *
 * Wie viele Pakete gleichzeitig: `TESTS_BAHNEN`, sonst die Haelfte der Kerne
 * (mindestens 1). Jede Bahn startet selbst wieder mehrere Prozesse (`node
 * --test` je Kern einen, vitest zwei) — auf dem 4-Kern-Rechner der CI sind
 * zwei Bahnen deshalb schon voll. Mehr hiesse, Tests mit echten Fristen gegen
 * die eigene Last antreten zu lassen.
 */

import { spawn } from "node:child_process";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { availableParallelism } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), "..");
const BAU_VORAB = /^\s*npm run build\s*&&\s*/;

/**
 * Die laengsten zuerst — sonst startet der Server als letzter und alle warten
 * auf ihn. Gemessen am CI-Lauf vom 22.12.2026 (Server 1223 s, Client 320 s,
 * Filler 109 s, Tafelrunde 67 s, Zauberer 27 s, Easy-Poker 19 s). Ein Paket,
 * das hier fehlt, laeuft trotzdem — nur nach diesen.
 */
const ZUERST = ["server", "client", "game-filler", "game-tafelrunde", "game-wizard", "game-easypoker"];

/** Der Testbefehl eines Pakets ohne das vorangestellte Bauen. */
export function testBefehl(skript) {
  return skript.replace(BAU_VORAB, "");
}

/** Pakete mit `test`-Skript, in der Reihenfolge, in der sie starten. */
export function paketeLesen(wurzel = WURZEL) {
  const ordner = join(wurzel, "packages");
  const pakete = [];
  for (const name of readdirSync(ordner)) {
    const datei = join(ordner, name, "package.json");
    if (!existsSync(datei)) continue;
    const json = JSON.parse(readFileSync(datei, "utf8"));
    const skript = json.scripts?.test;
    if (!skript) continue;
    pakete.push({ ordner: name, name: json.name, version: json.version, befehl: testBefehl(skript) });
  }
  return reihenfolge(pakete);
}

export function reihenfolge(pakete) {
  const rang = (p) => {
    const i = ZUERST.indexOf(p.ordner);
    return i < 0 ? ZUERST.length : i;
  };
  return [...pakete].sort((a, b) => rang(a) - rang(b) || a.ordner.localeCompare(b.ordner));
}

function bahnenZahl() {
  const gesetzt = Number(process.env.TESTS_BAHNEN);
  if (Number.isInteger(gesetzt) && gesetzt > 0) return gesetzt;
  return Math.max(1, Math.floor(availableParallelism() / 2));
}

/** Startet einen Testbefehl wie npm: im Paketordner, mit den .bin-Ordnern im PATH. */
function ausfuehren(paket) {
  const cwd = join(WURZEL, "packages", paket.ordner);
  // Unter Windows heisst die Variable `Path`; zwei Schreibweisen nebeneinander
  // im Umfeld eines Kindprozesses gewinnt dort eine zufaellige.
  const pfadName = Object.keys(process.env).find((k) => k.toUpperCase() === "PATH") ?? "PATH";
  const pfad = [join(cwd, "node_modules", ".bin"), join(WURZEL, "node_modules", ".bin"), process.env[pfadName] ?? ""];
  return new Promise((fertig) => {
    const beginn = Date.now();
    const teile = [];
    const kind = spawn(paket.befehl, {
      cwd,
      shell: true,
      env: { ...process.env, [pfadName]: pfad.join(delimiter) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    kind.stdout.on("data", (d) => teile.push(d));
    kind.stderr.on("data", (d) => teile.push(d));
    kind.on("error", (fehler) => teile.push(Buffer.from(`\n${fehler.stack ?? fehler}\n`)));
    kind.on("close", (code, signal) => {
      fertig({ code: code ?? (signal ? 1 : 0), sekunden: (Date.now() - beginn) / 1000, ausgabe: Buffer.concat(teile) });
    });
  });
}

async function main() {
  const pakete = paketeLesen();
  const bahnen = bahnenZahl();
  const warteschlange = [...pakete];
  const ergebnisse = [];
  const start = Date.now();

  console.log(`tests-parallel: ${pakete.length} Pakete in ${bahnen} Bahnen, ohne erneutes Bauen.`);

  const bahn = async () => {
    for (let paket = warteschlange.shift(); paket; paket = warteschlange.shift()) {
      console.log(`▶ ${paket.ordner} startet`);
      const ergebnis = await ausfuehren(paket);
      ergebnisse.push({ paket, ...ergebnis });
      // Ein Block je Paket, mit npm-Ueberschrift — siehe Kopf.
      process.stdout.write(`\n> ${paket.name}@${paket.version} test\n> ${paket.befehl}\n\n`);
      process.stdout.write(ergebnis.ausgabe);
      process.stdout.write(
        `\n◀ ${paket.ordner} fertig nach ${ergebnis.sekunden.toFixed(1)} s` +
          (ergebnis.code === 0 ? "" : ` — Exit-Code ${ergebnis.code}`) +
          "\n",
      );
    }
  };
  await Promise.all(Array.from({ length: Math.min(bahnen, pakete.length) }, bahn));

  // Zeitenliste am Ende: Damit sieht jeder Lauf selbst, wo die Zeit hingeht,
  // ohne dass jemand das Protokoll von Hand auswertet.
  const gesamt = (Date.now() - start) / 1000;
  console.log(`\n=== Testzeiten je Paket (Wanduhr, ${bahnen} Bahnen, gesamt ${gesamt.toFixed(0)} s) ===`);
  for (const e of [...ergebnisse].sort((a, b) => b.sekunden - a.sekunden)) {
    console.log(`${e.sekunden.toFixed(1).padStart(8)} s  ${e.paket.ordner}${e.code === 0 ? "" : "  ROT"}`);
  }
  const rot = ergebnisse.filter((e) => e.code !== 0);
  if (rot.length > 0) {
    console.log(`\nRot: ${rot.map((e) => e.paket.ordner).join(", ")}`);
    process.exitCode = 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
