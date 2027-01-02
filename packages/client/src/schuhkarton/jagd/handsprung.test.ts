/**
 * Nichts am Alien springt. Echter Kern, echte Szene und eine Leitung mit Verzug dazwischen; je Bild wird gemessen, wo die gezeichnete Hand, ihre Kreise, die
 * vorausgesagte Hand und die Kamera sind, während der Spieler bei jeder Handlung einfach weiterlenkt. Ein Sprung ist, was schneller ist als jede Hand, und ein Ruck, was
 * sein Tempo von einem Bild zum nächsten ändert, als hätte es keine Masse.
 */
import type { Object3D, SkinnedMesh } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DINGE, STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, Punkt, Punkt3, Rolle, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { ALIEN, DT } from '@brauweg/schuhkarton-kern/jagd/werte';

/** Nur die Grafikkarte fehlt. */
class Zeichner {
  readonly domElement = document.createElement('canvas');
  readonly shadowMap = {};
  readonly info = { render: { calls: 0, triangles: 0 }, programs: [] };
  setPixelRatio(): void {} setSize(): void {} setViewport(): void {} dispose(): void {} forceContextLoss(): void {} compile(): void {}
  getContext() { return { isContextLost: () => false }; }
  render(szene: Object3D): void { szene.updateMatrixWorld(); }
}
vi.mock('three', async (echt) => ({ ...(await echt<typeof import('three')>()), WebGLRenderer: vi.fn(function () { return new Zeichner(); }) }));

/**
 * Haus, Stadt und Ameisen sind das Teure am Vorrat, und auf die Hand wirken sie nicht. Alle Szenen dieser Datei bekommen darum dieselben; gebaut werden sie beim ersten Gebrauch.
 * Immer nur eine Szene zeichnet. Entsorgt sie ihren Vorrat, nimmt sie diese drei nur aus ihrem Bild, und `neu` im ersten Bild der nächsten stellt das Haus wieder auf Anfang.
 */
vi.mock('./modelle/auswahl', async (echt) => {
  const m = await echt<typeof import('./modelle/auswahl')>(), da = new Map<string, unknown>();
  const einmal = <A extends Bauart, T extends { gruppe: Object3D; entsorgen: () => void }>(was: string, baue: (a: A) => T) => (a: A): T => {
    const k = `${was} ${a.guete}`;
    if (!da.has(k)) { const neu = baue(a); neu.entsorgen = () => { neu.gruppe.removeFromParent(); }; da.set(k, neu); }
    return da.get(k) as T;
  };
  const { haus, stadt, ameisen } = m.JAGDMODELLE;
  return { ...m, JAGDMODELLE: { ...m.JAGDMODELLE, haus: einmal('haus', haus), stadt: einmal('stadt', stadt), ameisen: einmal('ameisen', ameisen) } };
});

import type { Bauart } from '../modelle/schnittstellen';
import type { Kameralage } from './kamera';
import type { Ringbild, Ringe } from './modelle/wirkung';
import { Spielablauf } from './spielablauf';
import { Szene } from './szene';

