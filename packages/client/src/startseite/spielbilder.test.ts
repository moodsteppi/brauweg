import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { GameSummary } from '../api';
import { de } from '../i18n/de';
import { bannerFuer } from '../screens/StartNeu';
import { setzeKalenderFrei, setzeNichtHier, setzeUmfang } from '../umfang';
import { heimspiele } from './heimspiele';
import { modusBild } from './StartGruppe';

/*
 * Fehlt ein Spiel im Katalog des Geräts (Raid in der App, Arena hinter einem geschlossenen Türchen), holt die
 * Gruppe sein Bild über `modusBild`. Für vier Kennungen zeigte das auf Dateien, die es nicht gibt: Über der Figur
 * stand eine leere Sprechblase (02.01.2027). `raid/` zählt nicht, den Ordner lassen beide App-Bündel weg.
 */

const PUBLIC = join(__dirname, '..', '..', 'public');

/** Bekannte Lücken, noch ohne Bild hinter `bannerFuer`. Wer eine schließt, streicht sie hier. */
const OHNE_BILD: readonly string[] = ['brosiedler', 'browort', 'clanwort', 'kartenmanufaktur'];

/** Jedes Spiel mit Namen als spielbar gemeldet; `heimspiele` behält davon, was auf die Startseite gehört. */
const LISTE = Object.keys(Object.assign({}, ...Object.values(de)) as Record<string, string>)
  .flatMap((k) => /^game\.([a-z0-9-]+)$/.exec(k)?.[1] ?? [])
  .map((id) => ({ id, nameKey: `game.${id}`, seatCounts: [2, 4], availability: 'playable' }) as GameSummary);

function alleKennungen(): string[] {
  // Mit und ohne Liste vom Server: Beide Wege kennen Spiele, die der andere auslässt.
  return [...new Set([...heimspiele(LISTE, true), ...heimspiele(null, true)].map((m) => m.spiel))].sort();
}

const freigeben = (): void => {
  setzeUmfang(null);
  setzeKalenderFrei(null);
  setzeNichtHier([]);
};
freigeben();
const KENNUNGEN = alleKennungen();

beforeEach(freigeben);
afterEach(() => setzeNichtHier(null));

function fehler(pfad: string): string | null {
  if (pfad.startsWith('/raid/')) return `${pfad} fehlt in den Apps`;
  return existsSync(join(PUBLIC, pfad)) ? null : `${pfad} gibt es nicht`;
}

it('die Liste umfasst Tische, Arenen und Spiele mit eigener Seite', () => {
  expect(KENNUNGEN).toEqual(expect.arrayContaining(['doppelkopf', 'easypoker', 'golf', 'kart', 'raid', 'schuhkarton', 'ice-clash', 'tanks-online', 'browort', 'mehrkampf']));
});

describe.each(KENNUNGEN.filter((k) => !OHNE_BILD.includes(k)))('%s', (kennung) => {
  it('hat ein Bild, das auch in der App liegt', () => {
    expect([bannerFuer(kennung), modusBild(kennung)].map(fehler)).toEqual([null, null]);
  });
});

it.each(OHNE_BILD)('bekannte Lücke %s besteht noch (sonst aus OHNE_BILD streichen)', (kennung) => {
  expect(KENNUNGEN).toContain(kennung);
  expect(fehler(modusBild(kennung))).not.toBeNull();
});
