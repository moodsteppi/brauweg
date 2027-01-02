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
 */
const OHNE_WIRKUNG: ReadonlySet<string> = new Set(['stilleHochzeit']);

/** Die Ja/Nein-Regeln eines Regelsatzes, in seiner Reihenfolge. */
export function regelSchalter(config: Record<string, unknown>): [string, boolean][] {
  return Object.entries(config).filter(
    (eintrag): eintrag is [string, boolean] => typeof eintrag[1] === 'boolean' && !OHNE_WIRKUNG.has(eintrag[0]),
  );
}
