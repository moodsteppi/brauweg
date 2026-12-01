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
  type BedarfGrund,
} from '../kern';
import { HINWEISE, aktuellerHinweis, erledigteHinweise, hatUnverbundenes, hinweisZiel } from './hinweise';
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
  ...HINWEISE.flatMap((h) => [`brosiedler.hinweis.${h}.titel`, `brosiedler.hinweis.${h}.text`]),
  ...['arbeitet', 'wartet', 'still'].map((z) => `brosiedler.tafel.${z}`),
  ...['liegt', 'faehrt', 'laedt'].map((z) => `brosiedler.routen.${z}`),
  // Gründe offener Bedürfnisse (BedarfGrund im Kern, sicht.ts) — die Haustafel setzt sie zusammen.
  ...(['kein_markt', 'nicht_hergestellt', 'lager_leer', 'nicht_gebaut', 'stillgelegt', 'keine_strasse', 'ausser_reichweite'] satisfies BedarfGrund[]).map((g) => `brosiedler.bedarf.${g}`),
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

  it('führt nach den Bauern weiter: Aufstieg, Kapelle, Brot, Kleidung, dann erst das Meer', () => {
    const g = (art: string, extra: Record<string, unknown> = {}) => ({ art, besitzer: 0, haus: null, angeschlossen: true, ...extra });
    const bauern = ['willkommen', 'huette', 'markt', 'fisch', 'most', 'holz'];
    const dorf = [g('kontor'), g('huette', { haus: {} }), g('marktplatz'), g('fischer'), g('mosterei'), g('saegewerk')];
    const s = { ich: 0, gebaeude: dorf, eigen: { hoechsteStufe: 'bauern' }, inseln: [{ besitzer: 0 }, { besitzer: -1 }], schiffe: [] } as never;
    expect(aktuellerHinweis(s, ['willkommen'], false)).toBe('aufstieg');
    expect(aktuellerHinweis(s, [...bauern, 'aufstieg', 'kapelle', 'brot', 'kleidung'], false)).toBeNull();
    const buerger = { ich: 0, gebaeude: dorf, eigen: { hoechsteStufe: 'buerger' }, inseln: [{ besitzer: 0 }, { besitzer: -1 }], schiffe: [] } as never;
    expect(aktuellerHinweis(buerger, ['willkommen'], false)).toBe('kapelle');
    expect(aktuellerHinweis(buerger, [...bauern, 'kapelle', 'brot', 'kleidung'], false)).toBe('insel');
    const zwei = { ich: 0, gebaeude: dorf, eigen: { hoechsteStufe: 'buerger' }, inseln: [{ besitzer: 0 }, { besitzer: 0 }], schiffe: [{ besitzer: 0, route: null }] } as never;
    expect(aktuellerHinweis(zwei, [...bauern, 'kapelle', 'brot', 'kleidung'], false)).toBe('route');
  });

  it('führt nach der Route über die Kaufleute zum Adel', () => {
    const g = (art: string) => ({ art, besitzer: 0, haus: null, angeschlossen: true });
    const frueh = ['willkommen', 'huette', 'markt', 'fisch', 'most', 'holz', 'aufstieg', 'kapelle', 'brot', 'kleidung', 'insel', 'route'];
    const stadt = [g('kontor'), g('marktplatz'), g('kapelle')];
    const sicht = (hoechsteStufe: string, gebaeude: unknown[]) =>
      ({ ich: 0, gebaeude, eigen: { hoechsteStufe }, inseln: [{ besitzer: 0 }, { besitzer: 0 }], schiffe: [{ besitzer: 0, route: {} }] }) as never;
    expect(aktuellerHinweis(sicht('buerger', stadt), frueh, false)).toBe('wirtshaus');
    expect(aktuellerHinweis(sicht('buerger', [...stadt, g('wirtshaus'), g('brauerei'), g('kelterei')]), frueh, false)).toBe('werkzeug');
    // Vor den Kaufleuten kein Adelshinweis, mit ihnen erst das Badehaus, dann der Adel.
    expect(aktuellerHinweis(sicht('buerger', [...stadt, g('wirtshaus'), g('brauerei'), g('kelterei'), g('ziegelei'), g('schmiede')]), frueh, false)).toBeNull();
    expect(aktuellerHinweis(sicht('kaufleute', [...stadt, g('wirtshaus'), g('brauerei'), g('kelterei')]), frueh, false)).toBe('badehaus');
    expect(aktuellerHinweis(sicht('kaufleute', [...stadt, g('wirtshaus'), g('brauerei'), g('kelterei'), g('badehaus')]), frueh, false)).toBe('adel');
    expect(aktuellerHinweis(sicht('adel', [...stadt, g('wirtshaus'), g('brauerei'), g('kelterei'), g('badehaus')]), frueh, false)).toBeNull();
    // Die Bauleiste zeigt auf das nächste fehlende Glied, im richtigen Reiter.
    expect(hinweisZiel('wein', sicht('buerger', stadt))).toEqual({ reiter: 'rohstoff', gebaeude: 'weinberg' });
    expect(hinweisZiel('werkzeug', sicht('buerger', [g('lehmgrube'), g('ziegelei')]))).toEqual({ reiter: 'rohstoff', gebaeude: 'erzmine' });
    expect(hinweisZiel('adel', sicht('kaufleute', [g('imkerei')]))).toEqual({ reiter: 'werkstatt', gebaeude: 'kerzenzieher' });
  });

  it('der Holzhinweis drängt sich vor, wenn die Bretter ausgehen', () => {
    const g = (art: string) => ({ art, besitzer: 0, haus: null, angeschlossen: true });
    const lager = (bretter: number) => ({ bretter }) as never;
    const knapp = { ich: 0, gebaeude: [g('kontor')], eigen: { heimat: 0 }, inseln: [{ besitzer: 0, lager: lager(1) }] } as never;
    expect(aktuellerHinweis(knapp, ['willkommen'], false)).toBe('holz');
    const genug = { ich: 0, gebaeude: [g('kontor')], eigen: { heimat: 0 }, inseln: [{ besitzer: 0, lager: lager(20) }] } as never;
    expect(aktuellerHinweis(genug, ['willkommen'], false)).toBe('huette');
  });

  it('zeigt in der Bauleiste auf das nächste fehlende Glied einer Kette', () => {
    const g = (art: string) => ({ art, besitzer: 0, haus: null, angeschlossen: true });
    expect(hinweisZiel('most', { ich: 0, gebaeude: [] } as never)).toEqual({ reiter: 'rohstoff', gebaeude: 'obstgarten' });
    expect(hinweisZiel('most', { ich: 0, gebaeude: [g('obstgarten')] } as never)).toEqual({ reiter: 'werkstatt', gebaeude: 'mosterei' });
    expect(hinweisZiel('brot', { ich: 0, gebaeude: [g('weizenfeld')] } as never)).toEqual({ reiter: 'werkstatt', gebaeude: 'muehle' });
    expect(hinweisZiel('willkommen', { ich: 0, gebaeude: [] } as never)).toBeNull();
  });
});
