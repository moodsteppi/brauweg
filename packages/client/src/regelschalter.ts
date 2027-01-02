/**
 * Felder im Regelsatz, die kein Spiel mehr auswertet.
 *
 * Sie bleiben im Satz stehen, weil gespeicherte Tische und die Mitspielersuche
 * sie mitschicken. Ein Schalter dafür verspräche aber etwas, das am Tisch
 * nicht passiert. Die Liste ist ausdrücklich: Fehlt einer neuen Regel nur der
 * Text, soll das auffallen und nicht still verschwinden.
 *
 * `stilleHochzeit`: Wer beide Kreuz-Damen hält und nichts sagt, spielt in
 * jedem Fall still allein. Das lässt sich nicht abschalten.
 *
 * Die Mitspielersuche lässt dieselben Felder aus (packages/server/src/suche/schlange.ts).
 */
const OHNE_WIRKUNG: ReadonlySet<string> = new Set(['stilleHochzeit']);

/** Die Ja/Nein-Regeln eines Regelsatzes, in seiner Reihenfolge. */
export function regelSchalter(config: Record<string, unknown>): [string, boolean][] {
  return Object.entries(config).filter(
    (eintrag): eintrag is [string, boolean] => typeof eintrag[1] === 'boolean' && !OHNE_WIRKUNG.has(eintrag[0]),
  );
}

/**
 * Schaltet eine Ja/Nein-Regel um. Ein Server von vor dieser Änderung lehnt
 * „ohne Hochzeit, aber mit stiller“ ab; das Feld ohne Wirkung geht deshalb mit.
 */
export function schalteRegel<T extends Record<string, unknown>>(config: T, key: string, an: boolean): T {
  const neu = { ...config, [key]: an };
  return key === 'hochzeit' && 'stilleHochzeit' in config ? { ...neu, stilleHochzeit: an } : neu;
}
