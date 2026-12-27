/** Die fünf Minispiele mit dem Finger gespielt, gegen eine echte Runde, quer und hochkant. Die Bühne liegt hier 1 : 1 im Bild. */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, PflichtSicht, PflichtStufe, SpielArt, SpielSicht } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, SPIELE, WEG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import de from '../../../i18n/de/schuhkarton-minispiele';
import en from '../../../i18n/en/schuhkarton-minispiele';
import { QUERFELD, aufBuehne, feldFuer, type Feld, type Ort } from './Buehne';
import { Minispiel } from './Minispiel';

const STUFEN: readonly PflichtStufe[] = ['geht', 'weg', 'kommt'];
type Eigen = NonNullable<PflichtSicht['eigen']>;
const runden = new Map<string, number>();

/** Eine Runde, in der das Alien gerade diese Panne repariert, an der gewünschten Stufe, dazu der Bildschirm des Alien. Eine Sicht kommt um `leitung` Takte verspätet an. */
class Tisch {
  readonly r: Runde;
  readonly getan: Aktion[] = [];
  private readonly unterwegs: Aktion[][] = [];
  private readonly sichten: ReturnType<Runde['sichtFuer']>[] = [];
  private readonly neu: (e: React.ReactElement) => void;
  private jetzige: Aktion[] = [];
  constructor(readonly art: SpielArt, ab: PflichtStufe = 'weg', private readonly leitung = 0, anpfiff = false) {
    feld = feldFuer(art, hochkant);
    // Jede Runde beginnt mitten in einer Aufgabe, und da ist noch nichts kaputt.
    const merke = `${art}-${anpfiff}`;
    let startwert = runden.get(merke) ?? 0;
    for (;; startwert++) {
      const r = new Runde({ startwert, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }, { rolle: 'mensch', name: 'N', bot: false }] });
      const { alien } = r.welt;
      r.schritt();
      if (!anpfiff) {
        while (alien.pflicht && !r.vorbei) r.schritt();
        alien.pannen = [{ spiel: art, seit: r.welt.zeit }];
        r.handeln(0, { art: 'reparieren', spiel: art });
      }
      if (alien.pflicht?.spiel !== art) continue;
      runden.set(merke, startwert);
      while (STUFEN.indexOf(alien.pflicht.stufe) < STUFEN.indexOf(ab)) r.schritt();
      this.r = r;
      break;
    }
    this.neu = render(this.bild()).rerender;
  }
  private bild(): React.ReactElement {
    this.sichten.push(structuredClone(this.r.sichtFuer(0, this.r.letztesEreignis)));
    const s = this.sichten[Math.max(0, this.sichten.length - 1 - this.leitung)]!;
    return <Minispiel pflicht={s.alien.pflicht} pannen={s.alien.pannen} zeit={s.zeit} tu={(a) => { this.getan.push(a); this.jetzige.push(a); }} />;
  }
  takt(n = 1): void {
    for (let i = 0; i < n; i++) {
      this.unterwegs.push(this.jetzige);
      this.jetzige = [];
      if (this.unterwegs.length > this.leitung) for (const a of this.unterwegs.shift()!) this.r.handeln(0, leseAktion(JSON.parse(JSON.stringify(a)))!);
      this.r.schritt();
      act(() => { this.neu(this.bild()); vi.advanceTimersByTime(DT * 1000); });
    }
  }
  sekunden(s: number): void { this.takt(Math.round(s / DT)); }
  get eigen(): Eigen { return this.r.sichtFuer(0, this.r.letztesEreignis).alien.pflicht!.eigen!; }
  /** Die Aufgabe, wie sie zuletzt auf dem Bildschirm ankam. */
  aufgabe<A extends SpielArt>(_art: A): Extract<SpielSicht, { art: A }> { return this.eigen.aufgabe as Extract<SpielSicht, { art: A }>; }
  get punkte(): number { return document.querySelectorAll('.skm-punkte i[data-an]').length; }
  get warnt(): boolean { return document.querySelector('.skm-warnrand[data-an]') !== null; }
}

