import { describe, expect, it } from 'vitest';

import { DINGE, festmacher, istFrei, KARTONWAENDE, MAUERN, imKarton, raumBei } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { AUSSENWAENDE } from '@brauweg/schuhkarton-kern/jagd/grund';
import type { DingStand, Flaeche, Lauffigur, Punkt3, Sicht, Wandhalt } from '@brauweg/schuhkarton-kern/jagd/typen';
import { haltBei, kippOrt, klebelage } from '@brauweg/schuhkarton-kern/jagd/wandkleben';
import { MENSCH, WURF } from '@brauweg/schuhkarton-kern/jagd/werte';

import { insBild } from './ebene';
import { kurz, richtungAus, type Kameralage } from './kamera';
import { freierArm, HAELT_AUF } from './kameraarm';
import { Wandkamera, type Wandlage } from './wandkamera';
import { klebende, wandlageVon } from './wandkleben';

const DT = 1 / 60, GANZ = WURF.klebt + WURF.loest + WURF.danach, HOCHKANT = 390 / 844, QUER = 844 / 390;
const DINGSTAND: DingStand[] = DINGE.map(({ nr, x, z }) => ({ nr, x, z, lage: 'steht', seit: 0 }) as unknown as DingStand), HAUS = festmacher()({ dinge: DINGSTAND, streiche: [] });

/** Jede Stelle, an der ein Geworfener kleben bleiben kann, alle halbe Meter die Wände entlang. */
const STELLEN: Wandhalt[] = [...MAUERN, ...AUSSENWAENDE, ...KARTONWAENDE].flatMap((w: Flaeche) => ([['x', 1], ['x', -1], ['z', 1], ['z', -1]] as const).flatMap(([q, s]) => {
  const e = q === 'x' ? 'z' : 'x', tief = q === 'x' ? w.b : w.t, breit = q === 'x' ? w.t : w.b, da: Wandhalt[] = [];
  for (let l = w[e] - breit / 2 + 0.25; l < w[e] + breit / 2; l += 0.5) {
    const p = { y: 1.2, [q]: w[q] + s * (tief / 2 + MENSCH.radius + 0.01), [e]: l } as unknown as Punkt3;
    if (!raumBei(p.x, p.z) || imKarton(p) || !istFrei(p.x, p.y, p.z, HAUS)) continue;
    const h = haltBei(p as Lauffigur, { x: q === 'x' ? s : 0, z: q === 'z' ? s : 0 }, HAUS, DINGSTAND);
    if (h) da.push(h);
  }
  return da;
}));
const ortBei = (h: Wandhalt, liegt: number): Wandlage => ({ ...kippOrt(h, klebelage(liegt).kippt), halt: h, liegt });
/** Wo ein Punkt des Kerns auf dem Bild ist, von −1 bis 1. */
function imBild(l: Kameralage, p: Punkt3, seiten: number): { x: number; y: number } {
  const v = richtungAus(l.gier, l.neigung), r = { x: -Math.cos(l.gier), z: Math.sin(l.gier) }, q = insBild(p), dx = q.x - l.ort.x, dy = q.y - l.ort.y, dz = q.z - l.ort.z;
  const vor = dx * v.x + dy * v.y + dz * v.z, seite = dx * r.x + dz * r.z, h = Math.tan((l.oeffnung * Math.PI) / 360), auf = dy * Math.cos(l.neigung) + (dx * Math.sin(l.gier) + dz * Math.cos(l.gier)) * Math.sin(l.neigung);
  return { x: seite / vor / h / seiten, y: auf / vor / h };
}
/** Die gewohnte Kamera hinter ihm: Er flog rücklings, also schaut sie aus dem Raum auf die Wand oder quer daran entlang. */
const gewohnt = (h: Wandhalt, quer = 0.9): Kameralage => { const gier = Math.atan2(-h.nx, -h.nz) + quer, o = insBild(h); return { ort: { x: o.x - Math.sin(gier) * 3, y: o.y + 1.8, z: o.z - Math.cos(gier) * 3 }, gier, neigung: 0.3, oeffnung: 60 }; };
function verlauf(h: Wandhalt, seiten: number, ruhig = false, quer = 0.9): { t: number; l: Kameralage; an: boolean }[] {
  const k = new Wandkamera(ruhig), sonst = gewohnt(h, quer), bilder: { t: number; l: Kameralage; an: boolean }[] = [{ t: -DT, l: sonst, an: false }];
  let l = k.bild(DT, null, sonst, sonst, seiten, DINGSTAND);
  for (let t = 0; t < GANZ + 1; t += DT) { l = k.bild(DT, t < GANZ ? ortBei(h, GANZ - t) : null, sonst, l, seiten, DINGSTAND); bilder.push({ t, l, an: k.an }); }
  return bilder;
}

