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
 * ZEITMESSUNGEN LAUFEN ALLEIN: Was in `ALLEIN` steht, faellt aus dem Lauf
 * seines Pakets heraus und startet einzeln, sobald alle Bahnen fertig sind.
 * Mit Nachbarn auf denselben Kernen misst so ein Test die Last statt des
 * Codes (brosiedler/stadtbild.tempo, CI-Lauf 51399720350: 66,6 statt rund
 * 20 ms). Gezaehlt wird er beim Paket mit, und rot macht er den ganzen Lauf
 * rot. Fehlt eine Datei der Liste, bricht der Lauf ab, bevor er etwas testet.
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
import { readFileSync, readdirSync, existsSync, realpathSync } from "node:fs";
import { availableParallelism } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const WURZEL = join(dirname(fileURLToPath(import.meta.url)), "..");
const BAU_VORAB = /^\s*npm run build\s*&&\s*/;

/**
 * Die laengsten zuerst — sonst startet eines von ihnen als letztes und alle
 * warten darauf, waehrend die andere Bahn leer steht. Gemessen am CI-Lauf vom
 * 02.01.2027: Client 2324 s, Schuhkarton-Kern 1400 s, Server 610 s, Filler
 * 102 s. Bis dahin fehlte der Kern hier und lief ganz am Ende; Ende Dezember
 * stand eine Bahn deshalb bis zu sechs Minuten leer. Ein Paket, das hier
 * fehlt, laeuft trotzdem — nur nach diesen.
 */
const ZUERST = ["server", "client", "schuhkarton-kern", "game-filler", "game-tafelrunde", "game-wizard", "game-easypoker"];

/**
 * Dateien, die niemanden neben sich vertragen, weil sie eine Uhr pruefen. Nur
 * fuer Pakete mit vitest; der Pfad gilt ab dem Paketordner. Kein Sammelplatz
 * fuer wackelnde Tests: Jeder Eintrag laeuft nach allem anderen und kostet
 * damit seine volle Dauer.
 */
export const ALLEIN = [{ ordner: "client", datei: "src/minispiele/brosiedler/stadtbild.tempo.test.ts" }];

/**
 * Teilt die Pakete in den grossen Lauf (ohne die Dateien aus `liste`) und die
 * Einzellaeufe danach. Wirft, wenn ein Eintrag ins Leere zeigt: Das Auslassen
 * traefe dann nichts oder der Einzellauf faende nichts, und eine Pruefung
 * waere still weg.
 */
export function aufteilen(pakete, liste = ALLEIN, wurzel = WURZEL) {
  const einzeln = liste.map(({ ordner, datei }) => {
    const paket = pakete.find((p) => p.ordner === ordner);
    if (!paket) throw new Error(`ALLEIN: Paket ${ordner} gibt es nicht oder es hat kein test-Skript.`);
    if (paket.befehl.trim() !== "vitest run") {
      throw new Error(`ALLEIN: ${ordner} testet mit „${paket.befehl}" statt „vitest run" — Auslassen geht so nicht.`);
    }
    if (!existsSync(join(wurzel, "packages", ordner, datei))) {
      throw new Error(`ALLEIN: packages/${ordner}/${datei} fehlt. Umbenannt? Dann den Pfad in werkzeug/tests-parallel.mjs nachziehen.`);
    }
    return { ...paket, befehl: `vitest run ${datei}`, allein: datei };
  });
  const gemeinsam = pakete.map((paket) => {
    const aus = liste.filter((e) => e.ordner === paket.ordner).map((e) => ` --exclude ${e.datei}`);
    return { ...paket, befehl: paket.befehl + aus.join("") };
  });
  return { gemeinsam, einzeln };
}

/** Wie ein Lauf in Protokoll und Zeitenliste heisst. */
const titel = (paket) => (paket.allein ? `${paket.ordner} (allein: ${paket.allein})` : paket.ordner);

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
  const { gemeinsam, einzeln } = aufteilen(pakete);
  const bahnen = bahnenZahl();
  const warteschlange = [...gemeinsam];
  const ergebnisse = [];
  const start = Date.now();

  console.log(`tests-parallel: ${pakete.length} Pakete in ${bahnen} Bahnen, ohne erneutes Bauen.`);

  const testen = async (paket) => {
    console.log(`▶ ${titel(paket)} startet`);
    const ergebnis = await ausfuehren(paket);
    ergebnisse.push({ paket, ...ergebnis });
    // Ein Block je Paket, mit npm-Ueberschrift — siehe Kopf.
    process.stdout.write(`\n> ${paket.name}@${paket.version} test\n> ${paket.befehl}\n\n`);
    process.stdout.write(ergebnis.ausgabe);
    process.stdout.write(
      `\n◀ ${titel(paket)} fertig nach ${ergebnis.sekunden.toFixed(1)} s` +
        (ergebnis.code === 0 ? "" : ` — Exit-Code ${ergebnis.code}`) +
        "\n",
    );
  };
  const bahn = async () => {
    for (let paket = warteschlange.shift(); paket; paket = warteschlange.shift()) await testen(paket);
  };
  await Promise.all(Array.from({ length: Math.min(bahnen, pakete.length) }, bahn));
  // Erst jetzt, und nacheinander: Hier laeuft sonst nichts mehr.
  for (const paket of einzeln) await testen(paket);

  // Zeitenliste am Ende: Damit sieht jeder Lauf selbst, wo die Zeit hingeht,
  // ohne dass jemand das Protokoll von Hand auswertet.
  const gesamt = (Date.now() - start) / 1000;
  console.log(`\n=== Testzeiten je Paket (Wanduhr, ${bahnen} Bahnen, gesamt ${gesamt.toFixed(0)} s) ===`);
  for (const e of [...ergebnisse].sort((a, b) => b.sekunden - a.sekunden)) {
    console.log(`${e.sekunden.toFixed(1).padStart(8)} s  ${titel(e.paket)}${e.code === 0 ? "" : "  ROT"}`);
  }
  const rot = ergebnisse.filter((e) => e.code !== 0);
  if (rot.length > 0) {
    console.log(`\nRot: ${rot.map((e) => titel(e.paket)).join(", ")}`);
    process.exitCode = 1;
  }
}

/*
 * `realpathSync`, weil Node `import.meta.url` aufloest, `argv[1]` aber so laesst,
 * wie es aufgerufen wurde. Liegt ein Verweis im Pfad (macOS: /var zeigt auf
 * /private/var), sind beide als Text verschieden: Der Lauf testete dann nichts
 * und endete trotzdem mit 0.
 */
const aufruf = process.argv[1];
if (aufruf && existsSync(aufruf) && import.meta.url === pathToFileURL(realpathSync(aufruf)).href) {
  await main();
}
