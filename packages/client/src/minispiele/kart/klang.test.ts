/**
 * Kartklang: Klingt der Motor wirklich immer? (Robin, 08.12.2026: „man hat
 * nicht immer die Motorsounds, oder nicht auf allen Maps“.)
 *
 * WebAudio gibt es in jsdom nicht; ein kleiner Nachbau hält fest, was
 * gebaut, gestartet und eingestellt wird. Geprüft wird, was beim Spielen
 * schiefging: kein Tippen vor dem Rennen (online nach Neuladen), ein
 * angehaltener Kontext (iOS nach Sperre), ein geschlossener Kontext,
 * StrictMode (aus- und wieder einhängen), jede Strecke, allein, online und
 * BroRemote mit mehreren Fahrern.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const regler = { sounds: 70, musik: 50 };
vi.mock('../../klang', () => ({
  holeEinstellungen: () => regler,
  musikAn: vi.fn(),
}));

import { hupen } from './hupe';
import { KartKlang, KLANG, klangWecken, LETZTE_RUNDE_PAUSE, zielArt } from './klang';
import { drehzahl, gangGrenze, MOTOREN, motorFuer, schalten } from './klangmotor';
import { akkordToene, besetzungFuer, MUSIK, notenAus, notenHz, SCHLUSS_HALBTOENE, SCHLUSS_TEMPO, Spielleute, stueckWaehlen } from './klangmusik';
import { weg, wegZuruecksetzen } from './klangweg';
import { BOT_FIGUREN, COUNTDOWN, neuesRennen, onlineRennen, rennenSchritt, type Rennen } from './rennen';
import { baueStrecke } from './strecke';
import { STRECKEN } from './strecken';

// ---------------------------------------------------------------------------
// Ein Nachbau von WebAudio: gerade genug, um zu sehen, was eingestellt wird
// ---------------------------------------------------------------------------

class Param {
  value = 0;
  setTargetAtTime(v: number): this {
    this.value = v;
    return this;
  }
  setValueAtTime(v: number): this {
    this.value = v;
    return this;
  }
  linearRampToValueAtTime(v: number): this {
    this.value = v;
    return this;
  }
  exponentialRampToValueAtTime(v: number): this {
    this.value = v;
    return this;
  }
  cancelScheduledValues(): this {
    return this;
  }
}
class Knoten {
  connect<T>(n: T): T {
    return n;
  }
  disconnect(): void {}
}
class Quelle extends Knoten {
  static laufend = 0;
  static gestartet = 0;
  gestoppt = false;
  start(): void {
    Quelle.laufend += 1;
    Quelle.gestartet += 1;
  }
  stop(): void {
    if (!this.gestoppt) Quelle.laufend -= 1;
    this.gestoppt = true;
  }
}
class Osz extends Quelle {
  type = 'sine';
  frequency = new Param();
  detune = new Param();
}
class Puffer extends Quelle {
  buffer: unknown = null;
  loop = false;
  /** Mit Dauer gestartet, endet ein Puffer von selbst (Einzelklänge); nur Endlosschleifen zählen als laufend. */
  override start(_wann?: number, _ab?: number, dauer?: number): void {
    super.start();
    if (dauer !== undefined) this.stop();
  }
}

let kontexte: NachbauKontext[] = [];
/** Lässt der Browser das Wecken gerade zu? Ohne Geste lehnen Safari und Fernseh-Browser es ab. */
let weckenErlaubt = true;
class NachbauKontext {
  state: string = 'suspended';
  currentTime = 0;
  sampleRate = 8000;
  destination = new Knoten();
  resume = vi.fn(async () => {
    if (this.state !== 'closed' && weckenErlaubt) this.state = 'running';
  });
  suspend = vi.fn(async () => {
    this.state = 'suspended';
  });
  constructor() {
    kontexte.push(this);
  }
  createOscillator(): Osz {
    return new Osz();
  }
  createGain(): Knoten & { gain: Param } {
    return Object.assign(new Knoten(), { gain: Object.assign(new Param(), { value: 1 }) });
  }
  createBiquadFilter(): Knoten & { type: string; frequency: Param; Q: Param } {
    return Object.assign(new Knoten(), { type: 'lowpass', frequency: new Param(), Q: new Param() });
  }
  createBufferSource(): Puffer {
    return new Puffer();
  }
  createStereoPanner(): Knoten & { pan: Param } {
    return Object.assign(new Knoten(), { pan: new Param() });
  }
  createBuffer(_k: number, n: number): { getChannelData: () => Float32Array } {
    const d = new Float32Array(n);
    return { getChannelData: () => d };
  }
}

