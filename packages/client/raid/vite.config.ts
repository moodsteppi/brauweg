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
 *
 * Seit dem 19.12.2026 baut er zwei Seiten: `index.html` (Raid) und `br.html` (Göttingen Battle Royale, eigener Client in `br/`,
 * Regeln in `packages/royale-kern`). Battle Royale liegt bewusst unter /raid/, weil es dieselben Weltdaten über dieselben relativen
 * Pfade lädt. royale-kern spricht raid-kern als Paket an (`@brauweg/raid-kern/kampf`) — der Alias lenkt das hier auf die Quellen,
 * damit Raid und Battle Royale im Browser dieselben Module teilen und nichts aus einem `dist/` gebündelt wird.
 */
export default defineConfig(({ command }) => ({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/raid/',
  // In der Entwicklung liefert Vite die Weltdaten selbst; im Bau hat sie der Hauptbau schon kopiert.
  publicDir: command === 'serve' ? fileURLToPath(new URL('../public/raid', import.meta.url)) : false,
  resolve: {
    alias: [{ find: /^@brauweg\/raid-kern\/(.*)$/, replacement: fileURLToPath(new URL('../../raid-kern/src/', import.meta.url)) + '$1.ts' }],
  },
  build: {
    outDir: fileURLToPath(new URL('../dist/raid', import.meta.url)),
    emptyOutDir: false,
    target: 'esnext',
    rollupOptions: {
      input: {
        index: fileURLToPath(new URL('./index.html', import.meta.url)),
        br: fileURLToPath(new URL('./br.html', import.meta.url)),
      },
    },
  },
  server: {
    port: 5175,
    fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] },
    proxy: { '/ws': { target: 'ws://localhost:3000', ws: true } },
  },
}));
