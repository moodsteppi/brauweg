/**
 * Die Texte des Kerns von BroLegends in beiden Sprachen: Fähigkeiten, Elemente, Auto-Angriffe, Zustände, Gegenstände,
 * Wirkarten und was `karteninfo.ts` daraus zusammensetzt.
 *
 * `deutsch.json` hält den deutschen Wortlaut Zeichen für Zeichen fest, so wie er vor den Sprachen am Bildschirm stand
 * (danach bewusst berichtigte Sätze stehen schon in der neuen Fassung). Wer einen Satz oder eine Zahl ändern WILL,
 * ändert die Zeile dort mit.
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import de from '../../../i18n/de/brolegends-kern';
import en from '../../../i18n/en/brolegends-kern';
import { AUTOANGRIFFE } from '../kern/autoangriff';
import { ANZAHL, BEGLEITER } from '../kern/begleiter';
import { ELEMENTE, ELEMENT_REIHE, bonusText } from '../kern/elemente';
import { FAEHIGKEITEN, PLATZ_NAMEN, ZUSTAENDE, ZUSTAND_REIHE, beschreibe, faehigkeitPer } from '../kern/faehigkeiten';
import { AKTIV, GEGENSTAENDE, PASSIV, WERT_GRENZE, WERT_INFO, WERT_REIHE, postenWozu } from '../kern/laden';
import { WIRKARTEN, WIRKART_REIHE, zahlart } from '../kern/wirkarten';
import { ziffern } from '../kern/texte';
import { EILE_FAKTOR, FEUER_DAUER, KAISER_DAUER, KOMBO, RUTSCH_DAUER, RUTSCH_TEMPO, SAUG_REISST, SCHILD_DAUER, SCHWACH_FAKTOR, STURM, WAND_DAUER, WUND_DAUER, WUND_FAKTOR, tempoVon } from '../kern/welt';
import { bestand as rohbestand } from './bestand';
import deutsch from './deutsch.json';

/** Deutsch im Englischen: Umlaute, die häufigsten Wörter und die Fachwörter aus diesen Texten. */
const DEUTSCH =
  /[äöüß„]|\b(der|das|dem|und|oder|ein|eine|einen|einer|ist|sind|nicht|mit|für|von|vom|zum|zur|auf|bei|je|alle|jede|jeder|jedes|dich|dir|du|dein|deine|deiner|deinen|wer|wen|wo|wird|nimmt|macht|heilt|trifft|Treffer|Getroffene|Schaden|Leben|Angriff|Tempo|Rang|Schild|Gegner|Turm|Kombo|Heilung|Abklingzeit|Wirkzeit|Reichweite|sofort|selbst|Auslösen|Passiv|nah|kurz|mittel|weit|Erste|Zweite|Dritte|Eis|Feuer|Blitz|Tier|Erde|Dunkel|Stumm|Schwach|Brennt|Geladen|Nahkampf|Attacke)\b/;

/** Das geschützte Leerzeichen zwischen Zahl und Einheit liest sich wie ein gewöhnliches; hier zählt der Wortlaut. */
const lesbar = (text: string): string => text.replaceAll('\u00a0', ' ');
const bestand = (): Record<string, string> => Object.fromEntries(Object.entries(rohbestand()).map(([k, x]) => [k, lesbar(x)]));

beforeEach(() => setzeSprachwahl('de'));
afterEach(() => setzeSprachwahl('de'));

describe('Deutsch', () => {
  it('steht Zeichen für Zeichen wie vor den Sprachen da', () => {
    expect(bestand()).toEqual(deutsch);
  });
});

describe('Zahl und Einheit', () => {
  it.each(['de', 'en'] as const)('stehen in den Sätzen des Kerns immer in einer Zeile (%s)', (sprache) => {
    setzeSprachwahl(sprache);
    const saetze = [...FAEHIGKEITEN.map((f) => beschreibe(f, 1)), ...ZUSTAND_REIHE.map((z) => ZUSTAENDE[z].text), ...ELEMENT_REIHE.map((e) => bonusText(e, 6)), ...GEGENSTAENDE.flatMap((g) => [g.passiv?.text ?? '', g.aktiv?.text ?? ''])];
    expect(saetze.filter((s) => /\d\u00a0s/.test(s)).length).toBeGreaterThan(10);
    expect(saetze.filter((s) => /\d (s|m|%)(?!\p{L})/u.test(s))).toEqual([]);
  });
});

