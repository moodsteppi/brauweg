/** Die Karte, bedient wie ein Mensch: mit Tasten, mit dem Finger, und weglaufen muss immer gehen. */
import { neueKnackaufgabe } from '@brauweg/schuhkarton-kern/jagd/knack/index';
import { gewirr } from '@brauweg/schuhkarton-kern/jagd/knack/knoten';
import { gruen, zeigerOrt } from '@brauweg/schuhkarton-kern/jagd/knack/schloss';
import { besteLinie, liegtRichtig } from '@brauweg/schuhkarton-kern/jagd/knack/trennen';
import type { Gewichte, KnackArt, KnackZug, Knackaufgabe, Stelle, Wellenform } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KNACK, KNACKEN, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { vergissVibration } from '../../oberflaeche/fuehlbar';
import { setzeGeraet, vergissGeraet } from '../eingabe/geraet';
import { empfangePad, horchePads, RANG } from '../eingabe/padquelle';
import { Probepad } from '../eingabe/padprobe';
import type { Padknopf, Padstand } from '../eingabe/padwerte';
import { AUFGABEN } from '../proben/spielbilder';
import type { Knackstelle } from './knackbuch';
import { Knackspiel } from './Knackspiel';
import { ziffern } from './Latten';
import { SCHRITT } from './Trennen';

const ARTEN = Object.keys(AUFGABEN) as KnackArt[], { ziele } = AUFGABEN.merken;
let gesendet: KnackZug[], jetzt: number, bild: Map<number, FrameRequestCallback>, nr: number, weg: ReturnType<typeof vi.fn>, ab: ReturnType<typeof vi.fn>, horcht: boolean, stelle: Knackstelle, neu: (mehr?: Partial<Knackstelle>, knack?: Partial<Knackstelle['knack']>) => void, geh: () => void;

/** Lässt so viel Zeit vergehen, Bild für Bild. */
function warte(sekunden: number): void {
  for (let i = Math.max(1, Math.round(sekunden * 60)); i > 0; i--) act(() => { jetzt += 1 / 60; const alle = [...bild.values()]; bild.clear(); for (const f of alle) f(jetzt * 1000); });
}
/** Zeigt die Karte und wartet, bis das Spiel etwas annimmt. Die Wippe liefe sonst schon seit 0, der Käfer auch. */
function zeige(art: KnackArt, aufgabe: Partial<Knackaufgabe> = {}): void {
  stelle = { knack: { ziel: { art: 'ausgang', nr: 2 }, aufgabe: { ...structuredClone(AUFGABEN[art]), ...((art === 'wippe' || art === 'kaefer' || art === 'giessen') && { seit: jetzt }), ...aufgabe } as Knackaufgabe, nr: 0, gesperrtBis: 0 }, riegel: 3, auf: 1, fortschritt: 0 };
  const karte = () => <Knackspiel stelle={stelle} zeit={() => jetzt} schicke={(z) => { gesendet.push(structuredClone(z)); return ++nr; }} onWeg={weg} onAbbrechen={ab} horcht={horcht} />;
  const { rerender, unmount } = render(karte());
  neu = (mehr = {}, knack = {}) => { stelle = { ...stelle, ...mehr, knack: { ...stelle.knack, ...knack } }; rerender(karte()); };
  geh = unmount;
  warte(0.3);
}
const karte = (): HTMLElement => document.querySelector('.skk')!;
const alle = (was: string): NodeListOf<HTMLElement> => document.querySelectorAll(was);
const taste = (code: string, mehr = {}): boolean => fireEvent.keyDown(document.body, { code, ...mehr });
const los = (code: string): boolean => fireEvent.keyUp(document.body, { code });
const finger = (art: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel', [x, y]: Stelle = [0, 0], pointerType = 'touch', pointerId = 7): void => { fireEvent[art](karte(), { pointerId, pointerType, button: 0, clientX: x, clientY: y }); };
const tippe = (ort: Stelle): void => { finger('pointerDown', ort); finger('pointerUp', ort); };
/** Nur die Züge, die der Spieler gemacht hat, ohne die Lebenszeichen dazwischen. */
const druecke = (): unknown[] => gesendet.flatMap((z) => (z.spiel === 'wippe' ? [z.druck] : [])).filter((d, i, a) => d !== a[i - 1]);
/** Bis der Zeiger mitten im Grünen steht oder weit daneben. */
function zielt(drin: boolean, treffer = 0): void {
  for (;;) {
    const a = { ...AUFGABEN.schloss, treffer }, { von, bis } = gruen(a), daneben = Math.abs(zeigerOrt(a, jetzt - DT) - (von + bis) / 2);
    if (drin ? daneben < 0.04 : daneben > KNACK.schloss.breite) return;
    warte(1 / 60);
  }
}
const mitte = (feld: number): Stelle => [(feld % 4) * 90 + 45, feld < 4 ? 35 : 105];

beforeEach(() => {
  gesendet = []; jetzt = 10; nr = 0; weg = vi.fn(); ab = vi.fn(); horcht = false; bild = new Map(); setzeSprachwahl('de');
  let n = 0;
  vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => { bild.set(++n, f); return n; });
  vi.stubGlobal('cancelAnimationFrame', (id: number) => { bild.delete(id); });
  vi.spyOn(performance, 'now').mockImplementation(() => jetzt * 1000);
  // Ein Punkt auf dem Bildschirm ist eine Einheit der Karte.
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, KNACKFELD.b, KNACKFELD.h));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('Alle Spiele', () => {
  it.each(ARTEN)('%s: sagt, was zu tun ist, und zeigt die Riegel', (art) => {
    zeige(art);
    expect(screen.getByRole('status').textContent).toMatch(/\S+ \S+/);
    expect(alle('.skk-riegel > svg')).toHaveLength(3);
    expect(alle('.skk-riegel > svg[data-auf]')).toHaveLength(1);
    expect(karte().dataset.art).toBe(art);
  });
  it('auch auf Englisch', () => {
    zeige('latten');
    const deutsch = screen.getByRole('status').textContent;
    cleanup(); setzeSprachwahl('en'); zeige('latten');
    expect(screen.getByRole('status').textContent).toMatch(/\S+ \S+/);
    expect(screen.getByRole('status').textContent).not.toBe(deutsch);
  });
  it('der Balken wächst mit dem eigenen Zug, bevor der Server antwortet', () => {
    zeige('latten');
    taste(`Digit${ziffern(AUFGABEN.latten.bretter)[3]!.n}`);
    warte(1 / 60);
    expect(document.querySelector<HTMLElement>('.skk-stand > i')!.style.transform).toBe('scaleX(0.250)');
  });
});

