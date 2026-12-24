/**
 * Kategorien-Battle, Bombe und Koenigsbecher im Team-Abend (24.12.2026).
 *
 * Die drei laufen im Kreis statt einmal herum und schalteten deshalb an der
 * Folge der Lager vorbei, stur nach Sitznummer. Hatte der Tischoeffner beim
 * Aufstellen getauscht, war dasselbe Lager mehrmals hintereinander dran.
 *
 * Die erwarteten Folgen stehen hier AUSGESCHRIEBEN und werden nicht mit
 * `reihumFolge` gerechnet — sonst pruefte der Test die Regel gegen sich selbst.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_REGELN,
  KOENIGSBECHER_KARTEN_JE_SITZ,
  amZug,
  ausstieg,
  erzeugePartie,
  partykiste,
  verarbeite,
  type KoenigsbecherRunde,
  type MinispielId,
  type PartykistePartie,
} from '../src/index.js';

const SITZE = 6;
/** Lager [0,0,0,1,0,1]: vier gegen zwei. Am Ende steht das groessere Lager zweimal nacheinander — gewollt. */
const LAGER = [0, 0, 0, 1, 0, 1];
const FOLGE_RUNDE_0 = [0, 3, 1, 5, 2, 4];
const FOLGE_RUNDE_1 = [3, 0, 5, 1, 2, 4];
const NACH_SITZ = [0, 1, 2, 3, 4, 5];
/** Mehrere Saaten, weil der Anfang ausgelost wird und jeder Einstieg in die Folge stimmen muss. */
const SAATEN = [1, 2, 3, 4, 5, 6, 7, 8];

function teamAbend(art: MinispielId, saat: number): PartykistePartie {
  const regeln = { ...DEFAULT_REGELN, modus: 'team' as const, minispiele: [art] };
  let p = erzeugePartie({ regeln, saat, sitze: SITZE, runden: 3 });
  p = verarbeite(p, 0, { art: 'lagerwechsel', sitz: 1 });
  p = verarbeite(p, 0, { art: 'bereit' });
  assert.deepEqual(p.lager, LAGER);
  return p;
}

function ohneLager(art: MinispielId, saat: number): PartykistePartie {
  return erzeugePartie({ regeln: { ...DEFAULT_REGELN, minispiele: [art] }, saat, sitze: SITZE, runden: 3 });
}

/** Legt die naechste Karte des Stapels auf einen Rang. */
function mitKarte(p: PartykistePartie, rang: number): PartykistePartie {
  const runde = p.runde as KoenigsbecherRunde;
  const stapel = [...runde.stapel];
  stapel[runde.naechste] = { ...stapel[runde.naechste]!, rang };
  return { ...p, runde: { ...runde, stapel } };
}

/** Zieht und legt eine Karte dieses Ranges fuer den, der dran ist. */
function karteSpielen(p: PartykistePartie, rang: number): PartykistePartie {
  const sitz = amZug(p)!;
  return verarbeite(verarbeite(mitKarte(p, rang), sitz, { art: 'ziehen' }), sitz, { art: 'legen', versatz: 0 });
}

/** Ein ganzer Zug: der, der dran ist, gibt an den naechsten ab. */
function einZug(p: PartykistePartie): PartykistePartie {
  switch (p.runde.art) {
    case 'kategorien':
      return verarbeite(p, amZug(p)!, { art: 'genannt' });
    case 'bombe':
      return verarbeite(p, amZug(p)!, { art: 'weitergeben' });
    case 'koenigsbecher':
      /* Die Drei trifft nur den Zieher selbst: kein Zeigen, keine Hand, der Zug geht einfach weiter. */
      return karteSpielen(p, 3);
    default:
      throw new Error(`unerwartetes Minispiel ${p.runde.art}`);
  }
}

/** Wer in den naechsten `zahl` Zuegen dran ist, dazu der Stand danach. */
function spiele(p: PartykistePartie, zahl: number): { dran: number[]; danach: PartykistePartie } {
  const dran: number[] = [];
  let stand = p;
  for (let i = 0; i < zahl; i++) {
    dran.push(amZug(stand)!);
    stand = einZug(stand);
  }
  return { dran, danach: stand };
}

