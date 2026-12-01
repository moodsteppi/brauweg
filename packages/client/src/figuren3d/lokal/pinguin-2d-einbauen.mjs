/**
 * 2D-Pinguine einbauen — aus ChatGPT (docs/ASSETS-LOBBY-PINGUIN-2D-CHATGPT.md)
 * oder von Robin (docs/ASSETS-LOBBY-PINGUIN-2D.md).
 *
 *   node src/figuren3d/lokal/pinguin-2d-einbauen.mjs <lieferordner>
 *
 * Erwartet `<figur>/<pose>.png` (PNG mit Alpha, beliebige Größe) und
 * optional `teile/<teil>.png`. ChatGPT trifft keine Maße und keine Fußlinie,
 * darum richtet das Skript jedes Bild selbst aus:
 *
 *   1. Prüfen: Alphakanal da, Ecken leer (kein Schachbrett, kein weißer Grund).
 *   2. Auf die deckenden Pixel zuschneiden.
 *   3. Auf die Normhöhe skalieren (FIGUR_HOEHE) und auf die Leinwand
 *      1200 × 1500 setzen: waagerecht mittig, Füße auf y = 1410 (94 %).
 *   4. Nach WebP (900 px hoch, Qualität 88, Alpha 100) unter
 *      `public/start/gruppe/2d/`, und `PINGUIN_2D` / `TEILE_2D` in
 *      startseite/lobby.ts eintragen.
 *
 * Teile (Kappe, Brille, Münze) werden NICHT neu ausgerichtet — sie muessen
 * schon auf der Leinwand sitzen (Robins Fassung). Bei ChatGPT trägt der
 * Pinguin sie fest im Bild; dann gibt es keinen Ordner `teile/`.
 *
 * Was die Prüfung nicht besteht, wird NICHT eingebaut und am Ende gelistet.
 * Läuft im Client-Ordner; sharp kommt aus ~/bildwerkzeug (CLAUDE.md Regel 4).
 */
import { mkdir, readFile, writeFile, stat } from 'node:fs/promises';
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
const LEINWAND = { breite: 1200, hoehe: 1500 };
const FUSS = 1410;
/** Höhe der Figur (Fuß bis Kappe) auf der Leinwand — wie in der Bestellung (~1250 + Kappe). */
const FIGUR_HOEHE = 1320;
/** Ab welcher Deckkraft ein Pixel zur Figur zählt (ChatGPT lässt gern Halbschatten stehen). */
const DECKEND = 40;

const fehler = [];

async function rohdaten(datei) {
  const { data, info } = await sharp(datei).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, info, alpha: (x, y) => data[(y * info.width + x) * 4 + 3] };
}

/** Grund für die Ablehnung oder null. */
async function pruefe(datei) {
  const meta = await sharp(datei).metadata();
  if (!meta.hasAlpha) return 'kein Alphakanal (Hintergrund nicht transparent)';
  const { info, alpha } = await rohdaten(datei);
  const w = info.width - 1, h = info.height - 1;
  for (const [x, y] of [[1, 1], [w - 1, 1], [1, h - 1], [w - 1, h - 1]]) {
    if (alpha(x, y) > 8) return `Ecke ${x},${y} nicht transparent (Schachbrett oder Grund?)`;
  }
  return null;
}

/** Rahmen der deckenden Pixel. */
async function rahmen(datei) {
  const { info, alpha } = await rohdaten(datei);
  let links = info.width, rechts = -1, oben = info.height, unten = -1;
  for (let y = 0; y < info.height; y++) {
    for (let x = 0; x < info.width; x++) {
      if (alpha(x, y) > DECKEND) {
        if (x < links) links = x;
        if (x > rechts) rechts = x;
        if (y < oben) oben = y;
        if (y > unten) unten = y;
      }
    }
  }
  if (rechts < 0) return null;
  return { left: links, top: oben, width: rechts - links + 1, height: unten - oben + 1 };
}

/**
 * Zuschneiden, skalieren, auf die Leinwand setzen (Füße auf FUSS).
 * Liegt das Bild schon auf der Norm-Leinwand (Robins Lieferung: Kopf über alle
 * Posen deckungsgleich eingepasst), bleibt es unverändert — ein neues
 * Ausrichten nach dem Rahmen würde Posen mit erhobenen Flossen verschieben.
 */
async function ausrichten(datei) {
  const meta = await sharp(datei).metadata();
  if (meta.width === LEINWAND.breite && meta.height === LEINWAND.hoehe) return sharp(datei).png().toBuffer();
  const r = await rahmen(datei);
  if (!r) return null;
  const faktor = FIGUR_HOEHE / r.height;
  let breite = Math.round(r.width * faktor);
  let hoehe = FIGUR_HOEHE;
  // Breite Posen (Flossen ausgestreckt) dürfen die Leinwand nicht sprengen.
  if (breite > LEINWAND.breite - 20) {
    const k = (LEINWAND.breite - 20) / breite;
    breite = Math.round(breite * k);
    hoehe = Math.round(hoehe * k);
  }
  const figur = await sharp(datei).extract(r).resize(breite, hoehe).png().toBuffer();
  return sharp({ create: { width: LEINWAND.breite, height: LEINWAND.hoehe, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: figur, left: Math.round((LEINWAND.breite - breite) / 2), top: FUSS - hoehe }])
    .png()
    .toBuffer();
}

async function wandle(eingabe, nach) {
  await mkdir(join(nach, '..'), { recursive: true });
  await sharp(eingabe).resize({ height: 900 }).webp({ quality: 88, alphaQuality: 100, effort: 6 }).toFile(nach);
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
    const grund = await pruefe(datei);
    if (grund) {
      fehler.push(`${figur}/${pose}: ${grund}`);
      continue;
    }
    const gerichtet = await ausrichten(datei);
    if (!gerichtet) {
      fehler.push(`${figur}/${pose}: Bild ist leer`);
      continue;
    }
    await wandle(gerichtet, join(ZIEL, figur, `${pose}.webp`));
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
  const grund = await pruefe(datei);
  if (grund) {
    fehler.push(`teile/${teil}: ${grund}`);
    continue;
  }
  const meta = await sharp(datei).metadata();
  if (meta.width !== LEINWAND.breite || meta.height !== LEINWAND.hoehe) {
    fehler.push(`teile/${teil}: ${meta.width}×${meta.height} statt 1200×1500 — Teile werden nicht ausgerichtet`);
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
// Ohne Teile-Ebenen trägt der Pinguin seine Teile fest im Bild (ChatGPT-Fassung).
lobby = lobby.replace(/export const TEILE_IM_BILD_2D = (true|false);/, `export const TEILE_IM_BILD_2D = ${teile.length === 0};`);
await writeFile(LOBBY, lobby);

console.log('Eingebaut:', eintrag, '· Teile-Ebenen:', teile.join(', ') || 'keine (Teile im Bild)');
if (fehler.length) {
  console.log('\nNICHT eingebaut / prüfen:');
  for (const f of fehler) console.log(' -', f);
}
