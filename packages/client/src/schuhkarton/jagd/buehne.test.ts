/** Die Teile, aus denen die Szene sich zusammensetzt, ohne Grafikkarte. */
import { Group, Mesh, MeshToonMaterial, Object3D, PerspectiveCamera, ShaderLib, Vector3, type Bone, type Material, type Vector2, type Vector4 } from 'three';
import { describe, expect, it, vi } from 'vitest';

import { DINGE, MOEBEL, PAPPE, festmacher, obersteFlaeche } from '@brauweg/schuhkarton-kern/jagd/arena';
import { ROHREBENE } from '@brauweg/schuhkarton-kern/jagd/rohre';
import { SKINS } from '@brauweg/schuhkarton-kern/jagd/skins';
import type { AlienSicht, DingStand, Hausstand, Punkt3, Sicht, SkinId } from '@brauweg/schuhkarton-kern/jagd/typen';
import { SCHLAG } from '@brauweg/schuhkarton-kern/jagd/werte';

import { SCHWEBEN } from '../modelle/alien/jagdgesten';
import { Alienfuehrung, gesteAus, type Buehne } from './alienfuehrung';
import type { Ebene } from './ebene';
import { Figuren, haltungAus } from './figuren';
import { Freiblick, mitFreiblick } from './freiblick';
import { Alienkamera } from './kamera';
import { JAGDMODELLE, type Menschfigur } from './modelle/auswahl';
import { GLAS, GLASPLATZ, GLASZEITEN } from './modelle/glaslage';
import { Jagdvorrat } from './modelle/vorrat';
import { Pflichtblende } from './pflichtblende';
import type { Ablaufbild } from './spielablauf';

describe('Pflichtblende', () => {
  const lauf = (b: Pflichtblende, n: number, fort: boolean, stufe: 'geht' | 'weg' | 'kommt' | null, fliegt = false): number => { let da = 0; for (let i = 0; i < n; i++) if (b.bild(1 / 60, fort, stufe, fliegt)) da++; return da; };
  it('zeichnet noch einen Augenblick, lässt das letzte Bild dann stehen und geht beim Umdrehen weiter', () => {
    const b = new Pflichtblende();
    expect(lauf(b, 5, false, null)).toBe(5);
    const noch = lauf(b, 180, true, 'geht');
    expect(noch).toBeGreaterThan(20); expect(noch).toBeLessThan(40);
    expect(lauf(b, 60, true, 'weg')).toBe(0);
    expect(lauf(b, 5, true, 'kommt')).toBe(5);
    expect(lauf(b, 5, false, null)).toBe(5);
    // Beim nächsten Mal von vorn.
    expect(lauf(b, 180, true, 'geht')).toBe(noch);
  });
  it('zeichnet jedes Bild des Flugs, auch wenn er bis in das Spiel dauert, und zählt erst ab der Ankunft', () => {
    const b = new Pflichtblende();
    expect(lauf(b, 200, true, 'geht', true)).toBe(200);
    expect(lauf(b, 50, true, 'weg', true)).toBe(50);
    const noch = lauf(b, 180, true, 'weg');
    expect(noch).toBeGreaterThan(20); expect(noch).toBeLessThan(40);
    // Zurück endet der Flug vielleicht erst nach dem Umdrehen.
    expect(lauf(b, 60, true, 'kommt', true)).toBe(60);
    expect(lauf(b, 5, false, null, true)).toBe(5);
  });
  it('wer das Handy dabei dreht, sieht das Haus trotzdem: Danach kommt noch genau ein Bild', () => {
    const b = new Pflichtblende();
    lauf(b, 200, true, 'weg');
    b.nochmal();
    expect(lauf(b, 10, true, 'weg')).toBe(1);
  });
});

