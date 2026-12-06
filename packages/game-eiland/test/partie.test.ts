import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BERG,
  DEFAULT_REGELN,
  type EilandPartie,
  FLUSS,
  GRAS,
  GRAUTOENE,
  WASSER,
  abstand,
  amZug,
  erlaubteZuege,
  erstellePartie,
  fuehreAus,
  istBespielbar,
  istBereit,
  istLand,
  kontingent,
  LEERRUNDEN_MAX,
  nachbarn,
  platzierungen,
  preis,
  reichweite,
  sieger,
  spiegel,
  startEcke,
  waehlbare,
  ziele,
} from '../src/index.js';
import { botZug } from '../src/bot.js';
import { sichtFuer, zuschauerSicht } from '../src/sicht.js';

const SAAT = 'a1b2c3d4e5f60718293a4b5c6d7e8f90';
const { spalten, zeilen } = DEFAULT_REGELN;
const FELDER = spalten * zeilen;

function neu(saat: string | number = SAAT): EilandPartie {
  return erstellePartie(DEFAULT_REGELN, [0, 1], saat);
}

/** Spielt eine Runde zu Ende: beide geben ab, was der Bot vorschlaegt. */
function rundeMitBot(partie: EilandPartie): EilandPartie {
  let stand = partie;
  for (const sitz of [0, 1]) {
    if (stand.fertig || istBereit(stand, sitz)) continue;
    stand = fuehreAus(stand, sitz, botZug(sichtFuer(stand, sitz)));
  }
  return stand;
}

/** Einen Zettel abgeben. */
function plan(
  partie: EilandPartie,
  sitz: number,
  felder: readonly number[],
): EilandPartie {
  return fuehreAus(partie, sitz, { typ: 'plan', felder });
}

describe('Karte', () => {
  it('ist punktsymmetrisch — beide bekommen dasselbe Gelaende', () => {
    // Der Grund steht in karte.ts: Bei einem Spiel, dessen Ausgang an ein paar
    // Feldern haengt, ist Symmetrie der Unterschied zwischen "verloren" und
    // "unfair". Ueber viele Saaten geprueft, weil eine einzelne Karte den
    // Fehler leicht verfehlt.
    for (let s = 0; s < 40; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      for (let platz = 0; platz < FELDER; platz++) {
        assert.equal(
          partie.gelaende[platz],
          partie.gelaende[spiegel(platz, FELDER)],
          `Saat ${s}: Platz ${platz} und sein Spiegel unterscheiden sich`,
        );
      }
    }
  });

  it('kennt nur Gras, Wasser und Berg und laesst genug Gras uebrig', () => {
    for (let s = 0; s < 20; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      for (const art of partie.gelaende) {
        assert.ok(art === GRAS || art === WASSER || art === BERG, `Saat ${s}: Gelaende ${art}`);
      }
      const gras = partie.gelaende.filter((g) => g === GRAS).length;
      // Mehr als die Haelfte muss begehbar sein, sonst ist es kein Eiland,
      // sondern ein Teich.
      assert.ok(gras > FELDER / 2, `Saat ${s}: nur ${gras} Grasfelder`);
    }
  });

  it('haelt beide Startecken und deren Nachbarn frei', () => {
    for (let s = 0; s < 30; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      for (const sitz of [0, 1]) {
        const ecke = startEcke(sitz, spalten, zeilen);
        assert.equal(partie.gelaende[ecke], GRAS, `Saat ${s}: Ecke ${ecke} verbaut`);
        for (const n of nachbarn(ecke, spalten, zeilen)) {
          assert.equal(partie.gelaende[n], GRAS, `Saat ${s}: Nachbar ${n} der Ecke verbaut`);
        }
      }
    }
  });

  it('bleibt zusammenhaengend genug, dass beide fast alles erreichen', () => {
    for (let s = 0; s < 30; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      assert.ok(istBespielbar(partie.gelaende, DEFAULT_REGELN), `Saat ${s}`);
    }
  });

  it('gibt jedem Sitz genau ein Feld in seiner Ecke', () => {
    const partie = neu();
    assert.equal(partie.punkte[0], 1);
    assert.equal(partie.punkte[1], 1);
    assert.equal(partie.besitzer[startEcke(0, spalten, zeilen)], 0);
    assert.equal(partie.besitzer[startEcke(1, spalten, zeilen)], 1);
    assert.equal(partie.besitzer.filter((b) => b !== null).length, 2);
  });

  it('zieht die Grautoene unabhaengig vom Gelaende', () => {
    const partie = neu();
    assert.equal(partie.grau.length, FELDER);
    for (const ton of partie.grau) {
      assert.ok(ton >= 0 && ton < GRAUTOENE);
    }
    /*
     * Der eigentliche Test: Kein Grauton darf sich aus dem Gelaende ableiten
     * lassen. Waere er es, haette jedes Feld einer Gelaendeart denselben Ton —
     * geprueft wird also, dass unter den Grasfeldern mehr als ein Ton vorkommt.
     */
    const toeneAufGras = new Set(
      partie.grau.filter((_, platz) => partie.gelaende[platz] === GRAS),
    );
    assert.ok(toeneAufGras.size > 1);
  });
});

