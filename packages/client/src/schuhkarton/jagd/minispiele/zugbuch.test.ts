import { neueAufgabe, spielSchritt, spielZug } from '@brauweg/schuhkarton-kern/jagd/spiele/index';
import type { LampeAufgabe, MuellAufgabe, OffeneAufgabe, PflichtSicht, SpielSicht, SpielZug, TellerAufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { KNACKEN, SPIEL, SPIELE, WEG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { beforeEach, describe, expect, it } from 'vitest';

import { Spieluhr, Vorausbuch, istOffen, vonAllein } from './vorausbuch';
import { Zugbuch, fortschritt } from './zugbuch';

type Eigen = NonNullable<PflichtSicht['eigen']>;
const zug = (kabel: number): SpielZug => ({ spiel: 'kabel', kabel, stecker: kabel });
/** Eine Sicht mit so vielen steckenden Kabeln. */
const sicht = (nr: number, stand: number, sperre = 0): Eigen => ({
  seit: 0, nr, sperre, fertig: false,
  aufgabe: { art: 'kabel', kabel: [], stecker: [], verbunden: [0, 1, 2, 3].map((i) => (i < stand ? i : null)) } as unknown as SpielSicht,
});

let raus: [number, SpielZug][];
const buch = (abstand = 0): Zugbuch => { const b = new Zugbuch((nr, z) => raus.push([nr, z]), abstand, 0); b.sicht({ ...sicht(0, 0), aufgabe: { ...sicht(0, 0).aufgabe!, kabel: [1, 2, 3, 4] } as unknown as SpielSicht }, 0); return b; };
beforeEach(() => { raus = []; });

describe('Zugbuch', () => {
  it('zählt einen guten Zug sofort und feiert ihn nur einmal', () => {
    const b = buch();
    expect(b.zug(zug(0), 'gut', 1)).toBe('gut');
    expect(b.punkte).toBe(1);
    expect(b.sicht(sicht(0, 0), 1.05)).toBeNull();
    expect(b.punkte).toBe(1);
    expect(b.sicht(sicht(1, 1), 1.1)).toBeNull();
    expect(b.punkte).toBe(1);
    expect(b.unterwegs).toHaveLength(0);
  });

  it('gibt jedem Zug eine höhere Nummer, auch über die des Servers hinaus', () => {
    const b = buch();
    b.zug(zug(0), 'gut', 1);
    b.sicht(sicht(7, 1), 1.1);
    b.zug(zug(1), 'weiter', 2);
    b.zug(zug(1), 'gut', 2);
    expect(raus.map(([nr]) => nr)).toEqual([1, 8, 9]);
  });

  it('hält einen zu dichten Zug zurück, statt ihn abweisen zu lassen', () => {
    const b = buch(SPIEL.kabel.abstand);
    b.zug(zug(0), 'gut', 0.1);
    expect(raus).toHaveLength(0);
    expect(b.punkte).toBe(1);
    b.schicke(0.2);
    expect(raus).toHaveLength(0);
    b.schicke(0.32);
    expect(raus).toHaveLength(1);
    b.zug(zug(1), 'gut', 0.4);
    b.schicke(0.5);
    expect(raus).toHaveLength(1);
    b.schicke(0.64);
    expect(raus.map(([nr]) => nr)).toEqual([1, 2]);
  });

  it('nimmt einen abgelehnten Zug still zurück und feiert ihn später noch einmal', () => {
    const b = buch();
    b.zug(zug(0), 'gut', 1);
    expect(b.sicht(sicht(1, 0, 0.8), 1.1)).toBeNull();
    expect(b.punkte).toBe(0);
    expect(b.gesperrt(1.5)).toBe(true);
    expect(b.zug(zug(0), 'gut', 1.5)).toBeNull();
    expect(b.zug(zug(0), 'gut', 2)).toBe('gut');
  });

  it('meldet einen Fehler sofort und den des Servers nicht ein zweites Mal', () => {
    const b = buch();
    expect(b.zug(zug(0), 'falsch', 1)).toBe('fehler');
    expect(raus).toHaveLength(1);
    expect(b.gesperrt(1 + WEG.sperre)).toBe(true);
    expect(b.sicht(sicht(1, 0, 0.75), 1.1)).toBeNull();
    expect(b.gesperrt(1 + WEG.sperre + 0.1)).toBe(false);
  });

  it('zeigt einen Fehler, den nur der Server gesehen hat, und einen Punkt, den er schenkt', () => {
    const b = buch();
    expect(b.sicht(sicht(0, 0, 0.8), 1)).toBe('fehler');
    expect(b.gesperrt(1.5)).toBe(true);
    const c = buch();
    c.zug(zug(0), 'falsch', 1);
    expect(c.sicht(sicht(1, 1), 1.1)).toBe('gut');
    expect(c.gesperrt(1.2)).toBe(false);
  });

  it('zählt dieselbe Runde nicht zweimal, wenn das Spiel sein Ziel selbst nennt', () => {
    const b = buch();
    expect(b.zug(zug(0), 'gut', 1, 1)).toBe('gut');
    b.sicht(sicht(1, 1), 1.1);
    expect(b.zug(zug(0), 'gut', 2, 1)).toBeNull();
    expect(b.punkte).toBe(1);
    // Er geht trotzdem hinaus: Für den Server ist er Bewegung.
    expect(raus).toHaveLength(2);
  });

  it('vergisst einen Zug, der in der Leitung verloren ging', () => {
    const b = buch();
    b.zug(zug(0), 'gut', 1);
    b.sicht(sicht(0, 0), 2);
    expect(b.punkte).toBe(1);
    b.sicht(sicht(0, 0), 2.6);
    expect(b.punkte).toBe(0);
  });
});

it('jedes Spiel hat einen Mindestabstand aus den Regeln und einen Fortschritt', () => {
  expect(SPIELE.map((s) => Zugbuch.abstandFuer(s))).toEqual(SPIELE.map((s) => SPIEL[s].abstand));
  expect(fortschritt({ art: 'suppe', runden: 3.999, anzahl: 6, hast: 0 })).toEqual({ stand: 3, anzahl: 6 });
  expect(fortschritt({ art: 'suppe', runden: 6, anzahl: 6, hast: 0 })).toEqual({ stand: 6, anzahl: 6 });
});

/** Der Server geht hier der Uhr des Geräts um so viel vor. */
const VOR = 100;
const zufall = (): (() => number) => { let n = 3; return () => (n = (n * 16807) % 2147483647) / 2147483647; };

describe('Vorausbuch', () => {
  const offen = <A extends OffeneAufgabe>(art: A['art'], jetzt = 0): { b: Vorausbuch; dort: A; melde: (um: number, nr: number, sperre?: number) => ReturnType<Vorausbuch['sicht']> } => {
    const uhr = new Spieluhr(), b = new Vorausbuch((nr, z) => raus.push([nr, z]), art, uhr, jetzt), dort = neueAufgabe(art, zufall(), VOR + jetzt) as unknown as A;
    const melde = (um: number, nr: number, sperre = 0): ReturnType<Vorausbuch['sicht']> => { uhr.melde(VOR + um, um); return b.sicht({ seit: 0, nr, sperre, fertig: false, aufgabe: structuredClone(dort) as unknown as SpielSicht }, um, VOR + um); };
    melde(jetzt, 0);
    return { b, dort, melde };
  };
  const richtig = (a: MuellAufgabe): SpielZug => ({ spiel: 'muell', seite: (a.stuecke[a.getan]!.sorte === 'glas') === a.glasLinks ? 'links' : 'rechts', um: 0 });
  const daneben = (a: MuellAufgabe): SpielZug => ({ spiel: 'muell', seite: (a.stuecke[a.getan]!.sorte === 'glas') === a.glasLinks ? 'rechts' : 'links', um: 0 });
  const am = (z: SpielZug, um: number): SpielZug => ({ ...z, um: VOR + um }) as SpielZug;

  it('zeigt einen guten Zug sofort, behält ihn, bis der Server ihn kennt, und lässt dessen Aufgabe unberührt', () => {
    const { b, dort, melde } = offen<MuellAufgabe>('muell'), vorher = JSON.stringify(dort), z = am(richtig(dort), 1);
    expect(b.zug(z, 1)).toBe('gut');
    expect(fortschritt(b.stand(1)!.aufgabe).stand).toBe(1);
    expect(JSON.stringify(dort)).toBe(vorher);
    // Eine Sicht von vor dem Zug nimmt ihn nicht zurück.
    expect(melde(1.1, 0)).toBeNull();
    expect(fortschritt(b.stand(1.1)!.aufgabe).stand).toBe(1);
    spielZug(dort, z, VOR + 1);
    expect(melde(1.3, raus.at(-1)![0])).toBeNull();
    expect(fortschritt(b.stand(1.3)!.aufgabe).stand).toBe(1);
    expect(b.unterwegs).toHaveLength(0);
  });

  it('nimmt mehrere Züge an, bevor der erste bestätigt ist, und schickt sie nur so dicht, wie das Spiel es erlaubt', () => {
    const { b } = offen<MuellAufgabe>('muell');
    for (const um of [1, 1.05, 1.1]) expect(b.zug(am(richtig(b.stand(um)!.aufgabe as MuellAufgabe), um), um)).toBe('gut');
    expect(fortschritt(b.stand(1.1)!.aufgabe).stand).toBe(3);
    expect(raus.map(([nr]) => nr)).toEqual([1, 2, 3]);

    raus = [];
    const zwei = offen<LampeAufgabe>('lampe');
    for (const nr of [0, 1]) expect(zwei.b.zug({ spiel: 'lampe', nr, ...zwei.dort.sicherungen[nr]! }, 1)).toBe('gut');
    expect(fortschritt(zwei.b.stand(1)!.aufgabe).stand).toBe(2);
    expect(raus).toHaveLength(1);
    zwei.b.schicke(1 + SPIEL.lampe.abstand);
    expect(raus).toHaveLength(1);
    zwei.b.schicke(1 + SPIEL.lampe.abstand + 0.1);
    expect(raus.map(([nr]) => nr)).toEqual([1, 2]);
  });

  it('meldet einen Fehler sofort und den des Servers dazu nicht noch einmal', () => {
    const { b, dort, melde } = offen<MuellAufgabe>('muell');
    expect(b.zug(am(daneben(dort), 1), 1)).toBe('falsch');
    expect(b.gesperrt(1.1)).toBe(true);
    expect(b.zug(am(richtig(dort), 1.1), 1.1)).toBe('nichts');
    expect(melde(1.3, 1, WEG.sperre - 0.05)).toBeNull();
    expect(b.schau(1.35)).toBeNull();
    expect(b.gesperrt(1 + WEG.sperre + 0.01)).toBe(false);
  });

  it('hält einen falschen Zug gleich nach der Sperre nur bis zu deren Ende zurück, nicht für seine eigene', () => {
    const { b, dort } = offen<MuellAufgabe>('muell'), gleich = 1 + WEG.sperre + 0.01;
    b.zug(am(daneben(dort), 1), 1);
    expect(b.zug(am(daneben(dort), gleich), gleich)).toBe('falsch');
    expect(raus).toHaveLength(1);
    b.schicke(gleich + 0.1);
    expect(raus.map(([nr]) => nr)).toEqual([1, 2]);
  });

  it('zeigt einen Fehler, den nur der Server gesehen hat, und hebt einen auf, den er nicht gesehen hat', () => {
    const { melde } = offen<MuellAufgabe>('muell');
    expect(melde(1, 0, WEG.sperre)).toBe('fehler');
    expect(melde(1.05, 0, WEG.sperre - 0.05)).toBeNull();
    const zwei = offen<MuellAufgabe>('muell');
    zwei.b.zug(am(daneben(zwei.dort), 1), 1);
    zwei.melde(1.2, raus.at(-1)![0]);
    expect(zwei.b.gesperrt(1.21)).toBe(false);
  });

  it('sieht einen Teller fallen, bevor der Server es meldet, und zählt ihn einmal', () => {
    const { b, dort, melde } = offen<TellerAufgabe>('teller');
    // Vorweg geht nur das Lot hinaus. Es ist ein Zug für ein anderes Spiel und bewirkt nichts.
    expect(raus).toEqual([[1, { spiel: 'suppe', winkel: 0 }]]);
    const faellt = Math.min(...dort.faellt), regungen: number[] = [];
    for (let t = 0; t < faellt + 1; t += 0.05) {
      if (spielSchritt(dort, VOR + t - KNACKEN.leitung) === 'falsch') expect(melde(t, 1, WEG.sperre)).toBeNull();
      if (b.schau(t) === 'fehler') regungen.push(t);
    }
    expect(regungen).toHaveLength(1);
    expect(regungen[0]! - faellt).toBeLessThan(0.06);
    expect(vonAllein(dort)).toBe(1);
  });

  it('die Uhr holt den Weg der Leitung sachte auf und läuft nie rückwärts', () => {
    const uhr = new Spieluhr();
    uhr.melde(VOR, 0);
    uhr.angekommen(VOR, VOR + 0.3);
    let davor = uhr.zeit(0);
    for (let t = 0.02; t < 3; t += 0.02) {
      const jetzt = uhr.zeit(t);
      expect(jetzt - davor).toBeGreaterThan(0);
      expect(jetzt - davor).toBeLessThan(0.025);
      davor = jetzt;
    }
    expect(davor - uhr.roh(2.98)).toBeCloseTo(0.2, 1);
    expect(davor).toBeLessThan(uhr.dort(2.98));
  });

  it('gilt genau für die Spiele, deren ganze Aufgabe schon da ist', () => {
    expect(SPIELE.filter(istOffen)).toEqual(['rohr', 'muell', 'katze', 'teller', 'buecher', 'lampe', 'schalter', 'fernseher', 'motor', 'wanne', 'heizung', 'planet']);
  });
});