describe('Haltung der Menschen', () => {
  it('nimmt den Zustand des Kerns; nur das Hochziehen braucht die Höhe statt des Tempos', () => {
    for (const zustand of ['steht', 'laeuft', 'quetscht', 'kriecht', 'knackt'] as const) expect(haltungAus({ zustand, tempo: 3, amBoden: true })).toEqual({ name: zustand, tempo: 3 });
    expect(haltungAus({ zustand: 'zieht_hoch', tempo: 0, amBoden: false, hoch: 0.7 }).tempo).toBeCloseTo(2);
  });
  it('im Flitzer sitzt man, auch wenn er durch die Luft fliegt; erst daneben liegt man', () => {
    expect(haltungAus({ zustand: 'faehrt', tempo: 6, amBoden: true, imAuto: true })).toEqual({ name: 'faehrt', tempo: 6 });
    expect(haltungAus({ zustand: 'geworfen', tempo: 6, amBoden: false, rest: 1, imAuto: true }).name).toBe('haengt_im_auto');
    expect(haltungAus({ zustand: 'geworfen', tempo: 6, amBoden: false, rest: 1 }).name).toBe('fliegt');
  });
  it('in der Hand zählt nicht das Tempo, sondern wie weit der Takt ist, auch im Flitzer', () => {
    expect(haltungAus({ zustand: 'zappelt', tempo: 6, amBoden: false, takt: 0.4 })).toEqual({ name: 'zappelt', tempo: 0.4 });
    expect(haltungAus({ zustand: 'zappelt', tempo: 6, amBoden: false, takt: 0.4, imAuto: true })).toEqual({ name: 'haengt_im_auto', tempo: 0.4 });
    // Eben gepackt, und wer ihn hat, steht noch nicht in der Meldung: Der Takt fängt gerade erst an.
    expect(haltungAus({ zustand: 'zappelt', tempo: 6, amBoden: false })).toEqual({ name: 'zappelt', tempo: 0 });
  });
  it('klettern sieht nach Klettern aus', () => { expect(haltungAus({ zustand: 'klettert', tempo: 0, amBoden: false })).toEqual({ name: 'klettert', tempo: 0 }); });
  it('wer umgeworfen wird, rudert in der Luft und liegt danach, bis die Zeit um ist', () => {
    expect(haltungAus({ zustand: 'geworfen', tempo: 7, amBoden: false, rest: 1 })).toEqual({ name: 'fliegt', tempo: 7 });
    expect(haltungAus({ zustand: 'geworfen', tempo: 2, amBoden: true, rest: 0.4 })).toEqual({ name: 'liegt', tempo: 0.4 });
  });
});

/** Alles steht, wo es am Anfang der Runde steht. */
const STEHT: readonly DingStand[] = DINGE.map((d) => ({ nr: d.nr, x: d.x, z: d.z, lage: 'steht', seit: 0, von: { x: d.x, z: d.z } }));
const HAUSSTAND: Hausstand = { dinge: STEHT, streiche: [] };

