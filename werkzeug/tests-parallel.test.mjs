/*
 * Prueft, dass tests-parallel.mjs dasselbe testet wie `npm test` — nur ohne
 * das Bauen davor — und dass pruefstand.mjs seine Ausgabe weiter je Paket
 * zaehlt.
 *
 *   npm run test:werkzeug
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { ALLEIN, aufteilen, paketeLesen, reihenfolge, testBefehl } from "./tests-parallel.mjs";
import { auswerten } from "./pruefstand.mjs";

test("nur das vorangestellte Bauen faellt weg, der Rest bleibt wortgleich", () => {
  assert.equal(testBefehl('npm run build && node --test "dist/test/**/*.test.js"'), 'node --test "dist/test/**/*.test.js"');
  assert.equal(
    testBefehl('npm run build && node --test --test-concurrency=1 "dist/test/**/*.test.js"'),
    'node --test --test-concurrency=1 "dist/test/**/*.test.js"',
  );
  assert.equal(testBefehl("vitest run"), "vitest run");
  // Bauen mitten im Befehl ist kein Vorab-Bauen und bleibt stehen.
  assert.equal(testBefehl("node a.js && npm run build && node b.js"), "node a.js && npm run build && node b.js");
});

test("jedes Paket mit test-Skript laeuft mit, kein Befehl baut mehr", () => {
  const pakete = paketeLesen();
  const namen = pakete.map((p) => p.ordner);
  for (const muss of ["server", "client", "game-doppelkopf"]) assert.ok(namen.includes(muss), `${muss} fehlt`);
  // game-api und raid-kern haben kein test-Skript — sie duerfen nicht auftauchen.
  assert.ok(!namen.includes("game-api"));
  for (const p of pakete) assert.doesNotMatch(p.befehl, /^\s*npm run build/, `${p.ordner} baut noch`);
});

test("die langen Pakete starten zuerst, der Rest alphabetisch", () => {
  const p = (ordner) => ({ ordner });
  const sortiert = reihenfolge([p("game-zeta"), p("client"), p("game-alpha"), p("server")]).map((x) => x.ordner);
  assert.deepEqual(sortiert, ["server", "client", "game-alpha", "game-zeta"]);
});

test("die Ausgabe-Bloecke zaehlt pruefstand.mjs je Paket", () => {
  // So schreibt tests-parallel.mjs: Startzeilen dazwischen, dann je Paket ein Block.
  const ausgabe = [
    "tests-parallel: 2 Pakete in 2 Bahnen, ohne erneutes Bauen.",
    "▶ server startet",
    "▶ client startet",
    "",
    "> @brauweg/client@1.0.0 test",
    "> vitest run",
    "",
    " Test Files  3 passed (3)",
    "      Tests  12 passed (12)",
    "◀ client fertig nach 3.0 s",
    "",
    "> @brauweg/server@1.0.0 test",
    '> node --test "dist/test/**/*.test.js"',
    "",
    "# pass 40",
    "# fail 1",
    "◀ server fertig nach 9.0 s — Exit-Code 1",
  ].join("\n");
  const pakete = auswerten(ausgabe);
  assert.equal(pakete.get("client").tests, 12);
  assert.equal(pakete.get("server").tests, 40);
  assert.equal(pakete.get("server").fehler, 1);
});

test("Zeitmessungen: im grossen Lauf ausgelassen, danach genau einmal einzeln", () => {
  const pakete = paketeLesen();
  const { gemeinsam, einzeln } = aufteilen(pakete);
  assert.equal(gemeinsam.length, pakete.length);
  assert.equal(einzeln.length, ALLEIN.length);
  for (const { ordner, datei } of ALLEIN) {
    assert.ok(gemeinsam.find((p) => p.ordner === ordner).befehl.includes(`--exclude ${datei}`));
    assert.equal(einzeln.filter((p) => p.befehl === `vitest run ${datei}`).length, 1);
  }
  // Alle anderen Pakete bleiben unberuehrt.
  assert.equal(gemeinsam.find((p) => p.ordner === "server").befehl, pakete.find((p) => p.ordner === "server").befehl);
});

