import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { filler } from '../src/adapter.js';
import { type FillerAktion, type FillerPartie, gesperrteFarben, kante } from '../src/partie.js';
import { DEFAULT_REGELN, type FillerVariante } from '../src/regeln.js';
import { type FillerSicht, sichtFuer } from '../src/sicht.js';
import { PERSOENLICHKEITEN, type Persoenlichkeit, persoenlichkeitVon, suchZug } from '../src/suchbot.js';

/*
 * Der Suchbot (suchbot.ts, seit dem 06.12.2026). Wie stark er ist, misst
 * werkzeug/suchbot-duell.mjs — hier steht, was er immer tun muss:
 * denselben Zug aus derselben Partie, nur Erlaubtes, in jeder Spielart bis
 * zum Ende, und je Persoenlichkeit erkennbar anders.
 */

const SAAT = 'f111e7b0750000000000000000c0ffee';

function partie(variante: FillerVariante, sitze = 2, saat = SAAT): FillerPartie {
  return filler.createParty({
    config: { ...DEFAULT_REGELN, variante },
    seats: sitze,
    rounds: 1,
    seed: 7,
    seedHex: saat,
  } as never);
}

/** Saat Nummer i, verschieden genug fuer verschiedene Bretter. */
const saatNr = (i: number) => `${(0x1000 + i).toString(16)}${'ab'.repeat(14)}`;

/** Eine ganze Partie Suchbot gegen Suchbot; Rueckgabe: alle Zuege der Reihe nach. */
function spieleDurch(p: FillerPartie, pruefe?: (sicht: FillerSicht, zug: FillerAktion, p: FillerPartie) => void) {
  const zuege: string[] = [];
  let schritte = 0;
  while (!filler.isFinished(p)) {
    assert.ok(++schritte < 1500, 'die Partie endet nicht');
    const sitz = filler.currentActor(p)!;
    const sicht = filler.viewFor(p, sitz);
    const zug = filler.botAction(sicht);
    pruefe?.(sicht, zug, p);
    zuege.push(`${sitz}:${JSON.stringify(zug)}`);
    p = filler.act(p, sitz, zug);
  }
  return { zuege, ende: p };
}

/** Der Bot zieht nur, was die Sicht erlaubt — die Regeln rechnet das Modul. */
function nurErlaubtes(sicht: FillerSicht, zug: FillerAktion, p: FillerPartie): void {
  if (zug.typ === 'faerben') {
    assert.ok(!gesperrteFarben(p).includes(zug.farbe), `gesperrte Farbe ${zug.farbe}`);
    assert.ok(zug.farbe >= 0 && zug.farbe < sicht.farbzahl);
  } else if (zug.typ === 'barriere') {
    const erlaubt = (sicht.barrierenMoeglich ?? []).map(([a, b]) => kante(a, b));
    assert.ok(erlaubt.includes(kante(zug.von, zug.nach)), 'Mauer, die die Sicht nicht anbietet');
  } else {
    assert.fail(`unerwartete Aktion ${JSON.stringify(zug)}`);
  }
}

describe('Suchbot: Determinismus', () => {
  it('zieht aus derselben Sicht zweimal denselben Zug', () => {
    for (const variante of ['nebel', 'klar', 'build', 'extreme'] as const) {
      let p = partie(variante);
      // Ein paar Zuege hinein, damit es nicht nur die Eroeffnung ist.
      for (let i = 0; i < 14 && !filler.isFinished(p); i++) {
        const sicht = filler.viewFor(p, filler.currentActor(p)!);
        const a = suchZug(sicht);
        const b = suchZug(structuredClone(sicht));
        assert.deepEqual(a, b, `${variante}, Zug ${i}`);
        p = filler.act(p, sicht.ich!, a);
      }
    }
  });

  it('spielt aus derselben Saat Zug fuer Zug dieselbe Partie', () => {
    for (const variante of ['klar', 'build'] as const) {
      const eins = spieleDurch(partie(variante)).zuege;
      const zwei = spieleDurch(partie(variante)).zuege;
      assert.deepEqual(eins, zwei, variante);
    }
  });

  it('zieht die Persoenlichkeit aus der Saat und dem Sitz, nicht aus der Lage', () => {
    let p = partie('klar');
    const am0 = persoenlichkeitVon(sichtFuer(p, 0));
    for (let i = 0; i < 6; i++) {
      const sitz = filler.currentActor(p)!;
      p = filler.act(p, sitz, suchZug(filler.viewFor(p, sitz)));
    }
    assert.equal(persoenlichkeitVon(sichtFuer(p, 0)), am0, 'wechselt mitten in der Partie');
  });

  it('verteilt alle vier Persoenlichkeiten ueber die Saaten, je Sitz verschieden', () => {
    const gesehen = new Set<Persoenlichkeit>();
    let sitzeVerschieden = 0;
    for (let i = 0; i < 40; i++) {
      const p = partie('klar', 2, saatNr(i));
      const a = persoenlichkeitVon(sichtFuer(p, 0));
      const b = persoenlichkeitVon(sichtFuer(p, 1));
      gesehen.add(a);
      gesehen.add(b);
      if (a !== b) sitzeVerschieden++;
    }
    assert.deepEqual([...gesehen].sort(), [...PERSOENLICHKEITEN].sort());
    // Nicht fest an den Sitz gebunden: meist haben die beiden Bots verschiedene.
    assert.ok(sitzeVerschieden >= 20, `nur ${sitzeVerschieden} von 40 verschieden`);
  });
});

