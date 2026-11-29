import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BRETT_REIHEN,
  BRETT_SPALTEN,
  DEFAULT_REGELN,
  type EinheitId,
  type Heer,
  MAX_STUFE,
  SCHRITT_MS,
  STANDARD_REGLER,
  type Stufenwerte,
  type TafelrundePartie,
  KATALOG,
  VERSCHMELZ_ZAHL,
  erstellePartie,
  fuehreAus,
  gesamtkosten,
  schrittdauer,
  sichtFuer,
  werteFuer,
  zuschauerSicht,
} from '../src/index.js';

const SAAT = 'cafebabe0011223344556677889900ff';

function neu(sitze: readonly number[] = [0, 1]) {
  return erstellePartie(DEFAULT_REGELN, sitze, SAAT);
}

function mitHeer(
  partie: TafelrundePartie,
  sitz: number,
  teil: Partial<Heer>,
): TafelrundePartie {
  return { ...partie, heere: { ...partie.heere, [sitz]: { ...partie.heere[sitz]!, ...teil } } };
}

describe('Eigene Sicht', () => {
  it('zeigt Laden, Bank, Gold und die Feldplatzgrenze', () => {
    const p = neu();
    const sicht = sichtFuer(p, 0);
    assert.equal(sicht.ich, 0);
    assert.equal(sicht.zuschauer, false);
    assert.deepEqual(sicht.eigenes!.laden, p.heere[0]!.laden);
    assert.equal(sicht.eigenes!.gold, DEFAULT_REGELN.startGold);
    // Die Grenze steht als ZAHL in der Sicht, damit der Client sie nicht aus
    // einer Leveltabelle rechnet, die er gar nicht hat.
    // Seit dem 27.11.2026 hat Runde 1 zwei Plaetze (`levelFuerRunde`).
    assert.equal(sicht.eigenes!.feldplaetze, 2);
    assert.equal(sicht.eigenes!.belegt, 0);
    assert.equal(sicht.eigenes!.feldplaetzeNaechsteRunde, 3);
    assert.equal(sicht.eigenes!.darfHandeln, true);
    // Die Felder der abgeschafften Zuege sind weg. Stuenden sie noch in der
    // Sicht, zeigte ein Client Knoepfe, die der Server abweist.
    assert.ok(!('aufstiegKosten' in sicht.eigenes!));
    assert.ok(!('neuwuerfelnKosten' in sicht.eigenes!));
  });

  it('sagt, wie viele Feldplaetze die naechste Runde bringt, und bleibt bei sieben stehen', () => {
    // Das Feld ist da, damit der Bildschirm "+1 Platz naechste Runde" zeigen
    // kann, ohne `levelFuerRunde` nachzurechnen. Deshalb gegen ausgeschriebene
    // Zahlen und ueber die Runde der Partie, nicht ueber die Funktion.
    const erwartet: Record<number, [number, number]> = {
      1: [2, 3],
      5: [6, 7],
      6: [7, 7],
      9: [7, 7],
    };
    for (const [runde, [jetzt, naechste]] of Object.entries(erwartet)) {
      const p = { ...neu(), runde: Number(runde) };
      const q = mitHeer(p, 0, { level: jetzt });
      const eigen = sichtFuer(q, 0).eigenes!;
      assert.equal(eigen.feldplaetze, jetzt, `Runde ${runde}`);
      assert.equal(eigen.feldplaetzeNaechsteRunde, naechste, `Runde ${runde}`);
    }
  });

  it('nennt schon in der Vorbereitung den Gegner, der dann im Kampf wirklich kommt', () => {
    // Zu fuenft, damit auch der Geist vorkommt: Einer bleibt uebrig.
    for (const saat of [SAAT, '00112233445566778899aabbccddeeff', 'ffeeddccbbaa99887766554433221100']) {
      let p = erstellePartie(DEFAULT_REGELN, [0, 1, 2, 3, 4], saat);
      const angesagt = new Map([0, 1, 2, 3, 4].map((s) => [s, sichtFuer(p, s).eigenes!.naechsterGegner]));
      for (const sitz of [0, 1, 2, 3, 4]) p = fuehreAus(p, sitz, { typ: 'bereit' });
      assert.equal(p.phase, 'kampf');
      for (const [sitz, gegner] of angesagt) {
        assert.ok(gegner, `Sitz ${sitz} hat einen Gegner`);
        const kampf = p.kaempfe.find((k) => k.a === sitz || (k.b === sitz && !k.geist))!;
        const echt = kampf.a === sitz ? kampf.b : kampf.a;
        assert.equal(gegner.sitz, echt, `Saat ${saat}, Sitz ${sitz}`);
        assert.equal(gegner.geist, kampf.a === sitz && kampf.geist);
      }
      // Im Kampf steht die Paarung in `paarungen`, hier nicht mehr.
      assert.equal(sichtFuer(p, 0).eigenes!.naechsterGegner, null);
    }
  });

  it('sagt, was die naechste Runde einbringt', () => {
    const p = mitHeer(neu(), 0, { gold: 30, serie: { art: 'niederlage', laenge: 5 } });
    // 5 Grundeinkommen + 3 Zins + 3 Serienbonus
    assert.equal(sichtFuer(p, 0).eigenes!.einkommen, 11);
  });
});

