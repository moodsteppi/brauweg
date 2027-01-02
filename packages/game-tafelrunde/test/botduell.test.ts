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
import {
  type Duellauftrag,
  type Fassung,
  Unvereinbar,
  botduell,
  lesehilfe,
  werteAus,
} from './botduell.js';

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

  it('rechnet die Standardfehler wie von Hand', () => {
    const runden = [1, 2, 2, 3].map((siege) => ({ siege, entschieden: 4 }));
    const zeile = werteAus(runden, 4);
    assert.equal(zeile.partien, 16);
    assert.equal(zeile.entschieden, 16);
    assert.equal(zeile.siege, 8);
    assert.equal(zeile.erwartet, 4);
    // Abstaende 0, 1, 1, 2: Mittel 1, Summe der Quadrate 2, vier Runden.
    assert.ok(Math.abs(zeile.standardfehler! - Math.sqrt((4 * 2) / 3)) < 1e-9);
    assert.ok(Math.abs(zeile.standardfehlerUnabhaengig - Math.sqrt(16 * 0.25 * 0.75)) < 1e-9);
    assert.equal(werteAus(runden.slice(0, 1), 4).standardfehler, null);
  });
});

describe('Sitzduell: zwei Fassungen, die nicht zusammenpassen', () => {
  const mitRegeln = (mehr: object): Fassung => ({
    regelwerk: { ...regelwerk, ...mehr },
    bot: botZug,
  });
  const duell = (neu: Fassung) => botduell(auftrag({ neu, sitzzahl: 2, partien: 2 }));
  const ANDERES_LEBEN = { DEFAULT_REGELN: { ...regelwerk.DEFAULT_REGELN, startLeben: 15 } };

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
      { typ: 'verkaufen', ort: { bereich: 'bank', platz: 0, eilig: true } },
      { typ: 'verkaufen', ort: null },
      { typ: 'verschieben', von: { bereich: 'bank', platz: 0 }, nach: undefined },
      { typ: 'verschieben', von: 3, nach: { bereich: 'brett', platz: 0 } },
    ]) {
      const neu: Fassung = { regelwerk, bot: () => aktion as regelwerk.TafelrundeAktion };
      // Die Meldung gehoert dazu: Auf leerer Bank wiesen auch die Regeln ab.
      assert.throws(
        () => duell(neu),
        (f) => f instanceof Unvereinbar && /Unbekannte Aktion/.test(f.message),
      );
    }
    const neu: Fassung = { regelwerk, bot: () => ({ typ: 'kaufen', platz: 99 }) };
    assert.throws(() => duell(neu), (f) => f instanceof Unvereinbar && /weisen/.test(f.message));
  });

  it('spielt bei anderen Werten nach den alten Regeln und nennt die Stelle', () => {
    // Beide Seiten haben denselben Bot und holen deshalb unter JEDEN Regeln die
    // Haelfte. Darum macht hier jedes der drei Stuecke fuer sich aus jeder Partie
    // ein Unentschieden, sobald es aus der neuen Fassung kaeme.
    const neu = mitRegeln({
      DEFAULT_REGELN: { ...regelwerk.DEFAULT_REGELN, startGold: 0, grundeinkommen: 0 },
      fuehreAus: (partie: regelwerk.TafelrundePartie, sitz: number) =>
        regelwerk.fuehreAus(partie, sitz, { typ: 'bereit' }),
      loeseKampfAuf: (partie: regelwerk.TafelrundePartie) =>
        regelwerk.wendeKampfausgang(partie, []),
    });
    const befund = duell(neu);
    assert.equal(befund.regelabweichung, 'DEFAULT_REGELN.startGold');
    assert.ok(befund.gesamt.entschieden > 0);
    assert.deepEqual(befund.gesamt, duell(GEBAUT).gesamt);
  });

  it('bricht auch hinter einer Wertabweichung ab, wenn Einheiten ein Feld mehr haben', () => {
    const neu = mitRegeln({
      ...ANDERES_LEBEN,
      fuehreAus: (...werte: Parameters<typeof regelwerk.fuehreAus>) => {
        const partie = regelwerk.fuehreAus(...werte);
        const heere = Object.entries(partie.heere).map(([sitz, heer]) => [
          sitz,
          { ...heer, bank: heer.bank.map((k) => k && { ...k, laune: 1 }) },
        ]);
        return { ...partie, heere: Object.fromEntries(heere) };
      },
    });
    assert.throws(() => duell(neu), (f) => f instanceof Unvereinbar && /laune/.test(f.message));
  });

  it('laeuft mit Warnung durch, wenn eine Einheit eine andere Marke hat', () => {
    // So saehe die Sicht aus, truege die Dorfwache die Marken des Irrlichts.
    const marken = regelwerk.KATALOG.find((e) => e.id === 'irrlicht')!.marken;
    const neu = mitRegeln({
      sichtFuer: (...werte: Parameters<typeof regelwerk.sichtFuer>) => {
        const sicht = regelwerk.sichtFuer(...werte);
        const brett = sicht.eigenes!.brett.map((k) =>
          k?.id === 'dorfwache' ? { ...k, id: 'irrlicht' as const } : k,
        );
        return {
          ...sicht,
          katalog: sicht.katalog!.map((e) => (e.id === 'dorfwache' ? { ...e, marken } : e)),
          eigenes: { ...sicht.eigenes!, synergien: regelwerk.synergienVon(brett) },
        };
      },
    });
    assert.match(duell(neu).regelabweichung!, /^sicht\.katalog\.\d+\.marken/);
  });

  // Andere Startregeln allein entschuldigen keine Ablehnung: Gespielt wird auf
  // beiden Seiten nach den alten, die Partien stehen also gleich.
  const unvereinbar = (mehr: object, meldung: RegExp) =>
    assert.throws(
      () => duell(mitRegeln({ ...ANDERES_LEBEN, ...mehr })),
      (f) => f instanceof Unvereinbar && meldung.test(f.message),
    );
  const lehntAb = () => {
    throw new Error('kenne ich nicht');
  };

  it('bricht auch bei anderen Startregeln ab, wenn die neue Fassung den Partiebeginn ablehnt', () => {
    unvereinbar({ erstellePartie: lehntAb }, /Partiebeginn/);
  });

  it('bricht auch bei anderen Startregeln ab, wenn die neue Fassung einen Kauf ablehnt', () => {
    const fuehreAus = (...werte: Parameters<typeof regelwerk.fuehreAus>) =>
      werte[2].typ === 'kaufen' ? lehntAb() : regelwerk.fuehreAus(...werte);
    unvereinbar({ fuehreAus }, /nimmt nicht an: .*kaufen/);
  });

  it('haelt eine abgelehnte Kampfabrechnung nur ohne Wertabweichung im Spiel fuer unvereinbar', () => {
    unvereinbar({ loeseKampfAuf: lehntAb }, /Kampfabrechnung/);
    // Gleiche Form, anderer Wert, und das schon vor dem ersten Kampf.
    const andereSicht = {
      loeseKampfAuf: lehntAb,
      sichtFuer: (...werte: Parameters<typeof regelwerk.sichtFuer>) => {
        const sicht = regelwerk.sichtFuer(...werte);
        return { ...sicht, rundenGrenze: sicht.rundenGrenze + 1 };
      },
    };
    assert.equal(duell(mitRegeln(andereSicht)).regelabweichung, 'sicht.rundenGrenze');
    // Weicht beides ab, wird die Regel genannt: Sie ist die Ursache.
    const beides = duell(mitRegeln({ ...ANDERES_LEBEN, ...andereSicht }));
    assert.equal(beides.regelabweichung, 'DEFAULT_REGELN.startLeben');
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
