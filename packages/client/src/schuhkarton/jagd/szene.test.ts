/** Die ganze Szene mit echten Modellen und echtem Spielablauf. Nur die Grafikkarte ist ein Stellvertreter, der mitschreibt. */
import type { Material, Mesh, Object3D, PerspectiveCamera, Vector2, Vector4 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DINGE, INNEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DT } from '@brauweg/schuhkarton-kern/jagd/werte';

interface Uniformen { uFreiFigur: { value: Vector4 }; uFreiHand: { value: Vector4 }; uFreiNah: { value: Vector2 }; uFreiLicht: { value: Vector4 } }

/** Übersetzt wie three: je Zeichenfläche einmal und noch einmal, wenn ein Stoff sich ändert und sein Schlüssel neu ist. */
class Zeichner {
  static alle: Zeichner[] = [];
  readonly domElement = document.createElement('canvas');
  readonly shadowMap = {};
  readonly info = { render: { calls: 0, triangles: 0 }, programs: [] };
  private readonly stoffe = new Map<Material, { version: number; programme: Set<string>; uniformen: Uniformen }>();
  /** Beim nächsten Übersetzen gibt die Grafikkarte auf. */
  kaputt = false;
  constructor() { Zeichner.alle.push(this); }
  setPixelRatio(): void {} setSize(): void {} setViewport(): void {} dispose(): void {} forceContextLoss(): void {}
  getContext() { return { isContextLost: () => false }; }
  compile(o: Object3D): void { if (this.kaputt) throw new Error('Speicher voll'); this.uebersetze(o); }
  render(szene: Object3D, _: PerspectiveCamera): void { szene.updateMatrixWorld(); this.uebersetze(szene); }
  private uebersetze(o: Object3D): void {
    o.traverseVisible((n) => { for (const m of [(n as Mesh).material ?? []].flat()) this.stoff(m); });
  }
  private stoff(m: Material): void {
    const da = this.stoffe.get(m) ?? { version: -1, programme: new Set<string>(), uniformen: {} as Uniformen };
    this.stoffe.set(m, da);
    if (da.version === m.version) return;
    da.version = m.version;
    const schluessel = m.customProgramCacheKey();
    if (da.programme.has(schluessel)) return;
    da.programme.add(schluessel);
    const s = { uniforms: {}, vertexShader: '', fragmentShader: 'void main() {}' };
    m.onBeforeCompile(s as never, this as never);
    da.uniformen = s.uniforms as Uniformen;
  }
  /** Jeder Schlüssel, zu dem es hier schon ein Programm gibt. */
  get programme(): Set<string> { return new Set([...this.stoffe.values()].flatMap((s) => [...s.programme])); }
  /** Die Werte, mit denen diese Zeichenfläche alle Stoffe mit diesem Schlüssel gerade zeichnet. */
  werte(schluessel: string): Uniformen[] {
    return [...this.stoffe].filter(([m]) => m.customProgramCacheKey().startsWith(schluessel)).map(([, s]) => s.uniformen);
  }
}
vi.mock('three', async (echt) => ({ ...(await echt<typeof import('three')>()), WebGLRenderer: vi.fn(function () { return new Zeichner(); }) }));

import { Jagdvorrat } from './modelle/vorrat';
import { Spielablauf } from './spielablauf';
import { Szene } from './szene';