describe('Wandkamera', () => {
  it('kennt genug Wände im ganzen Haus und am Karton', () => { expect(STELLEN.length).toBeGreaterThan(80); expect(STELLEN.some((h) => h.pappe)).toBe(true); });

  it.each([['hochkant', HOCHKANT], ['quer', QUER]] as const)('%s ist er an jeder Wand ganz im Bild, von schräg vorn, solange er hängt, und beim Kippen auch', (_, seiten) => {
    for (const h of STELLEN) {
      const wo = `Wand ${h.x.toFixed(1)}, ${h.y.toFixed(1)}, ${h.z.toFixed(1)} nach ${h.nx}, ${h.nz}`, bilder = verlauf(h, seiten);
      for (const t of [0.5, 1.5, 2.9, 3.6, 4]) {
        const { l } = bilder.find((b) => b.t >= t)!, o = ortBei(h, GANZ - t), quer = { x: -h.nz, z: h.nx }, kippt = klebelage(GANZ - t).kippt;
        // Hängt er noch: vom Scheitel bis zu den Schuhen und die Hände; dann nur noch, wo er gerade ist.
        const punkte = kippt === 0 ? [[0, 1.25], [0, -0.05], [0.55, 0.95], [-0.55, 0.85]] : [[0, 0.1], [0, 0.8]];
        for (const [s, y] of punkte) { const p = imBild(l, { x: o.x + quer.x * s!, y: o.y + y!, z: o.z + quer.z * s! }, seiten); expect(Math.max(Math.abs(p.x), Math.abs(p.y)), `${wo}, nach ${t} s`).toBeLessThan(0.97); }
        // Sie schaut auf die Wand, und nie genau gerade.
        const schraeg = Math.abs(kurz(Math.atan2(l.ort.x - h.x, l.ort.z - h.z) - Math.atan2(h.nx, h.nz)));
        expect(schraeg, wo).toBeGreaterThan(0.08); expect(schraeg, wo).toBeLessThan(1);
      }
    }
  });
  it('steht nie in einer Wand oder einem Möbel und hat freien Blick auf ihn', () => {
    let eng = 0;
    for (const h of STELLEN) for (const seiten of [HOCHKANT, QUER]) {
      const { l } = verlauf(h, seiten).find((b) => b.t >= 1)!, ab = h.y - insBild(h).y, ort = { ...l.ort, y: l.ort.y + ab }, auge = { x: h.x + h.nx * MENSCH.radius, y: h.y + 0.62, z: h.z + h.nz * MENSCH.radius };
      // `freierArm` hält dazu noch Abstand: In einer engen Ecke fehlt davon etwas, durch die Wand geht es nie.
      const frei = freierArm(auge, ort, HAELT_AUF), weit = Math.hypot(ort.x - h.x, ort.z - h.z);
      expect(frei, `Wand ${h.x.toFixed(1)}, ${h.z.toFixed(1)}`).toBeGreaterThan(0.8);
      expect(weit).toBeGreaterThan(1.5);
      if (frei < 0.97 || weit < 3) eng++;
    }
    expect(eng).toBeLessThan(STELLEN.length / 10);
  });
  it('gleitet hin, folgt und gleitet zurück, ohne einen Sprung, und ist zurück, ehe er steht', () => {
    for (const h of STELLEN.filter((_, i) => i % 9 === 0)) for (const quer of [0.9, -2.4]) {
      const b = verlauf(h, QUER, false, quer), sonst = gewohnt(h, quer);
      for (let i = 1; i < b.length; i++) { const v = b[i - 1]!.l, n = b[i]!.l; expect(Math.hypot(n.ort.x - v.ort.x, n.ort.y - v.ort.y, n.ort.z - v.ort.z), `nach ${b[i]!.t} s`).toBeLessThan(0.45); expect(Math.abs(kurz(n.gier - v.gier))).toBeLessThan(0.24); }
      expect(b.find((e) => e.t >= GANZ - WURF.spart + 2 * DT)!.l).toEqual(sonst);
    }
  });
  it('bei weniger Bewegung derselbe Blick, sofort und ohne Treiben', () => {
    const h = STELLEN[4]!, ruhig = verlauf(h, HOCHKANT, true), sonst = verlauf(h, HOCHKANT);
    expect(ruhig[1]!.l.ort).toEqual(ruhig.find((b) => b.t >= 2)!.l.ort);
    const a = ruhig.find((b) => b.t >= 0.6)!.l, c = sonst.find((b) => b.t >= 0.6)!.l;
    expect(Math.hypot(a.ort.x - c.ort.x, a.ort.y - c.ort.y, a.ort.z - c.ort.z)).toBeLessThan(0.15);
    expect(ruhig.find((b) => !b.an && b.t > 0)!.l).toEqual(gewohnt(h));
  });
});

describe('Was die Szene davon weiß', () => {
  const h = STELLEN[0]!, figur = (liegt: number): Lauffigur => Object.assign(neueLauffigur({ x: h.x, y: h.y, z: h.z }, 0), { klebt: h, liegt });
  const sicht = (m: { klebt?: Wandhalt; liegt?: number }): Sicht => ({ ich: { mensch: 0 }, menschen: [{ id: 0, ...m }] }) as unknown as Sicht;
  it('das Stück Wand schießt hoch, bleibt, solange er hängt und kippt, und versinkt, wenn er unten liegt', () => {
    const wand = (liegt: number): number => klebende(sicht({ klebt: h, liegt }), null)[0]?.wand ?? -1;
    expect(wand(GANZ)).toBeGreaterThan(0); expect(wand(GANZ - 0.1)).toBe(1); expect(wand(GANZ - 3)).toBe(1); expect(wand(WURF.danach)).toBeCloseTo(1); expect(wand(WURF.danach - 0.2)).toBeLessThan(0.6); expect(wand(0.5)).toBe(-1);
  });
  it('die eigene Figur kommt aus der Vorhersage, und wer nicht klebt, zählt nicht', () => {
    expect(klebende(sicht({}), { gefuehrt: false, figur: figur(5) })).toEqual([{ halt: h, wand: 1 }]);
    expect(klebende(sicht({ klebt: h, liegt: 5 }), { gefuehrt: false, figur: neueLauffigur({ x: 0, y: 0, z: 0 }, 0) })).toEqual([]);
    expect(wandlageVon(figur(5))).toMatchObject({ halt: h, liegt: 5 }); expect(wandlageVon(neueLauffigur({ x: 0, y: 0, z: 0 }, 0))).toBeNull();
  });
});
