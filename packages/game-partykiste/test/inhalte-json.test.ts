/**
 * Die Inhalte als JSON (seit dem 22.09.2026, Entscheidung P4): Schema,
 * Altbestand, Dubletten, Metadaten der neuen Eintraege.
 *
 * Der Pruefer selbst steht in `src/inhalte/schema.ts` und laeuft auch im Build
 * (`werkzeug/inhalte-pruefen.mjs`). Hier steht, was er fangen MUSS — damit ihn
 * niemand beim naechsten Umbau stillschweigend nachsichtiger macht —, und was
 * ueber den einzelnen Katalog hinausgeht: der Vergleich mit dem Altbestand.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { ENTWEDER_ODER } from '../src/inhalte/entweder.js';
import { IDENTITAETEN } from '../src/inhalte/identitaeten.js';
import { IMPOSTER_WOERTER } from '../src/inhalte/imposter.js';
import { KATEGORIEN } from '../src/inhalte/kategorien.js';
import { MEHRHEITSFRAGEN } from '../src/inhalte/mehrheit.js';
import { NIEMALS_SPRUECHE } from '../src/inhalte/niemals.js';
import { QUIZ_FRAGEN } from '../src/inhalte/quiz.js';
import { SCHAETZ_FRAGEN } from '../src/inhalte/schaetzen.js';
import { AUFGABEN } from '../src/inhalte/wahrheitpflicht.js';
import { REGELKARTEN } from '../src/inhalte/regelkarten.js';
import { WER_EHER_SPRUECHE } from '../src/inhalte/wereher.js';
import { ZEHN_SEKUNDEN } from '../src/inhalte/zehnsekunden.js';
import { SKALEN } from '../src/inhalte/skalen.js';
import { ZEITSTRAHL } from '../src/inhalte/zeitstrahl.js';
import {
  IDENTITAETEN_OHNE_THEMA_BIS,
  KATALOGE,
  type KatalogName,
  kennungAn,
  ladeKatalog,
  normalisiere,
  pruefeKatalog,
  pruefeKennungen,
  vergleichsText,
} from '../src/inhalte/schema.js';
import { WER_BIN_ICH_THEMEN, type Inhalt } from '../src/inhalte/typen.js';
import { ALTBESTAND, ALTE_KENNUNGEN } from './altbestand/index.js';

const HEUTE: Readonly<Record<KatalogName, readonly Inhalt[]>> = {
  quiz: QUIZ_FRAGEN,
  imposter: IMPOSTER_WOERTER,
  identitaeten: IDENTITAETEN,
  niemals: NIEMALS_SPRUECHE,
  wereher: WER_EHER_SPRUECHE,
  schaetzen: SCHAETZ_FRAGEN,
  entweder: ENTWEDER_ODER,
  wahrheitpflicht: AUFGABEN,
  skalen: SKALEN,
  zeitstrahl: ZEITSTRAHL,
};

/** Die acht Kataloge mit Altbestand — die ersten acht; Skalen und Zeitstrahl kamen am 06.12.2026. */
const ALTE_KATALOGE = KATALOGE.filter((name) => ALTBESTAND[name] !== undefined);

/**
 * Ein Eintrag ohne `thema` und `stufe`. Beide setzt der Inhaltseinbau seit
 * dem 06.12.2026 am Altbestand NACH (Themen fuer Wer bin ich, Schwierigkeit
 * fuer Quiz und Schaetzen, die seitdem danach ausgewaehlt werden) — das ist
 * Pflege, kein Versehen, und ein Vergleich, der sie mitzaehlte, verlangte
 * jedes Mal die Abschrift hier mitzuziehen. Alles andere bleibt Feld fuer
 * Feld gleich.
 */
function ohneNachtraege(e: Inhalt | undefined): Record<string, unknown> | undefined {
  if (!e) return e;
  const { thema: _thema, stufe: _stufe, ...rest } = e as Inhalt & { thema?: unknown; stufe?: unknown };
  return rest;
}

/** Die Rohdatei, wie sie neben dem gebauten Modul liegt (tsc kopiert sie mit). */
function rohDatei(name: KatalogName): Record<string, unknown> {
  return JSON.parse(readFileSync(new URL(`../src/inhalte/daten/${name}.json`, import.meta.url), 'utf8'));
}