const JE_BILD = 1 / 60, BREIT = 844, HOCH = 390;
const offen: Szene[] = [];
beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe(): void {} disconnect(): void {} });
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', () => undefined);
});
afterEach(() => { for (const s of offen.splice(0)) s.entsorgen(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

/** Was in einem Bild wo war. `schlag`: wo der Kern gerade ausholt; `naechst`: der zweite Kreis, wenn einer da ist. */
interface Bild { t: number; schlag: Punkt | null; hand: Punkt3; kreis: Punkt3 | null; naechst: Punkt3 | null; voraus: Punkt | null; kern: Punkt; kamera: Punkt3; fort: boolean }
type Fuehrung = 'stick' | 'finger';
interface Fall {
  /** Wo die Hand anfängt und wohin sie währenddessen will. */
  von: Punkt; hin: Punkt;
  vorbereiten?: (r: Runde) => void;
  /** Je Bild einmal, `t` Sekunden nach dem Anfang. */
  tu: (s: Stand, t: number) => void;
  sekunden: number;
}
interface Stand { r: Runde; ablauf: Spielablauf; szene: Szene; einmal: (name: string, um: number, t: number, was: () => void) => void }

/** Dieselbe Runde brauchen mehrere Prüfungen; gerechnet wird sie einmal. */
const schon = new Map<string, Bild[]>();
const alien = (fuehrung: Fuehrung, leitung: number, name: string): Bild[] => {
  const k = `${fuehrung} ${leitung} ${name}`, b = schon.get(k) ?? spiele('alien', fuehrung, leitung, FAELLE[name]!);
  schon.set(k, b);
  return b;
};
/** `leitung`: hin und zurück zusammen, in Sekunden. */
function spiele(rolle: Rolle, fuehrung: Fuehrung, leitung: number, fall: Fall): Bild[] {
  const sitz = rolle === 'alien' ? 0 : 1, r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }, { rolle: 'mensch', name: 'N', bot: false }] });
  while (r.welt.alien.pflicht) r.schritt();
  Object.assign(r.welt.alien, { naechstePanne: Infinity, griffPause: 0, schlagPause: 0, horchPause: 0, hand: { ...fall.von, y: ALIEN.schweben }, handZiel: { ...fall.von } });
  for (const [i, m] of r.welt.menschen.entries()) Object.assign(m, neueLauffigur({ x: 50 + i, y: 0, z: 12 }, 0));
  fall.vorbereiten?.(r);
  const hinaus: { um: number; a: Aktion }[] = [], herein: { um: number; s: Sicht }[] = [];
  let zeit = 1000, gesehen = r.letztesEreignis, takt = zeit;
  const ablauf = new Spielablauf((a) => hinaus.push({ um: zeit + leitung / 2, a }));
  vi.spyOn(performance, 'now').mockImplementation(() => zeit * 1000);
  const halter = document.createElement('div');
  halter.getBoundingClientRect = () => ({ left: 0, top: 0, width: BREIT, height: HOCH }) as DOMRect;
  const szene = new Szene({ halter, guete: 'niedrig', rolle, ablauf });
  offen.push(szene);
  ablauf.beiEreignis = (e) => szene.ereignis(e);
  szene.kameraAlien.eng = fuehrung === 'stick';
  const innen = szene as unknown as { lage: Kameralage; vorrat: { aliens: { gruppe: Object3D }[] }; ringe: Ringe | null; bodenringe: Ringe | null };
  // Der Handteller: der erste Knochen nach den Gelenken des Greifarms.
  const knochen = (innen.vorrat.aliens[0]!.gruppe.getObjectByName('alien-koerper') as SkinnedMesh).skeleton.bones, teller = knochen[knochen.findIndex((k, i) => i > 0 && k.name === '' && knochen[i - 1]!.name === 'arm1')]!;
  const ringe: Ringbild[] = [], netz = (innen.ringe ?? innen.bodenringe)!, echt = netz.ring.bind(netz);
  // Kein `vi.spyOn`: Dessen Merkliste gibt ihr Objekt nie wieder her, und an diesem hängt die ganze Szene. So blieben alle 27 im Speicher, bis er nicht mehr reichte.
  netz.ring = (b) => { ringe.push({ ...b }); echt(b); };

  const bilder: Bild[] = [], getan = new Set<string>(), VOR = 0.5;
  const stand: Stand = { r, ablauf, szene, einmal: (name, um, t, was) => { if (t >= um && !getan.has(name)) { getan.add(name); was(); } } };
  const richtung = (von: Punkt): Punkt => { const x = fall.hin.x - von.x, z = fall.hin.z - von.z, l = Math.hypot(x, z) || 1; return { x: x / l, z: z / l }; };
  const wohin = richtung(fall.von);
  // Der Finger zieht mit dem Tempo der Hand über den Boden, wie einer, der sie irgendwohin bringt.
  const finger = { ...fall.von };
  let da = false;
  for (let i = 0, n = Math.round((fall.sekunden + VOR) / JE_BILD); i < n; i++) {
    zeit += JE_BILD;
    const t = i * JE_BILD - VOR;
    while (takt <= zeit) {
      while (hinaus[0] && hinaus[0].um <= takt) r.handeln(sitz, hinaus.shift()!.a);
      r.schritt();
      herein.push({ um: takt + leitung / 2, s: JSON.parse(JSON.stringify(r.sichtFuer(sitz, gesehen))) as Sicht });
      gesehen = r.letztesEreignis;
      takt += DT;
    }
    while (herein[0] && herein[0].um <= zeit) ablauf.empfange(herein.shift()!.s, zeit);
    if (t > 0 && ablauf.sicht) {
      const lenkt = Math.hypot(fall.hin.x - finger.x, fall.hin.z - finger.z) > 0.3;
      if (rolle === 'alien') {
        const a = ablauf.handFrei && ablauf.hand.wohin;
        if (fuehrung === 'stick') { da ||= !!a && Math.hypot(fall.hin.x - a.x, fall.hin.z - a.z) < 1; ablauf.richtung = () => (da ? { x: 0, z: 0 } : wohin); }
        else {
          if (lenkt) { const { x, z } = richtung(finger); finger.x += x * ALIEN.handTempo * JE_BILD; finger.z += z * ALIEN.handTempo * JE_BILD; }
          szene.zeige(szene.aufSchirm({ x: finger.x, y: 0, z: finger.z }));
        }
      } else r.handeln(0, { art: 'hand', ...fall.hin });
      fall.tu(stand, t);
    }
    ringe.length = 0;
    (szene as unknown as { zeichne(ms: number): void }).zeichne(zeit * 1000);
    if (t < 0 || !ablauf.sicht) continue;
    const e = teller.matrixWorld.elements, ort = (b: Ringbild | undefined): Punkt3 | null => (b ? { x: b.x, y: b.y, z: b.z } : null), l = innen.lage.ort, h = r.welt.alien.hand;
    bilder.push({
      t, schlag: r.welt.alien.schlag && { x: r.welt.alien.schlag.x, z: r.welt.alien.schlag.z }, hand: { x: e[12]!, y: e[13]!, z: e[14]! }, kamera: { ...l }, kern: { x: h.x, z: h.z }, fort: !ablauf.handFrei && rolle === 'alien',
      kreis: ort(rolle === 'alien' ? ringe.find((b) => b.radius === 0.14 && b.dick === 1) : ringe.find((b) => b.radius === ALIEN.griffWeite)),
      naechst: ort(ringe.find((b) => b.striche !== undefined)),
      voraus: (ablauf as unknown as { handOrt: Punkt | null }).handOrt,
    });
  }
  return bilder;
}

