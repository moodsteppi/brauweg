import { describe, expect, it } from 'vitest';

import { ALLE, backeKarte, BREIT, HOCH, JE_PUNKT, liste, trefferAuf, trefferbilder } from './treffer';
import { INKURSION_PUNKTE } from './inkursion-shader';
import { FLUEGE } from './verlauf';
import { widerschein } from './fenster';

describe('die Treffer in der Karte', () => {
  it('kennt jeden Treffer genau einmal, mit Ort, Zeit und Stärke', () => {
    expect(ALLE).toHaveLength(FLUEGE.filter((f) => f.art === 'treffer').length);
    expect(ALLE.length).toBeLessThan(255);
    const werte = liste();
    ALLE.forEach((f, i) => {
      expect(werte[4 * i + 3]).toBeCloseTo(f.ende, 5);
      expect(werte[4 * (ALLE.length + i)]).toBeCloseTo(f.staerke, 5);
    });
  });
  it('führt an jedem Trefferort diesen Treffer unter den nächsten, und nur solche derselben Erde', () => {
    for (const erde of [0, 1] as const) {
      const karte = backeKarte(erde), auf = new Set(trefferAuf(erde));
      for (const f of auf) {
        const x = Math.floor((Math.atan2(f.ziel[2], f.ziel[0]) / (2 * Math.PI) + 0.5) * BREIT) % BREIT, y = Math.floor((Math.asin(f.ziel[1]) / Math.PI + 0.5) * HOCH);
        const wer = [...karte.slice(JE_PUNKT * (y * BREIT + x), JE_PUNKT * (y * BREIT + x) + JE_PUNKT)].filter(Boolean).map((n) => ALLE[n - 1]!);
        expect(wer.every((w) => auf.has(w))).toBe(true);
        // Liegen mehr Treffer als Plätze übereinander, genügt einer, der praktisch an derselben Stelle sitzt.
        expect(wer.some((w) => w === f || w.ziel[0] * f.ziel[0] + w.ziel[1] * f.ziel[1] + w.ziel[2] * f.ziel[2] > 0.999), `${f.nr}`).toBe(true);
      }
    }
  });
  it('liest die Karte in beiden Güten in der Breite, in der sie gebacken ist (sonst stehen auf dem Handy keine Krater)', () => {
    const { karte0, karte1 } = trefferbilder();
    for (const k of [karte0, karte1]) expect(k.image).toMatchObject({ width: (BREIT * JE_PUNKT) / 4, height: HOCH });
    expect(INKURSION_PUNKTE).toContain(`karte(q) * vec2(${BREIT}.0, ${HOCH}.0)`);
    expect(INKURSION_PUNKTE).toContain(`ecke.x *= ${JE_PUNKT / 4};`);
  });
  it('wirft nur beim Portal, beim Stoß, beim Kern und beim letzten Ring Licht in den Raum', () => {
    for (const u of [0, 0.3, 0.5, 0.62, 0.92]) expect(widerschein(u), `${u}`).toBeLessThan(0.02);
    for (const u of [0.1, 0.65, 0.775, 0.948]) expect(widerschein(u), `${u}`).toBeGreaterThan(0.3);
  });
});