let uhr = 0;
beforeEach(() => {
  kontexte = [];
  Quelle.laufend = 0;
  Quelle.gestartet = 0;
  weckenErlaubt = true;
  uhr = 10_000;
  regler.sounds = 70;
  regler.musik = 50;
  wegZuruecksetzen();
  vi.stubGlobal('AudioContext', NachbauKontext);
  vi.spyOn(performance, 'now').mockImplementation(() => uhr);
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const DT = 1 / 60;

/** Ein Rennen Bild für Bild fahren und dabei die Wache lesen lassen, wie `useFrame` es tut. */
function fahren(r: Rennen, wache: KartKlang, sekunden: number, nebenher?: (t: number) => void): void {
  for (let t = 0; t < sekunden; t += DT) {
    rennenSchritt(r, { lenken: 0, drift: false }, false, DT);
    uhr += DT * 1000;
    const k = weg.ktx as unknown as NachbauKontext | null;
    if (k) k.currentTime += DT;
    nebenher?.(t);
    wache.takt(r, true);
  }
}

const motorLaut = (w: KartKlang): number => Math.min(...w.stand().motoren.map((m) => m.laut));

// ---------------------------------------------------------------------------
// Der Fehler: Motor nicht immer da
// ---------------------------------------------------------------------------

describe('Motor klingt immer', () => {
  it.each(Object.keys(STRECKEN))('allein auf %s: Leerlauf in der Ampel, dann Gas durch die Gänge', (id) => {
    const r = neuesRennen(baueStrecke(STRECKEN[id]!), 'Du', '#fff', true);
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, 2);
    expect(wache.stand().kontext).toBe('running');
    expect(motorLaut(wache)).toBeGreaterThan(0);
    fahren(r, wache, 5);
    const s = wache.stand();
    expect(s.motoren).toHaveLength(1);
    expect(s.motoren[0]!.laut).toBeGreaterThan(0.02);
    expect(s.motoren[0]!.gang).toBeGreaterThan(0);
    expect(s.musik).not.toBeNull();
    expect(s.umgebung).toBe(true);
    wache.beenden();
  });

  it('online nach dem Neuladen, ohne Bereit-Tippen: Der Kontext entsteht von selbst, das nächste Tippen weckt ihn', () => {
    const strecke = baueStrecke(STRECKEN.bergwerk!);
    const r = onlineRennen(strecke, [0, 1, 2, 3].map((i) => ({ name: `F${i}`, farbe: '#fff', figur: i === 2 ? 'rennfahrer' : 'basis', bot: i !== 2 })), 2);
    const wache = new KartKlang();
    wache.anmelden();
    // Kein klangWecken(): So kam man nach dem Wiederverbinden ins Rennen (der Server wusste „schon bereit“).
    // Ohne Geste bleibt ein Kontext angehalten (Safari, Chrome ohne Aktivierung).
    weckenErlaubt = false;
    fahren(r, wache, 3);
    expect(kontexte).toHaveLength(1);
    expect(wache.stand().kontext).toBe('suspended');
    // Der erste Daumen am Lenkrad: Nur in dieser Geste lässt der Browser das Wecken zu.
    weckenErlaubt = true;
    window.dispatchEvent(new Event('pointerdown'));
    weckenErlaubt = false;
    fahren(r, wache, 4);
    const s = wache.stand();
    expect(s.kontext).toBe('running');
    expect(s.motoren.map((m) => m.fahrer)).toEqual([2]);
    expect(s.motoren[0]!.motor).toBe('renner');
    expect(s.motoren[0]!.laut).toBeGreaterThan(0.02);
    wache.beenden();
  });

  it('iOS nach Sperre oder Anruf (interrupted): Die Wache stößt den Kontext sekündlich wieder an', () => {
    const r = neuesRennen(baueStrecke(STRECKEN.piratenbucht!), 'Du', '#fff', true);
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, 4);
    const k = kontexte[0]!;
    k.state = 'interrupted';
    const vorher = k.resume.mock.calls.length;
    fahren(r, wache, 2.5);
    expect(k.resume.mock.calls.length).toBeGreaterThan(vorher);
    expect(k.resume.mock.calls.length - vorher).toBeLessThanOrEqual(3);
    expect(wache.stand().kontext).toBe('running');
    wache.beenden();
  });

  it('ein geschlossener Kontext wird neu gebaut, und der Motor gleich mit', () => {
    const r = neuesRennen(baueStrecke(STRECKEN.wolkeninsel!), 'Du', '#fff', true);
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, 4);
    kontexte[0]!.state = 'closed';
    fahren(r, wache, 2);
    expect(kontexte).toHaveLength(2);
    expect(wache.stand().kontext).toBe('running');
    expect(motorLaut(wache)).toBeGreaterThan(0.02);
    wache.beenden();
  });

  it('StrictMode: aus- und wieder eingehängt bleibt die Wache hörbar', () => {
    const r = neuesRennen(baueStrecke(STRECKEN.burgnacht!), 'Du', '#fff', true);
    const wache = new KartKlang();
    wache.anmelden();
    wache.beenden();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, 5);
    expect(motorLaut(wache)).toBeGreaterThan(0.02);
    wache.beenden();
  });

  it('BroRemote: Am Fernseher klingen die Motoren aller Menschen im Bild', () => {
    const strecke = baueStrecke(STRECKEN.burghof!);
    const r = onlineRennen(strecke, ['kuh', 'astronaut', 'basis', 'basis'].map((figur, i) => ({ name: `F${i}`, farbe: '#fff', figur, bot: i > 1 })), 0);
    r.eingaben = [0, 1].map(() => ({ eingabe: { lenken: 0, drift: false }, zuenden: false }));
    const wache = new KartKlang([0, 1]);
    wache.anmelden();
    klangWecken();
    fahren(r, wache, 6);
    const s = wache.stand();
    expect(s.motoren.map((m) => m.motor)).toEqual(['traktor', 'turbine']);
    for (const m of s.motoren) expect(m.laut).toBeGreaterThan(0.01);
    // Fremde Motoren nur mit einem Hörer.
    expect(s.fremde).toEqual([]);
    wache.beenden();
  });

  it('Neustart: Die alte Wache räumt alles ab, die neue klingt wieder', () => {
    const strecke = baueStrecke(STRECKEN.burghof!);
    const alt = new KartKlang();
    alt.anmelden();
    klangWecken();
    fahren(neuesRennen(strecke, 'Du', '#fff', true), alt, 5);
    alt.beenden();
    const laufendVorher = Quelle.laufend;
    expect(laufendVorher).toBe(0);
    const neu = new KartKlang();
    neu.anmelden();
    fahren(neuesRennen(strecke, 'Du', '#fff', true), neu, 5);
    expect(motorLaut(neu)).toBeGreaterThan(0.02);
    neu.beenden();
  });

  it('Sound-Regler auf 0: kein Motor, kein Hintergrund; wieder hoch: alles zurück', () => {
    const r = neuesRennen(baueStrecke(STRECKEN.bergwerk!), 'Du', '#fff', true);
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, 4);
    regler.sounds = 0;
    fahren(r, wache, 1);
    expect(wache.stand().motoren).toHaveLength(0);
    expect(wache.stand().umgebung).toBe(false);
    regler.sounds = 60;
    fahren(r, wache, 1);
    expect(motorLaut(wache)).toBeGreaterThan(0.02);
    wache.beenden();
  });

  it('hört die nächsten Gegner mit, höchstens zwei', () => {
    const r = neuesRennen(baueStrecke(STRECKEN.burghof!), 'Du', '#fff', true);
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, COUNTDOWN + 1.5); // anderthalb Sekunden nach Los, egal wie lang die Ampel ist
    const fremde = wache.stand().fremde;
    expect(fremde.length).toBeGreaterThan(0);
    expect(fremde.length).toBeLessThanOrEqual(2);
    expect(fremde).not.toContain(r.ich);
    wache.beenden();
  });
});