interface Mass { tempo: number; ruck: number }
/** Das größte Tempo und seine größte Änderung von einem Bild zum nächsten (m/s). */
function miss(bilder: readonly Bild[], was: (b: Bild) => Punkt | null | undefined): Mass {
  const m: Mass = { tempo: 0, ruck: 0 };
  let alt: Punkt | null = null, v: Punkt | null = null;
  for (const b of bilder) {
    const p = b.fort ? null : was(b) ?? null;
    if (p && alt) {
      const w = { x: (p.x - alt.x) / JE_BILD, z: (p.z - alt.z) / JE_BILD }, tempo = Math.hypot(w.x, w.z);
      m.tempo = Math.max(m.tempo, tempo);
      if (v) m.ruck = Math.max(m.ruck, Math.hypot(w.x - v.x, w.z - v.z));
      v = w;
    } else v = null;
    alt = p;
  }
  return m;
}
const abstand = (a: Punkt | null | undefined, b: Punkt | null | undefined): number => (a && b ? Math.hypot(a.x - b.x, a.z - b.z) : 0);

const WOHN = { x: 13, z: 38 }, stell = (r: Runde, i: number, p: Punkt): void => { Object.assign(r.welt.menschen[i]!, neueLauffigur({ ...p, y: 0 }, 0)); };
const busch = DINGE.find((d) => d.art === 'busch' && d.x > 14 && d.x < 32)!, bank = DINGE.find((d) => d.art === 'bank')!;
const FAELLE: Record<string, Fall> = {
  fuehren: { von: WOHN, hin: { x: 25, z: 30 }, sekunden: 2, tu: () => undefined },
  schlagen: { von: WOHN, hin: { x: 25, z: 30 }, sekunden: 2.4, tu: (s, t) => s.einmal('schlag', 0.35, t, () => s.ablauf.schlage()) },
  greifenHier: { von: WOHN, hin: { x: 25, z: 30 }, sekunden: 2.4, tu: (s, t) => s.einmal('griff', 0.35, t, () => s.ablauf.greifeHier()) },
  greifenDort: { von: WOHN, hin: { x: 25, z: 30 }, sekunden: 2.4, tu: (s, t) => s.einmal('griff', 0.3, t, () => s.ablauf.greife({ x: 16, z: 32 })) },
  tragenUndAbstellen: {
    von: WOHN, hin: { x: 25, z: 30 }, sekunden: 3.2, vorbereiten: (r) => stell(r, 0, { x: 14.6, z: 37.2 }),
    tu: (s, t) => { s.einmal('griff', 0.1, t, () => s.ablauf.greifeHier()); s.einmal('ab', 1.6, t, () => s.ablauf.greifeHier()); },
  },
  schleudern: {
    von: WOHN, hin: { x: 25, z: 30 }, sekunden: 3, vorbereiten: (r) => stell(r, 0, { x: 14.6, z: 37.2 }),
    tu: (s, t) => { s.einmal('griff', 0.1, t, () => s.ablauf.greifeHier()); s.einmal('wurf', 1.4, t, () => s.ablauf.schlage()); },
  },
  hebenUndAbstellen: {
    von: { x: bank.x - 1, z: bank.z }, hin: { x: bank.x - 9, z: bank.z + 4 }, sekunden: 3.2,
    tu: (s, t) => { s.einmal('griff', 0.05, t, () => s.ablauf.greife({ x: bank.x, z: bank.z })); s.einmal('ab', 1.7, t, () => s.ablauf.greifeHier()); },
  },
  wehen: { von: { x: busch.x + 1, z: busch.z + 1 }, hin: { x: busch.x + 10, z: busch.z + 5 }, sekunden: 2.6, tu: (s, t) => s.einmal('griff', 0.05, t, () => s.ablauf.greife({ x: busch.x, z: busch.z })) },
  horchen: { von: WOHN, hin: { x: 25, z: 30 }, sekunden: 2, tu: (s, t) => s.einmal('horch', 0.4, t, () => s.ablauf.horche()) },
  reparieren: {
    von: { x: STATIONEN.kabel.x - 2, z: STATIONEN.kabel.z + 1.5 }, hin: { x: STATIONEN.kabel.x - 14, z: STATIONEN.kabel.z + 6 }, sekunden: 6,
    vorbereiten: (r) => { r.welt.pannen = [{ spiel: 'kabel', seit: r.welt.zeit }]; },
    tu: (s, t) => { s.einmal('rep', 0.05, t, () => s.ablauf.repariere('kabel')); if (s.r.welt.alien.pflicht?.stufe === 'weg') s.r.handeln(0, { art: 'aufhoeren' }); },
  },
  wand: { von: { x: 28, z: 28 }, hin: { x: 42, z: 28 }, sekunden: 2.4, tu: () => undefined },
  langsam: { von: WOHN, hin: { x: 25, z: 30 }, sekunden: 2.6, vorbereiten: (r) => { r.welt.pannen = [{ spiel: 'socken', seit: r.welt.zeit }]; }, tu: (s, t) => s.einmal('schlag', 0.5, t, () => s.ablauf.schlage()) },
};

