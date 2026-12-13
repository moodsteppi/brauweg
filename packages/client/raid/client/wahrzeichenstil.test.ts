// Übernommen aus der Werkstatt (entwuerfe/pc-spiel/spiel/src/client/wahrzeichenstil.test.ts) per werkzeug/nach_broweg.py – dort ändern, nicht hier.
// 13.12.: wahrzeichenStil() zerlegt den Shader an Zeilen „    if (art == …“ / „    } else if (art == …“. Eine solche Zeile im
// Vorlauf (vor dem ersten echten Zweig) verschluckte den Rest des Vorlaufs – alle Wahrzeichen der Gruppe waren unsichtbar.
import { describe, it, expect } from 'vitest';
import { wahrzeichenStil, WAHRZEICHEN_GRUPPEN, WAHRZEICHEN_STIL } from './wahrzeichenstil.ts';

describe('Wahrzeichen-Shader in Gruppen', () => {
  it('jede Gruppe behält den ganzen Vorlauf und öffnet so viele Klammern, wie sie schließt', () => {
    const vorlauf = WAHRZEICHEN_STIL.slice(0, WAHRZEICHEN_STIL.indexOf('    if (art == 16.0) {'));
    expect(vorlauf.length).toBeGreaterThan(200);
    for (let g = 1; g <= WAHRZEICHEN_GRUPPEN; g++) {
      const text = wahrzeichenStil(g);
      expect(text.startsWith(vorlauf)).toBe(true);
      expect(text.split('{').length).toBe(text.split('}').length);
    }
  });
  it('kein Zeilenkommentar verschluckt Code (13.12.: Kommentar mitten in der Zeile ließ den Bahnhof verschwinden)', () => {
    for (const z of WAHRZEICHEN_STIL.split('\n')) {
      const i = z.indexOf('//');
      if (i < 0) continue;
      const code = z.slice(0, i), rest = z.slice(i);
      const offen = code.split('{').length - code.split('}').length;
      // offene Klammer vor dem Kommentar, deren Schluss (oder weitere Anweisungen mit „=“ und „;“) im Kommentar stehen
      expect(offen > 0 && /}\s*$/.test(rest) && /=.*;/.test(rest) ? z : '').toBe('');
    }
  });
});
