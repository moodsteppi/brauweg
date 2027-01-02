/**
 * Die Texte der App-Huellen — deutsch und englisch, geprueft ohne Xcode und
 * ohne Android-SDK.
 *
 * Ein vergessener Schluessel faellt sonst erst am Geraet auf, und dort leise:
 * iOS zeigt dann den deutschen Schluessel, Android den englischen Text, und
 * der Client den deutschen Satz aus der Bruecke. Gelesen werden deshalb die
 * Quellen: Jeder uebersetzte Text im Swift-Code steht im Katalog, jede Kennung
 * der Netzmeldungen im Woerterbuch des Clients, und alle waehlen unter
 * denselben Sprachen.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SPRACHEN } from '../src/sprache.js';

// Aus packages/server/dist/test in die Wurzel des Repos.
const WURZEL = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const SWIFT = 'apps/ios/Brauweg';
const ANDROID = 'apps/android/app';
const KOTLIN = `${ANDROID}/src/main/java/de/brauweg/app`;

const lies = (pfad: string): string => readFileSync(join(WURZEL, pfad), 'utf8').replace(/\r\n/g, '\n');
const sortiert = (menge: Iterable<string>): string[] => [...new Set(menge)].sort();
const treffer = (text: string, muster: RegExp): string[] => [...text.matchAll(muster)].map((m) => m[1]!);

interface Katalog {
  sourceLanguage: string;
  strings: Record<string, { localizations?: Record<string, { stringUnit?: { state: string; value: string } }> }>;
}
const katalog = (name: string): Katalog => JSON.parse(lies(`apps/ios/Ressourcen/${name}.xcstrings`)) as Katalog;

/** Alle Swift-Dateien der Huelle, ohne Kommentarzeilen. */
const swiftQuelle = (): string =>
  readdirSync(join(WURZEL, SWIFT))
    .filter((d) => d.endsWith('.swift'))
    .map((d) => lies(`${SWIFT}/${d}`).replace(/^\s*\/\/.*$/gm, ''))
    .join('\n');

/** `name -> Text` einer Android-Textdatei. */
const androidTexte = (ordner: string): Map<string, string> =>
  new Map([...lies(`${ANDROID}/src/main/res/${ordner}/texte.xml`).matchAll(/<string name="(\w+)">([^<]*)<\/string>/g)].map((m) => [m[1]!, m[2]!]));

/** Platzhalter eines Textes (`%@`, `%1$s`, `%d`): Fehlt einer, fehlt die Zahl oder die App stuerzt ab. */
const platzhalter = (text: string): string[] => (text.match(/%(?:\d+\$)?(?:@|[a-z]+)/g) ?? []).sort();

for (const name of ['Localizable', 'InfoPlist']) {
  test(`iOS ${name}.xcstrings: jeder Eintrag vollstaendig in jeder Sprache`, () => {
    const { sourceLanguage, strings } = katalog(name);
    assert.equal(sourceLanguage, 'de', 'Entwicklungssprache wie in project.yml');
    assert.ok(Object.keys(strings).length > 0);
    for (const [schluessel, eintrag] of Object.entries(strings)) {
      const fassungen = eintrag.localizations ?? {};
      assert.deepEqual(sortiert(Object.keys(fassungen)), sortiert(SPRACHEN), schluessel);
      for (const sprache of SPRACHEN) {
        const einheit = fassungen[sprache]!.stringUnit;
        assert.equal(einheit?.state, 'translated', `${sprache}: ${schluessel}`);
        assert.ok(einheit.value.trim(), `${sprache}: ${schluessel}`);
        assert.deepEqual(platzhalter(einheit.value), platzhalter(fassungen.de!.stringUnit!.value), `Platzhalter ${sprache}: ${schluessel}`);
      }
      assert.notEqual(fassungen.en!.stringUnit!.value, fassungen.de!.stringUnit!.value, `nicht uebersetzt: ${schluessel}`);
      // Bei den eigenen Schirmen IST der Schluessel der deutsche Text.
      if (name === 'Localizable') assert.equal(fassungen.de!.stringUnit!.value, schluessel);
    }
  });
}

test('iOS: Systemabfragen fallen auf dieselbe Sprache zurueck wie Huelle und Client', () => {
  const vorgabe = (pfad: string, muster: RegExp): string | undefined => lies(pfad).match(muster)?.[1];
  const client = vorgabe('packages/client/src/i18n/sprachen.ts', /VORGABE_SPRACHE: Sprache = '(\w+)'/);
  assert.ok(client);
  assert.equal(vorgabe(`${SWIFT}/Sprache.swift`, /static let vorgabe = "(\w+)"/), client);
  assert.equal(vorgabe('apps/ios/Konfiguration/Info.plist', /<key>CFBundleDevelopmentRegion<\/key>\s*<string>(\w+)<\/string>/), client);
});