/** Die gestrichenen Kennungen aus dem Kopf der Datei. */
function entfernteKennungen(name: KatalogName): string[] {
  const e = rohDatei(name).entfernt;
  return Array.isArray(e) ? (e as string[]) : [];
}

/** Ein gueltiger Katalog mit zwei Eintraegen, an dem die Fehlerfaelle einzeln drehen. */
function gueltig(): { katalog: string; grenze: string; eintraege: Record<string, unknown>[] } {
  return {
    katalog: 'niemals',
    grenze: 'derb heisst pikant-erwachsen',
    eintraege: [
      { id: 'n001', text: 'Ich hab noch nie gezeltet.' },
      { id: 'n002', haerte: 2, paket: ['wg-abend'], text: 'Ich hab noch nie verschlafen.' },
    ],
  };
}

// ---------------------------------------------------------------------------
// Altbestand
// ---------------------------------------------------------------------------

test('der Altbestand sind 918 Eintraege in acht Katalogen', () => {
  /* Bis zum 06.12.2026 hiess das: KATALOGE sind genau die acht. Seitdem kommen
     Skalen und Zeitstrahl hinten dazu — ohne Altbestand, aber die acht alten
     stehen weiter vorn und vollstaendig. */
  assert.deepEqual([...ALTE_KATALOGE].sort(), Object.keys(ALTBESTAND).sort());
  assert.deepEqual(KATALOGE.slice(0, 8), ALTE_KATALOGE);
  const zahl = Object.values(ALTBESTAND).reduce((s, k) => s + k.length, 0);
  assert.equal(zahl, 918);
  assert.equal(ALTE_KENNUNGEN.size, 918);
});

test('jeder alte Eintrag steht Feld fuer Feld unveraendert an seiner alten Stelle — ausser er ist gestrichen', () => {
  for (const name of ALTE_KATALOGE) {
    /* Seit dem 27.09.2026 duerfen Eintraege gestrichen werden; ihre Kennung
       steht dann im Kopf unter "entfernt". Die uebrigen alten Eintraege
       stehen weiter vorn, in alter Reihenfolge, vor allem Neuen. */
    const entfernt = new Set(entfernteKennungen(name));
    const alt = (ALTBESTAND[name] ?? []).filter((e) => !entfernt.has(e.id));
    const heute = HEUTE[name];
    assert.ok(heute.length >= alt.length, `${name}: ${heute.length} Eintraege, vorher ${alt.length}`);
    alt.forEach((eintrag, stelle) => {
      /* deepStrictEqual prueft auch die Feldmenge: ein zusaetzliches, ein
         fehlendes oder ein umgetyptes Feld ("1" statt 1) bricht hier. */
      assert.deepStrictEqual(
        ohneNachtraege(heute[stelle]),
        ohneNachtraege(eintrag),
        `${name} Stelle ${stelle + 1} (${eintrag.id}) weicht ab`,
      );
    });
  }
});

// ---------------------------------------------------------------------------
// Schema
// ---------------------------------------------------------------------------

test('jeder Katalog besteht das Schema', () => {
  for (const name of KATALOGE) {
    assert.deepEqual(pruefeKatalog(name, rohDatei(name)), [], `${name}.json`);
  }
});

test('jede Datei traegt die Inhaltsgrenze im Kopf', () => {
  for (const name of KATALOGE) {
    const grenze = String(rohDatei(name).grenze);
    for (const teil of [
      'herabwuerdigend',
      'reale benannte Personen',
      'Minderjaehrige',
      'Gewalt',
      'Trinken',
      'ab 18',
      'docs/PARTYKISTE-INHALTE.md',
    ]) {
      assert.ok(grenze.includes(teil), `${name}.json: die Grenze nennt "${teil}" nicht`);
    }
  }
});