describe('Alien führen', () => {
  const alien = (m: Partial<AlienSicht> = {}): AlienSicht => ({
    nr: 0, hand: { x: 8, y: 1.6, z: 16 }, geste: 'ruhig', greift: false, anlauf: null, traegt: null, haelt: null, waffe: null, flitzer: null, kreatur: null, schlag: null, pannen: [], pflicht: null, horcht: null, ...m,
  });
  function stelle() {
    const getan: string[] = [], angaben: unknown[][] = [], figuren = new Map<number, Object3D>();
    const gesten = new Proxy({} as Record<string, unknown>, { get: (_, n) => (...a: unknown[]) => { if (n !== 'fuehren') { getan.push(String(n)); angaben.push(a); } return a.length; } });
    const modell = { blick: vi.fn(), pflicht: vi.fn(), stimmung: vi.fn(), neu: vi.fn() };
    let karton: { x: number; z: number } | null = null, flaeche = 0;
    const b: Buehne = { figur: (id) => figuren.get(id) ?? null, imKarton: () => karton, hoeheUnter: () => flaeche };
    const f = new Alienfuehrung(modell as never, gesten as never, b);
    return { f, getan, angaben, figuren, modell, liegtAuf: (h: number) => { flaeche = h; }, insKarton: () => { karton = { x: 25, z: 34.6 }; }, zeige: (a: AlienSicht, dt = 0.05) => f.stelle(a, STEHT, 10, a.hand, dt) };
  }
  it('hat für jede Tätigkeit ein Wort, und die Pflicht geht vor', () => {
    expect(gesteAus(alien())).toBe('frei');
    expect(gesteAus(alien({ traegt: { id: 1, seit: 3 } }))).toBe('mensch:1');
    expect(gesteAus(alien({ traegt: { id: 1, seit: 3 }, pflicht: { stufe: 'geht', spiel: 'kessel', seit: 9 } as never }))).toBe('fort');
    expect(gesteAus(alien({ haelt: { nr: 4, seit: 3 } }))).toBe('heben:4');
    expect(gesteAus(alien({ waffe: { art: 'netz', seit: 3 } }))).toBe('heben:waffe');
    expect(gesteAus(alien({ schlag: { x: 8, y: 0, z: 9, seit: 3, dauer: 0.45 } }))).toBe('schlagen:3');
    expect(gesteAus(alien({ geste: 'wehen' }))).toBe('wehen');
  });
  it('dieselbe Meldung in zwanzig Sichten ist eine Geste', () => {
    const s = stelle(), a = alien({ anlauf: { x: 8, y: 0, z: 7, seit: 9.8, dauer: 0.6 } as never });
    for (let i = 0; i < 20; i++) s.zeige(a);
    expect(s.getan).toEqual(['greifen']);
  });
  it('schlägt einmal zu, so spät eingestiegen, wie die Meldung kam, liegt bis zum Einschlag fest und gleitet dann der Hand nach', () => {
    const s = stelle(), schlag = { x: 9, y: 0, z: 17, seit: 9.9, dauer: 0.45 };
    for (let i = 0; i < 8; i++) s.zeige(alien({ schlag, geste: 'schlagen' }));
    const [ort, wie] = s.angaben[0] as [object, { seit: number }];
    expect([s.getan, ort, wie]).toEqual([['schlagen'], { x: 9, y: 0, z: 17 }, { dauer: 0.45, umkreis: SCHLAG.umkreis, seit: expect.closeTo(0.1, 5) as number }]);
    expect([s.f.ort!.x, s.f.ort!.z]).toEqual([9, 17]);
    // Der Aufschlag ist gemeldet, und im Kern fährt sie schon weiter: Das ist dieselbe Geste und keine neue. Sie folgt in einem Zug und schießt nicht darüber hinaus.
    let alt = 9, groesster = 0;
    for (let i = 0; i < 24; i++) { s.zeige(alien({ hand: { x: 12, y: 0, z: 17 }, geste: 'schlagen' }), 1 / 60); groesster = Math.max(groesster, s.f.ort!.x - alt); expect(s.f.ort!.x).toBeGreaterThanOrEqual(alt - 1e-9); alt = s.f.ort!.x; }
    expect(s.getan).toEqual(['schlagen']);
    expect(alt).toBeCloseTo(12, 5);
    expect(groesster).toBeLessThan(0.5);
  });
  it('trägt die Waffe wie ein Ding, und mit dem Zumachen ist die Hand fort', () => {
    const s = stelle(), a = alien({ waffe: { art: 'magnet', seit: 9 } });
    for (let i = 0; i < 5; i++) s.zeige(a);
    expect(s.getan).toEqual(['heben']);
    expect(gesteAus(alien({ waffe: { art: 'magnet', seit: 9 }, pflicht: { stufe: 'geht', spiel: 'magnet' } }))).toBe('fort');
  });
  it('nimmt die Figur auch, wenn sie erst nach der Meldung da ist, und wirft sie über den Rand in den Schuhkarton', () => {
    const s = stelle(), a = alien({ traegt: { id: 1, seit: 9 } });
    s.zeige(a);
    expect([s.getan, s.f.haelt(1)]).toEqual([[], false]);
    s.figuren.set(1, new Object3D());
    s.zeige(a); s.zeige(a);
    expect([s.getan, s.f.haelt(1)]).toEqual([['tragen'], true]);
    s.insKarton();
    s.zeige(alien());
    expect(s.getan).toEqual(['tragen', 'einwerfen']);
    expect(s.angaben[1]).toEqual([{ x: 25, y: 0, z: 34.6 }, { rand: PAPPE.hoehe }]);
    // Bis sie unten steht, gehört sie noch dem Wurf.
    expect(s.f.haelt(1)).toBe(true);
    for (let i = 0; i < 25; i++) s.zeige(alien());
    expect(s.f.haelt(1)).toBe(false);
  });
  it('schleudert die Figur weg: Die Hand schwingt in die Richtung aus, und die Figur gehört ihr sofort nicht mehr', () => {
    const s = stelle();
    s.figuren.set(1, new Object3D());
    s.zeige(alien({ traegt: { id: 1, seit: 9 } }));
    for (let i = 0; i < 4; i++) s.zeige(alien({ geste: 'werfen', wurf: { x: 0, z: 1 } }));
    expect([s.getan, s.angaben[1], s.f.haelt(1)]).toEqual([['tragen', 'werfen'], [{ x: 0, z: 1 }], false]);
  });
  it('nach einem Fehlgriff folgt sie sofort wieder, statt stehen zu bleiben und dann nachzuspringen', () => {
    const s = stelle(), hand = { x: 8, y: 1.6, z: 16 };
    s.zeige(alien({ hand, anlauf: { x: 8, y: 0, z: 16, seit: 9.8, dauer: 0.2 } as never }), 1 / 60);
    // Der Finger zieht derweil weiter, und die gezeigte Hand zieht mit.
    let x = 8;
    for (let i = 0; i < 60; i++) {
      x += 0.1; s.zeige(alien({ hand: { ...hand, x }, geste: 'fehlgriff' }), 1 / 60);
      if (i > 14) expect(s.f.ort!.x).toBeCloseTo(x, 5);
    }
  });
  it('liegt auf dem, was unter ihr ist', () => {
    const s = stelle();
    s.liegtAuf(1.5);
    s.zeige(alien());
    expect(s.f.ort!.y).toBe(1.5);
  });
  it('eine Kiste: heben, solange sie sie hält, danach ist sie wieder frei', () => {
    const s = stelle(), a = alien({ haelt: { nr: 4, seit: 9 } });
    for (let i = 0; i < 5; i++) s.zeige(a);
    expect([s.getan, s.f.ruht]).toEqual([['heben'], false]);
    s.zeige(alien());
    expect([s.getan, s.f.ruht]).toEqual([['heben', 'loslassen'], true]);
  });
  it('die Kreatur: Auch sie hebt die Hand hoch, sonst zappelte sie über den Fingern', () => {
    const s = stelle();
    for (let i = 0; i < 5; i++) s.zeige(alien({ kreatur: { seit: 9 } }));
    expect([s.getan, s.f.ruht]).toEqual([['heben'], false]);
    s.zeige(alien());
    expect([s.getan, s.f.ruht]).toEqual([['heben', 'loslassen'], true]);
  });
  it('ein Busch: wehen, einmal', () => {
    const s = stelle(), busch = DINGE.find((d) => d.art === 'busch')!, fliegt = STEHT.map((d): DingStand => (d.nr === busch.nr ? { ...d, x: d.x + 4, lage: 'fliegt', seit: 9.9 } : d));
    for (let i = 0; i < 5; i++) s.f.stelle(alien({ geste: 'wehen' }), fliegt, 10, { x: 8, z: 16 }, 0.05);
    expect(s.getan).toEqual(['wehen']);
  });
  it('meldet dem Modell jede Stufe einmal und lässt die Hand los, sobald es weg muss', () => {
    const s = stelle();
    for (const stufe of ['geht', 'geht', 'weg', 'kommt'] as const) s.zeige(alien({ pflicht: { stufe, spiel: 'suppe', seit: 9 } as never }));
    expect(s.f.ort).toBeNull();
    s.zeige(alien());
    expect(s.modell.pflicht.mock.calls.map(([a]) => (a as { stufe: string } | null)?.stufe ?? null)).toEqual(['geht', 'weg', 'kommt', null]);
    expect(s.getan).toContain('abbrechen');
    expect(s.f.ort).not.toBeNull();
  });
});

