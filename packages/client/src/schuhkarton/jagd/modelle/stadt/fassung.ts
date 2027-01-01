/**
 * Die leere Fassung im Raumschiff: Hier saß der leuchtende Stein, bis er beim Absturz herausfiel. Die Käfer haben ihn nach Tropfstadt geschleppt (markt.ts), und die
 * Krallen dort sehen genauso aus. Null ist die Mitte an der Wand, +z zeigt in den Raum.
 */
import { lage, type Bastler } from '../../../modelle/stil-haus';
import { kreis } from '../formen';
import { papp, R, STAHL, STEINLICHT } from './bau';

export function leereFassung(k: Bastler): void {
  k.stueck(() => {
    k.blatt(kreis(0.5, 14), papp('#5f5873', 1.4)); k.blatt(kreis(0.36, 12), { farbe: '#231f2e', linie: 1.1 }, [], 0.012);
    // Vier Krallen greifen ins Leere, eine ist verbogen.
    for (let i = 0; i < 4; i++) { const w = i * R + 0.4, c = Math.cos(w), s = Math.sin(w), krumm = i === 1 ? 0.26 : 0; k.schlauch([[c * 0.42, s * 0.42, 0], [c * 0.46, s * 0.46, 0.2], [c * (0.32 + krumm), s * (0.32 + krumm), 0.38]], (t) => 0.05 - t * 0.025, 5, STAHL); }
    k.schlauch([[-0.12, -0.2, 0.02], [-0.2, -0.42, 0.16], [-0.12, -0.72, 0.1], [-0.22, -0.92, 0.14]], 0.03, 5, papp('#d9583f', 0.8)); k.schlauch([[0.14, -0.2, 0.02], [0.2, -0.46, 0.12], [0.3, -0.66, 0.18]], 0.026, 5, papp('#eab04a', 0.8));
  });
  // An den Rändern klebt noch ein Rest von seinem Licht.
  for (let i = 0; i < 5; i++) { const w = i * 1.3 + 0.2; k.bei(lage(Math.cos(w) * 0.3, Math.sin(w) * 0.3, 0.03, 0, 0, w), () => k.blatt([[-0.035, -0.02], [0.035, -0.01], [0, 0.05]], { farbe: STEINLICHT, licht: [0.3, 0.8] })); }
}
