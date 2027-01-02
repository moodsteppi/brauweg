/** Silber aus Papier: helles, kühles Blech mit einem Glanzstreif. Für den Rahmen vom Aquarium; wer im Terrarienraum sonst etwas Silbernes baut, nimmt es von hier, damit alles zusammenpasst. */
import { lage, type Anstrich, type Bastler } from '../../../modelle/stil-haus';

export const SILBER = '#d6e0ea', SILBERHELL = '#f3f8fd', SILBERTIEF = '#8fa0b5';
export const silber = (linie = 1.4, farbe: string = SILBER): Anstrich => ({ farbe, muster: 'papier', linie, licht: [0.24, 0.2] });
/** Ein Kasten wie `quader`, mit Glanz auf den Seiten nach Norden und Süden: je ein breiter und ein schmaler Streif, längs der längeren Kante. */
export function silberkasten(k: Bastler, b: number, h: number, t: number, linie = 1.4, glanz = true): void {
  k.quader(b, h, t, silber(linie));
  if (!glanz) return;
  const steht = h > b, g = Math.min(steht ? b : h, 0.4);
  for (const s of [1, -1]) k.bei(lage(0, 0, s * (t / 2), s > 0 ? 0 : Math.PI), () => {
    for (const [ab, breit] of [[0.2, 0.16], [0.44, 0.06]] as const) k.blatt(steht ? [[-b / 2 + ab * g, 0.03], [-b / 2 + (ab + breit) * g, 0.03], [-b / 2 + (ab + breit) * g, h - 0.03], [-b / 2 + ab * g, h - 0.03]] : [[-b / 2 + 0.03, h - (ab + breit) * g], [b / 2 - 0.03, h - (ab + breit) * g], [b / 2 - 0.03, h - ab * g], [-b / 2 + 0.03, h - ab * g]], { farbe: SILBERHELL, licht: [0.3, 0.3] }, [], 0.012);
  });
}
