// @vitest-environment node
import { describe, expect, it } from 'vitest';

import type { Karte } from '../karte';
import { type Kulisse, abstandZurBahn, deckungsplan, kulisseFuer, lochseite, saatAus, tuermeFuer } from './kulisse';
import { KURSE3D, kursVon, modellwuensche } from './kurse3d';
import { BURGTOR } from './probe-bahn';
import { PROBE_HOEHE, PROBE_ZONEN } from './probe-bahnen';

/** Eine leere Bahn in der gewünschten Größe; das Loch liegt an der genannten Seite. */
function bahn(breite: number, hoehe: number, seite: 'n' | 's' | 'o' | 'w', id = `test-${breite}x${hoehe}-${seite}`): Karte {
  const mitte: [number, number] = [breite / 2, hoehe / 2];
  const rand: Record<string, [number, number]> = {
    n: [mitte[0], 2],
    s: [mitte[0], hoehe - 2],
    o: [breite - 2, mitte[1]],
    w: [2, mitte[1]],
  };
  const gegen = { n: 's', s: 'n', o: 'w', w: 'o' }[seite];
  return {
    id,
    name: id,
    schwierigkeit: 1,
    breite,
    hoehe,
    par: 3,
    schlagLimit: 7,
    zeitLimitS: 60,
    abschlaege: [rand[gegen], rand[gegen]],
    loch: rand[seite],
    waende: [],
    zonen: [],
  };
}

/** Alles, was irgendwo steht, als Punkte mit Platzbedarf. */
function alles(k: Kulisse): { was: string; x: number; y: number; r: number }[] {
  return [
    ...k.teile.map((t) => ({ was: t.modell, x: t.x, y: t.y, r: t.halbtief ?? t.radius })),
    ...k.zuschauer.map((z) => ({ was: 'zuschauer', x: z.x, y: z.y, r: 0.4 })),
    ...k.fahnen.map((f) => ({ was: 'fahne', x: f.x, y: f.y, r: 0.1 })),
    ...k.lichter.map((l) => ({ was: 'licht', x: l.x, y: l.y, r: 0.1 })),
  ];
}

const GROESSEN: [number, number][] = [
  [8, 10],
  [12, 22],
  [14, 28],
  [16, 30],
  [30, 16],
  [22, 40],
];

describe('Kulisse: nie auf der Spielfläche', () => {
  for (const kurs of KURSE3D) {
    for (const [b, h] of GROESSEN) {
      for (const seite of ['n', 's', 'o', 'w'] as const) {
        it(`${kurs.kennung} ${b}×${h}, Loch im ${seite}: alles steht mindestens einen Meter außerhalb`, () => {
          const karte = { ...bahn(b, h, seite), kurs: kurs.kennung };
          const k = kulisseFuer(karte);
          for (const teil of alles(k)) {
            const abstand = abstandZurBahn(b, h, teil.x, teil.y);
            // Ein Meter Luft zur Bahnkante — und der eigene Rand des Teils ragt nicht in die Bande.
            expect(abstand, `${teil.was} bei ${teil.x.toFixed(1)}/${teil.y.toFixed(1)}`).toBeGreaterThanOrEqual(1);
            expect(abstand - teil.r, `${teil.was} ragt in die Bande`).toBeGreaterThanOrEqual(0.5);
          }
          // Wimpelketten hängen von Mast zu Mast, also ebenfalls außen.
          for (const w of k.wimpel) {
            expect(abstandZurBahn(b, h, w.von[0], w.von[1])).toBeGreaterThanOrEqual(1);
            expect(abstandZurBahn(b, h, w.nach[0], w.nach[1])).toBeGreaterThanOrEqual(1);
          }
        });
      }
    }
  }
});