describe('Ornamente', () => {
  it('liegen zu Beginn in der Sollzahl und paarweise gespiegelt', () => {
    for (let s = 0; s < 20; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      const plaetze = [];
      for (let platz = 0; platz < FELDER; platz++) {
        if (partie.ornament[platz] !== null) plaetze.push(platz);
      }
      assert.equal(plaetze.length, DEFAULT_REGELN.ornamente, `Saat ${s}`);
      // Vier Ornamente sind zwei Paare: Zu jedem muss das Spiegelbild
      // ebenfalls eines tragen, sonst haette einer den kuerzeren Weg.
      for (const platz of plaetze) {
        assert.notEqual(
          partie.ornament[spiegel(platz, FELDER)],
          null,
          `Saat ${s}: Platz ${platz} ohne Gegenstueck`,
        );
      }
    }
  });

  it('liegen nicht in Reichweite des ersten Zuges', () => {
    for (let s = 0; s < 20; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      for (let platz = 0; platz < FELDER; platz++) {
        if (partie.ornament[platz] === null) continue;
        for (const sitz of [0, 1]) {
          assert.ok(
            abstand(platz, startEcke(sitz, spalten, zeilen), spalten) >= 2,
            `Saat ${s}: Ornament ${platz} liegt vor der Haustuer von Sitz ${sitz}`,
          );
        }
      }
    }
  });

  it('erhoehen das Kontingent und ruecken nach', () => {
    /*
     * Gebaut statt gespielt: Ein Ornament wird direkt neben Sitz 0 gelegt, und
     * dann wird es eingesammelt. So haengt der Test nicht daran, dass eine
     * zufaellige Karte irgendwann ein Ornament in Reichweite hat.
     */
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const ziel = nachbarn(ecke, spalten, zeilen).find((n) => partie.gelaende[n] === GRAS)!;
    const ornament = [...partie.ornament];
    ornament[ziel] = 0;
    const gestellt: EilandPartie = { ...partie, ornament };

    assert.equal(kontingent(gestellt, 0), 1);
    let stand = plan(gestellt, 0, [ziel]);
    stand = plan(stand, 1, []);

    assert.equal(stand.besitzer[ziel], 0);
    assert.equal(stand.gesammelt[0], 1);
    assert.equal(kontingent(stand, 0), 2, 'ein Ornament ist ein Feld mehr je Runde');
    assert.equal(stand.ornament[ziel], null, 'das eingesammelte liegt nicht mehr da');
    assert.equal(stand.bauwerk[ziel], 0, 'als Bauwerk bleibt es auf dem Feld stehen');
    const liegen = stand.ornament.filter((o) => o !== null).length;
    assert.equal(liegen, DEFAULT_REGELN.ornamente, 'ein neues ist nachgerueckt');
  });

  it('deckelt das Kontingent bei kontingentMax', () => {
    const partie = neu();
    const viele: EilandPartie = { ...partie, gesammelt: { 0: 20, 1: 0 } };
    assert.equal(kontingent(viele, 0), DEFAULT_REGELN.kontingentMax);
  });
});

/**
 * Ein gestelltes Brett: lauter Gras, keine Haeuser, die genannten Felder
 * vergeben. Gebaut und nicht gespielt — auf einer zufaelligen Karte dauert es
 * zwanzig Runden, bis sich zwei Gebiete beruehren, und welche Felder dann wem
 * gehoeren, haengt an jeder Zeile des Bots.
 */
function brett(
  felder: Record<number, { sitz: number; stufe?: number; bruecke?: boolean; haus?: boolean }>,
  extra: Partial<EilandPartie> = {},
): EilandPartie {
  const partie = neu();
  const besitzer: (number | null)[] = new Array(FELDER).fill(null);
  const stufe: number[] = new Array(FELDER).fill(0);
  const bruecke: boolean[] = new Array(FELDER).fill(false);
  const bauwerk: (number | null)[] = new Array(FELDER).fill(null);
  const gelaende: number[] = new Array(FELDER).fill(GRAS);
  const gesammelt: Record<number, number> = { 0: 0, 1: 0 };
  const punkte: Record<number, number> = { 0: 0, 1: 0 };
  for (const [platz, f] of Object.entries(felder)) {
    const p = Number(platz);
    besitzer[p] = f.sitz;
    stufe[p] = f.stufe ?? 1;
    punkte[f.sitz]!++;
    if (f.bruecke) {
      bruecke[p] = true;
      gelaende[p] = FLUSS;
    }
    if (f.haus) {
      bauwerk[p] = 0;
      gesammelt[f.sitz]!++;
    }
  }
  return {
    ...partie,
    gelaende,
    besitzer,
    stufe,
    bruecke,
    umkaempft: new Array(FELDER).fill(false),
    ornament: new Array(FELDER).fill(null),
    bauwerk,
    punkte,
    gesammelt,
    wahl: { 0: [], 1: [] },
    bereit: { 0: false, 1: false },
    ...extra,
  };
}

/** Beide Zettel abgeben und die Rundenmeldung des Feldes holen. */
function runde(
  partie: EilandPartie,
  null_: readonly number[],
  eins: readonly number[],
): EilandPartie {
  return plan(plan(partie, 0, null_), 1, eins);
}

function ergebnis(stand: EilandPartie, platz: number): string | undefined {
  return stand.letzte?.felder.find((f) => f.platz === platz)?.ergebnis;
}

/*
 * Zwei Gebiete in der obersten Zeile, dazwischen ein freies Feld:
 * 0 (Sitz 0) | 1 (frei) | 2 (Sitz 1). Die tiefere Zeile bleibt frei, damit
 * keine der Proben am automatischen Ende haengt.
 */
const STREIT = 1;
function streit(kontingentNull = 1, kontingentEins = 1): EilandPartie {
  return brett(
    { 0: { sitz: 0, stufe: 2 }, 2: { sitz: 1, stufe: 2 } },
    { gesammelt: { 0: kontingentNull - 1, 1: kontingentEins - 1 } },
  );
}

