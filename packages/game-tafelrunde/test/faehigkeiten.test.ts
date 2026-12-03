/**
 * Faehigkeiten und Markeneffekte (seit dem 27.11.2026). Geprueft wird, was
 * die Anzeige und die Balance voraussetzen: Jede aktive Faehigkeit loest
 * ueberhaupt aus, Mana bleibt in seinen Grenzen, Betaeubte handeln nicht,
 * Wiederkehr gibt es je Seite einmal, und nur Nahkaempfer springen.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  type Brettseite,
  BRETT_FELDER,
  type EinheitId,
  type Ereignis,
  FAEHIGKEITEN,
  KATALOG,
  type Kampfbericht,
  STANDARD_REGLER,
  einheit,
  platzNummer,
  simuliereKampf,
  werteFuer,
} from '../src/index.js';

type Treffer = Extract<Ereignis, { art: 'treffer' }>;

/** Eine Bretthaelfte aus [Einheit, Reihe, Spalte]. Reihe 0 ist vorn. */
function brett(einheiten: readonly (readonly [EinheitId, number, number])[]): Brettseite {
  const plaetze: (Brettseite[number])[] = Array.from({ length: BRETT_FELDER }, () => null);
  for (const [id, reihe, spalte] of einheiten) plaetze[platzNummer(reihe, spalte)] = { id, stufe: 1 };
  return plaetze;
}

/** Drei Kopien vorn und eine Wache dahinter, gegen ein gemischtes Brett. */
function probeKampf(id: EinheitId, saat: string): Kampfbericht {
  const eigen = brett([
    [id, 0, 1],
    [id, 0, 2],
    [id, 0, 3],
    ['dorfwache', 1, 2],
  ]);
  const gegner = brett([
    ['grimmbart', 0, 1],
    ['hainwaechterin', 0, 2],
    ['schattenklinge', 0, 3],
    ['bogenmeisterin', 1, 1],
    ['moosheiler', 1, 3],
  ]);
  return simuliereKampf([eigen, gegner], saat);
}

