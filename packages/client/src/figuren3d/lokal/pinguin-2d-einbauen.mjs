/**
 * Robins 2D-Lieferung einbauen (docs/ASSETS-LOBBY-PINGUIN-2D.md).
 *
 *   node src/figuren3d/lokal/pinguin-2d-einbauen.mjs <lieferordner>
 *
 * Erwartet im Lieferordner `basis/<pose>.png`, `teile/<teil>.png`,
 * `<skin>/<pose>.png` (PNG 1200 × 1500 mit Alpha). Prüft jede Datei gegen die
 * Abnahme (Maße, Alpha, leere Ecken, Fußlinie), wandelt nach WebP (900 px
 * hoch, Qualität 88, Alpha 100) unter `public/start/gruppe/2d/` und schreibt
 * die gelieferten Posen und Teile in `PINGUIN_2D` / `TEILE_2D`
 * (startseite/lobby.ts). Was die Prüfung nicht besteht, wird NICHT
 * eingebaut und am Ende aufgelistet.
 *
 * Laeuft im Client-Ordner; sharp kommt aus ~/bildwerkzeug (CLAUDE.md Regel 4).
 */
import { readdir, mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join } from 'node:path';

const require = createRequire(`${homedir()}/bildwerkzeug/package.json`);
const sharp = require('sharp');

const quelle = process.argv[2];
if (!quelle) {
  console.error('Aufruf: node pinguin-2d-einbauen.mjs <lieferordner>');
  process.exit(1);
}
const ZIEL = 'public/start/gruppe/2d';
const LOBBY = 'src/startseite/lobby.ts';
const FIGUREN = ['basis', 'eisvogel', 'robin', 'mia', 'tom', 'lea', 'jonas'];
const POSEN = ['stand', 'winken', 'tanzen', 'jubeln', 'lachen', 'verbeugen', 'daumen', 'schneeball'];
const TEILE = ['kappe', 'brille', 'muenze'];
const FUSS = 1410;

const fehler = [];

/** Abnahme einer Datei; gibt einen Grund zurück oder null. */
async function pruefe(datei, istTeil) {
  const bild = sharp(datei);
  const meta = await bild.metadata();
  if (meta.width !== 1200 || meta.height !== 1500) return `Maße ${meta.width}×${meta.height} statt 1200×1500`;
  if (!meta.hasAlpha) return 'kein Alphakanal';
  const { data, info } = await bild.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alpha = (x, y) => data[(y * info.width + x) * 4 + 3];
  // Ecken leer (Schachbrett / undurchsichtige Ecke, CLAUDE.md).
  for (const [x, y] of [[2, 2], [1197, 2], [2, 1497], [1197, 1497]]) {
    if (alpha(x, y) > 8) return `Ecke ${x},${y} nicht transparent`;
  }
  if (istTeil) return null;
  // Fußlinie: unterste deckende Zeile bei ~1410 (±25 px).
  let unten = -1;
  for (let y = 1499; y >= 0 && unten < 0; y--) {
    for (let x = 0; x < 1200; x += 4) {
      if (alpha(x, y) > 128) {
        unten = y;
        break;
      }
    }
  }
  if (Math.abs(unten - FUSS) > 25) return `Füße bei y=${unten} statt ${FUSS}`;
  return null;
}

async function wandle(von, nach) {
  await mkdir(join(nach, '..'), { recursive: true });
  await sharp(von).resize({ height: 900 }).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(nach);
  const kb = (await stat(nach)).size / 1024;
  if (kb > 120) fehler.push(`${nach}: ${kb.toFixed(0)} kB (Ziel ≤ 120) — eingebaut, aber prüfen`);
}

const posen = {};
for (const figur of FIGUREN) {
  const ordner = join(quelle, figur);
  if (!existsSync(ordner)) continue;
  for (const pose of POSEN) {
    const datei = join(ordner, `${pose}.png`);
    if (!existsSync(datei)) continue;
    const grund = await pruefe(datei, false);
    if (grund) {
      fehler.push(`${figur}/${pose}: ${grund}`);
      continue;
    }
    await wandle(datei, join(ZIEL, figur, `${pose}.webp`));
    (posen[figur] ??= []).push(pose);
  }
  if (posen[figur] && !posen[figur].includes('stand')) {
    fehler.push(`${figur}: ohne stand nicht nutzbar — bleibt 3D`);
    delete posen[figur];
  }
}
const teile = [];
for (const teil of TEILE) {
  const datei = join(quelle, 'teile', `${teil}.png`);
  if (!existsSync(datei)) continue;
  const grund = await pruefe(datei, true);
  if (grund) {
    fehler.push(`teile/${teil}: ${grund}`);
    continue;
  }
  await wandle(datei, join(ZIEL, 'teile', `${teil}.webp`));
  teile.push(teil);
}

let lobby = await readFile(LOBBY, 'utf8');
const eintrag = JSON.stringify(posen).replace(/"/g, "'");
lobby = lobby.replace(
  /export const PINGUIN_2D: Readonly<Partial<Record<Figur, readonly Emote\[\]>>> = [^;]*;/,
  `export const PINGUIN_2D: Readonly<Partial<Record<Figur, readonly Emote[]>>> = ${eintrag};`,
);
lobby = lobby.replace(
  /export const TEILE_2D: readonly Teil\[\] = [^;]*;/,
  `export const TEILE_2D: readonly Teil[] = ${JSON.stringify(teile).replace(/"/g, "'")};`,
);
await writeFile(LOBBY, lobby);

console.log('Eingebaut:', eintrag, 'Teile:', teile.join(', ') || '—');
if (fehler.length) {
  console.log('\nNICHT eingebaut / prüfen:');
  for (const f of fehler) console.log(' -', f);
}
void readdir;
