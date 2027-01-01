/**
 * Die Minispiele mit dem Finger gespielt, gegen eine echte Runde, quer und hochkant. Jeder Finger geht den ganzen Weg: von einem Punkt auf dem
 * Bildschirm eines Handys durch die Kamera auf das Werkfeld in der Welt.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { STATIONEN } from '@brauweg/schuhkarton-kern/jagd/arena';
import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import { hilft } from '@brauweg/schuhkarton-kern/jagd/spiele/heizung';
import { funkt } from '@brauweg/schuhkarton-kern/jagd/spiele/motor';
import { passt as rohrPasst } from '@brauweg/schuhkarton-kern/jagd/spiele/rohr';
import { schalterLoesung } from '@brauweg/schuhkarton-kern/jagd/spiele/schalter';
import { wackelt } from '@brauweg/schuhkarton-kern/jagd/spiele/teller';
import type { Aktion, PflichtSicht, PflichtStufe, Pannenart, SpielSicht, SpielZug } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, SPIEL, SPIELE, STOERT, VON_ALLEIN, WEG } from '@brauweg/schuhkarton-kern/jagd/werte';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import type { BufferGeometry, Mesh, ShaderMaterial } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import jagdDe from '../../../i18n/de/schuhkarton-jagd';
import de from '../../../i18n/de/schuhkarton-minispiele';
import en from '../../../i18n/en/schuhkarton-minispiele';
import { vergissVibration } from '../../oberflaeche/fuehlbar';
import { setzeGeraet, vergissGeraet } from '../eingabe/geraet';
import { verbindeGeraete } from '../eingabe/geraete';
import { Probepad } from '../eingabe/padprobe';
import type { Padknopf } from '../eingabe/padwerte';
import * as TVKNOPF from '../werkfeld/fernseher';
import * as STECKBRETT from '../werkfeld/motor';
import * as HEIZTAFEL from '../werkfeld/heizung';
import * as ARMATUR from '../werkfeld/wanne';
import { ARM } from '../werkfeld/hand';
import { durchblick, type Durchblick } from '../werkfeld/lage';
import { JE, type Teil } from '../werkfeld/modell';
import type { Werkfeld } from '../werkfeld/werkfeld';
import { QUERFELD, aufBuehne, feldFuer, type Feld, type Ort } from './Buehne';
import { Minispiel } from './Minispiel';
import { amRing, HOCH, QUER } from '../werkfeld/planet';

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
  constructor(readonly art: Pannenart, ab: PflichtStufe = 'weg', private readonly leitung = 0, anpfiff = false) {
    feld = feldFuer(art, hochkant); blick = durchblick(art, bild().width / bild().height);
    // Jede Runde beginnt mitten in einer Aufgabe, und da ist noch nichts kaputt.
    const merke = `${art}-${anpfiff}`;
    let startwert = runden.get(merke) ?? 0;
    for (;; startwert++) {
      const r = new Runde({ startwert, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }, { rolle: 'mensch', name: 'N', bot: false }] });
      const { alien } = r.welt;
      r.schritt();
      if (!anpfiff) {
        while (alien.pflicht && !r.vorbei) r.schritt();
        r.welt.pannen = [{ spiel: art, seit: r.welt.zeit }];
        // Repariert wird nur dort, wo es kaputt ist.
        Object.assign(alien.hand, STATIONEN[art]);
        r.handeln(0, { art: 'reparieren', spiel: art });
      }
      // Fände sich nie eine, liefe der Test sonst ewig.
      if (startwert > 2000) throw new Error(`Keine Runde beginnt mit ${art}`);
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
    return <Minispiel pflicht={s.alien.pflicht} pannen={s.alien.pannen} zeit={s.zeit} haenge={haenge} tu={(a) => { this.getan.push(a); this.jetzige.push(a); }} />;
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
  /** Serverzeit, wie sie ungefähr auf dem Bildschirm steht. */
  get schirm(): number { return this.sichten[Math.max(0, this.sichten.length - 1 - this.leitung)]!.zeit; }
  sekunden(s: number): void { this.takt(Math.round(s / DT)); }
  get eigen(): Eigen { return this.r.sichtFuer(0, this.r.letztesEreignis).alien.pflicht!.eigen!; }
  /** Die Aufgabe, wie sie zuletzt auf dem Bildschirm ankam. */
  aufgabe<A extends Pannenart>(_art: A): Extract<SpielSicht, { art: A }> { return this.eigen.aufgabe as Extract<SpielSicht, { art: A }>; }
  /** Alle Züge eines Spiels, die hinausgingen. */
  zuege<S extends Pannenart>(spiel: S): Extract<SpielZug, { spiel: S }>[] { return this.getan.flatMap((a) => (a.art === 'spiel' && a.zug.spiel === spiel ? [a.zug as Extract<SpielZug, { spiel: S }>] : [])); }
  get punkte(): number { return document.querySelectorAll('.skm-punkte i[data-an]').length; }
  get warnt(): boolean { return document.querySelector('.skm-warnrand[data-an]') !== null; }
}

/** Auf dem Bildschirm ist es geschafft. Beim Server gilt es erst ab `WEG.schnellstens`. */
const geschafft = (): boolean => document.querySelector('.skm-kopf[data-fertig]') !== null;
const flaeche = (): Element => document.querySelector('.skm-finger')!;
/** Das Bild eines Handys, links eine Kerbe. */
const bild = (): { left: number; top: number; width: number; height: number } => (hochkant ? { left: 0, top: 0, width: 390, height: 844 } : { left: 47, top: 0, width: 797, height: 390 });
const an = (o: Ort, mehr = {}): object => { const s = blick.zumSchirm(o), r = bild(); return { clientX: r.left + s.x * r.width, clientY: r.top + s.y * r.height, pointerId: 1, button: 0, ...mehr }; };
const runter = (o: Ort, mehr = {}): void => { fireEvent.pointerDown(flaeche(), an(o, mehr)); };
const zieh = (o: Ort, mehr = {}): void => { fireEvent.pointerMove(flaeche(), an(o, mehr)); };
const hoch = (o: Ort, mehr = {}): void => { fireEvent.pointerUp(flaeche(), an(o, mehr)); };
const tippe = (o: Ort): void => { runter(o); hoch(o); };
const MAUS = { pointerType: 'mouse' };
const taste = (code: string): void => { fireEvent.keyDown(window, { code }); fireEvent.keyUp(window, { code }); };

/** Hält jemand das Handy hochkant? Danach richten sich alle Stellen hier unten. */
let hochkant = false, feld: Feld = QUERFELD, blick: Durchblick, werk: Werkfeld | null = null;
const haenge = (w: Werkfeld | null): void => { werk = w; };
/** Was von diesen Teilen gerade in der Welt zu sehen ist, und wo. */
const stehen = (name: string): NonNullable<Teil['ort']>[] => werk!.alle(name).flatMap((e) => e.ort ?? []);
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

