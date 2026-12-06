import { describe, expect, it } from 'vitest';

import {
  SALVE_FENSTER_MS,
  SALVE_MAX,
  SALVE_PAUSE_MS,
  anlassNachPaar,
  darfWerfen,
} from './botmemes';

describe('Bot-Memes', () => {
  it('erlaubt hoechstens drei Wuerfe kurz hintereinander, dann Pause', () => {
    const wuerfe: number[] = [];
    let jetzt = 0;
    let geworfen = 0;
    // Zehn Anlaesse im Sekundentakt: Dauerfeuer, wie es frueher bei jedem
    // Paar passierte.
    for (let i = 0; i < 10; i += 1) {
      if (darfWerfen(wuerfe, jetzt)) {
        wuerfe.push(jetzt);
        geworfen += 1;
      }
      jetzt += 1000;
    }
    expect(geworfen).toBe(SALVE_MAX);
  });

  it('nach der Pause darf wieder geworfen werden', () => {
    const wuerfe = [0, 1000, 2000];
    expect(darfWerfen(wuerfe, 2000 + SALVE_PAUSE_MS - 1)).toBe(false);
    expect(darfWerfen(wuerfe, 2000 + SALVE_PAUSE_MS)).toBe(true);
  });

  it('weit auseinanderliegende Wuerfe sind keine Salve', () => {
    const wuerfe = [0, SALVE_FENSTER_MS, 2 * SALVE_FENSTER_MS];
    expect(darfWerfen(wuerfe, 2 * SALVE_FENSTER_MS + 100)).toBe(true);
  });

  it('ein einzelnes Paar ist kein Jubelgrund, eine Serie schon', () => {
    expect(anlassNachPaar(1, 0)).toBe('paar');
    expect(anlassNachPaar(2, 0)).toBe('serie');
    expect(anlassNachPaar(1, 3)).toBe('fuehrt');
  });
});
