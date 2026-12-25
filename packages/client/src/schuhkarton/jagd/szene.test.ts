/** Die ganze Szene mit echten Modellen und echtem Spielablauf. Nur die Grafikkarte ist ein Stellvertreter, der mitschreibt. */
import type { Material, Mesh, Object3D, PerspectiveCamera, Vector2, Vector4 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { BAHNHOF, GLEIS, gleisOrt, LOKMASS, WAGENMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, ZUG } from '@brauweg/schuhkarton-kern/jagd/werte';

interface Uniformen { uFreiFigur: { value: Vector4 }; uFreiHand: { value: Vector4 }; uFreiNah: { value: Vector2 } }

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
const mitLeiter = (s: Sicht): void => { s.bauwerke = [{ id: 7, art: 'leiter', ort: { x: 9, y: 0, z: 6, viertel: 0, hoehe: 2.5 }, pauseBis: 0, hub: 0, wackelt: 0 }] as unknown as Sicht['bauwerke']; };

describe('Umschalten der Güte', () => {
  const BASTEL = 'schuhkarton-bastel', ARENA = 'schuhkarton-haus-flaeche|frei', VORSCHAU = 'schuhkarton-geist';

  it.each(['fertig aufgewärmt', 'gescheitert'])('bis zum Tausch löst das alte Bild Bauwerke vor der eigenen Figur auf wie vorher: %s', (wie) => {
    const b = buehne('mensch', mitLeiter);
    b.bild(b.alt, 3);
    const alt = Zeichner.alle[0]!, vorher = alt.werte(BASTEL)[0]!.uFreiFigur;
    expect(vorher.value.w).toBeGreaterThan(0);
    const neu = b.neu();
    if (wie === 'gescheitert') {
      Zeichner.alle[1]!.kaputt = true;
      expect(() => { for (const _ of neu.waermeVor()); }).toThrow('Speicher voll');
      neu.entsorgen();
    } else for (const _ of neu.waermeVor()) b.bild(b.alt);
    b.bild(b.alt, 2);
    // Dieselben Werte wie die Arena, die nur dieser Szene gehört: Dreht sich die Kamera, dreht sich auch der freie Kegel.
    expect(alt.werte(BASTEL)[0]!.uFreiFigur).toBe(vorher);
    for (const stoff of [ARENA, BASTEL, VORSCHAU]) {
      const werte = alt.werte(stoff);
      // Über eine leere Liste sagt jede Prüfung ja: Heißt ein Stoff einmal anders, soll das hier auffallen.
      expect(werte.length, stoff).toBeGreaterThan(0);
      for (const u of werte) expect(u.uFreiFigur, stoff).toBe(vorher);
    }
    expect(vorher.value.w).toBeGreaterThan(0);
  });

  it('nach dem Tausch gilt für das neue Bild dessen eigene Figur', () => {
    const b = buehne('mensch', mitLeiter);
    b.bild(b.alt, 3);
    const neu = b.neu();
    for (const _ of neu.waermeVor());
    neu.uebernimm(b.alt);
    b.alt.entsorgen();
    b.bild(neu, 2);
    const u = Zeichner.alle[1]!.werte(BASTEL)[0]!;
    expect(u.uFreiFigur.value.w).toBeGreaterThan(0);
    expect(u.uFreiFigur).not.toBe(Zeichner.alle[0]!.werte(BASTEL)[0]!.uFreiFigur);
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

describe('Bauvorschau', () => {
  const ORT = { x: 14, y: 0, z: 6, viertel: 0 as const, hoehe: 2.5 };
  it.each([
    ['die erste', () => undefined],
    // Das vorbereitete Modell steht dann schon; die zweite entsteht erst jetzt, samt ihrem Stoff.
    ['eine zweite Leiter', mitLeiter],
  ])('ist nach dem Aufwärmen fertig übersetzt, sonst stockt das Bild beim Aufschlagen: %s', (_, aendere) => {
    const b = buehne('mensch', aendere);
    b.bild(b.alt, 3);
    const vorher = Zeichner.alle[0]!.programme;
    expect(vorher).toContain('schuhkarton-geist|frei');
    b.alt.geist({ art: 'leiter', ort: ORT, passt: true });
    b.bild(b.alt, 2);
    expect([...Zeichner.alle[0]!.programme].filter((k) => !vorher.has(k))).toEqual([]);
  });
});

describe('Ballonkorb', () => {
  const ORT = { x: 8, y: 0, z: 6.5, viertel: 0, hoehe: 0 };
  const mitKorb = (hub: () => number) => (s: Sicht): void => { s.bauwerke = [{ id: 7, art: 'ballonkorb', ort: ORT, pauseBis: 0, hub: hub(), wackelt: 0 }] as unknown as Sicht['bauwerke']; };
  const hoehe = (s: Szene): number => (s as unknown as { bauplatz: { gruppe: Object3D } }).bauplatz.gruppe.children[0]!.position.y;

  it('steigt im Bild mit, in Bildern zwischen zwei Sichten auch dazwischen', () => {
    let hub = 0;
    const b = buehne('alien', mitKorb(() => (hub += 0.07)));
    b.bild(b.alt, 30);
    const vorher = hoehe(b.alt), jetzt = performance.now() + (DT * 1000) / 2;
    expect(vorher).toBeGreaterThan(1);
    expect(vorher).toBeLessThanOrEqual(hub);
    vi.spyOn(performance, 'now').mockImplementation(() => jetzt);
    (b.alt as unknown as { zeichne(ms: number): void }).zeichne(jetzt);
    expect(hoehe(b.alt) - vorher).toBeGreaterThan(0.02);
    expect(hoehe(b.alt) - vorher).toBeLessThan(0.05);
  });
  it('der Finger auf dem schwebenden Korb führt die Hand dorthin', () => {
    const b = buehne('alien', mitKorb(() => 3)), fuehre = vi.spyOn(b.ablauf, 'fuehre');
    b.bild(b.alt, 5);
    for (let i = 0; i < 60; i++) { b.alt.zeige({ ...b.alt.aufSchirm({ x: ORT.x, y: 3, z: ORT.z })!, greift: false }); b.bild(b.alt); }
    const ziel = fuehre.mock.lastCall![0];
    expect(Math.hypot(ziel.x - ORT.x, ziel.z - ORT.z)).toBeLessThan(0.05);
    // Auch die gezeigte Hand liegt in dieser Höhe und nicht am Boden.
    expect((b.alt as unknown as { alien: { ort: { y: number } } }).alien.ort.y).toBeCloseTo(3);
  });
  it('abgerissen wird er in der Höhe, in der er schwebt', () => {
    let reisst = false;
    const korb = mitKorb(() => 3), b = buehne('alien', (s) => { korb(s); if (reisst) s.alien.reisst = { bauwerk: 7 } as Sicht['alien']['reisst']; });
    b.bild(b.alt, 3);
    const abreissen = vi.spyOn((b.alt as unknown as { gesten: { abreissen(...a: unknown[]): void } }).gesten, 'abreissen');
    reisst = true;
    b.bild(b.alt, 5);
    expect(abreissen).toHaveBeenCalledTimes(1);
    expect(abreissen).toHaveBeenCalledWith({ x: ORT.x, y: 4, z: ORT.z }, { boden: 3 });
  });
});

type Zugszene = { vorrat: Jagdvorrat; figuren: { gruppeVon(id: number): Object3D | null }; frei: { stelle(kamera: unknown, fuss: { x: number; z: number } | null): void } };
/** Strecke des Zuges im Takt `n`: 25 Takte nach dem Anfang ist um die erste Ecke, was `vor` Meter vor dem ersten Wagen fährt, und zwar mitten in einem Takt. */
const vorEcke = (vor: number, n: number): number => GLEIS.x1 - BAHNHOF.x - vor + (n - 25.5) * ZUG.tempo * DT;

describe('Die eigene Figur auf dem fahrenden Zug', () => {
  it.each([['der Lok', 0], ['dem letzten Wagen', 3]])('auf %s bleibt sie auch im Bogen auf ihrem Platz, und die Kamera fährt mit', (_, platz) => {
    const vor = platz === 0 ? LOKMASS.abstand : (1 - platz) * WAGENMASS.abstand;
    let takt = 0, ich = 0;
    const b = buehne('mensch', (s) => {
      const strecke = vorEcke(vor, ++takt), g = gleisOrt(strecke + vor);
      const steht = { x: g.x + 0.1, y: platz === 0 ? LOKMASS.h : WAGENMASS.h, z: g.z + 0.1, amBoden: true, zustand: 'steht' } as const;
      s.nachschub.zug = { ...s.nachschub.zug, strecke, vorher: vorEcke(vor, takt - 1), zustand: 'faehrt' };
      ich = s.ich.mensch!;
      Object.assign(s.ich.figur!, steht);
      Object.assign(s.menschen.find((m) => m.id === ich)!, steht);
    });
    const szene = b.alt as unknown as Zugszene, zug = vi.spyOn(szene.vorrat.nachschub, 'zug');
    const kamera = vi.spyOn(b.alt.kameraMensch, 'bild'), frei = vi.spyOn(szene.frei, 'stelle');
    let daneben = 0, kameraDaneben = 0, ecke = Infinity;
    b.bild(b.alt, 10, 5);
    b.bild(b.alt, 25, 5, () => {
      const wagen = zug.mock.lastCall![0]![platz]!, figur = szene.figuren.gruppeVon(ich)!.position;
      daneben = Math.max(daneben, Math.hypot(figur.x - wagen.x - 0.1, figur.z - wagen.z - 0.1));
      for (const p of [kamera.mock.lastCall![1], frei.mock.lastCall![1]!]) kameraDaneben = Math.max(kameraDaneben, Math.hypot(figur.x - p.x, figur.z - p.z));
      ecke = Math.min(ecke, Math.hypot(wagen.x - GLEIS.x1, wagen.z - GLEIS.z1));
    });
    // Der Wagen schneidet die Ecke wirklich ab, in der ihn der Kern scharf herumführt.
    expect(ecke).toBeGreaterThan(0.2);
    expect(ecke).toBeLessThan(0.3);
    expect(daneben).toBeLessThan(0.06);
    expect(kameraDaneben).toBeLessThan(0.001);
  });

  it('packt das Alien sie mitten im Bogen, gleitet sie vom Zug weg, statt zu springen', () => {
    const gepackt = 26;
    let takt = 0, ich = 0, sprung = 0, war: { x: number; z: number } | null = null;
    const b = buehne('mensch', (s) => {
      const strecke = vorEcke(LOKMASS.abstand, ++takt), haelt = takt >= gepackt, g = gleisOrt(vorEcke(LOKMASS.abstand, Math.min(takt, gepackt)) + LOKMASS.abstand);
      const lage = { x: g.x + 0.1, y: LOKMASS.h, z: g.z + 0.1, amBoden: !haelt, zustand: haelt ? 'zappelt' : 'steht' } as const;
      s.nachschub.zug = { ...s.nachschub.zug, strecke, vorher: vorEcke(LOKMASS.abstand, takt - 1), zustand: 'faehrt' };
      ich = s.ich.mensch!;
      Object.assign(s.ich.figur!, lage);
      Object.assign(s.menschen.find((m) => m.id === ich)!, lage);
    });
    const szene = b.alt as unknown as Zugszene & { eigenversatz: { x: number; z: number } };
    let versatz = 0;
    b.bild(b.alt, 40, 5, () => {
      const { x, z } = szene.figuren.gruppeVon(ich)!.position;
      if (war && takt > 5) sprung = Math.max(sprung, Math.hypot(x - war.x, z - war.z));
      war = { x, z };
      if (takt === gepackt - 1) versatz = Math.hypot(szene.eigenversatz.x, szene.eigenversatz.z);
    });
    // So weit stand sie im Bild neben ihrem Ort, als es sie packte: Auf einmal wäre das ein Satz.
    expect(versatz).toBeGreaterThan(0.15);
    expect(szene.eigenversatz).toEqual({ x: 0, z: 0 });
    expect(sprung).toBeLessThan(0.12);
  });
});

describe('Mitspieler auf dem fahrenden Zug', () => {
  it('wer beim Umschalten der Güte gerade über dem Zug in der Luft ist, bleibt über ihm', () => {
    let strecke = 1, takt = 0;
    const b = buehne('mensch', (s) => {
      const oben = ++takt > 15, g = gleisOrt((strecke += ZUG.tempo * DT) + LOKMASS.abstand);
      s.nachschub.zug = { ...s.nachschub.zug, strecke, vorher: strecke - ZUG.tempo * DT, zustand: 'faehrt' };
      s.menschen.push({ ...s.menschen[0]!, id: 1, x: g.x + 0.3, y: LOKMASS.h + (oben ? 0.9 : 0), z: g.z + 0.1, amBoden: !oben, zustand: oben ? 'springt' : 'steht' });
    });
    b.bild(b.alt, 20);
    const neu = b.neu();
    for (const _ of neu.waermeVor());
    const szene = neu as unknown as Zugszene, zug = vi.spyOn(szene.vorrat.nachschub, 'zug');
    neu.uebernimm(b.alt);
    const lok = zug.mock.lastCall![0]![0]!, figur = szene.figuren.gruppeVon(1)!.position;
    expect(figur.x - lok.x).toBeCloseTo(0.3, 2);
    expect(figur.z - lok.z).toBeCloseTo(0.1, 2);
  });

  /** `platz` wie in zugorte(): 0 ist die Lok, dann die Wagen. */
  it.each([
    ['mitten auf der Lok', 0, 0, 0, 1, 0], ['vorn auf der Lok', 0, 0.58, 0.3, 1, 0], ['hinten auf der Lok', 0, -0.58, -0.3, 1, 0],
    ['hinten auf dem ersten Wagen', 1, -0.38, 0.38, 1, 0], ['hinten auf dem letzten Wagen', 3, -0.38, -0.38, 1, 0],
    // So weit daneben kann das Runden den schieben, der genau auf der Kante steht.
    ['einen halben Millimeter neben der Kante der Lok', 0, 0.6005, 0.3, 1, 0],
    // Lok und Wagen fahren hier in verschiedene Richtungen, jeder muss mit seinem mit.
    ['auf der Lok, sie ist schon um die Ecke', 0, 0.1, 0.3, 6.5, 0], ['auf dem ersten Wagen, die Lok ist schon um die Ecke', 1, 0.1, 0.3, 6.5, 0],
    // Der Kern biegt scharf ab, im Bild fährt der Zug einen Bogen. Wer mitfährt, muss mit durch den Bogen.
    ['auf der Lok mitten im Bogen', 0, 0.1, 0.3, 6.3, 0], ['auf dem ersten Wagen mitten im Bogen', 1, 0.1, 0.3, 7.4, 0],
    ['auf der Lok, gerade hochgesprungen', 0, 0.3, 0.1, 1, 0.9],
  ])('%s: ist im Bild an derselben Stelle wie im Spiel', (_, platz, dx, dz, start, sprung) => {
    const vor = platz === 0 ? LOKMASS.abstand : (1 - platz) * WAGENMASS.abstand;
    let strecke = start, takt = 0;
    const b = buehne('mensch', (s) => {
      strecke += ZUG.tempo * DT;
      s.nachschub.zug = { ...s.nachschub.zug, strecke, vorher: strecke - ZUG.tempo * DT, zustand: 'faehrt' };
      const g = gleisOrt(strecke + vor);
      const oben = sprung > 0 && ++takt > 15;
      s.menschen.push({ ...s.menschen[0]!, id: 1, x: g.x + dx, y: (platz === 0 ? LOKMASS.h : WAGENMASS.h) + (oben ? sprung : 0), z: g.z + dz, amBoden: !oben, zustand: oben ? 'springt' : 'steht' });
    });
    const szene = b.alt as unknown as { vorrat: Jagdvorrat; figuren: { gruppeVon(id: number): Object3D | null }; zeichne(ms: number): void };
    const zug = vi.spyOn(szene.vorrat.nachschub, 'zug');
    b.bild(b.alt, 20);
    // Ein Bild zwischen zwei Sichten: Da hängt die gezeigte Figur noch hinter dem Ort zurück, den der Kern zuletzt nannte.
    const jetzt = performance.now() + (DT * 1000) / 2;
    vi.spyOn(performance, 'now').mockImplementation(() => jetzt);
    szene.zeichne(jetzt);
    const wagen = zug.mock.lastCall![0]![platz]!, figur = szene.figuren.gruppeVon(1)!.position, sicht = gleisOrt(strecke + vor);
    // Der Zug ist im Bild schon weiter als die Sicht, die gerade gezeigt wird. Sonst prüfte das hier nichts.
    expect(Math.hypot(wagen.x - sicht.x, wagen.z - sicht.z)).toBeGreaterThan(0.1);
    expect(figur.x - wagen.x).toBeCloseTo(dx, 2);
    expect(figur.z - wagen.z).toBeCloseTo(dz, 2);
  });

  it.each([['der Lok', 0], ['dem ersten Wagen', 1]])('auf %s bleibt er auch in dem Takt um die Ecke auf seinem Platz', (_, platz) => {
    const vor = platz === 0 ? LOKMASS.abstand : 0;
    let takt = 0, daneben = 0;
    const b = buehne('mensch', (s) => {
      const strecke = vorEcke(vor, ++takt), g = gleisOrt(strecke + vor);
      s.nachschub.zug = { ...s.nachschub.zug, strecke, vorher: vorEcke(vor, takt - 1), zustand: 'faehrt' };
      s.menschen.push({ ...s.menschen[0]!, id: 1, x: g.x + 0.1, y: platz === 0 ? LOKMASS.h : WAGENMASS.h, z: g.z + 0.1, amBoden: true, zustand: 'steht' });
    });
    const szene = b.alt as unknown as Zugszene, zug = vi.spyOn(szene.vorrat.nachschub, 'zug');
    b.bild(b.alt, 35, 5, () => {
      const wagen = zug.mock.lastCall![0]![platz]!, figur = szene.figuren.gruppeVon(1)!.position;
      daneben = Math.max(daneben, Math.hypot(figur.x - wagen.x - 0.1, figur.z - wagen.z - 0.1));
    });
    expect(daneben).toBeLessThan(0.001);
  });

  it('wer auf- oder absteigt, gleitet zum Zug hinüber und wieder weg, statt zu springen', () => {
    // Er steht im Weg des Zuges, fährt von Takt 15 bis 35 mit und bleibt dann zurück.
    const auf = 15, ab = 35, strecke = (n: number): number => 1 + n * ZUG.tempo * DT;
    let takt = 0, sprung = 0, x: number | null = null;
    const b = buehne('mensch', (s) => {
      takt++;
      const g = gleisOrt(strecke(Math.min(ab, Math.max(auf, takt)))), oben = takt >= auf && takt < ab;
      s.nachschub.zug = { ...s.nachschub.zug, strecke: strecke(takt), vorher: strecke(takt - 1), zustand: 'faehrt' };
      s.menschen.push({ ...s.menschen[0]!, id: 1, x: g.x, y: oben ? WAGENMASS.h : 0, z: g.z, amBoden: true, zustand: 'steht' });
    });
    const szene = b.alt as unknown as Zugszene, zug = vi.spyOn(szene.vorrat.nachschub, 'zug');
    const ort = (): number => szene.figuren.gruppeVon(1)!.position.x, danach = (): void => { if (x !== null) sprung = Math.max(sprung, Math.abs(ort() - x)); x = ort(); };
    b.bild(b.alt, 30, 5, danach);
    expect(ort()).toBeCloseTo(zug.mock.lastCall![0]![1]!.x, 3);
    // Der Zug fährt im Bild vor der neuesten Sicht, gezeigt wird eine ältere: Auf einmal wäre das ein Satz von mehr als 18 cm.
    expect(ort()).toBeGreaterThan(gleisOrt(strecke(takt)).x);
    b.bild(b.alt, 20, 5, danach);
    expect(ort()).toBeCloseTo(gleisOrt(strecke(ab)).x, 3);
    expect(sprung).toBeLessThan(0.12);
  });

  it('wer nur über den Zug hinwegspringt, wird im Bild nicht mitgezogen', () => {
    let strecke = 1;
    const ort = { x: gleisOrt(1 + 20 * ZUG.tempo * DT + LOKMASS.abstand).x, y: LOKMASS.h + 0.25, z: gleisOrt(0).z };
    const b = buehne('mensch', (s) => {
      strecke += ZUG.tempo * DT;
      s.nachschub.zug = { ...s.nachschub.zug, strecke, vorher: strecke - ZUG.tempo * DT, zustand: 'faehrt' };
      s.menschen.push({ ...s.menschen[0]!, id: 1, ...ort, amBoden: false, zustand: 'springt' });
    });
    b.bild(b.alt, 20);
    const figur = (b.alt as unknown as { figuren: { gruppeVon(id: number): Object3D | null } }).figuren.gruppeVon(1)!.position;
    expect(figur.x).toBeCloseTo(ort.x, 3);
    expect(figur.z).toBeCloseTo(ort.z, 3);
  });
});

describe('Wer schon entkommen ist', () => {
  it('sieht den ganzen Karton, und nur vom Arm des Alien löst sich auf, was weit von der Hand ist', () => {
    let weg = false;
    const b = buehne('mensch', (s) => { if (weg) { s.ich.figur = null; s.menschen = []; } });
    b.bild(b.alt, 3);
    weg = true;
    b.bild(b.alt, 5);
    const arm = Zeichner.alle[0]!.werte('schuhkarton-alien')[0]!, karton = Zeichner.alle[0]!.werte('').filter((u) => u.uFreiHand && u.uFreiHand !== arm.uFreiHand);
    expect(karton.length).toBeGreaterThan(1);
    for (const u of karton) expect([u.uFreiHand.value.w, Math.max(0, u.uFreiNah.value.y), u.uFreiFigur.value.w]).toEqual([0, 0, 0]);
    expect([arm.uFreiHand.value.w > 0, arm.uFreiNah.value.y > 0, arm.uFreiFigur.value.w]).toEqual([true, true, 0]);
    // Wieder im Spiel, steht der Arm ganz da: Wer vor ihm wegläuft, soll ihn kommen sehen.
    weg = false;
    b.bild(b.alt, 3);
    expect([arm.uFreiHand.value.w, arm.uFreiNah.value.y]).toEqual([0, 0]);
  });
  it('sieht beide Hände am Rand, solange die Kiste im Bild wackelt, und keinen Augenblick länger oder kürzer', () => {
    let takt = 0;
    const b = buehne('mensch', (s) => {
      if (++takt > 3) { s.ich.figur = null; s.menschen = []; }
      s.alien.schuettelt = takt > 10 && takt <= 20 ? { stufe: 'laeuft', seit: s.zeit - (takt - 11) * DT } : null;
    });
    b.bild(b.alt, 5);
    const arm = Zeichner.alle[0]!.werte('schuhkarton-alien')[0]!, stelle = vi.spyOn((b.alt as unknown as { alien: { stelle(a: Sicht['alien']): void } }).alien, 'stelle');
    let wackelt = 0;
    b.bild(b.alt, 25, 5, () => {
      const jetzt = stelle.mock.lastCall![0].schuettelt !== null;
      wackelt += +jetzt;
      expect(arm.uFreiHand.value.w === 0).toBe(jetzt);
    });
    expect(wackelt).toBeGreaterThan(30);
  });
  it('das Alien selbst sieht seinen Arm weiter gekürzt', () => {
    const b = buehne('alien');
    b.bild(b.alt, 5);
    const u = Zeichner.alle[0]!.werte('schuhkarton-alien')[0]!;
    expect([u.uFreiHand.value.w > 0, u.uFreiNah.value.y > 0]).toEqual([true, true]);
  });
});
