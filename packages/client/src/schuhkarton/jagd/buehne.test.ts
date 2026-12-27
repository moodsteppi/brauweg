/** Die Teile, aus denen die Szene sich zusammensetzt, ohne Grafikkarte. */
import { Group, Mesh, MeshToonMaterial, Object3D, PerspectiveCamera, Vector3, type Bone, type Material, type Vector2, type Vector4 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { DINGE, INNEN, KARTON, MOEBEL, WAENDE, festmacher } from '@brauweg/schuhkarton-kern/jagd/arena';
import type { AlienSicht, DingStand, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';

import { Alienfuehrung, gesteAus, type Buehne } from './alienfuehrung';
import { Figuren, haltungAus } from './figuren';
import { Freiblick, mitFreiblick, wandZwischen } from './freiblick';
import { Alienkamera } from './kamera';
import { JAGDMODELLE } from './modelle/auswahl';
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
  it('wer mitten im Minispiel dazukommt, sieht das Haus keinen Augenblick', () => {
    const b = new Pflichtblende(document.createElement('div'));
    b.bild(1 / 60, true, 'weg');
    expect(b.dichte).toBe(1);
  });
});

describe('Haltung der Menschen', () => {
  it('nimmt den Zustand des Kerns; nur das Hochziehen braucht die Höhe statt des Tempos', () => {
    for (const zustand of ['steht', 'laeuft', 'quetscht', 'kriecht', 'knackt', 'befreit'] as const) expect(haltungAus({ zustand, tempo: 3 })).toEqual({ name: zustand, tempo: 3 });
    expect(haltungAus({ zustand: 'zieht_hoch', tempo: 0, hoch: 0.7 }).tempo).toBeCloseTo(2);
  });
});

/** Alles steht, wo es am Anfang der Runde steht. */
const STEHT: readonly DingStand[] = DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', seit: 0, von: { x: d.x, z: d.z } }));