/** Nur die Figuren aus dem Jagdvorrat, gebaut wie dort: Wer sonst nichts daraus braucht, wartet nicht auf Haus, Garten und Stadt. Dass der Vorrat genau diese führt, prüft „der Vorrat baut jedes Modell einmal vor". */
const nurFiguren = () => {
  const menschen = new Map<number, Menschfigur>(SKINS.map((farbe) => [farbe, JAGDMODELLE.mensch({ guete: 'niedrig', farbe })]));
  return { menschen, entsorgen: (): void => { for (const m of menschen.values()) m.entsorgen(); } };
};

describe('Behalten', () => {
  it('wer raus ist, steht in seinem Glas auf dem Tisch, auch wenn die Sicht ihn nicht mehr als Figur nennt; aus dem Tunnel sieht man ihn nicht', () => {
    const v = nurFiguren();
    const zeige = (lage: 'haus' | 'raus', ebene: Ebene = 'oben', sekunden = 9): { da: boolean; ort: number[] } => {
      const f = new Figuren(v.menschen), ich = { id: 0, x: 40, y: 0, z: 30, winkel: 0, tempo: 0, vy: 0, amBoden: true, zustand: 'steht', gang: null, blinkt: false };
      const s = { ich: { mensch: 0, rolle: 'mensch' }, sitze: [], stand: [{ id: 0, lage: 'haus', faenge: 0 }, { id: 1, lage, faenge: lage === 'raus' ? 3 : 0 }], ...HAUSSTAND, menschen: [ich] } as unknown as Sicht;
      for (let t = 0; t <= sekunden; t += 0.1) f.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null } as unknown as Ablaufbild, 0.1, () => false, true, festmacher()(HAUSSTAND), ebene);
      const { visible, position } = v.menschen.get(1)!.gruppe;
      return { da: visible, ort: position.toArray() };
    };
    expect(zeige('haus').da).toBe(false);
    for (const ebene of ['tunnel', 'rohr'] as const) expect(zeige('raus', ebene).da).toBe(false);
    expect(zeige('raus')).toEqual({ da: true, ort: [GLASPLATZ[1].x, GLASPLATZ[1].y, GLASPLATZ[1].z + GLAS.vorn] });
    // Gerade erst behalten: Er fällt von oben hinein.
    expect(zeige('raus', 'oben', 0).ort[1]).toBeGreaterThan(GLASPLATZ[1].y + 2);
    expect(zeige('raus', 'oben', GLASZEITEN.faellt + 0.1).ort[1]).toBeCloseTo(GLASPLATZ[1].y, 5);
    v.entsorgen();
  });
});

