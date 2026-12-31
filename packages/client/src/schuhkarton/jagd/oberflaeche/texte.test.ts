// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { DURCHGAENGE, STREICHE, WERKZEUG_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { OHNE_KNOPF } from '@brauweg/schuhkarton-kern/jagd/tun';
import { KNACKSPIELE, SPIELE, STOERT, WAFFENSPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';

import { hatText } from '../../../i18n';

/**
 * Viele Textnamen setzt der Code erst zusammen. Fehlt einer, steht sein interner Name im Spiel, und kein Übersetzer merkt es: So hieß es einmal
 * „schuhkarton.jagd.hinweis.panne.fernseher“ quer über das Handy. Ob Englisch dieselben Namen hat wie Deutsch, prüft schon der Typ des Wörterbuchs.
 */
const ORDNER = join(__dirname, '..'), da = (name: string): boolean => hatText(`schuhkarton.jagd.${name}`);
const quelle = (pfad: string): string => readFileSync(join(ORDNER, pfad), 'utf8').replaceAll('\r', '');
const fehlen = (namen: Iterable<string>): string[] => [...new Set(namen)].filter((n) => !da(n));

describe('kein Text fehlt', () => {
  it('zu allem, was kaputtgehen kann, gibt es einen Satz für die Menschen und ein Wort fürs Alien', () => {
    expect(fehlen(SPIELE.map((s) => `hinweis.panne.${s}`))).toEqual([]);
    expect(fehlen(SPIELE.map((s) => `panne.${STOERT[s]}`))).toEqual([]);
  });
  it('jeder Hinweis, den der Code nennt, hat einen Satz', () => {
    const text = quelle('oberflaeche/hinweis.ts'), namen = [...text.matchAll(/(?:ruhig\(|text: )(?:[^'`(){},]*\? )?'([a-zA-Z.]+)'(?: : '([a-zA-Z.]+)')?/g)].flatMap((m) => [m[1]!, m[2]!].filter(Boolean));
    expect(namen.length).toBeGreaterThan(40);
    // „kaputt“ setzt hinweisSatz() aus zwei anderen Texten zusammen.
    expect(fehlen(namen.filter((n) => n !== 'kaputt').map((n) => `hinweis.${n}`))).toEqual([]);
    expect([...SPIELE, ...WAFFENSPIELE].filter((art) => !hatText(`schuhkarton.minispiel.panne.${art}`))).toEqual([]);
  });
  it('jeder Knopf, jede Pause, jedes Werkzeug und jedes Knackspiel hat ein Wort', () => {
    const arten = [...quelle('oberflaeche/tun.ts').matchAll(/\btat\('([a-z]+)'/g)].map((m) => m[1]!).filter((a) => a !== 'nichts' && a !== 'unterwegs');
    expect(arten).toContain('zappeln');
    const wege = DURCHGAENGE.filter((d) => !d.karton && !OHNE_KNOPF.has(d.art)).map((d) => d.art);
    expect(fehlen([...arten, ...wege, 'auto', 'domino', 'laser', 'fernseher', 'motor', 'hahn', 'heizung', 'dach', 'kippen', 'giessen', 'einsteigen', 'aussteigen'].map((a) => `tat.${a}`))).toEqual([]);
    expect(STREICHE).toHaveLength(7);
    expect(fehlen(['zaehlt', 'spaeter', 'vorbei'].map((l) => `pause.${l}`))).toEqual([]);
    expect(fehlen(Object.values(WERKZEUG_FUER).map((w) => `werkzeug.${w}`))).toEqual([]);
    expect(fehlen([...KNACKSPIELE, 'giessen'].flatMap((k) => [`knack.${k}`, `knack.fehler.${k}`]))).toEqual([]);
  });
  it('jeder fest hingeschriebene Name im ganzen Spiel steht im Wörterbuch', () => {
    const dateien = (ordner: string): string[] => readdirSync(ordner, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? dateien(join(ordner, e.name)) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [join(ordner, e.name)] : []);
    const namen = dateien(join(ORDNER, '..')).flatMap((d) => [...readFileSync(d, 'utf8').matchAll(/'(schuhkarton\.[a-zA-Z0-9.]+[a-zA-Z0-9])'/g)].map((m) => m[1]!));
    expect(namen.length).toBeGreaterThan(80);
    expect([...new Set(namen)].filter((n) => !hatText(n) && !hatText(`${n}.eins`) && !hatText(`${n}.eine`))).toEqual([]);
  });
});
