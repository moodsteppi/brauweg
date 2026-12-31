import { describe, expect, it } from 'vitest';

import { fassStapel, hindernisStand } from './hindernisse';
import { type Kart, botEingabe, schritt, startKart } from './physik';
import { neuesRennen, rennenSchritt } from './rennen';
import { baueStrecke, lageAuf, ortAufWeg, wegAbstand } from './strecke';
import { BURGHOF_RING, STRECKEN } from './strecken';

const strecke = baueStrecke(BURGHOF_RING);
const DT = 1 / 60;

/** Ein Bot fährt eine Runde (oder bis `bis` Sekunden); zählt mit, was passiert. */
function botRunde(k: Kart, abkuerzung = false, bis = 120) {
  const start = k.weg;
  let t = 0;
  let rettungen = 0;
  let neben = 0;
  let gleiten = 0;
  let hoechst = -Infinity;
  while (k.weg - start < strecke.laenge && t < bis) {
    const vorher = k.rettung;
    schritt(k, botEingabe(k, strecke, 0, abkuerzung), strecke, DT, t);
    if (k.rettung > 0 && vorher <= 0) rettungen += 1;
    if (k.neben >= 0) neben += 1;
    if (k.gleiter) gleiten += 1;
    hoechst = Math.max(hoechst, k.y);
    t += DT;
  }
  return { t, rettungen, neben, gleiten, hoechst };
}

describe('Burghof-Ring (Strecke 2.0)', () => {
  it('ist rund 1.800 Einheiten lang (mit Kuhweide), und ein Bot braucht 58–78 s je Runde', () => {
    expect(strecke.laenge).toBeGreaterThan(1650);
    expect(strecke.laenge).toBeLessThan(1950);
    const k = startKart(strecke, 0);
    botRunde(k, false, 120);
    const r = botRunde(k);
    expect(r.t).toBeGreaterThan(58);
    expect(r.t).toBeLessThan(78);
  });

  it('die Wendel hinauf, über die Gleitrampe, am Schirm über den See — ohne Rettungsmöwe', () => {
    const k = startKart(strecke, 0);
    botRunde(k);
    const r = botRunde(k);
    expect(r.rettungen).toBe(0);
    expect(r.hoechst).toBeGreaterThan(18);
    // Gut zwei Sekunden am Schirm.
    expect(r.gleiten * DT).toBeGreaterThan(2);
  });

  it('wer am Schirm im Kreis lenkt, landet im See und wird zurückgetragen', () => {
    const k = startKart(strecke, 0);
    // Ans Ende des Wehrgangs, im Schritttempo.
    const sRampe = strecke.schanzen[0]!.s;
    const o = ortAufWeg(strecke, sRampe + 4, 0);
    Object.assign(k, { x: o.x, z: o.z, y: o.y, rich: Math.atan2(o.tz, o.tx), fahrt: Math.atan2(o.tz, o.tx), tempo: 6 });
    const l = lageAuf(strecke, o.x, o.z, -1, o.y);
    Object.assign(k, { index: l.index, sAlt: l.s, sicherS: l.s - 6, weg: l.s });
    let gerettet = false;
    for (let t = 0; t < 12 && !gerettet; t += DT) {
      schritt(k, { lenken: k.luft ? 1 : 0, drift: false }, strecke, DT, t);
      if (k.rettung > 0) gerettet = true;
    }
    expect(gerettet).toBe(true);
    for (let t = 0; t < 2.5; t += DT) schritt(k, { lenken: 0, drift: false }, strecke, DT, t);
    // Wieder auf dem Wehrgang, oben.
    expect(k.rettung).toBe(0);
    expect(k.y).toBeGreaterThan(16);
  });

  it('die Abkürzung durch die Scheune: Bots, die sie nehmen, sind auf ihr und nicht langsamer', () => {
    const a = startKart(strecke, 0);
    const b = startKart(strecke, 0);
    botRunde(a, false);
    botRunde(b, true);
    const ohne = botRunde(a, false);
    const mit = botRunde(b, true);
    expect(mit.neben * DT).toBeGreaterThan(3);
    expect(mit.t).toBeLessThan(ohne.t + 0.3);
    expect(mit.rettungen).toBe(0);
  });

  it('übereinander (Wendel-Anfang und -Ende) entscheidet die Höhe', () => {
    const unten = ortAufWeg(strecke, strecke.sPunkte[9]!, 0);
    const oben = ortAufWeg(strecke, strecke.sPunkte[21]!, 0);
    expect(Math.hypot(unten.x - oben.x, unten.z - oben.z)).toBeLessThan(1);
    expect(lageAuf(strecke, unten.x, unten.z, -1, unten.y).y).toBeCloseTo(unten.y, 0);
    expect(lageAuf(strecke, oben.x, oben.z, -1, oben.y).y).toBeCloseTo(oben.y, 0);
  });
});