const rohr = ({ spalte, zeile }: { spalte: number; zeile: number }): Ort => (hochkant ? { x: 196 + 102 * (spalte + 0.5), y: -60 + 102 * (zeile + 0.5) } : { x: 216 + 96 * (spalte + 0.5), y: 60 + 96 * (zeile + 0.5) });
const muell = (): Ort => (hochkant ? { x: 360, y: 22 } : { x: 360, y: 196 });
const schnippe = (seite: 'links' | 'rechts'): void => { const o = muell(), z = { x: o.x + (seite === 'links' ? -60 : 60), y: o.y + 22 }; runter(o); zieh(z); hoch(z); };
const richtig = (a: Extract<SpielSicht, { art: 'muell' }>): 'links' | 'rechts' => ((a.stuecke[a.getan]!.sorte === 'glas') === a.glasLinks ? 'links' : 'rechts');
/** Zieht die Schleuder so auf, dass sie dorthin schießt: 0 ist geradeaus, quer nach rechts, hochkant nach oben. */
const schleuder = (winkel: number, weit = 90): [Ort, Ort] => (hochkant ? [{ x: 360, y: 244 }, { x: 360 - Math.sin(winkel) * weit, y: 244 + Math.cos(winkel) * weit }] : [{ x: 234, y: 200 }, { x: 234 - Math.cos(winkel) * weit, y: 200 - Math.sin(winkel) * weit }]);
const schiesse = (winkel: number, weit?: number): void => { const [von, nach] = schleuder(winkel, weit); runter(von); zieh(nach); hoch(nach); };
const teller = (i: number): Ort => (hochkant ? { x: [256, 464][i % 2]!, y: i < 2 ? 10 : 252 } : { x: 96 + i * 176, y: 146 });
/** Der rote Knopf am Fernseher. */
const ausknopf = (): Ort => (hochkant ? TVKNOPF.HOCH : TVKNOPF.QUER);
const motorstecker = (i: number): Ort => (hochkant ? STECKBRETT.HOCH : STECKBRETT.QUER).stecker[i]!;
/** Der erste Stecker, der noch drin ist und bestimmt nicht gleich wieder funkt; `null`: gerade keiner. */
const ruhiger = (a: Extract<SpielSicht, { art: 'motor' }>, zeit: number): number | null => { const i = a.stecker.findIndex((_, nr) => !a.raus[nr] && [0, 0.1, 0.2, 0.35].every((s) => !funkt(a, nr, zeit + s))); return i < 0 ? null : i; };
/** Die beiden Räder an der Badewanne. */
const rad = (i: number): Ort => (hochkant ? ARMATUR.HOCH : ARMATUR.QUER).rad[i]!;
/** Das Handrad unter zwei Rohren der Heizung. */
const heizrad = (i: number): Ort => (hochkant ? HEIZTAFEL.HOCH : HEIZTAFEL.QUER).rad[i]!;
const schalter = (nr: number): Ort => (hochkant ? { x: 216 + 96 * nr, y: 236 } : { x: 153 + 138 * nr, y: 232 });
const korb = (x: number): Ort => (hochkant ? { x: 168 + x * 384, y: 400 } : { x: 60 + x * 600, y: 320 });
const sicherung = ({ lang, kurz }: { lang: number; kurz: number }): Ort => (hochkant ? { x: 160 + kurz * 400, y: -112 + lang * 560 } : { x: lang * 720, y: 38 + kurz * 336 });
/** Der Finger liegt unter dem Kegel, die Maus genau darauf. */
const leuchte = (o: Ort): void => { tippe({ x: o.x, y: o.y + 34 }); };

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
      return;
    }
    case 'planet': {
      // Im Kreis gegen den Uhrzeigersinn, eine Umdrehung je Zug.
      const vorher = t.punkte, auf = (g: number): Ort => amRing(hochkant ? HOCH : QUER, g);
      let g = 0;
      runter(auf(g));
      for (let i = 0; i < 80 && t.punkte === vorher && !geschafft(); i++) { t.takt(); g -= 360 * 0.7 * DT; zieh(auf(g)); }
      hoch(auf(g));
      return;
    }
    case 'rohr': tippe(rohr(t.aufgabe('rohr').teile.find((e) => !rohrPasst(e))!)); return;
    case 'muell':
      for (let i = 0; i < 20 && t.r.welt.zeit < t.aufgabe('muell').tauschtBis; i++) t.takt();
      schnippe(richtig(t.aufgabe('muell')));
      return;
    case 'katze': { const a = t.aufgabe('katze'); schiesse(a.naepfe[a.treffer]!.winkel); t.takt(8); return; }
    case 'teller': {
      for (let i = 0; i < 40 && !t.eigen.fertig; i++) {
        const nr = t.aufgabe('teller').faellt.findIndex((_, j) => wackelt(t.aufgabe('teller'), j, t.r.welt.zeit) > 0.3);
        if (nr >= 0) { tippe(teller(nr)); return; }
        t.takt();
      }
      return;
    }
    case 'buecher': {
      const vorher = t.punkte;
      for (let i = 0; i < 50 && t.punkte === vorher && !t.eigen.fertig; i++) { zieheKorb(t); t.takt(); }
      return;
    }
    case 'lampe': { const a = t.aufgabe('lampe'), wo = sicherung(a.sicherungen[a.drin.indexOf(false)]!); leuchte(wo); t.takt(6); tippe(wo); return; }
    case 'fernseher': tippe(ausknopf()); return;
    case 'wanne': { const a = t.aufgabe('wanne'); tippe(rad(a.plan[a.dran]!)); return; }
    case 'heizung': tippe(heizrad(hilft(t.aufgabe('heizung').rohre)[0]!)); return;
    case 'motor':
      for (let i = 0; i < 90 && !t.eigen.fertig; i++) { const nr = ruhiger(t.aufgabe('motor'), t.schirm); if (nr !== null) { tippe(motorstecker(nr)); return; } t.takt(); }
      return;
    case 'schalter': tippe(schalter(schalterLoesung(t.aufgabe('schalter').an)[0]!));
  }
}
/** Wo der Lichtkegel gerade steht. */
const kegel = (): Ort => { const { x, y } = (werk!.gruppe.getObjectByName('nacht') as Mesh<BufferGeometry, ShaderMaterial>).material.uniforms.uWo!.value as Ort; return { x: x / JE, y: -y / JE }; };
/** Schiebt den Korb unter das Buch, das auf dem Bildschirm als nächstes unten ankommt. */
function zieheKorb(t: Tisch, daneben = false): void {
  const x = t.eigen.aufgabe?.art === 'buecher' ? t.eigen.aufgabe.plan.find((b) => b.landet > t.schirm)?.x ?? 0.5 : 0.5;
  tippe(korb(!daneben ? x : x > 0.5 ? 0.12 : 0.88));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'Date'] });
  hochkant = false;
  vi.stubGlobal('matchMedia', () => ({ matches: hochkant, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => bild() as DOMRect);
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
    for (let i = 0; i < 24 && !t.eigen.fertig && t.r.welt.alien.pflicht!.stufe === 'weg'; i++) { if (!geschafft()) guterZug(t); t.takt(2 * leitung + 4); }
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
    // Im Dunkeln beginnt keine Runde, und auch nicht mit dem, was nur Menschen anstellen.
    if (STOERT[art] === 'dunkel' || !VON_ALLEIN.includes(art)) return;
    new Tisch(art, 'weg', 0, true);
    expect(document.querySelector('.skm-kopf')!.textContent).toContain(de['schuhkarton.minispiel.vorher']);
    expect(document.querySelector('.skm-kopf')!.textContent).not.toContain(de[`schuhkarton.minispiel.panne.${art}`]);
    expect(balken()).toBe(`${WEG.vorsprungHoechstens}s`);
  });
  it('zeigt vorher, wie es geht, und hört auf, sobald man selbst anfängt', () => {
    const t = new Tisch(art);
    const ringe = (): number => { let r = 0; for (let i = 0; i < 60; i++) { t.takt(); r += stehen('ring').length; } return r; };
    expect(ringe()).toBeGreaterThan(0);
    runter({ x: 5, y: 5 }); hoch({ x: 5, y: 5 });
    t.sekunden(1);
    expect(ringe()).toBe(0);
  });

  it('nimmt außerhalb von „weg“ nichts an', () => {
    const t = new Tisch(art, 'geht');
    t.takt(4);
    tippe(kabel(0)); tippe(socke(0)); tippe(socke(1)); schiesse(0); schnippe('links'); tippe(teller(1)); taste('ArrowLeft'); taste('Digit1'); taste('Space');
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

describe('Der Ruf, wenn etwas danebenging', () => {
  const ruf = (): string => document.querySelector('.skj-patzer')!.textContent!, mal = (): string | null => document.querySelector('.skj-patzer')!.getAttribute('data-ruft');
  let gebrummt: ReturnType<typeof vi.fn>;
  beforeEach(() => { gebrummt = vi.fn(); vergissVibration(); Object.defineProperty(navigator, 'vibrate', { value: gebrummt, configurable: true }); });
  afterEach(() => { delete (navigator as { vibrate?: unknown }).vibrate; });
  const FALSCH: Partial<Record<Pannenart, [string, (t: Tisch) => void]>> = {
    kessel: ['frueh', (t) => { runter(KANNE); t.sekunden(0.3); hoch(KANNE); }],
    fliege: ['verfehlt', (t) => { const da = fliegeBei(t.aufgabe('fliege')); tippe({ x: da.x > 360 ? 230 : 490, y: da.y }); }],
    suppe: ['schnell', (t) => { let w = 0; runter(imTopf(w)); for (let i = 0; i < 30 && !t.warnt; i++) { t.takt(); w += 2 * Math.PI * 2.6 * DT; zieh(imTopf(w)); } }],
    kabel: ['passtNicht', (t) => { runter(kabel(0)); hoch(stecker((passt(t.aufgabe('kabel'), 0) + 1) % 4)); }],
    socken: ['passtNicht', (t) => { const [i, j] = paar(t.aufgabe('socken'), false); tippe(socke(i)); tippe(socke(j)); }],
    muell: ['falscheTonne', (t) => schnippe(richtig(t.aufgabe('muell')) === 'links' ? 'rechts' : 'links')],
    katze: ['daneben', (t) => { const { winkel } = t.aufgabe('katze').naepfe[0]!; schiesse(winkel + (winkel > 0 ? -0.3 : 0.3)); }],
    teller: ['frueh', (t) => { const a = t.aufgabe('teller'); tippe(teller(a.faellt.indexOf(Math.max(...a.faellt)))); }],
    buecher: ['verfehlt', (t) => { for (let i = 0; i < 80 && !t.warnt; i++) { zieheKorb(t, true); t.takt(); } }],
  };
  it.each(Object.keys(FALSCH) as Pannenart[])('%s: steht sofort groß da, rüttelt und brummt genau einmal; nach einem guten Zug steht nichts da', (art) => {
    const t = new Tisch(art), [wort, tu] = FALSCH[art]!;
    t.sekunden(0.5);
    expect([ruf(), mal()]).toEqual(['', null]);
    gebrummt.mockClear();
    tu(t);
    expect([ruf(), mal()]).toEqual([(jagdDe as Record<string, string>)[`schuhkarton.jagd.patzer.${wort}`], '1']);
    expect(document.querySelector('.skm-warnrand')!.getAttribute('data-fehler')).toBe('1');
    // Der Fehler kommt auch noch vom Server. Das ist derselbe.
    t.sekunden(0.3);
    expect(gebrummt.mock.calls.filter(([m]) => Array.isArray(m) && m.join() === '12,50,12')).toHaveLength(1);
    expect(mal()).toBe('1');
  });
  it('was Zeit hat, ist zu spät: Der Becher läuft über, ein Teller fällt', () => {
    const t = new Tisch('kessel');
    runter(KANNE);
    for (let i = 0; i < 60 && !t.warnt; i++) t.takt();
    expect(ruf()).toBe('Zu spät!');
    cleanup();
    const u = new Tisch('teller');
    for (let i = 0; i < 160 && !u.warnt; i++) u.takt();
    expect(ruf()).toBe('Zu spät!');
  });
  it('beim zweiten Mal springt er neu auf, auch mit demselben Wort', () => {
    const t = new Tisch('muell'), falsch = (): void => schnippe(richtig(t.aufgabe('muell')) === 'links' ? 'rechts' : 'links');
    t.sekunden(0.5); falsch(); expect(mal()).toBe('1');
    t.sekunden(1.2); falsch(); expect([mal(), ruf()]).toEqual(['0', 'Falsche Tonne!']);
  });
  it('läuft die Zeit ab, ist es geschafft; niemand liest dann, dass er etwas verpatzt hat', () => {
    const t = new Tisch('kabel');
    t.sekunden(WEG.hoechstens + 0.2);
    expect([document.querySelector<HTMLElement>('.skm')!.dataset.stufe, ruf()]).toEqual(['kommt', '']);
    expect(document.querySelector('.skm-kopf')!.textContent).toBe(de['schuhkarton.minispiel.heil.kabel']);
    cleanup();
    const u = new Tisch('kabel');
    u.sekunden(WEG.aufhoeren + 0.2);
    fireEvent.pointerDown(document.querySelector('.skm-weg')!, { button: 0 });
    u.takt(4);
    expect([document.querySelector<HTMLElement>('.skm')!.dataset.stufe, ruf()]).toEqual(['kommt', '']);
    cleanup();
    const v = new Tisch('kabel');
    v.sekunden(0.5);
    for (let i = 0; i < 4; i++) { guterZug(v); v.takt(6); }
    v.sekunden(WEG.mindestens - 1);
    expect([document.querySelector<HTMLElement>('.skm')!.dataset.stufe, ruf()]).toEqual(['kommt', '']);
  });
  it('nimmt keinen Finger an und bleibt auch dem, der weniger Bewegung will', () => {
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../oberflaeche/patzer.css'), 'utf8');
    expect(css).toMatch(/\.skj-patzer \{[^}]*pointer-events: none/);
    expect(css.slice(css.indexOf('prefers-reduced-motion'))).toMatch(/\.skj-patzer\[data-ruft='0'\] \{ animation: [^}]*!important[^]*@keyframes skj-patzer-steht0 \{ 0%, 85% \{ opacity: 1; \} \}/);
  });
});

/** Von jetzt an so viele Sekunden lang: Wie oft ging die Warnung an, und wie oft die Sperre beim Server? */
function zaehleFehler(t: Tisch, sekunden: number, jeTakt: () => void = () => undefined): { gezeigt: number; dort: number } {
  let gezeigt = 0, dort = 0, warnte = t.warnt, gesperrt = t.eigen.sperre > 0;
  for (let i = 0; i < sekunden / DT && t.r.welt.alien.pflicht?.stufe === 'weg'; i++) {
    jeTakt();
    t.takt();
    const sperre = t.eigen.sperre > 0;
    if (t.warnt && !warnte) gezeigt++;
    if (sperre && !gesperrt) dort++;
    warnte = t.warnt; gesperrt = sperre;
  }
  return { gezeigt, dort };
}

describe('Spiele, deren ganze Aufgabe schon da ist', () => {
  it('Rohr: Es dreht sich sofort, und jede Taste zählt, auch wenn noch keine bestätigt ist', () => {
    const t = new Tisch('rohr', 'weg', 3);
    t.sekunden(0.5);
    const letztes = structuredClone(t.aufgabe('rohr').teile[5]!), dreht = (): number => stehen('rohrstueck')[5]!.dreh!, vorher = dreht();
    tippe(rohr(letztes));
    act(() => { vi.advanceTimersByTime(20); });
    expect(dreht()).not.toBe(vorher);
    tippe(rohr(letztes)); tippe(rohr(letztes));
    act(() => { vi.advanceTimersByTime(400); });
    expect(dreht()).toBeCloseTo(letztes.dreh * 90 + 270, 0);
    expect(t.zuege('rohr')).toHaveLength(3);
    t.takt(10);
    expect(t.aufgabe('rohr').teile[5]!.dreh).toBe((letztes.dreh + 3) % 4);
    expect(dreht()).toBeCloseTo(letztes.dreh * 90 + 270, 0);
  });
  it('Rohr: Mauer ist kein Rohr, und Tasten wählen und drehen', () => {
    const t = new Tisch('rohr');
    t.sekunden(0.5);
    const { teile } = t.aufgabe('rohr');
    for (let spalte = 0; spalte < 3; spalte++) for (let zeile = 0; zeile < 3; zeile++) if (!teile.some((e) => e.spalte === spalte && e.zeile === zeile)) tippe(rohr({ spalte, zeile }));
    expect(t.zuege('rohr')).toEqual([]);
    for (let i = 0; i < 40 && !geschafft(); i++) {
      const jetzige = t.aufgabe('rohr'), dran = jetzige.teile[jetzige.voll]!, wahl = (): Ort => stehen('wahl')[0]!;
      taste('Space');
      t.takt(2);
      if (geschafft()) break;
      // Das nächste liegt immer daneben oder darunter: hinüber mit den Pfeilen.
      const neu = t.aufgabe('rohr'), ziel = neu.teile[neu.voll]!;
      if (ziel === dran || (ziel.spalte === dran.spalte && ziel.zeile === dran.zeile)) continue;
      for (let j = 0; j < 6 && Math.hypot(wahl().x - rohr(ziel).x, wahl().y - rohr(ziel).y) > 2; j++) { const w = wahl(), z = rohr(ziel); taste(Math.abs(z.x - w.x) > 2 ? (z.x > w.x ? 'ArrowRight' : 'ArrowLeft') : z.y > w.y ? 'ArrowDown' : 'ArrowUp'); t.takt(); }
    }
    expect(geschafft()).toBe(true);
    expect(t.aufgabe('rohr').voll).toBe(6);
  });

  it('Müll: Die falsche Tonne ist sofort ein Fehler, genau einer, und das Stück bleibt', () => {
    const t = new Tisch('muell', 'weg', 3);
    t.sekunden(0.5);
    schnippe(richtig(t.aufgabe('muell')) === 'links' ? 'rechts' : 'links');
    expect(t.warnt).toBe(true);
    expect(t.punkte).toBe(0);
    expect(zaehleFehler(t, 1.6)).toEqual({ gezeigt: 0, dort: 1 });
    expect(t.warnt).toBe(false);
    schnippe(richtig(t.aufgabe('muell')));
    expect(t.punkte).toBe(1);
  });
  it('Müll: Während die Tonnen tauschen, zählt kein Schnipp; ein Zucken auch nicht; die Pfeiltasten schon', () => {
    const t = new Tisch('muell', 'weg', 1);
    t.sekunden(0.5);
    const o = muell();
    runter(o); zieh({ x: o.x + 9, y: o.y + 60 }); hoch({ x: o.x + 9, y: o.y + 60 });
    expect(t.zuege('muell')).toEqual([]);
    for (let i = 0; i < 4; i++) { taste(richtig(t.aufgabe('muell')) === 'links' ? 'ArrowLeft' : 'ArrowRight'); t.takt(4); }
    expect(t.punkte).toBe(4);
    const neu = t.aufgabe('muell');
    expect(t.r.welt.zeit).toBeLessThan(neu.tauschtBis);
    schnippe(richtig(neu)); taste('ArrowLeft'); taste('ArrowRight');
    expect(t.zuege('muell')).toHaveLength(4);
    t.sekunden(0.6);
    schnippe(richtig(neu));
    expect(t.punkte).toBe(5);
  });

  it.each(['quer', 'hochkant'])('Katze %s: Gezogen wird nach hinten, geschossen nach vorn; ohne echten Zug bleibt das Fischchen liegen', (wie) => {
    hochkant = wie === 'hochkant';
    const t = new Tisch('katze', 'weg', 3);
    t.sekunden(0.5);
    const { winkel } = t.aufgabe('katze').naepfe[0]!;
    schiesse(winkel, 12);
    const [von] = schleuder(0);
    // Nach vorn gezogen ist kein Schuss, sonst flöge es nach hinten.
    runter(von); hoch(hochkant ? { x: von.x, y: von.y - 90 } : { x: von.x + 90, y: von.y });
    expect(t.zuege('katze')).toEqual([]);
    schiesse(winkel + (winkel > 0 ? -0.3 : 0.3));
    expect(t.warnt).toBe(true);
    expect(t.punkte).toBe(0);
    expect(zaehleFehler(t, 1.4)).toEqual({ gezeigt: 0, dort: 1 });
    schiesse(winkel);
    expect(t.punkte).toBe(1);
    expect(t.zuege('katze').at(-1)!.winkel).toBeCloseTo(winkel, 5);
    t.sekunden(0.5);
    expect(t.aufgabe('katze').treffer).toBe(1);
  });
  it('Katze: Pfeile drehen die Schleuder, die Leertaste schießt', () => {
    const t = new Tisch('katze');
    t.sekunden(0.5);
    const { winkel } = t.aufgabe('katze').naepfe[0]!, code = winkel > 0 ? 'ArrowDown' : 'ArrowUp';
    fireEvent.keyDown(window, { code });
    t.sekunden(Math.abs(winkel) / 0.75);
    fireEvent.keyUp(window, { code });
    taste('Space');
    expect(t.zuege('katze')).toHaveLength(1);
    expect(t.zuege('katze')[0]!.winkel * Math.sign(winkel)).toBeCloseTo(Math.abs(winkel), 0);
    expect(t.punkte).toBe(1);
  });

  it('Teller: Wer einen ruhigen anfasst, macht genau einen Fehler, und alles steht still', () => {
    const t = new Tisch('teller', 'weg', 3);
    t.sekunden(0.3);
    const a = t.aufgabe('teller'), ruhig = a.faellt.indexOf(Math.max(...a.faellt));
    tippe(teller(ruhig));
    expect(t.warnt).toBe(true);
    const lage = (): number[] => stehen('teller').map((e) => e.wende!);
    act(() => { vi.advanceTimersByTime(20); });
    const vorher = lage();
    expect(vorher).toHaveLength(4);
    t.sekunden(0.5);
    expect(lage()).toEqual(vorher);
    expect(zaehleFehler(t, 0.6)).toEqual({ gezeigt: 0, dort: 0 });
  });
  it.each([0, 3])('Teller: Fällt einer von allein, zeigt es das Gerät genau so oft wie der Server (Leitung %i)', (leitung) => {
    const t = new Tisch('teller', 'weg', leitung);
    const { gezeigt, dort } = zaehleFehler(t, 12);
    expect(gezeigt).toBeGreaterThan(2);
    // Der Server merkt es etwas später; der letzte kann noch ausstehen.
    expect(gezeigt - dort).toBeLessThanOrEqual(1);
    expect(gezeigt - dort).toBeGreaterThanOrEqual(0);
    expect(t.punkte).toBe(0);
  });
  it('Teller: Die Ziffern stoßen den Teller an, der darüber steht', () => {
    const t = new Tisch('teller');
    for (let i = 0; i < 400 && !t.eigen.fertig && t.r.welt.alien.pflicht!.stufe === 'weg'; i++) { const a = t.aufgabe('teller'), nr = a.faellt.findIndex((_, j) => wackelt(a, j, t.r.welt.zeit) > 0.35); if (nr >= 0) { taste(`Digit${nr + 1}`); t.takt(9); } else t.takt(); }
    expect(t.r.welt.alien.pflicht!.fertigUm !== null || t.r.welt.alien.pflicht!.stufe === 'kommt').toBe(true);
    expect(t.warnt).toBe(false);
  });

  it.each([0, 3])('Bücher: Jedes verpasste zeigt das Gerät genau einmal, und der Server sieht dieselben (Leitung %i)', (leitung) => {
    const t = new Tisch('buecher', 'weg', leitung);
    const { gezeigt, dort } = zaehleFehler(t, 9, () => { if (t.eigen.aufgabe) zieheKorb(t, true); });
    expect(gezeigt).toBeGreaterThan(2);
    expect(gezeigt - dort).toBeLessThanOrEqual(1);
    expect(gezeigt - dort).toBeGreaterThanOrEqual(0);
    expect(t.punkte).toBe(0);
  });
  it('Bücher: Der Korb folgt sofort, gemeldet wird er höchstens 15-mal je Sekunde und dazu, wenn ein Buch ankommt', () => {
    const t = new Tisch('buecher');
    t.sekunden(0.2);
    runter(korb(0.5));
    const vorher = t.zuege('buecher').length;
    for (let i = 0; i < 40; i++) {
      const x = 0.5 + 0.3 * Math.sin(i / 3);
      zieh(korb(x));
      act(() => { vi.advanceTimersByTime(17); });
      // Nach einem verpassten Buch schüttelt er sich.
      if (!t.warnt) expect(stehen('korb')[0]!.x).toBeCloseTo(korb(x).x, 5);
      t.takt();
    }
    const zuege = t.zuege('buecher').slice(vorher), plan = SPIEL.buecher.anzahl;
    expect(zuege.length).toBeLessThanOrEqual(40 * (DT + 0.017) * 15 + plan);
    expect(zuege.map((z) => z.um)).toEqual([...new Set(zuege.map((z) => z.um))].sort((a, b) => a - b));
  });
  it('Bücher: Der Korb geht der Maus ohne Drücken nach, und den Pfeilen, solange man sie hält', () => {
    const t = new Tisch('buecher');
    t.sekunden(0.2);
    zieh(korb(0.8), MAUS);
    t.sekunden(0.2);
    expect(t.zuege('buecher').at(-1)!.x).toBeCloseTo(0.8, 5);
    fireEvent.keyDown(window, { code: 'ArrowLeft' });
    t.sekunden(0.2);
    fireEvent.keyUp(window, { code: 'ArrowLeft' });
    t.sekunden(0.1);
    const da = t.zuege('buecher').at(-1)!.x;
    expect(da).toBeLessThan(0.62);
    t.sekunden(0.2);
    expect(t.zuege('buecher').at(-1)!.x).toBeCloseTo(da, 1);
    // Ein Finger, der nur schwebt, gibt es nicht.
    zieh(korb(0.2));
    t.sekunden(0.2);
    expect(t.zuege('buecher').at(-1)!.x).toBeGreaterThan(0.4);
  });

  it.each(['quer', 'hochkant'])('Lampe %s: Im Dunkeln zählt kein Tipp; der erste holt das Licht, der zweite drückt und lässt es stehen', (wie) => {
    hochkant = wie === 'hochkant';
    const t = new Tisch('lampe', 'weg', 2);
    t.sekunden(0.5);
    const s = t.aufgabe('lampe').sicherungen, wo = sicherung(s[0]!);
    leuchte(wo);
    expect(t.zuege('lampe')).toEqual([]);
    t.sekunden(0.5);
    const vorher = kegel();
    expect(Math.hypot(vorher.x - wo.x, vorher.y - wo.y)).toBeLessThan(0.5);
    tippe(wo);
    expect(t.punkte).toBe(1);
    t.sekunden(0.4);
    expect(Math.hypot(kegel().x - vorher.x, kegel().y - vorher.y)).toBeLessThan(0.01);
    expect(t.aufgabe('lampe').drin).toEqual([true, false, false]);
    const [zug] = t.zuege('lampe');
    expect([zug!.nr, zug!.lang, zug!.kurz].map((x) => Math.round(x * 100))).toEqual([0, Math.round(s[0]!.lang * 100), Math.round(s[0]!.kurz * 100)]);
    expect(t.warnt).toBe(false);
  });
  it('Lampe: Der Kegel geht der Maus ohne Drücken nach, ein Klick drückt; die Pfeile schieben ihn, die Leertaste drückt', () => {
    const t = new Tisch('lampe');
    t.sekunden(0.5);
    const [eine, andere] = t.aufgabe('lampe').sicherungen.map(sicherung) as [Ort, Ort];
    zieh(eine, MAUS);
    t.takt(2);
    expect(t.zuege('lampe')).toEqual([]);
    runter(eine, MAUS); hoch(eine, MAUS);
    expect(t.punkte).toBe(1);
    t.sekunden(0.3);
    for (const [code, weg] of [[andere.x > eine.x ? 'ArrowRight' : 'ArrowLeft', Math.abs(andere.x - eine.x)], [andere.y > eine.y ? 'ArrowDown' : 'ArrowUp', Math.abs(andere.y - eine.y)]] as const) { fireEvent.keyDown(window, { code }); t.sekunden(weg / 400); fireEvent.keyUp(window, { code }); }
    taste('Space');
    expect(t.punkte).toBe(2);
  });
  it('Schalter: Jeder legt seine Nachbarn mit um, die Ziffern gehen auch, und weniger Licht als vorher ist kein Fehler', () => {
    const t = new Tisch('schalter', 'weg', 3);
    t.sekunden(0.5);
    // Je Schalter zwei Hebel, einer an und einer aus; zu sehen ist immer nur einer.
    const an = (): boolean[] => { act(() => { vi.advanceTimersByTime(300); }); return [0, 1, 2, 3].map((nr) => { const [a, b] = werk!.alle('birne').slice(2 * nr, 2 * nr + 2) as [Teil, Teil]; expect((a.ort === null) !== (b.ort === null)).toBe(true); return a.ort !== null; }); }, vorher = an();
    tippe(schalter(1));
    expect(an()).toEqual(vorher.map((x, i) => (i <= 2 ? !x : x)));
    taste('Digit4');
    expect(an()).toEqual(vorher.map((x, i) => (i === 2 ? x : !x)));
    expect(t.warnt).toBe(false);
    // Hinaus geht der zweite erst nach dem Mindestabstand.
    t.takt(10);
    expect(t.zuege('schalter').map((z) => z.nr)).toEqual([1, 3]);
    expect(t.aufgabe('schalter').an).toEqual(an());
    tippe({ x: 5, y: 5 });
    expect(t.zuege('schalter')).toHaveLength(2);
  });
  it('Motor: Wer an einem Stecker zieht, der gerade Funken sprüht, bekommt eine gewischt; die Ziffern gehen auch', () => {
    const t = new Tisch('motor');
    t.sekunden(0.5);
    for (let i = 0; i < 90 && !funkt(t.aufgabe('motor'), 1, t.schirm); i++) t.takt();
    taste('Digit2');
    expect(t.punkte).toBe(0);
    expect(t.warnt).toBe(true);
    t.sekunden(1.2);
    for (let i = 0; i < 90 && ![0, 0.1, 0.2].every((s) => !funkt(t.aufgabe('motor'), 1, t.schirm + s)); i++) t.takt();
    taste('Digit2');
    expect(t.punkte).toBe(1);
    t.takt(12);
    expect(t.aufgabe('motor').raus).toEqual([false, true, false, false, false]);
    // Den gezogenen fasst man nicht noch einmal an.
    const vorher = t.zuege('motor').length;
    tippe(motorstecker(1));
    expect(t.zuege('motor')).toHaveLength(vorher);
  });
  it('Lampe: Was nicht im Licht liegt, verrät die Welt nicht: Es ist gar nicht da', () => {
    const t = new Tisch('lampe');
    t.sekunden(0.5);
    const orte = t.aufgabe('lampe').sicherungen.map(sicherung);
    for (const ecke of [{ x: 40, y: 40 }, { x: 680, y: 320 }, { x: 360, y: 180 }, orte[0]!, orte[1]!]) {
      zieh(ecke, MAUS); t.takt(2);
      const k = kegel(), nah = orte.filter((o) => Math.hypot(o.x - k.x, o.y - k.y) < 60).length, weit = orte.filter((o) => Math.hypot(o.x - k.x, o.y - k.y) < 160).length;
      expect(stehen('sicherung').length).toBeGreaterThanOrEqual(nah);
      expect(stehen('sicherung').length).toBeLessThanOrEqual(weit);
      expect(stehen('ruf')).toHaveLength(stehen('sicherung').length);
    }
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

it.each(['kabel', 'socken'] as const)('%s: Fällt der letzte Zug mit dem Weggehen zusammen, bleibt er liegen, wo er hingehört', (art) => {
  const t = new Tisch(art, 'weg', 2);
  t.sekunden(0.5);
  for (let i = 0; i < 3; i++) { guterZug(t); t.takt(8); }
  t.sekunden(WEG.mindestens);
  guterZug(t);
  while (t.r.welt.alien.pflicht!.stufe === 'weg') t.takt();
  t.takt(4);
  expect(document.querySelector<HTMLElement>('.skm')!.dataset.stufe).toBe('kommt');
  expect(t.punkte).toBe(4);
  t.sekunden(0.6);
  if (art === 'kabel') expect(stehen('stecker').map((s) => Math.round(s.x))).toEqual([0, 1, 2, 3].map(() => Math.round(stehen('stecker')[0]!.x)));
  else expect(stehen('socke')).toHaveLength(1);
});

describe('Die Heizung', () => {
  const tafel = (): HEIZTAFEL.Heiztafel => (hochkant ? HEIZTAFEL.HOCH : HEIZTAFEL.QUER);
  /** Wie hoch der Spiegel in jedem Rohr steht, in Stücken. */
  const pegel = (): number[] => stehen('spiegel').map((s) => { const l = tafel(); return ((l.unten - s.y) * 6) / (l.unten - l.oben); });
  /** Stellt diese Füllstände ein, als hätte die Runde so begonnen. */
  const mit = (rohre: number[]): Tisch => { const t = new Tisch('heizung'); (t.r.welt.alien.pflicht!.aufgabe as { rohre: number[] }).rohre = [...rohre]; t.sekunden(1.2); return t; };

  it('der Spiegel steht, wo die Regeln es sagen, und der Pfeil zeigt vom vollen zum leeren Rohr', () => {
    mit([5, 1, 1, 5]);
    pegel().forEach((h, i) => expect(Math.abs(h - [5, 1, 1, 5][i]!), `Rohr ${i}`).toBeLessThan(0.15));
    expect(stehen('fliesst').map((p) => p.dreh)).toEqual([0, 180]);
    expect(stehen('gleich'), 'in der Mitte gleich hoch').toHaveLength(1);
  });
  it('ein Druck lässt es hinüberschwappen: sofort, mit Nachschwingen, und dann steht es ein Stück weiter', () => {
    const t = mit([5, 1, 1, 5]);
    tippe(heizrad(0)); t.takt(3);
    expect(stehen('tropfen').length).toBeGreaterThan(0);
    let schief = 0; for (let i = 0; i < 12; i++) { t.takt(); schief = Math.max(schief, ...stehen('spiegel').map((s) => Math.abs(s.dreh ?? 0))); }
    expect(schief).toBeGreaterThan(1);
    t.sekunden(1.2);
    pegel().slice(0, 2).forEach((h, i) => expect(Math.abs(h - [4, 2][i]!)).toBeLessThan(0.15));
  });
  it('wo beide gleich hoch stehen, ruckelt das Rad nur: kein Zug, kein Patzer, keine Sperre', () => {
    const t = mit([5, 1, 1, 5]);
    tippe(heizrad(1)); t.takt(2);
    expect(stehen('rad').map((r) => Math.abs(r.dreh ?? 0) > 0.5)).toEqual([false, true, false]);
    t.sekunden(0.6);
    expect([t.zuege('heizung'), t.warnt, document.querySelector('.skj-patzer')?.textContent ?? '']).toEqual([[], false, '']);
  });
  it('ein Umweg ist erlaubt: Das Wasser läuft, aber niemand schimpft, und es geht trotzdem noch auf', () => {
    const t = mit([3, 2, 5, 2]);
    tippe(heizrad(0)); t.sekunden(0.5);
    expect([t.zuege('heizung').length, t.warnt, t.aufgabe('heizung').rohre]).toEqual([1, false, [2, 3, 5, 2]]);
    for (let i = 0; i < 12 && !t.eigen.fertig; i++) { const nr = hilft(t.aufgabe('heizung').rohre)[0]; if (nr !== undefined) tippe(heizrad(nr)); t.takt(4); }
    expect(t.eigen.fertig || geschafft()).toBe(true);
  });
  it.each([[360, 640], [320, 568], [667, 375], [640, 360]])('bei %i × %i ist jedes Handrad für den Daumen breit und hoch genug, und keine Fläche überdeckt die nächste', (b, h) => {
    hochkant = b < h;
    const l = tafel(), d = durchblick('heizung', b / h);
    for (const p of l.rad) {
      const [a, z] = [d.zumSchirm({ x: p.x - l.nah.x, y: p.y - l.nah.hoch }), d.zumSchirm({ x: p.x + l.nah.x, y: p.y + l.nah.runter })];
      expect((z.x - a.x) * b).toBeGreaterThanOrEqual(44); expect((z.y - a.y) * h).toBeGreaterThanOrEqual(44);
      // Auch das Rad selbst, nicht nur die Fläche darum: Man zielt auf das, was man sieht.
      expect((d.zumSchirm({ x: p.x + HEIZTAFEL.RAD, y: p.y }).x - d.zumSchirm({ x: p.x - HEIZTAFEL.RAD, y: p.y }).x) * b).toBeGreaterThanOrEqual(44);
    }
    for (let i = 1; i < l.rad.length; i++) expect(l.rad[i]!.x - l.rad[i - 1]!.x).toBeGreaterThanOrEqual(2 * l.nah.x);
  });
  it('die Ziffern drehen an ihrem Rad', () => { const t = mit([5, 1, 1, 5]); taste('Digit3'); t.takt(4); taste('Numpad1'); t.takt(4); expect(t.zuege('heizung').map((z) => z.ventil)).toEqual([2, 0]); });
  it('am Schluss bläst das Ventil, alle vier leuchten, und danach ist wirklich Ruhe', () => {
    const t = mit([4, 2, 3, 3]);
    expect([stehen('gut').length, stehen('wolke').length]).toEqual([2, 0]);
    tippe(heizrad(0)); t.sekunden(0.5);
    expect(stehen('gut')).toHaveLength(4); expect(stehen('wolke').length).toBeGreaterThan(2); expect(stehen('fliesst')).toHaveLength(0);
  });
  it('mit weniger Bewegung steht alles gleich an seinem Platz: nichts schwappt, nichts zittert', () => {
    vi.stubGlobal('matchMedia', (q: string) => ({ matches: q.includes('reduced-motion') || hochkant, addEventListener: () => undefined, removeEventListener: () => undefined }));
    const t = mit([5, 1, 1, 5]);
    tippe(heizrad(0)); t.takt(2);
    pegel().forEach((h, i) => expect(h).toBeCloseTo([4, 2, 1, 5][i]!, 1));
    const ruhig = (): unknown => [stehen('spiegel'), stehen('rad'), stehen('zeiger').map((z) => z.dreh), stehen('deckel'), stehen('blase'), stehen('fliesst')];
    const vorher = JSON.stringify(ruhig()); t.takt(5); expect(JSON.stringify(ruhig())).toBe(vorher);
    expect(stehen('tropfen')).toHaveLength(0);
  });
});

describe('Rahmen', () => {
  it('davor liegt keine Karte und kein Schleier: Außer der schmalen Leiste ist alles Welt', () => {
    new Tisch('kabel');
    const skm = document.querySelector('.skm')!;
    expect([...skm.children].map((e) => e.className)).toEqual(['skm-finger', 'skm-leiste']);
    expect([...document.querySelector('.skm-leiste')!.children].map((e) => e.classList[0])).toEqual(['skm-warnrand', 'skm-kopf', 'skj-patzer', 'skm-weg']);
    // Auf dem Glas stehen nur Tasten, und beim Spielen mit dem Finger nicht einmal die.
    expect(document.querySelector('.skm-glas')!.innerHTML).toBe('');
    const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'minispiele.css'), 'utf8');
    expect(css).not.toMatch(/skm-karte|skm-aufgehen|skm-zugehen/);
  });
  it('solange die Kamera noch hinfliegt, zählt kein Finger, und die Leiste fehlt; mit der Ankunft kommt sie, auch mitten im Spiel', () => {
    const vorgabe = (stufe: PflichtStufe, zeit: number) => ({ pflicht: { stufe, spiel: 'kabel' as const, eigen: { aufgabe: null, sperre: 0, fertig: false, seit: 10, nr: 0 } as never }, pannen: [{ spiel: 'kabel' as const, seit: 0 }], zeit, tu: () => undefined });
    const skm = (): HTMLElement => document.querySelector<HTMLElement>('.skm')!, ab = (): string => skm().style.getPropertyValue('--skm-ab');
    for (const [stufe, danach] of [['geht', 'weg'], ['weg', 'weg']] as const) {
      const { rerender } = render(<Minispiel {...vorgabe(stufe, 10)} fliegt />);
      expect([skm().hasAttribute('data-zu'), ab()]).toEqual([true, '']);
      rerender(<Minispiel {...vorgabe(stufe, 11)} fliegt />);
      expect(skm().hasAttribute('data-zu')).toBe(true);
      rerender(<Minispiel {...vorgabe(stufe, 11.1)} />);
      expect([skm().hasAttribute('data-zu'), ab()]).toEqual([false, '0s']);
      // Danach steht das fest: Mit einer anderen Zahl finge die Bewegung von vorn an. Auch der Heimflug nimmt sie nicht weg.
      rerender(<Minispiel {...vorgabe(danach, 14)} />);
      expect(ab()).toBe('0s');
      rerender(<Minispiel {...vorgabe('kommt', 15)} fliegt />);
      expect([skm().hasAttribute('data-zu'), ab()]).toEqual([false, '0s']);
      cleanup();
    }
    expect(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'minispiele.css'), 'utf8')).toMatch(/\.skm\[data-zu\][^{]*\{ visibility: hidden/);
  });
  it('die Teile stehen schon auf dem Hinflug da, und beim Wechsel zwischen quer und hochkant werden sie neu gebaut', () => {
    const alle: (Werkfeld | null)[] = [], merke = (w: Werkfeld | null): void => { alle.push(w); };
    const vorgabe = { pflicht: { stufe: 'geht' as const, spiel: 'kabel' as const, eigen: { aufgabe: null, sperre: 0, fertig: false, seit: 10, nr: 0 } as never }, pannen: [], zeit: 10, tu: () => undefined, haenge: merke };
    const { unmount } = render(<Minispiel {...vorgabe} fliegt />);
    expect([alle.length, alle[0]!.hoch, alle[0]!.alle('hand').length]).toEqual([1, false, 1]);
    unmount();
    // Danach hängt nichts mehr in der Welt, und die Grafikkarte bekommt alles zurück.
    expect([alle.length, alle[1], alle[0]!.gruppe.children.length]).toEqual([2, null, 0]);
    hochkant = true;
    render(<Minispiel {...vorgabe} fliegt />);
    expect(alle.at(-1)!.hoch).toBe(true);
  });
  it('wer mitten im Spiel zuschaltet und nichts zu fliegen hat, sieht die Leiste gleich', () => {
    new Tisch('kabel', 'weg');
    expect([document.querySelector('.skm')!.hasAttribute('data-zu'), document.querySelector<HTMLElement>('.skm')!.style.getPropertyValue('--skm-ab')]).toEqual([false, '-9s']);
  });
  it('„Weggehen“ lässt es liegen, gibt es aber nur beim Spielen und nicht vor dem Anpfiff', () => {
    const knopf = (): HTMLElement | null => document.querySelector('.skm-weg');
    const t = new Tisch('kabel', 'geht');
    expect(knopf()).toBeNull();
    t.sekunden(WEG.dauer.geht + WEG.aufhoeren + 0.2);
    expect(knopf()!.textContent).toBe('Weggehen');
    fireEvent.pointerDown(knopf()!, { button: 0 });
    expect(t.getan).toEqual([{ art: 'aufhoeren' }]);
    t.takt(3);
    expect(document.querySelector<HTMLElement>('.skm')!.dataset.stufe).toBe('kommt');
    expect(document.querySelector('.skm-kopf')!.textContent).toBe(de['schuhkarton.minispiel.bleibtKaputt']);
    cleanup();
    // Mit etwas, das nicht dunkel macht: Im Dunkeln beginnt keine Runde.
    new Tisch('suppe', 'weg', 0, true);
    expect(knopf()).toBeNull();
    // Er taucht erst auf, wenn die Regeln es erlauben.
    expect(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'minispiele.css'), 'utf8')).toContain(`animation: skm-darf 0.2s linear calc(var(--skm-seit) + ${WEG.aufhoeren}s) both`);
  });

  it('ein Mensch sieht nichts davon', () => {
    const { container } = render(<Minispiel pflicht={{ stufe: 'weg', spiel: 'kabel' }} pannen={[]} zeit={0} tu={() => undefined} />);
    expect(container.innerHTML).toBe('');
    expect(render(<Minispiel pflicht={null} pannen={[]} zeit={0} tu={() => undefined} />).container.innerHTML).toBe('');
  });
  it('mit dem Hingehen steht es in der Welt und ist nach dem Heimweg wieder fort; wer aufhört, lässt es kaputt', () => {
    const t = new Tisch('socken', 'geht');
    expect(document.querySelector<HTMLElement>('.skm')!.dataset.stufe).toBe('geht');
    expect(document.querySelector('.skm-kopf')!.textContent).toContain(de['schuhkarton.minispiel.panne.socken']);
    t.sekunden(WEG.dauer.geht + WEG.aufhoeren + 0.2);
    fireEvent.pointerDown(document.querySelector('.skm-weg')!, { button: 0 });
    t.takt(4);
    expect(document.querySelector<HTMLElement>('.skm')!.dataset.stufe).toBe('kommt');
    expect(document.querySelector('.skm-kopf')!.textContent).toBe(de['schuhkarton.minispiel.bleibtKaputt']);
    // Das Laken liegt noch voll, auch wenn die Sicht keine Aufgabe mehr nennt.
    expect(stehen('socke')).toHaveLength(9);
    t.sekunden(WEG.dauer.kommt + 0.1);
    expect([document.querySelector('.skm'), werk]).toEqual([null, null]);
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
      // Mit welchem Winkel und wie groß die Hand gebaut ist, steht im Spiel; beim Drücken wird sie bis auf 0,92 kleiner.
      const [, dreh, s] = /useHand\('\w+', (-?\d+), ([\d.]+)\)/.exec(readFileSync(join(dirname(fileURLToPath(import.meta.url)), `${art[0]!.toUpperCase()}${art.slice(1)}.tsx`), 'utf8'))!.map(Number) as [number, number, number];
      const lang = ARM * s * 0.92, w = (dreh * Math.PI) / 180;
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
      const f = feldFuer(art, true), ziele = { kessel: [KANNE], fliege: [fliegeBei({ x: 0, y: 0 }), fliegeBei({ x: 1, y: 1 })], suppe: [imTopf(0, 116), imTopf(Math.PI, 116)], kabel: [0, 3].flatMap((i) => [kabel(i), stecker(i)]), socken: [0, 2, 6, 8].map(socke),
        rohr: [rohr({ spalte: 0, zeile: 0 }), rohr({ spalte: 2, zeile: 2 })], muell: [muell()], katze: [...schleuder(0.4), ...schleuder(-0.4)], teller: [0, 1, 2, 3].map(teller), buecher: [korb(0.1), korb(0.9)],
        lampe: [0.1, 0.84].flatMap((lang) => [0.15, 0.84].map((kurz) => sicherung({ lang, kurz }))), schalter: [0, 1, 2, 3].map(schalter), fernseher: [ausknopf()], motor: [0, 1, 2, 3, 4].map(motorstecker), wanne: [rad(0), rad(1)], planet: [0, 90, 180, 270].map((g) => amRing(HOCH, g)), heizung: [0, 1, 2].map(heizrad) }[art];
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

/** Ohne Finger: Beide kennen nur vier Richtungen, einen Knopf und, dass man ihn halten kann. */
interface Bedienung { richtung(x: number, y: number): void; knopf(an: boolean): void; weg(): void }
const mitPad = (): Bedienung => {
  const pad = new Probepad(), ab = pad.steck(), weg = verbindeGeraete();
  setzeGeraet('pad');
  return { richtung: (x, y) => pad.stick(x, y), knopf: (an) => pad.knopf('ja', an), weg: () => { weg(); ab(); } };
};
const mitTasten = (): Bedienung => {
  const unten = new Set<string>(), weg = verbindeGeraete();
  const halte = (code: string, an: boolean): void => { if (an === unten.has(code)) return; if (an) unten.add(code); else unten.delete(code); (an ? fireEvent.keyDown : fireEvent.keyUp)(window, { code }); };
  setzeGeraet('tasten');
  return { richtung: (x, y) => { halte('ArrowLeft', x < -0.4); halte('ArrowRight', x > 0.4); halte('ArrowUp', y < -0.4); halte('ArrowDown', y > 0.4); }, knopf: (an) => halte('Space', an), weg };
};
describe.each([['Controller', mitPad], ['Tastatur', mitTasten]] as const)('Mit %s', (womit, nimm) => {
  let b: Bedienung;
  // Nur in einer Runde gehören die Pfeile dem Spiel, sonst wandern sie von Knopf zu Knopf.
  const runde = document.createElement('div');
  runde.className = 'sk-spiel';
  beforeEach(() => { document.body.append(runde); b = nimm(); });
  afterEach(() => { b.weg(); runde.remove(); vergissGeraet(); });
  const drueck = (t: Tisch): void => { b.knopf(true); t.takt(); b.knopf(false); t.takt(); };
  const schritt = (t: Tisch, x: number, y: number): void => { b.richtung(x, y); t.takt(); b.richtung(0, 0); t.takt(); };
  const wo = (was: string): Ort => (was === 'kegel' ? kegel() : stehen(was)[0]!);
  /** Fliegt oder springt mit dem Zeiger dorthin. */
  const fahre = (t: Tisch, ziel: () => Ort, was = 'zeiger', halte = true): void => {
    // Mit der Tastatur kommt der Zeiger erst, wenn ihn jemand holt.
    if (was === 'zeiger' && stehen(was).length === 0) schritt(t, 1, 0);
    for (let i = 0; i < 40; i++) {
      const o = wo(was), z = ziel(), dx = z.x - o.x, dy = z.y - o.y;
      if (Math.hypot(dx, dy) < (halte ? 26 : 20)) break;
      if (halte) { schritt(t, Math.abs(dx) >= Math.abs(dy) ? Math.sign(dx) : 0, Math.abs(dx) >= Math.abs(dy) ? 0 : Math.sign(dy)); t.takt(); } else { b.richtung(Math.abs(dx) > 8 ? Math.sign(dx) : 0, Math.abs(dy) > 8 ? Math.sign(dy) : 0); t.takt(); }
    }
    b.richtung(0, 0);
  };
  /** Wohin die Schleuder gerade zeigt, im Bogenmaß: So liegt die Linie aus Punkten; quer ist geradeaus rechts. */
  const zielt = (): number => ((stehen('linie')[0]!.dreh! - 90) * Math.PI) / 180;
  const RAHMEN = 'wahl';
  const ZUG: Record<Pannenart, (t: Tisch) => void> = {
    kessel: (t) => { const c = t.aufgabe('kessel').becher!; b.knopf(true); t.sekunden((c.von + c.bis) / 2 / c.tempo); b.knopf(false); t.takt(); },
    fliege: (t) => { fahre(t, () => fliegeBei(t.aufgabe('fliege')), 'zeiger', false); drueck(t); },
    // Mit dem Stick im Kreis, mit den Pfeilen halten und rechtzeitig loslassen.
    suppe: (t) => { const vorher = t.punkte; for (let i = 0, w = 0; i < 80 && t.punkte === vorher; i++, w += 2 * Math.PI * 1.1 * DT) { if (womit === 'Controller') b.richtung(Math.cos(w), Math.sin(w)); else b.richtung(i % 20 < 11 ? 1 : 0, 0); t.takt(); } },
    // Im Kreis gegen den Uhrzeigersinn: mit dem Stick, oder indem man links gedrückt hält.
    planet: (t) => { const vorher = t.punkte; for (let i = 0, w = 0; i < 80 && t.punkte === vorher; i++, w -= 2 * Math.PI * 0.7 * DT) { if (womit === 'Controller') b.richtung(Math.cos(w), Math.sin(w)); else b.richtung(-1, 0); t.takt(); } },
    kabel: (t) => { const a = t.aufgabe('kabel'), i = a.verbunden.indexOf(null); fahre(t, () => kabel(i)); drueck(t); fahre(t, () => stecker(passt(a, i))); drueck(t); },
    socken: (t) => { for (const i of paar(t.aufgabe('socken'))) { fahre(t, () => socke(i)); drueck(t); } },
    rohr: (t) => { const ziel = t.aufgabe('rohr').teile.find((e) => !rohrPasst(e))!; if (stehen(RAHMEN).length === 0) schritt(t, 1, 0); fahre(t, () => rohr(ziel), RAHMEN); drueck(t); },
    muell: (t) => { while (t.r.welt.zeit < t.aufgabe('muell').tauschtBis) t.takt(); schritt(t, richtig(t.aufgabe('muell')) === 'links' ? -1 : 1, 0); },
    katze: (t) => {
      const a = t.aufgabe('katze'), ziel = a.naepfe[a.treffer]!.winkel;
      schritt(t, 0, 1);
      for (let i = 0; i < 60 && Math.abs(ziel - zielt()) > 0.04; i++) { b.richtung(0, Math.sign(ziel - zielt())); t.takt(); }
      b.richtung(0, 0); t.takt(); drueck(t); t.takt(8);
    },
    teller: (t) => { for (let i = 0; i < 60 && !t.eigen.fertig; i++) { const a = t.aufgabe('teller'), nr = a.faellt.findIndex((_, j) => wackelt(a, j, t.r.welt.zeit) > 0.05); if (nr >= 0) { fahre(t, () => teller(nr)); drueck(t); return; } t.takt(); } },
    buecher: (t) => { const vorher = t.punkte; for (let i = 0; i < 60 && t.punkte === vorher && !t.eigen.fertig; i++) { const x = t.eigen.aufgabe?.art === 'buecher' ? t.eigen.aufgabe.plan.find((e) => e.landet > t.schirm)?.x ?? 0.5 : 0.5, ist = wo('korb').x; b.richtung(Math.abs(korb(x).x - ist) > 20 ? Math.sign(korb(x).x - ist) : 0, 0); t.takt(); } b.richtung(0, 0); },
    lampe: (t) => { const a = t.aufgabe('lampe'); fahre(t, () => sicherung(a.sicherungen[a.drin.indexOf(false)]!), 'kegel', false); drueck(t); },
    schalter: (t) => { const nr = schalterLoesung(t.aufgabe('schalter').an)[0]!; fahre(t, () => schalter(nr)); drueck(t); },
    fernseher: (t) => { drueck(t); },
    wanne: (t) => { const a = t.aufgabe('wanne'), nr = a.plan[a.dran]!; fahre(t, () => rad(nr)); drueck(t); },
    heizung: (t) => { const nr = hilft(t.aufgabe('heizung').rohre)[0]!; fahre(t, () => heizrad(nr)); drueck(t); },
    motor: (t) => { const a = t.aufgabe('motor'), nr = a.raus.indexOf(false); fahre(t, () => motorstecker(nr)); for (let i = 0; i < 90 && ![0, 0.1, 0.2, 0.35].every((s) => !funkt(a, nr, t.schirm + s)); i++) t.takt(); drueck(t); },
  };
  it.each(SPIELE)('%s lässt sich durchspielen', (art) => {
    const t = new Tisch(art);
    t.sekunden(0.5);
    for (let i = 0; i < 30 && !t.eigen.fertig && t.r.welt.alien.pflicht!.stufe === 'weg'; i++) { if (!geschafft()) ZUG[art](t); t.takt(4); }
    expect(t.eigen.fertig).toBe(true);
  });
});
