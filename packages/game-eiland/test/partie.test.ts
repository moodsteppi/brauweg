import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BERG,
  DEFAULT_REGELN,
  type EilandPartie,
  FLUSS,
  GRAS,
  LINKS,
  OBEN,
  RECHTS,
  SCHWELLE_ERREICHBAR,
  UNTEN,
  WASSER,
  abstand,
  amZug,
  erlaubteZuege,
  erstellePartie,
  fuehreAus,
  gebietsKosten,
  hausDifferenz,
  istBegehbar,
  istBereit,
  istFair,
  kartenKennzahlen,
  kontingent,
  nachbarn,
  platzierungen,
  sieger,
  startEcke,
  waehlbare,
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
  it('ist nicht mehr gespiegelt, sondern frei gewuerfelt', () => {
    // Bis zum 06.12.2026 trugen Platz p und N-1-p dasselbe Gelaende. Jetzt
    // darf das nicht mehr bei JEDER Saat gelten — sonst waere die Karte
    // heimlich doch noch symmetrisch und jede Partie saehe gleich aus.
    let gespiegelt = 0;
    for (let s = 0; s < 20; s++) {
      const g = erstellePartie(DEFAULT_REGELN, [0, 1], s).gelaende;
      if (g.every((art, platz) => art === g[FELDER - 1 - platz])) gespiegelt++;
    }
    assert.ok(gespiegelt < 20);
  });

  it('kennt nur Gras, Wasser, Berg und Fluss und laesst genug Land uebrig', () => {
    for (let s = 0; s < 20; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      for (const art of partie.gelaende) {
        assert.ok(
          art === GRAS || art === WASSER || art === BERG || art === FLUSS,
          `Saat ${s}: Gelaende ${art}`,
        );
      }
      const land = partie.gelaende.filter(istBegehbar).length;
      // Mehr als die Haelfte muss begehbar sein, sonst ist es kein Eiland,
      // sondern ein Teich.
      assert.ok(land > FELDER / 2, `Saat ${s}: nur ${land} Landfelder`);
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

  it('ist fair: beide erreichen fast alles, keiner hat die bessere Ecke', () => {
    /*
     * Die Pruefung selbst steht in fairness.ts; hier wird nur festgehalten,
     * dass die gespielte Karte sie besteht. Ueber viele Saaten, weil der
     * Notfallzweig (bester Kandidat) bei der Vorgabe praktisch nie greift —
     * und wenn doch, soll es ein Test merken.
     */
    let fair = 0;
    for (let s = 0; s < 60; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      const k = kartenKennzahlen(partie.gelaende, DEFAULT_REGELN);
      assert.ok(k.erreichbar >= SCHWELLE_ERREICHBAR, `Saat ${s}: nur ${k.erreichbar} erreichbar`);
      if (istFair(k, DEFAULT_REGELN.ornamente)) fair++;
    }
    assert.equal(fair, 60);
  });

  it('legt Fluesse als Ketten mit zwei Enden an Rand oder See', () => {
    let mitFluss = 0;
    for (let s = 0; s < 40; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      const { gelaende, flussRichtungen } = partie;
      if (gelaende.includes(FLUSS)) mitFluss++;
      for (let platz = 0; platz < FELDER; platz++) {
        const bits = flussRichtungen[platz]!;
        if (gelaende[platz] !== FLUSS) {
          assert.equal(bits, 0, `Saat ${s}: Richtungen auf Platz ${platz} ohne Fluss`);
          continue;
        }
        // Jedes Flussfeld hat genau zwei Richtungen: rein und raus.
        const zahl = [OBEN, RECHTS, UNTEN, LINKS].filter((b) => (bits & b) !== 0).length;
        assert.equal(zahl, 2, `Saat ${s}: Platz ${platz} hat ${zahl} Richtungen`);
        const x = platz % spalten;
        const y = Math.floor(platz / spalten);
        for (const [bit, dx, dy, gegen] of [
          [OBEN, 0, -1, UNTEN],
          [UNTEN, 0, 1, OBEN],
          [RECHTS, 1, 0, LINKS],
          [LINKS, -1, 0, RECHTS],
        ] as const) {
          if ((bits & bit) === 0) continue;
          const nx = x + dx;
          const ny = y + dy;
          // Ueber den Rand: Muendung, erlaubt.
          if (nx < 0 || ny < 0 || nx >= spalten || ny >= zeilen) continue;
          const n = ny * spalten + nx;
          // Sonst: ein See (Muendung) oder ein Flussfeld, das zurueckzeigt.
          if (gelaende[n] === WASSER) continue;
          assert.equal(gelaende[n], FLUSS, `Saat ${s}: Band von ${platz} laeuft ins Leere`);
          assert.ok((flussRichtungen[n]! & gegen) !== 0, `Saat ${s}: ${n} zeigt nicht zurueck`);
        }
      }
    }
    assert.ok(mitFluss >= 30, `nur ${mitFluss} von 40 Karten mit Fluss`);
  });

  it('haelt Fluesse zwei Schritte von den Startecken weg', () => {
    for (let s = 0; s < 40; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      for (let platz = 0; platz < FELDER; platz++) {
        if (partie.gelaende[platz] !== FLUSS) continue;
        for (const sitz of [0, 1]) {
          assert.ok(abstand(platz, startEcke(sitz, spalten, zeilen), spalten) > 2, `Saat ${s}`);
        }
      }
    }
  });

  it('wuerfelt bei gleicher Saat dieselbe Karte und bei anderer eine andere', () => {
    assert.deepEqual(neu().gelaende, neu().gelaende);
    assert.deepEqual(neu().flussRichtungen, neu().flussRichtungen);
    assert.notDeepEqual(neu(1).gelaende, neu(2).gelaende);
  });

  it('gibt jedem Sitz genau ein Feld in seiner Ecke', () => {
    const partie = neu();
    assert.equal(partie.punkte[0], 1);
    assert.equal(partie.punkte[1], 1);
    assert.equal(partie.besitzer[startEcke(0, spalten, zeilen)], 0);
    assert.equal(partie.besitzer[startEcke(1, spalten, zeilen)], 1);
    assert.equal(partie.besitzer.filter((b) => b !== null).length, 2);
  });

});

describe('Ornamente', () => {
  it('liegen zu Beginn in der Sollzahl, gleich weit von beiden Ecken', () => {
    for (let s = 0; s < 40; s++) {
      const partie = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      const kosten = gebietsKosten(partie.gelaende, partie.besitzer, [0, 1], DEFAULT_REGELN);
      const plaetze = [];
      for (let platz = 0; platz < FELDER; platz++) {
        if (partie.ornament[platz] !== null) plaetze.push(platz);
      }
      assert.equal(plaetze.length, DEFAULT_REGELN.ornamente, `Saat ${s}`);
      // Jedes Haus hoechstens einen Schritt naeher an einer Ecke — und die
      // Abweichungen gleichen sich aus, statt alle denselben zu bevorzugen.
      let summe = 0;
      for (const platz of plaetze) {
        const d = hausDifferenz(kosten, platz);
        assert.ok(Math.abs(d) <= 1, `Saat ${s}: Haus ${platz} weicht um ${d} ab`);
        summe += d;
      }
      assert.ok(Math.abs(summe) <= 1, `Saat ${s}: Schieflage ${summe}`);
    }
  });

  it('ruecken nur auf gleich weit entfernte Felder nach', () => {
    /*
     * Ueber ganze Bot-Partien: Jedes Haus, das in einer Runde neu auftaucht,
     * muss von den Gebieten NACH dieser Runde hoechstens einen Schritt
     * verschieden weit entfernt sein. Frueher kam es einfach vom Stapel, und
     * wer Glueck hatte, bekam es vor die Tuer.
     */
    let nachgerueckt = 0;
    for (let s = 0; s < 6; s++) {
      let stand = erstellePartie(DEFAULT_REGELN, [0, 1], s);
      for (let r = 0; r < 60 && !stand.fertig; r++) {
        const vorher = stand.ornament;
        stand = rundeMitBot(stand);
        const kosten = gebietsKosten(stand.gelaende, stand.besitzer, [0, 1], DEFAULT_REGELN);
        for (let platz = 0; platz < FELDER; platz++) {
          if (stand.ornament[platz] === null || vorher[platz] !== null) continue;
          nachgerueckt++;
          const d = hausDifferenz(kosten, platz);
          assert.ok(Number.isFinite(d), `Saat ${s}, Runde ${r}: Haus ${platz} nur fuer einen erreichbar`);
          if (Math.abs(d) <= 1) continue;
          // Das naechstbeste ist nur erlaubt, wenn es kein faires Feld gab:
          // freies Gras ohne Haus, nicht am Rand eines Gebiets, nicht an
          // einer Startecke — dieselben Bedingungen wie taugtFuerOrnament.
          const fairesFeld = stand.gelaende.findIndex(
            (g, p) =>
              g === GRAS &&
              stand.besitzer[p] === null &&
              stand.ornament[p] === null &&
              !nachbarn(p, spalten, zeilen).some((n) => stand.besitzer[n] !== null) &&
              [0, 1].every((z) => abstand(p, startEcke(z, spalten, zeilen), spalten) >= 2) &&
              Math.abs(hausDifferenz(kosten, p)) <= 1,
          );
          assert.equal(fairesFeld, -1, `Saat ${s}, Runde ${r}: Haus ${platz} (${d}) statt ${fairesFeld}`);
        }
      }
    }
    assert.ok(nachgerueckt > 0, 'kein einziges Haus ist nachgerueckt');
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

describe('Zug', () => {
  it('laesst nur freies Grasland am eigenen Rand waehlen', () => {
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const erlaubt = waehlbare(partie, 0);
    assert.ok(erlaubt.length > 0);
    for (const platz of erlaubt) {
      assert.ok(istBegehbar(partie.gelaende[platz]));
      assert.equal(partie.besitzer[platz], null);
      assert.ok(nachbarn(ecke, spalten, zeilen).includes(platz));
    }
    // Wasser und Berge stehen nie zur Wahl.
    for (let platz = 0; platz < FELDER; platz++) {
      if (!istBegehbar(partie.gelaende[platz])) assert.ok(!erlaubt.includes(platz));
    }
  });

  it('weist ein Feld ab, das nicht an das eigene Gebiet grenzt', () => {
    const partie = neu();
    const fern = startEcke(1, spalten, zeilen);
    assert.throws(() => plan(partie, 0, [fern]));
  });

  it('weist gegnerisches Gebiet ab — auch am eigenen Rand', () => {
    /*
     * Der Kern der Regel "auf einen Gegner treffen heisst: hier ist Schluss".
     * Gebaut wird ein Feld neben Sitz 0, das Sitz 1 gehoert.
     */
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const nachbar = nachbarn(ecke, spalten, zeilen).find((n) => partie.gelaende[n] === GRAS)!;
    const besitzer = [...partie.besitzer];
    besitzer[nachbar] = 1;
    const gestellt: EilandPartie = { ...partie, besitzer };
    assert.ok(!waehlbare(gestellt, 0).includes(nachbar));
    assert.throws(() => plan(gestellt, 0, [nachbar]));
  });

  it('nimmt hoechstens so viele Felder wie das Kontingent hergibt', () => {
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const erstes = waehlbare(partie, 0)[0]!;
    const stand = plan(partie, 0, [erstes]);
    // Kontingent 1: Nach einem Feld ist der Zettel abgegeben.
    assert.ok(istBereit(stand, 0));
    assert.deepEqual(waehlbare(stand, 0), []);
    assert.deepEqual(erlaubteZuege(stand, 0), []);
    assert.ok(nachbarn(ecke, spalten, zeilen).includes(erstes));

    /*
     * Die Startecke hat zwei Nachbarn, das Kontingent ist eins: Das zweite
     * Feld steht danach nicht mehr zur Wahl. Ein Tipp darauf ist kein
     * Regelverstoss, sondern ein zu spaeter Tipp — er bleibt wirkungslos, und
     * die Plattform verbucht ihn deshalb gar nicht erst.
     */
    assert.equal(waehlbare(partie, 0).length, 2);
    const anderes = waehlbare(partie, 0).find((p) => p !== erstes)!;
    assert.equal(plan(stand, 0, [anderes]), stand);
  });

  it('erlaubt einen Vorstoss ueber mehrere Felder, aber keine Insel', () => {
    const partie = neu();
    const drei: EilandPartie = { ...partie, gesammelt: { 0: 2, 1: 0 } };
    assert.equal(kontingent(drei, 0), 3);

    // Kette: erstes Feld am Rand, zweites daran. Genau das baut der Bildschirm
    // zusammen, bevor er den Zettel abschickt.
    const ecke = startEcke(0, spalten, zeilen);
    const erstes = waehlbare(drei, 0)[0]!;
    const zweites = nachbarn(erstes, spalten, zeilen).find(
      (p) =>
        p !== ecke &&
        drei.gelaende[p] === GRAS &&
        drei.besitzer[p] === null &&
        !nachbarn(ecke, spalten, zeilen).includes(p),
    )!;
    assert.ok(zweites !== undefined, 'hinter dem ersten Feld geht es weiter');

    // Die Reihenfolge im Zettel darf nichts aendern: Geprueft wird die Menge.
    assert.doesNotThrow(() => plan(drei, 0, [erstes, zweites]));
    assert.doesNotThrow(() => plan(drei, 0, [zweites, erstes]));

    // Ohne das Zwischenfeld ist es eine Insel.
    assert.ok(!waehlbare(drei, 0).includes(zweites));
    assert.throws(() => plan(drei, 0, [zweites]), /grenzt nicht/);
  });

  it('nimmt einen Zettel mit weniger Feldern an', () => {
    // Passen und Untermass sind erlaubt: Wer nur zwei von drei Feldern nehmen
    // will, soll das duerfen — die Obergrenze ist eine Grenze, keine Pflicht.
    const partie = neu();
    const drei: EilandPartie = { ...partie, gesammelt: { 0: 2, 1: 0 } };
    const eins = plan(drei, 0, [waehlbare(drei, 0)[0]!]);
    assert.equal(eins.wahl[0]?.length, 1);
    assert.ok(istBereit(eins, 0));
    assert.deepEqual(plan(drei, 0, []).wahl[0], []);
  });

  it('verbucht einen zweiten Zettel nicht', () => {
    // Die Plattform verwirft eine wirkungslose Aktion (act in runtime/party.ts).
    // Dafuer muss dasselbe Objekt zurueckkommen, nicht nur ein gleiches.
    const partie = neu();
    const stand = plan(partie, 0, []);
    assert.equal(plan(stand, 0, []), stand);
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
    assert.equal(aufgeloest.besitzer[zielEins], 1);
    assert.equal(aufgeloest.runde, 2);
    assert.deepEqual(aufgeloest.wahl[0], [], 'die Zettel sind wieder leer');
  });
});

describe('Kampf', () => {
  /**
   * Ein gestellter Zustand, in dem beide Gebiete an dasselbe freie Feld
   * grenzen. Gebaut und nicht gespielt: Auf einer zufaelligen Karte dauert es
   * zwanzig Runden, bis sich zwei Gebiete beruehren.
   */
  function streitStand(kampfWurf: number): { partie: EilandPartie; strittig: number } {
    const partie = neu();
    const gelaende = new Array(FELDER).fill(GRAS);
    const besitzer: (number | null)[] = new Array(FELDER).fill(null);
    // Drei Felder nebeneinander in der obersten Zeile: 0 | 1 (strittig) | 2.
    besitzer[0] = 0;
    besitzer[2] = 1;
    return {
      partie: {
        ...partie,
        gelaende,
        besitzer,
        ornament: new Array(FELDER).fill(null),
        punkte: { 0: 1, 1: 1 },
        gesammelt: { 0: 0, 1: 0 },
        wahl: { 0: [], 1: [] },
        bereit: { 0: false, 1: false },
        kaempfe: new Array(FELDER * 2).fill(kampfWurf),
        kampfZeiger: 0,
      },
      strittig: 1,
    };
  }

  it('entscheidet ein umstrittenes Feld per Muenzwurf', () => {
    for (const [wurf, erwartet] of [
      [0, 0],
      [1, 1],
    ] as const) {
      const { partie, strittig } = streitStand(wurf);
      let stand = plan(partie, 0, [strittig]);
      stand = plan(stand, 1, [strittig]);
      assert.equal(stand.besitzer[strittig], erwartet, `Wurf ${wurf}`);
      assert.equal(stand.letzte?.kaempfe.length, 1);
      assert.equal(stand.letzte?.kaempfe[0]?.platz, strittig);
      assert.equal(stand.letzte?.kaempfe[0]?.sieger, erwartet);
      // Der Verlierer bekommt nichts — und zaehlt das Feld auch nicht mit.
      const verlierer = erwartet === 0 ? 1 : 0;
      assert.equal(stand.punkte[verlierer], 1);
      assert.equal(stand.punkte[erwartet], 2);
    }
  });

  it('wer allein ein Feld zurueckhaelt, gewinnt den Streit sicher', () => {
    // Sitz 0 darf zwei Felder setzen (ein Ornament gesammelt), setzt aber nur
    // das strittige — das zweite ist sein Einsatz. Sitz 1 hat nichts
    // zurueckzuhalten. Der Wurf steht auf 1 (= Sitz 1 gewaenne) und zaehlt nicht.
    const { partie, strittig } = streitStand(1);
    const mitReserve: EilandPartie = { ...partie, gesammelt: { 0: 1, 1: 0 } };
    let stand = plan(mitReserve, 0, [strittig]);
    stand = plan(stand, 1, [strittig]);
    assert.equal(stand.besitzer[strittig], 0);
    assert.deepEqual(stand.letzte?.kaempfe[0]?.einsatz, [0]);
    assert.deepEqual(stand.letzte?.reserve, { 0: 1, 1: 0 });
  });

  it('halten beide zurueck, entscheidet wieder der Muenzwurf', () => {
    for (const [wurf, erwartet] of [
      [0, 0],
      [1, 1],
    ] as const) {
      const { partie, strittig } = streitStand(wurf);
      const beide: EilandPartie = { ...partie, gesammelt: { 0: 1, 1: 1 } };
      let stand = plan(beide, 0, [strittig]);
      stand = plan(stand, 1, [strittig]);
      assert.equal(stand.besitzer[strittig], erwartet, `Wurf ${wurf}`);
      assert.deepEqual(stand.letzte?.kaempfe[0]?.einsatz, [0, 1]);
    }
  });

  it('jeder Einsatz gilt fuer genau ein Streitfeld, der Rest ist Muenzwurf', () => {
    /*
     * Zwei Streitfelder (1 und 11), Sitz 0 haelt EIN Feld zurueck, Sitz 1
     * keines, und der Wurf steht auf 1 (= Sitz 1 gewinnt jeden Muenzwurf).
     * Erwartung: Genau ein Feld geht per Einsatz an Sitz 0, das andere per
     * Wurf an Sitz 1 — welches, entscheidet die gemischte Reihenfolge.
     */
    const { partie } = streitStand(1);
    const besitzer = [...partie.besitzer];
    besitzer[spalten] = 0; //     unter Sitz 0
    besitzer[spalten + 2] = 1; // unter Sitz 1
    const zwei: EilandPartie = {
      ...partie,
      besitzer,
      punkte: { 0: 2, 1: 2 },
      gesammelt: { 0: 2, 1: 1 },
    };
    let stand = plan(zwei, 0, [1, spalten + 1]); // Kontingent 3, zwei gesetzt
    stand = plan(stand, 1, [1, spalten + 1]); //   Kontingent 2, beide gesetzt
    const kaempfe = stand.letzte?.kaempfe ?? [];
    assert.equal(kaempfe.length, 2);
    const mitEinsatz = kaempfe.filter((k) => k.einsatz.length > 0);
    assert.equal(mitEinsatz.length, 1, 'ein Einsatz, ein Streitfeld');
    assert.deepEqual(mitEinsatz[0]?.einsatz, [0]);
    assert.equal(mitEinsatz[0]?.sieger, 0);
    const ohne = kaempfe.find((k) => k.einsatz.length === 0)!;
    assert.equal(ohne.sieger, 1, 'ohne Einsatz gilt der Wurf');
    assert.equal(stand.punkte[0], 3);
    assert.equal(stand.punkte[1], 3);
  });

  it('mischt die Streitfelder aus der Saat, nicht nach Platznummer', () => {
    // Mit lauter Nullen im Vorrat tauscht Fisher-Yates jedes Feld an den
    // Anfang: Die Reihenfolge ist dann die umgekehrte Platzreihenfolge. Nicht
    // die Zahl ist der Punkt, sondern dass sie aus dem Vorrat kommt und
    // fuer beide Sitze dieselbe ist.
    const { partie } = streitStand(0);
    const besitzer = [...partie.besitzer];
    besitzer[spalten] = 0;
    besitzer[spalten + 2] = 1;
    const zwei: EilandPartie = { ...partie, besitzer, punkte: { 0: 2, 1: 2 }, gesammelt: { 0: 1, 1: 1 } };
    const a = plan(plan(zwei, 0, [1, spalten + 1]), 1, [1, spalten + 1]);
    const b = plan(plan(zwei, 1, [1, spalten + 1]), 0, [1, spalten + 1]);
    assert.deepEqual(
      a.letzte?.kaempfe.map((k) => k.platz),
      [spalten + 1, 1],
    );
    assert.deepEqual(a.letzte?.kaempfe, b.letzte?.kaempfe);
  });

  it('haengt nicht davon ab, wer zuerst getippt hat', () => {
    // Sonst waere der Schnellere im Vorteil, und das gleichzeitige Spiel waere
    // ein Wettrennen mit Zufallsanstrich.
    const { partie, strittig } = streitStand(0);
    const erstNull = plan(plan(partie, 0, [strittig]), 1, [strittig]);
    const erstEins = plan(plan(partie, 1, [strittig]), 0, [strittig]);
    assert.equal(erstNull.besitzer[strittig], erstEins.besitzer[strittig]);
  });

  it('laesst hinter einem verlorenen Kampf alles verfallen', () => {
    /*
     * Sitz 0 stoesst ueber das strittige Feld hinaus vor und verliert den
     * Kampf. Das Feld dahinter ist damit unerreichbar und faellt zurueck ins
     * Freie — sonst stuende dort eine Insel mitten im fremden Land.
     */
    const { partie, strittig } = streitStand(1); // Wurf 1 = Sitz 1 gewinnt
    const dahinter = strittig + spalten;
    const mitKontingent: EilandPartie = { ...partie, gesammelt: { 0: 1, 1: 0 } };
    let stand = plan(mitKontingent, 0, [strittig, dahinter]);
    stand = plan(stand, 1, [strittig]);
    assert.equal(stand.besitzer[strittig], 1);
    assert.equal(stand.besitzer[dahinter], null, 'das Feld dahinter bleibt frei');
    assert.deepEqual(stand.letzte?.verfallen[0], [dahinter]);
    assert.deepEqual(stand.letzte?.genommen[0], []);
  });
});

describe('Sicht', () => {
  it('zeigt die ganze Karte — es gibt keinen Nebel mehr', () => {
    const partie = neu();
    const sicht = sichtFuer(partie, 0);
    assert.deepEqual([...sicht.gelaende], [...partie.gelaende]);
    assert.deepEqual([...sicht.flussRichtungen], [...partie.flussRichtungen]);
    assert.deepEqual([...sicht.ornament], [...partie.ornament]);
    assert.deepEqual([...sicht.besitzer], [...partie.besitzer]);
    assert.equal(sicht.besitzer[startEcke(1, spalten, zeilen)], 1, 'auch der Gegner liegt offen');
    assert.equal(sicht.variante, 'klar');
    // Die Felder des Nebels sind weg, nicht nur leer.
    assert.equal('grau' in sicht, false);
    assert.equal('sichtweite' in sicht, false);
  });

  it('verraet den Hausnachschub nicht', () => {
    const sicht = sichtFuer(neu(), 0);
    assert.equal('nachschub' in sicht, false);
    assert.equal(JSON.stringify(sicht).includes('nachschub'), false);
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

  it('zeigt dem Zuschauer dieselbe Karte, aber keinen Zettel', () => {
    const partie = neu();
    const ziel = waehlbare(partie, 1)[0]!;
    const stand = plan(partie, 1, [ziel]);
    const sicht = zuschauerSicht(stand);
    assert.equal(sicht.zuschauer, true);
    assert.deepEqual([...sicht.gelaende], [...partie.gelaende]);
    assert.deepEqual([...sicht.wahl], []);
    assert.deepEqual([...sicht.waehlbar], []);
  });

  it('zeigt ein Bauwerk beiden Sitzen und dem Zuschauer', () => {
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
    // Ohne Nebel sieht es auch der Gegner in der Ecke gegenueber.
    assert.equal(sichtFuer(stand, 1).bauwerk[ziel], 1);
    assert.equal(zuschauerSicht(stand).bauwerk[ziel], 1);
    // Und als Ornament zaehlt es nicht mehr: nicht fuer die Sollzahl, nicht
    // fuer den Bot, der nur `ornament` liest.
    assert.equal(sichtFuer(stand, 0).ornament[ziel], null);
  });

  it('zeigt die Rundenmeldung ungekuerzt', () => {
    const partie = neu();
    const zielEins = waehlbare(partie, 1)[0]!;
    let stand = plan(partie, 0, [waehlbare(partie, 0)[0]!]);
    stand = plan(stand, 1, [zielEins]);
    const sicht = sichtFuer(stand, 0);
    assert.deepEqual(sicht.letzte?.genommen[1], [zielEins]);
    assert.equal(sicht.letzte?.genommen[0]?.length, 1);
  });
});

describe('Spielart', () => {
  it('spielt einen alten Regelsatz (ohne Spielart oder mit Nebel) offen', () => {
    // Ein Tisch von vor dem Umbau, oder eine App, die noch "nebel" schickt:
    // gespielt wird die offene Karte, mit Nebel gibt es keine mehr.
    const ohne = { ...DEFAULT_REGELN } as Record<string, unknown>;
    delete ohne['variante'];
    assert.equal(erstellePartie(ohne as never, [0, 1], SAAT).regeln.variante, 'klar');
    const nebel = { ...DEFAULT_REGELN, variante: 'nebel', sichtweite: 3 } as never;
    const partie = erstellePartie(nebel, [0, 1], SAAT);
    assert.equal(partie.regeln.variante, 'klar');
    assert.equal(sichtFuer(partie, 0).variante, 'klar');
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
      // Wasser und Berge gehoeren niemandem — nie.
      for (let platz = 0; platz < FELDER; platz++) {
        if (!istBegehbar(stand.gelaende[platz])) {
          assert.equal(stand.besitzer[platz], null, `Saat ${s}: Hindernis ${platz} besetzt`);
        }
      }
      assert.equal(amZug(stand), null);
    }
  });

  it('endet, wenn keiner mehr irgendwo hin kann', () => {
    let stand = erstellePartie(DEFAULT_REGELN, [0, 1], 3);
    while (!stand.fertig) stand = rundeMitBot(stand);
    assert.deepEqual(waehlbare(stand, 0), []);
    assert.deepEqual(waehlbare(stand, 1), []);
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
  it('gibt seine ganze Runde in einem Zug ab', () => {
    /*
     * Der Grund steht in bot.ts: Die Plattform laesst zwischen zwei Botzuegen
     * 0,8 Sekunden vergehen. Feld fuer Feld waeren das bei einem Kontingent
     * von sechs fast fuenf Sekunden, in denen der Mensch vor einem Brett
     * sitzt, auf dem nichts passiert.
     */
    const partie = neu();
    const drei: EilandPartie = { ...partie, gesammelt: { 0: 2, 1: 0 } };
    const aktion = botZug(sichtFuer(drei, 0));
    assert.equal(aktion.felder.length, 3);
    const stand = fuehreAus(drei, 0, aktion);
    assert.ok(istBereit(stand, 0));
    assert.equal(stand.wahl[0]?.length, 3);
  });

  it('nimmt das Ornament, wenn eines in Reichweite liegt', () => {
    const partie = neu();
    const ecke = startEcke(0, spalten, zeilen);
    const kandidaten = nachbarn(ecke, spalten, zeilen).filter(
      (n) => partie.gelaende[n] === GRAS,
    );
    // Auf den zweiten Nachbarn, damit nicht zufaellig der erste ohnehin
    // gewaehlt wuerde — der Bot sortiert bei Gleichstand nach Platznummer.
    const ziel = kandidaten[kandidaten.length - 1]!;
    const ornament = [...partie.ornament];
    ornament[ziel] = 0;
    const gestellt: EilandPartie = { ...partie, ornament };
    const aktion = botZug(sichtFuer(gestellt, 0));
    assert.deepEqual(aktion, { typ: 'plan', felder: [ziel] });
  });

  it('haelt ein Feld zurueck, wenn ein gewaehltes Feld an den Gegner grenzt', () => {
    // Drei Felder in der obersten Zeile: 0 (Sitz 0) | 1 (frei) | 2 (Sitz 1).
    // Auf 1 liegt ein Ornament, sonst mieden ihn die Grenz-Strafpunkte. Mit
    // Kontingent 2 nimmt der Bot das strittige Feld 1 — und haelt das zweite
    // als Einsatz zurueck, statt es zu setzen.
    const partie = neu();
    const besitzer: (number | null)[] = new Array(FELDER).fill(null);
    besitzer[0] = 0;
    besitzer[2] = 1;
    const ornament: (number | null)[] = new Array(FELDER).fill(null);
    ornament[1] = 0;
    const kontakt: EilandPartie = {
      ...partie,
      gelaende: new Array(FELDER).fill(GRAS),
      besitzer,
      ornament,
      punkte: { 0: 1, 1: 1 },
      gesammelt: { 0: 1, 1: 0 },
    };
    const aktion = botZug(sichtFuer(kontakt, 0));
    assert.deepEqual(aktion.felder, [1], 'das Ornamentfeld gesetzt, das zweite als Einsatz');
    // Ohne Kontakt setzt er alles — sonst verschenkte er jede Runde ein Feld.
    const allein: EilandPartie = { ...kontakt, besitzer: besitzer.map((b) => (b === 1 ? null : b)) };
    assert.equal(botZug(sichtFuer(allein, 0)).felder.length, 2);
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
