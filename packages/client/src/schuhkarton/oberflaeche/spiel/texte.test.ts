import { WUENSCHE } from '@brauweg/schuhkarton-kern/werte';
import type { GeschenkArt, MoebelArt, WunschArt } from '@brauweg/schuhkarton-kern/typen';
import { describe, expect, it } from 'vitest';

import de from '../../../i18n/de/schuhkarton-spiel';
import en from '../../../i18n/en/schuhkarton-spiel';
import { GESTEN } from './Bilder';
import { TATEN } from './knopf';

const wuensche = Object.keys(WUENSCHE) as WunschArt[], dinge = [...new Set(wuensche.flatMap((w) => WUENSCHE[w].dinge))] as GeschenkArt[];
/** Als Record geschrieben, damit der Übersetzer meckert, sobald der Kern ein neues Möbel kennt. */
const MOEBEL: Record<MoebelArt, true> = {
  decke: true, sofa: true, suppe: true, fernseher: true, ball: true, teppich: true, wecker: true, pappfigur: true,
  bett: true, tisch: true, stuhl: true, schrank: true, kommode: true, hocker: true, vorhang: true, kiste: true,
};
const schluessel = [
  ...TATEN.map((x) => `tat.${x}`), ...GESTEN.map((x) => `zeichen.${x}`), ...wuensche.map((x) => `wunsch.${x}`),
  ...Object.keys(MOEBEL).map((x) => `ding.${x}`), ...dinge.map((x) => `nutzen.${x}`), ...['weg', 'schlaeft', 'wach'].map((x) => `blick.${x}`),
];

describe.each([['de', de], ['en', en]] as const)('Texte %s', (_, w) => {
  const texte = w as Record<string, string>;
  it('jeder zusammengesetzte Schlüssel hat einen Text', () => {
    expect(schluessel.filter((k) => !texte[`schuhkarton.spiel.${k}`])).toEqual([]);
  });
  it('ein Ding bekommt genau einen Satz Nutzen, der auf die Karte passt', () => {
    for (const d of dinge) {
      const satz = texte[`schuhkarton.spiel.nutzen.${d}`]!;
      expect(satz).toMatch(/^[^.!?]+\.$/);
      expect(satz.length).toBeLessThanOrEqual(60);
    }
  });
});
it('beide Sprachen kennen dieselben Schlüssel', () => { expect(Object.keys(en).sort()).toEqual(Object.keys(de).sort()); });