describe('Skins', () => {
  it('jeder trägt das Modell seiner Figur; die übrigen bleiben weg, und mit der nächsten Runde wechselt es', () => {
    const v = nurFiguren(), f = new Figuren(v.menschen);
    const zeige = (...skins: SkinId[]): number[] => {
      const menschen = skins.map((_, id) => ({ id, x: 40 + id, y: 0, z: 30, winkel: 0, tempo: 0, vy: 0, amBoden: true, zustand: 'steht', gang: null, blinkt: false }));
      const s = { ich: { mensch: null }, sitze: skins.map((skin, mensch) => ({ mensch, skin })), stand: [], ...HAUSSTAND, menschen } as unknown as Sicht;
      f.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null } as unknown as Ablaufbild, 0.016, () => false, true, festmacher()(HAUSSTAND));
      for (const [id, skin] of skins.entries()) { expect(f.gruppeVon(id)).toBe(v.menschen.get(skin)!.gruppe); expect(v.menschen.get(skin)!.gruppe.position.x).toBe(40 + id); }
      return [...v.menschen].filter(([, m]) => m.gruppe.visible).map(([skin]) => skin);
    };
    expect(zeige(5, 0)).toEqual([0, 5]);
    // Sie tauschen, und einer bekommt die einer Nummer, die diesmal niemand hat: Die leere Nummer darf ihn nicht verstecken.
    expect(zeige(0, 5, 3)).toEqual([0, 3, 5]);
    const hell = vi.spyOn(v.menschen.get(5)!, 'umrande');
    f.umrande(1, true);
    expect(hell).toHaveBeenCalledWith(true);
    // In der Hand war sie gekippt; wer das Modell danach bekommt, steht wieder gerade.
    v.menschen.get(5)!.gruppe.rotation.x = 1;
    expect(zeige(5)).toEqual([5]);
    expect(v.menschen.get(5)!.gruppe.rotation.x).toBe(0);
    expect(hell).toHaveBeenLastCalledWith(false);
    v.entsorgen();
  });
});

describe('Im Fluchtfilm', () => {
  it('neigt sich eine Figur um die Hüfte, egal wohin sie schaut', () => {
    const v = nurFiguren(), f = new Figuren(v.menschen), s = { ich: { mensch: 0 }, sitze: [], stand: [], ...HAUSSTAND, menschen: [] } as unknown as Sicht;
    for (const gier of [0, 0.8, Math.PI / 2, 2.4, -1.9]) for (const neigt of [0, 0.7, -1.2]) {
      f.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null } as unknown as Ablaufbild, 0.016, () => false, true, festmacher()(HAUSSTAND), 'oben', null, { mensch: 0, bild: { x: 3, y: 2, z: -5, gier, neigt, haltung: 'steht', tempo: 0 }, sitz: null });
      const { gruppe } = v.menschen.get(0)!, huefte = new Vector3(0, 0.55, 0).applyQuaternion(gruppe.quaternion).add(gruppe.position), oben = new Vector3(0, 1, 0).applyQuaternion(gruppe.quaternion);
      for (const [ist, soll] of [[huefte, [3, 2.55, -5]], [oben, [Math.sin(neigt) * Math.sin(gier), Math.cos(neigt), Math.sin(neigt) * Math.cos(gier)]]] as const) ist.toArray().forEach((n, i) => expect(n).toBeCloseTo(soll[i]!, 5));
    }
    v.entsorgen();
  });
});