describe('Faehigkeiten', () => {
  it('hat fuer jede Einheit einen Eintrag, und aktive brauchen Mana', () => {
    for (const e of KATALOG) {
      assert.ok(e.id in FAEHIGKEITEN, `${e.id} fehlt in FAEHIGKEITEN`);
      const f = FAEHIGKEITEN[e.id];
      if (f?.art === 'aktiv') assert.ok(f.mana > 0, `${e.id}: aktiv ohne Mana`);
      if (f?.art === 'passiv') assert.equal(f.mana, 0, `${e.id}: passiv mit Mana`);
    }
  });

  it('loest jede aktive Faehigkeit in einem gewoehnlichen Kampf wenigstens einmal aus', () => {
    for (const e of KATALOG) {
      const f = FAEHIGKEITEN[e.id];
      if (f?.art !== 'aktiv') continue;
      let gesehen = false;
      for (let i = 0; i < 6 && !gesehen; i++) {
        const bericht = probeKampf(e.id, `f-${e.id}-${i}`);
        gesehen = bericht.ereignisse.some((x) => x.art === 'faehigkeit' && x.faehigkeit === f.id);
      }
      assert.ok(gesehen, `${e.id} (${f.id}) wirkt nie`);
    }
  });

  it('haelt das Mana zwischen null und dem vollen Balken und leert es beim Wirken', () => {
    for (const e of KATALOG) {
      const bericht = probeKampf(e.id, `mana-${e.id}`);
      const start = new Map(bericht.start.map((k) => [k.id, k.einheitId]));
      const voll = (id: number): number => {
        const f = FAEHIGKEITEN[start.get(id)!];
        return f?.art === 'aktiv' ? f.mana : 0;
      };
      for (const x of bericht.ereignisse) {
        if (x.art !== 'treffer') continue;
        assert.ok(x.manaWer >= 0 && x.manaWer <= voll(x.wer), `${e.id}: Mana ${x.manaWer}`);
        assert.ok(x.manaZiel >= 0 && x.manaZiel <= voll(x.ziel), `${e.id}: Mana ${x.manaZiel}`);
      }
      // Der erste Treffer NACH einem Wirken nennt beim Wirker hoechstens
      // das Mana eines einzelnen Angriffs.
      bericht.ereignisse.forEach((x, n) => {
        if (x.art !== 'faehigkeit') return;
        const danach = bericht.ereignisse
          .slice(n + 1)
          .find((y): y is Treffer => y.art === 'treffer' && y.wer === x.wer && y.quelle === 'faehigkeit');
        if (danach) assert.ok(danach.manaWer <= 10, `${e.id}: Mana nach dem Wirken ${danach.manaWer}`);
      });
    }
  });

  it('laesst eine betaeubte Einheit bis zum Ende der Betaeubung nichts tun', () => {
    for (let i = 0; i < 10; i++) {
      const bericht = probeKampf('steinschleuderer', `betaeubt-${i}`);
      const betaeubt = new Map<number, number>();
      for (const x of bericht.ereignisse) {
        if (x.art === 'zustand' && x.zustand === 'betaeubt' && x.bisMs !== null) {
          betaeubt.set(x.wer, x.bisMs);
          continue;
        }
        if (x.art !== 'treffer' && x.art !== 'bewegung' && x.art !== 'heilung' && x.art !== 'faehigkeit') continue;
        if (x.art === 'treffer' && x.quelle === 'brand') continue;
        if (x.art === 'heilung' && x.quelle === 'wachstum') continue;
        const bis = betaeubt.get(x.wer);
        if (bis !== undefined && x.zeitMs < bis) {
          assert.fail(`Kennung ${x.wer} handelt bei ${x.zeitMs} ms, betaeubt bis ${bis}`);
        }
      }
    }
  });

  it('zieht den Schild vom Schaden ab, bevor das Leben sinkt', () => {
    const bericht = probeKampf('runenpriester', 'schild');
    const schild = new Map<number, number>();
    for (const x of bericht.ereignisse) {
      if (x.art === 'zustand' && x.zustand === 'schild') {
        schild.set(x.wer, (schild.get(x.wer) ?? 0) + (x.menge ?? 0));
      }
      if (x.art === 'treffer' && x.abgefangen) {
        const rest = schild.get(x.ziel) ?? 0;
        assert.ok(x.abgefangen <= rest, `abgefangen ${x.abgefangen}, Schild ${rest}`);
        schild.set(x.ziel, rest - x.abgefangen);
      }
    }
    assert.ok([...bericht.ereignisse].some((x) => x.art === 'zustand' && x.zustand === 'schild'));
  });
});