const flaeche = (): Element => document.querySelector('.skm-finger')!;
const an = (o: Ort, mehr = {}): object => ({ clientX: o.x, clientY: o.y, pointerId: 1, button: 0, ...mehr });
const runter = (o: Ort, mehr = {}): void => { fireEvent.pointerDown(flaeche(), an(o, mehr)); };
const zieh = (o: Ort, mehr = {}): void => { fireEvent.pointerMove(flaeche(), an(o, mehr)); };
const hoch = (o: Ort, mehr = {}): void => { fireEvent.pointerUp(flaeche(), an(o, mehr)); };
const tippe = (o: Ort): void => { runter(o); hoch(o); };

/** Hält jemand das Handy hochkant? Danach richten sich alle Stellen hier unten. */
let hochkant = false, feld: Feld = QUERFELD;
const KANNE: Ort = { x: 250, y: 150 };
const fliegeBei = (a: { x: number; y: number }): Ort => (hochkant ? { x: 195 + a.x * 330, y: -20 + a.y * 420 } : { x: 120 + a.x * 480, y: 58 + a.y * 294 });
const imTopf = (w: number, weite = 70): Ort => ({ x: 360 + Math.cos(w) * weite, y: 206 + Math.sin(w) * weite });
const kabel = (i: number): Ort => (hochkant ? { x: 232, y: 50 + i * 100 } : { x: 176, y: 100 + i * 70 }), stecker = (i: number): Ort => (hochkant ? { x: 462, y: 50 + i * 100 } : { x: 544, y: 100 + i * 70 });
const socke = (i: number): Ort => (hochkant ? { x: 232 + (i % 3) * 128, y: -34 + Math.floor(i / 3) * 166 } : i < 5 ? { x: 96 + i * 126, y: 126 } : { x: 159 + (i - 5) * 126, y: 268 });
const paar = (a: Extract<SpielSicht, { art: 'socken' }>, gleich = true): [number, number] => {
  for (let i = 0; i < 9; i++) for (let j = i + 1; j < 9; j++) if (!a.socken[i]!.weg && !a.socken[j]!.weg && (a.socken[i]!.muster === a.socken[j]!.muster) === gleich) return [i, j];
  throw new Error('kein Paar');
};
const passt = (a: Extract<SpielSicht, { art: 'kabel' }>, i: number): number => a.stecker.findIndex((s) => s.form === a.kabel[i]!.form);

/** Ein guter Zug, so wie ein Finger ihn macht. */
function guterZug(t: Tisch): void {
  switch (t.art) {
    case 'kessel': {
      const b = t.aufgabe('kessel').becher!;
      runter(KANNE);
      t.sekunden((b.von + b.bis) / 2 / b.tempo);
      hoch(KANNE);
      return;
    }
    case 'fliege': tippe(fliegeBei(t.aufgabe('fliege'))); return;
    case 'kabel': {
      const a = t.aufgabe('kabel'), i = a.verbunden.indexOf(null), wo = stecker(passt(a, i));
      runter(kabel(i)); zieh({ x: 360, y: 200 }); zieh(wo); hoch(wo);
      return;
    }
    case 'socken': { const [i, j] = paar(t.aufgabe('socken')); tippe(socke(i)); tippe(socke(j)); return; }
    case 'suppe': {
      const vorher = t.punkte;
      let w = 0;
      runter(imTopf(w));
      for (let i = 0; i < 60 && t.punkte === vorher; i++) { t.takt(); w += 2 * Math.PI * 1.1 * DT; zieh(imTopf(w)); }
      hoch(imTopf(w));
    }
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'Date'] });
  hochkant = false;
  vi.stubGlobal('matchMedia', () => ({ matches: hochkant, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ left: feld.x, top: feld.y, width: feld.b, height: feld.h }) as DOMRect);
});
afterEach(async () => {
  cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
  // Die Uhr hier ist falsch, die Prüfungen laufen also ohne Pause durch. Auf einem vollen Rechner käme vitest sonst über eine
  // Minute nicht zu Wort und meldet „Timeout calling onTaskUpdate“, obwohl alles stimmt.
  await new Promise((r) => { setImmediate(r); });
});

