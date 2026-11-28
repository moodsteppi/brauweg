import { describe, expect, it } from 'vitest';

import { kopiereWerte, simuliere, WAREN, WERTE, type Minutenwert } from './wirtschaft';

/**
 * Die Wirtschafts-Probe soll zeigen, ob sich das Hochentwickeln gut anfühlt.
 * Diese Prüfungen halten die Zielkorridore aus dem Auftrag fest, damit eine
 * gedrehte Zahl in `WERTE` nicht unbemerkt das Gefühl kippt: erster Aufstieg
 * nach 5–8 Minuten, 150–300 Bewohner nach einer Stunde, einmal eine enge
 * Kasse, aber nie ein Minus.
 */

/** Alle Zahlen eines Messpunkts, auch die verschachtelten, für die NaN-Prüfung. */
function zahlenVon(wert: Minutenwert): number[] {
  return [
    wert.minute,
    wert.bauern,
    wert.buerger,
    wert.bewohner,
    wert.huetten,
    wert.fachwerkhaeuser,
    wert.taler,
    wert.bilanz,
    wert.zufriedenheit,
    wert.betriebe,
    ...Object.values(wert.lager),
    ...Object.values(wert.betriebeJeArt),
  ];
}

describe('Wirtschafts-Probe', () => {
  const stunde = simuliere(60);

  it('rechnet deterministisch: zwei Läufe sind gleich', () => {
    expect(simuliere(60)).toEqual(stunde);
  });

  it('liefert einen Messpunkt je Minute, Minute 0 eingeschlossen', () => {
    expect(stunde.reihe).toHaveLength(61);
    expect(stunde.reihe.map((r) => r.minute)).toEqual(Array.from({ length: 61 }, (_, i) => i));
  });

  it('lässt WERTE unangetastet', () => {
    // Die Probe reicht ihre bearbeitete Tabelle herein; würde die Rechnung
    // daran schreiben, änderte jeder Lauf den nächsten.
    const vorher = JSON.stringify(WERTE);
    simuliere(30);
    expect(JSON.stringify(WERTE)).toBe(vorher);
  });

  it('bringt den ersten Aufstieg nach 5 bis 8 Minuten', () => {
    const { ersterAufstieg } = stunde.kennzahlen;
    expect(ersterAufstieg).not.toBeNull();
    expect(ersterAufstieg!).toBeGreaterThanOrEqual(5);
    expect(ersterAufstieg!).toBeLessThanOrEqual(8);
    const ereignis = stunde.ereignisse.find((e) => e.text.startsWith('erstes Fachwerkhaus'));
    expect(ereignis?.minute).toBe(Math.floor(ersterAufstieg!));
  });

  it('hat nach 60 Minuten 150 bis 300 Bewohner', () => {
    const ende = stunde.reihe[60];
    expect(ende.bewohner).toBeGreaterThanOrEqual(150);
    expect(ende.bewohner).toBeLessThanOrEqual(300);
    expect(ende.buerger).toBeGreaterThan(ende.bauern);
    expect(stunde.kennzahlen.bewohnerEnde).toBe(ende.bewohner);
  });

  it('wird einmal eng, aber nie negativ', () => {
    const { tiefsterTaler, tiefsterTalerMinute } = stunde.kennzahlen;
    expect(tiefsterTaler).toBeGreaterThanOrEqual(0);
    expect(tiefsterTaler).toBeLessThan(WERTE.talerKnapp);
    // Die Enge kommt mit den Bürger-Ketten, nicht schon beim ersten Bauen.
    expect(tiefsterTalerMinute).toBeGreaterThan(5);
    for (const r of stunde.reihe) expect(r.taler).toBeGreaterThanOrEqual(0);
    const eng = stunde.ereignisse.filter((e) => e.text.startsWith('Kasse wird eng'));
    expect(eng).toHaveLength(1);
    expect(stunde.reihe[60].taler).toBeGreaterThan(WERTE.talerKnapp * 3);
  });

  it('kennt kein NaN und kein negatives Lager', () => {
    for (const lauf of [stunde, simuliere(120)]) {
      for (const r of lauf.reihe) {
        for (const zahl of zahlenVon(r)) expect(Number.isFinite(zahl)).toBe(true);
        for (const ware of WAREN) expect(r.lager[ware]).toBeGreaterThanOrEqual(0);
      }
    }
  });

  it('übersteht unsinnige Eingaben aus der Tabelle', () => {
    // Die Probe lässt jede Zahl ändern; eine 0 als Takt oder Bot-Takt darf
    // weder durch null teilen noch die Schleife hängen lassen.
    const werte = kopiereWerte();
    werte.betriebe.fischerhuette.takte = 0;
    werte.betriebe.muehle.takte = -5;
    werte.bot.takt = 0;
    werte.lagerMax = 0;
    werte.stufen.buerger.verbrauch.brot = 50;
    werte.zufriedenheit.steuerGrund = 3;
    const lauf = simuliere(20, werte);
    expect(lauf.reihe).toHaveLength(21);
    for (const r of lauf.reihe) {
      for (const zahl of zahlenVon(r)) expect(Number.isFinite(zahl)).toBe(true);
      for (const ware of WAREN) expect(r.lager[ware]).toBeGreaterThanOrEqual(0);
    }
    expect(simuliere(-3).reihe).toHaveLength(1);
  });
});