// ---------------------------------------------------------------------------
// Getriebe
// ---------------------------------------------------------------------------

describe('Getriebe', () => {
  it.each(Object.values(MOTOREN))('$name schaltet beim Beschleunigen alle Gänge hoch, je einmal', (p) => {
    const g = { gang: 0 };
    let hoch = 0;
    for (let a = 0; a <= 1.2; a += 0.005) {
      const w = schalten(g, a, p.gaenge);
      if (w === 1) hoch += 1;
      expect(w).not.toBe(-1);
      const d = drehzahl(a, g.gang, p.gaenge);
      expect(d).toBeGreaterThan(0.1);
      expect(d).toBeLessThanOrEqual(1.3);
    }
    expect(hoch).toBe(p.gaenge - 1);
    expect(g.gang).toBe(p.gaenge - 1);
  });

  it('nach dem Hochschalten fällt die Drehzahl, beim Zurückschalten steigt sie', () => {
    const grenze = gangGrenze(0, 4);
    expect(drehzahl(grenze - 0.001, 0, 4)).toBeGreaterThan(drehzahl(grenze + 0.001, 1, 4));
  });

  it('ein Aufprall springt mehrere Gänge zurück, gemeldet einmal', () => {
    const g = { gang: 3 };
    expect(schalten(g, 0.05, 4)).toBe(-1);
    expect(g.gang).toBe(0);
  });

  it('pendelt nicht an der Schaltschwelle', () => {
    const g = { gang: 0 };
    const grenze = gangGrenze(0, 5);
    let wechsel = 0;
    for (let i = 0; i < 100; i += 1) if (schalten(g, grenze + (i % 2 ? 0.02 : -0.02), 5) !== 0) wechsel += 1;
    expect(wechsel).toBe(1);
  });

  it('jeder Bot fährt mit eigenem Motor, und dieselbe Figur klingt auf jedem Gerät gleich', () => {
    const namen = new Set(BOT_FIGUREN.map((f) => motorFuer(f).name));
    expect(namen.size).toBe(BOT_FIGUREN.length);
    expect(motorFuer('irgendwer').name).toBe(motorFuer('irgendwer').name);
  });
});

