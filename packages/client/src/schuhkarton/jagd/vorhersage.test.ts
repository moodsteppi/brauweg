// @vitest-environment node
/**
 * Die Vorhersage gegen den echten Regelkern, mit einer Leitung dazwischen: 120 ms hin und zurück, 5 % der Pakete gehen
 * verloren. Die Leitung ist eine WebSocket, also TCP: Verlorenes kommt später noch einmal, und alles dahinter wartet so lange.
 * Eine zweite Leitung verschluckt Nachrichten wirklich; so schlecht ist keine echte, aber auch sie darf nichts umwerfen.
 */
import { describe, expect, it, vi } from 'vitest';

import { gleisOrt, WAGENMASS } from '@brauweg/schuhkarton-kern/jagd/arena';
import { neueLauffigur } from '@brauweg/schuhkarton-kern/jagd/bewegung';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, Eingabe, Lauffigur, Punkt3, Sicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT } from '@brauweg/schuhkarton-kern/jagd/werte';

import { Handfuehrung, Vorhersage } from './vorhersage';

// Solange der Kern noch keine Bauwerke beiträgt (Aufgabe 9), steht die Feder hier, für Server und Gerät dieselbe.
vi.mock('@brauweg/schuhkarton-kern/jagd/bauwerke', async (echt) => {
  const kern = await echt<typeof import('@brauweg/schuhkarton-kern/jagd/bauwerke')>();
  const beitragVon: typeof kern.beitragVon = (b, zeit) => {
    const vom = kern.beitragVon(b, zeit);
    if (b.art !== 'sprungfeder' || vom.flaechen.length > 0) return vom;
    return { kletterstellen: [], flaechen: [{ id: `bauwerk-${b.id}`, x: b.ort.x, z: b.ort.z, b: 0.9, t: 0.9, y: 0.35, dicke: 0.35, deckt: false, bauwerk: b.id, feder: 2.9 }] };
  };
  return { ...kern, beitragVon };
});

interface Fahrt {
  start: Punkt3;
  winkel?: number;
  sekunden: number;
  eingabe: (t: number, ort: Punkt3, figur: Lauffigur) => Partial<Eingabe>;
  vorbereiten?: (r: Runde) => void;
  /** Sekunden je Richtung. */
  weg?: number;
  verlust?: number;
  verschluckt?: boolean;
  bilder?: number;
  saat?: number;
}

const wuerfel = (saat: number) => (): number => { saat = (saat * 1664525 + 1013904223) % 4294967296; return saat / 4294967296; };

/** Eine Richtung der Leitung. Nichts überholt: Was hinter einem verlorenen Paket kommt, wartet mit. */
class Leitung<T> {
  private schlange: { an: number; was: T }[] = [];
  private zuletzt = 0;
  constructor(private readonly weg: number, private readonly verlust: number, private readonly zufall: () => number, private readonly verschluckt: boolean) {}
  schicke(jetzt: number, was: T): void {
    let an = jetzt + this.weg + (this.verlust > 0 ? this.zufall() * 0.008 : 0);
    if (this.zufall() < this.verlust) { if (this.verschluckt) return; an += 2 * this.weg + 0.03; }
    this.zuletzt = Math.max(this.zuletzt, an);
    this.schlange.push({ an: this.zuletzt, was });
  }
  hole(jetzt: number): T[] { const da = this.schlange.filter((s) => s.an <= jetzt); this.schlange.splice(0, da.length); return da.map((s) => s.was); }
}