describe('Hindernisse', () => {
  it('laufen nur nach der Uhr: dieselbe Zeit gibt denselben Stand', () => {
    for (const h of strecke.hindernisse) {
      expect(hindernisStand(h, strecke, 17.3)).toEqual(hindernisStand(h, strecke, 17.3));
    }
  });

  it('die zwei Fallgitter sind nie zugleich unten — eine Seite ist immer frei', () => {
    const gitter = strecke.hindernisse.filter((h) => h.plan.art === 'fallgitter');
    expect(gitter).toHaveLength(2);
    for (let t = 0; t < 20; t += 0.05) {
      const unten = gitter.filter((h) => hindernisStand(h, strecke, t).scharf).length;
      expect(unten).toBeLessThan(2);
    }
  });

  it('ein unten stehendes Fallgitter wirft zurück', () => {
    const r = neuesRennen(strecke);
    const gitter = strecke.hindernisse.find((h) => h.plan.art === 'fallgitter')!;
    // Einen Zeitpunkt suchen, zu dem es unten ist.
    let t = 0;
    while (!hindernisStand(gitter, strecke, t).scharf) t += 0.05;
    r.zeit = t;
    const ich = r.fahrer[r.ich]!;
    const st = hindernisStand(gitter, strecke, t);
    const o = ortAufWeg(strecke, st.s - 0.5, st.q);
    const l = lageAuf(strecke, o.x, o.z, -1, o.y);
    Object.assign(ich.kart, { x: o.x, z: o.z, y: o.y, index: l.index, sAlt: l.s, sicherS: l.s, rich: Math.atan2(o.tz, o.tx), fahrt: Math.atan2(o.tz, o.tx), tempo: 20 });
    rennenSchritt(r, { lenken: 0, drift: false }, false, DT);
    expect(ich.kart.tempo).toBeLessThan(0);
    expect(ich.ansage).toBe('Fallgitter!');
    expect(wegAbstand(strecke, ich.kart.sAlt, st.s)).toBeGreaterThan(0);
  });

  /*
   * Eigenes Zeitlimit, wie in items.test.ts: Der Test fährt ein volles Rennen mit vier Karts, das sind 3 bis 4 s reine
   * Rechenzeit. Auf einem vollen Rechner wurden daraus 6,6 s, und die 5 s, die vitest von sich aus setzt, machten ihn
   * rot, ohne dass am Kart etwas falsch war. Es steht hier und nicht nur in vitest.config.ts, damit der Test nicht
   * wieder kippt, wenn dort jemand die Grenze senkt. Hängenbleiben kann er nicht: Bei 260 s Rennzeit ist Schluss, und
   * wer dann nicht im Ziel ist, fällt an den Erwartungen durch, nicht am Zeitlimit.
   */
  it('ein ganzes Rennen: alle kommen ins Ziel, ohne dass jemand ewig festhängt', () => {
    const r = neuesRennen(strecke, 'Du', '#3d9a4a', true);
    for (let t = 0; t < 260 && r.fahrer.some((f) => f.kart.ziel === null); t += DT) rennenSchritt(r, { lenken: 0, drift: false }, false, DT);
    for (const f of r.fahrer) {
      expect(f.kart.ziel).not.toBeNull();
      expect(f.kart.ziel!).toBeLessThan(220);
    }
  }, 30_000);
});

describe('Kuhweide', () => {
  const kuehe = strecke.hindernisse.filter((h) => h.plan.art === 'kuh');

  it('jede Kuh steht mal mitten auf dem Weg und grast, und mal ist der Weg frei', () => {
    expect(kuehe.length).toBeGreaterThanOrEqual(3);
    for (const h of kuehe) {
      let grastAufWeg = false;
      let frei = false;
      for (let t = 0; t < h.plan.takt * 2; t += 0.1) {
        const st = hindernisStand(h, strecke, t);
        if (st.scharf && st.wert === 0) grastAufWeg = true;
        if (!st.scharf) frei = true;
      }
      expect(grastAufWeg).toBe(true);
      expect(frei).toBe(true);
    }
  });

  it('wer in eine Kuh fährt, dreht sich kurz — mit „Muh!"', () => {
    const r = neuesRennen(strecke);
    const kuh = kuehe[0]!;
    let t = 0;
    while (!(hindernisStand(kuh, strecke, t).scharf && hindernisStand(kuh, strecke, t).wert === 0)) t += 0.05;
    r.zeit = t;
    const ich = r.fahrer[r.ich]!;
    const st = hindernisStand(kuh, strecke, t);
    const o = ortAufWeg(strecke, st.s - 1, st.q);
    const l = lageAuf(strecke, o.x, o.z, -1, o.y);
    Object.assign(ich.kart, { x: o.x, z: o.z, y: o.y, boden: o.y, index: l.index, sAlt: l.s, sicherS: l.s, weg: l.s, rich: Math.atan2(o.tz, o.tx), fahrt: Math.atan2(o.tz, o.tx), tempo: 18 });
    rennenSchritt(r, { lenken: 0, drift: false }, false, DT);
    expect(ich.kart.dreher).toBeGreaterThan(0);
    expect(ich.ansage).toBe('Muh!');
  });
});

describe('Fass-Stapel', () => {
  // 07.12.2026: Auf dem Burghof stand ein Stapel auf der Startlinie, die hinteren Karts blieben beim Anfahren hängen.
  it('liegt auf keiner Strecke in der Startaufstellung oder kurz dahinter', () => {
    for (const [name, plan] of Object.entries(STRECKEN)) {
      const st = baueStrecke(plan);
      for (const h of st.hindernisse) {
        if (h.plan.art !== 'fass') continue;
        const p = fassStapel(h, st);
        const s = ((p.s % st.laenge) + st.laenge) % st.laenge;
        const zurLinie = Math.min(s, st.laenge - s);
        expect(zurLinie, `${name} Stapel bei s ${s.toFixed(0)}`).toBeGreaterThan(35);
      }
    }
  });
});