describe('Zettel', () => {
  it('laesst nur freies Land am eigenen Rand einnehmen', () => {
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const erlaubt = waehlbare(partie, 0);
    assert.ok(erlaubt.length > 0);
    for (const platz of erlaubt) {
      assert.ok(istLand(partie.gelaende[platz]));
      assert.equal(partie.besitzer[platz], null);
      assert.ok(nachbarn(ecke, spalten, zeilen).includes(platz));
    }
    for (let platz = 0; platz < FELDER; platz++) {
      if (!istLand(partie.gelaende[platz])) assert.ok(!erlaubt.includes(platz));
    }
  });

  it('weist ein Feld ab, das nicht an das eigene Gebiet grenzt', () => {
    const partie = neu();
    assert.throws(() => plan(partie, 0, [startEcke(1, spalten, zeilen)]), /Rand|verstaerkt/);
  });

  it('kennt keinen Vorstoss mehr: der Rand gilt, wie er zu Rundenbeginn war', () => {
    // Bis zum 06.12.2026 liess sich ein Feld HINTER einem gewaehlten nehmen.
    // Jetzt wird jedes Feld fuer sich entschieden, und dafuer muss jedes am
    // Gebiet liegen, das schon steht.
    const partie = streit(3, 1);
    const dahinter = STREIT + spalten; // unter dem freien Feld 1
    assert.ok(!waehlbare(partie, 0).includes(dahinter));
    assert.throws(() => plan(partie, 0, [STREIT, dahinter]), /Rand/);
  });

  it('legt mehrere Kacheln auf ein Feld, als Multimenge', () => {
    const partie = streit(3, 1);
    const stand = plan(partie, 0, [STREIT, STREIT, spalten]);
    assert.deepEqual(stand.wahl[0], [STREIT, STREIT, spalten]);
    assert.ok(istBereit(stand, 0));
  });

  it('nimmt hoechstens so viele Kacheln wie das Kontingent hergibt', () => {
    const partie = streit(2, 1);
    assert.equal(kontingent(partie, 0), 2);
    assert.throws(() => plan(partie, 0, [STREIT, STREIT, STREIT]), /Zu viele/);
    assert.doesNotThrow(() => plan(partie, 0, [STREIT]));
    assert.doesNotThrow(() => plan(partie, 0, []));
  });

  it('weist ein verstaerktes Feld ab — eigenes wie gegnerisches', () => {
    const partie = brett({ 0: { sitz: 0, stufe: 2 }, 1: { sitz: 1, stufe: 2 } });
    assert.throws(() => plan(partie, 0, [1]), /verstaerkt/);
    assert.throws(() => plan(partie, 0, [0]), /verstaerkt/);
  });

  it('erlaubt Angriff am Rand und Kacheln auf eigene Stufe-1-Felder', () => {
    const partie = brett({ 0: { sitz: 0, stufe: 2 }, 10: { sitz: 0 }, 1: { sitz: 1 } });
    const z = ziele(partie, 0);
    assert.deepEqual(z.angreifen, [1]);
    assert.deepEqual(z.eigene, [10]);
    assert.ok(z.einnehmen.includes(20));
    assert.equal(preis(partie, 0, 1), 2, 'erobern kostet unverteidigt zwei');
    assert.equal(preis(partie, 0, 10), 2, 'verstaerken kostet zwei');
    assert.equal(preis(partie, 0, 20), 1, 'einnehmen kostet eine');
  });

  it('verbucht einen zweiten Zettel nicht', () => {
    // Die Plattform verwirft eine wirkungslose Aktion (act in runtime/party.ts).
    // Dafuer muss dasselbe Objekt zurueckkommen, nicht nur ein gleiches.
    const partie = neu();
    const stand = plan(partie, 0, []);
    assert.equal(plan(stand, 0, []), stand);
    assert.deepEqual(erlaubteZuege(stand, 0), []);
  });
});

describe('Gleichzeitigkeit', () => {
  it('nennt den Sitz am Zug, der noch nicht abgegeben hat', () => {
    const partie = neu();
    assert.equal(amZug(partie), 0);
    const nachNull = plan(partie, 0, []);
    assert.equal(amZug(nachNull), 1, 'jetzt fehlt nur noch Sitz 1');
  });

  it('laesst Sitz 1 handeln, obwohl Sitz 0 am Zug steht', () => {
    /*
     * Der ganze Sinn des gleichzeitigen Zuges. Der Server prueft
     * `currentActor` beim Handeln nicht — wenn dieses Modul es doch taete,
     * muesste einer auf den anderen warten.
     */
    const partie = neu();
    assert.equal(amZug(partie), 0);
    const stand = plan(partie, 1, [waehlbare(partie, 1)[0]!]);
    assert.ok(istBereit(stand, 1));
    assert.equal(amZug(stand), 0);
  });

  it('loest erst auf, wenn beide abgegeben haben', () => {
    const partie = neu();
    const zielNull = waehlbare(partie, 0)[0]!;
    const nachNull = plan(partie, 0, [zielNull]);
    assert.equal(nachNull.besitzer[zielNull], null, 'noch nichts eingenommen');
    assert.equal(nachNull.runde, 1);

    const zielEins = waehlbare(nachNull, 1)[0]!;
    const aufgeloest = plan(nachNull, 1, [zielEins]);
    assert.equal(aufgeloest.besitzer[zielNull], 0);
    assert.equal(aufgeloest.stufe[zielNull], 1, 'frisch eingenommen ist Stufe 1');
    assert.equal(aufgeloest.besitzer[zielEins], 1);
    assert.equal(aufgeloest.runde, 2);
    assert.deepEqual(aufgeloest.wahl[0], [], 'die Zettel sind wieder leer');
  });

  it('haengt nicht davon ab, wer zuerst abgegeben hat', () => {
    const partie = streit(2, 2);
    const a = plan(plan(partie, 0, [STREIT, STREIT]), 1, [STREIT]);
    const b = plan(plan(partie, 1, [STREIT]), 0, [STREIT, STREIT]);
    assert.deepEqual(a, b);
  });
});

