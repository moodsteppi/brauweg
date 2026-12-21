/**
 * Die Regeln vom 06.12.2026 (docs/FILLER-UEBERARBEITUNG-2026-12-06.md,
 * Punkte 5, 11, 20, 21, 24): Build mit sechs Mauern, neun freien Zuegen und
 * dem Startstern des Nachziehenden (Niklas nach der Messung, 06.12.2026),
 * die gelockerte Mauerregel, neun Farben fuer Extreme zu viert und das Ende,
 * sobald der Sieg feststeht.
 *
 * Dass Tische von VORHER davon nichts merken, zeigen die aelteren Testdateien:
 * Sie laufen mit `VORGABE_ALT` (test/vorher.ts) unveraendert durch,
 * Fingerabdruecke eingeschlossen. Hier steht nur, was neu ist — und je Regel
 * die Gegenprobe am alten Regelsatz.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { filler } from '../src/adapter.js';
import { botZug } from '../src/bot.js';
import {
  type FillerPartie,
  entschiedenVerteilung,
  erstellePartie,
  fuehreAus,
  fuehreAusOhneAutoEnde,
  kante,
  moeglicheBarrieren,
  sieger,
  startEcke,
} from '../src/partie.js';
import {
  AUFBAU_JE_SPIELART,
  DEFAULT_REGELN,
  type FillerRegeln,
  type FillerVariante,
  farbzahl,
  pruefeRegeln,
} from '../src/regeln.js';
import { sichtFuer } from '../src/sicht.js';
import { VORGABE_ALT } from './vorher.js';

/**
 * Ein Stand von Hand: das Brett aus der Saat, Besitz und Punkte aus `besitzer`
 * (ein Punkt je Feld), keine Sterne, keine Mauern — sofern `extra` nichts
 * anderes sagt.
 */
function stand(
  regeln: FillerRegeln,
  sitze: readonly number[],
  besitzer: readonly (number | null)[],
  extra: Partial<FillerPartie> = {},
): FillerPartie {
  const p = erstellePartie(regeln, sitze, 1);
  const punkte: Record<number, number> = Object.fromEntries(sitze.map((s) => [s, 0]));
  for (const b of besitzer) if (b !== null) punkte[b] = (punkte[b] ?? 0) + 1;
  return { ...p, besitzer, punkte, sterne: [], barrieren: [], ...extra };
}

/** Besitz aus einer Liste je Sitz; alles andere frei. */
function besitzAus(felder: number, je: Record<number, readonly number[]>): (number | null)[] {
  const besitzer: (number | null)[] = new Array(felder).fill(null);
  for (const [sitz, plaetze] of Object.entries(je)) for (const p of plaetze) besitzer[p] = Number(sitz);
  return besitzer;
}

// ---------------------------------------------------------------------------
// Punkte 5 und 21: Build
// ---------------------------------------------------------------------------