const offen: Szene[] = [];
beforeEach(() => {
  Zeichner.alle.length = 0;
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
});
afterEach(() => { for (const s of offen.splice(0)) s.entsorgen(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const halter = (): HTMLElement => {
  const h = document.createElement('div');
  h.getBoundingClientRect = () => ({ left: 0, top: 0, width: 844, height: 390 }) as DOMRect;
  return h;
};
function buehne(rolle: 'alien' | 'mensch', aendere: (s: Sicht) => void = () => undefined) {
  const sitz = rolle === 'alien' ? 0 : 1, r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  // Am Anfang ist das Alien fort, und sein Bild steht. Hier geht es um das Bild, wenn es da ist.
  while (r.welt.alien.pflicht) r.schritt();
  const ablauf = new Spielablauf((a) => { r.handeln(sitz, a); });
  let zeit = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => zeit);
  const alt = new Szene({ halter: halter(), guete: 'niedrig', rolle, ablauf });
  offen.push(alt);
  return {
    ablauf, alt,
    /** Ein Takt vom Server und ein Bild der Szene, mit `jeTakt` mehrere bis zum nächsten. `danach` sieht jedes einzelne. */
    bild(szene: Szene, n = 1, jeTakt = 1, danach: () => void = () => undefined): void {
      for (let i = 0; i < n; i++) {
        r.schritt();
        const s = JSON.parse(JSON.stringify(r.sichtFuer(sitz))) as Sicht;
        aendere(s);
        for (let j = 0; j < jeTakt; j++) {
          zeit += (DT * 1000) / jeTakt;
          if (j === 0) ablauf.empfange(s, zeit / 1000);
          (szene as unknown as { zeichne(ms: number): void }).zeichne(zeit);
          danach();
        }
      }
    },
    neu(): Szene {
      const s = new Szene({ halter: halter(), guete: 'niedrig', rolle, ablauf, abloesung: { von: alt, vorrat: new Jagdvorrat('niedrig').alles() } });
      offen.push(s);
      return s;
    },
  };
}
const HAUS = 'schuhkarton-haus-flaeche|frei';

describe('Umschalten der Güte', () => {
  it.each(['fertig aufgewärmt', 'gescheitert'])('bis zum Tausch löst das alte Bild das Haus vor der eigenen Figur auf wie vorher: %s', (wie) => {
    const b = buehne('mensch');
    b.bild(b.alt, 3);
    const alt = Zeichner.alle[0]!, vorher = alt.werte(HAUS)[0]!.uFreiFigur;
    expect(vorher.value.w).toBeGreaterThan(0);
    const neu = b.neu();
    if (wie === 'gescheitert') {
      Zeichner.alle[1]!.kaputt = true;
      expect(() => { for (const _ of neu.waermeVor()); }).toThrow('Speicher voll');
      neu.entsorgen();
    } else for (const _ of neu.waermeVor()) b.bild(b.alt);
    b.bild(b.alt, 2);
    // Dreht sich die Kamera, dreht sich auch der freie Kegel, und zwar mit den Werten dieser Szene und keiner anderen.
    expect(alt.werte(HAUS).length).toBeGreaterThan(0);
    for (const u of alt.werte(HAUS)) expect(u.uFreiFigur).toBe(vorher);
    expect(vorher.value.w).toBeGreaterThan(0);
  });

  it('nach dem Tausch gilt für das neue Bild dessen eigene Figur', () => {
    const b = buehne('mensch');
    b.bild(b.alt, 3);
    const neu = b.neu();
    for (const _ of neu.waermeVor());
    neu.uebernimm(b.alt);
    b.alt.entsorgen();
    b.bild(neu, 2);
    const u = Zeichner.alle[1]!.werte(HAUS)[0]!;
    expect(u.uFreiFigur.value.w).toBeGreaterThan(0);
    expect(u.uFreiFigur).not.toBe(Zeichner.alle[0]!.werte(HAUS)[0]!.uFreiFigur);
  });

  it('die Hand des Alien zielt auch im Bild des Tauschs dorthin, wohin der Finger zeigt', () => {
    const b = buehne('alien'), fuehre = vi.spyOn(b.ablauf, 'fuehre');
    b.bild(b.alt, 5);
    b.alt.zeige({ x: 500, y: 200, greift: false });
    b.bild(b.alt, 60);
    const vorher = fuehre.mock.lastCall![0], neu = b.neu();
    for (const _ of neu.waermeVor());
    fuehre.mockClear();
    neu.uebernimm(b.alt);
    const erstes = fuehre.mock.calls[0]![0];
    expect(Math.hypot(erstes.x - vorher.x, erstes.z - vorher.z)).toBeLessThan(0.1);
  });
});

describe('Übersetzen', () => {
  it.each(['mensch', 'alien'] as const)('nach dem Aufwärmen kommt in der Runde kein Programm mehr dazu, sonst stockt das Bild: %s', (rolle) => {
    let takt = 0;
    const b = buehne(rolle, (s) => {
      const m = s.menschen[0];
      if (++takt === 10) s.ereignisse.push({ art: 'geraeusch', quelle: 'ruetteln', um: s.zeit, x: 6, z: 14 } as never);
      // Durch einen Ausgang, dann in der Hand und im Glas.
      s.durchgaenge.forEach((d) => { d.zustand = takt % 20 < 10 ? 'offen' : 'verriegelt'; });
      if (takt === 12) s.spuren = [{ x: 6, z: 14, winkel: 0, links: true, farbe: 1, um: s.zeit }];
      if (m && takt > 20) Object.assign(m, takt < 40 ? { zustand: 'zappelt' } : { zustand: 'im_glas', imGlas: 0 });
      if (m && takt > 20 && takt < 40) s.alien.traegt = { id: m.id, seit: s.zeit };
      if (m && takt >= 40) s.glaeser[0]!.insassen = [m.id];
    });
    const vorher = Zeichner.alle[0]!.programme;
    expect(vorher).toContain(HAUS);
    b.bild(b.alt, 60);
    expect([...Zeichner.alle[0]!.programme].filter((k) => !vorher.has(k))).toEqual([]);
  });
});

describe('Das Licht um die Hand', () => {
  const licht = (): number[] => Zeichner.alle[0]!.werte(HAUS)[0]!.uFreiLicht.value.toArray();
  it('das Alien sieht nur den Kreis hell, in dem ihm der Server auch jemanden schickt', () => {
    let hand = { x: 6, z: 14 };
    const b = buehne('alien', (s) => { Object.assign(s.alien.hand, hand); });
    for (const ort of [{ x: 6, z: 14 }, { x: 34, z: 9 }]) {
      hand = ort;
      b.ablauf.loslassen();
      b.bild(b.alt, 80);
      const [x, z, radius, dunkel] = licht();
      expect(Math.hypot(x! - ort.x, z! - ort.z)).toBeLessThan(0.3);
      expect([radius, dunkel! > 0.95]).toEqual([ALIEN.licht, true]);
    }
  });
  it('der Mensch sieht überall Licht', () => {
    const b = buehne('mensch');
    b.bild(b.alt, 10);
    expect(licht()[3]).toBe(0);
  });
});

describe('Die Hand und der Finger', () => {
  it('ein Finger auf dem Tisch führt die Hand auf den Tisch', () => {
    const tisch = DINGE.find((d) => d.art === 'tisch' && d.x > 20 && d.x < 30 && d.z < 20)!;
    const b = buehne('alien'), fuehre = vi.spyOn(b.ablauf, 'fuehre'), ziel = { x: tisch.x + 0.5, y: 1.5, z: tisch.z + 0.3 };
    b.bild(b.alt, 5);
    for (let i = 0; i < 60; i++) { b.alt.zeige({ ...b.alt.aufSchirm(ziel)!, greift: false }); b.bild(b.alt); }
    const p = fuehre.mock.lastCall![0];
    expect(Math.hypot(p.x - ziel.x, p.z - ziel.z)).toBeLessThan(0.05);
    expect((b.alt as unknown as { alien: { ort: { y: number } } }).alien.ort.y).toBeCloseTo(ziel.y);
  });
  it('ein Geräusch zeigt sich als Ring am Boden und vergeht wieder; der Mensch sieht keinen', () => {
    for (const rolle of ['alien', 'mensch'] as const) {
      const b = buehne(rolle), ringe = (b.alt as unknown as { ringe: { netz: Mesh }[] }).ringe;
      b.bild(b.alt, 3);
      b.alt.ereignis({ art: 'geraeusch', quelle: 'schritte', x: 20, z: 5 } as never);
      expect(ringe.filter((r) => r.netz.visible)).toHaveLength(rolle === 'alien' ? 1 : 0);
      b.bild(b.alt, 40);
      expect(ringe.filter((r) => r.netz.visible)).toHaveLength(0);
    }
  });
});

describe('Die eigene Figur', () => {
  it('liegt im Bild da, wo sie rechnet, und nach einem Fang gleitet nichts quer durchs Haus', () => {
    const b = buehne('mensch');
    b.bild(b.alt, 5);
    const gruppe = (b.alt as unknown as { figuren: { gruppeVon(id: number): Object3D | null } }).figuren.gruppeVon(b.ablauf.sicht!.ich.mensch!)!;
    const { x, z } = b.ablauf.sicht!.ich.figur!;
    expect(gruppe.position.x).toBeCloseTo(x, 1);
    expect(gruppe.position.z).toBeCloseTo(z, 1);
    expect([gruppe.visible, x > INNEN.x0, x < INNEN.x1]).toEqual([true, true, true]);
  });
});

describe('Wer schon entkommen ist', () => {
  it('sieht das ganze Haus, und nur vom Arm des Alien löst sich auf, was weit von der Hand ist', () => {
    let weg = false;
    const b = buehne('mensch', (s) => { if (weg) { s.ich.figur = null; s.menschen = []; } });
    b.bild(b.alt, 3);
    weg = true;
    b.bild(b.alt, 5);
    const arm = Zeichner.alle[0]!.werte('schuhkarton-alien')[0]!, karton = Zeichner.alle[0]!.werte('').filter((u) => u.uFreiHand && u.uFreiHand !== arm.uFreiHand);
    expect(karton.length).toBeGreaterThan(1);
    for (const u of karton) expect([u.uFreiHand.value.w, Math.max(0, u.uFreiNah.value.y), u.uFreiFigur.value.w]).toEqual([0, 0, 0]);
    expect([arm.uFreiHand.value.w > 0, arm.uFreiNah.value.y > 0, arm.uFreiFigur.value.w]).toEqual([true, true, 0]);
    // Wieder im Spiel, steht der Arm da: Wer vor ihm wegläuft, soll ihn kommen sehen.
    weg = false;
    b.bild(b.alt, 3);
    expect(arm.uFreiHand.value.w).toBe(0);
    // Nur was dicht vor der Kamera schwebt, fehlt: Ein einziger Finger verdeckte dort das halbe Bild.
    expect(arm.uFreiNah.value.y).toBeLessThan(3);
  });
  it('das Alien selbst sieht seinen Arm weiter gekürzt', () => {
    const b = buehne('alien');
    b.bild(b.alt, 5);
    const u = Zeichner.alle[0]!.werte('schuhkarton-alien')[0]!;
    expect([u.uFreiHand.value.w > 0, u.uFreiNah.value.y > 0]).toEqual([true, true]);
  });
});
