import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vite';

/**
 * Göttingen Raid als eigene Seite unter /raid/ — mit eigenem Bau statt als Bildschirm der App.
 *
 * Warum getrennt: Der Raid-Client ist reines three.js ohne React, lädt seine Welt mit Top-Level-await (das
 * Bauziel der App kennt das nicht) und holt alle Daten über relative Pfade (`kacheln/…`, `welt/…`), die unter
 * /raid/ genau auf `public/raid/` zeigen. Als Bildschirm der App hätte jede dieser Annahmen umgebaut werden
 * müssen — und der Abgleich aus der Werkstatt (`nach_broweg.py`) wäre bei jedem Stand neu gebrochen.
 *
 * Der Hauptbau kopiert `public/` (also auch `public/raid/`) nach `dist/`; dieser Bau legt danach nur
 * `index.html` und `assets/` nach `dist/raid/` — deshalb `emptyOutDir: false`, sonst wären die Weltdaten weg.
 */
export default defineConfig(({ command }) => ({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/raid/',
  // In der Entwicklung liefert Vite die Weltdaten selbst; im Bau hat sie der Hauptbau schon kopiert.
  publicDir: command === 'serve' ? fileURLToPath(new URL('../public/raid', import.meta.url)) : false,
  build: {
    outDir: fileURLToPath(new URL('../dist/raid', import.meta.url)),
    emptyOutDir: false,
    target: 'esnext',
  },
  server: {
    port: 5175,
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] },
    proxy: { '/ws': { target: 'ws://localhost:3000', ws: true } },
  },
}));
