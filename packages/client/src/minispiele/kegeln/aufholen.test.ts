import { describe, expect, it } from 'vitest';
import { ABRAEUMEN, ANLAUF, buehnenZeit, STAUNEN } from './abspiel';
import { faelltWeg, faelltWegAmEnde, holtAuf, VORSPUL_TEMPO } from './aufholen';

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
      // Auch im längsten Fall wird keiner ausgelassen.
      expect(faelltWeg(offen, 90_000 - zeit * 1000)).toBe(0);
      normal += dauer;
      zeit += holtAuf(offen) ? dauer / VORSPUL_TEMPO : dauer;
    }
    // Zugzeit 90 s (game-kegeln, zugzeitMs). Zehn Sekunden zum Werfen bleiben auch im längsten Fall.
    expect(normal).toBeGreaterThan(90);
    expect(zeit).toBeLessThan(80);
  });

  it('lässt nach langer Abwesenheit alles bis auf die letzten zwei Würfe weg', () => {
    expect(faelltWeg(30, 85_000)).toBe(28);
    // Sieben Mitspieler mit je drei Würfen im letzten Durchgang: auch das reicht in 80 Sekunden nicht.
    expect(faelltWeg(21, 80_000)).toBe(19);
  });

  it('zeigt gar keinen mehr, wenn selbst dafür die Zeit fehlt', () => {
    expect([30, 2, 1].map((offen) => faelltWeg(offen, 12_000))).toEqual([30, 2, 1]);
    expect(faelltWeg(1, 20_000)).toBe(0);
    expect(faelltWeg(0, 0)).toBe(0);
  });

  it('zeigt nach dem Ende den letzten Durchgang der anderen ganz, aber nicht mehr', () => {
    // Zu viert: drei Mitspieler mit je drei Würfen.
    expect([2, 9, 10, 30].map((offen) => faelltWegAmEnde(offen, 4))).toEqual([0, 0, 8, 28]);
    expect([21, 22].map((offen) => faelltWegAmEnde(offen, 8))).toEqual([0, 20]);
    expect([2, 3].map((offen) => faelltWegAmEnde(offen, 1))).toEqual([0, 1]);
  });
});
