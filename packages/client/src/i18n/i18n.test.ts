/**
 * Probe der Sprachgrundlage.
 *
 * Deutsch ist die Bezugssprache. Die Regel, Bereich für Bereich:
 *
 * - Gibt es `<sprache>/<bereich>.ts`, muss sie gegen `de/<bereich>.ts`
 *   vollständig sein: Ein fehlender, überzähliger oder leerer Schlüssel macht
 *   die Probe rot. Sonst stünde in ihr still ein deutscher Satz (Rückfall in
 *   `t()`), und niemand merkte es, der nur Deutsch prüft.
 * - Steht die Sprache in `VOLLSTAENDIG_VERLANGT` (Englisch), ist auch eine
 *   fehlende Datei rot: Ein neuer deutscher Bereich kommt nur zusammen mit
 *   seinem englischen.
 * - Bei einer Sprache, die dort nicht steht, ist ein Bereich ohne Datei offen.
 *   Die Probe nennt ihn (je Bereich eine `todo`-Zeile), wird aber nicht rot.
 *
 * Ob ein vorhandener Text wirklich übersetzt ist, prüft
 * `deutsche-reste.test.ts`.
 */
import { afterEach, describe, expect, it } from 'vitest';

import { bereicheAus, type Bereiche } from './bereiche';
import { de } from './de';
import { en } from './en';
import {
  aktiveSprache,
  cardLabel,
  cardName,
  rankLabel,
  setzeSprachwahl,
  sprachwahl,
  suitName,
  t,
} from '.';
import { SPRACHEN, erkenneSprache, type Sprache } from './sprachen';
import { ersterText } from './woerterbuch';

const WOERTERBUECHER: Record<Sprache, Bereiche> = { de, en };

/**
 * Sprachen, in denen JEDER Bereich da sein muss. Englisch gehört dazu, weil es
 * die Vorgabe für alle ist, deren Gerätesprache wir nicht haben: Fehlte dort
 * ein Bereich, stünde bei ihnen Deutsch. Eine neue Sprache kommt erst in die
 * Liste, wenn sie fertig übersetzt ist.
 */
const VOLLSTAENDIG_VERLANGT: readonly Sprache[] = ['en'];

/** Bereiche, die es im Deutschen gibt, in der Sprache aber (noch) nicht. */
function offeneBereiche(bezug: Bereiche, sprache: Bereiche): string[] {
  return Object.keys(bezug).filter((b) => !(b in sprache));
}

/**
 * Unterschiede einer Sprache zum Deutschen, als lesbare Zeilen — leer heißt
 * grün. Herausgelöst, damit die Probe an Beispielen zeigen kann, dass sie
 * findet, was sie finden soll (unten).
 */
function befunde(bezug: Bereiche, sprache: Bereiche, vollstaendig: boolean): string[] {
  const zeilen: string[] = [];
  for (const bereich of Object.keys(sprache)) {
    if (!(bereich in bezug)) zeilen.push(`Bereich „${bereich}" gibt es im Deutschen nicht`);
  }
  for (const [bereich, deutsch] of Object.entries(bezug)) {
    const fremd = sprache[bereich];
    if (!fremd) {
      if (vollstaendig) zeilen.push(`${bereich}: Datei fehlt`);
      continue;
    }
    for (const k of Object.keys(deutsch)) if (!(k in fremd)) zeilen.push(`${bereich}: „${k}" fehlt`);
    for (const k of Object.keys(fremd)) if (!(k in deutsch)) zeilen.push(`${bereich}: „${k}" gibt es im Deutschen nicht`);
    for (const [k, v] of Object.entries(fremd)) if (!v.trim()) zeilen.push(`${bereich}: „${k}" ist leer`);
  }
  return zeilen;
}