describe('Gebote', () => {
  it('freies Feld: wer mehr setzt, nimmt es', () => {
    const stand = runde(streit(2, 1), [STREIT, STREIT], [STREIT]);
    assert.equal(stand.besitzer[STREIT], 0);
    assert.equal(ergebnis(stand, STREIT), 'eingenommen');
    assert.deepEqual(stand.letzte?.felder.find((f) => f.platz === STREIT)?.gebote, { 0: 2, 1: 1 });
    assert.deepEqual(stand.letzte?.genommen[0], [STREIT]);
    assert.deepEqual(stand.letzte?.verfallen[1], [STREIT]);
    assert.deepEqual(stand.letzte?.kaempfe, [{ platz: STREIT, sieger: 0, einsatz: [0, 1] }]);
  });

  it('Gleichstand macht das Feld umkaempft — kein Muenzwurf mehr', () => {
    const stand = runde(streit(), [STREIT], [STREIT]);
    assert.equal(stand.besitzer[STREIT], null);
    assert.equal(stand.umkaempft[STREIT], true);
    assert.equal(ergebnis(stand, STREIT), 'umkaempft');
    assert.deepEqual(stand.letzte?.kaempfe, [], 'ohne Sieger kein Kampf in der alten Liste');
  });

  it('umkaempft: wer allein weiter investiert, nimmt es; sonst bleibt es umkaempft', () => {
    const umk = runde(streit(), [STREIT], [STREIT]);
    // Keiner setzt: bleibt umkaempft.
    const still = runde(umk, [], []);
    assert.equal(still.umkaempft[STREIT], true);
    // Beide setzen gleich viel: bleibt umkaempft.
    const wieder = runde(umk, [STREIT], [STREIT]);
    assert.equal(wieder.umkaempft[STREIT], true);
    // Nur einer: nimmt es.
    const allein = runde(umk, [], [STREIT]);
    assert.equal(allein.besitzer[STREIT], 1);
    assert.equal(allein.umkaempft[STREIT], false);
  });

  it('nicht gesetzte Kacheln verfallen und geben keinen Vorteil', () => {
    // Das alte "nicht gesetzt ist Einsatz" ist weg: Sitz 0 haelt zwei
    // Kacheln zurueck, Sitz 1 setzt eine — Sitz 1 nimmt das Feld.
    const stand = runde(streit(3, 1), [STREIT], [STREIT]);
    assert.equal(stand.umkaempft[STREIT], true);
    assert.deepEqual(stand.letzte?.reserve, { 0: 2, 1: 0 });
    const zwei = runde(streit(3, 1), [], [STREIT]);
    assert.equal(zwei.besitzer[STREIT], 1);
  });

  it('Fluss: Einnehmen kostet eine Kachel mehr und baut eine Bruecke', () => {
    const fluss = streit(2, 2);
    const gelaende = [...fluss.gelaende];
    gelaende[STREIT] = FLUSS;
    const partie = { ...fluss, gelaende };
    assert.equal(preis(partie, 0, STREIT), 2);
    // Eine Kachel bewirkt nichts — auch kein Unentschieden.
    const eine = runde(partie, [STREIT], [STREIT]);
    assert.equal(eine.besitzer[STREIT], null);
    assert.equal(eine.umkaempft[STREIT], false);
    assert.equal(ergebnis(eine, STREIT), 'nichts');
    // Zwei: Bruecke.
    const zwei = runde(partie, [STREIT, STREIT], [STREIT]);
    assert.equal(zwei.besitzer[STREIT], 0);
    assert.equal(zwei.bruecke[STREIT], true);
    // Zwei gegen zwei: umkaempft, keine Bruecke.
    const patt = runde(partie, [STREIT, STREIT], [STREIT, STREIT]);
    assert.equal(patt.umkaempft[STREIT], true);
    assert.equal(patt.bruecke[STREIT], false);
  });

  it('Erobern: Angriff muss den Widerstand 1 + Verteidigung uebertreffen', () => {
    // 0 (Sitz 0, Stufe 2) | 1 (Sitz 1, Stufe 1) | 2 (Sitz 1, Stufe 2)
    const front = brett(
      { 0: { sitz: 0, stufe: 2 }, 1: { sitz: 1 }, 2: { sitz: 1, stufe: 2 } },
      { gesammelt: { 0: 2, 1: 2 } },
    );
    const eins = runde(front, [1], []);
    assert.equal(eins.besitzer[1], 1, 'eine Kachel reicht nicht');
    assert.equal(ergebnis(eins, 1), 'gehalten');
    const zwei = runde(front, [1, 1], []);
    assert.equal(zwei.besitzer[1], 0, 'unverteidigt kostet Erobern zwei');
    assert.equal(zwei.stufe[1], 1);
    assert.equal(ergebnis(zwei, 1), 'erobert');
    assert.equal(zwei.punkte[0], 2);
    assert.equal(zwei.punkte[1], 1);
    const verteidigt = runde(front, [1, 1], [1]);
    assert.equal(verteidigt.besitzer[1], 1, 'zwei gegen 1 + 1 reicht nicht');
    const drei = runde(front, [1, 1, 1], [1]);
    assert.equal(drei.besitzer[1], 0, 'drei gegen 1 + 1 erobert');
  });

  it('Bruecke: kein Eigenwiderstand, nie verstaerkbar', () => {
    const front = brett(
      { 0: { sitz: 0, stufe: 2 }, 1: { sitz: 1, bruecke: true }, 2: { sitz: 1, stufe: 2 } },
      { gesammelt: { 0: 2, 1: 2 } },
    );
    assert.equal(preis(front, 0, 1), 1);
    assert.equal(preis(front, 1, 1), 0, 'die eigene Bruecke laesst sich nur halten');
    assert.equal(runde(front, [1], []).besitzer[1], 0, 'unverteidigt faellt sie fuer eine');
    assert.equal(runde(front, [1], [1]).besitzer[1], 1, 'eine gegen eine haelt');
    const nie = runde(front, [], [1, 1]);
    assert.equal(nie.stufe[1], 1);
    assert.equal(ergebnis(nie, 1), 'nichts');
    // Erobert bleibt die Bruecke eine Bruecke.
    assert.equal(runde(front, [1], []).bruecke[1], true);
  });

  it('Verstaerken: zwei Kacheln ohne Angriff machen Stufe 2, mit Angriff bricht es', () => {
    const front = brett(
      { 0: { sitz: 0, stufe: 2 }, 1: { sitz: 1 }, 2: { sitz: 1, stufe: 2 } },
      { gesammelt: { 0: 2, 1: 2 } },
    );
    const ruhig = runde(front, [], [1, 1]);
    assert.equal(ruhig.stufe[1], 2);
    assert.equal(ergebnis(ruhig, 1), 'verstaerkt');
    assert.ok(!ziele(ruhig, 0).angreifen.includes(1), 'Stufe 2 ist nicht mehr angreifbar');
    const gestoert = runde(front, [1], [1, 1]);
    assert.equal(gestoert.stufe[1], 1);
    assert.equal(gestoert.besitzer[1], 1);
    assert.equal(ergebnis(gestoert, 1), 'gebrochen');
  });

  it('ein Feld wird in einer Runde eingenommen ODER verstaerkt', () => {
    // Was diese Runde erst genommen wird, ist noch kein eigenes Feld.
    const partie = streit(3, 1);
    assert.ok(!ziele(partie, 0).eigene.includes(STREIT));
    const stand = runde(partie, [STREIT, STREIT, STREIT], []);
    assert.equal(stand.stufe[STREIT], 1);
  });

  it('ein erobertes Haus wechselt den Besitzer samt Einkommen', () => {
    const front = brett(
      { 0: { sitz: 0, stufe: 2 }, 1: { sitz: 1, haus: true }, 2: { sitz: 1, stufe: 2 } },
      { gesammelt: { 0: 1, 1: 1 } },
    );
    assert.equal(kontingent(front, 1), 2);
    const stand = runde(front, [1, 1], []);
    assert.equal(stand.besitzer[1], 0);
    assert.equal(stand.gesammelt[0], 1, 'das Haus zaehlt jetzt fuer den Eroberer');
    assert.equal(stand.gesammelt[1], 0);
    assert.equal(kontingent(stand, 1), 1);
    assert.equal(stand.letzte?.ornamente[0], 1);
  });

  it('ein eingesammeltes Haus wird zum Bauwerk und rueckt nach', () => {
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const ziel = nachbarn(ecke, spalten, zeilen).find((n) => istLand(partie.gelaende[n]))!;
    const ornament = [...partie.ornament];
    ornament[ziel] = 0;
    const stand = runde({ ...partie, ornament }, [ziel], []);
    assert.equal(stand.besitzer[ziel], 0);
    assert.equal(stand.gesammelt[0], 1);
    assert.equal(kontingent(stand, 0), 2);
    assert.equal(stand.ornament[ziel], null);
    assert.equal(stand.bauwerk[ziel], 0);
    assert.equal(stand.ornament.filter((o) => o !== null).length, DEFAULT_REGELN.ornamente);
  });
});

