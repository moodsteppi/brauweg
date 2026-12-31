// @vitest-environment node
/*
 * Zeitmessung des Stadtplans — in eigener Datei, damit die CI sie ALLEIN
 * laufen lassen kann (23.12.2026). `npm run test:ci` testet Server und Client
 * gleichzeitig auf vier Kernen; mittendrin brauchte der schnellste von fuenf
 * Laeufen 66,6 ms (CI-Lauf 51399720350), in der alten Strecke ohne Nachbarn
 * 18 bis 27 ms. Gemessen wurde also die Last, nicht der Stadtplan.
 *
 * `werkzeug/tests-parallel.mjs` (Liste ALLEIN) laesst die Datei deshalb im
 * grossen Client-Lauf aus und startet sie einzeln, wenn alle anderen Pakete
 * fertig sind. Wer sie umbenennt oder verschiebt, zieht den Pfad dort mit —
 * sonst bricht `test:ci` ab. `npm test` fuehrt sie wie jede andere Datei aus.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { laden, sichtFuer } from './kern';
import { BELAG, stadtplan } from './stadtbild';

describe('Stadtbild', () => {
  it('rechnet den Beispielstand schnell genug für jede Gebäudeänderung', () => {
    const text = readFileSync(fileURLToPath(new URL('../../../public/brosiedler/demo/stand.json', import.meta.url)), 'utf8');
    const stand = laden((JSON.parse(text) as { text: string }).text);
    const s = sichtFuer(stand, 0);
    const karte = { breite: s.karte.breite, hoehe: s.karte.hoehe, boden: s.karte.boden, strasse: s.karte.strasse, baum: s.karte.baum, insel: s.karte.insel };
    stadtplan(karte, s.gebaeude);
    /*
     * Gewertet wird der SCHNELLSTE von fuenf Laeufen, nicht der Schnitt
     * (23.12.2026). Im Schnitt steckte jede Millisekunde, in der das
     * Betriebssystem einem anderen Prozess den Kern gab: Auf einem
     * ausgelasteten Mac kamen 108 ms heraus, in der CI sind es 30 ms. Wird der
     * Stadtplan selbst langsamer, ist es jeder Lauf, auch der schnellste — die
     * Grenze von 60 ms faengt das weiter. Gegen DAUERNDE Last hilft das
     * Minimum nicht, dafuer laeuft die Datei in der CI allein (siehe Kopf). Die Prozess-Rechenzeit
     * (process.cpuUsage) taugt dafuer nicht: Sie zaehlt die GC-Threads mit und
     * lag unter Last bei 122 ms, waehrend die Wanduhr 42 ms zeigte.
     */
    const runden = 5;
    const zeiten: number[] = [];
    let p = stadtplan(karte, s.gebaeude);
    for (let r = 0; r < runden; r++) {
      const t0 = performance.now();
      p = stadtplan(karte, s.gebaeude);
      zeiten.push(performance.now() - t0);
    }
    const ms = Math.min(...zeiten);
    const schnitt = zeiten.reduce((a, b) => a + b, 0) / runden;
    const zahl = (b: number) => p.belag.reduce((a, v) => a + (v === b ? 1 : 0), 0);
    console.log(
      `Stadtplan Beispielstand: ${ms.toFixed(1)} ms (Schnitt ${schnitt.toFixed(1)} ms), ${p.staedte} Städte, Platz ${zahl(BELAG.platz)}, Hof ${zahl(BELAG.hof)}, Garten ${zahl(BELAG.garten)}, Acker ${zahl(BELAG.acker)}, ` +
        `${p.deko.mauern.length} Mauerstücke, ${p.deko.tuerme.length} Türme, ${p.deko.tore.length} Tore, ${p.deko.stege.length} Stege, ${p.deko.dinge.length} Dinge, ${p.drehung.size} gedrehte Häuser`,
    );
    expect(p.staedte).toBeGreaterThan(0);
    expect(ms).toBeLessThan(60);
  });
});