describe('Englisch', () => {
  it('ist an jeder Stelle da, ohne deutsche Reste, rohe Schlüssel und offene Lücken', () => {
    const vorher = bestand();
    setzeSprachwahl('en');
    const jetzt = bestand();
    expect(Object.keys(jetzt)).toEqual(Object.keys(vorher));
    const fehler: string[] = [];
    for (const [stelle, text] of Object.entries(jetzt)) {
      // `zahlart` ist eine Kennung, und auf Stufe 0 und 1 hat ein Element keinen Bonus.
      if (stelle.endsWith('.zahlart') || (vorher[stelle] === '' && text === '')) continue;
      if (text.trim() === '') fehler.push(`${stelle}: leer`);
      if (DEUTSCH.test(text)) fehler.push(`${stelle}: ${text.match(DEUTSCH)?.[0]} — ${text}`);
      if (/brolegends\.|undefined|NaN|[{}]/.test(text)) fehler.push(`${stelle}: ${text}`);
      // Kommazahl oder „12 %": deutsche Schreibweise.
      if (/\d,\d|\d %/.test(text)) fehler.push(`${stelle}: Zahl — ${text}`);
      if (/[’‘“”]/.test(text)) fehler.push(`${stelle}: Anführung — ${text}`);
    }
    expect(fehler).toEqual([]);
  });

  it('nennt nichts doppelt, was nebeneinander steht', () => {
    setzeSprachwahl('en');
    for (const namen of [FAEHIGKEITEN.map((f) => f.name), GEGENSTAENDE.map((g) => g.name), WIRKART_REIHE.map((w) => WIRKARTEN[w].wort), ZUSTAND_REIHE.map((z) => ZUSTAENDE[z].wort), ELEMENT_REIHE.map((e) => ELEMENTE[e].name), ELEMENT_REIHE.map((e) => AUTOANGRIFFE[e].name), WERT_REIHE.map((k) => WERT_INFO[k].name)]) {
      expect(new Set(namen).size).toBe(namen.length);
    }
  });

  it('schreibt Zahlen englisch', () => {
    setzeSprachwahl('en');
    expect(lesbar(beschreibe(faehigkeitPer('frostschock')!, 2))).toBe('Freezes one enemy: stunned for 1.3 s and 160 damage. Combo: Meteor and Avalanche hit frozen targets harder.');
    expect(bonusText('feuer', 2)).toBe('+15% ability damage, +5 magic resist');
  });
});

describe('Sprachwechsel im Spiel', () => {
  it('wirkt an Einträgen, die schon in der Hand liegen', () => {
    const f = faehigkeitPer('schneeball')!;
    const g = GEGENSTAENDE.find((x) => x.id === 'engel')!;
    const lies = (): string[] => [f.name, f.text, ELEMENTE.eis.name, AUTOANGRIFFE.eis.text, ZUSTAENDE.betaeubt.wort, WIRKARTEN.betaeubt.text, WERT_INFO.leben.name, g.name, g.passiv!.name, g.aktiv!.text, PLATZ_NAMEN[0]!, postenWozu()];
    const deutschVorher = lies();
    setzeSprachwahl('en');
    const englisch = lies();
    expect(englisch.slice(0, 1)).toEqual(['Snowball']);
    englisch.forEach((text, i) => expect(text).not.toBe(deutschVorher[i]));
    setzeSprachwahl('de');
    expect(lies()).toEqual(deutschVorher);
  });

  it('lässt Kennungen und Zahlen stehen', () => {
    const roh = (): string => JSON.stringify([FAEHIGKEITEN, GEGENSTAENDE, AUTOANGRIFFE], (k, v: unknown) => (['name', 'text', 'kurz', 'wozu'].includes(k) ? undefined : v));
    const vorher = roh();
    setzeSprachwahl('en');
    expect(roh()).toBe(vorher);
  });
});