describe.each(SPIELE)('%s', (art) => {
  it.each([['quer', 0], ['quer', 3], ['hochkant', 3]] as const)('lässt sich %s mit einem Finger durchspielen (Leitung %i Takte je Richtung)', (wie, leitung) => {
    hochkant = wie === 'hochkant';
    const t = new Tisch(art, 'weg', leitung);
    t.sekunden(0.5);
    for (let i = 0; i < 9 && !t.eigen.fertig && t.r.welt.alien.pflicht!.stufe === 'weg'; i++) { guterZug(t); t.takt(2 * leitung + 4); }
    expect(t.eigen.fertig).toBe(true);
    expect(document.querySelector('.skm-kopf')!.textContent).toBe(de[`schuhkarton.minispiel.heil.${art}`]);
    expect(t.punkte).toBe(document.querySelectorAll('.skm-punkte i').length);
    expect(t.getan.every((a) => leseAktion(JSON.parse(JSON.stringify(a))) !== null)).toBe(true);
    const nr = t.getan.map((a) => (a as Extract<Aktion, { art: 'spiel' }>).nr);
    expect(nr).toEqual([...new Set(nr)].sort((a, b) => a - b));
  });

  it('sagt dazu, wozu man es tut: Es repariert eine Panne; nur vor dem Anpfiff ist noch nichts kaputt', () => {
    new Tisch(art);
    expect(document.querySelector('.skm-kopf')!.textContent).toContain(de[`schuhkarton.minispiel.panne.${art}`]);
    // Der Balken zeigt, wie lange es höchstens bleibt; vor dem Anpfiff ist das kürzer.
    const balken = (): string => document.querySelector<HTMLElement>('.skm-zeit i')!.style.animationDuration;
    expect(balken()).toBe(`${WEG.hoechstens}s`);
    cleanup();
    // Mit dem Sicherungskasten beginnt keine Runde.
    if (art === 'kabel') return;
    new Tisch(art, 'weg', 0, true);
    expect(document.querySelector('.skm-kopf')!.textContent).toContain(de['schuhkarton.minispiel.vorher']);
    expect(document.querySelector('.skm-kopf')!.textContent).not.toContain(de[`schuhkarton.minispiel.panne.${art}`]);
    expect(balken()).toBe(`${WEG.vorsprungHoechstens}s`);
  });
  it('zeigt vorher, wie es geht, und hört auf, sobald man selbst anfängt', () => {
    const t = new Tisch(art);
    const ringe = (): string[] => { const r: string[] = []; for (let i = 0; i < 60; i++) { t.takt(); r.push(document.querySelector<SVGGElement>('.skm-ring')!.style.opacity); } return r; };
    expect(ringe()).toContain('1');
    runter({ x: 5, y: 5 }); hoch({ x: 5, y: 5 });
    t.sekunden(1);
    expect(ringe()).not.toContain('1');
  });

  it('nimmt außerhalb von „weg“ nichts an', () => {
    const t = new Tisch(art, 'geht');
    t.takt(4);
    tippe(kabel(0)); tippe(socke(0)); tippe(socke(1));
    t.takt(4);
    expect(t.getan).toEqual([]);
  });
});

