/**
 * Tabellen auf Modulebene, deren Texte an mehreren Stellen gezeigt werden:
 * Würfelglanz-Felder, DreckBro-Karten, BroRemote-Regal, Kartteile, Figurensätze.
 *
 * Eine Tabelle mit festen Zeichenketten friert die Sprache beim Laden ein.
 * Deshalb wird jede hier dreimal gelesen: deutsch, englisch, wieder deutsch —
 * ohne das Modul neu zu laden. Die deutschen Texte stehen wörtlich da, damit
 * auch auffällt, wer sie nebenbei ändert.
 */
import { KATEGORIEN } from '@brauweg/game-wuerfelglanz';
import { afterEach, describe, expect, it } from 'vitest';

import { BRO_SPIELE } from '../broremote/spiele';
import { FIGURENSAETZE } from '../minispiele/brochess/figurensatz';
import { KARTE } from '../minispiele/dreckbro/Brett';
import { TEILE } from '../minispiele/kart/baukasten';
import { feldText } from '../screens/Wuerfelglanz';
import { setzeSprachwahl } from '.';
import { tn } from './einsetzen';

interface Tabelle {
  name: string;
  lesen: () => string[];
  deutsch: string[];
  /** Was in beiden Sprachen gleich heißt. */
  gleich?: string[];
}

const TABELLEN: Tabelle[] = [
  {
    // Bezug ist das Paket selbst: Ändert dort jemand einen Namen, muss das Wörterbuch mit.
    name: 'Felder von Würfelglanz',
    lesen: () => KATEGORIEN.flatMap((k) => [feldText(k).name, feldText(k).hinweis]),
    deutsch: KATEGORIEN.flatMap((k) => [k.name, k.hinweis]),
    gleich: ['Chance'],
  },
  {
    name: 'Karten von DreckBro',
    lesen: () => Object.values(KARTE).flatMap((k) => [k.name, k.text]),
    deutsch: [
      'Pfütze',
      'Ein eigener Pinguin wird eine Stufe dreckiger.',
      'Schlammrutsche',
      'Alle deine blitzblanken Pinguine werden fleckig.',
      'Schneeball',
      'Ein fremder Pinguin wird eine Stufe sauberer.',
      'Eisregen',
      'Alle Pinguine ohne Iglu werden eine Stufe sauberer, auch deine.',
      'Iglu',
      'Hält Eisregen ab. Hier kannst du eine Tür einbauen.',
      'Iglu-Tür',
      'Verschließt ein eigenes Iglu. Stoppt Schneeball, Robbenklau und Tauwetter.',
      'Eisblitz',
      'Zerstört ein fremdes Iglu samt Tür. Ein Blitzableiter schützt davor.',
      'Blitzableiter',
      'Setze ihn auf dein Iglu. Er hält jeden Eisblitz ab.',
      'Tauwetter',
      'Schmilzt ein fremdes Iglu ohne Tür.',
      'Robbenklau',
      'Tausche einen eigenen Pinguin gegen einen dreckigeren.',
    ],
  },
  {
    name: 'BroRemote-Regal',
    lesen: () => BRO_SPIELE.map((g) => g.spieler),
    deutsch: [
      '2 Handys · App zu App',
      '2–4 Spieler · Solo mit Bots',
      '1–4 Spieler · Fernseher als Bahn',
      '1–4 Spieler · geteilter Fernseher',
    ],
  },
  {
    name: 'Spielstile der Kartteile',
    lesen: () => TEILE.map((teil) => teil.stil),
    deutsch: [
      'Ausgewogen',
      'Schwer und schnell, träge in Kurven',
      'Leicht und wendig',
      'Für lange Geraden',
      'Zieht kräftig an',
      'Ausgewogen',
      'Griffig im Anzug, wiegt mehr',
      'Schnell und kurvenfest, zäh beim Anfahren',
      'Flink, aber rutschig',
      'Ausgewogen',
      'Mehr Tempo, weniger Kurve',
      'Leicht und spritzig',
      'Kurvenstark',
    ],
  },
  {
    name: 'Figurensätze von BroChess',
    lesen: () => FIGURENSAETZE.map((s) => s.name),
    deutsch: ['Klassisch', 'Pinguine'],
  },
];

afterEach(() => setzeSprachwahl('de'));

describe('Tabellen folgen der Sprache', () => {
  it.each(TABELLEN)('$name: deutsch wie bisher, englisch übersetzt, Umschalten wirkt sofort', (tabelle) => {
    setzeSprachwahl('de');
    expect(tabelle.lesen()).toEqual(tabelle.deutsch);

    setzeSprachwahl('en');
    const englisch = tabelle.lesen();
    expect(englisch).toHaveLength(tabelle.deutsch.length);
    const uebrig = englisch.filter((text) => tabelle.deutsch.includes(text));
    expect(uebrig).toEqual(tabelle.gleich ?? []);
    // Ein fehlender Schlüssel stünde roh da („kart.stil.holz").
    expect(englisch.filter((text) => /^[a-z]+(\.[\w-]+)+$/.test(text))).toEqual([]);

    setzeSprachwahl('de');
    expect(tabelle.lesen()).toEqual(tabelle.deutsch);
  });

  it('ein Würfelglanz-Feld, das der Client nicht kennt, behält den Text vom Server', () => {
    setzeSprachwahl('en');
    const neu = { id: 'doppelpaar', name: 'Doppelpaar', hinweis: 'Zwei Paare' };
    expect(feldText(neu)).toEqual({ name: 'Doppelpaar', hinweis: 'Zwei Paare' });
  });
});

describe('Einzahl', () => {
  it.each([
    ['wuerfelglanz.best', 'Your personal best: 1 point', 'Your personal best: 2 points', 'Deine Bestleistung: 1 Punkte'],
    ['wuerfelglanz.punkte', 'point', 'points', 'Punkte'],
    ['wuerfelglanz.eintragen.knopf', 'Enter 1 point', 'Enter 2 points', '1 Punkte eintragen'],
    ['kegeln.ende.punkte', '1 point!', '2 points!', '1 Punkte!'],
  ])('%s: englisch mit eigener Einzahl, deutsch wie bisher', (key, eins, mehr, deutsch) => {
    setzeSprachwahl('en');
    expect(tn(key, 1)).toBe(eins);
    expect(tn(key, 2)).toBe(mehr);
    setzeSprachwahl('de');
    expect(tn(key, 1)).toBe(deutsch);
  });
});
