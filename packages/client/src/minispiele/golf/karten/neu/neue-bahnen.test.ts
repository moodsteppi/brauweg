/**
 * Prüft die 18 Bahnen der drei neuen Kurse (Paket D von „Golf neu").
 *
 * Was jede Bahn erfüllen muss, steht in docs/GOLF-NEU-UMSETZUNG.md unter „D":
 * Sie besteht `pruefeKarte`, der beste Bot löst sie im Schlaglimit UND in
 * höchstens Par plus zwei (dieselbe strengere Grenze wie bei den alten
 * Einstiegsbahnen, `k01-k10.test.ts`), sie hat Höhenteile und zwei bis drei
 * Kisten. Dazu kommt hier, was die Bahnprüfung nicht sieht:
 *
 *   - **Par ist ehrlich.** Der Genie-Bot braucht im Mittel über fünf Saaten
 *     höchstens einen Schlag weniger als Par. Mit einer einzelnen Saat fiele
 *     ein Par, das der Bot jedes zweite Mal um zwei unterbietet, nicht auf.
 *   - **Keine Grube.** Von jeder Stelle, an die ein Ball vom Abschlag aus
 *     rollen oder fallen kann, führt ein Weg zum Loch. `pruefeKarte` fragt das
 *     nur für Abschlag und Kisten; eine Senke zwischen zwei Podesten, aus der
 *     keine Rampe herausführt, sieht sie nicht (so war der erste Entwurf des
 *     Gipfels gebaut).
 *
 * Dass Kennung, Kurs und Schwierigkeit zum Modul passen und keine der 18
 * fehlt, prüft der Vertrag `vertrag/golf-neu.test.ts` — der Client liest
 * außerhalb von `src/vertrag/` nichts aus den Spielpaketen.
 */
import { describe, expect, it } from 'vitest';

import { RASTER, erreichbarVon, erreichbarZwischen } from '../../bot';
import type { Karte } from '../../karte';
import { botLoestKarte, pruefeKarte } from '../../karten-pruefen';
import { KARTEN } from '../index';
import { NEUE_KARTEN, NEUE_KARTEN_JE_KURS, NEUE_KURSFOLGE, neueKarteMitId } from './index';

/** Die Saaten für das ehrliche Par: die der Bahnprüfung und vier weitere. */
const SAATEN = [0x9017f, 1, 2, 3, 4];

const dateien = import.meta.glob<{ bahn?: Karte }>(['./neu-*.ts', '!./*.test.ts'], { eager: true });

describe('Katalog der neuen Bahnen', () => {
  it('hat 18 Bahnen: drei Kurse zu je sechs, in Kursfolge', () => {
    expect(NEUE_KARTEN).toHaveLength(18);
    expect(NEUE_KURSFOLGE).toEqual(['burghof', 'piratenbucht', 'eisberg']);
    let i = 0;
    for (const kurs of NEUE_KURSFOLGE) {
      const bahnen = NEUE_KARTEN_JE_KURS[kurs];
      expect(bahnen, kurs).toHaveLength(6);
      for (let nr = 1; nr <= 6; nr += 1) {
        const karte = bahnen[nr - 1];
        expect(karte.id.startsWith(`neu-${kurs}-${nr}-`), karte.id).toBe(true);
        expect(karte.kurs, karte.id).toBe(kurs);
        expect(NEUE_KARTEN[i], karte.id).toBe(karte);
        i += 1;
      }
    }
  });

  it('nennt jede Datei nach der Kennung ihrer Bahn, und keine Datei fehlt im Katalog', () => {
    const namen = Object.keys(dateien).sort();
    expect(namen).toEqual(NEUE_KARTEN.map((k) => `./${k.id}.ts`).sort());
    for (const name of namen) expect(dateien[name].bahn?.id, name).toBe(name.slice(2, -3));
  });

  it('hat keine Kennung doppelt und keine gemeinsam mit dem alten Katalog', () => {
    const ids = NEUE_KARTEN.map((k) => k.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const karte of KARTEN) expect(neueKarteMitId(karte.id), karte.id).toBeUndefined();
    expect(neueKarteMitId('neu-burghof-1-burgtor')?.name).toBe('Das Burgtor');
  });

  it('steigt je Kurs in der Schwierigkeit nicht ab, und die Kurse werden schwerer', () => {
    let vorher = 0;
    for (const kurs of NEUE_KURSFOLGE) {
      const stufen = NEUE_KARTEN_JE_KURS[kurs].map((k) => k.schwierigkeit);
      expect(stufen, kurs).toEqual([...stufen].sort((a, b) => a - b));
      const mittel = stufen.reduce((a, b) => a + b, 0) / stufen.length;
      expect(mittel, kurs).toBeGreaterThan(vorher);
      vorher = mittel;
    }
  });
});

