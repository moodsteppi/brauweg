/** Eine Figur in einer echten Runde, die nur tut, was Pfeil und Zeichen sagen: So kommt sie ins Becken, an jede Kiste, an den Filter und wieder hinaus, und liest dabei die richtigen Sätze. */
import { UNTERWASSERKISTEN } from '@brauweg/schuhkarton-kern/jagd/aquarium';
import { DURCHGAENGE, KAESTEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { fischlage, quallenlage } from '@brauweg/schuhkarton-kern/jagd/beckenleben';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { MOMOTISCH } from '@brauweg/schuhkarton-kern/jagd/terrarienraum';
import type { Mensch, Punkt3 } from '@brauweg/schuhkarton-kern/jagd/typen';
import { vorDurchgang, vorKasten } from '@brauweg/schuhkarton-kern/jagd/tun';
import { versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { describe, expect, it } from 'vitest';

import { merke, type Seit } from './hinweis';
import { lageAus, type Ziel } from './lage';

const FILTER = DURCHGAENGE.find((d) => d.art === 'filter')!, NASSE = UNTERWASSERKISTEN.map((u) => KAESTEN.find((k) => k.x === u.x && k.y === u.y && k.z === u.z)!);
const KUECHE: Punkt3 = { x: 57, y: 0, z: 42 }, TISCH: Punkt3 = { x: 52.8, y: MOMOTISCH.hoehe, z: 52 };

// Die Kiste am Wrack hat rechts das Wrack selbst, also steht man links davon.
function spiel(start: Punkt3): { r: Runde; f: Mensch } {
  const r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }, { rolle: 'mensch', name: 'N', bot: false }] }), f = r.welt.menschen[0]!;
  r.welt.flitzer = null; r.schritt();
  for (const d of r.welt.dinge) Object.assign(d, { lage: 'fliegt', seit: Infinity });
  versetze(f, start); versetze(r.welt.menschen[1]!, { x: 5, y: 0, z: 27 }); Object.assign(r.welt.alien.hand, { x: 20, z: 5 });
  return { r, f };
}
/** Läuft und schwimmt dorthin, wo das Zeichen steht: Stick zum ersten Punkt, Knopf, solange er höher liegt. Gibt zurück, was sie las. */
function folge({ r, f }: ReturnType<typeof spiel>, da: () => boolean, sekunden: number): { an: boolean; saetze: string[]; spur: string } {
  const saetze = new Set<string>(), spur: string[] = []; let seit: Seit | null = null;
  for (let t = 0; t < sekunden * 20; t++) {
    if (da()) return { an: true, saetze: [...saetze], spur: '' };
    const s = r.sichtFuer(f.sitz), merkt: Seit = merke(seit, s), l = lageAus(s, merkt, { gier: 0, uebersicht: false }), ziel: Ziel | null | undefined = l.mensch?.ziel; seit = merkt;
    if (l.hinweis) saetze.add(l.hinweis.text);
    const p = ziel?.weg[0], dx = p ? p.x - f.x : 0, dz = p ? p.z - f.z : 0, d = Math.hypot(dx, dz);
    const hoch = Boolean(f.taucht && ziel && ziel.hoehe > f.y + 0.1);
    if (t % 20 === 0) spur.push(`${[f.x, f.y, f.z].map((w) => w.toFixed(1)).join(' ')}→${p ? `${p.x.toFixed(1)} ${ziel!.hoehe.toFixed(1)} ${p.z.toFixed(1)}` : '-'}`);
    r.handeln(f.sitz, { art: 'laufen', x: d > 0.15 ? dx / Math.max(d, 1) : 0, z: d > 0.15 ? dz / Math.max(d, 1) : 0, springen: hoch });
    r.schritt();
  }
  return { an: false, saetze: [...saetze], spur: spur.join(' | ') };
}