describe('Suchbot: Zufall zwischen gleich guten Zuegen', () => {
  it('waehlt auf demselben Brett je nach Saat verschiedene Zuege', () => {
    /*
     * Dasselbe Brett, nur andere Grautoene — die Grautoene sind der einzige
     * Weg, auf dem die Saat beim Bot ankommt. Ueber eine Partie hinweg muss
     * dabei mindestens ein Zug anders ausfallen; sonst gaebe es den Zufall
     * nicht, und der Bot spielte aus derselben Lage immer dieselbe Taktik.
     */
    let p = partie('klar');
    let anders = 0;
    for (let i = 0; i < 16 && !filler.isFinished(p); i++) {
      const sitz = filler.currentActor(p)!;
      const sicht = filler.viewFor(p, sitz);
      const zuege = new Set<string>();
      for (let g = 0; g < 12; g++) {
        const grau = sicht.grau.map((x, k) => (x + g * (k + 1)) % 5);
        zuege.add(JSON.stringify(suchZug({ ...sicht, grau }, { persoenlichkeit: 'gierig' })));
      }
      if (zuege.size > 1) anders++;
      p = filler.act(p, sitz, suchZug(sicht));
    }
    assert.ok(anders > 0, 'kein einziger Zug haengt an der Saat');
  });
});

describe('Suchbot: Persoenlichkeiten', () => {
  it('ziehen auf denselben Lagen nicht alle gleich', () => {
    /*
     * Extreme, weil dort Mauern und Sterne die Persoenlichkeiten am
     * staerksten trennen. Gezaehlt wird je Lage, wie viele verschiedene Zuege
     * die vier vorschlagen — irgendwo muessen es mehr als einer sein.
     */
    let p = partie('extreme');
    let verschieden = 0;
    for (let i = 0; i < 30 && !filler.isFinished(p); i++) {
      const sitz = filler.currentActor(p)!;
      const sicht = filler.viewFor(p, sitz);
      const vorschlaege = new Set(
        PERSOENLICHKEITEN.map((art) => JSON.stringify(suchZug(sicht, { persoenlichkeit: art }))),
      );
      if (vorschlaege.size > 1) verschieden++;
      p = filler.act(p, sitz, suchZug(sicht));
    }
    assert.ok(verschieden >= 3, `nur ${verschieden} Lagen mit verschiedenen Zuegen`);
  });

  it('der Mauersparer baut frueh weniger als der Blocker', () => {
    /*
     * Je Persoenlichkeit dieselben Lagen (Extreme, gleiche Saaten, Gegner
     * immer der gierige Suchbot): Wie viele Mauern baut sie bis Zug 24? Der
     * Mauersparer haelt den Vorrat, der Blocker baut billig. Gemessen am
     * 06.12.2026 auf vier Saaten bis zum Ende: 30 zu 38 Mauern in der
     * ersten Haelfte.
     */
    const mauernFrueh = (art: Persoenlichkeit) => {
      let zahl = 0;
      for (let s = 0; s < 3; s++) {
        let p = partie('extreme', 2, saatNr(s));
        while (!filler.isFinished(p) && p.zug < 24) {
          const sitz = filler.currentActor(p)!;
          const zug = suchZug(filler.viewFor(p, sitz), {
            persoenlichkeit: sitz === 0 ? art : 'gierig',
          });
          if (sitz === 0 && zug.typ === 'barriere') zahl++;
          p = filler.act(p, sitz, zug);
        }
      }
      return zahl;
    };
    const blocker = mauernFrueh('blocker');
    const sparer = mauernFrueh('mauersparer');
    assert.ok(sparer < blocker, `Mauersparer ${sparer}, Blocker ${blocker}`);
  });
});

describe('Suchbot: jede Spielart bis zum Ende, nur Erlaubtes', () => {
  for (const variante of ['nebel', 'klar', 'build', 'extreme'] as const) {
    it(`${variante} zu zweit`, () => {
      const { ende, zuege } = spieleDurch(partie(variante), nurErlaubtes);
      assert.equal(ende.fertig, true);
      assert.ok(zuege.length > 10, `nur ${zuege.length} Zuege`);
    });
  }

  it('Extreme zu viert mit neun Farben', () => {
    const p = partie('extreme', 4);
    assert.equal(p.regeln.farben, 9);
    let mauern = 0;
    const { ende } = spieleDurch(p, (sicht, zug, q) => {
      nurErlaubtes(sicht, zug, q);
      if (zug.typ === 'barriere') mauern++;
    });
    assert.equal(ende.fertig, true);
    assert.ok(mauern > 0, 'zu viert baut niemand eine Mauer');
  });

  it('Build: zieht die neun mauerfreien Zuege und mauert danach', () => {
    let p = partie('build');
    let ersteMauer: number | null = null;
    while (!filler.isFinished(p)) {
      const sitz = filler.currentActor(p)!;
      const zug = filler.botAction(filler.viewFor(p, sitz));
      if (zug.typ === 'barriere' && ersteMauer === null) ersteMauer = p.zug;
      p = filler.act(p, sitz, zug);
    }
    assert.ok(ersteMauer !== null, 'in Build keine einzige Mauer');
    assert.ok(ersteMauer >= 9, `Mauer schon in Zug ${ersteMauer}`);
  });

  it('kommt auch mit winzigem Knotenbudget zu einem erlaubten Zug', () => {
    for (const variante of ['klar', 'extreme'] as const) {
      let p = partie(variante);
      for (let i = 0; i < 20 && !filler.isFinished(p); i++) {
        const sitz = filler.currentActor(p)!;
        const sicht = filler.viewFor(p, sitz);
        const zug = suchZug(sicht, { knoten: 5 });
        nurErlaubtes(sicht, zug, p);
        p = filler.act(p, sitz, zug);
      }
    }
  });
});
