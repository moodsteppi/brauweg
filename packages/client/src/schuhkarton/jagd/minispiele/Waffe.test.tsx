/**
 * Das Zumachen mit den dreizehn Waffen, gespielt mit Finger, Maus, Controller und Tasten gegen eine echte Runde. Wohin man zielen muss, sagt dieselbe Stelle, nach der
 * die Hand es vormacht (`Waffenbau.richtig`): Zeigte sie daneben, ließe sich hier keines lösen.
 */
import { DURCHGAENGE, STATIONEN, WAFFE_FUER } from '@brauweg/schuhkarton-kern/jagd/arena';
import { leseAktion } from '@brauweg/schuhkarton-kern/jagd/protokoll';
import { Runde } from '@brauweg/schuhkarton-kern/jagd/runde';
import type { Aktion, PflichtSicht, PflichtStufe, WaffenArt, Waffenaufgabe } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, WAFFE, WAFFENSPIELE } from '@brauweg/schuhkarton-kern/jagd/werte';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import de from '../../../i18n/de/schuhkarton-minispiele';
import en from '../../../i18n/en/schuhkarton-minispiele';
import { setzeGeraet, vergissGeraet } from '../eingabe/geraet';
import { verbindeGeraete } from '../eingabe/geraete';
import { Probepad } from '../eingabe/padprobe';
import { durchblick, type Durchblick } from '../werkfeld/lage';
import { aufFeld, waffenbau, type Feldort } from '../werkfeld/waffen/index';
import type { Werkfeld } from '../werkfeld/werkfeld';
import { type Ort } from './Buehne';
import { Minispiel } from './Minispiel';

const STUFEN: readonly PflichtStufe[] = ['geht', 'weg', 'kommt'];
let hochkant = false, blick: Durchblick, werk: Werkfeld | null = null;
const haenge = (w: Werkfeld | null): void => { werk = w; };
const bild = (): { left: number; top: number; width: number; height: number } => (hochkant ? { left: 0, top: 0, width: 390, height: 844 } : { left: 47, top: 0, width: 797, height: 390 });

