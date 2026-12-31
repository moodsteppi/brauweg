/** Das Riesenbett von oben: Rahmen, Matratze, Decke und Kissen. Eigene Datei, weil riesenmoebel.ts sie braucht und das Labyrinth darunter (bett.ts) wiederum riesenmoebel.ts. */
import type { Moebel } from '@brauweg/schuhkarton-kern/jagd/arena';

import { amBoden, FARBE, lage, type Anstrich, type Bastler, type P2 } from '../../modelle/stil-haus';
import { gepolstert, HOLZ, kasten, rundeck } from './formen';

/** Matratze, Bettdecke und Kissen, oben auf dem Rahmen. Wo man vorn rechts darunterkommt, liegt die Decke zurückgeschlagen und zeigt ihr Futter. */
export function bettoberteil(k: Bastler, { b, t, y: h }: Moebel): void {
  const holz: Anstrich = { ...HOLZ, farbe: '#b5794a', gross: 3, linie: 1.4 }, decke: Anstrich = { farbe: '#e3b558', muster: 'flausch', gross: 1.6, linie: 1.4 }, flicken = ['#c2604f', '#f3ead6', '#7fa7b4', '#c2604f', '#7fa7b4', '#f3ead6'];
  // Außen herum liegt der Saum (bett.ts), ein Stück dahinter die Decke und dahinter der Rahmen. Bündig miteinander flackerten sie.
  k.quader(b - 0.1, 0.24, t - 0.1, holz);
  k.bei(lage(0, 0.24, 0), () => k.quader(b - 0.14, h - 0.3, t - 0.14, { farbe: FARBE.creme, muster: 'papier', linie: 1 }));
  k.bei(lage(1.4, 0, 0), () => k.polster(rundeck(b - 2.86, t - 0.06, 0.4, 3), [[1.0, 0.22], [1.0, h - 0.1], [0.995, h - 0.03], [0.975, h]], decke));
  k.bei(amBoden(1.4, h + 0.012, 0), () => {
    const bx = (b - 2.8) * 0.88, tz = t * 0.88;
    for (let i = 0; i < 6; i++) {
      const x = -bx / 2 + ((i % 3) + 0.5) * (bx / 3), y = -tz / 2 + ((i % 2) + 0.5) * (tz / 2);
      k.blatt(kasten(bx / 3 - 0.5, tz / 2 - 0.6).map(([p, q]): P2 => [p + x, q + y]), { farbe: flicken[i]!, muster: i % 2 ? 'karo' : 'stoff', gross: i % 2 ? 1 : 4, linie: 1.2 });
      k.zug(kasten(bx / 3 - 0.8, tz / 2 - 0.9).map(([p, q]): P2 => [p + x, q + y]), FARBE.creme, 2.4, 0.006, true);
    }
  });
  k.bei(lage(-b / 2 + 1.6, 0, 0), () => gepolstert(k, rundeck(2.8, t - 2.4, 0.7), [[0.9, h - 0.3], [1, h - 0.16], [0.98, h - 0.04], [0.94, h + 0.02]], { farbe: '#f7f1e2', muster: 'flausch', linie: 1.4 }));
}