function fahre(f: Fahrt) {
  const { weg = 0.06, verlust = 0.05, verschluckt = false, bilder = 60 } = f, zufall = wuerfel(f.saat ?? 5);
  const r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] });
  f.vorbereiten?.(r);
  Object.assign(r.welt.menschen[0]!, neueLauffigur(f.start, f.winkel ?? 0));
  const hin = new Leitung<Aktion>(weg, verlust, zufall, verschluckt), her = new Leitung<string>(weg, verlust, zufall, verschluckt);
  const v = new Vorhersage();
  let serverzeit = 0, gesendet = 0;
  const dt = 1 / bilder, verlauf: (Punkt3 & { t: number; amBoden: boolean; zug: number; zustand: string })[] = [];
  for (let t = 0; t < f.sekunden; t += dt) {
    // Bis die erste Bestätigung da war, kennt das Gerät die Länge der Leitung nicht; dieser eine Satz zählt nicht mit.
    if (t < 0.4) Object.assign(v.messung, { groesster: 0, anzahl: 0, ueber5cm: 0 });
    for (const a of hin.hole(t)) r.handeln(1, JSON.parse(JSON.stringify(a)) as Aktion);
    while (serverzeit <= t) { serverzeit += DT; r.schritt(); her.schicke(t, JSON.stringify(r.sichtFuer(1, r.letztesEreignis))); }
    for (const s of her.hole(t)) v.abgleich(JSON.parse(s) as Sicht);
    const ort = verlauf.at(-1) ?? f.start;
    const b = v.bild(dt, () => ({ x: 0, z: 0, springen: false, ...f.eingabe(t, ort, v.stand!) }), null, (a) => { gesendet++; hin.schicke(t, a); });
    if (b) verlauf.push({ t, x: b.x, y: b.y, z: b.z, amBoden: b.figur.amBoden, zug: b.zugStrecke, zustand: b.figur.zustand });
  }
  /** Größter Unterschied zwischen zwei aufeinanderfolgenden Bildwegen: Das ist, was man als Ruckeln sieht. */
  let ruck = 0;
  for (let i = 2; i < verlauf.length; i++) {
    const [a, b, c] = [verlauf[i - 2]!, verlauf[i - 1]!, verlauf[i]!];
    ruck = Math.max(ruck, Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y, c.z - 2 * b.z + a.z));
  }
  return { r, v, verlauf, ruck, gesendet, server: r.welt.menschen[0]!, messung: v.messung };
}
const cm = (m: number): string => `${(m * 100).toFixed(1)} cm`;

/**
 * Dieselbe Fahrt mit sechs verschiedenen Leitungen und einmal ohne Verlust. Ohne Verlust stimmt alles auf den Millimeter,
 * bis auf den einen Takt, nach dem das Gerät sich einen Vorrat anlegt. Mit Verlust bleibt ein Rest: Kommt eine Richtungsänderung beim Server zu spät an, ist er schon in die alte
 * weitergelaufen, und das kann kein Gerät vorher wissen. Zählt, wie oft das ist und ob man es sieht (`ruck` gegen die Fahrt
 * ohne Verlust; Anlaufen und Umkehren sind dort schon enthalten).
 */
function pruefe(was: string, f: Fahrt) {
  const glatt = fahre({ ...f, verlust: 0 }), fahrten = [1, 2, 3, 4, 5, 6].map((saat) => fahre({ ...f, saat }));
  const groesster = Math.max(...fahrten.map((x) => x.messung.groesster)), ruck = Math.max(...fahrten.map((x) => x.ruck));
  const daneben = fahrten.reduce((n, x) => n + x.messung.ueber5cm, 0) / fahrten.reduce((n, x) => n + x.messung.anzahl, 0);
  console.info(`${was}: größter Versatz ${cm(groesster)} (ohne Verlust ${cm(glatt.messung.groesster)}), über 5 cm nach ${(daneben * 100).toFixed(1)} % der Bestätigungen, Ruck je Bild ${cm(ruck)} (ohne Verlust ${cm(glatt.ruck)})`);
  expect(glatt.messung.ueber5cm).toBeLessThan(3);
  return { fahrten, groesster, daneben, mehrRuck: ruck - glatt.ruck };
}

/** Kreuz und quer mit Sprüngen, wie jemand, der flieht. Neue Richtung alle halbe Sekunde. */
const flucht = (t: number): Partial<Eingabe> => {
  const w = [0.3, 2.2, 1.1, 3.9, 5.2, 0.8, 2.9, 4.4][Math.floor(t * 2) % 8]!;
  return { x: Math.sin(w), z: Math.cos(w), springen: t % 1.3 < 0.12 };
};

