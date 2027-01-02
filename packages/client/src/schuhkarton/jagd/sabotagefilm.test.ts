import { DINGE, DINGMASS, FEST, RAUMSCHIFF, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { EIMERBRETT, EIMERKNALL, KNALLUM } from '@brauweg/schuhkarton-kern/jagd/eimerplatz';
import { LOCH } from '@brauweg/schuhkarton-kern/jagd/fliegerplatz';
import type { Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { FEHLSTART } from '@brauweg/schuhkarton-kern/jagd/werte';
import { describe, expect, it } from 'vitest';

import { tiefe } from './ebene';
import type { Kameralage } from './kamera';
import { AUTO, DOMINO, FERNSEHER, HEIZREGLER, PLANET, LASER, MOTOR, WASSERHAHN, zeiten } from './modelle/sabotage/ablauf';
import { GLAESER, GLASPLATZ, GLASZEITEN } from './modelle/glaslage';
import { FARBENDE, FARBFILM, FILM, filmlage, GLASFILM, KREATURENDE, KREATURFILM, Sabotagefilm, STARTENDE, STARTFILM , filmende} from './sabotagefilm';

const NAMEN: Record<number, string> = { [AUTO]: 'Auto', [DOMINO]: 'Dominosteine', [LASER]: 'Laser', [FERNSEHER]: 'Fernseher', [MOTOR]: 'Motor', [WASSERHAHN]: 'Wasserhahn', [HEIZREGLER]: 'Heizung', [STARTFILM]: 'Fehlstart' };
const SPIEL: Kameralage = { ort: { x: 30, y: 3, z: 20 }, gier: 0.4, neigung: 0.3, oeffnung: 55 };
/** So nah (m) darf nichts vor die Linse, sonst schaut man hinein. */
const LUFT = 0.13;
const zeitpunkte = (nr: number): number[] => Array.from({ length: Math.round((nr === STARTFILM ? STARTENDE : zeiten(nr).ende) * 60) }, (_, i) => i / 60);

/** Gegen die Haube läuft man nur; zu sehen sind Rippen, zwischen denen die Kamera hinausfährt. Auch über dem Rand vom Cockpit ist nur Luft. */
const GEBAUT = FEST.filter((f) => f.id !== 'raumschiff-haube').map((f) => (f.id.startsWith('raumschiff-rand-') ? { ...f, y: RAUMSCHIFF.rand.hoehe, dicke: RAUMSCHIFF.rand.hoehe - RAUMSCHIFF.unten } : f));
/** Worin steckt dieser Punkt? Er kommt aus dem Bild, und das liegt in der Garage tiefer als das, womit hier verglichen wird. */
function steckt({ x, y: imBild, z }: Punkt3): string | null {
  const y = imBild + tiefe({ x, z });
  for (const f of GEBAUT) if (Math.abs(x - f.x) < f.b / 2 + LUFT && Math.abs(z - f.z) < f.t / 2 + LUFT && y < f.y + LUFT && y > f.y - (f.dicke ?? f.y) - LUFT) return f.id;
  for (const d of DINGE) { const m = DINGMASS[d.art]; if (Math.hypot(x - d.x, z - d.z) < Math.hypot(m.b, m.t) / 2 + LUFT && y < m.h + LUFT) return `${d.art} ${d.nr}`; }
  return null;
}

describe.each([AUTO, DOMINO, LASER, FERNSEHER, MOTOR, WASSERHAHN, HEIZREGLER, STARTFILM])('Der Film zu Sabotage %i', (nr) => {
  it(`${NAMEN[nr]}: Die Kamera steckt nie in Boden, Mauer, Möbel oder Ding`, () => {
    for (const ruhig of [false, true]) for (const t of zeitpunkte(nr)) {
      const { ort } = filmlage(nr, t, 1.8, ruhig);
      expect(steckt(ort), `bei ${t.toFixed(2)}`).toBeNull();
      expect(ort.y + tiefe(ort)).toBeGreaterThan(0.3);
    }
  });
  it('sie fährt, sie springt nicht', () => {
    let alt = filmlage(nr, 0, 1.8);
    for (const t of zeitpunkte(nr)) {
      const l = filmlage(nr, t, 1.8);
      // Dem Strahl des Lasers jagt sie nach; das ist die schnellste Fahrt.
      expect(Math.hypot(l.ort.x - alt.ort.x, l.ort.y - alt.ort.y, l.ort.z - alt.ort.z), `bei ${t.toFixed(2)}`).toBeLessThan(1.4);
      expect(Math.abs(Math.atan2(Math.sin(l.gier - alt.gier), Math.cos(l.gier - alt.gier))), `Drehung bei ${t.toFixed(2)}`).toBeLessThan(0.16);
      alt = l;
    }
  });
  it('auf einem hochkant gehaltenen Handy sieht sie weiter', () => { expect(filmlage(nr, 1, 0.5).oeffnung).toBeGreaterThan(filmlage(nr, 1, 1.8).oeffnung + 8); });
});

describe('Der Film zur Kreatur', () => {
  /** Mit ihr geht es durch die dünne Scheibe über der Klappe hinaus; das ist durchsichtig und kein Hindernis. */
  const GLAS = /^bio-(nord|sued|west|ost).*$/;
  it('Die Kamera steckt nirgends und springt nur dort, wo ein Schnitt ist', () => {
    for (const seiten of [0.5, 1.8]) for (const ruhig of [false, true]) {
      let alt = filmlage(KREATURFILM, 0, seiten, ruhig), schnitte = 0;
      for (let t = 0; t < KREATURENDE; t += 1 / 60) {
        const l = filmlage(KREATURFILM, t, seiten, ruhig);
        expect(steckt(l.ort)?.replace(GLAS, '') || null, `bei ${t.toFixed(2)}, ${seiten}`).toBeNull();
        if (Math.hypot(l.ort.x - alt.ort.x, l.ort.y - alt.ort.y, l.ort.z - alt.ort.z) > 1.4) schnitte++;
        alt = l;
      }
      expect(schnitte).toBeLessThanOrEqual(ruhig ? 2 : 0);
    }
  });
});

describe('Der Film zum Farbeimer', () => {
  it('Die Kamera steckt nirgends, springt nicht, und nach dem Knall sieht man die Stelle und den, der oben an der Kante steht', () => {
    for (const seiten of [0.5, 1.8]) for (const ruhig of [false, true]) {
      let alt = filmlage(FARBFILM, 0, seiten, ruhig), spruenge = 0;
      for (let t = 0; t < FARBENDE; t += 1 / 60) {
        const l = filmlage(FARBFILM, t, seiten, ruhig);
        expect(steckt(l.ort), `bei ${t.toFixed(2)}, ${seiten}`).toBeNull();
        if (Math.hypot(l.ort.x - alt.ort.x, l.ort.y - alt.ort.y, l.ort.z - alt.ort.z) > 0.6) spruenge++;
        alt = l;
      }
      expect(spruenge).toBe(ruhig ? 1 : 0);
      const { ort, gier, neigung, oeffnung } = filmlage(FARBFILM, KNALLUM + 0.1, seiten, ruhig), halb = (oeffnung * Math.PI) / 360;
      for (const [was, x, y, z] of [['unten', EIMERKNALL.x, 0, EIMERKNALL.z], ['oben', EIMERBRETT.x, EIMERBRETT.y + 0.9, EIMERKNALL.z]] as const) {
        const h = y - tiefe({ x, z }) - ort.y, weit = Math.hypot(x - ort.x, z - ort.z);
        expect(Math.abs(-Math.atan2(h, weit) - neigung), `${was}, ${seiten}`).toBeLessThan(halb);
        expect(Math.abs(Math.atan2(x - ort.x, z - ort.z) - gier), `${was}, ${seiten}`).toBeLessThan(Math.atan(Math.tan(halb) * seiten));
      }
    }
  });
});

describe('Der Film zum Einmachglas', () => {
  it.each(GLAESER)('Glas %i: Die Kamera steckt nirgends, auch nicht in einem anderen Glas, und schaut über die Bücher auf den, der drinsitzt', (id) => {
    const wer = GLASPLATZ[id];
    for (const ruhig of [false, true]) for (let t = 0; t < 4.6; t += 1 / 30) {
      const { ort, ziel } = filmlage(GLASFILM + id, t, 1.8, ruhig);
      expect(steckt(ort), `bei ${t.toFixed(2)}`).toBeNull();
      for (const b of GLAESER) expect(Math.hypot(ort.x - GLASPLATZ[b].x, ort.z - GLASPLATZ[b].z), `Glas ${b}`).toBeGreaterThan(1.2);
      expect(Math.hypot(ziel.x - wer.x, ziel.z - wer.z)).toBeLessThan(0.01);
      if (t < GLASZEITEN.zu) continue;
      // Vom Auge bis zur Brust liegt nichts dazwischen.
      for (let u = 0.02; u < 0.75; u += 0.02) expect(steckt({ x: ort.x + (wer.x - ort.x) * u, y: ort.y + (wer.y + 0.75 - ort.y) * u, z: ort.z + (wer.z - ort.z) * u }), `Blick bei ${t.toFixed(2)}`).toBeNull();
    }
  });
  it('er fängt mit einem Schnitt an und endet mit einem, beide Male mit einer Blende', () => {
    const f = new Sabotagefilm(), nr = GLASFILM + 2;
    expect(f.blendet({ nr, t: 0 })).toBe(true);
    expect(f.bild({ nr, t: 0 }, SPIEL, SPIEL, 1.8)!.lage.ort).toEqual(filmlage(nr, 0, 1.8).ort);
    expect(f.blendet({ nr, t: 1 })).toBe(false);
    expect(f.bild({ nr, t: 1 }, SPIEL, SPIEL, 1.8)).not.toBeNull();
    expect(f.blendet({ nr, t: 9 })).toBe(true);
    expect(f.bild({ nr, t: 9 }, SPIEL, SPIEL, 1.8)).toBeNull();
  });
});

describe('Wann er läuft', () => {
  it('fährt aus der Spielkamera heraus, und nach dem Ende gehört das Bild wieder ihr', () => {
    const f = new Sabotagefilm(), { ende } = zeiten(LASER);
    expect(f.bild(null, SPIEL, SPIEL, 1.8)).toBeNull();
    const a = f.bild({ nr: LASER, t: 0 }, SPIEL, SPIEL, 1.8)!;
    expect(a.lage).toEqual(SPIEL);
    expect(f.bild({ nr: LASER, t: FILM.hin }, SPIEL, a.lage, 1.8)!.lage.ort).toEqual(filmlage(LASER, FILM.hin, 1.8).ort);
    expect(f.an).toBe(true);
    expect(f.bild({ nr: LASER, t: ende }, SPIEL, a.lage, 1.8)).toBeNull();
    expect(f.an).toBe(false);
  });
  it('wer ihn wegdrückt, bekommt ihn nicht wieder, den nächsten aber schon', () => {
    const f = new Sabotagefilm();
    f.bild({ nr: AUTO, t: 1 }, SPIEL, SPIEL, 1.8); f.abbrechen();
    expect(f.bild({ nr: AUTO, t: 1.1 }, SPIEL, SPIEL, 1.8)).toBeNull();
    expect(f.bild({ nr: DOMINO, t: 0.1 }, SPIEL, SPIEL, 1.8)).not.toBeNull();
  });
  it('bei den Dominosteinen gleitet sie gleich wieder zurück, ohne Schnitt, lange bevor es kracht', () => {
    const f = new Sabotagefilm(), { los, trifft, ende } = zeiten(DOMINO);
    expect(ende - los).toBeLessThan(1); expect(ende).toBeLessThan(trifft);
    let alt = SPIEL;
    for (const t of zeitpunkte(DOMINO)) {
      const l = f.bild({ nr: DOMINO, t }, SPIEL, alt, 1.8)!.lage;
      if (t > ende - 0.5) expect(Math.hypot(l.ort.x - alt.ort.x, l.ort.y - alt.ort.y, l.ort.z - alt.ort.z), `bei ${t.toFixed(2)}`).toBeLessThan(1);
      alt = l;
    }
    expect(Math.hypot(alt.ort.x - SPIEL.ort.x, alt.ort.z - SPIEL.ort.z)).toBeLessThan(0.1);
  });
  it('bei weniger Bewegung steht das Bild, und statt einer Fahrt wird überblendet', () => {
    const f = new Sabotagefilm(true), orte = new Set<string>();
    let blenden = 0;
    for (const t of [...zeitpunkte(LASER), zeiten(LASER).ende]) {
      if (f.blendet({ nr: LASER, t })) blenden++;
      const b = f.bild({ nr: LASER, t }, SPIEL, SPIEL, 1.8);
      if (b) orte.add(JSON.stringify(b.lage));
    }
    expect([orte.size, blenden]).toEqual([3, 4]);
  });
});

it('jede Sabotage im Kern hat ihren Film', () => { expect(STREICHE.map((s) => s.nr).sort()).toEqual([AUTO, DOMINO, LASER, FERNSEHER, MOTOR, WASSERHAHN, HEIZREGLER, PLANET].sort()); });

describe('Der Film zum Fehlstart', () => {
  it('fängt genauso an wie der vom Motor und schaut danach dem Schiff nach, bis zum Tor und zurück', () => {
    // Bis der Motor anspringt, weiß noch niemand, welcher der beiden es wird.
    for (let t = 0; t < zeiten(MOTOR).los; t += 0.1) { const a = filmlage(STARTFILM, t, 1.8).ort, b = filmlage(MOTOR, t, 1.8).ort; expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z), `bei ${t}`).toBeLessThan(0.25); }
    const hin = filmlage(STARTFILM, zeiten(MOTOR).trifft + FEHLSTART.kracht, 1.8), her = filmlage(STARTFILM, STARTENDE - 0.01, 1.8);
    expect(hin.ziel.z).toBeLessThan(RAUMSCHIFF.z - 8);
    expect(Math.hypot(her.ziel.x - LOCH.x, her.ziel.z - LOCH.z), 'am Ende sieht man durch das Loch').toBeLessThan(0.3);
  });
  it('wer den Film vom Motor weggedrückt hat, bekommt auch den vom Start nicht', () => {
    const f = new Sabotagefilm();
    f.bild({ nr: MOTOR, t: 0.5 }, SPIEL, SPIEL, 1.8);
    f.abbrechen();
    expect(f.soll({ nr: STARTFILM, t: zeiten(MOTOR).trifft + 0.1 })).toBe(false);
    expect(new Sabotagefilm().soll({ nr: STARTFILM, t: zeiten(MOTOR).trifft + 2 })).toBe(true);
    expect(new Sabotagefilm().soll({ nr: STARTFILM, t: STARTENDE })).toBe(false);
  });
});

it('steht in jedem Film zu jeder Zeit an einem Ort: zwei Stützen zur selben Zeit hinter einem Schnitt teilten durch null', () => {
  for (const { nr } of STREICHE) for (let t = 0; t < filmende(nr); t += 0.05) {
    const { ort, gier, neigung, oeffnung } = filmlage(nr, t, 0.52);
    expect([ort.x, ort.y, ort.z, gier, neigung, oeffnung].every(Number.isFinite), `Film ${nr} bei ${t.toFixed(2)}`).toBe(true);
  }
});