describe('Fehler', () => {
  it('Kessel: zu früh losgelassen', () => {
    const t = new Tisch('kessel');
    t.sekunden(0.5); runter(KANNE); t.sekunden(0.3); hoch(KANNE);
    expect(t.warnt).toBe(true);
    t.sekunden(0.2);
    expect(t.eigen.sperre).toBeGreaterThan(0);
    t.sekunden(1);
    expect(t.warnt).toBe(false);
  });
  it('Kessel: nie losgelassen, der Becher läuft über', () => {
    const t = new Tisch('kessel');
    runter(KANNE); t.sekunden(2.2);
    expect(t.punkte).toBe(0);
    expect(t.eigen.aufgabe).toMatchObject({ voll: 0, haeltSeit: null });
  });
  it('Fliege: daneben', () => {
    const t = new Tisch('fliege');
    t.sekunden(0.5);
    const da = fliegeBei(t.aufgabe('fliege'));
    tippe({ x: da.x > 360 ? 130 : 590, y: da.y });
    expect(t.warnt).toBe(true);
    t.takt(2);
    expect(t.eigen.sperre).toBeGreaterThan(0);
  });
  it('Kabel: falscher Stecker; daneben losgelassen ist keiner', () => {
    const t = new Tisch('kabel');
    t.sekunden(0.5);
    runter(kabel(0)); hoch({ x: 360, y: 200 });
    expect(t.getan).toEqual([]);
    expect(t.warnt).toBe(false);
    const falsch = (passt(t.aufgabe('kabel'), 0) + 1) % 4;
    runter(kabel(0)); hoch(stecker(falsch));
    expect(t.warnt).toBe(true);
    t.takt(2);
    expect(t.eigen.sperre).toBeGreaterThan(0);
  });
  it('Socken: zwei verschiedene; zweimal dieselbe ist keiner', () => {
    const t = new Tisch('socken');
    t.sekunden(0.5);
    tippe(socke(0)); tippe(socke(0));
    expect(t.getan).toEqual([]);
    const [i, j] = paar(t.aufgabe('socken'), false);
    tippe(socke(i)); tippe(socke(j));
    expect(t.warnt).toBe(true);
  });
  it('Suppe: zu schnell gerührt', () => {
    const t = new Tisch('suppe');
    let w = 0;
    runter(imTopf(w));
    for (let i = 0; i < 30 && !t.warnt; i++) { t.takt(); w += 2 * Math.PI * 2.6 * DT; zieh(imTopf(w)); }
    expect(t.warnt).toBe(true);
    t.takt(3);
    expect(t.eigen.sperre).toBeGreaterThan(0);
  });
});

it('Suppe: Die letzte Runde zählt erst, wenn der Server sie meldet', () => {
  // Läge das Gerät vorn und gälte schon als fertig, nähme die Bühne den Finger weg, und die letzten Grad kämen nie an.
  const t = new Tisch('suppe');
  let w = 0;
  runter(imTopf(w));
  t.takt(2);
  t.r.welt.alien.pflicht!.aufgabe = { ...t.r.welt.alien.pflicht!.aufgabe!, gedreht: -0.3 } as never;
  for (let i = 0; i < 260 && !t.eigen.fertig && t.r.welt.alien.pflicht!.stufe === 'weg'; i++) { w -= 2 * Math.PI * 1.1 * DT; zieh(imTopf(w)); t.takt(); }
  expect(t.eigen.fertig).toBe(true);
  t.r.welt.alien.pflicht!.aufgabe = null;
});

it.each(['kabel', 'socken'] as const)('%s: Fällt der letzte Zug mit dem Zurückklappen zusammen, bleibt er liegen, wo er hingehört', (art) => {
  const t = new Tisch(art, 'weg', 2);
  t.sekunden(0.5);
  for (let i = 0; i < 3; i++) { guterZug(t); t.takt(8); }
  t.sekunden(WEG.mindestens);
  guterZug(t);
  while (t.r.welt.alien.pflicht!.stufe === 'weg') t.takt();
  t.takt(4);
  expect(document.querySelector<HTMLElement>('.skm')!.dataset.stufe).toBe('kommt');
  expect(t.punkte).toBe(4);
  expect(document.querySelectorAll(art === 'kabel' ? '.skm-steckt' : '.skm-socke[data-weg]')).toHaveLength(art === 'kabel' ? 4 : 8);
});

