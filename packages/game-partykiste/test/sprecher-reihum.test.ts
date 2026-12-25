/**
 * Wer bei „Zehn Sekunden" spricht und bei „Wellenlaenge" den Hinweis gibt,
 * im Team-Abend (25.12.2026).
 *
 * Beide haben je Runde nur EINEN, der dran ist; die Reihe laeuft also ueber
 * die Runden und nicht in ihnen. Bis dahin ging sie stur nach Sitznummer, und
 * nach einem Tausch des Oeffners sprach dasselbe Lager mehrmals nacheinander.
 *
 * Die erwarteten Folgen stehen AUSGESCHRIEBEN da und werden nicht mit
 * `reihumFolge` gerechnet, sonst pruefte der Test die Regel gegen sich selbst.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_REGELN,
  amZug,
  ausstieg,
  erzeugePartie,
  partykiste,
  sichtFuer,
  verarbeite,
  type PartykistePartie,
} from '../src/index.js';

const SITZE = 6;
/** Zwei volle Kreise zu sechst. */
const RUNDEN = 12;
/** Mehrere Saaten: Der Anfang ist ausgelost, und jeder Einstieg muss stimmen. */
const SAATEN = [1, 2, 3, 4, 5, 6, 7, 8];
const ARTEN = ['zehnsekunden', 'wellenlaenge'] as const;
type Art = (typeof ARTEN)[number];
const ANFANG_OHNE_LAGER: Record<Art, readonly number[]> = { zehnsekunden: [0, 1, 3, 5, 3, 5, 3, 3], wellenlaenge: [0, 0, 0, 2, 5, 2, 2, 3] };

function teamAbend(art: Art, saat: number, tausch: readonly number[], botSitze: readonly number[] = []): PartykistePartie {
  const regeln = { ...DEFAULT_REGELN, modus: 'team' as const, minispiele: [art] };
  let p = erzeugePartie({ regeln, saat, sitze: SITZE, runden: RUNDEN, botSitze });
  for (const sitz of tausch) p = verarbeite(p, 0, { art: 'lagerwechsel', sitz });
  return verarbeite(p, 0, { art: 'bereit' });
}

function werSpricht(p: PartykistePartie): number {
  if (p.runde.art === 'zehnsekunden') return p.runde.sprecher;
  if (p.runde.art === 'wellenlaenge') return p.runde.geber;
  throw new Error(`unerwartetes Minispiel ${p.runde.art}`);
}

/** Spielt bis Runde `nr` (oder bis zum Schluss); jeder Sitz handelt wie ein Bot. */
function bisRunde(p: PartykistePartie, nr: number): PartykistePartie {
  let stand = p;
  for (let i = 0; i < 2000 && !stand.fertig && stand.rundeNr < nr; i++) {
    const sitz = amZug(stand);
    if (sitz === null) throw new Error('niemand ist am Zug');
    stand = verarbeite(stand, sitz, partykiste.botAction(sichtFuer(stand, sitz), stand.botStufe));
  }
  return stand;
}

/** Wer in jeder Runde ab hier spricht, bis zum Ende der Partie. */
function reihe(p: PartykistePartie): number[] {
  const dran: number[] = [];
  let stand = p;
  while (!stand.fertig) {
    dran.push(werSpricht(stand));
    stand = bisRunde(stand, stand.rundeNr + 1);
  }
  return dran;
}

/** `zahl` Sitze der ausgeschriebenen Folge im Kreis, ab `start` (einschliesslich). */
function kreis(folge: readonly number[], start: number, zahl: number): number[] {
  const ab = folge.indexOf(start);
  assert.notEqual(ab, -1, `Sitz ${start} gehoert nicht in die Folge ${folge.join(',')}`);
  return Array.from({ length: zahl }, (_, i) => folge[(ab + i) % folge.length]!);
}

function pruefe(p: PartykistePartie, folge: readonly number[], saat: number): void {
  assert.deepEqual(reihe(p), kreis(folge, werSpricht(p), RUNDEN), `Saat ${saat}`);
}