test("ein Eintrag, der ins Leere zeigt, wirft statt still wegzufallen", () => {
  const pakete = paketeLesen();
  assert.throws(() => aufteilen(pakete, [{ ordner: "client", datei: "src/gibtsnicht.test.ts" }]), /gibtsnicht.*fehlt/);
  assert.throws(() => aufteilen(pakete, [{ ordner: "gibtsnicht", datei: "a.test.ts" }]), /gibtsnicht/);
  // Ohne vitest bliebe --exclude wirkungslos.
  assert.throws(() => aufteilen(pakete, [{ ordner: "server", datei: "package.json" }]), /vitest run/);
});

/*
 * Die ganze Laufhilfe an einem Wegwerf-Repo: Sie sucht die Pakete neben sich,
 * eine Kopie im leeren Ordner findet also nur die beiden hier. Statt vitest
 * steht ein Skript im .bin, das seinen Aufruf meldet.
 */
function probelauf({ mitDatei = true, tempoRot = false } = {}) {
  const wurzel = mkdtempSync(join(tmpdir(), "tests-parallel-"));
  try {
    const lege = (pfad, text, mode) => {
      mkdirSync(dirname(join(wurzel, pfad)), { recursive: true });
      writeFileSync(join(wurzel, pfad), text, { mode });
    };
    const datei = ALLEIN[0].datei;
    lege("packages/client/package.json", JSON.stringify({ name: "@brauweg/client", version: "1.0.0", scripts: { test: "vitest run" } }));
    lege("packages/langsam/package.json", JSON.stringify({ name: "@brauweg/langsam", version: "1.0.0", scripts: { test: "node ende.mjs" } }));
    lege("packages/langsam/ende.mjs", 'setTimeout(() => console.log("# pass 5"), 1000);');
    if (mitDatei) lege(`packages/client/${datei}`, "");
    lege(
      "node_modules/.bin/falsch.mjs",
      `const allein = !process.argv.includes("--exclude");
       const rot = allein && ${tempoRot};
       console.log(" Test Files  " + (allein ? 1 : 3) + " passed");
       console.log("      Tests  " + (rot ? "1 failed" : (allein ? 1 : 12) + " passed"));
       process.exitCode = rot ? 1 : 0;`,
    );
    lege("node_modules/.bin/vitest", '#!/bin/sh\nexec node "$(dirname "$0")/falsch.mjs" "$@"\n', 0o755);
    lege("node_modules/.bin/vitest.cmd", '@node "%~dp0falsch.mjs" %*\r\n');
    mkdirSync(join(wurzel, "werkzeug"));
    const kopie = join(wurzel, "werkzeug", "tests-parallel.mjs");
    copyFileSync(join(dirname(fileURLToPath(import.meta.url)), "tests-parallel.mjs"), kopie);
    const lauf = spawnSync(process.execPath, [kopie], { encoding: "utf8", env: { ...process.env, TESTS_BAHNEN: "2" } });
    return { code: lauf.status, aus: lauf.stdout, fehler: lauf.stderr };
  } finally {
    rmSync(wurzel, { recursive: true, force: true });
  }
}

test("Probelauf: der Einzellauf startet nach allen Bahnen und zaehlt beim Client mit", () => {
  const { code, aus } = probelauf();
  assert.equal(code, 0, aus);
  const start = aus.indexOf("▶ client (allein:");
  assert.ok(start > aus.indexOf("◀ langsam fertig") && aus.includes("◀ langsam fertig"), aus);
  assert.equal(aus.split("▶ client (allein:").length, 2);
  const client = auswerten(aus).get("client");
  assert.deepEqual([client.tests, client.dateien, client.fehler], [13, 4, 0]);
});

test("Probelauf: roter Einzellauf macht alles rot", () => {
  const { code, aus } = probelauf({ tempoRot: true });
  assert.equal(code, 1, aus);
  assert.match(aus, /Rot: client \(allein:/);
  assert.equal(auswerten(aus).get("client").fehler, 1);
});

test("Probelauf: fehlt die Datei, endet der Lauf rot, bevor etwas testet", () => {
  const { code, aus, fehler } = probelauf({ mitDatei: false });
  assert.notEqual(code, 0);
  assert.match(fehler, /stadtbild\.tempo\.test\.ts fehlt/);
  assert.doesNotMatch(aus, /startet/);
});
