import { describe, expect, it } from 'vitest';
import { ABRAEUMEN, ANLAUF, buehnenZeit, STAUNEN } from './abspiel';
import { holtAuf, VORSPUL_TEMPO } from './aufholen';

describe('Aufholen am Online-Tisch', () => {
  it('lässt den letzten Durchgang in normalem Tempo', () => {
    expect([1, 2, 3, 14].map(holtAuf)).toEqual([false, false, true, true]);
  });

  it('zeigt zu acht alle Würfe der anderen, bevor die eigene Zugzeit knapp wird', () => {
    // Der längste Wurf: die langsamste Kugel kommt nach 3,2 s an, danach liegen
    // die Kegel spätestens nach 3,6 s still (physik.ts, NACHLAUF_MAX).
    const plan = { start: ANLAUF, ankunft: 3.2 };
    const dauer = buehnenZeit(plan.ankunft + 3.6, plan) + STAUNEN + ABRAEUMEN;
    // Zuerst läuft der eigene zweite Wurf aus, dann kommen sieben Mitspieler mit je zwei Würfen.
    let normal = dauer;
    let zeit = dauer;
    for (let offen = 14; offen > 0; offen--) {
      normal += dauer;
      zeit += holtAuf(offen) ? dauer / VORSPUL_TEMPO : dauer;
    }
    // Zugzeit 90 s (game-kegeln, zugzeitMs). Zehn Sekunden zum Werfen bleiben auch im längsten Fall.
    expect(normal).toBeGreaterThan(90);
    expect(zeit).toBeLessThan(80);
  });
});