// ---------------------------------------------------------------------------
// Musik
// ---------------------------------------------------------------------------

describe('Musik', () => {
  const alle = Object.entries(MUSIK).flatMap(([b, liste]) => liste.map((s) => ({ b, s })));

  it.each(alle.map(({ b, s }) => [s.name, b, s] as const))('%s (%s): sechzehn volle Takte, jede Note und jeder Akkord lesbar', (_n, _b, s) => {
    expect(s.melodie).toHaveLength(16);
    expect(s.akkorde).toHaveLength(16);
    for (const takt of s.melodie) expect(takt.split(/\s+/)).toHaveLength(s.takt);
    for (const a of s.akkorde) expect(akkordToene(a)).toHaveLength(3);
    const noten = notenAus(s.melodie).filter((n) => n !== null);
    expect(noten.length).toBeGreaterThan(30);
    for (const n of noten) {
      expect(n!.hz).toBeGreaterThan(250);
      expect(n!.hz).toBeLessThan(1600);
    }
  });

  it('jede Welt hat zwei Stücke, und sie wechseln sich ab', () => {
    for (const liste of Object.values(MUSIK)) expect(liste.length).toBeGreaterThanOrEqual(2);
    const folge = Array.from({ length: 6 }, () => stueckWaehlen('bucht').name);
    for (let i = 1; i < folge.length; i += 1) expect(folge[i]).not.toBe(folge[i - 1]);
  });

  it('Strecke → Besetzung: Nacht vor Welt, unbekannte Welten spielen Burghof', () => {
    expect(besetzungFuer(undefined, false)).toBe('burghof');
    expect(besetzungFuer(undefined, true)).toBe('nacht');
    expect(besetzungFuer('berg', false)).toBe('berg');
    expect(besetzungFuer('hof', false)).toBe('burghof');
    for (const p of Object.values(STRECKEN)) expect(MUSIK[besetzungFuer(p.welt, !!p.nacht)]).toBeDefined();
  });

  it('jedes Stück lässt sich einmal ganz durchspielen', () => {
    klangWecken();
    for (const { b, s } of alle) {
      const leute = new Spielleute(s, b as keyof typeof MUSIK);
      for (let i = 0; i < leute.achtelGesamt; i += 1) leute.achtelSpielen(i, 0, 0.2);
    }
    expect(Quelle.gestartet).toBeGreaterThan(1000);
  });

  it('liest Noten mit Vorzeichen', () => {
    expect(notenHz('A4')).toBeCloseTo(440);
    expect(notenHz('F#5')).toBeCloseTo(739.99, 1);
    expect(notenHz('Bb4')).toBeCloseTo(466.16, 1);
  });
});