describe('Build ab dem 06.12.2026: sechs Mauern, neun freie Zuege, Startstern', () => {
  const build = { ...DEFAULT_REGELN, variante: 'build' as const };

  it('gibt Sitz 0 sechs Mauern und dem Nachziehenden sieben — die siebte vom Startstern', () => {
    const p = erstellePartie(build, [0, 1], 'ab'.repeat(16));
    assert.deepEqual(p.barrierenUebrig, { 0: 6, 1: 7 });
    assert.equal(p.regeln.barrieren, 6);
    // Kein unsichtbarer Zuschlag: Der Ausgleich steht als Stern auf dem Brett.
    assert.equal('barrierenZuschlagSitz1' in p.regeln, false);
    assert.equal('punkteZuschlagSitz1' in p.regeln, false);
    assert.equal(p.regeln.spalten, 8);
    assert.equal(p.regeln.zeilen, 7);
  });

  it('setzt den Nachziehenden auf einen Startstern: zwei Punkte, in jeder Sicht', () => {
    const p = erstellePartie(build, [0, 1], 'ab'.repeat(16));
    const ecke = startEcke(1, 8, 7);
    assert.deepEqual(p.sterne, [ecke]);
    assert.deepEqual(p.punkte, { 0: 1, 1: 2 });
    for (const sicht of [sichtFuer(p, 0), sichtFuer(p, 1)]) {
      assert.deepEqual(sicht.sterne, [ecke]);
      assert.deepEqual(sicht.punkte, { 0: 1, 1: 2 });
      assert.equal(sicht.punkteZuschlagSitz1, 0);
    }
    // Dasselbe Brett wie ohne Stern: Der Stern zieht nichts aus der Saat.
    const { startSternSitz1: _weg, ...ohne } = AUFBAU_JE_SPIELART.build;
    const ohneStern = erstellePartie(
      { ...build, aufbauJeSpielart: { ...DEFAULT_REGELN.aufbauJeSpielart, build: ohne } },
      [0, 1],
      'ab'.repeat(16),
    );
    assert.deepEqual(ohneStern.feld, p.feld);
    assert.deepEqual(ohneStern.sterne, []);
  });

  it('Sterne sonst nur in Extreme: Nebel und Klar ohne', () => {
    for (const variante of ['nebel', 'klar'] as const) {
      assert.deepEqual(erstellePartie({ ...DEFAULT_REGELN, variante }, [0, 1], 5).sterne, [], variante);
    }
  });

  it('haelt die ersten neun Zuege mauerfrei — der Nachziehende baut zuerst', () => {
    let p = erstellePartie(build, [0, 1], 'ab'.repeat(16));
    for (let zug = 0; zug < 9; zug++) {
      assert.equal(sichtFuer(p, p.dran).mauerSperre, 9 - zug, `Zug ${zug}`);
      assert.deepEqual(moeglicheBarrieren(p, p.dran), [], `Zug ${zug}`);
      const farbe = filler.legalActions(p, p.dran).find((a) => a.typ === 'faerben')!;
      p = fuehreAusOhneAutoEnde(p, p.dran, farbe);
    }
    assert.equal(p.dran, 1);
    assert.equal(sichtFuer(p, p.dran).mauerSperre, 0);
    assert.ok(moeglicheBarrieren(p, p.dran).length > 0);
  });

  it('traegt die gelockerte Mauerregel im Regelsatz der Partie', () => {
    const p = erstellePartie(build, [0, 1], 3);
    assert.equal(p.regeln.lockereMauerregel, true);
    assert.equal(p.regeln.ende, 'entschieden');
    assert.equal(p.regeln.startSternSitz1, true);
    assert.deepEqual(pruefeRegeln(build), []);
  });

  it('die Vorgabe traegt kein Ja/Nein-Feld, und `ende` kennt nur einen Wert', () => {
    // Die Schnellsuche trennt Toepfe nach booleschen Feldern (server,
    // suche/schlange.ts) — ein neues `true` in der Vorgabe stellte Clients
    // ohne Regelsatz in einen eigenen Topf.
    const jaNein = Object.entries(DEFAULT_REGELN).filter(([, w]) => typeof w === 'boolean');
    assert.deepEqual(jaNein, []);
    assert.equal(DEFAULT_REGELN.ende, 'entschieden');
    assert.ok(pruefeRegeln({ ...DEFAULT_REGELN, ende: true } as never).some((p) => p.path === 'ende'));
  });

  it('Gegenprobe: ein Build-Tisch von vorher bleibt bei zehn Mauern, drei freien Zuegen, strenger Regel', () => {
    const p = erstellePartie({ ...VORGABE_ALT, variante: 'build' }, [0, 1], 3);
    assert.deepEqual(p.barrierenUebrig, { 0: 10, 1: 11 });
    assert.equal(p.regeln.mauerfreieZuege, undefined);
    assert.equal('lockereMauerregel' in p.regeln, false);
    assert.equal('ende' in p.regeln, false);
    assert.deepEqual(p.sterne, []);
    assert.deepEqual(p.punkte, { 0: 1, 1: 1 });
  });

  it('Extreme bekommt die gelockerte Regel, ein Extreme-Tisch von vorher nicht', () => {
    assert.equal(AUFBAU_JE_SPIELART.extreme.lockereMauerregel, true);
    const neu = erstellePartie({ ...DEFAULT_REGELN, variante: 'extreme' }, [0, 1], 3);
    const alt = erstellePartie({ ...VORGABE_ALT, variante: 'extreme' }, [0, 1], 3);
    assert.equal(neu.regeln.lockereMauerregel, true);
    assert.equal('lockereMauerregel' in alt.regeln, false);
  });

  it('weist eine Mauerregel ab, die kein Ja/Nein ist', () => {
    assert.ok(pruefeRegeln({ ...DEFAULT_REGELN, lockereMauerregel: 'ja' }).length > 0);
    assert.ok(
      pruefeRegeln({
        ...DEFAULT_REGELN,
        aufbauJeSpielart: { build: { ...AUFBAU_JE_SPIELART.build, lockereMauerregel: 1 } },
      }).length > 0,
    );
  });
});