describe('Ende', () => {
  it('verteilt automatisch, sobald sich die Gebiete nicht mehr beruehren', () => {
    /*
     * Eine Wasserwand in Spalte 5 trennt die Karte. Links Sitz 0, rechts
     * Sitz 1, je ein Feld. Nach einer Runde (beide passen) gibt es nichts
     * mehr zu entscheiden: Jeder bekommt seine Haelfte, in Wellen.
     */
    const partie = brett({ 0: { sitz: 0, stufe: 2 }, 9: { sitz: 1, stufe: 2 } });
    const gelaende = partie.gelaende.map((g, p) => (p % spalten === 5 ? WASSER : g));
    const stand = runde({ ...partie, gelaende }, [], []);
    assert.ok(stand.fertig);
    const links = 5 * zeilen; // Spalten 0..4
    const rechts = 4 * zeilen; // Spalten 6..9
    assert.equal(stand.punkte[0], links);
    assert.equal(stand.punkte[1], rechts);
    assert.equal(stand.autoEnde?.length, links + rechts - 2);
    assert.deepEqual(stand.autoEndeNeutral, []);
    // Welle: Nachbarn des Startfeldes zuerst.
    const erste = stand.autoEnde!.filter((f) => f.welle === 1 && f.sitz === 0).map((f) => f.platz);
    assert.deepEqual(erste.sort((a, b) => a - b), [1, spalten]);
    assert.equal(sieger(stand), 0);
    assert.equal(amZug(stand), null);
  });

  it('endet vorzeitig, wenn der Sieg rechnerisch feststeht; Strittiges bleibt neutral', () => {
    /*
     * Sitz 0 haelt die oberen neun Zeilen bis auf Spalte 9 verstaerkt (81
     * Felder), Sitz 1 die Spalte 9 darueber, das unterste davon nur Stufe 1.
     * Unten rechts liegt eine Ecke, an die Sitz 1 direkt grenzt und Sitz 0
     * nur ueber das eroberbare Stufe-1-Feld: Beruehrung besteht noch, aber
     * Sitz 1 kann hoechstens 10 Felder bekommen, Sitz 0 hat 89 sicher.
     */
    const felder: Record<number, { sitz: number; stufe?: number }> = {};
    for (let y = 0; y < zeilen - 1; y++) {
      for (let x = 0; x < spalten - 1; x++) felder[y * spalten + x] = { sitz: 0, stufe: 2 };
      felder[y * spalten + spalten - 1] = { sitz: 1, stufe: 2 };
    }
    const unten = (zeilen - 1) * spalten;
    felder[unten - 1] = { sitz: 1, stufe: 1 };
    const roh = brett(felder);
    const gelaende = roh.gelaende.map((g, p) => (p === FELDER - 2 ? WASSER : g));
    const partie = { ...roh, gelaende };
    assert.ok(reichweite(partie, 0).has(FELDER - 1), 'Beruehrung besteht');
    const stand = runde(partie, [], []);
    assert.ok(stand.fertig);
    assert.equal(sieger(stand), 0);
    // Die unterste Zeile bis vor das Wasser erreicht nur Sitz 0.
    for (let x = 0; x < spalten - 2; x++) assert.equal(stand.besitzer[unten + x], 0);
    assert.equal(stand.besitzer[unten - 1], 1, 'das eroberbare Feld bleibt, wem es gehoert');
    // Die Ecke unten rechts grenzt an beide: neutral.
    assert.deepEqual(stand.autoEndeNeutral, [FELDER - 1]);
    assert.equal(stand.besitzer[FELDER - 1], null);
  });

  it('beendet einen Patt nach LEERRUNDEN_MAX Runden ohne Aenderung', () => {
    // Bruecke gegen Bruecke, jede Runde gehalten: Nichts aendert sich.
    const front = brett(
      { 0: { sitz: 0, stufe: 2 }, 1: { sitz: 1, bruecke: true }, 2: { sitz: 1, stufe: 2 } },
      { gesammelt: { 0: 2, 1: 2 } },
    );
    // Alles uebrige Land unter Wasser, damit niemand ausweichen kann.
    const gelaende = front.gelaende.map((g, p) => (p < 3 ? g : WASSER));
    let stand: EilandPartie = { ...front, gelaende };
    for (let i = 0; i < LEERRUNDEN_MAX; i++) {
      assert.ok(!stand.fertig, `schon nach ${i} Runden zu Ende`);
      stand = runde(stand, [1], [1]);
    }
    assert.ok(stand.fertig);
    assert.equal(stand.autoEnde, undefined, 'kein automatisches Ende, sondern die Notbremse');
  });

  it('kennt die Reichweite: freies Land und gegnerische Stufe-1-Felder', () => {
    const partie = brett({ 0: { sitz: 0, stufe: 2 }, 1: { sitz: 1 }, 2: { sitz: 1, stufe: 2 } });
    const r = reichweite(partie, 0);
    assert.ok(r.has(1), 'Stufe 1 laesst sich erobern');
    assert.ok(!r.has(2), 'Stufe 2 nie');
  });
});