for (const art of ARTEN) {
  test(`${art}: vier gegen zwei, zwei volle Kreise im Wechsel, die Uebrigen am Ende`, () => {
    for (const saat of SAATEN) {
      const p = teamAbend(art, saat, [1]);
      assert.deepEqual(p.lager, [0, 0, 0, 1, 0, 1]);
      pruefe(p, [0, 3, 1, 5, 2, 4], saat);
    }
  });

  test(`${art}: drei gegen drei nach einem Tausch, die Lager strikt im Wechsel`, () => {
    for (const saat of SAATEN) {
      const p = teamAbend(art, saat, [1, 4]);
      assert.deepEqual(p.lager, [0, 0, 0, 1, 1, 1]);
      pruefe(p, [0, 3, 1, 4, 2, 5], saat);
    }
  });

  test(`${art}: ein Bot spricht nicht und reisst keine Luecke in den Wechsel`, () => {
    for (const saat of SAATEN) {
      const p = teamAbend(art, saat, [1, 4], [3]);
      assert.deepEqual(p.lager, [0, 0, 0, 1, 1, 1]);
      pruefe(p, [0, 4, 1, 5, 2], saat);
    }
  });

  test(`${art}: geht der einzige Mensch, sprechen die Bots, ebenfalls im Wechsel der Lager`, () => {
    for (const saat of SAATEN) {
      const regeln = { ...DEFAULT_REGELN, modus: 'team' as const, minispiele: [art] };
      let p = erzeugePartie({ regeln, saat, sitze: SITZE, runden: RUNDEN, botSitze: [1, 2, 3, 4, 5] });
      p = verarbeite(p, 0, { art: 'lagerwechsel', sitz: 1 });
      p = verarbeite(p, 0, { art: 'lagerwechsel', sitz: 4 });
      /* Geht der Oeffner, endet die Aufstellung von selbst. */
      p = ausstieg(p, 0);
      assert.equal(p.aufstellung, false);
      assert.deepEqual(p.lager, [0, 0, 0, 1, 1, 1]);
      pruefe(p, [1, 3, 2, 4, 5], saat);
    }
  });

  test(`${art}: wer vor Runde 1 ausgestiegen ist, wird uebersprungen`, () => {
    for (const saat of SAATEN) {
      const regeln = { ...DEFAULT_REGELN, modus: 'team' as const, minispiele: [art] };
      let p = erzeugePartie({ regeln, saat, sitze: SITZE, runden: RUNDEN });
      p = verarbeite(p, 0, { art: 'lagerwechsel', sitz: 1 });
      p = verarbeite(p, 0, { art: 'lagerwechsel', sitz: 4 });
      p = verarbeite(ausstieg(p, 3), 0, { art: 'bereit' });
      pruefe(p, [0, 4, 1, 5, 2], saat);
    }
  });

  test(`${art}: steigt mittendrin einer aus, laeuft der Kreis ohne ihn im Wechsel weiter`, () => {
    for (const saat of SAATEN) {
      /* In Runde 1 geht Sitz 1; danach bleiben zehn Runden, zwei volle Kreise zu fuenft. */
      const p = bisRunde(ausstieg(bisRunde(teamAbend(art, saat, [1, 4]), 1), 1), 2);
      assert.deepEqual(reihe(p), kreis([0, 3, 2, 4, 5], werSpricht(p), RUNDEN - 2), `Saat ${saat}`);
    }
  });

  test(`${art}: ohne Lager bleibt es Sitz fuer Sitz, auch mit Bot und Ausgestiegenem`, () => {
    const regeln = { ...DEFAULT_REGELN, minispiele: [art] };
    for (const saat of SAATEN) {
      pruefe(erzeugePartie({ regeln, saat, sitze: SITZE, runden: RUNDEN }), [0, 1, 2, 3, 4, 5], saat);
      const mitBot = erzeugePartie({ regeln, saat, sitze: SITZE, runden: RUNDEN, botSitze: [3] });
      pruefe(mitBot, [0, 1, 2, 4, 5], saat);
      const p = bisRunde(ausstieg(mitBot, 1), 1);
      assert.deepEqual(reihe(p), kreis([0, 2, 4, 5], werSpricht(p), RUNDEN - 1), `Saat ${saat}`);
    }
  });

  test(`${art}: ohne Lager faengt derselbe Sitz an wie bisher`, () => {
    /* Am Stand vor der Aenderung abgelesen, Saat 1 bis 8. */
    const regeln = { ...DEFAULT_REGELN, minispiele: [art] };
    const anfang = SAATEN.map((saat) => werSpricht(erzeugePartie({ regeln, saat, sitze: SITZE, runden: RUNDEN })));
    assert.deepEqual(anfang, ANFANG_OHNE_LAGER[art]);
  });

  test(`${art}: nach dem Aufstellen aendert niemand mehr die Lager`, () => {
    let p = teamAbend(art, 1, [1]);
    while (!p.fertig) {
      const stand = p;
      assert.deepEqual(stand.lager, [0, 0, 0, 1, 0, 1]);
      assert.throws(() => verarbeite(stand, 0, { art: 'lagerwechsel', sitz: 1 }));
      p = bisRunde(stand, stand.rundeNr + 1);
    }
  });

  /*
   * Ein Deploy mitten in der Partie: Die laufende Runde behaelt den Sprecher,
   * der im Schnappschuss steht; erst die naechste waehlt nach der neuen Folge.
   */
  test(`${art}: ein Schnappschuss mit einem Sprecher nach alter Sitzfolge laeuft bis zum Ende`, () => {
    const frisch = teamAbend(art, 3, [1]);
    for (let alterSprecher = 0; alterSprecher < SITZE; alterSprecher++) {
      const runde =
        frisch.runde.art === 'zehnsekunden'
          ? { ...frisch.runde, sprecher: alterSprecher }
          : frisch.runde.art === 'wellenlaenge'
            ? { ...frisch.runde, geber: alterSprecher }
            : assert.fail();
      const alt: PartykistePartie = { ...frisch, runde };
      const p = partykiste.deserialize(JSON.parse(JSON.stringify(partykiste.serialize(alt))));
      assert.deepEqual(p, alt);
      const dran = reihe(p);
      assert.equal(dran.length, RUNDEN);
      assert.equal(dran[0], alterSprecher);
      assert.deepEqual(dran.slice(1), kreis([0, 3, 1, 5, 2, 4], dran[1]!, RUNDEN - 1));
    }
  });
}