describe('Nur dem Zeichen nach', () => {
  it.each([['aus der Küche', KUECHE], ['von Momos Tisch', TISCH]] as const)('%s an jede Kiste im Becken', (_, start) => {
    for (const k of NASSE) {
      const s = spiel(start); for (const e of s.r.welt.kaesten) e.zustand = e.nr === k.nr ? 'zu' : 'leer';
      const w = folge(s, () => vorKasten(s.f) === k.nr, 40);
      expect(w.an, `Kiste ${k.nr}: ${w.spur}`).toBe(true); expect(w.saetze).toContain('becken.blase');
    }
  });
  it('von einer Kiste zur anderen und mit allen Schlüsseln an den Filter', () => {
    for (const von of NASSE) {
      const s = spiel(KUECHE); versetze(s.f, { x: von.x + (von === NASSE[1] ? -1 : 1), y: von.y + 0.2, z: von.z - (von.y ? 0.9 : 0) }); s.r.schritt(); expect(s.f.taucht).toBeTruthy();
      s.r.welt.schluessel.da = s.r.welt.schluessel.noetig; Object.assign(s.r.welt.durchgaenge[FILTER.nr]!, { zustand: 'verriegelt', drin: true, entdeckt: true });
      for (const d of s.r.welt.durchgaenge) if (d.nr !== FILTER.nr && DURCHGAENGE[d.nr]!.hinaus && d.zustand === 'offen') d.zustand = 'zu';
      const w = folge(s, () => vorDurchgang(s.f)?.nr === FILTER.nr, 40); expect(w.an, `von Kiste ${von.nr}: ${w.spur}`).toBe(true);
    }
  });
  it('aus dem Becken wieder hinaus an eine Kiste im Haus', () => {
    for (const von of NASSE) {
      const s = spiel(KUECHE); versetze(s.f, { x: von.x + (von === NASSE[1] ? -1 : 1), y: von.y + 0.2, z: von.z - (von.y ? 0.9 : 0) }); s.r.schritt();
      const k = KAESTEN.find((e) => e.y === 0 && !NASSE.includes(e) && e.x > 36 && e.z < 56) ?? KAESTEN.find((e) => e.y === 0 && !NASSE.includes(e))!; for (const e of s.r.welt.kaesten) e.zustand = e.nr === k.nr ? 'zu' : 'leer';
      const w = folge(s, () => !s.f.taucht && s.f.z < 56.5, 40); expect(w.an, `von Kiste ${von.nr}: ${w.spur}`).toBe(true);
    }
  });
  it('am Fisch steht erst, dass man sich festhalten kann, dann, wie man lenkt; wen eine Qualle erwischt, der liest es', () => {
    const s = spiel(KUECHE), { r, f } = s; let seit: Seit | null = null;
    const satz = (): string | undefined => { const sicht = r.sichtFuer(f.sitz); seit = merke(seit, sicht); return lageAus(sicht, seit, { gier: 0, uebersicht: false }).hinweis?.text; };
    // Am Anfang ist das Alien noch weg, und das steht vor allem anderen da.
    r.welt.alien.pflicht = null;
    versetze(f, { x: 62.5, y: 0.2, z: 58.6 }); r.schritt(); expect(satz()).toBe('becken.blase');
    for (let i = 0; i < 90; i++) { r.schritt(); satz(); }
    const fisch = fischlage(1, r.welt.zeit); Object.assign(f, { x: fisch.x, y: fisch.y - 0.55, z: fisch.z }); expect(satz()).toBe('becken.fisch');
    expect(r.handeln(f.sitz, { art: 'tun' })).toBe(true); r.schritt(); expect(satz()).toBe('becken.reiten');
    const q = quallenlage(3, r.welt.zeit); Object.assign(f, { x: q.x, y: q.y - 0.55, z: q.z }); r.schritt(); expect(f.zustand).toBe('elektrisiert'); expect(satz()).toBe('becken.qualle');
  });
});