test('das Schema faengt jeden bekannten Fehler — und wirft dabei nie', () => {
  const faelle: [string, (k: ReturnType<typeof gueltig>) => unknown][] = [
    ['vertipptes Feld', (k) => ((k.eintraege[0]!['härte'] = 3), k)],
    ['Haerte 4', (k) => ((k.eintraege[0]!.haerte = 4), k)],
    ['Haerte als Text', (k) => ((k.eintraege[0]!.haerte = '2'), k)],
    ['unbekanntes Paket', (k) => ((k.eintraege[0]!.paket = ['silvester']), k)],
    ['leeres Paket', (k) => ((k.eintraege[0]!.paket = []), k)],
    ['Paket doppelt', (k) => ((k.eintraege[0]!.paket = ['jga', 'jga']), k)],
    ['minSitze 2', (k) => ((k.eintraege[0]!.minSitze = 2), k)],
    ['stufe ausserhalb von Quiz/Schaetzen', (k) => ((k.eintraege[0]!.stufe = 1), k)],
    ['Text fehlt', (k) => (delete k.eintraege[0]!.text, k)],
    ['Text leer', (k) => ((k.eintraege[0]!.text = '  '), k)],
    ['Kennung uebersprungen, ohne sie zu streichen', (k) => ((k.eintraege[1]!.id = 'n003'), k)],
    ['umsortiert', (k) => (k.eintraege.reverse(), k)],
    ['gestrichene Kennung neu vergeben', (k) => ({ ...k, entfernt: ['n002'] })],
    ['gestrichene Kennung doppelt', (k) => ((k.eintraege[1]!.id = 'n004'), { ...k, entfernt: ['n003', 'n003'] })],
    ['entfernt keine Liste', (k) => ({ ...k, entfernt: 'n003' })],
    ['entfernt mit fremdem Praefix', (k) => ((k.eintraege[1]!.id = 'n003'), { ...k, entfernt: ['w002'] })],
    ['Kennung ohne Nummer', (k) => ((k.eintraege[1]!.id = 'n02'), k)],
    ['Kennung doppelt', (k) => ((k.eintraege[1]!.id = 'n001'), k)],
    ['Dublette mit anderer Schreibung', (k) => ((k.eintraege[1]!.text = 'ICH hab noch nie   gezeltet!'), k)],
    ['Grenze fehlt', (k) => ({ ...k, grenze: undefined })],
    ['falscher Katalogname', (k) => ({ ...k, katalog: 'quiz' })],
    ['Eintraege keine Liste', (k) => ({ ...k, eintraege: {} })],
    ['Eintrag kein Objekt', (k) => ((k.eintraege[1] = 'n002' as never), k)],
    ['null', () => null],
    ['Text', () => 'eintraege'],
    ['Liste', () => []],
  ];
  for (const [was, drehe] of faelle) {
    const roh = drehe(gueltig());
    let fehler: string[] = [];
    assert.doesNotThrow(() => (fehler = pruefeKatalog('niemals', roh)), was);
    assert.ok(fehler.length > 0, `nicht erkannt: ${was}`);
    assert.throws(() => ladeKatalog('niemals', roh), /Inhaltskatalog niemals/, was);
  }
  assert.deepEqual(pruefeKatalog('niemals', gueltig()), [], 'der Ausgangsfall selbst ist gueltig');
  /* Eine gestrichene Kennung ist eine erlaubte Luecke — auch die letzte. */
  const mitLuecke = gueltig();
  mitLuecke.eintraege[1]!.id = 'n003';
  assert.deepEqual(pruefeKatalog('niemals', { ...mitLuecke, entfernt: ['n002'] }), [], 'Luecke mit entfernt');
  assert.deepEqual(pruefeKatalog('niemals', { ...gueltig(), entfernt: ['n003'] }), [], 'letzter Eintrag gestrichen');
});

test('pruefeKennungen: dieselbe Regel fuer die TS-Kataloge', () => {
  assert.deepEqual(pruefeKennungen('k', ['k001', 'k003'], ['k002']), []);
  assert.ok(pruefeKennungen('k', ['k001', 'k003']).length > 0, 'stille Luecke');
  assert.ok(pruefeKennungen('k', ['k001', 'k002'], ['k002']).length > 0, 'Wiederverwendung');
  assert.ok(pruefeKennungen('k', ['k002', 'k001']).length > 0, 'umsortiert');
  assert.ok(pruefeKennungen('kb', ['kb02', 'kb03']).length > 0, 'zweistellig ist nicht die Form');
});

