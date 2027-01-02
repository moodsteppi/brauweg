// Baut die Probeseite einmal als fertige Dateien nach werbung-szenen/stand:
//   node node_modules/vite/bin/vite.js build --config werbung-szenen/bau.mjs   (im Wurzelordner des Repos)
import path from 'node:path'; import { fileURLToPath } from 'node:url';
const O = path.dirname(fileURLToPath(import.meta.url)), R = path.dirname(O), w = R + '/packages/client';
const { loadConfigFromFile } = await import(R + '/node_modules/vite/dist/node/index.js');
export default async (env) => { const c = (await loadConfigFromFile(env, `${w}/vite.config.ts`, w)).config; const pl = (await Promise.all(c.plugins.flat(9))).flat(9).filter((p) => p && !/pwa|workbox|compress|visual/i.test(p.name || ''));
  const klon = { name: 'klon', enforce: 'pre', transform(code, id) { if (/jagd\/skins\.(js|ts)$/.test(id)) return code.replace(/export function verteileSkins\([^{]*\{/, '$& if (globalThis.__klone) { const k = globalThis.__klone === true ? [1, 0, 2, 3, 4, 5, 6, 7] : globalThis.__klone; return wuensche.map((_, i) => k[i] ?? i); }'); if (/proben\/runde\.tsx?$/.test(id)) return `import * as DREI from 'three'; window.THREE = DREI;\n${code}`; } };
  return { ...c, root: w, base: '/', cacheDir: O + '/zwischen', plugins: [klon, ...pl], build: { outDir: O + '/stand', emptyOutDir: true, copyPublicDir: false, minify: false, target: 'esnext', reportCompressedSize: false, sourcemap: false, rollupOptions: { input: [`${w}/src/schuhkarton/jagd/proben/runde.html`] } } }; };
