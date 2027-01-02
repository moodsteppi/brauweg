/**
 * Proben zum Sitzduell (test/botduell.ts).
 *
 * Geprueft wird das ZAEHLEN, nicht der Bot: Ein Fehler hier faellt sonst
 * nirgends auf, weil niemand die Zahl kennt, die herauskommen muesste. Darum
 * nur Duelle, deren Ausgang vorher feststeht, und wenige Partien. Die grosse
 * Zahl steht in werkzeug/botduell.mjs.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { botZug } from '../src/bot.js';
import * as regelwerk from '../src/index.js';
import { type Duellauftrag, type Fassung, Unvereinbar, botduell, lesehilfe } from './botduell.js';

const GEBAUT: Fassung = { regelwerk, bot: botZug };
/** Kauft nie und tritt deshalb immer mit leerem Brett an. */
const KAUFT_NIE: Fassung = { regelwerk, bot: () => ({ typ: 'bereit' }) };

const auftrag = (mehr: Partial<Duellauftrag>): Duellauftrag => ({
  alt: GEBAUT,
  neu: GEBAUT,
  partien: 4,
  saatBasen: ['probe-a', 'probe-b'],
  sitzzahl: 4,
  besetzung: 'normal',
  ...mehr,
});

describe('Sitzduell: das Auszaehlen', () => {
  it('ergibt bei gleicher Fassung genau die Erwartung, in jeder Sitzrunde', () => {
    // Gemischt besetzt, damit die Sitze NICHT gleich stark sind: Nur wenn der
    // neue Sitz wirklich jeden Platz einmal hat, geht die Rechnung dann auf.
    const befund = botduell(auftrag({ besetzung: 'gemischt' }));
    for (const zeile of [befund.gesamt, ...befund.jeSaatbasis]) {
      assert.ok(zeile.entschieden > 0);
      assert.equal(zeile.siege, zeile.erwartet);
    }
    assert.equal(befund.gesamt.partien, 8);
    assert.equal(befund.gesamt.standardfehler, 0);
    assert.equal(befund.regelabweichung, null);
  });

  it('laesst einen Bot, der nie kauft, jede Partie verlieren, und zweimal gleich', () => {
    const schlecht = auftrag({ neu: KAUFT_NIE });
    const befund = botduell(schlecht);
    assert.equal(befund.gesamt.siege, 0);
    assert.ok(befund.gesamt.erwartet > 0);
    assert.deepEqual(botduell(schlecht), befund);
  });

  it('setzt die neue Fassung an genau einen Sitz: gegen lauter Nichtkaeufer gewinnt sie alles', () => {
    const { gesamt } = botduell(auftrag({ alt: KAUFT_NIE }));
    assert.equal(gesamt.siege, gesamt.partien);
  });

  it('weist angefangene Sitzrunden und doppelte Saatbasen ab', () => {
    assert.throws(() => botduell(auftrag({ partien: 6 })), /Vielfaches/);
    assert.throws(() => botduell(auftrag({ saatBasen: ['x', 'x'] })), /nur einmal/);
  });
});

describe('Sitzduell: zwei Fassungen, die nicht zusammenpassen', () => {
  const mitRegeln = (mehr: object): Fassung => ({
    regelwerk: { ...regelwerk, ...mehr },
    bot: botZug,
  });
  const duell = (neu: Fassung) => botduell(auftrag({ neu, sitzzahl: 2, partien: 2 }));

  it('bricht ab, wenn die Sicht andere Felder hat', () => {
    const neu = mitRegeln({
      sichtFuer: (...werte: Parameters<typeof regelwerk.sichtFuer>) => ({
        ...regelwerk.sichtFuer(...werte),
        wetter: 'Regen',
      }),
    });
    assert.throws(() => duell(neu), (f) => f instanceof Unvereinbar && /wetter/.test(f.message));
  });

  it('bricht ab bei unbekannter Aktion, unbekanntem Feld und abgewiesenem Zug', () => {
    for (const aktion of [
      { typ: 'tauschen' },
      { typ: 'bereit', eilig: true },
      { typ: 'kaufen', platz: 99 },
    ]) {
      const neu: Fassung = { regelwerk, bot: () => aktion as regelwerk.TafelrundeAktion };
      assert.throws(() => duell(neu), Unvereinbar);
    }
  });

  it('spielt bei anderen Werten nach den alten Regeln und nennt die Stelle', () => {
    const neu = mitRegeln({
      DEFAULT_REGELN: { ...regelwerk.DEFAULT_REGELN, startLeben: 1 },
    });
    const befund = duell(neu);
    assert.equal(befund.regelabweichung, 'DEFAULT_REGELN.startLeben');
    assert.deepEqual(befund.gesamt, duell(GEBAUT).gesamt);
  });
});

describe('Sitzduell: die Lesehilfe', () => {
  const satz = (siege: number, standardfehler: number, partien = 400) =>
    lesehilfe({
      sitzzahl: 4,
      jeSaatbasis: [],
      regelabweichung: null,
      gesamt: {
        partien,
        entschieden: partien,
        siege,
        erwartet: partien / 4,
        standardfehler,
        standardfehlerUnabhaengig: 9,
      },
    });

  it('nennt erst ab zwei Standardfehlern eine Richtung', () => {
    assert.match(satz(100, 0), /gleich/);
    assert.match(satz(110, 8), /kein Unterschied nachgewiesen/);
    assert.match(satz(120, 8), /STAERKER/);
    assert.match(satz(80, 8), /SCHWAECHER/);
    assert.match(satz(0, 0, 8), /Zu wenige/);
  });
});
