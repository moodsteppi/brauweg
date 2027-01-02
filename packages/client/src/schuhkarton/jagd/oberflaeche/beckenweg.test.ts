/** Der Weg im großen Aquarium: durch die nächste Wasserhaut, um den Stein herum und hinauf, und in der Anzeige muss man sehen, dass es nach oben geht. */
import { BECKEN, FILTERKLAPPE, RIFFHOEHLE, RIFFSIMS, UNTERWASSERKISTEN, WASSERHAUT } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { DURCHGAENGE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { quallenlage, fischlage } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { MOMOTISCH } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Punkt3, Sicht, Tauchgang } from '@brauweg/schuhkarton-kern/jagd/typen';
import { describe, expect, it } from 'vitest';

import { alleSchluessel, frischeSicht, ich, kenntAusgaenge, stelle, werkzeug } from '../proben/spielbilder';
import { schwimmweg, unterWasser, wegAusDemWasser, wegInsWasser } from './beckenweg';
import { merke, type Seit } from './hinweis';
import { lageAus, type Lage } from './lage';
import { zielSatz } from './texte';
import { wegweiser } from './wegweiser';

const [HOEHLE, WRACKKISTE, RIFF] = UNTERWASSERKISTEN as readonly [Punkt3, Punkt3, Punkt3], zufuss = wegweiser(), FILTER = DURCHGAENGE.find((d) => d.art === 'filter')!;
const auf = (weg: readonly { x: number; z: number }[], h: { x0: number; x1: number }): boolean => weg.some((p, i) => i > 0 && p.z > BECKEN.z0 && weg[i - 1]!.z < BECKEN.z0 && p.x > h.x0 && p.x < h.x1);
/** Steht da Stein? Die Höhle ist hohl, ihr Mund offen, darüber ist alles voll bis zum Sims. */
const stein = ({ x, y, z }: Punkt3): boolean => { const h = RIFFHOEHLE, s = RIFFSIMS; if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y > h.dach && y < s.hoehe - 0.01) return true; return x < h.x1 && x > h.x1 - 0.2 && y < h.dach && z > h.z0 && (z < h.mund.z0 || z > h.mund.z1); };

describe('Schwimmen', () => {
  it('geht nie durch den Stein: in die Höhle durch ihren Mund, aufs Riff über die Kante', () => {
    const orte: Punkt3[] = [HOEHLE, WRACKKISTE, RIFF, { x: 51, y: 2.7, z: 58.5 }, { x: 57.8, y: 0.3, z: 58.5 }, { ...FILTERKLAPPE, z: 63.4 }, { x: 62, y: 11, z: 59 }];
    for (const von of orte) for (const nach of orte) if (von !== nach) {
      const { weg, laenge } = schwimmweg(von, nach), alles = [von, ...weg] as Punkt3[]; let summe = 0;
      expect(weg.at(-1)).toBe(nach);
      for (let i = 1; i < alles.length; i++) { const a = alles[i - 1]!, b = alles[i]!, l = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); summe += l; for (let s = 0; s <= 1; s += 0.02) { const p = { x: a.x + (b.x - a.x) * s, y: a.y + (b.y - a.y) * s, z: a.z + (b.z - a.z) * s }; expect(stein(p), `${JSON.stringify(von)} nach ${JSON.stringify(nach)} bei ${JSON.stringify(p)}`).toBe(false); } }
      expect(summe).toBeCloseTo(laenge, 5);
    }
  });
  it('vom Boden aus geht es durch die untere Wasserhaut hinein, von Momos Tisch durch die obere', () => {
    const kueche = { x: 57, y: 0, z: 42 }, tisch = { x: 52.8, y: MOMOTISCH.hoehe, z: 52 };
    for (const ziel of [WRACKKISTE, RIFF, FILTER.a]) { const w = wegInsWasser(kueche, [ziel], zufuss)!; expect(auf([kueche, ...w.weg], WASSERHAUT.unten)).toBe(true); expect(w.weg.at(-1)).toBe(ziel); }
    expect(auf([tisch, ...wegInsWasser(tisch, [RIFF], zufuss)!.weg], WASSERHAUT.oben)).toBe(true);
    // Hinaus auf den Boden durch die untere.
    const raus = wegAusDemWasser(WRACKKISTE, [kueche], zufuss)!.weg; expect(raus.some((p) => p.z < BECKEN.z0 && p.x > WASSERHAUT.unten.x0 && p.x < WASSERHAUT.unten.x1)).toBe(true); expect(raus.at(-1)).toBe(kueche);
  });
});