describe('eigene Figur bei 120 ms und 5 % Verlust', () => {
  it('läuft und springt am Boden', () => {
    const f = pruefe('Boden', { start: { x: 7, y: 0, z: 6.6 }, sekunden: 20, eingabe: flucht });
    // Der größte Wert hängt an einer Hausecke: Auf dem Gerät stieß die Figur an, beim Server kam sie vorbei.
    expect(f.groesster).toBeLessThan(2.8);
    expect(f.daneben).toBeLessThan(0.025);
  });

  const auf = gleisOrt(-WAGENMASS.abstand);
  const zug: Fahrt = { start: { x: auf.x, y: WAGENMASS.h, z: auf.z }, sekunden: 14, eingabe: () => ({}), vorbereiten: (r) => { r.welt.nachschub.zug.bis = 1; } };
  it('steht auf dem fahrenden Zug still und rutscht nicht vom Wagen', () => {
    const f = pruefe('Zug, stehend', zug);
    for (const { verlauf } of f.fahrten) {
      expect(verlauf.at(-1)!.zug).toBeGreaterThan(20);
      for (const b of verlauf) {
        const w = gleisOrt(b.zug - WAGENMASS.abstand);
        // In der Ecke fährt der Wagen quer weiter, die Figur schneidet sie höchstens um das ab, was ein Bild ausmacht.
        expect(Math.hypot(b.x - w.x, b.z - w.z)).toBeLessThan(0.25);
        expect(b.y).toBeGreaterThan(WAGENMASS.h - 0.02);
      }
    }
    expect(f.daneben).toBeLessThan(0.02);
  });
  it('springt auf dem fahrenden Zug', () => {
    const f = pruefe('Zug, springend', { ...zug, sekunden: 8, eingabe: (t) => ({ springen: t % 1.5 > 1.38 }) });
    expect(f.groesster).toBeLessThan(0.9);
    expect(f.daneben).toBeLessThan(0.06);
  });

  it('klettert die Leiter hinauf', () => {
    const f = pruefe('Leiter', { start: { x: 4.6, y: 0, z: 6 }, sekunden: 5, eingabe: (_t, o) => (o.y < 2.4 ? { x: -1 } : {}) });
    for (const x of f.fahrten) {
      expect(x.verlauf.some((b) => b.zustand === 'klettert')).toBe(true);
      expect(x.server.y).toBeCloseTo(2.5, 1);
    }
    expect(f.groesster).toBeLessThan(0.3);
    expect(f.daneben).toBeLessThan(0.04);
  });

  it('fliegt von der Sprungfeder', () => {
    const f = pruefe('Sprungfeder', {
      start: { x: 8, y: 1.5, z: 7 }, sekunden: 6,
      vorbereiten: (r) => {
        r.welt.bauwerke.push({ id: 900, art: 'sprungfeder', ort: { x: 8, y: 0, z: 7, viertel: 0, hoehe: 2.5 }, pauseBis: 0, hub: 0, wackelt: 0 } as never);
      },
      eingabe: (t) => ({ z: Math.sin(t * 5) * 0.4 }),
    });
    for (const x of f.fahrten) expect(Math.max(...x.verlauf.map((b) => b.y))).toBeGreaterThan(2.5);
    expect(f.groesster).toBeLessThan(0.9);
    expect(f.daneben).toBeLessThan(0.06);
  });

  it('kommt auch bei wirklich verschluckten Nachrichten wieder zusammen', () => {
    const f = fahre({ start: { x: 7, y: 0, z: 6.6 }, sekunden: 20, eingabe: (t) => (t < 17 ? flucht(t) : {}), verschluckt: true });
    console.info(`Verschluckt: größter Versatz ${cm(f.messung.groesster)}`);
    const b = f.verlauf.at(-1)!;
    expect(Math.hypot(b.x - f.server.x, b.y - f.server.y, b.z - f.server.z)).toBeLessThan(0.02);
  });
});

describe('Hand des Alien', () => {
  it('folgt dem Finger sofort, sendet nur Änderungen und höchstens einmal je Takt', () => {
    const h = new Handfuehrung(), gesendet: Aktion[] = [];
    h.fuehre({ x: 5, z: 5 }, false);
    let p = { x: 0, z: 5 };
    for (let i = 0; i < 60; i++) p = h.bild(1 / 60, { x: 0, z: 5 }, false, (a) => gesendet.push(a));
    expect(gesendet).toEqual([{ art: 'hand', x: 5, z: 5, greift: false }]);
    expect(p.x).toBeGreaterThan(3);
  });
  it('gibt nach, wenn der Server sie auf Dauer woanders sieht, und folgt ihm beim Zupacken', () => {
    const h = new Handfuehrung();
    h.fuehre({ x: 5, z: 5 }, false);
    let p = { x: 0, z: 0 };
    for (let i = 0; i < 240; i++) p = h.bild(1 / 60, { x: 3, z: 5 }, false, () => {});
    expect(p.x).toBeCloseTo(3, 1);
    for (let i = 0; i < 60; i++) p = h.bild(1 / 60, { x: 9, z: 5 }, true, () => {});
    expect(p.x).toBeCloseTo(9, 1);
  });
});