// ---------------------------------------------------------------------------
// Ansagen, letzte Runde, Ziel, Hupe (09.12.2026)
// ---------------------------------------------------------------------------

describe('Ansagen', () => {
  it.each([3, 5])('Countdown von %i: ein Ton je Sekunde, von oben herunter, dann einmal LOS', (n) => {
    const r = neuesRennen(baueStrecke(STRECKEN.burghof!), 'Du', '#fff', true);
    // Die Länge entscheidet das Rennen (COUNTDOWN), die Wache zählt mit — nicht fest drei.
    r.zeit = -n;
    const zaehlen = vi.spyOn(KLANG, 'zaehlen');
    const los = vi.spyOn(KLANG, 'los');
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, n + 1);
    expect(zaehlen.mock.calls.map((c) => c[0])).toEqual(Array.from({ length: n }, (_, i) => n - i));
    expect(los).toHaveBeenCalledTimes(1);
    wache.beenden();
  });

  it('letzte Runde: Jingle, die Musik setzt kurz aus und kommt schneller und höher wieder', () => {
    const r = neuesRennen(baueStrecke(STRECKEN.burghof!), 'Du', '#fff', true);
    const jingle = vi.spyOn(KLANG, 'letzteRunde');
    const runde = vi.spyOn(KLANG, 'runde');
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, COUNTDOWN + 1); // eine Sekunde nach Los, die Musik läuft
    const leute = (wache as unknown as { musik: Spielleute }).musik;
    expect(leute.tempo).toBe(1);
    const anziehen = vi.spyOn(leute, 'anziehen');
    const k = r.fahrer[r.ich]!.kart;
    const { runden } = r.strecke.plan;
    // Über die Ziellinie in die nächste und zuletzt in die letzte Runde springen.
    for (let n = 2; n <= runden; n += 1) {
      k.weg = r.strecke.laenge * (n - 1) + 1;
      fahren(r, wache, 0.1);
    }
    if (runden > 2) expect(runde).toHaveBeenCalledWith(2);
    expect(jingle).toHaveBeenCalledTimes(1);
    expect(anziehen).toHaveBeenCalledWith(LETZTE_RUNDE_PAUSE);
    expect(leute.tempo).toBe(SCHLUSS_TEMPO);
    expect(leute.halbtoene).toBe(SCHLUSS_HALBTOENE);
    fahren(r, wache, 0.5);
    expect(anziehen).toHaveBeenCalledTimes(1);
    wache.beenden();
  });

  it('transponiert: höher heißt jede Note und jeder Akkord um dieselben Halbtöne', () => {
    klangWecken();
    const k = weg.ktx as unknown as NachbauKontext;
    const stueck = MUSIK.burghof[0]!;
    const hoehen = (h: number): number[] => {
      const hz: number[] = [];
      const echt = NachbauKontext.prototype.createOscillator;
      const spion = vi.spyOn(k, 'createOscillator').mockImplementation(() => {
        const o = echt.call(k);
        const setzen = o.frequency.setValueAtTime.bind(o.frequency);
        o.frequency.setValueAtTime = (v: number) => {
          hz.push(v);
          return setzen(v);
        };
        return o;
      });
      const leute = new Spielleute(stueck, 'burghof');
      leute.halbtoene = h;
      for (let i = 0; i < 16; i += 1) leute.achtelSpielen(i, 0, 0.2);
      spion.mockRestore();
      return hz;
    };
    const normal = hoehen(0);
    const hoch = hoehen(SCHLUSS_HALBTOENE);
    expect(hoch).toHaveLength(normal.length);
    const faktor = 2 ** (SCHLUSS_HALBTOENE / 12);
    // Nebengeräusche (Trommeln, Schellen) behalten ihre Höhe; die Töne klingen um den Faktor höher.
    const hoeher = normal.filter((f, i) => f > 0 && Math.abs(hoch[i]! / f - faktor) < 0.01);
    expect(hoeher.length).toBeGreaterThan(normal.length * 0.5);
  });

  it('Ziel: Sieg, Mittelfeld und hinten klingen verschieden', () => {
    expect(zielArt(1, 8)).toBe('sieg');
    expect(zielArt(2, 8)).toBe('mitte');
    expect(zielArt(4, 8)).toBe('mitte');
    expect(zielArt(5, 8)).toBe('hinten');
    expect(zielArt(8, 8)).toBe('hinten');
    expect(zielArt(1, 1)).toBe('sieg');
    expect(zielArt(2, 2)).toBe('mitte');
    klangWecken();
    const quellen = (f: () => void): number => {
      const vor = Quelle.gestartet;
      f();
      return Quelle.gestartet - vor;
    };
    const zahl = (['sieg', 'mitte', 'hinten'] as const).map((a) => quellen(() => KLANG.ziel(a)));
    expect(new Set(zahl).size).toBe(3);
    expect(quellen(KLANG.bestzeit)).toBeGreaterThan(0);
  });
});