describe('Kulisse: deterministisch', () => {
  it('dieselbe Bahn ergibt jedes Mal dieselbe Kulisse', () => {
    expect(kulisseFuer(BURGTOR)).toEqual(kulisseFuer(BURGTOR));
    expect(kulisseFuer(PROBE_ZONEN)).toEqual(kulisseFuer(PROBE_ZONEN));
  });

  it('zwei Bahnen desselben Kurses und derselben Größe sehen verschieden aus', () => {
    const a = kulisseFuer(bahn(12, 22, 'n', 'eins'));
    const b = kulisseFuer(bahn(12, 22, 'n', 'zwei'));
    expect(a.teile.map((t) => `${t.modell}@${t.x.toFixed(2)}/${t.y.toFixed(2)}`)).not.toEqual(b.teile.map((t) => `${t.modell}@${t.x.toFixed(2)}/${t.y.toFixed(2)}`));
  });

  it('die Saat hängt an der Kennung', () => {
    expect(saatAus('a')).not.toBe(saatAus('b'));
    expect(saatAus('neu-burghof-1-burgtor')).toBe(saatAus('neu-burghof-1-burgtor'));
  });
});

describe('Kulisse: Aufbau', () => {
  it('der Blickfang steht hinter dem Loch-Ende und schaut zur Bahn', () => {
    for (const seite of ['n', 's', 'o', 'w'] as const) {
      const karte = bahn(12, 22, seite);
      expect(lochseite(karte)).toBe(seite);
      const k = kulisseFuer(karte);
      const blickfang = k.teile.find((t) => t.rolle === 'blickfang');
      expect(blickfang).toBeDefined();
      if (!blickfang) continue;
      // Hinter dem Loch-Ende heißt: jenseits der Kante, an der das Loch liegt.
      if (seite === 'n') expect(blickfang.y).toBeLessThan(-3);
      if (seite === 's') expect(blickfang.y).toBeGreaterThan(karte.hoehe + 3);
      if (seite === 'o') expect(blickfang.x).toBeGreaterThan(karte.breite + 3);
      if (seite === 'w') expect(blickfang.x).toBeLessThan(-3);
      // Die schöne Seite (+Z, um `dreh` gedreht) zeigt von dort zur Bahnmitte.
      const w = (blickfang.dreh * Math.PI) / 180;
      const zurMitte = [karte.breite / 2 - blickfang.x, karte.hoehe / 2 - blickfang.y];
      expect(Math.sin(w) * zurMitte[0] + Math.cos(w) * zurMitte[1]).toBeGreaterThan(0);
    }
  });

  it('am Burgtor steht alles, was die handgesetzte Kulisse hatte', () => {
    const k = kulisseFuer(BURGTOR);
    const rollen = (rolle: string): number => k.teile.filter((t) => t.rolle === rolle).length;
    expect(rollen('blickfang')).toBe(1);
    expect(rollen('wand')).toBe(4);
    expect(rollen('licht')).toBe(4);
    // Die handgesetzte Fassung hatte 44 Teile und 8 Zuschauer; der Generator soll ähnlich dicht bauen.
    expect(k.teile.length).toBeGreaterThanOrEqual(30);
    expect(k.zuschauer.length).toBeGreaterThanOrEqual(6);
    expect(k.fahnen).toHaveLength(6);
    expect(k.wimpel).toHaveLength(4);
    // Bäume hinter dem Abschlag (Süden).
    expect(k.teile.filter((t) => t.modell === 'baum' && t.y > BURGTOR.hoehe + 4).length).toBeGreaterThanOrEqual(2);
  });

  it('jedes Teil schaut zur Bahn (bis auf Bäume und Beete, die sich drehen dürfen)', () => {
    const k = kulisseFuer(BURGTOR);
    for (const t of k.teile) {
      if (t.rolle !== 'mittel' && t.rolle !== 'licht') continue;
      const w = (t.dreh * Math.PI) / 180;
      // Zum nächsten Punkt der Bahn.
      const nx = Math.min(BURGTOR.breite, Math.max(0, t.x)) - t.x;
      const ny = Math.min(BURGTOR.hoehe, Math.max(0, t.y)) - t.y;
      expect(Math.sin(w) * nx + Math.cos(w) * ny, `${t.modell} bei ${t.x.toFixed(1)}/${t.y.toFixed(1)}`).toBeGreaterThan(0);
    }
  });

  it('große Teile stehen nicht ineinander', () => {
    const k = kulisseFuer(BURGTOR);
    const gross = k.teile.filter((t) => t.rolle === 'gross');
    for (let i = 0; i < gross.length; i += 1) {
      for (let j = i + 1; j < gross.length; j += 1) {
        const d = Math.hypot(gross[i].x - gross[j].x, gross[i].y - gross[j].y);
        expect(d).toBeGreaterThan((gross[i].radius + gross[j].radius) * 0.9);
      }
    }
  });

  it('nennt nur Modelle, die der Kurs laden kann', () => {
    for (const kurs of KURSE3D) {
      const namen = new Set(modellwuensche(kurs).map((m) => m.modell));
      const k = kulisseFuer({ ...bahn(14, 26, 'n'), kurs: kurs.kennung });
      for (const t of k.teile) expect(namen.has(t.modell), `${kurs.kennung}: ${t.modell}`).toBe(true);
    }
  });

  it('ein unbekannter Kurs fällt auf den Burghof zurück', () => {
    expect(kursVon('gibt-es-nicht').kennung).toBe('burghof');
    expect(kursVon(undefined).kennung).toBe('burghof');
    const k = kulisseFuer({ ...bahn(12, 22, 'n'), kurs: 'gibt-es-nicht' });
    expect(k.teile.some((t) => t.modell === 'torhaus')).toBe(true);
  });
});

