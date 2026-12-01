/**
 * Aus einem Lobby-Blatt in 768 (bildfolgen-rendern.mjs --satz lobby --kante 768
 * --ueberabtastung 1.5, danach kanten-betonen.py) die Dateien fuer den Client:
 *
 *   <ziel>/figuren/<name>.webp          das normale Blatt, auf 384 verkleinert
 *   <ziel>/buehne/<name>/<emote>.webp   je Bewegung eine Zeile in 768
 *
 * Warum je Bewegung eine Datei: siehe `buehnenBlattVon` in startseite/lobby.ts
 * (ein ganzes Blatt in 768 waere 9216 x 6144 — zu gross fuer Safari).
 *
 * Qualitaet: Das normale Blatt bleibt bei 70 wie aus dem Renderer (Gruppen,
 * kleine Figuren). Das Buehnenblatt bekommt 86 — es ist genau das Bild, das
 * Robin am iPhone „nicht richtig scharf“ fand (30.11.2026), und wird nur
 * geladen, wenn die Figur gross steht.
 *
 *   node buehnenblatt.mjs <blatt-768.png> <name> <ziel = public/start/gruppe>
 *
 * Laeuft im Arbeitsbaum des Clients (sharp liegt dort in node_modules).
 */
import { mkdir } from 'node:fs/promises';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(join(process.cwd(), 'package.json'));
const sharp = require('sharp');

const [quelle, name, ziel] = process.argv.slice(2);
if (!quelle || !name || !ziel) {
  console.error('Aufruf: node buehnenblatt.mjs <blatt-768.png> <name> <ziel>');
  process.exit(1);
}

// Abschrift von ROH in startseite/lobby.ts (lobby.test.ts haelt die Summen).
const BEWEGUNGEN = [
  ['stand', 6, 1],
  ['winken', 8, 1],
  ['tanzen', 10, 1.2],
  ['jubeln', 8, 1.2],
  ['lachen', 8, 1],
  ['verbeugen', 8, 1],
  ['daumen', 6, 1],
  ['schneeball', 8, 1.2],
];
const KANTE = 768;

const meta = await sharp(quelle).metadata();
if (meta.width !== 12 * KANTE || meta.height !== BEWEGUNGEN.length * KANTE) {
  throw new Error(`Blatt ist ${meta.width}x${meta.height}, erwartet ${12 * KANTE}x${BEWEGUNGEN.length * KANTE}`);
}

const kb = async (datei) => `${((await stat(datei)).size / 1024).toFixed(0)} kB`;

await mkdir(join(ziel, 'figuren'), { recursive: true });
const blatt = join(ziel, 'figuren', `${name}.webp`);
await sharp(quelle)
  .resize(meta.width / 2, meta.height / 2, { kernel: 'lanczos3' })
  .webp({ quality: 70, alphaQuality: 100, effort: 6 })
  .toFile(blatt);
console.log(`${blatt} (${await kb(blatt)})`);

await mkdir(join(ziel, 'buehne', name), { recursive: true });
for (const [i, [emote, bilder, weite]] of BEWEGUNGEN.entries()) {
  const datei = join(ziel, 'buehne', name, `${emote}.webp`);
  await sharp(quelle)
    .extract({ left: 0, top: i * KANTE, width: Math.round(bilder * weite * KANTE), height: KANTE })
    .webp({ quality: 86, alphaQuality: 100, effort: 6 })
    .toFile(datei);
  console.log(`${datei} (${await kb(datei)})`);
}