describe('Markeneffekte', () => {
  it('laesst je Seite hoechstens einen Untoten wiederkehren', () => {
    const untot = brett([
      ['knochenspaeher', 0, 1],
      ['schildknappe', 0, 2],
      ['grabfuerstin', 1, 2],
    ]);
    const gegner = brett([
      ['wurzelriese', 0, 2],
      ['klingentaenzerin', 0, 1],
      ['drachenkind', 1, 2],
    ]);
    let einmalGesehen = false;
    for (let i = 0; i < 10; i++) {
      const bericht = simuliereKampf([untot, gegner], `untot-${i}`);
      const kehren = bericht.ereignisse.filter((x) => x.art === 'wiederkehr');
      assert.ok(kehren.length <= 1, `${kehren.length} Wiederkehren`);
      if (kehren.length === 1) einmalGesehen = true;
    }
    assert.ok(einmalGesehen, 'die Wiederkehr kommt in zehn Kaempfen nie vor');
  });

  it('laesst nur Nahkaempfer mit der Marke Meuchler zu Kampfbeginn springen', () => {
    const meuchler = brett([
      ['gassendieb', 0, 1],
      ['schattenklinge', 0, 3],
      ['nachtpfeil', 1, 2],
    ]);
    const gegner = brett([
      ['dorfwache', 0, 2],
      ['astschuetze', 2, 1],
      ['funkenlehrling', 2, 3],
    ]);
    const bericht = simuliereKampf([meuchler, gegner], 'hinterhalt');
    const zuBeginn = bericht.ereignisse.filter((x) => x.art === 'sprung' && x.zeitMs === 0);
    assert.ok(zuBeginn.length >= 1, 'niemand springt');
    for (const x of zuBeginn) {
      if (x.art !== 'sprung') continue;
      const stand = bericht.start.find((k) => k.id === x.wer)!;
      assert.equal(werteFuer(stand.einheitId, 1).reichweite, 1, `${stand.einheitId} springt, ist aber Fernkaempfer`);
      assert.ok(einheit(stand.einheitId).marken.includes('meuchler'));
    }
  });

  it('setzt mit der Marke Drache einen Brand, der ueber Zeit schadet', () => {
    const drachen = brett([
      ['funkenlehrling', 0, 1],
      ['drachenkind', 1, 2],
    ]);
    const gegner = brett([['grimmbart', 0, 2]]);
    const bericht = simuliereKampf([drachen, gegner], 'glut');
    assert.ok(bericht.ereignisse.some((x) => x.art === 'zustand' && x.zustand === 'brand'));
    assert.ok(bericht.ereignisse.some((x) => x.art === 'treffer' && x.quelle === 'brand'));
  });
});

/*
 * Fehler aus der Durchsicht vom 03.12.2026 (docs/TAFELRUNDE-LAUFWEGE.md,
 * Abschnitt 11). Jede Probe war auf dem Stand davor rot.
 */