describe('Abbrechen', () => {
  const knopf = (): HTMLElement => screen.getByRole('button', { name: /Abbrechen/ });
  it.each(ARTEN)('%s: der Knopf bricht ab, und der Druck darauf ist kein Zug im Spiel', (art) => {
    zeige(art);
    const vorher = gesendet.length;
    fireEvent.pointerDown(knopf(), { pointerId: 7, pointerType: 'touch' }); fireEvent.pointerUp(knopf(), { pointerId: 7, pointerType: 'touch' });
    expect(ab).toHaveBeenCalledTimes(1);
    expect(weg).not.toHaveBeenCalled();
    expect(gesendet.slice(vorher).filter((z) => z.spiel !== 'wippe' && !(z.spiel === 'kaefer' && !z.feilt) && !(z.spiel === 'giessen' && !z.giesst))).toEqual([]);
    expect(druecke()).toEqual(art === 'wippe' ? [null] : []);
  });
  it('am PC mit Q, Festhalten zählt einmal; die Taste kommt nirgends sonst an', () => {
    const hoert = vi.fn();
    window.addEventListener('keydown', hoert);
    zeige('schloss');
    expect(taste('KeyQ')).toBe(false); taste('KeyQ', { repeat: true });
    expect([ab.mock.calls.length, hoert.mock.calls.length, gesendet]).toEqual([1, 0, []]);
    window.removeEventListener('keydown', hoert);
  });
  it('er drängt erst, wenn es horcht', () => {
    zeige('latten'); expect(knopf().dataset.ruft).toBeUndefined();
    horcht = true; neu(); expect(knopf().dataset.ruft).toBe('true');
  });
});

