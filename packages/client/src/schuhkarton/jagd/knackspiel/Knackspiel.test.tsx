/** Die Karte, bedient wie ein Mensch: mit Tasten, mit dem Finger, und weglaufen muss immer gehen. */
import { gruen, zeigerOrt } from '@brauweg/schuhkarton-kern/jagd/knack/schloss';
import type { KnackArt, KnackZug, Knackaufgabe, Stelle } from '@brauweg/schuhkarton-kern/jagd/typen';
import { DT, KNACK, KNACKEN, KNACKFELD } from '@brauweg/schuhkarton-kern/jagd/werte';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { setzeSprachwahl } from '../../../i18n';
import { vergissVibration } from '../../oberflaeche/fuehlbar';
import { AUFGABEN } from '../proben/spielbilder';
import type { Knackstelle } from './knackbuch';
import { Knackspiel } from './Knackspiel';
import { ziffern } from './Latten';

const ARTEN = Object.keys(AUFGABEN) as KnackArt[], { ziele } = AUFGABEN.merken;
let gesendet: KnackZug[], jetzt: number, bild: Map<number, FrameRequestCallback>, nr: number, weg: ReturnType<typeof vi.fn>, ab: ReturnType<typeof vi.fn>, horcht: boolean, stelle: Knackstelle, neu: (mehr?: Partial<Knackstelle>, knack?: Partial<Knackstelle['knack']>) => void, geh: () => void;

/** Lässt so viel Zeit vergehen, Bild für Bild. */
function warte(sekunden: number): void {
  for (let i = Math.max(1, Math.round(sekunden * 60)); i > 0; i--) act(() => { jetzt += 1 / 60; const alle = [...bild.values()]; bild.clear(); for (const f of alle) f(jetzt * 1000); });
}
/** Zeigt die Karte und wartet, bis das Spiel etwas annimmt. Die Wippe liefe sonst schon seit 0. */
function zeige(art: KnackArt, aufgabe: Partial<Knackaufgabe> = {}): void {
  stelle = { knack: { ziel: { art: 'ausgang', nr: 2 }, aufgabe: { ...structuredClone(AUFGABEN[art]), ...(art === 'wippe' && { seit: jetzt }), ...aufgabe } as Knackaufgabe, nr: 0, gesperrtBis: 0 }, riegel: 3, auf: 1, fortschritt: 0 };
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
    expect(gesendet.slice(vorher).filter((z) => z.spiel !== 'wippe')).toEqual([]);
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

describe('Weglaufen', () => {
  const zieht = new Set<KnackArt>(['wischen', 'draht', 'tresor', 'wippe']);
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