describe('Fremde Sicht', () => {
  it('verraet weder Laden noch Bank noch Gold des Gegners', () => {
    // Das ist die eigentliche Zusage dieser Datei: Der Laden des Gegners ist
    // die Entscheidung seiner naechsten dreissig Sekunden. Er darf gar nicht
    // erst in der Nachricht stehen (game-api, Grundsatz 2).
    const sicht = sichtFuer(neu(), 0);
    assert.equal(sicht.gegner.length, 1);
    const gegner = sicht.gegner[0]!;
    assert.equal(gegner.sitz, 1);

    /*
     * Die Felder werden AUFGEZAEHLT und nicht einzeln abgefragt: So faellt
     * auch ein Feld auf, das jemand spaeter hinzufuegt, ohne ueber die
     * Sichtbarkeit nachzudenken. Genau so entstehen Lecks.
     */
    assert.deepEqual(Object.keys(gegner).sort(), [
      'ausRunde',
      'bereit',
      'brett',
      'leben',
      'level',
      'serie',
      'sitz',
      // Aus dem Brett gerechnet, das ohnehin oeffentlich ist — kein Leck.
      'synergien',
      'verlassen',
    ]);
  });

  it('zeigt das fremde Brett, weil man dagegen kaempft', () => {
    const p = mitHeer(neu(), 1, {
      brett: [
        { id: 'grimmbart', stufe: 2 },
        ...new Array(9).fill(null),
      ],
      leben: 73,
      level: 4,
    });
    const gegner = sichtFuer(p, 0).gegner[0]!;
    assert.deepEqual(gegner.brett[0], { id: 'grimmbart', stufe: 2 });
    assert.equal(gegner.leben, 73);
    assert.equal(gegner.level, 4);
  });
});

describe('Zuschauersicht', () => {
  it('hat kein eigenes Heer und keinen einzigen Laden', () => {
    // Ein Zuschauer mit Einblick in fremde Laeden waere ein perfekter
    // Komplize — er muesste einem Spieler nur sagen, was beim Nachbarn liegt.
    const sicht = zuschauerSicht(neu());
    assert.equal(sicht.ich, null);
    assert.equal(sicht.zuschauer, true);
    assert.equal(sicht.eigenes, null);
    assert.equal(sicht.gegner.length, 2);
    for (const heer of sicht.gegner) {
      assert.ok(!('laden' in heer));
      assert.ok(!('bank' in heer));
      assert.ok(!('gold' in heer));
    }
  });
});

describe('Katalog in der Sicht', () => {
  it('geht beim ersten Ausliefern mit und danach nicht mehr', () => {
    // Ohne diese Trennung reiste der unveraenderliche Katalog bei jedem
    // Rundruf mit — ueber eine Partie hinweg ein Megabyte fuer Daten, die
    // sich nie aendern (siehe viewCursor in game-api).
    const p = neu();
    assert.equal(sichtFuer(p, 0, 0).katalog?.length, KATALOG.length);
    assert.equal(sichtFuer(p, 0, 1).katalog, undefined);
    assert.equal(zuschauerSicht(p, 0).katalog?.length, KATALOG.length);
    assert.equal(zuschauerSicht(p, 1).katalog, undefined);
  });
});

