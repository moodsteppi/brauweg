import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { hatZeichen } from '../Zeichen';
import { FAEHIGKEITEN } from './faehigkeiten';
import { WAREN } from './laden';

/** Alle Quelldateien des Spiels: der Ordner, der Bildschirm und das Modul. */
function dateien(ordner: string): string[] {
  return readdirSync(ordner).flatMap((name) => {
    const pfad = join(ordner, name);
    if (statSync(pfad).isDirectory()) return name === 'node_modules' || name === 'dist' ? [] : dateien(pfad);
    return /\.(ts|tsx|css)$/.test(name) ? [pfad] : [];
  });
}

const WURZEL = join(__dirname, '..', '..', '..', '..');
const QUELLEN = [...dateien(join(WURZEL, 'src', 'minispiele', 'brolegends')), join(WURZEL, 'src', 'screens', 'BroLegends.tsx'), ...dateien(join(WURZEL, '..', 'game-brolegends', 'src'))];

describe('BroLegends: keine Emojis (Tom, 08.12.2026)', () => {
  it('in keiner Quelldatei des Spiels steht ein Emoji', () => {
    expect(QUELLEN.length).toBeGreaterThan(20);
    const funde: string[] = [];
    for (const pfad of QUELLEN) {
      readFileSync(pfad, 'utf8')
        .split('\n')
        .forEach((zeile, i) => {
          // Bildzeichen und der Wähler, der aus einem Schriftzeichen ein Emoji macht.
          const m = zeile.match(/\p{Extended_Pictographic}|\u{FE0F}/u);
          if (m) funde.push(`${pfad.slice(WURZEL.length)}:${i + 1} ${m[0]}`);
        });
    }
    expect(funde).toEqual([]);
  });

  it('jede Fähigkeit und jede Ware hat eine eigene Zeichnung', () => {
    for (const f of FAEHIGKEITEN) expect(hatZeichen(f.id), f.id).toBe(true);
    for (const w of WAREN) expect(hatZeichen(w.id), w.id).toBe(true);
    for (const name of ['muenze', 'schwerter', 'auge', 'drache', 'kraft', 'blatt', 'pokal', 'stick', 'funken', 'hoch', 'weite', 'zurueck']) expect(hatZeichen(name), name).toBe(true);
  });
});