describe('Rahmen', () => {
  it('die Blattkante liegt nur beim Blättern über dem Inhalt und nimmt ihm keinen Platz', () => {
    for (const stufe of ['geht', 'weg', 'kommt'] as const) {
      new Tisch('kabel', stufe);
      const kante = document.querySelector('.skm-seite > .skm-kante');
      expect(kante !== null, stufe).toBe(stufe !== 'weg');
      // Nach dem Spielfeld im Baum, sonst läge sie darunter.
      if (kante) expect(kante.compareDocumentPosition(document.querySelector('.skm-ruettel')!) & Node.DOCUMENT_POSITION_PRECEDING, stufe).toBeTruthy();
      cleanup();
    }
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'minispiele.css'), 'utf8');
    expect(css).toMatch(/\.skm-kante \{[^}]*pointer-events: none/);
    // Die Stufen dauern länger als das Blättern. Liegt das Blatt schon oder noch flach, ist die Kante weg; sie läuft genau mit dem Blatt.
    expect(css).toMatch(/\.skm-kante \{[^}]*visibility: hidden/);
    expect(css).toMatch(/@keyframes skm-kante \{ from \{ visibility: hidden; \}.* to \{ visibility: hidden; \} \}/);
    const uhr = (stufe: string, was: string): string | undefined => new RegExp(`data-stufe='${stufe}'\\] \\.skm-${was} \\{ animation: skm-\\w+ ([\\d.]+s) .*(calc\\(.*?s\\))`).exec(css)?.slice(1).join(' ');
    for (const stufe of ['geht', 'kommt']) { expect(uhr(stufe, 'kante')).toBeTruthy(); expect(uhr(stufe, 'kante')).toBe(uhr(stufe, 'seite')); }
    // Ein Rand an der Seite, auch ein durchsichtiger, verschmälert das Spiel und zeigt rechts den Hintergrund.
    for (const [, regel] of css.matchAll(/\.skm-seite \{([^}]*)\}/g)) expect(regel).not.toMatch(/border/);
  });

  it('ein Mensch sieht nichts davon', () => {
    const { container } = render(<Minispiel pflicht={{ stufe: 'weg', spiel: 'kabel' }} pannen={[]} zeit={0} tu={() => undefined} />);
    expect(container.innerHTML).toBe('');
    expect(render(<Minispiel pflicht={null} pannen={[]} zeit={0} tu={() => undefined} />).container.innerHTML).toBe('');
  });
  it('mit dem Losgehen kommt die Seite und geht mit der Rückkehr wieder; was liegen bleibt, ist weiter kaputt', () => {
    const t = new Tisch('socken', 'geht');
    expect(document.querySelector<HTMLElement>('.skm')!.dataset.stufe).toBe('geht');
    expect(document.querySelector('.skm-kopf')!.textContent).toContain(de['schuhkarton.minispiel.panne.socken']);
    t.sekunden(WEG.dauer.geht + WEG.hoechstens + 0.1);
    expect(document.querySelector<HTMLElement>('.skm')!.dataset.stufe).toBe('kommt');
    expect(document.querySelector('.skm-kopf')!.textContent).toBe(de['schuhkarton.minispiel.bleibtKaputt']);
    // Die Leine hängt noch voll, auch wenn die Sicht keine Aufgabe mehr nennt.
    expect(document.querySelectorAll('.skm-socke')).toHaveLength(9);
    t.sekunden(WEG.dauer.kommt + 0.1);
    expect(document.querySelector('.skm')).toBeNull();
  });
  it('nur der erste Finger zählt', () => {
    const t = new Tisch('kabel');
    t.sekunden(0.5);
    const wo = stecker(passt(t.aufgabe('kabel'), 0));
    runter(kabel(0));
    runter(kabel(1), { pointerId: 2 }); zieh(stecker(0), { pointerId: 2 }); hoch(stecker(0), { pointerId: 2 });
    hoch(wo);
    t.takt(8);
    expect(t.eigen.aufgabe).toMatchObject({ verbunden: [expect.any(Number), null, null, null] });
  });
  it('der Arm des Alien reicht quer wie hochkant bis zum Bildrand, wo immer der Finger ist', () => {
    for (const h of [false, true]) for (const art of SPIELE) {
      hochkant = h;
      new Tisch(art);
      // So weit reicht das Bild auf einem langen Handy über das Feld hinaus.
      const mehr = h ? (feld.b * 844) / 390 - feld.h : 0, oben = feld.y - mehr / 2, unten = feld.y + feld.h + mehr / 2;
      const hand = document.querySelector('.skm-hand')!;
      const [, dreh, s] = /rotate\((.+?)\) scale\((.+?)\)/.exec(hand.firstElementChild!.getAttribute('transform')!)!.map(Number);
      // Beim Drücken wird die ganze Hand bis auf 0,92 kleiner.
      const lang = Number(/M-24 128V(\d+)H24/.exec(hand.innerHTML)![1]) * s * 0.92, w = (dreh * Math.PI) / 180;
      for (const x of [feld.x, feld.x + feld.b / 2, feld.x + feld.b]) for (const y of [oben, feld.y, unten]) {
        const ende = { x: x - Math.sin(w) * lang, y: y + Math.cos(w) * lang };
        expect(ende.x < feld.x || ende.x > feld.x + feld.b || ende.y > unten, `${art} ${h ? 'hochkant' : 'quer'} bei ${x}, ${Math.round(y)}`).toBe(true);
      }
      cleanup();
    }
  });
  it('alles, was man treffen muss, liegt hochkant ganz im Feld', () => {
    hochkant = true;
    for (const art of SPIELE) {
      const f = feldFuer(art, true), ziele = { kessel: [KANNE], fliege: [fliegeBei({ x: 0, y: 0 }), fliegeBei({ x: 1, y: 1 })], suppe: [imTopf(0, 116), imTopf(Math.PI, 116)], kabel: [0, 3].flatMap((i) => [kabel(i), stecker(i)]), socken: [0, 2, 6, 8].map(socke) }[art];
      for (const z of ziele) expect(z.x - 32 >= f.x && z.x + 32 <= f.x + f.b && z.y - 32 >= f.y && z.y + 32 <= f.y + f.h, `${art} ${z.x}, ${z.y}`).toBe(true);
    }
  });
  it('der Finger landet auch neben der Kerbe und mit Rand oben an der richtigen Stelle', () => {
    expect(aufBuehne({ left: 47, top: 8, width: 750, height: 361 }, 47 + 375, 8 + 180.5)).toEqual({ x: 360, y: 180 });
    expect(aufBuehne({ left: 0, top: 0, width: 1440, height: 1000 }, 0, 140)).toEqual({ x: 0, y: 0 });
    const hoch = feldFuer('socken', true), mitte = { x: hoch.x + hoch.b / 2, y: hoch.y + hoch.h / 2 };
    expect(aufBuehne({ left: 10, top: 40, width: 370, height: 780 }, 195, 430, hoch)).toEqual(mitte);
  });
});

describe.each([['de', de], ['en', en]] as const)('Texte %s', (_, w) => {
  it('jedes Spiel hat einen Satz, keiner länger als fünf Wörter', () => {
    const texte = w as Record<string, string>;
    for (const s of SPIELE) expect(texte[`schuhkarton.minispiel.satz.${s}`]).toBeTruthy();
    for (const satz of Object.values(texte)) expect(satz.split(/\s+/).length, satz).toBeLessThanOrEqual(5);
  });
});

it('wer weniger Bewegung will, bekommt Überblenden statt Umklappen', () => {
  const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'minispiele.css'), 'utf8');
  const ruhig = css.slice(css.indexOf('prefers-reduced-motion'));
  expect(ruhig).not.toContain('skm-blaettern');
  for (const stufe of ['geht', 'kommt']) expect(ruhig).toMatch(new RegExp(`data-stufe='${stufe}'\\] \\.skm-seite \\{ animation: skm-blende`));
});
