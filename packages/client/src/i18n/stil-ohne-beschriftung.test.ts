/**
 * Kein Stil darf an einer Beschriftung hängen.
 *
 * `button[aria-label^="Große Bühne"]` blendete einen Knopf aus, solange sein Name fest auf Deutsch im Code
 * stand. Mit der Übersetzung heißt er auf Englisch anders, die Regel greift nicht mehr und der Knopf taucht
 * wieder auf. Ein Browser-Test in jsdom sieht das nicht, deshalb liest diese Probe die Stildateien selbst.
 * Statt der Beschriftung bekommt das Element eine Klasse.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';

function stildateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((name) => {
    const pfad = join(ordner, name);
    if (statSync(pfad).isDirectory()) return stildateien(pfad);
    return name.endsWith('.css') ? [pfad] : [];
  });
}

it('keine Stildatei wählt ein Element über seine Beschriftung aus', () => {
  const dateien = stildateien(resolve(process.cwd(), 'src'));
  expect(dateien.length).toBeGreaterThan(50);
  const treffer = dateien.flatMap((pfad) =>
    (readFileSync(pfad, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').match(/\[\s*(?:aria-label|title|alt|placeholder)\s*[*^$~|]?=[^\]]*\]/g) ?? []).map((regel) => `${pfad}: ${regel}`),
  );
  expect(treffer).toEqual([]);
});
