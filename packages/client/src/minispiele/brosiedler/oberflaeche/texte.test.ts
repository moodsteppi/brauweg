/**
 * Probe: Zu jeder Kennung aus dem Katalog des Kerns steht in jeder Sprache
 * ein Text. Die Schlüssel setzt `texte.ts` zusammen — die Textsuche in
 * `i18n/schluessel-im-code.test.ts` sieht sie deshalb nicht, und ein neues
 * Gebäude im Kern stünde sonst als roher Schlüssel in der Bauleiste.
 * Dazu die Einstiegshinweise, die sich aus der Sicht ergeben.
 */
import { describe, expect, it } from 'vitest';

import { de } from '../../../i18n/de';
import { en } from '../../../i18n/en';
import {
  BOTSTAERKEN,
  DIENSTE,
  FRUCHTBARKEITEN,
  GEBAEUDE_IDS,
  GRUENDE,
  KLIMAS,
  SCHIFFSARTEN,
  STUFEN,
  WAREN,
  ZIELE,
  neuesSpiel,
  sichtFuer,
} from '../kern';
import { aktuellerHinweis, erledigteHinweise, hatUnverbundenes } from './hinweise';
import { TON } from './texte';

const schluessel = [
  ...WAREN.map((w) => `brosiedler.ware.${w}`),
  ...GEBAEUDE_IDS.map((g) => `brosiedler.geb.${g}`),
  ...STUFEN.map((s) => `brosiedler.stufe.${s}`),
  ...DIENSTE.map((d) => `brosiedler.dienst.${d}`),
  ...SCHIFFSARTEN.map((s) => `brosiedler.schiff.${s}`),
  ...KLIMAS.map((k) => `brosiedler.klima.${k}`),
  ...FRUCHTBARKEITEN.map((f) => `brosiedler.frucht.${f}`),
  ...ZIELE.map((z) => `brosiedler.ziel.${z.id}`),
  ...Object.keys(GRUENDE).map((g) => `brosiedler.grund.${g}`),
  ...Object.keys(TON).map((e) => `brosiedler.ereignis.${e}`),
  ...BOTSTAERKEN.map((s) => `brosiedler.staerke.${s}`),
  ...['auto', 'niedrig', 'mittel', 'hoch'].map((q) => `brosiedler.qualitaet.${q}`),
  ...['wohnen', 'rohstoff', 'werkstatt', 'oeffentlich', 'hafen', 'strasse', 'abriss'].map((k) => `brosiedler.kat.${k}`),
  ...['willkommen', 'huette', 'markt', 'fisch', 'most', 'holz', 'strasse'].flatMap((h) => [`brosiedler.hinweis.${h}.titel`, `brosiedler.hinweis.${h}.text`]),
  ...['arbeitet', 'wartet', 'still'].map((z) => `brosiedler.tafel.${z}`),
  ...['liegt', 'faehrt', 'laedt'].map((z) => `brosiedler.routen.${z}`),
];

describe('Brosiedler-Texte', () => {
  it.each([
    ['de', de.brosiedler],
    ['en', en.brosiedler],
  ])('%s: jede zusammengesetzte Kennung hat einen Text', (_, woerter) => {
    const fehlt = schluessel.filter((k) => !woerter?.[k]?.trim());
    expect(fehlt).toEqual([]);
  });
});

describe('Einstiegshinweise', () => {
  it('ein neues Spiel beginnt mit dem Willkommen, danach die Hütte', () => {
    const s = sichtFuer(neuesSpiel({ saat: 3, bots: 0 }), 0);
    expect(aktuellerHinweis(s, [], false)).toBe('willkommen');
    expect(aktuellerHinweis(s, ['willkommen'], false)).toBe('huette');
    expect(aktuellerHinweis(s, [], true)).toBeNull();
    expect(erledigteHinweise(s, [])).toEqual([]);
  });

  it('erledigte Schritte überspringt er, der Straßenhinweis drängt sich vor', () => {
    const g = (art: string, extra: Record<string, unknown> = {}) => ({ art, besitzer: 0, haus: null, angeschlossen: true, ...extra });
    const s = { ich: 0, gebaeude: [g('kontor'), g('huette', { haus: {} }), g('marktplatz')] } as never;
    expect(aktuellerHinweis(s, ['willkommen'], false)).toBe('fisch');
    expect(erledigteHinweise(s, ['willkommen'])).toEqual(['huette', 'markt']);
    const ohneWeg = { ich: 0, gebaeude: [g('kontor', { angeschlossen: false }), g('fischer', { angeschlossen: false })] } as never;
    expect(hatUnverbundenes(ohneWeg)).toBe(true);
    expect(aktuellerHinweis(ohneWeg, ['willkommen'], false)).toBe('strasse');
    expect(aktuellerHinweis(ohneWeg, ['willkommen', 'strasse'], false)).toBe('huette');
  });
});
