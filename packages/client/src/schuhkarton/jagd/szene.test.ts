/** Die ganze Szene mit echten Modellen und echtem Spielablauf. Nur die Grafikkarte ist ein Stellvertreter, der mitschreibt. */
import type { LOD, Material, Mesh, Object3D, PerspectiveCamera, Vector2, Vector4 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DACHPULT, DINGE, DURCHGAENGE, INNEN, STARTPLAETZE, STATIONEN, STREICHE } from '@brauweg/schuhkarton-kern/jagd/arena';
import { GARAGENTIEFE } from '@brauweg/schuhkarton-kern/jagd/grund';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { KRACHMACHER } from '@brauweg/schuhkarton-kern/jagd/krach';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { AlienSicht, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { versetze } from '@brauweg/schuhkarton-kern/jagd/welt';
import { ALIEN, DACH, DT, lichtWeite, WEG } from '@brauweg/schuhkarton-kern/jagd/werte';

interface Uniformen { uFreiFigur: { value: Vector4 }; uFreiHand: { value: Vector4 }; uFreiNah: { value: Vector2 }; uFreiDurch: { value: number }; uFreiLicht: { value: Vector4 } }

/** Übersetzt wie three: je Zeichenfläche einmal und noch einmal, wenn ein Stoff sich ändert und sein Schlüssel neu ist. */
class Zeichner {
  static alle: Zeichner[] = [];
  readonly domElement = document.createElement('canvas');
  readonly shadowMap = {};
  /** `frame` zählt three.js im Bild selbst weiter; hier zählt nur, was die Szene dazutut. */
  readonly info = { render: { calls: 0, triangles: 0, frame: 0 }, programs: [] };
  private readonly stoffe = new Map<Material, { version: number; programme: Set<string>; uniformen: Uniformen }>();
  /** Beim nächsten Übersetzen gibt die Grafikkarte auf. */
  kaputt = false;
  constructor() { Zeichner.alle.push(this); }
  setPixelRatio(): void {} setSize(): void {} setViewport(): void {} dispose(): void {} forceContextLoss(): void {}
  getContext() { return { isContextLost: () => false }; }
  compile(o: Object3D): void { if (this.kaputt) throw new Error('Speicher voll'); this.uebersetze(o); }
  /** Was in einem Bild wirklich zu sehen war. Wie three.js fragt es vorher jede Sichtgruppe (raumblick.ts). */
  readonly gezeichnet = new Set<Material>();
  render(szene: Object3D, kamera: PerspectiveCamera): void {
    szene.updateMatrixWorld();
    szene.traverse((o) => { if ((o as LOD).isLOD && (o as LOD).autoUpdate) (o as LOD).update(kamera); });
    szene.traverseVisible((n) => { for (const m of [(n as Mesh).material ?? []].flat()) this.gezeichnet.add(m); });
    this.uebersetze(szene);
  }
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

import { flugziel } from './anflug';
import { insBild } from './ebene';
import type { Kameralage } from './kamera';
import { GLASPLATZ } from './modelle/glaslage';
import { auskunft } from './modelle/raumblick';
import { SCHILDER } from './modelle/schilder';
import { Jagdvorrat } from './modelle/vorrat';
import type { Ringbild, Ringe } from './modelle/wirkung';
import { GLASENDE } from './sabotagefilm';
import { Spielablauf } from './spielablauf';
import { Szene, type SzeneVorgabe } from './szene';

/*
 * 120 statt 30 Sekunden (31.12.2026). Fast jede Prüfung hier baut mit `buehne` das ganze Haus samt Garten und Stadt, manche viermal.
 * Auf den langsameren Rechnern der CI kostet jede Bühne inzwischen rund 10 s: „wackelt für den Geworfenen …“ riss deshalb mit 40 und
 * 45 s die Frist, ohne dass eine Erwartung darin fehlschlug. Die Frist bricht nichts ab, sie wertet nur die Uhr (siehe vitest.config.ts).
 */
vi.setConfig({ testTimeout: 120_000 });

/**
 * Gibt mitten in einer langen Prüfung die Ereignisschleife frei. Rechnet eine Prüfung über 60 s am Stück, kommt vitest nicht zu Wort und
 * meldet „Timeout calling onTaskUpdate“, obwohl alles stimmt (02.01.2027, „fertig aufgewärmt“ mit 62 s). Die Pause aus vitest.setup.ts
 * liegt nur zwischen zwei Prüfungen. Kein Bild kommt dabei dazwischen: `requestAnimationFrame` ist hier ersetzt.
 */
const umlauf = (): Promise<void> => new Promise((weiter) => { setImmediate(weiter); });

const IM_KARTON = STARTPLAETZE[0]!;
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
/**
 * Hört mit, wie `vi.spyOn`, aber ohne ein Objekt festzuhalten: `o.tu = belausche(o.tu.bind(o))`. Die Merkliste von `vi.spyOn` gibt ihr
 * Objekt bis zum Ende der Datei nicht her, auch nach `restoreAllMocks` nicht, und an jedem hier hängt die ganze Szene: an den Ringen über
 * das Netz, am Spielablauf über den gemeinsamen Rahmen von `buehne`. So blieb Haus um Haus im Speicher, bis der Testlauf abbrach
 * (31.12.2026). Ein leeres `vi.fn` merkt sich nur, was es tun soll, und das nimmt ihm `restoreAllMocks` wieder ab.
 */
const belausche = <F extends (...a: any[]) => any>(echt: F) => vi.fn<F>().mockImplementation(echt as never);

function buehne(rolle: 'alien' | 'mensch', aendere: (s: Sicht) => void = () => undefined, beiAnkunft?: SzeneVorgabe['beiAnkunft']) {
  const sitz = rolle === 'alien' ? 0 : 1, r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  // Am Anfang ist das Alien fort, und sein Bild steht. Hier geht es um das Bild, wenn es da ist.
  while (r.welt.alien.pflicht) r.schritt();
  const ablauf = new Spielablauf((a) => { r.handeln(sitz, a); });
  let zeit = 1000;
  vi.spyOn(performance, 'now').mockImplementation(() => zeit);
  const alt = new Szene({ halter: halter(), guete: 'niedrig', rolle, ablauf, beiAnkunft });
  offen.push(alt);
  return {
    r, ablauf, alt,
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
      const s = new Szene({ halter: halter(), guete: 'niedrig', rolle, ablauf, beiAnkunft, abloesung: { von: alt, vorrat: new Jagdvorrat('niedrig').alles() } });
      offen.push(s);
      return s;
    },
  };
}
const HAUS = 'schuhkarton-haus-flaeche|frei';

describe('Umschalten der Güte', () => {
  it.each(['fertig aufgewärmt', 'gescheitert'])('bis zum Tausch löst das alte Bild das Haus vor der eigenen Figur auf wie vorher: %s', async (wie) => {
    const b = buehne('mensch');
    b.bild(b.alt, 3);
    // Haus, Flitzer und Kreatur haben je ihren eigenen Freiblick, alle drei gehören dieser Szene.
    const alt = Zeichner.alle[0]!, vorher = alt.werte(HAUS)[0]!.uFreiFigur, eigene = new Set(alt.werte(HAUS).map((u) => u.uFreiFigur));
    expect(eigene.size).toBe(3);
    expect(vorher.value.w).toBeGreaterThan(0);
    const neu = b.neu();
    if (wie === 'gescheitert') {
      Zeichner.alle[1]!.kaputt = true;
      expect(() => { for (const _ of neu.waermeVor()); }).toThrow('Speicher voll');
      neu.entsorgen();
    } else for (const _ of neu.waermeVor()) { b.bild(b.alt); await umlauf(); }
    b.bild(b.alt, 2);
    // Dreht sich die Kamera, dreht sich auch der freie Kegel, und zwar mit den Werten dieser Szene und keiner anderen.
    expect(alt.werte(HAUS).length).toBeGreaterThan(0);
    for (const u of alt.werte(HAUS)) expect(eigene).toContain(u.uFreiFigur);
    expect(vorher.value.w).toBeGreaterThan(0);
  });

  it.each(['mensch', 'alien'] as const)('beim Aufwärmen kommt jeder Stoff der Welt einmal dran, auch was man von dort nicht sieht und was erst die Inkursion zeigt: %s', (rolle) => {
    const b = buehne(rolle), neu = b.neu();
    for (const _ of neu.waermeVor());
    const welt = (neu as unknown as { szene: Object3D }).szene, kasten = welt.getObjectByName('planetenfenster') as Mesh, haus = (neu as unknown as { vorrat: Jagdvorrat }).vorrat.haus, heil = kasten.material;
    const gezeichnet = Zeichner.alle[1]!.gezeichnet, fehlt: string[] = [];
    welt.traverse((o) => { for (const m of [(o as Mesh).material ?? []].flat()) if (!gezeichnet.has(m)) fehlt.push(o.name || o.parent?.name || o.type); });
    expect(fehlt).toEqual([]);
    for (const frei of rolle === 'mensch' ? [false, true] : [false]) {
      haus.inkursion(0.5, 0, 0, frei);
      expect(kasten.material).not.toBe(heil);
      expect(gezeichnet).toContain(kasten.material);
    }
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
    const b = buehne('alien'), fuehre = b.ablauf.fuehre = belausche(b.ablauf.fuehre.bind(b.ablauf));
    b.bild(b.alt, 5);
    b.alt.zeige({ x: 500, y: 200 });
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
      if (++takt === 10) s.ereignisse.push({ art: 'echo', mensch: 0, unten: takt % 2 === 0, um: s.zeit, x: 27, y: 0, z: 27 });
      if (takt > 10 && takt < 30) s.alien.horcht = { x: 20, z: 30, seit: s.zeit - takt / 20 };
      // Durch einen Ausgang, dann in der Hand und im Schuhkarton.
      s.durchgaenge.forEach((d) => { d.zustand = takt % 20 < 10 ? 'offen' : 'verriegelt'; });
      if (takt === 12) s.spuren = [{ x: 27, z: 27, winkel: 0, links: true, wer: 1, satt: true, um: s.zeit }];
      if (m && takt > 20) Object.assign(m, takt < 40 ? { zustand: 'zappelt' } : { zustand: 'steht', x: IM_KARTON.x, y: 0, z: IM_KARTON.z });
      // Und die Hand greift zu, erst unterwegs, dann im Anlauf.
      if (takt > 40) Object.assign(s.alien, { greift: true, anlauf: takt < 50 ? null : { mensch: null, ding: null, x: 27, y: 0, z: 27, seit: s.zeit, dauer: ALIEN.anlauf } });
      if (m && takt > 20 && takt < 40) s.alien.traegt = { id: m.id, seit: s.zeit };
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
    let hand = { x: 27, z: 27 };
    const b = buehne('alien', (s) => { Object.assign(s.alien.hand, hand); });
    for (const ort of [{ x: 27, z: 27 }, { x: 40, z: 12 }]) {
      hand = ort;
      b.ablauf.loslassen();
      b.bild(b.alt, 80);
      const [x, z, radius, dunkel] = licht();
      expect(Math.hypot(x! - ort.x, z! - ort.z)).toBeLessThan(0.3);
      expect([radius, dunkel! > 0.95]).toEqual([lichtWeite([]), true]);
    }
  });
  it('der Mensch sieht überall Licht', () => {
    const b = buehne('mensch');
    b.bild(b.alt, 10);
    expect(licht()[3]).toBe(0);
  });
  it('Raketen und Trümmer der Inkursion behalten ihre eigene Reihenfolge: Sonst läge der Rauch über der glühenden Naht', () => {
    const b = buehne('mensch'), reihe: number[] = [];
    (b.alt as unknown as { vorrat: Jagdvorrat }).vorrat.haus.gruppe.traverse((o) => { const m = (o as Mesh).material as Material | undefined; if (m?.userData?.ohneFreiblick && m.transparent) reihe.push(o.renderOrder); });
    expect(reihe.length).toBeGreaterThan(1);
    expect(Math.min(...reihe)).toBeGreaterThan(0);
    expect(reihe.filter((x) => x === Math.max(...reihe))).toHaveLength(1);
  });
});

describe('Der Flug zum Kaputten', () => {
  const JE_TAKT = 3;
  /** Die Hand schwebt vor dem Kabel, und es ist kaputt. */
  function davor(rolle: 'alien' | 'mensch') {
    const gemeldet: ({ x: number; y: number } | null)[] = [], b = buehne(rolle, undefined, (wo) => gemeldet.push(wo)), { alien } = b.r.welt, ort = { x: STATIONEN.kabel.x - 2, z: STATIONEN.kabel.z + 1.5 };
    Object.assign(alien.hand, ort); Object.assign(alien.handZiel, ort);
    b.r.welt.pannen = [{ spiel: 'kabel', seit: b.r.welt.zeit }];
    b.ablauf.loslassen();
    b.bild(b.alt, 60);
    const lage = (): Kameralage => (b.alt as unknown as { lage: Kameralage }).lage;
    /** Spielt so viele Sekunden und merkt sich, wie weit die Kamera in einem Bild höchstens kam, gemessen an ihrer Entfernung zum Ziel. */
    const lauf = (s: number, szene = b.alt): number => {
      let sprung = 0, vorher = lage();
      b.bild(szene, Math.round(s / DT), JE_TAKT, () => {
        const l = (szene as unknown as { lage: Kameralage }).lage, z = flugziel('kabel', (szene as unknown as { kamera: { aspect: number } }).kamera.aspect), a = vorher.ort;
        sprung = Math.max(sprung, Math.hypot(l.ort.x - a.x, l.ort.y - a.y, l.ort.z - a.z) / Math.hypot(z.x - a.x, z.y - a.y, z.z - a.z));
        vorher = l;
      });
      return sprung;
    };
    return { b, gemeldet, lage, lauf, repariere: (): boolean => b.r.handeln(0, { art: 'reparieren', spiel: 'kabel' }) };
  }

  it('kein Bild springt, weder hin noch zurück; angekommen meldet sie einmal, wo es im Bild ist, und beim Losfliegen, dass sie fort ist', () => {
    const { b, gemeldet, lage, lauf, repariere } = davor('alien'), vorher = lage();
    expect(repariere()).toBe(true);
    expect(lauf(WEG.dauer.geht)).toBeLessThan(0.15);
    expect(gemeldet).toHaveLength(1);
    expect(gemeldet[0]!.x).toBeCloseTo(0.5, 2); expect(gemeldet[0]!.y).toBeCloseTo(0.5, 2);
    expect(Math.hypot(lage().ort.x - vorher.ort.x, lage().ort.y - vorher.ort.y, lage().ort.z - vorher.ort.z)).toBeGreaterThan(5);
    // Beim Spielen steht alles still.
    expect(lauf(WEG.aufhoeren + 0.2)).toBe(0);
    expect(b.r.handeln(0, { art: 'aufhoeren' })).toBe(true);
    expect(lauf(WEG.dauer.kommt + 0.5)).toBeLessThan(0.15);
    expect(gemeldet.slice(1)).toEqual([null]);
    expect(b.r.welt.alien.pflicht).toBeNull();
    // Wieder über der Hand, die jetzt vor dem Kabel ist.
    expect(lage().ort.y).toBeCloseTo(vorher.ort.y, 1);
  });
  it('unterwegs führt der Finger keine Hand und greift nichts', () => {
    const { b, lauf, repariere } = davor('alien');
    const fuehre = b.ablauf.fuehre = belausche(b.ablauf.fuehre.bind(b.ablauf)), greife = b.ablauf.greife = belausche(b.ablauf.greife.bind(b.ablauf));
    repariere(); lauf(0.5);
    fuehre.mockClear();
    b.alt.zeige({ x: 400, y: 200 } as never); b.alt.greifeBei({ x: 400, y: 200 } as never); lauf(0.2);
    expect([fuehre.mock.calls.length, greife.mock.calls.length]).toEqual([0, 0]);
  });
  it('wechselt mitten im Flug die Güte, fliegt das neue Bild dort weiter', () => {
    const { b, gemeldet, lage, lauf, repariere } = davor('alien');
    repariere(); lauf(0.6);
    const neu = b.neu(), alt = lage();
    for (const _ of neu.waermeVor());
    neu.uebernimm(b.alt);
    const l = (neu as unknown as { lage: Kameralage }).lage;
    expect(Math.hypot(l.ort.x - alt.ort.x, l.ort.y - alt.ort.y, l.ort.z - alt.ort.z)).toBeLessThan(4);
    expect(lauf(0.8, neu)).toBeLessThan(0.15);
    // Und meldet die Ankunft, sonst ginge die Karte nie auf.
    expect(gemeldet).toHaveLength(1);
  });
  it('ein Mensch merkt nichts davon', () => {
    const { b, gemeldet, repariere, lauf } = davor('mensch');
    expect(repariere()).toBe(true);
    lauf(WEG.dauer.geht + 0.5);
    expect(gemeldet).toEqual([]);
    expect((b.alt as unknown as { flug: { vor: unknown } }).flug.vor).toBeNull();
  });
});

describe('Die Hand und der Finger', () => {
  it('ein Finger auf der Bank führt die Hand auf die Bank', () => {
    const bank = DINGE.find((d) => d.art === 'bank')!;
    const b = buehne('alien'), fuehre = b.ablauf.fuehre = belausche(b.ablauf.fuehre.bind(b.ablauf)), ziel = { x: bank.x + 0.5, y: 1.4, z: bank.z + 0.3 };
    b.bild(b.alt, 5);
    // Vom Startplatz bis dorthin sind es über dreißig Meter.
    for (let i = 0; i < 90; i++) { b.alt.zeige(b.alt.aufSchirm(ziel)!); b.bild(b.alt); }
    const p = fuehre.mock.lastCall![0];
    expect(Math.hypot(p.x - ziel.x, p.z - ziel.z)).toBeLessThan(0.05);
    expect((b.alt as unknown as { auftritte: { ort: { y: number } }[] }).auftritte[0]!.ort.y).toBeCloseTo(ziel.y);
  });
  it('wen das Horchen verrät, um den laufen Ringe über den Boden und vergehen wieder; der Mensch sieht keine', () => {
    for (const rolle of ['alien', 'mensch'] as const) {
      const b = buehne(rolle), ringe = (b.alt as unknown as { ringe: { netz: { count: number } } | null }).ringe;
      b.bild(b.alt, 3);
      const vorher = ringe?.netz.count ?? 0;
      b.alt.ereignis({ art: 'echo', mensch: 1, unten: false, um: 0, x: 20, y: 0, z: 5 });
      b.bild(b.alt);
      expect((ringe?.netz.count ?? 0) - vorher).toBeCloseTo(rolle === 'alien' ? 3 : 0);
      b.bild(b.alt, 62);
      expect(ringe?.netz.count ?? 0).toBe(vorher);
    }
  });
});

describe('Wen das Alien meint', () => {
  /** Zwei Menschen im Wohnzimmer, dicht beieinander, dazu wer sonst noch da ist. Die Hand steht daneben. */
  const zuZweit = (mehr: (s: Sicht) => void = () => undefined) => {
    const b = buehne('alien', (s) => {
      const m = s.menschen[0] ?? menschVorlage;
      s.alien.hand = { x: 27, y: 0, z: 27 };
      s.menschen = [{ ...m, id: 0, x: 25, y: 0, z: 27, zustand: 'steht', gang: null, blinkt: false }, { ...m, id: 1, x: 28.6, y: 0, z: 27.4, zustand: 'steht', gang: null, blinkt: false }];
      mehr(s);
    });
    b.bild(b.alt, 20);
    const greife = b.ablauf.greife = vi.fn<typeof b.ablauf.greife>();
    return { b, greife, bei: (x: number, z: number, dx = 0, dy = 0) => { const p = b.alt.aufSchirm({ x, y: 0.6, z })!; return { x: p.x + dx, y: p.y + dy }; } };
  };
  const menschVorlage = { id: 0, x: 0, y: 0, z: 0, winkel: 0, tempo: 0, vy: 0, amBoden: true, zustand: 'steht', gang: null, blinkt: false } as unknown as Sicht['menschen'][number];

  it('ein Finger daneben trifft trotzdem, und immer den näheren', () => {
    const { b, greife, bei } = zuZweit();
    for (const [dx, dy] of [[0, 0], [-40, 0], [0, 45], [-30, -30]] as const) {
      expect(b.alt.aufMensch(bei(25, 27, dx, dy)), `${dx}/${dy}`).toBe(true);
      b.alt.greifeBei(bei(25, 27, dx, dy));
      expect(greife.mock.lastCall![0]).toMatchObject({ x: expect.closeTo(25, 1) as number, z: expect.closeTo(27, 1) as number });
    }
    b.alt.greifeBei(bei(28.6, 27.4, 20, 10));
    expect(greife.mock.lastCall![0].x).toBeCloseTo(28.6, 1);
  });
  it('weit daneben zählt die Stelle unter dem Finger', () => {
    const { b, greife, bei } = zuZweit(), z = bei(25, 27, -140, 0);
    expect(b.alt.aufMensch(z)).toBe(false);
    b.alt.greifeBei(z);
    expect(greife.mock.lastCall![0].x).toBeLessThan(23);
  });
  it('wer blinkt oder im Schuhkarton sitzt, ist nicht gemeint', () => {
    // Eine Bühne für beide Fälle: Was die Sicht sagt, wird in jedem Takt neu gesetzt, und nach zwanzig Takten steht auch das Bild so.
    let fall: Partial<Sicht['menschen'][number]> = {};
    const { b, bei } = zuZweit((s) => { Object.assign(s.menschen[0]!, fall); });
    for (const m of [{ blinkt: true }, { x: IM_KARTON.x, z: IM_KARTON.z }]) {
      fall = m;
      b.bild(b.alt, 20);
      const { x, z } = { x: 25, z: 27, ...m };
      expect(b.alt.aufMensch(bei(x, z))).toBe(false);
    }
  });
});

describe('Die Kreatur und das Alien', () => {
  /** Sie läuft am Boden neben der Hand, sonst ist niemand zu sehen. */
  const los = (rolle: 'alien' | 'mensch', x = 25) => {
    const b = buehne(rolle, (s) => {
      if (rolle === 'alien') s.menschen = [];
      s.alien.hand = { x: 27, y: 0, z: 27 }; s.nurKreatur = true;
      s.kreatur = { ...s.kreatur, lage: 'frei', seit: s.zeit - 5, dauer: 0, x, y: 0, z: 27, winkel: 0, flitzt: false } as NonNullable<Sicht['kreatur']>;
    });
    b.bild(b.alt, 20);
    return { b, bei: (dx = 0, dy = 0) => { const p = b.alt.aufSchirm({ x, y: 0.4, z: 27 })!; return { x: p.x + dx, y: p.y + dy }; } };
  };
  it('ein Finger knapp neben ihr greift nach ihr wie nach einem Menschen, weit daneben nicht; der Mensch greift nie', () => {
    const { b, bei } = los('alien'), greife = b.ablauf.greife = vi.fn<typeof b.ablauf.greife>();
    for (const [dx, dy] of [[0, 0], [-30, 0], [0, 30]] as const) {
      expect(b.alt.aufMensch(bei(dx, dy)), `${dx}/${dy}`).toBe(true);
      b.alt.greifeBei(bei(dx, dy));
      expect(greife.mock.lastCall![0]).toMatchObject({ x: expect.closeTo(25, 0) as number, z: expect.closeTo(27, 0) as number });
    }
    expect(b.alt.aufMensch(bei(-160, 0))).toBe(false);
    expect((los('mensch').b.alt as unknown as { tierDa(): Punkt3 | null }).tierDa()).toBeNull();
  });
  it('wo sie Krach macht, laufen Ringe über den Boden', () => {
    const { b } = los('alien'), { ringe } = b.alt as unknown as { ringe: { netz: { count: number } } }, vorher = ringe.netz.count;
    b.alt.ereignis({ art: 'kreaturLaut', flitzt: false, um: 0, x: 20, y: 0, z: 5 }); b.bild(b.alt);
    expect(ringe.netz.count).toBeGreaterThan(vorher);
    b.bild(b.alt, 62); expect(ringe.netz.count).toBe(vorher);
  });
});

describe('Der Fangkreis', () => {
  type Anlauf = NonNullable<AlienSicht['anlauf']>;
  const anlauf = (seit: number, mehr: Partial<Anlauf> = {}): Anlauf => ({ mensch: null, ding: null, x: 24, y: 0, z: 26, seit, dauer: ALIEN.anlauf, ...mehr } as Anlauf);
  /** `ringe` gibt die Ringe des letzten Bildes, die um diese Stelle liegen. */
  function mitRingen(rolle: 'alien' | 'mensch', aendere: (s: Sicht) => void) {
    const b = buehne(rolle, (s) => { Object.assign(s.alien, { hand: { x: 27, y: ALIEN.schweben, z: 27 }, greift: false, anlauf: null }); aendere(s); });
    const netz = (b.alt as unknown as Record<string, Ringe>)[rolle === 'alien' ? 'ringe' : 'bodenringe']!, ring = netz.ring = belausche(netz.ring.bind(netz));
    return { b, ringe: (x: number, z: number) => { ring.mockClear(); b.bild(b.alt); return ring.mock.calls.map(([r]) => ({ ...r })).filter((r) => Math.hypot(r.x - x, r.z - z) < 0.3); } };
  }
  const rand = (l: Ringbild[]): Ringbild | undefined => l.find((r) => r.dick < 0.2);

  it('für die Menschen ist er nur da, solange das Alien zugreift, sofort ganz zu sehen und genau so groß wie der Griff', () => {
    let greift = false;
    const { b, ringe } = mitRingen('mensch', (s) => { s.alien.greift = greift; });
    b.bild(b.alt, 5);
    expect(ringe(27, 27)).toEqual([]);
    greift = true;
    // Schon im ersten Bild, unter der Hand, die gerade heranschießt.
    expect(rand(ringe(27, 27))).toMatchObject({ x: 27, z: 27, radius: ALIEN.griffWeite, deckung: 1 });
    greift = false;
    expect(ringe(27, 27)).toEqual([]);
  });
  it('im Anlauf liegt er fest, wo sie zupackt, und läuft in dieser Zeit von innen voll', () => {
    let seit = Infinity;
    const { b, ringe } = mitRingen('mensch', (s) => { if (seit === Infinity) return; s.alien.greift = true; s.alien.anlauf = anlauf(seit); });
    b.bild(b.alt, 5);
    seit = b.ablauf.sicht!.zeit + DT;
    const voll: number[] = [];
    for (let t = 0; t <= ALIEN.anlauf + DT; t += DT) {
      const l = ringe(24, 26);
      expect(rand(l)).toMatchObject({ x: 24, z: 26, radius: ALIEN.griffWeite, deckung: 1 });
      expect(ringe(27, 27)).toEqual([]);
      voll.push(Math.max(...l.filter((r) => r.dick === 1 && r.deckung > 0.5).map((r) => r.radius)));
    }
    expect(voll[0]).toBeLessThan(ALIEN.griffWeite * 0.6);
    expect(voll).toEqual([...voll].sort((a, z) => a - z));
    expect(voll.at(-1)).toBe(ALIEN.griffWeite);
  });
  it('gilt der Griff einem Ding, gibt es für die Menschen keinen: Dann zittert das Ding', () => {
    const { b, ringe } = mitRingen('mensch', (s) => { s.alien.greift = true; s.alien.anlauf = anlauf(s.zeit, { ding: 3 }); });
    b.bild(b.alt, 3);
    expect([...ringe(24, 26), ...ringe(27, 27)]).toEqual([]);
  });
  it('das Alien sieht ihn die ganze Zeit unter seiner leeren Hand, ebenso groß, und hell, sobald jemand darin steht, den es sieht', () => {
    let weit = 6, verborgen = false;
    const { b, ringe } = mitRingen('alien', (s) => { s.menschen = verborgen ? [] : [{ id: 1, x: 27 + weit, y: 0, z: 27, winkel: 0, tempo: 0, vy: 0, amBoden: true, zustand: 'steht', gang: null, blinkt: false } as unknown as Sicht['menschen'][number]]; });
    b.ablauf.loslassen();
    const farbe = (): string => { b.bild(b.alt, 20); const r = rand(ringe(27, 27))!; expect(r.radius).toBe(ALIEN.griffWeite); return r.farbe; };
    const leer = farbe();
    weit = ALIEN.griffWeite - 0.1; const drin = farbe();
    expect(drin).not.toBe(leer);
    weit = ALIEN.griffWeite + 0.1; expect(farbe()).toBe(leer);
    // Wer sich versteckt, den kennt die Sicht nicht: Der Kreis verrät ihn nicht.
    weit = 0; verborgen = true; expect(farbe()).toBe(leer);
  });
});

describe('Der Faustschlag im Bild', () => {
  const schlag = (um: number, x: number, z: number) => ({ art: 'schlag', um, x, y: 0, z, dinge: [], menschen: [] }) as never;
  it('kommt erst, wenn das Bild so weit ist, und wackelt in der Nähe mehr als von weitem', () => {
    const b = buehne('mensch'), innen = b.alt as unknown as { wackeln: { stoss(s: number): void; neu(): void }; blitz: number }, { wackeln } = innen, stoss = wackeln.stoss = belausche(wackeln.stoss.bind(wackeln));
    /** Jeder Schlag fängt auf derselben Bühne in Ruhe an: Der vorige ist verklungen und aus der Liste. */
    const stoesse = (weit: number): number[] => {
      b.bild(b.alt, 5);
      wackeln.neu(); innen.blitz = 0; stoss.mockClear();
      const ich = b.ablauf.sicht!.ich.figur!, zeit = b.ablauf.sicht!.zeit;
      b.alt.ereignis(schlag(zeit + 0.5, ich.x + weit, ich.z));
      b.bild(b.alt, 4);
      expect(stoss.mock.calls.filter(([s]) => s > 0.3)).toEqual([]);
      b.bild(b.alt, 20);
      return stoss.mock.calls.map(([s]) => s);
    };
    const [nah, fern] = [Math.max(...stoesse(2)), Math.max(0, ...stoesse(20))];
    expect(nah).toBeGreaterThan(0.95);
    expect(fern).toBeLessThan(nah * 0.5);
  });
});

describe('Klang im selben Bild', () => {
  it('fährt das Auto in den Schalter, klappert das Geschirr mit dem Krach und nicht schon mit der Meldung des Servers', () => {
    const gemeldet: number[] = [], s = STREICHE.find((x) => x.spiel === 'schalter')!;
    let bilder = 0;
    const b = buehne('mensch', (sicht) => { for (const e of sicht.ereignisse) if (e.art === 'panne' && e.spiel === s.spiel && gemeldet.length === 0) { gemeldet.push(bilder); b.alt.ereignis(e); } });
    const v = (b.alt as unknown as { v: SzeneVorgabe }).v, { haus } = (b.alt as unknown as { vorrat: Jagdvorrat }).vorrat, kracht: number[] = [], bebt: number[] = [], klirrt: number[] = [];
    v.beiKlang = (name) => { if (name === 'auto_kracht') kracht.push(bilder); if (name === 'klirren') klirrt.push(bilder); };
    const { beben } = haus;
    haus.beben = (ort, weit, kraft) => { if (Math.hypot(ort.x - STATIONEN.schalter.x, ort.z - STATIONEN.schalter.z) < 0.01) bebt.push(bilder); return beben(ort, weit, kraft); };
    b.bild(b.alt, 2);
    b.r.welt.streiche.push({ nr: s.nr, stufe: 'laeuft', seit: b.r.welt.zeit, mensch: 0 });
    b.bild(b.alt, 90, 3, () => { bilder += 1; });
    expect([gemeldet.length, kracht.length, bebt.length]).toEqual([1, 1, 1]);
    expect(Math.abs(bebt[0]! - kracht[0]!)).toBeLessThanOrEqual(1);
    expect(bebt[0]!).toBeGreaterThan(gemeldet[0]! + 2);
    expect(klirrt[0]!).toBeGreaterThanOrEqual(bebt[0]!);
  });
  it('tritt jemand in den Dosenturm, scheppert es über die Bilder verteilt, so wie die Dosen fallen', () => {
    const b = buehne('mensch'), rufe: { name: string; bild: number }[] = [], k = KRACHMACHER.find((x) => x.art === 'dosen')!;
    let bilder = 0;
    (b.alt as unknown as { v: SzeneVorgabe }).v.beiKlang = (name) => { if (name.startsWith('dose')) rufe.push({ name, bild: bilder }); };
    b.bild(b.alt, 2);
    b.alt.ereignis({ art: 'krach', stelle: k.nr, mensch: 0, um: 0, x: k.x + 0.2, y: 0, z: k.z });
    expect(rufe).toEqual([]);
    b.bild(b.alt, 90, 3, () => { bilder += 1; });
    expect(rufe.length).toBeGreaterThan(8);
    expect(new Set(rufe.map((r) => r.bild)).size).toBeGreaterThan(8);
  });
});

describe('Ein Geschleuderter schlägt auf', () => {
  interface Innen { wackeln: { stoss(s: number): void; neu(): void }; blitz: number; steht: number; sanft: boolean; film: { an: boolean }; vorrat: { wirkung: { aufprall(a: unknown): void; neu(): void }; menschen: ReadonlyMap<number, { gruppe: Object3D }> } }
  /** Eine Bühne für alle Aufschläge einer Probe. Jeder fängt in Ruhe an: Wackeln, Blitz, Staub und die Listen des vorigen sind fort, und die Ruhe ist wieder wie beim Bau. */
  const erlebnisse = () => {
    const b = buehne('mensch'), innen = b.alt as unknown as Innen, { sanft, wackeln, vorrat: { wirkung } } = innen;
    const stoss = wackeln.stoss = belausche(wackeln.stoss.bind(wackeln)), aufprall = wirkung.aufprall = belausche(wirkung.aufprall.bind(wirkung));
    /** Mensch 1 schlägt `weit` Meter neben der eigenen Figur auf, `um` Sekunden nach dem jüngsten Stand vom Server. */
    return ({ wer = 1, weit = 3, wucht = 15, um = 0.5, stelle = () => undefined }: { wer?: number; weit?: number; wucht?: number; um?: number; stelle?: (i: Innen) => void }) => {
      b.bild(b.alt, 5);
      wackeln.neu(); wirkung.neu(); Object.assign(innen, { blitz: 0, steht: 0, sanft });
      stoss.mockClear(); aufprall.mockClear();
      stelle(innen);
      const { ich, zeit } = b.ablauf.sicht!;
      b.alt.ereignis({ art: 'landung', mensch: wer, hoehe: 1, um: zeit + um, x: ich.figur!.x + weit, y: 0, z: ich.figur!.z, wucht } as never);
      let hell = 0;
      const schau = (): void => { hell = Math.max(hell, innen.blitz); };
      b.bild(b.alt, 4, 1, schau);
      const frueh = aufprall.mock.calls.length;
      b.bild(b.alt, 20, 1, schau);
      return { frueh, spaet: aufprall.mock.calls.length, bild: aufprall.mock.calls[0]?.[0] as { wucht: number; ruhig: boolean } | undefined, stoss: Math.max(0, ...stoss.mock.calls.map(([s]) => s)), hell };
    };
  };

  it('bei anderen erst, wenn das Bild so weit ist, bei einem selbst sofort, denn das rechnet das Gerät schon voraus', () => {
    const erlebe = erlebnisse();
    expect(erlebe({})).toMatchObject({ frueh: 0, spaet: 1 });
    expect(erlebe({ wer: 0, weit: 0 })).toMatchObject({ frueh: 1, spaet: 1 });
  });

  it('wackelt für den Geworfenen, für die anderen je nach Entfernung und Wucht', () => {
    const erlebe = erlebnisse();
    const selbst = erlebe({ wer: 0, weit: 0 }).stoss, nah = erlebe({ weit: 2 }).stoss, fern = erlebe({ weit: 12 }).stoss, sacht = erlebe({ weit: 2, wucht: 7 }).stoss;
    expect(selbst).toBeGreaterThan(0.6);
    expect(nah).toBeGreaterThan(fern * 1.8);
    expect(nah).toBeGreaterThan(sacht * 1.5);
    expect(fern).toBeGreaterThan(0);
  });

  it('bei „weniger Bewegung“ bleibt das Bild still und dunkel, der Staub ist trotzdem da', () => {
    const erlebe = erlebnisse();
    const laut = erlebe({ wer: 0, weit: 0 }), ruhig = erlebe({ wer: 0, weit: 0, stelle: (i) => { i.sanft = true; } });
    expect(laut.hell).toBeGreaterThan(0.2);
    expect(ruhig).toMatchObject({ spaet: 1, stoss: 0, hell: 0, bild: { ruhig: true } });
  });

  it('wer nach einem Sprung landet, macht davon nichts', () => {
    const b = buehne('mensch');
    b.bild(b.alt, 5);
    const { wirkung } = (b.alt as unknown as Innen).vorrat, aufprall = wirkung.aufprall = belausche(wirkung.aufprall.bind(wirkung));
    b.alt.ereignis({ art: 'landung', mensch: 0, hoehe: 3, um: 0, x: 0, y: 0, z: 0 } as never);
    b.bild(b.alt, 4);
    expect(aufprall).not.toHaveBeenCalled();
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

describe('Das Ziegeldach', () => {
  it('ob es eines gibt, entscheidet, wo die Figur ist: im Garten ja, im Haus nicht. Ist niemand mehr da, dem die Kamera folgt, zählt allein sie', () => {
    let weg = false;
    const b = buehne('mensch', (s) => { if (weg) { s.ich.figur = null; s.menschen = []; } }), { kamera } = b.alt as unknown as { kamera: PerspectiveCamera };
    const dach = (): boolean => {
      const d = (b.alt as unknown as { szene: Object3D }).szene.getObjectByName('ziegeldach') as LOD & { inhalt: Object3D };
      d.update(kamera);
      return d.inhalt.visible;
    };
    b.bild(b.alt, 3);
    expect([auskunft(kamera).drin, dach()]).toEqual([true, false]);
    for (const [wo, x, z, drin] of [['Garten', 30, -9, false], ['Flur', 40, 12, true]] as const) {
      versetze(b.r.welt.menschen[0]!, { x, y: 0, z });
      b.bild(b.alt, 30);
      expect([auskunft(kamera).drin, dach()], wo).toEqual([drin, !drin]);
    }
    weg = true;
    b.bild(b.alt, 2);
    expect(auskunft(kamera).drin).toBe(false);
  });
});

describe('Wer schon entkommen ist', () => {
  it('sieht das ganze Haus, und nur vom Arm des Alien löst sich auf, was weit von der Hand ist', () => {
    let weg = false;
    const b = buehne('mensch', (s) => { if (weg) { s.ich.figur = null; s.menschen = []; } });
    b.bild(b.alt, 3);
    weg = true;
    // Erst steigt die Kamera von der eigenen Figur hinauf. Solange sie noch unten ist, steht alles ganz da wie eben im Spiel.
    b.bild(b.alt);
    expect(b.alt.zuschauer.nah).toBe(true);
    for (let i = 0; i < 40 && b.alt.zuschauer.nah; i++) b.bild(b.alt, 5);
    b.bild(b.alt, 5);
    expect([b.alt.zuschauer.nah, b.alt.zuschauer.art]).toEqual([false, 'haus']);
    const arm = Zeichner.alle[0]!.werte('schuhkarton-alien')[0]!, karton = Zeichner.alle[0]!.werte('').filter((u) => u.uFreiHand && u.uFreiHand !== arm.uFreiHand);
    expect(karton.length).toBeGreaterThan(1);
    for (const u of karton) {
      expect([u.uFreiHand.value.w, u.uFreiFigur.value.w]).toEqual([0, 0]);
      // Die Kamera steht dort über zwanzig Meter weg; so nah ist ihr nichts vom Haus.
      expect(u.uFreiNah.value.y).toBeLessThan(4);
    }
    expect([arm.uFreiHand.value.w > 0, arm.uFreiNah.value.y > 0, arm.uFreiFigur.value.w]).toEqual([true, true, 0]);
    // Durchscheinend ist die Hand nur für den, der mit ihr greift.
    expect(arm.uFreiDurch.value).toBe(0);
    // Wieder im Spiel, steht der Arm da: Wer vor ihm wegläuft, soll ihn kommen sehen.
    weg = false;
    b.bild(b.alt, 3);
    expect(arm.uFreiHand.value.w).toBe(0);
    // Nur was dicht vor der Kamera schwebt, fehlt: Ein einziger Finger verdeckte dort das halbe Bild.
    expect(arm.uFreiNah.value.y).toBeLessThan(3);
  });
  it('wer raus ist, sieht erst den Film ins Glas zu Ende, und von dort fliegt die Kamera ohne Sprung hinauf', () => {
    let raus = false;
    const b = buehne('mensch', (s) => { if (raus) { s.ich.figur = null; s.menschen = []; Object.assign(s.stand.find((e) => e.id === s.ich.mensch)!, { lage: 'raus', faenge: 3 }); } });
    const ort = (): Punkt3 => ({ ...(b.alt as unknown as { lage: { ort: Punkt3 } }).lage.ort }), weit = (p: Punkt3, q: Punkt3): number => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
    b.bild(b.alt, 6);
    const vorher = ort();
    raus = true;
    let schnitte = 0, sekunden = 0, war = vorher, sprung = 0;
    // Die Meldung ist da, das Bild von den anderen noch nicht: Sie bleibt stehen, und nichts blitzt dazwischen auf.
    b.bild(b.alt); expect([b.alt.filmt, weit(ort(), vorher)]).toEqual([true, 0]);
    while (b.alt.filmt && sekunden < 9) { b.bild(b.alt); sekunden += DT; const o = ort(); if (weit(o, war) > 3) schnitte++; war = o; }
    expect(schnitte).toBeLessThanOrEqual(1); expect(sekunden).toBeGreaterThan(GLASENDE - 0.1); expect(sekunden).toBeLessThan(GLASENDE + 0.6);
    const { x, y, z } = GLASPLATZ[b.ablauf.sicht!.ich.mensch!];
    expect(weit(war, { x, y, z })).toBeLessThan(4);
    for (let i = 0; i < 60; i++) { b.bild(b.alt); const o = ort(); sprung = Math.max(sprung, weit(o, war)); war = o; }
    expect([b.alt.zuschauer.art, b.alt.zuschauer.nah, b.alt.filmt]).toEqual(['haus', false, false]);
    expect(war.y).toBeGreaterThan(40); expect(sprung).toBeLessThan(12);
  });
  it('nach jedem Schnitt rechnet three.js die Figuren für dieses Bild neu, sonst fehlte der Entkommene darin; dazwischen nicht', () => {
    let raus = false;
    const b = buehne('mensch', (s) => { if (raus) { s.ich.figur = null; s.menschen = []; s.stand.find((e) => e.id === s.ich.mensch)!.lage = 'frei'; } });
    const innen = b.alt as unknown as { kamera: PerspectiveCamera }, neu = Zeichner.alle[0]!.info.render;
    b.bild(b.alt, 6);
    const { mensch } = b.ablauf.sicht!.ich, d = DURCHGAENGE.find((e) => e.art === 'fenster')!;
    b.alt.ereignis({ art: 'ausbruch', mensch: mensch!, um: 0, durchgang: d.nr, x: d.b.x, y: 0, z: d.b.z });
    b.alt.ereignis({ art: 'entkommen', mensch: mensch!, um: 0, tor: 1 });
    raus = true;
    let schnitte = 0, war = innen.kamera.position.clone(), stand = neu.frame;
    for (let i = 0; i < 7 / DT; i++) {
      b.bild(b.alt);
      const sprang = innen.kamera.position.distanceTo(war) > 2;
      expect(neu.frame - stand, `Bild ${i}`).toBe(sprang ? 1 : 0);
      schnitte += Number(sprang); war = innen.kamera.position.clone(); stand = neu.frame;
    }
    expect(schnitte).toBeGreaterThanOrEqual(2);
  });
  it('auch die zweite eigene Sabotage einer Runde bekommt ihren Film', () => {
    let streiche: Sicht['streiche'] = [];
    const b = buehne('mensch', (s) => { s.streiche = streiche; });
    b.bild(b.alt, 3); expect(b.alt.filmt).toBe(false);
    const { zeit, ich } = b.ablauf.sicht!;
    streiche = [{ nr: 0, stufe: 'vorbei', seit: zeit - 50, mensch: ich.mensch! }, { nr: 1, stufe: 'laeuft', seit: zeit, mensch: ich.mensch! }];
    b.bild(b.alt, 8); expect(b.alt.filmt).toBe(true);
  });
  it('das Alien selbst sieht seinen Arm weiter gekürzt', () => {
    const b = buehne('alien');
    b.bild(b.alt, 5);
    const u = Zeichner.alle[0]!.werte('schuhkarton-alien')[0]!;
    expect([u.uFreiHand.value.w > 0, u.uFreiNah.value.y > 0]).toEqual([true, true]);
  });
});

describe('Die Garage', () => {
  it.each(['mensch', 'alien'] as const)('drückt jemand den Dachknopf, fahren die Klappen auf, und wer erst danach dazukommt, sieht sie gleich offen: %s', (rolle) => {
    const b = buehne(rolle), offen = (s: Szene): number => (s as unknown as { vorrat: Jagdvorrat }).vorrat.haus.dachOffen();
    b.bild(b.alt, 2); expect(offen(b.alt)).toBe(0);
    b.r.welt.dach = { auf: true, seit: b.r.welt.zeit };
    b.bild(b.alt, Math.round(DACH.dauer / DT / 2)); expect(Math.abs(offen(b.alt) - 0.5)).toBeLessThan(0.1);
    b.bild(b.alt, Math.round(DACH.dauer / DT)); expect(offen(b.alt)).toBe(1);
    const neu = b.neu();
    for (const _ of neu.waermeVor());
    neu.uebernimm(b.alt);
    b.bild(neu, 1); expect(offen(neu)).toBe(1);
  });
  it('ihr Boden liegt im Bild tiefer: Dort steht man, und dort trifft auch der Finger', () => {
    const b = buehne('mensch'), f = b.r.welt.menschen[0]!;
    versetze(f, { x: DACHPULT.x, y: 0, z: DACHPULT.z - 4 });
    b.bild(b.alt, 40);
    const s = b.ablauf.vorhersage.stand!, kamera = (b.alt as unknown as { kamera: PerspectiveCamera }).kamera, neben = { x: s.x + 1, y: 0, z: s.z }, da = b.alt.zeigtAuf(b.alt.aufSchirm(insBild(neben))!, s)!;
    expect(kamera.position.y).toBeLessThan(5.5 - GARAGENTIEFE);
    expect(Math.hypot(da.boden.x - neben.x, da.boden.z - neben.z)).toBeLessThan(0.1);
  });
});

describe('Der Finger eines Menschen', () => {
  it('zeigt auf den Boden in Höhe der Füße, und wie weit es ist, misst der Bildschirm', () => {
    const b = buehne('mensch'); b.bild(b.alt, 40);
    const f = b.ablauf.vorhersage.stand!, fuss = b.alt.aufSchirm(f)!, nah = b.alt.zeigtAuf(fuss, f)!;
    expect(Math.hypot(nah.boden.x - f.x, nah.boden.z - f.z)).toBeLessThan(0.1); expect(nah.weit).toBeLessThan(0.05);
    // Einen Meter neben ihr am Boden ist auch auf dem Schirm etwa einer.
    const g = b.alt.kameraMensch.gier, neben = { x: f.x - Math.cos(g), y: f.y, z: f.z + Math.sin(g) }, z = b.alt.zeigtAuf(b.alt.aufSchirm(neben)!, f)!;
    expect(Math.hypot(z.boden.x - neben.x, z.boden.z - neben.z)).toBeLessThan(0.1); expect(z.weit).toBeGreaterThan(0.85); expect(z.weit).toBeLessThan(1.2);
    // Über dem Horizont zählt nur die Richtung: weit weg und geradeaus.
    const oben = b.alt.zeigtAuf({ x: 422, y: 1 }, f)!, r = Math.atan2(oben.boden.x - f.x, oben.boden.z - f.z);
    expect(Math.hypot(oben.boden.x - f.x, oben.boden.z - f.z)).toBeGreaterThan(8); expect(Math.cos(r - g)).toBeGreaterThan(0.9);
  });
});

describe('Schilder und Zeichen geben Menschen frei', () => {
  type Innen = { schilder: { weg: number[] }; vonOben: boolean };
  const KLAPPE = DURCHGAENGE.find((d) => d.art === 'klappe')!, weg = (s: Szene): number[] => (s as unknown as Innen).schilder.weg;
  /** Wie weit das Fluchtschild über der Katzenklappe fort ist. */
  const nummer = (): number => SCHILDER.findIndex((s) => Math.abs(s.x - KLAPPE.a.x) < 0.1 && s.z < 1);
  const stelle = (b: ReturnType<typeof buehne>, ort: Punkt3): void => { Object.assign(b.r.welt.menschen[0]!, neueLauffigur(ort, Math.PI)); };
  const hand = (b: ReturnType<typeof buehne>, x: number, z: number): void => { for (const w of [b.r.welt.alien.hand, b.r.welt.alien.handZiel]) Object.assign(w, { x, z }); b.ablauf.fuehre({ x, z }); };

  it('fürs Alien: Kommt jemand draußen heraus, wird das Schild davor durchscheinend, und danach steht es wieder', () => {
    const b = buehne('alien');
    stelle(b, { x: KLAPPE.a.x, y: 0, z: -1.5 }); hand(b, KLAPPE.a.x, 4);
    b.bild(b.alt, 30, 2);
    expect(b.ablauf.sicht!.menschen).toHaveLength(1);
    expect(weg(b.alt)[nummer()]).toBeGreaterThan(0.9);
    expect(b.alt.leute().length).toBeGreaterThan(0);
    stelle(b, { x: 40, y: 0, z: -10 });
    b.bild(b.alt, 60, 2);
    expect(weg(b.alt)[nummer()]).toBe(0);
  });
  it('fürs Alien: Wen es nicht sieht, vor dem weicht nichts, und kein Rechteck sagt, wo er ist', () => {
    const b = buehne('alien');
    // Im Dunkeln, hinter der Mauer, unter der Erde: In seiner Sicht steht er dort nicht. Die Hand ist weit weg.
    for (const ort of [{ x: KLAPPE.a.x, y: 0, z: 0.6 }, { x: 60, y: 0, z: 34 }, { x: 34.2, y: -1.6, z: 24.4 }]) {
      stelle(b, ort); hand(b, 10, 40);
      b.bild(b.alt, 40, 2);
      expect(b.ablauf.sicht!.menschen).toEqual([]);
      expect(weg(b.alt).every((w) => w === 0)).toBe(true);
      // Nur der eigene Kreis zum Zupacken bleibt frei.
      expect(b.alt.leute()).toHaveLength(1);
    }
  });
  it('für einen Menschen zählt ein anderer hinter der Pappwand nicht, neben ihm schon', () => {
    let ort: Punkt3 = { x: 19.5, y: 0, z: 39.8 };
    const b = buehne('mensch', (s) => { s.menschen.push({ ...s.menschen[0]!, id: 1, ...ort }); });
    stelle(b, { x: 21, y: 0, z: 41 }); hand(b, 60, 8);
    b.bild(b.alt, 30);
    const zaehlt = (): number => (b.alt as unknown as { leiber: unknown[] }).leiber.length;
    expect(zaehlt()).toBe(2);
    // Im Schuhkarton: Sein Gerät weiß von ihm, aber vor ihm steht die Wand.
    ort = { x: 21, y: 0, z: 36.5 };
    b.bild(b.alt, 20);
    expect(b.ablauf.sicht!.menschen).toHaveLength(2);
    expect(zaehlt()).toBe(1);
  });
  it('für einen Menschen zählt nicht, wer hinter der Kamera oder neben dem Bild steht', () => {
    let ort: Punkt3 = { x: 19.5, y: 0, z: 39.8 };
    const b = buehne('mensch', (s) => { s.menschen.push({ ...s.menschen[0]!, id: 1, ...ort }); });
    stelle(b, { x: 21, y: 0, z: 41 }); hand(b, 60, 8);
    b.bild(b.alt, 30);
    const innen = b.alt as unknown as { leiber: unknown[]; kamera: { position: Punkt3 } }, k = innen.kamera.position, vor = { x: 21 - k.x, z: 41 - k.z }, l = Math.hypot(vor.x, vor.z);
    expect(innen.leiber).toHaveLength(2);
    // Ein Schritt hinter der Kamera; und gleich rechts neben ihr.
    for (const [zurueck, seite] of [[1.5, 0], [0, 2]] as const) {
      ort = { x: k.x - (vor.x / l) * zurueck - (vor.z / l) * seite, y: 0, z: k.z - (vor.z / l) * zurueck + (vor.x / l) * seite };
      b.bild(b.alt, 20);
      expect(b.ablauf.sicht!.menschen).toHaveLength(2);
      expect(innen.leiber).toHaveLength(1);
    }
  });
});