test('das Schema kennt die Formen der einzelnen Kataloge', () => {
  const kopf = (katalog: string, e: Record<string, unknown>) => ({ katalog, grenze: 'x', eintraege: [e] });
  const falsch: [KatalogName, Record<string, unknown>, string][] = [
    ['quiz', { id: 'q001', frage: 'F?', antworten: ['a', 'b', 'c'], richtig: 0 }, 'drei Antworten'],
    ['quiz', { id: 'q001', frage: 'F?', antworten: ['a', 'b', 'c', 'A'], richtig: 0 }, 'zwei gleiche Antworten'],
    ['quiz', { id: 'q001', frage: 'F?', antworten: ['a', 'b', 'c', 'd'], richtig: 4 }, 'richtig 4'],
    ['quiz', { id: 'q001', frage: 'F?', antworten: ['a', 'b', 'c', 'd'], richtig: 0, stufe: 5 }, 'stufe 5'],
    ['schaetzen', { id: 's001', frage: 'F?', antwort: '12', einheit: 'Meter' }, 'Antwort als Text'],
    ['schaetzen', { id: 's001', frage: 'F?', antwort: Number.NaN, einheit: 'Meter' }, 'Antwort NaN'],
    ['entweder', { id: 'e001', a: 'Pizza', b: 'pizza' }, 'a gleich b'],
    ['imposter', { id: 'i001', wort: 'Pizza', hinweis: 'Pizza und Pasta' }, 'Hinweis verraet das Wort'],
    ['wahrheitpflicht', { id: 'a001', art: 'mutprobe', text: 'x' }, 'unbekannte Art'],
    ['identitaeten', { id: 'x001', name: 'Pumuckl' }, 'falsches Praefix'],
    /* Seit dem 06.12.2026: Themen, Skalen, Zeitstrahl. */
    ['identitaeten', { id: 'p001', name: 'Pumuckl', thema: 'comics' }, 'unbekanntes Thema'],
    ['identitaeten', { id: 'p001', name: 'Pumuckl', stufe: 1 }, 'stufe bei Wer bin ich'],
    ['skalen', { id: 'l001', links: 'Kalt', rechts: 'kalt!' }, 'links gleich rechts'],
    ['skalen', { id: 'l001', links: 'Kalt' }, 'rechts fehlt'],
    ['zeitstrahl', { id: 't001', text: 'Mauerfall', jahr: 1989.5, stufe: 1 }, 'Jahr keine ganze Zahl'],
    ['zeitstrahl', { id: 't001', text: 'Mauerfall', jahr: '1989', stufe: 1 }, 'Jahr als Text'],
    ['zeitstrahl', { id: 't001', text: 'Mauerfall', jahr: 1989, stufe: 4 }, 'stufe 4'],
  ];
  for (const [name, e, was] of falsch) {
    assert.ok(pruefeKatalog(name, kopf(name, e)).length > 0, `${name}: nicht erkannt — ${was}`);
  }
  /* Vertauschtes Paar ist dasselbe Paar. */
  const paar = { katalog: 'entweder', grenze: 'x', eintraege: [{ id: 'e001', a: 'Pizza', b: 'Pasta' }, { id: 'e002', a: 'Pasta', b: 'Pizza' }] };
  assert.ok(pruefeKatalog('entweder', paar).some((f) => f.includes('derselbe Text')));
  /* Derselbe Satz als Wahrheit und als Pflicht ist auch doppelt. */
  const wp = {
    katalog: 'wahrheitpflicht',
    grenze: 'x',
    eintraege: [{ id: 'a001', art: 'wahrheit', text: 'Sag was.' }, { id: 'a002', art: 'pflicht', text: 'Sag was' }],
  };
  assert.ok(pruefeKatalog('wahrheitpflicht', wp).some((f) => f.includes('derselbe Text')));
  /* Gespiegelte Skala ist dieselbe Skala. */
  const skala = { katalog: 'skalen', grenze: 'x', eintraege: [{ id: 'l001', links: 'Kalt', rechts: 'Heiß' }, { id: 'l002', links: 'Heiß', rechts: 'Kalt' }] };
  assert.ok(pruefeKatalog('skalen', skala).some((f) => f.includes('derselbe Text')));
});