describe('Tasten', () => {
  it('keine davon lässt die Figur loslaufen oder löst sonst etwas aus, WASD schon', () => {
    const hoert = vi.fn();
    window.addEventListener('keydown', hoert);
    zeige('schloss');
    for (const c of ['ArrowLeft', 'ArrowUp', 'Space', 'KeyE', 'Digit7', 'Numpad2', 'Digit0']) expect(taste(c)).toBe(false);
    expect(hoert).not.toHaveBeenCalled();
    for (const c of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Escape']) taste(c);
    taste('Digit1', { ctrlKey: true });
    expect(hoert).toHaveBeenCalledTimes(6);
    geh();
    taste('ArrowLeft');
    expect(hoert).toHaveBeenCalledTimes(7);
    window.removeEventListener('keydown', hoert);
  });
  it('in einem offenen Fenster gehören sie dem Fenster', () => {
    zeige('schloss');
    const fenster = document.body.appendChild(document.createElement('div'));
    fenster.setAttribute('role', 'dialog');
    expect(fireEvent.keyDown(fenster, { code: 'Space' })).toBe(true);
    expect(gesendet).toEqual([]);
    fenster.remove();
  });
  it('Schloss mit der Leertaste oder E, mit der Zeit, die auf der Karte stand; Festhalten zählt einmal', () => {
    zeige('schloss');
    zielt(true);
    taste('Space'); taste('Space', { repeat: true });
    expect(gesendet).toEqual([{ spiel: 'schloss', um: jetzt - DT }]);
    expect(karte().dataset.regung).toMatch(/^gut/);
    zielt(true, 1);
    taste('KeyE');
    expect(gesendet).toHaveLength(2);
    expect(karte().dataset.gesperrt).toBeUndefined();
  });
  it('Latten mit der Ziffer auf dem Brett, gezählt von links nach rechts', () => {
    zeige('latten');
    const namen = ziffern(AUFGABEN.latten.bretter), orte = [...namen].sort((a, b) => a.n - b.n).map((z) => z.ort[0]);
    expect(orte).toEqual([...orte].sort((a, b) => a - b));
    taste(`Digit${namen[3]!.n}`); taste(`Numpad${namen[2]!.n}`); taste('Digit9');
    expect(gesendet.map((z) => z.spiel === 'latten' && z.nr)).toEqual([3, 2]);
    expect(alle('.skk-latte[data-weg]')).toHaveLength(2);
  });
  it('Merken mit den Ziffern auf den Klappen', () => {
    zeige('merken');
    for (const z of ziele) taste(`Digit${z + 1}`);
    expect(gesendet.map((z) => z.spiel === 'merken' && z.feld)).toEqual(ziele);
    expect(karte().dataset.fertig).toBe('true');
  });
  it('Wippe: gedrückt halten, der spätere Pfeil gilt, und jeder Wechsel geht sofort hinaus', () => {
    zeige('wippe');
    taste('ArrowLeft'); warte(1 / 60); expect(druecke()).toEqual([null, 'links']);
    taste('ArrowRight'); warte(1 / 60); los('ArrowRight'); warte(1 / 60); los('ArrowLeft'); warte(1 / 60);
    expect(druecke()).toEqual([null, 'links', 'rechts', 'links', null]);
  });
  it('Tresor: der Regler wandert, solange die Taste liegt', () => {
    zeige('tresor');
    const hin = AUFGABEN.tresor.stand === 0 ? 'ArrowRight' : 'ArrowLeft';
    taste(hin); warte(0.5); los(hin); warte(0.1);
    const staende = gesendet.map((z) => (z.spiel === 'tresor' ? z.stand : NaN)), weit = Math.abs(staende.at(-1)! - AUFGABEN.tresor.stand);
    expect(weit).toBeGreaterThan(0.15); expect(weit).toBeLessThan(0.3);
    expect(gesendet.length).toBeLessThan(9);
  });
  it('Draht: Pfeile ziehen die Spitze, auch schräg; wer schon vorher drückt, muss erst loslassen', () => {
    zeige('wippe');
    taste('ArrowLeft');
    neu({ auf: 2 }, { aufgabe: structuredClone(AUFGABEN.draht) });
    warte(0.5);
    expect(gesendet.filter((z) => z.spiel === 'draht')).toHaveLength(0);
    los('ArrowLeft'); warte(1 / 60);
    const hoch = AUFGABEN.draht.bahn[1]![1] < AUFGABEN.draht.bahn[0]![1] ? 'ArrowUp' : 'ArrowDown';
    taste('ArrowLeft'); taste(hoch); warte(0.3); los('ArrowLeft'); los(hoch); warte(0.1);
    const punkte = gesendet.flatMap((z) => (z.spiel === 'draht' ? z.punkte : []));
    expect(punkte.at(-2)!).toBeLessThan(AUFGABEN.draht.spitze[0] - 15);
    expect(Math.abs(punkte.at(-1)! - AUFGABEN.draht.spitze[1])).toBeGreaterThan(20);
    expect(karte().dataset.gesperrt).toBeUndefined();
  });
  it('Wischen: Pfeile führen den Lappen', () => {
    zeige('wischen');
    taste('ArrowRight'); warte(0.4); los('ArrowRight'); warte(0.1);
    expect(gesendet[0]).toMatchObject({ spiel: 'wischen', neu: true });
    expect(gesendet.flatMap((z) => (z.spiel === 'wischen' ? z.punkte : [])).at(-2)!).toBeGreaterThan(200);
    expect(gesendet.length).toBeLessThan(8);
  });
});

describe('Controller', () => {
  let pad: Probepad, ende: () => void;
  beforeEach(() => { pad = new Probepad(); const ab = pad.steck(), weg = horchePads(); setzeGeraet('pad'); ende = () => { weg(); ab(); vergissGeraet(); }; });
  afterEach(() => ende());
  const b = 1 / 60, druecke1 = (k: Padknopf): void => { pad.knopf(k); warte(b); pad.knopf(k, false); warte(b); };
  const rahmen = (): number => [...alle('.skk-latte')].findIndex((l) => l.querySelector('g[visibility="visible"]'));
  it('Schloss: A oder der rechte Trigger im Grünen, gehalten zählt es einmal', () => {
    zeige('schloss');
    zielt(true); pad.knopf('ja'); warte(0.2);
    expect(gesendet).toHaveLength(1); expect(karte().dataset.regung).toMatch(/^gut/);
    pad.knopf('ja', false); zielt(true, 1); druecke1('rt');
    expect(gesendet).toHaveLength(2);
  });
  it('B bricht ab', () => { zeige('latten'); druecke1('nein'); expect([ab.mock.calls.length, gesendet]).toEqual([1, []]); });
  it('A, mit dem man das Schloss anfing, spielt nicht schon mit', () => {
    const runde = empfangePad({ rang: RANG.spiel, bild: () => undefined });
    warte(b); pad.knopf('ja'); warte(b);
    zeige('schloss');
    expect(gesendet).toEqual([]);
    pad.knopf('ja', false); warte(b); druecke1('ja');
    expect(gesendet).toHaveLength(1);
    runde();
  });
  it('umsehen kann man sich dabei weiter, laufen nicht', () => {
    let zuletzt: Padstand | null = null;
    const runde = empfangePad({ rang: RANG.spiel, bild: (p) => { zuletzt = p; } });
    zeige('draht'); pad.stick(1, 0); pad.blick(1, 0); warte(b);
    expect([zuletzt!.links.x, zuletzt!.rechts.x]).toEqual([0, 1]);
    runde();
  });
  it('Latten: Der Stick sucht das Brett aus, A nimmt es, und danach steht der Rahmen auf einem, das noch da ist', () => {
    zeige('latten');
    expect(rahmen()).toBe(-1);
    pad.stick(1, 0); warte(b); pad.stick(0, 0); warte(b);
    expect(rahmen()).toBeGreaterThanOrEqual(0);
    for (const weg of [3, 2]) {
      const orte = ziffern(AUFGABEN.latten.bretter).map((z) => z.ort);
      for (let i = 0; i < 12 && rahmen() !== weg; i++) {
        const [x, y] = orte[rahmen()]!, [zx, zy] = orte[weg]!, quer = Math.abs(zx - x) >= Math.abs(zy - y);
        pad.stick(quer ? Math.sign(zx - x) : 0, quer ? 0 : Math.sign(zy - y)); warte(b); pad.stick(0, 0); warte(b);
      }
      expect(rahmen()).toBe(weg);
      druecke1('ja');
      expect(alle('.skk-latte')[rahmen()]!.dataset.weg).toBeUndefined();
    }
    expect(gesendet.map((z) => z.spiel === 'latten' && z.nr)).toEqual([3, 2]);
  });
  it('Merken: mit dem Steuerkreuz von Klappe zu Klappe', () => {
    zeige('merken');
    druecke1('runter');
    let hier = 0;
    for (const z of [...ziele].sort((x, y) => x - y)) {
      if (z >= 4 && hier < 4) { druecke1('runter'); hier += 4; }
      while (hier % 4 < z % 4) { druecke1('nachRechts'); hier++; }
      while (hier % 4 > z % 4) { druecke1('nachLinks'); hier--; }
      druecke1('ja');
    }
    expect(gesendet.flatMap((z) => (z.spiel === 'merken' ? [z.feld] : [])).sort((x, y) => x - y)).toEqual([...ziele].sort((x, y) => x - y));
    expect(karte().dataset.fertig).toBe('true');
  });
  it('Trennen: Das Steuerkreuz sucht den Regler aus und dreht je Druck einen Schritt', () => {
    zeige('trennen', { gewichte: [0, 0, 0] });
    druecke1('nachRechts'); druecke1('nachRechts'); druecke1('runter'); druecke1('nachLinks'); warte(0.1);
    expect(gesendet.at(-1)).toMatchObject({ gewichte: [0.2, -0.1, 0] });
    druecke1('ja'); pad.stick(0.45, 0); warte(1); pad.stick(0, 0); warte(0.1);
    const { gewichte: [x, y, schub] } = gesendet.at(-1) as Extract<KnackZug, { spiel: 'trennen' }>;
    expect([x, y]).toEqual([0.2, -0.1]); expect(schub).toBeGreaterThan(0.05);
  });
  it('Knoten: A nimmt den nächsten Knopf, der Stick zieht ihn, und beide stehen als Zeichen da', () => {
    zeige('knoten', { knoepfe: [[300, 70], [120, 30], [200, 30], [280, 40], [200, 115], [120, 115]] });
    expect(alle('.skk > kbd[data-pad] > *')).toHaveLength(2);
    druecke1('ja'); pad.stick(-1, 0); warte(250 / 230); pad.stick(0, 0); warte(0.5);
    expect(karte().dataset.fertig).toBe('true');
  });
  it('Welle: Der Stick zieht sie in beide Richtungen', () => {
    zeige('welle');
    const { hier, ziel } = AUFGABEN.welle, ist = (): Wellenform => (gesendet.at(-1) as Wellenform | undefined) ?? hier;
    for (let i = 0; i < 300 && karte().dataset.fertig !== 'true'; i++) {
      const dw = ist().wellen - ziel.wellen, dh = ist().hoehe - ziel.hoehe;
      pad.stick(Math.abs(dw) > 0.02 ? Math.sign(dw) * 0.8 : 0, Math.abs(dh) > 0.8 ? Math.sign(dh) * 0.8 : 0); warte(b);
    }
    expect(karte().dataset.fertig).toBe('true');
  });
  it('Wippe: Der Stick drückt links und rechts, die Mitte lässt los', () => {
    zeige('wippe');
    for (const x of [-1, 1, 0]) { pad.stick(x, 0); warte(b); }
    expect(druecke()).toEqual([null, 'links', 'rechts', null]);
  });
  it.each([[1, 0.15, 0.3], [0.45, 0.02, 0.15]] as const)('Tresor: auf %f gezogen wandert der Regler entsprechend, auch wenn es je Bild kaum etwas ist', (weit, von, bis) => {
    zeige('tresor');
    pad.stick(AUFGABEN.tresor.stand === 0 ? weit : -weit, 0); warte(0.5); pad.stick(0, 0); warte(0.1);
    const weg = Math.abs(gesendet.flatMap((z) => (z.spiel === 'tresor' ? [z.stand] : [])).at(-1)! - AUFGABEN.tresor.stand);
    expect(weg).toBeGreaterThan(von); expect(weg).toBeLessThan(bis);
  });
  it.each([1, 0.4])('Draht: Der Stick zieht die Spitze, auf %f gezogen entsprechend langsam', (weit) => {
    zeige('draht');
    const { bahn, spitze } = AUFGABEN.draht, dx = bahn[1]![0] - bahn[0]![0], dy = bahn[1]![1] - bahn[0]![1], l = Math.hypot(dx, dy);
    pad.stick((dx / l) * weit, (dy / l) * weit); warte(0.3); pad.stick(0, 0); warte(0.1);
    const punkte = gesendet.flatMap((z) => (z.spiel === 'draht' ? z.punkte : [])), weg = Math.hypot(punkte.at(-2)! - spitze[0], punkte.at(-1)! - spitze[1]);
    if (weit === 1) expect(weg).toBeGreaterThan(20); else { expect(weg).toBeGreaterThan(1); expect(weg).toBeLessThan(20); }
    expect(karte().dataset.gesperrt).toBeUndefined();
  });
  it('Wischen: Der Stick führt den Lappen', () => { zeige('wischen'); pad.stick(1, 0); warte(0.4); pad.stick(0, 0); warte(0.1); expect(gesendet.flatMap((z) => (z.spiel === 'wischen' ? z.punkte : [])).at(-2)!).toBeGreaterThan(200); });
  it('auf der Karte steht der Knopf und keine Taste', () => {
    zeige('latten');
    expect(alle('.skk > kbd .skj-padzeichen, .skk kbd[data-pad] .skj-padzeichen').length).toBeGreaterThanOrEqual(2);
    expect(alle('.skk-ziffer')).toHaveLength(0);
  });
});

describe('Finger', () => {
  it('die ganze Karte ist der Knopf fürs Schloss', () => {
    zeige('schloss');
    zielt(true);
    tippe([200, 20]);
    expect(gesendet).toHaveLength(1);
    expect(karte().dataset.regung).toMatch(/^gut/);
  });
  it('Latten: das falsche Brett wackelt, und das darüber zeigt sich', () => {
    zeige('latten');
    taste(`Digit${ziffern(AUFGABEN.latten.bretter)[0]!.n}`);
    expect(karte().dataset.regung).toMatch(/^fehler/);
    expect(screen.getByRole('status').textContent).toBe('Da liegt noch eins drauf!');
    expect(document.querySelector('.skk-latte[data-falsch]')!.getAttribute('data-nr')).toBe('0');
    expect(alle('.skk-latte[data-stoert]').length).toBeGreaterThan(0);
    warte(KNACKEN.sperre + 0.05);
    expect(karte().dataset.gesperrt).toBeUndefined();
    expect(alle('.skk-latte[data-falsch]')).toHaveLength(0);
  });
  it('Merken: erst offen, dann zu; daneben zeigt alles noch einmal', () => {
    zeige('merken', { zeigtBis: jetzt + 0.9 });
    expect(alle('.skk-tuer[data-offen]')).toHaveLength(8);
    tippe(mitte(ziele[0]!));
    expect(gesendet).toEqual([]);
    expect(screen.getByRole('status').textContent).toBe('Merk dir die drei Zahnräder!');
    warte(0.7);
    expect(alle('.skk-tuer[data-offen]')).toHaveLength(0);
    expect(screen.getByRole('status').textContent).toBe('Wo waren die Zahnräder?');
    tippe(mitte(ziele[0]!)); warte(1 / 60);
    expect(alle('.skk-tuer[data-offen]')).toHaveLength(1);
    tippe(mitte([0, 1, 2, 3, 4, 5, 6, 7].find((i) => !ziele.includes(i))!)); warte(1 / 60);
    expect(karte().dataset.regung).toMatch(/^fehler/);
    expect(alle('.skk-tuer[data-offen]')).toHaveLength(8);
    warte(KNACKEN.sperre + 0.05);
    expect(alle('.skk-tuer[data-offen]')).toHaveLength(1);
  });
  it('Draht: nur am Griff; daneben blinkt er, ohne dass es ein Fehler ist. Nach dem Anstoßen neu zupacken', () => {
    zeige('draht');
    const { spitze: [x, y], bahn } = AUFGABEN.draht, griff = KNACK.draht.griffAb + 10, richtung = Math.sign(bahn[1]![1] - bahn[0]![1]);
    finger('pointerDown', [x + 20, y]); finger('pointerMove', [x - 40, y]); finger('pointerUp', [x - 40, y]); warte(1 / 60);
    expect(gesendet).toEqual([]);
    expect(document.querySelector('.skk-griff')!.getAttribute('data-daneben')).toBe('1');
    finger('pointerDown', [x + griff, y]);
    // Eins zu eins mit festem Versatz.
    finger('pointerMove', [x + griff - 6, y + 9 * richtung]); warte(0.1);
    expect(gesendet.flatMap((z) => (z.spiel === 'draht' ? z.punkte : []))).toEqual([x - 6, y + 9 * richtung].map((v) => Math.round(v * 10) / 10));
    finger('pointerMove', [x + griff - 6, y - 60 * richtung]);
    expect(karte().dataset.regung).toMatch(/^fehler/);
    const n = gesendet.length;
    warte(KNACKEN.sperre + 0.1);
    finger('pointerMove', [x + griff - 4, y]); warte(0.1);
    expect(gesendet).toHaveLength(n);
    finger('pointerUp'); finger('pointerDown', [x + griff, y]); finger('pointerMove', [x + griff - 4, y + 6 * richtung]);
    expect(gesendet).toHaveLength(n + 1);
    // Wer schon während der Sperre neu zupackt, hat ihn danach.
    finger('pointerMove', [x + griff - 4, y - 60 * richtung]); finger('pointerUp'); warte(0.2);
    expect(karte().dataset.gesperrt).toBe('true');
    const m = gesendet.length;
    finger('pointerDown', [x + griff, y]); warte(KNACKEN.sperre); finger('pointerMove', [x + griff - 5, y]); warte(0.1);
    expect(gesendet.length).toBeGreaterThan(m);
  });
  it('Draht: Die Maus fasst die Spitze selbst', () => {
    zeige('draht');
    const [x, y] = AUFGABEN.draht.spitze;
    finger('pointerDown', [x + 3, y], 'mouse'); finger('pointerMove', [x - 2, y], 'mouse');
    expect(gesendet).toHaveLength(1);
  });
  it('Tresor: Der Regler kommt zum Finger, und in der Zone klickt es von selbst', () => {
    zeige('tresor');
    finger('pointerDown', [34 + 292 * AUFGABEN.tresor.ort, 20]); warte(1 / 60);
    expect(alle('.skk-strich[data-an]')).toHaveLength(5);
    expect(gesendet).toHaveLength(1);
    warte(0.45);
    expect(karte().dataset.fertig).toBe('true');
    expect(karte().dataset.regung).toMatch(/^gut/);
  });
  it('Wippe: Loslassen, Abbruch, Fensterwechsel und Weggehen schicken einen losen Druck', () => {
    zeige('wippe');
    const letzter = (): unknown => { const z = gesendet.at(-1)!; return z.spiel === 'wippe' && z.druck; };
    for (const endet of [() => finger('pointerUp'), () => finger('pointerCancel'), () => fireEvent.blur(window), () => geh()]) {
      finger('pointerDown', [30, 130]);
      expect(letzter()).toBe('links');
      endet();
      expect(letzter()).toBeNull();
    }
  });
  it('Wippe: zwei Daumen im Wechsel, der jüngste führt', () => {
    zeige('wippe');
    finger('pointerDown', [30, 100], 'touch', 1); finger('pointerDown', [330, 100], 'touch', 2); finger('pointerUp', [330, 100], 'touch', 2); finger('pointerUp', [30, 100], 'touch', 1);
    expect(druecke()).toEqual([null, 'links', 'rechts', 'links', null]);
  });
  it('was danebengeht, wird groß gerufen und brummt, je Fehler einmal; bei einem guten Zug nicht', () => {
    const ruf = (): (string | null)[] => { const e = document.querySelector('.skk .skj-patzer')!; return [e.textContent, e.getAttribute('data-ruft')]; }, gebrummt = vi.fn();
    vergissVibration(); Object.defineProperty(navigator, 'vibrate', { value: gebrummt, configurable: true });
    const fehler = (): number => gebrummt.mock.calls.filter(([m]) => Array.isArray(m)).length;
    zeige('schloss');
    zielt(true); tippe([200, 20]);
    expect([ruf(), fehler()]).toEqual([['', null], 0]);
    warte(KNACKEN.sperre); zielt(false, 1); tippe([200, 20]);
    expect([ruf(), fehler()]).toEqual([['Daneben!', '1'], 1]);
    cleanup(); gebrummt.mockClear(); zeige('latten');
    for (const [n, an] of [[1, '1'], [2, '0']] as const) { taste(`Digit${ziffern(AUFGABEN.latten.bretter)[0]!.n}`); expect([ruf(), fehler()]).toEqual([['Falsch!', an], n]); warte(KNACKEN.sperre + 0.1); }
    cleanup(); setzeSprachwahl('en'); zeige('wippe');
    for (let i = 0; i < 120 && !karte().dataset.gesperrt; i++) warte(1 / 60);
    expect(ruf()).toEqual(['Tipped!', '1']);
    delete (navigator as { vibrate?: unknown }).vibrate;
  });
  it('Wippe: Fällt der Schlüssel, steht es da, genau einmal', () => {
    zeige('wippe');
    for (let i = 0; i < 120 && !karte().dataset.gesperrt; i++) warte(1 / 60);
    expect(screen.getByRole('status').textContent).toBe('Runtergefallen! Gleich noch mal.');
    warte(KNACKEN.sperre + 0.1);
    expect(karte().dataset.gesperrt).toBeUndefined();
    // Die Zahl dahinter zählt mit: Es blieb bei der ersten Regung.
    expect(karte().dataset.regung).toBe('fehler1');
  });
  it('Wischen: höchstens zwölf Züge je Sekunde und 24 Punkte je Zug, das Bild folgt sofort', () => {
    zeige('wischen');
    finger('pointerDown', [20, 35]);
    for (let i = 1; i <= 60; i++) {
      const x = 20 + (i * 11) % 330;
      for (const k of [6, 3, 0]) finger('pointerMove', [x - k, 35]);
      warte(1 / 60);
      expect(document.querySelector('.skk-lappen')!.getAttribute('transform')).toBe(`translate(${x} 35)`);
    }
    finger('pointerUp');
    expect(gesendet.length).toBeLessThanOrEqual(15);
    expect(Math.max(...gesendet.map((z) => (z.spiel === 'wischen' ? z.punkte.length / 2 : 0)))).toBeLessThanOrEqual(24);
  });
  it('ein Finger, der vom vorigen Spiel noch liegt, gilt beim Ziehen und Halten weiter, beim Tippen nicht', () => {
    zeige('wippe');
    finger('pointerDown', [100, 100]);
    neu({ auf: 2 }, { aufgabe: { ...structuredClone(AUFGABEN.tresor), ort: 0 } });
    expect(gesendet.filter((z) => z.spiel === 'tresor')).toHaveLength(0);
    warte(0.3);
    expect(gesendet.filter((z) => z.spiel === 'tresor').length).toBeGreaterThan(0);
    const n = gesendet.length;
    neu({ auf: 0 }, { aufgabe: structuredClone(AUFGABEN.merken) });
    warte(0.5);
    expect(gesendet.slice(n).filter((z) => z.spiel === 'merken')).toHaveLength(0);
  });
});

describe('Einstellen: Trennen, Knoten, Welle', () => {
  const letzter = <S extends KnackArt>(spiel: S): Extract<KnackZug, { spiel: S }> => gesendet.filter((z): z is Extract<KnackZug, { spiel: S }> => z.spiel === spiel).at(-1)!;
  /** Mitten der drei Regler auf der Karte. */
  const regler = (nr: number): Stelle => [177 + 73.2 * nr, 69], { punkte, gewichte } = AUFGABEN.trennen, soll = besteLinie(punkte);
  /** Hält die Taste, bis der Wert da ist, den sie bewegt. */
  const halte = (code: string, wert: () => number, ziel: number): void => { const hin = Math.sign(ziel - wert()); taste(code); for (let i = 0; i < 400 && (ziel - wert()) * hin > 0; i++) warte(1 / 60); los(code); warte(1 / 60); };

  /** So viele einzelne Schritte braucht jeder Regler; mit dem Schritt der Tasten geht jede Aufgabe auf. */
  const schritteFuer = ({ punkte, gewichte }: Pick<Extract<Knackaufgabe, { art: 'trennen' }>, 'punkte' | 'gewichte'>): Gewichte | null => {
    const nah = [0, -1, 1, -2, 2, -3, 3], da = besteLinie(punkte).map((v, i) => Math.round((v - gewichte[i]!) / SCHRITT));
    for (const a of nah) for (const b of nah) for (const c of nah) {
      const n: Gewichte = [da[0]! + a, da[1]! + b, da[2]! + c], g = gewichte.map((v, i) => Math.min(1, Math.max(-1, v + n[i]! * SCHRITT))) as Gewichte;
      if (punkte.every((p) => liegtRichtig(g, p))) return n;
    }
    return null;
  }, schritte = schritteFuer(AUFGABEN.trennen)!;
  const drueck = (code: string, mal = 1): void => { for (let i = 0; i < mal; i++) { taste(code); warte(1 / 60); los(code); warte(1 / 60); } };

  it('Trennen geht auch in einzelnen Schritten immer auf', () => {
    let n = 48271;
    const wuerfel = (): number => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 300; i++) { const a = neueKnackaufgabe('trennen', wuerfel, 0); expect(a.art === 'trennen' && schritteFuer(a), `Aufgabe ${i}`).toBeTruthy(); }
  });
  it('Trennen nur mit Ziffern: je Regler eine für weniger und eine für mehr, jeder Druck ein Schritt', () => {
    zeige('trennen');
    schritte.forEach((n, nr) => drueck(`Digit${2 * nr + (n > 0 ? 2 : 1)}`, Math.abs(n)));
    warte(0.5);
    expect(karte().dataset.fertig).toBe('true');
    expect(karte().dataset.regung).toMatch(/^gut/);
    expect(gesendet.length).toBeLessThan(60);
  });
  it('Trennen nur mit einzelnen Drücken auf Pfeile und Leertaste, wie am Steuerkreuz', () => {
    zeige('trennen');
    // Der erste Druck zeigt nur, wo es losgeht.
    drueck('Space');
    schritte.forEach((n, nr) => { if (nr > 0) drueck('Space'); drueck(n > 0 ? 'ArrowRight' : 'ArrowLeft', Math.abs(n)); });
    warte(0.5);
    expect(karte().dataset.fertig).toBe('true');
  });
  it('Trennen: Ein Druck dreht genau einen Schritt, und wer die Taste liegen lässt, dreht weiter', () => {
    zeige('trennen', { gewichte: [0, 0, 0] });
    drueck('ArrowRight'); warte(0.5);
    expect(letzter('trennen').gewichte).toEqual([0.1, 0, 0]);
    taste('ArrowRight'); warte(0.25); expect(letzter('trennen').gewichte).toEqual([0.2, 0, 0]);
    warte(0.4); expect(letzter('trennen').gewichte[0]).toBeGreaterThan(0.35);
    los('ArrowRight'); warte(0.1);
    const { gewichte: [bis] } = letzter('trennen');
    warte(0.5); expect(letzter('trennen').gewichte[0]).toBe(bis);
    drueck('ArrowUp'); drueck('ArrowLeft'); warte(0.1);
    expect(letzter('trennen').gewichte).toEqual([bis, 0, -0.1]);
    // Eine Ziffer, die es hier nicht gibt, tut nichts.
    drueck('Digit7'); warte(0.1); expect(letzter('trennen').gewichte).toEqual([bis, 0, -0.1]);
  });
  it('Trennen nur mit Pfeilen: hoch und runter wählt, quer dreht; so reicht auch ein Steuerkreuz', () => {
    zeige('trennen');
    expect(alle('.skk-regler[data-wahl]')).toHaveLength(0);
    for (const nr of [0, 1, 2]) {
      if (nr > 0) { taste('ArrowDown'); los('ArrowDown'); }
      halte(soll[nr]! > gewichte[nr]! ? 'ArrowRight' : 'ArrowLeft', () => (gesendet.length ? letzter('trennen').gewichte : gewichte)[nr]!, soll[nr]!);
      expect([...alle('.skk-regler')].map((e) => e.hasAttribute('data-wahl'))).toEqual([0, 1, 2].map((i) => i === nr));
    }
    warte(0.5);
    expect(karte().dataset.fertig).toBe('true');
    // Wer wieder den Finger nimmt, braucht den Rahmen nicht.
    finger('pointerDown', regler(0)); warte(1 / 60);
    expect(alle('.skk-regler[data-wahl]')).toHaveLength(0);
  });
  it('Trennen mit dem Finger: im Kreis am Rand, quer durch die Mitte, und ein Finger im Feld dreht nichts', () => {
    zeige('trennen', { gewichte: [0, 0, 0] });
    finger('pointerDown', [70, 70]); finger('pointerMove', [20, 100]); finger('pointerUp'); warte(0.1);
    expect(gesendet).toEqual([]);
    const [x, y] = regler(1), am = (grad: number): Stelle => [x + 26 * Math.sin((grad * Math.PI) / 180), y - 26 * Math.cos((grad * Math.PI) / 180)];
    finger('pointerDown', am(0)); for (let g = 5; g <= 90; g += 5) finger('pointerMove', am(g)); finger('pointerUp');
    // Eine Vierteldrehung nach rechts; am Anschlag wären es 135 Grad.
    expect(letzter('trennen').gewichte).toEqual([0, expect.closeTo(90 / 135, 1), 0]);
    const [bx, by] = regler(2);
    finger('pointerDown', [bx, by]); for (let i = 0; i <= 30; i += 5) finger('pointerMove', [bx - i, by]); finger('pointerUp');
    expect(letzter('trennen').gewichte[2]).toBeLessThan(-0.3); expect(letzter('trennen').gewichte[2]).toBeGreaterThan(-0.5);
    // Weit über den Anschlag hinaus und ein Stück zurück: Er folgt sofort.
    finger('pointerDown', [bx, by]); for (let i = 0; i <= 300; i += 10) finger('pointerMove', [bx - i, by]);
    warte(0.1); expect(letzter('trennen').gewichte[2]).toBe(-1);
    finger('pointerMove', [bx - 280, by]); warte(0.1); expect(letzter('trennen').gewichte[2]).toBeGreaterThan(-0.8);
  });
  it('Trennen mit dem Mausrad: nur der Regler unter der Maus, und die Seite rollt nicht; anderswo rollt sie', () => {
    zeige('trennen', { gewichte: [0, 0, 0] });
    const rad = (ort: Stelle, deltaY: number): boolean => fireEvent.wheel(karte(), { deltaY, clientX: ort[0], clientY: ort[1] });
    expect(rad(regler(0), -100)).toBe(false); rad(regler(0), -100); rad(regler(2), 100); warte(0.1);
    const { gewichte: [a, b, c] } = letzter('trennen');
    expect([a, b, c]).toEqual([0.2, 0, -0.1]);
    cleanup(); gesendet = []; zeige('welle');
    expect(rad([100, 100], -100)).toBe(true);
    expect(gesendet).toEqual([]);
  });
  it('Trennen zeigt, was stimmt: Haken an jedem richtigen Punkt, und die Formel in der Schreibweise der Sprache', () => {
    const g: Gewichte = [0.6, -0.25, 0.04];
    zeige('trennen', { gewichte: g });
    expect([...alle('.skk-sorte')].map((e) => e.hasAttribute('data-gut'))).toEqual(punkte.map((p) => liegtRichtig(g, p)));
    const formel = (): (string | null)[] => [...alle('.skk-regler text:not(.skk-ziffer text)')].map((e) => e.textContent);
    expect(formel()).toEqual(['0,6x', '− 0,2y', '+ 0,0']);
    cleanup(); setzeSprachwahl('en'); zeige('trennen', { gewichte: g });
    expect(formel()[0]).toBe('0.6x');
    expect(screen.getByRole('status').textContent).toBe('Turn until the line splits them!');
  });
  it('Knoten mit dem Finger: Der nächste Knopf kommt mit, ohne zu springen, und bleibt auf der Karte', () => {
    zeige('knoten');
    const [x, y] = AUFGABEN.knoten.knoepfe[2]!;
    finger('pointerDown', [x + 9, y + 5]); warte(0.1);
    expect(gesendet).toEqual([]);
    expect(alle('.skk-knopf[data-hat]')).toHaveLength(1);
    finger('pointerMove', [x + 9, y + 5 + (y > 70 ? -20 : 20)]); warte(0.1);
    expect(letzter('knoten')).toMatchObject({ nr: 2, ort: [x, y + (y > 70 ? -20 : 20)] });
    finger('pointerMove', [-400, -400]); finger('pointerUp'); warte(1 / 60);
    expect(letzter('knoten').ort).toEqual([KNACK.knoten.rand, KNACK.knoten.rand]);
    expect(alle('.skk-faden[data-stoert]')).toHaveLength(gewirr(AUFGABEN.knoten.knoepfe.map((k, i) => (i === 2 ? letzter('knoten').ort : k))).faeden.size);
  });
  it('Knoten nur mit Tasten: Ziffer oder Leertaste wählt, die Pfeile ziehen', () => {
    // Bis auf den ersten liegen sie schon richtig.
    zeige('knoten', { knoepfe: [[300, 70], [120, 30], [200, 30], [280, 40], [200, 115], [120, 115]] });
    taste('Digit6'); warte(1 / 60); expect(alle('.skk-knopf')[5]!.hasAttribute('data-hat')).toBe(true);
    expect(alle('.skk-knopf[data-wahl]')).toHaveLength(1);
    taste('Space'); warte(1 / 60); expect(alle('.skk-knopf')[0]!.hasAttribute('data-hat')).toBe(true);
    halte('ArrowLeft', () => (gesendet.length ? letzter('knoten').ort[0] : 300), 50);
    warte(0.5);
    expect(gesendet.every((z) => z.spiel === 'knoten' && z.nr === 0)).toBe(true);
    expect(karte().dataset.fertig).toBe('true');
    expect(alle('.skk-faden[data-gut]')).toHaveLength(6);
  });
  it('Knoten: Der erste Druck zeigt nur, welcher gemeint ist, und mit dem Finger ist der Ring wieder weg', () => {
    zeige('knoten');
    const gemeint = (): number[] => [...alle('.skk-knopf')].flatMap((k, i) => (k.hasAttribute('data-wahl') ? [i] : []));
    expect(gemeint()).toEqual([]);
    drueck('Space'); expect(gemeint()).toEqual([0]);
    drueck('Space'); expect(gemeint()).toEqual([1]);
    finger('pointerDown', AUFGABEN.knoten.knoepfe[3]!); warte(1 / 60);
    expect(gemeint()).toEqual([]);
    expect(alle('.skk-knopf[data-hat]')).toHaveLength(1);
  });
  it('Welle mit dem Finger: quer die Länge, hoch die Höhe, beides in einem Zug; erst liegenbleiben öffnet', () => {
    zeige('welle');
    const { hier, ziel } = AUFGABEN.welle, dx = (hier.wellen - ziel.wellen) * 75, dy = (hier.hoehe - ziel.hoehe) * 2, von: Stelle = [180 - dx / 2, 70 - dy / 2];
    finger('pointerDown', von); warte(1 / 60);
    expect(gesendet).toEqual([]);
    for (let i = 1; i <= 10; i++) { finger('pointerMove', [von[0] + (dx * i) / 10, von[1] + (dy * i) / 10]); warte(1 / 60); }
    expect(alle('.skk-mass[data-gut]')).toHaveLength(2);
    expect(karte().dataset.fertig).toBeUndefined();
    warte(0.5);
    expect(karte().dataset.fertig).toBe('true');
  });
  it('Welle nur mit Pfeilen', () => {
    zeige('welle');
    const { hier, ziel } = AUFGABEN.welle, jetztIst = (): Wellenform => (gesendet.length ? letzter('welle') : hier);
    halte(ziel.wellen < hier.wellen ? 'ArrowRight' : 'ArrowLeft', () => jetztIst().wellen, ziel.wellen);
    halte(ziel.hoehe > hier.hoehe ? 'ArrowUp' : 'ArrowDown', () => jetztIst().hoehe, ziel.hoehe);
    warte(0.5);
    expect(karte().dataset.fertig).toBe('true');
  });
});