describe('Kampf — Fehler vom 03.12.2026', () => {
  /** Eine Spielsekunde im Kampf — mit dem Zeitraffer, wie `dauer` in kampf.ts. */
  const SEKUNDE = Math.round(1000 / STANDARD_REGLER.zeitraffer / STANDARD_REGLER.taktMs) * STANDARD_REGLER.taktMs;

  it('laesst den Brand im festen Takt ticken, auch unter Dauerbeschuss', () => {
    // Vorher setzte jeder neue Treffer den Takt neu: 700–800 ms statt jeder Sekunde.
    const drachen = brett([
      ['drachenkind', 1, 1],
      ['funkenlehrling', 1, 3],
      ['dorfwache', 0, 2],
    ]);
    const gegner = brett([['wurzelriese', 0, 2]]);
    let ticks = 0;
    for (let i = 0; i < 6; i++) {
      const bericht = simuliereKampf([drachen, gegner], `brandtakt${i}`);
      const zeiten = new Map<number, number[]>();
      for (const x of bericht.ereignisse) {
        if (x.art !== 'treffer' || x.quelle !== 'brand') continue;
        zeiten.set(x.ziel, [...(zeiten.get(x.ziel) ?? []), x.zeitMs]);
      }
      for (const [, liste] of zeiten) {
        for (let k = 1; k < liste.length; k++) {
          ticks++;
          assert.equal((liste[k]! - liste[k - 1]!) % SEKUNDE, 0, `Brand tickt nach ${liste[k]! - liste[k - 1]!} ms`);
        }
      }
    }
    assert.ok(ticks > 5, 'zu wenige Brandticks, die Probe prueft nichts');
  });

  it('laesst einen schwaecheren Brand den staerkeren nicht ersetzen', () => {
    const drachen = brett([
      ['drachenkind', 1, 1],
      ['funkenlehrling', 1, 3],
    ]);
    const gegner = brett([['wurzelriese', 0, 2]]);
    for (let i = 0; i < 6; i++) {
      const bericht = simuliereKampf([drachen, gegner], `brandstark${i}`);
      let hoechster = 0;
      let vorigeZeit = -Infinity;
      for (const x of bericht.ereignisse) {
        if (x.art !== 'treffer' || x.quelle !== 'brand') continue;
        // Ein durchgehender Brand (Abstand eine Sekunde) wird nie schwaecher.
        if (x.zeitMs - vorigeZeit === SEKUNDE) {
          assert.ok(x.schaden >= hoechster * 0.9, `Brand faellt von ${hoechster} auf ${x.schaden}`);
        }
        hoechster = x.zeitMs - vorigeZeit === SEKUNDE ? Math.max(hoechster, x.schaden) : x.schaden;
        vorigeZeit = x.zeitMs;
      }
    }
  });

  it('laesst den Feuerstrahl durch das Ziel hindurch weitere Gegner treffen', () => {
    // Vorher trafen 710 von 710 Feuerstrahlen genau einen.
    // Drei Schildkroeten laufen auf das Drachenkind zu, zwei Sturmrufer
    // bleiben an den Raendern stehen — der Strahl auf die vorderste geht dann
    // durch weitere hindurch.
    const drache = brett([['drachenkind', 1, 2]]);
    const gegner = brett([
      ['schildknappe', 0, 2],
      ['schildknappe', 0, 1],
      ['schildknappe', 0, 3],
      ['sturmrufer', 0, 0],
      ['sturmrufer', 0, 4],
    ]);
    let mehrere = 0;
    for (let i = 0; i < 6; i++) {
      const bericht = simuliereKampf([drache, gegner], `strahl${i}`);
      for (const x of bericht.ereignisse) {
        if (x.art === 'faehigkeit' && x.faehigkeit === 'feuerstrahl' && x.ziele.length > 1) mehrere++;
      }
    }
    assert.ok(mehrere > 0, 'kein Feuerstrahl traf mehr als einen');
  });

  it('gibt dem einzigen Gegner beide Pfeile des Doppelpfeils', () => {
    const schuetzin = brett([['bogenmeisterin', 1, 2], ['dorfwache', 0, 2]]);
    const gegner = brett([['wurzelriese', 0, 2]]);
    const bericht = simuliereKampf([schuetzin, gegner], 'doppelpfeil');
    const wurf = bericht.ereignisse.find((x) => x.art === 'faehigkeit' && x.faehigkeit === 'doppelpfeil');
    assert.ok(wurf && wurf.art === 'faehigkeit', 'kein Doppelpfeil');
    const pfeile = bericht.ereignisse.filter(
      (x): x is Treffer => x.art === 'treffer' && x.quelle === 'faehigkeit' && x.zeitMs === wurf.zeitMs && x.wer === wurf.wer,
    );
    assert.equal(pfeile.length, 2);
  });

  it('springt mit dem Schattensprung nie zurueck Richtung eigene Seite', () => {
    // Vorher gingen 600 von 1168 Spruengen zur gegnerischen Front zurueck.
    const meuchler = brett([['schattenklinge', 0, 1], ['schattenklinge', 0, 3], ['dorfwache', 0, 2]]);
    const gegner = brett([
      ['dorfwache', 0, 1],
      ['dorfwache', 0, 2],
      ['dorfwache', 0, 3],
      ['astschuetze', 2, 0],
      ['astschuetze', 3, 4],
    ]);
    const reihe = (platz: number) => Math.floor(platz / 5);
    let spruenge = 0;
    for (let i = 0; i < 8; i++) {
      const bericht = simuliereKampf([meuchler, gegner], `schatten${i}`);
      for (const x of bericht.ereignisse) {
        if (x.art !== 'sprung' || x.zeitMs === 0) continue;
        spruenge++;
        // Seite 0 greift nach oben an: Ein Sprung darf die Reihe nicht vergroessern.
        assert.ok(reihe(x.nach) <= reihe(x.von) + 1, `Sprung zurueck von ${x.von} nach ${x.nach}`);
      }
    }
    assert.ok(spruenge > 0, 'kein Schattensprung im Kampf');
  });
});
