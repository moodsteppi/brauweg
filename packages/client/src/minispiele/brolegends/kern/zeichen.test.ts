import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { hatZeichen } from '../Zeichen';
import { ELEMENT_REIHE, elementZeichen } from './elemente';
import { FAEHIGKEITEN } from './faehigkeiten';
import { GEGENSTAENDE, WERT_INFO, WERT_REIHE } from './laden';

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

  it('jede Fähigkeit, jeder Gegenstand, jeder Wert und jedes Element hat eine eigene Zeichnung', () => {
    for (const f of FAEHIGKEITEN) expect(hatZeichen(f.id), f.id).toBe(true);
    for (const g of GEGENSTAENDE) expect(hatZeichen(g.id), g.id).toBe(true);
    for (const k of WERT_REIHE) expect(hatZeichen(WERT_INFO[k].zeichen), k).toBe(true);
    for (const e of ELEMENT_REIHE) expect(hatZeichen(elementZeichen(e)), e).toBe(true);
    // Die Auto-Angriffe (19.12.2026): Die gemalten Bilder heißen genauso, die Zeichnung ist der Ersatz.
    for (const e of ELEMENT_REIHE) expect(hatZeichen(`auto-${e}`), e).toBe(true);
    for (const name of ['muenze', 'schwerter', 'auge', 'drache', 'kraft', 'blatt', 'pokal', 'stick', 'funken', 'hoch', 'weite', 'zurueck', 'engel']) expect(hatZeichen(name), name).toBe(true);
  });
});