test('Wer bin ich: thema ist im Altbestand optional, darueber Pflicht', () => {
  const kopf = (e: Record<string, unknown>[]) => ({ katalog: 'identitaeten', grenze: 'x', eintraege: e });
  const bis = IDENTITAETEN_OHNE_THEMA_BIS;
  const davor = Array.from({ length: bis }, (_, i) => ({ id: kennungAn('identitaeten', i), name: `Name ${i + 1}` }));
  /* Bis p371 geht es ohne Thema … */
  assert.deepEqual(pruefeKatalog('identitaeten', kopf(davor)), []);
  /* … der naechste braucht eins, */
  const ohne = { id: kennungAn('identitaeten', bis), name: 'Neuer Name' };
  assert.ok(pruefeKatalog('identitaeten', kopf([...davor, ohne])).some((f) => f.includes('thema fehlt')));
  /* und mit einem bekannten ist er gut. */
  const mit = { ...ohne, thema: WER_BIN_ICH_THEMEN[0].kennung };
  assert.deepEqual(pruefeKatalog('identitaeten', kopf([...davor, mit])), []);
  /* Ein Thema darf auch der Altbestand schon tragen. */
  assert.deepEqual(pruefeKatalog('identitaeten', kopf([{ ...davor[0]!, thema: 'sport' }, ...davor.slice(1)])), []);
});

// ---------------------------------------------------------------------------
// Ueber den ganzen Katalog
// ---------------------------------------------------------------------------

test('kein Katalog enthaelt denselben Text zweimal (normalisiert)', () => {
  for (const name of KATALOGE) {
    const gesehen = new Map<string, string>();
    const doppelt: string[] = [];
    for (const e of HEUTE[name]) {
      const v = vergleichsText(name, e);
      const frueher = gesehen.get(v);
      if (frueher) doppelt.push(`${frueher} = ${e.id}: ${v}`);
      else gesehen.set(v, e.id);
    }
    assert.deepEqual(doppelt, [], name);
  }
  assert.equal(normalisiere('  „Ich hab noch NIE…“ '), 'ich hab noch nie');
  assert.notEqual(normalisiere('Bär'), normalisiere('Bar'), 'Umlaute bleiben');
});

test('die Kennungen steigen in Katalogreihenfolge, Luecken nur ueber "entfernt", keine wird neu vergeben', () => {
  for (const name of KATALOGE) {
    const entfernt = entfernteKennungen(name);
    assert.deepEqual(pruefeKennungen(kennungAn(name, 0).slice(0, -3), HEUTE[name].map((e) => e.id), entfernt), [], name);
    /* Jede alte Kennung ist noch da oder gestrichen — keine verschwindet still. */
    const heute = new Set(HEUTE[name].map((e) => e.id));
    for (const e of ALTBESTAND[name] ?? []) {
      assert.ok(heute.has(e.id) !== entfernt.includes(e.id), `${name}: ${e.id} ist weder da noch gestrichen (oder beides)`);
    }
  }
});

test('jeder neue Eintrag traegt eine Haerte, Quiz, Schaetzen und Zeitstrahl auch eine Stufe', () => {
  /* Bis zum 27.09.2026 musste jeder neue Eintrag auch ein Paket tragen. Die
     Pruefung nach docs/PARTYKISTE-INHALTE.md hat Pakete nur vergeben, wo ein
     Eintrag wirklich zu einem Anlass gehoert; ohne Paket ist ein Eintrag
     Allgemeingut und spielt in jedem Paket mit (docs/PARTYKISTE.md,
     Metadaten). Ob ein Paket dann gueltig ist, prueft das Schema. */
  for (const name of KATALOGE) {
    for (const e of HEUTE[name]) {
      if (ALTE_KENNUNGEN.has(e.id)) continue;
      assert.ok(e.haerte === 1 || e.haerte === 2 || e.haerte === 3, `${e.id}: haerte fehlt`);
      if (name === 'quiz' || name === 'schaetzen' || name === 'zeitstrahl') {
        assert.ok('stufe' in e && [1, 2, 3].includes((e as { stufe?: number }).stufe ?? 0), `${e.id}: stufe fehlt`);
      }
    }
  }
});