describe('Wörterbuch', () => {
  /** Schlüssel, die der Code aus Kennungen zusammensetzt. */
  const zusammengesetzt = [
    ...FAEHIGKEITEN.flatMap((f) => [`faehigkeit.${f.id}.name`, `faehigkeit.${f.id}.text`]),
    ...ZUSTAND_REIHE.flatMap((z) => [`zustand.${z}.wort`, `zustand.${z}.text`]),
    ...ELEMENT_REIHE.flatMap((e) => [`element.${e}.name`, `element.${e}.kurz`, `auto.${e}.name`, `auto.${e}.kurz`, `auto.${e}.text`]),
    ...WERT_REIHE.flatMap((k) => [`wert.${k}.name`, `wert.${k}.text`]),
    ...GEGENSTAENDE.flatMap((g) => ['name', 'wozu', ...(g.passiv ? ['passiv.name', 'passiv.text'] : []), ...(g.aktiv ? ['aktiv.name', 'aktiv.text'] : [])].map((x) => `ware.${g.id}.${x}`)),
    ...WIRKART_REIHE.map((w) => `wirkart.${w}.wort`),
    // Wo die Marke ein Zustand ist, kommt der Satz von dort.
    ...WIRKART_REIHE.filter((w) => !['betaeubt', 'wurzel', 'stumm', 'schwach', 'wund', 'unsichtbar'].includes(w)).map((w) => `wirkart.${w}.text`),
  ].map((k) => `brolegends.kern.${k}`);
  const quellen = import.meta.glob<string>(['../kern/*.ts', '../karteninfo.ts'], { query: '?raw', import: 'default', eager: true });
  const fest = Object.values(quellen).flatMap((q) => [...q.matchAll(/'(brolegends\.kern\.[\w.]+)'/g)].map((m) => m[1]!));

  it('hat jeden Schlüssel in beiden Sprachen und keinen übrig', () => {
    const gebraucht = [...new Set([...zusammengesetzt, ...fest])].sort();
    expect(fest.length).toBeGreaterThan(40);
    expect(Object.keys(de).sort()).toEqual(gebraucht);
    expect(Object.keys(en).sort()).toEqual(gebraucht);
  });
});