describe('Sicht', () => {
  it('zeigt genau die Felder in Reichweite und sonst nichts', () => {
    const partie = neu();
    const sicht = sichtFuer(partie, 0);
    const ecke = startEcke(0, spalten, zeilen);
    for (let platz = 0; platz < FELDER; platz++) {
      const nah = abstand(platz, ecke, spalten) <= DEFAULT_REGELN.sichtweite;
      if (nah) {
        assert.equal(sicht.gelaende[platz], partie.gelaende[platz], `Platz ${platz} sollte sichtbar sein`);
      } else {
        assert.equal(sicht.gelaende[platz], null, `Platz ${platz} sollte im Nebel liegen`);
        assert.equal(sicht.ornament[platz], null);
        assert.equal(sicht.besitzer[platz], null);
      }
    }
  });

  it('verraet die Startecke des Gegners nicht', () => {
    const partie = neu();
    const sicht = sichtFuer(partie, 0);
    assert.equal(sicht.besitzer[startEcke(1, spalten, zeilen)], null);
    // Wohl aber, WIE VIEL er haelt — das steht bei jedem Flaechenspiel oben.
    assert.equal(sicht.punkte[1], 1);
    assert.equal(sicht.kontingent[1], 1);
  });

  it('gibt die Grautoene vollstaendig heraus, das Gelaende nicht', () => {
    const partie = neu();
    const sicht = sichtFuer(partie, 0);
    assert.deepEqual([...sicht.grau], [...partie.grau]);
    assert.ok(sicht.gelaende.some((g) => g === null));
  });

  it('haelt die Wahl des Gegners geheim', () => {
    const partie = neu();
    const ziel = waehlbare(partie, 1)[0]!;
    const stand = plan(partie, 1, [ziel]);
    const sicht = sichtFuer(stand, 0);
    assert.deepEqual([...sicht.wahl], [], 'die eigene Wahl ist leer');
    assert.equal(sicht.bereit[1], true, 'dass er abgegeben hat, sieht man');
    // Und nirgends steht, WAS er gewaehlt hat: Das Feld gehoert noch niemandem.
    assert.equal(JSON.stringify(sicht).includes(`"wahl":[${ziel}]`), false);
  });

  it('zeigt dem Zuschauer Besitz, aber kein freies Gelaende', () => {
    const partie = neu();
    const sicht = zuschauerSicht(partie);
    assert.equal(sicht.zuschauer, true);
    assert.equal(sicht.besitzer[startEcke(0, spalten, zeilen)], 0);
    assert.equal(sicht.besitzer[startEcke(1, spalten, zeilen)], 1);
    const freieMitGelaende = sicht.gelaende.filter(
      (g, platz) => g !== null && partie.besitzer[platz] === null,
    );
    assert.equal(freieMitGelaende.length, 0);
  });

  it('zeigt ein Bauwerk dem, der es sieht — und dem Zuschauer', () => {
    // Gebaut wie oben bei den Ornamenten: eines direkt neben Sitz 0, in der
    // ersten Runde eingesammelt.
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const ziel = nachbarn(ecke, spalten, zeilen).find((n) => partie.gelaende[n] === GRAS)!;
    const ornament = [...partie.ornament];
    ornament[ziel] = 1;
    let stand = plan({ ...partie, ornament }, 0, [ziel]);
    stand = plan(stand, 1, []);

    assert.equal(sichtFuer(stand, 0).bauwerk[ziel], 1, 'der Besitzer sieht sein Bauwerk');
    // Sitz 1 sitzt in der Ecke gegenueber, weit ausserhalb der Sichtweite:
    // Fuer ihn liegt das Feld im Nebel, Bauwerk eingeschlossen.
    assert.equal(sichtFuer(stand, 1).bauwerk[ziel], null);
    // Besetztes Land sieht der Zuschauer immer — samt dem, was darauf steht.
    assert.equal(zuschauerSicht(stand).bauwerk[ziel], 1);
    // Und als Ornament zaehlt es nicht mehr: nicht fuer die Sollzahl, nicht
    // fuer den Bot, der nur `ornament` liest.
    assert.equal(sichtFuer(stand, 0).ornament[ziel], null);
  });

  it('beschneidet die Rundenmeldung auf das Sichtbare', () => {
    const partie = neu();
    const zielEins = waehlbare(partie, 1)[0]!;
    let stand = plan(partie, 0, [waehlbare(partie, 0)[0]!]);
    stand = plan(stand, 1, [zielEins]);
    const sicht = sichtFuer(stand, 0);
    // Was Sitz 1 am anderen Ende der Karte genommen hat, geht Sitz 0 nichts an.
    assert.deepEqual(sicht.letzte?.genommen[1], []);
    assert.equal(sicht.letzte?.genommen[0]?.length, 1);
  });
});