describe('Schattenfleck unter der Figur', () => {
  const flecken = (m: object): Figuren['flecken'] => {
    const v = nurFiguren();
    const f = new Figuren(v.menschen);
    const s = { ich: { mensch: null }, sitze: [], stand: [], ...HAUSSTAND, menschen: [{ id: 1, x: 8, y: 0, z: 16, winkel: 0, tempo: 0, vy: 0, amBoden: true, zustand: 'steht', gang: null, blinkt: false, ...m }] } as unknown as Sicht;
    f.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null } as unknown as Ablaufbild, 0.016, () => false, true, festmacher()(HAUSSTAND));
    v.entsorgen();
    return f.flecken;
  };
  it('liegt beim Sprung über einer Kiste obenauf und wird mit der Höhe kleiner', () => {
    const kiste = MOEBEL.find((m) => m.art === 'fernsehbank')!, luft = { amBoden: false, zustand: 'springt' };
    expect(flecken({ ...luft, x: kiste.x, z: kiste.z, y: kiste.y + 0.6 })[0]![1]).toBeCloseTo(kiste.y);
    const [[, tief, , gross]] = flecken({}) as [[number, number, number, number]], [[, , , klein]] = flecken({ ...luft, y: 0.8 }) as [[number, number, number, number]];
    expect(tief).toBe(0);
    expect(klein).toBeLessThan(gross);
  }, 120_000); // Baut dreimal alle Figuren. Bis zum 02.01.2027 war es jedes Mal der ganze Vorrat: in der CI 17 bis 19 Sekunden, auf einem langsamen Rechner 32.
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
    const s = { uniforms: {} as Record<string, { value: { w: number; x: number } }>, vertexShader: 'void main() {}', fragmentShader: 'void main() {}' };
    stoff.onBeforeCompile(s as never, null as never);
    const k = new PerspectiveCamera(60, 2, 0.1, 100);
    f.stelle(k, { x: 0, y: 0, z: -4 }, 800, 400);
    expect(s.uniforms.uFreiFigur!.value.w).toBeGreaterThan(0);
    f.stelle(k, null, 800, 400);
    expect(s.uniforms.uFreiFigur!.value.w).toBe(0);
  });
  it('steht auch in einem Stoff nur einmal, der seinen schon hergerichteten Grundstoff aufruft', () => {
    // Doppelte Namen lehnt die Grafikkarte ab, und das Teil fehlt im Bild.
    const grund = new MeshToonMaterial(), geist = new MeshToonMaterial(), g = new Group(), f = new Freiblick();
    geist.onBeforeCompile = (s, r) => grund.onBeforeCompile(s, r);
    g.add(new Mesh(undefined, grund), new Mesh(undefined, geist));
    f.anwenden(g);
    const s = { uniforms: {} as Record<string, unknown>, vertexShader: 'void main() {}', fragmentShader: 'void main() {}' };
    geist.onBeforeCompile(s as never, null as never);
    expect(s.fragmentShader.match(/uniform vec4 uFreiFigur/g)).toHaveLength(1);
    expect(s.fragmentShader.match(/freierBlick\(\);/g)).toHaveLength(1);
    expect(s.uniforms.uFreiFigur).toBeDefined();
  });
  it('macht Haut und Umriss des Alien durchscheinend, sonst nichts', () => {
    const v = new Jagdvorrat('niedrig').alles(), f = new Freiblick(), durch = (wurzel: Object3D): boolean[] => {
      const aus: boolean[] = [];
      f.anwenden(wurzel);
      wurzel.traverse((o) => {
        for (const m of [(o as Mesh).material ?? []].flat() as Material[]) {
          const s = { ...(m instanceof MeshToonMaterial ? ShaderLib.toon : ShaderLib.basic), uniforms: {} };
          m.onBeforeCompile(s as never, null as never);
          aus.push(/korn < uFreiDurch/.test(s.fragmentShader));
        }
      });
      return aus;
    };
    expect(durch(v.aliens[0]!.gruppe)).toEqual([true, true]);
    expect(durch(v.aliens[1]!.gruppe)).toEqual([true, true]);
    expect(durch(v.haus.gruppe)).not.toContain(true);
    v.entsorgen();
  });
});