/** `zahl` Sitze der Folge im Kreis, beginnend bei `start` (einschliesslich). */
function kreis(folge: readonly number[], start: number, zahl: number): number[] {
  const ab = folge.indexOf(start);
  return Array.from({ length: zahl }, (_, i) => folge[(ab + i) % folge.length]!);
}

for (const art of ['kategorien', 'bombe', 'koenigsbecher'] as const) {
  test(`${art}: im Team-Abend zwei volle Kreise in der Folge der Lager, ab dem ausgelosten Anfang`, () => {
    for (const saat of SAATEN) {
      const p = teamAbend(art, saat);
      const start = amZug(p)!;
      assert.deepEqual(spiele(p, 2 * SITZE).dran, kreis(FOLGE_RUNDE_0, start, 2 * SITZE), `Saat ${saat}`);
    }
  });

  test(`${art}: in der zweiten Runde faengt die Folge beim anderen Lager an`, () => {
    for (const saat of SAATEN) {
      let p = teamAbend(art, saat);
      /* Runde 0 zu Ende bringen — jedes Spiel auf seine Art. */
      if (art === 'kategorien') p = verarbeite(p, amZug(p)!, { art: 'gestockt' });
      else if (art === 'bombe') p = partykiste.advancePhase!(p);
      else p = spiele(p, 2 * SITZE).danach;
      assert.equal(p.runde.phase, 'ergebnis');
      for (const s of NACH_SITZ) p = verarbeite(p, s, { art: 'bereit' });
      assert.equal(p.rundeNr, 1);
      const start = amZug(p)!;
      assert.deepEqual(spiele(p, 2 * SITZE).dran, kreis(FOLGE_RUNDE_1, start, 2 * SITZE), `Saat ${saat}`);
    }
  });

  test(`${art}: steigt mittendrin aus, wer dran ist, geht es in der Folge der Lager weiter`, () => {
    for (const saat of SAATEN) {
      const vorher = spiele(teamAbend(art, saat), 4).danach;
      const weg = amZug(vorher)!;
      const p = ausstieg(vorher, weg);
      const nachWeg = kreis(FOLGE_RUNDE_0, weg, 2)[1]!;
      const uebrig = FOLGE_RUNDE_0.filter((s) => s !== weg);
      /* Beim Koenigsbecher hat jeder nur zwei Karten: Vier sind gezogen, es bleiben den fuenf anderen noch sechs. */
      const zuege = art === 'koenigsbecher' ? 6 : 2 * uebrig.length;
      assert.deepEqual(spiele(p, zuege).dran, kreis(uebrig, nachWeg, zuege), `Saat ${saat}, weg ${weg}`);
    }
  });

  test(`${art}: ein Ausgestiegener, der nicht dran ist, wird uebersprungen`, () => {
    for (const saat of SAATEN) {
      const vorher = spiele(teamAbend(art, saat), 2).danach;
      const dran = amZug(vorher)!;
      const weg = kreis(FOLGE_RUNDE_0, dran, 3)[2]!;
      const p = ausstieg(vorher, weg);
      const uebrig = FOLGE_RUNDE_0.filter((s) => s !== weg);
      const zuege = art === 'koenigsbecher' ? 8 : 2 * uebrig.length;
      assert.deepEqual(spiele(p, zuege).dran, kreis(uebrig, dran, zuege), `Saat ${saat}, weg ${weg}`);
    }
  });

  test(`${art}: ohne Lager bleibt es bei der Sitzreihenfolge, auch mit einem Ausgestiegenen`, () => {
    for (const saat of SAATEN) {
      const p = ohneLager(art, saat);
      const start = amZug(p)!;
      assert.deepEqual(spiele(p, 2 * SITZE).dran, kreis(NACH_SITZ, start, 2 * SITZE), `Saat ${saat}`);

      const vorher = spiele(p, 4).danach;
      const weg = amZug(vorher)!;
      const uebrig = NACH_SITZ.filter((s) => s !== weg);
      const erwartet = kreis(uebrig, (weg + 1) % SITZE, 6);
      assert.deepEqual(spiele(ausstieg(vorher, weg), 6).dran, erwartet, `Saat ${saat}, weg ${weg}`);
    }
  });
}