/** Eine Runde, in der dieser Ausgang offen ist und das Alien mit der Waffe davorsteht und eben auf „Zumachen“ gedrückt hat. */
class Stand {
  readonly r: Runde;
  readonly nr: number;
  readonly getan: Aktion[] = [];
  private jetzige: Aktion[] = [];
  private unterwegs: Aktion[][] = [];
  private readonly sichten: ReturnType<Runde['sichtFuer']>[] = [];
  private readonly neu: (e: React.ReactElement) => void;
  /** So weit lag ein Zug beim Ankommen höchstens in der Zukunft des Servers (s), und ob die Leitung gerade alles verliert. */
  voraus = -Infinity;
  verliert = false;
  constructor(readonly art: WaffenArt, ab: PflichtStufe = 'weg', readonly leitung = 0) {
    blick = durchblick(art, bild().width / bild().height);
    this.nr = DURCHGAENGE.find((d) => WAFFE_FUER[d.art] === art)!.nr;
    const r = this.r = new Runde({ startwert: 7, sitze: [{ rolle: 'alien', name: 'A', bot: false }, { rolle: 'mensch', name: 'M', bot: false }] }), { alien } = r.welt;
    // Jede Runde beginnt mitten in einer Aufgabe.
    r.schritt();
    while (alien.pflicht && !r.vorbei) r.schritt();
    r.welt.durchgaenge[this.nr]!.zustand = 'offen';
    // Das Loch im Rolltor zählt erst, wenn es da ist und das Seil hängt.
    if (art === 'kaugummi') Object.assign(r.welt.flieger, { seil: r.welt.zeit, start: r.welt.zeit - 9, loch: r.welt.zeit - 6, fehlstarts: 2 });
    r.schritt();
    Object.assign(r.welt.waffen.find((w) => w.art === art)!, { lage: 'hand' });
    alien.waffe = { art, seit: r.welt.zeit };
    Object.assign(alien.hand, STATIONEN[art]);
    if (!r.handeln(0, { art: 'zumachen' })) throw new Error(`${art}: lässt sich nicht zumachen`);
    while (STUFEN.indexOf(alien.pflicht!.stufe) < STUFEN.indexOf(ab)) r.schritt();
    this.neu = render(this.bild()).rerender;
  }
  private bild(): React.ReactElement {
    this.sichten.push(structuredClone(this.r.sichtFuer(0, this.r.letztesEreignis)));
    const s = this.gezeigt;
    return <Minispiel pflicht={s.alien.pflicht} pannen={s.alien.pannen} zeit={s.zeit} haenge={haenge} tu={(a) => { this.getan.push(a); this.jetzige.push(a); }} />;
  }
  private get gezeigt() { return this.sichten[Math.max(0, this.sichten.length - 1 - this.leitung)]!; }
  takt(n = 1): void {
    for (let i = 0; i < n; i++) {
      this.unterwegs.push(this.jetzige); this.jetzige = [];
      if (this.unterwegs.length > this.leitung) for (const a of this.unterwegs.shift()!) {
        if (this.verliert) continue;
        if (a.art === 'spiel' && 'um' in a.zug) this.voraus = Math.max(this.voraus, a.zug.um - this.r.welt.zeit);
        this.r.handeln(0, leseAktion(JSON.parse(JSON.stringify(a)))!);
      }
      this.r.schritt();
      act(() => { this.neu(this.bild()); vi.advanceTimersByTime(DT * 1000); });
    }
  }
  get pflicht(): PflichtSicht | null { return this.r.sichtFuer(0, this.r.letztesEreignis).alien.pflicht ?? null; }
  /** Die Aufgabe, wie sie auf dem Bildschirm steht. */
  get aufgabe(): Waffenaufgabe | null { return (this.gezeigt.alien.pflicht?.eigen?.aufgabe ?? null) as Waffenaufgabe | null; }
  get zeit(): number { return this.gezeigt.zeit; }
  get spielt(): boolean { return this.r.welt.alien.pflicht?.stufe === 'weg' && !geschafft(); }
  get zu(): boolean { return this.art === 'kaugummi' ? this.r.welt.flieger.gummi !== null : this.r.welt.durchgaenge[this.nr]!.zustand !== 'offen'; }
  get punkte(): number { return document.querySelectorAll('.skm-punkte i[data-an]').length; }
  /** Dorthin müsste man jetzt zielen, auf dem Werkfeld. */
  ziel(): Ort | null { const bau = waffenbau(this.art), a = this.aufgabe, p = a && bau.richtig(a, this.zeit); return p && this.feld(p); }
  feld(p: Feldort): Ort { return aufFeld(waffenbau(this.art).fenster[hochkant ? 'hoch' : 'quer'], p); }
}
const geschafft = (): boolean => document.querySelector('.skm-kopf[data-fertig]') !== null;
const flaeche = (): Element => document.querySelector('.skm-finger')!;
const an = (o: Ort, mehr = {}): object => { const s = blick.zumSchirm(o), r = bild(); return { clientX: r.left + s.x * r.width, clientY: r.top + s.y * r.height, pointerId: 1, button: 0, ...mehr }; };
const runter = (o: Ort, mehr = {}): void => { fireEvent.pointerDown(flaeche(), an(o, mehr)); };
const zieh = (o: Ort, mehr = {}): void => { fireEvent.pointerMove(flaeche(), an(o, mehr)); };
const hoch = (o: Ort, mehr = {}): void => { fireEvent.pointerUp(flaeche(), an(o, mehr)); };
const MAUS = { pointerType: 'mouse' };
/** So weit steht das Fadenkreuz über einem Finger, der liegen bleibt. */
const UEBER = 58;

