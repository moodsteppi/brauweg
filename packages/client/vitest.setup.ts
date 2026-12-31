import '@testing-library/jest-dom/vitest';
import { afterEach } from 'vitest';

/*
 * Nach JEDEM Test einmal die echte Ereignisschleife freigeben.
 *
 * vitest meldet Zwischenstände an den Hauptprozess (`onTaskUpdate`) und wartet
 * höchstens 60 s auf die Antwort. Zwischen synchronen Tests liegen aber nur
 * Mikroaufgaben: Die Antwort ist längst da, der Worker kommt nur nie dazu, sie
 * zu lesen. Rechnet eine Datei so zusammen länger als 60 s, endet der Lauf mit
 * „[vitest-worker]: Timeout calling onTaskUpdate" und Exit 1, obwohl jeder Test
 * grün ist (24.12.2026, minispiele.test.tsx mit 61,2 s in der CI). Mit der
 * Pause gilt die Frist je Test statt je Datei; ein EINZELNER synchroner Test
 * über 60 s reißt sie weiterhin.
 *
 * `setImmediate` wird hier beim Laden gemerkt, weil `vi.useFakeTimers()` es
 * ersetzt: Lässt ein Test die falschen Uhren an, käme der Rückruf sonst nie.
 *
 * Zweimal hintereinander, weil eines nicht immer einen vollen Umlauf bringt:
 * Die erste Prüfung einer Datei läuft, während der Worker Nachrichten liest,
 * und ein einzelnes `setImmediate` kommt dann dran, bevor er wieder liest. Die
 * ersten beiden Prüfungen zählten so zusammen (31.12.2026, `szene.test.ts` mit
 * 37 + 25 s). Geprüft in `src/ereignisschleife.test.ts`.
 */
const echtesSetImmediate = globalThis.setImmediate;
afterEach(() => new Promise<void>((weiter) => void echtesSetImmediate(() => void echtesSetImmediate(weiter))));

/*
 * jsdom kennt keinen ResizeObserver. Der Trophaeenpfad legt beim Aufbau einen
 * an (Pfad.tsx, Zeile 132), um die Kamera nachzurichten — ohne Ersatz stirbt
 * jeder Test, der den Startbildschirm rendert, an einer Stelle, die mit dem
 * Geprueften nichts zu tun hat.
 *
 * Der Ersatz misst nichts, er schweigt nur: In jsdom hat jedes Element die
 * Groesse null, ein echter Beobachter haette also ohnehin nichts zu melden.
 */
if (!('ResizeObserver' in globalThis)) {
  globalThis.ResizeObserver = class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}

/*
 * Ab Node 25 bringt die Laufzeit ein EIGENES `localStorage` mit, und dessen
 * Eigenschaft auf `globalThis` verdeckt die von jsdom — auch `window.
 * localStorage` zeigt danach darauf. Ohne `--localstorage-file <pfad>` gibt
 * Nodes Fassung schlicht `undefined` heraus (dazu die Warnung „localStorage is
 * not available because --localstorage-file was not provided"), und jeder
 * Zugriff stirbt mit „localStorage.clear is not a function" bzw. „Cannot read
 * properties of undefined". Auf Node 24 faellt der Zweig hier durch, weil
 * jsdoms Speicher schon alles kann.
 *
 * Ein Datei-Speicher waere hier falsch: Tests sollen zwischen Laeufen nichts
 * behalten. Deshalb ein Speicher im Arbeitsspeicher, je Testdatei einer —
 * vitest baut die Umgebung pro Datei neu auf.
 */
if (typeof (globalThis as { localStorage?: Storage }).localStorage?.clear !== 'function') {
  const speicherBauen = (): Storage => {
    const inhalt = new Map<string, string>();
    return {
      get length() {
        return inhalt.size;
      },
      key: (i: number) => [...inhalt.keys()][i] ?? null,
      getItem: (k: string) => inhalt.get(String(k)) ?? null,
      setItem: (k: string, v: string) => void inhalt.set(String(k), String(v)),
      removeItem: (k: string) => void inhalt.delete(String(k)),
      clear: () => inhalt.clear(),
    } as Storage;
  };
  // `defineProperty`, nicht Zuweisung: Nodes Eigenschaft hat einen Getter, der
  // die schlichte Zuweisung ins Leere laufen liesse.
  for (const schluessel of ['localStorage', 'sessionStorage'] as const) {
    Object.defineProperty(globalThis, schluessel, {
      value: speicherBauen(),
      configurable: true,
      writable: true,
    });
  }
}

/*
 * Tests laufen auf Deutsch. jsdom meldet `en-US` als Gerätesprache, und die
 * Sprachwahl „Automatisch" (die Vorgabe) folgt dem Gerät — sobald ein Bereich
 * ins Englische übersetzt war, fanden die vielen Tests, die nach deutschem
 * Text suchen („Neues Konto", „Beitreten"), ihn nicht mehr, obwohl am
 * Bildschirm nichts kaputt war. Wer Englisch prüfen will, stellt es im Test
 * ausdrücklich ein (`setzeSprachwahl('en')`).
 *
 * Hier und nicht erst im Test: `i18n/index.ts` liest die Gerätesprache beim
 * Laden, und die Einrichtung läuft vor jedem Import der Testdatei.
 */
Object.defineProperty(navigator, 'languages', { value: ['de-DE', 'de'], configurable: true });
Object.defineProperty(navigator, 'language', { value: 'de-DE', configurable: true });

/*
 * Die Hub-Tests prüfen die bisherige Startseite. Seit dem 29.11.2026 ist die
 * neue (Gruppe, `startseite/`) Standard; ihr Schalter liest den Browser beim
 * Laden des Moduls. Hier vor jedem Import auf „alt“ gestellt — die eigenen
 * Tests der neuen Startseite (`src/startseite/`) rendern sie direkt und
 * prüfen den Schalter selbst.
 */
try {
  window.localStorage.setItem('brauweg.startseite', 'alt');
} catch {
  /* ohne Speicher: dann gilt der Standard */
}