describe('Spielart klar', () => {
  const KLAR = { ...DEFAULT_REGELN, variante: 'klar' as const };

  it('zeigt die ganze Karte, aber sonst aendert sich nichts', () => {
    const nebel = erstellePartie(DEFAULT_REGELN, [0, 1], SAAT);
    const klar = erstellePartie(KLAR, [0, 1], SAAT);
    // Dieselbe Saat, dieselbe Karte: Die Spielart ist eine Frage der SICHT und
    // keine des Aufbaus. Waere hier ein Unterschied, waeren es zwei Spiele.
    assert.deepEqual(klar.gelaende, nebel.gelaende);
    assert.deepEqual(klar.ornament, nebel.ornament);
    assert.deepEqual(waehlbare(klar, 0), waehlbare(nebel, 0));

    const sicht = sichtFuer(klar, 0);
    assert.equal(sicht.variante, 'klar');
    assert.equal(sicht.gelaende.filter((g) => g === null).length, 0);
    assert.equal(sicht.besitzer[startEcke(1, spalten, zeilen)], 1, 'auch der Gegner liegt offen');
    assert.equal(sicht.ornament.filter((o) => o !== null).length, DEFAULT_REGELN.ornamente);
  });

  it('haelt auch offen die Wahl des Gegners geheim', () => {
    // Offen heisst: die KARTE liegt offen. Was der andere gerade plant, ist
    // etwas anderes — das bliebe sonst kein gleichzeitiger Zug.
    const klar = erstellePartie(KLAR, [0, 1], SAAT);
    const ziel = waehlbare(klar, 1)[0]!;
    const stand = plan(klar, 1, [ziel]);
    const sicht = sichtFuer(stand, 0);
    assert.deepEqual([...sicht.wahl], []);
    assert.equal(sicht.besitzer[ziel], null, 'genommen wird erst bei der Aufloesung');
    assert.equal(sicht.bereit[1], true);
  });

  it('nimmt eine Partie aus der ersten Fassung als Nebelpartie an', () => {
    // Ein Tisch ohne Spielart ist von vor dem Umbau: Damals gab es nur den
    // Nebel. Das anzunehmen ist kein Raten, sondern die einzige Lesart.
    const ohne = { ...DEFAULT_REGELN } as Record<string, unknown>;
    delete ohne['variante'];
    const partie = erstellePartie(ohne as never, [0, 1], SAAT);
    assert.equal(partie.regeln.variante, 'nebel');
    assert.equal(sichtFuer(partie, 0).variante, 'nebel');
  });
});

