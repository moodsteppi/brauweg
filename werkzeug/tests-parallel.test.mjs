/*
 * Prueft, dass tests-parallel.mjs dasselbe testet wie `npm test` — nur ohne
 * das Bauen davor — und dass pruefstand.mjs seine Ausgabe weiter je Paket
 * zaehlt.
 *
 *   npm run test:werkzeug
 */

import { test } from "node:test";
import assert from "node:assert/strict";

import { paketeLesen, reihenfolge, testBefehl } from "./tests-parallel.mjs";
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