describe('Werte je Sternstufe in der Sicht', () => {
  /*
   * Ein eigener Zugriff statt `assert.ok` je Probe: Eine Zusicherungsfunktion
   * nimmt `tsc` die Verengung wieder weg, sobald das Ergebnis in eine weitere
   * Konstante wandert (TS7022) — und die Proben unten lesen aus der Tabelle.
   */
  function tabelle(): Readonly<Record<EinheitId, readonly Stufenwerte[]>> {
    const werte = sichtFuer(neu(), 0, 0).stufenwerte;
    if (!werte) throw new Error('Die erste Sicht muss die Stufenwerte mitschicken');
    return werte;
  }

  it('reisen mit dem Katalog und danach nicht mehr', () => {
    const p = neu();
    assert.notEqual(sichtFuer(p, 0, 0).stufenwerte, undefined);
    assert.equal(sichtFuer(p, 0, 1).stufenwerte, undefined);
    assert.notEqual(zuschauerSicht(p, 0).stufenwerte, undefined);
    assert.equal(zuschauerSicht(p, 1).stufenwerte, undefined);
  });

  it('nennen je Einheit alle Stufen, aufsteigend ab 1', () => {
    const werte = tabelle();
    assert.equal(Object.keys(werte).length, KATALOG.length);
    for (const e of KATALOG) {
      assert.equal(werte[e.id].length, MAX_STUFE);
      assert.deepEqual(
        werte[e.id].map((w) => w.stufe),
        [1, 2, 3],
      );
    }
  });

  it('rechnen Stufe und Erloes so, wie der Kampf und das Verkaufen es tun', () => {
    // Der Sinn der Tabelle: Der Bildschirm soll NICHT multiplizieren. Wer die
    // Rechnung hier aendert, aendert diese Probe mit — und sieht dabei, dass
    // die Anzeige mitwandert.
    //
    // Seit dem 27.11.2026 ist der Erloes nicht mehr die Gesamtkosten (Stufe 1
    // bringt einen Gold weniger, siehe `erloes` in katalog.ts). Deshalb wird
    // er hier gegen einen ECHTEN Verkauf geprueft und nicht gegen eine
    // Formel: Genau die Abweichung zwischen Anzeige und Buchung soll auffallen.
    const werte = tabelle();
    const basis = neu();
    for (const e of KATALOG) {
      for (const stand of werte[e.id]) {
        const { stufe, erloes, ...gemessen } = stand;
        assert.deepEqual(gemessen, werteFuer(e.id, stufe));

        const bank = new Array(DEFAULT_REGELN.bankPlaetze).fill(null);
        bank[0] = { id: e.id, stufe };
        const vorher = mitHeer(basis, 0, { gold: 0, bank });
        const nachher = fuehreAus(vorher, 0, { typ: 'verkaufen', ort: { bereich: 'bank', platz: 0 } });
        assert.equal(erloes, nachher.heere[0]!.gold, `${e.id} Stufe ${stufe}`);
        // Seit dem 28.11.2026 auf jeder Stufe einen Gold unter den Kosten.
        assert.equal(erloes, gesamtkosten(e.id, stufe) - 1, `${e.id} Stufe ${stufe}`);
      }
    }
  });

  it('laesst Tempo, Reichweite und Ruestung ueber die Stufen stehen', () => {
    // Genau die Unterscheidung, die der Client nicht kennen soll: Nur Leben
    // und Angriff wachsen (katalog.ts, STUFEN_FAKTOR).
    const wache = tabelle().dorfwache;
    assert.equal(wache[1].tempo, wache[0].tempo);
    assert.equal(wache[2].reichweite, wache[0].reichweite);
    assert.equal(wache[2].ruestung, wache[0].ruestung);
    assert.ok(wache[2].leben > wache[0].leben);
    assert.ok(wache[2].angriff > wache[0].angriff);
  });
});

describe('Oeffentliches', () => {
  it('zeigt den Vorrat, aber nicht, wer die Karten haelt', () => {
    // Mitzaehlen ist eine Faehigkeit und kein Leck: Der Vorrat sagt, wie
    // viele Kopien noch zu haben sind, nicht bei wem die anderen liegen.
    const p = fuehreAus(neu(), 1, { typ: 'kaufen', platz: 0 });
    const gekauft = p.heere[1]!.bank.find((k) => k !== null)!;
    const sicht = sichtFuer(p, 0);
    assert.equal(typeof sicht.vorrat[gekauft.id], 'number');
    // Auf der Bank des Gegners steht sie trotzdem nirgends.
    assert.ok(!JSON.stringify(sicht.gegner).includes('bank'));
  });
});