/**
 * Wie viel jede Stufe braucht (docs/PARTYKISTE-INHALTE.md, "Wie viel es je
 * Stufe braucht"): Seit dem 27.09.2026 liefert jede Stufe nur ihre eigenen
 * Inhalte, also muss jede fuer sich einen Abend tragen. Bei Wahrheit oder
 * Pflicht gilt die Zahl je Art — beide ziehen aus eigenem Stapel.
 * Loest die bisherige Mischungsregel (60 % harmlos, 30 % pikant, 10 % derb
 * fuer neue Eintraege) ab: Mit ihr waere "derb" nie allein spielbar geworden.
 */
const ZIEL_JE_STUFE: Readonly<Record<KatalogName, readonly [number, number, number]>> = {
  niemals: [80, 80, 80],
  wereher: [80, 80, 80],
  wahrheitpflicht: [80, 80, 80],
  entweder: [50, 50, 50],
  imposter: [50, 50, 50],
  schaetzen: [50, 50, 50],
  quiz: [50, 50, 30],
  identitaeten: [50, 50, 30],
  /* Seit dem 06.12.2026, Ziel aus dem Auftrag fuer den Inhaltseinbau. */
  skalen: [120, 50, 40],
  /* Der Zeitstrahl zaehlt nach Schwierigkeit, nicht nach Haerte (eigener Test unten). */
  zeitstrahl: [0, 0, 0],
};

/**
 * Bekannte Luecken, bis Ersatz geprueft ist — je Stufe die Zahl, unter die es
 * nicht weiter sinken darf. Wer bin ich: Robin hat am 27.09.2026 vier der
 * vorgeschlagenen Rollen (zwei pikant, zwei derb) nicht uebernommen, danach
 * fehlen zwei pikante und zwei derbe Namen. Schaetzen: Die Vorpruefung hat
 * auf "derb" nur so viele Fragen mit eindeutig belegter Zahl geliefert, es
 * fehlen 20 (das Regelwerk erlaubt die 30 nur bei Wer bin ich, Kategorien
 * und Quiz). Sobald das Ziel erreicht ist, verlangt der Test, dass die
 * Ausnahme hier verschwindet. Seit dem Inhaltseinbau vom 06.12.2026 ist
 * keine Luecke mehr offen; die Liste bleibt fuer die naechste.
 */
const OFFEN_JE_STUFE: Partial<Record<KatalogName, readonly [number, number, number]>> = {};

/**
 * Seit dem 06.12.2026 waehlen Wer bin ich, Quiz und Schaetzen nach
 * Schwierigkeit aus (inhalte/schwierigkeit.ts); die Haerte ist dort nur noch
 * eine OBERGRENZE. Ein derber Tisch zieht also auch harmlose Namen und
 * Fragen — gezaehlt wird deshalb alles bis zur Stufe, nicht genau die Stufe.
 * Ohne das verlangte der Test 50 pikante Promi-Namen, die es nach den Regeln
 * (reale Personen sind harmlos) gar nicht geben darf.
 */
const HAERTE_ALS_OBERGRENZE: ReadonlySet<KatalogName> = new Set(['identitaeten', 'quiz', 'schaetzen']);

/**
 * Zeitstrahl: wie viel es je Schwierigkeit braucht (Ziel 400 insgesamt, je
 * Stufe 120). Die Schwierigkeit waehlt dort aus (inhalte/schwierigkeit.ts),
 * also muss jede Stufe einen Abend tragen; die Haerte ist meist harmlos.
 */
const ZEITSTRAHL_ZIEL = { gesamt: 400, jeStufe: [120, 120, 120] } as const;

test('Zeitstrahl: genug Ereignisse je Schwierigkeit, und jede Schwierigkeit kommt vor', () => {
  const zahl = [1, 2, 3].map((s) => ZEITSTRAHL.filter((e) => (e.stufe ?? 2) === s).length);
  assert.ok(ZEITSTRAHL.length >= ZEITSTRAHL_ZIEL.gesamt, `${ZEITSTRAHL.length} Ereignisse`);
  zahl.forEach((n, i) => assert.ok(n >= ZEITSTRAHL_ZIEL.jeStufe[i]!, `Schwierigkeit ${i + 1}: ${n}`));
});