// ---------------------------------------------------------------------------
// Punkt 20: die gelockerte Mauerregel
// ---------------------------------------------------------------------------

/*
 * Ein 4 x 3-Brett, Sitz 0 unten links (Platz 8), Sitz 1 oben rechts (3):
 *
 *    0  1  2  3
 *    4  5  6  7
 *    8  9 10 11
 */
describe('Mauerregel 20 gelockert (Build und Extreme ab dem 06.12.2026)', () => {
  const basis = {
    spalten: 4,
    zeilen: 3,
    farben: 6,
    variante: 'build',
    barrieren: 5,
    mauerfreieZuege: 0,
  } as const;
  const locker: FillerRegeln = { ...basis, lockereMauerregel: true };
  const streng: FillerRegeln = basis;
  const darf = (p: FillerPartie, sitz: number, a: number, b: number): boolean =>
    moeglicheBarrieren(p, sitz).some(([x, y]) => kante(x, y) === kante(a, b));

  it('erlaubt, sich selbst ganz abzuschneiden — der Gegner erreicht die Felder noch', () => {
    // Sitz 0 auf 8, Wand 4:8 steht schon; 8:9 schliesst ihn ein.
    const besitzer = besitzAus(12, { 0: [8], 1: [3] });
    const neu = stand(locker, [0, 1], besitzer, { barrieren: ['4:8'], dran: 0 });
    assert.equal(darf(neu, 0, 8, 9), true);
    // Strenge Regel: Er verloere jedes Feld, also verboten.
    const alt = stand(streng, [0, 1], besitzer, { barrieren: ['4:8'], dran: 0 });
    assert.equal(darf(alt, 0, 8, 9), false);
  });

  it('verbietet, einen ANDEREN ganz abzuschneiden', () => {
    const besitzer = besitzAus(12, { 0: [8], 1: [3] });
    const p = stand(locker, [0, 1], besitzer, { barrieren: ['4:8'], dran: 1 });
    assert.equal(darf(p, 1, 8, 9), false);
  });

  it('verbietet einen Kaefig: der Andere behaelt Felder, aber keinen Kontakt mehr (07.12.2026)', () => {
    // Sitz 0 auf 8, Feld 4 bei ihm; 0:4 und 4:5 stehen. 8:9 sperrte ihn mit
    // Feld 4 ein, das sonst keiner erreicht — einmauern, nur mit Futter.
    const besitzer = besitzAus(12, { 0: [8], 1: [3] });
    const p = stand(locker, [0, 1], besitzer, { barrieren: ['0:4', '4:5'], dran: 1 });
    assert.equal(darf(p, 1, 8, 9), false);
    // Sich selbst so einzusperren bleibt erlaubt.
    assert.equal(darf({ ...p, dran: 0 }, 0, 8, 9), true);
  });

  it('laesst eine Mauer zu, wenn der Andere schon vorher keinen Kontakt hatte', () => {
    // Sitz 0 ist schon mit Feld 4 allein (0:4, 4:5, 8:9); eine Mauer am
    // anderen Ende des Bretts nimmt ihm nichts, was er noch haette.
    const besitzer = besitzAus(12, { 0: [8], 1: [3] });
    const p = stand(locker, [0, 1], besitzer, { barrieren: ['0:4', '4:5', '8:9'], dran: 1 });
    assert.equal(darf(p, 1, 2, 3), true);
  });

  it('erlaubt, dem Gegner ein einzelnes Feld abzuriegeln, das ich noch erreiche', () => {
    // Sitz 0 haelt 4 und 8; Feld 0 erreicht er ueber 4, Sitz 1 ueber 1.
    const besitzer = besitzAus(12, { 0: [4, 8], 1: [3] });
    const neu = stand(locker, [0, 1], besitzer, { dran: 0 });
    assert.equal(darf(neu, 0, 0, 1), true);
    const alt = stand(streng, [0, 1], besitzer, { dran: 0 });
    assert.equal(darf(alt, 0, 0, 1), false);
  });

  it('verbietet eine Mauer, nach der ein freies Feld fuer niemanden mehr erreichbar ist', () => {
    // Feld 0 haengt nur noch ueber 4 am Brett (0:1 steht); 0:4 machte es zum Loch.
    const besitzer = besitzAus(12, { 0: [8], 1: [3] });
    for (const sitz of [0, 1]) {
      const p = stand(locker, [0, 1], besitzer, { barrieren: ['0:1'], dran: sitz });
      assert.equal(darf(p, sitz, 0, 4), false, `Sitz ${sitz}`);
    }
  });

  it('laesst den Bot eine ganze Partie lang nur erlaubte Mauern setzen', () => {
    for (const variante of ['build', 'extreme'] as const) {
      for (const saat of [1, 2, 3]) {
        let p = erstellePartie({ ...DEFAULT_REGELN, variante }, [0, 1], saat);
        let n = 0;
        // `fuehreAus` wirft bei jeder Mauer, die `moeglicheBarrieren` nicht nennt.
        while (!p.fertig && n++ < 600) p = fuehreAus(p, p.dran, botZug(sichtFuer(p, p.dran)));
        assert.equal(p.fertig, true, `${variante}/${saat}`);
      }
    }
  });
});