describe('Was die Texte über das Spiel sagen', () => {
  it('die Zahlart passt zum deutschen Satz', () => {
    for (const f of FAEHIGKEITEN) {
      const soll = f.schaden[0] <= 0 || !f.text.includes('{s}') ? 'keine' : /heil\S*( dich)?( \S+)? um \{s\}/.test(f.text) ? 'heilung' : /\{s\} \S*[Ss]chaden je Sekunde/.test(f.text) ? 'jeSekunde' : 'schaden';
      expect(zahlart(f), f.id).toBe(soll);
    }
  });

  /** Stehen in kern/welt.ts nur als bloße Zahl im Ablauf; zu vergleichen ist da nichts. */
  const UNGEPRUEFT = ['zap.stun', 'meteor.brand', 'halsschwung.langsam', 'galopp.langsam', 'riesenpanda.langsam', 'wurzelgriff.schwach'];
  const mehr = (faktor: number): number => Math.round((faktor - 1) * 100);

  it(`die festen Zahlen im Satz sind die, mit denen die Welt rechnet (nicht geprüft: ${UNGEPRUEFT.join(', ')} und das 1 % je Punkt Zauberstärke)`, () => {
    const geprueft: Record<string, number> = {
      'feuerfeld.dauer': FEUER_DAUER,
      'eiswand.dauer': WAND_DAUER,
      'rutscher.dauer': RUTSCH_DAUER,
      'meteor.mehr': mehr(KOMBO.eisAufGefroren),
      'lawine.mehr': mehr(KOMBO.eisAufGefroren),
      'kaiser.dauer': KAISER_DAUER,
      'donnerspeer.wund': WUND_DAUER,
      'galopp.mehr': mehr(EILE_FAKTOR),
      'bambussnack.dauer': SCHILD_DAUER,
      'riesenpanda.dauer': KAISER_DAUER,
      'wirbelsturm.sog': STURM.dauer,
      'seelenstrahl.weit': SAUG_REISST,
      'wurzelbrut.dauer': BEGLEITER.krabbe.dauer,
      'irrlichter.brand': BEGLEITER.irrlicht.brand,
    };
    const imSatz = Object.fromEntries(FAEHIGKEITEN.flatMap((f) => Object.entries(f.zahlen ?? {}).map(([k, x]) => [`${f.id}.${k}`, x])));
    // Kommt eine Zahl dazu, muss sie in eine der beiden Listen.
    expect(Object.keys(imSatz).sort()).toEqual([...Object.keys(geprueft), ...UNGEPRUEFT].sort());
    for (const [k, x] of Object.entries(geprueft)) expect(imSatz[k], k).toBe(x);

    expect(faehigkeitPer('blitz')!.wert[0]).toBe(mehr(KOMBO.blitzAufGeladen));
    expect(faehigkeitPer('rutscher')!.weg).toBe(RUTSCH_DAUER * RUTSCH_TEMPO);
    expect(lesbar(ZUSTAENDE.schwach.text)).toContain(`${-mehr(SCHWACH_FAKTOR)} %`);
    expect(lesbar(ZUSTAENDE.wund.text)).toContain(`${mehr(WUND_FAKTOR)} %`);
    expect(lesbar(ZUSTAENDE.steinform.text)).toContain(`${-mehr(AKTIV.fels.durchlass)} %`);
    expect(lesbar(ZUSTAENDE.langsam.text)).toContain(`${-mehr(tempoVon({ langsam: 1, kalt: 0, kaltUhr: 0 }, 1))} %`);
    expect(lesbar(WERT_INFO.tempo.text)).toContain(`${WERT_GRENZE.tempo} %`);
    expect(lesbar(WERT_INFO.lebensraub.text)).toContain(`${WERT_GRENZE.lebensraub} %`);
  });

  it('Zahlen, die als Wort im Satz stehen, stimmen in beiden Sprachen: jede dritte, das Anderthalbfache, die Anzahl der Begleiter', () => {
    const ware = (id: string): (typeof GEGENSTAENDE)[number] => GEGENSTAENDE.find((g) => g.id === id)!;
    // Ändert sich hier eine Zahl, muss auch das Wort in den Sätzen darunter mit.
    expect(PASSIV.entladung.jede).toBe(3);
    expect(AKTIV.beben.faktor).toBe(1.5);
    expect(ANZAHL).toEqual({ wurzelbrut: 3, moewen: 3, krabbennest: 2, irrlichter: 3 });
    const saetze = (): string[] => [ware('donnerklinge').passiv!.text, ware('riesenmorgenstern').aktiv!.text, faehigkeitPer('wurzelbrut')!.text, faehigkeitPer('moewen')!.text, faehigkeitPer('irrlichter')!.text, ware('krabbennest').wozu, ware('krabbennest').aktiv!.text];
    const pruefe = (worte: readonly string[]): void => saetze().forEach((satz, n) => expect(satz).toContain(worte[n]!));
    pruefe(['Jede dritte', 'das Anderthalbfache', 'drei Holzkrabben', 'Drei Möwen', 'Drei Irrlichter', 'zwei Holzkrabben', 'Zwei Holzkrabben']);
    setzeSprachwahl('en');
    pruefe(['Every third', 'one and a half times', 'three wood crabs', 'Three seagulls', 'Three wisps', 'two wood crabs', 'Two wood crabs']);
  });

  it('merkt sich geschriebene Zahlen je Sprache', () => {
    expect([ziffern(0.72), ziffern(1000)]).toEqual(['0,72', '1000']);
    setzeSprachwahl('en');
    expect([ziffern(0.72), ziffern(1000)]).toEqual(['0.72', '1000']);
    setzeSprachwahl('de');
    expect(ziffern(0.72)).toBe('0,72');
  });
});
