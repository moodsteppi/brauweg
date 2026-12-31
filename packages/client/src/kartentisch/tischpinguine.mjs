#!/usr/bin/env node
/**
 * Tisch-Pinguine: kleine Bildfolgen aus den Lobby-Blättern schneiden.
 *
 *   node packages/client/src/kartentisch/tischpinguine.mjs
 *
 * **Warum nicht die Lobby-Blätter selbst:** Ein Lobby-Blatt ist 4608 × 3072
 * groß (acht Bewegungen in 384er-Zellen). Entpackt sind das 56 MB je Blatt —
 * an einem Viertisch mit vier verschiedenen Skins über 200 MB Grafikspeicher,
 * am Handy neben dem Tisch. Der Kartentisch braucht nur fünf Bewegungen und
 * zeigt die Figur höchstens gut 100 Punkt hoch; 250er-Zellen reichen dafür
 * auch auf einem 3×-Bildschirm.
 *
 * Quelle: `public/start/gruppe/figuren/<figur>.webp` (Raster in
 * `startseite/lobby.ts`). Ziel: `public/kartentisch/pinguine/<figur>.webp`
 * mit dem Raster aus `kartentisch/pinguine.ts`. Wer die Lobby-Figuren neu
 * rendert, lässt dieses Skript danach einmal laufen. `sharp` kommt aus
 * `~/bildwerkzeug` wie bei `wandeln.mjs` (CLAUDE.md, Regel 4).
 */

import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const sharp = require(join(process.env.HOME ?? process.env.USERPROFILE, 'bildwerkzeug/node_modules/sharp'));

const hier = dirname(fileURLToPath(import.meta.url));
const pub = join(hier, '../../public');
// `basis-neu`: der neue Grundpinguin hinter `?pinguin=neu`
// (startseite/pinguin-schalter.ts) — der Tisch folgt derselben Weiche.
// `bro`, `lebkuchen`, `astronaut`, `rennfahrer`, `kuh`, `weihnacht`: die Tripo-Bros (07.12.2026). Mit Namen als
// Argumenten schneidet das Skript nur diese (die alten Blätter bleiben unberührt).
const ALLE = ['basis', 'basis-neu', 'eisvogel', 'robin', 'mia', 'tom', 'lea', 'jonas', 'bro', 'lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'];
const FIGUREN = process.argv.length > 2 ? process.argv.slice(2) : ALLE;

/** Zeile im Lobby-Blatt (Reihenfolge von RASTER in startseite/lobby.ts). */
const LOBBY_ZEILE = { stand: 0, winken: 1, jubeln: 3, lachen: 4, daumen: 6 };
const LOBBY_ZELLE = 384;
/** Muss zu TISCH_RASTER in kartentisch/pinguine.ts passen. */
const TISCH = [
  { name: 'stand', bilder: 6, weite: 1 },
  { name: 'jubeln', bilder: 8, weite: 1.2 },
  { name: 'daumen', bilder: 6, weite: 1 },
  { name: 'winken', bilder: 8, weite: 1 },
  { name: 'lachen', bilder: 8, weite: 1 },
];
const ZELLE = 250;
const SPALTEN = Math.max(...TISCH.map((b) => b.bilder * b.weite));

mkdirSync(join(pub, 'kartentisch/pinguine'), { recursive: true });

for (const figur of FIGUREN) {
  const quelle = sharp(join(pub, `start/gruppe/figuren/${figur}.webp`));
  const teile = [];
  for (const [zeile, b] of TISCH.entries()) {
    const breiteLobby = Math.round(LOBBY_ZELLE * b.bilder * b.weite);
    const streifen = await quelle
      .clone()
      .extract({ left: 0, top: LOBBY_ZEILE[b.name] * LOBBY_ZELLE, width: breiteLobby, height: LOBBY_ZELLE })
      .resize({ width: Math.round(ZELLE * b.bilder * b.weite), height: ZELLE })
      .png()
      .toBuffer();
    teile.push({ input: streifen, left: 0, top: zeile * ZELLE });
  }
  const ziel = join(pub, `kartentisch/pinguine/${figur}.webp`);
  const info = await sharp({
    create: { width: Math.round(SPALTEN * ZELLE), height: TISCH.length * ZELLE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(teile)
    .webp({ quality: 82, alphaQuality: 90 })
    .toFile(ziel);
  console.log(`${figur}: ${info.width}×${info.height}, ${Math.round(info.size / 1024)} kB`);
}