// ---------------------------------------------------------------------------
// Punkt 11: neun Farben zu viert
// ---------------------------------------------------------------------------

describe('Extreme zu viert: neun Farben (ab dem 06.12.2026)', () => {
  const extreme = { ...DEFAULT_REGELN, variante: 'extreme' as const };

  it('baut den Vierertisch mit neun Farben, den Zweiertisch weiter mit sieben', () => {
    assert.equal(farbzahl(extreme, 4), 9);
    assert.equal(farbzahl(extreme, 2), 7);
    assert.equal(farbzahl(extreme), 7);
    const vier = erstellePartie(extreme, [0, 1, 2, 3], 'cd'.repeat(16));
    assert.equal(vier.regeln.farben, 9);
    assert.equal('farbenZuViert' in vier.regeln, false);
    assert.equal(sichtFuer(vier, 0).farbzahl, 9);
    // Vier Sperren, fuenf bleiben zur Wahl.
    const farben = filler.legalActions(vier, 0).filter((a) => a.typ === 'faerben');
    assert.equal(farben.length, 5);
    assert.ok(vier.feld.some((f) => f >= 7), 'die neuen Farben liegen auch auf dem Brett');
    assert.equal(erstellePartie(extreme, [0, 1], 'cd'.repeat(16)).regeln.farben, 7);
  });

  it('nimmt den Vierertisch an', () => {
    assert.deepEqual(filler.validateConfig(extreme, 4, 1), []);
  });

  it('Gegenprobe: ein Vierertisch von vorher bleibt bei sieben', () => {
    const alt = erstellePartie({ ...VORGABE_ALT, variante: 'extreme' }, [0, 1, 2, 3], 'cd'.repeat(16));
    assert.equal(alt.regeln.farben, 7);
  });

  it('eine ausdrueckliche Farbzahl gewinnt auch zu viert', () => {
    assert.equal(farbzahl({ ...extreme, farben: 8 }, 4), 8);
  });

  it('weist eine Farbzahl zu viert ausserhalb von 4 bis 9 ab', () => {
    assert.ok(pruefeRegeln({ ...extreme, farbenZuViert: { extreme: 10 } }).length > 0);
    assert.ok(pruefeRegeln({ ...extreme, farbenZuViert: { extreme: 3 } }).length > 0);
    assert.ok(pruefeRegeln({ ...extreme, farbenZuViert: 9 }).length > 0);
  });

  it('spielt mit Bots bis zum Ende', () => {
    let p = erstellePartie(extreme, [0, 1, 2, 3], 'ef'.repeat(16));
    let n = 0;
    while (!p.fertig && n++ < 2000) p = fuehreAus(p, p.dran, botZug(sichtFuer(p, p.dran)));
    assert.equal(p.fertig, true);
  });
});