describe('Alien führen', () => {
  const alien = (m: Partial<AlienSicht> = {}): AlienSicht => ({
    hand: { x: 8, y: 1.6, z: 16 }, greift: false, geste: 'frei', anlauf: null, traegt: null, haelt: null, pflicht: null, ...m,
  } as AlienSicht);
  function stelle() {
    const getan: string[] = [], figuren = new Map<number, Object3D>();
    const gesten = new Proxy({} as Record<string, unknown>, { get: (_, n) => (...a: unknown[]) => { if (n !== 'fuehren') getan.push(String(n)); return a.length; } });
    const modell = { blick: vi.fn(), pflicht: vi.fn() };
    let glas: { x: number; z: number } | null = null, flaeche = 0;
    const b: Buehne = { figur: (id) => figuren.get(id) ?? null, glasVon: () => glas, hoeheUnter: () => flaeche };
    const f = new Alienfuehrung(modell as never, gesten as never, b);
    return { f, getan, figuren, modell, liegtAuf: (h: number) => { flaeche = h; }, insGlas: () => { glas = { x: 2.2, z: 11.6 }; }, zeige: (a: AlienSicht, dt = 0.05) => f.stelle(a, STEHT, 10, a.hand, dt) };
  }
  it('hat für jede Tätigkeit ein Wort, und die Pflicht geht vor', () => {
    expect(gesteAus(alien())).toBe('frei');
    expect(gesteAus(alien({ traegt: { id: 1, seit: 3 } }))).toBe('mensch:1');
    expect(gesteAus(alien({ traegt: { id: 1, seit: 3 }, pflicht: { stufe: 'weg', spiel: 'kessel' } as never }))).toBe('fort');
    expect(gesteAus(alien({ haelt: { nr: 4, seit: 3 }, pflicht: { stufe: 'ruf', spiel: 'kessel' } as never }))).toBe('heben:4');
    expect(gesteAus(alien({ geste: 'wehen' }))).toBe('wehen');
  });
  it('dieselbe Meldung in zwanzig Sichten ist eine Geste', () => {
    const s = stelle(), a = alien({ anlauf: { x: 8, y: 0, z: 7, seit: 9.8, dauer: 0.6 } as never });
    for (let i = 0; i < 20; i++) s.zeige(a);
    expect(s.getan).toEqual(['greifen']);
  });
  it('nimmt die Figur auch, wenn sie erst nach der Meldung da ist, und wirft sie ins Glas', () => {
    const s = stelle(), a = alien({ traegt: { id: 1, seit: 9 } });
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
    const s = stelle(), da = { x: 8, y: 1.6, z: 16 }, dort = { x: 11, y: 1.6, z: 16 };
    s.zeige(alien({ hand: da }));
    for (let i = 0; i < 20; i++) s.zeige(alien({ hand: dort, geste: 'fehlgriff' }));
    expect(s.f.ort!.x).toBe(8);
    s.zeige(alien({ hand: dort }));
    expect(s.f.ort!.x).toBeGreaterThan(8);
    for (let i = 0; i < 20; i++) s.zeige(alien({ hand: dort }));
    expect(s.f.ort!.x).toBeCloseTo(11);
  });
  it('liegt auf dem, was unter ihr ist', () => {
    const s = stelle();
    s.liegtAuf(1.5);
    s.zeige(alien());
    expect(s.f.ort!.y).toBe(1.5);
  });
  it('ein Tisch: heben, solange sie ihn hält, danach ist sie wieder frei', () => {
    const s = stelle(), a = alien({ haelt: { nr: 4, seit: 9 } });
    for (let i = 0; i < 5; i++) s.zeige(a);
    expect([s.getan, s.f.ruht]).toEqual([['heben'], false]);
    s.zeige(alien());
    expect([s.getan, s.f.ruht]).toEqual([['heben', 'abbrechen'], true]);
  });
  it('ein Busch: wehen, einmal', () => {
    const s = stelle(), busch = DINGE.find((d) => d.art === 'busch')!, fliegt = STEHT.map((d): DingStand => (d.nr === busch.nr ? { ...d, x: d.x + 4, lage: 'fliegt', seit: 9.9 } : d));
    for (let i = 0; i < 5; i++) s.f.stelle(alien({ geste: 'wehen' }), fliegt, 10, { x: 8, z: 16 }, 0.05);
    expect(s.getan).toEqual(['wehen']);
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

describe('Schattenfleck unter der Figur', () => {
  const flecken = (m: object): Figuren['flecken'] => {
    const v = new Jagdvorrat('niedrig');
    while (v.schritt());
    const f = new Figuren(v.menschen);
    const s = { ich: { mensch: null }, glaeser: [], dinge: STEHT, menschen: [{ id: 1, x: 8, y: 0, z: 16, winkel: 0, tempo: 0, vy: 0, amBoden: true, zustand: 'steht', gang: null, imGlas: null, blinkt: false, ...m }] } as unknown as Sicht;
    f.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null } as unknown as Ablaufbild, 0.016, () => false, true, festmacher()(STEHT));
    v.entsorgen();
    return f.flecken;
  };
  it('liegt beim Sprung über der Küchenzeile obenauf und wird mit der Höhe kleiner', () => {
    const kiste = MOEBEL.find((m) => m.art === 'zeile')!, luft = { amBoden: false, zustand: 'springt' };
    expect(flecken({ ...luft, x: kiste.x, z: kiste.z, y: kiste.y + 0.6 })[0]![1]).toBeCloseTo(kiste.y);
    const [[, tief, , gross]] = flecken({}) as [[number, number, number, number]], [[, , , klein]] = flecken({ ...luft, y: 0.8 }) as [[number, number, number, number]];
    expect(tief).toBe(0);
    expect(klein).toBeLessThan(gross);
  });
  it('fehlt in einem Durchgang: Unter den Dielen und im Loch liegt kein Licht', () => {
    expect(flecken({ zustand: 'kriecht', gang: { nr: 2 } })).toEqual([]);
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
  it('nimmt die Wände vor der Figur weg, sobald eine zwischen Kamera und Figur steht, und sonst keine', () => {
    const stoff = new MeshToonMaterial(), f = new Freiblick(), g = new Group();
    g.add(new Mesh(undefined, stoff)); f.anwenden(g);
    const s = { uniforms: {} as Record<string, { value: Vector4 }>, fragmentShader: 'void main() {}' };
    stoff.onBeforeCompile(s as never, null as never);
    const k = new PerspectiveCamera(60, 2, 0.1, 100), weg = (): number => s.uniforms.uFreiWand!.value.x;
    const zeige = (kx: number, kz: number, x: number, z: number, dt = 0): number => { k.position.set(kx, 2.6, kz); k.lookAt(x, 1, z); f.stelle(k, { x, y: 0, z }, 800, 400, false, dt); return weg(); };
    // Beide im Schuhkarton, dann steht die Kamera im Haus davor, dann läuft die Figur ihr nach.
    expect(zeige(4, 25, 6, 28)).toBe(0);
    expect(zeige(12, 28, 6, 28)).toBe(1);
    expect(zeige(12, 20, 15, 16)).toBe(0);
    // In der Runde blendet die Wand aus, statt zu verschwinden.
    zeige(4, 25, 6, 28);
    expect(zeige(12, 28, 6, 28, 1 / 60)).toBeGreaterThan(0);
    expect(weg()).toBeLessThan(0.5);
    // Rechnet wie der Zusatz: Ort aus Sicht der Kamera zurück auf x und z des Hauses.
    const p = new Vector3(KARTON.x1, 1.4, 13).applyMatrix4(k.matrixWorldInverse);
    for (const [n, soll] of [['uFreiX', KARTON.x1], ['uFreiZ', 13]] as const) { const a = s.uniforms[n]!.value; expect(a.x * p.x + a.y * p.y + a.z * p.z + a.w).toBeCloseTo(soll); }
  });
  it('kennt jede Wand des Hauses, innen wie außen, und im Garten keine', () => {
    for (const w of WAENDE) {
      // Quer durch die Wand, knapp davor und dahinter.
      const quer = w.b < w.t, a = { x: w.x - (quer ? 0.6 : 0), z: w.z - (quer ? 0 : 0.6) }, b = { x: w.x + (quer ? 0.6 : 0), z: w.z + (quer ? 0 : 0.6) };
      expect([wandZwischen(a, b), wandZwischen(b, a)], w.id).toEqual([true, true]);
    }
    expect(wandZwischen({ x: 14.5, z: -1 }, { x: 14.5, z: 1 })).toBe(true);
    expect(wandZwischen({ x: 14.5, z: 1 }, { x: 14.5, z: -1 })).toBe(true);
    // Quer über die Ecke des Schuhkartons, und mitten im offenen Haus.
    expect(wandZwischen({ x: 7, z: 21 }, { x: 11, z: 27 })).toBe(true);
    expect(wandZwischen({ x: 14, z: 12 }, { x: 15, z: 18 })).toBe(false);
    expect(wandZwischen({ x: INNEN.x1 + 3, z: 5 }, { x: INNEN.x1 + 1, z: 5 })).toBe(false);
  });
  it('beim Alien ist nur der Kreis um seine Hand hell, und am Ende das ganze Haus', () => {
    const f = new Freiblick(), l = (f as unknown as { u: { uFreiLicht: { value: Vector4 } } }).u.uFreiLicht.value;
    f.licht({ x: 20, z: 12 }, 8.5, 0);
    expect(l.toArray()).toEqual([20, 12, 8.5, 1]);
    // Der Kreis folgt der Hand sofort: Was darin liegt, schickt der Server schon.
    f.licht({ x: 24, z: 12 }, 8.5, 1 / 60);
    expect(l.toArray()).toEqual([24, 12, 8.5, 1]);
    f.licht(null, 8.5, 1 / 60);
    expect(l.w).toBeGreaterThan(0.7);
    f.licht(null, 8.5, 0);
    expect(l.w).toBe(0);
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
      // Weit hinaufgeschaut steht die Kamera dicht über dem Boden (`LUFT` in kamera.ts). Läge die Grenze genau dort, zerfiele er in Punkte.
      k.position.y = 0.45; k.lookAt(12, 1.1, 6);
      f.stelle(k, { x: 12, y: 0, z: 6 }, 800, 400);
      expect(bleibt(new Vector3(12 - x * 2, 0.03, 6 - z * 2)), `Boden von unten, Blick ${gier}`).toBe(true);
      expect(bleibt(new Vector3(12 - x * 2, 1, 6 - z * 2)), `Kiste von unten, Blick ${gier}`).toBe(false);
    }
  });
  it('steht auch in einem Stoff nur einmal, der seinen schon hergerichteten Grundstoff aufruft', () => {
    // Doppelte Namen lehnt die Grafikkarte ab, und das Teil fehlt im Bild.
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

  it('ist in Ruhe auf dem Boden und auf jedem Möbel zu sehen', () => {
    for (const { x, y, z } of [{ x: 10, y: 0, z: 16 }, ...MOEBEL]) {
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

  it.each([[844, 390], [390, 844], [1400, 300]])('ist in Ruhe auch vorn auf dem Bücherstapel zu sehen, wo die Kamera der Fläche am nächsten ist: %ix%i', (breite, hoehe) => {
    const { x, y, z } = [...MOEBEL].sort((a, b) => b.z - a.z)[0]!;
    gesten.fuehren({ x, y, z });
    for (let i = 0; i < 90; i++) { gesten.aktualisieren(1 / 30); alien.aktualisieren(1 / 30); }
    const k = zeige(x, y, z, 1, breite / hoehe);
    expect(deckung()).toBeGreaterThan(0.2);
    for (const p of punkte()) expect(weg(k, p, deckung())).toBe(false);
    // Der Arm bleibt auch hier gekürzt.
    expect(weg(k, new Vector3(x, y + 6, z + 5), 1)).toBe(true);
  });

  it('bleibt auch im Anlauf und beim Vorstrecken des Arms', () => {
    const ort = { x: 10, y: 0, z: 16 };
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
  it('der Vorrat baut jedes Modell einmal vor und räumt genau einmal auf', () => {
    const v = new Jagdvorrat('niedrig');
    let n = 1;
    while (v.schritt()) n++;
    expect([n, v.menschen.size, v.glaeser.length]).toEqual([10, 3, 2]);
    const weg = vi.spyOn(v.haus, 'entsorgen');
    v.entsorgen(); v.entsorgen();
    expect(weg).toHaveBeenCalledTimes(1);
  });
});
