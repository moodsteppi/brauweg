// @vitest-environment node
/**
 * Probe auf deutsche Reste im Englischen.
 *
 * `i18n.test.ts` sieht nur, ob ein Schlüssel DA ist. Wer eine deutsche Datei
 * kopiert und eine Zeile vergisst, bleibt dort grün — und am Bildschirm steht
 * mitten im Englischen ein deutscher Satz. Diese Probe liest die Texte selbst
 * und meldet drei Dinge:
 *
 * 1. wortgleich mit dem Deutschen und mehr als ein Wort lang,
 * 2. ein Zeichen, das es im Englischen nicht gibt (ä, ö, ü, ß),
 * 3. ein eindeutig deutsches Wort.
 *
 * Ein EINZELNES gleiches Wort meldet sie nicht: „Shop", „Code", „Normal",
 * „Pause" heißen in beiden Sprachen so, die Ausnahmeliste wäre länger als der
 * Nutzen. Ein vergessenes einzelnes Wort („Spieler") fängt nur Regel 3.
 */
import { describe, expect, it } from 'vitest';

import type { Bereiche } from './bereiche';
import { de } from './de';
import { en } from './en';

/**
 * Was im Englischen deutsch bzw. gleich bleiben soll — mit Grund. Der Begriff
 * wird vor dem Prüfen aus dem Text genommen, der Rest des Satzes bleibt also
 * geprüft: „Pflichtansage: auch im Solo" fiele trotz Ausnahme auf.
 * Groß- und Kleinschreibung zählt.
 */
const AUSNAHMEN: Readonly<Record<string, string>> = {
  // Namen
  'Flying Bro': 'Name des Spiels',
  'Bro Bluff': 'Name des Spiels',
  'Bro umschreibt': 'Name des Spiels (Kennung tabro), heißt in beiden Sprachen so',
  Würfelglanz: 'Name des Spiels',
  Göttingen: 'Ortsname (Kart-Strecke)',
  // Fachwörter, die der Spieler am Tisch so hört (Köpfe von en/doppelkopf.ts und en/regeln-doppelkopf.ts)
  'Team Re': 'Doppelkopf-Fachwort',
  'Team Kontra': 'Doppelkopf-Fachwort',
  Pflichtansage: 'Doppelkopf-Fachwort, an der Regel selbst erklärt',
  // Englische Begriffe, die das Deutsche übernommen hat
  'Grand Prix': 'heißt in beiden Sprachen so',
  "Texas Hold'em": 'heißt in beiden Sprachen so',
  'Season Pass': 'heißt in beiden Sprachen so',
  Blackjack: 'heißt in beiden Sprachen so',
  'Team Orange': 'Teamname im Umschreib-Spiel (tabro.ts), Orange heißt in beiden Sprachen so',
  // Wörter, die der Spieler genau so braucht
  'brauweg-spielen': 'unsere Webadresse',
};

/**
 * Eindeutig deutsche Wörter. Nicht hinein gehört, was auch ein englisches Wort
 * ist — „die", „war", „was", „hat", „den", „am", „in", „man", „so", „also",
 * „gut", „nun" —, sonst meldet die Probe richtiges Englisch.
 */
const DEUTSCHE_WOERTER = new Set(
  `
  und oder aber nicht kein keine keinen keiner nur noch schon auch sehr
  der das dem ein eine einen einem einer eines
  ich du er wir ihr sie es dich dir mich mir uns euch
  dein deine deinen deinem deiner mein meine meinen sein seine ihre ihren
  ist sind wird werden wurde wurden haben kann kannst können koennen muss musst darf darfst
  mit für fuer von vom zum zur zu auf aus bei beim nach über ueber unter ohne gegen durch um im ins bis seit
  wenn dann weil dass als wie wer wo hier jetzt heute gerade mehr alle alles jeder jede jedes
  runde runden karte karten spiel spiele spielen spieler tisch punkte zug stich trumpf sieg gewonnen verloren
  pinguin pinguine freunde einstellungen weiter zurück zurueck abbrechen spind
  `
    .trim()
    .split(/\s+/),
);

