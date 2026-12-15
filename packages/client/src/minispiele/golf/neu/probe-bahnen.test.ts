import { describe, expect, it } from 'vitest';

import { drehe } from '../zufall';
import { hatHoehe } from '../hoehe';
import { pruefeKarte } from '../karten-pruefen';
import { neuePartie, starteLoch } from '../physik';
import { KACHELROLLEN, KURSE3D, kursVon, modellwuensche } from './kurse3d';
import { Lauf } from './lauf';
import { PROBEBAHNEN, PROBE_HOEHE, PROBE_ZONEN, probebahn } from './probe-bahnen';
import { adventskranz } from './zonen3d';
import { bodenAn, drehkreuzGrad, kisteDa, kistenort, kistenzahl, lochEffekt, windAn } from './zustandslese';

describe('Bahnen der Probe', () => {
  it('gibt es unter ihren fünf Kennungen; alles andere ist das Burgtor', () => {
    expect(Object.keys(PROBEBAHNEN).sort()).toEqual(['burgtor', 'hoehe', 'weihnachtsmarkt', 'weihnachtsmarkt2', 'zonen']);
    expect(probebahn('zonen').karte).toBe(PROBE_ZONEN);
    expect(probebahn('gibt-es-nicht')).toBe(PROBEBAHNEN.burgtor);
    expect(probebahn(null)).toBe(PROBEBAHNEN.burgtor);
    // Geerbte Objekteinträge sind keine Bahn.
    expect(probebahn('constructor')).toBe(PROBEBAHNEN.burgtor);
    // Echte neue Bahnen gehen über ihre Kennung (seit dem 06.12.2026).
    expect(probebahn('neu-vulkangipfel-1-basaltsaeulen').karte.id).toBe('neu-vulkangipfel-1-basaltsaeulen');
  });

  it('der Adventsplatz hat seinen Adventskranz, die Glühweingasse nicht', () => {
    expect(adventskranz(PROBEBAHNEN.weihnachtsmarkt2.karte)).toEqual({ x: 7, y: 14, r: expect.closeTo(2.4, 5) });
    // Zwei Kugeln sind kein Kranz, und außerhalb des Weihnachtsmarkts bleibt ein Bumper ein Bumper.
    expect(adventskranz(PROBEBAHNEN.weihnachtsmarkt.karte)).toBeNull();
    expect(adventskranz({ ...PROBEBAHNEN.weihnachtsmarkt2.karte, kurs: 'burghof' })).toBeNull();
  });

  it('„zonen" enthält jede der neun Zonenarten', () => {
    const arten = new Set(PROBE_ZONEN.zonen.map((z) => z.art));
    expect([...arten].sort()).toEqual(['beschleuniger', 'bumper', 'drehkreuz', 'eis', 'portal', 'sand', 'sprungfeld', 'strudel', 'wasser']);
  });

  it('„hoehe" enthält Plateau, Rampe, Hügel und Mulde, dazu Kisten, eine Mauer und Zonen', () => {
    expect(hatHoehe(PROBE_HOEHE)).toBe(true);
    const teile = PROBE_HOEHE.hoehen ?? [];
    expect(teile.some((t) => t.art === 'plateau')).toBe(true);
    expect(teile.filter((t) => t.art === 'rampe')).toHaveLength(2);
    expect(teile.some((t) => t.art === 'huegel' && t.hoch > 0)).toBe(true);
    expect(teile.some((t) => t.art === 'huegel' && t.hoch < 0)).toBe(true);
    expect(PROBE_HOEHE.kisten?.length).toBe(3);
    expect(PROBE_HOEHE.waende).toHaveLength(1);
    // Die Mauer steht auf dem Plateau.
    expect(bodenAn(PROBE_HOEHE, 2, 13)).toBe(1);
  });

  it('jede Probebahn lässt sich aufstellen und einen Takt lang rechnen', () => {
    for (const { karte } of Object.values(PROBEBAHNEN)) {
      const lauf = new Lauf(karte, { saat: 4711, sitze: 3, botSitze: [1, 2], modus: 'fun' });
      expect(lauf.darfSchlagen(0)).toBe(true);
      lauf.vor(200);
      expect(Number.isFinite(lauf.hoch(0))).toBe(true);
    }
  });

  it('die Bahnprüfung nennt für die Probebahnen keine Fehler an Höhe und Kisten', () => {
    /* Die Probebahnen sind zum Ansehen da und stehen nicht im Katalog; eine
       volle Prüfung mit Bot verlangt hier niemand. Was die Prüfung OHNE Bot
       sagt, hält dieser Test fest — fällt eine Bahn durch, steht hier warum. */
    expect(pruefeKarte(PROBE_HOEHE)).toEqual([]);
    expect(pruefeKarte(PROBE_ZONEN)).toEqual([]);
  });
});

