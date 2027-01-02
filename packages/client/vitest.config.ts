import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/*
 * Prüfungen für den Client.
 *
 * Bis zum 01.09.2026 hatte dieses Paket keine — 36.368 Zeilen gegen 0, und
 * damit das größte und einzige ungeprüfte Paket des Repos (der Server steht
 * bei 14.730 zu 9.222, jedes Spielmodul ist gründlich abgedeckt). Ausgerechnet
 * hier sitzen die Fehler, die im Betrieb auffallen: Anzeige, Bedienung, und
 * die Stellen, an denen der Client Spielregeln nachbaut.
 *
 * Die Umgebung ist bewusst dieselbe wie im brotool (vitest + jsdom +
 * Testing-Library), damit niemand zwei Werkzeuge im Kopf behalten muss.
 */

/**
 * Die Spielpakete kommen aus ihrer QUELLE, nicht aus ihrem `dist`.
 *
 * Zwei Gründe, beide schon einmal Zeit gekostet:
 *
 *   1. Reihenfolge. `npm run build` im Wurzelverzeichnis läuft die Workspaces
 *      alphabetisch ab, und `client` steht vor `game-…`. Auf einer frischen
 *      Kopie (CI: `npm ci`, dann `npm run build`) gibt es die `dist`-Ordner
 *      der Spielpakete also noch gar nicht, wenn der Client übersetzt wird.
 *   2. Alter Stand. Ein liegengebliebenes `dist` aus einem anderen Zweig lässt
 *      die Verträge grün werden, obwohl die Quelle längst etwas anderes sagt —
 *      genau der Fehler, den diese Verträge verhindern sollen.
 *
 * Dieselbe Zuordnung steht als `paths` in `tsconfig.json`; beide müssen
 * zusammen gepflegt werden. Auf den ausgelieferten Client wirkt sich nichts
 * davon aus: `vite build` liest `vite.config.ts`, und der Client selbst
 * importiert aus keinem Spielpaket — nur die Verträge unter `src/vertrag/`
 * tun das.
 */
// Die Schnittstelle der Plattform steht mit in der Liste: Die Spielpakete
// selbst importieren sie, also braucht auch der Vertrag sie aus der Quelle.
const pakete = [
  'api',
  'brochess',
  'brobluff',
  'brocooked',
  'cambio',
  'doppelkopf',
  'dreckbro',
  'bauernskat',
  'maumau',
  'schwimmen',
  'easypoker',
  'eiland',
  'feldherr',
  'filler',
  'golf',
  'kart',
  'mememory',
  'partykiste',
  'skat',
  'tabro',
  'tafelrunde',
  'wizard',
  'wuerfelglanz',
];
const alias = Object.fromEntries(
  pakete.map((name) => [
    `@brauweg/game-${name}`,
    fileURLToPath(new URL(`../game-${name}/src/index.ts`, import.meta.url)),
  ]),
);

// Die Manufaktur-Simulation rechnet der Client zur Laufzeit mit (vite.config.ts).
alias['@brauweg/broremote-kern/tanks'] = fileURLToPath(new URL('../broremote-kern/src/tanks', import.meta.url));
alias['@brauweg/broremote-kern'] = fileURLToPath(new URL('../broremote-kern/src/index.ts', import.meta.url));
alias['@brauweg/building-kern'] = fileURLToPath(new URL('../building-kern/src/index.ts', import.meta.url));
alias['@brauweg/manufaktur-kern'] = fileURLToPath(new URL('../manufaktur-kern/src/index.ts', import.meta.url));
// Flying Bro ebenso (Level und Sternregel, vite.config.ts).
// Pinguin-Kegeln nur ueber Unterpfade (vite.config.ts).
alias['@brauweg/game-kegeln'] = fileURLToPath(new URL('../game-kegeln/src', import.meta.url));
alias['@brauweg/flyingbro-kern'] = fileURLToPath(new URL('../flyingbro-kern/src/index.ts', import.meta.url));
alias['@brauweg/schuhkarton-kern'] = fileURLToPath(new URL('../schuhkarton-kern/src', import.meta.url));

export default defineConfig({
  plugins: [react()],
  resolve: { alias },
  test: {
    // Mehrere Physik- und DOM-Prüfungen benötigen sonst gleichzeitig mehrere GB.
    maxWorkers: 2,
    /*
     * 30 statt der voreingestellten 5 Sekunden (23.12.2026). Die 5 s prueften
     * nichts am Code, sondern die Auslastung des Rechners: Ganze Rennen,
     * Bot-Partien und Funk-Simulationen (kart/items, kart/strecke2,
     * brolegends/funk, brolegends/kern/welt) brauchen in der CI 3–4 s und
     * rissen auf einem belegten Rechner die Grenze — nachgestellt am
     * 23.12.2026 unter Volllast: jeder Fall „Test timed out in 5000ms", keine
     * einzige Pruefung darin schlug fehl. vitest meldet die Ueberschreitung
     * bei einem synchronen Test erst NACH dessen Ende, die Grenze bricht also
     * nichts ab, sie wertet nur die Uhr. Wo Tempo wirklich zugesagt ist, steht
     * es als eigene Pruefung im Test (z. B. brosiedler/stadtbild).
     *
     * Seit dem 02.01.2027 60 Sekunden: Auf einem langsamen CI-Rechner brauchten
     * zwei Fangjagd-Proben 31 statt 10 bis 16 Sekunden und wurden rot. Mehr
     * hilft nicht, denn nach 60 Sekunden ohne Lebenszeichen bricht vitest den
     * ganzen Lauf ab (`onTaskUpdate`).
     */
    testTimeout: 60_000,
    environment: 'jsdom',
    setupFiles: ['./vitest.setup.ts'],
    globals: true,
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx'],
  },
});
