/**
 * Die Ansagen im Rennen („Raketenstart!“, „Rums!“) in der Sprache des Spielers.
 *
 * Die Rennlogik (rennen.ts, items.ts) ruft auf Deutsch, und ihr Text ist zugleich die Kennung: Am „Muh!“ hängt auch
 * der Klang (klang.ts). Übersetzt wird deshalb erst hier beim Anzeigen. Eine Ansage, die hier fehlt, steht wörtlich
 * da; `sprache.test.tsx` liest beide Dateien und meldet sie.
 */

import { t } from '../../i18n';

/** Nach einem Treffer oder Fehler: rotes Band statt goldenem. */
const SCHLECHT: ReadonlyMap<string, string> = new Map([
  ['Zu früh!', 'zuFrueh'],
  ['Fallgitter!', 'fallgitter'],
  ['Rums!', 'rums'],
  ['Muh!', 'muh'],
  ['Fass!', 'fass'],
  ['Heuwagen!', 'heuwagen'],
  ['Schneeball!', 'schneeball'],
  ['Ausgerutscht!', 'ausgerutscht'],
  ['Qualle!', 'qualle'],
  ['Regen!', 'regen'],
  ['Weggewirbelt!', 'weggewirbelt'],
  ['Umgerutscht!', 'umgerutscht'],
  ['Geklaut!', 'geklaut'],
]);

const GUT: ReadonlyMap<string, string> = new Map([
  ['Raketenstart!', 'raketenstart'],
  ['Trick!', 'trick'],
  ['Windschatten!', 'windschatten'],
  ['Abgewehrt!', 'abgewehrt'],
  ['Gemopst!', 'gemopst'],
  ['Schneeball-Dreier!', 'schneeball3'],
  ['Eisring!', 'eisring'],
  ['Regenwolke!', 'regenwolke'],
  ['Sturmflosse!', 'sturmflosse'],
  ['Bauchrutscher!', 'bauchrutscher'],
  ['Möwen-Klau!', 'moewe'],
  ['Schneegestöber!', 'gestoeber'],
  ['Sprungfeder!', 'feder'],
]);

export function ansageSchlecht(ansage: string): boolean {
  return SCHLECHT.has(ansage);
}

export function ansageText(ansage: string): string {
  const key = SCHLECHT.get(ansage) ?? GUT.get(ansage);
  return key ? t(`kart.ansage.${key}`) : ansage;
}