describe('Hupe im Klang', () => {
  it('der eigene Fahrer hupt mit dem Klang seines Motors, einmal je Druck', () => {
    const r = neuesRennen(baueStrecke(STRECKEN.burghof!), 'Du', '#fff', true);
    r.fahrer[r.ich]!.figur = 'kuh';
    const hupe = vi.spyOn(KLANG, 'hupe');
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, 0.1);
    // Auch in der Startaufstellung, und wer gedrückt hält, hupt nicht im Bildtakt.
    fahren(r, wache, 0.5, () => hupen(r, r.ich));
    expect(hupe).toHaveBeenCalledTimes(2);
    expect(hupe.mock.calls[0]).toEqual(['traktor', 1]);
    wache.beenden();
  });

  it('fremde Hupen: nah zu hören, weit weg nicht', () => {
    const r = neuesRennen(baueStrecke(STRECKEN.burghof!), 'Du', '#fff', true);
    const hupe = vi.spyOn(KLANG, 'hupe');
    const wache = new KartKlang();
    wache.anmelden();
    klangWecken();
    fahren(r, wache, 0.2);
    const nachbar = r.ich === 0 ? 1 : r.ich - 1;
    hupen(r, nachbar);
    fahren(r, wache, 0.1);
    expect(hupe).toHaveBeenCalledTimes(1);
    expect(hupe.mock.calls[0]![1]).toBeLessThan(1);
    r.fahrer[nachbar]!.kart.x += 500;
    r.zeit += 1;
    hupen(r, nachbar);
    wache.takt(r, true);
    expect(hupe).toHaveBeenCalledTimes(1);
    wache.beenden();
  });
});
