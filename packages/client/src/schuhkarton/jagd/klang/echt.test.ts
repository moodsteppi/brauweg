/** Die Tonspur und was daraus klingt. Gemessen hat die Stücke das Bauwerkzeug an der fertigen mp3; hier wird geprüft, dass sie taugen und dass keins vergessen ist. */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { dbFaktor, gleichzeitig, laenge, zufallAus, type Rezept } from '../../klang/schicht';
import { AUFNAHMEN, TONSPUR, type Aufnahme } from './aufnahmen';
import { ECHT_DB, KLANG_DB, ZIEL } from './aussteuerung';
import { ECHTE, echtesRezept, greifer, herkunft } from './echt';
import { FILMNAMEN } from './filmklaenge';
import { ANLAUF_S, KLAENGE, KLANGNAMEN, type Klangname } from './rezepte';
import { versatzVon } from './spur';

/** Hier trägt der Bass den Klang. Am Handy fehlt er, deshalb liegen Obertöne darüber; mehr als das darf trotzdem nicht verloren gehen. */
const TIEF: Partial<Record<Aufnahme, number>> = {
  alien_schritt: 10, alien_schritt_selbst: 8, alien_da: 8, einschlag: 9.5, echo_unten: 9, laerm: 9, aufprall: 9, schritt_erde: 9, schritt_stein: 8, schiff_startet: 8, tor_reisst: 8, waffe_schuss: 9,
};

const STUECKE = Object.entries(AUFNAHMEN) as [Aufnahme, (typeof AUFNAHMEN)[Aufnahme]][];
const baue = (n: Klangname, saat: number): Rezept => { const r = zufallAus(saat); return echtesRezept(n)!(r, greifer(r)); };