test('jede Stufe traegt allein einen Abend — so viele Eintraege, wie das Regelwerk verlangt', () => {
  for (const name of KATALOGE) {
    const ziel = ZIEL_JE_STUFE[name];
    const offen = OFFEN_JE_STUFE[name];
    const arten = name === 'wahrheitpflicht' ? ['wahrheit', 'pflicht'] : [null];
    const zahlen = arten.map((art) =>
      [1, 2, 3].map(
        (h) => HEUTE[name].filter((e) => (HAERTE_ALS_OBERGRENZE.has(name) ? (e.haerte ?? 1) <= h : (e.haerte ?? 1) === h) && (art === null || (e as { art?: string }).art === art)).length,
      ),
    );
    for (const [i, art] of arten.entries()) {
      [0, 1, 2].forEach((s) => {
        const was = `${name}${art ? ` (${art})` : ''} Stufe ${s + 1}: ${zahlen[i]![s]}`;
        assert.ok(zahlen[i]![s]! >= (offen ?? ziel)[s]!, `${was}, Ziel ${ziel[s]}`);
      });
    }
    if (offen) {
      const erreicht = zahlen.every((z) => z.every((n, s) => n >= ziel[s]!));
      assert.ok(!erreicht, `${name}: das Ziel ist erreicht — OFFEN_JE_STUFE-Eintrag streichen`);
    }
  }
});

/**
 * Die App zeigt nur Stufe 1 und ist fuer Juengere freigegeben (Tom, 27.12.2026).
 * Ein einziger Bier-Eintrag auf "harmlos" stuende dort also vor Kindern — und
 * auffallen wuerde er erst Apple. Gesucht wird am Wortanfang oder -ende, damit
 * Schwein, Beutel und Drogerie durchgehen.
 */
const ALKOHOL = new RegExp(
  [
    '(?<!\\p{L})(alkohol|bier|schnaps|schnäps|wodka|whisk|cocktail|champagner|prosecco|tequila|aperol|mojito|grappa|absinth|martini|jägermeister|lillet|ballermann|oktoberfest|kneipe|promille|besoffen|betrunken|verkatert|sex and the city)',
    '(bier|(?<!sch)wein|likör|schnaps|kneipe|alkohol|cocktail)(?!\\p{L})',
    '(?<!\\p{L})(rum|gin|korn|pils|kölsch|altbier|sekt|maß|anstoßen|saufen|kiffen|bekifft|joint)(?!\\p{L})',
  ].join('|'),
  'iu',
);

/**
 * Bewusst harmlos, obwohl ein Wort anschlaegt: Essig und Weihnachtsgeschichte,
 * jeweils nur in einer falschen Antwort.
 */
const HARMLOS_TROTZDEM: ReadonlySet<string> = new Set([
  'q135', // Balsamico: "Apfelwein", "Reiswein"
  'q229', // Gaben der Heiligen Drei Koenige: "Brot, Wein und Salz"
  'q358', // Surimi: "ein Reiswein"
]);

test('Stufe 1 ist jugendfrei: kein Alkohol, kein Trinken, kein „Sex and the City"', () => {
  const treffer: string[] = [];
  const pruefe = (e: { id: string; haerte?: number }) => {
    if ((e.haerte ?? 1) !== 1 || HARMLOS_TROTZDEM.has(e.id)) return;
    const { id, haerte: _h, ...rest } = e as Record<string, unknown> & { id: string };
    const text = Object.values(rest).flat().join(' | ');
    /* "… ohne Alkohol" ist genau das, was die Stufe will. */
    const fund = ALKOHOL.exec(text.replace(/(Cocktails|Getränke) ohne Alkohol/g, ''));
    if (fund) treffer.push(`${id}: ${fund[0]} in "${text}"`);
  };
  for (const name of KATALOGE) HEUTE[name].forEach(pruefe);
  for (const liste of [KATEGORIEN, REGELKARTEN, ZEHN_SEKUNDEN, MEHRHEITSFRAGEN]) liste.forEach(pruefe);
  assert.deepEqual(treffer, []);
});
