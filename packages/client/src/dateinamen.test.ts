/**
 * Keine zwei Quelldateien im selben Ordner, deren Namen sich nur in Groß- und Kleinschreibung oder Endung unterscheiden.
 *
 * `Horchwarnung.tsx` (Anzeige) lag neben `horchwarnung.ts` (Rechnung). Windows und macOS unterscheiden die Schreibung
 * in der Regel nicht: `./Horchwarnung` fand unter Windows die Rechnung, und die Typprüfung brach ab, mit der
 * auch der App-Bau beginnt. Die CI läuft unter Linux und blieb grün. Deshalb vergleicht diese Probe die Namen
 * selbst, statt das Dateisystem zu fragen.
 */
import { readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, it } from 'vitest';

const ENDUNG = /\.(?:ts|tsx|js|jsx)$/;

/** Alle Quelldateien unter `ordner`, als Pfade mit `/`. */
function quelldateien(ordner: string): string[] {
  return readdirSync(resolve(process.cwd(), ordner), { withFileTypes: true }).flatMap((eintrag) => {
    const pfad = `${ordner}/${eintrag.name}`;
    if (eintrag.isDirectory()) return quelldateien(pfad);
    return ENDUNG.test(eintrag.name) ? [pfad] : [];
  });
}

/** Je Verwechslung eine Zeile mit allen beteiligten Dateien — leer heißt grün. */
function verwechselbar(pfade: readonly string[]): string[] {
  const gruppen = new Map<string, string[]>();
  for (const pfad of pfade) {
    const schnitt = pfad.lastIndexOf('/') + 1;
    // Nur der Dateiname wird klein geschrieben, der Ordner bleibt, wie er ist.
    const schluessel = pfad.slice(0, schnitt) + pfad.slice(schnitt).replace(ENDUNG, '').toLowerCase();
    gruppen.set(schluessel, [...(gruppen.get(schluessel) ?? []), pfad]);
  }
  return [...gruppen.values()].filter((g) => g.length > 1).map((g) => g.sort().join(' und '));
}

it.each([
  ['src', 1000],
  ['raid', 50],
])('in %s verwechselt kein Rechner zwei Quelldateien', (ordner, mindestens) => {
  const dateien = quelldateien(ordner);
  // Sonst wäre die Probe grün, weil sie im falschen Ordner sucht.
  expect(dateien.length).toBeGreaterThan(mindestens);
  // Rot? Eine der beiden Dateien umbenennen, zum Beispiel die Anzeige in `…Anzeige.tsx`.
  expect(verwechselbar(dateien)).toEqual([]);
});

it('findet Paare mit anderer Schreibung oder Endung, aber nur im selben Ordner', () => {
  expect(verwechselbar(['a/Ring.tsx', 'a/ring.ts', 'a/uhr.js', 'a/uhr.jsx'])).toEqual(['a/Ring.tsx und a/ring.ts', 'a/uhr.js und a/uhr.jsx']);
  expect(verwechselbar(['a/Ring.tsx', 'b/ring.ts', 'a/Ring.test.tsx', 'a/ringe.ts'])).toEqual([]);
});
