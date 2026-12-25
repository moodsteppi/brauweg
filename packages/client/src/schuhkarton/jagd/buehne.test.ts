/** Die Teile, aus denen die Szene sich zusammensetzt, ohne Grafikkarte. */
import { Group, Mesh, MeshToonMaterial, Object3D, PerspectiveCamera, Vector3, type Bone, type Material, type Vector2, type Vector4 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { EBENE, FEST, KLETTERSTELLEN, richtungVon } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { AlienSicht, BauwerkArt, Flaeche, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { BAUWERKE, KLETTERN } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Alienfuehrung, gesteAus, type Buehne } from './alienfuehrung';
import { Bauplatz, hubIn } from './bauplatz';
import { Figuren, haltungAus, kletterArt } from './figuren';
import { Freiblick, mitFreiblick } from './freiblick';
import { Alienkamera } from './kamera';
import { JAGDMODELLE } from './modelle/auswahl';
import { ZERFALLDAUER, zerfalldauer, type Bauangaben } from './modelle/bauwerke';
import { Jagdvorrat } from './modelle/vorrat';
import { Pflichtblende } from './pflichtblende';
import type { Ablaufbild } from './spielablauf';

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
    const getan: string[] = [], griff: Punkt3[] = [], figuren = new Map<number, Object3D>();
    const gesten = new Proxy({} as Record<string, unknown>, { get: (_, n) => (...a: unknown[]) => { if (n === 'abreissen') griff.push(a[0] as Punkt3); if (n !== 'fuehren') getan.push(n === 'tragen' ? 'tragen' : `${String(n)}`); return a.length; } });
    const modell = { blick: vi.fn(), pflicht: vi.fn() };
    let glas: { x: number; z: number } | null = null;
    const b: Buehne = { figur: (id) => figuren.get(id) ?? null, wagen: () => new Object3D(), glasVon: () => glas, bauwerk: () => ({ x: 8, y: 0, z: 7 }), wackle: () => undefined };
    const f = new Alienfuehrung(modell as never, gesten as never, b);
    return { f, getan, griff, figuren, modell, insGlas: () => { glas = { x: 1, z: 13 }; }, zeige: (a: AlienSicht, dt = 0.05, gebaut: readonly Flaeche[] = []) => f.stelle(a, 10, a.hand, dt, gebaut) };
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
  it('über einem Pappdach liegt die Hand auf dem Dach, über einer Rampe auf deren Schräge', () => {
    const dach: Flaeche = { id: 'bauwerk-1', x: 8, z: 7, b: 2.4, t: 2.4, y: 1.7, dicke: 0.15, deckt: true, bauwerk: 1 };
    const rampe: Flaeche = { id: 'bauwerk-2', x: 12, z: 10, b: 3.6, t: 1.1, y: 2.5, dicke: 0, deckt: false, bauwerk: 2, schraege: { achse: 'x', y1: 0 } };
    const s = stelle();
    s.zeige(alien(), 0.05, [dach, rampe]);
    expect(s.f.ort!.y).toBeCloseTo(1.7);
    s.f.neu();
    s.zeige(alien({ hand: { x: 12, y: 3, z: 10 } }), 0.05, [dach, rampe]);
    expect(s.f.ort!.y).toBeCloseTo(1.25);
  });
  it('packt Dach und Rampe von oben, eine Leiter an den Sprossen', () => {
    const dach: Flaeche = { id: 'bauwerk-1', x: 8, z: 7, b: 2.4, t: 2.4, y: 1.7, dicke: 0.15, deckt: true, bauwerk: 1 };
    const packe = (gebaut: readonly Flaeche[]): Punkt3 => { const s = stelle(); s.zeige(alien({ hand: { x: 9.2, y: 3.3, z: 7 }, reisst: { bauwerk: 1, seit: 9 } as never }), 0.05, gebaut); return s.griff[0]!; };
    expect(packe([dach])).toMatchObject({ x: 9.2, z: 7 });
    expect(packe([dach]).y).toBeCloseTo(1.8);
    expect(packe([])).toEqual({ x: 8, y: 1, z: 7 });
  });
  it('bleibt an der Kante eines Bauwerks oben, wenn sie im Bild ein Haar daneben steht', () => {
    const dach: Flaeche = { id: 'bauwerk-1', x: 8, z: 7, b: 2.4, t: 2.4, y: 1.7, dicke: 0.15, deckt: true, bauwerk: 1 };
    const s = stelle(), hoeheBei = (x: number): number => { s.f.neu(); s.zeige(alien({ hand: { x, y: 3.3, z: 7 } }), 0.05, [dach]); return s.f.ort!.y; };
    expect(hoeheBei(9.2002)).toBeCloseTo(1.7);
    expect(hoeheBei(9.3)).toBe(0);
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
    const zustaende: string[] = [], tiefen: unknown[] = [], lager = {
      nimm: vi.fn(() => ({ gruppe: new Group(), zustand: (n: string, a?: Bauangaben) => { zustaende.push(n); if (n === 'zerbricht') tiefen.push(a?.tiefe); }, aktualisieren: () => undefined, benutzen: () => undefined, entsorgen: () => undefined }) as never),
      gib: vi.fn(),
    };
    return { b: new Bauplatz(lager), lager, zustaende, tiefen };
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
  describe('Ballonkorb', () => {
    const boden = { x: 4, y: 2.5, z: 6, viertel: 2 as const, hoehe: 5 };
    const korb = (hub: number, id = 7): Sicht => sicht({ bauwerke: [{ id, art: 'ballonkorb', ort: boden, hub, wackelt: 0 }] });
    const zeige = (b: Bauplatz, von: Sicht, bis: Sicht, t: number, neu = bis): void => b.stelle(neu, 0.016, false, (w) => hubIn({ von, bis, t }, w));
    const hoehe = (b: Bauplatz): number => b.gruppe.children[0]!.position.y;

    it('steht auf seiner Höhe und gleitet zwischen zwei Sichten', () => {
      const { b } = bau();
      b.stelle(korb(3), 0.016, false);
      expect(hoehe(b)).toBeCloseTo(5.5);
      const hoehen = [0, 0.25, 0.5, 1].map((t) => { zeige(b, korb(3), korb(3.07), t); return hoehe(b); });
      hoehen.forEach((h, i) => expect(h).toBeCloseTo([5.5, 5.5175, 5.535, 5.57][i]!));
    });
    it('zerfällt, wo er war, fällt bis auf seine Baustelle, und der nächste dort beginnt unten', () => {
      const { b, zustaende, tiefen } = bau();
      zeige(b, korb(4), korb(4), 1);
      zeige(b, korb(4), korb(4), 1, sicht({}));
      expect(zustaende.at(-1)).toBe('zerbricht');
      expect(hoehe(b)).toBeCloseTo(6.5);
      expect(tiefen).toEqual([4]);
      // Aus vier Metern fällt es länger, als ein Haufen am Boden zu sehen ist.
      b.stelle(sicht({}), ZERFALLDAUER, false);
      expect(b.gruppe.children).toHaveLength(1);
      b.stelle(sicht({ baustellen: [{ id: 8, art: 'ballonkorb', ort: boden, fortschritt: 0, drin: {} }] }), zerfalldauer(4) - ZERFALLDAUER, false);
      expect(b.gruppe.children).toHaveLength(1);
      expect(hoehe(b)).toBeCloseTo(2.5);
      // Die angezeigten Sichten hinken der neuesten nach und kennen ihn noch nicht.
      zeige(b, sicht({}), sicht({}), 1, korb(0.07, 9));
      expect(hoehe(b)).toBeCloseTo(2.5);
    });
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

describe('Schattenfleck im Sprung', () => {
  it('liegt auf dem gebauten Dach und nicht auf dem Boden darunter', () => {
    const v = new Jagdvorrat('niedrig');
    while (v.schritt());
    const f = new Figuren(v.menschen, 'niedrig');
    const m = { id: 1, x: 8, y: 2.3, z: 7, winkel: 0, tempo: 0, vy: 1, amBoden: false, zustand: 'springt', klettertAn: null, haende: null, imGlas: null, blinkt: false, zeichen: null };
    const s = { ich: { mensch: null }, menschen: [m], glaeser: [] } as unknown as Sicht;
    const dach: Flaeche = { id: 'bauwerk-1', x: 8, z: 7, b: 2.4, t: 2.4, y: 1.7, dicke: 0.15, deckt: true, bauwerk: 1 };
    const hoehe = (gebaut: readonly Flaeche[]): number => {
      f.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null } as unknown as Ablaufbild, 0.016, () => false, () => 'leiter', () => null, true, gebaut);
      return f.flecken[0]![1];
    };
    expect(hoehe([])).toBe(0);
    expect(hoehe([dach])).toBeCloseTo(1.7);
    f.entsorgen(); v.entsorgen();
  });
  it('bleibt an der mittleren Leiter auf der Ebene, auf der sie steht, auch wenn die Figur im Bild zurückrückt', () => {
    const v = new Jagdvorrat('niedrig');
    while (v.schritt());
    const f = new Figuren(v.menschen, 'niedrig'), w = KLETTERSTELLEN.find((k) => k.id === 'leiter-mitte')!, zu = richtungVon(w.viertel);
    // Dort, wo der Kern sie hinstellt.
    const ort = { x: w.x - zu.x * KLETTERN.abstand, y: w.y0 + 1, z: w.z - zu.z * KLETTERN.abstand, winkel: Math.atan2(zu.x, zu.z) };
    const m = { id: 1, ...ort, tempo: 0, vy: 0, amBoden: false, zustand: 'klettert', klettertAn: w.id, haende: null, imGlas: null, blinkt: false, zeichen: null };
    const s = { ich: { mensch: null }, menschen: [m], glaeser: [] } as unknown as Sicht;
    // Eine Sekunde: Dann ist sie ganz zurückgerückt und steht im Bild neben der Ebene.
    f.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null } as unknown as Ablaufbild, 1, () => false, () => 'leiter', () => null, true);
    const ebene = FEST.find((e) => e.id === 'e1-hinten')!, [, y, z] = f.flecken[0]!;
    expect(z).toBeGreaterThan(ebene.z + ebene.t / 2);
    expect(y).toBe(EBENE.e1);
    f.entsorgen(); v.entsorgen();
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
  it('lässt den Boden unter den Füßen stehen und nichts sonst, wohin man auch schaut', () => {
    const stoff = new MeshToonMaterial(), f = new Freiblick(), g = new Group();
    g.add(new Mesh(undefined, stoff)); f.anwenden(g);
    const s = { uniforms: {} as Record<string, { value: Vector4 }>, fragmentShader: 'void main() {}' };
    stoff.onBeforeCompile(s as never, null as never);
    const k = new PerspectiveCamera(62, 2, 0.1, 100);
    for (let gier = 0; gier < 6; gier += Math.PI / 4) {
      const x = Math.sin(gier), z = Math.cos(gier);
      k.position.set(12 - x * 3.4, 2.1, 6 - z * 3.4); k.lookAt(12, 1.1, 6);
      f.stelle(k, { x: 12, y: 0, z: 6 }, 800, 400);
      const oben = s.uniforms.uFreiOben!.value, bleibt = (p: Vector3) => { const q = p.applyMatrix4(k.matrixWorldInverse); return oben.x * q.x + oben.y * q.y + oben.z * q.z < oben.w; };
      expect(bleibt(new Vector3(12 - x, 0, 6 - z)), `Boden, Blick ${gier}`).toBe(true);
      // Dicht vor der Figur genauso wie dicht vor der Kamera.
      for (const m of [0.5, 2.5]) expect(bleibt(new Vector3(12 - x * m, 1, 6 - z * m)), `${m} m davor, Blick ${gier}`).toBe(false);
      // Weit hinaufgeschaut steht die Kamera 0,3 m über dem Boden. Die Grenze lag einmal genau darauf, und er löste sich in Punkte auf.
      k.position.y = 0.3; k.lookAt(12, 1.1, 6);
      f.stelle(k, { x: 12, y: 0, z: 6 }, 800, 400);
      expect(bleibt(new Vector3(12 - x * 2, 0.03, 6 - z * 2)), `Boden von unten, Blick ${gier}`).toBe(true);
      expect(bleibt(new Vector3(12 - x * 2, 1, 6 - z * 2)), `Kiste von unten, Blick ${gier}`).toBe(false);
    }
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

describe('Handschatten beim Zielen', () => {
  // Er ist die einzige Zielmarke des Alien. Arm und Schatten stecken in einem Netz, und der Arm löst sich in Ruhe auf.
  const alien = JAGDMODELLE.alien({ guete: 'niedrig' }), gesten = JAGDMODELLE.gesten(alien), f = new Freiblick();
  f.anwenden(alien.gruppe);
  const shader: { uniforms: Record<string, { value: unknown }>; vertexShader: string; fragmentShader: string }[] = [];
  alien.gruppe.traverse((o) => {
    for (const m of [(o as Mesh).material ?? []].flat() as Material[]) {
      const s = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <common>\nvoid main() {}' };
      m.onBeforeCompile(s as never, null as never);
      shader.push(s);
    }
  });
  const umriss = shader.find((s) => s.uniforms.uSchatten)!;
  const schatten = (() => { let k: Bone | null = null; alien.gruppe.traverse((o) => { if (o.name === 'handschatten') k = o as Bone; }); return k!; })();
  /** Die Ausnahme für Schatten und Druckwelle, so wie sie im Zusatz steht: Gilt sie hier, und bis zu welcher Deckung? */
  const zeichen = /if \((.+) && vDeckung < ([\d.]+)\) return;/.exec(umriss.fragmentShader)!;
  const ausnahme = (nah: Vector2, hand: Vector4): boolean => new Function('uFreiNah', 'uFreiHand', `return ${zeichen[1]!};`)(nah, hand) as boolean;
  /** Rechnet wie der Zusatz in `freiblick.ts`: Ist der Bildpunkt an dieser Stelle weg? `deckung` ist 1 für Haut und Strich. */
  const weg = (k: PerspectiveCamera, welt: Vector3, deckung: number): boolean => {
    const p = welt.clone().applyMatrix4(k.matrixWorldInverse), nah = umriss.uniforms.uFreiNah!.value as Vector2, hand = umriss.uniforms.uFreiHand!.value as Vector4;
    if (zeichen.index < umriss.fragmentShader.indexOf('discard', umriss.fragmentShader.indexOf('void freierBlick')) && ausnahme(nah, hand) && deckung < Number(zeichen[2])) return false;
    return -p.z < nah.x || (hand.w > 0 && p.distanceTo(new Vector3(hand.x, hand.y, hand.z)) > hand.w);
  };
  const zeige = (x: number, y: number, z: number, ruhe: number, seiten = 844 / 390): PerspectiveCamera => {
    const k = new PerspectiveCamera(22, seiten, 1, 140), l = new Alienkamera().bild(0, { x, z }, seiten);
    k.position.set(l.ort.x, l.ort.y, l.ort.z);
    k.rotation.set(-l.neigung, l.gier + Math.PI, 0, 'YXZ');
    f.naehe(k, { x, y, z }, false, ruhe);
    return k;
  };
  /** Mitte und Rand des Schattens, wie das Modell ihn gerade hinlegt. */
  const punkte = (): Vector3[] => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].map(([a, b]) => new Vector3(a, 0, b).applyMatrix4(schatten.matrix));
  const deckung = (): number => umriss.uniforms.uSchatten!.value as number;

  it('ist in Ruhe auf dem Boden und auf jeder Plattform zu sehen', () => {
    expect(FEST.length).toBeGreaterThan(5);
    for (const { x, y, z } of [{ x: 10, y: 0, z: 10 }, ...FEST]) {
      gesten.fuehren({ x, y, z });
      for (let i = 0; i < 90; i++) { gesten.aktualisieren(1 / 30); alien.aktualisieren(1 / 30); }
      const k = zeige(x, y, z, 1);
      expect(deckung()).toBeGreaterThan(0.2);
      for (const p of punkte()) expect(weg(k, p, deckung()), `Fläche ${x}/${y}/${z}`).toBe(false);
      // Der Arm bleibt dabei bis auf die Hand zurückgezogen.
      expect(weg(k, new Vector3(x, y + 6, z + 5), 1)).toBe(true);
      expect(weg(k, new Vector3(x, y + 4.5, z), 1)).toBe(false);
    }
  });

  it.each([[844, 390], [960, 331], [1400, 300]])('ist in Ruhe auch über dem vorderen Sims zu sehen, wo die Kamera der Fläche am nächsten ist: %ix%i', (breite, hoehe) => {
    const { x, y, z } = FEST.filter((s) => s.y === Math.max(...FEST.map((e) => e.y))).sort((a, b) => b.z - a.z)[0]!;
    expect([y, z > 11]).toEqual([7.5, true]);
    gesten.fuehren({ x, y, z });
    for (let i = 0; i < 90; i++) { gesten.aktualisieren(1 / 30); alien.aktualisieren(1 / 30); }
    const k = zeige(x, y, z, 1, breite / hoehe);
    expect(deckung()).toBeGreaterThan(0.2);
    for (const p of punkte()) expect(weg(k, p, deckung())).toBe(false);
    // Der Arm bleibt auch hier gekürzt.
    expect(weg(k, new Vector3(x, y + 6, z + 5), 1)).toBe(true);
  });

  it('bleibt auch im Anlauf und beim Vorstrecken des Arms', () => {
    const ort = { x: 10, y: 0, z: 10 };
    gesten.fuehren(ort);
    for (let i = 0; i < 90; i++) { gesten.aktualisieren(1 / 30); alien.aktualisieren(1 / 30); }
    gesten.greifen(ort, { dauer: 0.6 });
    for (let i = 0; i < 30; i++) {
      gesten.aktualisieren(1 / 30); alien.aktualisieren(1 / 30);
      const k = zeige(ort.x, ort.y, ort.z, Math.max(0, 1 - i / 6));
      for (const p of punkte()) expect(weg(k, p, deckung())).toBe(false);
    }
  });

  it('gilt nur dem Bild des Alien: Beim Menschen hält sonst ein Finger mit Schatten die Sicht auf die eigene Figur zu', () => {
    const f = new Freiblick(), { uFreiNah, uFreiHand } = (f as unknown as { u: { uFreiNah: { value: Vector2 }; uFreiHand: { value: Vector4 } } }).u;
    // So ruft die Szene den Menschen auf, in der Hand und sonst.
    for (const fuss of [null, { x: 5, y: 0, z: 5 }]) {
      f.stelle(new PerspectiveCamera(62, 2, 0.12, 140), fuss, 844, 390, true);
      expect(ausnahme(uFreiNah.value, uFreiHand.value)).toBe(false);
    }
    // Wer nichts auf den Boden malt, kennt die Größe nicht; der Zusatz darf dort nicht danach fragen.
    expect(mitFreiblick('void main() {}')).not.toContain('vDeckung');
  });
});

describe('Modelle', () => {
  it('der Vorrat baut jedes Modell einmal vor und gibt Zurückgelegtes wieder aus', () => {
    const v = new Jagdvorrat('niedrig');
    let n = 1;
    while (v.schritt()) n++;
    expect(n).toBeGreaterThan(10);
    expect([v.menschen.size, v.bauwerkmuster.length]).toEqual([3, BAUWERKE.length]);
    const art: BauwerkArt = 'leiter', a = v.nimm(art);
    expect(v.nimm(art)).not.toBe(a);
    v.gib(art, 2.5, a);
    expect(v.nimm(art)).toBe(a);
    v.entsorgen(); v.entsorgen();
  });
});