/**
 * Selbst fährt die Hand höchstens 9,4 m/s. Holt sie nach einer Handlung auf oder wischt sie etwas weg, darf sie schneller sein, aber kein Bild lang einen halben
 * Meter weiter. Vorher waren es bis zu 97 m/s, beim Kreis noch mehr.
 */
const SCHNELL = 30, RUCK = 12;
const ruhig = (bilder: readonly Bild[], was: 'hand' | 'kreis' | 'kamera'): void => {
  const m = miss(bilder, (b) => b[was]);
  expect(m.tempo, `${was}: Tempo`).toBeLessThan(SCHNELL);
  expect(m.ruck, `${was}: Ruck`).toBeLessThan(was === 'kamera' ? RUCK / 3 : RUCK);
};

describe('die eigene Hand, während man weiterlenkt', () => {
  it.each(Object.keys(FAELLE))('springt nicht: %s, mit dem Stick, 200 ms Leitung', (name) => {
    const b = alien('stick', 0.2, name);
    for (const was of ['hand', 'kreis', 'kamera'] as const) ruhig(b, was);
  });
  it.each([['schlagen', 0.2], ['greifenHier', 0.2], ['greifenDort', 0.08], ['wehen', 0.08], ['tragenUndAbstellen', 0]])('springt nicht: %s, mit dem Finger, %s s Leitung', (name, leitung) => {
    const b = alien('finger', leitung, name);
    for (const was of ['hand', 'kreis', 'kamera'] as const) ruhig(b, was);
  });
  it.each([['stick', 0], ['stick', 0.2], ['finger', 0.2]] as const)('schlägt dort zu, wo sie beim Drücken gezeichnet war: %s, %s s Leitung', (fuehrung, leitung) => {
    const b = alien(fuehrung, leitung, 'schlagen'), beim = b.filter((x) => x.t < 0.35).at(-1)!;
    expect(abstand(b.find((x) => x.schlag)!.schlag, beim.kreis)).toBeLessThan(0.3);
    // Beim Fahren liegt sie im Kern nur um den Weg der Nachrichten und einen Takt zurück.
    for (const x of b.filter((y) => y.t < 0.3)) expect(abstand(x.kern, x.voraus)).toBeLessThan(ALIEN.handTempo * (leitung / 2 + DT) + 0.4);
  });
});