describe('Handschatten beim Zielen', () => {
  // Er ist die einzige Zielmarke des Alien. Arm und Schatten stecken in einem Netz, und der Arm löst sich in Ruhe auf.
  const alien = JAGDMODELLE.alien({ guete: 'niedrig' }), gesten = JAGDMODELLE.gesten(alien, SCHWEBEN.fuerSich), f = new Freiblick();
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
    const k = new PerspectiveCamera(22, seiten, 1, 190), l = new Alienkamera().bild(0, { x, z }, seiten);
    k.position.set(l.ort.x, l.ort.y, l.ort.z);
    k.rotation.set(-l.neigung, l.gier + Math.PI, 0, 'YXZ');
    f.naehe(k, { x, y, z }, false, ruhe);
    return k;
  };
  /** Mitte und Rand des Schattens, wie das Modell ihn gerade hinlegt. */
  const punkte = (): Vector3[] => [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]].map(([a, b]) => new Vector3(a, 0, b).applyMatrix4(schatten.matrix));
  const deckung = (): number => umriss.uniforms.uSchatten!.value as number;

  /** Worüber die Hand schwebt, jede Höhe einmal. */
  const FLAECHEN = [...new Map(MOEBEL.filter((m) => obersteFlaeche(m.x, m.z, [m])).map((m) => [m.y.toFixed(1), m])).values()];
  it('ist in Ruhe auf dem Boden und auf jedem Möbel zu sehen', () => {
    for (const { x, y, z } of [{ x: 10, y: 0, z: 16 }, ...FLAECHEN]) {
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

  it.each([[844, 390], [390, 844], [1400, 300]])('ist in Ruhe auch vorn auf der Fläche zu sehen, wo die Kamera der Fläche am nächsten ist: %ix%i', (breite, hoehe) => {
    const { x, y, z } = MOEBEL.filter((m) => obersteFlaeche(m.x, m.z, [m])).sort((a, b) => b.z - a.z)[0]!;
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
    expect([n, v.menschen.size]).toEqual([14 + SKINS.length, SKINS.length]);
    // In dieser Reihenfolge und unter diesen Nummern suchen die Proben oben ihre Figur (`nurFiguren`).
    expect([...v.menschen.keys()]).toEqual(SKINS);
    const weg = vi.spyOn(v.haus, 'entsorgen');
    v.entsorgen(); v.entsorgen();
    expect(weg).toHaveBeenCalledTimes(1);
  });
});

describe('Tritte', () => {
  it('hört nur, wen dieses Gerät sieht, die eigene Figur auch im Blick aus ihren Augen, und nie eine in der Hand', () => {
    const v = nurFiguren(), gehoert: { ort: Punkt3; hoehe: number }[] = [];
    const f = new Figuren(v.menschen, undefined, (t, ort, hoehe) => { if (t.art === 'fuss') gehoert.push({ ort, hoehe }); }), fest = festmacher()(HAUSSTAND);
    const laufe = (id: number, y = 0, inHand = false): number => {
      gehoert.length = 0;
      for (let i = 0; i < 60; i += 1) {
        const m = { id, x: 40 + i * 0.08, y, z: 30, winkel: Math.PI / 2, tempo: 4.8, vy: 0, amBoden: true, zustand: 'laeuft', gang: null, blinkt: false };
        const s = { ich: { mensch: 0 }, sitze: [], stand: [], ...HAUSSTAND, menschen: [m] } as unknown as Sicht;
        f.stelle({ von: s, bis: s, neu: s, t: 1, eigen: null } as unknown as Ablaufbild, 1 / 60, () => inHand, false, fest);
      }
      return gehoert.length;
    };
    expect(laufe(1)).toBeGreaterThan(2);
    expect(gehoert[0]!.ort).toMatchObject({ y: 0, z: 30 });
    expect(laufe(0)).toBeGreaterThan(2);
    expect(laufe(1, ROHREBENE)).toBe(0);
    expect(laufe(1, 0, true)).toBe(0);
    v.entsorgen();
  });
});
