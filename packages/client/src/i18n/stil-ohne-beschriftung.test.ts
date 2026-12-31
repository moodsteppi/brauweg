/**
 * Kein Stil darf an einer Beschriftung hängen oder selbst Text mitbringen.
 *
 * `button[aria-label^="Große Bühne"]` blendete einen Knopf aus, solange sein Name fest auf Deutsch im Code
 * stand. Mit der Übersetzung heißt er auf Englisch anders, die Regel greift nicht mehr und der Knopf taucht
 * wieder auf. Ein Browser-Test in jsdom sieht das nicht, deshalb liest diese Probe die Stildateien selbst.
 * Statt der Beschriftung bekommt das Element eine Klasse.
 *
 * Text in `content` bleibt beim Sprachwechsel deutsch („⚓ TURMANKER“ über dem Turm, „(du)“ in der Pokerauswertung).
 * Er gehört ins Wörterbuch; das Element trägt ihn als Attribut, das Stylesheet zeigt ihn mit `attr(…)`.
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

/** Jede Fundstelle in jeder Stildatei, Kommentare ausgenommen. */
function treffer(muster: RegExp): string[] {
  const dateien = stildateien(resolve(process.cwd(), 'src'));
  expect(dateien.length).toBeGreaterThan(50);
  return dateien.flatMap((pfad) => (readFileSync(pfad, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').match(muster) ?? []).map((regel) => `${pfad}: ${regel}`));
}

it('keine Stildatei wählt ein Element über seine Beschriftung aus', () => {
  expect(treffer(/\[\s*(?:aria-label|title|alt|placeholder)\s*[*^$~|]?=[^\]]*\]/g)).toEqual([]);
});

it('keine Stildatei bringt eigenen Text mit', () => {
  // Zeichen wie „⚓“ und Codes wie „\2713“ sind erlaubt, Wörter ab zwei Buchstaben nicht.
  const mitText = treffer(/(?<![\w-])content\s*:[^;}]*/g).filter((regel) =>
    (regel.match(/"[^"]*"|'[^']*'/g) ?? []).some((text) => /\p{L}{2}/u.test(text.replace(/\\[0-9a-f]{1,6}\s?/gi, ''))),
  );
  expect(mitText).toEqual([]);
});
