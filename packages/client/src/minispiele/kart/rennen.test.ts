import { describe, expect, it } from 'vitest';

import { COUNTDOWN, START_FENSTER, fertig, figurenVerteilen, neuesRennen, onlineRennen, plaetze, rennenSchritt } from './rennen';
import { fassStapel } from './hindernisse';
import { fahrLage } from './physik';
import { PROBE_RING as BURGHOF, baueStrecke } from './strecke';
import { BERGWERK } from './strecken';

const strecke = baueStrecke(BURGHOF);
const DT = 1 / 60;
const STILL = { lenken: 0, drift: false };

describe('Rennen', () => {
  it('steht während der Ampel still und fährt danach los', () => {
    const r = neuesRennen(strecke);
    const vorher = r.fahrer.map((f) => [f.kart.x, f.kart.z]);
    for (let t = 0; t < COUNTDOWN - 0.1; t += DT) rennenSchritt(r, STILL, false, DT);
    r.fahrer.forEach((f, i) => expect([f.kart.x, f.kart.z]).toEqual(vorher[i]));
    for (let t = 0; t < 1; t += DT) rennenSchritt(r, STILL, false, DT);
    expect(r.fahrer[r.ich]!.kart.tempo).toBeGreaterThan(5);
  });

  it('ein Würfel gibt ein Item; erst nach dem Roulette zündet es, die Fischrakete gibt Schub', () => {
    const r = neuesRennen(strecke);
    r.zeit = 0;
    const ich = r.fahrer[r.ich]!;
    const w = r.wuerfel[0]!;
    ich.kart.x = w.x;
    ich.kart.z = w.z;
    rennenSchritt(r, STILL, false, DT);
    expect(ich.item).not.toBeNull();
    expect(ich.itemDreh).toBeGreaterThan(0);
    expect(w.weg).toBeGreaterThan(0);
    ich.item = 'fisch';
    ich.vorrat = 1;
    rennenSchritt(r, STILL, true, DT);
    expect(ich.item).toBe('fisch');
    ich.itemDreh = 0;
    rennenSchritt(r, STILL, true, DT);
    expect(ich.item).toBeNull();
    expect(ich.kart.boost).toBeGreaterThan(1);
  });

  it('mit Autopilot kommt das eigene Kart ins Ziel, und jeder hat einen Platz', () => {
    const r = neuesRennen(strecke, 'Du', '#3d9a4a', true);
    for (let t = 0; t < 150 && !fertig(r); t += DT) rennenSchritt(r, STILL, false, DT);
    expect(fertig(r)).toBe(true);
    expect([...plaetze(r)].sort()).toEqual([1, 2, 3, 4]);
  });
  it('Raketenstart: Drift kurz vor LOS gibt Schub, zu früh würgt ab', () => {
    const gut = neuesRennen(strecke);
    const frueh = neuesRennen(strecke);
    for (const [r, wann] of [
      [gut, (START_FENSTER[0] + START_FENSTER[1]) / 2],
      [frueh, -2],
    ] as const) {
      while (r.zeit < 0) {
        const drueck = r.zeit + DT >= wann;
        rennenSchritt(r, { lenken: 0, drift: drueck }, false, DT);
      }
      rennenSchritt(r, STILL, false, DT);
    }
    expect(gut.fahrer[gut.ich]!.kart.boost).toBeGreaterThan(0.9);
    expect(gut.fahrer[gut.ich]!.ansage).toBe('Raketenstart!');
    expect(frueh.fahrer[frueh.ich]!.stotter).toBeGreaterThan(0.5);
    for (let t = 0; t < 0.5; t += DT) rennenSchritt(frueh, STILL, false, DT);
    expect(frueh.fahrer[frueh.ich]!.kart.tempo).toBe(0);
  });

  it('Windschatten: dicht hinter einem anderen gibt es nach gut einer Sekunde Schub', () => {
    const r = neuesRennen(strecke);
    r.zeit = 5;
    const ich = r.fahrer[r.ich]!;
    const vorn = r.fahrer[0]!;
    // Beide auf der Startgeraden hintereinander, gleich schnell.
    for (const f of r.fahrer) f.kart.tempo = 22;
    ich.kart.x = vorn.kart.x - Math.cos(vorn.kart.rich) * 6;
    ich.kart.z = vorn.kart.z - Math.sin(vorn.kart.rich) * 6;
    ich.kart.rich = ich.kart.fahrt = vorn.kart.rich;
    for (const f of r.fahrer.slice(1, 3)) f.kart.x += 400;
    // Beide fahren dieselbe Linie (der Spieler als Autopilot), damit die Kurve niemanden aus dem Kegel trägt.
    ich.bot = true;
    ich.linie = vorn.linie;
    ich.kart.motor = vorn.kart.motor;
    let schub = false;
    for (let t = 0; t < 1.6 && !schub; t += DT) {
      rennenSchritt(r, STILL, false, DT);
      if (ich.ansage === 'Windschatten!') schub = true;
    }
    expect(schub).toBe(true);
  });

  /** Zwei Karts auf der Startgeraden, der Spieler `hinten` m dahinter und `seitlich` m daneben, beide gleich schnell. */
  function sogProbe(hinten: number, seitlich: number, vornDreh = 0, vornHoch = 0): { r: ReturnType<typeof neuesRennen>; geladen: number; schub: boolean } {
    const r = neuesRennen(strecke);
    r.zeit = 5;
    const ich = r.fahrer[r.ich]!;
    const vorn = r.fahrer[0]!;
    for (const f of r.fahrer) f.kart.tempo = 22;
    for (const f of r.fahrer.slice(1, 3)) f.kart.x += 400;
    const c = Math.cos(vorn.kart.rich);
    const s = Math.sin(vorn.kart.rich);
    let geladen = 0;
    let schub = false;
    for (let t = 0; t < 1.5 && !schub; t += DT) {
      // Jeden Takt neu hinstellen: geprüft wird die Regel, nicht die Lenkkunst.
      ich.kart.x = vorn.kart.x - c * hinten - s * seitlich;
      ich.kart.z = vorn.kart.z - s * hinten + c * seitlich;
      ich.kart.y = vorn.kart.y - vornHoch;
      ich.kart.rich = ich.kart.fahrt = vorn.kart.rich;
      vorn.kart.fahrt = vorn.kart.rich + vornDreh;
      ich.kart.tempo = vorn.kart.tempo = 22;
      rennenSchritt(r, STILL, false, DT);
      geladen = Math.max(geladen, ich.windschatten);
      if (ich.ansage === 'Windschatten!') schub = true;
    }
    return { r, geladen, schub };
  }

  it('Windschatten: dicht dahinter und leicht versetzt lädt es trotzdem (früher ±0,7 m auf 3 m)', () => {
    expect(sogProbe(3, 1.4).schub).toBe(true);
    expect(sogProbe(12, -1.2).schub).toBe(true);
  });

  it('Windschatten: nicht neben, nicht quer und nicht unter einem anderen', () => {
    expect(sogProbe(4, 3).geladen).toBe(0);
    expect(sogProbe(6, 0, Math.PI / 2).geladen).toBe(0);
    expect(sogProbe(6, 0, 0, 6).geladen).toBe(0);
    expect(sogProbe(16, 0).geladen).toBe(0);
  });
});