describe('Gießen', () => {
  const gegossen = (): boolean[] => gesendet.flatMap((z) => (z.spiel === 'giessen' ? [z.giesst] : [])).filter((d, i, a) => d !== a[i - 1]);
  it('irgendwo halten kippt die Kanne, loslassen stellt sie hin', () => {
    zeige('giessen');
    finger('pointerDown', [40, 20]); warte(0.4); finger('pointerUp', [40, 20]); warte(0.4);
    expect(gegossen().slice(-2)).toEqual([true, false]);
  });
  it('mit der Leertaste ebenso; wer das Fenster wechselt, lässt los', () => {
    zeige('giessen');
    taste('Space'); warte(0.4); los('Space'); warte(0.3);
    expect(gegossen().slice(-2)).toEqual([true, false]);
    taste('Space'); warte(0.2); fireEvent.blur(window); warte(0.3);
    expect(gegossen().slice(-2)).toEqual([true, false]);
  });
  it('wer nicht loslässt, lässt den Topf überlaufen und liest, warum es nicht weitergeht', () => {
    zeige('giessen');
    finger('pointerDown', [180, 70]);
    for (let i = 0; i < 300 && !karte().dataset.gesperrt; i++) warte(1 / 60);
    expect(karte().dataset.gesperrt).toBe('true');
    expect(karte().textContent).toContain('Übergelaufen');
    expect(document.querySelector('.skj-patzer')!.textContent).toBe('Zu viel!');
  });
  it('wer im Grünen bleibt, hat es nach ein paar Sekunden geschafft', () => {
    zeige('giessen');
    let haelt = false;
    for (let i = 0; i < 900 && !karte().dataset.fertig; i++) {
      // Wo das Wasser steht, liest er wie jeder andere vom Bild ab.
      const y = Number(/M[\d.-]+ ([\d.]+)q/.exec(document.querySelector('.skk-bild > path:nth-of-type(3)')!.getAttribute('d')!)![1]), will = y > 81;
      if (will !== haelt) { finger(will ? 'pointerDown' : 'pointerUp', [180, 70]); haelt = will; }
      warte(1 / 60);
    }
    expect(karte().dataset.fertig).toBe('true');
    expect(jetzt - 10).toBeLessThan(9);
  });
});

describe('Weglaufen', () => {
  const zieht = new Set<KnackArt>(['wischen', 'draht', 'tresor', 'wippe', 'trennen', 'knoten', 'welle', 'kippkasten', 'echo', 'halbieren', 'schatten', 'kaefer', 'giessen', 'marken']);
  it.each(ARTEN)('%s', (art) => {
    zeige(art);
    finger('pointerDown', [300, 100]); finger('pointerMove', [280, 100]);
    expect(weg).not.toHaveBeenCalled();
    finger('pointerMove', [230, 100]);
    expect(weg).toHaveBeenCalledTimes(zieht.has(art) ? 0 : 1);
    // Danach gehört der Finger der Spielfläche.
    finger('pointerMove', [150, 100]);
    expect(weg).toHaveBeenCalledTimes(zieht.has(art) ? 0 : 1);
    if (!zieht.has(art)) expect(weg.mock.calls[0]![1]).toEqual({ x: 300, y: 100 });
  });
  it('mit der Maus nicht: Da rutscht sie nur', () => {
    zeige('schloss');
    finger('pointerDown', [300, 100], 'mouse'); finger('pointerMove', [100, 100], 'mouse');
    expect(weg).not.toHaveBeenCalled();
  });
});