describe('Rangliste in der Sicht', () => {
  // Bis zum 6.9.2026 lieferte die Sicht nur `sieger` — einen Sitz oder null.
  // Der Bildschirm rechnete die Platzierung deshalb selbst nach, wortgetreu
  // abgeschrieben aus partie.ts. Diese Faelle standen vorher im Client
  // (platzierung.test.ts) und pruefen jetzt die einzige verbliebene Fassung.

  it('setzt die Lebenden vor die Ausgeschiedenen und zaehlt die laufende Runde mit', () => {
    const p = mitHeer(mitHeer({ ...neu([0, 1, 2]), runde: 9 }, 0, { ausRunde: 3, leben: 0 }), 2, {
      ausRunde: 7,
      leben: 0,
    });
    const rang = sichtFuer(p, 1).platzierung;
    assert.deepEqual(
      rang.map((r) => r.sitz),
      [1, 2, 0],
    );
    assert.deepEqual(
      rang.map((r) => r.platz),
      [1, 2, 3],
    );
    // Wer noch steht, hat die laufende Runde voll mitgespielt.
    assert.equal(rang.find((r) => r.sitz === 1)!.runden, 9);
    assert.equal(rang.find((r) => r.sitz === 0)!.runden, 3);
  });

  it('entscheidet bei gleichen Runden ueber das Leben', () => {
    const p = mitHeer(mitHeer(neu([0, 1]), 0, { leben: 12 }), 1, { leben: 44 });
    assert.deepEqual(
      sichtFuer(p, 0).platzierung.map((r) => r.sitz),
      [1, 0],
    );
  });

  it('teilt einen Platz nur bei Gleichstand in Runden UND Leben', () => {
    // Zwei erste Plaetze, und der Dritte ist dann der DRITTE, nicht der
    // zweite. Bei voelligem Gleichstand entscheidet der Sitz die Reihenfolge:
    // Ohne ihn spraenge die Anzeige bei jedem Rundruf.
    const p = mitHeer(neu([0, 1, 2]), 2, { leben: 10 });
    const rang = sichtFuer(p, 0).platzierung;
    assert.deepEqual(
      rang.map((r) => r.platz),
      [1, 1, 3],
    );
    assert.deepEqual(
      rang.map((r) => r.sitz),
      [0, 1, 2],
    );
  });

  it('steht auch dem Zuschauer und schon vor dem Ende zur Verfuegung', () => {
    // Wer in Runde vier ausscheidet, bekommt sein Endbild, waehrend die
    // Partie weiterlaeuft — "Platz 5 von 8" muss dann schon stimmen.
    const p = neu([0, 1, 2]);
    assert.equal(p.fertig, false);
    assert.equal(zuschauerSicht(p).platzierung.length, 3);
    assert.equal(sichtFuer(p, 0).platzierung.length, 3);
  });
});

describe('Masse in der Sicht', () => {
  it('nennt Brettmasse und Verschmelzzahl, damit der Bildschirm sie nicht raet', () => {
    const s = sichtFuer(neu(), 0);
    assert.equal(s.brettReihen, BRETT_REIHEN);
    assert.equal(s.brettSpalten, BRETT_SPALTEN);
    assert.equal(s.brettReihen * s.brettSpalten, s.brettFelder);
    assert.equal(s.verschmelzZahl, VERSCHMELZ_ZAHL);
    assert.equal(s.maxStufe, MAX_STUFE);
  });
});

describe('Kampftakt in der Sicht', () => {
  /*
   * DER ANLASS: Bis zum 18.09.2026 stand der Zeitraffer als `KAMPF_TEMPO = 2`
   * im Client (`packages/client/src/minispiele/tafelrunde/bildfolge.ts`) und
   * war eine Abschrift von `STANDARD_REGLER.zeitraffer`. Wer den Regler drehte,
   * bekam weder einen Uebersetzungsfehler noch einen roten Test — nur Figuren,
   * die zu langsam oder zu hektisch ausholen, waehrend die Treffer weiter im
   * richtigen Takt fallen. Seitdem holt die Anzeige beides aus der Sicht, und
   * diese Probe haelt es dort fest.
   */
  it('nennt Zeitraffer und Schrittdauer des gebauten Ablaufs', () => {
    const s = sichtFuer(neu(), 0);
    assert.equal(s.zeitraffer, STANDARD_REGLER.zeitraffer);
    assert.equal(s.schrittMs, schrittdauer(STANDARD_REGLER));
    // Auch der Zuschauer bekommt sie: Er sieht dieselbe Arena.
    assert.equal(zuschauerSicht(neu()).zeitraffer, STANDARD_REGLER.zeitraffer);
  });

  it('nennt den Regler DIESES Tisches, nicht den gebauten Standard', () => {
    /*
     * Ein Messstand rechnet mit einem eigenen Regler (`regler` in partie.ts).
     * Stuende hier der Standard, liefen seine Figuren zu einem anderen Kampf
     * als dem, den er gerade abspielt.
     *
     * Die Schrittdauer ist ausdruecklich nicht `500 / zeitraffer`: Sie wird auf
     * ganze Takte aufgerundet. Genau deshalb steht sie als eigene Zahl in der
     * Sicht — wer im Client teilte, bekaeme 167 statt 200 Millisekunden.
     */
    const langsam = { ...STANDARD_REGLER, zeitraffer: 3 };
    const p = erstellePartie(DEFAULT_REGELN, [0, 1], SAAT, langsam);
    const s = sichtFuer(p, 0);
    assert.equal(s.zeitraffer, 3);
    assert.equal(s.schrittMs, schrittdauer(langsam));
    assert.notEqual(s.schrittMs, Math.round(SCHRITT_MS / 3));
  });
});