describe('Tonspur', () => {
  it('liegt so da, wie die Tafel sagt, und bleibt unter 1,3 MB', () => {
    const datei = readFileSync(resolve(import.meta.dirname, '../../../../public', TONSPUR.pfad.split('?')[0]!.replace(/^\//, '')));
    expect(datei.length).toBe(TONSPUR.bytes);
    expect(datei.length).toBeLessThan(1_300_000);
  });
  it('jedes Stück setzt binnen 15 ms ein, liegt in der Datei und überlappt kein anderes', () => {
    for (const [name, alle] of STUECKE) for (const [ab, dauer, einsatz] of alle) {
      expect(einsatz, name).toBeLessThan(15);
      expect(ab + dauer, name).toBeLessThanOrEqual(TONSPUR.dauer);
    }
    const reihe = STUECKE.flatMap(([, alle]) => alle.map(([ab, dauer]) => [ab, ab + dauer] as const)).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < reihe.length; i += 1) expect(reihe[i]![0]).toBeGreaterThanOrEqual(reihe[i - 1]![1]);
  });
  it('die Fassungen eines Klangs sind gleich laut, und am Handy bleibt genug übrig', () => {
    for (const [name, alle] of STUECKE) {
      const laut = alle.map((f) => f[3]);
      expect(Math.max(...laut) - Math.min(...laut), name).toBeLessThan(2);
      for (const f of alle) expect(Math.abs(f[5]), name).toBeLessThan(TIEF[name] ?? 6);
    }
  });
  it('was oft klingt, gibt es in mehreren Fassungen', () => {
    for (const [name, alle] of STUECKE) if (name.startsWith('schritt_')) expect(alle.length, name).toBeGreaterThanOrEqual(4);
  });
  it('der Knacks am Anfang verrät, wie viel Stille der Decoder voranstellt; ohne ihn ist es nicht unsere Datei', () => {
    const mit = (s: number): Float32Array => { const x = new Float32Array(32000); if (s >= 0) x[Math.round(s * 32000)] = 0.9; return x; };
    expect(versatzVon(mit(TONSPUR.marke), 32000)).toBeCloseTo(0, 4);
    expect(versatzVon(mit(TONSPUR.marke + 0.026), 32000)).toBeCloseTo(0.026, 4);
    expect(versatzVon(mit(-1), 32000)).toBeNull();
  });
});

describe('Echte Rezepte', () => {
  it('nie zweimal hintereinander dieselbe Fassung, und alle kommen dran', () => {
    const nimm = greifer(zufallAus(3)), folge = Array.from({ length: 200 }, () => nimm('schritt_holz').stueck![0]);
    for (let i = 1; i < folge.length; i += 1) expect(folge[i]).not.toBe(folge[i - 1]);
    expect(new Set(folge).size).toBe(AUFNAHMEN.schritt_holz.length);
  });
  it.each(ECHTE)('%s: höchstens vier Stimmen, nichts Leeres, nichts länger als vier Sekunden', (n) => {
    for (const saat of [1, 2, 3, 4, 5]) {
      const r = baue(n, saat);
      expect(r.some((s) => s.quelle === 'aufnahme')).toBe(true);
      expect(gleichzeitig(r.map((s) => ({ von: s.ab, bis: s.ab + s.dauer })))).toBeLessThanOrEqual(4);
      expect(laenge(r)).toBeLessThanOrEqual(4.2);
      for (const s of r) { expect(s.dauer).toBeGreaterThan(0.03); if (s.quelle === 'aufnahme') expect(s.stueck).toBeDefined(); }
    }
  });
  it('jede Aufnahme in der Tonspur wird gebraucht', () => {
    const da = new Set(ECHTE.flatMap((n) => [1, 2, 3].flatMap((saat) => baue(n, saat).flatMap((s) => (s.stueck ? [s.stueck[0]] : [])))));
    expect(STUECKE.filter(([, alle]) => !alle.some(([ab]) => da.has(ab))).map(([n]) => n)).toEqual([]);
  });
  it('die Warnung vor der Hand bleibt gerechnet; Schritte und Filmklänge sind echt', () => {
    expect(herkunft('griff_anlauf')).toBe('gerechnet');
    for (const n of KLANGNAMEN.filter((x) => x.startsWith('schritt_'))) expect(herkunft(n), n).toBe('aufnahme');
    for (const n of FILMNAMEN) expect(herkunft(n), n).not.toBe('gerechnet');
  });
  it('auch mit Aufnahmen steigt nichts so lang wie der Anlauf der Hand', () => {
    for (const n of ECHTE) for (const s of baue(n, 1)) if (s.hoehe && s.dauer >= ANLAUF_S * 0.75) expect(s.hoehe.at(-1)![1] / s.hoehe[0]![1], n).toBeLessThan(1.7);
  });
  it('die Aussteuerung passt noch zur Datei: Einzelne Aufnahmen treffen ihr Ziel', () => {
    for (const n of ECHTE) {
      expect(ECHT_DB[n], n).toBeDefined();
      if (herkunft(n) !== 'aufnahme' || baue(n, 1).length > 1 || !(n in AUFNAHMEN)) continue;
      const alle = AUFNAHMEN[n as Aufnahme], laut = alle.reduce((s, f) => s + f[3], 0) / alle.length + 20 * Math.log10(dbFaktor(ECHT_DB[n]!));
      // Ohne den Ausgang des Spiels gerechnet, deshalb mit Luft. Wer die Tonspur neu baut, misst mit `aussteuern()` nach.
      expect(Math.abs(laut - ZIEL[KLAENGE[n].stufe]), `${n}: ${laut.toFixed(1)}`).toBeLessThan(3.5);
    }
  });
  it('jeder Klang hat auch ohne Tonspur ein Rezept und eine Lautheit', () => {
    for (const n of KLANGNAMEN) { expect(KLAENGE[n].baue(zufallAus(1)).every((s) => s.quelle !== 'aufnahme'), n).toBe(true); expect(KLANG_DB[n], n).toBeDefined(); }
  });
});