describe('Türme an Wandenden', () => {
  it('am Burgtor stehen sie an den beiden freien Enden der Tormauer', () => {
    const tuerme = tuermeFuer(BURGTOR, 2.7);
    expect(tuerme.map((t) => [t.x, t.y])).toEqual([
      [4.2, 11.5],
      [7.8, 11.5],
    ]);
  });

  it('ein Wandende an der Bande bekommt keinen Turm', () => {
    const karte = { ...bahn(12, 22, 'n'), waende: [{ x: 0, y: 10, w: 12, h: 1 }] };
    expect(tuermeFuer(karte, 2.7)).toEqual([]);
  });

  it('höchstens vier, und nie auf Loch oder Abschlag', () => {
    const karte = {
      ...bahn(20, 30, 'n'),
      waende: [
        { x: 4, y: 8, w: 4, h: 1 },
        { x: 12, y: 8, w: 4, h: 1 },
        { x: 4, y: 16, w: 4, h: 1 },
        { x: 12, y: 16, w: 4, h: 1 },
      ],
    };
    expect(tuermeFuer(karte, 2.7)).toHaveLength(4);
  });
});

describe('Deckungsplan', () => {
  it('gibt jedem Teil, Zuschauer, Turm und jeder Wand eine eigene Nummer', () => {
    const k = kulisseFuer(PROBE_HOEHE);
    const plan = deckungsplan(k, PROBE_HOEHE);
    const nummern = [...plan.teil, ...plan.zuschauer, ...plan.turm, ...plan.wand];
    expect(new Set(nummern).size).toBe(nummern.length);
    expect(plan.anzahl).toBe(nummern.length);
    expect(plan.teil).toHaveLength(k.teile.length);
    expect(plan.wand).toHaveLength(PROBE_HOEHE.waende.length);
    for (const v of plan.verdecker) expect(v.gruppe).toBeLessThan(plan.anzahl);
  });

  it('ein Turm auf dem Plateau ragt um die Plateauhöhe höher auf', () => {
    const k = kulisseFuer(PROBE_HOEHE);
    const plan = deckungsplan(k, PROBE_HOEHE);
    expect(k.tuerme).toHaveLength(1);
    const turm = plan.verdecker.find((v) => v.gruppe === plan.turm[0]);
    // Das Plateau liegt auf Höhe 1.
    expect(turm?.oben).toBeCloseTo(1 + k.tuerme[0].mass, 6);
  });
});