describe('In der Anzeige', () => {
  const taucht = (s: Sicht, ort: Punkt3, mehr: Partial<Tauchgang> & { zustand?: 'taucht' | 'haengt_am_fisch' | 'elektrisiert' } = {}): void => {
    stelle(s, ort); const t: Tauchgang = { blase: 1, fisch: mehr.fisch ?? null, druck: 0, zuckt: mehr.zuckt ?? 0 };
    Object.assign(ich(s), { zustand: mehr.zustand ?? 'taucht', amBoden: false, taucht: { fisch: t.fisch, zuckt: t.zuckt > 0 } }); s.ich.figur!.taucht = t;
  };
  const lage = (s: Sicht, seit: Seit = merke(null, s)): Lage => lageAus(s, seit, { gier: Math.PI, uebersicht: false });
  const zumFilter = (): Sicht => { const s = frischeSicht('mensch'); alleSchluessel(s); kenntAusgaenge(s, 'filter'); werkzeug(s, 'filter'); return s; };
  it('zum Filter steht das Zeichen erst an der Wasserhaut, drinnen hoch oben an der Klappe, und der Satz sagt, dass man hinaufschwimmt', () => {
    const s = zumFilter(); stelle(s, { x: 57, y: 0, z: 42 });
    const draussen = lage(s).mensch!.ziel!; expect([draussen.art, draussen.hinauf, draussen.schwimmt]).toEqual(['ausgang', true, true]); expect(zielSatz(draussen)).toContain('hinaufschwimmen');
    taucht(s, { x: 57.8, y: 0.2, z: 59 }); const drin = lage(s).mensch!.ziel!;
    expect(drin.weg).toEqual([{ x: FILTER.a.x, z: FILTER.a.z }]); expect(drin.hoehe).toBe(FILTER.a.y); expect(drin.hinauf).toBe(true); expect(drin.weit).toBeGreaterThan(6);
    taucht(s, { x: 59, y: 6.8, z: 62 }); expect(lage(s).mensch!.ziel!.hinauf).toBe(false);
  });
  it('sagt beim ersten Mal, dass man nicht ertrinkt, dann, wie es hinaufgeht, und danach ist Ruhe', () => {
    const s = frischeSicht('mensch'); let seit: Seit | null = null; const satz = (zeit: number, tu: () => void): string | undefined => { s.zeit = zeit; tu(); const l = lageAus(s, merke(seit, s), { gier: 0, uebersicht: false }); seit = merke(seit, s); return l.hinweis?.text; };
    // Weit von jedem Fisch, damit nur das gilt.
    const ruhe = { x: 62.5, y: 0.1, z: 58.4 }, fern = (z: number): boolean => [0, 1, 2, 3].every((nr) => { const f = fischlage(nr, z); return Math.hypot(f.x - ruhe.x, f.y - ruhe.y, f.z - ruhe.z) > 2.5; }), ab = [40, 41, 42, 43, 44, 45, 46, 47, 48].find((z) => fern(z + 1) && fern(z + 6))!;
    satz(ab - 5, () => stelle(s, { x: 46, y: 0, z: 30 }));
    expect(satz(ab, () => taucht(s, ruhe))).toBe('becken.blase'); expect(satz(ab + 6, () => taucht(s, ruhe))).toBe('becken.hoch');
    const spaeter = satz(ab + 30, () => taucht(s, ruhe)); expect(spaeter === undefined || !/blase|hoch$/.test(spaeter)).toBe(true);
  });
  it('am Fisch, an der Qualle und vor dem offenen Filter gilt jeweils dessen Satz', () => {
    const s = zumFilter(); s.zeit = 50;
    const f = fischlage(1, 50); taucht(s, { x: f.x + 0.6, y: f.y - 0.75, z: f.z }); const seit = merke(null, s); seit.becken = { ...seit.becken, taucht: 30 }; expect(lage(s, seit).hinweis?.text).toBe('becken.fisch');
    taucht(s, f, { fisch: 1, zustand: 'haengt_am_fisch' }); expect(lage(s).hinweis?.text).toBe('becken.reiten');
    const q = quallenlage(3, 50); taucht(s, q, { zuckt: 1, zustand: 'elektrisiert' }); expect(lage(s).hinweis).toMatchObject({ text: 'becken.qualle', ton: 'warnung' });
    s.durchgaenge[FILTER.nr]!.zustand = 'offen'; taucht(s, { x: 60, y: 5, z: 61 }); expect(lage(s).hinweis).toMatchObject({ text: 'becken.luecke', ton: 'gross' });
  });
  it('vor der Wasserhaut steht da, dass man einfach hineinläuft; das Alien erfährt, dass seine Hand im Wasser langsam ist', () => {
    const s = frischeSicht('mensch'); stelle(s, { x: 57.8, y: 0, z: 56.8 }); expect(lage(s).hinweis?.text).toBe('becken.haut');
    const a = frischeSicht('alien'); Object.assign(a.alien.hand, { x: 56, z: 60 }); expect(unterWasser({ x: 56, y: 1, z: 60 })).toBe(true); expect(lage(a).hinweis?.text).toBe('becken.hand');
  });
});