describe('Skins', () => {
  it('der Spieler fährt seinen Skin, Bots reihum die Kauf-Skins, nie den Standard-Bro', () => {
    const kauf = ['lebkuchen', 'astronaut', 'rennfahrer', 'kuh', 'weihnacht'];
    for (const figur of ['basis', ...kauf]) {
      const r = neuesRennen(strecke, 'Du', '#3d9a4a', false, figur);
      expect(r.fahrer[r.ich]!.figur).toBe(figur);
      const bots = r.fahrer.filter((_, i) => i !== r.ich).map((f) => f.figur);
      expect(bots.every((b) => kauf.includes(b))).toBe(true);
      expect(new Set(bots).size).toBe(Math.min(bots.length, kauf.length));
    }
  });

  it('kommt der Skin später (übers Netz), lässt er sich vor dem Start nachtragen', () => {
    const r = neuesRennen(strecke);
    figurenVerteilen(r, 'astronaut');
    expect(r.fahrer[r.ich]!.figur).toBe('astronaut');
    expect(r.fahrer.filter((f) => f.figur === 'basis')).toHaveLength(0);
  });

  it('online tragen Bots die Bot-Figuren, Menschen ihren Skin', () => {
    const r = onlineRennen(
      strecke,
      [
        { name: 'A', farbe: '#000', figur: 'basis', bot: false },
        { name: 'Bot 2', farbe: '#000', figur: 'basis', bot: true },
        { name: 'Bot 3', farbe: '#000', figur: 'basis', bot: true },
      ],
      0,
    );
    expect(r.fahrer.map((f) => f.figur)).toEqual(['basis', 'lebkuchen', 'astronaut']);
  });

  it('wer in den Fässerstapel fährt, wird herausgeschoben und hängt nicht im Dreher fest', () => {
    // Robin, 07.12.: Dreher, Pause vorbei, noch im Stapel, nächster Dreher — immer wieder.
    const berg = baueStrecke(BERGWERK);
    const h = berg.hindernisse.find((x) => x.plan.art === 'fass')!;
    expect(h).toBeDefined();
    const r = neuesRennen(berg);
    r.zeit = COUNTDOWN + 5;
    const ich = r.fahrer[r.ich]!;
    const p = fassStapel(h, berg);
    Object.assign(ich.kart, { x: p.x, z: p.z, y: p.y, boden: p.y, vy: 0, luft: false, tempo: 10 });
    rennenSchritt(r, STILL, false, DT);
    expect(ich.trefferPause).toBeGreaterThan(0);
    const fl = fahrLage(berg, ich.kart, ich.kart.x, ich.kart.z);
    // Draußen: Nach der Trefferpause trifft der Stapel nicht gleich wieder.
    const d = Math.hypot(fl.s - p.s, fl.lage.quer - p.q);
    expect(d).toBeGreaterThan(p.r + 0.6);
  });
});
