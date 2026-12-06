/**
 * Die Stufe eines nachtraeglich gesetzten Bots.
 *
 * Der Regelsatz eines Tisches steht seit dem Erstellen fest. Wer einen
 * WARTENDEN Tisch mit Bots auffuellt, kann ihm also keine `botStufen` mehr
 * nachreichen — die Tischeinstellung `botLevel` dagegen laesst sich bis zum
 * Start noch aendern. Deshalb reicht die Plattform seit dem 27. August 2026
 * beides an `createParty` durch: welche Plaetze ein Bot spielt und wie stark.
 *
 * Was hier stimmen muss:
 *
 *   1. **Aus Bot-Sitzen plus Stufe werden `botStufen`.** Sonst haette der Bot
 *      kein Gedaechtnis, und die eingestellte Staerke taete nichts.
 *   2. **Die `config` hat Vorrang.** Im KI-Match hat jeder Gegner seine
 *      eigene Stufe; eine Tischeinstellung darf sie nicht ueberschreiben.
 *   3. **Ein Mensch bekommt kein Gedaechtnis.** Wer in `botStufen` steht,
 *      bekommt in seiner Sicht die Liste der gesehenen Karten mitgeschickt.
 *      Fuer einen Bot ist das noetig, fuer einen Menschen waere es ein
 *      Geschenk.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

import { DEFAULT_REGELN, pruefeRegeln } from '../src/regeln.js';
import { erstellePartie, fuehreAus } from '../src/partie.js';
import { sichtFuer, zuschauerSicht } from '../src/sicht.js';
import { stufeAusBotLevel } from '../src/stufen.js';

const SITZE = [0, 1, 2];

test('aus Bot-Sitzen und Tischstufe werden botStufen', () => {
  const partie = erstellePartie(DEFAULT_REGELN, SITZE, 'saat-1', [1, 2], 'experte');

  assert.deepEqual(partie.regeln.botStufen, { 1: 'schwer', 2: 'schwer' });
  // Und jeder dieser Sitze hat einen Platz fuers Gedaechtnis bekommen.
  assert.deepEqual(Object.keys(partie.erinnerung).sort(), ['1', '2']);
});

test('die Stufen der Plattform gehen auf die des Spiels, Vorgabe schwer', () => {
  assert.equal(stufeAusBotLevel('anfaenger'), 'leicht');
  assert.equal(stufeAusBotLevel('experte'), 'schwer');
  assert.equal(stufeAusBotLevel('genie'), 'experte');
  // Seit dem 06.12.2026: Wer nichts einstellt ('standard' ist die Vorgabe der
  // Plattform), spielt gegen „schwer", nicht mehr gegen die Mitte.
  assert.equal(stufeAusBotLevel('standard'), 'schwer');
  assert.equal(stufeAusBotLevel(undefined), 'schwer');
  assert.equal(stufeAusBotLevel('quatsch'), 'schwer');
});

test('botStufe in der config gilt fuer alle Bot-Sitze und schlaegt die Tischeinstellung', () => {
  const regeln = { ...DEFAULT_REGELN, botStufe: 'mittel' as const };
  const partie = erstellePartie(regeln, SITZE, 'saat-3', [1, 2], 'genie');
  assert.deepEqual(partie.regeln.botStufen, { 1: 'mittel', 2: 'mittel' });
});

test('eine unbekannte botStufe faellt bei der Pruefung durch', () => {
  assert.ok(pruefeRegeln({ ...DEFAULT_REGELN, botStufe: 'gott' }).length > 0);
  assert.equal(pruefeRegeln({ ...DEFAULT_REGELN, botStufe: 'experte' }).length, 0);
});

test('was in der config steht, schlaegt die Tischeinstellung', () => {
  const regeln = { ...DEFAULT_REGELN, botStufen: { 1: 'leicht', 2: 'experte' } as const };
  const partie = erstellePartie(regeln, SITZE, 'saat-2', [1, 2], 'anfaenger');

  assert.deepEqual(
    partie.regeln.botStufen,
    { 1: 'leicht', 2: 'experte' },
    'im KI-Match hat jeder Gegner seine eigene Stufe',
  );
});

test('ohne Bot-Sitze bleibt alles wie vorher', () => {
  const partie = erstellePartie(DEFAULT_REGELN, SITZE, 'saat-3');

  assert.deepEqual(partie.regeln.botStufen, {});
  assert.deepEqual(partie.erinnerung, {});
});

test('ein Mensch bekommt kein Gedaechtnis in seine Sicht', () => {
  let partie = erstellePartie(DEFAULT_REGELN, SITZE, 'saat-4', [1, 2], 'genie');
  // Zwei Karten aufdecken, damit es ueberhaupt etwas zu merken gibt.
  const dran = partie.dran;
  partie = fuehreAus(partie, dran, { typ: 'aufdecken', platz: 0 });
  partie = fuehreAus(partie, dran, { typ: 'aufdecken', platz: 1 });

  assert.equal(sichtFuer(partie, 0).erinnerung, undefined, 'Sitz 0 ist der Mensch');
  assert.ok(sichtFuer(partie, 1).erinnerung, 'Sitz 1 ist ein Bot und merkt sich etwas');
  assert.equal(sichtFuer(partie, 1).stufe, 'experte');
});

/**
 * Die Stufen stehen in JEDER Sicht — anders als das Gedaechtnis.
 *
 * Der Bildschirm schreibt sie an die Ecke ("KI - Schwer"), und das muss ein
 * Neuladen ueberstehen: Der Client, der den Tisch aufgemacht hat, hat sie
 * danach nicht mehr. Ein Geheimnis ist keines dabei — eingestellt hat sie,
 * wer den Tisch aufgemacht hat.
 */
test('die Stufen aller Bots stehen in jeder Sicht', () => {
  const regeln = { ...DEFAULT_REGELN, botStufen: { 1: 'leicht', 2: 'experte' } as const };
  const partie = erstellePartie(regeln, SITZE, 'saat-6', [1, 2], 'anfaenger');

  assert.deepEqual(sichtFuer(partie, 0).stufen, { 1: 'leicht', 2: 'experte' });
  assert.deepEqual(sichtFuer(partie, 1).stufen, { 1: 'leicht', 2: 'experte' });
  assert.deepEqual(zuschauerSicht(partie).stufen, { 1: 'leicht', 2: 'experte' });
});

test('ohne Bots traegt die Sicht gar kein Stufenfeld', () => {
  const partie = erstellePartie(DEFAULT_REGELN, SITZE, 'saat-7');

  // Nicht `{}`: `erstellePartie` legt `botStufen` auch ohne Bots an, und ein
  // leeres Verzeichnis in jeder Sicht waere ein Feld, das nie etwas bedeutet.
  assert.equal(sichtFuer(partie, 0).stufen, undefined);
  assert.equal(zuschauerSicht(partie).stufen, undefined);
});

test('dieselbe Saat und dieselben Bot-Sitze ergeben dieselbe Partie', () => {
  const a = erstellePartie(DEFAULT_REGELN, SITZE, 'saat-5', [1, 2], 'standard');
  const b = erstellePartie(DEFAULT_REGELN, SITZE, 'saat-5', [1, 2], 'standard');

  assert.deepEqual(a.feld, b.feld);
  assert.deepEqual(a.motive, b.motive);
  assert.deepEqual(a.regeln.botStufen, b.regeln.botStufen);
});