describe('der zweite Kreis', () => {
  it('zeigt beim Schlag, wohin die Hand danach geht, und läuft mit dem Stick mit; der erste bleibt so lange liegen', () => {
    const b = alien('stick', 0.2, 'schlagen'), i = b.findIndex((x) => x.naechst), erst = b[i]!, liegt = b.filter((x) => x.schlag);
    expect(b.slice(0, i).at(-1)!.t).toBeLessThan(0.4);
    for (const x of liegt.slice(0, 20)) expect(abstand(x.kreis, liegt[0]!.kreis)).toBeLessThan(0.1);
    // Nach einer Viertelsekunde ist er schon ein gutes Stück weiter, in Richtung Stick.
    const spaeter = b[i + 15]!, weg = { x: spaeter.naechst!.x - erst.naechst!.x, z: spaeter.naechst!.z - erst.naechst!.z };
    expect(Math.hypot(weg.x, weg.z)).toBeGreaterThan(1);
    expect(weg.x).toBeGreaterThan(0);
    expect(weg.z).toBeLessThan(0);
    ruhig(b.map((x) => ({ ...x, kreis: x.naechst })), 'kreis');
  });
  it('ist fort, sobald die Hand wieder dem Spieler folgt', () => {
    const b = alien('stick', 0.2, 'schlagen');
    expect(b[0]!.naechst).toBeNull();
    expect(b.at(-1)!.naechst).toBeNull();
    expect(alien('stick', 0.2, 'fuehren').every((x) => x.naechst === null)).toBe(true);
  });
});

describe('was die Menschen sehen', () => {
  it.each(Object.keys(FAELLE).filter((n) => !['horchen', 'reparieren', 'langsam'].includes(n)))('die fremde Hand und ihr roter Kreis springen nicht: %s', (name) => {
    const f = FAELLE[name]!, an = (s: Stand, a: Aktion): void => { s.r.handeln(0, a); }, h = (s: Stand): Punkt => s.r.welt.alien.hand;
    // Das Alien spielt hier jemand anders: Seine Knöpfe gehen geradewegs an den Kern.
    const b = spiele('mensch', 'stick', 0.1, { ...f, tu: (s, t) => f.tu({ ...s, ablauf: {
      schlage: () => an(s, s.r.welt.alien.traegt ? { art: 'werfen' } : { art: 'schlag' }), greifeHier: () => an(s, { art: 'greifen', x: h(s).x, z: h(s).z }), greife: (p: Punkt) => an(s, { art: 'greifen', ...p }),
    } as unknown as Spielablauf }, t) });
    ruhig(b, 'hand');
    ruhig(b, 'kreis');
  });
});