/** Wen die Karte trifft, fuer jeden Zieher eines ganzen Kreises. */
function ziele(p: PartykistePartie, rang: number, zahl: number): Map<number, readonly number[]> {
  const treffer = new Map<number, readonly number[]>();
  let stand = p;
  for (let i = 0; i < zahl; i++) {
    const sitz = amZug(stand)!;
    stand = karteSpielen(stand, rang);
    treffer.set(sitz, (stand.runde as KoenigsbecherRunde).letzte!.ziele);
  }
  return treffer;
}

test('koenigsbecher: „vor dir" und „nach dir" folgen im Team-Abend derselben Folge wie der Zug', () => {
  const p = teamAbend('koenigsbecher', 3);
  /* Folge 0, 3, 1, 5, 2, 4 — und im Kreis wieder 0. */
  const davor = ziele(p, 4, SITZE);
  assert.deepEqual(NACH_SITZ.map((s) => davor.get(s)), [[4], [3], [5], [0], [2], [1]]);
  const danach = ziele(p, 5, SITZE);
  assert.deepEqual(NACH_SITZ.map((s) => danach.get(s)), [[3], [5], [4], [1], [0], [2]]);
});

test('koenigsbecher: beide Karten ueberspringen im Team-Abend, wer ausgestiegen ist', () => {
  /* Ohne Sitz 5 bleibt 0, 3, 1, 2, 4. */
  const p = ausstieg(teamAbend('koenigsbecher', 3), 5);
  const da = [0, 1, 2, 3, 4];
  const davor = ziele(p, 4, 5);
  assert.deepEqual(da.map((s) => davor.get(s)), [[4], [3], [1], [0], [2]]);
  const danach = ziele(p, 5, 5);
  assert.deepEqual(da.map((s) => danach.get(s)), [[3], [2], [4], [1], [0]]);
});

test('koenigsbecher: ohne Lager treffen beide Karten die Sitznachbarn', () => {
  const p = ohneLager('koenigsbecher', 3);
  const davor = ziele(p, 4, SITZE);
  assert.deepEqual(NACH_SITZ.map((s) => davor.get(s)), [[5], [0], [1], [2], [3], [4]]);
  const danach = ziele(p, 5, SITZE);
  assert.deepEqual(NACH_SITZ.map((s) => danach.get(s)), [[1], [2], [3], [4], [5], [0]]);
});

/*
 * Ein Deploy mitten in der Runde: Der Schnappschuss stammt vom alten Stand,
 * der nach Sitznummer weitergeschaltet hat. Gespeichert ist der Zustand, nicht
 * die Zugliste — er laeuft ab hier in der neuen Folge weiter, und jeder zieht
 * trotzdem genau seine Karten.
 */
test('koenigsbecher: ein Schnappschuss aus der alten Sitzfolge laeuft bis zum Ende, jeder zieht gleich oft', () => {
  const frisch = teamAbend('koenigsbecher', 3);
  for (let gezogeneSitze = 1; gezogeneSitze < SITZE; gezogeneSitze++) {
    const alt: PartykistePartie = {
      ...frisch,
      runde: {
        ...(frisch.runde as KoenigsbecherRunde),
        amZug: gezogeneSitze,
        gezogen: NACH_SITZ.map((s) => (s < gezogeneSitze ? 1 : 0)),
        naechste: gezogeneSitze,
      },
    };
    let p = partykiste.deserialize(JSON.parse(JSON.stringify(partykiste.serialize(alt))));
    assert.deepEqual(p, alt);
    const rest = SITZE * KOENIGSBECHER_KARTEN_JE_SITZ - gezogeneSitze;
    p = spiele(p, rest).danach;
    assert.equal(p.runde.phase, 'ergebnis');
    assert.deepEqual((p.runde as KoenigsbecherRunde).gezogen, NACH_SITZ.map(() => KOENIGSBECHER_KARTEN_JE_SITZ));
  }
});