describe('Wörterbücher', () => {
  it.each(SPRACHEN)('%s: jeder vorhandene Bereich ist gegen Deutsch vollständig', (sprache) => {
    const verlangt = VOLLSTAENDIG_VERLANGT.includes(sprache);
    expect(befunde(de, WOERTERBUECHER[sprache], verlangt)).toEqual([]);
  });

  // Offene Bereiche einer Sprache in Arbeit sichtbar machen, ohne rot zu
  // werden: je einer eine Zeile im Bericht („todo"). Verlangte Sprachen meldet
  // schon die Probe darüber.
  for (const sprache of SPRACHEN.filter((s) => !VOLLSTAENDIG_VERLANGT.includes(s))) {
    for (const bereich of offeneBereiche(de, WOERTERBUECHER[sprache])) {
      it.todo(`${sprache}: Bereich „${bereich}" ist noch nicht übersetzt (${sprache}/${bereich}.ts fehlt)`);
    }
  }

  it('Englisch hat die Sprachwahl schon vollständig', () => {
    // Die Grundlage bringt genau diesen Bereich mit; fiele er weg, stünde der
    // Schalter auf Deutsch da, obwohl Englisch gewählt ist.
    expect(en.sprache).toBeDefined();
  });

  it('die Probe findet einen fehlenden Schlüssel in einer vorhandenen Datei', () => {
    const bezug = { sprache: { 'sprache.titel': 'Sprache', 'sprache.auto': 'Automatisch' } };
    const luecke = { sprache: { 'sprache.titel': 'Language' } };
    expect(befunde(bezug, luecke, false)).toEqual(['sprache: „sprache.auto" fehlt']);
  });

  it('die Probe findet überzählige und leere Schlüssel und unbekannte Bereiche', () => {
    const bezug = { sprache: { 'sprache.titel': 'Sprache' } };
    const fremd = { sprache: { 'sprache.titel': ' ', 'sprache.alt': 'Old' }, golff: { x: 'y' } };
    expect(befunde(bezug, fremd, false)).toEqual([
      'Bereich „golff" gibt es im Deutschen nicht',
      'sprache: „sprache.alt" gibt es im Deutschen nicht',
      'sprache: „sprache.titel" ist leer',
    ]);
  });

  it('ein fehlender Bereich ist offen — und erst mit VOLLSTAENDIG_VERLANGT rot', () => {
    const bezug = { sprache: { 'sprache.titel': 'Sprache' }, golf: { 'golf.par': 'Par' } };
    const halb = { sprache: { 'sprache.titel': 'Language' } };
    expect(befunde(bezug, halb, false)).toEqual([]);
    expect(offeneBereiche(bezug, halb)).toEqual(['golf']);
    expect(befunde(bezug, halb, true)).toEqual(['golf: Datei fehlt']);
  });

  it('Bereiche werden aus den Dateien eingesammelt, nicht aufgezählt', () => {
    // Stichproben aus beiden Arten: ein alter Bereich und ein zerlegter.
    expect(Object.keys(de)).toEqual(expect.arrayContaining(['fehler', 'regeln-golf', 'karten-zauberer']));
    // index.ts ist kein Bereich.
    expect(de).not.toHaveProperty('index');
    expect(
      bereicheAus({ './a/golf.ts': { default: { 'golf.x': 'X' } } }),
    ).toEqual({ golf: { 'golf.x': 'X' } });
  });

  it('eine Datei ohne export default fällt laut auf, nicht still aus dem Wörterbuch', () => {
    expect(() => bereicheAus({ './de/golf.ts': {} })).toThrow(/golf/);
  });

  it('kein Schlüssel steht in zwei Bereichen derselben Sprache', () => {
    // Beim Zusammenlegen gewönne still der spätere Bereich.
    for (const sprache of SPRACHEN) {
      const gesehen = new Map<string, string>();
      for (const [bereich, woerter] of Object.entries(WOERTERBUECHER[sprache])) {
        for (const k of Object.keys(woerter)) {
          expect(gesehen.get(k), `${sprache}: ${k} steht in ${gesehen.get(k)} und ${bereich}`).toBeUndefined();
          gesehen.set(k, bereich);
        }
      }
    }
  });

  it('Sprachnamen gibt es für jede Sprache der Liste', () => {
    for (const s of SPRACHEN) expect(de.sprache?.[`sprache.name.${s}`]).toBeTruthy();
  });
});