describe('Kurse der Bühne', () => {
  it('jeder Kurs nennt jede Kachelrolle mit einer Farbe für den Fall, dass das Bild fehlt', () => {
    for (const kurs of KURSE3D) {
      for (const rolle of KACHELROLLEN) {
        expect(kurs.kacheln[rolle], `${kurs.kennung}.${rolle}`).toBeDefined();
        expect(kurs.kacheln[rolle].farbe).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });

  it('die Kurse heißen wie im Modul', () => {
    // Der Weihnachtsmarkt (15.12.2026) steht als Bühne schon da, im Modul erst mit sechs Bahnen.
    expect(KURSE3D.map((k) => k.kennung)).toEqual(['burghof', 'piratenbucht', 'eisberg', 'wolkeninseln', 'vulkangipfel', 'weihnachtsmarkt']);
    expect(kursVon('eisberg').ordner).toBe('eisberg');
    // Er leiht beim Kartrennen: absoluter Ordner.
    expect(kursVon('weihnachtsmarkt').ordner).toBe('/kart/markt');
    expect(kursVon('burghof').ordner).toBe('');
  });

  it('jedes Modell wird je Kurs einmal gewünscht', () => {
    for (const kurs of KURSE3D) {
      const namen = modellwuensche(kurs).map((m) => m.modell);
      expect(new Set(namen).size).toBe(namen.length);
      // Die vier Rollen mit festem Platz sind immer dabei.
      for (const rolle of [kurs.modelle.blickfang, kurs.modelle.kulissenwand, kurs.modelle.hindernisturm, kurs.modelle.bahnmauer]) {
        expect(namen).toContain(rolle.modell);
      }
    }
  });

  it('jedes Ersatzmodell ist eines, das der Burghof (oder der genannte Kurs) wirklich hat', () => {
    const burghof = new Set(modellwuensche(kursVon('burghof')).map((m) => m.modell));
    for (const kurs of KURSE3D) {
      for (const wunsch of modellwuensche(kurs)) {
        if (wunsch.ersatz === undefined) continue;
        const [aus, name] = wunsch.ersatz.split('/');
        // `kurs/name` leiht bei einem anderen Kurs — dann muss der es selbst führen.
        const vorrat = name ? new Set(modellwuensche(kursVon(aus)).map((m) => m.modell)) : burghof;
        if (name) expect(kursVon(aus).kennung, `${kurs.kennung}: Kurs ${aus}`).toBe(aus);
        expect(vorrat.has(name ?? wunsch.ersatz), `${kurs.kennung}: ${wunsch.modell} → ${wunsch.ersatz}`).toBe(true);
      }
    }
  });

  it('nur Piratenbucht und Weihnachtsmarkt spielen am Abend mit leuchtenden Laternen', () => {
    expect(KURSE3D.filter((k) => k.licht.laternenAn).map((k) => k.kennung)).toEqual(['piratenbucht', 'weihnachtsmarkt']);
  });
});

describe('Was die Bühne aus dem Zustand liest', () => {
  it('das Drehkreuz steht, wo die Physik es im nächsten Takt sieht', () => {
    const zone = PROBE_ZONEN.zonen.find((z) => z.art === 'drehkreuz');
    expect(zone?.art).toBe('drehkreuz');
    if (zone?.art !== 'drehkreuz') return;
    const z = neuePartie({ saat: 1, sitze: 1, botSitze: [], loecher: 1, karten: [PROBE_ZONEN] });
    starteLoch(z, 0, z.takt, [PROBE_ZONEN]);
    z.takt = 40;
    // Am Ende des Takts (Anteil 1) genau der Winkel, mit dem die Physik rechnet: phase + gradJeTakt · takt.
    const grad = drehkreuzGrad(z, zone, 1);
    expect(grad).toBe(zone.phase + zone.gradJeTakt * 40);
    const richtung = drehe(1, 0, grad);
    expect(richtung.x).toBeCloseTo(Math.cos((grad * Math.PI) / 180), 5);
    expect(richtung.y).toBeCloseTo(Math.sin((grad * Math.PI) / 180), 5);
    // Dazwischen dreht es weich weiter.
    expect(drehkreuzGrad(z, zone, 0.5)).toBe(grad - zone.gradJeTakt / 2);
  });

  it('Kisten liegen im Fun-Modus da und im klassischen nicht', () => {
    const fun = new Lauf(PROBE_HOEHE, { saat: 3, sitze: 1, botSitze: [], modus: 'fun' });
    const klassisch = new Lauf(PROBE_HOEHE, { saat: 3, sitze: 1, botSitze: [] });
    expect(kistenzahl(fun.z, PROBE_HOEHE)).toBe(3);
    expect(kistenort(fun.z, PROBE_HOEHE, 1, [0, 0])).toEqual([7, 13]);
    for (let i = 0; i < 3; i += 1) {
      expect(kisteDa(fun.z, PROBE_HOEHE, i)).toBe(true);
      expect(kisteDa(klassisch.z, PROBE_HOEHE, i)).toBe(false);
    }
  });

  it('eine eingesammelte Kiste fehlt und kommt wieder', () => {
    const lauf = new Lauf(PROBE_HOEHE, { saat: 3, sitze: 1, botSitze: [], modus: 'fun' });
    // Der Ball rollt vom Abschlag (7, 25) nach Norden die Rampe hinauf und über die Kiste bei (7, 13).
    lauf.schlage(0, 0, -1, 0.75);
    let weg = false;
    for (let takt = 0; takt < 300 && !weg; takt += 1) {
      lauf.vor(50);
      weg = !kisteDa(lauf.z, PROBE_HOEHE, 1);
    }
    expect(weg).toBe(true);
    for (let takt = 0; takt < 260; takt += 1) lauf.vor(50);
    expect(kisteDa(lauf.z, PROBE_HOEHE, 1)).toBe(true);
  });

  it('ohne Fun-Modus gibt es weder Loch-Effekt noch Wind', () => {
    const lauf = new Lauf(PROBE_ZONEN, { saat: 3, sitze: 1, botSitze: [] });
    expect(lochEffekt(lauf.z)).toBeNull();
    expect(windAn(lauf.z, PROBE_ZONEN, [0, 0, 0])[2]).toBe(0);
  });
});