/** Spielt, bis es zu ist oder die Zeit um ist, höchstens `takte` lang. Ein Schuss je Tipp, ein Strahl in einem Zug. Gibt zurück, wie viele Sekunden es dauerte. */
function spiele(t: Stand, womit: 'finger' | 'maus', takte = 260): number {
  const ab = t.r.welt.zeit, mehr = womit === 'maus' ? MAUS : {}, { weise } = waffenbau(t.art);
  let liegt = 0, letzter: Ort | null = null;
  for (let i = 0; i < takte && t.spielt; i++) {
    const o = t.ziel();
    if (!o) { t.takt(); continue; }
    if (weise === 'schuss') { runter(o, mehr); hoch(o, mehr); t.takt(8); continue; }
    // Ein liegender Finger hält unter dem, worauf er zielt; bis das Fadenkreuz hinaufgerückt ist, dauert es einen Augenblick.
    const lage: Ort = { x: o.x, y: o.y + (womit === 'maus' ? 0 : UEBER * Math.min(1, Math.max(0, (liegt - 0.14) / 0.2))) };
    if (t.art === 'kaugummi') {
      // Drücken und unter dem Loch liegen bleiben, bis das Fadenkreuz grün ist; dann noch einen Augenblick, und loslassen.
      runter(o, mehr);
      let gruen = 0, da = o;
      for (let j = 0; j < 40 && t.spielt && gruen < 3; j++) { da = { x: o.x, y: o.y + (womit === 'maus' ? 0 : UEBER * Math.min(1, Math.max(0, (j * DT - 0.14) / 0.2))) }; zieh(da, mehr); t.takt(); if (werk!.alle('passt')[0]!.ort) gruen++; }
      hoch(da, mehr); t.takt(6 + 2 * t.leitung);
      continue;
    }
    if (weise === 'griff') {
      // Drücken, wo der Brocken ist, hinüberziehen, loslassen.
      const haelt = (a: Waffenaufgabe | null): boolean => a?.art === 'schwerkraft' && a.haelt !== null;
      // Dass er hängt, weiß der Bildschirm erst, wenn die Antwort da ist.
      runter(o, mehr); t.takt(2 + 2 * t.leitung);
      for (let j = 0; j < 40 && t.spielt && haelt(t.aufgabe); j++) { const z = t.feld({ x: 0.5, y: 0.5 }), da: Ort = { x: z.x, y: z.y + (womit === 'maus' ? 0 : UEBER) }; zieh(da, mehr); t.takt(); if (j > 8) { hoch(da, mehr); break; } }
      hoch(t.feld({ x: 0.5, y: 0.5 }), mehr);
      t.takt(4);
      continue;
    }
    if (letzter) zieh(lage, mehr); else runter(lage, mehr);
    letzter = lage; t.takt(); liegt += DT;
  }
  if (letzter) hoch(letzter, mehr);
  return t.r.welt.zeit - ab;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['performance', 'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'Date'] });
  hochkant = false;
  vi.stubGlobal('matchMedia', () => ({ matches: hochkant, addEventListener: () => undefined, removeEventListener: () => undefined }));
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => bild() as DOMRect);
});
afterEach(async () => {
  cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
  await new Promise((r) => { setImmediate(r); });
});

describe.each(WAFFENSPIELE)('%s', (art) => {
  it.each([['quer', 'maus', 0], ['quer', 'finger', 2], ['hochkant', 'finger', 0]] as const)('lässt sich %s mit %s zumachen (Leitung %i Takte je Richtung)', (wie, womit, leitung) => {
    hochkant = wie === 'hochkant';
    const t = new Stand(art, 'weg', leitung);
    t.takt(4);
    const dauer = spiele(t, womit);
    expect(geschafft()).toBe(true);
    expect(document.querySelector('.skm-kopf')!.textContent).toBe(de[`schuhkarton.minispiel.heil.${art}`]);
    // Nicht erst die Uhr hat es zugemacht.
    expect(dauer).toBeLessThan(WAFFE.hoechstens - 1);
    t.takt(60);
    expect(t.zu).toBe(true);
    expect(t.r.welt.alien.waffe).toBeNull();
    expect(t.getan.every((a) => a.art === 'spiel' && leseAktion(JSON.parse(JSON.stringify(a))) !== null)).toBe(true);
    // Was der Server erst kürzen müsste, wäre hier fertig und dort noch nicht.
    if (waffenbau(art).weise === 'strahl') expect(t.voraus).toBeLessThan(0.001);
  });
  it('wer nichts tut, sieht zu, wie es geht; nach zwölf Sekunden ist trotzdem zu', () => {
    const t = new Stand(art);
    t.takt(10);
    // Nur das Lot, mit dem das Gerät die Leitung misst; das zählt in keinem Spiel.
    expect(t.getan.filter((a) => a.art !== 'spiel' || a.zug.spiel === art)).toEqual([]);
    expect(werk!.alle('hand').some((e) => e.ort) || werk!.alle('zeigt').some((e) => e.ort)).toBe(true);
    t.takt(Math.round((WAFFE.hoechstens - 1) / DT));
    expect(t.zu).toBe(false);
    t.takt(Math.round(3 / DT));
    expect([t.zu, t.r.welt.alien.waffe]).toEqual([true, null]);
  });
});

