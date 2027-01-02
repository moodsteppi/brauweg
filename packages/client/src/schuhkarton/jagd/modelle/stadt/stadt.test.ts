// @vitest-environment jsdom
/** Tropfstadt im Bild gegen den Grundriss im Kern: Niemand läuft durch Mauern, alles steht, wo man dagegenläuft, und die Last bleibt in der Größenordnung eines Zimmers. */
import { Mesh, PerspectiveCamera, SkinnedMesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import { ABFLUSS, BAUCH, BAUPLAETZE, BAUSTOFFE, enge, FARBTOENE, FUNDORTE, LAEDEN, stadtOrt, stadtplan, STADTKOERPER, TORHOEHE, WASSERWERK } from '@brauweg/schuhkarton-kern/jagd/stadt';
import { abnehmer } from '@brauweg/schuhkarton-kern/jagd/stadtleben';

import { Bastler } from '../../../modelle/stil-haus';
import { insBild } from '../../ebene';
import { baueStadt, type Stadtmodell } from './index';
import { baueHaus } from './haeuser';
import { FARBEN, RASSEN } from './kaefer';
import { haltung, Kaeferleben, ROLLEN, WEGE } from './kaeferleben';
import { gezeichneteEcken } from '../../../modelle/stil-haus';

/** Woran einer mit diesem Halbmesser hier stieße: höher als eine Stufe und tiefer als sein Kopf. */
const eng = (x: number, y: number, z: number, r: number, ohne: readonly string[] = []): string[] => STADTKOERPER.filter((f) => !ohne.includes(f.id) && f.y > y + 0.37 && f.y - f.dicke < y + 0.95 && (f.rund ? Math.hypot(x - f.x, z - f.z) < f.b / 2 + r : Math.hypot(Math.max(0, Math.abs(x - f.x) - f.b / 2), Math.max(0, Math.abs(z - f.z) - f.t / 2)) < r)).map((f) => f.id);
const WURF = 12345;
const lageVon = (unruhe = 0) => ({ wurf: WURF, druck: 0.4, fund: { art: 'murmel', ort: 4, mensch: null, fertig: false } as const, unruhe: { 0: unruhe } });
/** Aus örtlichen Maßen ins Bild, auf demselben Weg wie im Spiel: über die Stelle, die der Kern kennt. */
const imBild = (p: [number, number, number]) => insBild(stadtOrt(...p));
function blick(von: [number, number, number], nach: [number, number, number], quer = true): PerspectiveCamera {
  const k = new PerspectiveCamera(60, quer ? 844 / 390 : 390 / 844, 0.1, 200), ort = (p: [number, number, number]) => { const b = imBild(p); return new Vector3(b.x, b.y, b.z); };
  k.position.copy(ort(von)); k.lookAt(ort(nach)); k.updateMatrixWorld(true); return k;
}
function stelle(s: Stadtmodell, kamera: PerspectiveCamera, figur: [number, number, number]): void {
  s.gruppe.updateMatrixWorld(true);
  s.stelle({ zeit: 3, lage: lageVon(), frontWeg: 0, figur: imBild(figur), kamera, menschen: [{ id: 0, ort: imBild(figur), tempo: 0 }] }, 0.05);
}
const last = (s: Stadtmodell): { aufrufe: number; dreiecke: number } => {
  let aufrufe = 0, dreiecke = 0;
  s.gruppe.traverseVisible((o) => { if (!(o instanceof Mesh)) return; const g = o.geometry, n = (g.index ? gezeichneteEcken(g).length : Math.min(g.getAttribute('position').count, g.drawRange.count)) / 3, mal = (g as { instanceCount?: number }).instanceCount ?? 1; if (n * mal === 0) return; aufrufe++; dreiecke += n * mal; });
  return { aufrufe, dreiecke };
};

describe('Bewohner', () => {
  it('alle Wege führen um die Mauern herum, und nirgends springt einer', () => {
    for (const [name, w] of Object.entries(WEGE)) for (const [i, p] of w.punkte.entries()) {
      expect(eng(p.x, p.y, p.z, 0.2), `${name} ${p.x.toFixed(1)}/${p.z.toFixed(1)}`).toEqual([]);
      if (i) expect(Math.abs(p.y - w.punkte[i - 1]!.y), `${name} ${i}`).toBeLessThan(0.2);
    }
  });
  it('wer irgendwo steht, steckt in nichts; nur der Händler steht im Haus, hinter seiner Klappe', () => {
    for (const r of ROLLEN) if (r.ort) expect(eng(r.ort.x, r.ort.y, r.ort.z, 0.16, r.tun === 'verkauft' ? BAUPLAETZE.filter((p) => p.theke || p.immer === 'stand').map((p) => p.id) : []), `${r.tun} ${r.rasse}`).toEqual([]);
  });
  it('drei Völker mit je mindestens vier Farben, und alle kommen auch bei niedriger Güte vor', () => {
    for (const fein of [true, false]) { const l = new Kaeferleben(WURF, fein); for (const r of RASSEN) { expect(FARBEN[r].length).toBeGreaterThanOrEqual(4); expect(new Set(l.alle.filter((k) => k.rasse === r).map((k) => k.farbe)).size, r).toBeGreaterThanOrEqual(4); } }
    expect(new Kaeferleben(WURF, false).alle.length).toBeLessThan(new Kaeferleben(WURF, true).alle.length * 0.7);
  });
  it('jeder Laden hat seinen Händler', () => { expect(ROLLEN.filter((r) => r.tun === 'verkauft')).toHaveLength(BAUPLAETZE.filter((p) => p.theke || p.immer === 'stand').length); });
  it('bleibt ein Mensch stehen, schauen sie ihn an und winken; läuft er vorbei, nicht', () => {
    for (const [tempo, winkt] of [[0, true], [4, false]] as const) {
      const l = new Kaeferleben(WURF, true), wache = l.alle.find((k) => k.rolle.tun === 'huetet')!;
      let gewinkt = false;
      for (let i = 0; i < 80; i++) { l.schritt(i / 20, 0.05, [{ id: 0, x: wache.x - 2.4, y: wache.y, z: wache.z, tempo, unruhe: 0 }], []); gewinkt ||= wache.winkt > 0; }
      expect(gewinkt).toBe(winkt);
    }
  });
  it('wird ihnen einer lästig, winkt keiner mehr: erst tuscheln sie, dann schlagen sie Lärm', () => {
    const e = { rolle: ROLLEN[0]!, phase: 0, gang: 0, winkt: 0, hin: 1 as const, rasse: 'glimmer' as const }, ruhig = { ...haltung(e, 1, 0, null) }, leise = { ...haltung(e, 1, 0, 'tuschelt') }, laut = { ...haltung(e, 1, 0, 'laermt') };
    expect(leise.armLx).toBeLessThan(ruhig.armLx - 1); expect(laut.armRx).toBeLessThan(leise.armRx);
  });
});

describe('Häuser', () => {
  it('jedes Haus schließt oben ab, wo man steht, und ragt nicht in die Gasse', () => {
    for (const p of BAUPLAETZE.filter((e) => !e.immer)) for (const bau of BAUSTOFFE[p.viertel][p.form]) {
      const k = new Bastler(), g = k.gelenk('haus');
      k.an(g, () => baueHaus(k, p, { bau, ton: 1, laden: p.theke ? 'knoepfe' : null, samen: 5 }, false));
      const ort = (k as unknown as { flaechen: { ort: number[] } }).flaechen.ort;
      let oben = -Infinity, mitte = -Infinity, weit = 0;
      for (let i = 0; i < ort.length; i += 3) {
        const [x, y, z] = [ort[i]!, ort[i + 1]!, ort[i + 2]!], dx = Math.abs(x - p.x) - p.b / 2, dz = Math.abs(z - p.z) - p.t / 2, theke = p.theke && Math.hypot(x - p.theke.x, z - p.theke.z) < 0.75;
        if (dx < 0.02 && dz < 0.02) oben = Math.max(oben, y);
        if (dx < -0.4 && dz < -0.4) mitte = Math.max(mitte, y);
        // Bis Kopfhöhe: Schilder und Vordächer hängen darüber.
        if (y < p.y0 + 1.1 && y > p.y0 + 0.2 && !theke) weit = Math.max(weit, dx, dz);
      }
      // Am hinteren Rand dürfen Streichhölzer und Kondensatoren stehen, in der Mitte des Dachs nichts.
      if (!p.spitz) { expect(oben, `${p.id} ${bau}`).toBeGreaterThan(p.y0 + p.h - 0.1); expect(mitte, `${p.id} ${bau}`).toBeLessThan(p.y0 + p.h + 0.12); }
      // So weit ragt nur der Henkel des Bechers zur Seite.
      expect(weit, `${p.id} ${bau}`).toBeLessThan(0.4);
    }
  });
  it('jede Runde stehen mindestens zwölf verschiedene Läden da, und der Fund wird immer jemandem los', () => {
    for (let w = 1; w < 60; w++) {
      const plan = stadtplan(w * 7919), da = new Set(plan.flatMap((p) => (p.laden ? [p.laden] : [])));
      expect(da.size).toBeGreaterThanOrEqual(12); expect(da.size).toBeLessThanOrEqual(LAEDEN.length);
      for (const art of ['knopf', 'murmel', 'muenze'] as const) { const n = abnehmer(w * 7919, art).length; expect(n, `${w} ${art}`).toBeGreaterThanOrEqual(1); expect(n).toBeLessThanOrEqual(3); }
      for (const p of plan) expect(p.ton).toBeLessThan(FARBTOENE);
    }
    expect(FUNDORTE.length).toBeGreaterThan(5);
  });
});

describe('Zwei Viertel', () => {
  it('am Rand wird hoch gebaut, unter dem Bauch niedrig, und keines baut mit dem Zeug des anderen', () => {
    const hoch = (v: 'reich' | 'arm'): number => { const l = BAUPLAETZE.filter((p) => p.viertel === v && !p.immer); return l.reduce((s, p) => s + p.y0 + p.h, 0) / l.length; };
    expect(hoch('reich')).toBeGreaterThan(hoch('arm') * 1.35);
    for (const p of BAUPLAETZE.filter((e) => e.viertel === 'arm')) expect(p.y0 + p.h, p.id).toBeLessThan(BAUCH.y);
    for (const form of ['kiste', 'rund'] as const) for (const bau of BAUSTOFFE.arm[form]) expect(BAUSTOFFE.reich[form] as readonly string[]).not.toContain(bau);
  });
  it('in beiden leben alle drei Völker', () => {
    const l = new Kaeferleben(WURF, true);
    l.schritt(1, 0.05, [], []);
    for (const unten of [true, false]) expect(new Set(l.alle.filter((k) => (enge(k.x, k.z) > 0.5) === unten).map((k) => k.rasse)).size, String(unten)).toBe(3);
  });
});

describe('Last', () => {
  const ANSICHTEN: readonly [string, [number, number, number], [number, number, number], [number, number, number]][] = [
    ['beim Hineinkommen', [0, 2.1, -1.2], [0.1, 1.5, 3], [0, TORHOEHE, 0.9]], ['am Wasserwerk', [2.4, 1.5, 1.3], [WASSERWERK.x, 1.2, WASSERWERK.z], [4.2, 0.3, 1.3]], ['unter dem Abfluss', [6.2, 1.6, 4.9], [ABFLUSS.x, 1.3, ABFLUSS.z], [4.7, 0.3, 4.2]],
    ['im Osten hinauf', [10.9, 1, 5.6], [10.6, 3.2, 1], [10.9, 0.3, 4]], ['vom Dach', [-1, 2.4, 1.6], [9, 1.2, 4], [-1.1, 1.55, 2.4]],
  ];
  // Vom Dach überblickt man die ganze Stadt auf einmal, so eng steht alles beieinander. Das Haus kostet derweil nichts: Drinnen ist davon höchstens etwas durch das Loch zu sehen.
  for (const [guete, grenze] of [['hoch', 185_000], ['niedrig', 105_000]] as const) it(`bei Güte ${guete}`, () => {
    const s = baueStadt({ guete });
    s.bereite(WURF, true);
    const zahlen = ANSICHTEN.map(([name, von, nach, figur]) => { stelle(s, blick(von, nach), figur); const l = last(s); return `${name}: ${l.aufrufe} Aufrufe, ${Math.round(l.dreiecke)} Dreiecke`; });
    if (process.env.ZAHLEN) console.log(guete, zahlen.join(' | '));
    for (const [, von, nach, figur] of ANSICHTEN) { stelle(s, blick(von, nach), figur); const l = last(s); expect(l.aufrufe).toBeLessThanOrEqual(22); expect(l.dreiecke).toBeLessThan(grenze); }
    // Wer draußen ist, bezahlt nichts.
    s.stelle(null, 0.05); expect(last(s).aufrufe).toBe(0);
    s.gruppe.traverse((o) => { if (o instanceof SkinnedMesh) expect(o.castShadow || o.receiveShadow).toBe(false); });
    s.entsorgen();
  });
});