/** Wörter ab zwei Buchstaben; „Hold’em" und „All-in" sind je eines, `{lücken}` zählen nicht. */
function woerter(text: string): string[] {
  return (text.match(/\p{L}+(?:['’-]\p{L}+)*/gu) ?? []).filter((w) => w.length > 1);
}

function ohneAusnahmen(text: string, ausnahmen: readonly string[]): string {
  let rest = text.replace(/\{\w+\}/g, ' ');
  for (const a of ausnahmen) {
    // Nur als ganzes Wort: „Spinde" ist nicht „Spind".
    rest = rest.replace(new RegExp(`(?<!\\p{L})${a}(?!\\p{L})`, 'gu'), ' ');
  }
  return rest;
}

/** Deutsche Reste einer Sprache als lesbare Zeilen — leer heißt grün. */
function reste(bezug: Bereiche, sprache: Bereiche, ausnahmen: readonly string[]): string[] {
  const zeilen: string[] = [];
  for (const [bereich, texte] of Object.entries(sprache)) {
    for (const [key, text] of Object.entries(texte)) {
      const rest = ohneAusnahmen(text, ausnahmen);
      const gruende: string[] = [];
      if (text === bezug[bereich]?.[key] && woerter(rest).length > 1) gruende.push('wortgleich mit dem Deutschen');
      if (/[äöüß]/i.test(rest)) gruende.push('Umlaut oder ß');
      // Bindestrich-Wörter hier zerlegen, damit „Runde-Ende" nicht durchrutscht.
      const deutsch = woerter(rest)
        .flatMap((w) => w.split('-'))
        .filter((w) => DEUTSCHE_WOERTER.has(w.toLowerCase()));
      if (deutsch.length) gruende.push(`deutsches Wort: ${[...new Set(deutsch)].join(', ')}`);
      if (gruende.length) zeilen.push(`${bereich}: „${key}" = „${text}" (${gruende.join('; ')})`);
    }
  }
  return zeilen;
}

const AUSNAHME_LISTE = Object.keys(AUSNAHMEN);

describe('Deutsche Reste im Englischen', () => {
  it('kein englischer Text ist noch deutsch', () => {
    // Rot? Entweder übersetzen — oder, wenn das Wort deutsch bleiben soll, mit
    // Grund in AUSNAHMEN eintragen.
    expect(reste(de, en, AUSNAHME_LISTE)).toEqual([]);
  });

  it.each(AUSNAHME_LISTE)('die Ausnahme „%s" wird noch gebraucht', (begriff) => {
    // Sonst wächst die Liste nur, und eine alte Zeile verdeckt später einen echten Rest.
    const ohneDiese = AUSNAHME_LISTE.filter((a) => a !== begriff);
    expect(reste(de, en, ohneDiese).length).toBeGreaterThan(reste(de, en, AUSNAHME_LISTE).length);
  });

  it('findet wortgleiche Texte, Umlaute und deutsche Wörter', () => {
    const bezug = { a: { gleich: 'Bluff & Tricks', umlaut: 'Größe', wort: 'Du gewinnst nicht' } };
    const fremd = { a: { gleich: 'Bluff & Tricks', umlaut: 'Size: Größe', wort: 'You win nicht' } };
    expect(reste(bezug, fremd, [])).toEqual([
      'a: „gleich" = „Bluff & Tricks" (wortgleich mit dem Deutschen)',
      'a: „umlaut" = „Size: Größe" (Umlaut oder ß)',
      'a: „wort" = „You win nicht" (deutsches Wort: nicht)',
    ]);
  });

  it('meldet weder Lückennamen noch einzelne gleiche Wörter noch englische Doppelgänger', () => {
    const bezug = { a: { luecke: '{spiel} von {von}', einzeln: 'Shop', masse: '{h} h {m} min', satz: 'x' } };
    const fremd = {
      a: { luecke: '{spiel} of {von}', einzeln: 'Shop', masse: '{h} h {m} min', satz: 'The die was in a war den' },
    };
    expect(reste(bezug, fremd, [])).toEqual([]);
  });

  it('eine Ausnahme deckt nur ihren Begriff, nicht den Satz darum herum', () => {
    const bezug = { a: { x: 'Armut: Karten nehmen' } };
    expect(reste(bezug, { a: { x: 'Armut: Karten nehmen' } }, ['Armut'])).toEqual([
      'a: „x" = „Armut: Karten nehmen" (wortgleich mit dem Deutschen; deutsches Wort: Karten)',
    ]);
    expect(reste(bezug, { a: { x: 'Armut: take cards' } }, ['Armut'])).toEqual([]);
  });
});