test('iOS: Texte im Code und im Katalog sind dieselben, und keiner steht fest im Code', () => {
  const quelle = swiftQuelle();
  const aufrufe = [...quelle.matchAll(/String\(localized: "((?:[^"\\]|\\.)*)"(, bundle: Sprache\.texte)?\)/g)];
  assert.equal(aufrufe.length, quelle.split('String(localized:').length - 1, 'ein Aufruf in anderer Form entgeht diesem Test');
  for (const a of aufrufe) assert.ok(a[2], `ohne Sprache.texte waehlte iOS die Sprache selbst: ${a[1]}`);
  // Xcode macht aus `\(wert)` im Schluessel ein `%@`.
  const imCode = sortiert(aufrufe.map((a) => a[1]!.replace(/\\\([^)]*\)/g, '%@')));
  assert.deepEqual(imCode, sortiert(Object.keys(katalog('Localizable').strings)));

  // „OK" heisst in beiden Sprachen gleich.
  const fest = treffer(quelle, /(?:\.text = |\.title = |setTitle\(|UIAlertAction\(title: )"([^"]+)"/g).filter((t) => t !== 'OK');
  assert.deepEqual(fest, [], 'fester Text in der Oberflaeche');
});

test('Android: dieselben Texte in values (englisch) und values-de, alle benutzt', () => {
  const en = androidTexte('values');
  const de = androidTexte('values-de');
  assert.ok(en.size > 0);
  assert.deepEqual(sortiert(de.keys()), sortiert(en.keys()));
  for (const [name, text] of en) {
    assert.ok(text.trim() && de.get(name)!.trim(), name);
    assert.notEqual(text, de.get(name), `nicht uebersetzt: ${name}`);
    assert.deepEqual(platzhalter(text), platzhalter(de.get(name)!), name);
    // Ein nacktes Apostroph verschluckt aapt samt dem, was folgt.
    assert.doesNotMatch(text + de.get(name)!, /(?<!\\)'/, name);
  }
  // Die Vorgabe ist Englisch, nicht Deutsch (VORGABE_SPRACHE im Client).
  assert.match(en.get('offline_titel')!, /^No connection$/);
  const kotlin = ['MainActivity.kt', 'PflichtUpdate.kt'].map((d) => lies(`${KOTLIN}/${d}`)).join('\n');
  assert.deepEqual(sortiert(treffer(kotlin, /R\.string\.(\w+)/g)), sortiert(en.keys()));
});

test('Netzmeldungen: jede schickt Kennung und Satz, und der Client kennt jede Kennung', () => {
  const meldungen = [
    { datei: `${SWIFT}/BroRemoteNetz.swift`, alle: /"art": "(?:fehler|wartet)"/g, kennung: /"art": "(?:fehler|wartet)",(?: "id": id,)? "grund": "(\w+)", "text": "[^"]+"/g },
    { datei: `${KOTLIN}/BroRemoteNetz.kt`, alle: /melde\("(?:fehler|wartet)"/g, kennung: /melde\("(?:fehler|wartet)",(?: "id" to id,)? "grund" to "(\w+)", "text" to "[^"]+"/g },
  ].map(({ datei, alle, kennung }) => {
    const quelle = lies(datei);
    const gefunden = treffer(quelle, kennung);
    assert.ok(gefunden.length > 0, datei);
    assert.equal(gefunden.length, quelle.match(alle)!.length, `${datei}: Meldung ohne Kennung oder ohne Satz`);
    return gefunden;
  });
  const geschickt = sortiert(meldungen.flat());
  for (const sprache of SPRACHEN) {
    const woerter = lies(`packages/client/src/i18n/${sprache}/broremote.ts`);
    assert.deepEqual(sortiert(treffer(woerter, /'broremote\.netz\.(\w+)':/g)), geschickt, sprache);
  }
});

test('beide Huellen waehlen unter denselben Sprachen wie der Client', () => {
  const client = lies('packages/client/src/i18n/sprachen.ts');
  const liste = (text: string): string[] => treffer(text, /["'](\w+)["']/g);
  assert.deepEqual(liste(/SPRACHEN = \[([^\]]*)\]/.exec(client)![1]!), [...SPRACHEN]);
  const vorgabe = /VORGABE_SPRACHE: Sprache = '(\w+)'/.exec(client)![1]!;

  const swift = lies(`${SWIFT}/Sprache.swift`);
  assert.deepEqual(liste(/verfuegbar = \[([^\]]*)\]/.exec(swift)![1]!), [...SPRACHEN]);
  assert.equal(/vorgabe = "(\w+)"/.exec(swift)![1], vorgabe);
  // Der Client bekommt die Liste, nach der die Huelle waehlt (geraeteSprachen in laufzeit.ts).
  assert.match(lies(`${SWIFT}/Huelle.swift`), /sprachen: \[String\] = Sprache\.geraet[\s\S]*window\.BRAUWEG_APP = \{[^\n]*sprachen: \[/);

  // Android waehlt selbst — richtig nur, wenn keine Bibliothek weitere Sprachen ins Paket bringt.
  const gradle = lies(`${ANDROID}/build.gradle.kts`);
  assert.deepEqual(liste(/resourceConfigurations \+= listOf\(([^)]*)\)/.exec(gradle)![1]!), [...SPRACHEN]);
});