describe('Form der neuen Bahnen', () => {
  for (const karte of NEUE_KARTEN) {
    it(`${karte.id}: Hochformat, Abschlag unten, Loch oben, Par 2 bis 4`, () => {
      expect(karte.breite).toBeGreaterThanOrEqual(12);
      expect(karte.breite).toBeLessThanOrEqual(16);
      expect(karte.hoehe).toBeGreaterThanOrEqual(20);
      expect(karte.hoehe).toBeLessThanOrEqual(28);
      expect(karte.par).toBeGreaterThanOrEqual(2);
      expect(karte.par).toBeLessThanOrEqual(4);
      expect(karte.abschlaege).toHaveLength(4);
      for (const [, ay] of karte.abschlaege) {
        expect(ay).toBeGreaterThan(karte.hoehe * 0.75);
        expect(ay).toBeGreaterThan(karte.loch[1] + 8);
      }
      // Die vier Abschläge liegen beieinander: Kein Sitz spielt eine andere Bahn als die anderen.
      const xs = karte.abschlaege.map((a) => a[0]);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(4);
      expect((karte.beschreibung ?? '').length).toBeGreaterThan(10);
      expect(karte.thema).toBeDefined();
    });

    it(`${karte.id}: zwei bis drei Kisten, und Höhe außer am Burgtor`, () => {
      const kisten = karte.kisten ?? [];
      expect(kisten.length).toBeGreaterThanOrEqual(2);
      expect(kisten.length).toBeLessThanOrEqual(3);
      if (karte.id === 'neu-burghof-1-burgtor') expect(karte.hoehen).toBeUndefined();
      else expect((karte.hoehen ?? []).length).toBeGreaterThan(0);
    });
  }
});

/**
 * Jede Rasterstelle, die vom Abschlag aus erreichbar ist, muss selbst zum
 * Loch führen. Geprüft wird auf dem Raster der Wegsuche; Wasser und Wände
 * sind dort keine Stellen, an denen ein Ball liegt.
 */
function gruben(karte: Karte): string[] {
  const [ax, ay] = karte.abschlaege[0];
  const funde: string[] = [];
  for (let y = RASTER / 2; y < karte.hoehe; y += RASTER * 2) {
    for (let x = RASTER / 2; x < karte.breite; x += RASTER * 2) {
      if (!erreichbarZwischen(karte, ax, ay, x, y)) continue;
      if (!erreichbarVon(karte, x, y)) funde.push(`(${x}, ${y})`);
    }
  }
  return funde;
}

describe('Spielbarkeit der neuen Bahnen', () => {
  for (const karte of NEUE_KARTEN) {
    describe(karte.id, () => {
      it('besteht die Geometrie- und Erreichbarkeitsprüfung', () => {
        expect(pruefeKarte(karte, NEUE_KARTEN)).toEqual([]);
      });

      it('hat keine Grube: Von überall, wohin ein Ball gerät, geht es zum Loch', () => {
        expect(gruben(karte)).toEqual([]);
      });

      it('wird vom Bot „genie" im Schlaglimit und in höchstens Par + 2 gelöst', () => {
        const ergebnis = botLoestKarte(karte, 'genie');
        expect(ergebnis.geloest).toBe(true);
        expect(ergebnis.schlaege).toBeLessThanOrEqual(karte.schlagLimit);
        expect(ergebnis.schlaege).toBeLessThanOrEqual(karte.par + 2);
      });

      it('hat ein ehrliches Par: Der beste Bot liegt im Mittel höchstens einen Schlag darunter', () => {
        let summe = 0;
        for (const saat of SAATEN) {
          const ergebnis = botLoestKarte(karte, 'genie', saat);
          expect(ergebnis.geloest, `Saat ${saat}`).toBe(true);
          summe += ergebnis.schlaege;
        }
        const mittel = summe / SAATEN.length;
        expect(mittel).toBeGreaterThanOrEqual(karte.par - 1);
        expect(mittel).toBeLessThanOrEqual(karte.par + 1);
      });
    });
  }
});
