/** Die Teile, aus denen die Szene sich zusammensetzt, ohne Grafikkarte. */
import { Group, Mesh, MeshToonMaterial, Object3D, PerspectiveCamera, Vector3, type Vector4 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import type { AlienSicht, BauwerkArt, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Alienfuehrung, gesteAus, type Buehne } from './alienfuehrung';
import { Bauplatz } from './bauplatz';
import { haltungAus, kletterArt } from './figuren';
import { Freiblick, mitFreiblick } from './freiblick';
import { BAUWERKARTEN, ZERFALLDAUER } from './modelle/bauwerke';
import { Jagdvorrat } from './modelle/vorrat';
import { Pflichtblende } from './pflichtblende';

describe('Pflichtblende', () => {
  const lauf = (b: Pflichtblende, n: number, fort: boolean, stufe: 'geht' | 'weg' | 'kommt' | null) => { let da = true; for (let i = 0; i < n; i++) da = b.bild(1 / 60, fort, stufe); return da; };
  it('ist zu, bevor das Alien weg ist, und geht erst nach einem frischen Bild auf', () => {
    const halter = document.createElement('div'), b = new Pflichtblende(halter);
    expect(lauf(b, 5, false, null)).toBe(true);
    expect(b.platz.style.visibility).toBe('hidden');
    expect(lauf(b, 30, true, 'geht')).toBe(false);
    expect([b.dichte, Number(b.platz.style.opacity)]).toEqual([1, 1]);
    lauf(b, 5, true, 'kommt');
    // Das erste Bild danach wird gezeichnet, aber noch ganz verdeckt.
    expect(b.bild(1 / 60, false, null)).toBe(true);
    expect(b.dichte).toBe(1);
    lauf(b, 40, false, null);
    expect([b.dichte, b.platz.style.visibility]).toEqual([0, 'hidden']);
    b.entsorgen();
    expect(halter.children).toHaveLength(0);
  });
  it('wer mitten im Minispiel dazukommt, sieht die Arena keinen Augenblick', () => {
    const b = new Pflichtblende(document.createElement('div'));
    b.bild(1 / 60, true, 'weg');
    expect(b.dichte).toBe(1);
  });
});

describe('Haltung der Menschen', () => {
  const l = { zustand: 'steht' as const, tempo: 0, vy: 0, klettertAn: null, haende: null };
  const art = () => 'netz' as const;
  it('übersetzt den Zustand des Kerns in den des Modells', () => {
    expect(haltungAus(l, art).name).toBe('steht');
    expect(haltungAus({ ...l, zustand: 'klettert', klettertAn: 'x' }, art).name).toBe('klettert_netz');
    expect(haltungAus({ ...l, zustand: 'springt', vy: 3 }, art).name).toBe('springt');
    expect(haltungAus({ ...l, zustand: 'springt', vy: 14 }, art).name).toBe('fliegt');
    expect(haltungAus({ ...l, zustand: 'laeuft', haende: 'brett' }, art).name).toBe('traegt_brett');
    expect(haltungAus({ ...l, zustand: 'traegt', haende: 'ballon' }, art).name).toBe('traegt_ballon');
    expect(haltungAus({ ...l, zustand: 'zieht_hoch', hoch: 0.7 }, art).tempo).toBeCloseTo(2);
  });
  it('kennt auch gebaute Leitern und Seile', () => {
    const s = { bauwerke: [{ id: 4, art: 'hakenseil' }, { id: 5, art: 'leiter' }] } as unknown as Sicht;
    expect(['leiter-links', 'bauwerk-4', 'bauwerk-5'].map((id) => kletterArt(s, id))).toEqual(['leiter', 'seil', 'leiter']);
  });
});

describe('Alien führen', () => {
  const alien = (m: Partial<AlienSicht> = {}): AlienSicht => ({
    hand: { x: 8, y: 1.6, z: 7 }, greift: false, geste: 'frei', anlauf: null, traegt: null, reisst: null, klopft: null, schuettelt: null, geblendet: false, pflicht: null, tascheZahl: 0, ...m,
  } as AlienSicht);
  function stelle() {
    const getan: string[] = [], figuren = new Map<number, Object3D>();
    const gesten = new Proxy({} as Record<string, unknown>, { get: (_, n) => (...a: unknown[]) => { if (n !== 'fuehren') getan.push(n === 'tragen' ? 'tragen' : `${String(n)}`); return a.length; } });
    const modell = { blick: vi.fn(), pflicht: vi.fn() };
    let glas: { x: number; z: number } | null = null;
    const b: Buehne = { figur: (id) => figuren.get(id) ?? null, wagen: () => new Object3D(), glasVon: () => glas, bauwerk: () => null, wackle: () => undefined };
    const f = new Alienfuehrung(modell as never, gesten as never, b);
    return { f, getan, figuren, modell, insGlas: () => { glas = { x: 1, z: 13 }; }, zeige: (a: AlienSicht, dt = 0.05) => f.stelle(a, 10, a.hand, dt) };
  }
  it('hat für jede Tätigkeit ein Wort, und die Pflicht geht vor', () => {
    expect(gesteAus(alien())).toBe('frei');
    expect(gesteAus(alien({ traegt: { art: 'mensch', id: 1, seit: 3 } as never }))).toBe('mensch:1');
    expect(gesteAus(alien({ traegt: { art: 'mensch', id: 1, seit: 3 } as never, geblendet: true }))).toBe('geblendet');
    expect(gesteAus(alien({ geblendet: true, pflicht: { stufe: 'weg', spiel: 'kessel' } as never }))).toBe('fort');
    expect(gesteAus(alien({ klopft: { x: 1, y: 0, z: 1, seit: 4 } as never, pflicht: { stufe: 'ruf', spiel: 'kessel' } as never }))).toBe('klopfen:4');
  });
  it('dieselbe Meldung in zwanzig Sichten ist eine Geste', () => {
    const s = stelle(), a = alien({ anlauf: { x: 8, y: 0, z: 7, seit: 9.8, dauer: 0.6 } as never });
    for (let i = 0; i < 20; i++) s.zeige(a);
    expect(s.getan).toEqual(['greifen']);
  });
  it('nimmt die Figur auch, wenn sie erst nach der Meldung da ist, und wirft sie ins Glas', () => {
    const s = stelle(), a = alien({ traegt: { art: 'mensch', id: 1, seit: 9 } as never });
    s.zeige(a);
    expect([s.getan, s.f.haelt(1)]).toEqual([[], false]);
    s.figuren.set(1, new Object3D());
    s.zeige(a); s.zeige(a);
    expect([s.getan, s.f.haelt(1)]).toEqual([['tragen'], true]);
    s.insGlas();
    s.zeige(alien());
    expect(s.getan).toEqual(['tragen', 'einwerfen']);
    // Bis sie unten steht, gehört sie noch dem Wurf.
    expect(s.f.haelt(1)).toBe(true);
    for (let i = 0; i < 25; i++) s.zeige(alien());
    expect(s.f.haelt(1)).toBe(false);
  });
  it('nach einem Fehlgriff steht die Hand noch, wo sie zugriff, während der Finger schon weiter ist', () => {
    const s = stelle(), da = { x: 8, y: 1.6, z: 7 }, dort = { x: 16, y: 1.6, z: 7 };
    s.zeige(alien({ hand: da }));
    for (let i = 0; i < 20; i++) s.zeige(alien({ hand: dort, geste: 'fehlgriff' }));
    expect(s.f.ort!.x).toBe(8);
    s.zeige(alien({ hand: dort }));
    expect(s.f.ort!.x).toBeGreaterThan(8);
    for (let i = 0; i < 20; i++) s.zeige(alien({ hand: dort }));
    expect(s.f.ort!.x).toBeCloseTo(16);
  });
  it('meldet dem Modell jede Stufe einmal und lässt die Hand los, wenn es geht', () => {
    const s = stelle();
    for (const stufe of ['ruf', 'ruf', 'geht', 'geht', 'weg', 'kommt'] as const) s.zeige(alien({ pflicht: { stufe, spiel: 'suppe' } as never }));
    s.zeige(alien());
    expect(s.modell.pflicht.mock.calls.map(([a]) => (a as { stufe: string } | null)?.stufe ?? null)).toEqual(['ruf', 'geht', 'weg', 'kommt', null]);
    expect(s.getan).toContain('abbrechen');
    expect(s.f.pflicht).toBeNull();
  });
});

describe('Bauplatz', () => {
  const ort = { x: 4, y: 0, z: 6, viertel: 2 as const, hoehe: 2.5 };
  function bau() {
    const zustaende: string[] = [], lager = {
      nimm: vi.fn(() => ({ gruppe: new Group(), zustand: (n: string) => zustaende.push(n), aktualisieren: () => undefined, benutzen: () => undefined, entsorgen: () => undefined }) as never),
      gib: vi.fn(),
    };
    return { b: new Bauplatz(lager), lager, zustaende };
  }
  const sicht = (m: object): Sicht => ({ baustellen: [], bauwerke: [], ...m }) as unknown as Sicht;
  it('aus der Baustelle wird dasselbe Modell fertig, obwohl die Nummer wechselt', () => {
    const { b, lager, zustaende } = bau();
    b.stelle(sicht({ baustellen: [{ id: 1, art: 'leiter', ort, fortschritt: 0, drin: 1 }] }), 0.1, false);
    b.stelle(sicht({ baustellen: [{ id: 1, art: 'leiter', ort, fortschritt: 0.5, drin: 2 }] }), 0.1, false);
    b.stelle(sicht({ bauwerke: [{ id: 7, art: 'leiter', ort, wackelt: 0 }] }), 0.1, false);
    expect(lager.nimm).toHaveBeenCalledTimes(1);
    expect(zustaende).toEqual(['baustelle', 'im_bau', 'fertig']);
  });
  it('Abgerissenes zerfällt und geht zurück ins Lager, nach der Rückkehr ohne Zerfall', () => {
    for (const frisch of [false, true]) {
      const { b, lager, zustaende } = bau();
      b.stelle(sicht({ bauwerke: [{ id: 7, art: 'rampe', ort, wackelt: 0 }] }), 0.1, false);
      b.stelle(sicht({}), 0.1, frisch);
      expect(zustaende.includes('zerbricht')).toBe(!frisch);
      expect(lager.gib).toHaveBeenCalledTimes(frisch ? 1 : 0);
      b.stelle(sicht({}), ZERFALLDAUER, false);
      expect(lager.gib).toHaveBeenCalledTimes(1);
      expect(b.gruppe.children).toHaveLength(0);
    }
  });
  it('der Geist wechselt das Modell nur mit der Art', () => {
    const { b, lager, zustaende } = bau();
    b.geist({ art: 'leiter', ort, passt: true });
    b.geist({ art: 'leiter', ort: { ...ort, x: 5 }, passt: false });
    b.geist({ art: 'rampe', ort, passt: true });
    b.geist(null);
    expect(lager.nimm).toHaveBeenCalledTimes(2);
    expect(lager.gib).toHaveBeenCalledTimes(2);
    expect(zustaende).toEqual(['geist_passt', 'geist_passt_nicht', 'geist_passt']);
  });
});

describe('Freiblick', () => {
  it('setzt sich vor jeden Stoff und trennt dessen Programm von dem ohne', () => {
    expect(mitFreiblick('void main() {\n x; }')).toMatch(/void main\(\) \{\s+freierBlick\(\);/);
    const stoff = new MeshToonMaterial(), g = new Group();
    g.add(new Mesh(undefined, stoff));
    const vorher = stoff.customProgramCacheKey(), f = new Freiblick();
    f.anwenden(g); f.anwenden(g);
    // Einmal, auch wenn beide Rollen dasselbe Modell herrichten.
    expect(stoff.customProgramCacheKey().match(/\|frei/g)).toHaveLength(1);
    expect(stoff.customProgramCacheKey()).not.toBe(vorher);
    const s = { uniforms: {} as Record<string, { value: { w: number; x: number } }>, fragmentShader: 'void main() {}' };
    stoff.onBeforeCompile(s as never, null as never);
    const k = new PerspectiveCamera(60, 2, 0.1, 100);
    f.stelle(k, { x: 0, y: 0, z: -4 }, 800, 400);
    expect(s.uniforms.uFreiFigur!.value.w).toBeGreaterThan(0);
    f.stelle(k, null, 800, 400);
    expect(s.uniforms.uFreiFigur!.value.w).toBe(0);
  });
  it('lässt die Wände des Kartons stehen, solange Kamera und Figur darin sind', () => {
    const stoff = new MeshToonMaterial(), f = new Freiblick(), g = new Group();
    g.add(new Mesh(undefined, stoff)); f.anwenden(g);
    const s = { uniforms: {} as Record<string, { value: Vector4 }>, fragmentShader: 'void main() {}' };
    stoff.onBeforeCompile(s as never, null as never);
    expect(s.fragmentShader).toContain('if (x < 0.12 || x > 23.88 || z < 0.12) return;');
    // Rechnet wie der Zusatz: Ort aus Sicht der Kamera zurück auf x und z der Arena.
    const welt = (k: PerspectiveCamera, p: Vector3) => { const q = p.clone().applyMatrix4(k.matrixWorldInverse); return (['uFreiX', 'uFreiZ'] as const).map((n) => { const a = s.uniforms[n]!.value; return a.x * q.x + a.y * q.y + a.z * q.z + a.w; }); };
    const k = new PerspectiveCamera(70, 2, 0.1, 100);
    k.position.set(0.45, 2.1, 3.7); k.lookAt(0.3, 1, 0.3);
    f.stelle(k, { x: 0.3, y: 0, z: 0.3 }, 800, 400);
    const [x, z] = welt(k, new Vector3(-0.05, 1.4, 2));
    expect(x).toBeCloseTo(-0.05); expect(z).toBeCloseTo(2);
    // Steht jemand draußen auf dem Tisch, muss man durch die Wand sehen können.
    f.stelle(k, { x: -4, y: 0, z: 3 }, 800, 400);
    expect(welt(k, new Vector3(-0.05, 1.4, 2))).toEqual([12, 12]);
  });
  it('steht auch in einem Stoff nur einmal, der seinen schon hergerichteten Grundstoff aufruft', () => {
    // So ist die Bauvorschau gebaut. Doppelte Namen lehnt die Grafikkarte ab, und die Vorschau fehlt im Bild.
    const grund = new MeshToonMaterial(), geist = new MeshToonMaterial(), g = new Group(), f = new Freiblick();
    geist.onBeforeCompile = (s, r) => grund.onBeforeCompile(s, r);
    g.add(new Mesh(undefined, grund), new Mesh(undefined, geist));
    f.anwenden(g);
    const s = { uniforms: {} as Record<string, unknown>, fragmentShader: 'void main() {}' };
    geist.onBeforeCompile(s as never, null as never);
    expect(s.fragmentShader.match(/uniform vec4 uFreiFigur/g)).toHaveLength(1);
    expect(s.fragmentShader.match(/freierBlick\(\);/g)).toHaveLength(1);
    expect(s.uniforms.uFreiFigur).toBeDefined();
  });
});

describe('Modelle', () => {
  it('der Vorrat baut jedes Modell einmal vor und gibt Zurückgelegtes wieder aus', () => {
    const v = new Jagdvorrat('niedrig');
    let n = 1;
    while (v.schritt()) n++;
    expect(n).toBeGreaterThan(10);
    expect([v.menschen.size, v.bauwerkmuster.length]).toEqual([3, BAUWERKARTEN.length]);
    const art: BauwerkArt = 'leiter', a = v.nimm(art);
    expect(v.nimm(art)).not.toBe(a);
    v.gib(art, 2.5, a);
    expect(v.nimm(art)).toBe(a);
    v.entsorgen(); v.entsorgen();
  });
});