describe('Erkennung', () => {
  it('nimmt die erste Gerätesprache, die in der Liste steht', () => {
    expect(erkenneSprache(['fr-FR', 'de-AT', 'en'])).toBe('de');
    expect(erkenneSprache(['en-GB', 'de-DE'])).toBe('en');
    expect(erkenneSprache(['DE_ch'])).toBe('de');
  });

  it('fällt ohne passende Sprache auf Englisch', () => {
    expect(erkenneSprache(['fr-FR', 'it'])).toBe('en');
    expect(erkenneSprache([])).toBe('en');
  });
});

describe('t() und Umschalten', () => {
  afterEach(() => setzeSprachwahl('de'));

  it('zeigt die gewählte Sprache und springt ohne Neuladen um', () => {
    setzeSprachwahl('de');
    expect(t('sprache.titel')).toBe('Sprache');
    setzeSprachwahl('en');
    expect(aktiveSprache()).toBe('en');
    expect(t('sprache.titel')).toBe('Language');
  });

  it('Rückfall je Schlüssel: fehlt er im Englischen, gilt Deutsch, sonst der Schlüssel', () => {
    // Künstliche Wörterbücher: Im echten Englisch gibt es keine Lücke, an der
    // sich der Rückfall zeigen ließe.
    const englisch = { 'probe.beide': 'Both' };
    const deutsch = { 'probe.beide': 'Beide', 'probe.nurDeutsch': 'Nur Deutsch' };
    expect(ersterText('probe.beide', [englisch, deutsch])).toBe('Both');
    expect(ersterText('probe.nurDeutsch', [englisch, deutsch])).toBe('Nur Deutsch');
    expect(ersterText('probe.keins', [englisch, deutsch])).toBeUndefined();
    setzeSprachwahl('en');
    expect(t('gibt.es.nicht')).toBe('gibt.es.nicht');
  });

  it('die zerlegten Regel-Bereiche kommen in t() an', () => {
    setzeSprachwahl('de');
    expect(t('ruleset.golf.kursUnbekannt')).toBe('Diesen Kurs gibt es nicht.');
    expect(t('regel.bock')).toBe('Bockrunden');
    expect(t('ruleset.PFLICHTSOLO_ROUNDS')).toBe('Für ein Pflichtsolo je Spieler reichen die Runden nicht.');
  });

  it('Automatisch folgt dem Gerät und merkt sich die Wahl im Gerät', () => {
    setzeSprachwahl('auto');
    expect(sprachwahl()).toBe('auto');
    // vitest.setup.ts stellt das Gerät auf Deutsch (jsdom selbst meldet en-US).
    expect(aktiveSprache()).toBe(erkenneSprache(navigator.languages));
    expect(localStorage.getItem('brauweg.sprache')).toBeNull();
    setzeSprachwahl('en');
    expect(localStorage.getItem('brauweg.sprache')).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('Karten-Helfer behalten auf Deutsch ihren Wortlaut', () => {
    setzeSprachwahl('de');
    expect(cardName({ suit: 'C', rank: 'Q' })).toBe('Kreuz Dame');
    expect(cardName({ suit: 'Z', rank: '' })).toBe('Zauberer');
    expect(cardLabel({ suit: 'H', rank: 'J' })).toBe('♥B');
    expect(cardLabel({ suit: 'N', rank: '' })).toBe('N');
    expect(rankLabel('T')).toBe('10');
    expect(rankLabel('7')).toBe('7');
    expect(suitName('D')).toBe('Karo');
    expect(suitName(null)).toBeNull();
  });
});