describe('Bedienung', () => {
  it('daneben ist ein Fehler, kostet aber nichts, was schon sitzt', () => {
    const t = new Stand('pfropfen');
    t.takt(4);
    for (let i = 0; i < 6 && t.punkte === 0; i++) { const o = t.ziel()!; runter(o, MAUS); hoch(o, MAUS); t.takt(8); }
    expect(t.punkte).toBe(1);
    const weit = t.feld({ x: 0.02, y: 0.98 });
    runter(weit, MAUS); hoch(weit, MAUS); t.takt(4);
    expect(document.querySelector('.skm-warnrand')!.getAttribute('data-fehler')).toBe('1');
    expect(t.punkte).toBe(1);
  });
  it.each(['finger', 'maus'] as const)('nimmt der Server das Ende zurück, brennt der Strahl unter dem liegenden Zeiger weiter (%s)', (womit) => {
    const t = new Stand('schweiss'), mehr = womit === 'maus' ? MAUS : {}, ziel = (): Ort => { const o = t.ziel()!; return { x: o.x, y: o.y + (womit === 'maus' ? 0 : UEBER) }; };
    t.takt(4);
    runter(t.ziel()!, mehr);
    for (let i = 0; i < 200 && !geschafft(); i++) { t.takt(); if (t.aufgabe) zieh(ziel(), mehr); t.verliert = t.aufgabe?.art === 'schweiss' && t.aufgabe.weit > 0.9; }
    expect(geschafft()).toBe(true);
    // Die letzten Züge kamen nie an: Bald steht wieder da, was zu tun ist, und von allein geht es weiter.
    for (let i = 0; i < 50 && geschafft(); i++) t.takt();
    expect([geschafft(), t.zu]).toEqual([false, false]);
    t.verliert = false;
    for (let i = 0; i < 60 && !t.zu; i++) { t.takt(); if (t.aufgabe) zieh(ziel(), mehr); }
    expect(t.zu).toBe(true);
  });
  it.each(['finger', 'maus'] as const)('wer einen Strahl schon im Anflug hält, muss nicht neu ansetzen (%s)', (womit) => {
    const t = new Stand('schweiss', 'geht'), mehr = womit === 'maus' ? MAUS : {}, o = t.feld({ x: 0.1, y: 0.5 });
    t.takt();
    runter(o, mehr);
    for (let i = 0; i < 80 && t.r.welt.alien.pflicht?.stufe !== 'weg'; i++) t.takt();
    expect(t.punkte).toBe(0);
    for (let i = 0; i < 120 && !t.zu; i++) { t.takt(); const z = t.ziel(); if (z) zieh({ x: z.x, y: z.y + (womit === 'maus' ? 0 : UEBER) }, mehr); }
    expect(t.zu).toBe(true);
    // Und wer vorher losließ, brennt nicht.
    cleanup();
    const n = new Stand('schweiss', 'geht');
    n.takt();
    runter(o, mehr); hoch(o, mehr);
    n.takt(80);
    expect([n.punkte, (n.aufgabe as { weit: number } | null)?.weit]).toEqual([0, 0]);
  });
  it('eine zu kleine Blase fällt durch, eine zu große platzt, und wer gar nicht loslässt, dem platzt sie auch; jedes Mal nur ein Fehler', () => {
    const t = new Stand('kaugummi'), fehler = (): string | null => document.querySelector('.skm-warnrand')!.getAttribute('data-fehler'), wie = (): string | undefined => (t.aufgabe?.art === 'kaugummi' ? t.aufgabe.letzte?.wie : undefined), zuSehen = (teil: string): boolean => werk!.alle(teil)[0]!.ort !== null;
    t.takt(4);
    const o = t.ziel()!;
    runter(o, MAUS); t.takt(2); hoch(o, MAUS); t.takt(4);
    expect([wie(), fehler(), t.punkte, zuSehen('klein')]).toEqual(['durch', '1', 0, true]);
    t.takt(20);
    runter(o, MAUS); t.takt(29); hoch(o, MAUS); t.takt(4);
    expect([wie(), fehler(), t.punkte, zuSehen('klecks')]).toEqual(['platzt', '2', 0, true]);
    t.takt(20);
    runter(o, MAUS); t.takt(45);
    expect([wie(), fehler(), t.punkte, zuSehen('blase')]).toEqual(['platzt', '3', 0, false]);
    hoch(o, MAUS); t.takt(4);
    expect([fehler(), t.aufgabe?.art === 'kaugummi' && t.aufgabe.seit]).toEqual(['3', null]);
  });
  it('„Weggehen“ gibt es immer: Die Waffe bleibt in der Hand, der Ausgang offen, und die Leiste sagt es', () => {
    const t = new Stand('netz');
    t.takt(6);
    fireEvent.click(document.querySelector('.skm-weg')!);
    t.takt(6);
    expect([t.zu, t.r.welt.alien.waffe?.art, t.r.welt.alien.pflicht?.stufe]).toEqual([false, 'netz', 'kommt']);
    expect(document.querySelector('.skm-kopf')?.textContent ?? de['schuhkarton.minispiel.bleibtOffen']).toBe(de['schuhkarton.minispiel.bleibtOffen']);
  });
  it.each(WAFFENSPIELE)('%s: hat einen Satz und einen Namen auf beiden Sprachen', (art) => {
    for (const w of [de, en] as Record<string, string>[]) for (const k of ['satz', 'panne', 'heil']) {
      const satz = w[`schuhkarton.minispiel.${k}.${art}`];
      expect(satz, `${k}.${art}`).toBeTruthy();
      expect(satz!.split(/\s+/).length, satz).toBeLessThanOrEqual(5);
    }
  });
});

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
describe.each([['Controller', mitPad], ['Tastatur', mitTasten]] as const)('Mit %s', (_, nimm) => {
  let b: Bedienung;
  const runde = document.createElement('div');
  runde.className = 'sk-spiel';
  beforeEach(() => { document.body.append(runde); b = nimm(); });
  afterEach(() => { b.weg(); runde.remove(); vergissGeraet(); });
  it.each(WAFFENSPIELE)('%s lässt sich zumachen', (art) => {
    const t = new Stand(art), { weise } = waffenbau(art);
    t.takt(4);
    const ab = t.r.welt.zeit;
    const kreuz = (): Ort => (werk!.alle('passt')[0]!.ort ?? werk!.alle('kreuz')[0]!.ort)!, gruen = (): boolean => werk!.alle('passt')[0]!.ort != null;
    let unten = false, passt = 0;
    for (let i = 0; i < 260 && t.spielt; i++) {
      const haelt = t.aufgabe?.art === 'schwerkraft' && t.aufgabe.haelt !== null, z = haelt ? t.feld({ x: 0.5, y: 0.5 }) : t.ziel(), k = kreuz();
      if (z) { const dx = z.x - k.x, dy = z.y - k.y; b.richtung(Math.abs(dx) > 9 ? Math.sign(dx) : 0, Math.abs(dy) > 9 ? Math.sign(dy) : 0); if (weise === 'griff' && haelt && Math.hypot(dx, dy) < 26) { b.knopf(false); unten = false; } }
      if (art === 'kaugummi') {
        // Erst hinzielen, dann halten, bis es grün ist.
        passt = unten && gruen() ? passt + 1 : 0;
        if (!unten && z && Math.hypot(z.x - k.x, z.y - k.y) < 14) { b.knopf(true); unten = true; } else if (passt > 2) { b.knopf(false); unten = false; passt = 0; t.takt(4); }
        t.takt();
        continue;
      }
      if (weise === 'strahl' && !unten) { b.knopf(true); unten = true; }
      if (weise === 'griff' && !haelt && !unten && gruen()) { b.knopf(true); unten = true; } else if (weise === 'griff' && !haelt && unten && i % 6 === 0) { b.knopf(false); unten = false; }
      if (weise === 'schuss' && gruen()) { b.knopf(true); t.takt(); b.knopf(false); }
      t.takt();
    }
    b.knopf(false); b.richtung(0, 0);
    expect(geschafft()).toBe(true);
    expect(t.r.welt.zeit - ab).toBeLessThan(WAFFE.hoechstens - 1);
  });
});