// ---------------------------------------------------------------------------
// Punkt 24: Ende, sobald der Sieg feststeht
// ---------------------------------------------------------------------------

describe('Ende, sobald der Sieg feststeht (ab dem 06.12.2026)', () => {
  const klar: FillerRegeln = {
    spalten: 4,
    zeilen: 3,
    farben: 6,
    variante: 'klar',
    barrieren: 0,
    ende: 'entschieden',
  };

  it('endet mit einem umkaempften Feld, wenn es am Sieg nichts mehr aendert', () => {
    /*
     *    .  .  .  1       Sicher(0) = 7, Hoechstens(1) = 1 + 4 = 5
     *    0  0  0  .       Alle vier freien Felder sind umkaempft — sie
     *    0  0  0  0       bleiben neutral, verteilt wird nichts.
     */
    const p = stand(klar, [0, 1], besitzAus(12, { 0: [4, 5, 6, 8, 9, 10, 11], 1: [3] }));
    assert.deepEqual(entschiedenVerteilung(p), []);
  });

  it('laeuft weiter, solange der Hintere noch vorbeiziehen kann', () => {
    // Sicher(0) = 5, Hoechstens(1) = 1 + 6 = 7.
    const p = stand(klar, [0, 1], besitzAus(12, { 0: [4, 5, 8, 9, 10], 1: [3] }));
    assert.equal(entschiedenVerteilung(p), null);
  });

  it('verteilt, was nur einer erreicht, und laesst Umkaempftes neutral', () => {
    /*
     *    .  .  .  1       Die Wand 3:7 trennt {7, 11} von Sitz 1: Sie gehoeren
     *    0  0  0  .       Sitz 0 allein. {0, 1, 2} erreichen beide.
     *    0  0  0  .       Sicher(0) = 6 + 2 = 8, Hoechstens(1) = 1 + 3 = 4.
     */
    const vorher = stand(klar, [0, 1], besitzAus(12, { 0: [4, 5, 6, 8, 9, 10], 1: [3] }), {
      barrieren: ['3:7'],
    });
    const verteilt = entschiedenVerteilung(vorher);
    assert.deepEqual(
      verteilt?.map((e) => [e.platz, e.sitz]).sort((a, b) => a[0]! - b[0]!),
      [
        [7, 0],
        [11, 0],
      ],
    );
  });

  it('beendet die Partie im Zug, nennt die neutralen Felder und zeigt sie erst danach', () => {
    /*
     * Ein Zug von Sitz 1, der nichts einbringt (seine Nachbarn tragen andere
     * Farben), reicht: Danach wird geprueft, und der Stand ist entschieden.
     */
    const besitzer = besitzAus(12, { 0: [4, 5, 6, 8, 9, 10, 11], 1: [3] });
    const p = stand(klar, [0, 1], besitzer, { dran: 1 });
    // Vor dem Zug steht nichts davon in der Sicht.
    assert.equal(sichtFuer(p, 0).autoEndeNeutral, undefined);
    const frei = new Set(
      filler.legalActions(p, 1).flatMap((a) => (a.typ === 'faerben' ? [a.farbe] : [])),
    );
    const nachbarn = new Set([p.feld[2], p.feld[7]]);
    const leer = [...frei].find((f) => !nachbarn.has(f));
    assert.notEqual(leer, undefined);
    const danach = fuehreAus(p, 1, { typ: 'faerben', farbe: leer! });
    assert.equal(danach.fertig, true);
    assert.deepEqual(danach.autoEnde, []);
    assert.deepEqual(danach.autoEndeNeutral, [0, 1, 2, 7]);
    assert.deepEqual(sichtFuer(danach, 1).autoEndeNeutral, [0, 1, 2, 7]);
    assert.equal(sieger(danach), 0);
  });

  it('Gegenprobe: ein Tisch ohne `ende` spielt weiter', () => {
    const { ende: _weg, ...alt } = klar;
    const besitzer = besitzAus(12, { 0: [4, 5, 6, 8, 9, 10, 11], 1: [3] });
    const p = stand(alt, [0, 1], besitzer, { dran: 1 });
    const farbe = filler.legalActions(p, 1).find((a) => a.typ === 'faerben')!;
    const danach = fuehreAus(p, 1, farbe);
    // Hoechstens die alte Pruefung greift — und die verlangt, dass nichts mehr umkaempft ist.
    assert.equal(danach.autoEndeNeutral, undefined);
  });

  it('zaehlt Sterne doppelt', () => {
    const besitzer = besitzAus(12, { 0: [4, 5, 6, 8, 9, 10, 11], 1: [3] });
    // Ein Stern unter den umkaempften: Hoechstens(1) = 6 < 7, entschieden.
    assert.notEqual(entschiedenVerteilung(stand(klar, [0, 1], besitzer, { sterne: [0] })), null);
    // Zwei: Hoechstens(1) = 7, nicht mehr kleiner als Sicher(0) = 7.
    assert.equal(entschiedenVerteilung(stand(klar, [0, 1], besitzer, { sterne: [0, 1] })), null);
  });

  it('rechnet den Punktzuschlag fuer Sitz 1 mit (Klar +2)', () => {
    const besitzer = besitzAus(12, { 0: [4, 5, 6, 8, 9, 10, 11], 1: [3] });
    const mit = stand({ ...klar, punkteZuschlagSitz1: 2 }, [0, 1], besitzer);
    // Hoechstens(1) = 1 + 4 + 2 = 7, Sicher(0) = 7: nicht entschieden.
    assert.equal(entschiedenVerteilung(mit), null);
  });

  it('zu viert gegen alle, die noch mitspielen — Ausgeschiedene zaehlen nicht', () => {
    /*
     *    2  .  .  1       4 x 4, Sitz 2 oben links, 1 oben rechts, 3 unten
     *    0  0  .  .       rechts, 0 unten links. Frei: 1, 2, 6, 7 — alle
     *    0  0  0  3       umkaempft. Sicher(0) = 8, Hoechstens(1) = 5,
     *    0  0  0  3       Hoechstens(3) = 6.
     */
    const regeln: FillerRegeln = { ...klar, spalten: 4, zeilen: 4, variante: 'extreme', farben: 9 };
    const besitzer = besitzAus(16, { 0: [4, 5, 8, 9, 10, 12, 13, 14], 1: [3], 2: [0], 3: [11, 15] });
    const p = stand(regeln, [0, 1, 2, 3], besitzer);
    // Sitz 2 mit (gestellten) neun Punkten koennte noch vorbeiziehen ...
    const mitZwei = { ...p, punkte: { ...p.punkte, 2: 9 } };
    assert.equal(entschiedenVerteilung(mitZwei), null);
    // ... ausgeschieden nicht mehr.
    assert.deepEqual(entschiedenVerteilung({ ...mitZwei, ausgeschieden: [2] }), []);
  });

  /*
   * Der Kern der Regel: Das fruehe Ende nimmt den Sieger nur vorweg. Gespielt
   * wird mit dem echten Bot; wo die Partie frueh endet, spielt dieselbe
   * Partie vom Stand davor OHNE jedes Auto-Ende weiter — und muss beim selben
   * Sieger ankommen, egal wie die restlichen Zuege fallen.
   */
  for (const variante of ['nebel', 'klar', 'build', 'extreme'] as const satisfies readonly FillerVariante[]) {
    it(`${variante}: das fruehe Ende aendert den Sieger nicht`, () => {
      let frueh = 0;
      for (let saat = 1; saat <= 12; saat++) {
        let p = erstellePartie({ ...DEFAULT_REGELN, variante }, [0, 1], saat);
        let vorher = p;
        let n = 0;
        while (!p.fertig && n++ < 600) {
          vorher = p;
          p = fuehreAus(p, p.dran, botZug(sichtFuer(p, p.dran)));
        }
        if ((p.autoEndeNeutral?.length ?? 0) === 0) continue;
        frueh++;
        let weiter = fuehreAusOhneAutoEnde(vorher, vorher.dran, botZug(sichtFuer(vorher, vorher.dran)));
        n = 0;
        while (!weiter.fertig && n++ < 600) {
          weiter = fuehreAusOhneAutoEnde(weiter, weiter.dran, botZug(sichtFuer(weiter, weiter.dran)));
        }
        assert.equal(sieger(weiter), sieger(p), `${variante}/${saat}`);
      }
      assert.ok(frueh > 0, `${variante}: keine Partie endete frueh — der Test prueft dann nichts`);
    });
  }
});
