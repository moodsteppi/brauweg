// @vitest-environment node
/** Die Klänge der Sabotagefilme gegen ihren Ablauf: Alles, was dort klingen soll, kommt auch dran und reicht bis zum nächsten Augenblick. */
import { describe, expect, it } from 'vitest';

import { STREICH } from '@brauweg/schuhkarton-kern/jagd/werte';

import { GLASZEITEN, glasklaenge, KLOPFEN } from '../modelle/glaslage';
import { AUFSTEHEN, AUTO, DOMINO, LASER, LASERZEITEN, MARKEN, stehtWieder, STEINZEITEN } from '../modelle/sabotage/ablauf';
import { AUFNAHMEN, type Aufnahme } from './aufnahmen';
import { KLAENGE, type Klangname } from './rezepte';

const lang = (n: Aufnahme): number => Math.max(...AUFNAHMEN[n].map(([, d]) => d));
const um = (nr: number, n: Klangname): number[] => MARKEN[nr]!.filter((m) => m.klang === n).map((m) => m.um);

describe('Filmklänge', () => {
  it.each([['Aufziehauto', AUTO], ['Dominosteine', DOMINO], ['Laser', LASER]] as const)('%s: Kein Klang fällt in die Pause des vorigen', (_, nr) => {
    const je = new Map<Klangname, number>();
    for (const { klang, um: jetzt } of MARKEN[nr]!) {
      if (!klang) continue;
      expect(jetzt - (je.get(klang) ?? -Infinity), `${klang} bei ${jetzt.toFixed(2)} s`).toBeGreaterThan(KLAENGE[klang].pause);
      je.set(klang, jetzt);
    }
    expect(je.size).toBeGreaterThan(3);
  });
  it('was wackelt oder staubt, wenn etwas aufschlägt, klingt auch', () => {
    // Nur zwei Augenblicke sind bloß Bild: Das Auto wirbelt beim Anfahren Staub auf, und der Laser brennt sich weiter durch, wozu sein Treffer noch zischt.
    const stumm = [AUTO, DOMINO, LASER].flatMap((nr) => MARKEN[nr]!.filter((m) => !m.klang && (m.beben || m.staub)).map((m) => m.um));
    expect(stumm).toEqual([STREICH.ablauf[AUTO]!.los + 0.3, LASERZEITEN.da + 0.42]);
  });
  it('die Fahrt schnurrt bis zum Absprung, und der Laser lädt bis zum Schuss', () => {
    expect(Math.abs(um(AUTO, 'auto_faehrt')[0]! + lang('auto_faehrt') - um(AUTO, 'auto_springt')[0]!)).toBeLessThan(0.1);
    expect(Math.abs(um(LASER, 'laser_laedt')[0]! + lang('laser_laedt') - LASERZEITEN.schuss)).toBeLessThan(0.05);
  });
  it('jeder Stein klingt, wenn er den nächsten trifft, und jeder größere lauter und tiefer', () => {
    const alle = MARKEN[DOMINO]!.filter((m) => m.klang === 'domino_kippt'), steine = alle.filter((m) => m.um < AUFSTEHEN), wieder = alle.filter((m) => m.um >= AUFSTEHEN);
    expect(steine.map((m) => m.um)).toEqual(STEINZEITEN.slice(1, -1));
    for (let i = 1; i < steine.length; i += 1) { expect(steine[i]!.staerke!).toBeGreaterThan(steine[i - 1]!.staerke!); expect(steine[i]!.hoehe!).toBeLessThan(steine[i - 1]!.hoehe!); }
    // Beim Aufstehen der größte zuerst, und jeder leiser als vorhin.
    expect(wieder.map((m) => m.um)).toEqual([4, 3, 2, 1, 0].map(stehtWieder));
    for (const m of wieder) expect(m.staerke!).toBeLessThan(steine[0]!.staerke!);
  });
  it('der Deckel ist zu hören, solange er sich dreht, und das Klopfen verschluckt keinen Schlag', () => {
    expect(Math.abs(lang('deckel_schraubt') - (GLASZEITEN.zu - GLASZEITEN.deckelDrauf))).toBeLessThan(0.08);
    expect(KLAENGE.glas_klopft.pause).toBeLessThan(KLOPFEN.takt);
    const gehoert: Klangname[] = [];
    for (let i = 1; i < 60 * 6; i += 1) gehoert.push(...glasklaenge(0, (i - 1) / 60, i / 60));
    expect(gehoert.slice(0, 2)).toEqual(['glas_rein', 'deckel_schraubt']);
    expect(gehoert.slice(2).every((n) => n === 'glas_klopft')).toBe(true);
    expect(gehoert.length).toBeGreaterThan(6);
  });
});