describe('Partie', () => {
  it('laeuft mit zwei Bots bis zum Ende durch', () => {
    for (let s = 0; s < 8; s++) {
      let stand = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      let runden = 0;
      while (!stand.fertig && runden < 400) {
        stand = rundeMitBot(stand);
        runden++;
      }
      assert.ok(stand.fertig, `Saat ${s}: nach ${runden} Runden nicht fertig`);
      // Nichts darf doppelt vergeben sein, und die Punkte muessen zu den
      // Feldern passen — die haeufigste Art, wie eine Aufloesung schiefgeht.
      for (const sitz of [0, 1]) {
        const felder = stand.besitzer.filter((b) => b === sitz).length;
        assert.equal(stand.punkte[sitz], felder, `Saat ${s}, Sitz ${sitz}`);
      }
      for (let platz = 0; platz < FELDER; platz++) {
        // Wasser und Berge gehoeren niemandem — nie.
        if (!istLand(stand.gelaende[platz])) {
          assert.equal(stand.besitzer[platz], null, `Saat ${s}: Hindernis ${platz} besetzt`);
        }
        // Besitz und Stufe passen zusammen, umkaempft ist nur Freies.
        assert.equal(stand.besitzer[platz] === null, stand.stufe[platz] === 0, `Saat ${s}: Stufe ${platz}`);
        if (stand.umkaempft[platz]) assert.equal(stand.besitzer[platz], null);
      }
      assert.equal(amZug(stand), null);
    }
  });

  it('kuert den mit dem meisten Land', () => {
    let stand = erstellePartie(DEFAULT_REGELN, [0, 1], 5);
    while (!stand.fertig) stand = rundeMitBot(stand);
    const tafel = platzierungen(stand);
    assert.equal(tafel.length, 2);
    assert.ok(tafel[0]!.points >= tafel[1]!.points);
    const gewinner = sieger(stand);
    if (tafel[0]!.points === tafel[1]!.points) assert.equal(gewinner, null);
    else assert.equal(gewinner, tafel[0]!.seat);
  });

  it('ergibt bei gleicher Saat dieselbe Partie', () => {
    // Grundsatz 1: gleicher Zustand plus gleiche Aktion ergibt gleiches
    // Ergebnis. Ohne das laesst sich eine strittige Partie nicht nachspielen.
    const eins = erstellePartie(DEFAULT_REGELN, [0, 1], SAAT);
    const zwei = erstellePartie(DEFAULT_REGELN, [0, 1], SAAT);
    assert.deepEqual(eins, zwei);
    let a = eins;
    let b = zwei;
    for (let i = 0; i < 12 && !a.fertig; i++) {
      a = rundeMitBot(a);
      b = rundeMitBot(b);
    }
    assert.deepEqual(a, b);
  });
});

describe('Bot', () => {
  it('gibt seine ganze Runde in einem Zug ab, gueltig und im Kontingent', () => {
    const partie = neu();
    const drei: EilandPartie = { ...partie, gesammelt: { 0: 2, 1: 0 } };
    const aktion = botZug(sichtFuer(drei, 0));
    assert.ok(aktion.felder.length > 0 && aktion.felder.length <= 3);
    const stand = fuehreAus(drei, 0, aktion);
    assert.ok(istBereit(stand, 0));
  });

  it('nimmt das Haus, wenn eines in Reichweite liegt', () => {
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const kandidaten = nachbarn(ecke, spalten, zeilen).filter((n) => istLand(partie.gelaende[n]));
    const ziel = kandidaten[kandidaten.length - 1]!;
    const ornament = [...partie.ornament];
    ornament[ziel] = 0;
    const aktion = botZug(sichtFuer({ ...partie, ornament }, 0));
    assert.deepEqual(aktion, { typ: 'plan', felder: [ziel] });
  });

  it('verteidigt ein bedrohtes Haus an der Front', () => {
    // 0 (Sitz 0, Stufe 2) | 1 (Sitz 0, Haus, Stufe 1) | 2 (Sitz 1, Stufe 2)
    const front = brett(
      { 0: { sitz: 0, stufe: 2 }, 1: { sitz: 0, haus: true }, 2: { sitz: 1, stufe: 2 } },
      { gesammelt: { 0: 1, 1: 2 } },
    );
    const aktion = botZug(sichtFuer(front, 0));
    assert.ok(
      aktion.felder.filter((p) => p === 1).length >= 2,
      `Haus nicht gesichert: ${JSON.stringify(aktion.felder)}`,
    );
  });

  it('greift eine unverteidigte Bruecke an', () => {
    const front = brett(
      { 0: { sitz: 0, stufe: 2 }, 1: { sitz: 1, bruecke: true }, 2: { sitz: 1, stufe: 2 } },
      { gesammelt: { 0: 0, 1: 0 } },
    );
    // Alles andere Wasser: Die Bruecke ist das einzige Ziel.
    const gelaende = front.gelaende.map((g, p) => (p < 3 ? g : WASSER));
    const aktion = botZug(sichtFuer({ ...front, gelaende }, 0));
    assert.deepEqual(aktion.felder, [1]);
  });

  it('streut seine Gebote ueber verschiedene Partien', () => {
    // Ein Bot, der in derselben Lage immer gleich bietet, ist nach drei
    // Partien geloest. Ueber viele Saaten muessen sich die Zettel der ersten
    // Runden unterscheiden — und bei gleicher Saat gleich sein.
    const zettel = new Set<string>();
    for (let s = 0; s < 20; s++) {
      let stand = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      for (let i = 0; i < 6 && !stand.fertig; i++) stand = rundeMitBot(stand);
      zettel.add(JSON.stringify(botZug(sichtFuer(stand, 0)).felder.length));
      zettel.add(JSON.stringify(stand.letzte?.felder.map((f) => f.gebote)));
    }
    assert.ok(zettel.size > 5);
  });

  it('laeuft auch, wenn nichts mehr zu holen ist', () => {
    const partie = neu();
    const eingemauert: EilandPartie = {
      ...partie,
      gelaende: partie.gelaende.map((g, platz) => (partie.besitzer[platz] === null ? WASSER : g)),
    };
    // Nichts waehlbar: Er passt, statt eine ungueltige Aktion zu liefern.
    assert.deepEqual(botZug(sichtFuer(eingemauert, 0)), { typ: 'plan', felder: [] });
  });
});
